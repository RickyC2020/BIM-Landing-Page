import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Calendar,
  CheckCircle2,
  Copy,
  FileEdit,
  Loader2,
  Plus,
  RotateCcw,
  RotateCw,
  ScanLine,
  Trash2,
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
  formatDisplayDate,
  incrementScanUsage,
  isImmediatePaymentTerms,
  resolveCreditDays,
  resolvePreTaxSubtotal,
  saveScannedInvoiceWithImage,
  saveSupplierSkuAlias,
  type InvoiceLineItem,
  type InvoiceRecord,
  type SupplierProfileRecord,
} from '../services/portalService';
import {
  formatExtractionValidationReasonMessage,
  formatTodayLocalISO,
  getSavedSupplierAccountNumber,
  matchSupplierProfileByName,
  parseInvoiceDateToISO,
  reconcileDualQuantityColumn,
  resolveCasePackUnitSync,
  validateInvoiceExtraction,
  type ExtractedFieldConfidences,
} from '@bim/ledger-core';
import { SupplierCombobox } from './SupplierCombobox';
import {
  evaluatePreSavePriceChecks,
  type PreSavePriceCheckResult,
} from '../utils/priceCheck';

type EditableLineItem = InvoiceLineItem & { _uid?: string };

function makeLineItemUid(suffix?: number): string {
  return `item-${Date.now()}-${suffix ?? 0}-${Math.random().toString(36).slice(2, 7)}`;
}

interface InvoiceUploadModalProps {
  file: File | null;
  ownerUid: string;
  defaultCurrency: string;
  defaultMinMarkupPercent?: number;
  existingSuppliers: SupplierProfileRecord[];
  allInvoices: InvoiceRecord[];
  lang: Language;
  onClose: () => void;
  onScanConsumed?: () => void;
  onViewExistingInvoice?: (invoice: InvoiceRecord) => void;
  onSaved: (
    created: InvoiceRecord,
    createdSupplier?: SupplierProfileRecord,
  ) => void;
}

type UploadStage = 'quality_check' | 'scan_choice' | 'scanning' | 'review';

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
    const presetMatch = PRESET_CREDIT_TERMS.find(
      (p) => p === `${days} Days`,
    );
    if (presetMatch) {
      return { selectedTerm: presetMatch, customDays: '' };
    }
    return { selectedTerm: 'Custom', customDays: String(days) };
  }
  return { selectedTerm: 'COD', customDays: '' };
}

