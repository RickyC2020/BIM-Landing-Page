import type {
  ExtractedFieldConfidences,
  ExtractedLineItemFieldConfidences,
  ExtractionValidation,
  ExtractionValidationReason,
  InvoiceTaxMode,
  LineItemTaxMode,
} from './types';

export const DOCUMENT_AI_DEFAULT_PROCESSOR_NAME =
  'projects/supermarket-receipt-bot/locations/us/processors/9fe539733b0da67f';

export const DOCUMENT_AI_DEFAULT_LOCATION = 'us';

export const FIELD_CONFIDENCE_THRESHOLDS: Readonly<Record<string, number>> = {
  'delivery_details/payment_due_on': 0.91,
  'invoice_details/invoice_number': 0.75,
  'totals/total_gct': 0.67,
  'invoice_details/terms': 0.65,
  'line_item/description': 0.57,
  'line_item/quantity': 0.54,
  'line_item/uom': 0.51,
  'merchant_details/merchant_name': 0.49,
  'invoice_details/invoice_date': 0.44,
  'line_item/code': 0.14,
  'customer_details/customer_number': 0.08,
  'line_item/total_amount': 0.0,
  'line_item/unit_price': 0.0,
  'totals/invoice_total': 0.0,
  'totals/subtotal': 0.0,
} as const;

export const BIM_V1_THRESHOLDS = {
  LINE_GCT_MIN_CONFIDENCE: 0.95,
  MERCHANT_NAME_MIN_CONFIDENCE: 0.65,
  INVOICE_DATE_MIN_CONFIDENCE: 0.55,
  MATH_TOLERANCE: 0.05,
  DECIMAL_DROP_TOLERANCE: 0.02,
  FALLBACK_AVG_CONFIDENCE_MIN: 0.75,
  CASE_PACK_MIN_MULTIPLIER: 2,
  CASE_PACK_MAX_MULTIPLIER: 200,
  HEADER_SCAN_CHAR_LIMIT: 600,
  DATE_HEADER_SCAN_CHAR_LIMIT: 500,
} as const;

export interface DocumentAiTextSegment {
  startIndex?: number | string;
  endIndex?: number | string;
}

export interface DocumentAiMoneyValue {
  currencyCode?: string;
  units?: number | string;
  nanos?: number;
}

export interface DocumentAiDateValue {
  year?: number;
  month?: number;
  day?: number;
}

export interface DocumentAiNormalizedValue {
  text?: string;
  moneyValue?: DocumentAiMoneyValue;
  dateValue?: DocumentAiDateValue;
  floatValue?: number;
  integerValue?: number;
}

export interface DocumentAiVertex {
  x?: number;
  y?: number;
}

export interface DocumentAiBoundingPoly {
  normalizedVertices?: DocumentAiVertex[];
  vertices?: DocumentAiVertex[];
}

export interface DocumentAiPageRef {
  page?: number | string;
  boundingPoly?: DocumentAiBoundingPoly;
}

export interface DocumentAiEntity {
  type?: string;
  mentionText?: string;
  confidence?: number;
  normalizedValue?: DocumentAiNormalizedValue;
  properties?: DocumentAiEntity[];
  textAnchor?: {
    content?: string;
    textSegments?: DocumentAiTextSegment[];
  };
  pageAnchor?: {
    pageRefs?: DocumentAiPageRef[];
  };
}

export interface DocumentAiPageLayoutItem {
  layout?: {
    orientation?: string;
    textAnchor?: {
      content?: string;
      textSegments?: DocumentAiTextSegment[];
    };
    boundingPoly?: DocumentAiBoundingPoly;
  };
}

export interface DocumentAiPageInput {
  pageNumber?: number;
  layout?: {
    orientation?: string;
    boundingPoly?: DocumentAiBoundingPoly;
  };
  lines?: DocumentAiPageLayoutItem[];
  paragraphs?: DocumentAiPageLayoutItem[];
  blocks?: DocumentAiPageLayoutItem[];
  tokens?: DocumentAiPageLayoutItem[];
}

export interface DocumentAiDocumentInput {
  text?: string;
  entities?: DocumentAiEntity[];
  pages?: DocumentAiPageInput[];
}

export interface SupplierSignature {
  canonicalName: string;
  aliases: RegExp[];
  gctNumbers?: string[];
}

export const KNOWN_SUPPLIER_SIGNATURES: readonly SupplierSignature[] = [
  {
    canonicalName: 'Wisynco Group Limited',
    aliases: [/\bwisynco(?:\s+group(?:\s+(?:ltd\.?|limited))?)?\b/i],
    gctNumbers: ['000019941', '000049549'],
  },
  {
    canonicalName: 'Jamaica Biscuit Company Limited',
    aliases: [
      /\bjamaica\s+biscuit(?:\s+co(?:mpany)?\.?(?:\s+(?:ltd\.?|limited))?)?\b/i,
      /\bexcelsior\b/i,
    ],
    gctNumbers: ['000013625'],
  },
  {
    canonicalName: "Cal's Manufacturing Limited",
    aliases: [/\bcal'?s\s+manufacturing(?:\s+(?:ltd\.?|limited))?\b/i],
  },
  {
    canonicalName: 'Natural Health',
    aliases: [/\bnatural\s+health(?:\s+(?:products|distributors|ltd\.?|limited))?\b/i],
  },
  {
    canonicalName: 'Lasco Distributors Limited',
    aliases: [/\blasco\s+distributors(?:\s+(?:ltd\.?|limited))?\b/i],
  },
  {
    canonicalName: 'GraceKennedy Limited',
    aliases: [/\bgrace\s*kennedy(?:\s+(?:foods|limited|ltd\.?))?\b/i],
  },
  {
    canonicalName: 'Caribbean Producers Jamaica',
    aliases: [/\bcaribbean\s+producers(?:\s+jamaica)?(?:\s+(?:ltd\.?|limited))?\b/i],
  },
  {
    canonicalName: 'Seprod Limited',
    aliases: [/\bseprod(?:\s+(?:group|limited|ltd\.?))?\b/i],
  },
  {
    canonicalName: 'National Baking Company',
    aliases: [/\bnational\s+baking(?:\s+(?:company|co\.?))?(?:\s+(?:ltd\.?|limited))?\b/i],
  },
  {
    canonicalName: 'Desnoes & Geddes Limited',
    aliases: [/\b(?:red\s+stripe|desnoes\s*(?:&|and)\s*geddes)\b/i],
  },
  {
    canonicalName: 'Facey Commodity Company',
    aliases: [/\bfacey\s+commodity(?:\s+(?:company|co\.?))?(?:\s+(?:ltd\.?|limited))?\b/i],
  },
  {
    canonicalName: 'T. Geddes Grant',
    aliases: [/\bt\.?\s*geddes\s+grant\b/i],
  },
  {
    canonicalName: 'Rainforest Seafoods',
    aliases: [/\brainforest\s+(?:seafoods|caribbean)\b/i],
  },
];

export interface NormalizedExtractedLineItem {
  itemCode: string;
  nameEn: string;
  nameZh: string;
  quantity: number;
  caseQty?: number;
  unitPrice: number;
  totalPrice: number;
  price: number;
  uom?: string;
  gctAmount?: number | null;
  taxMode?: LineItemTaxMode;
  isPromotional?: boolean;
  isSample?: boolean;
  isReturn?: boolean;
  isCasePackPricing?: boolean;
  casePackMultiplier?: number | null;
  mathResolved?: boolean;
}

export interface DocumentAiValidationDiagnostics {
  processorVersion: string;
  merchantResolutionSource: 'entity' | 'gct_number' | 'header_alias' | 'known_supplier' | 'fallback';
  dateResolutionSource?: 'date_value' | 'entity' | 'header_text' | 'fallback_today';
  filteredLineGctCount: number;
  reconciledLineGctFallback: boolean;
  promotionalLineCount: number;
  returnedLineCount?: number;
  casePackLineCount: number;
  inferredTotalUsed: boolean;
  lineItemsSum: number;
  salesTotal?: number;
  saleTotal?: number;
  returnsTotal?: number;
  returnsSubTotal?: number;
  returnsTax?: number;
  subtotal: number;
  totalGct: number;
  invoiceTotal: number;
  documentMathValid: boolean;
  failedLineMathCount: number;
  avgCoreConfidence: number;
  coreConfidenceSamples: number;
  shouldFallbackToGemini: boolean;
  fallbackReasons: string[];
}

export interface NormalizedExtractedInvoice {
  companyName: string;
  accountNumber?: string;
  invoiceNumber: string;
  invoiceDate: string;
  creditTerms: string;
  dueDate: string;
  currency: string;
  subtotal?: number;
  salesTotal?: number;
  saleTotal?: number;
  returnsTotal?: number;
  returnsSubTotal?: number;
  returnsTax?: number;
  total: number;
  taxAmount: number;
  taxLabel: string;
  taxRate: number;
  invoiceTaxMode?: InvoiceTaxMode;
  items: NormalizedExtractedLineItem[];
  returnedItems?: NormalizedExtractedLineItem[];
  needsTotalReview?: boolean;
  needsDateReview?: boolean;
  inferredTotal?: boolean;
  reviewFlags?: string[];
  extractionSource?: 'document_ai' | 'gemini_fallback' | 'gemini';
  extractionDiagnostics?: DocumentAiValidationDiagnostics;
  fieldConfidences?: ExtractedFieldConfidences;
  extractionValidation?: ExtractionValidation;
}

export interface CasePackMathResult {
  valid: boolean;
  mode: 'promotional' | 'standard' | 'case_pack' | 'tax_inclusive' | 'mismatch';
  casePackMultiplier: number | null;
  diff: number;
}

export interface TaxInclusiveLineMathResult {
  valid: boolean;
  preTaxSubtotal: number;
  inferredGctAmount: number | null;
}

export interface RightColumnTotalRecoveryResult {
  recovered: boolean;
  totalAmount: number;
  gctAmount: number | null;
}

export interface DocumentAiPostProcessOptions {
  defaultCurrency?: string;
  processorVersion?: string;
  knownSuppliers?: string[];
  extraSignatures?: SupplierSignature[];
}

export interface DocumentAiPostProcessResult {
  invoice: NormalizedExtractedInvoice;
  shouldFallbackToGemini: boolean;
  fallbackReasons: string[];
  diagnostics: DocumentAiValidationDiagnostics;
}

const PROMO_TEXT_RE = /no\s*charge|free|bonus|foc/i;
const ZERO_SAMPLE_DESC_RE = /\b(no\s*charge|free|bonus|foc|samples?)\b/i;
const FREE_GOODS_DESC_RE =
  /\b(no\s*charge|free|bonus|foc|samples?|bogo|promo(?:tion(?:al)?)?|100%\s*discount)\b/i;
const RETURNS_HEADER_LINE_RE =
  /^\s*[-=*]*\s*R\s*E\s*T\s*U\s*R\s*N\s*S(?:\s*[:\-–—]\s*.*)?\s*[-=*]*\s*$/i;
const SALES_HEADER_LINE_RE =
  /^\s*[-=*]*\s*S\s*A\s*L\s*E\s*S(?:\s*[:\-–—]\s*.*)?\s*[-=*]*\s*$/i;
const RETURNS_ALT_HEADER_RE =
  /^\s*(?:CREDIT\s*\/\s*RETURNS\b.*|RETURNED\s+(?:GOODS|ITEMS|PRODUCTS)\b.*)$/i;
const RETURNS_HEADER_LOOSE_RE = /\bR\s*E\s*T\s*U\s*R\s*N\s*S\b/i;
const TOTAL_RETURNS_RE = /\bT\s*O\s*T\s*A\s*L\s+R\s*E\s*T\s*U\s*R\s*N\s*S\b/i;
const RETURNS_SUMMARY_LABEL_RE =
  /\b(?:T\s*O\s*T\s*A\s*L\s+R\s*E\s*T\s*U\s*R\s*N\s*S|R\s*E\s*T\s*U\s*R\s*N\s*S?\s+(?:S\s*U\s*B[\-\s]?T\s*O\s*T\s*A\s*L|T\s*A\s*X|G\s*C\s*T|T\s*O\s*T\s*A\s*L))\b/i;
const AMOUNT_FIRST_SUMMARY_RE =
  /^\s*\(?-?\s*(?:JMD|USD|J?\$)?\s*[\d,]+\.\d{2}-?[TEZ]?\)?\s+(?:Sales|Returns|Sub[\-\s]?Total|GCT|Taxes|Tax|Grand\s*Total|Net\s*Total|Total)\b/i;
const LABEL_FIRST_RETURNS_AMOUNT_RE =
  /^\s*(?:T\s*O\s*T\s*A\s*L\s+)?R\s*E\s*T\s*U\s*R\s*N\s*S(?:\s+(?:S\s*U\s*B[\-\s]?T\s*O\s*T\s*A\s*L|T\s*A\s*X|G\s*C\s*T|T\s*O\s*T\s*A\s*L))?\s*[:\-–—]?\s*\(?-?\s*(?:JMD|USD|J?\$)?\s*[\d,]+\.\d{2}-?[TEZ]?\)?\s*$/i;
const LABEL_FIRST_SUMMARY_RE =
  /^\s*(?:(?:T\s*O\s*T\s*A\s*L\s+)?(?:S\s*A\s*L\s*E\s*S?|R\s*E\s*T\s*U\s*R\s*N\s*S?)(?:\s+(?:S\s*U\s*B[\-\s]?T\s*O\s*T\s*A\s*L|T\s*A\s*X|G\s*C\s*T|T\s*O\s*T\s*A\s*L))?|S\s*U\s*B[\-\s]?T\s*O\s*T\s*A\s*L|G\s*R\s*A\s*N\s*D\s+T\s*O\s*T\s*A\s*L|N\s*E\s*T\s+T\s*O\s*T\s*A\s*L|GCT(?:\s*\d+%?)?|TAX(?:ES)?)\s*[:\-–—]?\s*\(?-?\s*(?:JMD|USD|J?\$)?\s*[\d,]+\.\d{2}-?[TEZ]?\)?\s*$/i;
const TOTAL_SALES_LINE_RE =
  /\b(?:T\s*O\s*T\s*A\s*L\s+S\s*A\s*L\s*E\s*S?|S\s*A\s*L\s*E\s*S?\s+T\s*O\s*T\s*A\s*L)\b/im;
const RETURNS_STOP_LINE_RE =
  /\b(?:T\s*O\s*T\s*A\s*L\s+R\s*E\s*T\s*U\s*R\s*N\s*S|R\s*E\s*T\s*U\s*R\s*N\s*S?\s+(?:S\s*U\s*B[\-\s]?T\s*O\s*T\s*A\s*L|T\s*A\s*X|G\s*C\s*T|T\s*O\s*T\s*A\s*L)|S\s*A\s*L\s*E\s*S?\s+T\s*O\s*T\s*A\s*L|S\s*U\s*B[\-\s]?T\s*O\s*T\s*A\s*L|G\s*R\s*A\s*N\s*D\s+T\s*O\s*T\s*A\s*L|N\s*E\s*T\s+T\s*O\s*T\s*A\s*L|I\s*N\s*V\s*O\s*I\s*C\s*E\s+T\s*O\s*T\s*A\s*L|T\s*O\s*T\s*A\s*L\s+(?:D\s*U\s*E|G\s*C\s*T)|A\s*M\s*O\s*U\s*N\s*T\s+D\s*U\s*E)\b/im;
const RETURN_PREFIX_DESC_RE = /^\s*(?:return\s*:|\(\s*return\s*\))/i;

function isSalesSectionHeaderText(lineText: string): boolean {
  const clean = String(lineText || '').trim();
  if (!clean) return false;
  if (TOTAL_SALES_LINE_RE.test(clean)) return false;
  if (/[\d,]+\.\d{2}/.test(clean)) return false;
  return SALES_HEADER_LINE_RE.test(clean);
}

function isReturnsSectionHeaderText(lineText: string): boolean {
  const clean = String(lineText || '').trim();
  if (!clean) return false;
  if (TOTAL_RETURNS_RE.test(clean)) return false;
  if (RETURNS_SUMMARY_LABEL_RE.test(clean)) return false;
  if (AMOUNT_FIRST_SUMMARY_RE.test(clean)) return false;
  if (LABEL_FIRST_RETURNS_AMOUNT_RE.test(clean)) return false;
  if (RETURNS_HEADER_LINE_RE.test(clean)) return true;
  if (RETURNS_ALT_HEADER_RE.test(clean)) return true;
  // Also match short decorative lines like "--- R E T U R N S ---"
  if (
    clean.length <= 48 &&
    RETURNS_HEADER_LOOSE_RE.test(clean) &&
    !/[\d,]+\.\d{2}/.test(clean)
  ) {
    return true;
  }
  return false;
}

function isReturnsStopLineText(lineText: string): boolean {
  const clean = String(lineText || '').trim();
  if (!clean) return false;
  return (
    isSalesSectionHeaderText(clean) ||
    RETURNS_STOP_LINE_RE.test(clean) ||
    AMOUNT_FIRST_SUMMARY_RE.test(clean) ||
    LABEL_FIRST_SUMMARY_RE.test(clean)
  );
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const FOOTER_STAMP_MARKER_RE =
  /\b(?:dispatched|dispatch\s+date|customer'?s?\s+signature|received\s+by|driver'?s?\s+signature|checked\s+by|signed\s+by)\b/i;

function formatValidIsoDate(
  year: number,
  month: number,
  day: number,
): string | null {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    return null;
  }
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function expandTwoDigitYear(rawYear: string): number {
  const n = parseInt(rawYear, 10);
  if (!Number.isFinite(n)) return NaN;
  if (rawYear.length === 2) {
    return n >= 70 ? 1900 + n : 2000 + n;
  }
  return n;
}

export function formatTodayLocalISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/**
 * Parses invoice dates into canonical YYYY-MM-DD without using US-centric `new Date(str)`
 * on slash-separated dates. Prioritizes:
 * 1. Canonical ISO / year-first (`YYYY-MM-DD`, `YYYY/MM/DD`, `YYYY.MM.DD`)
 * 2. Day-first (`DD/MM/YYYY`, `DD-MM-YYYY`, `DD.MM.YYYY`) with unambiguous MM/DD fallback when day > 12
 * 3. Named month formats (`25 Sep 2026`, `SEP 26 2026`, `25-Sep-2026`, `September 25, 2026`)
 */
export function parseInvoiceDateToISO(
  rawDate: unknown,
  options?: { preferDayFirst?: boolean },
): string | null {
  if (rawDate === null || rawDate === undefined) return null;

  if (rawDate instanceof Date) {
    if (Number.isNaN(rawDate.getTime())) return null;
    return formatValidIsoDate(
      rawDate.getFullYear(),
      rawDate.getMonth() + 1,
      rawDate.getDate(),
    );
  }

  if (typeof rawDate === 'object') {
    const dv = rawDate as DocumentAiDateValue;
    if (
      typeof dv.year === 'number' &&
      typeof dv.month === 'number' &&
      typeof dv.day === 'number'
    ) {
      return formatValidIsoDate(dv.year, dv.month, dv.day);
    }
    return null;
  }

  const s = String(rawDate).trim().replace(/\s+/g, ' ');
  if (!s) return null;

  // 1. Canonical year-first ISO / slash / dot formats (e.g. 2026-09-25, 2026/09/25, 2026.9.28)
  const ymd = /^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})(?:[T\s].*)?$/.exec(s);
  if (ymd) {
    return formatValidIsoDate(
      parseInt(ymd[1], 10),
      parseInt(ymd[2], 10),
      parseInt(ymd[3], 10),
    );
  }

  // 2. Numeric DD/MM/YYYY, DD-MM-YYYY, or DD.MM.YYYY (day-first by default)
  const dmy = /^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2}|\d{4})(?:\s+.*)?$/.exec(s);
  if (dmy) {
    const first = parseInt(dmy[1], 10);
    const second = parseInt(dmy[2], 10);
    const year = expandTwoDigitYear(dmy[3]);
    const preferDayFirst = options?.preferDayFirst !== false;

    if (second >= 13 && second <= 31 && first >= 1 && first <= 12) {
      return formatValidIsoDate(year, first, second);
    }
    if (preferDayFirst) {
      if (first >= 1 && first <= 31 && second >= 1 && second <= 12) {
        return formatValidIsoDate(year, second, first);
      }
      return null;
    }
    if (first >= 1 && first <= 12 && second >= 1 && second <= 31) {
      return formatValidIsoDate(year, first, second);
    }
    if (first >= 13 && first <= 31 && second >= 1 && second <= 12) {
      return formatValidIsoDate(year, second, first);
    }
    return null;
  }

  // 3a. Day-first named month (e.g. "25 Sep 2026", "25-Sep-2026", "25 September, 2026")
  const dayNamed =
    /^(\d{1,2})(?:st|nd|rd|th)?[\s\-\.,]+([A-Za-z]{3,9})\.?[\s\-\.,]+(\d{2}|\d{4})$/.exec(
      s,
    );
  if (dayNamed) {
    const day = parseInt(dayNamed[1], 10);
    const month = MONTH_NAME_MAP[dayNamed[2].toLowerCase()];
    const year = expandTwoDigitYear(dayNamed[3]);
    if (month) return formatValidIsoDate(year, month, day);
  }

  // 3b. Month-first named month (e.g. "SEP 26 2026", "September 25, 2026", "Dec 8, 2026")
  const monthNamed =
    /^([A-Za-z]{3,9})\.?[\s\-\.]+(\d{1,2})(?:st|nd|rd|th)?(?:[\s,\-\.]+)(\d{2}|\d{4})$/.exec(
      s,
    );
  if (monthNamed) {
    const month = MONTH_NAME_MAP[monthNamed[1].toLowerCase()];
    const day = parseInt(monthNamed[2], 10);
    const year = expandTwoDigitYear(monthNamed[3]);
    if (month) return formatValidIsoDate(year, month, day);
  }

  return null;
}

/**
 * Scans the top header region of Document AI text (first ~500 chars, excluding bottom
 * dispatch/signature stamps) to recover an invoice date when the entity is missing or low-confidence.
 */
