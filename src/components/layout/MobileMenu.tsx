import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import type { Category } from '../../types/database';
import { useAuth } from '../../hooks/useAuth';
import { useDialog } from '../../hooks/useDialog';
import { Icon } from '../ui/Icon';

interface CategoryTree extends Category {
  children: Category[];
}

interface MobileMenuProps {
  isOpen: boolean;
  onClose: () => void;
  categoryTree: CategoryTree[];
  onOpenAuth: () => void;
  isLoggedIn?: boolean;
}

const actionRow = 'w-full flex items-center gap-3 min-h-[3rem] px-5 text-left font-medium text-belia-charcoal hover:text-belia-red-700 hover:bg-belia-cream transition-colors';

/** MobileMenu — Side menu for small screens: categories with their subcategories, offers and account. */
export function MobileMenu({ isOpen, onClose, categoryTree, onOpenAuth, isLoggedIn }: MobileMenuProps) {
  const { signOut } = useAuth();
  const panelRef = useDialog<HTMLElement>(isOpen, onClose);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-belia-charcoal/50 z-[60]"
            onClick={onClose}
          />

          <motion.aside
            key="panel"
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Menú"
            tabIndex={-1}
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
            className="fixed left-0 top-0 h-[100dvh] w-[88vw] max-w-[22.5rem] bg-white z-[70] flex flex-col shadow-belia-xl focus:outline-none"
          >
            <div className="flex items-center justify-between h-16 pl-5 pr-3 border-b border-divider flex-shrink-0">
              <Link to="/" onClick={onClose} className="rounded-full" aria-label="Belia — Inicio">
                <img src="/logo-192.png" alt="Belia" width={44} height={44} className="h-11 w-11" />
              </Link>
              <button onClick={onClose} className="btn-icon" aria-label="Cerrar menú">
                <Icon name="close" className="text-[1.5rem]" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain pb-6">
              <nav aria-label="Categorías">
                {categoryTree.map((cat) => (
                  <div key={cat.id} className="border-b border-divider py-2">
                    <Link
                      to={`/categoria/${cat.slug}`}
                      onClick={onClose}
                      className="flex items-center justify-between min-h-[3rem] px-5 font-semibold text-belia-charcoal hover:text-belia-red-700"
                    >
                      {cat.name}
                      <Icon name="chevron_right" className="text-text-meta text-[1.25rem]" />
                    </Link>
                    {cat.children.map((sub) => (
                      <Link
                        key={sub.id}
                        to={`/categoria/${sub.slug}`}
                        onClick={onClose}
                        className="flex items-center min-h-[2.75rem] pl-8 pr-5 text-text-secondary hover:text-belia-red-700"
                      >
                        {sub.name}
                      </Link>
                    ))}
                  </div>
                ))}
              </nav>

              <Link
                to="/categoria/todos?promo=true"
                onClick={onClose}
                className="flex items-center gap-3 min-h-[3.25rem] px-5 font-semibold text-belia-red-700 border-b border-divider bg-belia-cream"
              >
                <Icon name="sell" />
                Ofertas Especiales
              </Link>

              <div className="py-2">
                {isLoggedIn ? (
                  <Link to="/mis-pedidos" onClick={onClose} className={actionRow}><Icon name="receipt_long" />Mis pedidos</Link>
                ) : (
                  <button onClick={() => { onClose(); onOpenAuth(); }} className={actionRow}><Icon name="person" />Mi Cuenta</button>
                )}
                <Link to="/proveedores" onClick={onClose} className={actionRow}><Icon name="storefront" />Profesionales</Link>
                {isLoggedIn && (
                  <>
                    <Link to="/nueva-contrasena" onClick={onClose} className={actionRow}><Icon name="key" />Cambiar contraseña</Link>
                    <button onClick={() => { onClose(); void signOut(); }} className={actionRow}><Icon name="logout" />Cerrar sesión</button>
                  </>
                )}
              </div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
