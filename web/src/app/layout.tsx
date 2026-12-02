import type { Metadata } from 'next';
import { Inter, Space_Grotesk } from 'next/font/google';
import { ThemeProvider } from '@/components/ThemeProvider';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'PrismUV — Optical Web Analytics, IVT Shield & AI Search Radar',
  description:
    'Separate real human visitors from bots and AI crawlers. Guard your AdSense revenue with Fail-Open protection and track AI citation traffic from one lightweight observatory.',
  icons: {
    icon: '/favicon.svg',
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('prismuv_theme');document.documentElement.setAttribute('data-theme',t==='darkroom'?'darkroom':'daylight');}catch(e){document.documentElement.setAttribute('data-theme','daylight');}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="daylight" className={`${inter.variable} ${spaceGrotesk.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
