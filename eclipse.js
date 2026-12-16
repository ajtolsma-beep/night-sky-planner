// The Eclipses list: the next total solar and total lunar eclipses (Astronomy Engine), and a click that takes you
// there. A solar eclipse puts the camera at the point of greatest eclipse, at the moment of greatest eclipse, aimed
// at the Sun. A lunar eclipse keeps your spot if the Moon is up there at mid-eclipse, or moves to a city where it is
// high in a dark sky.
'use strict';

const ECL_CITIES = [
  ['Los Angeles', 34.05, -118.24], ['New York', 40.71, -74.0], ['Mexico City', 19.43, -99.13], ['Lima', -12.05, -77.04],
  ['São Paulo', -23.55, -46.63], ['London', 51.51, -0.13], ['Madrid', 40.42, -3.7], ['Cairo', 30.04, 31.24],
  ['Nairobi', -1.29, 36.82], ['Cape Town', -33.92, 18.42], ['Dubai', 25.2, 55.27], ['Delhi', 28.61, 77.21],
  ['Bangkok', 13.76, 100.5], ['Beijing', 39.9, 116.4], ['Tokyo', 35.68, 139.69], ['Sydney', -33.87, 151.21],
  ['Perth', -31.95, 115.86], ['Darwin', -12.46, 130.84], ['Alice Springs', -23.7, 133.88], ['Luxor', 25.69, 32.64], ['Jeddah', 21.49, 39.19], ['Christchurch', -43.53, 172.64], ['Auckland', -36.85, 174.76], ['Honolulu', 21.31, -157.86], ['Anchorage', 61.22, -149.9],
];

function eclList() {
  const now = A.MakeTime(new Date()), solar = [], lunar = [];
  let e = A.SearchGlobalSolarEclipse(now);
  for (let i = 0; i < 40 && solar.length < 4; i++, e = A.NextGlobalSolarEclipse(e.peak)) if (e.kind === 'total') solar.push(e);
  let l = A.SearchLunarEclipse(now);
  for (let i = 0; i < 40 && lunar.length < 4; i++, l = A.NextLunarEclipse(l.peak)) if (l.kind === 'total') lunar.push(l);
  return { solar, lunar };
}

// Where to stand for a lunar eclipse: here if the Moon is well up in a dark sky, else the best of the cities.
function eclLunarSpot(t) {
  const score = (lat, lon) => {
    const o = new A.Observer(lat, lon, 0), m = A.Equator('Moon', t, o, true, true), s = A.Equator('Sun', t, o, true, true);
    const ma = A.Horizon(t, o, m.ra, m.dec).altitude, sa = A.Horizon(t, o, s.ra, s.dec).altitude;
    return sa < -12 ? ma : ma - 90;
  };
  if (score(S.lat, S.lon) > 15) return null;
  let best = null;
  for (const [n, lat, lon] of ECL_CITIES) { const sc = score(lat, lon); if (!best || sc > best.sc) best = { n, lat, lon, sc }; }
  return best;
}

// A rough place name for a solar eclipse's greatest point (the nearest city on the list, with its distance).
function eclNear(lat, lon) {
  let best = null;
  for (const [n, la, lo] of ECL_CITIES) { const d = map.distance([lat, lon], [la, lo]) / 1000; if (!best || d < best.d) best = { n, d }; }
  return best && best.d < 1500 ? `${Math.round(best.d / 50) * 50 || 'near'}${best.d >= 50 ? ' km from ' : ' '}${best.n}` : `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(1)}°${lon >= 0 ? 'E' : 'W'}`;
}

// Put the planner's date and time on a moment (UTC), in the current time zone.
function eclSetTime(date) {
  if (typeof setMoment === 'function') return setMoment(date);
  const L = new Date(date.getTime() + S.tz * 3600000), h = L.getUTCHours(), m = L.getUTCMinutes();
  const day = new Date(Date.UTC(L.getUTCFullYear(), L.getUTCMonth(), L.getUTCDate() - (h < 12 ? 1 : 0)));
  S.date = day.toISOString().slice(0, 10);
  S.minutes = ((h * 60 + m - 720) % 1440 + 1440) % 1440;
}

