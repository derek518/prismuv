import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishDocNotice } from '@/components/EnglishDocNotice';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import { PrismMark } from '@/components/PrismMark';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'Terms of Service',
  description:
    'Terms governing access to the PrismUV analytics platform, site instrumentation scripts, Fail-Open AdGuard, and subscription plans.',
  alternates: {
    canonical: '/terms',
  },
  openGraph: {
    url: `${base}/terms`,
    type: 'article',
    title: 'Terms of Service | PrismUV',
    description: 'Service terms for PrismUV Observatory, SDKs, REST API, and MCP integrations.',
  },
};

export default function TermsOfServicePage() {
  const webPageSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Terms of Service | PrismUV',
    url: `${base}/terms`,
    description:
      'Terms governing access to the PrismUV analytics platform, site instrumentation scripts, Fail-Open AdGuard, and subscription plans.',
  };
  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'Terms of Service', item: `${base}/terms` },
    ],
  };

  return (
    <>
      <JsonLdScripts idPrefix="terms" schemas={[webPageSchema, breadcrumbSchema]} />
      <div data-theme="darkroom" className="min-h-screen bg-[#050914] text-[#EEF6F5]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[#070F1E] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#10F5A0] focus:ring-2 focus:ring-[#10F5A0]"
      >
        Skip to main content
      </a>
      <header className="border-b border-[#14253B] bg-[#070F1E]">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link href="/" className="inline-flex min-h-[40px] items-center hover:opacity-90">
            <PrismMark size={24} variant="dark" />
          </Link>
          <nav aria-label="Legal navigation" className="flex flex-wrap items-center gap-3 text-[13.5px] font-medium text-[#A4C1CA]">
            <Link href="/" className="inline-flex min-h-[40px] items-center px-2 hover:text-white">
              Home
            </Link>
            <Link href="/about" className="inline-flex min-h-[40px] items-center px-2 hover:text-white">
              About
            </Link>
            <Link href="/docs" className="inline-flex min-h-[40px] items-center px-2 hover:text-white">
              Docs
            </Link>
            <Link href="/privacy" className="inline-flex min-h-[40px] items-center px-2 hover:text-white">
              Privacy
            </Link>
            <Link href="/contact" className="inline-flex min-h-[40px] items-center px-2 hover:text-white">
              Contact
            </Link>
            <Link
              href="/login"
              className="inline-flex min-h-[40px] items-center rounded-full border border-white/15 bg-white/5 px-4 text-white hover:bg-white/10"
            >
              Sign In
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="mb-6">
          <EnglishDocNotice />
        </div>
        <div className="border-b border-[#14253B] pb-6">
          <p className="font-mono text-[12px] uppercase tracking-wider text-[#22D3EE]">
            Effective Date: December 3, 2026
          </p>
          <h1 className="font-display mt-2 text-[clamp(1.85rem,3vw,2.4rem)] font-bold text-white">
            PrismUV Terms of Service
          </h1>
          <p className="mt-3 max-w-[56ch] text-[15px] leading-relaxed text-[#B4CAD1]">
            By accessing or using PrismUV at{' '}
            <a href="https://prismuv.com" className="inline-flex min-h-[26px] items-center text-[#22D3EE] hover:underline">
              https://prismuv.com
            </a>
            , our tracking SDKs, APIs, or MCP server tools, you agree to these Terms of Service.
          </p>
        </div>

        <div className="divide-y divide-[#14253B] text-[15px] leading-relaxed text-[#B4CAD1]">
          <section className="py-7">
            <h2 className="font-display text-[1.25rem] font-bold text-white">
              1. Accounts &amp; Authorized Site Ownership
            </h2>
            <p className="mt-3 max-w-[56ch]">
              You are responsible for safeguarding your login credentials and scoped Bearer API tokens (<code className="font-mono text-[13px] text-[#10F5A0]">prism_live_*</code>). You may only instrument websites, domains, or applications that you own or have explicit administrative authorization to monitor.
            </p>
          </section>

          <section className="py-7">
            <h2 className="font-display text-[1.25rem] font-bold text-white">
              2. Acceptable Use &amp; Telemetry Limits
            </h2>
            <p className="mt-3 max-w-[56ch]">
              You agree not to abuse ingestion endpoints (<code className="font-mono text-[13px] text-[#22D3EE]">/t/in</code>, <code className="font-mono text-[13px] text-[#22D3EE]">/t/v</code>, <code className="font-mono text-[13px] text-[#22D3EE]">/t/edge</code>), attempt unauthorized access to other workspaces, or submit sensitive payment card numbers, government IDs, or credentials as custom telemetry event properties.
            </p>
          </section>

          <section className="py-7">
            <h2 className="font-display text-[1.25rem] font-bold text-white">
              3. Fail-Open AdGuard &amp; Analytics Advisory Disclaimer
            </h2>
            <p className="mt-3 max-w-[56ch]">
              PrismUV provides heuristic bot scoring, AI crawler detection, and Fail-Open AdGuard gating to help reduce invalid traffic exposure. Final ad-network compliance (including Google AdSense policies) remains your responsibility, and we do not guarantee uninterrupted eligibility with third-party ad networks.
            </p>
          </section>

          <section className="py-7">
            <h2 className="font-display text-[1.25rem] font-bold text-white">
              4. Service Tiers, Changes &amp; Limitation of Liability
            </h2>
            <p className="mt-3 max-w-[56ch]">
              Core self-hosted features are provided free of charge under an as-is basis, while managed or paid workspace plans are governed by the plan terms displayed at signup. To the maximum extent permitted by law, PrismUV is not liable for indirect, incidental, or consequential damages resulting from service interruptions or configuration errors.
            </p>
          </section>

          <section className="py-7">
            <h2 className="font-display text-[1.25rem] font-bold text-white">
              5. Contact
            </h2>
            <p className="mt-3 max-w-[56ch]">
              Questions about these Terms or data handling can be sent to{' '}
              <a href="mailto:hello@prismuv.com" className="inline-flex min-h-[26px] items-center text-[#10F5A0] hover:underline">
                hello@prismuv.com
              </a>
              .
            </p>
          </section>
        </div>
      </main>

      <footer className="border-t border-[#14253B] bg-[#040812] py-8 text-[13px] text-[#8FAAB3]">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <span>PrismUV · https://prismuv.com</span>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/" className="inline-flex min-h-[36px] items-center hover:text-white">Home</Link>
            <Link href="/about" className="inline-flex min-h-[36px] items-center hover:text-white">About</Link>
            <Link href="/contact" className="inline-flex min-h-[36px] items-center hover:text-white">Contact</Link>
            <Link href="/privacy" className="inline-flex min-h-[36px] items-center hover:text-white">Privacy Policy</Link>
            <Link href="/docs" className="inline-flex min-h-[36px] items-center hover:text-white">Docs</Link>
          </div>
        </div>
      </footer>
      </div>
    </>
  );
}
