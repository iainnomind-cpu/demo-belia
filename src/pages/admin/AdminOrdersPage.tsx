import { Fragment, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import type { Order } from '../../types/database';
import { formatPrice } from '../../lib/pricing';
import { ProductImage } from '../../components/catalog/ProductImage';
import { fetchOrderItems, formatAddress, orderNumber, trackingText, type OrderItemDetail, type OrderShipping } from '../../lib/orders';
import { splitStreet } from '../../lib/address';

const PAGE_SIZE = 50;
const ALL_STATUSES: Order['status'][] = ['Pendiente de pago', 'Procesando', 'Enviado', 'Entregado', 'Cancelado'];
const NOTIFY_STATUSES: Order['status'][] = ['Enviado', 'Entregado', 'Cancelado'];

/** Units sold without stock (two customers paid for the last ones at the same time) */
interface Shortage {
  order_id: string;
  product_id: string;
  quantity: number;
  missing_quantity: number;
  product: { name: string; sku: string } | null;
}

// Once the order is shipped or cancelled there is nothing left to solve
const SHORTAGE_STATUSES: Order['status'][] = ['Pendiente de pago', 'Procesando'];

/** One line per field. Orders from before the separate fields show the address as the customer wrote it. */
function ShippingDetails({ shipping }: { shipping: OrderShipping }) {
  const parts = splitStreet(shipping.street);
  if (!parts) return <p className="text-text-secondary pt-1">{formatAddress(shipping) || 'Sin dirección'}</p>;
  const rows = [
    ['Calle', parts.street],
    ['Número', parts.number],
    ['Colonia', parts.neighborhood],
    ['Ciudad', shipping.city],
    ['Estado', shipping.state],
    ['C.P.', shipping.zip],
    ['Referencia', parts.reference || 'Sin referencia'],
  ];
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 mt-3 pt-3 border-t border-divider">
      {rows.map(([label, value]) => (
        <Fragment key={label}>
          <dt className="text-text-secondary">{label}</dt>
          <dd className="font-medium text-text-primary break-words">{value}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

function OrderDetail({ order, shortages, onResend }: { order: Order; shortages: Shortage[]; onResend: () => Promise<void> }) {
  const [sending, setSending] = useState(false);
  const [items, setItems] = useState<OrderItemDetail[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shipping = (order.shipping_address ?? {}) as OrderShipping;

  useEffect(() => {
    fetchOrderItems(order.id).then(setItems).catch((e: Error) => setError(e.message));
  }, [order.id]);

  const subtotal = (items ?? []).reduce((sum, i) => sum + i.unit_price * i.quantity, 0);
  const shippingCost = Math.max(0, Math.round((order.total_amount - subtotal) * 100) / 100);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 p-6 bg-surface-bright">
      {shortages.length > 0 && (
        <div className="lg:col-span-3 bg-orange-50 border border-orange-300 text-orange-900 rounded-xl p-4 text-sm">
          <p className="font-bold mb-1">No había stock suficiente para este pedido</p>
          <ul className="list-disc pl-5 space-y-0.5">
            {shortages.map(s => (
              <li key={s.product_id}>Faltan {s.missing_quantity} de {s.quantity}: {s.product?.name ?? 'Producto'} <span className="font-mono text-xs">({s.product?.sku})</span></li>
            ))}
          </ul>
          <p className="mt-2">
            {order.status === 'Procesando' ? 'El cliente ya pagó. Consigue las piezas' : 'El cliente aún no paga. Consigue las piezas antes de que pague'} o escríbele para acordar un cambio o un reembolso.
          </p>
        </div>
      )}
      {/* Products */}
      <div className="lg:col-span-2 bg-white rounded-xl border border-divider p-5">
        <h4 className="text-xs font-bold uppercase tracking-wider text-text-secondary mb-3">Productos</h4>
        {error && <p className="text-sm text-error">No se pudieron cargar los productos: {error}</p>}
        {!items && !error && <p className="text-sm text-text-meta">Cargando…</p>}
        {items && items.length === 0 && <p className="text-sm text-text-meta">Este pedido no tiene productos registrados.</p>}
        {items && items.length > 0 && (
          <>
            <table className="w-full text-sm">
              <thead className="text-xs text-text-meta">
                <tr>
                  <th className="text-left font-medium pb-2">Producto</th>
                  <th className="text-right font-medium pb-2">Cant.</th>
                  <th className="text-right font-medium pb-2">Precio</th>
                  <th className="text-right font-medium pb-2">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {items.map(item => (
                  <tr key={item.id}>
                    <td className="py-2">
                      <div className="flex items-center gap-3">
                        <ProductImage src={item.product?.image_url} alt="" width={384} className="w-10 h-10 rounded object-contain border border-divider bg-surface-dim" />
                        <div>
                          <p className="font-medium text-text-primary line-clamp-1">{item.product?.name ?? 'Producto eliminado'}</p>
                          <p className="text-xs font-mono text-text-meta">{item.product?.sku}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-2 text-right">{item.quantity}</td>
                    <td className="py-2 text-right">{formatPrice(item.unit_price)}</td>
                    <td className="py-2 text-right font-medium">{formatPrice(item.unit_price * item.quantity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="border-t border-divider mt-3 pt-3 text-sm space-y-1 max-w-xs ml-auto">
              <div className="flex justify-between text-text-secondary"><span>Subtotal</span><span>{formatPrice(subtotal)}</span></div>
              <div className="flex justify-between text-text-secondary"><span>Envío</span><span>{shippingCost === 0 ? 'Gratis' : formatPrice(shippingCost)}</span></div>
              <div className="flex justify-between font-bold text-text-primary"><span>Total cobrado</span><span>{formatPrice(order.total_amount)}</span></div>
            </div>
          </>
        )}
      </div>

      {/* Customer + shipping + payment */}
      <div className="space-y-4">
        <div className="bg-white rounded-xl border border-divider p-5 text-sm space-y-1">
          <h4 className="text-xs font-bold uppercase tracking-wider text-text-secondary mb-2">Cliente y envío</h4>
          <p className="font-semibold text-text-primary">{shipping.name || 'Sin nombre (pedido anterior al cambio)'}</p>
          {shipping.email && <p className="text-text-secondary"><a href={`mailto:${shipping.email}`} className="hover:text-belia-red">{shipping.email}</a></p>}
          {shipping.phone && <p className="text-text-secondary"><a href={`tel:${shipping.phone}`} className="hover:text-belia-red">{shipping.phone}</a></p>}
          <ShippingDetails shipping={shipping} />
          {NOTIFY_STATUSES.includes(order.status) && (
            <button
              disabled={sending}
              onClick={async () => { setSending(true); await onResend(); setSending(false); }}
              className="mt-2 flex items-center gap-1 text-xs font-semibold text-belia-red hover:underline disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]">forward_to_inbox</span>
              {sending ? 'Enviando…' : `Reenviar correo de «${order.status}»`}
            </button>
          )}
        </div>
        <div className="bg-white rounded-xl border border-divider p-5 text-sm space-y-1">
          <h4 className="text-xs font-bold uppercase tracking-wider text-text-secondary mb-2">Pago</h4>
          <p className="text-text-secondary">Tipo: <span className="font-medium text-text-primary">{order.tipo === 'mayoreo' ? 'Mayoreo (B2B)' : 'Público'}</span></p>
          <p className="text-text-secondary">Fecha: <span className="text-text-primary">{new Date(order.created_at).toLocaleString('es-MX')}</span></p>
          {trackingText(order.tracking_info) && (
            <p className="text-text-secondary">Guía: <span className="font-medium text-text-primary">{trackingText(order.tracking_info)}</span></p>
          )}
          {order.stripe_payment_intent && (
            <p className="text-text-secondary break-all">Stripe: <span className="font-mono text-xs text-text-primary">{order.stripe_payment_intent}</span></p>
          )}
          <p className="text-xs text-text-meta font-mono pt-1 break-all">ID cliente: {order.user_id}</p>
        </div>
      </div>
    </div>
  );
}

export function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [shortages, setShortages] = useState<Shortage[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<Order['status'] | ''>('');

  const fetchOrders = async () => {
    setLoading(true);
    let query = supabase
      .from('orders')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
    if (statusFilter) query = query.eq('status', statusFilter);
    const { data, count, error } = await query;

    if (error) alert('Error cargando pedidos: ' + error.message);
    if (data) {
      setOrders(data);
      setTotal(count ?? 0);
    }
    setLoading(false);

    if (!data?.length) return setShortages([]);
    const { data: missing, error: missingError } = await (supabase.from('order_items') as any)
      .select('order_id, product_id, quantity, missing_quantity, product:products(name, sku)')
      .in('order_id', (data as Order[]).map(o => o.id))
      .gt('missing_quantity', 0);
    if (missingError) console.error('Could not load the orders without stock:', missingError.message);
    else setShortages(missing as Shortage[]);
  };

  useEffect(() => {
    void fetchOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, statusFilter]);

  const [notice, setNotice] = useState<string | null>(null);

  /** Emails the customer about the order's current status */
  const notifyCustomer = async (orderId: string, sentText: string, failedText: string) => {
    setNotice('Enviando correo al cliente…');
    const { data, error: mailError } = await supabase.functions.invoke('notify-order-status', { body: { order_id: orderId } });
    if (mailError || !data?.sent) {
      const ctx = (mailError as { context?: Response } | null)?.context;
      const body = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
      const reason = data?.reason ?? body?.error ?? mailError?.message;
      // Stays on screen: the administrator has to do something about it
      setNotice(`${failedText}${reason ? ` (${reason})` : ''}. Puedes reintentarlo al abrir el pedido, con «Reenviar correo».`);
      return;
    }
    setNotice(sentText);
    setTimeout(() => setNotice(cur => (cur === sentText ? null : cur)), 5000);
  };

  const handleStatusChange = async (orderId: string, newStatus: Order['status']) => {
    const current = orders.find(o => o.id === orderId);
    if (newStatus === 'Cancelado') {
      // The database returns the stock only for orders that were not shipped (migration 0011)
      const stockNote = current?.status === 'Procesando'
        ? 'Los productos regresarán al inventario.'
        : 'El pedido ya fue enviado: los productos NO regresan al inventario (ajústalo a mano si el paquete vuelve).';
      if (!confirm(`¿Cancelar este pedido? Se avisará al cliente por correo. ${stockNote}\nRecuerda hacer el reembolso en Stripe.`)) return;
    }

    const changes: Partial<Order> = { status: newStatus };
    if (newStatus === 'Enviado') {
      const tracking = prompt('Paquetería y número de guía (opcional). Se incluirá en el correo al cliente.\nEj: Estafeta 1234567890');
      if (tracking === null) return; // Cancelled
      if (tracking.trim()) changes.tracking_info = { text: tracking.trim() };
    }

    const previous = orders;
    // Optimistic update
    setOrders(orders.map(o => o.id === orderId ? { ...o, ...changes } : o));

    // DB Update (revert if it fails)
    // Only if nobody changed it meanwhile (another administrator, an OXXO payment)
    const { data: updated, error } = await (supabase.from('orders') as any)
      .update(changes).eq('id', orderId).eq('status', current?.status).select('id');
    if (error) {
      setOrders(previous);
      alert('No se pudo actualizar el pedido: ' + error.message);
      return;
    }
    if (!updated?.length) {
      alert('El estado de este pedido cambió mientras lo veías. No se modificó nada; se va a actualizar la lista.');
      await fetchOrders();
      return;
    }

    // Email the customer about the new status
    if (NOTIFY_STATUSES.includes(newStatus)) {
      await notifyCustomer(orderId, 'Estado actualizado y correo enviado al cliente ✓', 'Estado actualizado, pero no se envió el correo');
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Pendiente de pago': return <span className="bg-orange-100 text-orange-800 text-xs font-medium px-2.5 py-0.5 rounded uppercase tracking-wider">Pendiente de pago</span>;
      case 'Procesando': return <span className="bg-yellow-100 text-yellow-800 text-xs font-medium px-2.5 py-0.5 rounded uppercase tracking-wider">Procesando</span>;
      case 'Enviado': return <span className="bg-blue-100 text-blue-800 text-xs font-medium px-2.5 py-0.5 rounded uppercase tracking-wider">Enviado</span>;
      case 'Entregado': return <span className="bg-success-container text-success-green text-xs font-medium px-2.5 py-0.5 rounded uppercase tracking-wider">Entregado</span>;
      case 'Cancelado': return <span className="bg-error/10 text-error text-xs font-medium px-2.5 py-0.5 rounded uppercase tracking-wider">Cancelado</span>;
      default: return <span>{status}</span>;
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="font-headline-lg text-2xl font-bold text-text-primary">Gestión de Pedidos</h1>
        <button onClick={fetchOrders} className="p-2 bg-surface-container rounded-lg hover:bg-gray-200 transition-colors" title="Actualizar">
          <span className="material-symbols-outlined text-text-secondary">refresh</span>
        </button>
      </div>

      {notice && (
        <div className="mb-4 text-sm bg-surface-container text-text-primary px-4 py-3 rounded-lg border border-divider">{notice}</div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 text-sm text-text-secondary">
        <select
          aria-label="Filtrar por estado"
          value={statusFilter}
          onChange={e => { setStatusFilter(e.target.value as Order['status'] | ''); setPage(0); }}
          className="text-sm border-gray-300 rounded-lg"
        >
          <option value="">Todos los estados</option>
          {ALL_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <div className="flex items-center gap-2">
          <span>{total.toLocaleString('es-MX')} pedido{total === 1 ? '' : 's'}</span>
          <button aria-label="Página anterior" onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0 || loading} className="px-3 py-1 rounded border border-divider disabled:opacity-40">‹</button>
          <span>{page + 1} / {totalPages}</span>
          <button aria-label="Página siguiente" onClick={() => setPage(p => p + 1)} disabled={page >= totalPages - 1 || loading} className="px-3 py-1 rounded border border-divider disabled:opacity-40">›</button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-divider overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 text-text-secondary font-medium border-b border-divider uppercase tracking-wider text-xs">
              <tr>
                <th className="px-4 py-4 w-8"></th>
                <th className="px-4 py-4">Pedido</th>
                <th className="px-4 py-4">Fecha</th>
                <th className="px-4 py-4">Cliente</th>
                <th className="px-4 py-4">Total</th>
                <th className="px-4 py-4">Estado</th>
                <th className="px-4 py-4 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {loading ? (
                <tr><td colSpan={7} className="px-6 py-8 text-center text-text-meta">Cargando pedidos...</td></tr>
              ) : orders.length === 0 ? (
                <tr><td colSpan={7} className="px-6 py-8 text-center text-text-meta">{statusFilter ? 'No hay pedidos con ese estado.' : 'No hay pedidos registrados.'}</td></tr>
              ) : (
                orders.map((order) => {
                  const shipping = (order.shipping_address ?? {}) as OrderShipping;
                  const isOpen = expanded === order.id;
                  const orderShortages = SHORTAGE_STATUSES.includes(order.status) ? shortages.filter(s => s.order_id === order.id) : [];
                  return (
                    <Fragment key={order.id}>
                      <tr
                        className={`cursor-pointer transition-colors ${isOpen ? 'bg-surface-container/40' : 'hover:bg-gray-50'}`}
                        onClick={() => setExpanded(isOpen ? null : order.id)}
                      >
                        <td className="px-4 py-4 text-text-meta">
                          <span className={`material-symbols-outlined text-[20px] transition-transform ${isOpen ? 'rotate-90' : ''}`}>chevron_right</span>
                        </td>
                        <td className="px-4 py-4 font-mono text-xs font-bold text-text-primary">#{orderNumber(order.id)}</td>
                        <td className="px-4 py-4 text-text-primary whitespace-nowrap">
                          {new Date(order.created_at).toLocaleDateString('es-MX')}
                        </td>
                        <td className="px-4 py-4">
                          <div className="text-text-primary font-medium">{shipping.name || '—'}</div>
                          <div className="text-xs text-text-meta">{shipping.email || `${order.user_id.split('-')[0]}…`}</div>
                        </td>
                        <td className="px-4 py-4 font-bold text-text-primary">
                          {formatPrice(order.total_amount)}
                        </td>
                        <td className="px-4 py-4">
                          {getStatusBadge(order.status)}
                          {orderShortages.length > 0 && (
                            <span className="mt-1 w-max flex items-center gap-1 bg-orange-100 text-orange-900 text-xs font-bold px-2 py-0.5 rounded">
                              <span className="material-symbols-outlined text-[14px]">warning</span>
                              Falta stock
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-4 text-right" onClick={e => e.stopPropagation()}>
                          <select
                            value={order.status}
                            onChange={(e) => handleStatusChange(order.id, e.target.value as Order['status'])}
                            className="text-xs border-gray-300 rounded-md focus:ring-belia-red focus:border-belia-red py-1 pl-2 pr-6"
                            // A pending OXXO order changes by itself when the voucher is paid or expires
                            disabled={order.status === 'Cancelado' || order.status === 'Entregado' || order.status === 'Pendiente de pago'}
                          >
                            {order.status === 'Pendiente de pago' && <option value="Pendiente de pago">Esperando pago en OXXO</option>}
                            <option value="Procesando" disabled={order.status !== 'Procesando'}>Marcar Procesando</option>
                            <option value="Enviado" disabled={order.status !== 'Procesando'}>Marcar Enviado</option>
                            <option value="Entregado" disabled={order.status !== 'Enviado'}>Marcar Entregado</option>
                            <option value="Cancelado" disabled={order.status === 'Entregado'}>Cancelar</option>
                          </select>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr>
                          <td colSpan={7} className="p-0 border-t border-divider">
                            <OrderDetail
                              order={order}
                              shortages={orderShortages}
                              onResend={() => notifyCustomer(order.id, 'Correo reenviado al cliente ✓', 'No se pudo enviar el correo')}
                            />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
