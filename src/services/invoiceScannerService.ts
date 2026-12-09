import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase';

export interface ExtractedLineItem {
  itemCode: string;
  nameEn: string;
  nameZh: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface ExtractedInvoiceData {
  companyName: string;
  invoiceNumber: string;
  invoiceDate: string;
  creditTerms: string;
  dueDate: string;
  currency: string;
  total: number;
  taxAmount: number;
  taxLabel: string;
  taxRate: number;
  items: ExtractedLineItem[];
}

export interface PreparedReceiptImage {
  blob: Blob;
  base64: string;
  mimeType: string;
  previewUrl: string;
}

const OCR_LINE_ITEM_RULES =
  'CRITICAL LINE-ITEM RULES FOR WHOLESALE INVOICES (e.g. Jamaica Biscuit Co. / Excelsior, Wisynco): ' +
  '(a) Multi-column quantities (e.g. "Cases | Packs | Singles" such as "24  0  0", "5  0  0", "15  0  0", or hand-circled case counts): ALWAYS extract the leading case quantity (24, 5, 15) as quantity—NEVER default quantity to 1 when a case count is printed or circled in the Quantity column. ' +
  '(b) NEVER put the line Subtotal / extended total into unitPrice. Distinguish between per-pack Unit price, per-case unitPrice (= lineTotal / quantity when Unit is priced per individual pack inside a 12x/24x/30x case), and totalPrice (the line Subtotal such as 50688.00, 13200.00, 32868.00). Ensure quantity * unitPrice equals totalPrice (e.g. 24 * 2112.00 = 50688.00, 5 * 2640.00 = 13200.00, 15 * 2191.20 = 32868.00). ' +
  '(c) For SAMPLES, FREE, BONUS, or $0.00 promotional lines, set unitPrice: 0, totalPrice: 0, price: 0.';

const RECEIPT_OCR_PROMPT =
  'Extract the following fields from this invoice or receipt image: ' +
  '1) companyName (company or vendor name), ' +
  '2) invoiceNumber (invoice or receipt number; empty string if not shown), ' +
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

function normalizeExtractedDate(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return new Date().toISOString().slice(0, 10);
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }
  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) {
    const d = new Date(parsed);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate(),
    ).padStart(2, '0')}`;
  }
  return new Date().toISOString().slice(0, 10);
}

function normalizeOptionalDate(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }
  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) {
    const d = new Date(parsed);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate(),
    ).padStart(2, '0')}`;
  }
  return '';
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

export async function prepareReceiptImageFile(
  file: File,
  maxDimension = 1600,
): Promise<PreparedReceiptImage> {
  if (isPdfFile(file)) {
    return rasterizePdfFirstPageToPreparedImage(file, maxDimension);
  }
  const decodeUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read image file.'));
      el.src = decodeUrl;
    });

    const scale = Math.min(
      1,
      maxDimension / Math.max(img.naturalWidth || 1, img.naturalHeight || 1),
    );
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize image canvas.');
    }
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Image compression failed.'))),
        'image/jpeg',
        0.82,
      );
    });

    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    const base64 = dataUrl.split(',')[1] || '';
    const previewUrl = URL.createObjectURL(blob);
    return {
      blob,
      base64,
      mimeType: 'image/jpeg',
      previewUrl,
    };
  } finally {
    URL.revokeObjectURL(decodeUrl);
  }
}

export async function extractInvoiceFromImage(
  prepared: PreparedReceiptImage,
  defaultCurrency = 'JMD',
  signal?: AbortSignal,
  options?: { knownSuppliersHint?: string },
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
  };

  const scanCallable = httpsCallable<
    typeof requestPayload,
    {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    }
  >(functions, 'scanInvoiceWithGemini');

  let json: {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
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

  const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
  const items: ExtractedLineItem[] = rawItems.map((raw) => {
    const it = (raw || {}) as Record<string, unknown>;
    const qty = Number(it.quantity) > 0 ? Number(it.quantity) : 1;
    const totalPrice = Number(it.totalPrice ?? it.price) || 0;
    const unitPrice =
      Number(it.unitPrice) > 0
        ? Number(it.unitPrice)
        : qty > 0 && totalPrice > 0
          ? Number((totalPrice / qty).toFixed(2))
          : 0;
    return {
      itemCode: String(it.itemCode || '').trim(),
      nameEn: String(it.nameEn || '').trim(),
      nameZh: String(it.nameZh || it.nameEn || '').trim(),
      quantity: qty,
      unitPrice,
      totalPrice,
    };
  });

  const rawCurrency = String(parsed.currency || '').trim().toUpperCase();
  const currency = /^[A-Z]{3}$/.test(rawCurrency)
    ? rawCurrency
    : defaultCurrency;

  return {
    companyName: String(parsed.companyName || '').trim(),
    invoiceNumber: String(parsed.invoiceNumber || '').trim(),
    invoiceDate: normalizeExtractedDate(String(parsed.invoiceDate || '')),
    creditTerms: String(parsed.creditTerms || '').trim(),
    dueDate: normalizeOptionalDate(String(parsed.dueDate || '')),
    currency,
    total: Number(parsed.total) || 0,
    taxAmount: Number(parsed.taxAmount) || 0,
    taxLabel: String(parsed.taxLabel || '').trim(),
    taxRate: Number(parsed.taxRate) || 0,
    items,
  };
}
