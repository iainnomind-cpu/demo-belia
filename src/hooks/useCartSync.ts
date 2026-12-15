import { useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from './useAuth';
import { useCartStore, type CartPriceUpdate } from '../store/cartStore';
import type { SupplierProduct } from '../types/database';

/**
 * Keeps the cart (saved in the browser) in line with the catalog: current prices,
 * stock and availability. Runs when the cart's products, the user's role or the
 * cart's visibility change, so the cart and checkout never show stale prices.
 *
 * Supplier prices only apply to the 'proveedor' role: create-payment-intent charges
 * everyone else (admins included) the public/promo price.
 */
export function useCartSync() {
  const { user, loading } = useAuth();
  const ids = useCartStore((s) => s.items.map((i) => i.product_id).join(','));
  const isCartOpen = useCartStore((s) => s.isCartOpen);
  const refreshPrices = useCartStore((s) => s.refreshPrices);
  const role = user?.role;

  useEffect(() => {
    if (loading || !ids) return;
    let cancelled = false;

    const sync = async () => {
      const idList = ids.split(',');
      const { data, error } = await supabase
        .from('products')
        .select('id, price_publico, price_promo, stock, is_active, image_url')
        .in('id', idList);
      if (error || !data || cancelled) return; // Keep the cart as is if the catalog can't be read

      let supplierPrices = new Map<string, number | null>();
      if (role === 'proveedor') {
        const { data: sp, error: spError } = await supabase.rpc('get_supplier_products').in('id', idList);
        if (spError || cancelled) return;
        supplierPrices = new Map(((sp ?? []) as SupplierProduct[]).map((p) => [p.id, p.price_proveedor]));
      }

      type Row = { id: string; price_publico: number; price_promo: number | null; stock: number; is_active: boolean; image_url: string | null };
      const fresh: CartPriceUpdate[] = (data as unknown as Row[])
        // Same rule as the checkout: inactive products or products without a photo are not sold
        .filter((p) => p.is_active && p.image_url)
        .map((p) => ({
          product_id: p.id,
          price_publico: Number(p.price_publico),
          price_promo: p.price_promo === null ? null : Number(p.price_promo),
          price_proveedor: supplierPrices.get(p.id) ?? null,
          stock: p.stock,
        }));
      refreshPrices(fresh);
    };

    void sync();
    return () => { cancelled = true; };
  }, [ids, role, loading, isCartOpen, refreshPrices]);
}
