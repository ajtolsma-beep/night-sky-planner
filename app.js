'use strict';
/* Night Sky Planner
   Place a camera on satellite imagery, pick a lens and a time, and see what the frame holds:
   stars, constellations, planets, the Moon (with phase), the Milky Way and the real terrain horizon.
   Astronomy: Astronomy Engine. Stars/constellations: d3-celestial data (J2000).
   Terrain: AWS Terrain Tiles (Terrarium). Imagery: Esri World Imagery. */

const A = window.Astronomy;
const D2R = Math.PI / 180, R2D = 180 / Math.PI, EARTH_R = 6371000;
const $ = id => document.getElementById(id);
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

const SENSORS = {
  ff:    { name: 'Full frame (36 × 24 mm)',      w: 36,   h: 24,   pitch: 5.9 },
  apsc:  { name: 'APS-C (23.5 × 15.6 mm)',       w: 23.5, h: 15.6, pitch: 3.9 },
  canon: { name: 'APS-C Canon (22.3 × 14.9 mm)', w: 22.3, h: 14.9, pitch: 3.2 },
  mft:   { name: 'Micro Four Thirds (17.3 × 13)', w: 17.3, h: 13,  pitch: 3.3 },
  gfx:   { name: 'Medium format (43.8 × 32.9)',  w: 43.8, h: 32.9, pitch: 3.8 },
  one:   { name: '1-inch (13.2 × 8.8 mm)',       w: 13.2, h: 8.8,  pitch: 2.4 },
};
const LENS_PRESETS = [14, 18, 55, 150, 300, 450, 600];
const PLANETS = [
  ['Mercury', '#d9c7a8'], ['Venus', '#fff6dc'], ['Mars', '#ff9a6a'], ['Jupiter', '#f3dcb8'],
  ['Saturn', '#efd9a0'], ['Uranus', '#a8e3ea'], ['Neptune', '#8fb0ff'],
];

function todayISO() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// ---------------------------------------------------------------- state
const S = {
  lat: 36.0596, lon: -112.1093, eye: 1.6, groundElev: null,
  date: todayISO(), tz: -7, minutes: 600,          // minutes after local noon (600 = 22:00)
  zone: '', tzAuto: true,                          // the spot's real time zone (IANA name); tz follows it, daylight saving included
  sensor: 'ff', focal: 24, portrait: false, rot: 0,   // rot: frame rotation, degrees clockwise
  aperture: 2.8, pitch: 5.9,
  az: 180, alt: 15, bortle: 3, look: 'photo', night: 0.08,   // night: planets' dark-side brightness (0-1)
  mode: 'photo',                                   // 'photo': the camera's frame and exposure; 'explore': just the sky
  show: { stars: true, lines: true, mw: true, planets: true, labels: true, grid: true, terrain: true, buildings: false, moonSites: true, dso: true, spots: true },
  horizon: null,                                   // Float32Array(720): terrain altitude (deg) every 0.5° of azimuth
};
(function loadSaved() {
  try {
    const s = JSON.parse(localStorage.getItem('nightsky.state') || '{}');
    for (const k of ['lat', 'lon', 'eye', 'tz', 'zone', 'tzAuto', 'sensor', 'focal', 'portrait', 'rot', 'aperture', 'pitch', 'az', 'alt', 'bortle', 'look', 'night', 'mode']) if (k in s) S[k] = s[k];
    if (s.show) Object.assign(S.show, s.show);
    if (!SENSORS[S.sensor]) S.sensor = 'ff';
  } catch (e) { /* ignore */ }
})();
// A shot can be opened from the address: ?lat=&lon=&date=YYYY-MM-DD&time=HH:MM&tz=&az=&alt=&focal=&portrait=1&bortle=
(function fromAddress() {
  const q = new URLSearchParams(location.search); if (!q.has('lat') && !q.has('date')) return;
  for (const k of ['lat', 'lon', 'tz', 'az', 'alt', 'focal', 'bortle', 'rot']) if (q.has(k) && !isNaN(+q.get(k))) S[k] = +q.get(k);
  if (q.has('tz')) S.tzAuto = false; else S.zone = '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(q.get('date') || '')) S.date = q.get('date');
  const t = /^(\d{1,2}):(\d{2})$/.exec(q.get('time') || '');
  if (t) S.minutes = ((+t[1] * 60 + +t[2] - 720) % 1440 + 1440) % 1440;
  if (q.has('portrait')) S.portrait = q.get('portrait') === '1';
  S.shotFromAddress = true;
})();
applyZone();   // the spot's zone and its offset for the chosen night (runs again whenever the spot or the night changes)
if (!S.shotFromAddress) setMoment(new Date());   // opening the app: right now (a shared link keeps its own moment)
function save() {
  const { lat, lon, eye, tz, zone, tzAuto, sensor, focal, portrait, rot, aperture, pitch, az, alt, bortle, look, show, night, mode } = S;
  localStorage.setItem('nightsky.state', JSON.stringify({ lat, lon, eye, tz, zone, tzAuto, sensor, focal, portrait, rot, aperture, pitch, az, alt, bortle, look, show, night, mode }));
}

// ---------------------------------------------------------------- time
function noonUTCms() {
  const [y, m, d] = S.date.split('-').map(Number);
  return Date.UTC(y, m - 1, d, 12, 0) - S.tz * 3600000;
}
const currentDate = () => new Date(noonUTCms() + S.minutes * 60000);
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function localStr(date, withDay) {
  if (!date) return '—';
  const t = new Date(date.getTime() + S.tz * 3600000);
  const hm = String(t.getUTCHours()).padStart(2, '0') + ':' + String(t.getUTCMinutes()).padStart(2, '0');
  return withDay ? `${DAYS[t.getUTCDay()]} ${MONS[t.getUTCMonth()]} ${t.getUTCDate()}, ${hm}` : hm;
}
function tzLabel() {
  const a = Math.abs(S.tz), h = Math.floor(a), m = Math.round((a - h) * 60);
  return `UTC${S.tz >= 0 ? '+' : '−'}${h}${m ? ':' + String(m).padStart(2, '0') : ''}`;
}
// Real time zones: the spot's zone comes from tz-lookup (offline, lib/tz.js); its offset for the night (at 20:00, so
// daylight saving and half-hour zones are right) comes from the browser's own time-zone tables. Without either, the
// offset is estimated from longitude. A UTC offset typed by hand turns this off until the zone button turns it back on.
function zoneOffset(zone, ms) {
  try {
    const p = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
      .formatToParts(new Date(ms)).reduce((o, x) => (o[x.type] = +x.value, o), {});
    return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute) - Math.floor(ms / 60000) * 60000) / 900000) / 4;
  } catch (e) { return null; }
}
function zoneFor(lat, lon) { try { return typeof tzlookup === 'function' ? tzlookup(lat, lon) : ''; } catch (e) { return ''; } }
function applyZone() {
  if (!S.tzAuto) return;
  if (!S.zone) S.zone = zoneFor(S.lat, S.lon);
  const [y, m, d] = S.date.split('-').map(Number);
  let o = S.zone ? null : Math.round(S.lon / 15);
  if (S.zone) { o = S.tz; for (let k = 0; k < 2; k++) { const v = zoneOffset(S.zone, Date.UTC(y, m - 1, d, 20) - o * 3600000); if (v == null) { o = Math.round(S.lon / 15); break; } o = v; } }
  S.tz = o;
}
// Put the planner on a moment (UTC): the night's date and the clock time, in the spot's zone for that night.
function setMoment(date) {
  for (let k = 0; k < 2; k++) {
    const L = new Date(date.getTime() + S.tz * 3600000), h = L.getUTCHours(), mi = L.getUTCMinutes();
    S.date = new Date(Date.UTC(L.getUTCFullYear(), L.getUTCMonth(), L.getUTCDate() - (h < 12 ? 1 : 0))).toISOString().slice(0, 10);
    S.minutes = ((h * 60 + mi - 720) % 1440 + 1440) % 1440;
    applyZone();
  }
}
function tzNoteHtml() {
  if (!S.tzAuto) return `${tzLabel()}, set by hand. <button type="button" class="tzAuto">Use the spot's time zone</button>`;
  if (!S.zone) return `${tzLabel()}: estimated from longitude.`;
  const [y, m, d] = S.date.split('-').map(Number), base = Date.UTC(y, m - 1, d, 12) - S.tz * 3600000;
  const jan = zoneOffset(S.zone, Date.UTC(y, 0, 15)), jul = zoneOffset(S.zone, Date.UTC(y, 6, 15));
  const dst = jan !== jul && S.tz === Math.max(jan, jul);
  const morn = zoneOffset(S.zone, base + 20 * 3600000);   // 08:00 next morning
  return `${tzLabel()} · ${S.zone.replace(/_/g, ' ')}${dst ? ', daylight saving' : ''}. From the camera's spot; type an offset to set it by hand.` +
    (morn != null && morn !== S.tz ? ` Clocks change tonight: times after the change are shown in ${tzLabel()}.` : '');
}
const observer = () => new A.Observer(S.lat, S.lon, (S.groundElev ?? 0) + S.eye);

// ---------------------------------------------------------------- vectors
// ENU = [east, north, up]. Astronomy Engine's HOR frame is x = north, y = west, z = zenith.
const altaz2enu = (alt, az) => { const a = alt * D2R, z = az * D2R; return [Math.cos(a) * Math.sin(z), Math.cos(a) * Math.cos(z), Math.sin(a)]; };
const hor2enu = h => [-h[1], h[0], h[2]];
function enu2altaz(v) { let az = Math.atan2(v[0], v[1]) * R2D; if (az < 0) az += 360; return { alt: Math.asin(clamp(v[2], -1, 1)) * R2D, az }; }
function radec2vec(raDeg, decDeg) { const r = raDeg * D2R, d = decDeg * D2R; return [Math.cos(d) * Math.cos(r), Math.cos(d) * Math.sin(r), Math.sin(d)]; }
const GC_VEC = radec2vec(266.405, -28.936);   // Sgr A*, J2000
const mul = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
function norm(v) { const n = Math.hypot(v[0], v[1], v[2]); return [v[0] / n, v[1] / n, v[2] / n]; }
// Turn an Astronomy Engine RotationMatrix into a row-major 3x3 (out = M * v), by rotating the basis vectors.
function rotMat(rot) {
  const t = A.MakeTime(new Date(0));
  const c = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(b => { const v = A.RotateVector(rot, new A.Vector(b[0], b[1], b[2], t)); return [v.x, v.y, v.z]; });
  return [c[0][0], c[1][0], c[2][0], c[0][1], c[1][1], c[2][1], c[0][2], c[1][2], c[2][2]];
}
// Atmospheric refraction (Saemundsson), degrees, for a true altitude in degrees.
const refr = h => { h = Math.max(h, -1); return 1.02 / Math.tan((h + 10.3 / (h + 5.11)) * D2R) / 60; };

function bodyHor(body, date, obs) {
  const eq = A.Equator(body, date, obs, true, true);
  const h = A.Horizon(date, obs, eq.ra, eq.dec, 'normal');
  return { alt: h.altitude, az: h.azimuth, dist: eq.dist };
}

// ---------------------------------------------------------------- catalogue
const CAT = { stars: [], lines: [], ready: false };
async function loadCatalog() {
  const base = 'https://cdn.jsdelivr.net/gh/ofrohn/d3-celestial@master/data/';
  setStatus('Loading star catalogue…');
  const [st, ln] = await Promise.all([
    fetch(base + 'stars.6.json').then(r => r.json()),
    fetch(base + 'constellations.lines.json').then(r => r.json()),
  ]);
  CAT.stars = st.features.map(f => {
    const [ra, dec] = f.geometry.coordinates;
    const bv = parseFloat(f.properties.bv);
    return { id: f.id, v: radec2vec(ra, dec), mag: f.properties.mag, col: starColor(isNaN(bv) ? 0.6 : bv) };
  }).sort((a, b) => a.mag - b.mag);
  for (const f of ln.features) for (const line of f.geometry.coordinates) CAT.lines.push(line.map(([ra, dec]) => radec2vec(ra, dec)));
  CAT.ready = true;
  setStatus('');
  fetch(base + 'starnames.json').then(r => r.json()).then(n => { STARNAMES = n; }, () => {});   // names for targeted stars
}
// A star's name for the target label: its proper name, else its Bayer or Flamsteed name, else its HD number.
let STARNAMES = null;
function starLabel(st) {
  const n = STARNAMES && STARNAMES[st.id], m = `mag ${(+st.mag).toFixed(1)}`;
  if (!n) return `Star · ${m}`;
  const des = (n.bayer || n.flam) ? `${n.bayer || n.flam} ${n.c}` : (n.hd || n.hip || 'Star');
  return n.name ? `${n.name} (${des}) · ${m}` : `${des} · ${m}`;
}

// ---------------------------------------------------------------- the target
// Whatever was last clicked to frame it. Its name sits on top of the frame, and the view follows it as time runs
// (play, the time slider, the timeline, a date change). Panning or aiming any other way lets it go.
let TARGET = null, PIN_MOMENT = false;   // PIN_MOMENT: set by an eclipse jump, so moving the camera keeps that moment
function targetAim(env) {
  const T = TARGET; if (!T) return null;
  if (T.body === 'Moon') return env.moonEnu ? enu2altaz(env.moonEnu) : null;
  if (T.body === 'Sun') return env.sunEnu ? enu2altaz(env.sunEnu) : null;
  if (T.planet) { const pl = env.planets.find(p => p.name === T.planet); return pl ? { alt: pl.alt, az: pl.az } : null; }
  return T.v ? enu2altaz(hor2enu(mul(env.eqj2hor, T.v))) : null;
}
function clearTarget() { if (TARGET) { TARGET = null; requestRender(false); } }
function starColor(bv) {
  if (bv < 0) return [175, 195, 255];
  if (bv < 0.4) return [215, 225, 255];
  if (bv < 0.8) return [255, 248, 232];
  if (bv < 1.2) return [255, 226, 185];
  return [255, 200, 150];
}

