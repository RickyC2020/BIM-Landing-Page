import {
  isSettledOrNonPayable,
  parseLocalCalendarDateMs,
  resolveInvoicePaymentStatus,
  type PaymentStatusRecord,
} from './paymentStatus';
import type { LedgerInvoiceRecord, LedgerLineItem } from './types';

export type LedgerSearchDueWindow = 'overdue' | 'due_soon' | 'due' | 'paid';

export interface LedgerSearchFilters {
  text?: string | null;
  accountNumber?: string | null;
  itemKeyword?: string | null;
  minAmount?: number | string | null;
  maxAmount?: number | string | null;
  dateFrom?: string | null;
  dateTo?: string | null;
  dueWindow?: LedgerSearchDueWindow | null;
  hasAlert?: boolean | null;
}

export interface LedgerSearchAlertContext {
  priceHikeCount?: number;
  priceCheckCount?: number;
  needsReview?: boolean;
  hasAlert?: boolean;
  paymentStatus?: string | null;
  supplierTermsMap?: Map<string, string> | Record<string, string> | null;
  supplierAliases?: string[] | null;
  dueSoonDays?: number;
  nowMs?: number;
}

export interface ParsedLedgerSearchQuery {
  freeTerms: string[];
  minAmount: number | null;
  minExclusive: boolean;
  maxAmount: number | null;
  maxExclusive: boolean;
  dueWindow: LedgerSearchDueWindow | null;
  hasAlert: boolean | null;
  needsReviewOnly: boolean;
}

export type LedgerSearchableRecord = LedgerInvoiceRecord &
  PaymentStatusRecord & {
    accountNumber?: string | null;
    customerNumber?: string | null;
    customerAccountNumber?: string | null;
    accountNo?: string | null;
    account?: string | null;
    poNumber?: string | null;
    purchaseOrder?: string | null;
    reference?: string | null;
    paymentRef?: string | null;
    paymentConfirmationNumber?: string | null;
    notes?: string | null;
    memo?: string | null;
    creditTerms?: string | null;
    scannedByDisplay?: string | null;
    totalAmount?: number | string | null;
    grandTotal?: number | string | null;
    amount?: number | string | null;
    invoiceTotal?: number | string | null;
    hasPriceSpike?: boolean;
    hasDiscrepancy?: boolean;
    supplierAliases?: string[] | null;
  };

const MAX_LINE_ITEMS_SCAN = 250;

function normalizeFold(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function normalizeCompact(raw: unknown): string {
  return String(raw ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '');
}

function fieldMatchesToken(
  haystackRaw: unknown,
  needleFold: string,
  needleCompact: string,
): boolean {
  if (!haystackRaw) return false;
  const hayFold = normalizeFold(haystackRaw);
  if (!hayFold) return false;
  if (needleFold && hayFold.includes(needleFold)) return true;
  if (needleCompact) {
    const hayCompact = normalizeCompact(hayFold);
    if (hayCompact && hayCompact.includes(needleCompact)) return true;
  }
  return false;
}

/**
 * Parses a user-entered monetary amount safely, stripping currency symbols
 * (`J$`, `JMD`, `USD`, `US$`, `$`), commas, and spaces, plus optional `k` suffix.
 */
export function parseLedgerSearchAmount(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  let s = String(raw).trim();
  if (!s) return null;
  s = s.replace(/^(?:jmd|usd|cad|gbp|eur|j\$|us\$|\$|£|€)\s*/i, '');
  s = s.replace(/,/g, '').replace(/\s+/g, '');
  if (!s) return null;
  let multiplier = 1;
  if (/k$/i.test(s)) {
    multiplier = 1000;
    s = s.slice(0, -1);
  }
  if (!/^-?\d+(?:\.\d+)?$/.test(s)) return null;
  const parsed = Number(s) * multiplier;
  return Number.isFinite(parsed) ? parsed : null;
}

function tokenizeQueryInput(raw: string): Array<{ value: string; quoted: boolean }> {
  const tokens: Array<{ value: string; quoted: boolean }> = [];
  const re = /"([^"]+)"|(\S+)/g;
  let m: RegExpExecArray | null = re.exec(raw);
  while (m !== null) {
    const quoted = m[1] !== undefined;
    const tok = (m[1] ?? m[2] ?? '').trim();
    if (tok) tokens.push({ value: tok, quoted });
    m = re.exec(raw);
  }
  return tokens;
}

