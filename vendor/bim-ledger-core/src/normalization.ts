import {
  isPromotionalText,
  normalizeInvoiceTaxMode,
  normalizeLineItemTaxMode,
  parseFuzzyNumber,
  resolveInvoiceTaxMode,
  sanitizeExtractionValidation,
} from './documentAiPipeline';
import { LEDGER_RULES } from './rules';
import { normalizeDuplicateSupplierKey } from './duplicates';
import type {
  ExtractionValidation,
  InvoiceTaxMode,
  LedgerInvoiceRecord,
  LedgerLineItem,
  LineItemTaxMode,
} from './types';

const SKU_PLACEHOLDER_VALUES = new Set([
  'n/a',
  'na',
  'null',
  'undefined',
  'none',
  '-',
  '--',
  '—',
]);

const DISPLAY_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function cleanSkuCandidate(value: unknown): string {
  if (value === undefined || value === null) return '';
  const trimmed = String(value).trim();
  if (!trimmed) return '';
  if (SKU_PLACEHOLDER_VALUES.has(trimmed.toLowerCase())) return '';
  return trimmed;
}

function extractLeadingSkuFromName(name: unknown): string {
  const trimmed = String(name || '').trim();
  if (!trimmed) return '';
  const alphaNumMatch = /^([A-Za-z]{1,8}[-_.]?\d[A-Za-z0-9._-]{1,18})\s+\S/.exec(trimmed);
  if (alphaNumMatch) {
    return cleanSkuCandidate(alphaNumMatch[1]);
  }
  const numericMatch = /^(\d{4,14})\s+\S/.exec(trimmed);
  if (numericMatch) {
    return cleanSkuCandidate(numericMatch[1]);
  }
  return '';
}

function extractDismissedAlertKeys(data: Record<string, unknown>): string[] {
  const keys = new Set<string>();
  const collect = (raw: unknown) => {
    if (Array.isArray(raw)) {
      for (const entry of raw) {
        const clean = String(entry ?? '').trim();
        if (clean) keys.add(clean);
      }
      return;
    }
    if (raw && typeof raw === 'object') {
      for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
        if (v) {
          const clean = String(k).trim();
          if (clean) keys.add(clean);
        }
      }
    }
  };
  collect(data.dismissedAlertKeys);
  collect(data.dismissedPriceAlerts);
  collect(data.dismissedAlerts);
  return Array.from(keys);
}

function extractRawTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? 0 : val.getTime();
  if (typeof val === 'object') {
    const obj = val as {
      toMillis?: () => number;
      toDate?: () => Date;
      seconds?: number;
      _seconds?: number;
    };
    if (typeof obj.toMillis === 'function') {
      const ms = obj.toMillis();
      return Number.isFinite(ms) ? ms : 0;
    }
    if (typeof obj.toDate === 'function') {
      const dt = obj.toDate();
      return dt instanceof Date && Number.isFinite(dt.getTime()) ? dt.getTime() : 0;
    }
    const secs =
      typeof obj.seconds === 'number'
        ? obj.seconds
        : typeof obj._seconds === 'number'
          ? obj._seconds
          : null;
    if (secs !== null && Number.isFinite(secs)) {
      return secs * 1000;
    }
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val) || val <= 0) return 0;
    return val < 1e11 ? val * 1000 : val;
  }
  const parsed = Date.parse(String(val));
  return Number.isNaN(parsed) ? 0 : parsed;
}

function formatNormalizedDate(raw: unknown): string {
  if (!raw) return '';
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed || SKU_PLACEHOLDER_VALUES.has(trimmed.toLowerCase())) return '';
    return trimmed;
  }
  if (raw instanceof Date && Number.isFinite(raw.getTime())) {
    return `${DISPLAY_MONTHS[raw.getMonth()]} ${raw.getDate()}, ${raw.getFullYear()}`;
  }
  if (typeof raw === 'object') {
    const obj = raw as { toDate?: () => Date; seconds?: number; _seconds?: number };
    if (typeof obj.toDate === 'function') {
      const dt = obj.toDate();
      if (dt instanceof Date && Number.isFinite(dt.getTime())) {
        return `${DISPLAY_MONTHS[dt.getMonth()]} ${dt.getDate()}, ${dt.getFullYear()}`;
      }
    }
    const secs =
      typeof obj.seconds === 'number'
        ? obj.seconds
        : typeof obj._seconds === 'number'
          ? obj._seconds
          : null;
    if (secs !== null && Number.isFinite(secs) && secs > 0) {
      const dt = new Date(secs * 1000);
      if (Number.isFinite(dt.getTime())) {
        return `${DISPLAY_MONTHS[dt.getMonth()]} ${dt.getDate()}, ${dt.getFullYear()}`;
      }
    }
  }
  return '';
}

