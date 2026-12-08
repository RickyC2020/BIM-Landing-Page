import { useLayoutEffect, useRef, useState } from 'react';
import { Check, CreditCard, Globe, Loader2, Smartphone } from 'lucide-react';
import type { Language, TranslationContent } from '../i18n/translations';
import { getScanUsageBarTheme, type PlanTier } from '../services/portalService';
import { useScrollReveal } from '../hooks/useScrollReveal';

export type BillingCycle = 'monthly' | 'yearly';

const TIER_ID_TO_PLAN: Record<string, PlanTier> = {
  starter: 'starter',
  'shop-pro': 'pro',
  'multi-store': 'wholesale',
};

interface PricingSectionProps {
  t: TranslationContent;
  lang?: Language;
  isAuthenticated?: boolean;
  currentTier?: PlanTier;
  subscriptionStatus?: string;
  hasPaddleCustomer?: boolean;
  scansUsed?: number | null;
  scanLimit?: number | null;
  checkoutLoadingTier?: PlanTier | null;
  portalLoading?: boolean;
  billingError?: string | null;
  onSelectPlan: (tierId: string, billingCycle: BillingCycle) => void;
  onManageBilling?: () => void;
}

export function PricingSection({
  t,
  lang = 'en',
  isAuthenticated = false,
  currentTier = 'starter',
  subscriptionStatus = '',
  hasPaddleCustomer = false,
  scansUsed = null,
  scanLimit = null,
  checkoutLoadingTier = null,
  portalLoading = false,
  billingError = null,
  onSelectPlan,
  onManageBilling,
}: PricingSectionProps) {
  const { ref, isVisible } = useScrollReveal<HTMLDivElement>(0.15);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [isPriceFading, setIsPriceFading] = useState(false);

  const monthlyBtnRef = useRef<HTMLButtonElement | null>(null);
  const yearlyBtnRef = useRef<HTMLButtonElement | null>(null);
  const [togglePill, setTogglePill] = useState({ left: 4, width: 92 });

  const isYearly = billingCycle === 'yearly';

  useLayoutEffect(() => {
    const updateTogglePill = () => {
      const target = isYearly ? yearlyBtnRef.current : monthlyBtnRef.current;
      if (target) {
        setTogglePill({
          left: target.offsetLeft,
          width: target.offsetWidth,
        });
      }
    };
    updateTogglePill();
    window.addEventListener('resize', updateTogglePill);
    return () => window.removeEventListener('resize', updateTogglePill);
  }, [isYearly, t.pricing.billingMonthly, t.pricing.billingYearly]);

  const handleSelectBilling = (next: BillingCycle) => {
    if (next === billingCycle) return;
    setIsPriceFading(true);
    setTimeout(() => {
      setBillingCycle(next);
      setIsPriceFading(false);
    }, 140);
  };

  return (
    <section
      id="pricing"
      className="scroll-mt-20 border-t border-[#E2E8F0] bg-white py-20 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#3B6E9C]">
            {t.pricing.eyebrow}
          </p>
          <h2 className="mt-2.5 text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
            {t.pricing.title}
          </h2>
          <p className="mt-3.5 text-base leading-relaxed text-[#64748B]">
            {t.pricing.subtitle}
          </p>

          {/* Monthly / Yearly Billing Toggle with Smooth Gliding Pill */}
          <div className="relative mt-7 inline-flex items-center rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] p-1">
            <div
              aria-hidden="true"
              style={{
                transform: `translateX(${togglePill.left - 4}px)`,
                width: `${togglePill.width}px`,
              }}
              className="pointer-events-none absolute bottom-1 top-1 left-1 rounded-lg bg-[#3B6E9C] shadow-xs transition-all duration-300 ease-out"
            />
            <button
              ref={monthlyBtnRef}
              type="button"
              onClick={() => handleSelectBilling('monthly')}
              aria-pressed={!isYearly}
              className={`relative z-10 whitespace-nowrap rounded-lg px-5 py-2 text-xs font-bold transition-colors duration-200 cursor-pointer ${
                !isYearly ? 'text-white' : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {t.pricing.billingMonthly}
            </button>
            <button
              ref={yearlyBtnRef}
              type="button"
              onClick={() => handleSelectBilling('yearly')}
              aria-pressed={isYearly}
              className={`relative z-10 whitespace-nowrap rounded-lg px-5 py-2 text-xs font-bold transition-colors duration-200 cursor-pointer ${
                isYearly ? 'text-white' : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {t.pricing.billingYearly}
            </button>
          </div>

          {isAuthenticated && (() => {
            const activeTierName =
              t.pricing.tiers.find((item) => TIER_ID_TO_PLAN[item.id] === currentTier)?.name ||
              currentTier;
            const normalizedStatus = subscriptionStatus.toLowerCase();
            const statusLabel =
              currentTier === 'starter' && (!normalizedStatus || normalizedStatus === 'free')
                ? lang === 'zh'
                  ? '免费版'
                  : 'Free'
                : normalizedStatus === 'active'
                  ? lang === 'zh'
                    ? '已激活'
                    : 'Active'
                  : normalizedStatus === 'trialing'
                    ? lang === 'zh'
                      ? '试用中'
                      : 'Trialing'
                    : normalizedStatus === 'past_due'
                      ? lang === 'zh'
                        ? '待续费'
                        : 'Past Due'
                      : normalizedStatus
                        ? subscriptionStatus.replace(/_/g, ' ')
                        : lang === 'zh'
                          ? '已激活'
                          : 'Active';
            const isPastDue = normalizedStatus === 'past_due';

            const hasQuota =
              scansUsed !== null &&
              scansUsed !== undefined &&
              scanLimit !== null &&
              scanLimit !== undefined;
            const used = hasQuota ? Math.max(0, Math.floor(scansUsed)) : 0;
            const limit = hasQuota ? Math.max(0, Math.floor(scanLimit)) : 0;
            const remaining = Math.max(0, limit - used);
            const { pct, barColorClass, pillClass } = getScanUsageBarTheme(
              used,
              limit,
            );

            return (
              <div className="mx-auto mt-5 flex flex-col items-center">
                <div className="flex w-fit flex-wrap items-center justify-center gap-2 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-1.5 text-xs shadow-2xs">
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      isPastDue ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                  />
                  <span className="font-semibold text-[#475569]">
                    {lang === 'zh' ? '当前方案：' : 'Active Plan:'}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-bold ${
                      isPastDue
                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {activeTierName} · {statusLabel}
                  </span>
                  {hasPaddleCustomer && onManageBilling && (
                    <button
                      type="button"
                      disabled={portalLoading}
                      onClick={onManageBilling}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#3B6E9C]/35 bg-white px-3 py-0.5 text-xs font-bold text-[#3B6E9C] transition hover:border-[#3B6E9C] hover:bg-[#3B6E9C] hover:text-white disabled:opacity-60 cursor-pointer"
                    >
                      {portalLoading ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <CreditCard className="h-3 w-3" />
                      )}
                      <span>{lang === 'zh' ? '管理账单' : 'Manage Billing'}</span>
                    </button>
                  )}
                </div>

                {hasQuota && (
                  <div className="mt-2 flex flex-col items-center gap-1.5">
                    <span
                      className={`inline-flex items-center rounded-full border px-3 py-0.5 text-[11.5px] font-semibold tabular-nums ${pillClass}`}
                    >
                      {t.pricing.autoScanQuotaStatus
                        .replace('{used}', String(used))
                        .replace('{limit}', String(limit))
                        .replace('{remaining}', String(remaining))}
                    </span>
                    <div
                      className="h-1.5 w-48 overflow-hidden rounded-full bg-slate-200/80"
                      role="progressbar"
                      aria-valuenow={used}
                      aria-valuemin={0}
                      aria-valuemax={limit}
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barColorClass}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {billingError && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
              {billingError}
            </div>
          )}
        </div>

        {/* 3-Tier Pricing Grid */}
        <div ref={ref} className="mt-10 grid gap-6 lg:grid-cols-3 lg:items-stretch">
          {t.pricing.tiers.map((tier, index) => {
            const mappedPlan = TIER_ID_TO_PLAN[tier.id] || 'starter';
            const isCurrentTier = isAuthenticated && currentTier === mappedPlan;
            const isCheckingOut = checkoutLoadingTier === mappedPlan;
            const isPopular = Boolean(tier.popular);
            const displayPrice =
              isYearly && tier.yearlyPrice ? tier.yearlyPrice : tier.price;
            const displayPeriod =
              isYearly && tier.yearlyPeriod ? tier.yearlyPeriod : tier.period;
            const displayNote =
              isYearly && tier.yearlyPriceNote
                ? tier.yearlyPriceNote
                : tier.priceNote;
            const showSavingsBadge = isYearly && Boolean(tier.yearlySavingsBadge);

            return (
              <div
                key={tier.id}
                style={{ transitionDelay: isVisible ? `${index * 90}ms` : '0ms' }}
                className={`flex motion-safe:transition-all motion-safe:duration-[600ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none motion-reduce:transition-none ${
                  isVisible
                    ? 'translate-y-0 scale-100 opacity-100'
                    : 'translate-y-7 scale-[0.985] opacity-0'
                }`}
              >
                <article
                  className={`relative flex w-full min-w-0 flex-col justify-between rounded-2xl border p-6 transition-all duration-200 ease-out delay-0 hover:-translate-y-0.5 sm:p-7 ${
                    isCurrentTier
                      ? 'border-emerald-500/60 bg-emerald-50/15 shadow-lg shadow-emerald-500/10 ring-2 ring-emerald-500/30 hover:shadow-xl'
                      : isPopular
                        ? 'border-[#3B6E9C] bg-white shadow-lg shadow-[#3B6E9C]/10 ring-2 ring-[#3B6E9C]/20 hover:shadow-xl'
                        : 'border-[#E2E8F0] bg-white shadow-xs hover:border-[#3B6E9C]/40 hover:shadow-md'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-bold text-[#0F172A]">{tier.name}</h3>
                      {isCurrentTier ? (
                        <span className="inline-flex items-center rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white">
                          {lang === 'zh' ? '当前方案' : 'Current Plan'}
                        </span>
                      ) : (
                        tier.badge && (
                          <span className="inline-flex items-center rounded-full bg-[#3B6E9C] px-2.5 py-1 text-[11px] font-bold text-white">
                            {tier.badge}
                          </span>
                        )
                      )}
                    </div>

                    {/* Price Figure with Smooth Vertical Slide & Fade */}
                    <div
                      className={`mt-4 flex items-baseline gap-1.5 transition-all duration-250 ease-out ${
                        isPriceFading
                          ? 'translate-y-1.5 opacity-0'
                          : 'translate-y-0 opacity-100'
                      }`}
                    >
                      <span className="font-mono text-3xl font-extrabold tracking-tight text-[#0F172A] tabular-nums sm:text-4xl">
                        {displayPrice}
                      </span>
                      <span className="text-sm font-medium text-[#64748B]">
                        {displayPeriod}
                      </span>
                    </div>

                    {/* Reserved Height Billing Subtext & Savings Badge (Zero Layout Jump) */}
                    <div
                      className={`mt-1.5 flex min-h-[24px] flex-wrap items-center gap-2 overflow-hidden transition-all duration-300 ease-out ${
                        isPriceFading
                          ? 'max-h-0 opacity-0'
                          : 'max-h-20 opacity-100'
                      }`}
                    >
                      <p className="text-xs font-medium text-[#3B6E9C]">{displayNote}</p>
                      {showSavingsBadge && (
                        <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700">
                          {tier.yearlySavingsBadge}
                        </span>
                      )}
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-[#64748B]">
                      {tier.subtitle}
                    </p>

                    <ul className="mt-6 space-y-3 border-t border-[#E2E8F0] pt-5">
                      {tier.bullets.map((bullet) => (
                        <li
                          key={bullet}
                          className="flex items-start gap-2.5 text-sm text-[#1E293B]"
                        >
                          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#F0F9FF] text-[#3B6E9C]">
                            <Check className="h-3 w-3" strokeWidth={2.5} />
                          </span>
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    disabled={isCheckingOut || (isCurrentTier && mappedPlan !== 'starter')}
                    onClick={() => onSelectPlan(tier.id, billingCycle)}
                    className={`mt-8 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition ${
                      isCurrentTier && mappedPlan !== 'starter'
                        ? 'cursor-default border border-emerald-200 bg-emerald-50 text-emerald-700'
                        : isPopular
                          ? 'bg-[#3B6E9C] text-white shadow-sm hover:bg-[#2F5A82] cursor-pointer disabled:opacity-60'
                          : tier.id === 'multi-store'
                            ? 'bg-[#0F172A] text-white shadow-sm hover:bg-[#1E293B] cursor-pointer disabled:opacity-60'
                            : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-[#3B6E9C] hover:bg-[#F0F9FF] hover:text-[#3B6E9C] cursor-pointer disabled:opacity-60'
                    }`}
                  >
                    {isCheckingOut && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>
                      {isCurrentTier
                        ? lang === 'zh'
                          ? '当前方案'
                          : 'Current Plan'
                        : tier.cta}
                    </span>
                  </button>
                </article>
              </div>
            );
          })}
        </div>

        {/* Value Callout & Billing Trust Banner */}
        <div className="mx-auto mt-10 flex max-w-3xl items-start justify-center gap-2.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5 text-left text-xs font-medium text-[#475569] sm:items-center sm:text-center sm:text-sm">
          <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 sm:mt-0" />
          <span>{t.pricing.trustNote}</span>
        </div>

        {/* System Requirements */}
        <div className="mx-auto mt-4 max-w-5xl rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#3B6E9C]">
            {lang === 'zh' ? '系统要求' : 'System Requirements'}
          </p>
          <div className="mt-3 grid gap-4 sm:grid-cols-3">
            <div className="min-w-0 rounded-xl border border-[#E2E8F0] bg-white p-3.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                <Smartphone className="h-3.5 w-3.5 shrink-0 text-[#3B6E9C]" />
                <span>{lang === 'zh' ? 'iOS / iPadOS 应用' : 'iOS / iPadOS App'}</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
                {lang === 'zh'
                  ? '需要 iOS 16.4 或更高版本（支持 iPhone 8、iPhone X、iPhone SE 第 2 代及更新机型；iPad 第 5 代及更新机型）。'
                  : 'Requires iOS 16.4 or later (iPhone 8, iPhone X, iPhone SE 2nd gen and newer; iPad 5th gen and newer).'}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-[#E2E8F0] bg-white p-3.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                <Smartphone className="h-3.5 w-3.5 shrink-0 text-[#3B6E9C]" />
                <span>{lang === 'zh' ? 'Android 应用' : 'Android App'}</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
                {lang === 'zh'
                  ? '需要 Android 7.0（Nougat，API 24）或更高版本。'
                  : 'Requires Android 7.0 (Nougat, API 24) or later.'}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-[#E2E8F0] bg-white p-3.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                <Globe className="h-3.5 w-3.5 shrink-0 text-[#3B6E9C]" />
                <span>{lang === 'zh' ? '网页端门户' : 'Web Portal'}</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
                {lang === 'zh'
                  ? '支持新版 Safari（15+）、Google Chrome、Microsoft Edge 或 Firefox（iPhone 7 / iOS 15.8 等较旧设备仍可通过浏览器访问网页端）。'
                  : 'Modern versions of Safari (15+), Google Chrome, Microsoft Edge, or Firefox (older devices such as iPhone 7 on iOS 15.8 can still use the Web Portal via browser).'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
