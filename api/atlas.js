// iGlobe: Atlas's brain, with automatic fallback between free providers.
// Atlas tries each provider in order. If one is rate-limited, down or errors, the next one answers.
// API keys stay here on the server, never in the browser.
//
// Vercel environment variables:
//   GEMINI_API_KEY     free key from https://aistudio.google.com  (first choice)
//   GROQ_API_KEY       free key from https://console.groq.com     (backup)
//   ATLAS_PASSWORD     optional: makes the site private. Leave it out for a public demo.
//   ATLAS_PROVIDERS    optional order, default "gemini,groq"
//   GEMINI_MODEL / GROQ_MODEL  optional, comma-separated models to try in order

const list = (env, def) => (env ? env.split(',').map((s) => s.trim()).filter(Boolean) : def);
const PROVIDERS = {
  gemini: { key: 'GEMINI_API_KEY', url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', models: () => list(process.env.GEMINI_MODEL, ['gemini-3.8-flash', 'gemini-flash-latest', 'gemini-flash-lite-latest']) },
  groq: { key: 'GROQ_API_KEY', url: 'https://api.groq.com/openai/v1/chat/completions', models: () => list(process.env.GROQ_MODEL, ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b']) }
};

/* ----- a gentle limit for public sites, so one visitor can't use up the free quota ----- */
const visits = new Map();
function tooMany(req) {
  if (process.env.ATLAS_PASSWORD) return false;
  const ip = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim(), now = Date.now(), hour = 3600000;
  const mine = (visits.get(ip) || []).filter((t) => now - t < hour);
  if (mine.length >= 100) return true;
  mine.push(now); visits.set(ip, mine); if (visits.size > 5000) visits.clear();
  return false;
}

/* ----- the app speaks one message format (content blocks); translate for OpenAI-style APIs ----- */
function toOpenAI(messages, tools, provider) {
  const out = [];
  for (const m of messages) {
    if (typeof m.content === 'string') { out.push({ role: m.role, content: m.content }); continue; }
    const blocks = Array.isArray(m.content) ? m.content : [];
    if (m.role === 'assistant') {
      const text = blocks.filter((b) => b.type === 'text').map((b) => b.text).join('');
      const calls = blocks.filter((b) => b.type === 'tool_use').map((b) => {
        const c = { id: b.id, type: 'function', function: { name: b.name, arguments: JSON.stringify(b.input || {}) } };
        if (provider === 'gemini' && b._extra) c.extra_content = b._extra; // Gemini needs its thought signature back
        return c;
      });
      const msg = { role: 'assistant', content: text || (calls.length ? null : '') };
      if (calls.length) msg.tool_calls = calls;
      out.push(msg);
    } else {
      const results = blocks.filter((b) => b.type === 'tool_result');
      results.forEach((b) => out.push({ role: 'tool', tool_call_id: b.tool_use_id, content: typeof b.content === 'string' ? b.content : JSON.stringify(b.content) }));
      const text = blocks.filter((b) => b.type === 'text').map((b) => b.text).join('');
      if (text || !results.length) out.push({ role: 'user', content: text });
    }
  }
  const t = (tools || []).map((x) => ({ type: 'function', function: { name: x.name, description: x.description, parameters: x.input_schema || { type: 'object', properties: {} } } }));
  return { messages: out, tools: t };
}
function fromOpenAI(data) {
  const ch = (data.choices && data.choices[0]) || {}, msg = ch.message || {}, content = [];
  const text = typeof msg.content === 'string' ? msg.content : Array.isArray(msg.content) ? msg.content.map((p) => p.text || '').join('') : '';
  if (text) content.push({ type: 'text', text });
  (msg.tool_calls || []).forEach((c, i) => {
    let input = {};
    try { input = c.function && c.function.arguments ? JSON.parse(c.function.arguments) : {}; } catch (e) { input = {}; }
    const b = { type: 'tool_use', id: c.id || 'call_' + Date.now().toString(36) + i, name: c.function && c.function.name, input };
    if (c.extra_content) b._extra = c.extra_content;
    content.push(b);
  });
  const calls = content.some((b) => b.type === 'tool_use');
  return { content, stop_reason: calls ? 'tool_use' : ch.finish_reason === 'length' ? 'max_tokens' : 'end_turn' };
}

async function ask(name, model, body) {
  const p = PROVIDERS[name], max = Math.min(Number(body.max_tokens) || 1500, 4000);
  const conv = toOpenAI(body.messages, body.tools, name);
  const payload = { model, messages: conv.messages, max_tokens: name === 'gemini' ? Math.max(max, 2500) : max };
  if (conv.tools.length) { payload.tools = conv.tools; payload.tool_choice = 'auto'; }
  const send = (extra) => fetch(p.url, { method: 'POST', headers: { authorization: 'Bearer ' + process.env[p.key], 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({}, payload, extra)), signal: AbortSignal.timeout(30000) });
  let r;
  if (body.force && conv.tools.length) { // expeditions: answer fast, and always by filling in the form
    const extra = { tool_choice: 'required' }; if (name === 'gemini' || /gpt-oss/.test(model)) extra.reasoning_effort = 'low';
    r = await send(extra); if (r.status === 400) r = await send(); // a model that doesn't know these options still gets a plain request
  } else r = await send();
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = Array.isArray(data) ? data[0] && data[0].error : data.error;
    return { ok: false, status: r.status, err: (e && (e.message || e)) || 'error ' + r.status };
  }
  return { ok: true, data: fromOpenAI(data) };
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') { res.status(405).json({ error: 'POST only' }); return; }
  const pass = process.env.ATLAS_PASSWORD;
  if (pass && req.headers['x-atlas-key'] !== pass) { res.status(401).json({ error: 'bad_password' }); return; }
  if (tooMany(req)) { res.status(429).json({ error: 'atlas_unavailable' }); return; }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  if (!body || !Array.isArray(body.messages) || !body.messages.length) { res.status(400).json({ error: 'messages are required' }); return; }
  if (JSON.stringify(body).length > 400000) { res.status(413).json({ error: 'request too large' }); return; }

  const order = list(process.env.ATLAS_PROVIDERS, ['gemini', 'groq']).filter((n) => PROVIDERS[n] && process.env[PROVIDERS[n].key]);
  if (!order.length) { res.status(500).json({ error: "Atlas isn't set up yet. Add GEMINI_API_KEY and GROQ_API_KEY in your Vercel environment variables, then redeploy." }); return; }

  const failures = [];
  for (const name of order) {
    for (const model of PROVIDERS[name].models()) {
      try {
        const r = await ask(name, model, body);
        if (r.ok && r.data.content.length) { res.status(200).json(r.data); return; }
        failures.push(`${name} (${model}): ${r.ok ? 'empty reply' : r.status + ' ' + String(r.err).slice(0, 160)}`);
        if (r.status === 401 || r.status === 403) break; // bad key: skip this provider. Limits are per model, so a busy model just means the next one gets a turn
      } catch (e) { failures.push(`${name} (${model}): ${e && e.message}`); }
    }
  }
  console.error('Atlas unavailable:', failures.join(' | ')); // details stay in your Vercel logs
  res.status(503).json({ error: 'atlas_unavailable' });
};
