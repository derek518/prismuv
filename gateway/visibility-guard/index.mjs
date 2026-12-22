// Only recover a cached redirect pointing to this same public URL.
function loops(response, url) {
  const location = response.headers.get('location');
  if (!location || ![301,302,303,307,308].includes(response.status)) return false;
  const target = new URL(location, url);
  target.hash = '';
  return target.href === url.href;
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname !== '/ai-visibility' || !['GET','HEAD'].includes(request.method)) {
      return fetch(request);
    }
    const response = await fetch(request, { redirect: 'manual' });
    if (!loops(response, url)) return response;
    const retry = new URL(url);
    retry.searchParams.set('__pv_origin', '1');
    const fresh = await fetch(new Request(retry, request), { cache: 'no-store', redirect: 'manual' });
    if (loops(fresh, retry) || loops(fresh, url)) {
      return new Response(null, {status: 503, headers: {'Retry-After':'60','Cache-Control':'no-store'}});
    }
    const result = new Response(fresh.body, fresh);
    result.headers.set('Cache-Control', 'no-store');
    result.headers.set('X-PrismUV-Redirect-Recovered','1');
    return result;
  }
};