/**
 * Parses inline shorthand tokens (`>50000`, `>=20000`, `<10000`, `10000..50000`,
 * `overdue`, `due`, `due_soon`, `paid`, `review`, `alert`) out of free-text search.
 */
export function parseLedgerSearchText(
  text?: string | null,
): ParsedLedgerSearchQuery {
  const result: ParsedLedgerSearchQuery = {
    freeTerms: [],
    minAmount: null,
    minExclusive: false,
    maxAmount: null,
    maxExclusive: false,
    dueWindow: null,
    hasAlert: null,
    needsReviewOnly: false,
  };
  const clean = String(text ?? '').trim();
  if (!clean) return result;

  const tokens = tokenizeQueryInput(clean);
  for (const { value: tok, quoted } of tokens) {
    if (quoted) {
      result.freeTerms.push(tok);
      continue;
    }
    const lower = tok.toLowerCase();

    // Status / alert keyword shorthands
    if (lower === 'overdue') {
      result.dueWindow = 'overdue';
      continue;
    }
    if (lower === 'due_soon' || lower === 'duesoon') {
      result.dueWindow = 'due_soon';
      continue;
    }
    if (lower === 'due' || lower === 'unpaid') {
      result.dueWindow = 'due';
      continue;
    }
    if (lower === 'paid') {
      result.dueWindow = 'paid';
      continue;
    }
    if (lower === 'alert' || lower === 'alerts') {
      result.hasAlert = true;
      continue;
    }
    if (lower === 'review' || lower === 'needs_review' || lower === 'needsreview') {
      result.hasAlert = true;
      result.needsReviewOnly = true;
      continue;
    }

    // Numeric range shorthand: 10000..50000 or $10,000..$50,000
    const rangeIdx = tok.indexOf('..');
    if (rangeIdx > 0 && rangeIdx < tok.length - 2) {
      const left = parseLedgerSearchAmount(tok.slice(0, rangeIdx));
      const right = parseLedgerSearchAmount(tok.slice(rangeIdx + 2));
      if (left !== null && right !== null) {
        const lo = Math.min(left, right);
        const hi = Math.max(left, right);
        if (result.minAmount === null || lo > result.minAmount) {
          result.minAmount = lo;
          result.minExclusive = false;
        }
        if (result.maxAmount === null || hi < result.maxAmount) {
          result.maxAmount = hi;
          result.maxExclusive = false;
        }
        continue;
      }
    }

    // Comparison shorthand: >=20000, >50000, <=10000, <10000
    const cmpMatch = /^(>=|<=|>|<)(.+)$/.exec(tok);
    if (cmpMatch) {
      const op = cmpMatch[1];
      const num = parseLedgerSearchAmount(cmpMatch[2]);
      if (num !== null) {
        if (op === '>' || op === '>=') {
          if (result.minAmount === null || num > result.minAmount) {
            result.minAmount = num;
            result.minExclusive = op === '>';
          } else if (num === result.minAmount && op === '>') {
            result.minExclusive = true;
          }
        } else {
          if (result.maxAmount === null || num < result.maxAmount) {
            result.maxAmount = num;
            result.maxExclusive = op === '<';
          } else if (num === result.maxAmount && op === '<') {
            result.maxExclusive = true;
          }
        }
        continue;
      }
    }

    result.freeTerms.push(tok);
  }

  return result;
}

export function countActiveAdvancedLedgerFilters(
  filters?: LedgerSearchFilters | null,
): number {
  if (!filters) return 0;
  let count = 0;
  if (String(filters.accountNumber ?? '').trim()) count += 1;
  if (String(filters.itemKeyword ?? '').trim()) count += 1;
  const hasMin = parseLedgerSearchAmount(filters.minAmount) !== null;
  const hasMax = parseLedgerSearchAmount(filters.maxAmount) !== null;
  if (hasMin || hasMax) count += 1;
  const hasDateFrom = Boolean(String(filters.dateFrom ?? '').trim());
  const hasDateTo = Boolean(String(filters.dateTo ?? '').trim());
  if (hasDateFrom || hasDateTo) count += 1;
  if (filters.dueWindow) count += 1;
  if (filters.hasAlert === true) count += 1;
  return count;
}

export function hasActiveAdvancedLedgerFilters(
  filters?: LedgerSearchFilters | null,
): boolean {
  return countActiveAdvancedLedgerFilters(filters) > 0;
}

