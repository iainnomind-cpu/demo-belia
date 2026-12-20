-- ============================================================
-- BELIA PLATFORM — Security check (READ ONLY: changes nothing)
-- Run in Supabase → SQL Editor and share the result table.
-- One single query, because the SQL Editor only shows the last result.
-- ============================================================

WITH checks AS (
  -- Every table in public must have RLS on
  SELECT '1 RLS' AS area, c.relname::text AS item,
         CASE WHEN c.relrowsecurity THEN 'OK: RLS activo' ELSE '⚠ FALTA RLS' END AS detail
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r'

  UNION ALL
  -- Who can do what (tables and storage)
  SELECT '2 Policy', schemaname || '.' || tablename || ' · ' || policyname,
         cmd || ' | roles=' || array_to_string(roles, ',')
             || ' | USING=' || coalesce(qual, '-') || ' | CHECK=' || coalesce(with_check, '-')
  FROM pg_policies
  WHERE schemaname IN ('public', 'storage')

  UNION ALL
  -- Hidden columns must NOT appear here
  SELECT '3 Columnas ocultas', grantee || ' puede leer ' || column_name, '⚠ NO debería'
  FROM information_schema.column_privileges
  WHERE table_schema = 'public' AND table_name = 'products'
    AND grantee IN ('anon', 'authenticated') AND privilege_type = 'SELECT'
    AND column_name IN ('price_proveedor', 'sheet_stock')

  UNION ALL
  -- Database functions: who can call them
  SELECT '4 Función', p.proname::text,
         CASE WHEN p.prosecdef THEN 'SECURITY DEFINER' ELSE 'invoker' END
           || ' | anon=' || has_function_privilege('anon', p.oid, 'EXECUTE')
           || ' | authenticated=' || has_function_privilege('authenticated', p.oid, 'EXECUTE')
           || ' | search_path=' || coalesce(array_to_string(p.proconfig, ','), '(sin fijar)')
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'

  UNION ALL
  -- Storage buckets (images)
  SELECT '5 Bucket', id::text,
         'public=' || public
           || ' | límite=' || coalesce(file_size_limit::text, 'sin límite')
           || ' | tipos=' || coalesce(array_to_string(allowed_mime_types, ','), 'cualquiera')
  FROM storage.buckets

  UNION ALL
  -- Accounts by role
  SELECT '6 Roles', coalesce(raw_app_meta_data ->> 'role', '(sin rol = cliente)'), count(*)::text || ' usuarios'
  FROM auth.users GROUP BY 2

  UNION ALL
  SELECT '6 Roles', 'role en user_metadata (debe ser 0)', count(*)::text
  FROM auth.users WHERE raw_user_meta_data ? 'role'

  UNION ALL
  -- Review this list: every account here can open the admin panel
  SELECT '7 Admins', email::text, 'último acceso: ' || coalesce(last_sign_in_at::text, 'nunca')
  FROM auth.users WHERE raw_app_meta_data ->> 'role' = 'admin'

  UNION ALL
  SELECT '8 Migración', '0011 devolver stock al cancelar',
         CASE WHEN EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'orders_restock_on_cancel') THEN 'aplicada' ELSE '⚠ FALTA' END

  UNION ALL
  SELECT '8 Migración', '0012 stock mixto (sheet_stock)',
         CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns
                           WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'sheet_stock')
              THEN 'aplicada' ELSE '⚠ FALTA' END

  UNION ALL
  SELECT '9 Pedidos', status, count(*)::text || ' pedidos'
  FROM public.orders GROUP BY status
)
SELECT * FROM checks ORDER BY area, item;
