-- ==============================================================================
-- CAUVERY INSTITUTE OF TECHNOLOGY - CLEARANCE SYSTEM
-- Migration: 20261226000006_centralized_workflow_progression_and_resume.sql
-- Purpose:
--   Permanent event-driven workflow progression, automatic resume from the
--   last completed stage, idempotent downstream task creation, and safe
--   reconciliation of any existing requests with completed teacher approvals
--   whose parent request status or department tasks were left stale:
--   1. public.reconcile_request_workflow(p_request_id, p_actor_id)
--      Atomically verifies persisted subject decisions, confirmed rejection
--      payments, and clearance items -> completes Faculty -> activates Library,
--      Accounts, Lab simultaneously -> unlocks HOD when all 3 are Approved ->
--      preserves CLEARED + verification_id when HOD Approved.
--   2. public.reconcile_all_stale_requests()
--      Reconciles all non-CLEARED (or missing-verification) requests safely.
--   3. Event triggers on payment_submissions & clearance_items so every
--      stage transition progresses immediately without manual intervention.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.reconcile_request_workflow(
    p_request_id UUID,
    p_actor_id UUID DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
    v_req RECORD;
    v_sub RECORD;
    v_total_subs INTEGER := 0;
    v_unapproved_subs INTEGER := 0;
    v_unresolved_pay INTEGER := 0;
    v_actor UUID;
    v_lib_status TEXT;
    v_acc_status TEXT;
    v_lab_status TEXT;
    v_next_status TEXT;
    v_verification_id TEXT;
    v_now TIMESTAMPTZ := NOW();
BEGIN
    SELECT * INTO v_req FROM public.no_due_requests WHERE id = p_request_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'reason', 'request_not_found');
    END IF;

    -- 1. Ensure any CONFIRMED subject payment submission settles its rejection & subject record
    UPDATE public.rejection_history r
       SET payment_status = 'CONFIRMED',
           payment_submission_id = COALESCE(r.payment_submission_id, ps.id),
           payment_verified_by = COALESCE(r.payment_verified_by, ps.verified_by),
           payment_verified_by_name = COALESCE(r.payment_verified_by_name, ps.verified_by_name),
           payment_verified_at = COALESCE(r.payment_verified_at, ps.verified_at, v_now),
           resolved = TRUE,
           resolved_at = COALESCE(r.resolved_at, ps.verified_at, v_now),
           resolved_by = COALESCE(r.resolved_by, ps.verified_by),
           resulting_status = 'RESOLVED_BY_PAYMENT'
      FROM public.payment_submissions ps
     WHERE ps.request_id = p_request_id
       AND ps.verification_status = 'CONFIRMED'
       AND (ps.rejection_id = r.id OR r.payment_target_id = ps.clearance_item_id::TEXT)
       AND (COALESCE(r.resolved, FALSE) = FALSE OR UPPER(COALESCE(r.payment_status, '')) <> 'CONFIRMED');

    UPDATE public.subject_attendance_records s
       SET approval_status = 'APPROVED',
           resolution_type = 'PAYMENT_VERIFIED',
           resolved_by_payment_id = COALESCE(s.resolved_by_payment_id, ps.id),
           rejection_id = COALESCE(s.rejection_id, ps.rejection_id),
           approved_by = COALESCE(s.approved_by, s.faculty_id, ps.verified_by),
           approved_at = COALESCE(s.approved_at, ps.verified_at, v_now),
           is_locked = TRUE,
           updated_at = v_now
      FROM public.payment_submissions ps
     WHERE ps.request_id = p_request_id
       AND ps.verification_status = 'CONFIRMED'
       AND ps.subject_record_id = s.id
       AND s.request_id = p_request_id
       AND s.approval_status <> 'APPROVED';

    -- Lock & normalize already-approved subjects
    UPDATE public.subject_attendance_records
       SET is_locked = TRUE,
           status = CASE WHEN attendance_percentage IS NOT NULL THEN 'ENTERED' ELSE status END,
           resolution_type = COALESCE(resolution_type, CASE WHEN resolved_by_payment_id IS NOT NULL THEN 'PAYMENT_VERIFIED' ELSE 'TEACHER_APPROVED' END)
     WHERE request_id = p_request_id
       AND approval_status = 'APPROVED'
       AND (is_locked = FALSE OR status <> 'ENTERED' OR resolution_type IS NULL);

    -- 2. Check Stage 1 completion (every subject APPROVED and zero unresolved payments)
    SELECT COUNT(*),
           COUNT(*) FILTER (
               WHERE approval_status <> 'APPROVED'
                  OR (status <> 'ENTERED' AND attendance_percentage IS NULL)
           )
      INTO v_total_subs, v_unapproved_subs
      FROM public.subject_attendance_records
     WHERE request_id = p_request_id;

    SELECT COUNT(*) INTO v_unresolved_pay
      FROM public.rejection_history
     WHERE request_id = p_request_id
       AND authority_or_stage = 'faculty'
       AND payment_required = TRUE
       AND COALESCE(resolved, FALSE) = FALSE
       AND UPPER(COALESCE(payment_status, 'PENDING_PAYMENT')) <> 'CONFIRMED'
       AND (subject_record_id IS NOT NULL
            OR UPPER(COALESCE(v_req.attendance_shortage_payment_status::TEXT, 'PENDING_PAYMENT')) <> 'CONFIRMED');

    IF COALESCE(v_req.faculty_status::TEXT, 'PENDING') = 'APPROVED'
       OR (v_total_subs > 0 AND v_unapproved_subs = 0 AND v_unresolved_pay = 0) THEN

        SELECT COALESCE(p_actor_id, approved_by, faculty_id, v_req.assigned_faculty_id)
          INTO v_actor
          FROM public.subject_attendance_records
         WHERE request_id = p_request_id
         ORDER BY updated_at DESC
         LIMIT 1;

        UPDATE public.no_due_requests
           SET faculty_status = 'APPROVED',
               faculty_stage_state = 'COMPLETED',
               faculty_auto_routed = TRUE,
               faculty_reviewed_at = COALESCE(faculty_reviewed_at, v_now),
               updated_at = v_now
         WHERE id = p_request_id
           AND (COALESCE(faculty_status::TEXT, 'PENDING') <> 'APPROVED' OR faculty_stage_state <> 'COMPLETED');

        IF v_total_subs = 0 OR v_unapproved_subs = 0 THEN
            PERFORM public.route_request_to_departments(p_request_id, COALESCE(v_actor, v_req.student_id));
        END IF;
    END IF;

    -- Refresh v_req after potential Stage 1 transition
    SELECT * INTO v_req FROM public.no_due_requests WHERE id = p_request_id;

    -- 3. Sync Library, Accounts, Lab statuses from authoritative clearance_items
    SELECT status::TEXT INTO v_lib_status FROM public.clearance_items WHERE request_id = p_request_id AND authority = 'library' LIMIT 1;
    SELECT status::TEXT INTO v_acc_status FROM public.clearance_items WHERE request_id = p_request_id AND authority = 'accounts' LIMIT 1;
    SELECT status::TEXT INTO v_lab_status FROM public.clearance_items WHERE request_id = p_request_id AND authority = 'lab' LIMIT 1;

    UPDATE public.no_due_requests
       SET library_status = COALESCE(v_lib_status::public.stage_status, library_status),
           accounts_status = COALESCE(v_acc_status::public.stage_status, accounts_status),
           lab_status = COALESCE(v_lab_status::public.stage_status, lab_status),
           updated_at = v_now
     WHERE id = p_request_id
       AND (
           (v_lib_status IS NOT NULL AND library_status::TEXT IS DISTINCT FROM v_lib_status) OR
           (v_acc_status IS NOT NULL AND accounts_status::TEXT IS DISTINCT FROM v_acc_status) OR
           (v_lab_status IS NOT NULL AND lab_status::TEXT IS DISTINCT FROM v_lab_status)
       );

    SELECT * INTO v_req FROM public.no_due_requests WHERE id = p_request_id;

    -- 4. Compute authoritative overall status & Stage 4 finality without moving completed stages backward
    IF COALESCE(v_req.hod_status::TEXT, 'PENDING') = 'APPROVED' THEN
        v_verification_id := COALESCE(v_req.verification_id, 'CIT-VTU-2026-' || upper(substring(replace(v_req.id::TEXT, '-', ''), 1, 8)));
        UPDATE public.no_due_requests
           SET status = 'CLEARED',
               hall_ticket_eligibility = 'ELIGIBLE',
               verification_id = v_verification_id,
               cleared_at = COALESCE(cleared_at, hod_reviewed_at, v_now),
               updated_at = v_now
         WHERE id = p_request_id
           AND (status::TEXT <> 'CLEARED' OR verification_id IS NULL OR hall_ticket_eligibility::TEXT <> 'ELIGIBLE');
        RETURN jsonb_build_object('success', true, 'request_id', p_request_id, 'status', 'CLEARED');
    END IF;

    IF COALESCE(v_req.hod_status::TEXT, 'PENDING') = 'REJECTED' THEN
        v_next_status := 'ACTION_REQUIRED';
    ELSIF EXISTS (
        SELECT 1 FROM public.clearance_items
         WHERE request_id = p_request_id AND authority IN ('library', 'accounts', 'lab')
           AND (status = 'REJECTED' OR (payment_required = TRUE AND UPPER(COALESCE(payment_status::TEXT, '')) IN ('PENDING_PAYMENT', 'PAYMENT_REQUIRED', 'AWAITING_PAYMENT', 'REQUIRED', 'REJECTED')))
    ) OR EXISTS (
        SELECT 1 FROM public.rejection_history
         WHERE request_id = p_request_id AND authority_or_stage = 'faculty'
           AND payment_required = TRUE AND COALESCE(resolved, FALSE) = FALSE
           AND UPPER(COALESCE(payment_status, 'PENDING_PAYMENT')) IN ('PENDING_PAYMENT', 'PAYMENT_REQUIRED', 'AWAITING_PAYMENT', 'REQUIRED', 'REJECTED')
    ) THEN
        v_next_status := 'ACTION_REQUIRED';
    ELSIF EXISTS (
        SELECT 1 FROM public.clearance_items
         WHERE request_id = p_request_id AND authority IN ('library', 'accounts', 'lab')
           AND payment_required = TRUE AND UPPER(COALESCE(payment_status::TEXT, '')) = 'PENDING_REVIEW'
    ) OR EXISTS (
        SELECT 1 FROM public.rejection_history
         WHERE request_id = p_request_id AND authority_or_stage = 'faculty'
           AND payment_required = TRUE AND COALESCE(resolved, FALSE) = FALSE
           AND UPPER(COALESCE(payment_status, '')) = 'PENDING_REVIEW'
    ) THEN
        v_next_status := 'PAYMENT_VERIFICATION_PENDING';
    ELSIF COALESCE(v_req.faculty_status::TEXT, 'PENDING') = 'APPROVED'
      AND COALESCE(v_req.library_status::TEXT, 'PENDING') = 'APPROVED'
      AND COALESCE(v_req.accounts_status::TEXT, 'PENDING') = 'APPROVED'
      AND COALESCE(v_req.lab_status::TEXT, 'PENDING') = 'APPROVED' THEN
        v_next_status := 'HOD_REVIEW';
    ELSIF COALESCE(v_req.faculty_status::TEXT, 'PENDING') = 'APPROVED' THEN
        v_next_status := 'IN_REVIEW';
    ELSE
        v_next_status := 'PENDING_FACULTY_REVIEW';
    END IF;

    UPDATE public.no_due_requests
       SET status = v_next_status::public.request_status,
           updated_at = v_now
     WHERE id = p_request_id
       AND status::TEXT IS DISTINCT FROM v_next_status;

    RETURN jsonb_build_object('success', true, 'request_id', p_request_id, 'status', v_next_status);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.reconcile_all_stale_requests()
