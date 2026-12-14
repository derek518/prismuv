import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AlertCircle, ArrowLeft, ArrowRight, BookOpen, ShieldCheck, Terminal } from 'lucide-react';
import { EnglishDocNotice } from '@/components/EnglishDocNotice';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import { PublicDarkShell, PublicFaqSection, SafeAtText } from '@/components/PublicDarkShell';
import { ENGINEERING_GUIDES, ENGINEERING_GUIDES_BY_SLUG } from '@/lib/guides-data';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export function generateStaticParams() {
  return ENGINEERING_GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = ENGINEERING_GUIDES_BY_SLUG[slug];
  if (!guide) {
    return { title: 'Guide Not Found' };
  }
  return {
    title: guide.metaTitle,
    description: guide.metaDescription,
    alternates: { canonical: `/guides/${guide.slug}` },
    openGraph: {
      url: `${base}/guides/${guide.slug}`,
      type: 'article',
      title: `${guide.metaTitle} · PrismUV`,
      description: guide.metaDescription,
    },
  };
}

export default async function GuideArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = ENGINEERING_GUIDES_BY_SLUG[slug];
  if (!guide) {
    notFound();
  }

  const techArticleSchema = {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: guide.title,
    description: guide.metaDescription,
    dateModified: guide.updatedDate,
    datePublished: guide.updatedDate,
    mainEntityOfPage: `${base}/guides/${guide.slug}`,
    author: { '@type': 'Organization', name: 'PrismUV' },
    publisher: { '@type': 'Organization', name: 'PrismUV', url: `${base}/` },
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'Engineering Playbooks', item: `${base}/guides` },
      { '@type': 'ListItem', position: 3, name: guide.title, item: `${base}/guides/${guide.slug}` },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: guide.faqs.map((item) => ({
      '@type': 'Question',
      name: item.qEn,
      acceptedAnswer: { '@type': 'Answer', text: item.aEn },
    })),
  };

  const related = ENGINEERING_GUIDES.filter((other) => other.slug !== guide.slug);

  return (
    <>
      <JsonLdScripts idPrefix={`guide-${guide.slug}`} schemas={[techArticleSchema, breadcrumbSchema, faqSchema]} />
      <PublicDarkShell activePath="/guides" ctaSource={`guide_${guide.slug}`}>
        <EnglishDocNotice />
        {/* Breadcrumb + Article Hero */}
        <section className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-[12.5px] text-[#8FB0BA]">
            <Link href="/guides" className="inline-flex items-center gap-1.5 font-semibold text-[#10F5A0] hover:underline">
              <ArrowLeft className="h-3.5 w-3.5" />
              All Engineering Playbooks
            </Link>
            <span>/</span>
            <span className="font-mono text-[#22D3EE]">{guide.badge}</span>
            <span>·</span>
            <span>Verified {guide.updatedDate}</span>
            <span>·</span>
            <span>{guide.readingTime}</span>
          </div>

          <h1 className="font-display max-w-4xl text-[clamp(2rem,4vw,2.9rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white">
            {guide.title}
          </h1>

          {/* Answer-first Executive Verdict */}
          <div className="panel border-l-4 border-l-[#10F5A0] bg-[#071422] p-5 space-y-3">
            <div className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-wider text-[#10F5A0]">
              <BookOpen className="h-3.5 w-3.5" />
              <span>Answer-First Summary Verdict</span>
            </div>
            <p className="max-w-[78ch] text-[15px] leading-relaxed text-[#E3F2F1]">
              <SafeAtText text={guide.verdictSummary} />
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link href={guide.primaryToolCta.href} className="btn-emerald text-[13px]">
                {guide.primaryToolCta.label}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link href={guide.secondaryToolCta.href} className="btn-secondary text-[13px]">
                {guide.secondaryToolCta.label}
              </Link>
            </div>
          </div>

          {/* Quick Jump TOC */}
          <nav aria-label="Guide Table of Contents" className="flex flex-wrap gap-2 text-[12.5px]">
            {guide.sections.map((sec) => (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                className="rounded-full border border-[#1B3552] bg-[#060F1D] px-3 py-1 text-[#9CB7C0] hover:border-[#10F5A0]/50 hover:text-white"
              >
                {sec.heading}
              </a>
            ))}
          </nav>
        </section>

        {/* Full SSR Sections */}
        <article className="panel min-w-0 space-y-8 p-6 sm:p-8 [overflow-wrap:anywhere]">
          {guide.sections.map((sec) => (
            <section key={sec.id} id={sec.id} className="space-y-3 scroll-mt-16">
              <h2 className="font-display text-[1.4rem] font-bold text-white">{sec.heading}</h2>
              {sec.paragraphs.map((p, idx) => (
                <p key={idx} className="max-w-[78ch] text-[14.5px] leading-relaxed text-[#CFE0E5]">
                  <SafeAtText text={p} />
                </p>
              ))}
              {sec.bullets && (
                <ul className="max-w-[78ch] list-disc space-y-1.5 pl-5 text-[14px] leading-relaxed text-[#B4CAD1]">
                  {sec.bullets.map((b, idx) => (
                    <li key={idx}><SafeAtText text={b} /></li>
                  ))}
                </ul>
              )}
              {sec.table && (
                <div className="overflow-x-auto rounded-lg border border-[#14253B]">
                  <table className="w-full min-w-[600px] border-collapse text-left text-[13px]">
                    <caption className="sr-only">{sec.table.caption}</caption>
                    <thead>
                      <tr className="border-b border-[#14253B] bg-[#070F1E] text-[#8FB0BA]">
                        {sec.table.headers.map((h) => (
                          <th key={h} className="px-4 py-2.5 font-semibold">
                            <SafeAtText text={h} />
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#14253B]/70 text-[#DCEAEB]">
                      {sec.table.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-[#0D1A2D]/40">
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className={`px-4 py-2.5 ${cIdx === 0 ? 'font-semibold text-white' : 'text-[#B4CAD1]'}`}
                            >
                              <SafeAtText text={cell} />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {sec.codeBlock && (
                <div className="rounded-lg border border-[#1E3A58] bg-[#040914] p-4">
                  <div className="mb-2 font-mono text-[11.5px] font-semibold text-[#22D3EE]">{sec.codeBlock.label}</div>
                  <pre className="overflow-x-auto font-mono text-[12px] leading-relaxed text-[#D8EAE7]">
                    {sec.codeBlock.code}
                  </pre>
                </div>
              )}
            </section>
          ))}

          <section className="rounded-lg border border-[#18314D] bg-[#070F1E] p-5 space-y-2.5">
            <h2 className="font-display text-[1.15rem] font-bold text-white">{guide.walkthrough.heading}</h2>
            <p className="text-[13.5px] leading-relaxed text-[#B4CAD1]">
              <SafeAtText text={guide.walkthrough.summary} />
            </p>
            <ol className="space-y-1.5 text-[13.5px] leading-relaxed text-[#DCEAEB]">
              {guide.walkthrough.steps.map((st, idx) => (
                <li key={idx}><SafeAtText text={st} /></li>
              ))}
            </ol>
          </section>

          <section className="grid gap-5 border-t border-[#14253B] pt-6 md:grid-cols-2">
            <div className="min-w-0 rounded-lg border border-[#1B3552] bg-[#070F1E] p-5 space-y-2.5">
              <h3 className="flex items-center gap-2 font-display text-[1.05rem] font-bold text-[#FBBF24]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{guide.honestBoundaries.heading}</span>
              </h3>
              <ul className="list-disc space-y-1.5 pl-5 text-[13.5px] leading-relaxed text-[#B4CAD1]">
                {guide.honestBoundaries.items.map((item, idx) => (
                  <li key={idx}><SafeAtText text={item} /></li>
                ))}
              </ul>
            </div>

            <div className="min-w-0 rounded-lg border border-emerald-400/25 bg-[#061522] p-5 space-y-2.5">
              <h3 className="flex items-center gap-2 font-display text-[1.05rem] font-bold text-[#10F5A0]">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>{guide.selfVerifyTip.heading}</span>
              </h3>
              <p className="text-[13.5px] leading-relaxed text-[#CFE0E5]">
                <SafeAtText text={guide.selfVerifyTip.body} />
              </p>
              <div className="flex items-start gap-2 rounded border border-white/10 bg-[#040914] p-3">
                <Terminal className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10F5A0]" />
                <code className="overflow-x-auto font-mono text-[11.5px] text-[#DCEAEB]">{guide.selfVerifyTip.command}</code>
              </div>
            </div>
          </section>
        </article>

        <PublicFaqSection heading="Technical FAQ" faqs={guide.faqs} />

        <section className="space-y-4">
          <h2 className="font-display text-[1.35rem] font-bold text-white">Continue Reading</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {related.map((other) => (
              <Link
                key={other.slug}
                href={`/guides/${other.slug}`}
                className="panel min-w-0 border border-[#18314D] bg-[#060E1C] p-5 transition-colors hover:border-[#10F5A0]/50"
              >
                <div className="font-mono text-[11.5px] font-semibold text-[#22D3EE]">{other.badge}</div>
                <div className="mt-2 font-display text-[1rem] font-bold text-white">{other.title}</div>
              </Link>
            ))}
          </div>
        </section>
      </PublicDarkShell>
    </>
  );
}
