import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, RotateCcw } from 'lucide-react';
import type { Language } from '../i18n/translations';

interface ReceiptToLedgerSvgSectionProps {
  lang: Language;
}

type SequencePhase = 'idle' | 'scanning' | 'transferring' | 'done';

const EXTRACTED_ROWS = [
  { code: '01', name: 'Steel Rebar 12mm', qtyPrice: '10 × $15.00', total: '$150.00', hasHike: false },
  { code: '02', name: 'Portland Cement', qtyPrice: '20 × $12.00', total: '$240.00', hasHike: true },
  { code: '03', name: 'Timber Studs 2x4', qtyPrice: '30 × $10.00', total: '$300.00', hasHike: false },
  { code: '04', name: 'Concrete Blocks', qtyPrice: '40 × $5.00', total: '$200.00', hasHike: false },
] as const;

const copy = {
  en: {
    eyebrow: 'AUTOMATIC PRICE & DUE-DATE CHECKS',
    title: 'Catch price hikes and due dates automatically.',
    subtitle:
      'Every scanned wholesale invoice is verified against your past unit costs and credit terms before you pay.',
    replay: 'Replay scan',
    receiptAlt: 'Wholesale Supply Co. receipt with 15 itemized lines',
    ledger: {
      cardTitle: 'BIM Digital Ledger',
      syncedBadge: 'Synced via Cloud ✓',
      supplier: 'Wholesale Supply Co.',
      orderMeta: 'Order #1255876832 · 17/12/2026',
      totalLabel: 'TOTAL',
      total: '$2,782.50',
      terms: 'Net 14',
      dueBadge: 'Due in 14d',
      summaryRow: '+ 11 more lines verified · Subtotal $2,650.00 · Tax 5% $132.50',
      alertBadge: '▲ +5.8% vs last invoice',
    },
  },
  zh: {
    eyebrow: '自动涨价与到期日核查',
    title: '自动捕捉供应商涨价与账期到期日。',
    subtitle:
      '每张扫描的批发商发票都会在付款前自动核对历史单价与信用账期。',
    replay: '重新演示',
    receiptAlt: 'Wholesale Supply Co. 收据（含 15 行商品明细）',
    ledger: {
      cardTitle: 'BIM 数字账本',
      syncedBadge: '云端已同步 ✓',
      supplier: 'Wholesale Supply Co.',
      orderMeta: 'Order #1255876832 · 17/12/2026',
      totalLabel: '总计',
      total: '$2,782.50',
      terms: 'Net 14',
      dueBadge: '14天后到期',
      summaryRow: '+ 已核对其余 11 行商品（小计 $2,650.00 · 5% 税额 $132.50）',
      alertBadge: '▲ 较上次涨价 +5.8%',
    },
  },
} as const;

