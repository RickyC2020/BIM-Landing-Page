import {
  EmailAuthProvider,
  GoogleAuthProvider,
  OAuthProvider,
  type User,
  createUserWithEmailAndPassword,
  linkWithPopup,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  buildLedgerReportHtml,
  getDuplicateInvoiceIds as coreGetDuplicateInvoiceIds,
  getSavedSupplierAccountNumber,
  isImmediatePaymentTerms as coreIsImmediatePaymentTerms,
  isSettledOrNonPayable,
  matchSupplierProfileByName,
  normalizeInvoiceTaxMode,
  normalizeLedgerLineItem,
  normalizeLedgerReceipt,
  normalizeLineItemTaxMode,
  normalizeReminderSettings,
  resolveCreditDays as coreResolveCreditDays,
  resolveEffectiveDueDateMs as coreResolveEffectiveDueDateMs,
  resolveInvoicePaymentStatus,
  resolveInvoiceTaxMode,
  formatCsvNumericCell,
  formatCsvTextCell,
  sanitizeExtractionValidation,
  toLegacyInvoiceStatus,
  type ExtractionValidation,
  type InvoiceTaxMode,
  type LedgerReportRowInput,
  type LedgerReportScopeItem,
  type LedgerReportStatusKind,
  type LineItemTaxMode,
  type PaymentStatusRecord,
  type ReminderSettings,
} from '@bim/ledger-core';
import {
  extractPackSizeToken,
  tokenizeProductName,
} from '../utils/priceCheck';
import {
  Timestamp,
  type QueryDocumentSnapshot,
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  collectionGroup,
  deleteDoc,
  deleteField,
  doc,
  getCountFromServer,
  getDoc,
  getDocFromServer,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytes,
} from 'firebase/storage';
import { httpsCallable } from 'firebase/functions';
import { auth, db, functions, storage } from '../firebase';

export type PlanTier = 'starter' | 'pro' | 'wholesale';

export interface StoreSettings {
  businessName: string;
  businessEmail: string;
  currency: string;
  defaultTaxRate: string;
  defaultMinMarkupPercent: string;
  language: 'en' | 'zh';
  reminderSettings?: ReminderSettings;
}

const REMINDER_SETTINGS_CACHE_PREFIX = 'bim_reminder_settings_v1_';

function readCachedReminderSettings(uid: string): ReminderSettings | null {
  try {
    if (typeof window === 'undefined' || !uid) return null;
    const raw = window.localStorage.getItem(`${REMINDER_SETTINGS_CACHE_PREFIX}${uid}`);
    if (!raw) return null;
    return normalizeReminderSettings(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeCachedReminderSettings(uid: string, settings: ReminderSettings): void {
  try {
    if (typeof window === 'undefined' || !uid) return;
    window.localStorage.setItem(
      `${REMINDER_SETTINGS_CACHE_PREFIX}${uid}`,
      JSON.stringify(settings),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export interface StaffCodeRecord {
  id: string;
  code: string;
  status: 'active' | 'claimed' | 'revoked';
  label?: string;
  deviceName?: string;
  claimedByDeviceId?: string | null;
  claimedByUid?: string | null;
}

export interface InvoiceLineItem {
  nameEn: string;
  nameZh: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  itemCode?: string;
  sku?: string;
  uom?: string;
  gctAmount?: number | null;
  taxMode?: LineItemTaxMode;
  isSample?: boolean;
  isPromotional?: boolean;
  isCasePackPricing?: boolean;
  casePackMultiplier?: number | null;
  mathResolved?: boolean;
}

export interface InvoiceRecord {
  id: string;
  supplier: string;
  supplierId?: string | null;
  accountNumber?: string;
  invoiceNumber: string;
  date: string;
  dueDate: string;
  status: 'paid' | 'due' | 'overdue';
  subtotal: number;
  originalTotal?: number;
  total: number;
  taxAmount: number;
  taxLabel?: string;
  taxRate?: number;
  invoiceTaxMode?: InvoiceTaxMode;
  currency: string;
  ownerUid?: string | null;
  imageUrl: string | null;
  imageUrls?: string[];
  storagePath: string | null;
  hasLocalPhoto?: boolean;
  imageSynced?: boolean;
  imageRotation?: number;
  isDuplicatedImageRef?: boolean;
  duplicatedFromInvoiceId?: string | null;
  creditTerms?: string;
  scannedByActor?: string;
  scannedByCode?: string;
  staffCode?: string;
  scannedByLabel?: string;
  scannedByName?: string;
  staffName?: string;
  scannedByRole?: 'staff' | 'admin';
  scannedDate?: string;
  createdAtMs?: number;
  postedToQuickBooks?: boolean;
  paymentConfirmationNumber?: string | null;
  isDuplicate?: boolean;
  clientId?: string | null;
  isDeleted?: boolean;
  deletedAt?: string | null;
  creditNoteAmount?: number;
  creditAmount?: number;
  isCreditNote?: boolean;
  hasCreditNote?: boolean;
  markupPercent?: number | null;
  priceHikeDismissed?: boolean;
  priceCheckDismissed?: boolean;
  duplicateDismissed?: boolean;
  dismissedAlertKeys?: string[];
  mergedFromSupplierId?: string | null;
  mergedFromSupplierName?: string | null;
  mergedFromSupplierKey?: string | null;
  extractionValidation?: ExtractionValidation;
  _docPaths?: string[];
  items: InvoiceLineItem[];
}

export interface MigratedReceiptSnapshot {
  id: string;
  path: string;
  supplier: string;
  supplierId: string;
}

export interface DeletedSupplierMeta {
  name: string;
  originalId?: string;
  accountNumber?: string;
  creditTerms?: string;
  category?: string;
  migratedReceipts?: MigratedReceiptSnapshot[];
}

export interface SupplierProfileRecord {
  id: string;
  name: string;
  category: string;
  phone: string;
  whatsapp: string;
  accountCode: string;
  accountNumber?: string;
  creditTerms: string;
  notes: string;
  logoUrl?: string;
  colorCode?: string;
  aliases?: string[];
  skuAliases?: Record<string, string>;
}

export type BillingProvider = 'paddle' | 'apple' | 'google' | null;
export type SubscriptionTier = 'starter' | 'shop_pro' | 'wholesale';
export type SubscriptionInterval = 'month' | 'year' | null;

export interface StoreSubscription {
  tier: SubscriptionTier;
  status: string;
  billingProvider: BillingProvider;
  planAmount: number | null;
  currency: string;
  billingInterval: SubscriptionInterval;
  nextBillingDate: string | null;
  cancelAtPeriodEnd: boolean;
  providerCustomerId: string | null;
  providerSubscriptionId: string | null;
}

export interface StoreDashboardData {
  tier: PlanTier;
  subscription: StoreSubscription;
  scanCount: number;
  scanLimit: number;
  maxTotalDevices: number;
  maxStaffCodes: number;
  settings: StoreSettings;
  staffCodes: StaffCodeRecord[];
  invoices: InvoiceRecord[];
  suppliers: SupplierProfileRecord[];
  deletedSuppliers: string[];
  deletedSupplierMeta?: Record<string, DeletedSupplierMeta>;
  pausedRestockItems: Record<string, number>;
  dismissedPriceHikes: Record<string, number>;
}

export const DEFAULT_MIN_MARKUP_PCT = 25;

export interface StoreSupplierStat {
  name: string;
  amount: number;
  count: number;
}

export interface StoreStats {
  storeId: string;
  totalInvoicesCount: number;
  totalLedgerAmount: number;
  unpaidCount: number;
  unpaidTotal: number;
  overdueCount: number;
  overdueTotal: number;
  dueWithin7DaysCount: number;
  dueWithin7DaysTotal: number;
  estimatedMinGrossProfit: number;
  minMarkupPct: number;
  supplierTotals: Record<string, StoreSupplierStat>;
  updatedAtMs?: number;
  needsBackfill?: boolean;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const MAX_STAFF_CODES_CAP = 9;

export const TIER_LIMITS: Record<
  PlanTier,
  { scanLimit: number; maxTotalDevices: number; maxStaffCodes: number }
> = {
  starter: { scanLimit: 15, maxTotalDevices: 1, maxStaffCodes: 0 },
  pro: { scanLimit: 250, maxTotalDevices: 3, maxStaffCodes: 2 },
  wholesale: { scanLimit: 1000, maxTotalDevices: 10, maxStaffCodes: 9 },
};

export interface ScanQuotaBarTheme {
  pct: number;
  barColorClass: string;
  pillClass: string;
  textColorClass: string;
}

export function getScanUsageBarTheme(
  used: number,
  limit: number,
): ScanQuotaBarTheme {
  const safeUsed = Math.max(0, Number(used) || 0);
  const safeLimit = Math.max(0, Number(limit) || 0);
  const pct =
    safeLimit > 0 ? Math.min(100, Math.round((safeUsed / safeLimit) * 100)) : 0;
  if (pct >= 90) {
    return {
      pct,
      barColorClass: 'bg-[#DC2626]',
      pillClass: 'border-rose-200 bg-rose-50 text-[#DC2626]',
      textColorClass: 'text-[#DC2626]',
    };
  }
  if (pct >= 70) {
    return {
      pct,
      barColorClass: 'bg-[#D97706]',
      pillClass: 'border-amber-200 bg-amber-50 text-[#D97706]',
      textColorClass: 'text-[#D97706]',
    };
  }
  return {
    pct,
    barColorClass: 'bg-[#3B6E9C]',
    pillClass: 'border-[#BAE6FD] bg-[#F0F9FF] text-[#3B6E9C]',
    textColorClass: 'text-[#0F172A]',
  };
}

export function normalizeStaffCodesForTier(
  codes: StaffCodeRecord[],
  maxStaffCodes: number,
): StaffCodeRecord[] {
  const cap = Math.min(Math.max(0, maxStaffCodes), MAX_STAFF_CODES_CAP);
  if (cap === 0) return [];
  const seen = new Set<string>();
  const activeOnly: StaffCodeRecord[] = [];
  for (const sc of codes) {
    const key = String(sc.code || sc.id || '').trim().toUpperCase();
    if (!key || seen.has(key) || sc.status === 'revoked') continue;
    seen.add(key);
    activeOnly.push({ ...sc, code: key });
  }
  activeOnly.sort((a, b) => {
    const aScore =
      (a.status === 'claimed' || a.claimedByDeviceId ? 2 : 0) +
      (a.label ? 1 : 0);
    const bScore =
      (b.status === 'claimed' || b.claimedByDeviceId ? 2 : 0) +
      (b.label ? 1 : 0);
    return bScore - aScore;
  });
  return activeOnly.slice(0, cap);
}

export function normalizePlanTier(raw: unknown): PlanTier {
  const val = String(raw || '').trim().toLowerCase();
  if (
    val === 'pro' ||
    val === 'shop_pro' ||
    val === 'shop-pro' ||
    val === 'shoppro' ||
    val === 'shop pro'
  ) {
    return 'pro';
  }
  if (
    val === 'wholesale' ||
    val === 'wholesale & multi-store' ||
    val === 'wholesale_multi_store' ||
    val === 'multi_store' ||
    val === 'multi-store' ||
    val === 'enterprise'
  ) {
    return 'wholesale';
  }
  return 'starter';
}

export const normalizeTier = normalizePlanTier;

export function getMaxStaffCodesForTier(raw: unknown): number {
  return TIER_LIMITS[normalizePlanTier(raw)].maxStaffCodes;
}

function getCurrentPeriodKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export async function signInAdmin(email: string, password: string) {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  void setDoc(
    doc(db, 'users', cred.user.uid),
    {
      role: 'administrator',
      adminUid: cred.user.uid,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  ).catch((err) => {
    console.warn('[Auth] Post-login user profile sync warning:', err);
  });
  return cred.user;
}

export async function signInAdminWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  void setDoc(
    doc(db, 'users', cred.user.uid),
    {
      role: 'administrator',
      adminUid: cred.user.uid,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  ).catch((err) => {
    console.warn('[Auth] Post-Google login user profile sync warning:', err);
  });
  return cred.user;
}

export async function signInAdminWithApple() {
  const provider = new OAuthProvider('apple.com');
  provider.addScope('email');
  provider.addScope('name');
  const cred = await signInWithPopup(auth, provider);
  void setDoc(
    doc(db, 'users', cred.user.uid),
    {
      role: 'administrator',
      adminUid: cred.user.uid,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  ).catch((err) => {
    console.warn('[Auth] Post-Apple login user profile sync warning:', err);
  });
  return cred.user;
}

export async function linkAppleToCurrentUser() {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error(
      'Please sign in with your existing Google or Email account first.',
    );
  }
  const provider = new OAuthProvider('apple.com');
  provider.addScope('email');
  provider.addScope('name');
  const cred = await linkWithPopup(currentUser, provider);
  return cred.user;
}

export async function registerAdmin(
  email: string,
  password: string,
  storeName: string,
  language: 'en' | 'zh',
) {
  const cleanEmail = email.trim();
  const cleanStore = storeName.trim() || 'My BIM Store';
  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  const uid = cred.user.uid;

  try {
    await sendEmailVerification(cred.user);
  } catch (verifyErr) {
    console.warn(
      '[Auth] Non-blocking email verification send warning:',
      (verifyErr as { code?: unknown } | null)?.code || 'unknown',
    );
  }

  void Promise.all([
    setDoc(
      doc(db, 'users', uid),
      {
        role: 'administrator',
        adminUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    ),
    setDoc(
      doc(db, 'userSettings', uid),
      {
        businessName: cleanStore,
        businessEmail: cleanEmail,
        currency: 'JMD',
        defaultTaxRate: '15',
        defaultMinMarkupPercent: DEFAULT_MIN_MARKUP_PCT,
        defaultMinMarkup: DEFAULT_MIN_MARKUP_PCT,
        minMarkupPercent: DEFAULT_MIN_MARKUP_PCT,
        language,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    ),
  ]).catch((err) => {
    console.warn('[Auth] Post-registration Firestore setup warning:', err);
  });

  return cred.user;
}

export async function sendAdminPasswordReset(email: string) {
  await sendPasswordResetEmail(auth, email.trim());
}

let isSigningOut = false;
const activeListeners = new Set<() => void>();

function registerListener(unsub: () => void): () => void {
  const wrapped = () => {
    activeListeners.delete(wrapped);
    try {
      unsub();
    } catch {
      // Ignore listener teardown errors
    }
  };
  activeListeners.add(wrapped);
  return wrapped;
}

export function teardownActiveListeners(): void {
  isSigningOut = true;
  const listeners = Array.from(activeListeners);
  activeListeners.clear();
  for (const unsub of listeners) {
    try {
      unsub();
    } catch {
      // Ignore listener teardown errors
    }
  }
}

export function resetPortalSignOutState(): void {
  isSigningOut = false;
}

export function isPortalSigningOut(): boolean {
  return isSigningOut;
}

export async function signOutAdmin() {
  teardownActiveListeners();
  await signOut(auth);
}

export function parseLocalCalendarDateMs(raw: unknown): number | null {
  const s = String(raw || '').trim();
  if (!s || s === '—') return null;

  // Handle ISO YYYY-MM-DD (or YYYY-MM-DDTHH:...) in local calendar time
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]) - 1;
    const d = Number(isoMatch[3]);
    const dt = new Date(y, m, d);
    return Number.isNaN(dt.getTime()) ? null : dt.getTime();
  }

  const parsed = Date.parse(s);
  if (Number.isNaN(parsed)) return null;
  const dt = new Date(parsed);
  return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
}

const SUPPLIER_SUFFIX_RE =
  /\b(limited|ltd|incorporated|inc|corporation|corp|company|co|llc|plc)\b/gi;

export function normalizeSupplierLookupKey(name: string): string {
  const raw = String(name || '')
    .trim()
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!raw) return '';
  const stripped = raw
    .replace(SUPPLIER_SUFFIX_RE, ' ')
    .replace(/\s+/g, '')
    .trim();
  return stripped || raw.replace(/\s+/g, '');
}

export function resolveCreditDays(terms?: string): number | null {
  if (!terms) return null;
  if (coreIsImmediatePaymentTerms(terms)) {
    const raw = String(terms).trim().toUpperCase();
    return raw === 'DUE ON RECEIPT' ? 0 : null;
  }
  return coreResolveCreditDays(terms);
}

export function buildSupplierTermsMap(
  suppliers: SupplierProfileRecord[] = [],
): Map<string, string> {
  const map = new Map<string, string>();
  suppliers.forEach((sup) => {
    if (!sup.creditTerms) return;
    if (sup.id) map.set(sup.id, sup.creditTerms);
    const key = normalizeSupplierLookupKey(sup.name);
    if (key) map.set(key, sup.creditTerms);
  });
  return map;
}

export function isImmediatePaymentTerms(terms?: string): boolean {
  return coreIsImmediatePaymentTerms(terms);
}

export function resolveEffectiveDueDateMs(
  inv: Pick<InvoiceRecord, 'date' | 'dueDate' | 'creditTerms' | 'supplier'> & {
    supplierId?: string | null;
  },
  supplierTermsByKey?: Map<string, string>,
): number | null {
  return coreResolveEffectiveDueDateMs(inv, {
    supplierTermsMap: supplierTermsByKey,
  });
}

export function resolveEffectiveInvoiceStatus(
  inv: Pick<InvoiceRecord, 'status' | 'date' | 'dueDate' | 'creditTerms' | 'supplier'> &
    Partial<PaymentStatusRecord>,
  supplierTermsByKey?: Map<string, string>,
  todayStartMs?: number,
): 'paid' | 'due' | 'overdue' {
  return toLegacyInvoiceStatus(
    resolveInvoicePaymentStatus(inv, {
      supplierTermsMap: supplierTermsByKey,
      todayStartMs,
    }),
  );
}

function parseInvoiceStatus(data: Record<string, unknown>): 'paid' | 'due' | 'overdue' {
  const statusLower = String(data.status || '').trim().toLowerCase();
  if (
    data.isPaid === true ||
    data.paid === true ||
    statusLower === 'paid'
  ) {
    return 'paid';
  }
  const dueMs = parseLocalCalendarDateMs(data.dueDate);
  if (dueMs !== null) {
    const now = new Date();
    const todayStartMs = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    ).getTime();
    if (dueMs < todayStartMs) {
      return 'overdue';
    }
    return 'due';
  }
  if (statusLower === 'overdue') {
    return 'overdue';
  }
  return 'due';
}

const DISPLAY_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function formatDisplayDate(raw: unknown): string {
  const s = String(raw || '').trim();
  if (!s || s === '—') return '—';

  // Parse ISO YYYY-MM-DD (or YYYY-MM-DDTHH:...) in local calendar terms without UTC shift
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const mIdx = Number(isoMatch[2]) - 1;
    const d = Number(isoMatch[3]);
    if (mIdx >= 0 && mIdx < 12 && d >= 1 && d <= 31) {
      return `${DISPLAY_MONTHS[mIdx]} ${d}, ${y}`;
    }
  }

  const ms = parseLocalCalendarDateMs(s);
  if (ms === null) return s;
  const dt = new Date(ms);
  return `${DISPLAY_MONTHS[dt.getMonth()]} ${dt.getDate()}, ${dt.getFullYear()}`;
}

export function getDuplicateInvoiceIds(invoices: InvoiceRecord[]): Set<string> {
  return coreGetDuplicateInvoiceIds(invoices);
}

export function isExcludedReceiptRecord(
  raw: Record<string, unknown>,
): boolean {
  if (raw.isDeleted === true || raw.deleted === true) return true;
  if (
    raw.deletedAt !== undefined &&
    raw.deletedAt !== null &&
    raw.deletedAt !== ''
  ) {
    return true;
  }
  if (raw.isArchived === true || raw.archived === true) return true;
  const statusLower = String(raw.status ?? '').trim().toLowerCase();
  if (statusLower === 'deleted' || statusLower === 'archived') return true;
  return false;
}

export function isExcludedReceiptForStats(
  raw: Record<string, unknown>,
): boolean {
  if (isExcludedReceiptRecord(raw)) return true;
  if (
    raw.isDuplicate === true &&
    raw.duplicateDismissed !== true &&
    raw.notDuplicate !== true
  ) {
    return true;
  }
  return false;
}

function isIgnorableLegacyStatsQueryError(
  err: unknown,
  isPrimary: boolean,
): boolean {
  if (isPrimary) return false;
  const code = String((err as { code?: unknown } | null)?.code ?? '').toLowerCase();
  return (
    code === 'permission-denied' ||
    code === 'firestore/permission-denied' ||
    code === 'failed-precondition' ||
    code === 'firestore/failed-precondition'
  );
}

function normalizeLineItem(raw: unknown): InvoiceLineItem {
  const rawObj = (raw && typeof raw === 'object' ? raw : {}) as Record<
    string,
    unknown
  >;
  const item = normalizeLedgerLineItem(raw);
  const rawExplicitSku = String(
    rawObj.sku ??
    rawObj.skuCode ??
    rawObj.itemCode ??
    rawObj.item_code ??
    rawObj.code ??
    rawObj.productCode ??
    '',
  ).trim();
  const cleanedExplicitSku = rawExplicitSku
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const isPlaceholderSku =
    !cleanedExplicitSku ||
    cleanedExplicitSku === 'NA' ||
    cleanedExplicitSku === 'NONE' ||
    cleanedExplicitSku === 'NULL' ||
    cleanedExplicitSku === 'UNDEFINED' ||
    /^0+$/.test(cleanedExplicitSku);
  const explicitSku = isPlaceholderSku ? '' : rawExplicitSku;
  const parsedGct =
    rawObj.gctAmount !== undefined && rawObj.gctAmount !== null && rawObj.gctAmount !== ''
      ? Number(rawObj.gctAmount)
      : item.gctAmount !== undefined && item.gctAmount !== null
        ? Number(item.gctAmount)
        : null;
  const normalizedTaxMode = normalizeLineItemTaxMode(
    rawObj.taxMode ?? item.taxMode,
  );
  return {
    nameEn: item.nameEn,
    nameZh: item.nameZh,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    totalPrice: item.totalPrice,
    ...(explicitSku ? { itemCode: explicitSku, sku: explicitSku } : {}),
    ...(rawObj.uom ? { uom: String(rawObj.uom).trim() } : {}),
    ...(parsedGct !== null && Number.isFinite(parsedGct) && parsedGct >= 0
      ? { gctAmount: Number(parsedGct.toFixed(2)) }
      : {}),
    ...(normalizedTaxMode ? { taxMode: normalizedTaxMode } : {}),
    ...(rawObj.isSample === true ? { isSample: true } : {}),
    ...(rawObj.isPromotional === true ? { isPromotional: true } : {}),
    ...(rawObj.isCasePackPricing === true
      ? {
        isCasePackPricing: true,
        casePackMultiplier:
          typeof rawObj.casePackMultiplier === 'number' &&
            Number.isFinite(rawObj.casePackMultiplier) &&
            rawObj.casePackMultiplier > 1
            ? rawObj.casePackMultiplier
            : null,
      }
      : {}),
  };
}

const INVOICE_NO_PLACEHOLDER_RE = /^(n\/?a|null|undefined|none|-+|—)$/i;

export function normalizeInvoiceNumberDisplay(value: unknown): string {
  const clean = String(value ?? '').trim();
  if (!clean || INVOICE_NO_PLACEHOLDER_RE.test(clean)) return '—';
  return clean;
}

function extractDismissedAlertKeys(data: Record<string, unknown>): string[] {
  const keys = new Set<string>();
  const collect = (raw: unknown) => {
    if (Array.isArray(raw)) {
      for (const entry of raw) {
        const clean = String(entry ?? '').trim();
        if (clean) keys.add(clean);
      }
      return;
    }
    if (raw && typeof raw === 'object') {
      for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
        if (v) {
          const clean = String(k).trim();
          if (clean) keys.add(clean);
        }
      }
    }
  };
  collect(data.dismissedPriceAlerts);
  collect(data.dismissedAlerts);
  return Array.from(keys);
}

function hydrateSummaryReceiptRecord(
  docId: string,
  rawData: Record<string, unknown>,
  defaultCurrency: string,
): { sortMs: number; record: InvoiceRecord } {
  const data = stripHeavyFieldsFromReceipt(rawData);
  const core = normalizeLedgerReceipt(docId, data, defaultCurrency);
  const rawImageUrls = Array.isArray(data.imageUrls)
    ? data.imageUrls.filter((u): u is string => typeof u === 'string' && u.startsWith('http'))
    : [];
  const directUrl =
    typeof data.imageUrl === 'string' && data.imageUrl.startsWith('http')
      ? data.imageUrl
      : rawImageUrls[0] || null;
  const storagePath =
    typeof data.storagePath === 'string' && data.storagePath.trim()
      ? data.storagePath.trim()
      : null;

  const items: InvoiceLineItem[] = core.items.map(normalizeLineItem);
  const sortMs = core.createdAtMs;

  const scannedDate = formatDocDate(data.scannedAt || data.createdAt);
  const isStaff = data.scannedByRole === 'staff' || data.createdByRole === 'staff';
  const staffCode = String(
    data.scannedByCode || data.staffCode || data.scannedByStaffCode || '',
  )
    .trim()
    .toUpperCase();
  const rawLabel = normalizeOptionalActorText(data.scannedByLabel ?? data.scannedBy);
  const rawScannedByName = normalizeOptionalActorText(
    data.scannedByName ?? data.staffName,
  );
  const scannedByRole: 'staff' | 'admin' = isStaff ? 'staff' : 'admin';
  const scannedByActor = resolveInvoiceScannedByDisplay({
    scannedByRole,
    scannedByCode: staffCode,
    scannedByLabel: rawLabel,
    scannedByName: rawScannedByName,
    scannedByActor: normalizeOptionalActorText(data.scannedByActor),
  });

  return {
    sortMs,
    record: {
      id: core.id,
      supplier: core.supplier,
      supplierId: data.supplierId ? String(data.supplierId).trim() : null,
      ...(data.accountNumber
        ? { accountNumber: String(data.accountNumber).trim() }
        : {}),
      invoiceNumber: normalizeInvoiceNumberDisplay(core.invoiceNumber),
      date: formatDocDate(data.invoiceDate || data.createdAt),
      dueDate: formatDocDate(data.dueDate),
      status: parseInvoiceStatus(data),
      subtotal: core.subtotal,
      originalTotal: Number.isFinite(Number(data.originalTotal))
        ? Number(data.originalTotal)
        : core.total + core.creditNoteAmount,
      total: core.total,
      taxAmount: core.taxAmount,
      ...(core.taxLabel ? { taxLabel: core.taxLabel } : {}),
      ...(core.taxRate ? { taxRate: core.taxRate } : {}),
      ...(core.invoiceTaxMode ? { invoiceTaxMode: core.invoiceTaxMode } : {}),
      currency: core.currency,
      ownerUid: String(data.ownerUid || data.uid || data.adminUid || '').trim() || null,
      imageUrl: directUrl,
      ...(rawImageUrls.length > 0 ? { imageUrls: rawImageUrls } : {}),
      storagePath,
      ...(data.hasLocalPhoto !== undefined
        ? { hasLocalPhoto: Boolean(data.hasLocalPhoto) }
        : {}),
      ...(data.imageSynced !== undefined
        ? { imageSynced: Boolean(data.imageSynced) }
        : {}),
      ...(data.isDuplicatedImageRef ? { isDuplicatedImageRef: true } : {}),
      ...(data.duplicatedFromInvoiceId
        ? { duplicatedFromInvoiceId: String(data.duplicatedFromInvoiceId).trim() }
        : {}),
      creditTerms: data.creditTerms ? String(data.creditTerms).trim() : undefined,
      scannedByActor,
      ...(staffCode ? { scannedByCode: staffCode } : {}),
      ...(rawLabel ? { scannedByLabel: rawLabel } : {}),
      ...(rawScannedByName ? { scannedByName: rawScannedByName } : {}),
      scannedByRole,
      scannedDate: scannedDate !== '—' ? scannedDate : '',
      createdAtMs: sortMs,
      postedToQuickBooks: Boolean(data.postedToQuickBooks),
      paymentConfirmationNumber: normalizePaymentRef(
        data.paymentConfirmationNumber ?? data.paymentRef,
      ),
      isDuplicate: core.isDuplicate,
      clientId: data.clientId ? String(data.clientId).trim() : null,
      isDeleted: core.isDeleted,
      deletedAt: data.deletedAt ? String(data.deletedAt) : null,
      creditNoteAmount: core.creditNoteAmount,
      creditAmount: core.creditNoteAmount,
      isCreditNote: core.isCreditNote,
      hasCreditNote: core.hasCreditNote,
      markupPercent:
        data.markupPercent !== undefined &&
          data.markupPercent !== null &&
          Number.isFinite(Number(data.markupPercent))
          ? Math.max(0, Number(data.markupPercent))
          : null,
      priceHikeDismissed: core.priceHikeDismissed,
      priceCheckDismissed: core.priceCheckDismissed,
      duplicateDismissed: core.duplicateDismissed,
      ...(typeof data.imageRotation === 'number' && Number.isFinite(data.imageRotation)
        ? { imageRotation: ((Math.round(data.imageRotation / 90) * 90) % 360 + 360) % 360 }
        : {}),
      dismissedAlertKeys: core.dismissedAlertKeys,
      mergedFromSupplierId: data.mergedFromSupplierId
        ? String(data.mergedFromSupplierId).trim()
        : null,
      mergedFromSupplierName: data.mergedFromSupplierName
        ? String(data.mergedFromSupplierName).trim()
        : null,
      mergedFromSupplierKey: data.mergedFromSupplierKey
        ? String(data.mergedFromSupplierKey).trim()
        : null,
      ...(core.extractionValidation
        ? { extractionValidation: core.extractionValidation }
        : {}),
      items,
    },
  };
}

export type ReceiptOwnerField = 'uid' | 'ownerUid' | 'userId' | 'adminUid';

export async function fetchOlderReceiptsPage(
  ownerUid: string,
  cursor: QueryDocumentSnapshot | number,
  options: {
    defaultCurrency?: string;
    pageSize?: number;
    ownerField?: ReceiptOwnerField;
  } = {},
): Promise<{
  invoices: InvoiceRecord[];
  lastDoc: QueryDocumentSnapshot | null;
  nextCursorMs: number | null;
  hasMore: boolean;
}> {
  const cleanUid = String(ownerUid || '').trim();
  const pageSize = options.pageSize ?? INITIAL_INVOICE_QUERY_LIMIT;
  const ownerField: ReceiptOwnerField = options.ownerField || 'uid';
  if (!cleanUid || !cursor) {
    return { invoices: [], lastDoc: null, nextCursorMs: null, hasMore: false };
  }

  const cursorValue =
    typeof cursor === 'number' ? Timestamp.fromMillis(cursor) : cursor;

  let snap;
  try {
    snap = await getDocs(
      query(
        collection(db, 'receipts'),
        where('uid', '==', cleanUid),
        where(ownerField, '==', cleanUid),
        orderBy('createdAt', 'desc'),
        orderBy('__name__', 'desc'),
        startAfter(cursorValue),
        limit(pageSize),
      ),
    );
  } catch {
    snap = await getDocs(
      query(
        collection(db, 'receipts'),
        where('uid', '==', cleanUid),
        where(ownerField, '==', cleanUid),
        orderBy('createdAt', 'desc'),
        startAfter(cursorValue),
        limit(pageSize),
      ),
    );
  }

  const hydrated: Array<{ sortMs: number; record: InvoiceRecord }> = [];
  snap.forEach((d) => {
    const raw = (d.data() || {}) as Record<string, unknown>;
    if (isExcludedReceiptRecord(raw)) {
      console.info('[LoadMoreDupDiag] skipped excluded receipt in loadMore', {
        id: d.id,
        clientId: raw.clientId ? String(raw.clientId).trim() : null,
        invoiceNumber: String(raw.invoiceNumber ?? ''),
        isDeleted: Boolean(raw.isDeleted ?? raw.deleted),
        deletedAt: raw.deletedAt ?? null,
        isArchived: Boolean(raw.isArchived ?? raw.archived),
        status: raw.status ?? null,
        source: 'loadMore',
      });
      return;
    }
    hydrated.push(
      hydrateSummaryReceiptRecord(
        d.id,
        raw,
        options.defaultCurrency || 'JMD',
      ),
    );
  });
  hydrated.sort((a, b) => b.sortMs - a.sortMs);
  const lastMs =
    hydrated.length > 0 ? hydrated[hydrated.length - 1].sortMs : null;
  const lastDoc =
    snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
  return {
    invoices: hydrated.map((h) => h.record),
    lastDoc,
    nextCursorMs: lastMs && lastMs > 0 ? lastMs : null,
    hasMore: snap.size >= pageSize,
  };
}

export async function fetchAllStoreReceiptsForAlerts(
  ownerUid: string,
  options: { defaultCurrency?: string } = {},
): Promise<InvoiceRecord[]> {
  const cleanUid = String(ownerUid || '').trim();
  if (!cleanUid) return [];

  const defaultCurrency = options.defaultCurrency || 'JMD';
  const primarySnap = await getDocs(
    query(collection(db, 'receipts'), where('uid', '==', cleanUid)),
  ).catch(() => null);

  let docs = primarySnap?.docs ?? [];
  if (docs.length === 0) {
    const [ownerSnap, userSnap, adminSnap] = await Promise.all([
      getDocs(
        query(collection(db, 'receipts'), where('ownerUid', '==', cleanUid)),
      ).catch(() => null),
      getDocs(
        query(collection(db, 'receipts'), where('userId', '==', cleanUid)),
      ).catch(() => null),
      getDocs(
        query(collection(db, 'receipts'), where('adminUid', '==', cleanUid)),
      ).catch(() => null),
    ]);
    const byId = new Map<string, (typeof docs)[number]>();
    for (const d of ownerSnap?.docs ?? []) byId.set(d.id, d);
    for (const d of userSnap?.docs ?? []) byId.set(d.id, d);
    for (const d of adminSnap?.docs ?? []) byId.set(d.id, d);
    docs = Array.from(byId.values());
  }

  const hydrated: Array<{ sortMs: number; record: InvoiceRecord }> = [];
  const seenClientIds = new Set<string>();
  for (const d of docs) {
    const raw = (d.data() || {}) as Record<string, unknown>;
    if (isExcludedReceiptRecord(raw)) continue;
    const rawClientId = raw.clientId ? String(raw.clientId).trim() : '';
    if (rawClientId) {
      if (seenClientIds.has(rawClientId)) continue;
      seenClientIds.add(rawClientId);
    }
    hydrated.push(hydrateSummaryReceiptRecord(d.id, raw, defaultCurrency));
  }
  hydrated.sort((a, b) => b.sortMs - a.sortMs);
  return hydrated.map((h) => h.record);
}

export async function fetchOpenUnpaidReceipts(
  ownerUid: string,
  options: { defaultCurrency?: string } = {},
): Promise<InvoiceRecord[]> {
  const cleanUid = String(ownerUid || '').trim();
  if (!cleanUid) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, 'receipts'),
        where('uid', '==', cleanUid),
        where('isPaid', '==', false),
        limit(100),
      ),
    );
    const list: InvoiceRecord[] = [];
    snap.forEach((d) => {
      const raw = (d.data() || {}) as Record<string, unknown>;
      if (isExcludedReceiptRecord(raw)) return;
      list.push(
        hydrateSummaryReceiptRecord(
          d.id,
          raw,
          options.defaultCurrency || 'JMD',
        ).record,
      );
    });
    return list;
  } catch {
    return [];
  }
}

