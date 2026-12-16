-- ==============================================================================
-- CAUVERY INSTITUTE OF TECHNOLOGY - CLEARANCE SYSTEM
-- Migration: 20261215000003_automatic_department_routing.sql
-- Purpose:
--   Implement Automatic Department Routing After Final Faculty Subject Approval:
--   1. Enforce single central Library ('Central Library') & single central
--      Accounts ('Central Accounts') departments while keeping Lab department-scoped.
--   2. Track automatic routing timestamps on no_due_requests and routed scopes on
--      clearance_items.
--   3. Block premature creation or visibility of Library/Accounts/Lab tasks
--      before all required subject faculty approvals pass.
--   4. Provide transactional, idempotent public.route_request_to_departments(...)
--      with ON CONFLICT deduplication and row locking (FOR UPDATE).
--   5. Automatically complete Faculty Academic Verification and trigger parallel
--      routing to Central Library, Central Accounts, and Department Lab once the
--      final pending subject teacher approves (and eligibility threshold passes).
-- ==============================================================================

-- 1. Schema extensions
ALTER TABLE IF EXISTS public.no_due_requests
    ADD COLUMN IF NOT EXISTS departments_routed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS faculty_auto_routed BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE IF EXISTS public.clearance_items
    ADD COLUMN IF NOT EXISTS department_id UUID REFERENCES public.departments(id),
    ADD COLUMN IF NOT EXISTS department_name TEXT;

-- 2. Enforce central institutional unit for library_staff and accounts_staff
CREATE OR REPLACE FUNCTION public.enforce_central_unit_for_central_staff()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.role = 'library_staff' THEN
        NEW.department := 'Central Library';
        NEW.department_id := NULL;
    ELSIF NEW.role = 'accounts_staff' THEN
        NEW.department := 'Central Accounts';
        NEW.department_id := NULL;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_enforce_central_unit_for_central_staff ON public.profiles;
CREATE TRIGGER trg_enforce_central_unit_for_central_staff
BEFORE INSERT OR UPDATE OF role, department, department_id ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.enforce_central_unit_for_central_staff();

-- 3. Prevent premature insertion of department clearance tasks before Faculty Approval
CREATE OR REPLACE FUNCTION public.guard_clearance_item_pre_routing()
RETURNS TRIGGER AS $$
DECLARE
    v_req RECORD;
    v_unapproved_subjects INTEGER := 0;
BEGIN
    IF NEW.authority IN ('library', 'accounts', 'lab') THEN
        SELECT * INTO v_req FROM public.no_due_requests WHERE id = NEW.request_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Cannot route clearance item: parent No-Due request does not exist.';
        END IF;

        IF COALESCE(v_req.faculty_status::TEXT, 'PENDING') <> 'APPROVED' THEN
            RAISE EXCEPTION 'Department Routing Blocked: All required Faculty approvals must complete before creating % clearance tasks.', NEW.authority;
        END IF;

        SELECT COUNT(*) INTO v_unapproved_subjects
        FROM public.subject_attendance_records
        WHERE request_id = NEW.request_id
          AND approval_status <> 'APPROVED';

        IF v_unapproved_subjects > 0 THEN
            RAISE EXCEPTION 'Department Routing Blocked: % subject teacher approval(s) remain incomplete before % routing.', v_unapproved_subjects, NEW.authority;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_guard_clearance_item_pre_routing ON public.clearance_items;
CREATE TRIGGER trg_guard_clearance_item_pre_routing
BEFORE INSERT ON public.clearance_items
FOR EACH ROW
EXECUTE FUNCTION public.guard_clearance_item_pre_routing();

-- 4. Update RLS visibility on clearance_items:
--    Only show routed tasks (parent faculty_status = 'APPROVED'), with central
--    queues for Library & Accounts and strict department match for Lab.
DROP POLICY IF EXISTS "department_isolation_clearance_items_select" ON public.clearance_items;
CREATE POLICY "department_isolation_clearance_items_select" ON public.clearance_items
FOR SELECT USING (
    (EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'admin' AND is_active = true
    ))
    OR
    (EXISTS (
        SELECT 1 FROM public.no_due_requests r
        WHERE r.id = request_id AND r.student_id = auth.uid()
    ))
    OR
    (authority = 'library' AND EXISTS (
        SELECT 1 FROM public.profiles p
        JOIN public.no_due_requests r ON r.id = request_id
        WHERE p.id = auth.uid()
          AND p.role = 'library_staff'
          AND p.is_active = true
          AND p.is_verified = true
          AND r.faculty_status = 'APPROVED'
    ))
    OR
    (authority = 'accounts' AND EXISTS (
        SELECT 1 FROM public.profiles p
        JOIN public.no_due_requests r ON r.id = request_id
        WHERE p.id = auth.uid()
          AND p.role = 'accounts_staff'
          AND p.is_active = true
          AND p.is_verified = true
          AND r.faculty_status = 'APPROVED'
    ))
    OR
    (authority = 'lab' AND EXISTS (
        SELECT 1 FROM public.profiles p
        JOIN public.no_due_requests r ON r.id = request_id
        WHERE p.id = auth.uid()
          AND p.role = 'lab_staff'
          AND p.is_active = true
          AND p.is_verified = true
          AND r.faculty_status = 'APPROVED'
          AND public.check_user_department_match(p.id, r.department)
    ))
    OR
    (EXISTS (
        SELECT 1 FROM public.profiles p
        JOIN public.no_due_requests r ON r.id = request_id
        WHERE p.id = auth.uid()
          AND p.role = 'hod'
          AND p.is_active = true
          AND p.is_verified = true
          AND public.check_user_department_match(p.id, r.department)
    ))
);

