/* The films script: writes core/film-mats.js, the published n(λ) and k(λ) of coating films, from the refractiveindex.info
   database (CC0, public domain: github.com/polyanskiy/refractiveindex.info-database).

     git clone --depth 1 https://github.com/polyanskiy/refractiveindex.info-database.git rii
     node films.mjs rii                      writes the file
     node films.mjs rii --check              says whether it is what the database gives, writes nothing

   A film's own table is kept from 180 nm to 20 µm, without the points that a straight line between those kept gives to
   1e-4 in n (1e-3 beyond 2.5 µm) and to 1% or a millionth in k. A k under a millionth is taken as none: it is what is
   left of the fitted model's tail (some are 1e-200), and loses under 0.003% of blue light in a micrometre. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'core', 'film-mats.js');
/* the films, in the order they are listed: the database's file, the paper, and how the film was made, as the file says */
const FILMS = {
  MgF2: ['main/MgF2/nk/Franta.yml', 'D. Franta and others, Appl. Surf. Sci. 421, 424 (2017)', '10.1016/j.apsusc.2016.09.149', 'evaporated by electron beam, 134 nm thick on silicon'],
  SiO2: ['main/SiO2/nk/Franta-300C.yml', 'D. Franta and others, Proc. SPIE 9890, 989014 (2016)', '10.1117/12.2227580', 'evaporated by electron beam at 300 °C, 802 nm thick on silicon'],
  Al2O3: ['main/Al2O3/nk/Franta.yml', 'D. Franta and others, Proc. SPIE 9628, 96281U (2015)', '10.1117/12.2190104', 'evaporated by electron beam, 122 nm thick on silicon'],
  HfO2: ['main/HfO2/nk/Franta.yml', 'D. Franta and others, Appl. Opt. 54, 9108 (2015)', '10.1364/AO.54.009108', 'evaporated by electron beam, 113 nm thick on silicon'],
  Ta2O5: ['main/Ta2O5/nk/Franta-2015.yml', 'D. Franta and others, Proc. SPIE 9628, 96281U (2015)', '10.1117/12.2190104', 'evaporated by electron beam, 208 nm thick on silicon'],
  TiO2: ['main/TiO2/nk/Franta.yml', 'D. Franta and others, Proc. SPIE 9628, 96281U (2015)', '10.1117/12.2190104', 'evaporated by electron beam, 100 nm thick on silicon'],
  Nb2O5: ['main/Nb2O5/nk/Franta.yml', 'D. Franta and others, Opt. Mater. 157, 116133 (2024)', '10.1016/j.optmat.2024.116133', 'magnetron sputtered, five films of 20 to 250 nm on silicon'],
  ZrO2: ['other/mixed crystals/ZrO2-Y2O3/nk/Wood.yml', 'D. L. Wood and K. Nassau, Appl. Opt. 21, 2978 (1982)', '10.1364/AO.21.002978', 'a bulk crystal, cubic zirconia with 12% yttria', 'crystal'],
};
/* a file's table as [nm, n, k] rows, a Sellmeier formula (the database's formula 1) read every nanometre over its range */
export function readFilm(text) {
  const data = text.replace(/\r/g, '').split(/^DATA:/m)[1], F = data.match(/type:\s*formula 1\s*\n\s*wavelength_range:\s*(\S+) (\S+)\s*\n\s*coefficients:\s*([^\n]+)/);
  if (F) {
    const c = F[3].trim().split(/\s+/).map(Number), at = nm => { const l2 = (nm / 1000) ** 2; let n2 = 1 + c[0]; for (let i = 1; i < c.length; i += 2) n2 += c[i] * l2 / (l2 - c[i + 1] ** 2); return Math.sqrt(n2); };
    return Array.from({ length: Math.floor(1000 * F[2] - 1000 * F[1] + 1e-6) + 1 }, (_, i) => [1000 * F[1] + i, at(1000 * F[1] + i), 0]);
  }
  const t = data.match(/type:\s*tabulated nk\s*\n\s*data:\s*\|\n((?:[ \t]+[-+0-9.eE]+[ \t]+[-+0-9.eE]+[ \t]+[-+0-9.eE]+[ \t]*\n?)+)/);
  return t[1].trim().split('\n').map(l => { const [um, n, k] = l.trim().split(/\s+/).map(Number); return [+(1000 * um).toPrecision(8), n, k]; });
}
/* the rows kept: from each, on to the furthest that leaves every one between them on the line */
function thin(rows) {
  const out = [rows[0]], held = (a, b, m) => { const u = (m[0] - a[0]) / (b[0] - a[0]), off = j => Math.abs(a[j] + u * (b[j] - a[j]) - m[j]); return off(1) <= (m[0] < 2500 ? 1e-4 : 1e-3) && off(2) <= Math.max(1e-6, 0.01 * m[2]); };
  for (let i = 0; i < rows.length - 1;) {
    let j = i + 1;
    while (j + 1 < rows.length && rows.slice(i + 1, j + 1).every(m => held(rows[i], rows[j + 1], m))) j++;
    out.push(rows[j]); i = j;
  }
  return out;
}
export function filmsText(base) {
  const body = Object.entries(FILMS).map(([name, [file, ref, doi, made, kind]]) => {
    const rows = thin(readFilm(fs.readFileSync(path.join(base, 'database', 'data', file), 'utf8')).filter(r => r[0] >= 180 && r[0] <= 20000).map(r => [r[0], r[1], r[2] < 1e-6 ? 0 : r[2]]));
    const col = (j, p) => '[' + rows.map(r => +r[j].toPrecision(p)).join(', ') + ']';
    return `  ${name}: { ref: '${ref}', doi: '${doi}', made: '${made}',${kind === 'crystal' ? ' crystal: true,' : ''}\n    nm: ${col(0, 6)},\n    n: ${col(1, 6)},\n    k: ${rows.some(r => r[2]) ? col(2, 3) : 'null'} },`;
  }).join('\n');
  return `/* ==========================================================================
   The films a coating is made of: their index n and absorption k by wavelength, as published
   Written by ../films.mjs from the refractiveindex.info database (public domain, CC0); do not edit by hand. Each is a
   measurement of a deposited film (crystal: of a bulk crystal, there being none of a film there), with its paper and how
   the film was made. ../films.mjs says what is kept of each table. Read by core/film-index.js.
   ========================================================================== */
export const FILM_MATS = {
${body}
};
`;
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [base, check] = process.argv.slice(2), text = filmsText(base);
  if (check === '--check') { const same = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === text; console.log(same ? 'core/film-mats.js is what the database gives' : 'core/film-mats.js is out of date'); process.exit(same ? 0 : 1); }
  fs.writeFileSync(OUT, text); console.log('wrote core/film-mats.js, ' + text.length + ' characters');
}
