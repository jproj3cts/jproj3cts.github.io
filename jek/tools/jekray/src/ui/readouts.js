import { hooks } from '../core/hooks.js';
import { overlapRows } from './overlaps.js';
import { fmtDbm, fmtFixed, fmtFreq, fmtGHz, fmtHz, fmtLen, fmtLenAs, fmtMw, fmtWl } from '../core/format.js';
import { absorbAt, absorbFrom, absorbRange, glassKey, matLabel, outOfRange, refIndex } from '../core/glass.js';
import { rangeWords } from '../../../shared/core/glass-cat.js';
import { beamAt } from '../core/beams-hom.js';
import { CRYSTALS, bireMat, filterT, walkOff } from '../core/crystals.js';
import { cellPolar } from '../core/zeeman.js';
import { cellPlanFor, evalPlan, gratingOrders } from '../core/nlc.js';
import { eomSidebands } from '../core/modulators.js';
import {
  C_NM_GHZ, PRINTER, RF_MAT, fibrePdNm, hornLam, lensZones, mountedDia, pdResp, printedMatch, responsivity, rfBeam,
  metalR
} from '../core/rf.js';
import { hornComps, hornPattern } from '../core/horns.js';
import { antennaLater } from '../engines/antenna-field.js';
import { faceAmps } from '../../../shared/core/face-pol.js';
import { cabs2 } from '../../../shared/core/numeric.js';
import { toWorld, frame, toLocalDir } from '../core/mask.js';
import { mirrorFocus } from '../core/assembly.js';
import { grinDesign, normGrin } from '../core/grin.js';
import { deg } from '../core/maths.js';
import { flatPlate, project } from '../state/project.js';
import { benchNms, getEl, lightMode, selected } from '../state/elements.js';
import { onTab } from '../state/tabs.js';
import { meshSize } from '../core/stl.js';
import { lastTrace, lastTraceKey, paraxial, waitsLight, zOf, sourceMw } from '../engines/trace.js';
import { partNms } from '../engines/part-light.js';
import { portsInUse, rayLegs } from './render.js';
import { playing } from './sweeps.js';
import { diffractionLater } from '../engines/pd-cavity.js';
import { lostAberration, lostSpots } from '../engines/aberration.js';
import { pairLeak } from '../core/det-pair.js';
import { beamWasCut, chipMissed, detectorReading, facePending, facesTwisted, fibreMode, notRead, rfCoupling } from '../engines/fibre-face.js';
import { glassTakes, netOnShow, tipReading } from '../engines/steady.js';
import { ampASE, ampGain, netPower, pkey } from '../engines/fibre.js';
import { fbgBand } from '../core/fbg.js';
import { drivesAtMean } from './when.js';
import { ELEC, drivenReading, keyInLook, loopReading, shownReading } from '../engines/elec.js';
import { osaLines, osaPeak, osaSpan, pdNetMw, pdSignal } from '../engines/detector.js';
import { PIC_UI } from './pic.js';
import { benchBox, mainPanel, pinBoxes, syncTraced } from './panel.js';
import { h } from '../../../shared/ui/dom.js';
import { cellInfo, portPower, portRows } from './panels.js';
import { blockedFrom, blockedPct, blockedRays, countedFrom, countedRays, fieldLeftOut, throughCavity } from '../engines/pd-cavity.js';
import { leftOutWords } from './heavy.js';
import { fewRays, screenReadFrom, screenStats, widthName } from '../engines/screen-stats.js';
import { darkLine, lightEnds, missedSide, noSource, underFloor, unlit } from '../engines/dark.js';
import { cavityShort } from '../engines/gauss-cavity.js';
import { gainNow } from '../engines/cavity.js';
import { pctThrough } from './optimise.js';
import { clamp } from '../../../shared/core/limits.js';
import { asOne } from '../engines/one-look.js';

/* ==========================================================================
   Readouts: the live numbers in a part's panel, refreshed as the bench plays.
   ========================================================================== */

/* a QPD's rows: each output in volts, the light it adds in mW, and X and Y as shares of the sum (the beam's place) */
/* what a photodiode's light, or its output, swings between as the drives go through their cycle; none where it stays put */
const swingRow = (S, f) => (S && S[1] - S[0] > 1e-6 * Math.max(Math.abs(S[0]), Math.abs(S[1])) ? [['Swings', f(S[0]) + ' to ' + f(S[1]) + (S.most ? ' at most' : '')]] : []);
function qpdRows(Q, f) {
  const row = (name, C) => [name, f(C.V) + ' V' + (C.sat ? ', at its limit' : '') + ' (' + f(C.mw) + ' mW of light)'];
  const share = C => Q.sum.mA ? ', ' + f(C.mA / Q.sum.mA) + ' of the sum' : '';
  if (!Q.split) return [row('Sum', Q.sum), ['X and Y', 'behind a cavity, read from its solved field, whose quarters are not taken apart: none']];
  return [['X (right less left)', row('', Q.x)[1] + share(Q.x)], ['Y (top less bottom)', row('', Q.y)[1] + share(Q.y)], row('Sum', Q.sum)];
}
/* a row for each of a part's glasses that the light meets outside the range its maker's formula is fitted over
   (or a measured table's wavelengths): the index there is the formula carried on, or the table's end value */
export function rangeRows(mats, wls) {
  const rows = [], seen = new Set();
  for (const m of mats) {
    if (!m || typeof m !== 'object' || m.glass === 'AIR' || m.glass === 'custom') continue;
    const name = matLabel(m);
    if (seen.has(name)) continue;
    seen.add(name);
    const out = wls.filter(nm => outOfRange(m, nm));
    if (!out.length) continue;
    const r = outOfRange(m, out[0]);
    rows.push(['Outside ' + name + '\u2019s range', out.slice(0, 4).map(fmtWl).join(', ') + (out.length > 4 ? '\u2026' : '') +
      (m.table ? ': its measured table runs ' + rangeWords(r) + ', so its index there, and its k, are the table\u2019s end values'
        : out.some(nm => !isFinite(refIndex(m, nm))) ? ': its formula is fitted over ' + rangeWords(r) + ' and gives no index there, where the glass absorbs strongly: it is taken as opaque, and the light ends on it'
        : ': its formula is fitted over ' + rangeWords(r) + ', so its index there is extrapolated')]);
  }
  return rows;
}
/* what a part's glass takes of the light at each wavelength, by Beer and Lambert's law: along the axis of a lens (len its
   glasses' thicknesses, one a material), or over 10 mm of a block's glass; and in words, a row a glass, where nothing is
   held for it (past its maker's transmission table, or a glass with none) and so nothing is taken */
export function absorbRows(mats, wls, len) {
  const rows = [], pc = x => (x > 0 ? (+(100 * x).toPrecision(3)) + '%' : 'none measured');
  const glass = mats.map((m, i) => [m, len ? len[i] || 0 : 10]).filter(([m]) => m && typeof m === 'object' && m.glass !== 'AIR');
  for (const nm of wls.slice(0, 4)) {
    const held = glass.filter(([m]) => ['set', 'measured', 'maker'].includes(absorbFrom(m, nm)));
    if (!held.length) continue;
    const some = glass.length > held.length && glass.some(([m]) => ['past', 'none'].includes(absorbFrom(m, nm)));
    rows.push(['Absorbed at ' + fmtWl(nm), pc(-Math.expm1(-held.reduce((a, [m, t]) => a + absorbAt(m, nm) * t, 0))) + (len ? ' along its axis' : ' in 10 mm of it') + (some ? ', in ' + [...new Set(held.map(([m]) => matLabel(m)))].join(' and ') : '')]);
  }
  return [...rows, ...noAbsorbRows(mats, wls, true)];
}
function noAbsorbRows(mats, wls, all) {
  const rows = [], seen = new Set();
  for (const m of mats) {
    const name = m && typeof m === 'object' ? matLabel(m) : '';
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const past = wls.filter(nm => absorbFrom(m, nm) === 'past');
    if (past.length) rows.push([name + '\u2019s absorption', past.slice(0, 4).map(fmtWl).join(', ') + (past.length > 4 ? '\u2026' : '') + ': none held (its maker\u2019s table runs ' + rangeWords(absorbRange(m)) + '), so taken as clear']);
    else if (all && wls.some(nm => absorbFrom(m, nm) === 'none')) rows.push([name + '\u2019s absorption', (m.table ? 'no k in its table' : 'no table held') + ', so taken as clear']);
  }
  return rows;
}
/* the same for every part on the open tab that light reaches, a row a glass, with the parts that are made of it: the
   figures of the whole bench rest on those indices, and its powers on that absorption */
function benchRangeRows() {
  const by = new Map();
  for (const el of project.elements) {
    if (!onTab(el)) continue;
    const { wls, lit } = partNms(el);
    if (lit) for (const m of el.materials || [el.material]) for (const [k, v] of [...rangeRows([m], wls), ...noAbsorbRows([m], wls)]) {
      const q = by.get(k + v) || { k, v, parts: new Set() };
      q.parts.add(el.name); by.set(k + v, q);
    }
  }
  return [...by.values()].map(({ k, v, parts }) => [k, v + ' (' + [...parts].slice(0, 4).join(', ') + (parts.size > 4 ? '\u2026' : '') + ')']);
}
/* a glass block's readout (a prism, a window, a cube, a clear imported body): its index at the light's wavelengths */
function glassReadout(el, rows0) {
  const m = el.material;
  if (!m || typeof m !== 'object') return [rows0 || [], null];
  const { wls, lit } = partNms(el), rows = (rows0 || []).slice();
  if (m.glass !== 'AIR') for (const nm of wls.slice(0, 4)) rows.push(['n at ' + fmtWl(nm), refIndex(m, nm).toFixed(5)]);
  rows.push(...rangeRows([m], wls), ...absorbRows([m], wls));
  return [rows, (lit ? '' : 'No light reaches it: these are at the bench\u2019s wavelengths. ') + matLabel(m) + (m.table ? ', from its measured table.' : '.')];
}
let readTrace = null;                    // the trace the readouts were last filled in from
export const readoutsTraced = () => { if (readTrace !== lastTrace) updateReadouts(); };
/* a reading's rows while it is worked out in the diffracted field: said first, the figures below it still those of the
   field as it last was, shown faint (a row's third entry), so none is taken for the bench's as it stands */
const LATE_ROW = ['Its light', 'the diffracted field, being worked out\u2026'];
const lateRows = (late, rows) => late ? rows.map(r => [r[0], r[1], true]) : rows;
export const updateReadouts = () => asOne(readoutsNow);
function readoutsNow() {
  readTrace = lastTrace;
  syncTraced();
  const sel = selected();
  if (mainPanel.style.display !== 'none') updateReadoutsIn(mainPanel, sel);
  if (benchBox.style.display !== 'none') updateReadoutsIn(benchBox, null);
  for (const [id, box] of pinBoxes) updateReadoutsIn(box, getEl(id));
}

/* a readout's numbers at a steady width: each decimal to four significant figures, zeros kept */
const steadyNums = t => t.replace(/-?\d+\.\d+(?:e[+-]?\d+)?/g, m => { const x = parseFloat(m); return (x < 0 ? '-' : '') + Math.abs(x).toPrecision(4); });

