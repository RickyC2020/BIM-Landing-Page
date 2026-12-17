import { useEffect, useRef } from 'react';
import type { Language } from '../i18n/translations';

interface HeroSketchShowcaseProps {
  lang: Language;
}

export function HeroSketchShowcase({ lang }: HeroSketchShowcaseProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const reducedMotionQuery =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    if (reducedMotionQuery?.matches) {
      video.pause();
      return;
    }

    if (typeof IntersectionObserver === 'undefined') {
      void video.play().catch(() => {
        // Ignore autoplay restrictions
      });
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (reducedMotionQuery?.matches) {
          video.pause();
          return;
        }
        if (entry.isIntersecting) {
          void video.play().catch(() => {
            // Ignore autoplay restrictions
          });
        } else {
          video.pause();
        }
      },
      { threshold: 0.2 },
    );

    observer.observe(video);

    return () => {
      observer.disconnect();
      video.pause();
    };
  }, []);

  return (
    <video
      ref={videoRef}
      src="/videos/hero-workflow-2.mp4"
      poster="/videos/hero-poster.webp"
      muted
      playsInline
      loop
      preload="auto"
      aria-label={
        lang === 'zh'
          ? 'BIM 发票扫描、账本同步、涨价预警与 WhatsApp 补货流程视频'
          : 'BIM workflow video: paper invoices on desk, phone scan, ledger rows, price & due alerts, and WhatsApp reorder'
      }
      className="block h-auto w-full select-none rounded-2xl object-cover"
    />
  );
}
