import { useState, useEffect } from 'react';
import { Navigate, useNavigate, Link, useSearchParams } from 'react-router-dom';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, PaymentElement, useStripe, useElements } from '@stripe/react-stripe-js';
import { useAuth } from '../../hooks/useAuth';
import { useCartStore } from '../../store/cartStore';
import { supabase } from '../../lib/supabase';
import { cartItemPrice } from '../../lib/pricing';
import { ProductImage } from '../../components/catalog/ProductImage';
import { usePageTitle } from '../../hooks/usePageTitle';

// Inicializar Stripe con la llave pública
const STRIPE_PUBLIC_KEY = import.meta.env.VITE_STRIPE_PUBLIC_KEY as string | undefined;
const stripePromise = STRIPE_PUBLIC_KEY ? loadStripe(STRIPE_PUBLIC_KEY) : null;

type ShippingAddress = { name: string; phone: string; street: string; city: string; state: string; zip: string; country: string };
const ADDRESS_STORAGE_KEY = 'belia-checkout-address';

// The order is created server-side from the verified Stripe payment
async function confirmOrder(paymentIntentId: string, shippingAddress?: ShippingAddress): Promise<string> {
  const { data, error } = await supabase.functions.invoke('confirm-order', {
    body: { payment_intent_id: paymentIntentId, shipping_address: shippingAddress },
  });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const body = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
    throw new Error(body?.error ?? error.message);
  }
  return data.order_id as string;
}

