// AI 对话代理：校验登录态 → 转发 DeepSeek（流式），密钥只在服务端
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { cors, json } from '../_shared/cors.ts';

const DS = 'https://api.deepseek.com';
const MODEL = 'deepseek-flash';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const auth = req.headers.get('Authorization') || '';
    if (!auth) return json({ error: 'missing authorization' }, 401);
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
    const { data: { user }, error } = await sb.auth.getUser();
    if (error || !user) return json({ error: 'unauthorized' }, 401);

    const body = await req.json();
    const msgs = Array.isArray(body.messages) ? body.messages : [];
    if (!msgs.length) return json({ error: 'messages required' }, 400);
    const deep = body.mode === 'deep';
    const stream = body.stream !== false;
    const payload: Record<string, unknown> = {
      model: MODEL,
      messages: msgs.map((m: Record<string, unknown>) => {
        const role = m.role === 'ai' ? 'assistant' : (m.role === 'system' ? 'system' : 'user');
        const text = String(m.content ?? m.text ?? '');
        const imgs = Array.isArray(m.images) ? m.images.filter((u: unknown) => typeof u === 'string' && u) : [];
        return imgs.length
          ? { role, content: [{ type: 'text', text }, ...imgs.map((url: string) => ({ type: 'image_url', image_url: { url } }))] }
          : { role, content: text };
      }),
      stream,
      thinking: { type: deep ? 'enabled' : 'disabled' },
      safety_check: { level: 'high' },
    };
    /* 联网搜索 + 阅读链接（网页抓取）一起给模型，由它自己决定用哪个 */
    if (body.search) payload.tools = [{ type: 'deepseek_web_search', name: 'deepseek_web_search' }, { type: 'deepseek_read_url', name: 'deepseek_read_url' }];

    const up = await fetch(DS + '/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + Deno.env.get('DEEPSEEK_API_KEY') },
      body: JSON.stringify(payload),
    });
    if (!up.ok || !up.body) return json({ error: 'deepseek ' + up.status, detail: (await up.text()).slice(0, 400) }, 502);
    if (!stream) return new Response(up.body, { headers: { ...cors, 'content-type': 'application/json' } });
    return new Response(up.body, {
      headers: { ...cors, 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache', 'x-accel-buffering': 'no' },
    });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
