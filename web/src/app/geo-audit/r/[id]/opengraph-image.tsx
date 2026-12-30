import { ImageResponse } from 'next/og';

export const runtime = 'nodejs';
export const alt = 'PrismUV Shared GEO Audit Snapshot';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const REPORT_TOKEN_RE = /^[A-Za-z0-9_-]{16,43}$/;

interface ReportSnapshot {
  url?: string;
  readiness_score?: number;
  access_score?: number;
  schema_score?: number;
  citability_score?: number;
  http_status?: number;
  word_count?: number;
}

function safeHost(rawUrl?: string): string {
  if (!rawUrl) return 'GEO Audit Snapshot';
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return 'GEO Audit Snapshot';
    return parsed.hostname.slice(0, 48);
  } catch {
    return 'GEO Audit Snapshot';
  }
}

function clampInt(raw: unknown, max: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(max, Math.round(n)));
}

async function loadSnapshot(id: string): Promise<ReportSnapshot | null> {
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
    return data as ReportSnapshot;
  } catch {
    return null;
  }
}

export default async function GeoAuditReportOgImage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const report = await loadSnapshot(id);
  const host = safeHost(report?.url);
  const score = clampInt(report?.readiness_score, 100);
  const access = clampInt(report?.access_score, 25);
  const schema = clampInt(report?.schema_score, 25);
  const citability = clampInt(report?.citability_score, 25);
  const httpStatus = clampInt(report?.http_status, 999);
  const words = clampInt(report?.word_count, 10000000);

  const pillars = [
    { label: 'AI Crawler Access', value: access, color: '#10F5A0' },
    { label: 'Schema & Metadata', value: schema, color: '#22D3EE' },
    { label: 'SSR Citability', value: citability, color: '#38BDF8' },
  ];

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: '#050914',
          color: '#EEF6F5',
          padding: '52px 64px',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        <div
          style={{
            height: 6,
            width: '100%',
            background: 'linear-gradient(90deg, #10F5A0 0%, #22D3EE 50%, #38BDF8 100%)',
            borderRadius: 4,
          }}
        />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <svg width="44" height="44" viewBox="0 0 64 64" fill="none">
              <path d="M 30 8 L 7 54 L 21 54 L 37 22 Z" fill="#EEF6F5" />
              <path d="M 39 25 L 57 25 L 54.5 32.5 L 35.25 32.5 Z" fill="#10F5A0" />
              <path d="M 33.5 36 L 52 36 L 49.5 43.5 L 29.75 43.5 Z" fill="#22D3EE" />
              <path d="M 28.25 46.5 L 44.5 46.5 L 42 54 L 24.5 54 Z" fill="#FB7185" />
            </svg>
            <span style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em' }}>PrismUV</span>
          </div>
          <span style={{ fontSize: 20, color: '#8DB2BA' }}>GEO Readiness Audit Snapshot</span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 40 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, flex: 1 }}>
            <div style={{ fontSize: 48, fontWeight: 700, lineHeight: 1.08, letterSpacing: '-0.03em' }}>
              {host}
            </div>
            <div style={{ fontSize: 22, color: '#9DB5BC' }}>
              {report
                ? `HTTP ${httpStatus} · ${words} SSR words · Live robots.txt & /llms.txt check`
                : 'Audit any public URL for AI search readiness with zero signup.'}
            </div>
            {report && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 18 }}>
                {pillars.map((pillar) => (
                  <div key={pillar.label} style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <span style={{ width: 220, fontSize: 19, color: '#CFE0E5' }}>{pillar.label}</span>
                    <div
                      style={{
                        flex: 1,
                        height: 14,
                        borderRadius: 7,
                        background: '#0F2035',
                        display: 'flex',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${Math.round((pillar.value / 25) * 100)}%`,
                          height: '100%',
                          background: pillar.color,
                          borderRadius: 7,
                        }}
                      />
                    </div>
                    <span style={{ width: 64, fontSize: 19, fontWeight: 700, color: pillar.color, textAlign: 'right' }}>
                      {pillar.value}/25
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {report && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                width: 240,
                height: 220,
                borderRadius: 24,
                border: '2px solid #10F5A0',
                background: '#071A1C',
              }}
            >
              <span style={{ fontSize: 84, fontWeight: 800, lineHeight: 1, color: '#FFFFFF' }}>{score}</span>
              <span style={{ fontSize: 22, color: '#10F5A0', marginTop: 8 }}>/ 100</span>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 19, color: '#8DB2BA' }}>
          <span>Zero-signup live audit permalink</span>
          <span style={{ color: '#10F5A0' }}>prismuv.com/geo-audit</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
