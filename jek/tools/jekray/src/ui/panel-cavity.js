import { updateActivity } from './sweeps.js';
import { TEST_MODE } from '../../../shared/core/runtime.js';
import { clamp } from '../../../shared/core/limits.js';
import { fmtHz, fmtLen, fmtW } from '../core/format.js';
import { allParts, project, selectOne, selectedId, suppressedPart, typeLabel } from '../state/project.js';
import { allSources, getEl, heldOff, holderOf, lightMode, lightOf, setLightMode } from '../state/elements.js';
import { curBench } from '../state/tabs.js';
import { ACC_PRESETS, accSpec, accuracy, normAccCustom, setAccuracy } from '../state/accuracy.js';
import { ACC_CHOICES } from './accuracy.js';
import { lastTrace } from '../engines/trace.js';
import { hooks } from '../core/hooks.js';
import { getCss, inkA, requestRender, selection, setSelection } from './render.js';
import { V3D } from './view3d.js';
import { updateReadouts } from './readouts.js';
import { BENCH_PIN, bindSync, fid, infoDialog, numInput, panel, pinTitle, renderPanel, renderPanelsRound, selectField, setFid, syncPanel } from './panel.js';
import { h } from '../../../shared/ui/dom.js';
import { axisFont, drawAxes, magma, plotArea, plotCsv, plotFrame, plotZoom, updateSyncButtons, zoomControls, zoomRange } from './plots.js';
import { fieldNear, popRadii, popStats, qdht } from '../engines/field.js';
import { cavByMode, cavCold, cavHolds, cavModes, cavNone, cavRunCache, cavSolved, findCavities, laserState } from '../engines/cavity.js';
import { popStats2 } from '../engines/field2d.js';
import { popRunGen } from '../engines/beam-tree.js';
import { changed, partsListMenu } from './actions.js';
import { checkpoint, selectEl } from './tabs.js';
import { scheduleSave } from '../io/autosave.js';
import { cavByTrace, fieldWorker, fwDrop, fwGiveUp, fwRequest } from '../page/workers.js';
import { deg } from '../core/maths.js';
import { sayText } from './say.js';

/* A card with nothing solved yet starts a field run of the bench in the background, in
   slices, and the panels refresh when it is done */
export let cavJob = null;
export function cavityLater() {
  if (TEST_MODE || (cavJob && cavJob.trace === lastTrace)) return;
  // the bench has no cavity any more (another opened, the mirrors moved apart): the one being solved is stopped, not let hold
  // the worker and the bar. (While a sweep plays it goes on: the next step may have the cavity again)
  if (!findCavities().length) { if (cavJob && !hooks.playing()) { const on = !cavJob.done && cavJob.worker; cavJob = null; if (on) fwDrop('cavity'); } return; }
  // a trace whose cavities were solved before (a sweep's step played again): taken as they were, nothing asked
  // (a cavity the worker found nothing to solve in, no light in it, is kept as such: asked again at every step, it held the
  // worker at work for nothing all the time a sweep played)
  const kept = cavByTrace.get(lastTrace);
  if (kept && findCavities().every(c => kept.has(c.id))) { let any = false; for (const [k, v] of kept) if (v.none) { if (!cavNone.has(k) || cavNone.get(k).trace !== lastTrace) { cavNone.set(k, { trace: lastTrace, why: v.none }); any = true; } } else { cavSolved.set(k, v); any = true; } if (any) syncPanel(); return; }
  // while a sweep plays, one being solved is let finish (kept for its step) rather than replaced at every step, which
  // stopped the worker each time and never solved any
  if (hooks.playing() && cavJob && !cavJob.done && cavJob.worker) return;
  if (fieldWorker()) {
    const job = { trace: lastTrace, worker: true };
    cavJob = job;
    // (done: and if the bench moved on meanwhile, asked again for where it is now)
    const asked = findCavities().map(c => c.id);
    fwRequest('cavity', 'cavity').then(o => {
      // (answered, not replaced: what it found for each cavity asked about kept with the trace, the reason for one it did not solve)
      if (o && o.none) { const why = new Map(o.none); if (job.trace === lastTrace) for (const [k, w] of why) cavNone.set(k, { trace: lastTrace, why: w }); const M = cavByTrace.get(job.trace) || new Map(); for (const id of asked) if (!M.has(id)) M.set(id, { none: why.get(id) || 'faint' }); cavByTrace.set(job.trace, M); }
      if (cavJob === job) { job.done = true; hooks.answered(); if (job.trace !== lastTrace) cavityLater(); }
    })
      // (whatever went wrong, the worker is not asked again: solved here, or, that failing too, left)
      .catch(err => { fwGiveUp(err); if (cavJob === job) { cavJob = null; cavityLater(); } });
    return;
  }
  const gen = popRunGen(lastTrace.beams, allSources(), {});
  const job = { trace: lastTrace, gen };
  cavJob = job;
  const step = () => {
    if (cavJob !== job) return;
    if (job.trace !== lastTrace) { cavJob = null; cavityLater(); return; }     // the bench moved on: start again on it
    const until = performance.now() + 30;
    let r; do r = gen.next(); while (!r.done && performance.now() < until);
    if (r.done) { job.done = true; syncPanel(); } else setTimeout(step, 0);
  };
  setTimeout(step, 20);
}
function cavGainRows(c) {
  const L = laserState(c);
  if (!L) return [];
  const g = L.G[0];
  if (!L.above) return [['Laser threshold', 'below: needs a single-pass gain of \u00d7' + (+L.need.toPrecision(4)) + ' in ' + g.e.name + (L.G.length > 1 ? ' (with the others as they are)' : '')]];
  if (!L.sat) return [['Laser threshold', 'above: the round trip gains ' + ((Math.exp(L.lnNet0) - 1) * 100).toPrecision(3) + '%, so it lases; give its gain a saturation intensity to see the power it settles at']];
  const rows = [['Laser', 'lases at ' + (+L.nm.toPrecision(6)) + ' nm, ' + fmtW(L.P) + ' circulating'],
    ['Saturated gain', L.G.map((q, i) => '\u00d7' + (+L.Gsat[i].toPrecision(4)) + ' a pass in ' + q.e.name + ' (small-signal \u00d7' + (+q.g0.toPrecision(4)) + ', mode ' + fmtLen(q.w) + ')').join('; ')],
    ['Threshold', '\u00d7' + (+L.need.toPrecision(4)) + ' a pass: ' + (+(Math.log(g.g0) / Math.log(L.need)).toPrecision(3)) + '\u00d7 above it']];
  for (const o of L.outs) rows.push(['Output through ' + o.e.name, fmtW(o.P) + ' (T ' + (+(100 * o.T).toPrecision(3)) + '%)']);
  if (L.best) rows.push(['Best output coupler', L.best.least ? 'as little transmission on ' + L.best.e.name + ' as you can: up to ' + fmtW(+L.best.P.toPrecision(3)) : 'R ' + (+(100 * L.best.R).toPrecision(3)) + '% on ' + L.best.e.name + ' gives ' + fmtW(L.best.P)]);
  return rows;
}
/* Why a cavity has no steady state, where a run has been and found none: null while it is still to be worked out */
const CAV_NONE = {
  many: 'not worked out: the light here splits into more beams than the field follows, and this loop\u2019s are past them. Fewer wavelengths, or a higher minimum power, may bring it in',
  faint: 'none: too little light gets into the loop to build one up',
};
/* the steady state a card shows: of a cavity that lases, without its gain. What the seed builds up in the gain held a hair
   below threshold says nothing of the laser, whose own light is the Laser row's; the cavity's lines and modes are still its own */
