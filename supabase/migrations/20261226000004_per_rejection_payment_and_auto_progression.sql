-- ==============================================================================
-- CAUVERY INSTITUTE OF TECHNOLOGY - CLEARANCE SYSTEM
-- Migration: 20261226000004_per_rejection_payment_and_auto_progression.sql
-- Purpose:
--   Implement strict 1-to-1 independent payment obligations per rejected
--   subject/teacher and automatic Faculty -> Library/Accounts/Lab progression:
--   1. Link each faculty rejection payment obligation strictly to
--      (request_id, subject_record_id, faculty_id, rejection_id, payment_target_id).
--   2. Prevent duplicate unresolved payment obligations for the same rejection
--      or reusing one payment across multiple teacher rejections.
--   3. Track subject attendance resolution_type ('TEACHER_APPROVED' | 'PAYMENT_VERIFIED')
--      and resolved_by_payment_id.
--   4. Track faculty_stage_state ('PENDING' | 'PENDING_PAYMENT' |
--      'PAYMENT_VERIFICATION_PENDING' | 'COMPLETED') on no_due_requests.
--   5. Automatically settle ONLY the linked subject rejection when authorized
--      staff verifies its payment, and atomically complete Faculty + route
--      simultaneously to Library, Accounts, and Lab once all required subject
--      tasks and payment obligations are resolved.
-- ==============================================================================

