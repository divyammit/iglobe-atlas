// Atlas's eyes: searches the web and reads pages for expeditions (Tavily).
// Vercel environment variables: TAVILY_API_KEY (free, tavily.com), ATLAS_PASSWORD (optional, same as atlas.js)
const KEYWORDS = /dead\s?line|last date|apply by|clos(?:es?|ed|ing)\b|due date|applications?|registrations?|no longer|eligib|open to|stipend|duration|fee\b|contact|@/gi;

// Turn page markdown into plain text, keeping email addresses that hide inside links.
const clean = (t) => String(t || '').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]*)\]\(mailto:([^)?\s]+)[^)]*\)/gi, '$1 $2').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/[*#`|]+/g, ' ').replace(/[ \t]+/g, ' ').replace(/ ([.,;:])(?=\s|$)/gm, '$1').replace(/(\s*\n\s*){2,}/g, '\n\n').trim();

function pickParts(text) { // long pages: keep the top, plus the parts that mention deadlines, eligibility and contacts
  if (text.length <= 8000) return text;
  let out = text.slice(0, 1300), end = 1300, m;
  KEYWORDS.lastIndex = 1300;
  while ((m = KEYWORDS.exec(text)) && out.length < 8000) {
    const from = Math.max(end, m.index - 220), to = Math.min(text.length, m.index + 420);
    if (to <= end) continue;
    out += (from > end ? '\n[...]\n' : '') + text.slice(from, to);
    end = to; KEYWORDS.lastIndex = to;
  }
  return out.slice(0, 8400);
}

async function tavily(path, body) {
  const key = process.env.TAVILY_API_KEY;
  const headers = { 'content-type': 'application/json' };
  if (key) headers.authorization = 'Bearer ' + key; else headers['X-Tavily-Access-Mode'] = 'keyless';
  const r = await fetch('https://api.tavily.com/' + path, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(25000) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { console.error('scout', path, r.status, JSON.stringify(data).slice(0, 300)); throw new Error('search service error ' + r.status); }
  return data;
}

// A public site shares one free search quota, so each visitor gets a fair number of searches an hour.
const visits = new Map();
function tooMany(req) {
  if (process.env.ATLAS_PASSWORD) return false;
  const ip = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim(), now = Date.now(), mine = (visits.get(ip) || []).filter((t) => now - t < 3600000);
  if (mine.length >= 80) return true; mine.push(now); visits.set(ip, mine); if (visits.size > 5000) visits.clear(); return false;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const pass = process.env.ATLAS_PASSWORD;
  if (pass && req.headers['x-atlas-key'] !== pass) return res.status(401).json({ error: 'bad_password' });
  if (tooMany(req)) return res.status(429).json({ error: 'search limit reached' });
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  try {
    if (b && b.action === 'search' && typeof b.query === 'string' && b.query.trim()) {
      const d = await tavily('search', { query: b.query.slice(0, 300), max_results: 5, search_depth: 'basic', include_raw_content: 'markdown',
        exclude_domains: ['youtube.com', 'facebook.com', 'instagram.com', 'quora.com', 'reddit.com', 'x.com', 'pinterest.com'] });
      const results = (d.results || []).map((x) => ({ title: String(x.title || '').slice(0, 140), url: x.url, text: pickParts(clean(x.raw_content || x.content)) }));
      return res.status(200).json({ results });
    }
    if (b && b.action === 'read' && Array.isArray(b.urls)) {
      const urls = b.urls.filter((u) => typeof u === 'string' && /^https?:\/\//.test(u)).slice(0, 4), pages = {};
      if (!urls.length) return res.status(400).json({ error: 'bad request' });
      const d = await tavily('extract', { urls, extract_depth: 'basic', format: 'markdown' });
      const hits = (d.results || []).filter((x) => x.raw_content);
      urls.forEach((u) => { const h = hits.find((x) => x.url === u) || (urls.length === 1 && hits[0]); if (h) pages[u] = pickParts(clean(h.raw_content)); });
      return res.status(200).json({ pages });
    }
    return res.status(400).json({ error: 'bad request' });
  } catch (e) {
    return res.status(502).json({ error: e.message });
  }
};
