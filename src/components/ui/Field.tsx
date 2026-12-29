import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { Icon } from './Icon';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  icon?: string;
  hint?: string;
  /** Next to the label, e.g. "¿Olvidaste tu contraseña?" */
  aside?: ReactNode;
  wrapperClassName?: string;
}

/** Text input with its label linked to it. Every storefront form uses this one. */
export function Field({ label, icon, hint, aside, wrapperClassName, className = '', ...input }: FieldProps) {
  const id = useId();
  return (
    <div className={wrapperClassName}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="field-label">
          {label}
          {input.required && <span className="text-belia-red-700" aria-hidden="true"> *</span>}
        </label>
        {aside}
      </div>
      <div className="relative">
        {icon && <Icon name={icon} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[1.25rem] text-text-meta pointer-events-none" />}
        <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} className={`field ${icon ? 'pl-11' : ''} ${className}`} {...input} />
      </div>
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-xs text-text-meta">{hint}</p>}
    </div>
  );
}
