import { useEffect, useState } from 'react';
import { initialAuthError } from '../../lib/authRedirectError';

const ERROR_PARAMS = ['error', 'error_code', 'error_description'];

/** Explains a failed Facebook/Google sign-in (or an expired email link) on whatever page it lands. */
export function AuthErrorBanner() {
  const [message, setMessage] = useState(initialAuthError);

  // Clean the address so a reload or a shared link does not show the error again
  useEffect(() => {
    if (!initialAuthError) return;
    const url = new URL(window.location.href);
    ERROR_PARAMS.forEach((p) => url.searchParams.delete(p));
    if (new URLSearchParams(url.hash.replace(/^#/, '')).has('error')) url.hash = '';
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  }, []);

  if (!message) return null;

  return (
    <div role="alert" className="bg-red-50 border-b border-red-200 text-red-700">
      <div className="container-belia flex items-start gap-3 py-3 text-sm">
        <span className="material-symbols-outlined text-[20px] flex-shrink-0">error</span>
        <p className="flex-1">{message}</p>
        <button type="button" onClick={() => setMessage(null)} aria-label="Cerrar aviso" className="flex-shrink-0 hover:text-red-900">
          <span className="material-symbols-outlined text-[20px]">close</span>
        </button>
      </div>
    </div>
  );
}
