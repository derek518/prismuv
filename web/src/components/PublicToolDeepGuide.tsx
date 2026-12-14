import Link from 'next/link';
import { AlertCircle, ShieldCheck } from 'lucide-react';
import { PRISMUV_SCREENSHOTS } from '@/lib/press-data';

interface GuideTable {
  caption?: string;
  headers: string[];
  rows: string[][];
}

interface GuideSection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  table?: GuideTable;
}

interface PublicGuideContent {
  sections: GuideSection[];
  honestBoundaries: {
    heading: string;
    items: string[];
  };
  selfVerifyTip: {
    heading: string;
    body: string;
  };
}

const PUBLIC_TOOL_GUIDES: Record<'geo-audit' | 'llms-txt-generator' | 'robots-txt-ai-checker', PublicGuideContent> = {
  'geo-audit': {
    sections: [
      {
        id: 'four-pillar-matrix',
        heading: 'How PrismUV calculates your 100-point GEO Citability Score',
        paragraphs: [
          'Ranking inside Google AI Overviews, ChatGPT Web Search, and Perplexity requires passing four distinct gates before a language model ever weighs your copy. A strong visual landing page that blocks OAI-SearchBot or hides its comparison tables inside client-only React components often scores high in Lighthouse yet earns zero AI citations.',
          'PrismUV grades every live URL across four transparent 25-point pillars without requiring JavaScript hydration on our server fetch:',
        ],
        table: {
          caption: '4-Pillar 100-Point GEO Scoring Breakdown',
          headers: ['Pillar', 'Max Points', 'What Is Inspected', 'Common Failure Mode'],
          rows: [
            ['Access', '25 pts', 'HTTP 200 status, meta robots, AI bots in /robots.txt, /llms.txt, /sitemap.xml', 'Cloudflare WAF or CMS blocks OAI-SearchBot or missing /llms.txt'],
            ['Schema', '25 pts', 'Title length, Meta description, canonical link, OpenGraph tags, standalone JSON-LD', 'JSON-LD wrapped in SPA state or missing WebApplication / FAQPage'],
            ['Citability', '25 pts', 'Raw SSR word count without JS, H1/H2 hierarchy, HTML tables, lists, Q&A headings', 'Thin CSR pages (< 150 SSR words) or hero marketing slogans without facts'],
            ['Signal', '25 pts', '30d observed edge AI crawls (/t/edge), AI referral human UV, clean LCP P75', 'Never installed edge crawler logging or zero AI discovery submission'],
          ],
        },
      },
      {
        id: 'ssr-density-matters',
        heading: 'Why raw non-JS SSR token density beats SPA marketing pages for OAI-SearchBot & ClaudeBot',
        paragraphs: [
          'Search retrieval bots such as OAI-SearchBot, ChatGPT-User, Claude-SearchBot, and PerplexityBot prioritize speed and bandwidth budgets. When fetching documentation or utility pages, many retrieval workers extract directly from the initial HTTP HTML response without executing heavy client-side hydration bundles.',
          'Aim for 1,500 to 2,200 words of crisp, fact-dense HTML on flagship pages: lead with an answer-first summary paragraph, include at least two structured HTML <table> comparisons with quantitative metrics, state honest product limits, and mirror expandable <details> FAQs 1:1 inside FAQPage JSON-LD.',
          'Equally vital is keeping edge HTML delivery fast via Cloudflare public caching (Cache-Control: public, max-age=3600, s-maxage=86400) and pruning thin parameter variants from sitemap.xml so retrieval bots spend budget solely on comprehensive, high-signal canonical URLs.',
          'Each PrismUV /geo-audit scan verifies six core citation authority signals simultaneously: /llms.txt UTF-8 byte budget adherence at or below 8,192 bytes, companion /llms-full.txt discovery coverage, an accessible /press brand entity sheet, standalone un-wrapped JSON-LD blocks, raw SSR authority depth crossing 1,500 rendered words on flagship URLs, and clean public CDN edge cache-control headers across both HTML and Markdown endpoints.',
        ],
        bullets: [
          'Keep primary H1 aligned directly to real search intent rather than vague artistic taglines.',
          'Expose individual JSON-LD objects in clean <script type="application/ld+json"> tags with top-level @context so strict crawlers parse every schema node cleanly.',
          'Pair /press fact tables and real 1280x720 product UI screenshots (ImageObject) so answer engines corroborate claims externally.',
        ],
      },
    ],
    honestBoundaries: {
      heading: 'Honest boundaries: Free check vs. Authenticated workspace',
      items: [
        'This public /geo-audit endpoint inspects one URL at a time with strict SSRF protection and rate limiting; the 25-point Signal pillar shows historical AI crawls once your domain connects /t/edge inside a free PrismUV workspace.',
        'Passing static technical checks unlocks crawl eligibility, but sustained first-page ChatGPT Search placement also depends on external entity mentions (GitHub, npm, directories, and documentation backlinks).',
        'Multi-locale sites should verify canonical tags point cleanly to each language path and avoid stuffing thin parametric variants into sitemap.xml.',
      ],
    },
    selfVerifyTip: {
      heading: '5-second curl SSR citability self-check',
      body: 'Run `curl -A "OAI-SearchBot/1.0" -s https://yourdomain.com/your-page | wc -w` (or check response size without executing JavaScript) and `curl -sI https://yourdomain.com/llms.txt` to confirm HTTP 200 and clean server-rendered text.',
    },
  },

  'llms-txt-generator': {
    sections: [
      {
        id: 'discovery-spec-matrix',
        heading: 'Designing /llms.txt vs. /llms-full.txt vs. /sitemap.xml vs. /robots.txt',
        paragraphs: [
          'Shipping a 40 KB monolithic /llms.txt wastes retriever context budget and risks silent truncation by automated model fetchers. High-performing AI documentation hubs keep /llms.txt razor-sharp as a curated map strictly under 8 KB while linking directly to /llms-full.txt for deep factual specifications.',
          'Use the discovery matrix below when structuring files at your domain root:',
        ],
        table: {
          caption: 'Root Discovery Files Architecture Comparison',
          headers: ['File Path', 'Target Consumer', 'Recommended Size & Content-Type', 'Primary Purpose'],
          rows: [
            ['/llms.txt', 'LLMs, IDE agents, OAI-SearchBot', '<= 8 KB · text/markdown; charset=utf-8', 'Curated architecture pitch, key URLs, pointer to /llms-full.txt & /press'],
            ['/llms-full.txt', 'Deep model context & retrieval', 'Full spec (20–80 KB) · text/markdown', 'Exhaustive facts, specs, comparison matrices, pricing & FAQ text'],
            ['/sitemap.xml', 'Googlebot, Bingbot, IndexNow', 'Clean indexable canonicals only (application/xml)', 'Authoritative crawl list excluding noindex thin variants'],
            ['/robots.txt', 'All search & AI crawlers', 'Concise text/plain directives', 'Allow AI search bots explicitly alongside Sitemap URL'],
          ],
        },
      },
      {
        id: 'hosting-checklist',
        heading: 'Deploying clean Markdown MIME & CDN cache headers across stacks',
        paragraphs: [
          'Always verify how your reverse proxy, CDN, or framework serves static files at the domain root. Returning HTML fallback 404 shells or private no-cache directives wastes origin worker CPU and causes crawler retries. Run automated curl checks against /llms.txt, /llms-full.txt, and /press immediately after deploying new routes so every discovery file exposes accurate canonical URLs matching HTML canonical headers.',
          'To eliminate synchronization drift between documentation and production HTML, derive /llms.txt, /llms-full.txt, and /sitemap.xml from the same route registry at build time. Confirm with automated release smoke tests that GET /llms.txt stays strictly under 8,192 UTF-8 bytes with HTTP 200 and clean Markdown headers, while exhaustive parameter matrices, regional pricing comparisons, and multi-endpoint developer specs reside inside /llms-full.txt without inflating the compact root index.',
        ],
        bullets: [
          'Next.js Static / App Router: place curated files in public/ and enforce Content-Type: text/markdown; charset=utf-8 + Cache-Control: public, max-age=3600, s-maxage=86400 via Cloudflare Workers or public/_headers.',
          'FastAPI / Python Origins: return PlainTextResponse(..., media_type="text/markdown; charset=utf-8") with explicit Cache-Control headers and first-party crawler edge logging.',
          'Avoid duplicate or soft-404 URLs in /sitemap.xml: any thin page marked noindex should be excluded before generating /llms.txt summaries.',
        ],
      },
      {
        id: 'token-budget-hygiene',
        heading: 'Token-budget discipline, canonical URL hygiene, and recurring drift maintenance',
        paragraphs: [
          'Answer engines typically enforce tight HTTP payload and context-window budgets when retrieving root markdown manifests during live search synthesis. Keeping /llms.txt under 8 KB (roughly 1,200 to 1,800 whitespace tokens) ensures OAI-SearchBot, ChatGPT-User, and ClaudeBot absorb your flagship landing URLs, pricing boundaries, category summaries, press kit proof, and pointer to /llms-full.txt inside the very first chunk without mid-file truncation.',
          'Treat /llms.txt as a living architectural contract rather than a one-time SEO checkbox. Whenever you ship new calculator categories, localize into Spanish, Japanese, German, French, or Portuguese, adjust API quotas, or publish canonical 1280x720 press screenshots under /press/, wire your static site generator or CI script to rebuild /llms.txt and /llms-full.txt automatically from the exact same source-of-truth route catalog that produces /sitemap.xml.',
          'Equally important is matching every link in /llms.txt byte-for-byte against rel="canonical" HTML headers: never mix www and apex hostnames, strip trailing slashes consistently with your edge Worker rules, exclude noindex embeds or utility routes, and reserve plain factual language over marketing adjectives so language models can lift verifiable specifications verbatim.',
          'When auditing generated Markdown output before deploy, verify that each category heading groups tightly related workflows and exposes explicit numeric specs, such as supported file limits, dataset versions, free tier quotas, or supported programming languages, rather than vague slogans. Answer engines frequently synthesize structured comparison tables directly from clean /llms.txt and /llms-full.txt sections.',
          'Finally, structure your root /llms.txt top-down: start with the official product name as an H1, place a one-sentence positioning blockquote underneath, insert a compact Key facts bullet list resolving any brand spelling ambiguity or privacy model questions, and curate 12 to 15 flagship links alongside explicit links to /press and /llms-full.txt. Move exhaustive state/country pages, 50-tool inventories, and full API reference specs into /llms-full.txt so both fast RAG fetchers and deep coding agents receive the exact context density they require without losing links mid-stream.',
        ],
        bullets: [
          'Keep every root /llms.txt under 8,192 UTF-8 bytes and fail your CI build automatically if a new product route pushes the index summary above threshold.',
          'Reserve /llms-full.txt (typically 20 KB to 60 KB) for full jurisdiction indexes, parameter tables, API endpoint inventories, same-criteria competitor comparisons, and canonical screenshot URLs.',
          'List at least one verified /press fact sheet URL and direct PNG UI screenshot URLs inside both manifests so multimodal answer engines can cite authentic interface captures.',
          'Re-submit modified /llms.txt, /llms-full.txt, and flagship tool URLs via IndexNow immediately after production deploys instead of waiting passively for scheduled crawls.',
          'Configure Cloudflare Workers or CDN page rules with explicit s-maxage=86400 public edge caching and text/markdown charset headers so automated LLM crawlers receive instant cached responses globally.',
        ],
      },
    ],
    honestBoundaries: {
      heading: 'Honest boundaries and crawler limits',
      items: [
        'This free generator scans up to 20 core URLs from your public /sitemap.xml over strict non-JS HTTP fetches; client-rendered SPAs with blank HTML shells will yield minimal titles and descriptions until SSR is enabled.',
        '/llms.txt complements rather than replaces strong on-page HTML copy, JSON-LD Schema, and external authority links.',
        'If your firewall challenges non-browser user agents or blocks datacenter IPs indiscriminately, even a valid /llms.txt will fail automated inspection.',
      ],
    },
    selfVerifyTip: {
      heading: '5-second MIME & size verification',
      body: 'Run `curl -sI https://prismuv.com/llms.txt` and `curl -s https://prismuv.com/llms.txt | wc -c` to verify `content-type: text/markdown; charset=utf-8`, public edge caching headers, and size cleanly under 8,192 bytes.',
    },
  },

  'robots-txt-ai-checker': {
    sections: [
      {
        id: 'search-vs-training-bots',
        heading: 'Search Retrieval Crawlers vs. Model Training Crawlers Explained',
        paragraphs: [
          'The most costly GEO mistake websites make is flipping an aggressive CDN toggle that bans every AI user agent indiscriminately. Model providers cleanly separate training crawlers (used months later to build foundation weights) from live search retrieval bots that fetch your site today to cite links in real user answers.',
          'Know which bots power clickable referral traffic before deploying your robots.txt:',
        ],
        table: {
          caption: 'Key AI User-Agents & Impact on Search Citations',
          headers: ['User-Agent Token', 'Operator', 'Category', 'Effect of Disallow: /'],
          rows: [
            ['OAI-SearchBot', 'OpenAI', 'Live AI Search', 'Removes live page snippets & clickable ChatGPT Search citations'],
            ['ChatGPT-User', 'OpenAI', 'Live On-Demand Fetch', 'Prevents ChatGPT browsing & real-time link verification'],
            ['GPTBot', 'OpenAI', 'Model Training Corpus', 'Opts pages out of OpenAI pre-training while keeping SearchBot live'],
            ['ClaudeBot / Claude-SearchBot', 'Anthropic', 'AI Search & Docs', 'Hides docs/pricing from Claude live citation answers'],
            ['PerplexityBot', 'Perplexity', 'Live AI Answer Engine', 'Drops page inclusion inside Perplexity Search citations'],
            ['Googlebot / Google-Extended', 'Google', 'Search/AIO vs. Training', 'Blocking Google-Extended opts out of Gemini training without hurting Google Search/AIO'],
          ],
        },
      },
      {
        id: 'cloudflare-waf-pitfalls',
        heading: 'Why Cloudflare Managed Bot toggles silently zero out ChatGPT referrals',
        paragraphs: [
          'Even with an immaculate Allow: / rule inside /robots.txt, third-party CDN security presets (such as "Block AI Scrapers and Crawlers" or Turnstile interstitial challenges triggered on datacenter ASNs) can intercept OAI-SearchBot and ClaudeBot at the edge with HTTP 403 challenges before your application ever responds.',
          'Always pair robots.txt policy verification with actual edge telemetry logging (/t/edge) so you can see real HTTP 200 status codes alongside timestamped crawler visits.',
          'Equally important in multi-route sites is reviewing longest-prefix path precedence: a stray Disallow rule for wildcard parameters or a blocked /press folder can unintentionally strip rich screenshot verification or parameter preview indexing across search and AI assistants alike.',
          'Run automated post-deploy regression checks using explicit search bot user-agents (such as curl -A OAI-SearchBot and curl -A Claude-SearchBot) against key landing routes, /llms.txt, and /press. Verifying HTTP 200 edge status codes alongside live /t/edge crawler logs catches accidental WAF challenges or Cloudflare Managed Bot rule regressions immediately before referral traffic drops across OpenAI, Anthropic, or Perplexity search surfaces.',
        ],
        bullets: [
          'Verify robots.txt explicitly allows OAI-SearchBot, ChatGPT-User, ClaudeBot, PerplexityBot, and Googlebot on landing pages, tool routes, /press, and /llms.txt.',
          'Keep private workspaces (/app/, /v1/, /auth/, /t/) disallowed so crawlers spend budget exclusively on public evergreen pages.',
          'Confirm Cloudflare Workers do not rewrite or challenge requests coming from verified OpenAI, Anthropic, or Perplexity ASNs.',
        ],
      },
      {
        id: 'rfc-9309-precedence',
        heading: 'RFC 9309 path specificity, crawl-delay side effects, and edge WAF parity',
        paragraphs: [
          'Under RFC 9309, crawlers do not evaluate robots.txt directives strictly from top to bottom; they select the most specific User-agent group matching their token (so a dedicated OAI-SearchBot or GPTBot block overrides User-agent: *) and then resolve competing Allow and Disallow paths inside that matched group by longest prefix character length. A common silent failure occurs when a site adds Disallow: /tools/*?* after an Allow: /tools/ rule or blocks /_next/ or static screenshot folders needed to inspect page media.',
          'Avoid setting legacy Crawl-delay directives across AI search user-agents unless your origin server is genuinely CPU-bound on uncached HTML. While Googlebot ignores Crawl-delay, several automated fetchers and emerging search bots honor strict wait intervals that stall multi-page discovery or prevent timely freshness updates after you deploy new pricing, benchmarks, or schema improvements.',
          'Finally, remember that robots.txt only governs compliant crawler behavior at layer seven after TLS termination; CDN bot fights, Super Bot Fight Mode, managed Turnstile rules, and aggressive ASN rate limits can silently intercept OAI-SearchBot or PerplexityBot with HTTP 403 challenges before GET /robots.txt or GET /llms.txt ever logs in your application. Pair clean robots.txt syntax with live first-party edge crawler logging (/t/edge) to verify real 200 status delivery continuously.',
        ],
        bullets: [
          'Separate search retrieval blocks (OAI-SearchBot, ChatGPT-User, Claude-SearchBot, PerplexityBot: Allow /) cleanly from optional training blocks (GPTBot, CCBot, Bytespider) whenever policy requires training opt-out without losing citations.',
          'Explicitly permit /press, /press/, /llms.txt, /llms-full.txt, and /sitemap.xml in every active crawler group and declare full absolute https:// Sitemap URLs at the bottom.',
          'Audit static CDN security rules quarterly so well-intentioned "Block AI Scrapers" dashboard toggles never accidentally block search referral traffic.',
        ],
      },
    ],
    honestBoundaries: {
      heading: 'Honest boundaries and robots.txt behavior',
      items: [
        'robots.txt is a voluntary crawl directive honored by major search and AI platforms (OpenAI, Anthropic, Perplexity, Google, Bing), not an authentication barrier against malicious scrapers.',
        'Allowing OAI-SearchBot grants indexing eligibility cleanly, while earning #1 placement still requires strong Schema, comparison density, and verified external citations.',
        'Changes to robots.txt are picked up gradually over hours to days depending on each crawler’s cache TTL.',
      ],
    },
    selfVerifyTip: {
      heading: '5-second bot user-agent HTTP check',
      body: 'Run `curl -A "OAI-SearchBot/1.0" -sI https://prismuv.com/llms.txt` and `curl -s https://prismuv.com/robots.txt | head -n 30` to prove your origin returns HTTP 200 rather than a 403 WAF challenge.',
    },
  },
};

