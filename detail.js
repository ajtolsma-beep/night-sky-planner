// Night Sky Planner: detail that appears as you zoom in.
//  - Sky photos: real survey images of the patch you're framing (CDS hips2fits, no key).
//    Mellinger colour (wide-field) from ~80° of view down, DSS2 colour (Palomar/UK Schmidt plates) below ~16°.
//  - The Moon: NASA LRO colour map on a lit sphere, with the real phase, libration and tilt.
//  - Deep-sky targets: outlines, names and "frame it".
// Loaded before app.js; uses its globals only inside functions.

// Positions checked against CDS Sesame/SIMBAD on 2026-12-15 (cluster centres from Gaia).
// ---------------------------------------------------------------- deep-sky targets (J2000 RA/Dec in degrees, size in arcmin): all 110 Messier objects plus favourites
const DSO = [
  // [name, ra, dec, size, type]  type: g galaxy, n nebula, c cluster, d dark/dust region, s star cloud
  ['Andromeda Galaxy (M31)', 10.685, 41.269, 190, 'g'],
  ['Triangulum Galaxy (M33)', 23.462, 30.660, 70, 'g'],
  ['Orion Nebula (M42)', 83.822, -5.391, 65, 'n'],
  ['Horsehead & Flame', 85.30, -2.20, 60, 'n'],
  ["Barnard's Loop", 86.5, -1.0, 600, 'n'],
  ['M78', 86.69, 0.08, 8, 'n'],
  ['Pleiades (M45)', 56.75, 24.117, 110, 'c'],
  ['Hyades', 67.447, 16.948, 330, 'c'],
  ['California Nebula', 60.825, 36.422, 160, 'n'],
  ['Crab Nebula (M1)', 83.633, 22.015, 7, 'n'],
  ['Flaming Star Nebula', 79.35, 34.383, 37, 'n'],
  ['Spaghetti Nebula', 85.2, 28.0, 180, 'n'],
  ['Jellyfish Nebula', 94.25, 22.5, 50, 'n'],
  ['Witch Head Nebula', 75.5, -7.9, 180, 'n'],
  ['Rosette Nebula', 97.98, 4.95, 80, 'n'],
  ['Cone / Christmas Tree', 100.25, 9.9, 40, 'n'],
  ['Seagull Nebula', 106.0, -10.6, 120, 'n'],
  ["Thor's Helmet", 109.625, -13.227, 16, 'n'],
  ['Beehive (M44)', 130.1, 19.67, 95, 'c'],
  ["Bode's Galaxy (M81)", 148.888, 69.065, 26, 'g'],
  ['Cigar Galaxy (M82)', 148.968, 69.68, 11, 'g'],
  ['Leo Triplet', 170.06, 13.3, 40, 'g'],
  ['Carina Nebula', 161.265, -59.867, 120, 'n'],
  ['Southern Pleiades', 160.75, -64.4, 50, 'c'],
  ['Running Chicken Nebula', 174.583, -63.373, 75, 'n'],
  ['Coalsack', 191.0, -62.5, 400, 'd'],
  ['Sombrero Galaxy (M104)', 189.998, -11.623, 9, 'g'],
  ['Black Eye Galaxy (M64)', 194.18, 21.68, 10, 'g'],
  ['Whirlpool Galaxy (M51)', 202.47, 47.195, 11, 'g'],
  ['Omega Centauri', 201.697, -47.479, 36, 'c'],
  ['Centaurus A', 201.365, -43.019, 25, 'g'],
  ['Pinwheel Galaxy (M101)', 210.802, 54.349, 29, 'g'],
  ['Hercules Cluster (M13)', 250.423, 36.461, 20, 'c'],
  ['Rho Ophiuchi clouds', 246.8, -24.0, 300, 'd'],
  ['Prawn Nebula', 254.3, -40.45, 60, 'n'],
  ["Cat's Paw Nebula", 260.2, -35.95, 40, 'n'],
  ['Butterfly Cluster (M6)', 265.08, -32.25, 25, 'c'],
  ['Ptolemy Cluster (M7)', 268.46, -34.79, 80, 'c'],
  ['Lagoon Nebula (M8)', 270.904, -24.387, 90, 'n'],
  ['Trifid Nebula (M20)', 270.596, -23.03, 28, 'n'],
  ['Sagittarius Star Cloud (M24)', 274.2, -18.55, 90, 's'],
  ['Eagle Nebula (M16)', 274.7, -13.807, 35, 'n'],
  ['Omega Nebula (M17)', 275.196, -16.171, 20, 'n'],
  ['M22', 279.1, -23.9, 32, 'c'],
  ['Wild Duck Cluster (M11)', 282.77, -6.27, 14, 'c'],
  ['Ring Nebula (M57)', 283.396, 33.029, 1.4, 'n'],
  ['Dumbbell Nebula (M27)', 299.901, 22.721, 8, 'n'],
  ['Crescent Nebula', 303.03, 38.35, 20, 'n'],
  ['Sadr region', 305.56, 40.26, 120, 'n'],
  ['Veil Nebula', 312.75, 30.72, 180, 'n'],
  ['North America Nebula', 314.75, 44.33, 120, 'n'],
  ['Pelican Nebula', 312.75, 44.35, 60, 'n'],
  ['Iris Nebula', 315.4, 68.17, 18, 'n'],
  ["Elephant's Trunk (IC 1396)", 324.75, 57.5, 170, 'n'],
  ['Helix Nebula', 337.41, -20.84, 16, 'n'],
  ['Wizard Nebula', 341.8, 58.1, 25, 'n'],
  ['Bubble Nebula', 350.2, 61.2, 15, 'n'],
  ['Pacman Nebula', 13.2, 56.62, 35, 'n'],
  ['Double Cluster', 35.16, 57.14, 60, 'c'],
  ['Heart Nebula', 38.2, 61.45, 150, 'n'],
  ['Soul Nebula', 42.8, 60.4, 150, 'n'],
  ['Sculptor Galaxy', 11.888, -25.288, 27, 'g'],
  ['47 Tucanae', 6.024, -72.081, 30, 'c'],
  ['Small Magellanic Cloud', 13.187, -72.829, 320, 'g'],
  ['Large Magellanic Cloud', 80.894, -69.756, 650, 'g'],
  ['Tarantula Nebula', 84.68, -69.1, 40, 'n'],
  // The rest of the Messier catalogue (d3-celestial messier.json)
  ["M2", 323.375, -0.817, 13, 'c'],
  ["M3", 205.550, 28.383, 16, 'c'],
  ["M4", 245.900, -26.533, 26, 'c'],
  ["M5", 229.650, 2.083, 17, 'c'],
  ["M9", 259.800, -18.517, 9, 'c'],
  ["M10", 254.275, -4.100, 15, 'c'],
  ["M12", 251.800, -1.950, 14, 'c'],
  ["M14", 264.400, -3.250, 12, 'c'],
  ["M15", 322.500, 12.167, 12, 'c'],
  ["M18", 274.975, -17.133, 9, 'c'],
  ["M19", 255.650, -26.267, 14, 'c'],
  ["M21", 271.036, -22.505, 13, 'c'],
  ["M23", 269.200, -19.017, 27, 'c'],
  ["M25", 277.937, -19.114, 32, 'c'],
  ["M26", 281.300, -9.400, 15, 'c'],
  ["M28", 276.125, -24.867, 11, 'c'],
  ["M29", 305.942, 38.487, 7, 'c'],
  ["M30", 325.100, -23.183, 11, 'c'],
  ["M32", 10.675, 40.867, 9, 'g'],
  ["M34", 40.500, 42.783, 35, 'c'],
  ["M35", 92.225, 24.333, 28, 'c'],
  ["M36", 84.025, 34.133, 12, 'c'],
  ["M37", 88.100, 32.550, 24, 'c'],
  ["M38", 82.175, 35.833, 21, 'c'],
  ["M39", 322.889, 48.247, 32, 'c'],
  ["M40", 185.600, 58.083, 5, 'g'],
  ["M41", 101.499, -20.716, 38, 'c'],
  ["M43", 83.900, -5.267, 20, 'n'],
  ["M46", 115.450, -14.817, 27, 'c'],
  ["M47", 114.150, -14.500, 30, 'c'],
  ["M48", 123.450, -5.800, 54, 'c'],
  ["M49", 187.450, 8.000, 10, 'g'],
  ["M50", 105.684, -8.365, 16, 'c'],
  ["M52", 351.195, 61.59, 13, 'c'],
  ["M53", 198.225, 18.167, 13, 'c'],
  ["M54", 283.775, -30.483, 9, 'c'],
  ["M55", 295.000, -30.967, 19, 'c'],
  ["M56", 289.150, 30.183, 7, 'c'],
  ["M58", 189.425, 11.817, 6, 'g'],
  ["M59", 190.500, 11.650, 5, 'g'],
  ["M60", 190.925, 11.550, 7, 'g'],
  ["M61", 185.475, 4.467, 7, 'g'],
  ["M62", 255.300, -30.117, 14, 'c'],
  ["Sunflower Galaxy (M63)", 198.950, 42.033, 13, 'g'],
  ["M65", 169.725, 13.083, 10, 'g'],
  ["M66", 170.050, 12.983, 9, 'g'],
  ["M67", 132.846, 11.814, 30, 'c'],
  ["M68", 189.875, -26.750, 12, 'c'],
  ["M69", 277.850, -32.350, 7, 'c'],
  ["M70", 280.800, -32.300, 8, 'c'],
  ["M71", 298.450, 18.783, 7, 'c'],
  ["M72", 313.375, -12.533, 6, 'c'],
  ["4 Star asterism (M73)", 314.725, -12.633, 5, 'g'],
  ["M74", 24.175, 15.783, 11, 'g'],
  ["M75", 301.525, -21.917, 6, 'c'],
  ["Little Dumbbell Nebula (M76)", 25.600, 51.567, 2, 'n'],
  ["Cetus A (M77)", 40.675, -0.017, 7, 'g'],
  ["M79", 81.044, -24.524, 9, 'c'],
  ["M80", 244.250, -22.983, 9, 'c'],
  ["Southern Pinwheel (M83)", 204.250, -29.867, 13, 'g'],
  ["M84", 186.275, 12.883, 7, 'g'],
  ["M85", 186.350, 18.183, 7, 'g'],
  ["M86", 186.550, 12.950, 9, 'g'],
  ["Virgo A (M87)", 187.700, 12.400, 8, 'g'],
  ["M88", 188.000, 14.417, 7, 'g'],
  ["M89", 188.925, 12.550, 5, 'g'],
  ["M90", 189.200, 13.167, 10, 'g'],
  ["M91", 188.850, 14.500, 5, 'g'],
  ["M92", 259.275, 43.133, 11, 'c'],
  ["M93", 116.150, -23.867, 22, 'c'],
  ["Cat\u2019s Eye Galaxy (M94)", 192.725, 41.117, 11, 'g'],
  ["M95", 161.000, 11.700, 3, 'g'],
  ["M96", 161.700, 11.817, 8, 'g'],
  ["Owl Nebula (M97)", 168.700, 55.017, 3, 'n'],
  ["M98", 183.450, 14.900, 10, 'g'],
  ["M99", 184.700, 14.417, 5, 'g'],
  ["M100", 185.725, 15.817, 7, 'g'],
  ["Spindle (M102)", 226.623, 55.760, 5, 'g'],
  ["M103", 23.300, 60.700, 6, 'c'],
  ["M105", 161.950, 12.583, 5, 'g'],
  ["M106", 184.750, 47.300, 19, 'g'],
  ["M107", 248.125, -13.050, 10, 'c'],
  ["M108", 167.875, 55.667, 9, 'g'],
  ["M109", 179.400, 53.383, 8, 'g'],
  ["M110", 10.100, 41.683, 22, 'g'],
].map(([name, ra, dec, size, type]) => ({ name, ra, dec, size, type, v: radec2vec(ra, dec) }));
const DSO_COL = { g: '#ffd9a0', n: '#ff9fb2', c: '#a8d8ff', d: '#b9b0a0', s: '#ffe8b0' };

