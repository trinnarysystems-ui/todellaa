-- =====================================================================
-- CLIENT FEEDBACK FIXES:
-- 1. Lock down super-admin RPCs & pilot_applications SELECT RLS
-- 2. Complete First Survey columns (who_checks, process_improvement)
-- 3. Duplicate registration check RPC (email / phone)
-- 4. Default organizations.currency = 'GHS' + trial_starts_at / trial_ends_at
-- 5. Month 1.5 pilot_feedback_surveys table + RPC
-- =====================================================================

-- 1. Update organizations currency default & trial tracking columns
ALTER TABLE public.organizations
  ALTER COLUMN currency SET DEFAULT 'GHS';

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS trial_starts_at TIMESTAMPTZ DEFAULT now(),
  ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMPTZ DEFAULT (now() + INTERVAL '60 days');

-- Update any existing organizations still on NGN that haven't explicitly chosen another currency
-- (Commented/safe: only update if NULL, or keep explicit NGN if intentional? Client said Naira isn't their currency, so update NGN -> GHS for pilot)
UPDATE public.organizations
SET currency = 'GHS'
WHERE currency IS NULL OR currency = 'NGN';

-- 2. Helper function to check if current user is platform super admin
CREATE OR REPLACE FUNCTION public.is_platform_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role = 'super_admin'::public.app_role
  )
  OR COALESCE((auth.jwt() ->> 'email'), '') = 'admin2026@gmail.com';
$$;

-- 3. Lock down get_admin_user_directory()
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
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_platform_super_admin() THEN
    RAISE EXCEPTION 'Access denied: super_admin privileges required';
  END IF;

  RETURN QUERY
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
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_user_directory() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_user_directory() TO authenticated, service_role;

-- 4. Lock down get_admin_all_organizations()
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
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_platform_super_admin() THEN
    RAISE EXCEPTION 'Access denied: super_admin privileges required';
  END IF;

  RETURN QUERY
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
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_all_organizations() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_all_organizations() TO authenticated, service_role;

-- 5. Update pilot_applications columns & lock down SELECT RLS + RPC
ALTER TABLE public.pilot_applications
  ADD COLUMN IF NOT EXISTS who_checks TEXT,
  ADD COLUMN IF NOT EXISTS process_improvement TEXT;

DROP POLICY IF EXISTS "Allow authenticated to select pilot applications" ON public.pilot_applications;
CREATE POLICY "Only super admins can select pilot applications"
  ON public.pilot_applications
  FOR SELECT
  TO authenticated
  USING (public.is_platform_super_admin());

DROP FUNCTION IF EXISTS public.get_admin_pilot_applications();
CREATE OR REPLACE FUNCTION public.get_admin_pilot_applications()
RETURNS TABLE (
  id UUID,
  name TEXT,
  org_name TEXT,
  role TEXT,
  phone TEXT,
  email TEXT,
  org_type TEXT,
  customer_count TEXT,
  payment_methods TEXT[],
  staff_count TEXT,
  recording_method TEXT,
  who_checks TEXT,
  biggest_difficulty TEXT,
  desired_features TEXT[],
  process_improvement TEXT,
  status TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_platform_super_admin() THEN
    RAISE EXCEPTION 'Access denied: super_admin privileges required';
  END IF;

  RETURN QUERY
  SELECT
    pa.id,
    pa.name,
    pa.org_name,
    pa.role,
    pa.phone,
    pa.email,
    pa.org_type,
    pa.customer_count,
    pa.payment_methods,
    pa.staff_count,
    pa.recording_method,
    pa.who_checks,
    pa.biggest_difficulty,
    pa.desired_features,
    pa.process_improvement,
    pa.status,
    pa.created_at
  FROM public.pilot_applications pa
  ORDER BY pa.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_pilot_applications() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_pilot_applications() TO authenticated, service_role;

-- 6. Duplicate registration check RPC (returns boolean without leaking rows)
CREATE OR REPLACE FUNCTION public.check_pilot_duplicate(p_email TEXT DEFAULT NULL, p_phone TEXT DEFAULT NULL)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  norm_email TEXT := NULLIF(lower(trim(COALESCE(p_email, ''))), '');
  norm_phone TEXT := NULLIF(regexp_replace(COALESCE(p_phone, ''), '[^0-9+]', '', 'g'), '');
BEGIN
  IF norm_email IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.pilot_applications WHERE lower(trim(email)) = norm_email) THEN
      RETURN TRUE;
    END IF;
    IF EXISTS (SELECT 1 FROM auth.users WHERE lower(trim(email)) = norm_email) THEN
      RETURN TRUE;
    END IF;
  END IF;

  IF norm_phone IS NOT NULL AND length(norm_phone) >= 7 THEN
    IF EXISTS (
      SELECT 1 FROM public.pilot_applications
      WHERE regexp_replace(phone, '[^0-9+]', '', 'g') = norm_phone
    ) THEN
      RETURN TRUE;
    END IF;
  END IF;

  RETURN FALSE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_pilot_duplicate(TEXT, TEXT) TO anon, authenticated, service_role;

