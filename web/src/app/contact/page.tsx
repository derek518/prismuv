import type { Metadata } from 'next';
import Link from 'next/link';
import { BookOpen, Github, Mail, ShieldCheck } from 'lucide-react';
import { EnglishDocNotice } from '@/components/EnglishDocNotice';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import { PublicDarkShell, SafeAtText } from '@/components/PublicDarkShell';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'Contact PrismUV Support & Security Disclosures',
  description:
    'Reach the PrismUV engineering team for workspace support, privacy and data deletion inquiries, WordPress plugin help, or security reports.',
  alternates: { canonical: '/contact' },
  openGraph: {
    url: `${base}/contact`,
    type: 'website',
    title: 'Contact PrismUV Support & Security',
    description: 'Direct email, GitHub Issues, and privacy inquiry channels for PrismUV Observatory and open-source SDKs.',
  },
};

export default function ContactPage() {
  const contactSchema = {
    '@context': 'https://schema.org',
    '@type': 'ContactPage',
    name: 'Contact PrismUV',
    url: `${base}/contact`,
    description: 'Support, security disclosure, and privacy contact channels for PrismUV.',
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'Contact', item: `${base}/contact` },
    ],
  };

  return (
    <>
      <JsonLdScripts idPrefix="contact" schemas={[contactSchema, breadcrumbSchema]} />
      <PublicDarkShell activePath="/contact" ctaSource="contact">
        <EnglishDocNotice />

        <section className="space-y-4">
          <p className="font-mono text-[12px] uppercase tracking-wider text-[#22D3EE]">
            Support · Security · Privacy Inquiries
          </p>
          <h1 className="font-display max-w-3xl text-[clamp(2rem,3.8vw,2.8rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white">
            Contact PrismUV Engineering &amp; Support
          </h1>
          <p className="max-w-[70ch] text-[15.5px] leading-relaxed text-[#CFE0E5]">
            Have a question about self-hosting Docker Compose, Cloudflare proxy forwarding, WordPress plugin behavior, or workspace data deletion? Use any of our direct engineering channels below.
          </p>
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          <article className="panel space-y-3 p-6">
            <div className="flex items-center gap-2.5 text-[#10F5A0]">
              <Mail className="h-5 w-5" />
              <h2 className="font-display text-[1.2rem] font-bold text-white">Email Support &amp; Privacy Requests</h2>
            </div>
            <p className="text-[14px] leading-relaxed text-[#B4CAD1]">
              For billing assistance, account or telemetry deletion requests, press verification, or responsible security disclosures (responses typically within 1–2 business days):
            </p>
            <a
              href="mailto:hello@prismuv.com"
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-4 py-2 font-mono text-[13.5px] font-semibold text-[#10F5A0] hover:bg-emerald-500/20"
            >
              <SafeAtText text="hello@prismuv.com" />
            </a>
          </article>

          <article className="panel space-y-3 p-6">
            <div className="flex items-center gap-2.5 text-[#22D3EE]">
              <Github className="h-5 w-5" />
              <h2 className="font-display text-[1.2rem] font-bold text-white">Open-Source Bugs &amp; SDK Issues</h2>
            </div>
            <p className="text-[14px] leading-relaxed text-[#B4CAD1]">
              <SafeAtText text="Report bugs or inspect source code for the FastAPI backend, `<4.5KB` SDK, `prismuv-mcp` server, WordPress integration, and Cloudflare Worker templates:" />
            </p>
            <a
              href="https://github.com/derek518/prismuv/issues"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2 font-mono text-[13px] font-semibold text-white hover:bg-white/10"
            >
              github.com/derek518/prismuv/issues
            </a>
          </article>
        </section>

        <section className="panel flex flex-wrap items-center justify-between gap-4 p-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[13.5px] font-bold text-white">
              <ShieldCheck className="h-4 w-4 text-[#10F5A0]" />
              <span>Self-Service Diagnostics &amp; Documentation</span>
            </div>
            <p className="text-[13.5px] text-[#9BB6C0]">
              Debug Cloudflare WAF challenges, inspect browser storage keys, or read integration recipes anytime without signing in.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 text-[13px] font-semibold">
            <Link href="/docs" className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3.5 text-white hover:bg-white/10">
              <BookOpen className="h-3.5 w-3.5 text-[#22D3EE]" />
              API &amp; Setup Docs
            </Link>
            <Link href="/privacy#local-storage" className="inline-flex min-h-[36px] items-center rounded-lg border border-white/15 bg-white/5 px-3.5 text-white hover:bg-white/10">
              Manage Local Storage
            </Link>
          </div>
        </section>
      </PublicDarkShell>
    </>
  );
}
