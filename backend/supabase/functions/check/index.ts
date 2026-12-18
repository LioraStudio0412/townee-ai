// 登录页分流：这个邮箱注册过没有、设过密码没有
// 只回两个布尔值，不回任何用户资料；每 IP 每分钟限流，接口不需要登录态
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { cors, json } from '../_shared/cors.ts';

const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now(), arr = (hits.get(ip) || []).filter(t => now - t < 60000);
  if (arr.length >= 12) { hits.set(ip, arr); return true; }
  arr.push(now); hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return false;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const ip = (req.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
    if (limited(ip)) return json({ error: 'too_many_requests' }, 429);
    const body = await req.json().catch(() => ({}));
    const email = String(body.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ error: 'invalid_email' }, 400);
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data, error } = await sb.from('profiles').select('id,has_pwd').eq('email', email).limit(1);
    if (error) return json({ error: 'server_error' }, 500);
    const row = data && data[0];
    return json({ exists: !!row, hasPwd: !!(row && row.has_pwd) });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
