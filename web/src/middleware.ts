import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server';

const CRAWLER_TOKENS = [
  'oai-searchbot',
  'chatgpt-user',
  'gptbot',
  'claudebot',
  'claude-searchbot',
  'claude-user',
  'claude-web',
  'anthropic-ai',
  'perplexitybot',
  'perplexity-user',
  'google-extended',
  'applebot-extended',
  'bytespider',
  'ccbot',
  'googlebot',
  'bingbot',
  'duckduckbot',
  'yandexbot',
  'applebot',
  'ahrefsbot',
  'semrushbot',
  'mj12bot',
  'dotbot',
  'petalbot',
];

function isEdgeCrawler(ua: string): boolean {
  const lower = ua.toLowerCase();
  return CRAWLER_TOKENS.some((tok) => lower.includes(tok));
}

export function middleware(request: NextRequest, event: NextFetchEvent) {
  const ua = request.headers.get('user-agent') || '';
  if (ua && isEdgeCrawler(ua)) {
    const internalApi = (process.env.INTERNAL_API_URL || 'http://127.0.0.1:18210').replace(/\/+$/, '');
    const edgeSecret = process.env.EDGE_INGEST_SECRET || '';
    const clientIp =
      request.headers.get('cf-connecting-ip') ||
      (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
      '';
    const country = request.headers.get('cf-ipcountry') || '';

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (edgeSecret) {
      headers['X-Prism-Edge-Secret'] = edgeSecret;
    }

    event.waitUntil(
      fetch(`${internalApi}/t/edge`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          site_id: 'prismuv',
          path: request.nextUrl.pathname || '/',
          status_code: 200,
          ua: ua.slice(0, 300),
          country: country.slice(0, 8),
          ip: clientIp,
        }),
      }).catch(() => {})
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.|manifest\\.webmanifest|press/|app(?:/|$)|login(?:/|$)|reset-password(?:/|$)|auth(?:/|$)|v1/|t/|s/|p/|f\\.js|prismuv\\.js|health|llms\\.txt|llms-full\\.txt|pricing\\.md|openapi\\.json|\\.well-known/|docs/(?:api|ai-integration|prismuv-skill)\\.md).*)',
  ],
};
