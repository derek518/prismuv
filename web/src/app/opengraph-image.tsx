import { ImageResponse } from 'next/og';

export const runtime = 'nodejs';
export const alt = 'PrismUV — Optical Web Analytics, IVT Shield & GEO Search Radar';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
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
          padding: '56px 68px',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        <div
          style={{
            height: 6,
            width: '100%',
            background: 'linear-gradient(90deg, #10F5A0 0%, #22D3EE 42%, #FBBF24 75%, #FB7185 100%)',
            borderRadius: 4,
          }}
        />

        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <svg width="56" height="56" viewBox="0 0 64 64" fill="none">
            <path d="M 30 8 L 7 54 L 21 54 L 37 22 Z" fill="#EEF6F5" />
            <path d="M 39 25 L 57 25 L 54.5 32.5 L 35.25 32.5 Z" fill="#10F5A0" />
            <path d="M 33.5 36 L 52 36 L 49.5 43.5 L 29.75 43.5 Z" fill="#22D3EE" />
            <path d="M 28.25 46.5 L 44.5 46.5 L 42 54 L 24.5 54 Z" fill="#FB7185" />
          </svg>
          <span style={{ fontSize: 38, fontWeight: 700, letterSpacing: '-0.03em' }}>PrismUV</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ fontSize: 58, fontWeight: 700, lineHeight: 1.08, letterSpacing: '-0.03em' }}>
            Split noisy requests into pure human truth.
          </div>
          <div style={{ fontSize: 24, color: '#9DB5BC' }}>
            1-line JS telemetry (&lt;4KB) · Fail-Open AdGuard · GEO Radar · 30-Tool MCP · Growth Copilot
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 20, color: '#8DB2BA' }}>
          <span>Self-Hosted PostgreSQL 17 + FastAPI + Next.js</span>
          <span style={{ color: '#10F5A0' }}>prismuv.com</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
