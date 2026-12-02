const MS_PER_DAY = 86400000;
const MAX_SEASONAL_MONTHS = 36;
const MIN_SEASONAL_INVOICES = 6;
const MIN_SEASONAL_SPAN_DAYS = 330;
const MIN_SEASONAL_MONTHS = 12;

export interface ForecastHistoryEntry {
  invoiceId: string;
  invoiceNumber?: string;
  date: string;
  timestamp: number;
  unitPrice: number;
  quantity: number;
}

export type RestockUrgency =
  | 'overdue'
  | 'due_today'
  | 'due_soon'
  | 'running_low'
  | 'stocked'
  | 'dormant'
  | 'pending';

export interface ReorderForecastResult {
  confidence: 'starter' | 'single_order' | 'early_trend' | 'seasonal';
  invoiceCount: number;
  distinctDateCount: number;
  spanDays: number;
  meetsForecastThreshold: boolean;
  suggestedQuantity: number | null;
  cadenceDays: number | null;
  nextRestockDate: string | null;
  daysUntilRestock: number | null;
  daysSinceLastOrder: number | null;
  isDormant: boolean;
  restockUrgency: RestockUrgency;
}

function roundQuantity(qty: number): number | null {
  if (!Number.isFinite(qty) || qty <= 0) return null;
  return qty >= 10 ? Math.round(qty) : Math.round(qty * 10) / 10;
}

