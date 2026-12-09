import { useEffect, useState } from 'react';
import type { Language } from '../i18n/translations';
import { useScrollReveal } from '../hooks/useScrollReveal';

interface ReceiptToLedgerSvgSectionProps {
  lang: Language;
}

const LOOP_DURATION_MS = 4500;

const copy = {
  en: {
    eyebrow: 'HOW BIM WORKS',
    title: 'From paper receipt to searchable ledger in seconds.',
    ariaLabel:
      'Animated diagram showing a paper supplier receipt scanned by BIM and synced into a structured digital ledger.',
    receipt: {
      supplier: 'BLUE MOUNTAIN WHOLESALE',
      invoiceNo: 'INV-2026-409 · Net 14',
      itemLabel: 'Sparkling Spring Water (24pk)',
      itemPrice: 'J$1,850',
      totalLabel: 'TOTAL:',
      totalValue: 'J$101,315',
    },
    ledger: {
      cardTitle: 'BIM Digital Ledger',
      syncedBadge: 'Synced via Cloud ✓',
      supplier: 'Blue Mountain Wholesale Ltd.',
      total: 'J$101,315',
      terms: 'Net 14',
      dueBadge: 'Due in 14d',
      itemTitle: 'Sparkling Spring Water 500ml (24pk)',
      alertBadge: '▲ +5.8% vs last invoice',
    },
  },
  zh: {
    eyebrow: 'BIM 工作流程',
    title: '从纸质发票到可检索账本，只需数秒。',
    ariaLabel:
      '动画示意图：展示 BIM 如何扫描纸质供应商发票并实时同步为结构化数字账本。',
    receipt: {
      supplier: '蓝山批发有限公司',
      invoiceNo: 'INV-2026-409 · 14天账期',
      itemLabel: '气泡山泉水 (24瓶装)',
      itemPrice: 'J$1,850',
      totalLabel: '总计：',
      totalValue: 'J$101,315',
    },
    ledger: {
      cardTitle: 'BIM 数字账本',
      syncedBadge: '云端已同步 ✓',
      supplier: '蓝山批发有限公司',
      total: 'J$101,315',
      terms: '14天账期',
      dueBadge: '14天后到期',
      itemTitle: '气泡山泉水 500ml (24瓶装)',
      alertBadge: '▲ 较上次涨价 +5.8%',
    },
  },
} as const;

function clamp01(val: number) {
  return Math.min(1, Math.max(0, val));
}

function zigzagTop(xStart: number, xEnd: number, yBase: number, step = 10, amp = 5) {
  let d = `M ${xStart} ${yBase + amp}`;
  let up = true;
  for (let x = xStart + step / 2; x <= xEnd; x += step / 2) {
    d += ` L ${Math.min(x, xEnd)} ${up ? yBase : yBase + amp}`;
    up = !up;
  }
  return d;
}

function receiptOutlinePath() {
  const x1 = 40;
  const x2 = 320;
  const yTop = 26;
  const yBottom = 294;
  const step = 14;
  const amp = 6;

  let d = zigzagTop(x1, x2, yTop, step, amp);
  d += ` L ${x2} ${yBottom - amp}`;

  let up = false;
  for (let x = x2 - step / 2; x >= x1; x -= step / 2) {
    d += ` L ${Math.max(x, x1)} ${up ? yBottom - amp : yBottom}`;
    up = !up;
  }
  d += ' Z';
  return d;
}

const RECEIPT_PATH = receiptOutlinePath();

