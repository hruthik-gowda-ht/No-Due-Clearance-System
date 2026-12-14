-- ==============================================================================
-- CAUVERY INSTITUTE OF TECHNOLOGY - CLEARANCE SYSTEM
-- Migration: 20261214000002_strict_clearance_department_isolation.sql
-- Purpose:
--   Enforce strict independence across Library, Accounts, and Lab:
--   1. Recompute overall no_due_requests.status safely without overwriting
--      unrelated department approvals or pending states
--   2. Enforce strict authority-role matching inside review_payment_evidence
--      (library_staff -> library, accounts_staff -> accounts,
--       lab_staff -> lab + department match)
--   3. Keep Library, Accounts, and Lab clearance status, rejection reason,
--      payment status, and approval history completely independent
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.compute_request_overall_status(p_request_id UUID)
RETURNS public.request_status AS $$
DECLARE
    v_req RECORD;
    v_has_rejected_item BOOLEAN := FALSE;
    v_has_pending_review_pay BOOLEAN := FALSE;
    v_has_outstanding_pay BOOLEAN := FALSE;
    v_all_three_approved BOOLEAN := FALSE;
BEGIN
    SELECT * INTO v_req FROM public.no_due_requests WHERE id = p_request_id;
    IF NOT FOUND THEN
        RETURN 'SUBMITTED'::public.request_status;
    END IF;

    IF v_req.hod_status = 'APPROVED' OR v_req.status = 'CLEARED' THEN
        RETURN 'CLEARED'::public.request_status;
    END IF;

    IF v_req.hod_status = 'REJECTED' THEN
        RETURN 'ACTION_REQUIRED'::public.request_status;
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM public.clearance_items
        WHERE request_id = p_request_id
          AND authority IN ('library', 'accounts', 'lab')
          AND payment_required = TRUE
          AND UPPER(COALESCE(payment_status::TEXT, '')) = 'PENDING_REVIEW'
    ) INTO v_has_pending_review_pay;

    SELECT EXISTS (
        SELECT 1 FROM public.clearance_items
        WHERE request_id = p_request_id
          AND authority IN ('library', 'accounts', 'lab')
          AND (
              (status = 'REJECTED' AND NOT (payment_required = TRUE AND UPPER(COALESCE(payment_status::TEXT, '')) = 'PENDING_REVIEW'))
              OR (payment_required = TRUE AND UPPER(COALESCE(payment_status::TEXT, '')) IN ('PENDING_PAYMENT', 'PAYMENT_REQUIRED', 'AWAITING_PAYMENT', 'REQUIRED', 'REJECTED'))
          )
    ) INTO v_has_outstanding_pay;

    v_has_rejected_item := v_has_outstanding_pay
        OR (v_req.faculty_status = 'REJECTED' AND UPPER(COALESCE(v_req.attendance_shortage_payment_status, '')) <> 'PENDING_REVIEW');

    SELECT (COUNT(*) FILTER (WHERE status = 'APPROVED') = 3)
    INTO v_all_three_approved
    FROM public.clearance_items
    WHERE request_id = p_request_id
      AND authority IN ('library', 'accounts', 'lab');

    IF v_has_rejected_item THEN
        RETURN 'ACTION_REQUIRED'::public.request_status;
    END IF;

    IF v_has_pending_review_pay OR UPPER(COALESCE(v_req.attendance_shortage_payment_status, '')) = 'PENDING_REVIEW' THEN
        RETURN 'PAYMENT_VERIFICATION_PENDING'::public.request_status;
    END IF;

    IF v_req.faculty_status = 'APPROVED' AND v_all_three_approved THEN
        RETURN 'HOD_REVIEW'::public.request_status;
    END IF;

    IF v_req.faculty_status = 'APPROVED' THEN
        RETURN 'IN_REVIEW'::public.request_status;
    END IF;

    RETURN 'PENDING_FACULTY_REVIEW'::public.request_status;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.review_payment_evidence(
    p_submission_id UUID,
    p_reviewer_id UUID,
    p_confirm BOOLEAN,
    p_remarks TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
    v_sub RECORD;
    v_item RECORD;
    v_req RECORD;
    v_reviewer RECORD;
BEGIN
    SELECT * INTO v_sub FROM public.payment_submissions WHERE id = p_submission_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Payment submission not found';
    END IF;

    SELECT * INTO v_item FROM public.clearance_items WHERE id = v_sub.clearance_item_id;
    SELECT * INTO v_req FROM public.no_due_requests WHERE id = v_sub.request_id;
    SELECT * INTO v_reviewer FROM public.profiles WHERE id = p_reviewer_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Reviewer profile not found';
    END IF;

    IF COALESCE(v_reviewer.is_active, FALSE) = FALSE
       OR COALESCE(v_reviewer.is_verified, FALSE) = FALSE
       OR v_reviewer.verification_status <> 'VERIFIED' THEN
        RAISE EXCEPTION 'Unauthorized: Reviewer account must be active and verified.';
    END IF;

    -- Enforce strict authority isolation: Library/Accounts/Lab can only review their own department payments
    IF v_item IS NOT NULL THEN
        IF (v_item.authority = 'library' AND v_reviewer.role <> 'library_staff')
           OR (v_item.authority = 'accounts' AND v_reviewer.role <> 'accounts_staff')
           OR (v_item.authority = 'lab' AND (
               v_reviewer.role <> 'lab_staff'
               OR NOT public.check_user_department_match(p_reviewer_id, v_req.department)
           )) THEN
            RAISE EXCEPTION 'Unauthorized: Only the responsible % reviewer can verify or reject this payment.', v_item.authority;
        END IF;
    END IF;

    IF NOT p_confirm AND length(trim(coalesce(p_remarks, ''))) = 0 THEN
        RAISE EXCEPTION 'A rejection reason is mandatory when rejecting payment evidence.';
    END IF;

    IF p_confirm THEN
        UPDATE public.payment_submissions
        SET verification_status = 'CONFIRMED',
            reviewer_remarks = COALESCE(NULLIF(trim(p_remarks), ''), 'Payment evidence verified.'),
            rejection_reason = NULL,
            verified_by = p_reviewer_id,
            verified_at = timezone('utc'::text, now())
        WHERE id = p_submission_id;

        IF v_item IS NOT NULL THEN
            UPDATE public.clearance_items
            SET payment_status = 'CONFIRMED',
                status = 'PENDING',
                updated_at = timezone('utc'::text, now())
            WHERE id = v_sub.clearance_item_id;

            IF v_item.authority = 'library' THEN
                UPDATE public.no_due_requests SET library_status = 'PENDING' WHERE id = v_item.request_id;
            ELSIF v_item.authority = 'accounts' THEN
                UPDATE public.no_due_requests SET accounts_status = 'PENDING' WHERE id = v_item.request_id;
            ELSIF v_item.authority = 'lab' THEN
                UPDATE public.no_due_requests SET lab_status = 'PENDING' WHERE id = v_item.request_id;
            END IF;
        END IF;

        UPDATE public.no_due_requests
        SET status = public.compute_request_overall_status(v_req.id),
            updated_at = timezone('utc'::text, now())
        WHERE id = v_req.id;
    ELSE
        UPDATE public.payment_submissions
        SET verification_status = 'REJECTED',
            reviewer_remarks = trim(p_remarks),
            rejection_reason = trim(p_remarks),
            verified_by = p_reviewer_id,
            verified_at = timezone('utc'::text, now())
        WHERE id = p_submission_id;

        IF v_item IS NOT NULL THEN
            UPDATE public.clearance_items
            SET payment_status = 'REJECTED',
                updated_at = timezone('utc'::text, now())
            WHERE id = v_sub.clearance_item_id;
        END IF;

        UPDATE public.no_due_requests
        SET status = public.compute_request_overall_status(v_req.id),
            updated_at = timezone('utc'::text, now())
        WHERE id = v_req.id;
    END IF;

    PERFORM public.log_audit_event(
        p_reviewer_id,
        v_reviewer.role::text,
        CASE WHEN p_confirm THEN 'CONFIRM_PAYMENT_EVIDENCE' ELSE 'REJECT_PAYMENT_EVIDENCE' END,
        'payment_submissions',
        p_submission_id::text,
        jsonb_build_object('verification_status', 'PENDING_REVIEW'),
        jsonb_build_object('confirmed', p_confirm, 'authority', COALESCE(v_item.authority::text, 'department'))
    );

    RETURN jsonb_build_object('success', true, 'confirmed', p_confirm);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
