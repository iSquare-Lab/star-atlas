// The bundled catalogues, typed, with the naming and descriptive helpers the app shows.
import starsJson from '../data/stars.json';
import constellationsJson from '../data/constellations.json';
import { insidePolygon } from './sphere';

/** [HR, RA J2000°, Dec J2000°, V mag, B−V, spectral type, Bayer, Flamsteed, constellation, proper name, parallax″] */
type StarRow = [number, number, number, number, number | null, string, string, number, string, string, number];

export interface Star {
  hr: number;
  ra: number;
  dec: number;
  mag: number;
  bv: number | null;
  sp: string;
  bayer: string;
  flamsteed: number;
  con: string;
  name: string;
  parallax: number;
}

export interface Constellation {
  id: string;
  name: string;
  gen: string;
  rank: number;
  label: [number, number];
  lines: [number, number][][];
  bounds: [number, number][][];
}

export const STARS: Star[] = (starsJson as unknown as StarRow[]).map((r) => ({
  hr: r[0],
  ra: r[1],
  dec: r[2],
  mag: r[3],
  bv: r[4],
  sp: r[5],
  bayer: r[6],
  flamsteed: r[7],
  con: r[8],
  name: r[9],
  parallax: r[10],
}));

export const CONSTELLATIONS: Constellation[] = (constellationsJson as unknown as Constellation[]).map((c) => ({
  ...c,
  // d3-celestial stores right ascension from −180° to 180°.
  label: [((c.label[0] % 360) + 360) % 360, c.label[1]],
}));

export const constellationById = new Map(CONSTELLATIONS.map((c) => [c.id, c]));

/** The constellation a star belongs to: from the catalogue, else from the IAU boundaries. */
export function constellationOf(s: Star): Constellation | undefined {
  return s.con ? constellationById.get(s.con) : CONSTELLATIONS.find((c) => c.bounds.some((r) => insidePolygon(s, r)));
}

const GREEK: Record<string, string> = {
  Alp: 'α', Bet: 'β', Gam: 'γ', Del: 'δ', Eps: 'ε', Zet: 'ζ', Eta: 'η', The: 'θ', Iot: 'ι', Kap: 'κ', Lam: 'λ',
  Mu: 'μ', Nu: 'ν', Xi: 'ξ', Omi: 'ο', Pi: 'π', Rho: 'ρ', Sig: 'σ', Tau: 'τ', Ups: 'υ', Phi: 'φ', Chi: 'χ', Psi: 'ψ',
  Ome: 'ω',
};
const SUPERSCRIPT = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'];

/** "α Orionis", "61 Cygni", or "HR 1234" when the star has neither. */
export function designation(s: Star, genitive = true): string {
  const con = constellationById.get(s.con);
  const conName = genitive && con ? con.gen : s.con;
  if (s.bayer) {
    const m = /^([A-Za-z]+)(\d?)$/.exec(s.bayer);
    if (m && GREEK[m[1]]) return `${GREEK[m[1]]}${m[2] ? SUPERSCRIPT[Number(m[2])] : ''} ${conName}`;
  }
  if (s.flamsteed) return `${s.flamsteed} ${conName}`;
  return `HR ${s.hr}`;
}

export const displayName = (s: Star): string => s.name || designation(s);

const CLASS_INFO: Record<string, string> = {
  O: 'Very hot, blue',
  B: 'Hot, blue-white',
  A: 'White',
  F: 'Yellow-white',
  G: 'Yellow, Sun-like',
  K: 'Orange',
  M: 'Red, cool',
  C: 'Carbon star, deep red',
  S: 'S-type, red',
};

/** The spectral class letter (O B A F G K M …), or '' if unknown. */
export const spectralClass = (sp: string): string => {
  const m = /[OBAFGKMCS]/.exec(sp.replace(/^(sd|d|g|c|k|w)/, ''));
  return m ? m[0] : '';
};

const LUMINOSITY: [RegExp, string][] = [
  [/I[ab]|(?<![IV])I(?![IVab])/, 'supergiant'],
  [/III/, 'giant'],
  [/IV/, 'subgiant'],
  [/II/, 'bright giant'],
  [/V/, 'main-sequence star'],
];

/** "Red supergiant", "White main-sequence star"… from an MK type such as "M1-2Ia-Iab". */
export function describeSpectrum(sp: string): string {
  const cls = spectralClass(sp);
  const colour = CLASS_INFO[cls] ?? 'Star';
  const rest = sp.slice(Math.max(0, sp.indexOf(cls) + 1));
  const lum = LUMINOSITY.find(([re]) => re.test(rest))?.[1];
  const base = colour.split(',')[0];
  return lum ? `${base} ${lum}` : colour;
}

/** Display colour for a spectral class: blackbody-like tints, slightly saturated so they read on a dark sky. */
export const CLASS_COLOURS: Record<string, string> = {
  O: '#9db4ff',
  B: '#aabfff',
  A: '#d5e0ff',
  F: '#f6f4ff',
  G: '#fff1d8',
  K: '#ffd29c',
  M: '#ffb27a',
  C: '#ff9a6a',
  S: '#ffa877',
  '': '#ffffff',
};

/** Distance in light-years from the catalogue parallax, when it is trigonometric and large enough to trust. */
export function distanceLy(s: Star): number | null {
  if (s.parallax < 0.01) return null;
  return 3.26156 / s.parallax;
}
