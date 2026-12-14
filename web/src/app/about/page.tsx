import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Code2, Lock, ShieldCheck } from 'lucide-react';
import { EnglishDocNotice } from '@/components/EnglishDocNotice';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import { PublicDarkShell, SafeAtText } from '@/components/PublicDarkShell';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: {
    absolute: 'About PrismUV · Open-Source Analytics & GEO Architecture',
  },
  description:
    'Learn how PrismUV separates clean human traffic from datacenter bots and fake AI crawlers on an MIT PostgreSQL 17 and FastAPI stack.',
  alternates: { canonical: '/about' },
  openGraph: {
    url: `${base}/about`,
    type: 'website',
    title: 'About PrismUV · Pure Human Analytics & GEO Radar',
    description:
      'MIT open-source web analytics, 300ms Fail-Open AdGuard, AI crawler IP verification, and 36 MCP tools built for indie publishers and SaaS teams.',
  },
};

export default function AboutPage() {
  const aboutSchema = {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    name: 'About PrismUV',
    url: `${base}/about`,
    description:
      'Engineering architecture, MIT open-source licensing, and privacy-first telemetry principles behind PrismUV.',
  };

  const orgSchema = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'PrismUV',
    url: `${base}/`,
    email: 'hello@prismuv.com',
    logo: `${base}/icon-512.png`,
    sameAs: [
      'https://github.com/derek518/prismuv',
      'https://www.npmjs.com/package/prismuv-mcp',
      'https://glama.ai/mcp/servers/derek518/prismuv',
    ],
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'About', item: `${base}/about` },
    ],
  };

  return (
    <>
      <JsonLdScripts idPrefix="about" schemas={[aboutSchema, orgSchema, breadcrumbSchema]} />
      <PublicDarkShell activePath="/about" ctaSource="about">
        <EnglishDocNotice />

        <section className="space-y-4">
          <p className="font-mono text-[12px] uppercase tracking-wider text-[#10F5A0]">
            MIT Open-Source Telemetry · Built for Publishers &amp; Builders
          </p>
          <h1 className="font-display max-w-4xl text-[clamp(2rem,3.8vw,2.9rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white">
            Why We Built PrismUV: Separate Real Human Intent From Bot Noise
          </h1>
          <p className="max-w-[74ch] text-[15.5px] leading-relaxed text-[#CFE0E5]">
            Most lightweight analytics tools count every executed beacon equally, leaving SaaS founders chasing inflated funnels and AdSense publishers exposed to datacenter invalid traffic or misconfigured Cloudflare blocks. PrismUV treats traffic optics as a first-class pipeline: splitting clean human visitors, verified AI search crawlers, suspect proxies, and automated scrapers inside one ~4.3 KB gzip script.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link href="/demo" className="btn-emerald">
              Explore 5-Tab Live Demo
              <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="https://github.com/derek518/prismuv"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary"
            >
              Inspect MIT Source on GitHub
            </a>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          <article className="panel space-y-2.5 p-5">
            <ShieldCheck className="h-5 w-5 text-[#10F5A0]" />
            <h2 className="font-display text-[1.15rem] font-bold text-white">300ms Fail-Open AdGuard</h2>
            <p className="text-[13.5px] leading-relaxed text-[#B4CAD1]">
              <SafeAtText text="Pre-bid gating (`/t/v` & `guardPixel()`) shields conversion pixels and ad slots against headless bots without slowing human sessions or blocking verified `Mediapartners-Google` crawlers." />
            </p>
          </article>
          <article className="panel space-y-2.5 p-5">
            <Lock className="h-5 w-5 text-[#22D3EE]" />
            <h2 className="font-display text-[1.15rem] font-bold text-white">Zero Plaintext IP Persistence</h2>
            <p className="text-[13.5px] leading-relaxed text-[#B4CAD1]">
              <SafeAtText text={'Incoming IPs are hashed in memory into daily rotating SHA-256 digests (`ip_hash` and `/24` `ip24_hash`) with strict `data-cookieless="always"` mode available.'} />
            </p>
          </article>
          <article className="panel space-y-2.5 p-5">
            <Code2 className="h-5 w-5 text-[#FBBF24]" />
            <h2 className="font-display text-[1.15rem] font-bold text-white">Single-Database Sovereignty</h2>
            <p className="text-[13.5px] leading-relaxed text-[#B4CAD1]">
              <SafeAtText text="Runs on FastAPI, PostgreSQL 17, and Next.js (`docker compose up -d --build`) with no ClickHouse cluster overhead and native `prismuv-mcp` (36 tools)." />
            </p>
          </article>
        </section>

        <section className="panel space-y-4 p-6">
          <h2 className="font-display text-[1.35rem] font-bold text-white">Transparency, Legal &amp; Press Verification</h2>
          <p className="max-w-[74ch] text-[14px] leading-relaxed text-[#B4CAD1]">
            Every benchmark figure published on PrismUV documents its exact dataset window, telemetry caveats, and verification commands. Inspect our verified product dossier, browser storage disclosures, or contact our team directly:
          </p>
          <div className="flex flex-wrap gap-3 text-[13.5px] font-medium">
            <Link href="/press" className="inline-flex min-h-[36px] items-center rounded-lg border border-white/15 bg-white/5 px-3.5 text-white hover:bg-white/10">
              Official Press Kit
            </Link>
            <Link href="/privacy" className="inline-flex min-h-[36px] items-center rounded-lg border border-white/15 bg-white/5 px-3.5 text-white hover:bg-white/10">
              Privacy &amp; Storage Policy
            </Link>
            <Link href="/terms" className="inline-flex min-h-[36px] items-center rounded-lg border border-white/15 bg-white/5 px-3.5 text-white hover:bg-white/10">
              Terms of Service
            </Link>
            <Link href="/contact" className="inline-flex min-h-[36px] items-center rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-3.5 text-[#10F5A0] hover:bg-emerald-500/20">
              Contact PrismUV Team
            </Link>
          </div>
        </section>
      </PublicDarkShell>
    </>
  );
}
