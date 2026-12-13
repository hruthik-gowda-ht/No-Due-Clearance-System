-- ==============================================================================
-- CAUVERY INSTITUTE OF TECHNOLOGY - CLEARANCE SYSTEM
-- Migration: 20261213000002_independent_teacher_task_status.sql
-- Purpose:
--   Enforce independent per-teacher completion and approval history tracking
--   without prematurely marking overall student faculty verification approved.
-- ==============================================================================

-- 1. Trigger function: Sync only the acting subject teacher's review task and
--    assignment status when their subject_attendance_records row changes.
--    Never alters another teacher's rows or no_due_requests.faculty_status.
CREATE OR REPLACE FUNCTION public.sync_independent_teacher_task_status()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.approval_status = 'APPROVED' THEN
        UPDATE public.faculty_review_tasks
        SET status = 'COMPLETED',
            completed_at = COALESCE(NEW.approved_at, NOW())
        WHERE request_id = NEW.request_id
          AND faculty_id = NEW.faculty_id
          AND task_type = 'subject_attendance'
          AND (subject_name IS NULL OR subject_name = NEW.subject_name);

        UPDATE public.request_faculty_assignments
        SET status = 'APPROVED',
            updated_at = NOW()
        WHERE request_id = NEW.request_id
          AND faculty_id = NEW.faculty_id
          AND role = 'subject_attendance'
          AND (subject_name IS NULL OR subject_name = NEW.subject_name);
    ELSE
        UPDATE public.faculty_review_tasks
        SET status = 'PENDING',
            completed_at = NULL
        WHERE request_id = NEW.request_id
          AND faculty_id = NEW.faculty_id
          AND task_type = 'subject_attendance'
          AND (subject_name IS NULL OR subject_name = NEW.subject_name);

        UPDATE public.request_faculty_assignments
        SET status = CASE
                WHEN NEW.approval_status = 'REJECTED' THEN 'REJECTED'
                WHEN NEW.status = 'ENTERED' THEN 'REVIEWING'
                ELSE 'ASSIGNED'
            END,
            updated_at = NOW()
        WHERE request_id = NEW.request_id
          AND faculty_id = NEW.faculty_id
          AND role = 'subject_attendance'
          AND (subject_name IS NULL OR subject_name = NEW.subject_name);
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_independent_teacher_task_status ON public.subject_attendance_records;
CREATE TRIGGER trg_sync_independent_teacher_task_status
AFTER INSERT OR UPDATE OF status, approval_status ON public.subject_attendance_records
FOR EACH ROW
EXECUTE FUNCTION public.sync_independent_teacher_task_status();