export interface NormalizedLedgerLineItem extends LedgerLineItem {
  sku: string;
  itemCode: string;
  nameEn: string;
  nameZh: string;
  qty: number;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  [key: string]: unknown;
}

export interface NormalizedLedgerReceipt extends LedgerInvoiceRecord {
  id: string;
  supplier: string;
  companyName: string;
  invoiceNumber: string;
  date: string;
  invoiceDate: string;
  createdAt: unknown;
  createdAtMs: number;
  scannedAt: unknown;
  currency: string;
  subtotal: number;
  taxAmount: number;
  returnsTotal?: number;
  total: number;
  creditNoteAmount: number;
  isCreditNote: boolean;
  hasCreditNote: boolean;
  isDuplicate: boolean;
  duplicateDismissed: boolean;
  priceHikeDismissed: boolean;
  priceCheckDismissed: boolean;
  isDeleted: boolean;
  deleted: boolean;
  dismissedAlertKeys: string[];
  items: NormalizedLedgerLineItem[];
}

export function normalizeLedgerLineItem(raw: unknown): NormalizedLedgerLineItem {
  const it = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const skuCandidates = [
    it.sku,
    it.skuCode,
    it.itemCode,
    it.item_code,
    it.code,
    it.productCode,
    it.materialCode,
    it.itemNo,
    it.itemNumber,
    it.partNumber,
    it.barcode,
  ];
  let sku = '';
  for (const cand of skuCandidates) {
    const cleaned = cleanSkuCandidate(cand);
    if (cleaned) {
      sku = cleaned;
      break;
    }
  }
  const nameEn = String(it.nameEn || it.name || it.description || it.itemName || 'Item').trim() || 'Item';
  const nameZh = String(it.nameZh || nameEn).trim() || nameEn;
  if (!sku) {
    sku = extractLeadingSkuFromName(it.nameEn || it.name || it.description || it.itemName || '');
  }

  const parsedQty = parseFuzzyNumber(it.qty ?? it.quantity ?? it.count ?? 1);
  const qty = parsedQty !== null && parsedQty > 0 ? Number(parsedQty.toFixed(3)) : 1;

  const rawTotal = it.totalPrice ?? it.total ?? it.lineTotal ?? it.price;
  const rawUnitPrice = it.unitPrice ?? it.unit_price ?? it.rate;
  const isPromo =
    Boolean(it.isPromotional || it.isSample) ||
    isPromotionalText(rawTotal) ||
    isPromotionalText(rawUnitPrice);

  if (isPromo) {
    return {
      ...it,
      sku,
      itemCode: sku || cleanSkuCandidate(it.itemCode) || '',
      nameEn,
      nameZh,
      qty,
      quantity: qty,
      unitPrice: 0,
      totalPrice: 0,
      isPromotional: true,
      isSample: true,
    };
  }

  const parsedTotal =
    rawTotal !== undefined && rawTotal !== null && rawTotal !== ''
      ? parseFuzzyNumber(rawTotal)
      : null;
  const hasExplicitTotal = parsedTotal !== null && Number.isFinite(parsedTotal);

  // Preserve explicit unitPrice when present; only fall back to totalPrice / qty if missing/zero.
  const parsedUnitPrice =
    rawUnitPrice !== undefined && rawUnitPrice !== null && rawUnitPrice !== ''
      ? parseFuzzyNumber(rawUnitPrice)
      : null;
  const hasExplicitUnitPrice =
    parsedUnitPrice !== null && Number.isFinite(parsedUnitPrice);

  let totalPrice = hasExplicitTotal ? (parsedTotal as number) : 0;
  let unitPrice = hasExplicitUnitPrice
    ? (parsedUnitPrice as number)
    : qty > 0
      ? totalPrice / qty
      : totalPrice;

  if (qty > 0 && totalPrice > 0 && (!unitPrice || unitPrice <= 0)) {
    unitPrice = Math.round((totalPrice / qty) * 100) / 100;
  }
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
  if (!hasExplicitTotal && unitPrice !== 0) {
    totalPrice = Math.round(unitPrice * qty * 100) / 100;
  }

  const parsedGct =
    it.gctAmount !== undefined && it.gctAmount !== null && it.gctAmount !== ''
      ? parseFuzzyNumber(it.gctAmount)
      : null;
  const normalizedTaxMode: LineItemTaxMode | undefined = normalizeLineItemTaxMode(
    it.taxMode,
  );

  return {
    ...it,
    sku,
    itemCode: sku || cleanSkuCandidate(it.itemCode) || '',
    nameEn,
    nameZh,
    qty,
    quantity: qty,
    unitPrice,
    totalPrice,
    ...(parsedGct !== null && Number.isFinite(parsedGct) ? { gctAmount: parsedGct } : {}),
    ...(normalizedTaxMode ? { taxMode: normalizedTaxMode } : {}),
  };
}

