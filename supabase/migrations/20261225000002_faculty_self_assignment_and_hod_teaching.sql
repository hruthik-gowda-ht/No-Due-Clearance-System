-- ClearCampus: Faculty Self-Assignment (Catalog-Restricted), HOD Teaching Responsibility,
-- and Assignment Attribution Audit Columns

-- 1. Add source / creator attribution columns to staff_subject_assignments
ALTER TABLE IF EXISTS public.staff_subject_assignments
  ADD COLUMN IF NOT EXISTS staff_role text DEFAULT 'faculty',
  ADD COLUMN IF NOT EXISTS assigned_by_name text,
  ADD COLUMN IF NOT EXISTS assigned_by_role text DEFAULT 'admin',
  ADD COLUMN IF NOT EXISTS assignment_source text DEFAULT 'admin';

UPDATE public.staff_subject_assignments
   SET assigned_by_role = COALESCE(assigned_by_role, 'admin'),
       assignment_source = COALESCE(assignment_source, 'admin')
 WHERE assigned_by_role IS NULL OR assignment_source IS NULL;

-- 2. Allow active, Admin-verified faculty OR HOD accounts to hold teaching assignments
CREATE OR REPLACE FUNCTION public.validate_staff_teaching_assignment()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_staff RECORD;
  v_subject RECORD;
BEGIN
  SELECT id, role, is_active, is_verified, verification_status
    INTO v_staff
    FROM public.profiles
   WHERE id = NEW.faculty_id;

  IF v_staff.id IS NULL OR v_staff.role NOT IN ('faculty', 'hod') THEN
    RAISE EXCEPTION 'Only Faculty or HOD accounts can hold teaching subject assignments.';
  END IF;

  IF v_staff.is_active IS DISTINCT FROM TRUE
     OR COALESCE(v_staff.is_verified, TRUE) = FALSE
     OR COALESCE(v_staff.verification_status, 'VERIFIED') <> 'VERIFIED' THEN
    RAISE EXCEPTION 'Staff member must be active and Admin-verified to hold teaching assignments.';
  END IF;

  -- Self-added assignments must strictly reference an existing institutional catalog subject
  IF COALESCE(NEW.assignment_source, 'admin') IN ('faculty_self', 'hod_self') THEN
    SELECT id, department_id, semester, academic_year
      INTO v_subject
      FROM public.subjects
     WHERE id = NEW.subject_id;

    IF v_subject.id IS NULL THEN
      RAISE EXCEPTION 'Self-added subject must exist in the institutional subject catalog.';
    END IF;
    IF v_subject.department_id IS DISTINCT FROM NEW.department_id
       OR v_subject.semester IS DISTINCT FROM NEW.semester THEN
      RAISE EXCEPTION 'Self-added subject department and semester must match catalog subject configuration.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_staff_teaching_assignment ON public.staff_subject_assignments;
CREATE TRIGGER trg_validate_staff_teaching_assignment
  BEFORE INSERT OR UPDATE ON public.staff_subject_assignments
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_staff_teaching_assignment();

-- 3. Update subject-teacher selection validation trigger so teaching HODs can serve as subject teachers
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

      IF v_fac.id IS NULL OR v_fac.role NOT IN ('faculty', 'hod') OR v_fac.is_active IS DISTINCT FROM TRUE
         OR COALESCE(v_fac.is_verified, TRUE) = FALSE
         OR COALESCE(v_fac.verification_status, 'VERIFIED') <> 'VERIFIED' THEN
        RAISE EXCEPTION 'Subject teacher (%) must be an active, Admin-verified faculty or teaching HOD member.', NEW.faculty_id;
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
        RAISE EXCEPTION 'Staff member (%) is not actively assigned to subject "%" for semester %.',
          NEW.faculty_id, NEW.subject_name, COALESCE(NEW.semester, v_req.semester);
      END IF;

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

-- 4. Guard self-added assignment deletions in PostgreSQL against active clearance requests
CREATE OR REPLACE FUNCTION public.prevent_active_self_assignment_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_in_active_request BOOLEAN;
BEGIN
  IF COALESCE(OLD.assignment_source, 'admin') IN ('faculty_self', 'hod_self') THEN
    SELECT EXISTS (
      SELECT 1
        FROM public.subject_attendance_records sar
        JOIN public.no_due_requests req ON req.id = sar.request_id
       WHERE sar.faculty_id = OLD.faculty_id
         AND lower(sar.subject_name) = lower(OLD.subject_name)
         AND sar.semester = OLD.semester
         AND req.status NOT IN ('CLEARED', 'REJECTED')
    ) INTO v_in_active_request;

    IF v_in_active_request THEN
      RAISE EXCEPTION 'Cannot remove self-added subject assignment "%" while it is used in active clearance requests.', OLD.subject_name;
    END IF;
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_active_self_assignment_delete ON public.staff_subject_assignments;
CREATE TRIGGER trg_prevent_active_self_assignment_delete
  BEFORE DELETE ON public.staff_subject_assignments
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_active_self_assignment_delete();
