import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  FileCheck2,
  FileText,
  SlidersHorizontal,
} from 'lucide-react';
import type { Language } from '../i18n/translations';
import { useScrollReveal } from '../hooks/useScrollReveal';

interface InvoiceComparisonSliderProps {
  lang: Language;
}

const copy = {
  en: {
    eyebrow: 'Before vs. After BIM',
    title: 'Collapse messy paper piles into clean, searchable ledgers',
    beforePill: 'Before: Paper Pile',
    afterPill: 'After: BIM Ledger',
    scrubLabel: 'Collapse progress',
    watchAutoScan: 'Watch Collapse',
    scanningLabel: 'Organizing...',
    cloudSynced: 'Cloud Synced ✓',
    paperTag: 'Paper Pile',
    ledgerTag: 'BIM Ledger',
    handwrittenNote: 'Check price & due date manually?',
    rows: [
      {
        invoiceNo: 'INV-2026-409',
        terms: 'Net 14',
        supplier: 'Blue Mountain Wholesale Ltd.',
        amount: 'J$101,315.00',
        status: 'due' as const,
        statusText: 'Due in 14d',
        paperNote: 'Water 24pk — price went up?',
        initRotate: -7,
        initX: -16,
        initY: 16,
      },
      {
        invoiceNo: 'INV-2026-388',
        terms: 'Net 30',
        supplier: 'Harbour View Provisions',
        amount: 'J$184,200.00',
        status: 'overdue' as const,
        statusText: 'Overdue',
        paperNote: 'Due last Friday — check folder',
        initRotate: 5,
        initX: 16,
        initY: -4,
      },
      {
        invoiceNo: 'INV-2026-371',
        terms: 'COD',
        supplier: 'St. Catherine Cold Storage',
        amount: 'J$127,335.00',
        status: 'paid' as const,
        statusText: 'Paid',
        paperNote: 'Cash paid at back door',
        initRotate: -3,
        initX: -10,
        initY: -20,
      },
    ],
  },
  zh: {
    eyebrow: '使用前后对比',
    title: '将杂乱的纸质单据堆一键收拢为清晰、可检索的数字账本',
    beforePill: '转换前：纸质单据',
    afterPill: '转换后：BIM 账本',
    scrubLabel: '整理进度',
    watchAutoScan: '演示整理过程',
    scanningLabel: '正在整理...',
    cloudSynced: '云端已同步 ✓',
    paperTag: '杂乱纸质单据',
    ledgerTag: 'BIM 数字账本',
    handwrittenNote: '需手动核对涨价与到期日？',
    rows: [
      {
        invoiceNo: 'INV-2026-409',
        terms: '14天账期',
        supplier: '蓝山批发有限公司',
        amount: 'J$101,315.00',
        status: 'due' as const,
        statusText: '14天后到期',
        paperNote: '山泉水好像涨价了？',
        initRotate: -7,
        initX: -16,
        initY: 16,
      },
      {
        invoiceNo: 'INV-2026-388',
        terms: '30天账期',
        supplier: '海景食品供应公司',
        amount: 'J$184,200.00',
        status: 'overdue' as const,
        statusText: '已逾期',
        paperNote: '上周五到期——翻找旧单据',
        initRotate: 5,
        initX: 16,
        initY: -4,
      },
      {
        invoiceNo: 'INV-2026-371',
        terms: '货到付款',
        supplier: '圣凯瑟琳冷链仓储',
        amount: 'J$127,335.00',
        status: 'paid' as const,
        statusText: '已付',
        paperNote: '后门现金已结清',
        initRotate: -3,
        initX: -10,
        initY: -20,
      },
    ],
  },
} as const;

