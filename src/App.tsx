import { Suspense, lazy, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { Clock3, FileText, Mail, MessageCircle, ShieldCheck, Smartphone, X } from 'lucide-react';
import { auth, db } from './firebase';
import {
  clearStoredStaffSession,
  getStoredStaffSession,
  resetPortalSignOutState,
  signOutAdmin,
  subscribeToActiveStaffCode,
  teardownActiveListeners,
  validateStaffCodeInFirestore,
  type StoredStaffSession,
} from './services/portalService';
import { translations, type Language } from './i18n/translations';
import { Navbar } from './components/Navbar';
import { HeroPreviewCard } from './components/HeroPreviewCard';
import { FeaturesSection } from './components/FeaturesSection';
import { PricingSection } from './components/PricingSection';
import { InvoiceComparisonSlider } from './components/InvoiceComparisonSlider';
import { WorkflowStrip } from './components/WorkflowStrip';
import { SupportFaqSection } from './components/SupportFaqSection';
import type { AuthMode } from './components/EarlyAccessModal';
import { StoreBadges, type StorePlatform } from './components/StoreBadges';
const EarlyAccessModal = lazy(() =>
  import('./components/EarlyAccessModal').then((m) => ({
    default: m.EarlyAccessModal,
  })),
);
const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({
    default: m.AdminDashboard,
  })),
);
const StandaloneImageViewer = lazy(() =>
  import('./components/StandaloneImageViewer').then((m) => ({
    default: m.StandaloneImageViewer,
  })),
);

// Replace '#' with your live App Store & Google Play URLs once approved
const APP_STORE_URL = '#';
const GOOGLE_PLAY_URL = '#';

