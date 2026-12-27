-- ==============================================================================
-- CAUVERY INSTITUTE OF TECHNOLOGY - CLEARANCE SYSTEM
-- Migration: 20261226000005_authoritative_teacher_attendance_approval.sql
-- Purpose:
--   Make each subject teacher's explicit approval authoritative regardless of
--   attendance percentage while keeping the 85% institutional threshold as an
--   informational indicator/warning:
--   1. Attendance < 85% displays a warning but never overrides or blocks a
--      teacher's explicit Approve decision.
--   2. Never require a payment obligation when a subject is approved by its
--      teacher below threshold.
--   3. Automatically complete Faculty clearance and route Library, Accounts,
--      and Lab in parallel once every required subject task is approved (by
--      teacher decision or verified rejection payment) and zero unresolved
--      rejection payments remain.
-- ==============================================================================

-- 1. Update eligibility/workflow guard trigger so explicit subject teacher
--    approvals (TEACHER_APPROVED) or verified-payment resolutions (PAYMENT_VERIFIED)
--    are never overridden or blocked by <85% overall attendance.
CREATE OR REPLACE FUNCTION public.enforce_payment_and_eligibility_integrity()
RETURNS TRIGGER AS $$
DECLARE
    v_total_subs INTEGER := 0;
    v_unapproved_subs INTEGER := 0;
    v_unresolved_pay INTEGER := 0;
    v_min_threshold NUMERIC := 85;
    v_setting TEXT;
    v_condonation BOOLEAN := FALSE;
BEGIN
    IF NEW.faculty_status = 'APPROVED' AND OLD.faculty_status IS DISTINCT FROM 'APPROVED' THEN
        SELECT COUNT(*),
               COUNT(*) FILTER (WHERE approval_status <> 'APPROVED')
          INTO v_total_subs, v_unapproved_subs
          FROM public.subject_attendance_records
         WHERE request_id = NEW.id;

        SELECT COUNT(*) INTO v_unresolved_pay
          FROM public.rejection_history
         WHERE request_id = NEW.id
           AND authority_or_stage = 'faculty'
           AND payment_required = TRUE
           AND COALESCE(resolved, FALSE) = FALSE
           AND UPPER(COALESCE(payment_status, 'PENDING_PAYMENT')) <> 'CONFIRMED';

        IF v_unresolved_pay > 0 THEN
            RAISE EXCEPTION 'Academic Approval Blocked: % unresolved rejection payment obligation(s) remain.', v_unresolved_pay;
        END IF;

        IF v_total_subs > 0 THEN
            IF v_unapproved_subs > 0 THEN
                RAISE EXCEPTION 'Academic Approval Blocked: % subject teacher approval(s) remain incomplete.', v_unapproved_subs;
            END IF;
            -- Authoritative subject teacher approvals complete cleanly regardless of percentage
            RETURN NEW;
        END IF;

        -- Legacy subject-less request safeguard
        SELECT COALESCE((value)::NUMERIC, 85) INTO v_min_threshold
          FROM public.system_settings
         WHERE key = 'minimum_attendance_percentage'
         LIMIT 1;

        IF COALESCE(NEW.attendance_percentage, 0) < v_min_threshold THEN
            SELECT value INTO v_setting FROM public.system_settings WHERE key = 'attendance_condonation_allowed' LIMIT 1;
            v_condonation := (LOWER(COALESCE(v_setting, 'false')) = 'true');
            IF NOT (v_condonation AND UPPER(COALESCE(NEW.attendance_shortage_payment_status, '')) = 'CONFIRMED') THEN
                RAISE EXCEPTION 'Academic Approval Blocked: Attendance %% is below threshold and no subject teacher approvals were recorded.', NEW.attendance_percentage;
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 2. Update automatic completion trigger on subject_attendance_records so any
--    final explicit teacher approval (even below 85%) progresses Faculty and
--    activates Library, Accounts, and Lab simultaneously in parallel.
CREATE OR REPLACE FUNCTION public.auto_complete_faculty_and_route_departments()
RETURNS TRIGGER AS $$
DECLARE
    v_req RECORD;
    v_total INTEGER := 0;
    v_unapproved INTEGER := 0;
    v_invalid INTEGER := 0;
    v_unresolved_pay INTEGER := 0;
    v_now TIMESTAMPTZ := NOW();
