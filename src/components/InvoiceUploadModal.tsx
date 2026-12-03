import { useEffect, useRef, useState } from 'react';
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
  Save,
  ScanLine,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { translations, type Language } from '../i18n/translations';
import {
  extractInvoiceFromImage,
  prepareReceiptImageFile,
  type PreparedReceiptImage,
} from '../services/invoiceScannerService';
import {
  DEFAULT_MIN_MARKUP_PCT,
  calculateEstMinProfit,
  formatDisplayDate,
  incrementScanUsage,
  isImmediatePaymentTerms,
  normalizePaymentRef,
  resolveEffectiveMarkupPercent,
  resolvePreTaxSubtotal,
  saveScannedInvoiceWithImage,
  saveSupplierSkuAlias,
  type InvoiceLineItem,
  type InvoiceRecord,
  type SupplierProfileRecord,
} from '../services/portalService';
import {
  evaluatePreSavePriceChecks,
  type PreSavePriceCheckResult,
} from '../utils/priceCheck';

interface InvoiceUploadModalProps {
  file: File | null;
  manualMode?: boolean;
  scanCount?: number;
  scanLimit?: number;
  ownerUid: string;
  defaultCurrency: string;
  defaultMinMarkupPercent?: number;
  existingSuppliers: SupplierProfileRecord[];
  allInvoices: InvoiceRecord[];
  lang: Language;
  onUpgrade?: () => void;
  onClose: () => void;
  onScanConsumed?: () => void;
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

export function InvoiceUploadModal({
  file,
  manualMode = false,
  scanCount = 0,
  scanLimit = 0,
  ownerUid,
  defaultCurrency,
  defaultMinMarkupPercent = DEFAULT_MIN_MARKUP_PCT,
  existingSuppliers,
  allInvoices,
  lang,
  onUpgrade,
  onClose,
  onScanConsumed,
  onSaved,
}: InvoiceUploadModalProps) {
  const [activeFile, setActiveFile] = useState<File | null>(file);
  const [stage, setStage] = useState<UploadStage>(manualMode && !file ? 'review' : 'quality_check');

  const hasQuotaInfo = typeof scanLimit === 'number' && scanLimit > 0;
  const usedScans = scanCount ?? 0;
  const scanPct = hasQuotaInfo
    ? Math.min(100, Math.round((usedScans / scanLimit) * 100))
    : 0;
  const isAtScanLimit = hasQuotaInfo && usedScans >= scanLimit;
  const isSoftScanWarning = hasQuotaInfo && !isAtScanLimit && scanPct >= 80;
  const [scanStatus, setScanStatus] = useState('');
  const [scanWarning, setScanWarning] = useState<string | null>(null);
  const [prepared, setPrepared] = useState<PreparedReceiptImage | null>(null);
  const [rotation, setRotation] = useState(0);

  const [supplier, setSupplier] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState('');
  const [creditTerms, setCreditTerms] = useState('');
  const [currency, setCurrency] = useState(defaultCurrency || 'JMD');
  const [status, setStatus] = useState<'paid' | 'due' | 'overdue'>('due');
  const [paymentConfirmationNumber, setPaymentConfirmationNumber] = useState('');
  const [items, setItems] = useState<InvoiceLineItem[]>([]);
  const originalItemsRef = useRef<InvoiceLineItem[]>([]);
  const [taxAmount, setTaxAmount] = useState('0');
  const [total, setTotal] = useState('0');
  const [markupOverride, setMarkupOverride] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicateMatch, setDuplicateMatch] = useState<InvoiceRecord | null>(null);
  const [priceCheckPrompt, setPriceCheckPrompt] =
    useState<PreSavePriceCheckResult | null>(null);
  const [activeItemInputIdx, setActiveItemInputIdx] = useState<number | null>(
    null,
  );

  const dateInputRef = useRef<HTMLInputElement | null>(null);
  const dueDateInputRef = useRef<HTMLInputElement | null>(null);
  const swapFileInputRef = useRef<HTMLInputElement | null>(null);
  const scanAbortRef = useRef<AbortController | null>(null);
  const hasConsumedScanQuotaRef = useRef(false);

