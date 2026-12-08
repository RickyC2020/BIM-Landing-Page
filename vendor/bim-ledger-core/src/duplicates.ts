import { toTimestamp } from './reorderForecast';
import { LEDGER_RULES } from './rules';
import type { LedgerInvoiceRecord } from './types';

const PLACEHOLDER_INVOICE_VALUES = new Set([
  '',
  '-',
  '—',
  'none',
  'n/a',
  'na',
  'null',
  'undefined',
  'unknown',
]);

export function normalizeDuplicateSupplierKey(value: string | null | undefined): string {
  const raw = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\u4e00-\u9fff\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!raw) return '';
  const stripped = raw
    .replace(LEDGER_RULES.DUP_SUPPLIER_SUFFIX_RE, ' ')
    .replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
  return stripped || raw.replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
}

export function normalizeDuplicateInvoiceNumber(value: string | null | undefined): string {
  const raw = String(value || '').trim().toLowerCase();
  if (PLACEHOLDER_INVOICE_VALUES.has(raw)) return '';
  return raw.replace(/[^a-z0-9]/g, '');
}

export function normalizeDuplicateInvoiceDate(inv: LedgerInvoiceRecord): string {
  const raw = inv.invoiceDate ?? inv.date;
  const ts = toTimestamp(raw);
  if (!Number.isFinite(ts) || ts <= 0) return '';
  const d = new Date(ts);
  if (!Number.isFinite(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

function getChronoTimestampMs(inv: LedgerInvoiceRecord): number {
  if (typeof inv.createdAtMs === 'number' && Number.isFinite(inv.createdAtMs) && inv.createdAtMs > 0) {
    return inv.createdAtMs;
  }
  const created = inv.createdAt as { toDate?: () => Date; seconds?: number; _seconds?: number } | number | string | null | undefined;
  if (created && typeof created === 'object') {
    if (typeof created.toDate === 'function') {
      const d = created.toDate();
      if (d instanceof Date && Number.isFinite(d.getTime())) return d.getTime();
    }
    const secs = typeof created.seconds === 'number' ? created.seconds : created._seconds;
    if (typeof secs === 'number' && Number.isFinite(secs) && secs > 0) return secs * 1000;
  }
  if (typeof created === 'number' && Number.isFinite(created) && created > 0) {
    return created < 1e11 ? created * 1000 : created;
  }
  if (typeof created === 'string' && created.trim() && created.trim() !== '—') {
    const ms = Date.parse(created.trim());
    if (Number.isFinite(ms) && ms > 0) return ms;
  }
  const dateRaw = String(inv.invoiceDate || inv.date || '').trim();
  if (dateRaw && dateRaw !== '—') {
    const ms = Date.parse(dateRaw);
    if (Number.isFinite(ms)) return ms;
  }
  return 0;
}

export function getDuplicateInvoiceIds(invoices: LedgerInvoiceRecord[]): Set<string> {
  const duplicateIds = new Set<string>();
  if (!Array.isArray(invoices) || invoices.length === 0) return duplicateIds;

  const ordered = [...invoices].sort((a, b) => {
    const aMs = getChronoTimestampMs(a);
    const bMs = getChronoTimestampMs(b);
    if (aMs !== bMs) return aMs - bMs;
    return String(a?.id || '').localeCompare(String(b?.id || ''));
  });

  const seenTier1 = new Set<string>();
  const tier2BySupDate = new Map<
    string,
    Array<{ total: number; itemCount: number | null }>
  >();

  for (const inv of ordered) {
    if (!inv) continue;
    const id = String(inv.id || '').trim();
    if (id && inv.isDuplicate === true && inv.duplicateDismissed !== true) {
      duplicateIds.add(id);
    }

    const supKey = normalizeDuplicateSupplierKey(
      inv.companyName ?? inv.storeName ?? inv.supplierName ?? inv.supplier,
    );
    const dateKey = normalizeDuplicateInvoiceDate(inv);
    if (!supKey || !dateKey) continue;

    const invKey = normalizeDuplicateInvoiceNumber(
      inv.invoiceNumber ?? inv.invoiceNo ?? inv.receiptNumber ?? inv.number,
    );

    if (invKey) {
      const tier1Key = `${supKey}::${invKey}::${dateKey}`;
      if (seenTier1.has(tier1Key)) {
        if (id && inv.duplicateDismissed !== true) {
          duplicateIds.add(id);
        }
      } else {
        seenTier1.add(tier1Key);
      }
      continue;
    }

    const totalNum = Number(inv.total);
    if (!Number.isFinite(totalNum) || totalNum <= 0) continue;
    const itemCount = Array.isArray(inv.items) ? inv.items.length : null;
    const tier2Key = `${supKey}::${dateKey}`;
    const bucket = tier2BySupDate.get(tier2Key) || [];
    const matched = bucket.some(
      (prior) =>
        Math.abs(prior.total - totalNum) <= LEDGER_RULES.PRE_SAVE_MATH_TOLERANCE &&
        (prior.itemCount === null || itemCount === null || prior.itemCount === itemCount),
    );
    if (matched) {
      if (id && inv.duplicateDismissed !== true) {
        duplicateIds.add(id);
      }
    } else {
      bucket.push({ total: totalNum, itemCount });
      tier2BySupDate.set(tier2Key, bucket);
    }
  }

  return duplicateIds;
}
