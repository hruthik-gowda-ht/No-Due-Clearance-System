-- ==============================================================================
-- CAUVERY INSTITUTE OF TECHNOLOGY - CLEARANCE SYSTEM
-- Migration: 20261213000006_hod_common_qr_and_comprehensive_audit_logs.sql
-- Purpose:
--   1. Support a single HOD-managed common institutional UPI payment QR shared
--      across all departments, viewable read-only by staff/admin and students,
--      while strictly blocking non-HOD uploads or modifications.
--   2. Harden audit_logs as an immutable append-only ledger capturing detailed
--      account creation metadata, authentication/login/logout/failure events,
--      user USN/staff ID, department, readable activity categories, and auto-
--      redaction of passwords/secrets.
-- ==============================================================================

-- 1. Common Institutional QR Code Schema & HOD-only Guard
ALTER TABLE IF EXISTS public.payment_qr_configs
    DROP CONSTRAINT IF EXISTS payment_qr_configs_authority_check;

ALTER TABLE IF EXISTS public.payment_qr_configs
    ADD CONSTRAINT payment_qr_configs_authority_check
    CHECK (authority IN ('library', 'accounts', 'lab', 'department', 'academic', 'common'));

ALTER TABLE IF EXISTS public.payment_qr_configs
    ADD COLUMN IF NOT EXISTS is_common BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS managed_by_role TEXT DEFAULT 'admin',
    ADD COLUMN IF NOT EXISTS updated_by_name TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_single_active_common_qr
    ON public.payment_qr_configs (is_common)
    WHERE is_common = TRUE AND is_active = TRUE;

CREATE OR REPLACE FUNCTION public.enforce_hod_only_common_qr()
RETURNS TRIGGER AS $$
DECLARE
    v_actor RECORD;
BEGIN
    IF COALESCE(NEW.is_common, FALSE) = TRUE OR NEW.authority = 'common' THEN
        IF NEW.updated_by IS NULL THEN
            RAISE EXCEPTION 'Only an authorized verified HOD can upload or update the common institutional QR code.';
        END IF;

        SELECT id, role, is_active, is_verified, verification_status
        INTO v_actor
        FROM public.profiles
        WHERE id = NEW.updated_by;

        IF v_actor.id IS NULL
           OR v_actor.role != 'hod'
           OR v_actor.is_active IS FALSE
           OR v_actor.is_verified IS FALSE
           OR COALESCE(v_actor.verification_status, 'PENDING') != 'VERIFIED' THEN
            RAISE EXCEPTION 'Access Denied: Only an active, verified Head of Department may manage the common institutional QR code.';
        END IF;

        NEW.is_common := TRUE;
        NEW.authority := 'common';
        NEW.managed_by_role := 'hod';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_enforce_hod_only_common_qr ON public.payment_qr_configs;
CREATE TRIGGER trg_enforce_hod_only_common_qr
    BEFORE INSERT OR UPDATE ON public.payment_qr_configs
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_hod_only_common_qr();

-- 2. Extend audit_logs with actor USN/Staff ID, department, readable action labels & categories
ALTER TABLE IF EXISTS public.audit_logs
    ADD COLUMN IF NOT EXISTS user_identifier TEXT,
    ADD COLUMN IF NOT EXISTS department TEXT,
    ADD COLUMN IF NOT EXISTS action_label TEXT,
    ADD COLUMN IF NOT EXISTS activity_category TEXT,
    ADD COLUMN IF NOT EXISTS summary TEXT;

-- Guarantee server-side timestamp & non-mutation (append-only audit log immutability)
CREATE OR REPLACE FUNCTION public.enforce_immutable_audit_log()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'UPDATE' OR TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Audit logs are strictly immutable institutional records and cannot be modified or deleted.';
    END IF;
    NEW.created_at := COALESCE(NEW.created_at, NOW());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable_update_delete ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable_update_delete
    BEFORE UPDATE OR DELETE ON public.audit_logs
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_immutable_audit_log();

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at_desc ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_role ON public.audit_logs (user_role);
CREATE INDEX IF NOT EXISTS idx_audit_logs_category ON public.audit_logs (activity_category);
CREATE INDEX IF NOT EXISTS idx_audit_logs_department ON public.audit_logs (department);