/* the trace on show is of the bench as it was, the one for the bench as it is still being worked out (a slow bench's, in the
   background: page/workers.js traceLater): what it has no light of is not dark, it is not known yet */
const tracing = () => lastTraceKey !== keyInLook();
/* a reading in words cut to what fits its column: [the short of it, all of it], or null where it fits or is a figure.
   Its first words, up to the reason they are given ('none: L stops the light\u2026' is 'none'); a figure loses only the arm it is for */
export function readShort(v) {
  if (typeof v !== 'string' || v.length < 29) return null;
  const arm = /^([^,]*\d[^,]*), by the (?:arm|stronger arm) /.exec(v), words = arm || /^([^\d:;,(]{2,30}?)(?:[:;,]| \() ?\S/.exec(v);
  return words ? [words[1].trim(), v.trim()] : null;
}
/* a readout's row: its name and its value; a value too long for the column is its short words and a button for the rest
   (its title, and pressed the line under it), and a note runs the width of the panel */
function sayRow(name, value, late, open, keep) {
  const cls = late ? { class: 'rt-late' } : null, cut = name === 'Note' || name === 'The light ends at' ? null : readShort(value);      // (parts' names, in full)
  if (name === 'Note') return [h('dt', null), h('dd', cls, value)];
  if (!cut) return [h('dt', null, name), h('dd', cls, value)];
  const dt = h('dt', { hidden: true }), all = h('dd', { class: 'rt-whole' + (late ? ' rt-late' : ''), hidden: !open }, cut[1]);
  const why = h('button', { type: 'button', class: 'rt-whybtn', title: cut[1], 'aria-label': name + ': ' + cut[1], 'aria-expanded': String(!!open),
    onclick: () => { all.hidden = !all.hidden; why.setAttribute('aria-expanded', String(!all.hidden)); keep(!all.hidden); } }, 'i');
  return [h('dt', null, name), h('dd', cls, h('span', { class: 'rt-said' }, cut[0]), why), dt, all];
}
/* the arm a system's figures follow, in words: the splitters its axis met (arms, engines/trace.js firstOrder) and which way
   it went at each; '' where it met none */
export function armSaid(arms) {
  const by = new Map(); let n = 0;
  for (const a of arms || []) { const e = getEl(a.el); if (!e) continue; if (!by.has(e.name)) by.set(e.name, []); by.get(e.name).push(a.refl ? 'reflects' : 'passes'); n++; }
  if (!n) return '';
  return n > 3 ? ', by the stronger arm at each splitter' : ', by the arm ' + [...by].map(([name, w]) => name + ' ' + w.join(', then ')).join(' and ');
}
/* the Bench panel's figures: the open tab's own, from its first source and what its light did there (engines/trace.js
   tally); a bench worked out as beams counts beams, and rays only where something on it is drawn as rays */
export function benchReadout() {
  const T = lastTrace, tab = project.tab, S = (T.systems || {})[tab], C = (T.tally || {})[tab] || {}, rows = overlapRows();
  // (with nothing on the tab that focuses, there is no focal length to say anything of)
  // (past a splitter they are one arm's: the one the first-order rays took, the stronger, the reflected of two alike)
  const arm = S ? armSaid(S.arms) : '';
  const focuses = project.elements.some(e => onTab(e) && (e.type === 'lens' || e.type === 'mask' || e.type === 'stl' || (e.type === 'mirror' || e.type === 'grating') && e.R));
  if (S && !S.collimated && isFinite(S.efl)) {
    rows.push(['System focal length' + (S.skew ? IN_PLANE : ''), fmtLen(S.efl) + arm]);
    if (S.bfd !== null) { const L = getEl(S.last); rows.push(['Back focal distance' + (L ? ', from ' + L.name : ''), fmtLen(S.bfd) + arm]); }
    if (S.fnum) rows.push(['Working f/number', 'f/' + (+S.fnum.toPrecision(4))]);
    if (S.na) rows.push(['Working NA', (+S.na.toPrecision(4))]);
  } else if (S && S.collimated && focuses) {
    rows.push(['System focal length', 'collimated: the beam leaves parallel' + arm]);
  } else if (!S && focuses && C.axisStop && getEl(C.axisStop)) {
    rows.push(['System focal length', 'none: ' + getEl(C.axisStop).name + ' stops the light along the source\u2019s axis']);
  }
  const rays = (T.rays || []).filter(r => r.bench === tab), beams = lightMode() === 'rays' ? [] : (T.beams || []).filter(b => b.bench === tab && !b.fan);
  const dark = noSource();
  if (dark) return [rows, 'No light: ' + dark + '. Its figures show once a source on it sends some.' + (project.elements.some(e => e.type === 'gain' && onTab(e)) ? ' A laser cavity is found from light sent into it: a weak seed source aimed along the cavity lets it be found.' : '')];
  // light in fibre or on a chip crosses no free space: its figures are its parts' own
  const inFibre = () => T.net && project.elements.some(e => onTab(e) && (e.type === 'fcomp' || e.type === 'pic' || e.type === 'fibre') && [...T.net.out, ...T.net.inn].some(([k, g]) => k.startsWith(pkey(e.id, '')) && netPower(g, T.net.keys) > 0));
  if (!rays.length && !beams.length && tracing()) return [rows, 'The light is still being traced\u2026'];
  if (!S && !rays.length && !beams.length && inFibre()) return [rows, 'This tab\u2019s light is in fibre or on a chip: each part\u2019s panel gives the power at its ports.'];
  if (!S && !rays.length && !beams.length) return [rows, 'No light crosses this tab: its figures show once a source on it sends some.'];
  if (beams.length) rows.push(['Beams from sources', String(beams.filter(b => b.parent === -1).length)], ['Beam segments', String(beams.length)]);
  if (rays.length || !beams.length) rows.push(['Rays from sources', String(C.emitted || 0)], ['Ray segments drawn', String(rays.reduce((a, r) => a + rayLegs(r), 0))]);
  rows.push(['Stopped at the limit', String(C.limited || 0)]);
  if (C.weak) rows.push(['Weak reflections not followed', String(C.weak)]);
  rows.push(['Dropped below the power floor', String(C.dropped || 0)]);
  // (a screen or detector that no light reaches: where it stops on the way)
  const ends = project.elements.some(e => onTab(e) && (e.type === 'screen' || e.type === 'detector' || e.type === 'ccd' || e.type === 'fibre') && unlit(e)) && lightEnds(tab);
  if (ends) rows.push(['The light ends at', ends.replace(/^The light ends at /, '')]);
  const sent = project.elements.reduce((a, e) => a + (e.type === 'source' && onTab(e) ? Math.max(0, sourceMw(e) || 0) : 0), 0);
  // (where drives move the light, their mean, as the screens read it)
  const mean = C.absorbedMw > 0 ? glassTakes(tab) : undefined, took = mean === undefined || mean === null ? C.absorbedMw : mean;
  if (sent > 0 && took > 1e-6 * sent) rows.push(['Absorbed in glass', (+(100 * took / sent).toPrecision(3)) + '%', mean === null]);
  rows.push(...benchRangeRows());
  return [rows, T.truncated ? 'The scene needs more work than one redraw allows, so some rays were cut short. Choose Settings \u203a Draft accuracy, or lower the ray count or the interaction limit.'
    : 'First-order figures come from three thin rays sent in parallel to this tab\u2019s first source, so they describe the system that source sees. ' +
      (S && S.skew && getEl(S.skew) ? 'They are sent in the bench plane: ' + getEl(S.skew).name + (getEl(S.skew).cyl ? ' is a cylinder' : ' is met at an angle') + ', so out of that plane the light focuses at another length. ' : '') +
      (S && S.fnum && S.fan ? 'The f/number and the NA are those of the source\u2019s own spreading light where it comes to its focus. ' : '') +
      'Each reflection, refraction or pass through a screen counts as one interaction. Absorbed in glass is a share of the light emitted.' +
      (beams.length ? ' An unpolarised source sends two beams, its s and p halves.' : '') + (C.weak ? ' Settings \u203a Follow weak reflections traces the ones not followed.' : ''), !T.truncated];       // (true: said only when asked for, updateReadoutsIn)
}
/* the row for a part whose light fell below the power floor on its way, and so reads nothing (engines/dark.js), and the words under it */
const floorRow = el => { const u = underFloor(el);
  return u ? [['Below the power floor', u.mw === null ? 'its light' : fmtMw(u.mw)]] : []; };
const floorNote = el => { const u = underFloor(el);
  return u ? 'The light on its way here falls under ' + u.floor + '% of its source, the power floor, and is not followed further: Settings \u203a Accuracy \u203a Custom\u2026 \u203a Power floor. ' : ''; };
/* the row for a part read by way of a cavity whose light the passes followed do not settle (engines/gauss-cavity.js) */
const cavityRow = el => (cavityShort(el) ? [['Cavity', 'light still going round it when the power floor or the interaction limit stops the trace is left out']] : []);
/* where on the bench a screen's centroid is: along the screen it goes by the screen's own axis, which on one facing back
   along x runs down the bench. (a flat, upright screen's: tipped or rolled, the place along it is not one across the bench) */
function centroidPlace(el, u, up) {
  if (el.R || el.tip || el.roll || !isFinite(u)) return [];
  const [x, y] = toWorld(frame(el), 0, u), mm = v => String(+v.toFixed(4) || 0);
  return [['Centroid on the bench', 'X ' + mm(x) + ', Y ' + mm(y) + ', Z ' + mm(zOf(el) + (up || 0)) + ' mm']];
}
/* the beams through a vapour cell as its readout lists them: an unpolarised source's two halves, one beam in place,
   direction, width and frequency, as the one beam they are, with the intensity of both; each named by its source and,
   where a source's light crosses more than once, by the part it came from (a pump and a probe) */
function cellCrossings(list) {
  const out = [], near = (a, b, r) => Math.abs(a - b) <= r * Math.max(1e-9, Math.abs(a), Math.abs(b)), B = lastTrace.beams || [];
  for (const b of list) {
    const q = out.find(o => o.src === b.src && o.nu === b.nu && near(o.w, b.w, 1e-6) && Math.abs(o.ly - b.ly) < 1e-6 && Math.hypot(o.dir[0] - b.dir[0], o.dir[1] - b.dir[1]) < 1e-9
      && o.one && !!o.pol !== !!(B[b.seg] || {}).pol);
    if (q) { q.I += b.I; q.one = false; continue; }
    let S = B[b.seg];                          // (the stretch that met the cell; the one before it ended on the part it left)
    while (S && B[S.parent] && B[S.parent].endEl === b.id) S = B[S.parent];
    const from = S && B[S.parent] ? getEl(B[S.parent].endEl) : null;
    out.push(Object.assign({}, b, { one: true, pol: (B[b.seg] || {}).pol, from: from ? from.name : '' }));
  }
  const names = new Map(), srcs = new Set(out.map(o => o.src)).size;
  for (const o of out) {
    const s = getEl(o.src) ? getEl(o.src).name : 'Beam', many = out.filter(x => x.src === o.src).length > 1;
    const n = many && o.from ? (srcs > 1 ? s + ' from ' : 'From ') + o.from : s, k = (names.get(n) || 0) + 1;
    names.set(n, k); o.nm = n + (k > 1 ? ' (' + k + ')' : '');
  }
  return out;
}
/* what each row of a readout is, whatever wavelength or frequency its name gives ("EFL at 645 nm"), which a sweep may be
   moving: its name without that number, and which of that name it is. Nor is a focal length another figure for being said to
   be in the bench plane, or a back focal distance for the part it is from, which change as a mirror turns */
const IN_PLANE = ', in the bench plane';
export function rowKeys(rows) {
  const n = new Map();
  return rows.map(([a]) => {
    const k = String(a).replace(IN_PLANE, '').replace(/^(Back focal distance), from .*/, '$1').replace(/\d[\d.]*(?=\s*(?:[npm\u00b5\u03bc]m|[kMGT]?Hz)\b)|^\d[\d.]*(?=:|$)/g, '#'), i = n.get(k) || 0;
    n.set(k, i + 1);
    return k + '|' + i;
  });
}
/* a photodiode's signal to noise, as its reading (or a fibre one's noise) has it: none with the output at its limit */
/* the share of the light at a photodetector that its chip does not catch, a row (engines/fibre-face.js chipMissed); none while the
   reading is a drive's mean, which one moment's share does not go with, or while it is being worked out */
export function missedRow(el, r, late) {
  const q = late || r.steady || r.avg || r.apart ? null : chipMissed(el);
  return q === null ? [] : [[r.pair ? 'Misses its chips' : 'Misses its chip', (q < 1e-3 ? 'under 0.1%' : (+(100 * q).toPrecision(3)) + '%') + ' of the light']];
}
/* a balanced detector's common-mode leak: what of the - diode's photocurrent is left in the difference (core/det-pair.js pairLeak) */
export function leakSaid(el, two, f) {
  const L = pairLeak(el, two), pct = +(100 * L.share).toPrecision(3) + '%';
  if (L.lit === 'both') return f(L.mA) + ' mA of it, ' + pct + ' of \u2212';
  return L.lit === '+' ? 'none: \u2212 is dark' : L.lit === '-' ? 'none: + is dark; \u2212 reads ' + pct + ' low' : 'none';
}
const snrSaid = r => (r.snr !== null ? (+r.snr.toPrecision(4)) + ' dB' : r.sat ? 'none: at its limit' : 'n/a');
export function updateReadoutsIn(container, el) {
  for (const box of container.querySelectorAll('[data-readout]')) fillReadout(box, el);
}
/* what the diffracted field says of the light on a screen or a mirror's face, for the first rows of its Readout and the line
   under its name: { D, old } its figures (old: the last field's, while the bench's own is worked out), or { says } why there are none yet; null where the field has nothing to say here */
export function fieldSays(el) {
  if (lightMode() !== 'field') return null;
  const F = diffractionLater(el, true);
  return F.D ? { D: F.D, old: F.busy } : F.busy ? { says: F.held ? (playing.size ? 'read when the sweep is paused' : 'read when it is let go') : 'being worked out\u2026' } : null;
}
/* a share of the light sent, %: of light that builds up going round a cavity, which can be many times what is sent, as that */
export const lightShare = (el, pct, of, tail = '') => (pct > 100.05 && throughCavity(el) ? (+(pct / 100).toPrecision(4)) + ' times ' + (of || 'the light sent') + ', built up in the cavity' : (+pct.toPrecision(4)) + '%' + (of ? ' of ' + of : tail));
/* a film's or a part mirror's: the beams that meet it from behind, which its figures, of the light on its face, do not have */
export function behindRow(el) {
  const f = frame(el), n = el.type === 'mirror' ? (lastTrace.beams || []).filter(b => b.endEl === el.id && !b.fan && b.dx * f.c + b.dy * f.s > 1e-9).length : 0;
  return n ? [['Beams from behind', n + ', not in the figures here']] : [];
}
const FIELD_W = D => (D.wEdge ? 'Radius (1/e\u00b2)' : 'Beam radius w');
function fieldMain(el, F) {
  const from = ['Read from', 'the diffracted field' + (F.old ? ', as last worked out: a new one is on its way' : '')], D = F.D;
  if (!D) return [from, ['Light', F.says]];
  return [from, ['Power arriving', lightShare(el, 100 * D.power)],
    ...(D.dark ? [['Spot', 'none: the beams cancel']] : D.symmetric ? [[FIELD_W(D), fmtLen(D.wx)]] : [[FIELD_W(D) + ', across', fmtLen(D.wx)], [FIELD_W(D) + ', up', fmtLen(D.wy)]])];
}
/* the same in one line, for the panel's Setup */
export function fieldLine(el, F) {
  const D = F.D;
  if (!D) return 'The field here is ' + F.says;
  const r = v => fmtLen(v);
  return (D.dark ? 'Dark: the beams cancel' : FIELD_W(D) + ' ' + (D.symmetric ? r(D.wx) : r(D.wx) + ' across, ' + r(D.wy) + ' up')) + ' \u00b7 ' + lightShare(el, 100 * D.power, '', ' arriving') + (F.old ? ', as last worked out' : '');
}
/* a screen's or a mirror's figures are in two places: the main ones above the Readout's tabs, the rest on the tab Figures.
   Where the field gives its own, the beams' figures of the same things are left out, and the rest say whose they are */
const MAIN_ROW = /^(Light$|Read from|Power received|Power, all crossings|Spot$|Power without interference|RMS spot|Full width|Width \()/;
const FIELD_HAS = /^(Beam radius w|w with |s : p|Circular|Linear at|Degree of pol|Fringe vis|Interference)/;
function lightParts(kind, el, parts, dark) {
  const F = fieldSays(el), rows = parts[0];
  if (kind === 'main') return [F && !(dark && (F.old || !F.D) && darkLine(el)) ? fieldMain(el, F) : dark ? rows : rows.filter(r => MAIN_ROW.test(r[0])), ''];
  const rest = dark ? [] : rows.filter(r => !MAIN_ROW.test(r[0]) && !(F && FIELD_HAS.test(r[0])));
  if (!rest.length) return [[], F ? 'The field\u2019s other figures are under its plots, on the Diffraction tab.' : ''];
  const note = el.type === 'mirror' ? parts[1].replace(/\bscreen\b/g, 'mirror') : parts[1];
  return F ? [[['Read from', 'the Gaussian beams'], ...rest], 'What the field does not give is read from the beams here; its other figures are under its plots, on the Diffraction tab. ' + note] : [rest, note];
}
/* the bench changed by hand: a line kept for a sweep's sake (below) is not kept for a bench that is no longer that one */
let readRev = 0;
export const rowsAnew = () => { readRev++; };
function fillReadout(box, el) {
  const kind = box.dataset.readout, lit = !!el && (kind === 'main' || kind === 'screen');
  const live = playing.size > 0;
  let parts, lightNow = null;
  // (the light on show is of another light model: nothing is read from it, and none of its rows kept)
  const other = waitsLight(el);
  if (other) parts = [lit && kind === 'screen' ? [] : [['Light', 'being traced\u2026']], ''];        // (said once, above the tabs)
  else if (!el) {
    parts = benchReadout();
  } else if (lit && hooks.figWaits(el)) {
    parts = lightParts(kind, el, [[['Light', 'being worked out\u2026']], ''], true);
  } else if (el.type === 'detector' && hooks.figWaits(el)) {
    parts = [[['Light', 'being worked out\u2026']], ''];
  } else if (lit) {
    const st = screenStats(el), stops = el.absorb || el.type === 'mirror';
    // what its figures are read from, as a detector says it: beams counted as beams, and rays only where rays land
    const mode = lightMode(), beamsIn = mode !== 'rays', rayRow = n => [stops ? 'Rays hitting' : 'Crossings recorded', String(n)];
    // (a lamp has no beam in any light model: its rays are what is read, alone or beside the beams)
    const from = screenReadFrom(st).map(w => 'the ' + w).join(' and ');
    const model = ['Read from', from];
    let rows, lost = null;
    // (nothing arrives: nothing is read from anything)
    if (!st && tracing()) rows = [['Light', 'being traced\u2026']];
    else if (!st) rows = [['Light', el.absorb && missedSide(el) === 'back' ? 'reaches its back, which stops it' : 'none reaches it'], beamsIn ? [stops ? 'Beams arriving' : 'Beams crossing', '0'] : rayRow(0), ...floorRow(el)];
    else if (st.empty) rows = [model, beamsIn ? [stops ? 'Beams arriving' : 'Beams crossing', '0'] : rayRow(0), ...floorRow(el)];
    else {
      rows = [model, ...(el.absorb && missedSide(el) === 'back' ? [['Light on its back', 'some, stopped there']] : []), ...(st.beams ? [[stops ? 'Beams arriving' : 'Beams crossing', String(st.beams)], ...behindRow(el)] : []), ...(!beamsIn || st.rays ? [rayRow(beamsIn ? st.rays : st.count)] : []),
        [stops ? 'Power received' : 'Power, all crossings', fmtMw(st.mw) + ', ' + lightShare(el, st.powerPct, 'what its sources emit') + countedFrom(countedRays(el))],
        ...cavityRow(el), ...(st.beams && beamWasCut(el) ? [['Beam', 'cut on its way; its spread from the cut is in the diffracted field']] : []),
        ...(st.dark ? [['Spot', 'none: the beams cancel'], ['Power without interference', fmtMw(st.incMw)]] : [['Centroid', fmtLen(st.centroid)], ...centroidPlace(el, st.centroid, st.centroidV), ['RMS spot', fmtLen(st.rms) + fewRays(st)], [widthName(st), fmtLen(st.full)]]),
        ['Mean optical path', fmtLen(st.oplMean)]];
      const K = st.stokes;
      if (K.S0 > 0) {
        const s1 = K.S1 / K.S0, s2 = K.S2 / K.S0, s3 = K.S3 / K.S0;
        const dop = Math.hypot(s1, s2, s3);
        const fs = 100 * (1 - s1) / 2;
        rows.push(['s : p', (+fs.toPrecision(3)) + ' : ' + (+(100 - fs).toPrecision(3))]);
        if (Math.abs(s3) > 1e-4) rows.push(['Circular', (+(100 * Math.abs(s3)).toPrecision(3)) + '% ' + (s3 > 0 ? 'right-handed' : 'left-handed')]);
        if (Math.abs(s2) > 1e-4 && Math.abs(s3) < 0.999) rows.push(['Linear at 45\u00b0', (+(100 * s2).toPrecision(3)) + '%']);
        rows.push(['Degree of polarisation', (dop < 1e-6 ? 0 : +(100 * dop).toPrecision(4)) + '%']);
      }
      // (in Rays the power and the spot add the paths as powers, and only the binned profile adds them as fields)
      const ofProfile = beamsIn ? '' : ', of its profile';
      if (st.visibility !== null && st.visibility > 0.01) rows.push(['Fringe visibility' + ofProfile, (+(100 * st.visibility).toPrecision(4)) + '%']);
      if (st.interference !== null && Math.abs(st.interference - 1) > 0.02) {
        rows.push(['Interference' + ofProfile, (100 * st.interference).toFixed(1) + '% of the incoherent sum']);
      }
    }
    if (st && st.beam) {
      const B = st.beam, of = B.strongest ? ', the strongest beam' : '';
      lost = lostAberration(el);
      const spots = lostSpots(el);
      if (spots) rows.push(['Spots of ' + spots, 'only in Rays and the diffracted field']);
      rows.push(B.wy ? ['Beam radius w' + of + ' (in, out of plane)', fmtLen(B.w) + ', ' + fmtLen(B.wy)] : ['Beam radius w' + of, fmtLen(B.w)],
        ['Wavefront radius', fmtLen(B.R)],
        ['Waist', fmtLen(B.w0)], ['Waist at', Math.abs(B.waistDist) < 1e-6 ? 'here' : fmtLen(Math.abs(B.waistDist)) + (B.waistDist > 0 ? ' further on' : ' before it')], ['Rayleigh range', fmtLen(B.zR)]);
      if (lost) rows.splice(rows.findIndex(r => /^Beam radius w/.test(r[0])) + 1, 0, ['w with ' + lost.name + '\u2019s aberration', 'about ' + fmtLen(+(B.w * lost.ratio).toPrecision(2))]);
    }
    // (rays have these and no beam, beams these and no wavefront's spread)
    if (st && !st.empty) {
      if (st.wfRMS != null && isFinite(st.wfRMS)) {
        const waves = d => (+(d / (st.nm * 1e-6)).toPrecision(4)) + ' λ';
        rows.push(['Wavefront P–V', waves(st.wfPV) + '  (' + fmtLen(st.wfPV) + ')'], ['Wavefront RMS', waves(st.wfRMS)]);
      }
      if (st.roundTrip > 0 && throughCavity(el)) rows.push(['Round-trip path', fmtLen(st.roundTrip)], ['Free spectral range', fmtFreq(299792458 / (st.roundTrip / 1000))]);
      if (st.perNm && st.perNm.length > 1) {
        // (every colour, each column in one unit, that of its largest)
        const lit = st.perNm.filter(q => !q.dark), rmsIn = fmtLenAs(Math.max(...lit.map(q => q.rms))), atIn = fmtLenAs(Math.max(...lit.map(q => Math.abs(q.centroid))));
        for (const q of st.perNm) rows.push([q.nm + ' nm', q.dark ? 'dark: its beams cancel' : rmsIn(q.rms) + ' RMS at ' + atIn(q.centroid)]);
        const cs = st.perNm.filter(q => !q.dark).map(q => q.centroid);
        if (cs.length > 1) rows.push(['Colour spread', fmtLen(Math.max(...cs) - Math.min(...cs))]);
      }
    }
    parts = [rows, (!st || st.empty ? floorNote(el) : '') + (st && st.dark ? 'Beams reach this screen, but their fields are equal and opposite all over it and add to nothing: their light leaves by another way. ' : '') + 'Spot statistics are measured along the screen from its centre and weighted by power.' + (st && st.wfRMS != null ? ' Wavefront error is the spread in optical path to the centroid.' : '') +
      (st && st.beams ? ' An unpolarised source\u2019s light arrives as two beams, its s and p halves.' : '') +
      (st && st.mixed ? ' Path figures use the most common wavelength on this screen.' : '') +
      (lost ? ' The Gaussian beam\u2019s radius and waist leave out ' + lost.name + '\u2019s aberration, which matters here; the diffracted field has it.' +
        (lost.focus && Math.abs(lost.focus.at) > 1e-6 && Math.abs(lost.focus.at) < 1e5 ? ' With it the beam is narrowest about ' + fmtLen(+Math.abs(lost.focus.at).toPrecision(2)) + (lost.focus.at < 0 ? ' before' : ' past') + ' this screen, w about ' + fmtLen(+lost.focus.w.toPrecision(2)) + '.' : '') : '')];
    lightNow = { dark: !st || !!st.empty };
  } else if (el.type === 'pic') {
    parts = PIC_UI.readout(el);                                                                   // PIC hook
  } else if (el.type === 'elec') {
    parts = ELEC.readout(el);                                                                  // ELEC hook
  } else if (el.type === 'fcomp') {
    const rows = portRows(el);
    if (el.kind === 'pd') {
      const net = lastTrace.net, M = drivenReading(el), on = M && M.mw !== undefined ? M : null, mw = on ? on.mw : pdNetMw(el), R = pdResp(el), mA = mw * R, V = on ? on.V : mA * 1e-3 * el.gain, of = on && (!on.now || on.avg && !on.moves) ? ', mean' : '';
      const N = pdSignal(el).noise, f = v => v === 0 ? '0' : Math.abs(v) >= 0.01 ? String(+v.toPrecision(4)) : v.toExponential(3);
      // (the light at its ports is with each quick drive at its mean, no reading where drives move it: Optical power has that)
      if (M && !M.pending) for (const r of rows) r[1] = r[1].replace(/, out [^,]*, in .*$/, '');
      if (el.balanced && net && !(M && !M.pending)) { const net = netOnShow(), a = netPower(net.pd.get(el.id), net.keys), b = netPower(net.pd.get(el.id + '~'), net.keys); rows.unshift(['On in +, in \u2212', fmtMw(a) + ', ' + fmtMw(b)]); }
      if (net && net.pending) rows.forEach(r => { r[2] = true; });
      const late = net && net.pending || !!(M && M.pending);
      if (M && M.apart) { /* (said at the top of the panel) */ }
      else if (M && M.refused) rows.unshift(['Drives', 'the light through them is not worked out: ' + M.refused]);
      else rows.unshift(...(late ? [LATE_ROW] : []), ...lateRows(late, [[(el.balanced ? 'Optical power, + less \u2212' : 'Optical power') + of, fmtMw(mw)], ...swingRow(on && !on.now && on.span.mw, fmtMw), ['Responsivity', (+R.toPrecision(3)) + ' A/W' + (el.material === 'custom' ? '' : ', at ' + (+fibrePdNm(el).toFixed(1)) + ' nm')],
        ['Photocurrent' + of, (+mA.toPrecision(4)) + ' mA'],
        ...(el.diode ? (N ? [['Noise', f(Math.sqrt(N.i2) * 1e9) + ' nA rms']] : []) : [['Output' + of, V === null ? 'not worked out: ' + on.why : (+Math.min(V, el.vmax).toPrecision(4)) + ' V' + (V > el.vmax || on && on.sat ? ', at its limit' : '')], ...swingRow(on && !on.now && on.span.V, v => f(v) + ' V'), ...(N ? [['Noise', f(N.V * 1e3) + ' mV rms']] : [])]),
        ...(N && (N.sat || N.snr !== null) ? [['Signal to noise', snrSaid(N)]] : [])]));
    }
    if (el.kind === 'amp') {
      const net = netOnShow(), Pin = net ? netPower(net.inn.get(pkey(el.id, 0)), net.keys) : 0, G = ampGain(el, el.centre), A = ampASE(el);
      rows.unshift(['Gain at ' + el.centre + ' nm', (10 * Math.log10(G)).toFixed(2) + ' dB' + (el.g0 - 10 * Math.log10(G) > 0.05 ? ' (saturated from ' + el.g0 + ' dB)' : '')],
        ['In, total', fmtMw(Pin) + ' (' + (Pin > 0 ? (10 * Math.log10(Pin)).toFixed(1) : '\u2212\u221e') + ' dBm)'],
        ['ASE out, each way', fmtMw(2 * A.perPol * 1e3) + ' over ' + el.bw + ' nm']);
    }
    if (el.kind === 'fbg' && el.model !== 'band') {
      const B = fbgBand(el), nmT = v => v < 0.1 ? (+(v * 1e3).toPrecision(4)) + ' pm' : (+v.toPrecision(4)) + ' nm';
      rows.unshift(['\u03baL', String(+B.kL.toPrecision(4))], ['Peak reflectance', (B.peak > 0.999 ? (100 * B.peak).toFixed(Math.min(12, Math.ceil(-Math.log10(1 - B.peak)))) : String(+(100 * B.peak).toPrecision(4))) + '% at ' + (+B.at.toFixed(3)) + ' nm'],
        ...(B.zeros !== null ? [['Band between first zeros', nmT(B.zeros)]] : []), ['Width at half the peak', nmT(B.fwhm)],
        ['Period \u039b', (+B.period.toFixed(2)) + ' nm'], ['Delay reflected at the peak', (+B.delay.toPrecision(4)) + ' ps']);
    }
    if (el.kind === 'osa' && el.mkr === 'peak') {
      const L = osaLines(el), M = osaPeak(el, L, ...osaSpan(el, L));
      rows.unshift(['Marker, highest peak', M ? M.nm.toFixed(3) + ' nm, ' + M.dbm.toFixed(2) + ' dBm' : 'no light in its span']);
    }
    if (el.kind === 'laser') rows.unshift(['Linewidth', el.coh > 0 ? fmtHz(299792458e3 / el.coh) : 'a single frequency']);
    if (lastTrace.net && lastTrace.net.truncated) rows.push(['Note', 'the light was followed round a very long way: the readings leave out what was left']);
    parts = [rows, 'Powers are for the light leaving each port into its fibre and arriving from it.'];
  } else if (el.type === 'fibre') {
    const r = tipReading(el), nm = benchNms()[0], m = fibreMode(el.core, el.na, nm);
    const rows = el.mm ? [['Core, NA', el.core + ' \u00b5m, ' + el.na + ': accepts ' + (+(Math.asin(Math.min(1, el.na)) / deg).toPrecision(3)) + '\u00b0 half-angle'],
      ['Beam it sends out', 'M\u00b2 ' + (+clamp(Math.PI * el.core / 2e3 * el.na / (nm * 1e-6), 1, 30).toPrecision(3)) + ' at ' + nm + ' nm (a filled core)']] : [['V number at ' + nm + ' nm', (+m.V.toPrecision(3)) + (m.V < 2.405 ? ', single mode' : ', multimode: the fundamental only is shown')]];
    const late = facePending(el);
    if (r) rows.push(...(late ? [LATE_ROW] : []), ...lateRows(late, [['Arriving', (+r.inMw.toPrecision(4)) + ' mW'], ['Coupling efficiency', (100 * r.eff).toPrecision(4) + '%'], ['Into the fibre', (+r.mw.toPrecision(4)) + ' mW']]));
    else rows.push(['Arriving', late ? 'the diffracted field, being worked out\u2026' : lightMode() === 'field' ? 'no light reaches the face' : 'no Gaussian beam reaches the face']);
    const twisted = facesTwisted(el), twistNote = ['Note', 'a higher-order beam arrives twisted (parts at odd angles to each other turned its axes apart): its modes are only roughly placed; read it from the diffracted field'];
    if (twisted) rows.push(twistNote);
    if (portsInUse().has(pkey(el.id, 0))) {
      const P = portPower(el, 0);
      rows.push(...lateRows(lastTrace.net && lastTrace.net.pending, [['Into the fibre network', fmtMw(P.out)], ['Out into free space', fmtMw(P.inn)]]));
    }
    parts = [rows, el.mm ? 'Efficiency is the share of what arrives that lands on the core within the acceptance cone.' : 'Efficiency is what enters the fibre’s mode against what arrives on its face.'];
  } else if (el.mmw && !el.mmw.part) {
    const f = v => v === 0 ? '0' : Math.abs(v) >= 0.01 ? String(+v.toPrecision(4)) : v.toExponential(3), rf = el.mmw;
    const C = el.type === 'detector' ? rfCoupling(el) : null, ghz = el.type === 'source' ? rf.ghz : C && C.beam ? C_NM_GHZ / (C.beam.lam * 1e6) : null;
    const B = ghz ? rfBeam(rf, ghz) : null, M = hornComps(rf.kind), P = hornPattern(rf.kind, rf.a, rf.L, hornLam(el));
    const beamRows = B ? [['Wavelength at ' + fmtGHz(C_NM_GHZ / ghz), fmtLen(B.lam)], ['Fitted Gaussian at the aperture, w', fmtLen(B.wa)],
      ['Waist, w\u2080', fmtLen(B.w0)], ['Waist at', fmtLen(B.dz) + ' behind the aperture'], ['Rayleigh range', fmtLen(B.zR)],
      ['Divergence, 1/e\u00b2 half-angle', (B.theta / deg).toPrecision(3) + '\u00b0'],
      ['Gaussicity', (100 * M.gauss).toPrecision(3) + '%' + (M.comps.length > 1 ? '; ' + M.comps.length + ' modes carry ' + (100 * M.carried).toPrecision(3) + '%' + (M.cross > 1e-4 ? ', ' + (100 * M.cross).toPrecision(2) + '% is cross-polar' : '') : '')],
      ['Directivity', P.dir.toFixed(1) + ' dBi']] : [];
    if (el.type === 'source') {
      // (an upconverter sends what its IF drive makes of it: as the bench is traced)
      const back = rf.tx === 'up' ? ELEC.driveOn(el) : () => {}, mw = el.power, driven = rf.tx === 'up' && ELEC.drivesOf(el).some(d => d.port === 'if'); back();
      parts = [[['Power in the beam', (mw > 0 ? fmtDbm(mw) + ' (' + fmtMw(mw) + ')' : '0 mW') + (rf.tx !== 'up' ? '' : driven ? ', from its IF drive' : ', at its nominal power')], ...beamRows],
        rf.tx === 'up' ? (driven ? 'An upconverter: it sends the power its IF drive has into 50 \u03a9, by the drive\u2019s rms, less its conversion loss.' : 'An upconverter with nothing wired to its IF port: it sends its nominal power.') : 'The field across its aperture, carried as modes of the fitted Gaussian. Directivity is the far field\u2019s on the axis.'];
    } else {
      const r = detectorReading(el);
      const front = r.mixer ? [...r.lines.map(ln => { const src = getEl(ln.id); return ['IF from ' + (src ? src.name : '?'), fmtHz(ln.fif) + ', ' + fmtDbm(ln.mw * Math.pow(10, -rf.cl / 10))]; }),
        ['System temperature', (+r.tsys.toPrecision(4)) + ' K (' + rf.tant + ' K looked into, ' + rf.trx + ' K receiver, ' + (rf.sideband === 'dsb' ? 'DSB: both sidebands\u2019 noise' : 'SSB') + ')'],
        ['Noise floor', r.floor.toFixed(1) + ' dBm/Hz at the input; ' + fmtDbm(r.mds) + ' in the ' + (+rf.ifbw.toPrecision(4)) + ' MHz IF band (noise bandwidth ' + (+(r.bn / 1e6).toPrecision(4)) + ' MHz)'],
        ['Signal to noise', r.snr === null ? 'n/a' : (+r.snr.toPrecision(4)) + ' dB in the IF band']]
        : [['Output', f(r.V) + ' V' + (r.sat ? ', at its limit' : '')], ['Noise', f(r.noiseV * 1e3) + ' mV rms (' + fmtDbm(r.mds) + ' equivalent, over a noise bandwidth of ' + (+(r.bn / 1e6).toPrecision(4)) + ' MHz)'], ['Signal to noise', snrSaid(r)]];
      parts = [[...(C && r.pending ? [LATE_ROW] : []), ...lateRows(C && r.pending, [['Arriving', C ? fmtDbm(C.inMw) : r.pending ? 'the diffracted field, being worked out\u2026' : 'nothing'], ['Taken in', C ? fmtDbm(C.mw) + ', ' + (100 * C.eff).toPrecision(4) + '% of what arrives' : '\u2014'], ...front]), ...beamRows],
        C ? 'Its mode at the frequency arriving' + (rf.pol === 'both' ? ', either polarisation.' : ', the ' + rf.pol + ' polarisation (the cross-polar field across it).') : 'Nothing arrives on its aperture. The beam figures show once something does.'];
    }
  } else if (el.type === 'detector') {
    const r = shownReading(el), isLit = r.pair ? r.pair.some(p => p.mw > 0) : r.mw > 0, nm = benchNms()[0], of = r.steady || r.avg && !r.moves ? ', mean' : '';
    const f = v => v === 0 ? '0' : Math.abs(v) >= 0.01 ? String(+v.toPrecision(4)) : v.toExponential(3);
    const twisted = facesTwisted(el), twistNote = ['Note', 'a higher-order beam arrives twisted (parts at odd angles to each other turned its axes apart): its modes are only roughly placed; read it from the diffracted field'];
    const model = lightMode() === 'field' ? 'the diffracted field' : lightMode() === 'gauss' ? 'the Gaussian beams' : 'the rays';
    // (held by a servo's loop: read where that ends; while it is worked out, where it was last)
    const L = loopReading(el), looped = L && L.pending ? [['Servo\u2019s loop', 'being worked out\u2026']] : [], late = r.pending || looped.length > 0;
    if (r.refused) parts = [[['Not read', r.refused]], 'What a detector reads follows the bench\u2019s light model (Settings \u203a Light).'];
    else parts = [[...(twisted && lightMode() === 'gauss' ? [twistNote] : []), ['Read from', model + (r.pending ? ', being worked out\u2026' : '')],
      ...looped, ...lateRows(late, [...(r.apart ? [] : r.off && !isFinite(r.mw) ? [['Drives', 'the light through them is not worked out: ' + r.off]] : [[(r.pair ? 'Light, + less \u2212' : 'Optical power') + of, r.pending && !isLit ? '\u2014' : fmtMw(r.mw) + countedFrom(countedRays(el))], ...swingRow(r.span && r.span.mw, fmtMw)])]), ...cavityRow(el), ...(isLit || r.pending ? [] : floorRow(el)),
      ...missedRow(el, r, late),
      ...(r.scat ? [['Scattered light', fmtMw(r.scat.mw - r.scat.cross) + ' from a particle' + (Math.abs(r.scat.cross) > 0 ? '; its interference with the beam ' + (r.scat.cross < 0 ? 'takes ' : 'adds ') + fmtMw(Math.abs(r.scat.cross)) : '')]] : []),
      ...lateRows(late, r.qpd ? qpdRows(r.qpd, f) : []),
      ...lateRows(late, r.pair && !(r.off && !isFinite(r.mw)) ? [['Light on +', fmtMw(r.pair[0].mw)], ['Light on \u2212', fmtMw(r.pair[1].mw)]] : []),
      r.mw > 0 && !r.pair ? ['Responsivity', (+(r.mA / r.mw).toPrecision(4)) + ' A/W, for the light arriving'] : ['Responsivity at ' + nm + ' nm', (+responsivity(el, nm).toPrecision(4)) + ' A/W'],
      ...lateRows(late, r.qpd ? [['Noise', f(r.qpd.noiseV * 1e3) + ' mV rms on each output']] : r.off && !isFinite(r.mw) ? [] : [['Photocurrent' + of, r.pending && !isLit ? '\u2014' : f(r.mA) + ' mA'], ...(r.pair ? [['Common-mode leak', leakSaid(el, r.pair, f)]] : []), ...(el.diode ? [['Noise', f(r.noiseI * 1e9) + ' nA rms']] : [['Output' + of, r.pending && !isLit ? '\u2014' : Number.isNaN(r.V) ? 'not worked out: ' + r.off : f(r.V) + ' V' + (r.sat ? ', at its limit' : '')], ...swingRow(r.span && r.span.V, v => f(v) + ' V'),
      ['Noise', f(r.noiseV * 1e3) + ' mV rms']]), ['Signal to noise', snrSaid(r)]])],
      (isLit || r.pending ? '' : floorNote(el)) + 'Sources count at the power set on each, as their drives have it. Noise is over the noise bandwidth, \u03c0/2 times the bandwidth given (its single pole\u2019s 3 dB corner).' + (!L ? '' : L.unsure ? ' The servo\u2019s loop is not worked out to its end: read where its run stopped.' : L.no ? ' The servo\u2019s loop does not hold this light (' + L.no + '): read where it ends.' : ' The servo\u2019s loop is closed: read where it ends.')];
  } else if (el.type === 'aom') {
    const nm = benchNms()[0], lam = nm * 1e-6, Lam = el.v * 1e3 / (el.rf * 1e6);
    parts = [[['Deflection at ' + nm + ' nm', (Math.asin(clamp(lam / Lam, -1, 1)) / deg * 1000).toPrecision(4) + ' mdeg (' + (lam / Lam * 1000).toPrecision(4) + ' mrad)'],
      ['Bragg angle', (Math.asin(clamp(lam / (2 * Lam), -1, 1)) / deg).toPrecision(4) + '\u00b0'], ['Shift of the diffracted order', (el.order < 0 ? '\u2212' : '+') + fmtHz(el.rf * 1e6)]], 'Angles are in air, from the element\u2019s normal.'];
  } else if (el.type === 'eom') {
    // (as its drive has it now, as the light on the bench is)
    const rest = ELEC.driveOn(el), sb = eomSidebands(el); rest();
    const tot = sb.reduce((a, [, c]) => a + c[0] * c[0] + c[1] * c[1], 0);
    const share = c => (100 * (c[0] * c[0] + c[1] * c[1])).toPrecision(4) + '% of the power', pw = q => q[1][0] ** 2 + q[1][1] ** 2;
    // (a quick drive on its input writes sidebands of its own: the nine strongest of all, by their offsets)
    const rows = new Set(sb.map(q => q[0])).size < sb.length
      ? sb.slice().sort((p, q) => pw(q) - pw(p)).slice(0, 9).sort((p, q) => p[2] - q[2]).map(([, c, f]) => [f ? 'Sideband ' + (f > 0 ? '+' : '\u2212') + fmtHz(Math.abs(f)) : 'Carrier', share(c)])
      : sb.filter(([n]) => Math.abs(n) <= 4).map(([n, c]) => [n === 0 ? 'Carrier' : 'Sideband ' + (n > 0 ? '+' : '\u2212') + Math.abs(n) + ' (' + (n > 0 ? '+' : '\u2212') + fmtHz(Math.abs(n) * el.fm * 1e6) + ')', share(c)]);
    // (an amplitude modulator's always, as its drive has it now 0% and now most of it: a row that came and went moved all
    // that is under it)
    if (tot < 0.999 || el.emode === 'amplitude') rows.push(['Lost', tot > 1 - 1e-6 ? '0%' : (100 * (1 - tot)).toPrecision(3) + '%']);
    parts = [rows, el.emode === 'amplitude' ? 'Shares of the power that goes in, at the bias set' + (!ELEC.drivesOf(el).length ? '.' : drivesAtMean(el) ? ' and at its drive\u2019s mean. The light\u2019s own mean over the drive\u2019s cycle is another figure.' : ' and where its drive has it.') : 'Shares of the power that goes in: J\u2099(\u03b2)\u00b2.'];
  } else if (el.type === 'grating') {
    // at each wavelength landing on it (none does: each on the bench, met square on), the first eight
    const came = new Map(), f = frame(el);
    for (const b of lastTrace.beams || []) if (b.endEl === el.id && !came.has(+b.nm.toFixed(2))) came.set(+b.nm.toFixed(2), toLocalDir(f, b.dx, b.dy)[1]);
    const all = (came.size ? [...came] : benchNms().map(nm => [nm, 0])).sort((a, b) => a[0] - b[0]), few = all.slice(0, 8);
    const rows = few.flatMap(([nm, ldy]) => {
      const at = all.length > 1 ? ' at ' + nm + ' nm' : '', lit = Math.asin(clamp(nm * 1e-6 * el.lpmm / 2, -1, 1)) / deg;
      return [...gratingOrders(el, nm, ldy, 1).map(o => ['Order ' + (o.m > 0 ? '+' : '') + o.m + at, fmtFixed(Math.asin(o.ty) / deg, 2) + '°, ' + (100 * o.eff).toPrecision(3) + '%']),
        ['Littrow angle, order 1' + at, lit.toFixed(2) + '°']];
    });
    parts = [rows, (all.length > 1 ? (few.length < all.length ? 'The first ' + few.length + ' of ' + all.length + ' wavelengths, for' : 'For') : 'At ' + all[0][0] + ' nm, for') + ' the light ' + (came.size ? 'arriving' : 'arriving square on') + '. Angles from the grating’s normal.'];
  } else if (el.type === 'stl') {
    const sz = meshSize(el), M = el.mesh, hit = blockedPct(el);
    const base = [['Size (along, across, up)', sz.map(v => fmtLen(v)).join(' \u00d7 ')], ['Triangles', M ? String(M.n) : 'none'], ['From', M && M.file ? M.file : '\u2014']];
    parts = el.material && typeof el.material === 'object' && !el.stock ? glassReadout(el, base)
      : [[...base, ['Stops light', hit > 1e-3 ? 'yes: ' + (+hit.toPrecision(4)) + '% of what the sources that meet it emit' : 'none meets it']], null];
  } else if (el.type === 'prism' || el.type === 'cube') {
    parts = glassReadout(el);
  } else if (el.type === 'crystal') {
    const nm = benchNms()[0], C = CRYSTALS[el.crystal], no = C.o(nm / 1000), ne = C.e(nm / 1000);
    const rows = [['nₒ, nₑ at ' + nm + ' nm', no.toFixed(4) + ', ' + ne.toFixed(4)]];
    if (el.shape === 'displacer') {
      const rho = walkOff(bireMat(el.crystal, 'p', el.axisAngle), nm);
      rows.push(['Walk-off angle', (Math.abs(rho) / deg).toFixed(2) + '°'], ['Beams separated by', fmtLen(el.length * Math.abs(Math.tan(rho)))]);
    }
    if (el.shape === 'wollaston') rows.push(['Divergence, about', (2 * Math.abs(Math.asin((no - ne) * Math.tan(el.wedge * deg))) / deg).toFixed(2) + '°']);
    if (el.shape === 'glan') { const sw = Math.abs(((el.roll || 0) % 180 + 180) % 180 - 90) < 45, sP = (no < ne) !== sw;    // rolled near 90\u00b0: s and p swap
      rows.push(['Passes', (el.roll ? 'nearest ' : '') + (sP ? 's' : 'p') + (no < ne ? ' (ordinary)' : ' (extraordinary)')]); }
    parts = [rows, (el.roll || el.tip ? 'Rays entering the crystal split along its own two polarisations, turned with its ' + (el.roll && el.tip ? 'tip and roll' : el.roll ? 'roll' : 'tip') + ' (rolled 90\u00b0, s and p swap)' : 'Rays entering the crystal split into s and p') + ', each with its own index. Dispersion of ' + C.name + ' from its Sellmeier equations.'];
  } else if (el.type === 'cell') {
    const C = cellInfo(el), rows = [];        // (the vapour's own figures, which follow from its settings alone, are rows among them: ui/parts/cell.js)
    cellCrossings(C.beams).slice(0, 4).forEach(b => {
      const nm = b.nm, at = (b.nu - C.nu0 >= 0 ? '+' : '') + fmtHz(b.nu - C.nu0) + ' from centre: ', tail = (+(b.I / 10).toPrecision(3)) + ' mW/cm\u00b2 at its centre, w ' + fmtLen(b.w);
      if (cellPolar(el)) {
        // each hand of circular light on its own
        const [P, M] = [1, -1].map(q => evalPlan(cellPlanFor(el, b.nu, b.dir, b.src, q, b.sec), b.ly, 0));
        rows.push([nm, at + 'on its axis, ' + (100 * P.amp ** 2).toPrecision(3) + '% of \u03c3+ light through and ' + (100 * M.amp ** 2).toPrecision(3) + '% of \u03c3\u2212, the hands ' + (+((P.ph - M.ph) / deg).toPrecision(3)) + '\u00b0 apart in phase (a linear polarisation turned by half that); ' + tail]);
      } else {
        const R = evalPlan(cellPlanFor(el, b.nu, b.dir, b.src, undefined, b.sec), b.ly, 0);
        // a figure a row, each named for its beam
        rows.push([nm + ': from the line centre', (b.nu - C.nu0 >= 0 ? '+' : '') + fmtHz(b.nu - C.nu0)], [nm + ': through, on its axis', (100 * R.amp ** 2).toPrecision(3) + '%'], [nm + ': optical depth', R.od.toPrecision(3)],
          [nm + ': intensity at its centre', (+(b.I / 10).toPrecision(3)) + ' mW/cm\u00b2'], [nm + ': beam radius w', fmtLen(b.w)]);
      }
    });
    if (!C.beams.length) rows.push(['', 'No Gaussian beam crosses it: the plot shows a weak beam\u2019s transmission.']);
    parts = [rows, ''];
  } else if (el.type === 'filter' || el.type === 'gain') {
    // (with no source, a gain medium's at the centre of its line)
    const none = el.type === 'gain' && !project.elements.some(e => e.type === 'source');
    const rows = (none ? [el.centre] : benchNms()).map(nm => [el.mmw ? fmtGHz(nm) : nm + ' nm', el.type === 'filter' ? pctThrough(100 * filterT(el, nm)) + ' through'
      : '×' + (+gainNow(el, nm).toPrecision(4)) + ' a pass']);
    parts = [rows, el.type === 'filter' ? 'Transmission at each source wavelength.' : none ? 'Power gain at the centre of its line, as there is no source.' : 'Power gain at each source wavelength.'];
  } else if (el.type === 'stop' || el.type === 'block') {
    const pct = blockedPct(el), mode = lightMode(), from = blockedFrom(el), nRays = blockedRays(el);
    parts = [[['Read from', mode === 'field' && !from.includes('rays') ? 'the beams, not the field' : 'the ' + (from.join(' and the ') || (mode === 'rays' ? 'rays' : 'Gaussian beams'))], ['Power stopped', pct === null ? 'no light reaches it' : (+pct.toPrecision(4)) + '% of what its sources emit' + countedFrom(nRays)]],
      'How much of the light from the sources that reach it this part stops.' + (from.includes('rays') ? ' Rays are counted one by one, each an equal share, so a small opening in a wide beam reads coarsely: more rays across the source bring it closer.' : '') + (from.includes('Gaussian beams') && beamWasCut(el) ? ' The beam was cut on its way here: this is of the light the cut left, its shadow carried on with the beam without the spread the cut gives it, which matters most near a focus.' : '') + (mode === 'field' ? ' Light that has spread from an earlier edge lands differently in the diffracted field: a screen behind the stop reads what passes there.' : '')];
  } else if (el.type === 'lens') {
    const { wls, lit } = partNms(el), hit = lit ? wls : [];
    const rows = [];
    // (a flat plate has no focal length to give at each colour)
    if (flatPlate(el)) rows.push(['Focal length', 'none: its faces are flat']);
    else for (const nm of wls.slice(0, 4)) {
      const p = paraxial(el, nm);
      rows.push(['EFL at ' + fmtWl(nm), fmtLen(p.efl)], ['BFL', fmtLen(p.bfl)]);
    }
    rows.push(...rangeRows(el.materials, wls), ...(el.mmw ? [] : absorbRows(el.materials, wls, el.gaps)));
    const unlit = hit.length ? '' : ' No light reaches it: these are at the bench\u2019s wavelengths.';
    const n0 = el.materials.filter(m => m.glass !== 'AIR').map(m => (m.glass === 'custom' ? 'A glass of' : matLabel(m)) + ' n = ' + refIndex(m, wls[0]).toFixed(4)).join('; ');
    const approx = el.materials.some(m => !glassKey(m.glass) && !m.table && m.glass !== 'custom' && m.glass !== 'AIR');
    if (el.mmw) parts = rfLensReadout(el, wls, rows);                       // an RF lens: its loss, its beam, its print
    if (!parts) parts = [rows, (flatPlate(el) ? 'Its glass' : 'Paraxial values') + (el.cyl === 'out' ? ' in the bench plane, where this cylinder has no power' : el.cyl === 'plane' ? ', in the bench plane; out of it this cylinder has none' : '') + '. ' + n0 + ' at ' + fmtWl(wls[0]) + '.' + (approx ? ' Index approximated from the file\u2019s nd and Vd.' : '') +
      (el.source ? ' Imported from ' + el.source + '.' : '') + unlit];
  } else if (el.type === 'mask' && el.grin) {
    parts = grinReadout(el);
    if (!parts) return;
  } else if (el.type === 'mirror' && el.mmw && el.R) {
    parts = rfMirrorReadout(el);
    if (!parts) return;
  } else if (el.type === 'chopper') {
    parts = ELEC.chopperReadout(el);                                                           // ELEC hook
  } else return;
  if (lit && lightNow) parts = lightParts(kind, el, parts, lightNow.dark);
  if (el && !other && el.type !== 'elec' && kind !== 'main') parts = ELEC.moreReadout(el, parts);                // ELEC hook
  // (its field stopped at a source's cap on beam segments: how much of the light is not in the figures)
  const cut = el && !other && !(lit && kind !== 'main') && lightMode() === 'field' && fieldLeftOut(el);
  if (cut) parts = [[...parts[0], ['Left out', leftOutWords(cut) + ': it comes by more beam segments than its field follows']], ...parts.slice(1)];
  // what the bench's light model does not read here says so, first
  const no = el && !other && !(lit && kind !== 'main') && notRead(el);
  if (no && !parts[0].some(r => r[1] === no)) parts = [[['Not read', no], ...parts[0]], ...parts.slice(1)];
  // and while it plays, a line that comes and goes (a reading only shown past a threshold) keeps
  // its place, blank, so the lines below it do not jump; nor does the box shrink and grow
  // (another light model, other rows: none kept from the last one's)
  if (other || box._light !== lightMode() || box._of !== readRev) { box._light = other ? null : lightMode(); box._of = readRev; box._rows = box._w = null; }
  if (live && box._rows) {
    const have = new Set(rowKeys(parts[0])), was = rowKeys(box._rows);
    // (a figure said to be in the bench plane, as it is at most of a sweep's steps, goes on being said so at the others: its name does not come and go)
    const said = new Map(box._rows.map((r, i) => [was[i], r[0]]));
    rowKeys(parts[0]).forEach((k, i) => { const n = said.get(k); if (n && n !== parts[0][i][0] && n.endsWith(IN_PLANE)) parts[0][i] = [n, ...parts[0][i].slice(1)]; });
    box._rows.forEach((r, i) => { if (!have.has(was[i])) parts[0].splice(Math.min(i, parts[0].length), 0, [r[0], '\u2014']); });
  }
  box._rows = live && !other ? parts[0] : null;
  if (!live) box.style.minHeight = '';
  // and every number in it keeps its width: decimals to four figures, trailing zeros kept, and
  // each line padded (on the left, the font being monospaced) to the widest it has been, so the
  // digits change in place rather than the line growing and shrinking under them
  if (live) {
    const W = box._w || (box._w = new Map());
    const keys = rowKeys(parts[0]);
    parts = [parts[0].map(([a, b, late], i) => {
      if (typeof b !== 'string') return [a, b, late];
      const v = steadyNums(b), w = Math.max(W.get(keys[i]) || 0, v.length);
      W.set(keys[i], w);
      return [a, v.padStart(w, '\u2007'), late];
    }), ...parts.slice(1)];
  } else box._w = null;
  const sig = JSON.stringify(parts);
  if (sig === box._sig && box.childNodes.length) return;      // each box its own: no rebuilding every frame
  box._sig = sig;
  if (live) box.style.minHeight = Math.max(box.offsetHeight, parseFloat(box.style.minHeight) || 0) + 'px';
  const open = box._open || (box._open = new Set()), keep = (key, on) => { if (on) open.add(key); else open.delete(key); }, keys = rowKeys(parts[0]);
  box.replaceChildren(h('dl', null, ...parts[0].flatMap(([a, b, late], i) => sayRow(a, b, late, open.has(keys[i]), on => keep(keys[i], on)))),
    parts[2] ? h('details', { class: 'rt-about', open: open.has(''), ontoggle: e => keep('', e.target.open) }, h('summary', null, 'About these figures'), h('p', { class: 'note' }, parts[1])) : parts[1] ? h('p', { class: 'note' }, parts[1]) : '');
}

/* ---------- An RF lens: what it costs the beam, how well the beam fits it, and whether it prints ----------
   At the first RF frequency on the bench: the loss through its centre (absorbed, from the
   material's loss tangent; reflected, at plain faces, from its index), the beam it carries
   (its radius at the lens, from the traced Gaussian beam, the edge taper and the power that
   misses the lens), its size in wavelengths, and for a made-to-order plastic whether it fits the
   printer and its thinnest wall. Past the limits of the Gaussian-beam picture it says so. */
const sagAt = (s, r) => {
  if (!s || s.R === null || s.R === undefined || !isFinite(s.R) || !s.R) return (s && s.a2 ? s.a2 * r * r : 0) + (s && s.A ? s.A.reduce((a, c, j) => a + c * r ** (4 + 2 * j), 0) : 0);
  const c = 1 / s.R, k = s.k || 0, q = 1 - (1 + k) * c * c * r * r;
  const base = q > 0 ? c * r * r / (1 + Math.sqrt(q)) : Math.sign(c) * Math.abs(s.R);
  return base + (s.a2 || 0) * r * r + (s.A || []).reduce((a, cc, j) => a + cc * r ** (4 + 2 * j), 0);
};
export function lensThickness(el) {
  // a zoned lens: as cut, each whole layer taken out where it was thick (core/rf.js lensZones)
  const Z = lensZones(el);
  if (Z) {
    const R = el.diameter / 2; let tMin = Infinity, tMax = -Infinity;
    for (let i = 0; i <= 400; i++) { const t = Z.t(R * i / 400); tMin = Math.min(tMin, t); tMax = Math.max(tMax, t); }
    return { centre: Z.t(0), thinnest: tMin, thickest: tMax, edge: Z.t(R) };
  }
  const S = el.surfaces, T = (el.gaps || []).reduce((a, g) => a + g, 0), R = el.diameter / 2;
  let tMin = Infinity, tMax = -Infinity;
  for (let i = 0; i <= 60; i++) { const r = R * i / 60, t = T + sagAt(S[S.length - 1], r) - sagAt(S[0], r); tMin = Math.min(tMin, t); tMax = Math.max(tMax, t); }
  return { centre: T, thinnest: tMin, thickest: tMax, edge: T + sagAt(S[S.length - 1], R) - sagAt(S[0], R) };
}
/* its volume, mm^3: the thickness at each radius over the disc */
export function lensVolume(el) {
  const S = el.surfaces, T = (el.gaps || []).reduce((a, g) => a + g, 0), R = el.diameter / 2, N = 200, Z = lensZones(el);
  let v = 0;
  if (Z) { for (let i = 0; i < N; i++) { const r = (i + 0.5) * R / N; v += Math.max(0, Z.t(r)) * 2 * Math.PI * r * R / N; } return v; }
  for (let i = 0; i < N; i++) { const r = (i + 0.5) * R / N; v += Math.max(0, T + sagAt(S[S.length - 1], r) - sagAt(S[0], r)) * 2 * Math.PI * r * R / N; }
  return v;
}
function rfLensReadout(el, wls, rows) {
  const nm = wls.find(v => v > 1e5);
  if (!nm) return null;
  const lam = nm * 1e-6, ghz = C_NM_GHZ / nm;
  const mats = el.materials.filter(m => m.glass !== 'AIR'), m0 = mats[0], M = m0 && RF_MAT[m0.glass];
  const geo = lensThickness(el), notes = [], checks = [];
  // the loss through the centre: absorbed in each layer, reflected at each plain face
  let absDb = 0, refl = 1;
  el.materials.forEach((m, i) => { if (m.glass !== 'AIR') absDb += 4.343 * absorbAt(m, nm) * (el.gaps[i] || 0); });
  const nOf = i => i < 0 || i >= el.materials.length ? 1 : refIndex(el.materials[i], nm);
  el.surfaces.forEach((s, i) => {
    const n1 = nOf(i - 1), n2 = nOf(i), coat = s.coat || { mode: 'bare' };
    const R = coat.mode === 'bare' || !coat.mode ? ((n1 - n2) / (n1 + n2)) ** 2 : (coat.R || 0) / 100;
    refl *= 1 - R;
  });
  const reflDb = -10 * Math.log10(Math.max(1e-12, refl));
  rows.push(['Loss through the centre', absDb.toFixed(2) + ' dB absorbed, ' + reflDb.toFixed(2) + ' dB reflected'], ['Across', (el.diameter / lam).toFixed(1) + ' wavelengths']);
  // a radome: a sheet of (nearly) no power the beam passes through: what it passes, square on and at the beam's own angle, its
  // two faces interfering (core/face-pol.js, the sheet as one stack), and the thicknesses that pass everything but its loss
  const efl = paraxial(el, nm).efl;
  let radome = false;
  if (M && mats.length === 1 && el.surfaces.length === 2 && (!isFinite(efl) || Math.abs(efl) > 50 * el.diameter)) {
    const t = el.gaps[0], n = refIndex(m0, nm), alpha = absorbAt(m0, nm);
    const through = ci => {
      const F = faceAmps({ coat: { mode: 'stack', layers: [{ n, d: t * 1e6 }] } }, 1, 1, ci, nm), ct = Math.sqrt(Math.max(1e-9, 1 - (1 - ci * ci) / (n * n)));
      const A = Math.exp(-alpha * t / ct);
      return { s: cabs2(F.ts) * A, p: cabs2(F.tp) * A, A };
    };
    const T0 = through(1), db = v => (-10 * Math.log10(Math.max(1e-12, v))).toFixed(2) + ' dB';
    rows.splice(0, rows.length, ['Radome: through, square on', db(T0.s) + ' (' + (-10 * Math.log10(T0.A)).toFixed(3) + ' dB of it absorbed)']);
    // the beam's own angle at the sheet: the traced beam's event there
    const ev = (lastTrace.beams || []).map(b => b.ev).find(e => e && e.surf && e.surf.el && e.surf.el.id === el.id && e.cth > 0 && e.cth < 0.9999);
    if (ev) { const Ta = through(ev.cth), th = Math.acos(Math.min(1, ev.cth)) / deg; rows.push(['At the beam\u2019s ' + th.toFixed(1) + '\u00b0', db(Ta.s) + ' for s, ' + db(Ta.p) + ' for p']); }
    const half = lam / (2 * n), mNear = Math.max(1, Math.round(t / half));
    rows.push(['Half-wave thickness', fmtLen(half) + ' at ' + fmtGHz(nm) + ': ' + (Math.abs(t / half - mNear) < 0.02 ? 'this sheet is ' + mNear + ' half-wave' + (mNear > 1 ? 's' : '') + ' thick' : 'nearest ' + fmtLen(mNear * half) + ' (' + mNear + ' half-wave' + (mNear > 1 ? 's' : '') + ')')]);
    radome = true;
    notes.push('A radome: a sheet the beam passes through. Its two faces interfere, so what it reflects goes with its thickness over the wavelength in it: a sheet a whole number of half-waves thick (in the plastic, at the beam\u2019s angle) reflects nothing and loses only what it absorbs.');
  }
  // the beam at the lens: the strongest traced beam that leaves its first face
  let best = null;
  for (const b of lastTrace.beams || []) {
    const s = b.ev && b.ev.surf;
    if (!s || !s.el || s.el.id !== el.id || !(b.nm > 1e5) || !(b.qi > 0)) continue;
    if (!best || b.w > best.w) best = b;
  }
  if (best) {
    const B = beamAt(best.qr, best.qi, best.n, best.nm), w = B && B.w, a = el.diameter / 2;
    if (w > 0) {
      const taper = 8.686 * (a / w) ** 2, spill = Math.exp(-2 * (a / w) ** 2);
      rows.push(['Beam radius at the lens', fmtLen(w)], ['Edge taper', taper.toFixed(1) + ' dB'], ['Power past the edge', (100 * spill < 0.01 ? '< 0.01' : (100 * spill).toPrecision(2)) + '%']);
      if (taper < 20) checks.push('The beam is wide for this lens: ' + (100 * spill).toPrecision(2) + '% of its power passes outside it, and its edge diffracts in ways the Gaussian-beam model leaves out. A lens at least four beam radii across (an edge taper of 35 dB) keeps both small.');
    }
  }
  if (el.diameter / lam < 5) checks.push('This lens is only ' + (el.diameter / lam).toFixed(1) + ' wavelengths across: the Gaussian-beam picture is rough at this size.');
  // a made-to-order plastic: whether it can be made
  if (M && M.print) {
    const fits = mountedDia(el.diameter, el.mount) <= PRINTER.maxDia && geo.thickest <= PRINTER.maxHeight, thin = geo.thinnest >= PRINTER.minWall;
    // matched faces, printed as a less dense skin: possible while that density is fine enough for the frequency
    const skins = el.surfaces.map(s => printedMatch(M, s.coat)).filter(Boolean), skinOk = skins.every(k => k.ok);
    if (skins.length) rows.push(['Matched faces', skins.map(k => (+k.fill.toFixed(0)) + '% dense, ' + k.thick.toFixed(2) + ' mm').join('; ') + (skinOk ? ', up to ' + (+Math.min(...skins.map(k => k.ghzMax)).toPrecision(3)) + ' GHz by the design rule' : '')]);
    const skinMax = skins.length ? Math.min(...skins.map(k => k.ghzMax)) : Infinity;
    if (skinOk && ghz > skinMax * 1.0005) checks.push('At ' + fmtGHz(nm) + ' its matched faces are past their highest frequency by the design rule (' + (+skinMax.toPrecision(3)) + ' GHz): the bench takes them as even layers, which past that they are not, and they match less than shown.');
    if (!skinOk) checks.push('A matching layer at ' + (+skins[0].ghz.toPrecision(4)) + ' GHz needs a density of ' + skins.find(k => !k.ok).fill.toFixed(0) + '%, lower than the ' + skins[0].least.toFixed(0) + '% that keeps the printed structure fine against the wavelength there: bare faces, or a lower frequency, can be made.');
    rows.push(['Manufacturable', fits && thin && skinOk ? 'yes' : 'no']);
    if (!fits) checks.push('Too large to make in one piece: up to ' + PRINTER.maxDia + ' mm across' + (el.mount ? ', flange included,' : '') + ' and ' + PRINTER.maxHeight + ' mm thick can be made.');
    if (!thin) checks.push('Its thinnest point, ' + fmtLen(geo.thinnest) + ', is under ' + PRINTER.minWall + ' mm, too thin to make: thicken the lens, or make it a little smaller across.');
    notes.push(M.name + ': typical values, n = ' + M.n + ' and loss tangent ' + M.tand + '. These plastics vary with brand, colour and moisture; measured values replace these in time.');
  }
  const [aRows, aNote] = radome ? [[], ''] : antennaRows(el);
  rows.push(...aRows);
  const text = 'At ' + fmtGHz(nm) + (radome ? '.' : '. Paraxial focal lengths; loss through the centre, on the axis.') + aNote + ' ' + notes.join(' ') + (checks.length ? ' Check: ' + checks.join(' ') : '');
  return [rows, text];
}

/* A curved RF mirror: its focal length, and for an offset section (a paraboloid cut off its axis) where the parent's focus
   lies, so the feed can be put there; what its metal reflects; and, fed, its figures as an antenna (as a lens's) */
function rfMirrorReadout(el) {
  const nm = benchNms().find(v => v > 1e5);
  if (!nm) return null;
  const F = mirrorFocus(el), f = F.f, h = F.h, k = el.k || 0;
  const [fx, fy] = toWorld(frame(el), F.x, F.y), rows = [['Focal length', fmtLen(f) + (k === -1 ? ' (a paraboloid)' : k ? ' (conic ' + k + ')' : ' (a sphere: paraxial)')]];
  if (h) rows.push(['Offset', fmtLen(Math.abs(h)) + ' off the parent axis: the feed sits ' + (2 * Math.atan(Math.abs(h) / (2 * f)) / deg).toFixed(1) + '\u00b0 off the beam it sends out'], ['Focus (feed point)', 'x ' + fx.toFixed(1) + ', y ' + fy.toFixed(1) + ' mm on the bench']);
  else rows.push(['Focus', 'x ' + fx.toFixed(1) + ', y ' + fy.toFixed(1) + ' mm on the bench, in the beam it sends out']);
  if (el.metal) rows.push(['Reflects', (100 * metalR(el.metal, C_NM_GHZ / nm)).toPrecision(4) + '% at ' + fmtGHz(nm)]);
  // as an antenna: for a mirror on its axis (the field leaving an offset section is not yet checked against the closed form, so its figures are withheld)
  const [aRows, aNote] = h ? [[], ' As an antenna: its far field is not yet given for an offset section; the bench\u2019s rays and field through it are exact, the far-field figures await a check against the closed form.'] : antennaRows(el);
  rows.push(...aRows);
  return [rows, 'At ' + fmtGHz(nm) + '.' + (h ? ' An offset reflector: a section of the parent paraboloid cut off its axis, so a feed at the focus sits clear of the beam it sends out, with no blockage.' : '') + aNote.replace(/the lens/g, 'the mirror')];
}

/* An RF lens with the horn that feeds it, as an antenna: from the bench's own diffracted field just
   past the lens (engines/antenna-field.js), worked out in the background and kept until the bench
   changes. Its gain against the horn's alone, its beam far away, where its aperture efficiency goes;
   off the axis, how far it steers and what that costs; and what the plastic's permittivity a few
   percent off does, the bench traced again with it. */
function antennaRows(el) {
  const { A, busy } = antennaLater(el, 'ant');
  if (!A) return [busy ? [['As an antenna', 'working out its far field…']] : [], ''];
  const pct = v => (100 * v).toPrecision(3) + '%', sgn = v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1), s2 = v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2);
  const wait = '…';
  const bw = A.round || A.hpbwY === null || A.hpbw === null || Math.abs(A.hpbw - A.hpbwY) < 0.05
    ? (A.hpbw === null ? 'wider than shown' : A.hpbw.toFixed(2) + '°')
    : A.hpbw.toFixed(2) + '° in the bench plane, ' + A.hpbwY.toFixed(2) + '° across it';
  const rows = [['Gain, horn and lens', A.Gdbi.toFixed(1) + ' dBi' + (A.hornDbi !== null ? ' (' + sgn(A.Gdbi - A.hornDbi) + ' dB on the horn alone, ' + A.hornDbi.toFixed(1) + ' dBi)' : '')],
    ['Beamwidth (3 dB)', bw],
    ['Highest sidelobe', A.lobe === null ? 'none in view' : A.lobe.toFixed(1) + ' dB'],
    ['Aperture efficiency', pct(A.eta.ap) + ' (taper ' + pct(A.eta.taper) + ', phase ' + pct(A.eta.phase) + ')'],
    A.eta.spill !== null ? ['Spillover and lens loss', pct(A.eta.spill) + ' of the horn’s power meets the lens, which passes ' + pct(A.eta.loss) + ' of it']
      : ['Through the lens', pct(A.eta.through) + ' of the horn’s power']];
  // a horn off the axis: the beam steered, and the gain against the horn on the axis as far away
  const off = Math.abs(A.feed) >= 0.2;
  if (off) {
    const R = antennaLater(el, 'ref').A;
    rows.push(['Beam steered', Math.abs(A.beam).toFixed(1) + '° off the axis, the horn ' + Math.abs(A.feed).toFixed(1) + '° (beam deviation ' + (Math.abs(A.beam) / Math.abs(A.feed)).toFixed(2) + ')'],
      ['Scan loss', R ? s2(A.Gdbi - R.G) + ' dB, against the horn on the axis as far away' : wait]);
  }
  // the plastic's permittivity 5% off, the bench traced again each way
  const T = antennaLater(el, 'tol').A;
  if (T) {
    const mm = v => (v === null || !isFinite(v) ? '' : ', focus ' + (v > 0 ? '+' : '−') + Math.abs(v).toFixed(1) + ' mm');
    const lim = v => (v === null || Math.abs(v) > 0.3 ? 'beyond 30%' : (100 * Math.abs(v)).toFixed(1) + '%');
    rows.push(['Permittivity 5% higher', s2(T.up) + ' dB' + mm(T.focusUp)], ['Permittivity 5% lower', s2(T.down) + ' dB' + mm(T.focusDown)],
      ['Gain within 1 dB while', 'the permittivity is up to ' + lim(T.budget[1]) + ' higher and ' + lim(T.budget[0]) + ' lower']);
    for (const r of T.rx) if (r.up !== null && r.down !== null) rows.push([r.name + ', permittivity ±5%', s2(r.up) + ' / ' + s2(r.down) + ' dB received']);
  }
  const note = (A.focus !== null && A.focus < A.farField
    ? ' As an antenna: it brings the beam to a waist ' + fmtLen(A.focus) + ' past it, inside its far field (from about ' + fmtLen(A.farField) + '), so nearer than that it works as a focusing lens and these are its figures far away.'
    : ' As an antenna, far away.') +
    ' From the bench’s diffracted field just past the lens (the horn’s own field, each face’s traced phase, the rim) taken to the far field.' +
    (T ? ' Tolerance: the bench traced again with the plastic’s permittivity 5% higher and lower (the printer’s flow moves it the same way), the horn left where it is.' : '') +
    (busy ? ' Working out the latest…' : '');
  return [rows, note];
}

/* a graded-index lens: the beam it carries, as an RF lens's readout gives it */
function grinReadout(el) {
  // the beam arriving at the disc's first face from outside it (the disc is traced as a slab: inside it the beam is in the plastic)
  let best = null;
  for (const b of lastTrace.beams || []) {
    const s = b.ev && b.ev.surf;
    if (b.endEl !== el.id || !(b.nm > 1e5) || !(b.qi > 0) || b.n > 1.0001 || (s && s.el && s.el.id === el.id)) continue;
    if (!best || b.w > best.w) best = b;
  }
  if (!best) return null;
  const B = beamAt(best.qr + best.len, best.qi, best.n, best.nm), w = B && B.w, a = el.length / 2;
  if (!(w > 0)) return null;
  const taper = 8.686 * (a / w) ** 2, spill = Math.exp(-2 * (a / w) ** 2);
  const [aRows, aNote] = antennaRows(el);
  // above the frequency its least dense part holds to, it is no longer a material to the wave
  const D = grinDesign(normGrin(el.grin), el.length), ghz = C_NM_GHZ / best.nm;
  const over = D.usable && ghz > D.ghzMax * 1.0005 ? ' Check: at ' + fmtGHz(best.nm) + ' it is past its highest frequency by the design rule (' + (+D.ghzMax.toPrecision(3)) + ' GHz: its least dense lines no more than a quarter wave apart in the plastic). The bench takes the printed plastic as an even material, which past that it is not: it scatters, and these figures no longer hold. A lens designed at this frequency raises its least density to suit.' : '';
  return [[['Beam radius at the lens', fmtLen(w)], ['Edge taper', taper.toFixed(1) + ' dB'], ['Power past the edge', (100 * spill < 0.01 ? '< 0.01' : (100 * spill).toPrecision(2)) + '%'], ...aRows],
    'The traced beam at the lens, at ' + fmtGHz(best.nm) + '.' + aNote + over + (taper < 20 ? ' Check: the beam is wide for this lens: ' + (100 * spill).toPrecision(2) + '% of its power passes outside it, and its edge diffracts in ways the Gaussian-beam model leaves out. A lens at least four beam radii across keeps both small.' : '')];
}
