import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { ArrowRight, Clock3, FileText, Globe, LayoutDashboard, Mail, ShieldCheck, Smartphone, X } from 'lucide-react';
import { auth, db } from './firebase';
import {
  clearStoredStaffSession,
  getStoredStaffSession,
  resetPortalSignOutState,
  signOutAdmin,
  subscribeToActiveStaffCode,
  subscribeToUserBillingProfile,
  teardownActiveListeners,
  validateStaffCodeInFirestore,
  type PlanTier,
  type StoredStaffSession,
  type UserBillingProfile,
} from './services/portalService';
import {
  openPaddleBillingPortal,
  startPaddleCheckout,
  subscribeToPaddleCheckoutCompleted,
} from './services/paddleService';
import { translations, type Language } from './i18n/translations';
import { Navbar } from './components/Navbar';
import { HeroPreviewCard } from './components/HeroPreviewCard';
import type { BillingCycle } from './components/PricingSection';
import type { AuthMode } from './components/EarlyAccessModal';
const FeaturesSection = lazy(() =>
  import('./components/FeaturesSection').then((m) => ({
    default: m.FeaturesSection,
  })),
);
const PricingSection = lazy(() =>
  import('./components/PricingSection').then((m) => ({
    default: m.PricingSection,
  })),
);
const LegalDocumentPage = lazy(() =>
  import('./components/LegalDocumentPage').then((m) => ({
    default: m.LegalDocumentPage,
  })),
);
const RefundPolicyPage = lazy(() =>
  import('./components/RefundPolicyPage').then((m) => ({
    default: m.RefundPolicyPage,
  })),
);
const ComingSoonPage = lazy(() =>
  import('./components/ComingSoonPage').then((m) => ({
    default: m.ComingSoonPage,
  })),
);
const ReceiptToLedgerSvgSection = lazy(() =>
  import('./components/ReceiptToLedgerSvgSection').then((m) => ({
    default: m.ReceiptToLedgerSvgSection,
  })),
);
const SupportFaqSection = lazy(() =>
  import('./components/SupportFaqSection').then((m) => ({
    default: m.SupportFaqSection,
  })),
);
const ScrollToTopButton = lazy(() =>
  import('./components/ScrollToTopButton').then((m) => ({
    default: m.ScrollToTopButton,
  })),
);
const SupportContactForm = lazy(() =>
  import('./components/SupportContactForm').then((m) => ({
    default: m.SupportContactForm,
  })),
);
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

interface HeroPhraseConfig {
  prefix: string;
  highlight: string;
  suffix: string;
  colorClass: string;
  markerColor: string;
}

const HERO_PHRASES_EN: readonly HeroPhraseConfig[] = [
  {
    prefix: 'Stay on Top of ',
    highlight: 'Due Dates & Restocks',
    suffix: '.',
    colorClass: 'text-[#2B6CB0]',
    markerColor: '#DBEAFE',
  },
  {
    prefix: 'Catch Hidden ',
    highlight: 'Supplier Price Hikes',
    suffix: '.',
    colorClass: 'text-[#C2410C]',
    markerColor: '#FEF3C7',
  },
  {
    prefix: 'Sync Every Item Across ',
    highlight: 'iPhone & Web',
    suffix: '.',
    colorClass: 'text-[#15803D]',
    markerColor: '#DCFCE7',
  },
  {
    prefix: 'Reorder Stock in One Tap on ',
    highlight: 'WhatsApp',
    suffix: '.',
    colorClass: 'text-[#0F766E]',
    markerColor: '#CCFBF1',
  },
];

const HERO_PHRASES_ZH: readonly HeroPhraseConfig[] = [
  {
    prefix: '随时掌握',
    highlight: '付款到期日与补货时机',
    suffix: '。',
    colorClass: 'text-[#2B6CB0]',
    markerColor: '#DBEAFE',
  },
  {
    prefix: '即时发现隐蔽的',
    highlight: '供应商涨价',
    suffix: '。',
    colorClass: 'text-[#C2410C]',
    markerColor: '#FEF3C7',
  },
  {
    prefix: '',
    highlight: 'iPhone 与网页端',
    suffix: '实时同步每项明细。',
    colorClass: 'text-[#15803D]',
    markerColor: '#DCFCE7',
  },
  {
    prefix: '通过 ',
    highlight: 'WhatsApp',
    suffix: ' 一键向供应商补货。',
    colorClass: 'text-[#0F766E]',
    markerColor: '#CCFBF1',
  },
];

