-- ==============================================================================
-- CAUVERY INSTITUTE OF TECHNOLOGY - CLEARANCE SYSTEM
-- Migration: 20261226000001_flexible_subjects_and_cross_dept_teachers.sql
-- Purpose:
--   1. Support cross-department exact-subject teacher visibility in
--      get_eligible_subject_teachers_for_student (active, Admin-verified faculty
--      and teaching HODs assigned to the selected subject across ALL branches).
--   2. Preserve zero exposure of faculty email/staff_id in student projections.
--   3. Ensure assigned cross-department faculty/teaching HODs can view and update
--      their assigned subject_attendance_records under RLS.
-- ==============================================================================

DROP FUNCTION IF EXISTS public.get_eligible_subject_teachers_for_student(UUID, INTEGER, TEXT);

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
  teacher_role TEXT,
  department_id UUID,
  department_name TEXT,
  teacher_department_id UUID,
  teacher_department_name TEXT,
  semester INTEGER,
  academic_year TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  WITH branch_subjects AS (
    SELECT DISTINCT ON (lower(trim(s.name)))
      s.id,
      s.code,
      s.name,
      s.department_id,
      d.name AS department_name,
      s.semester,
      COALESCE(s.academic_year, p_academic_year, '2026-2027') AS academic_year
    FROM public.subjects s
    JOIN public.departments d ON d.id = s.department_id
    WHERE s.department_id = p_department_id
      AND s.semester = p_semester
      AND (
        p_academic_year IS NULL
        OR s.academic_year IS NULL
        OR replace(s.academic_year, '–', '-') = replace(p_academic_year, '–', '-')
      )
      AND (
        COALESCE(s.is_catalog, TRUE) = TRUE
        OR EXISTS (
          SELECT 1
          FROM public.staff_subject_assignments ssa_local
          WHERE ssa_local.subject_id = s.id
            AND ssa_local.department_id = p_department_id
            AND ssa_local.semester = p_semester
            AND COALESCE(ssa_local.is_active, TRUE) = TRUE
        )
      )
    ORDER BY lower(trim(s.name)), s.created_at ASC
  )
  SELECT
    bs.id AS subject_id,
    bs.code AS subject_code,
    bs.name AS subject_name,
    p.id AS teacher_id,
    p.full_name AS teacher_name,
    p.designation AS teacher_designation,
    p.role AS teacher_role,
    bs.department_id AS department_id,
    bs.department_name AS department_name,
    COALESCE(pd.id, ssa.department_id) AS teacher_department_id,
    COALESCE(pd.name, p.department, sd.name) AS teacher_department_name,
    bs.semester,
    COALESCE(ssa.academic_year, bs.academic_year) AS academic_year
  FROM branch_subjects bs
  JOIN public.staff_subject_assignments ssa
    ON COALESCE(ssa.is_active, TRUE) = TRUE
   AND ssa.semester = bs.semester
   AND (
     p_academic_year IS NULL
     OR ssa.academic_year IS NULL
     OR replace(ssa.academic_year, '–', '-') = replace(p_academic_year, '–', '-')
   )
   AND (
     ssa.subject_id = bs.id
     OR lower(trim(ssa.subject_name)) = lower(trim(bs.name))
   )
  JOIN public.profiles p ON p.id = ssa.faculty_id
  LEFT JOIN public.departments pd ON pd.id = p.department_id
  LEFT JOIN public.departments sd ON sd.id = ssa.department_id
  WHERE p.role IN ('faculty', 'hod')
    AND p.is_active = TRUE
    AND COALESCE(p.is_verified, TRUE) = TRUE
    AND COALESCE(p.verification_status, 'PENDING') = 'VERIFIED'
  ORDER BY bs.name ASC, p.full_name ASC;
$$;

REVOKE ALL ON FUNCTION public.get_eligible_subject_teachers_for_student(UUID, INTEGER, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_eligible_subject_teachers_for_student(UUID, INTEGER, TEXT) TO authenticated;

-- Allow assigned cross-department faculty/teaching HODs to read and update their own subject_attendance_records
DROP POLICY IF EXISTS faculty_select_department_subjects ON public.subject_attendance_records;
CREATE POLICY faculty_select_department_subjects
ON public.subject_attendance_records
FOR SELECT
USING (
    public.is_active_faculty(auth.uid()) AND
    (
        faculty_id = auth.uid() OR
        EXISTS (
            SELECT 1 FROM public.profiles s
            WHERE s.id = subject_attendance_records.student_id
              AND public.check_user_department_match(auth.uid(), s.department_id)
        )
    )
);

DROP POLICY IF EXISTS faculty_modify_assigned_subject ON public.subject_attendance_records;
CREATE POLICY faculty_modify_assigned_subject
ON public.subject_attendance_records
FOR UPDATE
USING (
    public.is_active_faculty(auth.uid()) AND
    faculty_id = auth.uid()
)
WITH CHECK (
    public.is_active_faculty(auth.uid()) AND
    faculty_id = auth.uid()
);
