import { httpsCallable } from 'firebase/functions';
import {
  formatTodayLocalISO,
  normalizeExtractedInvoicePayload,
  parseInvoiceDateToISO,
  type DocumentAiValidationDiagnostics,
  type ExtractedFieldConfidences,
  type ExtractionValidation,
  type InvoiceTaxMode,
  type LineItemTaxMode,
} from '@bim/ledger-core';
import { functions } from '../firebase';

export interface ExtractedLineItem {
  itemCode: string;
  nameEn: string;
  nameZh: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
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

export interface ExtractedInvoiceData {
  companyName: string;
  accountNumber?: string;
  invoiceNumber: string;
  invoiceDate: string;
  creditTerms: string;
  dueDate: string;
  currency: string;
  subtotal?: number;
  salesTotal?: number;
  returnsTotal?: number;
  total: number;
  taxAmount: number;
  taxLabel: string;
  taxRate: number;
  invoiceTaxMode?: InvoiceTaxMode;
  items: ExtractedLineItem[];
  returnedItems?: ExtractedLineItem[];
  needsTotalReview?: boolean;
  needsDateReview?: boolean;
  inferredTotal?: boolean;
  reviewFlags?: string[];
  extractionSource?: 'document_ai' | 'gemini_fallback' | 'gemini';
  extractionDiagnostics?: DocumentAiValidationDiagnostics;
  fieldConfidences?: ExtractedFieldConfidences;
  extractionValidation?: ExtractionValidation;
}

export interface PreparedReceiptImage {
  blob: Blob;
  base64: string;
  mimeType: string;
  previewUrl: string;
}

const OCR_LINE_ITEM_RULES =
  'CRITICAL LINE-ITEM RULES FOR WHOLESALE INVOICES (e.g. Jamaica Biscuit Co. / Excelsior, Wisynco, Confectionery & Snacks Jamaica Limited): ' +
  '(a) Multi-column quantities (e.g. "Cases | Packs | Singles" such as "24  0  0", "5  0  0", "15  0  0", or hand-circled case counts): ALWAYS extract the leading case quantity (24, 5, 15) as quantity—NEVER default quantity to 1 when a case count is printed or circled in the Quantity column. ' +
  '(b) Math-first quantity selection: Always extract the quantity column whose number satisfies quantity * unitPrice = totalPrice (within rounding). On invoices like Confectionery & Snacks Jamaica Limited where Unit Price is per single unit/pack on some lines (e.g., 4 cases × 12 = 48 units @ 55.65 = 2,671.20) and per case on other lines (e.g., 1 case @ 1,168.80 = 1,168.80), always choose the quantity that multiplies by unitPrice to equal totalPrice. ' +
  '(c) NEVER put the line Subtotal / extended total into unitPrice. Distinguish between per-pack Unit price, per-case unitPrice (= lineTotal / quantity when Unit is priced per individual pack inside a 12x/24x/30x case), and totalPrice (the line Subtotal such as 50688.00, 13200.00, 32868.00). Ensure quantity * unitPrice equals totalPrice (e.g. 24 * 2112.00 = 50688.00, 5 * 2640.00 = 13200.00, 15 * 2191.20 = 32868.00). ' +
  '(d) For SAMPLES, FREE, BONUS, or $0.00 promotional lines, set unitPrice: 0, totalPrice: 0, price: 0.';

const RECEIPT_OCR_PROMPT =
  'Extract the following fields from this invoice or receipt image: ' +
  '1) companyName (company or vendor name), ' +
  '2) accountNumber (customer/account number printed on the invoice if shown; empty string if not shown), ' +
  '3) invoiceNumber (invoice or receipt number; empty string if not shown), ' +
  '3) invoiceDate (invoice or purchase date), ' +
  '4) creditTerms (credit or payment terms as a number of days, e.g. 30, or COD / CBD; empty string if not shown), ' +
  '5) dueDate (payment due date; empty string if not shown), ' +
  '6) currency (3-letter ISO currency code printed or clearly indicated on the receipt, e.g. USD, JMD, CAD, GBP, EUR, CNY; empty string if not shown), ' +
  '7) total (final tax-inclusive grand total = subtotal + tax, NEVER the pre-tax subtotal), ' +
  '8) taxAmount (total tax amount printed on the receipt for Tax, VAT, GST, GCT, HST, or Sales Tax as a number; 0 if no tax line is printed), ' +
  '9) taxLabel (the tax label printed on the receipt such as Tax, VAT, GST, GCT, or Sales Tax; empty string if not shown), ' +
  '10) taxRate (tax percentage printed on the receipt as a number, e.g. 15 for 15%; 0 if not shown), and ' +
  '11) items (array of line items where each item has itemCode: supplier item code or SKU printed on the receipt (empty string if not shown), nameEn: original English item name, nameZh: Simplified Chinese translation of the item name, quantity: numeric case/unit quantity purchased (default 1 only if not shown), unitPrice: per-unit/per-case price as a number (0 if not shown or sample), totalPrice: line subtotal/total amount as a number, and price: same as totalPrice). ' +
  OCR_LINE_ITEM_RULES;

const RECEIPT_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    companyName: { type: 'STRING' },
    accountNumber: { type: 'STRING' },
    invoiceNumber: { type: 'STRING' },
    invoiceDate: { type: 'STRING' },
    creditTerms: { type: 'STRING' },
    dueDate: { type: 'STRING' },
    currency: { type: 'STRING' },
    total: { type: 'NUMBER' },
    taxAmount: { type: 'NUMBER' },
    taxLabel: { type: 'STRING' },
    taxRate: { type: 'NUMBER' },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          itemCode: { type: 'STRING' },
          nameEn: { type: 'STRING' },
          nameZh: { type: 'STRING' },
          quantity: { type: 'NUMBER' },
          uom: { type: 'STRING' },
          unitPrice: { type: 'NUMBER' },
          totalPrice: { type: 'NUMBER' },
          price: { type: 'NUMBER' },
        },
        required: [
          'itemCode',
          'nameEn',
          'nameZh',
          'quantity',
          'unitPrice',
          'totalPrice',
          'price',
        ],
      },
    },
  },
  required: [
    'companyName',
    'invoiceNumber',
    'invoiceDate',
    'creditTerms',
    'dueDate',
    'currency',
    'total',
    'taxAmount',
    'taxLabel',
    'taxRate',
    'items',
  ],
};