// Clickable: each drawn target's circle and label, so a click opens its Wikipedia page.
let DSO_HITS = [];
function dsoWiki(o) {
  const m = o.name.match(/\(M(\d+)\)$|^M(\d+)$/);
  if (m) return `https://en.wikipedia.org/wiki/Messier_${m[1] || m[2]}`;
  const t = DSO_WIKI[o.name];
  if (t) return `https://en.wikipedia.org/wiki/${encodeURIComponent(t.replace(/ /g, '_'))}`;
  return `https://en.wikipedia.org/w/index.php?go=Go&search=${encodeURIComponent(o.name)}`;
}
// Wikipedia article for each non-Messier target (checked against Wikipedia's titles 2026-12-15).
const DSO_WIKI = {"Horsehead & Flame": "Horsehead Nebula", "Barnard's Loop": "Barnard's Loop", "Hyades": "Hyades (star cluster)", "California Nebula": "California Nebula", "Flaming Star Nebula": "Flaming Star Nebula", "Spaghetti Nebula": "Simeis 147", "Jellyfish Nebula": "IC 443", "Witch Head Nebula": "Witch Head Nebula", "Rosette Nebula": "Rosette Nebula", "Cone / Christmas Tree": "Cone Nebula", "Seagull Nebula": "IC 2177", "Thor's Helmet": "Thor's Helmet", "Leo Triplet": "Leo Triplet", "Carina Nebula": "Carina Nebula", "Southern Pleiades": "IC 2602", "Running Chicken Nebula": "IC 2944", "Coalsack": "Coalsack Nebula", "Omega Centauri": "Omega Centauri", "Centaurus A": "Centaurus A", "Rho Ophiuchi clouds": "Rho Ophiuchi cloud complex", "Prawn Nebula": "IC 4628", "Cat's Paw Nebula": "Cat's Paw Nebula", "Crescent Nebula": "Crescent Nebula", "Sadr region": "Gamma Cygni Nebula", "Veil Nebula": "Veil Nebula", "North America Nebula": "North America Nebula", "Pelican Nebula": "Pelican Nebula", "Iris Nebula": "Iris Nebula", "Elephant's Trunk (IC 1396)": "IC 1396", "Helix Nebula": "Helix Nebula", "Wizard Nebula": "NGC 7380", "Bubble Nebula": "Bubble Nebula", "Pacman Nebula": "NGC 281", "Double Cluster": "Double Cluster", "Heart Nebula": "Heart Nebula", "Soul Nebula": "Soul Nebula", "Sculptor Galaxy": "Sculptor Galaxy", "47 Tucanae": "47 Tucanae", "Small Magellanic Cloud": "Small Magellanic Cloud", "Large Magellanic Cloud": "Large Magellanic Cloud", "Tarantula Nebula": "Tarantula Nebula"};
function dsoAt(x, y) {
  for (let i = DSO_HITS.length - 1; i >= 0; i--) {
    const h = DSO_HITS[i];
    if (Math.hypot(x - h.x, y - h.y) <= Math.max(h.r, 10) || (x >= h.lx && x <= h.lx + h.lw && y >= h.ly - 13 && y <= h.ly + 4)) return h.o;
  }
  return null;
}
function drawDSO(c, P, env) {
  const minDim = Math.min(W, H);
  DSO_HITS = [];
  for (const o of DSO) {
    const e = hor2enu(mul(env.eqj2hor, o.v));
    if (e[2] < -0.02) continue;
    const p = P.project(e);
    const r = P.fpx * Math.tan(o.size / 120 * D2R);
    if (!onScreen(p, r + 40)) continue;
    if (r < 3 || r > minDim * 1.2) continue;                 // too small to matter, or bigger than the view
    const col = DSO_COL[o.type];
    c.save();
    c.strokeStyle = col; c.globalAlpha = 0.55; c.lineWidth = 1; c.setLineDash([4, 4]);
    c.beginPath(); c.arc(p[0], p[1], Math.max(r, 6), 0, 6.2832); c.stroke();
    c.restore();
    const lx = p[0] + Math.max(r, 6) * 0.72 + 4, ly = p[1] - Math.max(r, 6) * 0.72;
    if (S.show.labels) label(c, o.name, lx, ly, col);   // names follow the Labels checkbox; circles stay
    // Only a circle that isn't most of the view is a click target (a huge one would swallow every click).
    if (r < minDim * 0.4) DSO_HITS.push({ o, x: p[0], y: p[1], r: Math.max(r, 6), lx, ly, lw: S.show.labels ? c.measureText(o.name).width : 0 });
  }
}

// Aim at a target and pick the focal length that frames it (object about half the short side).
function frameTarget(o, anim) {
  const env = lastEnv; if (!env) return;
  const e = o.enu || hor2enu(mul(env.eqj2hor, o.v)), aa = enu2altaz(e);
  const sz = SENSORS[S.sensor], short = Math.min(sz.w, sz.h);
  const want = Math.max(o.size / 60, o.minDeg || 0.25) / 0.5;   // short side spans twice the object
  const f = o.keepFocal ? S.focal : Math.round(clamp(short / 2 / Math.tan(want / 2 * D2R), 10, o.maxF || 10000));
  if (anim) skyGoTo(aa.az, aa.alt, f);
  else { TARGET = null; S.az = +aa.az.toFixed(6); S.alt = +aa.alt.toFixed(6); S.focal = f; syncInputs(); save(); requestRender(); }
  if (aa.alt < 0) setStatus(`${o.name} is below the horizon right now.`);
  TARGET = { name: o.name, v: o.v, body: o.body, planet: o.planet };   // followed from now on as time moves
}
// Glide the view to an aim and focal length (a click on something takes you there).
let SKY_ANIM = null;
function skyGoTo(az1, alt1, f1, ms = 900) {
  TARGET = null;                                       // a new aim: whoever set it sets the target again after
  let az0 = S.az; while (az1 - az0 > 180) az0 += 360; while (az0 - az1 > 180) az0 -= 360;
  const a = SKY_ANIM = { t0: performance.now(), az0, alt0: S.alt, f0: S.focal, az1, alt1, f1 };
  const ease = u => u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  const step = () => {
    if (SKY_ANIM !== a) return;
    const u = Math.min(1, (performance.now() - a.t0) / ms), k = ease(u);
    S.az = +(((a.az0 + (a.az1 - a.az0) * k) % 360 + 360) % 360).toFixed(6);
    S.alt = +(a.alt0 + (a.alt1 - a.alt0) * k).toFixed(6);
    const f = Math.exp(Math.log(a.f0) + (Math.log(a.f1) - Math.log(a.f0)) * k);
    S.focal = f < 100 ? +f.toFixed(1) : Math.round(f);
    syncInputs();
    if (u < 1) { requestRender(true); requestAnimationFrame(step); } else { SKY_ANIM = null; save(); requestRender(); }
  };
  requestAnimationFrame(step);
}

// ---------------------------------------------------------------- sky photos
// Drawn from HiPS tiles: the sky cut into HEALPix squares of 512x512 px, at zoom levels ("orders") where each step down
// halves the tile's size. tools/server.py serves them from hips/ on disk (fetching any missing tile once and keeping it).
// Each visible tile is drawn as a small mesh, every vertex placed through the same sky -> screen path as the catalogue
// stars (refraction included). A coarser level is drawn underneath as a backstop, so nothing is ever blank while the
// sharp tiles arrive, and each new tile fades in.
const SURVEYS = {
  // bp: the survey's sky background (set to black); knee: a soft toe above it, so the background's grain goes to black
  // without a hard cut-off. DSS2's background sits at ~7-11 with blotchy grain to ~15.
  // Mellinger's floor comes from its whole-sky tiles (order 0, blocks ~7° wide) at the darkest 5%: that flattens the
  // mosaic's uneven sky haze but leaves the Milky Way's glow (measured against its own dust lanes).
  mel: { name: 'Mellinger colour', maxOrder: 4, frame: 'gal', bp: [2, 2, 2], knee: 6, gain: 1.15, floorQ: 0.05, floorK: 0.6, floorBase: [15, 28, 39] },
  // DSS2 tiles have the plate's local sky floor subtracted first (bakeTile), so bp/knee here only take out what's left.
  dss: { name: 'DSS2 colour', maxOrder: 9, frame: 'eqj', bp: [3, 3, 3], knee: 10, gain: 1.25, shoulder: 0.42, white: 0.9, floorQ: 0.25, floorCap: 18, floorMin: true },
};
const PHOTO_FADE = [92, 70];          // view width (deg) where the photo starts / is fully in
const DSS_IN = [24, 16];              // view width (deg) where DSS2 takes over from Mellinger
const TILE_FADE_MS = 300, TILE_MAX = 400, LOAD_MAX = 8;
const TILES = new Map();              // key -> { img, t0 } once loaded; { loading } while in flight; { failed } on error
let TILE_WANT = [], TILE_INFLIGHT = 0, PHOTO_NAME = '';
const enu2eqj = (env, v) => mul(env.hor2eqj, [v[1], -v[0], v[2]]);
const eqj2enu = (env, v) => hor2enu(mul(env.eqj2hor, v));
const viewFov = P => 2 * Math.atan(W / 2 / P.fpx) * R2D;
// J2000 equatorial -> galactic (IAU); its transpose goes back.
const GAL = [[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.4448296300, 0.7469822445], [-0.8676661490, -0.1980763734, 0.4559837762]];
const eqjToGal = v => GAL.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const galToEqj = v => [GAL[0][0] * v[0] + GAL[1][0] * v[1] + GAL[2][0] * v[2], GAL[0][1] * v[0] + GAL[1][1] * v[1] + GAL[2][1] * v[2], GAL[0][2] * v[0] + GAL[1][2] * v[1] + GAL[2][2] * v[2]];

// HEALPix (NESTED), just what tiles need.
const HP_JR = [2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4], HP_JP = [1, 3, 5, 7, 0, 2, 4, 6, 1, 3, 5, 7];
function hpCompact(v) { let r = 0; for (let b = 0; b < 15; b++) r |= ((v >>> (2 * b)) & 1) << b; return r; }
function hpXYF(order, pix) { const face = Math.floor(pix / (1 << 2 * order)), p = pix - face * (1 << 2 * order); return [hpCompact(p), hpCompact(p >>> 1), face]; }
function hpVec(x, y, face) {            // face fractions x, y in [0,1] -> unit vector in the survey's frame
  const jr = HP_JR[face] - x - y; let nr, z;
  if (jr < 1) { nr = jr; z = 1 - nr * nr / 3; } else if (jr > 3) { nr = 4 - jr; z = nr * nr / 3 - 1; } else { nr = 1; z = (2 - jr) * 2 / 3; }
  let t = HP_JP[face] * nr + x - y; t = ((t % 8) + 8) % 8;
  const phi = nr < 1e-15 ? 0 : Math.PI / 4 * t / nr, s = Math.sqrt(Math.max(0, 1 - z * z));
  return [s * Math.cos(phi), s * Math.sin(phi), z];
}
const hpTileDeg = o => 58.63 / (1 << o);                       // a tile's rough width
const tileUrl = (s, o, pix) => `${hipsBase(s)}/Norder${o}/Dir${Math.floor(pix / 10000) * 10000}/Npix${pix}.jpg`;