export function normalizeLedgerReceipt(
  id: string,
  raw: unknown,
  defaultCurrency = 'JMD',
): NormalizedLedgerReceipt {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const resolvedId = String(id || data.id || '').trim();
  const rawSupplier = String(
    data.companyName || data.supplier || data.supplierName || data.storeName || 'Unknown Supplier',
  )
    .trim()
    .replace(/\s+/g, ' ');
  const supplier = rawSupplier || 'Unknown Supplier';

  const rawItems = Array.isArray(data.items)
    ? data.items
    : Array.isArray(data.lineItems)
      ? data.lineItems
      : Array.isArray(data.rawItems)
        ? data.rawItems
        : Array.isArray(data.extractedItems)
          ? data.extractedItems
          : [];
  const items = rawItems.map(normalizeLedgerLineItem);

  const parsedTotal = parseFuzzyNumber(data.adjustedTotal ?? data.total ?? data.grandTotal ?? 0);
  const total = parsedTotal !== null ? parsedTotal : 0;
  const parsedTax = parseFuzzyNumber(data.taxAmount ?? data.gctAmount ?? data.tax ?? 0);
  const taxAmount = parsedTax !== null ? parsedTax : 0;
  const taxLabel = String(data.taxLabel || '').trim();
  const parsedTaxRate = parseFuzzyNumber(data.taxRate);
  const taxRate = parsedTaxRate !== null && parsedTaxRate >= 0 ? parsedTaxRate : 0;
  const explicitInvoiceTaxMode = normalizeInvoiceTaxMode(data.invoiceTaxMode);
  const invoiceTaxMode: InvoiceTaxMode =
    explicitInvoiceTaxMode ||
    resolveInvoiceTaxMode({
      items,
      subtotal: parseFuzzyNumber(data.subtotal) ?? 0,
      taxAmount,
      total,
      returnsTotal: Math.abs(parseFuzzyNumber(data.returnsTotal) ?? 0),
    });
  const parsedReturns = parseFuzzyNumber(data.returnsTotal);
  const returnsTotal = parsedReturns !== null && parsedReturns !== 0 ? Math.abs(parsedReturns) : 0;
  const parsedSubtotal = parseFuzzyNumber(data.subtotal ?? total - taxAmount);
  const subtotal = parsedSubtotal !== null ? parsedSubtotal : 0;
  const parsedCredit = parseFuzzyNumber(
    data.creditNoteAmount ?? data.creditAmount ?? data.creditNote ?? 0,
  );
  const creditNoteAmount = parsedCredit !== null ? Math.max(0, parsedCredit) : 0;
  const docTypeLower = String(data.documentType || data.type || '').trim().toLowerCase();
  const isCreditNote =
    docTypeLower === 'credit_note' || (creditNoteAmount > 0 && total <= 0);
  const hasCreditNote = Boolean(
    data.hasCreditNote || creditNoteAmount > 0 || isCreditNote,
  );

  const createdAtMs =
    (typeof data.createdAtMs === 'number' && Number.isFinite(data.createdAtMs) && data.createdAtMs > 0
      ? data.createdAtMs
      : 0) ||
    extractRawTimestampMs(data.createdAt) ||
    extractRawTimestampMs(data.addedAt) ||
    extractRawTimestampMs(data.uploadedAt) ||
    extractRawTimestampMs(data.scannedAt) ||
    extractRawTimestampMs(data.updatedAt);

  const printedInvoiceDate = formatNormalizedDate(data.invoiceDate || data.date);
  const normalizedDate = printedInvoiceDate || formatNormalizedDate(data.createdAt);
  const invoiceNumberRaw = String(
    data.invoiceNumber ?? data.invoiceNo ?? data.receiptNumber ?? data.number ?? '',
  ).trim();
  const invoiceNumber =
    invoiceNumberRaw && !SKU_PLACEHOLDER_VALUES.has(invoiceNumberRaw.toLowerCase())
      ? invoiceNumberRaw
      : '';

  const deletedFlag = Boolean(data.isDeleted ?? data.deleted);
  const extractionValidation: ExtractionValidation | undefined =
    sanitizeExtractionValidation(data.extractionValidation);

  return {
    id: resolvedId,
    supplier,
    companyName: supplier,
    ...(data.storeName ? { storeName: String(data.storeName).trim().replace(/\s+/g, ' ') } : {}),
    ...(data.supplierName
      ? { supplierName: String(data.supplierName).trim().replace(/\s+/g, ' ') }
      : {}),
    invoiceNumber,
    date: normalizedDate,
    invoiceDate: printedInvoiceDate,
    createdAt: data.createdAt ?? null,
    createdAtMs,
    scannedAt: data.scannedAt ?? null,
    currency: String(data.currency || defaultCurrency).trim() || defaultCurrency,
    subtotal,
    taxAmount,
    ...(taxLabel ? { taxLabel } : {}),
    ...(taxRate > 0 ? { taxRate } : {}),
    invoiceTaxMode,
    ...(returnsTotal > 0 ? { returnsTotal } : {}),
    total,
    creditNoteAmount,
    isCreditNote,
    hasCreditNote,
    isDuplicate: Boolean(data.isDuplicate),
    duplicateDismissed: Boolean(data.duplicateDismissed || data.notDuplicate),
    priceHikeDismissed: Boolean(data.priceHikeDismissed),
    priceCheckDismissed: Boolean(data.priceCheckDismissed),
    isDeleted: deletedFlag,
    deleted: deletedFlag,
    dismissedAlertKeys: extractDismissedAlertKeys(data),
    ...(data.dismissedPriceAlerts && typeof data.dismissedPriceAlerts === 'object'
      ? { dismissedPriceAlerts: data.dismissedPriceAlerts as Record<string, Record<string, boolean>> }
      : {}),
    ...(data.dismissedAlerts && typeof data.dismissedAlerts === 'object'
      ? { dismissedAlerts: data.dismissedAlerts as Record<string, Record<string, boolean>> }
      : {}),
    ...(extractionValidation ? { extractionValidation } : {}),
    items,
  };
}

