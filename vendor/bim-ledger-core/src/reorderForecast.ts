import { LEDGER_RULES } from './rules';
import type {
  ExcludedInterval,
  ForecastHistoryEntry,
  ReorderForecastResult,
  RestockUrgency,
} from './types';

const MS_PER_DAY = 86400000;

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

export function toTimestamp(value: unknown): number {
  if (value == null) return 0;
  if (typeof value === 'object') {
    const obj = value as { toDate?: () => Date; seconds?: number; _seconds?: number };
    if (typeof obj.toDate === 'function') {
      const dt = obj.toDate();
      if (dt instanceof Date && Number.isFinite(dt.getTime())) {
        return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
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
        return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
      }
    }
  }
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    const ms = value < 1e11 ? value * 1000 : value;
    const d = new Date(ms);
    if (Number.isFinite(d.getTime())) {
      return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    }
  }
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  }
  if (typeof value === 'string' && value.trim()) {
    const trimmed = value.trim();
    if (trimmed === '—' || trimmed.toLowerCase() === 'unknown') return 0;
    const isoMatch = trimmed.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:$|T|\s)/);
    if (isoMatch) {
      const localDt = new Date(
        parseInt(isoMatch[1], 10),
        parseInt(isoMatch[2], 10) - 1,
        parseInt(isoMatch[3], 10),
      );
      if (Number.isFinite(localDt.getTime())) return localDt.getTime();
    }
    const slashMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
    if (slashMatch) {
      const p1 = parseInt(slashMatch[1], 10);
      const p2 = parseInt(slashMatch[2], 10);
      let yr = parseInt(slashMatch[3], 10);
      if (yr < 100) yr += 2000;
      const month = p1 > 12 ? p2 : p1;
      const day = p1 > 12 ? p1 : p2;
      const localDt = new Date(yr, month - 1, day);
      if (
        Number.isFinite(localDt.getTime()) &&
        localDt.getFullYear() === yr &&
        localDt.getMonth() === month - 1 &&
        localDt.getDate() === day
      ) {
        return localDt.getTime();
      }
    }
    const monthFirstMatch = trimmed.match(
      /^([A-Za-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{2,4})$/i,
    );
    if (monthFirstMatch) {
      const mIdx = MONTH_NAME_MAP[monthFirstMatch[1].toLowerCase()];
      const day = parseInt(monthFirstMatch[2], 10);
      let yr = parseInt(monthFirstMatch[3], 10);
      if (yr < 100) yr += 2000;
      if (mIdx !== undefined && day >= 1 && day <= 31) {
        const localDt = new Date(yr, mIdx, day);
        if (Number.isFinite(localDt.getTime())) return localDt.getTime();
      }
    }
    const dayFirstMatch = trimmed.match(
      /^(\d{1,2})(?:st|nd|rd|th)?[\s/-]+([A-Za-z]+)\.?,?[\s/-]+(\d{2,4})$/i,
    );
    if (dayFirstMatch) {
      const day = parseInt(dayFirstMatch[1], 10);
      const mIdx = MONTH_NAME_MAP[dayFirstMatch[2].toLowerCase()];
      let yr = parseInt(dayFirstMatch[3], 10);
      if (yr < 100) yr += 2000;
      if (mIdx !== undefined && day >= 1 && day <= 31) {
        const localDt = new Date(yr, mIdx, day);
        if (Number.isFinite(localDt.getTime())) return localDt.getTime();
      }
    }
    const parsed = Date.parse(trimmed);
    if (Number.isFinite(parsed) && parsed > 0) {
      const d = new Date(parsed);
      return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    }
  }
  return 0;
}

interface NormalizedInterval {
  startTs: number;
  endTs: number;
}

function normalizeExcludedIntervals(
  excludedIntervals: ExcludedInterval[] = [],
): NormalizedInterval[] {
  if (!Array.isArray(excludedIntervals)) return [];
  const out: NormalizedInterval[] = [];
  for (const iv of excludedIntervals) {
    if (!iv) continue;
    const startTs = toTimestamp(iv.startTs ?? iv.startDate);
    const endTs = toTimestamp(iv.endTs ?? iv.endDate);
    if (!startTs || !endTs || endTs < startTs) continue;
    out.push({ startTs, endTs });
  }
  return out;
}

function intervalOverlapsExcluded(
  startTs: number,
  endTs: number,
  excludedRanges: NormalizedInterval[],
): boolean {
  if (!excludedRanges.length) return false;
  return excludedRanges.some(
    (range) => startTs <= range.endTs && endTs >= range.startTs,
  );
}

