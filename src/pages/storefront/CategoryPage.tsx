import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { motion, type Variants } from 'framer-motion';
import { useProducts } from '../../hooks/useProducts';
import { getValidPromo } from '../../lib/pricing';
import { searchWords } from '../../lib/search';
import { usePageTitle } from '../../hooks/usePageTitle';
import { useCategories } from '../../hooks/useCategories';
import { useAuth } from '../../hooks/useAuth';
import { supabase } from '../../lib/supabase';
import { ProductCard } from '../../components/catalog/ProductCard';
import { FiltersSidebar } from '../../components/catalog/FiltersSidebar';
import type { SupplierProduct } from '../../types/database';

type ViewMode = 'grid' | 'list';

const containerVariants: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.05 } },
};
const itemVariants: Variants = {
  hidden:  { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: "easeOut" } },
};

function ProductSkeleton({ viewMode }: { viewMode: ViewMode }) {
  if (viewMode === 'list') {
    return (
      <div className="bg-white rounded-xl border border-divider p-4 flex gap-4 animate-pulse">
        <div className="w-24 h-24 rounded-lg bg-surface-container-low flex-shrink-0" />
        <div className="flex-1 space-y-2 py-1">
          <div className="h-3 bg-surface-container-low rounded-full w-1/4" />
          <div className="h-4 bg-surface-container rounded-full w-3/4" />
          <div className="h-3 bg-surface-container-low rounded-full w-1/2" />
        </div>
        <div className="w-20 h-8 rounded-full bg-surface-container-low self-center" />
      </div>
    );
  }
  return (
    <div className="bg-white rounded-2xl border border-divider overflow-hidden animate-pulse">
      <div className="aspect-square bg-surface-container-low" />
      <div className="p-4 space-y-2">
        <div className="h-3 bg-surface-container-low rounded-full w-1/3" />
        <div className="h-4 bg-surface-container rounded-full w-4/5" />
        <div className="h-4 bg-surface-container-low rounded-full w-3/5" />
        <div className="flex justify-between pt-2">
          <div className="h-5 bg-surface-container-high rounded-full w-1/3" />
          <div className="w-9 h-9 rounded-full bg-surface-container-low" />
        </div>
      </div>
    </div>
  );
}

/**
 * CategoryPage — Premium PLP with sidebar filters, grid/list toggle, infinite scroll.
 * Supports slug-based routing + search query param.
 * Max 3 clicks validated: home → header nav → this page.
 */
