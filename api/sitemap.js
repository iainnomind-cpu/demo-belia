// Served at /sitemap.xml on Vercel (see vercel.json). Cloudflare uses worker/index.js.
import { buildSitemap } from '../worker/sitemap.js';

export default async function handler(_req, res) {
  try {
    const xml = await buildSitemap({
      siteUrl: process.env.SITE_URL || 'https://demo-belia.vercel.app',
      supabaseUrl: process.env.VITE_SUPABASE_URL,
      supabaseKey: process.env.VITE_SUPABASE_ANON_KEY,
    });
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=86400');
    res.status(200).send(xml);
  } catch (err) {
    console.error('sitemap failed:', err);
    res.status(503).send('Sitemap no disponible');
  }
}
