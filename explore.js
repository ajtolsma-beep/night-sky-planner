// ---------------------------------------------------------------- the orbit view: leave Earth and fly around a planet
// Clicking a planet opens it in space. Drag to orbit, scroll to zoom; the moons sit where they are at the planner's
// time (the arrow keys still step it), with their orbits drawn. Lit from the real Sun direction, stars behind.
const EX = { on: false, name: '', lon: 0, lat: 0, scale: 0, ox: 0, oy: 0, play: false, last: 0, drag: null, idle: 0, key: '', paths: null, pathKey: '', hover: null };
const EX_PERIOD = { Io: 1.769, Europa: 3.551, Ganymede: 7.155, Callisto: 16.689, Triton: 5.877 };
for (const r of MOON_EL) EX_PERIOD[r[1]] = r[8];

function exBuild() {
  const wrap = document.getElementById('skyWrap');
  const box = document.createElement('div'); box.id = 'exWrap';
  box.innerHTML = `<canvas id="exCan"></canvas>
    <div id="exBar"><button id="exBack">← Back to the sky</button><b id="exName"></b><span id="exInfo"></span>
      <label id="exNight">Night side <input type="range" class="nightSlider" min="0" max="100" step="1"> <span class="nightVal"></span></label>
      <button id="exPlay" title="Play: watch the moons go round (Space)">▶ Play</button>
      <select id="exSpeed" title="How fast time runs">
        <option value="0.0166667">Real time</option><option value="60">1 hour / s</option>
        <option value="360">6 hours / s</option><option value="1440" selected>1 day / s</option><option value="10080">1 week / s</option>
      </select>
      <button id="exEarth" title="Turn to the side Earth sees">View from Earth</button>
      <button id="exSys" title="Pull back to the whole solar system">Solar system</button></div>
    <div id="exHint">Drag to orbit · scroll to zoom where the cursor is (keep scrolling out for the solar system) · Space plays · ← → step the time · Esc to go back</div>
    <div id="exTip"></div>`;
  wrap.appendChild(box);
  setNight(S.night);
  for (const ev of ['pointerdown', 'wheel', 'contextmenu']) box.addEventListener(ev, e => e.stopPropagation());
  document.getElementById('exBack').onclick = exitExplore;
  document.getElementById('exEarth').onclick = () => { exFaceEarth(); EX.ox = EX.oy = 0; EX.follow = null; exDraw(true); };
  document.getElementById('exPlay').onclick = () => exPlaySet(!EX.play);
  document.getElementById('exSpeed').addEventListener('keydown', e => e.stopPropagation());
  document.getElementById('exSys').onclick = () => { const n = EX.name; exitExplore(true); enterSpace(n); };
  const cv = document.getElementById('exCan');
  cv.addEventListener('pointerdown', e => { document.getElementById('exTip').style.display = 'none'; try { cv.setPointerCapture(e.pointerId); } catch (err) {} EX.drag = [e.clientX, e.clientY, EX.lon, EX.lat]; });
  cv.addEventListener('pointermove', e => {
    if (EX.drag) {
      const [x0, y0, l0, b0] = EX.drag, k = 0.35 * D2R;
      EX.lon = l0 - (e.clientX - x0) * k; EX.lat = clamp(b0 + (e.clientY - y0) * k, -85 * D2R, 85 * D2R);
      exDraw(false); return;
    }
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const h = (EX.hits || []).find(h => Math.hypot(x - h.x, y - h.y) < Math.max(h.r, 8));
    const tip = document.getElementById('exTip');
    if (h) { tip.style.display = 'block'; tip.style.left = x + 14 + 'px'; tip.style.top = y + 10 + 'px'; tip.innerHTML = h.html; }
    else tip.style.display = 'none';
  });
  const up = e => {
    if (!EX.drag) return;
    const tap = Math.hypot(e.clientX - EX.drag[0], e.clientY - EX.drag[1]) < 6; EX.drag = null; exDraw(true);
    if (tap && e.pointerType === 'touch') {               // no hover on a phone: a tap shows the moon's card
      const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, tip = document.getElementById('exTip');
      const h = (EX.hits || []).find(h => Math.hypot(x - h.x, y - h.y) < Math.max(h.r, 16));
      tip.style.display = h ? 'block' : 'none';
      if (h) { tip.style.left = Math.min(x + 14, r.width - 220) + 'px'; tip.style.top = y + 10 + 'px'; tip.innerHTML = h.html; }
    }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => { EX.drag = null; });
  addPinch(cv, 0.0012, () => { EX.drag = null; });
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    // Scrolling out past the outermost moon keeps going: into the solar system view, at this planet.
    if (dy > 0 && EX.scale <= exMinScale() * 1.0001) {
      EX.pull = (performance.now() - (EX.pullT || 0) > 700 ? 0 : EX.pull || 0) + dy; EX.pullT = performance.now();
      if (EX.pull > 260) { EX.pull = 0; const n = EX.name; exitExplore(true); enterSpace(n); }
      return;
    }
    // Zoom about the cursor going in (the point under it stays put); going out, drift back toward the planet.
    const s0 = EX.scale, r = cv.getBoundingClientRect(), [w, h] = exSize();
    EX.scale = clamp(EX.scale * Math.exp(clamp(-dy * 0.0012, -0.3, 0.3)), exMinScale(), exMaxScale());
    const k = EX.scale / s0, mx = e.clientX - r.left - w / 2, my = e.clientY - r.top - h / 2;
    if (k > 1) {
      EX.ox = mx - (mx - EX.ox) * k; EX.oy = my - (my - EX.oy) * k;
      // Zooming in on a moon locks onto it: it stays under the cursor as it moves (handy while playing).
      const hit = (EX.hits || []).find(hh => Math.hypot(mx + w / 2 - hh.x, my + h / 2 - hh.y) < Math.max(hh.r, 10));
      if (hit && hit.moon) EX.follow = { name: hit.moon, ax: mx, ay: my };
      else if (EX.follow) { EX.follow.ax = mx - (mx - EX.follow.ax) * k; EX.follow.ay = my - (my - EX.follow.ay) * k; }
    } else {
      const t = Math.log(EX.scale / exMinScale()) / Math.max(1e-6, Math.log(s0 / exMinScale())); EX.ox *= t; EX.oy *= t;
      if (EX.follow) { EX.follow.ax *= t; EX.follow.ay *= t; if (t < 0.02) EX.follow = null; }
    }
    exDraw(false); clearTimeout(EX.idle); EX.idle = setTimeout(() => exDraw(true), 180);
  }, { passive: false });
  window.addEventListener('keydown', e => {
    if (!EX.on) return;
    if (e.key === 'Escape') exitExplore();
    if (e.code === 'Space' && !e.target.closest('input, select, textarea, button')) { e.preventDefault(); e.stopImmediatePropagation(); exPlaySet(!EX.play); }
  }, true);
  window.addEventListener('resize', () => { if (EX.on) exDraw(true); });
}

