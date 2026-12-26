import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCartStore } from '../../store/cartStore';
import type { Product } from '../../types/database';
import { formatPrice, getFinalPrice } from '../../lib/pricing';
import { Icon } from '../ui/Icon';
import { ProductImage } from './ProductImage';
import { catalogGridClass } from './productGrid';

export type CardLayout = 'grid' | 'list';

interface ProductCardProps {
  product: Product;
  supplierPrice?: number | null; // Passed EXPLICITLY only if user is an approved supplier
  layout?: CardLayout;
}

/**
 * ProductCard — photo, brand, name, price and "Agregar".
 * - layout: 'grid' (default) or 'list' (one per row, on the catalog's list view)
 * - Pricing: promo price with strikethrough, supplier price override
 * - NEVER accesses price_proveedor directly from Product type
 */
export function ProductCard({ product, supplierPrice, layout = 'grid' }: ProductCardProps) {
  const { addToCart } = useCartStore();
  const [added, setAdded] = useState(false);
  const isList = layout === 'list';

  const isOutOfStock = product.stock <= 0;

  // Pricing logic
  const { price: displayPrice, isSupplierPrice } = getFinalPrice(product.price_publico, product.price_promo, supplierPrice);
  const originalPrice = !isSupplierPrice && displayPrice < product.price_publico ? product.price_publico : null;

  const discountPct =
    originalPrice && originalPrice > 0
      ? Math.round(((originalPrice - displayPrice) / originalPrice) * 100)
      : null;

  const handleAddToCart = () => {
    if (isOutOfStock) return;
    addToCart(product, 1, supplierPrice);
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };

  return (
    <article className={`group relative flex h-full ${isList ? 'items-center gap-4 md:gap-6 py-4 border-b border-divider' : 'flex-col'}`}>
      <div className={`relative overflow-hidden rounded-xl bg-belia-cream ${isList ? 'w-24 h-24 md:w-28 md:h-28 flex-shrink-0' : 'aspect-square'}`}>
        <ProductImage
          src={product.image_url}
          alt=""
          width={384}
          className={`w-full h-full object-contain mix-blend-multiply transition-transform duration-500 ease-spring group-hover:scale-[1.04] ${isList ? 'p-2' : 'p-4 md:p-6'}`}
          loading="lazy"
        />

        {!isList && (
          <div className="absolute top-2.5 left-2.5 flex flex-col items-start gap-1.5">
            {isOutOfStock && <span className="badge bg-white text-text-secondary border border-divider">Agotado</span>}
            {!!discountPct && <span className="badge bg-belia-red-600 text-white">-{discountPct}%</span>}
            {isSupplierPrice && <span className="badge bg-tertiary text-white">Precio especial</span>}
            {product.featured_label && <span className="badge bg-belia-charcoal text-white">{product.featured_label}</span>}
          </div>
        )}
      </div>

      <div className={`flex flex-1 min-w-0 ${isList ? 'flex-col sm:flex-row sm:items-center gap-3 sm:gap-6' : 'flex-col pt-3'}`}>
        <div className="flex-1 min-w-0">
          {product.brand && <p className="text-xs font-semibold tracking-wide text-text-meta mb-1 truncate">{product.brand}</p>}
          <h3 className="text-sm font-medium leading-snug tracking-normal text-belia-charcoal">
            {/* after: the whole card opens the product, with a single link for the keyboard */}
            <Link
              to={`/producto/${product.id}`}
              className="after:absolute after:inset-0 after:rounded-xl line-clamp-3 group-hover:text-belia-red-700 transition-colors focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-belia-red-700"
            >
              {product.name}
            </Link>
          </h3>
        </div>

        <div className={`flex flex-wrap items-baseline gap-x-2 ${isList ? 'sm:w-32 sm:justify-end' : 'mt-2'}`}>
          <p className={`font-bold tabular-nums ${originalPrice ? 'text-belia-red-700' : 'text-belia-charcoal'}`}>
            {originalPrice && <span className="sr-only">Precio de oferta: </span>}
            {formatPrice(displayPrice)}
          </p>
          {originalPrice && (
            <p className="text-sm text-text-meta line-through tabular-nums">
              <span className="sr-only">Precio anterior: </span>
              {formatPrice(originalPrice)}
            </p>
          )}
          {isList && isSupplierPrice && <span className="badge bg-tertiary text-white">Precio especial</span>}
        </div>

        <button
          onClick={handleAddToCart}
          disabled={isOutOfStock}
          aria-label={isOutOfStock ? `Sin stock: ${product.name}` : `Agregar al carrito: ${product.name}`}
          className={`relative z-10 ${isList ? 'sm:w-36 self-start sm:self-auto' : 'w-full mt-3'} ${
            added ? 'btn bg-success-green text-white border border-success-green' : 'btn-secondary hover:!bg-belia-red-600 hover:!border-belia-red-600 hover:!text-white disabled:!bg-surface-container-low disabled:!text-text-meta disabled:!border-divider'
          }`}
        >
          {!isOutOfStock && <Icon name={added ? 'check' : 'add_shopping_cart'} className="text-[18px]" />}
          {isOutOfStock ? 'Sin stock' : added ? 'Agregado' : 'Agregar'}
        </button>
      </div>
    </article>
  );
}

/** Same size as the real cards, so nothing moves when they arrive */
export function ProductSkeletons({ count, layout = 'grid', gridClass = catalogGridClass }: { count: number; layout?: CardLayout; gridClass?: string }) {
  return (
    <div role="status" aria-label="Cargando productos" className={layout === 'grid' ? gridClass : 'border-t border-divider'}>
      {Array.from({ length: count }).map((_, i) => layout === 'grid' ? (
        <div key={i} className="animate-pulse">
          <div className="aspect-square rounded-xl bg-belia-cream" />
          <div className="h-3 w-1/3 rounded bg-surface-container mt-4" />
          <div className="h-4 w-5/6 rounded bg-surface-container mt-2" />
          <div className="h-4 w-1/4 rounded bg-surface-container mt-3" />
          <div className="h-11 rounded-lg bg-surface-container-low mt-4" />
        </div>
      ) : (
        <div key={i} className="flex items-center gap-4 md:gap-6 py-4 border-b border-divider animate-pulse">
          <div className="w-24 h-24 md:w-28 md:h-28 rounded-xl bg-belia-cream" />
          <div className="flex-1">
            <div className="h-3 w-24 rounded bg-surface-container" />
            <div className="h-4 w-2/3 rounded bg-surface-container mt-2" />
          </div>
        </div>
      ))}
    </div>
  );
}
