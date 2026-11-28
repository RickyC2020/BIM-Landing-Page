import { ArrowRight, Camera, CheckCircle2, TrendingUp } from 'lucide-react';
import type { Language } from '../i18n/translations';
import { useScrollReveal } from '../hooks/useScrollReveal';

interface WorkflowStripProps {
  lang: Language;
}

const flowCopy = {
  en: {
    eyebrow: '3-Step Workflow',
    steps: [
      {
        num: '1',
        title: '1. Scan or Upload',
        sub: 'Snap on mobile or drop images & PDFs on web',
        Icon: Camera,
      },
      {
        num: '2',
        title: '2. Spot Price Hikes',
        sub: 'Instant ▲ +% unit-cost alerts',
        Icon: TrendingUp,
      },
      {
        num: '3',
        title: '3. Track Bills & Reorder',
        sub: 'Manage Net terms & WhatsApp orders',
        Icon: CheckCircle2,
      },
    ],
  },
  zh: {
    eyebrow: '三步极简流程',
    steps: [
      {
        num: '1',
        title: '1. 拍照或上传',
        sub: '手机拍照或网页端拖放图片与 PDF',
        Icon: Camera,
      },
      {
        num: '2',
        title: '2. 发现涨价',
        sub: '自动标红 ▲ +% 单价上涨',
        Icon: TrendingUp,
      },
      {
        num: '3',
        title: '3. 管账与补货',
        sub: '追踪账期并 WhatsApp 订货',
        Icon: CheckCircle2,
      },
    ],
  },
} as const;

export function WorkflowStrip({ lang }: WorkflowStripProps) {
  const { ref, isVisible } = useScrollReveal<HTMLDivElement>(0.15);
  const t = flowCopy[lang];

  return (
    <section className="border-t border-[#E2E8F0] bg-white py-12 sm:py-14">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <p className="mb-6 text-center text-xs font-semibold uppercase tracking-widest text-[#3B6E9C]">
          {t.eyebrow}
        </p>

        <div
          ref={ref}
          className="grid items-center gap-4 md:grid-cols-[1fr_auto_1fr_auto_1fr]"
        >
          {t.steps.map((step, index) => {
            const Icon = step.Icon;
            return (
              <div key={step.num} className="contents">
                <div
                  style={{ transitionDelay: isVisible ? `${index * 90}ms` : '0ms' }}
                  className={`motion-safe:transition-all motion-safe:duration-[600ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none motion-reduce:transition-none ${isVisible ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-7 scale-[0.985] opacity-0'
                    }`}
                >
                  <div className="flex items-center gap-3.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 transition-all duration-200 ease-out delay-0 hover:-translate-y-0.5 hover:border-[#3B6E9C]/40 hover:bg-white hover:shadow-md">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#3B6E9C] text-white shadow-xs">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[#0F172A]">{step.title}</h3>
                      <p className="mt-0.5 text-xs text-[#64748B]">{step.sub}</p>
                    </div>
                  </div>
                </div>

                {index < t.steps.length - 1 && (
                  <div
                    aria-hidden="true"
                    className="hidden items-center justify-center text-[#3B6E9C]/60 md:flex"
                  >
                    <ArrowRight className="h-5 w-5" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
