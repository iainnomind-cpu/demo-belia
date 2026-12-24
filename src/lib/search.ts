/**
 * "Loción L'Oréal" → "locion loreal". Must match products.search_text (migration 0015).
 */
export const normalizeSearch = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase();

const MAX_WORDS = 8;

/** Words to look for in products.search_text: a product matches when it has all of them, in any order. */
export const searchWords = (value: string): string[] =>
  normalizeSearch(value)
    // Characters with a meaning in the query syntax (wildcards, lists)
    .replace(/[,()*%_\\{}"]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, MAX_WORDS);

/** "Shampoos y Acondicionadores" → "shampoos-y-acondicionadores" (addresses) */
export const slugify = (value: string) =>
  normalizeSearch(value).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
