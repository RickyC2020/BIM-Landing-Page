import type { CSSProperties, MouseEvent } from 'react';
import type { Language, TranslationContent } from '../i18n/translations';
import { useScrollReveal } from '../hooks/useScrollReveal';

interface FeaturesSectionProps {
  t: TranslationContent;
  lang: Language;
}

const FEATURE_CARDS = [
  {
    src: '/scan_invoice.jpeg',
    spotlightColor: 'rgba(37, 99, 235, 0.75)',
    titleEn: 'Scan Invoices & Upload PDFs',
    titleZh: '拍照扫描与上传 PDF 发票',
  },
  {
    src: '/price_hike.jpeg',
    spotlightColor: 'rgba(225, 29, 72, 0.75)',
    titleEn: 'Catch Supplier Price Hikes',
    titleZh: '即时捕捉供应商涨价',
  },
  {
    src: '/organize.jpeg',
    spotlightColor: 'rgba(217, 119, 6, 0.75)',
    titleEn: 'Organize Your Ledger & Due Dates',
    titleZh: '整理账本与付款到期日',
  },
  {
    src: '/whats_app.jpeg',
    spotlightColor: 'rgba(16, 185, 129, 0.75)',
    titleEn: 'One-Tap WhatsApp Reordering',
    titleZh: 'WhatsApp 一键补货',
  },
  {
    src: '/sync.jpeg',
    spotlightColor: 'rgba(14, 165, 233, 0.75)',
    titleEn: 'Real-Time Sync Across Devices',
    titleZh: '多设备实时云端同步',
    expandArtwork: true,
  },
  {
    src: '/language.jpeg',
    spotlightColor: 'rgba(99, 102, 241, 0.75)',
    titleEn: 'Switch Between English & Chinese',
    titleZh: '支持中英文自由切换',
  },
] as const;

export function FeaturesSection({ t, lang }: FeaturesSectionProps) {
  const { ref, isVisible } = useScrollReveal<HTMLDivElement>(0.08);

  const handleCardMouseMove = (e: MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    e.currentTarget.style.setProperty('--mouse-x', `${x}px`);
    e.currentTarget.style.setProperty('--mouse-y', `${y}px`);
    e.currentTarget.style.setProperty('--spotlight-opacity', '1');

    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
      rect.width > 0 &&
      rect.height > 0
    ) {
      const normX = x / rect.width - 0.5;
      const normY = y / rect.height - 0.5;
      const tiltX = Math.max(-2.5, Math.min(2.5, -normY * 5));
      const tiltY = Math.max(-2.5, Math.min(2.5, normX * 5));
      e.currentTarget.style.setProperty('--tilt-x', `${tiltX.toFixed(2)}deg`);
      e.currentTarget.style.setProperty('--tilt-y', `${tiltY.toFixed(2)}deg`);
    }
  };

  const handleCardMouseLeave = (e: MouseEvent<HTMLElement>) => {
    e.currentTarget.style.setProperty('--spotlight-opacity', '0');
    e.currentTarget.style.setProperty('--tilt-x', '0deg');
    e.currentTarget.style.setProperty('--tilt-y', '0deg');
  };

  return (
    <section
      id="features"
      className="scroll-mt-20 border-y border-slate-200/80 bg-slate-100/95 py-20 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#3B6E9C]">
            {t.features.eyebrow}
          </p>
          <h2 className="mt-2.5 text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
            {t.features.title}
          </h2>
        </div>

        {/* 6-Card Visual Illustration Grid */}
        <div
          ref={ref}
          className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
        >
          {FEATURE_CARDS.map((card, idx) => {
            const title = lang === 'zh' ? card.titleZh : card.titleEn;
            const slideFrom =
              idx % 2 === 0
                ? '-translate-x-5 translate-y-6'
                : 'translate-x-5 translate-y-6';

            return (
              <div
                key={card.src}
                style={{ transitionDelay: isVisible ? `${idx * 90}ms` : '0ms' }}
                className={`flex motion-safe:transition-all motion-safe:duration-[620ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none motion-reduce:transition-none ${
                  isVisible
                    ? 'translate-x-0 translate-y-0 scale-100 opacity-100'
                    : `${slideFrom} scale-[0.985] opacity-0`
                }`}
              >
                <article
                  onMouseMove={handleCardMouseMove}
                  onMouseLeave={handleCardMouseLeave}
                  style={{ '--spotlight-color': card.spotlightColor } as CSSProperties}
                  className="feature-spotlight-card relative flex w-full flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/70 bg-white p-6 shadow-xs transition-all duration-200 ease-out delay-0 hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div
                    aria-hidden="true"
                    className="feature-spotlight-border pointer-events-none absolute -inset-px z-20 rounded-[inherit] transition-opacity duration-300"
                  />

                  <h3 className="text-lg font-bold tracking-tight text-[#0F172A]">
                    {title}
                  </h3>

                  <div
                    className={`mt-4 flex flex-1 items-center justify-center ${
                      'expandArtwork' in card && card.expandArtwork ? '-mx-3' : ''
                    }`}
                  >
                    <img
                      src={card.src}
                      alt={title}
                      loading="lazy"
                      decoding="async"
                      className={`w-full h-auto object-contain mix-blend-multiply select-none ${
                        'expandArtwork' in card && card.expandArtwork
                          ? 'max-h-[300px]'
                          : 'max-h-[260px]'
                      }`}
                    />
                  </div>
                </article>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
