import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import type { Category } from '../../types/database';
import { slugify } from '../../lib/search';

type CategoryForm = { name: string; slug: string; parent_id: string; sort_order: string };

const input = 'w-full border-gray-300 rounded-lg text-sm disabled:bg-gray-50 disabled:text-text-meta';

const isDuplicate = (error: { code?: string }) => error.code === '23505';

function Switch({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${on ? 'bg-success-green' : 'bg-gray-300'}`}
    >
      <span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${on ? 'translate-x-5' : 'translate-x-1'}`} />
    </button>
  );
}

function CategoryModal({ category, categories, onClose, onSaved }: {
  /** null = new category */
  category: Category | null;
  categories: Category[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<CategoryForm>({
    name: category?.name ?? '',
    slug: category?.slug ?? '',
    parent_id: category?.parent_id ?? '',
    sort_order: String(category?.sort_order ?? 100),
  });
  // A new category's address follows its name until it is typed by hand
  const [slugTouched, setSlugTouched] = useState(!!category);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Only two levels: a category with subcategories cannot go inside another one
  const hasChildren = !!category && categories.some(c => c.parent_id === category.id);
  const parents = categories.filter(c => !c.parent_id && c.id !== category?.id);

  const setName = (name: string) => {
    const parentSlug = parents.find(p => p.id === form.parent_id)?.slug;
    setForm({ ...form, name, slug: slugTouched ? form.slug : slugify(parentSlug ? `${parentSlug} ${name}` : name) });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    const slug = slugify(form.slug);
    const sortOrder = Number(form.sort_order);
    if (!name) return setError('Escribe el nombre.');
    if (!slug) return setError('La dirección (URL) necesita letras o números.');
    if (slug === 'todos') return setError('La dirección «todos» ya la usa la página con todo el catálogo. Elige otra.');
    if (!Number.isInteger(sortOrder)) return setError('El orden debe ser un número entero.');

    setSaving(true);
    setError(null);
    const payload = { name, slug, parent_id: form.parent_id || null, sort_order: sortOrder };
    const table = supabase.from('categories') as any;
    const { error: saveError } = category
      ? await table.update(payload).eq('id', category.id)
      : await table.insert([{ ...payload, is_active: true }]);
    setSaving(false);
    if (saveError) {
      return setError(isDuplicate(saveError) ? 'Ya hay otra categoría con esa dirección (URL). Cámbiala.' : 'No se pudo guardar: ' + saveError.message);
    }
    onSaved();
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-divider flex justify-between items-center bg-surface-bright">
          <h2 className="font-bold text-lg text-text-primary">{category ? 'Editar categoría' : 'Nueva categoría'}</h2>
          <button onClick={onClose} aria-label="Cerrar" className="text-text-secondary hover:text-belia-red">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4 overflow-y-auto">
          {error && <p className="text-sm text-error bg-error/10 rounded-lg p-3">{error}</p>}
          {category && (
            <p className="text-xs bg-yellow-50 text-yellow-900 border border-yellow-200 rounded-lg p-3">
              Si esta categoría viene de la hoja de Google, cambia el nombre también en la hoja. Si no, la próxima sincronización volverá a crear la anterior.
            </p>
          )}
          <div>
            <label htmlFor="cat-name" className="block text-xs font-medium text-text-secondary mb-1">Nombre *</label>
            <input id="cat-name" required value={form.name} onChange={e => setName(e.target.value)} className={input} />
          </div>
          <div>
            <label htmlFor="cat-parent" className="block text-xs font-medium text-text-secondary mb-1">Dentro de</label>
            <select id="cat-parent" disabled={hasChildren} value={form.parent_id} onChange={e => setForm({ ...form, parent_id: e.target.value })} className={input}>
              <option value="">Ninguna (categoría principal)</option>
              {parents.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            {hasChildren && <p className="text-[11px] text-text-meta mt-1">Tiene subcategorías, así que debe ser principal.</p>}
          </div>
          <div>
            <label htmlFor="cat-slug" className="block text-xs font-medium text-text-secondary mb-1">Dirección (URL) *</label>
            <input
              id="cat-slug"
              required
              value={form.slug}
              onChange={e => { setSlugTouched(true); setForm({ ...form, slug: e.target.value }); }}
              onBlur={() => setForm({ ...form, slug: slugify(form.slug) })}
              className={`${input} font-mono`}
              placeholder="ejemplo-categoria"
            />
            <p className="text-[11px] text-text-meta mt-1">
              /categoria/{slugify(form.slug) || '…'}{category && slugify(form.slug) !== category.slug && ' — los enlaces anteriores a esta categoría dejarán de funcionar.'}
            </p>
          </div>
          <div>
            <label htmlFor="cat-order" className="block text-xs font-medium text-text-secondary mb-1">Orden en el menú</label>
            <input id="cat-order" type="number" step="1" value={form.sort_order} onChange={e => setForm({ ...form, sort_order: e.target.value })} className={input} />
            <p className="text-[11px] text-text-meta mt-1">El número más bajo aparece primero.</p>
          </div>

          <div className="pt-4 flex justify-end gap-3 border-t border-divider">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-text-secondary hover:text-text-primary">Cancelar</button>
            <button type="submit" disabled={saving} className="px-6 py-2 bg-belia-red text-white text-sm font-bold rounded-lg hover:bg-belia-red-deep disabled:opacity-50">
              {saving ? 'Guardando...' : category ? 'Guardar cambios' : 'Crear'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AdminCategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // undefined = closed, null = new category
  const [editing, setEditing] = useState<Category | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<string | null>(null);

  const fetchCategories = async () => {
    setLoading(true);
    const { data, error: fetchError } = await supabase
      .from('categories')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true });

    setError(fetchError ? 'No se pudieron cargar las categorías: ' + fetchError.message : null);
    if (data) setCategories(data);
    setLoading(false);
  };

  useEffect(() => {
    void fetchCategories();
  }, []);

  const toggleActive = async (id: string, current: boolean) => {
    const updated = !current;
    const previous = categories;
    setCategories(categories.map(c => c.id === id ? { ...c, is_active: updated } : c));
    const { error: saveError } = await (supabase.from('categories') as any).update({ is_active: updated }).eq('id', id);
    if (saveError) {
      setCategories(previous);
      alert('No se pudo guardar el cambio: ' + saveError.message);
    }
  };

  const handleDelete = async (category: Category) => {
    if (categories.some(c => c.parent_id === category.id)) {
      alert(`«${category.name}» tiene subcategorías. Bórralas o muévelas primero.`);
      return;
    }
    setDeleting(category.id);
    // Products would be left without category: only empty categories can be deleted
    const { count, error: countError } = await supabase
      .from('products')
      .select('id', { count: 'exact', head: true })
      .or(`category_id.eq.${category.id},extra_category_ids.cs.{${category.id}}`);
    if (countError || count === null) {
      alert('No se pudo comprobar si la categoría tiene productos. No se borró nada; inténtalo de nuevo.');
    } else if (count > 0) {
      alert(`«${category.name}» tiene ${count} producto${count === 1 ? '' : 's'} (también cuentan los desactivados). Cámbialos de categoría primero, o apaga la categoría para ocultarla.`);
    } else if (confirm(`¿Borrar la categoría «${category.name}»? No se puede deshacer.`)) {
      const { error: deleteError } = await supabase.from('categories').delete().eq('id', category.id);
      if (deleteError) alert('No se pudo borrar: ' + deleteError.message);
      else setCategories(prev => prev.filter(c => c.id !== category.id));
    }
    setDeleting(null);
  };

  const actions = (category: Category) => (
    <div className="flex items-center gap-1 flex-shrink-0">
      <button onClick={() => setEditing(category)} aria-label={`Editar ${category.name}`} title="Editar" className="p-1.5 text-text-secondary hover:text-belia-red rounded">
        <span className="material-symbols-outlined text-[18px]">edit</span>
      </button>
      <button onClick={() => void handleDelete(category)} disabled={deleting === category.id} aria-label={`Borrar ${category.name}`} title="Borrar" className="p-1.5 text-text-secondary hover:text-error rounded disabled:opacity-40">
        <span className="material-symbols-outlined text-[18px]">delete</span>
      </button>
      <span className="ml-2 inline-flex">
        <Switch on={category.is_active} onClick={() => void toggleActive(category.id, category.is_active)} label={`Mostrar ${category.name} en la tienda`} />
      </span>
    </div>
  );

  // Build tree for display
  const roots = categories.filter(c => !c.parent_id);

  return (
    <div>
      <div className="flex justify-between items-center gap-3 mb-6">
        <h1 className="font-headline-lg text-2xl font-bold text-text-primary">Estructura de Categorías</h1>
        <div className="flex gap-2">
          <button onClick={fetchCategories} className="p-2 bg-surface-container rounded-lg hover:bg-gray-200 transition-colors" title="Actualizar">
            <span className="material-symbols-outlined text-text-secondary">refresh</span>
          </button>
          <button
            onClick={() => setEditing(null)}
            className="flex items-center gap-2 bg-belia-red text-white px-4 py-2 rounded-lg font-bold hover:bg-belia-red-deep transition-colors"
          >
            <span className="material-symbols-outlined text-sm">add</span>
            Nueva Categoría
          </button>
        </div>
      </div>

      {editing !== undefined && (
        <CategoryModal
          category={editing}
          categories={categories}
          onClose={() => setEditing(undefined)}
          onSaved={() => { setEditing(undefined); void fetchCategories(); }}
        />
      )}

      <div className="bg-white rounded-xl border border-divider p-4 md:p-6 shadow-sm">
        {error && <p className="text-sm text-error bg-error/10 rounded-lg p-3 mb-4">{error}</p>}
        {loading ? (
          <div className="text-center text-text-meta py-8">Cargando categorías...</div>
        ) : (
          <div className="space-y-4">
            {roots.map(root => {
              const children = categories.filter(c => c.parent_id === root.id);
              return (
                <div key={root.id} className="border border-divider rounded-lg overflow-hidden">
                  <div className="bg-surface-bright p-4 flex items-center justify-between gap-3 border-b border-divider">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                      <span className="material-symbols-outlined text-text-meta">folder</span>
                      <span className="font-bold text-text-primary">{root.name}</span>
                      <span className="text-xs text-text-meta font-mono bg-white px-2 border border-divider rounded break-all">/{root.slug}</span>
                    </div>
                    {actions(root)}
                  </div>

                  {children.length > 0 && (
                    <div className="bg-white divide-y divide-divider">
                      {children.map(child => (
                        <div key={child.id} className="p-3 pl-6 md:pl-12 pr-4 flex items-center justify-between gap-3 hover:bg-gray-50">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                            <span className="material-symbols-outlined text-text-meta text-sm">subdirectory_arrow_right</span>
                            <span className="text-sm font-medium text-text-primary">{child.name}</span>
                            <span className="text-xs text-text-meta font-mono break-all">/{child.slug}</span>
                          </div>
                          {actions(child)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
