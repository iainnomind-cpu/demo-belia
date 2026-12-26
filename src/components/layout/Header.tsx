import { useState, useRef, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useCategories } from '../../hooks/useCategories';
import { useCartStore } from '../../store/cartStore';
import { useAuth } from '../../hooks/useAuth';
import { Icon } from '../ui/Icon';
import { MobileMenu } from './MobileMenu';
import { AuthModal } from '../auth/AuthModal';

function SearchForm({ value, onChange, onSubmit, className = '' }: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  className?: string;
}) {
  return (
    <form role="search" onSubmit={onSubmit} className={`relative ${className}`}>
      <input
        className="field !rounded-full !min-h-[44px] !py-2 !pl-5 !pr-12 bg-surface-container-low !border-divider focus:bg-white focus:!border-belia-red-700"
        placeholder="Buscar productos, marcas o tonos..."
        aria-label="Buscar productos, marcas o tonos"
        type="text"
        enterKeyHint="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <button type="submit" aria-label="Buscar" className="btn-icon absolute right-0 top-0 text-belia-red-700">
        <Icon name="search" className="text-[22px]" />
      </button>
    </form>
  );
}

/** Escape closes the open menu and leaves the focus on the button that opened it, not lost on the page */
function closeOnEscape(e: React.KeyboardEvent<HTMLElement>, close: () => void) {
  if (e.key !== 'Escape') return;
  e.currentTarget.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus();
  close();
}

const accountItem = 'w-full flex items-center gap-3 px-4 py-2.5 text-sm text-belia-charcoal hover:bg-belia-blush hover:text-belia-red-700 transition-colors';

/**
 * Header — logo, search, account and cart; below, the categories with a dropdown each.
 * - Desktop: the dropdown opens on hover, or with the arrow button when using the keyboard
 * - Mobile: side menu, and the search box always visible
 * - Rule: at most 3 clicks to a product (home → category → product = 2 from here)
 */
