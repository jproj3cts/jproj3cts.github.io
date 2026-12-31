import { fmtHz, fmtTime } from '../core/format.js';
import { V, nextName, project } from '../state/project.js';
import { getEl } from '../state/elements.js';
import { benchName } from '../state/tabs.js';
import { frame, toWorld } from '../core/mask.js';
import { detBox, detHoused, jackName } from '../core/det-housing.js';
import {
  bodyFill, bodyText, ctx, drawNetBody, housingInk, figure, getCss, keepOffLabel, portR, pathLocal, portFill, portsInUse, removeFibre,
  selInk, sx, sy, untinted, inkFill
} from './render.js';
import { pkey, portName, portWorld, portsOf, portsOfOptic } from '../engines/fibre.js';
import {
  CHOP_HUB, CUSTOM_DC_MAX, CUSTOM_DC_TYPES, DARK, ELEC_KINDS, elecFit, ELEC_YELLOW, INK, NODE_PORT, NODE_R, PITCH,
  boxH, circ, customDcFunction, customDcValue, elecExtra, elecNoiseRms, elecPsdAt, isDet, isLaser, SCOPE_MEAS, line,
  partner, portList, scopeExt, scopeRun, scopeSignals, signalOf, solve, specSignal, wireLate, elecPortNames, ELEC
} from '../engines/elec.js';
import { lockNow, lockRun, loopOf, loopSystem } from '../engines/loop.js';
import { LOCK_ID } from '../state/clock.js';
import { sayText, setProp } from './say.js';
import { INST } from './instruments.js';
import { playing } from './sweeps.js';
import { driveSection, setView } from './drives.js';
import { tracesWhen, whenSaid } from './when.js';
import { setMark } from './say.js';
import { helpLine, bindSync, panel, param, propTable, readRow, selectField, textField } from './panel.js';
import { h } from '../../../shared/ui/dom.js';
import { readoutBox, partnerSection } from './panels.js';
import { drawAxes, plotArea, plotCsv, plotSaveRow } from './plots.js';
import { changed } from './actions.js';
import { exp } from './experimental.js';
import { checkpoint } from './tabs.js';
import { deg } from '../core/maths.js';
import { clamp } from '../../../shared/core/limits.js';

/* ==========================================================================
   Electronics on the page: the blocks' symbols, their panels and instruments (the scope, the
   spectrum view, the lock-in's readout). The signals themselves: engines/elec.js.
   ========================================================================== */

// a mod's block: a box as tall as its ports need, its tag in it
const modSym = K => { const hh = boxH(K) / 2 - 0.5;
  return { L: () => 4.2, R: () => 4.2, draw(c) { c.beginPath(); c.rect(-4.2, -hh, 8.4, 2 * hh); if (!onPlate) { c.fillStyle = bodyFill('#2b2a22'); c.fill(); } c.stroke();
    c.save(); c.fillStyle = c.strokeStyle; c.font = '2.2px ' + getCss('--jek-mono'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(K.tag || 'MODULE').slice(0, 8), 0, 0); c.restore(); } }; };
/* ---------- the parts as schematic symbols ----------
   Drawn in the part's own frame, in mm, y down (u across, v down the page at angle 0).
   Each symbol says how far it reaches at a height v on its left and right, so the leads
   from the ports run in to meet it. */
