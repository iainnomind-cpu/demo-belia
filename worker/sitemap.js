// Sitemap shared by Cloudflare (worker/index.js) and Vercel (api/sitemap.js). Lists for Google
// what a visitor can see: it uses the public key, so hidden products and private data can never appear here.
const PAGES = ['/', '/categoria/todos', '/proveedores', '/contacto', '/envios-y-devoluciones', '/terminos-y-condiciones', '/aviso-de-privacidad'];
const PAGE_SIZE = 1000; // Most rows the API returns per request

async function readAll(query, { supabaseUrl, supabaseKey }) {
  const rows = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const res = await fetch(`${supabaseUrl}/rest/v1/${query}&order=id&limit=${PAGE_SIZE}&offset=${offset}`, { headers: { apikey: supabaseKey } });
    if (!res.ok) throw new Error(`Supabase answered ${res.status}`);
    const page = await res.json();
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

export async function buildSitemap({ siteUrl, ...supabase }) {
  const base = siteUrl.replace(/\/+$/, '');
  const [categories, products] = await Promise.all([
    readAll('categories?select=slug&is_active=eq.true', supabase),
    readAll('products?select=id,updated_at&is_active=eq.true&image_url=not.is.null', supabase),
  ]);
  const entries = [
    ...PAGES.map((path) => ({ path })),
    ...categories.map((c) => ({ path: `/categoria/${encodeURIComponent(c.slug)}` })),
    ...products.map((p) => ({ path: `/producto/${p.id}`, date: p.updated_at?.slice(0, 10) })),
  ];
  const urls = entries.map(({ path, date }) => `<url><loc>${base}${path}</loc>${date ? `<lastmod>${date}</lastmod>` : ''}</url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}
