// ---------------------------------------------------------------- the space view: off the ground, out to the solar system
// Scroll out past the widest lens and the camera lifts off your spot until Earth is a globe (lit by the real Sun, city
// lights on the night side, your location pinned). Keep scrolling and it pulls back to the whole solar system: the Sun,
// the planets where Astronomy Engine puts them at the planner's time, their orbits and the Moon. Click a body to fly
// to it; zoom into Earth to land back on your spot. The planner's time controls (and the year slider here) move it all.
// Everything is heliocentric, J2000 equatorial (Astronomy Engine's EQJ), in km.
const SP = {
  on: false, focus: 'Earth', d: 20000, lon: 0, lat: 0, drag: null, idle: 0, anim: null, hits: [], tex: {}, orbits: {},
  timeKey: 0, play: 0, pull: 0, pullT: 0,
};
const SP_BODIES = {
  Sun: { R: 695700, col: '#ffd27a' },
  Mercury: { R: 2439.7, col: '#b5a99a', P: 87.969 },
  Venus: { R: 6051.8, col: '#e8d3a2', P: 224.701 },
  Earth: { R: 6371, col: '#6fa8ff', P: 365.256 },
  Moon: { R: 1737.4, col: '#cfcac0' },
  Mars: { R: 3389.5, col: '#e07a4f', P: 686.98 },
  Jupiter: { R: 69911, col: '#e3c9a0', P: 4332.59 },
  Saturn: { R: 58232, col: '#e8d49a', P: 10759.22 },
  Uranus: { R: 25362, col: '#a9e0e8', P: 30688.5 },
  Neptune: { R: 24622, col: '#6f8fff', P: 60182 },
  Pluto: { R: 1188.3, col: '#d8c3a5', P: 90560, dwarf: true },
};
// Spacecraft, from NASA JPL Horizons (tools/fetch_spacecraft.py writes assets/spacecraft.json).
const SP_CRAFT = [];
const SP_NAMED = () => ['Sun', ...SP_PLANETS, 'Pluto', 'Moon'];   // the natural bodies
const spIsCraft = n => !!(SP.craft && SP.craft[n]);

