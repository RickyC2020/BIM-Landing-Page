import {
  buildCsvDocument,
  buildLedgerReportHtml,
  formatCsvNumericCell,
  formatCsvTextCell,
  isImmediatePaymentTerms as coreIsImmediatePaymentTerms,
  isSettledOrNonPayable,
  resolveCreditDays as coreResolveCreditDays,
  resolveInvoicePaymentStatus,
  type LedgerReportRowInput,
  type LedgerReportScopeItem,
  type LedgerReportStatusKind,
} from '@bim/ledger-core';
import {
  formatDisplayDate,
  normalizeInvoiceNumberDisplay,
  normalizePaymentRef,
  normalizeSupplierLookupKey,
  resolveEffectiveDueDateMs,
  resolveInvoiceScannedByDisplay,
  type InvoiceRecord,
  type SupplierProfileRecord,
} from './portalService';

function hasImmediatePaymentTerms(
  inv: Pick<InvoiceRecord, 'creditTerms' | 'supplier' | 'supplierId'>,
  supplierTermsMap?: Map<string, string>,
): boolean {
  const supKey = normalizeSupplierLookupKey(inv.supplier);
  const supTerms =
    (inv.supplierId ? supplierTermsMap?.get(String(inv.supplierId).trim()) : '') ||
    (supKey ? supplierTermsMap?.get(supKey) : '') ||
    '';
  const effectiveTerms = String(inv.creditTerms || supTerms || '').trim();
  return Boolean(effectiveTerms && coreIsImmediatePaymentTerms(effectiveTerms));
}

function resolveCreditDays(terms?: string): number | null {
  if (!terms) return null;
  if (coreIsImmediatePaymentTerms(terms)) {
    const raw = String(terms).trim().toUpperCase();
    return raw === 'DUE ON RECEIPT' ? 0 : null;
  }
  return coreResolveCreditDays(terms);
}

function escapeCsvCell(val: unknown): string {
  return formatCsvTextCell(val);
}