BEGIN
    IF NEW.request_id IS NULL OR NEW.approval_status <> 'APPROVED' THEN
        RETURN NEW;
    END IF;

    SELECT * INTO v_req FROM public.no_due_requests WHERE id = NEW.request_id FOR UPDATE;
    IF NOT FOUND OR COALESCE(v_req.faculty_status::TEXT, 'PENDING') = 'APPROVED' THEN
        RETURN NEW;
    END IF;

    SELECT
        COUNT(*),
        COUNT(*) FILTER (WHERE approval_status <> 'APPROVED'),
        COUNT(*) FILTER (
            WHERE status <> 'ENTERED'
               OR classes_held IS NULL
               OR classes_held <= 0
               OR classes_attended IS NULL
               OR classes_attended < 0
               OR classes_attended > classes_held
               OR attendance_percentage IS NULL
        )
      INTO v_total, v_unapproved, v_invalid
      FROM public.subject_attendance_records
     WHERE request_id = NEW.request_id;

    IF v_total = 0 OR v_unapproved > 0 OR v_invalid > 0 THEN
        RETURN NEW;
    END IF;

    SELECT COUNT(*) INTO v_unresolved_pay
      FROM public.rejection_history
     WHERE request_id = NEW.request_id
       AND authority_or_stage = 'faculty'
       AND payment_required = TRUE
       AND COALESCE(resolved, FALSE) = FALSE
       AND UPPER(COALESCE(payment_status, 'PENDING_PAYMENT')) <> 'CONFIRMED';

    IF v_unresolved_pay > 0 THEN
        RETURN NEW;
    END IF;

    UPDATE public.no_due_requests
       SET faculty_status = 'APPROVED',
           faculty_stage_state = 'COMPLETED',
           faculty_auto_routed = TRUE,
           faculty_reviewed_at = v_now,
           status = 'IN_REVIEW',
           updated_at = v_now
     WHERE id = NEW.request_id
       AND COALESCE(faculty_status::TEXT, 'PENDING') <> 'APPROVED';

    PERFORM public.route_request_to_departments(
        NEW.request_id,
        COALESCE(NEW.approved_by, NEW.faculty_id)
    );

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Update payment verification completion check so resolving the final
--    rejected subject progresses cleanly alongside teacher approvals below 85%.
CREATE OR REPLACE FUNCTION public.verify_rejection_payment_and_progress(
    p_submission_id UUID,
    p_reviewer_id UUID,
    p_confirm BOOLEAN,
    p_remarks TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
    v_sub RECORD;
    v_rej RECORD;
    v_req RECORD;
    v_reviewer RECORD;
    v_total INTEGER := 0;
    v_unapproved INTEGER := 0;
    v_unresolved_pay INTEGER := 0;
    v_now TIMESTAMPTZ := NOW();
BEGIN
    SELECT * INTO v_sub FROM public.payment_submissions WHERE id = p_submission_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Payment submission not found.';
    END IF;

    IF v_sub.verification_status IN ('CONFIRMED', 'REJECTED') THEN
        RAISE EXCEPTION 'Duplicate Verification Blocked: Payment submission has already been decided (%).', v_sub.verification_status;
    END IF;

    SELECT * INTO v_req FROM public.no_due_requests WHERE id = v_sub.request_id FOR UPDATE;
    SELECT * INTO v_reviewer FROM public.profiles WHERE id = p_reviewer_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Reviewer profile not found.';
    END IF;

    IF v_sub.rejection_id IS NOT NULL THEN
        SELECT * INTO v_rej FROM public.rejection_history WHERE id = v_sub.rejection_id FOR UPDATE;
    END IF;

    IF v_sub.authority IN ('department', 'academic') THEN
        IF v_reviewer.role = 'hod' THEN
            IF NOT public.check_user_department_match(p_reviewer_id, COALESCE(v_req.department, '')) THEN
                RAISE EXCEPTION 'Unauthorized: HOD cannot verify payments outside their department.';
            END IF;
        ELSIF v_reviewer.role = 'faculty' THEN
            IF v_rej.id IS NOT NULL AND COALESCE(v_sub.faculty_id, v_rej.faculty_id, v_rej.rejected_by) <> p_reviewer_id THEN
                RAISE EXCEPTION 'Unauthorized: Only the rejecting teacher or department HOD may verify this rejection payment.';
            END IF;
        ELSE
            RAISE EXCEPTION 'Unauthorized: Only authorized department HOD or assigned rejecting faculty may verify this payment.';
        END IF;
    END IF;

    IF NOT p_confirm THEN
        IF p_remarks IS NULL OR length(trim(p_remarks)) = 0 THEN
            RAISE EXCEPTION 'Rejection reason is mandatory when rejecting payment evidence.';
        END IF;

        UPDATE public.payment_submissions
           SET verification_status = 'REJECTED',
               reviewer_remarks = trim(p_remarks),
               rejection_reason = trim(p_remarks),
               verified_by = p_reviewer_id,
               verified_by_name = v_reviewer.full_name,
               verified_at = v_now
         WHERE id = p_submission_id;

        IF v_rej.id IS NOT NULL THEN
            UPDATE public.rejection_history
               SET payment_status = 'REJECTED',
                   resolved = FALSE
             WHERE id = v_rej.id;
        END IF;

        UPDATE public.no_due_requests
           SET faculty_stage_state = 'PENDING_PAYMENT',
               status = 'ACTION_REQUIRED',
               updated_at = v_now
         WHERE id = v_req.id;

        RETURN jsonb_build_object('success', true, 'verification_status', 'REJECTED', 'auto_routed', false);
    END IF;

    UPDATE public.payment_submissions
       SET verification_status = 'CONFIRMED',
           reviewer_remarks = COALESCE(NULLIF(trim(p_remarks), ''), 'Payment evidence verified.'),
           rejection_reason = NULL,
           verified_by = p_reviewer_id,
           verified_by_name = v_reviewer.full_name,
           verified_at = v_now
     WHERE id = p_submission_id;

    IF v_rej.id IS NOT NULL THEN
        IF COALESCE(v_rej.resolved, FALSE) = TRUE THEN
            RAISE EXCEPTION 'Duplicate Resolution Blocked: Rejection % is already resolved.', v_rej.id;
        END IF;

        UPDATE public.rejection_history
           SET payment_status = 'CONFIRMED',
               payment_submission_id = p_submission_id,
               payment_verified_by = p_reviewer_id,
               payment_verified_by_name = v_reviewer.full_name,
               payment_verified_at = v_now,
               resolved = TRUE,
               resolved_at = v_now,
               resolved_by = p_reviewer_id,
               resulting_status = 'RESOLVED_BY_PAYMENT'
         WHERE id = v_rej.id;

        IF v_rej.subject_record_id IS NOT NULL THEN
            UPDATE public.subject_attendance_records
               SET approval_status = 'APPROVED',
                   resolution_type = 'PAYMENT_VERIFIED',
                   resolved_by_payment_id = p_submission_id,
                   rejection_id = v_rej.id,
                   approved_by = COALESCE(faculty_id, p_reviewer_id),
                   approved_by_name = COALESCE(faculty_name, v_reviewer.full_name),
                   approved_at = v_now,
                   is_locked = TRUE,
                   updated_at = v_now
             WHERE id = v_rej.subject_record_id
               AND request_id = v_req.id
               AND approval_status <> 'APPROVED';
        END IF;
    END IF;

    SELECT COUNT(*),
           COUNT(*) FILTER (WHERE approval_status <> 'APPROVED')
      INTO v_total, v_unapproved
      FROM public.subject_attendance_records
     WHERE request_id = v_req.id;

    SELECT COUNT(*) INTO v_unresolved_pay
      FROM public.rejection_history
     WHERE request_id = v_req.id
       AND authority_or_stage = 'faculty'
       AND payment_required = TRUE
       AND COALESCE(resolved, FALSE) = FALSE
       AND UPPER(COALESCE(payment_status, 'PENDING_PAYMENT')) <> 'CONFIRMED';

    IF v_total > 0 AND v_unapproved = 0 AND v_unresolved_pay = 0 THEN
        UPDATE public.no_due_requests
           SET faculty_status = 'APPROVED',
               faculty_stage_state = 'COMPLETED',
               faculty_auto_routed = TRUE,
               faculty_reviewed_at = v_now,
               status = 'IN_REVIEW',
               updated_at = v_now
         WHERE id = v_req.id
           AND COALESCE(faculty_status::TEXT, 'PENDING') <> 'APPROVED';

        PERFORM public.route_request_to_departments(v_req.id, p_reviewer_id);
        RETURN jsonb_build_object('success', true, 'verification_status', 'CONFIRMED', 'auto_routed', true);
    END IF;

    UPDATE public.no_due_requests
       SET faculty_stage_state = CASE
               WHEN EXISTS (
                   SELECT 1 FROM public.rejection_history
                    WHERE request_id = v_req.id AND authority_or_stage = 'faculty'
                      AND payment_required = TRUE AND COALESCE(resolved, FALSE) = FALSE
                      AND UPPER(COALESCE(payment_status, 'PENDING_PAYMENT')) IN ('PENDING_PAYMENT', 'PAYMENT_REQUIRED', 'AWAITING_PAYMENT', 'REJECTED')
               ) THEN 'PENDING_PAYMENT'
               WHEN EXISTS (
                   SELECT 1 FROM public.rejection_history
                    WHERE request_id = v_req.id AND authority_or_stage = 'faculty'
                      AND payment_required = TRUE AND COALESCE(resolved, FALSE) = FALSE
                      AND UPPER(COALESCE(payment_status, '')) = 'PENDING_REVIEW'
               ) THEN 'PAYMENT_VERIFICATION_PENDING'
               ELSE 'PENDING'
           END,
           updated_at = v_now
     WHERE id = v_req.id;

    RETURN jsonb_build_object('success', true, 'verification_status', 'CONFIRMED', 'auto_routed', false);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