const SP_PLANETS = ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];
const SP_EPS = 23.4392911 * D2R;
const SP_E1 = [1, 0, 0], SP_PZ = [0, -Math.sin(SP_EPS), Math.cos(SP_EPS)], SP_E2 = cross(SP_PZ, SP_E1);   // ecliptic frame in EQJ
const SP_DMAX = 260 * AU_KM;               // far enough to see the Voyagers
const SP_LAND_KM = 110;                    // zoom below this height over Earth and you land on your spot
// Esri World Imagery (the planner's satellite map) streamed onto the globe once Blue Marble's 7 km pixels get coarse.
const SP_TILES = { cache: new Map(), want: new Set(), inflight: 0, used: false, redraw: 0 };
// Two layers: 'd' Esri World Imagery by day, 'n' NASA VIIRS Black Marble 2016 city lights by night (to zoom 8).
function spTileGet(z, x, y, lay = 'd') {
  const key = lay + z + '/' + x + '/' + y, t = SP_TILES.cache.get(key);
  if (t && t.data) { t.used = SP_TILES.tick; return t; }
  if (!t && SP_TILES.want.size < 400) SP_TILES.want.add(key);
  return null;
}
// Bilinear inside one 256 px tile (clamped at its edges), into out[0..2].
function spTileSample(tl, fx, fy, out) {
  fx = clamp(fx * 256 - 0.5, 0, 254.999); fy = clamp(fy * 256 - 0.5, 0, 254.999);
  const ix = fx | 0, iy = fy | 0, ax = fx - ix, ay = fy - iy, D = tl.data, a = (iy * 256 + ix) * 4, b = a + 1024;
  for (let k = 0; k < 3; k++) out[k] = (D[a + k] * (1 - ax) + D[a + 4 + k] * ax) * (1 - ay) + (D[b + k] * (1 - ax) + D[b + 4 + k] * ax) * ay;
}
const SP_TS = [0, 0, 0];
function spTilesFetch() {
  for (const key of SP_TILES.want) {
    if (SP_TILES.inflight >= 12) break;
    SP_TILES.want.delete(key);
    if (SP_TILES.cache.has(key)) continue;
    const lay = key[0], [z, x, y] = key.slice(1).split('/'), ent = { data: null, used: SP_TILES.tick };
    SP_TILES.cache.set(key, ent); SP_TILES.inflight++;
    const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 256;
      const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, 256, 256);
      ent.data = g.getImageData(0, 0, 256, 256).data; SP_TILES.inflight--; spTilesDone();
    };
    im.onerror = () => { SP_TILES.inflight--; ent.failed = true; spTilesDone(); };
    im.src = lay === 'n' ? `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/${z}/${y}/${x}.png`
      : `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
  }
  // Keep about 450 tiles (115 MB) in memory: drop the ones not used for longest.
  if (SP_TILES.cache.size > 450) {
    const old = [...SP_TILES.cache.entries()].filter(([, t]) => t.data || t.failed).sort((a, b) => a[1].used - b[1].used);
    for (let i = 0; i < SP_TILES.cache.size - 450 && i < old.length; i++) SP_TILES.cache.delete(old[i][0]);
  }
}
function spTilesDone() {
  spTilesFetch();
  clearTimeout(SP_TILES.redraw);
  SP_TILES.redraw = setTimeout(() => { if (SP.on && !SP.drag && !SP.anim) spDraw(true); }, SP_TILES.inflight ? 400 : 60);
}
const spDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const spAdd = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const spSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const spLen = a => Math.hypot(a[0], a[1], a[2]);
const spEase = u => u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
const spDir = (lon, lat) => [0, 1, 2].map(i => Math.cos(lat) * (Math.cos(lon) * SP_E1[i] + Math.sin(lon) * SP_E2[i]) + Math.sin(lat) * SP_PZ[i]);
const spAngles = v => { const u = norm(v); return [Math.atan2(spDot(u, SP_E2), spDot(u, SP_E1)), Math.asin(clamp(spDot(u, SP_PZ), -1, 1))]; };

// Positions at a time (km, heliocentric EQJ).
function spPos(name, t) {
  if (name === 'Sun') return [0, 0, 0];
  if (spIsCraft(name)) return spCraftPos(name, t);
  if (name === 'Moon') { const e = A.HelioVector('Earth', t), m = A.GeoMoon(t); return [(e.x + m.x) * AU_KM, (e.y + m.y) * AU_KM, (e.z + m.z) * AU_KM]; }
  if (SP_MOONOF[name]) { const r = spMoonRel(name, t); return r && spAdd(spPos(SP_MOONOF[name].pl, t), r); }
  const h = A.HelioVector(name, t); return [h.x * AU_KM, h.y * AU_KM, h.z * AU_KM];
}
// Other planets' moons, once seen: which planet, and whether it's one of the small ones (mean elements).
const SP_MOONOF = {};
function spMoonReg(name, pl, R, small) {
  if (SP_MOONOF[name]) return;
  SP_MOONOF[name] = { pl, small };
  if (!SP_BODIES[name]) SP_BODIES[name] = { R: Math.max(R || 2, 0.5), col: '#bdb5a8', moonOf: pl };
}
// A surface for a moon we have no map of: its own colours, mottled, with craters (seeded by its name, made once).
const SP_MOON_LOOK = {   // [base rgb, second rgb, craters 0-1, streaks]
  Io: [[222, 196, 110], [170, 110, 50], 0, 0], Europa: [[214, 200, 178], [150, 105, 75], 0.1, 1], Ganymede: [[150, 138, 122], [205, 195, 180], 0.6, 0],
  Callisto: [[95, 85, 72], [165, 155, 140], 1, 0], Titan: [[205, 150, 70], [170, 120, 55], 0, 0], Enceladus: [[238, 240, 242], [200, 210, 220], 0.3, 1],
  Mimas: [[180, 178, 172], [130, 128, 122], 1, 0], Tethys: [[215, 212, 205], [170, 168, 160], 0.8, 0], Dione: [[200, 198, 192], [150, 148, 142], 0.8, 1],
  Rhea: [[195, 190, 182], [145, 140, 132], 1, 0], Iapetus: [[60, 45, 35], [225, 220, 210], 0.6, 0], Hyperion: [[175, 160, 135], [110, 95, 75], 1, 0],
  Triton: [[215, 190, 180], [170, 140, 130], 0.2, 0], Charon: [[160, 155, 150], [110, 90, 80], 0.6, 0], Phobos: [[105, 95, 85], [70, 62, 55], 1, 0],
  Deimos: [[130, 118, 102], [95, 85, 75], 0.8, 0], Miranda: [[175, 175, 172], [120, 120, 118], 0.6, 1], Ariel: [[180, 178, 175], [130, 128, 125], 0.7, 0],
  Umbriel: [[95, 95, 92], [70, 70, 68], 0.9, 0], Titania: [[160, 150, 142], [115, 108, 100], 0.8, 0], Oberon: [[150, 135, 125], [100, 90, 82], 0.9, 0],
};
function spMoonTex(name) {
  if (SP.tex[name]) return SP.tex[name];
  const W = 512, H = 256, d = new Uint8ClampedArray(W * H * 4);
  let seed = 0; for (const ch of name) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const look = SP_MOON_LOOK[name] || [[170, 162, 150], [115, 108, 98], 0.8, 0];
  // Value noise on a 3D sphere (no seam at the date line), a few octaves.
  const G = 32, grid = Float32Array.from({ length: G * G * G }, rnd);
  const vn = (x, y, z) => { const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = x - xi, fy = y - yi, fz = z - zi;
    const sm = t => t * t * (3 - 2 * t), u = sm(fx), v = sm(fy), w = sm(fz), at = (a, b, c) => grid[((a & 31) * G + (b & 31)) * G + (c & 31)];
    const l = (a, b, t) => a + (b - a) * t;
    return l(l(l(at(xi, yi, zi), at(xi + 1, yi, zi), u), l(at(xi, yi + 1, zi), at(xi + 1, yi + 1, zi), u), v),
             l(l(at(xi, yi, zi + 1), at(xi + 1, yi, zi + 1), u), l(at(xi, yi + 1, zi + 1), at(xi + 1, yi + 1, zi + 1), u), v), w); };
  const craters = Array.from({ length: Math.round(look[2] * 160) }, () => {
    const z = rnd() * 2 - 1, a = rnd() * 6.2832, r = Math.sqrt(1 - z * z);
    return [r * Math.cos(a), r * Math.sin(a), z, 0.015 + Math.pow(rnd(), 3) * 0.12];
  });
  const streaks = look[3] ? Array.from({ length: 14 }, () => { const z = rnd() * 2 - 1, a = rnd() * 6.2832, r = Math.sqrt(1 - z * z); return norm([r * Math.cos(a), r * Math.sin(a), z]); }) : [];
  for (let j = 0; j < H; j++) {
    const lat = (0.5 - (j + 0.5) / H) * Math.PI;
    for (let i = 0; i < W; i++) {
      const lon = ((i + 0.5) / W - 0.5) * 2 * Math.PI, x = Math.cos(lat) * Math.cos(lon), y = Math.cos(lat) * Math.sin(lon), z = Math.sin(lat);
      let n = 0, amp = 0.5, fr = 2.2;
      for (let o = 0; o < 5; o++) { n += amp * vn(x * fr + 9, y * fr + 9, z * fr + 9); amp *= 0.5; fr *= 2.1; }
      let k = clamp((n - 0.3) * 1.6, 0, 1), sh = 1;
      for (const [cx, cy, cz, cr] of craters) {
        const dd = Math.acos(clamp(x * cx + y * cy + z * cz, -1, 1)) / cr;
        if (dd < 1.25) sh *= dd < 0.85 ? 0.86 + 0.1 * dd : dd < 1 ? 1.12 : 1 - (1.25 - dd) * 0.1;
      }
      for (const p of streaks) { const q = Math.abs(x * p[0] + y * p[1] + z * p[2]); if (q < 0.012) k = Math.min(1, k + 0.6 * (1 - q / 0.012)); }
      const o = (j * W + i) * 4;
      for (let c = 0; c < 3; c++) d[o + c] = (look[0][c] * (1 - k) + look[1][c] * k) * sh;
      d[o + 3] = 255;
    }
  }
  return (SP.tex[name] = { data: d, w: W, h: H });
}
function spMoonRel(name, t) {     // km from its planet, EQJ
  const m = SP_MOONOF[name];
  if (!m.small) { const mo = spPlanetMoons(m.pl, t).find(x => x.name === name); return mo ? mo.rel : null; }
  const r = SP_ALLM && SP_ALLM.find(x => x[0] === m.pl && x[1] === name); if (!r) return null;
  const S = spElemState(r, t.tt); return spElemPos(S, S.M);
}
// A spacecraft at a time (km, heliocentric EQJ), between Horizons' samples; null outside the span it covers.
function spCraftPos(name, t) {
  const c = SP.craft[name], x = (t.ut + 2451545 - c.jd0) / c.step;
  if (x < 0 || x > c.n - 1) return null;
  const i = Math.min(c.n - 2, Math.floor(x)), u = x - i, p = c.pts;
  let v = [0, 1, 2].map(k => (p[i * 3 + k] * (1 - u) + p[i * 3 + 3 + k] * u) * AU_KM);
  if (c.centre === 'earth') v = spAdd(v, spPos('Earth', t));
  return v;
}
// The craft's path over the last few years (JWST: its last half year around L2, carried along with Earth).
function spCraftTrail(name, t) {
  const c = SP.craft[name], x = (t.ut + 2451545 - c.jd0) / c.step, now = Math.min(c.n - 1, Math.floor(x));
  if (now < 1) return [];
  const span = Math.round((c.centre === 'earth' ? 180 : 3 * 365.25) / c.step), i0 = Math.max(0, now - span), stride = Math.max(1, Math.ceil((now - i0) / 300));
  const E = c.centre === 'earth' ? spPos('Earth', t) : [0, 0, 0], out = [];
  for (let i = i0; i <= now; i += stride) out.push([c.pts[i * 3] * AU_KM + E[0], c.pts[i * 3 + 1] * AU_KM + E[1], c.pts[i * 3 + 2] * AU_KM + E[2]]);
  const cur = spCraftPos(name, t); if (cur) out.push(cur);
  return out;
}
function spLoadCraft() {
  fetch('assets/spacecraft.json').then(r => r.json()).then(j => {
    SP.craft = j.craft;
    for (const n of Object.keys(j.craft)) { SP_CRAFT.push(n); SP_BODIES[n] = { R: 0.01, col: '#6fe0c4', craft: true }; }
    spFillGo(); if (SP.on) spDraw(true);
  }).catch(() => {});
}
function spFillGo() {
  const go = document.getElementById('spGo'); if (!go) return;
  const opt = n => `<option>${n}</option>`;
  go.innerHTML = `<optgroup label="Planets">${['Sun', ...SP_PLANETS.slice(0, 3), 'Moon', ...SP_PLANETS.slice(3), 'Pluto'].map(opt).join('')}</optgroup>` +
    (SP_CRAFT.length && SP.showCraft !== false ? `<optgroup label="Spacecraft">${SP_CRAFT.map(opt).join('')}</optgroup>` : '');
  go.value = SP.focus;
}
// A body's frame: pole, prime meridian (X) and 90 degrees east of it (Y), in EQJ.
function spFrame(name, t) {
  if (SP_MOONOF[name]) {            // a planet's moon: locked to its planet (its prime meridian faces it), spun on the planet's pole
    let pole; try { const a = A.RotationAxis(SP_MOONOF[name].pl, t); pole = [a.north.x, a.north.y, a.north.z]; } catch (e) { pole = SP_PZ; }
    const toPl = norm(spSub(spPos(SP_MOONOF[name].pl, t), spPos(name, t)));
    const X = norm(spSub(toPl, pole.map(v => v * spDot(toPl, pole))));
    return { pole, X, Y: cross(pole, X) };
  }
  const ax = A.RotationAxis(name, t), pole = [ax.north.x, ax.north.y, ax.north.z];
  const a0 = Math.atan2(pole[1], pole[0]), W = ax.spin * D2R, node = [-Math.sin(a0), Math.cos(a0), 0], pxn = cross(pole, node);
  const X = [0, 1, 2].map(i => Math.cos(W) * node[i] + Math.sin(W) * pxn[i]);
  return { pole, X, Y: cross(pole, X) };
}
// Your spot on Earth (unit vector, EQJ), in the same frame the map is drawn in, so the pin sits on the right place.
function spHome(t) {
  const F = spFrame('Earth', t), la = S.lat * D2R, lo = S.lon * D2R;
  return [0, 1, 2].map(i => Math.cos(la) * (Math.cos(lo) * F.X[i] + Math.sin(lo) * F.Y[i]) + Math.sin(la) * F.pole[i]);
}

// Mars rovers: their latest reported spot (NASA's mission maps) and their newest raw pictures, both read straight
// from mars.nasa.gov, which lets any page read them. The numbers here are only a fallback until the maps answer.
const SP_ROVERS = [
  { name: 'Perseverance', key: 'M20', where: 'Jezero crater', lat: 18.4356, lon: 77.2327, col: '#ffc04d' },
  { name: 'Curiosity', key: 'MSL', where: 'Gale crater', lat: -4.8280, lon: 137.3892, col: '#7fd1ff' },
];
let SP_ROVERS_ASKED = false;
function spRoversLoad() {
  if (SP_ROVERS_ASKED) return; SP_ROVERS_ASKED = true;
  for (const r of SP_ROVERS) {
    fetch(`https://mars.nasa.gov/mmgis-maps/${r.key}/Layers/json/${r.key}_waypoints_current.json`).then(x => x.json()).then(j => {
      const p = j.features[j.features.length - 1].properties;
      if (isFinite(p.lat) && isFinite(p.lon)) { r.lat = p.lat; r.lon = p.lon; }
      r.sol = p.sol; r.km = p.dist_km || (p.dist_total_m ? p.dist_total_m / 1000 : null);
      if (SP.on) spDraw(true);
    }).catch(() => {});
  }
}
// A rover's spot on Mars (unit vector, EQJ), in the frame the Mars map is drawn in.
function spRoverDir(r, t) {
  const F = spFrame('Mars', t), la = r.lat * D2R, lo = r.lon * D2R;
  return [0, 1, 2].map(i => Math.cos(la) * (Math.cos(lo) * F.X[i] + Math.sin(lo) * F.Y[i]) + Math.sin(la) * F.pole[i]);
}
// The newest raw pictures (a couple of dozen, newest first), as {src, big, cam, when, sol, link}.
async function spRoverPics(r) {
  if (r.pics) return r.pics;
  let pics = [];
  if (r.key === 'M20') {
    const j = await (await fetch('https://mars.nasa.gov/rss/api/?feed=raw_images&category=mars2020&feedtype=json&num=30&page=0&order=sol+desc')).json();
    pics = j.images.filter(i => i.sample_type !== 'Thumbnail' && i.image_files).map(i => ({
      src: i.image_files.medium || i.image_files.small, big: i.image_files.full_res || i.image_files.large,
      cam: (i.title || '').replace(/^.*?:\s*/, ''), when: i.date_taken_utc, sol: i.sol, link: i.link }));
  } else {
    const j = await (await fetch('https://mars.nasa.gov/api/v1/raw_image_items/?order=sol%20desc,date_taken%20desc&per_page=30&page=0&condition_1=msl:mission')).json();
    pics = j.items.filter(i => !i.is_thumbnail).map(i => ({ src: i.https_url || i.url, big: i.https_url || i.url,
      cam: (i.title || '').replace(/^.*?:\s*/, ''), when: i.date_taken, sol: i.sol, link: 'https://mars.nasa.gov' + i.link }));
  }
  pics.sort((a, b) => String(b.when).localeCompare(String(a.when)));
  return (r.pics = pics);
}
// The rover card: its newest picture, with arrows back through the recent ones.
async function spRoverCard(name) {
  const r = SP_ROVERS.find(o => o.name === name); if (!r) return;
  const card = spCard(); card.dataset.rover = name; r.at = r.at || 0;
  const head = `<button class="spRoverX" title="Close">×</button><b style="color:${r.col}">${name}</b> · ${r.where}` +
    (r.km ? `<br><span class="spRoverSub">${r.km.toFixed(1)} km driven${r.sol ? ' · position from sol ' + r.sol : ''}</span>` : '');
  card.innerHTML = head + `<div class="spRoverTabs"><button data-v="pic" class="on">Newest photo</button><button data-v="model">3D model</button></div>` +
    '<div class="spRoverPic">Loading its newest picture…</div><div class="spRoverModel" style="display:none"></div>';
  card.querySelector('.spRoverX').onclick = () => { card.style.display = 'none'; };
  for (const b of card.querySelectorAll('.spRoverTabs button')) b.onclick = () => {
    const model = b.dataset.v === 'model';
    for (const o of card.querySelectorAll('.spRoverTabs button')) o.classList.toggle('on', o === b);
    card.querySelector('.spRoverPic').style.display = model ? 'none' : '';
    const box = card.querySelector('.spRoverModel'); box.style.display = model ? '' : 'none';
    if (model && !box.firstChild) spModelInto(box, name);
  };
  let pics;
  try { pics = await spRoverPics(r); } catch (e) { pics = null; }
  if (card.dataset.rover !== name) return;
  if (!pics || !pics.length) { card.querySelector('.spRoverPic').textContent = "Couldn't reach NASA's raw image feed just now."; return; }
  const show = () => {
    const p = pics[r.at], d = new Date(/Z$/.test(p.when) ? p.when : p.when + 'Z');
    card.querySelector('.spRoverPic').innerHTML =
      `<a href="${p.big}" target="_blank" rel="noopener"><img src="${p.src}" alt="${esc(p.cam)}"></a>` +
      `<div class="spRoverNav"><button data-d="1" ${r.at >= pics.length - 1 ? 'disabled' : ''}>‹ older</button>` +
      `<span>${r.at === 0 ? 'Newest' : r.at + 1 + ' of ' + pics.length}</span><button data-d="-1" ${r.at === 0 ? 'disabled' : ''}>newer ›</button></div>` +
      `<div class="spRoverSub">${esc(p.cam)}<br>Sol ${p.sol} · ${isNaN(d) ? '' : d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` +
      ` · <a href="${p.link}" target="_blank" rel="noopener">NASA page</a></div>`;
    for (const b of card.querySelectorAll('.spRoverNav button')) b.onclick = () => { r.at = clamp(r.at + +b.dataset.d, 0, pics.length - 1); show(); };
  };
  show();
}

