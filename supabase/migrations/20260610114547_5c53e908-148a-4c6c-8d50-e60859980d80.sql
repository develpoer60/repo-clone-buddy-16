CREATE TABLE public.admin_notifications (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  payment_id text NOT NULL,
  access_key text,
  gmail text,
  phone text,
  rupees integer,
  plan_label text,
  verified boolean NOT NULL DEFAULT false,
  missing_fields text[] NOT NULL DEFAULT '{}',
  telegram_sent boolean NOT NULL DEFAULT false,
  admin_chat_ids text[] NOT NULL DEFAULT '{}',
  message_preview text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX idx_admin_notifications_payment_id ON public.admin_notifications(payment_id);
CREATE INDEX idx_admin_notifications_created_at ON public.admin_notifications(created_at DESC);

GRANT ALL ON public.admin_notifications TO service_role;

ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service role full access on admin_notifications"
  ON public.admin_notifications
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);