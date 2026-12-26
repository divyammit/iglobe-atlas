/* The globe: a dotted Earth, lit from where the sun really is right now. Drawn on one canvas that every screen shares. */
(function () {
  'use strict';
  const rad = Math.PI / 180, HOME = { lat: 28.6, lon: 77.2 };
  const vec = (lat, lon) => [Math.cos(lat * rad) * Math.sin(lon * rad), Math.sin(lat * rad), Math.cos(lat * rad) * Math.cos(lon * rad)];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], clamp = (x) => Math.max(-1, Math.min(1, x));
  const mix = (a, b, t) => { // travel along the great circle
    const o = Math.acos(clamp(dot(a, b))), s = Math.sin(o); if (s < 1e-3) return b.slice();
    const p = Math.sin((1 - t) * o) / s, q = Math.sin(t * o) / s; return [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q];
  };
  const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
  function sun() { // the point on Earth where the sun is overhead
    const d = new Date(), day = (Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5;
    return vec(-23.44 * Math.cos((2 * Math.PI * (day + 10)) / 365.25), -15 * (d.getUTCHours() + d.getUTCMinutes() / 60 - 12));
  }
  function readLand() {
    return new Promise((done) => {
      const img = new Image(); img.onerror = () => done([]);
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = 720; c.height = 360; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 720, 360);
        const px = g.getImageData(0, 0, 720, 360).data, pts = [], N = 40000;
        for (let i = 0; i < N; i++) { // evenly spread points on a sphere, keep the ones on land
          const lat = Math.asin(1 - (2 * (i + 0.5)) / N) / rad, lon = ((i * 137.50776) % 360) - 180;
          if (px[(Math.min(359, Math.floor((90 - lat) * 2)) * 720 + Math.min(719, Math.floor((lon + 180) * 2))) * 4] > 128) pts.push(vec(lat, lon));
        }
        done(pts);
      };
      img.src = 'earth.png';
    });
  }

  window.Globe = function (canvas) {
    const g = canvas.getContext('2d'), home = vec(HOME.lat, HOME.lon), scouts = new Map(), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, FLY = calm ? 200 : 2300;
    let land = [], light = sun(), look = home.slice(), focus = null, view = 'home', cam = null, W = 0, H = 0, D = 1;
    readLand().then((p) => (land = p)); setInterval(() => (light = sun()), 60000);
    let floor = 0; setInterval(() => { const e = view === 'home' && document.querySelector('.home'); floor = e ? e.getBoundingClientRect().bottom + scrollY + 26 : 0; }, 200); // keeps the horizon below the form
    const DAY = ['rgba(255,240,216,', 'rgba(150,190,236,']; // sunlit land, night land

    // Where the globe sits on each screen: a horizon at home, whole and beside the log while travelling, low behind the results.
    function place() {
      const wide = W > 860;
      if (view === 'trip') return wide ? { x: 400 + (W - 400) / 2, y: H * 0.48, r: Math.min((W - 400) * 0.42, H * 0.38), tilt: 0 } : { x: W / 2, y: H * 0.23, r: Math.min(W * 0.38, H * 0.19), tilt: 0 };
      const r = Math.max(W * 0.56, H * 0.72, 420); return { x: W / 2, y: Math.max(floor, H * (view === 'home' ? (wide ? 0.66 : 0.7) : 0.86)) + r, r, tilt: 63 };
    }
    function frame(now) {
      requestAnimationFrame(frame);
      const w = innerWidth, h = innerHeight, d = Math.min(2, devicePixelRatio || 1);
      if (w !== W || h !== H || d !== D) { W = w; H = h; D = d; canvas.width = w * d; canvas.height = h * d; cam = null; }
      const to = place(); if (!cam) cam = to; else for (const k in to) cam[k] += (to[k] - cam[k]) * (calm ? 1 : 0.07);
      g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H);
      const all = [...scouts.values()], busy = all.filter((s) => !s.state);
      const at = view !== 'trip' || focus === 'home' ? home : focus != null && scouts.has(focus) ? scouts.get(focus).v : busy.length ? busy[Math.floor(now / 1900) % busy.length].v : home;
      look = mix(look, at, 0.04);
      const { x: cx, y: cy, r: R } = cam, lat = Math.asin(clamp(look[1])) * (1 - cam.tilt / 63 * 0.2) - cam.tilt * rad, lon = Math.atan2(look[0], look[2]) + (calm ? 0 : Math.sin(now / 9000) * 0.06);
      const cl = Math.cos(lon), sl = Math.sin(lon), ct = Math.cos(lat), st = Math.sin(lat);
      const P = (v, r) => { const x = v[0] * cl - v[2] * sl, z0 = v[0] * sl + v[2] * cl, y = v[1] * ct - z0 * st, z = v[1] * st + z0 * ct; return [cx + x * R * r, cy - y * R * r, z]; };
      // air, brighter and warmer on the side facing the sun
      const L = P(light, 1), lx = (L[0] - cx) / R, ly = (L[1] - cy) / R;
      const air = g.createRadialGradient(cx, cy, R * 0.97, cx, cy, R * 1.16); air.addColorStop(0, 'rgba(140,196,255,.42)'); air.addColorStop(1, 'rgba(140,196,255,0)'); g.fillStyle = air; g.beginPath(); g.arc(cx, cy, R * 1.16, 0, 7); g.fill();
      const wx = cx + lx * R * 0.035, wy = cy + ly * R * 0.035, warm = g.createRadialGradient(wx, wy, R * 0.97, wx, wy, R * 1.09); warm.addColorStop(0, 'rgba(255,196,140,.5)'); warm.addColorStop(1, 'rgba(255,196,140,0)'); g.fillStyle = warm; g.beginPath(); g.arc(wx, wy, R * 1.09, 0, 7); g.fill();
      const sea = g.createRadialGradient(cx + lx * R * 0.6, cy + ly * R * 0.6, R * 0.1, cx, cy, R * 1.1); sea.addColorStop(0, '#2b5f98'); sea.addColorStop(0.55, '#173c6c'); sea.addColorStop(1, '#0d2446');
      g.fillStyle = sea; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); g.strokeStyle = 'rgba(214,232,255,.55)'; g.lineWidth = 1; g.stroke();
      const s = Math.max(1.2, R / 190);
      for (const v of land) {
        const p = P(v, 1); if (p[2] <= 0.02 || p[1] > H + 4 || p[0] < -4 || p[0] > W + 4) continue;
        const sunny = dot(v, light), day = Math.max(0, Math.min(1, (sunny + 0.12) / 0.3)), edge = Math.min(1, p[2] * 3), k = s * (0.45 + 0.55 * edge);
        g.fillStyle = DAY[day > 0.5 ? 0 : 1] + ((0.3 + 0.6 * Math.abs(day - 0.35)) * (0.35 + 0.65 * edge)).toFixed(2) + ')'; g.fillRect(p[0] - k / 2, p[1] - k / 2, k, k);
      }
      if (view !== 'trip' || !cam) { const p = P(home, 1); if (view === 'home') light1(p, now); return; }

      const arc = (a, b, to, col) => {
        const lift = 0.06 + 0.12 * Math.acos(clamp(dot(a, b))); g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); let pen = false;
        for (let i = 0; i <= 40; i++) { const t = (i / 40) * to, p = P(mix(a, b, t), 1 + Math.sin(Math.PI * t) * lift); if (p[2] > -0.15) { pen ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); pen = true; } else pen = false; }
        g.stroke(); return 1 + Math.sin(Math.PI * to) * lift;
      };
      const spots = [{ name: 'You', v: home, state: 'home', k: 1 }], lights = [];
      for (const q of all) {
        const k = ease(Math.min(1, (now - q.t0) / FLY)), up = arc(home, q.v, k, q.state === 'end' ? 'rgba(255,255,255,.16)' : q.state === 'good' ? '#ffc48c' : 'rgba(255,214,170,.75)'); spots.push({ name: q.name, v: q.v, state: q.state, k });
        if (q.back) { const b = 1 - ease(Math.min(1, (now - q.back) / FLY)); lights.push(P(mix(home, q.v, b), 1.02 + Math.sin(Math.PI * b) * 0.12)); } else if (!q.state || q.state === 'good') lights.push(P(mix(home, q.v, k), k < 1 ? up : 1.02));
      }
      g.font = '500 13px "Instrument Sans",system-ui,sans-serif'; const boxes = [];
      for (const q of spots) {
        const p = P(q.v, 1); if (p[2] <= 0.05 || q.k < 0.85) continue;
        g.beginPath(); g.arc(p[0], p[1], 4, 0, 7); if (q.state === 'end') { g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.5; g.stroke(); } else { g.fillStyle = q.state === 'good' ? '#ffc48c' : '#fff'; g.fill(); }
        const x = p[0] + 11, tw = g.measureText(q.name).width; let y = p[1] + 4; for (let n = 0; n < 6 && boxes.some((b) => x < b[0] + b[2] && x + tw > b[0] && Math.abs(y - b[1]) < 17); n++) y += 17; // keep close cities readable
        boxes.push([x, y, tw]); g.lineWidth = 4; g.strokeStyle = 'rgba(13,36,70,.85)'; g.strokeText(q.name, x, y); g.fillStyle = q.state === 'end' ? 'rgba(255,255,255,.65)' : '#fff'; g.fillText(q.name, x, y);
      }
      lights.forEach((p) => light1(p, now));
    }
    function light1(p, now) {
      if (p[2] <= -0.1) return; const r = 13 + (calm ? 0 : Math.sin(now / 420 + p[0]) * 2), gl = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], r);
      gl.addColorStop(0, '#fff'); gl.addColorStop(0.28, '#ffd3a6'); gl.addColorStop(1, 'rgba(255,190,130,0)'); g.fillStyle = gl; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill();
    }
    requestAnimationFrame(frame);
    return {
      view(v) { view = v; }, clear() { scouts.clear(); focus = null; },
      send(i, name, la, lo) { scouts.set(i, { name, v: vec(la, lo), t0: performance.now(), state: '' }); },
      mark(i, state) { const s = scouts.get(i); if (s) s.state = state; }, focus(i) { focus = i; },
      home() { for (const s of scouts.values()) if (s.state === 'good') s.back = performance.now(); focus = 'home'; }
    };
  };
})();
