-- ==============================================================================
-- CAUVERY INSTITUTE OF TECHNOLOGY - CLEARANCE SYSTEM
-- Migration: 20261215000001_final_approval_and_duplicate_guards.sql
-- Purpose:
--   Prevent repeated approval or rejection after task completion across
--   Faculty, Library, Accounts, and Lab:
--   1. Add monotonic decision_cycle columns and unique decision-cycle constraints
--      so simultaneous or repeated APPROVE/REJECT decisions cannot create duplicates.
--   2. Create clearance_decisions table for complete Library/Accounts/Lab history.
--   3. Update check_subject_attendance_lock() to block re-decisions on both
--      APPROVED and REJECTED subjects unless reopened via authorized resubmission
--      or payment verification cycle.
--   4. Update process_clearance_decision() with row locking (FOR UPDATE), strict
--      APPROVED/REJECTED finality checks, and immutable clearance_decisions audit.
--   5. Update review_payment_evidence() and resubmit_clearance_request() to
--      increment decision_cycle only on rejected tasks while preserving approved ones.
-- ==============================================================================

-- 1. Cycle tracking columns & unique decision indexes
ALTER TABLE IF EXISTS public.subject_attendance_records
    ADD COLUMN IF NOT EXISTS decision_cycle INTEGER NOT NULL DEFAULT 1;

ALTER TABLE IF EXISTS public.clearance_items
    ADD COLUMN IF NOT EXISTS decision_cycle INTEGER NOT NULL DEFAULT 1;

ALTER TABLE IF EXISTS public.teacher_approval_decisions
    ADD COLUMN IF NOT EXISTS rejection_category TEXT,
    ADD COLUMN IF NOT EXISTS cycle INTEGER NOT NULL DEFAULT 1;

CREATE UNIQUE INDEX IF NOT EXISTS uq_teacher_decision_per_cycle
    ON public.teacher_approval_decisions (subject_record_id, faculty_id, cycle)
    WHERE subject_record_id IS NOT NULL AND decision IN ('APPROVE', 'REJECT');

-- 2. Clearance Decisions table (Library, Accounts, Lab activity & history)
CREATE TABLE IF NOT EXISTS public.clearance_decisions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id UUID NOT NULL REFERENCES public.no_due_requests(id) ON DELETE CASCADE,
    clearance_item_id UUID NOT NULL REFERENCES public.clearance_items(id) ON DELETE CASCADE,
    authority TEXT NOT NULL CHECK (authority IN ('library', 'accounts', 'lab')),
    department TEXT,
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    reviewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    reviewer_name TEXT NOT NULL,
    decision TEXT NOT NULL CHECK (decision IN ('APPROVED', 'REJECTED')),
    rejection_category TEXT,
    remarks TEXT,
    cycle INTEGER NOT NULL DEFAULT 1,
    decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_clearance_decision_per_cycle
    ON public.clearance_decisions (clearance_item_id, cycle);

CREATE INDEX IF NOT EXISTS idx_clearance_decisions_req ON public.clearance_decisions(request_id);
CREATE INDEX IF NOT EXISTS idx_clearance_decisions_auth ON public.clearance_decisions(authority);
CREATE INDEX IF NOT EXISTS idx_clearance_decisions_rev ON public.clearance_decisions(reviewer_id);

