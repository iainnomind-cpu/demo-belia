import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { authErrorMessage } from '../../lib/authErrors';
import { useAuth } from '../../hooks/useAuth';

const inputClass =
  'w-full pl-10 pr-3 py-2.5 rounded-xl border border-divider focus:border-belia-red focus:ring-2 focus:ring-belia-red/20 outline-none text-sm transition-all';
const buttonClass =
  'w-full py-3 rounded-xl bg-belia-red text-white font-bold text-sm hover:bg-[#D9302A] transition-colors shadow-belia-sm disabled:opacity-50';

function Card({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="min-h-[70vh] bg-belia-cream flex items-center justify-center py-12 px-4">
      <div className="max-w-md w-full bg-white p-8 rounded-2xl shadow-lg border border-divider">
        <h1 className="text-2xl font-bold text-text-primary mb-1">{title}</h1>
        <p className="text-sm text-text-secondary mb-6">{subtitle}</p>
        {children}
      </div>
    </div>
  );
}

function IconInput({ icon, ...props }: { icon: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="relative">
      <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-text-meta text-[18px]">{icon}</span>
      <input {...props} className={inputClass} />
    </div>
  );
}

/** /recuperar-contrasena — sends the "reset your password" email */
export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setError(null);
    // The URL must be allowed in Supabase → Authentication → URL Configuration → Redirect URLs
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/nueva-contrasena`,
    });
    setSending(false);
    // Supabase answers the same for registered and unknown emails, so this does not reveal who has an account
    if (err) setError('No se pudo enviar el correo. Intenta de nuevo en unos minutos.');
    else setSent(true);
  };

  return (
    <Card title="Recuperar contraseña" subtitle="Te enviaremos un enlace para crear una nueva contraseña.">
      {sent ? (
        <div className="space-y-4">
          <p className="text-sm text-text-primary bg-success-container rounded-xl p-4">
            Si <strong>{email}</strong> tiene una cuenta, recibirás un correo con el enlace en unos minutos. Revisa también tu carpeta de spam.
          </p>
          <Link to="/login" className="block text-center text-sm text-belia-red font-semibold hover:underline">Volver a iniciar sesión</Link>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {error && <p className="text-sm text-error bg-error/10 rounded-xl p-3">{error}</p>}
          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">Correo electrónico</label>
            <IconInput icon="mail" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tucorreo@ejemplo.com" autoComplete="email" />
          </div>
          <button type="submit" disabled={sending} className={buttonClass}>
            {sending ? 'Enviando…' : 'Enviar enlace'}
          </button>
          <Link to="/login" className="block text-center text-sm text-text-meta hover:text-belia-red">Volver</Link>
        </form>
      )}
    </Card>
  );
}

/**
 * /nueva-contrasena — reached from the recovery email (Supabase signs the user in
 * from the link) or from "Cambiar contraseña" in the account menu.
 */
export function NewPasswordPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  // Asked only if Supabase demands it (Authentication → "require current password")
  const [askCurrent, setAskCurrent] = useState(false);
  const [current, setCurrent] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="animate-spin h-10 w-10 border-t-4 border-belia-red rounded-full" />
      </div>
    );
  }

  if (!user) {
    return (
      <Card title="Enlace no válido" subtitle="El enlace expiró o ya se usó.">
        <Link to="/recuperar-contrasena" className={`${buttonClass} block text-center`}>Pedir un enlace nuevo</Link>
      </Card>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError('La contraseña debe tener al menos 8 caracteres.');
    if (password !== confirm) return setError('Las contraseñas no coinciden.');
    setSaving(true);
    const { error: err } = await supabase.auth.updateUser({ password, ...(askCurrent ? { current_password: current } : {}) });
    setSaving(false);
    if (err?.code === 'current_password_required') {
      setAskCurrent(true);
      return setError('Escribe también tu contraseña actual.');
    }
    if (err) return setError(authErrorMessage(err));
    setDone(true);
  };

  return (
    <Card title="Nueva contraseña" subtitle={`Cuenta: ${user.email}`}>
      {done ? (
        <div className="space-y-4">
          <p className="text-sm text-text-primary bg-success-container rounded-xl p-4">Listo, tu contraseña se actualizó.</p>
          <button onClick={() => navigate(user.role === 'admin' || user.adminNeedsPassword ? '/admin' : '/')} className={buttonClass}>Continuar</button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {error && <p className="text-sm text-error bg-error/10 rounded-xl p-3">{error}</p>}
          {askCurrent && (
            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1">Contraseña actual</label>
              <IconInput icon="lock" type="password" required value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">Nueva contraseña</label>
            <IconInput icon="lock" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          </div>
          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1">Confirmar contraseña</label>
            <IconInput icon="lock" type="password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
          </div>
          <button type="submit" disabled={saving} className={buttonClass}>
            {saving ? 'Guardando…' : 'Guardar contraseña'}
          </button>
        </form>
      )}
    </Card>
  );
}
