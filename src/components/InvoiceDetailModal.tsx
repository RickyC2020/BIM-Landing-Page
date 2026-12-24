import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ExternalLink,
  FileImage,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { translations, type Language } from '../i18n/translations';
import {
  convertCurrency,
  DEFAULT_USD_RATES,
} from '../services/currencyService';
import {
  normalizeInvoiceNumberDisplay,
  normalizePaymentRef,
  normalizeSupplierLookupKey,
  updateInvoiceImageRotation,
  type InvoiceRecord,
} from '../services/portalService';
import { useReceiptImage } from '../hooks/useReceiptImage';
import {
  buildSupplierItemHistoryMap,
  getLineItemCheckDetails,
  lookupItemPriceHistory,
} from '../utils/priceCheck';
import { CheckPriceBadge } from './CheckPriceBadge';
import { buildStandaloneScanViewerUrl } from './StandaloneImageViewer';
import {
  formatExtractionValidationReasonMessage,
  isImmediatePaymentTerms,
  isSettledOrNonPayable,
  resolveEffectiveDueDateMs,
  resolveInvoicePaymentStatus,
} from '@bim/ledger-core';

interface InvoiceDetailModalProps {
  invoice: InvoiceRecord | null;
  allInvoices?: InvoiceRecord[];
  lang: Language;
  displayCurrency?: string;
  defaultMinMarkupPercent?: number;
  usdRates?: Record<string, number>;
  supplierTermsMap?: Map<string, string>;
  todayKey?: string;
  isDuplicate?: boolean;
  onDismissDuplicate?: (invoice: InvoiceRecord) => void;
  onMarkReviewed?: (invoice: InvoiceRecord) => Promise<void> | void;
  onClose: () => void;
}

const viewerCopy = {
  en: {
    title: 'Invoice Detail & Original Scan',
    scannedImage: 'Original Scanned Image',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    resetZoom: 'Reset',
    openOriginal: 'Open Original',
    loadingImage: 'Loading scanned invoice image…',
    slowLoadHint: 'Taking longer than usual…',
    retryBtn: 'Retry',
    noImageTitle: 'No receipt photo attached',
    noImageSub:
      'This record was entered manually or the original photo has not finished syncing.',
    pendingSyncTitle: 'Photo syncing from mobile device…',
    pendingSyncSub:
      'The receipt photo will appear here automatically as soon as your mobile upload finishes.',
    imageErrorTitle: 'Could not load invoice image',
    imageErrorSub: 'Check your connection or open the original link.',
    detailsTitle: 'Extracted Invoice Details',
    supplier: 'Supplier',
    invoiceNo: 'Invoice #',
    confirmationNo: 'Confirmation #',
    date: 'Date',
    scannedBy: 'Scanned By',
    status: 'Status',
    subtotal: 'Subtotal',
    tax: 'Tax',
    grossTotal: 'Gross Total',
    creditNoteApplied: 'Credit Note Applied',
    netTotal: 'Net Total',
    total: 'Total',
    lineItemsTitle: 'Scanned Line Items',
    colItem: 'Item',
    colQty: 'Qty',
    colUnitPrice: 'Unit Price',
    colTotal: 'Total',
    noLineItems: 'No line items recorded for this invoice.',
    statusLabels: {
      paid: 'Paid',
      due: 'Due',
      overdue: 'Overdue',
    },
    close: 'Close',
  },
  zh: {
    title: '发票详情与原始扫描件',
    scannedImage: '原始扫描发票照片',
    zoomIn: '放大',
    zoomOut: '缩小',
    resetZoom: '重置',
    openOriginal: '查看原图',
    loadingImage: '正在加载扫描发票照片…',
    slowLoadHint: '加载时间较长…',
    retryBtn: '重试',
    noImageTitle: '暂无附带发票照片',
    noImageSub: '该记录为手动录入，或原图尚未同步至云端。',
    pendingSyncTitle: '照片正在从手机端同步…',
    pendingSyncSub: '手机端上传完成后，发票照片将自动显示在此处。',
    imageErrorTitle: '无法加载发票照片',
    imageErrorSub: '请检查网络连接，或尝试直接打开原图链接。',
    detailsTitle: '提取的发票详情',
    supplier: '供应商',
    invoiceNo: '发票号',
    confirmationNo: '付款确认号',
    date: '日期',
    scannedBy: '扫描人',
    status: '状态',
    subtotal: '小计',
    tax: '税额',
    grossTotal: '发票总额',
    creditNoteApplied: '贷项通知单抵扣',
    netTotal: '净应付总额',
    total: '总计',
    lineItemsTitle: '已扫描商品明细',
    colItem: '商品名称',
    colQty: '数量',
    colUnitPrice: '单价',
    colTotal: '小计',
    noLineItems: '此发票暂无商品明细记录。',
    statusLabels: {
      paid: '已付',
      due: '待付',
      overdue: '已逾期',
    },
    close: '关闭',
  },
} as const;

