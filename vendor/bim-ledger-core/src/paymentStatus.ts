import { parseInvoiceDateToISO } from './documentAiPipeline';

export type InvoicePaymentStatus =
  | 'paid'
  | 'settled'
  | 'due_today'
  | 'due_soon'
  | 'due'
  | 'overdue';

export type LegacyInvoiceStatus = 'paid' | 'due' | 'overdue';

export interface PaymentStatusRecord {
  isPaid?: boolean | null;
  paid?: boolean | null;
  status?: string | null;
  documentType?: string | null;
  type?: string | null;
  isCreditNote?: boolean | null;
  hasCreditNote?: boolean | null;
  isReturn?: boolean | null;
  isDuplicate?: boolean | null;
  duplicateDismissed?: boolean | null;
  total?: number | string | null;
  adjustedTotal?: number | string | null;
  grandTotal?: number | string | null;
  invoiceDate?: unknown;
  date?: unknown;
  dueDate?: unknown;
  creditTerms?: string | null;
  supplier?: string | null;
  companyName?: string | null;
  storeName?: string | null;
  supplierName?: string | null;
  supplierId?: string | null;
}

export interface ResolvePaymentStatusOptions {
  supplierTermsMap?: Map<string, string> | Record<string, string> | null;
  todayStartMs?: number;
  dueSoonDays?: number;
}


const SHORT_MONTHS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatLocalDateToISO(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function normalizeSupplierTermsLookupKey(name: unknown): string {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function lookupSupplierTerms(
  map: Map<string, string> | Record<string, string> | null | undefined,
  key: string,
): string {
  if (!map || !key) return '';
  if (map instanceof Map) {
    return String(map.get(key) || '').trim();
  }
  return String(map[key] || '').trim();
}

function parseOptionalTotalNumber(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  const cleaned = String(raw).replace(/[^0-9.-]/g, '').trim();
  if (!cleaned || cleaned === '-' || cleaned === '.') return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Returns true when payment terms indicate immediate settlement (COD, CBD,
 * cash on/before delivery, due on receipt, immediate, etc.).
 */
export function isImmediatePaymentTerms(terms?: string | null): boolean {
  const raw = String(terms || '').trim().toUpperCase();
  if (!raw) return false;
  return (
    raw === 'COD' ||
    raw === 'CBD' ||
    raw === 'CASH' ||
    raw === 'DUE ON RECEIPT' ||
    raw === 'UPON RECEIPT' ||
    raw === 'IMMEDIATE' ||
    raw.includes('CASH ON DELIVERY') ||
    raw.includes('CASH BEFORE DELIVERY')
  );
}

/**
 * Parses net/credit payment terms into a day count (0..3650).
 * Returns `0` for immediate-payment terms (`COD`, `CBD`, `Due on Receipt`),
 * the positive integer day count for terms like `"Net 30"` / `"14 Days"` / `"7"`,
 * and `null` when terms are absent or unparseable.
 */
export function resolveCreditDays(terms?: string | null): number | null {
  const raw = String(terms || '').trim().toUpperCase();
  if (!raw) return null;
  if (isImmediatePaymentTerms(raw)) return 0;

  const weekMatch = /(\d+)\s*(?:WEEKS?|WKS?)\b/i.exec(raw);
  if (weekMatch) {
    const days = Number(weekMatch[1]) * 7;
    if (Number.isFinite(days) && days >= 0 && days <= 3650) {
      return Math.round(days);
    }
  }

  const monthMatch = /(\d+)\s*(?:MONTHS?|MOS?)\b/i.exec(raw);
  if (monthMatch) {
    const days = Number(monthMatch[1]) * 30;
    if (Number.isFinite(days) && days >= 0 && days <= 3650) {
      return Math.round(days);
    }
  }

  const netMatch = /\bNET\s+(\d+)\b/i.exec(raw);
  if (netMatch) {
    const days = Number(netMatch[1]);
    if (Number.isFinite(days) && days >= 0 && days <= 3650) {
      return Math.round(days);
    }
  }

  const match = raw.match(/(\d+)/);
  if (match) {
    const days = Number(match[1]);
    if (Number.isFinite(days) && days >= 0 && days <= 3650) {
      return Math.round(days);
    }
  }
  return null;
}

/**
 * Parses a date string, Date, Firestore Timestamp, or epoch ms into local
 * calendar midnight epoch milliseconds (`new Date(y, m, d).getTime()`).
 */
export function parseLocalCalendarDateMs(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return null;
    return new Date(raw.getFullYear(), raw.getMonth(), raw.getDate()).getTime();
  }
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return null;
    const ms = raw < 1e11 ? raw * 1000 : raw;
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return null;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  }
  if (typeof raw === 'object') {
    const obj = raw as {
      toDate?: () => Date;
      seconds?: number;
      _seconds?: number;
    };
    if (typeof obj.toDate === 'function') {
      const d = obj.toDate();
      if (d instanceof Date && !Number.isNaN(d.getTime())) {
        return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      }
    }
    const secs =
      typeof obj.seconds === 'number'
        ? obj.seconds
        : typeof obj._seconds === 'number'
          ? obj._seconds
          : null;
    if (secs !== null && Number.isFinite(secs) && secs > 0) {
      const d = new Date(secs * 1000);
      if (!Number.isNaN(d.getTime())) {
        return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      }
    }
    return null;
  }

  const str = String(raw).trim();
  if (!str || str === '—' || str === '-') return null;

  const isoMatch = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:[T\s].*)?$/.exec(str);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const d = new Date(y, m - 1, day);
    if (d.getFullYear() === y && d.getMonth() === m - 1 && d.getDate() === day) {
      return d.getTime();
    }
    return null;
  }

  const monDayYr = /^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})$/.exec(str);
  if (monDayYr) {
    const mIdx = SHORT_MONTHS.indexOf(monDayYr[1].slice(0, 3).toLowerCase());
    if (mIdx !== -1) {
      const y = Number(monDayYr[3]);
      const day = Number(monDayYr[2]);
      const d = new Date(y, mIdx, day);
      if (d.getFullYear() === y && d.getMonth() === mIdx && d.getDate() === day) {
        return d.getTime();
      }
    }
  }

  const dayMonYr = /^(\d{1,2})[\s-]+([A-Za-z]{3,9})[\s,-]+(\d{2,4})$/.exec(str);
  if (dayMonYr) {
    const mIdx = SHORT_MONTHS.indexOf(dayMonYr[2].slice(0, 3).toLowerCase());
    if (mIdx !== -1) {
      let y = Number(dayMonYr[3]);
      if (y < 100) y += 2000;
      const day = Number(dayMonYr[1]);
      const d = new Date(y, mIdx, day);
      if (d.getFullYear() === y && d.getMonth() === mIdx && d.getDate() === day) {
        return d.getTime();
      }
    }
  }

  const normalizedIso = parseInvoiceDateToISO(str);
  if (normalizedIso) {
    const parts = normalizedIso.split('-').map(Number);
    if (parts.length === 3) {
      return new Date(parts[0], parts[1] - 1, parts[2]).getTime();
    }
  }

  const parsed = Date.parse(str);
  if (Number.isNaN(parsed)) return null;
  const d = new Date(parsed);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/**
 * Computes a canonical `YYYY-MM-DD` due date:
 * - Returns `''` for immediate payment terms (`COD`, `CBD`, etc.).
 * - Preserves an explicit valid `fallbackDueDateISO` when provided.
 * - Otherwise adds `resolveCreditDays(terms)` to `invoiceDateISO` when explicit
 *   positive credit terms are present.
 * - Returns `''` (never defaults to +0 days) when neither explicit dueDate nor
 *   credit terms exist, preventing undated-terms invoices from turning overdue on day 1.
 */