const lasing = c => { const L = c.gained !== 1 ? laserState(c) : null; return !!(L && L.above); };
const cavShown = (c, S) => (lasing(c) ? cavCold(S, c.gained) : S);
const cavNoneOf = (id, S) => { if (S && !S.res) return 'faint'; const N = S ? null : cavNone.get(id); return N && N.trace === lastTrace ? N.why : null; };
/* the modes as the list has them: the tallest line of the scan first (a mode's share of the light let in, built up by its own
   round trips), each line's offset from that one. A copy: the engine's own order, by loss, is what its solves pick by */
function strongestFirst(modes, fsr) {
  const tall = m => m.share / Math.max(1e-300, (1 - m.abs) ** 2), S = modes.slice().sort((a, b) => tall(b) - tall(a));
  return S.map(m => { const f = (m.offset - S[0].offset) / fsr; return { ...m, offset: (f - Math.round(f)) * fsr }; });
}
/* its figures by its own mode on the trace on show, or null: not solved, or the coatings' figures are its own */
export const cavOwn = c => { const S = cavSolved.get(c.id); return S && S.trace === lastTrace ? cavByMode(c, cavCold(S, c.gained)) : null; };
function cavityCard(c) {
  const box = h('div', { class: 'rt-cavity' });
  const head = h('h3');
  const lockSel = selectField('Laser', [['lock', 'Locked to its strongest resonance'], ['built', 'As built (its own frequency and lengths)']],
    () => (project.cavityLock && project.cavityLock[c.id]) || 'lock',
    v => { project.cavityLock = Object.assign({}, project.cavityLock, { [c.id]: v }); cavSolved.delete(c.id); cavRunCache.delete(lastTrace); }, { wide: true });
  const dl = h('div', { class: 'rt-readout' }), cv = h('canvas', { height: '140', style: 'width:100%;display:block' });
  const pseudo = { id: 'cav:' + c.id };
  const note = h('p', { class: 'note', style: 'margin-top:0.4rem' });
  const modesBox = h('div', { class: 'rt-modes' });
  box.append(head, h('div', { class: 'rt-rows' }, lockSel), dl,
    h('div', { style: 'margin-top:0.4rem' }, plotFrame(cv, () => 'cav-scan', () => plotZoom(pseudo, 'scan'), () => drawCavityScan(cv, c, pseudo))),
    zoomControls(cv, () => plotZoom(pseudo, 'scan'), () => drawCavityScan(cv, c, pseudo), () => true), modesBox, note);
  let sig = '', modesFor = null, solvedFor = null, ms = [];
  const refresh = () => {
    // (the cavity as the trace on show has it: a mirror moved is the same loop, with a length and a mode of its own)
    c = findCavities().find(q => q.id === c.id) || c;
    const title = c.name + ': ' + (c.kind === 'linear' ? 'linear, ' : 'ring, ') + c.names.join(' \u2192 ') + (c.kind === 'ring' ? ' \u2192 ' + c.names[0] : '');
    if (head.textContent !== title) sayText(head, title);
    let S = cavSolved.get(c.id);
    if (S && S.trace !== lastTrace) S = null;
    const laser = lasing(c), bare = c.gained !== 1 ? ', without the gain' : '';
    S = cavShown(c, S);
    const P = S && S.res;
    const none = cavNoneOf(c.id, S);
    if (!P && !none) cavityLater();
    // its own modes, from the round trip: once per solve
    if (P !== solvedFor) { solvedFor = P; ms = P ? strongestFirst(cavModes(cavCold(cavSolved.get(c.id), c.gained).res, c.fsr, 12), c.fsr).slice(0, 6) : []; }
    // the figures of its own mode, once it is solved; those of the coatings alone in a row of their own, where the mode loses more
    const own = cavOwn(c), pick = own || { finesse: c.finesse, linewidth: c.linewidth, kept: c.rho0 !== null ? c.rho0 * c.rho0 : null, buildup: c.buildup };
    const SAY = { finesse: v => String(+v.toPrecision(4)), linewidth: fmtHz, kept: v => (100 * v).toPrecision(5) + '%', buildup: v => String(+v.toPrecision(4)) + '\u00d7' }, say = k => (pick[k] === null ? 'n/a' : SAY[k](pick[k]));
    const rows = [
      ['Free spectral range', fmtHz(c.fsr)],
      ['Round-trip optical path', fmtLen(c.Lopt)],
      ['Finesse' + bare, say('finesse')],
      ['Linewidth (FWHM)' + bare, say('linewidth')],
      ['Round-trip power kept' + bare, say('kept')],
      ...(bare && !laser && c.rho !== null ? [['Round-trip power kept, with it', (100 * c.rho * c.rho).toPrecision(5) + '%']] : []),
      ...cavGainRows(c),
      ['Input coupler lets in', c.Tin !== null ? (100 * c.Tin).toPrecision(3) + '%' : 'n/a'],
      ['Build-up on resonance' + bare, say('buildup')],
      ...(own ? [['From the coatings alone', 'finesse ' + SAY.finesse(c.finesse) + ', line ' + fmtHz(c.linewidth) + ', ' + SAY.kept(c.rho0 * c.rho0) + ' kept a round trip' + (c.buildup !== null ? ', build-up ' + SAY.buildup(c.buildup) : '')]] : []),
      ['Stability', c.stability.x === c.stability.y && Math.abs(c.stability.hx - c.stability.hy) < 1e-9 ? c.stability.x + ', m = ' + (+c.stability.hx.toFixed(4))
        : c.stability.turned ? c.stability.x + ' along one axis (m = ' + (+c.stability.hx.toFixed(4)) + '), ' + c.stability.y + ' along the other (m = ' + (+c.stability.hy.toFixed(4)) + '); its axes turned out of the plane'
        : c.stability.x + ' in the plane, ' + c.stability.y + ' out of it'],
    ];
    {
      // one line for a waist the two planes share, two where they differ
      const [pa, pb] = c.mode.waists.some(wv => wv.plane === 'a') ? ['a', 'b'] : ['x', 'y'];
      const wx = c.mode.waists.filter(wv => wv.plane === pa), wy = c.mode.waists.filter(wv => wv.plane === pb);
      const where = wv => wv.at < 1e-6 ? 'on ' + wv.after : fmtLen(wv.at) + ' past ' + wv.after;
      const alike = wx.length === wy.length && wx.every((a, i) => Math.abs(a.w0 - wy[i].w0) < 1e-6 * a.w0 && Math.abs(a.at - wy[i].at) < 1e-6);
      if (alike) for (const wv of wx) rows.push(['Waist', fmtLen(wv.w0) + ', ' + where(wv)]);
      else for (const wv of c.mode.waists) rows.push(['Waist ' + ({ x: 'in the plane', y: 'out of it', a: 'along one axis', b: 'along the other' })[wv.plane], fmtLen(wv.w0) + ', ' + where(wv)]);
    }
    for (const a of c.mode.along) rows.push(['Mode on ' + a.name, fmtLen(a.wx) + (Math.abs(a.wx - a.wy) > 1e-6 * a.wx ? ' \u00d7 ' + fmtLen(a.wy) + (a.Q && Math.abs(Math.sin(2 * a.angle)) > 1e-6 ? ', turned ' + (a.angle / deg).toFixed(1) + '\u00b0' : '') : '')]);
    if (c.gouy.x !== null) rows.push(['Round-trip Gouy phase', (c.gouy.x * 180 / Math.PI).toFixed(2) + '\u00b0' + (c.gouy.y !== null && Math.abs(c.gouy.y - c.gouy.x) > 1e-9 ? ', ' + (c.gouy.y * 180 / Math.PI).toFixed(2) + '\u00b0' : '')]);
    if (c.tms.x !== null) rows.push(['Transverse mode spacing', fmtHz(c.tms.x) + (c.tms.y !== null && Math.abs(c.tms.y - c.tms.x) > 1 ? ', ' + fmtHz(c.tms.y) : '')]);
    if (c.match) rows.push(['Mode matching', (100 * c.match.total).toPrecision(4) + '%']);
    // how far the axis walks, at the first mirror, for a µrad on each mirror's knobs (mm per rad is µm per mrad)
    if (c.sens && c.sens.length && c.stability.x === 'stable' && c.stability.y === 'stable') for (const q of c.sens)
      rows.push([q.name + ' turned, tipped 1 µrad: axis at ' + c.names[0] + ' moves', (q.turn * 1e-3).toPrecision(3) + ', ' + (q.tip * 1e-3).toPrecision(3) + ' µm']);
    if (c.axis && c.axis.miss > 1e-9) {
      // across the beam, and, where a part is tipped out of the plane, up it too
      const up = Math.abs(c.axis.v || 0) > 1e-9 || Math.abs(c.axis.tv || 0) > 1e-12, n = c.segs && c.segs[0] ? c.segs[0].n : 1;
      if (!up) rows.push(['Cavity axis from the input beam', fmtLen(Math.abs(c.axis.h)) + ', ' + (1e3 * Math.abs(c.axis.t)).toPrecision(3) + ' mrad']);
      else {
        const parts = []; if (Math.abs(c.axis.h) > 1e-6) parts.push(fmtLen(Math.abs(c.axis.h)) + ' across'); if (Math.abs(c.axis.v) > 1e-6) parts.push(fmtLen(Math.abs(c.axis.v)) + (c.axis.v >= 0 ? ' up' : ' down'));
        rows.push(['Cavity axis from the input beam', (parts.join(', ') || '0 mm') + ', ' + (1e3 * Math.hypot(c.axis.t, c.axis.tv) / n).toPrecision(3) + ' mrad']);
      }
    }
    if (P) {
      const off = -P.dLock * c.fsr / (2 * Math.PI), src = getEl(c.segs[0].src);
      // both halves of unpolarised light, every mode of a beam of M^2 above 1, and over the laser's line when it has one
      const Hd = cavHolds(S, c.Lg || c.Lopt, src), circ0 = Hd.centre, circ = Hd.circ;
      if (!laser) rows.push(['Circulating (\u00d7 the source)', String(+circ.toPrecision(4)) + (S.mode === 'lock' ? ', locked' : ', as built') + (circ !== circ0 ? ', over the laser\u2019s line' : '')]);
      if (!laser && circ !== circ0) rows.push(['At the line\u2019s centre', String(+circ0.toPrecision(4))]);
      if (Hd.modes > 1) rows.push(['Beam modes summed (M\u00b2)', String(Hd.modes)]);
      rows.push(['Built up from what gets in' + (laser ? bare : ''), String(+Hd.gain.toPrecision(4)) + '\u00d7']);
      rows.push(['As built, off resonance by', fmtHz(Math.abs(off))]);
    } else rows.push(['Steady state', none ? CAV_NONE[none] : 'working it out\u2026']);
    const s2 = JSON.stringify(rows);
    if (s2 !== sig) { sig = s2; dl.replaceChildren(h('dl', null, ...rows.flatMap(([a, b]) => [h('dt', null, a), h('dd', null, b)]))); }
    drawCavityScan(cv, c, pseudo);
    // (the modes of the bench as it was are not this cavity's: gone until its own are worked out)
    if (!P && modesFor) { modesFor = null; modesBox.replaceChildren(); }
    if (P && modesFor !== P) {
      modesFor = P;
      modesBox.replaceChildren(h('h4', null, 'Modes of the cavity' + bare));
      if (!ms.length) modesBox.append(h('p', { class: 'note' }, 'None settled yet.'));
      for (const md of ms) {
        const th = h('canvas');
        modesBox.append(h('div', { class: 'rt-mode' }, th, h('div', null,
          h('div', null, md.loss >= 0 ? 'Loses ' + (100 * md.loss).toPrecision(4) + '% a round trip' : 'Gains ' + (-100 * md.loss).toPrecision(4) + '% a round trip, so it lases'),
          h('div', null, md === ms[0] ? 'The strongest line' : (md.offset > 0 ? '+' : '\u2212') + fmtHz(Math.abs(md.offset)) + ' from it'),
          h('div', { class: 'note' }, 'Overlaps ' + (100 * md.share).toPrecision(3) + '% of the light let in'))));
        drawModeThumb(th, md.field);
      }
      // (lossy modes are not square to one another: each share is its own overlap, not a part of one whole)
      if (ms.reduce((a, md) => a + md.share, 0) > 1.0005) modesBox.append(h('p', { class: 'note' }, 'With losses at the edges the modes overlap one another, so these can add to more than 100%.'));
    }
    sayText(note, 'Found from the light\u2019s own path: the run of surfaces that repeats. Its mode is the Gaussian its round trip reproduces, in the bench plane and out of it; the field inside is the sum of every round trip, solved at once, so the screens outside see what a real cavity sends them (the reflected light cancelling on resonance, the transmitted light built up). The plot is the circulating power against the laser\u2019s frequency over one free spectral range: the tall peaks are its fundamental mode, the small ones the higher modes a mismatched or misaligned input also excites. Scroll on it to zoom in on a line. The modes are the cavity\u2019s own, found from its round trip as Fox and Li found them: each with its loss per round trip (mirrors, and whatever its edges cut away) and its frequency from the strongest line, for those the input excites.');
  };
  bindSync(cv, refresh);
  return box;
}
/* A small picture of a mode's intensity across the beam: the round engine's profile turned
   round its axis, or the 2D field itself */
