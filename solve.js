'use strict';
/* Photo solving ("plate solving"): open a photo of the night sky, find its stars, match their pattern to the star
   catalogue, and work out exactly where the camera pointed. It all runs on the phone: no account, no signal needed.
   The solved photo is laid on the sky, and "Line up the frame" sets the planner's frame, lens and time to match it. */

const SOLVE = { res: null, show: true, busy: false, list: [], idx: 0, note: '' };
const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vnorm = v => { const n = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / n, v[1] / n, v[2] / n]; };

// ---------------------------------------------------------------- EXIF (JPEG): lens, time, camera
function exifRead(buf) {
  const d = new DataView(buf);
  if (d.byteLength < 4 || d.getUint16(0) !== 0xFFD8) return {};
  let o = 2;
  while (o + 10 < d.byteLength) {
    const m = d.getUint16(o), len = d.getUint16(o + 2);
    if (m === 0xFFE1 && d.getUint32(o + 4) === 0x45786966) return exifTiff(d, o + 10);
    if ((m & 0xFF00) !== 0xFF00 || m === 0xFFDA) break;
    o += 2 + len;
  }
  return {};
}
function exifTiff(d, t) {
  const le = d.getUint16(t) === 0x4949, u16 = p => d.getUint16(p, le), u32 = p => d.getUint32(p, le);
  const SZ = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
  const ifd = p => {
    const tags = {}, n = u16(p);
    for (let i = 0; i < n; i++) {
      const e = p + 2 + i * 12, tag = u16(e), type = u16(e + 2), cnt = u32(e + 4);
      const vp = (SZ[type] || 1) * cnt > 4 ? t + u32(e + 8) : e + 8;
      try {
        if (type === 2) { let s = ''; for (let k = 0; k < cnt; k++) { const c = d.getUint8(vp + k); if (!c) break; s += String.fromCharCode(c); } tags[tag] = s.trim(); }
        else if (type === 3) tags[tag] = u16(vp);
        else if (type === 4) tags[tag] = u32(vp);
        else if (type === 5) { const b = u32(vp + 4); tags[tag] = b ? u32(vp) / b : 0; }
        else if (type === 10) { const b = d.getInt32(vp + 4, le); tags[tag] = b ? d.getInt32(vp, le) / b : 0; }
      } catch (err) { /* a tag past the end: skip it */ }
    }
    return tags;
  };
  try {
    const i0 = ifd(t + u32(t + 4)), ex = i0[0x8769] ? ifd(t + i0[0x8769]) : {};
    return { make: i0[0x010F], model: i0[0x0110], when: ex[0x9003], offset: ex[0x9011], focal: ex[0x920A], f35: ex[0xA405],
      fnum: ex[0x829D], exp: ex[0x829A], iso: ex[0x8827] };
  } catch (err) { return {}; }
}
// The photo's time in UTC ms. With no time-zone tag, the camera clock is read in the planner's time zone.
function exifTimeMs(ex) {
  const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(ex.when || ''); if (!m) return null;
  const local = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  const z = /^([+-])(\d\d):(\d\d)/.exec(ex.offset || '');
  const off = z ? (z[1] === '-' ? -1 : 1) * (+z[2] * 60 + +z[3]) : S.tz * 60;
  return { ms: local - off * 60000, zoned: !!z };
}

