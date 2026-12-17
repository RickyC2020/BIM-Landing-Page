import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  AlertTriangle,
  Bell,
  Camera,
  CheckCircle2,
  FileSpreadsheet,
  Layers,
  MessageCircle,
} from 'lucide-react';
import type { Language } from '../i18n/translations';

interface HeroSketchShowcaseProps {
  lang: Language;
  activeStageIndex: number;
  onSelectStage: (idx: number) => void;
  scrollTrackRef?: RefObject<HTMLElement | null>;
}

const STAGES_EN = [
  {
    num: '01',
    label: 'Paper Desk',
    caption: 'Stacks of supplier receipts & distributor invoices on the counter.',
    icon: Layers,
  },
  {
    num: '02',
    label: 'Snap Invoice',
    caption: 'Hand snaps a quick photo; BIM frames & reads every line item.',
    icon: Camera,
  },
  {
    num: '03',
    label: 'Auto Ledger',
    caption: 'SKUs, quantities, 15% GCT & totals populate your live ledger.',
    icon: FileSpreadsheet,
  },
  {
    num: '04',
    label: 'Price & Due Alerts',
    caption: 'Spot hidden supplier price hikes & upcoming due dates immediately.',
    icon: Bell,
  },
  {
    num: '05',
    label: 'WhatsApp Reorder',
    caption: 'Track stock cadence & send 1-tap WhatsApp restock orders.',
    icon: MessageCircle,
  },
] as const;

const STAGES_ZH = [
  {
    num: '01',
    label: '成堆发票',
    caption: '柜台上积压的纸质供应商收据与批发商进货单。',
    icon: Layers,
  },
  {
    num: '02',
    label: '拍照识别',
    caption: '手机随手一拍，BIM 自动框选并提取每行商品明细。',
    icon: Camera,
  },
  {
    num: '03',
    label: '自动入账',
    caption: 'SKU、数量、15% GCT 税额与总额自动填入实时账本。',
    icon: FileSpreadsheet,
  },
  {
    num: '04',
    label: '涨价与到期提醒',
    caption: '即时发现供应商隐蔽涨价，不错过任何付款到期日。',
    icon: Bell,
  },
  {
    num: '05',
    label: 'WhatsApp 一键补货',
    caption: '掌握库存消耗周期，通过 WhatsApp 一键向供应商补货。',
    icon: MessageCircle,
  },
] as const;

export function HeroSketchShowcase({
  lang,
  activeStageIndex,
  onSelectStage,
  scrollTrackRef,
}: HeroSketchShowcaseProps) {
  const [manualOverride, setManualOverride] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const manualOverrideRef = useRef<number | null>(null);
  manualOverrideRef.current = manualOverride;

  const stages = lang === 'zh' ? STAGES_ZH : STAGES_EN;
  const currentIdx = manualOverride ?? activeStageIndex;
  const activeStage = stages[currentIdx] ?? stages[0];

  const isReached = (idx: number) => currentIdx >= idx;
  const isCurrent = (idx: number) => currentIdx === idx;

  const seekToProgress = useCallback((progress: number) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;
    const clamped = Math.max(0, Math.min(1, progress));
    const maxSafeTime = Math.max(0, video.duration - 0.04);
    const targetTime = clamped * maxSafeTime;
    if (Math.abs(video.currentTime - targetTime) > 0.016) {
      video.currentTime = targetTime;
    }
  }, []);

  const readScrollProgress = useCallback((): number => {
    const node = scrollTrackRef?.current;
    if (!node || typeof window === 'undefined' || window.innerWidth < 1024) {
      return 0;
    }
    const rect = node.getBoundingClientRect();
    const scrollable = rect.height - window.innerHeight;
    if (scrollable <= 0) return 0;
    return Math.max(0, Math.min(1, -rect.top / scrollable));
  }, [scrollTrackRef]);

  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      seekToProgress(0);
      return;
    }

    let rafId = 0;

    const syncVideoToScroll = () => {
      rafId = 0;
      if (manualOverrideRef.current !== null) return;
      seekToProgress(readScrollProgress());
    };

    const scheduleSync = () => {
      if (rafId !== 0 || manualOverrideRef.current !== null) return;
      rafId = window.requestAnimationFrame(syncVideoToScroll);
    };

    syncVideoToScroll();
    window.addEventListener('scroll', scheduleSync, { passive: true });
    window.addEventListener('resize', scheduleSync, { passive: true });

    return () => {
      window.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [readScrollProgress, seekToProgress]);

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      seekToProgress(0);
      return;
    }

    if (manualOverrideRef.current !== null) {
      seekToProgress(manualOverrideRef.current / 4);
    } else {
      seekToProgress(readScrollProgress());
    }
  };

  const handleSelectStage = (idx: number) => {
    setManualOverride(idx);
    onSelectStage(idx);
    seekToProgress(idx / 4);
  };

  const handleSyncToScroll = () => {
    setManualOverride(null);
    const p = readScrollProgress();
    onSelectStage(Math.min(4, Math.floor(p * 4.999)));
    seekToProgress(p);
  };

  return (
    <div className="w-full rounded-3xl border border-slate-200/90 bg-white/95 p-4 shadow-[0_20px_50px_-16px_rgba(15,23,42,0.12)] sm:p-6">
      {/* Top Interactive Stage Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {stages.map((st, idx) => {
            const Icon = st.icon;
            const active = isCurrent(idx);
            const reached = isReached(idx);
            return (
              <button
                key={st.num}
                type="button"
                onClick={() => handleSelectStage(idx)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                  active
                    ? 'border-[#3B6E9C] bg-[#F0F9FF] text-[#1C608C] shadow-2xs'
                    : reached
                      ? 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                      : 'border-slate-200/70 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-700'
                }`}
              >
                <Icon className="h-3 w-3 shrink-0" />
                <span className="font-mono text-[10px] opacity-75">{st.num}</span>
                <span className="hidden sm:inline">{st.label}</span>
              </button>
            );
          })}
        </div>
        {manualOverride !== null && (
          <button
            type="button"
            onClick={handleSyncToScroll}
            className="text-[11px] font-semibold text-[#3B6E9C] hover:underline cursor-pointer"
          >
            {lang === 'zh' ? '跟随滚动' : 'Sync to scroll'}
          </button>
        )}
      </div>

      {/* Scroll-Linked Hero Workflow Video */}
      <div className="relative mt-4 overflow-hidden rounded-2xl border border-slate-200/80 bg-[#F8FAFC]">
        <video
          ref={videoRef}
          src="/videos/hero-workflow.mp4"
          poster="/videos/hero-poster.webp"
          muted
          playsInline
          preload="auto"
          onLoadedMetadata={handleLoadedMetadata}
          aria-label={
            lang === 'zh'
              ? 'BIM 发票扫描、账本同步、涨价预警与 WhatsApp 补货流程视频'
              : 'BIM workflow video: paper invoices on desk, phone scan, ledger rows, price & due alerts, and WhatsApp reorder'
          }
          className="block h-auto w-full select-none object-cover"
        />
      </div>

      {/* Bottom Active Stage Caption Bar */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#3B6E9C]/10 font-mono text-[11px] font-bold text-[#1C608C]">
            {activeStage.num}
          </span>
          <p className="truncate text-xs font-medium text-slate-700 sm:text-sm">
            {activeStage.caption}
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
          {currentIdx >= 3 ? (
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          )}
          <span>
            {lang === 'zh' ? `步骤 ${currentIdx + 1} / 5` : `Stage ${currentIdx + 1} / 5`}
          </span>
        </div>
      </div>
    </div>
  );
}
