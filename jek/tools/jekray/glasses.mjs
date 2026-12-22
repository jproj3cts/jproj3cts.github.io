/* The glasses script: writes ../shared/core/glass-catalog.js, the makers' glass catalogues, from the refractiveindex.info
   database (CC0, public domain: github.com/polyanskiy/refractiveindex.info-database).

     git clone --depth 1 --filter=blob:none --sparse https://github.com/polyanskiy/refractiveindex.info-database.git rii
     (cd rii && git sparse-checkout set database/data/specs)
     node glasses.mjs rii                      writes ../shared/core/glass-catalog.js
     node glasses.mjs rii --check              says whether the file is what the database gives, writes nothing

   Each maker's folder under database/data/specs (its subfolders in order of name, Schott's obsolete LF7 among them so
   that a bench naming it keeps it), every glass in it but the precision-moulding variants of a glass already listed (Sumita's "(M)", Hoya's "(P)", CDGM's "-25"); a glass
   given only as a table of n (no formula) is left out. Glasses go in the order of their paths. A name an earlier
   maker already uses carries this maker's name in brackets. Numbers are written as the database gives them (Python's
   shortest form), nd and Vd from the catalogue's own, 0 where it has none (an infrared glass). */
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

export function catalogSource(root) {
  const specs = path.join(root, 'database', 'data', 'specs');
  const taken = new Set(), parts = [];
  for (const [maker, dir] of MAKERS) {
    const base = path.join(specs, dir), files = [];
    for (const sub of fs.readdirSync(base).sort()) {
      const p = path.join(base, sub);
      if (!fs.statSync(p).isDirectory()) continue;
      for (const f of fs.readdirSync(p)) if (f.endsWith('.yml')) files.push(sub + '/' + f);
    }
    files.sort();
    const rows = [];
    for (const rel of files) {
      const name = path.basename(rel, '.yml');
      if (MOULDED.test(name)) continue;
      const G = readGlass(fs.readFileSync(path.join(base, rel), 'utf8'));
      if (!G) continue;
      const key = taken.has(name) ? name + ' (' + maker + ')' : name;
      taken.add(name);
      const nums = [G.f, G.nd, G.vd, ...G.range, ...G.coef].map(v => pyNum(v));
      rows.push('  ' + JSON.stringify(key).replace(/^"|"$/g, "'") + ": ['" + maker + "', " + nums.join(', ') + '],');
    }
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
  const out = path.join(here, '..', 'shared', 'core', 'glass-catalog.js'), src = catalogSource(root);
  const n = (src.match(/^  '/gm) || []).length;
  if (process.argv.includes('--check')) {
    const same = fs.readFileSync(out, 'utf8') === src;
    console.log(same ? 'glass-catalog.js is what the database gives (' + n + ' glasses)' : 'glass-catalog.js differs from what the database gives');
    process.exit(same ? 0 : 1);
  }
  fs.writeFileSync(out, src);
  console.log('wrote ../shared/core/glass-catalog.js: ' + n + ' glasses');
}