// ---------------------------------------------------------------- finding the stars
// Sky brightness from 32 px blocks (each the median of its neighbours, so stars and small lights don't lift it),
// then local peaks well above the noise, centroided. Big blobs (the Moon, lit buildings, cloud) are dropped.
function findStars(px, w, h) {
  const L = new Float32Array(w * h);
  for (let i = 0, j = 0; i < L.length; i++, j += 4) L[i] = 0.3 * px[j] + 0.59 * px[j + 1] + 0.11 * px[j + 2];
  const B = 32, bw = Math.ceil(w / B), bh = Math.ceil(h / B), med = new Float32Array(bw * bh), mad = new Float32Array(bw * bh);
  const buf = [];
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    buf.length = 0;
    for (let y = by * B; y < Math.min(h, by * B + B); y += 2) for (let x = bx * B; x < Math.min(w, bx * B + B); x += 2) buf.push(L[y * w + x]);
    buf.sort((a, b) => a - b); const m = buf[buf.length >> 1];
    for (let k = 0; k < buf.length; k++) buf[k] = Math.abs(buf[k] - m);
    buf.sort((a, b) => a - b);
    med[by * bw + bx] = m; mad[by * bw + bx] = buf[buf.length >> 1];
  }
  const bg = new Float32Array(bw * bh), nb = [];
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    nb.length = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = bx + dx, y = by + dy; if (x >= 0 && y >= 0 && x < bw && y < bh) nb.push(med[y * bw + x]); }
    nb.sort((a, b) => a - b); bg[by * bw + bx] = nb[nb.length >> 1];
  }
  const ms = Array.from(mad).sort((a, b) => a - b), sigma = Math.max(0.7, 1.4826 * ms[ms.length >> 2]);   // the quieter blocks: the sky
  const thr = Math.max(4, 5 * sigma);
  const bgAt = (x, y) => {
    const fx = clamp(x / B - 0.5, 0, bw - 1), fy = clamp(y / B - 0.5, 0, bh - 1), x0 = Math.floor(fx), y0 = Math.floor(fy);
    const x1 = Math.min(bw - 1, x0 + 1), y1 = Math.min(bh - 1, y0 + 1), tx = fx - x0, ty = fy - y0;
    return (bg[y0 * bw + x0] * (1 - tx) + bg[y0 * bw + x1] * tx) * (1 - ty) + (bg[y1 * bw + x0] * (1 - tx) + bg[y1 * bw + x1] * tx) * ty;
  };
  const R = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) R[y * w + x] = L[y * w + x] - bgAt(x, y);
  // Peaks, brightest first; each grows into its whole blob (down to a third of its peak), which it then owns, so a
  // big saturated star is one star. Blobs too large (the Moon up close, lit buildings, cloud) are dropped.
  const cand = [], E = 3;
  for (let y = E; y < h - E; y++) for (let x = E; x < w - E; x++) {
    const i = y * w + x, v = R[i]; if (v < thr) continue;
    if (v < R[i - 1] || v <= R[i + 1] || v < R[i - w] || v <= R[i + w] || v < R[i - w - 1] || v < R[i - w + 1] || v <= R[i + w - 1] || v <= R[i + w + 1]) continue;
    cand.push(i);
  }
  cand.sort((a, b) => R[b] - R[a]);
  const own = new Uint8Array(w * h), maxArea = Math.max(300, w * h * 0.0006), stack = [], peaks = [];
  for (const i0 of cand) {
    if (own[i0]) continue;
    const v = R[i0], lev = Math.max(thr * 0.5, v * 0.33);
    let area = 0, sx = 0, sy = 0, sf = 0, big = false;
    stack.length = 0; stack.push(i0); own[i0] = 1;
    while (stack.length) {
      const i = stack.pop(), x = i % w, y = (i - x) / w, r = R[i];
      area++; sx += x * r; sy += y * r; sf += r;
      if (area > maxArea) { big = true; break; }
      if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) continue;
      for (const j of [i - 1, i + 1, i - w, i + w]) if (!own[j] && R[j] >= lev) { own[j] = 1; stack.push(j); }
    }
    if (big || area < 2) continue;                                       // something big, or a hot pixel
    peaks.push({ x: sx / sf, y: sy / sf, f: sf, peak: v });
  }
  peaks.sort((a, b) => b.f - a.f);
  const kept = [];
  for (const p of peaks) { if (kept.every(q => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 > 36)) kept.push(p); if (kept.length >= 120) break; }
  return { stars: kept, sigma, thr };
}