// The tiles of one order that touch the view (a cone test, walking down from the 12 base tiles).
function visibleTiles(order, dir, viewR) {
  const out = [];
  const walk = (o, pix) => {
    const [ix, iy, face] = hpXYF(o, pix), ns = 1 << o, c = hpVec((ix + 0.5) / ns, (iy + 0.5) / ns, face);
    const sep = Math.acos(clamp(c[0] * dir[0] + c[1] * dir[1] + c[2] * dir[2], -1, 1));
    if (o > 0 && sep > viewR + hpTileDeg(o) * D2R) return;
    if (o === order) { out.push({ pix, sep }); return; }
    for (let k = 0; k < 4; k++) walk(o + 1, pix * 4 + k);
  };
  for (let f = 0; f < 12; f++) walk(0, f);
  return out;
}

// Load a tile and keep its raw pixels. DSS2 tiles also get a floor grid: the sky background (25th percentile, per
// channel) in each of 8x8 blocks, which finer tiles use to take out the plate's own sky level and grain.
function loadTile(s, o, pix) {
  const key = `${s}/${o}/${pix}`;
  TILES.set(key, { loading: true }); TILE_INFLIGHT++;
  const im = new Image(); im.crossOrigin = 'anonymous';
  im.onload = () => {
    TILE_INFLIGHT--;
    const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
    const raw = g.getImageData(0, 0, cv.width, cv.height);
    TILES.delete(key); TILES.set(key, { raw, cv, grid: s === 'dss' || o === 0 ? floorGrid(raw, SURVEYS[s]) : null, baked: null, t0: 0 });
    if (TILES.size > TILE_MAX) for (const [kk, t] of TILES) { if (TILES.size <= TILE_MAX) break; if (t.raw) TILES.delete(kk); }
    pumpTiles(); requestRender();
  };
  im.onerror = () => { TILE_INFLIGHT--; TILES.set(key, { failed: true }); pumpTiles(); };
  im.src = tileUrl(s, o, pix);
}
const FG = 8;                           // floor grid: FG x FG blocks per tile
function floorGrid(raw, sv) {
  const q = sv.floorQ;
  const N = raw.width, B = N / FG, d = raw.data, grid = [new Float32Array(FG * FG), new Float32Array(FG * FG), new Float32Array(FG * FG)];
  const hist = new Uint32Array(256);
  for (let bx = 0; bx < FG; bx++) for (let by = 0; by < FG; by++) for (let ch = 0; ch < 3; ch++) {
    hist.fill(0); let n = 0;
    for (let r = bx * B; r < (bx + 1) * B; r += 2) for (let c = by * B; c < (by + 1) * B; c += 2) { hist[d[(r * N + c) * 4 + ch]]++; n++; }
    let acc = 0, v = 0; while (v < 255 && acc + hist[v] < n * q) acc += hist[v++];
    grid[ch][bx * FG + by] = v;          // bx runs down the rows (face x), by across the columns (face y)
  }
  // DSS2: the floor is the plate's sky (7-16 here), never a nebula. Take the lowest of each block and its neighbours,
  // and cap it below nebula brightness, so bright nebulosity (the Pleiades, Orion) is never subtracted as "sky" and
  // neighbouring tiles agree along their shared edge.
  if (sv.floorMin) for (let ch = 0; ch < 3; ch++) {
    const g = grid[ch], m = new Float32Array(FG * FG);
    for (let bx = 0; bx < FG; bx++) for (let by = 0; by < FG; by++) {
      let v = 255;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const x = bx + dx, y = by + dy;
        if (x >= 0 && y >= 0 && x < FG && y < FG) v = Math.min(v, g[x * FG + y]);
      }
      m[bx * FG + by] = Math.min(v, sv.floorCap);
    }
    grid[ch] = m;
  }
  return grid;
}
// Bake a tile for drawing: subtract the floor (bilinear from the source tile's grid), then the black-point curve.
// src: the tile whose grid to use (this tile or a coarser one containing it); d = order difference; sx, sy = which
// sub-square of src this tile is.
function bakeTile(sv, tl, src, d, sx, sy) {
  const raw = tl.raw, N = raw.width, out = new ImageData(N, N), o = out.data, r0 = raw.data, lut = tileLut(sv), sc = 1 << d;
  const wts = new Float32Array(N * 2), idx = new Int32Array(N);
  for (let p = 0; p < N; p++) {            // shared for rows and columns: position across the source grid
    let u = ((sx + (p + 0.5) / N) / sc) * FG - 0.5; u = clamp(u, 0, FG - 1);
    const i0 = Math.min(FG - 2, Math.floor(u)); idx[p] = i0; wts[p * 2] = u - i0;
  }
  const iy = new Int32Array(N), wy = new Float32Array(N);
  for (let p = 0; p < N; p++) { let u = ((sy + (p + 0.5) / N) / sc) * FG - 0.5; u = clamp(u, 0, FG - 1); const i0 = Math.min(FG - 2, Math.floor(u)); iy[p] = i0; wy[p] = u - i0; }
  const G = src.grid, K = sv.floorK || 1, FB = sv.floorBase;
  // Mellinger: always take out its usual sky level, and only part of the local excess (so the Milky Way's glow stays).
  const fl = FB ? (f, ch) => FB[ch] + Math.max(0, f - FB[ch]) * K : f => f;
  for (let r = 0; r < N; r++) {
    const bx = idx[r], tx = wts[r * 2];
    for (let c = 0; c < N; c++) {
      const by = iy[c], ty = wy[c], k = (r * N + c) * 4;
      const a = bx * FG + by;
      for (let ch = 0; ch < 3; ch++) {
        const g = G[ch], f = (g[a] * (1 - ty) + g[a + 1] * ty) * (1 - tx) + (g[a + FG] * (1 - ty) + g[a + FG + 1] * ty) * tx;
        const x = r0[k + ch] - fl(f, ch);
        o[k + ch] = x <= 0 ? 0 : lut[ch][x > 255 ? 255 : x | 0];
      }
      o[k + 3] = 255;
    }
  }
  const cv = tl.cv, g = cv.getContext('2d'); g.putImageData(out, 0, 0);
  return cv;
}
// Per-channel curve: black at the sky background, a soft toe over the grain, then linear, stretched to full range.
function tileLut(sv) {
  if (sv.lut) return sv.lut;
  sv.lut = sv.bp.map(bp => {
    const t = new Uint8ClampedArray(256), kn = sv.knee, k = sv.gain * 255 / (255 - bp - kn / 2);
    // Highlights roll off softly from the shoulder up, reaching white only at the source's own white, so galaxy
    // cores and bright nebulae keep their gradient instead of clipping to a flat blob.
    const wp = (sv.white || 1) * 255, sh = (sv.shoulder || 1) * wp, lin = x => (x <= 0 ? 0 : x < kn ? x * x / (2 * kn) : x - kn / 2) * k;
    const top = lin(255 - bp), w = (wp - sh) * 0.9, norm = 1 - Math.exp(-(top - sh) / w);
    for (let v = 0; v < 256; v++) { const y = lin(v - bp); t[v] = y <= sh || top <= sh ? Math.min(y, wp) : sh + (wp - sh) * (1 - Math.exp(-(y - sh) / w)) / norm; }
    return t;
  });
  return sv.lut;
}
function pumpTiles() {
  while (TILE_INFLIGHT < LOAD_MAX && TILE_WANT.length) {
    const [s, o, pix] = TILE_WANT.shift();
    if (!TILES.has(`${s}/${o}/${pix}`)) loadTile(s, o, pix);
  }
}

// Draw one tile as an n x n mesh of affine-mapped triangles. Image columns follow the face's y axis, rows its x axis.
function drawTile(g, sv, o, pix, img, P, env, n) {
  const [ix, iy, face] = hpXYF(o, pix), ns = 1 << o, S2 = img.width;
  const pts = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    let v = hpVec((ix + i / n) / ns, (iy + j / n) / ns, face);
    if (sv.frame === 'gal') v = galToEqj(v);
    let e = eqj2enu(env, v);
    const alt = Math.asin(clamp(e[2], -1, 1)) * R2D;
    if (alt < 12 && alt > -2) { const a2 = (alt + refr(alt)) * D2R, k = Math.cos(a2) / Math.hypot(e[0], e[1]); e = [e[0] * k, e[1] * k, Math.sin(a2)]; }
    const q = e[0] * P.f[0] + e[1] * P.f[1] + e[2] * P.f[2] > 0.05 ? P.project(e) : null;
    pts.push(q ? [j / n * S2, i / n * S2, q[0] * dpr, q[1] * dpr] : null);
  }
  const W2 = detCan.width, H2 = detCan.height;
  const tri = (a, b, c2) => {
    if (!a || !b || !c2) return;
    const [x0, y0, u0, v0] = a, [x1, y1, u1, v1] = b, [x2, y2, u2, v2] = c2;
    if (Math.max(u0, u1, u2) < 0 || Math.max(v0, v1, v2) < 0 || Math.min(u0, u1, u2) > W2 || Math.min(v0, v1, v2) > H2) return;
    const den = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (!den) return;
    const ta = ((u1 - u0) * (y2 - y0) - (u2 - u0) * (y1 - y0)) / den, tc = ((u2 - u0) * (x1 - x0) - (u1 - u0) * (x2 - x0)) / den;
    const tb = ((v1 - v0) * (y2 - y0) - (v2 - v0) * (y1 - y0)) / den, td = ((v2 - v0) * (x1 - x0) - (v1 - v0) * (x2 - x0)) / den;
    const cu = (u0 + u1 + u2) / 3, cv = (v0 + v1 + v2) / 3;
    const grow = p => { const dx = p[2] - cu, dy = p[3] - cv, l = Math.hypot(dx, dy) || 1; return [p[2] + dx / l * 0.7, p[3] + dy / l * 0.7]; };
    const A0 = grow(a), A1 = grow(b), A2 = grow(c2);
    g.save();
    g.beginPath(); g.moveTo(A0[0], A0[1]); g.lineTo(A1[0], A1[1]); g.lineTo(A2[0], A2[1]); g.closePath(); g.clip();
    g.setTransform(ta, tb, tc, td, u0 - ta * x0 - tc * y0, v0 - tb * x0 - td * y0);
    g.drawImage(img, 0, 0);
    g.restore();
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const p00 = pts[i * (n + 1) + j], p01 = pts[i * (n + 1) + j + 1], p10 = pts[(i + 1) * (n + 1) + j], p11 = pts[(i + 1) * (n + 1) + j + 1];
    tri(p00, p01, p11); tri(p00, p11, p10);
  }
}

// How much the photo layer shows for this view (0 = NASA map only, 1 = photo).
function detailFade(P) { const g = 1 - gaiaTakeover(P); return S.show.mw ? smooth(PHOTO_FADE[0], PHOTO_FADE[1], viewFov(P)) * g : 0; }
function detailRequest() { pumpTiles(); }