RETURNS INTEGER AS $$
DECLARE
    v_req RECORD;
    v_count INTEGER := 0;
BEGIN
    FOR v_req IN
        SELECT id FROM public.no_due_requests
         WHERE status::TEXT <> 'CLEARED'
            OR verification_id IS NULL AND hod_status::TEXT = 'APPROVED'
    LOOP
        PERFORM public.reconcile_request_workflow(v_req.id, NULL);
        v_count := v_count + 1;
    END LOOP;
    RETURN v_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Event-driven trigger: automatically unlock HOD review when Library, Accounts, and Lab complete
CREATE OR REPLACE FUNCTION public.trg_fn_reconcile_on_clearance_item_change()
RETURNS TRIGGER AS $$
BEGIN
    IF pg_trigger_depth() <= 1 AND NEW.request_id IS NOT NULL THEN
        PERFORM public.reconcile_request_workflow(NEW.request_id, NEW.reviewed_by);
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_reconcile_on_clearance_item_change ON public.clearance_items;
CREATE TRIGGER trg_reconcile_on_clearance_item_change
AFTER INSERT OR UPDATE OF status, payment_status ON public.clearance_items
FOR EACH ROW
EXECUTE FUNCTION public.trg_fn_reconcile_on_clearance_item_change();

-- Event-driven trigger: automatically reconcile Faculty stage on payment confirmation
CREATE OR REPLACE FUNCTION public.trg_fn_reconcile_on_payment_change()
RETURNS TRIGGER AS $$
BEGIN
    IF pg_trigger_depth() <= 1 AND NEW.request_id IS NOT NULL AND NEW.verification_status = 'CONFIRMED' THEN
        PERFORM public.reconcile_request_workflow(NEW.request_id, NEW.verified_by);
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_reconcile_on_payment_change ON public.payment_submissions;
CREATE TRIGGER trg_reconcile_on_payment_change
AFTER INSERT OR UPDATE OF verification_status ON public.payment_submissions
FOR EACH ROW
EXECUTE FUNCTION public.trg_fn_reconcile_on_payment_change();

-- Safely backfill any existing inconsistent requests in PostgreSQL without altering approvals
SELECT public.reconcile_all_stale_requests();