function eclGo(kind, i) {
  const e = ECL.data[kind][i]; if (!e) return;
  if (SP.on) exitSpace(true);
  if (EX.on) exitExplore(true);
  let where;
  if (kind === 'solar') {
    placeCamera(e.latitude, e.longitude); map.setView([S.lat, S.lon], 6);
    where = eclNear(e.latitude, e.longitude);
  } else {
    const spot = eclLunarSpot(e.peak);
    if (spot) { placeCamera(spot.lat, spot.lon); map.setView([S.lat, S.lon], 6); where = spot.n; } else where = 'your spot';
  }
  eclSetTime(e.peak.date); PIN_MOMENT = true;
  const env = computeEnv(currentDate()), body = kind === 'solar' ? env.sun : env.moon;
  S.az = +body.az.toFixed(3); S.alt = +(body.alt + refr(body.alt)).toFixed(3);
  S.focal = kind === 'solar' ? 400 : 800;
  TARGET = kind === 'solar' ? { name: 'Sun', body: 'Sun' } : { name: 'Moon', body: 'Moon' };   // keep it centred as the time moves
  syncInputs(); save(); needNight = true; requestRender(true);
  eclClose();
  // Shown now and again once the terrain for the new spot has loaded (that clears the status line).
  const say = m => { setStatus(m); ECL.msg = m; setTimeout(() => { if (ECL.msg === m) setStatus(m); }, 3000); };
  if (kind === 'solar') {
    const secs = eclTotalSecs(e.peak);
    say(`Total solar eclipse, ${where}${secs ? `: ${Math.floor(secs / 60)} min ${Math.round(secs % 60)} s of totality` : ''}`);
  } else {
    const t = d => localStr(new Date(e.peak.date.getTime() + d * 60000)).replace(/^.*?, /, '');
    say(`Total lunar eclipse, ${where}: total ${t(-e.sd_total)}–${t(e.sd_total)}, partial ${t(-e.sd_partial)}–${t(e.sd_partial)}`);
  }
}

// How long totality lasts here: step out from the peak until the Moon no longer covers the Sun.
function eclTotalSecs(peak) {
  const total = ms => { const env = computeEnv(new Date(peak.date.getTime() + ms)); return env.solar && env.solar.total; };
  if (!total(0)) return 0;
  let a = 0, b = 0;
  while (a < 900 && total(-(a + 5) * 1000)) a += 5;
  while (b < 900 && total((b + 5) * 1000)) b += 5;
  return a + b;
}

const ECL = { data: null };
function eclClose() { $('eclCard').style.display = 'none'; $('eclBtn').classList.remove('on'); }
function eclOpen() {
  const card = $('eclCard');
  if (card.style.display === 'block') { eclClose(); return; }
  ECL.data = ECL.data || eclList();
  const d = ECL.data, fmt = t => t.date.toISOString().slice(0, 10);
  let h = '<button class="eclose" title="Close">×</button><h4>Total solar eclipses</h4>';
  d.solar.forEach((e, i) => { h += `<div class="erow" data-k="solar" data-i="${i}"><b>${fmt(e.peak)}</b><span>Longest near ${eclNear(e.latitude, e.longitude)}</span></div>`; });
  h += '<h4>Total lunar eclipses</h4>';
  d.lunar.forEach((e, i) => { h += `<div class="erow" data-k="lunar" data-i="${i}"><b>${fmt(e.peak)}</b><span>Totality ${Math.round(e.sd_total * 2)} min · seen from the night side of Earth</span></div>`; });
  h += '<div class="enote">Click one to go there at mid-eclipse. Your camera spot moves; set it back on the map after.</div>';
  card.innerHTML = h; card.style.display = 'block'; $('eclBtn').classList.add('on');
}
$('eclBtn').addEventListener('click', eclOpen);
for (const id of ['eclBtn', 'eclCard']) $(id).addEventListener('pointerdown', e => e.stopPropagation());
$('eclCard').addEventListener('wheel', e => e.stopPropagation());
$('eclCard').addEventListener('click', e => {
  if (e.target.closest('.eclose')) { eclClose(); return; }
  const r = e.target.closest('.erow'); if (r) eclGo(r.dataset.k, +r.dataset.i);
});
