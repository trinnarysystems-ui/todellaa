-- =========================================
-- SUPER ADMIN: get_admin_user_directory RPC
-- =========================================
-- This SECURITY DEFINER function bypasses RLS so the super admin
-- can see ALL users across ALL organizations.

DROP FUNCTION IF EXISTS public.get_admin_user_directory();

CREATE OR REPLACE FUNCTION public.get_admin_user_directory()
RETURNS TABLE (
  id UUID,
  email TEXT,
  full_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ,
  organization_id UUID,
  organization_name TEXT,
  role TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    au.id,
    au.email::TEXT,
    COALESCE(p.full_name, split_part(au.email, '@', 1))::TEXT AS full_name,
    p.avatar_url::TEXT,
    au.created_at,
    p.organization_id,
    COALESCE(o.name, 'Unknown Org')::TEXT AS organization_name,
    COALESCE(ur.role::TEXT, 'member')::TEXT AS role
  FROM auth.users au
  LEFT JOIN public.profiles p ON p.id = au.id
  LEFT JOIN public.organizations o ON o.id = p.organization_id
  LEFT JOIN (
    SELECT DISTINCT ON (ur2.user_id) ur2.user_id, ur2.role
    FROM public.user_roles ur2
    ORDER BY ur2.user_id, ur2.created_at DESC
  ) ur ON ur.user_id = au.id
  ORDER BY au.created_at DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_admin_user_directory() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_user_directory() TO anon;
GRANT EXECUTE ON FUNCTION public.get_admin_user_directory() TO service_role;

-- =========================================
-- SUPER ADMIN: get_admin_all_organizations RPC
-- =========================================
-- Returns ALL organizations with member counts and admin names.

DROP FUNCTION IF EXISTS public.get_admin_all_organizations();

CREATE OR REPLACE FUNCTION public.get_admin_all_organizations()
RETURNS TABLE (
  id UUID,
  name TEXT,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  currency TEXT,
  member_count BIGINT,
  admin_name TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    o.id,
    o.name::TEXT,
    o.created_at,
    o.updated_at,
    COALESCE(o.currency, 'GHS')::TEXT AS currency,
    COUNT(p.id) AS member_count,
    COALESCE(
      (SELECT pr.full_name FROM public.profiles pr
       JOIN public.user_roles ur ON ur.user_id = pr.id AND ur.organization_id = o.id
       WHERE ur.role = 'admin'
       LIMIT 1),
      'No Admin'
    )::TEXT AS admin_name
  FROM public.organizations o
  LEFT JOIN public.profiles p ON p.organization_id = o.id
  GROUP BY o.id, o.name, o.created_at, o.updated_at, o.currency
  ORDER BY o.created_at DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_admin_all_organizations() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_all_organizations() TO anon;
GRANT EXECUTE ON FUNCTION public.get_admin_all_organizations() TO service_role;