// ---------------------------------------------------------------- terrain
const tileCache = new Map();
function getTile(z, x, y) {
  const k = `${z}/${x}/${y}`;
  if (tileCache.has(k)) return tileCache.get(k);
  const p = (async () => {
    const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${k}.png`);
    if (!r.ok) throw new Error('tile ' + k);
    const bmp = await createImageBitmap(await r.blob());
    const c = new OffscreenCanvas(256, 256), g = c.getContext('2d');
    g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, 256, 256).data, e = new Float32Array(65536);
    for (let i = 0; i < 65536; i++) e[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
    return e;
  })();
  tileCache.set(k, p);
  p.catch(() => tileCache.delete(k));
  return p;
}
function tileXY(lat, lon, z) {
  const n = 2 ** z, lr = lat * D2R;
  return [(lon + 180) / 360 * n, (1 - Math.log(Math.tan(lr) + 1 / Math.cos(lr)) / Math.PI) / 2 * n];
}
function elevAt(lat, lon, z, tiles) {
  const [fx, fy] = tileXY(lat, lon, z);
  const px = fx * 256 - 0.5, py = fy * 256 - 0.5, ix = Math.floor(px), iy = Math.floor(py), tx = px - ix, ty = py - iy;
  const get = (x, y) => { const t = tiles.get(`${z}/${Math.floor(x / 256)}/${Math.floor(y / 256)}`); return t ? t[(y & 255) * 256 + (x & 255)] : NaN; };
  const a = get(ix, iy), b = get(ix + 1, iy), c = get(ix, iy + 1), d = get(ix + 1, iy + 1);
  return lerp(lerp(a, b, tx), lerp(c, d, tx), ty);
}
let horizonToken = 0;
async function computeHorizon() {
  const token = ++horizonToken, lat = S.lat, lon = S.lon;
  const levels = [{ z: 12, d: 8000 }, { z: 10, d: 60000 }];   // fine near, coarse far
  setStatus('Loading terrain…');
  const tiles = new Map(), jobs = [];
  for (const { z, d } of levels) {
    const dLat = d / 111320 * R2D * D2R, dLon = d / (111320 * Math.cos(lat * D2R));
    const [x0, y0] = tileXY(lat + dLat, lon - dLon, z), [x1, y1] = tileXY(lat - dLat, lon + dLon, z);
    for (let x = Math.floor(x0); x <= Math.floor(x1); x++) for (let y = Math.floor(y0); y <= Math.floor(y1); y++) {
      jobs.push(getTile(z, x, y).then(t => tiles.set(`${z}/${x}/${y}`, t), () => {}));
    }
  }
  await Promise.all(jobs);
  if (token !== horizonToken) return;
  let g = elevAt(lat, lon, 12, tiles);
  if (isNaN(g)) g = elevAt(lat, lon, 10, tiles);
  if (isNaN(g)) { setStatus('Terrain data unavailable: using a flat horizon'); S.horizon = null; S.groundElev = 0; requestRender(); return; }
  S.groundElev = Math.max(g, 0);
  const h0 = g + S.eye, cosLat = Math.cos(lat * D2R);
  const dists = []; for (let d = 25; d < 60000; d *= 1.04) dists.push(d);
  const H = new Float32Array(720);
  let farthest = 0;
  for (let i = 0; i < 720; i++) {
    const az = i * 0.5 * D2R, sa = Math.sin(az), ca = Math.cos(az);
    let best = -90, bestD = 0;
    for (const d of dists) {
      const z = d < 8000 ? 12 : 10;
      const h = elevAt(lat + d * ca / EARTH_R * R2D, lon + d * sa / (EARTH_R * cosLat) * R2D, z, tiles);
      if (isNaN(h)) continue;
      const drop = d * d / (2 * EARTH_R) * 0.87;    // Earth curvature less standard refraction (k = 0.13)
      const ang = Math.atan2(Math.max(h, 0) - h0 - drop, d) * R2D;
      if (ang > best) { best = ang; bestD = d; }
    }
    H[i] = best; farthest = Math.max(farthest, bestD);
  }
  S.horizon = H;
  terrainInfo();
  setStatus('');
  needNight = true; requestRender();
  // Buildings are no longer drawn into the skyline (removed v37: they read as spikes).
}
function terrainInfo() {
  const parts = [];
  if (S.groundElev != null) parts.push(`Ground ${Math.round(S.groundElev).toLocaleString()} m (${Math.round(S.groundElev * 3.28084).toLocaleString()} ft).`);
  if (S.horizon) {
    let hi = -90, hiAz = 0; for (let i = 0; i < 720; i++) { const a = horizonBin(i); if (a > hi) { hi = a; hiAz = i / 2; } }
    parts.push(`Highest skyline ${hi.toFixed(1)}° at az ${hiAz.toFixed(0)}°.`);
  }
  if (BLD.note) parts.push(BLD.note);
  $('terrainInfo').textContent = parts.join(' ') || 'Terrain: —';
}
// The skyline at one 0.5° step: the terrain and the buildings, whichever is higher (each as switched on).
function horizonBin(i) {
  const t = S.show.terrain && S.horizon ? S.horizon[i] : 0, b = S.show.buildings && BLD.hor ? BLD.hor[i] : -90;
  return b > t ? b : t;
}
function horizonAt(az) {
  if (!(S.show.terrain && S.horizon) && !(S.show.buildings && BLD.hor)) return 0;
  const x = (((az % 360) + 360) % 360) * 2, i = Math.floor(x), t = x - i;
  return horizonBin(i % 720) * (1 - t) + horizonBin((i + 1) % 720) * t;
}
// Buildings' share of the skyline at an azimuth (-90 where there are none), so the ground can draw them apart.
function buildingAt(az) {
  if (!(S.show.buildings && BLD.hor)) return -90;
  const i = Math.round((((az % 360) + 360) % 360) * 2) % 720; return BLD.hor[i];
}

// ---------------------------------------------------------------- buildings (OpenStreetMap, via OSM Buildings)
// Footprints and heights within 2 km, from OSM Buildings' free tiles (OpenStreetMap data). Each building's roof
// line is walked edge by edge and raised into the skyline, standing on the terrain at its spot. The building the
// camera stands in (or on) is left out. If the tiles can't be had, the skyline is terrain only.
const BLD = { hor: null, feats: [], note: '', cache: new Map() };
const BLD_URL = (x, y) => `https://${'abcd'[(x + y) & 3]}.data.osmbuildings.org/0.2/59fcc2e8/tile/15/${x}/${y}.json`;
function bldTile(x, y) {
  const k = x + '/' + y;
  if (BLD.cache.has(k)) return BLD.cache.get(k);
  const p = fetch(BLD_URL(x, y)).then(r => r.ok ? r.json() : { features: [] }).then(j => (j && j.features) || [], () => { BLD.cache.delete(k); return []; });
  BLD.cache.set(k, p); return p;
}
function inPoly(x, y, ring) {
  let ins = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}
async function loadBuildings(token, lat, lon, h0, tiles) {
  BLD.hor = null; BLD.feats = []; BLD.note = '';
  const R = 2000, z = 15, n = 2 ** z, cosLat = Math.cos(lat * D2R);
  const dLat = R / 111320, dLon = R / (111320 * cosLat);
  const [x0, y0] = tileXY(lat + dLat, lon - dLon, z), [x1, y1] = tileXY(lat - dLat, lon + dLon, z);
  const jobs = [];
  for (let x = Math.floor(x0); x <= Math.floor(x1); x++) for (let y = Math.floor(y0); y <= Math.floor(y1); y++) jobs.push(bldTile((x + n) % n, y));
  let feats;
  try { feats = (await Promise.all(jobs)).flat(); } catch (e) { feats = []; }
  if (token !== horizonToken) return;
  const Hb = new Float32Array(720).fill(-90), seen = new Set(), kept = [];
  let tallest = 0, count = 0;
  // Local metres east/north of the camera.
  const toXY = ([lo, la]) => [(lo - lon) * D2R * EARTH_R * cosLat, (la - lat) * D2R * EARTH_R];
  for (const f of feats) {
    if (!f || !f.geometry || seen.has(f.id)) continue; seen.add(f.id);
    const p = f.properties || {}, polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [];
    const top = +p.height || (p.levels ? p.levels * 3 + 1 : 0) || 0; if (top <= 0) continue;
    for (const poly of polys) {
      const ring = poly[0].map(toXY); if (ring.length < 3) continue;
      if (inPoly(0, 0, ring)) continue;                                  // the one you're standing in or on
      let dmin = Infinity; for (const [x, y] of ring) dmin = Math.min(dmin, Math.hypot(x, y));
      if (dmin > R) continue;
      const c = poly[0][0], base = tiles ? elevAt(c[1], c[0], 12, tiles) : NaN, top3 = (isNaN(base) ? S.groundElev || 0 : Math.max(base, 0)) + top;
      count++; tallest = Math.max(tallest, top); kept.push({ f, poly, top });
      for (let i = 0; i < ring.length; i++) {
        const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length];
        const len = Math.hypot(bx - ax, by - ay), steps = Math.max(1, Math.ceil(len / Math.max(1, Math.min(Math.hypot(ax, ay), Math.hypot(bx, by)) * 0.004)));
        for (let k = 0; k <= steps; k++) {
          const x = ax + (bx - ax) * k / steps, y = ay + (by - ay) * k / steps, d = Math.max(8, Math.hypot(x, y));
          const ang = Math.atan2(top3 - h0 - d * d / (2 * EARTH_R) * 0.87, d) * R2D;
          let az = Math.atan2(x, y) * R2D; if (az < 0) az += 360;
          const bi = Math.round(az * 2) % 720; if (ang > Hb[bi]) Hb[bi] = ang;
        }
      }
    }
  }
  BLD.feats = kept;
  if (count) {
    BLD.hor = Hb;
    let hi = -90, hiAz = 0; for (let i = 0; i < 720; i++) if (Hb[i] > hi) { hi = Hb[i]; hiAz = i / 2; }
    BLD.note = `${count.toLocaleString()} buildings within 2 km (tallest ${Math.round(tallest)} m); they reach ${hi.toFixed(1)}° at az ${hiAz.toFixed(0)}°.`;
  } else BLD.note = jobs.length ? 'No buildings mapped within 2 km.' : '';
  terrainInfo(); drawBldMap();
  needNight = true; requestRender();
}

// ---------------------------------------------------------------- eclipses
// Solar: how much of the Sun's disc the Moon covers, seen from here (both positions are topocentric), and the daylight
// that leaves: the sky is drawn as if the Sun were lower, down to deep twilight at totality.
// Lunar: where the Moon sits in Earth's shadow (umbra and penumbra radii by the usual 1.02 enlargement for the
// atmosphere), how much of its light is left, and the shadow's centre in the sky so the disc can be shaded.
function circleOverlap(a, b, d) {
  if (d >= a + b) return 0;
  if (d <= Math.abs(a - b)) return Math.PI * Math.min(a, b) ** 2;
  const x = (d * d + a * a - b * b) / (2 * d * a), y = (d * d + b * b - a * a) / (2 * d * b);
  return a * a * Math.acos(clamp(x, -1, 1)) + b * b * Math.acos(clamp(y, -1, 1)) - 0.5 * Math.sqrt(Math.max(0, (-d + a + b) * (d + a - b) * (d - a + b) * (d + a + b)));
}
function eclipseEnv(env, time) {
  const AUK = 149597870.7, s = env.sun.alt;
  env.sunRadius = Math.asin(696000 / (env.sun.dist * AUK)) * R2D;
  env.solar = null; env.sunAltEff = s; env.totK = 0; env.lunar = null; env.lunarL = 1;
  const a = env.sunRadius, b = env.moonRadius, se = env.sunEnu, me = env.moonEnu;
  const d = Math.acos(clamp(se[0] * me[0] + se[1] * me[1] + se[2] * me[2], -1, 1)) * R2D;
  if (d < a + b && s > -3) {
    const cover = clamp(circleOverlap(a, b, d) / (Math.PI * a * a), 0, 1), total = d <= b - a, annular = d <= a - b;
    const left = total ? 2e-5 : Math.max(1 - cover, 2e-5), k = clamp(Math.log10(1 / left) / 4.7);
    env.solar = { cover, total, annular, d, left };
    env.sunAltEff = s - k * (s + 10);
    env.totK = smooth(0.995, 1, cover) * (total ? 1 : 0.6);
  }
  const gm = A.GeoMoon(time), gs = A.GeoVector('Sun', time, true);
  const dm = Math.hypot(gm.x, gm.y, gm.z), ds = Math.hypot(gs.x, gs.y, gs.z), ax = [-gs.x / ds, -gs.y / ds, -gs.z / ds];
  const dl = Math.acos(clamp((gm.x * ax[0] + gm.y * ax[1] + gm.z * ax[2]) / dm, -1, 1)) * R2D;
  const piM = Math.asin(6378.14 / (dm * AUK)) * R2D, piS = Math.asin(6378.14 / (ds * AUK)) * R2D, sS = Math.asin(696000 / (ds * AUK)) * R2D;
  const ru = 1.02 * (piM + piS - sS), rp = 1.02 * (piM + piS + sS), rm = b;
  if (dl < rp + rm) {
    // Light at a distance x from the shadow's centre: a faint copper glow in the umbra, rising across the penumbra.
    const light = x => x < ru ? 0.004 + 0.02 * (x / ru) ** 2 : 0.05 + 0.95 * clamp((x - ru) / (rp - ru)) ** 1.4;
    let L = 0; for (const o of [-1, -0.5, 0, 0.5, 1]) L += light(Math.abs(dl + o * rm)) / 5;
    const O = A.ObserverVector(time, env.obs, false), c = [ax[0] * dm - O.x, ax[1] * dm - O.y, ax[2] * dm - O.z];
    const cn = Math.hypot(...c), aa = enu2altaz(hor2enu(mul(env.eqj2hor, c.map(v => v / cn))));
    aa.alt += refr(aa.alt);
    env.lunar = { d: dl, ru, rp, total: dl < ru - rm, umbral: dl < ru + rm, enu: altaz2enu(aa.alt, aa.az) };
    env.lunarL = L;
  }
}

// ---------------------------------------------------------------- environment at a moment
function computeEnv(date) {
  const obs = observer(), time = A.MakeTime(date);
  const env = { date, obs };
  env.eqj2hor = rotMat(A.Rotation_EQJ_HOR(time, obs));
  env.hor2gal = rotMat(A.CombineRotation(A.Rotation_HOR_EQJ(time, obs), A.Rotation_EQJ_GAL()));
  env.sun = bodyHor('Sun', date, obs);
  env.moon = bodyHor('Moon', date, obs);
  env.sunEnu = altaz2enu(env.sun.alt, env.sun.az);
  env.moonEnu = altaz2enu(env.moon.alt, env.moon.az);
  env.moonFrac = A.Illumination('Moon', date).phase_fraction;
  env.moonPhase = A.MoonPhase(date);
  env.moonRadius = Math.asin(1737.4 / (env.moon.dist * 149597870.7)) * R2D;
  const gc = enu2altaz(hor2enu(mul(env.eqj2hor, GC_VEC)));
  gc.alt += refr(gc.alt);
  env.gc = gc;
  env.planets = PLANETS.map(([name, col]) => ({ name, col, ...bodyHor(name, date, obs), mag: A.Illumination(name, date).mag }));
  env.hor2eqj = rotMat(A.Rotation_HOR_EQJ(time, obs));
  eclipseEnv(env, time);
  const s = env.sunAltEff;
  const moonUp = clamp((env.moon.alt - horizonAt(env.moon.az) + 1) / 4);
  env.moonSky = moonUp * env.moonFrac * env.lunarL;
  env.dark = smooth(-6, -18, s);
  env.photo = S.look === 'photo';
  env.lp = (S.bortle - 1) / 8;                                   // 0 pristine .. 1 inner city
  const lim0 = 7.6 - 0.45 * (S.bortle - 1);                      // naked-eye limiting magnitude by Bortle class
  env.limMag = Math.min(6.6, (s > -2 ? 0.5 : lerp(2.0, lim0, env.dark)) - 2.3 * env.moonSky + (env.photo ? 1.2 : 0));
  env.mwVis = env.dark * (1 - 0.8 * env.moonSky) * clamp(1 - (S.bortle - 1) / (env.photo ? 8.5 : 6.5));
  env.mwGain = env.photo ? 1.0 : 0.42;
  env.pal = skyPalette(env);
  return env;
}

// Sky colours for the current Sun altitude, light pollution and look.
function skyPalette(env) {
  const sAlt = env.sunAltEff ?? env.sun.alt, lp = env.lp, ph = env.photo ? 1.5 : 1;
  const dayF = smooth(-4, 8, sAlt), twF = smooth(-18, -3, sAlt), nightF = 1 - dayF;
  const zn = [lerp(lerp(2, 18, twF), 55, dayF), lerp(lerp(3, 34, twF), 110, dayF), lerp(lerp(7, 80, twF), 205, dayF)];
  const hz = [lerp(lerp(9, 75, twF), 165, dayF), lerp(lerp(11, 62, twF), 195, dayF), lerp(lerp(18, 82, twF), 232, dayF)];
  // Light pollution: a grey-orange veil overhead and a warm dome toward the horizon.
  const lz = lp ** 1.4 * ph * nightF, lh = lp * ph * nightF;
  zn[0] += 30 * lz; zn[1] += 27 * lz; zn[2] += 30 * lz;
  hz[0] += 120 * lh; hz[1] += 82 * lh; hz[2] += 52 * lh;
  return { zn, hz, dayF, twF, glowK: (twF * (1 - dayF) + dayF * 0.45) * (env.solar ? Math.max(0.05, 1 - env.solar.cover) : 1), totK: env.totK || 0,
    airglow: env.dark * (1 - lp) * (env.photo ? 1 : 0.4) };          // faint green band low in a dark sky
}
// Relative brightness after atmospheric extinction (k = 0.28 mag/airmass), 1 at the zenith.
function extinction(altDeg) {
  if (altDeg < -1) return 0.05;
  const X = 1 / (Math.sin(altDeg * D2R) + 0.50572 * Math.pow(altDeg + 6.07995, -1.6364));
  return Math.pow(10, -0.4 * 0.28 * (X - 1));
}

// ---------------------------------------------------------------- projection (rectilinear / gnomonic, like a real lens)
function makeProj(az, alt, fpx, cx, cy) {
  const sa = Math.sin(az * D2R), ca = Math.cos(az * D2R), sl = Math.sin(alt * D2R), cl = Math.cos(alt * D2R);
  const f = [sa * cl, ca * cl, sl], r = [ca, -sa, 0], u = [-sa * sl, -ca * sl, cl];
  return {
    f, r, u, fpx, cx, cy,
    project(v) {
      const z = v[0] * f[0] + v[1] * f[1] + v[2] * f[2];
      if (z <= 0.02) return null;
      return [cx + fpx * (v[0] * r[0] + v[1] * r[1]) / z, cy - fpx * (v[0] * u[0] + v[1] * u[1] + v[2] * u[2]) / z];
    },
  };
}
function view() {
  const s = SENSORS[S.sensor];
  let sw = s.w, sh = s.h;
  if (S.portrait) [sw, sh] = [sh, sw];
  // A rotated frame shrinks a little so all four corners stay on screen.
  const rr = (S.rot || 0) * D2R, cr = Math.abs(Math.cos(rr)), sr = Math.abs(Math.sin(rr));
  const k = Math.min(W * 0.82 / (sw * cr + sh * sr), H * 0.82 / (sw * sr + sh * cr));      // pixels per mm of sensor
  const fw = sw * k, fh = sh * k, cs = Math.cos(rr), sn = Math.sin(rr);
  const at = (x, y) => [W / 2 + x * cs - y * sn, H / 2 + x * sn + y * cs];   // frame coordinates (from its centre) to screen
  return { sw, sh, fw, fh, fx: (W - fw) / 2, fy: (H - fh) / 2, fpx: S.focal * k, rot: S.rot || 0, at,
    corners: [at(-fw / 2, -fh / 2), at(fw / 2, -fh / 2), at(fw / 2, fh / 2), at(-fw / 2, fh / 2)], handle: at(fw / 2 - 30, -fh / 2 - 16),
    hfov: 2 * Math.atan(sw / 2 / S.focal) * R2D, vfov: 2 * Math.atan(sh / 2 / S.focal) * R2D,
    dfov: 2 * Math.atan(Math.hypot(sw, sh) / 2 / S.focal) * R2D };
}

// ---------------------------------------------------------------- Milky Way model (galactic l, b in degrees)
// Real Milky Way: NASA SVS Deep Star Maps 2020 (Gaia DR2 + Hipparcos + Tycho), J2000, converted by tools/convert_milkyway.py.
const MWTEX = { data: null, w: 0, h: 0 };
async function loadMilkyWay() {
  setStatus('Loading Milky Way map…');
  const img = new Image();
  img.src = 'assets/milkyway_8k.jpg';
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  MWTEX.data = g.getImageData(0, 0, c.width, c.height).data;
  MWTEX.w = c.width; MWTEX.h = c.height;
  setStatus('');
}
// Extinction lookup, every 0.25° from -1° to 89°.
const EXT = new Float32Array(360).map((_, i) => extinction(i / 4 - 1));

function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function mwModel(l, b) {
  const al = Math.abs(l);
  const w = 4.5 + 3.5 * Math.exp(-al / 50);
  const disk = Math.exp(-(b * b) / (2 * w * w)) * (0.22 + 0.5 * Math.exp(-al / 65));
  const bulge = 1.15 * Math.exp(-(l * l) / (2 * 11 * 11) - (b - 1) * (b - 1) / (2 * 7 * 7));
  if (disk + bulge < 0.01) return 0;
  const dust = 1 - 0.65 * Math.exp(-((b - 0.3) ** 2) / (2 * 1.4 * 1.4)) * (0.35 + 0.65 * Math.exp(-al / 60));
  const n = 0.5 * vnoise(l * 0.35, b * 0.6) + 0.3 * vnoise(l * 1.1, b * 1.8) + 0.2 * vnoise(l * 3.1, b * 4.6);
  return (disk + bulge) * dust * (0.5 + n);
}

// ---------------------------------------------------------------- rendering
const sky = $('sky'), sctx = sky.getContext('2d');
const ovl = $('overlay'), octx = ovl.getContext('2d');
const bgCan = document.createElement('canvas'), bgCtx = bgCan.getContext('2d');
const grCan = document.createElement('canvas'), grCtx = grCan.getContext('2d');
let W = 800, H = 500, dpr = 1, lastEnv = null, lastView = null, DFADE = 0, RSTEP = 2;

// The sky background, per pixel. A generator, so the full-resolution pass can run in small slices between input events.
function* paintGen(P, env, step, T) {
  const { bg: bgCan, bgx: bgCtx, gr: grCan, grx: grCtx } = T;
  const w = Math.ceil(W / step), h = Math.ceil(H / step);
  if (bgCan.width !== w || bgCan.height !== h) { bgCan.width = grCan.width = w; bgCan.height = grCan.height = h; }
  const skyImg = bgCtx.createImageData(w, h), grImg = grCtx.createImageData(w, h), sd = skyImg.data, gd = grImg.data;
  const { f, r, u, fpx, cx, cy } = P, M = env.hor2gal, Q = env.hor2eqj, sun = env.sunEnu;
  const { zn, hz, dayF, glowK, airglow, totK } = env.pal;
  const ms = env.moonSky;
  const tex = MWTEX.data, TW = MWTEX.w, TH = MWTEX.h;
  // Once the sky photo has fully taken over (screen narrower than ~45°), it carries the Milky Way on its own: the base
  // map fades out from a 60° view and is off by 45°. Without photos (sky photos off), it stays.
  const mwK = env.mwVis * env.mwGain * (1 - (S.show.mw && COVER_ON ? smooth(60, 45, 2 * Math.atan(W / 2 / fpx) * R2D) : 0));
  const cov = detailCoverage(w, h), covK = 0.75 * DFADE / 255;   // under the sky photo, the photo takes over
  const moonV = env.moonEnu, moonGlowK = ms * (env.photo ? 1.4 : 1);
  const gBase = [lerp(2, 62, dayF) + ms * 10, lerp(2, 60, dayF) + ms * 11, lerp(3, 50, dayF) + ms * 14];
  const mwOn = S.show.mw && env.mwVis > 0.01;
  for (let j = 0; j < h; j++) {
    if ((j & 7) === 7) yield;
    const py = (cy - (j + 0.5) * step) / fpx;
    for (let i = 0; i < w; i++) {
      const px = ((i + 0.5) * step - cx) / fpx;
      let x = f[0] + r[0] * px + u[0] * py, y = f[1] + r[1] * px + u[1] * py, z = f[2] + u[2] * py;
      const n = 1 / Math.sqrt(x * x + y * y + z * z); x *= n; y *= n; z *= n;
      const alt = Math.asin(z) * R2D;
      let az = Math.atan2(x, y) * R2D; if (az < 0) az += 360;
      const o = (j * w + i) * 4;
      const hAlt = G3D.active ? -90 : horizonAt(az);   // in 3D mode the Google terrain draws the ground
      if (alt < hAlt) {
        const shade = 1 - 0.45 * clamp((hAlt - alt) / 25);
        if (BLD.hor && !G3D.active && buildingAt(az) > alt && buildingAt(az) >= hAlt - 0.01 && alt >= (S.show.terrain && S.horizon ? S.horizon[Math.round(az * 2) % 720] : 0)) {
          gd[o] = gBase[0] * 1.6 + 6; gd[o + 1] = gBase[1] * 1.6 + 7; gd[o + 2] = gBase[2] * 1.6 + 10; gd[o + 3] = 255;   // buildings: a lighter grey-blue than the land
          sd[o + 3] = 255; continue;
        }
        gd[o] = gBase[0] * shade; gd[o + 1] = gBase[1] * shade; gd[o + 2] = gBase[2] * shade; gd[o + 3] = 255;
        sd[o + 3] = 255;
        continue;
      }
      const t = Math.sqrt(clamp(alt / 45));
      let R = lerp(hz[0], zn[0], t), G = lerp(hz[1], zn[1], t), B = lerp(hz[2], zn[2], t);
      const cs = x * sun[0] + y * sun[1] + z * sun[2];
      const glow = Math.exp((cs - 1) * 4) * glowK * (1 - 0.65 * t);
      R += 210 * glow; G += 110 * glow; B += 50 * glow;
      // Moonlit sky: blue-grey wash, brighter toward the Moon.
      if (moonGlowK > 0.01) {
        const cm = x * moonV[0] + y * moonV[1] + z * moonV[2];
        const mg = moonGlowK * (0.6 + 0.4 * t + 2.2 * Math.exp((cm - 1) * 9));
        R += 16 * mg; G += 21 * mg; B += 32 * mg;
      }
      if (totK > 0) { const a = totK * Math.exp(-Math.max(0, alt) / 7); R += 150 * a; G += 85 * a; B += 40 * a; }
      if (airglow > 0.01) { const a = airglow * Math.exp(-((alt - 12) * (alt - 12)) / 120); R += 2 * a; G += 7 * a; B += 3 * a; }
      const ext = EXT[Math.min(359, Math.max(0, Math.round((alt + 1) * 4)))];
      if (mwOn) {
        const hx = y, hy = -x;                 // ENU -> HOR (x north, y west)
        if (tex) {
          const ex = Q[0] * hx + Q[1] * hy + Q[2] * z, ey = Q[3] * hx + Q[4] * hy + Q[5] * z, ez = Q[6] * hx + Q[7] * hy + Q[8] * z;
          // NASA map: plate carree, RA 0h at the centre, RA increasing to the left, Dec +90 at the top.
          let uu = 0.5 - Math.atan2(ey, ex) / (2 * Math.PI); uu -= Math.floor(uu);
          const vv = 0.5 - Math.asin(ez > 1 ? 1 : ez < -1 ? -1 : ez) / Math.PI;
          const fx = uu * TW - 0.5, fy = vv * TH - 0.5;
          let ix = Math.floor(fx), iy = Math.floor(fy); const tx = fx - ix, ty = fy - iy;
          if (iy < 0) iy = 0; if (iy > TH - 2) iy = TH - 2;
          const ix1 = (ix + 1 + TW) % TW; ix = (ix + TW) % TW;
          const p00 = (iy * TW + ix) * 4, p10 = (iy * TW + ix1) * 4, p01 = p00 + TW * 4, p11 = p10 + TW * 4;
          const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
          const k = mwK * ext * (cov ? 1 - covK * cov[j * w + i] : 1);
          R += k * (tex[p00] * w00 + tex[p10] * w10 + tex[p01] * w01 + tex[p11] * w11);
          G += k * (tex[p00 + 1] * w00 + tex[p10 + 1] * w10 + tex[p01 + 1] * w01 + tex[p11 + 1] * w11);
          B += k * 0.92 * (tex[p00 + 2] * w00 + tex[p10 + 2] * w10 + tex[p01 + 2] * w01 + tex[p11 + 2] * w11);
        } else {
          const gx = M[0] * hx + M[1] * hy + M[2] * z, gy = M[3] * hx + M[4] * hy + M[5] * z, gz = M[6] * hx + M[7] * hy + M[8] * z;
          const mw = mwModel(Math.atan2(gy, gx) * R2D, Math.asin(clamp(gz, -1, 1)) * R2D);
          if (mw > 0) { const k = mw * mwK * ext * 62; R += k; G += k * 0.95; B += k * 0.9; }
        }
      }
      sd[o] = R; sd[o + 1] = G; sd[o + 2] = B; sd[o + 3] = 255;
    }
  }
  bgCtx.putImageData(skyImg, 0, 0);
  grCtx.putImageData(grImg, 0, 0);
}
const BG_MAIN = { bg: bgCan, bgx: bgCtx, gr: grCan, grx: grCtx };
const fbCan = document.createElement('canvas'), fgCan = document.createElement('canvas');
const BG_FINE = { bg: fbCan, bgx: fbCan.getContext('2d'), gr: fgCan, grx: fgCan.getContext('2d') };
function paintBackground(P, env, step) { for (const _ of paintGen(P, env, step, BG_MAIN)); }

// Full-resolution pass: painted in ~10 ms slices so clicks, drags and releases are never held up; any change cancels it.
let fineToken = 0;
function startFine() {
  if (drag) return;
  const token = ++fineToken;
  const env = computeEnv(currentDate()), V = view(), P = makeProj(S.az, S.alt, V.fpx, W / 2, H / 2);
  const step = 1 / Math.max(1, dpr);
  DFADE = detailFade(P); detailPrepare(P, env, 2);
  const gen = paintGen(P, env, step, BG_FINE);
  const tick = () => {
    if (token !== fineToken) return;
    const t0 = performance.now();
    while (performance.now() - t0 < 10) {
      if (gen.next().done) { try { render(step, true); } catch (e) { console.error(e); } return; }
    }
    setTimeout(tick, 0);
  };
  setTimeout(tick, 0);
}

const onScreen = (p, m = 0) => p && p[0] > -m && p[1] > -m && p[0] < W + m && p[1] < H + m;

function drawPolyline(c, P, pts) {
  let prev = null;
  for (const v of pts) {
    const p = P.project(v);
    if (p && prev && Math.abs(p[0] - prev[0]) < W && Math.abs(p[1] - prev[1]) < H) { c.moveTo(prev[0], prev[1]); c.lineTo(p[0], p[1]); }
    prev = p;
  }
}
function drawGrid(c, P) {
  c.strokeStyle = 'rgba(150,175,220,0.16)'; c.lineWidth = 1; c.beginPath();
  for (let alt = 10; alt <= 80; alt += 10) { const pts = []; for (let az = 0; az <= 360; az += 1) pts.push(altaz2enu(alt, az)); drawPolyline(c, P, pts); }
  for (let az = 0; az < 360; az += 15) { const pts = []; for (let alt = -30; alt <= 89; alt += 1) pts.push(altaz2enu(alt, az)); drawPolyline(c, P, pts); }
  c.stroke();
  c.strokeStyle = 'rgba(150,175,220,0.35)'; c.setLineDash([4, 4]); c.beginPath();
  { const pts = []; for (let az = 0; az <= 360; az += 0.5) pts.push(altaz2enu(0, az)); drawPolyline(c, P, pts); }
  c.stroke(); c.setLineDash([]);
  c.fillStyle = 'rgba(170,190,230,0.55)'; c.font = '11px Segoe UI'; c.textAlign = 'left';
  for (let alt = 10; alt <= 80; alt += 10) { const p = P.project(altaz2enu(alt, S.az)); if (onScreen(p)) c.fillText(alt + '°', p[0] + 4, p[1] - 3); }
}
function drawLines(c, P, env) {
  c.strokeStyle = 'rgba(110,150,225,0.38)'; c.lineWidth = 1; c.beginPath();
  for (const line of CAT.lines) drawPolyline(c, P, line.map(v => hor2enu(mul(env.eqj2hor, v))));
  c.stroke();
}
function drawStars(c, P, env) {
  const M = env.eqj2hor, lim = env.limMag;
  c.globalCompositeOperation = 'lighter';
  for (const s of CAT.stars) {
    if (s.mag > lim) break;
    let e = hor2enu(mul(M, s.v));
    if (e[2] < -0.05) continue;
    const alt = Math.asin(e[2]) * R2D;
    if (alt < 12) { const a2 = (alt + refr(alt)) * D2R, k = Math.cos(a2) / Math.hypot(e[0], e[1]); e = [e[0] * k, e[1] * k, Math.sin(a2)]; }
    const p = P.project(e);
    if (!onScreen(p, 20)) continue;
    // Atmosphere: dimmer and redder toward the horizon.
    const X = alt < -1 ? 40 : 1 / (Math.sin(alt * D2R) + 0.50572 * Math.pow(alt + 6.07995, -1.6364));
    const dm = lim - (s.mag + 0.28 * (X - 1));
    if (dm < 0) continue;
    const size = Math.min(44, (3.0 + dm * 1.55) * (env.photo ? 1.15 : 1));
    c.globalAlpha = clamp(0.28 + dm * 0.17) * (1 - 0.6 * DFADE * detailCoverAt(p[0], p[1]) * (1 - env.lp));   // the photo's own star stands in, unless the sky washes it out
    c.drawImage(starSprite(s.col, X > 5 ? 2 : X > 2.5 ? 1 : 0), p[0] - size / 2, p[1] - size / 2, size, size);
  }
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
}
// Soft photographic star image: a hot white core, the star's colour, and a falling halo. Cached per colour.
const SPRITES = new Map();
function starSprite(col, redden) {
  const key = col.join(',') + '|' + redden;
  let s = SPRITES.get(key);
  if (s) return s;
  const k = [[1, 1, 1], [1, 0.92, 0.78], [1, 0.82, 0.6]][redden];
  const [r, g, b] = col.map((v, i) => Math.round(v * k[i]));
  s = document.createElement('canvas'); s.width = s.height = 64;
  const c = s.getContext('2d'), gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.07, `rgba(${r},${g},${b},1)`);
  gr.addColorStop(0.2, `rgba(${r},${g},${b},0.42)`);
  gr.addColorStop(0.45, `rgba(${r},${g},${b},0.09)`);
  gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
  c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
  SPRITES.set(key, s);
  return s;
}
function label(c, text, x, y, col = 'rgba(220,228,245,0.85)') {
  c.font = '12px Segoe UI'; c.textAlign = 'left'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,0.6)';
  c.strokeText(text, x, y); c.fillStyle = col; c.fillText(text, x, y);
}
function drawPlanets(c, P, env) {
  PLANET_HITS = [];
  for (const pl of env.planets) {
    if (pl.mag > env.limMag + 1) continue;
    const p = P.project(altaz2enu(pl.alt, pl.az));
    if (!onScreen(p, 10 + (pl.name === 'Mercury' || pl.name === 'Venus' ? 0 : 2000))) continue;   // moons can be on screen when the planet isn't
    // Zoomed in far enough, the planet's real disc (radPx = its equatorial radius on screen).
    const G = planetGeom(pl.name, env), radPx = G.ang * P.fpx;
    const moons = radPx >= 1.6 ? moonsOf(pl.name, G) : [];
    if (radPx >= 1.6 && drawPlanetDisc(c, p, pl.name, radPx, P, env, G, moons)) {
      drawPlanetMoons(c, p, P, env, G, radPx, pl.name, moons);
      PLANET_HITS.push({ kind: 'planet', name: pl.name, x: p[0], y: p[1], r: radPx * (pl.name === 'Saturn' ? 2.3 : 1.05) });
      if (S.show.labels) label(c, pl.name, p[0] + radPx * (pl.name === 'Saturn' ? 2.4 : 1.1) + 5, p[1] + 4, '#ffe2a8');
      continue;
    }
    if (!onScreen(p, 10)) continue;
    const rad = clamp(3.4 - 0.45 * pl.mag, 1.3, 5.5);
    const g = c.createRadialGradient(p[0], p[1], 0, p[0], p[1], rad * 3.5);
    g.addColorStop(0, pl.col); g.addColorStop(0.3, pl.col + '88'); g.addColorStop(1, pl.col + '00');
    c.fillStyle = g; c.beginPath(); c.arc(p[0], p[1], rad * 3.5, 0, 6.2832); c.fill();
    PLANET_HITS.push({ kind: 'planet', name: pl.name, x: p[0], y: p[1], r: 12 });
    if (S.show.labels) label(c, pl.name, p[0] + rad + 5, p[1] + 4, '#ffe2a8');
  }
}
function drawMoon(c, P, env) {
  if (env.solar) return;
  const p = P.project(env.moonEnu);
  const rad = Math.max(3.5, P.fpx * Math.tan(env.moonRadius * D2R));
  if (!onScreen(p, rad * 4)) return;
  const q = P.project(norm(env.moonEnu.map((m, i) => m + 0.02 * (env.sunEnu[i] - m))));
  const ang = q ? Math.atan2(q[1] - p[1], q[0] - p[0]) : 0;
  const k = env.moonFrac;
  const g = c.createRadialGradient(p[0], p[1], rad, p[0], p[1], rad * 5);
  g.addColorStop(0, `rgba(230,232,240,${0.35 * k * env.lunarL})`); g.addColorStop(1, 'rgba(230,232,240,0)');
  c.fillStyle = g; c.beginPath(); c.arc(p[0], p[1], rad * 5, 0, 6.2832); c.fill();
  if (rad >= 6 && MOONTEX.data) drawMoonDisc(c, p, rad, P, env, RSTEP);
  else {
  c.save(); c.translate(p[0], p[1]); c.rotate(ang);
  c.fillStyle = 'rgb(30,32,38)'; c.beginPath(); c.arc(0, 0, rad, 0, 6.2832); c.fill();
  // Lit half plus the terminator's half-ellipse, drawn a pixel past the limb and clipped to it, so no dark rim or
  // wedge shows where the two edges meet.
  const e = 1 - 2 * k, R = rad + 1;
  c.beginPath(); c.arc(0, 0, rad, 0, 6.2832); c.clip();
  c.fillStyle = '#f1eee3'; c.beginPath();
  c.arc(0, 0, R, -Math.PI / 2, Math.PI / 2, false);
  c.ellipse(0, 0, Math.max(0.01, Math.abs(e) * R), R, 0, Math.PI / 2, 3 * Math.PI / 2, e > 0);
  c.fill();
  c.restore();
  }
  if (env.lunar) drawEarthShadow(c, P, env, p, rad);
  const L = env.lunar, tag = !L ? '' : L.total ? ' · total lunar eclipse' : L.umbral ? ' · partial lunar eclipse' : env.lunarL < 0.9 ? ' · penumbral eclipse' : '';
  if (S.show.labels) label(c, `Moon ${Math.round(k * 100)}%${tag}`, p[0] + rad + 6, p[1] + 4, '#e8e6dc');
}
// Earth's shadow on the Moon: the umbra dark copper-red, the penumbra a soft grey ramp, multiplied over the disc.
function drawEarthShadow(c, P, env, p, rad) {
  const L = env.lunar, sp = P.project(L.enu); if (!sp) return;
  const kk = rad / env.moonRadius, ru = L.ru * kk, rp = L.rp * kk, u = ru / rp;
  c.save(); c.beginPath(); c.arc(p[0], p[1], rad + 0.5, 0, 6.2832); c.clip();
  c.globalCompositeOperation = 'multiply';
  const g = c.createRadialGradient(sp[0], sp[1], 0, sp[0], sp[1], rp);
  // While much of the Moon is still in sunlight, the eye (and a camera exposed for it) sees the umbra as a dark grey
  // bite; the copper-red comes up as the lit part shrinks, and is full by totality.
  const red = smooth(0.35, 0.02, env.lunarL), mix = (gr, cu) => `rgb(${gr.map((v, i) => Math.round(v + (cu[i] - v) * red)).join(',')})`;
  g.addColorStop(0, mix([22, 21, 22], [60, 20, 10])); g.addColorStop(u * 0.7, mix([30, 28, 28], [95, 32, 14])); g.addColorStop(u * 0.97, mix([58, 52, 50], [150, 62, 30]));
  g.addColorStop(Math.min(1, u * 1.03), 'rgb(160,150,145)'); g.addColorStop(u + (1 - u) * 0.5, 'rgb(205,202,200)'); g.addColorStop(1, 'rgb(255,255,255)');
  c.fillStyle = g; c.fillRect(p[0] - rad - 1, p[1] - rad - 1, 2 * rad + 2, 2 * rad + 2);
  c.restore();
}
function drawSun(c, P, env) {
  if (env.sun.alt < -2) return;
  const p = P.project(env.sunEnu);
  const rad = Math.max(4, P.fpx * Math.tan(0.267 * D2R));
  if (!onScreen(p, rad * 8)) return;
  const E = env.solar, glowA = E ? 0.8 * Math.sqrt(1 - E.cover) : 0.8;
  if (E && E.cover > 0.97) drawCorona(c, p, rad, env, E, P);
  const g = c.createRadialGradient(p[0], p[1], rad, p[0], p[1], rad * 8);
  g.addColorStop(0, `rgba(255,240,200,${glowA})`); g.addColorStop(1, 'rgba(255,220,160,0)');
  c.fillStyle = g; c.beginPath(); c.arc(p[0], p[1], rad * 8, 0, 6.2832); c.fill();
  if (!E || !E.total) { c.fillStyle = '#fffbea'; c.beginPath(); c.arc(p[0], p[1], rad, 0, 6.2832); c.fill(); }
  if (!E) return;
  // The Moon's silhouette, at its true size and place.
  const q = P.project(env.moonEnu), mr = rad * env.moonRadius / env.sunRadius;
  if (q) { c.fillStyle = '#050608'; c.beginPath(); c.arc(q[0], q[1], mr, 0, 6.2832); c.fill(); }
  // Diamond ring / Baily's beads: the last sliver of Sun flares just before and after totality.
  if (q && !E.total && !E.annular && E.cover > 0.985) {
    const dx = p[0] - q[0], dy = p[1] - q[1], n = Math.hypot(dx, dy) || 1, bx = p[0] + dx / n * rad, by = p[1] + dy / n * rad;
    const gr = rad * (0.6 + 2.5 * (1 - E.cover) / 0.015), d2 = c.createRadialGradient(bx, by, 0, bx, by, gr);
    d2.addColorStop(0, 'rgba(255,255,255,1)'); d2.addColorStop(0.15, 'rgba(255,250,235,0.85)'); d2.addColorStop(1, 'rgba(255,240,210,0)');
    c.fillStyle = d2; c.beginPath(); c.arc(bx, by, gr, 0, 6.2832); c.fill();
  }
  if (S.show.labels) {
    const t = E.total ? 'Total solar eclipse' : E.annular ? 'Annular solar eclipse' : `Partial solar eclipse · ${Math.round(E.cover * 100)}% covered`;
    label(c, t, p[0] + rad * 1.4 + 8, p[1] - rad * 0.6, '#ffe7b0');
  }
}
// The corona at totality, built like a long-exposure photograph:
//  - brightness falls off with distance from the Sun by Baumbach's measured profile (K + F corona), shown on a log
//    scale the way the eye and a processed photo see it;
//  - helmet streamers near the Sun's equator (broad at the base, drawing out into thin rays several radii long) and
//    short, fine plumes at the poles, oriented by the Sun's real rotation axis for that date;
//  - fine radial striations throughout; a thin red chromosphere and a few prominences at the limb.
// The streamer pattern is seeded by the day, so it holds still while you scrub through totality. The image only
// depends on the disc size, the axis and the day, so it's cached and redrawn only when one of those changes.
const CORONA = { key: '', can: document.createElement('canvas') };
function coronaNoise(seed, n) {               // smooth periodic 1-D noise, n samples around the circle
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, out = new Float32Array(n);
  for (const [f, a] of [[6, 1], [17, 0.6], [45, 0.45], [120, 0.35], [300, 0.25]]) {
    const ph = Array.from({ length: f }, rnd);
    for (let i = 0; i < n; i++) {
      const x = i / n * f, k = Math.floor(x), t = x - k, u = t * t * (3 - 2 * t);
      out[i] += a * (ph[k % f] * (1 - u) + ph[(k + 1) % f] * u - 0.5);
    }
  }
  return out;
}
function coronaImage(rad, axisAng, day, prom) {
  const R = Math.max(6, rad), ext = 5.5, half = Math.ceil(R * ext), size = 2 * half;
  const key = `${Math.round(R * 2)}|${axisAng.toFixed(2)}|${day}|${prom}`;
  if (CORONA.key === key) return { can: CORONA.can, half };
  // Render at no more than ~900 px across; drawImage scales it up.
  const k = Math.min(1, 900 / size), n = Math.max(32, Math.round(size * k)), cv = CORONA.can; cv.width = cv.height = n;
  const g = cv.getContext('2d'), img = g.createImageData(n, n), D = img.data;
  let s = day * 7919 + 17; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  // Streamers: 4-7 helmets within ~35 degrees of the solar equator, each its own length and brightness.
  const helm = [];
  const nh = 4 + Math.floor(rnd() * 4);
  for (let i = 0; i < nh; i++) {
    const side = i % 2 ? Math.PI : 0, lat = (rnd() - 0.5) * 70 * D2R;
    helm.push({ th: side + (side ? -lat : lat) + Math.PI / 2, a: 0.6 + rnd() * 1.1, len: 2.2 + rnd() * 3.2, w: 0.16 + rnd() * 0.22, bend: (rnd() - 0.5) * 0.25 });
  }
  const NN = 4096, fil = coronaNoise(day * 31 + 7, NN), fil2 = coronaNoise(day * 57 + 3, NN), plume = coronaNoise(day * 91 + 5, NN);
  const I1 = 0.0532 + 1.425 + 2.565;                     // Baumbach at the limb
  const sc = 1 / (k * R);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const dx = (i + 0.5 - n / 2) * sc, dy = (j + 0.5 - n / 2) * sc, r = Math.hypot(dx, dy);
    if (r < 0.98 || r > ext) continue;
    // Angle from the Sun's north pole (screen), 0..2pi.
    let th = Math.atan2(dx, -dy) - axisAng; th -= Math.floor(th / 6.2832) * 6.2832;
    const lat = Math.abs(Math.cos(th));                  // 1 at the poles, 0 at the equator
    let I = 0.0532 * r ** -2.5 + 1.425 * r ** -7 + 2.565 * r ** -17;
    I *= 1 - 0.45 * lat ** 2;                            // the corona is thinner over the poles
    // Helmets: broad near the Sun, narrowing to a ray; they keep the brightness up far out.
    let st = 0;
    for (const h of helm) {
      let dth = th - h.th - h.bend * (r - 1) / r; dth -= Math.round(dth / 6.2832) * 6.2832;
      const w = h.w * Math.max(0.07, Math.min(1, 1.35 / (r + 0.15)) ** 2.3);   // a helmet, then a thin pointed ray
      st += h.a * Math.exp(-(dth * dth) / (2 * w * w)) * Math.exp(-Math.max(0, r - 1.2) / h.len);
    }
    I += 0.35 * st * r ** -2.4;
    // Polar plumes: short, fine, straight rays.
    const pi = Math.floor(th / 6.2832 * NN) % NN;
    I *= 1 + lat ** 4 * Math.max(0, plume[pi] * 2.2) * Math.exp(-(r - 1) / 0.9);
    // Fine striation everywhere, drifting slowly with radius so the strands aren't perfectly straight.
    const t = Math.min(1, (r - 1) / 4), fi = (pi + Math.round(t * 40)) % NN;
    I *= 1 + 0.55 * (fil[fi] * (1 - t) + fil2[pi] * t);
    // Log display: the eye and a processed photo both compress this huge range.
    let v = 1 + Math.log10(Math.max(I, 1e-9) / I1) / 3.4;
    v = v <= 0 ? 0 : v ** 1.35;
    const edge = Math.min(1, (ext - r) / 1.5);          // fade out at the image edge
    v *= edge;
    const o = (j * n + i) * 4, warm = Math.max(0, 1 - (r - 1) * 6) * 0.06;   // a touch warmer right at the limb
    D[o] = 255 * Math.min(1, v * (1 + warm)); D[o + 1] = 255 * Math.min(1, v * 0.99); D[o + 2] = 255 * Math.min(1, v * (1.03 - warm));
    D[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  CORONA.key = key;
  return { can: cv, half };
}
function drawCorona(c, p, rad, env, E, P0) {
  const a = E.total ? 1 : smooth(0.97, 1, E.cover) * 0.45;
  // The Sun's north pole on screen, from its rotation axis.
  let axisAng = 0;
  try {
    const ax = A.RotationAxis('Sun', A.MakeTime(env.date)), pv = radec2vec(ax.ra * 15, ax.dec);
    const pe = hor2enu(mul(env.eqj2hor, pv));
    const se = env.sunEnu, q = P0 && P0.project(norm(se.map((v, i) => v + 0.01 * pe[i])));
    if (q) axisAng = Math.atan2(q[0] - p[0], -(q[1] - p[1]));
  } catch (e) { /* keep 0 */ }
  const day = Math.floor(env.date.getTime() / 864e5);
  const { can, half } = coronaImage(rad, axisAng, day, 0);
  const S2 = half * rad / Math.max(6, rad);
  c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = a;
  c.drawImage(can, p[0] - S2, p[1] - S2, 2 * S2, 2 * S2);
  c.restore();
  if (!E.total) return;
  // Chromosphere and prominences: drawn past the solar limb; the Moon's silhouette (drawn next) covers all but the
  // parts that peek out beyond its edge.
  let s = day * 4421 + 9; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  c.save();
  c.strokeStyle = 'rgba(255,70,110,0.9)'; c.lineWidth = Math.max(1, rad * 0.025);
  c.beginPath(); c.arc(p[0], p[1], rad * 1.01, 0, 6.2832); c.stroke();
  for (let i = 0; i < 6; i++) {
    const ang = rnd() * 6.2832, h = rad * (0.09 + rnd() * 0.12), w = rad * (0.03 + rnd() * 0.06);
    const x = p[0] + Math.sin(ang) * (rad + h * 0.4), y = p[1] - Math.cos(ang) * (rad + h * 0.4);
    c.save(); c.translate(x, y); c.rotate(ang);
    const pg = c.createRadialGradient(0, 0, 0, 0, 0, Math.max(h, w));
    pg.addColorStop(0, 'rgba(255,95,135,0.95)'); pg.addColorStop(0.6, 'rgba(255,70,120,0.55)'); pg.addColorStop(1, 'rgba(255,60,110,0)');
    c.fillStyle = pg; c.beginPath(); c.ellipse(0, 0, w, h, 0, 0, 6.2832); c.fill();
    c.restore();
  }
  c.restore();
}
function drawGC(c, P, env) {
  if (!S.show.labels) return;
  const p = P.project(altaz2enu(env.gc.alt, env.gc.az));
  if (!onScreen(p)) return;
  c.strokeStyle = 'rgba(255,210,140,0.75)'; c.lineWidth = 1; c.beginPath();
  c.arc(p[0], p[1], 7, 0, 6.2832); c.moveTo(p[0] - 12, p[1]); c.lineTo(p[0] - 4, p[1]); c.moveTo(p[0] + 4, p[1]); c.lineTo(p[0] + 12, p[1]); c.stroke();
  label(c, 'Galactic Center', p[0] + 12, p[1] - 8, '#ffd8a0');
}
function drawCompass(c, P) {
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  c.textAlign = 'center';
  for (let az = 0; az < 360; az += 5) {
    const p = P.project(altaz2enu(0, az));
    if (!onScreen(p)) continue;
    const big = az % 45 === 0, mid = az % 15 === 0;
    c.strokeStyle = 'rgba(200,215,240,0.6)'; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(p[0], p[1] + (big ? 10 : mid ? 6 : 3)); c.stroke();
    if (big || mid) {
      c.font = big ? 'bold 13px Segoe UI' : '11px Segoe UI';
      const t = big ? names[az] : String(az);
      c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,0.6)'; c.strokeText(t, p[0], p[1] + (big ? 24 : 18));
      c.fillStyle = big ? '#ffffff' : 'rgba(200,215,240,0.75)'; c.fillText(t, p[0], p[1] + (big ? 24 : 18));
    }
  }
}
const EXPLORE = () => S.mode === 'explore';
function drawFrame(c, V) {
  if (EXPLORE()) { drawTargetTag(c, W / 2, 26); return; }   // Explore: no frame, just the sky (and what it's following)
  const Q = V.corners;
  c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath();
  c.rect(0, 0, W, H); c.moveTo(...Q[0]); for (const q of Q.slice(1)) c.lineTo(...q); c.closePath(); c.fill('evenodd');
  c.save(); c.translate(W / 2, H / 2); c.rotate(V.rot * D2R);
  const x0 = -V.fw / 2, y0 = -V.fh / 2;
  c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 1; c.strokeRect(x0 + 0.5, y0 + 0.5, V.fw - 1, V.fh - 1);
  c.strokeStyle = 'rgba(255,255,255,0.12)'; c.beginPath();
  for (let i = 1; i < 3; i++) {
    c.moveTo(x0 + V.fw * i / 3, y0); c.lineTo(x0 + V.fw * i / 3, -y0);
    c.moveTo(x0, y0 + V.fh * i / 3); c.lineTo(-x0, y0 + V.fh * i / 3);
  }
  c.stroke();
  if (CONSOLE_ON()) {                                  // console look: amber corner brackets and tick marks along the edges
    const L = Math.min(22, V.fw / 6, V.fh / 6);
    c.strokeStyle = LOOK_INK()[0]; c.lineWidth = 2.5; c.lineCap = TERM_ON() ? 'square' : 'round'; c.beginPath();
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const px = sx * V.fw / 2, py = sy * V.fh / 2;
      c.moveTo(px - sx * L, py); c.lineTo(px, py); c.lineTo(px, py - sy * L);
    }
    c.stroke();
    c.strokeStyle = TERM_ON() ? (document.body.classList.contains('red') ? 'rgba(120,120,120,0.6)' : 'rgba(77,255,136,0.45)') : 'rgba(180,162,240,0.55)'; c.lineWidth = 1; c.beginPath();
    for (let i = 1; i < 10; i++) {
      const tx = x0 + V.fw * i / 10, ty = y0 + V.fh * i / 10, t = i === 5 ? 9 : 4;
      c.moveTo(tx, y0); c.lineTo(tx, y0 + t); c.moveTo(tx, -y0); c.lineTo(tx, -y0 - t);
      c.moveTo(x0, ty); c.lineTo(x0 + t, ty); c.moveTo(-x0, ty); c.lineTo(-x0 - t, ty);
    }
    c.stroke(); c.lineCap = 'butt';
  }
  c.restore();
  // Corner grips: drag one round to turn the frame.
  if (!VF.on) {
    c.fillStyle = 'rgba(12,17,30,0.7)'; c.strokeStyle = 'rgba(200,215,255,0.8)'; c.lineWidth = 1.5;
    for (const q of V.corners) { c.beginPath(); c.arc(q[0], q[1], IS_TOUCH ? 6 : 4.5, 0, 2 * Math.PI); c.fill(); c.stroke(); }
  }
  // Turned: the angle sits by the frame's top corner; tap it to straighten.
  if (V.rot) {
    const [hx, hy] = V.handle, t = `⟲ ${V.rot > 0 ? '+' : ''}${(+V.rot).toFixed(1)}°`;
    c.font = '600 12px Segoe UI'; const tw = c.measureText(t).width;
    c.fillStyle = 'rgba(12,17,30,0.78)'; c.strokeStyle = 'rgba(160,190,255,0.6)'; c.lineWidth = 1;
    c.beginPath(); c.roundRect(hx - tw / 2 - 8, hy - 11, tw + 16, 22, 11); c.fill(); c.stroke();
    c.fillStyle = '#cfe0ff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, hx, hy + 0.5);
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  }
  // The target's name, centred on top of the frame (tap it to stop following).
  {
    const r = V.rot * D2R, mx = (V.corners[0][0] + V.corners[1][0]) / 2, my = (V.corners[0][1] + V.corners[1][1]) / 2;
    drawTargetTag(c, mx + Math.sin(r) * 18, my - Math.cos(r) * 18);
  }
  // The frame's field of view, on the frame itself.
  drawFrameInfo(c, V);
}
function drawTargetTag(c, hx, hy) {
  TARGET_HIT = null;
  if (TARGET && !VF.on) {
    const t = `◎ ${TARGET.name}${TARGET.below ? ' · below horizon' : ''}`;
    c.font = '600 12px Segoe UI'; const tw = c.measureText(t).width;
    c.fillStyle = TERM_ON() ? 'rgba(0,14,6,0.85)' : 'rgba(12,17,30,0.8)'; c.strokeStyle = LOOK_INK()[0]; c.lineWidth = 1;
    c.beginPath(); c.roundRect(hx - tw / 2 - 9, hy - 11, tw + 18, 22, TERM_ON() ? 0 : 11); c.fill(); c.stroke();
    c.fillStyle = LOOK_INK()[2]; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, hx, hy + 0.5);
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    TARGET_HIT = [hx, hy, tw / 2 + 9];
  }
}
function drawFrameInfo(c, V) {   // the frame's field of view on the frame, and the centre mark
  c.font = '12px Segoe UI'; c.textAlign = 'right'; c.textBaseline = 'bottom';
  c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,0.6)'; c.fillStyle = 'rgba(235,240,250,0.85)';
  const ft = `${fmtAng(V.hfov)} × ${fmtAng(V.vfov)}`;
  const tx = Math.max(...V.corners.map(q => q[0])) - (V.rot ? 28 : 6), ty = Math.min(...V.corners.map(q => q[1])) - 4;
  c.strokeText(ft, tx, ty); c.fillText(ft, tx, ty);
  c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  const cx = W / 2, cy = H / 2;
  if (CONSOLE_ON()) {                                  // a ranging reticle: a gapped ring and a centre dot
    c.strokeStyle = LOOK_INK()[1]; c.lineWidth = 1.2; c.beginPath();
    for (let k = 0; k < 4; k++) { c.moveTo(cx + 11 * Math.cos(k * Math.PI / 2 + 0.35), cy + 11 * Math.sin(k * Math.PI / 2 + 0.35)); c.arc(cx, cy, 11, k * Math.PI / 2 + 0.35, k * Math.PI / 2 + 1.22); }
    c.moveTo(cx - 18, cy); c.lineTo(cx - 13, cy); c.moveTo(cx + 13, cy); c.lineTo(cx + 18, cy); c.moveTo(cx, cy - 18); c.lineTo(cx, cy - 13); c.moveTo(cx, cy + 13); c.lineTo(cx, cy + 18);
    c.stroke(); c.fillStyle = LOOK_INK()[1]; c.beginPath(); c.arc(cx, cy, 1.6, 0, 6.2832); c.fill();
  } else { c.strokeStyle = 'rgba(255,255,255,0.4)'; c.beginPath(); c.moveTo(cx - 6, cy); c.lineTo(cx + 6, cy); c.moveTo(cx, cy - 6); c.lineTo(cx, cy + 6); c.stroke(); }
}

