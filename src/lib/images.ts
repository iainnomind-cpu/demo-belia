/** Widths allowed in worker/index.js (Cloudflare) and vercel.json → images.sizes. More widths = more use of the monthly quota. */
export type ImageWidth = 384 | 828;

/**
 * Address of a copy of the photo reduced and kept by the hosting for a month, so Dropbox is
 * asked once per photo and not once per visitor. Must match worker/index.js and images.remotePatterns
 * in vercel.json: both answer at the same address, /_vercel/image, so the code is the same on either.
 * Any other address, and the local server (which has no optimizer), use the original.
 */
export function optimizedImageUrl(src: string, width: ImageWidth, enabled: boolean = import.meta.env.PROD): string {
  if (!enabled) return src;
  try {
    const url = new URL(src);
    // www.dropbox.com answers with a redirect; this host sends the file itself
    if (url.hostname === 'www.dropbox.com') url.hostname = 'dl.dropboxusercontent.com';
    const allowed = url.protocol === 'https:'
      && (url.hostname === 'dl.dropboxusercontent.com'
        || (url.hostname.endsWith('.supabase.co') && url.pathname.startsWith('/storage/v1/object/public/')));
    return allowed ? `/_vercel/image?url=${encodeURIComponent(url.toString())}&w=${width}&q=75` : src;
  } catch {
    return src;
  }
}

// Same limits as the "products" bucket (migration 0013)
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
const MAX_MB = 10;
/** For <input type="file" accept> */
export const IMAGE_ACCEPT = ALLOWED_TYPES.join(',');

/** Why a photo cannot be uploaded, or null if it can */
export function imageFileError(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) {
    return 'Ese formato no se puede usar. Sube la foto en JPG, PNG, WebP, GIF o AVIF (las fotos HEIC del iPhone hay que convertirlas a JPG).';
  }
  if (file.size > MAX_MB * 1024 * 1024) {
    return `La foto pesa ${(file.size / 1024 / 1024).toFixed(1)} MB y el máximo es ${MAX_MB} MB. Redúcela e inténtalo de nuevo.`;
  }
  return null;
}
