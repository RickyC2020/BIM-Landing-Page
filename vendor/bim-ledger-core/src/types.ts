export type LedgerLanguage = 'en' | 'zh';
export type LineItemTaxMode = 'tax_inclusive' | 'tax_exclusive' | 'tax_exempt';
export type InvoiceTaxMode =
  | 'tax_inclusive'
  | 'tax_exclusive'
  | 'mixed'
  | 'tax_exempt';

export interface LedgerLineItem {
  sku?: string | null;
  skuCode?: string | null;
  itemCode?: string | null;
  item_code?: string | null;
  code?: string | null;
  nameEn?: string | null;
  nameZh?: string | null;
  name?: string | null;
  description?: string | null;
  itemName?: string | null;
  quantity?: number | string | null;
  qty?: number | string | null;
  unitPrice?: number | string | null;
  totalPrice?: number | string | null;
  price?: number | string | null;
  mathResolved?: boolean;
  skuLinked?: boolean;
  uom?: string | null;
  weight?: number | string | null;
  netWeight?: number | string | null;
  discount?: number | string | null;
  discountAmount?: number | string | null;
  discountPercent?: number | string | null;
  discountPct?: number | string | null;
  gctAmount?: number | null;
  taxMode?: LineItemTaxMode;
  isPromotional?: boolean;
  isSample?: boolean;
  isReturn?: boolean;
  isCasePackPricing?: boolean;
  casePackMultiplier?: number | null;
}

export interface LedgerInvoiceRecord {
  id?: string | null;
  supplier?: string | null;
  companyName?: string | null;
  storeName?: string | null;
  supplierName?: string | null;
  invoiceNumber?: string | null;
  invoiceNo?: string | null;
  receiptNumber?: string | null;
  number?: string | null;
  date?: string | null;
  invoiceDate?: string | null;
  createdAt?: unknown;
  createdAtMs?: number;
  scannedAt?: unknown;
  currency?: string | null;
  total?: number | null;
  subtotal?: number | null;
  taxAmount?: number | null;
  taxLabel?: string | null;
  taxRate?: number | null;
  invoiceTaxMode?: InvoiceTaxMode;
  saleTotal?: number | null;
  returnsTotal?: number | null;
  returnsSubTotal?: number | null;
  returnsTax?: number | null;
  items?: LedgerLineItem[];
  isDuplicate?: boolean;
  duplicateDismissed?: boolean;
  notDuplicate?: boolean;
  deleted?: boolean;
  isDeleted?: boolean;
  deletedAt?: unknown;
  priceHikeDismissed?: boolean;
  priceCheckDismissed?: boolean;
  dismissedAlertKeys?: string[];
  dismissedPriceAlerts?: Record<string, Record<string, boolean>>;
  dismissedAlerts?: Record<string, Record<string, boolean>>;
  extractionValidation?: ExtractionValidation;
}

export interface ExtractionValidationReason {
  code: 'MATH_MISMATCH' | 'LOW_CONFIDENCE' | 'MISSING_TOTALS';
  message: string;
  field?: string;
  lineIndex?: number;
  expected?: number;
  actual?: number;
  confidence?: number;
  threshold?: number;
}

export interface ExtractionValidation {
  needsReview: boolean;
  reasons: ExtractionValidationReason[];
  flaggedFields: string[];
  mathDelta?: number;
  reviewedAt?: string | null;
}

export interface ExtractedLineItemFieldConfidences {
  code?: number;
  description?: number;
  uom?: number;
  quantity?: number;
  unit_price?: number;
  total_amount?: number;
  gct_amount?: number;
}

export interface ExtractedFieldConfidences {
  header?: Record<string, number>;
  lineItems?: ExtractedLineItemFieldConfidences[];
}

export interface ItemPriceHistoryEntry {
  median: number;
  prevPrice: number;
  prevDate: string;
  canonicalSku?: string;
  nameNorm?: string;
  packSize?: string;
  tokens?: string[];
}