const exSize = () => { const w = document.getElementById('skyWrap'); return [w.clientWidth, w.clientHeight]; };
function exOuter(main) {         // the widest moon orbit, in planet radii (or a little room for a moonless planet)
  const G = planetGeom(EX.name, EX.env), R = PLANET_INFO[EX.name].R, pi = PLANET_INFO[EX.name];
  let d = moonsOf(EX.name, G).map(mo => Math.hypot(...mo.rel) / R * 1.08).sort((a, b) => a - b);
  // For the opening view, leave out a lone far moon (Iapetus) so the main system fills the screen.
  if (main && d.length > 2 && d[d.length - 1] > 2.5 * d[d.length - 2]) d = d.slice(0, -1);
  return Math.max(pi.ring ? 2.4 : 1.6, ...d);
}
function exMinScale() { const [w, h] = exSize(); return Math.min(w, h) / 2 / (exOuter() * 1.1); }
function exMaxScale() { const [w, h] = exSize(); return Math.min(w, h) / 2 / 1.15 * 25; }   // far enough in to see a moon's face

// Camera: on a sphere around the planet in its own frame (longitude around the pole, latitude from the equator).
function exFrame() {
  const ax = A.RotationAxis(EX.name, A.MakeTime(EX.env.date)), pole = [ax.north.x, ax.north.y, ax.north.z];
  const e1 = norm(cross([0, 0, 1], pole)), e2 = cross(pole, e1);
  return { pole, e1, e2 };
}
function exFaceEarth() {
  const G = planetGeom(EX.name, EX.env), F = exFrame(), c = G.v.map(v => -v);   // camera on Earth's side of the planet
  EX.lat = Math.asin(clamp(dot3(c, F.pole), -1, 1));
  EX.lon = Math.atan2(dot3(c, F.e2), dot3(c, F.e1));
}
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function enterExplore(name) {
  { const t = document.getElementById('exTip'); if (t) t.style.display = 'none'; }
  if (!PLANET_INFO[name] || !PTEX[name]) return;
  if (!document.getElementById('exWrap')) exBuild();
  EX.on = true; EX.name = name; EX.env = { date: currentDate() };
  exFaceEarth();
  const [w, h] = exSize(), moons = moonsOf(name, planetGeom(name, EX.env)).length;
  const [w0, h0] = exSize();
  EX.scale = moons ? Math.min(w0, h0) / 2 / (exOuter(true) * 1.05) : exMaxScale() / 25 * 0.6; EX.ox = EX.oy = 0; EX.follow = null;   // start with the main system in view
  document.getElementById('exWrap').style.display = 'block';
  document.getElementById('whatCard').style.display = 'none';
  exDraw(true); exLoop();
}
function exitExplore(quiet) {
  { const t = document.getElementById('exTip'); if (t) t.style.display = 'none'; }
  exPlaySet(false);
  EX.on = false; document.getElementById('exWrap').style.display = 'none'; if (!quiet) requestRender();
}
// Follow the planner's time while open (arrow keys, the slider, the timeline).
function exLoop() {
  if (!EX.on) return;
  const k = +currentDate();
  if (k !== EX.timeKey) { EX.timeKey = k; EX.env = { date: currentDate() }; exDraw(!EX.play); }
  requestAnimationFrame(exLoop);
}
// Play: runs the planner's own clock, so the sky is at the same moment when you go back.
function exPlaySet(on) {
  if (EX.play === on) return;
  EX.play = on; EX.last = performance.now();
  const b = document.getElementById('exPlay'); if (b) { b.textContent = on ? '❚❚ Pause' : '▶ Play'; b.classList.toggle('on', on); }
  if (on) requestAnimationFrame(exPlayTick); else { syncInputs(); save(); if (EX.on) exDraw(true); }
}
function exPlayTick(now) {
  if (!EX.play || !EX.on) return;
  const dt = (now - EX.last) / 1000; EX.last = now;
  if (dt < 30) advanceMinutes(dt * +document.getElementById('exSpeed').value);
  requestAnimationFrame(exPlayTick);
}

