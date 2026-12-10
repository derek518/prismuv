// PrismUV First-Party /_t/* Proxy + Async AI & AdSense Crawler Telemetry Worker
// Preserves 100% of ad-blocked first-party sessions & logs non-JS crawlers with zero TTFB impact.

const BOT_RE =
  /(oai-searchbot|chatgpt-user|gptbot|claudebot|claude-searchbot|claude-user|perplexitybot|googlebot|mediapartners-google|adsbot-google|bingbot)/i;

const HOP_BY_HOP = new Set([
  'host',
  'connection',
  'keep-alive',
  'transfer-encoding',
  'upgrade',
  'content-length',
]);

async function proxyTelemetry(request, env, subpath) {
  const upstream = String(env.PRISMUV_UPSTREAM || 'https://prismuv.com').replace(/\/+$/, '');
  const url = new URL(request.url);
  const target = `${upstream}/${subpath.replace(/^\/+/, '')}${url.search}`;

  const fwdHeaders = new Headers();
  for (const [k, v] of request.headers.entries()) {
    if (!HOP_BY_HOP.has(k.toLowerCase())) {
      fwdHeaders.set(k, v);
    }
  }
  const clientIp = request.headers.get('cf-connecting-ip') || '';
  if (clientIp) fwdHeaders.set('x-prism-client-ip', clientIp);
  if (request.cf?.country) fwdHeaders.set('x-prism-country', String(request.cf.country));
  if (request.cf?.region) fwdHeaders.set('x-prism-region', String(request.cf.region));
  if (request.cf?.city) fwdHeaders.set('x-prism-city', String(request.cf.city));
  if (request.cf?.asn) fwdHeaders.set('x-prism-asn', String(request.cf.asn));
  if (request.cf?.asOrganization) fwdHeaders.set('x-prism-asn-org', String(request.cf.asOrganization));

  try {
    const resp = await fetch(target, {
      method: request.method,
      headers: fwdHeaders,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
    });
    return new Response(resp.body, { status: resp.status, headers: resp.headers });
  } catch {
    if (subpath === 't/v') {
      return new Response(JSON.stringify({ verdict: 'fail_open', allow_ads: true, shadow: true }), {
        status: 200,
        headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
      });
    }
    return new Response(null, { status: 204 });
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    // 1. Proxy /_t/f.js or /_t/* first-party beacons to PrismUV upstream
    if (path === '/_t/f.js') {
      const siteId = String(env.PRISMUV_SITE_ID || '').trim();
      const targetPath = siteId ? `s/${encodeURIComponent(siteId)}/prismuv.js` : 'f.js';
      return proxyTelemetry(request, env, targetPath);
    }
    if (path.startsWith('/_t/')) {
      const suffix = path.slice('/_t/'.length);
      return proxyTelemetry(request, env, `t/${suffix}`);
    }

    // 2. Serve origin page / static asset cleanly
    const response = await env.ASSETS.fetch(request);

    // 3. Emit non-blocking AI & AdSense crawler telemetry after response streams
    const ua = request.headers.get('user-agent') || '';
    if (
      (request.method === 'GET' || request.method === 'HEAD') &&
      BOT_RE.test(ua) &&
      env.PRISMUV_SITE_ID &&
      env.PRISMUV_EDGE_SECRET &&
      !path.startsWith('/_next/')
    ) {
      const upstream = String(env.PRISMUV_UPSTREAM || 'https://prismuv.com').replace(/\/+$/, '');
      ctx.waitUntil(
        fetch(`${upstream}/t/edge`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-prism-edge-secret': env.PRISMUV_EDGE_SECRET,
          },
          body: JSON.stringify({
            site_id: env.PRISMUV_SITE_ID,
            path,
            status_code: response.status,
            ua,
            country: request.cf?.country || null,
            asn: request.cf?.asn || null,
            asn_org: request.cf?.asOrganization || null,
            ip: request.headers.get('cf-connecting-ip') || null,
          }),
        }).catch(() => {})
      );
    }

    return response;
  },
};
