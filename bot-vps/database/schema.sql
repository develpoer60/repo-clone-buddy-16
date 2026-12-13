-- Insights Editor bot: complete empty-database schema (structure only, no customer data).
-- Run once on a NEW Supabase/Postgres project (SQL editor). Safe to re-run: uses IF NOT EXISTS / OR REPLACE.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";


CREATE TABLE IF NOT EXISTS public."access_keys" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "key" text NOT NULL,
  "label" text DEFAULT 'User'::text,
  "active" boolean DEFAULT true NOT NULL,
  "expires_at" timestamp with time zone,
  "max_devices" integer DEFAULT 1 NOT NULL,
  "device_fingerprints" text[] DEFAULT '{}'::text[],
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "razorpay_payment_id" text,
  "telegram_chat_id" text,
  "last_seen_at" timestamp with time zone,
  "legacy" boolean DEFAULT false NOT NULL,
  "legacy_checked_at" timestamp with time zone,
  "device_last_seen" jsonb DEFAULT '{}'::jsonb NOT NULL,
  CONSTRAINT "access_keys_pkey" PRIMARY KEY (id),
  CONSTRAINT "access_keys_key_key" UNIQUE (key),
  CONSTRAINT "access_keys_razorpay_payment_id_key" UNIQUE (razorpay_payment_id)
);

CREATE TABLE IF NOT EXISTS public."admin_notifications" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "payment_id" text NOT NULL,
  "access_key" text,
  "gmail" text,
  "phone" text,
  "rupees" integer,
  "plan_label" text,
  "verified" boolean DEFAULT false NOT NULL,
  "missing_fields" text[] DEFAULT '{}'::text[] NOT NULL,
  "telegram_sent" boolean DEFAULT false NOT NULL,
  "admin_chat_ids" text[] DEFAULT '{}'::text[] NOT NULL,
  "message_preview" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "admin_notifications_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."api_settings" (
  "id" integer DEFAULT 1 NOT NULL,
  "current_key" text,
  "monthly_limit" integer DEFAULT 500 NOT NULL,
  "used_count" integer DEFAULT 0 NOT NULL,
  "alerted_warning" boolean DEFAULT false NOT NULL,
  "alerted_urgent" boolean DEFAULT false NOT NULL,
  "period_start" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "api_settings_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."ig_scrape_cache" (
  "cache_key" text NOT NULL,
  "payload" jsonb NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "ig_scrape_cache_pkey" PRIMARY KEY (cache_key)
);

CREATE TABLE IF NOT EXISTS public."payment_user_links" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "telegram_chat_id" text,
  "phone" text,
  "email" text,
  "source" text DEFAULT 'payment_page'::text NOT NULL,
  "expires_at" timestamp with time zone DEFAULT (now() + '06:00:00'::interval) NOT NULL,
  "used_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "payment_user_links_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."reels_data" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "account" text NOT NULL,
  "post_index" integer NOT NULL,
  "data" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "reels_data_pkey" PRIMARY KEY (id),
  CONSTRAINT "reels_data_account_post_index_key" UNIQUE (account, post_index)
);

CREATE TABLE IF NOT EXISTS public."search_cache" (
  "cache_key" text NOT NULL,
  "username" text NOT NULL,
  "type" text NOT NULL,
  "pages" integer DEFAULT 1 NOT NULL,
  "payload" jsonb NOT NULL,
  "hits" integer DEFAULT 0 NOT NULL,
  "stored_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  CONSTRAINT "search_cache_pkey" PRIMARY KEY (cache_key)
);