// Build this frame's photo layer into detCan, and keep a small copy of its coverage so the base Milky Way map is
// dimmed only where the photo actually is.
const detCan = document.createElement('canvas'), detCtx = detCan.getContext('2d');
const covCan = document.createElement('canvas'), covCtx = covCan.getContext('2d', { willReadFrequently: true });
let COVER = null, COVER_ON = false;
function detailPrepare(P, env, step) {
  COVER_ON = false;
  if (DFADE <= 0.01) return;
  if (detCan.width !== sky.width || detCan.height !== sky.height) { detCan.width = sky.width; detCan.height = sky.height; }
  detCtx.setTransform(1, 0, 0, 1, 0, 0);
  detCtx.clearRect(0, 0, detCan.width, detCan.height);
  const fov = viewFov(P), m = smooth(DSS_IN[0], DSS_IN[1], fov);
  const pxAng = 1 / (P.fpx * Math.max(1, dpr));                 // one device pixel at the centre, radians
  const viewR = Math.atan(Math.hypot(W, H) / 2 / P.fpx);
  const dirEqj = enu2eqj(env, P.f), now = performance.now();
  const want = []; let any = false, fading = false, needMore = false, bakeBudget = step > 2 ? 3 : 8;
  for (const [s, a] of [['mel', m < 1 ? 1 : 0], ['dss', m]]) {
    if (a <= 0.01) continue;
    const sv = SURVEYS[s], dir = sv.frame === 'gal' ? eqjToGal(dirEqj) : dirEqj;
    const k = clamp(Math.ceil(Math.log2(1.0233 / 512 / (1.25 * pxAng))), 0, sv.maxOrder);
    const F = Math.max(0, k - 3), orders = k > F ? [F, k] : [k];   // a coarse backstop, then the sharp level
    const Fo = s === 'dss' ? F : 0;                                   // where each tile's sky floor comes from
    if (Fo < orders[0]) for (const t of visibleTiles(Fo, dir, viewR)) if (!TILES.has(`${s}/${Fo}/${t.pix}`)) want.push([s, Fo, t.pix]);
    for (const o of orders) {
      const vis = visibleTiles(o, dir, viewR).sort((p, q) => p.sep - q.sep);
      const deg = hpTileDeg(o), n = Math.max(1, Math.min(8, Math.ceil(deg / Math.max(0.6, fov / 12)) * (step > 2 ? 1 : 2)));
      for (const t of vis) {
        const tl = TILES.get(`${s}/${o}/${t.pix}`);
        if (!tl) { want.push([s, o, t.pix]); continue; }
        if (!tl.raw) continue;
        if (!tl.baked || tl.bakedF !== Fo) {
          // Bake against the floor of the backstop tile containing it (DSS2), a few per frame so input stays smooth.
          let src = tl, dd = 0;
          if (o > Fo) { dd = o - Fo; src = TILES.get(`${s}/${Fo}/${Math.floor(t.pix / (1 << 2 * dd))}`); if (!src || !src.grid) src = null; }
          if (src && bakeBudget > 0) {
            bakeBudget--;
            const [ix, iy] = hpXYF(o, t.pix), m2 = (1 << dd) - 1;
            tl.baked = bakeTile(sv, tl, src, dd, ix & m2, iy & m2);
            if (!tl.t0) tl.t0 = now;
            tl.bakedF = Fo;
          } else needMore = true;
          if (!tl.baked) continue;
        }
        const f = clamp((now - tl.t0) / TILE_FADE_MS); if (f < 1) fading = true;
        detCtx.globalAlpha = a * (o === k ? f : 1);
        drawTile(detCtx, sv, o, t.pix, tl.baked, P, env, n);
        any = true;
      }
    }
  }
  detCtx.setTransform(1, 0, 0, 1, 0, 0); detCtx.globalAlpha = 1;
  TILE_WANT = want; PHOTO_NAME = SURVEYS[m > 0.5 ? 'dss' : 'mel'].name;
  if (fading || needMore) requestRender();
  COVER_ON = any;
}
function detailCoverage(w, h) {
  if (!COVER_ON) return null;
  if (covCan.width !== w || covCan.height !== h) { covCan.width = w; covCan.height = h; }
  covCtx.clearRect(0, 0, w, h);
  covCtx.drawImage(detCan, 0, 0, w, h);
  const d = covCtx.getImageData(0, 0, w, h).data;
  if (!COVER || COVER.length !== w * h) COVER = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) COVER[i] = d[i * 4 + 3];
  COVER.w = w; COVER.h = h;
  return COVER;
}
function detailCoverAt(x, y) {
  if (!COVER_ON || !COVER) return 0;
  const i = Math.floor(x / W * COVER.w), j = Math.floor(y / H * COVER.h);
  return i < 0 || j < 0 || i >= COVER.w || j >= COVER.h ? 0 : COVER[j * COVER.w + i] / 255;
}

function drawDetail(c, P, env, fade) {
  if (!COVER_ON) return;
  // A bright sky (light pollution, moonlight) doesn't dim the stars: it drowns everything fainter than the glow, and
  // what's brighter stays crisp. So the glow's level is subtracted from the photo (no stretch): faint nebulae and star
  // clouds sink into it, bright stars keep their sharp cores. Twilight and the naked-eye look still dim it overall.
  const T = clamp(0.6 * Math.pow(env.lp, 1.2) + 0.3 * env.moonSky, 0, 0.85);
  const vis = env.dark * (env.photo ? 1 : 0.45);
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = clamp(fade * vis);
  if (T > 0.01) { const ct = 1 + 2 * T; c.filter = `brightness(${(1 / ct).toFixed(4)}) contrast(${ct.toFixed(4)})`; }   // = max(0, v - T)
  c.drawImage(detCan, 0, 0);
  c.filter = 'none';
  c.restore();
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.font = '11px Segoe UI'; c.textAlign = 'right'; c.fillStyle = 'rgba(200,210,230,0.55)';
  c.fillText(`Sky photo: ${PHOTO_NAME} · CDS HiPS`, W - 8, H - 8);
  c.textAlign = 'left';
}

// ---------------------------------------------------------------- the Moon
const MOONTEX = { data: null, w: 0, h: 0 };
async function loadMoonMap() {
  const img = new Image(); img.src = 'assets/moon_lroc_2k.jpg'; await img.decode();
  const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  MOONTEX.data = g.getImageData(0, 0, cv.width, cv.height).data; MOONTEX.w = cv.width; MOONTEX.h = cv.height;
}
const moonCan = document.createElement('canvas'), moonCtx = moonCan.getContext('2d');
let moonKey = '';

// Lit sphere: per pixel, the surface normal -> Moon body coordinates (IAU pole and prime meridian, so libration is real)
// -> LRO colour map, shaded with the Lommel-Seeliger law (why a full Moon looks flat, not like a ball).
function drawMoonDisc(c, p, rad, P, env, step) {
  const time = A.MakeTime(env.date);
  const m = env.moonEnu;
  const rs = norm(P.r.map((v, i) => v - (P.r[0] * m[0] + P.r[1] * m[1] + P.r[2] * m[2]) * m[i]));
  const us = norm(P.u.map((v, i) => v - (P.u[0] * m[0] + P.u[1] * m[1] + P.u[2] * m[2]) * m[i]));
  const M = enu2eqj(env, m), Re = enu2eqj(env, rs), Ue = enu2eqj(env, us);
  const ax = A.RotationAxis(A.Body.Moon, time), pole = [ax.north.x, ax.north.y, ax.north.z];
  const a0 = Math.atan2(pole[1], pole[0]), W0 = ax.spin * D2R;
  const node = [-Math.sin(a0), Math.cos(a0), 0];
  const pxn = cross(pole, node);
  const X = [0, 1, 2].map(i => Math.cos(W0) * node[i] + Math.sin(W0) * pxn[i]), Y = cross(pole, X);
  const sg = A.GeoVector(A.Body.Sun, time, true), mg = A.GeoVector(A.Body.Moon, time, true);
  const Sd = norm([sg.x - mg.x, sg.y - mg.y, sg.z - mg.z]);
  const n = Math.max(8, Math.min(Math.ceil(2 * rad * Math.min(dpr, 1.5)), step > 2 ? 260 : 720));
  const key = [n, ...M, ...Re, ...Ue, ...Sd].map(v => v.toFixed(5)).join(',') + env.photo;
  if (key !== moonKey) {
    moonKey = key;
    moonCan.width = moonCan.height = n;
    const img = moonCtx.createImageData(n, n), d = img.data, T = MOONTEX.data, TW = MOONTEX.w, TH = MOONTEX.h;
    const h = n / 2, earth = 0.09 * (1 - env.moonFrac) * (env.photo ? 1.6 : 1);
    const gain = env.photo ? 1.08 : 1.0;
    for (let j = 0; j < n; j++) {
      const b = (h - j - 0.5) / h;
      for (let i = 0; i < n; i++) {
        const a = (i + 0.5 - h) / h, rr = a * a + b * b;
        if (rr > 1) continue;
        const w = Math.sqrt(1 - rr);
        const nx = -M[0] * w + a * Re[0] + b * Ue[0], ny = -M[1] * w + a * Re[1] + b * Ue[1], nz = -M[2] * w + a * Re[2] + b * Ue[2];
        const lat = Math.asin(clamp(nx * pole[0] + ny * pole[1] + nz * pole[2], -1, 1));
        const lon = Math.atan2(nx * Y[0] + ny * Y[1] + nz * Y[2], nx * X[0] + ny * X[1] + nz * X[2]);
        let tu = Math.floor((0.5 + lon / (2 * Math.PI)) * TW); tu = ((tu % TW) + TW) % TW;
        const tv = Math.min(TH - 1, Math.floor((0.5 - lat / Math.PI) * TH));
        const t = (tv * TW + tu) * 4;
        const mu0 = nx * Sd[0] + ny * Sd[1] + nz * Sd[2];
        let L = mu0 > 0 ? 2 * mu0 / (mu0 + w) : 0;
        L = Math.min(1.25, L * gain) + earth;
        const lum = 0.3 * T[t] + 0.59 * T[t + 1] + 0.11 * T[t + 2];
        const o = (j * n + i) * 4;
        d[o] = Math.min(255, (lum * 0.55 + T[t] * 0.45) * L * 1.02);
        d[o + 1] = Math.min(255, (lum * 0.55 + T[t + 1] * 0.45) * L);
        d[o + 2] = Math.min(255, (lum * 0.55 + T[t + 2] * 0.45) * L * 0.95);
        d[o + 3] = 255 * clamp((1 - Math.sqrt(rr)) * h * 1.5);   // soft antialiased limb
      }
    }
    moonCtx.putImageData(img, 0, 0);
  }
  c.imageSmoothingEnabled = true;
  c.drawImage(moonCan, p[0] - rad, p[1] - rad, rad * 2, rad * 2);
}
// Sites of interest on the Moon: seas, craters and landing sites, at their selenographic lat/lon (east positive).
// tier: 1 = shown once the disc is ~70 px across, 2 = ~150 px, 3 = ~300 px. kind: m sea, c crater, f feature, l landing.
const MOON_SITES = [
  ['Mare Imbrium', 32.8, -15.6, 1, 'm'], ['Mare Serenitatis', 28.0, 17.5, 1, 'm'], ['Mare Tranquillitatis', 8.5, 31.4, 1, 'm'],
  ['Mare Crisium', 17.0, 59.1, 1, 'm'], ['Mare Fecunditatis', -7.8, 51.3, 1, 'm'], ['Mare Nectaris', -15.2, 35.5, 1, 'm'],
  ['Mare Nubium', -21.3, -16.6, 1, 'm'], ['Oceanus Procellarum', 18.4, -57.4, 1, 'm'], ['Mare Frigoris', 56.0, 1.4, 1, 'm'],
  ['Mare Humorum', -24.4, -38.6, 1, 'm'], ['Mare Vaporum', 13.3, 3.6, 2, 'm'], ['Mare Insularum', 7.5, -30.9, 2, 'm'],
  ['Mare Cognitum', -10.0, -23.1, 3, 'm'], ['Sinus Iridum', 44.1, -31.5, 2, 'm'],
  ['Tycho', -43.3, -11.2, 1, 'c'], ['Copernicus', 9.6, -20.1, 1, 'c'], ['Kepler', 8.1, -38.0, 2, 'c'], ['Aristarchus', 23.7, -47.4, 2, 'c'],
  ['Plato', 51.6, -9.4, 2, 'c'], ['Clavius', -58.4, -14.4, 2, 'c'], ['Grimaldi', -5.2, -68.6, 2, 'c'], ['Theophilus', -11.4, 26.4, 2, 'c'],
  ['Langrenus', -8.9, 61.0, 2, 'c'], ['Petavius', -25.1, 60.4, 2, 'c'], ['Ptolemaeus', -9.3, -1.9, 2, 'c'], ['Archimedes', 29.7, -4.0, 2, 'c'],
  ['Posidonius', 31.8, 29.9, 3, 'c'], ['Eratosthenes', 14.5, -11.3, 3, 'c'], ['Alphonsus', -13.4, -3.2, 3, 'c'], ['Arzachel', -18.2, -1.9, 3, 'c'],
  ['Gassendi', -17.6, -40.1, 3, 'c'], ['Schickard', -44.3, -55.3, 3, 'c'], ['Maginus', -50.0, -6.2, 3, 'c'], ['Stevinus', -32.5, 54.2, 3, 'c'],
  ['Montes Apenninus', 18.9, -3.7, 2, 'f'], ['Vallis Alpes', 48.5, 3.2, 3, 'f'], ['Rupes Recta', -22.1, -7.8, 3, 'f'], ['Montes Alpes', 46.4, -0.8, 3, 'f'],
  ['Apollo 11', 0.674, 23.473, 2, 'l'], ['Apollo 12', -3.012, -23.422, 2, 'l'], ['Apollo 14', -3.645, -17.471, 2, 'l'],
  ['Apollo 15', 26.132, 3.634, 2, 'l'], ['Apollo 16', -8.973, 15.500, 2, 'l'], ['Apollo 17', 20.191, 30.772, 2, 'l'],
  ['Luna 9', 7.08, -64.37, 3, 'l'], ['Luna 2', 29.1, 0.0, 3, 'l'], ["Chang'e 3", 44.12, -19.51, 3, 'l'],
];
let MOON_SITE_HITS = [];
function drawMoonSites(c, p, rad, P, env) {
  MOON_SITE_HITS = [];
  const tier = rad >= 300 ? 3 : rad >= 150 ? 2 : rad >= 70 ? 1 : 0;
  if (!tier) return;
  const time = A.MakeTime(env.date), m = env.moonEnu;
  const rs = norm(P.r.map((v, i) => v - (P.r[0] * m[0] + P.r[1] * m[1] + P.r[2] * m[2]) * m[i]));
  const us = norm(P.u.map((v, i) => v - (P.u[0] * m[0] + P.u[1] * m[1] + P.u[2] * m[2]) * m[i]));
  const M = enu2eqj(env, m), Re = enu2eqj(env, rs), Ue = enu2eqj(env, us);
  const ax = A.RotationAxis(A.Body.Moon, time), pole = [ax.north.x, ax.north.y, ax.north.z];
  const a0 = Math.atan2(pole[1], pole[0]), W0 = ax.spin * D2R, node = [-Math.sin(a0), Math.cos(a0), 0], pxn = cross(pole, node);
  const X = [0, 1, 2].map(i => Math.cos(W0) * node[i] + Math.sin(W0) * pxn[i]), Y = cross(pole, X);
  const sg = A.GeoVector(A.Body.Sun, time, true), mg = A.GeoVector(A.Body.Moon, time, true);
  const Sd = norm([sg.x - mg.x, sg.y - mg.y, sg.z - mg.z]);
  const boxes = [], fs = rad >= 300 ? 12 : 11;
  c.save(); c.textAlign = 'center'; c.lineJoin = 'round';
  for (let t = 1; t <= tier; t++) for (const [name, la, lo, ti, kind] of MOON_SITES) {
    if (ti !== t) continue;
    const cl = Math.cos(la * D2R), v = [0, 1, 2].map(i => cl * Math.cos(lo * D2R) * X[i] + cl * Math.sin(lo * D2R) * Y[i] + Math.sin(la * D2R) * pole[i]);
    const w = -(v[0] * M[0] + v[1] * M[1] + v[2] * M[2]);
    if (w < 0.18) continue;                                         // too close to the limb (or round the back)
    const x = p[0] + rad * (v[0] * Re[0] + v[1] * Re[1] + v[2] * Re[2]), y = p[1] - rad * (v[0] * Ue[0] + v[1] * Ue[1] + v[2] * Ue[2]);
    const lit = v[0] * Sd[0] + v[1] * Sd[1] + v[2] * Sd[2] > 0;
    const sea = kind === 'm', land = kind === 'l';
    c.font = sea ? `italic ${fs}px Segoe UI` : land ? `600 ${fs - 1}px Segoe UI` : `${fs - 1}px Segoe UI`;
    const tw = c.measureText(name).width;
    // Try above the marker, then below, then to each side; a label with no free spot is left off.
    const spots = sea ? [[0, 4]] : [[0, -7], [0, fs + 5], [tw / 2 + 6, 4], [-tw / 2 - 6, 4]];
    let tx = 0, ty = 0, box = null;
    for (const [dx, dy] of spots) {
      const bx = [x + dx - tw / 2 - 2, y + dy - fs, x + dx + tw / 2 + 2, y + dy + 3];
      if (!boxes.some(b => bx[0] < b[2] && bx[2] > b[0] && bx[1] < b[3] && bx[3] > b[1])) { box = bx; tx = x + dx; ty = y + dy; break; }
    }
    if (!box) continue;
    boxes.push(box, [x - 4, y - 4, x + 4, y + 4]);
    c.globalAlpha = lit ? 1 : 0.6;
    const col = land ? '#ffc46b' : sea ? '#c9dcff' : '#f2efe6';
    if (!sea) {                                                     // a small marker on the spot
      c.fillStyle = col; c.strokeStyle = 'rgba(0,0,0,0.7)'; c.lineWidth = 1.5;
      c.beginPath();
      if (land) { c.moveTo(x, y - 3.5); c.lineTo(x + 3.5, y); c.lineTo(x, y + 3.5); c.lineTo(x - 3.5, y); c.closePath(); }
      else c.arc(x, y, 2, 0, 6.2832);
      c.stroke(); c.fill();
    }
    c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,0.75)'; c.strokeText(name, tx, ty); c.fillStyle = col; c.fillText(name, tx, ty);
    MOON_SITE_HITS.push({ name, kind, lat: la, lon: lo, x, y, r: 10 });
  }
  c.restore();
}
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }

