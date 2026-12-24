/** Supabase answers in English: what the customer reads instead, by error code */
const MESSAGES: Record<string, string> = {
  invalid_credentials: 'El correo o la contraseña no son correctos.',
  email_not_confirmed: 'Falta confirmar tu correo. Abre el enlace que te enviamos (revisa también el correo no deseado).',
  user_already_exists: 'Ya existe una cuenta con ese correo. Inicia sesión o recupera tu contraseña.',
  email_exists: 'Ya existe una cuenta con ese correo. Inicia sesión o recupera tu contraseña.',
  email_address_invalid: 'Ese correo no es válido. Revísalo.',
  validation_failed: 'Revisa que el correo esté bien escrito.',
  weak_password: 'Esa contraseña es fácil de adivinar. Usa al menos 8 caracteres, con letras y números.',
  same_password: 'La contraseña nueva debe ser distinta de la actual.',
  over_request_rate_limit: 'Demasiados intentos seguidos. Espera unos minutos e inténtalo de nuevo.',
  over_email_send_rate_limit: 'Ya enviamos varios correos. Espera unos minutos antes de pedir otro.',
  signup_disabled: 'Por ahora no se pueden crear cuentas nuevas.',
  user_banned: 'Esta cuenta está suspendida. Escríbenos para ayudarte.',
  session_expired: 'Tu sesión venció. Vuelve a iniciar sesión.',
  session_not_found: 'Tu sesión venció. Vuelve a iniciar sesión.',
  reauthentication_needed: 'Por seguridad, cierra sesión y vuelve a entrar antes de cambiar tu contraseña.',
  current_password_invalid: 'La contraseña actual no es correcta.',
  current_password_mismatch: 'La contraseña actual no es correcta.',
};

export function authErrorMessage(error: { code?: string; status?: number; name?: string }): string {
  if (error.code && MESSAGES[error.code]) return MESSAGES[error.code];
  if (error.status === 429) return MESSAGES.over_request_rate_limit;
  if (error.name === 'AuthRetryableFetchError') return 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.';
  return 'No pudimos completar la operación. Inténtalo de nuevo en unos minutos.';
}