CREATE TABLE IF NOT EXISTS public."webhook_logs" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "payment_id" text,
  "amount_paise" integer,
  "rupees" integer,
  "telegram_chat_id" text,
  "generated_key" text,
  "plan_label" text,
  "expires_at" timestamp with time zone,
  "status" text NOT NULL,
  "telegram_sent" boolean DEFAULT false NOT NULL,
  "error" text,
  "raw" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "webhook_logs_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."oxapay_orders" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "telegram_chat_id" text NOT NULL,
  "telegram_update_id" bigint NOT NULL,
  "plan_id" text NOT NULL,
  "amount" numeric(12,2) NOT NULL,
  "currency" text DEFAULT 'USD'::text NOT NULL,
  "duration_days" integer,
  "track_id" text,
  "payment_url" text,
  "status" text DEFAULT 'pending'::text NOT NULL,
  "access_key_id" uuid,
  "delivered_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "product" text DEFAULT 'instagram'::text NOT NULL,
  "external_key_code" text,
  "external_key_expires_at" timestamp with time zone,
  "payment_verified_at" timestamp with time zone,
  "payment_provider" text DEFAULT 'oxapay'::text NOT NULL,
  CONSTRAINT "oxapay_orders_pkey" PRIMARY KEY (id),
  CONSTRAINT "oxapay_orders_telegram_update_id_key" UNIQUE (telegram_update_id),
  CONSTRAINT "oxapay_orders_track_id_key" UNIQUE (track_id),
  CONSTRAINT "oxapay_orders_payment_provider_check" CHECK ((payment_provider = ANY (ARRAY['oxapay'::text, 'binance'::text]))),
  CONSTRAINT "oxapay_product_valid" CHECK ((product = ANY (ARRAY['instagram'::text, 'tiktok'::text])))
);

CREATE TABLE IF NOT EXISTS public."public_bot_users" (
  "telegram_chat_id" text NOT NULL,
  "first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
  "telegram_name" text,
  "telegram_username" text,
  CONSTRAINT "public_bot_users_pkey" PRIMARY KEY (telegram_chat_id)
);

CREATE TABLE IF NOT EXISTS public."public_bot_notifications" (
  "event_id" text NOT NULL,
  "kind" text NOT NULL,
  "payload" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "delivered_at" timestamp with time zone,
  "claim_token" uuid,
  "claimed_at" timestamp with time zone,
  CONSTRAINT "public_bot_notifications_pkey" PRIMARY KEY (event_id),
  CONSTRAINT "public_bot_notifications_kind_check" CHECK ((kind = ANY (ARRAY['user'::text, 'sale'::text])))
);

CREATE TABLE IF NOT EXISTS public."bot_wallet_settings" (
  "id" integer DEFAULT 1 NOT NULL,
  "usdt_rate" numeric(16,6) DEFAULT 90 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "bot_wallet_settings_pkey" PRIMARY KEY (id),
  CONSTRAINT "bot_wallet_settings_id_check" CHECK ((id = 1)),
  CONSTRAINT "bot_wallet_settings_usdt_rate_check" CHECK ((usdt_rate > (0)::numeric))
);

CREATE TABLE IF NOT EXISTS public."bot_wallets" (
  "telegram_chat_id" text NOT NULL,
  "balance_paise" bigint DEFAULT 0 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "bot_wallets_pkey" PRIMARY KEY (telegram_chat_id),
  CONSTRAINT "bot_wallets_balance_paise_check" CHECK ((balance_paise >= 0))
);

CREATE TABLE IF NOT EXISTS public."bot_wallet_sessions" (
  "telegram_chat_id" text NOT NULL,
  "step" text NOT NULL,
  "request_id" uuid,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "bot_wallet_sessions_pkey" PRIMARY KEY (telegram_chat_id),
  CONSTRAINT "bot_wallet_sessions_step_check" CHECK ((step = ANY (ARRAY['amount'::text, 'transaction'::text])))
);

CREATE TABLE IF NOT EXISTS public."bot_wallet_topups" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "telegram_chat_id" text NOT NULL,
  "update_id" bigint NOT NULL,
  "amount_paise" bigint NOT NULL,
  "usdt_rate" numeric(16,6) NOT NULL,
  "expected_usdt" numeric(24,8) NOT NULL,
  "payment_usdt" numeric(24,8) NOT NULL,
  "submitted_id" text,
  "status" text DEFAULT 'awaiting_payment'::text NOT NULL,
  "approval_mode" text,
  "reviewed_by" text,
  "review_reason" text,
  "provider_verified_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "credited_at" timestamp with time zone,
  CONSTRAINT "bot_wallet_topups_pkey" PRIMARY KEY (id),
  CONSTRAINT "bot_wallet_topups_payment_usdt_key" UNIQUE (payment_usdt),
  CONSTRAINT "bot_wallet_topups_update_id_key" UNIQUE (update_id),
  CONSTRAINT "bot_wallet_topups_amount_paise_check" CHECK ((amount_paise >= 1000)),
  CONSTRAINT "bot_wallet_topups_approval_mode_check" CHECK ((approval_mode = ANY (ARRAY['auto'::text, 'manual'::text]))),
  CONSTRAINT "bot_wallet_topups_expected_usdt_check" CHECK ((expected_usdt > (0)::numeric)),
  CONSTRAINT "bot_wallet_topups_status_check" CHECK ((status = ANY (ARRAY['awaiting_payment'::text, 'review'::text, 'approved'::text, 'rejected'::text]))),
  CONSTRAINT "bot_wallet_topups_usdt_rate_check" CHECK ((usdt_rate > (0)::numeric))
);