function drawModeThumb(cv, F) {
  const n = 56, dpr = window.devicePixelRatio || 1;
  cv.width = n * dpr; cv.height = n * dpr; cv.style.width = n + 'px'; cv.style.height = n + 'px';
  const g = cv.getContext('2d'), img = g.createImageData(n, n);
  let I = null, half = 1;
  if (F.ax) {
    const st = popStats2(F); half = 2.5 * Math.max(st.wx, st.wy) || F.N / 2 * F.ax.d;
    I = (x, y) => { const a = fieldNear(F, x, y); let v = a[0] * a[0] + a[1] * a[1]; if (F.re2) { const b = fieldNear(F, x, y, F.re2, F.im2); v += b[0] * b[0] + b[1] * b[1]; } return v; };
  } else {
    const r = popRadii(qdht(F.re.length), F.R), st = popStats(F); half = 2.5 * st.w || F.R;
    I = (x, y) => { const q = Math.hypot(x, y); if (q >= r[r.length - 1]) return 0; let lo = 0, hi = r.length - 1; if (q <= r[0]) return F.re[0] ** 2 + F.im[0] ** 2; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (r[m] <= q) lo = m; else hi = m; } const t = (q - r[lo]) / (r[hi] - r[lo]), re = F.re[lo] + (F.re[hi] - F.re[lo]) * t, im = F.im[lo] + (F.im[hi] - F.im[lo]) * t; return re * re + im * im; };
  }
  const vals = new Float64Array(n * n); let pk = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const v = I(((i + 0.5) / n * 2 - 1) * half, (1 - (j + 0.5) / n * 2) * half); vals[j * n + i] = v; if (v > pk) pk = v; }
  for (let o = 0; o < n * n; o++) { const [r2, g2, b2] = magma(pk > 0 ? vals[o] / pk : 0); img.data[4 * o] = r2; img.data[4 * o + 1] = g2; img.data[4 * o + 2] = b2; img.data[4 * o + 3] = 255; }
  const off = document.createElement('canvas'); off.width = n; off.height = n; off.getContext('2d').putImageData(img, 0, 0);
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(off, 0, 0, n, n);
}
function drawCavityScan(cv, c, pseudo) {
  const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 280, hgt = 140;
  cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr); cv.style.height = hgt + 'px';
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, hgt);
  cv._full = null; cv._csv = null;
  updateSyncButtons();
  const S0 = cavSolved.get(c.id), S = S0 && S0.trace === lastTrace ? cavShown(c, S0) : null, P = S && S.res;
  g.fillStyle = getCss('--jek-ink-soft'); g.font = axisFont();
  if (!P) { g.fillText(cavNoneOf(c.id, S) ? 'no steady state to scan' : 'working out the steady state…', 4, 14); return; }
  const Z = plotZoom(pseudo, 'scan');
  // across: the laser's detuning over one free spectral range; up: the circulating power, as
  // a share of its peak (a log scale shows the small higher-mode lines)
  const [xa, xb] = zoomRange(Z, 'x', -0.5, 0.5), [ya, yb] = zoomRange(Z, 'y', 0, 1);
  const src0 = getEl(c.segs[0].src), broad = !!(src0 && src0.coh > 0);
  const sx = { kind: 'hz', title: 'detuning' }, sy = { kind: 'plain', title: 'of the peak (dashed: as built, solid: locked' + (broad ? '; faint: the line\u2019s centre alone)' : ')') };
  const A = plotArea(g, w, hgt, [ya, yb], sy);
  cv._area = A; cv._full = { x: [-0.5 * c.fsr, 0.5 * c.fsr], y: [0, 1] };
  const n = Math.max(400, Math.round(A.w * 2));
  // every mode of a beam of M^2 above 1 adds its power; a laser with a line of its own
  // builds up the average over it (solid), the line's centre alone shown faint
  const Hd = cavHolds(S, c.Lg || c.Lopt, getEl(c.segs[0].src)), pk = Hd.locked;
  const curve = (fn, style, lw) => {
    g.strokeStyle = style; g.lineWidth = lw; g.beginPath();
    for (let i = 0; i <= n; i++) {
      const f = xa + (xb - xa) * i / n, d = -2 * Math.PI * f, v = fn(d) / pk;
      const X = A.l + (f - xa) / (xb - xa) * A.w, Y = A.t + A.h - (v - ya) / ((yb - ya) || 1) * A.h;
      i ? g.lineTo(X, Y) : g.moveTo(X, Y);
    }
    g.stroke();
  };
  g.save(); g.beginPath(); g.rect(A.l, A.t - 2, A.w + 2, A.h + 4); g.clip();
  const centre = Hd.centreAt, avgd = Hd.lineAt;
  plotCsv(cv, 'cavity scan', ['detuning_Hz', 'circulating_of_peak', ...(Hd.broad ? ['over_the_line'] : [])], () => {
    const r = [];
    for (let i = 0; i <= 1000; i++) { const f = -0.5 + i / 1000, d = -2 * Math.PI * f; r.push([f * c.fsr, centre(d) / pk, ...(Hd.broad ? [avgd(d) / pk] : [])]); }
    return r;
  });
  if (Hd.broad) {
    curve(centre, 'rgba(90,180,200,0.35)', 1);
    curve(avgd, getCss('--jek-cyan'), 1.6);
  } else curve(centre, getCss('--jek-cyan'), 1.3);
  // where the laser is as built (0) and where the lock puts it
  const mark = (f, dash) => { const X = A.l + (f - xa) / (xb - xa) * A.w; g.strokeStyle = inkA(0.35); g.setLineDash(dash); g.beginPath(); g.moveTo(X, A.t); g.lineTo(X, A.t + A.h); g.stroke(); g.setLineDash([]); };
  mark(0, [3, 3]);
  let fl = -P.dLock / (2 * Math.PI); fl -= Math.round(fl); mark(fl, []);
  g.restore();
  drawAxes(g, A, [xa * c.fsr, xb * c.fsr], [ya, yb], sx, sy);
  updateSyncButtons();
}