export function computeDueDateISO(
  invoiceDateISO: unknown,
  terms?: string | null,
  fallbackDueDateISO?: unknown,
): string {
  if (isImmediatePaymentTerms(terms)) return '';

  const explicitDueMs = parseLocalCalendarDateMs(fallbackDueDateISO);
  if (explicitDueMs !== null) {
    return formatLocalDateToISO(new Date(explicitDueMs));
  }

  const creditDays = resolveCreditDays(terms);
  if (creditDays === null || creditDays <= 0) return '';

  const invMs = parseLocalCalendarDateMs(invoiceDateISO);
  if (invMs === null) return '';

  const base = new Date(invMs);
  const due = new Date(base.getFullYear(), base.getMonth(), base.getDate() + creditDays);
  return formatLocalDateToISO(due);
}

/**
 * Resolves the effective local-midnight due date timestamp for a record,
 * checking explicit `dueDate`, then `creditTerms` (or supplier default terms)
 * applied to `invoiceDate` / `date`. Returns `null` for immediate terms or
 * when neither an explicit due date nor positive credit terms exist.
 */
export function resolveEffectiveDueDateMs(
  record: PaymentStatusRecord | null | undefined,
  options?: ResolvePaymentStatusOptions,
): number | null {
  if (!record) return null;

  const supplierKey = normalizeSupplierTermsLookupKey(
    record.companyName ??
      record.supplier ??
      record.storeName ??
      record.supplierName ??
      '',
  );
  const supplierTerms =
    (record.supplierId
      ? lookupSupplierTerms(options?.supplierTermsMap, String(record.supplierId).trim())
      : '') || lookupSupplierTerms(options?.supplierTermsMap, supplierKey);
  const effectiveTerms = String(record.creditTerms || supplierTerms || '').trim();

  if (isImmediatePaymentTerms(effectiveTerms)) {
    return null;
  }

  const explicitDueMs = parseLocalCalendarDateMs(record.dueDate);
  if (explicitDueMs !== null) {
    return explicitDueMs;
  }

  const creditDays = resolveCreditDays(effectiveTerms);
  if (creditDays === null || creditDays <= 0) {
    return null;
  }

  const invMs = parseLocalCalendarDateMs(record.invoiceDate ?? record.date);
  if (invMs === null) return null;

  const base = new Date(invMs);
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + creditDays).getTime();
}

