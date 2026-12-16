-- ==============================================================================
-- CAUVERY INSTITUTE OF TECHNOLOGY - CLEARANCE SYSTEM
-- Migration: 20261215000002_department_specific_workflows_and_isolation.sql
-- Purpose:
--   Separate Library, Accounts, and Lab workflows at the database layer:
--   1. Support department-specific rejection reasons cleanly on rejection_history
--      and clearance_decisions while preserving Faculty rejection reasons.
--   2. Provide dedicated isolated stored procedures:
--        - public.process_library_clearance(...)
--        - public.process_accounts_clearance(...)
--        - public.process_lab_clearance(...)
--      so each authority modifies only its own clearance item, request stage column
--      (library_status / accounts_status / lab_status), payments, and audit trail.
--   3. Keep public.process_clearance_decision(...) compatible by dispatching to
--      the matching department function.
-- ==============================================================================

-- 1. Support department-specific rejection reasons cleanly on rejection_history
ALTER TABLE IF EXISTS public.rejection_history
    ALTER COLUMN rejection_category TYPE TEXT USING rejection_category::TEXT;

ALTER TABLE IF EXISTS public.rejection_history
    DROP CONSTRAINT IF EXISTS rejection_history_rejection_category_check;

ALTER TABLE IF EXISTS public.rejection_history
    ADD CONSTRAINT rejection_history_rejection_category_check
    CHECK (
        rejection_category IN (
            'no_assignment',
            'attendance_shortage',
            'assignment_pending',
            'overdue_books',
            'library_fine_due',
            'library_card_pending',
            'tuition_fee_due',
            'exam_or_misc_fee_due',
            'fee_receipt_unverified',
            'unreturned_equipment',
            'lab_breakage_due',
            'incomplete_lab_record',
            'other'
        )
    );

