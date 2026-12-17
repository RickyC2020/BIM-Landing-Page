import { useEffect, useState } from 'react';
import {
  Building2,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Cloud,
  Download,
  FileText,
  Info,
  Lock,
  MessageCircle,
  Pause,
  Pencil,
  Phone,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Smartphone,
  Store,
  Tablet,
  Wifi,
} from 'lucide-react';
import type { Language } from '../i18n/translations';

interface HeroPreviewCardProps {
  lang: Language;
  onToggleLang: (lang: Language) => void;
}

type AppStep = 'scan' | 'ledger' | 'suppliers' | 'settings';

const STEPS: AppStep[] = ['scan', 'ledger', 'suppliers', 'settings'];
const AUTO_ADVANCE_MS = 5200;

/**
 * Exact UI strings & Chinese translations matched to ReceiptScannerApp/src/i18n/translations.js,
 * populated with 100% original sample demo data.
 */
const appCopy = {
  en: {
    tabs: {
      scan: 'Scan',
      ledger: 'Ledger',
      suppliers: 'Suppliers',
      settings: 'Settings',
    },
    stepPills: {
      scan: '1. Scan',
      ledger: '2. Ledger',
      suppliers: '3. Suppliers',
      settings: '4. Settings',
    },
    ipad: {
      deviceBadge: 'iPadOS Split-View Ledger',
      syncedCloud: 'Synced via Cloud ✓',
      justSynced: 'Just synced from iPhone',
      waitingScan: 'Syncing iPhone scan…',
      inspectorTitle: 'Receipt Inspector',
      inspectorSub: 'Extracted Line Items & Tax',
      subtotal: 'Subtotal',
      gct: 'Local Tax (Custom %)',
      total: 'Total',
      terms: 'Net 14 Days',
      totalSaved: 'TOTAL SAVED',
      ledgerTotal: 'LEDGER TOTAL',
      mtdGct: 'MTD Tax: J$61,927',
    },
    scan: {
      editToggle: '✎ Edit',
      extractedBadge: 'Review and confirm details before saving.',
      scanningTag: 'Extracting items…',
      invoiceTotalLabel: 'INVOICE TOTAL',
      subtotalLabel: 'Subtotal',
      gctLabel: 'Local Tax (Custom %)',
      invoiceDetailsTitle: 'INVOICE DETAILS',
      companyNameLabel: '1. Company Name',
      invoiceNumberLabel: '2. Invoice Number',
      creditTermsLabel: '4. Credit Terms',
      supplierValue: 'Blue Mountain Wholesale Ltd.',
      invoiceNoValue: 'INV-2026-409',
      termsValue: 'Net 14 Days',
      extractedItemsTitle: 'EXTRACTED ITEMS',
      items: [
        {
          name: 'Sparkling Spring Water 500ml (24pk)',
          meta: 'J$2,150 × 20',
          total: 'J$43,000',
        },
        {
          name: '100% Orange Juice 1L (12pk)',
          meta: 'J$3,400 × 10',
          total: 'J$34,000',
        },
        {
          name: 'Whole Wheat Crackers Box',
          meta: 'J$1,850 × 6',
          total: 'J$11,100',
        },
      ],
      confirmAndSave: 'Confirm & Save',
      invoiceSavedTitle: 'Invoice Saved',
    },
    ledger: {
      exportPdfBtn: 'PDF',
      searchPlaceholder: 'Search by company name or invoice #...',
      totalSaved: 'TOTAL SAVED',
      receiptsCount: '3 receipts',
      receiptsCountFour: '4 receipts',
      receiptsCountTwo: '2 receipts',
      paidStatusText: 'Paid',
      ledgerTotal: 'LEDGER TOTAL',
      mtdGct: 'MTD Tax: J$61,927',
      filters: ['All', 'Overdue', 'Due', 'Paid'],
      incomingCard: {
        supplier: 'St. Ann Beverage Supply',
        invoiceNo: 'INV-2026-412 · Net 14',
        amount: 'J$101,315',
        badge: 'OCR Scan',
      },
      cards: [
        {
          supplier: 'Blue Mountain Wholesale Ltd.',
          invoiceNo: 'INV-2026-409 · Net 14',
          amount: 'J$101,315',
          status: 'due' as const,
          statusText: 'Due in 14d',
          expandedItem: 'Sparkling Spring Water 500ml (24pk)',
          creepBadge: '▲ +5.8%',
          itemPrice: 'J$2,150',
        },
        {
          supplier: 'Harbour View Provisions',
          invoiceNo: 'INV-2026-388 · Net 30',
          amount: 'J$184,200',
          status: 'overdue' as const,
          statusText: 'Overdue',
          expandedItem: null,
          creepBadge: null,
          itemPrice: null,
        },
        {
          supplier: 'St. Catherine Cold Storage',
          invoiceNo: 'INV-2026-371 · COD',
          amount: 'J$127,335',
          status: 'paid' as const,
          statusText: 'Paid',
          expandedItem: null,
          creepBadge: null,
          itemPrice: null,
        },
      ],
    },
    suppliers: {
      title: 'Suppliers',
      subtitle: '3 accounts • J$285,515 owed',
      searchPlaceholder: 'Search suppliers or accounts...',
      amountOwedLabel: 'AMOUNT OWED',
      activeInvoicesLabel: 'Active Invoices',
      checkStockTitle: '3-Date Restock Forecast',
      checkStockDates: ['Nov 25 · Check stock', 'Dec 02 · Check stock', 'Dec 09 · Check stock'],
      callBtn: 'Call',
      whatsappOrderBtn: 'WhatsApp Order',
      previewTitle: 'WhatsApp Order Draft',
      previewBody:
        'Hi Blue Mountain Wholesale, please send 20x Sparkling Spring Water 500ml (24pk) & 10x 100% Orange Juice 1L for Tropical Star Mart.',
      list: [
        {
          name: 'Blue Mountain Wholesale Ltd.',
          category: 'Beverages & Dry Goods • SUP-001',
          owed: 'J$101,315',
          invoices: 2,
          highlight: true,
        },
        {
          name: 'Harbour View Provisions',
          category: 'Wholesale Groceries • SUP-002',
          owed: 'J$184,200',
          invoices: 3,
          highlight: false,
        },
        {
          name: 'North Coast Dairy Distributors',
          category: 'Chilled & Dairy • SUP-003',
          owed: 'J$0',
          invoices: 1,
          highlight: false,
        },
      ],
    },
    settings: {
      title: 'Settings',
      businessProfileSection: 'Business Profile',
      editBtn: 'Edit',
      storeBusinessNameLabel: 'Store / Business Name',
      storeNameValue: 'Tropical Star Mart',
      businessEmailLabel: 'Business Email',
      storeEmailValue: 'demo@biminvoice.com',
      localizationSection: 'Preferences',
      defaultLanguageLabel: 'Default Language',
      currencyLabel: 'Currency',
      dataCloudSection: 'App Data',
      firebaseSyncLabel: 'Firebase Cloud Sync',
      firebaseConnected: 'Connected',
      devicesLabel: 'iPhone + iPad Synced',
      encryptedBadge: 'Encrypted Cloud Backup Active',
    },
  },
  zh: {
    tabs: {
      scan: '扫描',
      ledger: '账本',
      suppliers: '供应商',
      settings: '设置',
    },
    stepPills: {
      scan: '1. 扫描',
      ledger: '2. 账本',
      suppliers: '3. 供应商',
      settings: '4. 设置',
    },
    ipad: {
      deviceBadge: 'iPadOS 分屏账本视图',
      syncedCloud: '云端已同步 ✓',
      justSynced: '刚刚从 iPhone 同步',
      waitingScan: '正在同步 iPhone 扫描…',
      inspectorTitle: '发票详情检查',
      inspectorSub: '已提取明细与税额',
      subtotal: '小计',
      gct: '本地税额（自定义 %）',
      total: '总计',
      terms: '14 天账期',
      totalSaved: '已保存总计',
      ledgerTotal: '账本总额',
      mtdGct: '本月税额: J$61,927',
    },
    scan: {
      editToggle: '✎ 编辑',
      extractedBadge: '保存前请核对并确认详情。',
      scanningTag: '正在提取商品明细…',
      invoiceTotalLabel: '发票总额',
      subtotalLabel: '小计',
      gctLabel: '本地税额（自定义 %）',
      invoiceDetailsTitle: '发票详情',
      companyNameLabel: '1. 公司名称',
      invoiceNumberLabel: '2. 发票号码',
      creditTermsLabel: '4. 账期（天数）',
      supplierValue: '蓝山批发有限公司',
      invoiceNoValue: 'INV-2026-409',
      termsValue: '14 天账期',
      extractedItemsTitle: '商品明细',
      items: [
        {
          name: '气泡山泉水 500ml (24瓶装)',
          meta: 'J$2,150 × 20',
          total: 'J$43,000',
        },
        {
          name: '100% 纯橙汁 1L (12盒装)',
          meta: 'J$3,400 × 10',
          total: 'J$34,000',
        },
        {
          name: '全麦苏打饼干 (整箱)',
          meta: 'J$1,850 × 6',
          total: 'J$11,100',
        },
      ],
      confirmAndSave: '确认并保存',
      invoiceSavedTitle: '发票已保存',
    },
    ledger: {
      exportPdfBtn: 'PDF',
      searchPlaceholder: '按公司名称或发票号搜索...',
      totalSaved: '已保存总计',
      receiptsCount: '3 张收据',
      receiptsCountFour: '4 张收据',
      receiptsCountTwo: '2 张收据',
      paidStatusText: '已付',
      ledgerTotal: '账本总额',
      mtdGct: '本月税额: J$61,927',
      filters: ['全部', '已逾期', '今日到期', '已付'],
      incomingCard: {
        supplier: '圣安妮饮品供应',
        invoiceNo: 'INV-2026-412 · 14天账期',
        amount: 'J$101,315',
        badge: 'OCR 扫描',
      },
      cards: [
        {
          supplier: '蓝山批发有限公司',
          invoiceNo: 'INV-2026-409 · 14天账期',
          amount: 'J$101,315',
          status: 'due' as const,
          statusText: '14天后到期',
          expandedItem: '气泡山泉水 500ml (24瓶装)',
          creepBadge: '▲ +5.8%',
          itemPrice: 'J$2,150',
        },
        {
          supplier: '海景食品供应公司',
          invoiceNo: 'INV-2026-388 · 30天账期',
          amount: 'J$184,200',
          status: 'overdue' as const,
          statusText: '已逾期',
          expandedItem: null,
          creepBadge: null,
          itemPrice: null,
        },
        {
          supplier: '圣凯瑟琳冷链仓储',
          invoiceNo: 'INV-2026-371 · 货到付款',
          amount: 'J$127,335',
          status: 'paid' as const,
          statusText: '已付',
          expandedItem: null,
          creepBadge: null,
          itemPrice: null,
        },
      ],
    },
    suppliers: {
      title: '供应商',
      subtitle: '3 个账户 • J$285,515 待付',
      searchPlaceholder: '搜索供应商或账户...',
      amountOwedLabel: '应付金额',
      activeInvoicesLabel: '活跃发票',
      checkStockTitle: '未来 3 次补货预测',
      checkStockDates: ['11/25 · 检查库存', '12/02 · 检查库存', '12/09 · 检查库存'],
      callBtn: '致电',
      whatsappOrderBtn: 'WhatsApp 订货',
      previewTitle: 'WhatsApp 订货草稿',
      previewBody:
        '您好 蓝山批发，请为 热带之星超市 配送 20箱 气泡山泉水 500ml (24瓶装) 及 10箱 100% 纯橙汁 1L。',
      list: [
        {
          name: '蓝山批发有限公司',
          category: '饮品与干货批发 • SUP-001',
          owed: 'J$101,315',
          invoices: 2,
          highlight: true,
        },
        {
          name: '海景食品供应公司',
          category: '综合百货批发 • SUP-002',
          owed: 'J$184,200',
          invoices: 3,
          highlight: false,
        },
        {
          name: '北海岸乳品分销商',
          category: '冷链乳制品 • SUP-003',
          owed: 'J$0',
          invoices: 1,
          highlight: false,
        },
      ],
    },
    settings: {
      title: '设置',
      businessProfileSection: '商家资料',
      editBtn: '编辑',
      storeBusinessNameLabel: '商店 / 公司名称',
      storeNameValue: '热带之星超市 (示例)',
      businessEmailLabel: '商家邮箱',
      storeEmailValue: 'demo@biminvoice.com',
      localizationSection: '语言与偏好',
      defaultLanguageLabel: '默认语言',
      currencyLabel: '货币单位',
      dataCloudSection: '数据与云端',
      firebaseSyncLabel: 'Firebase 云同步',
      firebaseConnected: '已连接',
      devicesLabel: 'iPhone + iPad 已同步',
      encryptedBadge: '加密云备份已开启',
    },
  },
} as const;