export function extractHeaderInvoiceDateFromText(
  documentText: string | null | undefined,
): string | null {
  const fullText = String(documentText || '');
  if (!fullText.trim()) return null;

  let headerBlock = fullText.slice(0, BIM_V1_THRESHOLDS.DATE_HEADER_SCAN_CHAR_LIMIT);
  const footerMatch = FOOTER_STAMP_MARKER_RE.exec(headerBlock);
  if (footerMatch && footerMatch.index > 0) {
    headerBlock = headerBlock.slice(0, footerMatch.index);
  } else if (footerMatch && footerMatch.index === 0) {
    return null;
  }

  // 1. Prefer explicitly labeled DATE fields in header block
  const labeledDateRe =
    /\b(?:invoice\s*date|inv\.?\s*date|doc(?:ument)?\.?\s*date|date)\s*[:#\-]?\s*(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]20\d{2}|20\d{2}[\/\-\.]\d{1,2}[\/\-\.]\d{1,2}|\d{1,2}[\s\-][A-Za-z]{3,9}\.?[\s\-,]+20\d{2}|[A-Za-z]{3,9}\.?\s+\d{1,2},?\s+20\d{2})\b/gi;
  let labeledMatch: RegExpExecArray | null = labeledDateRe.exec(headerBlock);
  while (labeledMatch !== null) {
    const parsed = parseInvoiceDateToISO(labeledMatch[1]);
    if (parsed) return parsed;
    labeledMatch = labeledDateRe.exec(headerBlock);
  }

  // 2. Fallback: first valid DD/MM/YYYY (or DD-MM-YYYY / DD.MM.YYYY) in header block
  const numericRe = /\b(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](20\d{2})\b/g;
  let numMatch: RegExpExecArray | null = numericRe.exec(headerBlock);
  while (numMatch !== null) {
    const parsed = parseInvoiceDateToISO(numMatch[0]);
    if (parsed) return parsed;
    numMatch = numericRe.exec(headerBlock);
  }

  // 3. Fallback: year-first numeric date in header block (e.g. 2026-09-25 or 2026.9.25)
  const ymdRe = /\b(20\d{2})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})\b/g;
  let ymdMatch: RegExpExecArray | null = ymdRe.exec(headerBlock);
  while (ymdMatch !== null) {
    const parsed = parseInvoiceDateToISO(ymdMatch[0]);
    if (parsed) return parsed;
    ymdMatch = ymdRe.exec(headerBlock);
  }

  // 4. Fallback: named-month date in header block
  const namedRe =
    /\b(?:\d{1,2}[\s\-][A-Za-z]{3,9}\.?[\s\-,]+20\d{2}|[A-Za-z]{3,9}\.?\s+\d{1,2},?\s+20\d{2})\b/g;
  let namedMatch: RegExpExecArray | null = namedRe.exec(headerBlock);
  while (namedMatch !== null) {
    const parsed = parseInvoiceDateToISO(namedMatch[0]);
    if (parsed) return parsed;
    namedMatch = namedRe.exec(headerBlock);
  }

  return null;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function resolveDocumentAiProcessorUrl(options?: {
  processorName?: string;
  processorVersion?: string;
  location?: string;
}): string {
  const rawName = String(
    options?.processorName || DOCUMENT_AI_DEFAULT_PROCESSOR_NAME,
  )
    .trim()
    .replace(/^\/+|\/+$/g, '');
  const version = String(options?.processorVersion || '').trim();
  const locMatch = /\/locations\/([^/]+)\//.exec(rawName);
  const location = String(
    options?.location || (locMatch ? locMatch[1] : DOCUMENT_AI_DEFAULT_LOCATION),
  ).trim();

  const hasExplicitVersion = /\/processorVersions\/[^/]+$/.test(rawName);
  const resourcePath =
    version && !hasExplicitVersion
      ? `${rawName}/processorVersions/${encodeURIComponent(version)}`
      : rawName;

  return `https://${location}-documentai.googleapis.com/v1/${resourcePath}:process`;
}

export function isPromotionalText(raw: unknown): boolean {
  if (raw === null || raw === undefined) return false;
  return PROMO_TEXT_RE.test(String(raw).trim());
}

/**
 * Returns true for unpurchased pre-printed catalog/order-form rows that have
 * explicit non-positive quantity (`<= 0`) and zero/missing line total—even if a
 * catalog list/unit price is printed—while preserving returns (`< 0`), genuine
 * promotional/free/sample rows, and zero-cost rows with `quantity > 0`.
 */
export function isUnpurchasedZeroCatalogRow(params: {
  rawQuantity: unknown;
  rawTotal: unknown;
  rawUnitText?: unknown;
  rawTotalText?: unknown;
  description?: string;
  isPromotional?: boolean;
  isSample?: boolean;
  isReturn?: boolean;
}): boolean {
  if (params.isReturn || params.isPromotional || params.isSample) {
    return false;
  }
  const desc = String(params.description || '').trim();
  if (
    isPromotionalText(params.rawTotalText) ||
    isPromotionalText(params.rawUnitText) ||
    isPromotionalText(params.rawTotal) ||
    FREE_GOODS_DESC_RE.test(desc) ||
    RETURN_PREFIX_DESC_RE.test(desc)
  ) {
    return false;
  }

  const parsedQty = parseFuzzyNumber(params.rawQuantity);
  const parsedTotal = parseFuzzyNumber(params.rawTotal);

  if (
    (parsedQty !== null && parsedQty < 0) ||
    (parsedTotal !== null && parsedTotal < 0)
  ) {
    return false;
  }

  return (
    parsedQty !== null &&
    parsedQty <= 0 &&
    (parsedTotal === null || parsedTotal <= 0)
  );
}

/**
 * Safely parses fuzzy-matched or string-formatted numeric outputs from bim-v1
 * (e.g. "242,970.00", "$ 20400", "26.000", "NO CHARGE") without ever returning NaN.
 */
export function parseFuzzyNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  const s = String(raw).trim();
  if (!s) return null;
  if (isPromotionalText(s)) return null;

  let negative = false;
  let cleaned = s;
  if (/^\(.*\)$/.test(cleaned)) {
    negative = true;
    cleaned = cleaned.slice(1, -1).trim();
  }

  // Remove currency prefixes/symbols, commas, and internal whitespace
  cleaned = cleaned
    .replace(/\b(?:JMD|USD|CAD|GBP|EUR|CNY|JM|US)\b/gi, '')
    .replace(/(?:J|US|CA|AU)?\$|[£€¥,\s]/gi, '')
    .replace(/^\+/, '');

  if (cleaned.startsWith('-')) {
    negative = !negative;
    cleaned = cleaned.slice(1);
  }
  // Support trailing minus signs (e.g. "2,064.00-", "100.00-") while ignoring currency "/-"
  if (cleaned.endsWith('-') && !cleaned.endsWith('/-')) {
    negative = !negative;
    cleaned = cleaned.slice(0, -1);
  }

  // Strip a single trailing tax-code suffix ('T' = taxable, 'E' = exempt, 'Z' = zero-rated)
  // immediately following a valid numeric/decimal value (e.g. "4675.20T", "30052.80E").
  cleaned = cleaned.replace(/^(\d+(?:\.\d+)?-?)[TEZ]$/i, '$1');
  if (cleaned.endsWith('-') && !cleaned.endsWith('/-')) {
    negative = !negative;
    cleaned = cleaned.slice(0, -1);
  }

  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) {
    // Attempt extracting a single clean number token if surrounded by punctuation (e.g. "$ 20400/-")
    const tokenMatch = /(\d+(?:\.\d+)?)/.exec(cleaned);
    if (!tokenMatch) return null;
    cleaned = tokenMatch[1];
  }

  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return null;
  return negative ? -parsed : parsed;
}

export function parseSafeNumber(raw: unknown, fallback = 0): number {
  const n = parseFuzzyNumber(raw);
  return n !== null && Number.isFinite(n) ? n : fallback;
}