// Each moon's orbit, sampled over one period around the current time (redone when the day changes).
function exPaths(G) {
  const key = EX.name + Math.floor(+EX.env.date / 864e5);
  if (EX.pathKey === key) return EX.paths;
  const paths = {}, base = +EX.env.date, N = 96;
  for (const mo of moonsOf(EX.name, G)) {
    const P = EX_PERIOD[mo.name] || 10, pts = [];
    for (let k = 0; k <= N; k++) {
      const t = A.MakeTime(new Date(base + (k / N - 0.5) * P * 864e5));
      const m = moonsOf(EX.name, { time: t }).find(x => x.name === mo.name);
      if (m) pts.push(m.rel);
    }
    paths[mo.name] = pts;
  }
  EX.paths = paths; EX.pathKey = key;
  return paths;
}

function exDraw(full) {
  const cv = document.getElementById('exCan'), [w, h] = exSize(), dp = DPR();
  if (cv.width !== Math.round(w * dp) || cv.height !== Math.round(h * dp)) { cv.width = Math.round(w * dp); cv.height = Math.round(h * dp); }
  const c = cv.getContext('2d'); c.setTransform(dp, 0, 0, dp, 0, 0);
  c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
  const name = EX.name, pi = PLANET_INFO[name], R = pi.R, F = exFrame();
  const cam = [0, 1, 2].map(i => Math.cos(EX.lat) * (Math.cos(EX.lon) * F.e1[i] + Math.sin(EX.lon) * F.e2[i]) + Math.sin(EX.lat) * F.pole[i]);
  const fwd = cam.map(v => -v);
  const Ue = norm(F.pole.map((v, i) => v - dot3(F.pole, cam) * cam[i])), Re = cross(Ue, cam);
  const name0 = EX.name, G00 = planetGeom(name0, EX.env);
  if (EX.follow) {                               // keep the followed moon at its spot on screen
    const mo = moonsOf(name0, G00).find(m => m.name === EX.follow.name);
    if (mo) { EX.ox = EX.follow.ax - dot3(mo.rel, Re) / R * EX.scale; EX.oy = EX.follow.ay + dot3(mo.rel, Ue) / R * EX.scale; }
  }
  const cx = w / 2 + EX.ox, cy = h / 2 + EX.oy, sc = EX.scale;

  // Stars, as seen looking this way (a 60 degree view, regardless of zoom).
  const fs = h / 2 / Math.tan(30 * D2R);
  for (const s of CAT.stars) {
    if (s.mag > 6) continue;
    const z = dot3(s.v, fwd); if (z <= 0.2) continue;
    const x = w / 2 + dot3(s.v, Re) / z * fs, y = h / 2 - dot3(s.v, Ue) / z * fs;
    if (x < 0 || y < 0 || x > w || y > h) continue;
    const r = clamp(1.6 - 0.22 * s.mag, 0.4, 2), a = clamp(1 - s.mag * 0.13, 0.25, 1);
    c.fillStyle = `rgba(${s.col[0]},${s.col[1]},${s.col[2]},${a})`; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill();
  }

  const G0 = planetGeom(name, EX.env), G = { ...G0, v: fwd }, moons = moonsOf(name, G0);
  const proj = rel => [cx + dot3(rel, Re) / R * sc, cy - dot3(rel, Ue) / R * sc, dot3(rel, cam)];   // depth > 0: toward us
  const hidden = (x, y, z) => z < 0 && Math.hypot(x - cx, (y - cy) / (1 - pi.f * Math.abs(dot3(Ue, F.pole)))) < sc;
  EX.hits = [];

  // Orbits: the parts in front of the planet over it, the parts behind under it.
  const paths = exPaths(G0);
  const drawPaths = front => {
    c.lineWidth = 1;
    for (const [nm, pts] of Object.entries(paths)) {
      c.strokeStyle = front ? 'rgba(140,170,220,0.45)' : 'rgba(140,170,220,0.3)';
      c.beginPath(); let pen = false;
      for (const p of pts) {
        const [x, y, z] = proj(p), show = front ? z >= 0 : !hidden(x, y, z) && z < 0;
        if (show) { pen ? c.lineTo(x, y) : c.moveTo(x, y); pen = true; } else pen = false;
      }
      c.stroke();
    }
  };
  const drawMoons = front => {
    for (const mo of moons) {
      const [x, y, z] = proj(mo.rel);
      if ((z >= 0) !== front || hidden(x, y, z)) continue;
      const ts = dot3(mo.rel, G0.sun), Rp = R;
      const dark = ts < 0 && Math.hypot(...mo.rel.map((v, i) => v - ts * G0.sun[i])) < Rp;   // in the planet's shadow
      const r = Math.max(2.2, mo.R / R * sc);
      // Lit side toward the Sun.
      const sx = dot3(G0.sun, Re), sy = -dot3(G0.sun, Ue), sl = Math.hypot(sx, sy) || 1;
      const g = c.createRadialGradient(x + sx / sl * r * 0.45, y + sy / sl * r * 0.45, r * 0.1, x, y, r * 1.05);
      g.addColorStop(0, dark ? '#2a2622' : '#f2ece0'); g.addColorStop(0.7, dark ? '#1a1816' : '#a49c90'); g.addColorStop(1, dark ? '#0d0c0b' : '#3a3632');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill();
      c.fillStyle = 'rgba(225,230,240,0.85)'; c.font = '12px system-ui, sans-serif'; c.fillText(mo.name, x + r + 4, y - 3);
      const dkm = Math.hypot(...mo.rel);
      EX.hits.push({ x, y, r, moon: mo.name, html: `<b>${mo.name}</b><br>${Math.round(mo.R * 2).toLocaleString()} km across · ${Math.round(dkm).toLocaleString()} km from ${name}${dark ? '<br>in ' + name + '\'s shadow now' : ''}` });
    }
  };
  drawPaths(false); drawMoons(false);
  // The globe (with rings), ray-traced from this viewpoint; coarser while dragging, sharp when still.
  drawPlanetDisc(c, [cx, cy], name, sc, null, null, G, moons, { Re, Ue, maxN: full ? (pi.ring ? 1800 : 1100) : 360 });
  drawPaths(true); drawMoons(true);

  document.getElementById('exName').textContent = name;
  const ph = Math.acos(clamp(-dot3(fwd, G0.sun), -1, 1));
  document.getElementById('exInfo').textContent =
    `${fmtDate(EX.env.date)} · ${(G0.dist / AU_KM).toFixed(2)} AU from Earth · from here ${Math.round((1 + Math.cos(ph)) / 2 * 100)}% lit · ${moons.length} moons shown`;
}
const fmtDate = d => d.toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