export function exportInvoicesCsv(invoices: InvoiceRecord[], storeName: string) {
  const headers = ['Date', 'Supplier', 'Invoice #', 'Due Date', 'Status', 'Tax', 'Total', 'Currency'];
  const rows = invoices.map((inv) => [
    escapeCsvCell(inv.date),
    escapeCsvCell(inv.supplier),
    escapeCsvCell(inv.invoiceNumber),
    escapeCsvCell(inv.dueDate),
    escapeCsvCell(hasImmediatePaymentTerms(inv) ? 'PAID' : inv.status.toUpperCase()),
    formatCsvNumericCell(inv.taxAmount),
    formatCsvNumericCell(inv.total),
    escapeCsvCell(inv.currency),
  ]);
  const csv = buildCsvDocument(headers, rows, '\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${(storeName || 'bim-ledger').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-invoices.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function toIsoYmd(raw: string, fallbackYmd = ''): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed === '—') return fallbackYmd;
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) return fallbackYmd;
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDaysYmd(ymd: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return ymd;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function exportQuickBooksCsv(
  invoices: InvoiceRecord[],
  storeName: string,
  suppliers: SupplierProfileRecord[] = [],
) {
  const supplierTermsByKey = new Map<string, string>();
  suppliers.forEach((sup) => {
    const key = sup.name.trim().toLowerCase();
    if (key && sup.creditTerms) {
      supplierTermsByKey.set(key, sup.creditTerms);
    }
  });

  const headers = [
    'Vendor',
    'Bill Date',
    'Due Date',
    'Ref No.',
    'Subtotal',
    'Tax Amount',
    'Total Amount',
    'Status',
    'Memo',
  ];

  const csvCell = (val: unknown) => formatCsvTextCell(val);

  const rows = invoices.map((inv) => {
    const billDate = toIsoYmd(inv.date, new Date().toISOString().slice(0, 10));
    let dueDate = toIsoYmd(inv.dueDate, '');
    if (!dueDate && billDate) {
      const termsStr =
        inv.creditTerms ||
        supplierTermsByKey.get(inv.supplier.trim().toLowerCase()) ||
        '';
      const days = resolveCreditDays(termsStr);
      dueDate = days !== null ? addDaysYmd(billDate, days) : billDate;
    }
    const memoParts = [
      `${inv.items.length} line item${inv.items.length === 1 ? '' : 's'}`,
      inv.currency,
    ];
    if (inv.postedToQuickBooks) {
      memoParts.push('QB Posted');
    }
    return [
      csvCell(inv.supplier),
      csvCell(billDate),
      csvCell(dueDate || billDate),
      csvCell(inv.invoiceNumber),
      formatCsvNumericCell(inv.subtotal),
      formatCsvNumericCell(inv.taxAmount),
      formatCsvNumericCell(inv.total),
      csvCell(hasImmediatePaymentTerms(inv) ? 'PAID' : inv.status.toUpperCase()),
      csvCell(memoParts.join(' · ')),
    ];
  });

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${(storeName || 'bim-ledger').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-quickbooks-bills.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export interface PdfStatementOptions {
  trnNumber?: string;
  lang?: 'en' | 'zh';
  statusFilterLabel?: string;
  sortLabel?: string;
  activeFiltersSummary?: string;
  supplierTermsMap?: Map<string, string>;
  formatAmount?: (amount: number, sourceCurrency?: string) => string;
  convertAmount?: (amount: number, sourceCurrency?: string) => number;
  resolveScannedBy?: (inv: InvoiceRecord) => string;
}

export function downloadPdfStatement(
  invoices: InvoiceRecord[],
  storeName: string,
  currency: string,
  options?: PdfStatementOptions,
) {
  const win = window.open('', '_blank', 'width=960,height=740');
  if (!win) return;
  try {
    win.opener = null;
  } catch {
    // Ignore read-only opener implementations
  }

  const isZh = options?.lang === 'zh';
  const displayCurrency = String(currency || 'JMD').trim().toUpperCase() || 'JMD';

  const convertAmt = (amount: number, sourceCurrency?: string): number => {
    const safe = Number.isFinite(amount) ? amount : 0;
    if (typeof options?.convertAmount === 'function') {
      const converted = options.convertAmount(safe, sourceCurrency);
      return Number.isFinite(converted) ? converted : safe;
    }
    return safe;
  };

  const now = new Date();
  const todayStartMs = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();

  const reportRows: LedgerReportRowInput[] = invoices.map((inv) => {
    const amt = convertAmt(Number(inv.total) || 0, inv.currency);
    const taxAmt = convertAmt(Number(inv.taxAmount) || 0, inv.currency);

    const isSettled =
      inv.status === 'paid' ||
      hasImmediatePaymentTerms(inv, options?.supplierTermsMap) ||
      isSettledOrNonPayable(inv);
    const canonicalStatus = isSettled
      ? 'paid'
      : resolveInvoicePaymentStatus(inv, {
        supplierTermsMap: options?.supplierTermsMap,
        dueSoonDays: 7,
        todayStartMs,
      });
    const isPaidRow =
      canonicalStatus === 'paid' || canonicalStatus === 'settled';

    const effectiveDueMs = !isPaidRow
      ? resolveEffectiveDueDateMs(inv, options?.supplierTermsMap)
      : null;
    const diffDays =
      effectiveDueMs !== null
        ? Math.round((effectiveDueMs - todayStartMs) / 86_400_000)
        : null;

    let statusKind: LedgerReportStatusKind = 'unpaid';
    let statusLabel = isZh ? '未付' : 'Unpaid';
    let dueSubLabel = '';
    let dueSubTone: 'overdue' | 'amber' | null = null;

    if (isPaidRow) {
      statusKind = 'paid';
      const cleanRef = normalizePaymentRef(inv.paymentConfirmationNumber);
      statusLabel = `${isZh ? '已付' : 'Paid'}${cleanRef ? ` (#${cleanRef})` : ''}`;
    } else if (canonicalStatus === 'overdue') {
      const days = diffDays !== null && diffDays < 0 ? Math.abs(diffDays) : 1;
      statusKind = 'overdue';
      statusLabel = isZh ? '已逾期' : 'Overdue';
      dueSubLabel = isZh ? `逾期 ${days} 天` : `${days}d overdue`;
      dueSubTone = 'overdue';
    } else if (canonicalStatus === 'due_today') {
      statusKind = 'due_today';
      statusLabel = isZh ? '今日到期' : 'Due Today';
      dueSubLabel = isZh ? '今日到期' : 'Due today';
      dueSubTone = 'amber';
    } else if (canonicalStatus === 'due_soon') {
      const days = diffDays !== null && diffDays > 0 ? diffDays : 1;
      statusKind = 'due_soon';
      statusLabel = isZh ? '即将到期' : 'Due Soon';
      dueSubLabel = isZh ? `${days} 天后到期` : `Due in ${days}d`;
      dueSubTone = 'amber';
    }

    const toLocalYmd = (ms: number): string => {
      const d = new Date(ms);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    const dueDateDisplay = effectiveDueMs
      ? formatDisplayDate(toLocalYmd(effectiveDueMs))
      : inv.dueDate && inv.dueDate !== '—'
        ? formatDisplayDate(inv.dueDate)
        : '—';
    const scannedByDisplay = options?.resolveScannedBy
      ? options.resolveScannedBy(inv)
      : resolveInvoiceScannedByDisplay(inv);
    const dateAddedDisplay = inv.scannedDate
      ? formatDisplayDate(inv.scannedDate)
      : inv.createdAtMs && inv.createdAtMs > 0
        ? formatDisplayDate(toLocalYmd(inv.createdAtMs))
        : '—';
    const formattedAmount =
      typeof options?.formatAmount === 'function'
        ? options.formatAmount(Number(inv.total) || 0, inv.currency)
        : undefined;

    return {
      invoiceDate: formatDisplayDate(inv.date) || '—',
      dateAdded: dateAddedDisplay,
      supplier: inv.supplier || '—',
      invoiceNumber: normalizeInvoiceNumberDisplay(inv.invoiceNumber),
      terms: String(inv.creditTerms || '').trim(),
      dueDate: dueDateDisplay,
      dueSubLabel,
      dueSubTone,
      scannedBy: scannedByDisplay || '—',
      statusKind,
      statusLabel,
      amount: amt,
      formattedAmount,
      taxAmount: Number.isFinite(taxAmt) ? taxAmt : 0,
    };
  });

  const scopeItems: LedgerReportScopeItem[] = [];
  if (options?.statusFilterLabel) {
    scopeItems.push({
      label: isZh ? '状态' : 'Status',
      value: options.statusFilterLabel,
    });
  }
  if (options?.sortLabel) {
    scopeItems.push({
      label: isZh ? '排序' : 'Sort',
      value: options.sortLabel,
    });
  }
  if (options?.activeFiltersSummary) {
    scopeItems.push({ value: options.activeFiltersSummary });
  }

  const { html } = buildLedgerReportHtml({
    language: isZh ? 'zh' : 'en',
    storeName,
    trnNumber: options?.trnNumber,
    currency: displayCurrency,
    scopeItems,
    includeRecordsInScope: true,
    rows: reportRows,
    mode: 'screen',
  });

  win.document.write(html);
  win.document.close();
  win.focus();
  win.print();
}
