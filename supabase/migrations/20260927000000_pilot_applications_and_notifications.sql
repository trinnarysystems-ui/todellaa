-- =========================================
-- PILOT APPLICATIONS & EARLY ACCESS SURVEYS
-- =========================================

CREATE TABLE IF NOT EXISTS public.pilot_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  org_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Owner',
  phone TEXT NOT NULL,
  email TEXT,
  org_type TEXT NOT NULL DEFAULT 'School',
  customer_count TEXT,
  payment_methods TEXT[],
  staff_count TEXT,
  recording_method TEXT,
  biggest_difficulty TEXT,
  desired_features TEXT[],
  status TEXT DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.pilot_applications ENABLE ROW LEVEL SECURITY;

-- Allow ANYONE (anon or authenticated) to insert pilot applications
DROP POLICY IF EXISTS "Allow public to insert pilot applications" ON public.pilot_applications;
CREATE POLICY "Allow public to insert pilot applications"
  ON public.pilot_applications
  FOR INSERT
  WITH CHECK (true);

-- Allow admins/authenticated users to select pilot applications
DROP POLICY IF EXISTS "Allow authenticated to select pilot applications" ON public.pilot_applications;
CREATE POLICY "Allow authenticated to select pilot applications"
  ON public.pilot_applications
  FOR SELECT
  TO authenticated
  USING (true);

-- SECURITY DEFINER RPC to get pilot applications for Super Admin Screen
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
  biggest_difficulty TEXT,
  desired_features TEXT[],
  status TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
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
    pa.biggest_difficulty,
    pa.desired_features,
    pa.status,
    pa.created_at
  FROM public.pilot_applications pa
  ORDER BY pa.created_at DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_admin_pilot_applications() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_pilot_applications() TO anon;
GRANT EXECUTE ON FUNCTION public.get_admin_pilot_applications() TO service_role;