function renderChoreographedPhrase(
  phrase: HeroPhraseConfig,
  options: { animateFlap: boolean; showMarker: boolean },
) {
  const fullText = `${phrase.prefix}${phrase.highlight}${phrase.suffix}`;
  const totalChars = Math.max(1, Array.from(fullText).length - 1);
  const hlStart = Array.from(phrase.prefix).length;
  const hlEnd = hlStart + Array.from(phrase.highlight).length;

  const segments: Array<{ text: string; isHighlight: boolean }> = [];
  if (phrase.prefix) segments.push({ text: phrase.prefix, isHighlight: false });
  if (phrase.highlight) segments.push({ text: phrase.highlight, isHighlight: true });
  if (phrase.suffix) segments.push({ text: phrase.suffix, isHighlight: false });

  let charOffset = 0;

  const renderCharSlot = (char: string, key: string | number, charIdx: number) => {
    // Sync split-flap timing with the 650ms optical scanner beam sweep
    const delayMs = Math.round((charIdx / totalChars) * 520);
    return (
      <span key={key} aria-hidden="true" className="split-flap-slot">
        <span
          className={options.animateFlap ? 'animate-split-flap-in' : undefined}
          style={options.animateFlap ? { animationDelay: `${delayMs}ms` } : undefined}
        >
          {char}
        </span>
      </span>
    );
  };

  return segments.map((seg, segIdx) => {
    const tokens = seg.text.split(/(\s+)/);
    return tokens.map((token, tokenIdx) => {
      if (!token) return null;
      if (/^\s+$/.test(token)) {
        charOffset += 1;
        return ' ';
      }

      const isAsciiWord = /^[\x00-\x7F]+$/.test(token);
      const chars = Array.from(token);
      const startOffset = charOffset;
      charOffset += chars.length;

      const markerProgress =
        seg.isHighlight && hlEnd > hlStart
          ? Math.max(0, (startOffset - hlStart) / (hlEnd - hlStart))
          : 0;
      const markerDelayMs = Math.round(650 + markerProgress * 140);

      if (!isAsciiWord) {
        if (seg.isHighlight) {
          return (
            <span
              key={`zh-hl-${segIdx}-${tokenIdx}`}
              className="relative z-10 inline-block"
            >
              {options.showMarker && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-[0.08em] -z-10 h-[0.34em] origin-left rounded-[4px] animate-marker-draw"
                  style={{
                    backgroundColor: phrase.markerColor,
                    animationDelay: `${markerDelayMs}ms`,
                  }}
                />
              )}
              {chars.map((char, cIdx) =>
                renderCharSlot(
                  char,
                  `${segIdx}-${tokenIdx}-${cIdx}`,
                  startOffset + cIdx,
                ),
              )}
            </span>
          );
        }

        return chars.map((char, cIdx) =>
          renderCharSlot(
            char,
            `${segIdx}-${tokenIdx}-${cIdx}`,
            startOffset + cIdx,
          ),
        );
      }

      return (
        <span
          key={`w-${segIdx}-${tokenIdx}`}
          className={`relative inline-block whitespace-nowrap ${
            seg.isHighlight ? 'z-10' : ''
          }`}
        >
          {seg.isHighlight && options.showMarker && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-[-2px] bottom-[0.08em] -z-10 h-[0.34em] origin-left rounded-[4px] animate-marker-draw"
              style={{
                backgroundColor: phrase.markerColor,
                animationDelay: `${markerDelayMs}ms`,
              }}
            />
          )}
          {chars.map((char, cIdx) =>
            renderCharSlot(char, cIdx, startOffset + cIdx),
          )}
        </span>
      );
    });
  });
}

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
  const [selectedAuthMode, setSelectedAuthMode] = useState<AuthMode>('register');

  const CACHED_STORE_PROFILE_KEY = 'bim_cached_store_profile';

  const readCachedStoreProfile = (): { uid: string; storeName: string } | null => {
    try {
      const raw = window.localStorage.getItem(CACHED_STORE_PROFILE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { uid?: unknown; storeName?: unknown };
      const uid = typeof parsed?.uid === 'string' ? parsed.uid.trim() : '';
      const cachedName =
        typeof parsed?.storeName === 'string' ? parsed.storeName.trim() : '';
      if (!uid && !cachedName) return null;
      return { uid, storeName: cachedName };
    } catch {
      return null;
    }
  };

  const writeCachedStoreProfile = (uid: string, name: string): void => {
    try {
      const cleanUid = uid.trim();
      const cleanName = name.trim();
      if (!cleanUid || !cleanName) return;
      window.localStorage.setItem(
        CACHED_STORE_PROFILE_KEY,
        JSON.stringify({ uid: cleanUid, storeName: cleanName }),
      );
    } catch {
      // Ignore storage errors
    }
  };

  const clearCachedStoreProfile = (): void => {
    try {
      window.localStorage.removeItem(CACHED_STORE_PROFILE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [staffSession, setStaffSession] = useState<StoredStaffSession | null>(null);
  const [storeName, setStoreName] = useState(
    () => readCachedStoreProfile()?.storeName || '',
  );
  const [profileLoading, setProfileLoading] = useState(
    () => !readCachedStoreProfile()?.storeName,
  );
  const [showDashboard, setShowDashboard] = useState(false);
  const [phraseState, setPhraseState] = useState<{
    current: number;
    prev: number | null;
  }>({ current: 0, prev: null });
  const pendingPortalVisibilityCleanupRef = useRef<(() => void) | null>(null);

  const openPortalSafely = useCallback(() => {
    if (pendingPortalVisibilityCleanupRef.current) {
      pendingPortalVisibilityCleanupRef.current();
      pendingPortalVisibilityCleanupRef.current = null;
    }
    const mountOnNextFrame = () => {
      const rafId = window.requestAnimationFrame(() => {
        setShowDashboard(true);
      });
      pendingPortalVisibilityCleanupRef.current = () => {
        window.cancelAnimationFrame(rafId);
      };
    };
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
      const onVisible = () => {
        if (document.visibilityState === 'visible') {
          document.removeEventListener('visibilitychange', onVisible);
          pendingPortalVisibilityCleanupRef.current = null;
          mountOnNextFrame();
        }
      };
      document.addEventListener('visibilitychange', onVisible);
      pendingPortalVisibilityCleanupRef.current = () => {
        document.removeEventListener('visibilitychange', onVisible);
      };
      return;
    }
    mountOnNextFrame();
  }, []);

  useEffect(() => {
    return () => {
      if (pendingPortalVisibilityCleanupRef.current) {
        pendingPortalVisibilityCleanupRef.current();
        pendingPortalVisibilityCleanupRef.current = null;
      }
    };
  }, []);
  const [activePortalTab, setActivePortalTab] = useState<'ledger' | 'suppliers'>('ledger');
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [legalModalType, setLegalModalType] = useState<'privacy' | 'terms' | null>(null);
  const [portalRefreshKey, setPortalRefreshKey] = useState(0);
  const [portalRefreshing, setPortalRefreshing] = useState(false);
  const [billingProfile, setBillingProfile] = useState<UserBillingProfile | null>(null);
  const [monthlyScansUsed, setMonthlyScansUsed] = useState<number | null>(null);
  const [pendingCheckout, setPendingCheckout] = useState<{
    tier: PlanTier;
    billingCycle: BillingCycle;
    label: string;
  } | null>(null);
  const [pendingBillingPortal, setPendingBillingPortal] = useState(false);
  const [checkoutLoadingTier, setCheckoutLoadingTier] = useState<PlanTier | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [isComingSoonActive] = useState<boolean>(() => {
    try {
      const host = window.location.hostname.toLowerCase();
      const isBimDomain =
        host === 'biminvoice.com' || host === 'www.biminvoice.com';
      if (!isBimDomain) {
        return false;
      }
      const url = new URL(window.location.href);
      const previewParam = url.searchParams.get('preview');
      if (previewParam === '1' || previewParam === 'true') {
        sessionStorage.setItem('bim_preview', 'true');
        url.searchParams.delete('preview');
        const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
        window.history.replaceState({}, '', cleanUrl || '/');
        return false;
      }
      if (previewParam === '0' || previewParam === 'false') {
        sessionStorage.removeItem('bim_preview');
        url.searchParams.delete('preview');
        const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
        window.history.replaceState({}, '', cleanUrl || '/');
        return true;
      }
      return sessionStorage.getItem('bim_preview') !== 'true';
    } catch {
      return false;
    }
  });

  const [checkoutBanner, setCheckoutBanner] = useState<'success' | 'cancelled' | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const val = params.get('checkout');
      return val === 'success' || val === 'cancelled' ? val : null;
    } catch {
      return null;
    }
  });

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
        clearCachedStoreProfile();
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
      setAuthLoading(false);
      if (u) {
        resetPortalSignOutState();
        const cached = readCachedStoreProfile();
        if (cached && cached.uid === u.uid && cached.storeName) {
          setStoreName(cached.storeName);
          setProfileLoading(false);
        } else {
          if (cached && cached.uid && cached.uid !== u.uid) {
            setStoreName('');
          }
          setProfileLoading(true);
        }
        try {
          const snap = await getDoc(doc(db, 'userSettings', u.uid));
          if (snap.exists()) {
            const name = String(snap.data()?.businessName || '').trim();
            if (name) {
              setStoreName(name);
              writeCachedStoreProfile(u.uid, name);
            } else {
              setStoreName('');
            }
          }
        } catch {
          // Ignore settings preload error
        } finally {
          setProfileLoading(false);
        }
      } else {
        setStoreName('');
        setProfileLoading(false);
        clearCachedStoreProfile();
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
    authMode: AuthMode = 'register',
  ) => {
    setSelectedAuthMode(authMode);
    setModalOpen(true);
  };

  const handleSignOut = async () => {
    setProfileModalOpen(false);
    clearStoredStaffSession();
    clearCachedStoreProfile();
    setStaffSession(null);
    setStoreName('');
    setProfileLoading(false);
    teardownActiveListeners();
    setShowDashboard(false);
    await signOutAdmin();
  };

  const handleStoreNameLoaded = useCallback(
    (name: string) => {
      const clean = String(name || '').trim();
      setStoreName(clean);
      setProfileLoading(false);
      if (authUser?.uid && clean) {
        writeCachedStoreProfile(authUser.uid, clean);
      }
    },
    [authUser?.uid],
  );

  const handleToggleLang = (nextLang: Language) => {
    if (nextLang === lang) return;
    setIsLangFading(true);
    setLang(nextLang);
    setTimeout(() => setIsLangFading(false), 150);
  };

  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const hasCheckoutParam =
        url.searchParams.has('checkout') ||
        url.searchParams.has('session_id') ||
        url.searchParams.has('transaction_id') ||
        url.searchParams.has('_ptxn');
      if (!hasCheckoutParam) return;
      url.searchParams.delete('checkout');
      url.searchParams.delete('session_id');
      url.searchParams.delete('transaction_id');
      url.searchParams.delete('_ptxn');
      const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState({}, '', cleanUrl || '/');
    } catch {
      // Ignore URL/history errors
    }
  }, []);

  useEffect(() => {
    if (!checkoutBanner) return;
    const timer = window.setTimeout(() => {
      setCheckoutBanner(null);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [checkoutBanner]);

  useEffect(() => {
    return subscribeToPaddleCheckoutCompleted(() => {
      setCheckoutBanner('success');
    });
  }, []);

  useEffect(() => {
    if (!authUser) {
      setBillingProfile(null);
      setMonthlyScansUsed(null);
      return;
    }
    const unsubBilling = subscribeToUserBillingProfile(authUser.uid, (profile) => {
      setBillingProfile(profile);
    });
    const now = new Date();
    const periodKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const unsubUsage = onSnapshot(
      doc(db, 'users', authUser.uid, 'usage', periodKey),
      (snap) => {
        const count = snap.exists() ? Number(snap.data()?.scanCount || 0) : 0;
        setMonthlyScansUsed(Number.isFinite(count) ? Math.max(0, count) : 0);
      },
      () => {},
    );
    return () => {
      unsubBilling();
      unsubUsage();
    };
  }, [authUser]);

  useEffect(() => {
    if (!supportModalOpen && !legalModalType) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (legalModalType) setLegalModalType(null);
      else if (supportModalOpen) setSupportModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
  }, [supportModalOpen, legalModalType]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motionQuery.matches) return;

    let timerId: number | null = null;
    const startTimer = () => {
      if (timerId !== null || document.visibilityState !== 'visible') return;
      timerId = window.setInterval(() => {
        setPhraseState((s) => ({
          current: (s.current + 1) % HERO_PHRASES_EN.length,
          prev: s.current,
        }));
      }, 3600);
    };
    const stopTimer = () => {
      if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') startTimer();
      else stopTimer();
    };

    startTimer();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      stopTimer();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  }, [lang]);

  type LegalRoute = 'refund-policy' | 'privacy' | 'terms' | null;

  const parseLegalRoute = (pathname: string): LegalRoute => {
    const clean = pathname.replace(/\/+$/, '');
    if (clean === '/refund-policy') return 'refund-policy';
    if (clean === '/privacy') return 'privacy';
    if (clean === '/terms') return 'terms';
    return null;
  };

  const [activeLegalRoute, setActiveLegalRoute] = useState<LegalRoute>(() => {
    try {
      return parseLegalRoute(window.location.pathname);
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const onPopState = () => {
      try {
        setActiveLegalRoute(parseLegalRoute(window.location.pathname));
      } catch {
        setActiveLegalRoute(null);
      }
    };
    const onHashChange = () => {
      if (parseLegalRoute(window.location.pathname) && window.location.hash) {
        setActiveLegalRoute(null);
        try {
          window.history.replaceState({}, '', `/${window.location.hash}`);
        } catch {
          // Ignore history error
        }
      }
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  const navigateToLegalRoute = (route: Exclude<LegalRoute, null>) => {
    setShowDashboard(false);
    setActiveLegalRoute(route);
    try {
      const targetPath = `/${route}`;
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      // Ignore history error
    }
  };

  const navigateHome = () => {
    setActiveLegalRoute(null);
    try {
      if (window.location.pathname !== '/') {
        window.history.pushState({}, '', '/');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      // Ignore history error
    }
  };

  const PRICING_TIER_MAP: Record<string, PlanTier> = {
    starter: 'starter',
    'shop-pro': 'pro',
    'multi-store': 'wholesale',
  };

  const runCheckout = async (tier: PlanTier, billingCycle: BillingCycle) => {
    setBillingError(null);
    setCheckoutLoadingTier(tier);
    try {
      await startPaddleCheckout(tier, billingCycle, () => {
        setCheckoutBanner('success');
      });
    } catch (err) {
      setBillingError(
        err instanceof Error ? err.message : 'Unable to start Paddle Checkout.',
      );
    } finally {
      setCheckoutLoadingTier(null);
    }
  };

  const handleSelectPricingPlan = async (
    tierId: string,
    billingCycle: BillingCycle,
  ) => {
    setBillingError(null);
    const mappedTier = PRICING_TIER_MAP[tierId] || 'starter';
    const tierObj = t.pricing.tiers.find((item) => item.id === tierId);
    const tierLabel = tierObj?.name || mappedTier;

    if (!authUser) {
      if (mappedTier === 'starter') {
        setPendingCheckout(null);
        handleOpenEarlyAccess('register');
        return;
      }
      setPendingCheckout({ tier: mappedTier, billingCycle, label: tierLabel });
      handleOpenEarlyAccess('signin');
      return;
    }

    if (mappedTier === 'starter') {
      if (billingProfile?.hasPaddleCustomer) {
        await handleManageBilling();
      } else {
        openPortalSafely();
      }
      return;
    }

    await runCheckout(mappedTier, billingCycle);
  };

  const handleManageBilling = useCallback(async () => {
    setBillingError(null);
    if (!auth.currentUser) {
      setPendingCheckout(null);
      setPendingBillingPortal(true);
      handleOpenEarlyAccess('signin');
      return;
    }
    setPortalLoading(true);
    try {
      await openPaddleBillingPortal();
    } catch (err) {
      setBillingError(
        err instanceof Error ? err.message : 'Unable to open Paddle Billing Portal.',
      );
      document.getElementById('pricing')?.scrollIntoView({ behavior: 'smooth' });
    } finally {
      setPortalLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;

    const triggerBillingIfHashed = () => {
      try {
        if (window.location.hash.toLowerCase() !== '#billing') return;
        if (!authUser) {
          setPendingCheckout(null);
          setPendingBillingPortal(true);
          handleOpenEarlyAccess('signin');
          return;
        }
        window.history.replaceState({}, '', window.location.pathname || '/');
        setPendingBillingPortal(false);
        void handleManageBilling();
      } catch {
        // Ignore hash/history errors
      }
    };

    triggerBillingIfHashed();
    window.addEventListener('hashchange', triggerBillingIfHashed);
    return () => window.removeEventListener('hashchange', triggerBillingIfHashed);
  }, [authLoading, authUser, handleManageBilling]);

  if (isComingSoonActive) {
    if (activeLegalRoute) {
      return (
        <div className="min-h-dvh bg-white text-[#0F172A]">
          <header className="sticky top-0 z-40 border-b border-[#E2E8F0]/80 bg-white/95 backdrop-blur-sm">
            <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:h-[68px] sm:px-6">
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  navigateHome();
                }}
                aria-label={`${t.meta.brandName} — ${t.meta.brandFull}`}
                className="flex items-center gap-3 cursor-pointer"
              >
                <img
                  src="/bim-ledger-logo.jpg"
                  alt={`${t.meta.brandName} — ${t.meta.brandFull}`}
                  className="h-8 w-auto shrink-0 object-contain sm:h-9"
                />
                <span className="hidden text-xs font-semibold text-[#64748B] sm:inline">
                  {lang === 'zh' ? '商业发票管家' : 'Business Invoice Manager'}
                </span>
              </a>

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
                  onClick={() => handleToggleLang('en')}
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
                  onClick={() => handleToggleLang('zh')}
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
            </div>
          </header>

          <main
            className={`overflow-x-clip transition-opacity duration-150 motion-reduce:transition-none ${
              isLangFading ? 'opacity-40' : 'opacity-100'
            }`}
          >
            <Suspense fallback={null}>
              {activeLegalRoute === 'refund-policy' ? (
                <RefundPolicyPage lang={lang} onBackHome={navigateHome} />
              ) : (
                <LegalDocumentPage
                  type={activeLegalRoute}
                  t={t}
                  lang={lang}
                  onBackHome={navigateHome}
                />
              )}
            </Suspense>
          </main>
        </div>
      );
    }

    return (
      <Suspense fallback={null}>
        <ComingSoonPage
          lang={lang}
          onToggleLang={handleToggleLang}
          onNavigateLegal={navigateToLegalRoute}
        />
      </Suspense>
    );
  }

  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-clip bg-white text-[#0F172A]">
      <Navbar
        lang={lang}
        onToggleLang={handleToggleLang}
        t={t}
        onOpenAuth={(mode) => handleOpenEarlyAccess(mode)}
        isAuthenticated={Boolean(authUser)}
        storeName={storeName}
        profileLoading={authLoading || profileLoading}
        showDashboard={showDashboard}
        onOpenDashboard={openPortalSafely}
        onBackToLanding={() => setShowDashboard(false)}
        onSignOut={handleSignOut}
        activePortalTab={activePortalTab}
        onSelectPortalTab={setActivePortalTab}
        onOpenPortalSupport={() => setSupportModalOpen(true)}
        onOpenProfileModal={() => setProfileModalOpen(true)}
        onRefreshPortal={() => setPortalRefreshKey((k) => k + 1)}
        isPortalRefreshing={portalRefreshing}
      />

      <main
        className={`overflow-x-clip pt-16 transition-opacity duration-150 motion-reduce:transition-none sm:pt-[68px] ${isLangFading ? 'opacity-40' : 'opacity-100'
          }`}
      >
        {checkoutBanner && (
          <div
            className={`mx-auto mt-3 flex max-w-4xl items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-semibold sm:mx-auto ${
              checkoutBanner === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            <span>
              {checkoutBanner === 'success'
                ? lang === 'zh'
                  ? '订阅已生效！您的套餐与扫描额度已就绪。'
                  : 'Subscription active! Your plan and scan limits are ready.'
                : lang === 'zh'
                  ? '已取消结账。您可以随时在下方重新选择方案。'
                  : 'Checkout cancelled. You can choose a plan anytime below.'}
            </span>
            <button
              type="button"
              onClick={() => {
                setCheckoutBanner(null);
                try {
                  const url = new URL(window.location.href);
                  url.searchParams.delete('checkout');
                  url.searchParams.delete('session_id');
                  window.history.replaceState({}, '', url.toString());
                } catch {
                  // Ignore history error
                }
              }}
              aria-label={lang === 'zh' ? '关闭提示' : 'Dismiss'}
              className="rounded-md p-1 hover:bg-black/5 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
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
              storeName={storeName}
              onToggleLang={handleToggleLang}
              onBackToLanding={() => setShowDashboard(false)}
              onStoreNameLoaded={handleStoreNameLoaded}
              activePortalTab={activePortalTab}
              profileModalOpen={profileModalOpen}
              onCloseProfileModal={() => setProfileModalOpen(false)}
              onSignOut={handleSignOut}
              onSwitchAccount={() =>
                void handleSignOut().then(() => {
                  setSelectedAuthMode('signin');
                  setModalOpen(true);
                })
              }
              refreshTrigger={portalRefreshKey}
              onLoadingChange={setPortalRefreshing}
              hasPaddleCustomer={Boolean(billingProfile?.hasPaddleCustomer)}
            />
            <footer className="w-full max-w-full overflow-x-hidden border-t border-[#E2E8F0] bg-white py-6">
              <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-4 text-xs text-[#64748B] sm:px-6 lg:px-8">
                <p className="min-w-0 break-words">{t.footer.copyright}</p>
                <div className="flex flex-wrap items-center gap-5 font-medium text-[#475569]">
                  <a
                    href="/privacy"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateToLegalRoute('privacy');
                    }}
                    className="transition hover:text-[#3B6E9C]"
                  >
                    {lang === 'zh' ? t.nav.privacy : 'Privacy Policy'}
                  </a>
                  <a
                    href="/terms"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateToLegalRoute('terms');
                    }}
                    className="transition hover:text-[#3B6E9C]"
                  >
                    {lang === 'zh' ? t.nav.terms : 'Terms of Service'}
                  </a>
                  <a
                    href="/refund-policy"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateToLegalRoute('refund-policy');
                    }}
                    className="transition hover:text-[#3B6E9C]"
                  >
                    {lang === 'zh' ? '退款政策' : 'Refund Policy'}
                  </a>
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
        ) : activeLegalRoute === 'refund-policy' ? (
          <Suspense fallback={null}>
            <RefundPolicyPage lang={lang} onBackHome={navigateHome} />
          </Suspense>
        ) : activeLegalRoute === 'privacy' || activeLegalRoute === 'terms' ? (
          <Suspense fallback={null}>
            <LegalDocumentPage
              type={activeLegalRoute}
              t={t}
              lang={lang}
              onBackHome={navigateHome}
            />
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
                    <h1 className="mt-2 text-4xl font-extrabold leading-[1.12] tracking-tight text-[#1E293B] sm:text-5xl lg:text-[54px]">
                      <span className="block animate-hero-line-1">
                        {lang === 'zh'
                          ? '轻松拍下供应商发票。'
                          : 'Snap Your Supplier Invoices.'}
                      </span>
                      <span className="relative mt-1 block min-h-[124px] animate-hero-line-2 sm:min-h-[148px] lg:min-h-[184px]">
                        {(() => {
                          const phrases =
                            lang === 'zh' ? HERO_PHRASES_ZH : HERO_PHRASES_EN;
                          const activePhrase =
                            phrases[phraseState.current % phrases.length];
                          const prevPhrase =
                            phraseState.prev !== null
                              ? phrases[phraseState.prev % phrases.length]
                              : null;
                          const activeFullText = `${activePhrase.prefix}${activePhrase.highlight}${activePhrase.suffix}`;
                          const isTransitioning = phraseState.prev !== null;

                          return (
                            <>
                              <span className="grid">
                                {phrases.map((phrase) => {
                                  const sizerText = `${phrase.prefix}${phrase.highlight}${phrase.suffix}`;
                                  return (
                                    <span
                                      key={sizerText}
                                      aria-hidden="true"
                                      className="invisible col-start-1 row-start-1 select-none"
                                    >
                                      {sizerText}
                                    </span>
                                  );
                                })}
                                <span
                                  key={`cur-${lang}-${phraseState.current}`}
                                  aria-label={activeFullText}
                                  className={`relative col-start-1 row-start-1 ${activePhrase.colorClass} ${
                                    isTransitioning ? 'animate-scanner-reveal-in' : ''
                                  }`}
                                >
                                  {renderChoreographedPhrase(activePhrase, {
                                    animateFlap: isTransitioning,
                                    showMarker: true,
                                  })}
                                </span>
                              </span>
                              {prevPhrase && (
                                <span
                                  key={`prev-${lang}-${phraseState.current}-${phraseState.prev}`}
                                  aria-hidden="true"
                                  className={`pointer-events-none absolute inset-0 select-none animate-scanner-wipe-out ${prevPhrase.colorClass}`}
                                >
                                  {renderChoreographedPhrase(prevPhrase, {
                                    animateFlap: false,
                                    showMarker: false,
                                  })}
                                </span>
                              )}
                              {isTransitioning && (
                                <span
                                  key={`beam-${lang}-${phraseState.current}`}
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-y-0 z-20 w-[2px] animate-scanner-beam rounded-full bg-gradient-to-b from-[#0F766E] via-[#10B981] to-[#0F766E] shadow-[0_0_12px_2px_rgba(16,185,129,0.55)]"
                                />
                              )}
                            </>
                          );
                        })()}
                      </span>
                    </h1>

                    <p className="mt-5 max-w-xl text-base leading-relaxed text-[#475569] sm:text-lg">
                      {t.hero.subtitle}
                    </p>

                    {/* Primary Web Portal CTA */}
                    <div className="mt-8">
                      <button
                        type="button"
                        onClick={() =>
                          authUser
                            ? openPortalSafely()
                            : handleOpenEarlyAccess('register')
                        }
                        className="group inline-flex max-w-full items-center justify-center gap-2.5 rounded-xl bg-[#2B5876] px-6 py-3.5 text-[15px] font-semibold tracking-[-0.01em] text-white shadow-md shadow-[#2B5876]/20 transition-all duration-[180ms] ease-out hover:-translate-y-[1px] hover:bg-[#234861] hover:shadow-lg hover:shadow-[#2B5876]/25 active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B5876] sm:px-7 sm:py-4 sm:text-base cursor-pointer motion-reduce:transform-none motion-reduce:transition-none"
                      >
                        <LayoutDashboard className="h-4 w-4 shrink-0 opacity-90" />
                        <span className="truncate max-w-[210px] sm:max-w-[320px]">
                          {authUser && storeName.trim()
                            ? lang === 'zh'
                              ? `进入 ${storeName.trim()} 管理后台`
                              : `Open ${storeName.trim()} Portal`
                            : lang === 'zh'
                              ? '打开网页端后台'
                              : 'Open Web Portal'}
                        </span>
                        <ArrowRight className="h-4 w-4 shrink-0 transition-transform duration-[180ms] ease-out group-hover:translate-x-1 motion-reduce:transform-none motion-reduce:transition-none" />
                      </button>

                      <p className="mt-3.5 flex flex-wrap items-center gap-2 text-xs font-medium text-[#64748B]">
                        <Globe className="h-3.5 w-3.5 shrink-0 text-[#1C608C]" />
                        <Smartphone className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                        <span>
                          {lang === 'zh'
                            ? '网页端现已开放使用 • iOS 与 Android 应用即将上线'
                            : 'Available now on Web • iOS & Android apps coming soon'}
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Right Interactive iPad + iPhone Duo Walkthrough */}
                  <div className="lg:col-span-7">
                    <HeroPreviewCard lang={lang} onToggleLang={handleToggleLang} />
                  </div>
                </div>
              </div>
            </section>

            <Suspense fallback={null}>
              <FeaturesSection t={t} lang={lang} />
              <ReceiptToLedgerSvgSection lang={lang} />
              <PricingSection
                t={t}
                lang={lang}
                isAuthenticated={Boolean(authUser)}
                currentTier={billingProfile?.tier || 'starter'}
                subscriptionStatus={billingProfile?.subscriptionStatus || ''}
                hasPaddleCustomer={Boolean(billingProfile?.hasPaddleCustomer)}
                scansUsed={monthlyScansUsed}
                scanLimit={billingProfile?.limits?.scanLimit ?? null}
                checkoutLoadingTier={checkoutLoadingTier}
                portalLoading={portalLoading}
                billingError={billingError}
                onSelectPlan={handleSelectPricingPlan}
                onManageBilling={handleManageBilling}
              />
              <SupportFaqSection
                t={t}
                lang={lang}
                storeName={storeName || authUser?.displayName || ''}
                userEmail={authUser?.email || ''}
              />
            </Suspense>
          </>
        )}
      </main>

      {/* Footer (Landing Page only; Portal uses compact footer above) */}
      {!(authUser && showDashboard) && (
        <footer className="border-t border-[#E2E8F0] bg-white py-12">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-10 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0 max-w-md">
                <div className="flex items-center">
                  <img
                    src="/bim-ledger-logo.jpg"
                    alt={`${t.meta.brandName} — ${t.meta.brandFull}`}
                    loading="lazy"
                    decoding="async"
                    className="h-9 w-auto shrink-0 object-contain"
                  />
                </div>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-[#64748B]">
                  {t.footer.description}
                </p>
                <div className="mt-4 flex flex-col items-start gap-2.5">
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#475569]">
                    <Smartphone className="h-3.5 w-3.5 shrink-0 text-[#1C608C]" />
                    <span>
                      {lang === 'zh'
                        ? 'iOS 与 Android 应用 — 即将推出'
                        : 'iOS & Android Apps — Coming Soon'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-8 sm:gap-14 lg:pt-1">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">
                    {lang === 'zh' ? '产品功能' : 'Product'}
                  </h3>
                  <ul className="mt-3 space-y-2.5 text-sm text-[#64748B]">
                    <li>
                      <a
                        href="#features"
                        className="transition-colors hover:text-[#3B6E9C]"
                      >
                        {t.nav.features}
                      </a>
                    </li>
                    <li>
                      <a
                        href="#pricing"
                        className="transition-colors hover:text-[#3B6E9C]"
                      >
                        {t.nav.pricing}
                      </a>
                    </li>
                    <li>
                      <a
                        href="#support"
                        className="transition-colors hover:text-[#3B6E9C]"
                      >
                        {t.nav.support}
                      </a>
                    </li>
                  </ul>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">
                    {lang === 'zh' ? '法律与支持' : 'Legal & Support'}
                  </h3>
                  <ul className="mt-3 space-y-2.5 text-sm text-[#64748B]">
                    <li>
                      <a
                        href="/privacy"
                        onClick={(e) => {
                          e.preventDefault();
                          navigateToLegalRoute('privacy');
                        }}
                        className="transition-colors hover:text-[#3B6E9C]"
                      >
                        {lang === 'zh' ? t.nav.privacy : 'Privacy Policy'}
                      </a>
                    </li>
                    <li>
                      <a
                        href="/terms"
                        onClick={(e) => {
                          e.preventDefault();
                          navigateToLegalRoute('terms');
                        }}
                        className="transition-colors hover:text-[#3B6E9C]"
                      >
                        {lang === 'zh' ? t.nav.terms : 'Terms of Service'}
                      </a>
                    </li>
                    <li>
                      <a
                        href="/refund-policy"
                        onClick={(e) => {
                          e.preventDefault();
                          navigateToLegalRoute('refund-policy');
                        }}
                        className="transition-colors hover:text-[#3B6E9C]"
                      >
                        {lang === 'zh' ? '退款政策' : 'Refund Policy'}
                      </a>
                    </li>
                    <li>
                      <a
                        href="mailto:support@biminvoice.com"
                        className="transition-colors hover:text-[#3B6E9C]"
                      >
                        support@biminvoice.com
                      </a>
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="mt-10 border-t border-[#E2E8F0] pt-6 text-xs text-[#64748B]">
              <p>{t.footer.copyright}</p>
            </div>
          </div>
        </footer>
      )}

      {/* Public Landing Page Scroll-to-Top Button */}
      {!(authUser && showDashboard) && !activeLegalRoute && (
        <Suspense fallback={null}>
          <ScrollToTopButton />
        </Suspense>
      )}

      <Suspense fallback={null}>
        <EarlyAccessModal
          isOpen={modalOpen}
          onClose={() => {
            setModalOpen(false);
            setPendingCheckout(null);
            setPendingBillingPortal(false);
          }}
          t={t}
          lang={lang}
          defaultAuthMode={selectedAuthMode}
          currentUser={authUser}
          pendingCheckoutLabel={pendingCheckout?.label || null}
          onAuthSuccess={() => {
            if (pendingCheckout) {
              const target = pendingCheckout;
              setPendingCheckout(null);
              void runCheckout(target.tier, target.billingCycle);
            } else if (pendingBillingPortal) {
              setPendingBillingPortal(false);
              try {
                if (window.location.hash.toLowerCase() === '#billing') {
                  window.history.replaceState({}, '', window.location.pathname || '/');
                }
              } catch {
                // Ignore history errors
              }
              void handleManageBilling();
            } else {
              openPortalSafely();
            }
          }}
        />
      </Suspense>

      {supportModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setSupportModalOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <h3 className="text-lg font-bold text-[#0F172A]">
                {t.support.contactTitle}
              </h3>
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

              <Suspense fallback={null}>
                <SupportContactForm
                  lang={lang}
                  defaultName={storeName || authUser?.displayName || ''}
                  defaultEmail={authUser?.email || ''}
                  compact
                />
              </Suspense>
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

      {legalModalType && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4"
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
