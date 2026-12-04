import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Sign In or Create Free Workspace',
  description:
    'Sign in or create a free PrismUV workspace for privacy-first web analytics, 3-layer IVT AdGuard, AI crawler telemetry, and 36 MCP tools.',
  alternates: {
    canonical: '/login',
  },
  robots: { index: false, follow: false },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
