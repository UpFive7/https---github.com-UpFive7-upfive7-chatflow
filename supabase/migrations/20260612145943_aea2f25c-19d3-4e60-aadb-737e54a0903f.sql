
REVOKE SELECT (evolution_token, evolution_instance_id, worker_token) ON public.channels FROM authenticated;
REVOKE UPDATE (evolution_token, evolution_instance_id, worker_token) ON public.channels FROM authenticated;

DROP POLICY IF EXISTS "admins manage roles" ON public.user_roles;

CREATE POLICY "admins insert roles same company"
  ON public.user_roles FOR INSERT TO authenticated
  WITH CHECK (
    is_company_admin(company_id)
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = user_roles.user_id AND p.company_id = user_roles.company_id
    )
  );

CREATE POLICY "admins update roles same company"
  ON public.user_roles FOR UPDATE TO authenticated
  USING (is_company_admin(company_id))
  WITH CHECK (
    is_company_admin(company_id)
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = user_roles.user_id AND p.company_id = user_roles.company_id
    )
  );

CREATE POLICY "admins delete roles same company"
  ON public.user_roles FOR DELETE TO authenticated
  USING (is_company_admin(company_id));

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.current_company_id() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_company_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_company_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_company_admin(uuid) TO authenticated;