ALTER TABLE public.clearance_decisions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Clearance decisions viewable by authorized staff, student, HOD, and admin" ON public.clearance_decisions;
CREATE POLICY "Clearance decisions viewable by authorized staff, student, HOD, and admin"
ON public.clearance_decisions FOR SELECT TO authenticated
USING (
    student_id = auth.uid()
    OR reviewer_id = auth.uid()
    OR (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('admin', 'hod')
    OR (authority = 'library' AND (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'library_staff')
    OR (authority = 'accounts' AND (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'accounts_staff')
    OR (
        authority = 'lab'
        AND (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'lab_staff'
        AND public.check_user_department_match(auth.uid(), COALESCE(department, ''))
    )
);

-- 3. Strengthen subject attendance lock trigger to enforce terminal APPROVED and resubmission-gated REJECTED
CREATE OR REPLACE FUNCTION public.check_subject_attendance_lock()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        -- Once APPROVED & locked, prevent repeated approval, rejection, correction, or ordinary edits
        IF OLD.is_locked = TRUE OR OLD.approval_status = 'APPROVED' THEN
            IF (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' THEN
                NULL;
            ELSE
                RAISE EXCEPTION 'Decision Blocked: Subject "%" is already Approved / Completed and cannot be approved, rejected, or modified again.', OLD.subject_name;
            END IF;
        END IF;

        -- Once REJECTED, block re-approval/re-rejection/edits unless reopened in a new decision cycle
        IF OLD.approval_status = 'REJECTED' THEN
            IF COALESCE(NEW.decision_cycle, 1) > COALESCE(OLD.decision_cycle, 1)
               AND NEW.approval_status IN ('AWAITING_APPROVAL', 'WAITING_FOR_ATTENDANCE') THEN
                NULL;
            ELSIF (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' THEN
                NULL;
            ELSE
                RAISE EXCEPTION 'Decision Blocked: Subject "%" is already Rejected and awaiting student resubmission or payment verification before another decision can be recorded.', OLD.subject_name;
            END IF;
        END IF;

        -- Enforce that attendance counts are saved first before approving or rejecting
        IF NEW.approval_status IN ('APPROVED', 'REJECTED')
           AND (OLD.approval_status IS DISTINCT FROM NEW.approval_status) THEN
            IF COALESCE(OLD.status, '') <> 'ENTERED'
               OR OLD.classes_held IS NULL OR OLD.classes_held <= 0
               OR OLD.classes_attended IS NULL OR OLD.classes_attended < 0 OR OLD.classes_attended > OLD.classes_held
               OR OLD.attendance_percentage IS NULL THEN
                RAISE EXCEPTION 'Decision Blocked: Valid attendance (Total Conducted > 0 and Attended <= Conducted) must be entered and saved before approving or rejecting "%".', NEW.subject_name;
            END IF;
        END IF;
    ELSE
        IF NEW.approval_status IN ('APPROVED', 'REJECTED') THEN
            IF NEW.status <> 'ENTERED'
               OR NEW.classes_held IS NULL OR NEW.classes_held <= 0
               OR NEW.classes_attended IS NULL OR NEW.classes_attended < 0 OR NEW.classes_attended > NEW.classes_held
               OR NEW.attendance_percentage IS NULL THEN
                RAISE EXCEPTION 'Insert Blocked: Valid attendance must be entered and saved before setting approval status for "%".', NEW.subject_name;
            END IF;
        END IF;
    END IF;

    -- Validate and auto-calculate percentage whenever class counts are present
    IF NEW.classes_held IS NOT NULL OR NEW.classes_attended IS NOT NULL THEN
        IF NEW.classes_held IS NULL OR NEW.classes_held <= 0 THEN
            RAISE EXCEPTION 'Total Classes Conducted must be greater than zero.';
        END IF;
        IF NEW.classes_attended IS NULL OR NEW.classes_attended < 0 OR NEW.classes_attended > NEW.classes_held THEN
            RAISE EXCEPTION 'Classes Attended must be between 0 and Total Classes Conducted.';
        END IF;

        NEW.attendance_percentage := ROUND((NEW.classes_attended::NUMERIC / NEW.classes_held::NUMERIC) * 100.0, 2);
        NEW.status := 'ENTERED';
        IF NEW.approval_status = 'WAITING_FOR_ATTENDANCE' THEN
            NEW.approval_status := 'AWAITING_APPROVAL';
        END IF;
    END IF;

    IF NEW.approval_status = 'APPROVED' THEN
        NEW.is_locked := TRUE;
        NEW.approved_at := COALESCE(NEW.approved_at, NOW());
    ELSIF NEW.approval_status = 'REJECTED' THEN
        IF COALESCE(NULLIF(TRIM(NEW.rejection_remarks), ''), NULLIF(TRIM(NEW.approval_remarks), '')) IS NULL THEN
            RAISE EXCEPTION 'Rejection Blocked: A rejection reason is required for "%".', NEW.subject_name;
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_subject_attendance_lock ON public.subject_attendance_records;
CREATE TRIGGER trg_check_subject_attendance_lock
BEFORE INSERT OR UPDATE ON public.subject_attendance_records
FOR EACH ROW
EXECUTE FUNCTION public.check_subject_attendance_lock();

-- 4. Update transactional process_clearance_decision with row lock & finality guards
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
    v_cycle INTEGER;
BEGIN
    -- Transactional row lock prevents simultaneous duplicate decisions
    SELECT * INTO v_item FROM public.clearance_items WHERE id = p_item_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Clearance item not found';
    END IF;

    SELECT * INTO v_req FROM public.no_due_requests WHERE id = v_item.request_id FOR UPDATE;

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

    IF v_reviewer.role = 'lab_staff' AND NOT public.check_user_department_match(p_reviewer_id, COALESCE(v_req.department, '')) THEN
        RAISE EXCEPTION 'Access Denied: Laboratory staff can only decide requests for their assigned department.';
    END IF;

    -- Non-repeatability & Finality enforcement
    IF v_item.status = 'APPROVED' THEN
        IF p_decision = 'approve' THEN
            RAISE EXCEPTION 'Clearance for % is already Approved / Completed and cannot be approved again.', v_item.authority;
        ELSE
            RAISE EXCEPTION 'Clearance for % is already Approved / Completed and cannot be rejected.', v_item.authority;
        END IF;
    END IF;

    IF v_item.status = 'REJECTED' THEN
        IF p_decision = 'approve' THEN
            RAISE EXCEPTION 'Clearance for % is currently Rejected. Student resubmission or payment verification is required before approval.', v_item.authority;
        ELSE
            RAISE EXCEPTION 'Clearance for % is already Rejected and cannot be rejected again until resubmitted.', v_item.authority;
        END IF;
    END IF;

    v_cycle := COALESCE(v_item.decision_cycle, 1);

    IF p_decision = 'approve' THEN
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

        INSERT INTO public.clearance_decisions (
            request_id, clearance_item_id, authority, department, student_id,
            reviewer_id, reviewer_name, decision, remarks, cycle
        ) VALUES (
            v_item.request_id, p_item_id, v_item.authority::text, v_req.department, v_req.student_id,
            p_reviewer_id, v_reviewer.full_name, 'APPROVED', v_resolved_remarks, v_cycle
        );

        UPDATE public.no_due_requests
        SET status = public.compute_request_overall_status(v_item.request_id),
            updated_at = timezone('utc'::text, now())
        WHERE id = v_item.request_id;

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
            UPDATE public.no_due_requests SET library_status = 'REJECTED' WHERE id = v_item.request_id;
        ELSIF v_item.authority = 'accounts' THEN
            UPDATE public.no_due_requests SET accounts_status = 'REJECTED' WHERE id = v_item.request_id;
        ELSIF v_item.authority = 'lab' THEN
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
            v_item.request_id, p_item_id, v_item.authority::text, v_req.department, v_req.student_id,
            p_reviewer_id, v_reviewer.full_name, 'REJECTED', p_rejection_category::text, v_resolved_remarks, v_cycle
        );

        INSERT INTO public.rejection_history (
            request_id, clearance_item_id, authority_or_stage, rejection_category,
            explanation, payment_required, payment_amount, rejected_by, previous_status, resulting_status
        ) VALUES (
            v_item.request_id, p_item_id, v_item.authority::text, p_rejection_category,
            v_resolved_remarks, p_payment_required, p_payment_amount, p_reviewer_id, v_item.status::text, 'REJECTED'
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
        jsonb_build_object('decision', p_decision, 'remarks', v_resolved_remarks, 'category', p_rejection_category, 'cycle', v_cycle)
    );

    RETURN jsonb_build_object('success', true, 'decision', p_decision, 'cycle', v_cycle);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. Update resubmit_clearance_request & review_payment_evidence to advance decision_cycle ONLY on rejected tasks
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
    SELECT * INTO v_req FROM public.no_due_requests WHERE id = p_request_id FOR UPDATE;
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
        request_id, student_id, resubmitted_stage, student_comments
    ) VALUES (
        p_request_id, p_student_id, v_req.status::text, p_comments
    );

    IF v_has_rejected_subject THEN
        UPDATE public.subject_attendance_records
        SET approval_status = CASE
                WHEN status = 'ENTERED' AND attendance_percentage IS NOT NULL THEN 'AWAITING_APPROVAL'
                ELSE 'WAITING_FOR_ATTENDANCE'
            END,
            decision_cycle = COALESCE(decision_cycle, 1) + 1,
            updated_at = timezone('utc'::text, now())
        WHERE request_id = p_request_id
          AND approval_status = 'REJECTED';
    END IF;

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
            decision_cycle = COALESCE(decision_cycle, 1) + 1,
            updated_at = timezone('utc'::text, now())
        WHERE request_id = p_request_id AND status = 'REJECTED';

        UPDATE public.no_due_requests
        SET library_status = CASE WHEN library_status = 'REJECTED' THEN 'PENDING'::stage_status ELSE library_status END,
            accounts_status = CASE WHEN accounts_status = 'REJECTED' THEN 'PENDING'::stage_status ELSE accounts_status END,
            lab_status = CASE WHEN lab_status = 'REJECTED' THEN 'PENDING'::stage_status ELSE lab_status END,
            status = public.compute_request_overall_status(p_request_id),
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
    SELECT * INTO v_sub FROM public.payment_submissions WHERE id = p_submission_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Payment submission not found';
    END IF;

    SELECT * INTO v_item FROM public.clearance_items WHERE id = v_sub.clearance_item_id FOR UPDATE;
    SELECT * INTO v_req FROM public.no_due_requests WHERE id = v_sub.request_id FOR UPDATE;
    SELECT * INTO v_reviewer FROM public.profiles WHERE id = p_reviewer_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Reviewer profile not found';
    END IF;

    IF COALESCE(v_reviewer.is_active, FALSE) = FALSE
       OR COALESCE(v_reviewer.is_verified, FALSE) = FALSE
       OR v_reviewer.verification_status <> 'VERIFIED' THEN
        RAISE EXCEPTION 'Unauthorized: Reviewer account must be active and verified.';
    END IF;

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
            IF v_item.status <> 'APPROVED' THEN
                UPDATE public.clearance_items
                SET payment_status = 'CONFIRMED',
                    status = 'PENDING',
                    decision_cycle = COALESCE(decision_cycle, 1) + 1,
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
        ELSE
            UPDATE public.subject_attendance_records
            SET approval_status = CASE
                    WHEN status = 'ENTERED' AND attendance_percentage IS NOT NULL THEN 'AWAITING_APPROVAL'
                    ELSE 'WAITING_FOR_ATTENDANCE'
                END,
                decision_cycle = COALESCE(decision_cycle, 1) + 1,
                updated_at = timezone('utc'::text, now())
            WHERE request_id = v_req.id
              AND approval_status = 'REJECTED';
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

-- 6. Guard no_due_requests against reversing completed faculty_status or final hod_status
CREATE OR REPLACE FUNCTION public.enforce_final_stage_status_immutability()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.faculty_status = 'APPROVED' AND NEW.faculty_status IS DISTINCT FROM 'APPROVED' THEN
        IF (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' THEN
            NULL;
        ELSE
            RAISE EXCEPTION 'Academic verification for this request is already Approved / Completed and cannot be reverted or rejected.';
        END IF;
    END IF;

    IF (OLD.hod_status = 'APPROVED' OR OLD.status = 'CLEARED')
       AND (NEW.hod_status IS DISTINCT FROM 'APPROVED' OR NEW.status IS DISTINCT FROM 'CLEARED') THEN
        IF (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' THEN
            NULL;
        ELSE
            RAISE EXCEPTION 'Final clearance has already been granted (CLEARED) and cannot be modified.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_enforce_final_stage_status_immutability ON public.no_due_requests;
CREATE TRIGGER trg_enforce_final_stage_status_immutability
BEFORE UPDATE ON public.no_due_requests
FOR EACH ROW
EXECUTE FUNCTION public.enforce_final_stage_status_immutability();
