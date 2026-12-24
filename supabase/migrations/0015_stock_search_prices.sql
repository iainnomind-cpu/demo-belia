-- ============================================================
-- BELIA PLATFORM — Oversold orders, product search and price limits
-- Migration: 0015_stock_search_prices.sql
-- Run once in Supabase → SQL Editor, BEFORE publishing the new confirm-order
-- and the new version of the store. Safe to run more than once.
-- ============================================================

-- ─── 1. Orders paid without enough stock ─────────────────────
-- WHY: two customers can pay for the last unit at the same time. The stock
-- stopped at 0 and nobody knew that one of the orders could not be shipped.
-- missing_quantity = units of the line that were not in stock when it was sold.
ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS missing_quantity INTEGER NOT NULL DEFAULT 0;

-- Takes the stock of one order line and returns how many units were missing.
-- The row lock makes simultaneous orders wait for each other.
CREATE OR REPLACE FUNCTION public.take_stock(p_order_id UUID, p_product_id UUID, p_quantity INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_stock   INTEGER;
  v_missing INTEGER;
BEGIN
  SELECT stock INTO v_stock FROM public.products WHERE id = p_product_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN p_quantity;
  END IF;

  v_missing := GREATEST(p_quantity - GREATEST(v_stock, 0), 0);

  UPDATE public.products
  SET stock = GREATEST(v_stock, 0) - (p_quantity - v_missing)
  WHERE id = p_product_id;

  IF v_missing > 0 THEN
    UPDATE public.order_items
    SET missing_quantity = v_missing
    WHERE order_id = p_order_id AND product_id = p_product_id;
  END IF;

  RETURN v_missing;
END;
$$;

REVOKE ALL ON FUNCTION public.take_stock(UUID, UUID, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.take_stock(UUID, UUID, INTEGER) TO service_role;

-- Cancelling returns only the units that really left the stock (see 0011)
CREATE OR REPLACE FUNCTION public.restock_cancelled_order()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.products p
  SET stock = p.stock + i.quantity
  FROM (
    SELECT product_id, SUM(quantity - missing_quantity) AS quantity
    FROM public.order_items
    WHERE order_id = NEW.id
    GROUP BY product_id
  ) i
  WHERE p.id = i.product_id;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.restock_cancelled_order() FROM PUBLIC, anon, authenticated;

-- ─── 2. Search without accents, word by word ─────────────────
-- Name + brand + SKU in lower case, without accents or apostrophes. Filled in by
-- the database. Must match normalizeSearch() in src/lib/search.ts.
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS search_text TEXT GENERATED ALWAYS AS (
    lower(regexp_replace(
      normalize(name || ' ' || COALESCE(brand, '') || ' ' || sku, NFD),
      '[\u0300-\u036f''’]', '', 'g'
    ))
  ) STORED;

GRANT SELECT (search_text) ON public.products TO anon, authenticated;

-- ─── 3. No product can cost $0 or less ───────────────────────
-- NOT VALID: applies to every change from now on without failing on old rows.
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_valid_amounts;
ALTER TABLE public.products ADD CONSTRAINT products_valid_amounts CHECK (
  price_publico > 0
  AND (price_promo IS NULL OR price_promo >= 0)
  AND (price_proveedor IS NULL OR price_proveedor >= 0)
  AND stock >= 0
) NOT VALID;

-- Makes the API see the new columns and function right away
NOTIFY pgrst, 'reload schema';
