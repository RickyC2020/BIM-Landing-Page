import { useState, type CSSProperties, type MouseEvent } from 'react';
import {
  AlertTriangle,
  Calculator,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  FileText,
  Globe2,
  MessageCircle,
  Monitor,
  Smartphone,
  Tablet,
  TrendingUp,
} from 'lucide-react';
import type { Language, TranslationContent } from '../i18n/translations';
import { useScrollReveal } from '../hooks/useScrollReveal';

interface FeaturesSectionProps {
  t: TranslationContent;
  lang: Language;
}

type BillFilter = 'all' | 'paid' | 'due' | 'overdue';

const bentoCopy = {
  en: {
    scanCard: {
      fileName: 'INV-2026-412.pdf',
      badge: 'Auto Scan',
      summary: '12 line items extracted · Tax & totals verified',
      rows: [
        { label: 'Supplier', value: 'Blue Mountain Wholesale Ltd.', badge: null },
        { label: 'Item SKU', value: 'Sparkling Spring Water 500ml (24pk)', badge: null },
        { label: 'Unit Cost', value: 'J$1,850.00', badge: '▲ +5.8%' },
        { label: 'Due Date', value: 'Net 14 · Due in 14d', badge: null },
      ],
    },
    priceCard: {
      item: 'Sparkling Spring Water 500ml (24pk)',
      prevLabel: 'Last Invoice',
      currLabel: 'New Price',
      toggleBtnOff: 'Calculate Annual Impact (20 cases/wk)',
      toggleBtnOn: 'Hide Annual Impact',
      savedFigure: 'J$124,800/year',
      savedCaption: 'potential margin saved at 20 cases/week',
    },
    whatsappCard: {
      supplier: 'Blue Mountain Wholesale Ltd.',
      terms: 'Net 14 · 20 cases low stock',
      btnOff: 'Preview Pro WhatsApp Reorder',
      btnOn: 'Hide Message Preview',
      forecastTitle: '3-Date Restock Forecast',
      forecastDates: ['Nov 25 · Check stock', 'Dec 02 · Check stock', 'Dec 09 · Check stock'],
      bubbleTitle: 'Pre-filled WhatsApp Draft',
      bubbleText:
        'Hi Blue Mountain Wholesale, please send 20x Sparkling Spring Water 500ml (24pk) & 10x 100% Orange Juice 1L for Tropical Star Mart.',
      bubbleMeta: '11:42 AM · Ready to send',
    },
    billsCard: {
      filters: [
        { id: 'all' as const, label: 'All' },
        { id: 'paid' as const, label: 'Paid' },
        { id: 'due' as const, label: 'Due Soon' },
        { id: 'overdue' as const, label: 'Overdue' },
      ],
      bills: [
        {
          supplier: 'Blue Mountain Wholesale Ltd.',
          inv: 'INV-2026-409',
          amount: 'J$101,315',
          status: 'due' as const,
          statusLabel: 'Due Soon',
        },
        {
          supplier: 'Harbour View Provisions',
          inv: 'INV-2026-388',
          amount: 'J$184,200',
          status: 'overdue' as const,
          statusLabel: 'Overdue',
        },
        {
          supplier: 'St. Catherine Cold Storage',
          inv: 'INV-2026-371',
          amount: 'J$127,335',
          status: 'paid' as const,
          statusLabel: 'Paid',
        },
      ],
    },
    syncCard: {
      hub: 'BIM Cloud · 1 Admin + Staff Codes',
      devices: [
        { label: 'iPhone', sub: 'Admin · Full Access' },
        { label: 'iPad', sub: 'Staff Code · Scan Only' },
        { label: 'Web Portal', sub: 'Admin · Ledger & Exports' },
      ],
    },
  },
  zh: {
    scanCard: {
      fileName: 'INV-2026-412.pdf',
      badge: '自动扫描',
      summary: '已识别 12 项商品明细 · 税额与总额已核验',
      rows: [
        { label: '供应商', value: '蓝山批发有限公司', badge: null },
        { label: '商品 SKU', value: '气泡山泉水 500ml (24瓶装)', badge: null },
        { label: '单价', value: 'J$1,850.00', badge: '▲ +5.8%' },
        { label: '到期日', value: '14天账期 · 14天后到期', badge: null },
      ],
    },
    priceCard: {
      item: '气泡山泉水 500ml (24瓶装)',
      prevLabel: '上次进货价',
      currLabel: '本次新报价',
      toggleBtnOff: '测算年度成本影响 (每周20箱)',
      toggleBtnOn: '收起年度影响',
      savedFigure: 'J$124,800/年',
      savedCaption: '按每周进货 20 箱测算可守住的利润',
    },
    whatsappCard: {
      supplier: '蓝山批发有限公司',
      terms: '14 天账期 · 20 箱低库存预警',
      btnOff: '预览专业版 WhatsApp 补货',
      btnOn: '收起消息预览',
      forecastTitle: '未来 3 次补货预测',
      forecastDates: ['11/25 · 检查库存', '12/02 · 检查库存', '12/09 · 检查库存'],
      bubbleTitle: '已预填 WhatsApp 订货草稿',
      bubbleText:
        '您好 蓝山批发，请为 热带之星超市 配送 20箱 气泡山泉水 500ml (24瓶装) 及 10箱 100% 纯橙汁 1L。',
      bubbleMeta: '11:42 AM · 可直接发送',
    },
    billsCard: {
      filters: [
        { id: 'all' as const, label: '全部' },
        { id: 'paid' as const, label: '已付' },
        { id: 'due' as const, label: '即将到期' },
        { id: 'overdue' as const, label: '已逾期' },
      ],
      bills: [
        {
          supplier: '蓝山批发有限公司',
          inv: 'INV-2026-409',
          amount: 'J$101,315',
          status: 'due' as const,
          statusLabel: '即将到期',
        },
        {
          supplier: '海景食品供应公司',
          inv: 'INV-2026-388',
          amount: 'J$184,200',
          status: 'overdue' as const,
          statusLabel: '已逾期',
        },
        {
          supplier: '圣凯瑟琳冷链仓储',
          inv: 'INV-2026-371',
          amount: 'J$127,335',
          status: 'paid' as const,
          statusLabel: '已付',
        },
      ],
    },
    syncCard: {
      hub: 'BIM 云端 · 1 位管理员 + 员工邀请码',
      devices: [
        { label: 'iPhone', sub: '管理员 · 完整权限' },
        { label: 'iPad', sub: '邀请码 · 仅限录单' },
        { label: '网页端门户', sub: '管理员 · 账本与导出' },
      ],
    },
  },
} as const;

