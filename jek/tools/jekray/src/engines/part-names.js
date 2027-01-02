import { paraxial } from './trace.js';
import { partNm } from './part-light.js';

/* ---------- Names that state a value ----------
   The program's own names say what a part is by its value: "HeNe 633 nm", "f = 50 mm biconvex", "Prism, N-SF11". Such a
   name follows its value when that is changed by hand (ui/panel.js); a name someone typed never does (el.named, kept with
   the part). A name from before that was kept counts as the program's when it is made of the words the program uses and
   states a value the part has. */

// the words the program's names are made of, the opening bench's and the examples'
const OWN = new Set(('laser lens mirror prism window plate beam splitter screen stop aperture iris pinhole slit source lamp fan collimated amplifier fibre er perfect probe pump ' +
  'collimating focusing folding cylindrical spherical parabolic biconvex biconcave plano-convex plano-concave meniscus photodiode detector filter ' +
  'dichroic long-pass short-pass band-pass cell rb cs k rod sphere silica crystal mgo:ppln ppln ppktp cube grating particle hene nd:yag').split(' '));
/* the lines of the lasers a name can give, nm: at another wavelength it is a laser, and no more is said */
const MEDIA = { HeNe: [543.5, 594.1, 611.9, 632.8, 1152.3, 1523, 3391], 'Nd:YAG': [946, 1064, 1123, 1319, 1338] };
const MEDIUM = /\b(?:HeNe|Nd:YAG)\b/;
const lases = (w, nm) => MEDIA[w].some(l => Math.abs(l - nm) <= 1);
// what a figure in a name is of: how it is written there, and in how fine a step
const NUM = '([-\u2212]?\\d+(?:\\.\\d+)?)\\s*';
const KINDS = {
  f: new RegExp('(\\bf\\s*(?:=|\u2248)?\\s*)' + NUM + '(mm)\\b'),
  nm: new RegExp('((?:^|[\\s,(]))' + NUM + '(nm)\\b'),
  power: new RegExp('((?:^|[\\s,(]))' + NUM + '(mW|W)\\b'),
  mm: new RegExp('((?:^|[\\s,(])(?<!\\bat\\s)(?<!\\bf\\s)(?<!=\\s)(?<!\u2248\\s))' + NUM + '(mm)\\b'),
};
const own = (v, most) => String(Math.abs(v) >= most ? Math.round(v) : +(+v).toPrecision(3));
// (a wavelength to the nanometre, a length to three figures)
const written = (kind, v, unit) => (kind === 'nm' ? own(v, 100) : kind === 'power' ? own(unit === 'W' ? v / 1000 : v, 1000) : own(v, 1000));
const states = (kind, t, v, unit) => {
  const n = +t.replace('\u2212', '-'), w = kind === 'power' && unit === 'W' ? v / 1000 : v, d = (t.split('.')[1] || '').length;
  // (a lens is named by its nominal focal length, which is not quite its effective one)
  return n === +written(kind, v, unit) || Math.abs(n - w) <= 0.5001 * Math.pow(10, -d) || (kind === 'f' && Math.abs(n - w) <= 0.02 * Math.abs(w));
};
/* a lens's form, from its two outer faces */
function lensForm(el) {
  const S = el.surfaces, a = S[0].R, b = S[S.length - 1].R, p = a === null ? 0 : Math.sign(a), q = b === null ? 0 : -Math.sign(b);
  return p + q === 0 ? (p ? 'meniscus' : '') : p && q ? (p > 0 ? 'biconvex' : 'biconcave') : p + q > 0 ? 'plano-convex' : 'plano-concave';
}
/* the values a part's name can state: { kind: value }, a glass and a form in their own words. at: the wavelength a lens's
   focal length is taken at, so that before and after an edit it is the same light (kept with them as at) */
export function namedValues(el, at) {
  const o = {};
  if (el.type === 'source' && !el.mmw) Object.assign(o, { nm: el.wavelength, power: el.power, mm: el.width });
  else if (el.type === 'fcomp' && el.kind === 'laser') Object.assign(o, { nm: el.wavelength, power: el.power });
  else if (el.type === 'lens') {
    o.at = at ?? partNm(el);
    Object.assign(o, { f: paraxial(el, o.at).efl, mm: el.diameter, glass: el.materials.map(m => m.glass), form: lensForm(el) });
    o.kind = o.f < 0 ? 'Diverging lens' : 'Lens';
  } else if (el.type === 'mirror') Object.assign(o, { mm: el.length }, el.R ? { f: el.R / 2 } : {});
  else if (el.type === 'prism' || el.type === 'cube') Object.assign(o, { mm: el.size, glass: [el.material && el.material.glass] });
  else if (el.type === 'filter') Object.assign(o, { nm: el.ftype === 'bandpass' ? el.centre : el.edge, mm: el.length });
  else if (el.type === 'waveplate') Object.assign(o, { mm: el.length, kind: el.retard === 0.5 ? 'Half-wave plate' : el.retard === 0.25 ? 'Quarter-wave plate' : 'Waveplate' });
  else if (el.type === 'particle') Object.assign(o, { nm: 2 * el.trapR });
  else Object.assign(o, { mm: { cell: el.cellLen, nlc: el.nlLen, stop: el.aperture }[el.type] ?? el.length });
  for (const k of ['f', 'nm', 'power', 'mm']) if (!(typeof o[k] === 'number' && isFinite(o[k]))) delete o[k];
  return o;
}
/* is this a name of the program's: its words all its own, once the values, a number of its own (a second lens's 2) and L1 are out */
function ownWords(name, V) {
  let s = name;
  for (const k of Object.keys(KINDS)) s = s.replace(KINDS[k], '$1 ');
  for (const g of V.glass || []) if (g) s = s.replace(g, ' ');
  return s.replace(/\bf\s*(=|\u2248)?/, ' ').split(/[\s,()+]+/).filter(Boolean).every(w => OWN.has(w.toLowerCase()) || /^L?\d+$/.test(w));
}
/* the name once the part's values have gone from A to B (namedValues' both); the same when it states none of what changed */
export function nameFollowing(name, A, B) {
  // (a kind that is a value in words: a half-wave plate made a quarter's, a diverging lens made to converge)
  if (A.kind !== B.kind && B.kind && /-wave plate|^Diverging/.test(A.kind) && new RegExp('^' + A.kind + '(?: \\d+)?$').test(name)) return name.replace(A.kind, B.kind);
  if (!ownWords(name, A)) return name;
  let s = name;
  for (const k of Object.keys(KINDS)) {
    if (A[k] === undefined || B[k] === undefined || A[k] === B[k]) continue;
    s = s.replace(KINDS[k], (all, pre, t, unit) => {
      if (!states(k, t, A[k], unit)) return all;
      const u = k === 'power' ? (B[k] >= 1000 ? 'W' : 'mW') : unit;
      return pre + written(k, B[k], u) + ' ' + u;
    });
  }
  if (A.nm !== B.nm && B.nm !== undefined) s = s.replace(MEDIUM, w => (lases(w, A.nm) && !lases(w, B.nm) ? 'Laser' : w));
  (A.glass || []).forEach((g, i) => { const to = B.glass && B.glass[i]; if (g && to && g !== to && to !== 'custom' && s.split(/[\s,()]+/).includes(g)) s = s.replace(g, to); });
  if (A.form && B.form && A.form !== B.form) s = s.replace(new RegExp('(^|[\\s,(])' + A.form + '(?=$|[\\s,)])', 'i'), '$1' + B.form);
  return s;
}
