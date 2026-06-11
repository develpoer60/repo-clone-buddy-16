DROP POLICY IF EXISTS "Public insert reel-media" ON storage.objects;
DROP POLICY IF EXISTS "Public update reel-media" ON storage.objects;
DROP POLICY IF EXISTS "Public delete reel-media" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can upload to reel-media" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can update reel-media" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can delete reel-media" ON storage.objects;

CREATE POLICY "reel-media service insert"
  ON storage.objects FOR INSERT TO service_role
  WITH CHECK (bucket_id = 'reel-media');

CREATE POLICY "reel-media service update"
  ON storage.objects FOR UPDATE TO service_role
  USING (bucket_id = 'reel-media') WITH CHECK (bucket_id = 'reel-media');

CREATE POLICY "reel-media service delete"
  ON storage.objects FOR DELETE TO service_role
  USING (bucket_id = 'reel-media');