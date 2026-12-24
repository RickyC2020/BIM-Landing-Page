import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Building2,
  ChevronDown,
  ClipboardCheck,
  Eye,
  GitMerge,
  MessageCircle,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { translations, type Language } from '../i18n/translations';
import { formatFriendlyErrorMessage } from '../utils/friendlyErrors';
import {
  convertCurrency,
  DEFAULT_USD_RATES,
} from '../services/currencyService';
import {
  evaluateSupplierItemPriceHike,
  getDuplicateInvoiceIds,
  getInvoiceChronoSortMeta,
  isImmediatePaymentTerms,
  normalizeSupplierItemKey,
  resolveSupplierLinePricing,
} from '@bim/ledger-core';
import { computeReorderForecast } from '../services/reorderForecast';
import {
  computeNameTokenSimilarity,
  extractPackSizeToken,
  tokenizeProductName,
} from '../utils/priceCheck';
import {
  deleteSupplierLogoFile,
  deleteSupplierProfile,
  formatDisplayDate,
  mergeSupplierProfiles,
  restoreDeletedSupplier,
  saveDismissedPriceHikes,
  savePausedRestockItems,
  saveSupplierProfile,
  uploadSupplierLogo,
  type DeletedSupplierMeta,
  type InvoiceRecord,
  type SupplierProfileRecord,
} from '../services/portalService';
import {
  getSupplierColorCode,
  resizeSupplierLogoFile,
} from '../utils/supplierAvatar';
import { SupplierEditModal } from './SupplierEditModal';
import { SupplierLogoBox } from './SupplierLogoBox';

interface SuppliersTabProps {
  uid: string;
  currency: string;
  usdRates?: Record<string, number>;
  lang: Language;
  invoices: InvoiceRecord[];
  savedSuppliers: SupplierProfileRecord[];
  deletedSuppliers?: string[];
  deletedSupplierMeta?: Record<string, DeletedSupplierMeta>;
  pausedRestockItems: Record<string, number>;
  dismissedPriceHikes: Record<string, number>;
  togglingPaidIds: Record<string, boolean>;
  onSuppliersChange: (next: SupplierProfileRecord[]) => void;
  onDeletedSuppliersChange?: (next: string[]) => void;
  onInvoicesMerged?: (
    updatedIds: string[],
    targetSupplier: SupplierProfileRecord,
  ) => void;
  onSupplierRestored?: (payload: {
    cleanKey: string;
    revertedReceiptUpdates: Array<{
      id: string;
      supplier: string;
      supplierId: string | null;
    }>;
    restoredSupplier?: SupplierProfileRecord;
  }) => void;
  onPausedRestockChange: (next: Record<string, number>) => void;
  onDismissedPriceHikesChange: (next: Record<string, number>) => void;
  onTogglePaidStatus: (inv: InvoiceRecord) => void;
  onEditInvoice: (inv: InvoiceRecord) => void;
  onViewInvoice: (inv: InvoiceRecord) => void;
}

interface ItemPriceEntry {
  receiptId?: string;
  invoiceId: string;
  invoiceNumber: string;
  date: string;
  timestamp: number;
  createdAtMs: number;
  unitPrice: number;
  rawUnitPrice: number;
  quantity: number;
}

import {
  compareSuppliersByForecastDesc,
  formatShortMonthDay,
  getForecastCount,
  getForecastReadyCount,
  getPriceHikeAckKey,
  getSupplierItemTrackingKey,
  inferTermsFromInvoice,
  normalizeMatchKey,
  normalizeSupplierKey,
  parseInvoiceMs,
  type AggregatedItem,
  type MergedSupplier,
} from './suppliersTabHelpers';

