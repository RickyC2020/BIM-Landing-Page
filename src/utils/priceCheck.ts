import type { Language } from '../i18n/translations';
import type { InvoiceLineItem, InvoiceRecord } from '../services/portalService';

export interface ItemPriceHistoryEntry {
  median: number;
  prevPrice: number;
  prevDate: string;
  canonicalSku?: string;
  nameNorm?: string;
  packSize?: string;
  tokens?: string[];
}

export interface ResolvedItemHistoryMatch {
  entry: ItemPriceHistoryEntry;
  tier: 1 | 2 | 3;
  confidence: number;
  canonicalSku: string;
  autoLinkedSku: string | null;
}

export function extractPackSizeToken(raw: string | undefined | null): string {
  const m = /\b(\d+\s*[xX×]\s*\d+(?:\.\d+)?\s*(?:ml|l|g|kg|oz|lb|pk|ct|pcs)?)\b/i.exec(
    String(raw || ''),
  );
  if (!m) return '';
  return m[1].toUpperCase().replace(/×/g, 'X').replace(/\s+/g, '');
}

export function tokenizeProductName(raw: string | undefined | null): string[] {
  const cleaned = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\bQUAVA\b/g, 'GUAVA')
    .replace(/(\d+(?:\.\d+)?)\s*(?:LITERS?|LITRES?|LTRS?|LT)\b/g, '$1L')
    .replace(/(\d+(?:\.\d+)?)\s*(?:MILLILITERS?|MILLILITRES?)\b/g, '$1ML')
    .replace(/(\d+(?:\.\d+)?)\s*(?:KILOGRAMS?|KILOS?|KGS?)\b/g, '$1KG')
    .replace(/(\d+(?:\.\d+)?)\s*(?:GRAMS?|GMS?)\b/g, '$1G')
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ')
    .trim();
  if (!cleaned) return [];
  return Array.from(new Set(cleaned.split(/\s+/).filter(Boolean)));
}

export function computeNameTokenSimilarity(
  nameA: string | undefined | null,
  nameB: string | undefined | null,
): number {
  const packA = extractPackSizeToken(nameA);
  const packB = extractPackSizeToken(nameB);
  if (packA && packB && packA !== packB) return 0;
  const tokA = tokenizeProductName(nameA);
  const tokB = tokenizeProductName(nameB);
  if (tokA.length === 0 || tokB.length === 0) return 0;
  const setB = new Set(tokB);
  let overlap = 0;
  for (const t of tokA) {
    if (setB.has(t)) overlap += 1;
  }
  return (2 * overlap) / (tokA.length + tokB.length);
}

export function areDescriptionsCompatible(
  descA?: string | null,
  descB?: string | null,
): boolean {
  const cleanA = String(descA || '').trim();
  const cleanB = String(descB || '').trim();
  if (!cleanA || !cleanB) return true;

  const packA = extractPackSizeToken(cleanA);
  const packB = extractPackSizeToken(cleanB);
  if (packA && packB && packA !== packB) return false;

  const tokA = tokenizeProductName(cleanA).filter((t) => t.length >= 2);
  const tokB = tokenizeProductName(cleanB).filter((t) => t.length >= 2);
  if (tokA.length === 0 || tokB.length === 0) return true;

  const setA = new Set(tokA);
  const setB = new Set(tokB);
  let overlap = 0;
  for (const t of setA) {
    if (setB.has(t)) overlap += 1;
  }
  const unionSize = setA.size + setB.size - overlap;
  const jaccard = unionSize > 0 ? overlap / unionSize : 0;
  const shorterContainment = overlap / Math.min(setA.size, setB.size);
  return jaccard >= 0.35 || shorterContainment >= 0.5;
}

export interface LineItemCheckDetails {
  flagged: boolean;
  mathMismatch: boolean;
  priceVariance: boolean;
  reasons: string[];
}

const NON_PRODUCT_LINE_PATTERNS: RegExp[] = [
  /^\s*\$?\s*\d+(?:,\d{3})*(?:\.\d{1,2})?\s*$/,
  /\bcoins?\s*(\(s\))?\b/i,
  /\b(cash|change\s+due|tendered)\b/i,
  /\b(bottle|crate|pallet|container)?\s*deposit\b/i,
  /\b(delivery|freight|shipping|handling|transport|cartage|haulage)\s*(fee|charge|cost)?\b/i,
  /\b(discount|rebate|allowance|promo(?:tion)?)\b/i,
  /\b(credit\s*note|credit\s*memo|empties|returned\s*goods?)\b/i,
];

const SKU_PLACEHOLDER_RE = /^(n\/?a|null|undefined|none|-+|—)$/i;

export function isNonProductLine(item: Pick<InvoiceLineItem, 'nameEn' | 'nameZh'>): boolean {
  const names = [item.nameEn, item.nameZh]
    .map((n) => String(n || '').trim())
    .filter(Boolean);
  if (names.length === 0) return true;
  return names.some((n) => NON_PRODUCT_LINE_PATTERNS.some((re) => re.test(n)));
}

function normSkuKey(item: Pick<InvoiceLineItem, 'sku' | 'itemCode'>): string {
  const raw = String(item.sku || item.itemCode || '').trim();
  if (!raw || SKU_PLACEHOLDER_RE.test(raw)) return '';
  const cleaned = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  return cleaned ? `sku:${cleaned}` : '';
}