export type SavedSupplierMatchKind = 'exact' | 'canonical' | 'prefix' | 'similarity';

export interface SavedSupplierMatchResult {
  exactMatch: string | null;
  fuzzyMatch: string | null;
  allSortedSuppliers: string[];
  matchKind?: SavedSupplierMatchKind | null;
  matchScore?: number;
}

export interface SupplierProfileMatchInput {
  name?: string | null;
  aliases?: string[] | null;
  accountNumber?: string | null;
  accountCode?: string | null;
}

export function toCanonicalSupplierKey(raw: string | null | undefined): string {
  return normalizeDuplicateSupplierKey(raw);
}

export function getSavedSupplierAccountNumber(
  supplier: Pick<SupplierProfileMatchInput, 'accountNumber' | 'accountCode'> | null | undefined,
): string {
  if (!supplier || typeof supplier !== 'object') return '';
  const rawAcctNum = String(supplier.accountNumber || '').trim();
  if (rawAcctNum) return rawAcctNum;
  const rawAcctCode = String(supplier.accountCode || '').trim();
  if (rawAcctCode && rawAcctCode.toUpperCase() !== 'AUTO') {
    return rawAcctCode;
  }
  return '';
}

export function matchSupplierProfileByName<T extends SupplierProfileMatchInput>(
  supplierName: string | null | undefined,
  suppliers: readonly T[] | null | undefined,
): T | null {
  const cleanQuery = String(supplierName || '').trim().replace(/\s+/g, ' ');
  if (!cleanQuery || !Array.isArray(suppliers) || suppliers.length === 0) return null;

  const lowerQuery = cleanQuery.toLowerCase();
  for (const sup of suppliers) {
    const cleanName = String(sup?.name || '').trim().replace(/\s+/g, ' ');
    if (cleanName && cleanName.toLowerCase() === lowerQuery) {
      return sup;
    }
  }

  const queryCanonical = toCanonicalSupplierKey(cleanQuery);
  if (!queryCanonical) return null;

  for (const sup of suppliers) {
    const cleanName = String(sup?.name || '').trim();
    if (cleanName && toCanonicalSupplierKey(cleanName) === queryCanonical) {
      return sup;
    }
  }

  for (const sup of suppliers) {
    if (!Array.isArray(sup?.aliases) || sup.aliases.length === 0) continue;
    for (const alias of sup.aliases) {
      const cleanAlias = String(alias || '').trim();
      if (!cleanAlias) continue;
      if (
        cleanAlias.toLowerCase() === lowerQuery ||
        toCanonicalSupplierKey(cleanAlias) === queryCanonical
      ) {
        return sup;
      }
    }
  }

  return null;
}