function render(step, useFine) {
  const env = computeEnv(currentDate()), V = view();
  if (TARGET && !SKY_ANIM && !VF.on) {                 // follow the target to where it is at this time
    const aa = targetAim(env);
    if (aa) {
      TARGET.below = aa.alt < 0;
      S.az = +((aa.az % 360 + 360) % 360).toFixed(6); S.alt = +clamp(aa.alt, -30, 90).toFixed(6);
      $('az').value = S.az.toFixed(1); $('alt').value = S.alt.toFixed(1); $('azSlider').value = S.az; $('altSlider').value = S.alt;
    }
  }
  const P = makeProj(S.az, S.alt, V.fpx, W / 2, H / 2);
  lastEnv = env; lastView = V; RSTEP = step;
  DFADE = detailFade(P);
  detailPrepare(P, env, step);
  if (!useFine) paintBackground(P, env, step);
  const bgC = useFine ? fbCan : bgCan, grC = useFine ? fgCan : grCan;
  const c = sctx;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.imageSmoothingEnabled = true;
  c.drawImage(bgC, 0, 0, bgC.width * step, bgC.height * step);
  drawDetail(c, P, env, DFADE);
  detailRequest(P, env);
  if (S.show.grid) drawGrid(c, P);
  if (CAT.ready && S.show.lines) drawLines(c, P, env);
  if (CAT.ready && S.show.stars) drawStars(c, P, env);
  if (S.show.stars) drawGaia(c, P, env);
  drawGC(c, P, env);
  if (S.show.planets) drawPlanets(c, P, env);
  if (S.show.dso) drawDSO(c, P, env);
  drawSun(c, P, env);
  drawMoon(c, P, env);
  if (!G3D.active) c.drawImage(grC, 0, 0, grC.width * step, grC.height * step);
  const o = octx;
  o.setTransform(dpr, 0, 0, dpr, 0, 0);
  o.clearRect(0, 0, W, H);
  drawCompass(o, P);
  drawFrame(o, V);
  if (typeof drawSolved === 'function') drawSolved(c, o, P, env);
  g3dSync(V, env);
  updateHud(env, V);
  updateMapOverlay(env, V);
  if (needNight) computeNight();
  drawTimeline();
  updateInfoNow(env);
}

