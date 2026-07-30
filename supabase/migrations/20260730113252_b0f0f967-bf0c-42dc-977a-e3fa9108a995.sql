REVOKE EXECUTE ON FUNCTION public.deactivate_expired_access_keys() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deactivate_expired_access_keys() TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='storage' AND tablename='objects' AND policyname='Public read access for reel-media'
  ) THEN
    CREATE POLICY "Public read access for reel-media"
      ON storage.objects FOR SELECT
      USING (bucket_id = 'reel-media');
  END IF;
END $$;