function normalizeExtractedDate(raw: string): {
  isoDate: string;
  usedFallbackToday: boolean;
} {
  const parsed = parseInvoiceDateToISO(raw);
  if (parsed) {
    return { isoDate: parsed, usedFallbackToday: false };
  }
  return { isoDate: formatTodayLocalISO(), usedFallbackToday: true };
}

function normalizeOptionalDate(raw: string): string {
  return parseInvoiceDateToISO(raw) || '';
}

export function isPdfFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  return mime === 'application/pdf' || /\.pdf$/i.test(file.name);
}

async function rasterizePdfFirstPageToPreparedImage(
  file: File,
  maxDimension = 1600,
): Promise<PreparedReceiptImage> {
  const [pdfjsLib, workerMod] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer),
  });
  const pdf = await loadingTask.promise;

  try {
    const page = await pdf.getPage(1);
    const baseViewport = page.getViewport({ scale: 1 });
    const longestSide = Math.max(
      baseViewport.width || 1,
      baseViewport.height || 1,
    );
    const scale = Math.max(1, Math.min(2.5, maxDimension / longestSide));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize PDF canvas.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      viewport,
      canvas,
    }).promise;

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('PDF rasterization failed.'))),
        'image/jpeg',
        0.88,
      );
    });

    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const base64 = dataUrl.split(',')[1] || '';
    const previewUrl = URL.createObjectURL(blob);
    return {
      blob,
      base64,
      mimeType: 'image/jpeg',
      previewUrl,
    };
  } finally {
    await loadingTask.destroy();
  }
}

