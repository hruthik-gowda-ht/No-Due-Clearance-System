-- ==============================================================================
-- CAUVERY INSTITUTE OF TECHNOLOGY - CLEARANCE SYSTEM
-- Migration: 20261213000003_subject_teacher_selection_validation.sql
-- Purpose:
--   Persist explicit student subject-teacher selections on No-Due requests
--   and enforce backend validation for active verified department/semester
--   teacher-subject assignments and unique subject entries per request.
-- ==============================================================================

-- 1. Persist structured subject-teacher selections on no_due_requests
ALTER TABLE IF EXISTS public.no_due_requests
    ADD COLUMN IF NOT EXISTS subject_selections JSONB DEFAULT '[]'::JSONB;

-- 2. Prevent duplicate subjects for the same request
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'uq_subject_attendance_request_subject'
    ) THEN
        ALTER TABLE public.subject_attendance_records
            ADD CONSTRAINT uq_subject_attendance_request_subject
            UNIQUE (request_id, subject_name);
    END IF;
EXCEPTION WHEN OTHERS THEN
    NULL;
END $$;

-- 3. Trigger function: Validate that subject_attendance_records assign only
--    active, Admin-verified faculty within matching department and semester
CREATE OR REPLACE FUNCTION public.validate_subject_teacher_assignment()
RETURNS TRIGGER AS $$
DECLARE
    v_fac RECORD;
    v_req RECORD;
BEGIN
    SELECT id, role, is_active, is_verified, verification_status, department, department_id, semester
    INTO v_fac
    FROM public.profiles
    WHERE id = NEW.faculty_id;

    IF v_fac.id IS NULL OR v_fac.role != 'faculty' THEN
        RAISE EXCEPTION 'Invalid assignment: Selected user is not a faculty member.';
    END IF;

    IF v_fac.is_active IS FALSE OR v_fac.is_verified IS FALSE OR COALESCE(v_fac.verification_status, 'PENDING') != 'VERIFIED' THEN
        RAISE EXCEPTION 'Invalid assignment: Teacher must be active and Admin-verified.';
    END IF;

    SELECT id, department, semester
    INTO v_req
    FROM public.no_due_requests
    WHERE id = NEW.request_id;

    IF v_req.id IS NOT NULL THEN
        IF v_fac.department IS NOT NULL AND v_req.department IS NOT NULL
           AND LOWER(TRIM(v_fac.department)) != LOWER(TRIM(v_req.department)) THEN
            RAISE EXCEPTION 'Invalid assignment: Teacher department (%) does not match request department (%).', v_fac.department, v_req.department;
        END IF;

        IF v_fac.semester IS NOT NULL AND v_fac.semester != v_req.semester THEN
            RAISE EXCEPTION 'Invalid assignment: Teacher is assigned to Semester %, not Semester %.', v_fac.semester, v_req.semester;
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validate_subject_teacher_assignment ON public.subject_attendance_records;
CREATE TRIGGER trg_validate_subject_teacher_assignment
BEFORE INSERT OR UPDATE OF faculty_id ON public.subject_attendance_records
FOR EACH ROW
EXECUTE FUNCTION public.validate_subject_teacher_assignment();