// ---------------------------------------------------------------- matching to the catalogue
// A lookup of catalogue stars by direction: cells of the matching tolerance, 27 searched per query.
function skyGrid(list, cell) {
  const m = new Map(), key = (x, y, z) => ((x + 2048) * 4096 + (y + 2048)) * 4096 + (z + 2048);
  list.forEach((s, i) => { const k = key(Math.floor(s.v[0] / cell), Math.floor(s.v[1] / cell), Math.floor(s.v[2] / cell)); (m.get(k) || m.set(k, []).get(k)).push(i); });
  return {
    nearest(v, r) {
      const ix = Math.floor(v[0] / cell), iy = Math.floor(v[1] / cell), iz = Math.floor(v[2] / cell), cr = Math.cos(r);
      let best = -1, bd = cr;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const l = m.get(key(ix + a, iy + b, iz + c)); if (!l) continue;
        for (const i of l) { const d = vdot(v, list[i].v); if (d > bd) { bd = d; best = i; } }
      }
      return best;
    },
  };
}
// The rotation (camera frame to sky) that puts camera directions a1, a2 on sky directions b1, b2, splitting any
// mismatch in their separation evenly between the two.
function rotPair(a1, a2, b1, b2) {
  const A = [vnorm([a1[0] + a2[0], a1[1] + a2[1], a1[2] + a2[2]]), vnorm(vcross(a1, a2))]; A.push(vcross(A[0], A[1]));
  const Bm = [vnorm([b1[0] + b2[0], b1[1] + b2[1], b1[2] + b2[2]]), vnorm(vcross(b1, b2))]; Bm.push(vcross(Bm[0], Bm[1]));
  const R = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let k = 0; k < 3; k++) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) R[r * 3 + c] += Bm[k][r] * A[k][c];
  return R;
}
// Tangent-plane (gnomonic) coordinates about a centre direction: xi to the east, eta to the north.
function tanBasis(c) {
  let e = vcross([0, 0, 1], c); if (Math.hypot(...e) < 1e-6) e = [0, 1, 0];
  e = vnorm(e); return { c, e, n: vcross(c, e) };
}
const toTan = (B, v) => { const z = vdot(v, B.c); return [vdot(v, B.e) / z, vdot(v, B.n) / z]; };
const fromTan = (B, x, y) => vnorm([B.c[0] + x * B.e[0] + y * B.n[0], B.c[1] + x * B.e[1] + y * B.n[1], B.c[2] + x * B.e[2] + y * B.n[2]]);
// Least squares: pixel = affine(xi, eta), plus (with enough stars) a radial term for lens distortion, so wide
// lenses fit as tightly as long ones. Returns the forward map and its inverse, or null.
function fitAffine(B, M, radial) {
  const n = radial ? 5 : 3, phi = (u, v) => { const r = [u, v, 1]; if (radial) { const q = u * u + v * v; r.push(u * q, v * q); } return r; };
  const N = Array.from({ length: n }, () => new Float64Array(n)), bx = new Float64Array(n), by = new Float64Array(n);
  for (const m of M) {
    const [u, v] = toTan(B, m.s), r = phi(u, v);
    for (let a = 0; a < n; a++) { for (let b = 0; b < n; b++) N[a][b] += r[a] * r[b]; bx[a] += r[a] * m.x; by[a] += r[a] * m.y; }
  }
  const solve = rhs => {                                     // Gaussian elimination with partial pivoting
    const A = N.map((row, k) => [...row, rhs[k]]);
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      if (Math.abs(A[p][c]) < 1e-14) return null;
      [A[c], A[p]] = [A[p], A[c]];
      for (let r = c + 1; r < n; r++) { const f = A[r][c] / A[c][c]; for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k]; }
    }
    const x = new Array(n).fill(0);
    for (let r = n - 1; r >= 0; r--) { let t = A[r][n]; for (let k = r + 1; k < n; k++) t -= A[r][k] * x[k]; x[r] = t / A[r][r]; }
    return x;
  };
  const X = solve(bx), Y = solve(by); if (!X || !Y) return null;
  const dA = X[0] * Y[1] - X[1] * Y[0]; if (!dA || !X.every(isFinite) || !Y.every(isFinite)) return null;
  const fwd = (u, v) => { const r = phi(u, v); let x = 0, y = 0; for (let k = 0; k < n; k++) { x += X[k] * r[k]; y += Y[k] * r[k]; } return [x, y]; };
  const lin = (x, y) => { const p = x - X[2], q = y - Y[2]; return [(Y[1] * p - X[1] * q) / dA, (X[0] * q - Y[0] * p) / dA]; };
  const inv = (x, y) => {
    let [u, v] = lin(x, y); if (!radial) return [u, v];
    for (let it = 0; it < 6; it++) { const q = u * u + v * v; [u, v] = lin(x - X[3] * u * q - X[4] * v * q, y - Y[3] * u * q - Y[4] * v * q); }
    return [u, v];
  };
  return { X, Y, fwd, inv };
}
const tick = () => new Promise(r => setTimeout(r, 0));

