// The rolodex on phones, drawn on one canvas.
// The desktop version is a few hundred 3D elements; phone browsers cut and drop their hairlines while it turns. The view is isometric (no
// perspective), so the same scene can be drawn flat, back to front, with every line at the same weight — crisp and smooth.
const C = Math.SQRT1_2, A = Math.sqrt(2 / 3), B = Math.sqrt(1 / 6), RAD = Math.PI / 180;
const pj = (x, y, z) => [C * (x - z), A * y + B * (x + z)];            // rig space → screen (y down, +z toward the lower left)
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = x => x * x * (3 - 2 * x);
const VIEW = 45;                                                        // the card angle that points straight at the viewer

export function mountRolodexPhone(g, { T, P, start = 0, hl = -1, cardHTML }){
  const M = T.length, W = P.cardW, H = P.cardH, XL = W / 2 + 24, KR = P.knob / 2, SPREAD = 13, LINE = 1;
  const mod = (i, n) => ((i % n) + n) % n;
  g.classList.add('flat2d'); g.style.transform = '';
  g.innerHTML = '<canvas aria-hidden="true"></canvas><div class="k-hit"></div><div class="probe" aria-hidden="true"></div>';
  const cv = g.querySelector('canvas'), cx = cv.getContext('2d'), hit = g.querySelector('.k-hit'), probe = g.querySelector('.probe');

  // ---- look: colours and fonts come from the site's own card styles, so light / dark mode and later tweaks carry over ----
  let S = null, k = 1, ox = 0, oy = 0, dpr = 1, cw = 0, chh = 0;
  const css = (e, p) => getComputedStyle(e)[p];
  function readLook(){
    probe.innerHTML = ['card', 'card proj'].map(c => `<div class="${c}">${cardHTML(T[Math.max(0, hl)], 'in7')}</div>`).join('');
    const one = c => { const q = s => c.querySelector(s), ph = q('.ph');
      return { bg: css(c, 'backgroundColor'), qq: css(q('.qq'), 'color'), b: css(q('.qq b') || q('.nm strong'), 'color'), name: css(q('.nm strong'), 'color'), role: css(q('.nm span'), 'color'),
               phBg: css(ph, 'backgroundColor'), phInk: css(ph, 'color') }; };
    const cs = [...probe.querySelectorAll('.card')].map(c => { c.style.transition = 'none'; return one(c); }), R = getComputedStyle(document.documentElement);
    // a plain .qq b is ink on normal cards; the project card has its own colour
    S = { card: cs[0], proj: cs[1], ink: R.getPropertyValue('--ink').trim(), bg: R.getPropertyValue('--bg').trim(), acc: R.getPropertyValue('--acc').trim(), font: css(g, 'fontFamily') };
    probe.innerHTML = '';
  }

  // ---- text: each quote split into lines once ----
  const lines = new Map();
  function wrap(i){
    if (lines.has(i)) return lines.get(i);
    const d = document.createElement('div'); d.innerHTML = `“${T[i].short}”`;
    const words = []; const walk = (n, b) => n.childNodes.forEach(c => c.nodeType === 3 ? c.textContent.split(/(\s+)/).forEach(w => w && words.push([w, b])) : walk(c, true)); walk(d, false);
    cx.save(); cx.setTransform(1, 0, 0, 1, 0, 0); cx.font = `${P.quote}px ${S.font}`; if ('letterSpacing' in cx) cx.letterSpacing = '-.16px';
    // join the pieces into real words (a bold run can end right before a comma)
    const units = []; words.forEach(([w, b]) => { if (/^\s+$/.test(w)) return units.push(null); const l = units[units.length - 1]; l ? l.push([w, b]) : units.push([[w, b]]); });
    const sp = cx.measureText(' ').width, max = W - 2 * P.pad, out = [[]]; let x = 0;
    units.filter(Boolean).forEach(u => { const w = u.reduce((s, q) => s + cx.measureText(q[0]).width, 0);
      if (x && x + w > max){ out.push([]); x = 0; }
      u.forEach(q => { out[out.length - 1].push([q[0], x, q[1]]); x += cx.measureText(q[0]).width; }); x += sp; });
    cx.restore(); lines.set(i, out); return out;
  }
  // portraits are masks: tint them with the card's ink
  const photos = new Map();
  function photo(i, ink){
    const t = T[i]; if (!t.photo) return null; const key = i + ink; if (photos.has(key)) return photos.get(key);
    photos.set(key, null); const im = new Image();
    im.onload = () => { const s = 140, c = document.createElement('canvas'); c.width = c.height = s; const q = c.getContext('2d'), r = Math.max(s / im.width, s / im.height);
      q.drawImage(im, (s - im.width * r) / 2, (s - im.height * r) / 2, im.width * r, im.height * r); q.globalCompositeOperation = 'source-in'; q.fillStyle = ink; q.fillRect(0, 0, s, s); photos.set(key, c); kick(); };
    im.src = t.photo; return null;
  }

  // ---- drawing helpers ----
  const path = pts => { cx.beginPath(); pts.forEach((p, i) => i ? cx.lineTo(p[0], p[1]) : cx.moveTo(p[0], p[1])); cx.closePath(); };
  const shape = (pts, fill) => { path(pts); cx.fillStyle = fill; cx.fill(); cx.stroke(); };
  const hull = pts => { const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = q => { const h = []; for (const v of q){ while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], v) <= 0) h.pop(); h.push(v); } h.pop(); return h; };
    return [...half(p), ...half(p.reverse())]; };
  const circle = (r, n = 64) => Array.from({length: n}, (_, i) => [-r * Math.cos(i * 2 * Math.PI / n), r * Math.sin(i * 2 * Math.PI / n)]);   // [y, z]
  const at = (prof, x) => prof.map(q => pj(x, q[0], q[1]));
  const solid = (prof, x0, x1, side, face) => { const a = at(prof, x0), b = at(prof, x1); shape(hull([...a, ...b]), side); shape(b, face); };       // a profile pulled along the axle
  const LEG = [...Array.from({length: 25}, (_, i) => { const t = Math.PI * i / 24; return [-P.legW * Math.sin(t), -P.legW * Math.cos(t)]; }), [P.legH, P.legW], [P.legH, -P.legW]];
  const COL = circle(P.axle + P.collar), KNOB = circle(KR);

  const angle = d => d >= 0 ? (d <= 1 ? P.openTilt + (P.frontFall - P.openTilt) * ss(d) : P.frontFall + Math.min(d - 1, 3) * 4)
                            : (d >= -1 ? P.openTilt - (P.backStart + P.openTilt) * ss(-d) : -P.backStart + (d + 1) * SPREAD);
  function card(c){
    const u = [-Math.cos(c.th * RAD), Math.sin(c.th * RAD)], r0 = c.far ? P.rail : P.axle, r1 = P.rail + H, tw = c.tw || 0, cs = Math.cos(tw), sn = Math.sin(tw), dr = c.dr || 0, L = c.red ? S.proj : S.card;
    const p = (x, r) => { const q = r * cs - x * sn - dr; return pj(x * cs + r * sn, u[0] * q, u[1] * q); }, sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
    cx.globalAlpha = c.a; shape([p(-W / 2, r1), p(W / 2, r1), p(W / 2, r0), p(-W / 2, r0)], L.bg);
    const ta = clamp(1 - Math.abs(c.d) * 1.6) * c.a; if (ta <= .01 || c.th > VIEW - 2){ cx.globalAlpha = 1; return; }
    const o = p(-W / 2, r1), ex = sub(p(-W / 2 + 1, r1), o), ey = sub(p(-W / 2, r1 - 1), o), i = c.t, t = T[i];
    cx.save(); cx.transform(ex[0], ex[1], ey[0], ey[1], o[0], o[1]); cx.globalAlpha = ta; cx.textBaseline = 'alphabetic';
    cx.font = `${P.quote}px ${S.font}`; if ('letterSpacing' in cx) cx.letterSpacing = '-.16px';
    wrap(i).forEach((ln, n) => ln.forEach(([w, x, b]) => { cx.fillStyle = b ? L.b : L.qq; cx.fillText(w, P.pad + x, P.pad + P.quote * 1.1 + n * P.quote * 1.45); }));
    if ('letterSpacing' in cx) cx.letterSpacing = '0px';
    const s = P.avatar, y = H - P.pad - s, im = photo(i, L.phInk);
    cx.fillStyle = L.phBg; if (!/, 0\)$|transparent/.test(L.phBg)) cx.fillRect(P.pad, y, s, s);
    if (im) cx.drawImage(im, P.pad, y, s, s);
    else if (!t.photo){ cx.fillStyle = L.name; cx.font = `11px ${S.font}`; cx.textAlign = 'center'; cx.fillText(t.ini, P.pad + s / 2, y + s / 2 + 4); cx.textAlign = 'left'; }
    // a long role breaks into two lines instead of running off the card
    cx.font = `11px ${S.font}`; const room = W - 2 * P.pad - s - 10, rl = ['']; t.role.split(' ').forEach(w => { const l = rl[rl.length - 1]; l && cx.measureText(l + ' ' + w).width > room ? rl.push(w) : rl[rl.length - 1] = l ? l + ' ' + w : w; });
    const up = rl.length > 1 ? 4 : 0; cx.fillStyle = L.role; rl.forEach((l, n) => cx.fillText(l, P.pad + s + 10, y + 30 - up + n * 13));
    cx.font = `${P.name}px ${S.font}`; cx.fillStyle = L.name; cx.fillText(t.name, P.pad + s + 10, y + 14 - up);
    cx.restore(); cx.globalAlpha = 1;
  }
  // the knob; m moves it about (x, y, z → x, y, z) once it has come off, by default it sits on its side of the axle
  function knob(a, m = (x, y, z) => [x, y, z]){
    const x0 = XL + P.legT, x1 = x0 + P.knobT, turn = a * 2 * Math.PI / M, at3 = (x, y, z) => pj(...m(x, y, z)), O = m(0, 0, 0);
    const faces = (x, y, z) => { const q = m(x, y, z); return (q[0] - O[0]) - (q[1] - O[1]) + (q[2] - O[2]); };      // > 0: this direction points at the viewer
    const outer = faces(1, 0, 0) > 0, a0 = KNOB.map(q => at3(x0, q[0], q[1])), b0 = KNOB.map(q => at3(x1, q[0], q[1]));
    shape(hull([...a0, ...b0]), S.acc);
    // grip lines on the side that shows, then the dial's dots: black, and a white one for the card that's up
    cx.beginPath(); for (let n = 0; n < P.ridges; n++){ const f = n * 2 * Math.PI / P.ridges + turn, y = -Math.cos(f), z = Math.sin(f); if (faces(0, y, z) <= .05) continue;
      const p = at3(x0, y * KR, z * KR), q = at3(x1, y * KR, z * KR); cx.moveTo(p[0], p[1]); cx.lineTo(q[0], q[1]); } cx.stroke();
    shape(outer ? b0 : a0, S.acc); if (!outer) return;
    const o0 = at3(0, 0, 0), ax = (x, y, z) => { const p = at3(x, y, z); return [p[0] - o0[0], p[1] - o0[1]]; }, e1 = ax(0, 1, 0), e2 = ax(0, 0, 1);
    for (let n = M - 1; n >= 0; n--){ const f = turn - n * 2 * Math.PI / M, R = KR * .68, w = !n, o = at3(x1, -Math.cos(f) * R, Math.sin(f) * R);
      cx.save(); cx.transform(e1[0], e1[1], e2[0], e2[1], o[0], o[1]); cx.beginPath(); cx.arc(0, 0, w ? 5 : 3, 0, 2 * Math.PI); cx.restore(); cx.fillStyle = w ? '#fff' : '#111'; cx.fill(); }
  }

  // ---- easter egg: tap it too fast and it breaks (on desktop you shake it) ----
  // the knob pops off on a coiled spring and lands on its side, the cards come loose and flop over; it stays broken until the project is opened again
  const TAPS = 6, GAP = 450; let taps = 0, lastTap = 0, BK = null;   // six taps in a row, each within .45s of the one before; any pause starts the count again
  const bez = (x1, y1, x2, y2) => x => { let s = x; const f = (s, a, b) => 3 * s * (1 - s) ** 2 * a + 3 * s * s * (1 - s) * b + s ** 3; for (let i = 0; i < 6; i++){ const d = 3 * (1 - s) ** 2 * x1 + 6 * s * (1 - s) * (x2 - x1) + 3 * s * s * (1 - x2); if (Math.abs(d) < 1e-4) break; s = clamp(s - (f(s, x1, x2) - x) / d); } return f(s, y1, y2); };
  const keys = (K, k) => { const n = K.length - 1, i = Math.min(n - 1, Math.floor(k * n)), f = k * n - i; return Array.isArray(K[0]) ? K[i].map((v, j) => v + (K[i + 1][j] - v) * f) : K[i] + (K[i + 1] - K[i]) * f; };
  const easePop = bez(.3, .1, .5, 1), easeFlop = bez(.55, 0, .8, .4), easeOut = bez(0, 0, .58, 1), GROUND = P.legH - 6;
  const POP = [[0, 0, 0, 0], [50, -34, 90, 10], [95, GROUND, 160, 80], [102, GROUND - 12, 175, 86], [106, GROUND, 180, 90]];
  function breakIt(){
    const rn = (a, b) => a + Math.random() * (b - a), list = stack(st.a);
    list.forEach(c => c.a0 = c.a);
    list.forEach(c => { const fwd = c.th > P.openTilt + 4 || (Math.abs(c.th - P.openTilt) <= 4 && Math.random() < .5); c.from = c.th; c.to = fwd ? rn(96, 104) : -rn(98, 112); c.over = fwd ? c.to + 6 : c.to - 6;
      c.dr1 = rn(2, 10); c.tw1 = rn(-2.5, 2.5) * RAD; c.dur = rn(700, 1100); c.wait = rn(0, 220); });
    BK = { t0: performance.now(), t: 0, a: st.a, list }; st.held = false; cancelAnimationFrame(st.raf); hit.style.pointerEvents = 'none';
    (function f(now){ BK.t = Math.max(0, now - BK.t0); draw(); if (g.isConnected && BK.t < 1500) requestAnimationFrame(f); })(BK.t0);
  }
  function brokenCards(){
    BK.list.forEach(c => { const k = clamp((BK.t - c.wait) / c.dur), q = Math.min(1, k / .75), e = easeFlop(q);
      c.th = k <= .75 ? c.from + (c.over - c.from) * e : c.over + (c.to - c.over) * ss((k - .75) / .25); c.dr = c.dr1 * e; c.tw = c.tw1 * e; c.a = c.a0 + ((c.a0 >= .5 ? 1 : 0) - c.a0) * clamp(BK.t / 250); c.far = Math.abs(c.th - VIEW) > 90; });
    return BK.list.filter(c => c.a > .01);
  }
  function brokenKnob(){
    const x0 = XL + P.legT + P.knobT, xs = XL + P.legT, hr = KR * .32, k = clamp(BK.t / 1300);
    path(circle(hr, 32).map(q => pj(xs, q[0], q[1]))); cx.fillStyle = S.ink; cx.fill(); cx.stroke();            // the hole it sat in
    const sx = keys([.04, 1.18, .78, 1.08, .94, 1], easeOut(k)), rz = keys([0, -10, 7, -4, 2, 0], easeOut(k)) * RAD, c = Math.cos(rz), s = Math.sin(rz);
    cx.beginPath(); for (let a = 0; a <= 16 * Math.PI; a += .2){ const x = (3.2 * a - 9 * Math.sin(a)) * sx, y = -9 * Math.cos(a), p = pj(xs + x * c - y * s, x * s + y * c, 0); a ? cx.lineTo(p[0], p[1]) : cx.moveTo(p[0], p[1]); } cx.stroke();
    const [dx, dy, rx, r2] = keys(POP, easePop(k)), cz = Math.cos(r2 * RAD), sz = Math.sin(r2 * RAD), cr = Math.cos(rx * RAD), sr = Math.sin(rx * RAD);
    knob(BK.a, (x, y, z) => { const X = x - x0, X1 = X * cz - y * sz, Y1 = X * sz + y * cz; return [x0 + dx + X1, dy + Y1 * cr - z * sr, Y1 * sr + z * cr]; });
  }
  // the cards near the front of the drum: which testimonial, at which angle
  function stack(a){
    const cards = []; let red = null;
    for (let i = Math.ceil(a - 4); i <= Math.floor(a + 7); i++){ const d = a - i, th = angle(d), al = d > 3 ? clamp((3.6 - d) / .6) : clamp((th + 94) / SPREAD); if (al <= 0) continue;
      const c = {d, th, a: al, t: mod(i, M), far: Math.abs(th - VIEW) > 90, red: false}; cards.push(c); if (c.t === hl && d <= .5 && (!red || d > red.d)) red = c; }
    if (red) red.red = true;
    return cards;
  }
  function draw(){
    if (!S || !cw) return;
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height); cx.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
    cx.lineWidth = LINE / k; cx.lineJoin = cx.lineCap = 'round'; cx.strokeStyle = S.ink;
    const a = BK ? BK.a : st.a, cards = BK ? brokenCards() : stack(a);
    cards.sort((p, q) => Math.abs(q.th - VIEW) - Math.abs(p.th - VIEW));          // furthest from the viewer first
    const xc = XL - 14, cw2 = P.collarW / 2;
    solid(KNOB, -XL - P.legT - P.knobT, -XL - P.legT, S.acc, S.bg); solid(LEG, -XL - P.legT, -XL, S.bg, S.bg); solid(COL, -xc - cw2, -xc + cw2, S.bg, S.bg);
    cards.filter(c => c.far).forEach(card);
    const ax = (x, f) => pj(x, -Math.cos(f) * P.axle, Math.sin(f) * P.axle), f0 = -45 * RAD, f1 = 135 * RAD, xa = xc - cw2, ring = (x, m) => { for (let i = 0; i <= 24; i++){ const p = ax(x, f0 + (f1 - f0) * i / 24); i || m ? cx.lineTo(p[0], p[1]) : cx.moveTo(p[0], p[1]); } };
    path([ax(-xa, f0), ax(xa, f0), ax(xa, f1), ax(-xa, f1)]); cx.fillStyle = S.bg; cx.fill();
    cx.beginPath(); [f0, f1].forEach(f => { const p = ax(-xa, f), q = ax(xa, f); cx.moveTo(p[0], p[1]); cx.lineTo(q[0], q[1]); });
    for (let i = 0; i < P.axleRings; i++) ring(-W * .45 + W * .9 * (i + .5) / P.axleRings); cx.stroke();
    cards.filter(c => !c.far).forEach(card);
    solid(COL, xc - cw2, xc + cw2, S.bg, S.bg); solid(LEG, XL, XL + P.legT, S.bg, S.bg); BK ? brokenKnob() : knob(a);
  }

  // ---- size: fit the resting rolodex to the column; the canvas itself runs to the screen edges so a turning card is never cut ----
  function size(){
    const w = g.clientWidth, h = g.clientHeight; if (!w || !h) return;
    const xs = [], ys = [], add = p => { xs.push(p[0]); ys.push(p[1]); };
    [-10, -29, -42, -55, -68, -81, 90, 94, 98].forEach(th => [-1, 1].forEach(s => add(pj(s * W / 2, -Math.cos(th * RAD) * (P.rail + H), Math.sin(th * RAD) * (P.rail + H)))));
    [...at(KNOB, XL + P.legT + P.knobT), ...at(LEG, XL + P.legT), ...at(LEG, -XL - P.legT)].forEach(add);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), PX = 20, PY = 24;
    k = Math.min((w - 4) / (x1 - x0), (h - 4) / (y1 - y0)); dpr = Math.min(3, devicePixelRatio || 1);
    cw = w + 2 * PX; chh = h + 2 * PY; cv.width = Math.round(cw * dpr); cv.height = Math.round(chh * dpr); cv.style.cssText = `left:${-PX}px;top:${-PY}px;width:${cw}px;height:${chh}px`;
    ox = PX + w / 2 - k * (x0 + x1) / 2; oy = PY + h / 2 - k * (y0 + y1) / 2;
    const kc = pj(XL + P.legT + P.knobT, 0, 0), R = KR * k * 1.5; hit.style.cssText = `left:${ox + kc[0] * k - PX - R}px;top:${oy + kc[1] * k - PY - R}px;width:${2 * R}px;height:${2 * R}px`;
    draw();
  }

  // ---- motion: a spring stepped by real time, so it feels the same at 30, 60 or 120 frames a second ----
  const st = { a: start, v: 0, target: start, raf: 0, last: 0, acc: 0, held: false };
  function frame(now){
    st.raf = 0; if (!g.isConnected || BK) return;
    st.acc += Math.min(80, st.last ? now - st.last : 16.7); st.last = now; const K = st.held ? .16 : .05;
    while (st.acc >= 8.33){ st.acc -= 8.33; st.v += (st.target - st.a) * K * .4; st.v *= .7; st.a += st.v * .62; }
    if (!st.held && Math.abs(st.target - st.a) < .0015 && Math.abs(st.v) < .0015){ st.a = st.target; st.v = 0; st.last = 0; st.acc = 0; draw(); return; }
    draw(); st.raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (BK) return draw(); if (!st.raf) st.raf = requestAnimationFrame(frame); };

  // ---- touch: turn the knob, swipe sideways, or tap for the next card. An up / down swipe on the cards stays the page's own scroll ----
  let q = null;
  g.addEventListener('pointerdown', e => { if (BK) return; const onK = e.target === hit, r = hit.getBoundingClientRect();
    q = { onK, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: st.target, cx: r.left + r.width / 2, cy: r.top + r.height / 2, moved: false }; g.setPointerCapture(e.pointerId); });
  g.addEventListener('pointermove', e => { if (!q) return;
    if (!q.moved){ const dx = Math.abs(e.clientX - q.x0), dy = Math.abs(e.clientY - q.y0); if (Math.hypot(dx, dy) < 6) return; q.moved = true; q.off = !q.onK && dy > dx; }
    if (q.off) return; st.held = true;   // an up / down swipe on the cards: leave it to the page
    if (q.onK){ const an = (x, y) => Math.atan2(y - q.cy, x - q.cx) / RAD, d = ((an(e.clientX, e.clientY) - an(q.x, q.y) + 540) % 360) - 180, far = Math.hypot(e.clientX - q.cx, e.clientY - q.cy) > hit.offsetWidth * .9;
      st.target += far ? (q.y - e.clientY) / -60 : -d / 32; q.x = e.clientX; q.y = e.clientY; }
    else st.target = q.t0 + (q.x0 - e.clientX) / 80;
    kick(); });
  const end = e => { if (!q) return; const tap = !q.moved && e.type === 'pointerup'; q = null; st.held = false; st.target = Math.round(st.target) + (tap ? 1 : 0);
    if (tap){ const now = performance.now(); taps = now - lastTap < GAP ? taps + 1 : 1; lastTap = now; if (taps >= TAPS) return breakIt(); } else taps = 0;
    kick(); };
  g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);

  const look = () => { if (!g.isConnected) return; readLook(); draw(); };
  readLook(); size(); new ResizeObserver(size).observe(g);
  addEventListener('themechange', () => requestAnimationFrame(look)); new MutationObserver(look).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
  if (document.fonts) document.fonts.ready.then(() => { lines.clear(); draw(); });
}
