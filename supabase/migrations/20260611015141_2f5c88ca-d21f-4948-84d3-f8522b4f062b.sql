GRANT EXECUTE ON FUNCTION public.current_company_id() TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.is_company_admin(uuid) TO authenticated, anon, service_role;