function roundQuantity(qty: number): number | null {
  if (!Number.isFinite(qty) || qty <= 0) return null;
  return qty >= 10 ? Math.round(qty) : Math.round(qty * 10) / 10;
}

interface GroupedInvoice {
  key: string;
  timestamp: number;
  date: string;
  quantity: number;
  daysEmpty: number;
  excluded: boolean;
}

function groupDistinctInvoices(
  historyEntries: ForecastHistoryEntry[] = [],
): GroupedInvoice[] {
  if (!Array.isArray(historyEntries) || historyEntries.length === 0) return [];
  const byInvoice = new Map<string, GroupedInvoice>();

  for (const entry of historyEntries) {
    if (!entry) continue;
    const ts = toTimestamp(entry.timestamp ?? entry.date);
    const qty = Number(entry.quantity);
    const safeQty = Number.isFinite(qty) && qty > 0 ? qty : 0;
    const invKey =
      String(entry.receiptId || '').trim() ||
      String(entry.invoiceNumber || '').trim() ||
      `${ts}-${String(entry.date || '')}`;

    const existing = byInvoice.get(invKey);
    if (existing) {
      existing.quantity += safeQty;
      if (Number(entry.daysEmpty) > 0) {
        existing.daysEmpty = Math.max(
          existing.daysEmpty,
          Number(entry.daysEmpty),
        );
      }
      if (entry.excluded) existing.excluded = true;
    } else {
      byInvoice.set(invKey, {
        key: invKey,
        timestamp: ts,
        date: entry.date || '',
        quantity: safeQty,
        daysEmpty: Number(entry.daysEmpty) > 0 ? Number(entry.daysEmpty) : 0,
        excluded: Boolean(entry.excluded),
      });
    }
  }

  return Array.from(byInvoice.values()).sort(
    (a, b) => a.timestamp - b.timestamp,
  );
}

function toCalendarDateKey(ts: number, fallbackDate?: string): string {
  const fromFallback = toTimestamp(fallbackDate);
  if (Number.isFinite(fromFallback) && fromFallback > 0) {
    const d = new Date(fromFallback);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate(),
    ).padStart(2, '0')}`;
  }
  const fromTs = toTimestamp(ts);
  if (Number.isFinite(fromTs) && fromTs > 0) {
    const d = new Date(fromTs);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate(),
    ).padStart(2, '0')}`;
  }
  return '';
}

function groupDistinctOrderDates(invoices: GroupedInvoice[] = []): GroupedInvoice[] {
  const byDate = new Map<string, GroupedInvoice>();
  for (const inv of invoices) {
    const dateKey = toCalendarDateKey(inv.timestamp, inv.date);
    if (!dateKey) continue;
    const existing = byDate.get(dateKey);
    if (existing) {
      existing.quantity += inv.quantity;
      if (inv.daysEmpty > existing.daysEmpty) existing.daysEmpty = inv.daysEmpty;
      if (inv.excluded) existing.excluded = true;
    } else {
      const [ky, km, kd] = dateKey.split('-').map(Number);
      const normalizedTs =
        ky && km && kd
          ? new Date(ky, km - 1, kd).getTime()
          : inv.timestamp > 0
            ? new Date(
                new Date(inv.timestamp).getFullYear(),
                new Date(inv.timestamp).getMonth(),
                new Date(inv.timestamp).getDate(),
              ).getTime()
            : 0;
      byDate.set(dateKey, {
        key: dateKey,
        timestamp: normalizedTs,
        date: inv.date,
        quantity: inv.quantity,
        daysEmpty: inv.daysEmpty,
        excluded: inv.excluded,
      });
    }
  }
  return Array.from(byDate.values()).sort((a, b) => a.timestamp - b.timestamp);
}

function computeAdjustedCadenceDays(
  orderDates: GroupedInvoice[],
  excludedRanges: NormalizedInterval[],
): number | null {
  if (orderDates.length < 2) return null;
  const activeDurations: number[] = [];

  for (let i = 1; i < orderDates.length; i += 1) {
    const prev = orderDates[i - 1];
    const curr = orderDates[i];
    if (!prev.timestamp || !curr.timestamp || curr.timestamp <= prev.timestamp) {
      continue;
    }
    if (
      curr.excluded ||
      intervalOverlapsExcluded(prev.timestamp, curr.timestamp, excludedRanges)
    ) {
      continue;
    }
    const rawDays = (curr.timestamp - prev.timestamp) / MS_PER_DAY;
    const adjustedDays = Math.max(1, rawDays - (curr.daysEmpty || 0));
    activeDurations.push(adjustedDays);
  }

  if (activeDurations.length === 0) return null;
  const avg =
    activeDurations.reduce((sum, d) => sum + d, 0) / activeDurations.length;
  return Math.max(1, Math.round(avg));
}

