import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import type { Language } from '../i18n/translations';
import { useScrollReveal } from '../hooks/useScrollReveal';

interface SavingsCalculatorSectionProps {
  lang: Language;
}

const PRESETS = [
  { id: 'minimart', weekly: 15, avg: 45000 },
  { id: 'supermarket', weekly: 50, avg: 110000 },
  { id: 'wholesale', weekly: 120, avg: 220000 },
] as const;

const copy = {
  en: {
    eyebrow: 'ROI & MARGIN CALCULATOR',
    title: 'See how much manual invoice tracking costs your store.',
    presetsLabel: 'Store profile presets',
    presets: {
      minimart: 'Mini-Mart (15/wk · J$45k)',
      supermarket: 'Supermarket (50/wk · J$110k)',
      wholesale: 'Wholesale / Multi-Branch (120/wk · J$220k)',
    },
    weeklyLabel: 'Weekly Supplier Invoices',
    weeklyUnit: 'wk',
    avgLabel: 'Average Invoice Value (JMD)',
    cards: {
      adminTitle: 'Admin Time Reclaimed',
      adminUnit: 'hrs/mo',
      adminSub: '~6 min saved per snapped invoice vs. manual entry',
      hikeTitle: 'Price-Hike Leakage Caught (Annual)',
      hikeUnit: '/ yr',
      hikePill: '▲ +1.8% margin protected',
      hikeSub: 'Based on catching 1.8% unannounced supplier unit-cost increases',
      feesTitle: 'Late Fees & Duplicate Bills Prevented',
      feesUnit: '/ yr',
      feesSub: 'Automated Net 14 / Net 30 due-date alerts',
    },
    footnote:
      'Conservative estimates based on Jamaican retail & wholesale invoice workflows',
    cta: 'See Plans That Pay for Themselves',
  },
  zh: {
    eyebrow: '计算节省与防涨价收益',
    title: '测算手动录入发票对门店造成的隐性成本。',
    presetsLabel: '门店规模预设',
    presets: {
      minimart: '便利店 (15张/周 · J$45k)',
      supermarket: '中型超市 (50张/周 · J$110k)',
      wholesale: '批发 / 多门店 (120张/周 · J$220k)',
    },
    weeklyLabel: '每周供应商发票数量',
    weeklyUnit: '周',
    avgLabel: '平均单张发票金额 (JMD)',
    cards: {
      adminTitle: '每月节省的录单管理时间',
      adminUnit: '小时/月',
      adminSub: '每张拍照发票比手动录入节省约 6 分钟',
      hikeTitle: '全年拦截的供应商涨价漏损',
      hikeUnit: '/ 年',
      hikePill: '▲ 守护 +1.8% 利润率',
      hikeSub: '按识别 1.8% 供应商未通知的隐性单价上涨估算',
      feesTitle: '全年避免的滞纳金与重复入账',
      feesUnit: '/ 年',
      feesSub: '自动 14 / 30 天账期到期提醒与防重复入账',
    },
    footnote: '基于牙买加零售与批发进货单据流程的保守估算',
    cta: '查看高性价比方案',
  },
} as const;