function resolveRecordTotal(record: LedgerSearchableRecord): number {
  const candidates = [
    record.adjustedTotal,
    record.total,
    record.totalAmount,
    record.grandTotal,
    record.amount,
    record.invoiceTotal,
  ];
  for (const val of candidates) {
    const parsed = parseLedgerSearchAmount(val);
    if (parsed !== null) return parsed;
  }
  return 0;
}

function lineItemMatchesTokens(
  item: LedgerLineItem | null | undefined,
  tokens: Array<{ fold: string; compact: string }>,
): boolean {
  if (!item || typeof item !== 'object') return false;
  const fields: unknown[] = [
    item.nameEn,
    item.nameZh,
    item.name,
    item.description,
    item.itemName,
    item.sku,
    item.skuCode,
    item.itemCode,
    item.item_code,
    item.code,
    item.uom,
    item.weight,
    item.netWeight,
  ];
  for (const tok of tokens) {
    let matched = false;
    for (let i = 0; i < fields.length; i += 1) {
      if (fieldMatchesToken(fields[i], tok.fold, tok.compact)) {
        matched = true;
        break;
      }
    }
    if (!matched) return false;
  }
  return true;
}

function anyLineItemMatches(
  items: LedgerLineItem[] | undefined | null,
  tokens: Array<{ fold: string; compact: string }>,
): boolean {
  if (!Array.isArray(items) || items.length === 0) return false;
  const limit = Math.min(items.length, MAX_LINE_ITEMS_SCAN);
  for (let i = 0; i < limit; i += 1) {
    if (lineItemMatchesTokens(items[i], tokens)) {
      return true;
    }
  }
  return false;
}

function matchesDueWindowValue(
  record: LedgerSearchableRecord,
  dueWindow: LedgerSearchDueWindow,
  alertContext?: LedgerSearchAlertContext,
): boolean {
  const rawProvided = String(alertContext?.paymentStatus ?? '')
    .trim()
    .toLowerCase();
  const status = rawProvided
    ? rawProvided
    : isSettledOrNonPayable(record)
      ? 'paid'
      : resolveInvoicePaymentStatus(record, {
          supplierTermsMap: alertContext?.supplierTermsMap,
          dueSoonDays: alertContext?.dueSoonDays ?? 7,
          todayStartMs: alertContext?.nowMs,
        });

  if (dueWindow === 'paid') {
    return status === 'paid' || status === 'settled';
  }
  if (dueWindow === 'overdue') {
    return status === 'overdue';
  }
  if (dueWindow === 'due_soon') {
    return status === 'due_today' || status === 'due_soon';
  }
  // 'due'
  return (
    status === 'due' ||
    status === 'due_today' ||
    status === 'due_soon' ||
    status === 'unpaid'
  );
}

/**
 * Pure, read-only matcher evaluating both structured `LedgerSearchFilters` and
 * inline query shorthands against a Ledger invoice/receipt record.
 */
