import { DATA_FORMATS, dfWrite } from '../../../shared/core/datafiles.js';
import { designPro, needMark } from '../../../shared/ui/pro.js';
import { track } from '../../../shared/io/usage.js';
import { h } from '../../../shared/ui/dom.js';
import { layerK, layerN, qwot } from '../../../shared/core/coatings.js';
import { filmMatName, filmMatSource, sameFilm } from '../../../shared/core/film-index.js';
import { metalSource } from '../../../shared/core/metals.js';
import { FILM_VERSION, filmCurves, layerMaterial, subLabelOf } from '../../../shared/core/film.js';
import { makeLimits, mediumText, suggestedLimits } from '../../../shared/core/film-make.js';
import { film } from '../ui/designer.js';
import { toast } from '../ui/bar.js';
import { downloadBlob, filmFileName } from './files.js';

/* ==========================================================================
   File › Export data…: the coating's numbers (the reflectance across the band, against the angle, the layers and the limits) as
   CSV (a zip), JSON, Excel, NumPy or MATLAB, by JEKray's writers (core/datafiles.js). Gated as JEKray's and JEKion's:
   Every format is JEKrayPro's.
   ========================================================================== */
export const FILM_DATA_PRO = new Set(['xlsx', 'npz', 'mat']);
let filmDataFmt = 'csv';
const col = (name, unit, values, type) => ({ name, unit, values, type });
/* the coating's numbers as a set of tables, as the writers take them (format_version is the .coat file's, no app's) */
export function filmDataSet(f) {
  const C = filmCurves(f, 'R'), s = C.spec, pc = v => 100 * v;
  const band = [col('wavelength', 'nm', C.nms), col('R at ' + s.theta0 + ' deg', '%', C.R0.map(pc))];
  if (C.Rt) band.push(col('R at ' + s.theta + ' deg', '%', C.Rt.map(pc)));
  band.push(col('target R', '%', C.want.map(pc)));
  const L = f.layers, lims = makeLimits(f, s, f.make), of = lims.length ? lims : suggestedLimits(f, s, f.make);
  const items = [
    { kind: 'table', name: 'band', about: 'the reflectance across the band' + (C.own ? ', and on to the wavelengths of a limit beyond it' : '') + ', at the smallest and largest angles judged, and its target', cols: band },
    { kind: 'table', name: 'angle', about: 'the reflectance against the angle of incidence at the design wavelength ' + s.design + ' nm', cols: [col('angle', 'deg', C.A.degs), col('Rs', '%', C.A.s.map(pc)), col('Rp', '%', C.A.p.map(pc))] },
    { kind: 'table', name: 'layers', about: 'the layers from the outside in; n and k at the design wavelength, and where they are from', cols: [
      col('layer', '', L.map((_, i) => i + 1), 'int'), col('material', '', L.map(x => layerMaterial(x, 'index of my own, ')), 'str'),
      col('n', '', L.map(x => layerN(x, s.design))), col('k', '', L.map(x => layerK(x, s.design))),
      col('thickness', 'nm', L.map(x => x.d)), col('QWOT', '', L.map(x => (x.metal ? NaN : x.d / qwot(layerN(x, s.design), s.design)))),
      col('index', '', L.map(x => (x.metal ? metalSource(x.metal) : x.mat ? filmMatSource(x.mat) : 'the same at every wavelength')), 'str')] },
    ...(of.length ? [{ kind: 'table', name: lims.length ? 'limits' : 'figures', about: (lims.length ? 'what the coating is accepted against (Make it)' : 'what the design gives; no limits are given') + ', over the angles judged, a mean at the worst of them', cols: [
      col(lims.length ? 'limit' : 'figure', '', of.map(r => r.label.replace('λ₀', 'the design wavelength')), 'str'), col('from', 'nm', of.map(r => r.on[0])), col('to', 'nm', of.map(r => r.on[1])),
      ...(lims.length ? [col('is', '', of.map(r => (r.op === 'le' ? 'at most' : 'at least')), 'str'), col('value', '%', of.map(r => r.value))] : []), col('design gives', '%', of.map(r => r.design)), col('at angle', 'deg', of.map(r => (r.at ? r.at.deg : NaN))), ...(of.some(r => r.why) ? [col('cannot be judged', '', of.map(r => r.why), 'str')] : [])] }] : []),
  ];
  // the films' own indices across the band, as the curves take them
  const mats = L.filter((x, i) => x.mat && !x.metal && L.findIndex(y => y.mat && !y.metal && sameFilm(x, y)) === i);
  if (mats.length) items.push({ kind: 'table', name: 'indices', about: 'the index n and absorption k of each film across the band, as the curves take them', cols: [col('wavelength', 'nm', C.nms),
    ...mats.flatMap(x => [col('n ' + filmMatName(x.mat), '', C.nms.map(nm => layerN(x, nm))), col('k ' + filmMatName(x.mat), '', C.nms.map(nm => layerK(x, nm)))])] });
  return { meta: { title: f.name, tool: 'JEKray’s Coating designer', created: new Date().toISOString(), format: 'jekfilm', format_version: FILM_VERSION, target: s.target, incident_medium: mediumText(s.n0), incident_n: s.n0, substrate: subLabelOf(f.spec.sub), substrate_n: s.ns, design_nm: s.design, band_nm: [s.lo, s.hi], angles_deg: [s.theta0, s.theta], polarisation: s.pol }, items };
}
export async function filmExportData(fmt) {
  if (!designPro(FILM_DATA_PRO.has(fmt) ? 'export data as ' + DATA_FORMATS[fmt].label : 'export data')) return false;
  try {
    const W = await dfWrite(filmDataSet(film), fmt), name = filmFileName(film.name + ' data', W.ext.slice(1));
    downloadBlob(name, new Blob([W.bytes], { type: W.mime }));
    toast('Saved ' + name); track('export', 'film-data-' + fmt);
    return true;
  } catch (err) { toast('Could not write the file: ' + err.message, true); return false; }
}
function dataDialog() {
  let dlg = document.getElementById('filmData');
  if (!dlg) { dlg = h('dialog', { class: 'rt-dialog', id: 'filmData', 'aria-labelledby': 'filmDataTitle' }); document.body.append(dlg); }
  const box = h('div', { class: 'film-fmts', role: 'radiogroup', 'aria-label': 'Format' }, ...Object.entries(DATA_FORMATS).map(([k, F]) => {
    const b = h('button', { type: 'button', role: 'radio', class: 'rt-btn', 'data-fmt': k, 'aria-checked': String(k === filmDataFmt), onclick: () => { filmDataFmt = k; for (const x of box.children) x.setAttribute('aria-checked', String(x === b)); } }, F.label);
    return needMark(b, 'pro', FILM_DATA_PRO.has(k) ? 'export data as ' + F.label : 'export data');
  }));
  dlg.replaceChildren(h('h2', { id: 'filmDataTitle' }, 'Export data'),
    h('p', null, 'The reflectance across the band and against the angle, the layers and the limits, as tables with their units.'), box,
    h('div', { class: 'rt-actions' }, h('button', { class: 'rt-btn', type: 'button', onclick: () => dlg.close() }, 'Cancel'),
      h('button', { class: 'rt-btn primary', type: 'button', id: 'filmDataGo', onclick: async () => { if (await filmExportData(filmDataFmt)) dlg.close(); } }, 'Export')));
  dlg.showModal();
}
export function wireFilmData() { document.getElementById('btnExportData').addEventListener('click', dataDialog); }
