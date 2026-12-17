import {
  areDescriptionsCompatible as coreAreDescriptionsCompatible,
  buildAllInvoicesPriceAlertMap as coreBuildAllInvoicesPriceAlertMap,
  buildSupplierItemHistoryMap as coreBuildSupplierItemHistoryMap,
  computeNameTokenSimilarity as coreComputeNameTokenSimilarity,
  evaluateLedgerAlerts as coreEvaluateLedgerAlerts,
  evaluatePreSavePriceChecks as coreEvaluatePreSavePriceChecks,
  extractPackSizeToken as coreExtractPackSizeToken,
  getInvoicePriceAlertSummary as coreGetInvoicePriceAlertSummary,
  getItemNormKey as coreGetItemNormKey,
  getItemPriceHikePercent as coreGetItemPriceHikePercent,
  getLineItemCheckDetails as coreGetLineItemCheckDetails,
  isItemAlertDismissed as coreIsItemAlertDismissed,
  isNonProductLine as coreIsNonProductLine,
  lookupItemPriceHistory as coreLookupItemPriceHistory,
  resolveItemHistoryMatch as coreResolveItemHistoryMatch,
  tokenizeProductName as coreTokenizeProductName,
  type ActiveCheckPriceItemAlert as CoreActiveCheckPriceItemAlert,
  type ActivePriceHikeItemAlert as CoreActivePriceHikeItemAlert,
  type InvoicePriceAlertSummary as CoreInvoicePriceAlertSummary,
  type ItemPriceHistoryEntry as CoreItemPriceHistoryEntry,
  type LedgerAlertsEvaluationResult as CoreLedgerAlertsEvaluationResult,
  type LedgerRowAlertSummary as CoreLedgerRowAlertSummary,
  type LineItemCheckDetails as CoreLineItemCheckDetails,
  type PreSavePriceCheckIssue as CorePreSavePriceCheckIssue,
  type PreSavePriceCheckResult as CorePreSavePriceCheckResult,
  type ResolvedItemHistoryMatch as CoreResolvedItemHistoryMatch,
} from '@bim/ledger-core';
import type { Language } from '../i18n/translations';
import type { InvoiceLineItem, InvoiceRecord } from '../services/portalService';

export type ItemPriceHistoryEntry = CoreItemPriceHistoryEntry;
export type ResolvedItemHistoryMatch = CoreResolvedItemHistoryMatch;
export type LineItemCheckDetails = CoreLineItemCheckDetails;
export type ActivePriceHikeItemAlert = CoreActivePriceHikeItemAlert;
export type ActiveCheckPriceItemAlert = CoreActiveCheckPriceItemAlert;
export type InvoicePriceAlertSummary = CoreInvoicePriceAlertSummary;
export type LedgerRowAlertSummary = CoreLedgerRowAlertSummary;
export type LedgerAlertsEvaluationResult = CoreLedgerAlertsEvaluationResult;
export type PreSavePriceCheckIssue = CorePreSavePriceCheckIssue;
export type PreSavePriceCheckResult = CorePreSavePriceCheckResult;

export function extractPackSizeToken(raw: string | undefined | null): string {
  return coreExtractPackSizeToken(raw);
}

export function tokenizeProductName(raw: string | undefined | null): string[] {
  return coreTokenizeProductName(raw);
}

export function computeNameTokenSimilarity(
  nameA: string | undefined | null,
  nameB: string | undefined | null,
): number {
  return coreComputeNameTokenSimilarity(nameA, nameB);
}

export function areDescriptionsCompatible(
  descA?: string | null,
  descB?: string | null,
): boolean {
  return coreAreDescriptionsCompatible(descA, descB);
}

export function isNonProductLine(
  item: Pick<InvoiceLineItem, 'nameEn' | 'nameZh'>,
): boolean {
  return coreIsNonProductLine(item);
}

export function buildSupplierItemHistoryMap(
  invoice: InvoiceRecord,
  allInvoices?: InvoiceRecord[],
): Map<string, ItemPriceHistoryEntry> {
  return coreBuildSupplierItemHistoryMap(invoice, allInvoices);
}

export function getLineItemCheckDetails(params: {
  item: InvoiceLineItem;
  currency: string;
  historyEntry?: ItemPriceHistoryEntry;
  lang: Language;
}): LineItemCheckDetails {
  return coreGetLineItemCheckDetails(params);
}

export function getItemNormKey(item: InvoiceLineItem): string {
  return coreGetItemNormKey(item);
}

export function resolveItemHistoryMatch(
  item: InvoiceLineItem,
  historyMap: Map<string, ItemPriceHistoryEntry>,
  supplierSkuAliases?: Record<string, string>,
): ResolvedItemHistoryMatch | undefined {
  return coreResolveItemHistoryMatch(item, historyMap, supplierSkuAliases);
}

export function lookupItemPriceHistory(
  item: InvoiceLineItem,
  historyMap: Map<string, ItemPriceHistoryEntry>,
  supplierSkuAliases?: Record<string, string>,
): ItemPriceHistoryEntry | undefined {
  return coreLookupItemPriceHistory(item, historyMap, supplierSkuAliases);
}

export function isItemAlertDismissed(
  invoice: InvoiceRecord,
  item: InvoiceLineItem,
  alertType: 'priceHike' | 'priceCheck',
): boolean {
  return coreIsItemAlertDismissed(invoice, item, alertType);
}

export function getItemPriceHikePercent(
  item: InvoiceLineItem,
  historyEntry?: ItemPriceHistoryEntry,
): number {
  return coreGetItemPriceHikePercent(item, historyEntry);
}

export function getInvoicePriceAlertSummary(
  invoice: InvoiceRecord,
  allInvoices: InvoiceRecord[] | undefined,
  lang: Language,
): InvoicePriceAlertSummary {
  return coreGetInvoicePriceAlertSummary(invoice, allInvoices, lang);
}

export function buildAllInvoicesPriceAlertMap(
  allInvoices: InvoiceRecord[] | undefined,
  lang: Language,
  skuAliasesBySupplier?: Map<string, Record<string, string>>,
): Map<string, InvoicePriceAlertSummary> {
  return coreBuildAllInvoicesPriceAlertMap(
    allInvoices,
    lang,
    skuAliasesBySupplier,
  );
}

export function evaluateLedgerAlerts(
  invoices: InvoiceRecord[] | undefined,
  options?: {
    lang?: Language;
    skuAliasesBySupplier?: Map<string, Record<string, string>>;
    activeIds?: Set<string>;
  },
): LedgerAlertsEvaluationResult {
  return coreEvaluateLedgerAlerts(invoices, options);
}

export function evaluatePreSavePriceChecks(params: {
  supplier: string;
  currency?: string;
  items: InvoiceLineItem[];
  subtotal?: number;
  invoiceTotal?: number;
  taxAmount?: number;
  tax?: number;
  taxRate?: number;
  discountAmount?: number;
  creditNoteAmount?: number;
  returnsTotal?: number;
  existingInvoices?: InvoiceRecord[];
  supplierSkuAliases?: Record<string, string>;
  lang?: Language;
}): PreSavePriceCheckResult {
  return coreEvaluatePreSavePriceChecks(params);
}