export function matchesLedgerSearch(
  record: LedgerSearchableRecord | null | undefined,
  filters?: LedgerSearchFilters | null,
  alertContext?: LedgerSearchAlertContext,
): boolean {
  if (!record || typeof record !== 'object') return false;
  if (!filters) return true;

  const parsed = parseLedgerSearchText(filters.text);

  // 1. Amount range (combine structured + inline shorthand via AND)
  const structMin = parseLedgerSearchAmount(filters.minAmount);
  const structMax = parseLedgerSearchAmount(filters.maxAmount);
  const hasAnyAmountFilter =
    structMin !== null ||
    structMax !== null ||
    parsed.minAmount !== null ||
    parsed.maxAmount !== null;

  if (hasAnyAmountFilter) {
    const total = resolveRecordTotal(record);
    if (structMin !== null && total < structMin) return false;
    if (structMax !== null && total > structMax) return false;
    if (parsed.minAmount !== null) {
      if (parsed.minExclusive ? total <= parsed.minAmount : total < parsed.minAmount) {
        return false;
      }
    }
    if (parsed.maxAmount !== null) {
      if (parsed.maxExclusive ? total >= parsed.maxAmount : total > parsed.maxAmount) {
        return false;
      }
    }
  }

  // 2. Invoice date range (`YYYY-MM-DD`, inclusive calendar day bounds)
  const rawFrom = String(filters.dateFrom ?? '').trim();
  const rawTo = String(filters.dateTo ?? '').trim();
  if (rawFrom || rawTo) {
    const fromMs = rawFrom ? parseLocalCalendarDateMs(rawFrom) : null;
    const toMs = rawTo ? parseLocalCalendarDateMs(rawTo) : null;
    if (fromMs !== null || toMs !== null) {
      const recDateMs = parseLocalCalendarDateMs(
        record.invoiceDate ?? record.date,
      );
      if (recDateMs === null) return false;
      if (fromMs !== null && recDateMs < fromMs) return false;
      if (toMs !== null && recDateMs > toMs) return false;
    }
  }

  // 3. Due window (structured and/or inline shorthand)
  if (filters.dueWindow) {
    if (!matchesDueWindowValue(record, filters.dueWindow, alertContext)) {
      return false;
    }
  }
  if (parsed.dueWindow && parsed.dueWindow !== filters.dueWindow) {
    if (!matchesDueWindowValue(record, parsed.dueWindow, alertContext)) {
      return false;
    }
  }

  // 4. Alert / needs-review flag
  const requireAlert = Boolean(filters.hasAlert) || Boolean(parsed.hasAlert);
  if (requireAlert) {
    const priceHikeCount = Number(alertContext?.priceHikeCount) || 0;
    const priceCheckCount = Number(alertContext?.priceCheckCount) || 0;
    const needsReview =
      Boolean(alertContext?.needsReview) ||
      Boolean(record.extractionValidation?.needsReview);
    const hasGenericAlert =
      Boolean(alertContext?.hasAlert) ||
      Boolean(record.hasPriceSpike) ||
      Boolean(record.hasDiscrepancy);

    if (parsed.needsReviewOnly && !filters.hasAlert) {
      if (!needsReview && priceCheckCount <= 0 && !hasGenericAlert) {
        return false;
      }
    } else if (
      priceHikeCount <= 0 &&
      priceCheckCount <= 0 &&
      !needsReview &&
      !hasGenericAlert
    ) {
      return false;
    }
  }

  // 5. Account # filter
  const cleanAccount = String(filters.accountNumber ?? '').trim();
  if (cleanAccount) {
    const accFold = normalizeFold(cleanAccount);
    const accCompact = normalizeCompact(cleanAccount);
    const accCandidates: unknown[] = [
      record.accountNumber,
      record.customerNumber,
      record.customerAccountNumber,
      record.accountNo,
      record.account,
    ];
    let matchedAccount = false;
    for (let i = 0; i < accCandidates.length; i += 1) {
      if (fieldMatchesToken(accCandidates[i], accFold, accCompact)) {
        matchedAccount = true;
        break;
      }
    }
    if (!matchedAccount) return false;
  }

  // 6. Line-item / SKU / weight keyword filter (bounded short-circuit)
  const cleanItemKeyword = String(filters.itemKeyword ?? '').trim();
  if (cleanItemKeyword) {
    const itemToks = tokenizeQueryInput(cleanItemKeyword).map(({ value: tok }) => ({
      fold: normalizeFold(tok),
      compact: normalizeCompact(tok),
    }));
    if (itemToks.length > 0 && !anyLineItemMatches(record.items, itemToks)) {
      return false;
    }
  }

  // 7. Free-text terms (each term must match header fields or any line item)
  if (parsed.freeTerms.length > 0) {
    const headerFields: unknown[] = [
      record.companyName,
      record.supplier,
      record.supplierName,
      record.storeName,
      record.invoiceNumber,
      record.invoiceNo,
      record.receiptNumber,
      record.number,
      record.accountNumber,
      record.customerNumber,
      record.customerAccountNumber,
      record.accountNo,
      record.account,
      record.poNumber,
      record.purchaseOrder,
      record.reference,
      record.paymentRef,
      record.paymentConfirmationNumber,
      record.notes,
      record.memo,
      record.creditTerms,
      record.scannedByDisplay,
      record.currency,
    ];
    if (Array.isArray(record.supplierAliases)) {
      for (const a of record.supplierAliases) headerFields.push(a);
    }
    if (Array.isArray(alertContext?.supplierAliases)) {
      for (const a of alertContext.supplierAliases) headerFields.push(a);
    }

    for (const term of parsed.freeTerms) {
      const tok = {
        fold: normalizeFold(term),
        compact: normalizeCompact(term),
      };
      let matchedTerm = false;
      for (let i = 0; i < headerFields.length; i += 1) {
        if (fieldMatchesToken(headerFields[i], tok.fold, tok.compact)) {
          matchedTerm = true;
          break;
        }
      }
      if (!matchedTerm) {
        matchedTerm = anyLineItemMatches(record.items, [tok]);
      }
      if (!matchedTerm) return false;
    }
  }

  return true;
}
