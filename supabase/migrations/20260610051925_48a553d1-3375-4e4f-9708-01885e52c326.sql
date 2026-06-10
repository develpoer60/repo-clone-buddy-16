CREATE TABLE public.payment_user_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  telegram_chat_id text NOT NULL,
  phone text,
  email text,
  source text NOT NULL DEFAULT 'payment_page',
  expires_at timestamp with time zone NOT NULL DEFAULT (now() + interval '6 hours'),
  used_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT payment_user_links_contact_check CHECK (phone IS NOT NULL OR email IS NOT NULL)
);

CREATE INDEX payment_user_links_phone_idx ON public.payment_user_links (phone, created_at DESC) WHERE phone IS NOT NULL;
CREATE INDEX payment_user_links_email_idx ON public.payment_user_links (email, created_at DESC) WHERE email IS NOT NULL;
CREATE INDEX payment_user_links_chat_idx ON public.payment_user_links (telegram_chat_id, created_at DESC);

GRANT ALL ON public.payment_user_links TO service_role;

ALTER TABLE public.payment_user_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role can manage payment user links"
ON public.payment_user_links
FOR ALL
TO service_role
USING (true)
WITH CHECK (true);