import { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { Language } from '../i18n/translations';

const MONTH_NAMES_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTH_ABBR_EN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];
const MONTH_ZH = [
  '1月', '2月', '3月', '4月', '5月', '6月',
  '7月', '8月', '9月', '10月', '11月', '12月',
];
const WEEKDAYS_EN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const WEEKDAYS_ZH = ['日', '一', '二', '三', '四', '五', '六'];

export function formatLocalISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseLocalISO(iso: string): Date | null {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(iso || '').trim());
  if (!m) return null;
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(dt.getTime()) ? null : dt;
}

interface DatePickerFieldProps {
  value: string;
  onChange: (nextIso: string) => void;
  placeholder: string;
  ariaLabel: string;
  lang: Language;
  align?: 'left' | 'right';
}

export function DatePickerField({
  value,
  onChange,
  placeholder,
  ariaLabel,
  lang,
  align = 'left',
}: DatePickerFieldProps) {
  const isZh = lang === 'zh';
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'calendar' | 'monthYear'>('calendar');
  const today = new Date();
  const parsed = parseLocalISO(value) || today;
  const [viewYear, setViewYear] = useState(parsed.getFullYear());
  const [viewMonth, setViewMonth] = useState(parsed.getMonth());
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const base = parseLocalISO(value) || new Date();
    setViewYear(base.getFullYear());
    setViewMonth(base.getMonth());
    setMode('calendar');
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells: Array<number | null> = [];
  for (let i = 0; i < firstDay; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  const todayIso = formatLocalISODate(today);
  const headerLabel = isZh
    ? `${viewYear}年${viewMonth + 1}月`
    : `${MONTH_NAMES_EN[viewMonth]} ${viewYear}`;
  const weekdays = isZh ? WEEKDAYS_ZH : WEEKDAYS_EN;

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-1.5 text-left text-xs text-[#0F172A] transition hover:border-[#94A3B8] focus:border-[#3B6E9C] focus:bg-white focus:outline-none cursor-pointer"
      >
        <Calendar className="h-3.5 w-3.5 shrink-0 text-[#3B6E9C]" />
        <span className={`flex-1 truncate font-mono tabular-nums ${value ? 'text-[#0F172A] font-semibold' : 'text-[#94A3B8]'}`}>
          {value || placeholder}
        </span>
        {value && (
          <span
            role="button"
            tabIndex={0}
            aria-label={isZh ? '清除日期' : 'Clear date'}
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation();
                onChange('');
              }
            }}
            className="rounded-full p-0.5 text-[#94A3B8] hover:bg-[#E2E8F0] hover:text-[#334155]"
          >
            <X className="h-3 w-3" />
          </span>
        )}
      </button>

      {open && (
        <div
          className={`absolute z-50 mt-1.5 w-64 rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-lg ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="mb-2 flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => {
                if (mode === 'monthYear') {
                  setViewYear((y) => y - 1);
                } else if (viewMonth === 0) {
                  setViewMonth(11);
                  setViewYear((y) => y - 1);
                } else {
                  setViewMonth((m) => m - 1);
                }
              }}
              aria-label={mode === 'monthYear' ? (isZh ? '上一年' : 'Previous year') : (isZh ? '上个月' : 'Previous month')}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-[#E2E8F0] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setMode((prev) => (prev === 'calendar' ? 'monthYear' : 'calendar'))}
              className="rounded-lg px-2 py-1 text-xs font-bold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
            >
              {mode === 'monthYear' ? `${viewYear} ▴` : `${headerLabel} ▾`}
            </button>
            <button
              type="button"
              onClick={() => {
                if (mode === 'monthYear') {
                  setViewYear((y) => y + 1);
                } else if (viewMonth === 11) {
                  setViewMonth(0);
                  setViewYear((y) => y + 1);
                } else {
                  setViewMonth((m) => m + 1);
                }
              }}
              aria-label={mode === 'monthYear' ? (isZh ? '下一年' : 'Next year') : (isZh ? '下个月' : 'Next month')}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-[#E2E8F0] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {mode === 'monthYear' ? (
            <div className="grid grid-cols-3 gap-1.5 py-1">
              {Array.from({ length: 12 }, (_, idx) => {
                const isSelected = idx === viewMonth;
                const isCurrent = viewYear === today.getFullYear() && idx === today.getMonth();
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setViewMonth(idx);
                      setMode('calendar');
                    }}
                    className={`rounded-lg border py-2 text-xs font-bold transition cursor-pointer ${
                      isSelected
                        ? 'border-[#1C608C] bg-[#1C608C] text-white'
                        : isCurrent
                          ? 'border-[#1C608C] bg-[#EFF6FF] text-[#1C608C]'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-[#E2E8F0]'
                    }`}
                  >
                    {isZh ? MONTH_ZH[idx] : MONTH_ABBR_EN[idx]}
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-bold text-[#64748B]">
                {weekdays.map((wd) => (
                  <span key={wd}>{wd}</span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-0.5">
                {cells.map((day, idx) => {
                  if (!day) return <span key={`e-${idx}`} className="h-7" />;
                  const cellIso = formatLocalISODate(new Date(viewYear, viewMonth, day));
                  const isSelected = cellIso === value;
                  const isToday = cellIso === todayIso;
                  return (
                    <button
                      key={cellIso}
                      type="button"
                      onClick={() => {
                        onChange(cellIso);
                        setOpen(false);
                      }}
                      className={`h-7 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                        isSelected
                          ? 'bg-[#1C608C] font-bold text-white'
                          : isToday
                            ? 'border border-[#1C608C] text-[#1C608C] hover:bg-[#EFF6FF]'
                            : 'text-[#334155] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          <div className="mt-2 flex items-center gap-1.5 border-t border-[#F1F5F9] pt-2">
            <button
              type="button"
              onClick={() => {
                onChange(todayIso);
                setOpen(false);
              }}
              className="flex-1 rounded-lg border border-[#1C608C] bg-[#EFF6FF] py-1 text-[11px] font-bold text-[#1C608C] hover:bg-[#DBEAFE] cursor-pointer"
            >
              {isZh ? '今天' : 'Today'}
            </button>
            <button
              type="button"
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
              className="flex-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1 text-[11px] font-semibold text-[#475569] hover:bg-[#E2E8F0] cursor-pointer"
            >
              {isZh ? '清除' : 'Clear'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