export async function fetchReceiptDetails(
  invoiceId: string,
  defaultCurrency = 'JMD',
): Promise<InvoiceRecord | null> {
  const cleanId = String(invoiceId || '').trim();
  if (!cleanId) return null;
  try {
    const snap = await getDoc(doc(db, 'receipts', cleanId));
    if (!snap.exists()) return null;
    const raw = (snap.data() || {}) as Record<string, unknown>;
    return hydrateSummaryReceiptRecord(cleanId, raw, defaultCurrency).record;
  } catch {
    return null;
  }
}

export async function cleanupLegacyImageDataUrls(
  ownerUid: string,
): Promise<{ scanned: number; cleaned: number }> {
  const cleanUid = String(ownerUid || '').trim();
  if (!cleanUid) return { scanned: 0, cleaned: 0 };

  const snap = await getDocs(
    query(collection(db, 'receipts'), where('uid', '==', cleanUid), limit(500)),
  );
  let cleaned = 0;
  let batch = writeBatch(db);
  let opsInBatch = 0;

  for (const d of snap.docs) {
    const raw = (d.data() || {}) as Record<string, unknown>;
    const rawUrls = Array.isArray(raw.imageUrls)
      ? raw.imageUrls.filter(
        (u): u is string => typeof u === 'string' && u.startsWith('http'),
      )
      : [];
    const hasStorageUrl =
      (typeof raw.imageUrl === 'string' && raw.imageUrl.startsWith('http')) ||
      rawUrls.length > 0;
    const hasLegacyDataUrl =
      typeof raw.imageDataUrl === 'string' && raw.imageDataUrl.trim().length > 0;

    if (hasStorageUrl && hasLegacyDataUrl) {
      batch.update(doc(db, 'receipts', d.id), {
        imageDataUrl: deleteField(),
        imageSynced: true,
      });
      cleaned += 1;
      opsInBatch += 1;
      if (opsInBatch >= 400) {
        await batch.commit();
        batch = writeBatch(db);
        opsInBatch = 0;
      }
    }
  }

  if (opsInBatch > 0) {
    await batch.commit();
  }
  return { scanned: snap.size, cleaned };
}

export function normalizeStatsSupplierKey(name: string): string {
  const clean = normalizeSupplierLookupKey(name) || 'unknown_supplier';
  return clean.replace(/[.$/[\]#~*]/g, '_');
}

interface ReceiptStatsContribution {
  totalCount: number;
  totalAmount: number;
  unpaidCount: number;
  unpaidTotal: number;
  overdueCount: number;
  overdueTotal: number;
  dueWithin7DaysCount: number;
  dueWithin7DaysTotal: number;
  estimatedMinGrossProfit: number;
  supplierKey: string | null;
  supplierName: string;
  supplierAmount: number;
  supplierCount: number;
}

const ZERO_RECEIPT_STATS_CONTRIBUTION: ReceiptStatsContribution = {
  totalCount: 0,
  totalAmount: 0,
  unpaidCount: 0,
  unpaidTotal: 0,
  overdueCount: 0,
  overdueTotal: 0,
  dueWithin7DaysCount: 0,
  dueWithin7DaysTotal: 0,
  estimatedMinGrossProfit: 0,
  supplierKey: null,
  supplierName: '',
  supplierAmount: 0,
  supplierCount: 0,
};

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function resolvePreTaxSubtotal(
  subtotal: unknown,
  total: unknown,
  taxAmount: unknown,
): number {
  const sub = Number(subtotal);
  if (Number.isFinite(sub) && sub > 0) return round2(sub);
  const tot = Math.max(0, Number(total) || 0);
  const tax = Math.max(0, Number(taxAmount) || 0);
  return round2(Math.max(0, tot - tax));
}

export function resolveEffectiveMarkupPercent(
  invoiceMarkupPercent: unknown,
  defaultMinMarkupPercent: unknown = DEFAULT_MIN_MARKUP_PCT,
): number {
  if (
    invoiceMarkupPercent !== undefined &&
    invoiceMarkupPercent !== null &&
    invoiceMarkupPercent !== '' &&
    Number.isFinite(Number(invoiceMarkupPercent))
  ) {
    return Math.max(0, Number(invoiceMarkupPercent));
  }
  const def = Number(defaultMinMarkupPercent);
  return Number.isFinite(def) && def >= 0 ? def : DEFAULT_MIN_MARKUP_PCT;
}

export function calculateEstMinProfit(
  preTaxSubtotal: number,
  effectiveMarkupPercent: number,
): number {
  const sub = Math.max(0, Number(preTaxSubtotal) || 0);
  const pct = Math.max(0, Number(effectiveMarkupPercent) || 0);
  return round2(sub * (pct / 100));
}

function computeReceiptStatsContribution(
  raw: Record<string, unknown>,
  minMarkupPct = DEFAULT_MIN_MARKUP_PCT,
  supplierTermsByKey?: Map<string, string>,
): ReceiptStatsContribution {
  const isPaidFlag =
    raw.isPaid === true ||
    raw.paid === true ||
    String(raw.status ?? '').toLowerCase() === 'paid';
  const rawDateVal = raw.date ?? raw.invoiceDate ?? raw.createdAt;
  const dateStr =
    typeof rawDateVal === 'string'
      ? rawDateVal.trim()
      : formatDocDate(rawDateVal);
  const rawDueVal = raw.dueDate;
  const dueDateStr =
    typeof rawDueVal === 'string'
      ? rawDueVal.trim()
      : rawDueVal
        ? formatDocDate(rawDueVal)
        : '';
  const creditTerms = String(raw.creditTerms ?? '').trim();
  const supplierName =
    String(
      raw.supplier ?? raw.supplierName ?? raw.companyName ?? 'Unknown Supplier',
    ).trim() || 'Unknown Supplier';

  const paymentStatus = isPaidFlag
    ? 'paid'
    : resolveInvoicePaymentStatus(
      {
        ...(raw as Partial<PaymentStatusRecord>),
        isPaid: isPaidFlag,
        status:
          String(raw.status ?? '').toLowerCase() === 'overdue'
            ? 'overdue'
            : 'due',
        date: dateStr,
        dueDate: dueDateStr,
        creditTerms,
        supplier: supplierName,
      },
      { supplierTermsMap: supplierTermsByKey, dueSoonDays: 7 },
    );

  const rawTotal = Number(raw.adjustedTotal ?? raw.total ?? raw.grandTotal ?? 0);
  const totalNum = Number.isFinite(rawTotal) ? rawTotal : 0;
  const rawTax = Number(raw.taxAmount ?? raw.tax ?? 0);
  const taxNum = Number.isFinite(rawTax) ? rawTax : 0;
  const subtotalNum = resolvePreTaxSubtotal(raw.subtotal, totalNum, taxNum);
  const effectiveMarkup = resolveEffectiveMarkupPercent(
    raw.markupPercent,
    minMarkupPct,
  );
  const estimatedMinGrossProfit = calculateEstMinProfit(
    subtotalNum,
    effectiveMarkup,
  );

  const isSettled =
    paymentStatus === 'paid' ||
    paymentStatus === 'settled' ||
    isSettledOrNonPayable(raw as Partial<PaymentStatusRecord>);
  const isOverdue = !isSettled && paymentStatus === 'overdue';
  const isDueWithin7Days =
    !isSettled &&
    (paymentStatus === 'due_today' || paymentStatus === 'due_soon');
  const isUnpaid = !isSettled;

  return {
    totalCount: 1,
    totalAmount: round2(totalNum),
    unpaidCount: isUnpaid ? 1 : 0,
    unpaidTotal: isUnpaid ? round2(totalNum) : 0,
    overdueCount: isOverdue ? 1 : 0,
    overdueTotal: isOverdue ? round2(totalNum) : 0,
    dueWithin7DaysCount: isDueWithin7Days ? 1 : 0,
    dueWithin7DaysTotal: isDueWithin7Days ? round2(totalNum) : 0,
    estimatedMinGrossProfit,
    supplierKey: isUnpaid ? normalizeStatsSupplierKey(supplierName) : null,
    supplierName: isUnpaid ? supplierName : '',
    supplierAmount: isUnpaid ? round2(totalNum) : 0,
    supplierCount: isUnpaid ? 1 : 0,
  };
}

export async function applyStoreStatsDelta(
  storeId: string,
  prevRaw: Record<string, unknown> | null,
  nextRaw: Record<string, unknown> | null,
  minMarkupPct?: number,
): Promise<void> {
  const cleanStoreId = String(storeId || '').trim();
  if (!cleanStoreId) return;

  let resolvedMinMarkup =
    minMarkupPct !== undefined && Number.isFinite(Number(minMarkupPct))
      ? Math.max(0, Number(minMarkupPct))
      : undefined;
  if (resolvedMinMarkup === undefined) {
    const settingsSnap = await getDoc(
      doc(db, 'userSettings', cleanStoreId),
    ).catch(() => null);
    const rawPct = settingsSnap?.exists()
      ? settingsSnap.data()?.defaultMinMarkupPercent
      : undefined;
    resolvedMinMarkup = resolveEffectiveMarkupPercent(
      rawPct,
      DEFAULT_MIN_MARKUP_PCT,
    );
  }

  const prev =
    prevRaw && !isExcludedReceiptForStats(prevRaw)
      ? computeReceiptStatsContribution(prevRaw, resolvedMinMarkup)
      : ZERO_RECEIPT_STATS_CONTRIBUTION;
  const next =
    nextRaw && !isExcludedReceiptForStats(nextRaw)
      ? computeReceiptStatsContribution(nextRaw, resolvedMinMarkup)
      : ZERO_RECEIPT_STATS_CONTRIBUTION;

  const dTotal = next.totalCount - prev.totalCount;
  const dTotalAmount = round2(next.totalAmount - prev.totalAmount);
  const dUnpaid = next.unpaidCount - prev.unpaidCount;
  const dUnpaidTotal = round2(next.unpaidTotal - prev.unpaidTotal);
  const dOverdueCount = next.overdueCount - prev.overdueCount;
  const dOverdueTotal = round2(next.overdueTotal - prev.overdueTotal);
  const dDue7Count = next.dueWithin7DaysCount - prev.dueWithin7DaysCount;
  const dDue7Total = round2(
    next.dueWithin7DaysTotal - prev.dueWithin7DaysTotal,
  );
  const dProfit = round2(
    next.estimatedMinGrossProfit - prev.estimatedMinGrossProfit,
  );

  const supplierDeltas = new Map<
    string,
    { name?: string; amount: number; count: number }
  >();
  if (prev.supplierKey) {
    supplierDeltas.set(prev.supplierKey, {
      amount: -prev.supplierAmount,
      count: -prev.supplierCount,
    });
  }
  if (next.supplierKey) {
    const existing = supplierDeltas.get(next.supplierKey);
    if (existing) {
      existing.name = next.supplierName;
      existing.amount = round2(existing.amount + next.supplierAmount);
      existing.count += next.supplierCount;
    } else {
      supplierDeltas.set(next.supplierKey, {
        name: next.supplierName,
        amount: next.supplierAmount,
        count: next.supplierCount,
      });
    }
  }

  const supplierTotalsPatch: Record<string, Record<string, unknown>> = {};
  supplierDeltas.forEach((delta, key) => {
    if (delta.amount === 0 && delta.count === 0) return;
    supplierTotalsPatch[key] = {
      ...(delta.name ? { name: delta.name } : {}),
      amount: increment(delta.amount),
      count: increment(delta.count),
    };
  });

  const statsPayload: Record<string, unknown> = {
    storeId: cleanStoreId,
    minMarkupPct: resolvedMinMarkup,
    updatedAt: serverTimestamp(),
  };
  if (dTotal !== 0) statsPayload.totalInvoicesCount = increment(dTotal);
  if (dTotalAmount !== 0)
    statsPayload.totalLedgerAmount = increment(dTotalAmount);
  if (dUnpaid !== 0) statsPayload.unpaidCount = increment(dUnpaid);
  if (dUnpaidTotal !== 0) statsPayload.unpaidTotal = increment(dUnpaidTotal);
  if (dOverdueCount !== 0) statsPayload.overdueCount = increment(dOverdueCount);
  if (dOverdueTotal !== 0) statsPayload.overdueTotal = increment(dOverdueTotal);
  if (dDue7Count !== 0)
    statsPayload.dueWithin7DaysCount = increment(dDue7Count);
  if (dDue7Total !== 0)
    statsPayload.dueWithin7DaysTotal = increment(dDue7Total);
  if (dProfit !== 0) statsPayload.estimatedMinGrossProfit = increment(dProfit);
  if (Object.keys(supplierTotalsPatch).length > 0) {
    statsPayload.supplierTotals = supplierTotalsPatch;
  }

  try {
    await setDoc(doc(db, 'storeStats', cleanStoreId), statsPayload, {
      merge: true,
    });
  } catch (err: unknown) {
    const errCode = String((err as { code?: string })?.code || '');
    if (
      errCode !== 'permission-denied' &&
      errCode !== 'firestore/permission-denied'
    ) {
      throw err;
    }
    // Server-side syncStoreStatsOnReceiptWrite maintains storeStats when locked read-only.
  }
}

function parseStoreStatsDoc(
  storeId: string,
  data: Record<string, unknown>,
): StoreStats {
  const rawSupplierTotals =
    data.supplierTotals && typeof data.supplierTotals === 'object'
      ? (data.supplierTotals as Record<string, Record<string, unknown>>)
      : {};
  const supplierTotals: Record<string, StoreSupplierStat> = {};
  let derivedUnpaidTotal = 0;
  for (const [key, entry] of Object.entries(rawSupplierTotals)) {
    if (!entry || typeof entry !== 'object') continue;
    const count = Math.max(0, Math.round(Number(entry.count) || 0));
    const amount = Math.max(0, round2(Number(entry.amount) || 0));
    if (count <= 0 && amount <= 0.005) continue;
    supplierTotals[key] = {
      name: String(entry.name || key).trim() || 'Unknown Supplier',
      amount,
      count,
    };
    derivedUnpaidTotal = round2(derivedUnpaidTotal + amount);
  }
  const hasExplicitUnpaidTotal =
    data.unpaidTotal !== undefined && data.unpaidTotal !== null;
  const unpaidTotal = hasExplicitUnpaidTotal
    ? Math.max(0, round2(Number(data.unpaidTotal) || 0))
    : derivedUnpaidTotal;
  const updatedAtRaw = data.updatedAt as
    | { toMillis?: () => number }
    | undefined;
  return {
    storeId,
    totalInvoicesCount: Math.max(
      0,
      Math.round(Number(data.totalInvoicesCount) || 0),
    ),
    totalLedgerAmount: Math.max(0, round2(Number(data.totalLedgerAmount) || 0)),
    unpaidCount: Math.max(0, Math.round(Number(data.unpaidCount) || 0)),
    unpaidTotal,
    overdueCount: Math.max(0, Math.round(Number(data.overdueCount) || 0)),
    overdueTotal: Math.max(0, round2(Number(data.overdueTotal) || 0)),
    dueWithin7DaysCount: Math.max(
      0,
      Math.round(Number(data.dueWithin7DaysCount) || 0),
    ),
    dueWithin7DaysTotal: Math.max(
      0,
      round2(Number(data.dueWithin7DaysTotal) || 0),
    ),
    estimatedMinGrossProfit: Math.max(
      0,
      round2(Number(data.estimatedMinGrossProfit) || 0),
    ),
    minMarkupPct: (() => {
      const rawPct =
        data.minMarkupPct !== undefined &&
          data.minMarkupPct !== null &&
          data.minMarkupPct !== ''
          ? Number(data.minMarkupPct)
          : DEFAULT_MIN_MARKUP_PCT;
      return Number.isFinite(rawPct)
        ? Math.max(0, rawPct)
        : DEFAULT_MIN_MARKUP_PCT;
    })(),
    supplierTotals,
    updatedAtMs:
      typeof updatedAtRaw?.toMillis === 'function'
        ? updatedAtRaw.toMillis()
        : undefined,
    needsBackfill:
      data.overdueTotal === undefined ||
      data.dueWithin7DaysTotal === undefined ||
      data.estimatedMinGrossProfit === undefined ||
      data.minMarkupPct === undefined,
  };
}

export async function recalculateStoreStats(
  storeId: string,
  minMarkupPct = DEFAULT_MIN_MARKUP_PCT,
): Promise<StoreStats> {
  const cleanStoreId = String(storeId || '').trim();
  if (!cleanStoreId) {
    throw new Error('Store ID is required to recalculate KPIs.');
  }

  const queries = [
    query(collection(db, 'receipts'), where('uid', '==', cleanStoreId)),
    query(collection(db, 'receipts'), where('ownerUid', '==', cleanStoreId)),
    query(collection(db, 'receipts'), where('userId', '==', cleanStoreId)),
    query(collection(db, 'receipts'), where('adminUid', '==', cleanStoreId)),
  ];
  const [suppliersSnap, userSettingsSnap, ...queryResults] = await Promise.all([
    getDocs(collection(db, 'users', cleanStoreId, 'suppliers')).catch(
      () => null,
    ),
    getDoc(doc(db, 'userSettings', cleanStoreId)).catch(() => null),
    ...queries.map((q) =>
      getDocs(q).then(
        (value) => ({ status: 'fulfilled' as const, value }),
        (reason) => ({ status: 'rejected' as const, reason }),
      ),
    ),
  ]);
  const deletedIds = new Set<string>(deletedInvoiceIdsSet);
  const remoteDeleted = userSettingsSnap?.exists()
    ? (userSettingsSnap.data()?.deletedInvoiceIds as unknown)
    : null;
  if (Array.isArray(remoteDeleted)) {
    remoteDeleted.forEach((id) => {
      const clean = String(id || '').trim();
      if (clean) deletedIds.add(clean);
    });
  }
  const supplierList: SupplierProfileRecord[] = [];
  if (suppliersSnap) {
    suppliersSnap.docs.forEach((d) => {
      if (d.id.startsWith('__')) return;
      const sd = (d.data() || {}) as Record<string, unknown>;
      supplierList.push({
        id: d.id,
        name: String(sd.name || '').trim(),
        category: String(sd.category || ''),
        phone: String(sd.phone || ''),
        whatsapp: String(sd.whatsapp || ''),
        accountCode: String(sd.accountNumber || sd.accountCode || ''),
        creditTerms: String(sd.creditTerms || ''),
        notes: String(sd.notes || ''),
      });
    });
  }
  const supplierTermsByKey = buildSupplierTermsMap(supplierList);

  const byId = new Map<string, Record<string, unknown>>();
  for (let i = 0; i < queryResults.length; i += 1) {
    const res = queryResults[i];
    if (res.status === 'rejected') {
      if (!isIgnorableLegacyStatsQueryError(res.reason, i === 0)) {
        throw res.reason;
      }
      continue;
    }
    res.value.docs.forEach((d) => {
      if (!byId.has(d.id)) {
        byId.set(d.id, d.data() as Record<string, unknown>);
      }
    });
  }

      let totalInvoicesCount = 0;
      let totalLedgerAmount = 0;
      let unpaidCount = 0;
      let unpaidTotal = 0;
      let overdueCount = 0;
      let overdueTotal = 0;
      let dueWithin7DaysCount = 0;
      let dueWithin7DaysTotal = 0;
      let estimatedMinGrossProfit = 0;
      const supplierTotals: Record<string, StoreSupplierStat> = {};

      byId.forEach((raw, docId) => {
        const rawId = String(raw.id || '').trim();
        const rawClientId = String(raw.clientId || '').trim();
        const rawReceiptId = String(raw.receiptId || '').trim();
        if (
          deletedIds.has(docId) ||
          isInvoiceDeleted(docId) ||
          (rawId && (deletedIds.has(rawId) || isInvoiceDeleted(rawId))) ||
          (rawClientId &&
            (deletedIds.has(rawClientId) || isInvoiceDeleted(rawClientId))) ||
          (rawReceiptId &&
            (deletedIds.has(rawReceiptId) || isInvoiceDeleted(rawReceiptId)))
        ) {
          return;
        }
        if (isExcludedReceiptRecord(raw)) return;
        if (isExcludedReceiptForStats(raw)) return;
        const c = computeReceiptStatsContribution(
          raw,
          minMarkupPct,
          supplierTermsByKey,
        );
        totalInvoicesCount += c.totalCount;
        totalLedgerAmount = round2(totalLedgerAmount + c.totalAmount);
        unpaidCount += c.unpaidCount;
        unpaidTotal = round2(unpaidTotal + c.unpaidTotal);
        overdueCount += c.overdueCount;
        overdueTotal = round2(overdueTotal + c.overdueTotal);
        dueWithin7DaysCount += c.dueWithin7DaysCount;
        dueWithin7DaysTotal = round2(dueWithin7DaysTotal + c.dueWithin7DaysTotal);
        estimatedMinGrossProfit = round2(
          estimatedMinGrossProfit + c.estimatedMinGrossProfit,
        );
        if (c.supplierKey) {
          const prev = supplierTotals[c.supplierKey];
          if (prev) {
            prev.amount = round2(prev.amount + c.supplierAmount);
            prev.count += c.supplierCount;
          } else {
            supplierTotals[c.supplierKey] = {
              name: c.supplierName,
              amount: c.supplierAmount,
              count: c.supplierCount,
            };
          }
        }
      });

      const nextStats: StoreStats = {
        storeId: cleanStoreId,
        totalInvoicesCount,
        totalLedgerAmount,
        unpaidCount,
        unpaidTotal,
        overdueCount,
        overdueTotal,
        dueWithin7DaysCount,
        dueWithin7DaysTotal,
        estimatedMinGrossProfit,
        minMarkupPct,
        supplierTotals,
        updatedAtMs: Date.now(),
      };

      const statsDocPayload = {
        storeId: cleanStoreId,
        totalInvoicesCount,
        totalLedgerAmount,
        unpaidCount,
        unpaidTotal,
        overdueCount,
        overdueTotal,
        dueWithin7DaysCount,
        dueWithin7DaysTotal,
        estimatedMinGrossProfit,
        minMarkupPct,
        supplierTotals,
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'storeStats', cleanStoreId), statsDocPayload);
      } catch (err) {
        const e = err as { code?: string; message?: string };
        console.error('[SaveSettingsDiag]', {
          path: `storeStats/${cleanStoreId}`,
          payload: statsDocPayload,
          code: e?.code,
          message: e?.message ?? String(err),
        });
        throw err;
      }

      return nextStats;
}

