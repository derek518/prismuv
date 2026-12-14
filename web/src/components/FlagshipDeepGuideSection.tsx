import Link from 'next/link';
import { AlertCircle, ArrowRight, ShieldCheck, Terminal } from 'lucide-react';
import { SafeAtText } from '@/components/PublicDarkShell';
import { PRISMUV_SCREENSHOTS } from '@/lib/press-data';
import { FLAGSHIP_GUIDES, type FlagshipGuideSlug } from '@/lib/flagship-guides-data';

export function FlagshipDeepGuideSection({ slug }: { slug: FlagshipGuideSlug }) {
  const guide = FLAGSHIP_GUIDES[slug];
  const shot = guide.screenshotRoute
    ? PRISMUV_SCREENSHOTS.find((s) => s.route === guide.screenshotRoute || s.src === guide.screenshotRoute)
    : undefined;

  return (
    <div className="min-w-0 space-y-8">
      {shot && (
        <figure className="panel overflow-hidden">
          <a href={shot.src} target="_blank" rel="noopener noreferrer" className="block">
            <img
              src={shot.src}
              alt={shot.alt}
              width={shot.width}
              height={shot.height}
              className="h-auto w-full border-b border-[#14253B] bg-[#070F1E]"
            />
          </a>
          <figcaption className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[12.5px] text-[#9CB7C0]">
            <span>{shot.caption}</span>
            <Link href="/press" className="inline-flex min-h-[24px] items-center font-semibold text-[#10F5A0] hover:underline">
              Official Press Screenshot ({shot.width}x{shot.height})
            </Link>
          </figcaption>
        </figure>
      )}

      <article className="panel min-w-0 space-y-8 p-6 sm:p-8 [overflow-wrap:anywhere]">
        {guide.sections.map((sec) => (
          <section key={sec.id} className="space-y-3">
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
                          {h}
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
          <h3 className="font-display text-[1.1rem] font-bold text-white">{guide.walkthrough.heading}</h3>
          <p className="text-[13.5px] leading-relaxed text-[#B4CAD1]">{guide.walkthrough.summary}</p>
          <ol className="space-y-1.5 text-[13.5px] leading-relaxed text-[#DCEAEB]">
            {guide.walkthrough.steps.map((st, idx) => (
              <li key={idx}>{st}</li>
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
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="min-w-0 rounded-lg border border-emerald-400/25 bg-[#061522] p-5 space-y-2.5">
            <h3 className="flex items-center gap-2 font-display text-[1.05rem] font-bold text-[#10F5A0]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>{guide.selfVerifyTip.heading}</span>
            </h3>
            <p className="text-[13.5px] leading-relaxed text-[#CFE0E5]">{guide.selfVerifyTip.body}</p>
            {guide.selfVerifyTip.command && (
              <div className="flex items-start gap-2 rounded border border-white/10 bg-[#040914] p-3">
                <Terminal className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10F5A0]" />
                <code className="overflow-x-auto font-mono text-[11.5px] text-[#DCEAEB]">
                  {guide.selfVerifyTip.command}
                </code>
              </div>
            )}
          </div>
        </section>

        {guide.nextSteps && guide.nextSteps.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#14253B] pt-5">
            <span className="text-[13px] font-medium text-[#8FB0BA]">Recommended next engineering workflows:</span>
            <div className="flex flex-wrap gap-3">
              {guide.nextSteps.map((nx) => (
                <Link key={nx.href} href={nx.href} className="btn-secondary text-[13px]">
                  {nx.label}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ))}
            </div>
          </div>
        )}
      </article>
    </div>
  );
}
