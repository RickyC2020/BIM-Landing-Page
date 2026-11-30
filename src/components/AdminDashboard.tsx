import { Fragment, Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Download,
  Eye,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  Store,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { translations, type Language } from '../i18n/translations';
import { StoreBadges } from './StoreBadges';
const PriceTiersModal = lazy(() =>
  import('./PriceTiersModal').then((m) => ({ default: m.PriceTiersModal })),
);
import {
  convertCurrency,
  DEFAULT_USD_RATES,
  fetchLiveUsdRates,
  formatExchangeRatePill,
  getCachedUsdRates,
} from '../services/currencyService';
import {
  DEFAULT_MIN_MARKUP_PCT,
  TIER_LIMITS,
  buildSupplierTermsMap,
  cleanupLegacyImageDataUrls,
  deleteInvoiceRecord,
  dismissInvoicePriceAlert,
  downloadPdfStatement,
  exportInvoicesCsv,
  exportQuickBooksCsv,
  fetchOlderReceiptsPage,
  fetchOpenUnpaidReceipts,
  fetchReceiptDetails,
  fetchStoreDashboardData,
  formatDisplayDate,
  getDuplicateInvoiceIds,
  getMaxStaffCodesForTier,
  isPortalSigningOut,
  normalizePaymentRef,
  normalizePlanTier,
  normalizeStaffCodesForTier,
  recalculateStoreStats,
  resolveEffectiveDueDateMs,
  resolveEffectiveInvoiceStatus,
  resolveInvoiceScannedByDisplay,
  revokeStaffCode,
  saveStoreSettings,
  subscribeToPausedRestockItems,
  subscribeToStaffCodes,
  subscribeToStoreReceipts,
  subscribeToStoreStats,
  subscribeToUserPlanTier,
  updateInvoicePaidStatus,
  updateStaffCodeLabel,
  type InvoiceRecord,
  type PlanTier,
  type StaffCodeRecord,
  type StoreDashboardData,
  type StoreSettings,
  type StoreStats,
  type SupplierProfileRecord,
} from '../services/portalService';
const InvoiceDetailModal = lazy(() =>
  import('./InvoiceDetailModal').then((m) => ({ default: m.InvoiceDetailModal })),
);
const InvoiceEditModal = lazy(() =>
  import('./InvoiceEditModal').then((m) => ({ default: m.InvoiceEditModal })),
);
const InvoiceUploadModal = lazy(() =>
  import('./InvoiceUploadModal').then((m) => ({
    default: m.InvoiceUploadModal,
  })),
);
const SuppliersTab = lazy(() =>
  import('./SuppliersTab').then((m) => ({ default: m.SuppliersTab })),
);
import { CheckPriceBadge } from './CheckPriceBadge';
import {
  buildAllInvoicesPriceAlertMap,
  buildSupplierItemHistoryMap,
  getItemNormKey,
  getItemPriceHikePercent,
  getLineItemCheckDetails,
} from '../utils/priceCheck';

interface AdminDashboardProps {
  user: User;
  lang: Language;
  onToggleLang: (lang: Language) => void;
  onBackToLanding: () => void;
  onStoreNameLoaded?: (name: string) => void;
  activePortalTab: 'ledger' | 'suppliers';
  profileModalOpen: boolean;
  onCloseProfileModal: () => void;
  onSignOut: () => void;
  appStoreUrl?: string;
  googlePlayUrl?: string;
  refreshTrigger?: number;
  onLoadingChange?: (loading: boolean) => void;
}

const CURRENCIES = ['USD', 'JMD', 'CAD', 'GBP', 'EUR', 'CNY'] as const;

const portalCopy = {
  en: {
    backToHome: 'Back to Landing Page',
    portalTitle: 'Admin Web Portal',
    portalSub: 'Live synced with your BIM mobile & tablet workspace',
    permanentRoleNote:
      'Invoice scanning happens in the BIM mobile app. This portal is for viewing & exporting ledgers.',
    quickInstallLabel: 'Install the mobile app to scan:',
    onboardingBannerTitle: 'Ready to scan your first invoice?',
    onboardingBannerDesc:
      'Invoice scanning is done in the BIM mobile app. Use this web portal to view synced records, manage store & staff settings, and download PDF/CSV ledgers.',
    dismissBanner: 'Dismiss',
    refreshBtn: 'Refresh',
    loading: 'Loading store workspace…',
    profileTitle: 'Store Profile & Sync Settings',
    profileModalTitle: 'Store Profile & Account',
    signOutBtn: 'Sign Out',
    storeNameLabel: 'Store / Business Name',
    emailLabel: 'Admin Email',
    currencyLabel: 'Default Currency',
    taxRateLabel: 'Local Tax Rate (%)',
    languageLabel: 'Default Language',
    saveSettingsBtn: 'Save Settings',
    savedBadge: 'Saved to Cloud ✓',
    planTitle: 'Plan & Usage',
    tierNames: {
      starter: 'Starter',
      pro: 'Shop Pro',
      wholesale: 'Wholesale & Multi-Store',
    },
    scansThisMonth: 'Monthly Invoice Scans',
    devicesAllowed: 'Total Devices Allowed',
    staffCodesAllowed: 'Staff Access Codes',
    upgradeBtn: 'Upgrade Plan',
    managePlanBtn: 'Manage Plan',
    staffTitle: 'Staff Access Codes',
    staffSub: 'Issue code-only credentials for staff or revoke device access anytime.',
    staffPlaceholder: 'Label (e.g. Loading Bay iPad)',
    issueCodeBtn: 'Issue Code',
    starterStaffNote: 'Upgrade to Shop Pro or Wholesale to issue Staff Access Codes.',
    noStaffCodes: 'No staff codes issued yet.',
    revokeBtn: 'Revoke',
    statusActive: 'Available',
    statusClaimed: 'Assigned',
    statusRevoked: 'Revoked',
    ledgerTitle: 'Ledger & Accountant Exports',
    searchPlaceholder: 'Search supplier or invoice #…',
    filters: ['All', 'Paid', 'Due', 'Overdue'],
    pdfBtn: 'Download PDF Statement',
    csvBtn: 'Export CSV',
    csvWholesaleOnly: 'Wholesale Tier',
    csvMenuQbTitle: 'QuickBooks Online CSV',
    csvMenuQbSub: 'ISO dates (YYYY-MM-DD), Vendor, Bill Date, Due Date & Subtotal',
    csvMenuStdTitle: 'Standard CSV / Excel',
    csvMenuStdSub: 'General spreadsheet view with Date, Supplier & Currency',
    colDate: 'Date',
    colDateAdded: 'Date Added',
    colSupplier: 'Supplier',
    colInvoice: 'Invoice #',
    colStatus: 'Status',
    colPaymentRef: 'Payment Ref#',
    colScannedBy: 'Scanned by',
    colTotal: 'Total',
    colEdit: 'Edit',
    colViewInvoice: 'View Invoice',
    colItems: 'Items',
    viewInvoiceBtn: 'View Invoice',
    noInvoices: 'No synced invoices found for this store yet.',
    statusLabels: {
      paid: 'Paid',
      due: 'Due',
      overdue: 'Overdue',
    },
  },
  zh: {
    backToHome: '返回官网首页',
    portalTitle: '管理员网页后台',
    portalSub: '与您的 BIM 手机及平板工作区实时云端同步',
    permanentRoleNote:
      '发票拍照扫描请在 BIM 手机应用中完成，网页端用于查看与导出对账单。',
    quickInstallLabel: '下载手机应用开始扫描：',
    onboardingBannerTitle: '准备好扫描您的第一张发票了吗？',
    onboardingBannerDesc:
      '发票扫描请在 BIM 手机应用中完成；网页端用于查看已同步记录、管理门店与员工权限以及下载 PDF/CSV 对账单。',
    dismissBanner: '不再提示',
    refreshBtn: '刷新数据',
    loading: '正在加载门店数据…',
    profileTitle: '门店资料与同步设置',
    profileModalTitle: '门店资料与账户设置',
    signOutBtn: '退出登录',
    storeNameLabel: '商店 / 公司名称',
    emailLabel: '管理员邮箱',
    currencyLabel: '默认货币',
    taxRateLabel: '本地税率 (%)',
    languageLabel: '默认语言',
    saveSettingsBtn: '保存设置',
    savedBadge: '已同步至云端 ✓',
    planTitle: '套餐与用量',
    tierNames: {
      starter: '入门免费版',
      pro: '门店专业版',
      wholesale: '批发与多店版',
    },
    scansThisMonth: '本月发票扫描用量',
    devicesAllowed: '允许设备总数',
    staffCodesAllowed: '员工访问码额度',
    upgradeBtn: '升级套餐',
    managePlanBtn: '管理方案',
    staffTitle: '员工访问码',
    staffSub: '发放仅限录单的员工邀请码，或随时撤销设备访问权限。',
    staffPlaceholder: '设备备注（如：仓库 iPad）',
    issueCodeBtn: '生成邀请码',
    starterStaffNote: '升级至门店专业版或批发版即可发放员工邀请码。',
    noStaffCodes: '暂未生成员工邀请码。',
    revokeBtn: '撤销',
    statusActive: '可用',
    statusClaimed: '已分配',
    statusRevoked: '已撤销',
    ledgerTitle: '发票账本与会计导出',
    searchPlaceholder: '搜索供应商或发票号…',
    filters: ['全部', '已付', '待付', '已逾期'],
    pdfBtn: '下载 PDF 对账单',
    csvBtn: '导出 CSV / Excel',
    csvWholesaleOnly: '批发版专属',
    colDate: '日期',
    colDateAdded: '添加时间',
    colSupplier: '供应商',
    colInvoice: '发票号',
    colStatus: '状态',
    colPaymentRef: '付款参考号',
    colScannedBy: '扫描人',
    colTotal: '金额',
    colEdit: '编辑',
    colViewInvoice: '查看发票',
    colItems: '商品明细',
    viewInvoiceBtn: '查看发票',
    noInvoices: '该门店暂无已同步的发票记录。',
    statusLabels: {
      paid: '已付',
      due: '待付',
      overdue: '已逾期',
    },
  },
} as const;

export function AdminDashboard({
  user,
  lang,
  onToggleLang,
  onBackToLanding,
  onStoreNameLoaded,
  activePortalTab,
  profileModalOpen,
  onCloseProfileModal,
  onSignOut,
  appStoreUrl = '#',
  googlePlayUrl = '#',
  refreshTrigger = 0,
  onLoadingChange,
}: AdminDashboardProps) {
  const [data, setData] = useState<StoreDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [settingsForm, setSettingsForm] = useState<StoreSettings>({
    businessName: '',
    businessEmail: user.email || '',
    currency: 'JMD',
    defaultTaxRate: '15',
    defaultMinMarkupPercent: String(DEFAULT_MIN_MARKUP_PCT),
    language: lang,
  });
  const savedMinMarkupRef = useRef<number>(DEFAULT_MIN_MARKUP_PCT);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);

  const [isUpdatingStaffCodes, setIsUpdatingStaffCodes] = useState(false);
  const [staffCodeError, setStaffCodeError] = useState<string | null>(null);
  const prevTierRef = useRef<PlanTier | null>(null);
  const staffSyncVersionRef = useRef(0);
  const [cachedTier, setCachedTier] = useState<PlanTier | null>(() => {
    try {
      const raw = localStorage.getItem(`bim_cached_tier_${user.uid}`);
      return raw ? normalizePlanTier(raw) : null;
    } catch {
      return null;
    }
  });
  const [cachedStaffCodes, setCachedStaffCodes] = useState<StaffCodeRecord[]>(() => {
    try {
      const raw = localStorage.getItem(`bim_cached_staff_codes_${user.uid}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return (parsed as StaffCodeRecord[]).filter((sc) => sc.status !== 'revoked');
      }
      if (
        parsed &&
        typeof parsed === 'object' &&
        Array.isArray((parsed as { codes?: unknown }).codes)
      ) {
        const entry = parsed as { tier?: unknown; codes: StaffCodeRecord[] };
        return getMaxStaffCodesForTier(entry.tier) === 0
          ? []
          : entry.codes.filter((sc) => sc.status !== 'revoked');
      }
      return [];
    } catch {
      return [];
    }
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);
  const [olderInvoices, setOlderInvoices] = useState<InvoiceRecord[]>([]);
  const olderInvoicesRef = useRef<InvoiceRecord[]>([]);
  olderInvoicesRef.current = olderInvoices;
  const [openUnpaidInvoices, setOpenUnpaidInvoices] = useState<InvoiceRecord[]>([]);
  const [storeStats, setStoreStats] = useState<StoreStats | null>(null);
  const [recalculatingKpis, setRecalculatingKpis] = useState(false);
  const autoBackfilledStatsRef = useRef<string | null>(null);
  const [hasMoreOlderInvoices, setHasMoreOlderInvoices] = useState(false);
  const [loadingOlderInvoices, setLoadingOlderInvoices] = useState(false);
  const lastVisibleDocRef = useRef<QueryDocumentSnapshot | null>(null);
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'paid' | 'due' | 'overdue' | 'duplicates'
  >('all');
  const [removingDuplicateIds, setRemovingDuplicateIds] = useState<Record<string, boolean>>({});
  const [sortField, setSortField] = useState<'date' | 'dateAdded' | 'supplier'>('date');
  const [sortDirection, setSortDirection] = useState<'desc' | 'asc'>('desc');
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceRecord | null>(null);
  const [editingInvoice, setEditingInvoice] = useState<InvoiceRecord | null>(null);
  const [invoiceModalMode, setInvoiceModalMode] = useState<'edit' | 'duplicate'>('edit');
  const [confirmPaidInvoice, setConfirmPaidInvoice] = useState<InvoiceRecord | null>(null);
  const [confirmPaidRef, setConfirmPaidRef] = useState('');
  const [confirmPaidError, setConfirmPaidError] = useState<string | null>(null);
  const [savingConfirmPaid, setSavingConfirmPaid] = useState(false);
  const [statusModalInvoice, setStatusModalInvoice] = useState<InvoiceRecord | null>(null);
  const [statusModalTarget, setStatusModalTarget] = useState<'paid' | 'due' | 'overdue'>('paid');
  const [statusModalRef, setStatusModalRef] = useState('');
  const [statusModalError, setStatusModalError] = useState<string | null>(null);
  const [savingStatusModal, setSavingStatusModal] = useState(false);
  const [deletingInvoice, setDeletingInvoice] = useState<InvoiceRecord | null>(null);
  const [deletingInvoiceSaving, setDeletingInvoiceSaving] = useState(false);
  const [cleaningLegacyImages, setCleaningLegacyImages] = useState(false);
  const [cleanupNotice, setCleanupNotice] = useState<string | null>(null);
  const [pricingModalOpen, setPricingModalOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [dropNotice, setDropNotice] = useState<string | null>(null);
  const isDragOverRef = useRef(false);
  isDragOverRef.current = isDragOver;
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const [dropZoneEl, setDropZoneEl] = useState<HTMLDivElement | null>(null);
  const dropZoneElRef = useRef<HTMLDivElement | null>(null);
  dropZoneElRef.current = dropZoneEl;
  const dragCounterRef = useRef(0);
  const lastHandledDropEventRef = useRef<DragEvent | null>(null);

  const isAcceptedImageFile = (file: File) => {
    const mime = (file.type || '').toLowerCase();
    if (mime.startsWith('image/') || mime === 'application/pdf') return true;
    if (/\.(jpe?g|png|webp|gif|bmp|heic|heif|pdf)$/i.test(file.name)) return true;
    return mime === '';
  };

  const handleSelectedReceiptFile = (selected: File | null | undefined) => {
    if (!selected) {
      setDropNotice(
        lang === 'zh'
          ? '无法读取所选文件，请上传 JPG、PNG、WebP、HEIC 或 PDF 文件。'
          : 'Could not read the dropped item. Please drop a JPG, PNG, WebP, HEIC, or PDF file.',
      );
      return;
    }
    if (isAcceptedImageFile(selected)) {
      setDropNotice(null);
      setUploadFile(selected);
      return;
    }
    setDropNotice(
      lang === 'zh'
        ? `不支持的文件格式（${selected.name || selected.type || '未知'}），请拖放图片或 PDF 文件。`
        : `Unsupported file (${selected.name || selected.type || 'unknown'}). Please drop an image or PDF file.`,
    );
  };
  const handleSelectedReceiptFileRef = useRef(handleSelectedReceiptFile);
  handleSelectedReceiptFileRef.current = handleSelectedReceiptFile;

  const isEventInsideDropZone = (e: DragEvent, el: HTMLElement | null): boolean => {
    if (!el) return false;
    if (e.target instanceof Node && el.contains(e.target)) return true;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    return (
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom
    );
  };

  const processDroppedDataTransfer = (dataTransfer: DataTransfer | null) => {
    const fileList = dataTransfer?.files;
    const itemList = Array.from(dataTransfer?.items || []);
    const itemFiles = itemList
      .map((item) => (item.kind === 'file' ? item.getAsFile() : null))
      .filter((file): file is File => Boolean(file));
    const rawUri =
      dataTransfer?.getData('text/uri-list') ||
      dataTransfer?.getData('text/plain') ||
      '';
    const candidates =
      fileList && fileList.length > 0 ? Array.from(fileList) : itemFiles;
    const dropped =
      candidates.find(isAcceptedImageFile) ??
      fileList?.[0] ??
      itemFiles[0] ??
      null;
    if (dropped) {
      handleSelectedReceiptFileRef.current?.(dropped);
      return;
    }
    const firstUri = rawUri
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line && !line.startsWith('#'));
    if (firstUri && /^(data:image\/|blob:|https?:\/\/)/i.test(firstUri)) {
      void fetch(firstUri)
        .then((res) => res.blob())
        .then((blob) => {
          const ext =
            blob.type && blob.type.includes('/')
              ? blob.type.split('/')[1].split(';')[0]
              : 'jpg';
          const file = new File([blob], `dropped-invoice.${ext}`, {
            type: blob.type || 'image/jpeg',
          });
          handleSelectedReceiptFileRef.current?.(file);
        })
        .catch(() => {
          setDropNotice(
            lang === 'zh'
              ? '无法从拖放的链接读取图片，请点击“上传发票”选择文件。'
              : 'Could not load the dropped image link. Please click "Upload Invoice" to select the file.',
          );
        });
      return;
    }
    handleSelectedReceiptFileRef.current?.(null);
  };

  useEffect(() => {
    const onWindowDragEnterOrOver = (e: DragEvent) => {
      e.preventDefault();
      const el = dropZoneElRef.current;
      const inside = isEventInsideDropZone(e, el);
      if (inside) {
        if (e.dataTransfer) {
          e.dataTransfer.dropEffect = 'copy';
        }
        if (!isDragOverRef.current) {
          setIsDragOver(true);
        }
      } else if (isDragOverRef.current) {
        dragCounterRef.current = 0;
        setIsDragOver(false);
      }
    };
    const onWindowDrop = (e: DragEvent) => {
      e.preventDefault();
      const el = dropZoneElRef.current;
      const inside = isEventInsideDropZone(e, el);
      if (inside && lastHandledDropEventRef.current !== e) {
        lastHandledDropEventRef.current = e;
        e.stopPropagation();
        dragCounterRef.current = 0;
        setIsDragOver(false);
        processDroppedDataTransfer(e.dataTransfer);
      }
    };
    window.addEventListener('dragenter', onWindowDragEnterOrOver, { capture: true });
    window.addEventListener('dragover', onWindowDragEnterOrOver, { capture: true });
    window.addEventListener('drop', onWindowDrop, { capture: true });
    return () => {
      window.removeEventListener('dragenter', onWindowDragEnterOrOver, { capture: true });
      window.removeEventListener('dragover', onWindowDragEnterOrOver, { capture: true });
      window.removeEventListener('drop', onWindowDrop, { capture: true });
    };
  }, []);

  useEffect(() => {
    const el = dropZoneEl;
    if (!el) return;

    const onNativeDragEnter = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dragCounterRef.current += 1;
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
      setIsDragOver(true);
    };

    const onNativeDragOver = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
      if (!isDragOverRef.current) {
        setIsDragOver(true);
      }
    };

    const onNativeDragLeave = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
      if (dragCounterRef.current === 0) {
        setIsDragOver(false);
      }
    };

    const onNativeDrop = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dragCounterRef.current = 0;
      setIsDragOver(false);
      if (lastHandledDropEventRef.current === e) return;
      lastHandledDropEventRef.current = e;
      processDroppedDataTransfer(e.dataTransfer);
    };

    el.addEventListener('dragenter', onNativeDragEnter);
    el.addEventListener('dragover', onNativeDragOver);
    el.addEventListener('dragleave', onNativeDragLeave);
    el.addEventListener('drop', onNativeDrop);
    return () => {
      el.removeEventListener('dragenter', onNativeDragEnter);
      el.removeEventListener('dragover', onNativeDragOver);
      el.removeEventListener('dragleave', onNativeDragLeave);
      el.removeEventListener('drop', onNativeDrop);
    };
  }, [dropZoneEl, activePortalTab, loading, user?.uid]);
  const [suppliersMounted, setSuppliersMounted] = useState(
    activePortalTab === 'suppliers',
  );

  useEffect(() => {
    if (activePortalTab === 'suppliers') {
      setSuppliersMounted(true);
    }
  }, [activePortalTab]);
  const [csvMenuOpen, setCsvMenuOpen] = useState(false);
  const csvMenuRef = useRef<HTMLDivElement | null>(null);
  const [expandedInvoiceIds, setExpandedInvoiceIds] = useState<Record<string, boolean>>({});
  const [togglingPaidIds, setTogglingPaidIds] = useState<Record<string, boolean>>({});
  const [ledgerError, setLedgerError] = useState<string | null>(null);
  const [usdRates, setUsdRates] = useState<Record<string, number>>(
    () => getCachedUsdRates() || DEFAULT_USD_RATES,
  );

  const c = portalCopy[lang];
  const l = translations[lang].portalLedger;

  const liveInvoicesRef = useRef<InvoiceRecord[] | null>(null);

  const loadData = async () => {
    const syncId = ++staffSyncVersionRef.current;
    setLoading(true);
    try {
      const res = await fetchStoreDashboardData(user.uid, user.email || '', {
        includeInvoices: false,
      });
      if (staffSyncVersionRef.current !== syncId) return;
      const normalizedTier = normalizePlanTier(res.tier);
      setData({
        ...res,
        invoices: liveInvoicesRef.current ?? res.invoices,
      });
      setCachedTier(normalizedTier);
      setCachedStaffCodes(res.staffCodes);
      try {
        localStorage.setItem(`bim_cached_tier_${user.uid}`, normalizedTier);
        localStorage.setItem(
          `bim_cached_staff_codes_${user.uid}`,
          JSON.stringify({
            tier: normalizedTier,
            codes: res.staffCodes,
            updatedAt: Date.now(),
          }),
        );
      } catch {
        // Ignore storage errors
      }
      setSettingsForm(res.settings);
      const loadedMarkup = Number(res.settings.defaultMinMarkupPercent);
      savedMinMarkupRef.current =
        Number.isFinite(loadedMarkup) && loadedMarkup >= 0
          ? loadedMarkup
          : DEFAULT_MIN_MARKUP_PCT;
      if (res.settings.businessName && onStoreNameLoaded) {
        onStoreNameLoaded(res.settings.businessName);
      }
    } catch {
      // Ensure skeleton loader clears even if initial fetch fails
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    onLoadingChange?.(loading);
  }, [loading, onLoadingChange]);

  const staffCodesRef = useRef<StaffCodeRecord[]>(cachedStaffCodes);
  staffCodesRef.current = data?.staffCodes ?? cachedStaffCodes;
  const currencyRef = useRef(settingsForm.currency);
  currencyRef.current = settingsForm.currency;

  useEffect(() => {
    if (!user?.uid || isPortalSigningOut()) return undefined;
    const unsubReceipts = subscribeToStoreReceipts(
      user.uid,
      {
        currency: currencyRef.current,
        staffCodes: staffCodesRef.current,
      },
      (liveInvoices, lastDoc) => {
        if (isPortalSigningOut()) return;
        liveInvoicesRef.current = liveInvoices;
        if (lastDoc && olderInvoicesRef.current.length === 0) {
          lastVisibleDocRef.current = lastDoc;
        }
        if (liveInvoices.length >= 25 && olderInvoicesRef.current.length === 0) {
          setHasMoreOlderInvoices(true);
        }
        setData((prev) => {
          if (!prev) return prev;
          const byId = new Map<string, InvoiceRecord>();
          const seenClientIds = new Set<string>();
          for (const inv of liveInvoices) {
            byId.set(inv.id, inv);
            const cid = inv.clientId ? String(inv.clientId).trim() : '';
            if (cid) seenClientIds.add(cid);
          }
          for (const inv of olderInvoicesRef.current) {
            if (byId.has(inv.id)) continue;
            const cid = inv.clientId ? String(inv.clientId).trim() : '';
            if (cid && seenClientIds.has(cid)) continue;
            byId.set(inv.id, inv);
            if (cid) seenClientIds.add(cid);
          }
          return {
            ...prev,
            invoices: Array.from(byId.values()),
          };
        });
        setSelectedInvoice((prev) => {
          if (!prev) return prev;
          return liveInvoices.find((inv) => inv.id === prev.id) ?? prev;
        });
      },
    );
    const unsubStats = subscribeToStoreStats(
      user.uid,
      (stats, exists) => {
        if (isPortalSigningOut()) return;
        setStoreStats(stats);
        if (!exists && autoBackfilledStatsRef.current !== user.uid) {
          autoBackfilledStatsRef.current = user.uid;
          const pct = Number(settingsForm.defaultMinMarkupPercent);
          void recalculateStoreStats(
            user.uid,
            Number.isFinite(pct) && pct >= 0 ? pct : DEFAULT_MIN_MARKUP_PCT,
          ).catch(() => {});
        }
      },
    );
    return () => {
      unsubReceipts();
      unsubStats();
    };
  }, [user?.uid]);

  useEffect(() => {
    if (refreshTrigger > 0) {
      void loadData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshTrigger]);

  useEffect(() => {
    let disposed = false;
    loadData();
    fetchLiveUsdRates().then((rates) => {
      if (!disposed && !isPortalSigningOut()) setUsdRates(rates);
    });
    fetchOpenUnpaidReceipts(user.uid, {
      defaultCurrency: currencyRef.current,
    }).then((unpaid) => {
      if (!disposed && !isPortalSigningOut()) {
        setOpenUnpaidInvoices(unpaid);
      }
    });
    const unsubscribePaused = subscribeToPausedRestockItems(user.uid, (items) => {
      if (disposed || isPortalSigningOut()) return;
      setData((prev) =>
        prev ? { ...prev, pausedRestockItems: items } : prev,
      );
    });
    const unsubscribeStaffCodes = subscribeToStaffCodes(user.uid, (cloudCodes) => {
      if (disposed || isPortalSigningOut()) return;
      setCachedStaffCodes(cloudCodes);
      setData((prev) => {
        if (!prev) return prev;
        const normalized = normalizeStaffCodesForTier(
          cloudCodes,
          TIER_LIMITS[prev.tier].maxStaffCodes,
        );
        try {
          localStorage.setItem(
            `bim_cached_staff_codes_${user.uid}`,
            JSON.stringify({
              tier: prev.tier,
              codes: normalized,
              updatedAt: Date.now(),
            }),
          );
        } catch {
          // Ignore storage errors
        }
        return { ...prev, staffCodes: normalized };
      });
    });
    const unsubscribeTier = subscribeToUserPlanTier(
      user.uid,
      async (nextTier, limits) => {
        if (disposed || isPortalSigningOut()) return;
        const tierChanged =
          prevTierRef.current !== null && prevTierRef.current !== nextTier;
        prevTierRef.current = nextTier;
        setCachedTier(nextTier);
        try {
          localStorage.setItem(`bim_cached_tier_${user.uid}`, nextTier);
        } catch {
          // Ignore storage errors
        }
        setData((prev) =>
          prev ? { ...prev, tier: nextTier, ...limits } : prev,
        );
        if (tierChanged) {
          const syncId = ++staffSyncVersionRef.current;
          setIsUpdatingStaffCodes(true);
          let timeoutId: ReturnType<typeof setTimeout> | null = null;
          try {
            const refreshed = await Promise.race([
              fetchStoreDashboardData(user.uid, user.email || ''),
              new Promise<never>((_, reject) => {
                timeoutId = setTimeout(
                  () => reject(new Error('Staff code refresh timed out')),
                  8000,
                );
              }),
            ]);
            if (disposed || isPortalSigningOut() || staffSyncVersionRef.current !== syncId) {
              return;
            }
            setCachedStaffCodes(refreshed.staffCodes);
            try {
              localStorage.setItem(
                `bim_cached_staff_codes_${user.uid}`,
                JSON.stringify({
                  tier: nextTier,
                  codes: refreshed.staffCodes,
                  updatedAt: Date.now(),
                }),
              );
            } catch {
              // Ignore storage errors
            }
            setData((prev) =>
              prev
                ? {
                  ...prev,
                  tier: nextTier,
                  ...limits,
                  staffCodes: refreshed.staffCodes,
                }
                : refreshed,
            );
          } catch {
            // Keep optimistic limits if background refresh fails or times out
          } finally {
            if (timeoutId) clearTimeout(timeoutId);
            if (!disposed && staffSyncVersionRef.current === syncId) {
              setIsUpdatingStaffCodes(false);
            }
          }
        }
      },
    );
    return () => {
      disposed = true;
      unsubscribePaused();
      unsubscribeStaffCodes();
      unsubscribeTier();
    };
  }, [user.uid]);

  useEffect(() => {
    if (!csvMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        csvMenuRef.current &&
        !csvMenuRef.current.contains(e.target as Node)
      ) {
        setCsvMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCsvMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [csvMenuOpen]);

  useEffect(() => {
    const hasAdminModal =
      Boolean(confirmPaidInvoice) ||
      Boolean(statusModalInvoice) ||
      profileModalOpen;
    if (!hasAdminModal) return;

    const handleModalEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirmPaidInvoice) {
        if (!savingConfirmPaid) setConfirmPaidInvoice(null);
        return;
      }
      if (statusModalInvoice) {
        if (!savingStatusModal) setStatusModalInvoice(null);
        return;
      }
      if (
        profileModalOpen &&
        !pricingModalOpen &&
        !selectedInvoice &&
        !editingInvoice
      ) {
        onCloseProfileModal();
      }
    };

    window.addEventListener('keydown', handleModalEscape);
    return () => window.removeEventListener('keydown', handleModalEscape);
  }, [
    confirmPaidInvoice,
    savingConfirmPaid,
    statusModalInvoice,
    savingStatusModal,
    profileModalOpen,
    pricingModalOpen,
    selectedInvoice,
    editingInvoice,
    onCloseProfileModal,
  ]);

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    setSettingsSaved(false);
    try {
      const parsedMarkup = Number(settingsForm.defaultMinMarkupPercent);
      const nextMarkupPct =
        Number.isFinite(parsedMarkup) && parsedMarkup >= 0
          ? parsedMarkup
          : DEFAULT_MIN_MARKUP_PCT;
      const normalizedSettings: StoreSettings = {
        ...settingsForm,
        defaultMinMarkupPercent: String(nextMarkupPct),
      };
      setSettingsForm(normalizedSettings);
      await saveStoreSettings(user.uid, normalizedSettings);
      if (nextMarkupPct !== savedMinMarkupRef.current) {
        savedMinMarkupRef.current = nextMarkupPct;
        const updated = await recalculateStoreStats(user.uid, nextMarkupPct);
        setStoreStats(updated);
      }
      if (settingsForm.businessName && onStoreNameLoaded) {
        onStoreNameLoaded(settingsForm.businessName);
      }
      if (settingsForm.language !== lang) {
        onToggleLang(settingsForm.language);
      }
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 2600);
    } finally {
      setSavingSettings(false);
    }
  };

  const [editingStaffCodeId, setEditingStaffCodeId] = useState<string | null>(null);
  const [editingStaffCodeLabel, setEditingStaffCodeLabel] = useState('');
  const [savingStaffCodeLabel, setSavingStaffCodeLabel] = useState(false);

  const formatStaffDeviceLabel = (sc: StaffCodeRecord): string => {
    const rawLabel = String(sc.label || '').trim();
    if (rawLabel && !/^dev-/i.test(rawLabel)) return rawLabel;
    const rawDeviceName = String(sc.deviceName || '').trim();
    if (rawDeviceName && !/^dev-/i.test(rawDeviceName)) return rawDeviceName;
    const rawDevId = String(sc.claimedByDeviceId || '').trim();
    if (rawDevId) {
      if (/^dev-ios-/i.test(rawDevId)) return 'iOS Device';
      if (/^dev-android-/i.test(rawDevId)) return 'Android Device';
      if (/^dev-/i.test(rawDevId)) return 'Staff Device';
      return rawDevId;
    }
    return 'Unassigned';
  };

  const handleSaveStaffCodeLabel = async (sc: StaffCodeRecord) => {
    if (savingStaffCodeLabel) return;
    const nextLabel = editingStaffCodeLabel.trim();
    setSavingStaffCodeLabel(true);
    setStaffCodeError(null);
    try {
      await updateStaffCodeLabel(user.uid, sc.id || sc.code, nextLabel);
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          staffCodes: prev.staffCodes.map((item) =>
            item.code === sc.code
              ? { ...item, label: nextLabel || undefined }
              : item,
          ),
        };
      });
      setEditingStaffCodeId(null);
      setEditingStaffCodeLabel('');
    } catch {
      setStaffCodeError('Failed to update device label.');
    } finally {
      setSavingStaffCodeLabel(false);
    }
  };

  const handleRevokeCode = async (code: StaffCodeRecord) => {
    if (isUpdatingStaffCodes) return;
    setStaffCodeError(null);
    setIsUpdatingStaffCodes(true);
    try {
      await revokeStaffCode(user.uid, code.code);
      setData((prev) => {
        if (!prev) return prev;
        const nextCodes = normalizeStaffCodesForTier(
          prev.staffCodes.map((sc) =>
            sc.code === code.code ? { ...sc, status: 'revoked' as const } : sc,
          ),
          activeLimits.maxStaffCodes,
        );
        setCachedStaffCodes(nextCodes);
        try {
          localStorage.setItem(
            `bim_cached_staff_codes_${user.uid}`,
            JSON.stringify(nextCodes),
          );
        } catch {
          // Ignore storage errors
        }
        return { ...prev, staffCodes: nextCodes };
      });
    } catch (err) {
      console.error('[AdminDashboard] Failed to revoke staff code:', err);
      setStaffCodeError(
        lang === 'zh'
          ? '撤销员工访问码失败，请重试。'
          : 'Could not revoke staff access code. Please try again.',
      );
    } finally {
      setIsUpdatingStaffCodes(false);
    }
  };

  const getNormalizedInvoiceStatus = (
    inv: InvoiceRecord,
  ): 'paid' | 'due' | 'overdue' => {
    const raw = String(inv.status || '').trim().toLowerCase();
    if (raw === 'paid') return 'paid';
    if (raw === 'overdue') return 'overdue';
    return 'due';
  };

  const staffCodeLabels = useMemo(() => {
    const map: Record<string, string> = {};
    const sourceCodes = data?.staffCodes ?? cachedStaffCodes;
    sourceCodes.forEach((sc) => {
      const code = String(sc.code || '').trim().toUpperCase();
      const label = String(sc.label || '').trim();
      if (code && label) map[code] = label;
    });
    return map;
  }, [data?.staffCodes, cachedStaffCodes]);

  const supplierTermsByKey = useMemo(
    () => buildSupplierTermsMap(data?.suppliers ?? []),
    [data?.suppliers],
  );

  const resolvedInvoices = useMemo(() => {
    const now = new Date();
    const todayStartMs = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    ).getTime();
    return (data?.invoices ?? []).map((inv) => ({
      ...inv,
      scannedByActor: resolveInvoiceScannedByDisplay(inv, staffCodeLabels),
      status: resolveEffectiveInvoiceStatus(inv, supplierTermsByKey, todayStartMs),
    }));
  }, [data?.invoices, supplierTermsByKey, staffCodeLabels]);

  const duplicateInvoiceIds = useMemo(
    () => getDuplicateInvoiceIds(resolvedInvoices),
    [resolvedInvoices],
  );

  const lastDupDiagSigRef = useRef('');
  useEffect(() => {
    const flagged = resolvedInvoices
      .filter((inv) => duplicateInvoiceIds.has(inv.id))
      .map((inv) => ({
        id: inv.id,
        clientId: (inv as { clientId?: string }).clientId ?? null,
        invoiceNumber: inv.invoiceNumber || null,
        supplier: inv.supplier || null,
        total: inv.total,
        isDuplicate: true,
      }));
    const sig = `${resolvedInvoices.length}|${flagged.map((f) => f.id).join(',')}`;
    if (sig !== lastDupDiagSigRef.current) {
      lastDupDiagSigRef.current = sig;
      console.info('[DuplicateSyncDiag]', {
        source: 'web',
        totalActive: resolvedInvoices.length,
        duplicateCount: flagged.length,
        flagged,
      });
    }
  }, [resolvedInvoices, duplicateInvoiceIds]);

  const handleConfirmDeleteInvoice = async () => {
    if (!deletingInvoice || deletingInvoiceSaving) return;
    const targetId = deletingInvoice.id;
    setLedgerError(null);
    setDeletingInvoiceSaving(true);
    try {
      await deleteInvoiceRecord(targetId, user.uid);
      setOlderInvoices((prev) => prev.filter((item) => item.id !== targetId));
      setData((prev) =>
        prev
          ? {
            ...prev,
            invoices: prev.invoices.filter((item) => item.id !== targetId),
          }
          : prev,
      );
      setSelectedInvoice((prev) => (prev?.id === targetId ? null : prev));
      setEditingInvoice((prev) => (prev?.id === targetId ? null : prev));
      setDeletingInvoice(null);
    } catch {
      setLedgerError(l.statusUpdateError);
    } finally {
      setDeletingInvoiceSaving(false);
    }
  };

  const handleRemoveDuplicate = async (inv: InvoiceRecord) => {
    if (removingDuplicateIds[inv.id]) return;
    setLedgerError(null);
    setRemovingDuplicateIds((prev) => ({ ...prev, [inv.id]: true }));
    try {
      await deleteInvoiceRecord(inv.id, user.uid);
      setOlderInvoices((prev) => prev.filter((item) => item.id !== inv.id));
      setData((prev) =>
        prev
          ? {
            ...prev,
            invoices: prev.invoices.filter((item) => item.id !== inv.id),
          }
          : prev,
      );
      setSelectedInvoice((prev) => (prev?.id === inv.id ? null : prev));
      setEditingInvoice((prev) => (prev?.id === inv.id ? null : prev));
    } catch {
      setLedgerError(l.statusUpdateError);
    } finally {
      setRemovingDuplicateIds((prev) => {
        const next = { ...prev };
        delete next[inv.id];
        return next;
      });
    }
  };

  const openInvoiceDetailModal = (inv: InvoiceRecord) => {
    setSelectedInvoice(inv);
    void fetchReceiptDetails(inv.id, settingsForm.currency).then((fresh) => {
      if (!fresh) return;
      setSelectedInvoice((prev) => (prev?.id === fresh.id ? fresh : prev));
    });
  };

  const openInvoiceEditModal = (inv: InvoiceRecord) => {
    setInvoiceModalMode('edit');
    setEditingInvoice(inv);
    void fetchReceiptDetails(inv.id, settingsForm.currency).then((fresh) => {
      if (!fresh) return;
      setEditingInvoice((prev) => (prev?.id === fresh.id ? fresh : prev));
    });
  };

  const handleLoadOlderInvoices = async () => {
    if (loadingOlderInvoices || !data?.invoices?.length) return;
    const currentList = data.invoices;
    const minCreatedMs = currentList.reduce((min, inv) => {
      const ms = inv.createdAtMs || 0;
      if (ms <= 0) return min;
      return min === 0 ? ms : Math.min(min, ms);
    }, 0);
    const cursor = lastVisibleDocRef.current ?? minCreatedMs;
    if (!cursor) {
      setHasMoreOlderInvoices(false);
      return;
    }
    setLoadingOlderInvoices(true);
    try {
      const page = await fetchOlderReceiptsPage(user.uid, cursor, {
        defaultCurrency: settingsForm.currency,
        pageSize: 25,
      });
      if (page.lastDoc) {
        lastVisibleDocRef.current = page.lastDoc;
      }
      setHasMoreOlderInvoices(page.hasMore);
      if (page.invoices.length > 0) {
        const page1Ids = new Set(
          (liveInvoicesRef.current ?? []).map((it) => it.id),
        );
        const seenIds = new Set(currentList.map((it) => it.id));
        const seenClientIds = new Set(
          currentList
            .map((it) => (it.clientId ? String(it.clientId).trim() : ''))
            .filter(Boolean),
        );
        const dedupedNew = page.invoices.filter((it) => {
          if (seenIds.has(it.id)) return false;
          const cid = it.clientId ? String(it.clientId).trim() : '';
          if (cid && seenClientIds.has(cid)) return false;
          seenIds.add(it.id);
          if (cid) seenClientIds.add(cid);
          return true;
        });

        const prevDupIds = getDuplicateInvoiceIds(currentList);
        const mergedPreview = [...currentList, ...dedupedNew];
        const nextDupIds = getDuplicateInvoiceIds(mergedPreview);
        const newlyMarked = mergedPreview.filter(
          (inv) => nextDupIds.has(inv.id) && !prevDupIds.has(inv.id),
        );
        if (nextDupIds.size > 0) {
          const normKey = (inv: InvoiceRecord) =>
            `${String(inv.supplier || '').trim().toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, '')}::${String(inv.invoiceNumber || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '')}`;
          const allDupKeys = new Set(
            mergedPreview
              .filter((inv) => nextDupIds.has(inv.id))
              .map(normKey),
          );
          const duplicateRows = mergedPreview
            .filter((inv) => nextDupIds.has(inv.id) || allDupKeys.has(normKey(inv)))
            .map((inv) => ({
              id: inv.id,
              clientId: inv.clientId ?? null,
              invoiceNumber: inv.invoiceNumber,
              supplier: inv.supplier,
              total: inv.total,
              markedDuplicate: nextDupIds.has(inv.id),
              newlyMarked: newlyMarked.some((n) => n.id === inv.id),
              source: page1Ids.has(inv.id) ? ('page1' as const) : ('loadMore' as const),
            }));
          console.warn('[LoadMoreDupDiag] duplicates after loadMore:', duplicateRows);
        }

        if (dedupedNew.length > 0) {
          setOlderInvoices((prev) => {
            const seen = new Set(prev.map((it) => it.id));
            const seenCids = new Set(
              prev
                .map((it) => (it.clientId ? String(it.clientId).trim() : ''))
                .filter(Boolean),
            );
            const nextAdd = dedupedNew.filter((it) => {
              if (seen.has(it.id)) return false;
              const cid = it.clientId ? String(it.clientId).trim() : '';
              if (cid && seenCids.has(cid)) return false;
              seen.add(it.id);
              if (cid) seenCids.add(cid);
              return true;
            });
            return [...prev, ...nextAdd];
          });
          setData((prev) => {
            if (!prev) return prev;
            const seen = new Set(prev.invoices.map((it) => it.id));
            const seenCids = new Set(
              prev.invoices
                .map((it) => (it.clientId ? String(it.clientId).trim() : ''))
                .filter(Boolean),
            );
            const merged = [
              ...prev.invoices,
              ...dedupedNew.filter((it) => {
                if (seen.has(it.id)) return false;
                const cid = it.clientId ? String(it.clientId).trim() : '';
                if (cid && seenCids.has(cid)) return false;
                seen.add(it.id);
                if (cid) seenCids.add(cid);
                return true;
              }),
            ];
            return { ...prev, invoices: merged };
          });
        }
      }
    } finally {
      setLoadingOlderInvoices(false);
    }
  };

  const filteredInvoices = useMemo(() => {
    if (!data?.invoices) return [];
    const q = debouncedSearchQuery.trim().toLowerCase();
    const parseDateMs = (raw: string) => {
      if (!raw || raw === '—') return 0;
      const parsed = Date.parse(raw);
      return Number.isNaN(parsed) ? 0 : parsed;
    };

    const filtered = resolvedInvoices.filter((inv) => {
      const normalizedStatus = getNormalizedInvoiceStatus(inv);
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'duplicates'
          ? duplicateInvoiceIds.has(inv.id)
          : normalizedStatus === statusFilter);
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        inv.supplier.toLowerCase().includes(q) ||
        inv.invoiceNumber.toLowerCase().includes(q)
      );
    });

    const dateMsById = new Map<string, number>();
    const addedMsById = new Map<string, number>();
    for (const inv of filtered) {
      const invDateMs = parseDateMs(inv.date);
      dateMsById.set(inv.id, invDateMs);
      const rawCreated =
        typeof inv.createdAtMs === 'number' && Number.isFinite(inv.createdAtMs) && inv.createdAtMs > 0
          ? inv.createdAtMs
          : 0;
      const fallbackAddedMs = rawCreated || parseDateMs(inv.scannedDate || '') || invDateMs;
      addedMsById.set(inv.id, fallbackAddedMs);
    }

    const sorted = [...filtered].sort((a, b) => {
      if (sortField === 'supplier') {
        const cmp = a.supplier.localeCompare(b.supplier, undefined, {
          sensitivity: 'base',
        });
        if (cmp !== 0) return sortDirection === 'asc' ? cmp : -cmp;
        return (dateMsById.get(b.id) ?? 0) - (dateMsById.get(a.id) ?? 0);
      }

      if (sortField === 'dateAdded') {
        const addedDiff = (addedMsById.get(a.id) ?? 0) - (addedMsById.get(b.id) ?? 0);
        if (addedDiff !== 0) return sortDirection === 'desc' ? -addedDiff : addedDiff;
        const dateDiff = (dateMsById.get(b.id) ?? 0) - (dateMsById.get(a.id) ?? 0);
        if (dateDiff !== 0) return dateDiff;
        return a.supplier.localeCompare(b.supplier, undefined, {
          sensitivity: 'base',
        });
      }

      const dateDiff = (dateMsById.get(a.id) ?? 0) - (dateMsById.get(b.id) ?? 0);
      if (dateDiff !== 0) return sortDirection === 'desc' ? -dateDiff : dateDiff;
      return a.supplier.localeCompare(b.supplier, undefined, {
        sensitivity: 'base',
      });
    });

    return sorted;
  }, [data?.invoices, resolvedInvoices, duplicateInvoiceIds, debouncedSearchQuery, statusFilter, sortField, sortDirection]);

  const priceAlertsByInvoiceId = useMemo(() => {
    return buildAllInvoicesPriceAlertMap(data?.invoices, lang);
  }, [data?.invoices, lang]);

  const handleDismissInvoiceAlert = async (
    inv: InvoiceRecord,
    alertType: 'priceHike' | 'priceCheck',
  ) => {
    const patch =
      alertType === 'priceHike'
        ? { priceHikeDismissed: true }
        : { priceCheckDismissed: true };
    setData((prev) =>
      prev
        ? {
          ...prev,
          invoices: prev.invoices.map((item) =>
            item.id === inv.id ? { ...item, ...patch } : item,
          ),
        }
        : prev,
    );
    try {
      await dismissInvoicePriceAlert(inv.id, alertType);
    } catch {
      setLedgerError(l.statusUpdateError);
    }
  };

  const kpiInvoices = useMemo(() => {
    const byId = new Map<string, InvoiceRecord>();
    for (const inv of resolvedInvoices) byId.set(inv.id, inv);
    for (const inv of openUnpaidInvoices) {
      if (!byId.has(inv.id)) byId.set(inv.id, inv);
    }
    return Array.from(byId.values());
  }, [resolvedInvoices, openUnpaidInvoices]);

  const ledgerMetrics = useMemo(() => {
    const allInvoices = kpiInvoices;
    const now = new Date();
    const todayStartMs = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    ).getTime();
    const sevenDaysEndMs = todayStartMs + 7 * 86400000 + (86400000 - 1);

    let overdueAmount = 0;
    let overdueCount = 0;
    let dueSoonAmount = 0;
    let dueSoonCount = 0;
    let unpaidCount = 0;
    let estimatedMinGrossProfit = 0;

    for (const inv of allInvoices) {
      const normalizedStatus = getNormalizedInvoiceStatus(inv);
      const amt = convertCurrency(
        Number(inv.total) || 0,
        inv.currency,
        settingsForm.currency,
        usdRates,
      );
      if (normalizedStatus === 'overdue') {
        overdueAmount += amt;
        overdueCount += 1;
      } else if (normalizedStatus !== 'paid') {
        const dueMs = resolveEffectiveDueDateMs(inv, supplierTermsByKey);
        if (dueMs !== null && dueMs >= todayStartMs && dueMs <= sevenDaysEndMs) {
          dueSoonAmount += amt;
          dueSoonCount += 1;
        }
      }
      if (normalizedStatus !== 'paid') {
        unpaidCount += 1;
      }

      const subtotalVal = convertCurrency(
        Number(inv.subtotal ?? Math.max(0, (Number(inv.total) || 0) - (Number(inv.taxAmount) || 0))) || 0,
        inv.currency,
        settingsForm.currency,
        usdRates,
      );
      estimatedMinGrossProfit += subtotalVal * (DEFAULT_MIN_MARKUP_PCT / 100);
    }

    if (storeStats) {
      return {
        totalSavedCount: Math.max(storeStats.totalInvoicesCount, allInvoices.length),
        unpaidCount: storeStats.unpaidCount,
        overdueAmount: storeStats.overdueTotal,
        overdueCount: storeStats.overdueCount,
        dueSoonAmount: storeStats.dueWithin7DaysTotal,
        dueSoonCount: storeStats.dueWithin7DaysCount,
        estimatedMinGrossProfit: storeStats.estimatedMinGrossProfit,
        minMarkupPct: storeStats.minMarkupPct || DEFAULT_MIN_MARKUP_PCT,
      };
    }

    return {
      totalSavedCount: allInvoices.length,
      unpaidCount,
      overdueAmount,
      overdueCount,
      dueSoonAmount,
      dueSoonCount,
      estimatedMinGrossProfit,
      minMarkupPct: DEFAULT_MIN_MARKUP_PCT,
    };
  }, [kpiInvoices, storeStats, supplierTermsByKey, settingsForm.currency, usdRates]);

  useEffect(() => {
    if (
      !user?.uid ||
      !storeStats ||
      recalculatingKpis ||
      autoBackfilledStatsRef.current === user.uid
    ) {
      return;
    }
    if (resolvedInvoices.length > storeStats.totalInvoicesCount) {
      autoBackfilledStatsRef.current = user.uid;
      const pct = Number(settingsForm.defaultMinMarkupPercent);
      void recalculateStoreStats(
        user.uid,
        Number.isFinite(pct) && pct >= 0 ? pct : DEFAULT_MIN_MARKUP_PCT,
      ).catch(() => {});
    }
  }, [
    user?.uid,
    storeStats,
    resolvedInvoices.length,
    recalculatingKpis,
    settingsForm.defaultMinMarkupPercent,
  ]);

  const handleRecalculateKpis = async () => {
    if (!user?.uid || recalculatingKpis) return;
    setRecalculatingKpis(true);
    try {
      const pct = Number(settingsForm.defaultMinMarkupPercent);
      const updated = await recalculateStoreStats(
        user.uid,
        Number.isFinite(pct) && pct >= 0 ? pct : DEFAULT_MIN_MARKUP_PCT,
      );
      setStoreStats(updated);
    } catch (err) {
      setLedgerError(
        err instanceof Error ? err.message : 'Failed to recalculate KPIs.',
      );
    } finally {
      setRecalculatingKpis(false);
    }
  };

  const toggleExpandInvoice = (id: string) => {
    setExpandedInvoiceIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const openConfirmPaidModal = (inv: InvoiceRecord) => {
    setConfirmPaidInvoice(inv);
    setConfirmPaidRef(normalizePaymentRef(inv.paymentConfirmationNumber) || '');
    setConfirmPaidError(null);
  };

  const handleConfirmPaidSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmPaidInvoice || savingConfirmPaid) return;
    const trimmedRef = normalizePaymentRef(confirmPaidRef) || '';
    if (!trimmedRef) {
      setConfirmPaidError('Please enter a Confirmation # / Payment Ref#.');
      return;
    }

    const target = confirmPaidInvoice;
    setSavingConfirmPaid(true);
    setConfirmPaidError(null);
    try {
      await updateInvoicePaidStatus(target.id, true, trimmedRef);
      setData((prev) =>
        prev
          ? {
            ...prev,
            invoices: prev.invoices.map((item) =>
              item.id === target.id
                ? { ...item, status: 'paid', paymentConfirmationNumber: trimmedRef }
                : item,
            ),
          }
          : prev,
      );
      setConfirmPaidInvoice(null);
      setConfirmPaidRef('');
    } catch {
      setConfirmPaidError(l.statusUpdateError);
    } finally {
      setSavingConfirmPaid(false);
    }
  };

  const openStatusModal = (inv: InvoiceRecord) => {
    setStatusModalInvoice(inv);
    setStatusModalTarget(inv.status);
    setStatusModalRef(normalizePaymentRef(inv.paymentConfirmationNumber) || '');
    setStatusModalError(null);
  };

  const handleStatusModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusModalInvoice || savingStatusModal) return;
    const target = statusModalInvoice;
    const nextPaid = statusModalTarget === 'paid';
    const trimmedRef = normalizePaymentRef(statusModalRef) || '';
    if (nextPaid && !trimmedRef) {
      setStatusModalError('Please enter a Confirmation # / Payment Ref#.');
      return;
    }

    setSavingStatusModal(true);
    setStatusModalError(null);
    try {
      await updateInvoicePaidStatus(target.id, nextPaid, nextPaid ? trimmedRef : null);
      setData((prev) =>
        prev
          ? {
            ...prev,
            invoices: prev.invoices.map((item) =>
              item.id === target.id
                ? {
                  ...item,
                  status: statusModalTarget,
                  paymentConfirmationNumber: nextPaid ? trimmedRef : undefined,
                }
                : item,
            ),
          }
          : prev,
      );
      setStatusModalInvoice(null);
    } catch {
      setStatusModalError(l.statusUpdateError);
    } finally {
      setSavingStatusModal(false);
    }
  };

  const handleTogglePaidStatus = async (inv: InvoiceRecord) => {
    if (togglingPaidIds[inv.id]) return;
    const prevStatus = inv.status;
    const nextPaid = prevStatus !== 'paid';
    if (nextPaid) {
      openConfirmPaidModal(inv);
      return;
    }

    const now = new Date();
    const todayStartMs = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    ).getTime();
    const nextStatus: InvoiceRecord['status'] = resolveEffectiveInvoiceStatus(
      { ...inv, status: 'due' },
      supplierTermsByKey,
      todayStartMs,
    );

    setLedgerError(null);
    setTogglingPaidIds((prev) => ({ ...prev, [inv.id]: true }));
    setData((prev) =>
      prev
        ? {
          ...prev,
          invoices: prev.invoices.map((item) =>
            item.id === inv.id ? { ...item, status: nextStatus } : item,
          ),
        }
        : prev,
    );

    try {
      await updateInvoicePaidStatus(inv.id, false, null);
    } catch {
      setData((prev) =>
        prev
          ? {
            ...prev,
            invoices: prev.invoices.map((item) =>
              item.id === inv.id ? { ...item, status: prevStatus } : item,
            ),
          }
          : prev,
      );
      setLedgerError(l.statusUpdateError);
    } finally {
      setTogglingPaidIds((prev) => {
        const next = { ...prev };
        delete next[inv.id];
        return next;
      });
    }
  };

  const handleInvoiceSaved = (updated: InvoiceRecord) => {
    setData((prev) =>
      prev
        ? {
          ...prev,
          invoices: prev.invoices.map((item) =>
            item.id === updated.id ? updated : item,
          ),
        }
        : prev,
    );
    setSelectedInvoice((prev) => (prev?.id === updated.id ? updated : prev));
  };

  const handleInvoiceCreated = (created: InvoiceRecord) => {
    setData((prev) => {
      if (!prev) return prev;
      const withoutDup = prev.invoices.filter((item) => item.id !== created.id);
      return {
        ...prev,
        invoices: [created, ...withoutDup],
      };
    });
  };

  const tier: PlanTier = normalizePlanTier(data?.tier ?? cachedTier);
  const activeLimits = TIER_LIMITS[tier];
  const maxStaffCodesForActiveTier = getMaxStaffCodesForTier(tier);
  const displayedStaffCodes = useMemo(
    () =>
      maxStaffCodesForActiveTier === 0
        ? []
        : normalizeStaffCodesForTier(
          data?.staffCodes ?? cachedStaffCodes,
          maxStaffCodesForActiveTier,
        ),
    [data?.staffCodes, cachedStaffCodes, maxStaffCodesForActiveTier],
  );
  const scanPct = data
    ? Math.min(100, Math.round((data.scanCount / Math.max(1, activeLimits.scanLimit)) * 100))
    : 0;

  return (
    <section className="min-h-[calc(100vh-72px)] bg-[#F8FAFC] py-10 sm:py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Portal Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-6">
          <div>
            <button
              type="button"
              onClick={onBackToLanding}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3B6E9C] transition-colors hover:text-[#2F5A82] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{c.backToHome}</span>
            </button>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl">
              {c.portalTitle}
            </h1>
          </div>
        </div>

        {/* Interactive Upload & Scan Invoice Card */}
        <div
          ref={setDropZoneEl}
          className={`mt-6 rounded-2xl border-2 border-dashed p-4 shadow-sm transition sm:p-5 ${isDragOver
            ? 'border-[#3B6E9C] bg-[#F0F9FF]'
            : 'border-[#CBD5E1] bg-white hover:border-[#3B6E9C]/60'
            }`}
        >
          <input
            ref={uploadInputRef}
            type="file"
            accept="image/*,application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              const selected = e.target.files?.[0];
              e.target.value = '';
              handleSelectedReceiptFile(selected);
            }}
          />
          <div
            className={`flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between ${isDragOver ? 'pointer-events-none' : ''
              }`}
          >
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#3B6E9C]/10 text-[#3B6E9C]">
                <Upload className="h-5 w-5" />
              </div>
              <div className="max-w-2xl">
                <h2 className="text-sm font-bold text-[#0F172A] sm:text-base">
                  {lang === 'zh'
                    ? '上传并扫描发票'
                    : 'Upload & Scan Invoice'}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#475569] sm:text-sm">
                  {lang === 'zh'
                    ? '拖放发票照片到此处或上传图片，自动提取发票信息并实时同步到账本与移动端。'
                    : 'Drag and drop an invoice photo here or upload an image to automatically extract invoice information and sync across web & mobile.'}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => uploadInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#3B6E9C] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#2F5A82] cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>
                      {lang === 'zh' ? '上传发票' : 'Upload Invoice'}
                    </span>
                  </button>
                  <span className="text-[11px] font-medium text-[#64748B]">
                    {lang === 'zh'
                      ? '支持 JPG、PNG、WebP、PDF'
                      : 'Supports JPG, PNG, WebP, PDF'}
                  </span>
                </div>
                {dropNotice && (
                  <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800">
                    {dropNotice}
                  </p>
                )}
              </div>
            </div>

            <div className="shrink-0 opacity-85">
              <StoreBadges
                lang={lang}
                appStoreUrl={appStoreUrl}
                googlePlayUrl={googlePlayUrl}
                onFallbackClick={() => { }}
              />
            </div>
          </div>
        </div>

        {loading && !data ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white/90 p-6 shadow-xs backdrop-blur-md">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
                <div className="h-5 w-48 animate-pulse rounded-md bg-slate-200" />
                <div className="flex items-center gap-2">
                  <div className="h-9 w-36 animate-pulse rounded-xl bg-slate-100" />
                  <div className="h-9 w-28 animate-pulse rounded-xl bg-slate-200" />
                </div>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3"
                  >
                    <div className="h-3 w-24 animate-pulse rounded bg-slate-200" />
                    <div className="mt-2 h-5 w-28 animate-pulse rounded bg-slate-200" />
                  </div>
                ))}
              </div>
              <div className="mt-4 space-y-2.5">
                {[0, 1, 2, 3, 4, 5].map((row) => (
                  <div
                    key={row}
                    className="h-11 w-full animate-pulse rounded-xl border border-[#F1F5F9] bg-[#F8FAFC]"
                  />
                ))}
              </div>
              <p className="mt-4 text-center text-xs font-medium text-[#64748B]">
                {c.loading}
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {suppliersMounted && (
              <div className={activePortalTab === 'suppliers' ? 'block' : 'hidden'}>
                <Suspense
                  fallback={
                    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-xs font-medium text-[#64748B]">
                      {c.loading}
                    </div>
                  }
                >
                  <SuppliersTab
                    uid={user.uid}
                    currency={settingsForm.currency}
                    usdRates={usdRates}
                    lang={lang}
                    invoices={resolvedInvoices}
                    savedSuppliers={data?.suppliers ?? []}
                    pausedRestockItems={data?.pausedRestockItems ?? {}}
                    dismissedPriceHikes={data?.dismissedPriceHikes ?? {}}
                    togglingPaidIds={togglingPaidIds}
                    onSuppliersChange={(nextSuppliers: SupplierProfileRecord[]) =>
                      setData((prev) =>
                        prev ? { ...prev, suppliers: nextSuppliers } : prev,
                      )
                    }
                    onPausedRestockChange={(nextPaused: Record<string, number>) =>
                      setData((prev) =>
                        prev ? { ...prev, pausedRestockItems: nextPaused } : prev,
                      )
                    }
                    onDismissedPriceHikesChange={(nextDismissed: Record<string, number>) =>
                      setData((prev) =>
                        prev ? { ...prev, dismissedPriceHikes: nextDismissed } : prev,
                      )
                    }
                    onTogglePaidStatus={handleTogglePaidStatus}
                    onEditInvoice={setEditingInvoice}
                    onViewInvoice={setSelectedInvoice}
                  />
                </Suspense>
              </div>
            )}

            <div className={activePortalTab === 'ledger' ? 'block' : 'hidden'}>
              <div className="rounded-2xl border border-[#E2E8F0] bg-white/90 p-6 shadow-xs backdrop-blur-md">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
                  <h2 className="text-base font-bold text-[#0F172A]">{c.ledgerTitle}</h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => uploadInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#3B6E9C] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#2F5A82] cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>
                        {lang === 'zh' ? '上传发票' : 'Upload Invoice'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        downloadPdfStatement(
                          filteredInvoices,
                          settingsForm.businessName,
                          settingsForm.currency,
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-2 text-xs font-bold text-[#3B6E9C] transition hover:bg-[#3B6E9C] hover:text-white cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{c.pdfBtn}</span>
                    </button>

                    <div ref={csvMenuRef} className="relative">
                      <button
                        type="button"
                        disabled={tier !== 'wholesale'}
                        aria-haspopup="menu"
                        aria-expanded={csvMenuOpen}
                        onClick={() => setCsvMenuOpen((prev) => !prev)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${tier === 'wholesale'
                          ? 'bg-[#0F172A] text-white hover:bg-[#1E293B] cursor-pointer'
                          : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#94A3B8] cursor-not-allowed'
                          }`}
                      >
                        {tier === 'wholesale' ? (
                          <FileSpreadsheet className="h-3.5 w-3.5" />
                        ) : (
                          <Lock className="h-3.5 w-3.5" />
                        )}
                        <span>{lang === 'zh' ? '导出 CSV' : 'Export CSV'}</span>
                        {tier === 'wholesale' ? (
                          <ChevronDown
                            className={`h-3.5 w-3.5 transition-transform duration-150 ${csvMenuOpen ? 'rotate-180' : ''}`}
                          />
                        ) : (
                          <span className="rounded bg-[#E2E8F0] px-1.5 py-0.2 text-[10px] text-[#475569]">
                            {c.csvWholesaleOnly}
                          </span>
                        )}
                      </button>

                      {csvMenuOpen && tier === 'wholesale' && (
                        <div
                          role="menu"
                          className="absolute right-0 top-full z-30 mt-1.5 w-72 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-xl"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setCsvMenuOpen(false);
                              exportQuickBooksCsv(
                                filteredInvoices,
                                settingsForm.businessName,
                                data?.suppliers ?? [],
                              );
                            }}
                            className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition hover:bg-[#EFF6FF] cursor-pointer"
                          >
                            <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" />
                            <div>
                              <p className="text-xs font-bold text-[#0F172A]">
                                {lang === 'zh'
                                  ? 'QuickBooks Online CSV'
                                  : 'QuickBooks Online CSV'}
                              </p>
                              <p className="mt-0.5 text-[11px] leading-snug text-[#64748B]">
                                {lang === 'zh'
                                  ? 'ISO 日期 (YYYY-MM-DD)、供应商、账单日、到期日与小计'
                                  : 'ISO dates (YYYY-MM-DD), Vendor, Bill Date, Due Date & Subtotal'}
                              </p>
                            </div>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setCsvMenuOpen(false);
                              exportInvoicesCsv(
                                filteredInvoices,
                                settingsForm.businessName,
                              );
                            }}
                            className="mt-0.5 flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition hover:bg-[#F8FAFC] cursor-pointer"
                          >
                            <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-[#3B6E9C]" />
                            <div>
                              <p className="text-xs font-bold text-[#0F172A]">
                                {lang === 'zh'
                                  ? '标准 CSV / Excel'
                                  : 'Standard CSV / Excel'}
                              </p>
                              <p className="mt-0.5 text-[11px] leading-snug text-[#64748B]">
                                {lang === 'zh'
                                  ? '包含日期、供应商与币种的通用对账表格'
                                  : 'General spreadsheet view with Date, Supplier & Currency'}
                              </p>
                            </div>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Ledger Payables Summary Strip */}
                <div className="mt-4 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    {lang === 'zh' ? '门店关键指标 (KPI)' : 'Store KPIs'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleRecalculateKpis()}
                    disabled={recalculatingKpis}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#475569] transition hover:border-[#3B6E9C]/50 hover:text-[#1E40AF] disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${recalculatingKpis ? 'animate-spin' : ''}`}
                    />
                    {recalculatingKpis
                      ? lang === 'zh'
                        ? '计算中…'
                        : 'Recalculating…'
                      : lang === 'zh'
                        ? '重新计算 KPI'
                        : 'Recalculate KPIs'}
                  </button>
                </div>
                <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('all');
                      setSearchQuery('');
                    }}
                    className={`rounded-xl border px-4 py-3 text-left transition ${statusFilter === 'all' && !searchQuery.trim()
                      ? 'border-[#CBD5E1] bg-[#F8FAFC]'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#3B6E9C]/60 cursor-pointer'
                      }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold text-[#64748B]">
                        {l.totalSavedInvoicesLabel}
                      </p>
                      {filteredInvoices.length !== ledgerMetrics.totalSavedCount && (
                        <span className="whitespace-nowrap rounded-full bg-[#E2E8F0]/80 px-2 py-0.5 text-[10px] font-bold text-[#475569] tabular-nums">
                          {l.showingFilteredSub
                            .replace('{shown}', String(filteredInvoices.length))
                            .replace('{total}', String(ledgerMetrics.totalSavedCount))}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 whitespace-nowrap font-mono text-base font-extrabold text-[#0F172A] tabular-nums">
                      {ledgerMetrics.totalSavedCount}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setStatusFilter((prev) =>
                        prev === 'overdue' ? 'all' : 'overdue',
                      );
                    }}
                    className={`rounded-xl border px-4 py-3 text-left transition cursor-pointer ${statusFilter === 'overdue'
                      ? 'border-rose-400 bg-rose-50 ring-2 ring-rose-200'
                      : 'border-rose-200/80 bg-rose-50/50 hover:border-rose-300'
                      }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold text-rose-700">
                        {l.overduePayablesLabel}
                      </p>
                      <span className="whitespace-nowrap rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700 tabular-nums">
                        {l.overdueInvoicesSub.replace(
                          '{count}',
                          String(ledgerMetrics.overdueCount),
                        )}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-nowrap font-mono text-base font-extrabold text-rose-900 tabular-nums">
                      {settingsForm.currency}{' '}
                      {ledgerMetrics.overdueAmount.toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setStatusFilter((prev) => (prev === 'due' ? 'all' : 'due'));
                    }}
                    className={`rounded-xl border px-4 py-3 text-left transition cursor-pointer ${statusFilter === 'due'
                      ? 'border-amber-400 bg-amber-50 ring-2 ring-amber-200'
                      : 'border-amber-200/80 bg-amber-50/50 hover:border-amber-300'
                      }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold text-amber-800">
                        {l.dueNext7DaysLabel}
                      </p>
                      <span className="whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 tabular-nums">
                        {l.upcomingInvoicesSub.replace(
                          '{count}',
                          String(ledgerMetrics.dueSoonCount),
                        )}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-nowrap font-mono text-base font-extrabold text-amber-950 tabular-nums">
                      {settingsForm.currency}{' '}
                      {ledgerMetrics.dueSoonAmount.toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </p>
                  </button>

                  <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 px-4 py-3 text-left">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold text-emerald-800">
                        {lang === 'zh' ? '预计最低毛利' : 'Est. Min Gross Profit'}
                      </p>
                      <span className="whitespace-nowrap rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 tabular-nums">
                        {ledgerMetrics.minMarkupPct}% {lang === 'zh' ? '加价率' : 'markup'}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-nowrap font-mono text-base font-extrabold text-emerald-950 tabular-nums">
                      {settingsForm.currency}{' '}
                      {ledgerMetrics.estimatedMinGrossProfit.toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </p>
                  </div>
                </div>

                {ledgerError && (
                  <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
                    {ledgerError}
                  </div>
                )}

                {/* Search & Filter Row */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={c.searchPlaceholder}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2 pl-9 pr-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {(['all', 'paid', 'due', 'overdue'] as const).map((status, idx) => (
                        <button
                          key={status}
                          type="button"
                          onClick={() => setStatusFilter(status)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${statusFilter === status
                            ? 'border-[#3B6E9C] bg-[#3B6E9C] text-white'
                            : 'border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A]'
                            }`}
                        >
                          {c.filters[idx]}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setStatusFilter('duplicates');
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${statusFilter === 'duplicates'
                          ? 'border-amber-500 bg-amber-500 text-white'
                          : duplicateInvoiceIds.size > 0
                            ? 'border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100'
                            : 'border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A]'
                          }`}
                      >
                        <span>{lang === 'zh' ? '重复发票' : 'Duplicates'}</span>
                        {duplicateInvoiceIds.size > 0 && (
                          <span
                            className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] tabular-nums ${statusFilter === 'duplicates'
                              ? 'bg-white/25 text-white'
                              : 'bg-amber-200/80 text-amber-900'
                              }`}
                          >
                            {duplicateInvoiceIds.size}
                          </span>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Invoices Table */}
                <div className="mt-4 w-full max-h-[70vh] overflow-x-auto overflow-y-auto rounded-xl border border-[#E2E8F0]/80 bg-white">
                  {filteredInvoices.length === 0 ? (
                    (data?.invoices?.length ?? 0) === 0 ? (
                      <p className="py-10 text-center text-sm text-[#64748B]">
                        {c.noInvoices}
                      </p>
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
                        <p className="text-sm font-semibold text-[#0F172A]">
                          {lang === 'zh'
                            ? '当前筛选条件下没有匹配的发票'
                            : 'No invoices match your active filters'}
                        </p>
                        <p className="text-xs text-[#64748B]">
                          {(() => {
                            const filterLabel =
                              statusFilter === 'duplicates'
                                ? lang === 'zh'
                                  ? '重复发票'
                                  : 'Duplicates'
                                : c.filters[
                                (['all', 'paid', 'due', 'overdue'] as const).indexOf(
                                  statusFilter,
                                )
                                ];
                            return lang === 'zh'
                              ? `状态：${filterLabel}${searchQuery.trim() ? ` · 搜索：“${searchQuery.trim()}”` : ''}`
                              : `Filter: ${filterLabel}${searchQuery.trim() ? ` · Search: "${searchQuery.trim()}"` : ''}`;
                          })()}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setStatusFilter('all');
                            setSearchQuery('');
                          }}
                          className="rounded-lg border border-[#3B6E9C]/30 bg-[#F0F9FF] px-3.5 py-1.5 text-xs font-bold text-[#3B6E9C] transition hover:bg-[#3B6E9C] hover:text-white cursor-pointer"
                        >
                          {lang === 'zh' ? '清除筛选' : 'Clear filters'}
                        </button>
                      </div>
                    )
                  ) : (
                    <table className="w-full min-w-[920px] table-auto text-left text-[11.5px]">
                      <thead>
                        <tr className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
                          <th
                            aria-sort={
                              sortField === 'date' || sortField === 'dateAdded'
                                ? sortDirection === 'asc'
                                  ? 'ascending'
                                  : 'descending'
                                : 'none'
                            }
                            className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] py-2.5 pl-3 pr-2 text-left whitespace-nowrap"
                          >
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  if (sortField === 'date') {
                                    setSortDirection((prev) =>
                                      prev === 'desc' ? 'asc' : 'desc',
                                    );
                                  } else {
                                    setSortField('date');
                                    setSortDirection('desc');
                                  }
                                }}
                                className={`inline-flex items-center gap-1 uppercase tracking-wider transition-colors cursor-pointer ${sortField === 'date'
                                  ? 'text-[#0F172A]'
                                  : 'text-[#64748B] hover:text-[#0F172A]'
                                  }`}
                              >
                                <span>{c.colDate}</span>
                                {sortField === 'date' && (
                                  <span
                                    className="text-[11px] font-bold text-[#3B6E9C]"
                                    aria-hidden="true"
                                  >
                                    {sortDirection === 'asc' ? '↑' : '↓'}
                                  </span>
                                )}
                              </button>
                              <span className="text-[#CBD5E1]" aria-hidden="true">
                                /
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  if (sortField === 'dateAdded') {
                                    setSortDirection((prev) =>
                                      prev === 'desc' ? 'asc' : 'desc',
                                    );
                                  } else {
                                    setSortField('dateAdded');
                                    setSortDirection('desc');
                                  }
                                }}
                                title={
                                  lang === 'zh'
                                    ? '按添加到系统的时间排序'
                                    : 'Sort by when the invoice was added to the system'
                                }
                                className={`inline-flex items-center gap-1 uppercase tracking-wider transition-colors cursor-pointer ${sortField === 'dateAdded'
                                  ? 'text-[#0F172A]'
                                  : 'text-[#64748B] hover:text-[#0F172A]'
                                  }`}
                              >
                                <span>{c.colDateAdded}</span>
                                {sortField === 'dateAdded' && (
                                  <span
                                    className="text-[11px] font-bold text-[#3B6E9C]"
                                    aria-hidden="true"
                                  >
                                    {sortDirection === 'asc' ? '↑' : '↓'}
                                  </span>
                                )}
                              </button>
                            </div>
                          </th>
                          <th
                            aria-sort={
                              sortField === 'supplier'
                                ? sortDirection === 'asc'
                                  ? 'ascending'
                                  : 'descending'
                                : 'none'
                            }
                            className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] py-2.5 px-2 text-left whitespace-nowrap"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (sortField === 'supplier') {
                                  setSortDirection((prev) =>
                                    prev === 'asc' ? 'desc' : 'asc',
                                  );
                                } else {
                                  setSortField('supplier');
                                  setSortDirection('asc');
                                }
                              }}
                              className={`inline-flex items-center gap-1 uppercase tracking-wider transition-colors cursor-pointer ${sortField === 'supplier'
                                ? 'text-[#0F172A]'
                                : 'text-[#64748B] hover:text-[#0F172A]'
                                }`}
                            >
                              <span>{c.colSupplier}</span>
                              {sortField === 'supplier' && (
                                <span
                                  className="text-[11px] font-bold text-[#3B6E9C]"
                                  aria-hidden="true"
                                >
                                  {sortDirection === 'asc' ? '↑' : '↓'}
                                </span>
                              )}
                            </button>
                          </th>
                          <th className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] py-2.5 px-2 text-left whitespace-nowrap">
                            {c.colInvoice}
                          </th>
                          <th className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] py-2.5 px-2 text-left whitespace-nowrap">
                            {c.colStatus}
                          </th>
                          <th className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] py-2.5 px-2 text-left whitespace-nowrap">
                            {c.colPaymentRef}
                          </th>
                          <th className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] py-2.5 px-2 text-left whitespace-nowrap">
                            {c.colScannedBy}
                          </th>
                          <th className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] py-2.5 px-2 text-left whitespace-nowrap">
                            {c.colTotal}
                          </th>
                          <th
                            className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] py-2.5 px-1.5 text-left"
                            aria-label={c.colEdit}
                          />
                          <th
                            className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] py-2.5 px-1.5 text-left"
                            aria-label={c.colViewInvoice}
                          />
                          <th className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] py-2.5 pl-1.5 pr-3 text-left whitespace-nowrap">
                            {c.colItems}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {filteredInvoices.map((inv) => {
                          const isExpanded = Boolean(expandedInvoiceIds[inv.id]);
                          const isToggling = Boolean(togglingPaidIds[inv.id]);
                          const isDuplicate = duplicateInvoiceIds.has(inv.id);
                          const isRemovingDup = Boolean(removingDuplicateIds[inv.id]);
                          const rowAlerts = priceAlertsByInvoiceId.get(inv.id);
                          return (
                            <Fragment key={inv.id}>
                              <tr
                                onClick={() => openInvoiceDetailModal(inv)}
                                className={`cursor-pointer transition-colors ${isDuplicate
                                  ? 'bg-amber-50/60 hover:bg-amber-50'
                                  : 'hover:bg-[#F8FAFC]'
                                  }`}
                              >
                                <td className="py-2.5 pl-3 pr-2 text-left font-mono text-[#64748B] tabular-nums whitespace-nowrap">
                                  {formatDisplayDate(inv.date)}
                                </td>
                                <td className="py-2.5 px-2 text-left font-semibold text-[#0F172A]">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span>{inv.supplier}</span>
                                    {isDuplicate && (
                                      <span className="inline-flex items-center whitespace-nowrap rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                        {lang === 'zh' ? '重复' : 'Duplicate'}
                                      </span>
                                    )}
                                    {(inv.hasCreditNote || (inv.creditAmount ?? 0) > 0) && (
                                      <span className="inline-flex items-center whitespace-nowrap rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-700 tabular-nums">
                                        {lang === 'zh' ? '贷项通知单' : 'Credit Note'}
                                        {(inv.creditAmount ?? 0) > 0
                                          ? ` · -${settingsForm.currency} ${convertCurrency(
                                            inv.creditAmount || 0,
                                            inv.currency,
                                            settingsForm.currency,
                                            usdRates,
                                          ).toLocaleString('en-US', {
                                            minimumFractionDigits: 2,
                                            maximumFractionDigits: 2,
                                          })}`
                                          : ''}
                                      </span>
                                    )}
                                    {rowAlerts && rowAlerts.priceHikeCount > 0 && (
                                      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 tabular-nums">
                                        <span>
                                          ▲ +{rowAlerts.maxHikePercent}%
                                          {rowAlerts.priceHikeCount > 1
                                            ? ` (${rowAlerts.priceHikeCount})`
                                            : ''}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            void handleDismissInvoiceAlert(inv, 'priceHike');
                                          }}
                                          title={lang === 'zh' ? '忽略涨价提醒' : 'Dismiss price hike alert'}
                                          aria-label="Dismiss price hike alert"
                                          className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-rose-600 transition hover:bg-rose-200/70 hover:text-rose-900 cursor-pointer"
                                        >
                                          <X className="h-2.5 w-2.5" />
                                        </button>
                                      </span>
                                    )}
                                    {rowAlerts && rowAlerts.priceCheckCount > 0 && (
                                      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 tabular-nums">
                                        <span>
                                          {lang === 'zh' ? '⚠️ 核对单价' : '⚠️ Check price'}
                                          {rowAlerts.priceCheckCount > 1
                                            ? ` (${rowAlerts.priceCheckCount})`
                                            : ''}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            void handleDismissInvoiceAlert(inv, 'priceCheck');
                                          }}
                                          title={lang === 'zh' ? '忽略核对提醒' : 'Dismiss price check alert'}
                                          aria-label="Dismiss price check alert"
                                          className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-amber-700 transition hover:bg-amber-200/70 hover:text-amber-950 cursor-pointer"
                                        >
                                          <X className="h-2.5 w-2.5" />
                                        </button>
                                      </span>
                                    )}
                                    {isDuplicate && (
                                      <button
                                        type="button"
                                        disabled={isRemovingDup}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          void handleRemoveDuplicate(inv);
                                        }}
                                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-rose-200 bg-white px-2 py-0.5 text-[10px] font-bold text-rose-700 transition hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                                      >
                                        <Trash2 className="h-2.5 w-2.5 shrink-0" />
                                        <span>
                                          {isRemovingDup
                                            ? lang === 'zh'
                                              ? '删除中...'
                                              : 'Removing...'
                                            : lang === 'zh'
                                              ? '删除重复'
                                              : 'Remove Duplicate'}
                                        </span>
                                      </button>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2.5 px-2 text-left font-mono text-[#475569]">
                                  <span>{inv.invoiceNumber}</span>
                                  {inv.isDuplicate && (
                                    <span className="ml-2 inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                      {lang === 'zh' ? '重复' : 'Duplicate'}
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-2 text-left">
                                  <div className="flex items-center gap-1.5">
                                    {inv.status === 'paid' ? (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openStatusModal(inv);
                                        }}
                                        title="Click to update payment status or Payment Ref#"
                                        className="inline-flex min-w-[58px] items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-center text-[10px] font-bold text-emerald-700 transition hover:border-emerald-300 hover:bg-emerald-100 cursor-pointer"
                                      >
                                        {c.statusLabels[inv.status]}
                                      </button>
                                    ) : (
                                      <>
                                        <span
                                          className={`inline-flex min-w-[58px] items-center justify-center rounded-full border px-2 py-0.5 text-center text-[10px] font-bold ${inv.status === 'due'
                                            ? 'border-amber-200 bg-amber-50 text-amber-700'
                                            : 'border-rose-200 bg-rose-50 text-rose-700'
                                            }`}
                                        >
                                          {c.statusLabels[inv.status]}
                                        </span>
                                        <button
                                          type="button"
                                          disabled={isToggling}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            openConfirmPaidModal(inv);
                                          }}
                                          className="inline-flex h-6.5 items-center justify-center rounded-md border border-emerald-200 bg-white px-2 text-[10px] font-semibold whitespace-nowrap text-emerald-700 transition hover:bg-emerald-50 cursor-pointer disabled:opacity-50"
                                        >
                                          {l.markPaidBtn}
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2.5 px-2 text-left font-mono text-[#475569] tabular-nums whitespace-nowrap">
                                  <span className="inline-block max-w-[96px] truncate align-bottom">
                                    {normalizePaymentRef(inv.paymentConfirmationNumber) || '—'}
                                  </span>
                                </td>
                                <td className="py-2.5 px-2 text-left text-[11px] font-medium text-[#475569] whitespace-nowrap">
                                  <span className="inline-block max-w-[110px] truncate align-bottom">
                                    {inv.scannedByActor?.trim() || '—'}
                                  </span>
                                </td>
                                <td className="py-2.5 px-2 text-left font-mono font-bold text-[#0F172A] tabular-nums whitespace-nowrap">
                                  {settingsForm.currency}{' '}
                                  {convertCurrency(
                                    inv.total,
                                    inv.currency,
                                    settingsForm.currency,
                                    usdRates,
                                  ).toLocaleString('en-US', {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2,
                                  })}
                                </td>
                                <td className="py-2.5 px-1.5 text-left whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openInvoiceEditModal(inv);
                                      }}
                                      aria-label={l.editBtn}
                                      title={l.editBtn}
                                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition hover:border-[#0F172A] hover:text-[#0F172A] cursor-pointer"
                                    >
                                      <Pencil className="h-3.5 w-3.5 shrink-0" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setDeletingInvoice(inv);
                                      }}
                                      aria-label={lang === 'zh' ? '删除发票' : 'Delete invoice'}
                                      title={lang === 'zh' ? '删除发票' : 'Delete invoice'}
                                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5 shrink-0" />
                                    </button>
                                  </div>
                                </td>
                                <td className="py-2.5 px-1.5 text-left whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openInvoiceDetailModal(inv);
                                    }}
                                    className="inline-flex h-7 shrink-0 items-center justify-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2 text-[11px] font-semibold text-[#3B6E9C] whitespace-nowrap transition hover:border-[#3B6E9C] hover:bg-[#F0F9FF] cursor-pointer"
                                  >
                                    <Eye className="h-3 w-3 shrink-0" />
                                    <span>{c.viewInvoiceBtn}</span>
                                  </button>
                                </td>
                                <td className="py-2.5 pl-1.5 pr-3 text-left whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleExpandInvoice(inv.id);
                                    }}
                                    aria-expanded={isExpanded}
                                    aria-label={`${l.itemsCountLabel} (${inv.items.length})`}
                                    className={`inline-flex h-7 min-w-[46px] shrink-0 items-center justify-between gap-1 rounded-lg border px-2 text-[11px] font-semibold whitespace-nowrap transition cursor-pointer ${isExpanded
                                      ? 'border-[#3B6E9C] bg-[#F0F9FF] text-[#3B6E9C]'
                                      : 'border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#3B6E9C] hover:text-[#3B6E9C]'
                                      }`}
                                  >
                                    <span className="font-mono tabular-nums">
                                      {inv.items.length}
                                    </span>
                                    <ChevronDown
                                      className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''
                                        }`}
                                    />
                                  </button>
                                </td>
                              </tr>

                              {isExpanded && (
                                <tr className="bg-[#F8FAFC]/80">
                                  <td colSpan={10} className="px-4 py-3">
                                    {inv.items.length === 0 ? (
                                      <p className="py-2 text-center text-xs text-[#64748B]">
                                        {l.noLineItems}
                                      </p>
                                    ) : (
                                      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
                                        <table className="w-full text-left text-xs">
                                          <thead className="bg-[#F8FAFC] text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
                                            <tr className="border-b border-[#E2E8F0]">
                                              <th className="px-3 py-2 text-left">{l.colDescription}</th>
                                              <th className="px-3 py-2 text-left">{l.colQty}</th>
                                              <th className="px-3 py-2 text-left">{l.colUnitPrice}</th>
                                              <th className="px-3 py-2 text-left">{l.colLineTotal}</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-[#F1F5F9]">
                                            {(() => {
                                              const itemHistoryByKey =
                                                buildSupplierItemHistoryMap(
                                                  inv,
                                                  data?.invoices,
                                                );
                                              return inv.items.map((item, idx) => {
                                                const primaryName =
                                                  lang === 'zh'
                                                    ? item.nameZh || item.nameEn
                                                    : item.nameEn || item.nameZh;
                                                const normKey = getItemNormKey(item);
                                                const historyEntry = normKey
                                                  ? itemHistoryByKey.get(normKey)
                                                  : undefined;
                                                const checkDetails =
                                                  getLineItemCheckDetails({
                                                    item,
                                                    currency: inv.currency,
                                                    historyEntry,
                                                    lang,
                                                  });
                                                const hikePct = getItemPriceHikePercent(
                                                  item,
                                                  historyEntry,
                                                );
                                                const showCheck = !inv.priceCheckDismissed && checkDetails.flagged;
                                                const showHike = !inv.priceHikeDismissed && hikePct > 0;
                                                return (
                                                  <tr
                                                    key={`${inv.id}-item-${idx}`}
                                                    className={
                                                      showCheck || showHike
                                                        ? 'bg-amber-50/50'
                                                        : undefined
                                                    }
                                                  >
                                                    <td className="px-3 py-2 font-medium text-[#0F172A]">
                                                      <div className="flex flex-wrap items-center gap-2">
                                                        <span>{primaryName}</span>
                                                        {item.itemCode && (
                                                          <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10px] text-[#64748B]">
                                                            {item.itemCode}
                                                          </span>
                                                        )}
                                                        {showHike && (
                                                          <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-700">
                                                            ▲ +{hikePct}%
                                                          </span>
                                                        )}
                                                        {showCheck && (
                                                          <CheckPriceBadge
                                                            reasons={checkDetails.reasons}
                                                            lang={lang}
                                                          />
                                                        )}
                                                      </div>
                                                    </td>
                                                    <td className="px-3 py-2 text-right font-mono text-[#64748B] tabular-nums">
                                                      {item.quantity}
                                                    </td>
                                                    <td className="px-3 py-2 text-right font-mono text-[#64748B] tabular-nums">
                                                      {settingsForm.currency}{' '}
                                                      {convertCurrency(
                                                        item.unitPrice,
                                                        inv.currency,
                                                        settingsForm.currency,
                                                        usdRates,
                                                      ).toLocaleString('en-US', {
                                                        minimumFractionDigits: 2,
                                                        maximumFractionDigits: 2,
                                                      })}
                                                    </td>
                                                    <td className="px-3 py-2 text-right font-mono font-bold text-[#0F172A] tabular-nums">
                                                      {settingsForm.currency}{' '}
                                                      {convertCurrency(
                                                        item.totalPrice,
                                                        inv.currency,
                                                        settingsForm.currency,
                                                        usdRates,
                                                      ).toLocaleString('en-US', {
                                                        minimumFractionDigits: 2,
                                                        maximumFractionDigits: 2,
                                                      })}
                                                    </td>
                                                  </tr>
                                                );
                                              });
                                            })()}
                                          </tbody>
                                        </table>
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
                {hasMoreOlderInvoices && (
                  <div className="mt-3 flex justify-center">
                    <button
                      type="button"
                      disabled={loadingOlderInvoices}
                      onClick={() => void handleLoadOlderInvoices()}
                      className="inline-flex items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#3B6E9C] shadow-2xs transition hover:border-[#3B6E9C] hover:bg-[#F0F9FF] cursor-pointer disabled:opacity-50"
                    >
                      {loadingOlderInvoices && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      <span>
                        {loadingOlderInvoices
                          ? lang === 'zh'
                            ? '正在加载更多发票…'
                            : 'Loading older invoices…'
                          : lang === 'zh'
                            ? '加载更多历史发票 (25)'
                            : 'Load Older Invoices (25)'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Profile & Account Modal */}
      {profileModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="profile-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseProfileModal();
          }}
        >
          <div
            className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-white px-6 py-4">
              <div className="flex items-center gap-2.5">
                <Store className="h-5 w-5 text-[#3B6E9C]" />
                <div>
                  <h3 id="profile-modal-title" className="text-base font-bold text-[#0F172A]">
                    {settingsForm.businessName || c.profileModalTitle}
                  </h3>
                  <p className="text-xs text-[#64748B]">{settingsForm.businessEmail || user.email}</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 font-mono text-[11px] font-semibold text-[#475569]">
                  {l.exchangeRateLabel}: {formatExchangeRatePill(settingsForm.currency, usdRates)}
                </span>
                <button
                  type="button"
                  onClick={onCloseProfileModal}
                  aria-label="Close"
                  className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto p-6">
              <div className="grid gap-6 lg:grid-cols-12">
                {/* 1. Store Profile & Sync Settings */}
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs lg:col-span-7">
                  <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
                    <div className="flex items-center gap-2.5">
                      <Store className="h-5 w-5 text-[#3B6E9C]" />
                      <h2 className="text-base font-bold text-[#0F172A]">{c.profileTitle}</h2>
                    </div>
                    {settingsSaved && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                        <Check className="h-3 w-3" />
                        {c.savedBadge}
                      </span>
                    )}
                  </div>

                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-[#475569]">
                        {c.storeNameLabel}
                      </label>
                      <input
                        type="text"
                        value={settingsForm.businessName}
                        onChange={(e) =>
                          setSettingsForm((p) => ({ ...p, businessName: e.target.value }))
                        }
                        className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#475569]">
                        {c.emailLabel}
                      </label>
                      <input
                        type="email"
                        value={settingsForm.businessEmail}
                        onChange={(e) =>
                          setSettingsForm((p) => ({ ...p, businessEmail: e.target.value }))
                        }
                        className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div className="grid items-end gap-3 sm:col-span-2 sm:grid-cols-3">
                      <div>
                        <label className="block whitespace-nowrap text-xs font-semibold text-[#475569]">
                          {c.currencyLabel}
                        </label>
                        <select
                          value={settingsForm.currency}
                          onChange={(e) =>
                            setSettingsForm((p) => ({ ...p, currency: e.target.value }))
                          }
                          className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm font-semibold text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                        >
                          {CURRENCIES.map((cur) => (
                            <option key={cur} value={cur}>
                              {cur}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block whitespace-nowrap text-xs font-semibold text-[#475569]">
                          {c.taxRateLabel}
                        </label>
                        <input
                          type="text"
                          value={settingsForm.defaultTaxRate}
                          onChange={(e) =>
                            setSettingsForm((p) => ({
                              ...p,
                              defaultTaxRate: e.target.value,
                            }))
                          }
                          className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-sm text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block whitespace-nowrap text-xs font-semibold text-[#475569]">
                          {c.languageLabel}
                        </label>
                        <select
                          value={settingsForm.language}
                          onChange={(e) =>
                            setSettingsForm((p) => ({
                              ...p,
                              language: e.target.value === 'zh' ? 'zh' : 'en',
                            }))
                          }
                          className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                        >
                          <option value="en">EN</option>
                          <option value="zh">简体中文</option>
                        </select>
                      </div>
                    </div>

                    <div className="sm:col-span-2 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <label className="block text-xs font-semibold text-[#0F172A]">
                            {lang === 'zh'
                              ? '默认最低加价率 (%)'
                              : 'Default Minimum Markup (%)'}
                          </label>
                          <p className="mt-0.5 text-[11px] text-[#475569]">
                            {(() => {
                              const pct = Math.max(
                                0,
                                Number(settingsForm.defaultMinMarkupPercent) || 0,
                              );
                              const projected = Math.round(10000 * (pct / 100));
                              return lang === 'zh'
                                ? `按 ${pct}% 加价率计算，每张 ${settingsForm.currency} 10,000 税前发票预计产生 ${settingsForm.currency} ${projected.toLocaleString('en-US')} 最低毛利。`
                                : `At ${pct}% markup, a ${settingsForm.currency} 10,000 pre-tax invoice projects ${settingsForm.currency} ${projected.toLocaleString('en-US')} minimum gross profit.`;
                            })()}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <input
                            type="number"
                            min={0}
                            step="0.5"
                            value={settingsForm.defaultMinMarkupPercent}
                            onChange={(e) =>
                              setSettingsForm((p) => ({
                                ...p,
                                defaultMinMarkupPercent: e.target.value,
                              }))
                            }
                            className="h-9 w-24 rounded-lg border border-emerald-300 bg-white px-2.5 text-right font-mono text-sm font-bold text-[#0F172A] focus:border-emerald-500 focus:outline-none"
                          />
                          <span className="text-xs font-bold text-emerald-800">%</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex justify-end">
                    <button
                      type="button"
                      onClick={handleSaveSettings}
                      disabled={savingSettings}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#3B6E9C] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#2F5A82] cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{c.saveSettingsBtn}</span>
                    </button>
                  </div>
                </div>

                {/* 2. Plan & Usage */}
                <div className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs lg:col-span-5">
                  <div>
                    <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
                      <h2 className="text-base font-bold text-[#0F172A]">{c.planTitle}</h2>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${tier === 'wholesale'
                          ? 'bg-[#0F172A] text-white'
                          : tier === 'pro'
                            ? 'bg-[#3B6E9C] text-white'
                            : 'bg-[#F1F5F9] text-[#334155]'
                          }`}
                      >
                        {c.tierNames[tier]}
                      </span>
                    </div>

                    <div className="mt-5">
                      <div className="flex items-baseline justify-between text-xs">
                        <span className="font-semibold text-[#475569]">
                          {c.scansThisMonth}
                        </span>
                        <span className="font-mono font-bold text-[#0F172A] tabular-nums">
                          {data?.scanCount ?? 0} / {activeLimits.scanLimit}
                        </span>
                      </div>
                      <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                        <div
                          className="h-full rounded-full bg-[#3B6E9C] transition-all duration-300"
                          style={{ width: `${scanPct}%` }}
                        />
                      </div>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={cleaningLegacyImages}
                          onClick={async () => {
                            if (cleaningLegacyImages) return;
                            setCleaningLegacyImages(true);
                            setCleanupNotice(null);
                            try {
                              const res = await cleanupLegacyImageDataUrls(user.uid);
                              setCleanupNotice(
                                lang === 'zh'
                                  ? `已检查 ${res.scanned} 条记录，清理 ${res.cleaned} 条冗余图片数据。`
                                  : `Scanned ${res.scanned} receipts, cleared ${res.cleaned} legacy base64 payloads.`,
                              );
                            } catch {
                              setCleanupNotice(
                                lang === 'zh'
                                  ? '清理失败，请稍后重试。'
                                  : 'Cleanup failed. Please try again.',
                              );
                            } finally {
                              setCleaningLegacyImages(false);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#475569] transition hover:border-[#3B6E9C] hover:text-[#3B6E9C] cursor-pointer disabled:opacity-50"
                        >
                          {cleaningLegacyImages && (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          )}
                          <span>
                            {lang === 'zh'
                              ? '优化已同步发票存储'
                              : 'Optimize Synced Receipts'}
                          </span>
                        </button>
                        {cleanupNotice && (
                          <span className="text-[11px] font-medium text-emerald-700">
                            {cleanupNotice}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 grid grid-cols-2 gap-3">
                      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                        <p className="text-[11px] font-medium text-[#64748B]">
                          {c.devicesAllowed}
                        </p>
                        <p className="mt-1 font-mono text-lg font-extrabold text-[#0F172A] tabular-nums">
                          {activeLimits.maxTotalDevices}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                        <div className="flex items-center gap-1.5">
                          <p className="text-[11px] font-medium text-[#64748B]">
                            {c.staffCodesAllowed}
                          </p>
                          {isUpdatingStaffCodes && (
                            <Loader2
                              className="h-3 w-3 animate-spin text-[#3B6E9C]"
                              aria-label="Updating staff access codes"
                            />
                          )}
                        </div>
                        <p className="mt-1 font-mono text-lg font-extrabold text-[#0F172A] tabular-nums">
                          {activeLimits.maxStaffCodes}
                        </p>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPricingModalOpen(true)}
                    className={`mt-6 w-full rounded-xl px-4 py-2.5 text-xs font-bold shadow-xs transition cursor-pointer ${tier === 'wholesale'
                      ? 'border border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#3B6E9C] hover:text-[#3B6E9C]'
                      : 'bg-[#C88A2B] text-white hover:bg-[#B4771E]'
                      }`}
                  >
                    {tier === 'wholesale' ? c.managePlanBtn : c.upgradeBtn}
                  </button>
                </div>
              </div>

              {/* 3. Staff Access Management */}
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <KeyRound className="h-5 w-5 text-[#3B6E9C]" />
                      <h2 className="text-base font-bold text-[#0F172A]">{c.staffTitle}</h2>
                      {isUpdatingStaffCodes && (
                        <Loader2
                          className="h-4 w-4 animate-spin text-[#3B6E9C]"
                          aria-label="Updating staff access codes"
                        />
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[#64748B]">{c.staffSub}</p>
                  </div>
                </div>

                {staffCodeError && (
                  <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
                    {staffCodeError}
                  </div>
                )}

                {activeLimits.maxStaffCodes === 0 ? (
                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
                    <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" />
                    <span>{c.starterStaffNote}</span>
                  </div>
                ) : displayedStaffCodes.length === 0 ? (
                  <p className="mt-4 text-sm text-[#64748B]">{c.noStaffCodes}</p>
                ) : (
                  <div className="mt-4 divide-y divide-[#E2E8F0]">
                    {displayedStaffCodes.map((sc) => (
                      <div
                        key={sc.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div className="flex items-center gap-3">
                          <span className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 font-mono text-xs font-bold text-[#0F172A]">
                            {sc.code}
                          </span>
                          {editingStaffCodeId === sc.code ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={editingStaffCodeLabel}
                                onChange={(e) => setEditingStaffCodeLabel(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleSaveStaffCodeLabel(sc);
                                  } else if (e.key === 'Escape') {
                                    setEditingStaffCodeId(null);
                                    setEditingStaffCodeLabel('');
                                  }
                                }}
                                placeholder={lang === 'zh' ? '例如：收银台 iPad' : 'e.g. Cashier iPad'}
                                autoFocus
                                maxLength={64}
                                className="h-7 w-40 rounded-md border border-[#CBD5E1] bg-white px-2 text-xs text-[#0F172A] focus:border-[#3B6E9C] focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={savingStaffCodeLabel}
                                onClick={() => handleSaveStaffCodeLabel(sc)}
                                className="rounded-md bg-[#1C608C] px-2 py-1 text-[11px] font-bold text-white hover:bg-[#164d70] cursor-pointer disabled:opacity-50"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                disabled={savingStaffCodeLabel}
                                onClick={() => {
                                  setEditingStaffCodeId(null);
                                  setEditingStaffCodeLabel('');
                                }}
                                className="rounded-md border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-semibold text-[#64748B] hover:bg-[#F8FAFC] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingStaffCodeId(sc.code);
                                setEditingStaffCodeLabel(
                                  sc.label && !/^dev-/i.test(sc.label) ? sc.label : '',
                                );
                              }}
                              title="Click to rename label"
                              className="group inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs font-medium text-[#475569] transition hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                            >
                              <span>{formatStaffDeviceLabel(sc)}</span>
                              <span className="text-[10px] text-[#94A3B8] opacity-0 transition group-hover:opacity-100">
                                Edit
                              </span>
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${sc.status === 'claimed'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : sc.status === 'revoked'
                                ? 'border-rose-200 bg-rose-50 text-rose-700'
                                : 'border-[#BAE6FD] bg-[#F0F9FF] text-[#3B6E9C]'
                              }`}
                          >
                            {sc.status === 'claimed'
                              ? c.statusClaimed
                              : sc.status === 'revoked'
                                ? c.statusRevoked
                                : c.statusActive}
                          </span>
                          {sc.status !== 'revoked' && (
                            <button
                              type="button"
                              disabled={isUpdatingStaffCodes}
                              onClick={() => handleRevokeCode(sc)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 transition hover:bg-rose-100 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>{c.revokeBtn}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end border-t border-[#E2E8F0] bg-white px-6 py-4">
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{c.signOutBtn}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmPaidInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingConfirmPaid) {
              setConfirmPaidInvoice(null);
            }
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#0F172A]">
                  {lang === 'zh' ? '确认付款' : 'Confirm Payment'}
                </h3>
                <p className="mt-1 text-xs text-[#64748B]">
                  {confirmPaidInvoice.supplier} · #{confirmPaidInvoice.invoiceNumber}
                </p>
              </div>
              <button
                type="button"
                disabled={savingConfirmPaid}
                onClick={() => setConfirmPaidInvoice(null)}
                className="rounded-lg p-1.5 text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 flex items-center justify-between text-xs">
              <span className="font-semibold text-[#64748B]">
                {lang === 'zh' ? '应付总额' : 'Total Amount'}
              </span>
              <span className="font-mono font-bold text-[#0F172A] tabular-nums">
                {settingsForm.currency}{' '}
                {convertCurrency(
                  confirmPaidInvoice.total,
                  confirmPaidInvoice.currency,
                  settingsForm.currency,
                  usdRates,
                ).toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>

            <form onSubmit={handleConfirmPaidSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#0F172A]">
                  {lang === 'zh' ? '确认号 / 付款参考号' : 'Confirmation # / Payment Ref#'}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  autoFocus
                  value={confirmPaidRef}
                  onChange={(e) => {
                    setConfirmPaidRef(e.target.value);
                    if (confirmPaidError) setConfirmPaidError(null);
                  }}
                  placeholder={
                    lang === 'zh'
                      ? '例如 TXN-88412 或支票号 #1042'
                      : 'e.g. TXN-88412 or Check #1042'
                  }
                  className="mt-1.5 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#059669] focus:outline-none"
                />
                {confirmPaidError && (
                  <p className="mt-1.5 text-xs font-semibold text-rose-600">
                    {confirmPaidError}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={savingConfirmPaid}
                  onClick={() => setConfirmPaidInvoice(null)}
                  className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#475569] transition hover:bg-[#F8FAFC] cursor-pointer"
                >
                  {lang === 'zh' ? '取消' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={savingConfirmPaid}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                >
                  {savingConfirmPaid
                    ? lang === 'zh'
                      ? '保存中…'
                      : 'Saving...'
                    : lang === 'zh'
                      ? '确认已付'
                      : 'Confirm Paid'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {statusModalInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingStatusModal) {
              setStatusModalInvoice(null);
            }
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#0F172A]">
                  {lang === 'zh' ? '更新付款状态' : 'Update Payment Status'}
                </h3>
                <p className="mt-1 text-xs text-[#64748B]">
                  {statusModalInvoice.supplier} · #{statusModalInvoice.invoiceNumber}
                </p>
              </div>
              <button
                type="button"
                disabled={savingStatusModal}
                onClick={() => setStatusModalInvoice(null)}
                className="rounded-lg p-1.5 text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleStatusModalSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#0F172A]">
                  {lang === 'zh' ? '状态' : 'Status'}
                </label>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {(['paid', 'due', 'overdue'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        setStatusModalTarget(opt);
                        if (statusModalError) setStatusModalError(null);
                      }}
                      className={`rounded-xl border px-3 py-2 text-xs font-bold capitalize transition cursor-pointer ${statusModalTarget === opt
                        ? opt === 'paid'
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                          : opt === 'due'
                            ? 'border-amber-500 bg-amber-50 text-amber-700'
                            : 'border-rose-500 bg-rose-50 text-rose-700'
                        : 'border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A]'
                        }`}
                    >
                      {c.statusLabels[opt]}
                    </button>
                  ))}
                </div>
              </div>

              {statusModalTarget === 'paid' ? (
                <div>
                  <label className="block text-xs font-bold text-[#0F172A]">
                    {lang === 'zh' ? '确认号 / 付款参考号' : 'Confirmation # / Payment Ref#'}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={statusModalRef}
                    onChange={(e) => {
                      setStatusModalRef(e.target.value);
                      if (statusModalError) setStatusModalError(null);
                    }}
                    placeholder={
                      lang === 'zh'
                        ? '例如 TXN-88412 或支票号 #1042'
                        : 'e.g. TXN-88412 or Check #1042'
                    }
                    className="mt-1.5 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#3B6E9C] focus:outline-none"
                  />
                </div>
              ) : (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {lang === 'zh' ? (
                    <>
                      切换为 <span className="font-bold">{c.statusLabels[statusModalTarget]}</span> 将清除付款参考号，并恢复该行的“标记已付”按钮。
                    </>
                  ) : (
                    <>
                      Switching to <span className="font-bold">{c.statusLabels[statusModalTarget]}</span> will clear the Payment Ref# and restore the Mark Paid button on this row.
                    </>
                  )}
                </p>
              )}

              {statusModalError && (
                <p className="text-xs font-semibold text-rose-600">{statusModalError}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={savingStatusModal}
                  onClick={() => setStatusModalInvoice(null)}
                  className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#475569] transition hover:bg-[#F8FAFC] cursor-pointer"
                >
                  {lang === 'zh' ? '取消' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={savingStatusModal}
                  className="rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1E293B] cursor-pointer disabled:opacity-50"
                >
                  {savingStatusModal
                    ? lang === 'zh'
                      ? '保存中…'
                      : 'Saving...'
                    : lang === 'zh'
                      ? '保存状态'
                      : 'Save Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deletingInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!deletingInvoiceSaving) setDeletingInvoice(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#0F172A]">
                  {lang === 'zh' ? '删除发票记录' : 'Delete Invoice'}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                  {lang === 'zh'
                    ? `确定要删除 ${deletingInvoice.supplier}（发票号 ${deletingInvoice.invoiceNumber || '—'}）吗？此操作无法撤销。`
                    : `Are you sure you want to delete ${deletingInvoice.supplier} (Invoice #${deletingInvoice.invoiceNumber || '—'})? This action cannot be undone.`}
                </p>
              </div>
              <button
                type="button"
                disabled={deletingInvoiceSaving}
                onClick={() => setDeletingInvoice(null)}
                aria-label="Close"
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingInvoiceSaving}
                onClick={() => setDeletingInvoice(null)}
                className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#475569] transition hover:bg-[#F8FAFC] cursor-pointer"
              >
                {lang === 'zh' ? '取消' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={deletingInvoiceSaving}
                onClick={() => void handleConfirmDeleteInvoice()}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-700 cursor-pointer disabled:opacity-50"
              >
                {deletingInvoiceSaving
                  ? lang === 'zh'
                    ? '删除中…'
                    : 'Deleting…'
                  : lang === 'zh'
                    ? '确认删除'
                    : 'Delete Invoice'}
              </button>
            </div>
          </div>
        </div>
      )}

      <Suspense fallback={null}>
        <InvoiceDetailModal
          invoice={selectedInvoice}
          allInvoices={resolvedInvoices}
          lang={lang}
          displayCurrency={settingsForm.currency}
          defaultMinMarkupPercent={
            Number(settingsForm.defaultMinMarkupPercent) || DEFAULT_MIN_MARKUP_PCT
          }
          usdRates={usdRates}
          onClose={() => setSelectedInvoice(null)}
        />

        <InvoiceEditModal
          invoice={editingInvoice}
          allInvoices={resolvedInvoices}
          ownerUid={user.uid}
          mode={invoiceModalMode}
          defaultMinMarkupPercent={
            Number(settingsForm.defaultMinMarkupPercent) || DEFAULT_MIN_MARKUP_PCT
          }
          lang={lang}
          onClose={() => {
            setEditingInvoice(null);
            setInvoiceModalMode('edit');
          }}
          onSaved={handleInvoiceSaved}
          onCreated={handleInvoiceCreated}
        />

        <PriceTiersModal
          open={pricingModalOpen}
          currentTier={tier}
          userEmail={settingsForm.businessEmail || user.email || ''}
          lang={lang}
          onClose={() => setPricingModalOpen(false)}
        />

        <InvoiceUploadModal
          file={uploadFile}
          ownerUid={user.uid}
          defaultCurrency={settingsForm.currency}
          defaultMinMarkupPercent={
            Number(settingsForm.defaultMinMarkupPercent) || DEFAULT_MIN_MARKUP_PCT
          }
          existingSuppliers={data?.suppliers ?? []}
          allInvoices={resolvedInvoices}
          lang={lang}
          onClose={() => setUploadFile(null)}
          onScanConsumed={() => {
            setData((prev) =>
              prev ? { ...prev, scanCount: prev.scanCount + 1 } : prev,
            );
          }}
          onSaved={(created, createdSupplier) => {
            setData((prev) => {
              if (!prev) return prev;
              const nextInvoices = [
                created,
                ...prev.invoices.filter((it) => it.id !== created.id),
              ];
              const nextSuppliers = createdSupplier
                ? [...prev.suppliers, createdSupplier]
                : prev.suppliers;
              return {
                ...prev,
                invoices: nextInvoices,
                suppliers: nextSuppliers,
              };
            });
          }}
        />
      </Suspense>
    </section>
  );
}