const MIN_ZOOM = 1;
const MAX_ZOOM = 5;
const ZOOM_STEP = 0.5;

export function InvoiceDetailModal({
  invoice,
  allInvoices,
  lang,
  displayCurrency,
  usdRates = DEFAULT_USD_RATES,
  supplierTermsMap,
  todayKey,
  isDuplicate = false,
  onDismissDuplicate,
  onMarkReviewed,
  onClose,
}: InvoiceDetailModalProps) {
  const [markingReviewed, setMarkingReviewed] = useState(false);
  const {
    imageUrl,
    hasStoredImage,
    isPendingMobileSync,
    loading: loadingImage,
    imageError,
    slowLoad,
    retry,
    handleImgLoad,
    handleImgError,
  } = useReceiptImage(invoice);
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState(() => {
    const n = Number(invoice?.imageRotation ?? 0);
    return Number.isFinite(n) ? ((Math.round(n / 90) * 90) % 360 + 360) % 360 : 0;
  });
  const [isDragging, setIsDragging] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const zoomRef = useRef(MIN_ZOOM);
  const panRef = useRef({ x: 0, y: 0 });
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  zoomRef.current = zoom;
  panRef.current = pan;

  const c = viewerCopy[lang];
  const l = translations[lang].portalLedger;

  const clampPan = useCallback((x: number, y: number, scale: number) => {
    if (scale <= MIN_ZOOM) return { x: 0, y: 0 };
    const rect = viewportRef.current?.getBoundingClientRect();
    const width = rect?.width || 400;
    const height = rect?.height || 420;
    const maxX = Math.max(40, (width * (scale - 1)) / 2 + 40);
    const maxY = Math.max(40, (height * (scale - 1)) / 2 + 40);
    return {
      x: Math.min(maxX, Math.max(-maxX, x)),
      y: Math.min(maxY, Math.max(-maxY, y)),
    };
  }, []);

  const applyZoom = useCallback(
    (nextZoomRaw: number, focalClientX?: number, focalClientY?: number) => {
      const nextZoom = Math.min(
        MAX_ZOOM,
        Math.max(MIN_ZOOM, +nextZoomRaw.toFixed(2)),
      );
      const prevZoom = zoomRef.current;
      const prevPan = panRef.current;

      if (nextZoom <= MIN_ZOOM) {
        zoomRef.current = MIN_ZOOM;
        panRef.current = { x: 0, y: 0 };
        setZoom(MIN_ZOOM);
        setPan({ x: 0, y: 0 });
        return;
      }

      let nextPan: { x: number; y: number };
      if (
        typeof focalClientX === 'number' &&
        typeof focalClientY === 'number' &&
        viewportRef.current
      ) {
        const rect = viewportRef.current.getBoundingClientRect();
        const cx = focalClientX - (rect.left + rect.width / 2);
        const cy = focalClientY - (rect.top + rect.height / 2);
        const ratio = nextZoom / prevZoom;
        nextPan = clampPan(
          cx - (cx - prevPan.x) * ratio,
          cy - (cy - prevPan.y) * ratio,
          nextZoom,
        );
      } else {
        const ratio = nextZoom / prevZoom;
        nextPan = clampPan(prevPan.x * ratio, prevPan.y * ratio, nextZoom);
      }

      zoomRef.current = nextZoom;
      panRef.current = nextPan;
      setZoom(nextZoom);
      setPan(nextPan);
    },
    [clampPan],
  );

  const stepZoom = useCallback(
    (delta: number) => {
      setZoom((prevZoom) => {
        const nextZoom = Math.min(
          MAX_ZOOM,
          Math.max(MIN_ZOOM, +(prevZoom + delta).toFixed(2)),
        );
        zoomRef.current = nextZoom;
        if (nextZoom <= MIN_ZOOM) {
          panRef.current = { x: 0, y: 0 };
          setPan({ x: 0, y: 0 });
        } else {
          const ratio = nextZoom / prevZoom;
          setPan((prevPan) => {
            const nextPan = clampPan(
              prevPan.x * ratio,
              prevPan.y * ratio,
              nextZoom,
            );
            panRef.current = nextPan;
            return nextPan;
          });
        }
        return nextZoom;
      });
    },
    [clampPan],
  );

  const resetView = useCallback(() => {
    zoomRef.current = MIN_ZOOM;
    panRef.current = { x: 0, y: 0 };
    dragRef.current = null;
    setIsDragging(false);
    setZoom(MIN_ZOOM);
    setPan({ x: 0, y: 0 });
    setRotation(0);
  }, []);

  useEffect(() => {
    if (!invoice?.id) return;
    zoomRef.current = MIN_ZOOM;
    panRef.current = { x: 0, y: 0 };
    dragRef.current = null;
    setIsDragging(false);
    setZoom(MIN_ZOOM);
    setPan({ x: 0, y: 0 });
    const n = Number(invoice.imageRotation ?? 0);
    setRotation(
      Number.isFinite(n) ? ((Math.round(n / 90) * 90) % 360 + 360) % 360 : 0,
    );
    // Only reset/re-hydrate orientation when switching to a different invoice ID
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoice?.id]);

  const handleRotate = useCallback(() => {
    if (!invoice) return;
    const nextRotation = (rotation + 90) % 360;
    setRotation(nextRotation);
    void updateInvoiceImageRotation(
      invoice.id,
      nextRotation,
      invoice.ownerUid,
      invoice._docPaths,
    ).catch(() => {});
  }, [invoice, rotation]);

  useEffect(() => {
    if (!invoice) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [invoice, onClose]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el || !imageUrl || imageError || loadingImage) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.deltaY === 0) return;
      const step = e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
      applyZoom(zoomRef.current + step, e.clientX, e.clientY);
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [imageUrl, imageError, loadingImage, applyZoom]);

  const itemHistoryByKey = useMemo(() => {
    if (!invoice) return new Map();
    return buildSupplierItemHistoryMap(invoice, allInvoices);
  }, [invoice, allInvoices]);

  if (!invoice) return null;

  const targetCurrency = displayCurrency || invoice.currency;
  const fmtMoney = (n: number) => {
    const converted = convertCurrency(n, invoice.currency, targetCurrency, usdRates);
    return `${targetCurrency} ${converted.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };
  const fmtUnit = (n: number) =>
    convertCurrency(n, invoice.currency, targetCurrency, usdRates).toLocaleString(
      'en-US',
      {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      },
    );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-viewer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="relative flex max-h-[88dvh] sm:max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 id="invoice-viewer-title" className="text-base font-bold text-[#0F172A]">
                {c.title}
              </h3>
              {isDuplicate && (
                <>
                  <span className="inline-flex items-center whitespace-nowrap rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    {lang === 'zh' ? '重复' : 'Duplicate'}
                  </span>
                  {onDismissDuplicate && (
                    <button
                      type="button"
                      onClick={() => onDismissDuplicate(invoice)}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-amber-300 bg-white px-2 py-0.5 text-[10.5px] font-bold text-amber-800 transition-colors hover:bg-amber-50 cursor-pointer"
                    >
                      <Check className="h-3 w-3 shrink-0" />
                      <span>{lang === 'zh' ? '非重复发票' : 'Not a Duplicate'}</span>
                    </button>
                  )}
                </>
              )}
              {invoice.extractionValidation?.needsReview === true && (
                <span className="inline-flex items-center whitespace-nowrap rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10.5px] font-bold text-amber-800">
                  {lang === 'zh' ? '待核对' : 'Needs Review'}
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate font-mono text-xs text-[#64748B]">
              {invoice.supplier} · {normalizeInvoiceNumberDisplay(invoice.invoiceNumber)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={c.close}
            className="shrink-0 rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-[#E2E8F0] hover:text-[#0F172A] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Split View Content */}
        <div className="grid flex-1 min-h-0 overflow-y-auto overscroll-contain lg:grid-cols-12">
          {/* Left Pane: Scanned Invoice Image */}
          <div className="flex flex-col border-b border-[#E2E8F0] bg-[#F8FAFC] p-5 lg:col-span-6 lg:border-b-0 lg:border-r">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                {c.scannedImage}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => stepZoom(-ZOOM_STEP)}
                  disabled={!imageUrl || imageError || zoom <= MIN_ZOOM}
                  title={c.zoomOut}
                  className="inline-flex h-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white px-1.5 text-[#475569] transition hover:border-[#3B6E9C] hover:text-[#3B6E9C] disabled:opacity-40 cursor-pointer"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="inline-flex h-7 min-w-[42px] items-center justify-center rounded-lg border border-[#E2E8F0] bg-white px-1.5 font-mono text-[11px] font-bold text-[#475569] tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => stepZoom(ZOOM_STEP)}
                  disabled={!imageUrl || imageError || zoom >= MAX_ZOOM}
                  title={c.zoomIn}
                  className="inline-flex h-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white px-1.5 text-[#475569] transition hover:border-[#3B6E9C] hover:text-[#3B6E9C] disabled:opacity-40 cursor-pointer"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={handleRotate}
                  disabled={!imageUrl || imageError}
                  title={l.rotate90}
                  aria-label={l.rotate90}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2 text-[11px] font-semibold whitespace-nowrap text-[#475569] transition hover:border-[#3B6E9C] hover:text-[#3B6E9C] disabled:opacity-40 cursor-pointer"
                >
                  <RotateCw className="h-3.5 w-3.5 shrink-0" />
                  <span>{l.rotate}</span>
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={resetView}
                  disabled={!imageUrl || imageError || (zoom === MIN_ZOOM && pan.x === 0 && pan.y === 0 && rotation === 0)}
                  title={c.resetZoom}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2 text-[11px] font-semibold whitespace-nowrap text-[#475569] transition hover:border-[#3B6E9C] hover:text-[#3B6E9C] disabled:opacity-40 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                  <span>1x</span>
                </button>
                {imageUrl && (
                  <a
                    href={buildStandaloneScanViewerUrl(
                      imageUrl,
                      `${invoice.supplier} · ${invoice.invoiceNumber}`,
                      lang,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    onPointerDown={(e) => e.stopPropagation()}
                    className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#3B6E9C] px-2.5 text-[11px] font-bold whitespace-nowrap text-white transition hover:bg-[#2F5A82]"
                  >
                    <ExternalLink className="h-3 w-3 shrink-0" />
                    <span>{c.openOriginal}</span>
                  </a>
                )}
              </div>
            </div>

            <div
              ref={viewportRef}
              onDoubleClick={(e) => {
                if (!imageUrl || imageError || loadingImage) return;
                if (zoom > MIN_ZOOM) {
                  resetView();
                } else {
                  applyZoom(2.5, e.clientX, e.clientY);
                }
              }}
              onPointerDown={(e) => {
                if (!imageUrl || imageError || loadingImage || zoom <= MIN_ZOOM || e.button !== 0) {
                  return;
                }
                e.currentTarget.setPointerCapture(e.pointerId);
                dragRef.current = {
                  pointerId: e.pointerId,
                  startX: e.clientX,
                  startY: e.clientY,
                  originX: pan.x,
                  originY: pan.y,
                };
                setIsDragging(true);
              }}
              onPointerMove={(e) => {
                if (!dragRef.current || dragRef.current.pointerId !== e.pointerId) return;
                const dx = e.clientX - dragRef.current.startX;
                const dy = e.clientY - dragRef.current.startY;
                const nextPan = clampPan(
                  dragRef.current.originX + dx,
                  dragRef.current.originY + dy,
                  zoomRef.current,
                );
                panRef.current = nextPan;
                setPan(nextPan);
              }}
              onPointerUp={(e) => {
                if (dragRef.current?.pointerId !== e.pointerId) return;
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
                dragRef.current = null;
                setIsDragging(false);
              }}
              onPointerCancel={(e) => {
                if (dragRef.current?.pointerId !== e.pointerId) return;
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
                dragRef.current = null;
                setIsDragging(false);
              }}
              className={`relative flex min-h-[300px] flex-1 select-none items-center justify-center overflow-hidden rounded-xl border border-[#E2E8F0] bg-white p-3 touch-none ${
                imageUrl && !imageError && !loadingImage
                  ? zoom > MIN_ZOOM
                    ? isDragging
                      ? 'cursor-grabbing'
                      : 'cursor-grab'
                    : 'cursor-zoom-in'
                  : ''
              }`}
            >
              {loadingImage && (
                <div className="flex flex-col items-center gap-3 text-center">
                  <div className="h-44 w-36 animate-pulse rounded-lg bg-[#E2E8F0]" />
                  <p className="text-xs font-medium text-[#64748B]">
                    {c.loadingImage}
                  </p>
                  {slowLoad && (
                    <div className="flex flex-col items-center gap-2">
                      <p className="text-[11px] text-amber-700">{c.slowLoadHint}</p>
                      <button
                        type="button"
                        onClick={retry}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#3B6E9C] hover:text-[#3B6E9C] cursor-pointer"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                        <span>{c.retryBtn}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
              {!loadingImage && isPendingMobileSync && !imageUrl && !imageError && (
                <div className="max-w-xs text-center">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-[#BAE6FD] bg-[#F0F9FF] text-[#3B6E9C]">
                    <RotateCw className="h-5 w-5 animate-spin" />
                  </div>
                  <p className="mt-2.5 text-sm font-bold text-[#0F172A]">
                    {c.pendingSyncTitle}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                    {c.pendingSyncSub}
                  </p>
                </div>
              )}
              {!loadingImage && !isPendingMobileSync && !hasStoredImage && (
                <div className="max-w-xs text-center">
                  <FileImage className="mx-auto h-10 w-10 text-[#94A3B8]" />
                  <p className="mt-2 text-sm font-bold text-[#0F172A]">
                    {c.noImageTitle}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                    {c.noImageSub}
                  </p>
                </div>
              )}
              {!loadingImage && !isPendingMobileSync && hasStoredImage && (imageError || !imageUrl) && (
                <div className="max-w-xs text-center">
                  <FileImage className="mx-auto h-10 w-10 text-rose-400" />
                  <p className="mt-2 text-sm font-bold text-[#0F172A]">
                    {c.imageErrorTitle}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                    {c.imageErrorSub}
                  </p>
                  <button
                    type="button"
                    onClick={retry}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#3B6E9C] hover:text-[#3B6E9C] cursor-pointer"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>{c.retryBtn}</span>
                  </button>
                </div>
              )}
              {imageUrl && !imageError && (
                <img
                  src={imageUrl}
                  alt={`${invoice.supplier} ${invoice.invoiceNumber}`}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  onLoad={handleImgLoad}
                  onError={handleImgError}
                  style={{
                    transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom}) rotate(${rotation}deg)`,
                    transformOrigin: 'center center',
                  }}
                  className={`rounded-lg object-contain ${
                    loadingImage ? 'pointer-events-none absolute opacity-0' : ''
                  } ${
                    rotation % 180 !== 0
                      ? 'max-h-[340px] max-w-[340px]'
                      : 'max-h-[420px] w-auto'
                  } ${
                    isDragging ? '' : 'transition-transform duration-150'
                  }`}
                />
              )}
            </div>
          </div>

          {/* Right Pane: Extracted Details & Line Items */}
          <div className="flex flex-col justify-between p-5 lg:col-span-6">
            <div>
              {invoice.extractionValidation?.needsReview === true && (
                <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-amber-900">
                        {lang === 'zh'
                          ? '待核对 — 请核对以下标出的字段'
                          : 'Needs Review — Verify flagged fields'}
                      </p>
                      {invoice.extractionValidation.reasons.length > 0 && (
                        <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11.5px] text-amber-900/90">
                          {invoice.extractionValidation.reasons.map((reason, rIdx) => (
                            <li key={`${reason.code}-${reason.field || rIdx}`}>
                              {formatExtractionValidationReasonMessage(
                                reason,
                                lang === 'zh' ? 'zh' : 'en',
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    {onMarkReviewed && (
                      <button
                        type="button"
                        disabled={markingReviewed}
                        onClick={async () => {
                          if (markingReviewed) return;
                          setMarkingReviewed(true);
                          try {
                            await onMarkReviewed(invoice);
                          } finally {
                            setMarkingReviewed(false);
                          }
                        }}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-bold text-emerald-700 shadow-xs transition hover:bg-emerald-50 cursor-pointer disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {markingReviewed
                            ? lang === 'zh'
                              ? '保存中…'
                              : 'Saving…'
                            : lang === 'zh'
                              ? '标记为已核对'
                              : 'Mark Reviewed'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              )}
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                {c.detailsTitle}
              </h4>

              <dl className="mt-3 grid grid-cols-2 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs">
                <div>
                  <dt className="text-[#64748B]">{c.supplier}</dt>
                  <dd className="mt-0.5 font-bold text-[#0F172A]">{invoice.supplier}</dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">{c.invoiceNo}</dt>
                  <dd className="mt-0.5 font-mono font-bold text-[#0F172A]">
                    {normalizeInvoiceNumberDisplay(invoice.invoiceNumber)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">{c.date}</dt>
                  <dd className="mt-0.5 font-mono text-[#0F172A] tabular-nums">
                    {invoice.date}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">{c.scannedBy}</dt>
                  <dd className="mt-0.5 font-medium text-[#0F172A]">
                    {invoice.scannedByActor?.trim() || (lang === 'zh' ? '管理员' : 'Admin')}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">{c.status}</dt>
                  <dd className="mt-0.5">
                    {(() => {
                      const supKey = normalizeSupplierLookupKey(invoice.supplier);
                      const supTerms =
                        (invoice.supplierId
                          ? supplierTermsMap?.get(String(invoice.supplierId).trim())
                          : '') ||
                        (supKey ? supplierTermsMap?.get(supKey) : '') ||
                        '';
                      const effectiveTerms = String(
                        invoice.creditTerms || supTerms || '',
                      ).trim();
                      const isNonPayableOrPaid =
                        invoice.status === 'paid' ||
                        isImmediatePaymentTerms(effectiveTerms) ||
                        isSettledOrNonPayable(invoice);
                      const resolvedPaymentStatus = isNonPayableOrPaid
                        ? 'paid'
                        : resolveInvoicePaymentStatus(invoice, {
                            supplierTermsMap,
                            dueSoonDays: 7,
                          });
                      const effectiveDueMs = !isNonPayableOrPaid
                        ? resolveEffectiveDueDateMs(invoice, { supplierTermsMap })
                        : null;
                      const daysUntilDue = (() => {
                        if (effectiveDueMs === null) return null;
                        const now = new Date();
                        const todayStart = new Date(
                          now.getFullYear(),
                          now.getMonth(),
                          now.getDate(),
                        ).getTime();
                        return Math.round((effectiveDueMs - todayStart) / 86_400_000);
                      })();
                      void todayKey;

                      let badgeLabel: string = c.statusLabels.due;
                      let badgeClassName =
                        'border-amber-200 bg-amber-50/70 text-amber-700';

                      if (
                        isNonPayableOrPaid ||
                        resolvedPaymentStatus === 'paid' ||
                        resolvedPaymentStatus === 'settled'
                      ) {
                        badgeLabel = c.statusLabels.paid;
                        badgeClassName =
                          'border-emerald-200 bg-emerald-50 text-emerald-700';
                      } else if (resolvedPaymentStatus === 'overdue') {
                        const overdueDays =
                          daysUntilDue !== null && daysUntilDue < 0
                            ? Math.abs(daysUntilDue)
                            : null;
                        badgeLabel =
                          lang === 'zh'
                            ? overdueDays
                              ? `已逾期 ${overdueDays}天`
                              : c.statusLabels.overdue
                            : overdueDays
                              ? `Overdue ${overdueDays}d`
                              : c.statusLabels.overdue;
                        badgeClassName =
                          'border-rose-200 bg-rose-50 text-rose-700';
                      } else if (resolvedPaymentStatus === 'due_today') {
                        badgeLabel = lang === 'zh' ? '今日到期' : 'Due Today';
                        badgeClassName =
                          'border-orange-300 bg-orange-50 text-orange-800';
                      } else if (resolvedPaymentStatus === 'due_soon') {
                        const d =
                          daysUntilDue !== null && daysUntilDue > 0
                            ? daysUntilDue
                            : 1;
                        badgeLabel =
                          lang === 'zh' ? `${d}天后到期` : `Due in ${d}d`;
                        badgeClassName =
                          'border-amber-300 bg-amber-50 text-amber-800';
                      }

                      return (
                        <span
                          className={`inline-block rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${badgeClassName}`}
                        >
                          {badgeLabel}
                        </span>
                      );
                    })()}
                  </dd>
                </div>
                {(invoice.status === 'paid' || normalizePaymentRef(invoice.paymentConfirmationNumber)) && (
                  <div className="col-span-2">
                    <dt className="text-[#64748B]">{c.confirmationNo}</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-[#0F172A]">
                      {normalizePaymentRef(invoice.paymentConfirmationNumber) || '—'}
                    </dd>
                  </div>
                )}
              </dl>

              {/* Line Items Table */}
              <h4 className="mt-5 text-xs font-bold uppercase tracking-wider text-[#475569]">
                {c.lineItemsTitle} ({invoice.items.length})
              </h4>

              {invoice.items.length === 0 ? (
                <p className="mt-3 rounded-xl border border-dashed border-[#E2E8F0] py-6 text-center text-xs text-[#64748B]">
                  {c.noLineItems}
                </p>
              ) : (
                <div className="mt-2.5 max-h-[210px] overflow-y-auto rounded-xl border border-[#E2E8F0]">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-[#F8FAFC] text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
                      <tr className="border-b border-[#E2E8F0]">
                        <th className="px-3 py-2">{c.colItem}</th>
                        <th className="px-2 py-2 text-right">{c.colQty}</th>
                        <th className="px-2 py-2 text-right">{c.colUnitPrice}</th>
                        <th className="px-3 py-2 text-right">{c.colTotal}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {invoice.items.map((it, idx) => {
                        const historyEntry = lookupItemPriceHistory(
                          it,
                          itemHistoryByKey,
                        );
                        const checkDetails = getLineItemCheckDetails({
                          item: it,
                          currency: invoice.currency,
                          historyEntry,
                          lang,
                        });

                        return (
                          <tr
                            key={`${it.nameEn}-${idx}`}
                            className={checkDetails.flagged ? 'bg-amber-50/60' : undefined}
                          >
                            <td className="px-3 py-2 font-medium text-[#0F172A]">
                              <div className="flex flex-col gap-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span>{lang === 'zh' ? (it.nameZh || it.nameEn) : it.nameEn}</span>
                                  {(it.sku || it.itemCode) && (
                                    <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10px] text-[#64748B]">
                                      {it.sku || it.itemCode}
                                    </span>
                                  )}
                                </div>
                                {checkDetails.flagged && (
                                  <CheckPriceBadge
                                    reasons={checkDetails.reasons}
                                    lang={lang}
                                  />
                                )}
                              </div>
                            </td>
                            <td className="px-2 py-2 text-right font-mono text-[#64748B] tabular-nums">
                              {it.quantity}
                            </td>
                            <td className="px-2 py-2 text-right font-mono text-[#64748B] tabular-nums">
                              {fmtUnit(it.unitPrice)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-bold text-[#0F172A] tabular-nums">
                              {fmtUnit(it.totalPrice)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Totals Summary */}
            {(() => {
              const creditNoteVal = Math.max(
                0,
                Number(invoice.creditNoteAmount ?? invoice.creditAmount ?? 0) || 0,
              );
              const hasCredit = Boolean(invoice.hasCreditNote || creditNoteVal > 0);
              const grossTotal =
                invoice.originalTotal !== undefined &&
                invoice.originalTotal !== null &&
                Number.isFinite(Number(invoice.originalTotal)) &&
                Number(invoice.originalTotal) > 0
                  ? Number(invoice.originalTotal)
                  : (Number(invoice.total) || 0) + creditNoteVal;

              return (
                <div className="mt-5 space-y-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs">
                  <div className="flex justify-between text-[#64748B]">
                    <span>{c.subtotal}</span>
                    <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                      {fmtMoney(invoice.subtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#64748B]">
                    <span>{c.tax}</span>
                    <span className="font-mono font-semibold text-[#3B6E9C] tabular-nums">
                      {fmtMoney(invoice.taxAmount)}
                    </span>
                  </div>
                  {hasCredit && (
                    <>
                      <div className="flex justify-between border-t border-[#E2E8F0] pt-1.5 font-semibold text-[#0F172A]">
                        <span>{c.grossTotal}</span>
                        <span className="font-mono tabular-nums">
                          {fmtMoney(grossTotal)}
                        </span>
                      </div>
                      <div className="flex justify-between text-violet-700">
                        <span className="font-semibold">{c.creditNoteApplied}</span>
                        <span className="font-mono font-bold tabular-nums">
                          -{fmtMoney(creditNoteVal)}
                        </span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between border-t border-[#E2E8F0] pt-1.5 text-sm font-extrabold text-[#0F172A]">
                    <span>{hasCredit ? c.netTotal : c.total}</span>
                    <span className="font-mono tabular-nums">{fmtMoney(invoice.total)}</span>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </div>
    </div>
  );
}
