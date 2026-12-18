// ---------------------------------------------------------------- photo spots on the map
// Where people take pictures: geotagged photos on Wikimedia Commons, grouped into hotspots (bigger = more photos),
// plus named landmarks from Wikipedia. Only the map's centre and radius are sent. Click one for pictures and
// "Put the camera here".
const SPOTS = { layer: L.layerGroup().addTo(map), cache: new Map(), timer: 0, token: 0 };
if (S.show.spots === undefined) S.show.spots = true;
const WM_UA = { 'Api-User-Agent': 'NightSkyPlanner/1.0 (personal)' };

async function wmJSON(host, params) {
  const u = `https://${host}/w/api.php?` + new URLSearchParams({ format: 'json', origin: '*', ...params });
  const r = await fetch(u, { headers: WM_UA }); if (!r.ok) throw new Error(r.status);
  return r.json();
}
async function spotsFetch(lat, lon, rad) {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)},${Math.round(rad / 1000)}`;
  if (SPOTS.cache.has(key)) return SPOTS.cache.get(key);
  const coord = `${lat.toFixed(5)}|${lon.toFixed(5)}`;
  const [photos, wiki] = await Promise.all([
    wmJSON('commons.wikimedia.org', { action: 'query', list: 'geosearch', gscoord: coord, gsradius: rad, gsnamespace: 6, gslimit: 500 })
      .then(j => j.query.geosearch).catch(() => []),
    wmJSON('en.wikipedia.org', { action: 'query', generator: 'geosearch', ggscoord: coord, ggsradius: rad, ggslimit: 60,
      prop: 'coordinates|pageimages|description', piprop: 'thumbnail', pithumbsize: 240 })
      .then(j => Object.values((j.query || {}).pages || {})).catch(() => []),
  ]);
  const res = { photos, wiki };
  SPOTS.cache.set(key, res);
  return res;
}
function spotsUpdate() {
  if (SPOTS.popup) return;                 // a popup's own pan shouldn't clear it away
  clearTimeout(SPOTS.timer);
  SPOTS.timer = setTimeout(async () => {
    SPOTS.layer.clearLayers();
    if (!S.show.spots || map.getZoom() < 10) return;
    const c = map.getCenter(), b = map.getBounds();
    const rad = Math.min(10000, Math.round(c.distanceTo(b.getNorthEast())));
    const token = ++SPOTS.token, { photos, wiki } = await spotsFetch(c.lat, c.lng, rad);
    if (token !== SPOTS.token) return;
    // Hotspots: photos grouped into ~30 px cells on the current map.
    const cells = new Map();
    for (const p of photos) {
      const pt = map.latLngToContainerPoint([p.lat, p.lon]), k = Math.floor(pt.x / 30) + ',' + Math.floor(pt.y / 30);
      if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p);
    }
    for (const list of cells.values()) {
      const lat = list.reduce((s, p) => s + p.lat, 0) / list.length, lon = list.reduce((s, p) => s + p.lon, 0) / list.length;
      const m = L.circleMarker([lat, lon], { radius: Math.min(16, 3 + 2.2 * Math.sqrt(list.length)), color: document.body.classList.contains('orange') ? '#ffb347' : '#c9b8ff', weight: 1, cluster: true,
        fillColor: document.body.classList.contains('orange') ? '#ff9a2e' : '#a58cf0', fillOpacity: 0.45 }).addTo(SPOTS.layer);
      m.bindTooltip(`${list.length} photo${list.length > 1 ? 's' : ''} taken here`);
      m.on('click', () => spotsPhotoPopup(m, list, lat, lon));
    }
    for (const w of wiki) {
      if (!w.coordinates) continue;
      const { lat, lon } = w.coordinates[0];
      const m = L.circleMarker([lat, lon], { radius: 6, color: '#bfe3ff', weight: 2, fillColor: '#3d8bfd', fillOpacity: 0.9 }).addTo(SPOTS.layer);
      m.bindTooltip(w.title);
      m.bindPopup(`<div class="spotPop"><b>${esc(w.title)}</b>${w.description ? `<div class="spotSub">${esc(w.description)}</div>` : ''}` +
        (w.thumbnail ? `<img src="${esc(w.thumbnail.source)}" class="spotImg">` : '') +
        `<div class="spotBtns"><button data-cam="${lat},${lon}">Put the camera here</button>` +
        `<a href="https://en.wikipedia.org/wiki/${encodeURIComponent(w.title.replace(/ /g, '_'))}" target="_blank" rel="noopener">Wikipedia</a></div></div>`, { maxWidth: 280 });
    }
  }, 500);
}
async function spotsPhotoPopup(m, list, lat, lon) {
  const titles = list.slice(0, 6).map(p => p.title);
  m.bindPopup(`<div class="spotPop"><b>${list.length} photo${list.length > 1 ? 's' : ''} taken here</b><div class="spotSub">Loading…</div></div>`, { maxWidth: 320 }).openPopup();
  let thumbs = [];
  try {
    const j = await wmJSON('commons.wikimedia.org', { action: 'query', titles: titles.join('|'), prop: 'imageinfo', iiprop: 'url', iiurlwidth: 150 });
    thumbs = Object.values(j.query.pages).filter(p => p.imageinfo).map(p => ({ t: p.title, src: p.imageinfo[0].thumburl, page: p.imageinfo[0].descriptionurl }));
  } catch (e) { /* show the list without pictures */ }
  m.setPopupContent(`<div class="spotPop"><b>${list.length} photo${list.length > 1 ? 's' : ''} taken here</b>` +
    `<div class="spotGrid">${thumbs.map(t => `<a href="${esc(t.page)}" target="_blank" rel="noopener" title="${esc(t.t.replace(/^File:/, ''))}"><img src="${esc(t.src)}"></a>`).join('')}</div>` +
    `<div class="spotSub">Photos from Wikimedia Commons</div>` +
    `<div class="spotBtns"><button data-cam="${lat},${lon}">Put the camera here</button></div></div>`);
}
map.getContainer().addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('button[data-cam]'); if (!b) return;
  const [la, lo] = b.dataset.cam.split(',').map(Number); map.closePopup(); placeCamera(la, lo);
});
map.on('moveend zoomend', spotsUpdate);
map.on('popupopen', () => { SPOTS.popup = true; });
map.on('popupclose', () => { SPOTS.popup = false; });
document.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.show === 'spots') spotsUpdate(); });
spotsUpdate();