// Target picker: the Messier list by number, then the other favourites by name.
(function fillTargets() {
  const sel = $('target');
  const mnum = o => { const m = o.name.match(/\(M(\d+)\)$|^M(\d+)$/); return m ? +(m[1] || m[2]) : 0; };
  const group = (label, items, text) => {
    const g = document.createElement('optgroup'); g.label = label;
    for (const o of items) { const op = document.createElement('option'); op.value = o.name; op.textContent = text(o); g.appendChild(op); }
    sel.appendChild(g);
  };
  group('Messier catalogue', DSO.filter(mnum).sort((a, b) => mnum(a) - mnum(b)),
    o => { const n = mnum(o), rest = o.name.replace(/\s*\(M\d+\)$/, '').replace(/^M\d+$/, ''); return rest ? `M${n} ${rest}` : `M${n}`; });
  group('Other targets', DSO.filter(o => !mnum(o)).sort((a, b) => a.name.localeCompare(b.name)), o => o.name);
  group('Planets', ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'].map(n => ({ name: 'planet:' + n, label: n })), o => o.label);
  sel.addEventListener('change', () => {
    if (sel.value.startsWith('planet:')) framePlanet(sel.value.slice(7));
    else { const o = DSO.find(x => x.name === sel.value); if (o) frameTarget(o); }
    sel.value = '';
  });
})();

// ---------------------------------------------------------------- the planets, up close
// Each planet is ray-traced at its true angular size: an oblate globe in its own IAU frame (pole and rotation from
// Astronomy Engine), lit from the Sun's real direction (so Venus and Mercury show phases, Mars a gibbous one), with
// limb darkening. Saturn gets its rings, each shadowing the other. Maps: Solar System Scope (CC BY 4.0).
const PLANET_INFO = {
  Mercury: { R: 2439.7, f: 0, map: '2k_mercury.jpg', k: 0.6 },
  Venus: { R: 6051.8, f: 0, map: '2k_venus_atmosphere.jpg', k: 1.0 },
  Mars: { R: 3396.2, f: 0.00589, map: '2k_mars.jpg', k: 0.8 },
  Jupiter: { R: 71492, f: 0.06487, map: 'jupiter_cassini_PIA07782.jpg', k: 0.9 },   // Cassini flyby map, Dec 2000 (NASA/JPL/UA)
  Saturn: { R: 60268, f: 0.09796, map: 'saturn_cassini_bjonsson.jpg', graphic: true, k: 0.9, ring: [74510, 140390] },   // Cassini 2004 + Voyager 2 north (Björn Jónsson)
  Uranus: { R: 25559, f: 0.0229, map: '2k_uranus.jpg', k: 0.9 },
  Neptune: { R: 24764, f: 0.0171, map: '2k_neptune.jpg', k: 0.9 },
};
const PTEX = {};
const AU_KM = 149597870.7;
function texData(src) {
  return new Promise((ok, fail) => {
    const im = new Image(); im.onload = () => {
      const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight;
      const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
      ok({ data: g.getImageData(0, 0, cv.width, cv.height).data, w: cv.width, h: cv.height });
    }; im.onerror = fail; im.src = src;
  });
}
async function loadPlanetMaps() {
  for (const [name, pi] of Object.entries(PLANET_INFO)) PTEX[name] = await texData('assets/planets/' + pi.map).catch(() => null);
  // Rings: Björn Jónsson's 5 km profile (Voyager occultation + images, Cassini colour), 13177 samples, 74510-140390 km.
  // Rows: lit with the Sun behind the viewer, lit from behind (looking toward the Sun), the unlit face. Alpha: opacity.
  PTEX.ring = await texData('assets/planets/saturn_rings_bjonsson.png').catch(() => null);
  requestRender();
}
setTimeout(loadPlanetMaps, 1500);

// Angular radius (radians) and the geometry a planet's drawing needs, at the planet's current time.
function planetGeom(name, env) {
  const time = A.MakeTime(env.date), g = A.GeoVector(name, time, true), h = A.HelioVector(name, time);
  const dist = Math.hypot(g.x, g.y, g.z) * AU_KM;
  return { time, v: norm([g.x, g.y, g.z]), dist, sun: norm([-h.x, -h.y, -h.z]), ang: PLANET_INFO[name].R / dist };
}
const planetCans = {};
// Draw one planet as a lit globe centred on p (CSS px); radPx = equatorial radius in CSS px.
function drawPlanetDisc(c, p, name, radPx, P, env, G, moons, view) {   // view: {Re, Ue, maxN} for the orbit view
  const pi = PLANET_INFO[name], T = PTEX[name]; if (!T) return false;
  const ring = pi.ring && PTEX.ring, ext = ring ? pi.ring[1] / pi.R * 1.02 : 1.02;   // drawn area, in planet radii
  const [Re, Ue] = view ? [view.Re, view.Ue] : screenAxes(P, env, G), V = G.v, Sd = G.sun;
  const ax = A.RotationAxis(name, G.time), pole = [ax.north.x, ax.north.y, ax.north.z];
  const a0 = Math.atan2(pole[1], pole[0]), W0 = ax.spin * D2R, node = [-Math.sin(a0), Math.cos(a0), 0], pxn = cross(pole, node);
  const X = [0, 1, 2].map(i => Math.cos(W0) * node[i] + Math.sin(W0) * pxn[i]), Y = cross(pole, X);
  const toB = w => [w[0] * X[0] + w[1] * X[1] + w[2] * X[2], w[0] * Y[0] + w[1] * Y[1] + w[2] * Y[2], w[0] * pole[0] + w[1] * pole[1] + w[2] * pole[2]];
  const ReB = toB(Re), UeB = toB(Ue), dB = toB(V), sB = toB(Sd);
  // Moons that can cast a shadow on the globe (in planet radii, body frame): only those on the Sun's side.
  const cast = (moons || []).map(mo => { const b = toB(mo.rel); return [b[0] / pi.R, b[1] / pi.R, b[2] / pi.R, mo.R / pi.R]; })
    .filter(m => m[0] * sB[0] + m[1] * sB[1] + m[2] * sB[2] > 0);
  const n = Math.max(8, Math.min(view && view.maxN || (ring ? 1300 : 900), Math.ceil(2 * radPx * ext * Math.min(dpr, 1.5))));
  const NIGHT = 0.55 * (S.night ?? 0.08);
  const key = [n, ...ReB, ...UeB, ...dB, ...sB, ...cast.flat()].map(v => v.toFixed(5)).join(',') + '|' + NIGHT;
  const ck = view ? name + '/orbit' : name;
  let cc = planetCans[ck];
  if (!cc) cc = planetCans[ck] = { cv: document.createElement('canvas'), key: '' };
  if (cc.key !== key) {
    cc.key = key; cc.cv.width = cc.cv.height = n;
    const g = cc.cv.getContext('2d'), img = g.createImageData(n, n), d = img.data, TD = T.data, TW = T.w, TH = T.h;
    const q = 1 / (1 - pi.f), RG = ring ? PTEX.ring : null, ri = ring ? pi.ring[0] / pi.R : 0, ro = ring ? pi.ring[1] / pi.R : 0;
    const sameSide = Math.sign(dB[2]) !== Math.sign(sB[2]);     // we see the ring's sunlit face (view ray runs against the light)
    // Ray vs the oblate globe (planet radii; z stretched by 1/(1-f)). Returns t of the nearest hit, or Infinity.
    const hitGlobe = (ox, oy, oz, dx, dy, dz) => {
      const Oz = oz * q, Dz = dz * q;
      const A2 = dx * dx + dy * dy + Dz * Dz, B = 2 * (ox * dx + oy * dy + Oz * Dz), C = ox * ox + oy * oy + Oz * Oz - 1;
      const D = B * B - 4 * A2 * C; if (D < 0) return Infinity;
      const t = (-B - Math.sqrt(D)) / (2 * A2); return t;
    };
    const ringAt = (r, row) => { if (r < ri || r > ro) return null; const u = (Math.min(RG.w - 1, Math.floor((r - ri) / (ro - ri) * RG.w)) + (row || 0) * RG.w) * 4; return [RG.data[u], RG.data[u + 1], RG.data[u + 2], RG.data[u + 3] / 255]; };
    // Phase: 0 with the Sun behind the viewer (backscatter), toward 180 looking at the Sun (forward scatter).
    const ph = Math.acos(clamp(-(dB[0] * sB[0] + dB[1] * sB[1] + dB[2] * sB[2]), -1, 1)), wf = clamp(ph / (150 * D2R), 0, 1);
    const h = n / 2;
    for (let j = 0; j < n; j++) {
      const b = (h - j - 0.5) / h * ext;
      for (let i = 0; i < n; i++) {
        const a = (i + 0.5 - h) / h * ext;
        // The ray through this pixel, in body coordinates, starting well in front of the planet.
        const ox = a * ReB[0] + b * UeB[0] - 4 * dB[0], oy = a * ReB[1] + b * UeB[1] - 4 * dB[1], oz = a * ReB[2] + b * UeB[2] - 4 * dB[2];
        let R = 0, Gc = 0, Bc = 0, Al = 0;
        const tg = hitGlobe(ox, oy, oz, dB[0], dB[1], dB[2]);
        if (tg < Infinity) {
          const x = ox + tg * dB[0], y = oy + tg * dB[1], z = oz + tg * dB[2];
          const nl = norm([x, y, z * q * q]);
          const mu0 = nl[0] * sB[0] + nl[1] * sB[1] + nl[2] * sB[2], mu = -(nl[0] * dB[0] + nl[1] * dB[1] + nl[2] * dB[2]);
          let L = mu0 > 0 && mu > 0 ? Math.pow(mu0, pi.k) * Math.pow(mu, pi.k - 1) : 0;
          if (ring && L > 0 && sB[2] !== 0) {                    // the rings' shadow on the globe
            const ts = -z / sB[2];
            if (ts > 0) { const rr = ringAt(Math.hypot(x + ts * sB[0], y + ts * sB[1])); if (rr) L *= 1 - 0.85 * rr[3]; }
          }
          for (const [mx, my, mz, mr] of cast) {                  // a moon's shadow crossing the globe (umbra, soft edge)
            const wx = mx - x, wy = my - y, wz = mz - z, tt = wx * sB[0] + wy * sB[1] + wz * sB[2];
            if (tt <= 0) continue;
            const dd = Math.sqrt(Math.max(0, wx * wx + wy * wy + wz * wz - tt * tt));
            if (dd < mr * 1.4) L *= 1 - 0.92 * clamp((mr * 1.4 - dd) / (mr * 0.4), 0, 1);
          }
          // Planetographic maps (latitude of the surface normal) vs planetocentric (latitude of the point).
          const lat = pi.graphic ? Math.atan2(z * q * q, Math.hypot(x, y)) : Math.asin(clamp(z / Math.hypot(x, y, z), -1, 1)), lon = Math.atan2(y, x);
          let tu = Math.floor((0.5 + lon / (2 * Math.PI)) * TW); tu = ((tu % TW) + TW) % TW;
          const t = (Math.min(TH - 1, Math.floor((0.5 - lat / Math.PI) * TH)) * TW + tu) * 4;
          L = Math.min(1.3, L * 1.1);
          L += NIGHT * (1 - Math.min(1, L));                     // the night side, lifted by the setting
          R = TD[t] * L; Gc = TD[t + 1] * L; Bc = TD[t + 2] * L; Al = 1;
        }
        if (ring && dB[2] !== 0) {
          const tr = -oz / dB[2];
          if (tr < tg) {                                          // the ring is in front of the globe (or there's no globe)
            const x = ox + tr * dB[0], y = oy + tr * dB[1], rad = Math.hypot(x, y);
            let rr = ringAt(rad, sameSide ? 0 : 2);
            if (rr && sameSide && wf > 0) { const f2 = ringAt(rad, 1); rr = [0, 1, 2].map(k => rr[k] * (1 - wf) + f2[k] * wf).concat(rr[3]); }
            if (rr) {
              let Lr = sameSide ? 1.05 - 0.55 * wf : 0.4;            // dimmer at high phase; the unlit face glows by light through it
              if (hitGlobe(x, y, 0, sB[0], sB[1], sB[2]) > 0 && hitGlobe(x, y, 0, sB[0], sB[1], sB[2]) < Infinity) Lr *= 0.05;   // in the globe's shadow
              const al = rr[3];
              R = rr[0] * Lr * al + R * (1 - al); Gc = rr[1] * Lr * al + Gc * (1 - al); Bc = rr[2] * Lr * al + Bc * (1 - al);
              Al = al + Al * (1 - al);
            }
          }
        }
        if (Al <= 0) continue;
        const o = (j * n + i) * 4;
        d[o] = R / Al; d[o + 1] = Gc / Al; d[o + 2] = Bc / Al; d[o + 3] = 255 * Al;
      }
    }
    g.putImageData(img, 0, 0);
  }
  const half = radPx * ext;
  c.imageSmoothingEnabled = true;
  // Painted over the sky: the globe hides the stars and orbits behind it, night side included.
  const op = c.globalCompositeOperation; c.globalCompositeOperation = 'source-over';
  c.drawImage(cc.cv, p[0] - half, p[1] - half, half * 2, half * 2);
  c.globalCompositeOperation = op;
  return true;
}

const MOON_EL = [
  ["Mars", "Phobos", 9375.0, 0.015, 216.3, 189.7, 1.1, 169.2, 0.3187, 1.1, 2.3, 317.7, 52.9, 11.1, 11.4, 8999.343484175542, -1.2115615323654358, 2.970508815124502e-09],
  ["Mars", "Deimos", 23457.0, 0.0, 0.0, 205.0, 1.8, 54.3, 1.2625, 0.0, 56.2, 316.6, 53.5, 6.2, 12.5, -359.11992257557716, 0.030850833439622468, -9.358686568133022e-10],
  ["Saturn", "Mimas", 186000.0, 0.02, 160.4, 275.3, 1.6, 66.2, 0.942422, 0.493, 0.986, 40.6, 83.5, 198, 12.9, 7270.92439901762, -1.0201353348951911, 1.1066601730224925e-06],
  ["Saturn", "Enceladus", 238400.0, 0.005, 119.5, 57.0, 0.0, 0.0, 1.370218, 2.916, 0.0, 40.6, 83.5, 252, 11.7, 2531.226199011287, -0.3390987066438068, 5.18876849581909e-08],
  ["Saturn", "Tethys", 295000.0, 0.001, 335.3, 0.0, 1.1, 273.0, 1.887802, 0.0, 4.982, 40.6, 83.5, 531, 10.2, -1502.4174997053783, 0.19876826540938977, -5.3136396132311576e-08],
  ["Saturn", "Dione", 377700.0, 0.002, 116.0, 212.0, 0.0, 0.0, 2.736916, 11.698, 0.0, 40.6, 83.5, 561, 10.4, 568.4985379107449, -0.08415490894881907, -3.934800603486671e-09],
  ["Saturn", "Rhea", 527200.0, 0.001, 44.3, 31.5, 0.3, 133.7, 4.517503, 33.939, 35.775, 40.6, 83.5, 764, 9.7, -157.26335194064808, -0.0014993708163689465, 6.589917588547423e-10],
  ["Saturn", "Titan", 1221900.0, 0.029, 78.3, 11.7, 0.3, 78.6, 15.945448, 346.68, 687.37, 36.4, 84.0, 2575, 8.4, -156.43300593185967, -0.001493255531814165, 3.9753260415144625e-09],
  ["Saturn", "Iapetus", 3561700.0, 0.028, 254.5, 74.8, 7.6, 86.5, 79.331002, 1662.9, 3130.302, 288.7, 78.9, 735, 11.0, 143.97884739109915, -0.00016560091215591746, -6.135304454993433e-09],
  ["Uranus", "Ariel", 190929.0, 0.001, 9.6, 193.5, 0.0, 0.0, 2.520379, 28.901, 0.0, 437.311, 15.175, 579, 13.7, 361.60943370434353, -0.03442204195209977, 1.4560515222043094e-08],
  ["Uranus", "Umbriel", 265986.0, 0.004, 183.4, 253.0, 0.1, 174.8, 4.144177, 64.126, 129.945, 437.311, 15.175, 585, 14.5, -0.47355545927849413, -0.007688643323458745, -4.619788310272959e-09],
  ["Uranus", "Titania", 436298.0, 0.002, 184.0, 68.1, 0.1, 29.5, 8.705869, 579.928, 1644.649, 437.311, 15.175, 789, 13.5, -0.07561656667827764, -0.0010969611022208826, 3.975524939932495e-11],
  ["Uranus", "Oberon", 583511.0, 0.002, 132.2, 143.6, 0.1, 76.8, 13.463237, 158.604, 192.798, 437.311, 15.175, 761, 13.7, -0.04649417644623276, -0.001109187044723026, 5.896750077425779e-10],
  ["Uranus", "Miranda", 129846.0, 0.001, 154.8, 73.0, 4.4, 100.9, 1.413479, 8.939, 17.787, 437.311, 15.175, 236, 15.8, 336.999980969206, -0.050460364716744116, -2.1190578762942893e-07]
];
// Triton: a circular orbit in its own plane, which precesses (fitted to JPL Horizons, 2020-2036).
const TRITON = { a: 354759, R: 1353, mag: 13.5, lam: [-71939.71774685847, 61.25757743817495, 4.2980950045231e-10], ra: [118.51769952180659, 0.0005944465491522743], dec: [-19.744835599631664, -9.482052621093719e-05] };
// ---------------------------------------------------------------- the planets' moons
// Jupiter's four from Astronomy Engine. The others from JPL's mean orbital elements (ssd.jpl.nasa.gov/sats/elem,
// epoch 2000-01-01.5 TDB): a(km) e w M i node (deg) P(days) Papsis Pnode (yr) and the reference plane's pole
// (Laplace plane; blank = the planet's equator), plus radius (km) and brightness (V mag).
// Each moon's mean anomaly carries a correction (c0 + c1 t + c2 t^2) fitted to JPL Horizons positions 2020-2036, which
// keeps them within a degree or two of their orbit then (Hyperion, chaotic and faint, is left out).
const GALILEAN = [['Io', 'io', 1821.6, 5.0], ['Europa', 'europa', 1560.8, 5.3], ['Ganymede', 'ganymede', 2634.1, 4.6], ['Callisto', 'callisto', 2410.3, 5.6]];
function kepler(M, e) { let E = M; for (let k = 0; k < 8; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); return E; }
// Each moon's position from its planet, km in J2000 equatorial (EQJ), at the planet's time.
function moonsOf(name, G) {
  if (name === 'Jupiter') {
    const jm = A.JupiterMoons(G.time);
    return GALILEAN.map(([nm, k, R, mag]) => ({ name: nm, rel: [jm[k].x * AU_KM, jm[k].y * AU_KM, jm[k].z * AU_KM], R, mag }));
  }
  const t = G.time.tt, out = [];
  const plane = (ra, dec) => { const p = [Math.cos(dec * D2R) * Math.cos(ra * D2R), Math.cos(dec * D2R) * Math.sin(ra * D2R), Math.sin(dec * D2R)];
    const X = norm(cross([0, 0, 1], p)); return [p, X, cross(p, X)]; };   // X: ascending node of the plane on the ICRF equator
  for (const [pl, nm, a, e, w0, M0, inc, n0, P, Pap, Pnd, ra, dec, R, mag, c0, c1, c2] of MOON_EL) {
    if (pl !== name) continue;
    const [pole, X, Y] = plane(ra, dec);
    const M = (M0 + 360 * t / P + c0 + c1 * t + c2 * t * t) * D2R;          // with the correction fitted to JPL Horizons
    const w = (w0 + (Pap ? 360 * t / (Pap * 365.25) : 0)) * D2R;            // apsides advance
    const node = (n0 - (Pnd ? 360 * t / (Pnd * 365.25) : 0)) * D2R;         // nodes regress
    const E = kepler(((M % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), e);
    const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
    const r = a * (1 - e * Math.cos(E)), u = w + nu, ci = Math.cos(inc * D2R), si = Math.sin(inc * D2R);
    const px = r * (Math.cos(node) * Math.cos(u) - Math.sin(node) * Math.sin(u) * ci);
    const py = r * (Math.sin(node) * Math.cos(u) + Math.cos(node) * Math.sin(u) * ci);
    const pz = r * Math.sin(u) * si;
    out.push({ name: nm, rel: [0, 1, 2].map(i => px * X[i] + py * Y[i] + pz * pole[i]), R, mag });
  }
  if (name === 'Neptune') {
    const T = TRITON, [pole, X, Y] = plane(T.ra[0] + T.ra[1] * t, T.dec[0] + T.dec[1] * t);
    const l = (T.lam[0] + T.lam[1] * t + T.lam[2] * t * t) * D2R;
    out.push({ name: 'Triton', rel: [0, 1, 2].map(i => T.a * (Math.cos(l) * X[i] + Math.sin(l) * Y[i])), R: T.R, mag: T.mag });
  }
  return out;
}
function screenAxes(P, env, G) {
  const m = eqj2enu(env, G.v);
  const rs = norm(P.r.map((v, i) => v - (P.r[0] * m[0] + P.r[1] * m[1] + P.r[2] * m[2]) * m[i]));
  const us = norm(P.u.map((v, i) => v - (P.u[0] * m[0] + P.u[1] * m[1] + P.u[2] * m[2]) * m[i]));
  return [enu2eqj(env, rs), enu2eqj(env, us)];
}
// Moons as small discs at their real size (a dot when smaller than a pixel), dimmed by brightness. A moon behind the
// planet's disc, or in the planet's shadow (eclipsed), isn't drawn.
function drawPlanetMoons(c, p, P, env, G, radPx, name, moons) {
  const [Re, Ue] = screenAxes(P, env, G), kpx = radPx / PLANET_INFO[name].R, Rp = PLANET_INFO[name].R;
  const dot = Math.dot || ((a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
  for (const mo of moons) {
    const rel = mo.rel, sx = p[0] + dot(rel, Re) * kpx, sy = p[1] - dot(rel, Ue) * kpx;
    if (!onScreen([sx, sy], 20)) continue;
    const behind = dot(rel, G.v) > 0;
    if (behind && Math.hypot((sx - p[0]), (sy - p[1])) < radPx) continue;
    const ts = dot(rel, G.sun);                                                  // eclipse: inside the shadow cylinder
    if (ts < 0 && Math.hypot(rel[0] - ts * G.sun[0], rel[1] - ts * G.sun[1], rel[2] - ts * G.sun[2]) < Rp) continue;
    const a = clamp(1.15 - (mo.mag - 4.5) / 12, 0.3, 1), r = mo.R * kpx;
    c.fillStyle = `rgba(244,236,220,${a})`;
    c.beginPath(); c.arc(sx, sy, Math.max(r, 1.1), 0, 6.2832); c.fill();
    PLANET_HITS.push({ kind: 'moon', name: mo.name, planet: name, mag: mo.mag, R: mo.R, x: sx, y: sy, r: Math.max(r, 6) });
    if (S.show.labels && Math.hypot(sx - p[0], sy - p[1]) > radPx * (name === 'Saturn' ? 2.4 : 1.2) + 8) label(c, mo.name, sx + Math.max(r, 1.1) + 3, sy - 4, `rgba(230,225,210,${0.85 * a})`);
  }
}

// Planets as targets: aim at where the planet is now, at a lens that shows its disc (and Jupiter's moons).
function framePlanet(name, anim) {
  const env = computeEnv(currentDate()); lastEnv = env;      // fresh: the time may have just changed
  const G = planetGeom(name, env);
  const sizeArcmin = 2 * G.ang * R2D * 60 * (name === 'Saturn' ? 3 : 1.6);   // the disc (Saturn's rings) fills the short side
  // Aim where the planet is drawn (with refraction): at these lengths 1-2' of refraction is a whole screen.
  const pl = env.planets.find(x => x.name === name);
  const enu = pl && pl.alt > 0 ? altaz2enu(pl.alt, pl.az) : null;
  frameTarget({ name, planet: name, v: G.v, enu, size: sizeArcmin, minDeg: 0.001, maxF: 50000 }, anim);
}

// ---------------------------------------------------------------- sharp stars at long focal lengths (Gaia DR3)
// The sky photo has about 1.7" per pixel, so past ~2 screen pixels per photo pixel its stars turn into soft blobs.
// There the planner fetches Gaia DR3 stars (to G 18) for the view, in quarter-degree cells kept by the local server,
// draws them as sharp points in their own colours, and fades the over-magnified photo out.
const GAIA = new Map(), GAIA_CELL = 0.25, GAIA_MAXW = 1.3;   // only below ~1.3° of screen width
let GAIA_INFL = 0, GAIA_VIEW = [], GAIA_K = 0;
function gaiaCellOf(ra, dec) {
  const i = clamp(Math.floor((dec + 90) / GAIA_CELL), 0, 719), mid = -90 + (i + 0.5) * GAIA_CELL;
  const n = Math.max(1, Math.floor(360 * Math.cos(mid * D2R) / GAIA_CELL));
  return i + '/' + (((Math.floor(((ra % 360) + 360) % 360 / 360 * n)) % n + n) % n);
}
// Which cells the screen covers (sampled on a grid fine enough that no cell is skipped).
function gaiaCells(P, env) {
  const out = new Set(), gw = 8;
  for (let a = 0; a <= gw; a++) for (let b = 0; b <= gw; b++) {
    const qx = (a / gw - 0.5) * W / P.fpx, qy = (0.5 - b / gw) * H / P.fpx;
    const e = norm([0, 1, 2].map(i => P.f[i] + P.r[i] * qx + P.u[i] * qy)), q = enu2eqj(env, e);
    out.add(gaiaCellOf(Math.atan2(q[1], q[0]) * R2D, Math.asin(clamp(q[2], -1, 1)) * R2D));
  }
  return [...out];
}
const GAIA_FAIL = new Map();
function gaiaLoad(key) {
  if (GAIA.has(key) || performance.now() - (GAIA_FAIL.get(key) || -1e9) < 60000) return;
  GAIA.set(key, null); GAIA_INFL++;
  gaiaText(key).then(t => {
    const L = t.trim() ? t.trim().split('\n') : [], a = new Float32Array(L.length * 5);
    L.forEach((l, k) => {
      const [ra, dec, g, c] = l.split('\t').map(Number), v = radec2vec(ra, dec);
      a.set([v[0], v[1], v[2], g, isNaN(c) ? 0.8 : c], k * 5);
    });
    GAIA.set(key, a);
  }, () => { GAIA.delete(key); GAIA_FAIL.set(key, performance.now()); }).finally(() => { GAIA_INFL--; requestRender(); });
}
// How far the photo is over-magnified, and how much of the view Gaia covers: together, how much Gaia takes over.
function gaiaTakeover(P) {
  const env = lastEnv, wDeg = 2 * Math.atan(W / 2 / P.fpx) * R2D;
  if (!env || !S.show.stars || wDeg > GAIA_MAXW) { GAIA_VIEW = []; return (GAIA_K = 0); }
  GAIA_VIEW = gaiaCells(P, env);
  let ready = 0;
  for (const k of GAIA_VIEW) { if (GAIA.get(k)) ready++; else if (!GAIA.has(k) && GAIA_INFL < 4) gaiaLoad(k); }
  const over = P.fpx * dpr * 1.7 / 206265;                     // screen pixels per photo pixel
  return (GAIA_K = smooth(1.5, 3, over) * ready / GAIA_VIEW.length);
}
function drawGaia(c, P, env) {
  if (!GAIA_VIEW.length || !GAIA_K) return;
  const M = env.eqj2hor, fade = GAIA_K * (1 - 0.5 * env.lp);
  c.globalCompositeOperation = 'lighter';
  for (const k of GAIA_VIEW) {
    const a = GAIA.get(k); if (!a) continue;
    for (let s = 0; s < a.length; s += 5) {
      const g = a[s + 3]; if (g < 6.5) continue;               // the bright catalogue draws those
      let e = hor2enu(mul(M, [a[s], a[s + 1], a[s + 2]]));
      if (e[2] < -0.02) continue;
      const alt = Math.asin(e[2]) * R2D;
      if (alt < 12) { const a2 = (alt + refr(alt)) * D2R, kk = Math.cos(a2) / Math.hypot(e[0], e[1]); e = [e[0] * kk, e[1] * kk, Math.sin(a2)]; }
      const p = P.project(e);
      if (!p || p[0] < -4 || p[1] < -4 || p[0] > W + 4 || p[1] > H + 4) continue;
      const r = clamp(2.4 - 0.15 * (g - 7), 0.55, 2.4), al = clamp(1.15 - (g - 7) * 0.07, 0.25, 1) * fade;
      const col = starColor((a[s + 4] - 0.12) * 0.85);
      c.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${al})`;
      c.beginPath(); c.arc(p[0], p[1], r, 0, 6.2832); c.fill();
    }
  }
  c.globalCompositeOperation = 'source-over';
}

// ---------------------------------------------------------------- "What is this?" and exploring a planet's system
// Planets and moons record where they were drawn each frame, so a click can find them.
let PLANET_HITS = [];
const OTYPE = {
  GlC: 'Globular cluster', OpC: 'Open cluster', 'Cl*': 'Star cluster', 'As*': 'Stellar association', G: 'Galaxy',
  GiG: 'Galaxy in a group', GiC: 'Galaxy in a cluster', GiP: 'Galaxy in a pair', BiC: 'Brightest galaxy in a cluster',
  SBG: 'Starburst galaxy', SyG: 'Seyfert galaxy', Sy1: 'Seyfert galaxy', Sy2: 'Seyfert galaxy', AGN: 'Active galaxy',
  LIN: 'LINER galaxy', LSB: 'Low surface brightness galaxy', EmG: 'Emission-line galaxy', HII: 'Emission nebula (H II region)',
  PN: 'Planetary nebula', SNR: 'Supernova remnant', RNe: 'Reflection nebula', DNe: 'Dark nebula', MoC: 'Molecular cloud',
  Cld: 'Cloud', EmO: 'Emission object', ISM: 'Interstellar matter', Neb: 'Nebula', HH: 'Herbig-Haro object', bub: 'Bubble',
  GNe: 'Nebula', ClG: 'Cluster of galaxies', GrG: 'Group of galaxies', CGG: 'Compact group of galaxies', PaG: 'Pair of galaxies',
  IG: 'Interacting galaxies', rG: 'Radio galaxy', H2G: 'H II galaxy', bCG: 'Blue compact galaxy', LeG: 'Lensed galaxy', QSO: 'Quasar',
  '*': 'Star', '**': 'Double star', PM: 'High proper-motion star', 'PM*': 'High proper-motion star', V: 'Variable star', 'V*': 'Variable star',
  RG: 'Red giant', 'RG*': 'Red giant', HB: 'Horizontal-branch star', 'HB*': 'Horizontal-branch star', 'C*': 'Carbon star', 'Be*': 'Be star',
  'Ce*': 'Cepheid', 'Mi*': 'Mira variable', 'Pu*': 'Pulsating star', 'EB*': 'Eclipsing binary', 'SB*': 'Spectroscopic binary',
  'WD*': 'White dwarf', 'WR*': 'Wolf-Rayet star', 'BS*': 'Blue straggler', 'LP*': 'Long-period variable', 'Em*': 'Emission-line star',
  'RR*': 'RR Lyrae variable', 'SG*': 'Supergiant', 'RS*': 'RS CVn variable', 'Y*O': 'Young star', 'Or*': 'Orion variable',
};
const otypeName = t => OTYPE[t] || OTYPE[t && t.replace(/\?$/, '')] || (t ? `Type ${t}` : 'Object');
const MOON_WIKI = { Enceladus: 'Enceladus', Ganymede: 'Ganymede (moon)', Callisto: 'Callisto (moon)' };
const wikiGo = q => `https://en.wikipedia.org/w/index.php?go=Go&search=${encodeURIComponent(q)}`;
function simbadWiki(o) {
  const m = /^M (\d+)$/.exec(o.main_id);
  if (m) return `https://en.wikipedia.org/wiki/Messier_${m[1]}`;
  return wikiGo(o.common || o.main_id.replace(/^\* /, '').replace(/^NAME /, ''));
}
// The sky point under a screen position, as RA/Dec (deg) and alt/az.
function skyAt(x, y) {
  const env = lastEnv, V = lastView; if (!env || !V) return null;
  const P = makeProj(S.az, S.alt, V.fpx, W / 2, H / 2), qx = (x - W / 2) / P.fpx, qy = (H / 2 - y) / P.fpx;
  const e = norm([0, 1, 2].map(i => P.f[i] + P.r[i] * qx + P.u[i] * qy)), q = enu2eqj(env, e), aa = enu2altaz(e);
  return { ra: ((Math.atan2(q[1], q[0]) * R2D) + 360) % 360, dec: Math.asin(clamp(q[2], -1, 1)) * R2D, alt: aa.alt, az: aa.az, fpx: P.fpx };
}
function planetAt(x, y) {
  let best = null, bd = 1e9;
  for (const h of PLANET_HITS) { const d = Math.hypot(x - h.x, y - h.y); if (d < Math.max(h.r, 10) && d < bd) { best = h; bd = d; } }
  return best;
}
const fmtRA = ra => { const h = ra / 15, m = (h % 1) * 60; return `${Math.floor(h)}h ${Math.floor(m)}m ${((m % 1) * 60).toFixed(0)}s`; };
const fmtDec = d => `${d < 0 ? '−' : '+'}${Math.floor(Math.abs(d))}° ${Math.floor((Math.abs(d) % 1) * 60)}′`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function cardRow(title, sub, links) {
  return `<div class="wrow"><div class="wname">${esc(title)}</div><div class="wsub">${esc(sub)}</div>` +
    `<div class="wlinks">${links.map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${t}</a>`).join('')}</div></div>`;
}
function planetRow(h) {
  const env = lastEnv;
  if (h.kind === 'moon') return cardRow(h.name, `Moon of ${h.planet} · mag ${h.mag.toFixed(1)} · ${Math.round(h.R * 2).toLocaleString()} km across`,
    [['Wikipedia', wikiGo(MOON_WIKI[h.name] || h.name + ' (moon)')]]);
  const G = planetGeom(h.name, env), pl = env.planets.find(p => p.name === h.name);
  const ph = Math.acos(clamp(-(G.v[0] * G.sun[0] + G.v[1] * G.sun[1] + G.v[2] * G.sun[2]), -1, 1));
  const lit = Math.round((1 + Math.cos(ph)) / 2 * 100);
  return cardRow(h.name, `Planet · mag ${pl.mag.toFixed(1)} · ${(2 * G.ang * R2D * 3600).toFixed(1)}″ across · ${lit}% lit · ${(G.dist / AU_KM).toFixed(2)} AU away`,
    [['Wikipedia', `https://en.wikipedia.org/wiki/${h.name}`], ['Fly out and orbit it', `#explore:${h.name}`]]);
}
let WHAT_TOKEN = 0, WHAT_LAST = null;
function whatIs(x, y) {
  const s = skyAt(x, y); if (!s) return;
  const card = $('whatCard'), token = ++WHAT_TOKEN, rows = [];
  const ph = planetAt(x, y); if (ph) rows.push(planetRow(ph));
  const env = lastEnv, P = makeProj(S.az, S.alt, lastView.fpx, W / 2, H / 2);
  for (const [nm, e, rDeg] of [['Moon', env.moonEnu, env.moonRadius], ['Sun', env.sunEnu, 0.267]]) {
    const p = P.project(e);
    if (p && Math.hypot(p[0] - x, p[1] - y) < Math.max(10, P.fpx * Math.tan(rDeg * D2R)))
      rows.push(cardRow(nm, nm === 'Moon' ? `Earth's Moon · ${Math.round(env.moonFrac * 100)}% lit` : 'The Sun', [['Wikipedia', `https://en.wikipedia.org/wiki/${nm}`]]));
  }
  { let best = null, bd = 14;                     // a site on the Moon's face
    for (const h of MOON_SITE_HITS) { const d = Math.hypot(h.x - x, h.y - y); if (d < bd) { bd = d; best = h; } }
    if (best) rows.unshift(cardRow(best.name, `${{ m: 'Lunar sea', c: 'Lunar crater', f: 'Lunar feature', l: 'Landing site' }[best.kind]} · ${Math.abs(best.lat).toFixed(1)}°${best.lat >= 0 ? 'N' : 'S'} ${Math.abs(best.lon).toFixed(1)}°${best.lon >= 0 ? 'E' : 'W'}`,
      [['Wikipedia', wikiGo(best.kind === 'c' ? best.name + ' (crater)' : best.name)]])); }
  const o = S.show.dso ? dsoAt(x, y) : null;
  if (o) rows.push(cardRow(o.name, `${o.type || 'Deep-sky target'} · ${o.size}′ across`, [['Wikipedia', dsoWiki(o)]]));
  const head = `<div class="whead"><b>What is this?</b><span>RA ${fmtRA(s.ra)} · Dec ${fmtDec(s.dec)} · alt ${s.alt.toFixed(1)}° az ${s.az.toFixed(1)}°</span><button class="wclose" title="Close">×</button></div>`;
  const show = (more, note) => { card.innerHTML = head + rows.join('') + (more || '') + (note ? `<div class="wnote">${note}</div>` : ''); };
  show('', 'Looking it up in SIMBAD…');
  card.style.display = 'block';
  const bw = $('skyWrap').clientWidth, bh = $('skyWrap').clientHeight;
  card.style.left = Math.min(x + 14, bw - 340) + 'px'; card.style.top = Math.min(y + 14, bh - 60) + 'px';
  const r = Math.max(12 / s.fpx * R2D, 3 / 3600);
  whatisJSON(s.ra, s.dec, r)
    .then(list => {
      if (token !== WHAT_TOKEN) return;
      // Named and big things first, then the rest by brightness.
      list.sort((a, b) => (!!b.common - !!a.common) || ((b.galdim_majaxis || 0) - (a.galdim_majaxis || 0)) || ((a.V ?? 99) - (b.V ?? 99)));
      const more = list.slice(0, 6).map(o => cardRow(o.common || o.main_id,
        [o.common ? o.main_id : null, otypeName(o.otype), o.V != null ? `mag ${(+o.V).toFixed(1)}` : null,
         o.galdim_majaxis ? `${(+o.galdim_majaxis).toFixed(o.galdim_majaxis < 10 ? 1 : 0)}′ across` : null].filter(Boolean).join(' · '),
        [...(o.common || /^(M|NGC|IC|HD) /.test(o.main_id) && (o.galdim_majaxis || (o.V ?? 99) < 7) || /^(M|NGC|IC) /.test(o.main_id) ? [['Wikipedia', simbadWiki(o)]] : []), o.src === 'NED' ? ['NED', `https://ned.ipac.caltech.edu/byname?objname=${encodeURIComponent(o.main_id)}`]
          : ['SIMBAD', `https://simbad.cfa.harvard.edu/simbad/sim-id?Ident=${encodeURIComponent(o.main_id)}`]])).join('');
      show(more, (list.length && list[0].src === 'NED' ? 'SIMBAD didn\'t answer, so these come from NED (galaxies mostly).' : '') ||
        (list.length || rows.length ? '' : 'Nothing catalogued here: just sky.'));
    }, () => { if (token === WHAT_TOKEN) { show('', 'The object databases (SIMBAD, NED) didn\'t answer. <a href="#retry" class="wretry">Try again</a>'); WHAT_LAST = [x, y]; } });
}
// Clicking a planet frames its moon system; clicking it again (already that close) frames the planet itself.
const SYSTEM_KM = { Mars: 26000, Jupiter: 2000000, Saturn: 1300000, Uranus: 620000, Neptune: 380000 };
function explorePlanet(name) {
  const env = computeEnv(currentDate()); lastEnv = env;
  const G = planetGeom(name, env), km = SYSTEM_KM[name];
  if (!km) return framePlanet(name);
  const sz = SENSORS[S.sensor], short = Math.min(sz.w, sz.h);
  const want = 2.3 * Math.atan(km / G.dist);                          // the outer moon's orbit fits the short side
  const f = Math.round(clamp(short / 2 / Math.tan(want / 2), 10, 250000));
  if (S.focal >= f * 0.95) return framePlanet(name);
  const pl = env.planets.find(p => p.name === name);
  S.az = +pl.az.toFixed(6); S.alt = +pl.alt.toFixed(6); S.focal = f;
  TARGET = { name, planet: name };
  syncInputs(); save(); requestRender();
}