// Try one lens (focal length in pixels): every pair of bright photo stars against every catalogue pair the same
// distance apart; each guess is scored by how many other bright photo stars land on a catalogue star.
async function solveAt(stars, w, h, fpx, say, wide) {
  const cx = w / 2, cy = h / 2, long = Math.max(w, h);
  const hf = 2 * Math.atan(w / 2 / fpx), vf = 2 * Math.atan(h / 2 / fpx), diag = 2 * Math.atan(Math.hypot(w, h) / 2 / fpx);
  const area = Math.min(41253, hf * vf * R2D * R2D * 0.85), all = CAT.stars;
  const nPair = Math.round(clamp(22 * 41253 / area, 40, all.length)), nVer = Math.round(clamp(90 * 41253 / area, 150, all.length));
  const pairSet = all.slice(0, nPair), verSet = all.slice(0, nVer);
  const tolAng = Math.max(3, 0.012 * long) / fpx, grid = skyGrid(verSet, tolAng);
  const cosMax = Math.cos(Math.min(diag, Math.PI * 0.95)), PA = [], PB = [], PG = [];
  for (let i = 0; i < nPair; i++) for (let j = i + 1; j < nPair; j++) {
    const d = vdot(pairSet[i].v, pairSet[j].v); if (d > cosMax) { PA.push(i); PB.push(j); PG.push(Math.acos(clamp(d, -1, 1))); }
  }
  const ord = PG.map((_, k) => k).sort((a, b) => PG[a] - PG[b]);
  const pa = Int32Array.from(ord, k => PA[k]), pb = Int32Array.from(ord, k => PB[k]), pg = Float64Array.from(ord, k => PG[k]);
  // Camera frame: x right, y down, z forward (right-handed), so a photo is not mirrored against the sky.
  const cam = (s, f) => vnorm([(s.x - cx) / f, (s.y - cy) / f, 1]);
  const K = Math.min(wide ? 8 : 10, stars.length), T = Math.min(25, stars.length), base = stars.slice(0, T).map(s => cam(s, fpx));
  const top = [], keep = h0 => { top.push(h0); top.sort((a, b) => b.n - a.n); if (top.length > 8) top.pop(); };
  const strong = Math.max(12, Math.round(0.6 * (T - 2)));
  let t0 = performance.now(), done = 0, stop = false;
  const pairsK = []; for (let i = 0; i < K; i++) for (let j = i + 1; j < K; j++) pairsK.push([i, j]);
  for (const [i, j] of pairsK) {
    if (stop) break;
    done++;
    const a1 = base[i], a2 = base[j], th = Math.acos(clamp(vdot(a1, a2), -1, 1));
    if (th < 0.03 * diag) continue;
    const sp = wide ? 0.2 : 0.04, lo = th * (1 - sp) - tolAng, hi = th * (1 + sp) + tolAng;
    let p = 0, q = pg.length; while (p < q) { const mid = (p + q) >> 1; if (pg[mid] < lo) p = mid + 1; else q = mid; }
    for (; p < pg.length && pg[p] <= hi && !stop; p++) {
      const f2 = fpx * th / pg[p];                         // the lens this pair implies
      for (let sw = 0; sw < 2; sw++) {
        const b1 = pairSet[sw ? pb[p] : pa[p]].v, b2 = pairSet[sw ? pa[p] : pb[p]].v;
        const R = rotPair(a1, a2, b1, b2);
        let n = 0, tested = 0;
        for (let k = 0; k < T; k++) {
          if (k === i || k === j) continue;
          const c = cam(stars[k], f2), v = mul(R, c);
          if (grid.nearest(v, tolAng) >= 0) n++;
          if (++tested === 10 && n < 3) break;
        }
        if (n >= 5 && (top.length < 8 || n > top[top.length - 1].n)) keep({ R, f: f2, n });
        if (n >= strong) stop = true;
      }
      if (performance.now() - t0 > 40) { await tick(); t0 = performance.now(); say(Math.round(100 * done / pairsK.length)); }
    }
  }
  let best = null;
  for (const hy of top) { const r = refine(hy, stars, w, h, verSet, grid, tolAng); if (r && (!best || r.n > best.n)) best = r; }
  // A real match lands most of the bright stars, tightly; a chance one lands a few, loosely.
  return best && best.n >= Math.max(12, 0.3 * Math.min(80, stars.length)) && best.rms < 0.0035 * long ? best : null;
}
// From a rough guess to the fitted frame: match every found star, fit, re-centre, re-match tighter, fit again.
function refine(hy, stars, w, h, verSet, grid, tolAng) {
  const cx = w / 2, cy = h / 2, use = stars.slice(0, 80);
  let M = [];
  const pick = (tol, toSky) => {
    const got = new Map();
    for (const s of use) {
      const v = toSky(s), i = grid.nearest(v, tol); if (i < 0) continue;
      const d = vdot(v, verSet[i].v), o = got.get(i);
      if (!o || d > o.d) got.set(i, { x: s.x, y: s.y, s: verSet[i].v, d, i });
    }
    return [...got.values()];
  };
  M = pick(tolAng, s => mul(hy.R, vnorm([(s.x - cx) / hy.f, (s.y - cy) / hy.f, 1])));
  if (M.length < 6) return null;
  let B = tanBasis(mul(hy.R, [0, 0, 1])), F = null;
  for (let it = 0; it < 4; it++) {
    const rad = it >= 2 && M.length >= 20;
    F = fitAffine(B, M, rad); if (!F) return null;
    B = tanBasis(fromTan(B, ...F.inv(cx, cy)));
    F = fitAffine(B, M, rad); if (!F) return null;
    const tol = it < 2 ? tolAng : tolAng * 0.6, B0 = B, F0 = F;
    M = pick(tol, s => fromTan(B0, ...F0.inv(s.x, s.y)));
    if (M.length < 6) return null;
  }
  F = fitAffine(B, M, M.length >= 20); if (!F) return null;
  let e2 = 0; for (const m of M) { const [x, y] = F.fwd(...toTan(B, m.s)); e2 += (x - m.x) ** 2 + (y - m.y) ** 2; }
  if (F.X[0] * F.Y[1] - F.X[1] * F.Y[0] <= 0) return null;        // mirrored: a real photo never is
  const toSky = (x, y) => fromTan(B, ...F.inv(x, y));
  return { n: M.length, rms: Math.sqrt(e2 / M.length), B, F, toSky, matched: M.map(m => ({ s: m.s, i: m.i, x: m.x, y: m.y })), w, h };
}

