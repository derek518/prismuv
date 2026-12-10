import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server';

const AI_BOT_RE =
  /(oai-searchbot|chatgpt-user|gptbot|claudebot|claude-searchbot|claude-user|perplexitybot|googlebot|mediapartners-google|adsbot-google|bingbot)/i;

export function middleware(request: NextRequest, event: NextFetchEvent) {
  const ua = request.headers.get('user-agent') || '';
  const path = request.nextUrl.pathname;

  if (
    (request.method === 'GET' || request.method === 'HEAD') &&
    AI_BOT_RE.test(ua) &&
    process.env.PRISMUV_SITE_ID &&
    process.env.PRISMUV_EDGE_SECRET &&
    !path.startsWith('/_t/')
  ) {
    const upstream = (process.env.PRISMUV_UPSTREAM || 'https://prismuv.com').replace(/\/+$/, '');
    const clientIp =
      request.headers.get('x-real-ip') ||
      (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
      '';

    event.waitUntil(
      fetch(`${upstream}/t/edge`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-prism-edge-secret': process.env.PRISMUV_EDGE_SECRET,
        },
        body: JSON.stringify({
          site_id: process.env.PRISMUV_SITE_ID,
          path,
          status_code: 200,
          ua,
          country: request.headers.get('x-vercel-ip-country') || null,
          ip: clientIp || null,
        }),
      }).catch(() => {})
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|_t/).*)'],
};
