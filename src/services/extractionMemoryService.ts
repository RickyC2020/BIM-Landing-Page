import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';

export interface ExtractionRules {
  supplierAliases: Record<string, string>;
  itemAliases: Record<string, string>;
  itemAliasOrder?: string[];
}

export interface ItemAliasCorrectionPair {
  originalName: string;
  correctedName: string;
}

const MAX_ITEM_ALIASES = 300;
const MAX_SUPPLIER_ALIASES = 250;
const MAX_PROMPT_SUPPLIERS = 40;
const MEMORY_TTL_MS = 60_000;
const getRulesCacheKey = (uid: string) => `bim_extraction_rules_v1_${uid}`;

const rulesMemoryCache = new Map<
  string,
  { rules: ExtractionRules; fetchedAt: number }
>();

export function normalizeExtractionAliasKey(raw: string | undefined | null): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeAliasMap(
  raw: unknown,
  maxEntries: number,
  preferredOrder?: string[],
): { map: Record<string, string>; order: string[] } {
  if (!raw || typeof raw !== 'object') {
    return { map: {}, order: [] };
  }
  const entries: Array<[string, string]> = [];
  const rawObj = raw as Record<string, unknown>;
  const seen = new Set<string>();

  if (Array.isArray(preferredOrder)) {
    for (const key of preferredOrder) {
      const normKey = normalizeExtractionAliasKey(key);
      if (!normKey || seen.has(normKey)) continue;
      const val = String(rawObj[key] ?? rawObj[normKey] ?? '').trim();
      if (!val) continue;
      seen.add(normKey);
      entries.push([normKey, val]);
    }
  }

  for (const [k, v] of Object.entries(rawObj)) {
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

function readCachedRules(uid: string): ExtractionRules | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(getRulesCacheKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ExtractionRules>;
    const sup = sanitizeAliasMap(parsed?.supplierAliases, MAX_SUPPLIER_ALIASES);
    const itm = sanitizeAliasMap(
      parsed?.itemAliases,
      MAX_ITEM_ALIASES,
      parsed?.itemAliasOrder,
    );
    return {
      supplierAliases: sup.map,
      itemAliases: itm.map,
      itemAliasOrder: itm.order,
    };
  } catch {
    return null;
  }
}

function writeCachedRules(uid: string, rules: ExtractionRules): void {
  rulesMemoryCache.set(uid, { rules, fetchedAt: Date.now() });
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(getRulesCacheKey(uid), JSON.stringify(rules));
    }
  } catch {
    // Ignore localStorage quota errors
  }
}

export async function loadExtractionRules(
  ownerUid: string,
): Promise<ExtractionRules> {
  const cleanUid = String(ownerUid || '').trim();
  const empty: ExtractionRules = {
    supplierAliases: {},
    itemAliases: {},
    itemAliasOrder: [],
  };
  if (!cleanUid) return empty;

  const mem = rulesMemoryCache.get(cleanUid);
  if (mem && Date.now() - mem.fetchedAt < MEMORY_TTL_MS) {
    return mem.rules;
  }

  try {
    const snap = await getDoc(
      doc(db, 'users', cleanUid, 'extractionRules', 'default'),
    );
    if (snap.exists()) {
      const data = snap.data() as Partial<ExtractionRules>;
      const sup = sanitizeAliasMap(data?.supplierAliases, MAX_SUPPLIER_ALIASES);
      const itm = sanitizeAliasMap(
        data?.itemAliases,
        MAX_ITEM_ALIASES,
        data?.itemAliasOrder,
      );
      const loaded: ExtractionRules = {
        supplierAliases: sup.map,
        itemAliases: itm.map,
        itemAliasOrder: itm.order,
      };
      writeCachedRules(cleanUid, loaded);
      return loaded;
    }
  } catch {
    // Fall back to local cache if offline/unavailable
  }

  return mem?.rules || readCachedRules(cleanUid) || empty;
}