let rafPending = false, fastPending = false, refineTimer = 0;
// Coarse while you drag or scroll, medium once you pause, then the sliced full-resolution pass once the view settles.
function requestRender(fast) {
  fineToken++;                                   // anything new cancels a full-resolution pass in progress
  fastPending = fastPending || !!fast;
  if (rafPending) return;
  rafPending = true;
  requestAnimationFrame(() => {
    rafPending = false;
    const step = fastPending ? 4 : 2; fastPending = false;
    try { render(step); } catch (e) { console.error(e); setStatus('Error: ' + e.message); }
    clearTimeout(refineTimer);
    if (step === 4) refineTimer = setTimeout(() => { if (!drag) requestRender(false); }, 120);
    else refineTimer = setTimeout(startFine, 300);
  });
}
function setStatus(t) { $('status').textContent = t; }

// ---------------------------------------------------------------- HUD and info
function updateHud(env, V) {
  const npf = (35 * S.aperture + 30 * S.pitch) / S.focal;
  const crop = 43.27 / Math.hypot(SENSORS[S.sensor].w, SENSORS[S.sensor].h);
  const r500 = 500 / (S.focal * crop);
  lensBarMark();
  // Tap the box to fold it to one line (date, lens, exposure) or open it again.
  $('hud').innerHTML =
    `<div class="hLine"><span><b>${localStr(env.date, true)}</b> <span class="hTz">(${tzLabel()})</span>` +
    (EXPLORE() ? `</span><span class="hFold"></span></div><div class="hMore">` +
      `Aim az ${S.az.toFixed(1)}° · tilt ${S.alt.toFixed(1)}° · screen shows ${fmtAng(2 * Math.atan(W / 2 / V.fpx) * R2D)} × ${fmtAng(2 * Math.atan(H / 2 / V.fpx) * R2D)}</div>` :
    `<span class="hMini"> · ${S.focal} mm · NPF ${fmtSec(npf)}</span></span><span class="hFold"></span></div><div class="hMore">` +
    `${S.focal} mm · f/${S.aperture}${S.rot ? ` · frame turned ${(+S.rot).toFixed(1)}°` : ''} · FOV ${fmtAng(V.hfov)} × ${fmtAng(V.vfov)} (diag ${fmtAng(V.dfov)})<br>` +
    `Aim az ${S.az.toFixed(1)}° · tilt ${S.alt.toFixed(1)}° · screen shows ${fmtAng(2 * Math.atan(W / 2 / V.fpx) * R2D)} × ${fmtAng(2 * Math.atan(H / 2 / V.fpx) * R2D)}<br>` +
    `Max exposure for pinpoint stars: NPF ${fmtSec(npf)} · 500 rule ${fmtSec(r500)}</div>`);
  $('timeReadout').textContent = `${localStr(env.date, true)} (${tzLabel()})`;
}
function updateInfoNow(env) {
  const vis = env.planets.filter(p => p.alt > horizonAt(p.az) && p.mag < env.limMag + 1)
    .map(p => `${p.name} ${p.alt.toFixed(0)}°/${p.az.toFixed(0)}°`).join(', ') || 'none';
  const moonVis = env.moon.alt > horizonAt(env.moon.az);
  const gcVis = env.gc.alt > horizonAt(env.gc.az);
  $('infoNow').innerHTML =
    `<div><span class="k">Sun</span> ${env.sun.alt.toFixed(1)}° · <span class="k">sky</span> ${skyState(env.sun.alt)}</div>` +
    `<div><span class="k">Moon</span> alt ${env.moon.alt.toFixed(1)}° az ${env.moon.az.toFixed(1)}° ${moonVis ? '(up)' : '(below skyline)'}</div>` +
    `<div><span class="k">Galactic Center</span> alt ${env.gc.alt.toFixed(1)}° az ${env.gc.az.toFixed(1)}° ${gcVis ? '(up)' : '(below skyline)'}</div>` +
    `<div><span class="k">Planets up (alt/az)</span> ${vis}</div>`;
}
function skyState(s) {
  if (s > 0) return 'day';
  if (s > -6) return 'civil twilight';
  if (s > -12) return 'nautical twilight';
  if (s > -18) return 'astronomical twilight';
  return 'full dark';
}
function phaseName(a) {
  if (a < 6 || a > 354) return 'New moon';
  if (a < 84) return 'Waxing crescent';
  if (a < 96) return 'First quarter';
  if (a < 174) return 'Waxing gibbous';
  if (a < 186) return 'Full moon';
  if (a < 264) return 'Waning gibbous';
  if (a < 276) return 'Last quarter';
  return 'Waning crescent';
}

