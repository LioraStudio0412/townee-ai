// 朗读代理：校验登录态 → 转发 DeepSeek TTS，返回音频流
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { cors, json } from '../_shared/cors.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const auth = req.headers.get('Authorization') || '';
    if (!auth) return json({ error: 'missing authorization' }, 401);
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
    const { data: { user }, error } = await sb.auth.getUser();
    if (error || !user) return json({ error: 'unauthorized' }, 401);

    const body = await req.json();
    const text = String(body.text || '').trim();
    if (!text) return json({ error: 'text required' }, 400);
    const up = await fetch('https://api.deepseek.com/v1/tools/tts', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + Deno.env.get('DEEPSEEK_API_KEY') },
      body: JSON.stringify({ text: text.slice(0, 10000), voice_id: body.voice === 'tide' ? 'tide' : 'stella', format: 'wav', filter_markdown: true }),
    });
    if (!up.ok || !up.body) return json({ error: 'deepseek ' + up.status, detail: (await up.text()).slice(0, 300) }, 502);
    return new Response(up.body, { headers: { ...cors, 'content-type': 'audio/wav', 'cache-control': 'no-store' } });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