export let benchTab = 'bench';
// the Bench panel's list: the bench whose parts it shows, and the bench on show when it was chosen
let listTab = null, listShown = null;
// the cavity whose tab was up when a change to the bench undid it: its tab comes back with it
let cavLost = '';
const cavIds = cavs => cavs.map(c => c.id).join('\n');
export function setBenchTab(v) { return (benchTab = v); }
/* the Bench panel's list, by kind: free-space parts, the fibre network, circuits, chips, objects brought in, drawings */
const LIST_KINDS = [['free', 'Free space'], ['fibre', 'Fibre'], ['elec', 'Circuits'], ['pic', 'Photonic'], ['stl', 'Objects'], ['draw', 'Drawings']];
const listKind = el => el.type === 'fcomp' ? 'fibre' : el.type === 'elec' || el.type === 'pic' || el.type === 'stl' || el.type === 'draw' ? el.type : 'free';
const EYE_OPEN = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>';
const EYE_SHUT = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M2 10s3.6 5 10 5 10-5 10-5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 13.2 3.4 15.6M9.2 14.7l-.8 2.7M14.8 14.7l.8 2.7M19 13.2l1.6 2.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
export function renderOverview() {
  const title = h('h2', null, h('span', { style: 'flex:1' }, 'Bench'));
  pinTitle(title, BENCH_PIN, () => { selectOne(null); renderPanel(); requestRender(); });
  panel.append(title);
  // a bench with a cavity gets a Cavity tab, boxed in orange so it is plain there is one
  const cavs = project.elements.length ? findCavities() : [];
  if (cavLost && benchTab === 'bench' && cavs.some(c => c.id === cavLost)) benchTab = 'cavity';
  if (cavs.length) cavLost = '';
  else benchTab = 'bench';
  // a cavity made or undone by a change to the bench, with the panel out: the tab and the cards follow it (not while
  // something in the panel is being typed in or dragged, nor is another panel drawn again while it is: renderPanelsRound)
  const ids = cavIds(cavs), at = panel; let asked = false;
  bindSync(title, () => {
    if (asked || cavIds(project.elements.length ? findCavities() : []) === ids) return;
    const a = document.activeElement; if (a && a.tagName === 'INPUT' && a.type !== 'checkbox' && at.contains(a)) return;
    asked = true; if (benchTab === 'cavity' && cavs.length) cavLost = cavs[0].id;
    queueMicrotask(() => { if (title.isConnected) renderPanelsRound(); });
  });
  if (cavs.length) {
    const tabs = h('div', { class: 'rt-tabs' });
    for (const [key, label] of [['bench', 'Bench'], ['cavity', cavs.length > 1 ? 'Cavities (' + cavs.length + ')' : 'Cavity']])
      tabs.append(h('button', { class: 'rt-tab' + (key === 'cavity' ? ' cav' : '') + (benchTab === key ? ' on' : ''), type: 'button',
        onclick: () => { benchTab = key; cavLost = ''; renderPanel(); } }, label));
    panel.append(tabs);
    if (benchTab === 'cavity') { for (const c of cavs) panel.append(cavityCard(c)); return; }
  }
  const every = allParts();                    // the suppressed parts too, struck through, to be chosen and unsuppressed
  if (every.length) {
    const list = h('ul', { class: 'rt-plist' });
    const col = { source: null, lens: '#73b9ca', cube: '#73b9ca', prism: '#73b9ca', mirror: '#b9c2c9',
      screen: '#ffb347', stop: '#9aa4ab', waveplate: '#73b9ca', polariser: '#b79bff', mask: '#d8b35a',
      grating: '#c9a6ff', crystal: '#b79bff', fibre: '#e86fa6', detector: '#7ee0a1', ccd: '#4a5a86', faraday: '#ff9f6b', isolator: '#ff9f6b',
      filter: '#9aa4ab', gain: '#ff6a3d', cell: '#c79bff', nlc: '#78c8a0', link: '#7fdcff', fcomp: '#e86fa6', elec: '#f2c14e', aom: '#9ad0ff', eom: '#c6a8ff' };
    // (kept up with the part: a source's colour changes with its wavelength and as one is picked)
    const swatch = el => {
      const s = h('span', { class: 'swatch' }); let was = null;
      bindSync(s, () => { const c = col[el.type] || (el.type === 'draw' ? (el.stroke !== 'none' ? el.stroke : el.fill !== 'none' ? el.fill : '#9aa4ab') : el.colour); if (c !== was) s.style.background = was = c; });
      return s;
    };
    const named = el => { const s = h('span', { class: 'nm' }); bindSync(s, () => { if (s.textContent !== el.name) sayText(s, el.name); }); return s; };
    // with several benches, a tab for each (the one on show first, and chosen when it changes): the parts of the one chosen
    const multi = project.benches.length > 1;
    if (listShown !== curBench().id) { listShown = curBench().id; listTab = curBench().id; }
    if (!project.benches.some(b => b.id === listTab)) listTab = curBench().id;
    if (multi) panel.append(h('div', { class: 'rt-tabs rt-listtabs', role: 'tablist', 'aria-label': 'Parts on each bench' },
      ...[curBench(), ...project.benches.filter(b2 => b2 !== curBench())].map(b => h('button', { class: 'rt-tab' + (b.id === listTab ? ' on' : ''), type: 'button', role: 'tab', 'aria-selected': String(b.id === listTab),
        title: b === curBench() ? 'The parts on this bench (on show)' : 'The parts on the bench ' + b.name, onclick: () => { listTab = b.id; renderPanel(); } },
        b.name + ' (' + every.filter(e => e.bench === b.id).length + ')'))));
    // as a CAD feature list: a heading for each kind of part with its count, a row each, one line, its kind small at the
    // end; the eye only on hover (or while hidden); the selected parts marked
    const holds = el => (el.suppressed ? heldOff(el) : holderOf(el));
    const chosen = new Set(selection().map(e => e.id));
    if (suppressedPart(selectedId)) chosen.add(selectedId);
    for (const b of project.benches.filter(b2 => !multi || b2.id === listTab)) {
      const mine = every.filter(e => e.bench === b.id);
      // the groups on it, by number where there are several (a part and its holder are one part, not a group here)
      const groups = [...new Set(mine.filter(e => e.group && !holds(e)).map(e => e.group))];
      if (multi && !mine.length) list.append(h('li', { class: 'tabhead' }, 'No parts on ' + b.name + ' yet'));
      for (const [key, title] of LIST_KINDS) {
        const of = mine.filter(e => listKind(e) === key && !(e.type === 'stl' && e.group && holds(e)));   // (a holder's bodies are part of their optic's row)
        if (!of.length) continue;
        list.append(h('li', { class: 'rt-plhead' }, title + ' (' + of.length + ')'));
        for (const el of of) {
          // the eye: shown or hidden on the bench, 2D and 3D, for a part drawn in 3D; hidden, the light still meets it
          const eye = V3D.free(el) && !el.suppressed ? h('button', { type: 'button', class: 'rt-eye' + (el.hide3d ? ' off' : ''), 'aria-pressed': String(!el.hide3d),
            title: el.hide3d ? 'Hidden on the bench, in 2D and 3D (the light still meets it): show it' : 'Hide it on the bench, in 2D and 3D (the light still meets it)',
            'aria-label': (el.hide3d ? 'Show ' : 'Hide ') + el.name + ' on the bench',
            onclick: () => { checkpoint(); if (el.hide3d) delete el.hide3d; else el.hide3d = true; changed(true); } }) : null;
          if (eye) eye.innerHTML = el.hide3d ? EYE_SHUT : EYE_OPEN;
          const kind = typeLabel(el) + (el.group ? holds(el) ? ', in its holder' : groups.length > 1 ? ', group ' + (groups.indexOf(el.group) + 1) : ', grouped' : '');
          const mates = el.group && !holds(el) ? mine.filter(e => e !== el && e.group === el.group).map(e => e.name) : [];
          // suppressed: struck through, its menu's Unsuppress bringing it back (the bench's menu for the rest)
          list.append(h('li', { class: 'rt-plrow' + (chosen.has(el.id) ? ' on' : '') + (el.hide3d ? ' hid' : '') + (el.suppressed ? ' sup' : ''),
            oncontextmenu: ev => { ev.preventDefault(); partsListMenu(ev.clientX, ev.clientY, el); } },
            h('button', { type: 'button', class: 'rt-plname', title: el.name + ' (' + kind + ')' + (el.suppressed ? ', suppressed: right-click to unsuppress' : '') + (mates.length ? '. Grouped with ' + mates.join(', ') + ': picked and moved as one (Ctrl+Shift+G ungroups them)' : ''), // (Shift or Ctrl with the click: added to those chosen, or taken from them, as on the bench)
              onclick: ev => { const S0 = selection(); if ((ev.shiftKey || ev.ctrlKey || ev.metaKey) && S0.length && !el.suppressed && S0.every(x => x.bench === el.bench)) { setSelection(S0.some(x => x.id === el.id) ? S0.filter(x => x.id !== el.id) : S0.concat([el])); renderPanel(); requestRender(); } else { const H = holderOf(el); if (H) setSelection([el, ...H.bodies]); else selectEl(el); } } },
              swatch(el),
              named(el), h('span', { class: 't' }, kind)), ...(eye ? [eye] : [])));
        }
      }
    }
    panel.append(list);
  } else {
    panel.append(h('p', null, 'The bench is empty. Add a source and a few elements from the toolbar, or import a lens from a .zmx file.'));
  }


  // (the bench's sweeps are listed, edited and run in the Sweeps panel under the bench: ui/sweeps-window.js)

  // (its settings, snapping, hardware, the rays' limits and how the light is drawn, are a window of their own:
  // Settings › Bench settings…, showBenchSettings)
  panel.append(h('div', { class: 'rt-readout', 'data-readout': 'bench' }));

  updateReadouts();
}

