/* The glasses script: writes ../shared/core/glass-catalog.js, the makers' glass catalogues, and ../shared/core/glass-trans.js,
   their internal transmission tables, from the refractiveindex.info database (CC0, public domain:
   github.com/polyanskiy/refractiveindex.info-database).

     git clone --depth 1 --filter=blob:none --sparse https://github.com/polyanskiy/refractiveindex.info-database.git rii
     (cd rii && git sparse-checkout set database/data/specs)
     node glasses.mjs rii                      writes the two files
     node glasses.mjs rii --check              says whether they are what the database gives, writes nothing

   Each maker's folder under database/data/specs (its subfolders in order of name, Schott's obsolete LF7 among them so
   that a bench naming it keeps it), every glass in it but the precision-moulding variants of a glass already listed (Sumita's "(M)", Hoya's "(P)", CDGM's "-25"); a glass
   given only as a table of n (no formula) is left out. Glasses go in the order of their paths. A name an earlier
   maker already uses carries this maker's name in brackets. Numbers are written as the database gives them (Python's
   shortest form), nd and Vd from the catalogue's own, 0 where it has none (an infrared glass).

   The transmission: a maker prints a glass's internal transmittance T, to a thousandth, at a thickness d (10 mm; Schott
   25 mm, or less where that passes too little), and the database keeps it as k = -ln(T) wl / (4 pi d). Each k is
   turned back to the T and d that give it to the database's own last figure, and that is what is kept; a k no printed
   T gives (a few glasses measured finer) is kept as it is. A wavelength given twice is kept once. A glass with no such
   table there has none, and nor has one whose table is not filled in: some of the makers' files give a T of 1 at every
   wavelength from the ultraviolet up (and two of those a T above 1 at the last), which is no measurement. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// the makers, in the order their names are taken: a later maker's glass of the same name carries its maker
export const MAKERS = [['Schott', 'schott'], ['Ohara', 'ohara'], ['Hoya', 'hoya'], ['CDGM', 'cdgm'], ['Sumita', 'sumita'], ['Hikari', 'hikari']];
const MOULDED = /(\(M\)|\(P\)|-25)$/;

/* a number as Python's repr writes it: the shortest that reads back the same, in powers of ten below 1e-4 and from
   1e16, and a whole number without its point */
export function pyNum(s) {
  const x = Number(s);
  if (!Number.isFinite(x)) throw new Error('not a number: ' + s);
  if (x === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(x)));
  if (e < -4 || e >= 16) {
    const [m, ex] = x.toExponential().split('e'), n = Number(ex);
    return m + 'e' + (n < 0 ? '-' : '+') + String(Math.abs(n)).padStart(2, '0');
  }
  return String(x);
}

/* the formula, its range and coefficients, and nd and Vd, from one glass's file; null where it has no formula */
export function readGlass(text) {
  const data = text.split(/^DATA:/m)[1] || '';
  const m = data.match(/type:\s*formula\s+(\d+)\s*\n\s*wavelength_range:\s*([^\n]+)\n\s*coefficients:\s*([^\n]+)/);
  if (!m) return null;
  const f = Number(m[1]);
  if (f < 1 || f > 3) throw new Error('formula ' + f + ' is not one glass.js reads');
  const props = text.split(/^PROPERTIES:/m)[1] || '';
  const val = k => { const q = props.match(new RegExp('^\\s+' + k + ':\\s*([-+0-9.eE]+)\\s*$', 'm')); return q ? q[1] : '0'; };
  return { f, nd: val('nd'), vd: val('Vd'), range: m[2].trim().split(/\s+/), coef: m[3].trim().split(/\s+/) };
}

