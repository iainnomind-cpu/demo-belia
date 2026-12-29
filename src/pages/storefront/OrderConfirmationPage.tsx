import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../hooks/useAuth';
import { formatPrice } from '../../lib/pricing';
import { ProductImage } from '../../components/catalog/ProductImage';
import { usePageTitle } from '../../hooks/usePageTitle';
import { fetchOrderItems, formatAddress, orderNumber, trackingText, STATUS_STYLES, type OrderItemDetail, type OrderShipping } from '../../lib/orders';
import { EmptyState, PageLoading } from '../../components/ui/Feedback';
import { Icon } from '../../components/ui/Icon';
import type { Order } from '../../types/database';

/**
 * OrderConfirmationPage — Shown after a successful payment (/pedido/:id).
 * Customers can only read their own orders (RLS), so the link is private.
 */
export function OrderConfirmationPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading: authLoading } = useAuth();
  const [order, setOrder] = useState<Order | null>(null);
  const [items, setItems] = useState<OrderItemDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  usePageTitle('Tu pedido');

  useEffect(() => {
    if (!id || !user) return;
    const load = async () => {
      const { data } = await supabase.from('orders').select('*').eq('id', id).maybeSingle();
      if (!data) {
        setNotFound(true);
      } else {
        setOrder(data);
        setItems(await fetchOrderItems(id).catch(() => []));
      }
      setLoading(false);
    };
    void load();
  }, [id, user]);

  if (authLoading) return null;
  if (!user) return <Navigate to="/login" replace state={{ from: `/pedido/${id}` }} />;

  if (loading) return <PageLoading />;

  if (notFound || !order) {
    return (
      <EmptyState icon="receipt_long" title="Pedido no encontrado" text="Este pedido no existe o pertenece a otra cuenta.">
        <Link to="/" className="btn-primary">Volver a la tienda</Link>
      </EmptyState>
    );
  }

  const shipping = (order.shipping_address ?? {}) as OrderShipping;
  const subtotal = items.reduce((sum, i) => sum + i.unit_price * i.quantity, 0);
  const shippingCost = Math.max(0, Math.round((order.total_amount - subtotal) * 100) / 100);
  const isPending = order.status === 'Pendiente de pago';
  const isCancelled = order.status === 'Cancelado';

  const status = STATUS_STYLES[order.status];
  const tracking = trackingText(order.tracking_info);

  return (
    <div className="bg-belia-cream">
      <div className="container-belia py-10 md:py-14">
        <div className="max-w-4xl mx-auto">
          {/* ─── Thank you ─────────────────────────────── */}
          <div className="card rounded-2xl p-6 sm:p-10 text-center">
            <span className={`mx-auto w-16 h-16 rounded-full flex items-center justify-center mb-5 ${isPending ? 'bg-orange-100 text-orange-800' : isCancelled ? 'bg-error/10 text-error' : 'bg-success-container text-success-green'}`}>
              <Icon name={isPending ? 'schedule' : isCancelled ? 'close' : 'check'} className="text-[2.125rem]" />
            </span>
            <h1 className="text-title-lg font-bold text-belia-charcoal break-words">
              {isPending
                ? 'Paga tu ficha en OXXO'
                : isCancelled ? 'Tu pedido fue cancelado'
                : `¡Gracias por tu compra${shipping.name ? `, ${shipping.name.split(' ')[0]}` : ''}!`}
            </h1>
            <p className="text-text-secondary mt-2 max-w-xl mx-auto leading-relaxed">
              {isPending
                ? 'Apartamos tus productos. Prepararemos tu pedido cuando se confirme tu pago, a más tardar el siguiente día hábil. También te enviamos la ficha por correo.'
                : isCancelled ? 'Si se realizó un cobro, te haremos el reembolso. Si tienes dudas, contáctanos con tu número de pedido.'
                : order.status === 'Procesando' ? 'Recibimos tu pago y ya estamos preparando tu pedido.' : status.label + '.'}
            </p>
            {isPending && order.payment_voucher_url && (
              <a href={order.payment_voucher_url} target="_blank" rel="noopener noreferrer" className="btn-primary btn-lg mt-6">
                Ver mi ficha de pago
              </a>
            )}
            <dl className="mt-7 border-t border-divider pt-6 flex flex-wrap justify-center gap-x-14 gap-y-4">
              <div>
                <dt className="text-sm text-text-meta">Número de pedido</dt>
                <dd className="text-title-sm font-bold text-belia-charcoal">#{orderNumber(order.id)}</dd>
              </div>
              <div>
                <dt className="text-sm text-text-meta">{isPending ? 'Total a pagar' : isCancelled ? 'Total del pedido' : 'Total pagado'}</dt>
                <dd className="text-title-sm font-bold tabular-nums text-belia-charcoal">{formatPrice(order.total_amount)}</dd>
              </div>
            </dl>
            <p className="text-sm text-text-meta mt-4">Guarda tu número de pedido para cualquier aclaración.</p>
          </div>

          <div className="mt-6 grid grid-cols-1 md:grid-cols-5 gap-6 items-start">
            {/* ─── Items ───────────────────────────────── */}
            <section className="card md:col-span-3 p-5 sm:p-6">
              <h2 className="text-title-sm font-bold text-belia-charcoal mb-5">Resumen del pedido</h2>
              <ul className="space-y-4">
                {items.map(item => (
                  <li key={item.id} className="flex gap-4 items-center">
                    <span className="w-16 h-16 flex-shrink-0 bg-belia-cream rounded-lg p-1.5">
                      <ProductImage src={item.product?.image_url} alt="" width={384} className="w-full h-full object-contain mix-blend-multiply" />
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-belia-charcoal line-clamp-2">{item.product?.name ?? 'Producto'}</p>
                      <p className="text-sm text-text-meta">Cant: {item.quantity} × {formatPrice(item.unit_price)}</p>
                    </div>
                    <p className="text-sm font-bold tabular-nums text-belia-charcoal">{formatPrice(item.unit_price * item.quantity)}</p>
                  </li>
                ))}
              </ul>
              <div className="border-t border-divider mt-5 pt-4 space-y-2 text-sm tabular-nums">
                <div className="flex justify-between text-text-secondary"><span>Subtotal</span><span>{formatPrice(subtotal)}</span></div>
                <div className="flex justify-between text-text-secondary">
                  <span>Envío</span>
                  <span>{shippingCost === 0 ? <span className="text-success-green font-semibold">Gratis</span> : formatPrice(shippingCost)}</span>
                </div>
                <div className="flex justify-between font-bold text-belia-charcoal text-lg pt-1"><span>Total</span><span>{formatPrice(order.total_amount)}</span></div>
              </div>
            </section>

            {/* ─── Shipping ────────────────────────────── */}
            <div className="md:col-span-2 space-y-6">
              <section className="card p-5 sm:p-6">
                <h2 className="text-title-sm font-bold text-belia-charcoal mb-3">Envío a</h2>
                {shipping.name && <p className="font-semibold text-belia-charcoal">{shipping.name}</p>}
                <p className="text-sm text-text-secondary mt-1 leading-relaxed">{formatAddress(shipping)}</p>
                {shipping.phone && <p className="text-sm text-text-secondary mt-1">Tel. {shipping.phone}</p>}
              </section>
              <section className="card p-5 sm:p-6">
                <h2 className="text-title-sm font-bold text-belia-charcoal mb-3">Estado</h2>
                <span className={`badge ${status.className}`}>
                  <Icon name={status.icon} className="text-[1rem]" />
                  {status.label}
                </span>
                {tracking && (
                  <p className="text-sm text-text-secondary mt-3">Guía de envío: <strong className="text-belia-charcoal">{tracking}</strong></p>
                )}
                <p className="text-sm text-text-meta mt-3">
                  ¿Dudas con tu pedido? Escríbenos mencionando tu número de pedido.
                </p>
              </section>
            </div>
          </div>

          <div className="text-center mt-10">
            <Link to="/" className="btn-primary">
              Seguir comprando
              <Icon name="arrow_forward" className="text-[1.125rem]" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
