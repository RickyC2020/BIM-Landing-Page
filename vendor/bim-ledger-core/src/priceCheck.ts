import { getDuplicateInvoiceIds, normalizeDuplicateSupplierKey } from './duplicates';
import {
  extractPackMultipliersFromDescription,
  isTaxInclusiveLineMathValid,
  parseSafeNumber,
  reconcileCasePackLineMath,
} from './documentAiPipeline';
import { toTimestamp } from './reorderForecast';
import { LEDGER_RULES } from './rules';
import type {
  ActiveCheckPriceItemAlert,
  ActivePriceHikeItemAlert,
  InvoicePriceAlertSummary,
  ItemPriceHistoryEntry,
  LedgerAlertsEvaluationResult,
  LedgerInvoiceRecord,
  LedgerLanguage,
  LedgerLineItem,
  LedgerRowAlertSummary,
  LineItemCheckDetails,
  PreSavePriceCheckIssue,
  PreSavePriceCheckResult,
  ResolvedItemHistoryMatch,
} from './types';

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

const WEIGHT_OR_KEG_UOM_RE =
  /^(?:kgs?|kilos?|kilograms?|lbs?|pounds?|g|gm|gms|grams?|oz|ozs|l|lt|ltr|ltrs|liters?|litres?|gals?|gallons?|kegs?|drums?|casks?)$/i;

const WEIGHT_OR_KEG_DESC_RE =
  /(?:\/\s*(?:kg|lb|kilo|l|ltr)\b|\b(?:per\s+(?:kg|lb|kilo|pound|l|ltr)|catch\s*weight|by\s+weight|kegs?)\b)/i;

function isWeightOrKegBilledItem(
  item: LedgerLineItem | null | undefined,
  rawName: string,
): boolean {
  const cleanUom = String(item?.uom || '').trim();
  if (cleanUom && WEIGHT_OR_KEG_UOM_RE.test(cleanUom)) return true;
  if (rawName && WEIGHT_OR_KEG_DESC_RE.test(rawName)) return true;
  const w = parseNum(item?.netWeight ?? item?.weight);
  return w > 0;
}

function getDecimalPlaces(n: number): number {
  if (!Number.isFinite(n) || Number.isInteger(n)) return 0;
  const s = n.toString();
  const dotIdx = s.indexOf('.');
  if (dotIdx < 0) return 0;
  return Math.min(4, s.length - dotIdx - 1);
}

function computeLineMathTolerance(
  qty: number,
  unitPrice: number,
  lineTotal: number,
  isWeightItem: boolean,
): number {
  const baseTol = Math.max(0.2, Number((qty * 0.006).toFixed(2)));
  if (qty > 0 && !Number.isInteger(qty) && unitPrice > 0 && lineTotal > 0) {
    const decimals = getDecimalPlaces(qty);
    const halfStep = decimals <= 1 ? 0.05 : decimals === 2 ? 0.005 : 0.0005;
    const qtyRoundingAllowance = Math.min(
      halfStep * unitPrice * 1.05,
      Math.max(baseTol, lineTotal * 0.015),
    );
    return Math.max(baseTol, Number(qtyRoundingAllowance.toFixed(2)));
  }
  if (isWeightItem && lineTotal > 0) {
    return Math.max(baseTol, Number((lineTotal * 0.002).toFixed(2)));
  }
  return baseTol;
}

function isExplicitWeightLineValid(
  item: LedgerLineItem | null | undefined,
  unitPrice: number,
  lineTotal: number,
  taxRate: number | null,
): boolean {
  const w = parseNum(item?.netWeight ?? item?.weight);
  if (w <= 0 || unitPrice <= 0 || lineTotal <= 0) return false;
  const tol = computeLineMathTolerance(w, unitPrice, lineTotal, true);
  if (Math.abs(w * unitPrice - lineTotal) <= tol) return true;
  return isTaxInclusiveLineMathValid({
    quantity: w,
    unitPrice,
    totalAmount: lineTotal,
    gctAmount: item?.gctAmount,
    taxRate,
  }).valid;
}

function isLineDiscountMathValid(
  item: LedgerLineItem | null | undefined,
  qty: number,
  unitPrice: number,
  lineTotal: number,
  tol: number,
): boolean {
  if (!item || qty <= 0 || unitPrice <= 0 || lineTotal <= 0) return false;
  const gross = qty * unitPrice;
  const discAmt = parseNum(item.discountAmount ?? item.discount);
  if (discAmt > 0 && Math.abs(gross - discAmt - lineTotal) <= tol) {
    return true;
  }
  const discPct = parseNum(item.discountPercent ?? item.discountPct);
  if (
    discPct > 0 &&
    discPct < 100 &&
    Math.abs(gross * (1 - discPct / 100) - lineTotal) <= Math.max(tol, lineTotal * 0.002)
  ) {
    return true;
  }
  return false;
}

function isReverseTaxInclusiveUnitValid(
  qty: number,
  unitPrice: number,
  lineTotal: number,
  effectiveTaxRate: number | null,
  invoiceTotalsReconcile: boolean,
  cleanTax: number,
): boolean {
  if (!invoiceTotalsReconcile || qty <= 0 || unitPrice <= 0 || lineTotal <= 0) {
    return false;
  }
  if (cleanTax <= 0 && effectiveTaxRate === null) return false;
  const gross = qty * unitPrice;
  if (gross <= lineTotal) return false;
  const rates = [0.15];
  if (effectiveTaxRate !== null && effectiveTaxRate >= 0.04 && effectiveTaxRate <= 0.35) {
    rates.push(effectiveTaxRate);
  }
  const tol = Math.max(0.2, Number((qty * 0.006).toFixed(2)), lineTotal * 0.002);
  for (const rate of rates) {
    const grossFromPreTax = Math.round(lineTotal * (1 + rate) * 100) / 100;
    if (Math.abs(grossFromPreTax - gross) <= tol) {
      return true;
    }
  }
  return false;
}

function isCatchWeightLineValid(
  item: LedgerLineItem | null | undefined,
  rawName: string,
  qty: number,
  unitPrice: number,
  lineTotal: number,
  invoiceTotalsReconcile: boolean,
): boolean {
  if (!invoiceTotalsReconcile) return false;
  if (!isWeightOrKegBilledItem(item, rawName)) return false;
  if (qty <= 0 || unitPrice <= 0 || lineTotal <= qty * unitPrice) return false;

  const ratio = lineTotal / (qty * unitPrice);
  const impliedUnits = lineTotal / unitPrice;
  const roundedImplied = Math.round(impliedUnits);
  // Do not suppress small off-by-1 / off-by-2 integer quantity OCR typos
  if (
    roundedImplied >= 1 &&
    Math.abs(roundedImplied * unitPrice - lineTotal) <= 0.02 &&
    Math.abs(roundedImplied - qty) <= 2
  ) {
    return false;
  }
  if (ratio >= 1.5 && ratio <= 500) {
    return true;
  }
  // Single-container fractional catch weight (e.g. 1 piece/pack weighing 1.35 kg)
  if (
    qty === 1 &&
    ratio > 1.05 &&
    ratio < 1.5 &&
    Math.abs(impliedUnits - roundedImplied) >= 0.02
  ) {
    return true;
  }
  return false;
}

const STANDARD_PACK_CASE_MULTIPLIERS = new Set<number>([
  4, 6, 8, 10, 12, 15, 16, 18, 20, 24, 25, 30, 32, 36, 40, 48, 50, 60, 72, 96, 100,
]);

