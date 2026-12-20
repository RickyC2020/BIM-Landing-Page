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
import type { Language } from '../i18n/translations';

interface StandaloneImageViewerProps {
  src: string;
  title?: string;
  initialLang?: Language;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 5;
const ZOOM_STEP = 0.5;

export function buildStandaloneScanViewerUrl(
  imageUrl: string,
  title = '',
  lang: Language = 'en',
): string {
  if (typeof window === 'undefined') return imageUrl;
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('scanViewer', '1');
  url.searchParams.set('src', imageUrl);
  if (title) url.searchParams.set('title', title);
  url.searchParams.set('lang', lang);
  return url.toString();
}

const RASTER_DATA_IMAGE_RE =
  /^data:image\/(?:jpeg|jpg|png|webp|gif|heic|heif);base64,/i;

export function isSafeScanImageUrl(raw: string): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return false;
  if (RASTER_DATA_IMAGE_RE.test(trimmed)) return true;
  if (trimmed.startsWith('blob:')) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return true;
    if (
      parsed.protocol === 'http:' &&
      typeof window !== 'undefined' &&
      parsed.origin === window.location.origin
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

const copy = {
  en: {
    defaultTitle: 'Original Scanned Invoice',
    rotateLeft: 'Rotate Left (-90°)',
    rotateRight: 'Rotate Right (+90°)',
    rotateLeftShort: '-90°',
    rotateRightShort: '+90°',
    reset: 'Reset',
    rawImage: 'Raw Image',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    shortcutHint: 'Shortcuts: R (+90°) · Shift+R (-90°) · Scroll to zoom · Drag to pan',
    invalidTitle: 'Invalid or missing image URL',
    invalidSub: 'Please open this viewer from an invoice record.',
    loadError: 'Could not load the scanned image.',
  },
  zh: {
    defaultTitle: '原始扫描发票查看器',
    rotateLeft: '逆时针旋转 (-90°)',
    rotateRight: '顺时针旋转 (+90°)',
    rotateLeftShort: '左转 90°',
    rotateRightShort: '右转 90°',
    reset: '重置',
    rawImage: '查看原文件',
    zoomIn: '放大',
    zoomOut: '缩小',
    shortcutHint: '快捷键：R (+90°) · Shift+R (-90°) · 滚轮缩放 · 拖拽平移',
    invalidTitle: '无效或缺少图片地址',
    invalidSub: '请从发票详情页点击“查看原图”打开。',
    loadError: '无法加载扫描图片。',
  },
} as const;

export function StandaloneImageViewer({
  src,
  title,
  initialLang = 'en',
}: StandaloneImageViewerProps) {
  const [lang] = useState<Language>(initialLang);
  const [rotation, setRotation] = useState(0);
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [imageError, setImageError] = useState(false);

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

  const c = copy[lang];
  const safeSrc = isSafeScanImageUrl(src) ? src.trim() : '';

  const clampPan = useCallback((x: number, y: number, scale: number) => {
    if (scale <= MIN_ZOOM) return { x: 0, y: 0 };
    const rect = viewportRef.current?.getBoundingClientRect();
    const width = rect?.width || 800;
    const height = rect?.height || 600;
    const maxX = Math.max(60, (width * (scale - 1)) / 2 + 60);
    const maxY = Math.max(60, (height * (scale - 1)) / 2 + 60);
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

  const rotateLeft = useCallback(() => {
    setRotation((prev) => (prev + 270) % 360);
  }, []);

  const rotateRight = useCallback(() => {
    setRotation((prev) => (prev + 90) % 360);
  }, []);

  const resetView = useCallback(() => {
    zoomRef.current = MIN_ZOOM;
    panRef.current = { x: 0, y: 0 };
    dragRef.current = null;
    setIsDragging(false);
    setRotation(0);
    setZoom(MIN_ZOOM);
    setPan({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        if (e.shiftKey) {
          rotateLeft();
        } else {
          rotateRight();
        }
      } else if (e.key === '0') {
        resetView();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [rotateLeft, rotateRight, resetView]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el || !safeSrc || imageError) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.deltaY === 0) return;
      const step = e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
      applyZoom(zoomRef.current + step, e.clientX, e.clientY);
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [safeSrc, imageError, applyZoom]);

  const isQuarterTurn = rotation % 180 !== 0;

  return (
    <div className="flex h-dvh w-screen flex-col overflow-hidden bg-slate-950 text-white">
      {/* Top Controls Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/95 px-4 py-3 sm:px-6">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <h1 className="truncate text-sm font-bold text-white sm:text-base">
              {title || c.defaultTitle}
            </h1>
            <span className="shrink-0 rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-300 tabular-nums">
              {rotation}°
            </span>
          </div>
          <p className="mt-0.5 hidden text-[11px] text-slate-400 sm:block">
            {c.shortcutHint}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={rotateLeft}
            disabled={!safeSrc || imageError}
            title={c.rotateLeft}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-100 transition hover:border-slate-500 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{c.rotateLeftShort}</span>
          </button>

          <button
            type="button"
            onClick={rotateRight}
            disabled={!safeSrc || imageError}
            title={c.rotateRight}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-100 transition hover:border-slate-500 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <RotateCw className="h-3.5 w-3.5" />
            <span>{c.rotateRightShort}</span>
          </button>

          <div className="mx-1 h-5 w-px bg-slate-800" />

          <button
            type="button"
            onClick={() => applyZoom(zoomRef.current - ZOOM_STEP)}
            disabled={!safeSrc || imageError || zoom <= MIN_ZOOM}
            title={c.zoomOut}
            className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-100 transition hover:border-slate-500 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <ZoomOut className="h-4 w-4" />
          </button>

          <span className="min-w-[48px] rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-center font-mono text-xs font-bold text-slate-200 tabular-nums">
            {Math.round(zoom * 100)}%
          </span>

          <button
            type="button"
            onClick={() => applyZoom(zoomRef.current + ZOOM_STEP)}
            disabled={!safeSrc || imageError || zoom >= MAX_ZOOM}
            title={c.zoomIn}
            className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-100 transition hover:border-slate-500 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <ZoomIn className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={resetView}
            disabled={
              !safeSrc ||
              imageError ||
              (rotation === 0 && zoom === MIN_ZOOM && pan.x === 0 && pan.y === 0)
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-100 transition hover:border-slate-500 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{c.reset}</span>
          </button>

          {safeSrc && (
            <a
              href={safeSrc}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-1 inline-flex items-center gap-1.5 rounded-lg bg-[#3B6E9C] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#2F5A82]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{c.rawImage}</span>
            </a>
          )}
        </div>
      </header>

      {/* Main Image Viewport */}
      <div
        ref={viewportRef}
        onDoubleClick={(e) => {
          if (!safeSrc || imageError) return;
          if (zoom > MIN_ZOOM) {
            applyZoom(MIN_ZOOM);
          } else {
            applyZoom(2.5, e.clientX, e.clientY);
          }
        }}
        onPointerDown={(e) => {
          if (!safeSrc || imageError || zoom <= MIN_ZOOM || e.button !== 0) {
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
        className={`relative flex flex-1 select-none items-center justify-center overflow-hidden p-6 touch-none ${
          safeSrc && !imageError
            ? zoom > MIN_ZOOM
              ? isDragging
                ? 'cursor-grabbing'
                : 'cursor-grab'
              : 'cursor-zoom-in'
            : ''
        }`}
      >
        {!safeSrc ? (
          <div className="max-w-sm text-center">
            <FileImage className="mx-auto h-12 w-12 text-slate-500" />
            <p className="mt-3 text-sm font-bold text-slate-100">
              {c.invalidTitle}
            </p>
            <p className="mt-1 text-xs text-slate-400">{c.invalidSub}</p>
          </div>
        ) : imageError ? (
          <div className="max-w-sm text-center">
            <FileImage className="mx-auto h-12 w-12 text-rose-400" />
            <p className="mt-3 text-sm font-bold text-slate-100">
              {c.loadError}
            </p>
          </div>
        ) : (
          <img
            src={safeSrc}
            alt={title || c.defaultTitle}
            draggable={false}
            onError={() => setImageError(true)}
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom}) rotate(${rotation}deg)`,
              transformOrigin: 'center center',
            }}
            className={`rounded-lg object-contain shadow-2xl ${
              isQuarterTurn
                ? 'max-h-[calc(100vw-4rem)] max-w-[calc(100vh-8rem)]'
                : 'max-h-[calc(100vh-8rem)] max-w-[calc(100vw-4rem)]'
            } ${isDragging ? '' : 'transition-transform duration-150'}`}
          />
        )}
      </div>
    </div>
  );
}