export function SavingsCalculatorSection({ lang }: SavingsCalculatorSectionProps) {
  const [weeklyInvoices, setWeeklyInvoices] = useState(50);
  const [avgInvoice, setAvgInvoice] = useState(110000);
  const { ref, isVisible } = useScrollReveal<HTMLElement>(0.15);

  const t = copy[lang];

  const jmdFormatter = useMemo(
    () =>
      new Intl.NumberFormat('en-JM', {
        maximumFractionDigits: 0,
      }),
    [],
  );

  const hoursSavedPerMonth = Math.round(weeklyInvoices * 4.33 * 0.1);
  const annualPriceHikeCaught = Math.round(
    weeklyInvoices * avgInvoice * 52 * 0.018,
  );
  const annualLateFeesPrevented = Math.round(
    weeklyInvoices * avgInvoice * 52 * 0.005,
  );

  const weeklyPct = ((weeklyInvoices - 10) / (200 - 10)) * 100;
  const avgPct = ((avgInvoice - 25000) / (500000 - 25000)) * 100;

  return (
    <section
      ref={ref}
      id="calculator"
      className={`border-t border-[#E2E8F0] bg-[#F8FAFC] py-16 motion-safe:transition-all motion-safe:duration-[600ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none motion-reduce:transition-none sm:py-20 ${
        isVisible
          ? 'translate-y-0 scale-100 opacity-100'
          : 'translate-y-7 scale-[0.985] opacity-0'
      }`}
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#0F766E]">
            {t.eyebrow}
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
            {t.title}
          </h2>
        </div>

        <div className="mt-8 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm">
          <div className="grid gap-8 p-5 sm:p-8 lg:grid-cols-[1fr_1.15fr] lg:items-center lg:gap-10">
            {/* LEFT COLUMN: Store Presets & Sliders */}
            <div className="space-y-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {t.presetsLabel}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {PRESETS.map((preset) => {
                    const isActive =
                      weeklyInvoices === preset.weekly &&
                      avgInvoice === preset.avg;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setWeeklyInvoices(preset.weekly);
                          setAvgInvoice(preset.avg);
                        }}
                        aria-pressed={isActive}
                        className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-all duration-[180ms] ease-out cursor-pointer ${
                          isActive
                            ? 'border-[#2B6CB0] bg-[#EFF6FF] text-[#1E4872] shadow-2xs'
                            : 'border-[#E2E8F0] bg-[#F8FAFC] text-slate-600 hover:border-slate-300 hover:bg-white hover:text-slate-900'
                        }`}
                      >
                        {t.presets[preset.id]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Slider 1: Weekly Supplier Invoices */}
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4">
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor="calc-weekly-invoices"
                    className="text-sm font-semibold text-[#0F172A]"
                  >
                    {t.weeklyLabel}
                  </label>
                  <span className="inline-flex items-center rounded-lg border border-[#BAE6FD] bg-white px-2.5 py-1 font-mono text-sm font-bold tabular-nums text-[#2B6CB0] shadow-2xs">
                    {weeklyInvoices} / {t.weeklyUnit}
                  </span>
                </div>
                <input
                  id="calc-weekly-invoices"
                  type="range"
                  min={10}
                  max={200}
                  step={5}
                  value={weeklyInvoices}
                  onChange={(e) => setWeeklyInvoices(Number(e.target.value))}
                  style={{
                    background: `linear-gradient(to right, #2B6CB0 ${weeklyPct}%, #E2E8F0 ${weeklyPct}%)`,
                  }}
                  className="mt-4 h-2 w-full cursor-pointer appearance-none rounded-full accent-[#2B6CB0]"
                />
                <div className="mt-2 flex justify-between font-mono text-[11px] font-medium tabular-nums text-slate-400">
                  <span>10</span>
                  <span>100</span>
                  <span>200</span>
                </div>
              </div>

              {/* Slider 2: Average Invoice Value (JMD) */}
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4">
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor="calc-avg-invoice"
                    className="text-sm font-semibold text-[#0F172A]"
                  >
                    {t.avgLabel}
                  </label>
                  <span className="inline-flex items-center rounded-lg border border-[#BAE6FD] bg-white px-2.5 py-1 font-mono text-sm font-bold tabular-nums text-[#2B6CB0] shadow-2xs">
                    J${jmdFormatter.format(avgInvoice)}
                  </span>
                </div>
                <input
                  id="calc-avg-invoice"
                  type="range"
                  min={25000}
                  max={500000}
                  step={5000}
                  value={avgInvoice}
                  onChange={(e) => setAvgInvoice(Number(e.target.value))}
                  style={{
                    background: `linear-gradient(to right, #2B6CB0 ${avgPct}%, #E2E8F0 ${avgPct}%)`,
                  }}
                  className="mt-4 h-2 w-full cursor-pointer appearance-none rounded-full accent-[#2B6CB0]"
                />
                <div className="mt-2 flex justify-between font-mono text-[11px] font-medium tabular-nums text-slate-400">
                  <span>J$25,000</span>
                  <span>J$250,000</span>
                  <span>J$500,000</span>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Live Output Cards */}
            <div className="space-y-3.5">
              {/* Card 1: Admin Time Reclaimed */}
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 transition-colors">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#2B6CB0]">
                      <Clock className="h-4.5 w-4.5" />
                    </span>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-[#2B6CB0]">
                        {t.cards.adminTitle}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {t.cards.adminSub}
                      </p>
                    </div>
                  </div>
                  <p className="shrink-0 font-mono text-xl font-extrabold tabular-nums text-[#2B6CB0] sm:text-2xl">
                    {hoursSavedPerMonth}{' '}
                    <span className="text-xs font-bold text-slate-500">
                      {t.cards.adminUnit}
                    </span>
                  </p>
                </div>
              </div>

              {/* Card 2: Price-Hike Leakage Caught (Annual) */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 transition-colors">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                  <div className="flex items-start gap-2.5">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-[#15803D]">
                      <TrendingUp className="h-4.5 w-4.5" />
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-bold uppercase tracking-wide text-[#15803D]">
                          {t.cards.hikeTitle}
                        </p>
                        <span className="inline-flex items-center rounded-full border border-[#FDBA74] bg-[#FFF7ED] px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#C2410C]">
                          {t.cards.hikePill}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        {t.cards.hikeSub}
                      </p>
                    </div>
                  </div>
                  <p className="shrink-0 font-mono text-xl font-extrabold tabular-nums text-[#15803D] sm:text-right sm:text-2xl">
                    J${jmdFormatter.format(annualPriceHikeCaught)}{' '}
                    <span className="text-xs font-bold text-emerald-700/80">
                      {t.cards.hikeUnit}
                    </span>
                  </p>
                </div>
              </div>

              {/* Card 3: Late Fees & Duplicate Bills Prevented */}
              <div className="rounded-xl border border-teal-200/80 bg-[#F0FDFA]/70 p-4 transition-colors">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                  <div className="flex items-start gap-2.5">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-100 text-[#0F766E]">
                      <ShieldCheck className="h-4.5 w-4.5" />
                    </span>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-[#0F766E]">
                        {t.cards.feesTitle}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {t.cards.feesSub}
                      </p>
                    </div>
                  </div>
                  <p className="shrink-0 font-mono text-xl font-extrabold tabular-nums text-[#0F766E] sm:text-right sm:text-2xl">
                    J${jmdFormatter.format(annualLateFeesPrevented)}{' '}
                    <span className="text-xs font-bold text-teal-700/80">
                      {t.cards.feesUnit}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Bar inside card */}
          <div className="flex flex-col items-start justify-between gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5 sm:flex-row sm:items-center sm:px-8">
            <p className="text-xs text-slate-500">{t.footnote}</p>
            <a
              href="#pricing"
              className="group inline-flex shrink-0 items-center gap-1.5 text-xs font-bold text-[#2B6CB0] transition-all duration-[180ms] ease-out hover:-translate-y-[1px] hover:text-[#1E4872] motion-reduce:transform-none motion-reduce:transition-none"
            >
              <span>{t.cta}</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-[180ms] ease-out group-hover:translate-x-1 motion-reduce:transform-none motion-reduce:transition-none" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