export interface ResolvedItemHistoryMatch {
  entry: ItemPriceHistoryEntry;
  tier: 1 | 2 | 3;
  confidence: number;
  canonicalSku: string;
  autoLinkedSku: string | null;
}

export interface LineItemCheckDetails {
  flagged: boolean;
  mathMismatch: boolean;
  priceVariance: boolean;
  reasons: string[];
}

export interface ActivePriceHikeItemAlert {
  itemIndex: number;
  skuKey: string;
  nameKey: string;
  percent: number;
  prevPrice?: number;
  currPrice?: number;
  prevDate?: string;
}

export interface ActiveCheckPriceItemAlert {
  itemIndex: number;
  skuKey: string;
  nameKey: string;
  reasons: string[];
}

export interface InvoicePriceAlertSummary {
  priceCheckCount: number;
  priceHikeCount: number;
  maxHikePercent: number;
  activePriceHikes: ActivePriceHikeItemAlert[];
  activeCheckPrices: ActiveCheckPriceItemAlert[];
  activePriceHikeByIndex: Map<number, ActivePriceHikeItemAlert>;
  activeCheckPriceByIndex: Map<number, ActiveCheckPriceItemAlert>;
}

export interface LedgerRowAlertSummary {
  id: string;
  priceHikeCount: number;
  priceCheckCount: number;
  maxHikePercent: number;
  priceIncreasePct: number;
  checkPrice: boolean;
  isDuplicate: boolean;
  summary: InvoicePriceAlertSummary | null;
}

export interface LedgerAlertsEvaluationResult {
  alertsByReceiptId: Map<string, InvoicePriceAlertSummary>;
  rowAlertsById: Map<string, LedgerRowAlertSummary>;
  duplicateIds: Set<string>;
  priceIncreaseCount: number;
  warningCount: number;
}

export interface PreSavePriceCheckIssue {
  itemIndex: number;
  itemName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  lineTotalAsUnitPrice: boolean;
  mathMismatch: boolean;
  priceSpike: boolean;
  spikePercent: number;
  prevPrice: number;
  suggestedUnitPrice: number | null;
  suggestedTotalPrice: number | null;
  suggestedQty?: number;
  matchedTier?: 1 | 2 | 3;
  confidence?: number;
  canonicalSku?: string;
  skuLinked?: boolean;
  linkedSku?: string;
  autoLinkedSku: string | null;
  reasons: string[];
}

export interface PreSavePriceCheckResult {
  hasIssues: boolean;
  issues: PreSavePriceCheckIssue[];
  subtotalWarning: string | null;
}

export interface ForecastHistoryEntry {
  receiptId?: string;
  invoiceNumber?: string;
  date?: string;
  timestamp?: unknown;
  quantity: number;
  daysEmpty?: number;
  excluded?: boolean;
}

export interface ExcludedInterval {
  startTs?: unknown;
  endTs?: unknown;
  startDate?: unknown;
  endDate?: unknown;
}

export type RestockUrgency =
  | 'overdue'
  | 'due_today'
  | 'due_soon'
  | 'running_low'
  | 'stocked'
  | 'dormant'
  | 'pending';

export type ForecastConfidence =
  | 'starter'
  | 'single_order'
  | 'early_trend'
  | 'seasonal';

export interface ReorderForecastResult {
  confidence: ForecastConfidence;
  invoiceCount: number;
  distinctDateCount: number;
  spanDays: number;
  meetsForecastThreshold: boolean;
  suggestedQuantity: number | null;
  cadenceDays: number | null;
  nextRestockDate: string | null;
  nextRestockTimestamp: number | null;
  latestOrderTimestamp: number;
  daysUntilRestock: number | null;
  daysSinceLastOrder: number | null;
  isDormant: boolean;
  restockUrgency: RestockUrgency;
  needsAttention: boolean;
  urgencyRank: number;
  needsManualInput: boolean;
  needsMoreOrders: boolean;
  usedSeasonalFallback: boolean;
  seasonalSampleCount: number;
}
