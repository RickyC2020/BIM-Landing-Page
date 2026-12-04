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
                  : 'Refund Policy'}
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
                {isZh ? '1. 记录商户 (Merchant of Record)' : '1. Merchant of Record'}
              </h2>
              <p className="mt-2">
                {isZh ? (
                  <>
                    Business Invoice Manager (BIM) 由 Ricardo Campbell（St. James, Jamaica）运营。我们的订单流程由在线授权经销商 Paddle.com 处理。Paddle.com 是我们所有订单的记录商户（Merchant of Record），负责处理所有客户服务咨询、退换货、本地货币换算以及适用的销售税或增值税（VAT）。所有交易均受{' '}
                    <a
                      href="https://www.paddle.com/legal/buyer-terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#3B6E9C] hover:underline"
                    >
                      Paddle 买家条款
                    </a>
                    约束。
                  </>
                ) : (
                  <>
                    Business Invoice Manager (&quot;BIM&quot;) is operated by Ricardo Campbell (St. James, Jamaica). Our order process is conducted by our online reseller Paddle.com. Paddle.com is the Merchant of Record for all our orders. Paddle provides all customer service inquiries and handles returns, local currency conversion, and applicable sales tax or VAT. All purchases are subject to{' '}
                    <a
                      href="https://www.paddle.com/legal/buyer-terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#3B6E9C] hover:underline"
                    >
                      Paddle’s Buyer Terms
                    </a>
                    .
                  </>
                )}
              </p>
            </section>

            <section>
              <h2 className="text-base font-bold text-[#0F172A]">
                {isZh
                  ? '2. 14 天退款保证（首次订阅）'
                  : '2. 14-Day Money-Back Guarantee (New Subscriptions)'}
              </h2>
              <p className="mt-2">
                {isZh
                  ? '我们为您的首次订阅购买提供 14 天退款窗口。如果您在首次付款后的 14 个自然日内因任何原因对 Business Invoice Manager 不满意，均可申请全额退款。'
                  : 'We offer a 14-day refund window on your initial subscription purchase. If you are not satisfied with Business Invoice Manager for any reason within 14 calendar days of your first payment, you may request a full refund.'}
              </p>
            </section>

            <section>
              <h2 className="text-base font-bold text-[#0F172A]">
                {isZh ? '3. 订阅续费与取消' : '3. Subscription Renewals & Cancellations'}
              </h2>
              <p className="mt-2">
                {isZh
                  ? '付费方案（包括 Shop Pro 与 Wholesale & Multi-Store）将按月度或年度周期自动循环扣费，除非您在续费日期前通过账单门户主动取消。'
                  : 'Paid subscriptions (Shop Pro and Wholesale & Multi-Store) renew automatically on a recurring monthly or yearly cycle until canceled via the billing portal.'}
              </p>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>
                  {isZh
                    ? '您可以随时通过您的账户账单门户取消订阅。'
                    : 'You may cancel your subscription at any time from your account billing portal.'}
                </li>
                <li>
                  {isZh
                    ? '取消后，系统将不再向您扣费，您的付费方案功能与扫描额度将保持有效，直至当前计费周期结束。'
                    : 'When you cancel, you will not be charged again, and your paid tier features and scan limits will remain active until the end of your current billing period.'}
                </li>
                <li>
                  {isZh
                    ? '由于您可随时在续费前取消，已处理的月度自动续费款项通常不予退款；但若适用消费者法律另有要求，或您在扣款后 48 小时内报告误续费，我们将为您处理。'
                    : 'Because you can cancel at any time prior to renewal, recurring monthly renewal payments are generally non-refundable once processed, except where required by applicable consumer law or if an accidental renewal is reported within 48 hours of the charge.'}
                </li>
              </ul>
            </section>

            <section>
              <h2 className="text-base font-bold text-[#0F172A]">
                {isZh ? '4. 如何申请退款' : '4. How to Request a Refund'}
              </h2>
              <p className="mt-2">
                {isZh ? '如需申请符合条件的退款：' : 'To request an eligible refund:'}
              </p>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>
                  {isZh ? (
                    <>
                      使用您 Paddle 邮件收据中的订单管理链接（或访问{' '}
                      <a
                        href="https://paddle.net/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-[#3B6E9C] hover:underline"
                      >
                        paddle.net
                      </a>
                      ）直接向 Paddle 提交退款申请，或
                    </>
                  ) : (
                    <>
                      Use the order management link in your Paddle email receipt (or visit{' '}
                      <a
                        href="https://paddle.net/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-[#3B6E9C] hover:underline"
                      >
                        paddle.net
                      </a>
                      ) to submit a refund request directly with Paddle, or
                    </>
                  )}
                </li>
                <li>
                  {isZh
                    ? '发送邮件至我们的客服团队，并提供您注册 BIM 账号所使用的电子邮箱以及您的 Paddle 订单/交易编号。'
                    : 'Email our support team with the email address registered to your BIM account and your Paddle Order/Transaction ID.'}
                </li>
              </ul>
              <p className="mt-3">
                {isZh
                  ? '经核准的退款将由 Paddle 原路退回至您的原支付方式，具体到账时间视您的银行或发卡机构而定，通常需要 5 至 10 个工作日。'
                  : 'Approved refunds are issued by Paddle back to your original payment method and typically appear on your statement within 5 to 10 business days, depending on your bank or card issuer.'}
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
                  href="https://paddle.net/"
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