function tokenizeCanonicalSupplierWords(raw: string): string[] {
  const normalized = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/['’]s\b/gi, 's')
    .replace(/\bw\s*\/\s*sale\b/gi, ' wholesale ')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\u4e00-\u9fff\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return [];
  const stripped = normalized
    .replace(LEDGER_RULES.DUP_SUPPLIER_SUFFIX_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const base = stripped || normalized;
  return base
    .split(' ')
    .filter((w) => w.length > 1 && w !== 'and' && w !== 'the' && w !== 'of');
}

function computeSupplierLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j += 1) prev[j] = j;
  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    const chA = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j += 1) {
      const cost = chA === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[n];
}

function computeSupplierBigramDice(a: string, b: string): number {
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
  const counts = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i += 1) {
    const bg = a.slice(i, i + 2);
    counts.set(bg, (counts.get(bg) || 0) + 1);
  }
  let matches = 0;
  for (let i = 0; i < b.length - 1; i += 1) {
    const bg = b.slice(i, i + 2);
    const c = counts.get(bg) || 0;
    if (c > 0) {
      counts.set(bg, c - 1);
      matches += 1;
    }
  }
  return (2 * matches) / (a.length - 1 + (b.length - 1));
}

function scoreNearSupplierCandidate(
  queryRaw: string,
  queryCanonical: string,
  queryTokens: string[],
  candidateRaw: string,
): { kind: 'prefix' | 'similarity'; score: number } | null {
  const candCanonical = toCanonicalSupplierKey(candidateRaw);
  if (!candCanonical || !queryCanonical) return null;

  const candTokens = tokenizeCanonicalSupplierWords(candidateRaw);
  const shorterCanon =
    queryCanonical.length <= candCanonical.length ? queryCanonical : candCanonical;
  const longerCanon =
    queryCanonical.length <= candCanonical.length ? candCanonical : queryCanonical;

  // 1. Safe word-boundary / canonical prefix match (e.g. "Grace Kennedy" vs "GraceKennedy Foods")
  // Require meaningful length (>= 5 chars or >= 2 tokens) and ratio >= 0.55 to avoid short-word false merges like "Bob's" -> "Bob's Bakery".
  if (
    shorterCanon.length >= 5 &&
    longerCanon.startsWith(shorterCanon) &&
    shorterCanon.length / longerCanon.length >= 0.55
  ) {
    const shorterTokens =
      queryCanonical.length <= candCanonical.length ? queryTokens : candTokens;
    const longerTokens =
      queryCanonical.length <= candCanonical.length ? candTokens : queryTokens;
    const nextCharIdx = shorterCanon.length;
    const isWordBoundaryPrefix =
      (shorterTokens.length > 0 &&
        longerTokens.length > shorterTokens.length &&
        shorterTokens.every((tok, idx) => longerTokens[idx] === tok)) ||
      (shorterCanon.length >= 6 && nextCharIdx >= 6);
    if (isWordBoundaryPrefix) {
      return {
        kind: 'prefix',
        score: Number((0.84 + 0.1 * (shorterCanon.length / longerCanon.length)).toFixed(3)),
      };
    }
  }

  // 2. High token-overlap match (all tokens of one contained in the other with strong coverage)
  if (queryTokens.length >= 2 && candTokens.length >= 2) {
    const setA = new Set(queryTokens);
    const setB = new Set(candTokens);
    let shared = 0;
    for (const tok of setA) {
      if (setB.has(tok)) shared += 1;
    }
    const tokenDice = (2 * shared) / (setA.size + setB.size);
    if (tokenDice >= 0.78) {
      return { kind: 'similarity', score: Number(tokenDice.toFixed(3)) };
    }
  }

  // 3. Edit-distance / bigram similarity for minor typos (e.g. "Wysynco" vs "Wisynco")
  const maxLen = Math.max(queryCanonical.length, candCanonical.length);
  const minLen = Math.min(queryCanonical.length, candCanonical.length);
  if (minLen >= 5 && minLen / maxLen >= 0.72) {
    const editDist = computeSupplierLevenshtein(queryCanonical, candCanonical);
    const editSim = 1 - editDist / maxLen;
    const dice = computeSupplierBigramDice(queryCanonical, candCanonical);
    const sharesFirstChar = queryCanonical[0] === candCanonical[0];
    // Reject distinct multi-word businesses that only share the first word (e.g. "Caribbean Cement" vs "Caribbean Broilers")
    if (
      queryTokens.length >= 2 &&
      candTokens.length >= 2 &&
      queryTokens[0] === candTokens[0] &&
      queryTokens[1] !== candTokens[1]
    ) {
      const secondMax = Math.max(queryTokens[1].length, candTokens[1].length);
      const secondDist = computeSupplierLevenshtein(queryTokens[1], candTokens[1]);
      const secondSim = secondMax > 0 ? 1 - secondDist / secondMax : 0;
      if (secondSim < 0.75) {
        return null;
      }
    }
    if (
      (editDist <= 2 && editSim >= 0.8 && (sharesFirstChar || dice >= 0.65)) ||
      (editSim >= 0.84 && dice >= 0.78)
    ) {
      return {
        kind: 'similarity',
        score: Number(Math.max(editSim, dice).toFixed(3)),
      };
    }
  }

  // Suppress unused variable warning for queryRaw if future heuristics use it
  void queryRaw;
  return null;
}