export async function recordExtractionCorrections(
  ownerUid: string,
  params: {
    originalSupplier?: string | null;
    correctedSupplier?: string | null;
    itemPairs?: ItemAliasCorrectionPair[];
  },
): Promise<void> {
  const cleanUid = String(ownerUid || '').trim();
  if (!cleanUid) return;

  const origSup = String(params.originalSupplier || '').trim();
  const nextSup = String(params.correctedSupplier || '').trim();
  const origSupKey = normalizeExtractionAliasKey(origSup);
  const nextSupKey = normalizeExtractionAliasKey(nextSup);
  const hasSupplierChange = Boolean(
    origSupKey &&
      nextSup &&
      nextSup.toLowerCase() !== 'unknown supplier' &&
      (origSupKey !== nextSupKey || origSup !== nextSup),
  );

  const validItemPairs = (params.itemPairs || []).filter((pair) => {
    const o = String(pair.originalName || '').trim();
    const n = String(pair.correctedName || '').trim();
    const oKey = normalizeExtractionAliasKey(o);
    const nKey = normalizeExtractionAliasKey(n);
    return Boolean(oKey && n && (oKey !== nKey || o !== n));
  });

  if (!hasSupplierChange && validItemPairs.length === 0) {
    return;
  }

  const current = await loadExtractionRules(cleanUid);
  const nextSupplierAliases = { ...current.supplierAliases };
  if (hasSupplierChange) {
    nextSupplierAliases[origSupKey] = nextSup;
  }

  const nextItemAliases = { ...current.itemAliases };
  let nextOrder = Array.isArray(current.itemAliasOrder)
    ? [...current.itemAliasOrder]
    : Object.keys(nextItemAliases);

  for (const pair of validItemPairs) {
    const oKey = normalizeExtractionAliasKey(pair.originalName);
    const nVal = String(pair.correctedName || '').trim();
    if (!oKey || !nVal) continue;
    nextItemAliases[oKey] = nVal;
    nextOrder = nextOrder.filter((k) => k !== oKey);
    nextOrder.push(oKey);
  }

  const boundedSup = sanitizeAliasMap(nextSupplierAliases, MAX_SUPPLIER_ALIASES);
  const boundedItm = sanitizeAliasMap(
    nextItemAliases,
    MAX_ITEM_ALIASES,
    nextOrder,
  );

  const nextRules: ExtractionRules = {
    supplierAliases: boundedSup.map,
    itemAliases: boundedItm.map,
    itemAliasOrder: boundedItm.order,
  };
  writeCachedRules(cleanUid, nextRules);

  await setDoc(
    doc(db, 'users', cleanUid, 'extractionRules', 'default'),
    {
      supplierAliases: boundedSup.map,
      itemAliases: boundedItm.map,
      itemAliasOrder: boundedItm.order,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

export function buildKnownSuppliersPromptHint(
  knownSuppliers: Array<string | { name?: string | null }>,
  rules?: ExtractionRules | null,
): string {
  const seen = new Set<string>();
  const names: string[] = [];

  const addCandidate = (raw: string | undefined | null) => {
    const clean = String(raw || '').trim();
    if (!clean || clean.toLowerCase() === 'unknown supplier') return;
    const key = normalizeExtractionAliasKey(clean);
    if (!key || seen.has(key)) return;
    seen.add(key);
    names.push(clean);
  };

  for (const entry of knownSuppliers || []) {
    addCandidate(typeof entry === 'string' ? entry : entry?.name);
    if (names.length >= MAX_PROMPT_SUPPLIERS) break;
  }
  if (names.length < MAX_PROMPT_SUPPLIERS && rules?.supplierAliases) {
    for (const canonical of Object.values(rules.supplierAliases)) {
      addCandidate(canonical);
      if (names.length >= MAX_PROMPT_SUPPLIERS) break;
    }
  }

  if (names.length === 0) return '';
  return `\nKnown store suppliers (snap to exact spelling if OCR matches): ${names.join(', ')}.`;
}

export function applyExtractionMemory<
  T extends {
    companyName?: string;
    supplier?: string;
    items?: Array<{
      nameEn?: string;
      name?: string;
      nameZh?: string;
    }>;
  },
>(extracted: T, rules?: ExtractionRules | null): T {
  if (!extracted || !rules) return extracted;
  const rawSupplier = String(
    extracted.companyName ?? extracted.supplier ?? '',
  ).trim();
  const supKey = normalizeExtractionAliasKey(rawSupplier);
  const learnedSupplier = supKey ? rules.supplierAliases?.[supKey] : undefined;

  const nextItems = Array.isArray(extracted.items)
    ? extracted.items.map((item) => {
        const rawItemName = String(item?.nameEn ?? item?.name ?? '').trim();
        const itemKey = normalizeExtractionAliasKey(rawItemName);
        const learnedItem = itemKey ? rules.itemAliases?.[itemKey] : undefined;
        if (!learnedItem) return item;
        return {
          ...item,
          ...(item.nameEn !== undefined ? { nameEn: learnedItem } : {}),
          ...(item.name !== undefined ? { name: learnedItem } : {}),
        };
      })
    : extracted.items;

  return {
    ...extracted,
    ...(learnedSupplier && extracted.companyName !== undefined
      ? { companyName: learnedSupplier }
      : {}),
    ...(learnedSupplier && extracted.supplier !== undefined
      ? { supplier: learnedSupplier }
      : {}),
    items: nextItems,
  };
}
