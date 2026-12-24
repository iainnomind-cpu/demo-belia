import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { CartItem, Product } from '../types/database';
import { getValidPromo } from '../lib/pricing';

export interface CartPriceUpdate {
  product_id: string;
  price_publico: number;
  price_promo: number | null;
  price_proveedor: number | null;
  stock: number;
}

interface CartState {
  items: CartItem[];
  addToCart: (product: Product, quantity?: number, supplierPrice?: number | null) => void;
  removeFromCart: (productId: string) => void;
  updateQuantity: (productId: string, delta: number) => void;
  clearCart: () => void;
  /** Replaces the saved prices/stock with fresh ones; products missing from `fresh` are removed */
  refreshPrices: (fresh: CartPriceUpdate[]) => void;
  isCartOpen: boolean;
  setIsCartOpen: (isOpen: boolean) => void;
  checkoutSuccess: boolean;
  setCheckoutSuccess: (status: boolean) => void;
}

/**
 * useCartStore — Manages the ephemeral cart UI state (sidebar open/close, optimistic updates).
 * Per FR-008, actual persistence happens in DB (cart_items table).
 * This store handles the local representation before/during sync.
 */
export const useCartStore = create<CartState>()(persist((set) => ({
  items: [],
  isCartOpen: false,
  checkoutSuccess: false,
  
  addToCart: (product, quantity = 1, supplierPrice = null) => set((state) => {
    const existingItem = state.items.find(item => item.product_id === product.id);
    if (existingItem) {
      return {
        items: state.items.map(item => 
          item.product_id === product.id 
            ? { ...item, quantity: Math.min(item.quantity + quantity, item.stock) } 
            : item
        ),
        isCartOpen: true,
        checkoutSuccess: false
      };
    }
    
    const newItem: CartItem = {
      product_id: product.id,
      name: product.name,
      brand: product.brand,
      price_publico: product.price_publico,
      price_promo: getValidPromo(product.price_publico, product.price_promo),
      price_proveedor: supplierPrice, // Only populated for proveedores via RPC
      image_url: product.image_url,
      quantity: Math.min(quantity, product.stock),
      stock: product.stock,
    };

    return { 
      items: [...state.items, newItem],
      isCartOpen: true,
      checkoutSuccess: false
    };
  }),

  removeFromCart: (productId) => set((state) => ({
    items: state.items.filter(item => item.product_id !== productId)
  })),

  updateQuantity: (productId, delta) => set((state) => ({
    items: state.items.map(item => {
      if (item.product_id === productId) {
        const newQuantity = Math.max(1, Math.min(item.quantity + delta, item.stock));
        return { ...item, quantity: newQuantity };
      }
      return item;
    })
  })),

  clearCart: () => set({ items: [] }),

  refreshPrices: (fresh) => set((state) => {
    const items = state.items.flatMap((item) => {
      const p = fresh.find((f) => f.product_id === item.product_id);
      if (!p || p.stock <= 0) return []; // No longer sold or sold out
      return [{
        ...item,
        price_publico: p.price_publico,
        price_promo: getValidPromo(p.price_publico, p.price_promo),
        price_proveedor: p.price_proveedor,
        stock: p.stock,
        quantity: Math.min(item.quantity, p.stock),
      }];
    });
    // Nothing changed: keep the same array, so nothing that depends on the cart runs again
    const same = items.length === state.items.length && items.every((item, i) => {
      const old = state.items[i];
      return item.price_publico === old.price_publico && item.price_promo === old.price_promo
        && item.price_proveedor === old.price_proveedor && item.stock === old.stock && item.quantity === old.quantity;
    });
    return same ? state : { items };
  }),
  setIsCartOpen: (isOpen) => set({ isCartOpen: isOpen }),
  setCheckoutSuccess: (status) => set({ checkoutSuccess: status })
}), {
  // Keep the cart across page reloads (only the items, not UI state)
  name: 'belia-cart',
  partialize: (state) => ({ items: state.items }),
}));
