/* The screens: Explore, Goals and Settings. Everything a person saves stays in this browser. */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), esc = Trip.esc, main = $('#main'), globe = Globe($('#globe')), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const TRY = ['Get a paid summer internship', 'Learn chip design from scratch', 'Win a scholarship to study abroad'];
  const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 13 4.5 4.5L19 7"/></svg>';
  let run = null; // the trip or replay on screen

  /* ---------- saved in this browser ---------- */
  const STORE = 'iglobe.explorer.v1';
  const data = (() => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; } })(); data.about = data.about || {}; data.goals = data.goals || [];
  const save = () => { data.goals.forEach((g, i) => { if (i > 5) delete g.events; }); try { localStorage.setItem(STORE, JSON.stringify(data)); } catch (e) { console.warn('could not save', e); } };

  /* ---------- small pieces ---------- */
  const day = (iso) => new Date(iso + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const aboutLine = () => ['level', 'study', 'country', 'skills'].map((k) => data.about[k]).filter(Boolean).join(', ');
  const FIELDS = [['level', 'Year or level', 'Second year of college'], ['study', 'What you study', 'Mathematics and computing'], ['country', 'Country', 'India'], ['skills', 'Skills', 'C++, Python']];
  const fields = () => `<div class="fields">${FIELDS.map(([k, l, p]) => `<label>${l}<input data-about="${k}" value="${esc(data.about[k])}" placeholder="${p}" maxlength="140" autocomplete="off"></label>`).join('')}</div>`;
  const listen = () => main.querySelectorAll('[data-about]').forEach((i) => (i.oninput = () => { data.about[i.dataset.about] = i.value.trim(); save(); }));
  function state(r) { // how a result's status reads, everywhere in the app
    const st = Proof.current(r.status), f = r.forecast;
    if (f && /closed|old/.test(st.kind) && f.date > Proof.iso(new Date())) return ['wait', `Likely to ${f.kind === 'opens' ? 'open' : 'close'} around ${Proof.roughly(f.date)}`, st, f];
    return { open: ['', `Open until ${st.date ? day(st.date) : ''}`], always: ['', 'Open any time'], soon: ['wait', `Opens on ${st.date ? day(st.date) : ''}`], closed: ['shut', st.date ? `Closed on ${day(st.date)}` : 'Closed right now'], old: ['shut', 'Old page'], unsure: ['wait', 'Not confirmed'] }[st.kind].concat(st);
  }
  const SLOT = { opportunity: { best: 'Apply now', backup: 'Get ready for', stretch: 'Long shot' }, event: { best: 'Sign up now', backup: 'Get ready for', stretch: 'Long shot' }, course: { best: 'Start with this', backup: 'Or this one', stretch: 'If you want a challenge' }, person: { best: 'Write to them', backup: 'Also worth writing to', stretch: 'Long shot' } };
  const slot = (r, kind) => { const k = Proof.current(r.status).kind; return kind !== 'course' && kind !== 'person' && k === 'unsure' && r.slot === 'best' ? 'Check this first' : kind !== 'course' && r.slot !== 'backup' && /closed|old/.test(k) ? 'Get ready for' : (SLOT[kind] || SLOT.opportunity)[r.slot]; };

  function card(r, kind, n) {
    const [c, title, st, f] = state(r), why = f ? `<span>An estimate from ${f.rounds.length === 1 ? 'one past round' : f.rounds.length + ' past rounds'}. The new dates are not announced yet.</span>` : st.quote ? `<q>${esc(st.quote)}</q>` : `<span>${kind === 'course' ? 'The page does not clearly say if you can start now.' : kind === 'person' ? 'The page gives no dates.' : 'The page gives no clear deadline. Check it is still open before you spend time on it.'}</span>`;
    const li = (x, a, b) => `<li>${TICK}<span><b>${esc(a)}</b>${b ? ' ' + esc(b) : ''}<q>${esc(x.quote)}</q></span></li>`;
    return `<article class="card" data-n="${n}"><div><p class="slot">${slot(r, kind)}</p><h2>${esc(r.name)}</h2><p class="org">${esc(r.org)}</p></div>
      <div class="state ${c}"><b>${title}</b>${why}</div>
      ${f ? `<div><h3>How we know</h3><ul class="proofs">${f.rounds.map((x) => `<li>${TICK}<span><b>${x.date.slice(0, 4)} round</b> <a target="_blank" rel="noopener noreferrer" href="${esc(x.url)}">see page</a><q>${esc(x.quote)}</q></span></li>`).join('')}</ul></div>` : ''}
      <div><h3>Why you match</h3>${r.matches.length ? `<ul class="proofs">${r.matches.map((m) => li(m, m.yours)).join('')}</ul>` : '<p class="quiet">The page does not say who can apply, so check that first.</p>'}</div>
      ${r.facts.length ? `<div><h3>Good to know</h3><ul class="proofs">${r.facts.map((f) => li(f, f.label + ':', f.value)).join('')}</ul></div>` : ''}
      ${r.step || r.missing.length ? `<div>${r.step ? `<h3>Do this today</h3><p>${esc(r.step)}</p>` : ''}${r.missing.length ? `<details><summary>What you still need</summary><ul class="plain">${r.missing.map((m) => `<li>${esc(m)}</li>`).join('')}</ul></details>` : ''}</div>` : ''}
      <div><div class="row"><a class="btn main" target="_blank" rel="noopener noreferrer" href="${esc(/^https?:\/\//.test(r.url) ? r.url : '#')}">Open the page</a>${f ? '<button class="btn remind" type="button">Remind me</button>' : ''}${kind === 'course' || f ? '' : '<button class="btn write" type="button">Draft an email</button>'}</div></div></article>`;
  }

  /* ---------- Explore ---------- */
  function home(goal) {
    show('home'); const line = aboutLine();
    main.innerHTML = `<section class="home"><h1>What do you want?</h1><p>Atlas sends five scouts across the live web and brings back only what he can prove.</p>
      <form class="want"><div class="top"><input id="goal" aria-label="What do you want?" placeholder="A VLSI internship in India for summer 2027" value="${esc(goal || '')}" maxlength="240" autocomplete="off"><button class="btn main" type="submit">Send Atlas</button></div>
        <div class="you"><span id="line">${line ? esc(line) : 'Tell him who you are, so he only brings back things you can use.'}</span><button class="link" type="button" id="edit" aria-expanded="${!line}">${line ? 'Edit' : 'Hide'}</button></div><div id="who" ${line ? 'hidden' : ''}>${fields()}</div></form>
      <div class="try">${TRY.map((t) => `<button class="link" type="button">${esc(t)}</button>`).join('')}</div></section>`;
    listen(); const who = $('#who'), edit = $('#edit');
    edit.onclick = () => { who.hidden = !who.hidden; edit.textContent = who.hidden ? 'Edit' : 'Hide'; edit.setAttribute('aria-expanded', !who.hidden); $('#line').textContent = aboutLine() || 'Tell him who you are, so he only brings back things you can use.'; };
    main.querySelectorAll('.try button').forEach((b) => (b.onclick = () => { $('#goal').value = b.textContent; $('#goal').focus(); }));
    $('.want').onsubmit = (e) => { e.preventDefault(); const g = $('#goal').value.trim(); if (g) go(g); else $('#goal').focus(); };
    if (innerWidth > 860) $('#goal').focus();
  }

  // Everything on screen during a trip comes from a list of small events, so a finished trip can be replayed exactly.
  function screen(goal, label) {
    show('trip'); globe.clear();
    main.innerHTML = `<section class="trip"><div><h1>Atlas is out exploring</h1><p class="goal">${esc(goal)}</p><p class="clock">${esc(label)}</p></div><div class="log" aria-live="polite"></div><div class="row"><button class="btn stop" type="button">Stop</button></div></section><div class="now" aria-hidden="true"><b></b><span></span></div>`;
    const log = $('.log', main), rows = new Map(); $('.stop', main).onclick = () => { home(goal); };
    return (e) => {
      if (e.k === 'note') { let d = e.id && rows.get(e.id); if (!d) { d = document.createElement('div'); log.appendChild(d); if (e.id) rows.set(e.id, d); } d.className = 'ev ' + e.c; d.innerHTML = `<i></i><span>${e.h}</span>`; if (innerWidth > 860) scrollTo(0, document.body.scrollHeight); }
      else if (e.k === 'now') { $('.now b', main).textContent = e.a; $('.now span', main).textContent = e.b || ''; }
      else if (e.k === 'send') globe.send(e.i, e.n, e.la, e.lo); else if (e.k === 'mark') globe.mark(e.i, e.s); else if (e.k === 'focus') globe.focus(e.i); else if (e.k === 'home') globe.home();
    };
  }
  async function go(goal) {
    const me = begin(), draw = screen(goal, '0 seconds'), t0 = Date.now(), events = [], secs = () => Math.round((Date.now() - t0) / 1000);
    me.emit = (e) => { if (me.stopped) return; e.t = Date.now() - t0; events.push(e); draw(e); };
    const tick = setInterval(() => { const c = $('.clock', main); if (me.stopped || !c) return clearInterval(tick); c.textContent = secs() + (secs() === 1 ? ' second' : ' seconds'); }, 500);
    try {
      const r = await Trip.explore(goal, data.about, me); if (!r || me.stopped) return;
      me.emit({ k: 'now', a: 'Coming home', b: '' }); me.emit({ k: 'home' }); await wait(r.results.length ? 2100 : 600); if (me.stopped) return;
      r.seconds = secs(); const item = { id: Date.now().toString(36), goal, at: Date.now(), trip: r, events }; data.goals = data.goals.filter((g) => g.goal.toLowerCase() !== goal.toLowerCase() || !r.results.length); if (r.results.length) { data.goals.unshift(item); save(); }
      results(item);
    } catch (e) {
      if (me.stopped) return; console.warn('trip:', e); main.querySelectorAll('.wait').forEach((x) => x.classList.remove('wait'));
      const [a, b] = e.status === 401 ? ['That password is not right.', 'Send Atlas again to enter it once more.'] : e.message === 'search is down' ? ['The web search is not answering.', 'Its free limit may be used up. Try again in a few minutes.'] : ['Atlas can’t think right now.', 'The free AI services are busy or used up. Try again in a few minutes.'];
      me.emit({ k: 'note', c: 'bad', h: `<b>${a}</b> ${b}` }); me.emit({ k: 'now', a: 'Trip paused', b: '' }); if (e.status === 401) try { localStorage.removeItem('iglobe.atlasKey'); } catch (x) {}
      const last = data.goals.find((g) => g.events), row = $('.trip .row', main); row.innerHTML = `<button class="btn main" type="button">Send him again</button>${last ? '<button class="btn" type="button">Watch the last trip</button>' : ''}`;
      const [x, y] = row.children; x.onclick = () => go(goal); if (y) y.onclick = () => replay(last);
    } finally { clearInterval(tick); }
  }
  async function replay(item) {
    const me = begin(), draw = screen(item.goal, 'Replay of the trip on ' + new Date(item.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })); $('.stop', main).textContent = 'Skip to the results'; $('.stop', main).onclick = () => results(item);
    const t0 = Date.now(); let last = 0, at = 0;
    for (const e of item.events) { at += Math.min(2600, Math.max(0, e.t - last)); last = e.t; await wait(Math.max(0, t0 + at - Date.now())); if (me.stopped) return; draw(e); } // long waits are shortened
    await wait(2100); if (!me.stopped) results(item);
  }

  function results(item) {
    const t = item.trip, n = t.results.length; begin(); show('results');
    const count = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`, tally = `${count(t.pages, 'page')} read, ${t.closed} thrown out because ${t.closed === 1 ? 'it' : 'they'} had closed${t.rejected ? ', and one answer sent back by the proof check' : ''}.`;
    main.innerHTML = `<section class="back"><h1>${n ? `Back in ${count(t.seconds, 'second')} with ${n === 1 ? 'one lead' : n === 2 ? 'two leads' : 'three leads'}` : 'Nothing he can prove yet'}</h1><p class="goal">${esc(item.goal)}</p>
      ${n ? `<div class="cards ${n === 1 ? 'one' : n === 2 ? 'two' : ''}">${t.results.map((r, i) => card(r, t.kind, i)).join('')}</div>` : `<p style="margin:22px 0;max-width:60ch;font-size:18px">${esc(t.advice)}</p>`}
      <p class="tally">${tally}</p><div class="row"><button class="btn ${n ? '' : 'main'} again" type="button">${n ? 'Ask for something else' : 'Change what you want'}</button>${n && item.events ? '<button class="btn rep" type="button">Watch the trip again</button>' : ''}</div></section>`;
    $('.again', main).onclick = () => home(n ? '' : item.goal); const rp = $('.rep', main); if (rp) rp.onclick = () => replay(item);
    main.querySelectorAll('.remind').forEach((b) => (b.onclick = () => remind(t.results[+b.closest('.card').dataset.n])));
    main.querySelectorAll('.write').forEach((b) => (b.onclick = () => write(b, item, t.results[+b.closest('.card').dataset.n])));
    scrollTo(0, 0); main.focus({ preventScroll: true });
  }
  function remind(r) { // a calendar file with one all-day event, early enough to prepare
    const f = r.forecast, lead = f.kind === 'opens' ? 21 : 60, soonest = Date.now() + 864e5, at = Proof.iso(new Date(Math.max(soonest, Date.parse(f.date) - lead * 864e5))).replace(/-/g, ''), t = (s) => String(s).replace(/([\\,;])/g, '\\$1').replace(/\n/g, '\\n');
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//iGlobe//EN', 'BEGIN:VEVENT', `UID:${Date.now()}@iglobe`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;VALUE=DATE:${at}`, `SUMMARY:${t('Get ready: ' + r.name)}`, `DESCRIPTION:${t(`Applications are likely to ${f.kind === 'opens' ? 'open' : 'close'} around ${Proof.roughly(f.date)}. This is an estimate from past rounds, so check the page.\n${r.url}${r.missing.length ? '\nYou still need: ' + r.missing.join(', ') : ''}`)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'reminder.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function write(b, item, r) {
    b.disabled = true; b.textContent = 'Writing…';
    try {
      const m = await Trip.letter(item.goal, data.about, r), box = document.createElement('div'); box.className = 'mail';
      box.innerHTML = `<textarea aria-label="Draft email">${esc(m.body)}</textarea><div class="row"><button class="btn copy" type="button">Copy</button><a class="btn">Open in mail</a></div><p class="quiet">${m.to ? `The address ${esc(m.to)} is on the page. ` : 'The page shows no address, so add one yourself. '}Atlas never sends anything.</p>`;
      b.closest('div').after(box); b.remove(); const t = $('textarea', box), link = () => { $('a', box).href = `mailto:${encodeURIComponent(m.to)}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(t.value)}`; }; link(); t.oninput = link;
      $('.copy', box).onclick = async (e) => { try { await navigator.clipboard.writeText(t.value); e.target.textContent = 'Copied'; } catch (x) { t.select(); } };
    } catch (e) { b.disabled = false; b.textContent = 'Try the email again'; }
  }

  /* ---------- Goals ---------- */
  function goals() {
    show('goals');
    main.innerHTML = `<section class="page"><h1>Goals</h1>${data.goals.length ? data.goals.map((g) => `<div class="sheet" data-id="${g.id}"><div><h2>${esc(g.goal)}</h2><p class="quiet">Last trip on ${new Date(g.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}</p></div>
      ${g.trip.results.map((r) => { const [c, t] = state(r); return `<div class="find"><a target="_blank" rel="noopener noreferrer" href="${esc(r.url)}">${esc(r.name)}</a><span class="tag ${c}">${t}</span></div>`; }).join('')}
      <div class="row"><button class="btn see" type="button">See results</button><button class="btn re" type="button">Send Atlas again</button><button class="link danger del" type="button">Delete</button></div></div>`).join('') : '<div class="sheet"><div><h2>No goals yet</h2><p class="quiet">Every trip that finds something is saved here.</p><p style="margin-top:14px"><a class="btn" href="#">Send Atlas on a trip</a></p></div></div>'}</section>`;
    main.querySelectorAll('.sheet[data-id]').forEach((el) => { const g = data.goals.find((x) => x.id === el.dataset.id); $('.see', el).onclick = () => results(g); $('.re', el).onclick = () => go(g.goal); $('.del', el).onclick = () => { data.goals = data.goals.filter((x) => x !== g); save(); goals(); }; });
  }

  /* ---------- Settings ---------- */
  function settings() {
    show('settings');
    main.innerHTML = `<section class="page"><h1>Settings</h1><div class="sheet"><div><h2>About you</h2><p class="quiet">Atlas uses this to check that you qualify. It saves as you type.</p>${fields()}</div></div>
      <div class="sheet"><div><h2>Your data</h2><p class="quiet">Your goals and details are kept in this browser. During a trip, your goal and details go to the AI service, and the search words go to the search service.</p><p style="margin-top:14px"><button class="btn danger" type="button" id="wipe">Delete everything</button></p></div></div></section>`;
    listen(); let sure = false; $('#wipe').onclick = (e) => { if (!sure) { sure = true; e.target.textContent = 'Press again to delete everything'; return; } data.about = {}; data.goals = []; save(); settings(); };
  }

  /* ---------- moving between screens ---------- */
  const begin = () => { if (run) run.stopped = true; return (run = { stopped: false, emit() {} }); };
  function show(v) { if (v !== 'trip' && v !== 'results') begin(); globe.view(v); scrollTo(0, 0); document.querySelectorAll('[data-nav]').forEach((a) => (a.dataset.nav === (v === 'trip' || v === 'results' ? 'home' : v) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'))); }
  const route = () => ({ '#goals': goals, '#settings': settings }[location.hash] || (() => home()))();
  addEventListener('hashchange', route);
  document.addEventListener('click', (e) => { const a = e.target.closest('a[href^="#"]'); if (a && (a.getAttribute('href') === '#' ? !location.hash : a.getAttribute('href') === location.hash)) { e.preventDefault(); route(); } }); // a link to the screen you are on starts it fresh
  route();
})();
