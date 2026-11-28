import { useState } from 'react';
import { ChevronDown, Clock3, Mail, MessageCircle } from 'lucide-react';
import type { TranslationContent } from '../i18n/translations';
import { useScrollReveal } from '../hooks/useScrollReveal';

interface SupportFaqSectionProps {
  t: TranslationContent;
}

export function SupportFaqSection({ t }: SupportFaqSectionProps) {
  const [openFaqId, setOpenFaqId] = useState<string>(t.support.faqs[0]?.id ?? 'sync');
  const { ref, isVisible } = useScrollReveal<HTMLDivElement>(0.15);

  return (
    <section
      id="support"
      className="scroll-mt-20 border-t border-[#E2E8F0] bg-white py-20 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#3B6E9C]">
            {t.support.eyebrow}
          </p>
          <h2 className="mt-2.5 text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
            {t.support.title}
          </h2>
          <p className="mt-3.5 text-base leading-relaxed text-[#64748B]">
            {t.support.subtitle}
          </p>
        </div>

        <div ref={ref} className="mt-12 grid gap-8 lg:grid-cols-12">
          {/* Contact Details Column */}
          <div
            className={`min-w-0 space-y-4 motion-safe:transition-all motion-safe:duration-[600ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none motion-reduce:transition-none lg:col-span-5 ${isVisible ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-7 scale-[0.985] opacity-0'
              }`}
          >
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-6">
              <h3 className="text-lg font-semibold text-[#0F172A]">{t.support.contactTitle}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#64748B]">
                {t.support.contactDesc}
              </p>

              <div className="mt-6 space-y-3.5">
                {/* Email Card */}
                <a
                  href={`mailto:${t.support.emailValue}`}
                  className="flex items-start gap-3.5 rounded-xl border border-[#E2E8F0] bg-white p-4 transition hover:border-[#3B6E9C]/40 hover:shadow-xs"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#3B6E9C]/10 text-[#3B6E9C]">
                    <Mail className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#64748B]">{t.support.emailLabel}</p>
                    <p className="mt-0.5 break-all font-mono text-sm font-semibold text-[#0F172A]">
                      {t.support.emailValue}
                    </p>
                    <p className="mt-0.5 break-words text-xs text-[#64748B]">{t.support.emailNote}</p>
                  </div>
                </a>

                {/* Onboarding & Support Card */}
                <a
                  href="https://wa.me/18763705242"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-start gap-3.5 rounded-xl border border-[#E2E8F0] bg-white p-4 transition hover:border-[#3B6E9C]/40 hover:shadow-xs"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <MessageCircle className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#64748B]">{t.support.whatsappLabel}</p>
                    <p className="mt-0.5 break-words font-mono text-sm font-semibold text-[#0F172A]">
                      {t.support.whatsappValue}
                    </p>
                    <p className="mt-0.5 break-words text-xs text-[#64748B]">{t.support.whatsappNote}</p>
                  </div>
                </a>

                {/* Hours */}
                <div className="flex items-start gap-3.5 rounded-xl border border-[#E2E8F0] bg-white/80 p-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#F1F5F9] text-[#475569]">
                    <Clock3 className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#64748B]">{t.support.hoursLabel}</p>
                    <p className="mt-0.5 break-words text-sm font-medium text-[#1E293B]">
                      {t.support.hoursValue}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* FAQ Accordion Column */}
          <div className="min-w-0 lg:col-span-7">
            <h3 className="mb-4 text-lg font-semibold text-[#0F172A]">{t.support.faqTitle}</h3>
            <div className="space-y-3">
              {t.support.faqs.map((faq, index) => {
                const isOpen = openFaqId === faq.id;
                return (
                  <div
                    key={faq.id}
                    style={{ transitionDelay: isVisible ? `${(index + 1) * 90}ms` : '0ms' }}
                    className={`motion-safe:transition-all motion-safe:duration-[600ms] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none motion-reduce:transition-none ${isVisible ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-7 scale-[0.985] opacity-0'
                      }`}
                  >
                    <div className="rounded-2xl border border-[#E2E8F0] bg-white transition-all duration-200 ease-out delay-0 hover:border-[#CBD5E1] hover:shadow-sm">
                      <button
                        type="button"
                        onClick={() => setOpenFaqId(isOpen ? '' : faq.id)}
                        className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left cursor-pointer"
                        aria-expanded={isOpen}
                      >
                        <span className="min-w-0 break-words text-sm font-semibold text-[#0F172A] sm:text-base">
                          {faq.question}
                        </span>
                        <ChevronDown
                          className={`h-5 w-5 shrink-0 text-[#3B6E9C] transition-transform duration-200 ${isOpen ? 'rotate-180' : ''
                            }`}
                        />
                      </button>
                      {isOpen && (
                        <div className="break-words border-t border-[#E2E8F0] px-5 pb-4 pt-3 text-sm leading-relaxed text-[#475569]">
                          {faq.answer}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