function formatAbbreviatedDate(isoDateStr: string): string {
  const clean = String(isoDateStr || '').trim();
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return clean;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(d.getTime())) return clean;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function computeAutoDueDate(invoiceDateStr: string, termsStr: string): string {
  if (isImmediatePaymentTerms(termsStr)) return '';
  const clean = String(invoiceDateStr || '').trim();
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  const days = resolveCreditDays(termsStr);
  if (days === null) return '';
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const due = new Date(y, m - 1, d + days);
  const yyyy = due.getFullYear();
  const mm = String(due.getMonth() + 1).padStart(2, '0');
  const dd = String(due.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function InvoiceUploadModal({
  file,
  ownerUid,
  defaultCurrency,
  existingSuppliers,
  allInvoices,
  lang,
  onClose,
  onScanConsumed,
  onViewExistingInvoice,
  onSaved,
}: InvoiceUploadModalProps) {
  const [activeFile, setActiveFile] = useState<File | null>(file);
  const [stage, setStage] = useState<UploadStage>('quality_check');
  const [scanStatus, setScanStatus] = useState('');
  const [scanWarning, setScanWarning] = useState<string | null>(null);
  const [prepared, setPrepared] = useState<PreparedReceiptImage | null>(null);
  const [rotation, setRotation] = useState(0);
  const [isRotating, setIsRotating] = useState(false);
  const [hasRotatedSinceScan, setHasRotatedSinceScan] = useState(false);
  const activePreviewUrlRef = useRef<string>('');
  const [previewZoom, setPreviewZoom] = useState(1);
  const [previewPan, setPreviewPan] = useState({ x: 0, y: 0 });
  const [isPanningPreview, setIsPanningPreview] = useState(false);
  const panDragStartRef = useRef<{
    x: number;
    y: number;
    originX: number;
    originY: number;
  } | null>(null);

  const [supplier, setSupplier] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const accountNumberEditedRef = useRef(false);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [creditTerms, setCreditTerms] = useState('COD');
  const [customCreditDays, setCustomCreditDays] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [currency, setCurrency] = useState(defaultCurrency || 'JMD');
  const [items, setItems] = useState<EditableLineItem[]>([]);
  const returnedItemsRef = useRef<InvoiceLineItem[]>([]);
  const invoiceTaxModeRef = useRef<
    'tax_inclusive' | 'tax_exclusive' | 'mixed' | 'tax_exempt' | undefined
  >(undefined);
  const [returnsTotal, setReturnsTotal] = useState(0);
  const originalItemsRef = useRef<InvoiceLineItem[]>([]);
  const [taxAmount, setTaxAmount] = useState('0');
  const [creditNoteAmount, setCreditNoteAmount] = useState('0.00');
  const [grossTotal, setGrossTotal] = useState(0);
  const [total, setTotal] = useState('0.00');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicateMatch, setDuplicateMatch] = useState<InvoiceRecord | null>(null);
  const [priceCheckPrompt, setPriceCheckPrompt] =
    useState<PreSavePriceCheckResult | null>(null);
  const [activeItemInputIdx, setActiveItemInputIdx] = useState<number | null>(
    null,
  );
  const [fieldConfidences, setFieldConfidences] =
    useState<ExtractedFieldConfidences | null>(null);
  const [clearedValidationFields, setClearedValidationFields] = useState<
    string[]
  >([]);

  const clearValidationField = useCallback((fieldKey: string) => {
    setClearedValidationFields((prev) =>
      prev.includes(fieldKey) ? prev : [...prev, fieldKey],
    );
  }, []);

  const liveValidation = useMemo(() => {
    const parsedTax = Math.max(0, Number(taxAmount) || 0);
    const parsedCredit = Math.max(0, Number(creditNoteAmount) || 0);
    const parsedNet = Math.max(0, Number(total) || 0);
    const effectiveGross = Math.max(grossTotal, parsedNet + parsedCredit);
    return validateInvoiceExtraction(
      {
        companyName: supplier,
        invoiceNumber,
        invoiceDate: date,
        dueDate,
        creditTerms,
        currency,
        items,
        returnsTotal,
        taxAmount: parsedTax,
        creditNoteAmount: parsedCredit,
        originalTotal: effectiveGross,
        total: parsedNet,
        ...(fieldConfidences ? { fieldConfidences } : {}),
      },
      { clearedFields: clearedValidationFields },
    );
  }, [
    supplier,
    invoiceNumber,
    date,
    dueDate,
    creditTerms,
    currency,
    items,
    returnsTotal,
    taxAmount,
    creditNoteAmount,
    grossTotal,
    total,
    fieldConfidences,
    clearedValidationFields,
  ]);

  const validationReasonByField = useMemo(() => {
    const map = new Map<string, string>();
    const uiLang = lang === 'zh' ? 'zh' : 'en';
    for (const r of liveValidation.reasons) {
      if (r.field && !map.has(r.field)) {
        map.set(r.field, formatExtractionValidationReasonMessage(r, uiLang));
      }
    }
    return map;
  }, [liveValidation, lang]);

  const savedSupplierPool = useMemo(
    () => [
      ...existingSuppliers.map((s) => s.name),
      ...allInvoices.map((inv) => inv.supplier),
    ],
    [existingSuppliers, allInvoices],
  );

  const dateInputRef = useRef<HTMLInputElement | null>(null);
  const swapFileInputRef = useRef<HTMLInputElement | null>(null);
  const scanAbortRef = useRef<AbortController | null>(null);
  const hasConsumedScanQuotaRef = useRef(false);

  const l = translations[lang].portalLedger;

  const effectiveCreditTerms =
    creditTerms === 'Custom'
      ? customCreditDays.trim()
        ? `${customCreditDays.trim()} Days`
        : ''
      : creditTerms;

  useEffect(() => {
    setDueDate(computeAutoDueDate(date, effectiveCreditTerms));
  }, [date, effectiveCreditTerms]);

  useEffect(() => {
    setActiveFile(file);
  }, [file]);

  useEffect(() => {
    if (!priceCheckPrompt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        e.stopPropagation();
        setPriceCheckPrompt(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [priceCheckPrompt, saving]);

  const resetFormDefaults = () => {
    const todayStr = new Date().toISOString().slice(0, 10);
    setSupplier('');
    setAccountNumber('');
    accountNumberEditedRef.current = false;
    setInvoiceNumber('');
    setDate(todayStr);
    setCreditTerms('COD');
    setCustomCreditDays('');
    setDueDate('');
    setCurrency(defaultCurrency || 'JMD');
    setItems([]);
    returnedItemsRef.current = [];
    invoiceTaxModeRef.current = undefined;
    setReturnsTotal(0);
    setTaxAmount('0');
    setCreditNoteAmount('0.00');
    setGrossTotal(0);
    setTotal('0.00');
  };

  useEffect(() => {
    if (!activeFile) return;
    let cancelled = false;
    let activePreviewUrl = '';

    scanAbortRef.current?.abort();
    hasConsumedScanQuotaRef.current = false;
    setStage('quality_check');
    setPrepared(null);
    setScanWarning(null);
    setError(null);
    setSaving(false);
    setDuplicateMatch(null);
    setRotation(0);
    setIsRotating(false);
    setHasRotatedSinceScan(false);
    setPreviewZoom(1);
    setPreviewPan({ x: 0, y: 0 });
    setIsPanningPreview(false);
    panDragStartRef.current = null;
    resetFormDefaults();

    prepareReceiptImageFile(activeFile)
      .then((prep) => {
        if (cancelled) {
          URL.revokeObjectURL(prep.previewUrl);
          return;
        }
        activePreviewUrl = prep.previewUrl;
        activePreviewUrlRef.current = prep.previewUrl;
        setPrepared(prep);
      })
      .catch(() => {
        if (cancelled) return;
        setError(
          lang === 'zh'
            ? '无法读取所选图片文件，请选择 JPG 或 PNG 图片。'
            : 'Could not read the selected image file. Please choose a valid JPG or PNG image.',
        );
      });

    return () => {
      cancelled = true;
      scanAbortRef.current?.abort();
      if (activePreviewUrlRef.current) {
        URL.revokeObjectURL(activePreviewUrlRef.current);
        activePreviewUrlRef.current = '';
      } else if (activePreviewUrl) {
        URL.revokeObjectURL(activePreviewUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFile]);

  const runAutoScan = async () => {
    if (!prepared) return;
    scanAbortRef.current?.abort();
    const controller = new AbortController();
    scanAbortRef.current = controller;

    setStage('scanning');
    setScanWarning(null);
    setError(null);
    setHasRotatedSinceScan(false);
    setScanStatus(
      lang === 'zh'
        ? '正在自动扫描发票字段与明细…'
        : 'Scanning invoice fields & line items…',
    );

    try {
      const rules = await loadExtractionRules(ownerUid).catch(() => null);
      if (controller.signal.aborted) return;
      const knownSuppliersHint = buildKnownSuppliersPromptHint(
        existingSuppliers,
        rules,
      );
      const rawExtracted = await extractInvoiceFromImage(
        prepared,
        defaultCurrency || 'JMD',
        controller.signal,
        {
          knownSuppliersHint,
          knownSuppliers: existingSuppliers.map((s) => s.name).filter(Boolean),
        },
      );
      if (controller.signal.aborted) return;
      const extracted = applyExtractionMemory(rawExtracted, rules);
      const nextSupplier = extracted.companyName || '';
      setSupplier(nextSupplier);
      accountNumberEditedRef.current = false;
      const extractedAcct = String(extracted.accountNumber || '').trim();
      const matchedSupAcct = getSavedSupplierAccountNumber(
        matchSupplierProfileByName(nextSupplier, existingSuppliers),
      );
      setAccountNumber(extractedAcct || matchedSupAcct);
      setInvoiceNumber(extracted.invoiceNumber || '');
      const nextDate =
        parseInvoiceDateToISO(extracted.invoiceDate) || formatTodayLocalISO();
      setDate(nextDate);
      const parsedTerms = parseCreditTermsSelection(
        String(extracted.creditTerms || ''),
      );
      setCreditTerms(parsedTerms.selectedTerm);
      setCustomCreditDays(parsedTerms.customDays);
      const nextTermsStr =
        parsedTerms.selectedTerm === 'Custom'
          ? parsedTerms.customDays
            ? `${parsedTerms.customDays} Days`
            : ''
          : parsedTerms.selectedTerm;
      setDueDate(computeAutoDueDate(nextDate, nextTermsStr));
      setCurrency(extracted.currency || defaultCurrency || 'JMD');
      setCreditNoteAmount('0.00');
      const mappedExtracted: EditableLineItem[] = extracted.items.map((rawIt, idx) => {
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
          _uid: makeLineItemUid(idx),
          itemCode: it.itemCode || undefined,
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
      originalItemsRef.current = mappedExtracted.map((it) => ({ ...it }));
      setItems(mappedExtracted);
      returnedItemsRef.current = Array.isArray(extracted.returnedItems)
        ? extracted.returnedItems.map((it) => ({
            itemCode: it.itemCode || undefined,
            nameEn: it.nameEn,
            nameZh: it.nameZh || it.nameEn,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            totalPrice: it.totalPrice,
          }))
        : [];
      setReturnsTotal(Math.max(0, Number(extracted.returnsTotal) || 0));
      setTaxAmount(String((extracted.taxAmount || 0).toFixed(2)));
      invoiceTaxModeRef.current = extracted.invoiceTaxMode;
      const ocrTotal = Math.max(0, Number(extracted.total) || 0);
      setGrossTotal(ocrTotal);
      setTotal(ocrTotal.toFixed(2));
      setFieldConfidences(extracted.fieldConfidences ?? null);
      setClearedValidationFields([]);
      const warningParts: string[] = [];
      if (extracted.needsTotalReview) {
        warningParts.push(
          lang === 'zh'
            ? '发票总额未识别（可能为手写），已根据明细自动推算，请核对后保存。'
            : 'Invoice total was missing on the receipt and has been estimated from line items — please verify before saving.',
        );
      }
      if (extracted.needsDateReview) {
        warningParts.push(
          lang === 'zh'
            ? '发票日期未能自动识别，已暂用今日日期，请核对发票日期后保存。'
            : 'Invoice date could not be detected automatically — defaulted to today. Please verify the invoice date before saving.',
        );
      }
      if (warningParts.length > 0) {
        setScanWarning(warningParts.join(' '));
      }
      if (!hasConsumedScanQuotaRef.current) {
        hasConsumedScanQuotaRef.current = true;
        void incrementScanUsage(ownerUid).catch(() => { });
        onScanConsumed?.();
      }
      setStage('review');
    } catch (aiErr) {
      if (controller.signal.aborted) return;
      const msg =
        aiErr instanceof Error &&
        (aiErr.message.includes('failed-precondition') ||
          aiErr.message.includes('not configured'))
          ? lang === 'zh'
            ? '未配置自动扫描，请手动核对并填写发票信息。'
            : 'Auto-scan is not configured. Please enter the invoice fields manually.'
          : lang === 'zh'
            ? '自动扫描未能完成，您可以手动填写并保存发票。'
            : 'Could not extract fields automatically. You can enter them manually below.';
      setScanWarning(msg);
      resetFormDefaults();
      setStage('review');
    }
  };

  const enterManually = () => {
    scanAbortRef.current?.abort();
    setScanWarning(null);
    setError(null);
    resetFormDefaults();
    setStage('review');
  };

  const handleRotate90 = async () => {
    if (!prepared || isRotating) return;
    setPreviewPan({ x: 0, y: 0 });
    if (activeFile && isPdfFile(activeFile)) {
      setRotation((prev) => (prev + 90) % 360);
      return;
    }
    setIsRotating(true);
    try {
      const rotated = await rotatePreparedImageClockwise90(prepared);
      if (activePreviewUrlRef.current) {
        URL.revokeObjectURL(activePreviewUrlRef.current);
      }
      activePreviewUrlRef.current = rotated.previewUrl;
      setPrepared(rotated);
      setRotation(0);
      if (stage === 'review') {
        setHasRotatedSinceScan(true);
      }
    } catch {
      setRotation((prev) => (prev + 90) % 360);
    } finally {
      setIsRotating(false);
    }
  };

  useEffect(() => {
    if (!file) {
      setPreviewZoom(1);
      setPreviewPan({ x: 0, y: 0 });
      setIsPanningPreview(false);
      panDragStartRef.current = null;
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || saving || e.defaultPrevented) return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'SELECT' || activeTag === 'INPUT' || activeTag === 'TEXTAREA') {
        return;
      }
      if (duplicateMatch) {
        setDuplicateMatch(null);
        return;
      }
      const hasEdits =
        Boolean(supplier.trim()) ||
        Boolean(invoiceNumber.trim()) ||
        items.length > 0;
      if (!hasEdits) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [file, saving, duplicateMatch, onClose]);

  if (!file) return null;

  const recalculateTotals = (nextItems: InvoiceLineItem[], nextTaxStr = taxAmount) => {
    const itemsSubtotal = nextItems.reduce(
      (sum, it) => sum + (Number(it.totalPrice) || 0),
      0,
    );
    const hasInclusiveLines = nextItems.some((it) => it.taxMode === 'tax_inclusive');
    const hasExclusiveLines = nextItems.some((it) => it.taxMode === 'tax_exclusive');
    const isTaxAlreadyEmbedded =
      invoiceTaxModeRef.current === 'tax_inclusive' ||
      invoiceTaxModeRef.current === 'mixed' ||
      (hasInclusiveLines && !hasExclusiveLines);
    const parsedTax = isTaxAlreadyEmbedded ? 0 : Number(nextTaxStr) || 0;
    const cleanReturns = Math.abs(Number(returnsTotal) || 0);
    const nextGross = Math.max(
      0,
      Number((itemsSubtotal - cleanReturns + parsedTax).toFixed(2)),
    );
    setGrossTotal(nextGross);
    const parsedCredit = Math.max(0, Number(creditNoteAmount) || 0);
    setTotal(Math.max(0, nextGross - parsedCredit).toFixed(2));
  };

  const handleItemChange = (
    idx: number,
    field: 'itemCode' | 'nameEn' | 'quantity' | 'unitPrice' | 'totalPrice',
    value: string,
  ) => {
    const confFieldMap: Record<typeof field, string> = {
      itemCode: 'code',
      nameEn: 'description',
      quantity: 'quantity',
      unitPrice: 'unit_price',
      totalPrice: 'total_amount',
    };
    clearValidationField(`line_item[${idx}].${confFieldMap[field]}`);
    const next = items.map((it, i) => {
      if (i !== idx) return it;
      if (field === 'nameEn') {
        return { ...it, nameEn: value, nameZh: it.nameZh || value };
      }
      if (field === 'itemCode') {
        return { ...it, itemCode: value };
      }
      const num = Number(value) || 0;
      const updated = { ...it, [field]: num };
      if (field === 'quantity' || field === 'unitPrice') {
        updated.totalPrice = +(updated.quantity * updated.unitPrice).toFixed(2);
      }
      return updated;
    });
    setItems(next);
    recalculateTotals(next);
  };

  const handleAddItem = () => {
    const newItem: EditableLineItem = {
      _uid: makeLineItemUid(),
      nameEn: '',
      nameZh: '',
      quantity: 1,
      unitPrice: 0,
      totalPrice: 0,
    };
    originalItemsRef.current = [{ ...newItem }, ...originalItemsRef.current];
    setItems((prev) => [newItem, ...prev]);
    setActiveItemInputIdx((prev) => (prev === null ? null : prev + 1));
  };

  const handleRemoveItem = (idx: number) => {
    originalItemsRef.current = originalItemsRef.current.filter((_, i) => i !== idx);
    const next = items.filter((_, i) => i !== idx);
    setItems(next);
    setActiveItemInputIdx((prev) => {
      if (prev === null) return null;
      if (prev === idx) return null;
      return idx < prev ? prev - 1 : prev;
    });
    recalculateTotals(next);
  };

  const findDuplicate = (): InvoiceRecord | null => {
    const normSup = supplier
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
    const normInv = invoiceNumber.trim().toLowerCase();
    if (!normSup || isPlaceholderInvoiceNo(normInv)) return null;
    return (
      allInvoices.find((inv) => {
        const invSup = String(inv.supplier || '')
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '');
        const invNo = String(inv.invoiceNumber || '').trim().toLowerCase();
        return invSup === normSup && invNo === normInv;
      }) || null
    );
  };

  const executeSave = async (allowDuplicate = false, skipPriceCheck = false) => {
    if (saving) return;
    const hadOpenItemInput = activeItemInputIdx !== null;
    if (hadOpenItemInput) {
      if (
        typeof document !== 'undefined' &&
        document.activeElement instanceof HTMLElement
      ) {
        document.activeElement.blur();
      }
      setActiveItemInputIdx(null);
    }
    const cleanSupplier = supplier.trim();
    const cleanInvoiceNo = invoiceNumber.trim();
    const cleanDate = date.trim();
    const cleanTerms = effectiveCreditTerms.trim();
    const parsedTotalNum = Number(total);

    if (
      !cleanSupplier ||
      !cleanInvoiceNo ||
      !cleanDate ||
      !cleanTerms ||
      total.trim() === '' ||
      !Number.isFinite(parsedTotalNum) ||
      parsedTotalNum < 0
    ) {
      setError(
        lang === 'zh'
          ? '请填写所有必填字段：供应商名称、发票号、发票日期、账期条件和发票总额。'
          : 'Please complete all required fields: Supplier Name, Invoice #, Invoice Date, Credit Terms, and Invoice Total.',
      );
      return;
    }

    if (!allowDuplicate) {
      const dup = findDuplicate();
      if (dup) {
        setDuplicateMatch(dup);
        return;
      }
    }

    const cleanItems = items
      .filter((it) => it.nameEn.trim() || it.nameZh.trim())
      .map((it) => ({
        ...(it.itemCode?.trim() ? { itemCode: it.itemCode.trim() } : {}),
        nameEn: it.nameEn.trim() || it.nameZh.trim(),
        nameZh: it.nameZh.trim() || it.nameEn.trim(),
        quantity: Number(it.quantity) || 1,
        unitPrice: Number(it.unitPrice) || 0,
        totalPrice: Number(it.totalPrice) || 0,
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
      }));

    const parsedTax = Number(taxAmount) || 0;
    const parsedCreditNote = Math.max(0, Number(creditNoteAmount) || 0);
    const parsedNetTotal = Math.max(0, Number(total) || 0);
    const effectiveOriginalTotal = Number(
      Math.max(grossTotal, parsedNetTotal + parsedCreditNote).toFixed(2),
    );

    const normCleanSup = cleanSupplier.toLowerCase().replace(/[^a-z0-9]/g, '');
    const matchedSup = existingSuppliers.find(
      (s) =>
        String(s.name || '')
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '') === normCleanSup,
    );
    const saveTimeCheck = evaluatePreSavePriceChecks({
      supplier: cleanSupplier,
      currency: currency.trim().toUpperCase() || defaultCurrency || 'JMD',
      items,
      invoiceTotal: effectiveOriginalTotal,
      taxAmount: parsedTax,
      creditNoteAmount: parsedCreditNote,
      returnsTotal,
      existingInvoices: allInvoices,
      supplierSkuAliases: matchedSup?.skuAliases,
      lang,
    });

    if (!skipPriceCheck) {
      if (saveTimeCheck.hasIssues) {
        setDuplicateMatch(null);
        setPriceCheckPrompt(saveTimeCheck);
        return;
      }
      if (hadOpenItemInput) {
        setError(
          lang === 'zh'
            ? '已应用当前行项目修改，请核对后再点击保存。'
            : 'Apply open item edit before saving — your changes have been committed for review.',
        );
        return;
      }
    }

    const hasPriceSpike = saveTimeCheck.issues.some((i) => i.priceSpike);
    const priceSpikePercent = saveTimeCheck.issues.reduce(
      (max, i) => Math.max(max, Number(i.spikePercent) || 0),
      0,
    );
    const hasDiscrepancy =
      saveTimeCheck.issues.some(
        (i) => i.lineTotalAsUnitPrice || i.mathMismatch,
      ) || Boolean(saveTimeCheck.subtotalWarning);
    const itemsSum = cleanItems.reduce((s, it) => s + it.totalPrice, 0);
    const computedSubtotal =
      cleanItems.length > 0
        ? itemsSum
        : Math.max(0, effectiveOriginalTotal - parsedTax);

    const normalizedTerms = /^cod$/i.test(cleanTerms)
      ? 'COD'
      : /^cbd$/i.test(cleanTerms)
        ? 'CBD'
        : cleanTerms;
    const autoStatus: 'paid' | 'due' = parsedNetTotal <= 0 ? 'paid' : 'due';
    const computedDueDate = isImmediatePaymentTerms(normalizedTerms)
      ? ''
      : dueDate.trim() || computeAutoDueDate(cleanDate, normalizedTerms);

    setSaving(true);
    setError(null);
    try {
      const res = await saveScannedInvoiceWithImage(
        ownerUid,
        {
          supplier: cleanSupplier,
          ...(accountNumber.trim()
            ? { accountNumber: accountNumber.trim() }
            : {}),
          invoiceNumber: cleanInvoiceNo,
          date: cleanDate,
          dueDate: computedDueDate,
          creditTerms: normalizedTerms,
          currency: currency.trim().toUpperCase() || defaultCurrency || 'JMD',
          status: autoStatus,
          paymentConfirmationNumber:
            autoStatus === 'paid' ? 'CREDIT-NOTE' : null,
          items: cleanItems,
          subtotal: computedSubtotal,
          ...(returnsTotal > 0 ? { returnsTotal } : {}),
          taxAmount: parsedTax,
          ...(invoiceTaxModeRef.current
            ? { invoiceTaxMode: invoiceTaxModeRef.current }
            : {}),
          originalTotal: effectiveOriginalTotal,
          creditNoteAmount: parsedCreditNote,
          total: parsedNetTotal,
          scannedByActor: 'Admin',
          isDuplicate: allowDuplicate,
          hasPriceSpike,
          priceSpikePercent,
          hasDiscrepancy,
          extractionValidation: liveValidation,
        },
        prepared?.blob ?? null,
        existingSuppliers,
      );
      setDuplicateMatch(null);
      onSaved(res.invoice, res.createdSupplier);
      onClose();
    } catch (err) {
      setError(
        formatFriendlyErrorMessage(
          err,
          lang === 'zh'
            ? '保存发票失败，请重试。'
            : 'Could not save invoice. Please try again.',
          lang,
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-invoice-modal-title"
    >
      <div
        className="relative flex max-h-[88dvh] sm:max-h-[90dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0 flex-1">
            <h3
              id="upload-invoice-modal-title"
              className="flex items-center gap-2 text-base font-bold text-[#0F172A]"
            >
              <ScanLine className="h-4 w-4 text-[#3B6E9C]" />
              <span>
                {lang === 'zh'
                  ? '上传并扫描发票'
                  : 'Upload & Scan Invoice'}
              </span>
            </h3>
            <p className="mt-0.5 truncate font-mono text-xs text-[#64748B]">
              {activeFile?.name || file.name}
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label={l.cancelBtn}
            className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-[#E2E8F0] hover:text-[#0F172A] cursor-pointer disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto lg:grid lg:grid-cols-12 lg:overflow-hidden">
          {/* Left: Uploaded Receipt Preview */}
          <div className="flex flex-col border-b border-[#E2E8F0] bg-[#F8FAFC] p-4 lg:col-span-5 lg:min-h-0 lg:border-b-0 lg:border-r">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                {lang === 'zh' ? '发票原图预览' : 'Receipt Image Preview'}
              </span>
              {prepared && (
                <div className="flex items-center gap-1.5">
                  <div className="inline-flex h-7 items-center rounded-lg border border-[#E2E8F0] bg-white p-0.5">
                    <button
                      type="button"
                      disabled={previewZoom <= 1}
                      onClick={() =>
                        setPreviewZoom((prev) => {
                          const next = Math.max(1, +(prev - 0.25).toFixed(2));
                          if (next <= 1) setPreviewPan({ x: 0, y: 0 });
                          return next;
                        })
                      }
                      aria-label={lang === 'zh' ? '缩小' : 'Zoom out'}
                      title={lang === 'zh' ? '缩小' : 'Zoom out'}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#475569] transition hover:bg-[#F1F5F9] hover:text-[#3B6E9C] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewZoom(1);
                        setPreviewPan({ x: 0, y: 0 });
                        setIsPanningPreview(false);
                        panDragStartRef.current = null;
                      }}
                      title={lang === 'zh' ? '重置缩放' : 'Reset zoom'}
                      className="min-w-[42px] px-1 text-center font-mono text-[11px] font-semibold text-[#475569] transition hover:text-[#3B6E9C] cursor-pointer"
                    >
                      {Math.round(previewZoom * 100)}%
                    </button>
                    <button
                      type="button"
                      disabled={previewZoom >= 3}
                      onClick={() =>
                        setPreviewZoom((prev) =>
                          Math.min(3, +(prev + 0.25).toFixed(2)),
                        )
                      }
                      aria-label={lang === 'zh' ? '放大' : 'Zoom in'}
                      title={lang === 'zh' ? '放大' : 'Zoom in'}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#475569] transition hover:bg-[#F1F5F9] hover:text-[#3B6E9C] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={isRotating || stage === 'scanning'}
                    onClick={() => void handleRotate90()}
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2 text-[11px] font-semibold text-[#475569] transition hover:border-[#3B6E9C] hover:text-[#3B6E9C] cursor-pointer disabled:opacity-50"
                  >
                    {isRotating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RotateCw className="h-3.5 w-3.5" />
                    )}
                    <span>{lang === 'zh' ? '旋转 90°' : 'Rotate 90°'}</span>
                  </button>
                  {stage === 'review' && hasRotatedSinceScan && (
                    <button
                      type="button"
                      disabled={isRotating || saving}
                      onClick={() => void runAutoScan()}
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#3B6E9C] bg-[#F0F9FF] px-2 text-[11px] font-bold text-[#1C608C] transition hover:bg-[#3B6E9C] hover:text-white cursor-pointer disabled:opacity-50"
                    >
                      <ScanLine className="h-3.5 w-3.5" />
                      <span>{lang === 'zh' ? '重新扫描' : 'Re-scan'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
            <div
              onDoubleClick={() => {
                if (!prepared) return;
                if (previewZoom > 1) {
                  setPreviewZoom(1);
                  setPreviewPan({ x: 0, y: 0 });
                  setIsPanningPreview(false);
                  panDragStartRef.current = null;
                } else {
                  setPreviewZoom(2);
                }
              }}
              onWheel={(e) => {
                if (!prepared) return;
                e.preventDefault();
                if (e.deltaY < 0) {
                  setPreviewZoom((prev) =>
                    Math.min(3, +(prev + 0.25).toFixed(2)),
                  );
                } else if (e.deltaY > 0) {
                  setPreviewZoom((prev) => {
                    const next = Math.max(1, +(prev - 0.25).toFixed(2));
                    if (next <= 1) setPreviewPan({ x: 0, y: 0 });
                    return next;
                  });
                }
              }}
              onMouseDown={(e) => {
                if (!prepared || previewZoom <= 1) return;
                e.preventDefault();
                setIsPanningPreview(true);
                panDragStartRef.current = {
                  x: e.clientX,
                  y: e.clientY,
                  originX: previewPan.x,
                  originY: previewPan.y,
                };
              }}
              onMouseMove={(e) => {
                if (!isPanningPreview || !panDragStartRef.current) return;
                setPreviewPan({
                  x:
                    panDragStartRef.current.originX +
                    (e.clientX - panDragStartRef.current.x),
                  y:
                    panDragStartRef.current.originY +
                    (e.clientY - panDragStartRef.current.y),
                });
              }}
              onMouseUp={() => {
                setIsPanningPreview(false);
                panDragStartRef.current = null;
              }}
              onMouseLeave={() => {
                setIsPanningPreview(false);
                panDragStartRef.current = null;
              }}
              onTouchStart={(e) => {
                if (!prepared || previewZoom <= 1 || e.touches.length !== 1) return;
                const touch = e.touches[0];
                setIsPanningPreview(true);
                panDragStartRef.current = {
                  x: touch.clientX,
                  y: touch.clientY,
                  originX: previewPan.x,
                  originY: previewPan.y,
                };
              }}
              onTouchMove={(e) => {
                if (
                  !isPanningPreview ||
                  !panDragStartRef.current ||
                  e.touches.length !== 1
                ) {
                  return;
                }
                const touch = e.touches[0];
                setPreviewPan({
                  x:
                    panDragStartRef.current.originX +
                    (touch.clientX - panDragStartRef.current.x),
                  y:
                    panDragStartRef.current.originY +
                    (touch.clientY - panDragStartRef.current.y),
                });
              }}
              onTouchEnd={() => {
                setIsPanningPreview(false);
                panDragStartRef.current = null;
              }}
              className={`flex min-h-[180px] max-h-[240px] select-none items-center justify-center overflow-hidden rounded-xl border border-[#E2E8F0] bg-white p-3 lg:min-h-[240px] lg:max-h-none lg:flex-1 ${
                previewZoom > 1
                  ? isPanningPreview
                    ? 'cursor-grabbing'
                    : 'cursor-grab'
                  : prepared
                    ? 'cursor-zoom-in'
                    : ''
              }`}
            >
              {prepared ? (
                <img
                  src={prepared.previewUrl}
                  alt={activeFile?.name || file.name}
                  draggable={false}
                  style={{
                    transform: `translate(${previewPan.x}px, ${previewPan.y}px) scale(${previewZoom}) rotate(${rotation}deg)`,
                  }}
                  className={`max-h-[210px] w-auto rounded-lg object-contain lg:max-h-[58vh] ${
                    isPanningPreview ? '' : 'transition-transform duration-150'
                  }`}
                />
              ) : (
                <Loader2 className="h-6 w-6 animate-spin text-[#3B6E9C]" />
              )}
            </div>
          </div>

          <input
            ref={swapFileInputRef}
            type="file"
            accept="image/*,application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              const next = e.target.files?.[0];
              e.target.value = '';
              if (next) setActiveFile(next);
            }}
          />

          {/* Right: Step 1 Quality Check, Step 2 Scan Choice, Scanning, OR Step 3 Review */}
          {stage === 'quality_check' ? (
            <div className="flex flex-col items-center justify-center gap-5 p-6 text-center sm:p-8 lg:col-span-7 lg:min-h-0">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F0F9FF] text-[#3B6E9C]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div className="max-w-md">
                <span className="inline-flex rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-[#475569]">
                  {lang === 'zh' ? '第 1 步 / 共 3 步' : 'Step 1 of 3'}
                </span>
                <h4 className="mt-2.5 text-base font-bold text-[#0F172A]">
                  {lang === 'zh'
                    ? '发票是否平整、光线充足且清晰？'
                    : 'Is the invoice flat, well-lit, and clear?'}
                </h4>
                <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
                  {lang === 'zh'
                    ? '请先确认供应商名称、发票号、商品明细和总金额清晰可读，再继续扫描或录入。'
                    : 'Confirm that supplier details, line items, and totals are legible before continuing.'}
                </p>
                {error && (
                  <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
                    {error}
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => swapFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-bold text-[#475569] transition hover:border-[#3B6E9C] hover:text-[#3B6E9C] cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>
                    {lang === 'zh' ? '重新选择图片' : 'Choose Another Image'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={!prepared || isRotating}
                  onClick={() => void handleRotate90()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-bold text-[#475569] transition hover:border-[#3B6E9C] hover:text-[#3B6E9C] cursor-pointer disabled:opacity-50"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  <span>{lang === 'zh' ? '旋转 90°' : 'Rotate 90°'}</span>
                </button>
                <button
                  type="button"
                  disabled={!prepared || isRotating}
                  onClick={() => setStage('scan_choice')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#3B6E9C] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#2F5A82] cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    {lang === 'zh' ? '清晰，继续' : 'Yes, Image is Clear'}
                  </span>
                </button>
              </div>
            </div>
          ) : stage === 'scan_choice' ? (
            <div className="flex flex-col items-center justify-center gap-5 p-6 text-center sm:p-8 lg:col-span-7 lg:min-h-0">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F0F9FF] text-[#3B6E9C]">
                <ScanLine className="h-6 w-6" />
              </div>
              <div className="max-w-md">
                <span className="inline-flex rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-[#475569]">
                  {lang === 'zh' ? '第 2 步 / 共 3 步' : 'Step 2 of 3'}
                </span>
                <h4 className="mt-2.5 text-base font-bold text-[#0F172A]">
                  {lang === 'zh'
                    ? '选择发票录入方式'
                    : 'How would you like to record this invoice?'}
                </h4>
              </div>
              <div className="grid w-full max-w-md gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => void runAutoScan()}
                  className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#3B6E9C]/30 bg-[#F0F9FF] p-4 text-center transition hover:border-[#3B6E9C] hover:bg-[#E0F2FE] cursor-pointer"
                >
                  <ScanLine className="h-5 w-5 text-[#3B6E9C]" />
                  <span className="text-xs font-bold text-[#0F172A]">
                    {lang === 'zh' ? '自动扫描' : 'Auto Scan'}
                  </span>
                  <span className="text-[11px] text-[#475569]">
                    {lang === 'zh'
                      ? '自动提取供应商、税额与明细'
                      : 'Automatically extract fields & items'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={enterManually}
                  className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#E2E8F0] bg-white p-4 text-center transition hover:border-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  <FileEdit className="h-5 w-5 text-[#475569]" />
                  <span className="text-xs font-bold text-[#0F172A]">
                    {lang === 'zh' ? '手动输入' : 'Enter Manually'}
                  </span>
                  <span className="text-[11px] text-[#64748B]">
                    {lang === 'zh'
                      ? '直接填写表单'
                      : 'Fill out the invoice form directly'}
                  </span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setStage('quality_check')}
                className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                {lang === 'zh' ? '← 返回图片检查' : '← Back to Image Check'}
              </button>
            </div>
          ) : stage === 'scanning' ? (
            <div className="flex flex-col items-center justify-center gap-4 p-8 text-center lg:col-span-7 lg:min-h-0">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F0F9FF] text-[#3B6E9C]">
                <Loader2 className="h-7 w-7 animate-spin" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#0F172A]">
                  {scanStatus ||
                    (lang === 'zh' ? '正在扫描发票…' : 'Scanning invoice…')}
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  {lang === 'zh'
                    ? '正在识别供应商、发票号、日期、税额与商品明细'
                    : 'Identifying supplier, invoice #, date, tax, and line items'}
                </p>
              </div>
              <button
                type="button"
                onClick={enterManually}
                className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#475569] transition hover:border-[#3B6E9C] hover:text-[#3B6E9C] cursor-pointer"
              >
                {lang === 'zh' ? '跳过并手动填写' : 'Skip & Enter Manually'}
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void executeSave(false);
              }}
              className="flex flex-col lg:col-span-7 lg:min-h-0 lg:overflow-hidden"
            >
              <div className="space-y-4 p-4 sm:p-6 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                {scanWarning && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
                    {scanWarning}
                  </div>
                )}
                {error && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
                    {error}
                  </div>
                )}

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#475569]">
                      {l.editSupplierLabel}
                    </label>
                    <SupplierCombobox
                      value={supplier}
                      onChange={(nextVal) => {
                        setSupplier(nextVal);
                        clearValidationField('merchant_details/merchant_name');
                        if (!accountNumberEditedRef.current && !accountNumber.trim()) {
                          const matchedAcct = getSavedSupplierAccountNumber(
                            matchSupplierProfileByName(nextVal, existingSuppliers),
                          );
                          if (matchedAcct) setAccountNumber(matchedAcct);
                        }
                      }}
                      onSelect={(selectedName) => {
                        if (!accountNumberEditedRef.current && !accountNumber.trim()) {
                          const matchedAcct = getSavedSupplierAccountNumber(
                            matchSupplierProfileByName(selectedName, existingSuppliers),
                          );
                          if (matchedAcct) setAccountNumber(matchedAcct);
                        }
                      }}
                      suppliers={savedSupplierPool}
                      lang={lang}
                      required
                      ariaLabel={l.editSupplierLabel}
                      placeholder={
                        lang === 'zh' ? '输入供应商名称' : 'e.g. Wisynco Group Ltd.'
                      }
                    />
                    {validationReasonByField.get('merchant_details/merchant_name') && (
                      <p className="mt-1 text-[11px] font-medium text-amber-800">
                        {validationReasonByField.get('merchant_details/merchant_name')}
                      </p>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#475569]">
                      {lang === 'zh' ? '账户号（可选）' : 'Account # (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={accountNumber}
                      onChange={(e) => {
                        accountNumberEditedRef.current = true;
                        setAccountNumber(e.target.value);
                        clearValidationField('customer_details/customer_number');
                      }}
                      placeholder={lang === 'zh' ? '可选，例如 1003516' : 'Optional, e.g. 1003516'}
                      className={`mt-1.5 h-10 w-full rounded-xl border px-3.5 font-mono text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#3B6E9C] focus:bg-white focus:outline-none ${
                        validationReasonByField.has('customer_details/customer_number')
                          ? 'border-amber-400 bg-amber-50/40'
                          : 'border-[#E2E8F0] bg-[#F8FAFC]'
                      }`}
                    />
                    {validationReasonByField.get('customer_details/customer_number') && (
                      <p className="mt-1 text-[11px] font-medium text-amber-800">
                        {validationReasonByField.get('customer_details/customer_number')}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#475569]">
                      {l.editInvoiceNoLabel}
                    </label>
                    <input
                      type="text"
                      required
                      value={invoiceNumber}
                      onChange={(e) => {
                        setInvoiceNumber(e.target.value);
                        clearValidationField('invoice_details/invoice_number');
                      }}
                      className={`mt-1.5 h-10 w-full rounded-xl border px-3.5 font-mono text-sm text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none ${
                        validationReasonByField.has('invoice_details/invoice_number')
                          ? 'border-amber-400 bg-amber-50/40'
                          : 'border-[#E2E8F0] bg-[#F8FAFC]'
                      }`}
                    />
                    {validationReasonByField.get('invoice_details/invoice_number') && (
                      <p className="mt-1 text-[11px] font-medium text-amber-800">
                        {validationReasonByField.get('invoice_details/invoice_number')}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#475569]">
                      {lang === 'zh' ? '币种' : 'Currency'}
                    </label>
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 font-mono text-sm font-semibold text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                    >
                      {['JMD', 'USD', 'CAD', 'GBP', 'EUR'].map((curr) => (
                        <option key={curr} value={curr}>
                          {curr}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#475569]">
                      {l.editDateLabel}
                    </label>
                    <div className="relative mt-1.5">
                      <div
                        className={`flex h-10 w-full items-center justify-between rounded-xl border pl-3.5 pr-3 font-mono text-sm text-[#0F172A] ${
                          validationReasonByField.has('invoice_details/invoice_date')
                            ? 'border-amber-400 bg-amber-50/40'
                            : 'border-[#E2E8F0] bg-[#F8FAFC]'
                        }`}
                      >
                        <span>
                          {date ? formatAbbreviatedDate(date) : '—'}
                        </span>
                        <Calendar className="h-4 w-4 shrink-0 text-[#64748B]" />
                      </div>
                      <input
                        ref={dateInputRef}
                        type="date"
                        required
                        value={date}
                        onChange={(e) => {
                          setDate(e.target.value);
                          clearValidationField('invoice_details/invoice_date');
                        }}
                        onClick={() => {
                          try {
                            dateInputRef.current?.showPicker?.();
                          } catch {
                            // Ignore unsupported showPicker
                          }
                        }}
                        aria-label={l.editDateLabel}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      />
                    </div>
                    {validationReasonByField.get('invoice_details/invoice_date') && (
                      <p className="mt-1 text-[11px] font-medium text-amber-800">
                        {validationReasonByField.get('invoice_details/invoice_date')}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#475569]">
                      {lang === 'zh' ? '到期日' : 'Due Date'}
                    </label>
                    <div
                      aria-label={lang === 'zh' ? '到期日' : 'Due Date'}
                      className={`mt-1.5 flex h-10 w-full items-center rounded-xl border px-3.5 font-mono text-sm text-[#64748B] cursor-not-allowed select-none ${
                        validationReasonByField.has('delivery_details/payment_due_on')
                          ? 'border-amber-400 bg-amber-50/50'
                          : 'border-[#E2E8F0] bg-[#F1F5F9]'
                      }`}
                    >
                      {dueDate
                        ? formatAbbreviatedDate(dueDate)
                        : lang === 'zh'
                          ? '无到期日'
                          : 'No due date'}
                    </div>
                    {validationReasonByField.get('delivery_details/payment_due_on') && (
                      <p className="mt-1 text-[11px] font-medium text-amber-800">
                        {validationReasonByField.get('delivery_details/payment_due_on')}
                      </p>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#475569]">
                      {lang === 'zh' ? '账期条件' : 'Credit Terms'}
                    </label>
                    <div className="mt-1.5 flex items-center gap-2">
                      <select
                        required
                        value={creditTerms}
                        onChange={(e) => {
                          const nextTerm = e.target.value;
                          setCreditTerms(nextTerm);
                          clearValidationField('invoice_details/terms');
                          clearValidationField('delivery_details/payment_due_on');
                          if (nextTerm !== 'Custom') {
                            setCustomCreditDays('');
                          }
                        }}
                        className={`h-10 flex-1 rounded-xl border px-3.5 font-mono text-sm font-semibold text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none ${
                          validationReasonByField.has('invoice_details/terms')
                            ? 'border-amber-400 bg-amber-50/40'
                            : 'border-[#E2E8F0] bg-[#F8FAFC]'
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
                      {creditTerms === 'Custom' && (
                        <input
                          type="number"
                          min="0"
                          step="1"
                          required
                          value={customCreditDays}
                          onChange={(e) => setCustomCreditDays(e.target.value)}
                          placeholder={lang === 'zh' ? '天数' : 'Days'}
                          aria-label={
                            lang === 'zh' ? '自定义账期天数' : 'Custom credit days'
                          }
                          className="h-10 w-28 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-sm text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                        />
                      )}
                    </div>
                  </div>
                </div>

                {/* Line Items */}
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                      {l.editLineItemsTitle} ({items.length})
                    </h4>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => recalculateTotals(items)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#475569] transition hover:border-[#3B6E9C] hover:text-[#3B6E9C] cursor-pointer"
                      >
                        <Calculator className="h-3 w-3" />
                        <span>{l.recalculateBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleAddItem}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#3B6E9C] px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-[#2F5A82] cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                        <span>{l.addItemBtn}</span>
                      </button>
                    </div>
                  </div>

                  {items.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[#E2E8F0] py-5 text-center text-xs text-[#64748B]">
                      {l.noLineItems}
                    </p>
                  ) : (
                    <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                      {items.map((it, idx) => {
                        const lineFlagReasons = liveValidation.reasons.filter(
                          (r) => r.lineIndex === idx,
                        );
                        return (
                        <div
                          key={it._uid || `upload-item-${idx}`}
                          onFocusCapture={() => setActiveItemInputIdx(idx)}
                          onBlurCapture={() =>
                            setActiveItemInputIdx((prev) =>
                              prev === idx ? null : prev,
                            )
                          }
                          className={`grid grid-cols-12 items-center gap-2 rounded-lg border bg-white p-2 sm:grid-cols-[5.5rem_minmax(0,1fr)_4.5rem_5.75rem_6.25rem_4.25rem] ${
                            lineFlagReasons.length > 0
                              ? 'border-amber-400 bg-amber-50/30'
                              : 'border-[#E2E8F0]'
                          }`}
                        >
                          <input
                            type="text"
                            value={it.itemCode || ''}
                            onChange={(e) =>
                              handleItemChange(idx, 'itemCode', e.target.value)
                            }
                            placeholder="SKU"
                            className="col-span-4 h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 font-mono text-xs text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none sm:col-span-1"
                          />
                          <input
                            type="text"
                            value={lang === 'zh' ? it.nameZh || it.nameEn : it.nameEn}
                            onChange={(e) =>
                              handleItemChange(idx, 'nameEn', e.target.value)
                            }
                            placeholder={l.itemDescPlaceholder}
                            className={`col-span-8 h-9 rounded-lg border px-2.5 text-xs text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none sm:col-span-1 ${
                              validationReasonByField.has(`line_item[${idx}].description`)
                                ? 'border-amber-400 bg-amber-50/40'
                                : 'border-[#E2E8F0] bg-[#F8FAFC]'
                            }`}
                          />
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={it.quantity}
                            onChange={(e) =>
                              handleItemChange(idx, 'quantity', e.target.value)
                            }
                            className={`col-span-3 h-9 rounded-lg border px-2 text-right font-mono text-xs text-[#0F172A] tabular-nums focus:border-[#3B6E9C] focus:bg-white focus:outline-none sm:col-span-1 ${
                              validationReasonByField.has(`line_item[${idx}].quantity`)
                                ? 'border-amber-400 bg-amber-50/40'
                                : 'border-[#E2E8F0] bg-[#F8FAFC]'
                            }`}
                          />
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={it.unitPrice}
                            onChange={(e) =>
                              handleItemChange(idx, 'unitPrice', e.target.value)
                            }
                            className="col-span-4 h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 text-right font-mono text-xs text-[#0F172A] tabular-nums focus:border-[#3B6E9C] focus:bg-white focus:outline-none sm:col-span-1"
                          />
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={it.totalPrice}
                            onChange={(e) =>
                              handleItemChange(idx, 'totalPrice', e.target.value)
                            }
                            className={`col-span-4 h-9 rounded-lg border px-2 text-right font-mono text-xs font-bold text-[#0F172A] tabular-nums focus:border-[#3B6E9C] focus:bg-white focus:outline-none sm:col-span-1 ${
                              validationReasonByField.has(`line_item[${idx}].total_amount`)
                                ? 'border-amber-400 bg-amber-50/40'
                                : 'border-[#E2E8F0] bg-[#F8FAFC]'
                            }`}
                          />
                          {(() => {
                            const orig = originalItemsRef.current[idx];
                            const isModified = Boolean(
                              orig &&
                                (String(it.itemCode || '') !==
                                  String(orig.itemCode || '') ||
                                  String(it.nameEn || '') !==
                                    String(orig.nameEn || '') ||
                                  String(it.nameZh || '') !==
                                    String(orig.nameZh || '') ||
                                  Number(it.quantity) !==
                                    Number(orig.quantity) ||
                                  Number(it.unitPrice) !==
                                    Number(orig.unitPrice) ||
                                  Number(it.totalPrice) !==
                                    Number(orig.totalPrice)),
                            );
                            return (
                              <div className="col-span-1 flex items-center justify-end gap-1 sm:col-span-1">
                                <button
                                  type="button"
                                  disabled={!orig || !isModified}
                                  onClick={() => {
                                    if (!orig) return;
                                    const next = items.map((row, rIdx) =>
                                      rIdx === idx ? { ...orig } : row,
                                    );
                                    setItems(next);
                                    recalculateTotals(next);
                                  }}
                                  title={
                                    lang === 'zh'
                                      ? '恢复原始识别内容'
                                      : 'Reset to original extracted values'
                                  }
                                  aria-label={
                                    lang === 'zh'
                                      ? '恢复原始识别内容'
                                      : 'Reset to original extracted values'
                                  }
                                  className={`flex justify-center rounded-lg p-1.5 transition ${
                                    !orig || !isModified
                                      ? 'cursor-not-allowed text-[#CBD5E1] opacity-50'
                                      : 'cursor-pointer text-[#B45309] hover:bg-amber-50'
                                  }`}
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveItem(idx)}
                                  aria-label={l.removeItemBtn}
                                  className="flex justify-center rounded-lg p-1.5 text-[#94A3B8] transition hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            );
                          })()}
                          {lineFlagReasons.length > 0 && (
                            <p className="col-span-12 text-[11px] font-medium text-amber-800 sm:col-span-6">
                              {lineFlagReasons
                                .map((r) =>
                                  formatExtractionValidationReasonMessage(
                                    r,
                                    lang === 'zh' ? 'zh' : 'en',
                                  ),
                                )
                                .join(' • ')}
                            </p>
                          )}
                        </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Tax, Markup & Total */}
                <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#475569]">
                        {l.editTaxLabel} ({currency})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={taxAmount}
                        onChange={(e) => {
                          setTaxAmount(e.target.value);
                          clearValidationField('totals/total_gct');
                          recalculateTotals(items, e.target.value);
                        }}
                        className={`mt-1.5 h-10 w-full rounded-xl border px-3.5 text-right font-mono text-sm text-[#0F172A] tabular-nums focus:border-[#3B6E9C] focus:outline-none ${
                          validationReasonByField.has('totals/total_gct')
                            ? 'border-amber-400 bg-amber-50/40'
                            : 'border-[#E2E8F0] bg-white'
                        }`}
                      />
                      {validationReasonByField.get('totals/total_gct') && (
                        <p className="mt-1 text-[11px] font-medium text-amber-800">
                          {validationReasonByField.get('totals/total_gct')}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#475569]">
                        {lang === 'zh'
                          ? `贷项通知单（可选） (${currency})`
                          : `Credit Note (Optional) (${currency})`}
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={creditNoteAmount}
                        onChange={(e) => {
                          const nextCreditStr = e.target.value;
                          setCreditNoteAmount(nextCreditStr);
                          const parsedCredit = Math.max(
                            0,
                            Number(nextCreditStr) || 0,
                          );
                          const baseTotal = Math.max(
                            grossTotal,
                            (Number(total) || 0) +
                              Math.max(0, Number(creditNoteAmount) || 0),
                          );
                          setGrossTotal(baseTotal);
                          setTotal(
                            Math.max(0, baseTotal - parsedCredit).toFixed(2),
                          );
                        }}
                        className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-right font-mono text-sm text-[#0F172A] tabular-nums focus:border-[#3B6E9C] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#475569]">
                        {l.editTotalLabel} ({currency})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={total}
                        onChange={(e) => {
                          const nextTotalStr = e.target.value;
                          setTotal(nextTotalStr);
                          clearValidationField('totals/invoice_total');
                          const parsedNet = Math.max(
                            0,
                            Number(nextTotalStr) || 0,
                          );
                          const parsedCredit = Math.max(
                            0,
                            Number(creditNoteAmount) || 0,
                          );
                          setGrossTotal(
                            Number((parsedNet + parsedCredit).toFixed(2)),
                          );
                        }}
                        className={`mt-1.5 h-10 w-full rounded-xl border px-3.5 text-right font-mono text-sm font-bold text-[#0F172A] tabular-nums focus:border-[#3B6E9C] focus:outline-none ${
                          validationReasonByField.has('totals/invoice_total')
                            ? 'border-amber-400 bg-amber-50/40'
                            : 'border-[#E2E8F0] bg-white'
                        }`}
                      />
                      {validationReasonByField.get('totals/invoice_total') && (
                        <p className="mt-1 text-[11px] font-medium text-amber-800">
                          {validationReasonByField.get('totals/invoice_total')}
                        </p>
                      )}
                    </div>
                  </div>
                  {(() => {
                    const itemsSum = items.reduce(
                      (acc, it) => acc + (Number(it.totalPrice) || 0),
                      0,
                    );
                    const parsedTax = Math.max(0, Number(taxAmount) || 0);
                    const parsedNet = Math.max(0, Number(total) || 0);
                    const parsedCredit = Math.max(
                      0,
                      Number(creditNoteAmount) || 0,
                    );
                    const effectiveGross = Math.max(
                      grossTotal,
                      parsedNet + parsedCredit,
                    );
                    const preTaxSub = resolvePreTaxSubtotal(
                      items.length > 0 ? itemsSum : 0,
                      effectiveGross,
                      parsedTax,
                    );
                    return (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2.5 text-xs">
                        <span className="text-[#64748B]">
                          {lang === 'zh' ? '税前小计' : 'Pre-tax Subtotal'}:{' '}
                          <strong className="font-mono text-[#0F172A] tabular-nums">
                            {currency}{' '}
                            {preTaxSub.toLocaleString('en-US', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </strong>
                        </span>
                      </div>
                    );
                  })()}
                </div>
              </div>

              <div className="sticky bottom-0 z-10 flex shrink-0 items-center justify-end gap-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3.5 sm:px-6 sm:py-4">
                <button
                  type="button"
                  disabled={saving}
                  onClick={onClose}
                  className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#475569] transition hover:bg-[#F1F5F9] cursor-pointer disabled:opacity-50"
                >
                  {l.cancelBtn}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#3B6E9C] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#2F5A82] cursor-pointer disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>
                    {saving
                      ? lang === 'zh'
                        ? '正在保存…'
                        : 'Saving...'
                      : lang === 'zh'
                        ? '确认并保存'
                        : 'Confirm and save'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {duplicateMatch && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/65 p-4"
          role="alertdialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <Copy className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-[#0F172A]">
                {lang === 'zh' ? '检测到重复发票' : 'Duplicate Invoice Detected'}
              </h3>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#475569]">
              {lang === 'zh'
                ? `来自 ${duplicateMatch.supplier} 的发票 #${duplicateMatch.invoiceNumber}（${formatDisplayDate(duplicateMatch.date)}）已记录在账本中。`
                : `Invoice #${duplicateMatch.invoiceNumber} from ${duplicateMatch.supplier} (${formatDisplayDate(duplicateMatch.date)}) has already been logged.`}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => setDuplicateMatch(null)}
                className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#475569] transition hover:bg-[#F1F5F9] cursor-pointer disabled:opacity-50"
              >
                {lang === 'zh' ? '取消' : 'Cancel'}
              </button>
              {onViewExistingInvoice && duplicateMatch.id && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    const matched = duplicateMatch;
                    setDuplicateMatch(null);
                    onClose();
                    onViewExistingInvoice(matched);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100 cursor-pointer disabled:opacity-50"
                >
                  <span>{lang === 'zh' ? '查看原记录' : 'View Existing'}</span>
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={() => void executeSave(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#1E293B] cursor-pointer disabled:opacity-60"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>{lang === 'zh' ? '仍然保存' : 'Save Anyway'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {priceCheckPrompt && (
        <div
          className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-950/65 p-4"
          role="alertdialog"
          aria-modal="true"
        >
          <div
            className="flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl"
          >
            <div className="shrink-0 border-b border-[#F1F5F9] px-6 pt-5 pb-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#0F172A]">
                      {lang === 'zh' ? '保存前价格核对提醒' : 'Pre-Save Price Check Alert'}
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      {lang === 'zh'
                        ? '以下项目存在单价或金额异常，请一键修正或确认继续保存。'
                        : 'Review flagged unit prices or math discrepancies before saving.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setPriceCheckPrompt(null)}
                  aria-label={
                    lang === 'zh' ? '关闭核价提醒' : 'Close price check alert'
                  }
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F1F5F9] text-[#475569] transition hover:bg-[#E2E8F0] cursor-pointer disabled:opacity-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-6 py-4">
              {priceCheckPrompt.subtotalWarning && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
                  {priceCheckPrompt.subtotalWarning}
                </div>
              )}
              {priceCheckPrompt.issues.map((issue) => (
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
                    issue.suggestedTotalPrice !== null ||
                    issue.canonicalSku) && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {issue.canonicalSku && (
                        <button
                          type="button"
                          onClick={() => {
                            let garbledSku = '';
                            const next = items.map((it, idx) => {
                              if (idx !== issue.itemIndex) return it;
                              garbledSku = String(it.itemCode || '').trim();
                              return { ...it, itemCode: issue.canonicalSku };
                            });
                            setItems(next);
                            const normSup = supplier
                              .trim()
                              .toLowerCase()
                              .replace(/[^a-z0-9]/g, '');
                            const matchedSup = existingSuppliers.find(
                              (s) =>
                                String(s.name || '')
                                  .trim()
                                  .toLowerCase()
                                  .replace(/[^a-z0-9]/g, '') === normSup,
                            );
                            if (matchedSup?.id && garbledSku && issue.canonicalSku) {
                              void saveSupplierSkuAlias(
                                ownerUid,
                                matchedSup.id,
                                garbledSku,
                                issue.canonicalSku,
                              );
                            }
                            const parsedCredit = Math.max(
                              0,
                              Number(creditNoteAmount) || 0,
                            );
                            const recheck = evaluatePreSavePriceChecks({
                              supplier: supplier.trim() || 'Unknown Supplier',
                              currency:
                                currency.trim().toUpperCase() ||
                                defaultCurrency ||
                                'JMD',
                              items: next,
                              invoiceTotal: Math.max(
                                grossTotal,
                                (Number(total) || 0) + parsedCredit,
                              ),
                              taxAmount: Number(taxAmount) || 0,
                              creditNoteAmount: parsedCredit,
                              returnsTotal,
                              existingInvoices: allInvoices,
                              supplierSkuAliases: matchedSup?.skuAliases,
                              lang,
                            });
                            setPriceCheckPrompt(recheck.hasIssues ? recheck : null);
                          }}
                          className="rounded-lg border border-teal-700 bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-teal-800 transition hover:bg-teal-100 cursor-pointer"
                        >
                          {lang === 'zh'
                            ? `关联 SKU: ${issue.canonicalSku}`
                            : `Link to ${issue.canonicalSku}`}
                        </button>
                      )}
                      {typeof issue.suggestedQty === 'number' && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextQty = issue.suggestedQty as number;
                            const next = items.map((it, idx) =>
                              idx === issue.itemIndex
                                ? { ...it, quantity: nextQty }
                                : it,
                            );
                            setItems(next);
                            const parsedCredit = Math.max(
                              0,
                              Number(creditNoteAmount) || 0,
                            );
                            const recheck = evaluatePreSavePriceChecks({
                              supplier: supplier.trim() || 'Unknown Supplier',
                              currency:
                                currency.trim().toUpperCase() ||
                                defaultCurrency ||
                                'JMD',
                              items: next,
                              invoiceTotal: Math.max(
                                grossTotal,
                                (Number(total) || 0) + parsedCredit,
                              ),
                              taxAmount: Number(taxAmount) || 0,
                              creditNoteAmount: parsedCredit,
                              returnsTotal,
                              existingInvoices: allInvoices,
                              lang,
                            });
                            setPriceCheckPrompt(recheck.hasIssues ? recheck : null);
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
                            const next = items.map((it, idx) => {
                              if (idx !== issue.itemIndex) return it;
                              const nextTotal =
                                Number(it.totalPrice) > 0
                                  ? Number(it.totalPrice)
                                  : Math.round(
                                      (issue.suggestedUnitPrice || 0) *
                                        issue.quantity *
                                        100,
                                    ) / 100;
                              return {
                                ...it,
                                unitPrice: issue.suggestedUnitPrice || 0,
                                totalPrice: nextTotal,
                              };
                            });
                            setItems(next);
                            recalculateTotals(next);
                            const parsedCredit = Math.max(
                              0,
                              Number(creditNoteAmount) || 0,
                            );
                            const nextItemsSum = next.reduce(
                              (sum, it) => sum + (Number(it.totalPrice) || 0),
                              0,
                            );
                            const nextGross = Math.max(
                              0,
                              Number(
                                (nextItemsSum + (Number(taxAmount) || 0)).toFixed(2),
                              ),
                            );
                            const recheck = evaluatePreSavePriceChecks({
                              supplier: supplier.trim() || 'Unknown Supplier',
                              currency:
                                currency.trim().toUpperCase() ||
                                defaultCurrency ||
                                'JMD',
                              items: next,
                              invoiceTotal: nextGross,
                              taxAmount: Number(taxAmount) || 0,
                              creditNoteAmount: parsedCredit,
                              returnsTotal,
                              existingInvoices: allInvoices,
                              lang,
                            });
                            setPriceCheckPrompt(recheck.hasIssues ? recheck : null);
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
                            const next = items.map((it, idx) =>
                              idx === issue.itemIndex
                                ? { ...it, totalPrice: issue.suggestedTotalPrice || 0 }
                                : it,
                            );
                            setItems(next);
                            recalculateTotals(next);
                            const parsedCredit = Math.max(
                              0,
                              Number(creditNoteAmount) || 0,
                            );
                            const nextItemsSum = next.reduce(
                              (sum, it) => sum + (Number(it.totalPrice) || 0),
                              0,
                            );
                            const nextGross = Math.max(
                              0,
                              Number(
                                (nextItemsSum + (Number(taxAmount) || 0)).toFixed(2),
                              ),
                            );
                            const recheck = evaluatePreSavePriceChecks({
                              supplier: supplier.trim() || 'Unknown Supplier',
                              currency:
                                currency.trim().toUpperCase() ||
                                defaultCurrency ||
                                'JMD',
                              items: next,
                              invoiceTotal: nextGross,
                              taxAmount: Number(taxAmount) || 0,
                              creditNoteAmount: parsedCredit,
                              returnsTotal,
                              existingInvoices: allInvoices,
                              lang,
                            });
                            setPriceCheckPrompt(recheck.hasIssues ? recheck : null);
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

            <div className="shrink-0 flex items-center justify-end gap-2.5 border-t border-[#F1F5F9] bg-white px-6 py-4">
              <button
                type="button"
                disabled={saving}
                onClick={() => setPriceCheckPrompt(null)}
                className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#475569] transition hover:bg-[#F1F5F9] cursor-pointer disabled:opacity-50"
              >
                {lang === 'zh' ? '返回修改' : 'Review Invoice'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setPriceCheckPrompt(null);
                  void executeSave(Boolean(duplicateMatch), true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#1E293B] cursor-pointer disabled:opacity-60"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>{lang === 'zh' ? '仍然保存' : 'Save Anyway'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