export function InvoiceComparisonSlider({ lang }: InvoiceComparisonSliderProps) {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );
  const [progress, setProgress] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 100
      : 15,
  );
  const [isAnimating, setIsAnimating] = useState(false);
  const animFrameRef = useRef<number | null>(null);
  const { ref: revealRef, isVisible } = useScrollReveal<HTMLElement>(0.15);

  const t = copy[lang];

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
      if (e.matches) {
        setProgress(100);
      }
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const stopAnimation = () => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    setIsAnimating(false);
  };

  useEffect(() => {
    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, []);

  const animateTo = (target: number, duration = 650) => {
    stopAnimation();
    if (prefersReducedMotion) {
      setProgress(target);
      return;
    }
    setIsAnimating(true);
    const startVal = progress;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const pct = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - pct, 3);
      setProgress(Math.round(startVal + (target - startVal) * eased));

      if (pct < 1) {
        animFrameRef.current = requestAnimationFrame(step);
      } else {
        animFrameRef.current = null;
        setIsAnimating(false);
      }
    };

    animFrameRef.current = requestAnimationFrame(step);
  };

  const runCollapseDemo = () => {
    stopAnimation();
    if (prefersReducedMotion) {
      setProgress(100);
      return;
    }
    setIsAnimating(true);
    setProgress(0);
    const startTime = performance.now();
    const duration = 1200;

    const step = (now: number) => {
      const elapsed = now - startTime;
      const pct = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - pct, 3);
      setProgress(Math.round(eased * 100));

      if (pct < 1) {
        animFrameRef.current = requestAnimationFrame(step);
      } else {
        animFrameRef.current = null;
        setIsAnimating(false);
      }
    };

    animFrameRef.current = requestAnimationFrame(step);
  };

  const factor = progress / 100;
  const isAfterMode = progress >= 50;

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
        {/* Section Header + Segmented Pill Toggle */}
        <div className="flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#3B6E9C]">
              {t.eyebrow}
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
              {t.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Segmented Pill Toggle */}
            <div
              role="group"
              aria-label={t.eyebrow}
              className="relative inline-grid grid-cols-2 items-center rounded-full border border-slate-200 bg-slate-100 p-1"
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute bottom-1 top-1 left-1 w-[calc(50%-4px)] rounded-full bg-white shadow-xs transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                  isAfterMode ? 'translate-x-full' : 'translate-x-0'
                }`}
              />
              <button
                type="button"
                onClick={() => animateTo(0)}
                className={`relative z-10 whitespace-nowrap rounded-full px-3 py-1.5 text-center text-xs transition-colors duration-200 cursor-pointer ${
                  !isAfterMode
                    ? 'font-bold text-[#92400E]'
                    : 'font-medium text-slate-600 hover:text-slate-900'
                }`}
                aria-pressed={!isAfterMode}
              >
                {t.beforePill}
              </button>
              <button
                type="button"
                onClick={() => animateTo(100)}
                className={`relative z-10 whitespace-nowrap rounded-full px-3 py-1.5 text-center text-xs transition-colors duration-200 cursor-pointer ${
                  isAfterMode
                    ? 'font-bold text-[#1C608C]'
                    : 'font-medium text-slate-600 hover:text-slate-900'
                }`}
                aria-pressed={isAfterMode}
              >
                {t.afterPill}
              </button>
            </div>

            <button
              type="button"
              onClick={runCollapseDemo}
              className={`inline-flex items-center whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-bold shadow-2xs transition-all duration-[180ms] ease-out hover:-translate-y-[1px] hover:shadow-sm cursor-pointer ${
                isAnimating
                  ? 'border-[#3B6E9C] bg-[#3B6E9C] text-white'
                  : 'border-[#3B6E9C]/35 bg-[#F0F9FF] text-[#1C608C] hover:border-[#3B6E9C] hover:bg-[#3B6E9C] hover:text-white'
              }`}
            >
              <span>{isAnimating ? t.scanningLabel : t.watchAutoScan}</span>
            </button>
          </div>
        </div>

        {/* Interactive Paper Stack Collapse Card */}
        <div className="mt-7 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xl shadow-slate-200/70 sm:p-6">
          {/* Card Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-colors duration-200 ${
                  isAfterMode
                    ? 'border-[#BAE6FD] bg-[#F0F9FF] text-[#1C608C]'
                    : 'border-amber-200 bg-amber-50 text-amber-800'
                }`}
              >
                {isAfterMode ? (
                  <FileCheck2 className="h-3 w-3" />
                ) : (
                  <AlertTriangle className="h-3 w-3" />
                )}
                {isAfterMode ? t.ledgerTag : t.paperTag}
              </span>
              {isAfterMode && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700">
                  <Cloud className="h-3 w-3" />
                  {t.cloudSynced}
                </span>
              )}
            </div>

            <span className="font-mono text-xs font-semibold tabular-nums text-slate-500">
              {progress}%
            </span>
          </div>

          {/* Interactive Stack -> Aligned Rows Stage */}
          <div className="relative mt-4 space-y-2.5 py-3">
            {t.rows.map((row) => {
              const rot = row.initRotate * (1 - factor);
              const tx = row.initX * (1 - factor);
              const ty = row.initY * (1 - factor);
              const noteOpacity = Math.max(0, 1 - factor * 1.65);
              const badgeOpacity = Math.max(0, Math.min(1, (factor - 0.3) / 0.7));

              return (
                <div
                  key={row.invoiceNo}
                  style={{
                    transform: prefersReducedMotion
                      ? 'none'
                      : `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg)`,
                    backgroundColor:
                      factor < 0.45 ? '#FFFBEB' : '#FFFFFF',
                    borderColor:
                      factor < 0.45 ? '#FDE68A' : '#E2E8F0',
                  }}
                  className="relative flex flex-col justify-between gap-2 rounded-xl border px-3.5 py-3 shadow-sm transition-colors duration-200 sm:flex-row sm:items-center sm:gap-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                        factor >= 0.5
                          ? 'border-[#BAE6FD] bg-[#F0F9FF] text-[#1C608C]'
                          : 'border-amber-200 bg-amber-100/70 text-amber-800'
                      }`}
                    >
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#0F172A]">
                        {row.supplier}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                        <span className="font-mono font-medium">
                          {row.invoiceNo} · {row.terms}
                        </span>
                        {noteOpacity > 0.05 && (
                          <span
                            style={{ opacity: noteOpacity }}
                            className="font-medium italic text-amber-800"
                          >
                            “{row.paperNote}”
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <span className="font-mono text-sm font-extrabold tabular-nums text-[#0F172A]">
                      {row.amount}
                    </span>
                    <span
                      style={{ opacity: prefersReducedMotion ? 1 : badgeOpacity }}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                        row.status === 'paid'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : row.status === 'due'
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : 'border-[#FECACA] bg-[#FEF2F2] text-[#C2410C]'
                      }`}
                    >
                      {row.status === 'paid' && (
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                      )}
                      {row.statusText}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Draggable Scrub Slider (0% -> 100%) */}
          <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:gap-4">
            <label
              htmlFor="paper-stack-scrub"
              className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-slate-600"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#3B6E9C]" />
              <span>{t.scrubLabel}</span>
            </label>
            <input
              id="paper-stack-scrub"
              type="range"
              min={0}
              max={100}
              value={progress}
              onChange={(e) => {
                stopAnimation();
                setProgress(Number(e.target.value));
              }}
              className="h-2 w-full cursor-ew-resize appearance-none rounded-full bg-slate-200 accent-[#2B5876]"
            />
            <div className="flex shrink-0 items-center justify-between text-[11px] font-semibold text-slate-500 sm:gap-3">
              <span>0%</span>
              <span>100%</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
