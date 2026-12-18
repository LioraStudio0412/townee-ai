// GitHub 头像代理：手机上直连 avatars.githubusercontent.com 经常加载失败，改由边缘函数代取。
// 只放行 GitHub 头像域名，不做通用代理。
const OK = /^https:\/\/avatars\d*\.githubusercontent\.com\/[\w\-./?=&%]+$/;

Deno.serve(async (req) => {
  const u = new URL(req.url).searchParams.get('u') || '';
  if (!OK.test(u)) return new Response('bad request', { status: 400, headers: { 'access-control-allow-origin': '*' } });
  try {
    const r = await fetch(u, { headers: { 'user-agent': 'townee-ai', accept: 'image/*' } });
    if (!r.ok) return new Response('upstream ' + r.status, { status: 502, headers: { 'access-control-allow-origin': '*' } });
    return new Response(r.body, {
      status: 200,
      headers: {
        'content-type': r.headers.get('content-type') || 'image/png',
        'cache-control': 'public, max-age=86400, immutable',
        'access-control-allow-origin': '*',
      },
    });
  } catch (e) {
    return new Response('fetch failed', { status: 502, headers: { 'access-control-allow-origin': '*' } });
  }
});
