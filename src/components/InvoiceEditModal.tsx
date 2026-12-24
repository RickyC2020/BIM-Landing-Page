import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Calendar,
  Copy,
  Eye,
  EyeOff,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { translations, type Language } from '../i18n/translations';
import {
  DEFAULT_MIN_MARKUP_PCT,
  createInvoiceRecord,
  formatDisplayDate,
  isImmediatePaymentTerms,
  normalizeInvoiceNumberDisplay,
  normalizePaymentRef,
  resolveCreditDays,
  resolvePreTaxSubtotal,
  updateInvoiceRecord,
  type InvoiceLineItem,
  type InvoiceRecord,
  type SupplierProfileRecord,
} from '../services/portalService';
import { ScannedInvoiceViewer } from './ScannedInvoiceViewer';
import { SupplierCombobox } from './SupplierCombobox';
import { recordExtractionCorrections } from '../services/extractionMemoryService';
import {
  evaluatePreSavePriceChecks,
  type PreSavePriceCheckResult,
} from '../utils/priceCheck';
import {
  getSavedSupplierAccountNumber,
  isPackCaseUomTransition,
  isTaxInclusiveLineMathValid,
  matchSupplierProfileByName,
  reconcileCasePackLineMath,
  resolveCasePackUnitSync,
  type CasePackUnitSyncResult,
} from '@bim/ledger-core';

type EditableLineItem = InvoiceLineItem & {
  _uid?: string;
  _casePackConverted?: boolean;
};

function makeEditLineItemUid(suffix?: number): string {
  return `item-${Date.now()}-${suffix ?? 0}-${Math.random().toString(36).slice(2, 7)}`;
}

interface InvoiceEditModalProps {
  invoice: InvoiceRecord | null;
  allInvoices?: InvoiceRecord[];
  existingSuppliers?: SupplierProfileRecord[];
  ownerUid?: string;
  mode?: 'edit' | 'duplicate';
  defaultMinMarkupPercent?: number;
  lang: Language;
  onClose: () => void;
  onSaved: (updated: InvoiceRecord) => void;
  onCreated?: (created: InvoiceRecord) => void;
  onViewExistingInvoice?: (invoice: InvoiceRecord) => void;
}

