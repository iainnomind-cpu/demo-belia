-- ============================================================
-- BELIA PLATFORM — Admin access only with email + password
-- Migration: 0014_admin_password_login.sql
-- Run once in Supabase → SQL Editor. Safe to run more than once.
--
-- WHY: Supabase joins accounts that share an email, so signing in with the
-- Facebook or Google account of an administrator also opened the admin panel.
-- Facebook and Google are for customers: from now on a session only counts as
-- admin if it was started with email + password (the "amr" claim that Supabase
-- signs into the token). Customers and suppliers are not affected.
-- ============================================================

-- ─── 1. Stop here if an administrator would be locked out ────
DO $$
DECLARE
  v_missing TEXT;
BEGIN
  SELECT string_agg(email, ', ') INTO v_missing
  FROM auth.users
  WHERE raw_app_meta_data ->> 'role' = 'admin'
    AND COALESCE(encrypted_password, '') = '';

  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'Estos administradores no tienen contraseña: %. Créala primero en la tienda, en /recuperar-contrasena, y vuelve a ejecutar esta migración.', v_missing;
  END IF;
END;
$$;

-- ─── 2. Role of the current session ──────────────────────────
-- Used by every admin policy (tables and images) and by the RPCs below
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql STABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN auth.jwt() -> 'app_metadata' ->> 'role' = 'admin'
     AND NOT EXISTS (
       SELECT 1
       FROM jsonb_array_elements(
         CASE WHEN jsonb_typeof(auth.jwt() -> 'amr') = 'array' THEN auth.jwt() -> 'amr' ELSE '[]'::jsonb END
       ) AS m
       WHERE m ->> 'method' = 'password'
     )
    THEN 'cliente'
    ELSE auth.jwt() -> 'app_metadata' ->> 'role'
  END;
$$;

-- ─── 3. This RPC read the role directly: use the function above ──
CREATE OR REPLACE FUNCTION public.admin_get_products()
RETURNS SETOF public.products
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.current_user_role() IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Access denied: admin role required';
  END IF;
  RETURN QUERY SELECT * FROM public.products;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_get_products() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_products() TO authenticated;