const SYM = {
  dc: { L: () => 2.6, R: () => 2.6, draw(c) {
    for (const [u, h, w] of [[-2.4, 2.6, 1], [-0.8, 1.4, 2.2], [0.8, 2.6, 1], [2.4, 1.4, 2.2]]) { c.lineWidth *= w; line(c, u, -h, u, h); c.lineWidth /= w; }
    line(c, -3.4, -3.3, -2.2, -3.3); line(c, -2.8, -3.9, -2.8, -2.7);
  } },
  sig: { L: v => circ(3.6, v), R: v => circ(3.6, v), draw(c, el) {
    c.beginPath(); c.arc(0, 0, 3.6, 0, 2 * Math.PI); c.stroke();
    inner(c, () => {
    const w = el.wave, f = t => w === 'square' ? (t < 0.5 ? -1 : 1) : w === 'triangle' ? (t < 0.25 ? -4 * t : t < 0.75 ? 4 * t - 2 : 4 - 4 * t) : w === 'pulse' ? (t > 0.15 && t < 0.4 ? -1 : 1) : -Math.sin(2 * Math.PI * t);
    c.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40; i ? c.lineTo(-2.4 + 4.8 * t, 1.4 * f(t)) : c.moveTo(-2.4, 1.4 * f(0)); } c.stroke();
    });
  } },
  noise: { L: v => circ(3.6, v), R: v => circ(3.6, v), draw(c) {
    c.beginPath(); c.arc(0, 0, 3.6, 0, 2 * Math.PI); c.stroke();
    inner(c, () => { const z = [0, -1.3, 1.1, -0.9, 1.5, -1.6, 0.8, -0.4, 1.2, 0]; c.beginPath(); z.forEach((y, i) => { const u = -2.5 + 5 * i / (z.length - 1); i ? c.lineTo(u, y) : c.moveTo(u, y); }); c.stroke(); });
  } },
  amp: { L: () => 3.4, R: v => Math.max(0, 3.8 - 7.2 * Math.abs(v) / 4), draw(c) { poly(c, [[-3.4, -4], [3.8, 0], [-3.4, 4]]); } },
  tia: { L: () => 3, R: v => Math.max(0, 3.4 - 6.4 * Math.abs(v) / 3.2), draw(c) {
    poly(c, [[-3, -3.2], [3.4, 0], [-3, 3.2]]);
    // its feedback resistor, from input to output over the top
    c.beginPath(); c.moveTo(-5, 0); c.lineTo(-5, -5); c.lineTo(-2.2, -5);
    for (let i = 0; i < 6; i++) c.lineTo(-1.8 + i * 0.8, i % 2 ? -4.3 : -5.7);
    c.lineTo(2.6, -5); c.lineTo(5, -5); c.lineTo(5, 0); c.stroke();
    line(c, -5, 0, -3, 0); line(c, 3.4, 0, 5, 0);
  } },
  lpf: { L: () => 3.6, R: () => 3.6, draw(c) { filterBox(c, f => f < 0.45 ? 0 : -Math.min(1.8, (f - 0.45) * 5)); } },
  hpf: { L: () => 3.6, R: () => 3.6, draw(c) { filterBox(c, f => f > 0.55 ? 0 : -Math.min(1.8, (0.55 - f) * 5)); } },
  bpf: { L: () => 3.6, R: () => 3.6, draw(c) { filterBox(c, f => -Math.min(1.8, Math.abs(f - 0.5) * 6)); } },
  mixer: { L: v => circ(3.2, v), R: v => circ(3.2, v), draw(c) {
    c.beginPath(); c.arc(0, 0, 3.2, 0, 2 * Math.PI); c.stroke(); const d = 3.2 * Math.SQRT1_2; line(c, -d, -d, d, d); line(c, -d, d, d, -d);
  } },
  // a resistor in a box
  att: { L: () => 3.6, R: () => 3.6, draw(c) {
    rect(c, 3.6, 3.6);
    inner(c, () => { c.beginPath(); c.moveTo(-3.6, 0); c.lineTo(-2.4, 0); for (let i = 0; i < 6; i++) c.lineTo(-2 + i * 0.8, i % 2 ? 1.1 : -1.1); c.lineTo(2.4, 0); c.lineTo(3.6, 0); c.stroke(); });
  } },
  // the RF through a capacitor, the DC through an inductor, meeting at the output
  biastee: { L: () => 3.4, R: () => 1.6, draw(c) {
    const a = -PITCH / 2, b = PITCH / 2;
    line(c, -3.4, a, -1, a); line(c, -1, a - 1.2, -1, a + 1.2); line(c, -0.3, a - 1.2, -0.3, a + 1.2); line(c, -0.3, a, 1.6, a);
    c.beginPath(); c.moveTo(-3.4, b); for (let i = 0; i < 4; i++) c.arc(-2.6 + i * 0.9, b, 0.45, Math.PI, 0); c.lineTo(1.6, b); c.stroke();
    line(c, 1.6, a, 1.6, b); c.beginPath(); c.arc(1.6, 0, 0.45, 0, 2 * Math.PI); c.fillStyle = c.strokeStyle; c.fill();
  } },
  // an amplifier's triangle with a step in it
  comp: { L: () => 3.4, R: v => Math.max(0, 3.8 - 7.2 * Math.abs(v) / 4), draw(c) {
    poly(c, [[-3.4, -4], [3.8, 0], [-3.4, 4]]);
    // (a step turned half round is the same step, low then high, so it needs no turning back)
    c.beginPath(); c.moveTo(-2.6, 1); c.lineTo(-1.2, 1); c.lineTo(-1.2, -1); c.lineTo(0.4, -1); c.stroke();
  } },
  sum: { L: v => circ(3.2, v), R: v => circ(3.2, v), draw(c) {
    c.beginPath(); c.arc(0, 0, 3.2, 0, 2 * Math.PI); c.stroke(); line(c, -1.8, 0, 1.8, 0); line(c, 0, -1.8, 0, 1.8);
  } },
  scope: { L: () => 4.6, R: () => 4.6, draw(c) {
    rect(c, 4.6, 3.6); inner(c, () => { c.beginPath(); for (let i = 0; i <= 40; i++) { const u = -3.6 + 7.2 * i / 40; i ? c.lineTo(u, -1.5 * Math.sin(3 * Math.PI * i / 40)) : c.moveTo(u, 0); } c.stroke(); });
  } },
  spec: { L: () => 4.6, R: () => 4.6, draw(c) {
    rect(c, 4.6, 3.6); inner(c, () => { c.beginPath(); c.moveTo(-3.6, 2.4); for (const [u, h] of [[-2, 4], [-0.2, 2.6], [1.6, 1.4]]) { c.lineTo(u, 2.4); c.lineTo(u, 2.4 - h); c.lineTo(u, 2.4); } c.lineTo(3.6, 2.4); c.stroke(); });
  } },
  // samples of a wave, as stems
  // a bulkhead plate with a coaxial connector through it
  thru: { L: () => 3, R: () => 3, draw(c) {
    c.lineWidth *= 2.2; line(c, 0, -4.2, 0, 4.2); c.lineWidth /= 2.2;
    c.beginPath(); c.arc(0, 0, 2.4, 0, 2 * Math.PI); if (!onPlate) { c.fillStyle = bodyFill(DARK); c.fill(); } c.stroke();
    c.beginPath(); c.arc(0, 0, 0.7, 0, 2 * Math.PI); c.fillStyle = c.strokeStyle; c.fill();
  } },
  daq: { L: () => 4.6, R: () => 4.6, draw(c) {
    rect(c, 4.6, 3.6);
    inner(c, () => { line(c, -3.6, 0, 3.6, 0);
      for (let i = 0; i < 6; i++) { const u = -3 + i * 1.2, v = -2.2 * Math.sin(2 * Math.PI * (i + 0.5) / 6); line(c, u, 0, u, v); c.beginPath(); c.arc(u, v, 0.35, 0, 2 * Math.PI); c.fillStyle = c.strokeStyle; c.fill(); } });
  } },
  // a controller's box, and in it a step settling: what closing the loop does
  servo: { L: () => 4.6, R: () => 4.6, draw(c) {
    rect(c, 4.6, 3.6);
    inner(c, () => { c.beginPath(); c.moveTo(-3.4, 2); c.lineTo(-2.2, 2); for (let i = 0; i <= 30; i++) { const u = i / 30, x = -2.2 + 5.4 * u, y = 2 - 3.6 * (1 - Math.exp(-5 * u) * Math.cos(9 * u)); c.lineTo(x, y); } c.stroke(); });
  } },
  lockin: { L: () => 5.2, R: () => 5.2, draw(c) {
    rect(c, 5.2, 4.2);
    inner(c, () => {
      c.beginPath(); c.arc(-2, 0, 1.8, 0, 2 * Math.PI); c.stroke(); const d = 1.8 * Math.SQRT1_2; line(c, -2 - d, -d, -2 + d, d); line(c, -2 - d, d, -2 + d, -d);
      c.beginPath(); c.moveTo(0.8, -1); c.lineTo(2.6, -1); c.quadraticCurveTo(3.6, -1, 4, 1.2); c.stroke();
    });
  } },
};
const poly = (c, P) => { c.beginPath(); P.forEach(([u, v], i) => i ? c.lineTo(u, v) : c.moveTo(u, v)); c.closePath(); if (!onPlate) { c.fillStyle = bodyFill(DARK); c.fill(); } c.stroke(); };
// (on a part's silver plate a box or a triangle is its outline alone: filled, a box read as a hole in the plate, and a
// comparator's step was lost in its triangle)
const rect = (c, a, b) => { c.beginPath(); c.rect(-a, -b, 2 * a, 2 * b); if (!onPlate) { c.fillStyle = bodyFill(DARK); c.fill(); } c.stroke(); };
let onPlate = false;
const plated = (c, el, G) => { onPlate = true; try { G.draw(c, el); } finally { onPlate = false; } };
/* a filter: its box, and a sketch of its response, gain (up) against frequency (across) */
function filterBox(c, g) {
  rect(c, 3.6, 3.6);
  inner(c, () => {
    const w = c.lineWidth; c.lineWidth = w * 0.6; line(c, -2.6, 2.4, 2.6, 2.4); line(c, -2.6, 2.4, -2.6, -2.6); c.lineWidth = w;
    c.beginPath(); for (let i = 0; i <= 30; i++) { const f = i / 30, u = -2.4 + 4.8 * f, v = -1.2 - g(f); i ? c.lineTo(u, v) : c.moveTo(u, v); } c.stroke();
  });
}
/* an instrument's or block's symbol alone, in its own frame (14 mm wide): its label plate in 3D */
export function elecSymbol(c, el) { const K = ELEC_KINDS[el.kind]; if (!K) return; plated(c, el, SYM[el.kind] || modSym(K)); }
function elecDraw(el, sel) {
  if (el.kind === 'node') return drawNode(el, sel);
  const K = ELEC_KINDS[el.kind], G = SYM[el.kind] || modSym(K), s = V().scale, ports = portList(el);   // a mod's block: a box with its tag
  const c = ctx;
  c.save();
  c.translate(sx(el.x), sy(el.y)); c.rotate(-el.angle * deg); c.scale(s, s);
  c.strokeStyle = sel ? selInk() : ELEC_YELLOW; c.lineWidth = (sel ? 2.2 : 1.5) / s; c.lineJoin = 'round'; c.lineCap = 'round';
  // at its real size (core/net-size.js): an instrument drawn from above, its case and front panel, its symbol a badge on it
  const F = elecFit(el);
  if (F.T) {
    c.restore();
    drawNetBody(el, F, sel, ELEC_YELLOW, boxH(K), cc => { FLIP = Math.cos(el.angle * deg) < -1e-6; plated(cc, el, G); FLIP = false; }, ports);
  } else {
    // the leads, from each port in to the symbol
    for (const P of ports) { const v = -P.y; line(c, P.x, v, P.x < 0 ? -G.L(v) : G.R(v), v); }
    FLIP = Math.cos(el.angle * deg) < -1e-6;
    G.draw(c, el);
    FLIP = false;
    c.restore();
  }
  const used = portsInUse(), r = portR(1.0), names = elecPortNames(K);
  // which ports are named on the bench: any on a side with more than one, and any not plainly "in" or "out"
  const named = (P, i) => ports.filter(Q => Q.elec === P.elec).length > 1 || !['in', 'out'].includes(names[i]);
  const fs = PORT_PX;
  // (a compact instrument's names clear of its connectors, which drawNetBody draws this far out, px: over one a short name is lost)
  const conn = el.compact && F.T ? (1.25 + Math.min(3, F.T.D * 0.08)) * s : 0;
  // the ports and their names, in the tool's own colours whatever the part's (render.js untinted)
  untinted(() => ports.forEach((P, i) => {
    const Q = portWorld(el, i), X = sx(Q.x), Y = sy(Q.y), on = used.has(pkey(el.id, i));
    c.beginPath(); c.arc(X, Y, r, 0, 2 * Math.PI);
    c.strokeStyle = ELEC_YELLOW; c.lineWidth = 1.4; c.fillStyle = on || P.elec === 'out' ? ELEC_YELLOW : portFill(); c.fill(); c.stroke();
    if (named(P, i) && (s > 2.2 || (figure && figure.ports === true)) && !(figure && figure.ports === false)) {   // (a figure that asks for them names them at any scale)
      // the name just outside the port, away from the part, upright whatever the part's angle
      c.save(); c.font = fs + 'px ' + getCss('--jek-mono'); c.fillStyle = INK;
      const ox = Q.dx, oy = -Q.dy, out = Math.max(r, conn) + 3;
      c.textAlign = Math.abs(ox) < 0.3 ? 'center' : ox > 0 ? 'left' : 'right'; c.textBaseline = 'bottom';
      c.fillText(names[i], X + ox * out, Y + oy * out - 3); c.restore();
    }
  }));
}
/* a node: a yellow dot on the wiring, its input and output either side; it hands on what it is given */
function drawNode(el, sel) {
  const s = V().scale, X = sx(el.x), Y = sy(el.y), r = clamp(NODE_R * s, 7, 12);
  ctx.beginPath(); ctx.arc(X, Y, r, 0, 2 * Math.PI);
  ctx.fillStyle = bodyFill(DARK); ctx.fill(); ctx.strokeStyle = sel ? selInk() : ELEC_YELLOW; ctx.lineWidth = sel ? 2.4 : 1.6; ctx.stroke();
  ctx.beginPath(); ctx.arc(X, Y, NODE_PORT, 0, 2 * Math.PI); inkFill(ELEC_YELLOW); ctx.fill();
}
/* ---------- panels ---------- */
function elecPanelFor(el) {
  const K = ELEC_KINDS[el.kind];
  panel.append(h('h3', null, K.label));
  if (el.kind === 'custom') {
    const settings = exp('customDC') ? customDcEditor(el)
      : h('p', null, 'This component still runs. To edit it, turn on Custom component under Settings › Experimental features.');
    panel.append(settings, readoutBox('elec'));
    return;
  }
  const box = h('div', { class: 'rt-rows' });
  for (const [k, label, , opts, show] of K.params) {
    if (show && !show(el)) continue;            // (a setting that means nothing as the others stand: a modulation's depth with none on)
    if (opts) box.append(selectField(label, opts.map(([v, t]) => [String(v), t]), () => String(el[k]), v => { const o = opts.find(([x]) => String(x) === v); el[k] = o ? o[0] : el[k]; if (el.kind === 'scope' && /^m[1-4]$/.test(k) && el[k] !== 'off') el.meas = 'on'; }));   // (a measurement chosen is one to show)
    else if (el.kind === 'lockin' && k === 'sens') {
      // its full scale in its input's unit, and what its outputs carry (at 0, as a new one has it, X and Y as they are)
      box.append(param(label.replace('V or A', el.input && el.input[0] === 'i' ? 'A' : 'V'), el, k),
        readRow({ name: 'Outputs carry', read: () => (el.sens > 0 ? 'X and Y, 10 V at full scale' : 'X and Y themselves'), title: 'With a sensitivity of 0 the x and y outputs carry X and Y as they are; with a full scale, 10 V where X or Y equals it.' }));
    } else box.append(param(label, el, k));
    if (el.kind === 'servo' && k === 'sign') box.lastElementChild.title = 'The error is the input less the setpoint, times this sign. +: the output rises while the input is above the setpoint, which locks where more output gives less input. \u2212: the output falls, which locks where more output gives more input.';
  }
  // a figure or two that follow from a block's settings alone, among them
  const sg = v => String(+(+v).toPrecision(4)), pick = { amp: () => [{ name: 'Gain, in decibels', unit: 'dB', read: () => (el.gain > 0 ? sg(20 * Math.log10(el.gain)) : null) }],
    att: () => [{ name: 'Passes, of the voltage', unit: '%', read: () => sg(100 * Math.pow(10, -Math.max(0, el.db) / 20)) }],
    lpf: () => [{ name: 'Time constant', unit: 'ms', read: () => (el.fc > 0 ? sg(1000 / (2 * Math.PI * el.fc)) : null), title: 'Of one pole at its corner: 1 / 2\u03c0 f.' }],
    hpf: () => [{ name: 'Time constant', unit: 'ms', read: () => (el.fc > 0 ? sg(1000 / (2 * Math.PI * el.fc)) : null), title: 'Of one pole at its corner: 1 / 2\u03c0 f.' }],
    bpf: () => [{ name: 'Q', read: () => (el.bw > 0 ? sg(el.f0 / el.bw) : null), title: 'Its centre over its bandwidth.' }],
    sig: () => [{ name: 'Period', unit: 'ms', read: () => (el.f > 0 ? sg(1000 / el.f) : null) }] }[el.kind];
  if (pick) for (const r of pick()) box.append(readRow(r));
  panel.append(box);
  if (el.kind === 'thru') thruSection(el);
  const io = el.kind === 'node' || el.kind === 'thru' ? [] : [...K.ins.map(n => n + ' (in)'), ...K.outs.map(n => n + ' (out)'), ...(K.late || []).map(q => q[0] + ' (' + q[1] + ')')];
  if (io.length) panel.append(h('p', { class: 'note', style: 'margin-top:0.5rem' }, 'Ports: ' + io.join(', ') + '.'));
  panel.append(h('p', null,
    'Drag from an output to an input to wire them; an output can feed several inputs, an input takes one wire.' +
    (el.kind === 'node' ? ' A node is one point on the wiring: wire an output into it, then draw as many wires out of it as you like (drag from its centre dot; drag its ring to move it). It hands on what reaches it unchanged. Its name shows only when it is selected.' : el.kind === 'thru' ? ' A feedthrough has one connector: wire an output into it on either tab, and draw as many wires out of it as you like on both.' : '')));
  panel.append(...driveSection(el));
  panel.append(readoutBox('elec'));
  if (el.kind === 'servo') servoPlots(el);
}
/* beside the line that says whether a servo holds (engines/elec.js servoSays): its lock played from the servo engaging, in Slow
   motion. There with a run to play; not while sweeps play, each step of which stands where its own loop ends */
