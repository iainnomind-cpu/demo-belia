import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import type { Product } from '../../types/database';
import { searchWords } from '../../lib/search';

const PAGE_SIZE = 50;
type AdminProduct = Product & { price_proveedor: number | null };
type Cat = { id: string; name: string; parent_id: string | null };

const editInput = 'w-full border-gray-300 rounded-lg text-sm disabled:bg-gray-50 disabled:text-text-meta';

/** Optional money field: '' → null */
const toMoney = (v: string) => (v.trim() === '' ? null : Math.round(Number(v) * 100) / 100);

/**
 * Edit form. Sheet products are overwritten by every sync in the columns the sheet
 * manages, so only supplier price and stock are editable for them (the sync only
 * replaces stock when the sheet's Stock cell is edited, see migration 0012);
 * manual products can be edited completely.
 */
function EditProductModal({ product, categories, categoryLabel, onClose, onSave }: {
  product: AdminProduct;
  categories: Cat[];
  categoryLabel: (c: Cat) => string;
  onClose: () => void;
  onSave: (changes: Partial<AdminProduct>) => Promise<boolean>;
}) {
  const isSheet = product.source === 'sheet';
  const [form, setForm] = useState({
    name: product.name,
    description: product.description ?? '',
    brand: product.brand ?? '',
    category_id: product.category_id ?? '',
    price_publico: String(product.price_publico),
    price_promo: product.price_promo === null ? '' : String(product.price_promo),
    price_proveedor: product.price_proveedor === null ? '' : String(product.price_proveedor),
    stock: String(product.stock),
    image_url: product.image_url ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm({ ...form, [key]: e.target.value });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const publico = Number(form.price_publico);
    const promo = toMoney(form.price_promo);
    const proveedor = toMoney(form.price_proveedor);
    const stock = Number(form.stock);
    if (!(publico > 0)) return setError('El precio público debe ser mayor a 0.');
    if (promo !== null && !(promo > 0 && promo < publico)) return setError('El precio de promoción debe ser menor al precio público (o déjalo vacío).');
    if (proveedor !== null && !(proveedor > 0)) return setError('El precio de proveedor debe ser mayor a 0 (o déjalo vacío).');
    if (!Number.isInteger(stock) || stock < 0) return setError('El stock debe ser un número entero, 0 o mayor.');

    const changes: Partial<AdminProduct> = { price_proveedor: proveedor, stock };
    if (!isSheet) {
      if (!form.name.trim()) return setError('El nombre es obligatorio.');
      Object.assign(changes, {
        name: form.name.trim(),
        description: form.description.trim() || null,
        brand: form.brand.trim() || null,
        category_id: form.category_id || null,
        price_publico: Math.round(publico * 100) / 100,
        price_promo: promo,
        image_url: form.image_url.trim() || null,
      });
    }
    setSaving(true);
    const ok = await onSave(changes);
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-divider flex justify-between items-center bg-surface-bright">
          <div>
            <h2 className="font-bold text-lg text-text-primary">Editar producto</h2>
            <p className="text-xs font-mono text-text-meta">SKU {product.sku}</p>
          </div>
          <button onClick={onClose} className="text-text-secondary hover:text-belia-red">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 overflow-y-auto space-y-4">
          {isSheet && (
            <p className="text-xs bg-yellow-50 text-yellow-900 border border-yellow-200 rounded-lg p-3">
              Este producto viene de la hoja de Google: nombre, precios, categoría e imagen se cambian en la hoja
              (la sincronización reemplazaría lo que edites aquí). Aquí puedes cambiar el precio de proveedor y el stock;
              el stock solo se reemplaza si después editas la celda «Stock» de la hoja.
            </p>
          )}
          {error && <p className="text-sm text-error bg-error/10 rounded-lg p-3">{error}</p>}
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">Nombre *</label>
            <input disabled={isSheet} value={form.name} onChange={set('name')} className={editInput} />
          </div>
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">Descripción</label>
            <textarea disabled={isSheet} rows={3} value={form.description} onChange={set('description')} className={editInput} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1">Marca</label>
              <input disabled={isSheet} value={form.brand} onChange={set('brand')} className={editInput} />
            </div>
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1">Stock *</label>
              <input type="number" min="0" step="1" value={form.stock} onChange={set('stock')} className={editInput} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1">Precio público *</label>
              <input disabled={isSheet} type="number" min="0" step="0.01" value={form.price_publico} onChange={set('price_publico')} className={editInput} />
            </div>
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1">Promoción</label>
              <input disabled={isSheet} type="number" min="0" step="0.01" placeholder="Sin promo" value={form.price_promo} onChange={set('price_promo')} className={editInput} />
            </div>
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1">Proveedor (B2B)</label>
              <input type="number" min="0" step="0.01" placeholder="Sin precio" value={form.price_proveedor} onChange={set('price_proveedor')} className={editInput} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">Categoría</label>
            <select disabled={isSheet} value={form.category_id} onChange={set('category_id')} className={editInput}>
              <option value="">Sin categoría</option>
              {[...categories].sort((a, b) => categoryLabel(a).localeCompare(categoryLabel(b))).map(c => <option key={c.id} value={c.id}>{categoryLabel(c)}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1">URL de imagen</label>
            <input disabled={isSheet} type="url" value={form.image_url} onChange={set('image_url')} className={editInput} />
            <p className="text-[11px] text-text-meta mt-1">Sin imagen, el producto no se muestra en la tienda.</p>
          </div>
          <div className="pt-4 flex justify-end gap-3 border-t border-divider">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-text-secondary hover:text-text-primary">Cancelar</button>
            <button type="submit" disabled={saving} className="px-6 py-2 bg-belia-red text-white text-sm font-bold rounded-lg hover:bg-belia-red-deep disabled:opacity-50">
              {saving ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AdminProductsPage() {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);

  const [categories, setCategories] = useState<Cat[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<AdminProduct | null>(null);
  const [newProduct, setNewProduct] = useState({
    name: '', sku: '', brand: '', price_publico: '', stock: '', category_id: '', image_url: ''
  });
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  // price_proveedor is not readable through the public API; admin_get_products()
  // is an admin-only RPC. Paginated: the API returns at most 1000 rows per request.
  const fetchProducts = async () => {
    setLoading(true);
    let query = (supabase.rpc as any)('admin_get_products', {}, { count: 'exact' })
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
    for (const word of searchWords(search)) {
      query = query.ilike('search_text', `%${word}%`);
    }
    const { data, count, error } = await query;
    if (error) {
      alert('Error cargando productos: ' + error.message);
    } else {
      setProducts(data ?? []);
      setTotal(count ?? 0);
    }
    setLoading(false);
  };

  useEffect(() => {
    const t = setTimeout(() => void fetchProducts(), 300); // debounce typing
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search]);

  useEffect(() => {
    const fetchCats = async () => {
      const { data } = await supabase.from('categories').select('id, name, parent_id').order('name');
      if (data) setCategories(data);
    };
    void fetchCats();
  }, []);

  const categoryLabel = (c: { name: string, parent_id: string | null }) => {
    const parent = c.parent_id ? categories.find(p => p.id === c.parent_id) : null;
    return parent ? `${parent.name} › ${c.name}` : c.name;
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = Math.round(Number(newProduct.price_publico) * 100) / 100;
    const stock = Number(newProduct.stock);
    if (!(price > 0)) return alert('El precio público debe ser mayor a 0.');
    if (!Number.isInteger(stock) || stock < 0) return alert('El stock debe ser un número entero, 0 o mayor.');
    setSaving(true);

    let finalImageUrl = newProduct.image_url;

    // Upload image if selected
    if (imageFile) {
      const fileExt = imageFile.name.split('.').pop();
      const fileName = `${Math.random().toString(36).substring(2, 15)}_${Date.now()}.${fileExt}`;
      const filePath = `catalog/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('products')
        .upload(filePath, imageFile);

      if (uploadError) {
        alert('Error subiendo imagen: ' + uploadError.message + '\n\nAsegúrate de haber creado un bucket llamado "products" en Supabase Storage y que sea Público.');
        setSaving(false);
        return;
      }

      const { data: publicUrlData } = supabase.storage
        .from('products')
        .getPublicUrl(filePath);

      finalImageUrl = publicUrlData.publicUrl;
    }

    const payload = {
      name: newProduct.name,
      sku: newProduct.sku,
      brand: newProduct.brand,
      price_publico: price,
      stock,
      category_id: newProduct.category_id || null,
      image_url: finalImageUrl,
      source: 'manual'
    };

    const { error } = await (supabase.from('products') as any).insert([payload]);

    if (!error) {
      setShowModal(false);
      setNewProduct({ name: '', sku: '', brand: '', price_publico: '', stock: '', category_id: '', image_url: '' });
      setImageFile(null);
      void fetchProducts();
    } else {
      alert('Error: ' + error.message);
    }
    setSaving(false);
  };

  const updateProduct = async (id: string, changes: Partial<AdminProduct>): Promise<boolean> => {
    const previous = products;
    setProducts(products.map(p => p.id === id ? { ...p, ...changes } : p));
    const { error } = await (supabase.from('products') as any).update(changes).eq('id', id);
    if (error) {
      setProducts(previous);
      alert('No se pudo guardar el cambio: ' + error.message);
      return false;
    }
    return true;
  };

  const toggleActive = (id: string, current: boolean) => updateProduct(id, { is_active: !current });
  const updateFeatured = (id: string, label: string | null) => updateProduct(id, { featured_label: label });

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const formatPrice = (price: number) =>
    new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(price);

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="font-headline-lg text-2xl font-bold text-text-primary">Gestión de Productos</h1>
        <div className="flex gap-2">
          <button onClick={fetchProducts} className="p-2 bg-surface-container rounded-lg hover:bg-gray-200 transition-colors" title="Actualizar">
            <span className="material-symbols-outlined text-text-secondary">refresh</span>
          </button>
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 bg-belia-red text-white px-4 py-2 rounded-lg font-bold hover:bg-belia-red-deep transition-colors"
          >
            <span className="material-symbols-outlined text-sm">add</span>
            Nuevo (Manual)
          </button>
        </div>
      </div>

      {editing && (
        <EditProductModal
          product={editing}
          categories={categories}
          categoryLabel={categoryLabel}
          onClose={() => setEditing(null)}
          onSave={(changes) => updateProduct(editing.id, changes)}
        />
      )}

      {showModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-divider flex justify-between items-center bg-surface-bright">
              <h2 className="font-bold text-lg text-text-primary">Crear Producto Manual</h2>
              <button onClick={() => setShowModal(false)} className="text-text-secondary hover:text-belia-red">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-6 overflow-y-auto space-y-4">
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">Nombre del Producto *</label>
                <input required type="text" value={newProduct.name} onChange={e => setNewProduct({...newProduct, name: e.target.value})} className="w-full border-gray-300 rounded-lg text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">SKU *</label>
                  <input required type="text" value={newProduct.sku} onChange={e => setNewProduct({...newProduct, sku: e.target.value})} className="w-full border-gray-300 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Marca *</label>
                  <input required type="text" value={newProduct.brand} onChange={e => setNewProduct({...newProduct, brand: e.target.value})} className="w-full border-gray-300 rounded-lg text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Precio Público (MXN) *</label>
                  <input required type="number" min="0.01" step="0.01" value={newProduct.price_publico} onChange={e => setNewProduct({...newProduct, price_publico: e.target.value})} className="w-full border-gray-300 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1">Stock Inicial *</label>
                  <input required type="number" min="0" step="1" value={newProduct.stock} onChange={e => setNewProduct({...newProduct, stock: e.target.value})} className="w-full border-gray-300 rounded-lg text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">Categoría</label>
                <select value={newProduct.category_id} onChange={e => setNewProduct({...newProduct, category_id: e.target.value})} className="w-full border-gray-300 rounded-lg text-sm">
                  <option value="">Seleccione una categoría</option>
                  {[...categories].sort((a, b) => categoryLabel(a).localeCompare(categoryLabel(b))).map(c => <option key={c.id} value={c.id}>{categoryLabel(c)}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">Imagen del Producto</label>
                <div className="flex gap-2">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={e => setImageFile(e.target.files ? e.target.files[0] : null)}
                    className="flex-1 border border-gray-300 rounded-lg text-sm p-1.5 file:mr-4 file:py-1 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-belia-red/10 file:text-belia-red hover:file:bg-belia-red/20"
                  />
                  <div className="flex items-center text-xs text-text-meta px-2">o</div>
                  <input type="url" placeholder="URL web (opcional)" value={newProduct.image_url} onChange={e => setNewProduct({...newProduct, image_url: e.target.value})} className="flex-1 border-gray-300 rounded-lg text-sm" disabled={!!imageFile} />
                </div>
              </div>

              <div className="pt-4 flex justify-end gap-3 border-t border-divider mt-6">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-sm font-medium text-text-secondary hover:text-text-primary">Cancelar</button>
                <button type="submit" disabled={saving} className="px-6 py-2 bg-belia-red text-white text-sm font-bold rounded-lg hover:bg-belia-red-deep disabled:opacity-50">
                  {saving ? 'Guardando...' : 'Crear Producto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between mb-4">
        <input
          type="search"
          value={search}
          onChange={e => { setSearch(e.target.value); setPage(0); }}
          placeholder="Buscar por nombre, SKU o marca…"
          className="w-full sm:max-w-sm border-gray-300 rounded-lg text-sm"
        />
        <div className="flex items-center gap-2 text-sm text-text-secondary">
          <span>{total.toLocaleString('es-MX')} productos</span>
          <button onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0 || loading} className="px-3 py-1 rounded border border-divider disabled:opacity-40">‹</button>
          <span>{page + 1} / {totalPages}</span>
          <button onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))} disabled={page >= totalPages - 1 || loading} className="px-3 py-1 rounded border border-divider disabled:opacity-40">›</button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-divider overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 text-text-secondary font-medium border-b border-divider uppercase tracking-wider text-xs">
              <tr>
                <th className="px-6 py-4">Producto</th>
                <th className="px-6 py-4">SKU / Marca</th>
                <th className="px-6 py-4">Precios</th>
                <th className="px-6 py-4">Stock</th>
                <th className="px-6 py-4">Estado / Origen</th>
                <th className="px-6 py-4">Etiqueta Destacado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {loading ? (
                <tr><td colSpan={6} className="px-6 py-8 text-center text-text-meta">Cargando productos...</td></tr>
              ) : products.length === 0 ? (
                <tr><td colSpan={6} className="px-6 py-8 text-center text-text-meta">No hay productos.</td></tr>
              ) : (
                products.map((product) => (
                  <tr key={product.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <img src={product.image_url || 'https://placehold.co/80x80?text=%20'} alt="" className="w-10 h-10 rounded bg-surface-dim object-contain border border-divider" />
                        <div>
                          <span className="font-medium text-text-primary line-clamp-2 max-w-[200px]">{product.name}</span>
                          <button onClick={() => setEditing(product)} className="text-xs font-semibold text-belia-red hover:underline flex items-center gap-0.5 mt-0.5">
                            <span className="material-symbols-outlined text-[14px]">edit</span>
                            Editar
                          </button>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-xs font-mono text-text-secondary">{product.sku}</div>
                      <div className="text-xs uppercase tracking-wider mt-1">{product.brand}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-bold text-text-primary">{formatPrice(product.price_publico)} <span className="text-xs font-normal text-text-meta">Púb</span></div>
                      {product.price_proveedor && (
                        <div className="text-success-green font-medium mt-1 text-xs">{formatPrice(product.price_proveedor)} <span className="text-text-meta">B2B</span></div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-1 rounded-full text-xs font-bold ${product.stock > 10 ? 'bg-success-container text-success-green' : product.stock > 0 ? 'bg-yellow-100 text-yellow-800' : 'bg-error/10 text-error'}`}>
                        {product.stock}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 mb-2">
                        <button
                          onClick={() => toggleActive(product.id, product.is_active)}
                          className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none ${product.is_active ? 'bg-success-green' : 'bg-gray-300'}`}
                        >
                          <span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${product.is_active ? 'translate-x-5' : 'translate-x-1'}`} />
                        </button>
                        <span className="text-xs text-text-secondary">{product.is_active ? 'Activo' : 'Inactivo'}</span>
                      </div>
                      <span className="bg-surface-variant text-text-meta text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider">
                        {product.source}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <select
                        value={product.featured_label || ''}
                        onChange={(e) => updateFeatured(product.id, e.target.value || null)}
                        className="text-xs border-gray-300 rounded-md focus:ring-belia-red focus:border-belia-red py-1"
                      >
                        <option value="">Ninguna</option>
                        <option value="TOP 1">TOP 1</option>
                        <option value="TOP 2">TOP 2</option>
                        <option value="NUEVO">NUEVO</option>
                        <option value="OFERTA">OFERTA</option>
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
