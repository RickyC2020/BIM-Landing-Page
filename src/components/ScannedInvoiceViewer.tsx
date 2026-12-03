import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  FileImage,
  RefreshCw,
  RotateCcw,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { translations, type Language } from '../i18n/translations';
import { type InvoiceRecord } from '../services/portalService';
import { useReceiptImage } from '../hooks/useReceiptImage';
import { buildStandaloneScanViewerUrl } from './StandaloneImageViewer';

interface ScannedInvoiceViewerProps {
  invoice: InvoiceRecord;
  lang: Language;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 5;
const ZOOM_STEP = 0.5;

const copyByLang = {
  en: {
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
  },
  zh: {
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
  },
} as const;

export function ScannedInvoiceViewer({
  invoice,
  lang,
}: ScannedInvoiceViewerProps) {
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
  const [rotation, setRotation] = useState(0);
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

  const c = copyByLang[lang];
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

  const invoiceKey = `${invoice.id}:${invoice.imageUrl || ''}:${invoice.storagePath || ''}`;

  useEffect(() => {
    resetView();
  }, [invoiceKey, resetView]);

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

  return (
    <div className="flex h-full flex-col bg-[#F8FAFC] p-4 sm:p-5">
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
            onClick={() => setRotation((prev) => (prev + 90) % 360)}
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
            disabled={
              !imageUrl ||
              imageError ||
              (zoom === MIN_ZOOM &&
                pan.x === 0 &&
                pan.y === 0 &&
                rotation === 0)
            }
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
          if (
            !imageUrl ||
            imageError ||
            loadingImage ||
            zoom <= MIN_ZOOM ||
            e.button !== 0
          ) {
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
          if (!dragRef.current || dragRef.current.pointerId !== e.pointerId) {
            return;
          }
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
              <RefreshCw className="h-5 w-5 animate-spin" />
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
                : 'max-h-[460px] w-auto'
            } ${isDragging ? '' : 'transition-transform duration-150'}`}
          />
        )}
      </div>
    </div>
  );
}
