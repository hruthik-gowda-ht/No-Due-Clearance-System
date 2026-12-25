-- ClearCampus: Allow Multiple Eligible Teachers per Subject on Student No-Due Requests
-- Updates subject_attendance_records uniqueness constraints and triggers so students may
-- select multiple Admin-verified teachers for the same subject, while preventing duplicate
-- (request, subject, same_teacher) pairs and maintaining independent teacher approvals.

-- 1. Drop legacy single-teacher-per-subject unique constraints/indexes
DROP INDEX IF EXISTS public.uq_subject_attendance_request_subject;
DROP INDEX IF EXISTS public.uq_subject_attendance_record;

ALTER TABLE IF EXISTS public.subject_attendance_records
  DROP CONSTRAINT IF EXISTS subject_attendance_records_student_id_subject_id_academic_year_semester_key;

ALTER TABLE IF EXISTS public.subject_attendance_records
  DROP CONSTRAINT IF EXISTS uq_subject_attendance_student_subject_period;

-- 2. Enforce uniqueness per (request_id, subject_name, faculty_id) and
--    per (student_id, subject_id, faculty_id, academic_year, semester)
CREATE UNIQUE INDEX IF NOT EXISTS uq_subject_attendance_request_subject_faculty
  ON public.subject_attendance_records (request_id, lower(subject_name), faculty_id)
  WHERE request_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_subject_attendance_student_subject_faculty_period
  ON public.subject_attendance_records (student_id, subject_id, faculty_id, academic_year, semester)
  WHERE subject_id IS NOT NULL;

-- 3. Update subject-teacher selection validation trigger to allow multiple distinct
--    verified teachers on the same subject, while blocking duplicate (subject, faculty) pairs
CREATE OR REPLACE FUNCTION public.validate_subject_teacher_assignment()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_req RECORD;
  v_fac RECORD;
  v_has_assignment BOOLEAN;
  v_duplicate_pair_exists BOOLEAN;
BEGIN
  IF NEW.request_id IS NOT NULL THEN
    SELECT id, student_id, department, semester, academic_year
      INTO v_req
      FROM public.no_due_requests
      WHERE id = NEW.request_id;

    IF v_req.id IS NOT NULL THEN
      IF NEW.student_id IS DISTINCT FROM v_req.student_id THEN
        RAISE EXCEPTION 'Subject assignment student_id must match parent request student_id.';
      END IF;

      SELECT id, role, is_active, is_verified, verification_status
        INTO v_fac
        FROM public.profiles
        WHERE id = NEW.faculty_id;

      IF v_fac.id IS NULL OR v_fac.role <> 'faculty' OR v_fac.is_active IS DISTINCT FROM TRUE
         OR COALESCE(v_fac.is_verified, TRUE) = FALSE
         OR COALESCE(v_fac.verification_status, 'VERIFIED') <> 'VERIFIED' THEN
        RAISE EXCEPTION 'Subject teacher (%) must be an active, Admin-verified faculty member.', NEW.faculty_id;
      END IF;

      SELECT EXISTS (
        SELECT 1
          FROM public.staff_subject_assignments ssa
         WHERE ssa.faculty_id = NEW.faculty_id
           AND ssa.semester = COALESCE(NEW.semester, v_req.semester)
           AND COALESCE(ssa.is_active, TRUE) = TRUE
           AND (
             (NEW.subject_id IS NOT NULL AND ssa.subject_id = NEW.subject_id)
             OR lower(ssa.subject_name) = lower(NEW.subject_name)
           )
      ) INTO v_has_assignment;

      IF NOT v_has_assignment THEN
        RAISE EXCEPTION 'Faculty member (%) is not actively assigned to subject "%" for semester %.',
          NEW.faculty_id, NEW.subject_name, COALESCE(NEW.semester, v_req.semester);
      END IF;

      -- Block duplicate (request_id, subject_name, same faculty_id), while allowing different teachers on the same subject
      SELECT EXISTS (
        SELECT 1
          FROM public.subject_attendance_records sar
         WHERE sar.request_id = NEW.request_id
           AND lower(sar.subject_name) = lower(NEW.subject_name)
           AND sar.faculty_id = NEW.faculty_id
           AND sar.id IS DISTINCT FROM NEW.id
      ) INTO v_duplicate_pair_exists;

      IF v_duplicate_pair_exists THEN
        RAISE EXCEPTION 'Duplicate teacher assignment detected for subject "%" and teacher "%".', NEW.subject_name, NEW.faculty_id;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
