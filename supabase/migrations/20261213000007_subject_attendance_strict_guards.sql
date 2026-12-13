-- ==============================================================================
-- CAUVERY INSTITUTE OF TECHNOLOGY - CLEARANCE SYSTEM
-- Migration: 20261213000007_subject_attendance_strict_guards.sql
-- Purpose:
--   Strict subject-wise attendance entry, unique per-subject storage,
--   attendance-before-approval/rejection enforcement, locking after approval,
--   and overall faculty approval gate including institutional threshold check.
-- ==============================================================================

-- 1. Enforce unique subject-wise record per request, subject, teacher, and academic period
CREATE UNIQUE INDEX IF NOT EXISTS uq_subject_attendance_req_sub_fac_period
    ON public.subject_attendance_records (request_id, LOWER(subject_name), faculty_id, academic_year, semester)
    WHERE request_id IS NOT NULL;

-- 2. Enforce that ENTERED attendance records must contain valid integer counts and percentage
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_subject_attendance_entered_valid_counts'
    ) THEN
        ALTER TABLE public.subject_attendance_records
            ADD CONSTRAINT chk_subject_attendance_entered_valid_counts
            CHECK (
                status <> 'ENTERED'
                OR (
                    classes_held IS NOT NULL
                    AND classes_held > 0
                    AND classes_attended IS NOT NULL
                    AND classes_attended >= 0
                    AND classes_attended <= classes_held
                    AND attendance_percentage IS NOT NULL
                )
            );
    END IF;
END $$;

-- 3. Strengthen trigger enforcing attendance validation BEFORE Approve or Reject + locking after Approve
CREATE OR REPLACE FUNCTION public.check_subject_attendance_lock()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        -- Prevent ordinary edits or re-decisions on approved & locked subject rows
        IF OLD.is_locked = TRUE AND OLD.approval_status = 'APPROVED' THEN
            IF NEW.approval_status = 'CORRECTION_REQUIRED' AND NEW.is_locked = FALSE THEN
                NULL;
            ELSIF (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' THEN
                NULL;
            ELSE
                RAISE EXCEPTION 'Attendance record for "%" is approved and locked against ordinary changes.', OLD.subject_name;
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
        -- Prevent inserting directly as APPROVED or REJECTED without valid entered counts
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

    -- Enforce locking on approval and mandatory reason on rejection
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

-- 4. Update overall faculty approval gate to also validate counts & institutional threshold
CREATE OR REPLACE FUNCTION public.enforce_all_subject_approvals_gate()
RETURNS TRIGGER AS $$
DECLARE
    v_total_subjects INTEGER;
    v_rejected_subject TEXT;
    v_correction_subject TEXT;
    v_unentered_subject TEXT;
    v_pending_teacher TEXT;
    v_total_held INTEGER := 0;
    v_total_attended INTEGER := 0;
    v_overall_pct NUMERIC(5,2);
    v_threshold NUMERIC := 85.0;
BEGIN
    IF NEW.faculty_status = 'APPROVED' AND (OLD.faculty_status IS NULL OR OLD.faculty_status != 'APPROVED') THEN
        SELECT COUNT(*) INTO v_total_subjects
        FROM public.subject_attendance_records
        WHERE request_id = NEW.id;

        IF v_total_subjects > 0 THEN
            SELECT subject_name INTO v_rejected_subject
            FROM public.subject_attendance_records
            WHERE request_id = NEW.id AND approval_status = 'REJECTED'
            LIMIT 1;

            IF v_rejected_subject IS NOT NULL THEN
                RAISE EXCEPTION 'Academic Approval Blocked: Attendance for subject "%" was rejected by subject teacher.', v_rejected_subject;
            END IF;

            SELECT subject_name INTO v_correction_subject
            FROM public.subject_attendance_records
            WHERE request_id = NEW.id AND approval_status = 'CORRECTION_REQUIRED'
            LIMIT 1;

            IF v_correction_subject IS NOT NULL THEN
                RAISE EXCEPTION 'Academic Approval Blocked: Subject "%" has corrections pending.', v_correction_subject;
            END IF;

            SELECT subject_name INTO v_unentered_subject
            FROM public.subject_attendance_records
            WHERE request_id = NEW.id
              AND (
                  status != 'ENTERED'
                  OR attendance_percentage IS NULL
                  OR classes_held IS NULL
                  OR classes_held <= 0
                  OR classes_attended IS NULL
                  OR classes_attended < 0
                  OR classes_attended > classes_held
              )
            LIMIT 1;

            IF v_unentered_subject IS NOT NULL THEN
                RAISE EXCEPTION 'Academic Approval Blocked: Valid attendance has not been saved for subject "%".', v_unentered_subject;
            END IF;

            SELECT faculty_name INTO v_pending_teacher
            FROM public.subject_attendance_records
            WHERE request_id = NEW.id AND approval_status != 'APPROVED'
            LIMIT 1;

            IF v_pending_teacher IS NOT NULL THEN
                RAISE EXCEPTION 'Academic Approval Blocked: Pending approval from teacher "%". All required subject teachers must approve.', v_pending_teacher;
            END IF;

            SELECT COALESCE((value->>'value')::NUMERIC, (value)::NUMERIC, 85.0) INTO v_threshold
            FROM public.system_settings
            WHERE key = 'minimum_attendance_percentage'
            LIMIT 1;

            SELECT COALESCE(SUM(classes_held), 0), COALESCE(SUM(classes_attended), 0)
            INTO v_total_held, v_total_attended
            FROM public.subject_attendance_records
            WHERE request_id = NEW.id;

            IF v_total_held > 0 THEN
                v_overall_pct := ROUND((v_total_attended::NUMERIC / v_total_held::NUMERIC) * 100.0, 2);
                IF v_overall_pct < v_threshold THEN
                    RAISE EXCEPTION 'Academic Approval Blocked: Overall attendance %.2f%% is below institutional threshold %.2f%%.', v_overall_pct, v_threshold;
                END IF;
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_enforce_all_subject_approvals_gate ON public.no_due_requests;
CREATE TRIGGER trg_enforce_all_subject_approvals_gate
BEFORE UPDATE ON public.no_due_requests
FOR EACH ROW
EXECUTE FUNCTION public.enforce_all_subject_approvals_gate();
