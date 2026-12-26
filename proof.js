/* The proof check. Plain code, no AI: it reads the words on a page and decides what may be shown as true.
   Used by the browser (window.Proof) and by the tests in test/proof.test.js. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.Proof = make(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}@]+/gu, ' ').trim();
  const has = (text, quote) => { const q = norm(quote); return q.length >= 6 && (' ' + norm(text) + ' ').includes(' ' + q + ' '); };
  const month = (w) => { const k = String(w).toLowerCase().slice(0, 3); return MONTHS.findIndex((m) => m.startsWith(k)) + 1; };
  const real = (y, m, d) => { const t = new Date(y, m - 1, d); return y > 1990 && y < 2100 && t.getMonth() === m - 1 && t.getDate() === d ? `${y}-${pad(m)}-${pad(d)}` : ''; };

  const MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  // Every full date in a text, with its position. A date without a year is skipped: it could belong to any round.
  function dates(text) {
    const out = [], add = (m, y, mo, d) => { const v = real(+y, +mo, +d); if (v) out.push({ date: v, at: m.index, end: m.index + m[0].length }); };
    for (const m of text.matchAll(new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s,.-]*(?:of\\s+)?' + MON + '\\b[\\s,.\'’-]*(\\d{4})\\b', 'gi'))) add(m, m[3], month(m[2]), m[1]);
    for (const m of text.matchAll(new RegExp('\\b' + MON + '\\b\\.?\\s*(\\d{1,2})(?:st|nd|rd|th)?\\s*,?\\s+(\\d{4})\\b', 'gi'))) add(m, m[3], month(m[1]), m[2]);
    for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) add(m, m[1], m[2], m[3]);
    for (const m of text.matchAll(/\b(\d{1,2})([/.])(\d{1,2})\2(\d{4})\b/g)) { if (m[2] === '.') { add(m, m[4], m[3], m[1]); continue; } m.splice(2, 1); if (+m[1] <= 12 && +m[2] <= 12 && m[1] !== m[2]) continue; +m[2] > 12 ? add(m, m[3], m[1], m[2]) : add(m, m[3], m[2], m[1]); } // 2.06.2026 is day first; 03/04/2026 is ambiguous, so it proves nothing
    return out.sort((a, b) => a.at - b.at);
  }
  const ENDS = /dead\s?line|last date|closing date|due date|apply (?:by|before|until|till)|clos(?:e|es|ed|ing)\b|end(?:s|ed)? on|submi(?:t|ssion)[^.]{0,30}\b(?:by|before)|registrations?[^.]{0,20}\b(?:end|till|until|by|before)|applications?[^.]{0,30}\b(?:till|until|by|before|due)/i;
  const STARTS = /(?:applications?|registrations?|admissions?)[^.\n]{0,40}\b(?:open|opens|opening|start|starts|begin|begins|from)\b|\bopen(?:s|ing)? (?:on|from)\b|start date for applications/i;
  const SHUT = /(?:applications?|registrations?|admissions?|submissions?|enrol?lments?|nominations?|positions?|vacanc(?:y|ies)|role|job|programme|program|call)\s+(?:for [^.\n]{0,60}\s)?(?:(?:is|are|has|have|was|were|now|been|currently)\s+)+(?:now\s+|currently\s+)?(?:closed|filled|expired|over)\b|(?:registrations?|applications?)\s*:?\s*closed\b|no longer (?:accepting|available|open|taking)|not (?:currently )?accepting applications|deadline (?:has|is) (?:now )?(?:passed|over)|(?:job|posting|listing|opportunity) (?:has )?expired/i;
  const ALWAYS = /rolling (?:basis|admissions?|applications?|deadline)|on a rolling|(?:all|throughout the|any time (?:of|during) the) year(?:\s|-)?(?:round|long)?|year[ -]round|at any ?time|self[ -]paced|enrol?l (?:now|today|any ?time|for free)|start (?:learning )?(?:any ?time|today|instantly)|no (?:fixed |application )?deadline/i;

  const around = (text, a, b) => { // the sentence or line that holds a position, for showing as proof
    let s = Math.max(text.lastIndexOf('\n', a), text.lastIndexOf('. ', a) + 1, a - 110), e = text.slice(b).search(/\n|\. |$/); s = Math.max(0, s); e = Math.min(b + (e < 0 ? 0 : e), b + 60);
    while (s > 0 && s < a && /\S/.test(text[s - 1])) s++;
    if (e === b + 60) while (e > b && /\S/.test(text[e] || ' ')) e--; // don't cut a word in half
    return text.slice(s, e).replace(/\s+/g, ' ').replace(/ ([.,;:])/g, '$1').trim();
  };

  /* What does the page itself say about being open?
     kind: open, soon, always, closed, old, unsure. Everything except "unsure" and "old" comes with the page's own words. */
  function windows(text) { // the dates that open or close applications
    const ends = [], starts = [], ds = dates(text);
    ds.forEach((d, i) => {
      const from = Math.max(i ? ds[i - 1].end : 0, d.at - 90), before = text.slice(from, d.at).split(/\n\s*\n/).pop(), after = text.slice(d.end, d.end + 28).split('\n')[0];
      const again = i && ends.includes(ds[i - 1]) && /^\W*(?:(?:now )?extended(?: to| till| until)?)?\W*$/i.test(text.slice(ds[i - 1].end, d.at)); // "10 March 14 March (extended)"
      const e = again || ENDS.test(before) || /^\W{0,4}(?:is the )?(?:last date|deadline)/i.test(after), s = STARTS.test(before) && !/clos|end|last date|deadline/i.test(before.slice(before.search(STARTS)));
      if (s) starts.push(d); else if (e) ends.push(d);
    });
    return { ds, starts, ends };
  }
  function scan(text, today, opts) {
    text = String(text || ''); today = today || iso(new Date());
    const { ds, starts, ends } = windows(text);
    const pick = (l, up) => l.slice().sort((a, b) => (up ? 1 : -1) * a.date.localeCompare(b.date))[0], show = (kind, d) => ({ kind, date: d.date, quote: around(text, d.at, d.end) });
    const nextStart = pick(starts.filter((d) => d.date > today), true), nextEnd = pick(ends.filter((d) => d.date >= today), true), lastEnd = pick(ends.filter((d) => d.date < today), false);
    if (nextStart && !starts.some((d) => d.date <= today && (!nextEnd || d.date <= nextEnd.date))) return show('soon', nextStart);
    if (nextEnd) return show('open', nextEnd);
    const shut = SHUT.exec(text); if (shut) return { kind: 'closed', date: lastEnd ? lastEnd.date : '', quote: around(text, shut.index, shut.index + shut[0].length) };
    if (lastEnd) return show('closed', lastEnd);
    const on = ALWAYS.exec(text); if (on && ((opts && opts.course) || /rolling|deadline|year|any ?time/i.test(on[0]))) return { kind: 'always', date: '', quote: around(text, on.index, on.index + on[0].length) };
    const years = (text.match(/\b20[12]\d\b/g) || []).map(Number), last = Math.max(0, ...years), now = +today.slice(0, 4);
    if (last && last < now) return { kind: 'old', date: '', year: last, quote: '' };
    if (last <= now && !(opts && opts.course)) { // the page only knows this year, and all of it is over
      const own = ds.filter((d) => !/publish|post(?:ed)?|updated|dated?\b|news|copyright/i.test(text.slice(Math.max(0, d.at - 40), d.at))), ago = (d) => Date.parse(today) - Date.parse(d.date) > 45 * 864e5;
      if ((own.length && own.every(ago)) || (+today.slice(5, 7) >= 9 && new RegExp('\\b(?:summer|may|june|july)\\b[^\\n]{0,24}\\b' + now + '\\b', 'i').test(text))) return { kind: 'old', date: '', year: now, quote: '' };
    }
    return { kind: 'unsure', date: '', quote: '' };
  }

  /* ---------- the forecast: when will a closed programme open again? ---------- */
  const DAY = 864e5, plain = new Set('a an and at by for from in of on or the to with summer winter spring internship internships intern interns programme program programmes programs research fellowship fellowships scholarship scholarships training course student students undergraduate undergraduates online india indian application applications apply last date national institute university college school'.split(' '));
  const words = (s) => [...new Set(norm(s).split(' ').filter((w) => w.length > 2 && !plain.has(w) && !/^\d+$/.test(w)))];
  // Is this search result really about the same programme? Its title or address has to say so.
  function same(name, org, title, url) {
    const n = words(name), o = words(org), t = ' ' + norm(title + ' ' + String(url).replace(/[-_/.]/g, ' ')) + ' ', hit = (l) => l.filter((w) => t.includes(' ' + w + ' ')).length;
    return n.length ? hit(n) >= Math.ceil(n.length * 0.6) : o.length > 0 && hit(o) >= Math.ceil(o.length * 0.6);
  }
  // The dates of past rounds on one page: the first opening and the last closing date of each year.
  function rounds(text, url, today) {
    const w = windows(String(text || '')), out = [], add = (list, kind) => { const by = {}; list.filter((d) => d.date < today).forEach((d) => { const y = d.date.slice(0, 4), b = by[y]; if (!b || (kind === 'opens' ? d.date < b.date : d.date > b.date)) by[y] = d; }); Object.values(by).forEach((d) => out.push({ kind, date: d.date, quote: around(text, d.at, d.end), url })); };
    add(w.starts, 'opens'); add(w.ends, 'closes'); return out;
  }
  // Repeats the usual time of year. Rounds that don't agree within about six weeks are left out, and nothing is said from very old rounds.
  function forecast(past, today) {
    today = today || iso(new Date());
    for (const kind of ['opens', 'closes']) {
      const by = {}; past.filter((r) => r.kind === kind).sort((a, b) => a.date.localeCompare(b.date)).forEach((r) => { by[r.date.slice(0, 4)] = by[r.date.slice(0, 4)] || r; });
      const all = Object.values(by).sort((a, b) => b.date.localeCompare(a.date)), last = all[0]; if (!last || Date.parse(today) - Date.parse(last.date) > 800 * DAY) continue;
      const shift = (r) => { const y = Math.round((Date.parse(last.date) - Date.parse(r.date)) / (365.25 * DAY)); return Math.round((Date.parse(r.date) + y * 365.25 * DAY - Date.parse(last.date)) / DAY); };
      const agree = all.filter((r) => Math.abs(shift(r)) <= 45).slice(0, 4), mid = agree.reduce((n, r) => n + shift(r), 0) / agree.length;
      let t = Date.parse(last.date) + mid * DAY; while (iso(new Date(t)) <= today) t += 365.25 * DAY;
      return { kind, date: iso(new Date(t)), rounds: agree };
    }
    return null;
  }
  const roughly = (date) => { const d = +date.slice(8); return `${d <= 10 ? 'early' : d <= 20 ? 'the middle of' : 'late'} ${MONTHS[date.slice(5, 7) - 1].replace(/^./, (c) => c.toUpperCase())} ${date.slice(0, 4)}`; };

  // Did the AI copy a real deadline? The words must be on the page and must contain that day and month.
  function deadline(date, quote, text) {
    const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(date || ''); if (!m) return 'The deadline must be YYYY-MM-DD, or empty if the page gives no date.';
    if (!has(text, quote)) return 'The deadline quote is not on the page. Copy it word for word, or leave the deadline empty.';
    const q = norm(quote), nums = (q.match(/\d+/g) || []).map(Number), mo = MONTHS[m[2] - 1];
    if (!nums.includes(+m[3]) || !(new RegExp('\\b' + mo.slice(0, 3)).test(q) || nums.includes(+m[2]))) return 'The quote does not contain that day and month.';
    if (!nums.includes(+m[1])) return 'The quote does not give the year, so the deadline could belong to an old round. Leave it empty.';
    return '';
  }

  /* Turns one AI answer into something safe to show. Returns the problems it found, and removes what it can't prove. */
  function settle(r, text, today, type) {
    today = today || iso(new Date()); const problems = [], course = type === 'course';
    let st = scan(text, today, { course });
    if (r.deadline) {
      const bad = deadline(r.deadline, r.deadline_quote, text);
      if (bad) problems.push(bad);
      else if (r.deadline < today) { if (st.kind !== 'open' && st.kind !== 'soon') st = { kind: 'closed', date: r.deadline, quote: r.deadline_quote }; }
      else if (st.kind === 'unsure' || st.kind === 'old' || st.kind === 'always' || (st.kind === 'closed' && st.date)) st = { kind: 'open', date: r.deadline, quote: r.deadline_quote };
    }
    r.status = st; delete r.deadline; delete r.deadline_quote;
    r.matches = [].concat(r.matches || []).filter((m) => m && m.yours && has(text, m.quote)).slice(0, 3);
    r.facts = [].concat(r.facts || []).filter((f) => f && f.label && f.value && has(text, f.quote)).slice(0, 4);
    return problems;
  }
  // Saved results get older. A deadline that has gone by since then is closed now.
  const current = (st, today) => { today = today || iso(new Date()); return !st ? { kind: 'unsure' } : st.kind === 'open' && st.date && st.date < today ? Object.assign({}, st, { kind: 'closed' }) : st.kind === 'soon' && st.date <= today ? Object.assign({}, st, { kind: 'unsure', date: '' }) : st; };
  const emails = (text) => [...new Set((String(text || '').match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || []).map((e) => e.replace(/\.$/, '').toLowerCase()))].filter((e) => !/\.(png|jpg|svg|webp)$/.test(e)).slice(0, 6);
  return { scan, same, rounds, forecast, roughly, settle, deadline, current, dates, emails, has, iso };
});
