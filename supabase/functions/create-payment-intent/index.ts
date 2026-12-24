// supabase/functions/create-payment-intent/index.ts
// Belia — Stripe Payment Intent Creation & Stock Validation
// Validates current cart stock, creates a Stripe Payment Intent,
// and optionally calls envía.com API for shipping costs.

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.110.2';
import Stripe from 'https://esm.sh/stripe@14.10.0?target=deno';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const STRIPE_SECRET_KEY = Deno.env.get('STRIPE_SECRET_KEY');

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

// Used when Admin → Contenido → "Envío" is empty (same defaults as src/hooks/useSiteContent.ts)
const SHIPPING_COST_CENTS = 15000;        // $150.00 MXN
const FREE_SHIPPING_FROM_CENTS = 150000;  // $1,500.00 MXN
const METADATA_CHUNK = 450;               // Stripe metadata values are limited to 500 chars
// OXXO vouchers reserve stock until they are paid or expire: keep that window short
// and limit how many unpaid vouchers one account can hold (same limit in confirm-order).
const OXXO_EXPIRES_AFTER_DAYS = 1;
const MAX_PENDING_VOUCHERS = 2;
const PENDING_PAYMENT = 'Pendiente de pago';

/** A message written for the customer: safe to show as is. Any other error gets a generic message. */
class PublicError extends Error {}

// Pesos saved by the admin → cents. Blank or invalid values use the default.
const toCents = (value: unknown, fallback: number) => {
  const pesos = value === '' || value == null ? NaN : Number(value);
  return Number.isFinite(pesos) && pesos >= 0 ? Math.round(pesos * 100) : fallback;
};