export function FeaturesSection({ t, lang }: FeaturesSectionProps) {
  const { ref, isVisible } = useScrollReveal<HTMLDivElement>(0.2);
  const [showAnnualImpact, setShowAnnualImpact] = useState(true);
  const [showWhatsappBubble, setShowWhatsappBubble] = useState(true);
  const [billFilter, setBillFilter] = useState<BillFilter>('all');

  const c = bentoCopy[lang];
  const [scanItem, priceItem, billsItem, whatsappItem, syncItem, bilingualItem] =
    t.features.items;

  const handleCardMouseMove = (e: MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mouse-x', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--mouse-y', `${e.clientY - rect.top}px`);
    e.currentTarget.style.setProperty('--spotlight-opacity', '1');
  };

  const handleCardMouseLeave = (e: MouseEvent<HTMLElement>) => {
    e.currentTarget.style.setProperty('--spotlight-opacity', '0');
  };

  const spotlightBorder = (
    <div
      aria-hidden="true"
      className="feature-spotlight-border pointer-events-none absolute -inset-px z-20 rounded-[inherit] transition-opacity duration-300"
    />
  );

  return (
    <section
      id="features"
      className="scroll-mt-20 border-y border-slate-200/80 bg-slate-100/95 py-20 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#3B6E9C]">
            {t.features.eyebrow}
          </p>
          <h2 className="mt-2.5 text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
            {t.features.title}
          </h2>
        </div>

        {/* 6-Card Benefit + Interactive Bento Grid */}
        <div ref={ref} className="mt-10 grid gap-6 md:grid-cols-2">
          {/* CARD 1: Snap & Save Invoices in Seconds */}
          {scanItem && (
            <div
              style={{ transitionDelay: isVisible ? '0ms' : '0ms' }}
              className={`flex motion-safe:transition-all motion-safe:duration-[600ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none motion-reduce:transition-none ${isVisible ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-7 scale-[0.985] opacity-0'
                }`}
            >
              <article
                onMouseMove={handleCardMouseMove}
                onMouseLeave={handleCardMouseLeave}
                style={{ '--spotlight-color': 'rgba(37, 99, 235, 0.9)' } as CSSProperties}
                className="feature-spotlight-card relative flex w-full flex-col justify-between overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs transition-all duration-200 ease-out delay-0 hover:-translate-y-0.5 hover:shadow-md sm:p-7"
              >
                {spotlightBorder}
                <div>
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#3B6E9C]/20 bg-[#3B6E9C]/10 text-[#3B6E9C]">
                    <Camera className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-xl font-bold text-[#0F172A]">{scanItem.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                    {scanItem.description}
                  </p>

                  <div
                    className={`mt-4 origin-center rounded-xl border p-3 motion-safe:transition-all motion-safe:duration-500 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none motion-reduce:transition-none ${
                      isVisible
                        ? 'rotate-0 border-[#E2E8F0] bg-[#F8FAFC] shadow-2xs'
                        : '-rotate-4 border-[#FDE68A] bg-[#FFFBEB] shadow-md'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 pb-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText className="h-4 w-4 shrink-0 text-[#3B6E9C]" />
                        <span className="truncate font-mono text-xs font-bold text-[#0F172A]">
                          {c.scanCard.fileName}
                        </span>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        <CheckCircle2 className="h-2.5 w-2.5" />
                        {c.scanCard.badge}
                      </span>
                    </div>
                    <div className="mt-2.5 space-y-1.5">
                      {c.scanCard.rows.map((row, rowIdx) => (
                        <div
                          key={row.label}
                          style={{
                            transitionDelay: isVisible ? `${(rowIdx + 1) * 60}ms` : '0ms',
                          }}
                          className={`flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 text-[11px] motion-safe:transition-all motion-safe:duration-[420ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:translate-y-0 motion-reduce:opacity-100 motion-reduce:transition-none ${
                            isVisible
                              ? 'translate-y-0 opacity-100'
                              : 'translate-y-2 opacity-0'
                          }`}
                        >
                          <span className="shrink-0 font-medium text-[#64748B]">
                            {row.label}
                          </span>
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate font-semibold text-[#0F172A]">
                              {row.value}
                            </span>
                            {row.badge && (
                              <span className="shrink-0 rounded bg-[#FFF7ED] px-1 py-0.5 font-mono text-[9.5px] font-extrabold text-[#C2410C] ring-1 ring-[#FDBA74]">
                                {row.badge}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <ul className="mt-5 flex flex-wrap gap-2 border-t border-[#E2E8F0] pt-4">
                  {scanItem.highlights.map((h) => (
                    <li
                      key={h}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-[#1E293B]"
                    >
                      <Check className="h-3 w-3 text-[#3B6E9C]" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </article>
            </div>
          )}

          {/* CARD 2: Catch Supplier Price Increases (Interactive Price-Creep Calculator) */}
          {priceItem && (
            <div
              style={{ transitionDelay: isVisible ? '90ms' : '0ms' }}
              className={`flex motion-safe:transition-all motion-safe:duration-[600ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none motion-reduce:transition-none ${isVisible ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-7 scale-[0.985] opacity-0'
                }`}
            >
              <article
                onMouseMove={handleCardMouseMove}
                onMouseLeave={handleCardMouseLeave}
                style={{ '--spotlight-color': 'rgba(225, 29, 72, 0.9)' } as CSSProperties}
                className="feature-spotlight-card relative flex w-full flex-col justify-between overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs transition-all duration-200 ease-out delay-0 hover:-translate-y-0.5 hover:shadow-md sm:p-7"
              >
                {spotlightBorder}
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#3B6E9C]/20 bg-[#3B6E9C]/10 text-[#3B6E9C]">
                      <Calculator className="h-5 w-5" />
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1 font-mono text-xs font-extrabold text-[#DC2626]">
                      <TrendingUp className="h-3.5 w-3.5" />
                      ▲ +5.8%
                    </span>
                  </div>

                  <h3 className="mt-4 text-xl font-bold text-[#0F172A]">{priceItem.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                    {priceItem.description}
                  </p>

                  <p className="mt-3 text-xs font-semibold text-[#0F172A]">{c.priceCard.item}</p>
                  <div className="mt-2 grid grid-cols-2 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <div>
                      <p className="text-[11px] text-[#64748B]">{c.priceCard.prevLabel}</p>
                      <p className="mt-0.5 font-mono text-base font-bold text-[#64748B] line-through">
                        J$2,030
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#64748B]">{c.priceCard.currLabel}</p>
                      <p className="mt-0.5 font-mono text-base font-extrabold text-[#DC2626]">
                        J$2,150
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-3 space-y-2.5">
                  {showAnnualImpact && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5">
                      <p className="font-mono text-lg font-extrabold text-emerald-800">
                        {c.priceCard.savedFigure}
                      </p>
                      <p className="text-xs font-medium text-emerald-700">
                        {c.priceCard.savedCaption}
                      </p>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowAnnualImpact((prev) => !prev)}
                    className="w-full rounded-xl border border-[#3B6E9C]/30 bg-[#F0F9FF] px-4 py-2 text-xs font-bold text-[#3B6E9C] transition hover:bg-[#3B6E9C] hover:text-white cursor-pointer"
                  >
                    {showAnnualImpact ? c.priceCard.toggleBtnOn : c.priceCard.toggleBtnOff}
                  </button>
                </div>
              </article>
            </div>
          )}

          {/* CARD 3: Never Miss a Bill Due Date (Interactive Bill Status Filter) */}
          {billsItem && (
            <div
              style={{ transitionDelay: isVisible ? '180ms' : '0ms' }}
              className={`flex motion-safe:transition-all motion-safe:duration-[600ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none motion-reduce:transition-none ${isVisible ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-7 scale-[0.985] opacity-0'
                }`}
            >
              <article
                onMouseMove={handleCardMouseMove}
                onMouseLeave={handleCardMouseLeave}
                style={{ '--spotlight-color': 'rgba(217, 119, 6, 0.9)' } as CSSProperties}
                className="feature-spotlight-card relative flex w-full flex-col justify-between overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs transition-all duration-200 ease-out delay-0 hover:-translate-y-0.5 hover:shadow-md sm:p-7"
              >
                {spotlightBorder}
                <div>
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#3B6E9C]/20 bg-[#3B6E9C]/10 text-[#3B6E9C]">
                    <Clock className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-xl font-bold text-[#0F172A]">{billsItem.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                    {billsItem.description}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {c.billsCard.filters.map((f) => {
                      const isActive = billFilter === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setBillFilter(f.id)}
                          className={`rounded-full border px-3 py-1 text-xs font-bold transition cursor-pointer ${isActive
                            ? 'border-[#3B6E9C] bg-[#3B6E9C] text-white'
                            : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:border-[#CBD5E1] hover:text-[#0F172A]'
                            }`}
                        >
                          {f.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-3.5 space-y-2">
                    {c.billsCard.bills.map((bill) => {
                      const isHighlighted =
                        billFilter === 'all' || billFilter === bill.status;
                      return (
                        <div
                          key={bill.inv}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-all duration-200 ${isHighlighted
                            ? 'border-[#E2E8F0] bg-[#F8FAFC] opacity-100'
                            : 'border-[#F1F5F9] bg-white opacity-35'
                            }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#0F172A]">
                              {bill.supplier}
                            </p>
                            <p className="font-mono text-[10px] text-[#64748B]">{bill.inv}</p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#0F172A]">
                              {bill.amount}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${bill.status === 'paid'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : bill.status === 'due'
                                  ? 'border-amber-200 bg-amber-50 text-amber-700'
                                  : 'border-rose-200 bg-rose-50 text-rose-700'
                                }`}
                            >
                              {bill.status === 'paid' && <CheckCircle2 className="h-2.5 w-2.5" />}
                              {bill.status === 'due' && <Clock className="h-2.5 w-2.5" />}
                              {bill.status === 'overdue' && <AlertTriangle className="h-2.5 w-2.5" />}
                              {bill.statusLabel}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </article>
            </div>
          )}

          {/* CARD 4: One-Tap WhatsApp Reordering (Interactive Preview) */}
          {whatsappItem && (
            <div
              style={{ transitionDelay: isVisible ? '270ms' : '0ms' }}
              className={`flex motion-safe:transition-all motion-safe:duration-[600ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none motion-reduce:transition-none ${isVisible ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-7 scale-[0.985] opacity-0'
                }`}
            >
              <article
                onMouseMove={handleCardMouseMove}
                onMouseLeave={handleCardMouseLeave}
                style={{ '--spotlight-color': 'rgba(16, 185, 129, 0.9)' } as CSSProperties}
                className="feature-spotlight-card relative flex w-full flex-col justify-between overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs transition-all duration-200 ease-out delay-0 hover:-translate-y-0.5 hover:shadow-md sm:p-7"
              >
                {spotlightBorder}
                <div>
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
                    <MessageCircle className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-xl font-bold text-[#0F172A]">{whatsappItem.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                    {whatsappItem.description}
                  </p>

                  <div className="mt-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <p className="text-xs font-bold text-[#0F172A]">{c.whatsappCard.supplier}</p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">{c.whatsappCard.terms}</p>
                    <div className="mt-2 border-t border-[#E2E8F0] pt-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#3B6E9C]">
                        {c.whatsappCard.forecastTitle}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {c.whatsappCard.forecastDates.map((d) => (
                          <span
                            key={d}
                            className="rounded-md border border-[#BAE6FD] bg-[#F0F9FF] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#1C608C]"
                          >
                            {d}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {showWhatsappBubble && (
                    <div className="mt-3 rounded-2xl rounded-tl-sm border border-emerald-200 bg-[#ECFDF5] p-3 shadow-2xs">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                        {c.whatsappCard.bubbleTitle}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#0F172A]">
                        “{c.whatsappCard.bubbleText}”
                      </p>
                      <p className="mt-1 text-right text-[10px] font-medium text-emerald-700">
                        {c.whatsappCard.bubbleMeta} ✓✓
                      </p>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowWhatsappBubble((prev) => !prev)}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#3B6E9C] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#2F5A82] cursor-pointer"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>{showWhatsappBubble ? c.whatsappCard.btnOn : c.whatsappCard.btnOff}</span>
                </button>
              </article>
            </div>
          )}

          {/* CARD 5: Works on iPhone, iPad & Android (Cross-Device Sync Visual) */}
          {syncItem && (
            <div
              style={{ transitionDelay: isVisible ? '360ms' : '0ms' }}
              className={`flex motion-safe:transition-all motion-safe:duration-[600ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none motion-reduce:transition-none ${isVisible ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-7 scale-[0.985] opacity-0'
                }`}
            >
              <article
                onMouseMove={handleCardMouseMove}
                onMouseLeave={handleCardMouseLeave}
                style={{ '--spotlight-color': 'rgba(14, 165, 233, 0.9)' } as CSSProperties}
                className="feature-spotlight-card relative flex w-full flex-col justify-between overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs transition-all duration-200 ease-out delay-0 hover:-translate-y-0.5 hover:shadow-md sm:p-7"
              >
                {spotlightBorder}
                <div>
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#3B6E9C]/20 bg-[#3B6E9C]/10 text-[#3B6E9C]">
                    <Cloud className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-xl font-bold text-[#0F172A]">{syncItem.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                    {syncItem.description}
                  </p>
                </div>

                <div className="mt-5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                  <div className="flex flex-col items-center">
                    <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-[#3B6E9C] text-white shadow-sm">
                      <Cloud className="h-5 w-5" />
                      <span className="absolute -right-1 -top-1 flex h-2.5 w-2.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                      </span>
                    </div>
                    <span className="mt-1 text-[10px] font-bold text-[#3B6E9C]">
                      {c.syncCard.hub}
                    </span>
                  </div>

                  <div className="mx-auto my-1.5 flex w-4/5 items-center justify-between">
                    <div className="h-3 w-px bg-[#3B6E9C]/35" />
                    <div className="h-3 w-px bg-[#3B6E9C]/35" />
                    <div className="h-3 w-px bg-[#3B6E9C]/35" />
                  </div>
                  <div className="mx-auto -mt-1.5 mb-2 h-px w-4/5 bg-[#3B6E9C]/35" />

                  <div className="grid grid-cols-3 gap-2">
                    {c.syncCard.devices.map((device, i) => {
                      const Icon = i === 1 ? Tablet : i === 2 ? Monitor : Smartphone;
                      return (
                        <div
                          key={device.label}
                          className="flex flex-col items-center rounded-xl border border-[#E2E8F0] bg-white px-2 py-2.5 text-center shadow-2xs"
                        >
                          <Icon className="h-4 w-4 text-[#3B6E9C]" />
                          <span className="mt-1 text-[11px] font-bold text-[#0F172A]">
                            {device.label}
                          </span>
                          <span className="text-[9.5px] text-[#64748B]">{device.sub}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </article>
            </div>
          )}

          {/* CARD 6: Switch Between English & Chinese */}
          {bilingualItem && (
            <div
              style={{ transitionDelay: isVisible ? '450ms' : '0ms' }}
              className={`flex motion-safe:transition-all motion-safe:duration-[600ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none motion-reduce:transition-none ${isVisible ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-7 scale-[0.985] opacity-0'
                }`}
            >
              <article
                onMouseMove={handleCardMouseMove}
                onMouseLeave={handleCardMouseLeave}
                style={{ '--spotlight-color': 'rgba(99, 102, 241, 0.9)' } as CSSProperties}
                className="feature-spotlight-card relative flex w-full flex-col justify-between overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs transition-all duration-200 ease-out delay-0 hover:-translate-y-0.5 hover:shadow-md sm:p-7"
              >
                {spotlightBorder}
                <div>
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#3B6E9C]/20 bg-[#3B6E9C]/10 text-[#3B6E9C]">
                    <Globe2 className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-xl font-bold text-[#0F172A]">
                    {bilingualItem.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                    {bilingualItem.description}
                  </p>
                </div>

                <div className="mt-5 space-y-4">
                  <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                    <span className="text-xs font-semibold text-[#0F172A]">
                      {lang === 'zh' ? '当前界面语言' : 'Active Language'}
                    </span>
                    <span className="rounded-lg bg-[#3B6E9C] px-3 py-1 text-xs font-bold text-white">
                      {lang === 'zh' ? '简体中文' : 'English'}
                    </span>
                  </div>

                  <ul className="flex flex-wrap gap-2 border-t border-[#E2E8F0] pt-4">
                    {bilingualItem.highlights.map((h) => (
                      <li
                        key={h}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-[#1E293B]"
                      >
                        <Check className="h-3 w-3 text-[#3B6E9C]" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
