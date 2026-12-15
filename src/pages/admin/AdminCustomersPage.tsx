import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import type { OrderShipping } from '../../lib/orders';

interface OrderRow { user_id: string; total_amount: number; created_at: string; shipping_address: OrderShipping | null }

// Helper interface for customer aggregation
interface CustomerAggregate {
  user_id: string;
  name: string | null;   // From the customer's latest order
  email: string | null;
  total_orders: number;
  ltv: number;
  last_order_date: string;
}

export function AdminCustomersPage() {
  const [customers, setCustomers] = useState<CustomerAggregate[]>([]);
  const [loading, setLoading] = useState(true);
  const [vipThreshold, setVipThreshold] = useState(3000); // default 3000 MXN

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      
      // 1. Fetch VIP threshold from site_content
      const contentData = (await supabase
        .from('site_content')
        .select('content_data')
        .eq('id', 'vip_threshold')
        .maybeSingle()).data as { content_data?: { value?: string } } | null;
        
      if (contentData?.content_data?.value) {
        setVipThreshold(Number(contentData.content_data.value));
      }

      // 2. Fetch every paid order (newest first) to aggregate LTV.
      // Paginated: the API returns at most 1000 rows per request.
      const orders: OrderRow[] = [];
      const PAGE = 1000;
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await supabase
          .from('orders')
          .select('user_id, total_amount, created_at, shipping_address')
          .in('status', ['Procesando', 'Enviado', 'Entregado'])
          .order('created_at', { ascending: false })
          .range(from, from + PAGE - 1);
        if (error) {
          alert('Error cargando clientes: ' + error.message);
          break;
        }
        orders.push(...((data ?? []) as unknown as OrderRow[]));
        if (!data || data.length < PAGE) break;
      }

      const agg: Record<string, CustomerAggregate> = {};
      for (const o of orders) {
        // Orders come newest first: the first one seen gives the current name/email
        if (!agg[o.user_id]) {
          agg[o.user_id] = {
            user_id: o.user_id,
            name: o.shipping_address?.name ?? null,
            email: o.shipping_address?.email ?? null,
            total_orders: 0,
            ltv: 0,
            last_order_date: o.created_at,
          };
        }
        const c = agg[o.user_id];
        c.name ??= o.shipping_address?.name ?? null;
        c.email ??= o.shipping_address?.email ?? null;
        c.total_orders++;
        c.ltv += Number(o.total_amount);
      }
      setCustomers(Object.values(agg).sort((a, b) => b.ltv - a.ltv));
      
      setLoading(false);
    };

    void fetchData();
  }, []);

  const formatPrice = (price: number) => 
    new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(price);

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="font-headline-lg text-2xl font-bold text-text-primary">Clientes y LTV</h1>
          <p className="text-sm text-text-secondary mt-1">Umbral VIP actual: {formatPrice(vipThreshold)} MXN</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-divider overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 text-text-secondary font-medium border-b border-divider uppercase tracking-wider text-xs">
              <tr>
                <th className="px-6 py-4">Cliente</th>
                <th className="px-6 py-4">Total Pedidos</th>
                <th className="px-6 py-4">Último Pedido</th>
                <th className="px-6 py-4">LTV (Total Gastado)</th>
                <th className="px-6 py-4">Segmento</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {loading ? (
                <tr><td colSpan={5} className="px-6 py-8 text-center text-text-meta">Cargando clientes...</td></tr>
              ) : customers.length === 0 ? (
                <tr><td colSpan={5} className="px-6 py-8 text-center text-text-meta">No hay clientes con pedidos válidos.</td></tr>
              ) : (
                customers.map((c) => (
                  <tr key={c.user_id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4 max-w-[260px]" title={`ID: ${c.user_id}`}>
                      <div className="font-medium text-text-primary truncate">{c.name || 'Sin nombre'}</div>
                      <div className="text-xs text-text-meta truncate">
                        {c.email ? <a href={`mailto:${c.email}`} className="hover:text-belia-red">{c.email}</a> : `${c.user_id.split('-')[0]}…`}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-text-primary font-medium">
                      {c.total_orders}
                    </td>
                    <td className="px-6 py-4 text-text-secondary">
                      {new Date(c.last_order_date).toLocaleDateString('es-MX')}
                    </td>
                    <td className="px-6 py-4 font-bold text-text-primary">
                      {formatPrice(c.ltv)}
                    </td>
                    <td className="px-6 py-4">
                      {c.ltv >= vipThreshold ? (
                        <span className="bg-amber-100 text-amber-800 text-xs font-bold px-2 py-1 rounded-full uppercase tracking-wider flex items-center gap-1 w-max">
                          <span className="material-symbols-outlined text-[14px]">stars</span>
                          VIP
                        </span>
                      ) : (
                        <span className="text-text-meta text-xs uppercase tracking-wider">Regular</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