-- 7. Update handle_new_user() to set currency = 'GHS' and 2-month trial dates
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_org_id UUID;
  org_name TEXT;
  full_name TEXT;
  meta_org_id_text TEXT;
  invited_role_text TEXT;
BEGIN
  full_name := COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1));
  meta_org_id_text := NEW.raw_user_meta_data->>'organization_id';
  invited_role_text := NEW.raw_user_meta_data->>'invited_role';

  IF meta_org_id_text IS NOT NULL AND meta_org_id_text != '' THEN
    new_org_id := meta_org_id_text::UUID;

    INSERT INTO public.profiles (id, organization_id, full_name)
    VALUES (NEW.id, new_org_id, full_name);

    INSERT INTO public.user_roles (user_id, organization_id, role)
    VALUES (NEW.id, new_org_id, COALESCE(invited_role_text, 'viewer')::public.app_role);
  ELSE
    org_name := COALESCE(NEW.raw_user_meta_data->>'organization_name', 'My Organization');

    INSERT INTO public.organizations (name, currency, trial_starts_at, trial_ends_at)
    VALUES (org_name, 'GHS', now(), now() + INTERVAL '60 days')
    RETURNING id INTO new_org_id;

    INSERT INTO public.profiles (id, organization_id, full_name)
    VALUES (NEW.id, new_org_id, full_name);

    INSERT INTO public.user_roles (user_id, organization_id, role)
    VALUES (NEW.id, new_org_id, 'admin'::public.app_role);
  END IF;

  RETURN NEW;
END;
$$;

-- 8. Month 1.5 Pilot Feedback Survey Table
CREATE TABLE IF NOT EXISTS public.pilot_feedback_surveys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  usage_frequency TEXT NOT NULL,
  features_used TEXT[] DEFAULT '{}',
  what_became_easier TEXT,
  reduced_checking_time TEXT,
  helped_identify_balances TEXT,
  what_doesnt_work TEXT,
  what_would_change TEXT,
  would_continue TEXT NOT NULL,
  preferred_package TEXT,
  reasonable_price_range TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.pilot_feedback_surveys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Org members can insert feedback survey" ON public.pilot_feedback_surveys;
CREATE POLICY "Org members can insert feedback survey"
  ON public.pilot_feedback_surveys
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND organization_id IN (SELECT organization_id FROM public.profiles WHERE id = auth.uid())
  );

DROP POLICY IF EXISTS "Org members and super admins can view feedback surveys" ON public.pilot_feedback_surveys;
CREATE POLICY "Org members and super admins can view feedback surveys"
  ON public.pilot_feedback_surveys
  FOR SELECT
  TO authenticated
  USING (
    public.is_platform_super_admin()
    OR organization_id IN (SELECT organization_id FROM public.profiles WHERE id = auth.uid())
  );
