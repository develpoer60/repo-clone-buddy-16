DROP POLICY IF EXISTS "Service role can manage payment user links" ON public.payment_user_links;

CREATE POLICY "Backend service can manage payment user links"
ON public.payment_user_links
FOR ALL
TO service_role
USING (auth.role() = 'service_role')
WITH CHECK (auth.role() = 'service_role');