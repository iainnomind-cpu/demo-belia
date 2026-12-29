import { useState, useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useProducts } from '../../hooks/useProducts';
import { ProductCard, ProductSkeletons } from '../../components/catalog/ProductCard';
import { wideGridClass } from '../../components/catalog/productGrid';
import { useAuth } from '../../hooks/useAuth';
import { supabase } from '../../lib/supabase';
import type { SupplierProduct } from '../../types/database';
import { useSiteContent, useBusinessInfo, whatsappUrl, type HeroContent, type CarouselContent } from '../../hooks/useSiteContent';
import { PromoCarousel } from '../../components/home/PromoCarousel';
import { SmartLink } from '../../components/home/SmartLink';
import { Icon } from '../../components/ui/Icon';
import { WhatsAppIcon } from '../../components/ui/BrandIcons';

/* ─── Hero defaults (used when a field is empty in /admin/content) ─ */
const HERO_DEFAULTS: Required<HeroContent> = {
  badge: 'Calidad Profesional para Todos',
  title: 'Tu belleza al máximo nivel',
  subtitle: 'Descubre el catálogo definitivo de belleza. Ya seas un apasionado del cuidado personal o un experto en el salón, tenemos las mejores marcas premium para ti.',
  cta_text: 'Ver todos los productos',
  cta_url: '/categoria/todos',
  image_url: 'https://images.unsplash.com/photo-1571875257727-256c39da42af?auto=format&fit=crop&w=1600&q=85',
};

const TRUST_SIGNALS = [
  { icon: 'verified', text: '100% Marcas Originales' },
  { icon: 'local_shipping', text: 'Envío rápido y seguro' },
  { icon: 'group', text: 'Para todos: hogar y profesionales' },
];

const STATS = [
  { num: '500+', label: 'Productos' },
  { num: '50+',  label: 'Marcas'    },
  { num: '10K+', label: 'Clientes'  },
];

/* ─── Quick category links ─────────────────────────────────────── */
const QUICK_CATS = [
  { label: 'Capilar',      icon: 'health_and_beauty', slug: 'capilar'            },
  { label: 'Facial',       icon: 'face_3',            slug: 'facial'             },
  { label: 'Corporal',     icon: 'spa',               slug: 'corporal'           },
  { label: 'Tintes',       icon: 'palette',           slug: 'capilar-coloracion' },
  { label: 'Herramientas', icon: 'content_cut',       slug: 'equipo'             },
  { label: 'Marcas',       icon: 'loyalty',           slug: 'todos'              },
];

/** A row of products with its title and the link to see more */
function ProductSection({ title, subtitle, linkText, children }: { title: string; subtitle: string; linkText: string; children: ReactNode }) {
  return (
    <section className="section container-belia">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1 mb-6 md:mb-8">
        <div>
          <h2 className="section-title">{title}</h2>
          <p className="text-text-secondary mt-1">{subtitle}</p>
        </div>
        <Link to="/categoria/todos" className="btn-ghost">
          {linkText}
          <Icon name="arrow_forward" className="text-[1.125rem]" />
        </Link>
      </div>
      {children}
    </section>
  );
}

