import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../hooks/useAuth';
import { useDialog } from '../../hooks/useDialog';
import { Icon } from '../ui/Icon';
import { AuthViews, type AuthView } from './AuthViews';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * AuthModal — Modal de autenticación emergente.
 * Aparece al hacer clic en "Mi cuenta" en el Header o en el MobileMenu.
 * Flujos: Google OAuth · Facebook OAuth · Email + contraseña · Crear cuenta
 * Nota: Google y Facebook requieren configuración en Supabase Dashboard.
 */
export function AuthModal({ isOpen, onClose }: AuthModalProps) {
  const { signIn, signUp, signInWithOAuth } = useAuth();
  const [view, setView] = useState<AuthView>('options');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resetState = () => {
    setView('options');
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setError('');
    setSuccessMsg('');
    setIsSubmitting(false);
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleOAuth = async (provider: 'google' | 'facebook') => {
    setError('');
    setIsSubmitting(true);
    const { error: err } = await signInWithOAuth(provider);
    if (err) {
      setError(err);
      setIsSubmitting(false);
    }
    // Si no hay error, Supabase redirige al proveedor OAuth — el modal se cierra solo.
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);
    const { error: err } = await signIn(email, password);
    if (err) {
      setError(err);
      setIsSubmitting(false);
    } else {
      handleClose();
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    if (password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }
    setIsSubmitting(true);
    const { error: err } = await signUp(email, password);
    if (err) {
      setError(err);
      setIsSubmitting(false);
    } else {
      setSuccessMsg('¡Cuenta creada! Revisa tu correo para confirmar tu registro.');
      setIsSubmitting(false);
    }
  };

  const panelRef = useDialog<HTMLDivElement>(isOpen, handleClose);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            key="auth-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-belia-charcoal/50 z-[80]"
            onClick={handleClose}
          />

          {/* Centered by a flex wrapper: the animation sets `transform`, which would drop translate-based centering */}
          <div key="auth-modal-wrapper" className="fixed inset-0 z-[90] flex items-center justify-center p-4 pointer-events-none">
            <motion.div
              key="auth-modal"
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="auth-title"
              tabIndex={-1}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
              className="relative w-full max-w-[26.25rem] max-h-full overflow-y-auto rounded-2xl bg-white shadow-belia-xl pointer-events-auto p-6 sm:p-8 focus:outline-none"
            >
              <button onClick={handleClose} className="btn-icon absolute top-3 right-3" aria-label="Cerrar">
                <Icon name="close" className="text-[1.5rem]" />
              </button>

              <div className="text-center mb-6">
                <img src="/logo-192.png" alt="Belia" width={56} height={56} className="h-14 w-14 mx-auto mb-4" />
                <h2 id="auth-title" className="text-title font-bold text-belia-charcoal">
                  {view === 'options' && 'Accede con tu cuenta'}
                  {view === 'login'   && 'Inicia sesión'}
                  {view === 'register' && 'Crear cuenta'}
                </h2>
                <p className="text-sm text-text-secondary mt-1">
                  {view === 'options'  && 'Accede con tu cuenta y gestiona tus pedidos.'}
                  {view === 'login'    && 'Ingresa tus datos para continuar.'}
                  {view === 'register' && 'Regístrate para empezar a comprar.'}
                </p>
              </div>

              <AuthViews
                view={view}
                onViewChange={(v) => { setError(''); setView(v); }}
                email={email}
                onEmailChange={setEmail}
                password={password}
                onPasswordChange={setPassword}
                confirmPassword={confirmPassword}
                onConfirmPasswordChange={setConfirmPassword}
                error={error}
                successMsg={successMsg}
                isSubmitting={isSubmitting}
                onOAuth={(provider) => void handleOAuth(provider)}
                onLogin={(e) => void handleLogin(e)}
                onRegister={(e) => void handleRegister(e)}
              />

              {successMsg && <button onClick={handleClose} className="btn-primary w-full mt-4">Cerrar</button>}
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}
