import { useEffect } from 'react';
import { Outlet, useLocation, useNavigationType } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { Header } from './Header';
import { CartSidebar } from '../cart/CartSidebar';
import { Footer } from './Footer';
import { AuthErrorBanner } from '../auth/AuthErrorBanner';
import { useCartSync } from '../../hooks/useCartSync';

/**
 * StorefrontLayout — Wraps all public storefront pages: header, footer and cart panel.
 */
export function StorefrontLayout() {
  useCartSync();
  const { pathname, search, hash } = useLocation();
  const navigationType = useNavigationType();

  // A new page starts at the top; Back/Forward keep the position the browser restores
  useEffect(() => {
    if (navigationType === 'PUSH' && !hash) window.scrollTo(0, 0);
  }, [pathname, search, hash, navigationType]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="storefront min-h-screen flex flex-col bg-white">
        <a href="#contenido" className="btn-primary fixed left-4 top-3 z-[100] -translate-y-20 focus:translate-y-0">
          Saltar al contenido
        </a>
        <Header />
        <AuthErrorBanner />
        <main id="contenido" tabIndex={-1} className="flex-1 focus:outline-none">
          <Outlet />
        </main>
        <Footer />
        <CartSidebar />
      </div>
    </MotionConfig>
  );
}
