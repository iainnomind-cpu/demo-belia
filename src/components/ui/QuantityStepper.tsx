import { Icon } from './Icon';

/** − 1 + */
export function QuantityStepper({ value, max, onChange, disabled = false, size = 'md', label }: {
  value: number;
  max: number;
  /** +1 or −1 */
  onChange: (delta: 1 | -1) => void;
  disabled?: boolean;
  size?: 'sm' | 'md';
  /** Product name, for screen readers */
  label?: string;
}) {
  const of = label ? ` de ${label}` : '';
  const button = `flex items-center justify-center text-belia-charcoal hover:text-belia-red-700 hover:bg-belia-cream disabled:text-belia-gray disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors ${size === 'sm' ? 'w-9 h-9' : 'w-11 h-[3.125rem]'}`;
  return (
    <div role="group" aria-label={`Cantidad${of}`} className="inline-flex items-center rounded-lg border border-outline bg-white flex-shrink-0">
      <button type="button" onClick={() => onChange(-1)} disabled={disabled || value <= 1} aria-label={`Quitar uno${of}`} className={`${button} rounded-l-lg`}>
        <Icon name="remove" className="text-[1.125rem]" />
      </button>
      <span aria-live="polite" className={`text-center font-semibold tabular-nums text-belia-charcoal ${size === 'sm' ? 'w-7 text-sm' : 'w-9'}`}>{value}</span>
      <button type="button" onClick={() => onChange(1)} disabled={disabled || value >= max} aria-label={`Agregar uno${of}`} className={`${button} rounded-r-lg`}>
        <Icon name="add" className="text-[1.125rem]" />
      </button>
    </div>
  );
}
