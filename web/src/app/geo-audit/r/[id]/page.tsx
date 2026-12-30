import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Clock } from 'lucide-react';
import { GeoAuditToolClient, type PublicGeoAuditResult } from '@/components/GeoAuditToolClient';
import { PublicDarkShell } from '@/components/PublicDarkShell';
import { getSiteBaseUrl } from '@/lib/siteUrl';

export const dynamic = 'force-dynamic';

const REPORT_TOKEN_RE = /^[A-Za-z0-9_-]{16,43}$/;
const base = getSiteBaseUrl();

function safeHostname(rawUrl?: string): string {
  if (!rawUrl) return 'Website';
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return 'Website';
    return parsed.hostname;
  } catch {
    return 'Website';
  }
}

async function fetchPublicReport(id: string): Promise<PublicGeoAuditResult | null> {
  if (!REPORT_TOKEN_RE.test(id)) return null;
  const apiUrl = (process.env.INTERNAL_API_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
  try {
    const res = await fetch(`${apiUrl}/v1/public/geo-audit/${encodeURIComponent(id)}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    return data as PublicGeoAuditResult;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const report = await fetchPublicReport(id);
  const canonicalPath = `/geo-audit/r/${encodeURIComponent(id)}`;

  if (!report) {
    return {
      title: 'GEO Audit Report Not Found or Expired | PrismUV',
      description: 'This public GEO audit snapshot is unavailable or has passed its 30-day retention window.',
      robots: { index: false, follow: true },
      alternates: { canonical: canonicalPath },
    };
  }

  const host = safeHostname(report.url);
  const title = `${host} scored ${report.readiness_score}/100 · PrismUV GEO Audit`;
  const description = `AI Crawler Access ${report.access_score}/25, Schema & Metadata ${report.schema_score}/25, SSR Citability ${report.citability_score}/25 (${report.word_count} SSR words, HTTP ${report.http_status}).`;

  return {
    title,
    description,
    robots: { index: false, follow: true },
    alternates: { canonical: canonicalPath },
    openGraph: {
      url: `${base}${canonicalPath}`,
      type: 'article',
      title,
      description,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default async function SharedGeoAuditReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const report = await fetchPublicReport(id);

  if (!report) {
    return (
      <PublicDarkShell activePath="/geo-audit" ctaSource="geo_audit_expired">
        <section className="mx-auto max-w-2xl rounded-2xl border border-[#1B3552] bg-[#081323] p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#FBBF24]/40 bg-[#FBBF24]/10 text-[#FBBF24]">
            <Clock className="h-6 w-6" />
          </div>
          <h1 className="font-display text-2xl font-bold text-white">
            Report not found or expired
          </h1>
          <p className="text-[14.5px] leading-relaxed text-[#B4CAD1]">
            Public GEO audit snapshots expire after 30 days. Run a fresh live audit on any public URL in seconds with zero signup.
          </p>
          <div className="pt-2">
            <Link href="/geo-audit" className="btn-emerald inline-flex items-center gap-2">
              Run a fresh GEO audit
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </PublicDarkShell>
    );
  }

  return <GeoAuditToolClient faqs={[]} initialResult={report} readOnlySnapshot />;
}