export function isPackCaseUomTransition(
  unitPrice: number,
  prevPrice: number,
  description?: string | null,
  prevDescription?: string | null,
): boolean {
  if (unitPrice <= 0 || prevPrice <= 0) return false;
  const ratio =
    unitPrice >= prevPrice ? unitPrice / prevPrice : prevPrice / unitPrice;
  if (!Number.isFinite(ratio) || ratio < 1.96 || ratio > 102) return false;

  const rounded = Math.round(ratio);
  if (rounded < 2 || rounded > 100) return false;
  if (Math.abs(ratio - rounded) / rounded > 0.02) return false;

  const descMultipliers = [
    ...extractPackMultipliersFromDescription(String(description || '')),
    ...extractPackMultipliersFromDescription(String(prevDescription || '')),
  ];
  if (descMultipliers.includes(rounded)) return true;
  if (STANDARD_PACK_CASE_MULTIPLIERS.has(rounded)) return true;
  return false;
}

export interface PackNormalizedComparison {
  currPrice: number;
  prevPrice: number;
  packMultiplier: number | null;
  wasNormalized: boolean;
  isAmbiguous: boolean;
  isUomTransition: boolean;
}

export function resolvePackNormalizedComparison({
  unitPrice,
  prevPrice,
  description,
  prevDescription,
  packSizeHint,
}: {
  unitPrice: number;
  prevPrice: number;
  description?: string | null;
  prevDescription?: string | null;
  packSizeHint?: string | null;
}): PackNormalizedComparison {
  const safeCurr = Number.isFinite(unitPrice) && unitPrice > 0 ? unitPrice : 0;
  const safePrev = Number.isFinite(prevPrice) && prevPrice > 0 ? prevPrice : 0;
  if (safeCurr <= 0 || safePrev <= 0) {
    return {
      currPrice: safeCurr,
      prevPrice: safePrev,
      packMultiplier: null,
      wasNormalized: false,
      isAmbiguous: false,
      isUomTransition: false,
    };
  }

  const descMultipliers = Array.from(
    new Set(
      [
        ...extractPackMultipliersFromDescription(String(description || '')),
        ...extractPackMultipliersFromDescription(String(prevDescription || '')),
        ...extractPackMultipliersFromDescription(String(packSizeHint || '')),
      ].filter((m) => Number.isInteger(m) && m >= 2),
    ),
  );

  // When explicit pack count N is missing or conflicting (e.g. 12x vs 24x), do not
  // guess via STANDARD_PACK_CASE_MULTIPLIERS for variance math; fall back cleanly
  // to isPackCaseUomTransition suppression.
  if (descMultipliers.length !== 1) {
    return {
      currPrice: safeCurr,
      prevPrice: safePrev,
      packMultiplier: null,
      wasNormalized: false,
      isAmbiguous: true,
      isUomTransition: isPackCaseUomTransition(
        safeCurr,
        safePrev,
        description,
        prevDescription,
      ),
    };
  }

  const n = descMultipliers[0];
  const ratio =
    safeCurr >= safePrev ? safeCurr / safePrev : safePrev / safeCurr;
  const fitsScaleTransition =
    Number.isFinite(ratio) && ratio >= n * 0.5 && ratio <= n * 2.0;

  if (!fitsScaleTransition) {
    return {
      currPrice: safeCurr,
      prevPrice: safePrev,
      packMultiplier: n,
      wasNormalized: false,
      isAmbiguous: false,
      isUomTransition: isPackCaseUomTransition(
        safeCurr,
        safePrev,
        description,
        prevDescription,
      ),
    };
  }

  const normCurr =
    safeCurr >= safePrev ? Math.round((safeCurr / n) * 100) / 100 : safeCurr;
  const normPrev =
    safePrev > safeCurr ? Math.round((safePrev / n) * 100) / 100 : safePrev;

  return {
    currPrice: normCurr,
    prevPrice: normPrev,
    packMultiplier: n,
    wasNormalized: true,
    isAmbiguous: false,
    isUomTransition: false,
  };
}

function parseNum(v: unknown): number {
  return parseSafeNumber(v, 0);
}

function getInvSupplier(inv: LedgerInvoiceRecord): string {
  return String(
    inv.companyName ?? inv.storeName ?? inv.supplierName ?? inv.supplier ?? '',
  ).trim();
}

function getInvDate(inv: LedgerInvoiceRecord): string {
  return String(inv.invoiceDate ?? inv.date ?? '').trim();
}

function parseDateMs(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return raw < 1e11 ? raw * 1000 : raw;
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as { toDate?: () => Date; seconds?: number; _seconds?: number };
    if (typeof obj.toDate === 'function') {
      const d = obj.toDate();
      if (d instanceof Date && Number.isFinite(d.getTime())) return d.getTime();
    }
    const secs = typeof obj.seconds === 'number' ? obj.seconds : obj._seconds;
    if (typeof secs === 'number' && Number.isFinite(secs) && secs > 0) {
      return secs * 1000;
    }
  }
  const s = String(raw || '').trim();
  if (!s || s === '—') return 0;
  const parsed = Date.parse(s);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function resolveLineValues(
  item: LedgerLineItem | null | undefined,
  options?: { preserveExplicitUnitPrice?: boolean },
): { qty: number; unitPrice: number; totalPrice: number } {
  if (!item) return { qty: 0, unitPrice: 0, totalPrice: 0 };
  const qty = parseNum(item.quantity ?? item.qty);
  const explicitUnit = parseNum(item.unitPrice);
  const rawTotal = parseNum(item.totalPrice ?? item.price);
  let unitPrice = explicitUnit;
  let totalPrice = rawTotal;

  if (options?.preserveExplicitUnitPrice) {
    if (unitPrice <= 0 && totalPrice > 0 && qty > 0) {
      unitPrice = totalPrice / qty;
    }
    if (totalPrice <= 0 && unitPrice > 0 && qty > 0) {
      totalPrice = unitPrice * qty;
    }
  } else {
    if (unitPrice <= 0 && totalPrice > 0 && qty > 0) {
      unitPrice = totalPrice / qty;
    }
    if (totalPrice <= 0 && unitPrice > 0 && qty > 0) {
      totalPrice = unitPrice * qty;
    }
  }

  return {
    qty: Number.isFinite(qty) ? qty : 0,
    unitPrice: Number.isFinite(unitPrice) ? unitPrice : 0,
    totalPrice: Number.isFinite(totalPrice) ? totalPrice : 0,
  };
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

export function isNonProductLine(
  item: Pick<LedgerLineItem, 'nameEn' | 'nameZh' | 'name' | 'description' | 'itemName'>,
): boolean {
  const names = [item?.nameEn, item?.nameZh, item?.name, item?.description, item?.itemName]
    .map((n) => String(n || '').trim())
    .filter(Boolean);
  if (names.length === 0) return true;
  return names.some((n) => NON_PRODUCT_LINE_PATTERNS.some((re) => re.test(n)));
}

function getRawItemSku(item: LedgerLineItem): string {
  return String(
    item?.sku || item?.skuCode || item?.itemCode || item?.item_code || item?.code || '',
  ).trim();
}

function getRawItemName(item: LedgerLineItem): string {
  return String(
    item?.nameEn || item?.name || item?.description || item?.itemName || item?.nameZh || '',
  ).trim();
}

function normSkuKey(item: LedgerLineItem): string {
  const raw = getRawItemSku(item);
  if (!raw || SKU_PLACEHOLDER_RE.test(raw)) return '';
  const cleaned = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  return cleaned ? `sku:${cleaned}` : '';
}

function normalizeOcrProductName(raw: string | undefined | null): string {
  let s = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\bQUAVA\b/g, 'GUAVA')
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
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
}