// ---------------------------------------------------------------- the night: samples, timeline and summary
let needNight = true, NIGHT = null;
const STEP_MIN = 5, NS = 1440 / STEP_MIN + 1;
function computeNight() {
  needNight = false;
  const t0 = noonUTCms(), obs = observer();
  const N = { sun: new Float32Array(NS), moon: new Float32Array(NS), gc: new Float32Array(NS), gcAz: new Float32Array(NS), gcClear: new Uint8Array(NS), dark: new Uint8Array(NS) };
  for (let i = 0; i < NS; i++) {
    const d = new Date(t0 + i * STEP_MIN * 60000);
    const sun = bodyHor('Sun', d, obs), moon = bodyHor('Moon', d, obs);
    const gc = enu2altaz(hor2enu(mul(rotMat(A.Rotation_EQJ_HOR(A.MakeTime(d), obs)), GC_VEC)));
    N.sun[i] = sun.alt; N.moon[i] = moon.alt - horizonAt(moon.az); N.gc[i] = gc.alt; N.gcAz[i] = gc.az;
    N.gcClear[i] = gc.alt > Math.max(0, horizonAt(gc.az)) + 3 ? 1 : 0;
  }
  const mid = new Date(t0 + 720 * 60000);
  N.moonFrac = A.Illumination('Moon', mid).phase_fraction;
  N.phase = A.MoonPhase(mid);
  for (let i = 0; i < NS; i++) N.dark[i] = N.sun[i] < -18 && (N.moon[i] < 0 || N.moonFrac < 0.04) ? 1 : 0;
  NIGHT = N;

  const start = new Date(t0), q = fn => { try { const r = fn(); return r ? r.date : null; } catch (e) { return null; } };
  const ev = {
    sunset: q(() => A.SearchRiseSet('Sun', obs, -1, start, 1)),
    civil: q(() => A.SearchAltitude('Sun', obs, -1, start, 1, -6)),
    naut: q(() => A.SearchAltitude('Sun', obs, -1, start, 1, -12)),
    astro: q(() => A.SearchAltitude('Sun', obs, -1, start, 1, -18)),
    astroEnd: q(() => A.SearchAltitude('Sun', obs, +1, start, 1, -18)),
    sunrise: q(() => A.SearchRiseSet('Sun', obs, +1, start, 1)),
    moonrise: q(() => A.SearchRiseSet('Moon', obs, +1, start, 1)),
    moonset: q(() => A.SearchRiseSet('Moon', obs, -1, start, 1)),
  };
  const ranges = flags => {
    const out = []; let s = -1;
    for (let i = 0; i <= NS; i++) {
      const on = i < NS && flags(i);
      if (on && s < 0) s = i;
      if (!on && s >= 0) { out.push([s, i - 1]); s = -1; }
    }
    return out;
  };
  const fmtR = rs => rs.length ? rs.map(([a, b]) => `${localStr(new Date(t0 + a * STEP_MIN * 60000))}–${localStr(new Date(t0 + b * STEP_MIN * 60000))}`).join(', ') : 'none tonight';
  const darkR = ranges(i => N.dark[i]);
  const coreR = ranges(i => N.dark[i] && N.gcClear[i]);
  let best = -1;
  for (let i = 0; i < NS; i++) if (N.dark[i] && N.gcClear[i] && (best < 0 || N.gc[i] > N.gc[best])) best = i;
  const bestTxt = best >= 0 ? ` · highest ${N.gc[best].toFixed(0)}° at ${localStr(new Date(t0 + best * STEP_MIN * 60000))}, az ${N.gcAz[best].toFixed(0)}°` : '';
  $('infoNight').innerHTML =
    `<div><span class="k">Sun</span> sets ${localStr(ev.sunset)} · civil ${localStr(ev.civil)} · nautical ${localStr(ev.naut)} · dark ${localStr(ev.astro)} → ${localStr(ev.astroEnd)} · rises ${localStr(ev.sunrise)}</div>` +
    `<div><span class="k">Moon</span> ${Math.round(N.moonFrac * 100)}% ${phaseName(N.phase)} · rises ${localStr(ev.moonrise)} · sets ${localStr(ev.moonset)}</div>` +
    `<div><span class="k">Dark sky (no Sun, no Moon)</span> ${fmtR(darkR)}</div>` +
    `<div><span class="k">Milky Way core clear of the skyline in dark sky</span> ${fmtR(coreR)}${bestTxt}</div>` +
    `<div id="cloudLine"></div>`;
  cloudLine(); cloudEnsure();
}

// ---------------------------------------------------------------- cloud forecast (Open-Meteo, free, no key; 16 days ahead)
const CLOUD = { key: '', at: 0, t0: 0, total: null, low: null, mid: null, high: null, busy: false, err: false };
function cloudEnsure() {
  const key = S.lat.toFixed(2) + ',' + S.lon.toFixed(2);
  if (CLOUD.busy || (CLOUD.key === key && Date.now() - CLOUD.at < 3600000)) return;
  CLOUD.busy = true;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${S.lat.toFixed(3)}&longitude=${S.lon.toFixed(3)}` +
    '&hourly=cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high&timezone=GMT&past_days=1&forecast_days=16';
  fetch(url).then(r => r.json()).then(d => {
    const h = d.hourly; if (!h || !h.time) throw new Error('no data');
    Object.assign(CLOUD, { key, at: Date.now(), t0: Date.parse(h.time[0] + 'Z'), total: h.cloud_cover, low: h.cloud_cover_low, mid: h.cloud_cover_mid, high: h.cloud_cover_high, err: false });
  }).catch(() => { CLOUD.err = true; CLOUD.key = key; CLOUD.at = Date.now() - 3300000; })   // try again in 5 minutes
    .finally(() => { CLOUD.busy = false; cloudLine(); drawTimeline(); });
}
// Cloud cover (0-100) at a time, or null outside the forecast.
function cloudAt(ms, arr = CLOUD.total) {
  if (!arr || CLOUD.key !== S.lat.toFixed(2) + ',' + S.lon.toFixed(2)) return null;
  const f = (ms - CLOUD.t0) / 3600000, i = Math.floor(f);
  if (i < 0 || i + 1 >= arr.length || arr[i] == null || arr[i + 1] == null) return null;
  return arr[i] + (arr[i + 1] - arr[i]) * (f - i);
}
function cloudLine() {
  const el = $('cloudLine'); if (!el || !NIGHT) return;
  const t0 = noonUTCms(), N = NIGHT, pick = [];
  for (let i = 0; i < NS; i++) if (N.dark[i] || N.sun[i] < -12) pick.push(t0 + i * STEP_MIN * 60000);
  const avg = arr => { let s = 0, n = 0; for (const t of pick) { const v = cloudAt(t, arr); if (v != null) { s += v; n++; } } return n ? s / n : null; };
  const tot = avg(CLOUD.total);
  let txt;
  if (tot == null) txt = CLOUD.busy ? 'loading the forecast…' : CLOUD.err ? 'forecast unavailable (offline?)' : 'no forecast for this night (it covers the next 16 days)';
  else {
    const word = tot < 10 ? 'clear' : tot < 30 ? 'mostly clear' : tot < 60 ? 'partly cloudy' : tot < 85 ? 'mostly cloudy' : 'overcast';
    txt = `<b>${word}</b>, ${Math.round(tot)}% through the dark hours (low ${Math.round(avg(CLOUD.low))}% · mid ${Math.round(avg(CLOUD.mid))}% · high ${Math.round(avg(CLOUD.high))}%)`;
    const now = cloudAt(currentDate().getTime());
    if (now != null) txt += ` · ${Math.round(now)}% at the timeline's time`;
  }
  el.innerHTML = `<span class="k">Clouds</span> ${txt}`;
}

const tl = $('timeline'), tctx = tl.getContext('2d');
function drawTimeline() {
  const w = tl.clientWidth, h = tl.clientHeight;
  if (tl.width !== Math.round(w * dpr) || tl.height !== Math.round(h * dpr)) { tl.width = Math.round(w * dpr); tl.height = Math.round(h * dpr); }
  const c = tctx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
  if (!NIGHT) return;
  const phone = document.body.classList.contains('phone');
  const N = NIGHT, x = i => i / (NS - 1) * w, top = phone ? 4 : 16, bot = h - 16;
  for (let i = 0; i < NS - 1; i++) {
    const s = N.sun[i];
    c.fillStyle = s > 0 ? '#5d86bd' : s > -6 ? '#3a5584' : s > -12 ? '#233159' : s > -18 ? '#141b36' : '#05070f';
    c.fillRect(x(i), top, x(i + 1) - x(i) + 1, bot - top);
    if (N.moon[i] > 0) { c.fillStyle = `rgba(235,225,180,${0.15 + 0.6 * N.moonFrac})`; c.fillRect(x(i), top, x(i + 1) - x(i) + 1, 6); }
    if (N.dark[i]) { c.fillStyle = N.gcClear[i] ? '#e0b45a' : '#2f8f7a'; c.fillRect(x(i), bot - 5, x(i + 1) - x(i) + 1, 5); }
  }
  // Forecast cloud cover: a grey veil over the hours, darker grey for more cloud, and a strip under the Moon's.
  const t0 = noonUTCms();
  for (let i = 0; i < NS - 1; i++) {
    const cc = cloudAt(t0 + i * STEP_MIN * 60000); if (cc == null) continue;
    const k = cc / 100, xi = x(i), wi = x(i + 1) - xi + 1;
    c.fillStyle = `rgba(150,160,180,${0.32 * k})`; c.fillRect(xi, top + 6, wi, bot - top - 11);
    c.fillStyle = `rgba(215,222,235,${0.15 + 0.75 * k})`; c.fillRect(xi, top + 7, wi, 5);
  }
  c.strokeStyle = ORANGE() ? '#ffcf80' : '#9cc8ff'; c.lineWidth = 1.5; c.beginPath();
  let pen = false;
  for (let i = 0; i < NS; i++) {
    const g = N.gc[i];
    if (g < 0) { pen = false; continue; }
    const y = bot - 6 - g / 90 * (bot - top - 12);
    if (!pen) { c.moveTo(x(i), y); pen = true; } else c.lineTo(x(i), y);
  }
  c.stroke();
  c.font = phone ? '12px system-ui' : '11px Segoe UI'; c.textAlign = 'center'; c.fillStyle = '#8a93a8';
  for (let m = phone ? 180 : 0; m <= (phone ? 1260 : 1440); m += phone ? 180 : 120) { const t = (12 + m / 60) % 24; c.fillText(String(t).padStart(2, '0') + ':00', clamp(m / 1440 * w, 18, w - 18), h - 3); }
  c.textAlign = 'left'; c.fillStyle = '#8a93a8';
  if (!phone) c.fillText('Top: Moon up, then clouds (brighter = cloudier) · line: Galactic Center altitude · bottom: dark sky (teal), core in dark sky (gold)', 6, 11);
  const cx = S.minutes / 1440 * w;
  c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(cx, top - 2); c.lineTo(cx, bot + 2); c.stroke();
}
function timelineSet(e) {
  const r = tl.getBoundingClientRect();
  S.minutes = Math.round(clamp((e.clientX - r.left) / r.width) * 1440 / 5) * 5;
  syncInputs(); requestRender(true);
}
// Desktop: the time follows the pointer. Phone (touch): the strip is a jog wheel. A tap jumps to that time; a drag
// moves the time by how far the finger slides (one screen width = 4 hours), so it can be set to the minute. A bubble
// above the strip shows the time while the finger hides it, and the phone ticks at each hour.
let tlDrag = null;
const tlBub = document.createElement('div'); tlBub.id = 'tlBubble'; document.body.appendChild(tlBub);
function tlBubble(show) {
  if (!show) { tlBub.style.display = 'none'; return; }
  const r = tl.getBoundingClientRect(), m = (720 + Math.round(S.minutes)) % 1440;
  tlBub.textContent = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  tlBub.style.display = 'block';
  tlBub.style.left = clamp(r.left + S.minutes / 1440 * r.width, r.left + 34, r.right - 34) + 'px';
  tlBub.style.top = (r.top - 44) + 'px';
}
tl.addEventListener('pointerdown', e => {
  const touch = e.pointerType !== 'mouse';
  tlDrag = { touch, x: e.clientX, m: S.minutes, moved: false, hour: Math.floor(S.minutes / 60) };
  try { tl.setPointerCapture(e.pointerId); } catch (err) {}
  if (!touch) timelineSet(e); else tlBubble(true);
});
tl.addEventListener('pointermove', e => {
  const d = tlDrag; if (!d) return;
  if (!d.touch) { timelineSet(e); return; }
  const dx = e.clientX - d.x;
  if (!d.moved && Math.abs(dx) < 6) return;
  d.moved = true;
  S.minutes = Math.round(clamp(d.m + dx / window.innerWidth * 240, 0, 1440));
  const hr = Math.floor(S.minutes / 60);
  if (hr !== d.hour) { d.hour = hr; if (navigator.vibrate) try { navigator.vibrate(6); } catch (err) {} }
  syncInputs(); requestRender(true); tlBubble(true);
});
function tlEnd(e, cancel) {
  const d = tlDrag; tlDrag = null; if (!d) return;
  if (d.touch && !d.moved && !cancel) timelineSet(e);
  if (d.touch) { tlBubble(true); setTimeout(() => { if (!tlDrag) tlBubble(false); }, 700); }
  save();
}
tl.addEventListener('pointerup', e => tlEnd(e, false));
tl.addEventListener('pointercancel', e => tlEnd(e, true));

