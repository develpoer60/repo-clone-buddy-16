CREATE UNIQUE INDEX idx_admin_notifications_access_key_unique
  ON public.admin_notifications(access_key)
  WHERE access_key IS NOT NULL;