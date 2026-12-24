// Served at /sitemap.xml (see vercel.json). Lists for Google what a visitor can see:
// it uses the public key, so hidden products and private data can never appear here.
const SITE_URL = (process.env.SITE_URL || 'https://demo-belia.vercel.app').replace(/\/+$/, '');
const PAGES = ['/', '/categoria/todos', '/proveedores', '/contacto', '/envios-y-devoluciones', '/terminos-y-condiciones', '/aviso-de-privacidad'];
const PAGE_SIZE = 1000; // Most rows the API returns per request

async function readAll(query) {
  const base = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  const rows = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const res = await fetch(`${base}/rest/v1/${query}&order=id&limit=${PAGE_SIZE}&offset=${offset}`, { headers: { apikey: key } });
    if (!res.ok) throw new Error(`Supabase answered ${res.status}`);
    const page = await res.json();
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

export default async function handler(_req, res) {
  try {
    const [categories, products] = await Promise.all([
      readAll('categories?select=slug&is_active=eq.true'),
      readAll('products?select=id,updated_at&is_active=eq.true&image_url=not.is.null'),
    ]);
    const entries = [
      ...PAGES.map((path) => ({ path })),
      ...categories.map((c) => ({ path: `/categoria/${encodeURIComponent(c.slug)}` })),
      ...products.map((p) => ({ path: `/producto/${p.id}`, date: p.updated_at?.slice(0, 10) })),
    ];
    const urls = entries.map(({ path, date }) => `<url><loc>${SITE_URL}${path}</loc>${date ? `<lastmod>${date}</lastmod>` : ''}</url>`);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=86400');
    res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
  } catch (err) {
    console.error('sitemap failed:', err);
    res.status(503).send('Sitemap no disponible');
  }
}
