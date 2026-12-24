import { Fragment, memo } from 'react';
import { Check, ChevronDown, Eye, Pencil, Trash2, X } from 'lucide-react';
import type { Language } from '../i18n/translations';
import { convertCurrency } from '../services/currencyService';
import {
  formatDisplayDate,
  normalizeInvoiceNumberDisplay,
  normalizePaymentRef,
  normalizeSupplierLookupKey,
  type InvoiceRecord,
} from '../services/portalService';
import type { InvoicePriceAlertSummary } from '../utils/priceCheck';
import {
  isImmediatePaymentTerms,
  isSettledOrNonPayable,
  resolveEffectiveDueDateMs,
  resolveInvoicePaymentStatus,
  formatExtractionValidationReasonMessage,
} from '@bim/ledger-core';
import { CheckPriceBadge } from './CheckPriceBadge';

export interface LedgerRowProps {
  inv: InvoiceRecord;
  isExpanded: boolean;
  isToggling: boolean;
  isDuplicate: boolean;
  isHighlighted?: boolean;
  isSelected?: boolean;
  isRemovingDup: boolean;
  rowAlerts?: InvoicePriceAlertSummary;
  displayCurrency: string;
  usdRates: Record<string, number>;
  supplierTermsMap?: Map<string, string>;
  todayKey?: string;
  lang: Language;
  statusLabels: Record<'paid' | 'due' | 'overdue', string>;
  markPaidBtnLabel: string;
  editBtnLabel: string;
  viewInvoiceBtnLabel: string;
  itemsCountLabel: string;
  noLineItemsLabel: string;
  colSkuLabel: string;
  colDescriptionLabel: string;
  colQtyLabel: string;
  colUnitPriceLabel: string;
  colLineTotalLabel: string;
  onOpenDetail: (inv: InvoiceRecord) => void;
  onOpenEdit: (inv: InvoiceRecord) => void;
  onOpenStatus: (inv: InvoiceRecord) => void;
  onOpenConfirmPaid: (inv: InvoiceRecord) => void;
  onToggleExpand: (id: string) => void;
  onDismissAlert: (inv: InvoiceRecord, alertType: 'priceHike' | 'priceCheck') => void;
  onDismissDuplicate: (inv: InvoiceRecord) => void;
  onRemoveDuplicate: (inv: InvoiceRecord) => void;
  onToggleSelect?: (id: string) => void;
}