/**
 * Returns true when a record is already settled or non-payable and must be
 * excluded from overdue/due alerts, reminders, and unpaid/overdue KPI counters:
 * - `isPaid === true` / `paid === true` / `status === 'paid'`
 * - `documentType === 'credit_note'` / `type === 'credit_note'` / `isReturn === true`
 * - `isCreditNote === true` only when net balance is missing or `<= 0` (partial credit notes remain payable)
 * - Net balance / total `<= 0` (when a total value is present)
 * - Unresolved duplicate (`isDuplicate === true && duplicateDismissed !== true`)
 */
export function isSettledOrNonPayable(
  record: PaymentStatusRecord | null | undefined,
): boolean {
  if (!record || typeof record !== 'object') return true;

  const statusLower = String(record.status || '').trim().toLowerCase();
  if (record.isPaid === true || record.paid === true || statusLower === 'paid') {
    return true;
  }

  const netTotal =
    parseOptionalTotalNumber(record.adjustedTotal) ??
    parseOptionalTotalNumber(record.total) ??
    parseOptionalTotalNumber(record.grandTotal);

  const docType = String(record.documentType || '').trim().toLowerCase();
  const rawType = String(record.type || '').trim().toLowerCase();
  if (
    docType === 'credit_note' ||
    rawType === 'credit_note' ||
    record.isReturn === true ||
    (record.isCreditNote === true && (netTotal === null || netTotal <= 0))
  ) {
    return true;
  }

  if (record.isDuplicate === true && record.duplicateDismissed !== true) {
    return true;
  }

  if (netTotal !== null && netTotal <= 0) {
    return true;
  }

  return false;
}

/**
 * Resolves the canonical payment status for an invoice record using consistent
 * local calendar-day comparisons:
 * `'paid' | 'settled' | 'due_today' | 'due_soon' | 'due' | 'overdue'`.
 */
export function resolveInvoicePaymentStatus(
  record: PaymentStatusRecord | null | undefined,
  options?: ResolvePaymentStatusOptions,
): InvoicePaymentStatus {
  if (!record || typeof record !== 'object') return 'settled';

  const statusLower = String(record.status || '').trim().toLowerCase();
  if (record.isPaid === true || record.paid === true || statusLower === 'paid') {
    return 'paid';
  }

  if (isSettledOrNonPayable(record)) {
    return 'settled';
  }

  const dueMs = resolveEffectiveDueDateMs(record, options);
  if (dueMs === null) {
    return 'due';
  }

  const todayStartMs =
    typeof options?.todayStartMs === 'number' && Number.isFinite(options.todayStartMs)
      ? options.todayStartMs
      : (() => {
          const now = new Date();
          return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        })();

  if (dueMs < todayStartMs) {
    return 'overdue';
  }
  if (dueMs === todayStartMs) {
    return 'due_today';
  }

  const dueSoonDays =
    typeof options?.dueSoonDays === 'number' &&
    Number.isFinite(options.dueSoonDays) &&
    options.dueSoonDays >= 0
      ? options.dueSoonDays
      : 7;

  const todayDate = new Date(todayStartMs);
  const dueSoonCutoffMs = new Date(
    todayDate.getFullYear(),
    todayDate.getMonth(),
    todayDate.getDate() + dueSoonDays,
  ).getTime();

  if (dueMs <= dueSoonCutoffMs) {
    return 'due_soon';
  }

  return 'due';
}

/**
 * Maps canonical 6-state payment status to the 3-state UI/filter contract
 * (`'paid' | 'due' | 'overdue'`), treating `'settled'` (credit notes, returns,
 * net-zero balances) as non-payable (`'paid'`) so they never trigger overdue or
 * unpaid balances.
 */
export function toLegacyInvoiceStatus(
  status: InvoicePaymentStatus,
): LegacyInvoiceStatus {
  if (status === 'paid' || status === 'settled') return 'paid';
  if (status === 'overdue') return 'overdue';
  return 'due';
}
