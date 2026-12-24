-- ============================================================
-- BELIA PLATFORM — Brand filter and supplier requests
-- Migration: 0016_brands_supplier_requests.sql
-- Run once in Supabase → SQL Editor, BEFORE publishing the new version of the
-- store. Safe to run more than once.
-- ============================================================

-- ─── 1. Every brand of a category, search or offer ───────────
-- WHY: the filter only listed the brands of the first 24 products loaded.
-- No SECURITY DEFINER: it only sees what the visitor can already read.
CREATE OR REPLACE FUNCTION public.catalog_brands(
  p_category_ids UUID[] DEFAULT NULL,
  p_words        TEXT[] DEFAULT NULL,
  p_promo        BOOLEAN DEFAULT FALSE
)
RETURNS TABLE (brand TEXT)
LANGUAGE sql STABLE
SET search_path = public
AS $$
  SELECT DISTINCT p.brand
  FROM public.products p
  WHERE p.is_active
    AND p.image_url IS NOT NULL
    AND COALESCE(p.brand, '') <> ''
    AND (p_category_ids IS NULL OR p.category_id = ANY (p_category_ids) OR p.extra_category_ids && p_category_ids)
    AND (NOT COALESCE(p_promo, FALSE) OR (p.price_promo > 0 AND p.price_promo < p.price_publico))
    AND NOT EXISTS (
      SELECT 1 FROM unnest(COALESCE(p_words, '{}'::TEXT[])) AS w
      WHERE strpos(p.search_text, w) = 0
    )
  ORDER BY 1;
$$;

GRANT EXECUTE ON FUNCTION public.catalog_brands(UUID[], TEXT[], BOOLEAN) TO anon, authenticated;

-- ─── 2. A rejected professional can apply again ──────────────
-- WHY: the email is unique, so a second request was silently lost while the form
-- said it had been sent. A rejected request goes back to 'pendiente' with the new
-- data. Pending and approved ones are left alone, and the answer is always the
-- same, so the form does not reveal who has already applied.
CREATE OR REPLACE FUNCTION public.request_supplier_account(
  p_company_name      TEXT,
  p_contact_name      TEXT,
  p_email             TEXT,
  p_phone             TEXT DEFAULT NULL,
  p_rfc               TEXT DEFAULT NULL,
  p_category_interest TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE sql SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO public.suppliers AS s (company_name, contact_name, email, phone, rfc, category_interest, status)
  VALUES (btrim(p_company_name), btrim(p_contact_name), lower(btrim(p_email)), btrim(p_phone), upper(btrim(p_rfc)), btrim(p_category_interest), 'pendiente')
  ON CONFLICT (email) DO UPDATE
  SET company_name      = EXCLUDED.company_name,
      contact_name      = EXCLUDED.contact_name,
      phone             = EXCLUDED.phone,
      rfc               = EXCLUDED.rfc,
      category_interest = EXCLUDED.category_interest,
      status            = 'pendiente',
      created_at        = NOW()
  WHERE s.status = 'rechazado';
$$;

REVOKE ALL ON FUNCTION public.request_supplier_account(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_supplier_account(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;

-- Makes the API see the new functions right away
NOTIFY pgrst, 'reload schema';
