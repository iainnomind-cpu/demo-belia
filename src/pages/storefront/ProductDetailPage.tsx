import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../hooks/useAuth';
import { useCartStore } from '../../store/cartStore';
import type { Product, SupplierProduct } from '../../types/database';
import { formatPrice, getFinalPrice } from '../../lib/pricing';
import { usePageTitle } from '../../hooks/usePageTitle';
import { ProductImage } from '../../components/catalog/ProductImage';
import { useBusinessInfo, whatsappUrl } from '../../hooks/useSiteContent';
import { Breadcrumb } from '../../components/ui/Breadcrumb';
import { WhatsAppIcon } from '../../components/ui/BrandIcons';
import { EmptyState } from '../../components/ui/Feedback';
import { Icon } from '../../components/ui/Icon';
import { QuantityStepper } from '../../components/ui/QuantityStepper';

const layoutClass = 'container-belia pt-5 pb-12 md:pb-20';
const columnsClass = 'mt-4 md:mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[1.1fr_1fr] gap-8 lg:gap-16 items-start';

function ProductDetailSkeleton() {
  return (
    <div role="status" aria-label="Cargando producto" className={`${layoutClass} animate-pulse`}>
      <div className="h-7 w-56 rounded bg-surface-container-low" />
      <div className={columnsClass}>
        <div className="aspect-square bg-belia-cream rounded-2xl" />
        <div className="md:pt-4">
          <div className="h-4 w-20 rounded bg-surface-container-low" />
          <div className="h-8 w-4/5 rounded bg-surface-container mt-4" />
          <div className="h-8 w-1/3 rounded bg-surface-container mt-6" />
          <div className="h-[52px] rounded-lg bg-surface-container-low mt-10" />
          <div className="h-4 rounded bg-surface-container-low mt-10" />
          <div className="h-4 w-5/6 rounded bg-surface-container-low mt-3" />
        </div>
      </div>
    </div>
  );
}

/**
 * ProductDetailPage (PDP) — photo with zoom, price, availability, quantity and description.
 * - Sticky add-to-cart on mobile
 * - Price: promo strikethrough, supplier override, discount badge
 * - NEVER shows price_proveedor except via explicit supplierPrice prop
 */
