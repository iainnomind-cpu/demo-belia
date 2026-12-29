import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../hooks/useAuth';
import { usePageTitle } from '../../hooks/usePageTitle';
import { formatPrice } from '../../lib/pricing';
import { orderNumber, trackingText, STATUS_STYLES } from '../../lib/orders';
import { EmptyState, PageLoading } from '../../components/ui/Feedback';
import { Icon } from '../../components/ui/Icon';
import type { Order } from '../../types/database';

/** MyOrdersPage — The logged-in customer's order history (/mis-pedidos). */
export function MyOrdersPage() {
  usePageTitle('Mis pedidos');
  const { user, loading: authLoading } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      // Filter by user explicitly: admins can read every order through RLS
      const { data } = await supabase
        .from('orders')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      setOrders(data ?? []);
      setLoading(false);
    };
    void load();
  }, [user]);

  if (authLoading) return null;
  if (!user) return <Navigate to="/login" replace state={{ from: '/mis-pedidos' }} />;

  return (
    <div className="container-belia py-10 md:py-14 min-h-[60vh]">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-title-lg font-bold text-belia-charcoal">Mis pedidos</h1>
        <p className="text-text-secondary mt-1 mb-8 break-all">{user.email}</p>

        {loading ? (
          <PageLoading className="min-h-[30vh]" />
        ) : orders.length === 0 ? (
          <div className="card">
            <EmptyState as="h2" className="" icon="shopping_bag" title="Aún no tienes pedidos" text="Cuando compres, aquí podrás ver el estado de tus envíos.">
              <Link to="/categoria/todos" className="btn-primary">Ver productos</Link>
            </EmptyState>
          </div>
        ) : (
          <ul className="space-y-3">
            {orders.map(order => {
              const status = STATUS_STYLES[order.status];
              const tracking = trackingText(order.tracking_info);
              return (
                <li key={order.id}>
                  <Link to={`/pedido/${order.id}`} className="card flex items-center gap-4 p-5 hover:border-belia-red-700 transition-colors">
                    <div className="flex-1 min-w-0 grid sm:grid-cols-[1fr_auto_7rem] items-center gap-x-6 gap-y-3">
                      <div>
                        <p className="font-bold text-belia-charcoal">#{orderNumber(order.id)}</p>
                        <p className="text-sm text-text-meta">{new Date(order.created_at).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                        {tracking && <p className="text-sm text-text-secondary mt-1">Guía: <strong>{tracking}</strong></p>}
                      </div>
                      <span className={`badge justify-self-start ${status.className}`}>
                        <Icon name={status.icon} className="text-[1rem]" />
                        {status.label}
                      </span>
                      <p className="font-bold tabular-nums text-belia-charcoal sm:text-right">{formatPrice(order.total_amount)}</p>
                    </div>
                    <Icon name="chevron_right" className="text-[1.375rem] text-text-meta" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