CREATE TABLE IF NOT EXISTS public."bot_wallet_transaction_claims" (
  "alias" text NOT NULL,
  "topup_id" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "bot_wallet_transaction_claims_pkey" PRIMARY KEY (alias)
);

CREATE TABLE IF NOT EXISTS public."bot_wallet_notifications" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "topup_id" uuid NOT NULL,
  "recipient" text NOT NULL,
  "kind" text NOT NULL,
  "delivered_at" timestamp with time zone,
  CONSTRAINT "bot_wallet_notifications_pkey" PRIMARY KEY (id),
  CONSTRAINT "bot_wallet_notifications_topup_id_recipient_kind_key" UNIQUE (topup_id, recipient, kind),
  CONSTRAINT "bot_wallet_notifications_kind_check" CHECK ((kind = ANY (ARRAY['review'::text, 'auto'::text, 'manual'::text, 'rejected'::text])))
);

CREATE TABLE IF NOT EXISTS public."binance_checkouts" (
  "order_id" uuid NOT NULL,
  "payment_usdt" numeric(24,8) NOT NULL,
  "submitted_id" text,
  "status" text DEFAULT 'pending'::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "binance_checkouts_pkey" PRIMARY KEY (order_id),
  CONSTRAINT "binance_checkouts_payment_usdt_check" CHECK ((payment_usdt > (0)::numeric)),
  CONSTRAINT "binance_checkouts_status_check" CHECK ((status = ANY (ARRAY['pending'::text, 'review'::text, 'paid'::text, 'rejected'::text])))
);

CREATE TABLE IF NOT EXISTS public."binance_subscription_claims" (
  "alias" text NOT NULL,
  "order_id" uuid NOT NULL,
  CONSTRAINT "binance_subscription_claims_pkey" PRIMARY KEY (alias)
);

