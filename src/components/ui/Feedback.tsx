import type { ReactNode } from 'react';
import { Icon } from './Icon';

export function Spinner({ className = 'h-5 w-5' }: { className?: string }) {
  return <span className={`inline-block rounded-full border-2 border-current border-t-transparent animate-spin ${className}`} aria-hidden="true" />;
}

/** Whole page (or section) waiting for data */
export function PageLoading({ label = 'Cargando…', className = 'min-h-[60vh]' }: { label?: string; className?: string }) {
  return (
    <div role="status" className={`flex flex-col items-center justify-center gap-4 px-4 ${className}`}>
      <Spinner className="h-8 w-8 text-belia-red-600" />
      <p className="text-sm font-medium text-text-secondary">{label}</p>
    </div>
  );
}

/** Nothing to show: empty cart, no results, page not found… with the way out in `children` */
export function EmptyState({ icon, title, text, children, className = 'min-h-[60vh]', as: Title = 'h1' }: {
  icon: string;
  title: string;
  text?: ReactNode;
  children?: ReactNode;
  className?: string;
  as?: 'h1' | 'h2' | 'p';
}) {
  return (
    <div className={`flex flex-col items-center justify-center text-center px-4 py-12 ${className}`}>
      <span className="flex items-center justify-center w-16 h-16 rounded-full bg-belia-cream text-belia-red-600 mb-5">
        <Icon name={icon} className="text-[1.875rem]" />
      </span>
      <Title className="text-title font-bold text-belia-charcoal">{title}</Title>
      {text && <p className="mt-2 text-text-secondary max-w-sm">{text}</p>}
      {children && <div className="mt-6 flex flex-wrap justify-center gap-3">{children}</div>}
    </div>
  );
}

const ALERT_STYLES = {
  error: { box: 'bg-[#FDF0EF] border-[#EFC5C1] text-on-error-container', icon: 'error' },
  success: { box: 'bg-success-container border-[#C2E0C8] text-[#1B5E2A]', icon: 'check_circle' },
};

export function Alert({ kind = 'error', title, children, className = '' }: {
  kind?: keyof typeof ALERT_STYLES;
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  const style = ALERT_STYLES[kind];
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm ${style.box} ${className}`}>
      <Icon name={style.icon} className="text-[1.25rem]" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold mb-0.5">{title}</p>}
        {children}
      </div>
    </div>
  );
}