// ---------------------------------------------------------------- the button, the card and the sky overlay
// Solve one photo: its solution, or an error saying why not (err.skip: it isn't a night-sky shot at all).
async function solveOne(file, msg) {
  const buf = await file.arrayBuffer(), ex = exifRead(buf);
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch (err) { throw new Error('This browser can\'t open that file. Use a JPEG (SnapBridge sends JPEGs).'); }
  const sc = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * sc), h = Math.round(bmp.height * sc);
  const can = document.createElement('canvas'); can.width = w; can.height = h;
  const cx = can.getContext('2d', { willReadFrequently: true }); cx.drawImage(bmp, 0, 0, w, h);
  bmp.close && bmp.close();
  const px = cx.getImageData(0, 0, w, h).data;
  // A bright picture (daytime, indoors) isn't a star shot: say so straight away instead of hunting for stars.
  const lum = []; for (let k = 0; k < px.length; k += 4 * 97) lum.push(0.3 * px[k] + 0.59 * px[k + 1] + 0.11 * px[k + 2]);
  lum.sort((a, b) => a - b);
  if (lum[lum.length >> 1] > 90) { const e = new Error('Not a night-sky photo (it\'s too bright).'); e.skip = true; throw e; }
  const ds = Math.min(1, 900 / Math.max(w, h)), view = document.createElement('canvas');
  view.width = Math.round(w * ds); view.height = Math.round(h * ds); view.getContext('2d').drawImage(can, 0, 0, view.width, view.height);
  msg('Finding the stars'); await tick();
  const found = findStars(px, w, h);
  if (found.stars.length < 8) { const e = new Error(`Only ${found.stars.length} stars found. It needs a sharp night-sky shot with at least a dozen clear stars.`); e.skip = true; throw e; }
  while (!CAT.ready) { msg('Waiting for the star catalogue'); await new Promise(r => setTimeout(r, 300)); }
  // The lens: the photo's own 35 mm-equivalent focal length if it has one, else its focal length on the planner's
  // sensor, else the planner's lens, then the common ones.
  const sens = SENSORS[S.sensor], crop = 36 / Math.max(sens.w, sens.h);
  // Each guess is tried within 4%, or within 20% ("wide") when the lens isn't known; the wide sweep has no gaps.
  const sweep = [14, 19, 26, 36, 50, 70, 98, 136].map(f => ({ f, wide: true }));
  let guesses;
  if (ex.f35 > 0) guesses = [{ f: ex.f35 }, { f: ex.f35, wide: true }];
  else if (ex.focal > 0) guesses = [{ f: ex.focal * crop }, { f: ex.focal * 1.5 }, { f: ex.focal * 1.6 }, { f: ex.focal * 2 }, { f: ex.focal * crop, wide: true }];
  else guesses = [{ f: S.focal * crop, wide: true }, ...sweep.filter(g => Math.abs(Math.log(g.f / (S.focal * crop))) > 0.2)];
  let res = null;
  for (const [gi, g] of guesses.entries()) {
    const lab = gi ? ` (trying ${g.wide ? 'about ' : ''}${Math.round(g.f)} mm)` : '';
    res = await solveAt(found.stars, w, h, g.f * Math.max(w, h) / 36, p => msg(`Matching ${found.stars.length} stars to the catalogue${lab}: ${p}%`), g.wide);
    if (res) break;
  }
  if (!res) throw new Error(`Found ${found.stars.length} stars but couldn't match them to the catalogue. Lenses up to about 135 mm work best; ` +
    'very long lenses, heavy cloud or a lot of foreground lights can stop it.');
  res.ex = ex; res.view = view; res.when = exifTimeMs(ex); res.found = found.stars.length; res.name = file.name;
  return res;
}
// Solve one or more photos (picked, or shared to the app). Star shots go on this session's list, newest first;
// the card says which were skipped and why.
async function solveFiles(files) {
  files = [...files].filter(f => f && f.size); if (!files.length || SOLVE.busy) return;
  SOLVE.busy = true; $('solveBtn').classList.add('on');
  const card = $('solveCard'), n = files.length, got = [], skipped = [], failed = [];
  card.innerHTML = '<button class="sclose" title="Close">✕</button><b id="solveHead"></b><div class="snote" id="solveMsg"></div>'; card.style.display = 'block';
  try {
    for (const [k, f] of files.entries()) {
      const head = $('solveHead'); if (head) head.textContent = n > 1 ? `Solving photo ${k + 1} of ${n}…` : 'Solving your photo…';
      const msg = t => { const e = $('solveMsg'); if (e) e.textContent = (n > 1 ? f.name + ': ' : '') + t; };
      msg('Reading the photo');
      try { got.push(await solveOne(f, msg)); }
      catch (err) { console.warn(f.name, err); (err.skip ? skipped : failed).push({ name: f.name, why: err.message }); }
    }
  } finally { SOLVE.busy = false; $('solveBtn').classList.remove('on'); }
  SOLVE.note = [skipped.length ? (skipped.length === 1 ? `Skipped ${skipped[0].name}: ${skipped[0].why}` : `Skipped ${skipped.length} photos that aren't star shots.`) : '',
    ...failed.map(f => `${f.name}: ${f.why}`)].filter(Boolean).join('<br>');
  if (got.length) {
    got.reverse(); SOLVE.list = [...got, ...SOLVE.list].slice(0, 12); SOLVE.idx = 0; SOLVE.res = SOLVE.list[0]; SOLVE.show = true;
    solveCard(); requestRender();
  } else {
    card.innerHTML = '<button class="sclose" title="Close">✕</button>' +
      `<b>Couldn't solve ${n > 1 ? 'any of those photos' : 'that photo'}</b><div class="snote">${SOLVE.note}</div>`;
  }
}
const solveFile = f => solveFiles([f]);

