CREATE TABLE public.webhook_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id text,
  amount_paise integer,
  rupees integer,
  telegram_chat_id text,
  generated_key text,
  plan_label text,
  expires_at timestamptz,
  status text NOT NULL,
  telegram_sent boolean NOT NULL DEFAULT false,
  error text,
  raw jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_webhook_logs_created_at ON public.webhook_logs (created_at DESC);
CREATE INDEX idx_webhook_logs_payment_id ON public.webhook_logs (payment_id);

GRANT ALL ON public.webhook_logs TO service_role;

ALTER TABLE public.webhook_logs ENABLE ROW LEVEL SECURITY;

-- No anon/authenticated policies: only service_role (used by edge functions) can access.
CREATE POLICY "service role full access"
  ON public.webhook_logs FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);