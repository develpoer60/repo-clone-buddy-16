DROP POLICY IF EXISTS "Allow public insert on reels_data" ON public.reels_data;
DROP POLICY IF EXISTS "Allow public update on reels_data" ON public.reels_data;
DROP POLICY IF EXISTS "Public upload reel-media" ON storage.objects;
DROP POLICY IF EXISTS "Public update reel-media" ON storage.objects;