export function CategoryPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const query = searchParams.get('q');
  const promoOnly = searchParams.get('promo') === 'true';

  const { categories, loading: catsLoading } = useCategories();
  const { user } = useAuth();
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const category = categories.find(c => c.slug === slug);
  const categoryId = slug === 'todos' ? undefined : category?.id;
  // A parent category also lists the products of its subcategories
  const categoryIdsKey = categoryId
    ? [categoryId, ...categories.filter(c => c.parent_id === categoryId).map(c => c.id)].join(',')
    : '';

  // Wait until the URL's category is known: loading before that fetched ALL products,
  // which could show unrelated items (e.g. make-up inside "Peinado y Estilizado").
  const isCatalogWide = slug === 'todos' || !!query;
  const categoryNotFound = !isCatalogWide && !catsLoading && !category;
  const { products, loading, loadingMore, hasMore, total, loadMore, filters, setFilters, error } = useProducts({
    categoryId,
    searchQuery: query ?? undefined,
    promoOnly,
  }, { enabled: isCatalogWide || !!categoryId });

  const [supplierProducts, setSupplierProducts] = useState<SupplierProduct[]>([]);
  const observerTarget = useRef<HTMLDivElement>(null);

  // Sync categoryId and searchQuery when route changes. Brand/price filters are kept
  // while browsing categories, but a new search starts clean (search is independent).
  useEffect(() => {
    setFilters((prev) => ({
      ...(query ? {} : prev),
      categoryId,
      categoryIds: categoryIdsKey ? categoryIdsKey.split(',') : undefined,
      searchQuery: query ?? undefined,
      promoOnly,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryId, categoryIdsKey, query, promoOnly]);

  // Supplier prices — only for the products currently loaded (the RPC would
  // otherwise return the whole catalog, capped at 1000 rows by the API)
  const loadedIds = products.map(p => p.id).join(',');
  useEffect(() => {
    if ((user?.role === 'proveedor' || user?.role === 'admin') && loadedIds) {
      const fetchSupplierPrices = async () => {
        const { data } = await supabase.rpc('get_supplier_products').in('id', loadedIds.split(','));
        if (data) setSupplierProducts(data);
      };
      void fetchSupplierPrices();
    }
  }, [user, loadedIds]);

  // Infinite scroll
  useEffect(() => {
    const observer = new IntersectionObserver(
      entries => {
        if (entries[0]?.isIntersecting && hasMore && !loading && !loadingMore) loadMore();
      },
      { threshold: 0.5 }
    );
    if (observerTarget.current) observer.observe(observerTarget.current);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, loadMore]);

  const displayProducts = products.map(p => {
    const sp = supplierProducts.find(s => s.id === p.id);
    return { ...p, supplierPrice: sp?.price_proveedor };
  });

  const filteredProducts = promoOnly
    ? displayProducts.filter(p => getValidPromo(p.price_publico, p.price_promo) !== null)
    : displayProducts;

  // Every brand of this category/search (migration 0016), not only those of the products
  // loaded so far. If the list cannot be read, the loaded products are used.
  const brandsReady = isCatalogWide || !!categoryId;
  const brandKey = `${categoryIdsKey}|${query ?? ''}|${promoOnly}`;
  const [allBrands, setAllBrands] = useState<{ key: string; list: string[] }>({ key: '', list: [] });
  useEffect(() => {
    if (!brandsReady) return;
    let current = true;
    const words = searchWords(query ?? '');
    const load = async () => {
      const { data } = await supabase.rpc('catalog_brands', {
        // A search looks in the whole catalog, like useProducts
        p_category_ids: !words.length && categoryIdsKey ? categoryIdsKey.split(',') : null,
        p_words: words,
        p_promo: promoOnly,
      } as never);
      if (current && data) setAllBrands({ key: brandKey, list: (data as { brand: string }[]).map(b => b.brand) });
    };
    void load();
    return () => { current = false; };
  }, [brandsReady, brandKey, categoryIdsKey, query, promoOnly]);
  // The chosen brand is always listed, so it can be unchecked in a category that does not have it
  const uniqueBrands = [...new Set([
    ...(allBrands.key === brandKey ? allBrands.list : []),
    ...products.map(p => p.brand),
    filters.brand,
  ])].filter((b): b is string => !!b).sort((a, b) => a.localeCompare(b, 'es'));

  const categoryName = slug === 'todos'
    ? (query ? `Resultados para "${query}"` : promoOnly ? '🔥 Ofertas Especiales' : 'Todos los productos')
    : category?.name ?? (catsLoading ? '…' : 'Categoría');

  usePageTitle(query ? `Buscar: ${query}` : promoOnly ? 'Ofertas' : slug === 'todos' ? 'Todos los productos' : category?.name);

  const hasActiveFilters = !!(filters.brand || filters.minPrice || filters.maxPrice);

  if (categoryNotFound) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4 bg-belia-cream">
        <span className="material-symbols-outlined text-6xl text-text-meta opacity-50 mb-3">category</span>
        <h2 className="text-2xl font-bold text-belia-charcoal mb-2">Categoría no disponible</h2>
        <p className="text-text-secondary text-sm mb-6 max-w-sm">Esta categoría no existe o por ahora no tiene productos disponibles.</p>
        <Link to="/categoria/todos" className="btn-primary">Ver todos los productos</Link>
      </div>
    );
  }

  return (
    <div className="bg-belia-cream min-h-screen">

      {/* ─── Breadcrumb + Page header ───────────────────────────── */}
      <div className="bg-white border-b border-divider">
        <div className="container-belia py-6">
          {/* Breadcrumb */}
          <nav className="flex items-center gap-1.5 text-[12px] text-text-meta mb-3" aria-label="Breadcrumb">
            <Link to="/" className="hover:text-belia-red transition-colors">Inicio</Link>
            <span className="material-symbols-outlined text-[12px]">chevron_right</span>
            {slug !== 'todos' && (
              <>
                <Link to="/categoria/todos" className="hover:text-belia-red transition-colors">Catálogo</Link>
                <span className="material-symbols-outlined text-[12px]">chevron_right</span>
              </>
            )}
            <span className="text-text-secondary font-medium">{categoryName}</span>
          </nav>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1 className="section-title">{categoryName}</h1>
              <p className="text-sm text-text-meta mt-1.5">
                {loading ? 'Cargando…' : (() => {
                  const n = !promoOnly && total !== null ? total : filteredProducts.length;
                  return `${n} producto${n !== 1 ? 's' : ''}`;
                })()}
                {hasActiveFilters && (
                  <span className="ml-2 text-belia-red font-semibold">· Filtros activos</span>
                )}
              </p>
            </div>

            {/* View mode + mobile filter btn */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => setMobileFiltersOpen(true)}
                className="lg:hidden flex items-center gap-1.5 px-4 py-2 rounded-full border border-divider bg-white text-sm font-semibold text-text-secondary hover:border-belia-coral hover:text-belia-red transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">tune</span>
                Filtros
                {hasActiveFilters && <span className="w-2 h-2 rounded-full bg-belia-red" />}
              </button>

              <div className="hidden sm:flex items-center gap-1 bg-surface-container-low rounded-full p-1 border border-divider">
                <button
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 rounded-full transition-all ${viewMode === 'grid' ? 'bg-white text-belia-red shadow-belia-sm' : 'text-text-meta hover:text-text-secondary'}`}
                  aria-label="Vista cuadrícula"
                >
                  <span className="material-symbols-outlined text-[18px]">grid_view</span>
                </button>
                <button
                  onClick={() => setViewMode('list')}
                  className={`p-1.5 rounded-full transition-all ${viewMode === 'list' ? 'bg-white text-belia-red shadow-belia-sm' : 'text-text-meta hover:text-text-secondary'}`}
                  aria-label="Vista lista"
                >
                  <span className="material-symbols-outlined text-[18px]">view_list</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Main layout: sidebar + grid ────────────────────────── */}
      <div className="container-belia py-8 flex flex-col lg:flex-row gap-8">

        {/* Sidebar desktop */}
        <div className="hidden lg:block">
          <FiltersSidebar
            brands={uniqueBrands}
            currentFilters={filters}
            onFilterChange={setFilters}
          />
        </div>

        {/* ─── Product area ──────────────────────────────── */}
        <div className="flex-1 min-w-0">

          {/* Loading state */}
          {loading && filteredProducts.length === 0 && (
            <motion.div
              variants={containerVariants}
              initial="hidden"
              animate="visible"
              className={viewMode === 'grid'
                ? 'grid grid-cols-2 md:grid-cols-3 gap-4 md:gap-5'
                : 'flex flex-col gap-3'
              }
            >
              {Array.from({ length: 9 }).map((_, i) => (
                <motion.div key={i} variants={itemVariants}>
                  <ProductSkeleton viewMode={viewMode} />
                </motion.div>
              ))}
            </motion.div>
          )}

          {/* Error state */}
          {!loading && error && (
            <div className="flex flex-col items-center justify-center py-24 text-center">
              <span className="material-symbols-outlined text-5xl text-error mb-3">error</span>
              <h3 className="text-xl font-bold text-belia-charcoal mb-2">No pudimos cargar los productos</h3>
              <p className="text-text-secondary text-sm max-w-sm mb-6">Intenta de nuevo en unos momentos.</p>
              <button onClick={() => setFilters(prev => ({ ...prev }))} className="btn-primary text-sm">Reintentar</button>
            </div>
          )}

          {/* Empty state */}
          {!loading && !error && filteredProducts.length === 0 && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col items-center justify-center py-24 text-center"
            >
              <span className="text-6xl mb-4" role="img" aria-label="Sin resultados">🔍</span>
              <h3 className="text-xl font-bold text-belia-charcoal mb-2">{promoOnly && !hasActiveFilters ? 'Por ahora no hay ofertas' : 'Sin resultados'}</h3>
              <p className="text-text-secondary text-sm max-w-xs">
                {promoOnly && !hasActiveFilters
                  ? 'Vuelve pronto: aquí aparecerán los productos con precio especial.'
                  : 'Intenta ajustando los filtros o explora otra categoría.'}
              </p>
              <button
                onClick={() => setFilters(prev => ({ ...prev, brand: undefined, minPrice: undefined, maxPrice: undefined }))}
                className="btn-primary text-sm mt-6"
              >
                Limpiar filtros
              </button>
            </motion.div>
          )}

          {/* Product grid */}
          {filteredProducts.length > 0 && (
            <motion.div
              key={viewMode}
              variants={containerVariants}
              initial="hidden"
              animate="visible"
              className={viewMode === 'grid'
                ? 'grid grid-cols-2 md:grid-cols-3 gap-4 md:gap-5'
                : 'flex flex-col gap-3'
              }
            >
              {filteredProducts.map(product => (
                <motion.div key={product.id} variants={itemVariants}>
                  <ProductCard product={product} supplierPrice={product.supplierPrice} />
                </motion.div>
              ))}
            </motion.div>
          )}

          {/* Infinite scroll trigger */}
          <div ref={observerTarget} className="flex justify-center items-center h-16 mt-6">
            {loadingMore && (
              <div className="flex items-center gap-2 text-text-meta text-sm">
                <div className="w-5 h-5 border-2 border-belia-coral border-t-transparent rounded-full animate-spin" />
                Cargando más productos…
              </div>
            )}
            {!hasMore && filteredProducts.length > 0 && (
              <p className="text-text-meta text-xs font-medium">
                ✓ Mostrando todos los productos
              </p>
            )}
          </div>
        </div>
      </div>

      {/* ─── Mobile filter drawer ────────────────────────────────── */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setMobileFiltersOpen(false)}
          />
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            className="absolute right-0 top-0 h-full w-[85vw] max-w-sm bg-white shadow-mega-menu flex flex-col"
          >
            <div className="flex items-center justify-between p-5 border-b border-divider">
              <h2 className="font-bold text-belia-charcoal flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-belia-red">tune</span>
                Filtros
              </h2>
              <button
                onClick={() => setMobileFiltersOpen(false)}
                className="p-2 rounded-full hover:bg-surface-container transition-colors"
              >
                <span className="material-symbols-outlined text-[20px] text-text-secondary">close</span>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              <FiltersSidebar
                brands={uniqueBrands}
                currentFilters={filters}
                onFilterChange={(f) => { setFilters(f); setMobileFiltersOpen(false); }}
              />
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