// Same rule as src/lib/pricing.ts: a promo only counts if it is a real discount
const validPromo = (publico: number, promo: number | null) =>
  promo && promo > 0 && promo < publico ? promo : null;

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return json({ error: 'Unauthorized' }, 401);
  }

  if (!STRIPE_SECRET_KEY) {
    console.error('Missing STRIPE_SECRET_KEY secret');
    return json({ error: 'Los pagos no están disponibles en este momento. Intenta más tarde.' }, 500);
  }

  const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  try {
    // 1. Validate user
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(
      authHeader.replace('Bearer ', '')
    );

    if (authError || !user) {
      return json({ error: 'Tu sesión expiró. Vuelve a iniciar sesión.' }, 401);
    }

    const body = await req.json().catch(() => null) as { items?: Array<{ product_id: string; quantity: number; name?: string }> } | null;
    const rawItems = Array.isArray(body?.items) ? body!.items! : [];

    if (!rawItems.length) {
      throw new PublicError('El carrito está vacío');
    }

    // Quantities come from the browser: reject anything that is not a positive integer
    // (a negative quantity would otherwise lower the total).
    for (const item of rawItems) {
      if (typeof item?.product_id !== 'string' || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 999) {
        throw new PublicError('Cantidad inválida en el carrito');
      }
    }

    // The same product on two lines is one product: add the quantities up,
    // otherwise each line would pass the stock check on its own.
    const merged = new Map<string, { product_id: string; quantity: number; name?: string }>();
    for (const item of rawItems) {
      const line = merged.get(item.product_id);
      if (line) line.quantity += item.quantity;
      else merged.set(item.product_id, { product_id: item.product_id, quantity: item.quantity, name: item.name });
    }
    const items = [...merged.values()];
    if (items.some((i) => i.quantity > 999)) {
      throw new PublicError('Cantidad inválida en el carrito');
    }

    // Unpaid OXXO vouchers reserve stock: one account cannot hold too many at once
    const { count: pendingVouchers, error: pendingError } = await supabaseAdmin
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('status', PENDING_PAYMENT);
    if (pendingError) throw pendingError;
    if ((pendingVouchers ?? 0) >= MAX_PENDING_VOUCHERS) {
      throw new PublicError(`Tienes ${pendingVouchers} fichas OXXO sin pagar. Págalas o espera a que venzan para hacer un pedido nuevo.`);
    }

    // 2. Fetch fresh prices/stock from DB to prevent tampering.
    // The service role can read price_proveedor directly (the get_supplier_products
    // RPC checks the caller's JWT, which is empty when called with the service role).
    const productIds = items.map((item) => item.product_id);
    const { data: dbProducts, error: dbError } = await supabaseAdmin
      .from('products')
      .select('id, name, price_publico, price_promo, price_proveedor, stock, is_active, image_url')
      .in('id', productIds);

    if (dbError || !dbProducts) {
      throw dbError ?? new Error('Product query returned no data');
    }

    const isProveedor = user.app_metadata?.role === 'proveedor';

    // 3. Calculate total securely and check stock
    let totalCents = 0;
    const outOfStockItems = [];
    const unitCents = new Map<string, number>(); // Price charged per unit, saved with the payment

    for (const item of items) {
      const dbProduct = dbProducts.find((p) => p.id === item.product_id);

      // Same rule as the storefront: inactive products or products without a photo are not sold
      if (!dbProduct || !dbProduct.is_active || !dbProduct.image_url) {
        throw new PublicError(`Un producto del carrito ya no está disponible${(dbProduct?.name ?? item.name) ? `: ${dbProduct?.name ?? item.name}` : ''}`);
      }

      // Concurrency/Race Condition Check
      if (dbProduct.stock < item.quantity) {
        outOfStockItems.push({
          product_id: item.product_id,
          name: dbProduct.name,
          requested: item.quantity,
          available: dbProduct.stock,
        });
        continue;
      }

      let effectivePrice = validPromo(dbProduct.price_publico, dbProduct.price_promo) ?? dbProduct.price_publico;
      // Suppliers pay their price, unless the promo is cheaper (same rule as getFinalPrice in the store)
      if (isProveedor && dbProduct.price_proveedor > 0 && dbProduct.price_proveedor < effectivePrice) {
        effectivePrice = dbProduct.price_proveedor;
      }

      unitCents.set(item.product_id, Math.round(effectivePrice * 100));
      totalCents += Math.round(effectivePrice * 100) * item.quantity;
    }

    // 4. Abort if any item is out of stock (Stock Race Condition Protection)
    if (outOfStockItems.length > 0) {
      return json({ error: 'INSUFFICIENT_STOCK', details: outOfStockItems }, 409);
    }

    // 5. Shipping (Mocking envía.com integration for MVP)
    const { data: shippingRow } = await supabaseAdmin
      .from('site_content')
      .select('content_data')
      .eq('id', 'shipping_settings')
      .maybeSingle();
    const shipping = (shippingRow?.content_data ?? {}) as { cost?: unknown; free_from?: unknown };
    const freeFromCents = toCents(shipping.free_from, FREE_SHIPPING_FROM_CENTS);
    const shippingCostCents = totalCents >= freeFromCents ? 0 : toCents(shipping.cost, SHIPPING_COST_CENTS);
    totalCents += shippingCostCents;

    // 6. The validated cart travels inside the Payment Intent so confirm-order
    // creates the order from what was actually charged, not from the browser.
    // [product_id, quantity, unit price in cents]: the unit price is the one charged
    // now, even if the catalog price changes before an OXXO voucher is paid.
    const cart = JSON.stringify(items.map((i) => [i.product_id, i.quantity, unitCents.get(i.product_id)]));
    const cartMetadata: Record<string, string> = {};
    for (let i = 0; i * METADATA_CHUNK < cart.length; i++) {
      cartMetadata[`cart_${i}`] = cart.slice(i * METADATA_CHUNK, (i + 1) * METADATA_CHUNK);
    }
    if (Object.keys(cartMetadata).length > 45) {
      throw new PublicError('El carrito tiene demasiados productos distintos para un solo pedido');
    }

    const stripe = new Stripe(STRIPE_SECRET_KEY, {
      apiVersion: '2023-10-16',
      httpClient: Stripe.createFetchHttpClient(),
    });

    const paymentIntent = await stripe.paymentIntents.create({
      amount: totalCents,
      currency: 'mxn',
      automatic_payment_methods: { enabled: true },
      payment_method_options: { oxxo: { expires_after_days: OXXO_EXPIRES_AFTER_DAYS } },
      metadata: {
        user_id: user.id,
        is_b2b: isProveedor ? 'true' : 'false',
        shipping_cents: String(shippingCostCents),
        ...cartMetadata,
      },
    });

    return json({
      clientSecret: paymentIntent.client_secret,
      totalAmount: totalCents / 100,
      shippingCost: shippingCostCents / 100,
    });

  } catch (err) {
    if (err instanceof PublicError) {
      return json({ error: err.message }, 400);
    }
    // Database or Stripe details stay in the function logs, never reach the browser
    console.error('Payment intent error:', err);
    return json({ error: 'No se pudo preparar el pago. Intenta de nuevo en unos minutos.' }, 500);
  }
});