DO $$ BEGIN ALTER TABLE public."oxapay_orders" ADD CONSTRAINT "oxapay_orders_access_key_id_fkey" FOREIGN KEY (access_key_id) REFERENCES access_keys(id); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE public."bot_wallet_transaction_claims" ADD CONSTRAINT "bot_wallet_transaction_claims_topup_id_fkey" FOREIGN KEY (topup_id) REFERENCES bot_wallet_topups(id); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE public."bot_wallet_notifications" ADD CONSTRAINT "bot_wallet_notifications_topup_id_fkey" FOREIGN KEY (topup_id) REFERENCES bot_wallet_topups(id); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE public."binance_checkouts" ADD CONSTRAINT "binance_checkouts_order_id_fkey" FOREIGN KEY (order_id) REFERENCES oxapay_orders(id); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE public."binance_subscription_claims" ADD CONSTRAINT "binance_subscription_claims_order_id_fkey" FOREIGN KEY (order_id) REFERENCES oxapay_orders(id); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS idx_access_keys_active_expires ON public.access_keys USING btree (expires_at) WHERE (active = true);
CREATE INDEX IF NOT EXISTS idx_access_keys_device_fingerprints_gin ON public.access_keys USING gin (device_fingerprints);
CREATE INDEX IF NOT EXISTS idx_access_keys_key_active_expires ON public.access_keys USING btree (key, active, expires_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_notifications_access_key_unique ON public.admin_notifications USING btree (access_key) WHERE (access_key IS NOT NULL);
CREATE INDEX IF NOT EXISTS idx_admin_notifications_created_at ON public.admin_notifications USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_search_cache_expires_at ON public.search_cache USING btree (expires_at);
CREATE INDEX IF NOT EXISTS idx_search_cache_username ON public.search_cache USING btree (username);
CREATE INDEX IF NOT EXISTS idx_webhook_logs_created_at ON public.webhook_logs USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_webhook_logs_payment_id ON public.webhook_logs USING btree (payment_id);
CREATE INDEX IF NOT EXISTS payment_user_links_chat_idx ON public.payment_user_links USING btree (telegram_chat_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.claim_public_bot_notifications()
 RETURNS SETOF public_bot_notifications
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 UPDATE public.public_bot_notifications SET claim_token=gen_random_uuid(),claimed_at=now() WHERE event_id IN (SELECT event_id FROM public.public_bot_notifications WHERE delivered_at IS NULL AND (claimed_at IS NULL OR claimed_at<now()-interval '5 minutes') ORDER BY created_at LIMIT 10 FOR UPDATE SKIP LOCKED) RETURNING *;
$function$;

CREATE OR REPLACE FUNCTION public.credit_bot_wallet(p_topup_id uuid, p_aliases text[], p_mode text, p_actor text, p_verified boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r public.bot_wallet_topups; a text; other_id uuid;
BEGIN
 SELECT * INTO r FROM public.bot_wallet_topups WHERE id=p_topup_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Request missing'; END IF;
 IF r.status='approved' THEN RETURN false; END IF;
 IF r.status='rejected' OR r.submitted_id IS NULL THEN RAISE EXCEPTION 'Request not payable'; END IF;
 IF p_mode NOT IN ('auto','manual') OR (p_mode='auto' AND NOT p_verified) THEN RAISE EXCEPTION 'Verification required'; END IF;
 IF array_length(p_aliases,1) IS NULL OR NOT (r.submitted_id=ANY(p_aliases)) THEN RAISE EXCEPTION 'Transaction identity required'; END IF;
 FOR a IN SELECT DISTINCT unnest(p_aliases) ORDER BY 1 LOOP
  IF a IS NULL OR length(a)<1 OR length(a)>128 THEN RAISE EXCEPTION 'Invalid transaction'; END IF;
  INSERT INTO public.bot_wallet_transaction_claims(alias,topup_id) VALUES(a,r.id) ON CONFLICT DO NOTHING;
  SELECT topup_id INTO other_id FROM public.bot_wallet_transaction_claims WHERE alias=a;
  IF other_id IS DISTINCT FROM r.id THEN RAISE EXCEPTION 'Transaction already used'; END IF;
 END LOOP;
 INSERT INTO public.bot_wallets(telegram_chat_id,balance_paise) VALUES(r.telegram_chat_id,r.amount_paise) ON CONFLICT(telegram_chat_id) DO UPDATE SET balance_paise=public.bot_wallets.balance_paise+EXCLUDED.balance_paise,updated_at=now();
 UPDATE public.bot_wallet_topups SET status='approved',approval_mode=p_mode,reviewed_by=p_actor,provider_verified_at=CASE WHEN p_verified THEN now() ELSE NULL END,credited_at=now() WHERE id=r.id;
 RETURN true;
END $function$;

CREATE OR REPLACE FUNCTION public.deactivate_expired_access_keys()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE changed_count integer := 0; BEGIN UPDATE public.access_keys SET active=false, updated_at=now() WHERE active=true AND expires_at IS NOT NULL AND expires_at<=now(); GET DIAGNOSTICS changed_count=ROW_COUNT; RETURN changed_count; END; $function$;

CREATE OR REPLACE FUNCTION public.fulfill_binance_subscription(p_order_id uuid, p_aliases text[], p_amount numeric, p_verified boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE o public.oxapay_orders; c public.binance_checkouts; a text; claimed uuid; k uuid;
BEGIN
SELECT * INTO o FROM public.oxapay_orders WHERE id=p_order_id FOR UPDATE;
SELECT * INTO c FROM public.binance_checkouts WHERE order_id=p_order_id FOR UPDATE;
IF o.id IS NULL OR c.order_id IS NULL OR o.payment_provider<>'binance' OR NOT coalesce(p_verified,false) OR p_amount IS NULL OR p_amount<=0 OR p_amount<o.amount*.99 OR c.submitted_id IS NULL OR array_length(p_aliases,1) IS NULL OR NOT(c.submitted_id=ANY(p_aliases)) OR c.status='rejected' THEN RAISE EXCEPTION 'Unverified Binance receipt'; END IF;
FOR a IN SELECT DISTINCT unnest(p_aliases) ORDER BY 1 LOOP
IF a IS NULL OR length(a)<1 OR length(a)>128 THEN RAISE EXCEPTION 'Invalid receipt identity'; END IF;
IF EXISTS(SELECT 1 FROM public.bot_wallet_transaction_claims WHERE alias=a) THEN RAISE EXCEPTION 'Receipt already used'; END IF;
INSERT INTO public.binance_subscription_claims VALUES(a,o.id) ON CONFLICT DO NOTHING;
SELECT order_id INTO claimed FROM public.binance_subscription_claims WHERE alias=a;
IF claimed IS DISTINCT FROM o.id THEN RAISE EXCEPTION 'Receipt already used'; END IF;
END LOOP;
k:=public.fulfill_verified_oxapay_order(o.id,o.track_id,o.amount,o.currency,o.id::text,'paid');
UPDATE public.binance_checkouts SET status='paid' WHERE order_id=o.id;
RETURN k;
END $function$;

CREATE OR REPLACE FUNCTION public.fulfill_oxapay_order(p_order_id uuid, p_track_id text, p_amount numeric, p_currency text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ BEGIN RAISE EXCEPTION 'Deprecated: verified provider evidence required'; END; $function$;

CREATE OR REPLACE FUNCTION public.fulfill_verified_oxapay_order(p_order_id uuid, p_track_id text, p_amount numeric, p_currency text, p_provider_order_id text, p_provider_status text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE o public.oxapay_orders; k uuid; value text;
BEGIN
 SELECT * INTO o FROM public.oxapay_orders WHERE id=p_order_id FOR UPDATE;
 IF NOT FOUND OR p_track_id IS NULL OR p_track_id='' OR p_amount IS NULL OR p_amount<=0 OR p_provider_order_id IS DISTINCT FROM p_order_id::text OR lower(p_provider_status) IS DISTINCT FROM 'paid' OR o.track_id IS DISTINCT FROM p_track_id OR o.amount IS DISTINCT FROM p_amount OR o.currency IS DISTINCT FROM p_currency THEN RAISE EXCEPTION 'Unverified payment'; END IF;
 IF o.currency IS DISTINCT FROM 'USD' OR o.product NOT IN ('instagram','tiktok') OR NOT (CASE o.plan_id WHEN 'day' THEN o.amount=1 AND o.duration_days IS NOT DISTINCT FROM 1 WHEN 'week' THEN o.amount=5 AND o.duration_days IS NOT DISTINCT FROM 7 WHEN 'month' THEN o.amount=10 AND o.duration_days IS NOT DISTINCT FROM 30 WHEN 'lifetime' THEN o.amount=25 AND o.duration_days IS NULL ELSE false END) THEN RAISE EXCEPTION 'Invalid plan'; END IF;
 IF o.status NOT IN ('pending','paid') THEN RAISE EXCEPTION 'Invalid order state'; END IF;
 IF o.product='tiktok' THEN UPDATE public.oxapay_orders SET status='paid',payment_verified_at=coalesce(payment_verified_at,now()) WHERE id=o.id; RETURN NULL; END IF;
 IF o.access_key_id IS NOT NULL THEN UPDATE public.oxapay_orders SET status='paid',payment_verified_at=coalesce(payment_verified_at,now()) WHERE id=o.id; RETURN o.access_key_id; END IF;
 value := upper(substr(replace(gen_random_uuid()::text,'-',''),1,4)||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,4)||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,4));
 INSERT INTO public.access_keys(key,label,active,expires_at,max_devices,telegram_chat_id) VALUES(value,'Public bot '||o.plan_id,true,CASE WHEN o.duration_days IS NULL THEN NULL ELSE now()+make_interval(days=>o.duration_days) END,1,o.telegram_chat_id) RETURNING id INTO k;
 UPDATE public.oxapay_orders SET access_key_id=k,status='paid',payment_verified_at=now() WHERE id=o.id;
 RETURN k;
END; $function$;

CREATE OR REPLACE FUNCTION public.logout_access_key_device(p_key text, p_device_fp text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r public.access_keys%ROWTYPE;
BEGIN
  SELECT * INTO r FROM public.access_keys WHERE key=upper(trim(p_key)) FOR UPDATE;
  IF NOT FOUND OR NOT r.active OR coalesce(p_device_fp,'')='' OR NOT p_device_fp=ANY(coalesce(r.device_fingerprints,ARRAY[]::text[])) THEN
    RETURN jsonb_build_object('ok',false,'code','device_not_bound','error','Device is not signed in with this key.');
  END IF;
  UPDATE public.access_keys SET device_fingerprints=array_remove(coalesce(r.device_fingerprints,ARRAY[]::text[]),p_device_fp),
    device_last_seen=coalesce(r.device_last_seen,'{}'::jsonb) - p_device_fp, last_seen_at=NULL, updated_at=now() WHERE id=r.id;
  RETURN jsonb_build_object('ok',true);
END;
$function$;

CREATE OR REPLACE FUNCTION public.protect_oxapay_order_terms()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
 IF ROW(NEW.id,NEW.telegram_chat_id,NEW.telegram_update_id,NEW.product,NEW.plan_id,NEW.amount,NEW.currency,NEW.duration_days) IS DISTINCT FROM ROW(OLD.id,OLD.telegram_chat_id,OLD.telegram_update_id,OLD.product,OLD.plan_id,OLD.amount,OLD.currency,OLD.duration_days) OR (OLD.track_id IS NOT NULL AND NEW.track_id IS DISTINCT FROM OLD.track_id) OR (OLD.payment_verified_at IS NOT NULL AND NEW.payment_verified_at IS DISTINCT FROM OLD.payment_verified_at) THEN RAISE EXCEPTION 'Immutable purchase terms'; END IF;
 IF NEW.status='paid' AND NEW.payment_verified_at IS NULL AND OLD.status IS DISTINCT FROM 'paid' THEN RAISE EXCEPTION 'Payment verification required'; END IF;
 RETURN NEW;
END; $function$;

CREATE OR REPLACE FUNCTION public.public_bot_totals()
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT jsonb_build_object('users',(SELECT count(*) FROM public.public_bot_users),'sales',count(*),'revenue',coalesce(sum(amount),0),'instagram',count(*) FILTER(WHERE product='instagram'),'tiktok',count(*) FILTER(WHERE product='tiktok')) FROM public.oxapay_orders WHERE status='paid';
$function$;

CREATE OR REPLACE FUNCTION public.record_public_bot_event(p_kind text, p_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE added integer; o public.oxapay_orders; payload jsonb;
BEGIN
 IF p_kind='user' THEN
  IF p_id !~ '^[0-9]{1,20}$' THEN RAISE EXCEPTION 'Invalid chat'; END IF;
  INSERT INTO public.public_bot_users(telegram_chat_id) VALUES(p_id) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS added=ROW_COUNT;
  IF added=0 THEN RETURN; END IF;
  payload=jsonb_build_object('chat_id',p_id);
 ELSIF p_kind='sale' THEN
  SELECT * INTO o FROM public.oxapay_orders WHERE id=p_id::uuid AND status='paid';
  IF NOT FOUND THEN RETURN; END IF;
  payload=jsonb_build_object('chat_id',o.telegram_chat_id,'product',o.product,'plan',o.plan_id,'amount',o.amount,'order_id',o.id);
 ELSE RAISE EXCEPTION 'Invalid event'; END IF;
 INSERT INTO public.public_bot_notifications(event_id,kind,payload) VALUES(p_kind||':'||p_id,p_kind,payload) ON CONFLICT DO NOTHING;
END; $function$;

CREATE OR REPLACE FUNCTION public.save_tiktok_order_key(p_order_id uuid, p_key_code text, p_expires_at timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE o public.oxapay_orders;
BEGIN
 SELECT * INTO o FROM public.oxapay_orders WHERE id=p_order_id FOR UPDATE;
 IF NOT FOUND OR o.product<>'tiktok' OR o.status<>'paid' OR o.payment_verified_at IS NULL OR p_key_code IS NULL OR p_key_code !~ '^TT-[A-F0-9]{20}$' OR (o.plan_id='lifetime' AND p_expires_at IS NOT NULL) OR (o.plan_id<>'lifetime' AND p_expires_at IS NULL) THEN RAISE EXCEPTION 'Verified payment required'; END IF;
 IF o.external_key_code IS NOT NULL THEN
  IF o.external_key_code IS DISTINCT FROM p_key_code OR o.external_key_expires_at IS DISTINCT FROM p_expires_at THEN RAISE EXCEPTION 'Key conflict'; END IF;
  RETURN;
 END IF;
 UPDATE public.oxapay_orders SET external_key_code=p_key_code,external_key_expires_at=p_expires_at WHERE id=o.id;
END; $function$;

CREATE OR REPLACE FUNCTION public.validate_and_bind_access_key(p_key text, p_device_fp text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r public.access_keys%ROWTYPE; fps text[]; seen jsonb; f text; stale text; stale_at timestamptz; at timestamptz;
BEGIN
  IF coalesce(length(trim(p_device_fp)), 0) = 0 OR length(p_device_fp) > 128 THEN
    RETURN jsonb_build_object('valid', false, 'code', 'device_required', 'error', 'Device verification required.');
  END IF;
  SELECT * INTO r FROM public.access_keys WHERE key = upper(trim(p_key)) FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('valid', false, 'code', 'invalid_key', 'error', 'Invalid access key.'); END IF;
  IF r.expires_at IS NOT NULL AND r.expires_at <= now() THEN
    RETURN jsonb_build_object('valid', false, 'code', 'expired', 'error', 'This key has expired.');
  END IF;
  IF NOT r.active THEN RETURN jsonb_build_object('valid', false, 'code', 'deactivated', 'error', 'This key has been revoked.'); END IF;
  fps := coalesce(r.device_fingerprints, ARRAY[]::text[]);
  seen := coalesce(r.device_last_seen, '{}'::jsonb);
  IF p_device_fp = ANY(fps) THEN
    at := nullif(seen->>p_device_fp, '')::timestamptz;
    IF at IS NULL OR at < now() - interval '10 minutes' OR r.last_seen_at IS NULL OR r.last_seen_at < now() - interval '10 minutes' THEN
      UPDATE public.access_keys SET last_seen_at = now(), device_last_seen = seen || jsonb_build_object(p_device_fp, now()) WHERE id = r.id;
    END IF;
  ELSIF cardinality(fps) < greatest(coalesce(r.max_devices, 1), 1) THEN
    UPDATE public.access_keys SET device_fingerprints = array_append(fps, p_device_fp), last_seen_at = now(),
      device_last_seen = seen || jsonb_build_object(p_device_fp, now()), updated_at = now() WHERE id = r.id;
  ELSE
    -- All purchased slots are taken. A phone unused for 30+ minutes (for example
    -- an uninstalled/reset app) hands its slot to this phone; the slot count never grows.
    FOREACH f IN ARRAY fps LOOP
      at := coalesce(nullif(seen->>f, '')::timestamptz, r.last_seen_at, r.updated_at);
      IF stale_at IS NULL OR at < stale_at THEN stale := f; stale_at := at; END IF;
    END LOOP;
    IF stale IS NULL OR stale_at > now() - interval '30 minutes' THEN
      RETURN jsonb_build_object('valid', false, 'code', 'device_limit', 'error', 'This key is in use on another phone. Log out there, or try again after 30 minutes without using it.');
    END IF;
    UPDATE public.access_keys SET device_fingerprints = array_append(array_remove(fps, stale), p_device_fp), last_seen_at = now(),
      device_last_seen = (seen - stale) || jsonb_build_object(p_device_fp, now()), updated_at = now() WHERE id = r.id;
  END IF;
  RETURN jsonb_build_object('valid', true, 'label', r.label, 'expires_at', r.expires_at, 'max_devices', r.max_devices);
END;
$function$;

DROP TRIGGER IF EXISTS "protect_oxapay_order_terms" ON public."oxapay_orders"; CREATE TRIGGER protect_oxapay_order_terms BEFORE UPDATE ON public.oxapay_orders FOR EACH ROW EXECUTE FUNCTION protect_oxapay_order_terms();

ALTER TABLE public."access_keys" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."admin_notifications" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."api_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."ig_scrape_cache" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."payment_user_links" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."reels_data" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."search_cache" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."webhook_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."oxapay_orders" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."public_bot_users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."public_bot_notifications" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."bot_wallet_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."bot_wallets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."bot_wallet_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."bot_wallet_topups" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."bot_wallet_transaction_claims" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."bot_wallet_notifications" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."binance_checkouts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."binance_subscription_claims" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Backend service access" ON public."access_keys"; CREATE POLICY "Backend service access" ON public."access_keys" AS PERMISSIVE FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Backend service access" ON public."admin_notifications"; CREATE POLICY "Backend service access" ON public."admin_notifications" AS PERMISSIVE FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Backend service access" ON public."api_settings"; CREATE POLICY "Backend service access" ON public."api_settings" AS PERMISSIVE FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Backend service access" ON public."ig_scrape_cache"; CREATE POLICY "Backend service access" ON public."ig_scrape_cache" AS PERMISSIVE FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_only" ON public."oxapay_orders"; CREATE POLICY "service_only" ON public."oxapay_orders" AS PERMISSIVE FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Backend service access" ON public."payment_user_links"; CREATE POLICY "Backend service access" ON public."payment_user_links" AS PERMISSIVE FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Backend service access" ON public."reels_data"; CREATE POLICY "Backend service access" ON public."reels_data" AS PERMISSIVE FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Backend service access" ON public."search_cache"; CREATE POLICY "Backend service access" ON public."search_cache" AS PERMISSIVE FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Backend service access" ON public."webhook_logs"; CREATE POLICY "Backend service access" ON public."webhook_logs" AS PERMISSIVE FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Privileges: only the server (service_role) may touch bot/payment data unless listed below.
REVOKE ALL ON public."access_keys" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public."admin_notifications" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public."api_settings" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public."ig_scrape_cache" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public."payment_user_links" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public."reels_data" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public."search_cache" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public."webhook_logs" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public."oxapay_orders" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public."public_bot_users" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public."public_bot_notifications" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public."bot_wallet_settings" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public."bot_wallets" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public."bot_wallet_sessions" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public."bot_wallet_topups" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public."bot_wallet_transaction_claims" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public."bot_wallet_notifications" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public."binance_checkouts" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public."binance_subscription_claims" FROM PUBLIC, anon, authenticated;
GRANT ALL ON public."access_keys" TO service_role;
GRANT ALL ON public."admin_notifications" TO service_role;
GRANT ALL ON public."api_settings" TO service_role;
GRANT ALL ON public."ig_scrape_cache" TO service_role;
GRANT ALL ON public."payment_user_links" TO service_role;
GRANT ALL ON public."reels_data" TO service_role;
GRANT ALL ON public."search_cache" TO service_role;
GRANT ALL ON public."webhook_logs" TO service_role;
GRANT ALL ON public."oxapay_orders" TO service_role;
GRANT ALL ON public."public_bot_users" TO service_role;
GRANT ALL ON public."public_bot_notifications" TO service_role;
GRANT ALL ON public."bot_wallet_settings" TO service_role;
GRANT ALL ON public."bot_wallets" TO service_role;
GRANT ALL ON public."bot_wallet_sessions" TO service_role;
GRANT ALL ON public."bot_wallet_topups" TO service_role;
GRANT ALL ON public."bot_wallet_transaction_claims" TO service_role;
GRANT ALL ON public."bot_wallet_notifications" TO service_role;
GRANT ALL ON public."binance_checkouts" TO service_role;
GRANT ALL ON public."binance_subscription_claims" TO service_role;
REVOKE ALL ON FUNCTION claim_public_bot_notifications() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION claim_public_bot_notifications() TO service_role;
REVOKE ALL ON FUNCTION credit_bot_wallet(uuid,text[],text,text,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION credit_bot_wallet(uuid,text[],text,text,boolean) TO service_role;
REVOKE ALL ON FUNCTION deactivate_expired_access_keys() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION deactivate_expired_access_keys() TO service_role;
REVOKE ALL ON FUNCTION fulfill_binance_subscription(uuid,text[],numeric,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION fulfill_binance_subscription(uuid,text[],numeric,boolean) TO service_role;
REVOKE ALL ON FUNCTION fulfill_oxapay_order(uuid,text,numeric,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION fulfill_verified_oxapay_order(uuid,text,numeric,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION fulfill_verified_oxapay_order(uuid,text,numeric,text,text,text) TO service_role;
REVOKE ALL ON FUNCTION logout_access_key_device(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION logout_access_key_device(text,text) TO service_role;
REVOKE ALL ON FUNCTION protect_oxapay_order_terms() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public_bot_totals() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public_bot_totals() TO service_role;
REVOKE ALL ON FUNCTION record_public_bot_event(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION record_public_bot_event(text,text) TO service_role;
REVOKE ALL ON FUNCTION save_tiktok_order_key(uuid,text,timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION save_tiktok_order_key(uuid,text,timestamp with time zone) TO service_role;
REVOKE ALL ON FUNCTION validate_and_bind_access_key(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION validate_and_bind_access_key(text,text) TO service_role;

NOTIFY pgrst, 'reload schema';
