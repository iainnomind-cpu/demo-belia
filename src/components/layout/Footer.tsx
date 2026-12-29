import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useBusinessInfo, whatsappUrl } from '../../hooks/useSiteContent';
import { useCategories } from '../../hooks/useCategories';
import { Icon } from '../ui/Icon';
import { FacebookIcon, InstagramIcon, WhatsAppIcon } from '../ui/BrandIcons';

// Social links are typed in the admin: only real https links are shown
// (a "javascript:" or other scheme would run when clicked).
const httpsOnly = (url?: string) => {
  const value = url?.trim();
  return value && /^https:\/\/[^\s]+$/i.test(value) ? value : null;
};

const linkClass = 'inline-flex items-center min-h-[2.25rem] text-white/75 hover:text-white hover:underline underline-offset-4';

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="text-sm font-semibold tracking-normal text-white mb-2">{title}</h2>
      <ul className="text-sm">{children}</ul>
    </div>
  );
}

function Social({ href, label, children }: { href: string; label: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className="w-11 h-11 rounded-full border border-white/20 text-white flex items-center justify-center hover:bg-white hover:text-belia-charcoal transition-colors"
    >
      {children}
    </a>
  );
}

export function Footer() {
  const info = useBusinessInfo();
  const instagram = httpsOnly(info.instagram);
  const facebook = httpsOnly(info.facebook);
  const { categoryTree } = useCategories();
  const year = new Date().getFullYear();

  return (
    <footer className="on-dark bg-belia-charcoal text-white/75">
      <div className="container-belia pt-14 pb-12 grid grid-cols-2 md:grid-cols-[1.6fr_1fr_1fr_1.3fr] gap-x-8 gap-y-10">
        <div className="col-span-2 md:col-span-1">
          <img src="/logo-192.png" alt={info.nombre_comercial} width={64} height={64} className="h-16 w-16 mb-5" loading="lazy" />
          <p className="text-sm leading-relaxed max-w-xs mb-6">
            Productos de belleza profesional 100% originales, para el hogar y para profesionales.
          </p>
          <div className="flex gap-3">
            {info.whatsapp && (
              <Social href={whatsappUrl(info.whatsapp, 'Hola, tengo una pregunta')} label="WhatsApp"><WhatsAppIcon /></Social>
            )}
            {instagram && <Social href={instagram} label="Instagram"><InstagramIcon /></Social>}
            {facebook && <Social href={facebook} label="Facebook"><FacebookIcon /></Social>}
          </div>
        </div>

        <Column title="Tienda">
          <li><Link to="/categoria/todos" className={linkClass}>Todos los productos</Link></li>
          {categoryTree.slice(0, 5).map(c => (
            <li key={c.id}><Link to={`/categoria/${c.slug}`} className={linkClass}>{c.name}</Link></li>
          ))}
        </Column>

        <Column title="Ayuda">
          <li><Link to="/mis-pedidos" className={linkClass}>Mis pedidos</Link></li>
          <li><Link to="/envios-y-devoluciones" className={linkClass}>Envíos y devoluciones</Link></li>
          <li><Link to="/contacto" className={linkClass}>Contacto</Link></li>
          <li><Link to="/proveedores" className={linkClass}>¿Eres profesional?</Link></li>
        </Column>

        <div className="col-span-2 md:col-span-1">
          <Column title="Legal">
            <li><Link to="/terminos-y-condiciones" className={linkClass}>Términos y condiciones</Link></li>
            <li><Link to="/aviso-de-privacidad" className={linkClass}>Aviso de privacidad</Link></li>
          </Column>
          {(info.email || info.horario) && (
            <div className="mt-4 text-sm space-y-1">
              {info.email && <p><a href={`mailto:${info.email}`} className={`${linkClass} [overflow-wrap:anywhere]`}>{info.email}</a></p>}
              {info.horario && <p>{info.horario}</p>}
            </div>
          )}
        </div>
      </div>
      <div className="border-t border-white/15">
        <div className="container-belia py-5 flex flex-col sm:flex-row justify-between gap-3 text-xs">
          <p>© {year} {info.razon_social || info.nombre_comercial}. Todos los derechos reservados.</p>
          <p className="flex items-center gap-1.5">
            <Icon name="lock" className="text-[1rem]" />
            Pagos seguros con Stripe
          </p>
        </div>
      </div>
    </footer>
  );
}
