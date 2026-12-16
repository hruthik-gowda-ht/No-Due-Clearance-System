-- ==============================================================================
-- CAUVERY INSTITUTE OF TECHNOLOGY - CLEARANCE SYSTEM
-- Migration: 20261215000004_strict_independent_staff_workflows.sql
-- Purpose:
--   Enforce strictly independent staff-side workflows across Faculty, Library,
--   Accounts, and Lab at the PostgreSQL database layer:
--   1. Scoped department resubmission tracking (`target_authority`) so
--      resubmitting one rejected department reopens ONLY that department.
--   2. Dedicated authority-isolated payment verification RPCs:
--      - public.review_library_payment(...)
--      - public.review_accounts_payment(...)
--      - public.review_lab_payment(...)
--   3. Row-level update guard blocking cross-authority mutations on
--      `clearance_items`.
--   4. Dedicated per-department clearance queue read functions enforcing
--      backend permission boundaries.
-- ==============================================================================

-- 1. Track target department/stage on resubmission history
ALTER TABLE IF EXISTS public.resubmission_history
    ADD COLUMN IF NOT EXISTS target_authority TEXT;

-- 2. Strict trigger blocking cross-authority clearance item tampering
CREATE OR REPLACE FUNCTION public.guard_clearance_item_update_isolation()
RETURNS TRIGGER AS $$
DECLARE
    v_actor_role TEXT;
    v_req RECORD;
BEGIN
    IF NEW.authority IS DISTINCT FROM OLD.authority OR NEW.request_id IS DISTINCT FROM OLD.request_id THEN
        RAISE EXCEPTION 'Security Violation: Clearance item authority and parent request cannot be reassigned.';
    END IF;

    SELECT role::TEXT INTO v_actor_role FROM public.profiles WHERE id = auth.uid();

    IF v_actor_role = 'library_staff' AND OLD.authority <> 'library' THEN
        RAISE EXCEPTION 'Access Denied: Library staff can only update Library clearance items.';
    ELSIF v_actor_role = 'accounts_staff' AND OLD.authority <> 'accounts' THEN
        RAISE EXCEPTION 'Access Denied: Accounts staff can only update Accounts clearance items.';
    ELSIF v_actor_role = 'lab_staff' THEN
        IF OLD.authority <> 'lab' THEN
            RAISE EXCEPTION 'Access Denied: Laboratory staff can only update Lab clearance items.';
        END IF;
        SELECT * INTO v_req FROM public.no_due_requests WHERE id = OLD.request_id;
        IF NOT public.check_user_department_match(auth.uid(), COALESCE(v_req.department, '')) THEN
            RAISE EXCEPTION 'Access Denied: Laboratory staff cannot update requests outside their assigned academic department.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_guard_clearance_item_update_isolation ON public.clearance_items;
CREATE TRIGGER trg_guard_clearance_item_update_isolation
BEFORE UPDATE ON public.clearance_items
FOR EACH ROW
EXECUTE FUNCTION public.guard_clearance_item_update_isolation();