function formatForecastDate(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return '—';
  const d = new Date(ts);
  if (!Number.isFinite(d.getTime())) return '—';
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

export function computeReorderForecast(
  historyEntries: ForecastHistoryEntry[] = [],
  options: {
    targetDate?: Date | string | number;
    fallbackCadenceDays?: number | null;
    manualQuantity?: number | null;
    excludedIntervals?: ExcludedInterval[];
  } = {},
): ReorderForecastResult {
  const {
    targetDate = new Date(),
    fallbackCadenceDays = null,
    manualQuantity = null,
    excludedIntervals = [],
  } = options;

  const invoices = groupDistinctInvoices(historyEntries);
  const invoiceCount = invoices.length;
  const normalizedFallbackCadence =
    Number.isFinite(Number(fallbackCadenceDays)) &&
    Number(fallbackCadenceDays) > 0
      ? Math.round(Number(fallbackCadenceDays))
      : null;

  if (invoiceCount === 0) {
    const starterQty =
      Number.isFinite(Number(manualQuantity)) && Number(manualQuantity) > 0
        ? roundQuantity(Number(manualQuantity))
        : null;
    return {
      confidence: 'starter',
      invoiceCount: 0,
      distinctDateCount: 0,
      spanDays: 0,
      meetsForecastThreshold: false,
      suggestedQuantity: starterQty,
      cadenceDays: normalizedFallbackCadence,
      nextRestockDate: null,
      nextRestockTimestamp: null,
      latestOrderTimestamp: 0,
      daysUntilRestock: null,
      daysSinceLastOrder: null,
      isDormant: false,
      restockUrgency: 'pending',
      needsAttention: false,
      urgencyRank: 5,
      needsManualInput: true,
      needsMoreOrders: true,
      usedSeasonalFallback: false,
      seasonalSampleCount: 0,
    };
  }

  const refDate = targetDate instanceof Date ? targetDate : new Date(targetDate);
  const windowStart = new Date(
    refDate.getFullYear(),
    refDate.getMonth() - LEDGER_RULES.MAX_SEASONAL_MONTHS,
    1,
  ).getTime();
  const allOrderDates = groupDistinctOrderDates(invoices);
  const windowedOrderDates = allOrderDates.filter(
    (od) => od.timestamp >= windowStart,
  );
  const orderDates =
    windowedOrderDates.length > 0 ? windowedOrderDates : allOrderDates;
  const validTimestamps = orderDates
    .map((od) => od.timestamp)
    .filter((ts) => ts > 0);
  const distinctDateCount = orderDates.length;
  const spanDays =
    validTimestamps.length >= 2
      ? Math.round(
          (validTimestamps[validTimestamps.length - 1] - validTimestamps[0]) /
            MS_PER_DAY,
        )
      : 0;
  const meetsForecastThreshold = distinctDateCount >= 3;
  const latestTs =
    validTimestamps.length > 0
      ? validTimestamps[validTimestamps.length - 1]
      : 0;

  if (!meetsForecastThreshold) {
    return {
      confidence: invoiceCount === 1 ? 'single_order' : 'early_trend',
      invoiceCount,
      distinctDateCount,
      spanDays,
      meetsForecastThreshold: false,
      suggestedQuantity: null,
      cadenceDays: normalizedFallbackCadence,
      nextRestockDate: null,
      nextRestockTimestamp: null,
      latestOrderTimestamp: latestTs,
      daysUntilRestock: null,
      daysSinceLastOrder: null,
      isDormant: false,
      restockUrgency: 'pending',
      needsAttention: false,
      urgencyRank: 5,
      needsManualInput: false,
      needsMoreOrders: true,
      usedSeasonalFallback: false,
      seasonalSampleCount: distinctDateCount,
    };
  }

  const excludedRanges = normalizeExcludedIntervals(excludedIntervals);
  const cadenceDays =
    computeAdjustedCadenceDays(orderDates, excludedRanges) ??
    normalizedFallbackCadence;
  const nextRestockTimestamp =
    meetsForecastThreshold && latestTs > 0 && cadenceDays
      ? latestTs + cadenceDays * MS_PER_DAY
      : null;
  const nextRestockDate = nextRestockTimestamp
    ? formatForecastDate(nextRestockTimestamp)
    : null;

  const refMidnight = new Date(
    refDate.getFullYear(),
    refDate.getMonth(),
    refDate.getDate(),
  ).getTime();
  const daysUntilRestock =
    nextRestockTimestamp !== null
      ? Math.round((nextRestockTimestamp - refMidnight) / MS_PER_DAY)
      : null;
  const daysSinceLastOrder =
    latestTs > 0
      ? Math.max(0, Math.round((refMidnight - latestTs) / MS_PER_DAY))
      : null;
  const dormantThresholdDays = cadenceDays ? Math.max(30, cadenceDays * 3) : null;
  const isDormant = Boolean(
    meetsForecastThreshold &&
      dormantThresholdDays !== null &&
      daysSinceLastOrder !== null &&
      daysSinceLastOrder > dormantThresholdDays,
  );

  let restockUrgency: RestockUrgency = 'pending';
  let urgencyRank = 5;
  if (isDormant) {
    restockUrgency = 'dormant';
    urgencyRank = 6;
  } else if (meetsForecastThreshold && daysUntilRestock !== null) {
    if (daysUntilRestock < 0) {
      restockUrgency = 'overdue';
      urgencyRank = 0;
    } else if (daysUntilRestock === 0) {
      restockUrgency = 'due_today';
      urgencyRank = 1;
    } else if (daysUntilRestock <= 2) {
      restockUrgency = 'due_soon';
      urgencyRank = 2;
    } else if (daysUntilRestock <= 5) {
      restockUrgency = 'running_low';
      urgencyRank = 3;
    } else {
      restockUrgency = 'stocked';
      urgencyRank = 4;
    }
  }
  const needsAttention =
    !isDormant &&
    (restockUrgency === 'overdue' ||
      restockUrgency === 'due_today' ||
      restockUrgency === 'due_soon' ||
      restockUrgency === 'running_low');

  const distinctMonths = new Set(
    validTimestamps.map((ts) => {
      const d = new Date(ts);
      return `${d.getFullYear()}-${d.getMonth()}`;
    }),
  ).size;

  const isSeasonalEligible =
    invoiceCount >= LEDGER_RULES.MIN_SEASONAL_INVOICES &&
    (spanDays >= LEDGER_RULES.MIN_SEASONAL_SPAN_DAYS ||
      distinctMonths >= LEDGER_RULES.MIN_SEASONAL_MONTHS);

  if (!isSeasonalEligible) {
    const avgQty =
      invoices.reduce((sum, inv) => sum + inv.quantity, 0) / invoiceCount;
    return {
      confidence: 'early_trend',
      invoiceCount,
      distinctDateCount,
      spanDays,
      meetsForecastThreshold,
      suggestedQuantity: roundQuantity(avgQty),
      cadenceDays,
      nextRestockDate,
      nextRestockTimestamp,
      latestOrderTimestamp: latestTs,
      daysUntilRestock,
      daysSinceLastOrder,
      isDormant,
      restockUrgency,
      needsAttention,
      urgencyRank,
      needsManualInput: false,
      needsMoreOrders: false,
      usedSeasonalFallback: false,
      seasonalSampleCount: invoiceCount,
    };
  }

  const targetMonth = refDate.getMonth();
  const rollingInvoices = invoices.filter(
    (inv) => inv.timestamp >= windowStart && !inv.excluded,
  );
  const pool = rollingInvoices.length > 0 ? rollingInvoices : invoices;
  const matchingMonthInvoices = pool.filter(
    (inv) => inv.timestamp > 0 && new Date(inv.timestamp).getMonth() === targetMonth,
  );

  let suggestedQty: number;
  let usedSeasonalFallback = false;
  let seasonalSampleCount = matchingMonthInvoices.length;

  if (matchingMonthInvoices.length > 0) {
    suggestedQty =
      matchingMonthInvoices.reduce((sum, inv) => sum + inv.quantity, 0) /
      matchingMonthInvoices.length;
  } else {
    usedSeasonalFallback = true;
    const recentSlice = pool.slice(-Math.min(6, pool.length));
    seasonalSampleCount = recentSlice.length;
    suggestedQty =
      recentSlice.reduce((sum, inv) => sum + inv.quantity, 0) /
      recentSlice.length;
  }

  return {
    confidence: 'seasonal',
    invoiceCount,
    distinctDateCount,
    spanDays,
    meetsForecastThreshold,
    suggestedQuantity: roundQuantity(suggestedQty),
    cadenceDays,
    nextRestockDate,
    nextRestockTimestamp,
    latestOrderTimestamp: latestTs,
    daysUntilRestock,
    daysSinceLastOrder,
    isDormant,
    restockUrgency,
    needsAttention,
    urgencyRank,
    needsManualInput: false,
    needsMoreOrders: false,
    usedSeasonalFallback,
    seasonalSampleCount,
  };
}
