import type { Language } from '../i18n/translations';

export type StorePlatform = 'ios' | 'android';

interface StoreBadgesProps {
  lang: Language;
  appStoreUrl: string;
  googlePlayUrl: string;
  onFallbackClick: (platform: StorePlatform) => void;
  stacked?: boolean;
}

const badgeCopy = {
  en: {
    appleTop: 'Download on the',
    appleMain: 'App Store',
    googleTop: 'GET IT ON',
    googleMain: 'Google Play',
  },
  zh: {
    appleTop: '下载于',
    appleMain: 'App Store',
    googleTop: '下载应用，请到',
    googleMain: 'Google Play',
  },
} as const;

function isLiveUrl(url: string): boolean {
  const trimmed = url.trim();
  return Boolean(trimmed) && trimmed !== '#';
}

export function StoreBadges({
  lang,
  appStoreUrl,
  googlePlayUrl,
  onFallbackClick,
  stacked = false,
}: StoreBadgesProps) {
  const copy = badgeCopy[lang];
  const appleLive = isLiveUrl(appStoreUrl);
  const googleLive = isLiveUrl(googlePlayUrl);

  const badgeClass =
    'group inline-flex h-[50px] min-w-[164px] whitespace-nowrap items-center gap-2.5 rounded-xl border border-slate-800 bg-[#0F172A] px-4 text-left text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[#3B6E9C] hover:shadow-md hover:ring-2 hover:ring-[#3B6E9C]/25 cursor-pointer';

  const AppleIcon = (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className="h-6 w-6 shrink-0 text-white"
    >
      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.79-.96 2.84 1.04.08 2.08-.52 2.72-1.3" />
    </svg>
  );

  const GooglePlayIcon = (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-6 w-6 shrink-0"
    >
      <path
        fill="#4285F4"
        d="M3.61 1.814L13.793 12 3.61 22.186a1.75 1.75 0 0 1-.46-1.202V3.016c0-.465.174-.895.46-1.202z"
      />
      <path
        fill="#34A853"
        d="M17.204 8.589L13.793 12l3.411 3.411 3.854-2.193c.85-.484.85-1.952 0-2.436l-3.854-2.193z"
      />
      <path
        fill="#FBBC05"
        d="M3.61 22.186L13.793 12l3.411 3.411-12.164 6.921c-.542.308-1.132.226-1.43-.146z"
      />
      <path
        fill="#EA4335"
        d="M17.204 8.589L5.04 1.668c-.542-.308-1.132-.226-1.43.146L13.793 12l3.411-3.411z"
      />
    </svg>
  );

  return (
    <div
      className={
        stacked
          ? 'flex flex-col items-start gap-2.5'
          : 'flex flex-wrap items-center gap-3'
      }
    >
      {/* Apple App Store Badge */}
      {appleLive ? (
        <a
          href={appStoreUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={badgeClass}
          aria-label={`${copy.appleTop} ${copy.appleMain}`}
        >
          {AppleIcon}
          <div className="flex flex-col leading-tight">
            <span className="text-[10px] font-medium tracking-tight text-slate-300">
              {copy.appleTop}
            </span>
            <span className="text-[15px] font-bold tracking-tight text-white">
              {copy.appleMain}
            </span>
          </div>
        </a>
      ) : (
        <button
          type="button"
          onClick={() => onFallbackClick('ios')}
          className={badgeClass}
          aria-label={`${copy.appleTop} ${copy.appleMain}`}
        >
          {AppleIcon}
          <div className="flex flex-col leading-tight">
            <span className="text-[10px] font-medium tracking-tight text-slate-300">
              {copy.appleTop}
            </span>
            <span className="text-[15px] font-bold tracking-tight text-white">
              {copy.appleMain}
            </span>
          </div>
        </button>
      )}

      {/* Google Play Badge */}
      {googleLive ? (
        <a
          href={googlePlayUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={badgeClass}
          aria-label={`${copy.googleTop} ${copy.googleMain}`}
        >
          {GooglePlayIcon}
          <div className="flex flex-col leading-tight">
            <span className="text-[9.5px] font-semibold uppercase tracking-wide text-slate-300">
              {copy.googleTop}
            </span>
            <span className="text-[15px] font-bold tracking-tight text-white">
              {copy.googleMain}
            </span>
          </div>
        </a>
      ) : (
        <button
          type="button"
          onClick={() => onFallbackClick('android')}
          className={badgeClass}
          aria-label={`${copy.googleTop} ${copy.googleMain}`}
        >
          {GooglePlayIcon}
          <div className="flex flex-col leading-tight">
            <span className="text-[9.5px] font-semibold uppercase tracking-wide text-slate-300">
              {copy.googleTop}
            </span>
            <span className="text-[15px] font-bold tracking-tight text-white">
              {copy.googleMain}
            </span>
          </div>
        </button>
      )}
    </div>
  );
}