/* Settings › Bench settings…: what is set once for a bench. Snapping, the hardware its
   stock holders stand on, how far each ray is followed, and how the light is drawn for every source alike. The four
   Light ticks are in the Settings menu too (lightMenuShown). Kept with the bench. */
export function showBenchSettings() {
  const nodes = [];
  const limId = 'rtf' + (setFid(fid + 1));
  const lim = numInput(limId, () => project.maxBounces, v => { project.maxBounces = Math.round(clamp(v, 1, 100000)); });
  const floorId = 'rtf' + (setFid(fid + 1));
  // (a floor typed in is the bench's own, kept whatever its accuracy)
  const floor = numInput(floorId, () => project.minPower, v => { if (!(v > 0)) return 'Must be over 0'; project.minPower = clamp(v, 1e-6, 50); project.floorSet = true; });
  // how finely the light is worked out, one choice for the bench: its parts' rays and grids, its power floor and the
  // samples the engines take (state/accuracy.js)
  nodes.push(h('div', { class: 'rt-rows', style: 'margin-top:0.5rem' },
    selectField('Accuracy', ACC_CHOICES, () => accuracy(), v => { setAccuracy(v); lightMenuShown(); if (v === 'custom') setTimeout(showAccCustom); }, { wide: true,
      title: 'How finely the light is worked out: Draft half the rays and samples (a field grid of 128, a 1% power floor), Normal as always (256, 0.1%), Fine twice (512, 0.01%). A count set by hand in a part\u2019s panel stays as set' })),
    h('p', { class: 'note', style: 'margin-top:0.2rem' }, 'The rays and field grid of each part, the power floor and the samples each reading takes: Draft for a quick look, Fine to check a figure. A count set by hand in a part\u2019s panel stays as set.'));
  nodes.push(h('div', { class: 'rt-rows', style: 'margin-top:0.5rem' },
    selectField('Snap while dragging', [['0', 'Off'], ['1', '1 mm, finer as you zoom in'], ['0.1', '0.1 mm'], ['5', '5 mm'], ['12.5', '12.5 mm'], ['25', '25 mm (hole pitch)']],
      () => String(project.snap), v => project.snap = +v, { wide: true }),
    selectField('Hardware', [['metric', 'Metric'], ['imperial', 'Imperial']], () => (project.hardware === 'imperial' ? 'imperial' : 'metric'), v => { project.hardware = v; },
      { wide: true, title: 'The posts and post holders that stock holders stand on: metric lengths (20, 30, 40, 50, 75 mm and up) or imperial (1", 1.5", 2", 3" and up). Changed, each holder is given a post and post holder of the other kind that reach its optic.' }),
    h('div', { class: 'rt-f' }, h('label', { for: limId }, 'Interactions per ray'), lim),
    h('div', { class: 'rt-f' }, h('label', { for: floorId }, 'Power floor (%)'), floor),
  ));
  // how the light is shown, for every source on the bench alike
  nodes.push(h('h3', null, 'Light'));
  const L = lightOf();
  // one model of the light, drawn and read alike: the rays, the Gaussian beams or their diffracted field
  const pick = (m, text) => {
    const c = h('input', { type: 'radio', name: 'rtLightMode' });
    c.checked = lightMode() === m;
    c.addEventListener('change', () => { if (!c.checked) return; checkpoint(); setLightMode(m); changed(false); lightMenuShown(); showBenchSettings(); });
    return h('label', { class: 'rt-check', style: m === 'rays' ? null : 'margin-top:0.35rem' }, c, text);
  };
  // (the fading by power is View › Display's)
  nodes.push(pick('rays', 'Rays'), pick('gauss', 'Gaussian beams'), pick('field', 'Diffracted field (slower)'));
  if (L.field) nodes.push(h('div', { class: 'rt-rows', style: 'margin-top:0.4rem', title: 'The field drawn on the bench between the parts. A screen\u2019s map has a Map scale of its own, on its Diffraction tab' },
    selectField('Field intensity', [['lin', 'Linear'], ['log', 'Logarithmic, 30 dB'], ['log60', 'Logarithmic, 60 dB']], () => L.scale, v => { L.scale = v; }, { wide: true })));
  nodes.push(h('p', { style: 'margin-top:0.35rem', class: 'note' }, 'For every source on the bench, and what every part reads: a detector, a screen or a fibre takes its light from the model chosen. Rays carry power but no phase, so a detector reached by one laser\u2019s light along two paths reads nothing in Rays (its fringe needs the beams or the field). A lamp or an LED is rays in every model, its light added as power. A part with no reading in a model yet says so.'));
  const gh = h('input', { type: 'checkbox' });
  gh.checked = project.ghosts;
  gh.addEventListener('change', () => { checkpoint(); project.ghosts = gh.checked; changed(false); });
  nodes.push(h('label', { class: 'rt-check', style: 'margin-top:0.5rem' }, gh, 'Follow weak reflections (ghosts), in rays and beams'));
  // (a choice of yours, kept in this browser: the item it was in the menu is clicked, which says what it does)
  const sq = h('input', { type: 'checkbox' }), sqb = document.getElementById('btnSquare');
  sq.checked = sqb.getAttribute('aria-checked') === 'true';
  sq.addEventListener('change', () => sqb.click());
  const sqRow = h('label', { class: 'rt-check', style: 'margin-top:0.5rem', title: sqb.title }, sq, 'Lay new fibres, wires and waveguides square');
  nodes.push(h('p', { style: 'margin-top:0.35rem', class: 'note' }, 'The few percent a bare glass surface reflects. Its loss always counts against the power; with this on, the reflected light is followed too, which is how ghosts and back-reflections show up. Each one is another branch of a Gaussian beam to work out, so with the diffracted field shown it can slow the bench down a lot, a retroreflector\u2019s most of all.'));
  nodes.push(h('h3', null, 'Links'), sqRow);
  infoDialog('Bench settings', nodes);
}
/* Settings' light model (one of three) and the fading by power */
export const LIGHT_ITEMS = [['btnLightRays', 'rays'], ['btnLightEnv', 'gauss'], ['btnLightField', 'field']];
const ACC_ITEMS = [['btnAccDraft', 'draft'], ['btnAccNormal', 'normal'], ['btnAccFine', 'fine'], ['btnAccCustom', 'custom']];
/* Settings › Custom…: the bench's accuracy setting by setting, in a window of its own. It opens on the level the bench is
   at; the first change makes the bench Custom, and each change is a step Undo takes back. */
