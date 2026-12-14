import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Check,
  CreditCard,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { translations, type Language } from '../i18n/translations';
import { formatFriendlyErrorMessage } from '../utils/friendlyErrors';
import type { PlanTier } from '../services/portalService';
import {
  openPaddleBillingPortal,
  startPaddleCheckout,
} from '../services/paddleService';

interface PriceTiersModalProps {
  open: boolean;
  currentTier: PlanTier;
  hasPaddleCustomer?: boolean;
  userEmail: string;
  lang: Language;
  onClose: () => void;
}

const TIER_ID_TO_PLAN: Record<string, PlanTier> = {
  starter: 'starter',
  'shop-pro': 'pro',
  'multi-store': 'wholesale',
};

const TIER_RANK: Record<PlanTier, number> = {
  starter: 0,
  pro: 1,
  wholesale: 2,
};

export function PriceTiersModal({
  open,
  currentTier,
  hasPaddleCustomer = false,
  lang,
  onClose,
}: PriceTiersModalProps) {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [loadingTier, setLoadingTier] = useState<PlanTier | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);

  const t = translations[lang];
  const m = t.pricingModal;
  const isYearly = billingCycle === 'yearly';

  useEffect(() => {
    if (!open) return;
    setBillingError(null);
    setLoadingTier(null);
    setPortalLoading(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    const onOnline = () => setBillingError(null);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('online', onOnline);
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleSelectTier = async (mappedPlan: PlanTier) => {
    setBillingError(null);
    if (mappedPlan === 'starter' && hasPaddleCustomer) {
      setPortalLoading(true);
      try {
        await openPaddleBillingPortal();
      } catch (err) {
        setBillingError(
          formatFriendlyErrorMessage(err, 'Unable to open billing portal.', lang),
        );
      } finally {
        setPortalLoading(false);
      }
      return;
    }
    setLoadingTier(mappedPlan);
    try {
      await startPaddleCheckout(mappedPlan, billingCycle, () => {
        onClose();
      });
    } catch (err) {
      setBillingError(
        formatFriendlyErrorMessage(err, 'Unable to start checkout.', lang),
      );
    } finally {
      setLoadingTier(null);
    }
  };

  const handleOpenPortal = async () => {
    setBillingError(null);
    setPortalLoading(true);
    try {
      await openPaddleBillingPortal();
    } catch (err) {
      setBillingError(
        formatFriendlyErrorMessage(err, 'Unable to open billing portal.', lang),
      );
    } finally {
      setPortalLoading(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex h-[100lvh] min-h-screen w-screen items-stretch justify-center bg-white p-0 sm:h-auto sm:min-h-0 sm:w-auto sm:items-center sm:bg-slate-900/65 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="price-tiers-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="relative flex h-[100dvh] max-h-[100dvh] w-full flex-col overflow-hidden bg-[#F8FAFC] sm:h-auto sm:max-h-[90dvh] sm:max-w-5xl sm:rounded-2xl sm:border sm:border-[#E2E8F0] sm:shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 border-b border-[#E2E8F0] bg-white px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h3
                id="price-tiers-modal-title"
                className="text-base font-bold text-[#0F172A] sm:text-lg"
              >
                {m.title}
              </h3>
              <p className="mt-0.5 text-xs text-[#64748B]">{m.subtitle}</p>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              {/* Billing Cycle Toggle (Desktop) */}
              <div className="hidden sm:inline-flex items-center rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] p-1">
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    !isYearly
                      ? 'bg-[#3B6E9C] text-white shadow-2xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {t.pricing.billingMonthly}
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('yearly')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    isYearly
                      ? 'bg-[#3B6E9C] text-white shadow-2xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {t.pricing.billingYearly}
                </button>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label={m.closeBtn}
                className="shrink-0 rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Billing Cycle Toggle (Mobile) */}
          <div className="mt-3 flex sm:hidden">
            <div className="inline-flex items-center rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] p-1">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  !isYearly
                    ? 'bg-[#3B6E9C] text-white shadow-2xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {t.pricing.billingMonthly}
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('yearly')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  isYearly
                    ? 'bg-[#3B6E9C] text-white shadow-2xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {t.pricing.billingYearly}
              </button>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6">
          {billingError && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
              {billingError}
            </div>
          )}

          <div className="grid gap-5 lg:grid-cols-3 lg:items-stretch">
            {t.pricing.tiers.map((tier) => {
              const mappedPlan = TIER_ID_TO_PLAN[tier.id] || 'starter';
              const isCurrent = mappedPlan === currentTier;
              const isPopular = Boolean(tier.popular);
              const displayPrice =
                isYearly && tier.yearlyPrice ? tier.yearlyPrice : tier.price;
              const displayPeriod =
                isYearly && tier.yearlyPeriod ? tier.yearlyPeriod : tier.period;
              const displayNote =
                isYearly && tier.yearlyPriceNote
                  ? tier.yearlyPriceNote
                  : tier.priceNote;
              const showSavingsBadge =
                isYearly && Boolean(tier.yearlySavingsBadge);

              return (
                <div
                  key={tier.id}
                  className={`relative flex flex-col rounded-2xl border p-6 transition ${
                    isCurrent
                      ? 'border-[#3B6E9C] bg-white ring-2 ring-[#3B6E9C]/20 shadow-sm'
                      : isPopular
                        ? 'border-[#C88A2B]/60 bg-white shadow-sm'
                        : 'border-[#E2E8F0] bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-base font-bold text-[#0F172A]">
                        {tier.name}
                      </h4>
                      <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                        {tier.subtitle}
                      </p>
                    </div>
                    {isCurrent ? (
                      <span className="shrink-0 rounded-full bg-[#3B6E9C] px-2.5 py-0.5 text-[10.5px] font-bold text-white">
                        {m.currentPlanBadge}
                      </span>
                    ) : (
                      isPopular && (
                        <span className="inline-flex shrink-0 items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-800">
                          {tier.badge || m.recommendedBadge}
                        </span>
                      )
                    )}
                  </div>

                  <div className="mt-5 border-b border-[#F1F5F9] pb-4">
                    <div className="flex items-baseline gap-1">
                      <span className="font-mono text-3xl font-extrabold tracking-tight text-[#0F172A] tabular-nums">
                        {displayPrice}
                      </span>
                      <span className="text-xs font-medium text-[#64748B]">
                        {displayPeriod}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-medium text-[#64748B]">
                        {displayNote}
                      </span>
                      {showSavingsBadge && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          {tier.yearlySavingsBadge}
                        </span>
                      )}
                    </div>
                  </div>

                  <ul className="mt-4 flex-1 space-y-2.5 text-xs text-[#334155]">
                    {tier.bullets.map((bullet) => (
                      <li key={bullet} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span className="leading-relaxed">{bullet}</span>
                      </li>
                    ))}
                  </ul>

                  <button
                    type="button"
                    disabled={isCurrent || loadingTier !== null || portalLoading}
                    onClick={() => void handleSelectTier(mappedPlan)}
                    className={`mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                      isCurrent
                        ? 'cursor-default border border-[#E2E8F0] bg-[#F1F5F9] text-[#64748B]'
                        : isPopular
                          ? 'bg-[#C88A2B] text-white shadow-xs hover:bg-[#B4771E] cursor-pointer disabled:opacity-60'
                          : 'bg-[#0F172A] text-white shadow-xs hover:bg-[#1E293B] cursor-pointer disabled:opacity-60'
                    }`}
                  >
                    {loadingTier === mappedPlan && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    <span>
                      {isCurrent
                        ? m.currentPlanBadge
                        : (TIER_RANK[mappedPlan] < TIER_RANK[currentTier]
                            ? m.downgradePlanBtn
                            : m.upgradePlanBtn
                          ).replace('{plan}', tier.name)}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>

          <div className="mt-5 flex items-center justify-center gap-2 text-center text-[11px] text-[#64748B]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#3B6E9C]" />
            <span>{t.pricing.trustNote}</span>
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] bg-white px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-bold text-[#475569] transition hover:bg-[#F1F5F9] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{m.backToProfileBtn}</span>
          </button>
          <div className="flex items-center gap-2">
            {hasPaddleCustomer && (
              <button
                type="button"
                disabled={portalLoading}
                onClick={() => void handleOpenPortal()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#3B6E9C]/40 bg-[#F0F9FF] px-3.5 py-2 text-xs font-bold text-[#3B6E9C] transition hover:bg-[#3B6E9C] hover:text-white disabled:opacity-60 cursor-pointer"
              >
                {portalLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CreditCard className="h-3.5 w-3.5" />
                )}
                <span>{lang === 'zh' ? '管理账单' : 'Manage Billing'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1E293B] cursor-pointer"
            >
              {m.closeBtn}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