function servoHead(el, head) {
  const watch = h('button', { class: 'rt-btn', type: 'button', onclick: () => setView('slow', LOCK_ID) }, 'Watch it lock');
  const row = h('div', { class: 'rt-servohead' });
  head.replaceWith(row); row.append(head, watch);
  bindSync(watch, () => {
    const Sys = loopSystem(), there = el.lock !== 'off' && !!Sys && Sys.servos.includes(el) && !!lockRun();
    setProp(watch, 'hidden', !there); setProp(watch, 'disabled', playing.size > 0);
    setProp(watch, 'title', playing.size ? 'Pause the sweeps to watch it: while they play, each step is shown where its loop ends' : 'Plays the run its loop was solved over, from the servo engaging to where it ends, in Slow motion');
  });
}
/* an electro-optic modulator with a signal wired to it and its own sine going on under it: said under its name, with a way to turn
   that off (its depth 0). An AOM's own drive is what the signal on its rf input sets the strength of, not one beside it */
function ownDrive(el) {
  if (el.type !== 'eom' && !(el.type === 'fcomp' && el.kind === 'eom')) return;
  const says = h('p', { class: 'rt-headline' }), off = h('button', { class: 'rt-btn', type: 'button', title: 'Sets its Depth to 0, so that the signal on its mod input alone drives it', onclick: () => { checkpoint(); el.beta = 0; changed(false); } }, 'Turn it off');
  const row = h('div', { class: 'rt-servohead', hidden: true }, says, off);
  bindSync(row, () => {
    const on = el.beta > 0 && el.fm > 0 && (project.fibres || []).some(F => F.wire && (F.a[0] === el.id || F.b[0] === el.id));
    setProp(row, 'hidden', !on); if (on) sayText(says, 'Its own drive, ' + fmtHz(el.fm * 1e6) + ', acts too');
  });
  panel.append(row);
}
/* a servo's loop drawn: the error and the output through the run, and the loop's gain against frequency */
const SERVO_CH = ['#db3550', '#0092b2'];
function servoLine(cv, xs, ys, sx, sy, opt = {}) {
  const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 280, hgt = 150, c = cv.getContext('2d');
  cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr); cv.style.height = hgt + 'px';
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, hgt);
  const fin = v => isFinite(v), all = ys.flatMap(Y => Y.filter(fin));
  let lo = opt.lo !== undefined ? opt.lo : Math.min(...all), hi = opt.hi !== undefined ? opt.hi : Math.max(...all);
  if (!(hi - lo > 1e-12 * Math.max(1e-30, Math.abs(lo), Math.abs(hi)))) { const m = Math.max(Math.abs(lo) * 0.1, 1e-9); lo -= m; hi += m; }
  else { const m = 0.06 * (hi - lo); lo -= m; hi += m; }
  const xr = [xs[0], xs[xs.length - 1]], A = plotArea(c, w, hgt, [lo, hi], sy);
  const X = v => A.l + (v - xr[0]) / ((xr[1] - xr[0]) || 1) * A.w, Y = v => A.t + A.h - (v - lo) / (hi - lo) * A.h;
  c.save(); c.beginPath(); c.rect(A.l, A.t, A.w, A.h); c.clip();
  if (opt.mark !== undefined) { c.strokeStyle = getCss('--jek-ink-soft'); c.globalAlpha = 0.35; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(A.l, Y(opt.mark)); c.lineTo(A.l + A.w, Y(opt.mark)); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }
  ys.forEach((V, k) => { c.strokeStyle = SERVO_CH[k % 2]; c.lineWidth = 1.5; c.beginPath(); let on = false; V.forEach((v, i) => { if (!fin(v)) { on = false; return; } if (on) c.lineTo(X(xs[i]), Y(v)); else { c.moveTo(X(xs[i]), Y(v)); on = true; } }); c.stroke(); });
  // (where the bench stands in the run, while the lock is played)
  if (opt.at != null) { c.strokeStyle = getCss('--jek-ink-soft'); c.lineWidth = 1; c.beginPath(); c.moveTo(X(opt.at), A.t); c.lineTo(X(opt.at), A.t + A.h); c.stroke(); }
  c.restore();
  drawAxes(c, A, xr, [lo, hi], sx, sy, { noGrid: false });
}
function servoPlots(el) {
  const Sys = loopSystem();
  if (!Sys || !Sys.servos.includes(el)) return;
  // (each drawn from the loop's answer as it then is: it comes after the panel is built, and another as the bench changes or
  // a sweep plays)
  const canvas = says => h('canvas', { style: 'width:100%;display:block;margin-top:0.25rem', 'aria-label': says });
  const eT = canvas('The error through the run'), uT = canvas('The output through the run');
  const gB = canvas('The loop gain\u2019s size against frequency'), pB = canvas('The loop gain\u2019s phase against frequency');
  const time = h('div', { hidden: '' }, h('h3', null, 'Loop in time'), eT, uT, plotSaveRow(eT)), gain = h('div', { hidden: '' }, h('h3', null, 'Loop gain'), gB, pB, plotSaveRow(gB));
  panel.append(time, gain);
  const sxT = { kind: 's', title: 'time' }, fV = v => ELEC.fmtSig(v, 'V'), sxF = { kind: 'plain', title: 'frequency', fmt: v => fmtHz(Math.pow(10, v)) };
  const inTime = () => { const L = loopOf(el); return L && L.series && L.t && L.t.length > 1 ? L : null; };
  // the loop gain's size and phase over the frequencies where it has any worth drawing (i0 to i1)
  const inFreq = () => {
    const L = loopOf(el);
    if (!L || !L.Lre || !L.Lre.length) return null;
    const mag = L.f.map((_, i) => { const m = Math.hypot(L.Lre[i], L.Lim[i]); return m > 0 ? 20 * Math.log10(m) : NaN; });
    let prev = null;
    const ph = L.f.map((_, i) => { let a = Math.atan2(L.Lim[i], L.Lre[i]) * 180 / Math.PI; if (prev !== null) { while (a - prev > 180) a -= 360; while (a - prev < -180) a += 360; } prev = a; return a; });
    const keep = mag.map(m => isFinite(m) && m > -80), i0 = Math.max(0, keep.indexOf(true)), i1 = keep.lastIndexOf(true);
    return i1 > i0 ? { L, mag, ph, cut: a => a.slice(i0, i1 + 1) } : null;
  };
  bindSync(time, () => {
    const L = inTime(); time.hidden = !L; if (!L) return;
    for (const cv of [eT, uT]) cv.classList.toggle('rt-late', !!L.old);
    const K = lockNow(), at = K && K.R ? K.T : null;
    servoLine(eT, L.t, [L.series.e], sxT, { kind: 'plain', title: 'error', fmt: fV }, { mark: 0, at });
    servoLine(uT, L.t, [L.series.u], sxT, { kind: 'plain', title: 'output', fmt: fV }, { at });
  });
  bindSync(gain, () => {
    const G = inFreq(); gain.hidden = !G; if (!G) return;
    for (const cv of [gB, pB]) cv.classList.toggle('rt-late', !!G.L.old);
    const lf = G.cut(G.L.f.map(Math.log10));
    servoLine(gB, lf, [G.cut(G.mag)], sxF, { kind: 'plain', title: '|L|, dB' }, { mark: 0 });
    servoLine(pB, lf, [G.cut(G.ph)], sxF, { kind: 'plain', title: 'phase, \u00b0' }, { mark: -180 });
  });
  plotCsv(eT, el.name + ' loop in time', ['time_s', 'error_V', 'output_V', ...Sys.acts.map(a => a.el.name + '_' + a.port + '_V')], () => { const L = inTime(); return L ? L.t.map((t, i) => [t, L.series.e[i], L.series.u[i], ...(L.acts || []).map(a => a.x ? a.x[i] : '')]) : []; });
  plotCsv(gB, el.name + ' loop gain', ['f_Hz', 'L_re', 'L_im', 'L_dB', 'phase_deg'], () => { const G = inFreq(); return G ? G.L.f.map((q, i) => [q, G.L.Lre[i], G.L.Lim[i], G.mag[i], G.ph[i]]) : []; });
}
let customDcEditorId = 0;
/* what has been typed in a block's editor and not applied yet, by the part: the panel is built again whenever
   something else is selected, and the text is still there on coming back (until the bench is loaded or undone) */
