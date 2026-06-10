REVOKE ALL ON FUNCTION public.deactivate_expired_access_keys() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.deactivate_expired_access_keys() FROM anon;
REVOKE ALL ON FUNCTION public.deactivate_expired_access_keys() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.deactivate_expired_access_keys() TO service_role;