-- ==============================================================================
-- CAUVERY INSTITUTE OF TECHNOLOGY - CLEARANCE SYSTEM
-- Migration: 20261213000005_rejection_reasons_and_payment_workflow.sql
-- Purpose:
--   Implement structured predefined rejection reasons (No Assignment, Attendance
--   Shortage, Other), department-scoped UPI Payment QR configs with configurable
--   amounts and enable/disable toggles, department payment verification workflow,
--   payment history preservation across resubmissions, and non-bypass enforcement
--   for institutional attendance eligibility rules.
-- ==============================================================================

-- 1. Extend payment_qr_configs with department scoping, configurable amount, & updater tracking
ALTER TABLE IF EXISTS public.payment_qr_configs
    DROP CONSTRAINT IF EXISTS payment_qr_configs_authority_check;

ALTER TABLE IF EXISTS public.payment_qr_configs
    ADD CONSTRAINT payment_qr_configs_authority_check
    CHECK (authority IN ('library', 'accounts', 'lab', 'department', 'academic'));

ALTER TABLE IF EXISTS public.payment_qr_configs
    ADD COLUMN IF NOT EXISTS department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS department_name TEXT,
    ADD COLUMN IF NOT EXISTS payment_amount NUMERIC(10, 2),
    ADD COLUMN IF NOT EXISTS default_amount NUMERIC(10, 2),
    ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- Ensure one active QR per (authority, department_id)
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_payment_qr_per_dept_authority
    ON public.payment_qr_configs (authority, COALESCE(department_id, '00000000-0000-0000-0000-000000000000'::UUID))
    WHERE is_active = TRUE;

-- 2. Update rejection_history predefined category constraint & structured department payment fields
ALTER TABLE IF EXISTS public.rejection_history
    DROP CONSTRAINT IF EXISTS rejection_history_rejection_category_check;

ALTER TABLE IF EXISTS public.rejection_history
    ADD CONSTRAINT rejection_history_rejection_category_check
    CHECK (rejection_category IN ('no_assignment', 'attendance_shortage', 'other', 'assignment_pending'));

ALTER TABLE IF EXISTS public.rejection_history
    ADD COLUMN IF NOT EXISTS subject_record_id UUID,
    ADD COLUMN IF NOT EXISTS subject_name TEXT,
    ADD COLUMN IF NOT EXISTS department TEXT,
    ADD COLUMN IF NOT EXISTS payment_qr_id UUID REFERENCES public.payment_qr_configs(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS payment_instructions TEXT;

ALTER TABLE IF EXISTS public.rejection_history
    DROP CONSTRAINT IF EXISTS chk_other_rejection_explanation;

ALTER TABLE IF EXISTS public.rejection_history
    ADD CONSTRAINT chk_other_rejection_explanation
    CHECK (rejection_category != 'other' OR length(trim(coalesce(explanation, ''))) > 0);

-- 3. Add Attendance Shortage department payment tracking columns on no_due_requests
ALTER TABLE IF EXISTS public.no_due_requests
    ADD COLUMN IF NOT EXISTS attendance_shortage_payment_required BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS attendance_shortage_payment_status TEXT NOT NULL DEFAULT 'NOT_REQUIRED',
    ADD COLUMN IF NOT EXISTS attendance_shortage_amount NUMERIC(10, 2),
    ADD COLUMN IF NOT EXISTS attendance_shortage_qr_id UUID REFERENCES public.payment_qr_configs(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS attendance_shortage_instructions TEXT,
    ADD COLUMN IF NOT EXISTS attendance_shortage_department TEXT;

-- 4. Enrich payment_submissions with USN, request code, department, rejection reason, resubmission lineage
ALTER TABLE IF EXISTS public.payment_submissions
    ADD COLUMN IF NOT EXISTS request_code TEXT,
    ADD COLUMN IF NOT EXISTS student_usn TEXT,
    ADD COLUMN IF NOT EXISTS department TEXT,
    ADD COLUMN IF NOT EXISTS department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
    ADD COLUMN IF NOT EXISTS resubmission_of UUID REFERENCES public.payment_submissions(id) ON DELETE SET NULL;

ALTER TABLE IF EXISTS public.payment_submissions
    ALTER COLUMN clearance_item_id DROP NOT NULL;

ALTER TABLE IF EXISTS public.payment_submissions
    DROP CONSTRAINT IF EXISTS chk_payment_reject_reason_mandatory;

ALTER TABLE IF EXISTS public.payment_submissions
    ADD CONSTRAINT chk_payment_reject_reason_mandatory
    CHECK (verification_status != 'REJECTED' OR length(trim(coalesce(rejection_reason, reviewer_remarks, ''))) > 0);

-- 5. Institutional condonation rule default (strictly disabled by default so payment cannot bypass attendance eligibility)
INSERT INTO public.system_settings (key, value, description)
VALUES (
    'attendance_condonation_allowed',
    'false',
    'Explicit institutional condonation rule: when false, attendance fine payment does not bypass minimum attendance threshold.'
)
ON CONFLICT (key) DO NOTHING;

-- 6. Trigger to prevent automatic clearance approval on payment upload/verification and enforce condonation rule
CREATE OR REPLACE FUNCTION public.enforce_payment_and_eligibility_integrity()
RETURNS TRIGGER AS $$
DECLARE
    v_condonation BOOLEAN := FALSE;
    v_setting TEXT;
BEGIN
    -- Payment verification alone must NEVER bypass eligibility threshold unless explicit condonation rule allows it
    IF NEW.faculty_status = 'APPROVED' AND OLD.faculty_status IS DISTINCT FROM 'APPROVED' THEN
        IF COALESCE(NEW.attendance_percentage, 0) < COALESCE((SELECT value::NUMERIC FROM public.system_settings WHERE key = 'minimum_attendance_percentage' LIMIT 1), 85) THEN
            SELECT value::TEXT INTO v_setting FROM public.system_settings WHERE key = 'attendance_condonation_allowed' LIMIT 1;
            v_condonation := lower(coalesce(v_setting, 'false')) = 'true';
            IF NOT (v_condonation AND upper(coalesce(NEW.attendance_shortage_payment_status, '')) = 'CONFIRMED') THEN
                RAISE EXCEPTION 'Academic approval blocked: Attendance below mandatory threshold cannot be bypassed by payment unless an explicit institutional condonation rule permits it.';
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_enforce_payment_and_eligibility_integrity ON public.no_due_requests;
CREATE TRIGGER trg_enforce_payment_and_eligibility_integrity
    BEFORE UPDATE ON public.no_due_requests
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_payment_and_eligibility_integrity();