export function findMatchingSavedSupplier(
  extractedName: string,
  savedSupplierNames: string[],
): SavedSupplierMatchResult {
  const seen = new Map<string, string>();
  if (Array.isArray(savedSupplierNames)) {
    for (const raw of savedSupplierNames) {
      const trimmed = String(raw || '').trim().replace(/\s+/g, ' ');
      if (!trimmed) continue;
      const lower = trimmed.toLowerCase();
      if (!seen.has(lower)) {
        seen.set(lower, trimmed);
      }
    }
  }
  const allSortedSuppliers = Array.from(seen.values()).sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: 'base' }),
  );
  const query = String(extractedName || '').trim().replace(/\s+/g, ' ');
  if (!query) {
    return {
      exactMatch: null,
      fuzzyMatch: null,
      matchKind: null,
      matchScore: 0,
      allSortedSuppliers,
    };
  }
  const exactMatch = seen.get(query.toLowerCase()) ?? null;
  if (exactMatch) {
    return {
      exactMatch,
      fuzzyMatch: null,
      matchKind: 'exact',
      matchScore: 1,
      allSortedSuppliers,
    };
  }
  const queryCanonical = toCanonicalSupplierKey(query);
  if (queryCanonical) {
    for (const candidate of allSortedSuppliers) {
      if (toCanonicalSupplierKey(candidate) === queryCanonical) {
        return {
          exactMatch: null,
          fuzzyMatch: candidate,
          matchKind: 'canonical',
          matchScore: 0.98,
          allSortedSuppliers,
        };
      }
    }

    const queryTokens = tokenizeCanonicalSupplierWords(query);
    let best: { candidate: string; kind: 'prefix' | 'similarity'; score: number } | null = null;
    let secondBestScore = 0;
    for (const candidate of allSortedSuppliers) {
      const scored = scoreNearSupplierCandidate(query, queryCanonical, queryTokens, candidate);
      if (!scored) continue;
      if (!best || scored.score > best.score) {
        if (best) secondBestScore = Math.max(secondBestScore, best.score);
        best = { candidate, kind: scored.kind, score: scored.score };
      } else if (scored.score > secondBestScore) {
        secondBestScore = scored.score;
      }
    }

    // Only surface a near-match when it is unambiguous (not tied with another distinct supplier)
    if (best && (secondBestScore === 0 || best.score - secondBestScore >= 0.04)) {
      return {
        exactMatch: null,
        fuzzyMatch: best.candidate,
        matchKind: best.kind,
        matchScore: best.score,
        allSortedSuppliers,
      };
    }
  }

  return {
    exactMatch: null,
    fuzzyMatch: null,
    matchKind: null,
    matchScore: 0,
    allSortedSuppliers,
  };
}
