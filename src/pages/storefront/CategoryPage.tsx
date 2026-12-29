import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useProducts } from '../../hooks/useProducts';
import { getValidPromo } from '../../lib/pricing';
import { searchWords } from '../../lib/search';
import { usePageTitle } from '../../hooks/usePageTitle';
import { useCategories } from '../../hooks/useCategories';
import { useAuth } from '../../hooks/useAuth';
import { supabase } from '../../lib/supabase';
import { ProductCard, ProductSkeletons, type CardLayout } from '../../components/catalog/ProductCard';
import { catalogGridClass } from '../../components/catalog/productGrid';
import { FiltersSidebar } from '../../components/catalog/FiltersSidebar';
import { Breadcrumb } from '../../components/ui/Breadcrumb';
import { EmptyState, Spinner } from '../../components/ui/Feedback';
import { Icon } from '../../components/ui/Icon';
import { useDialog } from '../../hooks/useDialog';
import type { SupplierProduct } from '../../types/database';

/**
 * CategoryPage — Product listing with sidebar filters, grid/list toggle, infinite scroll.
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
  const [viewMode, setViewMode] = useState<CardLayout>('grid');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const filtersRef = useDialog<HTMLDivElement>(mobileFiltersOpen, () => setMobileFiltersOpen(false));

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
    ? (query ? `Resultados para "${query}"` : promoOnly ? 'Ofertas Especiales' : 'Todos los productos')
    : category?.name ?? (catsLoading ? '…' : 'Categoría');

  usePageTitle(query ? `Buscar: ${query}` : promoOnly ? 'Ofertas' : slug === 'todos' ? 'Todos los productos' : category?.name);

  const hasActiveFilters = !!(filters.brand || filters.minPrice || filters.maxPrice);

  // Shortcuts to the next level: subcategories of this category (or its siblings); in "Todos", the main categories
  const shortcuts = query ? [] : categories.filter(c =>
    c.parent_id === (slug === 'todos' ? null : category?.parent_id ?? category?.id));
  const parent = category?.parent_id ? categories.find(c => c.id === category.parent_id) : undefined;

  const clearFilters = () => setFilters(prev => ({ ...prev, brand: undefined, minPrice: undefined, maxPrice: undefined }));

  if (categoryNotFound) {
    return (
      <EmptyState icon="category" title="Categoría no disponible" text="Esta categoría no existe o por ahora no tiene productos disponibles.">
        <Link to="/categoria/todos" className="btn-primary">Ver todos los productos</Link>
      </EmptyState>
    );
  }

  const count = !promoOnly && total !== null ? total : filteredProducts.length;

  return (
    <div className="container-belia pt-5 pb-12 md:pb-16">
      <Breadcrumb
        items={[
          { label: 'Inicio', to: '/' },
          ...(slug !== 'todos' ? [{ label: 'Catálogo', to: '/categoria/todos' }] : []),
          ...(parent ? [{ label: parent.name, to: `/categoria/${parent.slug}` }] : []),
          { label: categoryName },
        ]}
      />

      <h1 className="text-title-lg font-bold text-belia-charcoal mt-3 break-words">{categoryName}</h1>

      {shortcuts.length > 0 && (
        <nav aria-label={slug === 'todos' ? 'Categorías' : 'Subcategorías'} className="mt-5 -mx-4 px-4 sm:mx-0 sm:px-0 flex sm:flex-wrap gap-2 overflow-x-auto hide-scrollbar py-1">
          {parent && (
            <Link to={`/categoria/${parent.slug}`} className="inline-flex items-center min-h-[2.5rem] px-4 rounded-full border border-outline text-sm font-medium whitespace-nowrap hover:border-belia-red-700 hover:text-belia-red-700 transition-colors">
              Todo
            </Link>
          )}
          {shortcuts.map(c => (
            <Link
              key={c.id}
              to={`/categoria/${c.slug}`}
              aria-current={c.slug === slug ? 'page' : undefined}
              className={`inline-flex items-center min-h-[2.5rem] px-4 rounded-full border text-sm font-medium whitespace-nowrap transition-colors ${
                c.slug === slug
                  ? 'bg-belia-charcoal border-belia-charcoal text-white'
                  : 'border-outline text-belia-charcoal hover:border-belia-red-700 hover:text-belia-red-700'
              }`}
            >
              {c.name}
            </Link>
          ))}
        </nav>
      )}

      {/* ─── Toolbar ────────────────────────────────────────────── */}
      <div className="mt-6 flex items-center justify-between gap-4 border-y border-divider py-2 min-h-[3.8125rem]">
        <p className="text-sm text-text-secondary" role="status">
          {loading ? 'Cargando…' : `${count} producto${count !== 1 ? 's' : ''}`}
          {hasActiveFilters && <span className="text-belia-red-700 font-semibold"> · Filtros activos</span>}
        </p>

        <div className="flex items-center gap-2">
          <button onClick={() => setMobileFiltersOpen(true)} aria-haspopup="dialog" className="btn-secondary lg:hidden">
            <Icon name="tune" />
            Filtros
          </button>
          <div role="group" aria-label="Vista" className="hidden sm:flex items-center">
            {([['grid', 'grid_view', 'Vista cuadrícula'], ['list', 'view_list', 'Vista lista']] as const).map(([mode, icon, label]) => (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                aria-label={label}
                aria-pressed={viewMode === mode}
                className={`btn-icon ${viewMode === mode ? 'text-belia-red-700 bg-belia-cream' : 'text-text-meta'}`}
              >
                <Icon name={icon} className="text-[1.375rem]" />
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-8 flex gap-10 xl:gap-12">
        <aside aria-label="Filtros" className="hidden lg:block w-56 flex-shrink-0">
          <div className="sticky top-[9.375rem]">
            <FiltersSidebar brands={uniqueBrands} currentFilters={filters} onFilterChange={setFilters} />
          </div>
        </aside>

        <div className="flex-1 min-w-0">
          {loading && filteredProducts.length === 0 && <ProductSkeletons count={8} layout={viewMode} />}

          {!loading && error && (
            <EmptyState as="h2" icon="error" title="No pudimos cargar los productos" text="Intenta de nuevo en unos momentos." className="min-h-[40vh]">
              <button onClick={() => setFilters(prev => ({ ...prev }))} className="btn-primary">Reintentar</button>
            </EmptyState>
          )}

          {!loading && !error && filteredProducts.length === 0 && (
            <EmptyState
              as="h2"
              className="min-h-[40vh]"
              icon={promoOnly && !hasActiveFilters ? 'sell' : 'search_off'}
              title={promoOnly && !hasActiveFilters ? 'Por ahora no hay ofertas' : 'Sin resultados'}
              text={promoOnly && !hasActiveFilters
                ? 'Vuelve pronto: aquí aparecerán los productos con precio especial.'
                : 'Intenta ajustando los filtros o explora otra categoría.'}
            >
              {hasActiveFilters && <button onClick={clearFilters} className="btn-primary">Limpiar filtros</button>}
              {(!hasActiveFilters || slug !== 'todos') && (
                <Link to="/categoria/todos" className={hasActiveFilters ? 'btn-secondary' : 'btn-primary'}>Ver todos los productos</Link>
              )}
            </EmptyState>
          )}

          {filteredProducts.length > 0 && (
            <div className={viewMode === 'grid' ? catalogGridClass : 'border-t border-divider -mt-8 lg:mt-0'}>
              {filteredProducts.map(product => (
                <ProductCard key={product.id} product={product} supplierPrice={product.supplierPrice} layout={viewMode} />
              ))}
            </div>
          )}

          {/* Infinite scroll trigger */}
          <div ref={observerTarget} className="flex justify-center items-center h-16 mt-8 text-sm text-text-meta" role="status">
            {loadingMore && <span className="flex items-center gap-3"><Spinner className="h-5 w-5 text-belia-red-600" />Cargando más productos…</span>}
            {!hasMore && filteredProducts.length > 0 && 'Mostrando todos los productos'}
          </div>
        </div>
      </div>

      {/* ─── Mobile filter panel ─────────────────────────────────── */}
      <AnimatePresence>
        {mobileFiltersOpen && (
          <div className="fixed inset-0 z-[60] lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="absolute inset-0 bg-belia-charcoal/50"
              onClick={() => setMobileFiltersOpen(false)}
            />
            <motion.div
              ref={filtersRef}
              role="dialog"
              aria-modal="true"
              aria-label="Filtros"
              tabIndex={-1}
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
              className="absolute right-0 top-0 h-full w-[88vw] max-w-[23.75rem] bg-white shadow-belia-xl flex flex-col focus:outline-none"
            >
              <div className="flex items-center justify-between h-16 pl-5 pr-3 border-b border-divider flex-shrink-0">
                <h2 className="text-title-sm font-bold text-belia-charcoal">Filtros</h2>
                <button onClick={() => setMobileFiltersOpen(false)} aria-label="Cerrar filtros" className="btn-icon">
                  <Icon name="close" className="text-[1.5rem]" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto overscroll-contain p-5">
                <FiltersSidebar
                  brands={uniqueBrands}
                  currentFilters={filters}
                  onFilterChange={(f) => { setFilters(f); setMobileFiltersOpen(false); }}
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