function normalizeOcrProductName(raw: string | undefined | null): string {
  let s = String(raw || '')
    .trim()
    .toUpperCase()
    // Normalize common OCR word variants
    .replace(/\bQUAVA\b/g, 'GUAVA')
    // Normalize volume/weight unit variants while keeping pack counts & sizes strict (e.g. 8X2LITER -> 8X2L)
    .replace(/(\d+(?:\.\d+)?)\s*(?:LITERS?|LITRES?|LTRS?|LT)\b/g, '$1L')
    .replace(/(\d+(?:\.\d+)?)\s*(?:MILLILITERS?|MILLILITRES?)\b/g, '$1ML')
    .replace(/(\d+(?:\.\d+)?)\s*(?:KILOGRAMS?|KILOS?|KGS?)\b/g, '$1KG')
    .replace(/(\d+(?:\.\d+)?)\s*(?:GRAMS?|GMS?)\b/g, '$1G');
  s = s.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
  return s ? `name:${s}` : '';
}

function normKey(v: string | undefined | null): string {
  return String(v || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
}

function fmtMoney(n: number): string {
  return n.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function currencyPrefix(currency: string): string {
  const clean = String(currency || '').trim().toUpperCase();
  return `${clean || 'JMD'} `;
}

function isMathMismatchedHistoryLine(item: InvoiceLineItem): boolean {
  const qty = Number(item.quantity) || 0;
  const up = Number(item.unitPrice) || 0;
  const tp = Number(item.totalPrice) || 0;
  if (qty <= 1 || up <= 0 || tp <= 0) return false;
  return Math.abs(qty * up - tp) / tp > 0.25;
}

export function buildSupplierItemHistoryMap(
  invoice: InvoiceRecord,
  allInvoices?: InvoiceRecord[],
): Map<string, ItemPriceHistoryEntry> {
  const map = new Map<string, ItemPriceHistoryEntry>();
  if (!invoice || !Array.isArray(allInvoices)) return map;

  const targetSup = normKey(invoice.supplier);
  if (!targetSup) return map;

  const currentRawDate = String(invoice.date || '').trim();
  const currentTs =
    currentRawDate && currentRawDate !== '—' ? Date.parse(currentRawDate) || 0 : 0;

  const entriesByItem = new Map<
    string,
    Array<{
      price: number;
      date: string;
      ts: number;
      rawSku: string;
      rawName: string;
    }>
  >();
  allInvoices.forEach((inv) => {
    if (inv.id === invoice.id || normKey(inv.supplier) !== targetSup) return;
    const rawDate = String(inv.date || '').trim();
    const ts = rawDate && rawDate !== '—' ? Date.parse(rawDate) || 0 : 0;
    if (currentTs > 0 && ts > 0 && ts >= currentTs) return;
    inv.items.forEach((it) => {
      if (isNonProductLine(it) || isMathMismatchedHistoryLine(it)) return;
      const q = Number(it.quantity) || 0;
      const up = Number(it.unitPrice) || 0;
      const tp = Number(it.totalPrice) || 0;
      if (q <= 0 || up <= 0 || tp <= 0) return;
      const skuKey = normSkuKey(it);
      const rawSku = String(it.sku || it.itemCode || '').trim();
      const rawName = String(it.nameEn || it.nameZh || '').trim();
      const nameKey = normalizeOcrProductName(rawName);
      const entry = {
        price: up,
        date: rawDate && rawDate !== '—' ? rawDate : '',
        ts,
        rawSku: SKU_PLACEHOLDER_RE.test(rawSku) ? '' : rawSku,
        rawName,
      };
      if (skuKey) {
        const arr = entriesByItem.get(skuKey) || [];
        arr.push(entry);
        entriesByItem.set(skuKey, arr);
      }
      if (nameKey) {
        const arr = entriesByItem.get(nameKey) || [];
        arr.push(entry);
        entriesByItem.set(nameKey, arr);
      }
    });
  });

  entriesByItem.forEach((arr, key) => {
    const sortedPrices = arr.map((e) => e.price).sort((a, b) => a - b);
    const mid = Math.floor(sortedPrices.length / 2);
    const median =
      sortedPrices.length % 2 === 0
        ? (sortedPrices[mid - 1] + sortedPrices[mid]) / 2
        : sortedPrices[mid];

    const byDateDesc = [...arr].sort((a, b) => b.ts - a.ts);
    const latest = byDateDesc[0];
    const latestSku = byDateDesc.find((e) => e.rawSku)?.rawSku || '';
    const latestName = byDateDesc.find((e) => e.rawName)?.rawName || '';
    map.set(key, {
      median,
      prevPrice: latest?.price ?? median,
      prevDate: latest?.date ?? '',
      canonicalSku: latestSku,
      nameNorm: latestName,
      packSize: extractPackSizeToken(latestName),
      tokens: tokenizeProductName(latestName),
    });
  });

  return map;
}

export function getLineItemCheckDetails({
  item,
  currency,
  historyEntry,
  lang,
}: {
  item: InvoiceLineItem;
  currency: string;
  historyEntry?: ItemPriceHistoryEntry;
  lang: Language;
}): LineItemCheckDetails {
  const qty = Number(item.quantity) || 0;
  const unitPrice = Number(item.unitPrice) || 0;
  const lineTotal = Number(item.totalPrice) || 0;
  if (isNonProductLine(item) || qty <= 0 || unitPrice <= 0 || lineTotal <= 0) {
    return {
      flagged: false,
      mathMismatch: false,
      priceVariance: false,
      reasons: [],
    };
  }
  const curr = currencyPrefix(currency);

  const reasons: string[] = [];

  const expectedTotal = qty * unitPrice;
  const diff = lineTotal - expectedTotal;
  const mathMismatch =
    qty > 0 &&
    unitPrice > 0 &&
    lineTotal > 0 &&
    Math.abs(diff) > Math.max(0.05, lineTotal * 0.005);

  if (mathMismatch) {
    const diffSign = diff >= 0 ? '+' : '-';
    const absDiff = Math.abs(diff);
    if (lang === 'zh') {
      reasons.push(
        `金额核对：${qty} × ${curr}${fmtMoney(unitPrice)} = ${curr}${fmtMoney(expectedTotal)}（发票显示 ${curr}${fmtMoney(lineTotal)}，差额 ${diffSign}${curr}${fmtMoney(absDiff)}）`,
      );
    } else {
      reasons.push(
        `Math check: ${qty} × ${curr}${fmtMoney(unitPrice)} = ${curr}${fmtMoney(expectedTotal)} (invoice shows ${curr}${fmtMoney(lineTotal)}, diff ${diffSign}${curr}${fmtMoney(absDiff)})`,
      );
    }
  }

  const histMedian = historyEntry?.median ?? 0;
  const prevPrice = historyEntry?.prevPrice ?? histMedian;
  const prevDate = historyEntry?.prevDate ?? '';

  const rawPctChange =
    prevPrice > 0 && unitPrice > 0
      ? ((unitPrice - prevPrice) / prevPrice) * 100
      : 0;
  const hasMaterialPriceDelta =
    prevPrice > 0 &&
    unitPrice > 0 &&
    Math.abs(unitPrice - prevPrice) >= 0.01 &&
    Math.round(rawPctChange) !== 0;

  const lowPriceAnomaly =
    hasMaterialPriceDelta && histMedian > 0 && unitPrice < histMedian * 0.6;
  const highOutlier =
    hasMaterialPriceDelta &&
    qty === 1 &&
    histMedian > 0 &&
    unitPrice >= histMedian * 2.5;
  const extremeIncrease =
    hasMaterialPriceDelta && (unitPrice - prevPrice) / prevPrice >= 0.5;
  const significantDrop =
    hasMaterialPriceDelta && (prevPrice - unitPrice) / prevPrice >= 0.25;
  const qtyMultipliedUnitError =
    hasMaterialPriceDelta &&
    qty > 1 &&
    Math.abs(unitPrice - prevPrice * qty) <= Math.max(1.0, prevPrice * qty * 0.08);

  const priceVariance =
    lowPriceAnomaly ||
    highOutlier ||
    extremeIncrease ||
    significantDrop ||
    qtyMultipliedUnitError;

  if (priceVariance && prevPrice > 0) {
    const pct = Math.round(((unitPrice - prevPrice) / prevPrice) * 100);
    const pctStr = pct >= 0 ? `+${pct}%` : `${pct}%`;
    if (lang === 'zh') {
      reasons.push(
        `单价变动：${curr}${fmtMoney(prevPrice)} → ${curr}${fmtMoney(unitPrice)}（${pctStr}${prevDate ? `，对比 ${prevDate}` : ''}）`,
      );
    } else {
      reasons.push(
        `Price change: ${curr}${fmtMoney(prevPrice)} → ${curr}${fmtMoney(unitPrice)} (${pctStr}${prevDate ? ` vs. ${prevDate}` : ''})`,
      );
    }
  }

  return {
    flagged: mathMismatch || priceVariance,
    mathMismatch,
    priceVariance,
    reasons,
  };
}

export function getItemNormKey(item: InvoiceLineItem): string {
  return normSkuKey(item) || normalizeOcrProductName(item.nameEn || item.nameZh);
}

export function resolveItemHistoryMatch(
  item: InvoiceLineItem,
  historyMap: Map<string, ItemPriceHistoryEntry>,
  supplierSkuAliases?: Record<string, string>,
): ResolvedItemHistoryMatch | undefined {
  const skuKey = normSkuKey(item);
  const rawSkuClean = skuKey.replace(/^sku:/, '');
  const rawSku = String(item.sku || item.itemCode || '').trim();
  const rawName = String(item.nameEn || item.nameZh || '').trim();
  const rawPackSize = extractPackSizeToken(rawName);

  // Tier 1: Exact SKU or supplier.skuAliases[rawSku] match
  if (rawSkuClean && supplierSkuAliases) {
    const aliased =
      supplierSkuAliases[rawSkuClean] || supplierSkuAliases[rawSku] || '';
    const aliasedClean = String(aliased)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
    if (aliasedClean && historyMap.has(`sku:${aliasedClean}`)) {
      const entry = historyMap.get(`sku:${aliasedClean}`)!;
      if (areDescriptionsCompatible(rawName, entry.nameNorm)) {
        const canonicalSku = entry.canonicalSku || aliased;
        return {
          entry,
          tier: 1,
          confidence: 1.0,
          canonicalSku,
          autoLinkedSku: null,
        };
      }
    }
  }
  if (skuKey && historyMap.has(skuKey)) {
    const entry = historyMap.get(skuKey)!;
    if (areDescriptionsCompatible(rawName, entry.nameNorm)) {
      return {
        entry,
        tier: 1,
        confidence: 1.0,
        canonicalSku: entry.canonicalSku || rawSku,
        autoLinkedSku: null,
      };
    }
  }

  // Tier 2: Partial prefix/suffix SKU (len >= 4) + name & pack-size similarity >= 0.80
  if (rawSkuClean.length >= 4 && rawName) {
    let bestMatch: { entry: ItemPriceHistoryEntry; sim: number; sku: string } | null =
      null;
    historyMap.forEach((entry, mapKey) => {
      if (!mapKey.startsWith('sku:')) return;
      const candSkuClean = mapKey.replace(/^sku:/, '');
      if (candSkuClean.length < 4) return;
      const isPartial =
        candSkuClean.startsWith(rawSkuClean) ||
        candSkuClean.endsWith(rawSkuClean) ||
        rawSkuClean.startsWith(candSkuClean) ||
        rawSkuClean.endsWith(candSkuClean);
      if (!isPartial) return;
      const candPack = entry.packSize || extractPackSizeToken(entry.nameNorm || '');
      if (rawPackSize && candPack && rawPackSize !== candPack) return;
      const sim = computeNameTokenSimilarity(rawName, entry.nameNorm || '');
      if (sim >= 0.8 && (!bestMatch || sim > bestMatch.sim)) {
        bestMatch = {
          entry,
          sim,
          sku: entry.canonicalSku || candSkuClean,
        };
      }
    });
    if (bestMatch) {
      const m = bestMatch as {
        entry: ItemPriceHistoryEntry;
        sim: number;
        sku: string;
      };
      return {
        entry: m.entry,
        tier: 2,
        confidence: m.sim,
        canonicalSku: m.sku,
        autoLinkedSku: m.sim >= 0.9 && m.sku ? m.sku : null,
      };
    }
  }

  // Tier 3: Fallback normalizedItemName + packSize similarity >= 0.88
  const nameKey = normalizeOcrProductName(rawName);
  if (nameKey && historyMap.has(nameKey)) {
    const entry = historyMap.get(nameKey)!;
    const candPack = entry.packSize || extractPackSizeToken(entry.nameNorm || '');
    if (!(rawPackSize && candPack && rawPackSize !== candPack)) {
      const canonicalSku = entry.canonicalSku || '';
      return {
        entry,
        tier: 3,
        confidence: 1.0,
        canonicalSku,
        autoLinkedSku: !rawSkuClean && canonicalSku ? canonicalSku : null,
      };
    }
  }
  if (rawName) {
    let bestNameMatch: { entry: ItemPriceHistoryEntry; sim: number } | null =
      null;
    historyMap.forEach((entry, mapKey) => {
      if (!mapKey.startsWith('name:')) return;
      const candPack = entry.packSize || extractPackSizeToken(entry.nameNorm || '');
      if (rawPackSize && candPack && rawPackSize !== candPack) return;
      const sim = computeNameTokenSimilarity(rawName, entry.nameNorm || '');
      if (sim >= 0.88 && (!bestNameMatch || sim > bestNameMatch.sim)) {
        bestNameMatch = { entry, sim };
      }
    });
    if (bestNameMatch) {
      const m = bestNameMatch as { entry: ItemPriceHistoryEntry; sim: number };
      const canonicalSku = m.entry.canonicalSku || '';
      return {
        entry: m.entry,
        tier: 3,
        confidence: m.sim,
        canonicalSku,
        autoLinkedSku: m.sim >= 0.9 && canonicalSku ? canonicalSku : null,
      };
    }
  }

  return undefined;
}

export function lookupItemPriceHistory(
  item: InvoiceLineItem,
  historyMap: Map<string, ItemPriceHistoryEntry>,
  supplierSkuAliases?: Record<string, string>,
): ItemPriceHistoryEntry | undefined {
  return resolveItemHistoryMatch(item, historyMap, supplierSkuAliases)?.entry;
}

export function isItemAlertDismissed(
  invoice: Pick<
    InvoiceRecord,
    'priceHikeDismissed' | 'priceCheckDismissed' | 'dismissedAlertKeys'
  >,
  item: InvoiceLineItem,
  alertType: 'priceHike' | 'priceCheck',
): boolean {
  if (alertType === 'priceHike' && invoice.priceHikeDismissed) return true;
  if (alertType === 'priceCheck' && invoice.priceCheckDismissed) return true;
  const keys = invoice.dismissedAlertKeys;
  if (!Array.isArray(keys) || keys.length === 0) return false;

  const normalizedStored = new Set<string>();
  for (const rawKey of keys) {
    const lower = String(rawKey || '').trim().toLowerCase();
    if (!lower) continue;
    normalizedStored.add(lower);
    // Also add an alphanumeric-normalized suffix variant for cross-platform compatibility
    const parts = lower.split('::');
    if (parts.length >= 2) {
      const prefixPart = parts[0];
      const restPart = parts.slice(1).join('::');
      const colonIdx = restPart.indexOf(':');
      if (colonIdx !== -1) {
        const tier = restPart.slice(0, colonIdx);
        const valNorm = restPart
          .slice(colonIdx + 1)
          .replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
        if (valNorm) {
          normalizedStored.add(`${prefixPart}::${tier}:${valNorm}`);
          normalizedStored.add(`${prefixPart}:${tier}:${valNorm}`);
        }
      }
    } else {
      const colonParts = lower.split(':');
      if (colonParts.length >= 3) {
        const prefixPart = colonParts[0];
        const tier = colonParts[1];
        const valNorm = colonParts
          .slice(2)
          .join(':')
          .replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
        if (valNorm) {
          normalizedStored.add(`${prefixPart}:${tier}:${valNorm}`);
          normalizedStored.add(`${prefixPart}::${tier}:${valNorm}`);
        }
      }
    }
  }
  if (normalizedStored.size === 0) return false;

  const skuPart = normSkuKey(item).replace(/^sku:/, '');
  const namePart = normalizeOcrProductName(item.nameEn || item.nameZh).replace(
    /^name:/,
    '',
  );
  const rawNameNorm = normKey(item.nameEn || item.nameZh);

  const prefixes =
    alertType === 'priceHike'
      ? ['price_hike', 'pricehike']
      : ['price_check', 'check_price', 'pricecheck', 'checkprice'];

  for (const prefix of prefixes) {
    if (skuPart) {
      if (
        normalizedStored.has(`${prefix}::sku:${skuPart}`) ||
        normalizedStored.has(`${prefix}:sku:${skuPart}`) ||
        normalizedStored.has(`${prefix}:${skuPart}`) ||
        normalizedStored.has(`${prefix}::${skuPart}`)
      ) {
        return true;
      }
    }
    if (namePart) {
      if (
        normalizedStored.has(`${prefix}::name:${namePart}`) ||
        normalizedStored.has(`${prefix}:name:${namePart}`) ||
        normalizedStored.has(`${prefix}:${namePart}`) ||
        normalizedStored.has(`${prefix}::${namePart}`)
      ) {
        return true;
      }
    }
    if (rawNameNorm && rawNameNorm !== namePart) {
      if (
        normalizedStored.has(`${prefix}::name:${rawNameNorm}`) ||
        normalizedStored.has(`${prefix}:name:${rawNameNorm}`) ||
        normalizedStored.has(`${prefix}:${rawNameNorm}`) ||
        normalizedStored.has(`${prefix}::${rawNameNorm}`)
      ) {
        return true;
      }
    }
  }
  return false;
}

export function getItemPriceHikePercent(
  item: InvoiceLineItem,
  historyEntry?: ItemPriceHistoryEntry,
): number {
  const qty = Number(item.quantity) || 0;
  const rawTotal = Number(item.totalPrice) || 0;
  const unitPrice =
    Number(item.unitPrice) ||
    (rawTotal > 0 && qty > 0 ? rawTotal / qty : 0);
  const prevPrice = Number(historyEntry?.prevPrice) || 0;
  if (
    isNonProductLine(item) ||
    !Number.isFinite(qty) ||
    !Number.isFinite(unitPrice) ||
    !Number.isFinite(prevPrice) ||
    qty <= 0 ||
    unitPrice <= 0 ||
    prevPrice <= 0 ||
    unitPrice <= prevPrice ||
    Math.abs(unitPrice - prevPrice) < 0.01
  ) {
    return 0;
  }
  const rawPct = ((unitPrice - prevPrice) / prevPrice) * 100;
  const rounded = Math.round(rawPct);
  if (rounded === 0 || rawPct <= 2 || rawPct >= 50) return 0;
  return rounded;
}

export interface ActivePriceHikeItemAlert {
  itemIndex: number;
  skuKey: string;
  nameKey: string;
  percent: number;
  prevPrice?: number;
  currPrice?: number;
  prevDate?: string;
}

export interface ActiveCheckPriceItemAlert {
  itemIndex: number;
  skuKey: string;
  nameKey: string;
  reasons: string[];
}

export interface InvoicePriceAlertSummary {
  priceCheckCount: number;
  priceHikeCount: number;
  maxHikePercent: number;
  activePriceHikes: ActivePriceHikeItemAlert[];
  activeCheckPrices: ActiveCheckPriceItemAlert[];
  activePriceHikeByIndex: Map<number, ActivePriceHikeItemAlert>;
  activeCheckPriceByIndex: Map<number, ActiveCheckPriceItemAlert>;
}

export function getInvoicePriceAlertSummary(
  invoice: InvoiceRecord,
  allInvoices: InvoiceRecord[] | undefined,
  lang: Language,
): InvoicePriceAlertSummary {
  const activePriceHikes: ActivePriceHikeItemAlert[] = [];
  const activeCheckPrices: ActiveCheckPriceItemAlert[] = [];
  const activePriceHikeByIndex = new Map<number, ActivePriceHikeItemAlert>();
  const activeCheckPriceByIndex = new Map<number, ActiveCheckPriceItemAlert>();
  if (!invoice || !Array.isArray(invoice.items) || invoice.items.length === 0) {
    return {
      priceCheckCount: 0,
      priceHikeCount: 0,
      maxHikePercent: 0,
      activePriceHikes,
      activeCheckPrices,
      activePriceHikeByIndex,
      activeCheckPriceByIndex,
    };
  }
  const historyMap = buildSupplierItemHistoryMap(invoice, allInvoices);
  let maxHikePercent = 0;

  for (let idx = 0; idx < invoice.items.length; idx += 1) {
    const item = invoice.items[idx];
    const skuKey = normSkuKey(item);
    const nameKey = normalizeOcrProductName(item.nameEn || item.nameZh);
    const historyEntry = lookupItemPriceHistory(item, historyMap);
    if (!isItemAlertDismissed(invoice, item, 'priceCheck')) {
      const checkDetails = getLineItemCheckDetails({
        item,
        currency: invoice.currency,
        historyEntry,
        lang,
      });
      if (checkDetails.flagged) {
        const entry: ActiveCheckPriceItemAlert = {
          itemIndex: idx,
          skuKey,
          nameKey,
          reasons: checkDetails.reasons,
        };
        activeCheckPrices.push(entry);
        activeCheckPriceByIndex.set(idx, entry);
      }
    }
    if (!isItemAlertDismissed(invoice, item, 'priceHike')) {
      const hikePct = getItemPriceHikePercent(item, historyEntry);
      const q = Number(item.quantity) || 0;
      const tp = Number(item.totalPrice) || 0;
      const currPrice = Number(item.unitPrice) || (tp > 0 && q > 0 ? tp / q : 0);
      const prevPrice = Number(historyEntry?.prevPrice) || 0;
      const prevDate = String(historyEntry?.prevDate || '').trim();
      if (
        hikePct > 0 &&
        Number.isFinite(currPrice) &&
        currPrice > 0 &&
        Number.isFinite(prevPrice) &&
        prevPrice > 0
      ) {
        const entry: ActivePriceHikeItemAlert = {
          itemIndex: idx,
          skuKey,
          nameKey,
          percent: hikePct,
          prevPrice,
          currPrice,
          prevDate,
        };
        activePriceHikes.push(entry);
        activePriceHikeByIndex.set(idx, entry);
        if (hikePct > maxHikePercent) maxHikePercent = hikePct;
      }
    }
  }

  return {
    priceCheckCount: activeCheckPrices.length,
    priceHikeCount: activePriceHikes.length,
    maxHikePercent,
    activePriceHikes,
    activeCheckPrices,
    activePriceHikeByIndex,
    activeCheckPriceByIndex,
  };
}

export function buildAllInvoicesPriceAlertMap(
  allInvoices: InvoiceRecord[] | undefined,
  lang: Language,
  skuAliasesBySupplier?: Map<string, Record<string, string>>,
): Map<string, InvoicePriceAlertSummary> {
  const result = new Map<string, InvoicePriceAlertSummary>();
  if (!Array.isArray(allInvoices) || allInvoices.length === 0) return result;

  const bySupplier = new Map<string, InvoiceRecord[]>();
  for (const inv of allInvoices) {
    const supKey = normKey(inv.supplier);
    if (!supKey) continue;
    const list = bySupplier.get(supKey);
    if (list) list.push(inv);
    else bySupplier.set(supKey, [inv]);
  }

  bySupplier.forEach((supInvoices, supKey) => {
    const supSkuAliases = skuAliasesBySupplier?.get(supKey);
    supInvoices.sort((a, b) => {
      const rawA = String(a.date || '').trim();
      const rawB = String(b.date || '').trim();
      const tsA = rawA && rawA !== '—' ? Date.parse(rawA) || 0 : 0;
      const tsB = rawB && rawB !== '—' ? Date.parse(rawB) || 0 : 0;
      if (tsA !== tsB) return tsA - tsB;
      return (Number(a.createdAtMs) || 0) - (Number(b.createdAtMs) || 0);
    });
    const entriesByItem = new Map<
      string,
      Array<{
        invoiceId: string;
        price: number;
        date: string;
        ts: number;
        createdAtMs: number;
        skuKey: string;
        rawName: string;
      }>
    >();

    for (const inv of supInvoices) {
      const rawDate = String(inv.date || '').trim();
      const ts = rawDate && rawDate !== '—' ? Date.parse(rawDate) || 0 : 0;
      const createdAtMs = Number(inv.createdAtMs) || 0;
      const cleanDate = rawDate && rawDate !== '—' ? rawDate : '';
      for (const it of inv.items) {
        if (isNonProductLine(it) || isMathMismatchedHistoryLine(it)) continue;
        const q = Number(it.quantity) || 0;
        const up = Number(it.unitPrice) || 0;
        const tp = Number(it.totalPrice) || 0;
        if (q <= 0 || up <= 0 || tp <= 0) continue;
        const skuKey = normSkuKey(it);
        const rawName = String(it.nameEn || it.nameZh || '').trim();
        const nameKey = normalizeOcrProductName(rawName);
        const entry = {
          invoiceId: inv.id,
          price: up,
          date: cleanDate,
          ts,
          createdAtMs,
          skuKey,
          rawName,
        };
        if (skuKey) {
          const arr = entriesByItem.get(skuKey);
          if (arr) arr.push(entry);
          else entriesByItem.set(skuKey, [entry]);
        }
        if (nameKey) {
          const arr = entriesByItem.get(nameKey);
          if (arr) arr.push(entry);
          else entriesByItem.set(nameKey, [entry]);
        }
      }
    }

    // Pre-sort each item's entries descending by timestamp once
    entriesByItem.forEach((arr) => {
      arr.sort((a, b) => {
        if (b.ts !== a.ts) return b.ts - a.ts;
        return b.createdAtMs - a.createdAtMs;
      });
    });

    for (const inv of supInvoices) {
      if (
        (inv.priceHikeDismissed && inv.priceCheckDismissed) ||
        !Array.isArray(inv.items) ||
        inv.items.length === 0
      ) {
        continue;
      }

      const activePriceHikes: ActivePriceHikeItemAlert[] = [];
      const activeCheckPrices: ActiveCheckPriceItemAlert[] = [];
      const activePriceHikeByIndex = new Map<number, ActivePriceHikeItemAlert>();
      const activeCheckPriceByIndex = new Map<number, ActiveCheckPriceItemAlert>();
      let maxHikePercent = 0;

      for (let idx = 0; idx < inv.items.length; idx += 1) {
        const item = inv.items[idx];
        if (isNonProductLine(item)) continue;
        const rawSkuClean = normSkuKey(item).replace(/^sku:/, '');
        const aliasedRaw =
          rawSkuClean && supSkuAliases
            ? supSkuAliases[rawSkuClean] ||
              supSkuAliases[String(item.sku || item.itemCode || '').trim()] ||
              ''
            : '';
        const aliasedClean = String(aliasedRaw)
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '');
        const skuKey = aliasedClean
          ? `sku:${aliasedClean}`
          : rawSkuClean
            ? `sku:${rawSkuClean}`
            : '';
        const currName = String(item.nameEn || item.nameZh || '').trim();
        const nameKey = normalizeOcrProductName(currName);
        const skuEntries = skuKey ? entriesByItem.get(skuKey) : undefined;
        const invRawDate = String(inv.date || '').trim();
        const invTs =
          invRawDate && invRawDate !== '—' ? Date.parse(invRawDate) || 0 : 0;
        const invCreatedAtMs = Number(inv.createdAtMs) || 0;
        const isPriorEntry = (e: {
          invoiceId: string;
          ts: number;
          createdAtMs: number;
        }) => {
          if (e.invoiceId === inv.id) return false;
          if (invTs > 0 && e.ts > 0) {
            if (e.ts < invTs) return true;
            if (e.ts > invTs) return false;
            return (
              e.createdAtMs > 0 &&
              invCreatedAtMs > 0 &&
              e.createdAtMs < invCreatedAtMs
            );
          }
          return true;
        };
        const hasPriorSkuEntry = Boolean(
          skuEntries?.some(
            (e) =>
              isPriorEntry(e) &&
              areDescriptionsCompatible(currName, e.rawName),
          ),
        );
        const allEntries = hasPriorSkuEntry
          ? skuEntries
          : nameKey
            ? entriesByItem.get(nameKey)
            : undefined;
        let historyEntry: ItemPriceHistoryEntry | undefined;

        if (allEntries && allEntries.length > 0) {
          const otherPrices: number[] = [];
          let latestOther: { price: number; date: string } | undefined;
          for (const e of allEntries) {
            if (!isPriorEntry(e)) continue;
            if (skuKey && e.skuKey && e.skuKey !== skuKey) continue;
            if (!areDescriptionsCompatible(currName, e.rawName)) continue;
            if (!latestOther) latestOther = { price: e.price, date: e.date };
            otherPrices.push(e.price);
          }
          if (otherPrices.length > 0) {
            otherPrices.sort((a, b) => a - b);
            const mid = Math.floor(otherPrices.length / 2);
            const median =
              otherPrices.length % 2 === 0
                ? (otherPrices[mid - 1] + otherPrices[mid]) / 2
                : otherPrices[mid];
            historyEntry = {
              median,
              prevPrice: latestOther?.price ?? median,
              prevDate: latestOther?.date ?? '',
            };
          }
        }

        if (!isItemAlertDismissed(inv, item, 'priceCheck')) {
          const checkDetails = getLineItemCheckDetails({
            item,
            currency: inv.currency,
            historyEntry,
            lang,
          });
          if (checkDetails.flagged) {
            const entry: ActiveCheckPriceItemAlert = {
              itemIndex: idx,
              skuKey,
              nameKey,
              reasons: checkDetails.reasons,
            };
            activeCheckPrices.push(entry);
            activeCheckPriceByIndex.set(idx, entry);
          }
        }
        if (!isItemAlertDismissed(inv, item, 'priceHike')) {
          const hikePct = getItemPriceHikePercent(item, historyEntry);
          const q = Number(item.quantity) || 0;
          const tp = Number(item.totalPrice) || 0;
          const currPrice =
            Number(item.unitPrice) || (tp > 0 && q > 0 ? tp / q : 0);
          const prevPrice = Number(historyEntry?.prevPrice) || 0;
          const prevDate = String(historyEntry?.prevDate || '').trim();
          if (
            hikePct > 0 &&
            Number.isFinite(currPrice) &&
            currPrice > 0 &&
            Number.isFinite(prevPrice) &&
            prevPrice > 0
          ) {
            const entry: ActivePriceHikeItemAlert = {
              itemIndex: idx,
              skuKey,
              nameKey,
              percent: hikePct,
              prevPrice,
              currPrice,
              prevDate,
            };
            activePriceHikes.push(entry);
            activePriceHikeByIndex.set(idx, entry);
            if (hikePct > maxHikePercent) maxHikePercent = hikePct;
          }
        }
      }

      if (activeCheckPrices.length > 0 || activePriceHikes.length > 0) {
        result.set(inv.id, {
          priceCheckCount: activeCheckPrices.length,
          priceHikeCount: activePriceHikes.length,
          maxHikePercent,
          activePriceHikes,
          activeCheckPrices,
          activePriceHikeByIndex,
          activeCheckPriceByIndex,
        });
      }
    }
  });

  return result;
}

export interface PreSavePriceCheckIssue {
  itemIndex: number;
  itemName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  lineTotalAsUnitPrice: boolean;
  mathMismatch: boolean;
  priceSpike: boolean;
  spikePercent: number;
  prevPrice: number;
  suggestedUnitPrice: number | null;
  suggestedTotalPrice: number | null;
  matchedTier?: 1 | 2 | 3;
  confidence?: number;
  canonicalSku?: string;
  autoLinkedSku?: string | null;
  reasons: string[];
}

export interface PreSavePriceCheckResult {
  hasIssues: boolean;
  issues: PreSavePriceCheckIssue[];
  subtotalWarning: string | null;
}

export function evaluatePreSavePriceChecks({
  supplier,
  currency = 'JMD',
  items,
  subtotal = 0,
  invoiceTotal = 0,
  taxAmount = 0,
  discountAmount = 0,
  existingInvoices,
  supplierSkuAliases,
  lang = 'en',
}: {
  supplier: string;
  currency?: string;
  items: InvoiceLineItem[];
  subtotal?: number;
  invoiceTotal?: number;
  taxAmount?: number;
  discountAmount?: number;
  existingInvoices?: InvoiceRecord[];
  supplierSkuAliases?: Record<string, string>;
  lang?: Language;
}): PreSavePriceCheckResult {
  const issues: PreSavePriceCheckIssue[] = [];
  const safeItems = Array.isArray(items) ? items : [];
  const curr = currencyPrefix(currency);

  const syntheticInvoice: InvoiceRecord = {
    id: '__presave__',
    supplier: String(supplier || '').trim(),
    invoiceNumber: '',
    date: new Date().toISOString().slice(0, 10),
    dueDate: '',
    status: 'due',
    subtotal: 0,
    total: Number(invoiceTotal) || 0,
    taxAmount: Number(taxAmount) || 0,
    currency,
    imageUrl: '',
    storagePath: '',
    scannedByActor: '',
    items: safeItems,
  };
  const historyMap = buildSupplierItemHistoryMap(syntheticInvoice, existingInvoices);

  let itemsSum = 0;
  for (let idx = 0; idx < safeItems.length; idx += 1) {
    const it = safeItems[idx];
    const qty = Number(it.quantity) || 0;
    const unitPrice = Number(it.unitPrice) || 0;
    const lineTotal = Number(it.totalPrice) || 0;
    itemsSum += lineTotal;

    if (isNonProductLine(it) || qty <= 0) continue;

    const reasons: string[] = [];
    const resolvedMatch = resolveItemHistoryMatch(
      it,
      historyMap,
      supplierSkuAliases,
    );
    const historyEntry = resolvedMatch?.entry;
    const prevPrice = historyEntry?.prevPrice ?? historyEntry?.median ?? 0;

    const lineTotalAsUnitPrice =
      qty > 1 &&
      unitPrice > 0 &&
      ((lineTotal > 0 && Math.abs(unitPrice - lineTotal) < 0.01) ||
        (invoiceTotal > 0 &&
          qty * unitPrice > invoiceTotal * 1.15 &&
          unitPrice <= invoiceTotal * 1.05));

    if (lineTotalAsUnitPrice) {
      reasons.push(
        lang === 'zh'
          ? `单价可能误填为行总价：数量 ${qty}，单价 ${curr}${fmtMoney(unitPrice)} 与总价相近`
          : `Line total may be recorded as unit price (qty ${qty}, unit ${curr}${fmtMoney(unitPrice)})`,
      );
    }

    const mathMismatch =
      qty > 0 &&
      unitPrice > 0 &&
      lineTotal > 0 &&
      Math.abs(qty * unitPrice - lineTotal) > 0.02;

    if (mathMismatch) {
      reasons.push(
        lang === 'zh'
          ? `金额不符：${qty} × ${curr}${fmtMoney(unitPrice)} = ${curr}${fmtMoney(qty * unitPrice)}（行总价 ${curr}${fmtMoney(lineTotal)}）`
          : `Math mismatch: ${qty} × ${curr}${fmtMoney(unitPrice)} = ${curr}${fmtMoney(qty * unitPrice)} (line shows ${curr}${fmtMoney(lineTotal)})`,
      );
    }

    const rawSpikePct =
      prevPrice > 0 && unitPrice > 0
        ? ((unitPrice - prevPrice) / prevPrice) * 100
        : 0;
    const priceSpike =
      prevPrice > 0 &&
      unitPrice > 0 &&
      Math.abs(unitPrice - prevPrice) >= 0.01 &&
      ((unitPrice - prevPrice) / prevPrice >= 0.25 || unitPrice >= prevPrice * 2);

    if (priceSpike) {
      const pct = Math.round(rawSpikePct);
      reasons.push(
        lang === 'zh'
          ? `单价大幅上涨 +${pct}%：上次 ${curr}${fmtMoney(prevPrice)} → 本次 ${curr}${fmtMoney(unitPrice)}`
          : `Supplier price spike (+${pct}%): prev ${curr}${fmtMoney(prevPrice)} → ${curr}${fmtMoney(unitPrice)}`,
      );
    }

    if (reasons.length > 0) {
      const canDivideByQty =
        qty > 1 &&
        (lineTotalAsUnitPrice ||
          mathMismatch ||
          (priceSpike && unitPrice > prevPrice * 1.5));
      const baseForDivide = lineTotal > 0 ? lineTotal : unitPrice;
      const suggestedUnitPrice = canDivideByQty
        ? Math.round((baseForDivide / qty) * 100) / 100
        : null;
      const suggestedTotalPrice = mathMismatch
        ? Math.round(qty * unitPrice * 100) / 100
        : null;

      issues.push({
        itemIndex: idx,
        itemName: String(it.nameEn || it.nameZh || `Item #${idx + 1}`).trim(),
        quantity: qty,
        unitPrice,
        totalPrice: lineTotal,
        lineTotalAsUnitPrice,
        mathMismatch,
        priceSpike,
        spikePercent: priceSpike ? Math.round(rawSpikePct) : 0,
        prevPrice,
        suggestedUnitPrice,
        suggestedTotalPrice,
        matchedTier: resolvedMatch?.tier,
        confidence: resolvedMatch?.confidence,
        canonicalSku: resolvedMatch?.canonicalSku || undefined,
        autoLinkedSku: resolvedMatch?.autoLinkedSku || null,
        reasons,
      });
    }
  }

  let subtotalWarning: string | null = null;
  if (safeItems.length > 0 && invoiceTotal > 0 && itemsSum > 0) {
    const cleanTax = Number(taxAmount) || 0;
    const cleanDiscount = Number(discountAmount) || 0;
    const cleanSubtotal = Number(subtotal) || 0;
    const matchesWithTax =
      Math.abs(itemsSum + cleanTax - cleanDiscount - invoiceTotal) <=
      Math.max(1.0, invoiceTotal * 0.02);
    const matchesExplicitSubtotal =
      cleanSubtotal > 0 &&
      Math.abs(itemsSum - cleanSubtotal) <= Math.max(1.0, cleanSubtotal * 0.02);
    const matchesTotalDirect =
      Math.abs(itemsSum - invoiceTotal) <= Math.max(1.0, invoiceTotal * 0.02);
    if (!matchesWithTax && !matchesExplicitSubtotal && !matchesTotalDirect) {
      subtotalWarning =
        lang === 'zh'
          ? `明细合计（${curr}${fmtMoney(itemsSum)}）与发票小计/总额（${curr}${fmtMoney(invoiceTotal)}）不一致`
          : `Sum of line items (${curr}${fmtMoney(itemsSum)}) differs from invoice total (${curr}${fmtMoney(invoiceTotal)})`;
    }
  }

  return {
    hasIssues: issues.length > 0 || Boolean(subtotalWarning),
    issues,
    subtotalWarning,
  };
}
