import { Link } from 'react-router-dom';
import { Icon } from './Icon';

/** The last item is the current page (no link) */
export function Breadcrumb({ items, className = '' }: { items: { label: string; to?: string }[]; className?: string }) {
  return (
    <nav aria-label="Ruta de navegación" className={className}>
      <ol className="flex items-center gap-1 text-sm text-text-meta min-w-0">
        {items.map((item, i) => (
          <li key={i} className={`flex items-center gap-1 ${item.to ? 'flex-shrink-0' : 'min-w-0'}`}>
            {i > 0 && <Icon name="chevron_right" className="text-[1rem] text-belia-gray" />}
            {item.to
              ? <Link to={item.to} className="py-1 hover:text-belia-red-700 hover:underline underline-offset-4">{item.label}</Link>
              : <span aria-current="page" className="py-1 truncate text-belia-charcoal font-medium">{item.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
