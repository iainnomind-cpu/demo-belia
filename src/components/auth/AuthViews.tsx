import type { FormEvent } from 'react';
import { FacebookIcon, GoogleIcon } from '../ui/BrandIcons';
import { Alert } from '../ui/Feedback';
import { Field } from '../ui/Field';
import { Icon } from '../ui/Icon';

export type AuthView = 'options' | 'login' | 'register';

interface AuthViewsProps {
  view: AuthView;
  onViewChange: (view: AuthView) => void;
  email: string;
  onEmailChange: (value: string) => void;
  password: string;
  onPasswordChange: (value: string) => void;
  confirmPassword: string;
  onConfirmPasswordChange: (value: string) => void;
  error: string;
  successMsg: string;
  isSubmitting: boolean;
  onOAuth: (provider: 'google' | 'facebook') => void;
  onLogin: (e: FormEvent) => void;
  onRegister: (e: FormEvent) => void;
}

/** What the login page and the "Mi cuenta" modal show. Only the look: each one keeps its own sign-in logic. */
export function AuthViews(p: AuthViewsProps) {
  const back = (
    <button type="button" onClick={() => p.onViewChange('options')} className="inline-flex items-center gap-1.5 min-h-[2.75rem] text-sm font-medium text-text-secondary hover:text-belia-red-700">
      <Icon name="arrow_back" className="text-[1.125rem]" />
      Volver
    </button>
  );
  const emailField = (
    <Field label="Correo electrónico" icon="mail" type="email" required autoComplete="email" value={p.email}
      onChange={(e) => p.onEmailChange(e.target.value)} placeholder="tucorreo@ejemplo.com" />
  );

  return (
    <div className="space-y-4">
      {p.error && <Alert>{p.error}</Alert>}
      {p.successMsg && <Alert kind="success">{p.successMsg}</Alert>}

      {p.view === 'options' && !p.successMsg && (
        <>
          <button onClick={() => p.onOAuth('google')} disabled={p.isSubmitting} className="btn-secondary w-full min-h-[3rem]">
            <GoogleIcon />
            Continuar con Google
          </button>
          <button onClick={() => p.onOAuth('facebook')} disabled={p.isSubmitting} className="btn-secondary w-full min-h-[3rem]">
            <FacebookIcon fill="#1877F2" />
            Continuar con Facebook
          </button>

          <div className="flex items-center gap-3 text-sm text-text-meta" aria-hidden="true">
            <span className="flex-1 h-px bg-divider" />
            o
            <span className="flex-1 h-px bg-divider" />
          </div>

          <button onClick={() => p.onViewChange('login')} className="btn-primary w-full min-h-[3rem]">
            <Icon name="mail" />
            Entrar con e-mail y contraseña
          </button>
          <p className="text-center text-sm text-text-secondary pt-1">
            ¿No tienes cuenta?{' '}
            <button onClick={() => p.onViewChange('register')} className="link py-2">Crear cuenta</button>
          </p>
        </>
      )}

      {p.view === 'login' && !p.successMsg && (
        <form onSubmit={p.onLogin} className="space-y-4">
          {emailField}
          <Field label="Contraseña" icon="lock" type="password" required autoComplete="current-password" value={p.password}
            onChange={(e) => p.onPasswordChange(e.target.value)} />
          <a href="/recuperar-contrasena" className="link inline-block text-sm">¿Olvidaste tu contraseña?</a>
          <button type="submit" disabled={p.isSubmitting} className="btn-primary w-full min-h-[3rem]">
            {p.isSubmitting ? 'Iniciando sesión…' : 'Iniciar sesión'}
          </button>
          <div className="flex items-center justify-between">
            {back}
            <button type="button" onClick={() => p.onViewChange('register')} className="btn-ghost">Crear cuenta</button>
          </div>
        </form>
      )}

      {p.view === 'register' && !p.successMsg && (
        <form onSubmit={p.onRegister} className="space-y-4">
          {emailField}
          <Field label="Contraseña" icon="lock" type="password" required autoComplete="new-password" hint="Mínimo 8 caracteres" value={p.password}
            onChange={(e) => p.onPasswordChange(e.target.value)} />
          <Field label="Confirmar contraseña" icon="lock" type="password" required autoComplete="new-password" value={p.confirmPassword}
            onChange={(e) => p.onConfirmPasswordChange(e.target.value)} />
          <button type="submit" disabled={p.isSubmitting} className="btn-primary w-full min-h-[3rem]">
            {p.isSubmitting ? 'Creando cuenta…' : 'Crear cuenta'}
          </button>
          {back}
        </form>
      )}
    </div>
  );
}
