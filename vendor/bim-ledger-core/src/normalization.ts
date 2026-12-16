import {
  isPromotionalText,
  normalizeInvoiceTaxMode,
  normalizeLineItemTaxMode,
  parseFuzzyNumber,
  resolveInvoiceTaxMode,
  sanitizeExtractionValidation,
} from './documentAiPipeline';
import { LEDGER_RULES } from './rules';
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
  const hasExplicitTotal = parsedTotal !== null && parsedTotal >= 0;

  // Preserve explicit unitPrice when present; only fall back to totalPrice / qty if missing/zero.
  const parsedUnitPrice =
    rawUnitPrice !== undefined && rawUnitPrice !== null && rawUnitPrice !== ''
      ? parseFuzzyNumber(rawUnitPrice)
      : null;
  const hasExplicitUnitPrice = parsedUnitPrice !== null && parsedUnitPrice >= 0;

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
  if (!hasExplicitTotal && unitPrice > 0) {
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
    ...(parsedGct !== null && parsedGct >= 0 ? { gctAmount: parsedGct } : {}),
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
  const parsedTax = parseFuzzyNumber(data.taxAmount ?? data.gctAmount ?? 0);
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
  const parsedSubtotal = parseFuzzyNumber(data.subtotal ?? Math.max(0, total - taxAmount));
  const subtotal = parsedSubtotal !== null ? parsedSubtotal : 0;
  const parsedCredit = parseFuzzyNumber(
    data.creditNoteAmount ?? data.creditAmount ?? data.creditNote ?? 0,
  );
  const creditNoteAmount = parsedCredit !== null ? Math.max(0, parsedCredit) : 0;
  const isCreditNote = Boolean(data.isCreditNote || data.hasCreditNote || creditNoteAmount > 0);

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
    total,
    creditNoteAmount,
    isCreditNote,
    hasCreditNote: isCreditNote,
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

export interface SavedSupplierMatchResult {
  exactMatch: string | null;
  fuzzyMatch: string | null;
  allSortedSuppliers: string[];
}

function toCanonicalSupplierKey(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(LEDGER_RULES.DUP_SUPPLIER_SUFFIX_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
  if (cleaned) return cleaned;
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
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
    return { exactMatch: null, fuzzyMatch: null, allSortedSuppliers };
  }
  const exactMatch = seen.get(query.toLowerCase()) ?? null;
  if (exactMatch) {
    return { exactMatch, fuzzyMatch: null, allSortedSuppliers };
  }
  const queryCanonical = toCanonicalSupplierKey(query);
  let fuzzyMatch: string | null = null;
  if (queryCanonical) {
    for (const candidate of allSortedSuppliers) {
      if (toCanonicalSupplierKey(candidate) === queryCanonical) {
        fuzzyMatch = candidate;
        break;
      }
    }
  }
  return { exactMatch: null, fuzzyMatch, allSortedSuppliers };
}