export function HeroPreviewCard({ lang, onToggleLang }: HeroPreviewCardProps) {
  const [activeStep, setActiveStep] = useState<AppStep>('scan');
  const [isPlaying, setIsPlaying] = useState(true);
  const [tapPhase, setTapPhase] = useState(false);
  const [demoMs, setDemoMs] = useState(0);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );

  const c = appCopy[lang];
  const activeTabIndex = STEPS.indexOf(activeStep);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!isPlaying || prefersReducedMotion) return;
    const timer = setInterval(() => {
      setActiveStep((prev) => {
        const idx = STEPS.indexOf(prev);
        return STEPS[(idx + 1) % STEPS.length];
      });
    }, AUTO_ADVANCE_MS);
    return () => clearInterval(timer);
  }, [isPlaying, prefersReducedMotion]);

  useEffect(() => {
    if (prefersReducedMotion) {
      setDemoMs(0);
      return;
    }
    if (!isPlaying) return;

    let rafId = 0;
    let lastTs = performance.now();
    let acc = demoMs;

    const tick = (now: number) => {
      const dt = Math.min(100, Math.max(0, now - lastTs));
      lastTs = now;
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        acc = (acc + dt) % 8000;
        setDemoMs(acc);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, prefersReducedMotion]);

  useEffect(() => {
    setTapPhase(false);
    if (activeStep !== 'scan' && activeStep !== 'suppliers') return;
    const t = setTimeout(() => setTapPhase(true), 2200);
    return () => clearTimeout(t);
  }, [activeStep]);

  const showIncomingCard = !prefersReducedMotion && demoMs >= 100 && demoMs < 7200;
  const showScanShimmer = !prefersReducedMotion && demoMs >= 150 && demoMs < 1350;
  const isTallyComplete = !prefersReducedMotion && demoMs >= 2200 && demoMs < 7200;
  const isCloudGlowActive = !prefersReducedMotion && demoMs >= 2200 && demoMs < 3500;
  const isPriceHikePulsing = !prefersReducedMotion && demoMs >= 3500 && demoMs < 5200;
  const isCrossDeviceSyncing = !prefersReducedMotion && demoMs >= 5200 && demoMs < 7000;
  const isBlueMountainPaid = !prefersReducedMotion && demoMs >= 5500 && demoMs < 7200;

  let animatedLedgerTotal = 412850;
  if (!prefersReducedMotion && demoMs >= 2200 && demoMs < 7200) {
    if (demoMs >= 3500) {
      animatedLedgerTotal = 514165;
    } else {
      const progress = Math.min(1, Math.max(0, (demoMs - 2200) / 1300));
      const eased = 1 - Math.pow(1 - progress, 3);
      animatedLedgerTotal = 412850 + Math.round((514165 - 412850) * eased);
    }
  }

  const LanguagePill = ({ compact = false }: { compact?: boolean }) => (
    <button
      type="button"
      onClick={() => onToggleLang(lang === 'en' ? 'zh' : 'en')}
      className={`rounded-[14px] border border-[#CBD5E1] bg-white leading-none cursor-pointer ${
        compact ? 'px-2 py-0.5 text-[9.5px]' : 'px-2.5 py-1 text-[10.5px]'
      }`}
      aria-label="Switch language between English and Chinese"
    >
      <span className={lang === 'en' ? 'font-extrabold text-[#1C608C]' : 'font-semibold text-[#94A3B8]'}>
        EN
      </span>
      <span className="mx-0.5 font-semibold text-[#CBD5E1]">/</span>
      <span className={lang === 'zh' ? 'font-extrabold text-[#1C608C]' : 'font-semibold text-[#94A3B8]'}>
        中文
      </span>
    </button>
  );

  const visibleIpadCards = c.ledger.cards;

  const renderSplitViewLedgerScreen = (platform: 'ipad' | 'macbook') => (
    <div
      className={`flex flex-col overflow-hidden bg-[#F8FAFC] text-[#0F172A] ${
        platform === 'macbook'
          ? 'h-[315px] rounded-[12px]'
          : 'h-[340px] rounded-[20px] sm:h-[365px]'
      }`}
    >
      {platform === 'macbook' ? (
        /* macOS Browser Chrome Bar */
        <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F1F5F9] px-3.5 py-1.5 text-[10px] font-semibold text-[#0F172A]">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1" aria-hidden="true">
              <span className="h-2 w-2 rounded-full bg-[#FF5F57]" />
              <span className="h-2 w-2 rounded-full bg-[#FEBC2E]" />
              <span className="h-2 w-2 rounded-full bg-[#28C840]" />
            </div>
            <span className="ml-1.5 rounded bg-white/90 px-2 py-0.5 font-mono text-[9px] text-[#64748B] ring-1 ring-slate-200/80">
              biminvoice.com/portal
            </span>
          </div>
          <span
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700 transition-shadow duration-300 ${
              isCloudGlowActive ? 'animate-cloud-glow' : ''
            }`}
          >
            <Cloud className="h-2.5 w-2.5 shrink-0" />
            {c.ipad.syncedCloud}
          </span>
        </div>
      ) : (
        /* iPadOS Status Bar */
        <div className="flex items-center justify-between bg-[#F8FAFC] px-4 py-1.5 text-[10px] font-semibold text-[#0F172A]">
          <div className="flex items-center gap-2">
            <span>9:41</span>
            <span className="hidden text-[#64748B] sm:inline">· {c.ipad.deviceBadge}</span>
            <span
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700 transition-shadow duration-300 ${
                isCloudGlowActive ? 'animate-cloud-glow' : ''
              }`}
            >
              <Cloud className="h-2.5 w-2.5 shrink-0" />
              {c.ipad.syncedCloud}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Wifi className="h-3 w-3" />
            <div className="h-2 w-4 rounded-[2px] border border-[#0F172A]/80 p-[1px]">
              <div className="h-full w-full rounded-[1px] bg-[#0F172A]" />
            </div>
          </div>
        </div>
      )}

      {/* BIM Header */}
      <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-white px-4 py-2">
        <div className="flex items-center gap-2.5">
          <img src="/bim-ledger-logo.jpg" alt="BIM" className="h-5 w-auto object-contain" />
          <span className="rounded-md bg-[#F0F9FF] px-1.5 py-0.5 text-[9px] font-bold text-[#1C608C]">
            {platform === 'macbook' ? 'Web Portal' : 'iPadOS'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-[10px] border border-[#BAE6FD] bg-[#F0F9FF] px-2 py-0.5 text-[10px] font-bold text-[#1C608C]">
            <Download className="h-2.5 w-2.5" />
            {c.ledger.exportPdfBtn}
          </span>
          <LanguagePill compact />
        </div>
      </div>

      {/* Split-Pane Content (2-Column Ledger + Receipt Inspector) */}
      <div className="grid flex-1 grid-cols-12 gap-2.5 overflow-hidden p-3">
        {/* Left Pane: Ledger Summary + Invoice Cards */}
        <div className="col-span-7 flex flex-col gap-2 overflow-hidden">
          <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-2 shadow-2xs">
            <div>
              <p className="text-[8.5px] font-bold tracking-wider text-[#64748B]">
                {c.ipad.totalSaved}
              </p>
              <p className="text-[11px] font-bold tabular-nums text-[#0F172A]">
                {isTallyComplete ? c.ledger.receiptsCountFour : c.ledger.receiptsCount}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[8.5px] font-bold tracking-wider text-[#64748B]">
                {c.ipad.ledgerTotal}
              </p>
              <p className="font-mono text-xs font-extrabold tabular-nums text-[#0F172A]">
                J${animatedLedgerTotal.toLocaleString('en-US')}
              </p>
            </div>
          </div>

          <div className="space-y-1.5 overflow-y-auto pr-0.5">
            {showIncomingCard && (
              <div
                key={`incoming-st-ann-${platform}`}
                className="relative overflow-hidden rounded-xl border border-[#0F766E]/40 bg-[#F0FDFA]/90 p-2 shadow-xs animate-sync-slide-in"
              >
                {showScanShimmer && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 animate-teal-shimmer bg-gradient-to-r from-transparent via-[#10B981]/25 to-transparent"
                  />
                )}
                <div className="relative flex items-start justify-between gap-1.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <p className="truncate text-[10.5px] font-bold text-[#0F172A]">
                        {c.ledger.incomingCard.supplier}
                      </p>
                      <span className="shrink-0 rounded bg-[#0F766E]/10 px-1 py-0.2 text-[8px] font-bold text-[#0F766E]">
                        {c.ledger.incomingCard.badge}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[9px] text-[#64748B]">
                      {c.ledger.incomingCard.invoiceNo}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-[10.5px] font-bold tabular-nums text-[#0F172A]">
                      {c.ledger.incomingCard.amount}
                    </p>
                    <span className="mt-0.5 inline-block rounded-full border border-teal-200 bg-teal-50 px-1.5 py-0.2 text-[8.5px] font-bold text-[#0F766E]">
                      {c.ipad.terms}
                    </span>
                  </div>
                </div>
              </div>
            )}
            {visibleIpadCards.map((card, idx) => {
              const isBlueMountain = idx === 0;
              const showJustSynced = isBlueMountain && isCrossDeviceSyncing;
              const effectiveStatus =
                isBlueMountain && isBlueMountainPaid ? 'paid' : card.status;
              const effectiveStatusText =
                isBlueMountain && isBlueMountainPaid
                  ? c.ledger.paidStatusText
                  : card.statusText;
              return (
                <div
                  key={`${platform}-${card.invoiceNo}`}
                  className={`rounded-xl border p-2 transition-all duration-300 ${
                    showJustSynced
                      ? 'border-emerald-300 bg-emerald-50/50 shadow-xs'
                      : 'border-[#E2E8F0] bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <p className="truncate text-[10.5px] font-bold text-[#0F172A]">
                          {card.supplier}
                        </p>
                        {showJustSynced && (
                          <span className="shrink-0 rounded bg-emerald-100 px-1 py-0.2 text-[8px] font-bold text-emerald-700">
                            {c.ipad.justSynced}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-[9px] text-[#64748B]">
                        {card.invoiceNo}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-[10.5px] font-bold text-[#0F172A]">
                        {card.amount}
                      </p>
                      <span
                        className={`mt-0.5 inline-block rounded-full border px-1.5 py-0.2 text-[8.5px] font-bold transition-colors duration-300 ${
                          effectiveStatus === 'paid'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : effectiveStatus === 'due'
                              ? 'border-amber-200 bg-amber-50 text-amber-700'
                              : 'border-rose-200 bg-rose-50 text-rose-700'
                        }`}
                      >
                        {effectiveStatusText}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Pane: Receipt Inspector */}
        <div className="col-span-5 flex min-w-0 flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-2.5 pr-3 shadow-2xs">
          <div>
            <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-1.5">
              <div className="min-w-0">
                <p className="whitespace-nowrap text-[9.5px] font-bold text-[#0F172A]">
                  {c.ipad.inspectorTitle}
                </p>
                <p className="whitespace-nowrap text-[8px] text-[#64748B]">{c.ipad.inspectorSub}</p>
              </div>
            </div>

            <div className="mt-2 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="truncate text-[10px] font-bold text-[#1C608C]">
                  {c.scan.supplierValue}
                </span>
              </div>
              <p className="font-mono text-[9px] text-[#64748B]">
                {c.scan.invoiceNoValue} · {c.ipad.terms}
              </p>

              <div className="space-y-1 border-t border-[#F1F5F9] pt-1.5">
                {c.scan.items.map((item, i) => (
                  <div key={`${platform}-${item.name}`} className="text-[9px]">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate font-medium text-[#0F172A]">
                        {item.name}
                      </span>
                      <span className="shrink-0 font-mono font-semibold text-[#0F172A]">
                        {item.total}
                      </span>
                    </div>
                    {i === 0 && (
                      <span
                        className={`mt-0.5 inline-block rounded bg-[#FFF7ED] px-1 py-0.2 font-mono text-[8px] font-extrabold text-[#C2410C] ring-1 ring-[#FDBA74] ${
                          isPriceHikePulsing ? 'animate-terracotta-ring' : ''
                        }`}
                      >
                        ▲ +5.8%
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-2 space-y-0.5 border-t border-[#E2E8F0] pt-1.5 text-[9.5px]">
            <div className="flex justify-between text-[#64748B]">
              <span>{c.ipad.subtotal}</span>
              <span className="font-mono">J$88,100.00</span>
            </div>
            <div className="flex justify-between text-[#64748B]">
              <span>{c.ipad.gct}</span>
              <span className="font-mono">J$13,215.00</span>
            </div>
            <div className="flex justify-between font-bold text-[#0F172A]">
              <span>{c.ipad.total}</span>
              <span className="font-mono text-[#1C608C]">J$101,315.00</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col items-center">
      {/* Multi-Device Layered Showcase Container */}
      <div className="relative flex w-full max-w-[660px] flex-col items-center gap-5 md:block md:h-[580px]">
        {/* ==================== CENTER: IPAD PRO (LANDSCAPE) ==================== */}
        <div className="hero-device-ipad-scrub relative z-10 w-full max-w-[495px] md:absolute md:left-0 md:top-2 md:w-[490px]">
          <div className="animate-hero-float-ipad w-full rounded-[28px] bg-[#1C1C1E] p-[10px] shadow-[0_24px_60px_-15px_rgba(15,23,42,0.28)] ring-1 ring-slate-700/80">
            <div
              aria-hidden="true"
              className="mx-auto mb-1 h-1.5 w-1.5 rounded-full bg-slate-700"
            />
            {renderSplitViewLedgerScreen('ipad')}
          </div>
        </div>

        {/* ==================== RIGHT: MACBOOK PRO (SLIDES IN ON SCROLL) ==================== */}
        <div className="hero-device-macbook-scrub hidden lg:block lg:absolute lg:left-[190px] lg:top-8 lg:z-0 lg:w-[520px]">
          <div className="w-full">
            {/* MacBook Display Lid */}
            <div className="mx-auto w-[94%] rounded-t-[18px] border border-slate-700/90 bg-[#1C1C1E] p-[9px] pb-[11px] shadow-[0_26px_65px_-15px_rgba(15,23,42,0.34)]">
              <div
                aria-hidden="true"
                className="mx-auto mb-1.5 h-1.5 w-1.5 rounded-full bg-slate-700"
              />
              {renderSplitViewLedgerScreen('macbook')}
            </div>
            {/* MacBook Silver Aluminum Chassis Base */}
            <div
              aria-hidden="true"
              className="relative mx-auto h-[14px] w-full rounded-b-[12px] rounded-t-[2px] border border-slate-300/90 bg-gradient-to-b from-[#E2E8F0] via-[#CBD5E1] to-[#94A3B8] shadow-[0_12px_25px_-8px_rgba(15,23,42,0.3)]"
            >
              <div className="mx-auto h-[4px] w-16 rounded-b-md bg-slate-400/70" />
            </div>
          </div>
        </div>

        {/* ==================== CROSS-DEVICE SYNC PULSE BRIDGE ==================== */}
        {isCrossDeviceSyncing && (
          <div
            aria-hidden="true"
            className="pointer-events-none z-20 hidden items-center gap-1.5 rounded-full border border-emerald-300/80 bg-white/95 px-2.5 py-1 text-[10px] font-bold text-emerald-700 shadow-md backdrop-blur-sm md:absolute md:bottom-[168px] md:left-[258px] md:inline-flex animate-sync-slide-in"
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-600" />
            </span>
            <span>{c.ipad.justSynced}</span>
            <svg
              width="34"
              height="10"
              viewBox="0 0 34 10"
              fill="none"
              className="shrink-0"
            >
              <line
                x1="2"
                y1="5"
                x2="32"
                y2="5"
                stroke="#10B981"
                strokeWidth="2"
                strokeLinecap="round"
                strokeDasharray="4 4"
                className="animate-svg-signal"
              />
            </svg>
          </div>
        )}

        {/* ==================== FOREGROUND: IPHONE 15 PRO ==================== */}
        <div className="hero-device-iphone-scrub relative z-20 w-[285px] sm:w-[295px] md:absolute md:bottom-0 md:right-0">
          <div className="animate-hero-float-iphone relative w-full rounded-[40px] bg-[#1C1C1E] p-[9px] shadow-[0_28px_70px_-12px_rgba(15,23,42,0.45)] ring-1 ring-slate-700/90">
          {/* Side hardware buttons */}
          <div aria-hidden="true" className="absolute -left-[3px] top-20 h-6 w-[3px] rounded-l bg-slate-600" />
          <div aria-hidden="true" className="absolute -left-[3px] top-30 h-10 w-[3px] rounded-l bg-slate-600" />
          <div aria-hidden="true" className="absolute -right-[3px] top-28 h-12 w-[3px] rounded-r bg-slate-600" />

          {/* Inner Screen (#F8FAFC matching ReceiptScannerApp) */}
          <div className="relative flex h-[545px] flex-col overflow-hidden rounded-[32px] bg-[#F8FAFC] text-[#0F172A]">
            {/* iOS Status Bar + Dynamic Island */}
            <div className="flex items-center justify-between bg-[#F8FAFC] px-5 pb-1.5 pt-2.5 text-[10px] font-semibold text-[#0F172A]">
              <span className="w-8 tracking-tight">9:41</span>
              <div aria-hidden="true" className="h-[19px] w-[78px] rounded-full bg-black shadow-inner" />
              <div className="flex w-8 items-center justify-end gap-1 text-[#0F172A]">
                <Wifi className="h-2.5 w-2.5" />
                <div className="h-2 w-4 rounded-[2px] border border-[#0F172A]/80 p-[1px]">
                  <div className="h-full w-full rounded-[1px] bg-[#0F172A]" />
                </div>
              </div>
            </div>

            {/* Screen Content Area */}
            <div className="flex-1 overflow-y-auto px-3 pb-2.5 pt-1">
              {/* ==================== STEP 1: SCAN ==================== */}
              {activeStep === 'scan' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <img src="/bim-ledger-logo.jpg" alt="BIM" className="h-5 w-auto object-contain" />
                    <div className="flex items-center gap-1">
                      <LanguagePill compact />
                      <span className="rounded-[10px] border border-[#CBD5E1] bg-white px-2 py-0.5 text-[10px] font-bold text-[#1C608C]">
                        {c.scan.editToggle}
                      </span>
                    </div>
                  </div>

                  {/* Scan Review Banner with sweep */}
                  <div className="relative overflow-hidden rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] px-2.5 py-1.5">
                    <div className="flex items-center gap-1.5 text-[9.5px] font-medium text-[#1C608C]">
                      <Info className="h-3 w-3 shrink-0" />
                      <span className="truncate">{c.scan.extractedBadge}</span>
                    </div>
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-5 animate-scan-sweep bg-gradient-to-b from-transparent via-[#1C608C]/15 to-transparent"
                    />
                  </div>

                  {/* Total Banner Card */}
                  <div className="rounded-xl border border-[#E2E8F0] bg-white p-2.5 shadow-2xs">
                    <div className="flex items-baseline justify-between">
                      <span className="text-[9px] font-bold tracking-wider text-[#64748B]">
                        {c.scan.invoiceTotalLabel} <span className="text-rose-500">*</span>
                      </span>
                      <span className="rounded bg-[#F0F9FF] px-1.5 py-0.5 text-[8.5px] font-semibold text-[#1C608C]">
                        {c.scan.scanningTag}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-lg font-extrabold text-[#0F172A]">
                      J$101,315.00
                    </p>
                    <div className="mt-1 flex items-center justify-between border-t border-[#F1F5F9] pt-1 text-[9.5px] text-[#64748B]">
                      <span>
                        {c.scan.subtotalLabel}: <strong className="font-mono text-[#0F172A]">J$88,100</strong>
                      </span>
                      <span>
                        {c.scan.gctLabel}: <strong className="font-mono text-[#1C608C]">J$13,215</strong>
                      </span>
                    </div>
                  </div>

                  {/* Invoice Details Card */}
                  <div className="rounded-xl border border-[#E2E8F0] bg-white p-2.5 shadow-2xs">
                    <p className="text-[9px] font-bold tracking-wider text-[#64748B]">
                      {c.scan.invoiceDetailsTitle}
                    </p>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5 text-[9.5px]">
                      <div className="col-span-2">
                        <p className="text-[#64748B]">{c.scan.companyNameLabel}</p>
                        <p className="font-semibold text-[#0F172A]">{c.scan.supplierValue}</p>
                      </div>
                      <div>
                        <p className="text-[#64748B]">{c.scan.invoiceNumberLabel}</p>
                        <p className="font-mono font-semibold text-[#0F172A]">
                          {c.scan.invoiceNoValue}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#64748B]">{c.scan.creditTermsLabel}</p>
                        <p className="font-semibold text-[#1C608C]">{c.scan.termsValue}</p>
                      </div>
                    </div>
                  </div>

                  {/* Extracted Items Card */}
                  <div className="rounded-xl border border-[#E2E8F0] bg-white p-2.5 shadow-2xs">
                    <p className="text-[9px] font-bold tracking-wider text-[#64748B]">
                      {c.scan.extractedItemsTitle}
                    </p>
                    <div className="mt-1 divide-y divide-[#F1F5F9]">
                      {c.scan.items.map((item) => (
                        <div key={item.name} className="flex items-center justify-between gap-1.5 py-1">
                          <div className="min-w-0">
                            <p className="truncate text-[10px] font-semibold text-[#0F172A]">
                              {item.name}
                            </p>
                            <p className="font-mono text-[9px] text-[#64748B]">{item.meta}</p>
                          </div>
                          <span className="shrink-0 font-mono text-[10px] font-bold text-[#0F172A]">
                            {item.total}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Confirm & Save Button */}
                  <button
                    type="button"
                    onClick={() => setTapPhase(true)}
                    className={`flex w-full items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-bold transition cursor-pointer ${
                      tapPhase
                        ? 'scale-[0.98] bg-[#10B981] text-white shadow-sm'
                        : 'bg-[#1C608C] text-white shadow-sm'
                    }`}
                  >
                    {tapPhase && <Check className="h-3.5 w-3.5" />}
                    <span>{tapPhase ? c.scan.invoiceSavedTitle : c.scan.confirmAndSave}</span>
                  </button>
                </div>
              )}

              {/* ==================== STEP 2: LEDGER ==================== */}
              {activeStep === 'ledger' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <img src="/bim-ledger-logo.jpg" alt="BIM" className="h-5 w-auto object-contain" />
                    <div className="flex items-center gap-1">
                      <span className="inline-flex items-center gap-1 rounded-[10px] border border-[#BAE6FD] bg-[#F0F9FF] px-2 py-0.5 text-[10px] font-bold text-[#1C608C]">
                        <Download className="h-2.5 w-2.5" />
                        {c.ledger.exportPdfBtn}
                      </span>
                      <LanguagePill compact />
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[10px] text-[#94A3B8]">
                    <Search className="h-3 w-3 text-[#64748B]" />
                    <span className="truncate">{c.ledger.searchPlaceholder}</span>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-2 shadow-2xs">
                    <div>
                      <p className="text-[8.5px] font-bold tracking-wider text-[#64748B]">
                        {c.ledger.totalSaved}
                      </p>
                      <p className="text-[11px] font-bold text-[#0F172A]">
                        {c.ledger.receiptsCount}
                      </p>
                      <p className="font-mono text-[8.5px] font-semibold text-[#1C608C]">
                        {c.ledger.mtdGct}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[8.5px] font-bold tracking-wider text-[#64748B]">
                        {c.ledger.ledgerTotal}
                      </p>
                      <p className="font-mono text-sm font-extrabold text-[#0F172A]">
                        J$412,850
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-1 overflow-x-auto pb-0.5">
                    {c.ledger.filters.map((f, idx) => (
                      <span
                        key={f}
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[9.5px] font-bold ${
                          idx === 0
                            ? 'border-[#1C608C] bg-[#1C608C] text-white'
                            : 'border-[#E2E8F0] bg-white text-[#64748B]'
                        }`}
                      >
                        {f}
                      </span>
                    ))}
                  </div>

                  <div className="space-y-1.5">
                    {c.ledger.cards.map((card) => (
                      <div
                        key={card.invoiceNo}
                        className="rounded-xl border border-[#E2E8F0] bg-white p-2 shadow-2xs"
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="min-w-0">
                            <p className="truncate text-[10.5px] font-bold text-[#0F172A]">
                              {card.supplier}
                            </p>
                            <p className="mt-0.5 font-mono text-[9px] text-[#64748B]">
                              {card.invoiceNo}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-mono text-[10.5px] font-bold text-[#0F172A]">
                              {card.amount}
                            </p>
                            <span
                              className={`mt-0.5 inline-block rounded-full border px-1.5 py-0.2 text-[8.5px] font-bold ${
                                card.status === 'paid'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : card.status === 'due'
                                    ? 'border-amber-200 bg-amber-50 text-amber-700'
                                    : 'border-rose-200 bg-rose-50 text-rose-700'
                              }`}
                            >
                              {card.statusText}
                            </span>
                          </div>
                        </div>

                        {card.expandedItem && card.creepBadge && (
                          <div className="mt-1.5 flex items-center justify-between gap-1 rounded-lg border border-[#F1F5F9] bg-[#F8FAFC] px-2 py-1">
                            <span className="truncate text-[9px] font-medium text-[#334155]">
                              {card.expandedItem}
                            </span>
                            <span className="shrink-0 animate-radar-once rounded bg-[#FEF2F2] px-1 py-0.2 font-mono text-[8.5px] font-extrabold text-[#DC2626] ring-1 ring-[#FECACA]">
                              {card.creepBadge}
                            </span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ==================== STEP 3: SUPPLIERS ==================== */}
              {activeStep === 'suppliers' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-extrabold text-[#0F172A]">
                        {c.suppliers.title}
                      </h4>
                      <p className="text-[9.5px] font-medium text-[#64748B]">
                        {c.suppliers.subtitle}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <LanguagePill compact />
                      <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#1C608C]">
                        <Plus className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[10px] text-[#94A3B8]">
                    <Search className="h-3 w-3 text-[#64748B]" />
                    <span className="truncate">{c.suppliers.searchPlaceholder}</span>
                  </div>

                  <div className="space-y-1.5">
                    {c.suppliers.list.map((sup) => (
                      <div
                        key={sup.name}
                        className="rounded-xl border border-[#E2E8F0] bg-white p-2 shadow-2xs"
                      >
                        <div className="flex items-center gap-2">
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F0F9FF] text-[#1C608C]">
                            <Building2 className="h-3.5 w-3.5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[10.5px] font-bold text-[#0F172A]">
                              {sup.name}
                            </p>
                            <p className="truncate text-[8.5px] text-[#64748B]">{sup.category}</p>
                          </div>
                          <ChevronRight className="h-3 w-3 text-[#94A3B8]" />
                        </div>

                        <div className="mt-1.5 grid grid-cols-2 divide-x divide-[#E2E8F0] rounded-lg bg-[#F8FAFC] px-2 py-1">
                          <div className="pr-1.5">
                            <p className="text-[8px] font-bold tracking-wider text-[#64748B]">
                              {c.suppliers.amountOwedLabel}
                            </p>
                            <p className="font-mono text-[10px] font-extrabold text-[#0F172A] tabular-nums">
                              {sup.owed}
                            </p>
                          </div>
                          <div className="pl-2">
                            <p className="text-[8.5px] text-[#64748B]">
                              {c.suppliers.activeInvoicesLabel}
                            </p>
                            <p className="font-mono text-[10px] font-bold text-[#0F172A] tabular-nums">
                              {sup.invoices}
                            </p>
                          </div>
                        </div>

                        {sup.highlight && (
                          <div className="mt-1.5 space-y-1.5">
                            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1">
                              <p className="text-[8px] font-bold uppercase tracking-wider text-[#3B6E9C]">
                                {c.suppliers.checkStockTitle}
                              </p>
                              <div className="mt-1 flex flex-wrap gap-1">
                                {c.suppliers.checkStockDates.map((d) => (
                                  <span
                                    key={d}
                                    className="rounded border border-[#BAE6FD] bg-[#F0F9FF] px-1.5 py-0.5 font-mono text-[8px] font-semibold text-[#1C608C]"
                                  >
                                    {d}
                                  </span>
                                ))}
                              </div>
                            </div>
                            <div className="flex gap-1.5">
                            <span className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1 text-[9.5px] font-semibold text-[#1C608C]">
                              <Phone className="h-2.5 w-2.5" />
                              {c.suppliers.callBtn}
                            </span>
                            <button
                              type="button"
                              onClick={() => setTapPhase(true)}
                              className={`inline-flex flex-[1.6] items-center justify-center gap-1 rounded-lg py-1 text-[9.5px] font-bold transition cursor-pointer ${
                                tapPhase
                                  ? 'scale-95 bg-[#10B981] text-white'
                                  : 'bg-[#ECFDF5] text-[#047857] ring-1 ring-[#A7F3D0]'
                              }`}
                            >
                              <MessageCircle className="h-2.5 w-2.5" />
                              <span>{c.suppliers.whatsappOrderBtn}</span>
                            </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {tapPhase && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2">
                      <div className="flex items-center justify-between text-[9.5px] font-bold text-emerald-800">
                        <span className="inline-flex items-center gap-1">
                          <MessageCircle className="h-2.5 w-2.5" />
                          {c.suppliers.previewTitle}
                        </span>
                        <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                      </div>
                      <p className="mt-1 text-[9.5px] leading-snug text-[#1E293B]">
                        “{c.suppliers.previewBody}”
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* ==================== STEP 4: SETTINGS ==================== */}
              {activeStep === 'settings' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-extrabold text-[#0F172A]">{c.settings.title}</h4>
                    <LanguagePill compact />
                  </div>

                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[9px] font-bold uppercase tracking-wider text-[#64748B]">
                      {c.settings.businessProfileSection}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded border border-[#BAE6FD] bg-[#F0F9FF] px-1.5 py-0.5 text-[9px] font-bold text-[#1C608C]">
                      <Pencil className="h-2.5 w-2.5" />
                      {c.settings.editBtn}
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#E2E8F0] bg-white p-2.5 shadow-2xs">
                    <p className="text-[9.5px] text-[#64748B]">{c.settings.storeBusinessNameLabel}</p>
                    <p className="text-[11px] font-bold text-[#0F172A]">{c.settings.storeNameValue}</p>
                    <div className="my-1.5 h-px bg-[#F1F5F9]" />
                    <p className="text-[9.5px] text-[#64748B]">{c.settings.businessEmailLabel}</p>
                    <p className="font-mono text-[10px] font-semibold text-[#1E293B]">
                      {c.settings.storeEmailValue}
                    </p>
                  </div>

                  <p className="px-0.5 text-[9px] font-bold uppercase tracking-wider text-[#64748B]">
                    {c.settings.localizationSection}
                  </p>
                  <div className="space-y-1.5 rounded-xl border border-[#E2E8F0] bg-white p-2.5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold text-[#0F172A]">
                        {c.settings.defaultLanguageLabel}
                      </span>
                      <div className="inline-flex rounded-md border border-[#E2E8F0] bg-[#F1F5F9] p-0.5 text-[9px] font-bold">
                        <button
                          type="button"
                          onClick={() => onToggleLang('en')}
                          className={`rounded px-1.5 py-0.5 cursor-pointer ${
                            lang === 'en' ? 'bg-[#1C608C] text-white' : 'text-[#64748B]'
                          }`}
                        >
                          EN
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleLang('zh')}
                          className={`rounded px-1.5 py-0.5 cursor-pointer ${
                            lang === 'zh' ? 'bg-[#1C608C] text-white' : 'text-[#64748B]'
                          }`}
                        >
                          简体中文
                        </button>
                      </div>
                    </div>
                    <div className="h-px bg-[#F1F5F9]" />
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold text-[#0F172A]">
                        {c.settings.currencyLabel}
                      </span>
                      <span className="rounded bg-[#F0F9FF] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#1C608C]">
                        USD · JMD · CAD · GBP…
                      </span>
                    </div>
                  </div>

                  <p className="px-0.5 text-[9px] font-bold uppercase tracking-wider text-[#64748B]">
                    {c.settings.dataCloudSection}
                  </p>
                  <div className="space-y-1.5 rounded-xl border border-[#E2E8F0] bg-white p-2.5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1 text-[10px] font-semibold text-[#0F172A]">
                        <RefreshCw className="h-3 w-3 text-[#1C608C]" />
                        <span>{c.settings.firebaseSyncLabel}</span>
                      </div>
                      <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700">
                        {c.settings.firebaseConnected}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[9.5px] text-[#64748B]">
                      <Smartphone className="h-2.5 w-2.5 text-[#1C608C]" />
                      <Tablet className="h-2.5 w-2.5 text-[#1C608C]" />
                      <span>{c.settings.devicesLabel}</span>
                    </div>
                    <div className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-[#047857]">
                      <Lock className="h-2.5 w-2.5" />
                      <span>{c.settings.encryptedBadge}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Exact BottomNavBar with 3px sliding indicator bar (#1C608C) */}
            <div className="relative bg-white pb-1.5 pt-2 shadow-[0_-2px_10px_rgba(15,23,42,0.04)]">
              <div
                aria-hidden="true"
                className="absolute top-0 h-[3px] rounded-sm bg-[#1C608C] transition-all duration-300 ease-out"
                style={{
                  width: '10.5%',
                  left: `${activeTabIndex * 25 + 7.25}%`,
                }}
              />

              <div className="grid grid-cols-4">
                {(
                  [
                    { id: 'scan', label: c.tabs.scan, Icon: Camera },
                    { id: 'ledger', label: c.tabs.ledger, Icon: FileText },
                    { id: 'suppliers', label: c.tabs.suppliers, Icon: Store },
                    { id: 'settings', label: c.tabs.settings, Icon: Settings },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const isActive = activeStep === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActiveStep(id)}
                      className={`flex flex-col items-center gap-0.5 py-0.5 transition cursor-pointer ${
                        isActive ? 'text-[#1C608C]' : 'text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      <Icon className="h-[17px] w-[17px]" strokeWidth={isActive ? 2.3 : 1.8} />
                      <span className={`text-[9.5px] ${isActive ? 'font-bold' : 'font-medium'}`}>
                        {label}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-1.5 flex justify-center">
                <div className="h-1 w-24 rounded-full bg-[#0F172A]/80" />
              </div>
            </div>
          </div>
          </div>
        </div>
        {/* Pause/Play Control in Open Pocket Beneath Tablet & Left of Phone */}
        <button
          type="button"
          onClick={() => setIsPlaying((prev) => !prev)}
          aria-label={isPlaying ? 'Pause walkthrough' : 'Play walkthrough'}
          title={isPlaying ? 'Pause walkthrough' : 'Play walkthrough'}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#475569] shadow-md transition hover:border-[#1C608C] hover:text-[#1C608C] hover:shadow-lg cursor-pointer md:absolute md:bottom-14 md:left-[260px] lg:left-[176px] xl:left-[275px]"
        >
          {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
        </button>
      </div>
    </div>
  );
}