-- 5. Transactional, Idempotent Parallel Department Routing Function
CREATE OR REPLACE FUNCTION public.route_request_to_departments(
    p_request_id UUID,
    p_triggered_by UUID DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
    v_req RECORD;
    v_dept RECORD;
    v_student RECORD;
    v_unapproved INTEGER := 0;
    v_inserted_lib UUID;
    v_inserted_acc UUID;
    v_inserted_lab UUID;
    v_routed_list TEXT[] := ARRAY[]::TEXT[];
    v_staff RECORD;
    v_lab_dept_name TEXT;
BEGIN
    SELECT * INTO v_req FROM public.no_due_requests WHERE id = p_request_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Request not found for department routing.';
    END IF;

    IF v_req.faculty_status <> 'APPROVED' THEN
        RAISE EXCEPTION 'Department Routing Blocked: All required faculty approvals must be completed first.';
    END IF;

    SELECT COUNT(*) INTO v_unapproved
    FROM public.subject_attendance_records
    WHERE request_id = p_request_id
      AND approval_status <> 'APPROVED';

    IF v_unapproved > 0 THEN
        RAISE EXCEPTION 'Department Routing Blocked: All required subject teachers must explicitly approve before routing.';
    END IF;

    SELECT * INTO v_student FROM public.profiles WHERE id = v_req.student_id;

    SELECT * INTO v_dept
    FROM public.departments
    WHERE id = v_student.department_id
       OR LOWER(name) = LOWER(COALESCE(v_req.department, ''))
       OR LOWER(code) = LOWER(COALESCE(v_req.department, ''))
    LIMIT 1;

    v_lab_dept_name := COALESCE(v_dept.name, v_req.department);

    -- Central Library (single institutional workflow, no academic department filter)
    INSERT INTO public.clearance_items (request_id, authority, department_id, department_name, status, payment_status)
    VALUES (p_request_id, 'library', NULL, 'Central Library', 'PENDING', 'NOT_REQUIRED')
    ON CONFLICT (request_id, authority) DO NOTHING
    RETURNING id INTO v_inserted_lib;
    IF v_inserted_lib IS NOT NULL THEN
        v_routed_list := array_append(v_routed_list, 'library');
    END IF;

    -- Central Accounts (single institutional workflow, no academic department filter)
    INSERT INTO public.clearance_items (request_id, authority, department_id, department_name, status, payment_status)
    VALUES (p_request_id, 'accounts', NULL, 'Central Accounts', 'PENDING', 'NOT_REQUIRED')
    ON CONFLICT (request_id, authority) DO NOTHING
    RETURNING id INTO v_inserted_acc;
    IF v_inserted_acc IS NOT NULL THEN
        v_routed_list := array_append(v_routed_list, 'accounts');
    END IF;

    -- Department Laboratory (strictly department-scoped)
    INSERT INTO public.clearance_items (request_id, authority, department_id, department_name, status, payment_status)
    VALUES (p_request_id, 'lab', v_dept.id, v_lab_dept_name, 'PENDING', 'NOT_REQUIRED')
    ON CONFLICT (request_id, authority) DO NOTHING
    RETURNING id INTO v_inserted_lab;
    IF v_inserted_lab IS NOT NULL THEN
        v_routed_list := array_append(v_routed_list, 'lab');
    END IF;

    IF array_length(v_routed_list, 1) IS NOT NULL THEN
        UPDATE public.no_due_requests
        SET departments_routed_at = COALESCE(departments_routed_at, timezone('utc'::text, now())),
            status = public.compute_request_overall_status(p_request_id),
            updated_at = timezone('utc'::text, now())
        WHERE id = p_request_id;

        PERFORM public.log_audit_event(
            COALESCE(p_triggered_by, auth.uid()),
            'faculty',
            'AUTO_ROUTE_DEPARTMENTS',
            'no_due_requests',
            p_request_id::text,
            NULL,
            jsonb_build_object(
                'request_code', v_req.request_code,
                'routed_authorities', v_routed_list,
                'library_destination', 'Central Library',
                'accounts_destination', 'Central Accounts',
                'lab_destination', v_lab_dept_name
            )
        );

        IF 'library' = ANY(v_routed_list) THEN
            FOR v_staff IN
                SELECT id FROM public.profiles
                WHERE role = 'library_staff' AND is_active = true AND COALESCE(is_verified, true) = true
            LOOP
                PERFORM public.create_notification(
                    v_staff.id,
                    'New Clearance Request in Central Library Queue',
                    COALESCE(v_student.full_name, 'Student') || ' (' || v_req.request_code || ', ' || COALESCE(v_lab_dept_name, '') || ') is ready for Central Library clearance.',
                    'action_required',
                    '/clearance/library'
                );
            END LOOP;
        END IF;

        IF 'accounts' = ANY(v_routed_list) THEN
            FOR v_staff IN
                SELECT id FROM public.profiles
                WHERE role = 'accounts_staff' AND is_active = true AND COALESCE(is_verified, true) = true
            LOOP
                PERFORM public.create_notification(
                    v_staff.id,
                    'New Clearance Request in Central Accounts Queue',
                    COALESCE(v_student.full_name, 'Student') || ' (' || v_req.request_code || ', ' || COALESCE(v_lab_dept_name, '') || ') is ready for Central Accounts clearance.',
                    'action_required',
                    '/clearance/accounts'
                );
            END LOOP;
        END IF;

        IF 'lab' = ANY(v_routed_list) THEN
            FOR v_staff IN
                SELECT id FROM public.profiles
                WHERE role = 'lab_staff'
                  AND is_active = true
                  AND COALESCE(is_verified, true) = true
                  AND public.check_user_department_match(id, COALESCE(v_req.department, ''))
            LOOP
                PERFORM public.create_notification(
                    v_staff.id,
                    'New ' || COALESCE(v_lab_dept_name, 'Department') || ' Lab Clearance Request',
                    COALESCE(v_student.full_name, 'Student') || ' (' || v_req.request_code || ') is ready for departmental laboratory clearance.',
                    'action_required',
                    '/clearance/lab'
                );
            END LOOP;
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'request_id', p_request_id,
        'routed_authorities', COALESCE(v_routed_list, ARRAY[]::TEXT[])
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. Automatic Completion Trigger on Final Subject Teacher Approval
CREATE OR REPLACE FUNCTION public.auto_complete_faculty_and_route_departments()
RETURNS TRIGGER AS $$
DECLARE
    v_req RECORD;
    v_total INTEGER := 0;
    v_unapproved INTEGER := 0;
    v_invalid INTEGER := 0;
    v_total_held INTEGER := 0;
    v_total_attended INTEGER := 0;
    v_overall_pct NUMERIC(5,2) := 0;
    v_threshold NUMERIC := 85.0;
    v_condonation BOOLEAN := FALSE;
    v_eligible BOOLEAN := FALSE;
    v_actor UUID;
BEGIN
    IF NEW.request_id IS NULL OR NEW.approval_status <> 'APPROVED' THEN
        RETURN NEW;
    END IF;

    SELECT * INTO v_req FROM public.no_due_requests WHERE id = NEW.request_id FOR UPDATE;
    IF NOT FOUND OR v_req.faculty_status <> 'PENDING' THEN
        RETURN NEW;
    END IF;

    SELECT
        COUNT(*),
        COUNT(*) FILTER (WHERE approval_status <> 'APPROVED'),
        COUNT(*) FILTER (
            WHERE status <> 'ENTERED'
               OR classes_held IS NULL
               OR classes_held <= 0
               OR classes_attended IS NULL
               OR classes_attended < 0
               OR classes_attended > classes_held
               OR attendance_percentage IS NULL
        ),
        COALESCE(SUM(classes_held), 0),
        COALESCE(SUM(classes_attended), 0)
    INTO v_total, v_unapproved, v_invalid, v_total_held, v_total_attended
    FROM public.subject_attendance_records
    WHERE request_id = NEW.request_id;

    IF v_total = 0 OR v_unapproved > 0 OR v_invalid > 0 THEN
        RETURN NEW;
    END IF;

    SELECT COALESCE((value->>'value')::NUMERIC, (value)::NUMERIC, 85.0) INTO v_threshold
    FROM public.system_settings
    WHERE key = 'minimum_attendance_percentage'
    LIMIT 1;

    SELECT COALESCE((value::TEXT)::BOOLEAN, FALSE) INTO v_condonation
    FROM public.system_settings
    WHERE key = 'allow_condonation'
    LIMIT 1;

    IF v_total_held > 0 THEN
        v_overall_pct := ROUND((v_total_attended::NUMERIC / v_total_held::NUMERIC) * 100.0, 2);
        v_eligible := (v_overall_pct >= v_threshold)
            OR (v_condonation AND UPPER(COALESCE(v_req.attendance_shortage_payment_status, '')) = 'CONFIRMED');
    ELSE
        v_eligible := TRUE;
    END IF;

    IF NOT v_eligible THEN
        RETURN NEW;
    END IF;

    v_actor := COALESCE(NEW.approved_by, NEW.faculty_id, auth.uid());

    UPDATE public.no_due_requests
    SET faculty_status = 'APPROVED',
        faculty_auto_routed = TRUE,
        faculty_remarks = COALESCE(
            NULLIF(TRIM(faculty_remarks), ''),
            'All required subject teachers approved. Automatically routed to Central Library, Central Accounts, and Department Lab.'
        ),
        faculty_reviewed_at = timezone('utc'::text, now()),
        status = 'IN_REVIEW',
        updated_at = timezone('utc'::text, now())
    WHERE id = NEW.request_id;

    PERFORM public.log_audit_event(
        v_actor,
        'faculty',
        'APPROVE_ACADEMIC_VERIFICATION',
        'no_due_requests',
        NEW.request_id::text,
        jsonb_build_object('faculty_status', 'PENDING'),
        jsonb_build_object('faculty_status', 'APPROVED', 'attendance', v_overall_pct, 'auto_routed', true)
    );

    PERFORM public.route_request_to_departments(NEW.request_id, v_actor);

    PERFORM public.create_notification(
        v_req.student_id,
        'Academic Verification Approved',
        'All subject faculty approvals are complete. Your request has been automatically routed to Central Library, Central Accounts, and Department Laboratory.',
        'success',
        '/student'
    );

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_auto_complete_faculty_and_route_departments ON public.subject_attendance_records;
CREATE TRIGGER trg_auto_complete_faculty_and_route_departments
AFTER INSERT OR UPDATE OF approval_status ON public.subject_attendance_records
FOR EACH ROW
EXECUTE FUNCTION public.auto_complete_faculty_and_route_departments();

-- 7. Keep verify_faculty_academic_approval idempotent & using route_request_to_departments
CREATE OR REPLACE FUNCTION public.verify_faculty_academic_approval(
    p_request_id UUID,
    p_faculty_id UUID,
    p_remarks TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
    v_req RECORD;
    v_acad RECORD;
    v_min_threshold NUMERIC;
BEGIN
    SELECT * INTO v_req FROM public.no_due_requests WHERE id = p_request_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Clearance request not found';
    END IF;

    IF v_req.faculty_status = 'APPROVED' THEN
        RAISE EXCEPTION 'Academic verification for this request is already Approved / Completed and cannot be approved again.';
    END IF;

    SELECT * INTO v_acad
    FROM public.student_academic_records
    WHERE student_id = v_req.student_id
      AND academic_year = v_req.academic_year
      AND semester = v_req.semester;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Academic record for this student and semester was not found. Cannot evaluate eligibility.';
    END IF;

    v_min_threshold := public.get_attendance_threshold();
    IF v_acad.attendance_percentage < v_min_threshold THEN
        RAISE EXCEPTION 'Academic approval blocked: Student attendance (% %%) is below the mandatory threshold of % %%.',
            v_acad.attendance_percentage, v_min_threshold;
    END IF;

    UPDATE public.no_due_requests
    SET faculty_status = 'APPROVED',
        faculty_remarks = COALESCE(NULLIF(TRIM(p_remarks), ''), faculty_remarks),
        faculty_reviewed_at = timezone('utc'::text, now()),
        status = 'IN_REVIEW',
        updated_at = timezone('utc'::text, now())
    WHERE id = p_request_id;

    PERFORM public.route_request_to_departments(p_request_id, p_faculty_id);

    PERFORM public.log_audit_event(
        p_faculty_id,
        'faculty',
        'APPROVE_ACADEMIC_VERIFICATION',
        'no_due_requests',
        p_request_id::text,
        jsonb_build_object('faculty_status', v_req.faculty_status),
        jsonb_build_object('faculty_status', 'APPROVED', 'attendance', v_acad.attendance_percentage)
    );

    RETURN jsonb_build_object('success', true, 'request_id', p_request_id);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