export const LedgerRow = memo(function LedgerRow({
  inv,
  isExpanded,
  isToggling,
  isDuplicate,
  isHighlighted = false,
  isSelected = false,
  isRemovingDup,
  rowAlerts,
  displayCurrency,
  usdRates,
  supplierTermsMap,
  todayKey,
  lang,
  statusLabels,
  markPaidBtnLabel,
  editBtnLabel,
  viewInvoiceBtnLabel,
  itemsCountLabel,
  noLineItemsLabel,
  colSkuLabel,
  colDescriptionLabel,
  colQtyLabel,
  colUnitPriceLabel,
  colLineTotalLabel,
  onOpenDetail,
  onOpenEdit,
  onOpenStatus,
  onOpenConfirmPaid,
  onToggleExpand,
  onDismissAlert,
  onDismissDuplicate,
  onRemoveDuplicate,
  onToggleSelect,
}: LedgerRowProps) {
  const supKey = normalizeSupplierLookupKey(inv.supplier);
  const supTerms =
    (inv.supplierId ? supplierTermsMap?.get(String(inv.supplierId).trim()) : '') ||
    (supKey ? supplierTermsMap?.get(supKey) : '') ||
    '';
  const effectiveTerms = String(inv.creditTerms || supTerms || '').trim();
  const isNonPayableOrPaid =
    inv.status === 'paid' ||
    isImmediatePaymentTerms(effectiveTerms) ||
    isSettledOrNonPayable(inv);
  const resolvedPaymentStatus = isNonPayableOrPaid
    ? 'paid'
    : resolveInvoicePaymentStatus(inv, {
        supplierTermsMap,
        dueSoonDays: 7,
      });
  const effectiveDueMs = !isNonPayableOrPaid
    ? resolveEffectiveDueDateMs(inv, { supplierTermsMap })
    : null;
  const daysUntilDue = (() => {
    if (effectiveDueMs === null) return null;
    const now = new Date();
    const todayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    ).getTime();
    return Math.round((effectiveDueMs - todayStart) / 86_400_000);
  })();
  // Keep memo sensitive to midnight date rollovers via todayKey
  void todayKey;

  const unpaidBadge = (() => {
    if (resolvedPaymentStatus === 'overdue') {
      const overdueDays =
        daysUntilDue !== null && daysUntilDue < 0 ? Math.abs(daysUntilDue) : null;
      return {
        label:
          lang === 'zh'
            ? overdueDays
              ? `已逾期 ${overdueDays}天`
              : statusLabels.overdue
            : overdueDays
              ? `Overdue ${overdueDays}d`
              : statusLabels.overdue,
        className: 'border-rose-200 bg-rose-50 text-rose-700',
      };
    }
    if (resolvedPaymentStatus === 'due_today') {
      return {
        label: lang === 'zh' ? '今日到期' : 'Due Today',
        className: 'border-orange-300 bg-orange-50 text-orange-800',
      };
    }
    if (resolvedPaymentStatus === 'due_soon') {
      const d = daysUntilDue !== null && daysUntilDue > 0 ? daysUntilDue : 1;
      return {
        label: lang === 'zh' ? `${d}天后到期` : `Due in ${d}d`,
        className: 'border-amber-300 bg-amber-50 text-amber-800',
      };
    }
    return {
      label: statusLabels.due,
      className: 'border-amber-200 bg-amber-50/70 text-amber-700',
    };
  })();

  return (
    <Fragment>
      <tr
        data-ledger-row-id={inv.id}
        onClick={() => onOpenDetail(inv)}
        className={`cursor-pointer transition-colors duration-300 ${
          isHighlighted
            ? 'bg-amber-100/90 ring-2 ring-inset ring-amber-500'
            : isSelected
              ? 'bg-sky-50/90 hover:bg-sky-50'
              : isDuplicate
                ? 'bg-amber-50/60 hover:bg-amber-50'
                : 'hover:bg-[#F8FAFC]'
        }`}
      >
        <td
          className="w-9 py-2.5 pl-3 pr-1 align-middle"
          onClick={(e) => e.stopPropagation()}
        >
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => onToggleSelect?.(inv.id)}
            aria-label={
              lang === 'zh'
                ? `${isSelected ? '取消选择' : '选择'} ${inv.supplier}`
                : `${isSelected ? 'Deselect' : 'Select'} ${inv.supplier}`
            }
            className="h-3.5 w-3.5 rounded border-slate-300 text-[#3B6E9C] focus:ring-[#3B6E9C] cursor-pointer"
          />
        </td>
        <td className="py-2.5 pl-2 pr-1.5 xl:pl-3 xl:pr-2 text-left font-mono text-[#64748B] tabular-nums whitespace-nowrap">
          {formatDisplayDate(
            typeof inv.createdAtMs === 'number' &&
              Number.isFinite(inv.createdAtMs) &&
              inv.createdAtMs > 0
              ? (() => {
                  const d = new Date(inv.createdAtMs);
                  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                })()
              : inv.scannedDate || inv.date,
          )}
        </td>
        <td className="py-2.5 px-1.5 xl:px-2 text-left font-semibold text-[#0F172A]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span>{inv.supplier}</span>
            {isDuplicate && (
              <span className="inline-flex items-center whitespace-nowrap rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                {lang === 'zh' ? '重复' : 'Duplicate'}
              </span>
            )}
            {inv.extractionValidation?.needsReview === true && (
              <span
                title={
                  inv.extractionValidation.reasons
                    ?.map((r) =>
                      formatExtractionValidationReasonMessage(
                        r,
                        lang === 'zh' ? 'zh' : 'en',
                      ),
                    )
                    .join(' • ') ||
                  (lang === 'zh' ? '需要核对提取数据' : 'Needs Review')
                }
                className="inline-flex items-center whitespace-nowrap rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800"
              >
                {lang === 'zh' ? '待核对' : 'Needs Review'}
              </span>
            )}
            {inv.invoiceTaxMode === 'tax_inclusive' && (
              <span className="inline-flex items-center whitespace-nowrap rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                {lang === 'zh' ? '含税' : 'GCT incl.'}
              </span>
            )}
            {(inv.hasCreditNote || (inv.creditAmount ?? 0) > 0) && (
              <span className="inline-flex items-center whitespace-nowrap rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-700 tabular-nums">
                {lang === 'zh' ? '贷项通知单' : 'Credit Note'}
                {(inv.creditAmount ?? 0) > 0
                  ? ` · -${displayCurrency} ${convertCurrency(
                      inv.creditAmount || 0,
                      inv.currency,
                      displayCurrency,
                      usdRates,
                    ).toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}`
                  : ''}
              </span>
            )}
            {rowAlerts && rowAlerts.priceHikeCount > 0 && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 tabular-nums">
                <span>
                  ▲ +{rowAlerts.maxHikePercent}%
                  {rowAlerts.priceHikeCount > 1
                    ? ` (${rowAlerts.priceHikeCount})`
                    : ''}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDismissAlert(inv, 'priceHike');
                  }}
                  title={
                    lang === 'zh' ? '忽略涨价提醒' : 'Dismiss price hike alert'
                  }
                  aria-label={
                    lang === 'zh' ? '忽略涨价提醒' : 'Dismiss price hike alert'
                  }
                  className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-rose-600 transition-colors hover:bg-rose-200/70 hover:text-rose-900 cursor-pointer"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            )}
            {rowAlerts && rowAlerts.priceCheckCount > 0 && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 tabular-nums">
                <span>
                  {lang === 'zh' ? '⚠️ 核对单价' : '⚠️ Check price'}
                  {rowAlerts.priceCheckCount > 1
                    ? ` (${rowAlerts.priceCheckCount})`
                    : ''}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDismissAlert(inv, 'priceCheck');
                  }}
                  title={
                    lang === 'zh'
                      ? '忽略核对提醒'
                      : 'Dismiss price check alert'
                  }
                  aria-label={
                    lang === 'zh' ? '忽略核对提醒' : 'Dismiss price check alert'
                  }
                  className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-amber-700 transition-colors hover:bg-amber-200/70 hover:text-amber-950 cursor-pointer"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            )}
            {isDuplicate && (
              <>
                <button
                  type="button"
                  disabled={isRemovingDup}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDismissDuplicate(inv);
                  }}
                  title={
                    lang === 'zh'
                      ? '标记为非重复发票并移除重复标签'
                      : 'Mark as not a duplicate and remove the Duplicate label'
                  }
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-amber-300 bg-white px-2 py-0.5 text-[10px] font-bold text-amber-800 transition-colors hover:bg-amber-50 cursor-pointer disabled:opacity-50"
                >
                  <Check className="h-2.5 w-2.5 shrink-0" />
                  <span>{lang === 'zh' ? '非重复发票' : 'Not a Duplicate'}</span>
                </button>
                <button
                  type="button"
                  disabled={isRemovingDup}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveDuplicate(inv);
                  }}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-rose-200 bg-white px-2 py-0.5 text-[10px] font-bold text-rose-700 transition-colors hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="h-2.5 w-2.5 shrink-0" />
                  <span>
                    {isRemovingDup
                      ? lang === 'zh'
                        ? '删除中...'
                        : 'Removing...'
                      : lang === 'zh'
                        ? '删除重复'
                        : 'Remove Duplicate'}
                  </span>
                </button>
              </>
            )}
          </div>
        </td>
        <td className="py-2.5 px-1.5 xl:px-2 text-left font-mono text-[#475569]">
          <span>{normalizeInvoiceNumberDisplay(inv.invoiceNumber)}</span>
        </td>
        <td className="py-2.5 px-1.5 xl:px-2 text-left font-mono text-[#64748B] tabular-nums whitespace-nowrap">
          {formatDisplayDate(inv.date)}
        </td>
        <td className="py-2.5 px-1.5 xl:px-2 text-left">
          <div className="flex items-center gap-1.5">
            {isDuplicate && !inv.duplicateDismissed && inv.status !== 'paid' ? (
              <span className="inline-flex min-w-[66px] items-center justify-center whitespace-nowrap rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-center text-[10px] font-bold text-amber-800">
                {lang === 'zh' ? '重复' : 'Duplicate'}
              </span>
            ) : isNonPayableOrPaid ||
            resolvedPaymentStatus === 'paid' ||
            resolvedPaymentStatus === 'settled' ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenStatus(inv);
                }}
                title={
                  lang === 'zh'
                    ? '点击更新付款状态或参考号'
                    : 'Click to update payment status or Payment Ref#'
                }
                className="inline-flex min-w-[58px] items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-center text-[10px] font-bold text-emerald-700 transition-colors hover:border-emerald-300 hover:bg-emerald-100 cursor-pointer"
              >
                {statusLabels.paid}
              </button>
            ) : (
              <>
                <span
                  className={`inline-flex min-w-[66px] items-center justify-center whitespace-nowrap rounded-full border px-2 py-0.5 text-center text-[10px] font-bold ${unpaidBadge.className}`}
                >
                  {unpaidBadge.label}
                </span>
                <button
                  type="button"
                  disabled={isToggling}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenConfirmPaid(inv);
                  }}
                  className="inline-flex h-6.5 items-center justify-center rounded-md border border-emerald-200 bg-white px-2 text-[10px] font-semibold whitespace-nowrap text-emerald-700 transition-colors hover:bg-emerald-50 cursor-pointer disabled:opacity-50"
                >
                  {markPaidBtnLabel}
                </button>
              </>
            )}
          </div>
        </td>
        <td className="py-2.5 px-1.5 xl:px-2 text-left font-mono text-[#475569] tabular-nums whitespace-nowrap">
          <span className="inline-block max-w-[96px] truncate align-bottom">
            {normalizePaymentRef(inv.paymentConfirmationNumber) || '—'}
          </span>
        </td>
        <td className="py-2.5 px-1.5 xl:px-2 text-left text-[11px] font-medium text-[#475569] whitespace-nowrap">
          <span className="inline-block max-w-[110px] truncate align-bottom">
            {inv.scannedByActor?.trim() || '—'}
          </span>
        </td>
        <td className="py-2.5 px-1.5 xl:px-2 text-left font-mono font-bold text-[#0F172A] tabular-nums whitespace-nowrap">
          {displayCurrency}{' '}
          {convertCurrency(
            inv.total,
            inv.currency,
            displayCurrency,
            usdRates,
          ).toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </td>
        <td className="py-2.5 px-1.5 text-left whitespace-nowrap">
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenEdit(inv);
              }}
              aria-label={editBtnLabel}
              title={editBtnLabel}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition-colors hover:border-[#0F172A] hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-[#3B6E9C] cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5 shrink-0" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenDetail(inv);
              }}
              className="inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[11px] font-semibold text-[#3B6E9C] whitespace-nowrap transition-colors hover:border-[#3B6E9C] hover:bg-[#F0F9FF] focus-visible:outline-2 focus-visible:outline-[#3B6E9C] cursor-pointer"
            >
              <Eye className="h-3 w-3 shrink-0" />
              <span>{viewInvoiceBtnLabel}</span>
            </button>
          </div>
        </td>
        <td className="py-2.5 pl-1.5 pr-3 text-left whitespace-nowrap">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleExpand(inv.id);
            }}
            aria-expanded={isExpanded}
            aria-label={`${itemsCountLabel} (${inv.items.length})`}
            className={`inline-flex h-8 min-w-[46px] shrink-0 items-center justify-between gap-1 rounded-lg border px-2 text-[11px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#3B6E9C] cursor-pointer ${
              isExpanded
                ? 'border-[#3B6E9C] bg-[#F0F9FF] text-[#3B6E9C]'
                : 'border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#3B6E9C] hover:text-[#3B6E9C]'
            }`}
          >
            <span className="font-mono tabular-nums">{inv.items.length}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                isExpanded ? 'rotate-180' : ''
              }`}
            />
          </button>
        </td>
      </tr>

      {isExpanded && (
        <tr className="bg-[#F8FAFC]/80">
          <td colSpan={11} className="px-4 py-3">
            {inv.items.length === 0 ? (
              <p className="py-2 text-center text-xs text-[#64748B]">
                {noLineItemsLabel}
              </p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white text-xs">
                <div className="grid grid-cols-[115px_minmax(0,1fr)_80px_140px_140px] items-center gap-4 border-b border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
                  <div className="text-left">{colSkuLabel}</div>
                  <div className="text-left">{colDescriptionLabel}</div>
                  <div className="text-center">{colQtyLabel}</div>
                  <div className="text-right">{colUnitPriceLabel}</div>
                  <div className="text-right">{colLineTotalLabel}</div>
                </div>
                <div className="divide-y divide-[#F1F5F9]">
                  {inv.items.map((item, idx) => {
                    const primaryName =
                      lang === 'zh'
                        ? item.nameZh || item.nameEn
                        : item.nameEn || item.nameZh;
                    const resolvedSku = item.sku || item.itemCode || '';
                    const activeCheck =
                      rowAlerts?.activeCheckPriceByIndex.get(idx);
                    const activeHike =
                      rowAlerts?.activePriceHikeByIndex.get(idx);
                    const showCheck = Boolean(activeCheck);
                    const showHike = Boolean(
                      activeHike && activeHike.percent > 0,
                    );
                    const hikePct = activeHike?.percent ?? 0;
                    return (
                      <div
                        key={`${inv.id}-item-${idx}`}
                        className={`grid grid-cols-[115px_minmax(0,1fr)_80px_140px_140px] items-center gap-4 px-3 py-2 ${
                          showCheck || showHike ? 'bg-amber-50/50' : ''
                        }`}
                      >
                        <div className="min-w-0 text-left">
                          {resolvedSku ? (
                            <span className="inline-block max-w-full truncate rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-[#475569]">
                              {resolvedSku}
                            </span>
                          ) : (
                            <span className="font-mono text-[11px] text-[#94A3B8]">
                              —
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 text-left font-medium text-[#0F172A]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span>{primaryName}</span>
                            {item.taxMode === 'tax_inclusive' && (
                              <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-700">
                                {lang === 'zh' ? '含税' : 'GCT incl.'}
                              </span>
                            )}
                            {showHike && (
                              <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-700">
                                ▲ +{hikePct}%
                              </span>
                            )}
                            {showCheck && activeCheck && (
                              <CheckPriceBadge
                                reasons={activeCheck.reasons}
                                lang={lang}
                              />
                            )}
                          </div>
                        </div>
                        <div className="text-center font-mono text-[#64748B] tabular-nums">
                          {item.quantity}
                        </div>
                        <div className="text-right font-mono text-[#64748B] tabular-nums">
                          {displayCurrency}{' '}
                          {convertCurrency(
                            item.unitPrice,
                            inv.currency,
                            displayCurrency,
                            usdRates,
                          ).toLocaleString('en-US', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </div>
                        <div className="text-right font-mono font-bold text-[#0F172A] tabular-nums">
                          {displayCurrency}{' '}
                          {convertCurrency(
                            item.totalPrice,
                            inv.currency,
                            displayCurrency,
                            usdRates,
                          ).toLocaleString('en-US', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </td>
        </tr>
      )}
    </Fragment>
  );
});
