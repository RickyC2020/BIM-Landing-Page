import { ArrowLeft, Mail, ShieldCheck } from 'lucide-react';
import type { Language } from '../i18n/translations';

interface RefundPolicyPageProps {
  lang: Language;
  onBackHome: () => void;
}

export function RefundPolicyPage({ lang, onBackHome }: RefundPolicyPageProps) {
  const isZh = lang === 'zh';

  return (
    <section className="min-h-[calc(100dvh-220px)] bg-[#F8FAFC] py-12 sm:py-16">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3B6E9C] transition-colors hover:text-[#2F5A82] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{isZh ? '返回首页' : 'Back to Home'}</span>
        </button>

        <article className="mt-5 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-10">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#3B6E9C]/10 text-[#3B6E9C]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#3B6E9C]">
                {isZh ? '法律与账单政策' : 'Legal & Billing'}
              </p>
              <h1 className="text-xl font-extrabold tracking-tight text-[#0F172A] sm:text-2xl">
                {isZh
                  ? '退款政策 — 商业发票管家 (BIM)'
                  : 'Refund Policy — Business Invoice Manager (BIM)'}
              </h1>
            </div>
          </div>

          <p className="mt-3 text-xs font-medium text-[#64748B]">
            {isZh
              ? '生效日期：2026 年 12 月 3 日'
              : 'Effective Date: December 3, 2026'}
          </p>

          <div className="mt-6 space-y-6 border-t border-[#E2E8F0] pt-6 text-sm leading-relaxed text-[#334155]">
            <section>
              <h2 className="text-base font-bold text-[#0F172A]">
                {isZh ? '1. 付款处理与记录商户 (Merchant of Record)' : '1. Merchant of Record'}
              </h2>
              <p className="mt-2">
                {isZh
                  ? 'Business Invoice Manager (BIM) 的所有网页端订单、发票与订阅扣款均由我们的官方记录商户 Paddle.com 负责处理与结算。'
                  : 'Paddle.com acts as the Merchant of Record for all Business Invoice Manager (BIM) web orders, tax handling, and recurring subscriptions.'}
              </p>
            </section>

            <section>
              <h2 className="text-base font-bold text-[#0F172A]">
                {isZh ? '2. 14 天全额退款保证' : '2. 14-Day Full Refund Window'}
              </h2>
              <p className="mt-2">
                {isZh
                  ? '首次购买任何 BIM 付费订阅方案的客户，在购买后 14 个自然日内可申请全额退款，无需繁琐手续。'
                  : 'Customers receive a 14-day full refund window on initial subscription purchases from the date of the original transaction.'}
              </p>
            </section>

            <section>
              <h2 className="text-base font-bold text-[#0F172A]">
                {isZh ? '3. 自动续费与取消规则' : '3. Automatic Renewals & Cancellations'}
              </h2>
              <p className="mt-2">
                {isZh
                  ? '订阅将按月度（或年度）周期自动续费，直至您通过账单管理门户主动取消。取消后，您的订阅权限将保持有效至当前计费周期结束。续费扣款一旦处理通常不予退款，但若您在意外自动续费后 48 小时内联系我们，或当地法律另有强制规定，我们将为您酌情处理。'
                  : 'Subscriptions renew automatically on a monthly (or yearly) cycle until canceled via the billing portal. When canceled, your plan remains active through the end of the current billing period. Renewal charges are non-refundable once processed unless reported within 48 hours of an accidental renewal or required by applicable law.'}
              </p>
            </section>

            <section>
              <h2 className="text-base font-bold text-[#0F172A]">
                {isZh ? '4. 如何申请退款' : '4. How to Request a Refund'}
              </h2>
              <p className="mt-2">
                {isZh
                  ? '您可以通过 Paddle 订单门户（paddle.net）直接提交退款申请，或发送邮件至 support@biminvoice.com 并附上您的注册邮箱与 Paddle 订单/交易编号。经核准的退款将在 5–10 个工作日内原路退回至您的原支付方式。'
                  : 'You may request a refund directly through Paddle’s order portal (paddle.net) or by emailing BIM support with your registered account email and Paddle Order/Transaction ID. Approved refunds are processed back to your original payment method within 5–10 business days.'}
              </p>
              <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs font-semibold text-[#0F172A]">
                <Mail className="h-4 w-4 text-[#3B6E9C]" />
                <a
                  href="mailto:support@biminvoice.com"
                  className="text-[#3B6E9C] hover:underline"
                >
                  support@biminvoice.com
                </a>
                <span className="text-[#94A3B8]">·</span>
                <a
                  href="https://paddle.net"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#3B6E9C] hover:underline"
                >
                  paddle.net
                </a>
              </div>
            </section>
          </div>
        </article>
      </div>
    </section>
  );
}
