-- ============================================================
-- BELIA PLATFORM — Stock: the store counts, the sheet only when it changes
-- Migration: 0012_sheet_stock.sql
-- Run once in Supabase → SQL Editor, BEFORE deploying the new sync-catalog.
--
-- WHY: every sync copied the sheet's Stock column over the store's stock, so
-- the units sold online came back after each sync (overselling).
--
-- NOW: products.sheet_stock remembers the last Stock value read from the sheet.
-- The sync only applies the sheet's value when it differs from that number
-- (someone edited the cell: restock or physical count). Otherwise the store's
-- stock, already lowered by online sales, is kept.
--
-- sheet_stock values:
--   NULL → never read from the sheet (new product with an empty cell, manual
--          product): the next non-empty cell is applied.
--   -1   → set below for the products that already exist: on the first sync the
--          sheet value is only recorded, the store's stock is NOT replaced
--          (the sales since the last sync are kept).
-- ============================================================

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS sheet_stock INTEGER;

UPDATE public.products
SET sheet_stock = -1
WHERE source = 'sheet' AND sheet_stock IS NULL;

-- Internal column: not readable through the public API (0004/0009 grant a
-- column list to anon/authenticated, so it stays hidden without extra steps).