const FACTORS = [0.25, 0.5, 1, 2, 4];
const fx = f => '\u00d7' + (f === 0.25 ? '\u00bc' : f === 0.5 ? '\u00bd' : String(f));
const ACC_ROWS = [
  ['rays', 'Rays', f => Math.round(11 * f) + ' a source, ' + Math.round(500 * f) + ' a lamp', 'Each source\u2019s rays (a lamp\u2019s rays in all) and a fibre tip\u2019s, while they follow the bench'],
  ['map', 'Screen\u2019s field map', f => Math.round(128 * f) + ' points across (' + Math.round(256 * f) + ' at least for fringes)', 'The map a screen\u2019s Diffraction tab, a camera and the readouts read the field on'],
  ['vol', '3D field', f => Math.round(96 * f) + ' samples across', 'The glowing field in the 3D view, across each segment of beam'],
  ['pupil', 'Steep focus', f => Math.round(64 * f) + ' pupil samples across', 'The vector focus\u2019s pupil, for a beam focused steeper than NA 0.3'],
  ['dip', 'Particle\u2019s dipoles', f => Math.round(10 * f) + ' across, when automatic', 'A particle\u2019s dipole array, when its own Dipoles across is automatic (0)'],
  ['cone', 'Particle\u2019s scattered light', f => Math.round(8 * f) + ' \u00d7 ' + 2 * Math.round(12 * f) + ' rays a cone', 'The cone of rays a particle\u2019s scattered light is sent to each part as'],
  ['cav', 'Cavity scan', f => Math.round(2048 * f) + ' points a free spectral range', 'The scan that finds a cavity\u2019s resonance'],
];
export function showAccCustom() {
  // (the field's own handler keeps the Undo step and redraws: a choice redraws this window too, a typed floor not while typing)
  const S = accSpec(), set = (k, v, again = true) => {
    setAccuracy('custom', normAccCustom(Object.assign({}, accSpec(), { [k]: v }))); lightMenuShown();
    if (again) setTimeout(showAccCustom);
  };
  const fsel = ([k, name, what, title]) => {
    const opts = FACTORS.includes(S[k]) ? FACTORS : FACTORS.concat([S[k]]).sort((a, b) => a - b);
    return selectField(name, opts.map(f => [String(f), fx(f) + ' \u00b7 ' + what(f)]), () => String(S[k]), v => set(k, +v), { wide: true, title });
  };
  const floorId = 'rtf' + (setFid(fid + 1));
  const floor = numInput(floorId, () => accSpec().floor, v => { if (!(v > 0)) return 'Must be over 0'; set('floor', clamp(v, 1e-6, 50), false); });
  const from = a => h('button', { type: 'button', class: 'rt-btn', onclick: () => { checkpoint(); setAccuracy('custom', ACC_PRESETS[a]); changed(true); lightMenuShown(); showAccCustom(); } }, 'Start from ' + ({ draft: 'Draft', normal: 'Normal', fine: 'Fine' })[a]);
  infoDialog('Custom accuracy', [
    h('p', { class: 'note', style: 'margin-top:0' }, accuracy() === 'custom' ? 'The bench is at Custom accuracy: each setting below as chosen. Normal is \u00d71 throughout.'
      : 'The bench is at ' + ({ draft: 'Draft', normal: 'Normal', fine: 'Fine' })[accuracy()] + ' accuracy, shown below. Change any setting and the bench is at Custom. Normal is \u00d71 throughout.'),
    h('h3', null, 'The light'),
    h('div', { class: 'rt-rows' }, fsel(ACC_ROWS[0]),
      selectField('Field grid points', [128, 256, 512, 1024].map(v => [String(v), String(v)]), () => String(S.grid), v => set('grid', +v), { wide: true, title: 'Each source\u2019s and fibre tip\u2019s field grid, while it follows the bench' }),
      h('div', { class: 'rt-f' }, h('label', { for: floorId }, 'Power floor (%)'), floor)),
    h('h3', null, 'What each reading samples'),
    h('div', { class: 'rt-rows' }, ...ACC_ROWS.slice(1).map(fsel)),
    h('p', { class: 'note', style: 'margin-top:0.6rem' }, 'A part\u2019s rays or grid points set by hand in its panel, and a power floor typed in Bench settings, stay as set. Higher is slower: the field grid and the 3D field most of all.'),
    h('div', { class: 'rt-actions rt-actions-even', style: 'margin-top:0.6rem' }, from('draft'), from('normal'), from('fine')),
    // (what the change set going, said here too, the bench's own bar being under this window: ui/sweeps.js updateActivity)
    h('p', { class: 'rt-accbusy', id: 'accBusy', role: 'status' })]);
  updateActivity();          // (a bar up as the window opens is said in it at once)
}
/* the bench's accuracy set, as one Undo step: the parts' counts that followed it and the power floor with it */
export function applyAccuracy(level) {
  if (level === accuracy()) return;
  checkpoint(); setAccuracy(level); changed(true); lightMenuShown();
}
/* the bench's light set (Settings › Light, and the switch on the bench), as one Undo step */
export function applyLight(k) {
  if (lightMode() === k) return;
  checkpoint(); setLightMode(k); changed(false); lightMenuShown();
}
export function lightMenuShown() {
  if (!project) return;
  const m = lightMode();
  for (const [id, k] of LIGHT_ITEMS) { const b = document.getElementById(id); if (b) b.setAttribute('aria-checked', m === k ? 'true' : 'false'); }
  for (const [id, k] of ACC_ITEMS) { const b = document.getElementById(id); if (b) b.setAttribute('aria-checked', accuracy() === k ? 'true' : 'false'); }
  const f = document.getElementById('btnLightFade');
  if (f) f.setAttribute('aria-checked', lightOf().byPower !== false ? 'true' : 'false');
}
export function wireBenchSettings() {
  document.getElementById('btnBenchSet').addEventListener('click', showBenchSettings);
  for (const [id, k] of LIGHT_ITEMS) document.getElementById(id).addEventListener('click', () => applyLight(k));
  for (const [id, k] of ACC_ITEMS) document.getElementById(id).addEventListener('click', () => (k === 'custom' ? showAccCustom() : applyAccuracy(k)));
  document.getElementById('btnLightFade').addEventListener('click', () => {
    const L = lightOf(); checkpoint(); L.byPower = L.byPower === false; changed(false); lightMenuShown();
  });
  document.getElementById('btnSettings').addEventListener('click', lightMenuShown);
}
/* View › Display… › How the rays look…: for figures and recordings. Kept with the bench; they change only how the rays are
   drawn, in the 2D view (the light is traced and measured the same) */