const customDcDrafts = new WeakMap();
function customDcEditor(el) {
  const d = el.customDC, id = 'customDc' + (++customDcEditorId), draft = customDcDrafts.get(el) || d;
  const select = (name, unit) => {
    const field = h('select', { id: id + name, 'data-custom-dc': name }, h('option', { value: '' }, 'None'),
      ...Object.entries(CUSTOM_DC_TYPES).map(([v, t]) => h('option', { value: v }, t.label + ' (' + v + ')')));
    field.value = unit || '';
    return field;
  };
  const input = select('input', draft.input), output = select('output', draft.output);
  const hint = h('p', { id: id + 'hint', class: 'rt-hint' });
  const body = h('textarea', { id: id + 'body', class: 'rt-custom-dc-body', rows: 6, maxlength: CUSTOM_DC_MAX,
    spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off' });
  const returnName = h('input', { id: id + 'return', class: 'rt-custom-dc-return', type: 'text', maxlength: CUSTOM_DC_MAX,
    spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', placeholder: 'variable', 'aria-describedby': hint.id });
  body.value = draft.body;
  returnName.value = draft.returnName;
  const signature = h('code');
  const fn = h('div', { class: 'rt-custom-dc-function' },
    signature, h('label', { class: 'rt-sr', for: body.id }, 'Function body'), body,
    h('div', { class: 'rt-custom-dc-return-line' }, h('code', null, 'return ('),
      h('label', { class: 'rt-sr', for: returnName.id }, 'Variable to return'), returnName, h('code', null, ');')),
    h('code', null, '}'));
  const example = h('pre');
  const syntax = h('details', { class: 'rt-custom-dc-syntax' }, h('summary', null, 'Function syntax'),
    h('dl', null,
      h('dt', null, 'Arithmetic and powers'), h('dd', null, h('code', null, '+ - * / % ^ **'), ' and parentheses'),
      h('dt', null, 'Comparisons and logic'), h('dd', null, h('code', null, '< <= > >= == != && || !')),
      h('dt', null, 'Conditions'), h('dd', null, h('code', null, 'condition ? valueIfTrue : valueIfFalse')),
      h('dt', null, 'Math functions and constants'), h('dd', null, 'Try ', h('code', null, 'abs, min, max, sqrt, sin, exp, log, pi, e')),
      h('dt', null, 'Function body'), h('dd', null, 'Use ', h('code', null, 'let'), ' or ', h('code', null, 'const'),
        ' to declare variables, and ', h('code', null, 'if / else'), ' to choose a calculation. End declarations and assignments with a semicolon.'),
      h('dt', null, 'Example'), h('dd', null, example, 'Enter ', h('code', null, 'output'), ' at the return line.')));
  const sampleValue = () => input.value === 'V' ? '8' : input.value === 'A' ? '0.001' : '';
  const sample = h('input', { id: id + 'sample', type: 'number', autocomplete: 'off', step: 'any', value: sampleValue() });
  const sampleLabel = h('label', { for: sample.id });
  const status = h('output', { class: 'rt-script-out', role: 'status', 'aria-live': 'polite' });
  const settings = () => ({ input: input.value || null, output: output.value || null, body: body.value.trim(), returnName: returnName.value.trim() });
  const report = (message, error) => { status.textContent = message; status.classList.toggle('rt-script-err', !!error); };
  const test = () => {
    try {
      if (!Number.isFinite(sample.valueAsNumber)) throw new Error('Enter a finite test input');
      const result = customDcValue(settings(), sample.valueAsNumber);
      report('Output ' + (+result.toPrecision(8)) + ' ' + output.value);
    } catch (err) { report(err.message, true); }
  };
  const testButton = h('button', { type: 'button', class: 'rt-btn', onclick: test }, 'Test');
  sample.addEventListener('keydown', e => { if (e.key === 'Enter' && !testButton.disabled) { e.preventDefault(); test(); } });
  const applyButton = h('button', { type: 'button', class: 'rt-btn primary', onclick: () => {
    const next = settings();
    if (next.input && next.output && (next.body || next.returnName)) {
      try { customDcFunction(next); } catch (err) { report(err.message, true); return; }
    }
    if (getEl(el.id) === el) { customDcDrafts.delete(el); checkpoint(); el.customDC = next; changed(true); }
  } }, 'Apply');
  // (typed and not applied: said so, with a way back to what the block runs)
  const pending = h('p', { class: 'rt-hint rt-custom-dc-pending', hidden: '' }, 'Not applied yet: the block still runs the function it had.');
  const revertButton = h('button', { type: 'button', class: 'rt-btn', onclick: () => {
    input.value = d.input || ''; output.value = d.output || ''; body.value = d.body; returnName.value = d.returnName; sample.value = sampleValue(); refresh();
  } }, 'Revert');
  const refresh = () => {
    const next = settings();
    const variable = next.input ? CUSTOM_DC_TYPES[next.input].variable : '';
    signature.textContent = 'function compute(' + variable + ') {';
    hint.textContent = next.input && next.output
      ? (next.returnName ? 'The return variable must hold a finite number in ' + next.output + '.' : 'Choose a variable to return.')
      : 'Choose both signal types to run the function.';
    example.textContent = 'let output = 2 * ' + (variable || '8') + ';\nif (output > 5) {\n  output = 5;\n}';
    sampleLabel.textContent = next.input ? 'Test input (' + next.input + ')' : 'Test input';
    sample.disabled = !next.input || !next.output;
    testButton.disabled = sample.disabled;
    const same = d.input === next.input && d.output === next.output && d.body === next.body && d.returnName === next.returnName;
    applyButton.disabled = same; revertButton.disabled = same;
    if (same) customDcDrafts.delete(el); else customDcDrafts.set(el, next);
    pending.hidden = same;
    report('');
  };
  input.addEventListener('change', () => { sample.value = sampleValue(); refresh(); });
  output.addEventListener('change', refresh);
  [body, returnName].forEach(field => field.addEventListener('input', refresh));
  sample.addEventListener('input', () => report(''));
  refresh();
  return propTable(el, [
    { name: 'Input signal', cell: input },
    { name: 'Output signal', cell: output },
    { node: h('div', { class: 'rt-custom-dc' }, fn, hint, syntax,
      h('div', { class: 'rt-custom-dc-test' }, sampleLabel, sample, testButton), status,
      h('div', { class: 'rt-actions' }, applyButton, revertButton), pending) },
  ]);
}
/* a feedthrough's pair: its name, its partner, and a partner made on another tab */
function thruSection(el) {
  panel.append(h('div', { class: 'rt-rows' }, textField('Pair name', () => el.pair, v => { el.pair = v.trim().slice(0, 60) || el.pair; }, { wide: true })));
  partnerSection(el, () => partner(el),
    P => P ? 'Joined to ' + P.name + ' on ' + benchName(P.bench) + ': the two are one connector. A signal wired into either is there on both, unchanged.'
      : 'No partner yet: it hands on what is wired into it on this tab. For another tab, give an electrical feedthrough there the same pair name, or make one below.',
    () => ({ type: 'elec', kind: 'thru', name: nextName('Electrical feedthrough'), angle: 0 }));
}
/* a wire, selected */
function elecWirePanel(F) {
  const A = getEl(F.a[0]), B = getEl(F.b[0]);
  const end = (E, p) => E ? E.name + ' ' + portName(E, p) : '?';
  panel.append(h('h2', null, h('span', null, 'Wire'), h('span', { class: 'kind' }, end(A, F.a[1]) + ' → ' + end(B, F.b[1]))));
  panel.append(h('p', { class: 'note', style: 'margin-top:0.4rem' }, 'An electrical connection from an output to an input. Drag its input end to another input to move it, or off its port to take it away.'));
  panel.append(h('div', { class: 'rt-rows', style: 'margin-top:0.5rem' }, h('button', { class: 'rt-btn danger wide', type: 'button', onclick: () => removeFibre(F) }, 'Delete wire')));
}
/* the scope and the analyser: the shared instrument views (INST), fed what reaches their inputs */
/* while sweeps play, what reaches the scope is solved afresh at most once in three times as long as that
   took (each step moves the light, and solving the circuit traces the bench again for its photodiodes),
   the last solve drawn meanwhile: the 3D view and the bench keep their frames; with nothing playing,
   always afresh */
function scopeInputs(cv, el) {
  const now = performance.now(), B = cv._solve;
  if (B && playing.size && B.id === el.id && now - B.at < 3 * B.cost) return B.chans;
  // (each channel as its front has it: coupling, bandwidth limit, averaging; and its math trace, when one is on)
  const chans = scopeSignals(el).map((S, i) => ({ S, key: el.id + ':' + i, name: ['ch1', 'ch2', 'math'][i], late: i < 2 ? wireLate(el, i) : wireLate(el, 0) || wireLate(el, 1) })).filter((q, i) => i < 2 || q.S);
  const took = performance.now() - now;
  cv._solve = { id: el.id, at: now, cost: Math.max(took, B && B.id === el.id ? 0.7 * B.cost : 0), chans };
  return chans;
}
/* a scope's measurements as rows: the ones chosen, or, with Measurements on and none chosen, each channel's frequency and
   peak to peak, as its screen in 3D has them */
function scopeMeasRows(el, ch) {
  const set = [1, 2, 3, 4].map(i => el['m' + i]).filter(m => m && m !== 'off');
  const said = R => !R ? '\u2014' : R.unit === 'Hz' ? fmtHz(R.v) : R.unit === 's' ? (R.v < 0 ? '\u2212' : '') + fmtTime(Math.abs(R.v)) : R.unit === '%' ? R.v.toFixed(1) + '%' : R.unit === '\u00b0' ? R.v.toFixed(1) + '\u00b0' : ELEC.fmtSig(R.v, R.unit);
  return (set.length ? set : el.meas === 'on' ? ['freq1', 'vpp1', 'freq2', 'vpp2'].filter(m => ch[+m.slice(-1) - 1]) : []).map(m => {
    const two = m === 'phase' || m === 'delay', i = two ? 0 : +m.slice(-1) - 1, kind = two ? m : m.slice(0, -1);
    return [two ? (kind === 'phase' ? 'Phase, Ch2 behind Ch1' : 'Delay, Ch2 behind Ch1') : (SCOPE_MEAS.find(q => q[0] === kind) || [0, kind])[1] + ', Ch' + (i + 1), said(INST.measureOne(kind, ch[i], ch[1 - i]))];
  });
}
function drawScope(cv, el) {
  const chans = scopeInputs(cv, el);
  const drew = INST.scope(cv, chans, { xy: el.xy === 'xy', mode: el.mode, span: el.span, trig: el.trig, tlev: el.tlev, tsrc: el.tsrc, ext: el.tsrc === 'ext' ? scopeExt(el) : null, run: scopeRun(el), tmode: el.tmode, hpos: el.hpos, ch: [{ vdiv: el.v1div, off: el.v1off }, { vdiv: el.v2div, off: el.v2off }],
    share: playing.size && cv._share !== undefined ? cv._share : null }, el.name, () => drawScope(cv, el));
  cv.classList.toggle('rt-late', cv._late === 'all');
  return drew;
}
export function drawSpectrum(cv, el) {
  cv.classList.toggle('rt-late', wireLate(el, 0));
  return INST.spectrum(cv, specSignal(el).S, { scale: el.scale, fmin: el.fmin, fmax: el.fmax, rbw: el.rbw, dbdiv: el.dbdiv, ref: el.ref }, el.name);
}
/* first in the panel, over its place and its settings (ui/panel.js) */
function instrumentSection(el) {
  if (el.kind !== 'scope' && el.kind !== 'spec') return;
  const cv = h('canvas', { height: '170', style: 'width:100%;display:block;margin-top:0.5rem', 'aria-label': el.kind === 'scope' ? 'Its traces' : 'Its spectrum' });
  const head = h('h3', null, el.kind === 'scope' ? 'Traces' : 'Spectrum');
  panel.append(head, cv, plotSaveRow(cv));
  const nums = h('div', { class: 'rt-readout', 'data-scope-meas': '' });
  if (el.kind === 'scope') panel.append(nums);
  let sig = '';
  bindSync(cv, () => {
    if (el.kind !== 'scope') { drawSpectrum(cv, el); setMark(head, 'data-when', wireLate(el, 0) ? whenSaid(tracesWhen(false, true)) : ''); return; }
    drawScope(cv, el);
    // (which moment they are of, where drives move the light: shown after the section's name, by which its fold is kept)
    setMark(head, 'data-when', whenSaid(tracesWhen(!!cv._roll, cv._late === 'all')));
    const CH = scopeInputs(cv, el), box = cv.closest('.rt-panel');
    // (its channels' boxes in what each carries, for "300 mV" typed there)
    if (box) for (const i of box.querySelectorAll('input[data-path^="v1"], input[data-path^="v2"]')) i.dataset.unit = ((CH[+i.dataset.path[1] - 1] || {}).S || {}).unit || 'V';
    const rows = scopeMeasRows(el, CH.map(q => q.S)).map(q => (wireLate(el) ? [...q, true] : q)), s2 = JSON.stringify(rows);
    if (s2 === sig) return;
    sig = s2; nums.hidden = !rows.length;
    nums.replaceChildren(h('dl', null, ...rows.flatMap(([a, b, late]) => [h('dt', null, a), h('dd', late ? { class: 'rt-late' } : null, b)])));
  });
  panel.append(helpLine(el.kind === 'scope' ? 'Channel 1 red, channel 2 blue, each on its own scale.' : 'Each tone a peak at its rms level, over the noise.', [el.kind === 'scope'
    ? 'Channel 1 red, channel 2 blue, each on its own scale (channel 1’s on the left, channel 2’s down the right), channel 1 in the upper half and channel 2 in the lower while both scales are auto; or both on one scale where they are of a size. A scale is set as so much a division about an offset (the level at the centre line) or 0 for auto; a band of ±1σ for its noise up to 100 MHz, and a lighter band where a tone is too fast for the span. Normal shows the steady waveform, time starting where the generators’ cycles start; Roll shows the level as the sweeps play, over the last span of their clock (10 s on auto), flat with its bands when nothing changes. With Display on XY channel 2 is drawn against channel 1 over the same span.'
    : 'Each tone a peak at its rms level, over the noise in the resolution bandwidth (the noise density times it), in dB of a volt; both axes auto (0) or set.'], 'note', 'margin-top:0.35rem'));
}
/* ---------- the optical parts' electrical side, on the bench and in their panels ---------- */
const PORT_PX = 11;                              // a port's name on the bench
function elecDrawExtras(el) {
  const X = elecExtra(el);
  if (!X.length) return;
  const base = portsOf(el).length - X.length, used = portsInUse(), r = portR(1.0), X_AT = X.map((P, k) => portWorld(el, base + k));
  const B = el.type === 'detector' && detHoused(el) ? detBox(el) : null, F = B && frame(el);
  const body = B && [[B.x0, B.y0], [B.x1, B.y0], [B.x1, B.y1], [B.x0, B.y1]].map(([u, v]) => { const [x, y] = toWorld(F, u, v); return [sx(x), sy(y)]; });
  X.forEach((P, k) => {
    const Q = portWorld(el, base + k), on = used.has(pkey(el.id, base + k));
    ctx.beginPath(); ctx.arc(sx(Q.x), sy(Q.y), r, 0, 2 * Math.PI);
    ctx.strokeStyle = ELEC_YELLOW; ctx.lineWidth = 1.4; ctx.fillStyle = on || P.elec === 'out' ? ELEC_YELLOW : portFill(); ctx.fill(); ctx.stroke();
    keepOffLabel({ x: sx(Q.x) - r - 1, y: sy(Q.y) - r - 1, w: 2 * r + 2, h: 2 * r + 2 });                      // the part's name keeps off the port
    // its name beside it, outside the part, upright
    if ((V().scale > 2.2 || (figure && figure.ports === true)) && !(figure && figure.ports === false)) {
      ctx.save(); ctx.font = PORT_PX + 'px ' + getCss('--jek-mono'); ctx.fillStyle = INK;
      const side = Math.abs(Q.dx) > 0.3, X = sx(Q.x), Y = sy(Q.y);
      ctx.textAlign = side ? (Q.dx > 0 ? 'left' : 'right') : 'left'; ctx.textBaseline = side ? 'bottom' : 'middle';
      const tx = side ? X + Q.dx * (r + 3) : X + r + 3, tw = ctx.measureText(P.name).width, fs = parseFloat(ctx.font);
      // (over its own port; of several close together, a mirror's tip, piezo and turn, the lowest one's under it and one between beside it)
      const near = q => side && Math.abs(sx(q.x) - X) < 30 && Math.abs(sy(q.y) - Y) < 2 * PORT_PX + 3, above = X_AT.some(q => near(q) && sy(q.y) < Y - 1), below = X_AT.some(q => near(q) && sy(q.y) > Y + 1);
      // (a jack on a housing: its name on the housing, in an ink that reads there, or clear of it)
      const J = body && jackName(X, Y, r, [Q.dx, -Q.dy], tw, fs, body, X_AT.filter(q => q !== X_AT[k]).map(q => [sx(q.x), sy(q.y)]));
      if (J) {
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        bodyText(J.on ? housingInk(el) : selInk(0.8), P.name, J.x, J.y + fs / 2);
        keepOffLabel({ x: J.x, y: J.y, w: tw, h: fs + 1 });
        ctx.restore(); return;
      }
      const ty = side ? Y + (!above ? -3 : below ? fs / 2 : 3 + fs) : Y - Q.dy * (r + 4);
      ctx.fillText(P.name, tx, ty);
      keepOffLabel({ x: ctx.textAlign === 'right' ? tx - tw : tx, y: side ? ty - fs : ty - fs / 2, w: tw, h: fs + 1 });   // the part's name steps out of its way
      ctx.restore();
    }
  });
}
/* the chopper: its blade across the beam (filled grey where it blocks, open where the slots let light by,
   a slot over the beam as on the bench, the slots its duty of each period) and its motor */
function elecDrawChopper(el, sel) {
  // the wheel edge on: a thin solid plate across the beam, the gap the beam is passing through left open (the bench
  // shows it open); its motor a housing at the end
  const f = frame(el), L = el.length / 2, k = 1 / V().scale, t = Math.max(0.5, 2 * k);
  const g = L * clamp((el.duty || 50) / 100, 0.05, 0.95) * 0.5;
  for (const [a, b] of [[-L, -g], [g, L]]) { pathLocal(f, [[-t, a], [t, a], [t, b], [-t, b]], true); ctx.fillStyle = '#3a4147'; ctx.fill(); ctx.strokeStyle = sel ? selInk() : '#c8cdd2'; ctx.lineWidth = sel ? 2.2 : 1.1; ctx.stroke(); }
  pathLocal(f, [[-5, -L - CHOP_HUB], [3, -L - CHOP_HUB], [3, -L - 0.6], [-5, -L - 0.6]], true);
  ctx.fillStyle = '#737e86'; ctx.fill(); ctx.strokeStyle = sel ? selInk() : '#c8cdd2'; ctx.lineWidth = sel ? 2.2 : 1.1; ctx.stroke();
}
function elecChopperPanel(el) {
  panel.append(h('h3', null, 'Optical chopper'));
  panel.append(h('div', { class: 'rt-rows' }, param('Frequency (Hz)', el, 'f'), param('Open (% of cycle)', el, 'duty'),
    param('Phase (°)', el, 'phase'), param('Diameter (mm)', el, 'length')));
  panel.append(readoutBox('chopper'));
  panel.append(h('p', { style: 'margin-top:0.6rem' }, 'A slotted wheel across the beam: open for the first part of each cycle, shut for the rest, with sharp edges. The bench shows it open, and one of 5 Hz or slower opening and shutting once played; photodetectors behind it see the chopped light in their Signal views. Its phase is when in the cycle it opens, against the start of the generators\u2019 cycles (t = 0): 0\u00b0 opens at t = 0, 90\u00b0 a quarter of a cycle later. It matters only against something else on the same clock (another chopper, a generator\u2019s drive); a lock-in referenced to this chopper\u2019s own ref output sees no change, its reference shifting with it.' +
    ' Its ref output is 0 to 5 V, rising as it opens: wire it to a lock-in\u2019s reference.'));
}
/* how quickly a drive is followed (ACT_RESP: a pole, a resonance and its Q; nothing set, at once), as rows */
const ACT_LABEL = { fmBw: 'Tuning bandwidth (Hz)', fmF0: 'Tuning resonance (Hz)', fmQ: 'Its Q', modBw: 'Modulation bandwidth (Hz)', rfBw: 'RF bandwidth (Hz)',
  steerF0: 'Mount resonance (Hz)', steerQ: 'Its Q', piezoF0: 'Piezo resonance (Hz)', piezoQ: 'Its Q', retBw: 'Bandwidth (Hz)' };
const actRows = (el, keys) => keys.map(k => param(ACT_LABEL[k], el, k, { wide: true }));
/* why a wire let go over a part joined nothing (ui/pointer.js), from: the port it came from; and where an input of the part's
   is had by a tick in its panel (elecOpticPanel), which tick */
export function noPortSays(el, from) {
  const want = ELEC.dirOf(from) === 'in' ? 'out' : 'in', word = want === 'in' ? 'input' : 'output', P = portsOf(el).filter(q => q.elec);
  if (P.some(q => q.elec === want || q.elec === 'io')) return 'Let the wire go on ' + el.name + '\u2019s ' + word + ' itself: the dot at its edge';
  const tick = want === 'out' ? '' : el.type === 'waveplate' && !el.mod ? 'Set by a signal' : isLaser(el) && !(el.mmw && el.mmw.tx === 'up') ? 'External control' : el.type === 'mirror' && !el.film && !el.metal && !el.retro ? 'Steered by signals' : '';
  return el.name + ' has no ' + word + ' for a wire' + (tick ? '. For one, tick \u201c' + tick + '\u201d under Electronics in its Setup' : '');
}
/* on a bench with no electronics, what an input for a voltage needs before it does anything (on: the part has the input already);
   (its class keeps it here, a long note of class 'note' alone going to About) */
function needsVolts(on) {
  if (project.elements.some(e => e.type === 'elec')) return;
  panel.append(h('p', { class: 'note rt-needs', 'data-needs': 'volts' }, (on ? 'It needs a voltage: wire' : 'It needs a voltage. Tick it, then wire') + ' a DC source or a signal generator, from the Circuits parts, to its input.'));
}
/* an optical part's electrical settings and ports, in its panel */
function elecOpticPanel(el) {
  const X = elecExtra(el);
  const steerable = el.type === 'mirror' && !el.film && !el.metal && !el.retro;
  if (el.type === 'chopper') { panel.append(...driveSection(el)); return; }
  const plate = el.type === 'waveplate' && !el.mod;
  if (!X.length && !isLaser(el) && !steerable && !plate) return;
  if (!isLaser(el) && !steerable && !plate) panel.append(h('h3', null, 'Electronics'));   // a laser's, and a mirror's, has its tickbox first
  const rows = h('div', { class: 'rt-rows' });
  let what = '';
  if (isDet(el)) {
    // (a free-space or fibre one is a Photodiode or a Photodetector, as it was put on the bench; a chip's chooses)
    if (el.type === 'pic') rows.append(selectField('Output', [['tia', 'Voltage, amplified'], ['diode', 'Photocurrent, no amplifier']],
      () => el.diode ? 'diode' : 'tia', v => { if (v === 'diode') el.diode = true; else delete el.diode; }, { wide: true }));
    what = 'Its out port carries what it reads to the electronics: ' + (el.diode ? 'the photocurrent (amps), for a TIA or a scope; ' : 'the amplifier’s output (volts); ') +
      'drives on the bench (a chopper, a laser’s modulation, an AOM or EOM) move it as the light follows them.';
 } else if (isLaser(el) && !(el.mmw && el.mmw.tx === 'up')) {
    const tick = h('input', { type: 'checkbox' });
    tick.checked = !!el.ext;
    tick.addEventListener('change', () => {
      checkpoint();
      if (tick.checked) el.ext = true;
      else {
        // its inputs go, and the wires to them
        const n = portsOfOptic(el).length;
        project.fibres = (project.fibres || []).filter(F => !(F.wire && F.b[0] === el.id && F.b[1] >= n));
        delete el.ext;
      }
      changed(true);
    });
    panel.append(h('h3', null, 'Electronics'));
    panel.append(h('label', { class: 'rt-check' }, tick, 'External control: modulation inputs for its power and frequency'));
    needsVolts(el.ext);
    if (!el.ext) return;
    rows.append(param('Power modulation (%/V)', el, 'modk'), param('Frequency tuning (GHz/V)', el, 'fmk'), ...actRows(el, ['modBw', 'fmBw', 'fmF0', 'fmQ']));
    what = 'Its mod input sets the power: P = P₀ (1 + m v), never below zero. Its fm input tunes its frequency: Δν = k v (its wavelength shortens as the frequency rises), so a cell’s line, a cavity or an etalon turns it into a change in power.';
  } else if (plate) {
    // a waveplate set by a signal
    const tick = h('input', { type: 'checkbox' });
    tick.checked = !!el.driven;
    tick.addEventListener('change', () => {
      checkpoint();
      if (tick.checked) { el.driven = true; if (el.retK === undefined) el.retK = 0.1; }
      else {
        // its input goes, and the wire to it
        const n = portsOfOptic(el).length;
        project.fibres = (project.fibres || []).filter(F => !(F.wire && F.b[0] === el.id && F.b[1] >= n));
        delete el.driven; delete el.retK; delete el.retBw;
      }
      changed(true);
    });
    panel.append(h('h3', null, 'Electronics'));
    panel.append(h('label', { class: 'rt-check' }, tick, 'Set by a signal (liquid crystal)'));
    needsVolts(el.driven);
    if (!el.driven) return;
    rows.append(param('Change per volt (waves/V)', el, 'retK', { wide: true }), ...actRows(el, ['retBw']));
    if (ELEC.drivesOf(el).length) {
      const now = h('p', { class: 'note wide' });
      bindSync(now, () => { const r = ELEC.retardNow(el); now.textContent = 'Now ' + (+r.toPrecision(5)) + ' waves, a phase delay of ' + (+(360 * r).toPrecision(5)) + '\u00b0, with its signal.'; });
      rows.append(now);
    }
    what = 'Its retard input adds its change per volt times the voltage to the retardance, whatever its axis: between crossed polarisers with its axis at 45\u00b0 it is a variable attenuator. A liquid crystal takes milliseconds to follow, which its Bandwidth sets.';
  } else if (steerable) {
    // a mirror steered by a signal, or standing on a piezo
    const tick = h('input', { type: 'checkbox' });
    tick.checked = !!el.steer;
    tick.addEventListener('change', () => {
      checkpoint();
      if (tick.checked) { el.steer = true; if (el.steerK === undefined) el.steerK = 1; }
      else {
        // its inputs go, and the wires to them (a piezo's input after them moves up)
        const n = portsOfOptic(el).length, X0 = elecExtra(el), gone = new Set(X0.map((P, k) => P.name === 'turn' || P.name === 'tip' ? n + k : -1));
        project.fibres = (project.fibres || []).filter(F => !(F.wire && F.b[0] === el.id && gone.has(F.b[1])))
          .map(F => (F.wire && F.b[0] === el.id && F.b[1] >= n ? Object.assign({}, F, { b: [F.b[0], F.b[1] - [...gone].filter(g => g >= 0 && g < F.b[1]).length] }) : F));
        delete el.steer; delete el.steerK;
      }
      changed(true);
    });
    panel.append(h('h3', null, 'Electronics'));
    panel.append(h('label', { class: 'rt-check' }, tick, 'Steered by signals (a galvo or piezo mirror): turn and tip inputs'));
    // a piezo behind it: its piezo input moves it along its normal
    const pz = h('input', { type: 'checkbox' });
    pz.checked = !!el.piezo;
    pz.addEventListener('change', () => {
      checkpoint();
      if (pz.checked) { el.piezo = true; if (el.piezoK === undefined) el.piezoK = 20; }
      else {
        const n = portsOfOptic(el).length, k = elecExtra(el).findIndex(P => P.name === 'piezo');
        project.fibres = (project.fibres || []).filter(F => !(F.wire && F.b[0] === el.id && F.b[1] === n + k)).map(F => (F.wire && F.b[0] === el.id && F.b[1] > n + k ? Object.assign({}, F, { b: [F.b[0], F.b[1] - 1] }) : F));
        delete el.piezo; delete el.piezoK; delete el.piezoF0; delete el.piezoQ;
      }
      changed(true);
    });
    panel.append(h('label', { class: 'rt-check' }, pz, 'On a piezo: a piezo input that moves it along its normal'));
    needsVolts(el.steer || el.piezo);
    if (el.piezo) rows.append(param('Piezo (nm/V)', el, 'piezoK', { wide: true }), ...actRows(el, ['piezoF0', 'piezoQ']));
    if (!el.steer) {
      if (!el.piezo) return;
      panel.append(rows);
      panel.append(h('p', { class: 'note', style: 'margin-top:0.4rem' }, 'Its piezo input moves the mirror along its normal by k v (toward the light it faces for v > 0), so a cavity it closes changes length. With a resonance set, the mirror follows the drive as a driven oscillator would.'));
      return;
    }
    rows.append(param('Turn (°/V)', el, 'steerK', { wide: true }), ...actRows(el, ['steerF0', 'steerQ']));
    if (ELEC.drivesOf(el).length) {
      const now = h('p', { class: 'note wide', id: 'steerNow' }), fmt = v => (v >= 0 ? '+' : '\u2212') + (+Math.abs(v).toPrecision(4)) + '\u00b0';
      bindSync(now, () => { const [pa, pt] = ELEC.steerPose(el); now.textContent = 'Now ' + fmt(pa) + ' turned, ' + fmt(pt) + ' tipped from the angle and tip set above.'; });
      rows.append(now);
    }
    what = 'Its turn input turns the mirror in the bench plane about its centre and its tip input tips it out of the plane, each by θ = k v; the reflected beam turns by twice that. The Angle and Tip above are where it rests, at 0 V.';
  } else {
    if (X.some(P => P.elec === 'in')) needsVolts(true);
    const key = isLaser(el) ? 'modk' : el.kind === 'aom' || el.type === 'aom' ? 'vsat' : 'vpi';
    rows.append(param({ modk: 'Modulation (%/V)', vsat: 'RF in for full efficiency (V)', vpi: 'Vπ (V)' }[key], el, key, { wide: true }), ...actRows(el, key === 'vsat' ? ['rfBw'] : key === 'vpi' ? ['modBw'] : []));
    what = { modk: 'Its mod input sets the power: P = P₀ (1 + m v), never below zero.',
      vsat: 'Its rf input sets the RF level: the diffracted share is the efficiency set times sin²(π v / 2 V_full), so 0 V diffracts nothing.',
      vpi: el.emode === 'amplitude' ? 'Its mod input adds to the bias: v = Vπ moves it 180°.' : 'Its ' + ((X.find(P => P.elec === 'in') || {}).name || 'mod') + ' input adds a phase of π v / Vπ to the light through it (seen where it interferes).' }[key];
  }
  if (rows.childNodes.length) panel.append(rows);              // (a detector has no settings here: with no drive either, no heading over nothing)
  panel.append(...driveSection(el));
  panel.append(h('p', { class: 'note', style: 'margin-top:0.4rem' }, what + (isDet(el) ? '' : ' The settings here are where it rests; the bench shows it where its drive puts it.')
    + ' Steady state shows what its cycle averages to; Live and Slow motion, at the bench’s foot, show it moving.'));
}

export const ELEC_UI = {
  draw: elecDraw,
  panelFor: elecPanelFor,
  wirePanel: elecWirePanel,
  drawExtras: elecDrawExtras,
  drawChopper: elecDrawChopper,
  chopperPanel: elecChopperPanel,
  opticPanel: elecOpticPanel, servoHead, ownDrive,
  instrument: instrumentSection,
  api: {
  signal(name, j) {
    const el = project.elements.find(e => e.name === name);
    let S = null;
    if (el && el.type === 'elec') S = signalOf(el, j || 0);
    else if (el) {                                         // an optical part's j-th electrical output
      const X = elecExtra(el), o = X.map((P, k) => [P, k]).filter(([P]) => P.elec === 'out')[j || 0];
      S = o ? solve().out.get(pkey(el.id, portsOf(el).length - X.length + o[1])) || null : null;
    }
    if (S && S.refused) return Object.assign({ refused: S.refused, unit: S.unit }, S.pending ? { pending: true } : {});
    return S && { dc: S.dc, unit: S.unit, tones: S.tones.map(t => ({ f: t.f, amp: Math.hypot(t.re, t.im), ph: Math.atan2(t.im, t.re) })), psd: f => elecPsdAt(S, f), rms: (f1, f2) => elecNoiseRms(S, f1, f2) };
  },
  notes(name) { const el = project.elements.find(e => e.name === name); return el ? solve().warn.get(el.id) || [] : null; },
  // a servo's loop as solved (null while it is worked out): its end, its run in time and its loop gain
  loop(name) { const el = project.elements.find(e => e.name === name), L = el && el.kind === 'servo' ? loopOf(el) : null; return L ? JSON.parse(JSON.stringify(L, (k, v) => ArrayBuffer.isView(v) ? Array.from(v) : v)) : null; },
  lockin(name) { const el = project.elements.find(e => e.name === name); const L = el && solve().lock.get(el.id); return L ? Object.assign({}, L, { outX: undefined, outY: undefined }) : null; },
  scope(name) { const el = project.elements.find(e => e.name === name), cv = document.createElement('canvas'); document.body.append(cv); const T = drawScope(cv, el); cv.remove(); return T.map(t => t && { v: t.v ? Array.from(t.v) : null, rows: t.rows || null, sd: t.sd, band: t.band, range: t.range }); },
  // one of a scope's measurements (SCOPE_MEAS, or phase and delay) of a channel, as its front reads it: { v, unit } or null
  measure(name, kind, ch) { const el = project.elements.find(e => e.name === name), C = scopeSignals(el), i = (ch || 1) - 1; return INST.measureOne(kind, C[i], C[1 - i]); },
  spectrum(name) { const el = project.elements.find(e => e.name === name), cv = document.createElement('canvas'); document.body.append(cv); const R = drawSpectrum(cv, el); cv.remove(); return R.tones; },
},
};

/* what is drawn inside a box or circle, turned half round when the part is (its angle past
   90 degrees either way), so it never reads upside down; the outline and leads turn with the part */
export let FLIP = false;

const inner = (c, fn) => { if (!FLIP) return fn(); c.save(); c.rotate(Math.PI); fn(); c.restore(); };