function toForecastTimestamp(value: unknown): number {
  if (value == null) return 0;
  if (typeof value === 'object') {
    const maybeObj = value as {
      toDate?: () => Date;
      seconds?: number;
      _seconds?: number;
    };
    if (typeof maybeObj.toDate === 'function') {
      const dt = maybeObj.toDate();
      if (dt instanceof Date && Number.isFinite(dt.getTime())) {
        return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
      }
    }
    const secs =
      typeof maybeObj.seconds === 'number'
        ? maybeObj.seconds
        : typeof maybeObj._seconds === 'number'
          ? maybeObj._seconds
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
    const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|T|\s)/.exec(trimmed);
    if (isoMatch) {
      const year = Number(isoMatch[1]);
      const month = Number(isoMatch[2]);
      const day = Number(isoMatch[3]);
      const d = new Date(year, month - 1, day);
      if (
        Number.isFinite(d.getTime()) &&
        d.getFullYear() === year &&
        d.getMonth() === month - 1 &&
        d.getDate() === day
      ) {
        return d.getTime();
      }
    }
    const slashMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(trimmed);
    if (slashMatch) {
      const p1 = Number(slashMatch[1]);
      const p2 = Number(slashMatch[2]);
      let yr = Number(slashMatch[3]);
      if (yr < 100) yr += 2000;
      const month = p1 > 12 ? p2 : p1;
      const day = p1 > 12 ? p1 : p2;
      const d = new Date(yr, month - 1, day);
      if (
        Number.isFinite(d.getTime()) &&
        d.getFullYear() === yr &&
        d.getMonth() === month - 1 &&
        d.getDate() === day
      ) {
        return d.getTime();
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

function normalizeCalendarDateKey(ts: unknown, fallbackDate: unknown): {
  key: string;
  timestamp: number;
} | null {
  const resolved = toForecastTimestamp(fallbackDate) || toForecastTimestamp(ts);
  if (!Number.isFinite(resolved) || resolved <= 0) return null;
  const d = new Date(resolved);
  return {
    key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate(),
    ).padStart(2, '0')}`,
    timestamp: d.getTime(),
  };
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
  historyEntries: ForecastHistoryEntry[],
  targetDate = new Date(),
): ReorderForecastResult {
  if (!Array.isArray(historyEntries) || historyEntries.length === 0) {
    return {
      confidence: 'starter',
      invoiceCount: 0,
      distinctDateCount: 0,
      spanDays: 0,
      meetsForecastThreshold: false,
      suggestedQuantity: null,
      cadenceDays: null,
      nextRestockDate: null,
      daysUntilRestock: null,
      daysSinceLastOrder: null,
      isDormant: false,
      restockUrgency: 'pending',
    };
  }

  // Group into distinct invoices
  const byInvoice = new Map<
    string,
    { key: string; timestamp: number; date: string; quantity: number }
  >();
  for (const entry of historyEntries) {
    const invKey =
      String(entry.invoiceId || '').trim() ||
      String(entry.invoiceNumber || '').trim() ||
      `${entry.timestamp}-${entry.date}`;
    const safeQty = Number.isFinite(entry.quantity) && entry.quantity > 0 ? entry.quantity : 0;
    const existing = byInvoice.get(invKey);
    if (existing) {
      existing.quantity += safeQty;
    } else {
      byInvoice.set(invKey, {
        key: invKey,
        timestamp: entry.timestamp,
        date: entry.date,
        quantity: safeQty,
      });
    }
  }
  const invoices = Array.from(byInvoice.values()).sort(
    (a, b) => a.timestamp - b.timestamp,
  );
  const invoiceCount = invoices.length;

  // Collapse same-day invoices into distinct valid YYYY-MM-DD order dates
  const byDate = new Map<
    string,
    { key: string; timestamp: number; date: string; quantity: number }
  >();
  for (const inv of invoices) {
    const normalizedDate = normalizeCalendarDateKey(inv.timestamp, inv.date);
    if (!normalizedDate) continue;
    const existing = byDate.get(normalizedDate.key);
    if (existing) {
      existing.quantity += inv.quantity;
    } else {
      byDate.set(normalizedDate.key, {
        key: normalizedDate.key,
        timestamp: normalizedDate.timestamp,
        date: normalizedDate.key,
        quantity: inv.quantity,
      });
    }
  }
  const orderDates = Array.from(byDate.values()).sort(
    (a, b) => a.timestamp - b.timestamp,
  );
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
  const meetsForecastThreshold = distinctDateCount >= 2;
  const latestTs =
    validTimestamps.length > 0 ? validTimestamps[validTimestamps.length - 1] : 0;

  if (!meetsForecastThreshold) {
    return {
      confidence: invoiceCount === 1 ? 'single_order' : 'early_trend',
      invoiceCount,
      distinctDateCount,
      spanDays,
      meetsForecastThreshold: false,
      suggestedQuantity: null,
      cadenceDays: null,
      nextRestockDate: null,
      daysUntilRestock: null,
      daysSinceLastOrder: null,
      isDormant: false,
      restockUrgency: 'pending',
    };
  }

  const activeDurations: number[] = [];
  for (let i = 1; i < orderDates.length; i += 1) {
    const prev = orderDates[i - 1];
    const curr = orderDates[i];
    if (!prev.timestamp || !curr.timestamp || curr.timestamp <= prev.timestamp) {
      continue;
    }
    const rawDays = (curr.timestamp - prev.timestamp) / MS_PER_DAY;
    activeDurations.push(Math.max(1, rawDays));
  }
  const cadenceDays =
    activeDurations.length > 0
      ? Math.max(
          1,
          Math.round(
            activeDurations.reduce((s, d) => s + d, 0) / activeDurations.length,
          ),
        )
      : null;

  const nextRestockTimestamp =
    meetsForecastThreshold && latestTs > 0 && cadenceDays
      ? latestTs + cadenceDays * MS_PER_DAY
      : null;
  const nextRestockDate = nextRestockTimestamp
    ? formatForecastDate(nextRestockTimestamp)
    : null;

  const refMidnight = new Date(
    targetDate.getFullYear(),
    targetDate.getMonth(),
    targetDate.getDate(),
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
  if (isDormant) {
    restockUrgency = 'dormant';
  } else if (meetsForecastThreshold && daysUntilRestock !== null) {
    if (daysUntilRestock < 0) restockUrgency = 'overdue';
    else if (daysUntilRestock === 0) restockUrgency = 'due_today';
    else if (daysUntilRestock <= 2) restockUrgency = 'due_soon';
    else if (daysUntilRestock <= 5) restockUrgency = 'running_low';
    else restockUrgency = 'stocked';
  }

  const distinctMonths = new Set(
    validTimestamps.map((ts) => {
      const d = new Date(ts);
      return `${d.getFullYear()}-${d.getMonth()}`;
    }),
  ).size;

  const isSeasonalEligible =
    invoiceCount >= MIN_SEASONAL_INVOICES &&
    (spanDays >= MIN_SEASONAL_SPAN_DAYS || distinctMonths >= MIN_SEASONAL_MONTHS);

  let suggestedQty: number;
  let confidence: ReorderForecastResult['confidence'] = 'early_trend';

  if (isSeasonalEligible) {
    confidence = 'seasonal';
    const targetMonth = targetDate.getMonth();
    const windowStart = new Date(
      targetDate.getFullYear(),
      targetDate.getMonth() - MAX_SEASONAL_MONTHS,
      1,
    ).getTime();
    const rolling = invoices.filter((inv) => inv.timestamp >= windowStart);
    const pool = rolling.length > 0 ? rolling : invoices;
    const matchingMonth = pool.filter(
      (inv) =>
        inv.timestamp > 0 && new Date(inv.timestamp).getMonth() === targetMonth,
    );
    if (matchingMonth.length > 0) {
      suggestedQty =
        matchingMonth.reduce((sum, inv) => sum + inv.quantity, 0) /
        matchingMonth.length;
    } else {
      const recentSlice = pool.slice(-Math.min(6, pool.length));
      suggestedQty =
        recentSlice.reduce((sum, inv) => sum + inv.quantity, 0) /
        recentSlice.length;
    }
  } else {
    suggestedQty =
      invoices.reduce((sum, inv) => sum + inv.quantity, 0) / invoiceCount;
  }

  return {
    confidence,
    invoiceCount,
    distinctDateCount,
    spanDays,
    meetsForecastThreshold,
    suggestedQuantity: roundQuantity(suggestedQty),
    cadenceDays,
    nextRestockDate,
    daysUntilRestock,
    daysSinceLastOrder,
    isDormant,
    restockUrgency,
  };
}
