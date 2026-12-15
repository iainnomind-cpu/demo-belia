-- ============================================================
-- BELIA PLATFORM — Return stock when the admin cancels an order
-- Migration: 0011_restock_on_cancel.sql
-- Run once in Supabase → SQL Editor. Safe to run more than once.
--
-- WHY: cancelling an order in Admin → Pedidos only changed its status, so the
-- units sold stayed discounted from the stock forever.
--
-- Only 'Procesando' → 'Cancelado' returns stock: the goods never left the store.
--  - 'Pendiente de pago' → 'Cancelado' (expired OXXO voucher) is already
--    handled by the confirm-order Edge Function; doing it here too would
--    return the stock twice.
--  - 'Enviado' → 'Cancelado': the package is in transit, so its units are not
--    available until it comes back (adjust the stock by hand if it does).
-- ============================================================

CREATE OR REPLACE FUNCTION public.restock_cancelled_order()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.products p
  SET stock = p.stock + i.quantity
  FROM (
    SELECT product_id, SUM(quantity) AS quantity
    FROM public.order_items
    WHERE order_id = NEW.id
    GROUP BY product_id
  ) i
  WHERE p.id = i.product_id;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.restock_cancelled_order() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS orders_restock_on_cancel ON public.orders;
CREATE TRIGGER orders_restock_on_cancel
  AFTER UPDATE OF status ON public.orders
  FOR EACH ROW
  WHEN (OLD.status = 'Procesando' AND NEW.status = 'Cancelado')
  EXECUTE FUNCTION public.restock_cancelled_order();
