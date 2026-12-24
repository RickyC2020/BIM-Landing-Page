import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  linkWithPopup,
  sendEmailVerification,
  type User,
} from 'firebase/auth';
import { auth } from '../firebase';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import {
  AlertTriangle,
  Bell,
  Check,
  ChevronDown,
  Download,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Store,
  Trash2,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import { translations, type Language } from '../i18n/translations';
import { formatFriendlyErrorMessage } from '../utils/friendlyErrors';
import { LedgerRow } from './LedgerRow';
import {
  DEFAULT_REMINDER_SETTINGS,
  countActiveAdvancedLedgerFilters,
  isImmediatePaymentTerms,
  isSettledOrNonPayable,
  matchesLedgerSearch,
  normalizeReminderSettings,
  parseLocalCalendarDateMs,
  resolveInvoicePaymentStatus,
  type ReminderSettings,
} from '@bim/ledger-core';
import { DatePickerField, formatLocalISODate } from './DatePickerField';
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
  TIER_LIMITS,
  buildSupplierTermsMap,
  deleteInvoiceRecord,
  deleteStoreAccountAndData,
  dismissDuplicateInvoiceFlag,
  dismissInvoicePriceAlert,
  downloadPdfStatement,
  markInvoiceExtractionReviewed,
  updateWeeklyDigestPreference,
  exportInvoicesCsv,
  exportQuickBooksCsv,
  fetchAllStoreReceiptsForAlerts,
  fetchOlderReceiptsPage,
  fetchOpenUnpaidReceipts,
  fetchReceiptDetails,
  fetchStoreDashboardData,
  fetchStoreReceiptsCountFallback,
  getDuplicateInvoiceIds,
  getMaxStaffCodesForTier,
  getScanUsageBarTheme,
  getStoredStaffSession,
  isInvoiceDeleted,
  isInvoiceDeletedLocally,
  isPortalSigningOut,
  linkAppleToCurrentUser,
  normalizePaymentRef,
  normalizePlanTier,
  normalizeStaffCodesForTier,
  normalizeSupplierLookupKey,
  recalculateStoreStats,
  resolveEffectiveInvoiceStatus,
  resolveInvoiceScannedByDisplay,
  revokeStaffCode,
  saveStoreSettings,
  subscribeToDeletedSuppliers,
  subscribeToPausedRestockItems,
  subscribeToStaffCodes,
  subscribeToStoreReceipts,
  subscribeToStoreStats,
  subscribeToStoreSuppliers,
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
const BatchUploadModal = lazy(() =>
  import('./BatchUploadModal').then((m) => ({
    default: m.BatchUploadModal,
  })),
);
const SuppliersTab = lazy(() =>
  import('./SuppliersTab').then((m) => ({ default: m.SuppliersTab })),
);
import {
  evaluateLedgerAlerts,
} from '../utils/priceCheck';

interface AdminDashboardProps {
  user: User;
  lang: Language;
  storeName?: string;
  onToggleLang: (lang: Language) => void;
  onBackToLanding: () => void;
  onStoreNameLoaded?: (name: string) => void;
  activePortalTab: 'ledger' | 'suppliers';
  profileModalOpen: boolean;
  onCloseProfileModal: () => void;
  onSignOut: () => void;
  onSwitchAccount?: () => void;
  refreshTrigger?: number;
  onLoadingChange?: (loading: boolean) => void;
  hasPaddleCustomer?: boolean;
}

const CURRENCIES = ['USD', 'JMD', 'CAD', 'GBP', 'EUR', 'CNY'] as const;

const portalCopy = {
  en: {
    backToHome: 'Back to Landing Page',
    portalTitle: 'Web Portal',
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
    profileTitle: 'Business Profile',
    profileModalTitle: 'Store Profile & Account',
    signOutBtn: 'Sign Out',
    storeNameLabel: 'Business Name',
    emailLabel: 'Admin Email',
    currencyLabel: 'Default Currency',
    taxRateLabel: 'Local Tax Rate (%)',
    languageLabel: 'Default Language',
    saveSettingsBtn: 'Save',
    savedBadge: 'Store profile saved',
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
    manageBillingLink: 'Manage Billing',
    renewsPrefix: 'Renews',
    endsPrefix: 'Ends',
    canceledSuffix: '(Canceled)',
    intervalMonth: 'mo',
    intervalYear: 'yr',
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
    filters: ['All', 'Overdue', 'Due', 'Paid'],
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
    portalTitle: '网页端门户',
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
    profileTitle: '企业资料',
    profileModalTitle: '门店资料与账户设置',
    signOutBtn: '退出登录',
    storeNameLabel: '企业名称',
    emailLabel: '管理员邮箱',
    currencyLabel: '默认货币',
    taxRateLabel: '本地税率 (%)',
    languageLabel: '默认语言',
    saveSettingsBtn: '保存',
    savedBadge: '门店资料已保存',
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
    manageBillingLink: '管理账单',
    renewsPrefix: '续费日期',
    endsPrefix: '到期日期',
    canceledSuffix: '（已取消）',
    intervalMonth: '月',
    intervalYear: '年',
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
    filters: ['全部', '已逾期', '待付', '已付'],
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
  storeName = '',
  onToggleLang,
  onBackToLanding,
  onStoreNameLoaded,
  activePortalTab,
  profileModalOpen,
  onCloseProfileModal,
  onSignOut,
  onSwitchAccount,
  refreshTrigger = 0,
  onLoadingChange,
  hasPaddleCustomer = false,
}: AdminDashboardProps) {
  const [data, setData] = useState<StoreDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [settingsForm, setSettingsForm] = useState<StoreSettings>({
    businessName: '',
    businessEmail: user?.email || '',
    currency: 'JMD',
    defaultTaxRate: '15',
    defaultMinMarkupPercent: '25',
    language: lang,
    reminderSettings: { ...DEFAULT_REMINDER_SETTINGS },
  });
  const resolvedStoreNameRef = useRef<string>(user?.displayName?.trim() || '');
  const hasEditedStoreNameRef = useRef(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [weeklyDigestEnabled, setWeeklyDigestEnabled] = useState(true);
  const [weeklyDigestSaving, setWeeklyDigestSaving] = useState(false);
  const [weeklyDigestFeedback, setWeeklyDigestFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const weeklyDigestTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settingsSavedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (profileModalOpen) {
      hasEditedStoreNameRef.current = false;
      setSettingsSaved(false);
      setSettingsError(null);
      setAppleLinkFeedback(null);
      if (resolvedStoreNameRef.current) {
        setSettingsForm((prev) =>
          prev.businessName.trim()
            ? prev
            : { ...prev, businessName: resolvedStoreNameRef.current },
        );
      }
    }
  }, [profileModalOpen]);

  useEffect(() => {
    return () => {
      if (settingsSavedTimerRef.current) {
        clearTimeout(settingsSavedTimerRef.current);
        settingsSavedTimerRef.current = null;
      }
    };
  }, []);

  const updateSettingsField = <K extends keyof StoreSettings>(
    field: K,
    value: StoreSettings[K],
  ) => {
    if (field === 'businessName') {
      hasEditedStoreNameRef.current = true;
    }
    if (settingsSavedTimerRef.current) {
      clearTimeout(settingsSavedTimerRef.current);
      settingsSavedTimerRef.current = null;
    }
    setSettingsSaved(false);
    setSettingsError(null);
    setSettingsForm((p) => ({ ...p, [field]: value }));
  };

  const [isUpdatingStaffCodes, setIsUpdatingStaffCodes] = useState(false);
  const [staffCodeError, setStaffCodeError] = useState<string | null>(null);
  const prevTierRef = useRef<PlanTier | null>(null);
  const staffSyncVersionRef = useRef(0);
  const [cachedTier, setCachedTier] = useState<PlanTier | null>(() => {
    try {
      if (!user?.uid) return null;
      const raw = localStorage.getItem(`bim_cached_tier_${user.uid}`);
      return raw ? normalizePlanTier(raw) : null;
    } catch {
      return null;
    }
  });
  const [cachedStaffCodes, setCachedStaffCodes] = useState<StaffCodeRecord[]>(() => {
    try {
      if (user?.uid) {
        localStorage.removeItem(`bim_cached_staff_codes_${user.uid}`);
      }
    } catch {
      // Ignore storage errors
    }
    return [];
  });

  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 150);
    return () => clearTimeout(timer);
  }, [searchQuery]);
  const [advancedFilters, setAdvancedFilters] = useState<{
    accountNumber: string;
    customerName: string;
    itemKeyword: string;
    minAmount: string;
    maxAmount: string;
    dateFrom: string;
    dateTo: string;
    hasAlert: boolean;
  }>({
    accountNumber: '',
    customerName: '',
    itemKeyword: '',
    minAmount: '',
    maxAmount: '',
    dateFrom: '',
    dateTo: '',
    hasAlert: false,
  });
  const [showAdvancedSearchPopover, setShowAdvancedSearchPopover] = useState(false);
  const advancedSearchPopoverRef = useRef<HTMLDivElement | null>(null);
  const activeAdvancedFilterCount = useMemo(
    () =>
      countActiveAdvancedLedgerFilters(advancedFilters) +
      (advancedFilters.customerName.trim() ? 1 : 0),
    [advancedFilters],
  );
  const clearAdvancedFilters = useCallback(() => {
    setAdvancedFilters({
      accountNumber: '',
      customerName: '',
      itemKeyword: '',
      minAmount: '',
      maxAmount: '',
      dateFrom: '',
      dateTo: '',
      hasAlert: false,
    });
  }, []);
  useEffect(() => {
    if (!showAdvancedSearchPopover) return undefined;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowAdvancedSearchPopover(false);
      }
    };
    const handleMouseDown = (e: MouseEvent) => {
      const container = advancedSearchPopoverRef.current;
      if (container && e.target instanceof Node && !container.contains(e.target)) {
        setShowAdvancedSearchPopover(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleMouseDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [showAdvancedSearchPopover]);
  const [olderInvoices, setOlderInvoices] = useState<InvoiceRecord[]>([]);
  const [allAlertInvoices, setAllAlertInvoices] = useState<InvoiceRecord[]>([]);
  const [visibleCount, setVisibleCount] = useState(25);
  const olderInvoicesRef = useRef<InvoiceRecord[]>([]);
  olderInvoicesRef.current = olderInvoices;
  const [openUnpaidInvoices, setOpenUnpaidInvoices] = useState<InvoiceRecord[]>([]);
  const [storeStats, setStoreStats] = useState<StoreStats | null>(null);
  const [fallbackSavedCount, setFallbackSavedCount] = useState<number | null>(null);
  const [recalculatingKpis, setRecalculatingKpis] = useState(false);
  const autoBackfilledStatsRef = useRef<string | null>(null);
  const [hasMoreOlderInvoices, setHasMoreOlderInvoices] = useState(false);
  const [loadingOlderInvoices, setLoadingOlderInvoices] = useState(false);
  const lastVisibleDocRef = useRef<QueryDocumentSnapshot | null>(null);
  const primaryOwnerFieldRef = useRef<'uid' | 'ownerUid' | 'userId' | 'adminUid'>('uid');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'overdue' | 'due_soon' | 'due_today' | 'due' | 'paid' | 'priceHike' | 'priceCheck'
  >('all');
  const [dismissedDueBannerDateKey, setDismissedDueBannerDateKey] = useState<string | null>(
    null,
  );
  const [highlightedInvoiceId, setHighlightedInvoiceId] = useState<string | null>(null);
  const [pendingHighlight, setPendingHighlight] = useState<{
    id: string;
    nonce: number;
  } | null>(null);
  const highlightResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const highlightScrollRafRef = useRef<number | null>(null);
  const highlightLoadMoreRef = useRef<{ nonce: number; attempts: number }>({
    nonce: 0,
    attempts: 0,
  });
  const [removingDuplicateIds, setRemovingDuplicateIds] = useState<Record<string, boolean>>({});
  const [sortField, setSortField] = useState<'date' | 'dateAdded' | 'supplier'>('date');
  const [sortDirection, setSortDirection] = useState<'desc' | 'asc'>('desc');
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceRecord | null>(null);
  const [editingInvoice, setEditingInvoice] = useState<InvoiceRecord | null>(null);
  const [invoiceModalMode, setInvoiceModalMode] = useState<'edit' | 'duplicate'>('edit');
  const [confirmPaidInvoice, setConfirmPaidInvoice] = useState<InvoiceRecord | null>(null);
  const [confirmRevokeCode, setConfirmRevokeCode] = useState<StaffCodeRecord | null>(null);
  const [deleteAccountModalOpen, setDeleteAccountModalOpen] = useState(false);
  const [deleteAccountConfirmText, setDeleteAccountConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(null);
  const [deleteAccountNeedsReauth, setDeleteAccountNeedsReauth] = useState(false);
  const [emailVerifiedOverride, setEmailVerifiedOverride] = useState<boolean | null>(null);
  const [resendingVerifyEmail, setResendingVerifyEmail] = useState(false);
  const [refreshingVerifyStatus, setRefreshingVerifyStatus] = useState(false);
  const [verifyEmailFeedback, setVerifyEmailFeedback] = useState<string | null>(null);
  const [verifyResendCooldownUntil, setVerifyResendCooldownUntil] = useState(0);
  const [linkingApple, setLinkingApple] = useState(false);
  const [appleLinked, setAppleLinked] = useState(false);
  const [linkingGoogle, setLinkingGoogle] = useState(false);
  const [googleLinked, setGoogleLinked] = useState(false);
  const [dismissedAppleLinkBanner, setDismissedAppleLinkBanner] = useState(false);
  const [appleLinkFeedback, setAppleLinkFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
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
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<Set<string>>(() => new Set());
  const [bulkDeleteModalOpen, setBulkDeleteModalOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const selectAllCheckboxRef = useRef<HTMLInputElement | null>(null);
  const [pricingModalOpen, setPricingModalOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadBatchFiles, setUploadBatchFiles] = useState<File[]>([]);
  const [uploadBatchNotice, setUploadBatchNotice] = useState<string | null>(null);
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

  const handleSelectedReceiptFiles = (selectedList: File[]) => {
    const MAX_BATCH_SIZE = 10;
    const accepted = selectedList.filter(isAcceptedImageFile);
    if (accepted.length === 0) {
      handleSelectedReceiptFile(selectedList[0]);
      return;
    }
    if (accepted.length === 1) {
      setDropNotice(null);
      setUploadBatchNotice(null);
      setUploadFile(accepted[0]);
      return;
    }
    if (accepted.length > MAX_BATCH_SIZE) {
      const notice = translations[lang].batchUpload.batchCapNotice;
      setDropNotice(notice);
      setUploadBatchNotice(notice);
      setUploadBatchFiles(accepted.slice(0, MAX_BATCH_SIZE));
      return;
    }
    setDropNotice(null);
    setUploadBatchNotice(null);
    setUploadBatchFiles(accepted);
  };
  const handleSelectedReceiptFilesRef = useRef(handleSelectedReceiptFiles);
  handleSelectedReceiptFilesRef.current = handleSelectedReceiptFiles;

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
    try {
      if (!dataTransfer) {
        handleSelectedReceiptFileRef.current?.(null);
        return;
      }
      // Clone FileList and DataTransferItemList synchronously before any async work
      // so Safari/browser DataTransfer references never go stale or throw.
      const clonedFiles = dataTransfer.files ? Array.from(dataTransfer.files) : [];
      const itemFiles: File[] = [];
      try {
        const items = dataTransfer.items ? Array.from(dataTransfer.items) : [];
        for (const item of items) {
          if (item.kind === 'file') {
            const f = item.getAsFile();
            if (f) itemFiles.push(f);
          }
        }
      } catch {
        // Ignore DataTransferItem access errors in restricted browsers
      }

      let rawUri = '';
      try {
        rawUri =
          dataTransfer.getData('text/uri-list') ||
          dataTransfer.getData('text/plain') ||
          '';
      } catch {
        rawUri = '';
      }

      const candidates = clonedFiles.length > 0 ? clonedFiles : itemFiles;
      const accepted = candidates.filter(isAcceptedImageFile);
      if (accepted.length > 0) {
        handleSelectedReceiptFilesRef.current?.(accepted);
        return;
      }
      const dropped = clonedFiles[0] ?? itemFiles[0] ?? null;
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
    } catch {
      setDropNotice(
        lang === 'zh'
          ? '无法读取拖放的文件，请点击“上传发票”选择文件。'
          : 'Could not read the dropped file. Please click "Upload Invoice" to select the file.',
      );
    }
  };

  useEffect(() => {
    const onWindowDragEnterOrOver = (e: DragEvent) => {
      try {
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
      } catch {
        // Prevent browser drag event quirks from crashing the portal
      }
    };
    const onWindowDrop = (e: DragEvent) => {
      try {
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
      } catch {
        dragCounterRef.current = 0;
        setIsDragOver(false);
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
      try {
        e.preventDefault();
        e.stopPropagation();
        dragCounterRef.current += 1;
        if (e.dataTransfer) {
          e.dataTransfer.dropEffect = 'copy';
        }
        setIsDragOver(true);
      } catch {
        // Ignore dragenter errors
      }
    };

    const onNativeDragOver = (e: DragEvent) => {
      try {
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer) {
          e.dataTransfer.dropEffect = 'copy';
        }
        if (!isDragOverRef.current) {
          setIsDragOver(true);
        }
      } catch {
        // Ignore dragover errors
      }
    };

    const onNativeDragLeave = (e: DragEvent) => {
      try {
        e.preventDefault();
        e.stopPropagation();
        dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
        if (dragCounterRef.current === 0) {
          setIsDragOver(false);
        }
      } catch {
        dragCounterRef.current = 0;
        setIsDragOver(false);
      }
    };

    const onNativeDrop = (e: DragEvent) => {
      try {
        e.preventDefault();
        e.stopPropagation();
        dragCounterRef.current = 0;
        setIsDragOver(false);
        if (lastHandledDropEventRef.current === e) return;
        lastHandledDropEventRef.current = e;
        processDroppedDataTransfer(e.dataTransfer);
      } catch {
        dragCounterRef.current = 0;
        setIsDragOver(false);
      }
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
      } catch {
        // Ignore storage errors
      }
      const resolvedName =
        res.settings?.businessName?.trim() || user?.displayName?.trim() || '';
      if (resolvedName) {
        resolvedStoreNameRef.current = resolvedName;
      }
      setSettingsForm((prev) => ({
        ...res.settings,
        businessName: hasEditedStoreNameRef.current
          ? prev.businessName
          : resolvedName || prev.businessName,
        reminderSettings: normalizeReminderSettings(res.settings?.reminderSettings),
      }));
      setWeeklyDigestEnabled(res.settings?.weeklyDigestEnabled !== false);
      if (resolvedName && onStoreNameLoaded) {
        onStoreNameLoaded(resolvedName);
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

  const [todayKey, setTodayKey] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });

  useEffect(() => {
    const computeKey = () => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    const syncToday = () => {
      const next = computeKey();
      setTodayKey((prev) => (prev === next ? prev : next));
    };
    let midnightTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleMidnight = () => {
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        1,
      );
      const delay = Math.max(1000, nextMidnight.getTime() - now.getTime());
      midnightTimer = setTimeout(() => {
        syncToday();
        scheduleMidnight();
      }, delay);
    };
    scheduleMidnight();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncToday();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      if (midnightTimer) clearTimeout(midnightTimer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    if (!user?.uid || isPortalSigningOut()) return undefined;
    const unsubReceipts = subscribeToStoreReceipts(
      user.uid,
      {
        currency: currencyRef.current,
        staffCodes: staffCodesRef.current,
      },
      (liveInvoices, lastDoc, hasMorePrimary, ownerField) => {
        if (isPortalSigningOut()) return;
        liveInvoicesRef.current = liveInvoices;
        if (ownerField) {
          primaryOwnerFieldRef.current = ownerField;
        }
        if (lastDoc && olderInvoicesRef.current.length === 0) {
          lastVisibleDocRef.current = lastDoc;
        }
        if (olderInvoicesRef.current.length === 0) {
          setHasMoreOlderInvoices(
            typeof hasMorePrimary === 'boolean'
              ? hasMorePrimary
              : liveInvoices.length >= 500,
          );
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
        const liveById = new Map(liveInvoices.map((inv) => [inv.id, inv]));
        setAllAlertInvoices((prev) =>
          prev.length === 0
            ? prev
            : prev.map((item) => {
              const liveInv = liveById.get(item.id);
              return liveInv
                ? { ...item, extractionValidation: liveInv.extractionValidation }
                : item;
            }),
        );
        setOpenUnpaidInvoices((prev) =>
          prev.length === 0
            ? prev
            : prev.map((item) => {
              const liveInv = liveById.get(item.id);
              return liveInv
                ? { ...item, extractionValidation: liveInv.extractionValidation }
                : item;
            }),
        );
        setOlderInvoices((prev) =>
          prev.length === 0
            ? prev
            : prev.map((item) => {
              const liveInv = liveById.get(item.id);
              return liveInv
                ? { ...item, extractionValidation: liveInv.extractionValidation }
                : item;
            }),
        );
        setSelectedInvoice((prev) => {
          if (!prev) return prev;
          if (isInvoiceDeleted(prev.id)) return null;
          const foundLive = liveInvoices.find((inv) => inv.id === prev.id);
          if (foundLive) return foundLive;
          const foundOlder = olderInvoicesRef.current.find(
            (inv) => inv.id === prev.id,
          );
          return foundOlder ?? null;
        });
      },
    );
    const unsubStats = subscribeToStoreStats(
      user.uid,
      (stats, exists) => {
        if (isPortalSigningOut()) return;
        setStoreStats(stats);
        if (autoBackfilledStatsRef.current !== user.uid) {
          if (!exists) {
            autoBackfilledStatsRef.current = user.uid;
            void fetchStoreReceiptsCountFallback(user.uid)
              .then((cnt) => {
                if (!isPortalSigningOut()) setFallbackSavedCount(cnt);
              })
              .catch(() => { });
            void recalculateStoreStats(user.uid).catch(() => { });
          } else if (stats) {
            autoBackfilledStatsRef.current = user.uid;
            void fetchStoreReceiptsCountFallback(user.uid)
              .then((serverCount) => {
                if (isPortalSigningOut()) return;
                setFallbackSavedCount(serverCount);
                if (serverCount > stats.totalInvoicesCount || stats.needsBackfill) {
                  void recalculateStoreStats(user.uid)
                    .then((updated) => {
                      if (!isPortalSigningOut()) setStoreStats(updated);
                    })
                    .catch(() => { });
                }
              })
              .catch(() => { });
          }
        }
      },
    );
    const unsubSuppliers = subscribeToStoreSuppliers(
      user.uid,
      ({ suppliers }) => {
        if (isPortalSigningOut()) return;
        setData((prev) =>
          prev
            ? {
              ...prev,
              suppliers,
            }
            : prev,
        );
      },
    );
    const unsubDeletedSuppliers = subscribeToDeletedSuppliers(
      user.uid,
      (deletedSuppliers, deletedSupplierMeta) => {
        if (isPortalSigningOut()) return;
        setData((prev) =>
          prev
            ? {
              ...prev,
              deletedSuppliers,
              deletedSupplierMeta,
            }
            : prev,
        );
      },
    );
    return () => {
      unsubReceipts();
      unsubStats();
      unsubSuppliers();
      unsubDeletedSuppliers();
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
    fetchAllStoreReceiptsForAlerts(user.uid, {
      defaultCurrency: currencyRef.current,
    }).then((allForAlerts) => {
      if (!disposed && !isPortalSigningOut()) {
        setAllAlertInvoices(allForAlerts);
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
        return { ...prev, staffCodes: normalized };
      });
    });
    const unsubscribeTier = subscribeToUserPlanTier(
      user.uid,
      async (nextTier, limits, nextSubscription) => {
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
          prev
            ? { ...prev, tier: nextTier, subscription: nextSubscription, ...limits }
            : prev,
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
      Boolean(deleteAccountModalOpen) ||
      Boolean(bulkDeleteModalOpen) ||
      Boolean(confirmRevokeCode) ||
      Boolean(confirmPaidInvoice) ||
      Boolean(statusModalInvoice) ||
      profileModalOpen;
    if (!hasAdminModal) return;

    const handleModalEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'SELECT' || activeTag === 'INPUT' || activeTag === 'TEXTAREA') {
        return;
      }
      if (deleteAccountModalOpen) {
        if (!deletingAccount) setDeleteAccountModalOpen(false);
        return;
      }
      if (bulkDeleteModalOpen) {
        if (!bulkDeleting) setBulkDeleteModalOpen(false);
        return;
      }
      if (confirmRevokeCode) {
        if (!isUpdatingStaffCodes) setConfirmRevokeCode(null);
        return;
      }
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
    deleteAccountModalOpen,
    deletingAccount,
    bulkDeleteModalOpen,
    bulkDeleting,
    confirmRevokeCode,
    isUpdatingStaffCodes,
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

  const isOwnerAdmin = !user?.isAnonymous && !getStoredStaffSession();
  const activeAuthUser = auth.currentUser ?? user;
  const currentAuthUid = String(auth.currentUser?.uid || '').trim();
  const isCurrentAuthOwner =
    isOwnerAdmin &&
    Boolean(currentAuthUid) &&
    !auth.currentUser?.isAnonymous &&
    currentAuthUid === user.uid;
  const isPasswordAccount = Boolean(
    activeAuthUser?.providerData?.some((p) => p?.providerId === 'password'),
  );
  const isEmailVerified =
    emailVerifiedOverride ?? Boolean(activeAuthUser?.emailVerified);
  const showEmailVerificationBanner =
    isOwnerAdmin && isPasswordAccount && !isEmailVerified;

  const handleResendVerificationEmail = async () => {
    const targetUser = auth.currentUser;
    if (
      !targetUser ||
      resendingVerifyEmail ||
      Date.now() < verifyResendCooldownUntil
    ) {
      return;
    }
    setResendingVerifyEmail(true);
    setVerifyEmailFeedback(null);
    try {
      await sendEmailVerification(targetUser);
      setVerifyResendCooldownUntil(Date.now() + 60_000);
      setVerifyEmailFeedback(
        lang === 'zh'
          ? '验证邮件已发送，请检查您的收件箱。'
          : 'Verification link sent. Please check your inbox.',
      );
    } catch {
      setVerifyEmailFeedback(
        lang === 'zh'
          ? '发送验证邮件失败，请稍后重试。'
          : 'Unable to send verification link. Please try again later.',
      );
    } finally {
      setResendingVerifyEmail(false);
    }
  };

  const handleRefreshVerificationStatus = async () => {
    const targetUser = auth.currentUser;
    if (!targetUser || refreshingVerifyStatus) return;
    setRefreshingVerifyStatus(true);
    setVerifyEmailFeedback(null);
    try {
      await targetUser.reload();
      const verified = Boolean(auth.currentUser?.emailVerified);
      setEmailVerifiedOverride(verified);
      if (!verified) {
        setVerifyEmailFeedback(
          lang === 'zh'
            ? '邮箱尚未完成验证，请点击邮件中的验证链接后再刷新。'
            : 'Email is still unverified. Click the link in your inbox, then refresh.',
        );
      }
    } catch {
      setVerifyEmailFeedback(
        lang === 'zh'
          ? '刷新状态失败，请重试。'
          : 'Unable to refresh verification status. Please try again.',
      );
    } finally {
      setRefreshingVerifyStatus(false);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    if (
      deletingAccount ||
      !isOwnerAdmin ||
      deleteAccountConfirmText.trim().toUpperCase() !== 'DELETE'
    ) {
      return;
    }
    setDeletingAccount(true);
    setDeleteAccountError(null);
    setDeleteAccountNeedsReauth(false);
    try {
      await deleteStoreAccountAndData();
      setDeleteAccountModalOpen(false);
      onCloseProfileModal();
      onBackToLanding();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      const msg = err instanceof Error && err.message ? err.message : '';
      if (
        code.includes('requires-recent-login') ||
        msg.toLowerCase().includes('sign out and sign back in')
      ) {
        setDeleteAccountNeedsReauth(true);
        setDeleteAccountError(
          lang === 'zh'
            ? '出于安全原因，请先退出登录并重新登录（使用 Google、Apple 或密码），然后再删除您的账户。'
            : 'For your security, please sign out and sign back in (with Google, Apple, or Password) before deleting your account.',
        );
      } else {
        setDeleteAccountError(
          msg ||
          (lang === 'zh'
            ? '无法删除账户与数据，请重试。'
            : 'Unable to delete account and data. Please try again.'),
        );
      }
    } finally {
      setDeletingAccount(false);
    }
  };

  const isAppleLinked =
    appleLinked ||
    Boolean(user?.providerData?.some((p) => p?.providerId === 'apple.com'));

  const isGoogleLinked =
    googleLinked ||
    Boolean(user?.providerData?.some((p) => p?.providerId === 'google.com'));

  const handleLinkGoogleAccount = async () => {
    if (linkingGoogle || isGoogleLinked || !auth.currentUser) return;
    setAppleLinkFeedback(null);
    setLinkingGoogle(true);
    try {
      await linkWithPopup(auth.currentUser, new GoogleAuthProvider());
      setGoogleLinked(true);
      setAppleLinkFeedback({
        type: 'success',
        message:
          lang === 'zh'
            ? 'Google 账号已成功绑定到当前账号。'
            : 'Google account linked to your account.',
      });
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code.includes('provider-already-linked')) {
        setGoogleLinked(true);
        setAppleLinkFeedback({
          type: 'success',
          message:
            lang === 'zh'
              ? '您的账号已绑定 Google。'
              : 'Google is already linked to this account.',
        });
      } else if (code.includes('credential-already-in-use')) {
        setAppleLinkFeedback({
          type: 'error',
          message:
            lang === 'zh'
              ? '此 Google 账号已绑定到独立的 BIM 登录账号。请先登录该 Google 账号并在“店铺资料”中删除空白账号，然后再返回此处关联。'
              : "This Google account already has its own BIM login. Sign into that Google login and delete it in Store Profile if it's empty, then return here to link.",
        });
      } else if (
        code.includes('popup-closed-by-user') ||
        code.includes('cancelled-popup-request')
      ) {
        setAppleLinkFeedback(null);
      } else {
        setAppleLinkFeedback({
          type: 'error',
          message:
            lang === 'zh'
              ? '绑定 Google 账号失败，请重试。'
              : 'Could not link Google account. Please try again.',
        });
      }
    } finally {
      setLinkingGoogle(false);
    }
  };

  const handleLinkAppleId = async () => {
    if (linkingApple || isAppleLinked) return;
    setAppleLinkFeedback(null);
    setLinkingApple(true);
    try {
      await linkAppleToCurrentUser();
      setAppleLinked(true);
      setAppleLinkFeedback({
        type: 'success',
        message:
          lang === 'zh'
            ? 'Apple ID 已成功绑定到当前账号。'
            : 'Apple ID linked to your account.',
      });
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code.includes('provider-already-linked')) {
        setAppleLinked(true);
        setAppleLinkFeedback({
          type: 'success',
          message:
            lang === 'zh'
              ? '您的账号已绑定 Apple ID。'
              : 'Apple ID is already linked to this account.',
        });
      } else if (code.includes('credential-already-in-use')) {
        setAppleLinkFeedback({
          type: 'error',
          message:
            lang === 'zh'
              ? '此 Apple ID 已绑定到独立的 BIM 登录账号。请先登录该 Apple 账号并在“店铺资料”中删除空白账号，然后再返回此处关联。'
              : "This Apple ID already has its own BIM login. Sign into that Apple login and delete it in Store Profile if it's empty, then return here to link.",
        });
      } else if (
        code.includes('popup-closed-by-user') ||
        code.includes('cancelled-popup-request')
      ) {
        setAppleLinkFeedback({
          type: 'error',
          message:
            lang === 'zh'
              ? '已取消绑定，请重试。'
              : 'Apple linking was cancelled.',
        });
      } else {
        setAppleLinkFeedback({
          type: 'error',
          message:
            lang === 'zh'
              ? '无法绑定 Apple ID，请稍后重试。'
              : 'Could not link Apple ID. Please try again.',
        });
      }
    } finally {
      setLinkingApple(false);
    }
  };

  const handleToggleWeeklyDigest = async (nextValue: boolean) => {
    if (weeklyDigestSaving) return;
    if (!isCurrentAuthOwner || !currentAuthUid) {
      setWeeklyDigestFeedback({
        type: 'error',
        message:
          lang === 'zh'
            ? '仅当前登录的门店主账号可修改每周摘要邮件偏好。'
            : 'Only the signed-in store owner can update weekly digest preferences.',
      });
      return;
    }
    if (weeklyDigestTimerRef.current) {
      clearTimeout(weeklyDigestTimerRef.current);
      weeklyDigestTimerRef.current = null;
    }
    const prevValue = weeklyDigestEnabled;
    setWeeklyDigestEnabled(nextValue);
    setWeeklyDigestSaving(true);
    setWeeklyDigestFeedback(null);
    try {
      const saved = await updateWeeklyDigestPreference(currentAuthUid, nextValue);
      setWeeklyDigestEnabled(saved);
      setWeeklyDigestFeedback({
        type: 'success',
        message: saved
          ? lang === 'zh'
            ? '已重新订阅每周应付款摘要邮件。'
            : 'Subscribed to Weekly Payables Digest.'
          : lang === 'zh'
            ? '已退订每周应付款摘要邮件。'
            : 'Unsubscribed from Weekly Payables Digest.',
      });
      weeklyDigestTimerRef.current = setTimeout(() => {
        setWeeklyDigestFeedback(null);
        weeklyDigestTimerRef.current = null;
      }, 3500);
    } catch (err) {
      setWeeklyDigestEnabled(prevValue);
      setWeeklyDigestFeedback({
        type: 'error',
        message: formatFriendlyErrorMessage(
          err,
          lang === 'zh'
            ? '更新每周摘要邮件偏好失败，请重试。'
            : 'Failed to update weekly digest preference. Please try again.',
        ),
      });
    } finally {
      setWeeklyDigestSaving(false);
    }
  };

  const handleSaveSettings = async () => {
    if (savingSettings) return;
    if (settingsSavedTimerRef.current) {
      clearTimeout(settingsSavedTimerRef.current);
      settingsSavedTimerRef.current = null;
    }
    setSavingSettings(true);
    setSettingsSaved(false);
    setSettingsError(null);
    try {
      const safeBusinessName =
        settingsForm.businessName.trim() ||
        (!hasEditedStoreNameRef.current ? resolvedStoreNameRef.current : '');
      const normalizedSettings: StoreSettings = {
        ...settingsForm,
        businessName: safeBusinessName,
        reminderSettings: normalizeReminderSettings(settingsForm.reminderSettings),
      };
      if (safeBusinessName) {
        resolvedStoreNameRef.current = safeBusinessName;
      }
      setSettingsForm(normalizedSettings);

      await Promise.all([
        saveStoreSettings(user.uid, normalizedSettings),
        new Promise((resolve) => setTimeout(resolve, 400)),
      ]);

      hasEditedStoreNameRef.current = false;
      if (safeBusinessName && onStoreNameLoaded) {
        onStoreNameLoaded(safeBusinessName);
      }
      if (settingsForm.language !== lang) {
        onToggleLang(settingsForm.language);
      }
      setSettingsSaved(true);
      if (settingsSavedTimerRef.current) {
        clearTimeout(settingsSavedTimerRef.current);
      }
      settingsSavedTimerRef.current = setTimeout(() => {
        setSettingsSaved(false);
        settingsSavedTimerRef.current = null;
      }, 3500);
    } catch (err) {
      console.error('[Settings] Failed to save store settings:', err);
      setSettingsError(
        formatFriendlyErrorMessage(
          err,
          lang === 'zh'
            ? '保存设置失败，请重试。'
            : 'Failed to save settings. Please try again.',
          lang,
        ),
      );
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
      setStaffCodeError(
        lang === 'zh' ? '更新设备标签失败。' : 'Failed to update device label.',
      );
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
        return { ...prev, staffCodes: nextCodes };
      });
      setConfirmRevokeCode(null);
    } catch (err) {
      console.error('[AdminDashboard] Failed to revoke staff code:', err);
      setStaffCodeError(
        lang === 'zh'
          ? '无法撤销员工访问码，请重试。'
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

  const resolveEffectiveTermsForInvoice = useCallback(
    (
      inv: Pick<InvoiceRecord, 'creditTerms' | 'supplier' | 'supplierId'>,
      termsMap?: Map<string, string>,
    ): string => {
      const supKey = normalizeSupplierLookupKey(inv.supplier);
      const supTerms =
        (inv.supplierId ? termsMap?.get(String(inv.supplierId).trim()) : '') ||
        (supKey ? termsMap?.get(supKey) : '') ||
        '';
      return String(inv.creditTerms || supTerms || '').trim();
    },
    [],
  );

  const resolvedInvoices = useMemo(() => {
    const now = new Date();
    const todayStartMs = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    ).getTime();
    return (data?.invoices ?? [])
      .filter((inv) => !isInvoiceDeletedLocally(inv.id))
      .map((inv) => ({
        ...inv,
        scannedByActor: resolveInvoiceScannedByDisplay(inv, staffCodeLabels),
        status: isImmediatePaymentTerms(
          resolveEffectiveTermsForInvoice(inv, supplierTermsByKey),
        )
          ? 'paid'
          : resolveEffectiveInvoiceStatus(inv, supplierTermsByKey, todayStartMs),
      }));
  }, [data?.invoices, supplierTermsByKey, staffCodeLabels, resolveEffectiveTermsForInvoice]);

  const duplicateInvoiceIds = useMemo(
    () => getDuplicateInvoiceIds(resolvedInvoices),
    [resolvedInvoices],
  );

  const deletingInProgressRef = useRef(false);

  const handleConfirmDeleteInvoice = async () => {
    if (!deletingInvoice || deletingInvoiceSaving || deletingInProgressRef.current) {
      return;
    }
    const targetId = deletingInvoice.id;
    const targetDocPaths = deletingInvoice._docPaths;
    deletingInProgressRef.current = true;
    setLedgerError(null);
    setDeletingInvoiceSaving(true);
    setDeletingInvoice(null);
    if (liveInvoicesRef.current) {
      liveInvoicesRef.current = liveInvoicesRef.current.filter(
        (item) => item.id !== targetId,
      );
    }
    if (olderInvoicesRef.current.length > 0) {
      olderInvoicesRef.current = olderInvoicesRef.current.filter(
        (item) => item.id !== targetId,
      );
    }
    setOlderInvoices((prev) => prev.filter((item) => item.id !== targetId));
    setAllAlertInvoices((prev) => prev.filter((item) => item.id !== targetId));
    setOpenUnpaidInvoices((prev) => prev.filter((item) => item.id !== targetId));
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
    setExpandedInvoiceIds((prev) => {
      if (!prev[targetId]) return prev;
      const next = { ...prev };
      delete next[targetId];
      return next;
    });
    setSelectedInvoiceIds((prev) => {
      if (!prev.has(targetId)) return prev;
      const next = new Set(prev);
      next.delete(targetId);
      return next;
    });
    try {
      await deleteInvoiceRecord(targetId, user.uid, targetDocPaths);
      void recalculateStoreStats(user.uid)
        .then((updated) => {
          if (!isPortalSigningOut()) setStoreStats(updated);
        })
        .catch(() => { });
    } catch {
      setLedgerError(l.statusUpdateError);
    } finally {
      deletingInProgressRef.current = false;
      setDeletingInvoiceSaving(false);
    }
  };

  const handleMarkInvoiceReviewed = useCallback(
    async (inv: InvoiceRecord) => {
      setLedgerError(null);
      const reviewedAt = new Date().toISOString();
      const optimisticValidation = {
        ...(inv.extractionValidation || { reasons: [], flaggedFields: [] }),
        needsReview: false,
        reviewedAt,
      };
      const patch = { extractionValidation: optimisticValidation };
      setOlderInvoices((prev) =>
        prev.map((item) => (item.id === inv.id ? { ...item, ...patch } : item)),
      );
      setAllAlertInvoices((prev) =>
        prev.map((item) => (item.id === inv.id ? { ...item, ...patch } : item)),
      );
      setOpenUnpaidInvoices((prev) =>
        prev.map((item) => (item.id === inv.id ? { ...item, ...patch } : item)),
      );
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
      setSelectedInvoice((prev) =>
        prev?.id === inv.id ? { ...prev, ...patch } : prev,
      );
      try {
        const savedValidation = await markInvoiceExtractionReviewed(inv, user.uid);
        const savedPatch = { extractionValidation: savedValidation };
        setOlderInvoices((prev) =>
          prev.map((item) => (item.id === inv.id ? { ...item, ...savedPatch } : item)),
        );
        setAllAlertInvoices((prev) =>
          prev.map((item) => (item.id === inv.id ? { ...item, ...savedPatch } : item)),
        );
        setOpenUnpaidInvoices((prev) =>
          prev.map((item) => (item.id === inv.id ? { ...item, ...savedPatch } : item)),
        );
        setData((prev) =>
          prev
            ? {
              ...prev,
              invoices: prev.invoices.map((item) =>
                item.id === inv.id ? { ...item, ...savedPatch } : item,
              ),
            }
            : prev,
        );
        setSelectedInvoice((prev) =>
          prev?.id === inv.id ? { ...prev, ...savedPatch } : prev,
        );
      } catch {
        setLedgerError(l.statusUpdateError);
      }
    },
    [l.statusUpdateError, user.uid],
  );

  const handleDismissDuplicate = useCallback(
    async (inv: InvoiceRecord) => {
      setLedgerError(null);
      setRemovingDuplicateIds((prev) => {
        if (prev[inv.id]) return prev;
        return { ...prev, [inv.id]: true };
      });
      const patch = { duplicateDismissed: true, isDuplicate: false };
      setOlderInvoices((prev) =>
        prev.map((item) => (item.id === inv.id ? { ...item, ...patch } : item)),
      );
      setAllAlertInvoices((prev) =>
        prev.map((item) => (item.id === inv.id ? { ...item, ...patch } : item)),
      );
      setOpenUnpaidInvoices((prev) =>
        prev.map((item) => (item.id === inv.id ? { ...item, ...patch } : item)),
      );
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
      setSelectedInvoice((prev) =>
        prev?.id === inv.id ? { ...prev, ...patch } : prev,
      );
      try {
        await dismissDuplicateInvoiceFlag(inv.id, user.uid, inv._docPaths);
      } catch {
        setLedgerError(l.statusUpdateError);
      } finally {
        setRemovingDuplicateIds((prev) => {
          const next = { ...prev };
          delete next[inv.id];
          return next;
        });
      }
    },
    [user.uid, l.statusUpdateError],
  );

  const handleRemoveDuplicate = useCallback(
    async (inv: InvoiceRecord) => {
      const targetId = inv.id;
      setLedgerError(null);
      setRemovingDuplicateIds((prev) => {
        if (prev[targetId]) return prev;
        return { ...prev, [targetId]: true };
      });
      if (liveInvoicesRef.current) {
        liveInvoicesRef.current = liveInvoicesRef.current.filter(
          (item) => item.id !== targetId,
        );
      }
      if (olderInvoicesRef.current.length > 0) {
        olderInvoicesRef.current = olderInvoicesRef.current.filter(
          (item) => item.id !== targetId,
        );
      }
      setOlderInvoices((prev) => prev.filter((item) => item.id !== targetId));
      setAllAlertInvoices((prev) => prev.filter((item) => item.id !== targetId));
      setOpenUnpaidInvoices((prev) => prev.filter((item) => item.id !== targetId));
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
      setExpandedInvoiceIds((prev) => {
        if (!prev[targetId]) return prev;
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
      setSelectedInvoiceIds((prev) => {
        if (!prev.has(targetId)) return prev;
        const next = new Set(prev);
        next.delete(targetId);
        return next;
      });
      try {
        await deleteInvoiceRecord(targetId, user.uid, inv._docPaths);
        void recalculateStoreStats(user.uid)
          .then((updated) => {
            if (!isPortalSigningOut()) setStoreStats(updated);
          })
          .catch(() => { });
      } catch {
        setLedgerError(l.statusUpdateError);
      } finally {
        setRemovingDuplicateIds((prev) => {
          const next = { ...prev };
          delete next[targetId];
          return next;
        });
      }
    },
    [user.uid, l.statusUpdateError],
  );

  const openInvoiceDetailModal = useCallback(
    (inv: InvoiceRecord) => {
      setSelectedInvoice(inv);
      void fetchReceiptDetails(inv.id, currencyRef.current).then((fresh) => {
        if (!fresh) return;
        setSelectedInvoice((prev) => (prev?.id === fresh.id ? fresh : prev));
      });
    },
    [],
  );

  const openInvoiceEditModal = useCallback(
    (inv: InvoiceRecord) => {
      setInvoiceModalMode('edit');
      setEditingInvoice(inv);
      void fetchReceiptDetails(inv.id, currencyRef.current).then((fresh) => {
        if (!fresh) return;
        setEditingInvoice((prev) => (prev?.id === fresh.id ? fresh : prev));
      });
    },
    [],
  );

  const handleLoadOlderInvoices = async () => {
    if (
      loadingOlderInvoices ||
      (!data?.invoices?.length && !lastVisibleDocRef.current)
    ) {
      return;
    }
    if (allAlertInvoices.length > 0 && filteredInvoices.length > visibleCount) {
      setVisibleCount((prev) => prev + 25);
      return;
    }
    const currentList = data?.invoices ?? [];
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
        ownerField: primaryOwnerFieldRef.current,
      });
      if (page.lastDoc) {
        lastVisibleDocRef.current = page.lastDoc;
      }
      setHasMoreOlderInvoices(page.hasMore);
      setVisibleCount((prev) => prev + 25);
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

  const allInvoicesForAlerts = useMemo(() => {
    const now = new Date();
    const todayStartMs = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    ).getTime();
    const byId = new Map<string, InvoiceRecord>();
    for (const inv of allAlertInvoices) {
      if (isInvoiceDeleted(inv.id)) continue;
      byId.set(inv.id, {
        ...inv,
        scannedByActor: resolveInvoiceScannedByDisplay(inv, staffCodeLabels),
        status: isImmediatePaymentTerms(
          resolveEffectiveTermsForInvoice(inv, supplierTermsByKey),
        )
          ? 'paid'
          : resolveEffectiveInvoiceStatus(inv, supplierTermsByKey, todayStartMs),
      });
    }
    for (const inv of resolvedInvoices) {
      if (isInvoiceDeleted(inv.id)) continue;
      byId.set(inv.id, inv);
    }
    return Array.from(byId.values());
  }, [allAlertInvoices, resolvedInvoices, staffCodeLabels, supplierTermsByKey, todayKey]);

  const skuAliasesBySupplier = useMemo(() => {
    const map = new Map<string, Record<string, string>>();
    for (const sup of data?.suppliers ?? []) {
      const supKey = String(sup.name || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
      if (supKey && sup.skuAliases && Object.keys(sup.skuAliases).length > 0) {
        map.set(supKey, sup.skuAliases);
      }
    }
    return map;
  }, [data?.suppliers]);

  const {
    alertsByReceiptId: priceAlertsByInvoiceId,
    priceIncreaseCount: totalPriceHikeAlerts,
  } = useMemo(() => {
    return evaluateLedgerAlerts(allInvoicesForAlerts, {
      lang,
      skuAliasesBySupplier,
    });
  }, [allInvoicesForAlerts, lang, skuAliasesBySupplier]);

  const verifySummary = useMemo(() => {
    let total = 0;
    let priceCount = 0;
    let reviewCount = 0;
    for (const inv of data?.invoices ?? []) {
      const hasPrice = (priceAlertsByInvoiceId.get(inv.id)?.priceCheckCount ?? 0) > 0;
      const hasReview = inv.extractionValidation?.needsReview === true;
      if (hasPrice) priceCount += 1;
      if (hasReview) reviewCount += 1;
      if (hasPrice || hasReview) total += 1;
    }
    return { total, priceCount, reviewCount };
  }, [data?.invoices, priceAlertsByInvoiceId]);

  const filteredInvoices = useMemo(() => {
    if (!data?.invoices) return [];
    const hasTextQuery = Boolean(debouncedSearchQuery.trim());
    const hasAdv = activeAdvancedFilterCount > 0;
    const combinedFilters =
      hasTextQuery || hasAdv
        ? {
          text: debouncedSearchQuery,
          accountNumber: advancedFilters.accountNumber,
          itemKeyword: advancedFilters.itemKeyword,
          minAmount: advancedFilters.minAmount,
          maxAmount: advancedFilters.maxAmount,
          dateFrom: advancedFilters.dateFrom,
          dateTo: advancedFilters.dateTo,
          hasAlert: advancedFilters.hasAlert ? true : null,
        }
        : null;
    const parseDateMs = (raw: string) => parseLocalCalendarDateMs(raw) ?? 0;

    const sourceList = (
      allInvoicesForAlerts.length > 0 ? allInvoicesForAlerts : resolvedInvoices
    ).filter((inv) => !isInvoiceDeleted(inv.id));

    const filtered = sourceList.filter((inv) => {
      const isImmediate = isImmediatePaymentTerms(
        resolveEffectiveTermsForInvoice(inv, supplierTermsByKey),
      );
      const normalizedStatus = isImmediate ? 'paid' : getNormalizedInvoiceStatus(inv);
      const alertSummary = priceAlertsByInvoiceId.get(inv.id);
      const paymentStatus =
        isImmediate || isSettledOrNonPayable(inv)
          ? 'paid'
          : resolveInvoicePaymentStatus(inv, {
              supplierTermsMap: supplierTermsByKey,
              dueSoonDays: 7,
            });
      const hasPriceCheck = (alertSummary?.priceCheckCount ?? 0) > 0;
      const needsReview = inv.extractionValidation?.needsReview === true;
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'priceHike'
          ? (alertSummary?.priceHikeCount ?? 0) > 0
          : statusFilter === 'priceCheck'
            ? hasPriceCheck || needsReview
            : statusFilter === 'due_soon'
              ? paymentStatus === 'due_today' || paymentStatus === 'due_soon'
              : statusFilter === 'due_today'
                ? paymentStatus === 'due_today'
                : statusFilter === 'overdue'
                  ? paymentStatus === 'overdue'
                  : normalizedStatus === statusFilter);
      if (!matchesStatus) return false;
      if (advancedFilters.customerName.trim()) {
        const needle = advancedFilters.customerName.trim().toLowerCase();
        const rawInv = inv as unknown as Record<string, unknown>;
        const customerObj =
          rawInv.customer && typeof rawInv.customer === 'object'
            ? (rawInv.customer as Record<string, unknown>)
            : null;
        const candidates = [
          rawInv.customerName,
          rawInv.buyerName,
          rawInv.clientName,
          rawInv.billToName,
          rawInv.billTo,
          customerObj?.name,
          rawInv.receiverName,
          rawInv.recipientName,
        ];
        const matchesCustomer = candidates.some(
          (v) => typeof v === 'string' && v.trim().toLowerCase().includes(needle),
        );
        if (!matchesCustomer) return false;
      }
      if (!combinedFilters) return true;
      return matchesLedgerSearch(inv, combinedFilters, {
        priceHikeCount: alertSummary?.priceHikeCount ?? 0,
        priceCheckCount: alertSummary?.priceCheckCount ?? 0,
        needsReview: Boolean(inv.extractionValidation?.needsReview),
        paymentStatus,
        supplierTermsMap: supplierTermsByKey,
      });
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
  }, [data?.invoices, resolvedInvoices, allInvoicesForAlerts, priceAlertsByInvoiceId, debouncedSearchQuery, advancedFilters, activeAdvancedFilterCount, statusFilter, sortField, sortDirection, supplierTermsByKey, todayKey]);

  const displayedInvoices = useMemo(
    () => filteredInvoices.slice(0, visibleCount),
    [filteredInvoices, visibleCount],
  );
  const hasMoreRows =
    filteredInvoices.length > visibleCount ||
    (hasMoreOlderInvoices && allAlertInvoices.length === 0);

  useEffect(() => {
    return () => {
      if (highlightResetTimerRef.current) {
        clearTimeout(highlightResetTimerRef.current);
        highlightResetTimerRef.current = null;
      }
      if (highlightScrollRafRef.current !== null) {
        cancelAnimationFrame(highlightScrollRafRef.current);
        highlightScrollRafRef.current = null;
      }
    };
  }, []);

  const handleViewExistingInvoice = useCallback((existingInv: InvoiceRecord) => {
    const cleanId = String(existingInv?.id || '').trim();
    if (!cleanId) return;
    setUploadFile(null);
    setEditingInvoice(null);
    setInvoiceModalMode('edit');
    setSelectedInvoice(null);
    setShowAdvancedSearchPopover(false);
    setBulkDeleteModalOpen(false);
    setSelectedInvoiceIds(new Set());
    setSearchQuery('');
    setDebouncedSearchQuery('');
    clearAdvancedFilters();
    setStatusFilter('all');
    setPendingHighlight({ id: cleanId, nonce: Date.now() });
  }, [clearAdvancedFilters]);

  const toggleSelectInvoice = useCallback((id: string) => {
    if (deletingInProgressRef.current) return;
    setSelectedInvoiceIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const clearSelectedInvoices = useCallback(() => {
    if (deletingInProgressRef.current) return;
    setSelectedInvoiceIds(new Set());
  }, []);

  const displayedSelectedCount = useMemo(() => {
    if (selectedInvoiceIds.size === 0 || displayedInvoices.length === 0) return 0;
    let count = 0;
    for (let i = 0; i < displayedInvoices.length; i += 1) {
      if (selectedInvoiceIds.has(displayedInvoices[i].id)) count += 1;
    }
    return count;
  }, [displayedInvoices, selectedInvoiceIds]);

  const allDisplayedSelected =
    displayedInvoices.length > 0 &&
    displayedSelectedCount === displayedInvoices.length;
  const someDisplayedSelected =
    displayedSelectedCount > 0 && !allDisplayedSelected;

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = someDisplayedSelected;
    }
  }, [someDisplayedSelected]);

  useEffect(() => {
    if (deletingInProgressRef.current) return;
    setSelectedInvoiceIds((prev) => {
      if (prev.size === 0) return prev;
      const visibleIds = new Set(filteredInvoices.map((inv) => inv.id));
      let changed = false;
      const next = new Set<string>();
      prev.forEach((id) => {
        if (visibleIds.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [filteredInvoices]);

  const toggleSelectDisplayedInvoices = useCallback(() => {
    if (deletingInProgressRef.current) return;
    setSelectedInvoiceIds((prev) => {
      const next = new Set(prev);
      if (allDisplayedSelected) {
        displayedInvoices.forEach((inv) => next.delete(inv.id));
      } else {
        displayedInvoices.forEach((inv) => next.add(inv.id));
      }
      return next;
    });
  }, [allDisplayedSelected, displayedInvoices]);

  const selectAllFilteredInvoices = useCallback(() => {
    if (deletingInProgressRef.current) return;
    setSelectedInvoiceIds(new Set(filteredInvoices.map((inv) => inv.id)));
  }, [filteredInvoices]);

  const selectedInvoicesForBulkDelete = useMemo(() => {
    if (selectedInvoiceIds.size === 0) return [];
    const byId = new Map<string, InvoiceRecord>();
    const pools = [allInvoicesForAlerts, resolvedInvoices, data?.invoices ?? []];
    for (const pool of pools) {
      for (const inv of pool) {
        if (selectedInvoiceIds.has(inv.id) && !byId.has(inv.id)) {
          byId.set(inv.id, inv);
        }
      }
    }
    return Array.from(byId.values());
  }, [selectedInvoiceIds, allInvoicesForAlerts, resolvedInvoices, data?.invoices]);

  const handleConfirmBulkDelete = useCallback(async () => {
    if (
      bulkDeleting ||
      deletingInProgressRef.current ||
      selectedInvoicesForBulkDelete.length === 0
    ) {
      return;
    }
    const targets = selectedInvoicesForBulkDelete;
    deletingInProgressRef.current = true;
    setBulkDeleting(true);
    setLedgerError(null);

    const succeededIds = new Set<string>();
    const failedIds = new Set<string>();

    try {
      const CONCURRENCY = 3;
      for (let i = 0; i < targets.length; i += CONCURRENCY) {
        const chunk = targets.slice(i, i + CONCURRENCY);
        const results = await Promise.allSettled(
          chunk.map((inv) =>
            deleteInvoiceRecord(inv.id, user.uid, inv._docPaths, { skipStatsDelta: true }),
          ),
        );
        results.forEach((res, idx) => {
          const targetInv = chunk[idx];
          if (res.status === 'fulfilled') {
            succeededIds.add(targetInv.id);
          } else {
            failedIds.add(targetInv.id);
          }
        });
      }

      if (succeededIds.size > 0) {
        if (liveInvoicesRef.current) {
          liveInvoicesRef.current = liveInvoicesRef.current.filter(
            (item) => !succeededIds.has(item.id),
          );
        }
        if (olderInvoicesRef.current.length > 0) {
          olderInvoicesRef.current = olderInvoicesRef.current.filter(
            (item) => !succeededIds.has(item.id),
          );
        }
        setOlderInvoices((prev) => prev.filter((item) => !succeededIds.has(item.id)));
        setAllAlertInvoices((prev) => prev.filter((item) => !succeededIds.has(item.id)));
        setOpenUnpaidInvoices((prev) => prev.filter((item) => !succeededIds.has(item.id)));
        setData((prev) =>
          prev
            ? {
              ...prev,
              invoices: prev.invoices.filter((item) => !succeededIds.has(item.id)),
            }
            : prev,
        );
        setSelectedInvoice((prev) => (prev && succeededIds.has(prev.id) ? null : prev));
        setEditingInvoice((prev) => (prev && succeededIds.has(prev.id) ? null : prev));
        setExpandedInvoiceIds((prev) => {
          let changed = false;
          const next = { ...prev };
          succeededIds.forEach((id) => {
            if (next[id]) {
              delete next[id];
              changed = true;
            }
          });
          return changed ? next : prev;
        });

        void recalculateStoreStats(user.uid)
          .then((updated) => {
            if (!isPortalSigningOut()) setStoreStats(updated);
          })
          .catch(() => { });
      }

      if (failedIds.size > 0) {
        setSelectedInvoiceIds(new Set(failedIds));
        setLedgerError(
          lang === 'zh'
            ? `已删除 ${succeededIds.size}/${targets.length} 张发票，另有 ${failedIds.size} 张删除失败，请稍后重试。`
            : `Deleted ${succeededIds.size} of ${targets.length} invoices; ${failedIds.size} failed. Please try again.`,
        );
      } else {
        setSelectedInvoiceIds(new Set());
      }
      setBulkDeleteModalOpen(false);
    } catch {
      setLedgerError(l.statusUpdateError);
      setBulkDeleteModalOpen(false);
    } finally {
      deletingInProgressRef.current = false;
      setBulkDeleting(false);
    }
  }, [bulkDeleting, selectedInvoicesForBulkDelete, user.uid, lang, l.statusUpdateError]);

  useEffect(() => {
    if (!pendingHighlight) return;
    if (
      statusFilter !== 'all' ||
      debouncedSearchQuery.trim() !== '' ||
      activeAdvancedFilterCount > 0
    ) {
      return;
    }
    const targetIdx = filteredInvoices.findIndex(
      (inv) => inv.id === pendingHighlight.id,
    );
    if (targetIdx < 0) {
      if (hasMoreOlderInvoices && !loadingOlderInvoices) {
        if (highlightLoadMoreRef.current.nonce !== pendingHighlight.nonce) {
          highlightLoadMoreRef.current = {
            nonce: pendingHighlight.nonce,
            attempts: 0,
          };
        }
        if (highlightLoadMoreRef.current.attempts < 10) {
          highlightLoadMoreRef.current.attempts += 1;
          void handleLoadOlderInvoices();
        } else {
          setPendingHighlight(null);
        }
      } else if (!loadingOlderInvoices) {
        setPendingHighlight(null);
      }
      return;
    }

    if (targetIdx >= visibleCount) {
      setVisibleCount((prev) => Math.max(prev, targetIdx + 10));
      return;
    }

    const targetId = pendingHighlight.id;
    setPendingHighlight(null);

    if (highlightResetTimerRef.current) {
      clearTimeout(highlightResetTimerRef.current);
      highlightResetTimerRef.current = null;
    }
    if (highlightScrollRafRef.current !== null) {
      cancelAnimationFrame(highlightScrollRafRef.current);
      highlightScrollRafRef.current = null;
    }

    setHighlightedInvoiceId(targetId);
    highlightScrollRafRef.current = requestAnimationFrame(() => {
      highlightScrollRafRef.current = null;
      const rows = document.querySelectorAll<HTMLTableRowElement>(
        'tr[data-ledger-row-id]',
      );
      for (const row of rows) {
        if (row.dataset.ledgerRowId === targetId) {
          row.scrollIntoView({ behavior: 'smooth', block: 'center' });
          break;
        }
      }
    });

    highlightResetTimerRef.current = setTimeout(() => {
      highlightResetTimerRef.current = null;
      setHighlightedInvoiceId((prev) => (prev === targetId ? null : prev));
    }, 3000);
  }, [
    pendingHighlight,
    statusFilter,
    debouncedSearchQuery,
    activeAdvancedFilterCount,
    filteredInvoices,
    visibleCount,
    hasMoreOlderInvoices,
    loadingOlderInvoices,
  ]);

  useEffect(() => {
    return () => {
      if (highlightResetTimerRef.current) {
        clearTimeout(highlightResetTimerRef.current);
        highlightResetTimerRef.current = null;
      }
      if (highlightScrollRafRef.current !== null) {
        cancelAnimationFrame(highlightScrollRafRef.current);
        highlightScrollRafRef.current = null;
      }
    };
  }, []);

  const handleDismissInvoiceAlert = useCallback(
    async (inv: InvoiceRecord, alertType: 'priceHike' | 'priceCheck') => {
      const patch =
        alertType === 'priceHike'
          ? { priceHikeDismissed: true }
          : { priceCheckDismissed: true };
      setOlderInvoices((prev) =>
        prev.map((item) => (item.id === inv.id ? { ...item, ...patch } : item)),
      );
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
      setAllAlertInvoices((prev) =>
        prev.map((item) => (item.id === inv.id ? { ...item, ...patch } : item)),
      );
      try {
        await dismissInvoicePriceAlert(inv.id, alertType);
      } catch {
        setLedgerError(l.statusUpdateError);
      }
    },
    [l.statusUpdateError],
  );

  const kpiInvoices = useMemo(() => {
    const byId = new Map<string, InvoiceRecord>();
    for (const inv of resolvedInvoices) {
      if (!isInvoiceDeleted(inv.id)) byId.set(inv.id, inv);
    }
    for (const inv of openUnpaidInvoices) {
      if (!isInvoiceDeleted(inv.id) && !byId.has(inv.id)) {
        byId.set(inv.id, inv);
      }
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

    let overdueAmount = 0;
    let overdueCount = 0;
    let dueSoonAmount = 0;
    let dueSoonCount = 0;
    let dueTodayCount = 0;
    let unpaidCount = 0;

    const parseNumericAmount = (raw: unknown): number => {
      if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
      if (typeof raw === 'string') {
        const cleaned = raw.replace(/[^0-9.-]/g, '');
        if (!cleaned || cleaned === '-' || cleaned === '.') return 0;
        const parsed = Number(cleaned);
        return Number.isFinite(parsed) ? parsed : 0;
      }
      return 0;
    };

    const resolveInvoiceAmount = (inv: InvoiceRecord): number => {
      const rec = inv as unknown as Record<string, unknown>;
      const candidates = [
        rec.totalAmount,
        rec.grandTotal,
        inv.total,
        rec.amount,
        rec.invoiceTotal,
      ];
      for (const c of candidates) {
        if (c === undefined || c === null || c === '') continue;
        const parsed = parseNumericAmount(c);
        if (parsed > 0) return parsed;
      }
      return parseNumericAmount(inv.total);
    };

    for (const inv of allInvoices) {
      if (
        isImmediatePaymentTerms(
          resolveEffectiveTermsForInvoice(inv, supplierTermsByKey),
        ) ||
        isSettledOrNonPayable(inv)
      ) {
        continue;
      }
      const paymentStatus = resolveInvoicePaymentStatus(inv, {
        supplierTermsMap: supplierTermsByKey,
        todayStartMs,
        dueSoonDays: 7,
      });
      if (paymentStatus === 'paid' || paymentStatus === 'settled') continue;
      const amt = convertCurrency(
        resolveInvoiceAmount(inv),
        inv.currency,
        settingsForm.currency,
        usdRates,
      );
      if (paymentStatus === 'overdue') {
        overdueAmount += amt;
        overdueCount += 1;
      } else if (paymentStatus === 'due_today' || paymentStatus === 'due_soon') {
        dueSoonAmount += amt;
        dueSoonCount += 1;
        if (paymentStatus === 'due_today') {
          dueTodayCount += 1;
        }
      }
      unpaidCount += 1;
    }

    const hasCompleteClientWindow =
      Boolean(data?.invoices) &&
      allInvoices.length < 500 &&
      (storeStats?.totalInvoicesCount ?? 0) < 500;

    if (storeStats && !hasCompleteClientWindow && allInvoices.length > 0) {
      return {
        totalSavedCount: storeStats.totalInvoicesCount,
        unpaidCount: storeStats.unpaidCount,
        overdueAmount: convertCurrency(
          storeStats.overdueTotal,
          'JMD',
          settingsForm.currency,
          usdRates,
        ),
        overdueCount: storeStats.overdueCount,
        dueSoonAmount: convertCurrency(
          storeStats.dueWithin7DaysTotal,
          'JMD',
          settingsForm.currency,
          usdRates,
        ),
        dueSoonCount: storeStats.dueWithin7DaysCount,
        dueTodayCount,
      };
    }

    return {
      totalSavedCount:
        allInvoices.length === 0
          ? 0
          : hasCompleteClientWindow
            ? allInvoices.length
            : (fallbackSavedCount ?? allInvoices.length),
      unpaidCount,
      overdueAmount,
      overdueCount,
      dueSoonAmount,
      dueSoonCount,
      dueTodayCount,
    };
  }, [kpiInvoices, storeStats, fallbackSavedCount, supplierTermsByKey, settingsForm.currency, usdRates, data?.invoices, todayKey]);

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
      void recalculateStoreStats(user.uid).catch(() => { });
    }
  }, [
    user?.uid,
    storeStats,
    resolvedInvoices.length,
    recalculatingKpis,
  ]);

  const handleRecalculateKpis = async () => {
    if (!user?.uid || recalculatingKpis) return;
    setRecalculatingKpis(true);
    try {
      const updated = await recalculateStoreStats(user.uid);
      setStoreStats(updated);
    } catch (err) {
      setLedgerError(
        formatFriendlyErrorMessage(err, 'Failed to recalculate KPIs.', lang),
      );
    } finally {
      setRecalculatingKpis(false);
    }
  };

  const toggleExpandInvoice = useCallback((id: string) => {
    setExpandedInvoiceIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const openConfirmPaidModal = useCallback((inv: InvoiceRecord) => {
    setConfirmPaidInvoice(inv);
    setConfirmPaidRef(normalizePaymentRef(inv.paymentConfirmationNumber) || '');
    setConfirmPaidError(null);
  }, []);

  const handleConfirmPaidSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmPaidInvoice || savingConfirmPaid) return;
    const trimmedRef = normalizePaymentRef(confirmPaidRef) || '';
    if (!trimmedRef) {
      setConfirmPaidError(
        lang === 'zh'
          ? '请输入确认号 / 付款参考号。'
          : 'Please enter a Confirmation # / Payment Ref#.',
      );
      return;
    }

    const target = confirmPaidInvoice;
    setSavingConfirmPaid(true);
    setConfirmPaidError(null);
    try {
      await updateInvoicePaidStatus(
        target.id,
        true,
        trimmedRef,
        user.uid,
        target._docPaths,
      );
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

  const openStatusModal = useCallback((inv: InvoiceRecord) => {
    setStatusModalInvoice(inv);
    setStatusModalTarget(
      isImmediatePaymentTerms(
        resolveEffectiveTermsForInvoice(inv, supplierTermsByKey),
      ) || inv.status === 'paid'
        ? 'paid'
        : 'due',
    );
    setStatusModalRef(normalizePaymentRef(inv.paymentConfirmationNumber) || '');
    setStatusModalError(null);
  }, [resolveEffectiveTermsForInvoice, supplierTermsByKey]);

  const handleStatusModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusModalInvoice || savingStatusModal) return;
    const target = statusModalInvoice;
    const effectiveTerms = resolveEffectiveTermsForInvoice(target, supplierTermsByKey);
    const isTargetImmediate = isImmediatePaymentTerms(effectiveTerms);
    if (isTargetImmediate && statusModalTarget !== 'paid') {
      const termLabel = String(effectiveTerms || 'COD').trim().toUpperCase();
      setStatusModalError(
        lang === 'zh'
          ? `请先在“编辑发票”中将付款账期从 ${termLabel} 修改为其他账期，再标记为未付款。`
          : `Change Credit Terms from ${termLabel} to mark Unpaid.`,
      );
      return;
    }
    const nextPaid = isTargetImmediate || statusModalTarget === 'paid';
    const trimmedRef = normalizePaymentRef(statusModalRef) || '';
    if (nextPaid && !trimmedRef) {
      setStatusModalError(
        lang === 'zh'
          ? '请输入确认号 / 付款参考号。'
          : 'Please enter a Confirmation # / Payment Ref#.',
      );
      return;
    }

    setSavingStatusModal(true);
    setStatusModalError(null);
    try {
      await updateInvoicePaidStatus(
        target.id,
        nextPaid,
        nextPaid ? trimmedRef : null,
        user.uid,
        target._docPaths,
      );
      const now = new Date();
      const todayStartMs = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
      ).getTime();
      setData((prev) =>
        prev
          ? {
            ...prev,
            invoices: prev.invoices.map((item) =>
              item.id === target.id
                ? {
                  ...item,
                  status: nextPaid
                    ? 'paid'
                    : resolveEffectiveInvoiceStatus(
                        {
                          ...item,
                          status: 'due',
                        },
                        supplierTermsByKey,
                        todayStartMs,
                      ),
                  paymentConfirmationNumber: nextPaid ? trimmedRef : undefined,
                }
                : item,
            ),
          }
          : prev,
      );
      setStatusModalInvoice(null);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[AdminDashboard] Update Payment Status failed:', {
        invoiceId: target.id,
        code,
        message: msg,
      });
      setStatusModalError(
        msg ? `${l.statusUpdateError} (${code ? `${code}: ` : ''}${msg})` : l.statusUpdateError,
      );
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
      await updateInvoicePaidStatus(
        inv.id,
        false,
        null,
        user.uid,
        inv._docPaths,
      );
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
    setOlderInvoices((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
    setAllAlertInvoices((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
    setOpenUnpaidInvoices((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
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
    setAllAlertInvoices((prev) => [
      created,
      ...prev.filter((item) => item.id !== created.id),
    ]);
  };

  const tier: PlanTier = normalizePlanTier(data?.tier ?? cachedTier);
  const activeLimits = TIER_LIMITS[tier] ?? TIER_LIMITS.starter;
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
  const scanBarTheme = useMemo(
    () => getScanUsageBarTheme(data?.scanCount ?? 0, activeLimits.scanLimit),
    [data?.scanCount, activeLimits.scanLimit],
  );
  const scanPct = scanBarTheme.pct;

  const showUnlinkedAppleEmptyBanner = (() => {
    if (dismissedAppleLinkBanner || loading || data === null) return false;
    if (appleLinked) return false;
    const providerIds = (user?.providerData || [])
      .map((p) => p?.providerId)
      .filter(Boolean);
    const isAppleOnly =
      providerIds.length > 0 && providerIds.every((id) => id === 'apple.com');
    if (!isAppleOnly) return false;
    const isPrivateRelay = String(user?.email || '')
      .toLowerCase()
      .endsWith('@privaterelay.appleid.com');
    const hasNoLedgerData =
      (data.suppliers?.length ?? 0) === 0 &&
      (data.invoices?.length ?? 0) === 0 &&
      kpiInvoices.length === 0;
    return hasNoLedgerData || (isPrivateRelay && kpiInvoices.length === 0);
  })();

  return (
    <section className="min-h-[calc(100dvh-72px)] w-full max-w-full overflow-x-clip bg-[#F8FAFC] py-8 sm:py-12">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        {showUnlinkedAppleEmptyBanner && (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] px-4 py-3.5 text-xs text-[#0F172A] shadow-2xs">
            <div className="min-w-0 flex-1">
              <p className="font-bold text-[#1C608C]">
                {lang === 'zh'
                  ? '正在寻找原有的 Google 或邮箱账本？'
                  : 'Looking for your existing Google or Email ledger?'}
              </p>
              <p className="mt-1 font-medium leading-relaxed text-[#334155]">
                {lang === 'zh'
                  ? '您当前通过 Apple 登录，且此账号下暂无发票。如果您已有 Google 或邮箱 BIM 账号，请先切换并登录原账号，然后在「企业资料与账号」中点击「绑定 Apple ID」即可同步。'
                  : "You're signed in with Apple on an empty ledger. Switch to your original Google or Email account first, then link your Apple ID inside Store Profile & Account."}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => (onSwitchAccount ? onSwitchAccount() : onSignOut())}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1C608C] px-3 py-1.5 text-xs font-bold text-white shadow-2xs transition hover:bg-[#164E73] cursor-pointer"
                >
                  <span>
                    {lang === 'zh' ? '切换账号并绑定 →' : 'Switch Account to Link →'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedAppleLinkBanner(true)}
                  className="inline-flex items-center rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#334155] transition hover:bg-[#F8FAFC] cursor-pointer"
                >
                  {lang === 'zh' ? '在此创建新门店' : 'Set Up New Store Here'}
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDismissedAppleLinkBanner(true)}
              aria-label={lang === 'zh' ? '关闭提示' : 'Dismiss'}
              className="shrink-0 rounded-md p-1 text-[#475569] transition hover:bg-black/5 hover:text-[#0F172A] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        {/* Portal Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-6">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl">
              {(() => {
                const resolvedName = (
                  settingsForm.businessName ||
                  storeName ||
                  ''
                ).trim();
                if (!resolvedName) return c.portalTitle;
                return lang === 'zh'
                  ? `${resolvedName} 网页端门户`
                  : `${resolvedName} Web Portal`;
              })()}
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
            multiple
            accept="image/*,application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              const selected = Array.from(e.target.files || []);
              e.target.value = '';
              if (selected.length > 0) {
                handleSelectedReceiptFiles(selected);
              }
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
                      ? '支持单张或批量上传 JPG、PNG、WebP、HEIC、PDF'
                      : 'Supports single or batch JPG, PNG, WebP, HEIC, PDF'}
                  </span>
                </div>
                {dropNotice && (
                  <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800">
                    {dropNotice}
                  </p>
                )}
              </div>
            </div>

            <div className="shrink-0">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#475569]">
                <Smartphone className="h-3.5 w-3.5 shrink-0 text-[#1C608C]" />
                <span>
                  {lang === 'zh'
                    ? 'iOS 与 Android 应用 — 即将上线'
                    : 'iOS & Android Apps — Coming Soon'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {loading && !data ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white/95 p-6 shadow-xs">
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
                    invoices={
                      allInvoicesForAlerts.length > 0
                        ? allInvoicesForAlerts
                        : resolvedInvoices
                    }
                    savedSuppliers={data?.suppliers ?? []}
                    deletedSuppliers={data?.deletedSuppliers ?? []}
                    deletedSupplierMeta={data?.deletedSupplierMeta ?? {}}
                    pausedRestockItems={data?.pausedRestockItems ?? {}}
                    dismissedPriceHikes={data?.dismissedPriceHikes ?? {}}
                    togglingPaidIds={togglingPaidIds}
                    onSuppliersChange={(nextSuppliers: SupplierProfileRecord[]) =>
                      setData((prev) =>
                        prev ? { ...prev, suppliers: nextSuppliers } : prev,
                      )
                    }
                    onDeletedSuppliersChange={(nextDeleted: string[]) =>
                      setData((prev) =>
                        prev ? { ...prev, deletedSuppliers: nextDeleted } : prev,
                      )
                    }
                    onInvoicesMerged={(updatedIds, targetSupplier) => {
                      if (updatedIds.length === 0) return;
                      const updatedSet = new Set(updatedIds);
                      setData((prev) =>
                        prev
                          ? {
                            ...prev,
                            invoices: prev.invoices.map((inv) =>
                              updatedSet.has(inv.id)
                                ? {
                                  ...inv,
                                  supplierId: targetSupplier.id,
                                  supplier: targetSupplier.name,
                                }
                                : inv,
                            ),
                          }
                          : prev,
                      );
                    }}
                    onSupplierRestored={({
                      cleanKey,
                      revertedReceiptUpdates,
                      restoredSupplier,
                    }) => {
                      const updateMap = new Map(
                        revertedReceiptUpdates.map((u) => [u.id, u]),
                      );
                      const patchInvoice = (inv: InvoiceRecord): InvoiceRecord => {
                        const u = updateMap.get(inv.id);
                        return u
                          ? {
                            ...inv,
                            supplier: u.supplier,
                            supplierId: u.supplierId,
                            mergedFromSupplierId: null,
                            mergedFromSupplierName: null,
                            mergedFromSupplierKey: null,
                          }
                          : inv;
                      };
                      if (updateMap.size > 0) {
                        if (liveInvoicesRef.current) {
                          liveInvoicesRef.current =
                            liveInvoicesRef.current.map(patchInvoice);
                        }
                        if (olderInvoicesRef.current.length > 0) {
                          olderInvoicesRef.current =
                            olderInvoicesRef.current.map(patchInvoice);
                        }
                      }
                      setData((prev) => {
                        if (!prev) return prev;
                        const nextInvoices =
                          updateMap.size > 0
                            ? prev.invoices.map(patchInvoice)
                            : prev.invoices;
                        const nextMeta = prev.deletedSupplierMeta
                          ? { ...prev.deletedSupplierMeta }
                          : undefined;
                        if (nextMeta && cleanKey) {
                          delete nextMeta[cleanKey];
                        }
                        const normClean = cleanKey.toLowerCase();
                        let nextSuppliers: SupplierProfileRecord[] =
                          prev.suppliers.map((sup) => ({
                            ...sup,
                            aliases: Array.isArray(sup.aliases)
                              ? sup.aliases.filter(
                                (a) =>
                                  String(a || '')
                                    .trim()
                                    .toLowerCase()
                                    .replace(/[^a-z0-9]/g, '') !== normClean &&
                                  a !== cleanKey,
                              )
                              : sup.aliases,
                          }));
                        if (
                          restoredSupplier &&
                          !nextSuppliers.some(
                            (s) => s.id === restoredSupplier.id,
                          )
                        ) {
                          nextSuppliers = [restoredSupplier, ...nextSuppliers];
                        }
                        return {
                          ...prev,
                          invoices: nextInvoices,
                          suppliers: nextSuppliers,
                          deletedSupplierMeta: nextMeta,
                        };
                      });
                      void loadData();
                    }}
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

            <div className={activePortalTab === 'ledger' ? 'block min-w-0' : 'hidden'}>
              <div className="min-w-0 py-2">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
                  <h2 className="text-base font-bold text-[#0F172A]">{c.ledgerTitle}</h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const statusLabel =
                          statusFilter === 'priceHike'
                            ? lang === 'zh'
                              ? '涨价提醒'
                              : 'Price Hikes'
                            : statusFilter === 'priceCheck'
                              ? lang === 'zh'
                                ? '待核对'
                                : 'Verify'
                              : statusFilter === 'due_soon'
                                ? lang === 'zh'
                                  ? '即将到期'
                                  : 'Due Soon'
                                : statusFilter === 'due_today'
                                  ? lang === 'zh'
                                    ? '今日到期'
                                    : 'Due Today'
                                  : statusFilter === 'overdue'
                                    ? c.filters[1]
                                    : statusFilter === 'due'
                                      ? c.filters[2]
                                      : statusFilter === 'paid'
                                        ? c.filters[3]
                                        : c.filters[0];
                        const sortLabel =
                          sortField === 'supplier'
                            ? `${lang === 'zh' ? '供应商' : 'Supplier'} (${sortDirection === 'asc' ? 'A–Z' : 'Z–A'})`
                            : sortField === 'dateAdded'
                              ? `${c.colDateAdded} (${sortDirection === 'desc' ? (lang === 'zh' ? '最新优先' : 'Newest First') : (lang === 'zh' ? '最早优先' : 'Oldest First')})`
                              : `${c.colDate} (${sortDirection === 'desc' ? (lang === 'zh' ? '最新优先' : 'Newest First') : (lang === 'zh' ? '最早优先' : 'Oldest First')})`;
                        const filterSummaryParts: string[] = [];
                        if (debouncedSearchQuery.trim()) {
                          filterSummaryParts.push(
                            `${lang === 'zh' ? '搜索' : 'Search'}: ${debouncedSearchQuery.trim()}`,
                          );
                        }
                        if (advancedFilters.accountNumber.trim()) {
                          filterSummaryParts.push(
                            `${lang === 'zh' ? '账号' : 'Account #'}: ${advancedFilters.accountNumber.trim()}`,
                          );
                        }
                        if (advancedFilters.customerName.trim()) {
                          filterSummaryParts.push(
                            `${lang === 'zh' ? '客户' : 'Customer'}: ${advancedFilters.customerName.trim()}`,
                          );
                        }
                        if (advancedFilters.itemKeyword.trim()) {
                          filterSummaryParts.push(
                            `${lang === 'zh' ? '商品/SKU' : 'Item/SKU'}: ${advancedFilters.itemKeyword.trim()}`,
                          );
                        }
                        if (
                          advancedFilters.minAmount.trim() ||
                          advancedFilters.maxAmount.trim()
                        ) {
                          filterSummaryParts.push(
                            `${lang === 'zh' ? '金额' : 'Total'}: ${advancedFilters.minAmount.trim() || '0'}–${advancedFilters.maxAmount.trim() || '∞'}`,
                          );
                        }
                        if (
                          advancedFilters.dateFrom.trim() ||
                          advancedFilters.dateTo.trim()
                        ) {
                          filterSummaryParts.push(
                            `${lang === 'zh' ? '日期' : 'Date'}: ${advancedFilters.dateFrom.trim() || '…'}–${advancedFilters.dateTo.trim() || '…'}`,
                          );
                        }
                        if (advancedFilters.hasAlert) {
                          filterSummaryParts.push(
                            lang === 'zh' ? '提醒/待复核' : 'Alerts/Review',
                          );
                        }
                        if (hasMoreOlderInvoices && allAlertInvoices.length === 0) {
                          filterSummaryParts.push(
                            lang === 'zh'
                              ? '仅含已加载记录（还有更早记录未加载）'
                              : 'Loaded records only (more older records available)',
                          );
                        }
                        downloadPdfStatement(
                          filteredInvoices,
                          settingsForm.businessName,
                          settingsForm.currency,
                          {
                            lang,
                            statusFilterLabel: statusLabel,
                            sortLabel,
                            activeFiltersSummary: filterSummaryParts.join(' · '),
                            supplierTermsMap: supplierTermsByKey,
                            convertAmount: (amt, srcCurr) =>
                              convertCurrency(
                                amt,
                                srcCurr || settingsForm.currency,
                                settingsForm.currency,
                                usdRates,
                              ),
                            formatAmount: (amt, srcCurr) => {
                              const converted = convertCurrency(
                                amt,
                                srcCurr || settingsForm.currency,
                                settingsForm.currency,
                                usdRates,
                              );
                              return `${settingsForm.currency}\u00A0${converted.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                            },
                            resolveScannedBy: (inv) =>
                              resolveInvoiceScannedByDisplay(
                                inv,
                                staffCodeLabels,
                              ),
                          },
                        );
                      }}
                      title={
                        hasMoreOlderInvoices && allAlertInvoices.length === 0
                          ? lang === 'zh'
                            ? '仅导出当前已加载记录，点击“加载更多记录”可包含更早发票。'
                            : 'Exports loaded records only. Click "Load more records" first to include older invoices.'
                          : undefined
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
                          {hasMoreOlderInvoices && allAlertInvoices.length === 0 && (
                            <p className="mt-1 border-t border-[#F1F5F9] px-3 pt-2 pb-1 text-[10px] leading-snug text-[#B45309]">
                              {lang === 'zh'
                                ? '提示：仅导出当前已加载记录。如需导出全部，请先点击底部“加载更多记录”。'
                                : 'Note: Exports loaded records only. Click "Load more records" below to include older invoices.'}
                            </p>
                          )}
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
                <div className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('all');
                      setSearchQuery('');
                      clearAdvancedFilters();
                    }}
                    className={`rounded-xl border px-4 py-3 text-left transition ${statusFilter === 'all' && !searchQuery.trim() && activeAdvancedFilterCount === 0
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
                      setStatusFilter((prev) =>
                        prev === 'due_soon' ? 'all' : 'due_soon',
                      );
                    }}
                    className={`rounded-xl border px-4 py-3 text-left transition cursor-pointer ${statusFilter === 'due_soon'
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
                </div>

                {ledgerError && (
                  <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
                    {ledgerError}
                  </div>
                )}

                {/* Dismissible In-App Overdue / Due Today Action Banner */}
                {(ledgerMetrics.overdueCount > 0 || ledgerMetrics.dueTodayCount > 0) &&
                  dismissedDueBannerDateKey !== todayKey && (
                    <div
                      className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 ${ledgerMetrics.overdueCount > 0
                        ? 'border-rose-200 bg-rose-50/90 text-rose-900'
                        : 'border-amber-200 bg-amber-50/90 text-amber-950'
                        }`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Bell
                          className={`h-4 w-4 shrink-0 ${ledgerMetrics.overdueCount > 0
                            ? 'text-rose-600'
                            : 'text-amber-600'
                            }`}
                        />
                        <span className="text-xs font-semibold">
                          {lang === 'zh'
                            ? '待处理付款提醒：'
                            : 'Payment attention needed:'}
                        </span>
                        {ledgerMetrics.overdueCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery('');
                              setStatusFilter((prev) =>
                                prev === 'overdue' ? 'all' : 'overdue',
                              );
                            }}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition cursor-pointer ${statusFilter === 'overdue'
                              ? 'border-rose-600 bg-rose-600 text-white'
                              : 'border-rose-300 bg-white text-rose-700 hover:bg-rose-100'
                              }`}
                          >
                            <span>
                              {lang === 'zh'
                                ? `${ledgerMetrics.overdueCount} 笔已逾期`
                                : `${ledgerMetrics.overdueCount} overdue`}
                            </span>
                            {statusFilter === 'overdue' && (
                              <X className="h-3 w-3" />
                            )}
                          </button>
                        )}
                        {ledgerMetrics.dueTodayCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery('');
                              setStatusFilter((prev) =>
                                prev === 'due_today' ? 'all' : 'due_today',
                              );
                            }}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition cursor-pointer ${statusFilter === 'due_today'
                              ? 'border-orange-600 bg-orange-600 text-white'
                              : 'border-amber-300 bg-white text-amber-800 hover:bg-amber-100'
                              }`}
                          >
                            <span>
                              {lang === 'zh'
                                ? `${ledgerMetrics.dueTodayCount} 笔今日到期`
                                : `${ledgerMetrics.dueTodayCount} due today`}
                            </span>
                            {statusFilter === 'due_today' && (
                              <X className="h-3 w-3" />
                            )}
                          </button>
                        )}
                        {(statusFilter === 'overdue' ||
                          statusFilter === 'due_today') && (
                            <button
                              type="button"
                              onClick={() => setStatusFilter('all')}
                              className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-[#475569] underline-offset-2 hover:underline cursor-pointer"
                            >
                              {lang === 'zh' ? '显示全部' : 'Show all'}
                            </button>
                          )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setDismissedDueBannerDateKey(todayKey)}
                        aria-label={
                          lang === 'zh' ? '关闭提醒横幅' : 'Dismiss reminder banner'
                        }
                        title={lang === 'zh' ? '今日不再提示' : 'Dismiss for today'}
                        className="rounded-lg p-1 text-slate-500 transition hover:bg-white/70 hover:text-slate-800 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                {/* Search & Filter Row */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <div
                    ref={advancedSearchPopoverRef}
                    className="relative flex w-full min-w-0 items-center gap-2 sm:w-auto sm:flex-1 sm:min-w-[240px]"
                  >
                    <div className="relative min-w-0 flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                      <input
                        ref={searchInputRef}
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={c.searchPlaceholder}
                        className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2 pl-9 pr-9 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                      />
                      {searchQuery.length > 0 && (
                        <button
                          type="button"
                          aria-label={lang === 'zh' ? '清除搜索' : 'Clear search'}
                          onClick={() => {
                            setSearchQuery('');
                            searchInputRef.current?.focus();
                          }}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-slate-400 transition-colors hover:bg-slate-200/60 hover:text-slate-600 focus-visible:outline-2 focus-visible:outline-[#3B6E9C] cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowAdvancedSearchPopover((prev) => !prev)}
                      aria-expanded={showAdvancedSearchPopover}
                      aria-haspopup="dialog"
                      title={lang === 'zh' ? '高级搜索与筛选' : 'Advanced Search & Filters'}
                      aria-label={
                        lang === 'zh'
                          ? activeAdvancedFilterCount > 0
                            ? `高级搜索筛选，已启用 ${activeAdvancedFilterCount} 项`
                            : '打开高级搜索筛选'
                          : activeAdvancedFilterCount > 0
                            ? `Advanced search filters, ${activeAdvancedFilterCount} active`
                            : 'Open advanced search filters'
                      }
                      className={`relative inline-flex h-[34px] w-[36px] shrink-0 items-center justify-center rounded-xl border transition-colors cursor-pointer ${activeAdvancedFilterCount > 0 || showAdvancedSearchPopover
                        ? 'border-[#3B6E9C] bg-[#3B6E9C] text-white'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#CBD5E1] hover:bg-white hover:text-[#0F172A]'
                        }`}
                    >
                      <SlidersHorizontal className="h-4 w-4" />
                      {activeAdvancedFilterCount > 0 && (
                        <span className="absolute -right-1.5 -top-1.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full border border-white bg-amber-600 px-1 text-[10px] font-extrabold leading-none text-white tabular-nums">
                          {activeAdvancedFilterCount}
                        </span>
                      )}
                    </button>

                    {showAdvancedSearchPopover && (
                      <div
                        role="dialog"
                        aria-label={lang === 'zh' ? '高级搜索筛选' : 'Advanced search filters'}
                        className="absolute left-0 top-full z-40 mt-2 w-full min-w-[300px] max-w-[390px] rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xl"
                      >
                        <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
                          <div>
                            <p className="text-xs font-extrabold text-[#0F172A]">
                              {lang === 'zh' ? '高级搜索与筛选' : 'Advanced Search'}
                            </p>
                            <p className="text-[11px] text-[#64748B]">
                              {lang === 'zh'
                                ? '支持账号、商品/SKU、金额区间与日期'
                                : 'Filter by Account #, SKU/item, total, or date'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowAdvancedSearchPopover(false)}
                            aria-label={lang === 'zh' ? '关闭' : 'Close'}
                            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="mt-3 space-y-3">
                          <div>
                            <label className="block text-[11px] font-bold text-[#334155]">
                              {lang === 'zh' ? '账号 (Account #)' : 'Account #'}
                            </label>
                            <input
                              type="text"
                              value={advancedFilters.accountNumber}
                              onChange={(e) =>
                                setAdvancedFilters((prev) => ({
                                  ...prev,
                                  accountNumber: e.target.value,
                                }))
                              }
                              placeholder={lang === 'zh' ? '例如：AC-8821' : 'e.g. AC-8821'}
                              className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-[#334155]">
                              {lang === 'zh' ? '客户名称' : 'Customer Name'}
                            </label>
                            <input
                              type="text"
                              value={advancedFilters.customerName}
                              onChange={(e) =>
                                setAdvancedFilters((prev) => ({
                                  ...prev,
                                  customerName: e.target.value,
                                }))
                              }
                              placeholder={
                                lang === 'zh'
                                  ? '例如：王先生 / 公司名'
                                  : 'e.g. Customer or buyer name'
                              }
                              className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-[#334155]">
                              {lang === 'zh' ? '商品 / SKU / 重量' : 'Line Item / SKU / Weight'}
                            </label>
                            <input
                              type="text"
                              value={advancedFilters.itemKeyword}
                              onChange={(e) =>
                                setAdvancedFilters((prev) => ({
                                  ...prev,
                                  itemKeyword: e.target.value,
                                }))
                              }
                              placeholder={
                                lang === 'zh'
                                  ? '例如：20KG、WATA、SKU 编码'
                                  : 'e.g. 20KG, WATA, SKU code'
                              }
                              className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-[#334155]">
                              {lang === 'zh'
                                ? `金额区间 (${settingsForm.currency || 'JMD'})`
                                : `Total Range (${settingsForm.currency || 'JMD'})`}
                            </label>
                            <div className="mt-1 grid grid-cols-2 gap-2">
                              <input
                                type="text"
                                inputMode="decimal"
                                value={advancedFilters.minAmount}
                                onChange={(e) =>
                                  setAdvancedFilters((prev) => ({
                                    ...prev,
                                    minAmount: e.target.value,
                                  }))
                                }
                                placeholder={lang === 'zh' ? '最低金额' : 'Min Total'}
                                className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                              />
                              <input
                                type="text"
                                inputMode="decimal"
                                value={advancedFilters.maxAmount}
                                onChange={(e) =>
                                  setAdvancedFilters((prev) => ({
                                    ...prev,
                                    maxAmount: e.target.value,
                                  }))
                                }
                                placeholder={lang === 'zh' ? '最高金额' : 'Max Total'}
                                className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-[#334155]">
                              {lang === 'zh' ? '发票日期区间' : 'Invoice Date Range'}
                            </label>
                            <div className="mt-1 grid grid-cols-2 gap-2">
                              <DatePickerField
                                value={advancedFilters.dateFrom}
                                placeholder={lang === 'zh' ? '开始日期' : 'From'}
                                ariaLabel={lang === 'zh' ? '开始日期' : 'Date From'}
                                lang={lang}
                                align="left"
                                onChange={(nextFrom) =>
                                  setAdvancedFilters((prev) => ({
                                    ...prev,
                                    dateFrom: nextFrom,
                                    dateTo:
                                      nextFrom && prev.dateTo && nextFrom > prev.dateTo
                                        ? nextFrom
                                        : prev.dateTo,
                                  }))
                                }
                              />
                              <DatePickerField
                                value={advancedFilters.dateTo}
                                placeholder={lang === 'zh' ? '结束日期' : 'To'}
                                ariaLabel={lang === 'zh' ? '结束日期' : 'Date To'}
                                lang={lang}
                                align="right"
                                onChange={(nextTo) =>
                                  setAdvancedFilters((prev) => ({
                                    ...prev,
                                    dateTo: nextTo,
                                    dateFrom:
                                      nextTo && prev.dateFrom && nextTo < prev.dateFrom
                                        ? nextTo
                                        : prev.dateFrom,
                                  }))
                                }
                              />
                            </div>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {[
                                { id: '30d', label: lang === 'zh' ? '近30天' : 'Last 30d' },
                                { id: 'quarter', label: lang === 'zh' ? '本季度' : 'This Quarter' },
                                { id: '6m', label: lang === 'zh' ? '近6月' : 'Last 6M' },
                                { id: '12m', label: lang === 'zh' ? '近12月' : 'Last 12M' },
                                { id: 'ytd', label: lang === 'zh' ? '今年至今' : 'YTD' },
                                { id: 'clear', label: lang === 'zh' ? '清除' : 'Clear' },
                              ].map((preset) => (
                                <button
                                  key={preset.id}
                                  type="button"
                                  onClick={() => {
                                    const now = new Date();
                                    const todayIso = formatLocalISODate(now);
                                    if (preset.id === 'clear') {
                                      setAdvancedFilters((prev) => ({ ...prev, dateFrom: '', dateTo: '' }));
                                      return;
                                    }
                                    let start = now;
                                    if (preset.id === '30d') {
                                      start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
                                    } else if (preset.id === 'quarter') {
                                      start = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1);
                                    } else if (preset.id === '6m') {
                                      start = new Date(now.getFullYear(), now.getMonth() - 6, now.getDate());
                                    } else if (preset.id === '12m') {
                                      start = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
                                    } else if (preset.id === 'ytd') {
                                      start = new Date(now.getFullYear(), 0, 1);
                                    }
                                    setAdvancedFilters((prev) => ({
                                      ...prev,
                                      dateFrom: formatLocalISODate(start),
                                      dateTo: todayIso,
                                    }));
                                  }}
                                  className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-semibold text-[#475569] transition hover:border-[#3B6E9C] hover:bg-[#EFF6FF] hover:text-[#1C608C] cursor-pointer"
                                >
                                  {preset.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={advancedFilters.hasAlert}
                            onClick={() =>
                              setAdvancedFilters((prev) => ({
                                ...prev,
                                hasAlert: !prev.hasAlert,
                              }))
                            }
                            className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${advancedFilters.hasAlert
                              ? 'border-[#3B6E9C] bg-[#3B6E9C] text-white'
                              : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:border-[#CBD5E1]'
                              }`}
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <AlertTriangle
                                className={`h-3.5 w-3.5 ${advancedFilters.hasAlert ? 'text-white' : 'text-amber-600'
                                  }`}
                              />
                              {lang === 'zh'
                                ? '仅看存在提醒 / 待复核'
                                : 'Has Alert / Needs Review'}
                            </span>
                            <span
                              className={`inline-flex h-4 w-4 items-center justify-center rounded-full border ${advancedFilters.hasAlert
                                ? 'border-white bg-white text-[#3B6E9C]'
                                : 'border-slate-300 bg-white text-transparent'
                                }`}
                            >
                              <Check className="h-3 w-3" />
                            </span>
                          </button>
                        </div>

                        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3">
                          <button
                            type="button"
                            onClick={clearAdvancedFilters}
                            className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#475569] transition hover:bg-slate-50 cursor-pointer"
                          >
                            {lang === 'zh' ? '清除' : 'Clear'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowAdvancedSearchPopover(false)}
                            className="rounded-lg bg-[#3B6E9C] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#2F5B82] cursor-pointer"
                          >
                            {lang === 'zh' ? '完成' : 'Done'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { key: 'all', label: c.filters[0] },
                          { key: 'overdue', label: c.filters[1] },
                          {
                            key: 'due_soon',
                            label: lang === 'zh' ? '即将到期' : 'Due Soon',
                          },
                          { key: 'due', label: c.filters[2] },
                          { key: 'paid', label: c.filters[3] },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setStatusFilter(opt.key)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${statusFilter === opt.key
                            ? 'border-[#3B6E9C] bg-[#3B6E9C] text-white'
                            : 'border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A]'
                            }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          setStatusFilter((prev) =>
                            prev === 'priceHike' ? 'all' : 'priceHike',
                          )
                        }
                        title={lang === 'zh' ? '涨价提醒' : 'Price Hike Alerts'}
                        aria-label={lang === 'zh' ? '涨价提醒' : 'Price Hike Alerts'}
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${statusFilter === 'priceHike'
                          ? 'border-red-600 bg-red-600 text-white'
                          : 'border-red-200 bg-red-100 text-red-700 hover:bg-red-200/70'
                          }`}
                      >
                        <TrendingUp className="h-3.5 w-3.5 shrink-0" />
                        <span>{lang === 'zh' ? '涨价' : 'Price Hikes'}</span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${statusFilter === 'priceHike'
                            ? 'bg-white/25 text-white'
                            : 'bg-red-200/80 text-red-800'
                            }`}
                        >
                          {totalPriceHikeAlerts}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setStatusFilter((prev) =>
                            prev === 'priceCheck' ? 'all' : 'priceCheck',
                          )
                        }
                        title={
                          lang === 'zh'
                            ? `待核对 (${verifySummary.priceCount} 项核价 · ${verifySummary.reviewCount} 项审核)`
                            : `Verify (${verifySummary.priceCount} price · ${verifySummary.reviewCount} review)`
                        }
                        aria-label={
                          lang === 'zh'
                            ? `待核对，共 ${verifySummary.total} 条（${verifySummary.priceCount} 项核价，${verifySummary.reviewCount} 项审核）`
                            : `Verify, ${verifySummary.total} invoices (${verifySummary.priceCount} price, ${verifySummary.reviewCount} review)`
                        }
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${statusFilter === 'priceCheck'
                          ? 'border-amber-600 bg-amber-600 text-white'
                          : 'border-amber-200 bg-amber-100 text-amber-800 hover:bg-amber-200/70'
                          }`}
                      >
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>{lang === 'zh' ? '待核对' : 'Verify'}</span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${statusFilter === 'priceCheck'
                            ? 'bg-white/25 text-white'
                            : 'bg-amber-200/80 text-amber-900'
                            }`}
                        >
                          {verifySummary.total}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Multi-Select Bulk Action Bar */}
                {selectedInvoiceIds.size > 0 && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-xs font-extrabold text-[#0F172A] tabular-nums">
                        {lang === 'zh'
                          ? `已选择 ${selectedInvoiceIds.size} 条记录`
                          : `${selectedInvoiceIds.size} selected`}
                      </span>
                      {filteredInvoices.length > selectedInvoiceIds.size && (
                        <button
                          type="button"
                          onClick={selectAllFilteredInvoices}
                          disabled={bulkDeleting}
                          className="text-xs font-bold text-[#3B6E9C] underline-offset-2 hover:underline cursor-pointer disabled:opacity-50"
                        >
                          {lang === 'zh'
                            ? `全选当前筛选的全部 ${filteredInvoices.length} 条`
                            : `Select all ${filteredInvoices.length} filtered`}
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={clearSelectedInvoices}
                        disabled={bulkDeleting}
                        className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#475569] transition hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                      >
                        {lang === 'zh' ? '取消选择' : 'Clear'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setBulkDeleteModalOpen(true)}
                        disabled={bulkDeleting}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-rose-700 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>
                          {lang === 'zh'
                            ? `删除已选 (${selectedInvoiceIds.size})`
                            : `Delete Selected (${selectedInvoiceIds.size})`}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Invoices Table */}
                <div className="mt-4 w-full max-w-full overflow-x-auto max-xl:overflow-y-auto max-xl:max-h-[75dvh] xl:overflow-visible xl:max-h-none">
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
                              statusFilter === 'priceHike'
                                ? lang === 'zh'
                                  ? '涨价提醒'
                                  : 'Price Hike Alerts'
                                : statusFilter === 'priceCheck'
                                  ? lang === 'zh'
                                    ? `待核对 (${verifySummary.priceCount} 项核价 · ${verifySummary.reviewCount} 项审核)`
                                    : `Verify (${verifySummary.priceCount} price · ${verifySummary.reviewCount} review)`
                                  : statusFilter === 'due_soon'
                                    ? lang === 'zh'
                                      ? '即将到期'
                                      : 'Due Soon'
                                    : statusFilter === 'due_today'
                                      ? lang === 'zh'
                                        ? '今日到期'
                                        : 'Due Today'
                                      : c.filters[
                                      (['all', 'overdue', 'due', 'paid'] as const).indexOf(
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
                            clearAdvancedFilters();
                          }}
                          className="rounded-lg border border-[#3B6E9C]/30 bg-[#F0F9FF] px-3.5 py-1.5 text-xs font-bold text-[#3B6E9C] transition hover:bg-[#3B6E9C] hover:text-white cursor-pointer"
                        >
                          {lang === 'zh' ? '清除筛选' : 'Clear filters'}
                        </button>
                      </div>
                    )
                  ) : (
                    <table className="w-full min-w-[1024px] table-auto text-left text-[11.5px]">
                      <thead>
                        <tr className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
                          <th className="sticky top-0 xl:top-[68px] z-20 w-9 bg-slate-50 border-b border-slate-200 py-2.5 pl-3 pr-1 text-left">
                            <input
                              ref={selectAllCheckboxRef}
                              type="checkbox"
                              checked={allDisplayedSelected}
                              onChange={toggleSelectDisplayedInvoices}
                              aria-label={
                                lang === 'zh'
                                  ? allDisplayedSelected
                                    ? '取消全选当前页发票'
                                    : '全选当前页发票'
                                  : allDisplayedSelected
                                    ? 'Deselect all visible invoices'
                                    : 'Select all visible invoices'
                              }
                              className="h-3.5 w-3.5 rounded border-slate-300 text-[#3B6E9C] focus:ring-[#3B6E9C] cursor-pointer"
                            />
                          </th>
                          <th
                            aria-sort={
                              sortField === 'dateAdded'
                                ? sortDirection === 'asc'
                                  ? 'ascending'
                                  : 'descending'
                                : 'none'
                            }
                            className="sticky top-0 xl:top-[68px] z-20 bg-slate-50 border-b border-slate-200 py-2.5 pl-3 pr-2 text-left whitespace-nowrap"
                          >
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
                          </th>
                          <th
                            aria-sort={
                              sortField === 'supplier'
                                ? sortDirection === 'asc'
                                  ? 'ascending'
                                  : 'descending'
                                : 'none'
                            }
                            className="sticky top-0 xl:top-[68px] z-20 bg-slate-50 border-b border-slate-200 py-2.5 px-1.5 xl:px-2.5 text-left whitespace-nowrap"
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
                          <th className="sticky top-0 xl:top-[68px] z-20 bg-slate-50 border-b border-slate-200 py-2.5 px-1.5 xl:px-2.5 text-left whitespace-nowrap">
                            {c.colInvoice}
                          </th>
                          <th
                            aria-sort={
                              sortField === 'date'
                                ? sortDirection === 'asc'
                                  ? 'ascending'
                                  : 'descending'
                                : 'none'
                            }
                            className="sticky top-0 xl:top-[68px] z-20 bg-slate-50 border-b border-slate-200 py-2.5 px-1.5 xl:px-2.5 text-left whitespace-nowrap"
                          >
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
                              <span>{lang === 'zh' ? '发票日期' : 'Invoice Date'}</span>
                              {sortField === 'date' && (
                                <span
                                  className="text-[11px] font-bold text-[#3B6E9C]"
                                  aria-hidden="true"
                                >
                                  {sortDirection === 'asc' ? '↑' : '↓'}
                                </span>
                              )}
                            </button>
                          </th>
                          <th className="sticky top-0 xl:top-[68px] z-20 bg-slate-50 border-b border-slate-200 py-2.5 px-1.5 xl:px-2.5 text-left whitespace-nowrap">
                            {c.colStatus}
                          </th>
                          <th className="sticky top-0 xl:top-[68px] z-20 bg-slate-50 border-b border-slate-200 py-2.5 px-1.5 xl:px-2.5 text-left whitespace-nowrap">
                            {c.colPaymentRef}
                          </th>
                          <th className="sticky top-0 xl:top-[68px] z-20 bg-slate-50 border-b border-slate-200 py-2.5 px-1.5 xl:px-2.5 text-left whitespace-nowrap">
                            {c.colScannedBy}
                          </th>
                          <th className="sticky top-0 xl:top-[68px] z-20 bg-slate-50 border-b border-slate-200 py-2.5 px-1.5 xl:px-2.5 text-left whitespace-nowrap">
                            {c.colTotal}
                          </th>
                          <th
                            className="sticky top-0 xl:top-[68px] z-20 bg-slate-50 border-b border-slate-200 py-2.5 px-1.5 text-left"
                            aria-label={`${c.colEdit} / ${c.colViewInvoice}`}
                          />
                          <th className="sticky top-0 xl:top-[68px] z-20 bg-slate-50 border-b border-slate-200 py-2.5 pl-1.5 pr-3 text-left whitespace-nowrap">
                            {c.colItems}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {displayedInvoices.map((inv) => (
                          <LedgerRow
                            key={inv.id}
                            inv={inv}
                            isExpanded={Boolean(expandedInvoiceIds[inv.id])}
                            isToggling={Boolean(togglingPaidIds[inv.id])}
                            isDuplicate={duplicateInvoiceIds.has(inv.id)}
                            isHighlighted={highlightedInvoiceId === inv.id}
                            isSelected={selectedInvoiceIds.has(inv.id)}
                            isRemovingDup={Boolean(removingDuplicateIds[inv.id])}
                            rowAlerts={priceAlertsByInvoiceId.get(inv.id)}
                            displayCurrency={settingsForm.currency}
                            usdRates={usdRates}
                            supplierTermsMap={supplierTermsByKey}
                            todayKey={todayKey}
                            lang={lang}
                            statusLabels={c.statusLabels}
                            markPaidBtnLabel={l.markPaidBtn}
                            editBtnLabel={l.editBtn}
                            viewInvoiceBtnLabel={c.viewInvoiceBtn}
                            itemsCountLabel={l.itemsCountLabel}
                            noLineItemsLabel={l.noLineItems}
                            colSkuLabel={l.colSku}
                            colDescriptionLabel={l.colDescription}
                            colQtyLabel={l.colQty}
                            colUnitPriceLabel={l.colUnitPrice}
                            colLineTotalLabel={l.colLineTotal}
                            onOpenDetail={openInvoiceDetailModal}
                            onOpenEdit={openInvoiceEditModal}
                            onOpenStatus={openStatusModal}
                            onOpenConfirmPaid={openConfirmPaidModal}
                            onToggleExpand={toggleExpandInvoice}
                            onDismissAlert={handleDismissInvoiceAlert}
                            onDismissDuplicate={handleDismissDuplicate}
                            onRemoveDuplicate={handleRemoveDuplicate}
                            onToggleSelect={toggleSelectInvoice}
                          />
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
                {hasMoreRows && (
                  <div className="mt-4 flex justify-center">
                    <button
                      type="button"
                      disabled={loadingOlderInvoices}
                      onClick={() => void handleLoadOlderInvoices()}
                      className="inline-flex items-center gap-2 bg-transparent border-0 p-1 text-sm font-medium text-sky-700 hover:text-sky-900 hover:underline transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {loadingOlderInvoices && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      <span>
                        {loadingOlderInvoices
                          ? lang === 'zh'
                            ? '正在加载更多记录…'
                            : 'Loading more records…'
                          : lang === 'zh'
                            ? '加载更多记录'
                            : 'Load more records'}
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="profile-modal-title"
        >
          <div
            className="relative flex max-h-[88dvh] sm:max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] shadow-2xl"
          >
            <div className="shrink-0 border-b border-[#E2E8F0] bg-white px-4 py-3 sm:px-6 sm:py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <Store className="h-5 w-5 shrink-0 text-[#3B6E9C]" />
                  <div className="min-w-0 flex-1">
                    <h3 id="profile-modal-title" className="truncate text-base font-bold text-[#0F172A]">
                      {settingsForm.businessName.trim() ||
                        resolvedStoreNameRef.current ||
                        user.displayName?.trim() ||
                        c.profileModalTitle}
                    </h3>
                    <p className="truncate text-xs text-[#64748B]">{settingsForm.businessEmail || user.email}</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2.5">
                  <span className="hidden sm:inline-flex items-center whitespace-nowrap rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 font-mono text-[11px] font-semibold text-[#475569]">
                    {l.exchangeRateLabel}: {formatExchangeRatePill(settingsForm.currency, usdRates)}
                  </span>
                  <button
                    type="button"
                    onClick={onCloseProfileModal}
                    aria-label={lang === 'zh' ? '关闭' : 'Close'}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-[#3B6E9C] cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>
              <span className="mt-2 inline-flex sm:hidden items-center whitespace-nowrap rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 font-mono text-[11px] font-semibold text-[#475569]">
                {l.exchangeRateLabel}: {formatExchangeRatePill(settingsForm.currency, usdRates)}
              </span>
            </div>

            <div className="flex-1 min-h-0 space-y-6 overflow-y-auto overscroll-contain p-4 sm:p-6">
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

                  {showEmailVerificationBanner && (
                    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5">
                      <div className="flex items-start gap-2.5">
                        <Mail className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold leading-relaxed text-amber-900">
                            {lang === 'zh'
                              ? '请验证您的邮箱地址，以确保密码找回功能安全可用。'
                              : 'Please verify your email address to secure password recovery.'}
                          </p>
                          {verifyEmailFeedback && (
                            <p className="mt-1 text-[11px] font-medium text-amber-800">
                              {verifyEmailFeedback}
                            </p>
                          )}
                          <div className="mt-2.5 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={
                                resendingVerifyEmail ||
                                Date.now() < verifyResendCooldownUntil
                              }
                              onClick={() => void handleResendVerificationEmail()}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-amber-900 shadow-2xs transition hover:bg-amber-100/70 disabled:opacity-60 cursor-pointer"
                            >
                              {resendingVerifyEmail && (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              )}
                              <span>
                                {lang === 'zh' ? '重新发送链接' : 'Resend Link'}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={refreshingVerifyStatus}
                              onClick={() => void handleRefreshVerificationStatus()}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-100/70 px-2.5 py-1.5 text-[11px] font-bold text-amber-900 transition hover:bg-amber-100 disabled:opacity-60 cursor-pointer"
                            >
                              {refreshingVerifyStatus ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <RefreshCw className="h-3 w-3" />
                              )}
                              <span>
                                {lang === 'zh' ? '刷新状态' : 'Refresh Status'}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-[#475569]">
                        {c.storeNameLabel}
                      </label>
                      <input
                        type="text"
                        value={settingsForm.businessName}
                        onChange={(e) =>
                          updateSettingsField('businessName', e.target.value)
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
                          updateSettingsField('businessEmail', e.target.value)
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
                            updateSettingsField('currency', e.target.value)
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
                            updateSettingsField('defaultTaxRate', e.target.value)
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
                            updateSettingsField(
                              'language',
                              e.target.value === 'zh' ? 'zh' : 'en',
                            )
                          }
                          className="mt-1.5 h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#0F172A] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                        >
                          <option value="en">EN</option>
                          <option value="zh">简体中文</option>
                        </select>
                      </div>
                    </div>
                    <div className="sm:col-span-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                      {(() => {
                        const activeReminders: ReminderSettings = normalizeReminderSettings(
                          settingsForm.reminderSettings,
                        );
                        const patchReminders = (patch: Partial<ReminderSettings>) => {
                          updateSettingsField(
                            'reminderSettings',
                            normalizeReminderSettings({ ...activeReminders, ...patch }),
                          );
                        };
                        const toggleDay = (
                          field: 'daysBeforeDue' | 'overdueFollowUpDays',
                          day: number,
                        ) => {
                          const list = activeReminders[field];
                          const next = list.includes(day)
                            ? list.filter((d) => d !== day)
                            : [...list, day];
                          patchReminders({ [field]: next });
                        };
                        return (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2">
                                <Bell className="h-4 w-4 text-[#3B6E9C]" />
                                <div>
                                  <p className="text-xs font-bold text-[#0F172A]">
                                    {lang === 'zh'
                                      ? '到期与逾期提醒偏好'
                                      : 'Due & Overdue Reminders'}
                                  </p>
                                  <p className="text-[11px] text-[#64748B]">
                                    {lang === 'zh'
                                      ? '同步至移动端通知计划，未付款到期/逾期发票将按以下偏好提醒'
                                      : 'Synced to mobile notification schedules for unpaid invoices'}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={activeReminders.enabled}
                                onClick={() =>
                                  patchReminders({ enabled: !activeReminders.enabled })
                                }
                                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${activeReminders.enabled ? 'bg-emerald-500' : 'bg-slate-300'
                                  }`}
                              >
                                <span
                                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${activeReminders.enabled ? 'translate-x-6' : 'translate-x-1'
                                    }`}
                                />
                              </button>
                            </div>

                            {activeReminders.enabled && (
                              <div className="space-y-3 border-t border-[#E2E8F0] pt-3">
                                <div>
                                  <p className="mb-1.5 text-[11px] font-semibold text-[#475569]">
                                    {lang === 'zh' ? '提前提醒时间' : 'Advance Notice'}
                                  </p>
                                  <div className="flex flex-wrap gap-1.5">
                                    {[
                                      { day: 0, en: 'Due today', zh: '到期当天' },
                                      { day: 1, en: '1d before', zh: '提前1天' },
                                      { day: 3, en: '3d before', zh: '提前3天' },
                                      { day: 7, en: '7d before', zh: '提前7天' },
                                    ].map((opt) => {
                                      const selected = activeReminders.daysBeforeDue.includes(
                                        opt.day,
                                      );
                                      return (
                                        <button
                                          key={`web-before-${opt.day}`}
                                          type="button"
                                          onClick={() => toggleDay('daysBeforeDue', opt.day)}
                                          className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${selected
                                            ? 'border-[#3B6E9C] bg-[#3B6E9C] text-white'
                                            : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-slate-100'
                                            }`}
                                        >
                                          {lang === 'zh' ? opt.zh : opt.en}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>

                                <div>
                                  <p className="mb-1.5 text-[11px] font-semibold text-[#475569]">
                                    {lang === 'zh' ? '逾期跟进提醒' : 'Overdue Follow-Up'}
                                  </p>
                                  <div className="flex flex-wrap gap-1.5">
                                    {[
                                      { day: 1, en: '+1 day', zh: '逾期1天' },
                                      { day: 3, en: '+3 days', zh: '逾期3天' },
                                      { day: 7, en: '+7 days', zh: '逾期7天' },
                                    ].map((opt) => {
                                      const selected =
                                        activeReminders.overdueFollowUpDays.includes(opt.day);
                                      return (
                                        <button
                                          key={`web-after-${opt.day}`}
                                          type="button"
                                          onClick={() =>
                                            toggleDay('overdueFollowUpDays', opt.day)
                                          }
                                          className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${selected
                                            ? 'border-[#3B6E9C] bg-[#3B6E9C] text-white'
                                            : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-slate-100'
                                            }`}
                                        >
                                          {lang === 'zh' ? opt.zh : opt.en}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>

                                <div className="grid gap-3 sm:grid-cols-2">
                                  <div>
                                    <label className="block text-[11px] font-semibold text-[#475569]">
                                      {lang === 'zh'
                                        ? '提醒时段（本地时间）'
                                        : 'Reminder Time (Local)'}
                                    </label>
                                    <select
                                      value={activeReminders.reminderHour}
                                      onChange={(e) =>
                                        patchReminders({
                                          reminderHour: Number(e.target.value),
                                        })
                                      }
                                      className="mt-1 h-9 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs font-semibold text-[#0F172A] focus:border-[#3B6E9C] focus:outline-none"
                                    >
                                      {[7, 8, 9, 10, 11, 12, 14, 17, 18].map((hr) => {
                                        const labelEn =
                                          hr === 12
                                            ? '12:00 PM'
                                            : hr > 12
                                              ? `${hr - 12}:00 PM`
                                              : `${hr}:00 AM`;
                                        const labelZh = `${String(hr).padStart(2, '0')}:00`;
                                        return (
                                          <option key={hr} value={hr}>
                                            {lang === 'zh' ? labelZh : labelEn}
                                          </option>
                                        );
                                      })}
                                    </select>
                                  </div>

                                  <label className="flex items-center gap-2 self-end rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#334155] cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={activeReminders.emailDigestEnabled}
                                      onChange={(e) =>
                                        patchReminders({
                                          emailDigestEnabled: e.target.checked,
                                        })
                                      }
                                      className="h-3.5 w-3.5 rounded border-[#CBD5E1] text-[#3B6E9C] focus:ring-[#3B6E9C]"
                                    />
                                    <span>
                                      {lang === 'zh'
                                        ? '启用每日邮件汇总偏好'
                                        : 'Enable daily email digest preference'}
                                    </span>
                                  </label>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  {settingsError && (
                    <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
                      {settingsError}
                    </div>
                  )}

                  {/* Weekly Payables Digest Subscription Toggle */}
                  <div className="mt-5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#0F172A]">
                          {lang === 'zh' ? '每周应付款摘要邮件' : 'Weekly Payables Digest'}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#64748B]">
                          {lang === 'zh'
                            ? '每周通过邮件接收即将到期与已逾期应付账单汇总。'
                            : 'Receive a weekly email summary of upcoming due and overdue bills.'}
                        </p>
                      </div>
                      <label
                        className={`inline-flex shrink-0 items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] ${
                          !isCurrentAuthOwner || weeklyDigestSaving || savingSettings
                            ? 'opacity-60 cursor-not-allowed'
                            : 'cursor-pointer'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={weeklyDigestEnabled}
                          disabled={!isCurrentAuthOwner || weeklyDigestSaving || savingSettings}
                          onChange={(e) => void handleToggleWeeklyDigest(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-[#CBD5E1] text-[#3B6E9C] focus:ring-[#3B6E9C] disabled:opacity-50"
                        />
                        <span>
                          {weeklyDigestSaving
                            ? lang === 'zh'
                              ? '更新中…'
                              : 'Updating…'
                            : weeklyDigestEnabled
                              ? lang === 'zh'
                                ? '已订阅'
                                : 'Subscribed'
                              : lang === 'zh'
                                ? '已退订'
                                : 'Unsubscribed'}
                        </span>
                      </label>
                    </div>
                    {weeklyDigestFeedback && (
                      <p
                        className={`mt-2 text-[11px] font-semibold ${
                          weeklyDigestFeedback.type === 'success'
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {weeklyDigestFeedback.message}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 flex justify-end">
                    <button
                      type="button"
                      onClick={handleSaveSettings}
                      disabled={savingSettings}
                      className="inline-flex min-w-[84px] items-center justify-center gap-2 rounded-xl bg-[#3B6E9C] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#2F5A82] disabled:opacity-60 cursor-pointer"
                    >
                      {savingSettings ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>{lang === 'zh' ? '保存中…' : 'Saving…'}</span>
                        </>
                      ) : (
                        <span>{c.saveSettingsBtn}</span>
                      )}
                    </button>
                  </div>
                </div>

                {/* 2. Plan & Usage */}
                <div className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs lg:col-span-5">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
                      <h2 className="whitespace-nowrap text-base font-bold text-[#0F172A]">{c.planTitle}</h2>
                      <span
                        className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ${tier === 'wholesale'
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
                        <span className={`font-mono font-bold tabular-nums ${scanBarTheme.textColorClass}`}>
                          {data?.scanCount ?? 0} / {activeLimits.scanLimit}
                        </span>
                      </div>
                      <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${scanBarTheme.barColorClass}`}
                          style={{ width: `${scanPct}%` }}
                        />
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
                              aria-label={
                                lang === 'zh'
                                  ? '正在更新员工访问码'
                                  : 'Updating staff access codes'
                              }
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
                  {(() => {
                    const sub = data?.subscription;
                    const isPaidSub =
                      sub && (sub.tier === 'shop_pro' || sub.tier === 'wholesale');
                    if (!isPaidSub) return null;

                    const isYearlySub = sub.billingInterval === 'year';
                    const fallbackAmount =
                      sub.tier === 'wholesale'
                        ? isYearlySub
                          ? 449.99
                          : 44.99
                        : isYearlySub
                          ? 189.99
                          : 19.99;
                    const amount =
                      typeof sub.planAmount === 'number' &&
                        Number.isFinite(sub.planAmount)
                        ? sub.planAmount
                        : fallbackAmount;
                    const currencyPrefix =
                      sub.currency === 'USD'
                        ? 'US$'
                        : `${sub.currency || 'USD'} `;
                    const intervalLabel = isYearlySub
                      ? c.intervalYear
                      : c.intervalMonth;
                    const priceText = `${currencyPrefix}${amount.toFixed(2)}/${intervalLabel}`;
                    const parsedNextDate = sub.nextBillingDate
                      ? new Date(sub.nextBillingDate)
                      : null;
                    const formattedDate =
                      parsedNextDate && !Number.isNaN(parsedNextDate.getTime())
                        ? parsedNextDate.toLocaleDateString(
                          lang === 'zh' ? 'zh-CN' : 'en-US',
                          { month: 'short', day: 'numeric', year: 'numeric' },
                        )
                        : null;
                    const billingSummary = sub.cancelAtPeriodEnd
                      ? formattedDate
                        ? `${c.endsPrefix} ${formattedDate} ${c.canceledSuffix}`
                        : `${priceText} · ${c.canceledSuffix}`
                      : formattedDate
                        ? `${priceText} · ${c.renewsPrefix} ${formattedDate}`
                        : priceText;

                    const manageUrl =
                      sub.billingProvider === 'paddle'
                        ? 'https://bim-landing-page.vercel.app/#billing'
                        : sub.billingProvider === 'apple'
                          ? 'https://apps.apple.com/account/subscriptions'
                          : sub.billingProvider === 'google'
                            ? 'https://play.google.com/store/account/subscriptions'
                            : null;

                    return (
                      <div className="mt-2.5 flex flex-col items-center gap-1 text-center">
                        <p className="text-[11px] font-medium text-[#64748B]">
                          {billingSummary}
                        </p>
                        {manageUrl && (
                          <a
                            href={manageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] font-semibold text-[#3B6E9C] underline-offset-2 hover:underline"
                          >
                            {c.manageBillingLink}
                          </a>
                        )}
                      </div>
                    );
                  })()}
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
                          aria-label={
                            lang === 'zh'
                              ? '正在更新员工访问码'
                              : 'Updating staff access codes'
                          }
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
                                {lang === 'zh' ? '保存' : 'Save'}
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
                                {lang === 'zh' ? '取消' : 'Cancel'}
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
                              title={
                                lang === 'zh'
                                  ? '点击重命名标签'
                                  : 'Click to rename label'
                              }
                              className="group inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs font-medium text-[#475569] transition hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
                            >
                              <span>{formatStaffDeviceLabel(sc)}</span>
                              <span className="text-[10px] text-[#94A3B8] opacity-0 transition group-hover:opacity-100">
                                {lang === 'zh' ? '编辑' : 'Edit'}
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
                              onClick={() => {
                                setStaffCodeError(null);
                                setConfirmRevokeCode(sc);
                              }}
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

              {isOwnerAdmin && (
                <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50/50 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="max-w-xl">
                      <h3 className="text-sm font-bold text-rose-900">
                        {lang === 'zh' ? '隐私与数据控制' : 'Privacy & Data Control'}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-rose-800/80">
                        {lang === 'zh'
                          ? '永久删除您的账户及所有云端同步的发票、原图、供应商记录与员工访问码。'
                          : 'Permanently delete your account and all cloud-synced invoices, receipt images, supplier records, and staff access codes.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteAccountConfirmText('');
                        setDeleteAccountError(null);
                        setDeleteAccountNeedsReauth(false);
                        setDeleteAccountModalOpen(true);
                      }}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-rose-700 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>
                        {lang === 'zh' ? '删除账户与数据' : 'Delete Account & Data'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] bg-white px-6 py-4">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
                <span className="text-xs font-semibold text-[#64748B]">
                  {lang === 'zh' ? '登录方式：' : 'Sign-in Methods:'}
                </span>
                {isGoogleLinked ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                    <Check className="h-3.5 w-3.5" />
                    <span>{lang === 'zh' ? '已绑定 Google' : 'Google Linked'}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={linkingGoogle}
                    onClick={() => void handleLinkGoogleAccount()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:border-[#3B6E9C] hover:bg-[#F8FAFC] disabled:opacity-60 cursor-pointer"
                  >
                    {linkingGoogle ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.37 24 12 24Z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.37 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                        />
                      </svg>
                    )}
                    <span>{lang === 'zh' ? '绑定 Google 账号' : 'Link Google Account'}</span>
                  </button>
                )}
                {isAppleLinked ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                    <Check className="h-3.5 w-3.5" />
                    <span>{lang === 'zh' ? '已绑定 Apple ID' : 'Apple ID Linked'}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={linkingApple}
                    onClick={() => void handleLinkAppleId()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#0F172A] bg-[#0F172A] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
                  >
                    {linkingApple ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <svg
                        className="h-3.5 w-3.5 shrink-0 fill-current"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
                      </svg>
                    )}
                    <span>{lang === 'zh' ? '绑定 Apple ID' : 'Link Apple ID'}</span>
                  </button>
                )}
                {appleLinkFeedback && appleLinkFeedback.type === 'error' && (
                  <p className="w-full text-xs font-semibold leading-snug text-rose-700">
                    {appleLinkFeedback.message}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{c.signOutBtn}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteAccountModalOpen && isOwnerAdmin && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-modal-title"
        >
          <div
            className="w-full max-w-md max-h-[88dvh] sm:max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl border border-rose-200 bg-white p-4 sm:p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                  <ShieldAlert className="h-5 w-5" />
                </div>
                <div>
                  <h3
                    id="delete-account-modal-title"
                    className="text-base font-bold text-[#0F172A]"
                  >
                    {lang === 'zh' ? '删除账户与数据' : 'Delete Account & Data'}
                  </h3>
                  <p className="text-xs font-medium text-rose-700">
                    {lang === 'zh'
                      ? '此操作无法撤销'
                      : 'This action is permanent and cannot be undone'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setDeleteAccountModalOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer disabled:opacity-50"
                aria-label={lang === 'zh' ? '关闭弹窗' : 'Close modal'}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs leading-relaxed text-[#334155]">
              <p>
                {lang === 'zh'
                  ? '确认后，您所有的发票记录、发票照片、供应商资料、员工访问码及账户设置将被永久删除。'
                  : 'All saved invoices, receipt images, supplier records, staff access codes, and account profile data will be permanently deleted.'}
              </p>
              <p className="font-semibold text-rose-900">
                {lang === 'zh'
                  ? '重要提醒：如果您当前有生效中的 Apple App Store、Google Play 或 Paddle 订阅，请在对应账单平台单独取消订阅，以停止后续自动扣费。'
                  : 'Important: If you have an active Apple App Store, Google Play, or Paddle subscription, please cancel it separately in your billing portal so recurring charges stop.'}
              </p>
            </div>

            <div className="mt-4">
              <label className="block text-xs font-semibold text-[#475569]">
                {lang === 'zh'
                  ? '请输入 DELETE 以确认永久删除：'
                  : 'Type DELETE to confirm permanent deletion:'}
              </label>
              <input
                type="text"
                autoComplete="off"
                disabled={deletingAccount}
                value={deleteAccountConfirmText}
                onChange={(e) => setDeleteAccountConfirmText(e.target.value)}
                placeholder="DELETE"
                className="mt-1.5 h-10 w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 font-mono text-sm font-bold text-[#0F172A] focus:border-rose-500 focus:bg-white focus:outline-none"
              />
            </div>

            {deleteAccountError && (
              <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                {deleteAccountError}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setDeleteAccountModalOpen(false)}
                className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#475569] transition hover:bg-[#F8FAFC] cursor-pointer disabled:opacity-50"
              >
                {lang === 'zh' ? '取消' : 'Cancel'}
              </button>
              {deleteAccountNeedsReauth && (
                <button
                  type="button"
                  disabled={deletingAccount}
                  onClick={() => {
                    setDeleteAccountModalOpen(false);
                    onSignOut();
                  }}
                  className="rounded-xl border border-[#3B6E9C] bg-[#F0F9FF] px-4 py-2 text-xs font-bold text-[#1C608C] transition hover:bg-[#E0F2FE] cursor-pointer disabled:opacity-50"
                >
                  {lang === 'zh' ? '立即退出登录' : 'Sign Out Now'}
                </button>
              )}
              <button
                type="button"
                disabled={
                  deletingAccount ||
                  deleteAccountConfirmText.trim().toUpperCase() !== 'DELETE'
                }
                onClick={() => void handleConfirmDeleteAccount()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-700 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              >
                {deletingAccount && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>
                  {lang === 'zh'
                    ? '永久删除账户'
                    : 'Permanently Delete Account'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmRevokeCode && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/55 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-revoke-code-title"
        >
          <div
            className="w-full max-w-md max-h-[88dvh] sm:max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="confirm-revoke-code-title"
                  className="text-base font-bold text-[#0F172A]"
                >
                  {lang === 'zh' ? '撤销员工访问码' : 'Revoke Staff Access Code'}
                </h3>
                <p className="mt-1 text-xs text-[#64748B]">
                  {lang === 'zh'
                    ? '请确认您要撤销此访问码。'
                    : 'Please confirm that you want to revoke this access code.'}
                </p>
              </div>
              <button
                type="button"
                disabled={isUpdatingStaffCodes}
                onClick={() => setConfirmRevokeCode(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-[#3B6E9C] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                aria-label={lang === 'zh' ? '关闭弹窗' : 'Close modal'}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-sm font-bold text-[#0F172A]">
                  {confirmRevokeCode.code}
                </span>
                {confirmRevokeCode.label && (
                  <span className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-0.5 text-xs font-semibold text-[#475569]">
                    {confirmRevokeCode.label}
                  </span>
                )}
              </div>
              <p className="mt-2 text-xs text-rose-700">
                {lang === 'zh'
                  ? '撤销后，当前使用此访问码的任何设备将立即失去访问权限。'
                  : 'Any device currently using this code will lose access immediately.'}
              </p>
            </div>

            {staffCodeError && (
              <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                {staffCodeError}
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isUpdatingStaffCodes}
                onClick={() => setConfirmRevokeCode(null)}
                className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#475569] transition hover:bg-[#F8FAFC] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              >
                {lang === 'zh' ? '取消' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={isUpdatingStaffCodes}
                onClick={() => void handleRevokeCode(confirmRevokeCode)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-700 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isUpdatingStaffCodes && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>{lang === 'zh' ? '确认撤销' : 'Confirm Revoke'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmPaidInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md max-h-[88dvh] sm:max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-6 shadow-xl"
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
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-[#3B6E9C] cursor-pointer"
                aria-label={lang === 'zh' ? '关闭弹窗' : 'Close modal'}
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md max-h-[88dvh] sm:max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-6 shadow-xl"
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
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-[#3B6E9C] cursor-pointer"
                aria-label={lang === 'zh' ? '关闭弹窗' : 'Close modal'}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleStatusModalSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#0F172A]">
                  {lang === 'zh' ? '状态' : 'Status'}
                </label>
                {(() => {
                  const modalEffectiveTerms = resolveEffectiveTermsForInvoice(
                    statusModalInvoice,
                    supplierTermsByKey,
                  );
                  const isImmediateTermsModal = isImmediatePaymentTerms(
                    modalEffectiveTerms,
                  );
                  const termLabel =
                    String(modalEffectiveTerms || 'COD').trim().toUpperCase() || 'COD';
                  return (
                    <>
                      <div className="mt-1.5 grid grid-cols-2 gap-2">
                        {(['paid', 'due'] as const).map((opt) => {
                          const isDisabled = isImmediateTermsModal && opt !== 'paid';
                          const isActive =
                            opt === 'paid'
                              ? statusModalTarget === 'paid'
                              : statusModalTarget !== 'paid';
                          const optLabel =
                            opt === 'paid'
                              ? c.statusLabels.paid
                              : lang === 'zh'
                                ? '未付款'
                                : 'Unpaid';
                          return (
                            <button
                              key={opt}
                              type="button"
                              disabled={isDisabled}
                              onClick={() => {
                                if (isDisabled) return;
                                setStatusModalTarget(opt);
                                if (statusModalError) setStatusModalError(null);
                              }}
                              className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                                isDisabled
                                  ? 'border-[#E2E8F0] bg-[#F1F5F9] text-[#94A3B8] cursor-not-allowed opacity-60'
                                  : isActive
                                    ? opt === 'paid'
                                      ? 'border-emerald-500 bg-emerald-50 text-emerald-700 cursor-pointer'
                                      : 'border-amber-500 bg-amber-50 text-amber-700 cursor-pointer'
                                    : 'border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A] cursor-pointer'
                              }`}
                            >
                              {optLabel}
                            </button>
                          );
                        })}
                      </div>
                      {isImmediateTermsModal ? (
                        <p className="mt-2 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-medium text-sky-800">
                          {lang === 'zh'
                            ? `请先在“编辑发票”中将付款账期从 ${termLabel} 修改为其他账期，再标记为未付款。`
                            : `Change Credit Terms from ${termLabel} to mark Unpaid.`}
                        </p>
                      ) : (
                        <p className="mt-1.5 text-[11px] font-medium text-[#64748B]">
                          {lang === 'zh'
                            ? '“待付”或“已逾期”将根据到期日自动判定。'
                            : 'Due vs. Overdue is determined automatically from the due date.'}
                        </p>
                      )}
                    </>
                  );
                })()}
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
                      切换为 <span className="font-bold">未付款</span> 将清除付款参考号，并恢复该行的“标记已付”按钮。
                    </>
                  ) : (
                    <>
                      Switching to <span className="font-bold">Unpaid</span> will clear the Payment Ref# and restore the Mark Paid button on this row.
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

      {bulkDeleteModalOpen && selectedInvoicesForBulkDelete.length > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md max-h-[88dvh] sm:max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#0F172A]">
                  {lang === 'zh'
                    ? `删除 ${selectedInvoicesForBulkDelete.length} 条发票记录`
                    : `Delete ${selectedInvoicesForBulkDelete.length} Invoice${selectedInvoicesForBulkDelete.length === 1 ? '' : 's'
                    }`}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                  {lang === 'zh'
                    ? `确定要永久删除选中的 ${selectedInvoicesForBulkDelete.length} 张发票吗？此操作无法撤销。`
                    : `Are you sure you want to permanently delete ${selectedInvoicesForBulkDelete.length} selected invoice${selectedInvoicesForBulkDelete.length === 1 ? '' : 's'
                    }? This action cannot be undone.`}
                </p>
              </div>
              <button
                type="button"
                disabled={bulkDeleting}
                onClick={() => setBulkDeleteModalOpen(false)}
                aria-label={lang === 'zh' ? '关闭' : 'Close'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-[#3B6E9C] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="mt-3 space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-[#334155]">
              {selectedInvoicesForBulkDelete.slice(0, 3).map((inv) => (
                <li key={inv.id} className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold">{inv.supplier}</span>
                  <span className="shrink-0 font-mono text-[11px] text-[#64748B]">
                    #{inv.invoiceNumber || '—'}
                  </span>
                </li>
              ))}
              {selectedInvoicesForBulkDelete.length > 3 && (
                <li className="pt-0.5 text-[11px] font-semibold text-[#64748B]">
                  {lang === 'zh'
                    ? `…及其他 ${selectedInvoicesForBulkDelete.length - 3} 条发票`
                    : `…and ${selectedInvoicesForBulkDelete.length - 3} more`}
                </li>
              )}
            </ul>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={bulkDeleting}
                onClick={() => setBulkDeleteModalOpen(false)}
                className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#475569] transition hover:bg-[#F8FAFC] cursor-pointer"
              >
                {lang === 'zh' ? '取消' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={bulkDeleting}
                onClick={() => void handleConfirmBulkDelete()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-700 cursor-pointer disabled:opacity-50"
              >
                {bulkDeleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {bulkDeleting
                    ? lang === 'zh'
                      ? '删除中…'
                      : 'Deleting…'
                    : lang === 'zh'
                      ? `确认删除 (${selectedInvoicesForBulkDelete.length})`
                      : `Delete (${selectedInvoicesForBulkDelete.length})`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {deletingInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md max-h-[88dvh] sm:max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-6 shadow-xl"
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
                aria-label={lang === 'zh' ? '关闭' : 'Close'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-[#3B6E9C] cursor-pointer"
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
          invoice={
            selectedInvoice
              ? {
                ...selectedInvoice,
                scannedByActor: resolveInvoiceScannedByDisplay(
                  selectedInvoice,
                  staffCodeLabels,
                ),
              }
              : null
          }
          allInvoices={resolvedInvoices}
          lang={lang}
          displayCurrency={settingsForm.currency}
          usdRates={usdRates}
          supplierTermsMap={supplierTermsByKey}
          todayKey={todayKey}
          isDuplicate={Boolean(
            selectedInvoice && duplicateInvoiceIds.has(selectedInvoice.id),
          )}
          onDismissDuplicate={handleDismissDuplicate}
          onMarkReviewed={handleMarkInvoiceReviewed}
          onClose={() => setSelectedInvoice(null)}
        />

        <InvoiceEditModal
          invoice={editingInvoice}
          allInvoices={resolvedInvoices}
          existingSuppliers={data?.suppliers ?? []}
          ownerUid={user.uid}
          mode={invoiceModalMode}
          lang={lang}
          onClose={() => {
            setEditingInvoice(null);
            setInvoiceModalMode('edit');
          }}
          onSaved={handleInvoiceSaved}
          onCreated={handleInvoiceCreated}
          onViewExistingInvoice={handleViewExistingInvoice}
        />

        <PriceTiersModal
          open={pricingModalOpen}
          currentTier={tier}
          hasPaddleCustomer={hasPaddleCustomer}
          userEmail={settingsForm.businessEmail || user.email || ''}
          lang={lang}
          onClose={() => setPricingModalOpen(false)}
        />

        <InvoiceUploadModal
          file={uploadFile}
          ownerUid={user.uid}
          defaultCurrency={settingsForm.currency}
          existingSuppliers={data?.suppliers ?? []}
          allInvoices={resolvedInvoices}
          lang={lang}
          onClose={() => setUploadFile(null)}
          onViewExistingInvoice={handleViewExistingInvoice}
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
                ? prev.suppliers.some((s) => s.id === createdSupplier.id)
                  ? prev.suppliers.map((s) =>
                    s.id === createdSupplier.id ? createdSupplier : s,
                  )
                  : [...prev.suppliers, createdSupplier]
                : prev.suppliers;
              return {
                ...prev,
                invoices: nextInvoices,
                suppliers: nextSuppliers,
              };
            });
            setAllAlertInvoices((prev) => [
              created,
              ...prev.filter((it) => it.id !== created.id),
            ]);
          }}
        />

        {uploadBatchFiles.length > 0 && (
          <BatchUploadModal
            files={uploadBatchFiles}
            initialNotice={uploadBatchNotice}
            ownerUid={user.uid}
            defaultCurrency={settingsForm.currency}
            existingSuppliers={data?.suppliers ?? []}
            allInvoices={resolvedInvoices}
            remainingScans={Math.max(
              0,
              activeLimits.scanLimit - (data?.scanCount ?? 0),
            )}
            lang={lang}
            onClose={() => {
              setUploadBatchFiles([]);
              setUploadBatchNotice(null);
            }}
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
                  ? prev.suppliers.some((s) => s.id === createdSupplier.id)
                    ? prev.suppliers.map((s) =>
                      s.id === createdSupplier.id ? createdSupplier : s,
                    )
                    : [...prev.suppliers, createdSupplier]
                  : prev.suppliers;
                return {
                  ...prev,
                  invoices: nextInvoices,
                  suppliers: nextSuppliers,
                };
              });
              setAllAlertInvoices((prev) => [
                created,
                ...prev.filter((it) => it.id !== created.id),
              ]);
            }}
          />
        )}
      </Suspense>
    </section>
  );
}
