import { useCallback, useEffect, useRef, useState } from 'react';
import {
  resolveInvoiceImageUrl,
  type InvoiceRecord,
} from '../services/portalService';

const SLOW_LOAD_MS = 6000;

export interface ReceiptImageState {
  imageUrl: string | null;
  hasStoredImage: boolean;
  isPendingMobileSync: boolean;
  loading: boolean;
  imageError: boolean;
  slowLoad: boolean;
  retry: () => void;
  handleImgLoad: () => void;
  handleImgError: () => void;
}

/**
 * Resolves, caches-safely loads, and retries receipt images for an invoice,
 * resetting all loading, error, and slow-load timers when the invoice or its
 * stored image references change.
 */
export function useReceiptImage(
  invoice: InvoiceRecord | null | undefined,
): ReceiptImageState {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [resolvingUrl, setResolvingUrl] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [slowLoad, setSlowLoad] = useState(false);
  const [retryState, setRetryState] = useState<{
    key: string;
    attempt: number;
    preferStorage: boolean;
  }>({ key: '', attempt: 0, preferStorage: false });

  const slowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const rawCandidates = [
    invoice?.imageUrl,
    Array.isArray(invoice?.imageUrls) ? invoice?.imageUrls[0] : '',
  ];
  const firstImageUrl =
    rawCandidates
      .map((u) => String(u || '').trim())
      .find((u) => /^https?:\/\//i.test(u) || /^gs:\/\//i.test(u)) || '';
  const invoiceKey = invoice
    ? `${invoice.id}:${firstImageUrl}:${invoice.storagePath || ''}`
    : '';
  const hasDirectCloudRef = Boolean(
    firstImageUrl || String(invoice?.storagePath || '').trim(),
  );
  const hasStoredImage = Boolean(
    invoice &&
      (hasDirectCloudRef ||
        invoice.duplicatedFromInvoiceId ||
        invoice.isDuplicatedImageRef ||
        invoice.isDuplicate),
  );
  const isPendingMobileSync = Boolean(
    invoice?.hasLocalPhoto && !hasDirectCloudRef && !imageUrl,
  );

  const clearSlowTimer = useCallback(() => {
    if (slowTimerRef.current !== null) {
      clearTimeout(slowTimerRef.current);
      slowTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    clearSlowTimer();
    setImageUrl(null);
    setImgLoaded(false);
    setImageError(false);
    setSlowLoad(false);

    if (!invoice || !hasStoredImage) {
      setResolvingUrl(false);
      return;
    }

    let active = true;
    const isManualOrFallbackRetry =
      retryState.key === invoiceKey && retryState.attempt > 0;
    const preferStorage =
      retryState.key === invoiceKey ? retryState.preferStorage : false;

    setResolvingUrl(true);
    slowTimerRef.current = setTimeout(() => {
      if (active) setSlowLoad(true);
    }, SLOW_LOAD_MS);

    resolveInvoiceImageUrl(invoice, {
      preferStoragePath: preferStorage,
      cacheBust: isManualOrFallbackRetry ? Date.now() : undefined,
    })
      .then((url) => {
        if (!active) return;
        setResolvingUrl(false);
        if (!url) {
          clearSlowTimer();
          setImageUrl(null);
          setImageError(!(invoice.hasLocalPhoto && !hasDirectCloudRef));
          return;
        }
        setImageUrl(url);
      })
      .catch(() => {
        if (!active) return;
        clearSlowTimer();
        setResolvingUrl(false);
        setImageUrl(null);
        setImageError(!(invoice.hasLocalPhoto && !hasDirectCloudRef));
      });

    return () => {
      active = false;
      clearSlowTimer();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    invoiceKey,
    hasStoredImage,
    retryState.key === invoiceKey ? retryState.attempt : 0,
    retryState.key === invoiceKey ? retryState.preferStorage : false,
    clearSlowTimer,
  ]);

  const handleImgLoad = useCallback(() => {
    clearSlowTimer();
    setImgLoaded(true);
    setImageError(false);
    setSlowLoad(false);
  }, [clearSlowTimer]);

  const handleImgError = useCallback(() => {
    clearSlowTimer();
    setSlowLoad(false);
    const alreadyTriedStorage =
      retryState.key === invoiceKey && retryState.preferStorage;
    if (invoice?.storagePath && !alreadyTriedStorage) {
      // Fall back to a fresh Firebase Storage download URL if cached imageUrl failed
      setRetryState((prev) => ({
        key: invoiceKey,
        attempt: prev.key === invoiceKey ? prev.attempt + 1 : 1,
        preferStorage: true,
      }));
      return;
    }
    setImgLoaded(false);
    setImageError(true);
  }, [clearSlowTimer, invoice?.storagePath, invoiceKey, retryState.key, retryState.preferStorage]);

  const retry = useCallback(() => {
    if (!invoiceKey) return;
    setRetryState((prev) => ({
      key: invoiceKey,
      attempt: prev.key === invoiceKey ? prev.attempt + 1 : 1,
      preferStorage: Boolean(invoice?.storagePath),
    }));
  }, [invoice?.storagePath, invoiceKey]);

  const loading =
    hasStoredImage &&
    (resolvingUrl || (Boolean(imageUrl) && !imgLoaded && !imageError));

  return {
    imageUrl,
    hasStoredImage,
    isPendingMobileSync,
    loading,
    imageError,
    slowLoad,
    retry,
    handleImgLoad,
    handleImgError,
  };
}