-- 1. Extend rejection_history with 1-to-1 teacher/payment resolution fields
ALTER TABLE IF EXISTS public.rejection_history
    ADD COLUMN IF NOT EXISTS faculty_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS faculty_name TEXT,
    ADD COLUMN IF NOT EXISTS payment_target_id TEXT,
    ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'NOT_REQUIRED',
    ADD COLUMN IF NOT EXISTS payment_submission_id UUID REFERENCES public.payment_submissions(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS payment_verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS payment_verified_by_name TEXT,
    ADD COLUMN IF NOT EXISTS payment_verified_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS resolved BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- Backfill payment_target_id & payment_status safely on existing rows without touching history
UPDATE public.rejection_history
   SET payment_target_id = 'rej-pay-' || id::TEXT
 WHERE payment_required = TRUE
   AND subject_record_id IS NOT NULL
   AND payment_target_id IS NULL;

-- Prevent duplicate unresolved payment obligations on the same (request_id, subject_record_id)
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_subject_rejection_payment
    ON public.rejection_history (request_id, subject_record_id)
    WHERE authority_or_stage = 'faculty'
      AND payment_required = TRUE
      AND resolved = FALSE
      AND subject_record_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_rejection_payment_target_id
    ON public.rejection_history (payment_target_id)
    WHERE payment_target_id IS NOT NULL;

-- 2. Extend subject_attendance_records with verified payment settlement metadata
ALTER TABLE IF EXISTS public.subject_attendance_records
    ADD COLUMN IF NOT EXISTS resolution_type TEXT DEFAULT 'TEACHER_APPROVED',
    ADD COLUMN IF NOT EXISTS resolved_by_payment_id UUID REFERENCES public.payment_submissions(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS rejection_id UUID REFERENCES public.rejection_history(id) ON DELETE SET NULL;

-- 3. Extend payment_submissions with exact 1-to-1 rejection, subject, and faculty foreign keys
ALTER TABLE IF EXISTS public.payment_submissions
    ADD COLUMN IF NOT EXISTS rejection_id UUID REFERENCES public.rejection_history(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS subject_record_id UUID REFERENCES public.subject_attendance_records(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS subject_name TEXT,
    ADD COLUMN IF NOT EXISTS faculty_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS faculty_name TEXT;

CREATE INDEX IF NOT EXISTS idx_payment_submissions_rejection_id
    ON public.payment_submissions (rejection_id)
    WHERE rejection_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_single_confirmed_payment_per_rejection
    ON public.payment_submissions (rejection_id)
    WHERE rejection_id IS NOT NULL AND verification_status = 'CONFIRMED';

-- 4. Extend no_due_requests with non-misleading Faculty stage progress state
ALTER TABLE IF EXISTS public.no_due_requests
    ADD COLUMN IF NOT EXISTS faculty_stage_state TEXT NOT NULL DEFAULT 'PENDING';

-- 5. Update eligibility guard so verified per-rejection subject condonation payments
--    satisfy the institutional eligibility check without permitting unverified bypasses
CREATE OR REPLACE FUNCTION public.enforce_payment_and_eligibility_integrity()
RETURNS TRIGGER AS $$
DECLARE
    v_condonation BOOLEAN := FALSE;
    v_setting TEXT;
    v_min_threshold NUMERIC := 85;
    v_unapproved_subs INTEGER := 0;
    v_unresolved_pay INTEGER := 0;
    v_condoned_by_verified_pay INTEGER := 0;
    v_total_subs INTEGER := 0;
BEGIN
    IF NEW.faculty_status = 'APPROVED' AND OLD.faculty_status IS DISTINCT FROM 'APPROVED' THEN
        SELECT COUNT(*),
               COUNT(*) FILTER (WHERE approval_status <> 'APPROVED'),
               COUNT(*) FILTER (
                   WHERE approval_status = 'APPROVED'
                     AND (COALESCE(attendance_percentage, 0) >= v_min_threshold
                          OR (resolution_type = 'PAYMENT_VERIFIED' AND resolved_by_payment_id IS NOT NULL))
               )
          INTO v_total_subs, v_unapproved_subs, v_condoned_by_verified_pay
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

        SELECT COALESCE((value)::NUMERIC, 85) INTO v_min_threshold
          FROM public.system_settings
         WHERE key = 'minimum_attendance_percentage'
         LIMIT 1;

        IF COALESCE(NEW.attendance_percentage, 0) < v_min_threshold THEN
            SELECT value INTO v_setting FROM public.system_settings WHERE key = 'attendance_condonation_allowed' LIMIT 1;
            v_condonation := (LOWER(COALESCE(v_setting, 'false')) = 'true');

            IF NOT (
                (v_condonation AND UPPER(COALESCE(NEW.attendance_shortage_payment_status, '')) = 'CONFIRMED')
                OR (v_total_subs > 0 AND v_unapproved_subs = 0 AND v_condoned_by_verified_pay = v_total_subs
                    AND EXISTS (
                        SELECT 1 FROM public.subject_attendance_records
                         WHERE request_id = NEW.id AND resolution_type = 'PAYMENT_VERIFIED' AND resolved_by_payment_id IS NOT NULL
                    ))
            ) THEN
                RAISE EXCEPTION 'Academic Approval Blocked: Attendance %% is below threshold and neither institutional condonation nor per-rejection verified payment settlement applies.';
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 6. RPC: Verify single rejection payment -> resolve ONLY that rejection ->
--         automatically complete Faculty and route simultaneously to Library, Accounts, Lab when ready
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
    v_total_held INTEGER := 0;
    v_total_attended INTEGER := 0;
    v_overall_pct NUMERIC(5,2) := 0;
    v_threshold NUMERIC := 85.0;
    v_condonation BOOLEAN := FALSE;
    v_all_condoned BOOLEAN := FALSE;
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

    -- Authorization check: dept HOD or owning teacher (matching faculty_id)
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

    -- Confirm single payment submission strictly 1-to-1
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

    -- Evaluate automatic Faculty completion & parallel Library/Accounts/Lab routing
    SELECT COUNT(*),
           COUNT(*) FILTER (WHERE approval_status <> 'APPROVED'),
           COALESCE(SUM(classes_held), 0),
           COALESCE(SUM(classes_attended), 0)
      INTO v_total, v_unapproved, v_total_held, v_total_attended
      FROM public.subject_attendance_records
     WHERE request_id = v_req.id;

    SELECT COUNT(*) INTO v_unresolved_pay
      FROM public.rejection_history
     WHERE request_id = v_req.id
       AND authority_or_stage = 'faculty'
       AND payment_required = TRUE
       AND COALESCE(resolved, FALSE) = FALSE
       AND UPPER(COALESCE(payment_status, 'PENDING_PAYMENT')) <> 'CONFIRMED';

    IF v_total > 0 AND v_unapproved = 0 AND v_unresolved_pay = 0 AND v_total_held > 0 THEN
        v_overall_pct := ROUND((v_total_attended::NUMERIC / v_total_held::NUMERIC) * 100.0, 2);
        SELECT COALESCE((value)::NUMERIC, 85.0) INTO v_threshold
          FROM public.system_settings WHERE key = 'minimum_attendance_percentage' LIMIT 1;
        SELECT (LOWER(COALESCE(value::TEXT, 'false')) = 'true') INTO v_condonation
          FROM public.system_settings WHERE key = 'attendance_condonation_allowed' LIMIT 1;

        SELECT NOT EXISTS (
            SELECT 1 FROM public.subject_attendance_records
             WHERE request_id = v_req.id
               AND (approval_status <> 'APPROVED'
                    OR (COALESCE(attendance_percentage, 0) < v_threshold
                        AND NOT (resolution_type = 'PAYMENT_VERIFIED' AND resolved_by_payment_id IS NOT NULL)))
        ) INTO v_all_condoned;

        IF v_overall_pct >= v_threshold OR v_condonation OR v_all_condoned THEN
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
