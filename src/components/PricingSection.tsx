import { useLayoutEffect, useRef, useState } from 'react';
import { Check, ShieldCheck, Zap } from 'lucide-react';
import type { TranslationContent } from '../i18n/translations';
import { useScrollReveal } from '../hooks/useScrollReveal';

interface PricingSectionProps {
  t: TranslationContent;
  onSelectPlan: () => void;
}

type BillingCycle = 'monthly' | 'yearly';

export function PricingSection({ t, onSelectPlan }: PricingSectionProps) {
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
        </div>

        {/* 3-Tier Pricing Grid */}
        <div ref={ref} className="mt-10 grid gap-6 lg:grid-cols-3 lg:items-stretch">
          {t.pricing.tiers.map((tier, index) => {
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
                  className={`relative flex w-full min-w-0 flex-col justify-between rounded-2xl border bg-white p-6 transition-all duration-200 ease-out delay-0 hover:-translate-y-0.5 sm:p-7 ${
                    isPopular
                      ? 'border-[#3B6E9C] shadow-lg shadow-[#3B6E9C]/10 ring-2 ring-[#3B6E9C]/20 hover:shadow-xl'
                      : 'border-[#E2E8F0] shadow-xs hover:border-[#3B6E9C]/40 hover:shadow-md'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-bold text-[#0F172A]">{tier.name}</h3>
                      {tier.badge && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#3B6E9C] px-2.5 py-1 text-[11px] font-bold text-white">
                          <Zap className="h-3 w-3" />
                          {tier.badge}
                        </span>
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
                    onClick={onSelectPlan}
                    className={`mt-8 w-full rounded-xl px-4 py-3 text-sm font-bold transition cursor-pointer ${
                      isPopular
                        ? 'bg-[#3B6E9C] text-white shadow-sm hover:bg-[#2F5A82]'
                        : tier.id === 'multi-store'
                          ? 'bg-[#0F172A] text-white shadow-sm hover:bg-[#1E293B]'
                          : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-[#3B6E9C] hover:bg-[#F0F9FF] hover:text-[#3B6E9C]'
                    }`}
                  >
                    {tier.cta}
                  </button>
                </article>
              </div>
            );
          })}
        </div>

        {/* Value Callout & Billing Trust Banner */}
        <div className="mx-auto mt-10 flex max-w-3xl items-center justify-center gap-2.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5 text-center text-xs font-medium text-[#475569] sm:text-sm">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#3B6E9C]" />
          <span>{t.pricing.trustNote}</span>
        </div>
      </div>
    </section>
  );
}
