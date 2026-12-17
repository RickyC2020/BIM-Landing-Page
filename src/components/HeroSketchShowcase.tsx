import { useState } from 'react';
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
}: HeroSketchShowcaseProps) {
  const [manualOverride, setManualOverride] = useState<number | null>(null);
  const stages = lang === 'zh' ? STAGES_ZH : STAGES_EN;
  const currentIdx = manualOverride ?? activeStageIndex;
  const activeStage = stages[currentIdx] ?? stages[0];

  const isReached = (idx: number) => currentIdx >= idx;
  const isCurrent = (idx: number) => currentIdx === idx;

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
                onClick={() => {
                  setManualOverride(idx);
                  onSelectStage(idx);
                }}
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
            onClick={() => setManualOverride(null)}
            className="text-[11px] font-semibold text-[#3B6E9C] hover:underline cursor-pointer"
          >
            {lang === 'zh' ? '跟随滚动' : 'Sync to scroll'}
          </button>
        )}
      </div>

      {/* Main Architectural Ink-Sketch SVG Storyboard */}
      <div className="relative mt-4 overflow-hidden rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-2 sm:p-3">
        <svg
          viewBox="0 0 760 440"
          role="img"
          aria-label={
            lang === 'zh'
              ? 'BIM 发票扫描、账本同步、涨价预警与 WhatsApp 补货流程示意图'
              : 'BIM sketch workflow: paper invoices on desk, phone scan, ledger rows, price & due alerts, and WhatsApp reorder'
          }
          className="h-auto w-full select-none"
        >
          {/* Subtle Architectural Blueprint Grid */}
          <defs>
            <pattern
              id="bim-sketch-grid"
              width="24"
              height="24"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke="#CBD5E1"
                strokeWidth="0.6"
                strokeOpacity="0.45"
              />
            </pattern>
          </defs>
          <rect width="760" height="440" fill="url(#bim-sketch-grid)" rx="12" />

          {/* ==================== STAGE 1: WORK DESK & STACKED INVOICES ==================== */}
          <g
            style={{
              opacity: isCurrent(0) ? 1 : isReached(0) ? 0.72 : 0.45,
              transition: 'opacity 300ms ease, transform 360ms cubic-bezier(0.22, 1, 0.36, 1)',
              transform: isCurrent(0) ? 'translate3d(0, -2px, 0)' : 'translate3d(0, 0, 0)',
            }}
          >
            {/* Desk Surface Line */}
            <path
              d="M 24 378 L 265 378"
              stroke="#1E293B"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path
              d="M 42 378 L 36 408 M 242 378 L 248 408"
              stroke="#64748B"
              strokeWidth="2"
              strokeLinecap="round"
            />

            {/* Bottom Tilted Paper Invoice */}
            <g transform="rotate(-7 125 320)">
              <rect
                x="44"
                y="264"
                width="144"
                height="108"
                rx="6"
                fill="#FFFFFF"
                stroke="#334155"
                strokeWidth="1.8"
              />
              <line x1="58" y1="284" x2="132" y2="284" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
              <line x1="58" y1="302" x2="170" y2="302" stroke="#CBD5E1" strokeWidth="1.6" strokeLinecap="round" />
              <line x1="58" y1="318" x2="156" y2="318" stroke="#CBD5E1" strokeWidth="1.6" strokeLinecap="round" />
            </g>

            {/* Middle Paper Invoice */}
            <g transform="rotate(4 145 305)">
              <rect
                x="62"
                y="240"
                width="148"
                height="118"
                rx="6"
                fill="#FFFDF7"
                stroke="#1E293B"
                strokeWidth="1.8"
              />
              <line x1="76" y1="260" x2="156" y2="260" stroke="#475569" strokeWidth="2" strokeLinecap="round" />
              <line x1="76" y1="278" x2="192" y2="278" stroke="#CBD5E1" strokeWidth="1.6" strokeLinecap="round" />
              <line x1="76" y1="296" x2="180" y2="296" stroke="#CBD5E1" strokeWidth="1.6" strokeLinecap="round" />
            </g>

            {/* Top Featured Supplier Invoice */}
            <g>
              <rect
                x="76"
                y="206"
                width="156"
                height="146"
                rx="8"
                fill="#FFFFFF"
                stroke={isCurrent(0) ? '#2B6CB0' : '#1E293B'}
                strokeWidth="2.2"
              />
              <text
                x="90"
                y="228"
                fill="#1E293B"
                fontSize="10.5"
                fontWeight="700"
                fontFamily="monospace"
              >
                WISYNCO · #7246
              </text>
              <line x1="90" y1="240" x2="218" y2="240" stroke="#E2E8F0" strokeWidth="1.5" />
              <line x1="90" y1="256" x2="178" y2="256" stroke="#475569" strokeWidth="2" strokeLinecap="round" />
              <text x="184" y="259" fill="#3B6E9C" fontSize="9.5" fontWeight="700" fontFamily="monospace">
                J$4,675
              </text>
              <line x1="90" y1="276" x2="170" y2="276" stroke="#64748B" strokeWidth="2" strokeLinecap="round" />
              <text x="184" y="279" fill="#475569" fontSize="9.5" fontWeight="700" fontFamily="monospace">
                J$8,420
              </text>
              <line x1="90" y1="296" x2="164" y2="296" stroke="#64748B" strokeWidth="2" strokeLinecap="round" />
              <line x1="90" y1="316" x2="218" y2="316" stroke="#CBD5E1" strokeWidth="1.5" strokeDasharray="3 3" />
              <text x="90" y="336" fill="#0F172A" fontSize="10.5" fontWeight="800" fontFamily="monospace">
                TOTAL: J$101,315
              </text>
            </g>

            {/* Stage 01 Badge */}
            <rect
              x="34"
              y="174"
              width="108"
              height="22"
              rx="11"
              fill={isCurrent(0) ? '#2B6CB0' : '#FFFFFF'}
              stroke="#2B6CB0"
              strokeWidth="1.5"
            />
            <text
              x="88"
              y="188.5"
              textAnchor="middle"
              fill={isCurrent(0) ? '#FFFFFF' : '#1C608C'}
              fontSize="9.5"
              fontWeight="700"
            >
              01 · {stages[0].label}
            </text>
          </g>

          {/* ==================== STAGE 2: HAND WITH PHONE SNAPPING ==================== */}
          <g
            style={{
              opacity: isReached(1) ? 1 : 0.46,
              transition: 'opacity 300ms ease, transform 360ms cubic-bezier(0.22, 1, 0.36, 1)',
              transform: isCurrent(1) ? 'translate3d(0, -4px, 0) scale(1.02)' : 'translate3d(0, 0, 0)',
              transformOrigin: '175px 140px',
            }}
          >
            {/* Sketch Hand Silhouette holding Phone */}
            <path
              d="M 192 150 C 214 148, 224 164, 220 184 L 204 206 L 138 206 L 128 176 C 126 164, 134 156, 144 156"
              fill="#FFF7ED"
              stroke="#1E293B"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {/* Smartphone Frame */}
            <rect
              x="136"
              y="56"
              width="74"
              height="128"
              rx="14"
              fill="#FFFFFF"
              stroke="#0F172A"
              strokeWidth="2.4"
            />
            {/* Phone Screen Viewfinder */}
            <rect
              x="143"
              y="68"
              width="60"
              height="100"
              rx="8"
              fill="#F0F9FF"
              stroke="#3B6E9C"
              strokeWidth="1.4"
            />
            {/* Corner Viewfinder Brackets */}
            <path
              d="M 150 82 L 150 75 L 157 75 M 189 75 L 196 75 L 196 82 M 150 144 L 150 151 L 157 151 M 189 151 L 196 151 L 196 144"
              fill="none"
              stroke="#2B6CB0"
              strokeWidth="2"
              strokeLinecap="round"
            />
            {/* Mini Receipt inside Viewfinder */}
            <rect x="157" y="86" width="32" height="44" rx="3" fill="#FFFFFF" stroke="#475569" strokeWidth="1.2" />
            <line x1="162" y1="95" x2="184" y2="95" stroke="#3B6E9C" strokeWidth="1.8" />
            <line x1="162" y1="104" x2="180" y2="104" stroke="#94A3B8" strokeWidth="1.4" />
            <line x1="162" y1="113" x2="182" y2="113" stroke="#94A3B8" strokeWidth="1.4" />
            {/* Scan Laser Beam */}
            <line
              x1="147"
              y1="110"
              x2="199"
              y2="110"
              stroke="#0F766E"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            {/* Shutter Button */}
            <circle cx="173" cy="158" r="5.5" fill="#2B6CB0" />

            {/* Sketch Connector Arrow: Phone -> Ledger */}
            <path
              d="M 222 114 C 248 114, 260 114, 282 114"
              fill="none"
              stroke="#2B6CB0"
              strokeWidth="2.2"
              strokeDasharray="5 4"
              strokeLinecap="round"
            />
            <path
              d="M 276 108 L 285 114 L 276 120"
              fill="none"
              stroke="#2B6CB0"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Stage 02 Badge */}
            <rect
              x="118"
              y="22"
              width="112"
              height="22"
              rx="11"
              fill={isCurrent(1) ? '#2B6CB0' : '#FFFFFF'}
              stroke="#2B6CB0"
              strokeWidth="1.5"
            />
            <text
              x="174"
              y="36.5"
              textAnchor="middle"
              fill={isCurrent(1) ? '#FFFFFF' : '#1C608C'}
              fontSize="9.5"
              fontWeight="700"
            >
              02 · {stages[1].label}
            </text>
          </g>

          {/* ==================== STAGE 3: DATA POPULATING INTO LEDGER ROWS ==================== */}
          <g
            style={{
              opacity: isReached(2) ? 1 : 0.48,
              transition: 'opacity 300ms ease, transform 360ms cubic-bezier(0.22, 1, 0.36, 1)',
              transform: isCurrent(2) ? 'translate3d(0, -3px, 0)' : 'translate3d(0, 0, 0)',
            }}
          >
            {/* Main Ledger Card */}
            <rect
              x="294"
              y="46"
              width="436"
              height="222"
              rx="14"
              fill="#FFFFFF"
              stroke={isCurrent(2) ? '#2B6CB0' : '#1E293B'}
              strokeWidth="2.2"
            />
            {/* Ledger Header Bar */}
            <rect x="294" y="46" width="436" height="36" rx="14" fill="#F1F5F9" />
            <rect x="294" y="68" width="436" height="14" fill="#F1F5F9" />
            <text x="312" y="68" fill="#0F172A" fontSize="11" fontWeight="800">
              BIM LEDGER · LIVE SYNC
            </text>
            <rect x="598" y="54" width="118" height="20" rx="10" fill="#ECFDF5" stroke="#A7F3D0" strokeWidth="1" />
            <text x="657" y="67.5" textAnchor="middle" fill="#047857" fontSize="9.5" fontWeight="700">
              ✓ 15% GCT Verified
            </text>

            {/* Table Header */}
            <text x="312" y="102" fill="#64748B" fontSize="9" fontWeight="700" fontFamily="monospace">
              SKU / ITEM
            </text>
            <text x="515" y="102" fill="#64748B" fontSize="9" fontWeight="700" fontFamily="monospace">
              QTY
            </text>
            <text x="580" y="102" fill="#64748B" fontSize="9" fontWeight="700" fontFamily="monospace">
              UNIT
            </text>
            <text x="665" y="102" fill="#64748B" fontSize="9" fontWeight="700" fontFamily="monospace">
              TOTAL
            </text>
            <line x1="310" y1="110" x2="714" y2="110" stroke="#E2E8F0" strokeWidth="1.2" />

            {/* Row 1 (with Price Hike highlight in Stage 4) */}
            <rect
              x="306"
              y="118"
              width="412"
              height="40"
              rx="8"
              fill={isReached(3) ? '#FFF7ED' : '#F8FAFC'}
              stroke={isReached(3) ? '#FDBA74' : '#E2E8F0'}
              strokeWidth="1.2"
            />
            <text x="318" y="135" fill="#0F172A" fontSize="10.5" fontWeight="700">
              Sparkling Water 500ml (24pk)
            </text>
            <text x="318" y="149" fill="#64748B" fontSize="9" fontFamily="monospace">
              WISYNCO · INV-2026-412
            </text>
            <text x="520" y="141" fill="#0F172A" fontSize="10.5" fontWeight="700" fontFamily="monospace">
              20
            </text>
            <text x="574" y="141" fill="#334155" fontSize="10" fontFamily="monospace">
              J$1,850
            </text>
            <text x="655" y="141" fill="#0F172A" fontSize="10.5" fontWeight="800" fontFamily="monospace">
              J$37,000
            </text>

            {/* Row 2 */}
            <rect x="306" y="166" width="412" height="40" rx="8" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.2" />
            <text x="318" y="183" fill="#0F172A" fontSize="10.5" fontWeight="700">
              Yummy Corn Bread (10pk)
            </text>
            <text x="318" y="197" fill="#64748B" fontSize="9" fontFamily="monospace">
              HOLSUM · +15% GCT Included
            </text>
            <text x="520" y="189" fill="#0F172A" fontSize="10.5" fontWeight="700" fontFamily="monospace">
              10
            </text>
            <text x="574" y="189" fill="#334155" fontSize="10" fontFamily="monospace">
              J$76.52
            </text>
            <text x="655" y="189" fill="#0F172A" fontSize="10.5" fontWeight="800" fontFamily="monospace">
              J$879.98
            </text>

            {/* Row 3 */}
            <rect x="306" y="214" width="412" height="40" rx="8" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.2" />
            <text x="318" y="231" fill="#0F172A" fontSize="10.5" fontWeight="700">
              100% Orange Juice 1L (12pk)
            </text>
            <text x="318" y="245" fill="#64748B" fontSize="9" fontFamily="monospace">
              BLUE MOUNTAIN · Net 14 Days
            </text>
            <text x="520" y="237" fill="#0F172A" fontSize="10.5" fontWeight="700" fontFamily="monospace">
              10
            </text>
            <text x="574" y="237" fill="#334155" fontSize="10" fontFamily="monospace">
              J$3,400
            </text>
            <text x="655" y="237" fill="#0F172A" fontSize="10.5" fontWeight="800" fontFamily="monospace">
              J$34,000
            </text>

            {/* Stage 03 Badge */}
            <rect
              x="294"
              y="16"
              width="112"
              height="22"
              rx="11"
              fill={isCurrent(2) ? '#2B6CB0' : '#FFFFFF'}
              stroke="#2B6CB0"
              strokeWidth="1.5"
            />
            <text
              x="350"
              y="30.5"
              textAnchor="middle"
              fill={isCurrent(2) ? '#FFFFFF' : '#1C608C'}
              fontSize="9.5"
              fontWeight="700"
            >
              03 · {stages[2].label}
            </text>
          </g>

          {/* ==================== STAGE 4: DUE-DATE & PRICE-HIKE ALERTS ==================== */}
          <g
            style={{
              opacity: isReached(3) ? 1 : 0.45,
              transition: 'opacity 300ms ease, transform 360ms cubic-bezier(0.22, 1, 0.36, 1)',
              transform: isCurrent(3) ? 'translate3d(0, -3px, 0)' : 'translate3d(0, 0, 0)',
            }}
          >
            {/* Price Hike Callout Card */}
            <rect
              x="294"
              y="286"
              width="206"
              height="112"
              rx="12"
              fill="#FFFFFF"
              stroke={isCurrent(3) ? '#C2410C' : '#FDBA74'}
              strokeWidth="2"
            />
            <rect x="308" y="300" width="96" height="20" rx="10" fill="#FFF7ED" stroke="#FDBA74" strokeWidth="1" />
            <text x="356" y="313.5" textAnchor="middle" fill="#C2410C" fontSize="9.5" fontWeight="800" fontFamily="monospace">
              ▲ +5.8% HIKE
            </text>
            <text x="308" y="338" fill="#0F172A" fontSize="10.5" fontWeight="700">
              {lang === 'zh' ? '供应商单价上涨' : 'Supplier Price Alert'}
            </text>
            <text x="308" y="354" fill="#64748B" fontSize="9" fontFamily="monospace">
              J$1,748 → J$1,850
            </text>
            <rect x="308" y="366" width="176" height="20" rx="6" fill="#FEF3C7" />
            <text x="316" y="379.5" fill="#B45309" fontSize="9" fontWeight="700">
              ⏰ {lang === 'zh' ? '2 天后付款到期 · Net 14' : 'Due in 2 Days · Net 14'}
            </text>
          </g>

          {/* ==================== STAGE 5: INVENTORY TRACKING & WHATSAPP REORDER ==================== */}
          <g
            style={{
              opacity: isReached(4) ? 1 : 0.45,
              transition: 'opacity 300ms ease, transform 360ms cubic-bezier(0.22, 1, 0.36, 1)',
              transform: isCurrent(4) ? 'translate3d(0, -3px, 0)' : 'translate3d(0, 0, 0)',
            }}
          >
            {/* Inventory & WhatsApp Reorder Card */}
            <rect
              x="518"
              y="286"
              width="212"
              height="112"
              rx="12"
              fill="#FFFFFF"
              stroke={isCurrent(4) ? '#0F766E' : '#99F6E4'}
              strokeWidth="2"
            />
            <text x="532" y="308" fill="#0F172A" fontSize="10.5" fontWeight="700">
              {lang === 'zh' ? '库存消耗追踪' : 'Stock Cadence Tracker'}
            </text>
            {/* Stock Bar */}
            <rect x="532" y="318" width="184" height="8" rx="4" fill="#E2E8F0" />
            <rect x="532" y="318" width="46" height="8" rx="4" fill="#D97706" />
            <text x="532" y="340" fill="#B45309" fontSize="9" fontWeight="700" fontFamily="monospace">
              LOW STOCK · 4 CASES LEFT
            </text>

            {/* One-Tap WhatsApp Reorder Pill */}
            <rect
              x="532"
              y="354"
              width="184"
              height="32"
              rx="16"
              fill="#0F766E"
            />
            <text x="624" y="374" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700">
              💬 {lang === 'zh' ? 'WhatsApp 一键补货 (20箱)' : 'WhatsApp Reorder · 20 Cases'}
            </text>
          </g>
        </svg>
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