// ---------------------------------------------------------------- map
const map = L.map('map', { zoomControl: true }).setView([S.lat, S.lon], 12);
const imagery = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, crossOrigin: true, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' });
const places = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, crossOrigin: true });
const topo = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', { maxZoom: 17, crossOrigin: true, attribution: '© OpenStreetMap contributors, SRTM, OpenTopoMap' });
const streets = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, crossOrigin: true, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' });
const satellite = L.layerGroup([imagery, places]).addTo(map);
// Building footprints near the camera, coloured by height (the same ones that go into the skyline).
const bldLayer = L.layerGroup(), bldRender = L.canvas({ padding: 0.3 });     // canvas: thousands of footprints stay quick on a phone
function drawBldMap() {
  bldLayer.clearLayers(); if (!map.hasLayer(bldLayer)) return;
  for (const { poly, top } of BLD.feats) {
    const t = clamp(Math.log(top / 4) / Math.log(60));
    L.polygon(poly.map(r => r.map(([lo, la]) => [la, lo])), { color: `hsl(${200 - 170 * t},80%,${55 + 10 * t}%)`, weight: 1, fillOpacity: 0.35, interactive: true, renderer: bldRender })
      .bindTooltip(`${Math.round(top)} m tall`, { sticky: true }).addTo(bldLayer);
  }
}
map.on('overlayadd', e => { if (e.layer === bldLayer) drawBldMap(); });
const layersCtl = L.control.layers({ Satellite: satellite, Streets: streets, Topographic: topo },
  {}, { position: 'topright' }).addTo(map);
// Remember the map style.
map.on('baselayerchange', e => localStorage.setItem('nsp.base', e.name));
{ const b = localStorage.getItem('nsp.base'), m = { Streets: streets, Topographic: topo }; if (m[b]) { map.removeLayer(satellite); m[b].addTo(map); } }
const marker = L.marker([S.lat, S.lon], { draggable: true }).addTo(map);
const wedge = L.polygon([], { color: document.body.classList.contains('orange') ? '#ffd166' : '#7fc0ff', weight: 1, fillOpacity: 0.18 }).addTo(map);
const moonLine = L.polyline([], { color: '#e8e6dc', weight: 2, dashArray: '6 6' }).addTo(map);
const gcLine = L.polyline([], { color: '#ffb347', weight: 2, dashArray: '2 6' }).addTo(map);
const sunLine = L.polyline([], { color: '#ff7b3a', weight: 2, dashArray: '6 3' }).addTo(map);

function dest(lat, lon, brg, d) {
  const p1 = lat * D2R, l1 = lon * D2R, b = brg * D2R, dr = d / EARTH_R;
  const p2 = Math.asin(Math.sin(p1) * Math.cos(dr) + Math.cos(p1) * Math.sin(dr) * Math.cos(b));
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(dr) * Math.cos(p1), Math.cos(dr) - Math.sin(p1) * Math.sin(p2));
  return [p2 * R2D, l2 * R2D];
}
function bearing(lat1, lon1, lat2, lon2) {
  const p1 = lat1 * D2R, p2 = lat2 * D2R, dl = (lon2 - lon1) * D2R;
  return (Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) * R2D + 360) % 360;
}
function updateMapOverlay(env, V) {
  const b = map.getBounds(), L0 = map.distance(b.getSouthWest(), b.getNorthWest()) * 0.38;
  const pts = [[S.lat, S.lon]];
  for (let a = -V.hfov / 2; a <= V.hfov / 2 + 1e-6; a += Math.max(0.5, V.hfov / 30)) pts.push(dest(S.lat, S.lon, S.az + a, L0));
  wedge.setLatLngs(pts);
  const ray = (obj, line) => line.setLatLngs(obj.alt > -2 ? [[S.lat, S.lon], dest(S.lat, S.lon, obj.az, L0 * 1.25)] : []);
  ray(env.moon, moonLine); ray(env.gc, gcLine); ray(env.sun, sunLine);
}
function placeCamera(lat, lon) {
  const oldTz = S.tz, moment = currentDate();
  S.lat = +lat.toFixed(6); S.lon = +(((lon + 540) % 360) - 180).toFixed(6);
  if (S.tzAuto) { S.zone = zoneFor(S.lat, S.lon); applyZone(); }
  // After a jump to an event (an eclipse), moving keeps the same moment, shown in the new zone's clock. Otherwise
  // the clock time stays (tonight at 22:00 is still 22:00 wherever you plan it).
  if (PIN_MOMENT && S.tz !== oldTz) setMoment(moment);
  marker.setLatLng([S.lat, S.lon]);
  S.horizon = null; S.groundElev = null; BLD.hor = null; BLD.feats = []; BLD.note = ''; drawBldMap();
  $('terrainInfo').textContent = 'Terrain: loading…';
  needNight = true; syncInputs(); save(); requestRender();
  computeHorizon();
  if (G3D.active) g3dSampleGround();
  if (typeof lpLookup === 'function') lpLookup(S.lat, S.lon);   // sky darkness from the light pollution atlas
}
map.on('click', e => placeCamera(e.latlng.lat, e.latlng.lng));
marker.on('dragend', () => { const p = marker.getLatLng(); placeCamera(p.lat, p.lng); });
map.on('contextmenu', e => { S.az = +bearing(S.lat, S.lon, e.latlng.lat, e.latlng.lng).toFixed(1); syncInputs(); save(); requestRender(); });
map.on('zoomend moveend', () => lastEnv && lastView && updateMapOverlay(lastEnv, lastView));

async function searchPlace() {
  const qy = $('search').value.trim();
  if (!qy) return;
  setStatus('Searching…');
  try {
    const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(qy));
    const j = await r.json();
    if (!j.length) { setStatus('Place not found'); return; }
    map.setView([+j[0].lat, +j[0].lon], 13);
    placeCamera(+j[0].lat, +j[0].lon);
  } catch (e) { setStatus('Search failed'); }
}

// ---------------------------------------------------------------- controls
// Slider: 8 mm to 10,000 mm on a log scale.
// Angle for display: degrees, or arcminutes under 1°. Seconds: finer under 1 s.
const fmtAng = d => d >= 1 ? d.toFixed(1) + '°' : (d * 60).toFixed(d < 1 / 6 ? 1 : 0) + '′';
const fmtSec = t => t.toFixed(t < 1 ? 2 : 1) + ' s';
const focalToSlider = f => Math.min(1000, Math.round(Math.log(f / 8) / Math.log(1250) * 1000));
const sliderToFocal = v => Math.round(8 * Math.pow(1250, v / 1000));
function syncInputs() {
  $('lat').value = S.lat; $('lon').value = S.lon; $('eye').value = S.eye;
  $('date').value = S.date; $('tz').value = S.tz; $('time').value = S.minutes;
  if (typeof cloudLine === "function") cloudLine();
  $('tzNote').innerHTML = tzNoteHtml();
  $('sensor').value = S.sensor; $('focal').value = S.focal; $('focalSlider').value = focalToSlider(S.focal);
  $('portrait').checked = S.portrait; $('rot').value = S.rot || 0; $('rotSlider').value = S.rot || 0; $('aperture').value = S.aperture; $('pitch').value = S.pitch;
  $('az').value = +S.az.toFixed(4); $('alt').value = +S.alt.toFixed(4); $('azSlider').value = S.az; $('altSlider').value = S.alt;
  document.querySelectorAll('[data-show]').forEach(el => { el.checked = !!S.show[el.dataset.show]; });
  $('bortle').value = S.bortle; $('bortleVal').textContent = S.bortle; $('look').value = S.look;
  $('bortleNote').textContent = BORTLE[S.bortle - 1] + (S.lpNote ? ' ' + S.lpNote : '');
}
const BORTLE = [
  '1: Pristine dark site. Zodiacal light, airglow, the Milky Way casts shadows.',
  '2: Truly dark. Milky Way highly structured to the horizon.',
  '3: Rural. Some glow low on the horizon; Milky Way still complex.',
  '4: Rural/suburban transition. Light domes over towns; Milky Way loses detail low down.',
  '5: Suburban. Milky Way washed out near the horizon, weak overhead.',
  '6: Bright suburban. Milky Way only visible overhead, faintly.',
  '7: Suburban/urban transition. Sky grey-orange; Milky Way invisible to the eye.',
  '8: City. Only bright constellations; sky glows orange.',
  '9: Inner city. Only the Moon, planets and the brightest stars.',
];
function bindNum(id, key, after, fast) {
  $(id).addEventListener('input', () => {
    const v = parseFloat($(id).value);
    if (isNaN(v)) return;
    S[key] = v; if (after) after(); save(); requestRender(fast);
  });
}
for (const [k, s] of Object.entries(SENSORS)) { const o = document.createElement('option'); o.value = k; o.textContent = s.name; $('sensor').appendChild(o); }
for (const f of LENS_PRESETS) { const b = document.createElement('button'); b.textContent = f; b.onclick = () => { S.focal = f; syncInputs(); save(); requestRender(); }; $('lensPresets').appendChild(b); }

$('lat').addEventListener('change', () => { const v = +$('lat').value; if (!isNaN(v)) { placeCamera(v, S.lon); map.panTo([S.lat, S.lon]); } });
$('lon').addEventListener('change', () => { const v = +$('lon').value; if (!isNaN(v)) { placeCamera(S.lat, v); map.panTo([S.lat, S.lon]); } });
$('eye').addEventListener('change', () => { const v = +$('eye').value; if (!isNaN(v)) { S.eye = v; save(); computeHorizon(); } });
$('date').addEventListener('change', () => { if ($('date').value) { PIN_MOMENT = false; S.date = $('date').value; applyZone(); needNight = true; syncInputs(); save(); requestRender(); } });
bindNum('tz', 'tz', () => { S.tzAuto = false; needNight = true; $('tzNote').innerHTML = tzNoteHtml(); });
$('tzNote').addEventListener('click', e => {
  if (!e.target.closest('.tzAuto')) return;
  const mo = currentDate(); S.tzAuto = true; S.zone = zoneFor(S.lat, S.lon); applyZone();
  if (PIN_MOMENT) setMoment(mo);
  needNight = true; syncInputs(); save(); requestRender();
});
$('time').addEventListener('input', () => { S.minutes = +$('time').value; requestRender(true); });
// Move the planner's clock forward, rolling into the next night at noon.
function advanceMinutes(m) {
  S.minutes += m;
  if (S.minutes >= 1440) {
    const d = new Date(S.date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + Math.floor(S.minutes / 1440));
    S.date = d.toISOString().slice(0, 10); S.minutes %= 1440; needNight = true; $('date').value = S.date;
    if (S.tzAuto) { const mo = currentDate(); applyZone(); S.minutes = Math.round((mo - noonUTCms()) / 60000); }
  }
}
// Play: time runs forward at the chosen speed (sim minutes per real second), rolling into the next night at noon.
const PLAY = { on: false, last: 0 };
function playSet(on) {
  if (PLAY.on && !on) S.minutes += (performance.now() - PLAY.last) / 1000 * +$('playSpeed').value;   // count the last partial frame
  PLAY.on = on; PLAY.last = performance.now();
  for (const id of ['playBtn', 'playTime']) $(id).classList.toggle('on', on);
  $('playBtn').textContent = on ? '❚❚' : '▶'; $('playTime').textContent = on ? '❚❚ Pause' : '▶ Play';
  if (on) requestAnimationFrame(playTick); else { syncInputs(); save(); requestRender(); }
}
function playTick(now) {
  if (!PLAY.on) return;
  // Tied to the clock, so real time stays exact even when the browser slows its frames (a background tab).
  const dt = (now - PLAY.last) / 1000; PLAY.last = now;
  if (dt < 30) advanceMinutes(dt * +$('playSpeed').value);
  // In real time the sky barely moves between frames: redraw four times a second, not sixty.
  const slow = +$('playSpeed').value < 0.5;
  if (!slow || now - (PLAY.drawn || 0) > 250) { PLAY.drawn = now; $('time').value = S.minutes; requestRender(true); }
  requestAnimationFrame(playTick);
}
for (const id of ['playBtn', 'playTime']) $(id).addEventListener('click', () => playSet(!PLAY.on));
$('playBtn').addEventListener('pointerdown', e => e.stopPropagation());
document.addEventListener('keydown', e => {
  if (e.code !== 'Space' || e.target.closest('input, select, textarea, button')) return;
  e.preventDefault(); playSet(!PLAY.on);
});
$('nowBtn').onclick = () => { PIN_MOMENT = false;
  setMoment(new Date());
  needNight = true; syncInputs(); requestRender();
};
$('sensor').addEventListener('change', () => { S.sensor = $('sensor').value; S.pitch = SENSORS[S.sensor].pitch; syncInputs(); save(); requestRender(); });
bindNum('focal', 'focal', () => { S.focal = clamp(S.focal, 4, 250000); $('focalSlider').value = focalToSlider(S.focal); });
$('focalSlider').addEventListener('input', () => { S.focal = sliderToFocal(+$('focalSlider').value); $('focal').value = S.focal; save(); requestRender(true); });
$('rot').addEventListener('change', () => { setRot(+$('rot').value || 0); save(); requestRender(); });
$('rotSlider').addEventListener('input', () => { setRot(+$('rotSlider').value); });
$('rotSlider').addEventListener('change', () => save());
$('rotZero').addEventListener('click', () => { setRot(0); save(); requestRender(); });
$('portrait').addEventListener('change', () => { S.portrait = $('portrait').checked; save(); requestRender(); });
bindNum('aperture', 'aperture');
bindNum('pitch', 'pitch');
bindNum('az', 'az', () => { TARGET = null; S.az = ((S.az % 360) + 360) % 360; $('azSlider').value = S.az; }, true);
bindNum('alt', 'alt', () => { TARGET = null; S.alt = clamp(S.alt, -30, 90); $('altSlider').value = S.alt; }, true);
$('azSlider').addEventListener('input', () => { TARGET = null; S.az = +$('azSlider').value; $('az').value = S.az; save(); requestRender(true); });
$('altSlider').addEventListener('input', () => { TARGET = null; S.alt = +$('altSlider').value; $('alt').value = S.alt; save(); requestRender(true); });
$('aimGC').onclick = () => { if (!lastEnv) return; S.az = +lastEnv.gc.az.toFixed(1); S.alt = +Math.max(lastEnv.gc.alt, horizonAt(lastEnv.gc.az) + 2).toFixed(1); syncInputs(); save(); requestRender(); };
$('aimMoon').onclick = () => { if (!lastEnv) return; S.az = +lastEnv.moon.az.toFixed(1); S.alt = +lastEnv.moon.alt.toFixed(1); syncInputs(); save(); requestRender(); };
document.querySelectorAll('[data-show]').forEach(el => el.addEventListener('change', () => {
  S.show[el.dataset.show] = el.checked;
  if (el.dataset.show === 'terrain' || el.dataset.show === 'buildings') { needNight = true; terrainInfo(); }
  save(); requestRender();
}));
$('bortle').addEventListener('input', () => { S.bortle = +$('bortle').value; S.lpNote = ''; syncInputs(); save(); requestRender(true); });
$('look').addEventListener('change', () => { S.look = $('look').value; save(); requestRender(); });
$('searchBtn').onclick = searchPlace;
$('search').addEventListener('keydown', e => { if (e.key === 'Enter') searchPlace(); });
$('redBtn').onclick = () => { document.body.classList.toggle('red'); requestRender(false); drawTimeline(); if (typeof SP !== 'undefined' && SP.on) spDraw(true); };

