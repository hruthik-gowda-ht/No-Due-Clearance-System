-- ==============================================================================
-- CAUVERY INSTITUTE OF TECHNOLOGY (Affiliated to VTU)
-- COLLEGE NO-DUE CLEARANCE MANAGEMENT SYSTEM
-- Migration: Password Policy Enforcement (Minimum 12 chars, Uppercase,
--            Lowercase, Number, Special Character !@#$%^&*)
-- Note: Does not modify existing user records or stored passwords.
-- ==============================================================================

-- 1. Canonical Server-Side Password Strength Validator
CREATE OR REPLACE FUNCTION public.validate_password_policy(p_password TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
    IF p_password IS NULL OR char_length(p_password) < 12 THEN
        RAISE EXCEPTION 'Password does not satisfy security requirements: Minimum 12 characters.';
    END IF;

    IF p_password !~ '[A-Z]' THEN
        RAISE EXCEPTION 'Password does not satisfy security requirements: At least 1 uppercase letter (A-Z).';
    END IF;

    IF p_password !~ '[a-z]' THEN
        RAISE EXCEPTION 'Password does not satisfy security requirements: At least 1 lowercase letter (a-z).';
    END IF;

    IF p_password !~ '[0-9]' THEN
        RAISE EXCEPTION 'Password does not satisfy security requirements: At least 1 number (0-9).';
    END IF;

    IF p_password !~ '[!@#$%^&*]' THEN
        RAISE EXCEPTION 'Password does not satisfy security requirements: At least 1 special character (! @ # $ %% ^ & *).';
    END IF;

    RETURN TRUE;
END;
$$;

-- 2. Admin-Authorized Password Reset RPC Enforcing Policy
CREATE OR REPLACE FUNCTION public.reset_user_password_with_policy(
    p_target_user_id UUID,
    p_new_password TEXT,
    p_require_change BOOLEAN DEFAULT false
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_caller_role user_role;
BEGIN
    SELECT role INTO v_caller_role
    FROM public.profiles
    WHERE id = auth.uid() AND is_active = true;

    IF v_caller_role IS DISTINCT FROM 'admin' THEN
        RAISE EXCEPTION 'Unauthorized: Only an active administrator can reset user passwords.';
    END IF;

    -- Enforce strong password policy before altering auth record
    PERFORM public.validate_password_policy(p_new_password);

    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_target_user_id AND is_active = true) THEN
        RAISE EXCEPTION 'Target user account not found or deactivated.';
    END IF;

    UPDATE auth.users
    SET encrypted_password = crypt(p_new_password, gen_salt('bf')),
        updated_at = now()
    WHERE id = p_target_user_id;

    UPDATE public.profiles
    SET must_change_password = COALESCE(p_require_change, false),
        is_temporary_password = COALESCE(p_require_change, false),
        updated_at = now()
    WHERE id = p_target_user_id;

    INSERT INTO public.audit_logs (
        user_id,
        user_role,
        action,
        entity_type,
        entity_id,
        new_state
    ) VALUES (
        auth.uid(),
        'admin',
        'ADMIN_RESET_USER_PASSWORD',
        'profiles',
        p_target_user_id::TEXT,
        jsonb_build_object('require_password_change', COALESCE(p_require_change, false))
    );
END;
$$;

REVOKE ALL ON FUNCTION public.reset_user_password_with_policy(UUID, TEXT, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reset_user_password_with_policy(UUID, TEXT, BOOLEAN) TO authenticated, service_role;
