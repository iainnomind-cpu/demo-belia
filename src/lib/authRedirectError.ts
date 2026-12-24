/**
 * When Facebook, Google or an email link fails, Supabase sends the visitor back with
 * ?error=… or #error=… in the address. Read once when the app loads, before anything cleans the URL.
 */
export function parseAuthError(search: string, hash: string): string | null {
  const params = [new URLSearchParams(search), new URLSearchParams(hash.replace(/^#/, ''))]
    .find((p) => p.has('error') && (p.has('error_description') || p.has('error_code')));
  if (!params) return null;

  const code = params.get('error_code') ?? '';
  const description = (params.get('error_description') ?? '').toLowerCase();

  // Fixed texts only: the address can be written by anyone, so its content is never shown
  if (code === 'otp_expired') return 'El enlace del correo venció o ya se usó. Pide uno nuevo.';
  if (description.includes('email from external provider')) {
    return 'Tu cuenta de Facebook o Google no compartió un correo, y lo necesitamos para avisarte de tus pedidos. Crea tu cuenta con correo y contraseña.';
  }
  if (params.get('error') === 'access_denied') return 'No se completó el inicio de sesión. Si lo cancelaste por error, inténtalo de nuevo.';
  return 'No pudimos iniciar tu sesión. Inténtalo de nuevo o entra con correo y contraseña.';
}

export const initialAuthError = parseAuthError(window.location.search, window.location.hash);