// Drag to pan, wheel to zoom the lens.
const wrap = $('skyWrap');
let drag = null;
function endDrag() { if (!drag) return; drag = null; wrap.classList.remove('dragging'); save(); requestRender(false); }
wrap.addEventListener('dragstart', e => e.preventDefault());
wrap.addEventListener('selectstart', e => e.preventDefault());
let FRAME_ROT = null, FRAME_TAP = 0;
const onCorner = (x, y) => !EXPLORE() && lastView && lastView.corners.some(q => Math.hypot(x - q[0], y - q[1]) < (IS_TOUCH ? 30 : 16));
let TARGET_HIT = null;
const onTargetTag = (x, y) => TARGET_HIT && Math.abs(x - TARGET_HIT[0]) < TARGET_HIT[2] && Math.abs(y - TARGET_HIT[1]) < (IS_TOUCH ? 18 : 12);
const onHandle = (x, y) => lastView && lastView.rot && Math.abs(x - lastView.handle[0]) < 40 && Math.abs(y - lastView.handle[1]) < (IS_TOUCH ? 20 : 13);
function setRot(v) {
  v = ((v + 180) % 360 + 360) % 360 - 180;
  S.rot = +v.toFixed(1); if ($('rot')) { $('rot').value = S.rot; $('rotSlider').value = S.rot; }
  requestRender(true);
}
wrap.addEventListener('pointerdown', e => {
  SKY_ANIM = null;
  if (e.button !== 0) return;
  e.preventDefault();                                  // no text selection or browser drag-and-drop
  const [hx, hy] = skyXY(e);
  if (onHandle(hx, hy)) { setRot(0); save(); requestRender(false); return; }   // the angle label: straighten the frame
  if (onTargetTag(hx, hy)) { clearTarget(); setStatus('Stopped following the target.'); setTimeout(() => setStatus(''), 2500); return; }
  if (!VF.on && onCorner(hx, hy)) {                    // a frame corner: drag it round to turn the frame
    drag = { x: e.clientX, y: e.clientY, turn: { a0: Math.atan2(hy - H / 2, hx - W / 2) * R2D, r0: S.rot || 0 } };
    wrap.classList.add('dragging');
    try { wrap.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    return;
  }
  drag = { x: e.clientX, y: e.clientY, az: S.az, alt: S.alt };
  wrap.classList.add('dragging');
  fineToken++;
  try { wrap.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
});
const skyXY = e => { const b = wrap.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
wrap.addEventListener('pointermove', e => {
  if (!drag) {                                         // hovering: a hand and the target's name over a clickable target
    if (WHAT_MODE) { wrap.style.cursor = 'help'; wrap.title = 'Click anything to find out what it is'; return; }
    const pt = skyXY(e);
    if (onHandle(...pt)) { wrap.style.cursor = 'pointer'; wrap.title = 'Click to straighten the frame'; return; }
    if (onTargetTag(...pt)) { wrap.style.cursor = 'pointer'; wrap.title = 'Click to stop following the target'; return; }
    if (onCorner(...pt)) { wrap.style.cursor = 'grab'; wrap.title = 'Drag the corner to turn the frame'; return; }
    const ph = planetAt(...pt), o = ph ? null : S.show.dso ? dsoAt(...pt) : null;
    wrap.style.cursor = ph || o ? 'pointer' : '';
    wrap.title = ph ? (ph.kind === 'moon' ? `${ph.name}, moon of ${ph.planet}: click for details` : `${ph.name}: click to fly out and orbit it`)
      : o ? `${o.name}: click to open its Wikipedia page` : 'Right-click anything to find out what it is';
    return;
  }
  if (!lastView) return;
  if (e.buttons === 0) { endDrag(); return; }        // the release was missed: stop panning now
  if (drag.turn) {                                     // turning the frame by its corner
    const [px, py] = skyXY(e);
    let v = drag.turn.r0 + Math.atan2(py - H / 2, px - W / 2) * R2D - drag.turn.a0;
    v = ((v + 180) % 360 + 360) % 360 - 180;
    for (const s of [0, 45, -45, 90, -90, 180, -180]) if (Math.abs(v - s) < 2) v = s;   // a gentle pull to the usual angles
    setRot(v); return;
  }
  // Shift held: a fine drag at a fifth of the speed, from where the pointer is now.
  if (e.shiftKey !== !!drag.fine) { drag = { x: e.clientX, y: e.clientY, az: S.az, alt: S.alt, fine: e.shiftKey }; return; }
  const k = R2D / lastView.fpx * (drag.fine ? 0.2 : 1);
  if (VF.on) {                                         // viewfinder: a drag lines the view up with the real sky
    if (!drag.vf) drag.vf = { az: VF.offAz, alt: VF.offAlt, x: e.clientX, y: e.clientY };
    VF.offAz = drag.vf.az - (e.clientX - drag.vf.x) * k / Math.max(0.2, Math.cos(S.alt * D2R));
    VF.offAlt = clamp(drag.vf.alt + (e.clientY - drag.vf.y) * k, -20, 20);
    vfApply(); return;
  }
  if (TARGET && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) >= 5) TARGET = null;   // panning away lets the target go
  S.az = ((drag.az - (e.clientX - drag.x) * k / Math.max(0.2, Math.cos(S.alt * D2R)) + 360) % 360);
  S.alt = clamp(drag.alt + (e.clientY - drag.y) * k, -30, 90);
  S.az = +S.az.toFixed(6); S.alt = +S.alt.toFixed(6);     // fine enough for 50,000 mm (0.004")
  $('az').value = S.az.toFixed(1); $('alt').value = S.alt.toFixed(1); $('azSlider').value = S.az; $('altSlider').value = S.alt;
  requestRender(true);
});
wrap.addEventListener('pointerup', e => {
  // A click (not a drag) takes you to what's under it; a right-click says what it is.
  const click = drag && !drag.turn && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5;
  endDrag();
  if (!click) return;
  const pt = skyXY(e);
  if (WHAT_MODE || VF.on) { whatIs(...pt); return; }   // in the viewfinder a tap names things; it doesn't move the view
  goToAt(...pt);
});
// What's under the cursor, nearest first: a planet or moon, the Moon or Sun, a deep-sky target, then a star.
function goToAt(x, y) {
  const env = lastEnv; if (!env) return;
  const ph = planetAt(x, y);
  if (ph) {
    if (ph.kind === 'moon') { const s = skyAt(x, y); skyGoTo(s.az, s.alt, S.focal); return; }    // centre the moon
    // First click frames the planet; a click on it once it's framed (a big disc) flies out to orbit it.
    if (ph.r > Math.min(W, H) * 0.07) { enterExplore(ph.name); return; }
    framePlanet(ph.name, true); const msg = `${ph.name}: click it again to fly out and orbit it`; setStatus(msg); setTimeout(() => { if ($('status').textContent === msg) setStatus(''); }, 5000); return;
  }
  const s = skyAt(x, y); if (!s) return;
  const at = altaz2enu(s.alt, s.az);
  for (const [nm, enu, rDeg] of [['Moon', env.moonEnu, env.moonRadius], ['Sun', env.sunEnu, 0.267]]) {
    if (enu && Math.acos(clamp(dot3(at, enu), -1, 1)) * R2D < Math.max(rDeg * 1.1, 10 / s.fpx * R2D)) {
      if (nm === 'Moon' && EXPLORE()) { enterSpace('Moon'); return; }      // Explore: the Moon opens in the Solar system
      frameTarget({ name: nm, body: nm, enu, size: rDeg * 2 * 60 * 1.3, minDeg: 0.01, maxF: 3000 }, true); return;
    }
  }
  if (S.show.dso) { const o = dsoAt(x, y); if (o) { frameTarget(o, true); return; } }
  // A star: the brightest within a few pixels of the click, centred and brought in to a short telephoto.
  const q = radec2vec(s.ra, s.dec), tol = Math.cos(12 / s.fpx);
  let best = null;
  for (const st of CAT.stars) if (st.mag < 7.5 && dot3(st.v, q) > tol && (!best || st.mag < best.mag)) best = st;
  if (best) frameTarget({ name: starLabel(best), v: best.v, size: 0, minDeg: 1.5, maxF: Math.max(S.focal, 300), keepFocal: S.focal >= 300 }, true);
}
wrap.addEventListener('pointercancel', endDrag);
// "What is this?": the button toggles a mode where a click identifies; a right-click always does.
let WHAT_MODE = false;
wrap.addEventListener('contextmenu', e => { e.preventDefault(); whatIs(...skyXY(e)); });
// Taps on the buttons and cards stay theirs: the sky under them must not see them (a Viewfinder tap was reaching the sky as 'What is this?').
for (const id of ['skyTools', 'whatCard', 'eclCard', 'menuBtn']) $(id).addEventListener('pointerdown', e => e.stopPropagation());
$('menuBtn').addEventListener('click', () => toggleDrawer());
// Each settings category folds shut on a tap of its heading, and stays the way you left it.
{
  const shut = new Set(JSON.parse(localStorage.getItem('nsp.shut') || '[]'));
  for (const sec of document.querySelectorAll('section')) {
    const h = sec.querySelector(':scope > h2'); if (!h) continue;
    const key = h.textContent.trim();
    const car = document.createElement('span'); car.className = 'secCaret'; car.textContent = '▾'; h.appendChild(car);
    h.setAttribute('role', 'button'); h.tabIndex = 0;
    const set = on => { sec.classList.toggle('shut', on); h.setAttribute('aria-expanded', on ? 'false' : 'true'); };
    set(shut.has(key));
    const flip = () => { const on = !sec.classList.contains('shut'); set(on); on ? shut.add(key) : shut.delete(key); localStorage.setItem('nsp.shut', JSON.stringify([...shut]));
      if (!on && sec.id === 'mapSec') setTimeout(() => map.invalidateSize(), 30); };   // a map opened again redraws its tiles
    h.addEventListener('click', flip);
    h.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
  }
}
// Two fingers: pinch to zoom. (Turning the frame is a drag on one of its corners.)
addPinch(wrap, 0.0008, () => { drag = null; wrap.classList.remove('dragging'); FRAME_ROT = { f0: S.focal }; },
  () => { const zoomed = FRAME_ROT && Math.abs(Math.log(S.focal / FRAME_ROT.f0)) > 0.01; FRAME_ROT = null;
    if (LENS_SNAP && zoomed) lensGo(lensNearest(S.focal)); },
  () => {});

// The info box folds to one line when tapped, and stays the way you left it.
$('hud').classList.toggle('mini', localStorage.getItem('nsp.hudMini') === '1');
for (const ev of ['pointerdown', 'mousedown', 'wheel', 'dblclick']) $('hud').addEventListener(ev, e => e.stopPropagation());
$('hud').addEventListener('click', () => { const m = $('hud').classList.toggle('mini'); localStorage.setItem('nsp.hudMini', m ? '1' : '0'); });

// The lens strip on the sky: tap a focal length to switch to it. With Snap on, a pinch settles on the nearest lens.
let LENS_SNAP = localStorage.getItem('nsp.snap') !== '0', LENS_ANIM = null;
const lensNearest = f => LENS_PRESETS.reduce((a, b) => Math.abs(Math.log(b / f)) < Math.abs(Math.log(a / f)) ? b : a);
function lensGo(f) {                                   // a quick glide (log scale) to the new focal length
  const f0 = S.focal, t0 = performance.now(); if (document.hidden || Math.abs(Math.log(f / f0)) < 0.002) { S.focal = f; syncInputs(); save(); requestRender(true); return; }
  if (LENS_ANIM) cancelAnimationFrame(LENS_ANIM);
  const step = now => {
    const u = clamp((now - t0) / 220, 0, 1), e = u * u * (3 - 2 * u);
    S.focal = u < 1 ? Math.exp(Math.log(f0) + (Math.log(f) - Math.log(f0)) * e) : f;
    syncInputs(); requestRender(u === 1);
    if (u < 1) LENS_ANIM = requestAnimationFrame(step); else { LENS_ANIM = null; save(); }
  };
  LENS_ANIM = requestAnimationFrame(step);
}
function lensBarMark() {
  const bar = $('lensBar'); if (!bar) return;
  for (const b of bar.querySelectorAll('button[data-f]')) b.classList.toggle('on', Math.abs(Math.log(+b.dataset.f / S.focal)) < 0.01);
  const on = bar.querySelector('button.on[data-f]');           // keep the chosen lens in view on a narrow strip
  if (on && (on.offsetLeft < bar.scrollLeft || on.offsetLeft + on.offsetWidth > bar.scrollLeft + bar.clientWidth))
    bar.scrollLeft = on.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2;
}
(() => {
  const bar = document.createElement('div'); bar.id = 'lensBar';
  bar.innerHTML = LENS_PRESETS.map(f => `<button data-f="${f}">${f}</button>`).join('');
  $('dock').insertBefore(bar, $('dock').firstChild);       // the lenses sit in the dock, with Play beside them
  for (const ev of ['pointerdown', 'mousedown', 'wheel', 'dblclick']) bar.addEventListener(ev, e => e.stopPropagation());
  bar.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    lensGo(+b.dataset.f);
  });
  $('lensSnap').checked = LENS_SNAP;
  $('lensSnap').addEventListener('change', () => { LENS_SNAP = $('lensSnap').checked; localStorage.setItem('nsp.snap', LENS_SNAP ? '1' : '0'); });
  lensBarMark();
})();
$('sysBtn').addEventListener('click', () => enterSpace('system'));
// Features: a pull-up holding the tools; picking one folds it away, as does a tap anywhere else.
function featOpen(on) { $('featWrap').classList.toggle('open', on); $('featBtn').classList.toggle('on', on); }
$('featBtn').addEventListener('click', () => featOpen(!$('featWrap').classList.contains('open')));
$('featMenu').addEventListener('click', e => { if (e.target.closest('button')) featOpen(false); });
document.addEventListener('pointerdown', e => { if (!e.target.closest('#featWrap')) featOpen(false); }, true);
$('whatBtn').addEventListener('click', () => { WHAT_MODE = !WHAT_MODE; $('whatBtn').classList.toggle('on', WHAT_MODE); if (!WHAT_MODE) $('whatCard').style.display = 'none'; });
$('whatCard').addEventListener('click', e => {
  if (e.target.classList.contains('wclose')) { $('whatCard').style.display = 'none'; return; }
  if (e.target.classList.contains('wretry')) { e.preventDefault(); if (WHAT_LAST) whatIs(...WHAT_LAST); return; }
  const a = e.target.closest('a'); if (a && a.getAttribute('href').startsWith('#explore:')) { e.preventDefault(); enterExplore(a.getAttribute('href').slice(9)); }
});
window.addEventListener('keydown', e => { if (e.key === 'Escape') { $('whatCard').style.display = 'none'; if (WHAT_MODE) $('whatBtn').click(); } });
wrap.addEventListener('lostpointercapture', endDrag);
window.addEventListener('blur', endDrag);
const SPACE_PULL = { v: 0, t: 0 };
wrap.addEventListener('wheel', e => {
  e.preventDefault(); SKY_ANIM = null;
  // Zoom about the cursor: the sky point under it stays under it.
  const rect = wrap.getBoundingClientRect(), mx = e.clientX - rect.left, my = e.clientY - rect.top;
  const P0 = makeProj(S.az, S.alt, view().fpx, W / 2, H / 2);
  const qx = (mx - W / 2) / P0.fpx, qy = (H / 2 - my) / P0.fpx;
  const d = norm([0, 1, 2].map(i => P0.f[i] + P0.r[i] * qx + P0.u[i] * qy));
  // Zoom in proportion to the wheel: a mouse notch is about 8%, a trackpad glides; Shift for fine steps.
  const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
  // Already at the widest lens and still scrolling out: leave the ground for the space view.
  if (dy > 0 && S.focal <= 4.001 && typeof enterSpace === 'function' && EXPLORE()) {   // Explore only: Photo stops at the widest lens
    const now = performance.now(); if (now - SPACE_PULL.t > 700) SPACE_PULL.v = 0;
    SPACE_PULL.t = now; SPACE_PULL.v += dy; setStatus('Keep scrolling out to leave the ground');
    if (SPACE_PULL.v > 260) { SPACE_PULL.v = 0; setStatus(''); enterSpace(); }
    return;
  }
  const zf = Math.exp(clamp(-dy * (e.shiftKey ? 0.00015 : 0.0008), -0.25, 0.25));
  S.focal = clamp(S.focal * zf, 4, 250000);
  S.focal = S.focal < 100 ? +S.focal.toFixed(1) : Math.round(S.focal);
  const fpx1 = view().fpx;
  for (let it = 0; it < 6; it++) {                    // nudge the aim until that point is back under the cursor
    const p = makeProj(S.az, S.alt, fpx1, W / 2, H / 2).project(d);
    if (!p) break;
    const ex = p[0] - mx, ey = p[1] - my;
    if (Math.abs(ex) + Math.abs(ey) < 0.2) break;
    S.az = (S.az + ex / fpx1 * R2D / Math.max(0.2, Math.cos(S.alt * D2R)) + 360) % 360;
    S.alt = clamp(S.alt - ey / fpx1 * R2D, -30, 90);
  }
  S.az = +S.az.toFixed(6); S.alt = +S.alt.toFixed(6);     // fine enough for 50,000 mm (0.004")
  $('az').value = S.az.toFixed(1); $('alt').value = S.alt.toFixed(1); $('azSlider').value = S.az; $('altSlider').value = S.alt;
  $('focal').value = S.focal; $('focalSlider').value = focalToSlider(S.focal); save(); requestRender(true);
}, { passive: false });
window.addEventListener('keydown', e => {
  if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && document.activeElement.type !== 'range') return;
  // W A S D nudge the aim by 5% of the screen (Shift: 1%), so a planet can be centred exactly.
  const nk = { w: [0, 1], s: [0, -1], a: [-1, 0], d: [1, 0] }[e.key.toLowerCase()];
  if (nk && lastView && !e.ctrlKey && !e.altKey && !e.metaKey) {
    const step = (e.shiftKey ? 0.01 : 0.05) * Math.min(W, H) / lastView.fpx * R2D;
    S.az = (S.az + nk[0] * step / Math.max(0.2, Math.cos(S.alt * D2R)) + 360) % 360;
    S.alt = clamp(S.alt + nk[1] * step, -30, 90);
    e.preventDefault(); syncInputs(); save(); requestRender(true); return;
  }
  const d = e.shiftKey ? 60 : 10;
  if (e.key === 'ArrowRight') S.minutes = Math.min(1440, S.minutes + d);
  else if (e.key === 'ArrowLeft') S.minutes = Math.max(0, S.minutes - d);
  else return;
  e.preventDefault(); syncInputs(); requestRender(true);
});

function resize() {
  const r = wrap.getBoundingClientRect();
  dpr = DPR();
  W = Math.max(200, r.width); H = Math.max(150, r.height);
  sky.width = Math.round(W * dpr); sky.height = Math.round(H * dpr);
  sky.style.width = W + 'px'; sky.style.height = H + 'px';
  ovl.width = sky.width; ovl.height = sky.height;
  ovl.style.width = W + 'px'; ovl.style.height = H + 'px';
  requestRender();
}
new ResizeObserver(resize).observe(wrap);

// ---------------------------------------------------------------- Google photorealistic 3D (CesiumJS + Map Tiles API)
// The sky stays on the canvas underneath; Cesium draws only the ground, on a transparent background,
// with its camera matched to the lens projection. The key is typed by the user and kept in localStorage.
const CESIUM_BASE = 'https://cesium.com/downloads/cesiumjs/releases/1.124/Build/Cesium/';
const G3D = { active: false, viewer: null, tileset: null, groundH: null, loading: null, sampleToken: 0 };