function fmtMoney(n: number): string {
  return n.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function currencyPrefix(currency: string | null | undefined): string {
  const clean = String(currency || '').trim().toUpperCase();
  return `${clean || 'JMD'} `;
}

function isMathMismatchedHistoryLine(item: LedgerLineItem): boolean {
  const { qty, unitPrice: up, totalPrice: tp } = resolveLineValues(item);
  if (qty <= 1 || up <= 0 || tp <= 0) return false;
  return Math.abs(qty * up - tp) / tp > LEDGER_RULES.HISTORY_MISMATCH_EXCLUDE_REL;
}

export function buildSupplierItemHistoryMap(
  invoice: LedgerInvoiceRecord,
  allInvoices?: LedgerInvoiceRecord[],
): Map<string, ItemPriceHistoryEntry> {
  const map = new Map<string, ItemPriceHistoryEntry>();
  if (!invoice || !Array.isArray(allInvoices)) return map;

  const targetSup = normKey(getInvSupplier(invoice));
  if (!targetSup) return map;

  const currentTs = parseDateMs(getInvDate(invoice) || invoice.createdAt);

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
    if (!inv || inv.deleted || inv.isDeleted || inv.deletedAt) return;
    if (invoice.id && inv.id === invoice.id) return;
    if (normKey(getInvSupplier(inv)) !== targetSup) return;
    const rawDate = getInvDate(inv);
    const ts = parseDateMs(rawDate || inv.createdAt);
    if (currentTs > 0 && ts > 0 && ts >= currentTs) return;
    const invItems = Array.isArray(inv.items) ? inv.items : [];
    invItems.forEach((it) => {
      if (isNonProductLine(it) || isMathMismatchedHistoryLine(it)) return;
      const { qty: q, unitPrice: up, totalPrice: tp } = resolveLineValues(it);
      if (q <= 0 || up <= 0 || tp <= 0) return;
      const skuKey = normSkuKey(it);
      const rawSku = getRawItemSku(it);
      const rawName = getRawItemName(it);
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
  item: LedgerLineItem;
  currency: string | null | undefined;
  historyEntry?: ItemPriceHistoryEntry;
  lang: LedgerLanguage;
}): LineItemCheckDetails {
  const { qty, unitPrice, totalPrice: lineTotal } = resolveLineValues(item);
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

  const rawName = getRawItemName(item);
  const expectedTotal = qty * unitPrice;
  const diff = lineTotal - expectedTotal;
  const isWeightItem = isWeightOrKegBilledItem(item, rawName);
  const lineCheckTol = Math.max(
    LEDGER_RULES.LINE_MATH_CHECK_MIN_TOLERANCE,
    lineTotal * LEDGER_RULES.LINE_MATH_CHECK_REL_TOLERANCE,
    computeLineMathTolerance(qty, unitPrice, lineTotal, isWeightItem),
  );
  const isPromoOrCasePack =
    Boolean(item?.isPromotional || item?.isSample || item?.isCasePackPricing) ||
    reconcileCasePackLineMath({
      quantity: qty,
      unitPrice,
      totalAmount: lineTotal,
      gctAmount: item?.gctAmount,
      description: rawName,
      uom: item?.uom,
      casePackMultiplier: item?.casePackMultiplier,
      requireDescriptionMatch: true,
    }).mode === 'case_pack' ||
    isExplicitWeightLineValid(item, unitPrice, lineTotal, null) ||
    isLineDiscountMathValid(item, qty, unitPrice, lineTotal, lineCheckTol);
  const isTaxInclusiveValid =
    item?.taxMode === 'tax_inclusive' ||
    isTaxInclusiveLineMathValid({
      quantity: qty,
      unitPrice,
      totalAmount: lineTotal,
      gctAmount: item?.gctAmount,
    }).valid;
  const mathMismatch =
    !isPromoOrCasePack &&
    !isTaxInclusiveValid &&
    qty > 0 &&
    unitPrice > 0 &&
    lineTotal > 0 &&
    Math.abs(diff) > lineCheckTol;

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
  const rawPrevPrice = historyEntry?.prevPrice ?? histMedian;
  const prevDate = historyEntry?.prevDate ?? '';

  const rawQtyMultipliedUnitError =
    rawPrevPrice > 0 &&
    unitPrice > 0 &&
    Math.abs(unitPrice - rawPrevPrice) >= 0.01 &&
    qty > 1 &&
    Math.abs(unitPrice - rawPrevPrice * qty) <=
      Math.max(1.0, rawPrevPrice * qty * 0.08);

  const packCmp = !rawQtyMultipliedUnitError
    ? resolvePackNormalizedComparison({
        unitPrice,
        prevPrice: rawPrevPrice,
        description: rawName,
        prevDescription: historyEntry?.nameNorm,
        packSizeHint: historyEntry?.packSize,
      })
    : {
        currPrice: unitPrice,
        prevPrice: rawPrevPrice,
        packMultiplier: null,
        wasNormalized: false,
        isAmbiguous: false,
        isUomTransition: false,
      };

  const cmpUnitPrice = packCmp.currPrice;
  const cmpPrevPrice = packCmp.prevPrice;
  const cmpMedian =
    packCmp.wasNormalized && packCmp.packMultiplier && histMedian > 0
      ? rawPrevPrice > unitPrice &&
        histMedian >= unitPrice * (packCmp.packMultiplier * 0.5)
        ? Math.round((histMedian / packCmp.packMultiplier) * 100) / 100
        : unitPrice > rawPrevPrice &&
            histMedian <= unitPrice / (packCmp.packMultiplier * 0.5)
          ? histMedian
          : histMedian
      : histMedian;

  const rawPctChange =
    cmpPrevPrice > 0 && cmpUnitPrice > 0
      ? ((cmpUnitPrice - cmpPrevPrice) / cmpPrevPrice) * 100
      : 0;
  const hasMaterialPriceDelta =
    cmpPrevPrice > 0 &&
    cmpUnitPrice > 0 &&
    Math.abs(cmpUnitPrice - cmpPrevPrice) >= 0.01 &&
    Math.round(rawPctChange) !== 0;

  const lowPriceAnomaly =
    hasMaterialPriceDelta && cmpMedian > 0 && cmpUnitPrice < cmpMedian * 0.6;
  const highOutlier =
    hasMaterialPriceDelta &&
    qty === 1 &&
    cmpMedian > 0 &&
    cmpUnitPrice >= cmpMedian * 2.5;
  const extremeIncrease =
    hasMaterialPriceDelta &&
    (cmpUnitPrice - cmpPrevPrice) / cmpPrevPrice >= 0.5;
  const significantDrop =
    hasMaterialPriceDelta &&
    (cmpPrevPrice - cmpUnitPrice) / cmpPrevPrice >= 0.25;
  const qtyMultipliedUnitError = rawQtyMultipliedUnitError;

  const isUomTransition = !qtyMultipliedUnitError && packCmp.isUomTransition;

  const priceVariance =
    !isUomTransition &&
    (lowPriceAnomaly ||
      highOutlier ||
      extremeIncrease ||
      significantDrop ||
      qtyMultipliedUnitError);

  if (priceVariance && cmpPrevPrice > 0) {
    const pct = Math.round(((cmpUnitPrice - cmpPrevPrice) / cmpPrevPrice) * 100);
    const pctStr = pct >= 0 ? `+${pct}%` : `${pct}%`;
    const packNoteZh = packCmp.wasNormalized ? '，已按包折算' : '';
    const packNoteEn = packCmp.wasNormalized ? ' (pack-basis)' : '';
    if (lang === 'zh') {
      reasons.push(
        `单价变动：${curr}${fmtMoney(cmpPrevPrice)} → ${curr}${fmtMoney(cmpUnitPrice)}（${pctStr}${prevDate ? `，对比 ${prevDate}` : ''}${packNoteZh}）`,
      );
    } else {
      reasons.push(
        `Price change: ${curr}${fmtMoney(cmpPrevPrice)} → ${curr}${fmtMoney(cmpUnitPrice)} (${pctStr}${prevDate ? ` vs. ${prevDate}` : ''})${packNoteEn}`,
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

export function getItemNormKey(item: LedgerLineItem): string {
  return normSkuKey(item) || normalizeOcrProductName(getRawItemName(item));
}

export function resolveItemHistoryMatch(
  item: LedgerLineItem,
  historyMap: Map<string, ItemPriceHistoryEntry>,
  supplierSkuAliases?: Record<string, string> | null,
): ResolvedItemHistoryMatch | undefined {
  const skuKey = normSkuKey(item);
  const rawSkuClean = skuKey.replace(/^sku:/, '');
  const rawSku = getRawItemSku(item);
  const rawName = getRawItemName(item);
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
  item: LedgerLineItem,
  historyMap: Map<string, ItemPriceHistoryEntry>,
  supplierSkuAliases?: Record<string, string> | null,
): ItemPriceHistoryEntry | undefined {
  return resolveItemHistoryMatch(item, historyMap, supplierSkuAliases)?.entry;
}

export function isItemAlertDismissed(
  invoice: LedgerInvoiceRecord,
  item: LedgerLineItem,
  alertType: 'priceHike' | 'priceCheck',
): boolean {
  if (!invoice) return false;
  if (alertType === 'priceHike' && invoice.priceHikeDismissed) return true;
  if (alertType === 'priceCheck' && invoice.priceCheckDismissed) return true;
  const skuKey = normSkuKey(item);
  const nameKey = normalizeOcrProductName(getRawItemName(item));
  const candidateKeys = [skuKey, nameKey].filter(Boolean);
  if (candidateKeys.length === 0) return false;

  const flatKeys = Array.isArray(invoice.dismissedAlertKeys)
    ? invoice.dismissedAlertKeys
    : [];
  for (const ck of candidateKeys) {
    if (flatKeys.includes(`${alertType}:${ck}`) || flatKeys.includes(ck)) {
      return true;
    }
  }

  const mapObj = invoice.dismissedPriceAlerts || invoice.dismissedAlerts;
  if (mapObj && typeof mapObj === 'object') {
    const typedBucket = mapObj[alertType];
    if (typedBucket && typeof typedBucket === 'object') {
      for (const ck of candidateKeys) {
        if (typedBucket[ck]) return true;
      }
    }
    for (const ck of candidateKeys) {
      const entry = mapObj[ck];
      if (entry && typeof entry === 'object' && entry[alertType]) {
        return true;
      }
    }
  }
  return false;
}

export function getItemPriceHikePercent(
  item: LedgerLineItem,
  historyEntry?: ItemPriceHistoryEntry,
): number {
  const { qty, unitPrice } = resolveLineValues(item);
  const rawPrevPrice = Number(historyEntry?.prevPrice) || 0;
  if (
    isNonProductLine(item) ||
    !Number.isFinite(qty) ||
    !Number.isFinite(unitPrice) ||
    !Number.isFinite(rawPrevPrice) ||
    qty <= 0 ||
    unitPrice <= 0 ||
    rawPrevPrice <= 0
  ) {
    return 0;
  }
  const packCmp = resolvePackNormalizedComparison({
    unitPrice,
    prevPrice: rawPrevPrice,
    description: getRawItemName(item),
    prevDescription: historyEntry?.nameNorm,
    packSizeHint: historyEntry?.packSize,
  });
  if (packCmp.isUomTransition) return 0;
  const cmpCurr = packCmp.currPrice;
  const cmpPrev = packCmp.prevPrice;
  if (
    cmpCurr <= cmpPrev ||
    Math.abs(cmpCurr - cmpPrev) < 0.01
  ) {
    return 0;
  }
  const rawPct = ((cmpCurr - cmpPrev) / cmpPrev) * 100;
  const rounded = Math.round(rawPct);
  if (
    rounded === 0 ||
    rawPct <= LEDGER_RULES.LEDGER_PRICE_HIKE_MIN_PCT ||
    rawPct >= LEDGER_RULES.LEDGER_PRICE_HIKE_MAX_PCT
  ) {
    return 0;
  }
  return rounded;
}

export function getInvoicePriceAlertSummary(
  invoice: LedgerInvoiceRecord,
  allInvoices: LedgerInvoiceRecord[] | undefined,
  lang: LedgerLanguage,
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
    const nameKey = normalizeOcrProductName(getRawItemName(item));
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
      const { unitPrice: currPrice } = resolveLineValues(item);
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

function getCreatedAtMs(inv: LedgerInvoiceRecord): number {
  if (typeof inv.createdAtMs === 'number' && Number.isFinite(inv.createdAtMs) && inv.createdAtMs > 0) {
    return inv.createdAtMs;
  }
  const created = parseDateMs(inv.createdAt);
  if (created > 0) return created;
  return parseDateMs(inv.scannedAt);
}

function coreMatchScoreForLedger(nameA: string, nameB: string): number {
  const packA = extractPackSizeToken(nameA);
  const packB = extractPackSizeToken(nameB);
  if (packA && packB && packA !== packB) return 0;
  const stripPack = (toks: string[]) =>
    toks.filter(
      (t) =>
        !/^\d+[X×]\d+/.test(t) &&
        !/^\d+(?:\.\d+)?(?:ML|L|G|KG|OZ|LB|PK|CT|PCS)$/.test(t),
    );
  const coreA = stripPack(tokenizeProductName(nameA));
  const coreB = stripPack(tokenizeProductName(nameB));
  if (coreA.length === 0 || coreB.length === 0) return 0;
  const setB = new Set(coreB);
  let overlap = 0;
  for (const t of coreA) {
    if (setB.has(t)) overlap += 1;
  }
  return (2 * overlap) / (coreA.length + coreB.length);
}

function areSkuKeysCompatibleForNameFallback(
  skuKeyA: string,
  skuKeyB: string,
  nameA: string,
  nameB: string,
): boolean {
  if (!skuKeyA || !skuKeyB || skuKeyA === skuKeyB) return true;
  const sA = skuKeyA.replace(/^sku:/, '').toUpperCase();
  const sB = skuKeyB.replace(/^sku:/, '').toUpperCase();
  if (
    sA.length >= 4 &&
    sB.length >= 4 &&
    (sA.startsWith(sB) || sA.endsWith(sB) || sB.startsWith(sA) || sB.endsWith(sA))
  ) {
    return true;
  }
  return (
    computeNameTokenSimilarity(nameA, nameB) >= 0.95 &&
    coreMatchScoreForLedger(nameA, nameB) >= 0.95
  );
}

function compareInvoicesChronologically(
  a: LedgerInvoiceRecord,
  b: LedgerInvoiceRecord,
): number {
  const mA = getInvoiceChronoSortMeta(a);
  const mB = getInvoiceChronoSortMeta(b);
  if (mA.dayTs !== mB.dayTs) return mA.dayTs - mB.dayTs;
  if (mA.createdAtMs !== mB.createdAtMs) return mA.createdAtMs - mB.createdAtMs;
  const invDiff = mA.invoiceNumber.localeCompare(mB.invoiceNumber);
  if (invDiff !== 0) return invDiff;
  return String(a.id || '').localeCompare(String(b.id || ''));
}

export function buildAllInvoicesPriceAlertMap(
  allInvoices: LedgerInvoiceRecord[] | undefined,
  lang: LedgerLanguage,
  skuAliasesBySupplier?: Map<string, Record<string, string>>,
): Map<string, InvoicePriceAlertSummary> {
  const result = new Map<string, InvoicePriceAlertSummary>();
  if (!Array.isArray(allInvoices) || allInvoices.length === 0) return result;

  const activeInvoices = allInvoices
    .filter((inv) => inv && !inv.deleted && !inv.isDeleted && !inv.deletedAt)
    .sort(compareInvoicesChronologically);
  if (activeInvoices.length === 0) return result;
  const duplicateIds = getDuplicateInvoiceIds(activeInvoices);

  const bySupplier = new Map<string, LedgerInvoiceRecord[]>();
  for (const inv of activeInvoices) {
    const rawSup = getInvSupplier(inv);
    const supKey = normalizeDuplicateSupplierKey(rawSup) || normKey(rawSup);
    if (!supKey) continue;
    const list = bySupplier.get(supKey);
    if (list) list.push(inv);
    else bySupplier.set(supKey, [inv]);
  }

  bySupplier.forEach((supInvoices, supKey) => {
    const firstSupName = getInvSupplier(supInvoices[0]);
    const supSkuAliases =
      skuAliasesBySupplier?.get(supKey) ||
      skuAliasesBySupplier?.get(normKey(firstSupName)) ||
      skuAliasesBySupplier?.get(normalizeDuplicateSupplierKey(firstSupName));
    supInvoices.sort(compareInvoicesChronologically);

    const entriesByItem = new Map<
      string,
      Array<{
        invoiceId: string;
        invoiceNumber: string;
        price: number;
        date: string;
        ts: number;
        createdAtMs: number;
        skuKey: string;
        rawName: string;
      }>
    >();

    for (const inv of supInvoices) {
      const invId = String(inv.id || '').trim();
      const isUnresolvedDup =
        Boolean(invId) &&
        duplicateIds.has(invId) &&
        inv.duplicateDismissed !== true &&
        inv.notDuplicate !== true;
      if (isUnresolvedDup) {
        continue;
      }
      const rawDate = getInvDate(inv);
      const chronoMeta = getInvoiceChronoSortMeta(inv);
      const ts = chronoMeta.dayTs;
      const createdAtMs = chronoMeta.createdAtMs;
      const cleanDate = rawDate && rawDate !== '—' ? rawDate : '';
      const invItems = Array.isArray(inv.items) ? inv.items : [];
      for (const it of invItems) {
        if (isNonProductLine(it) || isMathMismatchedHistoryLine(it)) continue;
        const { qty: q, unitPrice: up, totalPrice: tp } = resolveLineValues(it);
        if (q <= 0 || up <= 0 || tp <= 0) continue;
        const rawSkuClean = normSkuKey(it).replace(/^sku:/, '');
        const rawSkuText = getRawItemSku(it);
        const aliasedRaw =
          rawSkuClean && supSkuAliases
            ? supSkuAliases[rawSkuClean] || supSkuAliases[rawSkuText] || ''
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
        const rawName = getRawItemName(it);
        const nameKey = normalizeOcrProductName(rawName);
        const entry = {
          invoiceId: invId,
          invoiceNumber: chronoMeta.invoiceNumber,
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

    entriesByItem.forEach((arr) => {
      arr.sort((a, b) => {
        if (b.ts !== a.ts) return b.ts - a.ts;
        if (b.createdAtMs !== a.createdAtMs) return b.createdAtMs - a.createdAtMs;
        const invDiff = b.invoiceNumber.localeCompare(a.invoiceNumber);
        if (invDiff !== 0) return invDiff;
        return b.invoiceId.localeCompare(a.invoiceId);
      });
    });

    for (const inv of supInvoices) {
      const invId = String(inv.id || '').trim();
      const isUnresolvedDup =
        Boolean(invId) &&
        duplicateIds.has(invId) &&
        inv.duplicateDismissed !== true &&
        inv.notDuplicate !== true;
      if (
        !invId ||
        isUnresolvedDup ||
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
        const rawSkuText = getRawItemSku(item);
        const aliasedRaw =
          rawSkuClean && supSkuAliases
            ? supSkuAliases[rawSkuClean] || supSkuAliases[rawSkuText] || ''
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
        const currName = getRawItemName(item);
        const nameKey = normalizeOcrProductName(currName);
        const skuEntries = skuKey ? entriesByItem.get(skuKey) : undefined;
        const currChrono = getInvoiceChronoSortMeta(inv);
        const invTs = currChrono.dayTs;
        const invCreatedAtMs = currChrono.createdAtMs;
        const invNumberStr = currChrono.invoiceNumber;

        const isPriorEntry = (e: {
          invoiceId: string;
          invoiceNumber: string;
          ts: number;
          createdAtMs: number;
        }) => {
          if (e.invoiceId === invId) return false;
          if (invTs > 0 && e.ts > 0) {
            if (e.ts < invTs) return true;
            if (e.ts > invTs) return false;
            if (e.createdAtMs > 0 && invCreatedAtMs > 0) {
              if (e.createdAtMs < invCreatedAtMs) return true;
              if (e.createdAtMs > invCreatedAtMs) return false;
            }
            const invDiff = e.invoiceNumber.localeCompare(invNumberStr);
            if (invDiff !== 0) return invDiff < 0;
            return e.invoiceId.localeCompare(invId) < 0;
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
        const matchedPriorHist: Array<{
          invoiceId: string;
          timestamp: number;
          unitPrice: number;
        }> = [];

        if (allEntries && allEntries.length > 0) {
          const otherPrices: number[] = [];
          let latestOther: { price: number; date: string; rawName?: string } | undefined;
          for (const e of allEntries) {
            if (!isPriorEntry(e)) continue;
            if (
              !hasPriorSkuEntry &&
              skuKey &&
              e.skuKey &&
              !areSkuKeysCompatibleForNameFallback(
                skuKey,
                e.skuKey,
                currName,
                e.rawName,
              )
            ) {
              continue;
            }
            if (!areDescriptionsCompatible(currName, e.rawName)) continue;
            if (!latestOther) {
              latestOther = { price: e.price, date: e.date, rawName: e.rawName };
            }
            otherPrices.push(e.price);
            matchedPriorHist.push({
              invoiceId: e.invoiceId,
              timestamp: e.ts,
              unitPrice: e.price,
            });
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
              nameNorm: latestOther?.rawName,
              packSize: latestOther?.rawName
                ? extractPackSizeToken(latestOther.rawName)
                : undefined,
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
          const { unitPrice: rawCurrPrice } = resolveLineValues(item);
          const rawPrevPrice = Number(historyEntry?.prevPrice) || 0;
          const packCmp = resolvePackNormalizedComparison({
            unitPrice: rawCurrPrice,
            prevPrice: rawPrevPrice,
            description: currName,
            prevDescription: historyEntry?.nameNorm,
            packSizeHint: historyEntry?.packSize,
          });
          const currPrice = packCmp.currPrice;
          const prevPrice = packCmp.prevPrice;
          const prevDate = String(historyEntry?.prevDate || '').trim();
          const outlierCheck =
            hikePct > 0 && matchedPriorHist.length > 0
              ? evaluateSupplierItemPriceHike([
                  { invoiceId: invId, timestamp: invTs, unitPrice: currPrice },
                  ...matchedPriorHist,
                ])
              : { isExtremeOutlier: false };
          if (
            hikePct > 0 &&
            !outlierCheck.isExtremeOutlier &&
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
        result.set(invId, {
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

export function evaluateLedgerAlerts(
  receipts: LedgerInvoiceRecord[] | undefined,
  options: {
    lang?: LedgerLanguage;
    skuAliasesBySupplier?: Map<string, Record<string, string>>;
    activeIds?: Set<string>;
  } = {},
): LedgerAlertsEvaluationResult {
  const { lang = 'en', skuAliasesBySupplier, activeIds } = options;
  const activeReceipts = Array.isArray(receipts)
    ? receipts
        .filter((inv) => inv && !inv.deleted && !inv.isDeleted && !inv.deletedAt)
        .sort(compareInvoicesChronologically)
    : [];

  const duplicateIds = getDuplicateInvoiceIds(activeReceipts);
  const alertsByReceiptId = buildAllInvoicesPriceAlertMap(
    activeReceipts,
    lang,
    skuAliasesBySupplier,
  );
  const rowAlertsById = new Map<string, LedgerRowAlertSummary>();

  for (const inv of activeReceipts) {
    const id = String(inv.id || '').trim();
    if (!id) continue;
    const isDuplicate =
      duplicateIds.has(id) &&
      inv.duplicateDismissed !== true &&
      inv.notDuplicate !== true;
    const summary = isDuplicate ? null : (alertsByReceiptId.get(id) ?? null);
    rowAlertsById.set(id, {
      id,
      priceHikeCount: summary?.priceHikeCount ?? 0,
      priceCheckCount: summary?.priceCheckCount ?? 0,
      maxHikePercent: summary?.maxHikePercent ?? 0,
      priceIncreasePct: summary?.maxHikePercent ?? 0,
      checkPrice: (summary?.priceCheckCount ?? 0) > 0,
      isDuplicate,
      summary,
    });
  }

  let priceIncreaseCount = 0;
  let warningCount = 0;
  alertsByReceiptId.forEach((summary, recId) => {
    if (activeIds && !activeIds.has(recId)) return;
    priceIncreaseCount += summary.priceHikeCount || 0;
    warningCount += summary.priceCheckCount || 0;
  });

  return {
    alertsByReceiptId,
    rowAlertsById,
    duplicateIds,
    priceIncreaseCount,
    warningCount,
  };
}

export function evaluatePreSavePriceChecks({
  supplier,
  currency = 'JMD',
  items,
  subtotal = 0,
  invoiceTotal = 0,
  taxAmount = 0,
  tax = 0,
  taxRate,
  discountAmount = 0,
  creditNoteAmount = 0,
  returnsTotal = 0,
  existingInvoices,
  existingReceipts,
  supplierSkuAliases,
  lang = 'en',
}: {
  supplier: string;
  currency?: string;
  items: LedgerLineItem[];
  subtotal?: number;
  invoiceTotal?: number;
  taxAmount?: number;
  tax?: number;
  taxRate?: number;
  discountAmount?: number;
  creditNoteAmount?: number;
  returnsTotal?: number;
  existingInvoices?: LedgerInvoiceRecord[];
  existingReceipts?: LedgerInvoiceRecord[];
  supplierSkuAliases?: Record<string, string> | null;
  lang?: LedgerLanguage;
}): PreSavePriceCheckResult {
  const issues: PreSavePriceCheckIssue[] = [];
  const safeItems = Array.isArray(items) ? items : [];
  const curr = currencyPrefix(currency);
  const historySource = existingInvoices ?? existingReceipts ?? [];

  const cleanTax = Number(taxAmount || tax) || 0;
  const cleanDiscount = Number(discountAmount) || 0;
  const cleanCreditNote = Math.max(0, Number(creditNoteAmount) || 0);
  const cleanReturns = Math.abs(Number(returnsTotal) || 0);
  const cleanSubtotal = Number(subtotal) || 0;
  const effectiveGrossInvoiceTotal =
    invoiceTotal > 0
      ? invoiceTotal + cleanReturns + cleanCreditNote + Math.max(0, cleanDiscount)
      : 0;

  let effectiveTaxRate: number | null = null;
  const explicitTaxRateNum = Number(taxRate);
  if (Number.isFinite(explicitTaxRateNum) && explicitTaxRateNum > 0) {
    effectiveTaxRate =
      explicitTaxRateNum > 1 ? explicitTaxRateNum / 100 : explicitTaxRateNum;
  } else if (cleanTax > 0) {
    const preTaxBase =
      cleanSubtotal > 0
        ? cleanSubtotal
        : invoiceTotal > cleanTax
          ? invoiceTotal - cleanTax
          : 0;
    if (preTaxBase > 0) {
      const derived = cleanTax / preTaxBase;
      if (derived >= 0.04 && derived <= 0.35) {
        effectiveTaxRate = derived;
      }
    }
  }

  let itemsSum = 0;
  for (let idx = 0; idx < safeItems.length; idx += 1) {
    const { totalPrice: lineTotal } = resolveLineValues(safeItems[idx], {
      preserveExplicitUnitPrice: true,
    });
    itemsSum += lineTotal;
  }

  let subtotalWarning: string | null = null;
  let invoiceTotalsReconcile = false;
  if (safeItems.length > 0 && invoiceTotal > 0 && itemsSum > 0) {
    const netItemsSum = itemsSum - cleanReturns;
    const candidateTotals = [invoiceTotal];
    if (cleanCreditNote > 0) {
      candidateTotals.push(Math.max(0, invoiceTotal - cleanCreditNote));
      candidateTotals.push(invoiceTotal + cleanCreditNote);
    }
    const matchesTargetTotal = (target: number): boolean => {
      const tol = Math.max(
        LEDGER_RULES.PRE_SAVE_MATH_TOLERANCE,
        LEDGER_RULES.SUBTOTAL_MIN_TOLERANCE,
        target * LEDGER_RULES.SUBTOTAL_REL_TOLERANCE,
      );
      return (
        Math.abs(netItemsSum + cleanTax - cleanDiscount - target) <= tol ||
        Math.abs(netItemsSum - cleanDiscount - target) <= tol ||
        Math.abs(itemsSum + cleanTax - cleanDiscount - target) <= tol ||
        Math.abs(itemsSum - target) <= tol ||
        (cleanCreditNote > 0 &&
          (Math.abs(netItemsSum + cleanTax - target) <= tol ||
            Math.abs(netItemsSum - target) <= tol))
      );
    };
    const matchesAnyTotal = candidateTotals.some(matchesTargetTotal);
    const matchesExplicitSubtotal =
      cleanSubtotal > 0 &&
      (Math.abs(itemsSum - cleanSubtotal) <=
        Math.max(
          LEDGER_RULES.SUBTOTAL_MIN_TOLERANCE,
          cleanSubtotal * LEDGER_RULES.SUBTOTAL_REL_TOLERANCE,
        ) ||
        (cleanReturns > 0 &&
          Math.abs(netItemsSum - cleanSubtotal) <=
            Math.max(
              LEDGER_RULES.SUBTOTAL_MIN_TOLERANCE,
              cleanSubtotal * LEDGER_RULES.SUBTOTAL_REL_TOLERANCE,
            )));
    invoiceTotalsReconcile = matchesAnyTotal || matchesExplicitSubtotal;
    if (!invoiceTotalsReconcile) {
      subtotalWarning =
        lang === 'zh'
          ? `明细合计（${curr}${fmtMoney(itemsSum)}）与发票小计/总额（${curr}${fmtMoney(invoiceTotal)}）不一致`
          : `Sum of line items (${curr}${fmtMoney(itemsSum)}) differs from invoice total (${curr}${fmtMoney(invoiceTotal)})`;
    }
  }

  const syntheticInvoice: LedgerInvoiceRecord = {
    id: '__presave__',
    supplier: String(supplier || '').trim(),
    invoiceNumber: '',
    date: '',
    currency,
    total: Number(invoiceTotal) || 0,
    taxAmount: cleanTax,
    items: safeItems,
  };
  const historyMap = buildSupplierItemHistoryMap(syntheticInvoice, historySource);

  for (let idx = 0; idx < safeItems.length; idx += 1) {
    const it = safeItems[idx];
    const { qty, unitPrice, totalPrice: lineTotal } = resolveLineValues(it, {
      preserveExplicitUnitPrice: true,
    });

    if (isNonProductLine(it) || qty <= 0) continue;

    const reasons: string[] = [];
    const rawName = getRawItemName(it);
    const resolvedMatch = resolveItemHistoryMatch(
      it,
      historyMap,
      supplierSkuAliases,
    );
    const historyEntry = resolvedMatch?.entry;
    const prevPrice = historyEntry?.prevPrice ?? historyEntry?.median ?? 0;

    const isPromoLine = Boolean(it?.isPromotional || it?.isSample);
    const isWeightItem = isWeightOrKegBilledItem(it, rawName);
    const lineMathTolerance = computeLineMathTolerance(
      qty,
      unitPrice,
      lineTotal,
      isWeightItem,
    );
    const lineMathValidDirect =
      lineTotal > 0 &&
      unitPrice > 0 &&
      Math.abs(qty * unitPrice - lineTotal) <= lineMathTolerance;

    const isCasePackValid =
      Boolean(it?.isCasePackPricing) ||
      reconcileCasePackLineMath({
        quantity: qty,
        unitPrice,
        totalAmount: lineTotal,
        gctAmount: it?.gctAmount,
        taxRate: effectiveTaxRate,
        description: rawName,
        uom: it?.uom,
        casePackMultiplier: it?.casePackMultiplier,
        requireDescriptionMatch: true,
      }).mode === 'case_pack' ||
      isExplicitWeightLineValid(it, unitPrice, lineTotal, effectiveTaxRate) ||
      isLineDiscountMathValid(it, qty, unitPrice, lineTotal, lineMathTolerance);

    const isTaxInclusiveValid =
      it?.taxMode === 'tax_inclusive' ||
      isTaxInclusiveLineMathValid({
        quantity: qty,
        unitPrice,
        totalAmount: lineTotal,
        gctAmount: it?.gctAmount,
        taxRate: effectiveTaxRate,
      }).valid ||
      isReverseTaxInclusiveUnitValid(
        qty,
        unitPrice,
        lineTotal,
        effectiveTaxRate,
        invoiceTotalsReconcile,
        cleanTax,
      );

    const lineTotalAsUnitPrice =
      !it?.mathResolved &&
      !isPromoLine &&
      !isCasePackValid &&
      !isTaxInclusiveValid &&
      qty > 1 &&
      unitPrice > 0 &&
      ((lineTotal > 0 && Math.abs(unitPrice - lineTotal) < 0.01) ||
        (!lineMathValidDirect &&
          effectiveGrossInvoiceTotal > 0 &&
          qty * unitPrice > effectiveGrossInvoiceTotal * 1.15 &&
          unitPrice <= effectiveGrossInvoiceTotal * 1.05));

    if (lineTotalAsUnitPrice) {
      reasons.push(
        lang === 'zh'
          ? `单价可能误填为行总价：数量 ${qty}，单价 ${curr}${fmtMoney(unitPrice)} 与总价相近`
          : `Line total may be recorded as unit price (qty ${qty}, unit ${curr}${fmtMoney(unitPrice)})`,
      );
    }

    const isCatchWeightValid =
      !lineTotalAsUnitPrice &&
      isCatchWeightLineValid(
        it,
        rawName,
        qty,
        unitPrice,
        lineTotal,
        invoiceTotalsReconcile,
      );

    const mathMismatch =
      !it?.mathResolved &&
      !isPromoLine &&
      !isCasePackValid &&
      !isTaxInclusiveValid &&
      !isCatchWeightValid &&
      qty > 0 &&
      unitPrice > 0 &&
      lineTotal > 0 &&
      Math.abs(qty * unitPrice - lineTotal) > lineMathTolerance;

    if (mathMismatch) {
      reasons.push(
        lang === 'zh'
          ? `金额不符：${qty} × ${curr}${fmtMoney(unitPrice)} = ${curr}${fmtMoney(qty * unitPrice)}（行总价 ${curr}${fmtMoney(lineTotal)}）`
          : `Math mismatch: ${qty} × ${curr}${fmtMoney(unitPrice)} = ${curr}${fmtMoney(qty * unitPrice)} (line shows ${curr}${fmtMoney(lineTotal)})`,
      );
    }

    const packCmp = !lineTotalAsUnitPrice
      ? resolvePackNormalizedComparison({
          unitPrice,
          prevPrice,
          description: rawName,
          prevDescription: historyEntry?.nameNorm,
          packSizeHint: historyEntry?.packSize,
        })
      : {
          currPrice: unitPrice,
          prevPrice,
          packMultiplier: null,
          wasNormalized: false,
          isAmbiguous: false,
          isUomTransition: false,
        };
    const cmpUnitPrice = packCmp.currPrice;
    const cmpPrevPrice = packCmp.prevPrice;
    const rawSpikePct =
      cmpPrevPrice > 0 && cmpUnitPrice > 0
        ? ((cmpUnitPrice - cmpPrevPrice) / cmpPrevPrice) * 100
        : 0;
    const isUomTransition = !lineTotalAsUnitPrice && packCmp.isUomTransition;
    const priceSpike =
      !isUomTransition &&
      cmpPrevPrice > 0 &&
      cmpUnitPrice > 0 &&
      Math.abs(cmpUnitPrice - cmpPrevPrice) >= 0.01 &&
      ((cmpUnitPrice - cmpPrevPrice) / cmpPrevPrice >=
        LEDGER_RULES.PRE_SAVE_PRICE_SPIKE_MIN_PCT ||
        cmpUnitPrice >= cmpPrevPrice * 2);

    if (priceSpike) {
      const pct = Math.round(rawSpikePct);
      const packNoteZh = packCmp.wasNormalized ? '（按包折算）' : '';
      const packNoteEn = packCmp.wasNormalized ? ' (pack-basis)' : '';
      reasons.push(
        lang === 'zh'
          ? `单价大幅上涨 +${pct}%${packNoteZh}：上次 ${curr}${fmtMoney(cmpPrevPrice)} → 本次 ${curr}${fmtMoney(cmpUnitPrice)}`
          : `Supplier price spike (+${pct}%)${packNoteEn}: prev ${curr}${fmtMoney(cmpPrevPrice)} → ${curr}${fmtMoney(cmpUnitPrice)}`,
      );
    }

    if (reasons.length > 0) {
      const canDivideByQty =
        qty > 1 &&
        (lineTotalAsUnitPrice ||
          mathMismatch ||
          (priceSpike && unitPrice > prevPrice * 1.5));
      const baseForDivide = lineTotal > 0 ? lineTotal : unitPrice;
      const rawSuggestedUnitPrice = canDivideByQty
        ? Math.round((baseForDivide / qty) * 100) / 100
        : null;
      const suggestedUnitPrice =
        rawSuggestedUnitPrice !== null &&
        Math.abs(rawSuggestedUnitPrice - unitPrice) >= 0.01
          ? rawSuggestedUnitPrice
          : null;
      const suggestedTotalPrice = mathMismatch
        ? Math.round(qty * unitPrice * 100) / 100
        : null;
      let suggestedQty: number | undefined;
      if (mathMismatch && unitPrice > 0 && lineTotal > 0) {
        const impliedQty = lineTotal / unitPrice;
        const roundedQty = Math.round(impliedQty);
        if (
          Number.isFinite(roundedQty) &&
          roundedQty >= 1 &&
          roundedQty !== qty &&
          Math.abs(roundedQty * unitPrice - lineTotal) <= 0.02
        ) {
          suggestedQty = roundedQty;
        }
      }

      const currentItemSku = getRawItemSku(it);
      const matchedCanonicalSku = String(
        resolvedMatch?.canonicalSku || '',
      ).trim();
      const userLinkedSku = Boolean(it?.skuLinked);
      const isSkuAlreadyMatched = Boolean(
        userLinkedSku ||
          (matchedCanonicalSku &&
            currentItemSku.toUpperCase() === matchedCanonicalSku.toUpperCase()),
      );

      issues.push({
        itemIndex: idx,
        itemName: String(rawName || `Item #${idx + 1}`).trim(),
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
        ...(suggestedQty !== undefined ? { suggestedQty } : {}),
        matchedTier: resolvedMatch?.tier,
        confidence: resolvedMatch?.confidence,
        canonicalSku:
          matchedCanonicalSku && !isSkuAlreadyMatched
            ? matchedCanonicalSku
            : undefined,
        skuLinked: userLinkedSku,
        linkedSku: userLinkedSku
          ? currentItemSku || matchedCanonicalSku || undefined
          : undefined,
        autoLinkedSku: resolvedMatch?.autoLinkedSku || null,
        reasons,
      });
    }
  }

  return {
    hasIssues: issues.length > 0 || Boolean(subtotalWarning),
    issues,
    subtotalWarning,
  };
}

/**
 * Canonical supplier item grouping key matching Web (SuppliersTab.tsx) and Mobile (aggregateSupplierItems).
 * Accepts either a raw item name string or a line-item object, plus optional supplierSkuAliases.
 * Preserves the `code:<SKU>` / `name:<NAME>` format for backward-compatible dismissal keys.
 */
export function normalizeSupplierItemKey(
  rawNameOrItem: string | LedgerLineItem | Record<string, unknown> | null | undefined,
  supplierSkuAliases?: Record<string, string> | null,
): string {
  if (!rawNameOrItem) return '';
  if (typeof rawNameOrItem === 'string') {
    const cleanName = rawNameOrItem
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
    return cleanName ? `name:${cleanName}` : '';
  }
  const it = rawNameOrItem as Record<string, unknown>;
  const nameEn = String(
    it.nameEn || it.name || it.description || it.itemName || '',
  ).trim();
  const nameZh = String(it.nameZh || '').trim();
  const fallbackNameKey = String(nameEn || nameZh)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]/g, '');

  const rawItemCode = String(
    it.sku || it.skuCode || it.itemCode || it.item_code || it.code || it.productCode || '',
  ).trim();
  let cleanedSku = rawItemCode
    ? rawItemCode.toUpperCase().replace(/[^A-Z0-9]/g, '')
    : '';
  const isPlaceholderSku =
    !cleanedSku ||
    cleanedSku === 'NA' ||
    cleanedSku === 'NONE' ||
    cleanedSku === 'NULL' ||
    cleanedSku === 'UNDEFINED' ||
    /^0+$/.test(cleanedSku);

  if (isPlaceholderSku) {
    cleanedSku = '';
  } else if (supplierSkuAliases && typeof supplierSkuAliases === 'object') {
    const aliased =
      supplierSkuAliases[cleanedSku.toLowerCase()] ||
      supplierSkuAliases[rawItemCode] ||
      '';
    const aliasedClean = String(aliased)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    if (aliasedClean) cleanedSku = aliasedClean;
  }

  return cleanedSku
    ? `code:${cleanedSku}`
    : fallbackNameKey
      ? `name:${fallbackNameKey}`
      : '';
}

/**
 * Canonical supplier-item line pricing used by both Web (SuppliersTab) and Mobile (aggregateSupplierItems).
 * Preserves explicit positive unitPrice without overwriting it with totalPrice / qty.
 */
export function resolveSupplierLinePricing(
  item: LedgerLineItem | null | undefined,
): { qty: number; unitPrice: number; totalPrice: number } {
  if (!item) return { qty: 0, unitPrice: 0, totalPrice: 0 };
  const resolved = resolveLineValues(item);
  const qty = resolved.qty > 0 ? resolved.qty : resolved.totalPrice > 0 ? 1 : 0;
  let unitPrice =
    resolved.unitPrice > 0
      ? resolved.unitPrice
      : resolved.totalPrice > 0 && qty > 0
        ? resolved.totalPrice / qty
        : 0;
  const totalPrice =
    resolved.totalPrice > 0
      ? resolved.totalPrice
      : unitPrice > 0 && qty > 0
        ? unitPrice * qty
        : 0;
  // Column-shift auto-correction: if qty > 1 and OCR placed lineTotal into unitPrice, derive unitPrice.
  if (
    qty > 1 &&
    unitPrice > 0 &&
    totalPrice > 0 &&
    Math.abs(unitPrice - totalPrice) <= 0.05 &&
    Math.abs(qty * unitPrice - totalPrice) > 1
  ) {
    unitPrice = Number((totalPrice / qty).toFixed(2));
  }
  return {
    qty: Number.isFinite(qty) ? qty : 0,
    unitPrice: Number.isFinite(unitPrice) ? unitPrice : 0,
    totalPrice: Number.isFinite(totalPrice) ? totalPrice : 0,
  };
}

export interface SupplierPriceHikeEvaluation {
  amountIncrease: number;
  percentIncrease: number;
  isExtremeOutlier: boolean;
}

/**
 * Evaluates latest vs previous unit price on a newest-first sorted supplier item history,
 * suppressing isolated >= 2.0x single-invoice OCR spikes or conflicting same-day outliers.
 */
export function evaluateSupplierItemPriceHike(
  sortedHist: Array<{
    receiptId?: string;
    invoiceId?: string;
    timestamp?: number;
    unitPrice: number;
  }>,
): SupplierPriceHikeEvaluation {
  if (!Array.isArray(sortedHist) || sortedHist.length < 2) {
    return { amountIncrease: 0, percentIncrease: 0, isExtremeOutlier: false };
  }
  const latest = sortedHist[0];
  const latestId = latest?.invoiceId || latest?.receiptId;
  const previous =
    sortedHist
      .slice(1)
      .find((h) => {
        const hId = h?.invoiceId || h?.receiptId;
        return latestId && hId ? hId !== latestId : true;
      }) || null;

  if (!latest || !previous || previous.unitPrice <= 0 || latest.unitPrice <= 0) {
    return { amountIncrease: 0, percentIncrease: 0, isExtremeOutlier: false };
  }

  // Guard 1: Isolated >= 2.0x (+100%+) single-invoice OCR spike unconfirmed by any other invoice.
  const hasConfirmingHighInvoice = sortedHist
    .slice(1)
    .some((h) => h.unitPrice >= latest.unitPrice * 0.85);
  if (latest.unitPrice >= previous.unitPrice * 2.0 && !hasConfirmingHighInvoice) {
    return { amountIncrease: 0, percentIncrease: 0, isExtremeOutlier: true };
  }

  // Guard 2: Isolated same-date outlier conflicting with multiple other invoices on the exact same date.
  const latestTs = Number(latest.timestamp) || 0;
  if (latestTs > 0) {
    const sameDatePrices = sortedHist
      .slice(1)
      .filter((h) => Number(h.timestamp) === latestTs && h.unitPrice > 0)
      .map((h) => h.unitPrice)
      .sort((a, b) => a - b);
    if (sameDatePrices.length >= 2) {
      const mid = Math.floor(sameDatePrices.length / 2);
      const sameDateMedian =
        sameDatePrices.length % 2 === 1
          ? sameDatePrices[mid]
          : (sameDatePrices[mid - 1] + sameDatePrices[mid]) / 2;
      if (latest.unitPrice > sameDateMedian * 1.25 && !hasConfirmingHighInvoice) {
        return { amountIncrease: 0, percentIncrease: 0, isExtremeOutlier: true };
      }
    }
  }

  const amountIncrease = +(latest.unitPrice - previous.unitPrice).toFixed(2);
  const percentIncrease = Math.round((amountIncrease / previous.unitPrice) * 100);
  return {
    amountIncrease,
    percentIncrease,
    isExtremeOutlier: false,
  };
}

/**
 * Canonical chronological sort metadata for supplier invoice aggregation across Web and Mobile.
 */
export function getInvoiceChronoSortMeta(
  inv: LedgerInvoiceRecord | null | undefined,
): { dayTs: number; createdAtMs: number; invoiceNumber: string } {
  if (!inv) return { dayTs: 0, createdAtMs: 0, invoiceNumber: '' };
  const createdAtMs = getCreatedAtMs(inv);
  const dateSource = inv.invoiceDate ?? inv.date ?? inv.createdAt ?? createdAtMs;
  const dayTs = toTimestamp(dateSource) || createdAtMs;
  const invoiceNumber = String(inv.invoiceNumber || '').trim();
  return { dayTs, createdAtMs, invoiceNumber };
}
