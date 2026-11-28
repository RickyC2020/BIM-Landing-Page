import type { Language } from '../i18n/translations';
import type { InvoiceLineItem, InvoiceRecord } from '../services/portalService';

export interface ItemPriceHistoryEntry {
  median: number;
  prevPrice: number;
  prevDate: string;
}

export interface LineItemCheckDetails {
  flagged: boolean;
  mathMismatch: boolean;
  priceVariance: boolean;
  reasons: string[];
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
  if (!clean || clean === 'USD' || clean === 'JMD' || clean === 'CAD') {
    return `${clean || 'JMD'} $`;
  }
  return `${clean} `;
}

export function buildSupplierItemHistoryMap(
  invoice: InvoiceRecord,
  allInvoices?: InvoiceRecord[],
): Map<string, ItemPriceHistoryEntry> {
  const map = new Map<string, ItemPriceHistoryEntry>();
  if (!invoice || !Array.isArray(allInvoices)) return map;

  const targetSup = normKey(invoice.supplier);
  if (!targetSup) return map;

  const entriesByItem = new Map<string, Array<{ price: number; date: string; ts: number }>>();
  allInvoices.forEach((inv) => {
    if (inv.id === invoice.id || normKey(inv.supplier) !== targetSup) return;
    const rawDate = String(inv.date || '').trim();
    const ts = rawDate && rawDate !== '—' ? Date.parse(rawDate) || 0 : 0;
    inv.items.forEach((it) => {
      const up = Number(it.unitPrice) || 0;
      const tp = Number(it.totalPrice) || 0;
      if (up <= 0 || tp <= 0) return;
      const key = normKey(it.nameEn || it.nameZh);
      if (!key) return;
      const arr = entriesByItem.get(key) || [];
      arr.push({ price: up, date: rawDate && rawDate !== '—' ? rawDate : '', ts });
      entriesByItem.set(key, arr);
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
    map.set(key, {
      median,
      prevPrice: latest?.price ?? median,
      prevDate: latest?.date ?? '',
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

  const lowPriceAnomaly =
    histMedian > 0 && unitPrice > 0 && unitPrice < histMedian * 0.6;
  const highOutlier =
    qty === 1 && histMedian > 0 && unitPrice >= histMedian * 2.5;
  const significantVariance =
    prevPrice > 0 &&
    unitPrice > 0 &&
    Math.abs(unitPrice - prevPrice) / prevPrice >= 0.25;

  const priceVariance = lowPriceAnomaly || highOutlier || significantVariance;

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
  return normKey(item.nameEn || item.nameZh);
}

export function getItemPriceHikePercent(
  item: InvoiceLineItem,
  historyEntry?: ItemPriceHistoryEntry,
): number {
  const unitPrice = Number(item.unitPrice) || 0;
  const prevPrice = Number(historyEntry?.prevPrice) || 0;
  if (unitPrice <= 0 || prevPrice <= 0 || unitPrice <= prevPrice) return 0;
  const pct = Math.round(((unitPrice - prevPrice) / prevPrice) * 100);
  return pct >= 3 ? pct : 0;
}

export interface InvoicePriceAlertSummary {
  priceCheckCount: number;
  priceHikeCount: number;
  maxHikePercent: number;
}

export function getInvoicePriceAlertSummary(
  invoice: InvoiceRecord,
  allInvoices: InvoiceRecord[] | undefined,
  lang: Language,
): InvoicePriceAlertSummary {
  if (!invoice || !Array.isArray(invoice.items) || invoice.items.length === 0) {
    return { priceCheckCount: 0, priceHikeCount: 0, maxHikePercent: 0 };
  }
  const historyMap = buildSupplierItemHistoryMap(invoice, allInvoices);
  let priceCheckCount = 0;
  let priceHikeCount = 0;
  let maxHikePercent = 0;

  for (const item of invoice.items) {
    const key = getItemNormKey(item);
    const historyEntry = key ? historyMap.get(key) : undefined;
    const checkDetails = getLineItemCheckDetails({
      item,
      currency: invoice.currency,
      historyEntry,
      lang,
    });
    if (checkDetails.flagged) {
      priceCheckCount += 1;
    }
    const hikePct = getItemPriceHikePercent(item, historyEntry);
    if (hikePct > 0) {
      priceHikeCount += 1;
      if (hikePct > maxHikePercent) maxHikePercent = hikePct;
    }
  }

  return { priceCheckCount, priceHikeCount, maxHikePercent };
}

export function buildAllInvoicesPriceAlertMap(
  allInvoices: InvoiceRecord[] | undefined,
  lang: Language,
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

  bySupplier.forEach((supInvoices) => {
    const entriesByItem = new Map<
      string,
      Array<{ invoiceId: string; price: number; date: string; ts: number }>
    >();

    for (const inv of supInvoices) {
      const rawDate = String(inv.date || '').trim();
      const ts = rawDate && rawDate !== '—' ? Date.parse(rawDate) || 0 : 0;
      const cleanDate = rawDate && rawDate !== '—' ? rawDate : '';
      for (const it of inv.items) {
        const up = Number(it.unitPrice) || 0;
        const tp = Number(it.totalPrice) || 0;
        if (up <= 0 || tp <= 0) continue;
        const key = normKey(it.nameEn || it.nameZh);
        if (!key) continue;
        const arr = entriesByItem.get(key);
        const entry = { invoiceId: inv.id, price: up, date: cleanDate, ts };
        if (arr) arr.push(entry);
        else entriesByItem.set(key, [entry]);
      }
    }

    // Pre-sort each item's entries descending by timestamp once
    entriesByItem.forEach((arr) => {
      arr.sort((a, b) => b.ts - a.ts);
    });

    for (const inv of supInvoices) {
      if (
        (inv.priceHikeDismissed && inv.priceCheckDismissed) ||
        !Array.isArray(inv.items) ||
        inv.items.length === 0
      ) {
        continue;
      }

      let priceCheckCount = 0;
      let priceHikeCount = 0;
      let maxHikePercent = 0;

      for (const item of inv.items) {
        const key = getItemNormKey(item);
        const allEntries = key ? entriesByItem.get(key) : undefined;
        let historyEntry: ItemPriceHistoryEntry | undefined;

        if (allEntries && allEntries.length > 0) {
          const otherPrices: number[] = [];
          let latestOther: { price: number; date: string } | undefined;
          for (const e of allEntries) {
            if (e.invoiceId === inv.id) continue;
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

        if (!inv.priceCheckDismissed) {
          const checkDetails = getLineItemCheckDetails({
            item,
            currency: inv.currency,
            historyEntry,
            lang,
          });
          if (checkDetails.flagged) priceCheckCount += 1;
        }
        if (!inv.priceHikeDismissed) {
          const hikePct = getItemPriceHikePercent(item, historyEntry);
          if (hikePct > 0) {
            priceHikeCount += 1;
            if (hikePct > maxHikePercent) maxHikePercent = hikePct;
          }
        }
      }

      if (priceCheckCount > 0 || priceHikeCount > 0) {
        result.set(inv.id, { priceCheckCount, priceHikeCount, maxHikePercent });
      }
    }
  });

  return result;
}