async function decodeOrientedImageSource(
  blob: Blob,
): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob, {
        imageOrientation: 'from-image',
      });
      return {
        source: bitmap,
        width: bitmap.width || 1,
        height: bitmap.height || 1,
        cleanup: () => {
          try {
            bitmap.close();
          } catch {
            // ignore close errors
          }
        },
      };
    } catch {
      // Fall back to HTMLImageElement if createImageBitmap fails for this blob/browser
    }
  }

  const decodeUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read image file.'));
      el.src = decodeUrl;
    });
    return {
      source: img,
      width: img.naturalWidth || 1,
      height: img.naturalHeight || 1,
      cleanup: () => URL.revokeObjectURL(decodeUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(decodeUrl);
    throw err;
  }
}

async function exportCanvasToPreparedImage(
  canvas: HTMLCanvasElement,
  quality = 0.82,
): Promise<PreparedReceiptImage> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Image compression failed.'))),
      'image/jpeg',
      quality,
    );
  });

  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const base64 = dataUrl.split(',')[1] || '';
  const previewUrl = URL.createObjectURL(blob);
  return {
    blob,
    base64,
    mimeType: 'image/jpeg',
    previewUrl,
  };
}

export async function prepareReceiptImageFile(
  file: File,
  maxDimension = 1600,
): Promise<PreparedReceiptImage> {
  if (isPdfFile(file)) {
    return rasterizePdfFirstPageToPreparedImage(file, maxDimension);
  }
  const decoded = await decodeOrientedImageSource(file);
  try {
    const scale = Math.min(
      1,
      maxDimension / Math.max(decoded.width || 1, decoded.height || 1),
    );
    const width = Math.max(1, Math.round((decoded.width || 1) * scale));
    const height = Math.max(1, Math.round((decoded.height || 1) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize image canvas.');
    }
    ctx.drawImage(decoded.source, 0, 0, width, height);
    return await exportCanvasToPreparedImage(canvas, 0.82);
  } finally {
    decoded.cleanup();
  }
}

/**
 * Physically rotates a prepared image 90 degrees clockwise in pixel space
 * so sideways uploads are upright before calling Document AI / Gemini.
 */
export async function rotatePreparedImageClockwise90(
  prepared: PreparedReceiptImage,
  maxDimension = 1600,
): Promise<PreparedReceiptImage> {
  const decoded = await decodeOrientedImageSource(prepared.blob);
  try {
    const scale = Math.min(
      1,
      maxDimension / Math.max(decoded.width || 1, decoded.height || 1),
    );
    const drawW = Math.max(1, Math.round((decoded.width || 1) * scale));
    const drawH = Math.max(1, Math.round((decoded.height || 1) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = drawH;
    canvas.height = drawW;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize rotation canvas.');
    }
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(decoded.source, -drawW / 2, -drawH / 2, drawW, drawH);
    return await exportCanvasToPreparedImage(canvas, 0.85);
  } finally {
    decoded.cleanup();
  }
}

export async function extractInvoiceFromImage(
  prepared: PreparedReceiptImage,
  defaultCurrency = 'JMD',
  signal?: AbortSignal,
  options?: { knownSuppliersHint?: string; knownSuppliers?: string[] },
): Promise<ExtractedInvoiceData> {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const promptText = options?.knownSuppliersHint
    ? `${RECEIPT_OCR_PROMPT}${options.knownSuppliersHint}`
    : RECEIPT_OCR_PROMPT;

  const requestPayload = {
    contents: [
      {
        parts: [
          { text: promptText },
          {
            inline_data: {
              mime_type: prepared.mimeType,
              data: prepared.base64,
            },
          },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: RECEIPT_RESPONSE_SCHEMA,
      maxOutputTokens: 8192,
      temperature: 0.1,
    },
    defaultCurrency,
    ...(Array.isArray(options?.knownSuppliers) && options.knownSuppliers.length > 0
      ? { knownSuppliers: options.knownSuppliers }
      : {}),
  };

  const scanCallable = httpsCallable<
    typeof requestPayload,
    {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
      bimMeta?: {
        returnsTotal?: number;
        salesTotal?: number;
        totalGct?: number;
        subtotal?: number;
        fieldConfidences?: ExtractedFieldConfidences;
        extractionValidation?: ExtractionValidation;
      };
    }
  >(functions, 'scanInvoiceWithGemini');

  let json: {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
    bimMeta?: {
      returnsTotal?: number;
      salesTotal?: number;
      totalGct?: number;
      subtotal?: number;
      fieldConfidences?: ExtractedFieldConfidences;
      extractionValidation?: ExtractionValidation;
    };
  } | null = null;
  const maxRetries = 2;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    try {
      const result = await scanCallable(requestPayload);
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      json = result.data;
      break;
    } catch (err: unknown) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const code = String((err as { code?: string })?.code || '').toLowerCase();
      const rawMessage =
        err instanceof Error ? err.message : 'Gemini extraction failed.';
      const isTransient =
        code.includes('internal') ||
        code.includes('unavailable') ||
        code.includes('resource-exhausted') ||
        code.includes('deadline-exceeded') ||
        code.includes('network-request-failed') ||
        /internal|timeout|timed out|network|failed to fetch/i.test(rawMessage);
      if (isTransient && attempt < maxRetries) {
        const delayMs = 1500 * Math.pow(2, attempt);
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, delayMs);
          signal?.addEventListener(
            'abort',
            () => {
              clearTimeout(timer);
              resolve();
            },
            { once: true },
          );
        });
        continue;
      }
      if (isTransient) {
        const friendlyErr = new Error('Temporary server timeout — tap Retry') as Error & {
          code?: string;
          isTransientTimeout?: boolean;
        };
        friendlyErr.code = code || 'functions/internal';
        friendlyErr.isTransientTimeout = true;
        throw friendlyErr;
      }
      throw new Error(code ? `${rawMessage} (${code})` : rawMessage);
    }
  }

  if (!json) {
    throw new Error('No response from Gemini extraction service.');
  }
  const rawText =
    json?.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string }) => p?.text || '')
      .join('') || '';
  if (!rawText) {
    throw new Error('Empty extraction response from Gemini.');
  }

  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  const parsed = JSON.parse(cleaned) as Record<string, unknown>;
  const metaReturns = Number(json?.bimMeta?.returnsTotal);
  const metaSales = Number(json?.bimMeta?.salesTotal);
  const metaTax = Number(json?.bimMeta?.totalGct);
  const metaSubtotal = Number(json?.bimMeta?.subtotal);
  const parsedWithMeta: Record<string, unknown> = {
    ...parsed,
    ...(!(Number(parsed.returnsTotal) > 0) &&
    Number.isFinite(metaReturns) &&
    metaReturns > 0
      ? { returnsTotal: metaReturns }
      : {}),
    ...(!(Number(parsed.salesTotal) > 0) &&
    Number.isFinite(metaSales) &&
    metaSales > 0
      ? { salesTotal: metaSales }
      : {}),
    ...(!(Number(parsed.taxAmount ?? parsed.tax ?? parsed.gct ?? parsed.gst) > 0) &&
    Number.isFinite(metaTax) &&
    metaTax > 0
      ? { taxAmount: metaTax }
      : {}),
    ...(!(Number(parsed.subtotal) > 0) &&
    Number.isFinite(metaSubtotal) &&
    metaSubtotal > 0
      ? { subtotal: metaSubtotal }
      : {}),
    ...(!parsed.fieldConfidences &&
    json?.bimMeta?.fieldConfidences &&
    typeof json.bimMeta.fieldConfidences === 'object'
      ? { fieldConfidences: json.bimMeta.fieldConfidences }
      : {}),
    ...(!parsed.extractionValidation &&
    json?.bimMeta?.extractionValidation &&
    typeof json.bimMeta.extractionValidation === 'object'
      ? { extractionValidation: json.bimMeta.extractionValidation }
      : {}),
  };
  const normalized = normalizeExtractedInvoicePayload(parsedWithMeta, {
    defaultCurrency,
  });

  const items: ExtractedLineItem[] = normalized.items.map((it) => ({
    itemCode: it.itemCode,
    nameEn: it.nameEn,
    nameZh: it.nameZh || it.nameEn,
    quantity: it.quantity,
    unitPrice: it.unitPrice,
    totalPrice: it.totalPrice,
    ...(it.uom ? { uom: it.uom } : {}),
    ...(it.gctAmount !== undefined ? { gctAmount: it.gctAmount } : {}),
    ...(it.taxMode ? { taxMode: it.taxMode } : {}),
    ...(it.isPromotional ? { isPromotional: true } : {}),
    ...(it.isSample ? { isSample: true } : {}),
    ...(it.isCasePackPricing
      ? {
          isCasePackPricing: true,
          casePackMultiplier: it.casePackMultiplier ?? null,
        }
      : {}),
    ...(it.mathResolved ? { mathResolved: true } : {}),
  }));

  const returnedItems: ExtractedLineItem[] | undefined = Array.isArray(
    normalized.returnedItems,
  )
    ? normalized.returnedItems.map((it) => ({
        itemCode: it.itemCode,
        nameEn: it.nameEn,
        nameZh: it.nameZh || it.nameEn,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        totalPrice: it.totalPrice,
        ...(it.uom ? { uom: it.uom } : {}),
        isReturn: true,
      }))
    : undefined;

  const resolvedDate = normalizeExtractedDate(normalized.invoiceDate);
  const needsDateReview =
    Boolean(normalized.needsDateReview) || resolvedDate.usedFallbackToday;

  return {
    companyName: normalized.companyName,
    ...(normalized.accountNumber
      ? { accountNumber: normalized.accountNumber }
      : {}),
    invoiceNumber: normalized.invoiceNumber,
    invoiceDate: resolvedDate.isoDate,
    creditTerms: normalized.creditTerms,
    dueDate: normalizeOptionalDate(normalized.dueDate),
    currency: normalized.currency,
    ...(normalized.subtotal !== undefined
      ? { subtotal: normalized.subtotal }
      : {}),
    ...(normalized.salesTotal !== undefined
      ? { salesTotal: normalized.salesTotal }
      : {}),
    ...(normalized.returnsTotal !== undefined
      ? { returnsTotal: normalized.returnsTotal }
      : {}),
    total: normalized.total,
    taxAmount: normalized.taxAmount,
    taxLabel: normalized.taxLabel,
    taxRate: normalized.taxRate,
    ...(normalized.invoiceTaxMode
      ? { invoiceTaxMode: normalized.invoiceTaxMode }
      : {}),
    items,
    ...(returnedItems && returnedItems.length > 0 ? { returnedItems } : {}),
    ...(normalized.needsTotalReview
      ? {
          needsTotalReview: true,
          inferredTotal: true,
          reviewFlags: normalized.reviewFlags,
        }
      : {}),
    ...(needsDateReview ? { needsDateReview: true } : {}),
    ...(normalized.extractionSource
      ? { extractionSource: normalized.extractionSource }
      : {}),
    ...(normalized.extractionDiagnostics
      ? { extractionDiagnostics: normalized.extractionDiagnostics }
      : {}),
    ...(normalized.fieldConfidences
      ? { fieldConfidences: normalized.fieldConfidences }
      : {}),
    ...(normalized.extractionValidation
      ? { extractionValidation: normalized.extractionValidation }
      : {}),
  };
}
