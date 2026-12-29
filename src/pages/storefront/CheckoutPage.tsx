import { useState, useEffect } from 'react';
import { Navigate, useNavigate, Link, useSearchParams } from 'react-router-dom';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, PaymentElement, useStripe, useElements } from '@stripe/react-stripe-js';
import { useAuth } from '../../hooks/useAuth';
import { useCartStore } from '../../store/cartStore';
import { supabase } from '../../lib/supabase';
import { cartItemPrice, formatPrice } from '../../lib/pricing';
import { joinStreet, type AddressForm } from '../../lib/address';
import { ProductImage } from '../../components/catalog/ProductImage';
import { usePageTitle } from '../../hooks/usePageTitle';
import { Alert, EmptyState, PageLoading, Spinner } from '../../components/ui/Feedback';
import { Field } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';

// Inicializar Stripe con la llave pública
const STRIPE_PUBLIC_KEY = import.meta.env.VITE_STRIPE_PUBLIC_KEY as string | undefined;
const stripePromise = STRIPE_PUBLIC_KEY ? loadStripe(STRIPE_PUBLIC_KEY) : null;

/** As saved with the order: 'street' carries number, neighborhood and reference too (see joinStreet) */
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
  addressForm,
  totalAmount,
  shippingCost
}: {
  clientSecret: string,
  addressForm: AddressForm,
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

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements || items.length === 0 || !user) return;

    const { name, phone, street, number, neighborhood, city, state, zip } = addressForm;
    if ([name, street, number, neighborhood, city, state].some(v => !v.trim()) || !/^\d{5}$/.test(zip.trim())) {
      setError('Completa tus datos de envío, incluidos número y colonia, antes de pagar. El código postal debe tener 5 dígitos.');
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

    const shippingAddress: ShippingAddress = { name, phone, street: joinStreet(addressForm), city, state, zip, country: 'MX' };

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
                line1: `${street.trim()} ${number.trim()}`,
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

  // Two cells of the page's grid: the payment goes under the address and the summary beside both
  return (
    <>
      <section className="card p-5 sm:p-7 lg:col-start-1">
        <h2 className="text-title-sm font-bold text-belia-charcoal mb-5">Método de Pago</h2>
        <form id="checkout-form" onSubmit={handlePayment}>
          <PaymentElement />
        </form>
      </section>

      <section className="card p-5 sm:p-7 lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:sticky lg:top-[9.375rem]">
        <h2 className="text-title-sm font-bold text-belia-charcoal mb-5">Resumen de Orden</h2>

        <ul className="space-y-4 max-h-[40vh] overflow-y-auto pr-1">
          {items.map(item => (
            <li key={item.product_id} className="flex gap-4 items-center">
              <span className="w-16 h-16 flex-shrink-0 bg-belia-cream rounded-lg p-1.5">
                <ProductImage src={item.image_url} alt="" width={384} className="w-full h-full object-contain mix-blend-multiply" />
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-belia-charcoal leading-snug line-clamp-2">{item.name}</p>
                <div className="flex justify-between gap-3 mt-1 text-sm">
                  <span className="text-text-meta">Cant: {item.quantity}</span>
                  <span className="font-bold tabular-nums text-belia-charcoal">{formatPrice(cartItemPrice(item) * item.quantity)}</span>
                </div>
              </div>
            </li>
          ))}
        </ul>

        <div className="border-t border-divider mt-5 pt-4 space-y-2 tabular-nums">
          <div className="flex justify-between text-sm text-text-secondary">
            <span>Subtotal</span>
            <span>{formatPrice(subtotal)}</span>
          </div>
          <div className="flex justify-between text-sm text-text-secondary">
            <span>Envío</span>
            <span>{shippingCost === 0 ? <span className="text-success-green font-semibold">Gratis</span> : formatPrice(shippingCost)}</span>
          </div>
          <div className="flex justify-between items-baseline pt-2 font-bold text-belia-charcoal">
            <span className="text-lg">Total</span>
            <span className="text-title">{formatPrice(totalAmount)}</span>
          </div>
        </div>

        <label className="flex items-start gap-3 text-sm leading-relaxed text-text-secondary mt-5 cursor-pointer">
          <input
            type="checkbox"
            checked={acceptedTerms}
            onChange={e => setAcceptedTerms(e.target.checked)}
            className="check mt-0.5"
          />
          <span>
            Acepto los <Link to="/terminos-y-condiciones" target="_blank" className="link">términos y condiciones</Link>,
            la <Link to="/envios-y-devoluciones" target="_blank" className="link">política de envíos y devoluciones</Link> y
            el <Link to="/aviso-de-privacidad" target="_blank" className="link">aviso de privacidad</Link>.
          </span>
        </label>

        {/* Next to the button: on a phone, an error at the top of the page would not be seen */}
        {error && <Alert className="mt-5">{error}</Alert>}

        <button form="checkout-form" type="submit" disabled={!stripe || isProcessing} className="btn-primary btn-lg w-full mt-5">
          {isProcessing ? (
            <><Spinner />Procesando...</>
          ) : (
            <><Icon name="lock" />Pagar {formatPrice(totalAmount)}</>
          )}
        </button>
        <p className="text-xs text-text-meta mt-3 flex items-center justify-center gap-1.5">
          <Icon name="shield" className="text-[1rem]" />
          Pago seguro procesado por Stripe
        </p>
      </section>
    </>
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

  const [addressForm, setAddressForm] = useState<AddressForm>({
    name: '',
    phone: '',
    street: '',
    number: '',
    neighborhood: '',
    city: '',
    state: '',
    zip: '',
    reference: ''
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

  if (loading) return <PageLoading />;

  if (!user) {
    return <Navigate to="/login" replace state={{ from: '/checkout' }} />;
  }

  if (returnedPaymentIntent) {
    if (!finalizeError) return <PageLoading label="Confirmando tu pedido..." />;
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 py-12">
        <Alert className="max-w-lg">
          <p className="font-medium break-words">{finalizeError}</p>
          <Link to="/checkout" className="link inline-block mt-3">Volver al checkout</Link>
        </Alert>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <EmptyState icon="shopping_bag" title="Tu carrito está vacío">
        <Link to="/" className="btn-primary">Continuar comprando</Link>
      </EmptyState>
    );
  }

  const address = (key: keyof AddressForm) => ({
    value: addressForm[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setAddressForm({ ...addressForm, [key]: e.target.value }),
  });

  return (
    <div className="bg-belia-cream">
      <div className="container-belia py-8 md:py-12 min-h-[60vh]">
        <h1 className="text-title-lg font-bold text-belia-charcoal mb-6 md:mb-8">Checkout</h1>

        {fetchError && (
          <Alert title="No se pudo inicializar el pago">
            <p>{fetchError}</p>
            <Link to="/" className="link inline-block mt-2">
              Volver al carrito para modificar productos
            </Link>
          </Alert>
        )}

        {!clientSecret && !fetchError && <PageLoading label="Preparando pago seguro..." className="min-h-[40vh]" />}

        {clientSecret && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_25rem] lg:grid-rows-[auto_1fr] lg:gap-x-8 items-start">
            <section className="card p-5 sm:p-7 lg:col-start-1">
              <h2 className="text-title-sm font-bold text-belia-charcoal mb-5">Dirección de Envío</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <Field label="Nombre de quien recibe" type="text" required autoComplete="name" {...address('name')} />
                <Field label="Teléfono" type="tel" required autoComplete="tel" placeholder="10 dígitos" {...address('phone')} />
                <Field label="Calle" type="text" required autoComplete="address-line1" maxLength={120} {...address('street')} />
                <Field label="Número" type="text" required autoComplete="off" maxLength={40} placeholder="Ej. 123 o 123 Int. 4" {...address('number')} />
                <Field label="Colonia" type="text" required autoComplete="address-level3" maxLength={120} wrapperClassName="sm:col-span-2" {...address('neighborhood')} />
                <Field label="Ciudad" type="text" required autoComplete="address-level2" {...address('city')} />
                <Field label="Estado" type="text" required autoComplete="address-level1" {...address('state')} />
                <Field label="Código Postal" type="text" required autoComplete="postal-code" inputMode="numeric" {...address('zip')} />
                <Field label="País" type="text" disabled value="México" />
                <Field label="Referencia (opcional)" type="text" autoComplete="off" maxLength={200} placeholder="Entre qué calles está, color de la fachada…" wrapperClassName="sm:col-span-2" {...address('reference')} />
              </div>
            </section>

            {/* key: Stripe cannot change the payment of a form that is already mounted */}
            <Elements key={clientSecret} options={{ clientSecret, appearance: { theme: 'stripe', variables: { colorPrimary: '#F6423C', colorText: '#1A1A1A', colorDanger: '#BA1A1A', borderRadius: '10px' } } }} stripe={stripePromise}>
              <CheckoutForm
                clientSecret={clientSecret}
                addressForm={addressForm}
                totalAmount={totalAmount}
                shippingCost={shippingCost}
              />
            </Elements>
          </div>
        )}
      </div>
    </div>
  );
}
