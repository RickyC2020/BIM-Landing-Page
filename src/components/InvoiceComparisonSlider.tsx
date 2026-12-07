import { useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronsLeftRight,
  Cloud,
  FileCheck2,
  FileWarning,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { Language } from '../i18n/translations';
import { useScrollReveal } from '../hooks/useScrollReveal';

interface InvoiceComparisonSliderProps {
  lang: Language;
}

const copy = {
  en: {
    eyebrow: 'Before vs. After BIM',
    title: 'Turn messy paper invoices into clean, searchable ledgers',
    dragHint: 'Drag slider or tap a view',
    watchAutoScan: '✨ Watch Auto-Scan',
    scanningLabel: 'Scanning...',
    extractedLabel: '3 items extracted · Tax verified',
    hikeSummary: '1 price hike caught',
    quickViews: {
      paper: 'Paper Receipt',
      split: '50/50 Split',
      bim: 'With BIM',
    },
    beforeTag: 'Before · Paper Receipt',
    afterTag: 'After · With BIM',
    supplier: 'Blue Mountain Wholesale Ltd.',
    invoiceNo: 'INV-2026-409',
    terms: 'Net 14 Days',
    cloudSynced: 'Cloud Synced ✓',
    handwrittenNote: 'price went up? check old book',
    beforeWarning: 'Manual typing · Easy to miss hikes',
    subtotal: 'Subtotal',
    gct: 'Local Tax (Custom %)',
    total: 'Total',
    items: [
      {
        name: 'Sparkling Spring Water 500ml (24pk)',
        qty: '20 cases × J$2,150.00',
        total: 'J$43,000.00',
        alert: '▲ +5.9% Price Hike',
      },
      {
        name: '100% Orange Juice 1L (12pk)',
        qty: '10 cases × J$3,400.00',
        total: 'J$34,000.00',
        alert: null,
      },
      {
        name: 'Whole Wheat Crackers Box',
        qty: '6 boxes × J$1,850.00',
        total: 'J$11,100.00',
        alert: null,
      },
    ],
  },
  zh: {
    eyebrow: '使用前后对比',
    title: '将杂乱的纸质进货单转化为清晰、可检索的数字账本',
    dragHint: '拖动滑块或点击下方按钮对比',
    watchAutoScan: '✨ 演示智能识别',
    scanningLabel: '正在识别...',
    extractedLabel: '已提取 3 项商品 · 税额已核验',
    hikeSummary: '已捕捉 1 项涨价',
    quickViews: {
      paper: '纸质单据',
      split: '对半对比',
      bim: '使用 BIM 后',
    },
    beforeTag: '转换前 · 纸质收据',
    afterTag: '转换后 · BIM 数字账本',
    supplier: '蓝山批发有限公司',
    invoiceNo: 'INV-2026-409',
    terms: '14 天账期',
    cloudSynced: '云端已同步 ✓',
    handwrittenNote: '好像涨价了？查旧账本',
    beforeWarning: '手动录入 • 无涨价提醒 • 单据易丢失',
    subtotal: '小计',
    gct: '本地税额（自定义 %）',
    total: '总计',
    items: [
      {
        name: '气泡山泉水 500ml (24瓶装)',
        qty: '20 箱 × J$2,150.00',
        total: 'J$43,000.00',
        alert: '▲ +5.9% 已捕捉涨价',
      },
      {
        name: '100% 纯橙汁 1L (12盒装)',
        qty: '10 箱 × J$3,400.00',
        total: 'J$34,000.00',
        alert: null,
      },
      {
        name: '全麦苏打饼干 (整箱)',
        qty: '6 箱 × J$1,850.00',
        total: 'J$11,100.00',
        alert: null,
      },
    ],
  },
} as const;

export function InvoiceComparisonSlider({ lang }: InvoiceComparisonSliderProps) {
  const [position, setPosition] = useState(38);
  const [isDragging, setIsDragging] = useState(false);
  const [isScanningDemo, setIsScanningDemo] = useState(false);
  const [activeItemIndex, setActiveItemIndex] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const scanFrameRef = useRef<number | null>(null);
  const { ref: revealRef, isVisible } = useScrollReveal<HTMLElement>(0.15);

  const t = copy[lang];

  const stopScanDemo = () => {
    if (scanFrameRef.current !== null) {
      cancelAnimationFrame(scanFrameRef.current);
      scanFrameRef.current = null;
    }
    setIsScanningDemo(false);
  };

  useEffect(() => {
    return () => {
      if (scanFrameRef.current !== null) {
        cancelAnimationFrame(scanFrameRef.current);
      }
    };
  }, []);

  const runAutoScanDemo = () => {
    stopScanDemo();
    setIsScanningDemo(true);
    setPosition(100);

    const startTime = performance.now();
    const duration = 1450;
    const startPos = 100;
    const endPos = 18;

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased =
        progress < 0.5
          ? 4 * progress * progress * progress
          : 1 - Math.pow(-2 * progress + 2, 3) / 2;
      setPosition(startPos + (endPos - startPos) * eased);

      if (progress < 1) {
        scanFrameRef.current = requestAnimationFrame(step);
      } else {
        scanFrameRef.current = null;
        setIsScanningDemo(false);
      }
    };

    scanFrameRef.current = requestAnimationFrame(step);
  };

  const updateFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPosition(Math.min(92, Math.max(8, pct)));
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    stopScanDemo();
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  const activePreset =
    position >= 78 ? 'paper' : position <= 22 ? 'bim' : 'split';

  return (
    <section
      ref={revealRef}
      className={`border-t border-[#E2E8F0] bg-[#F8FAFC] py-16 motion-safe:transition-all motion-safe:duration-[600ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none motion-reduce:transition-none sm:py-20 ${
        isVisible
          ? 'translate-y-0 scale-100 opacity-100'
          : 'translate-y-7 scale-[0.985] opacity-0'
      }`}
    >
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        {/* Section Header + Quick-View Toggle Pills */}
        <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#3B6E9C]">
              {t.eyebrow}
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
              {t.title}
            </h2>
          </div>

          <div className="flex max-w-full flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={runAutoScanDemo}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-bold shadow-2xs transition cursor-pointer ${
                isScanningDemo
                  ? 'border-[#3B6E9C] bg-[#3B6E9C] text-white'
                  : 'border-[#3B6E9C]/35 bg-[#F0F9FF] text-[#1C608C] hover:border-[#3B6E9C] hover:bg-[#3B6E9C] hover:text-white'
              }`}
            >
              <Sparkles className={`h-3.5 w-3.5 ${isScanningDemo ? 'animate-spin' : ''}`} />
              <span>{isScanningDemo ? t.scanningLabel : t.watchAutoScan}</span>
            </button>

            <div
              role="group"
              aria-label={t.dragHint}
              className="inline-flex max-w-full items-center overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white p-1 text-xs font-semibold shadow-2xs"
            >
              <button
                type="button"
                onClick={() => {
                  stopScanDemo();
                  setPosition(90);
                }}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 transition cursor-pointer ${
                  activePreset === 'paper'
                    ? 'bg-[#0F172A] text-white shadow-2xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {t.quickViews.paper}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopScanDemo();
                  setPosition(38);
                }}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 transition cursor-pointer ${
                  activePreset === 'split'
                    ? 'bg-[#3B6E9C] text-white shadow-2xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {t.quickViews.split}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopScanDemo();
                  setPosition(10);
                }}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 transition cursor-pointer ${
                  activePreset === 'bim'
                    ? 'bg-[#3B6E9C] text-white shadow-2xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {t.quickViews.bim}
              </button>
            </div>
          </div>
        </div>

        {/* Interactive Split Comparison Container */}
        <div
          ref={containerRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="relative mt-7 h-[450px] w-full select-none overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl shadow-slate-200/70 touch-none cursor-ew-resize sm:h-[395px]"
        >
          {/* ==================== RIGHT / UNDERLAY: AFTER · WITH BIM ==================== */}
          <div className="absolute inset-0 flex flex-col justify-between bg-white p-4 sm:flex-row sm:gap-5 sm:p-6">
            {/* Left Metadata Summary Column (Visible when slider reveals full ledger) */}
            <div className="hidden sm:flex sm:w-[34%] sm:shrink-0 sm:flex-col sm:justify-between sm:border-r sm:border-[#E2E8F0] sm:pr-4">
              <div className="space-y-3">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#3B6E9C]/25 bg-[#F0F9FF] px-2.5 py-1 text-[11px] font-bold text-[#3B6E9C]">
                  <FileCheck2 className="h-3 w-3" />
                  {t.afterTag}
                </span>
                <div>
                  <p className="text-sm font-bold text-[#0F172A]">{t.supplier}</p>
                  <p className="mt-1 font-mono text-xs text-[#64748B]">{t.invoiceNo}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="whitespace-nowrap rounded-full border border-[#BAE6FD] bg-[#F0F9FF] px-2.5 py-0.5 text-[10.5px] font-bold text-[#3B6E9C]">
                    {t.terms}
                  </span>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-700">
                    <Cloud className="h-3 w-3 shrink-0" />
                    {t.cloudSynced}
                  </span>
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <p className="text-[11px] font-semibold text-[#475569]">{t.extractedLabel}</p>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 font-mono text-[10px] font-bold text-[#DC2626]">
                  <TrendingUp className="h-2.5 w-2.5" />
                  {t.hikeSummary}
                </span>
              </div>
            </div>

            {/* Right Structured Ledger Column (Always clear in default 38% split) */}
            <div className="flex min-w-0 flex-1 flex-col justify-between">
              {/* Top Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#3B6E9C]/25 bg-[#F0F9FF] px-2.5 py-1 text-[11px] font-bold text-[#3B6E9C] sm:hidden">
                    <FileCheck2 className="h-3 w-3" />
                    {t.afterTag}
                  </span>
                  <span className="text-xs font-bold text-[#0F172A] sm:text-sm">
                    {t.supplier}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="whitespace-nowrap rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#0F172A]">
                    {t.invoiceNo}
                  </span>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-700">
                    <Cloud className="h-3 w-3 shrink-0" />
                    {t.cloudSynced}
                  </span>
                </div>
              </div>

              {/* Itemized Rows (Cross-highlights matching paper receipt line) */}
              <div className="my-2 flex-1 divide-y divide-[#E2E8F0] overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/70">
                {t.items.map((item, idx) => {
                  const isActive = activeItemIndex === idx;
                  return (
                    <div
                      key={item.name}
                      onPointerDown={(e) => e.stopPropagation()}
                      onMouseEnter={() => setActiveItemIndex(idx)}
                      onMouseLeave={() => setActiveItemIndex(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveItemIndex((prev) => (prev === idx ? null : idx));
                      }}
                      className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-2 transition-colors sm:px-3.5 ${
                        isActive
                          ? 'bg-[#EFF6FF] ring-1 ring-inset ring-[#3B6E9C]/40'
                          : 'hover:bg-white'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-xs font-bold text-[#0F172A]">
                            {item.name}
                          </span>
                          {item.alert && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 font-mono text-[10px] font-extrabold text-[#DC2626]">
                              <TrendingUp className="h-2.5 w-2.5" />
                              {item.alert}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 font-mono text-[11px] text-[#64748B]">{item.qty}</p>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-extrabold text-[#0F172A] sm:text-sm">
                        {item.total}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Financial Summary Bar (3 Clean Metric Boxes) */}
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-2 sm:px-2.5">
                  <p className="text-[10px] font-medium text-[#64748B] sm:text-[10.5px]">{t.subtotal}</p>
                  <p className="mt-0.5 font-mono text-[11px] font-bold text-[#0F172A] tabular-nums sm:text-xs">
                    J$88,100.00
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-2 sm:px-2.5">
                  <p className="text-[10px] font-medium text-[#64748B] sm:text-[10.5px]">{t.gct}</p>
                  <p className="mt-0.5 font-mono text-[11px] font-bold text-[#3B6E9C] tabular-nums sm:text-xs">
                    J$13,215.00
                  </p>
                </div>
                <div className="rounded-xl border border-[#3B6E9C]/30 bg-[#F0F9FF] px-2 py-2 sm:px-2.5">
                  <p className="flex items-center justify-between text-[10px] font-semibold text-[#3B6E9C] sm:text-[10.5px]">
                    <span>{t.total}</span>
                    <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-600" />
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] font-extrabold text-[#0F172A] tabular-nums sm:text-xs">
                    J$101,315.00
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* ==================== LEFT / OVERLAY: BEFORE · PAPER RECEIPT ==================== */}
          <div
            className={`absolute inset-0 overflow-hidden ${
              isDragging || isScanningDemo ? '' : 'transition-[clip-path] duration-300 ease-out'
            }`}
            style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
          >
            {/* Aged receipt surface with subtle paper grain */}
            <div
              className="flex h-full w-full flex-col justify-between bg-[#ECE6D8] p-4 sm:p-6"
              style={{
                backgroundImage:
                  'radial-gradient(rgba(120, 113, 108, 0.09) 1px, transparent 0)',
                backgroundSize: '14px 14px',
              }}
            >
              {/* Top Tag & Stamp */}
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-stone-400/60 bg-stone-200/80 px-2.5 py-1 text-[11px] font-bold text-stone-700">
                  <FileWarning className="h-3.5 w-3.5" />
                  {t.beforeTag}
                </span>
                <span className="rotate-3 rounded border-2 border-rose-700/50 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-rose-800/75">
                  NET 14
                </span>
              </div>

              {/* Physical Tilted Thermal Receipt Paper with Zigzag Top & Bottom */}
              <div className="relative mx-auto my-2 w-full max-w-[680px] -rotate-[0.9deg] shadow-md">
                {/* Zigzag Top Edge */}
                <div
                  aria-hidden="true"
                  className="h-2 w-full"
                  style={{
                    background:
                      'linear-gradient(-45deg, #F7F3EA 5px, transparent 0), linear-gradient(45deg, #F7F3EA 5px, transparent 0)',
                    backgroundSize: '10px 10px',
                  }}
                />

                {/* Receipt Body */}
                <div className="border-x border-stone-300/80 bg-[#F7F3EA] px-4 py-3 font-mono text-stone-700 sm:px-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-dashed border-stone-400/70 pb-2">
                    <span className="text-xs font-bold tracking-wider text-stone-800">
                      BLUE MOUNTAIN WHOLESALE LTD.
                    </span>
                    <span className="text-[10.5px] text-stone-500">
                      RCPT #409 // DELIV 11/19 // CRDT
                    </span>
                  </div>

                  {/* Faded Thermal Printer Rows + Red Pen Circle on 2150.00 */}
                  <div className="mt-2.5 space-y-2 text-[11px] leading-snug text-stone-600 sm:text-xs">
                    <div
                      className={`relative flex flex-wrap items-center justify-between gap-2 rounded px-1.5 py-0.5 -mx-1.5 transition-colors ${
                        activeItemIndex === 0
                          ? 'bg-amber-200/75 text-stone-900 ring-1 ring-amber-400/80'
                          : ''
                      }`}
                    >
                      <span>20x SPRKL WTR 500ML 24PK @</span>
                      <div className="flex items-center gap-2">
                        <span className="relative inline-block px-1.5 font-bold text-stone-800">
                          2150.00
                          {/* Hand-drawn red pen circle/underline */}
                          <svg
                            viewBox="0 0 90 30"
                            aria-hidden="true"
                            className="pointer-events-none absolute -inset-x-1.5 -inset-y-1 h-[calc(100%+8px)] w-[calc(100%+12px)] text-rose-600/85"
                            fill="none"
                          >
                            <ellipse
                              cx="45"
                              cy="15"
                              rx="41"
                              ry="11"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeDasharray="180 12"
                              transform="rotate(-3 45 15)"
                            />
                          </svg>
                        </span>
                        <span>= 43000</span>
                      </div>
                    </div>

                    {/* Handwritten Red Pen Margin Note */}
                    <p className="-mt-1 pl-2 font-sans text-[11px] font-semibold italic text-rose-700">
                      ↳ “{t.handwrittenNote}”
                    </p>

                    <div
                      className={`flex justify-between rounded px-1.5 py-0.5 -mx-1.5 transition-colors ${
                        activeItemIndex === 1
                          ? 'bg-amber-200/75 text-stone-900 ring-1 ring-amber-400/80'
                          : 'text-stone-500/90'
                      }`}
                    >
                      <span>10x OJ 100% 1L 12PK @ 3400.00</span>
                      <span>= 34000</span>
                    </div>
                    <div
                      className={`flex justify-between rounded px-1.5 py-0.5 -mx-1.5 transition-colors ${
                        activeItemIndex === 2
                          ? 'bg-amber-200/75 text-stone-900 ring-1 ring-amber-400/80'
                          : 'text-stone-500/85'
                      }`}
                    >
                      <span>06x WHL WHT CRCKR BX @ 1850.00</span>
                      <span>= 11100</span>
                    </div>
                  </div>

                  {/* Smudged Tax Line */}
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-stone-400/70 pt-2 text-[11px] text-stone-600">
                    <span className="opacity-80">SUB 88100 + GCT 13215 =</span>
                    <span className="font-bold text-stone-800 blur-[0.25px]">
                      101315?
                    </span>
                  </div>
                </div>

                {/* Zigzag Bottom Edge */}
                <div
                  aria-hidden="true"
                  className="h-2 w-full"
                  style={{
                    background:
                      'linear-gradient(-135deg, #F7F3EA 5px, transparent 0), linear-gradient(135deg, #F7F3EA 5px, transparent 0)',
                    backgroundSize: '10px 10px',
                  }}
                />
              </div>

              {/* Bottom Amber Warning Strip */}
              <div className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50/95 px-3 py-2 text-center text-[11px] font-semibold text-amber-900">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                <span>{t.beforeWarning}</span>
              </div>
            </div>
          </div>

          {/* Glowing Scan Beam Overlay during Auto-Scan Demo */}
          {isScanningDemo && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 z-10 w-24 -translate-x-full bg-gradient-to-r from-transparent via-[#38BDF8]/20 to-[#38BDF8]/65"
              style={{ left: `${position}%` }}
            >
              <div className="absolute inset-y-0 right-0 w-1 bg-[#38BDF8] shadow-[0_0_18px_4px_rgba(56,189,248,0.85)]" />
            </div>
          )}

          {/* Vertical Drag Divider & Handle */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 z-20 w-0.5 bg-[#3B6E9C] ${
              isDragging || isScanningDemo ? '' : 'transition-[left] duration-300 ease-out'
            }`}
            style={{ left: `${position}%` }}
          >
            <div className="absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[#3B6E9C] text-white shadow-lg">
              <span className="absolute inset-0 animate-ping rounded-full bg-[#3B6E9C]/40 [animation-duration:2.4s] motion-reduce:animate-none" />
              <ChevronsLeftRight className="relative h-4 w-4" />
            </div>
          </div>

          {/* Accessible range input for keyboard users */}
          <input
            type="range"
            min={8}
            max={92}
            value={Math.round(position)}
            onChange={(e) => setPosition(Number(e.target.value))}
            aria-label={t.dragHint}
            className="sr-only"
          />
        </div>
      </div>
    </section>
  );
}
