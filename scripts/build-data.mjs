// Development-only: downloads the source catalogues (once, into .cache/) and writes the compact data the app
// bundles in src/data/. The app never fetches anything at runtime.
//
//   node scripts/build-data.mjs
//
// Sources
//   Yale Bright Star Catalogue, 5th Revised Ed. (Hoffleit & Warren 1991), via the Harvard TDC mirror of NASA ADC /
//   CDS catalogue V/50. Public domain.
//   d3-celestial data (constellation lines, label positions, IAU boundaries, Milky Way outline), Copyright (c) 2015
//   Olaf Frohn, BSD-3-Clause.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROPER_NAMES } from './proper-names.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cache = join(root, '.cache');
const out = join(root, 'src/data');
const MAG_LIMIT = 5.5;

// The Harvard TDC mirror serves no valid HTTPS certificate, so the catalogue comes over HTTP and is checked
// against this SHA-256 of the known file instead.
const BSC5_SHA256 = '0471ced07fc241e625613baa689b2fa5f4b59fd733f731003e57d2d436036cdb';

const SOURCES = {
  'bsc5.dat.gz': 'http://tdc-www.harvard.edu/catalogs/bsc5.dat.gz',
  'constellations.lines.json': 'https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/constellations.lines.json',
  'constellations.json': 'https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/constellations.json',
  'constellations.bounds.json': 'https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/constellations.bounds.json',
  'mw.json': 'https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/mw.json',
};

async function source(name) {
  const file = join(cache, name);
  if (!existsSync(file)) {
    const response = await fetch(SOURCES[name]);
    if (!response.ok) throw new Error(`${response.status} ${SOURCES[name]}`);
    await mkdir(cache, { recursive: true });
    await writeFile(file, Buffer.from(await response.arrayBuffer()));
  }
  return readFile(file);
}

const round = (x, d) => Number(x.toFixed(d));
const field = (line, a, b) => line.slice(a - 1, b).trim();

// ---------- Stars ----------
async function stars() {
  const gz = await source('bsc5.dat.gz');
  const sha = createHash('sha256').update(gz).digest('hex');
  if (sha !== BSC5_SHA256) throw new Error(`bsc5.dat.gz: unexpected SHA-256 ${sha}; delete .cache/bsc5.dat.gz and retry`);
  const text = gunzipSync(gz).toString('latin1');
  const rows = [];
  const named = new Set();
  for (const line of text.split(/\r?\n/)) {
    if (line.length < 110) continue;
    const vmag = field(line, 103, 107);
    const raH = field(line, 76, 77);
    if (!vmag || !raH) continue; // novae and other removed objects
    const mag = Number(vmag);
    if (mag > MAG_LIMIT) continue;
    const hr = Number(field(line, 1, 4));
    const ra = (Number(raH) + Number(field(line, 78, 79)) / 60 + Number(field(line, 80, 83)) / 3600) * 15;
    const decAbs = Number(field(line, 85, 86)) + Number(field(line, 87, 88)) / 60 + Number(field(line, 89, 90)) / 3600;
    const dec = field(line, 84, 84) === '-' ? -decAbs : decAbs;
    // Name: Flamsteed number (5-7), Bayer letter (8-10), superscript (11), constellation (12-14).
    const flamsteed = field(line, 5, 7);
    const bayer = field(line, 8, 10);
    const sup = field(line, 11, 11);
    const con = field(line, 12, 14);
    const bv = field(line, 110, 114);
    const sp = field(line, 128, 147);
    const plxFlag = field(line, 161, 161);
    const plx = field(line, 162, 166);
    const key = bayer ? `${bayer}${sup} ${con}` : flamsteed ? `${flamsteed} ${con}` : '';
    const proper = PROPER_NAMES[key] ?? '';
    if (proper) named.add(key);
    rows.push([
      hr,
      round(ra, 4),
      round(dec, 4),
      mag,
      bv === '' ? null : Number(bv),
      sp,
      bayer ? `${bayer}${sup}` : '',
      flamsteed ? Number(flamsteed) : 0,
      con,
      proper,
      plx === '' || plxFlag === 'D' ? 0 : Number(plx),
    ]);
  }
  const missing = Object.keys(PROPER_NAMES).filter((k) => !named.has(k));
  if (missing.length) throw new Error(`proper names not matched: ${missing.join(', ')}`);
  rows.sort((a, b) => a[3] - b[3]);
  // Double stars are catalogued per component under one designation: the name belongs to the brightest.
  const seen = new Set();
  for (const r of rows) {
    if (!r[9]) continue;
    if (seen.has(r[9])) r[9] = '';
    else seen.add(r[9]);
  }
  await writeFile(join(out, 'stars.json'), JSON.stringify(rows));
  console.log(`stars: ${rows.length} to magnitude ${MAG_LIMIT}, ${named.size} proper names`);
  for (const r of rows.slice(0, 12)) console.log(`  ${r[9] || '-'} ${r[6]} ${r[8]} ${r[3]}`);
}

// ---------- Constellations ----------
async function constellations() {
  const lines = JSON.parse(await source('constellations.lines.json'));
  const info = JSON.parse(await source('constellations.json'));
  const bounds = JSON.parse(await source('constellations.bounds.json'));
  const byId = new Map();
  for (const f of info.features) {
    byId.set(f.id, {
      id: f.id,
      name: f.properties.name,
      gen: f.properties.gen,
      rank: Number(f.properties.rank),
      label: f.geometry.coordinates.map((x) => round(x, 2)),
      lines: [],
      bounds: [],
    });
  }
  for (const f of lines.features) {
    const c = byId.get(f.id);
    if (!c) throw new Error(`lines for unknown ${f.id}`);
    c.lines = f.geometry.coordinates.map((line) => line.map(([ra, dec]) => [round(ra, 3), round(dec, 3)]));
  }
  for (const f of bounds.features) {
    const c = byId.get(f.id);
    if (!c) throw new Error(`bounds for unknown ${f.id}`);
    const rings = f.geometry.type === 'Polygon' ? f.geometry.coordinates : f.geometry.coordinates.flat();
    c.bounds = rings.map((ring) => ring.map(([ra, dec]) => [round(ra, 3), round(dec, 3)]));
  }
  const list = [...byId.values()];
  await writeFile(join(out, 'constellations.json'), JSON.stringify(list));
  console.log(`constellations: ${list.length}`);
}

// ---------- Milky Way ----------
async function milkyWay() {
  const mw = JSON.parse(await source('mw.json'));
  const levels = [];
  for (const f of mw.features) {
    const polys = [];
    for (const polygon of f.geometry.coordinates) {
      for (const ring of polygon) {
        const simplified = [];
        for (const [ra, dec] of ring) {
          const p = [round(ra, 1), round(dec, 1)];
          const last = simplified[simplified.length - 1];
          if (last && Math.hypot(last[0] - p[0], last[1] - p[1]) < 0.6) continue;
          simplified.push(p);
        }
        if (simplified.length >= 4) polys.push(simplified);
      }
    }
    levels.push(polys);
  }
  await writeFile(join(out, 'milkyway.json'), JSON.stringify(levels));
  console.log(`milky way: ${levels.map((l) => l.length).join('/')} rings`);
}

await mkdir(out, { recursive: true });
await stars();
await constellations();
await milkyWay();
