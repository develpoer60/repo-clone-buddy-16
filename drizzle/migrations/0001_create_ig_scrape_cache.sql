CREATE TABLE public.ig_scrape_cache (
  cache_key TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT ALL ON public.ig_scrape_cache TO service_role;
ALTER TABLE public.ig_scrape_cache ENABLE ROW LEVEL SECURITY;