import { FileText, ShieldCheck } from 'lucide-react';
import type { TranslationContent } from '../i18n/translations';
import { useScrollReveal } from '../hooks/useScrollReveal';

interface LegalSectionProps {
  t: TranslationContent;
}

export function LegalSection({ t }: LegalSectionProps) {
  const { ref, isVisible } = useScrollReveal<HTMLDivElement>(0.15);
  return (
    <section className="border-t border-[#E2E8F0] bg-[#F8FAFC] py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-8 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#3B6E9C]">
              {t.legal.eyebrow}
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#0F172A]">
              {t.legal.title}
            </h2>
          </div>
          <span className="inline-flex w-fit shrink-0 whitespace-nowrap items-center rounded-full border border-[#3B6E9C]/25 bg-[#3B6E9C]/10 px-3.5 py-1 text-xs font-semibold text-[#3B6E9C]">
            {t.legal.effectiveDate}
          </span>
        </div>

        <div ref={ref} className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-2">
          {/* Privacy Policy (#privacy) */}
          <article
            id="privacy"
            className={`min-w-0 scroll-mt-24 break-words rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs motion-safe:transition-all motion-safe:duration-[600ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none motion-reduce:transition-none sm:p-8 ${
              isVisible ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-7 scale-[0.985] opacity-0'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#3B6E9C]/10 text-[#3B6E9C]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xl font-bold text-[#0F172A]">{t.legal.privacy.title}</h3>
                <p className="text-xs text-[#64748B]">{t.legal.effectiveDate}</p>
              </div>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#475569]">
              {t.legal.privacy.intro}
            </p>

            <div className="mt-6 space-y-5 border-t border-[#E2E8F0] pt-5">
              {t.legal.privacy.clauses.map((clause) => (
                <div key={clause.heading}>
                  <h4 className="text-sm font-semibold text-[#0F172A]">{clause.heading}</h4>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#64748B]">{clause.body}</p>
                </div>
              ))}
            </div>
          </article>

          {/* Terms of Service (#terms) */}
          <article
            id="terms"
            style={{ transitionDelay: isVisible ? '90ms' : '0ms' }}
            className={`min-w-0 scroll-mt-24 break-words rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs motion-safe:transition-all motion-safe:duration-[600ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none motion-reduce:transition-none sm:p-8 ${
              isVisible ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-7 scale-[0.985] opacity-0'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#3B6E9C]/10 text-[#3B6E9C]">
                <FileText className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xl font-bold text-[#0F172A]">{t.legal.terms.title}</h3>
                <p className="text-xs text-[#64748B]">{t.legal.effectiveDate}</p>
              </div>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#475569]">
              {t.legal.terms.intro}
            </p>

            <div className="mt-6 space-y-5 border-t border-[#E2E8F0] pt-5">
              {t.legal.terms.clauses.map((clause) => (
                <div key={clause.heading}>
                  <h4 className="text-sm font-semibold text-[#0F172A]">{clause.heading}</h4>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#64748B]">{clause.body}</p>
                </div>
              ))}
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