// 3D models (NASA's free models, assets/craft/; Pioneer 11 and Voyager 2 share their twins' models). Shown in a card
// with Google's <model-viewer> (lib/), loaded only the first time a model is opened. Craft with no free model get a
// picture from Wikipedia instead.
const SP_MODELS = {
  'Voyager 1': ['voyager.glb', 0.3], 'Voyager 2': ['voyager.glb', 0.3], 'Pioneer 10': ['pioneer.glb', 2], 'Pioneer 11': ['pioneer.glb', 2],
  'New Horizons': ['newhorizons.glb', 3.3], 'Parker Solar Probe': ['parker.glb', 4.1], 'James Webb': ['jwst.glb', 1], 'Juno': ['juno.glb', 0.3],
  'Europa Clipper': ['clipper.glb', 15.6], 'Perseverance': ['perseverance.glb', 5], 'Curiosity': ['curiosity.glb', 12.1],
};
const SP_WIKI = { 'Solar Orbiter': 'Solar_Orbiter', 'BepiColombo': 'BepiColombo', 'JUICE': 'Jupiter_Icy_Moons_Explorer', 'Lucy': 'Lucy_(spacecraft)', 'Psyche': 'Psyche_(spacecraft)' };
let SP_MV = null;
function spModelViewer() {
  if (!SP_MV) SP_MV = new Promise((ok, no) => { const s = document.createElement('script'); s.type = 'module'; s.src = 'lib/model-viewer.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); })
    .then(() => customElements.whenDefined('model-viewer'));
  return SP_MV;
}
function spCard() {
  let card = document.getElementById('spRover');
  if (!card) { card = document.createElement('div'); card.id = 'spRover'; document.getElementById('spWrap').appendChild(card); }
  card.style.display = 'block'; return card;
}
// Put a spinnable model into box (an element in the card).
function spModelInto(box, name) {
  const m = SP_MODELS[name]; if (!m) return;
  box.innerHTML = `<div class="spModel"><div class="spModelMsg">Loading the 3D model (${m[1] < 1 ? 'under 1' : Math.round(m[1])} MB)…</div></div>`;
  spModelViewer().then(() => {
    const host = box.querySelector('.spModel'); if (!host) return;
    const mv = document.createElement('model-viewer');
    mv.setAttribute('src', 'assets/craft/' + m[0]); mv.setAttribute('alt', '3D model of ' + name);
    for (const [k, v] of [['camera-controls', ''], ['auto-rotate', ''], ['auto-rotate-delay', '1500'], ['rotation-per-second', '18deg'], ['interaction-prompt', 'none'],
      ['shadow-intensity', '0'], ['exposure', '1.1'], ['environment-image', 'neutral'], ['touch-action', 'none'], ['min-camera-orbit', 'auto auto 2%']]) mv.setAttribute(k, v);
    mv.addEventListener('load', () => { const t = host.querySelector('.spModelMsg'); if (t) t.remove(); });
    mv.addEventListener('error', () => { const t = host.querySelector('.spModelMsg'); if (t) t.textContent = "The model didn't load (it needs a connection the first time)."; });
    host.appendChild(mv);
  }).catch(() => { box.querySelector('.spModelMsg').textContent = "The 3D viewer didn't load (it needs a connection the first time)."; });
}
// A spacecraft's card: its 3D model, or a picture where there's no free model.
function spCraftCard(name) {
  const card = spCard(); card.dataset.rover = name;
  const c = SP.craft && SP.craft[name], m = SP_MODELS[name];
  card.innerHTML = `<button class="spRoverX" title="Close">×</button><b style="color:#6fe0c4">${esc(name)}</b>` +
    (c ? `<br><span class="spRoverSub">${esc(c.info)}</span>` : '') + '<div class="spCraftBody"></div>' +
    `<div class="spRoverSub">${m ? `Drag to turn it · ${IS_TOUCH ? 'pinch' : 'scroll'} to zoom · model: NASA` : ''}</div>`;
  card.querySelector('.spRoverX').onclick = () => { card.style.display = 'none'; };
  const body = card.querySelector('.spCraftBody');
  if (name === 'James Webb') return spWebbCard(card, body);
  if (m) return spModelInto(body, name);
  body.innerHTML = '<div class="spModelMsg">No free 3D model of this one; looking for a picture…</div>';
  fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + SP_WIKI[name]).then(r => r.json()).then(j => {
    if (card.dataset.rover !== name) return;
    const im = j.originalimage || j.thumbnail;
    body.innerHTML = im ? `<a href="${j.content_urls.desktop.page}" target="_blank" rel="noopener"><img src="${(j.thumbnail || im).source}" alt="${esc(name)}"></a><div class="spRoverSub">Picture: Wikipedia</div>`
      : '<div class="spModelMsg">No picture found.</div>';
  }).catch(() => { body.innerHTML = "<div class='spModelMsg'>No free 3D model of this one, and no connection for a picture.</div>"; });
}

// Webb's newest released pictures, from ESA/Webb's image feed (it lets any page read it). Webb's raw frames go to the
// science teams first (often for a year), so the newest pictures anyone can see are these releases.
let SP_WEBB = null;
function spWebbPics() {
  if (!SP_WEBB) SP_WEBB = fetch('https://esawebb.org/images/feed/').then(r => r.text()).then(t => {
    const doc = new DOMParser().parseFromString(t, 'text/xml');
    return [...doc.querySelectorAll('item')].map(it => {
      const g = k => (it.querySelector(k) || {}).textContent || '', enc = it.querySelector('enclosure');
      const id = g('link').split('/').filter(Boolean).pop() || '';
      const d = new DOMParser().parseFromString(g('description'), 'text/html');
      return { id, title: g('title'), link: g('link'), when: new Date(g('pubDate')), src: enc ? enc.getAttribute('url') : '',
        text: (d.body.textContent || '').trim().replace(/\s+/g, ' ') };
    }).filter(p => p.src && !/^ann/.test(p.id) && !/artist|illustration|spectrum|diagram|composition|calendar|Hubble WFC3 image\)/i.test(p.title));
  }).catch(e => { SP_WEBB = null; throw e; });
  return SP_WEBB;
}
function spWebbCard(card, body) {
  body.innerHTML = `<div class="spRoverTabs"><button data-v="pic" class="on">Latest picture</button><button data-v="model">3D model</button></div>` +
    '<div class="spRoverPic"><div class="spModelMsg">Loading Webb\'s newest picture…</div></div><div class="spRoverModel" style="display:none"></div>';
  card.lastElementChild.style.display = 'none';
  for (const b of body.querySelectorAll('.spRoverTabs button')) b.onclick = () => {
    const model = b.dataset.v === 'model';
    for (const o of body.querySelectorAll('.spRoverTabs button')) o.classList.toggle('on', o === b);
    body.querySelector('.spRoverPic').style.display = model ? 'none' : '';
    const box = body.querySelector('.spRoverModel'); box.style.display = model ? '' : 'none';
    card.lastElementChild.style.display = model ? '' : 'none';
    if (model && !box.firstChild) spModelInto(box, 'James Webb');
  };
  let at = 0;
  spWebbPics().then(pics => {
    if (card.dataset.rover !== 'James Webb') return;
    const box = body.querySelector('.spRoverPic');
    if (!pics.length) { box.innerHTML = "<div class='spModelMsg'>No pictures in ESA/Webb's feed just now.</div>"; return; }
    const show = () => {
      const p = pics[at];
      box.innerHTML = `<a href="${p.link}" target="_blank" rel="noopener"><img src="${p.src}" alt="${esc(p.title)}"></a>` +
        `<div class="spRoverNav"><button data-d="1" ${at >= pics.length - 1 ? 'disabled' : ''}>‹ older</button>` +
        `<span>${at === 0 ? 'Newest' : at + 1 + ' of ' + pics.length}</span><button data-d="-1" ${at === 0 ? 'disabled' : ''}>newer ›</button></div>` +
        `<div class="spRoverSub"><b>${esc(p.title)}</b><br>Released ${isNaN(p.when) ? '' : p.when.toLocaleDateString([], { dateStyle: 'medium' })}` +
        ` · <a href="${p.link}" target="_blank" rel="noopener">ESA/Webb page</a></div>` +
        `<div class="spRoverSub spWebbText">${esc(p.text)}</div>`;
      for (const b of box.querySelectorAll('.spRoverNav button')) b.onclick = () => { at = clamp(at + +b.dataset.d, 0, pics.length - 1); show(); };
    };
    show();
  }).catch(() => { body.querySelector('.spRoverPic').innerHTML = "<div class='spModelMsg'>Couldn't reach ESA/Webb's picture feed just now.</div>"; });
}

// The flown-to spacecraft drawn as its 3D model at its spot, held still (not to scale: at true size it would be a speck). A
// transparent model viewer laid over the canvas, following the craft's screen position; taps go through to the map.
function spCraft3DSync() {
  SP.m3dQ = false;
  const wrap = document.getElementById('spWrap'); if (!wrap) return;
  let el = document.getElementById('spCraft3D');
  const want = SP.on && SP.m3dPos;
  if (!want) { if (el) el.style.opacity = '0'; SP.m3dShown = false; return; }
  const [x, y, name] = SP.m3dPos, file = 'assets/craft/' + SP_MODELS[name][0];
  // Zooming in or out changes the model's size: at the arrival distance it's about a third of the view; zoomed all
  // the way in it fills the screen; zoomed out it shrinks back to the diamond.
  // Zooming out beyond the arrival distance it shrinks as a real object would (size falls with distance), like the planets.
  // Its size falls with distance exactly as a real object's would: it fills the view at the closest zoom (3,000 km),
  // so it behaves like a body a few hundred km across, always far smaller than a planet beside it, and vanishes as you pull back.
  const short = Math.min(wrap.clientWidth, wrap.clientHeight), top = Math.min(1200, short * 0.95);
  const size = SP.m3dSize = Math.round(top * spMinD(name) / Math.max(SP.d, spMinD(name)));
  if (size < 14) { if (el) el.style.opacity = '0'; SP.m3dShown = false; SP.m3dSmall = true; return; }
  if (SP.m3dSmall) { SP.m3dSmall = false; if (el && el.querySelector('model-viewer')?.loaded) SP.m3dShown = true; }
  if (!el) {
    el = document.createElement('div'); el.id = 'spCraft3D'; wrap.insertBefore(el, document.getElementById('spTip'));
  }
  el.style.width = el.style.height = size + 'px';
  el.style.transform = `translate(${Math.round(x - size / 2)}px, ${Math.round(y - size / 2)}px)`;
  if (el.dataset.file !== file) {
    el.dataset.file = file; SP.m3dShown = false; el.style.opacity = '0';
    spModelViewer().then(() => {
      if (el.dataset.file !== file) return;
      el.innerHTML = '';
      const mv = document.createElement('model-viewer');
      for (const [k, v] of [['src', file], ['alt', ''], ['interaction-prompt', 'none'],
        ['shadow-intensity', '0'], ['exposure', '1.15'], ['environment-image', 'neutral'], ['disable-zoom', ''], ['disable-pan', ''], ['interpolation-decay', '40']]) mv.setAttribute(k, v);
      mv.addEventListener('load', () => { if (el.dataset.file === file) { SP.m3dShown = true; el.style.opacity = '1'; spDraw(true); } });
      el.appendChild(mv);
    }).catch(() => {});
  } else if (SP.m3dShown) el.style.opacity = '1';
  // Turn with the view: dragging the space view walks round the craft, so its sides come into sight (it never spins by itself).
  const mv = el.querySelector('model-viewer');
  if (mv) { const o = `${(30 + SP.lon / D2R).toFixed(1)}deg ${clamp(70 - SP.lat / D2R, 5, 175).toFixed(1)}deg auto`; if (mv.getAttribute('camera-orbit') !== o) mv.setAttribute('camera-orbit', o); }
}

