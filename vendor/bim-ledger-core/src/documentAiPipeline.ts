export const DOCUMENT_AI_DEFAULT_PROCESSOR_NAME =
  'projects/supermarket-receipt-bot/locations/us/processors/9fe539733b0da67f';

export const DOCUMENT_AI_DEFAULT_LOCATION = 'us';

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
}

export interface DocumentAiDocumentInput {
  text?: string;
  entities?: DocumentAiEntity[];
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
  unitPrice: number;
  totalPrice: number;
  price: number;
  uom?: string;
  gctAmount?: number | null;
  isPromotional?: boolean;
  isSample?: boolean;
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
  casePackLineCount: number;
  inferredTotalUsed: boolean;
  lineItemsSum: number;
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
  invoiceNumber: string;
  invoiceDate: string;
  creditTerms: string;
  dueDate: string;
  currency: string;
  subtotal?: number;
  total: number;
  taxAmount: number;
  taxLabel: string;
  taxRate: number;
  items: NormalizedExtractedLineItem[];
  needsTotalReview?: boolean;
  needsDateReview?: boolean;
  inferredTotal?: boolean;
  reviewFlags?: string[];
  extractionSource?: 'document_ai' | 'gemini_fallback' | 'gemini';
  extractionDiagnostics?: DocumentAiValidationDiagnostics;
}

export interface CasePackMathResult {
  valid: boolean;
  mode: 'promotional' | 'standard' | 'case_pack' | 'mismatch';
  casePackMultiplier: number | null;
  diff: number;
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

  return Array.from(multipliers);
}

