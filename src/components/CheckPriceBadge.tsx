import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle } from 'lucide-react';
import type { Language } from '../i18n/translations';

interface CheckPriceBadgeProps {
  reasons: string[];
  lang: Language;
}

export function CheckPriceBadge({ reasons, lang }: CheckPriceBadgeProps) {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const isOpen = (hovered || pinned) && reasons.length > 0;

  const updatePosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const popWidth = Math.min(320, window.innerWidth - 24);
    const popHeight = popoverRef.current?.offsetHeight || 88;
    const margin = 12;

    let left = rect.left;
    if (left + popWidth > window.innerWidth - margin) {
      left = window.innerWidth - popWidth - margin;
    }
    if (left < margin) left = margin;

    let top = rect.bottom + 8;
    if (top + popHeight > window.innerHeight - margin) {
      top = Math.max(margin, rect.top - popHeight - 8);
    }

    setCoords({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
  }, [isOpen, updatePosition, reasons]);

  useEffect(() => {
    if (!isOpen) return;
    const handleScrollOrResize = () => updatePosition();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setPinned(false);
        setHovered(false);
      }
    };
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setPinned(false);
      setHovered(false);
    };

    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('pointerdown', handlePointerDown);

    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [isOpen, updatePosition]);

  const label = lang === 'zh' ? '核对单价' : 'Check price';
  const title = lang === 'zh' ? '为什么需要核对？' : 'Why check price?';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onClick={(e) => {
          e.stopPropagation();
          setPinned((prev) => !prev);
        }}
        aria-expanded={isOpen}
        aria-label={`${label}: ${reasons.join(' ')}`}
        className="inline-flex w-fit items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 whitespace-nowrap transition hover:border-amber-400 hover:bg-amber-100 cursor-pointer"
      >
        <AlertTriangle className="h-3 w-3 shrink-0" />
        <span>{label}</span>
      </button>

      {isOpen &&
        createPortal(
          <div
            ref={popoverRef}
            role="tooltip"
            style={{ top: coords.top, left: coords.left }}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-[90] w-max max-w-[320px] rounded-xl border border-slate-700/80 bg-[#0F172A] px-3.5 py-2.5 text-left text-[11px] leading-relaxed text-white shadow-2xl"
          >
            <div className="mb-1 flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-amber-300">
              <AlertTriangle className="h-3 w-3 shrink-0" />
              <span>{title}</span>
            </div>
            <ul className="space-y-1 text-slate-100">
              {reasons.map((reason, idx) => (
                <li key={idx} className="leading-snug">
                  {reason}
                </li>
              ))}
            </ul>
          </div>,
          document.body,
        )}
    </>
  );
}