export function subscribeToStoreStats(
      storeId: string,
      onStats: (stats: StoreStats | null, exists: boolean) => void,
      onError?: (err: Error) => void,
    ): () => void {
      const cleanStoreId = String(storeId || '').trim();
      if (!cleanStoreId) return () => { };
      const unsub = onSnapshot(
        doc(db, 'storeStats', cleanStoreId),
        (snap) => {
          if (!snap.exists()) {
            onStats(null, false);
            return;
          }
          onStats(
            parseStoreStatsDoc(cleanStoreId, snap.data() as Record<string, unknown>),
            true,
          );
        },
        (err) => {
          onError?.(err instanceof Error ? err : new Error(String(err)));
        },
      );
      return registerListener(unsub);
    }

    export async function fetchStoreReceiptsCountFallback(
      storeId: string,
    ): Promise<number> {
      const cleanStoreId = String(storeId || '').trim();
      if (!cleanStoreId) return 0;
      const snap = await getCountFromServer(
        query(collection(db, 'receipts'), where('uid', '==', cleanStoreId)),
      );
      return Math.max(0, Math.round(Number(snap.data().count) || 0));
    }

    const DELETED_INVOICE_IDS_STORAGE_KEY = 'bim_deleted_invoice_ids_v1';
    const deletedInvoiceIdsSet = new Set<string>();
    const receiptIdToDocPaths = new Map<string, Set<string>>();
    const knownInvoiceDocPathsById = receiptIdToDocPaths;
    try {
      const rawDeletedIds = localStorage.getItem(DELETED_INVOICE_IDS_STORAGE_KEY);
      if (rawDeletedIds) {
        const parsed = JSON.parse(rawDeletedIds || '[]');
        if (Array.isArray(parsed)) {
          parsed.forEach((id) => {
            const clean = String(id || '').trim();
            if (clean) deletedInvoiceIdsSet.add(clean);
          });
        }
      }
    } catch {
      // Ignore storage errors
    }

    export function isInvoiceDeleted(invoiceId?: string | null): boolean {
      const cleanId = String(invoiceId || '').trim();
      if (!cleanId) return false;
      if (deletedInvoiceIdsSet.has(cleanId)) return true;
      try {
        const raw = localStorage.getItem(DELETED_INVOICE_IDS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.includes(cleanId)) {
            deletedInvoiceIdsSet.add(cleanId);
            return true;
          }
        }
      } catch {
        // Ignore storage errors
      }
      return false;
    }

    export const isInvoiceDeletedLocally = isInvoiceDeleted;

    function recordKnownInvoiceDocPaths(invoiceId: string, paths: string[]): string[] {
      const cleanId = String(invoiceId || '').trim();
      if (!cleanId) return paths;
      const set = receiptIdToDocPaths.get(cleanId) || new Set<string>();
      for (const p of paths) {
        const cleanP = String(p || '').trim();
        if (cleanP) set.add(cleanP);
      }
      receiptIdToDocPaths.set(cleanId, set);
      return Array.from(set);
    }

    function registerReceiptDocPath(
      docId: string,
      raw: Record<string, unknown>,
      refPath: string,
    ): void {
      const cleanPath = String(refPath || '').trim();
      if (!cleanPath) return;
      const candidateKeys = [
        docId,
        raw.id,
        raw.clientId,
        raw.receiptId,
      ]
        .map((v) => String(v ?? '').trim())
        .filter(Boolean);
      for (const k of candidateKeys) {
        recordKnownInvoiceDocPaths(k, [cleanPath]);
      }
    }

    function markInvoiceDeletedLocally(invoiceId: string): void {
      const cleanId = String(invoiceId || '').trim();
      if (!cleanId) return;
      deletedInvoiceIdsSet.add(cleanId);
      try {
        localStorage.setItem(
          DELETED_INVOICE_IDS_STORAGE_KEY,
          JSON.stringify(Array.from(deletedInvoiceIdsSet).slice(-500)),
        );
      } catch {
        // Ignore storage errors
      }
    }

    function buildInvoiceCandidatePaths(
      invoiceId: string,
      ownerUid?: string,
      docPaths?: string[],
    ): string[] {
      const cleanId = String(invoiceId || '').trim();
      const cleanUid = String(ownerUid || '').trim();
      const paths = new Set<string>();
      if (Array.isArray(docPaths)) {
        for (const p of docPaths) {
          const cleanP = String(p || '').trim();
          if (cleanP) paths.add(cleanP);
        }
      }
      const known = knownInvoiceDocPathsById.get(cleanId);
      if (known) {
        known.forEach((p) => paths.add(p));
      }
      if (cleanId) {
        paths.add(`receipts/${cleanId}`);
        if (cleanUid) {
          paths.add(`users/${cleanUid}/invoices/${cleanId}`);
        }
      }
      return Array.from(paths);
    }

    export async function safeDeleteInvoiceStorageImage(
      ownerUid: string,
      deletedInvoiceId: string,
      storagePaths: Array<string | null | undefined>,
    ): Promise<void> {
      const cleanUid = String(ownerUid || '').trim();
      const cleanDeletedId = String(deletedInvoiceId || '').trim();
      const uniquePaths = Array.from(
        new Set(
          (Array.isArray(storagePaths) ? storagePaths : [])
            .map((p) => String(p || '').trim())
            .filter((p) => p.length > 0 && !p.startsWith('http')),
        ),
      );
      if (!cleanUid || uniquePaths.length === 0) return;

      await Promise.all(
        uniquePaths.map(async (targetPath) => {
          try {
            const [scopedPathSnap, scopedArrSnap, rootPathSnap, rootArrSnap] =
              await Promise.all([
                getDocs(
                  query(
                    collection(db, 'users', cleanUid, 'invoices'),
                    where('storagePath', '==', targetPath),
                    limit(5),
                  ),
                ).catch(() => null),
                getDocs(
                  query(
                    collection(db, 'users', cleanUid, 'invoices'),
                    where('storagePaths', 'array-contains', targetPath),
                    limit(5),
                  ),
                ).catch(() => null),
                getDocs(
                  query(
                    collection(db, 'receipts'),
                    where('uid', '==', cleanUid),
                    where('storagePath', '==', targetPath),
                    limit(5),
                  ),
                ).catch(() => null),
                getDocs(
                  query(
                    collection(db, 'receipts'),
                    where('uid', '==', cleanUid),
                    where('storagePaths', 'array-contains', targetPath),
                    limit(5),
                  ),
                ).catch(() => null),
              ]);

            const hasOtherReference = [
              scopedPathSnap,
              scopedArrSnap,
              rootPathSnap,
              rootArrSnap,
            ].some((snap) =>
              Boolean(
                snap?.docs.some((d) => {
                  if (d.id === cleanDeletedId) return false;
                  const data = d.data() || {};
                  return !data.deleted && !data.isDeleted;
                }),
              ),
            );

            if (hasOtherReference) {
              return;
            }
            await deleteObject(ref(storage, targetPath)).catch(() => { });
          } catch {
            // Non-blocking storage cleanup
          }
        }),
      );
    }

    export async function deleteInvoiceRecord(
      invoiceId: string,
      ownerUid?: string,
      docPaths?: string[],
      options?: { skipStatsDelta?: boolean },
    ): Promise<void> {
      const cleanId = String(invoiceId || '').trim();
      if (!cleanId) return;
      const localIdsToMark = new Set<string>([cleanId]);
      if (Array.isArray(docPaths)) {
        docPaths.forEach((p) => {
          const segId = String(p || '').trim().split('/').pop();
          if (segId) localIdsToMark.add(segId);
        });
      }

      const effectiveDocPaths = buildInvoiceCandidatePaths(cleanId, ownerUid, docPaths);
      const refsByPath = new Map<
        string,
        { refDoc: ReturnType<typeof doc>; snapData: Record<string, unknown> | null }
      >();

      for (const p of effectiveDocPaths) {
        const segments = p.split('/').filter(Boolean);
        if (segments.length % 2 !== 0) continue;
        const refDoc = doc(db, segments[0], ...segments.slice(1));
        refsByPath.set(refDoc.path, { refDoc, snapData: null });
      }

      // Try to read existing snapshot data for stats delta (never gate deleteDoc on getDoc)
      const primaryRef = doc(db, 'receipts', cleanId);
      const primarySnap = await getDoc(primaryRef).catch(() => null);
      if (primarySnap && primarySnap.exists()) {
        refsByPath.set(primaryRef.path, {
          refDoc: primaryRef,
          snapData: primarySnap.data() as Record<string, unknown>,
        });
      }

      // Also query by `id` and `receiptId` fields across collections and collectionGroups in case doc.id is an auto-ID
      const cleanUidGuess = String(ownerUid || '').trim();
      const queryTargets = [
        collection(db, 'receipts'),
        collection(db, 'invoices'),
        collectionGroup(db, 'receipts'),
        collectionGroup(db, 'invoices'),
        ...(cleanUidGuess
          ? [
            collection(db, 'users', cleanUidGuess, 'receipts'),
            collection(db, 'users', cleanUidGuess, 'invoices'),
          ]
          : []),
      ];

      const queriedExplicitPaths = new Set<string>();
      await Promise.all(
        queryTargets.flatMap((colRef) =>
          (['id', 'clientId', 'receiptId'] as const).map(async (fieldName) => {
            try {
              const qSnap = await getDocs(
                query(colRef, where(fieldName, '==', cleanId)),
              ).catch(() => null);
              if (!qSnap) return;
              qSnap.docs.forEach((d) => {
                localIdsToMark.add(d.id);
                queriedExplicitPaths.add(d.ref.path);
                if (!refsByPath.has(d.ref.path)) {
                  refsByPath.set(d.ref.path, {
                    refDoc: d.ref,
                    snapData: (d.data() || {}) as Record<string, unknown>,
                  });
                }
              });
            } catch {
              // Ignore query permission/index issues on unused collections
            }
          }),
        ),
      );

      const entriesToDelete = Array.from(refsByPath.entries());
      const prevRaw =
        entriesToDelete.find(([, v]) => v.snapData !== null)?.[1]?.snapData ?? null;
      const deletedPaths: string[] = [];

      if (entriesToDelete.length > 0) {
        const tombstonePayload = {
          deleted: true,
          isDeleted: true,
          deletedAt: new Date().toISOString(),
        };
        const explicitPaths = new Set<string>([
          `receipts/${cleanId}`,
          ...(Array.isArray(docPaths) ? docPaths : []),
          ...(receiptIdToDocPaths.get(cleanId) ?? []),
          ...Array.from(queriedExplicitPaths),
        ]);
        const results = await Promise.allSettled(
          entriesToDelete.map(async ([p, { refDoc, snapData }]) => {
            if (!explicitPaths.has(p) && snapData === null) {
              const checkSnap = await getDoc(refDoc).catch(() => null);
              if (!checkSnap || !checkSnap.exists()) {
                return;
              }
            }
            await deleteDoc(refDoc);
            deletedPaths.push(p);
          }),
        );
        const tombstoneOps: Array<Promise<void>> = [];
        let rejectedCount = 0;
        let firstRejection: unknown = null;
        let tombstonedCount = 0;
        let confirmedGoneCount = 0;
        results.forEach((res, idx) => {
          const [p, { refDoc }] = entriesToDelete[idx];
          if (res.status === 'rejected') {
            rejectedCount += 1;
            if (firstRejection === null) firstRejection = res.reason;
            const errCode = String(
              (res.reason as { code?: string } | undefined)?.code || '',
            );
            if (errCode === 'permission-denied') {
              console.debug('[BIM Delete Fallback -> Tombstone]', p);
            } else {
              console.warn('[BIM Delete Error]', p, res.reason);
            }
          } else if (deletedPaths.includes(p)) {
            confirmedGoneCount += 1;
            const deletedId = p.split('/').pop();
            if (deletedId) localIdsToMark.add(deletedId);
          }
          if (!explicitPaths.has(p) && res.status === 'fulfilled' && !deletedPaths.includes(p)) {
            return;
          }
          tombstoneOps.push(
            (async () => {
              try {
                const serverSnap = await getDocFromServer(refDoc);
                if (!serverSnap.exists()) {
                  confirmedGoneCount += 1;
                } else {
                  await setDoc(refDoc, tombstonePayload, { merge: true });
                  tombstonedCount += 1;
                }
              } catch {
                // If server read is blocked or doc is gone, write tombstone on rejection
                if (res.status === 'rejected' && explicitPaths.has(p)) {
                  const ok = await setDoc(refDoc, tombstonePayload, { merge: true })
                    .then(() => true)
                    .catch(() => false);
                  if (ok) tombstonedCount += 1;
                }
              }
            })(),
          );
        });
        if (tombstoneOps.length > 0) {
          await Promise.allSettled(tombstoneOps);
        }
        if (
          rejectedCount > 0 &&
          deletedPaths.length === 0 &&
          tombstonedCount === 0 &&
          confirmedGoneCount === 0
        ) {
          throw firstRejection instanceof Error
            ? firstRejection
            : new Error('Failed to delete invoice record.');
        }
      }

      localIdsToMark.forEach((id) => markInvoiceDeletedLocally(id));

      console.log('[BIM Delete Invoice]', {
        invoiceId: cleanId,
        docPaths: effectiveDocPaths,
        deletedPaths,
      });

      const cleanUid = String(
        ownerUid ||
        prevRaw?.uid ||
        prevRaw?.ownerUid ||
        prevRaw?.userId ||
        prevRaw?.adminUid ||
        '',
      ).trim();
      if (cleanUid) {
        const candidateStoragePaths: string[] = [];
        for (const [, entry] of entriesToDelete) {
          const snap = entry.snapData;
          if (!snap) continue;
          if (typeof snap.storagePath === 'string' && snap.storagePath.trim()) {
            candidateStoragePaths.push(snap.storagePath.trim());
          }
          if (Array.isArray(snap.storagePaths)) {
            for (const p of snap.storagePaths) {
              if (typeof p === 'string' && p.trim()) {
                candidateStoragePaths.push(p.trim());
              }
            }
          }
        }
        if (candidateStoragePaths.length > 0) {
          void safeDeleteInvoiceStorageImage(
            cleanUid,
            cleanId,
            candidateStoragePaths,
          ).catch(() => { });
        }
        const idsToSync = Array.from(
          new Set(
            [
              cleanId,
              ...deletedPaths.map((p) => p.split('/').pop() || '').filter(Boolean),
            ].filter(Boolean),
          ),
        );
        if (idsToSync.length > 0) {
          await setDoc(
            doc(db, 'userSettings', cleanUid),
            {
              deletedInvoiceIds: arrayUnion(...idsToSync),
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          ).catch(() => undefined);
        }
        if (prevRaw && !options?.skipStatsDelta) {
          void applyStoreStatsDelta(cleanUid, prevRaw, null).catch(() => { });
        }
      }
    }

    function formatDocDate(raw: unknown): string {
      if (!raw) return '—';
      if (typeof raw === 'string') return formatDisplayDate(raw);
      if (
        typeof raw === 'object' &&
        raw !== null &&
        'toDate' in raw &&
        typeof (raw as { toDate: () => Date }).toDate === 'function'
      ) {
        const dt = (raw as { toDate: () => Date }).toDate();
        return `${DISPLAY_MONTHS[dt.getMonth()]} ${dt.getDate()}, ${dt.getFullYear()}`;
      }
      return '—';
    }

    const PLACEHOLDER_VALUE_REGEX = /^(n\/?a|null|undefined|none|-+|—)$/i;

    export function normalizePaymentRef(value: unknown): string | null {
      const clean = String(value ?? '').trim();
      if (!clean || PLACEHOLDER_VALUE_REGEX.test(clean)) return null;
      return clean;
    }

    function normalizeOptionalActorText(value: unknown): string {
      const clean = String(value ?? '').trim();
      if (!clean || PLACEHOLDER_VALUE_REGEX.test(clean)) return '';
      return clean;
    }

    export function resolveInvoiceScannedByDisplay(
      inv: {
        scannedByRole?: 'staff' | 'admin' | string;
        scannedByCode?: string;
        staffCode?: string;
        scannedByLabel?: string;
        scannedByName?: string;
        staffName?: string;
        scannedByActor?: string;
        scannedBy?: string;
      },
      staffCodeLabels?: Record<string, string> | Map<string, string>,
    ): string {
      const isStaff = inv.scannedByRole === 'staff';
      const code = normalizeOptionalActorText(
        inv.scannedByCode ?? inv.staffCode,
      ).toUpperCase();
      const rawLabel = normalizeOptionalActorText(inv.scannedByLabel ?? inv.scannedBy);
      const rawName = normalizeOptionalActorText(inv.scannedByName ?? inv.staffName);
      const rawActor = normalizeOptionalActorText(inv.scannedByActor);
      const isGenericOrCode = (val: string): boolean => {
        if (!val) return true;
        const lower = val.toLowerCase();
        if (lower === 'staff' || /^staff\s*\(/i.test(val)) return true;
        if (code && val.trim().toUpperCase() === code) return true;
        return false;
      };

      const rawLiveLabel = code
        ? normalizeOptionalActorText(
          staffCodeLabels instanceof Map
            ? staffCodeLabels.get(code)
            : staffCodeLabels?.[code],
        )
        : '';
      const liveLabel = !isGenericOrCode(rawLiveLabel) ? rawLiveLabel : '';

      if (isStaff || code) {
        const storedName = !isGenericOrCode(rawName)
          ? rawName
          : !isGenericOrCode(rawLabel)
            ? rawLabel
            : '';
        return (
          liveLabel ||
          storedName ||
          code ||
          (!isGenericOrCode(rawActor) ? rawActor : '') ||
          'Staff'
        );
      }
      return rawName || rawLabel || rawActor || 'Admin';
    }

    export const resolveScannedByLabel = resolveInvoiceScannedByDisplay;

    const INITIAL_INVOICE_QUERY_LIMIT = 500;
    const migratedBase64ReceiptIds = new Set<string>();
    let hasLoggedSampleFieldSizes = false;

    function logSampleReceiptFieldSizes(
      docId: string,
      raw: Record<string, unknown>,
    ): void {
      if (hasLoggedSampleFieldSizes) return;
      const fieldSizes = Object.entries(raw)
        .map(([k, v]) => [k, JSON.stringify(v)?.length || 0] as const)
        .sort((a, b) => b[1] - a[1]);
      const totalBytes = fieldSizes.reduce((sum, [, bytes]) => sum + bytes, 0);
      if (totalBytes < 10240) return;
      hasLoggedSampleFieldSizes = true;
      console.info('[BIM Receipt Field Sizes]', {
        docId,
        totalBytes,
        fields: fieldSizes,
      });
    }

    function isEmbeddedBase64Value(val: unknown): val is string {
      if (typeof val !== 'string') return false;
      const trimmed = val.trim();
      if (trimmed.startsWith('data:image/') || trimmed.startsWith('data:application/pdf')) {
        return true;
      }
      return trimmed.length > 8192 && !trimmed.startsWith('http');
    }

    function stripHeavyFieldsFromReceipt(
      raw: Record<string, unknown>,
    ): Record<string, unknown> {
      const cleaned: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(raw)) {
        if (
          key === 'imageDataUrl' ||
          key === 'imageBase64' ||
          key === 'fileData' ||
          key === 'base64' ||
          key === 'receiptImage' ||
          key === 'rawImage' ||
          key === 'rawText' ||
          key === 'ocrText' ||
          key === 'pdfData' ||
          key === 'imageUri' ||
          key === 'image' ||
          key === 'photo'
        ) {
          continue;
        }
        if (key === 'imageUrl' && isEmbeddedBase64Value(value)) {
          continue;
        }
        if (key === 'imageUrls' && Array.isArray(value)) {
          cleaned[key] = value.filter(
            (u) => typeof u === 'string' && u.startsWith('http'),
          );
          continue;
        }
        if (typeof value === 'string' && value.length > 32768 && !value.startsWith('http')) {
          continue;
        }
        cleaned[key] = value;
      }
      return cleaned;
    }

    async function offloadEmbeddedBase64IfNeeded(
      docId: string,
      fallbackOwnerUid: string,
      raw: Record<string, unknown>,
    ): Promise<void> {
      if (!docId || migratedBase64ReceiptIds.has(docId)) return;

      const heavyFields: Record<string, unknown> = {};
      const imageCandidateKeys = [
        'imageDataUrl',
        'imageUrl',
        'imageUri',
        'image',
        'photo',
        'imageBase64',
        'fileData',
        'base64',
        'receiptImage',
        'rawImage',
      ];
      let embeddedImgCandidate = '';
      for (const key of imageCandidateKeys) {
        const val = raw[key];
        if (isEmbeddedBase64Value(val)) {
          embeddedImgCandidate = val;
          break;
        }
      }
      if (!embeddedImgCandidate && Array.isArray(raw.imageUrls)) {
        const arrHit = raw.imageUrls.find((u) => isEmbeddedBase64Value(u));
        if (typeof arrHit === 'string') {
          embeddedImgCandidate = arrHit;
        }
      }

      for (const [key, val] of Object.entries(raw)) {
        if (key === 'items' || key === 'lineItems') continue;
        if (
          key === 'imageDataUrl' ||
          key === 'imageBase64' ||
          key === 'fileData' ||
          key === 'base64' ||
          key === 'receiptImage' ||
          key === 'rawImage' ||
          key === 'rawText' ||
          key === 'ocrText' ||
          key === 'pdfData' ||
          key === 'imageUri' ||
          key === 'image' ||
          key === 'photo'
        ) {
          if (val !== undefined) heavyFields[key] = val;
        } else if (key === 'imageUrl' && isEmbeddedBase64Value(val)) {
          heavyFields[key] = val;
        } else if (
          key === 'imageUrls' &&
          Array.isArray(val) &&
          val.some((u) => isEmbeddedBase64Value(u))
        ) {
          heavyFields[key] = val;
        } else if (
          typeof val === 'string' &&
          val.length > 16384 &&
          !val.startsWith('http')
        ) {
          heavyFields[key] = val;
        }
      }

      if (!embeddedImgCandidate && Object.keys(heavyFields).length === 0) {
        return;
      }
      migratedBase64ReceiptIds.add(docId);

      try {
        const owner =
          String(raw.ownerUid || raw.adminUid || raw.uid || fallbackOwnerUid).trim() ||
          fallbackOwnerUid;
        const rawHttpUrls = Array.isArray(raw.imageUrls)
          ? raw.imageUrls.filter(
            (u): u is string => typeof u === 'string' && u.startsWith('http'),
          )
          : [];
        let nextImageUrl =
          typeof raw.imageUrl === 'string' && raw.imageUrl.startsWith('http')
            ? raw.imageUrl
            : rawHttpUrls[0] || '';
        let nextStoragePath =
          typeof raw.storagePath === 'string' && raw.storagePath.trim()
            ? raw.storagePath.trim()
            : '';

        const alreadyHasStorageUrl = Boolean(nextImageUrl);
        if (!alreadyHasStorageUrl && embeddedImgCandidate) {
          const dataUrl = embeddedImgCandidate.startsWith('data:')
            ? embeddedImgCandidate
            : `data:image/jpeg;base64,${embeddedImgCandidate}`;
          const res = await fetch(dataUrl);
          const blob = await res.blob();
          nextStoragePath = `receipts/${owner}/${docId}.jpg`;
          const storageRef = ref(storage, nextStoragePath);
          await uploadBytes(storageRef, blob, {
            contentType: blob.type || 'image/jpeg',
          });
          nextImageUrl = await getDownloadURL(storageRef);
        }

        if (!alreadyHasStorageUrl && Object.keys(heavyFields).length > 0) {
          await setDoc(
            doc(db, 'receiptDetails', docId),
            {
              ...heavyFields,
              ownerUid: owner,
              migratedAt: serverTimestamp(),
            },
            { merge: true },
          ).catch(() => { });
        }

        const patch: Record<string, unknown> = {};
        for (const key of Object.keys(heavyFields)) {
          patch[key] = deleteField();
        }
        if (nextImageUrl) {
          patch.imageUrl = nextImageUrl;
        } else if (isEmbeddedBase64Value(raw.imageUrl)) {
          patch.imageUrl = deleteField();
        }
        if (Array.isArray(raw.imageUrls)) {
          const httpUrls = raw.imageUrls.filter(
            (u): u is string => typeof u === 'string' && u.startsWith('http'),
          );
          patch.imageUrls = httpUrls.length > 0 ? httpUrls : deleteField();
        }
        if (nextStoragePath) {
          patch.storagePath = nextStoragePath;
        }

        await updateDoc(doc(db, 'receipts', docId), patch);
      } catch (err) {
        console.warn('[BIM Receipt Offload] failed for', docId, err);
      }
    }

    async function getDocsWithOrderedFallback(
      orderedQuery: ReturnType<typeof query>,
      fallbackQuery: ReturnType<typeof query>,
    ) {
      try {
        return await getDocs(orderedQuery);
      } catch {
        return await getDocs(fallbackQuery).catch(() => null);
      }
    }

    export async function fetchStoreDashboardData(
      uid: string,
      fallbackEmail = '',
      options: { includeInvoices?: boolean } = {},
    ): Promise<StoreDashboardData> {
      const includeInvoices = options.includeInvoices !== false;
      const tStart = performance.now();
      const periodKey = getCurrentPeriodKey();

      const [
        userSnap,
        settingsSnap,
        usageSnap,
        staffSnap,
        suppliersSnap,
        uidReceiptsSnap,
        userIdReceiptsSnap,
        adminUidReceiptsSnap,
        ownerUidReceiptsSnap,
      ] = await Promise.all([
        getDoc(doc(db, 'users', uid)).catch(() => null),
        getDoc(doc(db, 'userSettings', uid)).catch(() => null),
        getDoc(doc(db, 'users', uid, 'usage', periodKey)).catch(() => null),
        getDocs(collection(db, 'users', uid, 'staffCodes')).catch(() => null),
        getDocs(collection(db, 'users', uid, 'suppliers')).catch(() => null),
        includeInvoices
          ? getDocsWithOrderedFallback(
            query(
              collection(db, 'receipts'),
              where('uid', '==', uid),
              orderBy('createdAt', 'desc'),
              limit(INITIAL_INVOICE_QUERY_LIMIT),
            ),
            query(
              collection(db, 'receipts'),
              where('uid', '==', uid),
              limit(INITIAL_INVOICE_QUERY_LIMIT),
            ),
          )
          : Promise.resolve(null),
        includeInvoices
          ? getDocsWithOrderedFallback(
            query(
              collection(db, 'receipts'),
              where('userId', '==', uid),
              orderBy('createdAt', 'desc'),
              limit(INITIAL_INVOICE_QUERY_LIMIT),
            ),
            query(
              collection(db, 'receipts'),
              where('userId', '==', uid),
              limit(INITIAL_INVOICE_QUERY_LIMIT),
            ),
          )
          : Promise.resolve(null),
        includeInvoices
          ? getDocsWithOrderedFallback(
            query(
              collection(db, 'receipts'),
              where('adminUid', '==', uid),
              orderBy('createdAt', 'desc'),
              limit(INITIAL_INVOICE_QUERY_LIMIT),
            ),
            query(
              collection(db, 'receipts'),
              where('adminUid', '==', uid),
              limit(INITIAL_INVOICE_QUERY_LIMIT),
            ),
          )
          : Promise.resolve(null),
        includeInvoices
          ? getDocsWithOrderedFallback(
            query(
              collection(db, 'receipts'),
              where('ownerUid', '==', uid),
              orderBy('createdAt', 'desc'),
              limit(INITIAL_INVOICE_QUERY_LIMIT),
            ),
            query(
              collection(db, 'receipts'),
              where('ownerUid', '==', uid),
              limit(INITIAL_INVOICE_QUERY_LIMIT),
            ),
          )
          : Promise.resolve(null),
      ]);
      const tInitialMs = Math.round(performance.now() - tStart);

      const userData = userSnap?.exists() ? userSnap.data() || {} : {};
      const tier = normalizeTier(
        userData.tier ||
        userData.plan ||
        userData.subscriptionTier ||
        userData.planTier,
      );
      const limits = TIER_LIMITS[tier];

      if (auth.currentUser?.uid === uid && !auth.currentUser?.isAnonymous) {
        setDoc(
          doc(db, 'users', uid, 'public', 'limits'),
          {
            subscriptionTier: tier,
            tier,
            maxTotalDevices: limits.maxTotalDevices,
            maxStaffCodes: limits.maxStaffCodes,
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        ).catch(() => { });
      }

      const settingsData = settingsSnap?.exists() ? settingsSnap.data() || {} : {};
      const resolvedBusinessName = resolveStoreNameFromProfile(
        settingsData,
        userData,
        auth.currentUser?.displayName,
      );
      const settings: StoreSettings = {
        businessName: resolvedBusinessName,
        businessEmail: String(settingsData.businessEmail || fallbackEmail || ''),
        currency: String(settingsData.currency || 'JMD'),
        defaultTaxRate: String(settingsData.defaultTaxRate ?? '15'),
        defaultMinMarkupPercent: String(
          settingsData.defaultMinMarkupPercent ??
          settingsData.defaultMinMarkup ??
          settingsData.minMarkupPercent ??
          DEFAULT_MIN_MARKUP_PCT,
        ),
        language: settingsData.language === 'zh' ? 'zh' : 'en',
        reminderSettings:
          settingsData.reminderSettings && typeof settingsData.reminderSettings === 'object'
            ? normalizeReminderSettings(settingsData.reminderSettings)
            : readCachedReminderSettings(uid) || normalizeReminderSettings(undefined),
      };

      const usageData = usageSnap?.exists() ? usageSnap.data() || {} : {};
      const scanCount = Number(usageData.scanCount || 0);

      const staffCodes: StaffCodeRecord[] = [];
      const activeStaffUidSet = new Set<string>(
        Array.isArray(userData.activeStaffUids)
          ? userData.activeStaffUids
            .map((u: unknown) => String(u || '').trim())
            .filter(Boolean)
          : [],
      );
      const staffCodeSet = new Set<string>();

      staffSnap?.forEach((d) => {
        const data = d.data() || {};
        const code = String(data.code || d.id).trim().toUpperCase();
        if (!code || staffCodeSet.has(code)) return;
        staffCodeSet.add(code);
        const claimedByUid = data.claimedByUid ? String(data.claimedByUid).trim() : null;
        if (claimedByUid) activeStaffUidSet.add(claimedByUid);
        const boundStaffUid = data.boundStaffUid ? String(data.boundStaffUid).trim() : null;
        if (boundStaffUid) activeStaffUidSet.add(boundStaffUid);
        staffCodes.push({
          id: d.id,
          code,
          status:
            data.status === 'revoked'
              ? 'revoked'
              : data.status === 'claimed'
                ? 'claimed'
                : 'active',
          label: data.label ? String(data.label).trim() : undefined,
          deviceName: data.deviceName ? String(data.deviceName).trim() : undefined,
          claimedByDeviceId: data.claimedByDeviceId
            ? String(data.claimedByDeviceId)
            : null,
          claimedByUid,
        });
      });

      const staffLabelByCode = new Map<string, string>();
      staffCodes.forEach((sc) => {
        if (sc.code && sc.label) {
          staffLabelByCode.set(sc.code.toUpperCase(), sc.label.trim());
        }
      });

      // Reconcile active staff codes against the current plan tier quota (totalDevicesAllowed - 1)
      const cappedLimit = Math.min(Math.max(0, limits.maxStaffCodes), MAX_STAFF_CODES_CAP);
      const activeStaffCodes = staffCodes.filter((sc) => sc.status !== 'revoked');
      if (activeStaffCodes.length > cappedLimit) {
        const prioritized = [...activeStaffCodes].sort((a, b) => {
          const aScore =
            (a.status === 'claimed' || a.claimedByDeviceId ? 2 : 0) +
            (a.label ? 1 : 0);
          const bScore =
            (b.status === 'claimed' || b.claimedByDeviceId ? 2 : 0) +
            (b.label ? 1 : 0);
          return bScore - aScore;
        });
        // Only deactivate excess blank/unassigned slots; preserve assigned or labeled codes across tier switches
        const excess = prioritized
          .slice(cappedLimit)
          .filter((sc) => sc.status !== 'claimed' && !sc.claimedByDeviceId && !sc.label);
        const excessSet = new Set(excess.map((sc) => sc.code));
        const batch = writeBatch(db);
        let batchWrites = 0;
        for (const sc of excess) {
          batch.set(
            doc(db, 'users', uid, 'staffCodes', sc.code),
            {
              code: sc.code,
              status: 'revoked',
              active: false,
              revoked: true,
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
          batch.set(
            doc(db, 'staffCodes', sc.code),
            {
              adminUid: uid,
              codeId: sc.code,
              active: false,
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
          batch.set(
            doc(db, 'staffCodeIndex', sc.code),
            {
              code: sc.code,
              adminUid: uid,
              status: 'revoked',
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
          batchWrites += 3;
        }
        if (batchWrites > 0) {
          // Fire-and-forget excess code deactivation so initial dashboard render isn't blocked
          void batch.commit().catch(() => { });
        }
        staffCodes.forEach((sc, idx) => {
          if (excessSet.has(sc.code)) {
            staffCodes[idx] = { ...sc, status: 'revoked' };
          }
        });
      } else if (activeStaffCodes.length < cappedLimit) {
        const missingCount = cappedLimit - activeStaffCodes.length;
        const batch = writeBatch(db);
        const createdCodes: StaffCodeRecord[] = [];
        for (let i = 0; i < missingCount; i += 1) {
          let newCode = generateStaffCode();
          while (staffCodeSet.has(newCode)) {
            newCode = generateStaffCode();
          }
          staffCodeSet.add(newCode);
          batch.set(doc(db, 'users', uid, 'staffCodes', newCode), {
            code: newCode,
            status: 'active',
            label: null,
            claimedByDeviceId: null,
            claimedByUid: null,
            createdAt: serverTimestamp(),
          });
          batch.set(doc(db, 'staffCodes', newCode), {
            adminUid: uid,
            codeId: newCode,
            active: true,
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'staffCodeIndex', newCode), {
            code: newCode,
            adminUid: uid,
            status: 'active',
            updatedAt: serverTimestamp(),
          });
          createdCodes.push({
            id: newCode,
            code: newCode,
            status: 'active',
            claimedByDeviceId: null,
            claimedByUid: null,
          });
        }
        if (createdCodes.length > 0) {
          await batch.commit().catch(() => { });
          staffCodes.push(...createdCodes);
        }
      }

      // Also fetch any receipts written under bound staff UIDs or staff codes
      const extraQueries: Promise<Awaited<ReturnType<typeof getDocs>> | null>[] = [];
      if (includeInvoices) {
        const staffUidList = Array.from(activeStaffUidSet).filter((u) => u !== uid);
        for (let i = 0; i < staffUidList.length; i += 10) {
          const batch = staffUidList.slice(i, i + 10);
          extraQueries.push(
            getDocsWithOrderedFallback(
              query(
                collection(db, 'receipts'),
                where('uid', 'in', batch),
                orderBy('createdAt', 'desc'),
                limit(INITIAL_INVOICE_QUERY_LIMIT),
              ),
              query(
                collection(db, 'receipts'),
                where('uid', 'in', batch),
                limit(INITIAL_INVOICE_QUERY_LIMIT),
              ),
            ),
          );
        }
        const staffCodeList = Array.from(staffCodeSet);
        for (let i = 0; i < staffCodeList.length; i += 10) {
          const batch = staffCodeList.slice(i, i + 10);
          extraQueries.push(
            getDocsWithOrderedFallback(
              query(
                collection(db, 'receipts'),
                where('scannedByCode', 'in', batch),
                orderBy('createdAt', 'desc'),
                limit(INITIAL_INVOICE_QUERY_LIMIT),
              ),
              query(
                collection(db, 'receipts'),
                where('scannedByCode', 'in', batch),
                limit(INITIAL_INVOICE_QUERY_LIMIT),
              ),
            ),
          );
        }
      }
      const tExtraStart = performance.now();
      const extraSnaps = extraQueries.length > 0 ? await Promise.all(extraQueries) : [];
      const tExtraMs = Math.round(performance.now() - tExtraStart);
      if (import.meta.env.DEV) {
        console.info('[BIM Portal Perf] fetchStoreDashboardData:', {
          initialQueriesMs: tInitialMs,
          staffExtraQueriesMs: tExtraMs,
          staffExtraQueryCount: extraQueries.length,
          totalBeforeMapMs: Math.round(performance.now() - tStart),
        });
      }

      if (Array.isArray(settingsData.deletedInvoiceIds)) {
        settingsData.deletedInvoiceIds.forEach((id) => {
          const clean = String(id || '').trim();
          if (clean) markInvoiceDeletedLocally(clean);
        });
      }

      const mergedDocsById = new Map<string, Record<string, unknown>>();
      const collectSnap = (snap: Awaited<ReturnType<typeof getDocs>> | null) => {
        snap?.forEach((d) => {
          const raw = (d.data() || {}) as Record<string, unknown>;
          registerReceiptDocPath(d.id, raw, d.ref.path);
          const rawFieldId = String(raw.id || '').trim();
          if (
            deletedInvoiceIdsSet.has(d.id) ||
            (rawFieldId && deletedInvoiceIdsSet.has(rawFieldId)) ||
            isExcludedReceiptRecord(raw)
          ) {
            return;
          }
          if (!mergedDocsById.has(d.id)) {
            mergedDocsById.set(d.id, raw);
          }
        });
      };
      collectSnap(uidReceiptsSnap);
      collectSnap(userIdReceiptsSnap);
      collectSnap(adminUidReceiptsSnap);
      collectSnap(ownerUidReceiptsSnap);
      extraSnaps.forEach(collectSnap);

      const toMillis = (val: unknown): number => {
        if (!val) return 0;
        if (val instanceof Date) return Number.isNaN(val.getTime()) ? 0 : val.getTime();
        if (typeof (val as { toMillis?: () => number }).toMillis === 'function') {
          return (val as { toMillis: () => number }).toMillis();
        }
        if (typeof (val as { toDate?: () => Date }).toDate === 'function') {
          return (val as { toDate: () => Date }).toDate().getTime();
        }
        if (typeof (val as { seconds?: number }).seconds === 'number') {
          return (val as { seconds: number }).seconds * 1000;
        }
        if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
        const parsed = Date.parse(String(val));
        return Number.isNaN(parsed) ? 0 : parsed;
      };

      const invoicesWithOrder: Array<{ sortMs: number; record: InvoiceRecord }> = [];
      const droppedByOwnership: Array<{
        docId: string;
        docUid: string;
        docAdminUid: string;
        docOwnerUid: string;
        docStaffCode: string;
      }> = [];

      const seenClientIdsDashboard = new Set<string>();
      mergedDocsById.forEach((data, docId) => {
        if (isExcludedReceiptRecord(data)) return;
        const rawClientId = data.clientId ? String(data.clientId).trim() : '';
        if (rawClientId) {
          if (seenClientIdsDashboard.has(rawClientId)) return;
          seenClientIdsDashboard.add(rawClientId);
        }
        const docUid = String(data.uid || '').trim();
        const docUserId = String(data.userId || '').trim();
        const docAdminUid = String(data.adminUid || '').trim();
        const docOwnerUid = String(data.ownerUid || '').trim();
        const docStaffCode = String(
          data.scannedByCode || data.staffCode || data.scannedByStaffCode || '',
        ).trim();
        const docScannedByUid = String(data.scannedByUid || '').trim();
        if (import.meta.env.DEV && docScannedByUid) {
          console.log('[BIM Portal] Receipt with scannedByUid:', {
            docId,
            uid: docUid || null,
            userId: docUserId || null,
            ownerUid: docOwnerUid || null,
            adminUid: docAdminUid || null,
            scannedByUid: docScannedByUid,
            scannedByCode: docStaffCode || null,
          });
        }
        const isWorkspaceDoc =
          docUid === uid ||
          docUserId === uid ||
          docAdminUid === uid ||
          docOwnerUid === uid ||
          (docUid && activeStaffUidSet.has(docUid)) ||
          (docStaffCode && staffCodeSet.has(docStaffCode));
        if (!isWorkspaceDoc) {
          droppedByOwnership.push({
            docId,
            docUid,
            docAdminUid,
            docOwnerUid,
            docStaffCode,
          });
          return;
        }

        const totalNum = Number(
          data.adjustedTotal ?? data.total ?? data.grandTotal ?? 0,
        );
        const taxNum = Number(data.taxAmount ?? data.gctAmount ?? 0);
        const subtotalNum = Number(
          data.subtotal ?? Math.max(0, totalNum - taxNum),
        );

        const rawImageUrls = Array.isArray(data.imageUrls)
          ? data.imageUrls.filter((u): u is string => typeof u === 'string' && u.startsWith('http'))
          : [];
        const directUrl =
          typeof data.imageUrl === 'string' && data.imageUrl.startsWith('http')
            ? data.imageUrl
            : rawImageUrls[0] || null;
        const storagePath =
          typeof data.storagePath === 'string' && data.storagePath.trim()
            ? data.storagePath.trim()
            : null;

        const rawItems = Array.isArray(data.items)
          ? data.items
          : Array.isArray(data.lineItems)
            ? data.lineItems
            : [];
        const items: InvoiceLineItem[] = rawItems.map(normalizeLineItem);

        const isStaff =
          data.scannedByRole === 'staff' || data.createdByRole === 'staff';
        const staffCode = String(
          data.scannedByCode || data.staffCode || data.scannedByStaffCode || '',
        )
          .trim()
          .toUpperCase();
        const rawScannedByLabel = normalizeOptionalActorText(
          data.scannedByLabel ?? data.scannedBy,
        );
        const rawScannedByName = normalizeOptionalActorText(
          data.scannedByName ?? data.staffName,
        );
        const scannedByRole: 'staff' | 'admin' = isStaff ? 'staff' : 'admin';
        const scannedByActor = resolveInvoiceScannedByDisplay(
          {
            scannedByRole,
            scannedByCode: staffCode,
            scannedByLabel: rawScannedByLabel,
            scannedByName: rawScannedByName,
            scannedByActor: normalizeOptionalActorText(data.scannedByActor),
          },
          staffLabelByCode,
        );
        const scannedDate = formatDocDate(data.scannedAt || data.createdAt);

        const sortMs =
          toMillis(data.createdAt) ||
          toMillis(data.addedAt) ||
          toMillis(data.uploadedAt) ||
          toMillis(data.scannedAt) ||
          toMillis(data.updatedAt);

        const creditNoteAmount = Math.max(
          0,
          Number(data.creditNoteAmount ?? data.creditAmount ?? data.creditNote ?? 0) || 0,
        );
        const safeNetTotalForCredit = Number.isFinite(totalNum) ? totalNum : 0;
        const creditDocType = String(data.documentType || data.type || '').trim().toLowerCase();
        const isCreditNote =
          creditDocType === 'credit_note' ||
          (creditNoteAmount > 0 && safeNetTotalForCredit <= 0);
        const hasCreditNote = Boolean(
          data.hasCreditNote || creditNoteAmount > 0 || isCreditNote,
        );

        invoicesWithOrder.push({
          sortMs,
          record: {
            id: docId,
            supplier: String(data.companyName || data.supplier || data.supplierName || 'Unknown Supplier'),
            supplierId: data.supplierId ? String(data.supplierId).trim() : null,
            ...(data.accountNumber
              ? { accountNumber: String(data.accountNumber).trim() }
              : {}),
            invoiceNumber: normalizeInvoiceNumberDisplay(data.invoiceNumber),
            date: formatDocDate(data.invoiceDate || data.createdAt),
            dueDate: formatDocDate(data.dueDate),
            status: parseInvoiceStatus(data),
            subtotal: Number.isFinite(subtotalNum) ? subtotalNum : 0,
            originalTotal: Number.isFinite(Number(data.originalTotal))
              ? Number(data.originalTotal)
              : (Number.isFinite(totalNum) ? totalNum : 0) + creditNoteAmount,
            total: Number.isFinite(totalNum) ? totalNum : 0,
            taxAmount: Number.isFinite(taxNum) ? taxNum : 0,
            ...(data.taxLabel ? { taxLabel: String(data.taxLabel).trim() } : {}),
            ...(Number.isFinite(Number(data.taxRate)) && Number(data.taxRate) > 0
              ? { taxRate: Number(data.taxRate) }
              : {}),
            invoiceTaxMode:
              normalizeInvoiceTaxMode(data.invoiceTaxMode) ||
              resolveInvoiceTaxMode({
                items,
                subtotal: Number.isFinite(subtotalNum) ? subtotalNum : 0,
                taxAmount: Number.isFinite(taxNum) ? taxNum : 0,
                total: Number.isFinite(totalNum) ? totalNum : 0,
              }),
            currency: String(data.currency || settings.currency || 'JMD'),
            ownerUid: String(data.ownerUid || data.uid || data.adminUid || '').trim() || null,
            imageUrl: directUrl,
            ...(rawImageUrls.length > 0 ? { imageUrls: rawImageUrls } : {}),
            storagePath,
            ...(data.hasLocalPhoto !== undefined
              ? { hasLocalPhoto: Boolean(data.hasLocalPhoto) }
              : {}),
            ...(data.imageSynced !== undefined
              ? { imageSynced: Boolean(data.imageSynced) }
              : {}),
            ...(data.isDuplicatedImageRef ? { isDuplicatedImageRef: true } : {}),
            ...(data.duplicatedFromInvoiceId
              ? { duplicatedFromInvoiceId: String(data.duplicatedFromInvoiceId).trim() }
              : {}),
            creditTerms: data.creditTerms ? String(data.creditTerms).trim() : undefined,
            scannedByActor,
            ...(staffCode ? { scannedByCode: staffCode } : {}),
            ...(rawScannedByLabel ? { scannedByLabel: rawScannedByLabel } : {}),
            ...(rawScannedByName ? { scannedByName: rawScannedByName } : {}),
            scannedByRole,
            scannedDate: scannedDate !== '—' ? scannedDate : '',
            createdAtMs: sortMs,
            postedToQuickBooks: Boolean(data.postedToQuickBooks),
            paymentConfirmationNumber: normalizePaymentRef(
              data.paymentConfirmationNumber ?? data.paymentRef,
            ),
            isDuplicate: Boolean(data.isDuplicate),
            clientId: data.clientId ? String(data.clientId).trim() : null,
            isDeleted: Boolean(data.isDeleted ?? data.deleted),
            deletedAt: data.deletedAt ? String(data.deletedAt) : null,
            creditNoteAmount,
            creditAmount: creditNoteAmount,
            isCreditNote,
            hasCreditNote,
            markupPercent:
              data.markupPercent !== undefined &&
                data.markupPercent !== null &&
                Number.isFinite(Number(data.markupPercent))
                ? Math.max(0, Number(data.markupPercent))
                : null,
            priceHikeDismissed: Boolean(data.priceHikeDismissed),
            priceCheckDismissed: Boolean(data.priceCheckDismissed),
            duplicateDismissed: Boolean(data.duplicateDismissed || data.notDuplicate),
            ...(typeof data.imageRotation === 'number' && Number.isFinite(data.imageRotation)
              ? { imageRotation: ((Math.round(data.imageRotation / 90) * 90) % 360 + 360) % 360 }
              : {}),
            dismissedAlertKeys: extractDismissedAlertKeys(data),
            mergedFromSupplierId: data.mergedFromSupplierId
              ? String(data.mergedFromSupplierId).trim()
              : null,
            mergedFromSupplierName: data.mergedFromSupplierName
              ? String(data.mergedFromSupplierName).trim()
              : null,
            mergedFromSupplierKey: data.mergedFromSupplierKey
              ? String(data.mergedFromSupplierKey).trim()
              : null,
            items,
          },
        });
      });

      const suppliers: SupplierProfileRecord[] = [];
      const deletedSuppliersSet = new Set<string>();
      const deletedSupplierMeta: Record<string, DeletedSupplierMeta> = {};
      const addDeletedSupplierKeys = (raw: unknown) => {
        if (!Array.isArray(raw)) return;
        for (const entry of raw) {
          const k = normalizeSupplierLookupKey(String(entry || ''));
          if (k) deletedSuppliersSet.add(k);
        }
      };
      addDeletedSupplierKeys(settingsData.deletedSuppliers);
      addDeletedSupplierKeys(settingsData.hiddenSuppliers);
      let pausedRestockItems: Record<string, number> = {};
      let dismissedPriceHikes: Record<string, number> = {};
      try {
        const localDeletedRaw = localStorage.getItem('bim_deleted_suppliers_v1');
        if (localDeletedRaw) {
          addDeletedSupplierKeys(JSON.parse(localDeletedRaw));
        }
        const localRaw = localStorage.getItem('bim_paused_restock_items_v1');
        if (localRaw) {
          const parsed = JSON.parse(localRaw);
          if (parsed && typeof parsed === 'object') {
            pausedRestockItems = parsed as Record<string, number>;
          }
        }
        const localHikesRaw = localStorage.getItem('bim_dismissed_price_hikes_v1');
        if (localHikesRaw) {
          const parsedHikes = JSON.parse(localHikesRaw);
          if (parsedHikes && typeof parsedHikes === 'object') {
            dismissedPriceHikes = parsedHikes as Record<string, number>;
          }
        }
      } catch {
        // Ignore localStorage read errors
      }

      suppliersSnap?.forEach((d) => {
        const data = (d.data() || {}) as Record<string, unknown>;
        if (d.id === 'paused_restock') {
          const cloudMap = data.items;
          if (cloudMap && typeof cloudMap === 'object') {
            pausedRestockItems = cloudMap as Record<string, number>;
            try {
              localStorage.setItem(
                'bim_paused_restock_items_v1',
                JSON.stringify(pausedRestockItems),
              );
            } catch {
              // Ignore storage errors
            }
          }
          return;
        }
        if (d.id === '__dismissed_price_hikes__') {
          const cloudHikes = data.items;
          if (cloudHikes && typeof cloudHikes === 'object') {
            dismissedPriceHikes = cloudHikes as Record<string, number>;
            try {
              localStorage.setItem(
                'bim_dismissed_price_hikes_v1',
                JSON.stringify(dismissedPriceHikes),
              );
            } catch {
              // Ignore storage errors
            }
          }
          return;
        }
        if (d.id === '__deleted_suppliers__') {
          addDeletedSupplierKeys(data.keys);
          addDeletedSupplierKeys(data.deletedSuppliers);
          addDeletedSupplierKeys(data.hiddenSuppliers);
          if (data.supplierMeta && typeof data.supplierMeta === 'object') {
            for (const [rawKey, rawMeta] of Object.entries(
              data.supplierMeta as Record<string, unknown>,
            )) {
              const cleanMetaKey = normalizeSupplierLookupKey(rawKey);
              if (!cleanMetaKey || !rawMeta || typeof rawMeta !== 'object') continue;
              const m = rawMeta as Record<string, unknown>;
              const metaName = String(m.name || '').trim();
              if (!metaName) continue;
              deletedSupplierMeta[cleanMetaKey] = {
                name: metaName,
                originalId: String(m.originalId || '').trim() || undefined,
                accountNumber: String(m.accountNumber || m.accountCode || '').trim() || undefined,
                creditTerms: String(m.creditTerms || '').trim() || undefined,
                category: String(m.category || '').trim() || undefined,
              };
            }
          }
          return;
        }
        const name = String(data.name || '').trim();
        if (!name) return;
        const rawAcctNum = String(data.accountNumber || '').trim();
        const rawAcctCode = String(data.accountCode || data.code || '').trim();
        const resolvedAcct =
          rawAcctNum ||
          (rawAcctCode && rawAcctCode.toUpperCase() !== 'AUTO' ? rawAcctCode : '');
        const rawUpdated = data.updatedAt as
          | { toMillis?: () => number; seconds?: number }
          | number
          | string
          | undefined;
        const updatedMs =
          rawUpdated && typeof (rawUpdated as { toMillis?: () => number }).toMillis === 'function'
            ? (rawUpdated as { toMillis: () => number }).toMillis()
            : rawUpdated && typeof (rawUpdated as { seconds?: number }).seconds === 'number'
              ? (rawUpdated as { seconds: number }).seconds * 1000
              : Number(new Date((rawUpdated as string | number) || 0).getTime()) || 0;
        suppliers.push({
          id: d.id,
          name,
          category: String(data.category || ''),
          phone: String(data.phone || ''),
          whatsapp: String(data.whatsapp || ''),
          accountCode: resolvedAcct,
          ...(resolvedAcct ? { accountNumber: resolvedAcct } : {}),
          creditTerms: String(data.creditTerms || ''),
          notes: String(data.notes || ''),
          logoUrl: String(data.logoUrl || data.avatarUrl || ''),
          colorCode: String(data.colorCode || data.logoColor || ''),
          aliases: Array.isArray(data.aliases)
            ? Array.from(
              new Set(
                data.aliases
                  .map((a) => normalizeSupplierLookupKey(String(a || '')))
                  .filter(Boolean),
              ),
            )
            : [],
          skuAliases:
            data.skuAliases && typeof data.skuAliases === 'object'
              ? (data.skuAliases as Record<string, string>)
              : {},
          _updatedMs: updatedMs,
        } as SupplierProfileRecord & { _updatedMs: number });
      });

      invoicesWithOrder.sort((a, b) => b.sortMs - a.sortMs);
      const invoices: InvoiceRecord[] = invoicesWithOrder.map((entry) => entry.record);
      const totalLineItems = invoices.reduce((sum, inv) => sum + inv.items.length, 0);

      console.info('[Perf] fetchStoreDashboardData:firestore', {
        totalMs: Number((performance.now() - tStart).toFixed(2)),
        initialQueriesMs: tInitialMs,
        staffExtraQueriesMs: tExtraMs,
        invoiceCount: invoices.length,
        lineItemCount: totalLineItems,
        supplierCount: suppliers.length,
      });

      console.log('[BIM Portal] fetchStoreDashboardData:', {
        uid,
        queryCounts: {
          uid: uidReceiptsSnap?.size ?? null,
          adminUid: adminUidReceiptsSnap?.size ?? null,
          ownerUid: ownerUidReceiptsSnap?.size ?? null,
          extraQueries: extraSnaps.map((s) => s?.size ?? null),
        },
        totalFetchedBeforeFilter: mergedDocsById.size,
        droppedByOwnershipCount: droppedByOwnership.length,
        droppedByOwnership,
        totalAfterFilter: invoices.length,
      });

      const filteredSuppliersMap = new Map<
        string,
        SupplierProfileRecord & { _updatedMs?: number }
      >();
      for (const rawSup of suppliers) {
        const sup = rawSup as SupplierProfileRecord & { _updatedMs?: number };
        const key = normalizeSupplierLookupKey(sup.name);
        if (!key || deletedSuppliersSet.has(key)) continue;
        const existing = filteredSuppliersMap.get(key);
        if (!existing) {
          filteredSuppliersMap.set(key, sup);
        } else {
          const preferNew =
            (sup._updatedMs || 0) > (existing._updatedMs || 0) ||
            (existing.id.startsWith('sup-auto-') && !sup.id.startsWith('sup-auto-'));
          const primary = preferNew ? sup : existing;
          const secondary = preferNew ? existing : sup;
          const resolvedAccount =
            primary.accountNumber ||
            primary.accountCode ||
            secondary.accountNumber ||
            secondary.accountCode ||
            '';
          filteredSuppliersMap.set(key, {
            ...secondary,
            ...primary,
            creditTerms: primary.creditTerms || secondary.creditTerms || '',
            phone: primary.phone || secondary.phone || '',
            whatsapp: primary.whatsapp || secondary.whatsapp || '',
            category: primary.category || secondary.category || '',
            accountCode: resolvedAccount,
            ...(resolvedAccount ? { accountNumber: resolvedAccount } : {}),
            notes: primary.notes || secondary.notes || '',
            logoUrl: primary.logoUrl || secondary.logoUrl || '',
            colorCode: primary.colorCode || secondary.colorCode || '',
            aliases: Array.from(
              new Set([...(secondary.aliases || []), ...(primary.aliases || [])]),
            ),
          });
        }
      }
      const mergedSuppliers = Array.from(filteredSuppliersMap.values()).map(
        ({ _updatedMs: _ignored, ...rest }) => rest,
      );
      const deletedSuppliers = Array.from(deletedSuppliersSet);
      try {
        localStorage.setItem(
          'bim_deleted_suppliers_v1',
          JSON.stringify(deletedSuppliers),
        );
      } catch {
        // Ignore storage errors
      }

      return {
        tier,
        subscription: extractStoreSubscription(userData),
        scanCount,
        scanLimit: limits.scanLimit,
        maxTotalDevices: limits.maxTotalDevices,
        maxStaffCodes: limits.maxStaffCodes,
        settings,
        staffCodes: normalizeStaffCodesForTier(staffCodes, limits.maxStaffCodes),
        invoices,
        suppliers: mergedSuppliers,
        deletedSuppliers,
        deletedSupplierMeta,
        pausedRestockItems,
        dismissedPriceHikes,
      };
    }

    function sanitizeTimestampMap(raw: unknown): Record<string, number> {
      const clean: Record<string, number> = {};
      if (!raw || typeof raw !== 'object') return clean;
      for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
        const cleanKey = String(k || '').trim();
        if (!cleanKey || (cleanKey.startsWith('__') && cleanKey.endsWith('__'))) {
          continue;
        }
        const num = Number(v);
        if (Number.isFinite(num) && num > 0) {
          clean[cleanKey] = num;
        }
      }
      return clean;
    }

    export async function saveDismissedPriceHikes(
      uid: string,
      dismissedMap: Record<string, number>,
    ): Promise<void> {
      const safeUid = String(uid || auth.currentUser?.uid || '')
        .trim()
        .replace(/\//g, '_');
      if (!safeUid) return;
      const cleanMap = sanitizeTimestampMap(dismissedMap);
      try {
        localStorage.setItem('bim_dismissed_price_hikes_v1', JSON.stringify(cleanMap));
      } catch {
        // Ignore localStorage write errors
      }
      await setDoc(doc(db, 'users', safeUid, 'suppliers', '__dismissed_price_hikes__'), {
        uid: safeUid,
        ownerUid: safeUid,
        storeId: safeUid,
        items: cleanMap,
        updatedAt: serverTimestamp(),
        updatedBy: auth.currentUser?.uid || safeUid,
      }).catch(() => { });
    }

    export interface RestockSyncErrorDetails {
      code: string;
      message: string;
      docPath: string;
      itemKey: string;
      projectId: string | null;
      authUid: string | null;
      itemKeys: string[];
    }

    export class RestockSyncError extends Error {
      code: string;
      docPath: string;
      itemKey: string;
      projectId: string | null;
      authUid: string | null;
      itemKeys: string[];

      constructor(details: RestockSyncErrorDetails) {
        super(details.message);
        this.name = 'RestockSyncError';
        this.code = details.code;
        this.docPath = details.docPath;
        this.itemKey = details.itemKey;
        this.projectId = details.projectId;
        this.authUid = details.authUid;
        this.itemKeys = details.itemKeys;
      }
    }

    export async function savePausedRestockItems(
      uid: string,
      pausedItems: Record<string, number>,
      itemKey?: string,
    ): Promise<void> {
      const safeUid = String(uid || auth.currentUser?.uid || '')
        .trim()
        .replace(/\//g, '_');
      const cleanItems = sanitizeTimestampMap(pausedItems);
      const resolvedItemKey = itemKey || Object.keys(cleanItems)[0] || '(none)';
      const docPath = `users/${safeUid || '<missing-uid>'}/suppliers/paused_restock`;
      const projectId = db.app?.options?.projectId || null;
      const authUid = auth.currentUser?.uid || null;

      if (!safeUid) {
        const details: RestockSyncErrorDetails = {
          code: 'auth/missing-uid',
          message: 'Missing authenticated user UID for restocking sync.',
          docPath,
          itemKey: resolvedItemKey,
          projectId,
          authUid,
          itemKeys: Object.keys(cleanItems),
        };
        console.error('[BIM Portal] Failed to sync restocking status:', details);
        throw new RestockSyncError(details);
      }
      try {
        localStorage.setItem('bim_paused_restock_items_v1', JSON.stringify(cleanItems));
      } catch {
        // Ignore localStorage write errors
      }
      const payload = {
        uid: safeUid,
        ownerUid: safeUid,
        storeId: safeUid,
        items: cleanItems,
        updatedAt: serverTimestamp(),
        updatedBy: auth.currentUser?.uid || safeUid,
      };
      try {
        await setDoc(
          doc(db, 'users', safeUid, 'suppliers', 'paused_restock'),
          payload,
        );
        console.log('[BIM Portal] Restocking status synced to Firestore:', {
          docPath,
          projectId,
          authUid,
          itemKey: resolvedItemKey,
          itemKeys: Object.keys(cleanItems),
          status: 'success',
        });
      } catch (err: unknown) {
        const firebaseErr = err as { code?: string; message?: string };
        const details: RestockSyncErrorDetails = {
          code: firebaseErr?.code || 'unknown',
          message: firebaseErr?.message || String(err),
          docPath,
          itemKey: resolvedItemKey,
          projectId,
          authUid,
          itemKeys: Object.keys(cleanItems),
        };
        console.error('[BIM Portal] Failed to sync restocking status:', {
          ...details,
          payloadKeys: Object.keys(payload),
        });
        throw new RestockSyncError(details);
      }
    }

    function parseSubscriptionIsoDate(raw: unknown): string | null {
      if (!raw) return null;
      if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (!trimmed) return null;
        const ms = Date.parse(trimmed);
        return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
      }
      if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
        return new Date(raw).toISOString();
      }
      if (typeof raw === 'object' && raw !== null) {
        const maybeTs = raw as { toDate?: () => Date; seconds?: number };
        if (typeof maybeTs.toDate === 'function') {
          const d = maybeTs.toDate();
          return d instanceof Date && Number.isFinite(d.getTime())
            ? d.toISOString()
            : null;
        }
        if (typeof maybeTs.seconds === 'number' && Number.isFinite(maybeTs.seconds)) {
          return new Date(maybeTs.seconds * 1000).toISOString();
        }
      }
      return null;
    }

    export function extractStoreSubscription(
      userData: Record<string, unknown> | null | undefined,
    ): StoreSubscription {
      const root = userData && typeof userData === 'object' ? userData : {};
      const sub =
        root.subscription && typeof root.subscription === 'object'
          ? (root.subscription as Record<string, unknown>)
          : {};

      const planTier = normalizeTier(
        sub.tier ||
        root.tier ||
        root.plan ||
        root.subscriptionTier ||
        root.planTier,
      );
      const unifiedTier: SubscriptionTier =
        planTier === 'pro' ? 'shop_pro' : planTier;

      const status = String(
        sub.status ||
        root.subscriptionStatus ||
        (unifiedTier === 'starter' ? 'free' : 'active'),
      )
        .trim()
        .toLowerCase();

      const rawProvider = String(
        sub.billingProvider || root.billingProvider || '',
      )
        .trim()
        .toLowerCase();
      let billingProvider: BillingProvider = null;
      if (rawProvider === 'paddle' || rawProvider === 'apple' || rawProvider === 'google') {
        billingProvider = rawProvider;
      } else if (
        String(root.paddleCustomerId || '').trim() ||
        String(root.paddleSubscriptionId || '').trim() ||
        String(root.lastPaddleEventId || '').trim()
      ) {
        billingProvider = 'paddle';
      }

      const rawInterval = String(
        sub.billingInterval || root.billingInterval || '',
      )
        .trim()
        .toLowerCase();
      let billingInterval: SubscriptionInterval = null;
      if (rawInterval === 'year' || rawInterval === 'yearly' || rawInterval === 'annual') {
        billingInterval = 'year';
      } else if (rawInterval === 'month' || rawInterval === 'monthly') {
        billingInterval = 'month';
      } else if (unifiedTier !== 'starter') {
        billingInterval = 'month';
      }

      const rawAmount = sub.planAmount ?? root.planAmount;
      const planAmount =
        typeof rawAmount === 'number' && Number.isFinite(rawAmount)
          ? rawAmount
          : null;

      const currency = String(
        sub.currency || root.billingCurrency || 'USD',
      )
        .trim()
        .toUpperCase() || 'USD';

      const nextBillingDate = parseSubscriptionIsoDate(
        sub.nextBillingDate ||
        root.nextBillingDate ||
        root.currentPeriodEnd ||
        root.renewsAt,
      );

      const cancelAtPeriodEnd = Boolean(
        sub.cancelAtPeriodEnd ??
        root.cancelAtPeriodEnd ??
        (status === 'canceled' || status === 'cancelled'),
      );

      const providerCustomerId =
        String(
          sub.providerCustomerId ||
          root.providerCustomerId ||
          root.paddleCustomerId ||
          '',
        ).trim() || null;

      const providerSubscriptionId =
        String(
          sub.providerSubscriptionId ||
          root.providerSubscriptionId ||
          root.paddleSubscriptionId ||
          '',
        ).trim() || null;

      return {
        tier: unifiedTier,
        status,
        billingProvider,
        planAmount,
        currency,
        billingInterval,
        nextBillingDate,
        cancelAtPeriodEnd,
        providerCustomerId,
        providerSubscriptionId,
      };
    }

    export interface UserBillingProfile {
      tier: PlanTier;
      limits: { scanLimit: number; maxTotalDevices: number; maxStaffCodes: number };
      subscriptionStatus: string;
      hasPaddleCustomer: boolean;
      subscription: StoreSubscription;
    }

    export function subscribeToUserBillingProfile(
      uid: string,
      onUpdate: (profile: UserBillingProfile) => void,
    ): () => void {
      const safeUid = String(uid || auth.currentUser?.uid || '').trim();
      if (!safeUid || isSigningOut) return () => { };
      let disposed = false;
      const unsub = onSnapshot(
        doc(db, 'users', safeUid),
        (snap) => {
          if (disposed || isSigningOut) return;
          if (!snap.exists()) {
            onUpdate({
              tier: 'starter',
              limits: TIER_LIMITS.starter,
              subscriptionStatus: '',
              hasPaddleCustomer: false,
              subscription: extractStoreSubscription(null),
            });
            return;
          }
          const userData = snap.data() || {};
          const subscription = extractStoreSubscription(userData);
          const tier = normalizeTier(
            subscription.tier ||
            userData.tier ||
            userData.plan ||
            userData.subscriptionTier ||
            userData.planTier,
          );
          onUpdate({
            tier,
            limits: TIER_LIMITS[tier],
            subscriptionStatus: subscription.status,
            hasPaddleCustomer: Boolean(subscription.providerCustomerId),
            subscription,
          });
        },
        (err) => {
          if (disposed || isSigningOut || err?.code === 'permission-denied') return;
        },
      );
      return registerListener(() => {
        disposed = true;
        unsub();
      });
    }

    export function subscribeToUserPlanTier(
      uid: string,
      onTierChange: (
        tier: PlanTier,
        limits: { scanLimit: number; maxTotalDevices: number; maxStaffCodes: number },
        subscription: StoreSubscription,
      ) => void,
    ): () => void {
      const safeUid = String(uid || auth.currentUser?.uid || '').trim();
      if (!safeUid || isSigningOut) return () => { };
      let disposed = false;
      const unsub = onSnapshot(
        doc(db, 'users', safeUid),
        (snap) => {
          if (disposed || isSigningOut || !snap.exists()) return;
          const userData = snap.data() || {};
          const subscription = extractStoreSubscription(userData);
          const tier = normalizeTier(
            subscription.tier ||
            userData.tier ||
            userData.plan ||
            userData.subscriptionTier ||
            userData.planTier,
          );
          onTierChange(tier, TIER_LIMITS[tier], subscription);
        },
        (err) => {
          if (disposed || isSigningOut || err?.code === 'permission-denied') return;
        },
      );
      const trackedUnsub = registerListener(() => {
        disposed = true;
        unsub();
      });
      return trackedUnsub;
    }

    export function subscribeToPausedRestockItems(
      uid: string,
      onUpdate: (items: Record<string, number>) => void,
    ): () => void {
      const safeUid = String(uid || auth.currentUser?.uid || '').trim();
      if (!safeUid || isSigningOut) return () => { };
      let disposed = false;
      const unsub = onSnapshot(
        doc(db, 'users', safeUid, 'suppliers', 'paused_restock'),
        (snap) => {
          if (disposed || isSigningOut || !snap.exists()) return;
          const cloudItems = snap.data()?.items;
          if (cloudItems && typeof cloudItems === 'object') {
            const cleanMap = cloudItems as Record<string, number>;
            try {
              localStorage.setItem('bim_paused_restock_items_v1', JSON.stringify(cleanMap));
            } catch {
              // Ignore storage errors
            }
            onUpdate(cleanMap);
          }
        },
        (err) => {
          if (disposed || isSigningOut || err?.code === 'permission-denied') return;
        },
      );
      const trackedUnsub = registerListener(() => {
        disposed = true;
        unsub();
      });
      return trackedUnsub;
    }

    export async function updateStaffCodeLabel(
      uid: string,
      codeId: string,
      label: string,
    ): Promise<void> {
      const safeUid = String(uid || '').trim();
      const safeCodeId = String(codeId || '').trim();
      if (!safeUid || !safeCodeId) return;
      await setDoc(
        doc(db, 'users', safeUid, 'staffCodes', safeCodeId),
        {
          label: String(label || '').trim(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }

    export function subscribeToStaffCodes(
      uid: string,
      onUpdate: (codes: StaffCodeRecord[]) => void,
    ): () => void {
      const safeUid = String(uid || auth.currentUser?.uid || '').trim();
      if (!safeUid || isSigningOut) return () => { };
      let disposed = false;
      const unsub = onSnapshot(
        collection(db, 'users', safeUid, 'staffCodes'),
        (snap) => {
          if (disposed || isSigningOut) return;
          const seen = new Set<string>();
          const codes: StaffCodeRecord[] = [];
          snap.forEach((d) => {
            const data = d.data() || {};
            const code = String(data.code || d.id || '')
              .trim()
              .toUpperCase();
            if (!code || seen.has(code)) return;
            seen.add(code);
            codes.push({
              id: d.id,
              code,
              status:
                data.status === 'revoked'
                  ? 'revoked'
                  : data.status === 'claimed'
                    ? 'claimed'
                    : 'active',
              label: data.label ? String(data.label).trim() : undefined,
              deviceName: data.deviceName ? String(data.deviceName).trim() : undefined,
              claimedByDeviceId: data.claimedByDeviceId
                ? String(data.claimedByDeviceId)
                : null,
              claimedByUid: data.claimedByUid ? String(data.claimedByUid) : null,
            });
          });
          onUpdate(codes);
        },
        (err) => {
          if (disposed || isSigningOut || err?.code === 'permission-denied') return;
        },
      );
      const trackedUnsub = registerListener(() => {
        disposed = true;
        unsub();
      });
      return trackedUnsub;
    }

    export async function uploadSupplierLogo(
      uid: string,
      supplierId: string,
      fileBlob: Blob,
    ): Promise<string> {
      const safeUid = String(uid || auth.currentUser?.uid || '')
        .trim()
        .replace(/\//g, '_');
      const safeSupplierId = String(supplierId || `sup-${Date.now()}`)
        .trim()
        .replace(/\//g, '_');
      if (!safeUid) {
        throw new Error('Missing authenticated user UID for supplier logo upload.');
      }
      const ext = fileBlob.type === 'image/png' ? 'png' : fileBlob.type === 'image/jpeg' ? 'jpg' : 'webp';
      const storageRef = ref(
        storage,
        `users/${safeUid}/suppliers/${safeSupplierId}/logo_${Date.now()}.${ext}`,
      );
      await uploadBytes(storageRef, fileBlob, {
        contentType: fileBlob.type || 'image/webp',
      });
      return await getDownloadURL(storageRef);
    }

    export async function deleteSupplierLogoFile(logoUrl?: string): Promise<void> {
      const trimmed = String(logoUrl || '').trim();
      if (!trimmed) return;
      try {
        await deleteObject(ref(storage, trimmed));
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code;
        if (code === 'storage/object-not-found') return;
      }
    }

    export async function saveSupplierProfile(
      uid: string,
      supplier: SupplierProfileRecord,
    ): Promise<SupplierProfileRecord> {
      const id = supplier.id || `sup-${Date.now()}`;
      const clean: SupplierProfileRecord = {
        id,
        name: supplier.name.trim(),
        category: supplier.category.trim(),
        phone: supplier.phone.trim(),
        whatsapp: supplier.whatsapp.trim(),
        accountCode: supplier.accountCode.trim(),
        creditTerms: supplier.creditTerms.trim(),
        notes: supplier.notes.trim(),
        logoUrl: String(supplier.logoUrl || '').trim(),
        colorCode: String(supplier.colorCode || '').trim(),
      };

      await setDoc(
        doc(db, 'users', uid, 'suppliers', id),
        {
          ...clean,
          accountNumber: clean.accountCode,
          ...(clean.logoUrl ? {} : { avatarUrl: '' }),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      const savedKey = normalizeSupplierLookupKey(clean.name);
      if (savedKey) {
        void setDoc(
          doc(db, 'users', uid, 'suppliers', '__deleted_suppliers__'),
          {
            keys: arrayRemove(savedKey),
            deletedSuppliers: arrayRemove(savedKey),
            hiddenSuppliers: arrayRemove(savedKey),
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        ).catch(() => undefined);
        void setDoc(
          doc(db, 'userSettings', uid),
          {
            deletedSuppliers: arrayRemove(savedKey),
            hiddenSuppliers: arrayRemove(savedKey),
          },
          { merge: true },
        ).catch(() => undefined);
        try {
          const raw = localStorage.getItem('bim_deleted_suppliers_v1');
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              localStorage.setItem(
                'bim_deleted_suppliers_v1',
                JSON.stringify(
                  parsed.filter(
                    (entry) => normalizeSupplierLookupKey(String(entry || '')) !== savedKey,
                  ),
                ),
              );
            }
          }
        } catch {
          // Ignore storage errors
        }
      }

      return {
        ...clean,
        ...(clean.accountCode ? { accountNumber: clean.accountCode } : {}),
      };
    }

    const pendingDeletedSupplierKeys = new Set<string>();
    const pendingDeletedSupplierMeta = new Map<string, DeletedSupplierMeta>();
    const activeDeletedSupplierEmitters = new Set<() => void>();

    export async function saveSupplierSkuAlias(
      uid: string,
      supplierId: string,
      garbledSku: string,
      canonicalSku: string,
    ): Promise<void> {
      const cleanUid = String(uid || '').trim();
      const cleanSupplierId = String(supplierId || '').trim();
      const cleanGarbled = String(garbledSku || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
      const cleanCanonical = String(canonicalSku || '').trim();
      if (!cleanUid || !cleanSupplierId || !cleanGarbled || !cleanCanonical) return;
      await setDoc(
        doc(db, 'users', cleanUid, 'suppliers', cleanSupplierId),
        {
          skuAliases: {
            [cleanGarbled]: cleanCanonical,
          },
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }

    export async function deleteSupplierProfile(
      uid: string,
      supplierId: string,
      supplierName?: string,
      supplierMeta?: {
        accountNumber?: string;
        creditTerms?: string;
        category?: string;
        migratedReceipts?: MigratedReceiptSnapshot[];
      },
    ): Promise<void> {
      const safeUid = String(uid || '').trim();
      if (!safeUid) return;
      const cleanName = String(supplierName || '').trim();
      const deletedKey = normalizeSupplierLookupKey(cleanName);

      const preservedMeta: DeletedSupplierMeta = {
        name: cleanName,
        originalId: supplierId || '',
        accountNumber: String(supplierMeta?.accountNumber || '').trim(),
        creditTerms: String(supplierMeta?.creditTerms || '').trim(),
        category: String(supplierMeta?.category || '').trim(),
        ...(Array.isArray(supplierMeta?.migratedReceipts) &&
          supplierMeta.migratedReceipts.length > 0
          ? { migratedReceipts: supplierMeta.migratedReceipts }
          : {}),
      };

      if (deletedKey) {
        pendingDeletedSupplierKeys.add(deletedKey);
        if (cleanName) {
          pendingDeletedSupplierMeta.set(deletedKey, preservedMeta);
        }
        try {
          const raw = localStorage.getItem('bim_deleted_suppliers_v1');
          const existing = raw ? JSON.parse(raw) : [];
          const next = Array.isArray(existing)
            ? Array.from(
              new Set([
                ...existing
                  .map((entry) => normalizeSupplierLookupKey(String(entry || '')))
                  .filter(Boolean),
                deletedKey,
              ]),
            )
            : [deletedKey];
          localStorage.setItem('bim_deleted_suppliers_v1', JSON.stringify(next));
        } catch {
          // Ignore storage errors
        }
        activeDeletedSupplierEmitters.forEach((emit) => emit());
      }

      try {
        if (supplierId && !String(supplierId).startsWith('sup-auto-')) {
          try {
            await deleteDoc(doc(db, 'users', safeUid, 'suppliers', supplierId));
          } catch {
            // Ignore if supplier doc does not exist
          }
        }
        if (!deletedKey) return;

        try {
          const snap = await getDocs(collection(db, 'users', safeUid, 'suppliers'));
          const matchingDeletes: Array<Promise<void>> = [];
          snap.forEach((d) => {
            if (
              d.id === '__deleted_suppliers__' ||
              d.id === 'paused_restock' ||
              d.id === '__dismissed_price_hikes__' ||
              d.id === supplierId
            ) {
              return;
            }
            const docData = (d.data() || {}) as Record<string, unknown>;
            const docName = String(docData.name || '').trim();
            const docKey = normalizeSupplierLookupKey(docName);
            if (docKey && docKey === deletedKey) {
              if (!preservedMeta.accountNumber) {
                preservedMeta.accountNumber = String(
                  docData.accountNumber || docData.accountCode || '',
                ).trim();
              }
              if (!preservedMeta.creditTerms) {
                preservedMeta.creditTerms = String(docData.creditTerms || '').trim();
              }
              if (!preservedMeta.category) {
                preservedMeta.category = String(docData.category || '').trim();
              }
              matchingDeletes.push(
                deleteDoc(doc(db, 'users', safeUid, 'suppliers', d.id)).catch(
                  () => undefined,
                ),
              );
            }
          });
          if (matchingDeletes.length > 0) {
            await Promise.allSettled(matchingDeletes);
          }
        } catch {
          // Ignore secondary cleanup errors
        }

        const deletedDocRef = doc(
          db,
          'users',
          safeUid,
          'suppliers',
          '__deleted_suppliers__',
        );
        let nextMeta: Record<string, DeletedSupplierMeta> = {
          [deletedKey]: preservedMeta,
        };
        try {
          const existingDeletedSnap = await getDoc(deletedDocRef).catch(() => null);
          if (existingDeletedSnap?.exists()) {
            const existingData = (existingDeletedSnap.data() || {}) as Record<
              string,
              unknown
            >;
            if (
              existingData.supplierMeta &&
              typeof existingData.supplierMeta === 'object'
            ) {
              nextMeta = {
                ...(existingData.supplierMeta as Record<string, DeletedSupplierMeta>),
                [deletedKey]: preservedMeta,
              };
            }
          }
        } catch {
          // Fallback to single-entry meta map
        }

        await Promise.allSettled([
          setDoc(
            deletedDocRef,
            {
              keys: arrayUnion(deletedKey),
              deletedSuppliers: arrayUnion(deletedKey),
              hiddenSuppliers: arrayUnion(deletedKey),
              supplierMeta: nextMeta,
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          ),
          setDoc(
            doc(db, 'userSettings', safeUid),
            {
              deletedSuppliers: arrayUnion(deletedKey),
              hiddenSuppliers: arrayUnion(deletedKey),
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          ),
        ]);
      } finally {
        if (deletedKey) {
          pendingDeletedSupplierKeys.delete(deletedKey);
          pendingDeletedSupplierMeta.delete(deletedKey);
        }
      }
    }

    export async function restoreDeletedSupplier({
      uid,
      supplierKey,
      displayName,
      receipts,
    }: {
      uid: string;
      supplierKey: string;
      displayName?: string;
      receipts?: InvoiceRecord[];
    }): Promise<{
      cleanKey: string;
      revertedReceiptIds: string[];
      revertedReceiptUpdates: Array<{
        id: string;
        supplier: string;
        supplierId: string | null;
      }>;
      restoredSupplier?: SupplierProfileRecord;
    }> {
      const safeUid = String(uid || '').trim();
      const rawInput = String(supplierKey || '').trim();
      const cleanKey = normalizeSupplierLookupKey(rawInput || displayName || '');
      if (!safeUid || !cleanKey) {
        return { cleanKey: '', revertedReceiptIds: [], revertedReceiptUpdates: [] };
      }

      pendingDeletedSupplierKeys.delete(cleanKey);
      pendingDeletedSupplierMeta.delete(cleanKey);

      try {
        const raw = localStorage.getItem('bim_deleted_suppliers_v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            localStorage.setItem(
              'bim_deleted_suppliers_v1',
              JSON.stringify(
                parsed.filter(
                  (entry) =>
                    normalizeSupplierLookupKey(String(entry || '')) !== cleanKey,
                ),
              ),
            );
          }
        }
      } catch {
        // Ignore storage errors
      }

      const variantsToRemove = new Set<string>(
        [
          cleanKey,
          rawInput,
          rawInput.toLowerCase(),
          rawInput.toUpperCase(),
          displayName ? displayName.trim() : '',
          displayName ? displayName.trim().toLowerCase() : '',
        ].filter(Boolean),
      );

      const deletedDocRef = doc(
        db,
        'users',
        safeUid,
        'suppliers',
        '__deleted_suppliers__',
      );
      const userSettingsRef = doc(db, 'userSettings', safeUid);

      let meta: DeletedSupplierMeta | undefined;

      try {
        const [deletedSnap, settingsSnap] = await Promise.all([
          getDoc(deletedDocRef).catch(() => null),
          getDoc(userSettingsRef).catch(() => null),
        ]);
        const collectMatchingVariants = (docData: Record<string, unknown> | undefined) => {
          if (!docData) return;
          for (const field of ['keys', 'deletedSuppliers', 'hiddenSuppliers']) {
            const arr = docData[field];
            if (!Array.isArray(arr)) continue;
            for (const entry of arr) {
              const rawStr = String(entry ?? '').trim();
              if (rawStr && normalizeSupplierLookupKey(rawStr) === cleanKey) {
                variantsToRemove.add(rawStr);
              }
            }
          }
        };
        if (deletedSnap?.exists()) {
          const deletedData = deletedSnap.data() as Record<string, unknown>;
          collectMatchingVariants(deletedData);
          const rawMetaMap = deletedData.supplierMeta as
            | Record<string, Record<string, unknown>>
            | undefined;
          if (rawMetaMap && typeof rawMetaMap === 'object') {
            const entry =
              rawMetaMap[cleanKey] ||
              Object.entries(rawMetaMap).find(
                ([k]) => normalizeSupplierLookupKey(k) === cleanKey,
              )?.[1];
            if (entry && typeof entry === 'object' && String(entry.name || '').trim()) {
              const rawMigrated = Array.isArray(entry.migratedReceipts)
                ? (entry.migratedReceipts as Array<Record<string, unknown>>)
                  .map((mr) => ({
                    id: String(mr?.id || '').trim(),
                    path: String(mr?.path || '').trim(),
                    supplier: String(mr?.supplier || '').trim(),
                    supplierId: String(mr?.supplierId || '').trim(),
                  }))
                  .filter((mr) => mr.id && mr.path)
                : undefined;
              meta = {
                name: String(entry.name || '').trim(),
                originalId: String(entry.originalId || '').trim() || undefined,
                accountNumber:
                  String(entry.accountNumber || entry.accountCode || '').trim() ||
                  undefined,
                creditTerms: String(entry.creditTerms || '').trim() || undefined,
                category: String(entry.category || '').trim() || undefined,
                migratedReceipts: rawMigrated,
              };
            }
          }
        }
        if (settingsSnap?.exists()) {
          collectMatchingVariants(settingsSnap.data() as Record<string, unknown>);
        }
      } catch {
        // Fallback to base variants if reads fail
      }

      // Step 1: Remove restored key from any target supplier's aliases array FIRST
      let existingSupplierDocId: string | undefined;
      let existingSupplierDocName: string | undefined;
      try {
        const suppliersSnap = await getDocs(
          collection(db, 'users', safeUid, 'suppliers'),
        );
        const aliasUpdates: Array<Promise<void>> = [];
        suppliersSnap.forEach((d) => {
          if (
            d.id === '__deleted_suppliers__' ||
            d.id === 'paused_restock' ||
            d.id === '__dismissed_price_hikes__'
          ) {
            return;
          }
          const docData = (d.data() || {}) as Record<string, unknown>;
          const docName = String(docData.name || '').trim();
          if (normalizeSupplierLookupKey(docName) === cleanKey) {
            existingSupplierDocId = d.id;
            existingSupplierDocName = docName;
          }
          const rawAliases = docData.aliases;
          if (!Array.isArray(rawAliases) || rawAliases.length === 0) return;
          const filteredAliases = rawAliases
            .map((a) => String(a ?? '').trim())
            .filter((a) => a && normalizeSupplierLookupKey(a) !== cleanKey);
          if (filteredAliases.length !== rawAliases.length) {
            aliasUpdates.push(
              updateDoc(doc(db, 'users', safeUid, 'suppliers', d.id), {
                aliases: filteredAliases,
                updatedAt: serverTimestamp(),
              }),
            );
          }
        });
        if (aliasUpdates.length > 0) {
          await Promise.allSettled(aliasUpdates);
        }
      } catch {
        // Ignore transient alias cleanup errors
      }

      // Step 2: Find and batch-revert all migrated receipts in both `receipts` and `users/{uid}/receipts`
      const revertedReceiptUpdates: Array<{
        id: string;
        supplier: string;
        supplierId: string | null;
      }> = [];
      let discoveredMergedName = '';
      let discoveredMergedId = '';

      const passedMatchedById = new Map<string, InvoiceRecord>();
      if (Array.isArray(receipts)) {
        for (const inv of receipts) {
          const mKey = normalizeSupplierLookupKey(
            String(inv.mergedFromSupplierKey || inv.mergedFromSupplierName || ''),
          );
          const byOrigId =
            meta?.originalId &&
            !meta.originalId.startsWith('sup-auto-') &&
            inv.supplierId === meta.originalId;
          if ((mKey && mKey === cleanKey) || byOrigId) {
            passedMatchedById.set(inv.id, inv);
          }
        }
      }

      const matchesMergedSource = (
        docId: string,
        raw: Record<string, unknown>,
      ): boolean => {
        if (passedMatchedById.has(docId)) return true;
        const fromKey = normalizeSupplierLookupKey(
          String(raw.mergedFromSupplierKey || raw.mergedFromSupplierName || ''),
        );
        if (fromKey && fromKey === cleanKey) return true;
        if (
          meta?.originalId &&
          !meta.originalId.startsWith('sup-auto-') &&
          String(raw.supplierId || '').trim() === meta.originalId
        ) {
          return true;
        }
        return false;
      };

      const resolvedFallbackName =
        meta?.name ||
        String(displayName || '').trim() ||
        existingSupplierDocName ||
        cleanKey.toUpperCase();

      type RevertCandidate = {
        path: string;
        id: string;
        isTopLevelReceipts: boolean;
        supplier: string;
        supplierId: string;
      };
      const revertCandidatesByPath = new Map<string, RevertCandidate>();

      const registerCandidate = (
        path: string,
        id: string,
        isTopLevelReceipts: boolean,
        rawSupplier: string,
        rawSupplierId: string,
      ) => {
        if (!path || !id) return;
        const existing = revertCandidatesByPath.get(path);
        if (!existing) {
          revertCandidatesByPath.set(path, {
            path,
            id,
            isTopLevelReceipts,
            supplier: rawSupplier,
            supplierId: rawSupplierId,
          });
        } else {
          revertCandidatesByPath.set(path, {
            ...existing,
            supplier: existing.supplier || rawSupplier,
            supplierId: existing.supplierId || rawSupplierId,
          });
        }
      };

      // 2a) Directly check all snapshots recorded in meta.migratedReceipts
      const metaSnapshots = Array.isArray(meta?.migratedReceipts)
        ? meta.migratedReceipts
        : [];
      if (metaSnapshots.length > 0) {
        await Promise.all(
          metaSnapshots.map(async (snapEntry) => {
            const candidatePaths = Array.from(
              new Set([
                snapEntry.path,
                `receipts/${snapEntry.id}`,
                `users/${safeUid}/receipts/${snapEntry.id}`,
              ]),
            ).filter(Boolean);
            await Promise.all(
              candidatePaths.map(async (p) => {
                try {
                  const segments = p.split('/').filter(Boolean);
                  if (segments.length % 2 !== 0) return;
                  const docRef = doc(db, segments[0], ...segments.slice(1));
                  const docSnap = await getDoc(docRef).catch(() => null);
                  if (!docSnap?.exists()) return;
                  const raw = (docSnap.data() || {}) as Record<string, unknown>;
                  const rawName =
                    String(raw.mergedFromSupplierName || '').trim() ||
                    snapEntry.supplier ||
                    resolvedFallbackName;
                  const rawId =
                    String(raw.mergedFromSupplierId || '').trim() ||
                    snapEntry.supplierId ||
                    '';
                  registerCandidate(
                    p,
                    snapEntry.id,
                    p.startsWith('receipts/'),
                    rawName,
                    rawId,
                  );
                } catch {
                  // Ignore invalid/missing paths
                }
              }),
            );
          }),
        );
      }

      // 2b) Also scan top-level `receipts` queries
      try {
        const [uidSnap, userIdSnap, mergedKeySnap, ownerSnap, adminSnap] =
          await Promise.all([
            getDocs(
              query(collection(db, 'receipts'), where('uid', '==', safeUid)),
            ).catch(() => null),
            getDocs(
              query(collection(db, 'receipts'), where('userId', '==', safeUid)),
            ).catch(() => null),
            getDocs(
              query(
                collection(db, 'receipts'),
                where('mergedFromSupplierKey', '==', cleanKey),
              ),
            ).catch(() => null),
            getDocs(
              query(collection(db, 'receipts'), where('ownerUid', '==', safeUid)),
            ).catch(() => null),
            getDocs(
              query(collection(db, 'receipts'), where('adminUid', '==', safeUid)),
            ).catch(() => null),
          ]);
        for (const snap of [
          uidSnap,
          userIdSnap,
          mergedKeySnap,
          ownerSnap,
          adminSnap,
        ]) {
          if (!snap) continue;
          snap.docs.forEach((d) => {
            const raw = (d.data() || {}) as Record<string, unknown>;
            if (matchesMergedSource(d.id, raw)) {
              registerCandidate(
                `receipts/${d.id}`,
                d.id,
                true,
                String(raw.mergedFromSupplierName || '').trim() ||
                resolvedFallbackName,
                String(raw.mergedFromSupplierId || '').trim(),
              );
            }
          });
        }
      } catch {
        // Ignore transient receipt revert errors
      }

      // 2c) Also scan `users/{uid}/receipts`
      try {
        const userReceiptsSnap = await getDocs(
          collection(db, 'users', safeUid, 'receipts'),
        ).catch(() => null);
        if (userReceiptsSnap && !userReceiptsSnap.empty) {
          userReceiptsSnap.docs.forEach((d) => {
            const raw = (d.data() || {}) as Record<string, unknown>;
            if (matchesMergedSource(d.id, raw)) {
              registerCandidate(
                `users/${safeUid}/receipts/${d.id}`,
                d.id,
                false,
                String(raw.mergedFromSupplierName || '').trim() ||
                resolvedFallbackName,
                String(raw.mergedFromSupplierId || '').trim(),
              );
            }
          });
        }
      } catch {
        // Ignore if users/{uid}/receipts mirror collection is unused
      }

      // 2d) Batch-revert all verified receipt documents
      const allCandidates = Array.from(revertCandidatesByPath.values());
      for (let i = 0; i < allCandidates.length; i += 450) {
        const chunk = allCandidates.slice(i, i + 450);
        const batch = writeBatch(db);
        chunk.forEach((cand) => {
          if (cand.supplier && !discoveredMergedName) {
            discoveredMergedName = cand.supplier;
          }
          if (cand.supplierId && !discoveredMergedId) {
            discoveredMergedId = cand.supplierId;
          }
          const restoredName = cand.supplier || resolvedFallbackName;
          const restoredId =
            cand.supplierId ||
            (meta?.originalId && !meta.originalId.startsWith('sup-auto-')
              ? meta.originalId
              : '');
          const segments = cand.path.split('/').filter(Boolean);
          const targetRef = doc(db, segments[0], ...segments.slice(1));
          batch.set(
            targetRef,
            {
              supplierId: restoredId ? restoredId : deleteField(),
              supplier: restoredName,
              supplierName: restoredName,
              companyName: restoredName,
              mergedFromSupplierId: deleteField(),
              mergedFromSupplierName: deleteField(),
              mergedFromSupplierKey: deleteField(),
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
          if (cand.isTopLevelReceipts) {
            revertedReceiptUpdates.push({
              id: cand.id,
              supplier: restoredName,
              supplierId: restoredId || null,
            });
          }
        });
        await batch.commit();
      }

      console.log('[BIM Restore]', {
        canonicalKey: cleanKey,
        revertedPaths: allCandidates.map((c) => c.path),
        meta,
        matchedCount: allCandidates.length,
        revertedIds: revertedReceiptUpdates.map((u) => u.id),
      });

      // Step 3: Upsert the restored supplier doc with exact original name & metadata
      const exactRestoredName =
        discoveredMergedName ||
        meta?.name ||
        String(displayName || '').trim() ||
        existingSupplierDocName ||
        cleanKey.toUpperCase();
      const targetSupplierDocId =
        existingSupplierDocId ||
        (meta?.originalId && !meta.originalId.startsWith('sup-auto-')
          ? meta.originalId
          : discoveredMergedId && !discoveredMergedId.startsWith('sup-auto-')
            ? discoveredMergedId
            : `sup-${Date.now()}`);

      const restoredSupplier: SupplierProfileRecord = {
        id: targetSupplierDocId,
        name: exactRestoredName,
        category: meta?.category || '',
        phone: '',
        whatsapp: '',
        accountCode: meta?.accountNumber || '',
        creditTerms: meta?.creditTerms || '',
        notes: '',
        logoUrl: '',
        colorCode: '',
        aliases: [],
      };

      await setDoc(
        doc(db, 'users', safeUid, 'suppliers', targetSupplierDocId),
        {
          id: targetSupplierDocId,
          name: exactRestoredName,
          ...(meta?.category ? { category: meta.category } : {}),
          ...(meta?.accountNumber
            ? { accountCode: meta.accountNumber, accountNumber: meta.accountNumber }
            : {}),
          ...(meta?.creditTerms ? { creditTerms: meta.creditTerms } : {}),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      // Step 4: Remove key from __deleted_suppliers__ (plus supplierMeta.{cleanKey}) & userSettings/{uid}
      const removeList = Array.from(variantsToRemove);
      await Promise.allSettled([
        setDoc(
          deletedDocRef,
          {
            keys: arrayRemove(...removeList),
            deletedSuppliers: arrayRemove(...removeList),
            hiddenSuppliers: arrayRemove(...removeList),
            supplierMeta: {
              [cleanKey]: deleteField(),
            },
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        ),
        setDoc(
          userSettingsRef,
          {
            deletedSuppliers: arrayRemove(...removeList),
            hiddenSuppliers: arrayRemove(...removeList),
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        ),
      ]);

      // Step 4b: Prune stale skuAliases on surviving suppliers and stale pausedRestockItems keys on unmerge
      try {
        const revertedSet = new Set(revertedReceiptUpdates.map((u) => u.id));
        const remainingReceipts = (Array.isArray(receipts) ? receipts : []).filter(
          (r) => r && !revertedSet.has(r.id),
        );
        const activeSkusBySupKey = new Map<string, Set<string>>();
        for (const r of remainingReceipts) {
          const sk = normalizeSupplierLookupKey(r.supplier);
          if (!sk) continue;
          let skuSet = activeSkusBySupKey.get(sk);
          if (!skuSet) {
            skuSet = new Set<string>();
            activeSkusBySupKey.set(sk, skuSet);
          }
          for (const it of Array.isArray(r.items) ? r.items : []) {
            const rawCode = String(it.sku || it.itemCode || '').trim();
            const cleanCode = rawCode.toLowerCase().replace(/[^a-z0-9]/g, '');
            if (cleanCode) skuSet.add(cleanCode);
            if (rawCode) skuSet.add(rawCode.toLowerCase());
          }
        }

        const supSnap = await getDocs(collection(db, 'users', safeUid, 'suppliers'));
        const cleanupPromises: Promise<unknown>[] = [];
        supSnap.forEach((d) => {
          if (d.id === '__deleted_suppliers__' || d.id === '__dismissed_price_hikes__') {
            return;
          }
          if (d.id === 'paused_restock') {
            const rawItems = d.data()?.items;
            if (rawItems && typeof rawItems === 'object') {
              const nextPaused: Record<string, number> = {};
              let changed = false;
              for (const [k, v] of Object.entries(rawItems as Record<string, number>)) {
                const sep = k.indexOf('::');
                const supPart = sep > 0 ? k.slice(0, sep) : '';
                if (supPart && normalizeSupplierLookupKey(supPart) === cleanKey) {
                  changed = true;
                  continue;
                }
                nextPaused[k] = v;
              }
              if (changed) {
                try {
                  localStorage.setItem(
                    'bim_paused_restock_items_v1',
                    JSON.stringify(nextPaused),
                  );
                } catch {
                  // ignore
                }
                cleanupPromises.push(
                  setDoc(
                    doc(db, 'users', safeUid, 'suppliers', 'paused_restock'),
                    { items: nextPaused, updatedAt: serverTimestamp() },
                    { merge: true },
                  ),
                );
              }
            }
            return;
          }
          const data = d.data() || {};
          const supNameKey = normalizeSupplierLookupKey(String(data.name || ''));
          if (!supNameKey || supNameKey === cleanKey) return;
          const rawSkuAliases = data.skuAliases;
          if (rawSkuAliases && typeof rawSkuAliases === 'object') {
            const activeSkus = activeSkusBySupKey.get(supNameKey);
            if (activeSkus && activeSkus.size > 0) {
              const nextSkuAliases: Record<string, string> = {};
              let aliasChanged = false;
              for (const [srcSku, tgtSku] of Object.entries(
                rawSkuAliases as Record<string, string>,
              )) {
                const srcClean = String(srcSku).toLowerCase().replace(/[^a-z0-9]/g, '');
                if (
                  activeSkus.has(srcClean) ||
                  activeSkus.has(String(srcSku).toLowerCase())
                ) {
                  nextSkuAliases[srcSku] = tgtSku;
                } else {
                  aliasChanged = true;
                }
              }
              if (aliasChanged) {
                cleanupPromises.push(
                  setDoc(
                    doc(db, 'users', safeUid, 'suppliers', d.id),
                    { skuAliases: nextSkuAliases, updatedAt: serverTimestamp() },
                    { merge: true },
                  ),
                );
              }
            }
          }
        });
        if (cleanupPromises.length > 0) {
          await Promise.allSettled(cleanupPromises);
        }
      } catch {
        // Non-fatal cleanup
      }

      return {
        cleanKey,
        revertedReceiptIds: revertedReceiptUpdates.map((u) => u.id),
        revertedReceiptUpdates,
        restoredSupplier,
      };
    }

    export async function mergeSupplierProfiles({
      uid,
      sourceSupplier,
      targetSupplier,
      receipts,
    }: {
      uid: string;
      sourceSupplier: SupplierProfileRecord;
      targetSupplier: SupplierProfileRecord;
      receipts: InvoiceRecord[];
    }): Promise<{
      targetSupplier: SupplierProfileRecord;
      updatedReceiptIds: string[];
      deletedKey: string;
    }> {
      const safeUid = String(uid || '').trim();
      if (!safeUid) {
        throw new Error('Missing user ID.');
      }
      const sourceKey = normalizeSupplierLookupKey(sourceSupplier.name);
      const targetName = targetSupplier.name.trim();
      const targetKey = normalizeSupplierLookupKey(targetName);
      if (!targetName || !targetKey) {
        throw new Error('Target supplier name is required.');
      }

      const targetId =
        targetSupplier.id && !String(targetSupplier.id).startsWith('sup-auto-')
          ? targetSupplier.id
          : `sup-${Date.now()}`;

      const aliasKeys = Array.from(
        new Set(
          [
            sourceKey,
            ...(Array.isArray(sourceSupplier.aliases)
              ? sourceSupplier.aliases.map((a) => normalizeSupplierLookupKey(a))
              : []),
            ...(Array.isArray(targetSupplier.aliases)
              ? targetSupplier.aliases.map((a) => normalizeSupplierLookupKey(a))
              : []),
          ].filter((k) => k && k !== targetKey),
        ),
      );

      const filterSafeSkuAliases = (
        srcAliases: Record<string, string> | undefined,
        tgtAliases: Record<string, string> | undefined,
      ): Record<string, string> | undefined => {
        const skuNameMap = new Map<string, string>();
        for (const r of receipts) {
          for (const it of Array.isArray(r.items) ? r.items : []) {
            const rawCode = String(it.sku || it.itemCode || '').trim();
            const cleanCode = rawCode.toLowerCase().replace(/[^a-z0-9]/g, '');
            const itemName = String(it.nameEn || it.nameZh || '').trim();
            if (cleanCode && itemName && !skuNameMap.has(cleanCode)) {
              skuNameMap.set(cleanCode, itemName);
            }
          }
        }
        const coreScore = (nameA: string, nameB: string): number => {
          const packA = extractPackSizeToken(nameA);
          const packB = extractPackSizeToken(nameB);
          if (packA && packB && packA !== packB) return 0;
          const stripPack = (toks: string[]) =>
            toks.filter(
              (t) =>
                !/^\d+[X×]\d+/.test(t) &&
                !/^\d+(?:\.\d+)?(?:ML|L|G|KG|OZ|LB|PK|CT|PCS)$/.test(t),
            );
          const coreA = stripPack(tokenizeProductName(nameA));
          const coreB = stripPack(tokenizeProductName(nameB));
          if (coreA.length === 0 || coreB.length === 0) return 0;
          const setB = new Set(coreB);
          let overlap = 0;
          for (const t of coreA) {
            if (setB.has(t)) overlap += 1;
          }
          return (2 * overlap) / (coreA.length + coreB.length);
        };

        const merged: Record<string, string> = { ...(tgtAliases || {}) };
        if (srcAliases && typeof srcAliases === 'object') {
          for (const [srcSku, tgtSku] of Object.entries(srcAliases)) {
            const srcClean = String(srcSku).toLowerCase().replace(/[^a-z0-9]/g, '');
            const tgtClean = String(tgtSku).toLowerCase().replace(/[^a-z0-9]/g, '');
            if (!srcClean || !tgtClean) continue;
            const srcName = skuNameMap.get(srcClean) || srcSku;
            const tgtName = skuNameMap.get(tgtClean) || tgtSku;
            if (coreScore(srcName, tgtName) >= 0.75) {
              merged[srcSku] = tgtSku;
            }
          }
        }
        return Object.keys(merged).length > 0 ? merged : undefined;
      };

      const mergedSkuAliases = filterSafeSkuAliases(
        sourceSupplier.skuAliases,
        targetSupplier.skuAliases,
      );

      await setDoc(
        doc(db, 'users', safeUid, 'suppliers', targetId),
        {
          id: targetId,
          name: targetName,
          category: String(targetSupplier.category || '').trim(),
          phone: String(targetSupplier.phone || '').trim(),
          whatsapp: String(targetSupplier.whatsapp || '').trim(),
          accountCode: String(targetSupplier.accountCode || '').trim(),
          accountNumber: String(targetSupplier.accountCode || '').trim(),
          creditTerms: String(targetSupplier.creditTerms || '').trim(),
          notes: String(targetSupplier.notes || '').trim(),
          logoUrl: String(targetSupplier.logoUrl || '').trim(),
          colorCode: String(targetSupplier.colorCode || '').trim(),
          ...(aliasKeys.length > 0 ? { aliases: arrayUnion(...aliasKeys) } : {}),
          ...(mergedSkuAliases ? { skuAliases: mergedSkuAliases } : {}),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      const sourceNameClean = sourceSupplier.name.trim();
      const matchedSnapshotsByPath = new Map<string, MigratedReceiptSnapshot>();
      const topLevelIds = new Set<string>();
      const userLevelIds = new Set<string>();

      const matchesSourceReceipt = (
        rawSupplierId: string,
        rawSupplierName: string,
      ): boolean => {
        if (
          sourceSupplier.id &&
          !String(sourceSupplier.id).startsWith('sup-auto-') &&
          rawSupplierId === sourceSupplier.id
        ) {
          return true;
        }
        return Boolean(
          sourceKey && normalizeSupplierLookupKey(rawSupplierName) === sourceKey,
        );
      };

      receipts.forEach((inv) => {
        if (matchesSourceReceipt(String(inv.supplierId || '').trim(), inv.supplier)) {
          topLevelIds.add(inv.id);
          matchedSnapshotsByPath.set(`receipts/${inv.id}`, {
            id: inv.id,
            path: `receipts/${inv.id}`,
            supplier: inv.supplier || sourceNameClean,
            supplierId: inv.supplierId || '',
          });
        }
      });

      try {
        const [uidSnap, userIdSnap, ownerSnap, supIdSnap] = await Promise.all([
          getDocs(
            query(collection(db, 'receipts'), where('uid', '==', safeUid)),
          ).catch(() => null),
          getDocs(
            query(collection(db, 'receipts'), where('userId', '==', safeUid)),
          ).catch(() => null),
          getDocs(
            query(collection(db, 'receipts'), where('ownerUid', '==', safeUid)),
          ).catch(() => null),
          sourceSupplier.id && !String(sourceSupplier.id).startsWith('sup-auto-')
            ? getDocs(
              query(
                collection(db, 'receipts'),
                where('supplierId', '==', sourceSupplier.id),
              ),
            ).catch(() => null)
            : Promise.resolve(null),
        ]);
        for (const snap of [uidSnap, userIdSnap, ownerSnap, supIdSnap]) {
          if (!snap) continue;
          snap.docs.forEach((d) => {
            const raw = (d.data() || {}) as Record<string, unknown>;
            const rawSupId = String(raw.supplierId || '').trim();
            const rawSupName = String(
              raw.companyName || raw.supplier || raw.supplierName || '',
            ).trim();
            if (matchesSourceReceipt(rawSupId, rawSupName)) {
              topLevelIds.add(d.id);
              matchedSnapshotsByPath.set(`receipts/${d.id}`, {
                id: d.id,
                path: `receipts/${d.id}`,
                supplier: rawSupName || sourceNameClean,
                supplierId: rawSupId,
              });
            }
          });
        }
      } catch {
        // Fallback to passed receipts
      }

      try {
        const userReceiptsSnap = await getDocs(
          collection(db, 'users', safeUid, 'receipts'),
        );
        userReceiptsSnap.docs.forEach((d) => {
          const raw = (d.data() || {}) as Record<string, unknown>;
          const rawSupId = String(raw.supplierId || '').trim();
          const rawSupName = String(
            raw.companyName || raw.supplier || raw.supplierName || '',
          ).trim();
          if (matchesSourceReceipt(rawSupId, rawSupName)) {
            userLevelIds.add(d.id);
            matchedSnapshotsByPath.set(`users/${safeUid}/receipts/${d.id}`, {
              id: d.id,
              path: `users/${safeUid}/receipts/${d.id}`,
              supplier: rawSupName || sourceNameClean,
              supplierId: rawSupId,
            });
          }
        });
      } catch {
        // Ignore if users/{uid}/receipts mirror collection is unused
      }

      const updatedReceiptIds = Array.from(
        new Set([...Array.from(topLevelIds), ...Array.from(userLevelIds)]),
      );

      const topLevelIdList = Array.from(topLevelIds);
      for (let i = 0; i < topLevelIdList.length; i += 450) {
        const chunk = topLevelIdList.slice(i, i + 450);
        const batch = writeBatch(db);
        chunk.forEach((id) => {
          batch.set(
            doc(db, 'receipts', id),
            {
              supplierId: targetId,
              supplier: targetName,
              supplierName: targetName,
              companyName: targetName,
              mergedFromSupplierId: sourceSupplier.id || '',
              mergedFromSupplierName: sourceNameClean,
              mergedFromSupplierKey: sourceKey,
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
        });
        await batch.commit();
      }

      const userLevelIdList = Array.from(userLevelIds);
      for (let i = 0; i < userLevelIdList.length; i += 450) {
        const chunk = userLevelIdList.slice(i, i + 450);
        const batch = writeBatch(db);
        chunk.forEach((id) => {
          batch.set(
            doc(db, 'users', safeUid, 'receipts', id),
            {
              supplierId: targetId,
              supplier: targetName,
              supplierName: targetName,
              companyName: targetName,
              mergedFromSupplierId: sourceSupplier.id || '',
              mergedFromSupplierName: sourceNameClean,
              mergedFromSupplierKey: sourceKey,
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
        });
        await batch.commit();
      }

      console.log('[BIM Merge]', {
        sourceNormalizedKey: sourceKey,
        updatedPaths: Array.from(matchedSnapshotsByPath.keys()),
      });

      await deleteSupplierProfile(
        safeUid,
        sourceSupplier.id,
        sourceSupplier.name,
        {
          accountNumber: sourceSupplier.accountCode || '',
          creditTerms: sourceSupplier.creditTerms || '',
          category: sourceSupplier.category || '',
          migratedReceipts: Array.from(matchedSnapshotsByPath.values()),
        },
      );

      return {
        targetSupplier: {
          ...targetSupplier,
          id: targetId,
          name: targetName,
          aliases: aliasKeys,
        },
        updatedReceiptIds,
        deletedKey: sourceKey,
      };
    }

    function appendCacheBust(url: string, cacheBust?: number): string {
      if (!cacheBust) return url;
      const sep = url.includes('?') ? '&' : '?';
      return `${url}${sep}_r=${cacheBust}`;
    }

    function isRemoteOrStorageUrl(raw: unknown): raw is string {
      if (typeof raw !== 'string') return false;
      const trimmed = raw.trim();
      return /^https?:\/\//i.test(trimmed) || /^gs:\/\//i.test(trimmed);
    }

    async function resolveAndBackfillDuplicateImage(
      invoice: InvoiceRecord,
      cacheBust?: number,
    ): Promise<string | null> {
      const ownerUid = String(invoice.ownerUid || '').trim();
      const dupFromId = String(invoice.duplicatedFromInvoiceId || '').trim();
      const normSup = String(invoice.supplier || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
      const normInvNo = String(invoice.invoiceNumber || '').trim();

      let sourceDocId = '';
      let sourceData: Record<string, unknown> | null = null;

      if (dupFromId) {
        const candidateRefs = [
          doc(db, 'receipts', dupFromId),
          ...(ownerUid ? [doc(db, 'users', ownerUid, 'invoices', dupFromId)] : []),
        ];
        for (const cRef of candidateRefs) {
          const snap = await getDoc(cRef).catch(() => null);
          if (snap && snap.exists()) {
            const d = snap.data() as Record<string, unknown>;
            if (d.deleted || d.isDeleted) continue;
            const hasCloud =
              isRemoteOrStorageUrl(d.imageUrl) ||
              (Array.isArray(d.imageUrls) && d.imageUrls.some((u) => isRemoteOrStorageUrl(u))) ||
              (typeof d.storagePath === 'string' && d.storagePath.trim().length > 0);
            if (hasCloud) {
              sourceDocId = snap.id;
              sourceData = d;
              break;
            }
          }
        }
      }

      if (!sourceData && ownerUid && normInvNo && normInvNo !== '—') {
        const normInvLower = normInvNo.toLowerCase();
        const queryVariants = Array.from(
          new Set([normInvNo, normInvNo.toUpperCase(), normInvLower]),
        );
        const [scopedSnaps, rootSnaps] = await Promise.all([
          Promise.all(
            queryVariants.map((invVal) =>
              getDocs(
                query(
                  collection(db, 'users', ownerUid, 'invoices'),
                  where('invoiceNumber', '==', invVal),
                  limit(10),
                ),
              ).catch(() => null),
            ),
          ),
          Promise.all(
            queryVariants.map((invVal) =>
              getDocs(
                query(
                  collection(db, 'receipts'),
                  where('uid', '==', ownerUid),
                  where('invoiceNumber', '==', invVal),
                  limit(10),
                ),
              ).catch(() => null),
            ),
          ),
        ]);
        const candidates = [
          ...scopedSnaps.flatMap((s) => s?.docs || []),
          ...rootSnaps.flatMap((s) => s?.docs || []),
        ];
        let fallbackNoSupplierMatch: { id: string; data: Record<string, unknown> } | null = null;
        for (const d of candidates) {
          if (d.id === invoice.id) continue;
          const raw = (d.data() || {}) as Record<string, unknown>;
          if (raw.deleted || raw.isDeleted) continue;
          const candInvLower = String(raw.invoiceNumber || '').trim().toLowerCase();
          if (candInvLower !== normInvLower) continue;
          const hasCloud =
            isRemoteOrStorageUrl(raw.imageUrl) ||
            (Array.isArray(raw.imageUrls) && raw.imageUrls.some((u) => isRemoteOrStorageUrl(u))) ||
            (typeof raw.storagePath === 'string' && raw.storagePath.trim().length > 0);
          if (!hasCloud) continue;
          const candSup = String(
            raw.companyName || raw.supplier || raw.supplierName || raw.storeName || '',
          )
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
          if (normSup && candSup === normSup) {
            sourceDocId = d.id;
            sourceData = raw;
            break;
          }
          if (!fallbackNoSupplierMatch) {
            fallbackNoSupplierMatch = { id: d.id, data: raw };
          }
        }
        if (!sourceData && fallbackNoSupplierMatch) {
          sourceDocId = fallbackNoSupplierMatch.id;
          sourceData = fallbackNoSupplierMatch.data;
        }
      }

      if (!sourceData) return null;

      const srcImageUrls = Array.isArray(sourceData.imageUrls)
        ? sourceData.imageUrls.filter((u): u is string => isRemoteOrStorageUrl(u))
        : [];
      const srcImageUrl = isRemoteOrStorageUrl(sourceData.imageUrl)
        ? sourceData.imageUrl.trim()
        : srcImageUrls[0] || '';
      const srcStoragePath =
        typeof sourceData.storagePath === 'string' && sourceData.storagePath.trim()
          ? sourceData.storagePath.trim()
          : '';

      let resolvedUrl: string | null = null;
      if (srcImageUrl && /^https?:\/\//i.test(srcImageUrl)) {
        resolvedUrl = srcImageUrl;
      } else if (srcStoragePath) {
        try {
          resolvedUrl = await getDownloadURL(ref(storage, srcStoragePath));
        } catch {
          resolvedUrl = null;
        }
      } else if (srcImageUrl && /^gs:\/\//i.test(srcImageUrl)) {
        try {
          resolvedUrl = await getDownloadURL(ref(storage, srcImageUrl));
        } catch {
          resolvedUrl = null;
        }
      }

      if (!resolvedUrl) return null;

      const effectiveUrls =
        srcImageUrls.length > 0 ? srcImageUrls : [resolvedUrl];
      const backfillPatch: Record<string, unknown> = {
        imageUrl: resolvedUrl,
        imageUrls: effectiveUrls,
        ...(srcStoragePath ? { storagePath: srcStoragePath } : {}),
        imageSynced: true,
        isDuplicatedImageRef: true,
        ...(sourceDocId ? { duplicatedFromInvoiceId: sourceDocId } : {}),
      };

      if (invoice.id) {
        void updateDoc(doc(db, 'receipts', invoice.id), backfillPatch).catch(() => { });
        if (ownerUid) {
          void updateDoc(
            doc(db, 'users', ownerUid, 'invoices', invoice.id),
            backfillPatch,
          ).catch(() => { });
        }
      }

      return appendCacheBust(resolvedUrl, cacheBust);
    }

    export async function resolveInvoiceImageUrl(
      invoice: InvoiceRecord,
      options?: { preferStoragePath?: boolean; cacheBust?: number },
    ): Promise<string | null> {
      const preferStoragePath = Boolean(options?.preferStoragePath);
      const cacheBust = options?.cacheBust;

      if (preferStoragePath && invoice.storagePath) {
        try {
          const freshUrl = await getDownloadURL(ref(storage, invoice.storagePath));
          return appendCacheBust(freshUrl, cacheBust);
        } catch {
          // Fall through to imageUrl if storagePath lookup fails
        }
      }

      if (invoice.imageUrl && isRemoteOrStorageUrl(invoice.imageUrl)) {
        const rawUrl = invoice.imageUrl.trim();
        if (/^https?:\/\//i.test(rawUrl)) {
          return appendCacheBust(rawUrl, cacheBust);
        }
        if (/^gs:\/\//i.test(rawUrl)) {
          try {
            const resolved = await getDownloadURL(ref(storage, rawUrl));
            return appendCacheBust(resolved, cacheBust);
          } catch {
            // Fall through to imageUrls / storagePath
          }
        }
      }

      if (Array.isArray(invoice.imageUrls) && invoice.imageUrls.length > 0) {
        const firstUrl = String(invoice.imageUrls[0] || '').trim();
        if (/^https?:\/\//i.test(firstUrl)) {
          return appendCacheBust(firstUrl, cacheBust);
        }
        if (/^gs:\/\//i.test(firstUrl)) {
          try {
            const resolved = await getDownloadURL(ref(storage, firstUrl));
            return appendCacheBust(resolved, cacheBust);
          } catch {
            // Fall through to storagePath
          }
        }
      }

      if (invoice.storagePath) {
        try {
          const resolved = await getDownloadURL(ref(storage, invoice.storagePath));
          return appendCacheBust(resolved, cacheBust);
        } catch {
          // Fall through to sibling/source lookup
        }
      }

      if (
        invoice.duplicatedFromInvoiceId ||
        invoice.isDuplicatedImageRef ||
        invoice.isDuplicate
      ) {
        return resolveAndBackfillDuplicateImage(invoice, cacheBust);
      }

      return null;
    }

    export interface UpdateInvoicePayload {
      supplier: string;
      accountNumber?: string;
      invoiceNumber: string;
      date: string;
      status: 'paid' | 'due' | 'overdue';
      paymentConfirmationNumber?: string | null;
      items: InvoiceLineItem[];
      subtotal: number;
      taxAmount: number;
      taxLabel?: string;
      taxRate?: number;
      invoiceTaxMode?: InvoiceTaxMode;
      originalTotal?: number;
      creditNoteAmount?: number;
      total: number;
      creditTerms?: string;
      dueDate?: string | null;
      markupPercent?: number | null;
      defaultMinMarkupPercent?: number;
      extractionValidation?: ExtractionValidation;
    }

    export interface CreateInvoicePayload extends UpdateInvoicePayload {
      dueDate?: string | null;
      currency?: string;
      imageUrl?: string | null;
      imageUrls?: string[];
      storagePath?: string | null;
      hasLocalPhoto?: boolean;
      imageSynced?: boolean;
      imageRotation?: number;
      isDuplicatedImageRef?: boolean;
      duplicatedFromInvoiceId?: string | null;
      creditTerms?: string;
      scannedByActor?: string;
      scannedByCode?: string;
      scannedByLabel?: string;
      scannedByName?: string;
      scannedByRole?: 'staff' | 'admin';
      isDuplicate?: boolean;
      hasPriceSpike?: boolean;
      priceSpikePercent?: number;
      hasDiscrepancy?: boolean;
      returnsTotal?: number;
    }

    export async function createInvoiceRecord(
      uid: string,
      payload: CreateInvoicePayload,
    ): Promise<InvoiceRecord> {
      const cleanUid = String(uid || '').trim();
      if (!cleanUid) {
        throw new Error('User ID is required to create an invoice.');
      }
      const isImmediateTerms = isImmediatePaymentTerms(payload.creditTerms);
      const isPaid = payload.status === 'paid' || isImmediateTerms;
      const cleanConfirmation = normalizePaymentRef(payload.paymentConfirmationNumber) || '';
      if (isPaid && !isImmediateTerms && !cleanConfirmation) {
        throw new Error('Payment confirmation number is required.');
      }
      const serializedItems = payload.items.map((item) => ({
        nameEn: item.nameEn.trim(),
        nameZh: (item.nameZh || item.nameEn).trim(),
        quantity: Number(item.quantity) || 1,
        unitPrice: Number(item.unitPrice) || 0,
        totalPrice: Number(item.totalPrice) || 0,
        ...(item.itemCode ? { itemCode: item.itemCode } : {}),
      }));
      const cleanSupplier = payload.supplier.trim() || 'Unknown Supplier';
      const cleanAccountNumber = String(payload.accountNumber || '').trim();
      const cleanInvoiceNumber = payload.invoiceNumber.trim() || '—';
      const cleanDate = payload.date.trim() || new Date().toISOString().slice(0, 10);
      const cleanCurrency = String(payload.currency || 'JMD').trim() || 'JMD';
      const subtotal = Number(payload.subtotal) || 0;
      const taxAmount = Number(payload.taxAmount) || 0;
      const total = Number(payload.total) || 0;
      const nowIso = new Date().toISOString();
      const explicitDue = String(payload.dueDate || '').trim();
      const effectiveDueDate =
        explicitDue && explicitDue !== '—'
          ? explicitDue
          : isImmediatePaymentTerms(payload.creditTerms)
            ? ''
            : cleanDate;

      const cleanImageUrls = Array.isArray(payload.imageUrls)
        ? payload.imageUrls.filter((u): u is string => isRemoteOrStorageUrl(u))
        : [];
      const rawPrimaryUrl = String(payload.imageUrl || '').trim();
      const cleanImageUrl = isRemoteOrStorageUrl(rawPrimaryUrl)
        ? rawPrimaryUrl
        : cleanImageUrls[0] || '';
      const effectiveImageUrls =
        cleanImageUrls.length > 0
          ? cleanImageUrls
          : cleanImageUrl
            ? [cleanImageUrl]
            : [];
      const cleanStoragePath = String(payload.storagePath || '').trim();
      const hasImageRef = Boolean(
        cleanImageUrl || effectiveImageUrls.length > 0 || cleanStoragePath,
      );
      const hasLocalPhoto = Boolean(payload.hasLocalPhoto);
      const imageSynced = hasImageRef;
      const isDuplicatedImageRef = Boolean(payload.isDuplicatedImageRef && hasImageRef);
      const duplicatedFromInvoiceId =
        isDuplicatedImageRef || hasLocalPhoto || payload.imageSynced === false
          ? String(payload.duplicatedFromInvoiceId || '').trim() || null
          : null;

      const sanitizedValidation = sanitizeExtractionValidation(
        payload.extractionValidation,
      );
      const shouldPersistValidation = Boolean(
        sanitizedValidation &&
        (sanitizedValidation.needsReview ||
          sanitizedValidation.reasons.length > 0 ||
          sanitizedValidation.reviewedAt),
      );

      const newReceiptDoc = {
        uid: cleanUid,
        userId: cleanUid,
        ownerUid: cleanUid,
        adminUid: cleanUid,
        companyName: cleanSupplier,
        supplierName: cleanSupplier,
        ...(cleanAccountNumber ? { accountNumber: cleanAccountNumber } : {}),
        invoiceNumber: cleanInvoiceNumber,
        invoiceDate: cleanDate,
        dueDate: effectiveDueDate,
        creditTerms: payload.creditTerms || '',
        currency: cleanCurrency,
        isPaid,
        paid: isPaid,
        status: isPaid ? 'paid' : 'VERIFIED',
        paidAt: isPaid ? serverTimestamp() : null,
        paymentConfirmationNumber: isPaid ? cleanConfirmation : null,
        paymentRef: isPaid ? cleanConfirmation : null,
        items: serializedItems,
        subtotal,
        ...(Number(payload.returnsTotal) > 0
          ? { returnsTotal: Number(Math.abs(Number(payload.returnsTotal)).toFixed(2)) }
          : {}),
        taxAmount,
        ...(payload.taxLabel ? { taxLabel: String(payload.taxLabel).trim() } : {}),
        ...(typeof payload.taxRate === 'number' && payload.taxRate > 0
          ? { taxRate: payload.taxRate }
          : {}),
        invoiceTaxMode:
          normalizeInvoiceTaxMode(payload.invoiceTaxMode) ||
          resolveInvoiceTaxMode({
            items: serializedItems,
            subtotal,
            taxAmount,
            total,
            returnsTotal: Number(payload.returnsTotal) || 0,
          }),
        originalTotal: Number((payload.originalTotal ?? total).toFixed(2)),
        ...(() => {
          const creditNoteAmt = Math.max(0, Number(payload.creditNoteAmount ?? 0) || 0);
          const isStandaloneCredit = creditNoteAmt > 0 && total <= 0;
          return {
            creditNoteAmount: creditNoteAmt,
            creditAmount: creditNoteAmt,
            creditNote: creditNoteAmt,
            isCreditNote: isStandaloneCredit,
            hasCreditNote: creditNoteAmt > 0,
          };
        })(),
        total,
        adjustedTotal: total,
        ...(payload.markupPercent !== undefined &&
          payload.markupPercent !== null &&
          Number.isFinite(Number(payload.markupPercent))
          ? { markupPercent: Math.max(0, Number(payload.markupPercent)) }
          : {}),
        imageUrl: cleanImageUrl,
        imageUrls: effectiveImageUrls,
        storagePath: cleanStoragePath,
        imageSynced,
        ...(hasLocalPhoto ? { hasLocalPhoto: true } : {}),
        ...(isDuplicatedImageRef ? { isDuplicatedImageRef: true } : {}),
        ...(duplicatedFromInvoiceId ? { duplicatedFromInvoiceId } : {}),
        isDuplicate: Boolean(payload.isDuplicate),
        ...(shouldPersistValidation && sanitizedValidation
          ? { extractionValidation: sanitizedValidation }
          : {}),
        scannedByRole: 'admin',
        scannedByLabel: payload.scannedByActor || 'Admin',
        scannedAt: nowIso,
        entrySource: 'manual',
        source: 'BIMWebPortal',
        pendingSync: false,
        cloudSynced: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const docRef = await addDoc(collection(db, 'receipts'), newReceiptDoc);

      void applyStoreStatsDelta(
        cleanUid,
        null,
        newReceiptDoc,
        payload.defaultMinMarkupPercent,
      ).catch(() => { });

      return {
        id: docRef.id,
        supplier: cleanSupplier,
        invoiceNumber: cleanInvoiceNumber,
        date: cleanDate,
        dueDate: effectiveDueDate || '—',
        status: payload.status,
        subtotal,
        total,
        taxAmount,
        currency: cleanCurrency,
        imageUrl: cleanImageUrl || null,
        ...(effectiveImageUrls.length > 0 ? { imageUrls: effectiveImageUrls } : {}),
        storagePath: cleanStoragePath || null,
        imageSynced,
        ...(hasLocalPhoto ? { hasLocalPhoto: true } : {}),
        ...(isDuplicatedImageRef ? { isDuplicatedImageRef: true } : {}),
        ...(duplicatedFromInvoiceId ? { duplicatedFromInvoiceId } : {}),
        ...(cleanAccountNumber ? { accountNumber: cleanAccountNumber } : {}),
        creditTerms: payload.creditTerms,
        scannedByActor: payload.scannedByActor || 'Admin',
        scannedDate: cleanDate,
        createdAtMs: Date.now(),
        postedToQuickBooks: false,
        paymentConfirmationNumber: isPaid ? cleanConfirmation : null,
        isDuplicate: Boolean(payload.isDuplicate),
        ...(shouldPersistValidation && sanitizedValidation
          ? { extractionValidation: sanitizedValidation }
          : {}),
        items: serializedItems,
      };
    }

    export async function markInvoiceExtractionReviewed(
      invoice: InvoiceRecord,
    ): Promise<ExtractionValidation> {
      const reviewedAt = new Date().toISOString();
      const nextValidation: ExtractionValidation =
        sanitizeExtractionValidation({
          ...(invoice.extractionValidation || {}),
          needsReview: false,
          reasons: invoice.extractionValidation?.reasons || [],
          flaggedFields: invoice.extractionValidation?.flaggedFields || [],
          reviewedAt,
        }) || {
          needsReview: false,
          reasons: [],
          flaggedFields: [],
          reviewedAt,
        };

      const receiptRef = doc(db, 'receipts', invoice.id);
      await updateDoc(receiptRef, {
        extractionValidation: nextValidation,
        updatedAt: serverTimestamp(),
      });
      return nextValidation;
    }

    export async function uploadInvoiceImageToStorage(
      uid: string,
      invoiceId: string,
      blob: Blob,
    ): Promise<{ imageUrl: string; storagePath: string }> {
      const cleanUid = String(uid || '').trim();
      const cleanId = String(invoiceId || '').trim();
      if (!cleanUid || !cleanId) {
        throw new Error('Missing UID or invoice ID for image upload.');
      }
      const storagePath = `users/${cleanUid}/invoices/${cleanId}.jpg`;
      const storageRef = ref(storage, storagePath);
      await uploadBytes(storageRef, blob, { contentType: 'image/jpeg' });
      const imageUrl = await getDownloadURL(storageRef);
      return { imageUrl, storagePath };
    }

    export async function incrementScanUsage(ownerUid: string): Promise<void> {
      const cleanUid = String(ownerUid || '').trim();
      if (!cleanUid) return;
      try {
        await setDoc(
          doc(db, 'users', cleanUid, 'usage', getCurrentPeriodKey()),
          {
            scanCount: increment(1),
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
      } catch (err: unknown) {
        const errCode = String((err as { code?: string })?.code || '');
        if (
          errCode !== 'permission-denied' &&
          errCode !== 'firestore/permission-denied'
        ) {
          throw err;
        }
        // Authoritative usage increments happen server-side in scanInvoiceWithGemini.
      }
    }

    export async function saveScannedInvoiceWithImage(
      uid: string,
      payload: CreateInvoicePayload,
      imageBlob?: Blob | null,
      existingSuppliers: SupplierProfileRecord[] = [],
    ): Promise<{
      invoice: InvoiceRecord;
      createdSupplier?: SupplierProfileRecord;
    }> {
      const cleanUid = String(uid || '').trim();
      if (!cleanUid) {
        throw new Error('User ID is required to save a scanned invoice.');
      }
      const isImmediateTerms = isImmediatePaymentTerms(payload.creditTerms);
      const isPaid = payload.status === 'paid' || isImmediateTerms;
      const cleanConfirmation = normalizePaymentRef(payload.paymentConfirmationNumber) || '';
      if (isPaid && !isImmediateTerms && !cleanConfirmation) {
        throw new Error('Payment confirmation number is required.');
      }

      const invoiceId = doc(collection(db, 'receipts')).id;
      let uploadedImageUrl = payload.imageUrl || '';
      let uploadedStoragePath = payload.storagePath || '';
      if (imageBlob) {
        const uploaded = await uploadInvoiceImageToStorage(cleanUid, invoiceId, imageBlob);
        uploadedImageUrl = uploaded.imageUrl;
        uploadedStoragePath = uploaded.storagePath;
      }

      const serializedItems = payload.items.map((item) => {
        const cleanSku = String(item.itemCode ?? item.sku ?? '').trim();
        return {
          name: item.nameEn.trim(),
          nameEn: item.nameEn.trim(),
          nameZh: (item.nameZh || item.nameEn).trim(),
          quantity: (() => {
            const q = Number(item.quantity);
            return Number.isFinite(q) && q >= 0 ? q : 1;
          })(),
          unitPrice: Number(item.unitPrice) || 0,
          totalPrice: Number(item.totalPrice) || 0,
          price: Number(item.totalPrice) || 0,
          ...(cleanSku ? { itemCode: cleanSku, sku: cleanSku } : {}),
          ...(item.uom ? { uom: item.uom } : {}),
          ...(item.gctAmount !== undefined && item.gctAmount !== null
            ? { gctAmount: Number(item.gctAmount) || 0 }
            : {}),
          ...(normalizeLineItemTaxMode(item.taxMode)
            ? { taxMode: normalizeLineItemTaxMode(item.taxMode) }
            : {}),
          ...(item.isPromotional ? { isPromotional: true } : {}),
          ...(item.isSample ? { isSample: true } : {}),
          ...(item.isCasePackPricing
            ? {
              isCasePackPricing: true,
              casePackMultiplier: item.casePackMultiplier ?? null,
            }
            : {}),
        };
      });

      const cleanSupplier = payload.supplier.trim() || 'Unknown Supplier';
      const cleanAccountNumber = String(payload.accountNumber || '').trim();
      const cleanInvoiceNumber = payload.invoiceNumber.trim() || '—';
      const cleanDate = payload.date.trim() || new Date().toISOString().slice(0, 10);
      const cleanCurrency = String(payload.currency || 'JMD').trim().toUpperCase() || 'JMD';
      const subtotal = Number(payload.subtotal) || 0;
      const taxAmount = Number(payload.taxAmount) || 0;
      const total = Number(payload.total) || 0;
      const creditNoteAmount = Math.max(0, Number(payload.creditNoteAmount ?? 0) || 0);
      const nowIso = new Date().toISOString();
      const explicitDue = String(payload.dueDate || '').trim();
      const effectiveDueDate =
        explicitDue && explicitDue !== '—'
          ? explicitDue
          : isImmediatePaymentTerms(payload.creditTerms)
            ? ''
            : '';

      const activeStaffSession = getStoredStaffSession();
      const isStaffUpload =
        payload.scannedByRole === 'staff' || Boolean(activeStaffSession?.code);
      const uploadStaffCode = isStaffUpload
        ? String(payload.scannedByCode || activeStaffSession?.code || '')
          .trim()
          .toUpperCase()
        : '';
      const uploadStaffName = isStaffUpload
        ? String(payload.scannedByName || activeStaffSession?.label || '').trim()
        : '';
      const uploadActorRole: 'staff' | 'admin' = isStaffUpload ? 'staff' : 'admin';
      const uploadActorDisplay = isStaffUpload
        ? uploadStaffName || uploadStaffCode || 'Staff'
        : 'Admin';

      const firestoreDoc = {
        uid: cleanUid,
        userId: cleanUid,
        ownerUid: cleanUid,
        adminUid: cleanUid,
        firestoreId: invoiceId,
        companyName: cleanSupplier,
        supplier: cleanSupplier,
        supplierName: cleanSupplier,
        ...(cleanAccountNumber ? { accountNumber: cleanAccountNumber } : {}),
        invoiceNumber: cleanInvoiceNumber,
        invoiceDate: cleanDate,
        dueDate: effectiveDueDate,
        creditTerms: payload.creditTerms || '',
        currency: cleanCurrency,
        isPaid,
        paid: isPaid,
        status: isPaid ? 'paid' : 'VERIFIED',
        paidAt: isPaid ? serverTimestamp() : null,
        paymentConfirmationNumber: isPaid ? cleanConfirmation : null,
        paymentRef: isPaid ? cleanConfirmation : null,
        items: serializedItems,
        subtotal,
        ...(Number(payload.returnsTotal) > 0
          ? { returnsTotal: Number(Math.abs(Number(payload.returnsTotal)).toFixed(2)) }
          : {}),
        taxAmount,
        ...(payload.taxLabel ? { taxLabel: String(payload.taxLabel).trim() } : {}),
        ...(typeof payload.taxRate === 'number' && payload.taxRate > 0
          ? { taxRate: payload.taxRate }
          : {}),
        invoiceTaxMode:
          normalizeInvoiceTaxMode(payload.invoiceTaxMode) ||
          resolveInvoiceTaxMode({
            items: serializedItems,
            subtotal,
            taxAmount,
            total,
            returnsTotal: Number(payload.returnsTotal) || 0,
          }),
        originalTotal: Number((payload.originalTotal ?? total).toFixed(2)),
        creditNoteAmount,
        creditAmount: creditNoteAmount,
        creditNote: creditNoteAmount,
        isCreditNote: creditNoteAmount > 0 && total <= 0,
        hasCreditNote: creditNoteAmount > 0,
        total,
        adjustedTotal: total,
        ...(payload.markupPercent !== undefined &&
          payload.markupPercent !== null &&
          Number.isFinite(Number(payload.markupPercent))
          ? { markupPercent: Math.max(0, Number(payload.markupPercent)) }
          : {}),
        imageUrl: uploadedImageUrl,
        storagePath: uploadedStoragePath,
        hasPriceSpike: Boolean(payload.hasPriceSpike),
        priceSpikePercent: Number(payload.priceSpikePercent) || 0,
        hasDiscrepancy: Boolean(payload.hasDiscrepancy),
        imageSynced: Boolean(uploadedImageUrl && uploadedImageUrl.startsWith('http')),
        isDuplicate: Boolean(payload.isDuplicate),
        scannedByRole: uploadActorRole,
        actorRole: uploadActorRole,
        createdByUid: auth.currentUser?.uid || cleanUid,
        updatedByUid: auth.currentUser?.uid || cleanUid,
        scannedByActor: uploadActorDisplay,
        scannedByLabel: uploadActorDisplay,
        ...(uploadStaffCode
          ? { scannedByCode: uploadStaffCode, staffCode: uploadStaffCode }
          : {}),
        ...(uploadStaffName
          ? { scannedByName: uploadStaffName, staffName: uploadStaffName }
          : {}),
        scannedAt: nowIso,
        entrySource: 'web_upload',
        source: 'BIMWebPortal',
        pendingSync: false,
        cloudSynced: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'receipts', invoiceId), firestoreDoc, { merge: true });

      void applyStoreStatsDelta(
        cleanUid,
        null,
        firestoreDoc,
        payload.defaultMinMarkupPercent,
      ).catch(() => { });

      // Mirror to user-scoped invoices in background
      void setDoc(doc(db, 'users', cleanUid, 'invoices', invoiceId), firestoreDoc, {
        merge: true,
      }).catch(() => { });

      // Ensure supplier profile exists for new suppliers, or safely backfill blank accountNumber on existing supplier
      let createdSupplier: SupplierProfileRecord | undefined;
      const supNorm = normalizeSupplierLookupKey(cleanSupplier);
      const matchedExistingSupplier =
        cleanSupplier !== 'Unknown Supplier'
          ? matchSupplierProfileByName(cleanSupplier, existingSuppliers)
          : null;
      if (supNorm && cleanSupplier !== 'Unknown Supplier' && !matchedExistingSupplier) {
        createdSupplier = await saveSupplierProfile(cleanUid, {
          id: `sup-${Date.now()}`,
          name: cleanSupplier,
          category: '',
          phone: '',
          whatsapp: '',
          accountCode: cleanAccountNumber,
          creditTerms: String(payload.creditTerms || '').trim(),
          notes: '',
          logoUrl: '',
          colorCode: '',
        }).catch(() => undefined);
      } else if (
        matchedExistingSupplier &&
        cleanAccountNumber &&
        !getSavedSupplierAccountNumber(matchedExistingSupplier)
      ) {
        await setDoc(
          doc(db, 'users', cleanUid, 'suppliers', matchedExistingSupplier.id),
          {
            accountNumber: cleanAccountNumber,
            accountCode: cleanAccountNumber,
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        ).catch(() => { });
        createdSupplier = {
          ...matchedExistingSupplier,
          accountCode: cleanAccountNumber,
          accountNumber: cleanAccountNumber,
        };
      }

      const record: InvoiceRecord = {
        id: invoiceId,
        supplier: cleanSupplier,
        ...(cleanAccountNumber ? { accountNumber: cleanAccountNumber } : {}),
        invoiceNumber: cleanInvoiceNumber,
        date: cleanDate,
        dueDate: effectiveDueDate || '—',
        status: resolveEffectiveInvoiceStatus({
          status: isPaid ? 'paid' : 'due',
          date: cleanDate,
          dueDate: effectiveDueDate || '—',
          creditTerms: payload.creditTerms || '',
          supplier: cleanSupplier,
        }),
        subtotal,
        originalTotal: Number((payload.originalTotal ?? total).toFixed(2)),
        total,
        taxAmount,
        currency: cleanCurrency,
        imageUrl: uploadedImageUrl || null,
        storagePath: uploadedStoragePath || null,
        creditTerms: payload.creditTerms || undefined,
        scannedByActor: uploadActorDisplay,
        ...(uploadStaffCode ? { scannedByCode: uploadStaffCode } : {}),
        scannedByLabel: uploadActorDisplay,
        ...(uploadStaffName ? { scannedByName: uploadStaffName } : {}),
        scannedByRole: uploadActorRole,
        scannedDate: nowIso.slice(0, 10),
        createdAtMs: Date.now(),
        postedToQuickBooks: false,
        paymentConfirmationNumber: isPaid ? cleanConfirmation : null,
        isDuplicate: Boolean(payload.isDuplicate),
        creditNoteAmount,
        creditAmount: creditNoteAmount,
        isCreditNote: creditNoteAmount > 0 && total <= 0,
        hasCreditNote: creditNoteAmount > 0,
        items: serializedItems,
      };

      return { invoice: record, createdSupplier };
    }

    export function subscribeToStoreReceipts(
      uid: string,
      options: {
        currency?: string;
        staffCodes?: StaffCodeRecord[];
        activeStaffUids?: string[];
      },
      onInvoices: (
        invoices: InvoiceRecord[],
        lastVisibleDoc?: QueryDocumentSnapshot | null,
        hasMorePrimary?: boolean,
        primaryOwnerField?: ReceiptOwnerField,
      ) => void,
      onError?: (err: unknown) => void,
    ): () => void {
      const cleanUid = String(uid || '').trim();
      if (!cleanUid) {
        return () => { };
      }

      const staffCodes = Array.isArray(options.staffCodes) ? options.staffCodes : [];
      const defaultCurrency = String(options.currency || 'JMD');
      const staffLabelByCode = new Map<string, string>();
      const staffCodeSet = new Set<string>();
      const activeStaffUidSet = new Set<string>(
        Array.isArray(options.activeStaffUids)
          ? options.activeStaffUids.map((u) => String(u || '').trim()).filter(Boolean)
          : [],
      );

      for (const sc of staffCodes) {
        const code = String(sc.code || '').trim().toUpperCase();
        if (!code) continue;
        staffCodeSet.add(code);
        if (sc.label) staffLabelByCode.set(code, String(sc.label).trim());
        if (sc.claimedByUid) activeStaffUidSet.add(String(sc.claimedByUid).trim());
      }

      const docsBySource = new Map<string, Map<string, Record<string, unknown>>>();
      let lastPrimaryDoc: QueryDocumentSnapshot | null = null;
      let primaryHasMore = false;
      let primaryOwnerField: ReceiptOwnerField = 'uid';
      let disposed = false;

      const toMillis = (val: unknown): number => {
        if (!val) return 0;
        if (val instanceof Date) return Number.isNaN(val.getTime()) ? 0 : val.getTime();
        if (typeof (val as { toMillis?: () => number }).toMillis === 'function') {
          return (val as { toMillis: () => number }).toMillis();
        }
        if (typeof (val as { toDate?: () => Date }).toDate === 'function') {
          return (val as { toDate: () => Date }).toDate().getTime();
        }
        if (typeof (val as { seconds?: number }).seconds === 'number') {
          return (val as { seconds: number }).seconds * 1000;
        }
        if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
        const parsed = Date.parse(String(val));
        return Number.isNaN(parsed) ? 0 : parsed;
      };

      let snapshotEmitCount = 0;
      const emitMerged = () => {
        if (disposed) return;
        const tEmitStart = performance.now();
        snapshotEmitCount += 1;
        const mergedDocsById = new Map<string, Record<string, unknown>>();
        const docPathsById = new Map<string, Set<string>>();
        docsBySource.forEach((sourceMap) => {
          sourceMap.forEach((docData, docId) => {
            const refPath = String(docData.__refPath || `receipts/${docId}`);
            const pathSet = docPathsById.get(docId) || new Set<string>();
            pathSet.add(refPath);
            docPathsById.set(docId, pathSet);
            if (!mergedDocsById.has(docId)) {
              mergedDocsById.set(docId, docData);
            }
          });
        });

        const invoicesWithOrder: Array<{ sortMs: number; record: InvoiceRecord }> = [];
        const seenClientIdsLive = new Set<string>();
        mergedDocsById.forEach((data, docId) => {
          const docPaths = Array.from(
            docPathsById.get(docId) || [`receipts/${docId}`],
          );
          const rawFieldId = String(data.id || '').trim();
          const isLocallyDeleted =
            deletedInvoiceIdsSet.has(docId) ||
            (rawFieldId && deletedInvoiceIdsSet.has(rawFieldId)) ||
            docPaths.some((p) => {
              const segId = p.split('/').pop();
              return Boolean(segId && deletedInvoiceIdsSet.has(segId));
            });
          if (isLocallyDeleted || isExcludedReceiptRecord(data)) return;
          const rawClientId = data.clientId ? String(data.clientId).trim() : '';
          if (rawClientId) {
            if (seenClientIdsLive.has(rawClientId)) return;
            seenClientIdsLive.add(rawClientId);
          }
          const docUid = String(data.uid || '').trim();
          const docUserId = String(data.userId || '').trim();
          const docAdminUid = String(data.adminUid || '').trim();
          const docOwnerUid = String(data.ownerUid || '').trim();
          const docStaffCode = String(
            data.scannedByCode || data.staffCode || data.scannedByStaffCode || '',
          )
            .trim()
            .toUpperCase();
          const isWorkspaceDoc =
            docUid === cleanUid ||
            docUserId === cleanUid ||
            docAdminUid === cleanUid ||
            docOwnerUid === cleanUid ||
            (docUid && activeStaffUidSet.has(docUid)) ||
            (docStaffCode && staffCodeSet.has(docStaffCode));
          if (!isWorkspaceDoc) return;

          const totalNum = Number(
            data.adjustedTotal ?? data.total ?? data.grandTotal ?? 0,
          );
          const taxNum = Number(data.taxAmount ?? data.gctAmount ?? 0);
          const subtotalNum = Number(
            data.subtotal ?? Math.max(0, totalNum - taxNum),
          );
          const creditNoteAmount = Math.max(
            0,
            Number(data.creditNoteAmount ?? data.creditAmount ?? data.creditNote ?? 0) || 0,
          );
          const safeSubNetTotal = Number.isFinite(totalNum) ? totalNum : 0;
          const subDocType = String(data.documentType || data.type || '').trim().toLowerCase();
          const isCreditNote =
            subDocType === 'credit_note' ||
            (creditNoteAmount > 0 && safeSubNetTotal <= 0);
          const hasCreditNote = Boolean(
            data.hasCreditNote || creditNoteAmount > 0 || isCreditNote,
          );

          const rawImageUrls = Array.isArray(data.imageUrls)
            ? data.imageUrls.filter((u): u is string => typeof u === 'string' && u.startsWith('http'))
            : [];
          const directUrl =
            typeof data.imageUrl === 'string' && data.imageUrl.startsWith('http')
              ? data.imageUrl
              : rawImageUrls[0] || null;
          const storagePath =
            typeof data.storagePath === 'string' && data.storagePath.trim()
              ? data.storagePath.trim()
              : null;

          const rawItems = Array.isArray(data.items)
            ? data.items
            : Array.isArray(data.lineItems)
              ? data.lineItems
              : [];
          const items: InvoiceLineItem[] = rawItems.map(normalizeLineItem);

          const isStaff =
            data.scannedByRole === 'staff' || data.createdByRole === 'staff';
          const rawLabel = normalizeOptionalActorText(
            data.scannedByLabel ?? data.scannedBy,
          );
          const rawScannedByName = normalizeOptionalActorText(
            data.scannedByName ?? data.staffName,
          );
          const scannedByRole: 'staff' | 'admin' = isStaff ? 'staff' : 'admin';
          const scannedByActor = resolveInvoiceScannedByDisplay(
            {
              scannedByRole,
              scannedByCode: docStaffCode,
              scannedByLabel: rawLabel,
              scannedByName: rawScannedByName,
              scannedByActor: normalizeOptionalActorText(data.scannedByActor),
            },
            staffLabelByCode,
          );
          const scannedDate = formatDocDate(data.scannedAt || data.createdAt);
          const sortMs =
            toMillis(data.createdAt) ||
            toMillis(data.addedAt) ||
            toMillis(data.uploadedAt) ||
            toMillis(data.scannedAt) ||
            toMillis(data.updatedAt);

          invoicesWithOrder.push({
            sortMs,
            record: {
              id: docId,
              supplier: String(data.companyName || data.supplier || data.supplierName || 'Unknown Supplier'),
              supplierId: data.supplierId ? String(data.supplierId).trim() : null,
              invoiceNumber: normalizeInvoiceNumberDisplay(data.invoiceNumber),
              date: formatDocDate(data.invoiceDate || data.createdAt),
              dueDate: formatDocDate(data.dueDate),
              status: parseInvoiceStatus(data),
              subtotal: Number.isFinite(subtotalNum) ? subtotalNum : 0,
              originalTotal: Number.isFinite(Number(data.originalTotal))
                ? Number(data.originalTotal)
                : (Number.isFinite(totalNum) ? totalNum : 0) + creditNoteAmount,
              total: Number.isFinite(totalNum) ? totalNum : 0,
              taxAmount: Number.isFinite(taxNum) ? taxNum : 0,
              ...(data.taxLabel ? { taxLabel: String(data.taxLabel).trim() } : {}),
              ...(Number.isFinite(Number(data.taxRate)) && Number(data.taxRate) > 0
                ? { taxRate: Number(data.taxRate) }
                : {}),
              invoiceTaxMode:
                normalizeInvoiceTaxMode(data.invoiceTaxMode) ||
                resolveInvoiceTaxMode({
                  items,
                  subtotal: Number.isFinite(subtotalNum) ? subtotalNum : 0,
                  taxAmount: Number.isFinite(taxNum) ? taxNum : 0,
                  total: Number.isFinite(totalNum) ? totalNum : 0,
                }),
              currency: String(data.currency || defaultCurrency),
              ownerUid: String(data.ownerUid || data.uid || data.adminUid || '').trim() || null,
              imageUrl: directUrl,
              ...(rawImageUrls.length > 0 ? { imageUrls: rawImageUrls } : {}),
              storagePath,
              ...(data.hasLocalPhoto !== undefined
                ? { hasLocalPhoto: Boolean(data.hasLocalPhoto) }
                : {}),
              ...(data.imageSynced !== undefined
                ? { imageSynced: Boolean(data.imageSynced) }
                : {}),
              ...(data.isDuplicatedImageRef ? { isDuplicatedImageRef: true } : {}),
              ...(data.duplicatedFromInvoiceId
                ? { duplicatedFromInvoiceId: String(data.duplicatedFromInvoiceId).trim() }
                : {}),
              creditTerms: data.creditTerms ? String(data.creditTerms).trim() : undefined,
              scannedByActor,
              ...(docStaffCode ? { scannedByCode: docStaffCode } : {}),
              ...(rawLabel ? { scannedByLabel: rawLabel } : {}),
              ...(rawScannedByName ? { scannedByName: rawScannedByName } : {}),
              scannedByRole,
              scannedDate: scannedDate !== '—' ? scannedDate : '',
              createdAtMs: sortMs,
              postedToQuickBooks: Boolean(data.postedToQuickBooks),
              paymentConfirmationNumber: data.paymentConfirmationNumber
                ? String(data.paymentConfirmationNumber).trim()
                : null,
              isDuplicate: Boolean(data.isDuplicate),
              clientId: data.clientId ? String(data.clientId).trim() : null,
              isDeleted: Boolean(data.isDeleted ?? data.deleted),
              deletedAt: data.deletedAt ? String(data.deletedAt) : null,
              creditNoteAmount,
              creditAmount: creditNoteAmount,
              isCreditNote,
              hasCreditNote,
              markupPercent:
                data.markupPercent !== undefined &&
                  data.markupPercent !== null &&
                  Number.isFinite(Number(data.markupPercent))
                  ? Math.max(0, Number(data.markupPercent))
                  : null,
              priceHikeDismissed: Boolean(data.priceHikeDismissed),
              priceCheckDismissed: Boolean(data.priceCheckDismissed),
              duplicateDismissed: Boolean(data.duplicateDismissed || data.notDuplicate),
              ...(typeof data.imageRotation === 'number' && Number.isFinite(data.imageRotation)
                ? { imageRotation: ((Math.round(data.imageRotation / 90) * 90) % 360 + 360) % 360 }
                : {}),
              dismissedAlertKeys: extractDismissedAlertKeys(data),
              mergedFromSupplierId: data.mergedFromSupplierId
                ? String(data.mergedFromSupplierId).trim()
                : null,
              mergedFromSupplierName: data.mergedFromSupplierName
                ? String(data.mergedFromSupplierName).trim()
                : null,
              mergedFromSupplierKey: data.mergedFromSupplierKey
                ? String(data.mergedFromSupplierKey).trim()
                : null,
              _docPaths: recordKnownInvoiceDocPaths(docId, docPaths),
              items,
            },
          });
        });

        invoicesWithOrder.sort((a, b) => b.sortMs - a.sortMs);
        const hydratedInvoices = invoicesWithOrder.map((entry) => entry.record);
        const hydratedLineItems = hydratedInvoices.reduce(
          (sum, inv) => sum + inv.items.length,
          0,
        );
        console.info('[Perf] subscribeToStoreReceipts:emitMerged', {
          emitCount: snapshotEmitCount,
          hydrationMs: Number((performance.now() - tEmitStart).toFixed(2)),
          invoiceCount: hydratedInvoices.length,
          lineItemCount: hydratedLineItems,
          sourceCount: docsBySource.size,
        });
        onInvoices(hydratedInvoices, lastPrimaryDoc);
        onInvoices(hydratedInvoices, lastPrimaryDoc, primaryHasMore, primaryOwnerField);
      };

      const SUBSCRIPTION_INVOICE_LIMIT = 500;
      const queries: Array<{
        key: string;
        q: ReturnType<typeof query>;
        fallbackQ: ReturnType<typeof query>;
      }> = [
          {
            key: 'uid',
            q: query(
              collection(db, 'receipts'),
              where('uid', '==', cleanUid),
              orderBy('createdAt', 'desc'),
              orderBy('__name__', 'desc'),
              limit(SUBSCRIPTION_INVOICE_LIMIT),
            ),
            fallbackQ: query(
              collection(db, 'receipts'),
              where('uid', '==', cleanUid),
              orderBy('createdAt', 'desc'),
              limit(SUBSCRIPTION_INVOICE_LIMIT),
            ),
          },
        ];

      const staffUidList = Array.from(activeStaffUidSet).filter((u) => u !== cleanUid);
      for (let i = 0; i < staffUidList.length; i += 10) {
        const batch = staffUidList.slice(i, i + 10);
        queries.push({
          key: `staffUid_${i}`,
          q: query(
            collection(db, 'receipts'),
            where('uid', 'in', batch),
            orderBy('createdAt', 'desc'),
            limit(SUBSCRIPTION_INVOICE_LIMIT),
          ),
          fallbackQ: query(
            collection(db, 'receipts'),
            where('uid', 'in', batch),
            limit(SUBSCRIPTION_INVOICE_LIMIT),
          ),
        });
      }

      const staffCodeList = Array.from(staffCodeSet);
      for (let i = 0; i < staffCodeList.length; i += 10) {
        const batch = staffCodeList.slice(i, i + 10);
        queries.push({
          key: `staffCode_${i}`,
          q: query(
            collection(db, 'receipts'),
            where('scannedByCode', 'in', batch),
            orderBy('createdAt', 'desc'),
            limit(SUBSCRIPTION_INVOICE_LIMIT),
          ),
          fallbackQ: query(
            collection(db, 'receipts'),
            where('scannedByCode', 'in', batch),
            limit(SUBSCRIPTION_INVOICE_LIMIT),
          ),
        });
      }

      const fallbackUnsubs: Array<() => void> = [];
      let emitTimer: ReturnType<typeof setTimeout> | null = null;
      const scheduleEmit = () => {
        if (disposed) return;
        if (emitTimer) clearTimeout(emitTimer);
        emitTimer = setTimeout(() => {
          emitTimer = null;
          if (!disposed) emitMerged();
        }, 25);
      };

      let legacyFallbackAttached = false;
      const subscribeSource = (
        key: string,
        targetQ: ReturnType<typeof query>,
        fallbackQ?: ReturnType<typeof query>,
        isOrdered = true,
      ) =>
        onSnapshot(
          targetQ,
          (snap) => {
            if (disposed) return;
            const map = new Map<string, Record<string, unknown>>();
            snap.forEach((d) => {
              const raw = (d.data() || {}) as Record<string, unknown>;
              if (isExcludedReceiptRecord(raw)) return;
              logSampleReceiptFieldSizes(d.id, raw);
              void offloadEmbeddedBase64IfNeeded(d.id, cleanUid, raw);
              const stripped = stripHeavyFieldsFromReceipt(raw);
              stripped.__refPath = d.ref.path;
              registerReceiptDocPath(d.id, raw, d.ref.path);
              map.set(d.id, stripped);
            });
            docsBySource.set(key, map);
              if (key === 'uid') {
                if (isOrdered) {
                  lastPrimaryDoc =
                    snap.docs.length > 0
                      ? (snap.docs[snap.docs.length - 1] as QueryDocumentSnapshot)
                      : null;
                }
                if (snap.size > 0 || primaryOwnerField === 'uid') {
                  primaryOwnerField = 'uid';
                  primaryHasMore = snap.size >= SUBSCRIPTION_INVOICE_LIMIT;
                }
              } else if (
                (key === 'ownerUid' || key === 'userId' || key === 'adminUid') &&
                snap.size > 0 &&
                (docsBySource.get('uid')?.size ?? 0) === 0
              ) {
                primaryOwnerField = key;
                if (isOrdered) {
                  lastPrimaryDoc = snap.docs[snap.docs.length - 1] as QueryDocumentSnapshot;
                }
                primaryHasMore = snap.size >= SUBSCRIPTION_INVOICE_LIMIT;
              }
              if (key === 'uid' && map.size === 0 && !legacyFallbackAttached) {
                legacyFallbackAttached = true;
                const legacyFields: ReceiptOwnerField[] = [
                  'ownerUid',
                  'userId',
                  'adminUid',
                ];
                for (const field of legacyFields) {
                  fallbackUnsubs.push(
                    subscribeSource(
                      field,
                      query(
                        collection(db, 'receipts'),
                        where(field, '==', cleanUid),
                        orderBy('createdAt', 'desc'),
                        limit(SUBSCRIPTION_INVOICE_LIMIT),
                      ),
                      query(
                        collection(db, 'receipts'),
                        where(field, '==', cleanUid),
                        limit(SUBSCRIPTION_INVOICE_LIMIT),
                      ),
                    ),
                  );
                }
  }
  scheduleEmit();
},
  (err) => {
  if (disposed) return;
  if (fallbackQ) {
    const fallbackUnsub = subscribeSource(key, fallbackQ, undefined, false);
    fallbackUnsubs.push(fallbackUnsub);
    return;
  }
  docsBySource.set(key, new Map());
  scheduleEmit();
  if (onError) {
    onError(err);
  }
  },
    );

const unsubs = queries.map(({ key, q, fallbackQ }) =>
  subscribeSource(key, q, fallbackQ),
);

const unsubDeletedInvoicesSettings = onSnapshot(
  doc(db, 'userSettings', cleanUid),
  (snap) => {
    if (disposed || !snap.exists()) return;
    const rawIds = (snap.data() as Record<string, unknown>)?.deletedInvoiceIds;
    if (!Array.isArray(rawIds)) return;
    let added = false;
    for (const rawId of rawIds) {
      const clean = String(rawId || '').trim();
      if (clean && !deletedInvoiceIdsSet.has(clean)) {
        markInvoiceDeletedLocally(clean);
        added = true;
      }
    }
    if (added) {
      scheduleEmit();
    }
  },
  () => {
    // Ignore transient listener errors
  },
);

return () => {
  disposed = true;
  if (emitTimer) clearTimeout(emitTimer);
  unsubs.forEach((unsub) => unsub());
  fallbackUnsubs.forEach((unsub) => unsub());
  unsubDeletedInvoicesSettings();
};
}

export function subscribeToStoreSuppliers(
  uid: string,
  onUpdate: (payload: {
    suppliers: SupplierProfileRecord[];
    deletedSuppliers: string[];
  }) => void,
): () => void {
  const cleanUid = String(uid || '').trim();
  if (!cleanUid) {
    return () => { };
  }

  return onSnapshot(
    collection(db, 'users', cleanUid, 'suppliers'),
    (snap) => {
      const deletedSet = new Set<string>();
      const byNameKey = new Map<
        string,
        SupplierProfileRecord & { _updatedMs: number }
      >();
      let hasCloudDeletedDoc = false;

      snap.forEach((d) => {
        const data = (d.data() || {}) as Record<string, unknown>;
        if (d.id === '__deleted_suppliers__') {
          hasCloudDeletedDoc = true;
          const lists = [data.keys, data.deletedSuppliers, data.hiddenSuppliers];
          for (const rawList of lists) {
            if (!Array.isArray(rawList)) continue;
            for (const entry of rawList) {
              const k = normalizeSupplierLookupKey(String(entry || ''));
              if (k) deletedSet.add(k);
            }
          }
          return;
        }
        if (d.id === 'paused_restock' || d.id === '__dismissed_price_hikes__') {
          return;
        }
        const name = String(data.name || '').trim();
        if (!name) return;
        const key = normalizeSupplierLookupKey(name);
        if (!key) return;
        const rawUpdated = data.updatedAt as
          | { toMillis?: () => number; seconds?: number }
          | number
          | string
          | undefined;
        const updatedMs =
          rawUpdated && typeof (rawUpdated as { toMillis?: () => number }).toMillis === 'function'
            ? (rawUpdated as { toMillis: () => number }).toMillis()
            : rawUpdated && typeof (rawUpdated as { seconds?: number }).seconds === 'number'
              ? (rawUpdated as { seconds: number }).seconds * 1000
              : Number(new Date((rawUpdated as string | number) || 0).getTime()) || 0;

        const rawAcctNum = String(data.accountNumber || '').trim();
        const rawAcctCode = String(data.accountCode || data.code || '').trim();
        const resolvedAcct =
          rawAcctNum ||
          (rawAcctCode && rawAcctCode.toUpperCase() !== 'AUTO' ? rawAcctCode : '');
        const mapped: SupplierProfileRecord & { _updatedMs: number } = {
          id: d.id,
          name,
          category: String(data.category || ''),
          phone: String(data.phone || ''),
          whatsapp: String(data.whatsapp || ''),
          accountCode: resolvedAcct,
          ...(resolvedAcct ? { accountNumber: resolvedAcct } : {}),
          creditTerms: String(data.creditTerms || ''),
          notes: String(data.notes || ''),
          logoUrl: String(data.logoUrl || data.avatarUrl || ''),
          colorCode: String(data.colorCode || data.logoColor || ''),
          aliases: Array.isArray(data.aliases)
            ? Array.from(
              new Set(
                data.aliases
                  .map((a) => normalizeSupplierLookupKey(String(a || '')))
                  .filter(Boolean),
              ),
            )
            : [],
          skuAliases:
            data.skuAliases && typeof data.skuAliases === 'object'
              ? (data.skuAliases as Record<string, string>)
              : {},
          _updatedMs: updatedMs,
        };

        const existing = byNameKey.get(key);
        if (!existing) {
          byNameKey.set(key, mapped);
        } else {
          const preferNew =
            mapped._updatedMs > existing._updatedMs ||
            (existing.id.startsWith('sup-auto-') && !mapped.id.startsWith('sup-auto-'));
          const primary = preferNew ? mapped : existing;
          const secondary = preferNew ? existing : mapped;
          byNameKey.set(key, {
            ...secondary,
            ...primary,
            creditTerms: primary.creditTerms || secondary.creditTerms || '',
            phone: primary.phone || secondary.phone || '',
            whatsapp: primary.whatsapp || secondary.whatsapp || '',
            category: primary.category || secondary.category || '',
            accountCode: primary.accountCode || secondary.accountCode || '',
            notes: primary.notes || secondary.notes || '',
            logoUrl: primary.logoUrl || secondary.logoUrl || '',
            colorCode: primary.colorCode || secondary.colorCode || '',
            aliases: Array.from(
              new Set([...(secondary.aliases || []), ...(primary.aliases || [])]),
            ),
          });
        }
      });

      if (!hasCloudDeletedDoc) {
        try {
          const localDeletedRaw = localStorage.getItem('bim_deleted_suppliers_v1');
          if (localDeletedRaw) {
            const parsed = JSON.parse(localDeletedRaw);
            if (Array.isArray(parsed)) {
              for (const entry of parsed) {
                const k = normalizeSupplierLookupKey(String(entry || ''));
                if (k) deletedSet.add(k);
              }
            }
          }
        } catch {
          // Ignore storage errors
        }
      }

      const suppliers = Array.from(byNameKey.values())
        .filter((sup) => {
          const key = normalizeSupplierLookupKey(sup.name);
          return key && !deletedSet.has(key);
        })
        .map(({ _updatedMs: _ignored, ...rest }) => rest);

      const deletedSuppliers = Array.from(deletedSet);
      try {
        localStorage.setItem(
          'bim_deleted_suppliers_v1',
          JSON.stringify(deletedSuppliers),
        );
      } catch {
        // Ignore storage errors
      }

      onUpdate({ suppliers, deletedSuppliers });
    },
    () => {
      // Ignore transient listener errors; initial fetch already populated suppliers
    },
  );
}

export function subscribeToDeletedSuppliers(
  uid: string,
  onUpdate: (
    deletedSuppliers: string[],
    deletedSupplierMeta: Record<string, DeletedSupplierMeta>,
  ) => void,
): () => void {
  const safeUid = String(uid || '').trim();
  if (!safeUid) {
    return () => { };
  }

  let deletedDocKeys: string[] = [];
  let deletedDocMeta: Record<string, DeletedSupplierMeta> = {};
  let settingsDocKeys: string[] = [];
  let hasServerDeletedDoc = false;
  let hasServerSettingsDoc = false;

  const extractKeys = (data: Record<string, unknown> | undefined): string[] => {
    if (!data) return [];
    const set = new Set<string>();
    for (const field of ['keys', 'deletedSuppliers', 'hiddenSuppliers']) {
      const arr = data[field];
      if (!Array.isArray(arr)) continue;
      for (const entry of arr) {
        const k = normalizeSupplierLookupKey(String(entry || ''));
        if (k) set.add(k);
      }
    }
    return Array.from(set);
  };

  const extractMeta = (
    data: Record<string, unknown> | undefined,
  ): Record<string, DeletedSupplierMeta> => {
    const out: Record<string, DeletedSupplierMeta> = {};
    if (!data || !data.supplierMeta || typeof data.supplierMeta !== 'object') {
      return out;
    }
    for (const [rawKey, rawMeta] of Object.entries(
      data.supplierMeta as Record<string, unknown>,
    )) {
      const cleanMetaKey = normalizeSupplierLookupKey(rawKey);
      if (!cleanMetaKey || !rawMeta || typeof rawMeta !== 'object') continue;
      const m = rawMeta as Record<string, unknown>;
      const metaName = String(m.name || '').trim();
      if (!metaName) continue;
      out[cleanMetaKey] = {
        name: metaName,
        originalId: String(m.originalId || '').trim() || undefined,
        accountNumber:
          String(m.accountNumber || m.accountCode || '').trim() || undefined,
        creditTerms: String(m.creditTerms || '').trim() || undefined,
        category: String(m.category || '').trim() || undefined,
      };
    }
    return out;
  };

  const emitAuthoritative = () => {
    const authoritative = Array.from(
      new Set([
        ...deletedDocKeys,
        ...settingsDocKeys,
        ...Array.from(pendingDeletedSupplierKeys),
      ]),
    );
    const mergedMeta: Record<string, DeletedSupplierMeta> = {
      ...deletedDocMeta,
    };
    pendingDeletedSupplierMeta.forEach((metaVal, metaKey) => {
      if (!mergedMeta[metaKey]) {
        mergedMeta[metaKey] = metaVal;
      }
    });
    if (
      hasServerDeletedDoc ||
      hasServerSettingsDoc ||
      pendingDeletedSupplierKeys.size > 0
    ) {
      try {
        localStorage.setItem(
          'bim_deleted_suppliers_v1',
          JSON.stringify(authoritative),
        );
      } catch {
        // Ignore storage errors
      }
    }
    onUpdate(authoritative, mergedMeta);
  };

  activeDeletedSupplierEmitters.add(emitAuthoritative);

  const unsubDeletedDoc = onSnapshot(
    doc(db, 'users', safeUid, 'suppliers', '__deleted_suppliers__'),
    (snap) => {
      if (!snap.metadata.fromCache) {
        hasServerDeletedDoc = true;
      }
      const rawData = snap.exists()
        ? (snap.data() as Record<string, unknown>)
        : undefined;
      deletedDocKeys = extractKeys(rawData);
      deletedDocMeta = extractMeta(rawData);
      emitAuthoritative();
    },
    () => {
      // Ignore transient listener errors
    },
  );

  const unsubSettingsDoc = onSnapshot(
    doc(db, 'userSettings', safeUid),
    (snap) => {
      if (!snap.metadata.fromCache) {
        hasServerSettingsDoc = true;
      }
      settingsDocKeys = snap.exists()
        ? extractKeys(snap.data() as Record<string, unknown>)
        : [];
      emitAuthoritative();
    },
    () => {
      // Ignore transient listener errors
    },
  );

  return () => {
    activeDeletedSupplierEmitters.delete(emitAuthoritative);
    unsubDeletedDoc();
    unsubSettingsDoc();
  };
}

export async function updateInvoicePaidStatus(
  invoiceId: string,
  paid: boolean,
  paymentConfirmationNumber?: string | null,
  ownerUid?: string,
  docPaths?: string[],
): Promise<void> {
  const cleanId = String(invoiceId || '').trim();
  if (!cleanId) return;
  const cleanConfirmation = normalizePaymentRef(paymentConfirmationNumber) || '';
  if (paid && !cleanConfirmation) {
    throw new Error('Payment confirmation number is required.');
  }

  const candidatePaths = buildInvoiceCandidatePaths(cleanId, ownerUid, docPaths);
  const patch = {
    isPaid: paid,
    paid,
    status: paid ? 'paid' : 'VERIFIED',
    paidAt: paid ? serverTimestamp() : null,
    updatedAt: serverTimestamp(),
    paymentConfirmationNumber: paid ? cleanConfirmation : null,
    paymentRef: paid ? cleanConfirmation : null,
  };

  const primaryRef = doc(db, 'receipts', cleanId);
  const existingSnap = await getDoc(primaryRef).catch(() => null);
  const prevRaw =
    existingSnap && existingSnap.exists()
      ? (existingSnap.data() as Record<string, unknown>)
      : null;

  const updateResults = await Promise.allSettled(
    candidatePaths.map(async (p) => {
      const segments = p.split('/').filter(Boolean);
      if (segments.length % 2 !== 0) {
        throw new Error(`Invalid path: ${p}`);
      }
      const refDoc = doc(db, segments[0], ...segments.slice(1));
      await updateDoc(refDoc, patch);
    }),
  );

  // [TEMP DEBUG] Log per-path rejection details for paid-status troubleshooting
  const rejectedDetails = updateResults
    .map((r, idx) => {
      if (r.status !== 'rejected') return null;
      const err = r.reason as { code?: string; message?: string };
      return {
        path: candidatePaths[idx],
        code: err?.code || 'unknown',
        message: err?.message || String(r.reason),
      };
    })
    .filter(Boolean);
  if (rejectedDetails.length > 0) {
    console.error('[DEBUG updateInvoicePaidStatus] rejected paths', {
      invoiceId: cleanId,
      ownerUid: ownerUid || null,
      candidatePaths,
      payloadKeys: Object.keys(patch),
      rejectedDetails,
    });
  }

  // Surface permission-denied (or non-not-found) failures even if another
  // candidate path succeeded so optimistic UI state does not diverge from Firestore.
  const hardFailure = updateResults.find((r): r is PromiseRejectedResult => {
    if (r.status !== 'rejected') return false;
    const code = String((r.reason as { code?: string })?.code || '');
    return code !== 'not-found' && code !== 'firestore/not-found';
  });
  if (hardFailure) {
    throw hardFailure.reason;
  }

  const anyUpdated = updateResults.some((r) => r.status === 'fulfilled');
  if (!anyUpdated) {
    const firstRejected = updateResults.find(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );
    throw firstRejected?.reason ?? new Error('Invoice document not found.');
  }

  const resolvedUid = String(
    ownerUid ||
    prevRaw?.uid ||
    prevRaw?.ownerUid ||
    prevRaw?.userId ||
    prevRaw?.adminUid ||
    '',
  ).trim();
  if (resolvedUid && prevRaw) {
    void applyStoreStatsDelta(resolvedUid, prevRaw, {
      ...prevRaw,
      ...patch,
    }).catch(() => { });
  }
}

export async function updateInvoiceQuickBooksPosted(
  invoiceId: string,
  posted: boolean,
): Promise<void> {
  await updateDoc(doc(db, 'receipts', invoiceId), {
    postedToQuickBooks: posted,
    updatedAt: serverTimestamp(),
  });
}

export async function dismissInvoicePriceAlert(
  invoiceId: string,
  alertType: 'priceHike' | 'priceCheck',
): Promise<void> {
  const cleanId = String(invoiceId || '').trim();
  if (!cleanId) return;
  await updateDoc(doc(db, 'receipts', cleanId), {
    ...(alertType === 'priceHike'
      ? { priceHikeDismissed: true, priceHikeDismissedAt: serverTimestamp() }
      : { priceCheckDismissed: true, priceCheckDismissedAt: serverTimestamp() }),
    updatedAt: serverTimestamp(),
  });
}

export async function dismissDuplicateInvoiceFlag(
  invoiceId: string,
  ownerUid?: string,
  docPaths?: string[],
): Promise<void> {
  const cleanId = String(invoiceId || '').trim();
  if (!cleanId) return;
  const candidatePaths = buildInvoiceCandidatePaths(cleanId, ownerUid, docPaths);
  const patch = {
    duplicateDismissed: true,
    isDuplicate: false,
    updatedAt: serverTimestamp(),
  };

  const updateResults = await Promise.allSettled(
    candidatePaths.map(async (p) => {
      const segments = p.split('/').filter(Boolean);
      if (segments.length % 2 !== 0) {
        throw new Error(`Invalid path: ${p}`);
      }
      const refDoc = doc(db, segments[0], ...segments.slice(1));
      await updateDoc(refDoc, patch);
    }),
  );

  // [TEMP DEBUG] Log per-path rejection details for paid-status troubleshooting
  const rejectedDetails = updateResults
    .map((r, idx) => {
      if (r.status !== 'rejected') return null;
      const err = r.reason as { code?: string; message?: string };
      return {
        path: candidatePaths[idx],
        code: err?.code || 'unknown',
        message: err?.message || String(r.reason),
      };
    })
    .filter(Boolean);
  if (rejectedDetails.length > 0) {
    console.error('[DEBUG updateInvoicePaidStatus] rejected paths', {
      invoiceId: cleanId,
      ownerUid: ownerUid || null,
      candidatePaths,
      payloadKeys: Object.keys(patch),
      rejectedDetails,
    });
  }

  // Surface permission-denied (or non-not-found) failures even if another
  // candidate path succeeded so optimistic UI state does not diverge from Firestore.
  const hardFailure = updateResults.find((r): r is PromiseRejectedResult => {
    if (r.status !== 'rejected') return false;
    const code = String((r.reason as { code?: string })?.code || '');
    return code !== 'not-found' && code !== 'firestore/not-found';
  });
  if (hardFailure) {
    throw hardFailure.reason;
  }

  const anyUpdated = updateResults.some((r) => r.status === 'fulfilled');
  if (!anyUpdated) {
    const firstRejected = updateResults.find(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );
    throw firstRejected?.reason ?? new Error('Invoice document not found.');
  }
}

export async function updateInvoiceImageRotation(
  invoiceId: string,
  rotation: number,
  ownerUid?: string | null,
  docPaths?: string[],
): Promise<void> {
  const cleanId = String(invoiceId || '').trim();
  if (!cleanId) return;
  const normalizedRotation = ((Math.round(rotation / 90) * 90) % 360 + 360) % 360;
  const candidatePaths = buildInvoiceCandidatePaths(
    cleanId,
    ownerUid || undefined,
    docPaths,
  );
  const patch = {
    imageRotation: normalizedRotation,
    updatedAt: serverTimestamp(),
  };

  const updateResults = await Promise.allSettled(
    candidatePaths.map(async (p) => {
      const segments = p.split('/').filter(Boolean);
      if (segments.length % 2 !== 0) {
        throw new Error(`Invalid path: ${p}`);
      }
      const refDoc = doc(db, segments[0], ...segments.slice(1));
      await updateDoc(refDoc, patch);
    }),
  );

  // [TEMP DEBUG] Log per-path rejection details for paid-status troubleshooting
  const rejectedDetails = updateResults
    .map((r, idx) => {
      if (r.status !== 'rejected') return null;
      const err = r.reason as { code?: string; message?: string };
      return {
        path: candidatePaths[idx],
        code: err?.code || 'unknown',
        message: err?.message || String(r.reason),
      };
    })
    .filter(Boolean);
  if (rejectedDetails.length > 0) {
    console.error('[DEBUG updateInvoicePaidStatus] rejected paths', {
      invoiceId: cleanId,
      ownerUid: ownerUid || null,
      candidatePaths,
      payloadKeys: Object.keys(patch),
      rejectedDetails,
    });
  }

  // Surface permission-denied (or non-not-found) failures even if another
  // candidate path succeeded so optimistic UI state does not diverge from Firestore.
  const hardFailure = updateResults.find((r): r is PromiseRejectedResult => {
    if (r.status !== 'rejected') return false;
    const code = String((r.reason as { code?: string })?.code || '');
    return code !== 'not-found' && code !== 'firestore/not-found';
  });
  if (hardFailure) {
    throw hardFailure.reason;
  }

  const anyUpdated = updateResults.some((r) => r.status === 'fulfilled');
  if (!anyUpdated) {
    const firstRejected = updateResults.find(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );
    throw firstRejected?.reason ?? new Error('Invoice document not found.');
  }
}

export async function updateInvoiceRecord(
  invoiceId: string,
  payload: UpdateInvoicePayload,
): Promise<void> {
  const isImmediateTerms = isImmediatePaymentTerms(payload.creditTerms);
  const isPaid = payload.status === 'paid' || isImmediateTerms;
  const cleanConfirmation = normalizePaymentRef(payload.paymentConfirmationNumber) || '';
  if (isPaid && !isImmediateTerms && !cleanConfirmation) {
    throw new Error('Payment confirmation number is required.');
  }
  const serializedItems = payload.items.map((item) => {
    const cleanSku = String(item.itemCode ?? item.sku ?? '').trim();
    return {
      name: item.nameEn.trim(),
      nameEn: item.nameEn.trim(),
      nameZh: (item.nameZh || item.nameEn).trim(),
      quantity: (() => {
        const q = Number(item.quantity);
        return Number.isFinite(q) && q >= 0 ? q : 1;
      })(),
      unitPrice: Number(item.unitPrice) || 0,
      totalPrice: Number(item.totalPrice) || 0,
      price: Number(item.totalPrice) || 0,
      ...(cleanSku ? { itemCode: cleanSku, sku: cleanSku } : {}),
      ...(item.uom ? { uom: item.uom } : {}),
      ...(item.gctAmount !== undefined && item.gctAmount !== null
        ? { gctAmount: Number(item.gctAmount) || 0 }
        : {}),
      ...(normalizeLineItemTaxMode(item.taxMode)
        ? { taxMode: normalizeLineItemTaxMode(item.taxMode) }
        : {}),
      ...(item.isPromotional ? { isPromotional: true } : {}),
      ...(item.isSample ? { isSample: true } : {}),
      ...(item.isCasePackPricing
        ? {
          isCasePackPricing: true,
          casePackMultiplier: item.casePackMultiplier ?? null,
        }
        : {}),
    };
  });

  const creditNoteAmount = Math.max(0, Number(payload.creditNoteAmount ?? 0) || 0);
  const adjustedOriginalTotal = Number(
    (Number(payload.originalTotal ?? payload.total) || 0).toFixed(2),
  );
  const netTotal = Number(
    Math.max(0, adjustedOriginalTotal - creditNoteAmount).toFixed(2),
  );

  const receiptRef = doc(db, 'receipts', invoiceId);
  const existingSnap = await getDoc(receiptRef).catch(() => null);
  const prevRaw = existingSnap?.exists()
    ? (existingSnap.data() as Record<string, unknown>)
    : null;

  const cleanAccountNumber =
    payload.accountNumber !== undefined
      ? String(payload.accountNumber || '').trim()
      : undefined;

  const updatePatch = {
    isDuplicate: false,
    companyName: payload.supplier.trim(),
    supplier: payload.supplier.trim(),
    supplierName: payload.supplier.trim(),
    ...(cleanAccountNumber !== undefined
      ? { accountNumber: cleanAccountNumber }
      : {}),
    invoiceNumber: payload.invoiceNumber.trim(),
    invoiceDate: payload.date.trim(),
    ...(payload.creditTerms !== undefined
      ? { creditTerms: payload.creditTerms.trim() }
      : {}),
    ...(payload.creditTerms !== undefined || payload.dueDate !== undefined
      ? { dueDate: payload.dueDate ? payload.dueDate.trim() : null }
      : {}),
    isPaid,
    paid: isPaid,
    status: isPaid ? 'paid' : 'VERIFIED',
    paidAt: isPaid ? serverTimestamp() : null,
    paymentConfirmationNumber: isPaid ? cleanConfirmation : null,
    paymentRef: isPaid ? cleanConfirmation : null,
    items: serializedItems,
    lineItems: deleteField(),
    subtotal: Number(payload.subtotal) || 0,
    taxAmount: Number(payload.taxAmount) || 0,
    tax: deleteField(),
    ...(payload.taxLabel ? { taxLabel: String(payload.taxLabel).trim() } : {}),
    ...(typeof payload.taxRate === 'number' && payload.taxRate > 0
      ? { taxRate: payload.taxRate }
      : {}),
    invoiceTaxMode:
      normalizeInvoiceTaxMode(payload.invoiceTaxMode) ||
      normalizeInvoiceTaxMode(prevRaw?.invoiceTaxMode) ||
      resolveInvoiceTaxMode({
        items: serializedItems,
        subtotal: Number(payload.subtotal) || 0,
        taxAmount: Number(payload.taxAmount) || 0,
        total: netTotal,
      }),
    originalTotal: adjustedOriginalTotal,
    creditNoteAmount,
    creditAmount: creditNoteAmount,
    creditNote: creditNoteAmount,
    isCreditNote:
      String(prevRaw?.documentType || prevRaw?.type || '').trim().toLowerCase() ===
      'credit_note' ||
      (creditNoteAmount > 0 && netTotal <= 0),
    hasCreditNote:
      creditNoteAmount > 0 ||
      String(prevRaw?.documentType || prevRaw?.type || '').trim().toLowerCase() ===
      'credit_note',
    total: netTotal,
    adjustedTotal: netTotal,
    markupPercent:
      payload.markupPercent !== undefined &&
        payload.markupPercent !== null &&
        Number.isFinite(Number(payload.markupPercent))
        ? Math.max(0, Number(payload.markupPercent))
        : deleteField(),
    ...(payload.extractionValidation
      ? (() => {
        const cleanVal = sanitizeExtractionValidation(
          payload.extractionValidation,
        );
        return cleanVal ? { extractionValidation: cleanVal } : {};
      })()
      : {}),
    updatedByUid: auth.currentUser?.uid || '',
    actorRole: 'admin',
    updatedAt: serverTimestamp(),
  };

  await updateDoc(receiptRef, updatePatch);

  const resolvedUid = String(
    prevRaw?.uid ||
    prevRaw?.ownerUid ||
    prevRaw?.userId ||
    prevRaw?.adminUid ||
    '',
  ).trim();
  if (resolvedUid) {
    void updateDoc(
      doc(db, 'users', resolvedUid, 'invoices', invoiceId),
      updatePatch,
    ).catch(() => { });
  }
  if (resolvedUid && prevRaw) {
    const nextMarkup =
      payload.markupPercent !== undefined &&
        payload.markupPercent !== null &&
        Number.isFinite(Number(payload.markupPercent))
        ? Math.max(0, Number(payload.markupPercent))
        : null;
    void applyStoreStatsDelta(
      resolvedUid,
      prevRaw,
      {
        ...prevRaw,
        ...updatePatch,
        markupPercent: nextMarkup,
      },
      payload.defaultMinMarkupPercent,
    ).catch(() => { });
  }
  if (resolvedUid && cleanAccountNumber && payload.supplier.trim()) {
    void (async () => {
      try {
        const snap = await getDocs(collection(db, 'users', resolvedUid, 'suppliers'));
        const candidates: Array<{
          id: string;
          name: string;
          aliases: string[];
          accountNumber: string;
          accountCode: string;
        }> = [];
        snap.forEach((d) => {
          if (
            d.id === 'paused_restock' ||
            d.id === '__dismissed_price_hikes__' ||
            d.id === '__deleted_suppliers__'
          ) {
            return;
          }
          const raw = d.data() || {};
          const supName = String(raw.name || '').trim();
          if (!supName) return;
          candidates.push({
            id: d.id,
            name: supName,
            aliases: Array.isArray(raw.aliases) ? raw.aliases.map(String) : [],
            accountNumber: String(raw.accountNumber || '').trim(),
            accountCode: String(raw.accountCode || '').trim(),
          });
        });
        const matched = matchSupplierProfileByName(payload.supplier.trim(), candidates);
        if (matched && !getSavedSupplierAccountNumber(matched)) {
          await setDoc(
            doc(db, 'users', resolvedUid, 'suppliers', matched.id),
            {
              accountNumber: cleanAccountNumber,
              accountCode: cleanAccountNumber,
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
        }
      } catch {
        // non-blocking supplier accountNumber backfill
      }
    })();
  }
}

export function resolveStoreNameFromProfile(
  settingsData?: Record<string, unknown> | null,
  userData?: Record<string, unknown> | null,
  displayName?: string | null,
): string {
  const candidates = [
    settingsData?.businessName,
    settingsData?.storeName,
    settingsData?.companyName,
    settingsData?.shopName,
    userData?.businessName,
    userData?.storeName,
    userData?.companyName,
    userData?.shopName,
    displayName,
  ];
  for (const val of candidates) {
    const clean = String(val ?? '').trim();
    if (clean) return clean;
  }
  return '';
}

export async function saveStoreSettings(uid: string, settings: StoreSettings) {
  const authUid = auth.currentUser?.uid || '';
  const requestedUid = String(uid || '').trim();
  if (!authUid) {
    throw new Error('Authenticated user ID is required to save settings.');
  }
  if (requestedUid && requestedUid !== authUid) {
    throw new Error('Authenticated user ID mismatch when saving settings.');
  }
  const targetUid = authUid;

  const cleanBusinessName = String(settings.businessName || '').trim();
  const parsedTaxRate = Number(settings.defaultTaxRate);
  const numericTaxRate =
    Number.isFinite(parsedTaxRate) && parsedTaxRate >= 0 && parsedTaxRate <= 100
      ? parsedTaxRate
      : 15;
  const normalizedReminders = normalizeReminderSettings(
    settings.reminderSettings !== undefined
      ? settings.reminderSettings
      : readCachedReminderSettings(targetUid) ?? undefined,
  );
  writeCachedReminderSettings(targetUid, normalizedReminders);

  const payload: Record<string, unknown> = {
    ...(cleanBusinessName ? { businessName: cleanBusinessName } : {}),
    businessEmail: String(settings.businessEmail || '').trim(),
    currency: String(settings.currency || 'JMD').trim(),
    defaultTaxRate: numericTaxRate,
    language: String(settings.language || 'en').trim(),
    reminderSettings: normalizedReminders,
    updatedAt: serverTimestamp(),
  };

  const settingsPath = `userSettings/${targetUid}`;
  const settingsRef = doc(db, 'userSettings', targetUid);
  const writeSettingsPayload = async (docPayload: Record<string, unknown>) => {
    const existingSettingsSnap = await getDoc(settingsRef);
    if (existingSettingsSnap.exists()) {
      await updateDoc(settingsRef, docPayload);
    } else {
      await setDoc(
        settingsRef,
        {
          ...docPayload,
          createdAt: serverTimestamp(),
        },
        { merge: true },
      );
    }
  };
  try {
    try {
      await writeSettingsPayload(payload);
    } catch (innerErr) {
      const code = String((innerErr as { code?: string })?.code || '');
      if (code.includes('permission-denied')) {
        const { reminderSettings: _omit, ...fallbackPayload } = payload;
        void _omit;
        await writeSettingsPayload(fallbackPayload);
      } else {
        throw innerErr;
      }
    }
  } catch (err) {
    const e = err as { code?: string; message?: string };
    console.error('[SaveSettingsDiag]', {
      path: settingsPath,
      payload,
      code: e?.code,
      message: e?.message ?? String(err),
    });
    throw err;
  }

  if (cleanBusinessName) {
    const userPath = `users/${targetUid}`;
    const userRef = doc(db, 'users', targetUid);
    const userNamePatch = {
      businessName: cleanBusinessName,
      storeName: cleanBusinessName,
      updatedAt: serverTimestamp(),
    };
    void (async () => {
      try {
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          await updateDoc(userRef, userNamePatch);
        } else {
          await setDoc(userRef, userNamePatch, { merge: true });
        }
      } catch (err) {
        const e = err as { code?: string; message?: string };
        console.warn('[SaveSettingsDiag] Non-blocking users storeName sync warning:', {
          path: userPath,
          code: e?.code,
          message: e?.message ?? String(err),
        });
      }
    })();
  }
}

function generateStaffCode(): string {
  const randomValues = new Uint32Array(6);
  globalThis.crypto.getRandomValues(randomValues);
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += CODE_ALPHABET[randomValues[i] % CODE_ALPHABET.length];
  }
  return `BIM-${suffix}`;
}

export async function createStaffCode(
  uid: string,
  label: string,
): Promise<StaffCodeRecord> {
  const code = generateStaffCode();
  const cleanLabel = label.trim();
  const batch = writeBatch(db);

  batch.set(doc(db, 'users', uid, 'staffCodes', code), {
    code,
    status: 'active',
    label: cleanLabel || null,
    claimedByDeviceId: null,
    claimedByUid: null,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'staffCodes', code), {
    adminUid: uid,
    codeId: code,
    active: true,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'staffCodeIndex', code), {
    code,
    adminUid: uid,
    status: 'active',
    updatedAt: serverTimestamp(),
  });

  await batch.commit();

  return {
    id: code,
    code,
    status: 'active',
    label: cleanLabel || undefined,
    claimedByDeviceId: null,
    claimedByUid: null,
  };
}

export async function revokeStaffCode(uid: string, code: string) {
  const cleanUid = String(uid || '').trim();
  const cleanCode = String(code || '').trim().toUpperCase();
  if (!cleanUid || !cleanCode) {
    throw new Error('Missing owner UID or staff code.');
  }

  const runTaggedStep = async <T>(stepLabel: string, fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (err: unknown) {
      const errObj = err as { code?: unknown; message?: unknown } | null;
      const errCode = String(errObj?.code || 'unknown');
      const errMsg = String(errObj?.message || err || 'Unknown error');
      console.error('[RevokeStaffCode] Step failed:', {
        step: stepLabel,
        code: errCode,
        message: errMsg,
      });
      const cleanErr = new Error('Could not revoke staff access code. Please try again.');
      (cleanErr as Error & { code?: string }).code = errCode;
      throw cleanErr;
    }
  };

  const adminRef = doc(db, 'users', cleanUid);
  const codeRef = doc(db, 'users', cleanUid, 'staffCodes', cleanCode);
  const topCodeRef = doc(db, 'staffCodes', cleanCode);
  const indexCodeRef = doc(db, 'staffCodeIndex', cleanCode);

  const codeSnap = await runTaggedStep('read users/staffCodes', () =>
    getDoc(codeRef),
  );
  const codeData = codeSnap.exists() ? codeSnap.data() || {} : {};
  const claimedDeviceId = String(codeData.claimedByDeviceId || '').trim();
  const boundStaffUid = String(
    codeData.boundStaffUid || codeData.claimedByUid || '',
  ).trim();

  let deviceStaffUid = boundStaffUid;
  const deviceRef = claimedDeviceId
    ? doc(db, 'users', cleanUid, 'devices', claimedDeviceId)
    : null;
  if (deviceRef && !deviceStaffUid) {
    const deviceSnap = await runTaggedStep('read devices', () =>
      getDoc(deviceRef),
    );
    if (deviceSnap.exists()) {
      const d = deviceSnap.data() || {};
      deviceStaffUid = String(d.staffAuthUid || d.staffUid || '').trim();
    }
  }

  if (deviceRef) {
    await runTaggedStep('devices', () => deleteDoc(deviceRef));
  }

  const uidsToRemove = Array.from(
    new Set([boundStaffUid, deviceStaffUid].filter(Boolean)),
  );
  if (uidsToRemove.length > 0) {
    await runTaggedStep('users', () =>
      setDoc(
        adminRef,
        {
          activeStaffUids: arrayRemove(...uidsToRemove),
        },
        { merge: true },
      ),
    );
  }

  await runTaggedStep('users/staffCodes', () =>
    setDoc(
      codeRef,
      {
        code: cleanCode,
        status: 'revoked',
        revoked: true,
        active: false,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    ),
  );

  await runTaggedStep('staffCodes', () =>
    setDoc(
      topCodeRef,
      {
        adminUid: cleanUid,
        codeId: cleanCode,
        active: false,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    ),
  );

  await runTaggedStep('staffCodeIndex', () =>
    setDoc(
      indexCodeRef,
      {
        code: cleanCode,
        adminUid: cleanUid,
        status: 'revoked',
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    ),
  );
}

export interface StoredStaffSession {
  code: string;
  adminUid: string;
  label?: string;
  validatedAt: number;
}

const STAFF_SESSION_KEY = 'bim_staff_session_v1';
const LEGACY_STAFF_CODE_KEYS = ['bim_staff_session_v1', 'bim_staff_code', 'staffSession'];
let inMemoryStaffSession: StoredStaffSession | null = null;

function parseStoredStaffSession(raw: string | null): StoredStaffSession | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredStaffSession>;
    const code = String(parsed?.code || '').trim().toUpperCase();
    const adminUid = String(parsed?.adminUid || '').trim();
    if (code && adminUid) {
      return {
        code,
        adminUid,
        label: parsed?.label ? String(parsed.label) : undefined,
        validatedAt: Number(parsed?.validatedAt) || 0,
      };
    }
  } catch {
    // Ignore malformed storage entry
  }
  return null;
}

export function isStaffCodeRecordActive(
  data: Record<string, unknown> | null | undefined,
  expectedCode?: string,
): boolean {
  if (!data) return false;
  const statusLower = String(data.status || '').trim().toLowerCase();
  if (statusLower === 'revoked' || statusLower === 'inactive' || statusLower === 'disabled') {
    return false;
  }
  if (data.revoked === true || Boolean(data.revokedAt)) {
    return false;
  }
  if (data.isActive === false || data.active === false) {
    return false;
  }
  if (expectedCode) {
    const recordCode = String(data.code || data.codeId || '').trim().toUpperCase();
    if (recordCode && recordCode !== expectedCode.trim().toUpperCase()) {
      return false;
    }
  }
  return true;
}

export function getStoredStaffSession(): StoredStaffSession | null {
  if (inMemoryStaffSession) {
    return inMemoryStaffSession;
  }
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const sessionParsed = parseStoredStaffSession(
      window.sessionStorage.getItem(STAFF_SESSION_KEY),
    );
    if (sessionParsed) {
      inMemoryStaffSession = sessionParsed;
      try {
        window.localStorage.removeItem(STAFF_SESSION_KEY);
      } catch {
        // Ignore localStorage errors
      }
      return sessionParsed;
    }
  } catch {
    // Ignore sessionStorage errors
  }
  // One-time migration: scrub any legacy localStorage session and move to tab-scoped sessionStorage.
  try {
    const legacyRaw = window.localStorage.getItem(STAFF_SESSION_KEY);
    if (legacyRaw) {
      window.localStorage.removeItem(STAFF_SESSION_KEY);
      const legacyParsed = parseStoredStaffSession(legacyRaw);
      if (legacyParsed) {
        inMemoryStaffSession = legacyParsed;
        try {
          window.sessionStorage.setItem(STAFF_SESSION_KEY, JSON.stringify(legacyParsed));
        } catch {
          // Ignore sessionStorage errors
        }
        return legacyParsed;
      }
    }
  } catch {
    // Ignore localStorage errors
  }
  return null;
}

export function saveStoredStaffSession(session: StoredStaffSession): void {
  inMemoryStaffSession = session;
  const serialized = JSON.stringify(session);
  try {
    window.sessionStorage.setItem(STAFF_SESSION_KEY, serialized);
  } catch {
    // Ignore sessionStorage errors
  }
  try {
    window.localStorage.removeItem(STAFF_SESSION_KEY);
  } catch {
    // Ignore localStorage errors
  }
}

export function clearAllPortalLocalCaches(): void {
  clearStoredStaffSession();
  const storages: Array<Storage | undefined> = [
    typeof window !== 'undefined' ? window.localStorage : undefined,
    typeof window !== 'undefined' ? window.sessionStorage : undefined,
  ];
  for (const store of storages) {
    if (!store) continue;
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < store.length; i += 1) {
        const key = store.key(i);
        if (key && (key.startsWith('bim_') || key.startsWith('BIM_'))) {
          toRemove.push(key);
        }
      }
      for (const key of toRemove) {
        store.removeItem(key);
      }
    } catch {
      // Ignore storage errors
    }
  }
}

export function clearStoredStaffSession(): void {
  inMemoryStaffSession = null;
  for (const key of LEGACY_STAFF_CODE_KEYS) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore
    }
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // Ignore
    }
  }
}

export async function validateStaffCodeInFirestore(
  rawCode: string,
  lang: 'en' | 'zh' = 'en',
): Promise<
  | { valid: true; code: string; adminUid: string; label?: string }
  | { valid: false; reason: 'not_found' | 'revoked' | 'error'; message: string }
> {
  const cleanCode = String(rawCode || '').trim().toUpperCase();
  if (!cleanCode) {
    return {
      valid: false,
      reason: 'not_found',
      message:
        lang === 'zh'
          ? '请输入有效的员工访问码。'
          : 'Please enter a valid Staff Access Code.',
    };
  }

  try {
    const [publicSnap, indexSnap] = await Promise.all([
      getDoc(doc(db, 'staffCodes', cleanCode)).catch(() => null),
      getDoc(doc(db, 'staffCodeIndex', cleanCode)).catch(() => null),
    ]);

    const publicData = publicSnap?.exists()
      ? (publicSnap.data() as Record<string, unknown>)
      : null;
    const indexData = indexSnap?.exists()
      ? (indexSnap.data() as Record<string, unknown>)
      : null;

    if (!publicData && !indexData) {
      return {
        valid: false,
        reason: 'not_found',
        message:
          lang === 'zh'
            ? '未找到该员工访问码，请联系管理员确认。'
            : 'Staff Access Code not found. Please check with your store admin.',
      };
    }

    if (
      (publicData && !isStaffCodeRecordActive(publicData, cleanCode)) ||
      (indexData && !isStaffCodeRecordActive(indexData, cleanCode))
    ) {
      return {
        valid: false,
        reason: 'revoked',
        message:
          lang === 'zh'
            ? '此员工访问码已被撤销或已更换，请向管理员获取最新访问码。'
            : 'This Staff Access Code has been revoked or replaced. Ask your store admin for a new code.',
      };
    }

    const adminUid = String(
      publicData?.adminUid || indexData?.adminUid || '',
    ).trim();
    if (!adminUid) {
      return {
        valid: false,
        reason: 'not_found',
        message:
          lang === 'zh'
            ? '此员工访问码未绑定有效门店。'
            : 'This Staff Access Code is no longer linked to an active store.',
      };
    }

    const adminCodeSnap = await getDoc(
      doc(db, 'users', adminUid, 'staffCodes', cleanCode),
    ).catch(() => null);
    if (adminCodeSnap) {
      if (!adminCodeSnap.exists()) {
        return {
          valid: false,
          reason: 'revoked',
          message:
            lang === 'zh'
              ? '此员工访问码已被撤销或已更换，请向管理员获取最新访问码。'
              : 'This Staff Access Code has been revoked or replaced. Ask your store admin for a new code.',
        };
      }
      const adminCodeData = adminCodeSnap.data() as Record<string, unknown>;
      if (!isStaffCodeRecordActive(adminCodeData, cleanCode)) {
        return {
          valid: false,
          reason: 'revoked',
          message:
            lang === 'zh'
              ? '此员工访问码已被撤销或已更换，请向管理员获取最新访问码。'
              : 'This Staff Access Code has been revoked or replaced. Ask your store admin for a new code.',
        };
      }
    }

    const label = publicData?.label ? String(publicData.label) : undefined;
    return { valid: true, code: cleanCode, adminUid, label };
  } catch {
    return {
      valid: false,
      reason: 'error',
      message:
        lang === 'zh'
          ? '无法验证员工访问码，请稍后重试。'
          : 'Unable to verify Staff Access Code right now. Please try again.',
    };
  }
}

export async function signInWithStaffCode(
  rawCode: string,
  lang: 'en' | 'zh' = 'en',
): Promise<StoredStaffSession> {
  const result = await validateStaffCodeInFirestore(rawCode, lang);
  if (!result.valid) {
    throw new Error(result.message);
  }
  const session: StoredStaffSession = {
    code: result.code,
    adminUid: result.adminUid,
    label: result.label,
    validatedAt: Date.now(),
  };
  saveStoredStaffSession(session);
  return session;
}

export function subscribeToActiveStaffCode(
  adminUid: string,
  code: string,
  onRevoked: () => void,
): () => void {
  const cleanUid = String(adminUid || '').trim();
  const cleanCode = String(code || '').trim().toUpperCase();
  if (!cleanUid || !cleanCode || isSigningOut) return () => { };

  let disposed = false;
  const handleCheck = (exists: boolean, data?: Record<string, unknown> | null) => {
    if (disposed || isSigningOut) return;
    if (!exists || !isStaffCodeRecordActive(data, cleanCode)) {
      clearStoredStaffSession();
      onRevoked();
    }
  };

  const unsubUserCode = onSnapshot(
    doc(db, 'users', cleanUid, 'staffCodes', cleanCode),
    (snap) => {
      handleCheck(snap.exists(), snap.exists() ? (snap.data() as Record<string, unknown>) : null);
    },
    (err) => {
      if (disposed || isSigningOut) return;
      if (err?.code === 'permission-denied') {
        clearStoredStaffSession();
        onRevoked();
      }
    },
  );

  const unsubPublicCode = onSnapshot(
    doc(db, 'staffCodes', cleanCode),
    (snap) => {
      handleCheck(snap.exists(), snap.exists() ? (snap.data() as Record<string, unknown>) : null);
    },
    () => { },
  );

  return registerListener(() => {
    disposed = true;
    unsubUserCode();
    unsubPublicCode();
  });
}

function escapeCsvCell(val: unknown): string {
  return formatCsvTextCell(val);
}

export function exportInvoicesCsv(invoices: InvoiceRecord[], storeName: string) {
  const headers = ['Date', 'Supplier', 'Invoice #', 'Due Date', 'Status', 'Tax', 'Total', 'Currency'];
  const rows = invoices.map((inv) => [
    escapeCsvCell(inv.date),
    escapeCsvCell(inv.supplier),
    escapeCsvCell(inv.invoiceNumber),
    escapeCsvCell(inv.dueDate),
    escapeCsvCell(inv.status.toUpperCase()),
    formatCsvNumericCell(inv.taxAmount),
    formatCsvNumericCell(inv.total),
    escapeCsvCell(inv.currency),
  ]);
  const csv = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${(storeName || 'bim-ledger').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-invoices.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function toIsoYmd(raw: string, fallbackYmd = ''): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed === '—') return fallbackYmd;
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) return fallbackYmd;
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDaysYmd(ymd: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return ymd;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function exportQuickBooksCsv(
  invoices: InvoiceRecord[],
  storeName: string,
  suppliers: SupplierProfileRecord[] = [],
) {
  const supplierTermsByKey = new Map<string, string>();
  suppliers.forEach((sup) => {
    const key = sup.name.trim().toLowerCase();
    if (key && sup.creditTerms) {
      supplierTermsByKey.set(key, sup.creditTerms);
    }
  });

  const headers = [
    'Vendor',
    'Bill Date',
    'Due Date',
    'Ref No.',
    'Subtotal',
    'Tax Amount',
    'Total Amount',
    'Status',
    'Memo',
  ];

  const csvCell = (val: unknown) => formatCsvTextCell(val);

  const rows = invoices.map((inv) => {
    const billDate = toIsoYmd(inv.date, new Date().toISOString().slice(0, 10));
    let dueDate = toIsoYmd(inv.dueDate, '');
    if (!dueDate && billDate) {
      const termsStr =
        inv.creditTerms ||
        supplierTermsByKey.get(inv.supplier.trim().toLowerCase()) ||
        '';
      const days = resolveCreditDays(termsStr);
      dueDate = days !== null ? addDaysYmd(billDate, days) : billDate;
    }
    const memoParts = [
      `${inv.items.length} line item${inv.items.length === 1 ? '' : 's'}`,
      inv.currency,
    ];
    if (inv.postedToQuickBooks) {
      memoParts.push('QB Posted');
    }
    return [
      csvCell(inv.supplier),
      csvCell(billDate),
      csvCell(dueDate || billDate),
      csvCell(inv.invoiceNumber),
      formatCsvNumericCell(inv.subtotal),
      formatCsvNumericCell(inv.taxAmount),
      formatCsvNumericCell(inv.total),
      csvCell(inv.status.toUpperCase()),
      csvCell(memoParts.join(' · ')),
    ];
  });

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${(storeName || 'bim-ledger').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-quickbooks-bills.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export interface PdfStatementOptions {
  trnNumber?: string;
  lang?: 'en' | 'zh';
  statusFilterLabel?: string;
  sortLabel?: string;
  activeFiltersSummary?: string;
  supplierTermsMap?: Map<string, string>;
  formatAmount?: (amount: number, sourceCurrency?: string) => string;
  convertAmount?: (amount: number, sourceCurrency?: string) => number;
  resolveScannedBy?: (inv: InvoiceRecord) => string;
}

export function downloadPdfStatement(
  invoices: InvoiceRecord[],
  storeName: string,
  currency: string,
  options?: PdfStatementOptions,
) {
  const win = window.open('', '_blank', 'width=960,height=740');
  if (!win) return;
  try {
    win.opener = null;
  } catch {
    // Ignore read-only opener implementations
  }

  const isZh = options?.lang === 'zh';
  const displayCurrency = String(currency || 'JMD').trim().toUpperCase() || 'JMD';

  const convertAmt = (amount: number, sourceCurrency?: string): number => {
    const safe = Number.isFinite(amount) ? amount : 0;
    if (typeof options?.convertAmount === 'function') {
      const converted = options.convertAmount(safe, sourceCurrency);
      return Number.isFinite(converted) ? converted : safe;
    }
    return safe;
  };

  const now = new Date();
  const todayStartMs = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();

  const reportRows: LedgerReportRowInput[] = invoices.map((inv) => {
    const amt = convertAmt(Number(inv.total) || 0, inv.currency);
    const taxAmt = convertAmt(Number(inv.taxAmount) || 0, inv.currency);

    const isSettled = inv.status === 'paid' || isSettledOrNonPayable(inv);
    const canonicalStatus = isSettled
      ? 'paid'
      : resolveInvoicePaymentStatus(inv, {
        supplierTermsMap: options?.supplierTermsMap,
        dueSoonDays: 7,
        todayStartMs,
      });
    const isPaidRow =
      canonicalStatus === 'paid' || canonicalStatus === 'settled';

    const effectiveDueMs = !isPaidRow
      ? resolveEffectiveDueDateMs(inv, options?.supplierTermsMap)
      : null;
    const diffDays =
      effectiveDueMs !== null
        ? Math.round((effectiveDueMs - todayStartMs) / 86_400_000)
        : null;

    let statusKind: LedgerReportStatusKind = 'unpaid';
    let statusLabel = isZh ? '未付' : 'Unpaid';
    let dueSubLabel = '';
    let dueSubTone: 'overdue' | 'amber' | null = null;

    if (isPaidRow) {
      statusKind = 'paid';
      const cleanRef = normalizePaymentRef(inv.paymentConfirmationNumber);
      statusLabel = `${isZh ? '已付' : 'Paid'}${cleanRef ? ` (#${cleanRef})` : ''}`;
    } else if (canonicalStatus === 'overdue') {
      const days = diffDays !== null && diffDays < 0 ? Math.abs(diffDays) : 1;
      statusKind = 'overdue';
      statusLabel = isZh ? '已逾期' : 'Overdue';
      dueSubLabel = isZh ? `逾期 ${days} 天` : `${days}d overdue`;
      dueSubTone = 'overdue';
    } else if (canonicalStatus === 'due_today') {
      statusKind = 'due_today';
      statusLabel = isZh ? '今日到期' : 'Due Today';
      dueSubLabel = isZh ? '今日到期' : 'Due today';
      dueSubTone = 'amber';
    } else if (canonicalStatus === 'due_soon') {
      const days = diffDays !== null && diffDays > 0 ? diffDays : 1;
      statusKind = 'due_soon';
      statusLabel = isZh ? '即将到期' : 'Due Soon';
      dueSubLabel = isZh ? `${days} 天后到期` : `Due in ${days}d`;
      dueSubTone = 'amber';
    }

    const toLocalYmd = (ms: number): string => {
      const d = new Date(ms);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    const dueDateDisplay = effectiveDueMs
      ? formatDisplayDate(toLocalYmd(effectiveDueMs))
      : inv.dueDate && inv.dueDate !== '—'
        ? formatDisplayDate(inv.dueDate)
        : '—';
    const scannedByDisplay = options?.resolveScannedBy
      ? options.resolveScannedBy(inv)
      : resolveInvoiceScannedByDisplay(inv);
    const dateAddedDisplay = inv.scannedDate
      ? formatDisplayDate(inv.scannedDate)
      : inv.createdAtMs && inv.createdAtMs > 0
        ? formatDisplayDate(toLocalYmd(inv.createdAtMs))
        : '—';
    const formattedAmount =
      typeof options?.formatAmount === 'function'
        ? options.formatAmount(Number(inv.total) || 0, inv.currency)
        : undefined;

    return {
      invoiceDate: formatDisplayDate(inv.date) || '—',
      dateAdded: dateAddedDisplay,
      supplier: inv.supplier || '—',
      invoiceNumber: normalizeInvoiceNumberDisplay(inv.invoiceNumber),
      terms: String(inv.creditTerms || '').trim(),
      dueDate: dueDateDisplay,
      dueSubLabel,
      dueSubTone,
      scannedBy: scannedByDisplay || '—',
      statusKind,
      statusLabel,
      amount: amt,
      formattedAmount,
      taxAmount: Number.isFinite(taxAmt) ? taxAmt : 0,
    };
  });

  const scopeItems: LedgerReportScopeItem[] = [];
  if (options?.statusFilterLabel) {
    scopeItems.push({
      label: isZh ? '状态' : 'Status',
      value: options.statusFilterLabel,
    });
  }
  if (options?.sortLabel) {
    scopeItems.push({
      label: isZh ? '排序' : 'Sort',
      value: options.sortLabel,
    });
  }
  if (options?.activeFiltersSummary) {
    scopeItems.push({ value: options.activeFiltersSummary });
  }

  const { html } = buildLedgerReportHtml({
    language: isZh ? 'zh' : 'en',
    storeName,
    trnNumber: options?.trnNumber,
    currency: displayCurrency,
    scopeItems,
    includeRecordsInScope: true,
    rows: reportRows,
    mode: 'screen',
  });

  win.document.write(html);
  win.document.close();
  win.focus();
  win.print();
}

function buildRequiresRecentLoginError(): Error & { code?: string } {
  const recentErr = new Error(
    'For your security, please verify your sign-in before deleting your account.',
  ) as Error & { code?: string };
  recentErr.code = 'auth/requires-recent-login';
  return recentErr;
}

async function reauthenticateOwnerForDeletion(
  currentUser: User,
  password?: string,
): Promise<boolean> {
  const providerIds = (currentUser.providerData || [])
    .map((p) => p?.providerId)
    .filter(Boolean);

  if (password && currentUser.email) {
    const cred = EmailAuthProvider.credential(currentUser.email, password);
    await reauthenticateWithCredential(currentUser, cred);
    await currentUser.getIdToken(true);
    return true;
  }

  if (providerIds.includes('google.com')) {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await reauthenticateWithPopup(currentUser, provider);
    await currentUser.getIdToken(true);
    return true;
  }

  if (providerIds.includes('apple.com')) {
    const provider = new OAuthProvider('apple.com');
    provider.addScope('email');
    provider.addScope('name');
    await reauthenticateWithPopup(currentUser, provider);
    await currentUser.getIdToken(true);
    return true;
  }

  return false;
}

export async function deleteStoreAccountAndData(options?: {
  password?: string;
}): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.isAnonymous || getStoredStaffSession()) {
    throw new Error('Owner sign-in is required to delete an account.');
  }

  const password = options?.password ? String(options.password) : undefined;
  let reauthenticated = false;

  // Check token auth_time (must be <= 5 minutes for deleteUserAccount)
  let isAuthStale = false;
  try {
    const tokenResult = await currentUser.getIdTokenResult();
    const authTimeSec = tokenResult.authTime
      ? Math.floor(Date.parse(tokenResult.authTime) / 1000)
      : NaN;
    if (
      Number.isFinite(authTimeSec) &&
      Math.floor(Date.now() / 1000) - authTimeSec > 270
    ) {
      isAuthStale = true;
    }
  } catch {
    const lastSignInStr = currentUser.metadata?.lastSignInTime;
    const lastSignInMs = lastSignInStr ? Date.parse(lastSignInStr) : NaN;
    if (
      Number.isFinite(lastSignInMs) &&
      Date.now() - lastSignInMs > 4.5 * 60 * 1000
    ) {
      isAuthStale = true;
    }
  }

  if (isAuthStale || password) {
    reauthenticated = await reauthenticateOwnerForDeletion(
      currentUser,
      password,
    );
    if (!reauthenticated && isAuthStale) {
      throw buildRequiresRecentLoginError();
    }
  }

  const deleteUserAccountCallable = httpsCallable<
    Record<string, never>,
    { success: boolean; uid: string }
  >(functions, 'deleteUserAccount');

  try {
    await deleteUserAccountCallable({});
  } catch (err: unknown) {
    const errCode =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    const errMsg = err instanceof Error ? err.message : '';
    const needsRecentLogin =
      errCode.includes('failed-precondition') ||
      errCode.includes('requires-recent-login') ||
      errMsg.includes('requires-recent-login');

    if (needsRecentLogin && !reauthenticated) {
      const didReauth = await reauthenticateOwnerForDeletion(
        currentUser,
        password,
      );
      if (!didReauth) {
        throw buildRequiresRecentLoginError();
      }
      await deleteUserAccountCallable({});
    } else if (needsRecentLogin) {
      throw buildRequiresRecentLoginError();
    } else {
      throw err;
    }
  }

  teardownActiveListeners();
  await signOut(auth).catch(() => { });

  // Clear local session & cached BIM storage keys
  clearAllPortalLocalCaches();
}
