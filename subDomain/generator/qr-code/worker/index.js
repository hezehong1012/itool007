const BASE = '/qr-code';
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol === 'http:') return Response.redirect('https://' + url.host + url.pathname + url.search, 301);
    if (url.pathname === BASE) return Response.redirect(url.origin + BASE + '/' + url.search, 301);
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
    const res = await env.ASSETS.fetch(request);
    if (res.status !== 404) return secure(res);
    const nf = await env.ASSETS.fetch(new URL(BASE + '/404.html', url.origin));
    if (nf.ok) return new Response(nf.body, { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' } });
    return new Response('Not Found', { status: 404 });
  }
};
function secure(res) {
  const h = new Headers(res.headers);
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Strict-Transport-Security', 'max-age=15552000');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('X-Frame-Options', 'SAMEORIGIN');
  if ((h.get('Content-Type') || '').includes('text/html')) h.set('Cache-Control', 'public, max-age=0, must-revalidate');
  return new Response(res.body, { status: res.status, headers: h });
}
