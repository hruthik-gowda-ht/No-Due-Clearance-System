-- ==============================================================================
-- CAUVERY INSTITUTE OF TECHNOLOGY - CLEARANCE SYSTEM
-- Migration: 20261213000004_teacher_multi_subject_assignments.sql
-- Purpose:
--   Support one verified teacher handling multiple subjects across semesters
--   within their department, enforce department/duplicate protections, and
--   prevent duplicate per-subject approval tasks on student requests.
-- ==============================================================================

-- 1. Persist structured multi-semester subject assignments on profiles/requests
ALTER TABLE IF EXISTS public.profiles
    ADD COLUMN IF NOT EXISTS subject_assignments JSONB DEFAULT '[]'::JSONB;

ALTER TABLE IF EXISTS public.staff_role_requests
    ADD COLUMN IF NOT EXISTS subject_assignments JSONB DEFAULT '[]'::JSONB;

-- 2. Trigger function: Enforce active verified same-department faculty for staff_subject_assignments
CREATE OR REPLACE FUNCTION public.validate_staff_subject_assignment_integrity()
RETURNS TRIGGER AS $$
DECLARE
    v_fac RECORD;
BEGIN
    SELECT id, role, department_id, department, is_active, is_verified, verification_status
    INTO v_fac
    FROM public.profiles
    WHERE id = NEW.faculty_id;

    IF v_fac.id IS NULL OR v_fac.role != 'faculty' THEN
        RAISE EXCEPTION 'Only faculty accounts can be assigned to subjects.';
    END IF;

    IF v_fac.is_active IS FALSE OR v_fac.is_verified IS FALSE OR COALESCE(v_fac.verification_status, 'PENDING') != 'VERIFIED' THEN
        RAISE EXCEPTION 'Teacher must be active and Admin-verified to hold subject assignments.';
    END IF;

    IF NEW.department_id IS NOT NULL AND v_fac.department_id IS NOT NULL AND NEW.department_id != v_fac.department_id THEN
        RAISE EXCEPTION 'Department mismatch: Teacher cannot be assigned to a subject outside their department.';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validate_staff_subject_assignment_integrity ON public.staff_subject_assignments;
CREATE TRIGGER trg_validate_staff_subject_assignment_integrity
BEFORE INSERT OR UPDATE ON public.staff_subject_assignments
FOR EACH ROW
EXECUTE FUNCTION public.validate_staff_subject_assignment_integrity();

-- 3. Prevent duplicate review tasks for the same (request, faculty, task_type, subject_id)
CREATE UNIQUE INDEX IF NOT EXISTS uq_faculty_review_tasks_req_fac_subj
ON public.faculty_review_tasks(request_id, faculty_id, task_type, subject_id)
WHERE subject_id IS NOT NULL;
