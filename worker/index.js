// Cloudflare Worker: the sitemap and the reduced photos. Everything else is a file in dist/.
import { buildSitemap } from './sitemap.js';

// Same limits as "images" in vercel.json and src/lib/images.ts
const WIDTHS = [384, 828];
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
const MAX_BYTES = 20 * 1024 * 1024; // Most the Images binding accepts

// Files in dist/ get their headers from public/_headers; answers made here need their own
const BASE_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' };

function failure(message, status) {
  return new Response(message, { status, headers: { ...BASE_HEADERS, 'Cache-Control': 'no-store' } });
}

/** Address of the original photo, or null if it is not one of ours */
function photoSource(value, supabaseUrl) {
  if (!URL.canParse(value ?? '')) return null;
  const url = new URL(value);
  if (url.protocol !== 'https:') return null;
  const isDropbox = url.host === 'dl.dropboxusercontent.com';
  const isStorage = url.host === new URL(supabaseUrl).host && url.pathname.startsWith('/storage/v1/object/public/');
  return isDropbox || isStorage ? url : null;
}

async function photo(url, env) {
  const source = photoSource(url.searchParams.get('url'), env.SUPABASE_URL);
  const width = Number(url.searchParams.get('w'));
  if (!source || !WIDTHS.includes(width)) return failure('Foto no permitida', 400);

  // Any failure (including the monthly quota) is answered as an error: ProductImage then shows the original
  try {
    const original = await fetch(source);
    const type = original.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
    const size = Number(original.headers.get('Content-Length') ?? 0);
    if (!original.ok || !original.body || !PHOTO_TYPES.includes(type) || size > MAX_BYTES) {
      await original.body?.cancel();
      return failure('Foto no disponible', 502);
    }
    const reduced = await env.IMAGES.input(original.body)
      .transform({ width, fit: 'scale-down' })
      .output({ format: 'image/webp', quality: 75 });
    return reduced.response({
      // A day in the browser, a month in Cloudflare
      headers: { ...BASE_HEADERS, 'Cache-Control': 'public, max-age=86400, s-maxage=2678400' },
    });
  } catch (err) {
    console.error('photo failed:', err);
    return failure('Foto no disponible', 502);
  }
}

async function sitemap(env) {
  try {
    const xml = await buildSitemap({ siteUrl: env.SITE_URL, supabaseUrl: env.SUPABASE_URL, supabaseKey: env.SUPABASE_ANON_KEY });
    return new Response(xml, {
      headers: { ...BASE_HEADERS, 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600, s-maxage=86400' },
    });
  } catch (err) {
    console.error('sitemap failed:', err);
    return failure('Sitemap no disponible', 503);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isRead = request.method === 'GET' || request.method === 'HEAD';
    if (isRead && url.pathname === '/sitemap.xml') return sitemap(env);
    if (isRead && url.pathname === '/_vercel/image') return photo(url, env);
    return env.ASSETS.fetch(request);
  },
};