  const l = translations[lang].portalLedger;
  const cStatus =
    lang === 'zh'
      ? { paid: '已付', due: '待付', overdue: '已逾期' }
      : { paid: 'Paid', due: 'Due', overdue: 'Overdue' };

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
    setSupplier('');
    setInvoiceNumber('');
    setDate(new Date().toISOString().slice(0, 10));
    setDueDate('');
    setCreditTerms('');
    setCurrency(defaultCurrency || 'JMD');
    setStatus('due');
    setPaymentConfirmationNumber('');
    setItems([]);
    setTaxAmount('0');
    setTotal('0.00');
    setMarkupOverride('');
  };

  useEffect(() => {
    setActiveFile(file);
  }, [file]);

  useEffect(() => {
    if (!manualMode || activeFile) return;
    scanAbortRef.current?.abort();
    hasConsumedScanQuotaRef.current = false;
    setPrepared(null);
    setScanWarning(null);
    setError(null);
    setSaving(false);
    setDuplicateMatch(null);
    setRotation(0);
    resetFormDefaults();
    setStage('review');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manualMode, activeFile]);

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
    resetFormDefaults();

    prepareReceiptImageFile(activeFile)
      .then((prep) => {
        if (cancelled) {
          URL.revokeObjectURL(prep.previewUrl);
          return;
        }
        activePreviewUrl = prep.previewUrl;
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
      if (activePreviewUrl) {
        URL.revokeObjectURL(activePreviewUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFile]);

  const runAutoScan = async () => {
    if (!prepared) return;
    if (isAtScanLimit) {
      setScanWarning(
        lang === 'zh'
          ? '本月 AI 扫描额度已用完，请直接在下方手动填写发票信息（不限次数）。'
          : 'Monthly AI scan quota reached. Enter invoice details manually below (unlimited).',
      );
      resetFormDefaults();
      setStage('review');
      return;
    }
    scanAbortRef.current?.abort();
    const controller = new AbortController();
    scanAbortRef.current = controller;

    setStage('scanning');
    setScanWarning(null);
    setError(null);
    setScanStatus(
      lang === 'zh'
        ? '正在自动扫描发票字段与明细…'
        : 'Scanning invoice fields & line items…',
    );

    try {
      const extracted = await extractInvoiceFromImage(
        prepared,
        defaultCurrency || 'JMD',
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setSupplier(extracted.companyName || '');
      setInvoiceNumber(extracted.invoiceNumber || '');
      setDate(extracted.invoiceDate || new Date().toISOString().slice(0, 10));
      const rawTerms = String(extracted.creditTerms || '').trim();
      const normTerms = /^cod$/i.test(rawTerms)
        ? 'COD'
        : /^cbd$/i.test(rawTerms)
          ? 'CBD'
          : rawTerms;
      setCreditTerms(normTerms);
      setDueDate(
        isImmediatePaymentTerms(normTerms) ? '' : extracted.dueDate || '',
      );
      setCurrency(extracted.currency || defaultCurrency || 'JMD');
      setStatus('due');
      setPaymentConfirmationNumber('');
      const mappedExtracted = extracted.items.map((it) => ({
        itemCode: it.itemCode || undefined,
        nameEn: it.nameEn,
        nameZh: it.nameZh || it.nameEn,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        totalPrice: it.totalPrice,
      }));
      originalItemsRef.current = mappedExtracted.map((it) => ({ ...it }));
      setItems(mappedExtracted);
      setTaxAmount(String((extracted.taxAmount || 0).toFixed(2)));
      setTotal(String((extracted.total || 0).toFixed(2)));
      if (!hasConsumedScanQuotaRef.current) {
        hasConsumedScanQuotaRef.current = true;
        void incrementScanUsage(ownerUid).catch(() => { });
        onScanConsumed?.();
      }
      setStage('review');
    } catch (aiErr) {
      if (controller.signal.aborted) return;
      const msg =
        aiErr instanceof Error && aiErr.message.includes('VITE_GEMINI_API_KEY')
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

  useEffect(() => {
    if (!file && !manualMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || saving) return;
      if (duplicateMatch) {
        setDuplicateMatch(null);
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [file, manualMode, saving, duplicateMatch, onClose]);

  if (!file && !manualMode) return null;

  const recalculateTotals = (nextItems: InvoiceLineItem[], nextTaxStr = taxAmount) => {
    const itemsSubtotal = nextItems.reduce(
      (sum, it) => sum + (Number(it.totalPrice) || 0),
      0,
    );
    const parsedTax = Number(nextTaxStr) || 0;
    setTotal((itemsSubtotal + parsedTax).toFixed(2));
  };

  const handleItemChange = (
    idx: number,
    field: 'itemCode' | 'nameEn' | 'quantity' | 'unitPrice' | 'totalPrice',
    value: string,
  ) => {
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
    const next = [
      ...items,
      { nameEn: '', nameZh: '', quantity: 1, unitPrice: 0, totalPrice: 0 },
    ];
    setItems(next);
  };

  const handleRemoveItem = (idx: number) => {
    originalItemsRef.current = originalItemsRef.current.filter((_, i) => i !== idx);
    const next = items.filter((_, i) => i !== idx);
    setItems(next);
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
    const cleanSupplier = supplier.trim() || 'Unknown Supplier';
    const cleanInvoiceNo = invoiceNumber.trim() || '—';
    const cleanDate = date.trim() || new Date().toISOString().slice(0, 10);
    const trimmedConfirmation = normalizePaymentRef(paymentConfirmationNumber);

    if (status === 'paid' && !trimmedConfirmation) {
      setError(
        lang === 'zh'
          ? '标记为已付时必须填写付款确认号。'
          : 'Please enter a Confirmation # before marking this invoice as Paid.',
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
      }));

    const parsedTax = Number(taxAmount) || 0;
    const parsedTotal = Number(total) || 0;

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
      items: cleanItems,
      invoiceTotal: parsedTotal,
      taxAmount: parsedTax,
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
      cleanItems.length > 0 ? itemsSum : Math.max(0, parsedTotal - parsedTax);

    const cleanTerms = creditTerms.trim();
    const normalizedTerms = /^cod$/i.test(cleanTerms)
      ? 'COD'
      : /^cbd$/i.test(cleanTerms)
        ? 'CBD'
        : cleanTerms;

    setSaving(true);
    setError(null);
    const parsedMarkupOverride =
      markupOverride.trim() !== '' &&
      Number.isFinite(Number(markupOverride))
        ? Math.max(0, Number(markupOverride))
        : null;
    try {
      const res = await saveScannedInvoiceWithImage(
        ownerUid,
        {
          supplier: cleanSupplier,
          invoiceNumber: cleanInvoiceNo,
          date: cleanDate,
          dueDate: isImmediatePaymentTerms(normalizedTerms) ? '' : dueDate.trim(),
          creditTerms: normalizedTerms,
          currency: currency.trim().toUpperCase() || defaultCurrency || 'JMD',
          status,
          paymentConfirmationNumber:
            status === 'paid' ? trimmedConfirmation : null,
          items: cleanItems,
          subtotal: computedSubtotal,
          taxAmount: parsedTax,
          originalTotal: parsedTotal,
          total: parsedTotal,
          markupPercent: parsedMarkupOverride,
          defaultMinMarkupPercent,
          scannedByActor: 'Admin',
          isDuplicate: allowDuplicate,
          hasPriceSpike,
          priceSpikePercent,
          hasDiscrepancy,
        },
        prepared?.blob ?? null,
        existingSuppliers,
      );
      setDuplicateMatch(null);
      onSaved(res.invoice, res.createdSupplier);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : lang === 'zh'
            ? '保存发票失败，请重试。'
            : 'Could not save invoice. Please try again.',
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
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div
        className="relative flex max-h-[88dvh] sm:max-h-[90dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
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
              {activeFile?.name ||
                file?.name ||
                (lang === 'zh' ? '手动录入发票（不消耗 AI 扫描次数）' : 'Manual Invoice Entry (0 AI scan credits)')}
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
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                {lang === 'zh' ? '发票原图预览' : 'Receipt Image Preview'}
              </span>
              {prepared && (
                <button
                  type="button"
                  onClick={() => setRotation((prev) => (prev + 90) % 360)}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2 text-[11px] font-semibold text-[#475569] transition hover:border-[#3B6E9C] hover:text-[#3B6E9C] cursor-pointer"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  <span>{l.rotate}</span>
                </button>
              )}
            </div>
            <div className="flex min-h-[180px] max-h-[240px] items-center justify-center overflow-hidden rounded-xl border border-[#E2E8F0] bg-white p-3 lg:min-h-[240px] lg:max-h-none lg:flex-1">
              {prepared ? (
                <img
                  src={prepared.previewUrl}
                  alt={activeFile?.name || file?.name || 'Receipt'}
                  style={{ transform: `rotate(${rotation}deg)` }}
                  className="max-h-[210px] w-auto rounded-lg object-contain transition-transform duration-150 lg:max-h-[58vh]"
                />
              ) : !activeFile && !file ? (
                <div className="flex flex-col items-center justify-center gap-2.5 px-4 text-center">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#64748B]">
                    <FileEdit className="h-5 w-5" />
                  </div>
                  <p className="text-xs font-semibold text-[#334155]">
                    {lang === 'zh' ? '未附加发票图片（可选）' : 'No receipt image attached (optional)'}
                  </p>
                  <button
                    type="button"
                    onClick={() => swapFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#475569] transition hover:border-[#3B6E9C] hover:text-[#3B6E9C] cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{lang === 'zh' ? '附加图片' : 'Attach Image'}</span>
                  </button>
                </div>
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
                  disabled={!prepared}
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
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span className="inline-flex rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-[#475569]">
                    {lang === 'zh' ? '第 2 步 / 共 3 步' : 'Step 2 of 3'}
                  </span>
                  {isSoftScanWarning && (
                    <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-800">
                      {lang === 'zh'
                        ? `${usedScans} / ${scanLimit} 次 AI 扫描已用`
                        : `${usedScans} / ${scanLimit} AI scans used`}
                    </span>
                  )}
                  {isAtScanLimit && (
                    <span className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[10.5px] font-bold text-rose-700">
                      {lang === 'zh'
                        ? `${usedScans} / ${scanLimit} 次 AI 扫描已用完`
                        : `${usedScans} / ${scanLimit} AI scans used`}
                    </span>
                  )}
                </div>
                <h4 className="mt-2.5 text-base font-bold text-[#0F172A]">
                  {lang === 'zh'
                    ? '选择发票录入方式'
                    : 'How would you like to record this invoice?'}
                </h4>
                <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
                  {isAtScanLimit
                    ? lang === 'zh'
                      ? '本月 AI 扫描额度已用完，您仍可无限次手动输入并保存发票，或升级套餐获取更多扫描额度。'
                      : 'Monthly AI scan quota reached. You can still enter invoices manually (unlimited), or upgrade for more AI scans.'
                    : lang === 'zh'
                      ? '自动识别所有字段与明细，或直接进入表单手动输入。'
                      : 'Automatically extract all fields and line items, or enter details manually.'}
                </p>
              </div>
              {isAtScanLimit ? (
                <div className="flex w-full max-w-md flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={enterManually}
                    className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-[#3B6E9C] p-4 text-center text-white shadow-xs transition hover:bg-[#2F5A82] cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <FileEdit className="h-5 w-5" />
                      <span className="text-sm font-bold">
                        {lang === 'zh'
                          ? '手动输入（不限次数）'
                          : 'Enter Manually (Unlimited)'}
                      </span>
                    </div>
                    <span className="text-[11px] text-sky-100">
                      {lang === 'zh'
                        ? '不消耗 AI 扫描次数，直接填写表单'
                        : 'Uses 0 AI scan credits — fill out the form directly'}
                    </span>
                  </button>
                  {onUpgrade && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onUpgrade();
                      }}
                      className="flex items-center justify-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-900 transition hover:bg-amber-100 cursor-pointer"
                    >
                      <span>
                        {lang === 'zh'
                          ? '升级获取更多 AI 扫描'
                          : 'Upgrade for More AI Scans'}
                      </span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex w-full max-w-md flex-col items-center gap-3">
                  <div className="grid w-full gap-3 sm:grid-cols-2">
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
                      className={`flex flex-col items-center justify-center gap-2 rounded-2xl p-4 text-center transition cursor-pointer ${
                        isSoftScanWarning
                          ? 'border-2 border-[#3B6E9C]/50 bg-white hover:border-[#3B6E9C] hover:bg-[#F0F9FF]'
                          : 'border border-[#E2E8F0] bg-white hover:border-[#0F172A] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <FileEdit
                        className={`h-5 w-5 ${isSoftScanWarning ? 'text-[#3B6E9C]' : 'text-[#475569]'}`}
                      />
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
                  {isSoftScanWarning && onUpgrade && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onUpgrade();
                      }}
                      className="text-xs font-bold text-amber-700 underline-offset-2 hover:underline cursor-pointer"
                    >
                      {lang === 'zh' ? '升级套餐 →' : 'Upgrade Plan →'}
                    </button>
                  )}
                </div>
              )}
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
                    <input
                      type="text"
                      required
                      list="upload-supplier-suggestions"
                      value={supplier}
                      onChange={(e) => setSupplier(e.target.value)}
                      placeholder={
                        lang === 'zh' ? '输入供应商名称' : 'e.g. Wisynco Group Ltd.'
                      }
                      className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                    />
                    <datalist id="upload-supplier-suggestions">
                      {existingSuppliers.map((sup) => (
                        <option key={sup.id} value={sup.name} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#475569]">
                      {l.editInvoiceNoLabel}
                    </label>
                    <input
                      type="text"
                      value={invoiceNumber}
                      onChange={(e) => setInvoiceNumber(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 font-mono text-sm text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                    />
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
                      <input
                        ref={dateInputRef}
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pl-3.5 pr-10 font-mono text-sm text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none [&::-webkit-calendar-picker-indicator]:pointer-events-none [&::-webkit-calendar-picker-indicator]:opacity-0"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          dateInputRef.current?.focus();
                          try {
                            dateInputRef.current?.showPicker?.();
                          } catch {
                            // Ignore unsupported showPicker
                          }
                        }}
                        aria-label={l.editDateLabel}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                      >
                        <Calendar className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#475569]">
                      {lang === 'zh' ? '到期日（可选）' : 'Due Date (Optional)'}
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        ref={dueDateInputRef}
                        type="date"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pl-3.5 pr-10 font-mono text-sm text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none [&::-webkit-calendar-picker-indicator]:pointer-events-none [&::-webkit-calendar-picker-indicator]:opacity-0"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          dueDateInputRef.current?.focus();
                          try {
                            dueDateInputRef.current?.showPicker?.();
                          } catch {
                            // Ignore unsupported showPicker
                          }
                        }}
                        aria-label="Due Date"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                      >
                        <Calendar className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#475569]">
                      {lang === 'zh' ? '账期条件' : 'Credit Terms'}
                    </label>
                    <input
                      type="text"
                      value={creditTerms}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCreditTerms(val);
                        if (isImmediatePaymentTerms(val)) {
                          setDueDate('');
                        }
                      }}
                      placeholder="COD, CBD, or 14"
                      className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 font-mono text-sm text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#475569]">
                      {l.editStatusLabel}
                    </label>
                    <select
                      value={status}
                      onChange={(e) =>
                        setStatus(e.target.value as 'paid' | 'due' | 'overdue')
                      }
                      className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm font-semibold text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                    >
                      <option value="due">{cStatus.due}</option>
                      <option value="paid">{cStatus.paid}</option>
                      <option value="overdue">{cStatus.overdue}</option>
                    </select>
                  </div>

                  {status === 'paid' && (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#475569]">
                        {lang === 'zh' ? '付款确认号' : 'Confirmation #'}{' '}
                        <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={paymentConfirmationNumber}
                        onChange={(e) =>
                          setPaymentConfirmationNumber(e.target.value)
                        }
                        placeholder={
                          lang === 'zh'
                            ? '例如 TXN-88412 或支票号 #1042'
                            : 'e.g. TXN-88412 or Check #1042'
                        }
                        className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 font-mono text-sm text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                      />
                    </div>
                  )}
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
                      {items.map((it, idx) => (
                        <div
                          key={idx}
                          onFocusCapture={() => setActiveItemInputIdx(idx)}
                          onBlurCapture={() =>
                            setActiveItemInputIdx((prev) =>
                              prev === idx ? null : prev,
                            )
                          }
                          className="grid grid-cols-12 items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white p-2 sm:grid-cols-[5.5rem_minmax(0,1fr)_4.5rem_5.75rem_6.25rem_4.25rem]"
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
                            className="col-span-8 h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-xs text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none sm:col-span-1"
                          />
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={it.quantity}
                            onChange={(e) =>
                              handleItemChange(idx, 'quantity', e.target.value)
                            }
                            className="col-span-3 h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 text-right font-mono text-xs text-[#0F172A] tabular-nums focus:border-[#3B6E9C] focus:bg-white focus:outline-none sm:col-span-1"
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
                            className="col-span-4 h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 text-right font-mono text-xs font-bold text-[#0F172A] tabular-nums focus:border-[#3B6E9C] focus:bg-white focus:outline-none sm:col-span-1"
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
                        </div>
                      ))}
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
                          recalculateTotals(items, e.target.value);
                        }}
                        className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-right font-mono text-sm text-[#0F172A] tabular-nums focus:border-[#3B6E9C] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#475569]">
                        {lang === 'zh' ? '加价率 % (可选)' : 'Markup % (optional)'}
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        placeholder={String(defaultMinMarkupPercent)}
                        value={markupOverride}
                        onChange={(e) => setMarkupOverride(e.target.value)}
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
                        onChange={(e) => setTotal(e.target.value)}
                        className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-right font-mono text-sm font-bold text-[#0F172A] tabular-nums focus:border-[#3B6E9C] focus:outline-none"
                      />
                    </div>
                  </div>
                  {(() => {
                    const itemsSum = items.reduce(
                      (acc, it) => acc + (Number(it.totalPrice) || 0),
                      0,
                    );
                    const parsedTax = Math.max(0, Number(taxAmount) || 0);
                    const parsedTotal = Math.max(0, Number(total) || 0);
                    const preTaxSub = resolvePreTaxSubtotal(
                      items.length > 0 ? itemsSum : 0,
                      parsedTotal,
                      parsedTax,
                    );
                    const effMarkup = resolveEffectiveMarkupPercent(
                      markupOverride.trim() !== '' ? markupOverride : null,
                      defaultMinMarkupPercent,
                    );
                    const estProfit = calculateEstMinProfit(preTaxSub, effMarkup);
                    const formattedProfit = estProfit.toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    });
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
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums">
                          {lang === 'zh'
                            ? `预计最低毛利: +${currency} ${formattedProfit} (${effMarkup}% 加价率)`
                            : `Est. Min Profit: +${currency} ${formattedProfit} (${effMarkup}% markup)`}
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
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {saving
                      ? lang === 'zh'
                        ? '正在保存与同步…'
                        : 'Saving & Syncing…'
                      : lang === 'zh'
                        ? '保存并同步到账本'
                        : 'Save & Sync Invoice'}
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
          onClick={(e) => {
            e.stopPropagation();
            if (e.target === e.currentTarget && !saving) setDuplicateMatch(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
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
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => setDuplicateMatch(null)}
                className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#475569] transition hover:bg-[#F1F5F9] cursor-pointer disabled:opacity-50"
              >
                {lang === 'zh' ? '取消' : 'Cancel'}
              </button>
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
          onClick={(e) => {
            e.stopPropagation();
            if (e.target === e.currentTarget && !saving) {
              setPriceCheckPrompt(null);
            }
          }}
        >
          <div
            className="flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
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
                  aria-label="Close price check alert"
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
                  {(issue.suggestedUnitPrice !== null ||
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
                            const recheck = evaluatePreSavePriceChecks({
                              supplier: supplier.trim() || 'Unknown Supplier',
                              currency:
                                currency.trim().toUpperCase() ||
                                defaultCurrency ||
                                'JMD',
                              items: next,
                              invoiceTotal: Number(total) || 0,
                              taxAmount: Number(taxAmount) || 0,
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
                            const recheck = evaluatePreSavePriceChecks({
                              supplier: supplier.trim() || 'Unknown Supplier',
                              currency:
                                currency.trim().toUpperCase() ||
                                defaultCurrency ||
                                'JMD',
                              items: next,
                              invoiceTotal: Number(total) || 0,
                              taxAmount: Number(taxAmount) || 0,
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
                            const recheck = evaluatePreSavePriceChecks({
                              supplier: supplier.trim() || 'Unknown Supplier',
                              currency:
                                currency.trim().toUpperCase() ||
                                defaultCurrency ||
                                'JMD',
                              items: next,
                              invoiceTotal: Number(total) || 0,
                              taxAmount: Number(taxAmount) || 0,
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
