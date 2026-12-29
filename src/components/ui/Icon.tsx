/** Material Symbols icon. Decorative: the accessible name goes on the button or link that contains it. */
export function Icon({ name, className = 'text-[1.25rem]' }: { name: string; className?: string }) {
  return <span className={`material-symbols-outlined ${className}`} aria-hidden="true">{name}</span>;
}