/* one glass's table of k: [wavelength in um, k], as the database gives them; null where it has none, or one not filled in */
export function readTrans(text) {
  const m = (text.split(/^DATA:/m)[1] || '').match(/type:\s*tabulated k\s*\n\s*data:\s*\|\n((?:[ \t]+[-+0-9.eE]+[ \t]+[-+0-9.eE]+[ \t]*\n?)+)/);
  if (!m) return null;
  const T = m[1].trim().split('\n').map(l => l.trim().split(/\s+/)).filter((r, i, all) => !i || r[0] !== all[i - 1][0]);
  if (T.every(r => !(Number(r[1]) > 0))) return null;
  T.forEach((r, i) => { if (!(Number(r[0]) > (i ? Number(T[i - 1][0]) : 0) && Number(r[1]) >= 0)) throw new Error('not a wavelength and its k: ' + r.join(' ')); });
  return T;
}
/* a k as the maker's print gives it: [thickness's place in THICK, thousandths lost], or null where no print does */
export const THICK = [10, 25, 5];
export function printedT(wl, k, first) {
  for (const j of [first, ...THICK.keys()]) {
    const d = THICK[j], T = Math.round(1000 * Math.exp(-4e3 * Math.PI * k * d / wl));
    if (k === 0 ? T === 1000 : T > 0 && T < 1000 && Math.abs(-Math.log(T / 1000) * wl / (4e3 * Math.PI * d) / k - 1) < 6e-5) return [j, 1000 - T];
  }
  return null;
}
const B62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', two = v => B62[Math.floor(v / 62)] + B62[v % 62];
export function transSource(root) {
  const grids = [], rows = [], by = new Map(MAKERS.map(m => [m[0], 0]));
  for (const { key, maker, text } of catalogFiles(root)) {
    const T = readTrans(text);
    if (!T) continue;
    const g = T.map(r => pyNum(String(+(1000 * Number(r[0])).toPrecision(9)))).join(' ');
    let i = grids.indexOf(g);
    if (i < 0) i = grids.push(g) - 1;
    const own = [];
    const s = T.map(([w, k]) => {
      const p = printedT(Number(w), Number(k), maker === 'Schott' ? 1 : 0);
      if (!p) { own.push(pyNum(k)); return 'zz'; }
      return two(1000 * p[0] + p[1]);
    }).join('');
    by.set(maker, by.get(maker) + 1);
    rows.push('  ' + JSON.stringify(key).replace(/^"|"$/g, "'") + ": '" + [two(i) + s, ...own].join(' ') + "',");
  }
  return `/* ---------- The makers' internal transmission tables ----------
   Generated from the refractiveindex.info database (CC0, public domain; M. N. Polyanskiy, Sci. Data 11, 94, 2024),
   from the same makers' Zemax catalogues as the dispersion in glass-catalog.js, keyed as it is:
   ${MAKERS.map(m => m[0] + ' ' + by.get(m[0])).join(', ')} glasses. A glass not here has no table there.
   Each glass: pairs of characters, base 62 (0-9 A-Z a-z). The first pair is which row of wavelengths (nm) in TRANS_WL
   its table runs over; then a pair a wavelength, 1000 j + the thousandths of the light the maker's print says are lost
   in TRANS_MM[j] mm of the glass, its faces' reflections not counted. 'zz' stands for a value no print to a thousandth
   gives: the database's own extinction coefficients k, for those in turn, follow after spaces. Read by glassAlpha in
   glass-cat.js. Do not edit by hand: regenerate with the glasses script (glasses.mjs). */
export const TRANS_MM = [${THICK.join(', ')}];
export const TRANS_WL = [
${grids.map(g => "  '" + g + "',").join('\n')}
];
export const TRANS = {
${rows.join('\n')}
};
`;
}

/* every glass the catalogues take, in their order: its key, name, maker and file */
function catalogFiles(root) {
  const specs = path.join(root, 'database', 'data', 'specs');
  const taken = new Set(), out = [];
  for (const [maker, dir] of MAKERS) {
    const base = path.join(specs, dir), files = [];
    for (const sub of fs.readdirSync(base).sort()) {
      const p = path.join(base, sub);
      if (!fs.statSync(p).isDirectory()) continue;
      for (const f of fs.readdirSync(p)) if (f.endsWith('.yml')) files.push(sub + '/' + f);
    }
    files.sort();
    for (const rel of files) {
      const name = path.basename(rel, '.yml');
      if (MOULDED.test(name)) continue;
      const text = fs.readFileSync(path.join(base, rel), 'utf8'), G = readGlass(text);
      if (!G) continue;
      const key = taken.has(name) ? name + ' (' + maker + ')' : name;
      taken.add(name);
      out.push({ key, maker, G, text });
    }
  }
  return out;
}
export function catalogSource(root) {
  const all = catalogFiles(root), parts = [];
  for (const [maker] of MAKERS) {
    const rows = all.filter(g => g.maker === maker).map(({ key, G }) => {
      const nums = [G.f, G.nd, G.vd, ...G.range, ...G.coef].map(v => pyNum(v));
      return '  ' + JSON.stringify(key).replace(/^"|"$/g, "'") + ": ['" + maker + "', " + nums.join(', ') + '],';
    });
    parts.push('  // ' + maker + ', ' + rows.length + ' glasses', ...rows);
  }
  const names = MAKERS.map(m => m[0]), list = names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  const order = names.slice(1).join(', ');
  const head = `/* ---------- The makers' glass catalogues ----------
   Generated from the refractiveindex.info database (CC0, public domain), which carries the
   makers' own Zemax catalogues: ${list}, as the parts of
   Thorlabs, Edmund and the lens-design programs name them. Each glass: its maker, the
   dispersion formula (1: Sellmeier with the resonances as wavelengths, 2: Sellmeier, 3: a
   polynomial in powers of the wavelength), nd and Vd from the catalogue, the wavelength
   range the formula is good over (um), then the coefficients in refractiveindex.info's order
   (formula 1 and 2: a constant, then B1 C1 B2 C2 ...; formula 3: c0, then coefficient and
   power pairs). A name two makers both use keeps the first maker's (${names[0]}, then
   ${order}) and carries the other's maker in brackets. Do not edit by
   hand: regenerate with the glasses script (glasses.mjs). */
export const CATALOG = {
`;
  return head + parts.join('\n') + '\n};\n';
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = process.argv[2];
  if (!root) { console.error('usage: node glasses.mjs <refractiveindex.info-database checkout> [--check]'); process.exit(1); }
  const check = process.argv.includes('--check');
  let same = true;
  for (const [name, src] of [['glass-catalog.js', catalogSource(root)], ['glass-trans.js', transSource(root)]]) {
    const out = path.join(here, '..', 'shared', 'core', name), n = (src.match(/^  '[^']+': /gm) || []).length;
    if (check) {
      const ok = fs.existsSync(out) && fs.readFileSync(out, 'utf8') === src;
      same = same && ok;
      console.log(ok ? name + ' is what the database gives (' + n + ' glasses)' : name + ' differs from what the database gives');
    } else {
      fs.writeFileSync(out, src);
      console.log('wrote ../shared/core/' + name + ': ' + n + ' glasses');
    }
  }
  if (!same) process.exit(1);
}