function g3dStatus(t) { $('g3dStatus').textContent = t; }
function loadCesium() {
  if (window.Cesium) return Promise.resolve();
  if (G3D.loading) return G3D.loading;
  window.CESIUM_BASE_URL = CESIUM_BASE;
  const css = document.createElement('link');
  css.rel = 'stylesheet'; css.href = CESIUM_BASE + 'Widgets/widgets.css';
  document.head.appendChild(css);
  G3D.loading = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = CESIUM_BASE + 'Cesium.js'; s.onload = res; s.onerror = () => rej(new Error('could not load CesiumJS'));
    document.head.appendChild(s);
  });
  return G3D.loading;
}
async function g3dEnable() {
  const key = $('gkey').value.trim();
  if (!key) { g3dStatus('Paste a Google Maps API key first.'); $('g3d').checked = false; return; }
  localStorage.setItem('nightsky.gkey', key);
  g3dStatus('Loading CesiumJS…');
  try {
    await loadCesium();
    const C = window.Cesium;
    $('cesium').classList.add('on');   // the viewer needs a visible container to size its canvas
    if (!G3D.viewer) {
      const v = new C.Viewer('cesium', {
        baseLayer: false, baseLayerPicker: false, geocoder: false, homeButton: false, sceneModePicker: false,
        navigationHelpButton: false, animation: false, timeline: false, fullscreenButton: false,
        infoBox: false, selectionIndicator: false, globe: false, skyBox: false, skyAtmosphere: false,
        requestRenderMode: true, maximumRenderTimeChange: Infinity,
        contextOptions: { webgl: { alpha: true } },
      });
      v.scene.backgroundColor = C.Color.TRANSPARENT;
      if (v.scene.sun) v.scene.sun.show = false;
      if (v.scene.moon) v.scene.moon.show = false;
      v.scene.screenSpaceCameraController.enableInputs = false;
      v.scene.camera.frustum.near = 0.5;
      v.useBrowserRecommendedResolution = false;
      G3D.viewer = v;
    }
    if (G3D.tileset) { G3D.viewer.scene.primitives.remove(G3D.tileset); G3D.tileset = null; }
    g3dStatus('Loading Google 3D tiles…');
    const ts = await C.Cesium3DTileset.fromUrl('https://tile.googleapis.com/v1/3dtiles/root.json?key=' + encodeURIComponent(key), {
      showCreditsOnScreen: true, maximumScreenSpaceError: 8,
    });
    // Google's tiles are baked daylight photos: draw them unlit and dim them for night.
    // Night grade: desaturate toward moonlight, tint, dim, then fade into the sky's horizon colour with distance
    // (the haze and light-pollution glow that sits over distant terrain at night).
    ts.customShader = new C.CustomShader({
      lightingModel: C.LightingModel.UNLIT,
      uniforms: {
        u_bright: { type: C.UniformType.FLOAT, value: 1.0 },
        u_sat: { type: C.UniformType.FLOAT, value: 1.0 },
        u_tint: { type: C.UniformType.VEC3, value: new C.Cartesian3(1, 1, 1) },
        u_fog: { type: C.UniformType.VEC3, value: new C.Cartesian3(0.5, 0.6, 0.7) },
        u_fogDist: { type: C.UniformType.FLOAT, value: 30000.0 },
        u_fogAmt: { type: C.UniformType.FLOAT, value: 0.6 },
      },
      fragmentShaderText: `
        void fragmentMain(FragmentInput fsInput, inout czm_modelMaterial material) {
          vec3 c = material.diffuse;
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(l), c, u_sat) * u_tint * u_bright;
          float d = length(fsInput.attributes.positionEC);
          float f = (1.0 - exp(-d / u_fogDist)) * u_fogAmt;
          material.diffuse = mix(c, u_fog, f);
        }`,
    });
    G3D.viewer.scene.primitives.add(ts);
    G3D.tileset = ts;
    G3D.active = true;
    $('cesium').classList.add('on');
    g3dStatus('Google 3D on. Finding the ground height…');
    requestRender();
    g3dSampleGround();
  } catch (e) {
    console.error(e);
    G3D.active = false; $('g3d').checked = false; $('cesium').classList.remove('on');
    const msg = String(e && (e.message || e.statusCode || e));
    g3dStatus(/40[03]/.test(msg) || /key/i.test(msg)
      ? 'Google refused the key. Check the Map Tiles API is enabled, billing is on, and the key allows this site.'
      : 'Google 3D failed: ' + msg);
    requestRender();
  }
}
function g3dDisable() {
  G3D.active = false;
  $('cesium').classList.remove('on');
  g3dStatus('Off. The key stays in this browser only.');
  needNight = true; requestRender();
}
// Height of the photorealistic surface under the camera (ellipsoid height, which is what Cesium's camera uses).
async function g3dSampleGround() {
  if (!G3D.active) return;
  const C = window.Cesium, token = ++G3D.sampleToken;
  G3D.groundH = null;
  // Until the sample comes back, estimate: Terrarium height (above sea level) is close enough to see the scene.
  requestRender();
  try {
    const [r] = await G3D.viewer.scene.sampleHeightMostDetailed([C.Cartographic.fromDegrees(S.lon, S.lat)], [], 1);
    if (token !== G3D.sampleToken) return;
    if (r && r.height !== undefined && isFinite(r.height)) {
      G3D.groundH = r.height;
      g3dStatus(`Google 3D on. Camera ${S.eye} m above the 3D surface.`);
    } else g3dStatus('Google 3D on. No 3D surface here: using the terrain height.');
  } catch (e) {
    g3dStatus('Google 3D on. Could not read the 3D surface height: using the terrain height.');
  }
  requestRender();
}
function g3dSync(V, env) {
  if (!G3D.active || !G3D.viewer) return;
  const C = window.Cesium, scene = G3D.viewer.scene, cam = scene.camera;
  const base = G3D.groundH ?? (S.groundElev ?? 0);
  cam.setView({
    destination: C.Cartesian3.fromDegrees(S.lon, S.lat, base + S.eye),
    orientation: { heading: S.az * D2R, pitch: S.alt * D2R, roll: 0 },
  });
  // Cesium's fov is the wider of the two canvas axes; match our gnomonic scale (fpx pixels per unit tangent).
  cam.frustum.fov = 2 * Math.atan((Math.max(W, H) / 2) / V.fpx);
  const day = smooth(-14, 2, env.sunAltEff), ms = env.moonSky, ph = env.photo ? 1.6 : 1;
  const cs = G3D.tileset && G3D.tileset.customShader;
  if (cs) {
    // Ground light at night: moonlight (blue-white, low saturation) plus a little sky/LP glow.
    const nightLight = clamp((0.03 + 0.2 * ms + 0.06 * env.lp) * ph, 0, 0.6);
    cs.setUniform('u_bright', clamp(lerp(nightLight, 1, day), 0, 1));
    cs.setUniform('u_sat', lerp(0.15 + 0.25 * env.lp, 1, day));
    const tn = env.lp > 0.5 ? [1.0, 0.86, 0.7] : [0.72, 0.82, 1.0];
    cs.setUniform('u_tint', new window.Cesium.Cartesian3(lerp(tn[0], 1, day), lerp(tn[1], 1, day), lerp(tn[2], 1, day)));
    const hz = env.pal.hz;
    cs.setUniform('u_fog', new window.Cesium.Cartesian3(hz[0] / 255, hz[1] / 255, hz[2] / 255));
    cs.setUniform('u_fogDist', lerp(18000, 45000, day));
    cs.setUniform('u_fogAmt', lerp(0.85, 0.55, day));
  }
  scene.requestRender();
  clearTimeout(G3D.settle);
  G3D.settle = setTimeout(() => scene.requestRender(), 400);   // let async tile/primitive work land
}
$('gkey').value = localStorage.getItem('nightsky.gkey') || '';
$('g3d').addEventListener('change', () => ($('g3d').checked ? g3dEnable() : g3dDisable()));

// ---------------------------------------------------------------- start
$('info').innerHTML = '<div id="infoNight" style="display:contents"></div><div id="infoNow" style="display:contents"></div>';
syncInputs();
resize();
computeHorizon();
loadCatalog().then(() => requestRender(), e => setStatus('Star catalogue failed to load: ' + e.message))
  .then(() => { if (window.splashDone) splashDone(); })
  .then(() => loadMilkyWay()).then(() => requestRender(), e => setStatus('Milky Way map failed to load: ' + e.message));
// Opening the app: the camera goes to where the device is (the saved spot until the position comes back, or if
// it's refused). A shared link keeps its own spot, and a spot picked in the meantime wins.
(function hereAndNow() {
  if (S.shotFromAddress || !navigator.geolocation) return;
  const lat0 = S.lat, lon0 = S.lon;
  navigator.geolocation.getCurrentPosition(pos => {
    if (S.lat !== lat0 || S.lon !== lon0) return;
    const { latitude: la, longitude: lo } = pos.coords;
    if (Math.abs(la - S.lat) > 0.0005 || Math.abs(lo - S.lon) > 0.0005) {
      map.setView([la, lo], Math.max(map.getZoom(), 11));
      placeCamera(la, lo);
    }
    if (!PIN_MOMENT) { setMoment(new Date()); needNight = true; syncInputs(); requestRender(); }   // now, in this spot's zone
  }, e => {
    const msg = e.code === 1 ? 'Location not allowed: using the last spot' : 'Location unavailable: using the last spot';
    setStatus(msg); setTimeout(() => { if ($('status').textContent === msg) setStatus(''); }, 6000);
  },
  { enableHighAccuracy: false, timeout: 20000, maximumAge: 10 * 60000 });
})();
// The Moon's map is small: load it straight away, not behind the 15 MB Milky Way, and try again if it fails
// (without it the Moon is drawn as a flat phase shape).
(async function moonMap(tries) {
  try { await loadMoonMap(); requestRender(); }
  catch (e) { if (tries > 1) setTimeout(() => moonMap(tries - 1), 4000); else setStatus('Moon map failed to load: ' + e.message); }
})(5);

// Planets' night-side brightness: one setting, sliders in the Show panel and the orbit view.
function setNight(v) {
  S.night = clamp(+v, 0, 1); save();
  for (const el of document.querySelectorAll('.nightSlider')) { el.value = Math.round(S.night * 100); }
  for (const el of document.querySelectorAll('.nightVal')) el.textContent = Math.round(S.night * 100) + '%';
  requestRender(); if (typeof EX !== 'undefined' && EX.on) exDraw(true); if (typeof SP !== 'undefined' && SP.on) spDraw(true);
}
document.addEventListener('input', e => { if (e.target.classList && e.target.classList.contains('nightSlider')) setNight(e.target.value / 100); });
setTimeout(() => setNight(S.night), 0);

// ---------------------------------------------------------------- viewfinder: the view follows where the phone points
// The back camera looks along the phone's -z axis; its screen's up sets the frame's rotation.
// Compasses read magnetic north (and drift), so a one-finger drag nudges the aim to line up with the real sky; it's remembered.
// A short hint over the sky that fades after a few seconds.
let VF_SAY = 0;
function vfSay(t) { const n = $('vfNote'); n.textContent = t; n.classList.remove('gone'); clearTimeout(VF_SAY); if (t) VF_SAY = setTimeout(() => n.classList.add('gone'), 6000); }
const VF = { on: false, raw: null, az: null, alt: null, roll: null, offAz: +(localStorage.getItem('nsp.vfAz') || 0), offAlt: +(localStorage.getItem('nsp.vfAlt') || 0), lock: null, ev: '' };
function vfOrient(e) {
  if (!VF.on || e.alpha == null) return;
  let al = e.alpha;
  if (e.webkitCompassHeading != null) al = 360 - e.webkitCompassHeading;          // iPhone: a true compass heading
  else if (VF.ev === 'deviceorientation' && !e.absolute) { if (!VF.warned) { VF.warned = true; vfSay('This phone gives no compass heading: drag to line up the view.'); } }
  const a = al * D2R, b = e.beta * D2R, g = e.gamma * D2R;
  const cA = Math.cos(a), sA = Math.sin(a), cB = Math.cos(b), sB = Math.sin(b), cG = Math.cos(g), sG = Math.sin(g);
  // Rotation matrix columns (device x, y, z in east-north-up), W3C order Z-X'-Y''.
  const X = [cA * cG - sA * sB * sG, cG * sA + cA * sB * sG, -cB * sG], Y = [-cB * sA, cA * cB, sB], Z = [cA * sG + cG * sA * sB, sA * sG - cA * cG * sB, cB * cG];
  const d = [-Z[0], -Z[1], -Z[2]];                                                   // where the back camera points
  const sa = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * D2R;
  const up = [X[0] * Math.sin(sa) + Y[0] * Math.cos(sa), X[1] * Math.sin(sa) + Y[1] * Math.cos(sa), X[2] * Math.sin(sa) + Y[2] * Math.cos(sa)];
  const az = (Math.atan2(d[0], d[1]) * R2D + 360) % 360, alt = Math.asin(clamp(d[2], -1, 1)) * R2D;
  // Frame rotation: the screen's up against the sky's up and right at that aim.
  const s1 = Math.sin(az * D2R), c1 = Math.cos(az * D2R), s2 = Math.sin(alt * D2R), c2 = Math.cos(alt * D2R);
  const u = [-s1 * s2, -c1 * s2, c2], r = [c1, -s1, 0];
  const roll = Math.atan2(up[0] * r[0] + up[1] * r[1], up[0] * u[0] + up[1] * u[1] + up[2] * u[2]) * R2D;
  // Smooth the shake out (angles wrap, so blend the differences).
  const mix = (o, n, k) => o == null ? n : o + (((n - o + 540) % 360) - 180) * k;
  VF.az = mix(VF.az, az, 0.25); VF.alt = VF.alt == null ? alt : VF.alt + (alt - VF.alt) * 0.25; VF.roll = mix(VF.roll, roll, 0.25);
  vfApply();
}
function vfApply() {
  if (VF.az == null) return;
  S.az = +(((VF.az + VF.offAz) % 360 + 360) % 360).toFixed(3);
  S.alt = +clamp(VF.alt + VF.offAlt, -30, 90).toFixed(3);
  S.rot = +((((VF.roll % 360) + 540) % 360) - 180).toFixed(1);
  if (Math.abs(S.rot) < 1.5) S.rot = 0;
  $('az').value = S.az.toFixed(1); $('alt').value = S.alt.toFixed(1); $('azSlider').value = S.az; $('altSlider').value = S.alt;
  if ($('rot')) { $('rot').value = S.rot; $('rotSlider').value = S.rot; }
  requestRender(true);
}
async function vfToggle(on) {
  if (on === VF.on) return;
  if (on) {
    if (typeof DeviceOrientationEvent === 'undefined') { alert('This device has no motion sensors.'); return; }
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {          // some browsers ask first
      let ok = 'granted'; try { ok = await DeviceOrientationEvent.requestPermission(); } catch (err) { /* no prompt here: just listen */ }
      if (ok === 'denied') { alert('Motion sensors are blocked for this site. Allow them in the browser\'s site settings.'); return; }
    }
    VF.on = true; VF.az = VF.alt = VF.roll = null;
    VF.ev = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
    window.addEventListener(VF.ev, vfOrient);
    try { VF.lock = await navigator.wakeLock.request('screen'); } catch (err) { VF.lock = null; }   // keep the screen on
    setTimeout(() => { if (VF.on && VF.az == null) vfSay('No motion sensor readings yet: this needs a phone, over https.'); }, 2500);
  } else {
    VF.on = false; window.removeEventListener(VF.ev, vfOrient);
    if (VF.lock) { VF.lock.release().catch(() => {}); VF.lock = null; }
    localStorage.setItem('nsp.vfAz', VF.offAz.toFixed(2)); localStorage.setItem('nsp.vfAlt', VF.offAlt.toFixed(2));
    save(); requestRender(false);
  }
  $('vfBtn').classList.toggle('on', VF.on);
  document.body.classList.toggle('vf', VF.on);
  vfSay(VF.on ? 'Hold the phone up like a camera. Drag to line the view up with the sky.' : '');
}
$('vfBtn').addEventListener('click', () => vfToggle(!VF.on));
// Photo / Explore: Photo shows the camera's frame, its turn and exposure; Explore is just the sky.
function setMode(m) {
  S.mode = m === 'explore' ? 'explore' : 'photo';
  for (const b of document.querySelectorAll('#modeSeg button')) b.classList.toggle('on', b.dataset.m === S.mode);
  document.body.classList.toggle('explore', S.mode === 'explore');
  if (S.mode === 'photo' && WHAT_MODE) $('whatBtn').click();   // What is this? belongs to Explore
  save(); requestRender();
}
for (const b of document.querySelectorAll('#modeSeg button')) b.addEventListener('click', () => setMode(b.dataset.m));
$('modeSeg').addEventListener('pointerdown', e => e.stopPropagation());
setMode(S.mode);
(function vfNoteEl() {
  const n = document.createElement('div'); n.id = 'vfNote'; $('skyWrap').appendChild(n);
  n.addEventListener('click', () => { VF.offAz = VF.offAlt = 0; localStorage.removeItem('nsp.vfAz'); localStorage.removeItem('nsp.vfAlt'); vfApply(); });
  n.title = 'Click to clear the line-up nudge';
})();
document.addEventListener('visibilitychange', async () => {
  if (VF.on && !document.hidden && !VF.lock) { try { VF.lock = await navigator.wakeLock.request('screen'); } catch (err) { /* ignore */ } }
});

// ---------------------------------------------------------------- console look (on by default) and the header's live MJD
const CONSOLE_ON = () => document.body.classList.contains('console');
const TERM_ON = () => document.body.classList.contains('term');
// Canvas accent colours for the look in use: [bracket/tag, reticle, tag text]
const LOOK_INK = () => TERM_ON() && document.body.classList.contains('red') ? ['rgba(150,150,150,0.95)', 'rgba(130,130,130,0.85)', '#a8a8a8'] : TERM_ON() ? ['rgba(77,255,136,0.95)', 'rgba(140,255,175,0.8)', '#b6ffcc'] : ORANGE() ? ['rgba(255,169,77,0.95)', 'rgba(255,204,138,0.75)', '#ffd9a8'] : ['rgba(90,168,255,0.95)', 'rgba(169,209,255,0.8)', '#cfe4ff'];
const ORANGE = () => document.body.classList.contains('orange');
(function consoleTheme() {
  // Three looks: plain, console (the default) and terminal (green screen, which builds on the console's layout).
  const saved = localStorage.getItem('nsp.theme') || (localStorage.getItem('nsp.console') === '0' ? 'plain' : 'console');
  const apply = v => {
    document.body.classList.toggle('console', v !== 'plain'); document.body.classList.toggle('term', v === 'term');
    const mc = document.querySelector('meta[name=theme-color]'); if (mc) mc.content = v === 'term' ? '#010402' : '#060810';
  };
  apply(saved); $('themeSel').value = saved;
  // Accent colour for Plain and Console: blue (the default) or the original orange.
  $('accentSel').value = ORANGE() ? 'orange' : 'blue';
  $('accentSel').addEventListener('change', () => {
    document.body.classList.toggle('orange', $('accentSel').value === 'orange'); localStorage.setItem('nsp.accent', $('accentSel').value);
    wedge.setStyle({ color: ORANGE() ? '#ffd166' : '#7fc0ff' }); window.nspLogos && nspLogos();
    SPOTS.layer.eachLayer(l => l.options.cluster && l.setStyle({ color: ORANGE() ? '#ffb347' : '#c9b8ff', fillColor: ORANGE() ? '#ff9a2e' : '#a58cf0' }));
    requestRender(false); drawTimeline(); if (typeof SP !== 'undefined' && SP.on) spDraw(true);
  });
  $('themeSel').addEventListener('change', () => {
    const v = $('themeSel').value; apply(v); localStorage.setItem('nsp.theme', v);
    requestRender(false); drawTimeline(); if (typeof SP !== 'undefined' && SP.on) spDraw(true);
  });
  // Modified Julian Date of the moment shown: days since 1858-11-17 00:00 UT.
  const tick = () => { const m = currentDate().getTime() / 86400000 + 40587; $('mjd').textContent = 'MJD ' + m.toFixed(3); };
  tick(); setInterval(tick, 1000);
})();
// The Settings checkbox and Solar system's "Moon sites" box are one switch.
document.querySelector('[data-show=moonSites]').addEventListener('change', e => { const b = document.getElementById('spMoonSitesOn'); if (b) b.checked = e.target.checked; if (typeof SP !== 'undefined' && SP.on) spDraw(true); });
