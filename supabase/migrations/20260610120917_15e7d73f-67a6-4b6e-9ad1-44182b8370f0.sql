CREATE OR REPLACE FUNCTION public.deactivate_expired_access_keys()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  changed_count integer := 0;
BEGIN
  UPDATE public.access_keys
  SET active = false,
      updated_at = now()
  WHERE active = true
    AND expires_at IS NOT NULL
    AND expires_at <= now();

  GET DIAGNOSTICS changed_count = ROW_COUNT;
  RETURN changed_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.deactivate_expired_access_keys() TO service_role;

CREATE INDEX IF NOT EXISTS idx_access_keys_key_active_expires
  ON public.access_keys (key, active, expires_at);

CREATE INDEX IF NOT EXISTS idx_access_keys_payment_active_expires
  ON public.access_keys (razorpay_payment_id, active, expires_at)
  WHERE razorpay_payment_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_webhook_logs_status_created_generated
  ON public.webhook_logs (status, created_at DESC)
  WHERE generated_key IS NOT NULL;