import type { Metadata } from 'next';
import { IBM_Plex_Sans, JetBrains_Mono, Sora } from 'next/font/google';
import { ThemeProvider } from '@/components/ThemeProvider';
import { I18nProvider } from '@/components/I18nProvider';
import { PrismSelfTracker } from '@/components/PrismSelfTracker';
import { getSiteBaseUrl } from '@/lib/siteUrl';
import './globals.css';

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'optional',
});

const sora = Sora({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-display',
  display: 'optional',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'optional',
});

const siteBase = getSiteBaseUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteBase),
  title: {
    default: 'PrismUV — Optical Web Analytics, IVT Shield & GEO Crawler Observatory',
    template: '%s · PrismUV',
  },
  description:
    'Privacy-first web analytics with 1-line JS (<4KB), 3-layer bot shield, Fail-Open AdGuard, AI crawler GEO radar, Creem/Stripe RPV, and 36 MCP tools.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon.ico', sizes: '32x32' },
    ],
  },
  openGraph: {
    type: 'website',
    siteName: 'PrismUV',
    title: 'PrismUV — Split Noisy Traffic into Pure Human Truth',
    description:
      '1-line single-JS telemetry (<4KB gzip), 3-layer IVT bot separation, Fail-Open AdGuard, AI citation radar, Creem/Stripe RPV attribution, and 36-tool MCP server.',
    url: siteBase,
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PrismUV — Optical Web Analytics & AdSense Guard',
    description:
      '1-line JS installation, real human UV filtering, Creem/Stripe RPV attribution, GEO & AI Citation radar, and 36 MCP tools.',
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('prismuv_theme');document.documentElement.setAttribute('data-theme',t==='daylight'?'daylight':'darkroom');}catch(e){document.documentElement.setAttribute('data-theme','darkroom');}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="darkroom"
      className={`${ibmPlexSans.variable} ${sora.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <link rel="alternate" type="text/plain" href={`${siteBase}/llms.txt`} title="llms.txt" />
        <link rel="alternate" type="text/plain" href={`${siteBase}/llms-full.txt`} title="llms-full.txt" />
        <link rel="alternate" type="text/markdown" href={`${siteBase}/pricing.md`} title="pricing.md" />
        <link rel="alternate" type="text/markdown" href={`${siteBase}/docs/api.md`} title="api.md" />
        <link rel="alternate" type="text/markdown" href={`${siteBase}/docs/ai-integration.md`} title="ai-integration.md" />
        <link rel="alternate" type="text/markdown" href={`${siteBase}/docs/prismuv-skill.md`} title="prismuv-skill.md" />
        <link rel="alternate" type="application/json" href={`${siteBase}/openapi.json`} title="OpenAPI" />
        <link rel="describedby" type="application/openapi+json" href={`${siteBase}/openapi.json`} />
        <link
          rel="alternate"
          type="application/json"
          href={`${siteBase}/.well-known/mcp/server-card.json`}
          title="MCP server card"
        />
        <link rel="service-doc" href={`${siteBase}/docs`} />
      </head>
      <body>
        <ThemeProvider>
          <I18nProvider>
            {children}
            <PrismSelfTracker />
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
