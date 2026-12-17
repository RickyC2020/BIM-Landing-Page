import { useCallback, useEffect, useMemo, useRef, useState, type WheelEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  FileEdit,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  RotateCw,
  ScanLine,
  Trash2,
  TrendingUp,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { translations, type Language } from '../i18n/translations';
import { formatFriendlyErrorMessage } from '../utils/friendlyErrors';
import {
  extractInvoiceFromImage,
  isPdfFile,
  prepareReceiptImageFile,
  rotatePreparedImageClockwise90,
  type PreparedReceiptImage,
} from '../services/invoiceScannerService';
import {
  applyExtractionMemory,
  buildKnownSuppliersPromptHint,
  loadExtractionRules,
} from '../services/extractionMemoryService';
import {
  incrementScanUsage,
  isImmediatePaymentTerms,
  resolveCreditDays,
  saveScannedInvoiceWithImage,
  type InvoiceLineItem,
  type InvoiceRecord,
  type SupplierProfileRecord,
} from '../services/portalService';
import {
  formatTodayLocalISO,
  getSavedSupplierAccountNumber,
  matchSupplierProfileByName,
  parseInvoiceDateToISO,
  reconcileDualQuantityColumn,
  resolveCasePackUnitSync,
  validateInvoiceExtraction,
  type ExtractedFieldConfidences,
  type ExtractionValidation,
} from '@bim/ledger-core';
import { SupplierCombobox } from './SupplierCombobox';
import {
  evaluatePreSavePriceChecks,
  type PreSavePriceCheckResult,
} from '../utils/priceCheck';

export const MAX_BATCH_SIZE = 10;

export interface BatchUploadModalProps {
  files: File[];
  initialNotice?: string | null;
  ownerUid: string;
  defaultCurrency: string;
  existingSuppliers: SupplierProfileRecord[];
  allInvoices: InvoiceRecord[];
  remainingScans: number;
  lang: Language;
  onClose: () => void;
  onScanConsumed: () => void;
  onSaved: (
    created: InvoiceRecord,
    createdSupplier?: SupplierProfileRecord,
  ) => void;
}

type BatchItemStatus =
  | 'staged'
  | 'queued'
  | 'scanning'
  | 'ready'
  | 'failed'
  | 'quota_paused'
  | 'saved';

type EditableBatchLineItem = InvoiceLineItem & { _uid?: string };

function makeBatchLineItemUid(suffix?: number): string {
  return `item-${Date.now()}-${suffix ?? 0}-${Math.random().toString(36).slice(2, 7)}`;
}

interface BatchQueueItem {
  id: string;
  file: File;
  status: BatchItemStatus;
  prepared: PreparedReceiptImage | null;
  rotation: number;
  errorMsg: string | null;
  scanConsumed: boolean;
  supplier: string;
  accountNumber: string;
  accountNumberEdited?: boolean;
  invoiceNumber: string;
  date: string;
  creditTerms: string;
  customCreditDays: string;
  dueDate: string;
  currency: string;
  items: EditableBatchLineItem[];
  returnedItems?: InvoiceLineItem[];
  returnsTotal?: number;
  taxAmount: string;
  invoiceTaxMode?: 'tax_inclusive' | 'tax_exclusive' | 'mixed' | 'tax_exempt';
  creditNoteAmount: string;
  grossTotal: number;
  total: string;
  isDuplicate: boolean;
  hasPriceSpike: boolean;
  priceSpikePercent: number;
  hasDiscrepancy: boolean;
  fieldConfidences?: ExtractedFieldConfidences;
  clearedValidationFields?: string[];
  extractionValidation?: ExtractionValidation;
}

const PRESET_CREDIT_TERMS = [
  'COD',
  'CBD',
  '7 Days',
  '14 Days',
  '21 Days',
  '30 Days',
  '45 Days',
  '60 Days',
] as const;

const PLACEHOLDER_INVOICE_NO_SET = new Set([
  '',
  '-',
  '—',
  'none',
  'n/a',
  'na',
  'null',
  'undefined',
]);

function isPlaceholderInvoiceNo(val: string | undefined | null): boolean {
  return PLACEHOLDER_INVOICE_NO_SET.has(String(val || '').trim().toLowerCase());
}

function normalizeSupplierKey(val: string): string {
  return String(val || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function parseCreditTermsSelection(rawTerms: string): {
  selectedTerm: string;
  customDays: string;
} {
  const clean = String(rawTerms || '').trim();
  if (!clean) return { selectedTerm: 'COD', customDays: '' };
  if (isImmediatePaymentTerms(clean)) {
    return {
      selectedTerm: /cbd|cash before delivery/i.test(clean) ? 'CBD' : 'COD',
      customDays: '',
    };
  }
  const days = resolveCreditDays(clean);
  if (days !== null) {
    const presetMatch = PRESET_CREDIT_TERMS.find((p) => p === `${days} Days`);
    if (presetMatch) return { selectedTerm: presetMatch, customDays: '' };
    return { selectedTerm: 'Custom', customDays: String(days) };
  }
  return { selectedTerm: 'COD', customDays: '' };
}

function computeAutoDueDate(invoiceDateStr: string, termsStr: string): string {
  if (isImmediatePaymentTerms(termsStr)) return '';
  const clean = String(invoiceDateStr || '').trim();
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  const days = resolveCreditDays(termsStr);
  if (days === null) return '';
  const due = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days);
  return `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(
    due.getDate(),
  ).padStart(2, '0')}`;
}

function getEffectiveCreditTerms(item: Pick<BatchQueueItem, 'creditTerms' | 'customCreditDays'>): string {
  if (item.creditTerms === 'Custom') {
    return item.customCreditDays.trim() ? `${item.customCreditDays.trim()} Days` : '';
  }
  return item.creditTerms;
}

function createEmptyQueueItem(file: File, defaultCurrency: string, idx: number): BatchQueueItem {
  return {
    id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
    file,
    status: 'staged',
    prepared: null,
    rotation: 0,
    errorMsg: null,
    scanConsumed: false,
    supplier: '',
    accountNumber: '',
    accountNumberEdited: false,
    invoiceNumber: '',
    date: new Date().toISOString().slice(0, 10),
    creditTerms: 'COD',
    customCreditDays: '',
    dueDate: '',
    currency: defaultCurrency || 'JMD',
    items: [],
    taxAmount: '0.00',
    creditNoteAmount: '0.00',
    grossTotal: 0,
    total: '0.00',
    isDuplicate: false,
    hasPriceSpike: false,
    priceSpikePercent: 0,
    hasDiscrepancy: false,
  };
}

export function BatchUploadModal({
  files,
  initialNotice = null,
  ownerUid,
  defaultCurrency,
  existingSuppliers,
  allInvoices,
  remainingScans,
  lang,
  onClose,
  onScanConsumed,
  onSaved,
}: BatchUploadModalProps) {
  const b = translations[lang].batchUpload;
  const l = translations[lang].portalLedger;

  const [queue, setQueue] = useState<BatchQueueItem[]>([]);
  const [phase, setPhase] = useState<'staging' | 'review'>('staging');
  const [uploadMethod, setUploadMethod] = useState<'auto' | 'manual' | null>(null);
  const [qualityConfirmed, setQualityConfirmed] = useState<boolean | null>(null);
  const [previewZoom, setPreviewZoom] = useState(1);
  const [previewPan, setPreviewPan] = useState({ x: 0, y: 0 });
  const [isPanningPreview, setIsPanningPreview] = useState(false);
  const panDragStartRef = useRef<{
    x: number;
    y: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isProcessingQueue, setIsProcessingQueue] = useState(false);
  const [isSavingAll, setIsSavingAll] = useState(false);
  const [saveProgress, setSaveProgress] = useState<{ current: number; total: number } | null>(
    null,
  );
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [batchNotice, setBatchNotice] = useState<string | null>(initialNotice);
  const [priceCheckPrompt, setPriceCheckPrompt] = useState<{
    itemId: string;
    supplier: string;
    result: PreSavePriceCheckResult;
  } | null>(null);
  const [rotatingItemId, setRotatingItemId] = useState<string | null>(null);
  const [rotatedAfterScanById, setRotatedAfterScanById] = useState<Record<string, boolean>>({});

  const savedSupplierPool = useMemo(
    () => [
      ...existingSuppliers.map((s) => s.name),
      ...allInvoices.map((inv) => inv.supplier),
    ],
    [existingSuppliers, allInvoices],
  );

  const addFilesInputRef = useRef<HTMLInputElement | null>(null);
  const replaceFileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const scansRemainingRef = useRef(remainingScans);
  const queueRef = useRef<BatchQueueItem[]>([]);
  queueRef.current = queue;

  useEffect(() => {
    scansRemainingRef.current = remainingScans;
  }, [remainingScans]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      queueRef.current.forEach((item) => {
        if (item.prepared?.previewUrl) {
          URL.revokeObjectURL(item.prepared.previewUrl);
        }
      });
    };
  }, []);

  const evaluateItemFlags = useCallback(
    (
      item: BatchQueueItem,
      priorItemsInQueue: BatchQueueItem[],
    ): Pick<
      BatchQueueItem,
      'isDuplicate' | 'hasPriceSpike' | 'priceSpikePercent' | 'hasDiscrepancy'
    > => {
      const normSup = normalizeSupplierKey(item.supplier);
      const normInv = item.invoiceNumber.trim().toLowerCase();
      let isDuplicate = false;
      if (normSup && !isPlaceholderInvoiceNo(normInv)) {
        const dupInStore = allInvoices.some(
          (inv) =>
            normalizeSupplierKey(inv.supplier) === normSup &&
            String(inv.invoiceNumber || '').trim().toLowerCase() === normInv,
        );
        const dupInBatch = priorItemsInQueue.some(
          (prev) =>
            prev.id !== item.id &&
            normalizeSupplierKey(prev.supplier) === normSup &&
            prev.invoiceNumber.trim().toLowerCase() === normInv,
        );
        isDuplicate = dupInStore || dupInBatch;
      }

      const matchedSup = existingSuppliers.find(
        (s) => normalizeSupplierKey(s.name) === normSup,
      );
      const parsedTax = Number(item.taxAmount) || 0;
      const parsedTotal = Math.max(
        item.grossTotal,
        (Number(item.total) || 0) + (Number(item.creditNoteAmount) || 0),
      );
      const check = evaluatePreSavePriceChecks({
        supplier: item.supplier.trim(),
        currency: item.currency.trim().toUpperCase() || defaultCurrency || 'JMD',
        items: item.items,
        invoiceTotal: parsedTotal,
        taxAmount: parsedTax,
        creditNoteAmount: Math.max(0, Number(item.creditNoteAmount) || 0),
        returnsTotal: Number(item.returnsTotal) || 0,
        existingInvoices: allInvoices,
        supplierSkuAliases: matchedSup?.skuAliases,
        lang,
      });

      const hasPriceSpike = check.issues.some((i) => i.priceSpike);
      const priceSpikePercent = check.issues.reduce(
        (max, i) => Math.max(max, Number(i.spikePercent) || 0),
        0,
      );
      const hasDiscrepancy =
        check.issues.some((i) => i.lineTotalAsUnitPrice || i.mathMismatch) ||
        Boolean(check.subtotalWarning);

      return { isDuplicate, hasPriceSpike, priceSpikePercent, hasDiscrepancy };
    },
    [allInvoices, defaultCurrency, existingSuppliers, lang],
  );

  const processQueuedItems = useCallback(
    async (targetIds?: Set<string>) => {
      if (isProcessingQueue) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsProcessingQueue(true);
      setGlobalError(null);

      try {
        const rules = await loadExtractionRules(ownerUid).catch(() => null);
        if (controller.signal.aborted || !mountedRef.current) return;
        const knownSuppliersHint = buildKnownSuppliersPromptHint(
          existingSuppliers,
          rules,
        );

        const snapshot = [...queueRef.current];
        for (let i = 0; i < snapshot.length; i += 1) {
          if (controller.signal.aborted || !mountedRef.current) break;
          const current = queueRef.current.find((it) => it.id === snapshot[i].id);
          if (!current) continue;
          if (targetIds && !targetIds.has(current.id)) continue;
          if (
            current.status !== 'queued' &&
            current.status !== 'failed' &&
            current.status !== 'quota_paused'
          ) {
            continue;
          }

          let prep = current.prepared;
          if (!prep) {
            try {
              prep = await prepareReceiptImageFile(current.file);
              if (controller.signal.aborted || !mountedRef.current) {
                URL.revokeObjectURL(prep.previewUrl);
                break;
              }
              setQueue((prev) =>
                prev.map((it) =>
                  it.id === current.id ? { ...it, prepared: prep } : it,
                ),
              );
            } catch {
              setQueue((prev) =>
                prev.map((it) =>
                  it.id === current.id
                    ? {
                        ...it,
                        status: 'failed',
                        errorMsg:
                          lang === 'zh'
                            ? '无法读取文件，请检查格式。'
                            : 'Could not read file.',
                      }
                    : it,
                ),
              );
              continue;
            }
          }

          if (scansRemainingRef.current <= 0) {
            setQueue((prev) =>
              prev.map((it) =>
                it.id === current.id
                  ? {
                      ...it,
                      status: 'quota_paused',
                      prepared: prep,
                      errorMsg: null,
                    }
                  : it,
              ),
            );
            continue;
          }

          setQueue((prev) =>
            prev.map((it) =>
              it.id === current.id
                ? { ...it, status: 'scanning', errorMsg: null, prepared: prep }
                : it,
            ),
          );

          try {
            const rawExtracted = await extractInvoiceFromImage(
              prep,
              defaultCurrency || 'JMD',
              controller.signal,
              {
                knownSuppliersHint,
                knownSuppliers: existingSuppliers.map((s) => s.name).filter(Boolean),
              },
            );
            if (controller.signal.aborted || !mountedRef.current) break;

            const extracted = applyExtractionMemory(rawExtracted, rules);
            const nextDate =
              parseInvoiceDateToISO(extracted.invoiceDate) ||
              formatTodayLocalISO();
            const parsedTerms = parseCreditTermsSelection(
              String(extracted.creditTerms || ''),
            );
            const nextTermsStr =
              parsedTerms.selectedTerm === 'Custom'
                ? parsedTerms.customDays
                  ? `${parsedTerms.customDays} Days`
                  : ''
                : parsedTerms.selectedTerm;
            const mappedItems: EditableBatchLineItem[] = extracted.items.map((rawIt, idx) => {
              const it = reconcileDualQuantityColumn(rawIt);
              const caseSync = resolveCasePackUnitSync({
                description: `${it.nameEn || ''} ${it.nameZh || ''}`.trim(),
                quantity: Number(it.quantity) || 0,
                unitPrice: Number(it.unitPrice) || 0,
                totalPrice: Number(it.totalPrice) || 0,
                isCasePackPricing: Boolean(it.isCasePackPricing),
                casePackMultiplier:
                  typeof it.casePackMultiplier === 'number'
                    ? it.casePackMultiplier
                    : null,
                allowCasePriceSplit: false,
              });
              const isExpanded =
                caseSync.applicable && caseSync.mode === 'expand_case_qty';
              return {
                _uid: makeBatchLineItemUid(idx),
                ...(it.itemCode ? { itemCode: it.itemCode } : {}),
                nameEn: it.nameEn,
                nameZh: it.nameZh || it.nameEn,
                quantity: isExpanded ? caseSync.quantity : it.quantity,
                unitPrice: isExpanded ? caseSync.unitPrice : it.unitPrice,
                totalPrice: isExpanded ? caseSync.totalPrice : it.totalPrice,
                ...(it.uom ? { uom: it.uom } : {}),
                ...(it.gctAmount !== undefined ? { gctAmount: it.gctAmount } : {}),
                ...(it.taxMode ? { taxMode: it.taxMode } : {}),
                ...(it.isPromotional ? { isPromotional: true } : {}),
                ...(it.isSample ? { isSample: true } : {}),
                ...(!isExpanded && it.isCasePackPricing
                  ? {
                      isCasePackPricing: true,
                      casePackMultiplier: it.casePackMultiplier ?? null,
                    }
                  : {}),
                ...(it.mathResolved || isExpanded ? { mathResolved: true } : {}),
              };
            });
            const ocrTotal = Math.max(0, Number(extracted.total) || 0);

            if (!current.scanConsumed) {
              scansRemainingRef.current = Math.max(0, scansRemainingRef.current - 1);
              void incrementScanUsage(ownerUid).catch(() => {});
              onScanConsumed();
            }

            setQueue((prev) => {
              const idx = prev.findIndex((it) => it.id === current.id);
              const prior = idx > 0 ? prev.slice(0, idx) : [];
              return prev.map((it) => {
                if (it.id !== current.id) return it;
                const updated: BatchQueueItem = {
                  ...it,
                  status: 'ready',
                  prepared: prep,
                  scanConsumed: true,
                  errorMsg: null,
                  supplier: extracted.companyName || '',
                  accountNumber:
                    String(extracted.accountNumber || '').trim() ||
                    getSavedSupplierAccountNumber(
                      matchSupplierProfileByName(
                        extracted.companyName || '',
                        existingSuppliers,
                      ),
                    ),
                  accountNumberEdited: false,
                  invoiceNumber: extracted.invoiceNumber || '',
                  date: nextDate,
                  creditTerms: parsedTerms.selectedTerm,
                  customCreditDays: parsedTerms.customDays,
                  dueDate: computeAutoDueDate(nextDate, nextTermsStr),
                  currency: extracted.currency || defaultCurrency || 'JMD',
                  items: mappedItems,
                  returnedItems: Array.isArray(extracted.returnedItems)
                    ? extracted.returnedItems.map((ret) => ({
                        ...(ret.itemCode ? { itemCode: ret.itemCode } : {}),
                        nameEn: ret.nameEn,
                        nameZh: ret.nameZh || ret.nameEn,
                        quantity: ret.quantity,
                        unitPrice: ret.unitPrice,
                        totalPrice: ret.totalPrice,
                      }))
                    : undefined,
                  returnsTotal: Math.max(0, Number(extracted.returnsTotal) || 0),
                  taxAmount: String((extracted.taxAmount || 0).toFixed(2)),
                  ...(extracted.invoiceTaxMode
                    ? { invoiceTaxMode: extracted.invoiceTaxMode }
                    : {}),
                  creditNoteAmount: '0.00',
                  grossTotal: ocrTotal,
                  total: ocrTotal.toFixed(2),
                  ...(extracted.fieldConfidences
                    ? { fieldConfidences: extracted.fieldConfidences }
                    : {}),
                  clearedValidationFields: [],
                  ...(extracted.extractionValidation
                    ? { extractionValidation: extracted.extractionValidation }
                    : {}),
                };
                const flags = evaluateItemFlags(updated, prior);
                return {
                  ...updated,
                  ...flags,
                  hasDiscrepancy:
                    flags.hasDiscrepancy ||
                    Boolean(extracted.needsTotalReview) ||
                    Boolean(extracted.needsDateReview) ||
                    Boolean(extracted.extractionValidation?.needsReview),
                };
              });
            });
          } catch (err) {
            if (controller.signal.aborted || !mountedRef.current) break;
            const rawMsg = err instanceof Error ? err.message : '';
            const isTransientTimeout =
              Boolean((err as { isTransientTimeout?: boolean })?.isTransientTimeout) ||
              /functions\/internal|internal\s*\[0\]|temporary server timeout|deadline-exceeded|unavailable|timed out|timeout/i.test(
                rawMsg,
              );
            const msg = isTransientTimeout
              ? lang === 'zh'
                ? '服务器暂时超时，请点击重试'
                : 'Temporary server timeout — tap Retry'
              : rawMsg
                ? rawMsg
                : lang === 'zh'
                  ? '自动扫描失败，可重试或手动录入。'
                  : 'Auto-scan failed. Retry or enter manually.';
            setQueue((prev) =>
              prev.map((it) =>
                it.id === current.id
                  ? { ...it, status: 'failed', prepared: prep, errorMsg: msg }
                  : it,
              ),
            );
          }
        }
      } finally {
        if (mountedRef.current) {
          setIsProcessingQueue(false);
        }
      }
    },
    [
      defaultCurrency,
      evaluateItemFlags,
      existingSuppliers,
      isProcessingQueue,
      lang,
      onScanConsumed,
      ownerUid,
    ],
  );

  const prepareStagedPreviews = useCallback(async (itemsToPrep: BatchQueueItem[]) => {
    for (const item of itemsToPrep) {
      if (!mountedRef.current || item.prepared) continue;
      try {
        const prep = await prepareReceiptImageFile(item.file);
        if (!mountedRef.current) {
          URL.revokeObjectURL(prep.previewUrl);
          return;
        }
        setQueue((prev) =>
          prev.map((it) => (it.id === item.id ? { ...it, prepared: prep } : it)),
        );
      } catch {
        if (!mountedRef.current) return;
        setQueue((prev) =>
          prev.map((it) =>
            it.id === item.id
              ? {
                  ...it,
                  status: 'failed',
                  errorMsg:
                    lang === 'zh'
                      ? '无法读取文件，请检查格式。'
                      : 'Could not read file.',
                }
              : it,
          ),
        );
      }
    }
  }, [lang]);

  // Initialize queue in staging phase when files prop changes (no immediate OCR)
  useEffect(() => {
    if (!files || files.length === 0) return;
    const cappedFiles = files.slice(0, MAX_BATCH_SIZE);
    const initial = cappedFiles.map((f, idx) =>
      createEmptyQueueItem(f, defaultCurrency || 'JMD', idx),
    );
    queueRef.current = initial;
    setQueue(initial);
    setPhase('staging');
    setUploadMethod(null);
    setQualityConfirmed(null);
    setPreviewZoom(1);
    setPreviewPan({ x: 0, y: 0 });
    setIsPanningPreview(false);
    panDragStartRef.current = null;
    setSelectedId(initial[0]?.id ?? null);
    setGlobalError(null);
    setBatchNotice(
      initialNotice ||
        (files.length > MAX_BATCH_SIZE ? b.batchCapNotice : null),
    );
    setPriceCheckPrompt(null);
    void prepareStagedPreviews(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files]);

  useEffect(() => {
    setPreviewZoom(1);
    setPreviewPan({ x: 0, y: 0 });
    setIsPanningPreview(false);
    panDragStartRef.current = null;
  }, [selectedId]);

  const handleStartBatchAutoScan = () => {
    if (phase === 'staging' && qualityConfirmed !== true) return;
    const updated = queueRef.current.map((it) =>
      !it.scanConsumed && it.status !== 'saved' && it.status !== 'scanning'
        ? { ...it, status: 'queued' as const }
        : it,
    );
    queueRef.current = updated;
    setQueue(updated);
    setUploadMethod('auto');
    setPhase('review');
    void processQueuedItems();
  };

  const handleStartBatchManualEntry = () => {
    if (phase === 'staging' && qualityConfirmed !== true) return;
    const updated = queueRef.current.map((it) =>
      it.status === 'staged' ||
      it.status === 'quota_paused' ||
      it.status === 'queued' ||
      it.status === 'failed'
        ? { ...it, status: 'ready' as const, errorMsg: null }
        : it,
    );
    queueRef.current = updated;
    setQueue(updated);
    setUploadMethod('manual');
    setPhase('review');
  };

  const resetZoomAndPan = () => {
    setPreviewZoom(1);
    setPreviewPan({ x: 0, y: 0 });
    setIsPanningPreview(false);
    panDragStartRef.current = null;
  };

  const handleZoomOut = () => {
    setPreviewZoom((prev) => {
      const next = Math.max(1, +(prev - 0.25).toFixed(2));
      if (next <= 1) {
        setPreviewPan({ x: 0, y: 0 });
        setIsPanningPreview(false);
      }
      return next;
    });
  };

  const handleZoomIn = () => {
    setPreviewZoom((prev) => Math.min(2.5, +(prev + 0.25).toFixed(2)));
  };

  const handlePreviewWheel = (e: WheelEvent<HTMLDivElement>) => {
    if (!selectedItem?.prepared?.previewUrl) return;
    e.preventDefault();
    if (e.deltaY < 0) {
      handleZoomIn();
    } else if (e.deltaY > 0) {
      handleZoomOut();
    }
  };

  const selectedItem = useMemo(
    () => queue.find((it) => it.id === selectedId) ?? queue[0] ?? null,
    [queue, selectedId],
  );

  const readyItems = useMemo(
    () => queue.filter((it) => it.status === 'ready'),
    [queue],
  );
  const savedCount = useMemo(
    () => queue.filter((it) => it.status === 'saved').length,
    [queue],
  );
  const quotaPausedCount = useMemo(
    () => queue.filter((it) => it.status === 'quota_paused').length,
    [queue],
  );

  const updateSelectedItem = (
    updater: (item: BatchQueueItem) => BatchQueueItem,
  ) => {
    if (!selectedItem) return;
    setQueue((prev) => {
      const idx = prev.findIndex((it) => it.id === selectedItem.id);
      const prior = idx > 0 ? prev.slice(0, idx) : [];
      return prev.map((it) => {
        if (it.id !== selectedItem.id) return it;
        const next = updater(it);
        const flags = evaluateItemFlags(next, prior);
        return { ...next, ...flags };
      });
    });
  };

  const handleSelectedItemLineChange = (
    lineIdx: number,
    field: 'itemCode' | 'nameEn' | 'quantity' | 'unitPrice' | 'totalPrice',
    value: string,
  ) => {
    updateSelectedItem((item) => {
      const nextItems = item.items.map((line, i) => {
        if (i !== lineIdx) return line;
        if (field === 'nameEn') return { ...line, nameEn: value, nameZh: line.nameZh || value };
        if (field === 'itemCode') return { ...line, itemCode: value };
        const num = Number(value) || 0;
        const updated = { ...line, [field]: num };
        if (field === 'quantity' || field === 'unitPrice') {
          updated.totalPrice = +(updated.quantity * updated.unitPrice).toFixed(2);
        }
        return updated;
      });
      const itemsSubtotal = nextItems.reduce(
        (sum, li) => sum + (Number(li.totalPrice) || 0),
        0,
      );
      const hasInclusiveLines = nextItems.some((li) => li.taxMode === 'tax_inclusive');
      const hasExclusiveLines = nextItems.some((li) => li.taxMode === 'tax_exclusive');
      const isTaxAlreadyEmbedded =
        item.invoiceTaxMode === 'tax_inclusive' ||
        item.invoiceTaxMode === 'mixed' ||
        (hasInclusiveLines && !hasExclusiveLines);
      const parsedTax = isTaxAlreadyEmbedded ? 0 : Number(item.taxAmount) || 0;
      const cleanReturns = Math.abs(Number(item.returnsTotal) || 0);
      const nextGross = Math.max(
        0,
        Number((itemsSubtotal - cleanReturns + parsedTax).toFixed(2)),
      );
      const parsedCredit = Math.max(0, Number(item.creditNoteAmount) || 0);
      return {
        ...item,
        items: nextItems,
        grossTotal: nextGross,
        total: Math.max(0, nextGross - parsedCredit).toFixed(2),
      };
    });
  };

  const handleAddFiles = (newFiles: File[]) => {
    if (newFiles.length === 0) return;
    const availableSlots = Math.max(0, MAX_BATCH_SIZE - queue.length);
    if (availableSlots <= 0) {
      setBatchNotice(b.batchCapNotice);
      return;
    }
    const filesToAdd = newFiles.slice(0, availableSlots);
    if (newFiles.length > availableSlots) {
      setBatchNotice(
        b.batchAddCapNotice.replace('{added}', String(availableSlots)),
      );
    } else {
      setBatchNotice(null);
    }
    const added = filesToAdd.map((f, idx) => {
      const item = createEmptyQueueItem(f, defaultCurrency || 'JMD', queue.length + idx);
      return phase === 'staging' ? item : { ...item, status: 'queued' as const };
    });
    const addedIds = new Set(added.map((a) => a.id));
    setQueue((prev) => {
      const next = [...prev, ...added];
      queueRef.current = next;
      return next;
    });
    if (!selectedId && added[0]) {
      setSelectedId(added[0].id);
    }
    if (phase === 'staging') {
      setQualityConfirmed(null);
      void prepareStagedPreviews(added);
    } else {
      void processQueuedItems(addedIds);
    }
  };

  const handleReplaceSelectedFile = async (nextFile: File) => {
    if (!selectedItem) return;
    const targetId = selectedItem.id;
    resetZoomAndPan();
    if (phase === 'staging') {
      setQualityConfirmed(null);
    }
    if (selectedItem.prepared?.previewUrl) {
      URL.revokeObjectURL(selectedItem.prepared.previewUrl);
    }
    setQueue((prev) =>
      prev.map((it) =>
        it.id === targetId
          ? {
              ...it,
              file: nextFile,
              prepared: null,
              rotation: 0,
              status: phase === 'staging' ? 'staged' : 'queued',
              errorMsg: null,
            }
          : it,
      ),
    );
    try {
      const prep = await prepareReceiptImageFile(nextFile);
      if (!mountedRef.current) {
        URL.revokeObjectURL(prep.previewUrl);
        return;
      }
      setQueue((prev) =>
        prev.map((it) => (it.id === targetId ? { ...it, prepared: prep } : it)),
      );
    } catch {
      if (!mountedRef.current) return;
      setQueue((prev) =>
        prev.map((it) =>
          it.id === targetId
            ? {
                ...it,
                status: 'failed',
                errorMsg:
                  lang === 'zh'
                    ? '无法读取文件，请检查格式。'
                    : 'Could not read file.',
              }
            : it,
        ),
      );
    }
  };

  const handleRemoveItem = (id: string) => {
    const target = queue.find((it) => it.id === id);
    if (target?.prepared?.previewUrl) {
      URL.revokeObjectURL(target.prepared.previewUrl);
    }
    setQueue((prev) => {
      const next = prev.filter((it) => it.id !== id);
      if (selectedId === id) {
        setSelectedId(next[0]?.id ?? null);
      }
      if (next.length === 0) {
        onClose();
      }
      return next;
    });
  };

  const handleEnterManually = async (item: BatchQueueItem) => {
    let prep = item.prepared;
    if (!prep) {
      prep = await prepareReceiptImageFile(item.file).catch(() => null);
    }
    const updated = queueRef.current.map((it) =>
      it.id === item.id
        ? { ...it, status: 'ready' as const, prepared: prep, errorMsg: null }
        : it,
    );
    queueRef.current = updated;
    setQueue(updated);
    setPhase('review');
    setSelectedId(item.id);
  };

  const executeSaveAllReady = async (skipPriceCheck = false) => {
    if (isSavingAll || readyItems.length === 0) return;
    setGlobalError(null);

    for (const item of readyItems) {
      const cleanTerms = getEffectiveCreditTerms(item).trim();
      const parsedTotalNum = Number(item.total);
      if (
        !item.supplier.trim() ||
        !item.invoiceNumber.trim() ||
        !item.date.trim() ||
        !cleanTerms ||
        item.total.trim() === '' ||
        !Number.isFinite(parsedTotalNum) ||
        parsedTotalNum < 0
      ) {
        setSelectedId(item.id);
        setGlobalError(
          lang === 'zh'
            ? `请完善「${item.file.name}」的必填字段：供应商名称、发票号、发票日期、账期和发票总额。`
            : `Please complete required fields for "${item.file.name}": Supplier Name, Invoice #, Invoice Date, Credit Terms, and Total.`,
        );
        return;
      }
    }

    if (!skipPriceCheck) {
      for (const item of readyItems) {
        const normSup = normalizeSupplierKey(item.supplier);
        const matchedSup = existingSuppliers.find(
          (s) => normalizeSupplierKey(s.name) === normSup,
        );
        const parsedTax = Number(item.taxAmount) || 0;
        const parsedCredit = Math.max(0, Number(item.creditNoteAmount) || 0);
        const parsedNet = Math.max(0, Number(item.total) || 0);
        const effectiveOrig = Number(
          Math.max(item.grossTotal, parsedNet + parsedCredit).toFixed(2),
        );
        const check = evaluatePreSavePriceChecks({
          supplier: item.supplier.trim(),
          currency: item.currency.trim().toUpperCase() || defaultCurrency || 'JMD',
          items: item.items,
          invoiceTotal: effectiveOrig,
          taxAmount: parsedTax,
          creditNoteAmount: parsedCredit,
          returnsTotal: Number(item.returnsTotal) || 0,
          existingInvoices: allInvoices,
          supplierSkuAliases: matchedSup?.skuAliases,
          lang,
        });
        if (check.hasIssues) {
          setSelectedId(item.id);
          setPriceCheckPrompt({
            itemId: item.id,
            supplier: item.supplier.trim(),
            result: check,
          });
          return;
        }
      }
    }

    setIsSavingAll(true);
    setPriceCheckPrompt(null);
    const toSave = [...readyItems];
    setSaveProgress({ current: 0, total: toSave.length });
    let anyFailed = false;

    for (let i = 0; i < toSave.length; i += 1) {
      const item = toSave[i];
      setSaveProgress({ current: i + 1, total: toSave.length });
      const cleanSupplier = item.supplier.trim();
      const cleanInvoiceNo = item.invoiceNumber.trim();
      const cleanDate = item.date.trim();
      const cleanTerms = getEffectiveCreditTerms(item).trim();
      const normalizedTerms = /^cod$/i.test(cleanTerms)
        ? 'COD'
        : /^cbd$/i.test(cleanTerms)
          ? 'CBD'
          : cleanTerms;
      const cleanItems = item.items
        .filter((li) => li.nameEn.trim() || li.nameZh.trim())
        .map((li) => ({
          ...(li.itemCode?.trim() ? { itemCode: li.itemCode.trim() } : {}),
          nameEn: li.nameEn.trim() || li.nameZh.trim(),
          nameZh: li.nameZh.trim() || li.nameEn.trim(),
          quantity: Number(li.quantity) || 1,
          unitPrice: Number(li.unitPrice) || 0,
          totalPrice: Number(li.totalPrice) || 0,
          ...(li.uom ? { uom: li.uom } : {}),
          ...(li.gctAmount !== undefined ? { gctAmount: li.gctAmount } : {}),
          ...(li.taxMode ? { taxMode: li.taxMode } : {}),
          ...(li.isPromotional ? { isPromotional: true } : {}),
          ...(li.isSample ? { isSample: true } : {}),
          ...(li.isCasePackPricing
            ? {
                isCasePackPricing: true,
                casePackMultiplier: li.casePackMultiplier ?? null,
              }
            : {}),
        }));
      const parsedTax = Number(item.taxAmount) || 0;
      const parsedCreditNote = Math.max(0, Number(item.creditNoteAmount) || 0);
      const parsedNetTotal = Math.max(0, Number(item.total) || 0);
      const effectiveOriginalTotal = Number(
        Math.max(item.grossTotal, parsedNetTotal + parsedCreditNote).toFixed(2),
      );
      const itemsSum = cleanItems.reduce((s, li) => s + li.totalPrice, 0);
      const computedSubtotal =
        cleanItems.length > 0
          ? itemsSum
          : Math.max(0, effectiveOriginalTotal - parsedTax);
      const autoStatus: 'paid' | 'due' = parsedNetTotal <= 0 ? 'paid' : 'due';
      const computedDueDate = isImmediatePaymentTerms(normalizedTerms)
        ? ''
        : item.dueDate.trim() || computeAutoDueDate(cleanDate, normalizedTerms);

      try {
        const res = await saveScannedInvoiceWithImage(
          ownerUid,
          {
            supplier: cleanSupplier,
            ...(item.accountNumber.trim()
              ? { accountNumber: item.accountNumber.trim() }
              : {}),
            invoiceNumber: cleanInvoiceNo,
            date: cleanDate,
            dueDate: computedDueDate,
            creditTerms: normalizedTerms,
            currency: item.currency.trim().toUpperCase() || defaultCurrency || 'JMD',
            status: autoStatus,
            paymentConfirmationNumber:
              autoStatus === 'paid' ? 'CREDIT-NOTE' : null,
            items: cleanItems,
            subtotal: computedSubtotal,
            ...(Number(item.returnsTotal) > 0
              ? { returnsTotal: Number(item.returnsTotal) }
              : {}),
            taxAmount: parsedTax,
            ...(item.invoiceTaxMode
              ? { invoiceTaxMode: item.invoiceTaxMode }
              : {}),
            originalTotal: effectiveOriginalTotal,
            extractionValidation: validateInvoiceExtraction(
              {
                companyName: cleanSupplier,
                invoiceNumber: cleanInvoiceNo,
                invoiceDate: cleanDate,
                dueDate: computedDueDate,
                creditTerms: normalizedTerms,
                currency: item.currency.trim().toUpperCase() || defaultCurrency || 'JMD',
                items: cleanItems,
                returnsTotal: Number(item.returnsTotal) || 0,
                taxAmount: parsedTax,
                creditNoteAmount: parsedCreditNote,
                originalTotal: effectiveOriginalTotal,
                total: parsedNetTotal,
                ...(item.fieldConfidences
                  ? { fieldConfidences: item.fieldConfidences }
                  : {}),
              },
              { clearedFields: item.clearedValidationFields || [] },
            ),
            creditNoteAmount: parsedCreditNote,
            total: parsedNetTotal,
            scannedByActor: 'Admin',
            isDuplicate: item.isDuplicate,
            hasPriceSpike: item.hasPriceSpike,
            priceSpikePercent: item.priceSpikePercent,
            hasDiscrepancy: item.hasDiscrepancy,
          },
          item.prepared?.blob ?? null,
          existingSuppliers,
        );
        onSaved(res.invoice, res.createdSupplier);
        setQueue((prev) =>
          prev.map((it) =>
            it.id === item.id ? { ...it, status: 'saved', errorMsg: null } : it,
          ),
        );
      } catch (err) {
        anyFailed = true;
        setQueue((prev) =>
          prev.map((it) =>
            it.id === item.id
              ? {
                  ...it,
                  status: 'failed',
                  errorMsg: formatFriendlyErrorMessage(
                    err,
                    lang === 'zh' ? '保存失败' : 'Save failed',
                    lang,
                  ),
                }
              : it,
          ),
        );
      }
    }

    setIsSavingAll(false);
    setSaveProgress(null);

    if (!anyFailed) {
      const remainingUnsaved = queueRef.current.some(
        (it) => it.status !== 'saved' && !toSave.some((s) => s.id === it.id),
      );
      if (!remainingUnsaved) {
        onClose();
      }
    }
  };

  if (!files || files.length === 0) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="batch-upload-modal-title"
    >
      <div
        className="relative flex max-h-[90dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl"
      >
        {/* Modal Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h3
              id="batch-upload-modal-title"
              className="flex items-center gap-2 text-base font-bold text-[#0F172A]"
            >
              <ScanLine className="h-4 w-4 text-[#3B6E9C]" />
              <span>{b.modalTitle}</span>
            </h3>
            <p className="mt-0.5 text-xs text-[#64748B]">
              {b.queueCount.replace('{count}', String(queue.length))} ·{' '}
              <span className="font-semibold text-emerald-700">
                {b.summaryReady.replace('{ready}', String(readyItems.length))}
              </span>
              {savedCount > 0 && (
                <>
                  {' '}
                  ·{' '}
                  <span className="font-semibold text-[#3B6E9C]">
                    {b.summarySaved.replace('{saved}', String(savedCount))}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={addFilesInputRef}
              type="file"
              multiple
              accept="image/*,application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                const picked = Array.from(e.target.files || []);
                e.target.value = '';
                handleAddFiles(picked);
              }}
            />
            <button
              type="button"
              disabled={isSavingAll || queue.length >= MAX_BATCH_SIZE}
              onClick={() => addFilesInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#334155] transition hover:border-[#3B6E9C] hover:text-[#3B6E9C] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>
                {queue.length >= MAX_BATCH_SIZE
                  ? b.batchAtLimitLabel
                  : b.addMoreFiles}
              </span>
            </button>

            {phase === 'review' && (
              <button
                type="button"
                disabled={isSavingAll || readyItems.length === 0}
                onClick={() => void executeSaveAllReady(false)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#3B6E9C] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#2F5A82] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSavingAll ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>
                      {saveProgress
                        ? b.savingProgress
                            .replace('{current}', String(saveProgress.current))
                            .replace('{total}', String(saveProgress.total))
                        : l.saveChangesBtn}
                    </span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>
                      {b.saveAllReady.replace('{count}', String(readyItems.length))}
                    </span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              disabled={isSavingAll}
              onClick={onClose}
              aria-label={l.cancelBtn}
              className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-[#E2E8F0] hover:text-[#0F172A] cursor-pointer disabled:opacity-40"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Quota / Cap / Global Warning Banners */}
        {(quotaPausedCount > 0 || batchNotice || globalError) && (
          <div className="shrink-0 space-y-2 border-b border-[#E2E8F0] bg-[#FFFBEB] px-4 py-2.5 sm:px-6">
            {batchNotice && (
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-800">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                <span>{batchNotice}</span>
              </div>
            )}
            {quotaPausedCount > 0 && (
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-800">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  {remainingScans <= 0
                    ? b.quotaExhausted
                    : b.quotaWarning
                        .replace('{remaining}', String(Math.max(0, scansRemainingRef.current)))
                        .replace('{paused}', String(quotaPausedCount))}
                </span>
              </div>
            )}
            {globalError && (
              <div className="flex items-center gap-2 text-xs font-semibold text-rose-700">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{globalError}</span>
              </div>
            )}
          </div>
        )}

        {/* Split Body: Left Queue List + Right Review/Edit Form */}
        <div className="min-h-0 flex-1 overflow-y-auto lg:grid lg:grid-cols-12 lg:overflow-hidden">
          {/* Left Column: Batch Queue List */}
          <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:p-4 lg:col-span-4 lg:min-h-0 lg:overflow-y-auto lg:border-b-0 lg:border-r">
            <div className="space-y-2">
              {queue.map((item) => {
                const isSelected = selectedItem?.id === item.id;
                const statusBadge =
                  item.status === 'staged'
                    ? { label: b.statusStaged, cls: 'bg-[#F0F9FF] text-[#1C608C] border-[#BAE6FD]' }
                    : item.status === 'scanning'
                      ? { label: b.statusScanning, cls: 'bg-[#F0F9FF] text-[#1C608C] border-[#BAE6FD]' }
                      : item.status === 'ready'
                        ? { label: b.statusReady, cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
                        : item.status === 'saved'
                          ? { label: b.statusSaved, cls: 'bg-slate-100 text-slate-700 border-slate-300' }
                          : item.status === 'quota_paused'
                            ? { label: b.statusQuotaPaused, cls: 'bg-amber-50 text-amber-800 border-amber-200' }
                            : item.status === 'failed'
                              ? { label: b.statusFailed, cls: 'bg-rose-50 text-rose-700 border-rose-200' }
                              : { label: b.statusQueued, cls: 'bg-slate-100 text-slate-600 border-slate-200' };

                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    className={`rounded-xl border p-3 transition cursor-pointer ${
                      isSelected
                        ? 'border-[#3B6E9C] bg-white ring-2 ring-[#3B6E9C]/20 shadow-xs'
                        : 'border-[#E2E8F0] bg-white hover:border-[#3B6E9C]/50'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]">
                        {item.prepared?.previewUrl ? (
                          <img
                            src={item.prepared.previewUrl}
                            alt={item.file.name}
                            className="h-full w-full object-cover"
                          />
                        ) : isPdfFile(item.file) ? (
                          <FileText className="h-5 w-5 text-[#3B6E9C]" />
                        ) : (
                          <Upload className="h-4 w-4 text-[#94A3B8]" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <p className="truncate text-xs font-bold text-[#0F172A]">
                            {item.supplier.trim() || item.file.name}
                          </p>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusBadge.cls}`}
                          >
                            {item.status === 'scanning' && (
                              <Loader2 className="h-2.5 w-2.5 animate-spin" />
                            )}
                            {statusBadge.label}
                          </span>
                        </div>

                        <p className="mt-0.5 truncate font-mono text-[11px] text-[#64748B]">
                          {item.status === 'ready' || item.status === 'saved'
                            ? `${item.date} · ${item.currency} ${Number(item.total || 0).toFixed(2)}`
                            : item.file.name}
                        </p>

                        {(item.hasPriceSpike || item.isDuplicate) && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {item.hasPriceSpike && (
                              <span className="inline-flex items-center gap-0.5 rounded-full border border-rose-200 bg-rose-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-700">
                                <TrendingUp className="h-2.5 w-2.5" />
                                {b.priceHikeBadge.replace(
                                  '{percent}',
                                  item.priceSpikePercent.toFixed(1),
                                )}
                              </span>
                            )}
                            {item.isDuplicate && (
                              <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                <Copy className="h-2.5 w-2.5" />
                                {b.duplicateBadge}
                              </span>
                            )}
                          </div>
                        )}

                        {item.errorMsg && (
                          <p className="mt-1 text-[11px] font-medium text-rose-600">
                            {item.errorMsg}
                          </p>
                        )}

                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {(item.status === 'failed' || item.status === 'quota_paused') && (
                            <>
                              {scansRemainingRef.current > 0 && (
                                <button
                                  type="button"
                                  disabled={isProcessingQueue || isSavingAll}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void processQueuedItems(new Set([item.id]));
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#3B6E9C]/40 bg-[#F0F9FF] px-2 py-0.5 text-[10.5px] font-bold text-[#1C608C] hover:bg-[#3B6E9C] hover:text-white cursor-pointer disabled:opacity-50"
                                >
                                  <RefreshCw className="h-2.5 w-2.5" />
                                  {b.retryBtn}
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={isSavingAll}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleEnterManually(item);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2 py-0.5 text-[10.5px] font-bold text-[#334155] hover:border-[#3B6E9C] cursor-pointer"
                              >
                                <FileEdit className="h-2.5 w-2.5" />
                                {b.enterManuallyBtn}
                              </button>
                            </>
                          )}
                          {item.status !== 'saved' && item.status !== 'scanning' && (
                            <button
                              type="button"
                              disabled={isSavingAll}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemoveItem(item.id);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-transparent px-1.5 py-0.5 text-[10.5px] font-semibold text-[#64748B] hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-2.5 w-2.5" />
                              {b.removeBtn}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Pre-Scan Staging OR Selected Invoice Review/Editor */}
          <div className="p-4 sm:p-6 lg:col-span-8 lg:min-h-0 lg:overflow-y-auto">
            <input
              ref={replaceFileInputRef}
              type="file"
              accept="image/*,application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                const next = e.target.files?.[0];
                e.target.value = '';
                if (next) void handleReplaceSelectedFile(next);
              }}
            />

            {!selectedItem ? (
              <div className="flex h-full items-center justify-center text-sm text-[#64748B]">
                {b.emptySelectPrompt}
              </div>
            ) : (() => {
              const unscannedCount = queue.filter(
                (it) => !it.scanConsumed && it.status !== 'saved',
              ).length;
              const isAutoDisabled =
                queue.length === 0 ||
                remainingScans <= 0 ||
                isProcessingQueue ||
                isSavingAll ||
                (phase === 'staging' ? qualityConfirmed !== true : unscannedCount === 0);
              const isManualDisabled =
                queue.length === 0 ||
                isSavingAll ||
                (phase === 'staging' && qualityConfirmed !== true);

              const fullWidthPreview = (
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="truncate font-mono text-xs font-bold text-[#0F172A]">
                      {selectedItem.file.name}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex h-7 items-center rounded-lg border border-[#E2E8F0] bg-white p-0.5">
                        <button
                          type="button"
                          disabled={previewZoom <= 1}
                          onClick={handleZoomOut}
                          aria-label={lang === 'zh' ? '缩小' : 'Zoom out'}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#475569] hover:bg-[#F1F5F9] hover:text-[#3B6E9C] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ZoomOut className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={resetZoomAndPan}
                          title={lang === 'zh' ? '重置缩放' : 'Reset zoom'}
                          className="min-w-[42px] px-1 text-center font-mono text-[11px] font-semibold text-[#475569] hover:text-[#3B6E9C] cursor-pointer"
                        >
                          {Math.round(previewZoom * 100)}%
                        </button>
                        <button
                          type="button"
                          disabled={previewZoom >= 2.5}
                          onClick={handleZoomIn}
                          aria-label={lang === 'zh' ? '放大' : 'Zoom in'}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#475569] hover:bg-[#F1F5F9] hover:text-[#3B6E9C] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ZoomIn className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => replaceFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-semibold text-[#475569] hover:border-[#3B6E9C] hover:text-[#3B6E9C] cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>{b.swapFileBtn}</span>
                      </button>
                      <button
                        type="button"
                        disabled={rotatingItemId === selectedItem.id || selectedItem.status === 'scanning'}
                        onClick={async () => {
                          setPreviewPan({ x: 0, y: 0 });
                          if (isPdfFile(selectedItem.file)) {
                            updateSelectedItem((it) => ({
                              ...it,
                              rotation: (it.rotation + 90) % 360,
                            }));
                            return;
                          }
                          setRotatingItemId(selectedItem.id);
                          try {
                            const basePrep =
                              selectedItem.prepared ||
                              (await prepareReceiptImageFile(selectedItem.file));
                            const rotated = await rotatePreparedImageClockwise90(basePrep);
                            if (selectedItem.prepared?.previewUrl) {
                              URL.revokeObjectURL(selectedItem.prepared.previewUrl);
                            } else if (basePrep.previewUrl) {
                              URL.revokeObjectURL(basePrep.previewUrl);
                            }
                            updateSelectedItem((it) => ({
                              ...it,
                              prepared: rotated,
                              rotation: 0,
                            }));
                            if (selectedItem.status === 'ready' || selectedItem.status === 'failed') {
                              setRotatedAfterScanById((prev) => ({
                                ...prev,
                                [selectedItem.id]: true,
                              }));
                            }
                          } catch {
                            updateSelectedItem((it) => ({
                              ...it,
                              rotation: (it.rotation + 90) % 360,
                            }));
                          } finally {
                            setRotatingItemId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-semibold text-[#475569] hover:border-[#3B6E9C] hover:text-[#3B6E9C] cursor-pointer disabled:opacity-50"
                      >
                        {rotatingItemId === selectedItem.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RotateCw className="h-3.5 w-3.5" />
                        )}
                        <span>{lang === 'zh' ? '旋转 90°' : 'Rotate 90°'}</span>
                      </button>
                      {rotatedAfterScanById[selectedItem.id] &&
                        selectedItem.status !== 'scanning' &&
                        selectedItem.status !== 'saved' && (
                          <button
                            type="button"
                            disabled={isProcessingQueue || isSavingAll}
                            onClick={() => {
                              const targetId = selectedItem.id;
                              setRotatedAfterScanById((prev) => ({
                                ...prev,
                                [targetId]: false,
                              }));
                              setQueue((prev) =>
                                prev.map((it) =>
                                  it.id === targetId
                                    ? { ...it, status: 'queued', errorMsg: null }
                                    : it,
                                ),
                              );
                              setTimeout(() => {
                                void processQueuedItems(new Set([targetId]));
                              }, 0);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#3B6E9C] bg-[#F0F9FF] px-2.5 py-1 text-xs font-bold text-[#1C608C] hover:bg-[#3B6E9C] hover:text-white cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>{lang === 'zh' ? '重新扫描' : 'Re-scan'}</span>
                          </button>
                        )}
                    </div>
                  </div>
                  <div
                    onWheel={handlePreviewWheel}
                    onMouseDown={(e) => {
                      if (!selectedItem.prepared?.previewUrl || previewZoom <= 1) return;
                      e.preventDefault();
                      setIsPanningPreview(true);
                      panDragStartRef.current = {
                        x: e.clientX,
                        y: e.clientY,
                        originX: previewPan.x,
                        originY: previewPan.y,
                        moved: false,
                      };
                    }}
                    onMouseMove={(e) => {
                      if (!isPanningPreview || !panDragStartRef.current) return;
                      const dx = e.clientX - panDragStartRef.current.x;
                      const dy = e.clientY - panDragStartRef.current.y;
                      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
                        panDragStartRef.current.moved = true;
                      }
                      setPreviewPan({
                        x: panDragStartRef.current.originX + dx,
                        y: panDragStartRef.current.originY + dy,
                      });
                    }}
                    onMouseUp={() => {
                      setIsPanningPreview(false);
                    }}
                    onMouseLeave={() => {
                      setIsPanningPreview(false);
                    }}
                    onClick={() => {
                      if (panDragStartRef.current?.moved) {
                        panDragStartRef.current = null;
                        return;
                      }
                      panDragStartRef.current = null;
                      if (!selectedItem.prepared?.previewUrl) return;
                      if (previewZoom > 1) {
                        resetZoomAndPan();
                      } else {
                        setPreviewZoom(1.75);
                      }
                    }}
                    className={`flex h-64 w-full select-none items-center justify-center overflow-hidden rounded-lg border border-[#E2E8F0] bg-white p-2 sm:h-72 ${
                      previewZoom > 1
                        ? isPanningPreview
                          ? 'cursor-grabbing'
                          : 'cursor-grab'
                        : selectedItem.prepared?.previewUrl
                          ? 'cursor-zoom-in'
                          : ''
                    }`}
                  >
                    {selectedItem.prepared?.previewUrl ? (
                      <img
                        src={selectedItem.prepared.previewUrl}
                        alt={selectedItem.file.name}
                        draggable={false}
                        style={{
                          transform: `translate(${previewPan.x}px, ${previewPan.y}px) scale(${previewZoom}) rotate(${selectedItem.rotation}deg)`,
                          transformOrigin: 'center center',
                        }}
                        className={`max-h-full max-w-full object-contain ${
                          isPanningPreview ? '' : 'transition-transform duration-150'
                        }`}
                      />
                    ) : (
                      <Loader2 className="h-6 w-6 animate-spin text-[#3B6E9C]" />
                    )}
                  </div>
                </div>
              );

              const uploadMethodBar = (
                <div>
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#475569]">
                    {b.chooseMethodLabel}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={isAutoDisabled}
                      onClick={handleStartBatchAutoScan}
                      className="flex items-start gap-3 rounded-xl bg-[#3B6E9C] p-4 text-left text-white shadow-sm transition hover:bg-[#2F5A82] cursor-pointer disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15">
                        <ScanLine className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold">{b.autoScanAll}</p>
                        <p className="mt-0.5 text-xs text-white/85">
                          {b.autoScanSub
                            .replace(
                              '{needed}',
                              String(phase === 'staging' ? queue.length : unscannedCount),
                            )
                            .replace('{remaining}', String(Math.max(0, remainingScans)))}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={isManualDisabled}
                      onClick={handleStartBatchManualEntry}
                      className={`flex items-start gap-3 rounded-xl border p-4 text-left shadow-2xs transition cursor-pointer disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 ${
                        phase === 'review' && uploadMethod === 'manual'
                          ? 'border-[#3B6E9C] bg-[#F0F9FF] text-[#0F172A] ring-2 ring-[#3B6E9C]/20'
                          : 'border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#3B6E9C] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F1F5F9] text-[#334155]">
                        <FileEdit className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold">{b.manualEntryAll}</p>
                        <p className="mt-0.5 text-xs text-[#64748B]">
                          {b.manualEntrySub}
                        </p>
                      </div>
                    </button>
                  </div>
                </div>
              );

              if (phase === 'staging') {
                return (
                  <div className="space-y-4">
                    {fullWidthPreview}

                    {/* Mandatory Yes / No Pre-Scan Quality Check Gate */}
                    <div className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF]/60 p-4">
                      <span className="inline-flex rounded-full bg-white px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-[#1C608C] border border-[#BAE6FD]">
                        {b.qualityChecklistStep}
                      </span>
                      <h4 className="mt-2 text-sm font-bold text-[#0F172A]">
                        {b.qualityChecklistTitle}
                      </h4>
                      <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                        {b.qualityChecklistDesc}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setQualityConfirmed(true)}
                          aria-pressed={qualityConfirmed === true}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold transition cursor-pointer ${
                            qualityConfirmed === true
                              ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                              : 'border-[#CBD5E1] bg-white text-[#0F172A] hover:border-emerald-500 hover:text-emerald-700'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{b.qualityYesBtn}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setQualityConfirmed(false)}
                          aria-pressed={qualityConfirmed === false}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold transition cursor-pointer ${
                            qualityConfirmed === false
                              ? 'border-amber-600 bg-amber-600 text-white shadow-xs'
                              : 'border-[#CBD5E1] bg-white text-[#0F172A] hover:border-amber-500 hover:text-amber-700'
                          }`}
                        >
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>{b.qualityNoBtn}</span>
                        </button>
                      </div>

                      {qualityConfirmed === false && (
                        <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                          <span>{b.qualityNoWarning}</span>
                        </div>
                      )}
                    </div>

                    {uploadMethodBar}
                  </div>
                );
              }

              const selectedValidation = validateInvoiceExtraction(
                {
                  companyName: selectedItem.supplier,
                  invoiceNumber: selectedItem.invoiceNumber,
                  invoiceDate: selectedItem.date,
                  dueDate: selectedItem.dueDate,
                  creditTerms: selectedItem.creditTerms,
                  currency: selectedItem.currency,
                  items: selectedItem.items,
                  returnsTotal: Number(selectedItem.returnsTotal) || 0,
                  taxAmount: Number(selectedItem.taxAmount) || 0,
                  creditNoteAmount: Number(selectedItem.creditNoteAmount) || 0,
                  originalTotal: selectedItem.grossTotal,
                  total: Number(selectedItem.total) || 0,
                  ...(selectedItem.fieldConfidences
                    ? { fieldConfidences: selectedItem.fieldConfidences }
                    : {}),
                },
                { clearedFields: selectedItem.clearedValidationFields || [] },
              );
              const batchReasonByField = new Map<string, string>();
              for (const r of selectedValidation.reasons) {
                if (r.field && !batchReasonByField.has(r.field)) {
                  batchReasonByField.set(r.field, r.message);
                }
              }
              const withCleared = (
                it: BatchQueueItem,
                fieldKey: string,
              ): string[] => {
                const prev = it.clearedValidationFields || [];
                return prev.includes(fieldKey) ? prev : [...prev, fieldKey];
              };

              return (
                <div className="space-y-4">
                  {fullWidthPreview}

                {/* Editable Invoice Fields */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#475569]">
                      {l.editSupplierLabel} *
                    </label>
                    <SupplierCombobox
                      value={selectedItem.supplier}
                      disabled={selectedItem.status === 'saved'}
                      onChange={(nextVal) => {
                        updateSelectedItem((it) => {
                          const shouldAutoFillAcct =
                            !it.accountNumberEdited && !it.accountNumber.trim();
                          const matchedAcct = shouldAutoFillAcct
                            ? getSavedSupplierAccountNumber(
                                matchSupplierProfileByName(nextVal, existingSuppliers),
                              )
                            : '';
                          return {
                            ...it,
                            supplier: nextVal,
                            ...(matchedAcct ? { accountNumber: matchedAcct } : {}),
                            clearedValidationFields: withCleared(
                              it,
                              'merchant_details/merchant_name',
                            ),
                          };
                        });
                      }}
                      onSelect={(selectedName) => {
                        updateSelectedItem((it) => {
                          if (it.accountNumberEdited || it.accountNumber.trim()) return it;
                          const matchedAcct = getSavedSupplierAccountNumber(
                            matchSupplierProfileByName(selectedName, existingSuppliers),
                          );
                          return matchedAcct ? { ...it, accountNumber: matchedAcct } : it;
                        });
                      }}
                      suppliers={savedSupplierPool}
                      lang={lang}
                      ariaLabel={l.editSupplierLabel}
                      wrapperClassName={`mt-1 flex h-[38px] w-full items-center rounded-xl border transition focus-within:border-[#3B6E9C] ${
                        batchReasonByField.has('merchant_details/merchant_name')
                          ? 'border-amber-400 bg-amber-50/40'
                          : 'border-[#CBD5E1]'
                      } ${
                        selectedItem.status === 'saved' ? 'bg-slate-50' : 'bg-white'
                      }`}
                      inputClassName="h-full min-w-0 flex-1 bg-transparent pl-3 pr-1 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none disabled:cursor-not-allowed"
                    />
                    {batchReasonByField.get('merchant_details/merchant_name') && (
                      <p className="mt-1 text-[11px] font-medium text-amber-800">
                        {batchReasonByField.get('merchant_details/merchant_name')}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569]">
                      {lang === 'zh' ? '账户号（可选）' : 'Account # (Optional)'}
                    </label>
                    <input
                      type="text"
                      disabled={selectedItem.status === 'saved'}
                      value={selectedItem.accountNumber}
                      onChange={(e) =>
                        updateSelectedItem((it) => ({
                          ...it,
                          accountNumber: e.target.value,
                          accountNumberEdited: true,
                          clearedValidationFields: withCleared(
                            it,
                            'customer_details/customer_number',
                          ),
                        }))
                      }
                      placeholder={lang === 'zh' ? '可选' : 'Optional'}
                      className={`mt-1 w-full rounded-xl border px-3 py-2 font-mono text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#3B6E9C] focus:outline-none disabled:bg-slate-50 ${
                        batchReasonByField.has('customer_details/customer_number')
                          ? 'border-amber-400 bg-amber-50/40'
                          : 'border-[#CBD5E1]'
                      }`}
                    />
                    {batchReasonByField.get('customer_details/customer_number') && (
                      <p className="mt-1 text-[11px] font-medium text-amber-800">
                        {batchReasonByField.get('customer_details/customer_number')}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569]">
                      {l.editInvoiceNoLabel} *
                    </label>
                    <input
                      type="text"
                      disabled={selectedItem.status === 'saved'}
                      value={selectedItem.invoiceNumber}
                      onChange={(e) =>
                        updateSelectedItem((it) => ({
                          ...it,
                          invoiceNumber: e.target.value,
                          clearedValidationFields: withCleared(
                            it,
                            'invoice_details/invoice_number',
                          ),
                        }))
                      }
                      className={`mt-1 w-full rounded-xl border px-3 py-2 font-mono text-sm text-[#0F172A] focus:border-[#3B6E9C] focus:outline-none disabled:bg-slate-50 ${
                        batchReasonByField.has('invoice_details/invoice_number')
                          ? 'border-amber-400 bg-amber-50/40'
                          : 'border-[#CBD5E1]'
                      }`}
                    />
                    {batchReasonByField.get('invoice_details/invoice_number') && (
                      <p className="mt-1 text-[11px] font-medium text-amber-800">
                        {batchReasonByField.get('invoice_details/invoice_number')}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569]">
                      {l.editDateLabel} *
                    </label>
                    <input
                      type="date"
                      disabled={selectedItem.status === 'saved'}
                      value={selectedItem.date}
                      onChange={(e) => {
                        const nextDate = e.target.value;
                        updateSelectedItem((it) => ({
                          ...it,
                          date: nextDate,
                          clearedValidationFields: withCleared(
                            it,
                            'invoice_details/invoice_date',
                          ),
                          dueDate: computeAutoDueDate(
                            nextDate,
                            getEffectiveCreditTerms(it),
                          ),
                        }));
                      }}
                      className={`mt-1 w-full rounded-xl border px-3 py-2 font-mono text-sm text-[#0F172A] focus:border-[#3B6E9C] focus:outline-none disabled:bg-slate-50 ${
                        batchReasonByField.has('invoice_details/invoice_date')
                          ? 'border-amber-400 bg-amber-50/40'
                          : 'border-[#CBD5E1]'
                      }`}
                    />
                    {batchReasonByField.get('invoice_details/invoice_date') && (
                      <p className="mt-1 text-[11px] font-medium text-amber-800">
                        {batchReasonByField.get('invoice_details/invoice_date')}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569]">
                      {lang === 'zh' ? '账期条款' : 'Credit Terms'} *
                    </label>
                    <select
                      disabled={selectedItem.status === 'saved'}
                      value={selectedItem.creditTerms}
                      onChange={(e) => {
                        const nextTerm = e.target.value;
                        updateSelectedItem((it) => {
                          const updated = {
                            ...it,
                            creditTerms: nextTerm,
                            clearedValidationFields: withCleared(
                              it,
                              'invoice_details/terms',
                            ),
                          };
                          return {
                            ...updated,
                            dueDate: computeAutoDueDate(
                              updated.date,
                              getEffectiveCreditTerms(updated),
                            ),
                          };
                        });
                      }}
                      className={`mt-1 w-full rounded-xl border px-3 py-2 text-sm text-[#0F172A] focus:border-[#3B6E9C] focus:outline-none disabled:bg-slate-50 ${
                        batchReasonByField.has('invoice_details/terms')
                          ? 'border-amber-400 bg-amber-50/40'
                          : 'border-[#CBD5E1] bg-white'
                      }`}
                    >
                      {PRESET_CREDIT_TERMS.map((term) => (
                        <option key={term} value={term}>
                          {term}
                        </option>
                      ))}
                      <option value="Custom">
                        {lang === 'zh' ? '自定义天数' : 'Custom'}
                      </option>
                    </select>
                  </div>
                </div>

                {/* Line Items Table */}
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold text-[#0F172A]">
                      {l.editLineItemsTitle} ({selectedItem.items.length})
                    </span>
                    {selectedItem.status !== 'saved' && (
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedItem((it) => ({
                            ...it,
                            items: [
                              {
                                _uid: makeBatchLineItemUid(),
                                nameEn: '',
                                nameZh: '',
                                quantity: 1,
                                unitPrice: 0,
                                totalPrice: 0,
                              },
                              ...it.items,
                            ],
                          }))
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#334155] hover:border-[#3B6E9C] hover:text-[#3B6E9C] cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                        <span>{l.addItemBtn}</span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-2">
                    {selectedItem.items.map((line, lineIdx) => (
                      <div
                        key={line._uid || `batch-item-${lineIdx}`}
                        className="grid grid-cols-12 items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white p-2"
                      >
                        <input
                          type="text"
                          disabled={selectedItem.status === 'saved'}
                          placeholder={lang === 'zh' ? '商品名称' : 'Item description'}
                          value={line.nameEn}
                          onChange={(e) =>
                            handleSelectedItemLineChange(
                              lineIdx,
                              'nameEn',
                              e.target.value,
                            )
                          }
                          className="col-span-12 rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#0F172A] sm:col-span-5"
                        />
                        <input
                          type="number"
                          disabled={selectedItem.status === 'saved'}
                          step="any"
                          value={line.quantity}
                          onChange={(e) =>
                            handleSelectedItemLineChange(
                              lineIdx,
                              'quantity',
                              e.target.value,
                            )
                          }
                          className="col-span-4 rounded-lg border border-[#CBD5E1] px-2 py-1.5 font-mono text-xs text-[#0F172A] sm:col-span-2"
                        />
                        <input
                          type="number"
                          disabled={selectedItem.status === 'saved'}
                          step="any"
                          value={line.unitPrice}
                          onChange={(e) =>
                            handleSelectedItemLineChange(
                              lineIdx,
                              'unitPrice',
                              e.target.value,
                            )
                          }
                          className="col-span-4 rounded-lg border border-[#CBD5E1] px-2 py-1.5 font-mono text-xs text-[#0F172A] sm:col-span-2"
                        />
                        <input
                          type="number"
                          disabled={selectedItem.status === 'saved'}
                          step="any"
                          value={line.totalPrice}
                          onChange={(e) =>
                            handleSelectedItemLineChange(
                              lineIdx,
                              'totalPrice',
                              e.target.value,
                            )
                          }
                          className="col-span-3 rounded-lg border border-[#CBD5E1] px-2 py-1.5 font-mono text-xs font-bold text-[#0F172A] sm:col-span-2"
                        />
                        {selectedItem.status !== 'saved' && (
                          <button
                            type="button"
                            onClick={() =>
                              updateSelectedItem((it) => {
                                const nextItems = it.items.filter((_, i) => i !== lineIdx);
                                if (nextItems.length === 0) {
                                  return {
                                    ...it,
                                    items: nextItems,
                                    grossTotal: 0,
                                    total: '0.00',
                                  };
                                }
                                const itemsSubtotal = nextItems.reduce(
                                  (sum, li) => sum + (Number(li.totalPrice) || 0),
                                  0,
                                );
                                const hasInclusiveLines = nextItems.some(
                                  (li) => li.taxMode === 'tax_inclusive',
                                );
                                const hasExclusiveLines = nextItems.some(
                                  (li) => li.taxMode === 'tax_exclusive',
                                );
                                const isTaxAlreadyEmbedded =
                                  it.invoiceTaxMode === 'tax_inclusive' ||
                                  it.invoiceTaxMode === 'mixed' ||
                                  (hasInclusiveLines && !hasExclusiveLines);
                                const parsedTax = isTaxAlreadyEmbedded
                                  ? 0
                                  : Number(it.taxAmount) || 0;
                                const cleanReturns = Math.abs(Number(it.returnsTotal) || 0);
                                const nextGross = Math.max(
                                  0,
                                  Number(
                                    (itemsSubtotal - cleanReturns + parsedTax).toFixed(2),
                                  ),
                                );
                                const parsedCredit = Math.max(
                                  0,
                                  Number(it.creditNoteAmount) || 0,
                                );
                                return {
                                  ...it,
                                  items: nextItems,
                                  grossTotal: nextGross,
                                  total: Math.max(0, nextGross - parsedCredit).toFixed(2),
                                };
                              })
                            }
                            className="col-span-1 flex justify-center text-[#94A3B8] hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Tax, Credit Note, Total */}
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#475569]">
                      {l.editTaxLabel}
                    </label>
                    <input
                      type="number"
                      step="any"
                      disabled={selectedItem.status === 'saved'}
                      value={selectedItem.taxAmount}
                      onChange={(e) => {
                        const nextTax = e.target.value;
                        updateSelectedItem((it) => {
                          const itemsSubtotal = it.items.reduce(
                            (s, li) => s + (Number(li.totalPrice) || 0),
                            0,
                          );
                          const nextGross = Math.max(
                            0,
                            Number((itemsSubtotal + (Number(nextTax) || 0)).toFixed(2)),
                          );
                          const parsedCredit = Math.max(
                            0,
                            Number(it.creditNoteAmount) || 0,
                          );
                          return {
                            ...it,
                            taxAmount: nextTax,
                            grossTotal: nextGross,
                            total: Math.max(0, nextGross - parsedCredit).toFixed(2),
                            clearedValidationFields: withCleared(
                              it,
                              'totals/total_gct',
                            ),
                          };
                        });
                      }}
                      className={`mt-1 w-full rounded-xl border px-3 py-2 font-mono text-sm text-[#0F172A] ${
                        batchReasonByField.has('totals/total_gct')
                          ? 'border-amber-400 bg-amber-50/40'
                          : 'border-[#CBD5E1]'
                      }`}
                    />
                    {batchReasonByField.get('totals/total_gct') && (
                      <p className="mt-1 text-[11px] font-medium text-amber-800">
                        {batchReasonByField.get('totals/total_gct')}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569]">
                      {lang === 'zh' ? '贷项通知单金额' : 'Credit Note'}
                    </label>
                    <input
                      type="number"
                      step="any"
                      disabled={selectedItem.status === 'saved'}
                      value={selectedItem.creditNoteAmount}
                      onChange={(e) => {
                        const nextCredit = e.target.value;
                        updateSelectedItem((it) => ({
                          ...it,
                          creditNoteAmount: nextCredit,
                          total: Math.max(
                            0,
                            it.grossTotal - Math.max(0, Number(nextCredit) || 0),
                          ).toFixed(2),
                        }));
                      }}
                      className="mt-1 w-full rounded-xl border border-[#CBD5E1] px-3 py-2 font-mono text-sm text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#475569]">
                      {l.editTotalLabel} ({selectedItem.currency}) *
                    </label>
                    <input
                      type="number"
                      step="any"
                      disabled={selectedItem.status === 'saved'}
                      value={selectedItem.total}
                      onChange={(e) =>
                        updateSelectedItem((it) => ({
                          ...it,
                          total: e.target.value,
                          clearedValidationFields: withCleared(
                            it,
                            'totals/invoice_total',
                          ),
                        }))
                      }
                      className={`mt-1 w-full rounded-xl border px-3 py-2 font-mono text-sm font-extrabold text-[#0F172A] ${
                        batchReasonByField.has('totals/invoice_total')
                          ? 'border-amber-400 bg-amber-50/40'
                          : 'border-[#CBD5E1]'
                      }`}
                    />
                    {batchReasonByField.get('totals/invoice_total') && (
                      <p className="mt-1 text-[11px] font-medium text-amber-800">
                        {batchReasonByField.get('totals/invoice_total')}
                      </p>
                    )}
                  </div>
                </div>

                {uploadMethodBar}
              </div>
              );
            })()}
          </div>
        </div>

        {/* Pre-Save Price Check Prompt Overlay */}
        {priceCheckPrompt && (() => {
          const applyBatchIssueFix = (
            lineIdx: number,
            updater: (line: InvoiceLineItem) => InvoiceLineItem,
            shouldRecalcTotals: boolean,
          ) => {
            const targetItem = queue.find((q) => q.id === priceCheckPrompt.itemId);
            if (!targetItem) {
              setPriceCheckPrompt(null);
              return;
            }
            const nextItems = targetItem.items.map((line, idx) =>
              idx === lineIdx ? updater(line) : line,
            );
            const parsedTax = Number(targetItem.taxAmount) || 0;
            const parsedCredit = Math.max(0, Number(targetItem.creditNoteAmount) || 0);
            let nextGross = Math.max(
              targetItem.grossTotal,
              (Number(targetItem.total) || 0) + parsedCredit,
            );
            let nextTotalStr = targetItem.total;
            if (shouldRecalcTotals) {
              const itemsSubtotal = nextItems.reduce(
                (sum, li) => sum + (Number(li.totalPrice) || 0),
                0,
              );
              nextGross = Math.max(0, Number((itemsSubtotal + parsedTax).toFixed(2)));
              nextTotalStr = Math.max(0, nextGross - parsedCredit).toFixed(2);
            }
            const updatedBatchItem: BatchQueueItem = {
              ...targetItem,
              items: nextItems,
              grossTotal: nextGross,
              total: nextTotalStr,
            };
            setQueue((prev) =>
              prev.map((q) => {
                if (q.id !== priceCheckPrompt.itemId) return q;
                const flags = evaluateItemFlags(updatedBatchItem, prev);
                return { ...updatedBatchItem, ...flags };
              }),
            );
            const normSup = normalizeSupplierKey(updatedBatchItem.supplier);
            const matchedSup = existingSuppliers.find(
              (s) => normalizeSupplierKey(s.name) === normSup,
            );
            const recheck = evaluatePreSavePriceChecks({
              supplier: updatedBatchItem.supplier.trim(),
              currency:
                updatedBatchItem.currency.trim().toUpperCase() ||
                defaultCurrency ||
                'JMD',
              items: nextItems,
              invoiceTotal: nextGross,
              taxAmount: parsedTax,
              creditNoteAmount: parsedCredit,
              returnsTotal: Number(updatedBatchItem.returnsTotal) || 0,
              existingInvoices: allInvoices,
              supplierSkuAliases: matchedSup?.skuAliases,
              lang,
            });
            setPriceCheckPrompt(
              recheck.hasIssues
                ? {
                    itemId: priceCheckPrompt.itemId,
                    supplier: priceCheckPrompt.supplier,
                    result: recheck,
                  }
                : null,
            );
          };

          return (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-900/50 p-4">
              <div className="flex max-h-[84vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl">
                <div className="shrink-0 flex items-start gap-3 border-b border-[#F1F5F9] px-5 py-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-bold text-[#0F172A]">
                      {lang === 'zh'
                        ? `价格核对提醒 · ${priceCheckPrompt.supplier}`
                        : `Price Check Alert · ${priceCheckPrompt.supplier}`}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                      {lang === 'zh'
                        ? '检测到部分商品单价或小计异常，请一键修正或确认继续保存。'
                        : 'Review flagged unit prices or math discrepancies before saving.'}
                    </p>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2.5">
                  {priceCheckPrompt.result.subtotalWarning && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                      {priceCheckPrompt.result.subtotalWarning}
                    </div>
                  )}
                  {priceCheckPrompt.result.issues.map((issue) => (
                    <div
                      key={issue.itemIndex}
                      className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold text-[#0F172A]">
                          {issue.itemName}
                        </p>
                        <span className="shrink-0 whitespace-nowrap text-right text-[11px] font-medium text-[#64748B] tabular-nums">
                          {issue.quantity} × {issue.unitPrice.toFixed(2)} ={' '}
                          {issue.totalPrice.toFixed(2)}
                        </span>
                      </div>
                      <ul className="mt-1.5 space-y-1 text-[11px] text-amber-800">
                        {issue.reasons.map((r, rIdx) => (
                          <li key={rIdx}>• {r}</li>
                        ))}
                      </ul>
                      {(typeof issue.suggestedQty === 'number' ||
                        issue.suggestedUnitPrice !== null ||
                        issue.suggestedTotalPrice !== null) && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {typeof issue.suggestedQty === 'number' && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextQty = issue.suggestedQty as number;
                                applyBatchIssueFix(
                                  issue.itemIndex,
                                  (line) => ({
                                    ...line,
                                    quantity: nextQty,
                                  }),
                                  false,
                                );
                              }}
                              className="rounded-lg border border-emerald-600 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-100 cursor-pointer"
                            >
                              {lang === 'zh'
                                ? `修正数量 (${issue.suggestedQty})`
                                : `Fix Qty (${issue.suggestedQty})`}
                            </button>
                          )}
                          {issue.suggestedUnitPrice !== null && (
                            <button
                              type="button"
                              onClick={() => {
                                applyBatchIssueFix(
                                  issue.itemIndex,
                                  (line) => {
                                    const nextTotal =
                                      Number(line.totalPrice) > 0
                                        ? Number(line.totalPrice)
                                        : Math.round(
                                            (issue.suggestedUnitPrice || 0) *
                                              issue.quantity *
                                              100,
                                          ) / 100;
                                    return {
                                      ...line,
                                      unitPrice: issue.suggestedUnitPrice || 0,
                                      totalPrice: nextTotal,
                                    };
                                  },
                                  true,
                                );
                              }}
                              className="rounded-lg border border-[#3B6E9C] bg-white px-2.5 py-1 text-[11px] font-bold text-[#3B6E9C] transition hover:bg-[#EFF6FF] cursor-pointer"
                            >
                              {lang === 'zh'
                                ? `按数量拆分单价 (${issue.suggestedUnitPrice.toFixed(2)})`
                                : `Divide by Qty (${issue.suggestedUnitPrice.toFixed(2)})`}
                            </button>
                          )}
                          {issue.suggestedTotalPrice !== null && (
                            <button
                              type="button"
                              onClick={() => {
                                applyBatchIssueFix(
                                  issue.itemIndex,
                                  (line) => ({
                                    ...line,
                                    totalPrice: issue.suggestedTotalPrice || 0,
                                  }),
                                  true,
                                );
                              }}
                              className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#334155] transition hover:bg-[#F1F5F9] cursor-pointer"
                            >
                              {lang === 'zh'
                                ? `重算行总价 (${issue.suggestedTotalPrice.toFixed(2)})`
                                : `Recalculate Total (${issue.suggestedTotalPrice.toFixed(2)})`}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="shrink-0 flex justify-end gap-2 border-t border-[#F1F5F9] bg-white px-5 py-3.5">
                  <button
                    type="button"
                    onClick={() => setPriceCheckPrompt(null)}
                    className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-bold text-[#334155] hover:bg-slate-50 cursor-pointer"
                  >
                    {lang === 'zh' ? '返回修改' : 'Review Item'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void executeSaveAllReady(true)}
                    className="rounded-xl bg-[#3B6E9C] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#2F5A82] cursor-pointer"
                  >
                    {lang === 'zh' ? '确认全部保存' : 'Save All Anyway'}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
