import type {
  ExtractedFieldConfidences,
  ExtractionValidation,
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

