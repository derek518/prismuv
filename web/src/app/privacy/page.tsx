import type { Metadata } from 'next';
import Link from 'next/link';
import { PrismMark } from '@/components/PrismMark';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'How PrismUV handles Google OAuth credentials, zero-plaintext-IP SHA-256 analytics hashing, telemetry retention, and user data deletion.',
  alternates: {
    canonical: '/privacy',
  },
  openGraph: {
    url: `${base}/privacy`,
    type: 'article',
    title: 'Privacy Policy — PrismUV',
    description:
      'Privacy-first optical analytics: daily rotating IP hashing, optional cookieless mode, and Google API Limited Use compliance.',
  },
};

export default function PrivacyPolicyPage() {
  const webPageSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Privacy Policy — PrismUV',
    url: `${base}/privacy`,
    description:
      'How PrismUV handles Google OAuth credentials, zero-plaintext-IP SHA-256 analytics hashing, telemetry retention, and user data deletion.',
  };
  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'Privacy Policy', item: `${base}/privacy` },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([webPageSchema, breadcrumbSchema]).replace(/</g, '\\u003c'),
        }}
      />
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
            <Link href="/docs" className="inline-flex min-h-[40px] items-center px-2 hover:text-white">
              Docs
            </Link>
            <Link href="/terms" className="inline-flex min-h-[40px] items-center px-2 hover:text-white">
              Terms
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
        <div className="border-b border-[#14253B] pb-6">
          <p className="font-mono text-[12px] uppercase tracking-wider text-[#10F5A0]">
            Effective Date: December 3, 2026
          </p>
          <h1 className="font-display mt-2 text-[clamp(1.85rem,3vw,2.4rem)] font-bold text-white">
            PrismUV Privacy Policy
          </h1>
          <p className="mt-3 max-w-[56ch] text-[15px] leading-relaxed text-[#B4CAD1]">
            PrismUV (&ldquo;we&rdquo;, &ldquo;our&rdquo;, &ldquo;us&rdquo;) operates the optical web analytics,
            invalid-traffic filtering, and GEO observability platform at{' '}
            <a href="https://prismuv.com" className="inline-flex min-h-[26px] items-center text-[#22D3EE] hover:underline">
              https://prismuv.com
            </a>
            . This Privacy Policy describes what data we collect, how it is processed, and how you can control or delete it.
          </p>
        </div>

        <div className="divide-y divide-[#14253B] text-[15px] leading-relaxed text-[#B4CAD1]">
          <section className="py-7">
            <h2 className="font-display text-[1.25rem] font-bold text-white">
              1. Account &amp; Google OAuth Information
            </h2>
            <p className="mt-3 max-w-[56ch]">
              When you register or sign in to PrismUV via email or Google OAuth 2.0, we receive only the basic profile scopes you authorize (<code className="font-mono text-[13px] text-[#10F5A0]">openid</code>, <code className="font-mono text-[13px] text-[#10F5A0]">email</code>, and <code className="font-mono text-[13px] text-[#10F5A0]">profile</code>): your email address, display name, profile avatar URL, and Google account subject identifier.
            </p>
            <p className="mt-3 max-w-[56ch]">
              We use this information strictly to authenticate your workspace, enforce HttpOnly HMAC session cookies, issue scoped API tokens you create, and send workspace alerts you explicitly enable. We do not sell account data or share it with data brokers or third-party ad networks.
            </p>
          </section>

          <section className="py-7">
            <h2 className="font-display text-[1.25rem] font-bold text-white">
              2. Google API Services User Data Policy (Limited Use)
            </h2>
            <p className="mt-3 max-w-[56ch]">
              PrismUV&apos;s use and transfer to any other app of information received from Google APIs adheres to the{' '}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[26px] items-center text-[#22D3EE] hover:underline"
              >
                Google API Services User Data Policy
              </a>
              , including the Limited Use requirements. We do not use Google user data to train generalized AI/ML models or serve targeted advertising.
            </p>
          </section>

          <section className="py-7">
            <h2 className="font-display text-[1.25rem] font-bold text-white">
              3. Privacy-First Website Telemetry &amp; Zero Plaintext IPs
            </h2>
            <ul className="mt-3 max-w-[56ch] list-disc space-y-2 pl-5">
              <li>
                <strong className="text-white">No plaintext IP storage:</strong> Visitor IP addresses are transformed immediately in memory into daily rotating SHA-256 digests (<code className="font-mono text-[13px] text-[#22D3EE]">ip_hash</code> and <code className="font-mono text-[13px] text-[#22D3EE]">ip24_hash</code>) before database persistence.
              </li>
              <li>
                <strong className="text-white">Cookieless option:</strong> Sites instrumented with PrismUV can run in strict cookieless mode with ephemeral session tokens and no cross-site tracking.
              </li>
              <li>
                <strong className="text-white">Minimal technical telemetry:</strong> Page URLs, referrers, device/viewport metadata, Core Web Vitals, bot/crawler verdicts, and builder-configured custom events.
              </li>
            </ul>
          </section>

          <section className="py-7">
            <h2 className="font-display text-[1.25rem] font-bold text-white">
              4. Retention, Security &amp; Data Deletion Requests
            </h2>
            <p className="mt-3 max-w-[56ch]">
              Raw telemetry events are stored in PostgreSQL partitioned tables with a default 90-day retention window, alongside aggregated daily statistics. Traffic uses TLS encryption in transit, API tokens and passwords use scrypt/SHA-256 cryptographic hashing, and sessions use signed HttpOnly cookies.
            </p>
            <p className="mt-3 max-w-[56ch]">
              You can remove any monitored site directly inside your Observatory workspace at any time. To request full account deletion or privacy inquiries, email{' '}
              <a href="mailto:derek518@gmail.com" className="inline-flex min-h-[26px] items-center text-[#10F5A0] hover:underline">
                derek518@gmail.com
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
            <Link href="/terms" className="inline-flex min-h-[36px] items-center hover:text-white">Terms of Service</Link>
            <Link href="/docs" className="inline-flex min-h-[36px] items-center hover:text-white">Docs</Link>
          </div>
        </div>
      </footer>
      </div>
    </>
  );
}
