import { Outlet } from 'react-router-dom';
import { Header } from './Header';
import { CartSidebar } from '../cart/CartSidebar';
import { Footer } from './Footer';
import { AuthErrorBanner } from '../auth/AuthErrorBanner';
import { useCartSync } from '../../hooks/useCartSync';

/**
 * StorefrontLayout — Wraps all public storefront pages.
 * Includes the dynamic Header with mega-menu and the CartSidebar.
 */
export function StorefrontLayout() {
  useCartSync();
  return (
    <div className="min-h-screen bg-surface-bright">
      <Header />
      <AuthErrorBanner />
      <main>
        <Outlet />
      </main>
      <Footer />
      <CartSidebar />
    </div>
  );
}
