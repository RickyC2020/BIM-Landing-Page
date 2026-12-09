import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, Menu, RefreshCw, User, X } from 'lucide-react';
import type { Language, TranslationContent } from '../i18n/translations';
import type { AuthMode } from './EarlyAccessModal';

interface NavbarProps {
  lang: Language;
  onToggleLang: (lang: Language) => void;
  t: TranslationContent;
  onOpenAuth: (mode: AuthMode) => void;
  isAuthenticated?: boolean;
  storeName?: string;
  profileLoading?: boolean;
  showDashboard?: boolean;
  onOpenDashboard?: () => void;
  onBackToLanding?: () => void;
  onSignOut?: () => void;
  activePortalTab?: 'ledger' | 'suppliers';
  onSelectPortalTab?: (tab: 'ledger' | 'suppliers') => void;
  onOpenPortalSupport?: () => void;
  onOpenProfileModal?: () => void;
  onRefreshPortal?: () => void;
  isPortalRefreshing?: boolean;
}

export function Navbar({
  lang,
  onToggleLang,
  t,
  onOpenAuth,
  isAuthenticated = false,
  storeName = '',
  profileLoading = false,
  showDashboard = false,
  onOpenDashboard,
  onBackToLanding,
  activePortalTab = 'ledger',
  onSelectPortalTab,
  onOpenPortalSupport,
  onOpenProfileModal,
  onRefreshPortal,
  isPortalRefreshing = false,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const isPortalView = Boolean(isAuthenticated && showDashboard);

  const navLinks = [
    { href: '#features', label: t.nav.features },
    { href: '#pricing', label: t.nav.pricing },
    { href: '#support', label: t.nav.support },
  ];

  const headerEl = (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-slate-200 bg-white">
      <div className="mx-auto grid min-h-[64px] max-w-7xl grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-3 py-3 sm:min-h-[68px] sm:gap-4 sm:px-6 lg:px-8">
        {/* Left: Brand anchored left (clickable return to landing in portal view) */}
        {isPortalView && onBackToLanding ? (
          <button
            type="button"
            onClick={onBackToLanding}
            aria-label={lang === 'zh' ? '返回首页' : 'Back to Home'}
            title={lang === 'zh' ? '返回首页' : 'Back to Home'}
            className="group flex shrink-0 items-center justify-self-start focus:outline-none cursor-pointer"
          >
            <img
              src="/bim-ledger-logo.jpg"
              alt={`${t.meta.brandName} — ${t.meta.brandFull}`}
              className="h-9 w-auto shrink-0 object-contain sm:h-10"
            />
          </button>
        ) : (
          <a
            href="#"
            className="group flex shrink-0 items-center justify-self-start focus:outline-none"
          >
            <img
              src="/bim-ledger-logo.jpg"
              alt={`${t.meta.brandName} — ${t.meta.brandFull}`}
              className="h-9 w-auto shrink-0 object-contain sm:h-10"
            />
          </a>
        )}

        {/* Center: Portal Nav (when in portal) or Landing Nav Links */}
        {isPortalView ? (
          <nav
            className="hidden items-center justify-center gap-6 justify-self-center md:flex"
            aria-label="Portal sections"
          >
            <button
              type="button"
              onClick={() => onBackToLanding?.()}
              className="whitespace-nowrap text-sm font-medium text-[#475569] transition-colors duration-200 hover:text-[#3B6E9C] cursor-pointer"
            >
              {lang === 'zh' ? '首页' : 'Home'}
            </button>
            <button
              type="button"
              onClick={() => onSelectPortalTab?.('ledger')}
              className={`whitespace-nowrap text-sm transition-colors duration-200 cursor-pointer ${
                activePortalTab === 'ledger'
                  ? 'font-semibold text-[#3B6E9C]'
                  : 'font-medium text-[#475569] hover:text-[#3B6E9C]'
              }`}
            >
              {t.portalTabs.ledger}
            </button>
            <button
              type="button"
              onClick={() => onSelectPortalTab?.('suppliers')}
              className={`whitespace-nowrap text-sm transition-colors duration-200 cursor-pointer ${
                activePortalTab === 'suppliers'
                  ? 'font-semibold text-[#3B6E9C]'
                  : 'font-medium text-[#475569] hover:text-[#3B6E9C]'
              }`}
            >
              {t.portalTabs.suppliers}
            </button>
            <button
              type="button"
              onClick={() => onOpenPortalSupport?.()}
              className="whitespace-nowrap text-sm font-medium text-[#475569] transition-colors duration-200 hover:text-[#3B6E9C] cursor-pointer"
            >
              {t.portalTabs.support}
            </button>
          </nav>
        ) : (
          <nav
            className="hidden items-center justify-center gap-5 justify-self-center lg:flex xl:gap-7"
            aria-label="Primary"
          >
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="whitespace-nowrap text-sm font-medium text-[#475569] transition-colors duration-200 hover:text-[#3B6E9C]"
              >
                {link.label}
              </a>
            ))}
          </nav>
        )}

        {/* Right Controls: Pinned right */}
        <div className="flex shrink-0 items-center gap-2 justify-self-end sm:gap-3">
          {isPortalView && onRefreshPortal && (
            <button
              type="button"
              onClick={onRefreshPortal}
              disabled={isPortalRefreshing}
              title={lang === 'zh' ? '刷新' : 'Refresh'}
              aria-label={lang === 'zh' ? '刷新' : 'Refresh'}
              className="inline-flex shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 hover:text-[#3B6E9C] cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${isPortalRefreshing ? 'animate-spin text-[#3B6E9C]' : ''}`}
              />
            </button>
          )}
          {/* Bilingual Switcher with Sliding Thumb */}
          <div
            role="group"
            aria-label="Language switcher"
            className="relative inline-grid shrink-0 grid-cols-2 items-center rounded-full border border-slate-200/80 bg-slate-100 p-0.5"
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute bottom-0.5 top-0.5 left-0.5 w-[calc(50%-2px)] rounded-full bg-white shadow-xs transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                lang === 'zh' ? 'translate-x-full' : 'translate-x-0'
              }`}
            />
            <button
              type="button"
              onClick={() => onToggleLang('en')}
              className={`relative z-10 whitespace-nowrap rounded-full px-2.5 py-1 text-center text-xs transition-colors duration-200 cursor-pointer ${
                lang === 'en'
                  ? 'font-semibold text-slate-900'
                  : 'font-medium text-slate-500 hover:text-slate-700'
              }`}
              aria-pressed={lang === 'en'}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => onToggleLang('zh')}
              className={`relative z-10 whitespace-nowrap rounded-full px-2.5 py-1 text-center text-xs transition-colors duration-200 cursor-pointer ${
                lang === 'zh'
                  ? 'font-semibold text-slate-900'
                  : 'font-medium text-slate-500 hover:text-slate-700'
              }`}
              aria-pressed={lang === 'zh'}
            >
              中文
            </button>
          </div>

          {/* Desktop Auth / Portal Controls */}
          <div className="hidden shrink-0 items-center gap-2 sm:flex">
            {isPortalView || isAuthenticated ? (
              !isPortalView && !storeName && profileLoading ? (
                <span
                  aria-label={lang === 'zh' ? '正在加载门店信息' : 'Loading store profile'}
                  className="inline-block h-[39px] min-w-[116px] animate-pulse rounded-full border border-[#BAE6FD]/60 bg-[#E0F2FE]/70"
                />
              ) : (
                <span
                  className={`group relative inline-flex shrink-0 overflow-hidden rounded-full p-[1.5px] shadow-sm transition-[max-width,transform,box-shadow] duration-[350ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-[1px] hover:shadow-md motion-reduce:transform-none motion-reduce:transition-none ${
                    isPortalView ? 'max-w-[40px]' : 'max-w-[224px]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="portal-pill-ring pointer-events-none absolute inset-[-1000%] animate-[spin_4s_linear_infinite] motion-reduce:animate-none"
                  />
                  <button
                    type="button"
                    onClick={isPortalView ? onOpenProfileModal : onOpenDashboard}
                    aria-label={
                      isPortalView
                        ? storeName || (lang === 'zh' ? '门店资料与设置' : 'Store Profile & Settings')
                        : lang === 'zh'
                          ? '打开网页端'
                          : 'Open Web Portal'
                    }
                    title={
                      isPortalView
                        ? storeName || (lang === 'zh' ? '门店资料与设置' : 'Store Profile & Settings')
                        : lang === 'zh'
                          ? '打开网页端'
                          : 'Open Web Portal'
                    }
                    className={`relative z-10 inline-flex h-9 min-w-[36px] items-center justify-center overflow-hidden whitespace-nowrap rounded-full text-xs font-semibold text-[#1E4872] transition-[padding,background-color] duration-[350ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none cursor-pointer ${
                      isPortalView
                        ? 'bg-white px-0 hover:bg-sky-50'
                        : 'bg-sky-50 px-3.5 hover:bg-blue-100/90'
                    }`}
                  >
                    <span
                      aria-hidden={isPortalView}
                      className={`inline-flex items-center overflow-hidden transition-[max-width,opacity,gap] duration-[350ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                        isPortalView
                          ? 'pointer-events-none max-w-0 gap-0 opacity-0'
                          : 'max-w-[190px] gap-2 opacity-100'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 ring-2 ring-emerald-500/25"
                      />
                      <span className="truncate">
                        {storeName || (lang === 'zh' ? '管理后台' : 'Dashboard')}
                      </span>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#1E4872]/80 transition-transform duration-[180ms] ease-out group-hover:translate-x-1 motion-reduce:transform-none motion-reduce:transition-none" />
                    </span>
                    <span
                      aria-hidden={!isPortalView}
                      className={`inline-flex items-center justify-center overflow-hidden transition-[width,opacity,transform] duration-[350ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                        isPortalView
                          ? 'w-9 scale-100 opacity-100'
                          : 'pointer-events-none w-0 scale-75 opacity-0'
                      }`}
                    >
                      <User className="h-4 w-4 shrink-0" />
                    </span>
                  </button>
                </span>
              )
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuth('signin')}
                className="min-w-[80px] whitespace-nowrap rounded-lg bg-[#3B6E9C] px-4 py-2 text-center text-xs font-semibold text-white shadow-sm transition-colors duration-200 hover:bg-[#2F5A82] cursor-pointer"
              >
                {t.nav.login}
              </button>
            )}
          </div>

          {/* Mobile menu button */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white p-2 text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A] lg:hidden cursor-pointer"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="border-t border-[#E2E8F0] bg-white px-4 py-4 lg:hidden">
          <nav className="flex flex-col gap-2">
            {isPortalView ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onBackToLanding?.();
                  }}
                  className="rounded-lg px-3 py-2 text-left text-sm font-semibold text-[#1E293B] hover:bg-[#F8FAFC] hover:text-[#3B6E9C] cursor-pointer"
                >
                  {lang === 'zh' ? '首页' : 'Home'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onSelectPortalTab?.('ledger');
                  }}
                  className={`rounded-lg px-3 py-2 text-left text-sm font-semibold cursor-pointer ${
                    activePortalTab === 'ledger'
                      ? 'text-[#3B6E9C] bg-[#F0F9FF]'
                      : 'text-[#1E293B] hover:bg-[#F8FAFC]'
                  }`}
                >
                  {t.portalTabs.ledger}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onSelectPortalTab?.('suppliers');
                  }}
                  className={`rounded-lg px-3 py-2 text-left text-sm font-semibold cursor-pointer ${
                    activePortalTab === 'suppliers'
                      ? 'text-[#3B6E9C] bg-[#F0F9FF]'
                      : 'text-[#1E293B] hover:bg-[#F8FAFC]'
                  }`}
                >
                  {t.portalTabs.suppliers}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenPortalSupport?.();
                  }}
                  className="rounded-lg px-3 py-2 text-left text-sm font-semibold text-[#1E293B] hover:bg-[#F8FAFC] hover:text-[#3B6E9C] cursor-pointer"
                >
                  {t.portalTabs.support}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenProfileModal?.();
                  }}
                  className="mt-1 flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <User className="h-4 w-4 text-[#3B6E9C]" />
                  <span>{storeName || (lang === 'zh' ? '门店资料与设置' : 'Store Profile & Settings')}</span>
                </button>
              </>
            ) : (
              <>
                {navLinks.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg px-3 py-2 text-sm font-medium text-[#1E293B] hover:bg-[#F8FAFC] hover:text-[#3B6E9C]"
                  >
                    {link.label}
                  </a>
                ))}
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {isAuthenticated ? (
                    <span className="relative col-span-2 inline-flex w-full overflow-hidden rounded-full p-[1.5px] shadow-sm">
                      <span
                        aria-hidden="true"
                        className="portal-pill-ring pointer-events-none absolute inset-[-1000%] animate-[spin_4s_linear_infinite] motion-reduce:animate-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setMobileOpen(false);
                          onOpenDashboard?.();
                        }}
                        className="group relative z-10 inline-flex w-full items-center justify-center gap-2 truncate rounded-full bg-sky-50 px-4 py-2.5 text-sm font-semibold text-[#1E4872] transition-all duration-[180ms] ease-out hover:-translate-y-[1px] hover:bg-blue-100/90 hover:shadow-sm cursor-pointer motion-reduce:transform-none motion-reduce:transition-none"
                      >
                        {!storeName && profileLoading ? (
                          <span className="inline-block h-3.5 w-20 animate-pulse rounded bg-[#1E4872]/20 align-middle" />
                        ) : (
                          <>
                            <span
                              aria-hidden="true"
                              className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 ring-2 ring-emerald-500/25"
                            />
                            <span className="truncate">
                              {storeName || (lang === 'zh' ? '管理后台' : 'Dashboard')}
                            </span>
                            <ArrowUpRight className="h-4 w-4 shrink-0 text-[#1E4872]/80 transition-transform duration-[180ms] ease-out group-hover:translate-x-1 motion-reduce:transform-none motion-reduce:transition-none" />
                          </>
                        )}
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileOpen(false);
                        onOpenAuth('signin');
                      }}
                      className="col-span-2 rounded-lg bg-[#3B6E9C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#2F5A82] cursor-pointer"
                    >
                      {t.nav.login}
                    </button>
                  )}
                </div>
              </>
            )}
          </nav>
        </div>
      )}
    </header>
  );

  if (typeof document === 'undefined') {
    return headerEl;
  }

  return createPortal(headerEl, document.body);
}
