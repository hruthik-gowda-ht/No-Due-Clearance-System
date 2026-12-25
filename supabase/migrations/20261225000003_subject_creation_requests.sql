-- ClearCampus: New Subject Creation Requests & Admin Catalog Approval Workflow
-- Allows verified teaching staff (Faculty / HOD) to request creating missing catalog
-- subjects while gating Student visibility strictly behind Admin approval.

CREATE TABLE IF NOT EXISTS public.subject_creation_requests (
  id text PRIMARY KEY,
  subject_name text NOT NULL,
  subject_code text NOT NULL,
  department_id text NOT NULL,
  department_name text NOT NULL,
  academic_year text NOT NULL,
  semester integer NOT NULL CHECK (semester BETWEEN 1 AND 8),
  requested_by_id text NOT NULL,
  requested_by_name text NOT NULL,
  requested_by_role text NOT NULL CHECK (requested_by_role IN ('faculty', 'hod')),
  requested_by_staff_id text,
  status text NOT NULL DEFAULT 'PENDING_ADMIN_APPROVAL'
    CHECK (status IN ('PENDING_ADMIN_APPROVAL', 'APPROVED', 'REJECTED')),
  reviewed_by_id text,
  reviewed_by_name text,
  reviewed_at timestamptz,
  rejection_reason text,
  created_subject_id text,
  created_assignment_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Prevent duplicate subject codes within the same branch & academic period
CREATE UNIQUE INDEX IF NOT EXISTS uq_subjects_code_per_period
  ON public.subjects (department_id, lower(code), academic_year, semester);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pending_subject_code_per_period
  ON public.subject_creation_requests (department_id, lower(subject_code), academic_year, semester)
  WHERE status = 'PENDING_ADMIN_APPROVAL';

ALTER TABLE IF EXISTS public.staff_subject_assignments
  ADD COLUMN IF NOT EXISTS creation_request_id text;

CREATE OR REPLACE FUNCTION public.approve_new_subject_request(
  p_request_id text,
  p_admin_id text
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_admin RECORD;
  v_req RECORD;
  v_requester RECORD;
  v_dup_exists BOOLEAN;
  v_subject_id text;
  v_assignment_id text;
BEGIN
  SELECT id, role, full_name, is_active
    INTO v_admin
    FROM public.profiles
   WHERE id = p_admin_id;

  IF v_admin.id IS NULL OR v_admin.role <> 'admin' OR v_admin.is_active IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Unauthorized: Only active Administrators can approve new subject requests.';
  END IF;

  SELECT *
    INTO v_req
    FROM public.subject_creation_requests
   WHERE id = p_request_id
   FOR UPDATE;

  IF v_req.id IS NULL THEN
    RAISE EXCEPTION 'Subject creation request not found.';
  END IF;

  IF v_req.status <> 'PENDING_ADMIN_APPROVAL' THEN
    RAISE EXCEPTION 'Decision Blocked: Subject request is already %.', v_req.status;
  END IF;

  SELECT id, role, full_name, is_active, is_verified, verification_status
    INTO v_requester
    FROM public.profiles
   WHERE id = v_req.requested_by_id;

  IF v_requester.id IS NULL OR v_requester.role NOT IN ('faculty', 'hod')
     OR v_requester.is_active IS DISTINCT FROM TRUE
     OR COALESCE(v_requester.is_verified, TRUE) = FALSE
     OR COALESCE(v_requester.verification_status, 'VERIFIED') <> 'VERIFIED' THEN
    RAISE EXCEPTION 'Approval Blocked: Requesting faculty/HOD account is not active and Admin-verified.';
  END IF;

  SELECT EXISTS (
    SELECT 1
      FROM public.subjects s
     WHERE s.department_id = v_req.department_id
       AND s.semester = v_req.semester
       AND COALESCE(s.academic_year, v_req.academic_year) = v_req.academic_year
       AND (lower(s.code) = lower(v_req.subject_code) OR lower(s.name) = lower(v_req.subject_name))
  ) INTO v_dup_exists;

  IF v_dup_exists THEN
    RAISE EXCEPTION 'Duplicate Subject Detected: Catalog entry for "%" (%) already exists.', v_req.subject_name, v_req.subject_code;
  END IF;

  v_subject_id := 'sub-' || replace(gen_random_uuid()::text, '-', '');
  INSERT INTO public.subjects (
    id, code, name, department_id, department_name, semester, academic_year, credits, is_catalog, created_at
  ) VALUES (
    v_subject_id, upper(trim(v_req.subject_code)), trim(v_req.subject_name),
    v_req.department_id, v_req.department_name, v_req.semester, v_req.academic_year, 4, TRUE, now()
  );

  v_assignment_id := 'ssa-fca-' || replace(gen_random_uuid()::text, '-', '');
  INSERT INTO public.staff_subject_assignments (
    id, faculty_id, faculty_name, staff_role, subject_id, subject_code, subject_name,
    department_id, department_name, semester, academic_year, is_active,
    assigned_by, assigned_by_name, assigned_by_role, assignment_source, creation_request_id, created_at, updated_at
  ) VALUES (
    v_assignment_id, v_requester.id, v_requester.full_name, v_requester.role, v_subject_id,
    upper(trim(v_req.subject_code)), trim(v_req.subject_name),
    v_req.department_id, v_req.department_name, v_req.semester, v_req.academic_year, TRUE,
    v_admin.id, v_admin.full_name, 'admin', 'faculty_created_approved', v_req.id, now(), now()
  );

  UPDATE public.subject_creation_requests
     SET status = 'APPROVED',
         reviewed_by_id = v_admin.id,
         reviewed_by_name = v_admin.full_name,
         reviewed_at = now(),
         created_subject_id = v_subject_id,
         created_assignment_id = v_assignment_id,
         updated_at = now()
   WHERE id = v_req.id;

  RETURN jsonb_build_object(
    'request_id', v_req.id,
    'subject_id', v_subject_id,
    'assignment_id', v_assignment_id,
    'status', 'APPROVED'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_new_subject_request(
  p_request_id text,
  p_admin_id text,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_admin RECORD;
  v_req RECORD;
BEGIN
  SELECT id, role, full_name, is_active
    INTO v_admin
    FROM public.profiles
   WHERE id = p_admin_id;

  IF v_admin.id IS NULL OR v_admin.role <> 'admin' OR v_admin.is_active IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Unauthorized: Only active Administrators can reject new subject requests.';
  END IF;

  IF trim(COALESCE(p_reason, '')) = '' THEN
    RAISE EXCEPTION 'Rejection reason is mandatory.';
  END IF;

  SELECT *
    INTO v_req
    FROM public.subject_creation_requests
   WHERE id = p_request_id
   FOR UPDATE;

  IF v_req.id IS NULL OR v_req.status <> 'PENDING_ADMIN_APPROVAL' THEN
    RAISE EXCEPTION 'Subject creation request is missing or already processed.';
  END IF;

  UPDATE public.subject_creation_requests
     SET status = 'REJECTED',
         rejection_reason = trim(p_reason),
         reviewed_by_id = v_admin.id,
         reviewed_by_name = v_admin.full_name,
         reviewed_at = now(),
         updated_at = now()
   WHERE id = v_req.id;

  RETURN jsonb_build_object('request_id', v_req.id, 'status', 'REJECTED');
END;
$$;
