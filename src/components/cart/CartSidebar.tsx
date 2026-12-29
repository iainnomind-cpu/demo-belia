import { motion, AnimatePresence } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import { useCartStore } from '../../store/cartStore';
import { useDialog } from '../../hooks/useDialog';
import { cartItemPrice, formatPrice } from '../../lib/pricing';
import { ProductImage } from '../catalog/ProductImage';
import { EmptyState } from '../ui/Feedback';
import { Icon } from '../ui/Icon';
import { QuantityStepper } from '../ui/QuantityStepper';

export function CartSidebar() {
  const { isCartOpen, setIsCartOpen, items, updateQuantity, removeFromCart } = useCartStore();
  const navigate = useNavigate();
  const close = () => setIsCartOpen(false);
  const panelRef = useDialog<HTMLDivElement>(isCartOpen, close);

  const total = items.reduce((sum, item) => {
    return sum + (cartItemPrice(item) * item.quantity);
  }, 0);

  const handleCheckout = () => {
    setIsCartOpen(false);
    navigate('/checkout');
  };

  return (
    <AnimatePresence>
      {isCartOpen && (
        <>
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={close}
            className="fixed inset-0 bg-belia-charcoal/50 z-[60]"
          />
          <motion.div
            key="panel"
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-title"
            tabIndex={-1}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
            className="fixed top-0 right-0 h-[100dvh] w-full max-w-md bg-white shadow-belia-xl z-[70] flex flex-col focus:outline-none"
          >
            <div className="h-16 pl-5 pr-3 border-b border-divider flex items-center justify-between flex-shrink-0">
              <h2 id="cart-title" className="text-title-sm font-bold text-belia-charcoal">Tu Carrito</h2>
              <button onClick={close} aria-label="Cerrar carrito" className="btn-icon">
                <Icon name="close" className="text-[1.5rem]" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain px-5">
              {items.length === 0 ? (
                <EmptyState as="p" icon="shopping_bag" title="Tu carrito está vacío" className="h-full">
                  <Link to="/categoria/todos" onClick={close} className="btn-primary">Ver todos los productos</Link>
                </EmptyState>
              ) : (
                <ul>
                  {items.map(item => (
                    <li key={item.product_id} className="flex gap-4 py-5 border-b border-divider last:border-0">
                      <div className="w-20 h-20 bg-belia-cream rounded-lg flex-shrink-0 p-2">
                        <ProductImage
                          src={item.image_url}
                          alt=""
                          width={384}
                          className="w-full h-full object-contain mix-blend-multiply"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start gap-1">
                          <p className="flex-1 text-sm font-medium leading-snug text-belia-charcoal line-clamp-3">{item.name}</p>
                          <button
                            onClick={() => removeFromCart(item.product_id)}
                            aria-label={`Eliminar ${item.name}`}
                            className="btn-icon -mt-3 -mr-3 text-text-meta"
                          >
                            <Icon name="delete" />
                          </button>
                        </div>
                        {!!item.price_proveedor && (
                          <p className="text-xs text-success-green font-semibold mt-1">Precio Especial B2B</p>
                        )}
                        <div className="mt-2 flex items-center justify-between gap-3">
                          <QuantityStepper
                            size="sm"
                            value={item.quantity}
                            max={item.stock}
                            onChange={(delta) => updateQuantity(item.product_id, delta)}
                            label={item.name}
                          />
                          <p className="text-right tabular-nums">
                            <span className="block font-bold text-belia-charcoal">{formatPrice(cartItemPrice(item) * item.quantity)}</span>
                            {item.quantity > 1 && <span className="block text-xs text-text-meta">{formatPrice(cartItemPrice(item))} c/u</span>}
                          </p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {items.length > 0 && (
              <div className="border-t border-divider p-5 flex-shrink-0">
                <div className="flex items-baseline justify-between">
                  <span className="font-medium text-text-secondary">Subtotal</span>
                  <span className="text-title-sm font-bold tabular-nums text-belia-charcoal">{formatPrice(total)}</span>
                </div>
                <p className="text-xs text-text-meta mt-1 mb-4">Envío calculado al finalizar compra</p>
                <button onClick={handleCheckout} className="btn-primary btn-lg w-full">
                  Ir al Checkout
                </button>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
