// ---------------------------------------------------------------- running without the local server
// At home the app runs from tools/server.py, which keeps a disk store of sky photos and star data and answers
// "What is this?". Hosted online (an https address, for the phone), the app asks the same services directly:
// CDS for the sky photos, VizieR for Gaia stars, SIMBAD for names. All three allow it (CORS). The offline cache
// (sw.js) keeps what you've looked at.
const LOCAL_SERVER = /^(127\.0\.0\.1|localhost)$/.test(location.hostname) && location.port === '8137';
const HIPS_UP = { dss: 'https://alasky.cds.unistra.fr/DSS/DSSColor', mel: 'https://alasky.cds.unistra.fr/MellingerRGB' };
const hipsBase = s => LOCAL_SERVER ? `hips/${s}` : HIPS_UP[s];

// One quarter-degree Gaia cell as 'ra dec G bp-rp' lines (the same as the server's /gaia/i/j.tsv).
function gaiaText(key) {
  if (LOCAL_SERVER) return fetch(`gaia/${key}.tsv`).then(r => r.ok ? r.text() : Promise.reject(r.status));
  const [i, j] = key.split('/').map(Number), R = Math.PI / 180;
  const d0 = -90 + i * 0.25, d1 = d0 + 0.25, mid = d0 + 0.125;
  const n = Math.max(1, Math.floor(360 * Math.cos(mid * R) / 0.25)), r0 = j * 360 / n, r1 = r0 + 360 / n;
  let ra = (r0 + r1) / 2, rad = Math.hypot((360 / n) * Math.cos((d0 * d1 > 0 ? Math.min(Math.abs(d0), Math.abs(d1)) : 0) * R) / 2, 0.125) + 0.01;
  if (Math.abs(mid) > 89) { ra = 0; rad = 0.26; }
  const url = `https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-source=I/355/gaiadr3&-c=${ra.toFixed(5)}%20${mid >= 0 ? '%2B' : ''}${mid.toFixed(5)}` +
    `&-c.rd=${rad.toFixed(4)}&-out=RA_ICRS,DE_ICRS,Gmag,BP-RP&Gmag=%3C18&-out.max=100000`;
  return fetch(url).then(r => r.ok ? r.text() : Promise.reject(r.status)).then(t => {
    const rows = [];
    for (const line of t.split('\n')) {
      const p = line.split('\t'); if (p.length < 3 || !/^\d/.test(p[0])) continue;
      const a = +p[0], dd = +p[1], g = +p[2];
      if (!isFinite(a) || !isFinite(dd) || !isFinite(g) || !(dd >= d0 && dd < d1) || !(a >= r0 && a < r1)) continue;
      rows.push(`${a}\t${dd}\t${g}\t${(p[3] || '').trim()}`);
    }
    return rows.join('\n');
  });
}

// "What is this?": named objects at a sky point (extended ones covering it, then the brightest stars), from SIMBAD.
const WI_EXT = ['GlC','OpC','Cl*','As*','G','GiG','GiC','GiP','BiC','SBG','SyG','Sy1','Sy2','AGN','LIN','LSB','EmG','HII','PN',
  'SNR','RNe','DNe','MoC','Cld','EmO','ISM','Neb','HH','bub','GNe','ClG','GrG','CGG','PaG','IG','rG','H2G','bCG',
  'LeG','QSO','C?*','Gl?','PN?','SR?','CGb','sh','GlCl','OpCl'];
async function simbadQ(adql) {
  const url = 'https://simbad.cfa.harvard.edu/simbad/sim-tap/sync?' + new URLSearchParams({ REQUEST: 'doQuery', LANG: 'ADQL', FORMAT: 'json', QUERY: adql });
  for (let k = 0; k < 2; k++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw 0;
      const j = await r.json(), cols = j.metadata.map(c => c.name);
      return j.data.map(row => Object.fromEntries(cols.map((c, i) => [c, row[i]])));
    } catch (e) { if (k) throw e; }
  }
}
async function whatisJSON(ra, dec, r) {
  if (LOCAL_SERVER) { const q = await fetch(`whatis?ra=${ra.toFixed(6)}&dec=${dec.toFixed(6)}&r=${r.toFixed(6)}`); if (!q.ok) throw 0; return q.json(); }
  const pt = `POINT('ICRS',${ra.toFixed(6)},${dec >= 0 ? '+' : ''}${dec.toFixed(6)})`, dist = `DISTANCE(POINT('ICRS',ra,dec),${pt})`;
  const circ = rr => `CIRCLE('ICRS',${ra.toFixed(6)},${dec >= 0 ? '+' : ''}${dec.toFixed(6)},${rr})`;
  const cols = `oid, main_id, otype, ra, dec, galdim_majaxis, V, ${dist} AS d`;
  const [ext, stars] = await Promise.all([
    simbadQ(`SELECT TOP 15 ${cols} FROM basic LEFT JOIN allfluxes ON allfluxes.oidref = basic.oid
      WHERE CONTAINS(POINT('ICRS',ra,dec), ${circ(Math.max(r, 2).toFixed(5))}) = 1 AND otype IN (${WI_EXT.map(t => `'${t}'`).join(',')})
      AND (${dist} < ${r.toFixed(6)} OR (galdim_majaxis > 0 AND galdim_majaxis / 120.0 >= ${dist})) ORDER BY galdim_majaxis DESC`),
    simbadQ(`SELECT TOP 8 ${cols} FROM basic JOIN allfluxes ON allfluxes.oidref = basic.oid
      WHERE CONTAINS(POINT('ICRS',ra,dec), ${circ(r.toFixed(6))}) = 1 AND V IS NOT NULL ORDER BY V`)]);
  const seen = new Set(), out = [];
  for (const o of [...ext, ...stars]) if (!seen.has(o.oid)) { seen.add(o.oid); out.push(o); }
  if (out.length) {
    const names = await simbadQ(`SELECT oidref, id FROM ident WHERE oidref IN (${out.map(o => o.oid).join(',')}) AND id LIKE 'NAME %'`), common = {};
    for (const n of names) if (!(n.oidref in common)) common[n.oidref] = n.id.slice(5).trim();
    for (const o of out) { o.common = common[o.oid] || null; o.main_id = o.main_id.split(/\s+/).join(' '); }
  }
  return out;
}
