// Light pollution: David Lorenz's Light Pollution Atlas 2022 (from VIIRS satellite data, djlorenz.github.io).
// - A map overlay you can switch on in the layers menu.
// - Whenever the camera moves to a new spot, the sky-darkness (Bortle) setting follows the atlas there.
// The atlas tiles are colour zones; each zone's artificial-to-natural sky brightness ratio gives an SQM estimate
// (natural sky 22.0 mag/arcsec²), and the zone maps to a Bortle class as observers usually match them.
'use strict';

const LP_URL = 'https://djlorenz.github.io/astronomy/image_tiles/tiles2022/tile_{z}_{x}_{y}.png';
const LP_ZONES = [   // [colour, zone, upper brightness ratio, Bortle]
  [[0, 0, 0], '0', 0.01, 1], [[34, 34, 34], '1a', 0.06, 1], [[66, 66, 66], '1b', 0.11, 2], [[20, 47, 114], '2a', 0.19, 2],
  [[33, 84, 216], '2b', 0.33, 2], [[15, 87, 20], '3a', 0.58, 3], [[31, 161, 42], '3b', 1.0, 4], [[110, 100, 30], '4a', 1.73, 4],
  [[184, 166, 37], '4b', 3.0, 5], [[191, 100, 30], '5a', 5.2, 5], [[253, 150, 80], '5b', 9, 6], [[251, 90, 73], '6a', 15.6, 7],
  [[251, 153, 138], '6b', 27, 7], [[160, 160, 160], '7a', 47, 8], [[242, 242, 242], '7b', 81, 9], [[255, 255, 255], '8', 140, 9],
];

// The overlay. The tiles are 1024 px, so zoom offset -2; the atlas goes to file zoom 6 (~600 m a pixel).
const lpLayer = L.tileLayer(LP_URL, { crossOrigin: true, tileSize: 1024, zoomOffset: -2, minNativeZoom: 2, maxNativeZoom: 8, maxZoom: 19, opacity: 0.55,
  attribution: 'Light pollution: <a href="https://djlorenz.github.io/astronomy/lp/" target="_blank">D. Lorenz atlas 2022</a> (VIIRS)' });
layersCtl.addOverlay(lpLayer, 'Light pollution (Bortle)');

const LP_TILES = new Map();
function lpTile(x, y) {
  const key = x + '_' + y;
  if (!LP_TILES.has(key)) LP_TILES.set(key, new Promise(res => {
    const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => { const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); res(g); };
    im.onerror = () => res(null);                     // no tile: open ocean or wilderness, zone 0
    im.src = LP_URL.replace('{z}', 6).replace('{x}', x).replace('{y}', y);
  }));
  return LP_TILES.get(key);
}
// The zone at a place: the most common zone in a 5 x 5 pixel patch (about 3 km), so a lone pixel doesn't decide it.
async function lpAt(lat, lon) {
  const n = 64, X = (lon + 180) / 360 * n, la = clamp(lat, -85, 85) * D2R, Y = (1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2 * n;
  const tx = Math.floor(X), ty = Math.floor(Y), g = await lpTile(tx, ty);
  if (!g) return LP_ZONES[0];
  const px = clamp(Math.floor((X - tx) * 1024) - 2, 0, 1019), py = clamp(Math.floor((Y - ty) * 1024) - 2, 0, 1019), d = g.getImageData(px, py, 5, 5).data;
  const votes = new Map();
  for (let i = 0; i < d.length; i += 4) {
    let best = 0, bd = Infinity;
    for (let z = 0; z < LP_ZONES.length; z++) { const c = LP_ZONES[z][0], e = (c[0] - d[i]) ** 2 + (c[1] - d[i + 1]) ** 2 + (c[2] - d[i + 2]) ** 2; if (e < bd) { bd = e; best = z; } }
    if (d[i + 3] < 128) best = 0;
    votes.set(best, (votes.get(best) || 0) + 1);
  }
  return LP_ZONES[[...votes.entries()].sort((a, b) => b[1] - a[1])[0][0]];
}
let lpReq = 0;
async function lpLookup(lat, lon) {
  const id = ++lpReq, z = await lpAt(lat, lon);
  if (id !== lpReq || !z) return;
  const sqm = 22.0 - 2.5 * Math.log10(1 + z[2] * 0.75);
  S.bortle = z[3]; S.lpNote = `From the light pollution atlas: zone ${z[1]}, about ${sqm.toFixed(2)} mag/arcsec².`;
  needNight = true; syncInputs(); save(); requestRender(true);
}
