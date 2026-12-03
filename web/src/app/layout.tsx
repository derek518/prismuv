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
  display: 'swap',
});

const sora = Sora({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

const siteBase = getSiteBaseUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteBase),
  title: {
    default: 'PrismUV — Optical Web Analytics, IVT Shield & GEO Crawler Observatory',
    template: '%s · PrismUV',
  },
  description:
    'Separate real human visitors from bots and AI crawlers with 1 line of JS (<4KB). Guard AdSense revenue Fail-Open, measure ChatGPT & Perplexity referrals, and ship AI-ready telemetry.',
  icons: {
    icon: '/favicon.svg',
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