export function showRayLook() {
  const dlg = document.getElementById('rayDialog'), L = lightOf();
  const tick = (key, text) => {
    const c = h('input', { type: 'checkbox' });
    c.checked = !!L[key];
    c.addEventListener('change', () => { checkpoint(); L[key] = c.checked; changed(false); });
    return h('label', { class: 'rt-check', style: 'margin-top:0.45rem' }, c, text);
  };
  document.getElementById('rayBody').replaceChildren(
    tick('trail', 'Fading trails as the light changes (a sweep playing, a part dragged), for showing movement'),
    tick('glow', 'Rays glow: a soft halo round each, for recordings and small screens'),
    // how wide the rays are drawn, in pixels on the screen at any zoom (1.2 as they always were)
    h('div', { class: 'rt-rows', style: 'margin-top:0.6rem' },
      selectField('Ray width', [['1.2', 'Fine (1.2 px)'], ['2', '2 px'], ['3', '3 px'], ['4', '4 px']], () => String(L.rayWidth || 1.2), v => { if (v === '1.2') delete L.rayWidth; else L.rayWidth = +v; }, { wide: true })),
    h('p', { class: 'note', style: 'margin-top:0.6rem' }, 'Kept with this bench. They change how the rays are drawn in the 2D view; the light is traced and measured the same.'));
  if (!dlg.open) dlg.showModal();
}
/* Help › Documentation */
export function showUsingBench() {
  infoDialog('Using the bench', [h('ul', { class: 'rt-keys' },
    h('li', null, 'Click an element to edit it; drag it to move and drag the blue handle to rotate. Hold ', h('kbd', null, 'Shift'), ' for free movement or 15° steps.'),
    h('li', null, 'Choose \u223f at the end of any value\u2019s row to give it a range, then drag its slider or press Play.'),
    h('li', null, 'Fibre components (switch the orange Free-space button at the start of Add to Fibre, which turns red) have ports: drag from one port to another to join them with a fibre, click a fibre to set its length and loss, and drag its end off a port to take it away. A selected fibre shows its nodes: drag the fibre to pull one out, drag nodes and handles to shape it, double-click to add or remove one.'),
    h('li', null, 'The tabs at the bottom left of the bench are benches of their own: + adds one, double-click a tab to rename it. A link plane and its partner on another tab carry light between them.'),
    h('li', null, 'Drag across empty bench to select a boxful; Shift- or Ctrl-click to add to the selection. Right-click for copy, paste, rotate, lock and more.'),
    h('li', null, 'Drag with the middle button, or hold Space and drag, to pan (one finger on a touch screen). Scroll or pinch to zoom; below 50 \u00b5m across, a beam shown as its diffracted field is drawn pixel by pixel, standing waves and all.'),
    h('li', null, 'On the plots in a panel, Ctrl+scroll or pinch to zoom about the cursor (Shift: across only, Alt: up and down only), drag to pan and double-click to see the whole plot again; the buttons under each plot zoom one axis at a time. Curves that rise from zero stretch up from their baseline.'),
    h('li', null, 'The tab on the bench\u2019s left edge brings out the Bench panel (the parts list and the count of rays; snapping and the light\u2019s ticks are in Settings \u203a Bench settings\u2026); a part\u2019s panel opens on the right. The pin in a panel\u2019s title keeps it open: what you select next opens beside it, so a screen\u2019s plots stay in view while you change other things. Click a pinned panel\u2019s title to select its element.'),
    h('li', null, h('kbd', null, '\u2190\u2191\u2192\u2193'), ' nudge, ', h('kbd', null, 'Del'), ' delete, ', h('kbd', null, 'Ctrl'), ' ', h('kbd', null, 'D'), ' duplicate, ', h('kbd', null, 'Ctrl'), ' ', h('kbd', null, 'Z'), ' undo.')),
    h('p', { style: 'margin-top:0.75rem' }, 'Your work is kept in this browser automatically. To move a bench to another browser or share it, use Save .jekray and open the file there.')]);
}
/* File › Bench notes…: what the bench is, where it came from, what was assumed (the author's, or an assistant's) */
export function showNotes() {
  const notes = h('textarea', { class: 'rt-notes', rows: '10', spellcheck: 'true', style: 'width:100%;box-sizing:border-box', 'aria-label': 'Notes on this bench',
    placeholder: 'What this bench is, where it comes from, what was assumed\u2026' });
  notes.value = project.notes || '';
  notes.addEventListener('input', () => { project.notes = notes.value.slice(0, 20000); scheduleSave(); });
  infoDialog('Bench notes', [notes, h('p', { class: 'note', style: 'margin-top:0.4rem' }, 'Kept with the bench, in its file and in the cloud.')]);
  notes.focus();
}