export function extractPackMultipliersFromDescription(description: string): number[] {
  const text = String(description || '');
  if (!text) return [];
  const multipliers = new Set<number>();
  const singleRe = /\b(\d+)\s*[xX×*]/g;
  let match: RegExpExecArray | null = singleRe.exec(text);
  while (match !== null) {
    const val = parseInt(match[1], 10);
    if (
      Number.isInteger(val) &&
      val >= BIM_V1_THRESHOLDS.CASE_PACK_MIN_MULTIPLIER &&
      val <= BIM_V1_THRESHOLDS.CASE_PACK_MAX_MULTIPLIER
    ) {
      multipliers.add(val);
    }
    match = singleRe.exec(text);
  }

  // Also detect compound counts like "12x4x113g" -> 12 * 4 = 48
  const compoundRe = /\b(\d+)\s*[xX×*]\s*(\d+)\s*[xX×*]/g;
  let compMatch: RegExpExecArray | null = compoundRe.exec(text);
  while (compMatch !== null) {
    const prod = parseInt(compMatch[1], 10) * parseInt(compMatch[2], 10);
    if (
      Number.isInteger(prod) &&
      prod >= BIM_V1_THRESHOLDS.CASE_PACK_MIN_MULTIPLIER &&
      prod <= BIM_V1_THRESHOLDS.CASE_PACK_MAX_MULTIPLIER
    ) {
      multipliers.add(prod);
    }
    compMatch = compoundRe.exec(text);
  }

  // Also detect standalone pack-count suffixes like "96's", "24's", "24pk", "12 pack"
  const suffixRe = /\b(\d+)\s*(?:['’]s\b|pks?\b|packs?\b|pcs?\b|ct\b)/gi;
  let suffixMatch: RegExpExecArray | null = suffixRe.exec(text);
  while (suffixMatch !== null) {
    const val = parseInt(suffixMatch[1], 10);
    if (
      Number.isInteger(val) &&
      val >= BIM_V1_THRESHOLDS.CASE_PACK_MIN_MULTIPLIER &&
      val <= BIM_V1_THRESHOLDS.CASE_PACK_MAX_MULTIPLIER
    ) {
      multipliers.add(val);
    }
    suffixMatch = suffixRe.exec(text);
  }

  return Array.from(multipliers);
}

/**
 * Extracts explicit bulk weight/volume/container multipliers (including decimals)
 * from product descriptions or UOM labels (e.g. `20KG KEG`, `22.68KG`, `50LB`,
 * `18.9L`, `30L`, `5GAL`, `2X10KG` -> `20`, `uom: "25KG"`).
 * Kept separate from `extractPackMultipliersFromDescription` so case-pack unit
 * expansion (`resolveCasePackUnitSync`) never rewrites keg/bag quantities.
 */
export function extractWeightOrVolumeMultipliers(
  description: string,
  uom?: string | null,
): number[] {
  const combined = [String(description || ''), String(uom || '')]
    .filter(Boolean)
    .join(' ');
  if (!combined) return [];
  const multipliers = new Set<number>();
  const addVal = (val: number) => {
    if (Number.isFinite(val) && val >= 1.5 && val <= 1000) {
      multipliers.add(Number(val.toFixed(4)));
    }
  };

  // Compound pack × weight/volume (e.g. "2X10KG" -> 20, "4x5LB" -> 20, "6x2.5L" -> 15)
  const compoundWeightRe =
    /\b(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)\s*(?:kgs?|kilos?|kilograms?|lbs?|pounds?|ltrs?|liters?|litres?|lt|l|gals?|gallons?)\b/gi;
  let compMatch: RegExpExecArray | null = compoundWeightRe.exec(combined);
  while (compMatch !== null) {
    const a = parseFloat(compMatch[1]);
    const b = parseFloat(compMatch[2]);
    if (Number.isFinite(a) && Number.isFinite(b)) {
      addVal(a * b);
      addVal(b);
    }
    compMatch = compoundWeightRe.exec(combined);
  }

  // Standalone bulk weight/volume size (e.g. "20KG", "22.68 KG", "50LB", "18.9L", "15.5 GAL")
  const weightRe =
    /\b(\d+(?:\.\d+)?)\s*(?:kgs?|kilos?|kilograms?|lbs?|pounds?|ltrs?|liters?|litres?|lt|l|gals?|gallons?)\b/gi;
  let wMatch: RegExpExecArray | null = weightRe.exec(combined);
  while (wMatch !== null) {
    addVal(parseFloat(wMatch[1]));
    wMatch = weightRe.exec(combined);
  }

  // Numeric pack count embedded directly in UOM (e.g. uom: "24PK", "12CS", "20KG")
  const cleanUom = String(uom || '').trim();
  if (cleanUom) {
    const uomCountRe =
      /\b(\d+(?:\.\d+)?)\s*(?:pk|pks|pack|packs|cs|case|cases|ct|ctn|bx|box|pcs|keg|kegs|bag|bags|drum|drums)\b/gi;
    let uMatch: RegExpExecArray | null = uomCountRe.exec(cleanUom);
    while (uMatch !== null) {
      addVal(parseFloat(uMatch[1]));
      uMatch = uomCountRe.exec(cleanUom);
    }
  }

  return Array.from(multipliers);
}

export interface CasePackUnitSyncResult {
  applicable: boolean;
  mode: 'none' | 'expand_case_qty' | 'split_case_price';
  multiplier: number | null;
  caseQty: number | null;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

/**
 * Synchronizes case-pack line items to per-unit quantities and unit prices without
 * double-counting cases (`cases * packMultiplier`, never `cases * packMultiplier + cases`):
 * - `expand_case_qty`: Item already has per-unit `unitPrice` and case-count `quantity`
 *   where `quantity * multiplier * unitPrice ≈ totalPrice` (e.g., `2 cases × 24 × 97.40 = 4675.20`).
 *   Expands `quantity` to `48` while keeping `unitPrice = 97.40` and `totalPrice = 4675.20`.
 * - `split_case_price`: Item has per-case `unitPrice` (`quantity * unitPrice ≈ totalPrice`,
 *   e.g., `2 × 2337.60 = 4675.20` on `"24 x 105g"`). Computes synchronized per-unit conversion
 *   (`48 × 97.40 = 4675.20`) for explicit one-tap conversion in Edit modals.
 */
export function resolveCasePackUnitSync(params: {
  description?: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  isCasePackPricing?: boolean;
  casePackMultiplier?: number | null;
  allowCasePriceSplit?: boolean;
}): CasePackUnitSyncResult {
  const {
    description = '',
    quantity,
    unitPrice,
    totalPrice,
    isCasePackPricing = false,
    casePackMultiplier = null,
    allowCasePriceSplit = false,
  } = params;

  const qty = Number(quantity) || 0;
  const unit = Number(unitPrice) || 0;
  const total = Number(totalPrice) || 0;
  const noop: CasePackUnitSyncResult = {
    applicable: false,
    mode: 'none',
    multiplier: null,
    caseQty: null,
    quantity: qty,
    unitPrice: unit,
    totalPrice: total,
  };

  if (qty <= 0 || unit <= 0 || total <= 0) return noop;

  const descMults = extractPackMultipliersFromDescription(description).sort(
    (a, b) => b - a,
  );
  const candidateMults: number[] = [];
  if (
    typeof casePackMultiplier === 'number' &&
    Number.isInteger(casePackMultiplier) &&
    casePackMultiplier >= BIM_V1_THRESHOLDS.CASE_PACK_MIN_MULTIPLIER &&
    casePackMultiplier <= BIM_V1_THRESHOLDS.CASE_PACK_MAX_MULTIPLIER
  ) {
    candidateMults.push(casePackMultiplier);
  }
  for (const m of descMults) {
    if (!candidateMults.includes(m)) candidateMults.push(m);
  }

  const lineTol = Math.max(0.05, total * 0.005);
  const directMatches = Math.abs(qty * unit - total) <= lineTol;

  // Case A: Per-unit price stored with case-count quantity (e.g. qty=2, unit=97.40, total=4675.20, mult=24 -> qty=48)
  if (!directMatches) {
    for (const mult of candidateMults) {
      const expandedQty = Number((qty * mult).toFixed(3));
      if (Math.abs(expandedQty * unit - total) <= lineTol) {
        return {
          applicable: true,
          mode: 'expand_case_qty',
          multiplier: mult,
          caseQty: qty,
          quantity: expandedQty,
          unitPrice: round2(unit),
          totalPrice: round2(total),
        };
      }
    }
    // Also support explicit isCasePackPricing when multiplier is inferred from ratio
    if (isCasePackPricing) {
      const impliedMult = total / (qty * unit);
      const roundedMult = Math.round(impliedMult);
      if (
        Number.isInteger(roundedMult) &&
        roundedMult >= BIM_V1_THRESHOLDS.CASE_PACK_MIN_MULTIPLIER &&
        roundedMult <= BIM_V1_THRESHOLDS.CASE_PACK_MAX_MULTIPLIER &&
        Math.abs(impliedMult - roundedMult) <= 0.02
      ) {
        const expandedQty = Number((qty * roundedMult).toFixed(3));
        if (Math.abs(expandedQty * unit - total) <= lineTol) {
          return {
            applicable: true,
            mode: 'expand_case_qty',
            multiplier: roundedMult,
            caseQty: qty,
            quantity: expandedQty,
            unitPrice: round2(unit),
            totalPrice: round2(total),
          };
        }
      }
    }
    return noop;
  }

  // Case B: Per-case price stored with case-count quantity (e.g. qty=2, unit=2337.60, total=4675.20, desc="24 x 105g")
  if (!allowCasePriceSplit || candidateMults.length === 0) {
    return noop;
  }

  const bestMult = candidateMults[0];
  // Avoid suggesting a split when the row already looks like per-unit pricing (e.g. qty=48, unit=97.40 on 24x)
  if (qty >= bestMult && unit < 200) {
    return noop;
  }
  const splitUnit = round2(unit / bestMult);
  const splitQty = Number((qty * bestMult).toFixed(3));
  const splitTol = Math.max(0.5, total * 0.005);
  if (splitUnit <= 0 || Math.abs(splitQty * splitUnit - total) > splitTol) {
    return noop;
  }

  return {
    applicable: true,
    mode: 'split_case_price',
    multiplier: bestMult,
    caseQty: qty,
    quantity: splitQty,
    unitPrice: splitUnit,
    totalPrice: round2(total),
  };
}

export function normalizeQuantityValue(params: {
  rawQuantity: unknown;
  rawQuantityText?: string | null;
  description?: string | null;
  unitPrice: number;
  totalAmount: number;
}): {
  quantity: number;
  inferredFromTotals: boolean;
  fixedDecimalDrop: boolean;
} {
  const {
    rawQuantity,
    rawQuantityText = null,
    description = '',
    unitPrice,
    totalAmount,
  } = params;

  const spacedSource =
    typeof rawQuantityText === 'string' && rawQuantityText.trim()
      ? rawQuantityText.trim()
      : typeof rawQuantity === 'string'
        ? rawQuantity.trim()
        : '';

  const parsedQty = parseFuzzyNumber(rawQuantity);

  // Handle spaced multi-column Quantity OCR (e.g. "2 0 0", "3 0 0 0", "20 0 0")
  // before collapsed parsing turns "2 0 0" -> 200 or "3 0 0 0" -> 3000.
  if (/^\d+(?:\s+\d+)+$/.test(spacedSource)) {
    const tokens = spacedSource
      .split(/\s+/)
      .map((tok) => parseInt(tok, 10))
      .filter((n) => Number.isFinite(n));
    const collapsed = parseFuzzyNumber(spacedSource);
    const directTol = Math.max(
      BIM_V1_THRESHOLDS.MATH_TOLERANCE,
      totalAmount * 0.005,
    );
    const collapsedMatches =
      collapsed !== null &&
      collapsed > 0 &&
      unitPrice > 0 &&
      totalAmount > 0 &&
      Math.abs(collapsed * unitPrice - totalAmount) <= directTol;

    if (!collapsedMatches && tokens.length >= 2) {
      const candidates: number[] = [];
      if (tokens[0] > 0) {
        candidates.push(tokens[0]);
      }
      const firstNonZero = tokens.find((n) => n > 0);
      if (firstNonZero !== undefined && !candidates.includes(firstNonZero)) {
        candidates.push(firstNonZero);
      }

      if (unitPrice > 0 && totalAmount > 0) {
        for (const cand of candidates) {
          if (Math.abs(cand * unitPrice - totalAmount) <= directTol) {
            return {
              quantity: cand,
              inferredFromTotals: false,
              fixedDecimalDrop: false,
            };
          }
          if (
            reconcileCasePackLineMath({
              quantity: cand,
              unitPrice,
              totalAmount,
              description: String(description || ''),
              isPromotional: false,
            }).mode === 'case_pack'
          ) {
            return {
              quantity: cand,
              inferredFromTotals: false,
              fixedDecimalDrop: false,
            };
          }
          if (
            isTaxInclusiveLineMathValid({
              quantity: cand,
              unitPrice,
              totalAmount,
            }).valid
          ) {
            return {
              quantity: cand,
              inferredFromTotals: false,
              fixedDecimalDrop: false,
            };
          }
        }
      }

      // Trailing-zero spaced columns (e.g. "2 0 0" or "3 0 0 0" = Cases/Packs/Singles)
      // when collapsed value does not reconcile to totalAmount.
      if (tokens[0] > 0 && tokens.slice(1).every((n) => n === 0)) {
        return {
          quantity: tokens[0],
          inferredFromTotals: false,
          fixedDecimalDrop: false,
        };
      }
    }
  }

  if (parsedQty === null || parsedQty <= 0) {
    if (unitPrice > 0 && totalAmount > 0) {
      const ratio = totalAmount / unitPrice;
      const rounded = Math.round(ratio);
      if (
        rounded >= 1 &&
        Math.abs(ratio - rounded) <= 0.01 &&
        Math.abs(rounded * unitPrice - totalAmount) <=
          BIM_V1_THRESHOLDS.MATH_TOLERANCE
      ) {
        return {
          quantity: rounded,
          inferredFromTotals: true,
          fixedDecimalDrop: false,
        };
      }
    }
    return {
      quantity: 1,
      inferredFromTotals: false,
      fixedDecimalDrop: false,
    };
  }

  // Clean floating point artifacts from dot-matrix ".000" strings (e.g. "26.000" -> 26)
  const cleanQty = Number(parsedQty.toFixed(3));

  // Fix accidental OCR decimal drop where dot-matrix "26.000" became "26000"
  if (
    unitPrice > 0 &&
    totalAmount > 0 &&
    Math.abs(cleanQty * unitPrice - totalAmount) >
      BIM_V1_THRESHOLDS.MATH_TOLERANCE
  ) {
    const scaled = cleanQty / 1000;
    if (
      scaled > 0 &&
      (Math.abs(scaled * unitPrice - totalAmount) <=
        BIM_V1_THRESHOLDS.DECIMAL_DROP_TOLERANCE ||
        reconcileCasePackLineMath({
          quantity: scaled,
          unitPrice,
          totalAmount,
          description: String(description || ''),
          isPromotional: false,
          requireDescriptionMatch: true,
        }).mode === 'case_pack')
    ) {
      return {
        quantity: Number(scaled.toFixed(3)),
        inferredFromTotals: false,
        fixedDecimalDrop: true,
      };
    }
  }

  return {
    quantity: cleanQty,
    inferredFromTotals: false,
    fixedDecimalDrop: false,
  };
}

const COMMON_PACK_SIZE_MULTIPLES = new Set<number>([
  6, 8, 10, 12, 15, 16, 18, 20, 24, 30, 36, 48,
]);

export function reconcileDualQuantityColumn<
  T extends {
    quantity?: number | string | null;
    qty?: number | string | null;
    caseQty?: number | null;
    unitPrice?: number | string | null;
    totalPrice?: number | string | null;
    price?: number | string | null;
    uom?: string | null;
    gctAmount?: number | null;
    isPromotional?: boolean;
    isSample?: boolean;
    isCasePackPricing?: boolean;
    nameEn?: string | null;
    name?: string | null;
    description?: string | null;
  },
>(rawItem: T): T & { quantity: number; uom?: string; caseQty?: number } {
  if (!rawItem || typeof rawItem !== 'object') {
    return rawItem as T & { quantity: number; uom?: string; caseQty?: number };
  }
  const existingQty = parseSafeNumber(rawItem.quantity ?? rawItem.qty, 0);
  if (rawItem.isPromotional || rawItem.isSample || rawItem.isCasePackPricing) {
    return { ...rawItem, quantity: existingQty } as T & {
      quantity: number;
      uom?: string;
      caseQty?: number;
    };
  }

  const quantity = existingQty;
  const unitPrice = parseSafeNumber(rawItem.unitPrice, 0);
  const totalPrice = parseSafeNumber(rawItem.totalPrice ?? rawItem.price, 0);

  // Guard against promotional/free ($0.00) or missing-price lines
  if (unitPrice <= 0 || totalPrice <= 0) {
    return rawItem as T & { quantity: number; uom?: string; caseQty?: number };
  }

  // Already reconciles within rounding tolerance (max($1.00, 0.5% of lineTotal)) -> leave untouched
  const lineTol = Math.max(1.0, totalPrice * 0.005);
  if (quantity > 0 && Math.abs(quantity * unitPrice - totalPrice) <= lineTol) {
    return rawItem as T & { quantity: number; uom?: string; caseQty?: number };
  }

  // Never clobber an explicit quantity when totalPrice is actually the tax column
  // (e.g. 15% GCT on qty=10 gives tax / unitPrice = 1.5) or already tax-inclusive.
  const gctAmount =
    rawItem.gctAmount !== undefined && rawItem.gctAmount !== null
      ? parseSafeNumber(rawItem.gctAmount, 0)
      : 0;
  if (
    quantity > 0 &&
    ((gctAmount > 0 && Math.abs(totalPrice - gctAmount) <= 0.05) ||
      Math.abs(totalPrice - round2(quantity * unitPrice * 0.15)) <=
        Math.max(0.5, round2(quantity * unitPrice * 0.01)) ||
      isTaxInclusiveLineMathValid({
        quantity,
        unitPrice,
        totalAmount: totalPrice,
        gctAmount: gctAmount > 0 ? gctAmount : null,
      }).valid)
  ) {
    return rawItem as T & { quantity: number; uom?: string; caseQty?: number };
  }

  // Preserve valid Excelsior-style case-vs-pack lines when description explicitly matches multiplier
  const desc = String(
    rawItem.nameEn || rawItem.name || rawItem.description || '',
  );
  if (
    quantity > 0 &&
    reconcileCasePackLineMath({
      quantity,
      unitPrice,
      totalAmount: totalPrice,
      description: desc,
      isPromotional: false,
      requireDescriptionMatch: true,
    }).mode === 'case_pack'
  ) {
    return rawItem as T & { quantity: number; uom?: string; caseQty?: number };
  }

  const impliedQty = totalPrice / unitPrice;
  const roundedImplied = Math.round(impliedQty * 2) / 2;
  if (
    !Number.isFinite(impliedQty) ||
    roundedImplied <= 0 ||
    roundedImplied === quantity ||
    Math.abs(impliedQty - roundedImplied) > 0.03
  ) {
    return rawItem as T & { quantity: number; uom?: string; caseQty?: number };
  }

  if (Math.abs(roundedImplied * unitPrice - totalPrice) > lineTol) {
    return rawItem as T & { quantity: number; uom?: string; caseQty?: number };
  }

  const isCommonPackSize =
    Number.isInteger(quantity) && COMMON_PACK_SIZE_MULTIPLES.has(quantity);

  // Avoid masking lineTotalAsUnitPrice (e.g. qty=4, unitPrice=12000, totalPrice=12000)
  // when quantity is not a common pack/case size multiple.
  if (Math.abs(unitPrice - totalPrice) <= 0.05 && !isCommonPackSize) {
    return rawItem as T & { quantity: number; uom?: string; caseQty?: number };
  }

  const existingUom = String(rawItem.uom || '').trim();
  const nextUom = existingUom || (isCommonPackSize ? `${quantity}pk` : undefined);

  return {
    ...rawItem,
    quantity: roundedImplied,
    ...(rawItem.qty !== undefined ? { qty: roundedImplied } : {}),
    ...(quantity > 0 && !isCommonPackSize ? { caseQty: quantity } : {}),
    ...(nextUom ? { uom: nextUom } : {}),
  } as T & { quantity: number; uom?: string; caseQty?: number };
}

/**
 * Recovers loose-unit `(quantity, unitPrice)` pairs from raw thermal distributor
 * rows (`Cases | Units | Bonus | Unit Price | Line Total`) when `Cases === 0`
 * caused Document AI to fall back to `quantity: 1` and `unitPrice === totalAmount`.
 *
 * Strictly math-verified: only triggers when `quantity === 1`,
 * `Math.abs(unitPrice - totalAmount) <= 0.05`, and a standalone integer quantity
 * (`2 <= units <= 999`, excluding SKU codes) paired with a following decimal unit
 * price reconciles within `Math.max(0.05, totalAmount * 0.005)`.
 */
export function recoverLooseUnitsFromRawLineText(params: {
  rawLineText: string;
  itemCode?: string;
  description?: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
}): { quantity: number; unitPrice: number; recovered: boolean } {
  const { rawLineText, itemCode, quantity, unitPrice, totalAmount } = params;
  if (
    quantity !== 1 ||
    !Number.isFinite(totalAmount) ||
    totalAmount <= 0 ||
    !Number.isFinite(unitPrice) ||
    unitPrice <= 0 ||
    Math.abs(unitPrice - totalAmount) > 0.05
  ) {
    return { quantity, unitPrice, recovered: false };
  }

  const normalizedLine = String(rawLineText || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalizedLine) {
    return { quantity, unitPrice, recovered: false };
  }

  const cleanCode = String(itemCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const tokens = normalizedLine.split(' ').filter(Boolean);
  if (tokens.length < 3) {
    return { quantity, unitPrice, recovered: false };
  }

  const priceCandidates: Array<{ idx: number; val: number }> = [];
  const qtyCandidates: Array<{ idx: number; val: number; precededByZero: boolean }> =
    [];

  let totalTokenIdx = -1;
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    const tokClean = tok.toUpperCase().replace(/[^A-Z0-9]/g, '');
    // Never treat the SKU / itemCode or leading 4+ digit code as a quantity or price
    if (cleanCode && tokClean === cleanCode) continue;
    if (i === 0 && /^\d{4,}$/.test(tokClean)) continue;

    // Standalone decimal monetary token (e.g. 139.14, 1,669.68, $139.14, 4675.20T)
    if (/^\$?\d{1,3}(?:,\d{3})*\.\d{2,4}[TEZ]?$|^\$?\d+\.\d{2,4}[TEZ]?$/i.test(tok)) {
      const val = parseFuzzyNumber(tok);
      if (val !== null && val > 0) {
        if (Math.abs(val - totalAmount) <= 0.05) {
          if (totalTokenIdx < 0) totalTokenIdx = i;
        } else if (val < totalAmount - 0.05) {
          priceCandidates.push({ idx: i, val });
        }
      }
      continue;
    }

    // Standalone integer quantity token (2..999, e.g. "12" or "12.000", never 4+ digit SKU)
    if (/^\d{1,3}(?:\.0{1,3})?$/.test(tok)) {
      const val = Math.round(Number(tok));
      if (Number.isInteger(val) && val >= 2 && val <= 999) {
        const prevTok = i > 0 ? tokens[i - 1] : '';
        const precededByZero = /^0(?:\.0{1,3})?$/.test(prevTok);
        qtyCandidates.push({ idx: i, val, precededByZero });
      }
    }
  }

  if (priceCandidates.length === 0 || qtyCandidates.length === 0) {
    return { quantity, unitPrice, recovered: false };
  }

  const tol = Math.max(0.05, totalAmount * 0.005);
  let best: {
    qty: number;
    unit: number;
    diff: number;
    precededByZero: boolean;
    distance: number;
  } | null = null;

  for (const p of priceCandidates) {
    if (totalTokenIdx >= 0 && p.idx > totalTokenIdx) continue;
    for (const q of qtyCandidates) {
      if (q.idx >= p.idx) continue;
      const diff = Math.abs(q.val * p.val - totalAmount);
      if (diff > tol) continue;
      const distance = p.idx - q.idx;
      if (
        !best ||
        (q.precededByZero && !best.precededByZero) ||
        (q.precededByZero === best.precededByZero &&
          (diff < best.diff - 0.005 ||
            (Math.abs(diff - best.diff) <= 0.005 && distance < best.distance)))
      ) {
        best = {
          qty: q.val,
          unit: round2(p.val),
          diff,
          precededByZero: q.precededByZero,
          distance,
        };
      }
    }
  }

  if (!best) {
    return { quantity, unitPrice, recovered: false };
  }
  return { quantity: best.qty, unitPrice: best.unit, recovered: true };
}

/**
 * Recovers clipped/halved line totals (e.g. a creased thermal line where OCR clipped
 * `120 × 52.18 = 6,261.60` down to `60 × 52.18 = 3,130.80` while `6261.60` appears on
 * the raw OCR line) strictly gated on closing an invoice-level SALES shortfall without
 * overshooting past tolerance. Never modifies rows on invoices that already reconcile.
 */
export function recoverClippedLineTotalsFromShortfall(params: {
  items: NormalizedExtractedLineItem[];
  rawLineTexts: string[];
  salesTotal?: number;
  subtotal?: number;
  returnsTotal?: number;
  totalGct?: number;
  invoiceTotal: number;
}): { items: NormalizedExtractedLineItem[]; recoveredCount: number } {
  const {
    items,
    rawLineTexts,
    salesTotal = 0,
    subtotal = 0,
    returnsTotal = 0,
    totalGct = 0,
    invoiceTotal,
  } = params;

  if (!Array.isArray(items) || items.length === 0 || invoiceTotal <= 0) {
    return { items, recoveredCount: 0 };
  }

  const minShortfallTol = Math.max(1.0, invoiceTotal * 0.005);
  const maxOvershootTol = Math.max(1.0, invoiceTotal * 0.01);

  const initialSum = round2(
    items.reduce((sum, it) => sum + (Number(it.totalPrice) || 0), 0),
  );
  const netInitial = round2(Math.max(0, initialSum - returnsTotal));

  // Never touch invoices that already reconcile cleanly (tax-exclusive or tax-inclusive)
  const alreadyReconciled =
    (salesTotal > 0 && Math.abs(initialSum - salesTotal) <= minShortfallTol) ||
    Math.abs(netInitial + totalGct - invoiceTotal) <= minShortfallTol ||
    Math.abs(netInitial - invoiceTotal) <= minShortfallTol ||
    (returnsTotal === 0 && Math.abs(initialSum - invoiceTotal) <= minShortfallTol) ||
    (subtotal > 0 &&
      Math.abs(subtotal + totalGct - invoiceTotal) <= minShortfallTol &&
      (Math.abs(netInitial - subtotal) <= minShortfallTol ||
        Math.abs(initialSum - subtotal) <= minShortfallTol));

  if (alreadyReconciled) {
    return { items, recoveredCount: 0 };
  }

  const targetSalesSum =
    salesTotal > 0
      ? round2(salesTotal)
      : round2(Math.max(0, invoiceTotal - totalGct + returnsTotal));

  let remainingShortfall = round2(targetSalesSum - initialSum);
  if (remainingShortfall <= minShortfallTol) {
    return { items, recoveredCount: 0 };
  }

  interface ClippedCandidate {
    rowIdx: number;
    candidateQty: number;
    candidateTotal: number;
    delta: number;
  }

  const rowCandidates = new Map<number, ClippedCandidate[]>();
  for (let i = 0; i < items.length; i += 1) {
    const it = items[i];
    if (!it || it.isPromotional || it.isSample || it.isCasePackPricing) continue;
    const qty = Number(it.quantity) || 0;
    const unitPrice = Number(it.unitPrice) || 0;
    const totalPrice = Number(it.totalPrice) || 0;
    if (qty <= 0 || unitPrice <= 0 || totalPrice <= 0) continue;

    // Inspect rows whose extracted math looks internally consistent (pre-tax or tax-inclusive)
    // or where tax/GCT context indicates a creased/mis-mapped line total.
    const rowTol = Math.max(0.05, totalPrice * 0.005);
    const hasGctContext = typeof it.gctAmount === 'number' && it.gctAmount > 0;
    const isPreTaxOk = Math.abs(qty * unitPrice - totalPrice) <= rowTol;
    const isTaxIncOk = isTaxInclusiveLineMathValid({
      quantity: qty,
      unitPrice,
      totalAmount: totalPrice,
      gctAmount: it.gctAmount,
    }).valid;
    if (!isPreTaxOk && !isTaxIncOk && !hasGctContext) continue;

    const rawText = String(rawLineTexts[i] || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!rawText) continue;

    const cleanCode = String(it.itemCode || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    const tokens = rawText.split(' ').filter(Boolean);
    const candidates: ClippedCandidate[] = [];

    for (let t = 0; t < tokens.length; t += 1) {
      const tok = tokens[t];
      const tokClean = tok.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (cleanCode && tokClean === cleanCode) continue;
      if (t === 0 && /^\d{4,}$/.test(tokClean)) continue;

      if (!/^\$?\d{1,3}(?:,\d{3})*\.\d{2}[TEZ]?$|^\$?\d+\.\d{2}[TEZ]?$/i.test(tok)) {
        continue;
      }
      const candTotal = parseFuzzyNumber(tok);
      if (candTotal === null || candTotal <= totalPrice + 0.05) continue;

      const impliedQty = candTotal / unitPrice;
      const candQtyPreTax = Math.round(impliedQty);
      const candTol = Math.max(0.05, candTotal * 0.005);
      let matchedCandQty: number | null = null;
      if (
        Number.isFinite(impliedQty) &&
        candQtyPreTax >= 2 &&
        candQtyPreTax !== qty &&
        Math.abs(impliedQty - candQtyPreTax) <= 0.05 &&
        Math.abs(candQtyPreTax * unitPrice - candTotal) <= candTol
      ) {
        matchedCandQty = candQtyPreTax;
      } else if (
        isTaxInclusiveLineMathValid({
          quantity: qty,
          unitPrice,
          totalAmount: candTotal,
          gctAmount: it.gctAmount,
        }).valid
      ) {
        matchedCandQty = qty;
      } else {
        const impliedTaxQty = candTotal / (unitPrice * 1.15);
        const candQtyTax = Math.round(impliedTaxQty);
        if (
          Number.isFinite(impliedTaxQty) &&
          candQtyTax >= 2 &&
          candQtyTax !== qty &&
          Math.abs(impliedTaxQty - candQtyTax) <= 0.05 &&
          isTaxInclusiveLineMathValid({
            quantity: candQtyTax,
            unitPrice,
            totalAmount: candTotal,
            gctAmount: it.gctAmount,
          }).valid
        ) {
          matchedCandQty = candQtyTax;
        }
      }
      if (matchedCandQty === null) continue;

      const roundedCandTotal = round2(candTotal);
      const delta = round2(roundedCandTotal - totalPrice);
      if (delta > 0) {
        candidates.push({
          rowIdx: i,
          candidateQty: matchedCandQty,
          candidateTotal: roundedCandTotal,
          delta,
        });
      }
    }

    if (candidates.length > 0) {
      rowCandidates.set(i, candidates);
    }
  }

  if (rowCandidates.size === 0) {
    return { items, recoveredCount: 0 };
  }

  const nextItems = items.map((it) => ({ ...it }));
  const usedRows = new Set<number>();
  let recoveredCount = 0;

  while (remainingShortfall > minShortfallTol) {
    let bestPick: ClippedCandidate | null = null;
    let bestResidual = Math.abs(remainingShortfall);

    rowCandidates.forEach((cands, rowIdx) => {
      if (usedRows.has(rowIdx)) return;
      for (const c of cands) {
        // Must not overshoot past tolerance and must strictly reduce absolute discrepancy
        if (c.delta > remainingShortfall + maxOvershootTol) continue;
        const nextResidual = Math.abs(round2(remainingShortfall - c.delta));
        if (nextResidual < bestResidual - 0.005) {
          bestResidual = nextResidual;
          bestPick = c;
        }
      }
    });

    if (!bestPick) break;
    const pick = bestPick as ClippedCandidate;
    usedRows.add(pick.rowIdx);
    nextItems[pick.rowIdx] = {
      ...nextItems[pick.rowIdx],
      quantity: pick.candidateQty,
      totalPrice: pick.candidateTotal,
      price: pick.candidateTotal,
    };
    remainingShortfall = round2(remainingShortfall - pick.delta);
    recoveredCount += 1;
  }

  return {
    items: recoveredCount > 0 ? nextItems : items,
    recoveredCount,
  };
}

/**
 * Checks whether a line item reconciles as a tax-inclusive row where explicit
 * pre-tax `unitPrice` × `quantity` plus per-line GCT (either explicit `gctAmount`
 * or standard 15% Jamaican GCT) equals the right-column `totalAmount`.
 * Examples:
 * - `198 × 125.22 = 24,793.56` + `3,719.03` (15% GCT) = `28,512.59`
 * - Holsum 5oz Bun: `132 × 125.22 = 16,529.04` + `2,479.36` (15% GCT) = `19,008.40`
 */
export function isTaxInclusiveLineMathValid(params: {
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  gctAmount?: number | null;
  taxRate?: number | null;
}): TaxInclusiveLineMathResult {
  const qty = Number(params.quantity) || 0;
  const unit = Number(params.unitPrice) || 0;
  const total = Number(params.totalAmount) || 0;
  const gct =
    params.gctAmount !== undefined && params.gctAmount !== null
      ? Number(params.gctAmount)
      : 0;
  const rawRate =
    params.taxRate !== undefined && params.taxRate !== null
      ? Number(params.taxRate)
      : 0;
  const normalizedRate =
    Number.isFinite(rawRate) && rawRate > 0
      ? rawRate > 1
        ? rawRate / 100
        : rawRate
      : 0;

  const preTaxSubtotal = qty > 0 && unit > 0 ? round2(qty * unit) : 0;
  if (qty <= 0 || unit <= 0 || total <= 0 || total <= preTaxSubtotal) {
    return { valid: false, preTaxSubtotal, inferredGctAmount: null };
  }

  const tol = Math.max(
    0.2,
    Number((qty * 0.006).toFixed(2)),
    round2(total * 0.002),
  );

  // 1. Explicit per-line GCT / surcharge column matches `preTaxSubtotal + gct ≈ total`
  if (Number.isFinite(gct) && gct > 0) {
    if (Math.abs(preTaxSubtotal + gct - total) <= tol) {
      return {
        valid: true,
        preTaxSubtotal,
        inferredGctAmount: round2(gct),
      };
    }
  }

  // 2. Standard 15% Jamaican GCT or explicit/inferred invoice tax rate (`preTaxSubtotal * (1 + rate) ≈ total`)
  const candidateRates = [0.15];
  if (normalizedRate >= 0.04 && normalizedRate <= 0.35) {
    candidateRates.push(normalizedRate);
  }
  for (const rate of candidateRates) {
    const expectedTax = round2(preTaxSubtotal * rate);
    const expectedTotal = round2(preTaxSubtotal + expectedTax);
    if (Math.abs(expectedTotal - total) <= tol) {
      return {
        valid: true,
        preTaxSubtotal,
        inferredGctAmount: round2(total - preTaxSubtotal),
      };
    }
  }

  return { valid: false, preTaxSubtotal, inferredGctAmount: null };
}

const VALID_LINE_TAX_MODES = new Set<LineItemTaxMode>([
  'tax_inclusive',
  'tax_exclusive',
  'tax_exempt',
]);
const VALID_INVOICE_TAX_MODES = new Set<InvoiceTaxMode>([
  'tax_inclusive',
  'tax_exclusive',
  'mixed',
  'tax_exempt',
]);

export function normalizeLineItemTaxMode(raw: unknown): LineItemTaxMode | undefined {
  const clean = String(raw || '').trim().toLowerCase() as LineItemTaxMode;
  return VALID_LINE_TAX_MODES.has(clean) ? clean : undefined;
}

export function normalizeInvoiceTaxMode(raw: unknown): InvoiceTaxMode | undefined {
  const clean = String(raw || '').trim().toLowerCase() as InvoiceTaxMode;
  return VALID_INVOICE_TAX_MODES.has(clean) ? clean : undefined;
}

/**
 * Resolves the canonical tax treatment for a single line item.
 */
export function resolveLineItemTaxMode(params: {
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  gctAmount?: number | null;
  invoiceTaxAmount?: number;
  existingTaxMode?: unknown;
}): LineItemTaxMode {
  const explicit = normalizeLineItemTaxMode(params.existingTaxMode);
  if (explicit) return explicit;

  const qty = Number(params.quantity) || 0;
  const unit = Number(params.unitPrice) || 0;
  const total = Number(params.totalPrice) || 0;
  const gct =
    params.gctAmount !== undefined && params.gctAmount !== null
      ? Number(params.gctAmount)
      : 0;
  const invTax = Number(params.invoiceTaxAmount) || 0;

  if (
    isTaxInclusiveLineMathValid({
      quantity: qty,
      unitPrice: unit,
      totalAmount: total,
      gctAmount: gct > 0 ? gct : null,
    }).valid
  ) {
    return 'tax_inclusive';
  }
  if (Number.isFinite(gct) && gct > 0) {
    return 'tax_exclusive';
  }
  if (invTax > 0) {
    return 'tax_exclusive';
  }
  return 'tax_exempt';
}

/**
 * Resolves the canonical document-level tax mode from line items and totals.
 */
export function resolveInvoiceTaxMode(params: {
  items?: Array<{
    quantity?: number | string | null;
    qty?: number | string | null;
    unitPrice?: number | string | null;
    totalPrice?: number | string | null;
    price?: number | string | null;
    gctAmount?: number | null;
    taxMode?: unknown;
    isPromotional?: boolean;
    isSample?: boolean;
    isReturn?: boolean;
  }>;
  subtotal?: number;
  taxAmount?: number;
  total?: number;
  returnsTotal?: number;
  existingInvoiceTaxMode?: unknown;
}): InvoiceTaxMode {
  const explicit = normalizeInvoiceTaxMode(params.existingInvoiceTaxMode);
  if (explicit) return explicit;

  const items = Array.isArray(params.items) ? params.items : [];
  const taxAmount = Math.max(0, Number(params.taxAmount) || 0);
  const total = Math.max(0, Number(params.total) || 0);
  const returnsTotal = Math.max(0, Number(params.returnsTotal) || 0);

  let inclusiveCount = 0;
  let nonInclusiveCount = 0;
  let itemsSum = 0;

  for (const it of items) {
    if (!it || it.isPromotional || it.isSample || it.isReturn) continue;
    const qty = Number(it.quantity ?? it.qty ?? 0) || 0;
    const unit = Number(it.unitPrice ?? 0) || 0;
    const lineTotal = Number(it.totalPrice ?? it.price ?? 0) || 0;
    if (lineTotal > 0) itemsSum = round2(itemsSum + lineTotal);
    const explicitMode = normalizeLineItemTaxMode(it.taxMode);
    const isInc =
      explicitMode === 'tax_inclusive' ||
      (!explicitMode &&
        isTaxInclusiveLineMathValid({
          quantity: qty,
          unitPrice: unit,
          totalAmount: lineTotal,
          gctAmount: it.gctAmount,
        }).valid);
    if (isInc) {
      inclusiveCount += 1;
    } else if (lineTotal > 0) {
      nonInclusiveCount += 1;
    }
  }

  if (inclusiveCount > 0 && nonInclusiveCount === 0) return 'tax_inclusive';
  if (inclusiveCount > 0 && nonInclusiveCount > 0) return 'mixed';

  if (taxAmount > 0) {
    const netSum = round2(Math.max(0, itemsSum - returnsTotal));
    const tol = Math.max(0.2, round2(total * 0.005));
    if (
      total > 0 &&
      netSum > 0 &&
      Math.abs(netSum - total) <= tol &&
      Math.abs(netSum + taxAmount - total) > tol
    ) {
      return 'tax_inclusive';
    }
    return 'tax_exclusive';
  }

  return 'tax_exempt';
}

/**
 * Resolves multi-column bakery/supplier rows where an explicit unit price, a middle
 * tax/GCT column, and a right-hand line total appear on the same line
 * (e.g., `198 ... 125.22  3,719.03  28,512.59`).
 *
 * Strictly non-destructive:
 * - If the existing `totalAmount` already reconciles (standard or 15% tax-inclusive,
 *   e.g. Holsum `132 × 125.22 = 16,529.04` + `2,479.36` -> `19,008.40`), returns
 *   `{ recovered: false }` and never strips or alters valid totals.
 * - Only triggers when `totalAmount` does NOT reconcile (e.g., Document AI picked
 *   the middle tax column `3,719.03` as `total_amount`) and a right-hand currency
 *   token on the raw line mathematically reconciles with `quantity × unitPrice`.
 */
export function recoverRightColumnTotalFromRawLineText(params: {
  rawLineText: string;
  itemCode?: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  gctAmount?: number | null;
}): RightColumnTotalRecoveryResult {
  const { rawLineText, itemCode, quantity, unitPrice, totalAmount, gctAmount = null } =
    params;
  const noop: RightColumnTotalRecoveryResult = {
    recovered: false,
    totalAmount,
    gctAmount,
  };

  if (
    !rawLineText ||
    !Number.isFinite(quantity) ||
    quantity <= 0 ||
    !Number.isFinite(unitPrice) ||
    unitPrice <= 0
  ) {
    return noop;
  }

  const preTaxSubtotal = round2(quantity * unitPrice);
  const baseTol = Math.max(
    0.2,
    Number((quantity * 0.006).toFixed(2)),
    round2(Math.max(preTaxSubtotal, totalAmount) * 0.002),
  );

  // Never alter a line total that already reconciles (pre-tax OR tax-inclusive)
  if (
    totalAmount > 0 &&
    (Math.abs(preTaxSubtotal - totalAmount) <= baseTol ||
      isTaxInclusiveLineMathValid({
        quantity,
        unitPrice,
        totalAmount,
        gctAmount,
      }).valid)
  ) {
    return noop;
  }

  const normalizedLine = String(rawLineText).replace(/\s+/g, ' ').trim();
  if (!normalizedLine) return noop;

  const cleanCode = String(itemCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const tokens = normalizedLine.split(' ').filter(Boolean);
  const decRe =
    /^\$?\d{1,3}(?:,\d{3})*\.\d{2}[TEZ]?$|^\$?\d+\.\d{2}[TEZ]?$/i;

  const moneyTokens: Array<{ idx: number; val: number }> = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    const tokClean = tok.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode && tokClean === cleanCode) continue;
    if (i === 0 && /^\d{4,}$/.test(tokClean)) continue;
    if (!decRe.test(tok)) continue;
    const val = parseFuzzyNumber(tok);
    if (val !== null && val > 0) {
      moneyTokens.push({ idx: i, val: round2(val) });
    }
  }

  if (moneyTokens.length >= 2) {
    // Scan from rightmost token to leftmost so right-hand line totals take precedence
    for (let r = moneyTokens.length - 1; r >= 0; r -= 1) {
      const rightTok = moneyTokens[r];
      if (Math.abs(rightTok.val - unitPrice) <= 0.01) continue;

      // 1. Tax-inclusive right column with explicit middle tax token to its left
      if (rightTok.val > preTaxSubtotal) {
        const tolR = Math.max(
          0.2,
          Number((quantity * 0.006).toFixed(2)),
          round2(rightTok.val * 0.002),
        );
        for (let m = r - 1; m >= 0; m -= 1) {
          const midTok = moneyTokens[m];
          if (Math.abs(midTok.val - unitPrice) <= 0.01) continue;
          if (
            midTok.val > 0 &&
            midTok.val < rightTok.val &&
            Math.abs(preTaxSubtotal + midTok.val - rightTok.val) <= tolR
          ) {
            return {
              recovered: true,
              totalAmount: rightTok.val,
              gctAmount: midTok.val,
            };
          }
        }
        const taxCheck = isTaxInclusiveLineMathValid({
          quantity,
          unitPrice,
          totalAmount: rightTok.val,
          gctAmount,
        });
        if (taxCheck.valid) {
          return {
            recovered: true,
            totalAmount: rightTok.val,
            gctAmount: taxCheck.inferredGctAmount ?? gctAmount,
          };
        }
      }

      // 2. Exact pre-tax right-column total (when Document AI mapped middle tax into total_amount)
      if (Math.abs(preTaxSubtotal - rightTok.val) <= baseTol) {
        let preservedGct = gctAmount;
        if (
          (preservedGct === null || preservedGct <= 0) &&
          totalAmount > 0 &&
          totalAmount < rightTok.val &&
          Math.abs(totalAmount - round2(rightTok.val * 0.15)) <=
            Math.max(0.5, rightTok.val * 0.01)
        ) {
          preservedGct = round2(totalAmount);
        }
        return {
          recovered: true,
          totalAmount: rightTok.val,
          gctAmount: preservedGct,
        };
      }
    }
  }

  // 3. Creased/missing right-column total fallback when explicit gctAmount is known
  if (gctAmount !== null && Number.isFinite(gctAmount) && gctAmount > 0) {
    const expectedWithGct = round2(preTaxSubtotal + gctAmount);
    if (
      expectedWithGct > preTaxSubtotal &&
      (totalAmount <= 0 || Math.abs(totalAmount - expectedWithGct) > baseTol)
    ) {
      return {
        recovered: true,
        totalAmount: expectedWithGct,
        gctAmount: round2(gctAmount),
      };
    }
  }

  return noop;
}

export function reconcileCasePackLineMath(params: {
  quantity: number;
  caseQty?: number;
  unitPrice: number;
  totalAmount: number;
  gctAmount?: number | null;
  taxRate?: number | null;
  description?: string;
  uom?: string | null;
  casePackMultiplier?: number | null;
  isPromotional?: boolean;
  requireDescriptionMatch?: boolean;
}): CasePackMathResult {
  const {
    quantity,
    unitPrice,
    totalAmount,
    gctAmount = null,
    taxRate = null,
    description = '',
    uom = null,
    casePackMultiplier = null,
    isPromotional = false,
    requireDescriptionMatch = false,
  } = params;

  if (isPromotional) {
    return {
      valid: true,
      mode: 'promotional',
      casePackMultiplier: null,
      diff: 0,
    };
  }

  const standardDiff = Math.abs(quantity * unitPrice - totalAmount);
  if (
    quantity > 0 &&
    unitPrice > 0 &&
    totalAmount >= 0 &&
    standardDiff <= BIM_V1_THRESHOLDS.MATH_TOLERANCE
  ) {
    return {
      valid: true,
      mode: 'standard',
      casePackMultiplier: null,
      diff: round2(standardDiff),
    };
  }

  if (quantity > 0 && unitPrice > 0 && totalAmount > 0) {
    const candidateMults = new Set<number>();
    if (
      typeof casePackMultiplier === 'number' &&
      Number.isFinite(casePackMultiplier) &&
      casePackMultiplier >= 1.5
    ) {
      candidateMults.add(casePackMultiplier);
    }
    for (const m of extractPackMultipliersFromDescription(description)) {
      candidateMults.add(m);
    }
    for (const m of extractWeightOrVolumeMultipliers(description, uom)) {
      candidateMults.add(m);
    }

    for (const mult of candidateMults) {
      const effectiveUnits = quantity * mult;
      const multTol = Math.max(
        BIM_V1_THRESHOLDS.MATH_TOLERANCE,
        0.2,
        Number((effectiveUnits * 0.006).toFixed(2)),
        round2(totalAmount * 0.002),
      );
      const diff = Math.abs(effectiveUnits * unitPrice - totalAmount);
      if (diff <= multTol) {
        return {
          valid: true,
          mode: 'case_pack',
          casePackMultiplier: mult,
          diff: round2(diff),
        };
      }
      if (
        isTaxInclusiveLineMathValid({
          quantity: effectiveUnits,
          unitPrice,
          totalAmount,
          gctAmount,
          taxRate,
        }).valid
      ) {
        return {
          valid: true,
          mode: 'case_pack',
          casePackMultiplier: mult,
          diff: 0,
        };
      }
    }

    if (
      isTaxInclusiveLineMathValid({
        quantity,
        unitPrice,
        totalAmount,
        gctAmount,
        taxRate,
      }).valid
    ) {
      return {
        valid: true,
        mode: 'tax_inclusive',
        casePackMultiplier: null,
        diff: 0,
      };
    }

    if (!requireDescriptionMatch) {
      const rawMult = totalAmount / (quantity * unitPrice);
      const roundedMult = Math.round(rawMult);
      if (
        roundedMult >= BIM_V1_THRESHOLDS.CASE_PACK_MIN_MULTIPLIER &&
        roundedMult <= BIM_V1_THRESHOLDS.CASE_PACK_MAX_MULTIPLIER
      ) {
        const effectiveUnits = quantity * roundedMult;
        const multTol = Math.max(
          BIM_V1_THRESHOLDS.MATH_TOLERANCE,
          0.2,
          Number((effectiveUnits * 0.006).toFixed(2)),
        );
        const diff = Math.abs(effectiveUnits * unitPrice - totalAmount);
        if (diff <= multTol) {
          return {
            valid: true,
            mode: 'case_pack',
            casePackMultiplier: roundedMult,
            diff: round2(diff),
          };
        }
      }
    }
  }

  return {
    valid: false,
    mode: 'mismatch',
    casePackMultiplier: null,
    diff: round2(standardDiff),
  };
}

export function resolveMerchantNameFromHeader(params: {
  extractedName?: string | null;
  confidence?: number | null;
  documentText?: string | null;
  knownSuppliers?: string[];
  extraSignatures?: SupplierSignature[];
}): {
  merchantName: string;
  source: 'entity' | 'gct_number' | 'header_alias' | 'known_supplier' | 'fallback';
} {
  const cleanExtracted = String(params.extractedName || '')
    .trim()
    .replace(/\s+/g, ' ');
  const hasConfidence =
    typeof params.confidence === 'number' && Number.isFinite(params.confidence);

  if (
    cleanExtracted &&
    (!hasConfidence ||
      (params.confidence as number) >=
        BIM_V1_THRESHOLDS.MERCHANT_NAME_MIN_CONFIDENCE)
  ) {
    return { merchantName: cleanExtracted, source: 'entity' };
  }

  const fullText = String(params.documentText || '');
  const headerBlock = fullText.slice(0, BIM_V1_THRESHOLDS.HEADER_SCAN_CHAR_LIMIT);
  const signatures: SupplierSignature[] = [
    ...(Array.isArray(params.extraSignatures) ? params.extraSignatures : []),
    ...KNOWN_SUPPLIER_SIGNATURES,
  ];

  // 1. Check known GCT registration numbers (hyphenated or plain 9-digit)
  const gctDigitsMatches = fullText.match(/\b\d{3}[-\s]?\d{3}[-\s]?\d{3}\b/g) || [];
  const normalizedDocGcts = new Set(
    gctDigitsMatches.map((m) => m.replace(/\D/g, '')),
  );
  if (normalizedDocGcts.size > 0) {
    for (const sig of signatures) {
      if (!sig.gctNumbers || sig.gctNumbers.length === 0) continue;
      for (const gct of sig.gctNumbers) {
        const cleanGct = gct.replace(/\D/g, '');
        if (cleanGct && normalizedDocGcts.has(cleanGct)) {
          return { merchantName: sig.canonicalName, source: 'gct_number' };
        }
      }
    }
  }

  // 2. Check user's known saved suppliers in header block
  if (Array.isArray(params.knownSuppliers) && headerBlock) {
    const headerLower = headerBlock.toLowerCase();
    const sortedKnown = [...params.knownSuppliers]
      .map((s) => String(s || '').trim())
      .filter((s) => s.length >= 3)
      .sort((a, b) => b.length - a.length);
    for (const supplier of sortedKnown) {
      if (headerLower.includes(supplier.toLowerCase())) {
        return { merchantName: supplier, source: 'known_supplier' };
      }
    }
  }

  // 3. Check known distributor aliases in header block
  if (headerBlock) {
    for (const sig of signatures) {
      if (sig.aliases.some((re) => re.test(headerBlock))) {
        return { merchantName: sig.canonicalName, source: 'header_alias' };
      }
    }
  }

  return { merchantName: cleanExtracted, source: 'fallback' };
}

function getBoundingPolyCenterXY(
  poly: DocumentAiBoundingPoly | undefined,
): { x: number; y: number } | null {
  if (!poly) return null;
  const verts =
    Array.isArray(poly.normalizedVertices) && poly.normalizedVertices.length > 0
      ? poly.normalizedVertices
      : Array.isArray(poly.vertices) && poly.vertices.length > 0
        ? poly.vertices
        : null;
  if (!verts) return null;
  let sumX = 0;
  let sumY = 0;
  let countX = 0;
  let countY = 0;
  for (const v of verts) {
    if (v && typeof v.x === 'number' && Number.isFinite(v.x)) {
      sumX += v.x;
      countX += 1;
    }
    if (v && typeof v.y === 'number' && Number.isFinite(v.y)) {
      sumY += v.y;
      countY += 1;
    }
  }
  if (countY === 0) return null;
  return { x: countX > 0 ? sumX / countX : 0, y: sumY / countY };
}

function getBoundingPolyCenterY(
  poly: DocumentAiBoundingPoly | undefined,
): number | null {
  const xy = getBoundingPolyCenterXY(poly);
  return xy ? xy.y : null;
}

function getLayoutItemText(
  layout: DocumentAiPageLayoutItem['layout'],
  fullText: string,
): string {
  if (!layout) return '';
  const content = String(layout.textAnchor?.content || '').trim();
  if (content) return content;
  if (fullText && Array.isArray(layout.textAnchor?.textSegments)) {
    return layout.textAnchor.textSegments
      .map((seg) => {
        const s = Number(seg.startIndex || 0);
        const e = Number(seg.endIndex || 0);
        return e > s ? fullText.slice(s, e) : '';
      })
      .join('')
      .trim();
  }
  return '';
}

function getEntityStartIndex(entity: DocumentAiEntity | undefined): number | null {
  if (!entity) return null;
  const segs = entity.textAnchor?.textSegments;
  if (Array.isArray(segs) && segs.length > 0) {
    const start = Number(segs[0]?.startIndex);
    if (Number.isFinite(start) && start >= 0) return start;
  }
  if (Array.isArray(entity.properties) && entity.properties.length > 0) {
    let minStart: number | null = null;
    for (const p of entity.properties) {
      const s = getEntityStartIndex(p);
      if (s !== null && (minStart === null || s < minStart)) {
        minStart = s;
      }
    }
    return minStart;
  }
  return null;
}

function getEntityPagePosition(
  entity: DocumentAiEntity | undefined,
): { pageIndex: number; y: number } | null {
  if (!entity) return null;
  const refs = entity.pageAnchor?.pageRefs;
  if (Array.isArray(refs) && refs.length > 0) {
    for (const ref of refs) {
      const y = getBoundingPolyCenterY(ref?.boundingPoly);
      if (y !== null) {
        return { pageIndex: Number(ref?.page || 0) || 0, y };
      }
    }
  }
  if (Array.isArray(entity.properties) && entity.properties.length > 0) {
    let sumY = 0;
    let count = 0;
    let pageIndex = 0;
    for (const p of entity.properties) {
      const pos = getEntityPagePosition(p);
      if (pos) {
        if (count === 0) pageIndex = pos.pageIndex;
        if (pos.pageIndex === pageIndex) {
          sumY += pos.y;
          count += 1;
        }
      }
    }
    if (count > 0) {
      return { pageIndex, y: sumY / count };
    }
  }
  return null;
}

interface ReturnsSectionBounds {
  hasReturnsHeader: boolean;
  textStart: number;
  textEnd: number;
  totalSalesTextStart: number;
  pageBoundsByPage: Map<
    number,
    { returnsMinY: number | null; returnsMaxY: number | null; totalSalesY: number | null }
  >;
}

function detectReturnsSectionBounds(
  document: DocumentAiDocumentInput | null | undefined,
): ReturnsSectionBounds {
  const fullText = String(document?.text || '');
  const totalSalesMatch = TOTAL_SALES_LINE_RE.exec(fullText);

  let textStart = -1;
  let textEnd = -1;
  if (fullText) {
    const lines = fullText.split('\n');
    let offset = 0;
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (textStart < 0) {
        if (isReturnsSectionHeaderText(line)) {
          textStart = offset;
        }
      } else if (isReturnsStopLineText(line)) {
        textEnd = offset;
        break;
      }
      offset += line.length + 1;
    }
    if (textStart >= 0 && textEnd < 0) {
      textEnd = fullText.length;
    }
  }

  const totalSalesTextStart = totalSalesMatch ? totalSalesMatch.index : -1;
  const pageBoundsByPage = new Map<
    number,
    { returnsMinY: number | null; returnsMaxY: number | null; totalSalesY: number | null }
  >();

  let hasPageReturnsHeader = false;
  const pages = Array.isArray(document?.pages) ? document.pages : [];
  for (let pIdx = 0; pIdx < pages.length; pIdx += 1) {
    const page = pages[pIdx];
    const singleLineItems = Array.isArray(page?.lines) ? page.lines : [];
    const containerItems = [
      ...(Array.isArray(page?.paragraphs) ? page.paragraphs : []),
      ...(Array.isArray(page?.blocks) ? page.blocks : []),
    ];
    let returnsMinY: number | null = null;
    let returnsMaxY: number | null = null;
    let totalSalesY: number | null = null;

    const inspectRowText = (lineText: string, y: number) => {
      if (!lineText) return;
      if (TOTAL_SALES_LINE_RE.test(lineText)) {
        if (totalSalesY === null || y < totalSalesY) totalSalesY = y;
      }
      if (isReturnsSectionHeaderText(lineText)) {
        hasPageReturnsHeader = true;
        if (returnsMinY === null || y < returnsMinY) returnsMinY = y;
      } else if (isReturnsStopLineText(lineText)) {
        // Track bottom stop markers (TOTAL RETURNS / Sub Total / GCT / Sales / Returns summary)
        if (
          (returnsMinY !== null && y > returnsMinY) ||
          TOTAL_RETURNS_RE.test(lineText) ||
          AMOUNT_FIRST_SUMMARY_RE.test(lineText)
        ) {
          if (returnsMaxY === null || y < returnsMaxY) returnsMaxY = y;
        }
      }
    };

    for (const li of singleLineItems) {
      const layout = li?.layout;
      if (!layout) continue;
      const y = getBoundingPolyCenterY(layout.boundingPoly);
      if (y === null) continue;
      const lineText = getLayoutItemText(layout, fullText);
      inspectRowText(lineText, y);
    }

    // Only inspect single-line paragraphs/blocks so multi-line table containers
    // never pull returnsMaxY or totalSalesY to their vertical midpoint.
    for (const ci of containerItems) {
      const layout = ci?.layout;
      if (!layout) continue;
      const lineText = getLayoutItemText(layout, fullText);
      if (!lineText || /[\r\n]/.test(lineText)) continue;
      const y = getBoundingPolyCenterY(layout.boundingPoly);
      if (y === null) continue;
      inspectRowText(lineText, y);
    }

    // Group horizontal tokens into rows so spaced-out "R", "E", "T", "U", "R", "N", "S"
    // tokens on the same horizontal band are detected even when lines/paragraphs omit them.
    if (Array.isArray(page?.tokens) && page.tokens.length > 0) {
      const tokenEntries: Array<{ text: string; x: number; y: number }> = [];
      for (const tok of page.tokens) {
        const layout = tok?.layout;
        if (!layout) continue;
        const xy = getBoundingPolyCenterXY(layout.boundingPoly);
        if (!xy) continue;
        const text = getLayoutItemText(layout, fullText);
        if (!text) continue;
        tokenEntries.push({ text, x: xy.x, y: xy.y });
      }
      tokenEntries.sort((a, b) => a.y - b.y);
      const rows: Array<{ avgY: number; tokens: Array<{ text: string; x: number; y: number }> }> =
        [];
      const ROW_Y_TOL = 0.015;
      for (const te of tokenEntries) {
        const existingRow = rows.find((r) => Math.abs(r.avgY - te.y) <= ROW_Y_TOL);
        if (existingRow) {
          const prevLen = existingRow.tokens.length;
          existingRow.tokens.push(te);
          existingRow.avgY = (existingRow.avgY * prevLen + te.y) / (prevLen + 1);
        } else {
          rows.push({ avgY: te.y, tokens: [te] });
        }
      }
      for (const row of rows) {
        row.tokens.sort((a, b) => a.x - b.x);
        const joined = row.tokens.map((t) => t.text).join(' ').trim();
        inspectRowText(joined, row.avgY);
      }
    }

    // If returnsMaxY was discovered via TOTAL_RETURNS before returnsMinY was set,
    // verify returnsMaxY is strictly below returnsMinY.
    if (returnsMinY !== null && returnsMaxY !== null && returnsMaxY <= returnsMinY) {
      returnsMaxY = null;
    }

    if (returnsMinY !== null || totalSalesY !== null || returnsMaxY !== null) {
      pageBoundsByPage.set(pIdx, { returnsMinY, returnsMaxY, totalSalesY });
    }
  }

  return {
    hasReturnsHeader: textStart >= 0 || hasPageReturnsHeader,
    textStart,
    textEnd,
    totalSalesTextStart,
    pageBoundsByPage,
  };
}

function isLineItemInReturnsSection(
  lineEntity: DocumentAiEntity,
  rawQtyVal: number | null,
  rawTotalVal: number | null,
  description: string,
  bounds: ReturnsSectionBounds,
  rawUnitVal: number | null = null,
): boolean {
  if (
    (rawQtyVal !== null && rawQtyVal < 0) ||
    (rawTotalVal !== null && rawTotalVal < 0) ||
    (rawUnitVal !== null && rawUnitVal < 0) ||
    RETURN_PREFIX_DESC_RE.test(description)
  ) {
    return true;
  }

  if (!bounds.hasReturnsHeader) return false;

  const startIdx = getEntityStartIndex(lineEntity);
  if (startIdx !== null) {
    if (
      bounds.textStart >= 0 &&
      startIdx >= bounds.textStart &&
      (bounds.textEnd < 0 || startIdx < bounds.textEnd)
    ) {
      return true;
    }
    if (
      bounds.totalSalesTextStart >= 0 &&
      (bounds.textStart < 0 || bounds.textStart >= bounds.totalSalesTextStart) &&
      startIdx > bounds.totalSalesTextStart &&
      (bounds.textEnd < 0 || startIdx < bounds.textEnd)
    ) {
      return true;
    }
  }

  // Always check pageAnchor vertical y-bounds when textAnchor is missing or inconclusive
  const pagePos = getEntityPagePosition(lineEntity);
  if (pagePos) {
    const pBounds = bounds.pageBoundsByPage.get(pagePos.pageIndex);
    if (pBounds) {
      const belowReturns =
        pBounds.returnsMinY !== null && pagePos.y >= pBounds.returnsMinY;
      const belowTotalSales =
        pBounds.totalSalesY !== null &&
        (pBounds.returnsMinY === null || pBounds.returnsMinY >= pBounds.totalSalesY) &&
        pagePos.y > pBounds.totalSalesY;
      const aboveStop =
        pBounds.returnsMaxY === null || pagePos.y <= pBounds.returnsMaxY;
      if ((belowReturns || belowTotalSales) && aboveStop) {
        return true;
      }
    }
  }

  return false;
}

function extractSalesAndReturnsTotalsFromText(
  fullText: string,
  headerEntities: DocumentAiEntity[],
): {
  salesTotal: number;
  saleTotal: number;
  returnsTotal: number;
  returnsSubTotal: number;
  returnsTax: number;
  subtotalFromText: number;
} {
  const salesEntity = pickBestEntity(headerEntities, [
    'totals/total_sales',
    'total_sales',
    'totals/sale_total',
    'sale_total',
  ]);
  const returnsEntity = pickBestEntity(headerEntities, [
    'totals/total_returns',
    'total_returns',
    'totals/returns_total',
    'returns_total',
  ]);

  let salesTotal = 0;
  let saleTotal = 0;
  let returnsTotal = 0;
  let returnsSubTotal = 0;
  let returnsTax = 0;
  let subtotalFromText = 0;

  const salesEntVal = getEntityNumericValue(salesEntity, fullText);
  if (salesEntVal !== null && salesEntVal > 0) {
    salesTotal = round2(salesEntVal);
  }
  const returnsEntVal = getEntityNumericValue(returnsEntity, fullText);
  if (returnsEntVal !== null && returnsEntVal !== 0) {
    returnsTotal = round2(Math.abs(returnsEntVal));
  }

  if (fullText) {
    // 1a. Singular or plural "Sale Total: $19,856.07" / "Sales Total: $19,856.07"
    const saleTotalMatch =
      /(?:^|\n)[ \t]*S[ \t]*A[ \t]*L[ \t]*E[ \t]*S?[ \t]+T[ \t]*O[ \t]*T[ \t]*A[ \t]*L\b[^\d\-(\n]*([\(\-]?[ \t]*(?:JMD|USD|J?\$)?[ \t]*[\d,]+\.\d{2}-?[TEZ]?\)?)/i.exec(
        fullText,
      );
    if (saleTotalMatch) {
      const parsed = parseFuzzyNumber(saleTotalMatch[1]);
      if (parsed !== null && parsed > 0) {
        saleTotal = round2(parsed);
        if (salesTotal <= 0) salesTotal = saleTotal;
      }
    }

    if (salesTotal <= 0) {
      // 1b. Label-first: "TOTAL SALES: 138,531.84" or "Sales: $9,456.54T"
      const labelSales =
        /(?:^|\n)[ \t]*(?:T[ \t]*O[ \t]*T[ \t]*A[ \t]*L[ \t]+)?S[ \t]*A[ \t]*L[ \t]*E[ \t]*S\b[^\d\-(\n]*([\(\-]?[ \t]*(?:JMD|USD|J?\$)?[ \t]*[\d,]+\.\d{2}-?[TEZ]?\)?)/i.exec(
          fullText,
        );
      if (labelSales) {
        const parsed = parseFuzzyNumber(labelSales[1]);
        if (parsed !== null && parsed > 0) salesTotal = round2(parsed);
      }
      // 1c. Amount-first (Kiss Baking style): "9,456.54 Sales" or "9,456.54T Sales" (same line only)
      if (salesTotal <= 0) {
        const amtFirstSales =
          /(?:^|\n|[ \t])(?:JMD|USD|J?\$)?[ \t]*([\d,]+\.\d{2}[TEZ]?)[ \t]+Sales\b(?![ \t]*:)/i.exec(
            fullText,
          );
        if (amtFirstSales) {
          const parsed = parseFuzzyNumber(amtFirstSales[1]);
          if (parsed !== null && parsed > 0) salesTotal = round2(parsed);
        }
      }
    }

    // 2a. Footer "Returns Sub Total: -$2,064.00" / "Returns Subtotal: 2,064.00-"
    const retSubMatch =
      /(?:^|\n)[ \t]*R[ \t]*E[ \t]*T[ \t]*U[ \t]*R[ \t]*N[ \t]*S?[ \t]+S[ \t]*U[ \t]*B[\-\s]?T[ \t]*O[ \t]*T[ \t]*A[ \t]*L[ \t]*:?[ \t]*(?:\n[ \t]*)?(\(?-?[ \t]*(?:JMD|USD|J?\$)?[ \t]*[\d,]+\.\d{2}-?[TEZ]?\)?)/i.exec(
        fullText,
      );
    if (retSubMatch) {
      const parsed = parseFuzzyNumber(retSubMatch[1]);
      if (parsed !== null && parsed !== 0) {
        returnsSubTotal = round2(Math.abs(parsed));
      }
    }

    // 2b. Footer "Returns Tax: -$216.00" / "Returns GCT: -$216.00"
    const retTaxMatch =
      /(?:^|\n)[ \t]*R[ \t]*E[ \t]*T[ \t]*U[ \t]*R[ \t]*N[ \t]*S?[ \t]+(?:T[ \t]*A[ \t]*X|G[ \t]*C[ \t]*T)[ \t]*:?[ \t]*(?:\n[ \t]*)?(\(?-?[ \t]*(?:JMD|USD|J?\$)?[ \t]*[\d,]+\.\d{2}-?[TEZ]?\)?)/i.exec(
        fullText,
      );
    if (retTaxMatch) {
      const parsed = parseFuzzyNumber(retTaxMatch[1]);
      if (parsed !== null && parsed !== 0) {
        returnsTax = round2(Math.abs(parsed));
      }
    }

    if (returnsTotal <= 0) {
      // 2c. Label-first: "TOTAL RETURNS: -568.40", "LESS RETURNS: 1,415.71T", "RETURNS TOTAL -568.40"
      const labelReturns =
        /(?:^|\n)[ \t]*(?:(?:T[ \t]*O[ \t]*T[ \t]*A[ \t]*L|L[ \t]*E[ \t]*S[ \t]*S|C[ \t]*R[ \t]*E[ \t]*D[ \t]*I[ \t]*T)[ \t]+)?R[ \t]*E[ \t]*T[ \t]*U[ \t]*R[ \t]*N[ \t]*S(?:[ \t]+T[ \t]*O[ \t]*T[ \t]*A[ \t]*L)?[ \t]*:?[ \t]*(?:\n[ \t]*)?(\(?-?[ \t]*(?:JMD|USD|J?\$)?[ \t]*[\d,]+\.\d{2}-?[TEZ]?\)?)/i.exec(
          fullText,
        );
      if (labelReturns) {
        const parsed = parseFuzzyNumber(labelReturns[1]);
        if (parsed !== null && parsed !== 0) {
          returnsTotal = round2(Math.abs(parsed));
        }
      }
      // 2d. Amount-first (Kiss Baking style): "1,415.71 Returns" or "1,415.71T Returns" (same line only)
      if (returnsTotal <= 0) {
        const amtFirstReturns =
          /(?:^|\n|[ \t])(\(?-?[ \t]*(?:JMD|USD|J?\$)?[ \t]*[\d,]+\.\d{2}-?[TEZ]?\)?)[ \t]+Returns\b(?![ \t]*:)/i.exec(
            fullText,
          );
        if (amtFirstReturns) {
          const parsed = parseFuzzyNumber(amtFirstReturns[1]);
          if (parsed !== null && parsed !== 0) {
            returnsTotal = round2(Math.abs(parsed));
          }
        }
      }
    }

    // Combine Returns Sub Total + Returns Tax when explicit total_returns was absent
    if (returnsTotal <= 0 && (returnsSubTotal > 0 || returnsTax > 0)) {
      returnsTotal = round2(returnsSubTotal + returnsTax);
    }

    const amtFirstSub =
      /(?:^|\n|[ \t])(?:JMD|USD|J?\$)?[ \t]*([\d,]+\.\d{2}[TEZ]?)[ \t]+Sub[\- ]?Total\b/i.exec(
        fullText,
      );
    if (amtFirstSub) {
      const parsed = parseFuzzyNumber(amtFirstSub[1]);
      if (parsed !== null && parsed > 0) subtotalFromText = round2(parsed);
    }
  }

  return {
    salesTotal,
    saleTotal,
    returnsTotal,
    returnsSubTotal,
    returnsTax,
    subtotalFromText,
  };
}

function getEntityRawText(entity: DocumentAiEntity, fullText: string): string {
  const direct = String(entity.mentionText || '').trim();
  if (direct) return direct;
  const anchorContent = String(entity.textAnchor?.content || '').trim();
  if (anchorContent) return anchorContent;
  const segments = entity.textAnchor?.textSegments;
  if (fullText && Array.isArray(segments) && segments.length > 0) {
    const parts: string[] = [];
    for (const seg of segments) {
      const start = Number(seg.startIndex || 0);
      const end = Number(seg.endIndex || 0);
      if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
        parts.push(fullText.slice(start, end));
      }
    }
    const joined = parts.join('').trim();
    if (joined) return joined;
  }
  return String(entity.normalizedValue?.text || '').trim();
}

function getEntityNumericValue(
  entity: DocumentAiEntity | undefined,
  fullText: string,
): number | null {
  if (!entity) return null;
  const rawText = getEntityRawText(entity, fullText);
  if (isPromotionalText(rawText)) return null;

  const rawParsed = rawText ? parseFuzzyNumber(rawText) : null;
  const rawIsNegative = rawParsed !== null && rawParsed < 0;

  const mv = entity.normalizedValue?.moneyValue;
  if (mv && (mv.units !== undefined || mv.nanos !== undefined)) {
    const units = Number(mv.units || 0);
    const nanos = Number(mv.nanos || 0) / 1e9;
    const combined = units + nanos;
    if (Number.isFinite(combined)) {
      const signed = combined > 0 && rawIsNegative ? -combined : combined;
      return round2(signed);
    }
  }
  if (
    typeof entity.normalizedValue?.floatValue === 'number' &&
    Number.isFinite(entity.normalizedValue.floatValue)
  ) {
    const fv = entity.normalizedValue.floatValue;
    return fv > 0 && rawIsNegative ? -fv : fv;
  }
  if (
    typeof entity.normalizedValue?.integerValue === 'number' &&
    Number.isFinite(entity.normalizedValue.integerValue)
  ) {
    const iv = entity.normalizedValue.integerValue;
    return iv > 0 && rawIsNegative ? -iv : iv;
  }
  if (entity.normalizedValue?.text) {
    const fromNorm = parseFuzzyNumber(entity.normalizedValue.text);
    if (fromNorm !== null) {
      return fromNorm > 0 && rawIsNegative ? -fromNorm : fromNorm;
    }
  }
  return rawParsed;
}

function resolveEntityDateInfo(
  entity: DocumentAiEntity | undefined,
  fullText: string,
): { isoDate: string | null; fromDateValue: boolean; confidence: number | null } {
  if (!entity) {
    return { isoDate: null, fromDateValue: false, confidence: null };
  }
  const confidence =
    typeof entity.confidence === 'number' && Number.isFinite(entity.confidence)
      ? entity.confidence
      : null;

  // 1. Prefer Document AI normalizedValue.dateValue directly before mentionText
  const dv = entity.normalizedValue?.dateValue;
  if (dv && dv.year && dv.month && dv.day) {
    const fromDv = parseInvoiceDateToISO(dv);
    if (fromDv) {
      return { isoDate: fromDv, fromDateValue: true, confidence };
    }
  }

  // 2. Parse normalizedValue.text or raw mentionText via canonical DD/MM/YYYY-aware parser
  const normText = String(entity.normalizedValue?.text || '').trim();
  if (normText) {
    const fromNorm = parseInvoiceDateToISO(normText);
    if (fromNorm) {
      return { isoDate: fromNorm, fromDateValue: false, confidence };
    }
  }

  const rawText = getEntityRawText(entity, fullText);
  if (rawText) {
    const fromRaw = parseInvoiceDateToISO(rawText);
    if (fromRaw) {
      return { isoDate: fromRaw, fromDateValue: false, confidence };
    }
  }

  return { isoDate: null, fromDateValue: false, confidence };
}

function normalizeEntityType(type: string | undefined): string {
  return String(type || '')
    .trim()
    .toLowerCase();
}

function pickBestEntity(
  entities: DocumentAiEntity[],
  matchTypes: string[],
): DocumentAiEntity | undefined {
  const typeSet = new Set(matchTypes.map((t) => t.toLowerCase()));
  const matches = entities.filter((e) => typeSet.has(normalizeEntityType(e.type)));
  if (matches.length === 0) return undefined;
  return matches.reduce((best, cur) =>
    (cur.confidence ?? 0) > (best.confidence ?? 0) ? cur : best,
  );
}

function collectNestedAndTopEntities(
  entities: DocumentAiEntity[],
): DocumentAiEntity[] {
  const flat: DocumentAiEntity[] = [];
  for (const e of entities) {
    if (!e || typeof e !== 'object') continue;
    flat.push(e);
    const t = normalizeEntityType(e.type);
    if (t !== 'line_item' && Array.isArray(e.properties)) {
      for (const prop of e.properties) {
        if (prop && typeof prop === 'object') {
          flat.push(prop);
        }
      }
    }
  }
  return flat;
}

/**
 * Post-processes a raw Document AI `bim-v1` response into a canonical BIM invoice payload
 * and determines whether Gemini multimodal fallback should be invoked.
 */
export function processDocumentAiInvoice(
  document: DocumentAiDocumentInput | null | undefined,
  options?: DocumentAiPostProcessOptions,
): DocumentAiPostProcessResult {
  const defaultCurrency = String(options?.defaultCurrency || 'JMD')
    .trim()
    .toUpperCase();
  const processorVersion = String(
    options?.processorVersion || 'default(bim-v1)',
  ).trim();
  const fullText = String(document?.text || '');
  const topEntities = Array.isArray(document?.entities) ? document.entities : [];
  const allHeaderEntities = collectNestedAndTopEntities(topEntities);

  // Header & totals entities
  const merchantEntity = pickBestEntity(allHeaderEntities, [
    'merchant_details/merchant_name',
    'merchant_name',
    'supplier_name',
  ]);
  const invoiceNumEntity = pickBestEntity(allHeaderEntities, [
    'invoice_details/invoice_number',
    'invoice_number',
    'invoice_id',
  ]);
  const invoiceDateEntity = pickBestEntity(allHeaderEntities, [
    'invoice_details/invoice_date',
    'invoice_date',
  ]);
  const dueDateEntity = pickBestEntity(allHeaderEntities, [
    'delivery_details/payment_due_on',
    'invoice_details/due_date',
    'due_date',
  ]);
  const termsEntity = pickBestEntity(allHeaderEntities, [
    'invoice_details/terms',
    'invoice_details/payment_terms',
    'invoice_details/credit_terms',
    'payment_terms',
    'credit_terms',
  ]);
  const customerNumEntity = pickBestEntity(allHeaderEntities, [
    'customer_details/customer_number',
    'customer_number',
    'account_number',
  ]);
  const currencyEntity = pickBestEntity(allHeaderEntities, ['currency']);

  const subtotalEntity = pickBestEntity(allHeaderEntities, [
    'totals/subtotal',
    'subtotal',
    'net_amount',
  ]);
  const totalGctEntity = pickBestEntity(allHeaderEntities, [
    'totals/total_gct',
    'total_gct',
    'total_tax_amount',
    'tax_amount',
  ]);
  const invoiceTotalEntity = pickBestEntity(allHeaderEntities, [
    'totals/invoice_total',
    'invoice_total',
    'total_amount',
  ]);

  const rawMerchantText = merchantEntity
    ? getEntityRawText(merchantEntity, fullText)
    : '';
  const merchantResolved = resolveMerchantNameFromHeader({
    extractedName: rawMerchantText,
    confidence: merchantEntity?.confidence ?? null,
    documentText: fullText,
    knownSuppliers: options?.knownSuppliers,
    extraSignatures: options?.extraSignatures,
  });

  const rawSubtotal = getEntityNumericValue(subtotalEntity, fullText);
  const rawTotalGct = getEntityNumericValue(totalGctEntity, fullText);
  const rawInvoiceTotal = getEntityNumericValue(invoiceTotalEntity, fullText);

  let subtotal = rawSubtotal !== null && rawSubtotal > 0 ? round2(rawSubtotal) : 0;
  let totalGct = rawTotalGct !== null && rawTotalGct > 0 ? round2(rawTotalGct) : 0;
  let invoiceTotal =
    rawInvoiceTotal !== null && rawInvoiceTotal > 0 ? round2(rawInvoiceTotal) : 0;

  // Detect currency
  let currency = defaultCurrency;
  const currencyCandidate =
    invoiceTotalEntity?.normalizedValue?.moneyValue?.currencyCode ||
    subtotalEntity?.normalizedValue?.moneyValue?.currencyCode ||
    (currencyEntity ? getEntityRawText(currencyEntity, fullText) : '');
  const cleanCurr = String(currencyCandidate || '').trim().toUpperCase();
  if (/^[A-Z]{3}$/.test(cleanCurr)) {
    currency = cleanCurr;
  }

  // Extract raw line items first so we can separate RETURNS rows and check global GCT reconciliation
  const returnsBounds = detectReturnsSectionBounds(document);
  const {
    salesTotal: parsedSalesTotal,
    saleTotal: parsedSaleTotal,
    returnsTotal: parsedReturnsTotal,
    returnsSubTotal: parsedReturnsSubTotal,
    returnsTax: parsedReturnsTax,
    subtotalFromText,
  } = extractSalesAndReturnsTotalsFromText(fullText, allHeaderEntities);
  if (subtotal <= 0 && subtotalFromText > 0) {
    subtotal = subtotalFromText;
  }

  const lineItemEntities = topEntities.filter(
    (e) => normalizeEntityType(e.type) === 'line_item',
  );

  interface RawParsedLine {
    code: string;
    description: string;
    uom: string;
    rawQtyText: string;
    rawQtyVal: number | null;
    rawUnitText: string;
    rawUnitVal: number | null;
    rawTotalText: string;
    rawTotalVal: number | null;
    totalConfidence: number | null;
    rawGctVal: number | null;
    gctConfidence: number;
    fieldConfs: ExtractedLineItemFieldConfidences;
    rawEntityText: string;
    isReturn: boolean;
  }

  const allRawLines: RawParsedLine[] = lineItemEntities.map((lineEntity) => {
    const props = Array.isArray(lineEntity.properties)
      ? lineEntity.properties
      : [];
    const codeEnt = pickBestEntity(props, [
      'line_item/code',
      'line_item/product_code',
      'line_item/sku',
      'code',
    ]);
    const descEnt = pickBestEntity(props, [
      'line_item/description',
      'description',
    ]);
    const uomEnt = pickBestEntity(props, [
      'line_item/uom',
      'line_item/unit',
      'uom',
    ]);
    const qtyEnt = pickBestEntity(props, ['line_item/quantity', 'quantity']);
    const unitPriceEnt = pickBestEntity(props, [
      'line_item/unit_price',
      'unit_price',
    ]);
    const totalEnt = pickBestEntity(props, [
      'line_item/total_amount',
      'line_item/amount',
      'total_amount',
    ]);
    const gctEnt = pickBestEntity(props, ['line_item/gct_amount', 'gct_amount']);

    const description = descEnt
      ? getEntityRawText(descEnt, fullText)
      : getEntityRawText(lineEntity, fullText);
    const rawQtyVal = getEntityNumericValue(qtyEnt, fullText);
    const rawUnitVal = getEntityNumericValue(unitPriceEnt, fullText);
    const rawTotalVal = getEntityNumericValue(totalEnt, fullText);
    const isReturn = isLineItemInReturnsSection(
      lineEntity,
      rawQtyVal,
      rawTotalVal,
      description,
      returnsBounds,
      rawUnitVal,
    );

    const lineFieldConfs: ExtractedLineItemFieldConfidences = {};
    const recordLineConf = (
      key: keyof ExtractedLineItemFieldConfidences,
      ent: DocumentAiEntity | undefined,
      populated: boolean,
    ) => {
      if (
        populated &&
        ent &&
        typeof ent.confidence === 'number' &&
        Number.isFinite(ent.confidence)
      ) {
        lineFieldConfs[key] = Number(ent.confidence.toFixed(4));
      }
    };
    const codeText = codeEnt ? getEntityRawText(codeEnt, fullText) : '';
    const uomText = uomEnt ? getEntityRawText(uomEnt, fullText) : '';
    const qtyText = qtyEnt ? getEntityRawText(qtyEnt, fullText) : '';
    const unitText = unitPriceEnt ? getEntityRawText(unitPriceEnt, fullText) : '';
    const totalText = totalEnt ? getEntityRawText(totalEnt, fullText) : '';
    const rawGctVal = getEntityNumericValue(gctEnt, fullText);

    recordLineConf('code', codeEnt, Boolean(codeText));
    recordLineConf('description', descEnt, Boolean(description));
    recordLineConf('uom', uomEnt, Boolean(uomText));
    recordLineConf('quantity', qtyEnt, rawQtyVal !== null || Boolean(qtyText));
    recordLineConf('unit_price', unitPriceEnt, rawUnitVal !== null || Boolean(unitText));
    recordLineConf('total_amount', totalEnt, rawTotalVal !== null || Boolean(totalText));
    recordLineConf('gct_amount', gctEnt, rawGctVal !== null && rawGctVal > 0);

    let rawEntityText = getEntityRawText(lineEntity, fullText);
    if (!rawEntityText && fullText) {
      const startIdx = getEntityStartIndex(lineEntity);
      if (startIdx !== null) {
        const lineStart = fullText.lastIndexOf('\n', startIdx) + 1;
        const nextNl = fullText.indexOf('\n', startIdx);
        rawEntityText = fullText
          .slice(lineStart, nextNl >= 0 ? nextNl : fullText.length)
          .trim();
        const decimalMatches = rawEntityText.match(/\d+\.\d{2}/g) || [];
        if (decimalMatches.length < 2 && nextNl >= 0) {
          const secondNl = fullText.indexOf('\n', nextNl + 1);
          const nextLine = fullText
            .slice(nextNl + 1, secondNl >= 0 ? secondNl : fullText.length)
            .trim();
          if (nextLine && (nextLine.match(/\d+\.\d{2}/g) || []).length >= 2) {
            rawEntityText = `${rawEntityText} ${nextLine}`.trim();
          }
        }
      }
    }

    return {
      code: codeText,
      description,
      uom: uomText,
      rawQtyText: qtyText,
      rawQtyVal,
      rawUnitText: unitText,
      rawUnitVal,
      rawTotalText: totalText,
      rawTotalVal,
      totalConfidence:
        totalEnt && typeof totalEnt.confidence === 'number'
          ? totalEnt.confidence
          : null,
      rawGctVal,
      gctConfidence:
        gctEnt && typeof gctEnt.confidence === 'number' ? gctEnt.confidence : 0,
      fieldConfs: lineFieldConfs,
      rawEntityText,
      isReturn,
    };
  });

  const rawLines = allRawLines.filter((l) => !l.isReturn);
  const rawReturnedLines = allRawLines.filter((l) => l.isReturn);

  // Secondary Excelsior-style heuristic: when TOTAL RETURNS is explicitly present in
  // document.text (e.g. -568.40) and primary textAnchor/pageAnchor filtering didn't
  // capture those return rows, strip trailing return rows (or duplicate-SKU credit rows)
  // whose lineTotal sums to the remaining returnsTotal within ±0.05.
  if (parsedReturnsTotal > 0 && rawLines.length > 1) {
    const alreadyReturnedSum = round2(
      rawReturnedLines.reduce(
        (acc, l) => acc + (l.rawTotalVal !== null ? Math.abs(l.rawTotalVal) : 0),
        0,
      ),
    );
    const remainingReturns = round2(parsedReturnsTotal - alreadyReturnedSum);
    const tolRet = BIM_V1_THRESHOLDS.MATH_TOLERANCE;
    if (remainingReturns > tolRet) {
      const allRawSalesSum = round2(
        rawLines.reduce(
          (acc, l) => acc + (l.rawTotalVal !== null ? Math.abs(l.rawTotalVal) : 0),
          0,
        ),
      );
      const salesSumIncludesReturns =
        (parsedSalesTotal > 0 &&
          Math.abs(allRawSalesSum - (parsedSalesTotal + remainingReturns)) <= tolRet) ||
        (subtotal > 0 &&
          Math.abs(allRawSalesSum - (subtotal + 2 * remainingReturns)) <= tolRet) ||
        returnsBounds.hasReturnsHeader;

      if (salesSumIncludesReturns) {
        // 1. Check contiguous trailing slice summing to remainingReturns
        let suffixSum = 0;
        let stripCount = 0;
        for (let i = rawLines.length - 1; i >= 1; i -= 1) {
          const tv = rawLines[i].rawTotalVal;
          const val = tv !== null ? Math.abs(tv) : 0;
          suffixSum = round2(suffixSum + val);
          if (Math.abs(suffixSum - remainingReturns) <= tolRet) {
            stripCount = rawLines.length - i;
            break;
          }
          if (suffixSum > remainingReturns + tolRet) break;
        }

        if (stripCount > 0) {
          const stripped = rawLines.splice(rawLines.length - stripCount, stripCount);
          for (const s of stripped) {
            s.isReturn = true;
            rawReturnedLines.push(s);
          }
        } else {
          // 2. Duplicate-SKU credit heuristic: later rows sharing a SKU with an earlier row
          const seenSkus = new Set<string>();
          const dupIndices: number[] = [];
          let dupSum = 0;
          for (let i = 0; i < rawLines.length; i += 1) {
            const normCode = String(rawLines[i].code || '')
              .trim()
              .toUpperCase()
              .replace(/[^A-Z0-9]/g, '');
            if (normCode && seenSkus.has(normCode)) {
              const tv = rawLines[i].rawTotalVal;
              dupIndices.push(i);
              dupSum = round2(dupSum + (tv !== null ? Math.abs(tv) : 0));
            } else if (normCode) {
              seenSkus.add(normCode);
            }
          }
          if (
            dupIndices.length > 0 &&
            Math.abs(dupSum - remainingReturns) <= tolRet
          ) {
            for (let j = dupIndices.length - 1; j >= 0; j -= 1) {
              const [removed] = rawLines.splice(dupIndices[j], 1);
              removed.isReturn = true;
              rawReturnedLines.unshift(removed);
            }
          }
        }
      }
    }
  }

  const returnedItems: NormalizedExtractedLineItem[] = rawReturnedLines.map(
    (line) => {
      const absUnit =
        line.rawUnitVal !== null ? round2(Math.abs(line.rawUnitVal)) : 0;
      const absTotal =
        line.rawTotalVal !== null ? round2(Math.abs(line.rawTotalVal)) : 0;
      const qtyNorm = normalizeQuantityValue({
        rawQuantity:
          line.rawQtyVal !== null ? Math.abs(line.rawQtyVal) : line.rawQtyText,
        unitPrice: absUnit,
        totalAmount: absTotal,
      });
      const quantity = qtyNorm.quantity;
      const unitPrice =
        absUnit > 0
          ? absUnit
          : quantity > 0 && absTotal > 0
            ? round2(absTotal / quantity)
            : 0;
      const totalPrice =
        absTotal > 0
          ? absTotal
          : quantity > 0 && unitPrice > 0
            ? round2(quantity * unitPrice)
            : 0;
      return {
        itemCode: line.code,
        nameEn: line.description,
        nameZh: line.description,
        quantity,
        unitPrice,
        totalPrice,
        price: totalPrice,
        ...(line.uom ? { uom: line.uom } : {}),
        isReturn: true,
      };
    },
  );

  const returnedItemsSum = round2(
    returnedItems.reduce((sum, it) => sum + (Number(it.totalPrice) || 0), 0),
  );
  const returnsSubTotal = parsedReturnsSubTotal;
  const returnsTax = parsedReturnsTax;
  const combinedParsedReturns =
    parsedReturnsTotal > 0
      ? parsedReturnsTotal
      : returnsSubTotal > 0 || returnsTax > 0
        ? round2(returnsSubTotal + returnsTax)
        : 0;
  const returnsTotal =
    combinedParsedReturns > 0 ? combinedParsedReturns : returnedItemsSum;
  const salesTotal = parsedSalesTotal;
  const saleTotal = parsedSaleTotal;

  // Rule 1: Per-Line GCT Noise Filter
  // Discard line_item/gct_amount with confidence < 0.95 UNLESS totals/total_gct is missing
  // and the line-item GCT values mathematically reconcile with invoice_total - subtotal.
  let reconciledLineGctFallback = false;
  if (totalGct <= 0 && invoiceTotal > 0 && subtotal > 0 && invoiceTotal > subtotal) {
    const expectedGct = round2(invoiceTotal - subtotal);
    const rawLineGctSum = round2(
      rawLines.reduce((acc, l) => acc + (l.rawGctVal && l.rawGctVal > 0 ? l.rawGctVal : 0), 0),
    );
    if (
      rawLineGctSum > 0 &&
      Math.abs(rawLineGctSum - expectedGct) <= BIM_V1_THRESHOLDS.MATH_TOLERANCE
    ) {
      reconciledLineGctFallback = true;
      totalGct = rawLineGctSum;
    }
  }

  let filteredLineGctCount = 0;
  let promotionalLineCount = 0;
  let casePackLineCount = 0;
  let failedLineMathCount = 0;
  const coreConfidences: number[] = [];

  if (
    invoiceTotalEntity &&
    typeof invoiceTotalEntity.confidence === 'number' &&
    invoiceTotal > 0
  ) {
    coreConfidences.push(invoiceTotalEntity.confidence);
  }
  if (
    subtotalEntity &&
    typeof subtotalEntity.confidence === 'number' &&
    subtotal > 0
  ) {
    coreConfidences.push(subtotalEntity.confidence);
  }

  const activeRawLines = rawLines.filter(
    (line) =>
      !isUnpurchasedZeroCatalogRow({
        rawQuantity: line.rawQtyVal ?? line.rawQtyText,
        rawTotal: line.rawTotalVal ?? line.rawTotalText,
        rawUnitText: line.rawUnitText,
        rawTotalText: line.rawTotalText,
        description: line.description,
        isReturn: line.isReturn,
      }),
  );

  let normalizedItems: NormalizedExtractedLineItem[] = activeRawLines.map((line) => {
    // Rule 1 per-line GCT check
    let gctAmount: number | null = null;
    if (line.rawGctVal !== null && line.rawGctVal > 0) {
      if (
        line.gctConfidence >= BIM_V1_THRESHOLDS.LINE_GCT_MIN_CONFIDENCE ||
        reconciledLineGctFallback
      ) {
        gctAmount = round2(line.rawGctVal);
      } else {
        filteredLineGctCount += 1;
        gctAmount = null;
      }
    }

    // Rule 2: Promotional "NO CHARGE" & Zero-Cost Bonus Lines
    const isPromoByAmountText =
      isPromotionalText(line.rawTotalText) || isPromotionalText(line.rawUnitText);
    const isPromoByZeroDesc =
      (line.rawTotalVal === 0 || line.rawTotalVal === null) &&
      (line.rawUnitVal === 0 || line.rawUnitVal === null) &&
      ZERO_SAMPLE_DESC_RE.test(line.description);
    const isPromotional = isPromoByAmountText || isPromoByZeroDesc;

    if (isPromotional) {
      promotionalLineCount += 1;
      const qtyNorm = normalizeQuantityValue({
        rawQuantity: line.rawQtyVal ?? line.rawQtyText,
        rawQuantityText: line.rawQtyText,
        description: line.description,
        unitPrice: 0,
        totalAmount: 0,
      });
      return {
        itemCode: line.code,
        nameEn: line.description,
        nameZh: line.description,
        quantity: qtyNorm.quantity,
        unitPrice: 0,
        totalPrice: 0,
        price: 0,
        ...(line.uom ? { uom: line.uom } : {}),
        gctAmount: null,
        isPromotional: true,
        isSample: true,
        mathResolved: true,
      };
    }

    const rawUnit = line.rawUnitVal !== null && line.rawUnitVal >= 0 ? line.rawUnitVal : 0;
    const rawTotal =
      line.rawTotalVal !== null && line.rawTotalVal >= 0 ? line.rawTotalVal : 0;

    // Rule 3: Quantity Normalization & Case-vs-Pack Reconciliation
    const qtyNorm = normalizeQuantityValue({
      rawQuantity: line.rawQtyVal ?? line.rawQtyText,
      rawQuantityText: line.rawQtyText,
      description: line.description,
      unitPrice: rawUnit,
      totalAmount: rawTotal,
    });
    let quantity = qtyNorm.quantity;
    let resolvedUom = line.uom;
    let displacedCaseQty: number | undefined;
    let unitPrice =
      rawUnit > 0
        ? round2(rawUnit)
        : quantity > 0 && rawTotal > 0
          ? round2(rawTotal / quantity)
          : 0;
    let totalPrice =
      rawTotal > 0
        ? round2(rawTotal)
        : quantity > 0 && unitPrice > 0
          ? round2(quantity * unitPrice)
          : 0;

    // Multi-column bakery/supplier total recovery: if Document AI picked a middle tax
    // column (e.g. 3,719.03) instead of the right-hand total (28,512.59), recover the
    // right-hand total from the raw line while preserving explicit pre-tax unitPrice.
    if (quantity > 0 && unitPrice > 0 && line.rawEntityText) {
      const rightCol = recoverRightColumnTotalFromRawLineText({
        rawLineText: line.rawEntityText,
        itemCode: line.code,
        quantity,
        unitPrice,
        totalAmount: totalPrice,
        gctAmount,
      });
      if (rightCol.recovered) {
        totalPrice = rightCol.totalAmount;
        if (rightCol.gctAmount !== null && rightCol.gctAmount > 0) {
          gctAmount = rightCol.gctAmount;
        }
      }
    }

    // Loose-units recovery (`Cases = 0, Units > 0`, e.g. "430258 EXOTICA 0 12 0 139.14 1669.68")
    if (
      quantity === 1 &&
      totalPrice > 0 &&
      Math.abs(unitPrice - totalPrice) <= 0.05 &&
      line.rawEntityText
    ) {
      const loose = recoverLooseUnitsFromRawLineText({
        rawLineText: line.rawEntityText,
        itemCode: line.code,
        description: line.description,
        quantity,
        unitPrice,
        totalAmount: totalPrice,
      });
      if (loose.recovered) {
        quantity = loose.quantity;
        unitPrice = loose.unitPrice;
      }
    }

    if (line.totalConfidence !== null) {
      coreConfidences.push(line.totalConfidence);
    }

    // Check explicit description-matched case-pack first, then pure math-first dual-qty reconciliation
    let mathCheck = reconcileCasePackLineMath({
      quantity,
      unitPrice,
      totalAmount: totalPrice,
      gctAmount,
      description: line.description,
      isPromotional: false,
      requireDescriptionMatch: true,
    });

    if (mathCheck.mode !== 'case_pack' && !mathCheck.valid) {
      const dualFixed = reconcileDualQuantityColumn({
        quantity,
        unitPrice,
        totalPrice,
        gctAmount,
        uom: resolvedUom,
        nameEn: line.description,
      });
      if (dualFixed.quantity !== quantity) {
        quantity = dualFixed.quantity;
        resolvedUom = dualFixed.uom || resolvedUom;
        displacedCaseQty = dualFixed.caseQty;
        mathCheck = reconcileCasePackLineMath({
          quantity,
          unitPrice,
          totalAmount: totalPrice,
          gctAmount,
          description: line.description,
          isPromotional: false,
        });
      } else {
        mathCheck = reconcileCasePackLineMath({
          quantity,
          unitPrice,
          totalAmount: totalPrice,
          gctAmount,
          description: line.description,
          isPromotional: false,
        });
      }
    }

    const isCasePackPricing = mathCheck.mode === 'case_pack';
    if (isCasePackPricing) {
      casePackLineCount += 1;
    } else if (!mathCheck.valid && totalPrice > 0 && unitPrice > 0) {
      failedLineMathCount += 1;
    }

    const lineTaxMode: LineItemTaxMode =
      mathCheck.mode === 'tax_inclusive'
        ? 'tax_inclusive'
        : resolveLineItemTaxMode({
            quantity,
            unitPrice,
            totalPrice,
            gctAmount,
            invoiceTaxAmount: totalGct,
          });

    return {
      itemCode: line.code,
      nameEn: line.description,
      nameZh: line.description,
      quantity,
      ...(displacedCaseQty ? { caseQty: displacedCaseQty } : {}),
      unitPrice,
      totalPrice,
      price: totalPrice,
      ...(resolvedUom ? { uom: resolvedUom } : {}),
      gctAmount,
      taxMode: lineTaxMode,
      ...(isCasePackPricing
        ? {
            isCasePackPricing: true,
            casePackMultiplier: mathCheck.casePackMultiplier,
            mathResolved: true,
          }
        : {}),
    };
  });

  // Shortfall-guided recovery for creased/clipped line totals where row math looks
  // internally consistent (e.g. 60 × 52.18 = 3,130.80) but raw line has 6,261.60.
  if (invoiceTotal > 0 && normalizedItems.length > 0) {
    const clippedRecovery = recoverClippedLineTotalsFromShortfall({
      items: normalizedItems,
      rawLineTexts: activeRawLines.map((l) => l.rawEntityText),
      salesTotal,
      subtotal,
      returnsTotal,
      totalGct,
      invoiceTotal,
    });
    if (clippedRecovery.recoveredCount > 0) {
      normalizedItems = clippedRecovery.items;
    }
  }

  const lineItemsSum = round2(
    normalizedItems.reduce((sum, it) => sum + (Number(it.totalPrice) || 0), 0),
  );

  // Rule 4: Missing totals/invoice_total fallback
  let inferredTotalUsed = false;
  const reviewFlags: string[] = [];
  if (invoiceTotal <= 0 && normalizedItems.length > 0 && lineItemsSum > 0) {
    const hasInclusiveLines = normalizedItems.some(
      (it) =>
        !it.isPromotional &&
        !it.isSample &&
        !it.isReturn &&
        it.taxMode === 'tax_inclusive',
    );
    const hasExclusiveLines = normalizedItems.some(
      (it) =>
        !it.isPromotional &&
        !it.isSample &&
        !it.isReturn &&
        it.taxMode === 'tax_exclusive',
    );
    const inclusiveGctSum = round2(
      normalizedItems.reduce(
        (acc, it) =>
          !it.isPromotional &&
          !it.isSample &&
          !it.isReturn &&
          it.taxMode === 'tax_inclusive' &&
          typeof it.gctAmount === 'number' &&
          it.gctAmount > 0
            ? acc + it.gctAmount
            : acc,
        0,
      ),
    );
    const allTaxAlreadyInInclusiveLines =
      hasInclusiveLines &&
      (!hasExclusiveLines ||
        (totalGct > 0 && inclusiveGctSum >= totalGct - 0.05));
    const inferredTaxToAdd = allTaxAlreadyInInclusiveLines ? 0 : totalGct || 0;
    invoiceTotal = round2(
      Math.max(0, lineItemsSum - returnsTotal) + inferredTaxToAdd,
    );
    inferredTotalUsed = true;
    reviewFlags.push('inferred_total');
  }

  // Document-level arithmetic validation (±0.05 tolerance), including SALES/RETURNS reconciliation
  const tol = BIM_V1_THRESHOLDS.MATH_TOLERANCE;
  const netSalesSum = round2(Math.max(0, lineItemsSum - returnsTotal));
  const preTaxReturnsDeduction =
    returnsSubTotal > 0 ? returnsSubTotal : returnsTotal;
  const netPreTaxSalesSum = round2(
    Math.max(0, lineItemsSum - preTaxReturnsDeduction),
  );
  let documentMathValid = false;
  if (normalizedItems.length > 0 && invoiceTotal > 0) {
    if (inferredTotalUsed) {
      documentMathValid = failedLineMathCount === 0;
    } else if (returnsTotal > 0 || salesTotal > 0) {
      const linesMatchSalesTotal =
        salesTotal > 0 && Math.abs(lineItemsSum - salesTotal) <= tol;
      const linesMatchSubtotalPlusReturns =
        subtotal > 0 &&
        (Math.abs(lineItemsSum - (subtotal + returnsTotal)) <= tol ||
          (returnsSubTotal > 0 &&
            Math.abs(lineItemsSum - (subtotal + returnsSubTotal)) <= tol));
      const netMatchesSubtotal =
        subtotal > 0 &&
        (Math.abs(netSalesSum - subtotal) <= tol ||
          (returnsSubTotal > 0 &&
            Math.abs(netPreTaxSalesSum - subtotal) <= tol));
      const subtotalPlusGctMatchesTotal =
        subtotal > 0 && Math.abs(subtotal + totalGct - invoiceTotal) <= tol;
      const netPlusGctMatchesTotal =
        Math.abs(netSalesSum + totalGct - invoiceTotal) <= tol ||
        Math.abs(netSalesSum - invoiceTotal) <= tol ||
        (returnsSubTotal > 0 &&
          Math.abs(netPreTaxSalesSum + totalGct - invoiceTotal) <= tol);
      const linesMatchTotalDirect =
        Math.abs(lineItemsSum - invoiceTotal) <= tol;

      if (subtotal > 0) {
        documentMathValid =
          subtotalPlusGctMatchesTotal &&
          (linesMatchSalesTotal ||
            linesMatchSubtotalPlusReturns ||
            netMatchesSubtotal ||
            Math.abs(lineItemsSum - subtotal) <= tol ||
            linesMatchTotalDirect);
      } else {
        documentMathValid =
          netPlusGctMatchesTotal ||
          (linesMatchSalesTotal && netPlusGctMatchesTotal) ||
          Math.abs(lineItemsSum + totalGct - invoiceTotal) <= tol ||
          linesMatchTotalDirect;
      }
    } else if (subtotal > 0) {
      const linesMatchSubtotal = Math.abs(lineItemsSum - subtotal) <= tol;
      const subtotalPlusGctMatchesTotal =
        Math.abs(subtotal + totalGct - invoiceTotal) <= tol;
      const linesMatchTotalInclusive =
        Math.abs(lineItemsSum - invoiceTotal) <= tol;
      // Case A: standard exclusive GCT (lines == subtotal AND subtotal + gct == total)
      // Case B: GCT-inclusive line items (lines == total AND subtotal + gct == total)
      documentMathValid =
        subtotalPlusGctMatchesTotal &&
        (linesMatchSubtotal || linesMatchTotalInclusive);
    } else if (totalGct > 0) {
      const linesPlusGctMatchesTotal =
        Math.abs(lineItemsSum + totalGct - invoiceTotal) <= tol;
      const linesMatchTotalInclusive =
        Math.abs(lineItemsSum - invoiceTotal) <= tol;
      documentMathValid = linesPlusGctMatchesTotal || linesMatchTotalInclusive;
    } else {
      documentMathValid = Math.abs(lineItemsSum - invoiceTotal) <= tol;
    }
  }

  const avgCoreConfidence =
    coreConfidences.length > 0
      ? coreConfidences.reduce((a, b) => a + b, 0) / coreConfidences.length
      : 0;

  // Targeted Gemini fallback gate
  const fallbackReasons: string[] = [];
  if (normalizedItems.length === 0) {
    fallbackReasons.push('empty_line_items');
  }
  if (invoiceTotal <= 0) {
    fallbackReasons.push('missing_uninferable_total');
  }
  if (!documentMathValid || failedLineMathCount > 0) {
    fallbackReasons.push('math_reconciliation_failed');
  }
  if (
    coreConfidences.length > 0 &&
    avgCoreConfidence < BIM_V1_THRESHOLDS.FALLBACK_AVG_CONFIDENCE_MIN
  ) {
    fallbackReasons.push('low_core_confidence');
  }

  const shouldFallbackToGemini = fallbackReasons.length > 0;

  // Resolve invoice date: prefer normalizedValue.dateValue -> canonical DD/MM/YYYY parser -> header scan -> today (with needsDateReview)
  const entityDateInfo = resolveEntityDateInfo(invoiceDateEntity, fullText);
  const entityDateConfOk =
    entityDateInfo.confidence === null ||
    entityDateInfo.confidence >= BIM_V1_THRESHOLDS.INVOICE_DATE_MIN_CONFIDENCE;

  let resolvedInvoiceDate = '';
  let dateResolutionSource:
    | 'date_value'
    | 'entity'
    | 'header_text'
    | 'fallback_today' = 'entity';
  let needsDateReview = false;

  if (entityDateInfo.isoDate && entityDateConfOk) {
    resolvedInvoiceDate = entityDateInfo.isoDate;
    dateResolutionSource = entityDateInfo.fromDateValue ? 'date_value' : 'entity';
  } else {
    const headerRecovered = extractHeaderInvoiceDateFromText(fullText);
    if (headerRecovered) {
      resolvedInvoiceDate = headerRecovered;
      dateResolutionSource = 'header_text';
    } else if (entityDateInfo.isoDate) {
      resolvedInvoiceDate = entityDateInfo.isoDate;
      dateResolutionSource = entityDateInfo.fromDateValue ? 'date_value' : 'entity';
      needsDateReview = true;
    } else {
      resolvedInvoiceDate = formatTodayLocalISO();
      dateResolutionSource = 'fallback_today';
      needsDateReview = true;
    }
  }

  const dueDateInfo = resolveEntityDateInfo(dueDateEntity, fullText);
  const resolvedDueDate = dueDateInfo.isoDate || '';

  const diagnostics: DocumentAiValidationDiagnostics = {
    processorVersion,
    merchantResolutionSource: merchantResolved.source,
    dateResolutionSource,
    filteredLineGctCount,
    reconciledLineGctFallback,
    promotionalLineCount,
    ...(returnedItems.length > 0 ? { returnedLineCount: returnedItems.length } : {}),
    casePackLineCount,
    inferredTotalUsed,
    lineItemsSum,
    ...(salesTotal > 0 ? { salesTotal } : {}),
    ...(saleTotal > 0 ? { saleTotal } : {}),
    ...(returnsTotal > 0 ? { returnsTotal } : {}),
    ...(returnsSubTotal > 0 ? { returnsSubTotal } : {}),
    ...(returnsTax > 0 ? { returnsTax } : {}),
    subtotal,
    totalGct,
    invoiceTotal,
    documentMathValid,
    failedLineMathCount,
    avgCoreConfidence: Number(avgCoreConfidence.toFixed(4)),
    coreConfidenceSamples: coreConfidences.length,
    shouldFallbackToGemini,
    fallbackReasons,
  };

  const taxLabel = totalGct > 0 ? (currency === 'JMD' ? 'GCT' : 'Tax') : '';
  const taxRate =
    totalGct > 0 && subtotal > 0 ? round2((totalGct / subtotal) * 100) : 0;

  const resolvedInvoiceNumber = invoiceNumEntity
    ? getEntityRawText(invoiceNumEntity, fullText)
    : '';
  const resolvedTerms = termsEntity ? getEntityRawText(termsEntity, fullText) : '';
  const resolvedCustomerNumber = customerNumEntity
    ? getEntityRawText(customerNumEntity, fullText)
    : '';

  const headerFieldConfs: Record<string, number> = {};
  const recordHeaderConf = (
    key: string,
    ent: DocumentAiEntity | undefined,
    populated: boolean,
  ) => {
    if (
      populated &&
      ent &&
      typeof ent.confidence === 'number' &&
      Number.isFinite(ent.confidence)
    ) {
      headerFieldConfs[key] = Number(ent.confidence.toFixed(4));
    }
  };
  recordHeaderConf(
    'merchant_details/merchant_name',
    merchantEntity,
    Boolean(merchantResolved.merchantName),
  );
  recordHeaderConf(
    'invoice_details/invoice_number',
    invoiceNumEntity,
    Boolean(resolvedInvoiceNumber),
  );
  recordHeaderConf(
    'invoice_details/invoice_date',
    invoiceDateEntity,
    Boolean(resolvedInvoiceDate) && dateResolutionSource !== 'fallback_today',
  );
  recordHeaderConf(
    'delivery_details/payment_due_on',
    dueDateEntity,
    Boolean(resolvedDueDate),
  );
  recordHeaderConf('invoice_details/terms', termsEntity, Boolean(resolvedTerms));
  recordHeaderConf(
    'customer_details/customer_number',
    customerNumEntity,
    Boolean(resolvedCustomerNumber),
  );
  recordHeaderConf('totals/subtotal', subtotalEntity, subtotal > 0);
  recordHeaderConf('totals/total_gct', totalGctEntity, totalGct > 0);
  recordHeaderConf('totals/invoice_total', invoiceTotalEntity, invoiceTotal > 0);

  const lineFieldConfList: ExtractedLineItemFieldConfidences[] = rawLines.map(
    (line) => ({ ...line.fieldConfs }),
  );
  const hasAnyLineConf = lineFieldConfList.some((c) => Object.keys(c).length > 0);
  const fieldConfidences: ExtractedFieldConfidences | undefined =
    Object.keys(headerFieldConfs).length > 0 || hasAnyLineConf
      ? {
          ...(Object.keys(headerFieldConfs).length > 0
            ? { header: headerFieldConfs }
            : {}),
          ...(hasAnyLineConf ? { lineItems: lineFieldConfList } : {}),
        }
      : undefined;

  const invoiceTaxMode = resolveInvoiceTaxMode({
    items: normalizedItems,
    subtotal,
    taxAmount: totalGct,
    total: invoiceTotal,
    returnsTotal,
  });

  const invoice: NormalizedExtractedInvoice = {
    companyName: merchantResolved.merchantName,
    ...(resolvedCustomerNumber ? { accountNumber: resolvedCustomerNumber } : {}),
    invoiceNumber: resolvedInvoiceNumber,
    invoiceDate: resolvedInvoiceDate,
    creditTerms: resolvedTerms,
    dueDate: resolvedDueDate,
    currency,
    ...(subtotal > 0 ? { subtotal } : {}),
    ...(salesTotal > 0 ? { salesTotal } : {}),
    ...(saleTotal > 0 ? { saleTotal } : {}),
    ...(returnsTotal > 0 ? { returnsTotal } : {}),
    ...(returnsSubTotal > 0 ? { returnsSubTotal } : {}),
    ...(returnsTax > 0 ? { returnsTax } : {}),
    total: invoiceTotal,
    taxAmount: totalGct,
    taxLabel,
    taxRate,
    invoiceTaxMode,
    items: normalizedItems,
    ...(returnedItems.length > 0 ? { returnedItems } : {}),
    ...(inferredTotalUsed
      ? { needsTotalReview: true, inferredTotal: true, reviewFlags }
      : {}),
    ...(needsDateReview ? { needsDateReview: true } : {}),
    extractionSource: 'document_ai',
    extractionDiagnostics: diagnostics,
    ...(fieldConfidences ? { fieldConfidences } : {}),
  };

  invoice.extractionValidation = validateInvoiceExtraction(invoice);

  return {
    invoice,
    shouldFallbackToGemini,
    fallbackReasons,
    diagnostics,
  };
}

const CONFIDENCE_FIELD_LABELS: Readonly<Record<string, string>> = {
  'delivery_details/payment_due_on': 'Due Date',
  'totals/total_gct': 'GCT / Tax',
  'invoice_details/invoice_number': 'Invoice #',
  'invoice_details/terms': 'Payment Terms',
  'customer_details/customer_number': 'Account #',
  'invoice_details/invoice_date': 'Invoice Date',
  'merchant_details/merchant_name': 'Supplier Name',
  'totals/invoice_total': 'Invoice Total',
  'totals/subtotal': 'Subtotal',
  'line_item/uom': 'UOM',
  'line_item/total_amount': 'Line Total',
  'line_item/quantity': 'Quantity',
  'line_item/code': 'SKU / Code',
  'line_item/description': 'Description',
  'line_item/unit_price': 'Unit Price',
};

const CONFIDENCE_FIELD_LABELS_ZH: Readonly<Record<string, string>> = {
  'delivery_details/payment_due_on': '到期日',
  'totals/total_gct': '税额',
  'invoice_details/invoice_number': '发票号',
  'invoice_details/terms': '账期条件',
  'customer_details/customer_number': '客户账号',
  'invoice_details/invoice_date': '发票日期',
  'merchant_details/merchant_name': '供应商名称',
  'totals/invoice_total': '发票总额',
  'totals/subtotal': '小计',
  'line_item/uom': '单位',
  'line_item/total_amount': '行小计',
  'line_item/quantity': '数量',
  'line_item/code': '商品编号',
  'line_item/description': '商品名称',
  'line_item/unit_price': '单价',
};

function buildUserFriendlyLowConfidenceMessage(
  fieldKey: string,
  lang: 'en' | 'zh' = 'en',
  lineIndex?: number,
): string {
  const cleanField = String(fieldKey || '').trim();
  const lineFieldMatch = /^line_item\[(\d+)\]\.(.+)$/.exec(cleanField);
  const resolvedLineIdx =
    typeof lineIndex === 'number' && Number.isInteger(lineIndex) && lineIndex >= 0
      ? lineIndex
      : lineFieldMatch
        ? Number(lineFieldMatch[1])
        : undefined;
  const lookupKey = lineFieldMatch ? `line_item/${lineFieldMatch[2]}` : cleanField;

  if (lang === 'zh') {
    const labelZh =
      CONFIDENCE_FIELD_LABELS_ZH[lookupKey] ||
      CONFIDENCE_FIELD_LABELS[lookupKey] ||
      (lineFieldMatch ? lineFieldMatch[2] : cleanField) ||
      '该字段';
    if (resolvedLineIdx !== undefined) {
      return `第 ${resolvedLineIdx + 1} 行：请核对${labelZh} — 字迹可能较浅或不清`;
    }
    return `请核对${labelZh} — 字迹可能较浅或不清`;
  }

  const labelEn =
    CONFIDENCE_FIELD_LABELS[lookupKey] ||
    (lineFieldMatch ? lineFieldMatch[2] : cleanField) ||
    'field';
  if (resolvedLineIdx !== undefined) {
    return `Line #${resolvedLineIdx + 1}: Check ${labelEn} — print may be faint or unclear`;
  }
  if (lookupKey === 'invoice_details/invoice_number') {
    return 'Check Invoice # — digits may be faint or unclear';
  }
  return `Check ${labelEn} — print may be faint or unclear`;
}

export function formatExtractionValidationReasonMessage(
  reason: Pick<ExtractionValidationReason, 'code' | 'field' | 'lineIndex' | 'message'> | null | undefined,
  lang: 'en' | 'zh' = 'en',
): string {
  if (!reason) return '';
  if (reason.code === 'LOW_CONFIDENCE' && reason.field) {
    return buildUserFriendlyLowConfidenceMessage(
      reason.field,
      lang,
      reason.lineIndex,
    );
  }
  return String(reason.message || '');
}

function sanitizeValidationReason(
  raw: Partial<ExtractionValidationReason> | null | undefined,
): ExtractionValidationReason | null {
  if (!raw || typeof raw !== 'object') return null;
  const code = raw.code;
  if (
    code !== 'MATH_MISMATCH' &&
    code !== 'LOW_CONFIDENCE' &&
    code !== 'MISSING_TOTALS'
  ) {
    return null;
  }
  const message = String(raw.message || '').trim();
  if (!message) return null;
  const out: ExtractionValidationReason = { code, message };
  if (typeof raw.field === 'string' && raw.field.trim()) {
    out.field = raw.field.trim();
  }
  if (typeof raw.lineIndex === 'number' && Number.isInteger(raw.lineIndex) && raw.lineIndex >= 0) {
    out.lineIndex = raw.lineIndex;
  }
  if (typeof raw.expected === 'number' && Number.isFinite(raw.expected)) {
    out.expected = round2(raw.expected);
  }
  if (typeof raw.actual === 'number' && Number.isFinite(raw.actual)) {
    out.actual = round2(raw.actual);
  }
  if (typeof raw.confidence === 'number' && Number.isFinite(raw.confidence)) {
    out.confidence = Number(raw.confidence.toFixed(4));
  }
  if (typeof raw.threshold === 'number' && Number.isFinite(raw.threshold)) {
    out.threshold = Number(raw.threshold.toFixed(4));
  }
  return out;
}

/**
 * Strips any `undefined` properties recursively so ExtractionValidation is always
 * safe to serialize into Firestore (`addDoc` / `updateDoc`).
 */
export function sanitizeExtractionValidation(
  raw: unknown,
): ExtractionValidation | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const src = raw as Record<string, unknown>;
  const reasons: ExtractionValidationReason[] = Array.isArray(src.reasons)
    ? src.reasons
        .map((r) => sanitizeValidationReason(r as Partial<ExtractionValidationReason>))
        .filter((r): r is ExtractionValidationReason => r !== null)
    : [];
  const flaggedSet = new Set<string>();
  if (Array.isArray(src.flaggedFields)) {
    for (const f of src.flaggedFields) {
      const clean = String(f ?? '').trim();
      if (clean) flaggedSet.add(clean);
    }
  }
  const reviewedAt =
    typeof src.reviewedAt === 'string' && src.reviewedAt.trim()
      ? src.reviewedAt.trim()
      : src.reviewedAt === null
        ? null
        : undefined;
  const needsReview = reviewedAt ? false : Boolean(src.needsReview);
  const out: ExtractionValidation = {
    needsReview,
    reasons,
    flaggedFields: Array.from(flaggedSet),
  };
  if (typeof src.mathDelta === 'number' && Number.isFinite(src.mathDelta)) {
    out.mathDelta = round2(src.mathDelta);
  }
  if (reviewedAt !== undefined) {
    out.reviewedAt = reviewedAt;
  }
  return out;
}

export interface ValidateInvoiceExtractionOptions {
  tolerance?: number;
  thresholds?: Partial<Record<string, number>>;
  clearedFields?: string[];
  ignoreReviewed?: boolean;
}

/**
 * Centralized post-extraction invoice validator combining:
 * 1. Missing totals / empty line items (`MISSING_TOTALS`)
 * 2. Tax-exclusive & tax-inclusive totals math check (`MATH_MISMATCH`)
 * 3. Per-field Document AI confidence threshold checks (`LOW_CONFIDENCE`)
 *
 * Strictly diagnostic (never triggers Gemini fallback). Always returns a
 * Firestore-safe object with zero `undefined` properties.
 */
export function validateInvoiceExtraction(
  invoice: Record<string, unknown> | NormalizedExtractedInvoice | null | undefined,
  options?: ValidateInvoiceExtractionOptions,
): ExtractionValidation {
  const src = (invoice && typeof invoice === 'object'
    ? invoice
    : {}) as Record<string, unknown>;

  const existingValidation =
    src.extractionValidation && typeof src.extractionValidation === 'object'
      ? (src.extractionValidation as Record<string, unknown>)
      : null;
  if (
    !options?.ignoreReviewed &&
    existingValidation &&
    typeof existingValidation.reviewedAt === 'string' &&
    existingValidation.reviewedAt.trim()
  ) {
    return (
      sanitizeExtractionValidation({
        ...existingValidation,
        needsReview: false,
      }) || {
        needsReview: false,
        reasons: [],
        flaggedFields: [],
        reviewedAt: existingValidation.reviewedAt.trim(),
      }
    );
  }

  const tolerance =
    typeof options?.tolerance === 'number' &&
    Number.isFinite(options.tolerance) &&
    options.tolerance >= 0
      ? options.tolerance
      : BIM_V1_THRESHOLDS.MATH_TOLERANCE;
  const thresholds: Record<string, number> = {
    ...FIELD_CONFIDENCE_THRESHOLDS,
    ...((options?.thresholds as Record<string, number> | undefined) || {}),
  };
  const clearedSet = new Set(
    Array.isArray(options?.clearedFields)
      ? options!.clearedFields.map((f) => String(f || '').trim()).filter(Boolean)
      : [],
  );

  const reasons: ExtractionValidationReason[] = [];
  const flaggedSet = new Set<string>();

  const rawItems = Array.isArray(src.items) ? src.items : [];
  const activeItems = rawItems.filter(
    (it) => it && typeof it === 'object' && !(it as Record<string, unknown>).isReturn,
  ) as Record<string, unknown>[];

  const lineItemsSum = round2(
    activeItems.reduce((sum, it) => {
      const val = parseSafeNumber(it.totalPrice ?? it.price, 0);
      return sum + (val > 0 ? val : 0);
    }, 0),
  );
  const explicitReturnsTotal = round2(
    Math.abs(parseSafeNumber(src.returnsTotal, 0)),
  );
  const explicitReturnsSubTotal = round2(
    Math.abs(parseSafeNumber(src.returnsSubTotal, 0)),
  );
  const explicitReturnsTax = round2(
    Math.abs(parseSafeNumber(src.returnsTax, 0)),
  );
  const returnedItemsArr = Array.isArray(src.returnedItems)
    ? (src.returnedItems as Record<string, unknown>[])
    : [];
  const returnedItemsSum = round2(
    returnedItemsArr.reduce((sum, it) => {
      if (!it || typeof it !== 'object') return sum;
      const val = Math.abs(parseSafeNumber(it.totalPrice ?? it.price, 0));
      return sum + (val > 0 ? val : 0);
    }, 0),
  );
  const combinedFooterReturns =
    explicitReturnsSubTotal > 0 || explicitReturnsTax > 0
      ? round2(explicitReturnsSubTotal + explicitReturnsTax)
      : 0;
  const returnsTotal =
    explicitReturnsTotal > 0
      ? explicitReturnsTotal
      : combinedFooterReturns > 0
        ? combinedFooterReturns
        : returnedItemsSum;
  const discountAmount = round2(
    Math.abs(parseSafeNumber(src.discountAmount ?? src.discount, 0)),
  );
  const creditNoteAmount = round2(
    Math.abs(parseSafeNumber(src.creditNoteAmount ?? src.creditAmount, 0)),
  );
  const totalGct = round2(
    Math.max(0, parseSafeNumber(src.taxAmount ?? src.totalGct ?? src.tax, 0)),
  );
  const subtotal = round2(Math.max(0, parseSafeNumber(src.subtotal, 0)));
  const invoiceTotal = round2(
    Math.max(0, parseSafeNumber(src.total ?? src.invoiceTotal, 0)),
  );
  const originalTotal = round2(Math.max(0, parseSafeNumber(src.originalTotal, 0)));
  const currPrefix =
    String(src.currency || 'JMD')
      .trim()
      .toUpperCase() === 'USD'
      ? 'US$'
      : '$';

  // 1. Missing Totals / Empty Line Items
  if (activeItems.length === 0) {
    reasons.push({
      code: 'MISSING_TOTALS',
      field: 'items',
      message: 'No line items were extracted from this invoice.',
    });
    flaggedSet.add('items');
  }
  if (invoiceTotal <= 0) {
    reasons.push({
      code: 'MISSING_TOTALS',
      field: 'totals/invoice_total',
      actual: invoiceTotal,
      message: 'Invoice total is missing or zero.',
    });
    flaggedSet.add('totals/invoice_total');
  }

  // 2. Totals Reconciliation (tax-exclusive & tax-inclusive aware)
  let mathDelta: number | undefined;
  if (activeItems.length > 0 && invoiceTotal > 0 && lineItemsSum > 0) {
    const netItemsSum = round2(
      Math.max(0, lineItemsSum - returnsTotal - discountAmount),
    );
    const candidateTargets = [invoiceTotal];
    if (creditNoteAmount > 0) {
      candidateTargets.push(round2(invoiceTotal + creditNoteAmount));
      if (originalTotal > 0) candidateTargets.push(originalTotal);
    }

    const matchesTarget = (target: number): boolean => {
      const exclusiveMatch = Math.abs(netItemsSum + totalGct - target) <= tolerance;
      const inclusiveMatch =
        Math.abs(netItemsSum - target) <= tolerance ||
        (returnsTotal === 0 &&
          discountAmount === 0 &&
          Math.abs(lineItemsSum - target) <= tolerance);
      const subtotalGctMatch =
        subtotal > 0 &&
        Math.abs(subtotal + totalGct - target) <= tolerance &&
        (Math.abs(netItemsSum - subtotal) <= tolerance ||
          Math.abs(lineItemsSum - subtotal) <= tolerance ||
          Math.abs(lineItemsSum - target) <= tolerance);
      return exclusiveMatch || inclusiveMatch || subtotalGctMatch;
    };

    const reconciled = candidateTargets.some(matchesTarget);
    if (!reconciled) {
      const expectedExclusive = round2(netItemsSum + totalGct);
      const expectedInclusive = netItemsSum;
      const diffExclusive = round2(Math.abs(expectedExclusive - invoiceTotal));
      const diffInclusive = round2(Math.abs(expectedInclusive - invoiceTotal));
      const useExclusive =
        totalGct > 0 &&
        (diffExclusive <= diffInclusive ||
          (subtotal > 0 && Math.abs(netItemsSum - subtotal) <= tolerance));
      const expected = useExclusive ? expectedExclusive : expectedInclusive;
      mathDelta = round2(Math.abs(expected - invoiceTotal));
      const fmtVal = (n: number) =>
        `${currPrefix}${n.toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`;
      const label = useExclusive && totalGct > 0 ? 'Line items + GCT' : 'Line items';
      reasons.push({
        code: 'MATH_MISMATCH',
        field: 'totals/invoice_total',
        expected,
        actual: invoiceTotal,
        message: `${label} (${fmtVal(expected)}) ≠ Total (${fmtVal(invoiceTotal)})`,
      });
      flaggedSet.add('totals/invoice_total');
    }
  }

  // 3. Per-Field Confidence Checks (gracefully skipped when confidences absent / Gemini fallback)
  const fieldConfs =
    src.fieldConfidences && typeof src.fieldConfidences === 'object'
      ? (src.fieldConfidences as ExtractedFieldConfidences)
      : null;

  if (fieldConfs && fieldConfs.header && typeof fieldConfs.header === 'object') {
    for (const [fieldKey, rawConf] of Object.entries(fieldConfs.header)) {
      if (clearedSet.has(fieldKey)) continue;
      if (typeof rawConf !== 'number' || !Number.isFinite(rawConf)) continue;
      const threshold = thresholds[fieldKey];
      if (typeof threshold !== 'number' || threshold <= 0) continue;
      if (rawConf < threshold) {
        reasons.push({
          code: 'LOW_CONFIDENCE',
          field: fieldKey,
          confidence: Number(rawConf.toFixed(4)),
          threshold,
          message: buildUserFriendlyLowConfidenceMessage(fieldKey, 'en'),
        });
        flaggedSet.add(fieldKey);
      }
    }
  }

  const lineConfsArray = Array.isArray(fieldConfs?.lineItems)
    ? fieldConfs!.lineItems
    : null;
  for (let idx = 0; idx < activeItems.length; idx += 1) {
    const item = activeItems[idx];
    const perLineConfs =
      (lineConfsArray && lineConfsArray[idx]) ||
      (item.fieldConfidences && typeof item.fieldConfidences === 'object'
        ? (item.fieldConfidences as ExtractedLineItemFieldConfidences)
        : null);
    if (!perLineConfs || typeof perLineConfs !== 'object') continue;

    for (const [subKey, rawConf] of Object.entries(perLineConfs)) {
      if (typeof rawConf !== 'number' || !Number.isFinite(rawConf)) continue;
      const thresholdKey = subKey.startsWith('line_item/')
        ? subKey
        : `line_item/${subKey}`;
      const cleanSub = subKey.startsWith('line_item/')
        ? subKey.slice('line_item/'.length)
        : subKey;
      const fieldId = `line_item[${idx}].${cleanSub}`;
      if (clearedSet.has(fieldId)) continue;

      // Never flag missing SKU/codes
      if (cleanSub === 'code') {
        const codeVal = String(item.itemCode ?? item.sku ?? item.code ?? '').trim();
        if (!codeVal) continue;
      }

      const threshold = thresholds[thresholdKey];
      if (typeof threshold !== 'number' || threshold <= 0) continue;
      if (rawConf < threshold) {
        reasons.push({
          code: 'LOW_CONFIDENCE',
          field: fieldId,
          lineIndex: idx,
          confidence: Number(rawConf.toFixed(4)),
          threshold,
          message: buildUserFriendlyLowConfidenceMessage(fieldId, 'en', idx),
        });
        flaggedSet.add(fieldId);
      }
    }
  }

  const result: ExtractionValidation = {
    needsReview: reasons.length > 0,
    reasons,
    flaggedFields: Array.from(flaggedSet),
  };
  if (mathDelta !== undefined) {
    result.mathDelta = mathDelta;
  }
  return sanitizeExtractionValidation(result) || result;
}

/**
 * Normalizes any extracted invoice JSON (whether returned by Document AI bim-v1 or Gemini fallback)
 * into the exact same cross-platform shape for both Web and Mobile without ever producing NaN.
 */
export function normalizeExtractedInvoicePayload(
  raw: Record<string, unknown> | null | undefined,
  options?: { defaultCurrency?: string; extractionSource?: 'document_ai' | 'gemini_fallback' | 'gemini' },
): NormalizedExtractedInvoice {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<
    string,
    unknown
  >;
  const defaultCurrency = String(options?.defaultCurrency || 'JMD')
    .trim()
    .toUpperCase();
  const rawCurrency = String(src.currency || '').trim().toUpperCase();
  const currency = /^[A-Z]{3}$/.test(rawCurrency) ? rawCurrency : defaultCurrency;

  const rawItems = Array.isArray(src.items) ? src.items : [];
  const items: NormalizedExtractedLineItem[] = [];
  const returnedItems: NormalizedExtractedLineItem[] = [];

  const pushNormalizedReturn = (it: Record<string, unknown>) => {
    const nameEn = String(
      it.nameEn ?? it.description ?? it.name ?? '',
    ).trim();
    const nameZh = String(it.nameZh || nameEn).trim();
    const itemCode = String(it.itemCode ?? it.sku ?? it.code ?? '').trim();
    const uom = String(it.uom ?? it.unit ?? '').trim();
    const rawQty = parseFuzzyNumber(it.quantity ?? it.qty);
    const rawUnit = parseFuzzyNumber(it.unitPrice);
    const rawTotal = parseFuzzyNumber(it.totalPrice ?? it.price);
    const absUnit = rawUnit !== null ? round2(Math.abs(rawUnit)) : 0;
    const absTotal = rawTotal !== null ? round2(Math.abs(rawTotal)) : 0;
    const qtyNorm = normalizeQuantityValue({
      rawQuantity: rawQty !== null ? Math.abs(rawQty) : 1,
      unitPrice: absUnit,
      totalAmount: absTotal,
    });
    const quantity = qtyNorm.quantity;
    const unitPrice =
      absUnit > 0
        ? absUnit
        : quantity > 0 && absTotal > 0
          ? round2(absTotal / quantity)
          : 0;
    const totalPrice =
      absTotal > 0
        ? absTotal
        : quantity > 0 && unitPrice > 0
          ? round2(quantity * unitPrice)
          : 0;
    returnedItems.push({
      itemCode,
      nameEn,
      nameZh,
      quantity,
      unitPrice,
      totalPrice,
      price: totalPrice,
      ...(uom ? { uom } : {}),
      isReturn: true,
    });
  };

  if (Array.isArray(src.returnedItems)) {
    for (const rawRet of src.returnedItems) {
      if (rawRet && typeof rawRet === 'object') {
        pushNormalizedReturn(rawRet as Record<string, unknown>);
      }
    }
  }

  for (const rawItem of rawItems) {
    const it = (rawItem && typeof rawItem === 'object' ? rawItem : {}) as Record<
      string,
      unknown
    >;
    const nameEn = String(
      it.nameEn ?? it.description ?? it.name ?? '',
    ).trim();
    const nameZh = String(it.nameZh || nameEn).trim();
    const itemCode = String(
      it.itemCode ?? it.sku ?? it.code ?? '',
    ).trim();
    const uom = String(it.uom ?? it.unit ?? '').trim();

    const signedQty = parseFuzzyNumber(it.quantity ?? it.qty);
    const signedUnit = parseFuzzyNumber(it.unitPrice);
    const signedTotal = parseFuzzyNumber(it.totalPrice ?? it.price);
    const isReturnRow =
      Boolean(it.isReturn) ||
      (signedQty !== null && signedQty < 0) ||
      (signedUnit !== null && signedUnit < 0) ||
      (signedTotal !== null && signedTotal < 0) ||
      RETURN_PREFIX_DESC_RE.test(nameEn);

    if (isReturnRow) {
      pushNormalizedReturn(it);
      continue;
    }

    const isPromo =
      Boolean(it.isPromotional || it.isSample) ||
      isPromotionalText(it.totalPrice ?? it.price) ||
      isPromotionalText(it.unitPrice) ||
      (parseSafeNumber(it.totalPrice ?? it.price, 0) === 0 &&
        ZERO_SAMPLE_DESC_RE.test(`${nameEn} ${nameZh}`));

    if (isPromo) {
      const qtyNorm = normalizeQuantityValue({
        rawQuantity: it.quantity ?? it.qty,
        unitPrice: 0,
        totalAmount: 0,
      });
      items.push({
        itemCode,
        nameEn,
        nameZh,
        quantity: qtyNorm.quantity,
        unitPrice: 0,
        totalPrice: 0,
        price: 0,
        ...(uom ? { uom } : {}),
        ...(it.gctAmount !== undefined ? { gctAmount: null } : {}),
        isPromotional: true,
        isSample: true,
        mathResolved: true,
      });
      continue;
    }

    if (
      isUnpurchasedZeroCatalogRow({
        rawQuantity: it.quantity ?? it.qty,
        rawTotal: it.totalPrice ?? it.price,
        rawUnitText: it.unitPrice,
        rawTotalText: it.totalPrice ?? it.price,
        description: `${nameEn} ${nameZh}`,
        isPromotional: Boolean(it.isPromotional),
        isSample: Boolean(it.isSample),
        isReturn: Boolean(it.isReturn),
      })
    ) {
      continue;
    }

    const parsedUnit = parseSafeNumber(it.unitPrice, 0);
    const parsedTotal = parseSafeNumber(it.totalPrice ?? it.price, 0);
    const qtyNorm = normalizeQuantityValue({
      rawQuantity: it.quantity ?? it.qty,
      unitPrice: parsedUnit,
      totalAmount: parsedTotal,
    });
    let quantity = qtyNorm.quantity;
    let resolvedUom = uom;
    let displacedCaseQty: number | undefined;
    const unitPrice =
      parsedUnit > 0
        ? round2(parsedUnit)
        : quantity > 0 && parsedTotal > 0
          ? round2(parsedTotal / quantity)
          : 0;
    const totalPrice =
      parsedTotal > 0
        ? round2(parsedTotal)
        : quantity > 0 && unitPrice > 0
          ? round2(quantity * unitPrice)
          : 0;

    const parsedGct =
      it.gctAmount !== undefined && it.gctAmount !== null
        ? parseFuzzyNumber(it.gctAmount)
        : undefined;

    let mathCheck = reconcileCasePackLineMath({
      quantity,
      unitPrice,
      totalAmount: totalPrice,
      gctAmount: parsedGct ?? null,
      description: nameEn,
      isPromotional: false,
      requireDescriptionMatch: true,
    });
    if (
      !it.isCasePackPricing &&
      mathCheck.mode !== 'case_pack' &&
      !mathCheck.valid
    ) {
      const dualFixed = reconcileDualQuantityColumn({
        quantity,
        unitPrice,
        totalPrice,
        uom: resolvedUom,
        nameEn,
      });
      if (dualFixed.quantity !== quantity) {
        quantity = dualFixed.quantity;
        resolvedUom = dualFixed.uom || resolvedUom;
        displacedCaseQty = dualFixed.caseQty;
        mathCheck = reconcileCasePackLineMath({
          quantity,
          unitPrice,
          totalAmount: totalPrice,
          gctAmount: parsedGct ?? null,
          description: nameEn,
          isPromotional: false,
        });
      } else {
        mathCheck = reconcileCasePackLineMath({
          quantity,
          unitPrice,
          totalAmount: totalPrice,
          gctAmount: parsedGct ?? null,
          description: nameEn,
          isPromotional: false,
        });
      }
    }
    const isCasePack =
      Boolean(it.isCasePackPricing) || mathCheck.mode === 'case_pack';
    const casePackMultiplier =
      typeof it.casePackMultiplier === 'number'
        ? it.casePackMultiplier
        : mathCheck.casePackMultiplier;

    const resolvedLineTaxMode = resolveLineItemTaxMode({
      quantity,
      unitPrice,
      totalPrice,
      gctAmount: parsedGct ?? null,
      invoiceTaxAmount: parseSafeNumber(
        src.taxAmount ?? src.tax ?? src.gct ?? src.gst,
        0,
      ),
      existingTaxMode:
        mathCheck.mode === 'tax_inclusive' ? 'tax_inclusive' : it.taxMode,
    });

    items.push({
      itemCode,
      nameEn,
      nameZh,
      quantity,
      ...(displacedCaseQty ? { caseQty: displacedCaseQty } : {}),
      unitPrice,
      totalPrice,
      price: totalPrice,
      ...(resolvedUom ? { uom: resolvedUom } : {}),
      ...(parsedGct !== undefined ? { gctAmount: parsedGct } : {}),
      taxMode: resolvedLineTaxMode,
      ...(isCasePack
        ? {
            isCasePackPricing: true,
            casePackMultiplier: casePackMultiplier ?? null,
            mathResolved: true,
          }
        : it.mathResolved
          ? { mathResolved: true }
          : {}),
    });
  }

  const itemsSum = round2(
    items.reduce((sum, it) => sum + (Number(it.totalPrice) || 0), 0),
  );
  const rawSalesTotal = parseSafeNumber(src.salesTotal, 0);
  const rawSaleTotal = parseSafeNumber(src.saleTotal, 0);
  const rawReturnsSubTotal = Math.abs(parseSafeNumber(src.returnsSubTotal, 0));
  const rawReturnsTax = Math.abs(parseSafeNumber(src.returnsTax, 0));
  const rawReturnsTotal = Math.abs(parseSafeNumber(src.returnsTotal, 0));
  const computedReturnsSum = round2(
    returnedItems.reduce((sum, it) => sum + (Number(it.totalPrice) || 0), 0),
  );
  const combinedFooterReturns =
    rawReturnsSubTotal > 0 || rawReturnsTax > 0
      ? round2(rawReturnsSubTotal + rawReturnsTax)
      : 0;
  const returnsTotal =
    rawReturnsTotal > 0
      ? round2(rawReturnsTotal)
      : combinedFooterReturns > 0
        ? combinedFooterReturns
        : computedReturnsSum;
  const rawSubtotal = parseSafeNumber(src.subtotal, 0);
  const taxAmount = Math.max(
    0,
    round2(parseSafeNumber(src.taxAmount ?? src.tax ?? src.gct ?? src.gst, 0)),
  );
  const taxRate = Math.max(0, round2(parseSafeNumber(src.taxRate, 0)));
  let total = Math.max(0, round2(parseSafeNumber(src.total, 0)));
  let needsTotalReview = Boolean(src.needsTotalReview || src.inferredTotal);
  const reviewFlags = Array.isArray(src.reviewFlags)
    ? src.reviewFlags.map((f) => String(f))
    : [];

  const explicitTaxMode = normalizeInvoiceTaxMode(src.invoiceTaxMode);
  const hasInclusiveLines = items.some(
    (it) =>
      !it.isPromotional &&
      !it.isSample &&
      !it.isReturn &&
      it.taxMode === 'tax_inclusive',
  );
  const hasExclusiveLines = items.some(
    (it) =>
      !it.isPromotional &&
      !it.isSample &&
      !it.isReturn &&
      it.taxMode === 'tax_exclusive',
  );
  const inclusiveGctSum = round2(
    items.reduce(
      (acc, it) =>
        !it.isPromotional &&
        !it.isSample &&
        !it.isReturn &&
        it.taxMode === 'tax_inclusive' &&
        typeof it.gctAmount === 'number' &&
        it.gctAmount > 0
          ? acc + it.gctAmount
          : acc,
      0,
    ),
  );
  const linesAlreadyIncludeTax =
    explicitTaxMode === 'tax_inclusive' ||
    explicitTaxMode === 'mixed' ||
    (hasInclusiveLines &&
      (!hasExclusiveLines ||
        (taxAmount > 0 && inclusiveGctSum >= taxAmount - 0.05)));

  const effectiveNetBase =
    rawSubtotal > 0 ? rawSubtotal : Math.max(0, round2(itemsSum - returnsTotal));
  if (total <= 0 && items.length > 0 && itemsSum > 0) {
    total = linesAlreadyIncludeTax
      ? round2(Math.max(0, itemsSum - returnsTotal))
      : round2(Math.max(0, itemsSum - returnsTotal) + taxAmount);
    needsTotalReview = true;
    if (!reviewFlags.includes('inferred_total')) {
      reviewFlags.push('inferred_total');
    }
  } else if (
    !linesAlreadyIncludeTax &&
    !hasInclusiveLines &&
    taxAmount > 0 &&
    effectiveNetBase > 0 &&
    Math.abs(total - effectiveNetBase) <= 0.02
  ) {
    total = round2(effectiveNetBase + taxAmount);
  }

  const extractionSource =
    (src.extractionSource as NormalizedExtractedInvoice['extractionSource']) ||
    options?.extractionSource;

  const rawInvoiceDate = src.invoiceDate ?? src.date;
  const parsedInvoiceDate = parseInvoiceDateToISO(rawInvoiceDate);
  const invoiceDate = parsedInvoiceDate || formatTodayLocalISO();
  const needsDateReview = Boolean(src.needsDateReview) || !parsedInvoiceDate;
  const parsedDueDate = parseInvoiceDateToISO(src.dueDate) || '';

  const rawAccountNumber = String(
    src.accountNumber ?? src.customerNumber ?? '',
  ).trim();
  const fieldConfidences =
    src.fieldConfidences && typeof src.fieldConfidences === 'object'
      ? (src.fieldConfidences as ExtractedFieldConfidences)
      : undefined;

  const resolvedInvoiceTaxMode = resolveInvoiceTaxMode({
    items,
    subtotal: rawSubtotal > 0 ? round2(rawSubtotal) : 0,
    taxAmount,
    total,
    returnsTotal,
    existingInvoiceTaxMode: src.invoiceTaxMode,
  });

  const out: NormalizedExtractedInvoice = {
    companyName: String(src.companyName ?? src.supplierName ?? '').trim(),
    ...(rawAccountNumber ? { accountNumber: rawAccountNumber } : {}),
    invoiceNumber: String(src.invoiceNumber ?? '').trim(),
    invoiceDate,
    creditTerms: String(src.creditTerms ?? '').trim(),
    dueDate: parsedDueDate,
    currency,
    ...(rawSubtotal > 0 ? { subtotal: round2(rawSubtotal) } : {}),
    ...(rawSalesTotal > 0 ? { salesTotal: round2(rawSalesTotal) } : {}),
    ...(rawSaleTotal > 0 ? { saleTotal: round2(rawSaleTotal) } : {}),
    ...(returnsTotal > 0 ? { returnsTotal } : {}),
    ...(rawReturnsSubTotal > 0 ? { returnsSubTotal: round2(rawReturnsSubTotal) } : {}),
    ...(rawReturnsTax > 0 ? { returnsTax: round2(rawReturnsTax) } : {}),
    total,
    taxAmount,
    taxLabel: String(src.taxLabel ?? '').trim(),
    taxRate,
    invoiceTaxMode: resolvedInvoiceTaxMode,
    items,
    ...(returnedItems.length > 0 ? { returnedItems } : {}),
    ...(needsTotalReview
      ? {
          needsTotalReview: true,
          inferredTotal: true,
          reviewFlags,
        }
      : {}),
    ...(needsDateReview ? { needsDateReview: true } : {}),
    ...(extractionSource ? { extractionSource } : {}),
    ...(src.extractionDiagnostics &&
    typeof src.extractionDiagnostics === 'object'
      ? {
          extractionDiagnostics:
            src.extractionDiagnostics as DocumentAiValidationDiagnostics,
        }
      : {}),
    ...(fieldConfidences ? { fieldConfidences } : {}),
  };

  out.extractionValidation =
    src.extractionValidation &&
    typeof src.extractionValidation === 'object' &&
    typeof (src.extractionValidation as Record<string, unknown>).reviewedAt ===
      'string' &&
    String((src.extractionValidation as Record<string, unknown>).reviewedAt).trim()
      ? sanitizeExtractionValidation(src.extractionValidation)
      : validateInvoiceExtraction(out);

  return out;
}