export function InvoiceEditModal({
  invoice,
  allInvoices,
  existingSuppliers = [],
  ownerUid,
  mode = 'edit',
  defaultMinMarkupPercent = DEFAULT_MIN_MARKUP_PCT,
  lang,
  onClose,
  onSaved,
  onCreated,
  onViewExistingInvoice,
}: InvoiceEditModalProps) {
  const [supplier, setSupplier] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const accountNumberEditedRef = useRef(false);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [date, setDate] = useState('');
  const [status, setStatus] = useState<'paid' | 'due' | 'overdue'>('due');
  const [paymentConfirmationNumber, setPaymentConfirmationNumber] = useState('');
  const [items, setItems] = useState<EditableLineItem[]>([]);
  const [taxAmount, setTaxAmount] = useState('0');
  const [total, setTotal] = useState('0');
  const [creditTerms, setCreditTerms] = useState('');

  const savedSupplierPool = useMemo(
    () => [
      ...(existingSuppliers || [])
        .map((s) => String(s.name || '').trim())
        .filter((n) => n && n !== 'Unknown Supplier'),
      ...(allInvoices || [])
        .map((inv) => String(inv.supplier || '').trim())
        .filter((n) => n && n !== 'Unknown Supplier'),
    ],
    [existingSuppliers, allInvoices],
  );
  const [customCreditDays, setCustomCreditDays] = useState('');
  const [markupOverride, setMarkupOverride] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [priceCheckPrompt, setPriceCheckPrompt] =
    useState<PreSavePriceCheckResult | null>(null);
  const [showScanPane, setShowScanPane] = useState(false);
  const [splitQtyDrafts, setSplitQtyDrafts] = useState<Record<number, string>>({});
  const [duplicateMatch, setDuplicateMatch] = useState<InvoiceRecord | null>(null);
  const originalLineTotalsRef = useRef<number[]>([]);
  const dateInputRef = useRef<HTMLInputElement | null>(null);

  const l = translations[lang].portalLedger;
  const cStatus = lang === 'zh'
    ? { paid: '已付', due: '待付', overdue: '已逾期' }
    : { paid: 'Paid', due: 'Due', overdue: 'Overdue' };

  const { supplierMedianPrice, itemMedianByKey } = useMemo(() => {
    const normalizeKey = (v: string) =>
      String(v || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
    const targetSup = normalizeKey(supplier || invoice?.supplier || '');
    const prices: number[] = [];
    const byItem = new Map<string, number[]>();

    if (Array.isArray(allInvoices) && targetSup) {
      allInvoices.forEach((inv) => {
        if (normalizeKey(inv.supplier) !== targetSup) return;
        inv.items.forEach((it) => {
          const up = Number(it.unitPrice) || 0;
          const tp = Number(it.totalPrice) || 0;
          if (up <= 0 || tp <= 0) return;
          prices.push(up);
          const itemKey = normalizeKey(it.nameEn || it.nameZh);
          if (itemKey) {
            const arr = byItem.get(itemKey);
            if (arr) arr.push(up);
            else byItem.set(itemKey, [up]);
          }
        });
      });
    }
    if (prices.length === 0) {
      items.forEach((it) => {
        const up = Number(it.unitPrice) || 0;
        if (up > 0) prices.push(up);
      });
    }
    const calcMedian = (arr: number[]) => {
      if (arr.length === 0) return 0;
      const sorted = [...arr].sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      return sorted.length % 2 === 0
        ? (sorted[mid - 1] + sorted[mid]) / 2
        : sorted[mid];
    };
    const itemMedians = new Map<string, number>();
    byItem.forEach((arr, k) => {
      itemMedians.set(k, calcMedian(arr));
    });
    return {
      supplierMedianPrice: calcMedian(prices),
      itemMedianByKey: itemMedians,
    };
  }, [allInvoices, supplier, invoice?.supplier, items]);

  useEffect(() => {
    if (!invoice) {
      setDuplicateMatch(null);
      return;
    }
    setDuplicateMatch(null);
    accountNumberEditedRef.current = false;
    const initSupplier =
      invoice.supplier === 'Unknown Supplier' ? '' : invoice.supplier;
    setSupplier(initSupplier);
    const existingAcct = String(invoice.accountNumber || '').trim();
    const matchedSupAcct = getSavedSupplierAccountNumber(
      matchSupplierProfileByName(initSupplier, existingSuppliers),
    );
    setAccountNumber(existingAcct || matchedSupAcct);
    const normInvNo = normalizeInvoiceNumberDisplay(invoice.invoiceNumber);
    setInvoiceNumber(normInvNo === '—' ? '' : normInvNo);
    setDate(invoice.date === '—' ? new Date().toISOString().slice(0, 10) : invoice.date);
    const rawT = String(invoice.creditTerms || '').trim().toUpperCase();
    const isInitialImmediate = Boolean(rawT && isImmediatePaymentTerms(rawT));
    setStatus(isInitialImmediate || invoice.status === 'paid' ? 'paid' : 'due');
    const presetDays = ['7', '14', '21', '30', '45', '60'];
    if (
      !rawT ||
      rawT === 'COD' ||
      rawT.includes('CASH ON DELIVERY') ||
      rawT === 'DUE ON RECEIPT' ||
      rawT === 'UPON RECEIPT' ||
      rawT === 'IMMEDIATE'
    ) {
      setCreditTerms(rawT ? 'COD' : '');
      setCustomCreditDays('');
    } else if (rawT === 'CBD' || rawT.includes('CASH BEFORE DELIVERY')) {
      setCreditTerms('CBD');
      setCustomCreditDays('');
    } else {
      const digits = rawT.replace(/[^0-9]/g, '');
      if (digits === '0') {
        setCreditTerms('COD');
        setCustomCreditDays('');
      } else if (presetDays.includes(digits)) {
        setCreditTerms(`${digits} Days`);
        setCustomCreditDays('');
      } else if (digits) {
        setCreditTerms('Custom');
        setCustomCreditDays(digits);
      } else {
        setCreditTerms('');
        setCustomCreditDays('');
      }
    }
    setPaymentConfirmationNumber(
      normalizePaymentRef(invoice.paymentConfirmationNumber) || '',
    );
    setItems(
      invoice.items.map((it, idx) => {
        const desc = String(it.nameEn || it.nameZh || '');
        const caseSync = resolveCasePackUnitSync({
          description: desc,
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
        if (caseSync.applicable && caseSync.mode === 'expand_case_qty') {
          return {
            ...it,
            quantity: caseSync.quantity,
            unitPrice: caseSync.unitPrice,
            totalPrice: caseSync.totalPrice,
            isCasePackPricing: false,
            _casePackConverted: true,
            _uid: makeEditLineItemUid(idx),
          };
        }
        return {
          ...it,
          _uid: makeEditLineItemUid(idx),
        };
      }),
    );
    originalLineTotalsRef.current = invoice.items.map(
      (it) => Number(it.totalPrice) || 0,
    );
    setSplitQtyDrafts({});
    setShowScanPane(false);
    setTaxAmount(String(invoice.taxAmount ?? 0));
    const existingCredit = Math.max(
      0,
      Number(invoice.creditNoteAmount ?? invoice.creditAmount ?? 0) || 0,
    );
    const grossTotal =
      invoice.originalTotal !== undefined &&
      invoice.originalTotal !== null &&
      Number.isFinite(Number(invoice.originalTotal)) &&
      Number(invoice.originalTotal) > 0
        ? Number(invoice.originalTotal)
        : (Number(invoice.total) || 0) + existingCredit;
    setTotal(String(grossTotal.toFixed(2)));
    setMarkupOverride(
      invoice.markupPercent !== undefined &&
        invoice.markupPercent !== null &&
        Number.isFinite(Number(invoice.markupPercent))
        ? String(invoice.markupPercent)
        : '',
    );
    setError(null);
    setSaving(false);
  }, [invoice]);

  useEffect(() => {
    if (!invoice) return;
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
      const isClean =
        supplier === (invoice.supplier || '') &&
        invoiceNumber === (invoice.invoiceNumber === '—' ? '' : invoice.invoiceNumber || '');
      if (isClean) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [invoice, saving, duplicateMatch, onClose]);

  if (!invoice) return null;

  const recalculateTotals = (nextItems: InvoiceLineItem[], nextTaxStr = taxAmount) => {
    const itemsSubtotal = nextItems.reduce(
      (sum, it) => sum + (Number(it.totalPrice) || 0),
      0,
    );
    const hasInclusiveLines = nextItems.some((it) => it.taxMode === 'tax_inclusive');
    const hasExclusiveLines = nextItems.some((it) => it.taxMode === 'tax_exclusive');
    const isTaxAlreadyEmbedded =
      invoice?.invoiceTaxMode === 'tax_inclusive' ||
      invoice?.invoiceTaxMode === 'mixed' ||
      (hasInclusiveLines && !hasExclusiveLines);
    const parsedTax = isTaxAlreadyEmbedded ? 0 : Number(nextTaxStr) || 0;
    setTotal((itemsSubtotal + parsedTax).toFixed(2));
  };

  const handleItemChange = (
    idx: number,
    field: 'nameEn' | 'itemCode' | 'quantity' | 'unitPrice' | 'totalPrice',
    rawValue: string,
  ) => {
    const next = items.map((it, i) => {
      if (i !== idx) return it;
      if (field === 'itemCode') {
        return {
          ...it,
          itemCode: rawValue,
          sku: rawValue,
        };
      }
      if (field === 'nameEn') {
        return {
          ...it,
          nameEn: rawValue,
          nameZh: lang === 'zh' ? rawValue : it.nameZh || rawValue,
        };
      }
      const num = Number(rawValue);
      const safeNum = Number.isFinite(num) ? num : 0;
      if (field === 'quantity') {
        const preTax = +(safeNum * (Number(it.unitPrice) || 0)).toFixed(2);
        if (it.taxMode === 'tax_inclusive') {
          const rate =
            Number(invoice?.taxRate) > 0 ? Number(invoice.taxRate) / 100 : 0.15;
          const nextGct = +(preTax * rate).toFixed(2);
          return {
            ...it,
            quantity: safeNum,
            gctAmount: nextGct,
            totalPrice: +(preTax + nextGct).toFixed(2),
            isCasePackPricing: false,
            casePackMultiplier: null,
            _casePackConverted: true,
          };
        }
        return {
          ...it,
          quantity: safeNum,
          totalPrice: preTax,
          isCasePackPricing: false,
          casePackMultiplier: null,
          _casePackConverted: true,
        };
      }
      if (field === 'unitPrice') {
        const preTax = +((Number(it.quantity) || 0) * safeNum).toFixed(2);
        if (it.taxMode === 'tax_inclusive') {
          const rate =
            Number(invoice?.taxRate) > 0 ? Number(invoice.taxRate) / 100 : 0.15;
          const nextGct = +(preTax * rate).toFixed(2);
          return {
            ...it,
            unitPrice: safeNum,
            gctAmount: nextGct,
            totalPrice: +(preTax + nextGct).toFixed(2),
            isCasePackPricing: false,
            casePackMultiplier: null,
            _casePackConverted: true,
          };
        }
        return {
          ...it,
          unitPrice: safeNum,
          totalPrice: preTax,
          isCasePackPricing: false,
          casePackMultiplier: null,
          _casePackConverted: true,
        };
      }
      return { ...it, totalPrice: safeNum };
    });
    setItems(next);
    recalculateTotals(next);
  };

  const handleApplyCasePackUnitSync = (
    idx: number,
    sync: CasePackUnitSyncResult,
  ) => {
    if (!sync.applicable) return;
    const next = items.map((it, i) =>
      i === idx
        ? {
            ...it,
            quantity: sync.quantity,
            unitPrice: sync.unitPrice,
            totalPrice: sync.totalPrice,
            isCasePackPricing: false,
            casePackMultiplier: null,
            _casePackConverted: true,
          }
        : it,
    );
    originalLineTotalsRef.current[idx] = sync.totalPrice;
    setItems(next);
    recalculateTotals(next);
  };

  const handleApplyQtySplit = (
    idx: number,
    targetQty: number,
    preservedTotal: number,
  ) => {
    if (!Number.isFinite(targetQty) || targetQty <= 0 || preservedTotal <= 0) {
      return;
    }
    const nextUnitPrice = Number((preservedTotal / targetQty).toFixed(2));
    const next = items.map((it, i) =>
      i === idx
        ? {
            ...it,
            quantity: targetQty,
            unitPrice: nextUnitPrice,
            totalPrice: Number(preservedTotal.toFixed(2)),
          }
        : it,
    );
    originalLineTotalsRef.current[idx] = Number(preservedTotal.toFixed(2));
    setItems(next);
    recalculateTotals(next);
    setSplitQtyDrafts((prev) => {
      const copy = { ...prev };
      delete copy[idx];
      return copy;
    });
  };

  const handleFixLineTotal = (idx: number, expectedTotal: number) => {
    const cleanTotal = Number(expectedTotal.toFixed(2));
    const next = items.map((it, i) =>
      i === idx ? { ...it, totalPrice: cleanTotal } : it,
    );
    originalLineTotalsRef.current[idx] = cleanTotal;
    setItems(next);
    recalculateTotals(next);
  };

  const handleSetLineQty = (idx: number, nextQty: number) => {
    const next = items.map((it, i) => {
      if (i !== idx) return it;
      const cleanTotal = Number((nextQty * (Number(it.unitPrice) || 0)).toFixed(2));
      originalLineTotalsRef.current[idx] = cleanTotal;
      return {
        ...it,
        quantity: nextQty,
        totalPrice: cleanTotal,
      };
    });
    setItems(next);
    recalculateTotals(next);
  };

  const handleAddItem = () => {
    const newItem: EditableLineItem = {
      _uid: makeEditLineItemUid(),
      nameEn: '',
      nameZh: '',
      quantity: 1,
      unitPrice: 0,
      totalPrice: 0,
    };
    originalLineTotalsRef.current = [0, ...originalLineTotalsRef.current];
    setSplitQtyDrafts((prev) => {
      const shifted: Record<number, string> = {};
      Object.entries(prev).forEach(([k, v]) => {
        shifted[Number(k) + 1] = v;
      });
      return shifted;
    });
    setItems((prev) => [newItem, ...prev]);
  };

  const handleRemoveItem = (idx: number) => {
    originalLineTotalsRef.current = originalLineTotalsRef.current.filter(
      (_, i) => i !== idx,
    );
    setSplitQtyDrafts((prev) => {
      const shifted: Record<number, string> = {};
      Object.entries(prev).forEach(([k, v]) => {
        const n = Number(k);
        if (n < idx) shifted[n] = v;
        else if (n > idx) shifted[n - 1] = v;
      });
      return shifted;
    });
    const next = items.filter((_, i) => i !== idx);
    setItems(next);
    recalculateTotals(next);
  };

  const handleTaxChange = (val: string) => {
    setTaxAmount(val);
    recalculateTotals(items, val);
  };

  const findMatchingDuplicate = (cleanSupplier: string, cleanInvoiceNo: string): InvoiceRecord | null => {
    if (!invoice || !Array.isArray(allInvoices)) return null;
    const normSup = cleanSupplier.trim().toLowerCase().replace(/\s+/g, ' ');
    const normInv = cleanInvoiceNo.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!normInv || normInv === '—') return null;
    return (
      allInvoices.find((inv) => {
        if (mode === 'edit' && inv.id === invoice.id) return false;
        const invSup = String(inv.supplier || '').trim().toLowerCase().replace(/\s+/g, ' ');
        const invNo = String(inv.invoiceNumber || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
        return invNo === normInv && (!normSup || !invSup || invSup === normSup);
      }) || null
    );
  };

  const executePersist = async (allowDuplicate: boolean, skipPriceCheck = false) => {
    if (!invoice) return;
    const trimmedConfirmation = normalizePaymentRef(paymentConfirmationNumber) || '';
    const cleanSupplier = supplier.trim() || 'Unknown Supplier';
    const cleanInvoiceNo = invoiceNumber.trim() || '—';
    const cleanDate = formatDisplayDate(date.trim() || invoice.date);
    const cleanItems = items
      .filter((it) => it.nameEn.trim() || it.nameZh.trim() || it.totalPrice > 0)
      .map(({ _uid: _ignoredUid, _casePackConverted: _ignoredConverted, ...it }) => ({
        ...it,
        nameEn: it.nameEn.trim() || it.nameZh.trim() || 'Item',
        nameZh: it.nameZh.trim() || it.nameEn.trim() || 'Item',
        quantity: Number(it.quantity) || 1,
        unitPrice: Number(it.unitPrice) || 0,
        totalPrice: Number(it.totalPrice) || 0,
      }));

    const parsedTax = Number(taxAmount) || 0;
    const parsedGrossTotal = Number(total) || 0;
    const existingCreditNote = Math.max(
      0,
      Number(invoice.creditNoteAmount ?? invoice.creditAmount ?? 0) || 0,
    );
    const adjustedOriginalTotal = Number(parsedGrossTotal.toFixed(2));
    const netTotal = Number(
      Math.max(0, adjustedOriginalTotal - existingCreditNote).toFixed(2),
    );
    const itemsSum = cleanItems.reduce((s, it) => s + it.totalPrice, 0);
    const computedSubtotal =
      cleanItems.length > 0 ? itemsSum : Math.max(0, adjustedOriginalTotal - parsedTax);

    const parsedMarkupOverride =
      markupOverride.trim() !== '' &&
      Number.isFinite(Number(markupOverride))
        ? Math.max(0, Number(markupOverride))
        : null;

    if (!skipPriceCheck && cleanItems.length > 0) {
      const otherInvoices = (allInvoices || []).filter(
        (inv) => !(mode === 'edit' && inv.id === invoice.id),
      );
      const saveTimeCheck = evaluatePreSavePriceChecks({
        items: cleanItems,
        supplier: cleanSupplier,
        existingInvoices: otherInvoices,
        currency: invoice.currency,
        lang,
        subtotal: computedSubtotal,
        taxAmount: parsedTax,
        creditNoteAmount: existingCreditNote,
        returnsTotal: Math.abs(
          Number((invoice as { returnsTotal?: number }).returnsTotal) || 0,
        ),
        invoiceTotal: netTotal,
      });
      if (saveTimeCheck.hasIssues) {
        setPriceCheckPrompt(saveTimeCheck);
        return;
      }
    }

    const effectiveCreditTerms =
      creditTerms === 'Custom'
        ? customCreditDays.trim()
          ? customCreditDays.trim() === '0'
            ? 'COD'
            : `${customCreditDays.trim()} Days`
          : ''
        : creditTerms;
    const isImmediateTerms = Boolean(
      effectiveCreditTerms && isImmediatePaymentTerms(effectiveCreditTerms),
    );
    const effectiveStatus: 'paid' | 'due' | 'overdue' = isImmediateTerms
      ? 'paid'
      : status;
    const computedDueDate = (() => {
      if (!effectiveCreditTerms || isImmediateTerms) {
        return null;
      }
      const days = resolveCreditDays(effectiveCreditTerms);
      if (!days || days <= 0) return null;
      const baseMs = Date.parse(cleanDate);
      if (!Number.isFinite(baseMs)) return null;
      const dt = new Date(baseMs);
      dt.setDate(dt.getDate() + days);
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const d = String(dt.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    })();

    setSaving(true);
    setError(null);
    try {
      if (mode === 'duplicate') {
        if (!ownerUid) {
          throw new Error('Missing owner UID');
        }
        const created = await createInvoiceRecord(ownerUid, {
          supplier: cleanSupplier,
          ...(accountNumber.trim()
            ? { accountNumber: accountNumber.trim() }
            : {}),
          invoiceNumber: cleanInvoiceNo,
          date: cleanDate,
          dueDate:
            isImmediateTerms
              ? ''
              : computedDueDate ??
                (invoice.dueDate && invoice.dueDate !== '—'
                  ? invoice.dueDate
                  : cleanDate),
          status: effectiveStatus,
          paymentConfirmationNumber:
            effectiveStatus === 'paid' ? trimmedConfirmation : null,
          items: cleanItems,
          subtotal: computedSubtotal,
          taxAmount: parsedTax,
          ...(invoice.invoiceTaxMode
            ? { invoiceTaxMode: invoice.invoiceTaxMode }
            : {}),
          originalTotal: adjustedOriginalTotal,
          creditNoteAmount: existingCreditNote,
          total: netTotal,
          markupPercent: parsedMarkupOverride,
          defaultMinMarkupPercent,
          currency: invoice.currency,
          imageUrl: invoice.imageUrl,
          imageUrls: invoice.imageUrls,
          storagePath: invoice.storagePath,
          hasLocalPhoto: Boolean(invoice.hasLocalPhoto),
          imageSynced: Boolean(
            invoice.imageUrl || invoice.imageUrls?.length || invoice.storagePath,
          ),
          isDuplicatedImageRef: Boolean(
            invoice.imageUrl || invoice.imageUrls?.length || invoice.storagePath,
          ),
          duplicatedFromInvoiceId: invoice.id,
          creditTerms: effectiveCreditTerms || invoice.creditTerms,
          scannedByActor: invoice.scannedByActor || 'Admin',
          isDuplicate: allowDuplicate,
        });
        if (onCreated) {
          onCreated(created);
        } else {
          onSaved(created);
        }
        setDuplicateMatch(null);
        onClose();
        return;
      }

      await updateInvoiceRecord(invoice.id, {
        supplier: cleanSupplier,
        accountNumber: accountNumber.trim(),
        invoiceNumber: cleanInvoiceNo,
        date: cleanDate,
        status: effectiveStatus,
        creditTerms: effectiveCreditTerms,
        dueDate: computedDueDate,
        paymentConfirmationNumber: effectiveStatus === 'paid' ? trimmedConfirmation : null,
        items: cleanItems,
        subtotal: computedSubtotal,
        taxAmount: parsedTax,
        ...(invoice.invoiceTaxMode
          ? { invoiceTaxMode: invoice.invoiceTaxMode }
          : {}),
        originalTotal: adjustedOriginalTotal,
        creditNoteAmount: existingCreditNote,
        total: netTotal,
        markupPercent: parsedMarkupOverride,
        defaultMinMarkupPercent,
      });

      if (ownerUid) {
        const origItems = Array.isArray(invoice.items) ? invoice.items : [];
        const itemPairs = cleanItems.map((editedIt, idx) => ({
          originalName: String(
            origItems[idx]?.nameEn || origItems[idx]?.nameZh || '',
          ).trim(),
          correctedName: editedIt.nameEn,
        }));
        void recordExtractionCorrections(ownerUid, {
          originalSupplier: invoice.supplier,
          correctedSupplier: cleanSupplier,
          itemPairs,
        }).catch((err: unknown) => {
          const fbErr = err as { code?: string; message?: string };
          console.error('[InvoiceEditModal] Failed to record extraction corrections:', {
            code: fbErr?.code || '',
            message: fbErr?.message || String(err),
            ownerUid,
          });
        });
      }

      onSaved({
        ...invoice,
        supplier: cleanSupplier,
        accountNumber: accountNumber.trim() || undefined,
        invoiceNumber: cleanInvoiceNo,
        date: cleanDate,
        status: effectiveStatus,
        creditTerms: effectiveCreditTerms,
        dueDate: computedDueDate || '—',
        paymentConfirmationNumber: effectiveStatus === 'paid' ? trimmedConfirmation : null,
        items: cleanItems,
        subtotal: computedSubtotal,
        taxAmount: parsedTax,
        ...(invoice.invoiceTaxMode
          ? { invoiceTaxMode: invoice.invoiceTaxMode }
          : {}),
        originalTotal: adjustedOriginalTotal,
        creditNoteAmount: existingCreditNote,
        creditAmount: existingCreditNote,
        isCreditNote: existingCreditNote > 0,
        hasCreditNote: existingCreditNote > 0,
        markupPercent: parsedMarkupOverride,
        total: netTotal,
      });
      setDuplicateMatch(null);
      onClose();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[InvoiceEditModal] Save to Cloud failed:', { code, message: msg });
      setError(msg ? `${l.saveError} (${code ? `${code}: ` : ''}${msg})` : l.saveError);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const trimmedConfirmation = normalizePaymentRef(paymentConfirmationNumber) || '';
    if (status === 'paid' && !trimmedConfirmation) {
      setError(
        lang === 'zh'
          ? '请先填写付款确认号，再将发票标记为已付。'
          : 'Please enter a Confirmation # before marking this invoice as Paid.',
      );
      return;
    }

    const cleanSupplier = supplier.trim() || 'Unknown Supplier';
    const cleanInvoiceNo = invoiceNumber.trim() || '—';
    const dup = findMatchingDuplicate(cleanSupplier, cleanInvoiceNo);
    if (dup) {
      setDuplicateMatch(dup);
      return;
    }

    await executePersist(false);
  };

  const hasScan = Boolean(
    invoice.imageUrl || invoice.imageUrls?.length || invoice.storagePath,
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-invoice-modal-title"
    >
      <div
        className={`relative flex max-h-[88dvh] sm:max-h-[90dvh] w-full flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl transition-[max-width,opacity] ${
          showScanPane ? 'max-w-6xl' : 'max-w-3xl'
        }`}
      >
        <div className="shrink-0 flex items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0 flex-1">
            <h3
              id="edit-invoice-modal-title"
              className="text-base font-bold text-[#0F172A]"
            >
              {l.editModalTitle}
            </h3>
            <p className="mt-0.5 truncate font-mono text-xs text-[#64748B]">
              {invoice.supplier} · {normalizeInvoiceNumberDisplay(invoice.invoiceNumber)}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={!hasScan}
              title={
                hasScan
                  ? showScanPane
                    ? l.hideInvoiceBtn
                    : l.viewInvoiceBtn
                  : l.noScanAvailable
              }
              onClick={() => setShowScanPane((prev) => !prev)}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                !hasScan
                  ? 'border-[#E2E8F0] bg-[#F1F5F9] text-[#94A3B8] cursor-not-allowed'
                  : showScanPane
                    ? 'border-[#3B6E9C] bg-[#3B6E9C] text-white cursor-pointer'
                    : 'border-[#BAE6FD] bg-[#F0F9FF] text-[#3B6E9C] hover:bg-[#3B6E9C] hover:text-white cursor-pointer'
              }`}
            >
              {showScanPane ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
              <span>{showScanPane ? l.hideInvoiceBtn : l.viewInvoiceBtn}</span>
            </button>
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
        </div>

        <div
          className={`flex flex-1 overflow-hidden ${
            showScanPane ? 'flex-col lg:grid lg:grid-cols-12' : 'flex-col'
          }`}
        >
          {showScanPane && (
            <div className="max-h-[42vh] overflow-hidden border-b border-[#E2E8F0] lg:col-span-5 lg:max-h-none lg:border-b-0 lg:border-r">
              <ScannedInvoiceViewer invoice={invoice} lang={lang} />
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className={`flex flex-1 flex-col overflow-hidden ${
              showScanPane ? 'lg:col-span-7' : ''
            }`}
          >
          <div className="flex-1 space-y-5 overflow-y-auto p-6">
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#475569]">
                  {l.editSupplierLabel}
                </label>
                <SupplierCombobox
                  value={supplier}
                  onChange={(nextVal) => {
                    setSupplier(nextVal);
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
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#475569]">
                  {lang === 'zh' ? '账户号（可选）' : 'Account # (Optional)'}
                </label>
                <input
                  type="text"
                  value={accountNumber}
                  onChange={(e) => {
                    accountNumberEditedRef.current = true;
                    setAccountNumber(e.target.value);
                  }}
                  placeholder={lang === 'zh' ? '可选，例如 1003516' : 'Optional, e.g. 1003516'}
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 font-mono text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                />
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
                      const input = dateInputRef.current;
                      if (!input) return;
                      input.focus();
                      try {
                        input.showPicker?.();
                      } catch {
                        // Fallback already focused the input
                      }
                    }}
                    aria-label={l.editDateLabel}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-[#64748B] transition-colors hover:text-[#0F172A] cursor-pointer"
                  >
                    <Calendar className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {(() => {
                const currentEffectiveTerms =
                  creditTerms === 'Custom'
                    ? customCreditDays.trim()
                      ? customCreditDays.trim() === '0'
                        ? 'COD'
                        : `${customCreditDays.trim()} Days`
                      : ''
                    : creditTerms;
                const isImmediateTermsSelected = Boolean(
                  currentEffectiveTerms &&
                    isImmediatePaymentTerms(currentEffectiveTerms),
                );
                return (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-[#475569]">
                        {l.editStatusLabel}
                      </label>
                      <select
                        value={isImmediateTermsSelected ? 'paid' : status === 'paid' ? 'paid' : 'due'}
                        disabled={isImmediateTermsSelected}
                        onChange={(e) => {
                          setStatus(e.target.value === 'paid' ? 'paid' : 'due');
                          if (error) setError(null);
                        }}
                        className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm font-semibold text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:bg-[#F1F5F9] disabled:text-[#64748B]"
                      >
                        <option value="paid">{cStatus.paid}</option>
                        <option value="due">{lang === 'zh' ? '未付款' : 'Unpaid'}</option>
                      </select>
                      {isImmediateTermsSelected ? (
                        <p className="mt-1 text-[11px] font-medium text-[#64748B]">
                          {lang === 'zh'
                            ? `将付款账期从 ${currentEffectiveTerms} 更改为其他账期后，才能标记为未付款。`
                            : `Change Credit Terms from ${currentEffectiveTerms} to mark Unpaid.`}
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] font-medium text-[#64748B]">
                          {lang === 'zh'
                            ? '“待付”或“已逾期”将根据到期日自动判定。'
                            : 'Due vs. Overdue is determined automatically from the due date.'}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#475569]">
                        {lang === 'zh' ? '付款账期' : 'Credit Terms'}
                      </label>
                      <select
                        value={creditTerms}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setCreditTerms(nextVal);
                          if (nextVal !== 'Custom') setCustomCreditDays('');
                          if (isImmediatePaymentTerms(nextVal)) {
                            setStatus('paid');
                          }
                        }}
                        className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm font-semibold text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                      >
                        <option value="">{lang === 'zh' ? '选择账期' : 'Select Credit Terms'}</option>
                        <option value="COD">COD</option>
                        <option value="CBD">CBD</option>
                        <option value="7 Days">{lang === 'zh' ? '7天' : '7 Days'}</option>
                        <option value="14 Days">{lang === 'zh' ? '14天' : '14 Days'}</option>
                        <option value="21 Days">{lang === 'zh' ? '21天' : '21 Days'}</option>
                        <option value="30 Days">{lang === 'zh' ? '30天' : '30 Days'}</option>
                        <option value="45 Days">{lang === 'zh' ? '45天' : '45 Days'}</option>
                        <option value="60 Days">{lang === 'zh' ? '60天' : '60 Days'}</option>
                        <option value="Custom">{lang === 'zh' ? '自定义天数' : 'Custom'}</option>
                      </select>
                      {creditTerms === 'Custom' && (
                        <input
                          type="number"
                          min="0"
                          max="3650"
                          value={customCreditDays}
                          onChange={(e) => {
                            const cleaned = e.target.value.replace(/[^0-9]/g, '');
                            setCustomCreditDays(cleaned);
                            if (cleaned === '0') {
                              setStatus('paid');
                            }
                          }}
                          placeholder={lang === 'zh' ? '输入天数 (例如 90)' : 'Days (e.g. 90)'}
                          className="mt-2 h-9 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                        />
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#475569]">
                        {lang === 'zh' ? '到期日 (自动计算)' : 'Due Date (Auto-calculated)'}
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={(() => {
                          if (!currentEffectiveTerms) return '—';
                          if (isImmediateTermsSelected) {
                            return lang === 'zh'
                              ? `无到期日 (${currentEffectiveTerms} · 已标记付款)`
                              : `No due date (${currentEffectiveTerms} · Marked Paid)`;
                          }
                          const days = resolveCreditDays(currentEffectiveTerms);
                          const baseMs = Date.parse(date);
                          if (!days || !Number.isFinite(baseMs)) return '—';
                          const dt = new Date(baseMs);
                          dt.setDate(dt.getDate() + days);
                          return formatDisplayDate(dt.toISOString().slice(0, 10));
                        })()}
                        className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] px-3.5 text-sm text-[#64748B] focus:outline-none"
                      />
                    </div>

                    {(isImmediateTermsSelected || status === 'paid') && (
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-[#475569]">
                          {lang === 'zh' ? '付款确认号' : 'Confirmation #'}{' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={paymentConfirmationNumber}
                          onChange={(e) => {
                            setPaymentConfirmationNumber(e.target.value);
                            if (error) setError(null);
                          }}
                          placeholder={
                            lang === 'zh'
                              ? '例如：收据号、支票号或转账流水号'
                              : 'e.g. Receipt#, Check# or Transfer#'
                          }
                          className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 font-mono text-sm text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                        />
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            {/* Line Items Editor */}
            <div>
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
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
                <p className="rounded-xl border border-dashed border-[#E2E8F0] py-6 text-center text-xs text-[#64748B]">
                  {l.noLineItems}
                </p>
              ) : (
                <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="hidden px-2 text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] sm:grid sm:grid-cols-[minmax(0,1fr)_5rem_6.5rem_6.5rem_2rem] sm:items-center sm:gap-2.5">
                    <span>{l.colDescription}</span>
                    <span className="text-right">{l.colQty}</span>
                    <span className="text-right">{l.colUnitPrice}</span>
                    <span className="text-right">{l.colLineTotal}</span>
                    <span />
                  </div>
                  {items.map((it, idx) => {
                    const qtyNum = Number(it.quantity) || 0;
                    const unitNum = Number(it.unitPrice) || 0;
                    const totalNum = Number(it.totalPrice) || 0;
                    const origTotal = originalLineTotalsRef.current[idx] ?? totalNum;
                    const itemNormKey = String(it.nameEn || it.nameZh || '')
                      .trim()
                      .toLowerCase()
                      .replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
                    const itemHistMedian =
                      (itemNormKey && itemMedianByKey.get(itemNormKey)) || 0;
                    const referenceMedian = itemHistMedian || supplierMedianPrice;
                    const itemDescText = `${it.nameEn || ''} ${it.nameZh || ''}`.trim();
                    const isPackCaseRefTransition =
                      referenceMedian > 0 &&
                      unitNum > 0 &&
                      isPackCaseUomTransition(unitNum, referenceMedian, itemDescText);
                    const isPackCaseHistTransition =
                      itemHistMedian > 0 &&
                      unitNum > 0 &&
                      isPackCaseUomTransition(unitNum, itemHistMedian, itemDescText);
                    const hasHighUnitVsHistory =
                      qtyNum === 1 &&
                      referenceMedian > 0 &&
                      !isPackCaseRefTransition &&
                      unitNum >= referenceMedian * 2.5;
                    const isMultiPackCaseDesc = /\b\d+\s*[xX×]\s*\d*|\b\d+\s*(?:pk|pack|cs|case)\b/i.test(
                      itemDescText,
                    );
                    const hasHighMultiPackUnit =
                      qtyNum === 1 &&
                      unitNum > 10000 &&
                      isMultiPackCaseDesc &&
                      !isPackCaseRefTransition;
                    const hasUnitEqualLineTotal =
                      qtyNum > 1 &&
                      totalNum > 0 &&
                      Math.abs(unitNum - totalNum) <= 0.05;
                    const qtyChangedFromOrigWithSameUnit =
                      qtyNum > 1 &&
                      origTotal > 0 &&
                      Math.abs(unitNum - origTotal) <= 0.05;

                    const isType1Swap =
                      hasHighUnitVsHistory ||
                      hasHighMultiPackUnit ||
                      hasUnitEqualLineTotal ||
                      qtyChangedFromOrigWithSameUnit;

                    const mathTolerance = Math.max(1.0, totalNum * 0.005);
                    const isTaxInclusiveValid =
                      qtyNum > 0 &&
                      unitNum > 0 &&
                      totalNum > 0 &&
                      isTaxInclusiveLineMathValid({
                        quantity: qtyNum,
                        unitPrice: unitNum,
                        totalAmount: totalNum,
                        gctAmount: it.gctAmount,
                      }).valid;
                    const isCasePackValid =
                      Boolean(it.isCasePackPricing) ||
                      (qtyNum > 0 &&
                        unitNum > 0 &&
                        totalNum > 0 &&
                        reconcileCasePackLineMath({
                          quantity: qtyNum,
                          unitPrice: unitNum,
                          totalAmount: totalNum,
                          gctAmount: it.gctAmount,
                          description: itemDescText,
                          isPromotional: Boolean(it.isPromotional || it.isSample),
                        }).mode === 'case_pack');
                    const hasMathMismatch =
                      !isType1Swap &&
                      !isTaxInclusiveValid &&
                      !isCasePackValid &&
                      qtyNum > 0 &&
                      unitNum > 0 &&
                      totalNum > 0 &&
                      Math.abs(qtyNum * unitNum - totalNum) > mathTolerance;
                    const hasLowPriceAnomaly =
                      !isType1Swap &&
                      !hasMathMismatch &&
                      !isPackCaseHistTransition &&
                      itemHistMedian > 0 &&
                      unitNum > 0 &&
                      unitNum < itemHistMedian * 0.6;

                    let inferredQty: number | null = null;
                    let inferredUnitPrice: number | null = null;
                    if (
                      qtyNum === 1 &&
                      itemHistMedian > 0 &&
                      totalNum > 0 &&
                      unitNum >= itemHistMedian * 2.5
                    ) {
                      const ratio = totalNum / itemHistMedian;
                      const nearest = Math.round(ratio);
                      if (
                        nearest >= 2 &&
                        Math.abs(ratio - nearest) / nearest <= 0.025
                      ) {
                        inferredQty = nearest;
                        inferredUnitPrice = Number((totalNum / nearest).toFixed(2));
                      }
                    }

                    const expectedLineTotal = Number((qtyNum * unitNum).toFixed(2));
                    let suggestedQtyFromTotal: number | null = null;
                    if (hasMathMismatch && unitNum > 0 && totalNum > 0) {
                      const qtyRatio = totalNum / unitNum;
                      const nearestQty = Math.round(qtyRatio);
                      if (
                        nearestQty >= 1 &&
                        nearestQty !== qtyNum &&
                        Math.abs(qtyRatio - nearestQty) <= 0.02
                      ) {
                        suggestedQtyFromTotal = nearestQty;
                      }
                    }

                    const hasRowWarning =
                      isType1Swap || hasMathMismatch || hasLowPriceAnomaly;

                    const splitBaseTotal =
                      qtyChangedFromOrigWithSameUnit ? origTotal : totalNum;
                    const draftQtyNum = Number(splitQtyDrafts[idx] || '');

                    return (
                      <div
                        key={it._uid || `edit-item-${idx}`}
                        className={`rounded-lg border p-2 ${
                          hasRowWarning
                            ? 'border-amber-200 bg-amber-50/70'
                            : 'border-[#E2E8F0] bg-white'
                        }`}
                      >
                        <div className="grid grid-cols-12 items-center gap-2 sm:grid-cols-[minmax(0,1fr)_6rem_5rem_6.5rem_6.5rem_2rem] sm:gap-2.5">
                          <input
                            type="text"
                            value={lang === 'zh' ? it.nameZh || it.nameEn : it.nameEn}
                            onChange={(e) => handleItemChange(idx, 'nameEn', e.target.value)}
                            placeholder={l.itemDescPlaceholder}
                            className="col-span-12 h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none sm:col-span-1"
                          />
                          <input
                            type="text"
                            value={it.sku ?? it.itemCode ?? ''}
                            onChange={(e) => handleItemChange(idx, 'itemCode', e.target.value)}
                            placeholder={lang === 'zh' ? 'SKU 编码' : 'SKU'}
                            aria-label="SKU"
                            className="col-span-4 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 font-mono text-xs text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none sm:col-span-1"
                          />
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={it.quantity}
                            onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                            className="col-span-4 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-right font-mono text-xs text-[#0F172A] tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none focus:border-[#3B6E9C] focus:bg-white focus:outline-none sm:col-span-1 sm:w-20"
                          />
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={it.unitPrice}
                            onChange={(e) => handleItemChange(idx, 'unitPrice', e.target.value)}
                            className="col-span-3 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-right font-mono text-xs text-[#0F172A] tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none focus:border-[#3B6E9C] focus:bg-white focus:outline-none sm:col-span-1"
                          />
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={it.totalPrice}
                            onChange={(e) => handleItemChange(idx, 'totalPrice', e.target.value)}
                            className="col-span-4 h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-right font-mono text-xs font-bold text-[#0F172A] tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none focus:border-[#3B6E9C] focus:bg-white focus:outline-none sm:col-span-1"
                          />
                          <div className="col-span-1 flex justify-end sm:col-span-1">
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(idx)}
                              aria-label={l.removeItemBtn}
                              className="rounded-lg p-1.5 text-[#94A3B8] transition hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        {hasRowWarning && (
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-amber-100/50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900">
                            <div className="flex items-center gap-1.5">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                              <span>
                                {isType1Swap
                                  ? l.possibleLineTotalInUnitPrice
                                  : hasLowPriceAnomaly
                                    ? lang === 'zh'
                                      ? `核对单价（历史参考：${invoice.currency} ${itemHistMedian.toFixed(2)}）`
                                      : `Check price (hist: ${invoice.currency} ${itemHistMedian.toFixed(2)})`
                                    : l.qtyPriceTotalMismatch}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {isType1Swap ? (
                                <>
                                  {inferredQty && inferredUnitPrice !== null && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleApplyQtySplit(idx, inferredQty!, totalNum)
                                      }
                                      className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-1 text-[10.5px] font-bold text-amber-900 shadow-2xs transition hover:bg-amber-200/60 cursor-pointer"
                                    >
                                      <Calculator className="h-3 w-3 text-amber-700" />
                                      <span>
                                        {l.splitByQtyLabel} (÷{inferredQty} →{' '}
                                        {invoice.currency}{' '}
                                        {inferredUnitPrice.toLocaleString('en-US', {
                                          minimumFractionDigits: 2,
                                          maximumFractionDigits: 2,
                                        })}
                                        )
                                      </span>
                                    </button>
                                  )}

                                  {qtyNum > 1 && splitBaseTotal > 0 ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleApplyQtySplit(idx, qtyNum, splitBaseTotal)
                                      }
                                      className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-1 text-[10.5px] font-bold text-amber-900 shadow-2xs transition hover:bg-amber-200/60 cursor-pointer"
                                    >
                                      <Calculator className="h-3 w-3 text-amber-700" />
                                      <span>
                                        {l.keepTotalRecalcUnitPrice} (÷{qtyNum} →{' '}
                                        {invoice.currency}{' '}
                                        {Number((splitBaseTotal / qtyNum).toFixed(2)).toLocaleString(
                                          'en-US',
                                          {
                                            minimumFractionDigits: 2,
                                            maximumFractionDigits: 2,
                                          },
                                        )}
                                        )
                                      </span>
                                    </button>
                                  ) : (
                                    !inferredQty && (
                                      <div className="flex items-center gap-1">
                                        <span className="text-[10px] font-semibold text-amber-800">
                                          {l.divideTotalByQty}:
                                        </span>
                                        <input
                                          type="number"
                                          min="2"
                                          step="1"
                                          placeholder={lang === 'zh' ? '数量' : 'Qty'}
                                          value={splitQtyDrafts[idx] ?? ''}
                                          onChange={(e) =>
                                            setSplitQtyDrafts((prev) => ({
                                              ...prev,
                                              [idx]: e.target.value,
                                            }))
                                          }
                                          className="h-6 w-14 rounded border border-amber-300 bg-white px-1.5 text-right font-mono text-[10.5px] text-[#0F172A] focus:border-[#3B6E9C] focus:outline-none"
                                        />
                                        <button
                                          type="button"
                                          disabled={!Number.isFinite(draftQtyNum) || draftQtyNum <= 1}
                                          onClick={() =>
                                            handleApplyQtySplit(idx, draftQtyNum, splitBaseTotal)
                                          }
                                          className="rounded border border-amber-300 bg-white px-2 py-0.5 text-[10.5px] font-bold text-amber-900 transition hover:bg-amber-200/60 disabled:opacity-40 cursor-pointer"
                                        >
                                          {lang === 'zh' ? '÷ 数量' : '÷ Qty'}
                                        </button>
                                      </div>
                                    )
                                  )}
                                </>
                              ) : hasMathMismatch &&
                                Math.abs(expectedLineTotal - totalNum) > 0.01 ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleFixLineTotal(idx, expectedLineTotal)
                                    }
                                    className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-1 text-[10.5px] font-bold text-amber-900 shadow-2xs transition hover:bg-amber-200/60 cursor-pointer"
                                  >
                                    <Calculator className="h-3 w-3 text-amber-700" />
                                    <span>
                                      {l.fixTotalBtn} (→ {invoice.currency}{' '}
                                      {expectedLineTotal.toLocaleString('en-US', {
                                        minimumFractionDigits: 2,
                                        maximumFractionDigits: 2,
                                      })}
                                      )
                                    </span>
                                  </button>
                                  {suggestedQtyFromTotal !== null && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSetLineQty(idx, suggestedQtyFromTotal!)
                                      }
                                      className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-1 text-[10.5px] font-bold text-amber-900 shadow-2xs transition hover:bg-amber-200/60 cursor-pointer"
                                    >
                                      <Calculator className="h-3 w-3 text-amber-700" />
                                      <span>
                                        {l.setQtyToBtn.replace(
                                          '{qty}',
                                          String(suggestedQtyFromTotal),
                                        )}
                                      </span>
                                    </button>
                                  )}
                                </>
                              ) : null}
                            </div>
                          </div>
                        )}
                        {!it._casePackConverted && !hasRowWarning && (() => {
                          const caseSync = resolveCasePackUnitSync({
                            description: `${it.nameEn || ''} ${it.nameZh || ''}`,
                            quantity: qtyNum,
                            unitPrice: unitNum,
                            totalPrice: totalNum,
                            allowCasePriceSplit: true,
                          });
                          if (!caseSync.applicable || caseSync.mode !== 'split_case_price') {
                            return null;
                          }
                          return (
                            <div className="mt-1.5 flex items-center">
                              <button
                                type="button"
                                onClick={() => handleApplyCasePackUnitSync(idx, caseSync)}
                                className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[10.5px] font-semibold text-blue-800 transition hover:bg-blue-100 cursor-pointer"
                              >
                                <Calculator className="h-3 w-3 text-blue-600" />
                                <span>
                                  {lang === 'zh'
                                    ? `按单件换算 (×${caseSync.multiplier}): ${caseSync.quantity} × ${invoice.currency} ${caseSync.unitPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                    : `Convert to per-unit (×${caseSync.multiplier}): ${caseSync.quantity} × ${invoice.currency} ${caseSync.unitPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                                </span>
                              </button>
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })}
                  <p className="pt-1 text-[11px] leading-relaxed text-[#64748B]">
                    {lang === 'zh'
                      ? '提示：添加 SKU 编码可确保即使供应商更改商品名称缩写，系统也能准确追踪涨价。'
                      : 'Adding a SKU code ensures accurate price-hike tracking even if a supplier changes how they abbreviate an item name.'}
                  </p>
                </div>
              )}
            </div>

            {/* Tax, Markup & Total */}
            <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-[#475569]">
                    {l.editTaxLabel} ({invoice.currency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={taxAmount}
                    onChange={(e) => handleTaxChange(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-right font-mono text-sm text-[#0F172A] tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none focus:border-[#3B6E9C] focus:outline-none"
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
                    className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-right font-mono text-sm text-[#0F172A] tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none focus:border-[#3B6E9C] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#475569]">
                    {l.editTotalLabel} ({invoice.currency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={total}
                    onChange={(e) => setTotal(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-right font-mono text-sm font-bold text-[#0F172A] tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none focus:border-[#3B6E9C] focus:outline-none"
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
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2.5 text-xs">
                    <span className="text-[#64748B]">
                      {lang === 'zh' ? '税前小计' : 'Pre-tax Subtotal'}:{' '}
                      <strong className="font-mono text-[#0F172A] tabular-nums">
                        {invoice.currency}{' '}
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

          <div className="shrink-0 flex items-center justify-end gap-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 sm:px-6 sm:py-4">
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
              {mode === 'duplicate' ? <Copy className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
              <span>
                {saving
                  ? l.savingChangesBtn
                  : mode === 'duplicate'
                    ? lang === 'zh'
                      ? '保存副本'
                      : 'Save Duplicate'
                    : l.saveChangesBtn}
              </span>
            </button>
          </div>
          </form>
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

            {duplicateMatch.scannedByActor && (
              <div className="mt-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-semibold text-[#475569]">
                {lang === 'zh' ? '扫描人：' : 'Scanned By: '}
                {duplicateMatch.scannedByActor}
              </div>
            )}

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
                onClick={() => executePersist(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#1E293B] cursor-pointer disabled:opacity-60"
              >
                <span>{lang === 'zh' ? '仍然保存' : 'Save Anyway'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {priceCheckPrompt && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-amber-200 bg-white p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="text-sm font-bold text-[#0F172A]">
                  {lang === 'zh' ? '价格核对提醒' : 'Price Check Alert'}
                </h4>
                <p className="mt-1 text-xs text-[#64748B]">
                  {lang === 'zh'
                    ? '保存前检测到以下金额或单价异常，请确认是否继续保存：'
                    : 'Detected line-item math or price discrepancies before saving:'}
                </p>
              </div>
            </div>

            {priceCheckPrompt.subtotalWarning && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                {priceCheckPrompt.subtotalWarning}
              </div>
            )}

            <div className="mt-3 max-h-60 space-y-2 overflow-y-auto">
              {priceCheckPrompt.issues.map((issue) => (
                <div
                  key={issue.itemIndex}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs"
                >
                  <div className="font-semibold text-[#0F172A]">
                    {issue.itemName || `Item #${issue.itemIndex + 1}`}
                  </div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[#475569]">
                    {issue.reasons.map((reason, rIdx) => (
                      <li key={rIdx}>{reason}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => setPriceCheckPrompt(null)}
                className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#475569] transition hover:bg-[#F1F5F9] cursor-pointer disabled:opacity-50"
              >
                {lang === 'zh' ? '返回修改' : 'Review Items'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setPriceCheckPrompt(null);
                  executePersist(true, true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-amber-700 cursor-pointer disabled:opacity-60"
              >
                <span>{lang === 'zh' ? '仍然保存' : 'Save Anyway'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