export function ReceiptToLedgerSvgSection({ lang }: ReceiptToLedgerSvgSectionProps) {
  const { ref, isVisible } = useScrollReveal<HTMLElement>(0.15);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );
  const [loopMs, setLoopMs] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 3800
      : 0,
  );

  const t = copy[lang];

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
      if (e.matches) {
        setLoopMs(3800);
      }
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (prefersReducedMotion) {
      setLoopMs(3800);
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    let acc = 0;

    const tick = (now: number) => {
      const dt = Math.min(100, Math.max(0, now - lastTs));
      lastTs = now;
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        acc = (acc + dt) % LOOP_DURATION_MS;
        setLoopMs(acc);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [prefersReducedMotion]);

  // Phase calculations across 4500ms loop
  const resetFade =
    !prefersReducedMotion && loopMs >= 4200
      ? 1 - clamp01((loopMs - 4200) / 300)
      : 1;

  // 1.0s - 2.2s: Optical scan beam sweep
  const isScanning = !prefersReducedMotion && loopMs >= 1000 && loopMs <= 2250;
  const scanProgress = clamp01((loopMs - 1000) / 1200);
  const scanBeamY = 44 + scanProgress * 224;
  const scanBeamOpacity = isScanning
    ? Math.min(clamp01((loopMs - 1000) / 120), clamp01((2250 - loopMs) / 150))
    : 0;

  // Receipt highlight boxes illuminate sequentially as beam passes each field
  const hlSupplier =
    (prefersReducedMotion ? 1 : clamp01((loopMs - 1150) / 220)) * resetFade;
  const hlInvoice =
    (prefersReducedMotion ? 1 : clamp01((loopMs - 1380) / 220)) * resetFade;
  const hlItem =
    (prefersReducedMotion ? 1 : clamp01((loopMs - 1650) / 220)) * resetFade;
  const hlTotal =
    (prefersReducedMotion ? 1 : clamp01((loopMs - 1920) / 220)) * resetFade;

  // 2.0s - 2.8s: Center data flow dots
  const dataFlowActive = !prefersReducedMotion && loopMs >= 2000 && loopMs <= 2900;
  const flowProgress = clamp01((loopMs - 2000) / 800);
  const flowOpacity = dataFlowActive
    ? Math.min(clamp01((loopMs - 2000) / 150), clamp01((2900 - loopMs) / 180))
    : 0;

  // 2.2s - 3.5s: Ledger rows populate
  const rowCloudOpacity =
    (prefersReducedMotion ? 1 : clamp01((loopMs - 2200) / 300)) * resetFade;
  const rowSupplierOpacity =
    (prefersReducedMotion ? 1 : clamp01((loopMs - 2450) / 320)) * resetFade;
  const rowTermsOpacity =
    (prefersReducedMotion ? 1 : clamp01((loopMs - 2700) / 320)) * resetFade;
  const rowAlertOpacity =
    (prefersReducedMotion ? 1 : clamp01((loopMs - 2950) / 350)) * resetFade;

  return (
    <section
      ref={ref}
      className={`border-t border-[#E2E8F0] bg-[#F8FAFC] py-16 motion-safe:transition-all motion-safe:duration-[600ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none motion-reduce:transition-none sm:py-20 ${
        isVisible
          ? 'translate-y-0 scale-100 opacity-100'
          : 'translate-y-7 scale-[0.985] opacity-0'
      }`}
    >
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#0F766E]">
            {t.eyebrow}
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
            {t.title}
          </h2>
        </div>

        <div className="mt-8 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-3 shadow-sm sm:p-6">
          <svg
            viewBox="0 0 880 320"
            role="img"
            aria-label={t.ariaLabel}
            className="h-auto w-full select-none"
          >
            <defs>
              <filter id="receiptShadow" x="-10%" y="-10%" width="125%" height="125%">
                <feDropShadow
                  dx="0"
                  dy="6"
                  stdDeviation="8"
                  floodColor="#0F172A"
                  floodOpacity="0.08"
                />
              </filter>
              <filter id="ledgerShadow" x="-10%" y="-10%" width="125%" height="125%">
                <feDropShadow
                  dx="0"
                  dy="8"
                  stdDeviation="10"
                  floodColor="#0F172A"
                  floodOpacity="0.06"
                />
              </filter>
              <linearGradient id="scanBandGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10B981" stopOpacity="0" />
                <stop offset="65%" stopColor="#10B981" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#0F766E" stopOpacity="0.28" />
              </linearGradient>
              <clipPath id="receiptClip">
                <path d={RECEIPT_PATH} />
              </clipPath>
            </defs>

            {/* ==================== LEFT STAGE: THERMAL RECEIPT ==================== */}
            <g filter="url(#receiptShadow)">
              <path
                d={RECEIPT_PATH}
                fill="#FFFDF7"
                stroke="#E2E8F0"
                strokeWidth="1.2"
              />
            </g>

            <g clipPath="url(#receiptClip)">
              {/* Highlight boxes illuminated by scan beam */}
              <rect
                x="54"
                y="60"
                width="252"
                height="28"
                rx="6"
                fill="rgba(16, 185, 129, 0.12)"
                stroke="#10B981"
                strokeWidth="1"
                opacity={hlSupplier}
              />
              <rect
                x="54"
                y="94"
                width="210"
                height="24"
                rx="6"
                fill="rgba(16, 185, 129, 0.12)"
                stroke="#10B981"
                strokeWidth="1"
                opacity={hlInvoice}
              />
              <rect
                x="54"
                y="146"
                width="252"
                height="36"
                rx="6"
                fill="rgba(16, 185, 129, 0.12)"
                stroke="#10B981"
                strokeWidth="1"
                opacity={hlItem}
              />
              <rect
                x="54"
                y="214"
                width="252"
                height="36"
                rx="6"
                fill="rgba(16, 185, 129, 0.14)"
                stroke="#0F766E"
                strokeWidth="1.2"
                opacity={hlTotal}
              />

              {/* Receipt Text */}
              <text
                x="64"
                y="79"
                fill="#0F172A"
                fontSize="12"
                fontWeight="800"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                letterSpacing="0.03em"
              >
                {t.receipt.supplier}
              </text>
              <text
                x="64"
                y="110"
                fill="#64748B"
                fontSize="11"
                fontWeight="600"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {t.receipt.invoiceNo}
              </text>

              <line
                x1="60"
                y1="132"
                x2="300"
                y2="132"
                stroke="#CBD5E1"
                strokeWidth="1"
                strokeDasharray="4 4"
              />

              <text
                x="64"
                y="168"
                fill="#1E293B"
                fontSize="11"
                fontWeight="600"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                {t.receipt.itemLabel}
              </text>
              <text
                x="298"
                y="168"
                textAnchor="end"
                fill="#0F172A"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {t.receipt.itemPrice}
              </text>

              <line
                x1="60"
                y1="198"
                x2="300"
                y2="198"
                stroke="#CBD5E1"
                strokeWidth="1"
                strokeDasharray="4 4"
              />

              <text
                x="64"
                y="237"
                fill="#475569"
                fontSize="12"
                fontWeight="700"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {t.receipt.totalLabel}
              </text>
              <text
                x="298"
                y="237"
                textAnchor="end"
                fill="#0F172A"
                fontSize="14"
                fontWeight="800"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {t.receipt.totalValue}
              </text>

              {/* Optical Scan Band + Laser Beam */}
              {scanBeamOpacity > 0 && (
                <g opacity={scanBeamOpacity}>
                  <rect
                    x="40"
                    y={Math.max(26, scanBeamY - 34)}
                    width="280"
                    height="34"
                    fill="url(#scanBandGrad)"
                  />
                  <line
                    x1="40"
                    y1={scanBeamY}
                    x2="320"
                    y2={scanBeamY}
                    stroke="#0F766E"
                    strokeWidth="2.5"
                  />
                  <line
                    x1="40"
                    y1={scanBeamY}
                    x2="320"
                    y2={scanBeamY}
                    stroke="#10B981"
                    strokeWidth="1"
                  />
                </g>
              )}
            </g>

            {/* ==================== CENTER CONNECTOR ==================== */}
            <g>
              <line
                x1="340"
                y1="160"
                x2="438"
                y2="160"
                stroke="#CBD5E1"
                strokeWidth="2"
                strokeDasharray="5 5"
              />
              <polyline
                points="431,154 439,160 431,166"
                fill="none"
                stroke={flowOpacity > 0.1 ? '#0F766E' : '#94A3B8'}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {flowOpacity > 0 && (
                <g opacity={flowOpacity}>
                  {[0, 0.2, 0.4].map((offset, idx) => {
                    const p = clamp01((flowProgress - offset) / 0.6);
                    const cx = 342 + p * 94;
                    return (
                      <circle
                        key={idx}
                        cx={cx}
                        cy="160"
                        r={idx === 0 ? 4.5 : 3.5}
                        fill={idx === 0 ? '#0F766E' : '#10B981'}
                        opacity={p > 0 && p < 1 ? 1 : 0}
                      />
                    );
                  })}
                </g>
              )}
            </g>

            {/* ==================== RIGHT STAGE: BIM DIGITAL LEDGER ==================== */}
            <g filter="url(#ledgerShadow)">
              <rect
                x="460"
                y="26"
                width="380"
                height="268"
                rx="16"
                fill="#FFFFFF"
                stroke="#CBD5E1"
                strokeWidth="1.2"
              />
            </g>

            {/* Top Bar */}
            <text
              x="482"
              y="58"
              fill="#0F172A"
              fontSize="13"
              fontWeight="700"
              fontFamily="system-ui, -apple-system, sans-serif"
            >
              {t.ledger.cardTitle}
            </text>

            {/* Synced via Cloud pill */}
            <g opacity={rowCloudOpacity}>
              <rect
                x="690"
                y="40"
                width="132"
                height="26"
                rx="13"
                fill="#DCFCE7"
              />
              <text
                x="756"
                y="57"
                textAnchor="middle"
                fill="#15803D"
                fontSize="11"
                fontWeight="700"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                {t.ledger.syncedBadge}
              </text>
            </g>

            <line x1="482" y1="78" x2="818" y2="78" stroke="#F1F5F9" strokeWidth="1.5" />

            {/* Placeholder Skeletons when not yet populated */}
            {rowSupplierOpacity < 0.95 && (
              <g opacity={1 - rowSupplierOpacity}>
                <rect x="482" y="96" width="210" height="16" rx="6" fill="#F1F5F9" />
                <rect x="742" y="96" width="76" height="16" rx="6" fill="#F1F5F9" />
                <rect x="482" y="136" width="140" height="22" rx="11" fill="#F1F5F9" />
                <rect x="482" y="182" width="336" height="84" rx="12" fill="#F8FAFC" />
              </g>
            )}

            {/* Supplier & Total Row */}
            <g
              opacity={rowSupplierOpacity}
              transform={`translate(0, ${(1 - rowSupplierOpacity) * 6})`}
            >
              <text
                x="482"
                y="110"
                fill="#0F172A"
                fontSize="15"
                fontWeight="700"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                {t.ledger.supplier}
              </text>
              <text
                x="818"
                y="110"
                textAnchor="end"
                fill="#0F172A"
                fontSize="16"
                fontWeight="800"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {t.ledger.total}
              </text>
            </g>

            {/* Terms & Due Pills */}
            <g
              opacity={rowTermsOpacity}
              transform={`translate(0, ${(1 - rowTermsOpacity) * 6})`}
            >
              <rect x="482" y="128" width="70" height="24" rx="12" fill="#EFF6FF" />
              <text
                x="517"
                y="144"
                textAnchor="middle"
                fill="#2B6CB0"
                fontSize="11"
                fontWeight="700"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                {t.ledger.terms}
              </text>

              <rect x="560" y="128" width="96" height="24" rx="12" fill="#FEF3C7" />
              <text
                x="608"
                y="144"
                textAnchor="middle"
                fill="#B45309"
                fontSize="11"
                fontWeight="700"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                {t.ledger.dueBadge}
              </text>
            </g>

            {/* Line Item + Price-Hike Alert Card */}
            <g
              opacity={rowAlertOpacity}
              transform={`translate(0, ${(1 - rowAlertOpacity) * 6})`}
            >
              <rect
                x="482"
                y="174"
                width="336"
                height="94"
                rx="12"
                fill="#F8FAFC"
                stroke="#E2E8F0"
                strokeWidth="1"
              />
              <text
                x="498"
                y="204"
                fill="#0F172A"
                fontSize="13.5"
                fontWeight="600"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                {t.ledger.itemTitle}
              </text>
              <rect x="498" y="220" width="164" height="26" rx="13" fill="#FFEDD5" />
              <text
                x="580"
                y="237"
                textAnchor="middle"
                fill="#C2410C"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                {t.ledger.alertBadge}
              </text>
            </g>
          </svg>
        </div>
      </div>
    </section>
  );
}
