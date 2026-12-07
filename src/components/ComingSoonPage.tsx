import { ScanLine, ShieldCheck, Users } from 'lucide-react';
import type { Language } from '../i18n/translations';

interface ComingSoonPageProps {
  lang: Language;
  onToggleLang: (lang: Language) => void;
  onNavigateLegal: (route: 'privacy' | 'terms') => void;
}

export function ComingSoonPage({
  lang,
  onToggleLang,
  onNavigateLegal,
}: ComingSoonPageProps) {
  const isZh = lang === 'zh';

  const highlights = [
    {
      icon: ScanLine,
      title: isZh ? 'AI 智能发票扫描' : 'AI Invoice Scanning',
      desc: isZh
        ? '拍照即可自动识别供应商、商品明细、税额与应付总额。'
        : 'Snap supplier invoices to extract line items, taxes, and totals in seconds.',
    },
    {
      icon: ShieldCheck,
      title: isZh
        ? '供应商账款与涨价追踪'
        : 'Supplier Balance & Price-Hike Tracking',
      desc: isZh
        ? '实时掌握待付/逾期账单，并自动预警历史进价上涨。'
        : 'Track unpaid or overdue balances and catch unit-cost increases automatically.',
    },
    {
      icon: Users,
      title: isZh
        ? '多员工协同与网页端门户'
        : 'Multi-Staff Access & Web Portal',
      desc: isZh
        ? '为收货员工分配独立访问码，随时在网页端导出 PDF 与 CSV 对账单。'
        : 'Issue staff access codes for receiving teams and export PDF/CSV ledgers anytime.',
    },
  ];

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-clip bg-white bg-grid-slate text-[#0F172A]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-0 -z-0 h-[440px] w-[820px] -translate-x-1/2 rounded-full bg-[#3B6E9C]/6 blur-3xl"
      />

      {/* Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[#E2E8F0]/80 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:h-[68px] sm:px-6">
          <div className="flex items-center gap-3">
            <img
              src="/bim-ledger-logo.jpg"
              alt="BIM — Business Invoice Manager"
              className="h-8 w-auto shrink-0 object-contain sm:h-9"
            />
            <span className="hidden text-xs font-semibold text-[#64748B] sm:inline">
              {isZh ? '商业发票管家' : 'Business Invoice Manager'}
            </span>
          </div>

          <div
            role="group"
            aria-label={isZh ? '语言切换' : 'Language switcher'}
            className="relative inline-grid shrink-0 grid-cols-2 items-center rounded-full border border-slate-200/80 bg-slate-100 p-0.5"
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute bottom-0.5 top-0.5 left-0.5 w-[calc(50%-2px)] rounded-full bg-white shadow-xs transition-transform duration-200 ease-out motion-reduce:transition-none ${
                isZh ? 'translate-x-full' : 'translate-x-0'
              }`}
            />
            <button
              type="button"
              onClick={() => onToggleLang('en')}
              className={`relative z-10 whitespace-nowrap rounded-full px-2.5 py-1 text-center text-xs transition-colors duration-200 cursor-pointer ${
                !isZh
                  ? 'font-semibold text-slate-900'
                  : 'font-medium text-slate-500 hover:text-slate-700'
              }`}
              aria-pressed={!isZh}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => onToggleLang('zh')}
              className={`relative z-10 whitespace-nowrap rounded-full px-2.5 py-1 text-center text-xs transition-colors duration-200 cursor-pointer ${
                isZh
                  ? 'font-semibold text-slate-900'
                  : 'font-medium text-slate-500 hover:text-slate-700'
              }`}
              aria-pressed={isZh}
            >
              中文
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-12 sm:px-6 sm:py-16">
        <div className="mx-auto w-full max-w-4xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#3B6E9C]/25 bg-[#F0F9FF] px-3.5 py-1.5 text-xs font-bold text-[#1C608C]">
            <span className="h-2 w-2 rounded-full bg-[#1C608C]" />
            <span>
              {isZh
                ? '即将在 biminvoice.com 正式上线'
                : 'Coming Soon to biminvoice.com'}
            </span>
          </div>

          <h1 className="mx-auto mt-6 max-w-3xl text-3xl font-extrabold tracking-tight text-[#0F172A] sm:text-5xl sm:leading-[1.12]">
            {isZh
              ? '面向超市与批发商的智能发票与供应商账本管理 —— 即将上线'
              : 'Smart Invoice & Supplier Ledger Management for Supermarkets & Wholesalers — Launching Soon'}
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#475569] sm:text-lg">
            {isZh
              ? '轻松扫描纸质发票、核对供应商对账余额并实时发现涨价异常，支持 iPhone、Android 与网页端同步。'
              : 'Digitize paper invoices, reconcile supplier balances, and catch hidden price hikes across iPhone, Android, and Web.'}
          </p>

          <div className="mt-10 grid gap-4 text-left sm:grid-cols-3">
            {highlights.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs"
                >
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F0F9FF] text-[#1C608C]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h2 className="mt-3.5 text-sm font-bold text-[#0F172A]">
                    {item.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-[#E2E8F0] bg-white py-5">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 text-xs text-[#64748B] sm:px-6">
          <p>
            {isZh
              ? '© 2026 Business Invoice Manager (BIM). 保留所有权利。'
              : '© 2026 Business Invoice Manager (BIM). All rights reserved.'}
          </p>
          <div className="flex flex-wrap items-center gap-5 font-medium text-[#475569]">
            <a
              href="mailto:support@biminvoice.com"
              className="transition hover:text-[#1C608C]"
            >
              support@biminvoice.com
            </a>
            <a
              href="/privacy"
              onClick={(e) => {
                e.preventDefault();
                onNavigateLegal('privacy');
              }}
              className="transition hover:text-[#1C608C]"
            >
              {isZh ? '隐私政策' : 'Privacy Policy'}
            </a>
            <a
              href="/terms"
              onClick={(e) => {
                e.preventDefault();
                onNavigateLegal('terms');
              }}
              className="transition hover:text-[#1C608C]"
            >
              {isZh ? '服务条款' : 'Terms of Service'}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
