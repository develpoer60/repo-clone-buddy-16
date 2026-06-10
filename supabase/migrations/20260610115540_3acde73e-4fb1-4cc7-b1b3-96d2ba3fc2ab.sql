-- GIN index for array containment lookups (used by claim-key-by-phone and logout-device:
--   .contains("device_fingerprints", [deviceFp])
-- Without this, every check scans the whole table.
CREATE INDEX IF NOT EXISTS idx_access_keys_device_fingerprints_gin
  ON public.access_keys USING GIN (device_fingerprints);

-- Btree for Telegram chat id lookups (tg-get-key, /mykey path):
--   .eq("telegram_chat_id", chatId)
CREATE INDEX IF NOT EXISTS idx_access_keys_telegram_chat_id
  ON public.access_keys (telegram_chat_id)
  WHERE telegram_chat_id IS NOT NULL;

-- Partial index for active-key listings — most reads filter active=true.
CREATE INDEX IF NOT EXISTS idx_access_keys_active_expires
  ON public.access_keys (expires_at)
  WHERE active = true;