export function Header() {
  const { categoryTree, loading } = useCategories();
  const { items, setIsCartOpen } = useCartStore();
  const { user, signOut } = useAuth();
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isScrolled, setIsScrolled] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const hideTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cartItemCount = items.reduce((sum, item) => sum + item.quantity, 0);

  // The header gets a soft shadow once the page scrolls under it
  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      void navigate(`/categoria/todos?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const openCategory = (catId: string) => {
    if (hideTimeout.current) clearTimeout(hideTimeout.current);
    setActiveCategory(catId);
  };

  // Short delay, so crossing the gap between the link and the panel does not close it
  const closeCategorySoon = () => {
    hideTimeout.current = setTimeout(() => setActiveCategory(null), 120);
  };

  const search = { value: searchQuery, onChange: setSearchQuery, onSubmit: handleSearch };
  const navLink = 'inline-flex items-center h-12 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors';

  return (
    <>
      <p className="bg-belia-blush text-belia-charcoal text-center py-2 px-4 text-xs font-medium">
        100% Marcas Originales <span aria-hidden="true" className="text-belia-red-600 mx-1">·</span> Profesionales de la belleza
      </p>

      <header className={`sticky top-0 z-50 bg-white border-b border-divider transition-shadow duration-300 ${isScrolled ? 'shadow-belia-md' : ''}`}>
        <div className="container-belia flex items-center gap-2 md:gap-8 h-16 md:h-[76px]">
          <button className="btn-icon md:hidden -ml-2.5" onClick={() => setIsMobileMenuOpen(true)} aria-label="Abrir menú" aria-haspopup="dialog">
            <Icon name="menu" className="text-[24px]" />
          </button>

          <Link to="/" aria-label="Belia — Inicio" className="flex-shrink-0 mx-auto md:mx-0 rounded-full">
            <img src="/logo-192.png" alt="Belia" width={56} height={56} className="h-12 w-12 md:h-14 md:w-14" />
          </Link>

          <SearchForm {...search} className="hidden md:block flex-1 max-w-xl" />

          <div className="flex items-center gap-1 md:ml-auto">
            <Link to="/proveedores" className="hidden lg:inline-flex items-center gap-2 h-11 px-3 rounded-full text-sm font-semibold text-belia-charcoal hover:bg-belia-blush hover:text-belia-red-700 transition-colors">
              <Icon name="storefront" />
              Profesionales
            </Link>

            {user ? (
              <div
                className="relative hidden md:block"
                onBlur={(e) => {
                  // Closes when the focus leaves the menu. The delay lets a click on a link finish first.
                  if (!e.currentTarget.contains(e.relatedTarget)) setTimeout(() => setIsAccountMenuOpen(false), 150);
                }}
                onKeyDown={(e) => closeOnEscape(e, () => setIsAccountMenuOpen(false))}
              >
                <button
                  onClick={() => setIsAccountMenuOpen(o => !o)}
                  className="flex items-center gap-2 h-11 px-3 rounded-full text-sm font-semibold text-belia-charcoal hover:bg-belia-blush hover:text-belia-red-700 transition-colors"
                  aria-expanded={isAccountMenuOpen}
                  aria-label="Mi cuenta"
                >
                  <Icon name="person" className="text-[22px]" />
                  <span className="hidden lg:inline">Mi cuenta</span>
                  <Icon name="expand_more" className="text-[18px]" />
                </button>
                {isAccountMenuOpen && (
                  <div className="absolute right-0 top-full mt-2 w-64 bg-white rounded-xl border border-divider shadow-belia-lg py-2 z-50">
                    <p className="px-4 pt-1 pb-3 mb-2 text-xs text-text-meta truncate border-b border-divider">{user.email}</p>
                    <Link to="/mis-pedidos" onClick={() => setIsAccountMenuOpen(false)} className={accountItem}><Icon name="receipt_long" />Mis pedidos</Link>
                    <Link to="/nueva-contrasena" onClick={() => setIsAccountMenuOpen(false)} className={accountItem}><Icon name="key" />Cambiar contraseña</Link>
                    {user.role === 'admin' && (
                      <Link to="/admin" className={accountItem}><Icon name="admin_panel_settings" />Panel de administración</Link>
                    )}
                    <button onClick={() => void signOut()} className={accountItem}><Icon name="logout" />Cerrar sesión</button>
                  </div>
                )}
              </div>
            ) : (
              <button
                onClick={() => setIsAuthModalOpen(true)}
                aria-label="Mi cuenta"
                className="hidden md:flex items-center gap-2 h-11 px-3 rounded-full text-sm font-semibold text-belia-charcoal hover:bg-belia-blush hover:text-belia-red-700 transition-colors"
              >
                <Icon name="person" className="text-[22px]" />
                <span className="hidden lg:inline">Mi cuenta</span>
              </button>
            )}

            <button
              onClick={() => setIsCartOpen(true)}
              className="btn-icon relative -mr-2.5 md:mr-0"
              aria-label={`Carrito: ${cartItemCount} ${cartItemCount === 1 ? 'producto' : 'productos'}`}
              aria-haspopup="dialog"
            >
              <Icon name="shopping_bag" className="text-[24px]" />
              {cartItemCount > 0 && (
                <span className="absolute top-0.5 right-0 bg-belia-red-600 text-white text-[11px] font-bold min-w-[20px] h-5 px-1 rounded-full flex items-center justify-center tabular-nums" aria-hidden="true">
                  {cartItemCount > 9 ? '9+' : cartItemCount}
                </span>
              )}
            </button>
          </div>
        </div>

        <div className="md:hidden container-belia pb-3">
          <SearchForm {...search} />
        </div>

        {/* ─── Categories ────────────────────────────────────────── */}
        <nav aria-label="Categorías" className="hidden md:block border-t border-divider h-[49px]">
          {!loading && categoryTree.length > 0 && (
            <ul className="container-belia flex items-center gap-7">
              <li>
                <Link to="/categoria/todos" className={`${navLink} border-transparent text-belia-charcoal hover:text-belia-red-700 hover:border-belia-red`}>
                  Ver todo
                </Link>
              </li>

              {categoryTree.map((cat) => {
                const isOpen = activeCategory === cat.id;
                const isCurrent = [cat, ...cat.children].some((c) => pathname === `/categoria/${c.slug}`);
                return (
                  <li
                    key={cat.id}
                    className="relative flex items-center"
                    onMouseEnter={() => openCategory(cat.id)}
                    onMouseLeave={closeCategorySoon}
                    onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setActiveCategory(null); }}
                    onKeyDown={(e) => closeOnEscape(e, () => setActiveCategory(null))}
                  >
                    <Link
                      to={`/categoria/${cat.slug}`}
                      onClick={() => setActiveCategory(null)}
                      aria-current={pathname === `/categoria/${cat.slug}` ? 'page' : undefined}
                      className={`${navLink} ${isOpen || isCurrent ? 'text-belia-red-700 border-belia-red' : 'text-belia-charcoal border-transparent'}`}
                    >
                      {cat.name}
                    </Link>
                    {cat.children.length > 0 && (
                      <button
                        onClick={() => setActiveCategory(isOpen ? null : cat.id)}
                        aria-expanded={isOpen}
                        aria-label={`Ver subcategorías de ${cat.name}`}
                        className="flex items-center justify-center w-6 h-6 rounded text-text-meta"
                      >
                        <Icon name="expand_more" className={`text-[18px] transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
                      </button>
                    )}

                    <AnimatePresence>
                      {isOpen && cat.children.length > 0 && (
                        <motion.div
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.15 }}
                          className={`absolute -left-4 top-full bg-white rounded-b-xl border border-divider shadow-belia-lg p-2 z-40 ${cat.children.length > 8 ? 'w-[480px]' : 'w-72'}`}
                        >
                          <ul className={cat.children.length > 8 ? 'grid grid-cols-2' : ''}>
                            {cat.children.map((sub) => (
                              <li key={sub.id}>
                                <Link
                                  to={`/categoria/${sub.slug}`}
                                  onClick={() => setActiveCategory(null)}
                                  className="block px-3 py-2.5 rounded-lg text-sm text-belia-charcoal hover:text-belia-red-700 hover:bg-belia-blush transition-colors"
                                >
                                  {sub.name}
                                </Link>
                              </li>
                            ))}
                          </ul>
                          <Link
                            to={`/categoria/${cat.slug}`}
                            onClick={() => setActiveCategory(null)}
                            className="flex items-center justify-between gap-2 mt-2 px-3 py-3 border-t border-divider text-sm font-semibold text-belia-red-700 hover:underline underline-offset-4"
                          >
                            Ver todo en {cat.name}
                            <Icon name="arrow_forward" className="text-[18px]" />
                          </Link>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </li>
                );
              })}

              <li className="ml-auto">
                <Link to="/categoria/todos?promo=true" className={`${navLink} gap-1.5 border-transparent text-belia-red-700 hover:border-belia-red`}>
                  <Icon name="sell" className="text-[18px]" />
                  Ofertas
                </Link>
              </li>
            </ul>
          )}
        </nav>
      </header>

      <MobileMenu
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
        categoryTree={categoryTree}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        isLoggedIn={!!user}
      />

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
      />
    </>
  );
}
