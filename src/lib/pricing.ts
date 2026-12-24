/**
 * A promo price only counts when it is a real discount; a promo equal to or
 * above the public price (a common spreadsheet mistake) is ignored.
 * Must match the rule used by the create-payment-intent / confirm-order Edge Functions.
 */
export function getValidPromo(pricePublico: number, pricePromo: number | null | undefined): number | null {
  return pricePromo && pricePromo > 0 && pricePromo < pricePublico ? pricePromo : null;
}

export const formatPrice = (price: number) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(price);

/**
 * What the customer pays: the lowest of the public, promo and supplier prices.
 * Must match create-payment-intent.
 */
export function getFinalPrice(
  pricePublico: number,
  pricePromo: number | null | undefined,
  priceProveedor?: number | null,
): { price: number; isSupplierPrice: boolean } {
  const regular = getValidPromo(pricePublico, pricePromo) ?? pricePublico;
  return priceProveedor && priceProveedor > 0 && priceProveedor < regular
    ? { price: priceProveedor, isSupplierPrice: true }
    : { price: regular, isSupplierPrice: false };
}

/** Unit price of a cart line */
export const cartItemPrice = (item: { price_publico: number; price_promo: number | null; price_proveedor: number | null }) =>
  getFinalPrice(item.price_publico, item.price_promo, item.price_proveedor).price;
