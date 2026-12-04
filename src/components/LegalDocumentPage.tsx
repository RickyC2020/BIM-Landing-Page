import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';
import type { Language, TranslationContent } from '../i18n/translations';

interface LegalDocumentPageProps {
  type: 'privacy' | 'terms';
  t: TranslationContent;
  lang: Language;
  onBackHome: () => void;
}

export function LegalDocumentPage({
  type,
  t,
  lang,
  onBackHome,
}: LegalDocumentPageProps) {
  const isZh = lang === 'zh';
  const doc = type === 'privacy' ? t.legal.privacy : t.legal.terms;

  return (
    <section className="min-h-[calc(100dvh-220px)] bg-[#F8FAFC] py-12 sm:py-16">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3B6E9C] transition-colors hover:text-[#2F5A82] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{isZh ? '返回首页' : 'Back to Home'}</span>
        </button>

        <article className="mt-5 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-10">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#3B6E9C]/10 text-[#3B6E9C]">
              {type === 'privacy' ? (
                <ShieldCheck className="h-5 w-5" />
              ) : (
                <FileText className="h-5 w-5" />
              )}
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#3B6E9C]">
                {t.legal.eyebrow}
              </p>
              <h1 className="text-xl font-extrabold tracking-tight text-[#0F172A] sm:text-2xl">
                {doc.title}
              </h1>
            </div>
          </div>

          <p className="mt-3 text-xs font-medium text-[#64748B]">
            {t.legal.effectiveDate}
          </p>

          <p className="mt-4 text-sm leading-relaxed text-[#475569]">
            {doc.intro}
          </p>

          <div className="mt-6 space-y-6 border-t border-[#E2E8F0] pt-6 text-sm leading-relaxed text-[#334155]">
            {doc.clauses.map((clause) => {
              const buyerTermsUrl = 'https://www.paddle.com/legal/buyer-terms';
              const hasBuyerTermsLink = clause.body.includes(buyerTermsUrl);
              return (
                <section key={clause.heading}>
                  <h2 className="text-base font-bold text-[#0F172A]">
                    {clause.heading}
                  </h2>
                  <p className="mt-2">
                    {hasBuyerTermsLink ? (
                      <>
                        {clause.body.split(buyerTermsUrl)[0]}
                        <a
                          href={buyerTermsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-[#3B6E9C] hover:underline"
                        >
                          {buyerTermsUrl}
                        </a>
                        {clause.body.split(buyerTermsUrl)[1]}
                      </>
                    ) : (
                      clause.body
                    )}
                  </p>
                </section>
              );
            })}
          </div>
        </article>
      </div>
    </section>
  );
}