/* ═══════════════════════════════════════════════════════════════════
   HOME PAGE
═══════════════════════════════════════════════════════════════════ */
export function HomePage() {
  const { user } = useAuth();
  const { content: heroContent, loading: loadingHero } = useSiteContent<HeroContent>('home_banner_main');
  const { content: carousel } = useSiteContent<CarouselContent>('home_carousel');
  const business = useBusinessInfo();
  const pick = (key: keyof HeroContent) => heroContent?.[key]?.trim() || HERO_DEFAULTS[key];
  const hero = {
    badge: pick('badge'),
    title: pick('title'),
    subtitle: pick('subtitle'),
    cta_text: pick('cta_text'),
    cta_url: pick('cta_url'),
    image_url: pick('image_url'),
  };
  // The last word of the headline goes in the brand red
  const titleWords = hero.title.split(/\s+/);
  const titleLast = titleWords.pop();
  const { products, loading } = useProducts();
  // Featured products come from their own query: filtering the first page of
  // 24 products would almost never contain the ones labelled in the admin.
  const { products: featuredProducts, loading: loadingFeatured } = useProducts({ featuredOnly: true });
  const [supplierProducts, setSupplierProducts] = useState<SupplierProduct[]>([]);
  const [loadingSupplier, setLoadingSupplier] = useState(false);

  const visibleIds = [...products.slice(0, 8), ...featuredProducts.slice(0, 8)].map(p => p.id).join(',');

  useEffect(() => {
    if ((user?.role === 'proveedor' || user?.role === 'admin') && visibleIds) {
      const fetchSupplierPrices = async () => {
        setLoadingSupplier(true);
        const { data } = await supabase.rpc('get_supplier_products').in('id', visibleIds.split(','));
        if (data) setSupplierProducts(data);
        setLoadingSupplier(false);
      };
      void fetchSupplierPrices();
    }
  }, [user, visibleIds]);

  const withSupplierPrice = <T extends { id: string }>(list: T[]) => list.map(p => {
    const sp = supplierProducts.find(s => s.id === p.id);
    return { ...p, supplierPrice: sp?.price_proveedor };
  });

  const featured    = withSupplierPrice(featuredProducts.slice(0, 8));
  const newArrivals = withSupplierPrice(products.slice(0, 8));
  const isLoading   = loading || loadingSupplier;

  const productCards = (list: typeof newArrivals) => (
    <div className={wideGridClass}>
      {list.map((product) => (
        <ProductCard key={product.id} product={product} supplierPrice={product.supplierPrice} />
      ))}
    </div>
  );

  return (
    <>
      {/* ─── Hero: text on white and, up to the edge of the screen, the photo. It is a portrait crop near
             the centre, so the texts and logos printed on the sides of supplier images stay out ─── */}
      <section className="relative border-b border-divider">
        <figure className="hero-panel relative overflow-hidden aspect-[10/9] md:absolute md:inset-y-0 md:right-0 md:w-1/2 md:aspect-auto">
          {/* Waits for the photo chosen in the admin, so the default one does not flash first */}
          {!loadingHero && <img src={hero.image_url} alt="" fetchPriority="high" />}
          <figcaption className="glass hidden lg:flex items-center gap-4 absolute right-[max(2rem,calc(100%-44rem))] bottom-8 rounded-xl py-3.5 pl-4 pr-6">
            <span className="w-14 h-14 flex-shrink-0 rounded-full bg-[url(/logo-192.png)] bg-cover" aria-hidden="true" />
            <span className="text-sm leading-snug text-belia-charcoal">
              <span className="block text-base font-bold">La elección de los expertos</span>
              Todo lo que tu salón necesita en un solo lugar.
            </span>
          </figcaption>
        </figure>

        <div className="container-belia">
          <div className="md:w-1/2 md:pr-10 lg:pr-16 py-9 md:py-14 md:min-h-[clamp(32.5rem,calc(100svh-10.5rem),41.25rem)] flex flex-col justify-center">
            <p className="flex items-center gap-3 text-sm font-bold text-belia-red-700">
              <span aria-hidden="true" className="w-8 h-0.5 bg-belia-red" />
              {hero.badge}
            </p>
            <h1 className={`mt-4 ${hero.title.length > 45 ? 'text-title-lg lg:text-display' : 'text-hero'} font-extrabold text-belia-charcoal break-words`}>
              {titleWords.join(' ')} <span className="text-belia-red">{titleLast}</span>
            </h1>
            <p className="mt-5 lg:text-lg text-text-secondary leading-relaxed max-w-[32rem]">{hero.subtitle}</p>

            <div className="mt-8 flex flex-col sm:flex-row flex-wrap gap-3">
              <SmartLink to={hero.cta_url} className="btn-primary btn-lg">{hero.cta_text}</SmartLink>
              {!user && (
                <Link to="/proveedores" className="btn-secondary btn-lg">
                  ¿Eres profesional?
                  <Icon name="arrow_forward" className="text-[1.125rem]" />
                </Link>
              )}
            </div>

            <dl className="mt-10 flex divide-x divide-divider">
              {STATS.map(({ num, label }) => (
                <div key={label} className="flex flex-col-reverse px-6 lg:px-8 first:pl-0">
                  <dt className="text-sm text-text-secondary">{label}</dt>
                  <dd className="text-title font-extrabold tabular-nums text-belia-red">{num}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* ─── Trust signals ──────────────────────────────────── */}
      <section aria-label="Por qué comprar en Belia" className="border-b border-divider">
        <ul className="container-belia grid sm:grid-cols-3 py-3 sm:py-0 sm:divide-x divide-divider">
          {TRUST_SIGNALS.map(({ icon, text }) => (
            <li key={text} className="flex items-center sm:justify-center gap-3 py-2 sm:py-5 sm:px-4 text-sm font-medium text-belia-charcoal">
              <Icon name={icon} className="text-[1.5rem] text-belia-red" />
              {text}
            </li>
          ))}
        </ul>
      </section>

      {/* ─── Quick categories ───────────────────────────────── */}
      <nav aria-label="Categorías destacadas" className="container-belia pt-10 md:pt-14">
        <ul className="grid grid-cols-3 lg:grid-cols-6 gap-3 md:gap-4">
          {QUICK_CATS.map((cat) => (
            <li key={cat.label}>
              <Link
                to={`/categoria/${cat.slug}`}
                className="flex flex-col items-center justify-center gap-2.5 h-28 md:h-32 px-2 rounded-xl border border-divider bg-white text-belia-charcoal text-sm font-semibold text-center hover:border-belia-red hover:text-belia-red-700 transition-colors"
              >
                <Icon name={cat.icon} className="text-[2.125rem] text-belia-red" />
                {cat.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {/* ─── Promotions: carousel edited in /admin/content ──── */}
      {carousel?.slides && carousel.slides.length > 0 && <PromoCarousel slides={carousel.slides} />}

      {/* ─── Best sellers: chosen in the admin. Without any, customers do not see the section ─── */}
      {!loadingFeatured && featured.length > 0 && (
        <ProductSection title="Más Vendidos" subtitle="Curados por nuestros expertos en belleza" linkText="Ver todo el catálogo">
          {productCards(featured)}
        </ProductSection>
      )}
      {!loadingFeatured && featured.length === 0 && user?.role === 'admin' && (
        <p className="container-belia pt-10 text-sm text-text-meta">
          Solo tú ves este aviso: aún no hay destacados configurados. Márcalos desde el panel de administración para mostrar “Más Vendidos”.
        </p>
      )}

      {/* ─── New arrivals ───────────────────────────────────── */}
      <ProductSection title="Nuevos Ingresos" subtitle="Los productos más recientes de nuestro catálogo" linkText="Ver todos">
        {isLoading ? <ProductSkeletons count={8} gridClass={wideGridClass} /> : productCards(newArrivals)}
      </ProductSection>

      {/* ─── Professionals ──────────────────────────────────── */}
      {!user && (
        <section className="on-dark pro-band text-white">
          <div className="container-belia py-12 md:py-16 flex flex-col md:flex-row md:items-center justify-between gap-8">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold text-belia-coral mb-2">Para Profesionales</p>
              <h2 className="text-title-lg font-bold">¿Eres parte del mundo profesional de la belleza?</h2>
              <p className="mt-3 text-white/75 leading-relaxed">
                Obtén precios de mayoreo, pedidos al por mayor y atención personalizada para tu negocio.
              </p>
            </div>
            <Link to="/proveedores" className="btn-primary btn-lg flex-shrink-0">
              Solicitar acceso
              <Icon name="arrow_forward" />
            </Link>
          </div>
        </section>
      )}

      {/* ─── Hair colour help ───────────────────────────────── */}
      <section className="bg-belia-cream">
        <div className="container-belia py-12 md:py-14 flex flex-col lg:flex-row lg:items-center justify-between gap-6 lg:gap-10">
          <div className="max-w-xl">
            <h2 className="section-title">¿Buscas un tinte específico?</h2>
            <p className="text-text-secondary mt-2 leading-relaxed">
              Usa nuestro buscador de tonos o habla con un asesor para encontrar el color perfecto.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 flex-shrink-0">
            <Link to="/categoria/capilar-coloracion" className="btn-primary btn-lg">Buscar tintes</Link>
            <a
              href={whatsappUrl(business.whatsapp, 'Hola, me interesa un tinte y necesito orientación')}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary btn-lg"
            >
              <WhatsAppIcon />
              Contáctanos por WhatsApp
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