function spBuild() {
  const wrap = document.getElementById('skyWrap');
  const box = document.createElement('div'); box.id = 'spWrap';
  box.innerHTML = `<canvas id="spCan"></canvas>
    <div id="spBar"><button id="spBack">← Back to the ground</button><b id="spName"></b><span id="spInfo"></span>
      <label class="spNight" title="Brighten the planets' night sides">Night side <input type="range" class="nightSlider" min="0" max="100" step="1"> <span class="nightVal"></span></label>
      <label class="spCraftT" title="Show or hide the hundreds of small moons (the big, named ones always show)"><input type="checkbox" id="spMinorOn"> Minor moons</label>
      <label class="spCraftT" title="Label seas, craters and landing sites as you close in on the Moon"><input type="checkbox" id="spMoonSitesOn"> Moon sites</label>
      <label class="spCraftT" title="Show or hide the spacecraft (Voyager, New Horizons…) and their paths"><input type="checkbox" id="spCraftOn"> Spacecraft</label>
      <span class="spGo">Fly to <select id="spGo"></select></span>
</div>
    <div id="spYear"><button id="spPlay" title="Play through the year">▶</button>
      <input id="spDay" type="range" min="0" max="364" step="1"><span id="spDate"></span></div>
    <div id="spHint">Drag to spin · scroll to zoom · click a planet to fly there · zoom into Earth to land</div>
    <div id="spTip"></div>`;
  wrap.appendChild(box);
  const go = document.getElementById('spGo');
  spFillGo(); spLoadCraft();
  go.onchange = () => spFlyTo(go.value);
  for (const ev of ['pointerdown', 'wheel', 'contextmenu', 'dblclick']) box.addEventListener(ev, e => e.stopPropagation());
  document.getElementById('spBack').onclick = () => exitSpace();
  for (const el of document.querySelectorAll('#spBar .nightSlider')) el.value = Math.round((S.night ?? 0.08) * 100);
  for (const el of document.querySelectorAll('#spBar .nightVal')) el.textContent = Math.round((S.night ?? 0.08) * 100) + '%';
  // Minor moons on or off, remembered between visits.
  SP.showMinor = localStorage.getItem('nsp.minor') !== '0';
  const ms = document.getElementById('spMoonSitesOn'); ms.checked = !!S.show.moonSites;
  ms.onchange = () => { S.show.moonSites = ms.checked; const cb = document.querySelector('[data-show=moonSites]'); if (cb) cb.checked = ms.checked; save(); spDraw(true); };
  const mt = document.getElementById('spMinorOn'); mt.checked = SP.showMinor;
  mt.addEventListener('change', () => {
    SP.showMinor = mt.checked; localStorage.setItem('nsp.minor', mt.checked ? '1' : '0');
    document.getElementById('spTip').style.display = 'none'; spDraw(true);
  });
  // Spacecraft on or off, remembered between visits.
  SP.showCraft = localStorage.getItem('nsp.craft') !== '0';
  const ct = document.getElementById('spCraftOn'); ct.checked = SP.showCraft;
  ct.addEventListener('change', () => {
    SP.showCraft = ct.checked; localStorage.setItem('nsp.craft', ct.checked ? '1' : '0');
    if (!ct.checked && spIsCraft(SP.focus)) spFlyTo('Sun');          // don't stay parked on something hidden
    const keep = document.getElementById('spGo').value; spFillGo(); document.getElementById('spGo').value = SP.showCraft || !spIsCraft(keep) ? keep : SP.focus;
    document.getElementById('spTip').style.display = 'none'; spDraw(true);
  });
  document.getElementById('spPlay').onclick = spTogglePlay;
  document.getElementById('spDay').addEventListener('input', e => spSetDay(+e.target.value));
  const cv = document.getElementById('spCan');
  cv.addEventListener('pointerdown', e => { document.getElementById('spTip').style.display = 'none'; try { cv.setPointerCapture(e.pointerId); } catch (err) {} SP.drag = [e.clientX, e.clientY, SP.lon, SP.lat, false]; });
  cv.addEventListener('pointermove', e => {
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (SP.drag) {
      const [x0, y0, l0, b0] = SP.drag;
      if (Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0) > 4) SP.drag[4] = true;
      if (!SP.drag[4]) return;
      SP.anim = null;
      // Close to a planet, slow the spin so the ground moves with your finger instead of racing past it:
      // full speed from three radii out, slowing in step with your height above the surface.
      const Rf = (SP_BODIES[SP.focus] || {}).R || 1, k = 0.3 * D2R * clamp((SP.d - Rf) / (2 * Rf), 0.0015, 1);
      SP.lon = l0 - (e.clientX - x0) * k; SP.lat = clamp(b0 + (e.clientY - y0) * k, -88 * D2R, 88 * D2R);
      spDraw(false); return;
    }
    const h = spHit(x, y), tip = document.getElementById('spTip');
    cv.style.cursor = h ? 'pointer' : '';
    if (h) { tip.style.display = 'block'; tip.style.left = x + 14 + 'px'; tip.style.top = y + 10 + 'px'; tip.innerHTML = h.html; }
    else tip.style.display = 'none';
  });
  const up = e => {
    if (!SP.drag) return;
    const moved = SP.drag[4]; SP.drag = null;
    if (!moved) {
      const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, h = spHit(x, y), tip = document.getElementById('spTip');
      if (h && h.rover) { tip.style.display = 'none'; spRoverCard(h.rover); }
      else if (h && h.nofly) {                                // a planet's moon: show its card (there's no hover on a phone)
        tip.style.display = 'block'; tip.style.left = Math.min(x + 14, r.width - 230) + 'px'; tip.style.top = y + 10 + 'px'; tip.innerHTML = h.html;
      } else if (h) { spFlyTo(h.name); if (spIsCraft(h.name)) { tip.style.display = 'none'; spCraftCard(h.name); } }
      else if (e.pointerType === 'touch') tip.style.display = 'none';
    }
    spDraw(true);
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => { SP.drag = null; });
  addPinch(cv, 0.0016, () => { SP.drag = null; });
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    if (SP.anim && SP.anim.land) return;
    SP.anim = null;
    const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    const before = spBlend(SP.d);
    // Zoom on the height above the surface, so the steps stay even all the way down to low orbit.
    const R0 = SP_BODIES[SP.focus].R, k = Math.exp(clamp(dy * 0.0016, -0.35, 0.35));
    const d0 = SP.d, T0 = spTarget(), rc = cv.getBoundingClientRect();
    SP.d = clamp(R0 + (SP.d - R0) * k, SP.focus === 'Earth' ? R0 + SP_LAND_KM * 0.98 : spMinD(SP.focus), SP_DMAX);
    spZoomAtCursor(d0, T0, e.clientX - rc.left, e.clientY - rc.top, rc.width, rc.height);
    // Pulling back to the solar system: tip the view up off the plane of the planets so the orbits open out.
    const gain = spBlend(SP.d) - before;
    if (gain > 0 && Math.abs(SP.lat) < 32 * D2R) SP.lat += Math.sign(SP.lat || 1) * gain * 60 * D2R;
    if (SP.focus === 'Earth' && dy < 0 && SP.d < spMinD('Earth') * 1.0001) { spLand(); return; }
    spDraw(false); clearTimeout(SP.idle); SP.idle = setTimeout(() => spDraw(true), 180);
  }, { passive: false });
  window.addEventListener('keydown', e => { if (SP.on && e.key === 'Escape') exitSpace(); });
  window.addEventListener('resize', () => { if (SP.on) spDraw(true); });
  for (const n of ['Earth', 'EarthNight', 'Moon']) SP.tex[n] = null;
  spEarthMonth();
  texData('assets/planets/earth/blackmarble_2016.jpg').then(t => { SP.tex.EarthNight = t; if (SP.on) spDraw(true); }).catch(() => {});
  texData('assets/moon_lroc_2k.jpg').then(t => { SP.tex.Moon = t; if (SP.on) spDraw(true); }).catch(() => {});
  texData('assets/planets/pluto_nh_mosaic.jpg').then(t => { SP.tex.Pluto = t; if (SP.on) spDraw(true); }).catch(() => {});
}