-- 3. Authority-Isolated Payment Review Procedures (Library / Accounts / Lab)
CREATE OR REPLACE FUNCTION public._execute_department_payment_review(
    p_expected_authority TEXT,
    p_submission_id UUID,
    p_reviewer_id UUID,
    p_confirm BOOLEAN,
    p_remarks TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
    v_sub RECORD;
    v_item RECORD;
    v_req RECORD;
    v_reviewer RECORD;
BEGIN
    SELECT * INTO v_sub FROM public.payment_submissions WHERE id = p_submission_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Payment submission not found';
    END IF;

    IF v_sub.authority::TEXT <> p_expected_authority THEN
        RAISE EXCEPTION 'Authority Mismatch: Expected % payment submission, got %.', p_expected_authority, v_sub.authority;
    END IF;

    SELECT * INTO v_item FROM public.clearance_items WHERE id = v_sub.clearance_item_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Associated clearance item not found';
    END IF;

    SELECT * INTO v_req FROM public.no_due_requests WHERE id = v_sub.request_id FOR UPDATE;
    SELECT * INTO v_reviewer FROM public.profiles WHERE id = p_reviewer_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Reviewer profile not found';
    END IF;

    IF COALESCE(v_reviewer.is_verified, FALSE) = FALSE OR v_reviewer.verification_status <> 'VERIFIED' THEN
        RAISE EXCEPTION 'Unauthorized: Reviewer account must be institutionally verified.';
    END IF;

    IF (p_expected_authority = 'library' AND v_reviewer.role <> 'library_staff') OR
       (p_expected_authority = 'accounts' AND v_reviewer.role <> 'accounts_staff') OR
       (p_expected_authority = 'lab' AND v_reviewer.role <> 'lab_staff') THEN
        RAISE EXCEPTION 'Unauthorized: Your role cannot verify % payments.', p_expected_authority;
    END IF;

    IF p_expected_authority = 'lab'
       AND NOT public.check_user_department_match(p_reviewer_id, COALESCE(v_req.department, '')) THEN
        RAISE EXCEPTION 'Access Denied: Laboratory staff can only verify payments for their assigned academic department.';
    END IF;

    RETURN public.review_payment_evidence(p_submission_id, p_reviewer_id, p_confirm, p_remarks);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.review_library_payment(
    p_submission_id UUID,
    p_reviewer_id UUID,
    p_confirm BOOLEAN,
    p_remarks TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
BEGIN
    RETURN public._execute_department_payment_review('library', p_submission_id, p_reviewer_id, p_confirm, p_remarks);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.review_accounts_payment(
    p_submission_id UUID,
    p_reviewer_id UUID,
    p_confirm BOOLEAN,
    p_remarks TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
BEGIN
    RETURN public._execute_department_payment_review('accounts', p_submission_id, p_reviewer_id, p_confirm, p_remarks);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.review_lab_payment(
    p_submission_id UUID,
    p_reviewer_id UUID,
    p_confirm BOOLEAN,
    p_remarks TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
BEGIN
    RETURN public._execute_department_payment_review('lab', p_submission_id, p_reviewer_id, p_confirm, p_remarks);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Scoped Resubmission RPC: reopens ONLY the targeted rejected department/stage
CREATE OR REPLACE FUNCTION public.resubmit_clearance_request(
    p_request_id UUID,
    p_student_id UUID,
    p_comments TEXT,
    p_target_authority TEXT DEFAULT NULL
)
RETURNS public.no_due_requests AS $$
DECLARE
    v_req public.no_due_requests;
    v_item RECORD;
BEGIN
    SELECT * INTO v_req FROM public.no_due_requests WHERE id = p_request_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Clearance request not found';
    END IF;

    IF v_req.student_id <> p_student_id THEN
        RAISE EXCEPTION 'Unauthorized: You can only resubmit your own clearance request.';
    END IF;

    INSERT INTO public.resubmission_history (
        request_id, student_id, target_authority, resubmitted_stage, student_comments
    ) VALUES (
        p_request_id, p_student_id, p_target_authority, v_req.status::text, p_comments
    );

    IF p_target_authority IN ('library', 'accounts', 'lab') THEN
        SELECT * INTO v_item
        FROM public.clearance_items
        WHERE request_id = p_request_id AND authority::TEXT = p_target_authority
        FOR UPDATE;

        IF NOT FOUND OR v_item.status <> 'REJECTED' THEN
            RAISE EXCEPTION 'No rejected % clearance item found to resubmit.', p_target_authority;
        END IF;

        IF COALESCE(v_item.payment_required, FALSE) = TRUE
           AND UPPER(COALESCE(v_item.payment_status::TEXT, '')) NOT IN ('CONFIRMED', 'VERIFIED_BY_FACULTY', 'NOT_REQUIRED') THEN
            RAISE EXCEPTION 'Payment evidence must be confirmed for % clearance before resubmitting.', p_target_authority;
        END IF;

        UPDATE public.clearance_items
        SET status = 'PENDING',
            decision_cycle = COALESCE(decision_cycle, 1) + 1,
            updated_at = timezone('utc'::text, now())
        WHERE id = v_item.id;

        IF p_target_authority = 'library' THEN
            UPDATE public.no_due_requests SET library_status = 'PENDING' WHERE id = p_request_id;
        ELSIF p_target_authority = 'accounts' THEN
            UPDATE public.no_due_requests SET accounts_status = 'PENDING' WHERE id = p_request_id;
        ELSIF p_target_authority = 'lab' THEN
            UPDATE public.no_due_requests SET lab_status = 'PENDING' WHERE id = p_request_id;
        END IF;
    ELSIF p_target_authority = 'faculty' OR (p_target_authority IS NULL AND v_req.faculty_status <> 'APPROVED') THEN
        UPDATE public.subject_attendance_records
        SET approval_status = CASE
                WHEN status = 'ENTERED' AND attendance_percentage IS NOT NULL THEN 'AWAITING_APPROVAL'
                ELSE 'WAITING_FOR_ATTENDANCE'
            END,
            decision_cycle = COALESCE(decision_cycle, 1) + 1,
            updated_at = timezone('utc'::text, now())
        WHERE request_id = p_request_id
          AND approval_status = 'REJECTED';

        IF v_req.faculty_status = 'REJECTED' THEN
            UPDATE public.no_due_requests SET faculty_status = 'PENDING' WHERE id = p_request_id;
        END IF;
    ELSE
        FOR v_item IN
            SELECT * FROM public.clearance_items
            WHERE request_id = p_request_id
              AND status = 'REJECTED'
              AND (
                  COALESCE(payment_required, FALSE) = FALSE
                  OR UPPER(COALESCE(payment_status::TEXT, '')) IN ('CONFIRMED', 'VERIFIED_BY_FACULTY', 'NOT_REQUIRED')
              )
            FOR UPDATE
        LOOP
            UPDATE public.clearance_items
            SET status = 'PENDING',
                decision_cycle = COALESCE(decision_cycle, 1) + 1,
                updated_at = timezone('utc'::text, now())
            WHERE id = v_item.id;

            IF v_item.authority = 'library' THEN
                UPDATE public.no_due_requests SET library_status = 'PENDING' WHERE id = p_request_id;
            ELSIF v_item.authority = 'accounts' THEN
                UPDATE public.no_due_requests SET accounts_status = 'PENDING' WHERE id = p_request_id;
            ELSIF v_item.authority = 'lab' THEN
                UPDATE public.no_due_requests SET lab_status = 'PENDING' WHERE id = p_request_id;
            END IF;
        END LOOP;
    END IF;

    UPDATE public.no_due_requests
    SET status = public.compute_request_overall_status(p_request_id),
        updated_at = timezone('utc'::text, now())
    WHERE id = p_request_id
    RETURNING * INTO v_req;

    RETURN v_req;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. Dedicated Scoped Department Queue Readers
CREATE OR REPLACE FUNCTION public.get_library_clearance_queue()
RETURNS SETOF public.clearance_items AS $$
    SELECT ci.*
    FROM public.clearance_items ci
    JOIN public.no_due_requests r ON r.id = ci.request_id
    WHERE ci.authority = 'library'
      AND r.faculty_status = 'APPROVED'
      AND EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = auth.uid()
            AND p.role IN ('library_staff', 'admin')
            AND p.is_active = true
            AND COALESCE(p.is_verified, true) = true
      );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.get_accounts_clearance_queue()
RETURNS SETOF public.clearance_items AS $$
    SELECT ci.*
    FROM public.clearance_items ci
    JOIN public.no_due_requests r ON r.id = ci.request_id
    WHERE ci.authority = 'accounts'
      AND r.faculty_status = 'APPROVED'
      AND EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = auth.uid()
            AND p.role IN ('accounts_staff', 'admin')
            AND p.is_active = true
            AND COALESCE(p.is_verified, true) = true
      );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.get_lab_clearance_queue()
RETURNS SETOF public.clearance_items AS $$
    SELECT ci.*
    FROM public.clearance_items ci
    JOIN public.no_due_requests r ON r.id = ci.request_id
    WHERE ci.authority = 'lab'
      AND r.faculty_status = 'APPROVED'
      AND EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = auth.uid()
            AND p.role IN ('lab_staff', 'admin')
            AND p.is_active = true
            AND COALESCE(p.is_verified, true) = true
            AND (p.role = 'admin' OR public.check_user_department_match(p.id, COALESCE(r.department, '')))
      );
$$ LANGUAGE sql SECURITY DEFINER STABLE;