export function SuppliersTab({
  uid,
  currency,
  usdRates = DEFAULT_USD_RATES,
  lang,
  invoices,
  savedSuppliers,
  deletedSuppliers = [],
  deletedSupplierMeta = {},
  pausedRestockItems,
  dismissedPriceHikes,
  togglingPaidIds,
  onSuppliersChange,
  onDeletedSuppliersChange,
  onInvoicesMerged,
  onSupplierRestored,
  onPausedRestockChange,
  onDismissedPriceHikesChange,
  onTogglePaidStatus,
  onEditInvoice,
  onViewInvoice,
}: SuppliersTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [balanceFilter, setBalanceFilter] = useState<
    'all' | 'owing' | 'overdue' | 'settled' | 'reorder' | 'hidden'
  >('all');
  const [sortField, setSortField] = useState<
    'owing' | 'total' | 'invoices' | 'name'
  >('owing');
  const [sortDirection, setSortDirection] = useState<'desc' | 'asc'>('desc');
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [detailSubTab, setDetailSubTab] = useState<
    Record<string, 'invoices' | 'items'>
  >({});
  const [expandedInvoiceIds, setExpandedInvoiceIds] = useState<
    Record<string, boolean>
  >({});
  const [showHikesOnlyBySupplier, setShowHikesOnlyBySupplier] = useState<
    Record<string, boolean>
  >({});
  const [showCheckPriceOnlyBySupplier, setShowCheckPriceOnlyBySupplier] =
    useState<Record<string, boolean>>({});
  const [selectedOrderItems, setSelectedOrderItems] = useState<
    Record<string, { selected: boolean; quantity: string }>
  >({});
  const [editingSupplier, setEditingSupplier] =
    useState<Partial<SupplierProfileRecord> | null>(null);
  const [pausedSyncError, setPausedSyncError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [uploadingLogoKey, setUploadingLogoKey] = useState<string | null>(null);
  const [deletingSupplierKey, setDeletingSupplierKey] = useState<string | null>(
    null,
  );
  const [pendingDeleteSupplier, setPendingDeleteSupplier] =
    useState<MergedSupplier | null>(null);
  const [mergingSupplier, setMergingSupplier] =
    useState<MergedSupplier | null>(null);
  const [mergeTargetKey, setMergeTargetKey] = useState<string>('');
  const [mergeSearchQuery, setMergeSearchQuery] = useState('');
  const [mergingSaving, setMergingSaving] = useState(false);
  const [mergeError, setMergeError] = useState<string | null>(null);
  const [restoringSupplierKey, setRestoringSupplierKey] = useState<
    string | null
  >(null);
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
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const pendingLogoSupplierRef = useRef<MergedSupplier | null>(null);
  const pendingRetryMapRef = useRef<{
    map: Record<string, number>;
    trackingKey?: string;
  } | null>(null);

  const s = translations[lang].portalSuppliers;
  const l = translations[lang].portalLedger;
  const statusLabels =
    lang === 'zh'
      ? { paid: '已付', due: '待付', overdue: '已逾期' }
      : { paid: 'Paid', due: 'Due', overdue: 'Overdue' };

  const mergedSuppliersRunRef = useRef(0);

  const mergedSuppliers = useMemo<MergedSupplier[]>(() => {
    const tTotalStart = performance.now();
    mergedSuppliersRunRef.current += 1;
    let totalLineItems = 0;
    let forecastCount = 0;
    let forecastMsTotal = 0;
    const byKey = new Map<string, MergedSupplier>();
    const byId = new Map<string, MergedSupplier>();
    const byAliasKey = new Map<string, MergedSupplier>();
    const savedEntries: Array<{
      key: string;
      upperName: string;
      entry: MergedSupplier;
    }> = [];
    const duplicateInvoiceIds = getDuplicateInvoiceIds(invoices);
    const deletedSet = new Set(
      deletedSuppliers.map((k) => normalizeSupplierKey(k)).filter(Boolean),
    );

    savedSuppliers.forEach((sup) => {
      const key = normalizeSupplierKey(sup.name) || sup.id;
      if (!sup.separateAccount && deletedSet.has(key)) return;
      const entryKey = sup.separateAccount ? (sup.id || `${key}::separate`) : key;
      const entry: MergedSupplier = {
        id: sup.id,
        key: entryKey,
        name: sup.name,
        category: sup.category,
        phone: sup.phone,
        whatsapp: sup.whatsapp,
        accountCode: sup.accountNumber || sup.accountCode || '',
        ...(sup.accountNumber || sup.accountCode
          ? { accountNumber: sup.accountNumber || sup.accountCode }
          : {}),
        creditTerms: sup.creditTerms,
        notes: sup.notes,
        logoUrl: sup.logoUrl || '',
        colorCode: sup.colorCode || '',
        aliases: Array.isArray(sup.aliases) ? sup.aliases : [],
        skuAliases: sup.skuAliases,
        invoiceCount: 0,
        paidCount: 0,
        unpaidCount: 0,
        overdueCount: 0,
        priceHikeCount: 0,
        totalInvoiced: 0,
        paidTotal: 0,
        unpaidBalance: 0,
        lastInvoiceDate: '—',
        invoices: [],
        items: [],
      };
      byKey.set(entryKey, entry);
      if (sup.id) {
        byId.set(sup.id, entry);
      }
      if (!sup.separateAccount && Array.isArray(sup.aliases)) {
        sup.aliases.forEach((rawAlias) => {
          const aliasKey = normalizeSupplierKey(rawAlias);
          if (aliasKey && !byAliasKey.has(aliasKey)) {
            byAliasKey.set(aliasKey, entry);
          }
        });
      }
      if (!sup.separateAccount && key) {
        savedEntries.push({
          key,
          upperName: sup.name.trim().toUpperCase(),
          entry,
        });
      }
    });

    invoices.forEach((inv) => {
      const displayName = String(inv.supplier || '').trim();
      if (!displayName || displayName === 'Unknown Supplier') return;
      const key = normalizeSupplierKey(displayName);
      if (!key) return;
      const matchedById = inv.supplierId ? byId.get(inv.supplierId) : undefined;
      const matchedByName = byKey.get(key);
      const matchedByAlias = byAliasKey.get(key);
      let entry = matchedById || matchedByName || matchedByAlias;
      if (!entry && deletedSet.has(key)) return;
      if (!entry) {
        const rawUpper = displayName.toUpperCase();
        const upperPrefix = `${rawUpper} `;
        const wordPrefixMatches = savedEntries.filter(
          (se) =>
            !deletedSet.has(se.key) &&
            (se.upperName.startsWith(upperPrefix) ||
              (se.upperName.length >= 4 &&
                rawUpper.startsWith(`${se.upperName} `))),
        );
        if (wordPrefixMatches.length === 1) {
          entry = wordPrefixMatches[0].entry;
        }
      }
      if (!entry) {
        entry = {
          id: `sup-auto-${key}`,
          key,
          name: displayName,
          category: '',
          phone: '',
          whatsapp: '',
          accountCode: '',
          creditTerms: '',
          notes: '',
          logoUrl: '',
          colorCode: '',
          invoiceCount: 0,
          paidCount: 0,
          unpaidCount: 0,
          overdueCount: 0,
          priceHikeCount: 0,
          totalInvoiced: 0,
          paidTotal: 0,
          unpaidBalance: 0,
          lastInvoiceDate: '—',
          invoices: [],
          items: [],
        };
        byKey.set(key, entry);
      }

      entry.invoiceCount += 1;
      const amt = convertCurrency(
        Number(inv.total) || 0,
        inv.currency,
        currency,
        usdRates,
      );
      entry.totalInvoiced += amt;
      if (!entry.creditTerms) {
        const inferred = inferTermsFromInvoice(inv);
        if (inferred) entry.creditTerms = inferred;
      }
      const effectiveTerms = String(inv.creditTerms || entry.creditTerms || '').trim();
      const isPaidOrImmediate =
        inv.status === 'paid' ||
        Boolean(effectiveTerms && isImmediatePaymentTerms(effectiveTerms));
      if (isPaidOrImmediate) {
        entry.paidCount += 1;
        entry.paidTotal += amt;
      } else {
        entry.unpaidCount += 1;
        entry.unpaidBalance += amt;
        if (inv.status === 'overdue') {
          entry.overdueCount += 1;
        }
      }
      if (
        inv.date &&
        inv.date !== '—' &&
        (entry.lastInvoiceDate === '—' || inv.date > entry.lastInvoiceDate)
      ) {
        entry.lastInvoiceDate = inv.date;
      }
      entry.invoices.push(inv);
    });

    byKey.forEach((entry) => {
      // Post-merge invoice deduplication: collapse mirror docs & exclude duplicates
      // after supplier merge/alias resolution has resolved the canonical supplier.
      const dedupedInvoices: InvoiceRecord[] = [];
      const seenInvKeys = new Set<string>();
      const seenAmtKeys = new Set<string>();
      for (const inv of entry.invoices) {
        if (!inv || inv.isDuplicate === true || duplicateInvoiceIds.has(inv.id)) continue;
        const invNo = String(inv.invoiceNumber || '')
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '');
        const invDate = String(inv.date || '').trim();
        const totalCents = Math.round((Number(inv.total) || 0) * 100);
        const invKey = invNo && invDate && invDate !== '—' ? `${invNo}|${invDate}` : '';
        const amtKey = !invNo && totalCents > 0 && invDate && invDate !== '—' ? `${totalCents}|${invDate}` : '';
        if (invKey && seenInvKeys.has(invKey)) continue;
        if (amtKey && seenAmtKeys.has(amtKey)) continue;
        if (invKey) seenInvKeys.add(invKey);
        if (amtKey) seenAmtKeys.add(amtKey);
        dedupedInvoices.push(inv);
      }

      const sortedInvoices = [...dedupedInvoices].sort((a, b) => {
        const diff = parseInvoiceMs(b.date) - parseInvoiceMs(a.date);
        if (diff !== 0) return diff;
        const createdDiff = (b.createdAtMs || 0) - (a.createdAtMs || 0);
        if (createdDiff !== 0) return createdDiff;
        return b.invoiceNumber.localeCompare(a.invoiceNumber);
      });
      entry.invoices = sortedInvoices;

      const itemMap = new Map<
        string,
        {
          key: string;
          nameEn: string;
          nameZh: string;
          totalQty: number;
          totalSpent: number;
          history: ItemPriceEntry[];
          _fromAlias?: boolean;
        }
      >();
      const skuToBucketKey = new Map<string, string>();

      sortedInvoices.forEach((inv) => {
        const invAny = inv as unknown as Record<string, unknown>;
        const invStatusLower = String(inv.status ?? '').trim().toLowerCase();
        if (
          invAny.deleted ||
          invAny.isDeleted ||
          invAny.deletedAt ||
          invAny.isArchived ||
          invAny.archived ||
          invStatusLower === 'deleted' ||
          invStatusLower === 'archived'
        ) {
          return;
        }
        const invDateRaw =
          invAny.invoiceDate ??
          inv.date ??
          invAny.receiptDate ??
          invAny.invoice_date ??
          inv.createdAtMs;
        const chronoMeta = getInvoiceChronoSortMeta(inv);
        const ts = chronoMeta.dayTs;
        const invItems = Array.isArray(inv.items)
          ? inv.items
          : Array.isArray(invAny.lineItems)
            ? (invAny.lineItems as typeof inv.items)
            : Array.isArray(invAny.extractedItems)
              ? (invAny.extractedItems as typeof inv.items)
              : [];
        totalLineItems += invItems.length;
        const NON_PRODUCT_RE =
          /^(sub[\s-]?total|total|grand total|gct|tax|vat|discount|delivery|freight|shipping|rounding|balance|amount due|payment|cash|change|credit|service charge|handling fee)$/i;
        invItems.forEach((it) => {
          const itAny = it as unknown as Record<string, unknown>;
          const nameEn = String(
            it.nameEn ??
              itAny.name ??
              itAny.description ??
              itAny.itemName ??
              itAny.title ??
              '',
          ).trim();
          const nameZh = String(it.nameZh ?? '').trim();
          if (NON_PRODUCT_RE.test(nameEn) || NON_PRODUCT_RE.test(nameZh)) {
            return;
          }
          const fallbackNameKey = normalizeMatchKey(nameEn || nameZh);
          const unaliasedKey = normalizeSupplierItemKey(itAny, null);
          let itemKey = normalizeSupplierItemKey(
            itAny,
            entry.skuAliases || null,
          );
          let cleanedSku = itemKey.startsWith('code:') ? itemKey.slice(5) : '';
          const wasAliased = Boolean(
            itemKey && unaliasedKey && itemKey !== unaliasedKey,
          );
          const coreMatchScore = (nameA: string, nameB: string): number => {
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
          if (wasAliased) {
            const existingAliased = itemMap.get(itemKey);
            if (existingAliased) {
              const existingName =
                existingAliased.nameEn || existingAliased.nameZh || '';
              if (coreMatchScore(nameEn || nameZh, existingName) < 0.75) {
                itemKey = unaliasedKey;
                cleanedSku = itemKey.startsWith('code:') ? itemKey.slice(5) : '';
              }
            }
          }
          const origCleanedSku = unaliasedKey.startsWith('code:')
            ? unaliasedKey.slice(5)
            : '';
          if (!itemKey) return;

          // If an earlier item was placed into this bucket via skuAliases,
          // do not merge a different product (coreMatchScore < 0.75) into it.
          const existingDirect = itemMap.get(itemKey);
          if (existingDirect && existingDirect._fromAlias) {
            const existingName =
              existingDirect.nameEn || existingDirect.nameZh || '';
            if (coreMatchScore(nameEn || nameZh, existingName) < 0.75) {
              itemKey = fallbackNameKey
                ? `name:${fallbackNameKey}`
                : `${itemKey}:${origCleanedSku || 'unaliased'}`;
            }
          }

          if (!itemMap.has(itemKey) && skuToBucketKey.has(itemKey)) {
            itemKey = skuToBucketKey.get(itemKey)!;
          }

          if (!itemMap.has(itemKey)) {
            const rawDisplayName = String(nameEn || nameZh || '').trim();
            let matchedKey = '';
            if (cleanedSku.length >= 4 && rawDisplayName) {
              let bestSim = 0;
              itemMap.forEach((existingGroup, existingKey) => {
                if (!existingKey.startsWith('code:')) return;
                const candSku = existingKey.slice(5);
                if (candSku.length < 4) return;
                const isPartial =
                  candSku.startsWith(cleanedSku) ||
                  candSku.endsWith(cleanedSku) ||
                  cleanedSku.startsWith(candSku) ||
                  cleanedSku.endsWith(candSku);
                if (!isPartial) return;
                const existingName =
                  existingGroup.nameEn || existingGroup.nameZh || '';
                const sim = computeNameTokenSimilarity(
                  rawDisplayName,
                  existingName,
                );
                const coreSim = coreMatchScore(rawDisplayName, existingName);
                if (sim >= 0.8 && coreSim >= 0.75 && sim > bestSim) {
                  bestSim = sim;
                  matchedKey = existingKey;
                }
              });
              if (!matchedKey) {
                let bestNameSim = 0;
                itemMap.forEach((existingGroup, existingKey) => {
                  const isCodeBucket = existingKey.startsWith('code:');
                  if (!isCodeBucket && !existingKey.startsWith('name:')) return;
                  if (isCodeBucket && existingGroup._fromAlias) return;
                  const existingName =
                    existingGroup.nameEn || existingGroup.nameZh || '';
                  const coreSim = coreMatchScore(rawDisplayName, existingName);
                  const sim = Math.max(
                    computeNameTokenSimilarity(rawDisplayName, existingName),
                    coreSim,
                  );
                  const threshold = isCodeBucket ? 0.95 : 0.88;
                  const coreThreshold = isCodeBucket ? 0.95 : 0.75;
                  if (sim >= threshold && coreSim >= coreThreshold && sim > bestNameSim) {
                    bestNameSim = sim;
                    matchedKey = existingKey;
                  }
                });
                if (matchedKey) {
                  skuToBucketKey.set(itemKey, matchedKey);
                }
              }
            } else if (rawDisplayName) {
              let bestSim = 0;
              itemMap.forEach((existingGroup, existingKey) => {
                const existingName =
                  existingGroup.nameEn || existingGroup.nameZh || '';
                const coreSim = coreMatchScore(rawDisplayName, existingName);
                const sim = Math.max(
                  computeNameTokenSimilarity(rawDisplayName, existingName),
                  coreSim,
                );
                if (sim >= 0.88 && coreSim >= 0.75 && sim > bestSim) {
                  bestSim = sim;
                  matchedKey = existingKey;
                }
              });
            }
            if (matchedKey) itemKey = matchedKey;
          }
          const resolvedPricing = resolveSupplierLinePricing(it);
          const qty = resolvedPricing.qty;
          const rawUnitPrice = resolvedPricing.unitPrice;
          const unitPrice = convertCurrency(
            rawUnitPrice,
            inv.currency,
            currency,
            usdRates,
          );
          const totalPrice = convertCurrency(
            resolvedPricing.totalPrice,
            inv.currency,
            currency,
            usdRates,
          );
          if (it.isSample || unitPrice <= 0 || totalPrice <= 0) {
            return;
          }

          let group = itemMap.get(itemKey);
          if (!group) {
            group = {
              key: itemKey,
              nameEn: nameEn || it.nameEn,
              nameZh: nameZh || it.nameZh,
              totalQty: 0,
              totalSpent: 0,
              history: [],
              _fromAlias: wasAliased,
            };
            itemMap.set(itemKey, group);
          }
          group.totalQty += qty;
          group.totalSpent += totalPrice;
          if (!it.isSample && unitPrice > 0 && totalPrice > 0) {
            group.history.push({
              receiptId: inv.id,
              invoiceId: inv.id,
              invoiceNumber: inv.invoiceNumber,
              date: typeof invDateRaw === 'string' ? invDateRaw : inv.date,
              timestamp: ts,
              createdAtMs: chronoMeta.createdAtMs || inv.createdAtMs || 0,
              unitPrice,
              rawUnitPrice,
              quantity: qty,
            });
          }
        });
      });

      const aggregated: AggregatedItem[] = Array.from(itemMap.values()).map(
        (group) => {
          const sortedHist = [...group.history].sort((a, b) => {
            const diff = b.timestamp - a.timestamp;
            if (diff !== 0) return diff;
            const createdDiff = (b.createdAtMs || 0) - (a.createdAtMs || 0);
            if (createdDiff !== 0) return createdDiff;
            return b.invoiceNumber.localeCompare(a.invoiceNumber);
          });
          const latest = sortedHist[0];
          const previous =
            sortedHist
              .slice(1)
              .find((h) => h.invoiceId !== latest?.invoiceId) || null;

          const hikeEval = evaluateSupplierItemPriceHike(sortedHist);
          const amountIncrease = hikeEval.amountIncrease;
          const percentIncrease = hikeEval.percentIncrease;
          let hasPriceHike = false;
          const hasCheckPrice = Boolean(hikeEval.isExtremeOutlier);
          const rawLatestUnitPrice = latest ? latest.rawUnitPrice : 0;
          if (!hikeEval.isExtremeOutlier && amountIncrease > 0 && percentIncrease >= 3) {
            const ackKey = getPriceHikeAckKey(
              entry.key,
              group.key,
              rawLatestUnitPrice,
            );
            hasPriceHike = !dismissedPriceHikes[ackKey];
          }

          const tForecastStart = performance.now();
          const forecast = computeReorderForecast(sortedHist, new Date());
          forecastMsTotal += performance.now() - tForecastStart;
          forecastCount += 1;

          const earliest = sortedHist[sortedHist.length - 1];
          return {
            key: group.key,
            nameEn: group.nameEn,
            nameZh: group.nameZh,
            orderCount: sortedHist.length,
            totalQty: group.totalQty,
            firstOrderDate: earliest?.date || latest?.date || '—',
            lastOrderDate: latest?.date || '—',
            lastOrderQty: latest ? latest.quantity : 1,
            lastUnitPrice: latest ? latest.unitPrice : 0,
            rawLatestUnitPrice,
            previousUnitPrice: previous ? previous.unitPrice : null,
            amountIncrease,
            percentIncrease,
            hasPriceHike,
            hasCheckPrice,
            totalSpent: group.totalSpent,
            forecast,
          };
        },
      );

      entry.items = aggregated.sort((a, b) => b.totalSpent - a.totalSpent);
      entry.priceHikeCount = entry.items.filter((it) => it.hasPriceHike).length;
    });

    const result = Array.from(byKey.values());
    const totalMs = performance.now() - tTotalStart;
    console.info('[Perf] SuppliersTab:mergedSuppliers', {
      runCount: mergedSuppliersRunRef.current,
      totalMs: Number(totalMs.toFixed(2)),
      groupingMs: Number(Math.max(0, totalMs - forecastMsTotal).toFixed(2)),
      forecastMs: Number(forecastMsTotal.toFixed(2)),
      invoiceCount: invoices.length,
      lineItemCount: totalLineItems,
      supplierCount: result.length,
      forecastCount,
    });
    return result;
  }, [invoices, savedSuppliers, deletedSuppliers, currency, usdRates, dismissedPriceHikes, todayKey]);

  const summaryMetrics = useMemo(() => {
    let suppliersWithBalance = 0;
    let overdueSuppliers = 0;
    let overdueInvoices = 0;
    let itemsReadyToReorder = 0;
    let suppliersWithReorderItems = 0;
    let totalPriceHikes = 0;

    mergedSuppliers.forEach((sup) => {
      if (sup.unpaidBalance > 0) {
        suppliersWithBalance += 1;
      }
      if (sup.overdueCount > 0) {
        overdueSuppliers += 1;
        overdueInvoices += sup.overdueCount;
      }
      let supReadyItems = 0;
      sup.items.forEach((it) => {
        const trackingKey = getSupplierItemTrackingKey(sup.name, it.key);
        if (pausedRestockItems[trackingKey]) return;
        const fc = it.forecast;
        if (
          fc.meetsForecastThreshold &&
          (fc.restockUrgency === 'overdue' ||
            fc.restockUrgency === 'due_today' ||
            fc.restockUrgency === 'due_soon' ||
            fc.restockUrgency === 'running_low')
        ) {
          supReadyItems += 1;
        }
      });
      if (supReadyItems > 0) {
        itemsReadyToReorder += supReadyItems;
        suppliersWithReorderItems += 1;
      }
      totalPriceHikes += sup.priceHikeCount;
    });

    const supplierCount = mergedSuppliers.length;
    return {
      supplierCount,
      suppliersWithBalance,
      settledSuppliers: Math.max(0, supplierCount - suppliersWithBalance),
      overdueSuppliers,
      overdueInvoices,
      itemsReadyToReorder,
      suppliersWithReorderItems,
      totalPriceHikes,
    };
  }, [mergedSuppliers, pausedRestockItems]);

  const filteredSuppliers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const isPausedForSort = (supplierName: string, itemKey: string) =>
      Boolean(pausedRestockItems[getSupplierItemTrackingKey(supplierName, itemKey)]);

    const list = mergedSuppliers.filter((sup) => {
      if (balanceFilter === 'owing' && sup.unpaidBalance <= 0) return false;
      if (balanceFilter === 'overdue' && sup.overdueCount === 0) return false;
      if (balanceFilter === 'settled' && sup.unpaidBalance > 0) return false;
      if (
        balanceFilter === 'reorder' &&
        getForecastCount(sup, isPausedForSort) === 0
      ) {
        return false;
      }
      if (!q) return true;
      return (
        sup.name.toLowerCase().includes(q) ||
        sup.category.toLowerCase().includes(q) ||
        sup.phone.toLowerCase().includes(q) ||
        sup.accountCode.toLowerCase().includes(q)
      );
    });

    const sorted = [...list].sort((a, b) => {
      let diff = 0;
      if (sortField === 'name') {
        diff = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
        return sortDirection === 'asc' ? diff : -diff;
      }
      if (sortField === 'owing') diff = a.unpaidBalance - b.unpaidBalance;
      else if (sortField === 'total') diff = a.totalInvoiced - b.totalInvoiced;
      else if (sortField === 'invoices') diff = a.invoiceCount - b.invoiceCount;
      if (diff !== 0) return sortDirection === 'desc' ? -diff : diff;
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });

    return [...sorted].sort((a, b) =>
      compareSuppliersByForecastDesc(a, b, isPausedForSort),
    );
  }, [
    mergedSuppliers,
    searchQuery,
    balanceFilter,
    sortField,
    sortDirection,
    pausedRestockItems,
  ]);

  const hiddenSuppliersList = useMemo(() => {
    const keys = Array.from(
      new Set(
        deletedSuppliers.map((k) => normalizeSupplierKey(k)).filter(Boolean),
      ),
    );
    return keys
      .map((deletedKey) => {
        const matchingReceipts = invoices.filter((inv) => {
          const directKey = normalizeSupplierKey(inv.supplier);
          const mergedKey = normalizeSupplierKey(
            String(
              inv.mergedFromSupplierKey || inv.mergedFromSupplierName || '',
            ),
          );
          return directKey === deletedKey || mergedKey === deletedKey;
        });
        const sortedReceipts = [...matchingReceipts].sort((a, b) => {
          const diff = parseInvoiceMs(b.date) - parseInvoiceMs(a.date);
          if (diff !== 0) return diff;
          return (b.createdAtMs || 0) - (a.createdAtMs || 0);
        });
        const metaName = deletedSupplierMeta?.[deletedKey]?.name
          ? String(deletedSupplierMeta[deletedKey].name).trim()
          : '';
        const mergedFromName = sortedReceipts.find((r) =>
          Boolean(r.mergedFromSupplierName),
        )?.mergedFromSupplierName;
        const unmigratedName = sortedReceipts.find((r) => {
          const n = String(r.supplier || '').trim();
          return (
            n &&
            n !== 'Unknown Supplier' &&
            normalizeSupplierKey(n) === deletedKey
          );
        })?.supplier;
        const displayName =
          metaName ||
          (mergedFromName ? String(mergedFromName).trim() : '') ||
          (unmigratedName ? String(unmigratedName).trim() : '') ||
          deletedKey.toUpperCase();
        let unpaidCount = 0;
        let totalOwing = 0;
        for (const inv of matchingReceipts) {
          if (inv.status !== 'paid') {
            unpaidCount += 1;
            totalOwing += convertCurrency(
              Number(inv.total) || 0,
              inv.currency,
              currency,
              usdRates,
            );
          }
        }
        return {
          key: deletedKey,
          displayName,
          invoiceCount: matchingReceipts.length,
          unpaidCount,
          totalOwing,
        };
      })
      .sort((a, b) =>
        a.displayName.localeCompare(b.displayName, undefined, {
          sensitivity: 'base',
        }),
      );
  }, [deletedSuppliers, deletedSupplierMeta, invoices, currency, usdRates]);

  const filteredHiddenSuppliers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return hiddenSuppliersList;
    return hiddenSuppliersList.filter(
      (h) =>
        h.displayName.toLowerCase().includes(q) ||
        h.key.toLowerCase().includes(q),
    );
  }, [hiddenSuppliersList, searchQuery]);

  const fmtMoney = (n: number, cur = currency) =>
    `${cur} ${n.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const getSelectionKey = (supKey: string, itemKey: string) =>
    `${supKey}::${itemKey}`;

  const toggleItemSelected = (supKey: string, item: AggregatedItem) => {
    const k = getSelectionKey(supKey, item.key);
    setSelectedOrderItems((prev) => {
      const cur = prev[k];
      return {
        ...prev,
        [k]: {
          selected: !cur?.selected,
          quantity: cur?.quantity ?? '',
        },
      };
    });
  };

  const updateItemOrderQty = (
    supKey: string,
    _item: AggregatedItem,
    rawVal: string,
  ) => {
    const k = getSelectionKey(supKey, _item.key);
    setSelectedOrderItems((prev) => ({
      ...prev,
      [k]: {
        selected: rawVal.trim() !== '' ? true : (prev[k]?.selected ?? false),
        quantity: rawVal,
      },
    }));
  };

  const isItemPaused = (supplierName: string, itemKey: string) =>
    Boolean(pausedRestockItems[getSupplierItemTrackingKey(supplierName, itemKey)]);

  const persistPausedMap = async (
    nextPaused: Record<string, number>,
    trackingKey?: string,
  ) => {
    setPausedSyncError(null);
    pendingRetryMapRef.current = { map: nextPaused, trackingKey };
    try {
      await savePausedRestockItems(uid, nextPaused, trackingKey);
      pendingRetryMapRef.current = null;
    } catch (err: unknown) {
      const fbErr = err as { code?: string; message?: string };
      const code = fbErr?.code || fbErr?.message || 'unknown';
      console.error('[SuppliersTab] Restocking sync failed:', {
        code,
        message: fbErr?.message || String(err),
        trackingKey: trackingKey || null,
        uid,
      });
      setPausedSyncError(code);
    }
  };

  const handleToggleNotRestocking = (
    sup: MergedSupplier,
    item: AggregatedItem,
  ) => {
    const trackingKey = getSupplierItemTrackingKey(sup.name, item.key);
    const currentlyPaused = Boolean(pausedRestockItems[trackingKey]);
    const nextPaused = { ...pausedRestockItems };

    if (currentlyPaused) {
      delete nextPaused[trackingKey];
    } else {
      nextPaused[trackingKey] = Date.now();
      const selKey = getSelectionKey(sup.key, item.key);
      setSelectedOrderItems((prev) => {
        if (!prev[selKey]?.selected) return prev;
        return {
          ...prev,
          [selKey]: { ...prev[selKey], selected: false },
        };
      });
    }

    onPausedRestockChange(nextPaused);
    void persistPausedMap(nextPaused, trackingKey);
  };

  const handleDismissPriceHike = (supKey: string, item: AggregatedItem) => {
    const ackKey = getPriceHikeAckKey(
      supKey,
      item.key,
      item.rawLatestUnitPrice,
    );
    const next = { ...dismissedPriceHikes, [ackKey]: Date.now() };
    onDismissedPriceHikesChange(next);
    void saveDismissedPriceHikes(uid, next);
  };

  const handleDismissAllPriceHikes = (
    supKey: string,
    items: AggregatedItem[],
  ) => {
    if (items.length === 0) return;
    const now = Date.now();
    const next = { ...dismissedPriceHikes };
    items.forEach((it) => {
      next[getPriceHikeAckKey(supKey, it.key, it.rawLatestUnitPrice)] = now;
    });
    onDismissedPriceHikesChange(next);
    void saveDismissedPriceHikes(uid, next);
  };

  const toggleSelectAllForSupplier = (
    supName: string,
    supKey: string,
    visibleItems: AggregatedItem[],
  ) => {
    const selectableItems = visibleItems.filter(
      (it) => !isItemPaused(supName, it.key),
    );
    if (selectableItems.length === 0) return;
    const allSelected = selectableItems.every(
      (it) => selectedOrderItems[getSelectionKey(supKey, it.key)]?.selected,
    );
    setSelectedOrderItems((prev) => {
      const next = { ...prev };
      selectableItems.forEach((it) => {
        const k = getSelectionKey(supKey, it.key);
        next[k] = {
          selected: !allSelected,
          quantity: next[k]?.quantity ?? '',
        };
      });
      return next;
    });
  };

  const handleSendWhatsApp = (sup: MergedSupplier) => {
    const selectedItems = sup.items.filter(
      (it) =>
        !isItemPaused(sup.name, it.key) &&
        selectedOrderItems[getSelectionKey(sup.key, it.key)]?.selected,
    );

    let message = '';
    if (selectedItems.length > 0) {
      const lines = selectedItems
        .map((it) => {
          const itemName =
            lang === 'zh' ? it.nameZh || it.nameEn : it.nameEn || it.nameZh;
          const rawQty =
            selectedOrderItems[getSelectionKey(sup.key, it.key)]?.quantity ??
            '';
          const qty = Math.max(1, Number(rawQty) || 1);
          return `• ${itemName} x${qty}`;
        })
        .join('\n');
      message = s.whatsappRestockTemplate
        .replace('{supplier}', sup.name)
        .replace('{items}', lines);
    } else {
      message = s.whatsappGreetingTemplate.replace('{supplier}', sup.name);
    }

    const cleanPhone = (sup.whatsapp || sup.phone).replace(/[^\d]/g, '');
    const url = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleSavedSupplier = (saved: SupplierProfileRecord) => {
    const exists = savedSuppliers.some((item) => item.id === saved.id);
    if (exists) {
      onSuppliersChange(
        savedSuppliers.map((item) => (item.id === saved.id ? saved : item)),
      );
    } else {
      onSuppliersChange([saved, ...savedSuppliers]);
    }
    const savedKey = normalizeSupplierKey(saved.name);
    if (
      !saved.separateAccount &&
      savedKey &&
      onDeletedSuppliersChange &&
      deletedSuppliers.some((k) => normalizeSupplierKey(k) === savedKey)
    ) {
      onDeletedSuppliersChange(
        deletedSuppliers.filter((k) => normalizeSupplierKey(k) !== savedKey),
      );
    }
  };

  const handleDeletedSupplier = (
    deletedId: string,
    deletedName?: string,
    extraKeys: string[] = [],
  ) => {
    const deletedKey = normalizeSupplierKey(deletedName || '');
    const keySet = new Set(
      [
        deletedKey,
        ...extraKeys.map((k) => normalizeSupplierKey(k)).filter(Boolean),
      ].filter(Boolean),
    );
    onSuppliersChange(
      savedSuppliers.filter(
        (item) =>
          item.id !== deletedId &&
          !keySet.has(normalizeSupplierKey(item.name)),
      ),
    );
    if (keySet.size > 0 && onDeletedSuppliersChange) {
      const next = Array.from(
        new Set([
          ...deletedSuppliers.map((k) => normalizeSupplierKey(k)).filter(Boolean),
          ...Array.from(keySet),
        ]),
      );
      onDeletedSuppliersChange(next);
    }
  };

  const handleDeleteSupplierRow = (sup: MergedSupplier) => {
    if (deletingSupplierKey) return;
    setDeleteError(null);
    setPendingDeleteSupplier(sup);
  };

  const handleConfirmDeleteSupplier = async () => {
    const sup = pendingDeleteSupplier;
    if (!sup || deletingSupplierKey) return;
    const prevSavedSuppliers = savedSuppliers;
    const prevDeletedSuppliers = deletedSuppliers;
    const extraKeys = Array.from(
      new Set(
        [
          sup.key,
          normalizeSupplierKey(sup.name),
          ...(Array.isArray(sup.aliases) ? sup.aliases : []).map((a) =>
            normalizeSupplierKey(a),
          ),
          ...sup.invoices.map((inv) => normalizeSupplierKey(inv.supplier)),
        ].filter(Boolean),
      ),
    );
    setDeleteError(null);
    setDeletingSupplierKey(sup.key);
    setPendingDeleteSupplier(null);
    handleDeletedSupplier(sup.id, sup.name, extraKeys);
    if (sup.logoUrl) {
      void deleteSupplierLogoFile(sup.logoUrl);
    }
    try {
      await deleteSupplierProfile(uid, sup.id, sup.name, {
        accountNumber: sup.accountCode || '',
        creditTerms: sup.creditTerms || '',
        category: sup.category || '',
        aliases: extraKeys,
      });
    } catch (err) {
      onSuppliersChange(prevSavedSuppliers);
      if (onDeletedSuppliersChange) {
        onDeletedSuppliersChange(prevDeletedSuppliers);
      }
      setDeleteError(
        err instanceof Error && err.message
          ? err.message
          : lang === 'zh'
            ? '删除供应商失败，请重试。'
            : 'Failed to delete supplier. Please try again.',
      );
    } finally {
      setDeletingSupplierKey(null);
    }
  };

  const handleOpenMergeModal = (sup: MergedSupplier) => {
    setMergingSupplier(sup);
    setMergeTargetKey('');
    setMergeSearchQuery('');
    setMergeError(null);
  };

  const handleRestoreHiddenSupplier = async (hiddenSup: {
    key: string;
    displayName: string;
  }) => {
    if (restoringSupplierKey) return;
    const targetKey = normalizeSupplierKey(hiddenSup.key);
    if (!targetKey) return;
    setRestoringSupplierKey(targetKey);
    setDeleteError(null);
    const prevDeleted = [...deletedSuppliers];
    const prevFilter = balanceFilter;
    if (onDeletedSuppliersChange) {
      const next = deletedSuppliers.filter(
        (k) => normalizeSupplierKey(k) !== targetKey,
      );
      onDeletedSuppliersChange(next);
      if (next.length === 0 && balanceFilter === 'hidden') {
        setBalanceFilter('all');
      }
    }
    try {
      const result = await restoreDeletedSupplier({
        uid,
        supplierKey: targetKey,
        displayName: hiddenSup.displayName,
        receipts: invoices,
      });
      onSupplierRestored?.(result);
    } catch (err) {
      onDeletedSuppliersChange?.(prevDeleted);
      setBalanceFilter(prevFilter);
      setDeleteError(
        formatFriendlyErrorMessage(
          err,
          lang === 'zh'
            ? '恢复供应商失败，请重试。'
            : 'Failed to restore supplier. Please try again.',
          lang,
        ),
      );
    } finally {
      setRestoringSupplierKey(null);
    }
  };

  const handleConfirmMergeSuppliers = async () => {
    if (!mergingSupplier || !mergeTargetKey || mergingSaving) return;
    const targetSup = mergedSuppliers.find((s) => s.key === mergeTargetKey);
    if (!targetSup || targetSup.key === mergingSupplier.key) return;

    setMergingSaving(true);
    setMergeError(null);
    try {
      const result = await mergeSupplierProfiles({
        uid,
        sourceSupplier: {
          id: mergingSupplier.id,
          name: mergingSupplier.name,
          category: mergingSupplier.category,
          phone: mergingSupplier.phone,
          whatsapp: mergingSupplier.whatsapp,
          accountCode: mergingSupplier.accountCode,
          creditTerms: mergingSupplier.creditTerms,
          notes: mergingSupplier.notes,
          logoUrl: mergingSupplier.logoUrl,
          colorCode: mergingSupplier.colorCode,
          aliases: mergingSupplier.aliases,
        },
        targetSupplier: {
          id: targetSup.id,
          name: targetSup.name,
          category: targetSup.category,
          phone: targetSup.phone,
          whatsapp: targetSup.whatsapp,
          accountCode: targetSup.accountCode,
          creditTerms: targetSup.creditTerms,
          notes: targetSup.notes,
          logoUrl: targetSup.logoUrl,
          colorCode: targetSup.colorCode,
          aliases: targetSup.aliases,
        },
        receipts: invoices,
      });

      const sourceKey = normalizeSupplierKey(mergingSupplier.name);
      const nextSaved = savedSuppliers.filter(
        (item) =>
          item.id !== mergingSupplier.id &&
          (!sourceKey || normalizeSupplierKey(item.name) !== sourceKey),
      );
      const targetExistsIdx = nextSaved.findIndex(
        (item) =>
          item.id === result.targetSupplier.id ||
          normalizeSupplierKey(item.name) ===
            normalizeSupplierKey(result.targetSupplier.name),
      );
      if (targetExistsIdx >= 0) {
        nextSaved[targetExistsIdx] = result.targetSupplier;
      } else {
        nextSaved.unshift(result.targetSupplier);
      }
      onSuppliersChange(nextSaved);

      if (result.deletedKey && onDeletedSuppliersChange) {
        onDeletedSuppliersChange(
          Array.from(
            new Set([
              ...deletedSuppliers
                .map((k) => normalizeSupplierKey(k))
                .filter(Boolean),
              result.deletedKey,
            ]),
          ),
        );
      }

      onInvoicesMerged?.(result.updatedReceiptIds, result.targetSupplier);
      setMergingSupplier(null);
      setMergeTargetKey('');
      setMergeSearchQuery('');
    } catch (err) {
      setMergeError(
        formatFriendlyErrorMessage(
          err,
          lang === 'zh'
            ? '合并供应商失败，请重试。'
            : 'Failed to merge suppliers. Please try again.',
          lang,
        ),
      );
    } finally {
      setMergingSaving(false);
    }
  };

  const handleOpenRowLogoPicker = (sup: MergedSupplier) => {
    pendingLogoSupplierRef.current = sup;
    logoInputRef.current?.click();
  };

  const handleRowLogoFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const sup = pendingLogoSupplierRef.current;
    pendingLogoSupplierRef.current = null;
    if (!file || !sup) return;

    setUploadingLogoKey(sup.key);
    try {
      const previousLogoUrl = String(sup.logoUrl || '').trim();
      const targetId =
        sup.id && !String(sup.id).startsWith('sup-auto-')
          ? sup.id
          : `sup-${Date.now()}`;
      const resized = await resizeSupplierLogoFile(file, 256);
      const uploadedUrl = await uploadSupplierLogo(uid, targetId, resized);
      const saved = await saveSupplierProfile(uid, {
        id: targetId,
        name: sup.name,
        category: sup.category,
        phone: sup.phone,
        whatsapp: sup.whatsapp,
        accountCode: sup.accountNumber || sup.accountCode || '',
        ...(sup.accountNumber || sup.accountCode
          ? { accountNumber: sup.accountNumber || sup.accountCode }
          : {}),
        creditTerms: sup.creditTerms,
        notes: sup.notes,
        logoUrl: uploadedUrl,
        colorCode: sup.colorCode || getSupplierColorCode(sup.name),
      });
      if (previousLogoUrl && previousLogoUrl !== uploadedUrl.trim()) {
        void deleteSupplierLogoFile(previousLogoUrl);
      }
      handleSavedSupplier(saved);
    } catch (err) {
      console.error('[SuppliersTab] Failed to upload supplier logo:', err);
    } finally {
      setUploadingLogoKey(null);
    }
  };

  const handleDeleteRowLogo = async (sup: MergedSupplier) => {
    const previousLogoUrl = String(sup.logoUrl || '').trim();
    if (!previousLogoUrl) return;
    setUploadingLogoKey(sup.key);
    try {
      const targetId =
        sup.id && !String(sup.id).startsWith('sup-auto-')
          ? sup.id
          : `sup-${Date.now()}`;
      const resolvedColor = sup.colorCode || getSupplierColorCode(sup.name);
      const saved = await saveSupplierProfile(uid, {
        id: targetId,
        name: sup.name,
        category: sup.category,
        phone: sup.phone,
        whatsapp: sup.whatsapp,
        accountCode: sup.accountNumber || sup.accountCode || '',
        ...(sup.accountNumber || sup.accountCode
          ? { accountNumber: sup.accountNumber || sup.accountCode }
          : {}),
        creditTerms: sup.creditTerms,
        notes: sup.notes,
        logoUrl: '',
        colorCode: resolvedColor,
      });
      handleSavedSupplier(saved);
      void deleteSupplierLogoFile(previousLogoUrl);
    } catch (err) {
      console.error('[SuppliersTab] Failed to delete supplier logo:', err);
    } finally {
      setUploadingLogoKey(null);
    }
  };

  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white/95 p-4 shadow-xs sm:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-[#3B6E9C]" />
            <h2 className="text-base font-bold text-[#0F172A]">{s.title}</h2>
          </div>
          <p className="mt-0.5 text-xs text-[#64748B]">{s.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => setEditingSupplier({})}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#3B6E9C] px-3.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#2F5A82] cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{s.addSupplierBtn}</span>
        </button>
      </div>

      {/* Summary Metrics */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setBalanceFilter('all')}
          aria-pressed={balanceFilter === 'all'}
          className={`rounded-xl border px-4 py-3 text-left transition cursor-pointer ${
            balanceFilter === 'all'
              ? 'border-indigo-400 bg-indigo-100/80 ring-2 ring-indigo-300'
              : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-indigo-300'
          }`}
        >
          <p
            className={`text-[11px] font-semibold ${
              balanceFilter === 'all' ? 'text-indigo-800' : 'text-[#64748B]'
            }`}
          >
            {s.totalSuppliersLabel}
          </p>
          <p
            className={`mt-0.5 font-mono text-base font-extrabold tabular-nums ${
              balanceFilter === 'all' ? 'text-indigo-950' : 'text-[#0F172A]'
            }`}
          >
            {summaryMetrics.supplierCount}
          </p>
        </button>
        <button
          type="button"
          onClick={() =>
            setBalanceFilter((prev) => (prev === 'owing' ? 'all' : 'owing'))
          }
          aria-pressed={balanceFilter === 'owing'}
          className={`rounded-xl border px-4 py-3 text-left transition cursor-pointer ${
            balanceFilter === 'owing'
              ? 'border-amber-400 bg-amber-100/80 ring-2 ring-amber-300'
              : 'border-amber-200/80 bg-amber-50/40 hover:border-amber-300'
          }`}
        >
          <p className="text-[11px] font-semibold text-amber-800">
            {s.suppliersWithBalanceLabel}
          </p>
          <p className="mt-0.5 whitespace-nowrap font-mono text-base font-extrabold text-amber-950 tabular-nums">
            {s.ofTotalSuppliersSub
              .replace('{count}', String(summaryMetrics.suppliersWithBalance))
              .replace('{total}', String(summaryMetrics.supplierCount))}
          </p>
          <p className="mt-0.5 text-[10.5px] font-medium text-amber-700 tabular-nums">
            {s.settledSuppliersSub.replace(
              '{count}',
              String(summaryMetrics.settledSuppliers),
            )}
          </p>
        </button>
        <button
          type="button"
          onClick={() =>
            setBalanceFilter((prev) => (prev === 'overdue' ? 'all' : 'overdue'))
          }
          aria-pressed={balanceFilter === 'overdue'}
          className={`rounded-xl border px-4 py-3 text-left transition cursor-pointer ${
            balanceFilter === 'overdue'
              ? 'border-rose-400 bg-rose-100/80 ring-2 ring-rose-300'
              : 'border-rose-200/80 bg-rose-50/40 hover:border-rose-300'
          }`}
        >
          <p className="text-[11px] font-semibold text-rose-700">
            {s.overdueSuppliersLabel}
          </p>
          <p className="mt-0.5 whitespace-nowrap font-mono text-base font-extrabold text-rose-900 tabular-nums">
            {summaryMetrics.overdueSuppliers}
          </p>
          <p className="mt-0.5 text-[10.5px] font-medium text-rose-700 tabular-nums">
            {s.overdueInvoicesCountSub.replace(
              '{count}',
              String(summaryMetrics.overdueInvoices),
            )}
          </p>
        </button>
        <button
          type="button"
          onClick={() =>
            setBalanceFilter((prev) => (prev === 'reorder' ? 'all' : 'reorder'))
          }
          aria-pressed={balanceFilter === 'reorder'}
          className={`rounded-xl border px-4 py-3 text-left transition cursor-pointer ${
            balanceFilter === 'reorder'
              ? 'border-sky-400 bg-sky-100/80 ring-2 ring-sky-300'
              : 'border-sky-200/90 bg-sky-50/50 hover:border-sky-300'
          }`}
        >
          <p className="text-[11px] font-semibold text-sky-800">
            {s.itemsReadyToReorderLabel}
          </p>
          <p className="mt-0.5 whitespace-nowrap font-mono text-base font-extrabold text-sky-950 tabular-nums">
            {summaryMetrics.itemsReadyToReorder}
          </p>
          <p className="mt-0.5 text-[10.5px] font-medium text-sky-800 tabular-nums">
            {s.acrossSuppliersSub.replace(
              '{count}',
              String(summaryMetrics.suppliersWithReorderItems),
            )}
          </p>
        </button>
      </div>

      {/* Search, Filter & Sort Row */}
      <div className="mt-3.5 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full min-w-0 lg:max-w-xs lg:flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              lang === 'zh'
                ? `搜索 ${Number.isFinite(mergedSuppliers.length) && mergedSuppliers.length > 0 ? mergedSuppliers.length : 0} 个供应商`
                : `Search ${Number.isFinite(mergedSuppliers.length) && mergedSuppliers.length > 0 ? mergedSuppliers.length : 0} Suppliers`
            }
            className="h-8 w-full min-w-0 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] pl-8.5 pr-9 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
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

        <div className="flex w-full flex-wrap items-center justify-end gap-2 lg:w-auto">
          <div className="flex shrink-0 items-center gap-1.5">
            {hiddenSuppliersList.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setBalanceFilter((prev) => (prev === 'hidden' ? 'all' : 'hidden'))
                }
                aria-pressed={balanceFilter === 'hidden'}
                className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-[11px] font-bold transition cursor-pointer ${
                  balanceFilter === 'hidden'
                    ? 'border-[#3B6E9C] bg-[#3B6E9C] text-white'
                    : 'border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1] hover:text-[#0F172A]'
                }`}
              >
                <span>
                  {lang === 'zh'
                    ? `已隐藏 (${hiddenSuppliersList.length})`
                    : `Hidden (${hiddenSuppliersList.length})`}
                </span>
              </button>
            )}
            <div className="relative inline-flex items-center">
              <select
                value={sortField}
                aria-label={lang === 'zh' ? '排序方式' : 'Sort suppliers by'}
                onChange={(e) => {
                  const next = e.target.value as
                    | 'owing'
                    | 'total'
                    | 'invoices'
                    | 'name';
                  setSortField(next);
                  setSortDirection(next === 'name' ? 'asc' : 'desc');
                }}
                className="h-8 appearance-none whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white pl-3 pr-8 text-[11px] font-bold text-[#0F172A] transition hover:border-[#CBD5E1] focus:border-[#3B6E9C] focus:outline-none cursor-pointer"
              >
                <option value="owing">{s.sortOwing}</option>
                <option value="total">{s.sortTotal}</option>
                <option value="invoices">{s.sortInvoices}</option>
                <option value="name">{s.sortName}</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
            </div>
            <button
              type="button"
              onClick={() =>
                setSortDirection((prev) => (prev === 'desc' ? 'asc' : 'desc'))
              }
              aria-label={sortDirection === 'desc' ? 'Sort descending' : 'Sort ascending'}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#3B6E9C]/30 bg-[#F0F9FF] text-[#3B6E9C] transition hover:bg-[#3B6E9C] hover:text-white cursor-pointer"
            >
              {sortDirection === 'desc' ? (
                <ArrowDown className="h-3.5 w-3.5" />
              ) : (
                <ArrowUp className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Suppliers List */}
      {deleteError && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800">
          <span>{deleteError}</span>
          <button
            type="button"
            onClick={() => setDeleteError(null)}
            className="shrink-0 rounded-md p-1 text-rose-700 hover:bg-rose-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {pausedSyncError && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900">
          <span>
            {lang === 'zh'
              ? `部分“暂停补货”状态尚未同步至云端 (${pausedSyncError})，已保存至本地。`
              : `Could not sync restocking status to cloud (${pausedSyncError}). Saved locally.`}
          </span>
          <button
            type="button"
            onClick={() => {
              const target = pendingRetryMapRef.current;
              void persistPausedMap(
                target?.map ?? pausedRestockItems,
                target?.trackingKey,
              );
            }}
            className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
          >
            {lang === 'zh' ? '重试' : 'Retry'}
          </button>
        </div>
      )}
      {((balanceFilter === 'hidden' && filteredHiddenSuppliers.length > 0) ||
        (balanceFilter !== 'hidden' && filteredSuppliers.length > 0)) && (
        <div className="mt-4 hidden lg:grid lg:grid-cols-[minmax(0,1fr)_448px_96px_138px] lg:items-center lg:gap-4 px-4 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
          <div className="grid grid-cols-[82px_minmax(0,1fr)] items-center gap-2">
            <span>{lang === 'zh' ? '账户#' : 'ACCOUNT#'}</span>
            <span>{s.sortName}</span>
          </div>
          <div className="grid grid-cols-[175px_125px_100px] gap-6">
            <span className="whitespace-nowrap">{s.amountOwingLabel}</span>
            <span className="whitespace-nowrap">{s.unpaidInvoicesLabel}</span>
            <span className="whitespace-nowrap">
              {balanceFilter === 'hidden'
                ? lang === 'zh'
                  ? '总发票数'
                  : 'TOTAL INVOICES'
                : s.creditTermsFullLabel}
            </span>
          </div>
          <span aria-hidden="true" />
          <span className="text-right">
            {lang === 'zh' ? '操作' : 'ACTIONS'}
          </span>
        </div>
      )}
      {balanceFilter === 'hidden' ? (
        <div
          className={
            filteredHiddenSuppliers.length > 0
              ? 'mt-1.5 space-y-2.5'
              : 'mt-4 space-y-2.5'
          }
        >
          {filteredHiddenSuppliers.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#64748B]">
              {lang === 'zh'
                ? '暂无已隐藏的供应商。'
                : 'No hidden suppliers.'}
            </p>
          ) : (
            filteredHiddenSuppliers.map((hiddenSup) => {
              const isRestoring = restoringSupplierKey === hiddenSup.key;
              return (
                <div
                  key={hiddenSup.key}
                  className="overflow-visible rounded-2xl border border-[#E2E8F0] bg-white transition hover:border-[#CBD5E1]"
                >
                  <div className="flex flex-col gap-3 px-3.5 py-3 sm:px-4 sm:py-3.5 lg:grid lg:grid-cols-[minmax(0,1fr)_448px_96px_138px] lg:items-center lg:gap-4">
                    <div className="flex min-w-0 flex-1 items-center gap-2.5 lg:grid lg:grid-cols-[82px_minmax(0,1fr)] lg:items-center lg:gap-2">
                      <div className="hidden lg:block min-w-0">
                        <span className="text-slate-400 font-medium">—</span>
                      </div>
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <SupplierLogoBox
                          name={hiddenSup.displayName}
                          uploading={false}
                        />
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate text-sm font-bold text-[#0F172A]">
                            {hiddenSup.displayName}
                          </h3>
                          <p className="mt-0.5 text-[11px] text-[#64748B]">
                            {lang === 'zh'
                              ? '已隐藏 · 可随时恢复'
                              : 'Hidden · Available to restore'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3 lg:grid-cols-[175px_125px_100px] lg:gap-6">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] lg:hidden">
                          {s.amountOwingLabel}
                        </p>
                        <p
                          className={`whitespace-nowrap font-mono text-[13px] font-extrabold tabular-nums ${
                            hiddenSup.totalOwing > 0
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {fmtMoney(hiddenSup.totalOwing)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] lg:hidden">
                          {s.unpaidInvoicesLabel}
                        </p>
                        <p className="font-mono text-[13px] font-bold text-[#0F172A] tabular-nums">
                          {hiddenSup.unpaidCount}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] lg:hidden">
                          {lang === 'zh' ? '总发票数' : 'TOTAL INVOICES'}
                        </p>
                        <p className="font-mono text-[13px] font-bold text-[#0F172A] tabular-nums">
                          {hiddenSup.invoiceCount}
                        </p>
                      </div>
                    </div>

                    <div className="hidden lg:block" aria-hidden="true" />

                    <div className="flex shrink-0 items-center lg:justify-end">
                      <button
                        type="button"
                        disabled={isRestoring}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleRestoreHiddenSupplier(hiddenSup);
                        }}
                        className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#3B6E9C] bg-[#3B6E9C] px-3 text-[11px] font-bold text-white shadow-2xs transition hover:bg-[#2F5A82] cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {isRestoring
                            ? lang === 'zh'
                              ? '恢复中...'
                              : 'Restoring...'
                            : lang === 'zh'
                              ? '恢复'
                              : 'Restore'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
      <div className={filteredSuppliers.length > 0 ? 'mt-1.5 space-y-2.5' : 'mt-4 space-y-2.5'}>
        {filteredSuppliers.length === 0 ? (
          mergedSuppliers.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#64748B]">
              {s.noSuppliers}
            </p>
          ) : (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[#E2E8F0] bg-white py-10 text-center">
              <p className="text-sm font-semibold text-[#0F172A]">
                {lang === 'zh'
                  ? '没有匹配当前搜索或筛选条件的供应商'
                  : 'No suppliers match your search or filter'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setBalanceFilter('all');
                }}
                className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#3B6E9C] transition hover:border-[#3B6E9C] hover:bg-[#F0F9FF] focus-visible:outline-2 focus-visible:outline-[#3B6E9C] cursor-pointer"
              >
                {lang === 'zh' ? '重置筛选' : 'Reset filters'}
              </button>
            </div>
          )
        ) : (
          filteredSuppliers.map((sup) => {
            const rawAccountCode = String(sup.accountCode || '').trim();
            const displayAccountCode =
              rawAccountCode && rawAccountCode.toUpperCase() !== 'AUTO'
                ? rawAccountCode
                : '';
            const isExpanded = Boolean(expandedKeys[sup.key]);
            const activeSubTab = detailSubTab[sup.key] || 'items';
            const showHikesOnly = Boolean(showHikesOnlyBySupplier[sup.key]);
            const showCheckPriceOnly = Boolean(showCheckPriceOnlyBySupplier[sup.key]);
            const checkPriceItems = sup.items.filter((it) => Boolean(it.hasCheckPrice));
            const baseItems = showHikesOnly
              ? sup.items.filter((it) => it.hasPriceHike)
              : showCheckPriceOnly && checkPriceItems.length > 0
                ? checkPriceItems
                : sup.items;
            const visibleItems = [...baseItems].sort((a, b) => {
              const pausedA = isItemPaused(sup.name, a.key);
              const pausedB = isItemPaused(sup.name, b.key);
              if (pausedA !== pausedB) return pausedA ? 1 : -1;
              const fcA = Boolean(a.forecast?.meetsForecastThreshold);
              const fcB = Boolean(b.forecast?.meetsForecastThreshold);
              if (fcA !== fcB) return fcA ? -1 : 1;
              const qtyDiff = (Number(b.totalQty) || 0) - (Number(a.totalQty) || 0);
              if (qtyDiff !== 0) return qtyDiff;
              const countDiff = (Number(b.orderCount) || 0) - (Number(a.orderCount) || 0);
              if (countDiff !== 0) return countDiff;
              const spentDiff = (Number(b.totalSpent) || 0) - (Number(a.totalSpent) || 0);
              if (spentDiff !== 0) return spentDiff;
              const labelA = String(a.nameEn || a.nameZh || a.key || '');
              const labelB = String(b.nameEn || b.nameZh || b.key || '');
              return labelA.localeCompare(labelB);
            });
            const selectedCount = sup.items.filter(
              (it) =>
                !isItemPaused(sup.name, it.key) &&
                selectedOrderItems[getSelectionKey(sup.key, it.key)]?.selected,
            ).length;
            const selectableVisibleItems = visibleItems.filter(
              (it) => !isItemPaused(sup.name, it.key),
            );
            const visibleSelectedCount = selectableVisibleItems.filter(
              (it) =>
                selectedOrderItems[getSelectionKey(sup.key, it.key)]?.selected,
            ).length;
            const allVisibleSelected =
              selectableVisibleItems.length > 0 &&
              visibleSelectedCount === selectableVisibleItems.length;
            const someVisibleSelected =
              visibleSelectedCount > 0 && !allVisibleSelected;
            const hikedItems = sup.items.filter((it) => it.hasPriceHike);
            const dueCount = getForecastCount(sup, isItemPaused);
            const forecastReadyCount =
              dueCount === 0 ? getForecastReadyCount(sup, isItemPaused) : 0;

            return (
              <div
                key={sup.key}
                className="overflow-visible rounded-2xl border border-[#E2E8F0] bg-white transition hover:border-[#CBD5E1]"
              >
                <div className="flex flex-col gap-3 px-3.5 py-3 sm:px-4 sm:py-3.5 lg:grid lg:grid-cols-[minmax(0,1fr)_448px_96px_138px] lg:items-center lg:gap-4">
                  {/* Left: Account# + Supplier Identity */}
                  <div className="flex min-w-0 flex-1 items-center gap-2.5 lg:grid lg:grid-cols-[82px_minmax(0,1fr)] lg:items-center lg:gap-2">
                    <div className="hidden lg:block min-w-0">
                      {displayAccountCode ? (
                        <span className="inline-block max-w-full truncate rounded-md bg-[#F1F5F9] px-2 py-0.5 font-mono text-xs font-semibold text-[#475569] tabular-nums">
                          {displayAccountCode}
                        </span>
                      ) : (
                        <span className="text-slate-400 font-medium">—</span>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <SupplierLogoBox
                        name={sup.name}
                        logoUrl={sup.logoUrl}
                        colorCode={sup.colorCode}
                        uploading={uploadingLogoKey === sup.key}
                        uploadTitle={sup.logoUrl ? s.changeLogo : s.uploadLogo}
                        deleteTitle={s.deleteLogo}
                        onClick={() => handleOpenRowLogoPicker(sup)}
                        onDelete={
                          sup.logoUrl
                            ? () => void handleDeleteRowLogo(sup)
                            : undefined
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="truncate text-sm font-bold text-[#0F172A]">
                            {sup.name}
                          </h3>
                          {displayAccountCode && (
                            <span className="rounded-md bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#475569] lg:hidden">
                              {displayAccountCode}
                            </span>
                          )}
                        </div>

                        {(sup.category || sup.notes) && (
                          <p className="mt-0.5 truncate text-[11px] text-[#64748B]">
                            {[sup.category, sup.notes].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Middle: Metrics (Total Amount Owing, Unpaid Invoices, Credit Terms) */}
                  <div className="grid grid-cols-3 gap-3 lg:grid-cols-[175px_125px_100px] lg:gap-6">
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] lg:hidden">
                        {s.amountOwingLabel}
                      </p>
                      <p
                        className={`whitespace-nowrap font-mono text-[13px] font-extrabold tabular-nums ${sup.unpaidBalance > 0
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                          }`}
                      >
                        {fmtMoney(sup.unpaidBalance)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] lg:hidden">
                        {s.unpaidInvoicesLabel}
                      </p>
                      <p className="font-mono text-[13px] font-bold text-[#0F172A] tabular-nums">
                        {sup.unpaidCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] lg:hidden">
                        {s.creditTermsFullLabel}
                      </p>
                      <p className="text-[13px] font-bold text-[#0F172A] tabular-nums">
                        {sup.creditTerms || '—'}
                      </p>
                    </div>
                  </div>

                  {/* Between Credit Terms and Actions: Edit, Merge & Delete Icon Controls */}
                  <div className="flex shrink-0 items-center justify-start gap-1 overflow-visible lg:justify-center">
                    <button
                      type="button"
                      onClick={() => setEditingSupplier(sup)}
                      aria-label={s.editBtn}
                      title={s.editBtn}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center overflow-visible rounded-lg p-1.5 leading-none text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-[#3B6E9C] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5 shrink-0" />
                    </button>
                    {mergedSuppliers.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleOpenMergeModal(sup)}
                        aria-label={
                          lang === 'zh'
                            ? `合并 ${sup.name}`
                            : `Merge ${sup.name}`
                        }
                        title={
                          lang === 'zh' ? '合并到其他供应商' : 'Merge supplier'
                        }
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center overflow-visible rounded-lg text-[#64748B] transition-colors hover:bg-[#F0F9FF] hover:text-[#3B6E9C] focus-visible:outline-2 focus-visible:outline-[#3B6E9C] cursor-pointer"
                      >
                        <GitMerge
                          className="h-4 w-4 shrink-0 overflow-visible"
                          overflow="visible"
                        />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={deletingSupplierKey === sup.key}
                      onClick={() => handleDeleteSupplierRow(sup)}
                      title={s.deleteBtn}
                      aria-label={`${s.deleteBtn} ${sup.name}`}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center overflow-visible rounded-lg p-1.5 leading-none text-[#64748B] transition-colors hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-2 focus-visible:outline-[#3B6E9C] cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5 shrink-0" />
                    </button>
                  </div>

                  {/* Right: Actions (Check Stock) */}
                  <div className="flex shrink-0 items-center lg:justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedKeys((prev) => ({
                          ...prev,
                          [sup.key]: !isExpanded,
                        }))
                      }
                      className={`relative inline-flex h-8 items-center gap-1.5 overflow-visible whitespace-nowrap rounded-lg border px-2.5 text-[11px] font-bold text-white transition focus-visible:outline-2 focus-visible:outline-[#3B6E9C] cursor-pointer ${isExpanded
                        ? 'border-[#0F1D2E] bg-[#0F1D2E] shadow-xs'
                        : 'border-[#16283D] bg-[#16283D] hover:border-[#1E3A5F] hover:bg-[#1E3A5F]'
                        }`}
                    >
                      <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {isExpanded ? s.hideInvoicesBtn : s.checkStockBtn}
                      </span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''
                          }`}
                      />
                      {dueCount > 0 ? (
                        <span className="absolute -right-2 -top-2 z-10 whitespace-nowrap rounded-full bg-rose-600 px-1.5 py-0.5 font-mono text-[10px] font-extrabold leading-none text-white shadow-xs tabular-nums">
                          {s.dueBadgeShort.replace('{count}', String(dueCount))}
                        </span>
                      ) : forecastReadyCount > 0 ? (
                        <span className="absolute -right-2 -top-2 z-10 whitespace-nowrap rounded-full bg-sky-600 px-1.5 py-0.5 font-mono text-[10px] font-extrabold leading-none text-white shadow-xs tabular-nums">
                          {lang === 'zh'
                            ? `${forecastReadyCount} 预测`
                            : `${forecastReadyCount} forecast`}
                        </span>
                      ) : null}
                    </button>
                  </div>
                </div>

                {/* Expanded Supplier Details */}
                {isExpanded && (
                  <div className="min-w-0 border-t border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:p-5">
                    {/* Price Hike Alert Banner */}
                    {hikedItems.length > 0 && (
                      <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50/80 p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-bold text-rose-800">
                            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                            <span>
                              {s.priceHikeBannerTitle} ({hikedItems.length})
                            </span>
                          </div>
                          {hikedItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                handleDismissAllPriceHikes(sup.key, hikedItems)
                              }
                              className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-bold text-rose-700 transition hover:bg-rose-100 cursor-pointer"
                            >
                              {s.dismissAllAlertsBtn}
                            </button>
                          )}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {hikedItems.map((it) => (
                            <span
                              key={`hike-${it.key}`}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-800"
                            >
                              <span>
                                {lang === 'zh'
                                  ? it.nameZh || it.nameEn
                                  : it.nameEn || it.nameZh}
                              </span>
                              <span className="font-mono text-rose-600">
                                {fmtMoney(it.previousUnitPrice || 0)} →{' '}
                                {fmtMoney(it.lastUnitPrice)} (+
                                {it.percentIncrease}%)
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleDismissPriceHike(sup.key, it)
                                }
                                title={s.acknowledgeBtn}
                                aria-label={`${s.dismissAlertBtn} ${it.nameEn}`}
                                className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full text-rose-500 transition hover:bg-rose-100 hover:text-rose-800 cursor-pointer"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Sub-Tab Switcher + WhatsApp Action Bar */}
                    <div className="mb-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setDetailSubTab((prev) => ({
                                ...prev,
                                [sup.key]: 'items',
                              }))
                            }
                            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${activeSubTab === 'items'
                              ? 'bg-[#1E293B] text-white'
                              : 'border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A]'
                              }`}
                          >
                            {s.topItemsLabel} ({sup.items.length})
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDetailSubTab((prev) => ({
                                ...prev,
                                [sup.key]: 'invoices',
                              }))
                            }
                            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${activeSubTab === 'invoices'
                              ? 'bg-[#1E293B] text-white'
                              : 'border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A]'
                              }`}
                          >
                            {s.invoicesTabLabel} ({sup.invoices.length})
                          </button>
                        </div>

                        {activeSubTab === 'items' && sup.items.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2">
                            {hikedItems.length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setShowCheckPriceOnlyBySupplier((prev) => ({
                                    ...prev,
                                    [sup.key]: false,
                                  }));
                                  setShowHikesOnlyBySupplier((prev) => ({
                                    ...prev,
                                    [sup.key]: !prev[sup.key],
                                  }));
                                }}
                                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${showHikesOnly
                                  ? 'border-rose-300 bg-rose-600 text-white'
                                  : 'border-rose-200 bg-white text-rose-700 hover:bg-rose-50'
                                  }`}
                              >
                                {s.showPriceHikesOnlyBtn} ({hikedItems.length})
                              </button>
                            )}
                            {checkPriceItems.length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setShowHikesOnlyBySupplier((prev) => ({
                                    ...prev,
                                    [sup.key]: false,
                                  }));
                                  setShowCheckPriceOnlyBySupplier((prev) => ({
                                    ...prev,
                                    [sup.key]: !prev[sup.key],
                                  }));
                                }}
                                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${showCheckPriceOnly
                                  ? 'border-amber-400 bg-amber-600 text-white'
                                  : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                  }`}
                              >
                                <AlertTriangle className="h-3 w-3" />
                                <span>
                                  {lang === 'zh'
                                    ? `仅看核对单价 (${checkPriceItems.length})`
                                    : `Check Price Only (${checkPriceItems.length})`}
                                </span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleSendWhatsApp(sup)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3 py-1.5 text-[11px] font-bold text-white shadow-xs transition hover:bg-[#15803D] cursor-pointer"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>
                                {selectedCount > 0
                                  ? `${s.sendViaWhatsappBtn} (${selectedCount})`
                                  : s.sendViaWhatsappBtn}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {activeSubTab === 'invoices' ? (
                      sup.invoices.length === 0 ? (
                        <p className="py-4 text-center text-xs text-[#64748B]">
                          {s.noSupplierInvoices}
                        </p>
                      ) : (
                        <div className="w-full min-w-0 max-h-[65vh] overflow-auto rounded-xl border border-[#E2E8F0] bg-white">
                          <table className="w-full min-w-[720px] table-fixed text-left text-xs">
                            <thead className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
                              <tr>
                                <th className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] w-28 px-3 py-2.5 text-left">
                                  {l.colDate}
                                </th>
                                <th className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] w-32 px-3 py-2.5 text-left">
                                  {l.colInvoiceNo}
                                </th>
                                <th className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] px-3 py-2.5 text-left">
                                  {l.colStatus}
                                </th>
                                <th className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] w-32 px-3 py-2.5 text-left">
                                  {l.colTotal}
                                </th>
                                <th className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] w-24 px-3 py-2.5 text-left">
                                  {l.editBtn}
                                </th>
                                <th className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] w-32 px-3 py-2.5 text-left">
                                  {l.viewInvoiceBtn}
                                </th>
                                <th className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] w-20 px-3 py-2.5 text-left">
                                  {l.itemsCountLabel}
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F1F5F9]">
                              {sup.invoices.map((inv) => {
                                const isInvExpanded = Boolean(
                                  expandedInvoiceIds[inv.id],
                                );
                                const isToggling = Boolean(
                                  togglingPaidIds[inv.id],
                                );
                                return (
                                  <Fragment key={inv.id}>
                                    <tr
                                      onClick={() => onViewInvoice(inv)}
                                      className="cursor-pointer transition-colors hover:bg-[#F8FAFC]"
                                    >
                                      <td className="w-28 px-3 py-2.5 text-left font-mono text-[#64748B] tabular-nums whitespace-nowrap">
                                        {formatDisplayDate(inv.date)}
                                      </td>
                                      <td className="w-32 truncate px-3 py-2.5 text-left font-mono text-[#475569]">
                                        {inv.invoiceNumber}
                                      </td>
                                      <td className="px-3 py-2.5 text-left">
                                        <div className="flex flex-wrap items-center justify-start gap-1.5">
                                          {(() => {
                                            const trimmedConf =
                                              inv.paymentConfirmationNumber?.trim() || '';
                                            const termsUpper = String(inv.creditTerms || '')
                                              .trim()
                                              .toUpperCase();
                                            const isCodOrCbd =
                                              termsUpper === 'COD' || termsUpper === 'CBD';
                                            return inv.status === 'paid' ? (
                                              <>
                                                <button
                                                  type="button"
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    onEditInvoice(inv);
                                                  }}
                                                  title={
                                                    lang === 'zh'
                                                      ? '点击编辑状态或付款确认号'
                                                      : 'Click to edit status or confirmation #'
                                                  }
                                                  className="inline-flex min-w-[68px] items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700 transition hover:border-emerald-300 hover:bg-emerald-100 cursor-pointer"
                                                >
                                                  {statusLabels[inv.status]}
                                                </button>
                                                {isCodOrCbd && trimmedConf && (
                                                  <span
                                                    title={
                                                      lang === 'zh'
                                                        ? `确认号 #${trimmedConf}`
                                                        : `Conf #${trimmedConf}`
                                                    }
                                                    className="inline-block max-w-[140px] truncate rounded-md border border-emerald-200/80 bg-emerald-50/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-800 tabular-nums"
                                                  >
                                                    {lang === 'zh'
                                                      ? `确认号 #${trimmedConf}`
                                                      : `Conf #${trimmedConf}`}
                                                  </span>
                                                )}
                                              </>
                                            ) : (
                                              <>
                                                <span
                                                  className={`inline-flex min-w-[68px] items-center justify-center rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${inv.status === 'due'
                                                    ? 'border-amber-200 bg-amber-50 text-amber-700'
                                                    : 'border-rose-200 bg-rose-50 text-rose-700'
                                                    }`}
                                                >
                                                  {statusLabels[inv.status]}
                                                </span>
                                                <button
                                                  type="button"
                                                  disabled={isToggling}
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    onTogglePaidStatus(inv);
                                                  }}
                                                  className="inline-flex h-8 min-w-[80px] items-center justify-center rounded-md border border-emerald-200 bg-white px-2 text-[10.5px] font-semibold text-emerald-700 transition hover:bg-emerald-50 cursor-pointer disabled:opacity-50"
                                                >
                                                  {l.markPaidBtn}
                                                </button>
                                                {isCodOrCbd && trimmedConf && (
                                                  <span
                                                    title={
                                                      lang === 'zh'
                                                        ? `确认号 #${trimmedConf}`
                                                        : `Conf #${trimmedConf}`
                                                    }
                                                    className="inline-block max-w-[140px] truncate rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 tabular-nums"
                                                  >
                                                    {lang === 'zh'
                                                      ? `确认号 #${trimmedConf}`
                                                      : `Conf #${trimmedConf}`}
                                                  </span>
                                                )}
                                              </>
                                            );
                                          })()}
                                        </div>
                                      </td>
                                      <td className="w-32 px-3 py-2.5 text-left font-mono font-bold text-[#0F172A] tabular-nums whitespace-nowrap">
                                        {fmtMoney(
                                          convertCurrency(
                                            inv.total,
                                            inv.currency,
                                            currency,
                                            usdRates,
                                          ),
                                        )}
                                      </td>
                                      <td className="w-24 px-3 py-2.5 text-left whitespace-nowrap">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            onEditInvoice(inv);
                                          }}
                                          className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[11px] font-semibold text-[#475569] transition hover:border-[#0F172A] hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-[#3B6E9C] cursor-pointer"
                                        >
                                          <Pencil className="h-3 w-3" />
                                          <span>{l.editBtn}</span>
                                        </button>
                                      </td>
                                      <td className="w-32 px-3 py-2.5 text-left whitespace-nowrap">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            onViewInvoice(inv);
                                          }}
                                          className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[11px] font-semibold text-[#3B6E9C] transition hover:border-[#3B6E9C] hover:bg-[#F0F9FF] focus-visible:outline-2 focus-visible:outline-[#3B6E9C] cursor-pointer"
                                        >
                                          <Eye className="h-3 w-3" />
                                          <span>{l.viewInvoiceBtn}</span>
                                        </button>
                                      </td>
                                      <td className="w-20 px-3 py-2.5 text-left whitespace-nowrap">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setExpandedInvoiceIds((prev) => ({
                                              ...prev,
                                              [inv.id]: !prev[inv.id],
                                            }));
                                          }}
                                          aria-expanded={isInvExpanded}
                                          className={`inline-flex h-8 min-w-[54px] items-center justify-between gap-1 rounded-lg border px-2.5 text-[11px] font-semibold transition focus-visible:outline-2 focus-visible:outline-[#3B6E9C] cursor-pointer ${isInvExpanded
                                            ? 'border-[#3B6E9C] bg-[#F0F9FF] text-[#3B6E9C]'
                                            : 'border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#3B6E9C] hover:text-[#3B6E9C]'
                                            }`}
                                        >
                                          <span className="font-mono tabular-nums">
                                            {inv.items.length}
                                          </span>
                                          <ChevronDown
                                            className={`h-3 w-3 shrink-0 transition-transform duration-200 ${isInvExpanded ? 'rotate-180' : ''
                                              }`}
                                          />
                                        </button>
                                      </td>
                                    </tr>
                                    {isInvExpanded && (
                                      <tr className="bg-[#F8FAFC]">
                                        <td colSpan={7} className="px-4 py-2.5">
                                          {inv.items.length === 0 ? (
                                            <p className="py-1 text-center text-xs text-[#64748B]">
                                              {l.noLineItems}
                                            </p>
                                          ) : (
                                            <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
                                              <table className="w-full table-fixed text-left text-xs">
                                                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[10px] font-bold uppercase text-[#64748B]">
                                                  <tr>
                                                    <th className="px-3 py-1.5 text-left">
                                                      {l.colDescription}
                                                    </th>
                                                    <th className="w-24 px-3 py-1.5 text-left">
                                                      {l.colQty}
                                                    </th>
                                                    <th className="w-32 px-3 py-1.5 text-left">
                                                      {l.colUnitPrice}
                                                    </th>
                                                    <th className="w-32 px-3 py-1.5 text-left">
                                                      {l.colLineTotal}
                                                    </th>
                                                  </tr>
                                                </thead>
                                                <tbody className="divide-y divide-[#F1F5F9]">
                                                  {inv.items.map((it, idx) => (
                                                    <tr
                                                      key={`${inv.id}-sub-${idx}`}
                                                    >
                                                      <td className="px-3 py-1.5 text-left font-medium text-[#0F172A]">
                                                        {lang === 'zh'
                                                          ? it.nameZh ||
                                                          it.nameEn
                                                          : it.nameEn ||
                                                          it.nameZh}
                                                      </td>
                                                      <td className="w-24 px-3 py-1.5 text-left font-mono text-[#64748B] tabular-nums whitespace-nowrap">
                                                        {it.quantity}
                                                      </td>
                                                      <td className="w-32 px-3 py-1.5 text-left font-mono text-[#64748B] tabular-nums whitespace-nowrap">
                                                        {fmtMoney(
                                                          convertCurrency(
                                                            it.unitPrice,
                                                            inv.currency,
                                                            currency,
                                                            usdRates,
                                                          ),
                                                        )}
                                                      </td>
                                                      <td className="w-32 px-3 py-1.5 text-left font-mono font-bold text-[#0F172A] tabular-nums whitespace-nowrap">
                                                        {fmtMoney(
                                                          convertCurrency(
                                                            it.totalPrice,
                                                            inv.currency,
                                                            currency,
                                                            usdRates,
                                                          ),
                                                        )}
                                                      </td>
                                                    </tr>
                                                  ))}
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
                        </div>
                      )
                    ) : visibleItems.length === 0 ? (
                      <p className="py-4 text-center text-xs text-[#64748B]">
                        {l.noLineItems}
                      </p>
                    ) : (
                      <div className="w-full min-w-0 max-h-[65vh] overflow-auto rounded-xl border border-[#E2E8F0] bg-white">
                        <table className="w-full min-w-[780px] text-left text-xs">
                          <thead className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
                            <tr>
                              <th className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] w-9 px-3 py-2.5 text-left">
                                <input
                                  type="checkbox"
                                  checked={allVisibleSelected}
                                  ref={(el) => {
                                    if (el) el.indeterminate = someVisibleSelected;
                                  }}
                                  onChange={() =>
                                    toggleSelectAllForSupplier(
                                      sup.name,
                                      sup.key,
                                      visibleItems,
                                    )
                                  }
                                  aria-label={s.selectAllBtn}
                                  className="h-3.5 w-3.5 rounded border-[#CBD5E1] text-[#3B6E9C] focus:ring-[#3B6E9C] cursor-pointer"
                                />
                              </th>
                              <th className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] min-w-[230px] px-3 py-2.5 text-left whitespace-nowrap">
                                {l.colDescription}
                              </th>
                              <th className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] px-3 py-2.5 text-left whitespace-nowrap">
                                {s.avgUnitPrice}
                              </th>
                              <th className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] px-3 py-2.5 text-left whitespace-nowrap">
                                {s.lastOrderQtyLabel}
                              </th>
                              <th className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] min-w-[165px] px-3 py-2.5 text-left whitespace-nowrap">
                                {s.reorderForecastLabel}
                              </th>
                              <th className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] px-3 py-2.5 text-left whitespace-nowrap">
                                {s.orderQtyLabel}
                              </th>
                              <th className="sticky top-0 z-20 bg-[#F8FAFC] shadow-[inset_0_-1px_0_#E2E8F0] px-3 py-2.5 text-left whitespace-nowrap" />
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F1F5F9]">
                            {(() => {
                              const supPrices = sup.items
                                .map((item) => item.lastUnitPrice)
                                .filter((p) => p > 0)
                                .sort((a, b) => a - b);
                              const supMedianPrice =
                                supPrices.length >= 3
                                  ? supPrices.length % 2 === 0
                                    ? (supPrices[supPrices.length / 2 - 1] +
                                        supPrices[supPrices.length / 2]) /
                                      2
                                    : supPrices[Math.floor(supPrices.length / 2)]
                                  : 0;
                              return visibleItems.map((it) => {
                                const paused = isItemPaused(sup.name, it.key);
                                const selKey = getSelectionKey(sup.key, it.key);
                                const selEntry = selectedOrderItems[selKey];
                                const isChecked = !paused && Boolean(selEntry?.selected);
                                const orderQty = selEntry?.quantity ?? '';
                                const hasSuspiciousQty1 =
                                  !paused &&
                                  it.lastOrderQty === 1 &&
                                  supMedianPrice > 0 &&
                                  it.lastUnitPrice >= supMedianPrice * 4;
                              return (
                                <tr
                                  key={it.key}
                                  className={
                                    paused
                                      ? 'bg-[#F8FAFC] opacity-65'
                                      : isChecked
                                        ? 'bg-[#F0F9FF]/60'
                                        : undefined
                                  }
                                >
                                  <td className="w-9 px-3 py-2 text-left">
                                    <input
                                      type="checkbox"
                                      disabled={paused}
                                      checked={isChecked}
                                      onChange={() =>
                                        toggleItemSelected(sup.key, it)
                                      }
                                      className="h-3.5 w-3.5 rounded border-[#CBD5E1] text-[#3B6E9C] focus:ring-[#3B6E9C] cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                                    />
                                  </td>
                                  <td className="min-w-[230px] px-3 py-2.5 font-medium text-[#0F172A]">
                                    <div className="flex flex-col gap-1">
                                      <span className={paused ? 'line-through text-[#64748B]' : undefined}>
                                        {lang === 'zh'
                                          ? it.nameZh || it.nameEn
                                          : it.nameEn || it.nameZh}
                                      </span>
                                      <span className="text-[11px] font-normal text-[#64748B]">
                                        {lang === 'zh'
                                          ? `上次: ${it.lastOrderQty} · ${formatShortMonthDay(it.lastOrderDate)}`
                                          : `Last: ${it.lastOrderQty} · ${formatShortMonthDay(it.lastOrderDate)}`}
                                      </span>
                                      {!paused && hasSuspiciousQty1 && (
                                        <span className="inline-flex w-fit items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 whitespace-nowrap">
                                          <AlertTriangle className="h-3 w-3" />
                                          <span>
                                            {lang === 'zh'
                                              ? '数量=1 且单价偏高'
                                              : 'Check Qty=1 / Unit Price'}
                                          </span>
                                        </span>
                                      )}
                                      {!paused && it.hasCheckPrice && (
                                        <span className="inline-flex w-fit items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 whitespace-nowrap">
                                          <AlertTriangle className="h-3 w-3" />
                                          <span>
                                            {lang === 'zh' ? '核对单价' : 'Check price'}
                                          </span>
                                        </span>
                                      )}
                                      {!paused && it.hasPriceHike && (
                                        <span className="inline-flex w-fit flex-wrap items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-700 whitespace-nowrap">
                                          <span>
                                            ▲ +{it.percentIncrease}% (
                                            {s.prevPriceLabel}:{' '}
                                            {fmtMoney(it.previousUnitPrice || 0)}
                                            , +{fmtMoney(it.amountIncrease)})
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleDismissPriceHike(sup.key, it)
                                            }
                                            title={s.acknowledgeBtn}
                                            aria-label={`${s.dismissAlertBtn} ${it.nameEn}`}
                                            className="ml-0.5 inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-rose-600 transition hover:bg-rose-200/70 hover:text-rose-900 cursor-pointer"
                                          >
                                            <X className="h-2.5 w-2.5" />
                                          </button>
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5 text-left font-mono text-[#0F172A] tabular-nums whitespace-nowrap">
                                    {fmtMoney(it.lastUnitPrice)}
                                  </td>
                                  <td className="px-3 py-2.5 text-left font-mono text-[#64748B] tabular-nums whitespace-nowrap">
                                    {it.lastOrderQty}
                                  </td>
                                  <td className="px-3 py-2.5 text-left whitespace-nowrap">
                                    {paused ? (
                                      <span className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-[#F1F5F9] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#64748B] whitespace-nowrap">
                                        {s.notRestockingBadge}
                                      </span>
                                    ) : !it.forecast.meetsForecastThreshold ? (
                                      <span className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-[#F1F5F9] px-2.5 py-0.5 text-[10.5px] font-medium text-[#64748B] whitespace-nowrap">
                                        {s.forecastPendingLabel} ({Math.min(it.forecast.distinctDateCount, 3)}/3)
                                      </span>
                                    ) : (
                                      <div className="flex flex-col items-start gap-0.5">
                                        <span
                                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${it.forecast.restockUrgency === 'overdue' ||
                                            it.forecast.restockUrgency === 'due_today' ||
                                            it.forecast.restockUrgency === 'due_soon'
                                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                                            : it.forecast.restockUrgency === 'running_low'
                                              ? 'border-[#3B6E9C]/30 bg-[#F0F9FF] text-[#3B6E9C]'
                                              : it.forecast.restockUrgency === 'stocked'
                                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                                : 'border-[#E2E8F0] bg-[#F1F5F9] text-[#475569]'
                                            }`}
                                        >
                                          {it.forecast.restockUrgency === 'overdue'
                                            ? s.forecastOverdueSimpleLabel
                                            : it.forecast.restockUrgency === 'due_today'
                                              ? s.forecastDueTodayLabel
                                              : it.forecast.restockUrgency === 'due_soon' ||
                                                it.forecast.restockUrgency === 'running_low'
                                                ? s.forecastDueSoonLabel
                                                : it.forecast.restockUrgency === 'dormant'
                                                  ? s.forecastDormantLabel
                                                  : s.forecastStockedLabel}
                                        </span>
                                        {it.forecast.cadenceDays ? (
                                          <span className="text-[10px] text-[#64748B] tabular-nums">
                                            {lang === 'zh'
                                              ? `${it.forecast.distinctDateCount}次 · 自${formatShortMonthDay(it.firstOrderDate || it.lastOrderDate)}`
                                              : `${it.forecast.distinctDateCount} orders since ${formatShortMonthDay(it.firstOrderDate || it.lastOrderDate)}`}
                                          </span>
                                        ) : null}
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-3 py-2 text-left">
                                    <input
                                      type="number"
                                      min="1"
                                      disabled={paused}
                                      placeholder="0"
                                      value={orderQty}
                                      onChange={(e) =>
                                        updateItemOrderQty(
                                          sup.key,
                                          it,
                                          e.target.value,
                                        )
                                      }
                                      className="h-7 w-16 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 text-left font-mono text-xs text-[#0F172A] placeholder:text-[#94A3B8] tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none focus:border-[#3B6E9C] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                                    />
                                  </td>
                                  <td className="px-3 py-2 text-left whitespace-nowrap">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleToggleNotRestocking(sup, it)
                                      }
                                      className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold transition cursor-pointer ${paused
                                        ? 'border-[#3B6E9C]/30 bg-[#F0F9FF] text-[#3B6E9C] hover:bg-[#3B6E9C] hover:text-white'
                                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:border-[#CBD5E1] hover:text-[#1E293B]'
                                        }`}
                                    >
                                      {paused ? (
                                        <PlayCircle className="h-3 w-3" />
                                      ) : (
                                        <PauseCircle className="h-3 w-3" />
                                      )}
                                      <span>
                                        {paused ? s.restockBtn : s.notRestockingBtn}
                                      </span>
                                    </button>
                                  </td>
                                  </tr>
                                );
                              });
                            })()}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
      )}

      <input
        ref={logoInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleRowLogoFileChange}
      />

      <SupplierEditModal
        uid={uid}
        supplier={editingSupplier}
        lang={lang}
        invoices={invoices}
        savedSuppliers={savedSuppliers}
        deletedSuppliers={deletedSuppliers}
        onClose={() => setEditingSupplier(null)}
        onSaved={handleSavedSupplier}
        onDeleted={handleDeletedSupplier}
      />

      {pendingDeleteSupplier &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-supplier-modal-title"
              className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl"
            >
              {(() => {
                const sup = pendingDeleteSupplier;
                const hasUnpaid =
                  sup.unpaidBalance > 0 || sup.unpaidCount > 0;
                const hasSettledOnly = !hasUnpaid && sup.invoiceCount > 0;
                const formattedOwing = fmtMoney(sup.unpaidBalance);
                const isDeleting = deletingSupplierKey === sup.key;
                const confirmLabel = hasUnpaid
                  ? lang === 'zh'
                    ? '仍然隐藏供应商'
                    : 'Hide Supplier Anyway'
                  : hasSettledOnly
                    ? lang === 'zh'
                      ? '从供应商列表移除'
                      : 'Remove From Suppliers'
                    : s.deleteBtn;

                return (
                  <>
                    <div className="shrink-0 flex items-start justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
                      <div className="min-w-0">
                        <h3
                          id="delete-supplier-modal-title"
                          className="text-base font-bold text-[#0F172A]"
                        >
                          {lang === 'zh'
                            ? '移除供应商'
                            : 'Remove Supplier'}
                        </h3>
                        <p className="mt-0.5 truncate text-xs font-semibold text-[#64748B]">
                          {sup.name}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => setPendingDeleteSupplier(null)}
                        aria-label={s.cancelBtn}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer disabled:opacity-50"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="space-y-3 px-5 py-4 text-sm text-[#334155]">
                      {hasUnpaid ? (
                        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                          <p>
                            {lang === 'zh'
                              ? `该供应商还有 ${sup.unpaidCount} 张未付发票，总计 ${formattedOwing}。移除后将从供应商与应付账款列表中隐藏，但所有历史发票仍会完整保留在总账中。若为重复供应商名称，建议先合并或重新分配发票。`
                              : `This supplier has ${sup.unpaidCount} unpaid invoice(s) totaling ${formattedOwing}. Removing this supplier hides them from Suppliers & Payables, while all existing invoices remain intact on the Ledger. If this is a duplicate vendor name, consider merging or reassigning its invoices first.`}
                          </p>
                        </div>
                      ) : hasSettledOnly ? (
                        <div className="rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-xs leading-relaxed text-slate-700">
                          {lang === 'zh'
                            ? `该供应商在总账中有 ${sup.invoiceCount} 条已结清发票记录。移除后仅会从应付账款列表中隐藏该供应商档案，不会删除历史总账记录。`
                            : `This supplier has ${sup.invoiceCount} settled invoice(s) on the Ledger. Removing this supplier hides their profile from Payables without deleting your historical Ledger records.`}
                        </div>
                      ) : (
                        <p className="text-sm text-[#475569]">
                          {lang === 'zh'
                            ? `确定从供应商与应付账款中移除 ${sup.name} 吗？`
                            : `Remove ${sup.name} from Suppliers & Payables?`}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
                      {hasUnpaid && mergedSuppliers.length > 1 && (
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => {
                            setPendingDeleteSupplier(null);
                            handleOpenMergeModal(sup);
                          }}
                          className="mr-auto inline-flex items-center gap-1.5 rounded-xl border border-[#3B6E9C]/30 bg-[#F0F9FF] px-3.5 py-2 text-xs font-bold text-[#3B6E9C] transition hover:bg-[#3B6E9C] hover:text-white cursor-pointer disabled:opacity-50"
                        >
                          <GitMerge className="h-3.5 w-3.5" />
                          <span>
                            {lang === 'zh'
                              ? '合并到现有供应商'
                              : 'Merge Into Existing Supplier'}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => setPendingDeleteSupplier(null)}
                        className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#475569] transition hover:bg-[#F1F5F9] cursor-pointer disabled:opacity-50"
                      >
                        {s.cancelBtn}
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => void handleConfirmDeleteSupplier()}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs transition cursor-pointer disabled:opacity-60 ${
                          hasUnpaid
                            ? 'bg-amber-600 hover:bg-amber-700'
                            : 'bg-rose-600 hover:bg-rose-700'
                        }`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{confirmLabel}</span>
                      </button>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>,
          document.body,
        )}

      {mergingSupplier &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="merge-supplier-modal-title"
              className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl"
            >
              <div className="shrink-0 flex items-start justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
                <div className="min-w-0">
                  <h3
                    id="merge-supplier-modal-title"
                    className="flex items-center gap-2 text-base font-bold text-[#0F172A]"
                  >
                    <GitMerge className="h-4 w-4 text-[#3B6E9C]" />
                    <span>
                      {lang === 'zh' ? '合并供应商' : 'Merge Supplier'}
                    </span>
                  </h3>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    {lang === 'zh'
                      ? '将所有关联发票、余额及未来扫描别名转移到目标供应商。'
                      : 'Transfer all linked invoices, balance owing, and future scan aliases to the target supplier.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={mergingSaving}
                  onClick={() => setMergingSupplier(null)}
                  aria-label={s.cancelBtn}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer disabled:opacity-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                    {lang === 'zh' ? '待合并来源供应商' : 'Source Supplier'}
                  </p>
                  <div className="mt-1 flex items-center justify-between gap-3">
                    <p className="truncate text-sm font-bold text-[#0F172A]">
                      {mergingSupplier.name}
                    </p>
                    <div className="shrink-0 text-right font-mono text-xs tabular-nums">
                      <span className="font-semibold text-[#475569]">
                        {mergingSupplier.invoiceCount}{' '}
                        {lang === 'zh' ? '张发票' : 'invoices'}
                      </span>
                      <span className="mx-1.5 text-[#CBD5E1]">·</span>
                      <span
                        className={`font-bold ${
                          mergingSupplier.unpaidBalance > 0
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {fmtMoney(mergingSupplier.unpaidBalance)}
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#475569]">
                    {lang === 'zh'
                      ? '选择合并目标供应商'
                      : 'Select Target Supplier'}
                  </label>
                  <div className="relative mt-1.5">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
                    <input
                      type="text"
                      value={mergeSearchQuery}
                      onChange={(e) => setMergeSearchQuery(e.target.value)}
                      placeholder={
                        lang === 'zh'
                          ? '搜索供应商名称...'
                          : 'Search supplier name...'
                      }
                      className="h-9 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pl-8 pr-8 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#3B6E9C] focus:bg-white focus:outline-none"
                    />
                    {mergeSearchQuery.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setMergeSearchQuery('')}
                        aria-label={lang === 'zh' ? '清除搜索' : 'Clear search'}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-[#94A3B8] transition hover:bg-[#E2E8F0] hover:text-[#475569] focus-visible:outline-2 focus-visible:outline-[#3B6E9C] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="mt-2 max-h-56 divide-y divide-[#F1F5F9] overflow-y-auto rounded-xl border border-[#E2E8F0]">
                    {(() => {
                      const q = mergeSearchQuery.trim().toLowerCase();
                      const candidates = mergedSuppliers.filter(
                        (cand) =>
                          cand.key !== mergingSupplier.key &&
                          (!cand.id ||
                            !mergingSupplier.id ||
                            cand.id !== mergingSupplier.id) &&
                          (!q || cand.name.toLowerCase().includes(q)),
                      );
                      if (candidates.length === 0) {
                        return (
                          <p className="px-3.5 py-6 text-center text-xs text-[#64748B]">
                            {lang === 'zh'
                              ? '未找到匹配的目标供应商'
                              : 'No matching target suppliers found'}
                          </p>
                        );
                      }
                      return candidates.map((cand, idx) => {
                        const selected = mergeTargetKey === cand.key;
                        return (
                          <button
                            key={cand.key || cand.id || `cand-${idx}`}
                            type="button"
                            onClick={() => setMergeTargetKey(cand.key)}
                            className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition cursor-pointer ${
                              selected
                                ? 'bg-[#EFF6FF] text-[#0F172A] ring-1 ring-inset ring-[#3B6E9C]'
                                : 'bg-white hover:bg-[#F8FAFC]'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`h-4 w-4 shrink-0 rounded-full border-2 flex items-center justify-center ${
                                  selected
                                    ? 'border-[#3B6E9C] bg-[#3B6E9C]'
                                    : 'border-[#CBD5E1] bg-white'
                                }`}
                              >
                                {selected && (
                                  <span className="h-1.5 w-1.5 rounded-full bg-white" />
                                )}
                              </span>
                              <span className="truncate text-xs font-bold text-[#0F172A]">
                                {cand.name}
                              </span>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] text-[#64748B] tabular-nums">
                              {cand.invoiceCount}{' '}
                              {lang === 'zh' ? '张' : 'inv'} ·{' '}
                              {fmtMoney(cand.unpaidBalance)}
                            </span>
                          </button>
                        );
                      });
                    })()}
                  </div>
                </div>

                {(() => {
                  const selectedTarget = mergedSuppliers.find(
                    (s) => s.key === mergeTargetKey,
                  );
                  if (!selectedTarget) return null;
                  return (
                    <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs font-semibold text-sky-800">
                      {lang === 'zh'
                        ? `将合并 ${mergingSupplier.invoiceCount} 张发票到 ${selectedTarget.name}`
                        : `${mergingSupplier.invoiceCount} invoice(s) will be merged into ${selectedTarget.name}`}
                    </div>
                  );
                })()}

                {mergeError && (
                  <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                    {mergeError}
                  </p>
                )}
              </div>

              <div className="shrink-0 flex items-center justify-end gap-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
                <button
                  type="button"
                  disabled={mergingSaving}
                  onClick={() => setMergingSupplier(null)}
                  className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#475569] transition hover:bg-[#F1F5F9] cursor-pointer disabled:opacity-50"
                >
                  {s.cancelBtn}
                </button>
                <button
                  type="button"
                  disabled={!mergeTargetKey || mergingSaving}
                  onClick={() => void handleConfirmMergeSuppliers()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#3B6E9C] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#2F5A82] cursor-pointer disabled:opacity-50"
                >
                  <GitMerge className="h-3.5 w-3.5" />
                  <span>
                    {mergingSaving
                      ? lang === 'zh'
                        ? '正在合并...'
                        : 'Merging...'
                      : lang === 'zh'
                        ? '合并供应商'
                        : 'Merge Suppliers'}
                  </span>
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