// Earth's day map: NASA's Blue Marble Next Generation for the planner's month (snow and sea ice follow the season).
// Only the month in use is kept decoded (each is 5400 x 2700).
function spEarthMonth() {
  const m = +S.date.slice(5, 7); if (SP.earthMonth === m) return;
  SP.earthMonth = m; const mm = String(m).padStart(2, '0');
  texData('assets/planets/earth/bluemarble_' + mm + '.jpg').then(t => {
    if (SP.earthMonth !== m) return;
    SP.tex.Earth = t; if (SP.on) spDraw(!SP.play);
  }).catch(() => {});
}
// Zoom about the cursor: keep the point under it (on the plane through the view's centre) where it is on screen.
// Close to the focused body (under 25 of its radii) the zoom goes to the body itself and any drift eases back out,
// so dragging spins around it and Earth's landing still comes down on your spot. Zooming in on another body hands
// the focus to it.
function spZoomAtCursor(d0, T0, mx, my, w, h) {
  if (spIsCraft(SP.focus) && SP.m3dPos) { SP.off = [0, 0, 0]; return; }   // zooming on a craft's model: keep the craft in the middle
  const R = SP_BODIES[SP.focus].R, k = SP.d / d0, near = d => clamp((d / R - 6) / (25 - 6), 0, 1);
  let T1 = T0;
  if (d0 > 25 * R) {
    const back = spDir(SP.lon, SP.lat), fwd = back.map(v => -v);
    const Uv = norm(spSub(SP_PZ, fwd.map(v => v * spDot(SP_PZ, fwd)))), Rv = cross(fwd, Uv), f = h / 2 / Math.tan(25 * D2R);
    const D = norm(spAdd(spAdd(fwd, Rv, (mx - w / 2) / f), Uv, -(my - h / 2) / f)), C = spAdd(T0, back, d0);
    // The pivot: the body under the cursor if there is one (so you close in on it), else the point on the plane
    // through the centre. The camera moves toward it by the zoom factor, and the centre with it.
    const hit = spHit(mx, my), Pv = hit ? (hit.P || spPos(hit.name, SP.t)) : spAdd(C, D, d0 / spDot(D, fwd));
    const hb = hit && (hit.pl || hit.name);              // a moon hands the focus to its planet
    T1 = spAdd(Pv, spSub(T0, Pv), k);
    // Getting close to a body: it becomes the focus.
    if (k < 1 && hb && SP_BODIES[hb] && SP.d < 400 * SP_BODIES[hb].R) { SP.focus = hb; document.getElementById('spGo').value = hb; }
    else if (k < 1) {
      let best = null, bd = Infinity;
      for (const n of SP_NAMED()) {
        const P = spPos(n, SP.t), dist = spLen(spSub(T1, P));
        if (dist < 0.6 * SP.d && SP.d < 400 * SP_BODIES[n].R && dist < bd) { best = n; bd = dist; }
      }
      if (best && best !== SP.focus) { SP.focus = best; document.getElementById('spGo').value = best; }
    }
  }
  const P = spPos(SP.focus, SP.t), s = spBlend(SP.d), base = P.map(v => v * (1 - s));
  let off = spSub(T1, base);
  const R2 = SP_BODIES[SP.focus].R, w0 = clamp((d0 / R2 - 6) / 19, 0, 1), w1 = clamp((SP.d / R2 - 6) / 19, 0, 1);
  if (SP.d < 25 * R2) off = off.map(v => v * (w0 > 0 ? w1 / w0 : 0));
  const L = spLen(off); if (L > 80 * AU_KM) off = off.map(v => v * 80 * AU_KM / L);
  SP.off = off;
}
// Closest the camera goes to each body (km from its centre). Earth's is the landing height.
function spMinD(name) {
  if (spIsCraft(name)) return 3000;
  if (name === 'Earth') return SP_BODIES.Earth.R + SP_LAND_KM;
  const pi = PLANET_INFO[name];
  if (pi) return pi.R * (pi.ring ? pi.ring[1] / pi.R : 1) * 2.6;
  return SP_BODIES[name].R * (name === 'Sun' ? 3 : 2.2);
}
function spFlyD(name) {
  if (spIsCraft(name) && SP_MODELS[name]) return 25000;   // close enough that its 3D model shows (zoom out for its path)
  if (spIsCraft(name)) return SP.craft[name].centre === 'earth' || name === 'Juno' ? 2.5e6 : 0.2 * AU_KM;   // near enough to see where it is
  return name === 'Earth' ? SP_BODIES.Earth.R * 3.2 : spMinD(name) * 1.7;
}
// How far the view has slid from the focused body to the Sun: 0 near the body, 1 once the inner orbits fill the view.
function spBlend(d) {
  if (SP.focus === 'Sun') return 1;
  const r = spLen(spPos(SP.focus, SP.t || A.MakeTime(currentDate())));
  // Stay on the planet until its farthest moons are in view, then slide toward the Sun.
  const far = SP_ALLM && SP.showMinor !== false ? SP_ALLM.reduce((m, x) => x[0] === SP.focus ? Math.max(m, x[2] * (1 + x[3])) : m, 0) : 0;
  const a = Math.log(Math.max(4e6, far * 2.6, spIsCraft(SP.focus) ? Math.max(r * 0.02, spFlyD(SP.focus) * 1.3) : 0)),   // a far craft (Voyager) stays centred until well zoomed out
    b = Math.max(a + 1, Math.log(Math.max(1.8 * r, 6e6, far * 12))), u = clamp((Math.log(d) - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
}

function enterSpace(at) {
  if (SP.on) return;
  if (!document.getElementById('spWrap')) spBuild();
  spHideTips();
  if (typeof EX !== 'undefined' && EX.on) exitExplore();
  SP.on = true; SP.focus = 'Earth'; SP.off = [0, 0, 0]; SP.t = A.MakeTime(currentDate()); SP.timeKey = +currentDate();
  [SP.lon, SP.lat] = spAngles(spHome(SP.t));
  SP.d = SP_BODIES.Earth.R * 1.002;
  SP.anim = { t0: performance.now(), dur: 1800, lift: true, d0: SP.d, d1: SP_BODIES.Earth.R * 3.2 };
  if (at === 'system') Object.assign(SP.anim, { d1: 3.5 * AU_KM, dur: 2600, lat0: SP.lat, lat1: 38 * D2R });
  else if (at && SP_BODIES[at] && at !== 'Earth') {          // coming out of a planet's moons view: start at that planet
    SP.focus = at; const P = spPos(at, SP.t);
    [SP.lon, SP.lat] = spAngles(spAdd(spAdd(norm(spSub([0, 0, 0], P)), [0, 0, 0]), spLitPole(at, norm(spSub([0, 0, 0], P))), 0.35));
    if (at === 'Moon') [SP.lon, SP.lat] = spAngles(spSub(spPos('Earth', SP.t), P));   // the face we see from Earth
    SP.d = spFlyD(at); SP.anim = null;
  }
  document.getElementById('spWrap').style.display = 'block';
  document.getElementById('whatCard').style.display = 'none';
  document.getElementById('spGo').value = SP.focus;
  spSyncYear(); spLoop();
}
// Close the tapped-object label (and the rover card, unless staying at Mars).
function spHideTips(keepRover) {
  const t = document.getElementById('spTip'); if (t) t.style.display = 'none';
  const r = document.getElementById('spRover'); if (r && !keepRover) r.style.display = 'none';
}
function exitSpace(quiet) {
  spHideTips();
  SP.on = false; SP.anim = null; spStopPlay();
  document.getElementById('spWrap').style.display = 'none';
  if (!quiet) { S.focal = Math.max(S.focal, 14); syncInputs(); save(); }
  requestRender(true);
}
// Zoomed into Earth: swing over your spot and come down to it, then hand back to the sky view.
function spLand() {
  SP.off = [0, 0, 0];
  const [lon1, lat1] = spAngles(spHome(SP.t));
  SP.anim = { t0: performance.now(), dur: 1600, land: true, d0: SP.d, d1: SP_BODIES.Earth.R * 1.0015, lon0: SP.lon, lat0: SP.lat, lon1, lat1 };
}
function spFlyTo(name) {
  if (!SP_BODIES[name]) return;
  spHideTips(name === 'Mars');                        // a label from where you were doesn't follow you
  if (!spPos(name, SP.t)) { document.getElementById('spInfo').textContent = `No position for ${name} at this date`; return; }
  const T0 = spTarget(), P1 = spPos(name, SP.t), sun = norm(spSub([0, 0, 0], P1));
  // Arrive on the sunlit side, a little above the plane, so the planet shows a fat crescent-to-gibbous phase.
  const [lon1, lat1] = name === 'Sun' ? [SP.lon, Math.max(SP.lat, 25 * D2R)] : spAngles(spAdd(spAdd(sun, spDir(SP.lon, SP.lat), 0.7), spLitPole(name, sun), 0.35));
  let lon0 = SP.lon; while (lon1 - lon0 > Math.PI) lon0 += 2 * Math.PI; while (lon0 - lon1 > Math.PI) lon0 -= 2 * Math.PI;
  const d1 = name === 'Sun' ? 2.6 * AU_KM : spFlyD(name);
  SP.anim = { t0: performance.now(), dur: 2200, fly: name, T0, d0: SP.d, d1, lon0, lat0: SP.lat, lon1, lat1, hop: spLen(spSub(P1, T0)), T: T0 };
  const go = document.getElementById('spGo');
  if (SP_MOONOF[name] && ![...go.options].some(o => o.value === name)) {
    let gr = go.querySelector('optgroup[label="Moons"]'); if (!gr) { gr = document.createElement('optgroup'); gr.label = 'Moons'; go.appendChild(gr); }
    const o = document.createElement('option'); o.value = name; o.textContent = `${name} (${SP_MOONOF[name].pl})`; gr.appendChild(o);
  }
  go.value = name;
}
// Toward the sunlit side of a body's equator plane (so Saturn's rings arrive lit, not edge-dark).
function spLitPole(name, sun) {
  if (spIsCraft(name)) return SP_PZ;
  const p = spFrame(name, SP.t).pole;
  return spDot(p, sun) >= 0 ? p : p.map(v => -v);
}
// The planner's own clock (its UTC offset), not this computer's.
const spFmt = () => new Date(+currentDate() + S.tz * 3600e3).toLocaleString([], { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
// The point the camera looks at: the focused body, sliding to the Sun as you pull back.
function spTarget() {
  if (SP.anim && SP.anim.fly) return SP.anim.T;
  const P = spPos(SP.focus, SP.t), s = spBlend(SP.d), o = SP.off || [0, 0, 0];
  return P.map((v, i) => v * (1 - s) + o[i]);      // off: where zooming at the cursor has moved the centre
}

function spLoop() {
  if (!SP.on) return;
  const now = performance.now(), k = +currentDate();
  let dirty = false;
  if (k !== SP.timeKey) { SP.timeKey = k; SP.t = A.MakeTime(currentDate()); spSyncYear(); spEarthMonth(); dirty = true; }
  const a = SP.anim;
  if (a) {
    const u = clamp((now - a.t0) / a.dur, 0, 1), e = spEase(u);
    if (a.lift) { SP.d = Math.exp(Math.log(a.d0) + (Math.log(a.d1) - Math.log(a.d0)) * e); if (a.lat1 !== undefined) SP.lat = a.lat0 + (a.lat1 - a.lat0) * spEase(clamp(u * 1.4 - 0.4, 0, 1)); }
    if (a.land) {
      SP.d = Math.exp(Math.log(a.d0) + (Math.log(a.d1) - Math.log(a.d0)) * e);
      SP.lon = a.lon0 + (a.lon1 - a.lon0) * e; SP.lat = a.lat0 + (a.lat1 - a.lat0) * e;
    }
    if (a.fly) {
      const P1 = spPos(a.fly, SP.t);
      a.T = a.T0.map((v, i) => v + (P1[i] - v) * e);
      SP.d = Math.max(Math.exp(Math.log(a.d0) + (Math.log(a.d1) - Math.log(a.d0)) * e), 0.9 * a.hop * Math.sin(Math.PI * u));
      SP.lon = a.lon0 + (a.lon1 - a.lon0) * e; SP.lat = a.lat0 + (a.lat1 - a.lat0) * e;
    }
    if (u >= 1) {
      SP.anim = null;
      if (a.fly) { SP.focus = a.fly; SP.d = a.d1; SP.off = [0, 0, 0]; }
      if (a.land) { exitSpace(); return; }
      spDraw(true);
    } else spDraw(false);
  } else if (dirty) spDraw(!SP.play);
  requestAnimationFrame(spLoop);
}

// ---- the year slider and play
function spSyncYear() {
  const d = new Date(S.date + 'T12:00:00Z'), y0 = Date.UTC(d.getUTCFullYear(), 0, 1);
  const el = document.getElementById('spDay'); if (!el) return;
  el.max = (Date.UTC(d.getUTCFullYear() + 1, 0, 1) - y0) / 864e5 - 1;
  el.value = Math.round((+d - 12 * 3600e3 - y0) / 864e5);
  document.getElementById('spDate').textContent = spFmt();
}
function spSetDay(n) {
  const y = +S.date.slice(0, 4), d = new Date(Date.UTC(y, 0, 1) + n * 864e5);
  S.date = d.toISOString().slice(0, 10); needNight = true; syncInputs(); save(); requestRender();
}
function spTogglePlay() { SP.play ? spStopPlay() : spStartPlay(); }
function spStartPlay() {
  document.getElementById('spPlay').textContent = '❚❚';
  SP.play = setInterval(() => {
    const el = document.getElementById('spDay'); let n = +el.value + 1;
    if (n > +el.max) { const y = +S.date.slice(0, 4) + 1; S.date = y + '-01-01'; needNight = true; syncInputs(); save(); requestRender(); return; }
    spSetDay(n);
  }, 60);
}
function spStopPlay() { clearInterval(SP.play); SP.play = 0; const b = document.getElementById('spPlay'); if (b) b.textContent = '▶'; if (SP.on) spDraw(true); }

// Each planet's orbit, sampled over one period around now (redone as the date moves on), and the Moon's around Earth.
function spOrbit(name) {
  const P = SP_BODIES[name].P, now = +currentDate(), key = Math.floor(now / 864e5 / Math.max(5, P / 60));
  const o = SP.orbits[name];
  if (o && o.key === key) return o.pts;
  const N = 240, pts = [];
  for (let k = 0; k <= N; k++) pts.push(spPos(name, A.MakeTime(new Date(now + (k / N - 0.5) * P * 864e5))));
  SP.orbits[name] = { key, pts };
  return pts;
}
// A planet's moons: positions now (km from the planet, EQJ) and each one's orbit over one period, cached per day.
const SP_PMOONS = ['Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'];
function spPlanetMoons(pl, t) { try { return moonsOf(pl, { time: t }); } catch (e) { return []; } }
function spPlanetMoonPaths(pl) {
  const now = +currentDate(), key = pl + Math.floor(now / 864e5), o = SP.orbits['m' + pl];
  if (o && o.key === key) return o.paths;
  const paths = {};
  for (const mo of spPlanetMoons(pl, A.MakeTime(new Date(now)))) {
    const P = EX_PERIOD[mo.name] || 10, pts = [];
    for (let k = 0; k <= 120; k++) {
      const m = spPlanetMoons(pl, A.MakeTime(new Date(now + (k / 120 - 0.5) * P * 864e5))).find(x => x.name === mo.name);
      if (m) pts.push(m.rel);
    }
    paths[mo.name] = pts;
  }
  SP.orbits['m' + pl] = { key, paths };
  return paths;
}
// Every other known moon (JPL's mean elements for ~440 small and irregular moons, phased to JPL Horizons at 2027-01-12).
let SP_ALLM = null;
fetch('assets/moons_all.json').then(r => r.json()).then(d => { SP_ALLM = d; if (SP.on) spDraw(true); }).catch(() => {});
function spElemState(r, t) {      // -> {X, Y, pole, node, w, M} of one row at time t (days from J2000)
  const [pl, nm, a, e, w0, M0, inc, n0, P, Pap, Pnd, ra, dec, R, id, c0 = 0] = r;
  const p = [Math.cos(dec * D2R) * Math.cos(ra * D2R), Math.cos(dec * D2R) * Math.sin(ra * D2R), Math.sin(dec * D2R)];
  const X = norm(cross([0, 0, 1], p)), Y = cross(p, X);
  return { p, X, Y, a, e, inc: inc * D2R, M: (M0 + c0 + 360 * t / P) * D2R,
    w: (w0 + (Pap ? 360 * t / (Pap * 365.25) : 0)) * D2R, node: (n0 - (Pnd ? 360 * t / (Pnd * 365.25) : 0)) * D2R };
}
function spElemPos(S, M) {
  const E = kepler(((M % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), S.e);
  const nu = 2 * Math.atan2(Math.sqrt(1 + S.e) * Math.sin(E / 2), Math.sqrt(1 - S.e) * Math.cos(E / 2));
  const r = S.a * (1 - S.e * Math.cos(E)), u = S.w + nu, ci = Math.cos(S.inc), si = Math.sin(S.inc);
  const px = r * (Math.cos(S.node) * Math.cos(u) - Math.sin(S.node) * Math.sin(u) * ci);
  const py = r * (Math.sin(S.node) * Math.cos(u) + Math.cos(S.node) * Math.sin(u) * ci), pz = r * Math.sin(u) * si;
  return [0, 1, 2].map(i => px * S.X[i] + py * S.Y[i] + pz * S.p[i]);
}
function spSmallMoons(pl, t) {
  if (!SP_ALLM || SP.showMinor === false) return [];
  const day = t.tt, key = pl + Math.floor(day), cache = SP.orbits['s' + pl] || (SP.orbits['s' + pl] = {});
  const out = [];
  for (const r of SP_ALLM) {
    if (r[0] !== pl) continue;
    const S = spElemState(r, day);
    if (cache.key !== key) {                               // the whole orbit, redone once a day
      (cache.paths || (cache.paths = {}))[r[1]] = Array.from({ length: 97 }, (_, k) => spElemPos(S, k / 96 * 2 * Math.PI));
    }
    out.push({ name: r[1], rel: spElemPos(S, S.M), R: r[13], est: !r[13], retro: r[6] > 90, a: r[2], path: () => cache.paths[r[1]] });
  }
  cache.key = key;
  return out;
}
function spMoonOrbit() {
  const now = +currentDate(), key = Math.floor(now / 864e5), o = SP.orbits.Moon;
  if (o && o.key === key) return o.pts;
  const pts = [];
  for (let k = 0; k <= 160; k++) { const m = A.GeoMoon(A.MakeTime(new Date(now + (k / 160 - 0.5) * 27.32 * 864e5))); pts.push([m.x * AU_KM, m.y * AU_KM, m.z * AU_KM]); }
  SP.orbits.Moon = { key, pts };
  return pts;
}

function spHit(x, y) {
  let best = null;
  for (const h of SP.hits) { const dd = Math.hypot(x - h.x, y - h.y); if (dd < Math.max(h.r, 9) && (!best || h.z < best.z)) best = h; }
  return best;
}

// A lit globe ray-traced in true perspective (Earth with city lights, the Moon, any planet when no better renderer applies).
const spCanv = document.createElement('canvas');
function spGlobe(c, cam, name, P, R, w, h, full) {
  const { C, f, fwd, Rv, Uv, cx, cy } = cam, Q = spSub(P, C), q2 = spDot(Q, Q), dist = Math.sqrt(q2);
  if (dist <= R * 1.0001) return;
  const z = spDot(Q, fwd); if (z <= 0 && q2 > R * R * 4) return;
  const tex = SP.tex[name] || PTEX[name] || (SP_MOONOF[name] ? spMoonTex(name) : null), night = name === 'Earth' ? SP.tex.EarthNight : null;
  const Fr = spFrame(name, SP.t), sun = norm(spSub([0, 0, 0], P));
  // Screen box around the disc (the whole screen when we're close).
  const ang = Math.asin(R / dist), rp = f * Math.tan(ang) * 1.15, sx = cx + spDot(Q, Rv) / z * f, sy = cy - spDot(Q, Uv) / z * f;
  let x0 = Math.floor(sx - rp), y0 = Math.floor(sy - rp), x1 = Math.ceil(sx + rp), y1 = Math.ceil(sy + rp);
  if (ang > 0.25 || z <= 0) { x0 = 0; y0 = 0; x1 = w; y1 = h; }
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(w, x1); y1 = Math.min(h, y1);
  if (x1 <= x0 || y1 <= y0) return;
  const k = Math.min(full ? Math.min(DPR(), 1.5) : 0.4, (full ? 1400 : 420) / Math.max(x1 - x0, y1 - y0));
  const nw = Math.max(1, Math.round((x1 - x0) * k)), nh = Math.max(1, Math.round((y1 - y0) * k));
  spCanv.width = nw; spCanv.height = nh;
  const g = spCanv.getContext('2d'), img = g.createImageData(nw, nh), d = img.data;
  const T = tex && tex.data, TW = tex && tex.w, TH = tex && tex.h, N = night && night.data;
  const col = SP_BODIES[name] ? SP_BODIES[name].col : '#999', cr = parseInt(col.slice(1, 3), 16), cgc = parseInt(col.slice(3, 5), 16), cb = parseInt(col.slice(5, 7), 16);
  const pxw = 1 / (k * f);                                 // angular size of one buffer pixel
  // How much moonlight falls on Earth's night side (the Moon's phase as seen from Earth).
  const moonAmb = name === 'Earth' ? 0.012 + 0.05 * A.Illumination('Moon', SP.t).phase_fraction : 0;
  for (let j = 0; j < nh; j++) {
    const py = y0 + (j + 0.5) / k;
    for (let i = 0; i < nw; i++) {
      const px = x0 + (i + 0.5) / k, a = (px - cx) / f, b = -(py - cy) / f;
      let Dx = fwd[0] + Rv[0] * a + Uv[0] * b, Dy = fwd[1] + Rv[1] * a + Uv[1] * b, Dz = fwd[2] + Rv[2] * a + Uv[2] * b;
      const L = Math.hypot(Dx, Dy, Dz); Dx /= L; Dy /= L; Dz /= L;
      const bb = Dx * Q[0] + Dy * Q[1] + Dz * Q[2]; if (bb <= 0) continue;
      const perp2 = q2 - bb * bb, cov = clamp((R - Math.sqrt(Math.max(0, perp2))) / (pxw * bb) + 0.5, 0, 1);
      if (cov <= 0) continue;
      const tt = bb - Math.sqrt(Math.max(0, R * R - perp2));
      const nx = (Dx * tt - Q[0]) / R, ny = (Dy * tt - Q[1]) / R, nz = (Dz * tt - Q[2]) / R;
      const bx = nx * Fr.X[0] + ny * Fr.X[1] + nz * Fr.X[2], by = nx * Fr.Y[0] + ny * Fr.Y[1] + nz * Fr.Y[2], bz = nx * Fr.pole[0] + ny * Fr.pole[1] + nz * Fr.pole[2];
      const mu = nx * sun[0] + ny * sun[1] + nz * sun[2], mu0 = -(nx * Dx + ny * Dy + nz * Dz);
      let r = cr, gg = cgc, bl = cb;
      const u = Math.atan2(by, bx) / (2 * Math.PI) + 0.5, v = 0.5 - Math.asin(clamp(bz, -1, 1)) / Math.PI;
      if (T) {
        // Bilinear, so the 5400 px map stays smooth up close.
        const fx = u * TW - 0.5, fy = clamp(v * TH - 0.5, 0, TH - 1.001), ix = Math.floor(fx), iy = Math.floor(fy), ax = fx - ix, ay = fy - iy;
        const x0 = (ix + TW) % TW, x1 = (ix + 1) % TW, r0 = iy * TW, r1 = (iy + 1) * TW;
        const a00 = (r0 + x0) * 4, a10 = (r0 + x1) * 4, a01 = (r1 + x0) * 4, a11 = (r1 + x1) * 4;
        const w00 = (1 - ax) * (1 - ay), w10 = ax * (1 - ay), w01 = (1 - ax) * ay, w11 = ax * ay;
        r = T[a00] * w00 + T[a10] * w10 + T[a01] * w01 + T[a11] * w11;
        gg = T[a00 + 1] * w00 + T[a10 + 1] * w10 + T[a01 + 1] * w01 + T[a11 + 1] * w11;
        bl = T[a00 + 2] * w00 + T[a10 + 2] * w10 + T[a01 + 2] * w01 + T[a11 + 2] * w11;
      }
      const nt = clamp(-mu * 6, 0, 1);
      let lr = 0, lg = 0, lb = 0, lightsDone = false;
      if (name === 'Earth' && full !== 'fast') {
        // Satellite tiles where a map pixel would be bigger than a screen pixel (at the zoom that matches it).
        const lat = Math.asin(clamp(bz, -1, 1)), cl = Math.max(Math.cos(lat), 0.05);
        const gkm = tt * pxw / Math.max(mu0, 0.2);
        let z = Math.floor(Math.log2(156.543 * cl / gkm));
        // Night side: NASA's city lights, tiled to zoom 8 (about 600 m a pixel), smoothed past that.
        if (nt > 0.02 && z >= 3 && Math.abs(lat) < 1.48) {
          const lon = Math.atan2(by, bx), mx = (lon / (2 * Math.PI) + 0.5), my = (1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2;
          for (let zz = Math.min(z, 8); zz >= 3; zz--) {
            const n2 = 1 << zz, X = mx * n2, Y = my * n2, tx = Math.min(n2 - 1, Math.floor(X)), ty = clamp(Math.floor(Y), 0, n2 - 1);
            const tl = spTileGet(zz, tx, ty, 'n');
            if (tl) { spTileSample(tl, X - tx, Y - ty, SP_TS); lr = SP_TS[0]; lg = SP_TS[1]; lb = SP_TS[2]; lightsDone = true; SP_TILES.usedN = true; break; }
          }
        }
        if (nt > 0.98) z = 0;                                 // deep night: no daylight imagery needed
        if (z >= 6 && Math.abs(lat) < 1.48) {
          z = Math.min(z, 15);
          const lon = Math.atan2(by, bx), mx = (lon / (2 * Math.PI) + 0.5), my = (1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2;
          for (let zz = z; zz >= 6; zz--) {
            const n2 = 1 << zz, X = mx * n2, Y = my * n2, tx = Math.min(n2 - 1, Math.floor(X)), ty = clamp(Math.floor(Y), 0, n2 - 1);
            const tl = spTileGet(zz, tx, ty);
            if (tl) {
              const o2 = ((Math.min(255, Math.floor((Y - ty) * 256)) << 8) + Math.min(255, Math.floor((X - tx) * 256))) * 4;
              // Esri's imagery is brighter than Blue Marble: bring it down a touch so the two meet softly.
              r = tl.data[o2] * 0.82; gg = tl.data[o2 + 1] * 0.84; bl = tl.data[o2 + 2] * 0.88; SP_TILES.used = true; break;
            }
          }
        }
      }
      // Daylight: soft terminator, a little limb darkening; Earth gets a twilight band and its city lights at night.
      const day = clamp(mu * 4 + 0.15, 0, 1) * (name === 'Moon' ? Math.pow(Math.max(mu, 0), 0.45) / Math.max(0.35, Math.pow(Math.max(mu0, 0.01), 0.15)) * 0.9 + 0.1 * clamp(mu * 6, 0, 1) : Math.max(N ? 0 : 0.15, Math.pow(Math.max(mu, 0), 0.7)));
      const dayL = day + 0.55 * (S.night ?? 0.08) * (1 - Math.min(1, day));   // the night side, lifted by the slider
      let R2 = r * dayL * 1.05, G2 = gg * dayL * 1.05, B2 = bl * dayL * 1.05;
      if (N) {
        // The land by moonlight: a dim, blue-shifted copy of the day map, brighter when the Moon is full.
        const amb = nt * moonAmb * (lightsDone ? 0.35 : 1); R2 += r * amb * 0.75; G2 += gg * amb * 0.9; B2 += bl * amb * 1.25;
        if (!lightsDone) {
          const fx = u * night.w - 0.5, fy = clamp(v * night.h - 0.5, 0, night.h - 1.001), ix = Math.floor(fx), iy = Math.floor(fy), ax = fx - ix, ay = fy - iy;
          const x0 = (ix + night.w) % night.w, x1 = (ix + 1) % night.w, a = (iy * night.w + x0) * 4, b2 = (iy * night.w + x1) * 4, c2 = a + night.w * 4, d2 = b2 + night.w * 4;
          const w00 = (1 - ax) * (1 - ay), w10 = ax * (1 - ay), w01 = (1 - ax) * ay, w11 = ax * ay;
          lr = N[a] * w00 + N[b2] * w10 + N[c2] * w01 + N[d2] * w11; lg = N[a + 1] * w00 + N[b2 + 1] * w10 + N[c2 + 1] * w01 + N[d2 + 1] * w11; lb = N[a + 2] * w00 + N[b2 + 2] * w10 + N[c2 + 2] * w01 + N[d2 + 2] * w11;
        }
        // City lights: sodium-warm, with a gentle lift to the dim outskirts.
        // NASA's tiles carry a dim blue land base of their own: press the darkest values down so it stays in the shadows.
        const lv = Math.max(lr, lg, lb) / 255, lift = lv > 0.01 ? Math.pow(lv, 0.8) / lv * 1.25 * (lightsDone && lv < 0.5 ? Math.pow(lv / 0.5, 1.6) : 1) : 0;
        R2 += lr * nt * lift * 1.08; G2 += lg * nt * lift * 0.96; B2 += lb * nt * lift * 0.8;
        // Airglow: a thin green-blue line hugging the night-side limb.
        const ag = nt * Math.pow(1 - Math.max(mu0, 0), 10) * 0.6; R2 += 25 * ag; G2 += 70 * ag; B2 += 75 * ag;
        const tw = Math.max(0, 1 - Math.abs(mu) * 9) * 0.35;   // a warm twilight line
        R2 += 90 * tw; G2 += 45 * tw; B2 += 25 * tw;
        const rim = 0.6 * Math.pow(1 - Math.max(mu0, 0), 4) * clamp(mu * 3 + 0.4, 0, 1);   // the atmosphere at the limb
        R2 = R2 * (1 - rim * 0.5) + 110 * rim; G2 = G2 * (1 - rim * 0.5) + 160 * rim; B2 = B2 * (1 - rim * 0.5) + 255 * rim;
      }
      const o = (j * nw + i) * 4;
      d[o] = R2; d[o + 1] = G2; d[o + 2] = B2; d[o + 3] = 255 * cov;
    }
  }
  g.putImageData(img, 0, 0);
  if (name === 'Earth') spTilesFetch();
  c.imageSmoothingEnabled = true; c.drawImage(spCanv, x0, y0, x1 - x0, y1 - y0);
  if (name === 'Earth' && z > 0) {                         // thin blue haze past the limb
    const rr = f * Math.tan(ang), gr = c.createRadialGradient(sx, sy, rr * 0.98, sx, sy, rr * 1.06);
    gr.addColorStop(0, 'rgba(110,170,255,0.22)'); gr.addColorStop(1, 'rgba(110,170,255,0)');
    c.fillStyle = gr; c.beginPath(); c.arc(sx, sy, rr * 1.06, 0, 6.2832); c.fill();
  }
}

function spDraw(full) {
  SP.m3dPos = null; if (!SP.m3dQ) { SP.m3dQ = true; queueMicrotask(spCraft3DSync); }   // the craft's 3D model goes where this frame puts it
  if (!SP.on) return;
  const cv = document.getElementById('spCan'), wrap = document.getElementById('skyWrap'), w = wrap.clientWidth, h = wrap.clientHeight;
  const dp = DPR();
  if (cv.width !== Math.round(w * dp) || cv.height !== Math.round(h * dp)) { cv.width = Math.round(w * dp); cv.height = Math.round(h * dp); }
  const c = cv.getContext('2d'); c.setTransform(dp, 0, 0, dp, 0, 0);
  c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
  SP.t = SP.t || A.MakeTime(currentDate());
  SP_TILES.tick = (SP_TILES.tick || 0) + 1; SP_TILES.used = false; SP_TILES.usedN = false;
  const Tg = spTarget(), back = spDir(SP.lon, SP.lat), C = spAdd(Tg, back, SP.d), fwd = back.map(v => -v);
  const Uv = norm(spSub(SP_PZ, fwd.map(v => v * spDot(SP_PZ, fwd)))), Rv = cross(fwd, Uv);
  const f = h / 2 / Math.tan(25 * D2R), cx = w / 2, cy = h / 2, cam = { C, f, fwd, Rv, Uv, cx, cy };
  const proj = X => { const q = spSub(X, C), z = spDot(q, fwd); return z <= 0 ? null : [cx + spDot(q, Rv) / z * f, cy - spDot(q, Uv) / z * f, z]; };

  // Stars.
  for (const s of CAT.stars) {
    if (s.mag > 5.8) continue;
    const z = spDot(s.v, fwd); if (z <= 0.15) continue;
    const x = cx + spDot(s.v, Rv) / z * f, y = cy - spDot(s.v, Uv) / z * f;
    if (x < 0 || y < 0 || x > w || y > h) continue;
    const r = clamp(1.5 - 0.22 * s.mag, 0.4, 1.9), a = clamp(1 - s.mag * 0.14, 0.2, 0.95);
    c.fillStyle = `rgba(${s.col[0]},${s.col[1]},${s.col[2]},${a})`; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill();
  }

  // Orbits: the planets' fade in as you pull back; the Moon's shows around Earth.
  const sb = Math.log(SP.d), oa = clamp((sb - Math.log(3e6)) / (Math.log(6e7) - Math.log(3e6)), 0, 1);
  const line = (pts, off, col) => {
    c.strokeStyle = col; c.lineWidth = 1; c.beginPath(); let pen = false;
    for (const p of pts) {
      const s = proj(off ? spAdd(off, p) : p);
      if (s && s[2] > SP.d * 0.02) { pen ? c.lineTo(s[0], s[1]) : c.moveTo(s[0], s[1]); pen = true; } else pen = false;
    }
    c.stroke();
  };
  if (oa > 0) for (const n of SP_PLANETS) line(spOrbit(n), null, n === 'Earth' ? `rgba(120,170,255,${0.55 * oa})` : `rgba(150,160,190,${0.35 * oa})`);
  if (oa > 0) { c.setLineDash([4, 5]); line(spOrbit('Pluto'), null, `rgba(190,170,150,${0.3 * oa})`); c.setLineDash([]); }
  if (SP.showCraft !== false) for (const n of SP_CRAFT) { const tr = spCraftTrail(n, SP.t); if (tr.length > 1) line(tr, null, 'rgba(111,224,196,0.35)'); }
  const PE = spPos('Earth', SP.t), ma = 1 - clamp((sb - Math.log(5e6)) / (Math.log(4e7) - Math.log(5e6)), 0, 1);
  if (ma > 0 && SP.d > 2e4) line(spMoonOrbit(), PE, `rgba(200,200,210,${0.35 * ma})`);
  // Other planets' moons appear once you're close enough for their orbits to open up on screen.
  const moonItems = [];
  // Close to one of these moons: only its own orbit, and only the named moons' labels, so the view stays clear.
  const atMoon = SP_MOONOF[SP.focus] && SP.d < SP_BODIES[SP.focus].R * 300 ? SP.focus : null;
  for (const pl of SP_PMOONS) {
    const PP = spPos(pl, SP.t), dpl = spLen(spSub(PP, C)); if (dpl > 4e8) continue;
    const mos = spPlanetMoons(pl, SP.t); if (!mos.length) continue;
    const paths = spPlanetMoonPaths(pl);
    for (const mo of mos) {
      const a = spLen(mo.rel), px = f * a / dpl, fade = clamp((px - 10) / 30, 0, 1);
      if (fade <= 0) continue;
      if (paths[mo.name] && (!atMoon || atMoon === mo.name)) line(paths[mo.name], PP, `rgba(140,170,220,${0.4 * fade})`);
      const Pm = spAdd(PP, mo.rel);
      spMoonReg(mo.name, pl, mo.R, false);
      moonItems.push({ n: mo.name, P: Pm, dist: spLen(spSub(Pm, C)), moon: { R: mo.R, pl, fade } });
    }
    // The small and far-out ones, fainter, each fading in once its own orbit opens up.
    for (const mo of spSmallMoons(pl, SP.t)) {
      const px = f * mo.a / dpl, fade = clamp((px - 25) / 60, 0, 1);
      if (fade <= 0) continue;
      if (!atMoon || atMoon === mo.name) line(mo.path(), PP, mo.retro ? `rgba(200,160,140,${0.16 * fade})` : `rgba(140,170,220,${0.2 * fade})`);
      const Pm = spAdd(PP, mo.rel);
      spMoonReg(mo.name, pl, mo.R, true);
      moonItems.push({ n: mo.name, P: Pm, dist: spLen(spSub(Pm, C)), moon: { R: mo.R || 2, pl, fade, small: true, est: mo.est, retro: mo.retro, label: !atMoon && px > 160 && (mo.R >= 15 || px > 500) } });
    }
  }

  // Bodies, far to near. Each gets its real size; tiny ones get a dot and a label so you can find and click them.
  SP.hits = [];
  const items = [...SP_NAMED(), ...(SP.showCraft !== false ? SP_CRAFT : [])].map(n => { const P = spPos(n, SP.t); return P && { n, P, dist: spLen(spSub(P, C)) }; }).filter(Boolean)
    .concat(moonItems).sort((a, b) => b.dist - a.dist);
  const labels = [], discs = [];
  for (const it of items) {
    const { n, P, dist } = it, s = proj(P), B = SP_BODIES[n];
    if (it.moon) {                                      // a planet's moon: a small lit sphere with its name
      const M = it.moon, rTrue = f * Math.tan(Math.asin(Math.min(1, M.R / dist)));
      if (!s || rTrue >= 14) {                          // close: a lit globe, in true perspective
        spGlobe(c, cam, n, P, M.R, w, h, full);
        if (!s) continue;
      }
      const rp = Math.max(M.small ? 1.4 : 2, rTrue), sd = norm(spSub([0, 0, 0], P));
      const sx = spDot(sd, Rv), sy = -spDot(sd, Uv), sl = Math.hypot(sx, sy) || 1, lit = 0.5 + 0.5 * clamp(-spDot(sd, fwd), -1, 1);
      // In the planet's shadow? (behind it from the Sun, within its radius of the shadow line)
      const PP = spPos(M.pl, SP.t), rel = spSub(P, PP), ts = spDot(rel, sd), dark = ts < 0 && spLen(spSub(rel, sd.map(v => v * ts))) < SP_BODIES[M.pl].R;
      const g = c.createRadialGradient(s[0] + sx / sl * rp * 0.45, s[1] + sy / sl * rp * 0.45, rp * 0.1, s[0], s[1], rp * 1.05);
      g.addColorStop(0, dark ? '#2a2622' : '#f2ece0'); g.addColorStop(0.7, dark ? '#1a1816' : '#a49c90'); g.addColorStop(1, dark ? '#0d0c0b' : '#3a3632');
      if (rTrue < 14) { c.globalAlpha = M.fade; c.fillStyle = g; c.beginPath(); c.arc(s[0], s[1], rp, 0, 6.2832); c.fill(); c.globalAlpha = 1; }
      if (rp >= 2.5) discs.push([s[0], s[1], rp, s[2]]);
      const km = Math.round(spLen(rel)).toLocaleString();
      SP.hits.push({ name: n, P, pl: M.pl, x: s[0], y: s[1], r: Math.max(rp, 6), z: s[2], lz: s[2], html: `<b>${n}</b><br>Moon of ${M.pl} · ${M.est ? 'a few km across' : Math.round(M.R * 2).toLocaleString() + ' km across'}<br>${km} km from ${M.pl}${M.retro ? '<br>orbits backwards (a captured moon)' : ''}${dark ? `<br>in ${M.pl}'s shadow now` : ''}${n === SP.focus ? '' : `<br><i>${IS_TOUCH ? 'tap' : 'click'} to fly there and orbit it</i>`}` });
      if (M.fade > 0.3 && (!M.small || M.label)) labels.push([s[0] + rp + 4, s[1] - 3, n, `rgba(225,230,240,${0.85 * M.fade})`, s[0], s[1], s[2]]);
      continue;
    }
    if (B.craft) {                                      // a spacecraft: a small diamond, its name and what it is
      if (!s) continue;
      const big = n === SP.focus && SP_MODELS[n] && s[2] > 0;   // the one flown to: its 3D model, sitting on its path
      if (big) SP.m3dPos = [s[0], s[1], n];
      if (!big || !SP.m3dShown) c.fillStyle = B.col; if (!big || !SP.m3dShown) { c.beginPath(); c.moveTo(s[0], s[1] - 4); c.lineTo(s[0] + 4, s[1]); c.lineTo(s[0], s[1] + 4); c.lineTo(s[0] - 4, s[1]); c.closePath(); c.fill(); }
      const au = spLen(P) / AU_KM, lh = spLen(spSub(P, PE)) / 299792.458 / 3600, info = SP.craft[n].info;
      SP.hits.push({ name: n, x: s[0], y: s[1], r: big && SP.m3dShown ? Math.max(7, SP.m3dSize * 0.4) : 7, z: s[2], lz: s[2], html: `<b>${n}</b><br>${esc(info)}<br>${au.toFixed(au < 2 ? 3 : 1)} AU from the Sun · ` +
        (lh < 0.05 ? `${Math.round(spLen(spSub(P, PE))).toLocaleString()} km from Earth` : `its signal takes ${lh < 2 ? Math.round(lh * 60) + ' min' : lh.toFixed(1) + ' h'} to reach Earth`) + `<br><i>${IS_TOUCH ? 'tap' : 'click'} to fly there and see ${n === 'James Webb' ? 'its newest picture' : SP_MODELS[n] ? 'its 3D model' : 'it'}</i>` });
      labels.push([s[0] + (big && SP.m3dShown ? SP.m3dSize * 0.42 : 7), s[1] - 4, n, 'rgba(140,235,210,0.9)', s[0], s[1], s[2], true]);
      continue;
    }
    if (!s) { if (dist < B.R * 40 && n !== 'Sun') spGlobe(c, cam, n, P, B.R, w, h, full); continue; }
    const rp = f * Math.tan(Math.asin(Math.min(1, B.R / dist)));
    if (n === 'Moon' && ma <= 0.02 && rp < 2) continue;
    if (n === 'Sun') {
      const glow = Math.max(rp * 3.5, 26), g = c.createRadialGradient(s[0], s[1], rp * 0.9, s[0], s[1], glow);
      g.addColorStop(0, 'rgba(255,220,150,0.55)'); g.addColorStop(0.3, 'rgba(255,180,90,0.16)'); g.addColorStop(1, 'rgba(255,160,60,0)');
      c.fillStyle = g; c.beginPath(); c.arc(s[0], s[1], glow, 0, 6.2832); c.fill();
      const rr = Math.max(rp, 3.5), g2 = c.createRadialGradient(s[0], s[1], 0, s[0], s[1], rr);
      g2.addColorStop(0, '#fffbe8'); g2.addColorStop(0.75, '#ffe7a8'); g2.addColorStop(1, '#ffb75a');
      c.fillStyle = g2; c.beginPath(); c.arc(s[0], s[1], rr, 0, 6.2832); c.fill();
    } else if (rp >= 2.5) {
      const pi = PLANET_INFO[n];
      if (pi && PTEX[n]) {
        // The planner's own planet renderer: oblate, Cassini maps, Saturn's rings.
        const v = norm(spSub(P, C)), Ue = norm(spSub(Uv, v.map(x => x * spDot(Uv, v)))), Re = cross(v, Ue);
        drawPlanetDisc(c, [s[0], s[1]], n, f * pi.R / s[2], null, null, { time: SP.t, v, sun: norm(spSub([0, 0, 0], P)) }, [], { Re, Ue, maxN: full ? 1100 : 320 });
      } else spGlobe(c, cam, n, P, B.R, w, h, full);
    } else {
      c.fillStyle = B.col; c.beginPath(); c.arc(s[0], s[1], n === 'Moon' ? 2 : 3, 0, 6.2832); c.fill();
    }
    if (n === 'Earth' && rp > 12) {                     // your spot
      const H = spHome(SP.t), G = spAdd(P, H, B.R * 1.002), sp = proj(G);
      if (sp && spDot(H, spSub(C, G)) > 0) {
        c.strokeStyle = '#ff4d4d'; c.fillStyle = '#ff4d4d'; c.lineWidth = 2;
        c.beginPath(); c.arc(sp[0], sp[1], 4, 0, 6.2832); c.fill();
        c.beginPath(); c.arc(sp[0], sp[1], 9, 0, 6.2832); c.stroke();
        labels.push([sp[0] + 12, sp[1] + 4, 'You', '#ffb3b3']);
      }
    }
    if (n === 'Mars' && rp > 14) {                      // the rovers' flags
      spRoversLoad();
      for (const r of SP_ROVERS) {
        const H = spRoverDir(r, SP.t), G = spAdd(P, H, B.R * 1.002), sp = proj(G);
        if (!sp || spDot(H, spSub(C, G)) <= 0) continue;
        c.strokeStyle = '#e8ecf4'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(sp[0], sp[1]); c.lineTo(sp[0], sp[1] - 18); c.stroke();
        c.fillStyle = r.col; c.beginPath(); c.moveTo(sp[0], sp[1] - 18); c.lineTo(sp[0] + 11, sp[1] - 14); c.lineTo(sp[0], sp[1] - 10); c.fill();
        c.fillStyle = '#fff'; c.beginPath(); c.arc(sp[0], sp[1], 2, 0, 6.2832); c.fill();
        labels.push([sp[0] + 14, sp[1] - 10, r.name, r.col]);
        SP.hits.push({ name: r.name, nofly: true, rover: r.name, x: sp[0] + 4, y: sp[1] - 10, r: 14, z: sp[2] - 1, lz: sp[2],
          html: `<b>${r.name}</b><br>${r.where}<br><i>${IS_TOUCH ? 'tap' : 'click'} for its newest picture</i>` });
      }
    }
    if (n === 'Moon' && S.show.moonSites && rp >= 70) {            // the Moon's seas, craters and landing sites
      const F = spFrame('Moon', SP.t), sun = norm(spSub([0, 0, 0], P));
      const sites = moonSiteLabels(c, rp, (la, lo) => {
        la *= D2R; lo *= D2R;
        const H = [0, 1, 2].map(i => Math.cos(la) * (Math.cos(lo) * F.X[i] + Math.sin(lo) * F.Y[i]) + Math.sin(la) * F.pole[i]);
        const G = spAdd(P, H, B.R), sp = proj(G); if (!sp) return null;
        return [sp[0], sp[1], spDot(H, norm(spSub(C, G))), spDot(H, sun) > 0];
      });
      for (const h of sites) SP.hits.push({ name: h.name, nofly: true, x: h.x, y: h.y, r: 10, z: s[2] - 1, lz: s[2],
        html: `<b>${h.name}</b><br>${MOON_KIND[h.kind]} · ${Math.abs(h.lat).toFixed(1)}°${h.lat >= 0 ? 'N' : 'S'} ${Math.abs(h.lon).toFixed(1)}°${h.lon >= 0 ? 'E' : 'W'}` });
    }
    if (rp >= 2.5) discs.push([s[0], s[1], rp, s[2]]);
    const lit = n === 'Sun' ? '' : `${(spLen(P) / AU_KM).toFixed(2)} AU from the Sun`;
    const fromE = n === 'Earth' || n === 'Sun' ? '' : n === 'Moon' ? `${Math.round(spLen(spSub(P, PE))).toLocaleString()} km from Earth` : `${(spLen(spSub(P, PE)) / AU_KM).toFixed(2)} AU from Earth`;
    SP.hits.push({ name: n, x: s[0], y: s[1], r: Math.max(rp, 6), z: s[2], lz: s[2], html: `<b>${n}</b>${lit ? '<br>' + lit : ''}${fromE ? '<br>' + fromE : ''}<br><i>click to fly there</i>` });
    if (rp < 30) labels.push([s[0] + Math.max(rp, 4) + 5, s[1] - Math.max(rp, 4) * 0.3 - 2, n, 'rgba(225,230,240,0.9)', s[0], s[1], s[2]]);
  }
  c.font = '12px system-ui, sans-serif';
  const covered = (x, y, z) => z !== undefined && discs.some(([dx, dy, dr, dz]) => dz < z * 0.999 && Math.hypot(x - dx, y - dy) < dr);
  SP.hits = SP.hits.filter(hh => !covered(hh.x, hh.y, hh.lz));
  // A spacecraft's name gives way to a planet's when they sit on top of each other (JWST beside Earth).
  const natural = labels.filter(l => !l[7]);
  for (const [x, y, t, col, ox, oy, oz, cr] of labels) {
    if (covered(ox, oy, oz)) continue;
    if (cr && natural.some(l => Math.hypot(l[4] - ox, l[5] - oy) < 16)) continue;
    c.fillStyle = col; c.fillText(t, x, y);
  }

  if (SP_TILES.used || SP_TILES.usedN) {
    c.font = '11px system-ui, sans-serif'; c.fillStyle = 'rgba(200,205,215,0.7)'; c.textAlign = 'right';
    c.fillText([SP_TILES.used ? 'Imagery © Esri, Maxar, Earthstar Geographics' : '', SP_TILES.usedN ? 'Night lights: NASA VIIRS Black Marble' : ''].filter(Boolean).join(' · '), w - 10, h - 72); c.textAlign = 'left';
  }
  // The bar.
  const focus = SP.anim && SP.anim.fly || SP.focus, s = spBlend(SP.d);
  document.getElementById('spName').textContent = s > 0.6 ? 'The solar system' : focus;
  const dk = SP.d - (s < 0.5 && !(SP.anim && SP.anim.fly) ? SP_BODIES[SP.focus].R : 0);
  document.getElementById('spInfo').textContent = (dk < 2e6 ? `${Math.round(dk).toLocaleString()} km out` : `${(dk / AU_KM).toFixed(dk < 1.5e8 ? 3 : 1)} AU out`);
}
