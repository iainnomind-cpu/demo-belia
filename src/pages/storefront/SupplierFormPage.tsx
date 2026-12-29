import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { usePageTitle } from '../../hooks/usePageTitle';
import { Alert, EmptyState, Spinner } from '../../components/ui/Feedback';
import { Field } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';

// Same limits as the suppliers_field_lengths constraint (migration 0013)
const MAX = { company_name: 150, contact_name: 120, email: 254, phone: 30, rfc: 20, category_interest: 1000 };

export function SupplierFormPage() {
  usePageTitle('Cuenta para profesionales');
  const [formData, setFormData] = useState({
    company_name: '',
    contact_name: '',
    email: '',
    phone: '',
    rfc: '',
    category_interest: ''
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Hidden field: people never see it, bots that fill every input do
  const [website, setWebsite] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    if (website) {
      setSuccess(true);
      setIsSubmitting(false);
      return;
    }

    try {
      // Creates the request, or reopens one that was rejected (migration 0016). It answers the
      // same if one already exists, so the form does not reveal who has already applied.
      const { error: requestError } = await supabase.rpc('request_supplier_account', {
        p_company_name: formData.company_name,
        p_contact_name: formData.contact_name,
        p_email: formData.email,
        p_phone: formData.phone,
        p_rfc: formData.rfc,
        p_category_interest: formData.category_interest,
      } as never);

      if (requestError) {
        console.error('Supplier request failed:', requestError);
        throw new Error('No pudimos enviar tu solicitud. Revisa los datos e intenta de nuevo.');
      }

      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos enviar tu solicitud. Intenta de nuevo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (success) {
    return (
      <EmptyState
        icon="check"
        title="¡Solicitud Enviada!"
        className="min-h-[70vh] [&>p]:max-w-lg"
        text={<>
          Hemos recibido tu información. Nuestro equipo revisará tu solicitud y se pondrá en contacto contigo a través del correo <strong className="break-all">{formData.email}</strong> en los próximos 2 días hábiles para habilitar tu cuenta con precios preferenciales. Si ya habías enviado una solicitud con este correo, no necesitas enviarla otra vez.
        </>}
      >
        <a href="/" className="btn-primary">Volver a inicio</a>
      </EmptyState>
    );
  }

  const field = (key: keyof typeof formData) => ({
    value: formData[key],
    maxLength: MAX[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setFormData({ ...formData, [key]: e.target.value }),
  });

  return (
    <div className="bg-belia-cream">
      <div className="container-belia py-10 md:py-16 grid lg:grid-cols-[1fr_1.3fr] gap-8 lg:gap-16 items-start">
        <div className="lg:sticky lg:top-[10.625rem]">
          <p className="text-sm font-semibold text-belia-red-700 mb-3">Para Profesionales</p>
          <h1 className="text-title-lg font-bold text-belia-charcoal">Únete a la Red de Profesionales Belia</h1>
          <p className="mt-4 text-text-secondary leading-relaxed">
            Accede a precios preferenciales para mayoristas, atención personalizada y contenido exclusivo para potenciar tu salón de belleza.
          </p>
          <div className="mt-8 border-t border-divider pt-6 flex items-start gap-3">
            <Icon name="info" className="text-[1.375rem] text-belia-red" />
            <div>
              <h2 className="text-base font-bold text-belia-charcoal">Información Importante</h2>
              <p className="text-sm text-text-secondary mt-1 leading-relaxed">
                Todas las solicitudes están sujetas a validación por parte de nuestro equipo. Al enviar esta solicitud, aceptas que revisemos la información comercial proporcionada.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="card rounded-2xl p-5 sm:p-8 relative">
          {error && <Alert className="mb-6">{error}</Alert>}

          <div className="absolute -left-[9999px]" aria-hidden="true">
            <label>
              Sitio web
              <input type="text" tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <Field label="Nombre del Salón o Empresa" type="text" required autoComplete="organization" wrapperClassName="sm:col-span-2" {...field('company_name')} />
            <Field label="Nombre del Contacto" type="text" required autoComplete="name" {...field('contact_name')} />
            <Field label="RFC (Opcional)" type="text" placeholder="ABCD123456789" className="uppercase placeholder:normal-case" {...field('rfc')} />
            <Field label="Correo Electrónico" type="email" required autoComplete="email" {...field('email')} />
            <Field label="Teléfono (WhatsApp)" type="tel" required autoComplete="tel" {...field('phone')} />
            <div className="sm:col-span-2">
              <label htmlFor="category-interest" className="field-label">¿Qué categorías de productos te interesan principalmente?</label>
              <textarea id="category-interest" rows={4} className="field" placeholder="Ej. Mobiliario, Cuidado del Cabello, Herramientas..." {...field('category_interest')} />
            </div>
          </div>

          <button type="submit" disabled={isSubmitting} className="btn-primary btn-lg w-full sm:w-auto mt-7">
            {isSubmitting ? <><Spinner />Enviando...</> : 'Enviar Solicitud'}
          </button>
        </form>
      </div>
    </div>
  );
}