// A photo shared to the app from SnapBridge or Gallery (Android's Share menu): the service worker keeps it in a
// cache and opens the app with ?share=1; pick it up from there and solve it.
async function solveShared() {
  if (!/[?&]share=1/.test(location.search) || !('caches' in window)) return;
  history.replaceState(null, '', location.pathname);
  const c = await caches.open('nsp-share'), keys = await c.keys(), files = [];
  for (const k of keys) {
    const r = await c.match(k); await c.delete(k); if (!r) continue;
    files.push(new File([await r.blob()], decodeURIComponent(r.headers.get('x-name') || 'shared.jpg'), { type: r.headers.get('content-type') || 'image/jpeg' }));
  }
  if (files.length) solveFiles(files);
  else { const card = $('solveCard'); card.innerHTML = '<button class="sclose" title="Close">✕</button><b>Nothing came through the share</b><div class="snote">Try sharing the photo again.</div>'; card.style.display = 'block'; }
}

// What the solve found, in words, and the buttons.
function solveFacts(r) {
  const c = r.toSky(r.w / 2, r.h / 2), mid = (a, b) => Math.acos(clamp(vdot(a, b), -1, 1)) * R2D;
  const fw = mid(r.toSky(0, r.h / 2), r.toSky(r.w, r.h / 2)), fh = mid(r.toSky(r.w / 2, 0), r.toSky(r.w / 2, r.h));
  const tl = toTan(r.B, r.toSky(0, r.h / 2)), tr = toTan(r.B, r.toSky(r.w, r.h / 2)), tw = Math.hypot(tr[0] - tl[0], tr[1] - tl[1]);
  const tt = toTan(r.B, r.toSky(r.w / 2, 0)), tb = toTan(r.B, r.toSky(r.w / 2, r.h)), th = Math.hypot(tt[0] - tb[0], tt[1] - tb[1]);
  const f35 = 36 / Math.max(tw, th);                          // the long side of a full-frame sensor
  let ra = Math.atan2(c[1], c[0]) * R2D; if (ra < 0) ra += 360;
  const dec = Math.asin(clamp(c[2], -1, 1)) * R2D;
  // The brightest named star near the centre, to say where it is in words.
  let near = null;
  if (STARNAMES) for (const st of CAT.stars) { if (st.mag > 3.5) break; const n = STARNAMES[st.id]; if (n && n.name && mid(st.v, c) < Math.max(fw, fh) / 2) { near = n.name; break; } }
  return { c, ra, dec, fw, fh, f35, near };
}
function solveRA(d) { const h = d / 15, hh = Math.floor(h), mm = Math.round((h - hh) * 60); return `${mm === 60 ? hh + 1 : hh}h ${String(mm % 60).padStart(2, '0')}m`; }
function solveCard() {
  const r = SOLVE.res, card = $('solveCard'); if (!r) { card.style.display = 'none'; return; }
  const F = solveFacts(r), ex = r.ex, rows = [];
  rows.push(`Points at RA ${solveRA(F.ra)}, Dec ${F.dec >= 0 ? '+' : '−'}${Math.abs(F.dec).toFixed(1)}°${F.near ? `, near ${F.near}` : ''}`);
  rows.push(`Field ${F.fw.toFixed(1)}° × ${F.fh.toFixed(1)}°: a ${Math.round(F.f35)} mm lens on full frame`);
  rows.push(`${r.n} stars matched (of ${r.found} found), fit to ${r.rms.toFixed(1)} px`);
  const cam = [ex.model, ex.f35 ? `${ex.f35} mm (35 mm equiv.)` : ex.focal ? `${+ex.focal.toFixed(1)} mm` : '', ex.fnum ? `f/${+ex.fnum.toFixed(1)}` : '',
    ex.exp ? (ex.exp >= 1 ? `${+ex.exp.toFixed(1)} s` : `1/${Math.round(1 / ex.exp)} s`) : '', ex.iso ? `ISO ${ex.iso}` : ''].filter(Boolean).join(' · ');
  if (cam) rows.push(cam);
  let when = '';
  if (r.when) {
    when = `Taken ${localStr(new Date(r.when.ms), true)}, ${new Date(r.when.ms + S.tz * 3600000).getUTCFullYear()} (${tzLabel()})${r.when.zoned ? '' : ', camera clock read in this time zone'}`;
    const env = computeEnv(new Date(r.when.ms)), aa = enu2altaz(hor2enu(mul(env.eqj2hor, F.c)));
    when += `<br>The camera was aimed at az ${aa.az.toFixed(1)}°, tilt ${aa.alt.toFixed(1)}° from here.`;
  } else when = 'The photo has no time in it, so lining up uses the planner\'s time.';
  card.innerHTML = '<button class="sclose" title="Close">✕</button>' +
    `<b>Your photo, solved</b><div class="sname">${r.name}</div>` + rows.map(t => `<div class="srow">${t}</div>`).join('') +
    `<div class="snote">${when}</div>` +
    (SOLVE.note ? `<div class="snote">${SOLVE.note}</div>` : '') +
    `<div class="sbtns"><button data-act="line">Line up the frame</button><button data-act="show">${SOLVE.show ? 'Hide photo' : 'Show photo'}</button><button data-act="clear">Clear</button></div>` +
    (SOLVE.list.length > 1 ? `<div class="snav"><button data-act="prev" ${SOLVE.idx ? '' : 'disabled'}>‹ Newer</button><span>Photo ${SOLVE.idx + 1} of ${SOLVE.list.length} this session</span>` +
      `<button data-act="next" ${SOLVE.idx < SOLVE.list.length - 1 ? '' : 'disabled'}>Older ›</button></div>` : '');
  card.style.display = 'block';
}
// Set the planner to the photo: its time (if it has one), aim, lens, orientation and turn; then follow it.
function solveLineUp() {
  const r = SOLVE.res; if (!r) return;
  const F = solveFacts(r);
  if (r.when) {
    const local = new Date(r.when.ms + S.tz * 3600000);
    if (local.getUTCHours() < 12) local.setUTCDate(local.getUTCDate() - 1);
    S.date = local.toISOString().slice(0, 10);
    S.minutes = Math.round((r.when.ms - noonUTCms()) / 60000);
    needNight = true;
  }
  const env = computeEnv(currentDate()), aa = enu2altaz(hor2enu(mul(env.eqj2hor, F.c)));
  SKY_ANIM = null;
  S.az = +aa.az.toFixed(6); S.alt = +clamp(aa.alt, -30, 90).toFixed(6);
  const sens = SENSORS[S.sensor];
  S.portrait = r.h > r.w;
  S.focal = +(F.f35 * Math.max(sens.w, sens.h) / 36).toFixed(1);
  // The turn: which way the photo's top edge points on screen, where up is the zenith.
  const P = makeProj(S.az, S.alt, 1000, 0, 0), up = r.toSky(r.w / 2, r.h * 0.4);
  const a = P.project(hor2enu(mul(env.eqj2hor, F.c))), b = P.project(hor2enu(mul(env.eqj2hor, up)));
  if (a && b) setRot(Math.atan2(b[0] - a[0], -(b[1] - a[1])) * R2D);
  TARGET = { name: 'Your photo', v: F.c };
  syncInputs(); save(); requestRender();
}
$('solveCard').addEventListener('click', e => {
  if (e.target.classList.contains('sclose')) { $('solveCard').style.display = 'none'; return; }
  const act = e.target.dataset && e.target.dataset.act;
  if (act === 'line') solveLineUp();
  else if (act === 'show') { SOLVE.show = !SOLVE.show; solveCard(); requestRender(); }
  else if (act === 'prev' || act === 'next') {
    SOLVE.idx = clamp(SOLVE.idx + (act === 'next' ? 1 : -1), 0, SOLVE.list.length - 1); SOLVE.res = SOLVE.list[SOLVE.idx]; SOLVE.note = '';
    if (TARGET && TARGET.name === 'Your photo') TARGET = null;
    solveCard(); requestRender();
  } else if (act === 'clear') {                                     // this photo off the list; the next one shows
    SOLVE.list.splice(SOLVE.idx, 1); SOLVE.idx = Math.min(SOLVE.idx, SOLVE.list.length - 1); SOLVE.res = SOLVE.list[SOLVE.idx] || null; SOLVE.note = '';
    if (TARGET && TARGET.name === 'Your photo') TARGET = null; solveCard(); requestRender();
  }
});
$('solveBtn').addEventListener('click', () => {
  if (SOLVE.res && $('solveCard').style.display !== 'block') { solveCard(); return; }   // bring the last result back
  $('solveFile').click();
});
$('solveFile').addEventListener('change', () => { const fs = [...$('solveFile').files]; $('solveFile').value = ''; solveFiles(fs); });
solveShared();
for (const id of ['solveBtn', 'solveCard']) $(id).addEventListener('pointerdown', e => e.stopPropagation());