export function App() {
  const searchParams =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search)
      : null;
  if (searchParams?.get('scanViewer') === '1') {
    const scanSrc = searchParams.get('src') || '';
    const scanTitle = searchParams.get('title') || '';
    const scanLang: Language =
      searchParams.get('lang') === 'zh' ? 'zh' : 'en';
    return (
      <Suspense fallback={null}>
        <StandaloneImageViewer
          src={scanSrc}
          title={scanTitle}
          initialLang={scanLang}
        />
      </Suspense>
    );
  }

  const [lang, setLang] = useState<Language>('en');
  const [isLangFading, setIsLangFading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedPlatform, setSelectedPlatform] = useState<StorePlatform>('ios');
  const [selectedAuthMode, setSelectedAuthMode] = useState<AuthMode>('register');

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [staffSession, setStaffSession] = useState<StoredStaffSession | null>(null);
  const [storeName, setStoreName] = useState('');
  const [showDashboard, setShowDashboard] = useState(false);
  const [activePortalTab, setActivePortalTab] = useState<'ledger' | 'suppliers'>('ledger');
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [legalModalType, setLegalModalType] = useState<'privacy' | 'terms' | null>(null);
  const [mobileBetaPlatform, setMobileBetaPlatform] = useState<StorePlatform | null>(null);
  const [portalRefreshKey, setPortalRefreshKey] = useState(0);
  const [portalRefreshing, setPortalRefreshing] = useState(false);

  const t = translations[lang];

  useEffect(() => {
    let active = true;
    const restoreStaffSession = async () => {
      const stored = getStoredStaffSession();
      if (!stored) return;
      const check = await validateStaffCodeInFirestore(stored.code);
      if (!active) return;
      if (!check.valid) {
        clearStoredStaffSession();
        teardownActiveListeners();
        setStaffSession(null);
        setShowDashboard(false);
        await signOutAdmin().catch(() => { });
        setSelectedAuthMode('signin');
        setModalOpen(true);
        return;
      }
      setStaffSession({
        code: check.code,
        adminUid: check.adminUid,
        label: check.label,
        validatedAt: Date.now(),
      });
    };
    void restoreStaffSession();

    const unsub = onAuthStateChanged(auth, async (u) => {
      setAuthUser(u);
      if (u) {
        resetPortalSignOutState();
        try {
          const snap = await getDoc(doc(db, 'userSettings', u.uid));
          if (snap.exists()) {
            const name = String(snap.data()?.businessName || '');
            if (name) setStoreName(name);
          }
        } catch {
          // Ignore settings preload error
        }
      } else {
        setStoreName('');
        setShowDashboard(false);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!staffSession) return;
    const unsub = subscribeToActiveStaffCode(
      staffSession.adminUid,
      staffSession.code,
      () => {
        clearStoredStaffSession();
        teardownActiveListeners();
        setStaffSession(null);
        setProfileModalOpen(false);
        setShowDashboard(false);
        void signOutAdmin().catch(() => { });
        setSelectedAuthMode('signin');
        setModalOpen(true);
      },
    );
    return () => unsub();
  }, [staffSession]);

  const handleOpenEarlyAccess = (
    platform: StorePlatform = 'ios',
    authMode: AuthMode = 'register',
  ) => {
    setSelectedPlatform(platform);
    setSelectedAuthMode(authMode);
    setModalOpen(true);
  };

  const handleOpenMobileBeta = (platform: StorePlatform) => {
    setMobileBetaPlatform(platform);
  };

  const handleSignOut = async () => {
    setProfileModalOpen(false);
    clearStoredStaffSession();
    setStaffSession(null);
    teardownActiveListeners();
    setShowDashboard(false);
    await signOutAdmin();
  };

  const handleToggleLang = (nextLang: Language) => {
    if (nextLang === lang) return;
    setIsLangFading(true);
    setLang(nextLang);
    setTimeout(() => setIsLangFading(false), 150);
  };

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  }, [lang]);

  return (
    <div className="min-h-screen bg-white text-[#0F172A]">
      <Navbar
        lang={lang}
        onToggleLang={handleToggleLang}
        t={t}
        onOpenAuth={(mode) => handleOpenEarlyAccess('ios', mode)}
        isAuthenticated={Boolean(authUser)}
        storeName={storeName}
        showDashboard={showDashboard}
        onOpenDashboard={() => setShowDashboard(true)}
        onSignOut={handleSignOut}
        activePortalTab={activePortalTab}
        onSelectPortalTab={setActivePortalTab}
        onOpenPortalSupport={() => setSupportModalOpen(true)}
        onOpenLegal={(type) => setLegalModalType(type)}
        onOpenProfileModal={() => setProfileModalOpen(true)}
        onRefreshPortal={() => setPortalRefreshKey((k) => k + 1)}
        isPortalRefreshing={portalRefreshing}
      />

      <main
        className={`overflow-x-clip pt-16 transition-opacity duration-150 motion-reduce:transition-none sm:pt-[68px] ${isLangFading ? 'opacity-40' : 'opacity-100'
          }`}
      >
        {authUser && showDashboard ? (
          <Suspense
            fallback={
              <div className="mx-auto max-w-7xl px-4 py-12 text-center text-xs font-medium text-[#64748B] sm:px-6 lg:px-8">
                {lang === 'zh' ? '正在加载工作台…' : 'Loading portal…'}
              </div>
            }
          >
            <AdminDashboard
              user={authUser}
              lang={lang}
              onToggleLang={handleToggleLang}
              onBackToLanding={() => setShowDashboard(false)}
              onStoreNameLoaded={setStoreName}
              activePortalTab={activePortalTab}
              profileModalOpen={profileModalOpen}
              onCloseProfileModal={() => setProfileModalOpen(false)}
              onSignOut={handleSignOut}
              appStoreUrl={APP_STORE_URL}
              googlePlayUrl={GOOGLE_PLAY_URL}
              onOpenMobileBeta={handleOpenMobileBeta}
              refreshTrigger={portalRefreshKey}
              onLoadingChange={setPortalRefreshing}
            />
            <footer className="border-t border-[#E2E8F0] bg-white py-6">
              <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 text-xs text-[#64748B] sm:px-6 lg:px-8">
                <p>{t.footer.copyright}</p>
                <div className="flex items-center gap-5 font-medium text-[#475569]">
                  <button
                    type="button"
                    onClick={() => setSupportModalOpen(true)}
                    className="transition hover:text-[#3B6E9C] cursor-pointer"
                  >
                    {t.portalTabs.support}
                  </button>
                </div>
              </div>
            </footer>
          </Suspense>
        ) : (
          <>
            {/* Hero Section */}
            <section className="relative overflow-x-clip bg-white bg-grid-slate pb-20 pt-14 sm:pb-28 sm:pt-20">
              {/* Subtle steel-blue ambient glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-0 -z-10 h-[480px] w-[860px] -translate-x-1/2 rounded-full bg-[#3B6E9C]/6 blur-3xl"
              />

              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="grid items-start gap-12 lg:grid-cols-12 lg:gap-8">
                  {/* Left Copy */}
                  <div className="lg:col-span-5">
                    <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-[#0F172A] sm:text-5xl lg:leading-[1.12]">
                      {t.hero.title}
                    </h1>

                    <p className="mt-5 max-w-xl text-base leading-relaxed text-[#475569] sm:text-lg">
                      {t.hero.subtitle}
                    </p>

                    {/* Primary Web Portal CTA + Secondary Coming-Soon Store Badges */}
                    <div className="mt-8 space-y-4">
                      <div>
                        <button
                          type="button"
                          onClick={() => {
                            if (authUser) {
                              setShowDashboard(true);
                            } else {
                              handleOpenEarlyAccess('ios', 'register');
                            }
                          }}
                          className="inline-flex h-[48px] items-center gap-2 rounded-xl bg-[#3B6E9C] px-6 text-sm font-bold text-white shadow-sm transition hover:bg-[#2F5A82] cursor-pointer"
                        >
                          <span>
                            {authUser
                              ? lang === 'zh'
                                ? '打开网页端工作台'
                                : 'Open Web Portal'
                              : lang === 'zh'
                                ? '立即开始'
                                : 'Get Started'}
                          </span>
                          <span aria-hidden="true">→</span>
                        </button>
                      </div>
                      <StoreBadges
                        lang={lang}
                        appStoreUrl={APP_STORE_URL}
                        googlePlayUrl={GOOGLE_PLAY_URL}
                        onFallbackClick={handleOpenMobileBeta}
                      />
                    </div>
                  </div>

                  {/* Right Interactive iPad + iPhone Duo Walkthrough */}
                  <div className="lg:col-span-7">
                    <HeroPreviewCard lang={lang} onToggleLang={handleToggleLang} />
                  </div>
                </div>
              </div>
            </section>

            <InvoiceComparisonSlider lang={lang} />
            <WorkflowStrip lang={lang} />
            <FeaturesSection t={t} lang={lang} />
            <PricingSection t={t} onSelectPlan={() => handleOpenEarlyAccess('ios')} />
            <SupportFaqSection t={t} />
          </>
        )}
      </main>

      {/* Footer (Landing Page only; Portal uses compact footer above) */}
      {!(authUser && showDashboard) && (
        <footer className="border-t border-[#E2E8F0] bg-white py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="min-w-0 max-w-xl">
            <div className="flex items-center">
              <img
                src="/bim-ledger-logo.jpg"
                alt={`${t.meta.brandName} — ${t.meta.brandFull}`}
                className="h-9 w-auto shrink-0 object-contain"
              />
            </div>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-[#64748B]">
              {t.footer.description}
            </p>
            <div className="mt-4">
              <StoreBadges
                lang={lang}
                appStoreUrl={APP_STORE_URL}
                googlePlayUrl={GOOGLE_PLAY_URL}
                onFallbackClick={handleOpenMobileBeta}
              />
            </div>
          </div>

          <div className="mt-10 border-t border-[#E2E8F0] pt-6 text-xs text-[#64748B]">
            <p>{t.footer.copyright}</p>
          </div>
        </div>
      </footer>
      )}

      <Suspense fallback={null}>
        <EarlyAccessModal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          t={t}
          lang={lang}
          defaultPlatform={selectedPlatform}
          defaultAuthMode={selectedAuthMode}
          appStoreUrl={APP_STORE_URL}
          googlePlayUrl={GOOGLE_PLAY_URL}
          onAuthSuccess={() => setShowDashboard(true)}
        />
      </Suspense>

      {supportModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setSupportModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#3B6E9C]">
                  {t.support.eyebrow}
                </p>
                <h3 className="mt-1 text-lg font-bold text-[#0F172A]">
                  {t.support.contactTitle}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                  {t.support.contactDesc}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSupportModalOpen(false)}
                aria-label={t.modal.closeBtn}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-3">
              <a
                href={`mailto:${t.support.emailValue}`}
                className="flex items-start gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 transition hover:border-[#3B6E9C]/40"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#3B6E9C]/10 text-[#3B6E9C]">
                  <Mail className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#64748B]">{t.support.emailLabel}</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F172A]">
                    {t.support.emailValue}
                  </p>
                  <p className="mt-0.5 text-xs text-[#64748B]">{t.support.emailNote}</p>
                </div>
              </a>

              <a
                href="https://wa.me/18763705242"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 transition hover:border-[#3B6E9C]/40"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700">
                  <MessageCircle className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#64748B]">{t.support.whatsappLabel}</p>
                  <p className="mt-0.5 text-sm font-semibold text-[#0F172A]">
                    {t.support.whatsappValue}
                  </p>
                  <p className="mt-0.5 text-xs text-[#64748B]">{t.support.whatsappNote}</p>
                </div>
              </a>

              <div className="flex items-start gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F1F5F9] text-[#475569]">
                  <Clock3 className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-medium text-[#64748B]">{t.support.hoursLabel}</p>
                  <p className="mt-0.5 text-xs font-medium text-[#1E293B]">
                    {t.support.hoursValue}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setSupportModalOpen(false)}
                className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
              >
                {t.modal.closeBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {mobileBetaPlatform && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setMobileBetaPlatform(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0F9FF] text-[#3B6E9C]">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-700">
                    {mobileBetaPlatform === 'ios' ? 'App Store' : 'Google Play'} ·{' '}
                    {lang === 'zh' ? '即将推出' : 'Coming Soon'}
                  </span>
                  <h3 className="mt-1 text-lg font-bold text-[#0F172A]">
                    {lang === 'zh' ? '移动端抢先体验' : 'Mobile App Early Access'}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileBetaPlatform(null)}
                aria-label={t.modal.closeBtn}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-[#475569]">
              {lang === 'zh'
                ? 'BIM iOS 与 Android 应用即将上线。您可以立即使用网页端上传并管理发票，或通过 WhatsApp 联系支持团队加入测试版。'
                : 'Our iOS and Android apps are launching soon. You can start using the live Web Portal right away, or message our WhatsApp support desk to join the mobile beta.'}
            </p>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const platform = mobileBetaPlatform;
                  setMobileBetaPlatform(null);
                  if (authUser) {
                    setShowDashboard(true);
                  } else {
                    handleOpenEarlyAccess(platform, 'register');
                  }
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#3B6E9C] px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#2F5A82] cursor-pointer"
              >
                <span>
                  {authUser
                    ? lang === 'zh'
                      ? '立即打开网页端'
                      : 'Open Web Portal'
                    : lang === 'zh'
                      ? '立即使用网页端'
                      : 'Get Started on Web Portal'}
                </span>
                <span aria-hidden="true">→</span>
              </button>

              <a
                href="https://wa.me/18763705242"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-sm font-semibold text-[#0F172A] transition hover:border-emerald-300 hover:bg-emerald-50/70"
              >
                <MessageCircle className="h-4 w-4 text-emerald-600" />
                <span>
                  {lang === 'zh'
                    ? '通过 WhatsApp 加入测试版 (1-876-370-5242)'
                    : 'Join Beta on WhatsApp (1-876-370-5242)'}
                </span>
              </a>
            </div>
          </div>
        </div>
      )}

      {legalModalType && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setLegalModalType(null)}
        >
          <div
            className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#3B6E9C]/10 text-[#3B6E9C]">
                  {legalModalType === 'privacy' ? (
                    <ShieldCheck className="h-5 w-5" />
                  ) : (
                    <FileText className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#0F172A]">
                    {legalModalType === 'privacy'
                      ? t.legal.privacy.title
                      : t.legal.terms.title}
                  </h3>
                  <p className="text-xs text-[#64748B]">{t.legal.effectiveDate}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLegalModalType(null)}
                aria-label={t.modal.closeBtn}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
              <p className="text-sm leading-relaxed text-[#475569]">
                {legalModalType === 'privacy'
                  ? t.legal.privacy.intro
                  : t.legal.terms.intro}
              </p>
              <div className="space-y-4 border-t border-[#E2E8F0] pt-4">
                {(legalModalType === 'privacy'
                  ? t.legal.privacy.clauses
                  : t.legal.terms.clauses
                ).map((clause) => (
                  <div key={clause.heading}>
                    <h4 className="text-sm font-semibold text-[#0F172A]">
                      {clause.heading}
                    </h4>
                    <p className="mt-1 text-sm leading-relaxed text-[#64748B]">
                      {clause.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end border-t border-[#E2E8F0] bg-[#F8FAFC] px-6 py-3">
              <button
                type="button"
                onClick={() => setLegalModalType(null)}
                className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
              >
                {t.modal.closeBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
