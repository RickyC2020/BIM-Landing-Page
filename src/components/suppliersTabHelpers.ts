import { toTimestamp } from '@bim/ledger-core';
import { type ReorderForecastResult } from '../services/reorderForecast';
import {
  normalizeSupplierLookupKey,
  parseLocalCalendarDateMs,
  type InvoiceRecord,
} from '../services/portalService';

export const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function formatShortMonthDay(rawDate: unknown): string {
  const str = String(rawDate ?? '').trim();
  if (!str || str === '—') return '—';
  const currentYear = new Date().getFullYear();
  const iso = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    const yr = Number(iso[1]);
    const mo = Number(iso[2]) - 1;
    const dy = Number(iso[3]);
    if (mo >= 0 && mo < 12 && dy >= 1 && dy <= 31) {
      return yr === currentYear
        ? `${SHORT_MONTHS[mo]} ${dy}`
        : `${SHORT_MONTHS[mo]} ${dy}, ${yr}`;
    }
  }
  const parsed = Date.parse(str);
  if (Number.isFinite(parsed) && parsed > 0) {
    const d = new Date(parsed);
    return d.getFullYear() === currentYear
      ? `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}`
      : `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  }
  return str;
}

export interface AggregatedItem {
  key: string;
  nameEn: string;
  nameZh: string;
  orderCount: number;
  totalQty: number;
  firstOrderDate?: string;
  lastOrderDate: string;
  lastOrderQty: number;
  lastUnitPrice: number;
  rawLatestUnitPrice: number;
  previousUnitPrice: number | null;
  amountIncrease: number;
  percentIncrease: number;
  hasPriceHike: boolean;
  hasCheckPrice?: boolean;
  totalSpent: number;
  forecast: ReorderForecastResult;
}

export interface MergedSupplier {
  id: string;
  key: string;
  name: string;
  category: string;
  phone: string;
  whatsapp: string;
  accountCode: string;
  accountNumber?: string;
  creditTerms: string;
  notes: string;
  logoUrl?: string;
  colorCode?: string;
  aliases?: string[];
  skuAliases?: Record<string, string>;
  invoiceCount: number;
  paidCount: number;
  unpaidCount: number;
  overdueCount: number;
  priceHikeCount: number;
  totalInvoiced: number;
  paidTotal: number;
  unpaidBalance: number;
  lastInvoiceDate: string;
  invoices: InvoiceRecord[];
  items: AggregatedItem[];
}

export const normalizeSupplierKey = normalizeSupplierLookupKey;

export const normalizeMatchKey = (value: string) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]/g, '');

export const parseInvoiceMs = (raw: string) => {
  return toTimestamp(raw);
};

export function inferTermsFromInvoice(inv: InvoiceRecord): string {
  if (inv.creditTerms) return inv.creditTerms;
  if (!inv.dueDate || inv.dueDate === '—' || !inv.date || inv.date === '—') {
    return '';
  }
  const dueMs = parseLocalCalendarDateMs(inv.dueDate);
  const invMs = parseLocalCalendarDateMs(inv.date);
  if (dueMs === null || invMs === null) return '';
  const diffDays = Math.round((dueMs - invMs) / 86400000);
  if (diffDays === 0) return 'COD';
  if (diffDays > 0 && diffDays <= 365) return `Net ${diffDays}`;
  return '';
}

export const getSupplierItemTrackingKey = (supplierName: string, itemKey: string) =>
  `${String(supplierName || '').trim().toLowerCase()}::${String(itemKey || '').trim().toLowerCase()}`;

export const getPriceHikeAckKey = (
  supKey: string,
  itemKey: string,
  rawLatestUnitPrice: number,
) => `${supKey}::${itemKey}::${Number(rawLatestUnitPrice || 0).toFixed(2)}`;

const isForecastBadgeUrgency = (urgency: string | undefined): boolean =>
  urgency === 'overdue' ||
  urgency === 'due_today' ||
  urgency === 'due_soon' ||
  urgency === 'running_low';

export function getForecastCount(
  sup: Pick<MergedSupplier, 'name' | 'items'> | null | undefined,
  isItemPaused?: (supplierName: string, itemKey: string) => boolean,
): number {
  const items = sup?.items;
  if (!Array.isArray(items) || items.length === 0) return 0;
  const supName = String(sup?.name || '');
  let count = 0;
  for (const it of items) {
    if (isItemPaused && isItemPaused(supName, it.key)) continue;
    const fc = it?.forecast;
    if (fc?.meetsForecastThreshold && isForecastBadgeUrgency(fc.restockUrgency)) {
      count += 1;
    }
  }
  return count;
}

export function getForecastReadyCount(
  sup: Pick<MergedSupplier, 'name' | 'items'> | null | undefined,
  isItemPaused?: (supplierName: string, itemKey: string) => boolean,
): number {
  const items = sup?.items;
  if (!Array.isArray(items) || items.length === 0) return 0;
  const supName = String(sup?.name || '');
  let count = 0;
  for (const it of items) {
    if (isItemPaused && isItemPaused(supName, it.key)) continue;
    const fc = it?.forecast;
    if (fc?.meetsForecastThreshold && !isForecastBadgeUrgency(fc.restockUrgency)) {
      count += 1;
    }
  }
  return count;
}

export function compareSuppliersByForecastDesc(
  a: Pick<MergedSupplier, 'name' | 'items'> | null | undefined,
  b: Pick<MergedSupplier, 'name' | 'items'> | null | undefined,
  isItemPaused?: (supplierName: string, itemKey: string) => boolean,
): number {
  const dueDiff =
    getForecastCount(b, isItemPaused) - getForecastCount(a, isItemPaused);
  if (dueDiff !== 0) return dueDiff;
  const readyDiff =
    getForecastReadyCount(b, isItemPaused) -
    getForecastReadyCount(a, isItemPaused);
  if (readyDiff !== 0) return readyDiff;
  return 0;
}