// On the sky: the photo itself (blended in, warped onto the sky in small triangles), its outline, and rings on the
// catalogue stars it matched.
function drawSolved(c, o, P, env) {
  const r = SOLVE.res; if (!r) return;
  const NX = 8, NY = 6, pts = [];
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    const x = r.w * i / NX, y = r.h * j / NY;
    pts.push({ x, y, p: P.project(hor2enu(mul(env.eqj2hor, r.toSky(x, y)))) });
  }
  const at = (i, j) => pts[j * (NX + 1) + i];
  if (SOLVE.show) {
    const img = r.view, k = img.width / r.w;
    c.save(); c.globalAlpha = 0.9; c.globalCompositeOperation = 'screen';      // the photo's stars light up the sky
    const tri = (A, B, C) => {
      if (!A.p || !B.p || !C.p) return;
      const x0 = A.x * k, y0 = A.y * k, x1 = B.x * k, y1 = B.y * k, x2 = C.x * k, y2 = C.y * k;
      const [u0, v0] = A.p, [u1, v1] = B.p, [u2, v2] = C.p;
      const d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (!d) return;
      const a = ((u1 - u0) * (y2 - y0) - (u2 - u0) * (y1 - y0)) / d, b = ((u2 - u0) * (x1 - x0) - (u1 - u0) * (x2 - x0)) / d;
      const cc = ((v1 - v0) * (y2 - y0) - (v2 - v0) * (y1 - y0)) / d, dd = ((v2 - v0) * (x1 - x0) - (v1 - v0) * (x2 - x0)) / d;
      // Grow each triangle a hair about its centre so the seams don't show.
      const mx = (u0 + u1 + u2) / 3, my = (v0 + v1 + v2) / 3, g = 1.02;
      c.save(); c.beginPath();
      c.moveTo(mx + (u0 - mx) * g, my + (v0 - my) * g); c.lineTo(mx + (u1 - mx) * g, my + (v1 - my) * g); c.lineTo(mx + (u2 - mx) * g, my + (v2 - my) * g);
      c.closePath(); c.clip();
      c.transform(a, cc, b, dd, u0 - a * x0 - b * y0, v0 - cc * x0 - dd * y0);
      c.drawImage(img, 0, 0); c.restore();
    };
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { tri(at(i, j), at(i + 1, j), at(i + 1, j + 1)); tri(at(i, j), at(i + 1, j + 1), at(i, j + 1)); }
    c.restore();
  }
  // The outline, walked round the edge.
  o.save(); o.strokeStyle = 'rgba(120,230,170,0.9)'; o.lineWidth = 1.5; o.setLineDash([6, 4]); o.beginPath();
  let pen = false;
  const edge = [];
  for (let i = 0; i <= NX; i++) edge.push(at(i, 0)); for (let j = 1; j <= NY; j++) edge.push(at(NX, j));
  for (let i = NX - 1; i >= 0; i--) edge.push(at(i, NY)); for (let j = NY - 1; j >= 0; j--) edge.push(at(0, j));
  for (const e of edge) { if (!e.p) { pen = false; continue; } if (pen) o.lineTo(...e.p); else { o.moveTo(...e.p); pen = true; } }
  o.stroke(); o.setLineDash([]);
  // Matched stars, and the label on the photo's top edge.
  o.strokeStyle = 'rgba(120,230,170,0.75)'; o.lineWidth = 1;
  for (const m of r.matched) { const p = P.project(hor2enu(mul(env.eqj2hor, m.s))); if (p) { o.beginPath(); o.arc(p[0], p[1], 5, 0, 6.2832); o.stroke(); } }
  const tm = at(NX >> 1, 0).p;
  if (tm && !(TARGET && TARGET.name === 'Your photo')) {             // once lined up, the frame's own tag says it
    o.font = '600 11px Segoe UI'; o.textAlign = 'center'; o.lineWidth = 3; o.strokeStyle = 'rgba(0,0,0,0.7)'; o.fillStyle = '#9ff0c4';
    o.strokeText('Your photo', tm[0], tm[1] - 6); o.fillText('Your photo', tm[0], tm[1] - 6); o.textAlign = 'left';
  }
  o.restore();
}
