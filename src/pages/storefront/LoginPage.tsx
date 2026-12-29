import { useState } from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { usePageTitle } from '../../hooks/usePageTitle';
import { AuthViews, type AuthView } from '../../components/auth/AuthViews';
import { Icon } from '../../components/ui/Icon';

export function LoginPage() {
  usePageTitle('Iniciar sesión');
  const { user, signIn, signUp, signInWithOAuth, loading } = useAuth();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  // Destination after login: router state (normal redirect) or ?next= (survives the OAuth round trip)
  const nextParam = searchParams.get('next');
  const requestedFrom = (location.state as { from?: string })?.from
    ?? (nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : null);
  const [view, setView] = useState<AuthView>(requestedFrom?.startsWith('/admin') ? 'login' : 'options'); // The panel needs a password
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Redirect if already logged in
  if (user && !loading) {
    if (user.role === 'admin') return <Navigate to={requestedFrom ?? '/admin'} replace />;
    // Non-admins asking for /admin still go there: AdminRoute explains why they can't enter
    return <Navigate to={requestedFrom ?? '/'} replace />;
  }

  const handleOAuth = async (provider: 'google' | 'facebook') => {
    setAuthError('');
    setIsSubmitting(true);
    // Come back to /login so the redirect above sends the user to the right page
    const { error } = await signInWithOAuth(provider, `/login${requestedFrom ? `?next=${encodeURIComponent(requestedFrom)}` : ''}`);
    if (error) { setAuthError(error); setIsSubmitting(false); }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setIsSubmitting(true);
    const { error } = await signIn(email, password);
    if (error) { setAuthError(error); setIsSubmitting(false); }
    // On success, user state updates and redirect triggers above
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (password !== confirmPassword) {
      setAuthError('Las contraseñas no coinciden.');
      return;
    }
    if (password.length < 8) {
      setAuthError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }
    setIsSubmitting(true);
    const { error } = await signUp(email, password);
    if (error) {
      setAuthError(error);
      setIsSubmitting(false);
    } else {
      setSuccessMsg('¡Cuenta creada! Revisa tu correo para confirmar tu registro.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-belia-cream min-h-[70vh] flex flex-col items-center justify-center px-4 py-12 md:py-16">
      <div className="card w-full max-w-[27.5rem] rounded-2xl p-6 sm:p-8">
        <div className="text-center mb-6">
          <img src="/logo-192.png" alt="Belia" width={56} height={56} className="h-14 w-14 mx-auto mb-4" />
          <h1 className="text-title font-bold text-belia-charcoal">
            {view === 'options'  && 'Accede con tu cuenta y gestiona tus pedidos.'}
            {view === 'login'    && 'Inicia sesión en Belia'}
            {view === 'register' && 'Crea tu cuenta en Belia'}
          </h1>
        </div>

        <AuthViews
          view={view}
          onViewChange={(v) => { setAuthError(''); setView(v); }}
          email={email}
          onEmailChange={setEmail}
          password={password}
          onPasswordChange={setPassword}
          confirmPassword={confirmPassword}
          onConfirmPasswordChange={setConfirmPassword}
          error={authError}
          successMsg={successMsg}
          isSubmitting={isSubmitting || loading}
          onOAuth={(provider) => void handleOAuth(provider)}
          onLogin={(e) => void handleLogin(e)}
          onRegister={(e) => void handleRegister(e)}
        />
      </div>

      <a href="/" className="btn-ghost mt-4">
        <Icon name="arrow_back" className="text-[1.125rem]" />
        Volver a la tienda
      </a>
    </div>
  );
}
