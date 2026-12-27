-- ==============================================================================
-- CAUVERY INSTITUTE OF TECHNOLOGY - CLEARANCE SYSTEM
-- Migration: 20261226000002_qr_permissions_and_demo_placeholders.sql
-- Purpose:
--   1. Add temporary Demo QR placeholder metadata (is_demo, demo_banner) to
--      public.payment_qr_configs without overwriting existing valid QRs.
--   2. Enforce exact database-level role & department isolation rules:
--      - Central Accounts QR & Central Library QR: Admin-only upload/replace/remove.
--        Accounts & Library staff have read-only SELECT visibility.
--      - Department QR & Department Lab QR: Admin OR active verified HOD of the
--        matching department only. Cross-department HOD modifications blocked.
--      - Common Institutional QR: Verified HOD-only (existing rule preserved).
-- ==============================================================================

ALTER TABLE IF EXISTS public.payment_qr_configs
    ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS demo_banner TEXT;

CREATE OR REPLACE FUNCTION public.enforce_qr_config_permissions()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_actor_id UUID;
    v_actor RECORD;
    v_check_auth TEXT;
    v_check_dept UUID;
    v_check_common BOOLEAN;
BEGIN
    v_actor_id := COALESCE(auth.uid(), CASE WHEN TG_OP = 'DELETE' THEN OLD.updated_by ELSE NEW.updated_by END);

    -- Allow internal/system SQL seeding during migrations when no authenticated user context exists
    IF v_actor_id IS NULL THEN
        RETURN COALESCE(NEW, OLD);
    END IF;

    SELECT id, role, is_active, is_verified, verification_status, department_id
      INTO v_actor
      FROM public.profiles
     WHERE id = v_actor_id;

    IF v_actor.id IS NULL
       OR v_actor.is_active IS DISTINCT FROM TRUE
       OR COALESCE(v_actor.is_verified, TRUE) = FALSE
       OR COALESCE(v_actor.verification_status, 'PENDING') <> 'VERIFIED' THEN
        RAISE EXCEPTION 'Access Denied: Only active, verified Admin or authorized Department HOD accounts may manage payment QRs.';
    END IF;

    v_check_auth := CASE WHEN TG_OP = 'DELETE' THEN OLD.authority ELSE NEW.authority END;
    v_check_dept := CASE WHEN TG_OP = 'DELETE' THEN OLD.department_id ELSE NEW.department_id END;
    v_check_common := CASE WHEN TG_OP = 'DELETE' THEN COALESCE(OLD.is_common, FALSE) ELSE COALESCE(NEW.is_common, FALSE) END;

    -- On UPDATE, verify actor is authorized for BOTH previous and new QR scope
    IF TG_OP = 'UPDATE' THEN
        IF OLD.authority IN ('accounts', 'library') AND v_actor.role <> 'admin' THEN
            RAISE EXCEPTION 'Access Denied: Only System Administrators may replace or remove Central % QR codes.', OLD.authority;
        END IF;
        IF OLD.authority IN ('department', 'academic', 'lab') THEN
            IF v_actor.role = 'hod' AND (OLD.department_id IS NULL OR v_actor.department_id IS DISTINCT FROM OLD.department_id) THEN
                RAISE EXCEPTION 'Access Denied: HOD cannot modify another department''s QR record.';
            ELSIF v_actor.role NOT IN ('admin', 'hod') THEN
                RAISE EXCEPTION 'Access Denied: Unauthorized staff cannot modify department or lab QR records.';
            END IF;
        END IF;
    END IF;

    IF v_check_common = TRUE OR v_check_auth = 'common' THEN
        IF v_actor.role <> 'hod' THEN
            RAISE EXCEPTION 'Access Denied: Only an active, verified Head of Department may manage the common institutional QR code.';
        END IF;
        RETURN COALESCE(NEW, OLD);
    END IF;

    IF v_check_auth IN ('accounts', 'library') THEN
        IF v_actor.role <> 'admin' THEN
            RAISE EXCEPTION 'Access Denied: Only System Administrators may upload, replace, or remove Central % QR codes.', v_check_auth;
        END IF;
        RETURN COALESCE(NEW, OLD);
    END IF;

    IF v_check_auth IN ('department', 'academic', 'lab') THEN
        IF v_actor.role = 'admin' THEN
            RETURN COALESCE(NEW, OLD);
        END IF;
        IF v_actor.role = 'hod' THEN
            IF v_check_dept IS NULL OR v_actor.department_id IS DISTINCT FROM v_check_dept THEN
                RAISE EXCEPTION 'Access Denied: HOD can only upload, replace, or remove QR codes belonging to their own department.';
            END IF;
            RETURN COALESCE(NEW, OLD);
        END IF;
        RAISE EXCEPTION 'Access Denied: Only Admin or the respective department HOD may manage % QR codes.', v_check_auth;
    END IF;

    RAISE EXCEPTION 'Access Denied: Invalid payment QR authority scope (%).', v_check_auth;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_qr_config_permissions ON public.payment_qr_configs;
CREATE TRIGGER trg_enforce_qr_config_permissions
    BEFORE INSERT OR UPDATE OR DELETE ON public.payment_qr_configs
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_qr_config_permissions();

-- RLS Policies for payment_qr_configs
ALTER TABLE public.payment_qr_configs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS authenticated_read_payment_qrs ON public.payment_qr_configs;
CREATE POLICY authenticated_read_payment_qrs
ON public.payment_qr_configs
FOR SELECT
USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS admin_and_hod_manage_payment_qrs ON public.payment_qr_configs;
CREATE POLICY admin_and_hod_manage_payment_qrs
ON public.payment_qr_configs
FOR ALL
USING (
    EXISTS (
        SELECT 1 FROM public.profiles p
         WHERE p.id = auth.uid()
           AND p.is_active = TRUE
           AND COALESCE(p.is_verified, TRUE) = TRUE
           AND COALESCE(p.verification_status, 'PENDING') = 'VERIFIED'
           AND (
               (p.role = 'admin' AND COALESCE(payment_qr_configs.is_common, FALSE) = FALSE)
               OR (
                   p.role = 'hod'
                   AND (
                       COALESCE(payment_qr_configs.is_common, FALSE) = TRUE
                       OR (
                           payment_qr_configs.authority IN ('department', 'academic', 'lab')
                           AND payment_qr_configs.department_id IS NOT NULL
                           AND payment_qr_configs.department_id = p.department_id
                       )
                   )
               )
           )
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.profiles p
         WHERE p.id = auth.uid()
           AND p.is_active = TRUE
           AND COALESCE(p.is_verified, TRUE) = TRUE
           AND COALESCE(p.verification_status, 'PENDING') = 'VERIFIED'
           AND (
               (p.role = 'admin' AND COALESCE(payment_qr_configs.is_common, FALSE) = FALSE)
               OR (
                   p.role = 'hod'
                   AND (
                       COALESCE(payment_qr_configs.is_common, FALSE) = TRUE
                       OR (
                           payment_qr_configs.authority IN ('department', 'academic', 'lab')
                           AND payment_qr_configs.department_id IS NOT NULL
                           AND payment_qr_configs.department_id = p.department_id
                       )
                   )
               )
           )
    )
);
