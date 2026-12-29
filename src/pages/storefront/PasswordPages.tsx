import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { authErrorMessage } from '../../lib/authErrors';
import { useAuth } from '../../hooks/useAuth';
import { Alert, PageLoading } from '../../components/ui/Feedback';
import { Field } from '../../components/ui/Field';

const buttonClass = 'btn-primary w-full min-h-[3rem]';

function Card({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="min-h-[70vh] bg-belia-cream flex items-center justify-center py-12 px-4">
      <div className="card rounded-2xl max-w-[27.5rem] w-full p-6 sm:p-8">
        <h1 className="text-title font-bold text-belia-charcoal mb-1">{title}</h1>
        <p className="text-sm text-text-secondary mb-6">{subtitle}</p>
        {children}
      </div>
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
          <Alert kind="success">
            Si <strong>{email}</strong> tiene una cuenta, recibirás un correo con el enlace en unos minutos. Revisa también tu carpeta de spam.
          </Alert>
          <Link to="/login" className="btn-ghost w-full justify-center">Volver a iniciar sesión</Link>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {error && <Alert>{error}</Alert>}
          <Field label="Correo electrónico" icon="mail" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tucorreo@ejemplo.com" autoComplete="email" />
          <button type="submit" disabled={sending} className={buttonClass}>
            {sending ? 'Enviando…' : 'Enviar enlace'}
          </button>
          <Link to="/login" className="btn-ghost w-full justify-center">Volver</Link>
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

  if (loading) return <PageLoading />;

  if (!user) {
    return (
      <Card title="Enlace no válido" subtitle="El enlace expiró o ya se usó.">
        <Link to="/recuperar-contrasena" className={buttonClass}>Pedir un enlace nuevo</Link>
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
          <Alert kind="success">Listo, tu contraseña se actualizó.</Alert>
          <button onClick={() => navigate(user.role === 'admin' || user.adminNeedsPassword ? '/admin' : '/')} className={buttonClass}>Continuar</button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {error && <Alert>{error}</Alert>}
          {askCurrent && (
            <Field label="Contraseña actual" icon="lock" type="password" required value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
          )}
          <Field label="Nueva contraseña" icon="lock" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          <Field label="Confirmar contraseña" icon="lock" type="password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
          <button type="submit" disabled={saving} className={buttonClass}>
            {saving ? 'Guardando…' : 'Guardar contraseña'}
          </button>
        </form>
      )}
    </Card>
  );
}
