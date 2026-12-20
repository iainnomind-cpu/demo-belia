-- ============================================================
-- BELIA PLATFORM — Phase 2 security hardening
-- Run once in Supabase → SQL Editor. Safe to run again.
-- ============================================================

-- ─── 1. Image storage: only administrators upload ───────────
-- Before: any logged-in account (any customer) could upload files of any type
-- and size to the public "products" bucket, and change existing ones.
-- The admin panel only uploads new files (it never updates or deletes them).
DROP POLICY IF EXISTS "Allow authenticated uploads" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated updates" ON storage.objects;
DROP POLICY IF EXISTS "admin_upload_product_images" ON storage.objects;
DROP POLICY IF EXISTS "admin_manage_product_images" ON storage.objects;
DROP POLICY IF EXISTS "admin_delete_product_images" ON storage.objects;

CREATE POLICY "admin_upload_product_images" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'products' AND public.current_user_role() = 'admin');

CREATE POLICY "admin_manage_product_images" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'products' AND public.current_user_role() = 'admin')
  WITH CHECK (bucket_id = 'products' AND public.current_user_role() = 'admin');

CREATE POLICY "admin_delete_product_images" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'products' AND public.current_user_role() = 'admin');

-- Images only, at most 10 MB each (the public URLs keep working as before)
UPDATE storage.buckets
SET file_size_limit = 10485760,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']
WHERE id = 'products';

-- ─── 2. Database functions ───────────────────────────────────
-- Fixed search_path (Supabase security advisor recommendation)
ALTER FUNCTION public.current_user_role() SET search_path = public;
ALTER FUNCTION public.set_updated_at() SET search_path = public;

-- Supplier prices: visitors without an account never need this function
-- (it already refused them inside; now they cannot call it at all)
REVOKE ALL ON FUNCTION public.get_supplier_products(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_supplier_products(UUID) TO authenticated;

-- ─── 3. Supplier requests: size limits ───────────────────────
-- The form is public: cap every field so nobody can store huge texts.
-- NOT VALID: old rows are not checked, only new and edited ones.
ALTER TABLE public.suppliers DROP CONSTRAINT IF EXISTS suppliers_field_lengths;
ALTER TABLE public.suppliers ADD CONSTRAINT suppliers_field_lengths CHECK (
  char_length(company_name) BETWEEN 1 AND 150
  AND char_length(contact_name) BETWEEN 1 AND 120
  AND char_length(email) BETWEEN 3 AND 254
  AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  AND char_length(coalesce(phone, '')) <= 30
  AND char_length(coalesce(rfc, '')) <= 20
  AND char_length(coalesce(category_interest, '')) <= 1000
  AND char_length(coalesce(admin_notes, '')) <= 2000
) NOT VALID;
