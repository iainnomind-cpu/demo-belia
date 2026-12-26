import { useEffect, useState } from 'react';
import { initialAuthError } from '../../lib/authRedirectError';
import { Icon } from '../ui/Icon';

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
    <div role="alert" className="bg-[#FDF0EF] border-b border-[#EFC5C1] text-on-error-container">
      <div className="container-belia flex items-center gap-3 py-1.5 text-sm">
        <Icon name="error" />
        <p className="flex-1">{message}</p>
        <button type="button" onClick={() => setMessage(null)} aria-label="Cerrar aviso" className="btn-icon text-current">
          <Icon name="close" />
        </button>
      </div>
    </div>
  );
}
