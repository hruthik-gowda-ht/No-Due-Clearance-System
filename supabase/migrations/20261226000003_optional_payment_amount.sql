-- ==============================================================================
-- CAUVERY INSTITUTE OF TECHNOLOGY - CLEARANCE SYSTEM
-- Migration: 20261226000003_optional_payment_amount.sql
-- Purpose:
--   Allow payment QR configurations, clearance rejections, and student payment
--   evidence submissions to operate without forcing a pre-configured amount,
--   while preserving all historical amount values and records non-destructively.
-- ==============================================================================

-- 1. Allow NULL / optional payment amount on payment_submissions without dropping existing rows
DO $$
DECLARE
    v_conname TEXT;
BEGIN
    ALTER TABLE IF EXISTS public.payment_submissions
        ALTER COLUMN amount DROP NOT NULL;

    SELECT conname INTO v_conname
      FROM pg_constraint
     WHERE conrelid = 'public.payment_submissions'::regclass
       AND contype = 'c'
       AND pg_get_constraintdef(oid) ILIKE '%amount%'
     LIMIT 1;

    IF v_conname IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.payment_submissions DROP CONSTRAINT IF EXISTS %I', v_conname);
    END IF;

    ALTER TABLE public.payment_submissions
        ADD CONSTRAINT chk_payment_submissions_amount_non_negative
        CHECK (amount IS NULL OR amount >= 0);
EXCEPTION WHEN OTHERS THEN
    NULL;
END $$;

-- 2. Update submit_payment_evidence RPC so p_amount may be NULL when no preset amount is configured
CREATE OR REPLACE FUNCTION public.submit_payment_evidence(
    p_clearance_item_id UUID,
    p_student_id UUID,
    p_amount NUMERIC DEFAULT NULL,
    p_screenshot_url TEXT DEFAULT '',
    p_transaction_ref TEXT DEFAULT NULL,
    p_notes TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
    v_item RECORD;
    v_req RECORD;
    v_sub_id UUID;
    v_expected_amt NUMERIC;
BEGIN
    SELECT * INTO v_item FROM public.clearance_items WHERE id = p_clearance_item_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Clearance item not found';
    END IF;

    SELECT * INTO v_req FROM public.no_due_requests WHERE id = v_item.request_id;
    IF v_req.student_id != p_student_id THEN
        RAISE EXCEPTION 'Unauthorized: You can only upload payment evidence for your own clearance item.';
    END IF;

    IF NOT v_item.payment_required THEN
        RAISE EXCEPTION 'Payment is not required for this clearance item.';
    END IF;

    IF p_screenshot_url IS NULL OR length(trim(p_screenshot_url)) = 0 THEN
        RAISE EXCEPTION 'Payment screenshot upload is required.';
    END IF;

    IF p_amount IS NOT NULL AND p_amount < 0 THEN
        RAISE EXCEPTION 'Payment amount must be a non-negative number.';
    END IF;

    v_expected_amt := v_item.payment_amount;
    IF v_expected_amt IS NOT NULL AND v_expected_amt > 0 THEN
        IF p_amount IS NULL OR ABS(p_amount - v_expected_amt) > 0.01 THEN
            RAISE EXCEPTION 'Payment amount must match the required fee of ₹%.', v_expected_amt;
        END IF;
    END IF;

    INSERT INTO public.payment_submissions (
        clearance_item_id,
        request_id,
        student_id,
        authority,
        amount,
        screenshot_url,
        transaction_reference,
        student_notes,
        verification_status
    ) VALUES (
        p_clearance_item_id,
        v_item.request_id,
        p_student_id,
        v_item.authority,
        CASE WHEN p_amount IS NOT NULL AND p_amount > 0 THEN p_amount ELSE NULL END,
        p_screenshot_url,
        p_transaction_ref,
        p_notes,
        'PENDING_REVIEW'
    )
    RETURNING id INTO v_sub_id;

    UPDATE public.clearance_items
       SET payment_status = 'PENDING_REVIEW',
           updated_at = timezone('utc'::text, now())
     WHERE id = p_clearance_item_id;

    INSERT INTO public.audit_logs (user_id, user_role, action, entity_type, entity_id, new_state)
    VALUES (
        p_student_id,
        'student',
        'UPLOAD_PAYMENT_EVIDENCE',
        'payment_submissions',
        v_sub_id,
        jsonb_build_object(
            'clearance_item_id', p_clearance_item_id,
            'amount', p_amount,
            'transaction_ref', p_transaction_ref
        )
    );

    RETURN jsonb_build_object('submission_id', v_sub_id, 'status', 'PENDING_REVIEW');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