export function normalizeQuantityValue(params: {
  rawQuantity: unknown;
  unitPrice: number;
  totalAmount: number;
}): {
  quantity: number;
  inferredFromTotals: boolean;
  fixedDecimalDrop: boolean;
} {
  const { rawQuantity, unitPrice, totalAmount } = params;
  const parsedQty = parseFuzzyNumber(rawQuantity);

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
      Math.abs(scaled * unitPrice - totalAmount) <=
        BIM_V1_THRESHOLDS.DECIMAL_DROP_TOLERANCE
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

export function reconcileCasePackLineMath(params: {
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  description?: string;
  isPromotional?: boolean;
  requireDescriptionMatch?: boolean;
}): CasePackMathResult {
  const {
    quantity,
    unitPrice,
    totalAmount,
    description = '',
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
    const descMultipliers = extractPackMultipliersFromDescription(description);
    for (const mult of descMultipliers) {
      const diff = Math.abs(quantity * mult * unitPrice - totalAmount);
      if (diff <= BIM_V1_THRESHOLDS.MATH_TOLERANCE) {
        return {
          valid: true,
          mode: 'case_pack',
          casePackMultiplier: mult,
          diff: round2(diff),
        };
      }
    }

    if (!requireDescriptionMatch) {
      const rawMult = totalAmount / (quantity * unitPrice);
      const roundedMult = Math.round(rawMult);
      if (
        roundedMult >= BIM_V1_THRESHOLDS.CASE_PACK_MIN_MULTIPLIER &&
        roundedMult <= BIM_V1_THRESHOLDS.CASE_PACK_MAX_MULTIPLIER
      ) {
        const diff = Math.abs(quantity * roundedMult * unitPrice - totalAmount);
        if (diff <= BIM_V1_THRESHOLDS.MATH_TOLERANCE) {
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

  const mv = entity.normalizedValue?.moneyValue;
  if (mv && (mv.units !== undefined || mv.nanos !== undefined)) {
    const units = Number(mv.units || 0);
    const nanos = Number(mv.nanos || 0) / 1e9;
    const combined = units + nanos;
    if (Number.isFinite(combined)) {
      return round2(combined);
    }
  }
  if (
    typeof entity.normalizedValue?.floatValue === 'number' &&
    Number.isFinite(entity.normalizedValue.floatValue)
  ) {
    return entity.normalizedValue.floatValue;
  }
  if (
    typeof entity.normalizedValue?.integerValue === 'number' &&
    Number.isFinite(entity.normalizedValue.integerValue)
  ) {
    return entity.normalizedValue.integerValue;
  }
  if (entity.normalizedValue?.text) {
    const fromNorm = parseFuzzyNumber(entity.normalizedValue.text);
    if (fromNorm !== null) return fromNorm;
  }
  return parseFuzzyNumber(rawText);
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
    'invoice_details/due_date',
    'due_date',
  ]);
  const termsEntity = pickBestEntity(allHeaderEntities, [
    'invoice_details/payment_terms',
    'invoice_details/credit_terms',
    'payment_terms',
    'credit_terms',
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

  const subtotal = rawSubtotal !== null && rawSubtotal > 0 ? round2(rawSubtotal) : 0;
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

  // Extract raw line items first so we can check global GCT reconciliation before filtering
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
  }

  const rawLines: RawParsedLine[] = lineItemEntities.map((lineEntity) => {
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

    return {
      code: codeEnt ? getEntityRawText(codeEnt, fullText) : '',
      description: descEnt
        ? getEntityRawText(descEnt, fullText)
        : getEntityRawText(lineEntity, fullText),
      uom: uomEnt ? getEntityRawText(uomEnt, fullText) : '',
      rawQtyText: qtyEnt ? getEntityRawText(qtyEnt, fullText) : '',
      rawQtyVal: getEntityNumericValue(qtyEnt, fullText),
      rawUnitText: unitPriceEnt ? getEntityRawText(unitPriceEnt, fullText) : '',
      rawUnitVal: getEntityNumericValue(unitPriceEnt, fullText),
      rawTotalText: totalEnt ? getEntityRawText(totalEnt, fullText) : '',
      rawTotalVal: getEntityNumericValue(totalEnt, fullText),
      totalConfidence:
        totalEnt && typeof totalEnt.confidence === 'number'
          ? totalEnt.confidence
          : null,
      rawGctVal: getEntityNumericValue(gctEnt, fullText),
      gctConfidence:
        gctEnt && typeof gctEnt.confidence === 'number' ? gctEnt.confidence : 0,
    };
  });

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

  const normalizedItems: NormalizedExtractedLineItem[] = rawLines.map((line) => {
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
      unitPrice: rawUnit,
      totalAmount: rawTotal,
    });
    const quantity = qtyNorm.quantity;
    const unitPrice =
      rawUnit > 0
        ? round2(rawUnit)
        : quantity > 0 && rawTotal > 0
          ? round2(rawTotal / quantity)
          : 0;
    const totalPrice =
      rawTotal > 0
        ? round2(rawTotal)
        : quantity > 0 && unitPrice > 0
          ? round2(quantity * unitPrice)
          : 0;

    if (line.totalConfidence !== null) {
      coreConfidences.push(line.totalConfidence);
    }

    const mathCheck = reconcileCasePackLineMath({
      quantity,
      unitPrice,
      totalAmount: totalPrice,
      description: line.description,
      isPromotional: false,
    });

    const isCasePackPricing = mathCheck.mode === 'case_pack';
    if (isCasePackPricing) {
      casePackLineCount += 1;
    } else if (!mathCheck.valid && totalPrice > 0 && unitPrice > 0) {
      failedLineMathCount += 1;
    }

    return {
      itemCode: line.code,
      nameEn: line.description,
      nameZh: line.description,
      quantity,
      unitPrice,
      totalPrice,
      price: totalPrice,
      ...(line.uom ? { uom: line.uom } : {}),
      gctAmount,
      ...(isCasePackPricing
        ? {
            isCasePackPricing: true,
            casePackMultiplier: mathCheck.casePackMultiplier,
            mathResolved: true,
          }
        : {}),
    };
  });

  const lineItemsSum = round2(
    normalizedItems.reduce((sum, it) => sum + (Number(it.totalPrice) || 0), 0),
  );

  // Rule 4: Missing totals/invoice_total fallback
  let inferredTotalUsed = false;
  const reviewFlags: string[] = [];
  if (invoiceTotal <= 0 && normalizedItems.length > 0 && lineItemsSum > 0) {
    invoiceTotal = round2(lineItemsSum + (totalGct || 0));
    inferredTotalUsed = true;
    reviewFlags.push('inferred_total');
  }

  // Document-level arithmetic validation (±0.05 tolerance)
  const tol = BIM_V1_THRESHOLDS.MATH_TOLERANCE;
  let documentMathValid = false;
  if (normalizedItems.length > 0 && invoiceTotal > 0) {
    if (inferredTotalUsed) {
      documentMathValid = failedLineMathCount === 0;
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
    casePackLineCount,
    inferredTotalUsed,
    lineItemsSum,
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

  const invoice: NormalizedExtractedInvoice = {
    companyName: merchantResolved.merchantName,
    invoiceNumber: invoiceNumEntity
      ? getEntityRawText(invoiceNumEntity, fullText)
      : '',
    invoiceDate: resolvedInvoiceDate,
    creditTerms: termsEntity ? getEntityRawText(termsEntity, fullText) : '',
    dueDate: resolvedDueDate,
    currency,
    ...(subtotal > 0 ? { subtotal } : {}),
    total: invoiceTotal,
    taxAmount: totalGct,
    taxLabel,
    taxRate,
    items: normalizedItems,
    ...(inferredTotalUsed
      ? { needsTotalReview: true, inferredTotal: true, reviewFlags }
      : {}),
    ...(needsDateReview ? { needsDateReview: true } : {}),
    extractionSource: 'document_ai',
    extractionDiagnostics: diagnostics,
  };

  return {
    invoice,
    shouldFallbackToGemini,
    fallbackReasons,
    diagnostics,
  };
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
  const items: NormalizedExtractedLineItem[] = rawItems.map((rawItem) => {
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
      return {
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
      };
    }

    const parsedUnit = parseSafeNumber(it.unitPrice, 0);
    const parsedTotal = parseSafeNumber(it.totalPrice ?? it.price, 0);
    const qtyNorm = normalizeQuantityValue({
      rawQuantity: it.quantity ?? it.qty,
      unitPrice: parsedUnit,
      totalAmount: parsedTotal,
    });
    const quantity = qtyNorm.quantity;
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

    const mathCheck = reconcileCasePackLineMath({
      quantity,
      unitPrice,
      totalAmount: totalPrice,
      description: nameEn,
      isPromotional: false,
    });
    const isCasePack =
      Boolean(it.isCasePackPricing) || mathCheck.mode === 'case_pack';
    const casePackMultiplier =
      typeof it.casePackMultiplier === 'number'
        ? it.casePackMultiplier
        : mathCheck.casePackMultiplier;

    const parsedGct =
      it.gctAmount !== undefined && it.gctAmount !== null
        ? parseFuzzyNumber(it.gctAmount)
        : undefined;

    return {
      itemCode,
      nameEn,
      nameZh,
      quantity,
      unitPrice,
      totalPrice,
      price: totalPrice,
      ...(uom ? { uom } : {}),
      ...(parsedGct !== undefined ? { gctAmount: parsedGct } : {}),
      ...(isCasePack
        ? {
            isCasePackPricing: true,
            casePackMultiplier: casePackMultiplier ?? null,
            mathResolved: true,
          }
        : it.mathResolved
          ? { mathResolved: true }
          : {}),
    };
  });

  const itemsSum = round2(
    items.reduce((sum, it) => sum + (Number(it.totalPrice) || 0), 0),
  );
  const rawSubtotal = parseSafeNumber(src.subtotal, 0);
  const taxAmount = Math.max(0, round2(parseSafeNumber(src.taxAmount, 0)));
  const taxRate = Math.max(0, round2(parseSafeNumber(src.taxRate, 0)));
  let total = Math.max(0, round2(parseSafeNumber(src.total, 0)));
  let needsTotalReview = Boolean(src.needsTotalReview || src.inferredTotal);
  const reviewFlags = Array.isArray(src.reviewFlags)
    ? src.reviewFlags.map((f) => String(f))
    : [];

  if (total <= 0 && items.length > 0 && itemsSum > 0) {
    total = round2(itemsSum + taxAmount);
    needsTotalReview = true;
    if (!reviewFlags.includes('inferred_total')) {
      reviewFlags.push('inferred_total');
    }
  } else if (
    taxAmount > 0 &&
    (rawSubtotal > 0 || itemsSum > 0) &&
    Math.abs(total - (rawSubtotal > 0 ? rawSubtotal : itemsSum)) <= 0.02
  ) {
    total = round2((rawSubtotal > 0 ? rawSubtotal : itemsSum) + taxAmount);
  }

  const extractionSource =
    (src.extractionSource as NormalizedExtractedInvoice['extractionSource']) ||
    options?.extractionSource;

  const rawInvoiceDate = src.invoiceDate ?? src.date;
  const parsedInvoiceDate = parseInvoiceDateToISO(rawInvoiceDate);
  const invoiceDate = parsedInvoiceDate || formatTodayLocalISO();
  const needsDateReview = Boolean(src.needsDateReview) || !parsedInvoiceDate;
  const parsedDueDate = parseInvoiceDateToISO(src.dueDate) || '';

  return {
    companyName: String(src.companyName ?? src.supplierName ?? '').trim(),
    invoiceNumber: String(src.invoiceNumber ?? '').trim(),
    invoiceDate,
    creditTerms: String(src.creditTerms ?? '').trim(),
    dueDate: parsedDueDate,
    currency,
    ...(rawSubtotal > 0 ? { subtotal: round2(rawSubtotal) } : {}),
    total,
    taxAmount,
    taxLabel: String(src.taxLabel ?? '').trim(),
    taxRate,
    items,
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
  };
}
