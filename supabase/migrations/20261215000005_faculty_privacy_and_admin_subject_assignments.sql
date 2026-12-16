-- ==============================================================================
-- CAUVERY INSTITUTE OF TECHNOLOGY - NO-DUE CLEARANCE SYSTEM
-- Migration: Faculty Privacy & Admin-Controlled Teacher Subject Assignments
-- Preserves existing teacher accounts, requests, and approval history.
-- ==============================================================================

-- 1. Extend staff_subject_assignments with branch display & Admin attribution metadata
ALTER TABLE IF EXISTS public.staff_subject_assignments
  ADD COLUMN IF NOT EXISTS department_name TEXT,
  ADD COLUMN IF NOT EXISTS assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now());

-- Backfill missing department_name safely without overwriting existing rows
UPDATE public.staff_subject_assignments ssa
SET department_name = d.name
FROM public.departments d
WHERE ssa.department_id = d.id
  AND (ssa.department_name IS NULL OR btrim(ssa.department_name) = '');

-- 2. Upgrade unique constraint on staff_subject_assignments to include department_id
--    so a teacher may teach across Admin-authorized branches without duplicates per (teacher, branch, subject, year, semester).
DO $$
DECLARE
  v_con RECORD;
BEGIN
  FOR v_con IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'staff_subject_assignments'
      AND con.contype = 'u'
  LOOP
    EXECUTE format('ALTER TABLE public.staff_subject_assignments DROP CONSTRAINT IF EXISTS %I', v_con.conname);
  END LOOP;
END $$;

ALTER TABLE IF EXISTS public.staff_subject_assignments
  ADD CONSTRAINT staff_subject_assignments_unique_branch_period_key
  UNIQUE (subject_id, faculty_id, department_id, academic_year, semester);

-- 3. Update Admin-controlled integrity trigger for staff_subject_assignments
--    Allows Admin-authorized cross-branch assignments while blocking unverified/inactive/non-faculty accounts.
CREATE OR REPLACE FUNCTION public.validate_staff_subject_assignment_integrity()
RETURNS TRIGGER AS $$
DECLARE
  v_faculty RECORD;
  v_subject RECORD;
  v_actor RECORD;
  v_dept RECORD;
  v_duplicate_count INTEGER;
BEGIN
  IF NEW.semester IS NULL OR NEW.semester < 1 OR NEW.semester > 8 THEN
    RAISE EXCEPTION 'Valid semester (1 to 8) is required for subject assignment.';
  END IF;

  SELECT id, role, is_active, is_verified, verification_status, department_id
  INTO v_faculty
  FROM public.profiles
  WHERE id = NEW.faculty_id;

  IF NOT FOUND OR v_faculty.role <> 'faculty' THEN
    RAISE EXCEPTION 'Only faculty accounts can hold teacher subject assignments.';
  END IF;

  IF NOT v_faculty.is_active OR COALESCE(v_faculty.is_verified, TRUE) = FALSE OR v_faculty.verification_status <> 'VERIFIED' THEN
    RAISE EXCEPTION 'Only active, Admin-verified teachers can hold active subject assignments.';
  END IF;

  SELECT id, department_id
  INTO v_subject
  FROM public.subjects
  WHERE id = NEW.subject_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Referenced subject does not exist.';
  END IF;

  IF NEW.department_id IS NULL THEN
    NEW.department_id := v_subject.department_id;
  END IF;

  IF v_subject.department_id IS NOT NULL AND NEW.department_id IS NOT NULL AND v_subject.department_id <> NEW.department_id THEN
    RAISE EXCEPTION 'Subject catalog branch mismatch: assigned branch must match subject branch.';
  END IF;

  IF NEW.department_id IS NOT NULL AND (NEW.department_name IS NULL OR btrim(NEW.department_name) = '') THEN
    SELECT name INTO v_dept FROM public.departments WHERE id = NEW.department_id;
    IF FOUND THEN
      NEW.department_name := v_dept.name;
    END IF;
  END IF;

  -- Non-home-branch assignment requires explicit Administrator authorization (either assigned_by admin or authenticated admin session)
  IF v_faculty.department_id IS NOT NULL AND NEW.department_id IS NOT NULL AND v_faculty.department_id <> NEW.department_id THEN
    IF NEW.assigned_by IS NOT NULL THEN
      SELECT id, role INTO v_actor FROM public.profiles WHERE id = NEW.assigned_by;
      IF NOT FOUND OR v_actor.role <> 'admin' THEN
        RAISE EXCEPTION 'Department mismatch: Cross-branch subject assignment requires Administrator authorization.';
      END IF;
    ELSE
      SELECT id, role INTO v_actor FROM public.profiles WHERE id = auth.uid();
      IF FOUND AND v_actor.role <> 'admin' THEN
        RAISE EXCEPTION 'Department mismatch: Only Administrators may authorize cross-branch teacher subject assignments.';
      END IF;
    END IF;
  END IF;

  -- Prevent active duplicates per (faculty, department, subject, semester, academic_year)
  IF COALESCE(NEW.is_active, TRUE) = TRUE THEN
    SELECT COUNT(*) INTO v_duplicate_count
    FROM public.staff_subject_assignments
    WHERE id <> NEW.id
      AND faculty_id = NEW.faculty_id
      AND department_id = NEW.department_id
      AND subject_id = NEW.subject_id
      AND semester = NEW.semester
      AND academic_year = NEW.academic_year
      AND COALESCE(is_active, TRUE) = TRUE;

    IF v_duplicate_count > 0 THEN
      RAISE EXCEPTION 'Duplicate assignment rejected for teacher %, branch %, semester %, academic year %.', NEW.faculty_id, NEW.department_id, NEW.semester, NEW.academic_year;
    END IF;
  END IF;

  NEW.updated_at := timezone('utc'::text, now());
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 4. Update student subject-teacher validation trigger
--    Permits teachers holding an active Admin-controlled staff_subject_assignments row for that exact branch, subject, semester, and academic year,
--    while rejecting unassigned, unverified, inactive, other-semester, or wrong-branch teachers.
CREATE OR REPLACE FUNCTION public.validate_subject_teacher_assignment()
RETURNS TRIGGER AS $$
DECLARE
  v_faculty RECORD;
  v_request RECORD;
  v_student RECORD;
  v_eligible_count INTEGER;
