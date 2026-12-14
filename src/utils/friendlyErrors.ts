import type { Language } from '../i18n/translations';

const NETWORK_ERROR_RE =
  /auth\/network-request-failed|network-request-failed|network request failed|failed to fetch|networkerror|err_internet_disconnected|enotfound|etimedout|unavailable|offline/i;

export const OFFLINE_MESSAGE = {
  en: 'No internet connection. Please check your connection and try again.',
  zh: '没有网络连接，请检查您的网络后重试。',
} as const;

export function isOfflineOrNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  const code = String((err as { code?: unknown })?.code ?? '').toLowerCase();
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : String((err as { message?: unknown })?.message ?? '');
  return NETWORK_ERROR_RE.test(code) || NETWORK_ERROR_RE.test(msg);
}

export function formatFriendlyErrorMessage(
  err: unknown,
  fallback: string,
  lang: Language = 'en',
): string {
  if (isOfflineOrNetworkError(err)) {
    return OFFLINE_MESSAGE[lang === 'zh' ? 'zh' : 'en'];
  }
  const rawMsg =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : String((err as { message?: unknown })?.message ?? '');
  const trimmed = rawMsg.trim();
  if (!trimmed) return fallback;
  if (/^Firebase:\s*Error\s*\([^)]+\)\.?$/i.test(trimmed)) {
    return fallback;
  }
  const cleaned = trimmed
    .replace(/^Firebase:\s*/i, '')
    .replace(/\s*\(auth\/[a-z0-9-]+\)\.?$/i, '')
    .trim();
  return cleaned || fallback;
}
