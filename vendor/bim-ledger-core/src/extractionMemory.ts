export const MAX_ITEM_ALIASES = 300;
export const MAX_SUPPLIER_ALIASES = 250;
export const MAX_PROMPT_SUPPLIERS = 40;

export function normalizeExtractionAliasKey(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface SanitizedAliasMapResult {
  map: Record<string, string>;
  order: string[];
}

export function sanitizeAliasMap(
  raw: unknown,
  maxEntries: number,
  preferredOrder?: readonly string[] | null,
): SanitizedAliasMapResult {
  if (!raw || typeof raw !== 'object') {
    return { map: {}, order: [] };
  }
  const src = raw as Record<string, unknown>;
  const entries: Array<[string, string]> = [];
  const seen = new Set<string>();

  if (Array.isArray(preferredOrder)) {
    for (const key of preferredOrder) {
      const normKey = normalizeExtractionAliasKey(key);
      if (!normKey || seen.has(normKey)) continue;
      const val = String(src[key] ?? src[normKey] ?? '').trim();
      if (!val) continue;
      seen.add(normKey);
      entries.push([normKey, val]);
    }
  }

  for (const [k, v] of Object.entries(src)) {
    const normKey = normalizeExtractionAliasKey(k);
    const val = String(v ?? '').trim();
    if (!normKey || !val || seen.has(normKey)) continue;
    seen.add(normKey);
    entries.push([normKey, val]);
  }

  const trimmed =
    entries.length > maxEntries
      ? entries.slice(entries.length - maxEntries)
      : entries;
  const map: Record<string, string> = {};
  const order: string[] = [];
  for (const [k, v] of trimmed) {
    map[k] = v;
    order.push(k);
  }
  return { map, order };
}
