-- ==============================================================================
-- CAUVERY INSTITUTE OF TECHNOLOGY - CLEARANCE SYSTEM
-- Migration: 20261214000001_unified_department_approval_rejection.sql
-- Purpose:
--   Align backend PostgreSQL workflow rules across Faculty, Library, Accounts,
--   and Lab:
--   1. Enforce reviewer verification and Lab department isolation in
--      process_clearance_decision
--   2. Preserve existing payment confirmation checks before approval
--   3. Prevent rejecting an already Approved / Completed clearance item
--   4. Support predefined rejection reasons ('no_assignment',
--      'attendance_shortage', 'other') with mandatory explanation ONLY for 'other'
--   5. Sync library_status / accounts_status / lab_status and rejected subject
--      rows back to PENDING/AWAITING_APPROVAL on student resubmission while
--      preserving unaffected approved departments
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.process_clearance_decision(
    p_item_id UUID,
    p_reviewer_id UUID,
    p_decision TEXT, -- 'approve' or 'reject'
    p_remarks TEXT DEFAULT NULL,
    p_rejection_category rejection_category_type DEFAULT NULL,
    p_payment_required BOOLEAN DEFAULT false,
    p_payment_amount NUMERIC DEFAULT NULL,
    p_payment_qr_id UUID DEFAULT NULL,
    p_payment_instructions TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
    v_item RECORD;
    v_req RECORD;
    v_reviewer RECORD;
    v_all_approved BOOLEAN;
    v_resolved_remarks TEXT;
BEGIN
    SELECT * INTO v_item FROM public.clearance_items WHERE id = p_item_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Clearance item not found';
    END IF;

    SELECT * INTO v_req FROM public.no_due_requests WHERE id = v_item.request_id;

    -- Stage Dependency: Faculty verification must be approved first
    IF v_req.faculty_status != 'APPROVED' THEN
        RAISE EXCEPTION 'Cannot review clearance: Faculty academic verification is not yet approved.';
    END IF;

    SELECT * INTO v_reviewer FROM public.profiles WHERE id = p_reviewer_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Reviewer profile not found';
    END IF;

    IF v_reviewer.role != 'admin' AND (COALESCE(v_reviewer.is_verified, FALSE) = FALSE OR v_reviewer.verification_status != 'VERIFIED') THEN
        RAISE EXCEPTION 'Unauthorized: Staff account must be institutionally verified before deciding clearance.';
    END IF;

    IF v_reviewer.role = 'admin' THEN
        RAISE EXCEPTION 'Unauthorized: Admin cannot directly decide departmental clearances.';
    END IF;

    IF (v_item.authority = 'library' AND v_reviewer.role != 'library_staff') OR
       (v_item.authority = 'accounts' AND v_reviewer.role != 'accounts_staff') OR
       (v_item.authority = 'lab' AND v_reviewer.role != 'lab_staff') THEN
        RAISE EXCEPTION 'Unauthorized: Your role cannot review this clearance authority.';
    END IF;

    -- Strict department isolation for Lab staff
    IF v_reviewer.role = 'lab_staff' AND COALESCE(v_reviewer.department, '') != COALESCE(v_req.department, '') THEN
        RAISE EXCEPTION 'Access Denied: Laboratory staff can only decide requests for their assigned department.';
    END IF;

    IF p_decision = 'reject' AND v_item.status = 'APPROVED' THEN
        RAISE EXCEPTION 'Clearance for % is already Approved / Completed and cannot be rejected.', v_item.authority;
    END IF;

    IF p_decision = 'approve' THEN
        -- Retain existing payment check before approval
        IF COALESCE(v_item.payment_required, FALSE) = TRUE
           AND UPPER(COALESCE(v_item.payment_status::TEXT, '')) NOT IN ('CONFIRMED', 'VERIFIED_BY_FACULTY', 'NOT_REQUIRED') THEN
            RAISE EXCEPTION 'Approval Blocked: Required % payment must be verified before approving clearance.', v_item.authority;
        END IF;

        v_resolved_remarks := COALESCE(NULLIF(TRIM(COALESCE(p_remarks, '')), ''), 'Clearance verified. All dues and departmental requirements satisfied.');

        UPDATE public.clearance_items
        SET status = 'APPROVED',
            remarks = v_resolved_remarks,
            reviewed_by = p_reviewer_id,
            reviewed_at = timezone('utc'::text, now()),
            payment_required = false,
            payment_status = 'NOT_REQUIRED',
            updated_at = timezone('utc'::text, now())
        WHERE id = p_item_id;

        IF v_item.authority = 'library' THEN
            UPDATE public.no_due_requests SET library_status = 'APPROVED' WHERE id = v_item.request_id;
        ELSIF v_item.authority = 'accounts' THEN
            UPDATE public.no_due_requests SET accounts_status = 'APPROVED' WHERE id = v_item.request_id;
        ELSIF v_item.authority = 'lab' THEN
            UPDATE public.no_due_requests SET lab_status = 'APPROVED' WHERE id = v_item.request_id;
        END IF;

        SELECT (
            COUNT(*) FILTER (WHERE status = 'APPROVED') = 3
        ) INTO v_all_approved
        FROM public.clearance_items
        WHERE request_id = v_item.request_id;

        IF v_all_approved AND v_req.faculty_status = 'APPROVED' THEN
            UPDATE public.no_due_requests
            SET status = 'HOD_REVIEW',
                updated_at = timezone('utc'::text, now())
            WHERE id = v_item.request_id;
        END IF;

        PERFORM public.create_notification(
            v_req.student_id,
            initcap(v_item.authority::text) || ' Clearance Approved',
            'Your ' || v_item.authority::text || ' clearance has been approved.',
            'success',
            '/student'
        );

    ELSIF p_decision = 'reject' THEN
        IF p_rejection_category IS NULL THEN
            RAISE EXCEPTION 'Rejection category is mandatory';
        END IF;

        IF p_rejection_category = 'other' AND length(trim(coalesce(p_remarks, ''))) = 0 THEN
            RAISE EXCEPTION 'Explanation is mandatory when category "other" is selected.';
        END IF;

        v_resolved_remarks := COALESCE(
            NULLIF(TRIM(COALESCE(p_remarks, '')), ''),
            CASE
                WHEN p_rejection_category = 'attendance_shortage' THEN 'Attendance Shortage — department attendance fine payment required before review.'
                ELSE 'No Assignment submitted or coursework pending completion.'
            END
        );

        IF p_payment_required THEN
            IF p_payment_amount IS NULL OR p_payment_amount <= 0 THEN
                RAISE EXCEPTION 'A positive payment amount is required when payment is requested.';
            END IF;
            IF p_payment_qr_id IS NULL THEN
                RAISE EXCEPTION 'A configured payment QR must be selected.';
            END IF;
        END IF;

        UPDATE public.clearance_items
        SET status = 'REJECTED',
            remarks = v_resolved_remarks,
            reviewed_by = p_reviewer_id,
            reviewed_at = timezone('utc'::text, now()),
            payment_required = p_payment_required,
            payment_amount = p_payment_amount,
            payment_qr_id = p_payment_qr_id,
            payment_instructions = p_payment_instructions,
            payment_status = CASE WHEN p_payment_required THEN 'PENDING_PAYMENT'::payment_status ELSE 'NOT_REQUIRED'::payment_status END,
            updated_at = timezone('utc'::text, now())
        WHERE id = p_item_id;

        IF v_item.authority = 'library' THEN
            UPDATE public.no_due_requests SET library_status = 'REJECTED', status = 'ACTION_REQUIRED' WHERE id = v_item.request_id;
        ELSIF v_item.authority = 'accounts' THEN
            UPDATE public.no_due_requests SET accounts_status = 'REJECTED', status = 'ACTION_REQUIRED' WHERE id = v_item.request_id;
        ELSIF v_item.authority = 'lab' THEN
            UPDATE public.no_due_requests SET lab_status = 'REJECTED', status = 'ACTION_REQUIRED' WHERE id = v_item.request_id;
        END IF;

        INSERT INTO public.rejection_history (
            request_id,
            clearance_item_id,
            authority_or_stage,
            rejection_category,
            explanation,
            payment_required,
            payment_amount,
            rejected_by,
            previous_status,
            resulting_status
        ) VALUES (
            v_item.request_id,
            p_item_id,
            v_item.authority::text,
            p_rejection_category,
            v_resolved_remarks,
            p_payment_required,
            p_payment_amount,
            p_reviewer_id,
            v_item.status::text,
            'REJECTED'
        );

        PERFORM public.create_notification(
            v_req.student_id,
            initcap(v_item.authority::text) || ' Clearance Action Required',
            'Your ' || v_item.authority::text || ' clearance was rejected: ' || v_resolved_remarks ||
            CASE WHEN p_payment_required THEN ' (Payment required: ₹' || p_payment_amount::text || ')' ELSE '' END,
            'action_required',
            '/student'
        );
    ELSE
        RAISE EXCEPTION 'Invalid decision. Must be approve or reject.';
    END IF;

    PERFORM public.log_audit_event(
        p_reviewer_id,
        v_reviewer.role::text,
        CASE WHEN p_decision = 'approve' THEN 'CLEARANCE_DECISION_APPROVE' ELSE 'CLEARANCE_DECISION_REJECT' END,
        'clearance_items',
        p_item_id::text,
        jsonb_build_object('status', v_item.status),
        jsonb_build_object('decision', p_decision, 'remarks', v_resolved_remarks, 'category', p_rejection_category)
    );

    RETURN jsonb_build_object('success', true, 'decision', p_decision);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.resubmit_clearance_request(
    p_request_id UUID,
    p_student_id UUID,
    p_comments TEXT
)
RETURNS JSONB AS $$
DECLARE
    v_req RECORD;
    v_has_rejected_subject BOOLEAN := FALSE;
BEGIN
    SELECT * INTO v_req FROM public.no_due_requests WHERE id = p_request_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Clearance request not found';
    END IF;

    IF v_req.student_id != p_student_id THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM public.subject_attendance_records
        WHERE request_id = p_request_id
          AND approval_status = 'REJECTED'
    ) INTO v_has_rejected_subject;

    IF v_req.status NOT IN ('ACTION_REQUIRED', 'RESUBMISSION_REQUIRED', 'REJECTED') AND NOT v_has_rejected_subject THEN
        RAISE EXCEPTION 'Request is not currently in a resubmittable state';
    END IF;

    INSERT INTO public.resubmission_history (
        request_id,
        student_id,
        resubmitted_stage,
        student_comments
    ) VALUES (
        p_request_id,
        p_student_id,
        v_req.status::text,
        p_comments
    );

    -- Reopen only REJECTED subject rows while preserving already-APPROVED subjects
    IF v_has_rejected_subject THEN
        UPDATE public.subject_attendance_records
        SET approval_status = CASE
                WHEN status = 'ENTERED' AND attendance_percentage IS NOT NULL THEN 'AWAITING_APPROVAL'
                ELSE 'WAITING_FOR_ATTENDANCE'
            END,
            updated_at = timezone('utc'::text, now())
        WHERE request_id = p_request_id
          AND approval_status = 'REJECTED';
    END IF;

    -- Reopen only affected clearance departments while preserving unaffected approvals
    IF v_req.faculty_status = 'REJECTED' THEN
        UPDATE public.no_due_requests
        SET faculty_status = 'PENDING',
            status = 'SUBMITTED',
            updated_at = timezone('utc'::text, now())
        WHERE id = p_request_id;
    ELSIF v_has_rejected_subject AND v_req.faculty_status != 'APPROVED' THEN
        UPDATE public.no_due_requests
        SET status = 'PENDING_FACULTY_REVIEW',
            updated_at = timezone('utc'::text, now())
        WHERE id = p_request_id;
    ELSE
        UPDATE public.clearance_items
        SET status = 'PENDING',
            updated_at = timezone('utc'::text, now())
        WHERE request_id = p_request_id AND status = 'REJECTED';

        UPDATE public.no_due_requests
        SET library_status = CASE WHEN library_status = 'REJECTED' THEN 'PENDING'::stage_status ELSE library_status END,
            accounts_status = CASE WHEN accounts_status = 'REJECTED' THEN 'PENDING'::stage_status ELSE accounts_status END,
            lab_status = CASE WHEN lab_status = 'REJECTED' THEN 'PENDING'::stage_status ELSE lab_status END,
            status = 'IN_REVIEW',
            updated_at = timezone('utc'::text, now())
        WHERE id = p_request_id;
    END IF;

    PERFORM public.log_audit_event(
        p_student_id,
        'student',
        'RESUBMIT_REQUEST',
        'no_due_requests',
        p_request_id::text,
        jsonb_build_object('previous_status', v_req.status),
        jsonb_build_object('comments', p_comments)
    );

    RETURN jsonb_build_object('success', true, 'message', 'Request successfully resubmitted on same request ID');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