export function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { addToCart } = useCartStore();
  const navigate = useNavigate();
  const business = useBusinessInfo();

  const [product, setProduct] = useState<Product | null>(null);
  const [supplierPrice, setSupplierPrice] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [imgZoomed, setImgZoomed] = useState(false);
  usePageTitle(product?.name);

  useEffect(() => {
    async function fetchProduct() {
      if (!id) return;
      setLoading(true);
      setError(null);
      setSupplierPrice(null); // Never keep the previous product's price

      const { data, error: fetchErr } = await supabase
        .from('products')
        .select('id, sku, name, description, category_id, brand, price_publico, price_promo, stock, image_url, featured_label, is_active, source, created_at, updated_at')
        .eq('id', id)
        .eq('is_active', true)
        .filter('image_url', 'not.is', null)
        .single();

      if (fetchErr || !data) {
        setError('Producto no encontrado');
        setLoading(false);
        return;
      }
      setProduct(data);

      // Supplier price via secure RPC
      if (user?.role === 'proveedor' || user?.role === 'admin') {
        const { data: spData } = await supabase.rpc('get_supplier_products').eq('id', id);
        const sp = (spData as SupplierProduct[] | null)?.[0];
        if (sp?.price_proveedor) setSupplierPrice(sp.price_proveedor);
      }

      setLoading(false);
    }
    void fetchProduct();
  }, [id, user]);

  if (loading) return <ProductDetailSkeleton />;

  if (error || !product) {
    return (
      <EmptyState icon="search_off" title="Producto no encontrado" text="Este producto ya no está disponible o el link es incorrecto.">
        <button onClick={() => navigate(-1)} className="btn-primary">
          <Icon name="arrow_back" className="text-[18px]" />
          Regresar
        </button>
      </EmptyState>
    );
  }

  // Pricing
  const isOutOfStock = product.stock <= 0;
  const { price: displayPrice, isSupplierPrice } = getFinalPrice(product.price_publico, product.price_promo, supplierPrice);
  const originalPrice = !isSupplierPrice && displayPrice < product.price_publico ? product.price_publico : null;

  const discountPct =
    originalPrice && originalPrice > 0
      ? Math.round(((originalPrice - displayPrice) / originalPrice) * 100)
      : null;

  const handleAddToCart = () => {
    if (isOutOfStock) return;
    addToCart(product, quantity, supplierPrice);
    setAdded(true);
    setTimeout(() => setAdded(false), 2200);
  };

  const buyLabel = isOutOfStock ? 'Sin stock' : added ? '¡Agregado!' : 'Agregar al carrito';
  const buyClass = added && !isOutOfStock ? 'btn bg-success-green text-white' : 'btn-primary';
  const isLowStock = !isOutOfStock && product.stock <= 10;

  return (
    <>
      <div className={layoutClass}>
        <Breadcrumb items={[{ label: 'Inicio', to: '/' }, { label: 'Catálogo', to: '/categoria/todos' }, { label: product.name }]} />

        <div className={columnsClass}>
          {/* ─── Photo ─────────────────────────────────────── */}
          <div className="md:sticky md:top-[150px] relative">
            <button
              type="button"
              onClick={() => setImgZoomed(!imgZoomed)}
              aria-label={imgZoomed ? 'Reducir la foto' : 'Ampliar la foto'}
              aria-pressed={imgZoomed}
              className={`relative block w-full aspect-square max-h-[620px] rounded-2xl overflow-hidden bg-belia-cream ${imgZoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'}`}
            >
              <ProductImage
                src={product.image_url}
                alt={product.name}
                width={828}
                className={`w-full h-full object-contain p-6 md:p-10 mix-blend-multiply transition-transform duration-500 ease-spring ${imgZoomed ? 'scale-150' : 'scale-100'}`}
              />
              <span className="absolute bottom-3 right-3 flex items-center justify-center w-10 h-10 rounded-full bg-white text-belia-charcoal border border-divider">
                <Icon name={imgZoomed ? 'zoom_out' : 'zoom_in'} />
              </span>
            </button>

            <div className="absolute top-4 left-4 flex flex-col items-start gap-2 pointer-events-none">
              {isOutOfStock && <span className="badge bg-white text-text-secondary border border-divider">Agotado</span>}
              {!!discountPct && <span className="badge bg-belia-red-600 text-white">-{discountPct}%</span>}
              {isSupplierPrice && <span className="badge bg-tertiary text-white">Precio especial</span>}
              {product.featured_label && <span className="badge bg-belia-charcoal text-white">{product.featured_label}</span>}
            </div>
          </div>

          {/* ─── Info ──────────────────────────────────────── */}
          <div className="md:pt-2 lg:max-w-[520px]">
            {product.brand && <p className="text-sm font-semibold tracking-wide text-text-meta mb-2">{product.brand}</p>}
            <h1 className="text-title-lg font-bold text-belia-charcoal break-words">{product.name}</h1>
            <p className="mt-2 text-sm text-text-meta">SKU: {product.sku}</p>

            <div className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className={`text-[2rem] leading-none font-bold tracking-tight tabular-nums ${originalPrice ? 'text-belia-red-700' : 'text-belia-charcoal'}`}>
                {originalPrice && <span className="sr-only">Precio de oferta: </span>}
                {formatPrice(displayPrice)}
              </p>
              {originalPrice && (
                <p className="text-lg text-text-meta line-through tabular-nums">
                  <span className="sr-only">Precio anterior: </span>
                  {formatPrice(originalPrice)}
                </p>
              )}
            </div>

            <ul className="mt-5 space-y-2 text-sm">
              <li className={`flex items-center gap-2 font-semibold ${isOutOfStock ? 'text-error' : isLowStock ? 'text-belia-red-700' : 'text-success-green'}`}>
                <Icon name={isOutOfStock ? 'block' : isLowStock ? 'hourglass_top' : 'check_circle'} />
                {isOutOfStock
                  ? 'Sin stock — disponible pronto'
                  : isLowStock ? `¡Últimas ${product.stock} unidades!` : 'En stock'}
              </li>
              <li className="flex items-center gap-2 text-text-secondary">
                <Icon name="local_shipping" />
                Envío calculado al finalizar compra
              </li>
            </ul>

            <div className="mt-7 flex items-center gap-3">
              <QuantityStepper
                value={quantity}
                max={product.stock}
                onChange={(delta) => setQuantity(q => Math.max(1, Math.min(product.stock, q + delta)))}
                disabled={isOutOfStock}
              />
              <button onClick={handleAddToCart} disabled={isOutOfStock} className={`${buyClass} btn-lg flex-1 !px-4`}>
                {!isOutOfStock && <Icon name={added ? 'check' : 'shopping_bag'} />}
                {buyLabel}
              </button>
            </div>

            {product.description && (
              <section className="mt-10 border-t border-divider pt-6">
                <h2 className="text-title-sm font-bold text-belia-charcoal mb-3">Descripción del producto</h2>
                <p className="text-text-secondary leading-relaxed whitespace-pre-wrap break-words max-w-[65ch]">{product.description}</p>
              </section>
            )}

            <section className="mt-8 rounded-xl bg-belia-blush p-5">
              <h2 className="text-base font-bold text-belia-charcoal">¿Tienes dudas sobre este producto?</h2>
              <p className="text-sm text-text-secondary mt-1">Nuestros asesores te ayudan a elegir el tono o tratamiento ideal.</p>
              <a
                href={whatsappUrl(business.whatsapp, `Hola, tengo una duda sobre: ${product.name} (SKU ${product.sku})`)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary mt-4"
              >
                <WhatsAppIcon className="w-[18px] h-[18px]" />
                Preguntar por WhatsApp
              </a>
            </section>
          </div>
        </div>
      </div>

      {/* ─── Mobile: price and button always at hand ─────────── */}
      <div className="sticky bottom-0 md:hidden z-40 bg-white border-t border-divider px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center gap-4">
        <div className="flex-1 min-w-0">
          <p className="text-xs text-text-meta truncate">{product.name}</p>
          <p className="font-bold tabular-nums text-belia-charcoal">{formatPrice(displayPrice)}</p>
        </div>
        <button onClick={handleAddToCart} disabled={isOutOfStock} className={buyClass}>
          {!isOutOfStock && <Icon name={added ? 'check' : 'shopping_bag'} />}
          {isOutOfStock ? 'Sin stock' : added ? '¡Listo!' : 'Al carrito'}
        </button>
      </div>
    </>
  );
}