export function ReceiptToLedgerSvgSection({ lang }: ReceiptToLedgerSvgSectionProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const [phase, setPhase] = useState<SequencePhase>(() =>
    prefersReducedMotion ? 'done' : 'idle',
  );
  const [runKey, setRunKey] = useState(0);
  const phaseRef = useRef<SequencePhase>(phase);
  phaseRef.current = phase;

  const t = copy[lang];

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const startSequence = useCallback(() => {
    clearTimers();
    if (prefersReducedMotion) {
      setPhase('done');
      return;
    }

    setRunKey((k) => k + 1);
    setPhase('scanning');

    const tTransfer = window.setTimeout(() => {
      setPhase('transferring');
    }, 1000);

    const tDone = window.setTimeout(() => {
      setPhase('done');
    }, 2600);

    timersRef.current = [tTransfer, tDone];
  }, [clearTimers, prefersReducedMotion]);

  useEffect(() => {
    if (prefersReducedMotion) {
      setPhase('done');
      return;
    }

    const node = sectionRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      startSequence();
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        if (entry.isIntersecting && phaseRef.current === 'idle') {
          startSequence();
        } else if (!entry.isIntersecting && entry.intersectionRatio === 0) {
          clearTimers();
          setPhase('idle');
        }
      },
      { threshold: [0, 0.25] },
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
      clearTimers();
    };
  }, [clearTimers, prefersReducedMotion, startSequence]);

  const showScanBar = phase === 'scanning' || phase === 'transferring';
  const showTransfer = phase === 'transferring' || phase === 'done';
  const showDone = phase === 'done';

  return (
    <section
      ref={sectionRef}
      className="border-t border-[#E2E8F0] bg-[#F8FAFC] py-10 sm:py-12"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#0F766E]">
              {t.eyebrow}
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
              {t.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#475569] sm:text-base">
              {t.subtitle}
            </p>
          </div>

          {!prefersReducedMotion && (
            <button
              type="button"
              onClick={startSequence}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-2xs transition hover:border-[#0F766E]/40 hover:text-[#0F766E] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t.replay}</span>
            </button>
          )}
        </div>

        <div className="mt-6 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm sm:p-8">
          <div className="grid items-center gap-6 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.15fr)] md:gap-4 lg:gap-6">
            {/* ==================== LEFT STAGE: LARGE CROPPED RECEIPT ==================== */}
            <div className="flex justify-center self-center">
              <div className="relative w-full max-w-[340px] md:max-w-[380px] lg:max-w-[420px] overflow-hidden rounded-xl">
                <img
                  src="/receipt1.jpeg"
                  alt={t.receiptAlt}
                  loading="lazy"
                  decoding="async"
                  className="block max-h-[540px] w-full select-none object-contain mix-blend-multiply"
                />

                {/* Sweeping Optical Scan Bar (0s -> 1.4s) */}
                {showScanBar && (
                  <div
                    key={runKey}
                    aria-hidden="true"
                    className="animate-receipt-scan-full pointer-events-none absolute inset-x-0 top-0 h-14 border-b-2 border-[#2563EB] bg-gradient-to-b from-transparent via-[#2563EB]/30 to-[#10B981]/50 shadow-[0_6px_18px_rgba(37,99,235,0.28)]"
                  />
                )}
              </div>
            </div>

            {/* ==================== CENTER DASHED CONNECTOR (DESKTOP) ==================== */}
            <div className="hidden md:flex items-center justify-center self-center px-1" aria-hidden="true">
              <div className="relative flex w-16 lg:w-24 items-center">
                {/* Base muted dashed line */}
                <div className="w-full border-t-2 border-dashed border-slate-200" />
                {/* Animated active dashed line */}
                <div
                  className={`absolute inset-y-0 left-0 flex w-full items-center origin-left transition-transform duration-700 ease-out ${
                    showTransfer ? 'scale-x-100' : 'scale-x-0'
                  }`}
                >
                  <div className="w-full border-t-2 border-dashed border-[#0F766E]" />
                </div>
                <ChevronRight
                  className={`-ml-2 h-5 w-5 shrink-0 transition-colors duration-500 ${
                    showTransfer ? 'text-[#0F766E]' : 'text-slate-300'
                  }`}
                />
              </div>
            </div>

            {/* Mobile Vertical Connector */}
            <div className="flex flex-col items-center justify-center md:hidden" aria-hidden="true">
              <div
                className={`h-7 border-l-2 border-dashed transition-colors duration-500 ${
                  showTransfer ? 'border-[#0F766E]' : 'border-slate-300'
                }`}
              />
              <ChevronDown
                className={`-mt-1.5 h-5 w-5 transition-colors duration-500 ${
                  showTransfer ? 'text-[#0F766E]' : 'text-slate-300'
                }`}
              />
            </div>

            {/* ==================== RIGHT STAGE: BIM DIGITAL LEDGER ==================== */}
            <div className="self-center rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-[0_10px_30px_-8px_rgba(15,23,42,0.08)] sm:p-6">
              {/* Top Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
                <span className="text-sm font-bold text-[#0F172A]">
                  {t.ledger.cardTitle}
                </span>
                <span
                  className={`inline-flex items-center rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-bold text-[#15803D] transition-all duration-300 ${
                    showDone ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
                  }`}
                >
                  {t.ledger.syncedBadge}
                </span>
              </div>

              {/* Supplier, Order # & Date + Total */}
              <div
                className={`mt-4 flex flex-wrap items-start justify-between gap-3 transition-all duration-300 ${
                  showTransfer ? 'translate-x-0 opacity-100' : '-translate-x-2 opacity-40'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-base font-bold text-[#0F172A]">
                    {t.ledger.supplier}
                  </p>
                  <p className="mt-0.5 font-mono text-xs font-medium text-[#64748B]">
                    {t.ledger.orderMeta}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                    {t.ledger.totalLabel}
                  </p>
                  <p className="font-mono text-xl font-extrabold text-[#0F172A]">
                    {t.ledger.total}
                  </p>
                </div>
              </div>

              {/* Terms & Due Badges */}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-bold text-[#2B6CB0] transition-all duration-300 ${
                    showTransfer ? 'opacity-100' : 'opacity-40'
                  }`}
                >
                  {t.ledger.terms}
                </span>
                <span
                  className={`inline-flex items-center rounded-full bg-[#FEF3C7] px-3 py-1 text-xs font-bold text-[#B45309] transition-all duration-300 ${
                    showDone ? 'scale-100 opacity-100' : 'scale-90 opacity-0'
                  }`}
                >
                  {t.ledger.dueBadge}
                </span>
              </div>

              {/* Staggered Extracted Item Rows */}
              <div className="mt-4 space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:p-3.5">
                {EXTRACTED_ROWS.map((row, idx) => (
                  <div
                    key={row.code}
                    style={{
                      transitionDelay: showTransfer ? `${idx * 160}ms` : '0ms',
                    }}
                    className={`rounded-lg border border-slate-200/70 bg-white px-3 py-2 transition-all duration-300 ease-out ${
                      showTransfer
                        ? 'translate-x-0 opacity-100'
                        : '-translate-x-2 opacity-0'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs sm:text-[13px]">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="font-mono text-[11px] font-bold text-[#64748B]">
                          {row.code}
                        </span>
                        <span className="truncate font-semibold text-[#0F172A]">
                          {row.name}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-3 font-mono">
                        <span className="hidden text-[11px] text-[#64748B] sm:inline">
                          {row.qtyPrice}
                        </span>
                        <span className="font-bold text-[#0F172A]">{row.total}</span>
                      </div>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2 sm:hidden">
                      <span className="font-mono text-[11px] text-[#64748B]">
                        {row.qtyPrice}
                      </span>
                    </div>
                    {row.hasHike && (
                      <div className="mt-1.5">
                        <span
                          className={`inline-flex items-center rounded-full bg-[#FFEDD5] px-2.5 py-0.5 text-[11px] font-bold text-[#C2410C] transition-all duration-300 ${
                            showDone ? 'scale-100 opacity-100' : 'scale-90 opacity-0'
                          }`}
                        >
                          {t.ledger.alertBadge}
                        </span>
                      </div>
                    )}
                  </div>
                ))}

                {/* Muted Summary Row */}
                <p
                  style={{
                    transitionDelay: showTransfer ? `${EXTRACTED_ROWS.length * 160}ms` : '0ms',
                  }}
                  className={`truncate whitespace-nowrap pt-1 text-center font-mono text-[10.5px] text-[#64748B] transition-all duration-300 ease-out sm:text-[11px] ${
                    showTransfer
                      ? 'translate-x-0 opacity-100'
                      : '-translate-x-2 opacity-0'
                  }`}
                >
                  {t.ledger.summaryRow}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