function CheckoutForm({
  clientSecret,
  shippingAddress,
  totalAmount,
  shippingCost
}: {
  clientSecret: string,
  shippingAddress: ShippingAddress,
  totalAmount: number,
  shippingCost: number
}) {
  const stripe = useStripe();
  const elements = useElements();
  const { user } = useAuth();
  const { items, clearCart, setCheckoutSuccess } = useCartStore();
  const navigate = useNavigate();
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const formatPrice = (price: number) =>
    new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(price);

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements || items.length === 0 || !user) return;

    const { name, phone, street, city, state, zip } = shippingAddress;
    if (!name.trim() || !street.trim() || !city.trim() || !state.trim() || !/^\d{5}$/.test(zip.trim())) {
      setError('Completa tus datos de envío (el código postal debe tener 5 dígitos) antes de pagar.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 10) {
      setError('Escribe un teléfono de contacto de 10 dígitos para la entrega.');
      return;
    }
    if (!acceptedTerms) {
      setError('Debes aceptar los términos y condiciones y el aviso de privacidad para continuar.');
      return;
    }

    setIsProcessing(true);
    setError(null);

    try {
      const { error: submitError } = await elements.submit();
      if (submitError) throw submitError;

      // Needed if Stripe redirects (3D Secure, etc.) and we come back to /checkout
      try { sessionStorage.setItem(ADDRESS_STORAGE_KEY, JSON.stringify(shippingAddress)); } catch { /* private mode */ }

      const result = await stripe.confirmPayment({
        elements,
        clientSecret,
        confirmParams: {
          return_url: window.location.origin + '/checkout',
          // Saved on the payment: an OXXO voucher is paid days later and the webhook creates the order from it
          shipping: {
            name: shippingAddress.name,
            phone: shippingAddress.phone,
            address: {
              line1: shippingAddress.street,
              city: shippingAddress.city,
              state: shippingAddress.state,
              postal_code: shippingAddress.zip,
              country: 'MX'
            }
          },
          payment_method_data: {
            billing_details: {
              address: {
                line1: shippingAddress.street,
                city: shippingAddress.city,
                state: shippingAddress.state,
                postal_code: shippingAddress.zip,
                country: 'MX'
              }
            }
          }
        },
        redirect: 'if_required',
      });

      if (result.error) {
        throw result.error;
      }

      // requires_action here means the customer closed the OXXO voucher: the order waits for the cash payment
      const isVoucher = result.paymentIntent?.status === 'requires_action'
        && result.paymentIntent.next_action?.type === 'oxxo_display_details';

      if (result.paymentIntent && isVoucher) {
        const orderId = await confirmOrder(result.paymentIntent.id, shippingAddress);
        try { sessionStorage.removeItem(ADDRESS_STORAGE_KEY); } catch { /* ignore */ }
        clearCart();
        setCheckoutSuccess(true);
        navigate(`/pedido/${orderId}`, { replace: true });
      } else if (result.paymentIntent && result.paymentIntent.status === 'succeeded') {
        let orderId: string;
        try {
          orderId = await confirmOrder(result.paymentIntent.id, shippingAddress);
        } catch (orderErr) {
          // The card WAS charged: never tell the customer to pay again
          const msg = orderErr instanceof Error ? orderErr.message : String(orderErr);
          throw new Error(`Tu pago se realizó correctamente, pero hubo un problema registrando el pedido (${msg}). Contáctanos con este folio: ${result.paymentIntent.id}`, { cause: orderErr });
        }

        try { sessionStorage.removeItem(ADDRESS_STORAGE_KEY); } catch { /* ignore */ }
        clearCart();
        setCheckoutSuccess(true);
        navigate(`/pedido/${orderId}`, { replace: true });
      }
    } catch (err: any) {
      setError(err.message || 'Error al procesar el pago. Por favor intenta nuevamente.');
    } finally {
      setIsProcessing(false);
    }
  };

  // From the amounts the server calculated (and will charge), so Subtotal + Envío = Total
  const subtotal = Math.round((totalAmount - shippingCost) * 100) / 100;

  return (
    <div className="flex flex-col lg:flex-row gap-8">
      {/* Checkout Form */}
      <div className="flex-1">
        <div className="bg-white rounded-xl border border-divider p-8 shadow-sm">
          <h1 className="font-headline-lg text-3xl font-bold text-text-primary mb-8">Checkout</h1>

          {error && (
            <div className="bg-error/10 border border-error text-error p-4 rounded-lg mb-6 flex items-start gap-3">
              <span className="material-symbols-outlined">error</span>
              <p className="text-sm font-medium">{error}</p>
            </div>
          )}

          <form id="checkout-form" onSubmit={handlePayment}>
            <h3 className="font-headline-sm font-bold text-lg text-text-primary mb-4 pb-2 border-b border-divider">
              Método de Pago
            </h3>

            <div className="bg-surface-dim rounded-lg p-6 mb-8 border border-divider">
              <PaymentElement />
            </div>
          </form>
        </div>
      </div>

      {/* Order Summary Sidebar */}
      <div className="w-full lg:w-[400px]">
        <div className="bg-white rounded-xl border border-divider p-6 sticky top-24 shadow-sm">
          <h3 className="font-headline-sm font-bold text-xl text-text-primary mb-6">Resumen de Orden</h3>

          <div className="space-y-4 mb-6 max-h-[40vh] overflow-y-auto pr-2">
            {items.map(item => {
              const currentPrice = cartItemPrice(item);
              return (
                <div key={item.product_id} className="flex gap-4 items-start">
                  <ProductImage src={item.image_url} alt={item.name} width={384} className="w-16 h-16 object-contain bg-surface-dim rounded border border-divider" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-text-primary line-clamp-2">{item.name}</p>
                    <div className="flex justify-between mt-1">
                      <span className="text-sm text-text-secondary">Cant: {item.quantity}</span>
                      <span className="text-sm font-bold text-text-primary">{formatPrice(currentPrice * item.quantity)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="border-t border-divider pt-4 mb-6">
            <div className="flex justify-between mb-2">
              <span className="text-text-secondary">Subtotal</span>
              <span className="font-medium text-text-primary">{formatPrice(subtotal)}</span>
            </div>
            <div className="flex justify-between mb-2">
              <span className="text-text-secondary">Envío</span>
              <span className="font-medium text-text-primary">{shippingCost === 0 ? <span className="text-success-green">Gratis</span> : formatPrice(shippingCost)}</span>
            </div>
            <div className="flex justify-between border-t border-divider pt-4 mt-4">
              <span className="font-bold text-lg text-text-primary">Total</span>
              <span className="font-bold text-xl text-belia-red">{formatPrice(totalAmount)}</span>
            </div>
          </div>

          <label className="flex items-start gap-2 text-xs text-text-secondary mb-4 cursor-pointer">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={e => setAcceptedTerms(e.target.checked)}
              className="mt-0.5 rounded border-gray-300 text-belia-red focus:ring-belia-red"
            />
            <span>
              Acepto los <Link to="/terminos-y-condiciones" target="_blank" className="text-belia-red font-semibold hover:underline">términos y condiciones</Link>,
              la <Link to="/envios-y-devoluciones" target="_blank" className="text-belia-red font-semibold hover:underline">política de envíos y devoluciones</Link> y
              el <Link to="/aviso-de-privacidad" target="_blank" className="text-belia-red font-semibold hover:underline">aviso de privacidad</Link>.
            </span>
          </label>
          <button
            form="checkout-form"
            type="submit"
            disabled={!stripe || isProcessing}
            className="w-full bg-belia-red text-white py-4 rounded-xl font-bold hover:bg-belia-red-deep transition-colors shadow-md disabled:bg-gray-400 flex items-center justify-center gap-2"
          >
            {isProcessing ? (
              <>
                <div className="animate-spin h-5 w-5 border-t-2 border-white rounded-full"></div>
                Procesando...
              </>
            ) : (
              <>
                <span className="material-symbols-outlined text-[20px]">lock</span>
                Pagar {formatPrice(totalAmount)}
              </>
            )}
          </button>
          <p className="text-xs text-center text-text-meta mt-4 flex items-center justify-center gap-1">
            <span className="material-symbols-outlined text-[14px]">shield</span>
            Pago seguro procesado por Stripe
          </p>
        </div>
      </div>
    </div>
  );
}

export function CheckoutPage() {
  usePageTitle('Pagar');
  const { user, loading } = useAuth();
  const { items, clearCart, setCheckoutSuccess } = useCartStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnedPaymentIntent = searchParams.get('payment_intent');
  const redirectStatus = searchParams.get('redirect_status');
  const [finalizeError, setFinalizeError] = useState<string | null>(null);

  const [shippingAddress, setShippingAddress] = useState<ShippingAddress>({
    name: '',
    phone: '',
    street: '',
    city: '',
    state: '',
    zip: '',
    country: 'MX'
  });

  const [clientSecret, setClientSecret] = useState('');
  const [totalAmount, setTotalAmount] = useState(0);
  const [shippingCost, setShippingCost] = useState(0);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Coming back from a Stripe redirect (3D Secure, etc.)
  useEffect(() => {
    if (!user || !returnedPaymentIntent) return;
    // 'pending' is an OXXO voucher opened outside this page
    if (redirectStatus !== 'succeeded' && redirectStatus !== 'pending') {
      setFinalizeError('El pago no se completó. Puedes intentarlo de nuevo.');
      return;
    }
    // Without a saved address, confirm-order uses the one stored on the payment
    let saved: ShippingAddress | undefined;
    try { saved = JSON.parse(sessionStorage.getItem(ADDRESS_STORAGE_KEY) ?? 'null') ?? undefined; } catch { /* ignore */ }
    confirmOrder(returnedPaymentIntent, saved)
      .then((orderId) => {
        try { sessionStorage.removeItem(ADDRESS_STORAGE_KEY); } catch { /* ignore */ }
        clearCart();
        setCheckoutSuccess(true);
        navigate(`/pedido/${orderId}`, { replace: true });
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        setFinalizeError(`Tu pago se realizó, pero hubo un problema registrando el pedido (${msg}). Contáctanos con este folio: ${returnedPaymentIntent}`);
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, returnedPaymentIntent, redirectStatus]);

  // One payment per cart: it is only prepared again when the products, quantities or prices change
  const userId = user?.id;
  const cartKey = items
    .map(i => [i.product_id, i.quantity, i.price_publico, i.price_promo, i.price_proveedor].join(':'))
    .join('|');

  useEffect(() => {
    if (!userId || !cartKey || returnedPaymentIntent) return;
    if (!stripePromise) {
      setFetchError('El pago con tarjeta aún no está configurado (falta VITE_STRIPE_PUBLIC_KEY).');
      return;
    }

    let cancelled = false;
    const initPayment = async () => {
      setFetchError(null);
      setClientSecret(''); // The previous form would charge the previous cart
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error('No session');

        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'http://localhost:54321';

        const response = await fetch(`${supabaseUrl}/functions/v1/create-payment-intent`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`
          },
          body: JSON.stringify({
            items: items.map(i => ({ product_id: i.product_id, quantity: i.quantity, name: i.name })),
          })
        });

        const data = await response.json();
        if (cancelled) return; // The cart changed again: a newer request is on its way

        if (!response.ok) {
          if (response.status === 409 && data.error === 'INSUFFICIENT_STOCK') {
            const details = data.details.map((d: any) => `${d.name} (Disp: ${d.available})`).join(', ');
            throw new Error(`Stock insuficiente: ${details}`);
          }
          throw new Error(data.error || 'Error al conectar con el procesador de pagos.');
        }

        setClientSecret(data.clientSecret);
        setTotalAmount(data.totalAmount);
        setShippingCost(data.shippingCost);
      } catch (err: any) {
        if (!cancelled) setFetchError(err.message);
      }
    };

    // Waits a moment so several quick clicks on "+" prepare a single payment
    const timer = setTimeout(() => void initPayment(), 400);
    return () => { cancelled = true; clearTimeout(timer); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, cartKey]);

  if (loading) {
    return <div className="min-h-screen flex justify-center items-center"><div className="animate-spin h-10 w-10 border-t-4 border-belia-red rounded-full"></div></div>;
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: '/checkout' }} />;
  }

  if (returnedPaymentIntent) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 text-center">
        {finalizeError ? (
          <div className="bg-error/10 border border-error text-error p-6 rounded-xl max-w-lg">
            <p className="font-medium">{finalizeError}</p>
            <Link to="/checkout" className="inline-block mt-4 text-belia-red font-bold hover:underline">Volver al checkout</Link>
          </div>
        ) : (
          <>
            <div className="animate-spin h-10 w-10 border-t-4 border-belia-red rounded-full mb-4"></div>
            <p className="text-text-secondary font-medium">Confirmando tu pedido...</p>
          </>
        )}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center bg-surface-bright">
        <span className="material-symbols-outlined text-6xl text-text-meta opacity-50 mb-4">shopping_cart</span>
        <h2 className="text-2xl font-bold text-text-primary mb-4">Tu carrito está vacío</h2>
        <Link to="/" className="bg-belia-red text-white px-6 py-2 rounded-lg font-bold hover:bg-belia-red-deep">
          Continuar comprando
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-bright py-12">
      <div className="max-w-7xl mx-auto px-margin">

        {fetchError && (
          <div className="bg-error/10 border border-error text-error p-6 rounded-xl mb-8">
            <h3 className="font-bold text-lg mb-2 flex items-center gap-2">
              <span className="material-symbols-outlined">warning</span>
              No se pudo inicializar el pago
            </h3>
            <p>{fetchError}</p>
            <Link to="/" className="inline-block mt-4 text-belia-red font-bold hover:underline">
              Volver al carrito para modificar productos
            </Link>
          </div>
        )}

        {/* Shipping Address Form (Solo vista si ya cargó el form de stripe, o podemos pedirlo antes) */}
        {!clientSecret && !fetchError && (
           <div className="flex justify-center items-center py-20">
             <div className="animate-spin h-10 w-10 border-t-4 border-belia-red rounded-full"></div>
             <span className="ml-4 text-text-secondary font-medium">Preparando pago seguro...</span>
           </div>
        )}

        {clientSecret && (
          <>
            <div className="bg-white rounded-xl border border-divider p-8 shadow-sm mb-8 lg:w-[calc(100%-432px)]">
              <h3 className="font-headline-sm font-bold text-lg text-text-primary mb-4 pb-2 border-b border-divider">
                Dirección de Envío
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-text-secondary mb-1">Nombre de quien recibe</label>
                  <input type="text" required autoComplete="name" value={shippingAddress.name} onChange={e => setShippingAddress({...shippingAddress, name: e.target.value})} className="w-full border-gray-300 rounded-lg focus:ring-belia-red focus:border-belia-red" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-secondary mb-1">Teléfono</label>
                  <input type="tel" required autoComplete="tel" placeholder="10 dígitos" value={shippingAddress.phone} onChange={e => setShippingAddress({...shippingAddress, phone: e.target.value})} className="w-full border-gray-300 rounded-lg focus:ring-belia-red focus:border-belia-red" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-text-secondary mb-1">Calle y número</label>
                  <input type="text" required value={shippingAddress.street} onChange={e => setShippingAddress({...shippingAddress, street: e.target.value})} className="w-full border-gray-300 rounded-lg focus:ring-belia-red focus:border-belia-red" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-secondary mb-1">Ciudad</label>
                  <input type="text" required value={shippingAddress.city} onChange={e => setShippingAddress({...shippingAddress, city: e.target.value})} className="w-full border-gray-300 rounded-lg focus:ring-belia-red focus:border-belia-red" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-secondary mb-1">Estado</label>
                  <input type="text" required value={shippingAddress.state} onChange={e => setShippingAddress({...shippingAddress, state: e.target.value})} className="w-full border-gray-300 rounded-lg focus:ring-belia-red focus:border-belia-red" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-secondary mb-1">Código Postal</label>
                  <input type="text" required value={shippingAddress.zip} onChange={e => setShippingAddress({...shippingAddress, zip: e.target.value})} className="w-full border-gray-300 rounded-lg focus:ring-belia-red focus:border-belia-red" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-secondary mb-1">País</label>
                  <input type="text" disabled value="México" className="w-full bg-gray-50 border-gray-300 rounded-lg text-text-meta" />
                </div>
              </div>
            </div>

            {/* key: Stripe cannot change the payment of a form that is already mounted */}
            <Elements key={clientSecret} options={{ clientSecret, appearance: { theme: 'stripe', variables: { colorPrimary: '#E31B23' } } }} stripe={stripePromise}>
              <CheckoutForm
                clientSecret={clientSecret}
                shippingAddress={shippingAddress}
                totalAmount={totalAmount}
                shippingCost={shippingCost}
              />
            </Elements>
          </>
        )}
      </div>
    </div>
  );
}
