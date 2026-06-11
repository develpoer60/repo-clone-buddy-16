
-- Lock down sensitive tables: only service role (edge functions) can access
DROP POLICY IF EXISTS "Allow public read on reels_data" ON public.reels_data;

CREATE POLICY "Service role only - reels_data" ON public.reels_data
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role only - access_keys" ON public.access_keys
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role only - api_settings" ON public.api_settings
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role only - search_cache" ON public.search_cache
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Revoke any incidental Data API access from anon/authenticated on sensitive tables
REVOKE ALL ON public.reels_data FROM anon, authenticated;
REVOKE ALL ON public.access_keys FROM anon, authenticated;
REVOKE ALL ON public.api_settings FROM anon, authenticated;
REVOKE ALL ON public.search_cache FROM anon, authenticated;

GRANT ALL ON public.reels_data TO service_role;
GRANT ALL ON public.access_keys TO service_role;
GRANT ALL ON public.api_settings TO service_role;
GRANT ALL ON public.search_cache TO service_role;

-- Storage: drop broad public SELECT (which enables listing). The reel-media
-- bucket is public, so individual file URLs still work via the CDN without
-- a SELECT policy on storage.objects.
DROP POLICY IF EXISTS "Public read reel-media" ON storage.objects;