BEGIN
  -- Preserve historical request assignments on attendance/approval updates after future assignment changes
  IF TG_OP = 'UPDATE'
     AND NEW.faculty_id = OLD.faculty_id
     AND LOWER(NEW.subject_name) = LOWER(OLD.subject_name) THEN
    RETURN NEW;
  END IF;

  IF NEW.faculty_id IS NULL THEN
    RAISE EXCEPTION 'Each subject must be assigned to an eligible verified teacher.';
  END IF;

  SELECT * INTO v_faculty FROM public.profiles WHERE id = NEW.faculty_id;
  IF NOT FOUND OR v_faculty.role <> 'faculty' THEN
    RAISE EXCEPTION 'Assigned user is not a valid faculty account.';
  END IF;

  IF NOT v_faculty.is_active OR NOT COALESCE(v_faculty.is_verified, TRUE) OR v_faculty.verification_status <> 'VERIFIED' THEN
    RAISE EXCEPTION 'Assigned faculty member must be active and Admin-verified.';
  END IF;

  SELECT * INTO v_request FROM public.no_due_requests WHERE id = NEW.request_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Parent No-Due request not found.';
  END IF;

  SELECT * INTO v_student FROM public.profiles WHERE id = v_request.student_id;

  SELECT COUNT(*) INTO v_eligible_count
  FROM public.staff_subject_assignments ssa
  JOIN public.departments d ON d.id = ssa.department_id
  WHERE ssa.faculty_id = NEW.faculty_id
    AND COALESCE(ssa.is_active, TRUE) = TRUE
    AND ssa.semester = v_request.semester
    AND ssa.academic_year = v_request.academic_year
    AND LOWER(ssa.subject_name) = LOWER(NEW.subject_name)
    AND (
      ssa.department_id = v_student.department_id
      OR LOWER(d.name) = LOWER(v_request.department)
      OR LOWER(d.code) = LOWER(v_request.department)
    );

  IF v_eligible_count = 0 THEN
    RAISE EXCEPTION 'Access Denied: Teacher % does not hold an active Admin assignment for % (Branch %, Sem %, %).',
      v_faculty.full_name, NEW.subject_name, v_request.department, v_request.semester, v_request.academic_year;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 5. Student-Safe Projection RPC: NEVER exposes faculty email, staff_id, or private contact fields
CREATE OR REPLACE FUNCTION public.get_eligible_subject_teachers_for_student(
  p_department_id UUID,
  p_semester INTEGER,
  p_academic_year TEXT DEFAULT NULL
)
RETURNS TABLE (
  subject_id UUID,
  subject_code TEXT,
  subject_name TEXT,
  teacher_id UUID,
  teacher_name TEXT,
  teacher_designation TEXT,
  department_id UUID,
  department_name TEXT,
  semester INTEGER,
  academic_year TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT
    s.id AS subject_id,
    s.code AS subject_code,
    s.name AS subject_name,
    p.id AS teacher_id,
    p.full_name AS teacher_name,
    p.designation AS teacher_designation,
    d.id AS department_id,
    d.name AS department_name,
    ssa.semester,
    ssa.academic_year
  FROM public.staff_subject_assignments ssa
  JOIN public.subjects s ON s.id = ssa.subject_id
  JOIN public.profiles p ON p.id = ssa.faculty_id
  JOIN public.departments d ON d.id = ssa.department_id
  WHERE COALESCE(ssa.is_active, TRUE) = TRUE
    AND ssa.department_id = p_department_id
    AND ssa.semester = p_semester
    AND (p_academic_year IS NULL OR ssa.academic_year = p_academic_year)
    AND p.role = 'faculty'
    AND p.is_active = TRUE
    AND COALESCE(p.is_verified, TRUE) = TRUE
    AND p.verification_status = 'VERIFIED'
  ORDER BY s.name ASC, p.full_name ASC;
$$;

REVOKE ALL ON FUNCTION public.get_eligible_subject_teachers_for_student(UUID, INTEGER, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_eligible_subject_teachers_for_student(UUID, INTEGER, TEXT) TO authenticated;