-- 2. Shared internal isolated executor validating expected authority & its rejection catalog
CREATE OR REPLACE FUNCTION public._execute_department_clearance_decision(
    p_expected_authority TEXT,
    p_item_id UUID,
    p_reviewer_id UUID,
    p_decision TEXT,
    p_remarks TEXT DEFAULT NULL,
    p_rejection_category TEXT DEFAULT NULL,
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
    v_resolved_remarks TEXT;
    v_cycle INTEGER;
    v_norm_cat TEXT;
    v_allowed_cats TEXT[];
BEGIN
    IF p_expected_authority NOT IN ('library', 'accounts', 'lab') THEN
        RAISE EXCEPTION 'Invalid department clearance authority: %', p_expected_authority;
    END IF;

    SELECT * INTO v_item FROM public.clearance_items WHERE id = p_item_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Clearance item not found';
    END IF;

    IF v_item.authority::TEXT <> p_expected_authority THEN
        RAISE EXCEPTION 'Authority Mismatch: Expected % clearance item, got %.', p_expected_authority, v_item.authority;
    END IF;

    SELECT * INTO v_req FROM public.no_due_requests WHERE id = v_item.request_id FOR UPDATE;
    IF v_req.faculty_status <> 'APPROVED' THEN
        RAISE EXCEPTION 'Cannot review clearance: Faculty academic verification is not yet approved.';
    END IF;

    SELECT * INTO v_reviewer FROM public.profiles WHERE id = p_reviewer_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Reviewer profile not found';
    END IF;

    IF COALESCE(v_reviewer.is_verified, FALSE) = FALSE OR v_reviewer.verification_status <> 'VERIFIED' THEN
        RAISE EXCEPTION 'Unauthorized: Staff account must be institutionally verified before deciding clearance.';
    END IF;

    IF v_reviewer.role = 'admin' THEN
        RAISE EXCEPTION 'Unauthorized: Admin cannot directly decide departmental clearances.';
    END IF;

    IF (p_expected_authority = 'library' AND v_reviewer.role <> 'library_staff') OR
       (p_expected_authority = 'accounts' AND v_reviewer.role <> 'accounts_staff') OR
       (p_expected_authority = 'lab' AND v_reviewer.role <> 'lab_staff') THEN
        RAISE EXCEPTION 'Unauthorized: Your role cannot review % clearance.', p_expected_authority;
    END IF;

    IF p_expected_authority = 'lab' AND NOT public.check_user_department_match(p_reviewer_id, COALESCE(v_req.department, '')) THEN
        RAISE EXCEPTION 'Access Denied: Laboratory staff can only decide requests for their assigned department.';
    END IF;

    IF v_item.status = 'APPROVED' THEN
        IF p_decision = 'approve' THEN
            RAISE EXCEPTION 'Clearance for % is already Approved / Completed and cannot be approved again.', p_expected_authority;
        ELSE
            RAISE EXCEPTION 'Clearance for % is already Approved / Completed and cannot be rejected.', p_expected_authority;
        END IF;
    END IF;

    IF v_item.status = 'REJECTED' THEN
        IF p_decision = 'approve' THEN
            RAISE EXCEPTION 'Clearance for % is currently Rejected. Student resubmission or payment verification is required before approval.', p_expected_authority;
        ELSE
            RAISE EXCEPTION 'Clearance for % is already Rejected and cannot be rejected again until resubmitted.', p_expected_authority;
        END IF;
    END IF;

    v_cycle := COALESCE(v_item.decision_cycle, 1);

    IF p_decision = 'approve' THEN
        IF COALESCE(v_item.payment_required, FALSE) = TRUE
           AND UPPER(COALESCE(v_item.payment_status::TEXT, '')) NOT IN ('CONFIRMED', 'VERIFIED_BY_FACULTY', 'NOT_REQUIRED') THEN
            RAISE EXCEPTION 'Approval Blocked: Required % payment must be verified before approving clearance.', p_expected_authority;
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

        IF p_expected_authority = 'library' THEN
            UPDATE public.no_due_requests SET library_status = 'APPROVED' WHERE id = v_item.request_id;
        ELSIF p_expected_authority = 'accounts' THEN
            UPDATE public.no_due_requests SET accounts_status = 'APPROVED' WHERE id = v_item.request_id;
        ELSIF p_expected_authority = 'lab' THEN
            UPDATE public.no_due_requests SET lab_status = 'APPROVED' WHERE id = v_item.request_id;
        END IF;

        INSERT INTO public.clearance_decisions (
            request_id, clearance_item_id, authority, department, student_id,
            reviewer_id, reviewer_name, decision, remarks, cycle
        ) VALUES (
            v_item.request_id, p_item_id, p_expected_authority, v_req.department, v_req.student_id,
            p_reviewer_id, v_reviewer.full_name, 'APPROVED', v_resolved_remarks, v_cycle
        );

        UPDATE public.no_due_requests
        SET status = public.compute_request_overall_status(v_item.request_id),
            updated_at = timezone('utc'::text, now())
        WHERE id = v_item.request_id;

        PERFORM public.create_notification(
            v_req.student_id,
            initcap(p_expected_authority) || ' Clearance Approved',
            'Your ' || p_expected_authority || ' clearance has been approved.',
            'success',
            '/student'
        );

    ELSIF p_decision = 'reject' THEN
        v_norm_cat := LOWER(TRIM(COALESCE(p_rejection_category, '')));
        IF v_norm_cat = '' THEN
            RAISE EXCEPTION 'Rejection category is mandatory';
        END IF;

        IF p_expected_authority = 'library' THEN
            v_allowed_cats := ARRAY['overdue_books', 'library_fine_due', 'library_card_pending', 'attendance_shortage', 'no_assignment', 'assignment_pending', 'other'];
        ELSIF p_expected_authority = 'accounts' THEN
            v_allowed_cats := ARRAY['tuition_fee_due', 'exam_or_misc_fee_due', 'fee_receipt_unverified', 'attendance_shortage', 'no_assignment', 'assignment_pending', 'other'];
        ELSE
            v_allowed_cats := ARRAY['unreturned_equipment', 'lab_breakage_due', 'incomplete_lab_record', 'attendance_shortage', 'no_assignment', 'assignment_pending', 'other'];
        END IF;

        IF NOT (v_norm_cat = ANY(v_allowed_cats)) THEN
            RAISE EXCEPTION 'Invalid rejection reason "%" for % clearance.', v_norm_cat, p_expected_authority;
        END IF;

        IF v_norm_cat = 'other' AND length(trim(coalesce(p_remarks, ''))) = 0 THEN
            RAISE EXCEPTION 'Explanation is mandatory when category "other" is selected.';
        END IF;

        v_resolved_remarks := COALESCE(
            NULLIF(TRIM(COALESCE(p_remarks, '')), ''),
            CASE v_norm_cat
                WHEN 'overdue_books' THEN 'Unreturned or overdue Central Library books pending return.'
                WHEN 'library_fine_due' THEN 'Pending Library fine or damaged book settlement required.'
                WHEN 'library_card_pending' THEN 'Library borrowings or clearance slip verification pending.'
                WHEN 'tuition_fee_due' THEN 'Pending tuition or semester fee balance due in Accounts.'
                WHEN 'exam_or_misc_fee_due' THEN 'Pending examination, hostel, or institutional dues in Accounts.'
                WHEN 'fee_receipt_unverified' THEN 'Fee challan, UTR reference, or scholarship adjustment pending verification.'
                WHEN 'unreturned_equipment' THEN 'Issued laboratory equipment or apparatus remains unreturned.'
                WHEN 'lab_breakage_due' THEN 'Laboratory equipment breakage or consumable dues pending payment.'
                WHEN 'incomplete_lab_record' THEN 'Incomplete departmental laboratory record or manual.'
                WHEN 'attendance_shortage' THEN 'Attendance Shortage — department attendance fine payment required before review.'
                ELSE 'Clearance requirements pending completion.'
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

        IF p_expected_authority = 'library' THEN
            UPDATE public.no_due_requests SET library_status = 'REJECTED' WHERE id = v_item.request_id;
        ELSIF p_expected_authority = 'accounts' THEN
            UPDATE public.no_due_requests SET accounts_status = 'REJECTED' WHERE id = v_item.request_id;
        ELSIF p_expected_authority = 'lab' THEN
            UPDATE public.no_due_requests SET lab_status = 'REJECTED' WHERE id = v_item.request_id;
        END IF;

        UPDATE public.no_due_requests
        SET status = public.compute_request_overall_status(v_item.request_id),
            updated_at = timezone('utc'::text, now())
        WHERE id = v_item.request_id;

        INSERT INTO public.clearance_decisions (
            request_id, clearance_item_id, authority, department, student_id,
            reviewer_id, reviewer_name, decision, rejection_category, remarks, cycle
        ) VALUES (
            v_item.request_id, p_item_id, p_expected_authority, v_req.department, v_req.student_id,
            p_reviewer_id, v_reviewer.full_name, 'REJECTED', v_norm_cat, v_resolved_remarks, v_cycle
        );

        INSERT INTO public.rejection_history (
            request_id, clearance_item_id, authority_or_stage, rejection_category,
            explanation, payment_required, payment_amount, rejected_by, previous_status, resulting_status
        ) VALUES (
            v_item.request_id, p_item_id, p_expected_authority, v_norm_cat,
            v_resolved_remarks, p_payment_required, p_payment_amount, p_reviewer_id, v_item.status::text, 'REJECTED'
        );

        PERFORM public.create_notification(
            v_req.student_id,
            initcap(p_expected_authority) || ' Clearance Action Required',
            'Your ' || p_expected_authority || ' clearance was rejected: ' || v_resolved_remarks ||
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
        jsonb_build_object('status', v_item.status, 'authority', p_expected_authority),
        jsonb_build_object('decision', p_decision, 'authority', p_expected_authority, 'remarks', v_resolved_remarks, 'category', v_norm_cat, 'cycle', v_cycle)
    );

    RETURN jsonb_build_object('success', true, 'authority', p_expected_authority, 'decision', p_decision, 'cycle', v_cycle);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Explicit Independent RPCs for Library, Accounts, and Lab
CREATE OR REPLACE FUNCTION public.process_library_clearance(
    p_item_id UUID,
    p_reviewer_id UUID,
    p_decision TEXT,
    p_remarks TEXT DEFAULT NULL,
    p_rejection_category TEXT DEFAULT NULL,
    p_payment_required BOOLEAN DEFAULT false,
    p_payment_amount NUMERIC DEFAULT NULL,
    p_payment_qr_id UUID DEFAULT NULL,
    p_payment_instructions TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
BEGIN
    RETURN public._execute_department_clearance_decision(
        'library', p_item_id, p_reviewer_id, p_decision, p_remarks,
        p_rejection_category, p_payment_required, p_payment_amount, p_payment_qr_id, p_payment_instructions
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.process_accounts_clearance(
    p_item_id UUID,
    p_reviewer_id UUID,
    p_decision TEXT,
    p_remarks TEXT DEFAULT NULL,
    p_rejection_category TEXT DEFAULT NULL,
    p_payment_required BOOLEAN DEFAULT false,
    p_payment_amount NUMERIC DEFAULT NULL,
    p_payment_qr_id UUID DEFAULT NULL,
    p_payment_instructions TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
BEGIN
    RETURN public._execute_department_clearance_decision(
        'accounts', p_item_id, p_reviewer_id, p_decision, p_remarks,
        p_rejection_category, p_payment_required, p_payment_amount, p_payment_qr_id, p_payment_instructions
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.process_lab_clearance(
    p_item_id UUID,
    p_reviewer_id UUID,
    p_decision TEXT,
    p_remarks TEXT DEFAULT NULL,
    p_rejection_category TEXT DEFAULT NULL,
    p_payment_required BOOLEAN DEFAULT false,
    p_payment_amount NUMERIC DEFAULT NULL,
    p_payment_qr_id UUID DEFAULT NULL,
    p_payment_instructions TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
BEGIN
    RETURN public._execute_department_clearance_decision(
        'lab', p_item_id, p_reviewer_id, p_decision, p_remarks,
        p_rejection_category, p_payment_required, p_payment_amount, p_payment_qr_id, p_payment_instructions
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Route unified process_clearance_decision safely to isolated department workflows
CREATE OR REPLACE FUNCTION public.process_clearance_decision(
    p_item_id UUID,
    p_reviewer_id UUID,
    p_decision TEXT,
    p_remarks TEXT DEFAULT NULL,
    p_rejection_category TEXT DEFAULT NULL,
    p_payment_required BOOLEAN DEFAULT false,
    p_payment_amount NUMERIC DEFAULT NULL,
    p_payment_qr_id UUID DEFAULT NULL,
    p_payment_instructions TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
    v_auth TEXT;
BEGIN
    SELECT authority::TEXT INTO v_auth FROM public.clearance_items WHERE id = p_item_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Clearance item not found';
    END IF;

    IF v_auth = 'library' THEN
        RETURN public.process_library_clearance(
            p_item_id, p_reviewer_id, p_decision, p_remarks,
            p_rejection_category, p_payment_required, p_payment_amount, p_payment_qr_id, p_payment_instructions
        );
    ELSIF v_auth = 'accounts' THEN
        RETURN public.process_accounts_clearance(
            p_item_id, p_reviewer_id, p_decision, p_remarks,
            p_rejection_category, p_payment_required, p_payment_amount, p_payment_qr_id, p_payment_instructions
        );
    ELSIF v_auth = 'lab' THEN
        RETURN public.process_lab_clearance(
            p_item_id, p_reviewer_id, p_decision, p_remarks,
            p_rejection_category, p_payment_required, p_payment_amount, p_payment_qr_id, p_payment_instructions
        );
    ELSE
        RAISE EXCEPTION 'Unsupported clearance authority: %', v_auth;
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
