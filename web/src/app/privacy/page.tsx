import type { Metadata } from 'next';
import Link from 'next/link';
import { ClearLocalDataButton } from '@/components/ClearLocalDataButton';
import { EnglishDocNotice } from '@/components/EnglishDocNotice';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import { PrismMark } from '@/components/PrismMark';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'Privacy Policy & On-Device Storage',
  description:
    'How PrismUV handles Google OAuth, daily rotating SHA-256 IP hashes, browser localStorage keys, data deletion controls, and retention.',
  alternates: {
    canonical: '/privacy',
  },
  openGraph: {
    url: `${base}/privacy`,
    type: 'article',
    title: 'Privacy Policy | PrismUV',
    description:
      'Privacy-first optical analytics: daily rotating IP hashing, browser storage controls, and Google API Limited Use compliance.',
  },
};

export default function PrivacyPolicyPage() {
  const webPageSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Privacy Policy | PrismUV',
    url: `${base}/privacy`,
    description:
      'How PrismUV handles Google OAuth credentials, daily rotating SHA-256 IP hashes, browser localStorage keys, and user data deletion.',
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
      <JsonLdScripts idPrefix="privacy" schemas={[webPageSchema, breadcrumbSchema]} />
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
            <Link href="/terms" className="inline-flex min-h-[40px] items-center px-2 hover:text-white">
              Terms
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
          <p className="font-mono text-[12px] uppercase tracking-wider text-[#10F5A0]">
            Effective Date: December 14, 2026
          </p>
          <h1 className="font-display mt-2 text-[clamp(1.85rem,3vw,2.4rem)] font-bold text-white">
            PrismUV Privacy Policy &amp; Local Storage Disclosure
          </h1>
          <p className="mt-3 max-w-[56ch] text-[15px] leading-relaxed text-[#B4CAD1]">
            PrismUV (&ldquo;we&rdquo;, &ldquo;our&rdquo;, &ldquo;us&rdquo;) operates the optical web analytics,
            invalid-traffic filtering, and GEO observability platform at{' '}
            <a href="https://prismuv.com" className="inline-flex min-h-[26px] items-center text-[#22D3EE] hover:underline">
              https://prismuv.com
            </a>
            . This Privacy Policy explains what data we collect, what browser storage keys our site writes, and how you can clear or delete data.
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
                <strong className="text-white">Strict cookieless option:</strong> Sites instrumented with <code className="font-mono text-[13px] text-[#22D3EE]">data-cookieless=&quot;always&quot;</code> avoid all persistent client-side storage and generate ephemeral per-load identifiers only.
              </li>
              <li>
                <strong className="text-white">Minimal technical telemetry:</strong> Page URLs, referrers, device/viewport metadata, Core Web Vitals, bot/crawler verdicts, and builder-configured custom events.
              </li>
            </ul>
          </section>

          <section id="local-storage" className="py-7">
            <h2 className="font-display text-[1.25rem] font-bold text-white">
              4. Browser On-Device Storage Keys &amp; Cookies
            </h2>
            <p className="mt-3 max-w-[56ch]">
              When visiting <code className="font-mono text-[13px] text-[#22D3EE]">prismuv.com</code> in standard first-party mode, our web interface and self-telemetry SDK use zero third-party advertising cookies and only the exact browser keys listed below:
            </p>
            <ul className="mt-3 max-w-[56ch] list-disc space-y-2 pl-5">
              <li>
                <code className="font-mono text-[13px] text-[#10F5A0]">prismuv_theme</code> (<code className="font-mono text-[12.5px]">localStorage</code>): Remembers your darkroom or daylight UI preference locally.
              </li>
              <li>
                <code className="font-mono text-[13px] text-[#10F5A0]">prismuv_lang</code> (<code className="font-mono text-[12.5px]">localStorage</code>): Remembers your English or Chinese interface selection locally.
              </li>
              <li>
                <code className="font-mono text-[13px] text-[#10F5A0]">_pr_vid</code> &amp; <code className="font-mono text-[13px] text-[#10F5A0]">_pr_sid</code> (<code className="font-mono text-[12.5px]">localStorage</code>): First-party pseudonymous visitor ID and 30-minute rolling session ID created by our <code className="font-mono text-[12.5px]">/s/prismuv/prismuv.js</code> script in default mode (not stored on sites configured with <code className="font-mono text-[12.5px]">data-cookieless=&quot;always&quot;</code>).
              </li>
              <li>
                <code className="font-mono text-[13px] text-[#10F5A0]">prismuv_session</code> (<code className="font-mono text-[12.5px]">HttpOnly</code> signed cookie): Strictly functional authentication session set only when signing in to your Observatory workspace at <code className="font-mono text-[12.5px]">/login</code>.
              </li>
            </ul>
            <p className="mt-3 max-w-[56ch] text-[14px] text-[#9BB6C0]">
              We do not use IndexedDB or third-party ad-targeting cookies on <code className="font-mono text-[12.5px]">prismuv.com</code>. You can clear all local storage keys written by PrismUV immediately below:
            </p>
            <ClearLocalDataButton />
          </section>

          <section className="py-7">
            <h2 className="font-display text-[1.25rem] font-bold text-white">
              5. Retention, Security &amp; Data Deletion Requests
            </h2>
            <p className="mt-3 max-w-[56ch]">
              Raw telemetry events are stored in PostgreSQL partitioned tables with a default 90-day retention window, alongside aggregated daily statistics. Traffic uses TLS encryption in transit, API tokens and passwords use scrypt/SHA-256 cryptographic hashing, and sessions use signed HttpOnly cookies.
            </p>
            <p className="mt-3 max-w-[56ch]">
              You can remove any monitored site directly inside your Observatory workspace at any time. To request full account deletion or privacy inquiries, email{' '}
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
            <Link href="/terms" className="inline-flex min-h-[36px] items-center hover:text-white">Terms of Service</Link>
            <Link href="/docs" className="inline-flex min-h-[36px] items-center hover:text-white">Docs</Link>
          </div>
        </div>
      </footer>
      </div>
    </>
  );
}