export function PublicToolDeepGuide({
  slug,
}: {
  slug: 'geo-audit' | 'llms-txt-generator' | 'robots-txt-ai-checker';
}) {
  const shot = PRISMUV_SCREENSHOTS.find((s) => s.route === `/${slug}`);
  const guide = PUBLIC_TOOL_GUIDES[slug];

  return (
    <div className="space-y-8">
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

      <article className="panel space-y-8 p-6 sm:p-8">
        {guide.sections.map((sec) => (
          <section key={sec.id} className="space-y-3">
            <h2 className="font-display text-[1.4rem] font-bold text-white">{sec.heading}</h2>
            {sec.paragraphs.map((p, idx) => (
              <p key={idx} className="max-w-[78ch] text-[14.5px] leading-relaxed text-[#CFE0E5]">
                {p}
              </p>
            ))}
            {sec.bullets && (
              <ul className="max-w-[78ch] list-disc space-y-1.5 pl-5 text-[14px] leading-relaxed text-[#B4CAD1]">
                {sec.bullets.map((b, idx) => (
                  <li key={idx}>{b}</li>
                ))}
              </ul>
            )}
            {sec.table && (
              <div className="pt-2">
                {sec.table.caption && (
                  <p className="mb-2 font-mono text-[11px] uppercase tracking-wider text-[#8FB0BA]">
                    {sec.table.caption}
                  </p>
                )}
                <div className="overflow-x-auto rounded-lg border border-[#14253B]">
                  <table className="w-full min-w-[680px] text-left text-[13px]">
                    <thead className="border-b border-[#1A2D45] bg-[#0B1728] text-[11.5px] uppercase tracking-wider text-[#8FB0BA]">
                      <tr>
                        {sec.table.headers.map((h) => (
                          <th key={h} scope="col" className="px-4 py-3 font-semibold">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#14253B] bg-[#070F1E]">
                      {sec.table.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="align-top">
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className={`px-4 py-3 ${
                                cIdx === 0 ? 'font-semibold text-white' : 'text-[#CFE0E5]'
                              }`}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        ))}

        <div className="grid gap-4 border-t border-[#14253B] pt-6 md:grid-cols-2">
          <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-4">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold text-amber-300">
              <AlertCircle className="h-4 w-4 text-amber-400" />
              <span>{guide.honestBoundaries.heading}</span>
            </div>
            <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[13px] leading-relaxed text-[#CFE0E5]">
              {guide.honestBoundaries.items.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-[#10F5A0]/30 bg-[#08251C]/50 p-4">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#10F5A0]">
              <ShieldCheck className="h-4 w-4 text-[#10F5A0]" />
              <span>{guide.selfVerifyTip.heading}</span>
            </div>
            <p className="mt-2 font-mono text-[12.5px] leading-relaxed text-[#CFE0E5]">
              {guide.selfVerifyTip.body}
            </p>
          </div>
        </div>
      </article>
    </div>
  );
}
