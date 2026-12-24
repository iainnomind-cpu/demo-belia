/**
 * True if the session was started with email + password (not Facebook, Google or an email link).
 * Reads the "amr" claim of the access token. Only decides what the page shows: the database
 * (current_user_role, migration 0014) and the Edge Functions apply the same rule.
 */
export function signedInWithPassword(accessToken: string): boolean {
  try {
    const payload = JSON.parse(atob(accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { amr?: unknown };
    return Array.isArray(payload.amr)
      && payload.amr.some((m) => (m as { method?: string } | null)?.method === 'password');
  } catch {
    return false;
  }
}
