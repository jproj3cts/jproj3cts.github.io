import { isLedChip } from '../core/led-chip.js';
import { diodesOf, facesOf, isPair, pairK } from '../core/det-pair.js';
import { pdGain, pdLimit } from '../core/pd-model.js';
import { TEST_MODE } from '../../../shared/core/runtime.js';
import { clamp } from '../../../shared/core/limits.js';
import { hooks } from '../core/hooks.js';
import { STUDY } from '../core/study.js';
import { fmtHz, fmtHzApart } from '../core/format.js';
import { C_MM, MODS } from '../core/modulators.js';
import { JOINT_NMAX, clockAt, clockGrid, clocksOf, commonF0, drawFactors, leastIn, mostIn, recipeFrom, recipeIs, recipeOf, sigRange, spanIs, spanMade, spanOf, spanOn, waveIs, waveOf } from '../core/waveform.js';
import { CLOCKS_MOST, placeIn, seriesOf, togetherAt, waveFrom, waveMake, wavePack, waveJoin, waveThrough, waveUnpack } from '../core/many-clocks.js';
import { byWave, clampMoments, curveWave, heldWave, poleWave, stdPdf, stdPhi, sumWave, throughWave, waveAt } from '../core/wave-at.js';
import { SB_MAX, combLost, driveMean, elecFft } from '../core/fastdrive.js';
import { hornGeom, manyColours, pdResp, responsivity, rfBeam } from '../core/rf.js';
import { num } from '../core/maths.js';
import { splitRoot } from '../core/coherence.js';
import { V, nextName, project } from '../state/project.js';
import { CLOCK, clockShown, driveRuns, driveTime, LOCK_ID, LOCK_ROUND, viewTime } from '../state/clock.js';
import { VSRC, beamOn, benchNms, detR, getEl, lightMode, normElement, setVSRC, srcBody } from '../state/elements.js';
import { makeSurf } from '../core/geometry.js';
import {
  lastTrace, lastTraceKey, lastTraceMs, loadGen, setLastTrace, setLastTraceKey, setLastTraceMs, traceAnswers, traceKeyNow, traceKeyRestNow, traceScene,
  traceSceneRaw, sourceMw, quickHeld, inOrder, lineMw } from './trace.js';
import { QPD_CH, detectorReading, notRead, qpdOut, readingKey, rfCoupling, scatLight } from './fibre-face.js';
import { FC_H, FC_W, fcDepth, fcFit, netPower, pkey, portName, portsOf } from './fibre.js';
import { netFit, netPlace, netSwitched } from '../core/net-size.js';
import { detHoused, detJacks } from '../core/det-housing.js';
import { laserHoused, laserJacks } from '../core/laser-housing.js';
import { modBlockH, modHAt, modNAt, modStatus } from './mods.js';
import { netPdReading, pdNetMa, pdNetMw, pdSignal, qpdTones, toneSum } from './detector.js';
import { diffCache, popScreenPrep } from './diffraction.js';
import { findCavities } from './cavity.js';
import { chipOf } from './pic.js';
import { answersGen, cavitiesOff, detFieldGen, detFieldKept, detFieldKey, detectorField, statsCache } from './pd-cavity.js';
import { popRun } from './beam-tree.js';
import { binCache } from './screen-stats.js';
import { cdiv, cmul } from '../../../shared/core/numeric.js';
import { besselJn } from '../core/special.js';
import { compileSignalFunction } from '../core/mask.js';
import { digest } from '../core/digest.js';
import { driveReachOf } from './drive-reach.js';
import { inLook } from './one-look.js';
import { lockLevel, lockNow, lockPort, loopAtRest, loopGen, loopLast, loopLeft, loopOf, loopSeeds, loopStand, loopState, loopSystem, notHeld, shareSaid, tipsSaid } from './loop.js';

export const ELEC_YELLOW = '#f2c14e';
export const DARK = '#2b2617';
export const INK = '#f7e2a6';
const W_BOX = 14;
export const PITCH = 4.5;
export const CUSTOM_DC_TYPES = {
  V: { label: 'Voltage', variable: 'voltageV' },
  A: { label: 'Current', variable: 'currentA' },
};
export const CUSTOM_DC_MAX = 2048;
const CUSTOM_DC_KEEP = 100000;   // the most of an over-long body a file may carry (it does not run until shortened)
const choice = (...v) => v;
/* an oscilloscope's measurements: a quantity of one channel (its key ends in the channel's number), or between the two */
export const SCOPE_MEAS = [['freq', 'Frequency'], ['per', 'Period'], ['vpp', 'Peak to peak'], ['max', 'Maximum'], ['min', 'Minimum'], ['mean', 'Mean'],
  ['rms', 'RMS'], ['rise', 'Rise time'], ['fall', 'Fall time'], ['duty', 'Duty cycle']];
const SCOPE_MEAS_CHOICES = [['off', 'Off'], ...SCOPE_MEAS.flatMap(([k, t]) => [1, 2].map(i => [k + i, t + ', Ch' + i])), ['phase', 'Phase, Ch2 behind Ch1'], ['delay', 'Delay, Ch2 behind Ch1']];
const ONOFF = choice(['on', 'On'], ['off', 'Off']), COUPLING = choice(['dc', 'DC'], ['ac', 'AC'], ['gnd', 'GND']);
// each part: its label and tag, its inputs and outputs (names), its settings [key, label, default, choices]
export const ELEC_KINDS = {
  // (an instrument's OUTPUT key: off, its output carries nothing; on, as every old bench had it)
  dc: { label: 'DC source', tag: 'DC', ins: [], outs: ['out'], params: [['v', 'Voltage (V)', 1], ['out', 'Output', 'on', ONOFF]] },
  sig: { label: 'Signal generator', tag: 'SIG', ins: [], outs: ['out', 'sync'],
    params: [['wave', 'Waveform', 'sine', choice(['sine', 'Sine'], ['square', 'Square'], ['triangle', 'Triangle'], ['pulse', 'Pulse'], ['noise', 'Noise'])],
      ['f', 'Frequency (Hz)', 1000], ['amp', 'Amplitude (peak) (V)', 1], ['offset', 'Offset (V)', 0], ['phase', 'Phase (°)', 0], ['duty', 'Duty (%)', 50],
      ['nbw', 'Noise bandwidth (Hz)', 1e6, null, el => el.wave === 'noise'],
      // its internal modulation of its own output (modn: a part's "mod" is a mod's own, see Mods): amplitude (a depth) or frequency (a deviation), at a modulation frequency
      ['modn', 'Modulation', 'off', choice(['off', 'Off'], ['am', 'AM'], ['fm', 'FM'])],
      ['mfreq', 'Modulation frequency (Hz)', 100, null, el => el.modn !== 'off'], ['mdepth', 'AM depth (%)', 100, null, el => el.modn === 'am'],
      ['mdev', 'FM deviation (Hz)', 100, null, el => el.modn === 'fm'],
      ['out', 'Output', 'on', ONOFF], ['outsync', 'Sync output', 'on', ONOFF]] },
  noise: { label: 'Noise source', tag: 'NOISE', ins: [], outs: ['out'], params: [['psd', 'Density (nV/√Hz)', 100], ['bw', 'Bandwidth (Hz)', 1e6], ['out', 'Output', 'on', ONOFF]] },
  amp: { label: 'Amplifier', tag: 'AMP', ins: ['in'], outs: ['out'],
    params: [['gain', 'Gain (V/V)', 10], ['bw', 'Bandwidth (Hz)', 1e6], ['en', 'Input noise (nV/√Hz)', 5], ['vmax', 'Output limit (V)', 10]] },
  tia: { label: 'Transimpedance amplifier', tag: 'TIA', ins: ['in'], outs: ['out'],
    params: [['gain', 'Gain (V/A)', 1e5], ['bw', 'Bandwidth (Hz)', 1e5], ['inoise', 'Input noise (pA/√Hz)', 1], ['vmax', 'Output limit (V)', 10]] },
  lpf: { label: 'Low-pass filter', tag: 'LPF', ins: ['in'], outs: ['out'], params: [['fc', 'Corner (Hz)', 1e4], ['order', 'Order', 1, choice([1, '1'], [2, '2'], [3, '3'], [4, '4'])]] },
  hpf: { label: 'High-pass filter', tag: 'HPF', ins: ['in'], outs: ['out'], params: [['fc', 'Corner (Hz)', 100], ['order', 'Order', 1, choice([1, '1'], [2, '2'], [3, '3'], [4, '4'])]] },
  bpf: { label: 'Band-pass filter', tag: 'BPF', ins: ['in'], outs: ['out'], params: [['f0', 'Centre (Hz)', 1000], ['bw', 'Bandwidth (Hz)', 100], ['order', 'Order', 1, choice([1, '1'], [2, '2'], [3, '3'], [4, '4'])]] },
  att: { label: 'Attenuator', tag: 'ATT', ins: ['in'], outs: ['out'], params: [['db', 'Attenuation (dB)', 10]] },
  biastee: { label: 'Bias tee', tag: 'BIAS-T', ins: ['rf', 'dc'], outs: ['rf+dc'], params: [['fc', 'Corner (Hz)', 1e4]] },
  comp: { label: 'Comparator', tag: 'COMP', ins: ['in'], outs: ['out'], params: [['thr', 'Threshold (V)', 0], ['vhi', 'Output high (V)', 5], ['vlo', 'Output low (V)', 0]] },
  custom: { label: 'Custom component', tag: 'f(x)', ins: ['in'], outs: ['out'], params: [] },
  mixer: { label: 'Mixer', tag: '×', ins: ['a', 'b'], outs: ['out'], params: [['k', 'Gain (1/V)', 1]] },
  sum: { label: 'Summing junction', tag: 'Σ', ins: ['a', 'b'], outs: ['out'], params: [['ga', 'Gain, a', 1], ['gb', 'Gain, b', 1]] },
  node: { label: 'Node', tag: '', ins: ['in'], outs: ['out'], params: [] },
  scope: { label: 'Oscilloscope', tag: 'SCOPE', ins: ['ch1', 'ch2'], outs: [], front: [0.57, 0.725, 0.9, 0.38],
    // (its external trigger input, and its probe compensation output: a 1 kHz square, 0 to 3 V)
    late: [['ext trig', 'in'], ['probe comp', 'out']],
    params: [['mode', 'Mode', 'normal', choice(['normal', 'With the bench'], ['hold', 'Normal'], ['roll', 'Roll'])], ['span', 'Time span (s; 0: auto)', 0.005],
      ['v1div', 'Ch1 per division (0: auto)', 0], ['v1off', 'Ch1 offset', 0], ['v2div', 'Ch2 per division (0: auto)', 0], ['v2off', 'Ch2 offset', 0],
      // (its trigger: free running, the trace from t = 0 as before; or from where its source channel (the other if that one is
      // open) crosses the level; and the trace's start that far after the trigger, its horizontal position)
      ['trig', 'Trigger', 'free', choice(['free', 'Free run'], ['rise', 'Rising edge'], ['fall', 'Falling edge'])], ['tlev', 'Trigger level (V)', 0],
      ['tsrc', 'Trigger source', 'ch1', choice(['ch1', 'Ch1'], ['ch2', 'Ch2'], ['ext', 'Ext trig input'])], ['hpos', 'Delay after the trigger (s)', 0],
      // (Auto runs free when nothing triggers it; Normal draws only a triggered trace)
      ['tmode', 'Trigger mode', 'auto', choice(['auto', 'Auto'], ['normal', 'Normal'])],
      // each channel shown or not, and inverted or not; the screen as time or as Ch2 against Ch1
      ['s1', 'Ch1 shown', 'on', choice(['on', 'On'], ['off', 'Off'])], ['s2', 'Ch2 shown', 'on', choice(['on', 'On'], ['off', 'Off'])],
      ['inv1', 'Ch1 inverted', 'off', choice(['off', 'Off'], ['on', 'On'])], ['inv2', 'Ch2 inverted', 'off', choice(['off', 'Off'], ['on', 'On'])],
      ['xy', 'Display', 'yt', choice(['yt', 'Y against time'], ['xy', 'XY (Ch2 against Ch1)'])],
      // its cursors: two lines across time or up a channel's volts, each a fraction of the screen
      ['cur', 'Cursors', 'off', choice(['off', 'Off'], ['time', 'Time'], ['volt', 'Volts'])], ['csrc', 'Cursors on', 'ch1', choice(['ch1', 'Ch1'], ['ch2', 'Ch2'])],
      ['ca', 'Cursor A (fraction of the screen)', 0.3], ['cb', 'Cursor B (fraction of the screen)', 0.7],
      // its measurements: up to four, each a quantity of a channel
      ...[1, 2, 3, 4].map(i => ['m' + i, 'Measurement ' + i, 'off', SCOPE_MEAS_CHOICES]),
      ['fftsrc', 'FFT of', 'ch1', choice(['ch1', 'Ch1'], ['ch2', 'Ch2'])],
      ['meas', 'Measurements', 'off', choice(['off', 'Off'], ['on', 'On its screen'])],
      // each channel's input coupling; its 20 MHz bandwidth limit; averaging; a third trace worked out from the two
      ['c1', 'Ch1 coupling', 'dc', COUPLING], ['c2', 'Ch2 coupling', 'dc', COUPLING],
      ['bwl', 'Bandwidth limit', 'off', choice(['off', 'Off (100 MHz)'], ['on', '20 MHz'])],
      ['avg', 'Averages', 1, choice([1, '1 (none)'], [4, '4'], [16, '16'], [64, '64'], [256, '256'])],
      ['math', 'Math trace', 'off', choice(['off', 'Off'], ['add', 'Ch1 + Ch2'], ['sub', 'Ch1 − Ch2'], ['mul', 'Ch1 × Ch2'], ['fft', 'FFT'])]] },
  spec: { label: 'Spectrum analyser', tag: 'SPEC', ins: ['in'], outs: [],
    params: [['scale', 'Frequency axis', 'log', choice(['log', 'Log'], ['linear', 'Linear'])], ['rbw', 'Resolution bandwidth (Hz)', 10],
      ['fmin', 'From (Hz; 0: auto)', 10], ['fmax', 'To (Hz; 0: auto)', 1e6], ['dbdiv', 'dB per division (0: auto)', 0], ['ref', 'Top (dB)', 0],
      ['mkr', 'Marker', 'off', choice(['off', 'Off'], ['peak', 'On the highest peak'])],
      ['atten', 'Input attenuator', 'auto', choice(['auto', 'Auto'], ...[0, 10, 20, 30, 40, 50, 60, 70].map(a => [a, a + ' dB']))]] },
  lockin: { label: 'Lock-in amplifier', tag: 'LOCK-IN', ins: ['signal', 'ref'], outs: ['x', 'y'],
    params: [['harm', 'Harmonic', 1], ['phase', 'Phase (°)', 0], ['tau', 'Time constant (s)', 0.1],
      ['slope', 'Slope', 2, choice([1, '6 dB/oct'], [2, '12 dB/oct'], [3, '18 dB/oct'], [4, '24 dB/oct'])],
      ['couple', 'Input coupling', 'dc', choice(['dc', 'DC'], ['ac', 'AC'])],
      // its input: A, A − B (B its second connector), or a current through its own transimpedance gain
      ['input', 'Input', 'a', choice(['a', 'A'], ['amb', 'A − B'], ['i6', 'I (1 MΩ)'], ['i8', 'I (100 MΩ)'])],
      // its sensitivity: the X or Y that puts 10 V on its output; 0 (as old benches have it), the outputs carry X and Y themselves
      ['sens', 'Sensitivity, full scale (V or A; 0: outputs carry X and Y)', 0],
      ['refsrc', 'Reference', 'ext', choice(['ext', 'External (ref input)'], ['int', 'Internal oscillator'])],
      ['fint', 'Internal frequency (Hz)', 1000, null, el => el.refsrc === 'int'], ['samp', 'Sine out (V rms)', 1]],
    // (its second input, B, and its SINE OUT, after its outputs: so the ports of a bench saved before them keep their numbers)
    late: [['b', 'in'], ['sine out', 'out']] },
  // a bulkhead connector to another tab: what goes in here comes out of its partner's output, and the other way
  // (one connector on the bench, see portList; its ins and outs here as a node's, for the solver)
  thru: { label: 'Electrical feedthrough', tag: '⇄', ins: ['in'], outs: ['out'], params: [] },
  daq: { label: 'DAQ (ADC)', tag: 'DAQ', ins: ['in'], outs: ['out'],
    params: [['rate', 'Sample rate (S/s)', 1e4], ['bits', 'Bits', 16], ['range', 'Range, ± (V)', 10]] },
  // a servo controller: its error is its input less the setpoint (the set knob plus its set input), and its output the
  // PID of that, from an integrator that stops at its limit, held to its output range and through its own bandwidth.
  // Round a loop through the light it is solved in time (engines/loop.js); anywhere else it is a block like the others
  servo: { label: 'Servo (PID)', tag: 'PID', ins: ['in', 'set'], outs: ['out'],
    params: [['lock', 'Loop', 'on', choice(['on', 'Engaged'], ['off', 'Open (output at its offset)'])], ['sign', 'Sign', 1, choice([1, '+'], [-1, '\u2212'])],
      ['sp', 'Setpoint (V)', 0], ['kp', 'Proportional gain (V/V)', 1], ['ki', 'Integral gain (1/s)', 1000], ['kd', 'Derivative gain (s)', 0],
      ['fd', 'Derivative roll-off (Hz)', 1e5, null, el => el.kd !== 0], ['ilim', 'Integrator limit (V)', 10],
      ['voff', 'Output offset (V)', 0], ['vmin', 'Output, lowest (V)', -10], ['vmax', 'Output, highest (V)', 10], ['bw', 'Output bandwidth (Hz)', 1e6],
      ['ton', 'Engages at (s)', 0], ['tsim', 'Loop solved for (s)', 0.01], ['dt', 'Time step (s; 0: auto)', 0]] },
};
/* ---------- a part's box and ports ----------
   Inputs down the left, outputs down the right, at a fixed pitch; the box as tall as the
   side with more of them. Ports carry elec: 'in' or 'out'. */
const lateOf = (K, d) => (K.late || []).filter(q => q[1] === d);
const rows = K => Math.max(1, K.ins.length + lateOf(K, 'in').length, K.outs.length + lateOf(K, 'out').length);
/* a part's port numbers: its inputs, its outputs, then those it gained later (K.late), so a saved wire keeps its port */
const lateIx = (K, name) => K.ins.length + K.outs.length + (K.late || []).findIndex(q => q[0] === name);
export const boxH = K => Math.max(9, rows(K) * PITCH + 2.5);
const side = (n, i) => (i - (n - 1) / 2) * PITCH;
export const NODE_R = 1.2;
export const NODE_PORT = 4;                          // a node's ring (mm) and its port at the centre (px)
/* a part's real size (core/net-size.js): an instrument's case, its symbol scaled into it; a block its symbol's */
export const elecFit = el => netFit(el, W_BOX, boxH(ELEC_KINDS[el.kind]));
export const portList = el => {
  const P = portList0(el), F = el.kind === 'node' ? null : elecFit(el);
  if (!(F && F.T)) return P;
  // an instrument's connectors on its front panel, as a benchtop one's are: in a row towards its right, inputs then outputs,
  // the last FRONT_PORT_END of the way out from the middle (the keys to their left)
  if (F.T.style === 'case') {
    // (in the order of their places: a later input beside the one it goes with, a later output after the outputs)
    // (or, where its kind says, each under the controls it goes with: a scope's inputs under their channels' knobs; K.front the
    // fraction of the way across its front)
    const K = ELEC_KINDS[el.kind];
    if (K && K.front) return P.map((p, i) => Object.assign({}, p, { x: F.len * (K.front[i] - 0.5), y: -F.depth / 2, dx: 0, dy: -1 }));
    const n = P.length, step = Math.min(0.16, 0.5 / Math.max(1, n - 1)), rank = P.map((p, i) => i).sort((a, b) => (P[a].ord ?? a) - (P[b].ord ?? b));
    return P.map((p, i) => { const r = rank.indexOf(i); return Object.assign({}, p, { x: F.len / 2 * (FRONT_PORT_END - (n - 1 - r) * step), y: -F.depth / 2, dx: 0, dy: -1 }); });
  }
  return P.map(p => netPlace(F, W_BOX, p));
};
const FRONT_PORT_END = 0.76;
const portList0 = el => {
  const K = ELEC_KINDS[el.kind];
  if (el.kind === 'node') return [{ x: 0, y: 0, dx: 0, dy: 0, elec: 'io' }];          // one point: a wire in, two out (a BNC tee: three cables)
  // a feedthrough: one connector, as a node's (a signal wired in on either tab, any number of wires out on both)
  if (el.kind === 'thru') return [{ x: -W_BOX / 2, y: 0, dx: -1, dy: 0, elec: 'io' }];
  if (el.kind === 'custom') return [
    { x: -W_BOX / 2, y: 0, dx: -1, dy: 0, elec: 'in', name: 'in (' + (el.customDC.input || 'None') + ')' },
    { x: W_BOX / 2, y: 0, dx: 1, dy: 0, elec: 'out', name: 'out (' + (el.customDC.output || 'None') + ')' },
  ];
  const li = lateOf(K, 'in'), lo = lateOf(K, 'out'), ni = K.ins.length + li.length, no = K.outs.length + lo.length;
  // (a later input sits just after the input it goes with, its k-th after the k-th; a later output after the outputs)
  const lin = K.ins.flatMap((_, i) => [i, ...(i < li.length ? [-1 - i] : [])]).concat(li.slice(K.ins.length).map((_, k) => -1 - K.ins.length - k));
  const yIn = i => -side(ni, lin.indexOf(i));
  return [...K.ins.map((nm, i) => ({ x: -W_BOX / 2, y: yIn(i), dx: -1, dy: 0, elec: 'in', ord: 2 * i })),
    ...K.outs.map((nm, i) => ({ x: W_BOX / 2, y: -side(no, i), dx: 1, dy: 0, elec: 'out', ord: 1000 + i })),
    ...(K.late || []).map((q, k) => {
      const j = (q[1] === 'in' ? li : lo).indexOf(q);
      return q[1] === 'in' ? { x: -W_BOX / 2, y: yIn(-1 - j), dx: -1, dy: 0, elec: 'in', ord: 2 * j + 1 }
        : { x: W_BOX / 2, y: -side(no, K.outs.length + j), dx: 1, dy: 0, elec: 'out', ord: 1000 + K.outs.length + j };
    })];
};
const elecNames = el => { const K = ELEC_KINDS[el.kind]; return el.kind === 'node' ? ['node'] : el.kind === 'thru' ? ['connector'] : el.kind === 'custom' ? portList(el).map(p => p.name) : elecPortNames(K); };
export const elecPortNames = K => [...K.ins, ...K.outs, ...(K.late || []).map(q => q[0])];
/* ---------- the element, as saved ---------- */
function elecNorm(e, base) {
  // a mod's block (see Mods): a kind of its own, its ports as the part carries them
  if (typeof e.kind === 'string' && /^mod\./.test(e.kind) && base.mod) ELEC_KINDS[e.kind] = { label: base.mod.name, tag: base.mod.tag || base.mod.name.slice(0, 8), ins: base.mod.ins, outs: base.mod.outs, params: [], mod: true };
  const K = ELEC_KINDS[e.kind];
  if (!K) return null;
  base.kind = e.kind;
  if (e.kind === 'custom') {
    const d = e.customDC || {};
    const input = typeof d.input === 'string' && Object.hasOwn(CUSTOM_DC_TYPES, d.input) ? d.input : null;
    const output = typeof d.output === 'string' && Object.hasOwn(CUSTOM_DC_TYPES, d.output) ? d.output : null;
    // (a body longer than the editor takes is kept as written: the block then says it is too long, and nothing is lost)
    const text = (value, most) => typeof value === 'string' ? value.trim().slice(0, most) : '';
    base.customDC = { input, output, body: text(d.body, CUSTOM_DC_KEEP), returnName: text(d.returnName, 80) };
  }
  if (e.kind === 'thru') base.pair = String(e.pair || 'Feedthrough 1').slice(0, 60);
  for (const [k, , d, opts] of K.params) {
    if (opts) base[k] = opts.some(([v]) => v === e[k]) ? e[k] : d;
    else base[k] = num(e[k], d);
  }
  return base;
}
// (a new instrument is compact, core/net-size.js: kept only by the kinds with that size)
const elecMake = (kind, x, y) => makeOptic(kind, x, y) || normElement(Object.assign({ type: 'elec', kind, name: nextName(ELEC_KINDS[kind].label), x, y, angle: 0, compact: true }, kind === 'thru' ? { pair: nextPair() } : {}));
// feedthroughs pair by name, as the fibre ones and link planes do: a new one takes the first name not in use
const thrus = () => project.elements.filter(e => e.type === 'elec' && e.kind === 'thru');
const nextPair = () => { const used = new Set(thrus().map(e => e.pair)); let n = 1; while (used.has('Feedthrough ' + n)) n++; return 'Feedthrough ' + n; };
export function partner(el) { const L = thrus().filter(e => e.pair === el.pair), i = L.indexOf(el); return i === 0 && L.length > 1 ? L[1] : i === 1 ? L[0] : null; }
export const circ = (r, v) => Math.sqrt(Math.max(0, r * r - v * v));
export const line = (c, a, b, d, e) => { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); };
const elecHit = (el, lx, ly, tol) => { if (el.kind === 'node') return Math.hypot(lx, ly) <= Math.max(NODE_R, 12 / V().scale) + tol; const F = elecFit(el); return Math.abs(lx) <= F.len / 2 + tol && Math.abs(ly) <= F.depth / 2 + tol; };
const elecHalfSize = el => el.kind === 'node' ? NODE_R + 0.5 : elecFit(el).depth / 2 + 1;
/* What a drag between two ports makes: 'wire' between an output and an input, null (and why)
   for any other pairing that has an electrical port in it, undefined if neither is electrical */
function elecLinkKind(a, b) {
  const da = elecDirOf(a), db = elecDirOf(b);
  if (!da && !db) return undefined;
  if (da && db && (da !== db || da === 'io')) return 'wire';
  return null;
}
const elecDirOf = p => { const E = getEl(p[0]), P = E && portsOf(E)[p[1]]; return P && P.elec || null; };
/* a wire's ends put output first, input second */
// a node goes either way: it is the input to an output, the output to an input, and between two nodes the drag runs from the source
const elecOrient = (a, b) => elecDirOf(a) === 'in' || elecDirOf(b) === 'out' ? [b, a] : [a, b];
/* ---------- signals ----------
   A signal is what a block hands on, steady state: a DC level, tones (each a frequency and a
   complex amplitude c, the signal being Re(c e^{i 2 pi f t})), and noise, a one-sided power
   spectral density on a log grid of frequencies (V^2/Hz, or A^2/Hz for a current), and its
   unit. Linear blocks multiply each tone by H(f) and the density by |H(f)|^2; a mixer
   multiplies tone by tone, and moves the noise on one input by the other's tones (which is
   how a lock-in turns the noise beside its reference into noise at DC). Noise from one
   source reaching a block by two paths is added as if unrelated. */
const NF = 241;
const FLO = -2;                                   // 0.01 Hz to 10 GHz, 20 points a decade
const FG = Float64Array.from({ length: NF }, (_, i) => Math.pow(10, FLO + i / 20));
const KT = 1.380649e-23 * 295;
const zero = unit => ({ dc: 0, tones: [], psd: new Float64Array(NF), unit: unit || 'V' });
const customDcCache = new Map();
export function customDcFunction(d) {
  if (d.body.length > CUSTOM_DC_MAX) throw new Error('Use at most ' + CUSTOM_DC_MAX + ' characters for the function body');
  const key = JSON.stringify([d.input, d.body, d.returnName]);
  if (!customDcCache.has(key)) {
    if (customDcCache.size >= 128) customDcCache.delete(customDcCache.keys().next().value);
    try { customDcCache.set(key, compileSignalFunction(d.body, CUSTOM_DC_TYPES[d.input].variable, d.returnName)); }
    catch (err) { customDcCache.set(key, err); }
  }
  const fn = customDcCache.get(key);
  if (fn instanceof Error) throw fn;
  return fn;
}
export function customDcValue(d, value) {
  const result = customDcFunction(d)(value);
  if (result === undefined) throw new Error('“' + d.returnName + '” needs a value at the return line');
  if (!Number.isFinite(result)) throw new Error('Return a finite number in ' + d.output);
  return result;
}
/* A custom component's output: its function applied to the signal as it is in time, a memoryless y = f(x).
   With no tones, f of the DC level, or f's mean and variance over the noise (Gaussian). With tones that share a period
   (all harmonics of one frequency, commonF0), the waveform over one period is put through f point by point and the
   output's DC and harmonics, up to NH, read from it, so a limiter clips and a squarer doubles the frequency as they
   would; with noise as well, f averaged over the noise at each point (noisyWave). Tones too far apart to share a period
   are not worked out (refusedSig), with a note. */
const CUSTOM_N = 1024;
let customTrig = null;
function customDcSignal(d, S, wired, note) {
  if (!d.input || !d.output) return null;
  if (!d.returnName) {
    if (d.body) note('Choose a variable to return.');
    return null;
  }
  if (wired && !S) { note('The input wire carries no signal.'); return null; }
  const result = zero(d.output);
  if (!wired) { note('Input is unwired.'); return result; }
  if (S.unit !== d.input) {
    note('Input expects ' + CUSTOM_DC_TYPES[d.input].label.toLowerCase() + ' (' + d.input + '). The wire carries ' + S.unit + '.');
    return null;
  }
  try {
    const f = x => customDcValue(d, x);
    // the function's slope at x, for the noise: a central difference a millionth of the signal's size wide
    const size = mostIn(S.tones, t => Math.hypot(t.re, t.im), Math.max(Math.abs(S.dc), 1e-12)), hstep = 1e-6 * size;
    const slope = x => (f(x + hstep) - f(x - hstep)) / (2 * hstep);
    let T = S.tones, gain2;
    const sdIn = elecNoiseRms(S, 0.01, 1e10);
    if (!T.length && sdIn > 0) {
      // noise alone: f's mean and rms over the noise, Gaussian (its spectrum's shape kept)
      const o = noiseThrough(S, (m, s) => gaussMoments(f, m, s), d.output);
      result.dc = o.dc; result.psd = o.psd; gain2 = null;
    } else if (!T.length) { result.dc = f(S.dc); gain2 = slope(S.dc) ** 2; }
    else {
      let f0 = T.length > 400 ? 0 : commonF0(T, CUSTOM_N / 4);
      if (!f0) {
        note('Its input\u2019s tones are too far apart in frequency to follow through one period: not worked out');
        return refusedSig(d.output, 'tones too far apart');
      }
      const N = CUSTOM_N;
      if (sdIn > 0) {
        // tones and noise together: f averaged over the noise through one period (noisyWave)
        const v = new Float64Array(N).fill(S.dc);
        for (const t of T) { const n = Math.round(t.f / f0); for (let i = 0; i < N; i++) { const a = 2 * Math.PI * ((n * i) % N) / N; v[i] += t.re * Math.cos(a) - t.im * Math.sin(a); } }
        const o = noisyWave(v, f0, S, sdIn, x => gaussMoments(f, x, sdIn, 240), d.output);
        return o;
      }
      if (!customTrig) { customTrig = { c: new Float64Array(N), s: new Float64Array(N) }; for (let i = 0; i < N; i++) { customTrig.c[i] = Math.cos(2 * Math.PI * i / N); customTrig.s[i] = Math.sin(2 * Math.PI * i / N); } }
      const C = customTrig.c, Sn = customTrig.s, y = new Float64Array(N);
      gain2 = 0;
      for (let i = 0; i < N; i++) {
        let x = S.dc;
        for (const t of T) { const m = (Math.round(t.f / f0) * i) % N; x += t.re * C[m] - t.im * Sn[m]; }
        y[i] = f(x); gain2 += slope(x) ** 2 / N;
      }
      // its Fourier series: y(t) = dc + sum re_n cos(n w t) - im_n sin(n w t)
      const nmax = Math.max(1, Math.min(NH, N / 2 - 1, Math.floor(1e10 / f0)));
      let dc = 0; for (let i = 0; i < N; i++) dc += y[i] / N;
      result.dc = dc;
      for (let n = 1; n <= nmax; n++) {
        let re = 0, im = 0;
        for (let i = 0, m = 0; i < N; i++, m = (m + n) % N) { re += y[i] * C[m]; im -= y[i] * Sn[m]; }
        addTone(result.tones, n * f0, 2 * re / N, 2 * im / N);
      }
    }
    if (gain2 !== null) {
      if (!Number.isFinite(gain2)) gain2 = 0;
      for (let i = 0; i < NF; i++) result.psd[i] = gain2 * S.psd[i];
    }
  } catch (err) { note('Function error: ' + err.message); return null; }
  return tidy(result);
}
export const elecPsdAt = (S, f) => {
  const x = (Math.log10(Math.max(f, 1e-300)) - FLO) * 20;
  if (x <= 0) return S.psd[0];
  if (x >= NF - 1) return S.psd[NF - 1];
  const i = Math.floor(x), t = x - i;
  return S.psd[i] * (1 - t) + S.psd[i + 1] * t;
};
/* tones at one frequency merge; ones too weak to matter go */
// (found by an index kept on the list, to nine figures, rebuilt when the list has been changed another way)
/* Tones a part in a billion apart are one tone, and a beat that close to its carrier is DC: the rounding of frequencies
   worked out along different paths (a laser's from its wavelength). A feedback loop's linear analysis (engines/loop.js)
   carries a small exact offset f beside each fast tone (20 MHz + 0.01 Hz), where that rounding would merge it with its
   carrier or put it in DC: it asks for the tones as they are while it does (exactTones). */
let tonesExact = false;
export function exactTones(on) { tonesExact = !!on; }
const fkey = f => tonesExact ? f : +f.toPrecision(9);
const nearDc = (d, f0) => Math.abs(d) <= (tonesExact ? 1e-6 : 1e-9 * f0);
function addTone(list, f, re, im) {
  if (!(f > 0)) return;
  if (!list._ix || list._n !== list.length) { list._ix = new Map(list.map(t => [fkey(t.f), t])); list._n = list.length; }
  const q = list._ix.get(fkey(f));
  if (q) { q.re += re; q.im += im; } else { const t = { f, re, im }; list.push(t); list._ix.set(fkey(f), t); list._n = list.length; }
}
const tidy = S => { const pk = mostIn(S.tones, t => Math.hypot(t.re, t.im), Math.abs(S.dc)); S.tones = S.tones.filter(t => Math.hypot(t.re, t.im) > 1e-12 * pk).sort((a, b) => a.f - b.f); return S; };
/* A mod's block: each output the sum of its inputs through the mod's responses, H(f) sampled
   on its grid and read between in log f, plus the noise it adds at its output */
function modBlock(el, K, In, set, note) {
  const R = modBlockH(el), st = modStatus(el);
  if (!R) { K.outs.forEach((_, j) => set(j, zero())); note(st ? 'Not working: ' + st : 'Working it out\u2026'); return; }
  const ni = K.ins.length;
  K.outs.forEach((_, o) => {
    let S = null;
    for (let i = 0; i < ni; i++) { const T = through(In[i], f => modHAt(R, f, o, i), 'V'); S = S ? sum(S, T, 1, 1) : T; }
    if (!S) S = zero('V');
    if (R.noise) for (let k = 0; k < NF; k++) { const n = modNAt(R, FG[k], o); S.psd[k] += n * n; }
    set(o, S);
  });
}
function through(S, H, unit, n2) {
  const out = zero(unit), H0 = H(0);
  out.dc = S.dc * H0[0];
  for (const t of S.tones) { const h = H(t.f); out.tones.push({ f: t.f, re: t.re * h[0] - t.im * h[1], im: t.re * h[1] + t.im * h[0] }); }
  for (let i = 0; i < NF; i++) { const h = H(FG[i]); out.psd[i] = (S.psd[i] + (n2 ? n2(FG[i]) : 0)) * (h[0] * h[0] + h[1] * h[1]); }
  const W = waveOf(S);
  if (W) waveIs(tidy(out), waveThrough(W, H, S)); else tidy(out);
  return recipeIs(out, throughWave(recipeOf(S), H, S));
}
/* A servo's response, error in to output: sign (kp + ki / s + kd s / (1 + s / wd)) through its output's one pole, the
   integrator left out where it stands at its limit (int0: false) */
export function servoH(el, int0 = true) {
  const kd = el.kd || 0, wd = 2 * Math.PI * Math.max(1e-9, el.fd || 1e5);
  return f => {
    const w = 2 * Math.PI * f;
    let re = el.kp, im = 0;
    if (int0 && el.ki && w > 0) im -= el.ki / w;
    if (kd) { const d = cdiv([0, kd * w], [1, w / wd]); re += d[0]; im += d[1]; }
    const p = cdiv([el.sign * re, el.sign * im], [1, f / Math.max(1e-9, el.bw)]);
    return p;
  };
}
/* A servo outside a loop through the light: a block, driven by what reaches it (its DC, its tones, its noise).
   Its controller, sign (kp + ki / s + kd s / (1 + s / wd)), is linear while its integrator is off its limit, the
   integrator holding the mean it had (taken as none) when there is no steady error. A steady error runs the integrator
   to its limit, where it stays. Where the integrator meets its limit part of each period, the controller is stepped in
   time through a period of its input (the tones' common period) until it repeats (servoWave). What the controller puts
   out is then held to the output's range as every block's output is (clipSig), and passed through its output's pole. */
function servoStatic(el, In, Set, note) {
  const S = zero('V');
  if (el.lock === 'off') { S.dc = clamp(el.voff, el.vmin, el.vmax); return S; }
  // the error, sign (in - set - setpoint): its DC, its tones and its noise
  const err = sum(In, Set, el.sign, -el.sign), eDC = err.dc - el.sign * el.sp, eT = err.tones.filter(t => t.f > 0);
  const lim = Math.max(0, el.ilim), kd = el.kd || 0, wd = 2 * Math.PI * Math.max(1e-9, el.fd || 1e5);
  const Hp = f => { const w = 2 * Math.PI * f; let h = [el.kp, 0]; if (kd) { const d = cdiv([0, kd * w], [1, w / wd]); h = [h[0] + d[0], h[1] + d[1]]; } return h; };
  const Hi = f => [0, -el.ki / (2 * Math.PI * f)];
  const Ho = f => cdiv([1, 0], [1, f / Math.max(1e-9, el.bw)]);
  const Ae = eT.reduce((a, t) => a + Math.hypot(t.re, t.im), 0);
  // the integrator: at its limit on a steady error that keeps its sign; free (about none) with no steady error
  const steady = el.ki && Math.abs(eDC) > 1e-12 * Math.max(1e-12, Math.abs(eDC) + Ae);
  const railed = steady && Math.abs(eDC) >= Ae, free = el.ki && !steady;
  const Iswing = free ? eT.reduce((a, t) => a + el.ki * Math.hypot(t.re, t.im) / (2 * Math.PI * t.f), 0) : 0;
  const Hl = f => free ? (h => [h[0] + Hi(f)[0], h[1] + Hi(f)[1]])(Hp(f)) : Hp(f);
  // the controller's output before its range: linear, or stepped where the integrator meets its limit
  const R = zero('V');
  let intShare = free ? 1 : 0;
  if ((!steady || railed) && Iswing <= lim) {
    R.dc = el.voff + el.kp * eDC + (railed ? Math.sign(eDC) * lim : 0);
    for (const t of eT) { const c = cmul(Hl(t.f), [t.re, t.im]); addTone(R.tones, t.f, c[0], c[1]); }
  } else {
    const W = servoWave(el, eDC, eT, { lim, steady: !!steady });
    if (!W) {
      note('Its integrator meets its limit, and its input\u2019s tones are too far apart in frequency to follow it through one period: not worked out');
      return refusedSig('V', 'its integrator meets its limit');
    }
    R.dc = W.dc;
    for (const t of W.tones) addTone(R.tones, t.f, t.re, t.im);
    intShare = W.intFree;
    if (!steady && W.atLim > 0.5) note('Its integrator stands at its limit (' + elecFmtSig(Math.sign(W.Imean || eDC) * lim, 'V') + ')');
  }
  if (steady) note('Its error stays at ' + elecFmtSig(eDC, 'V') + ' on average: with nothing to close the loop, its integrator runs to its limit');
  // the noise, small beside the signal: through the gain, and the integrator where it is not at its limit for its share
  // of the time
  for (let i = 0; i < NF; i++) {
    const f = FG[i], hp = Hp(f), hi = Hi(f), h = [hp[0] + intShare * hi[0], hp[1] + intShare * hi[1]];
    R.psd[i] = err.psd[i] * (h[0] * h[0] + h[1] * h[1]);
  }
  // held to its range as any block's output is, then its output's pole
  const C = clipSig(tidy(R), el.vmin, el.vmax, 'Its output', note, true);
  return C.refused ? C : through(C, Ho, 'V');
}
/* The servo's controller stepped in time through its input's common period (commonF0) until it repeats: the error and its
   integral over each step exact from the tones, the integrator held at its limit. What it puts out, before its output's
   range, read back as DC and harmonics (up to CLIP_HMAX of them, for clipSig). Null when the tones share no period short
   enough. */
export function servoWave(el, eDC, eT, o) {
  if (!eT.length) return null;
  const f0 = commonF0(eT, CLIP_HMAX);
  if (!f0) return null;
  const fmax = mostIn(eT, t => t.f);
  let M = 256; while (M < 32 * fmax / f0) M <<= 1;
  const T = 1 / f0, dt = T / M, lim = o.lim, kd = el.kd || 0;
  // the error, its derivative part and its integral over each step, sampled once a period
  const e = new Float64Array(M), d = new Float64Array(M), ie = new Float64Array(M);
  const Hd = f => { if (!kd) return [0, 0]; const w = 2 * Math.PI * f, wd = 2 * Math.PI * Math.max(1e-9, el.fd || 1e5); return cdiv([0, kd * w], [1, w / wd]); };
  for (let n = 0; n < M; n++) {
    const t0 = n * dt, t1 = t0 + dt;
    let a = eDC, b = 0, s = eDC * dt;
    for (const q of eT) {
      const w = 2 * Math.PI * q.f, c0 = Math.cos(w * t0), s0 = Math.sin(w * t0), c1 = Math.cos(w * t1), s1 = Math.sin(w * t1);
      a += q.re * c0 - q.im * s0;
      const hd = Hd(q.f), cd = cmul(hd, [q.re, q.im]); b += cd[0] * c0 - cd[1] * s0;
      // Re(c (e^{i w t1} - e^{i w t0}) / (i w))
      s += (q.re * (s1 - s0) + q.im * (c1 - c0)) / w;
    }
    e[n] = a; d[n] = b; ie[n] = s;
  }
  // on a steady error the integrator starts at its limit; with none it swings about none, started where that swing
  // has it at the period's start: ki Re(c / (i w)) = ki Im(c) / w
  let I = !el.ki ? 0 : o.steady ? Math.sign(eDC) * lim : clamp(el.ki * eT.reduce((a, q) => a + q.im / (2 * Math.PI * q.f), 0), -lim, lim);
  const u = new Float64Array(M);
  let atLim = 0, Isum = 0;
  for (let rep = 0; rep < 400; rep++) {
    const Istart = I; atLim = 0; Isum = 0;
    for (let n = 0; n < M; n++) {
      u[n] = el.voff + el.kp * e[n] + d[n] + I;
      if (el.ki) { I = clamp(I + el.ki * ie[n], -lim, lim); if (Math.abs(I) >= lim) atLim++; }
      Isum += I;
    }
    if (Math.abs(I - Istart) <= 1e-9 * Math.max(1e-9, lim) || rep * M > 4e6) break;
  }
  const re = Float64Array.from(u), im = new Float64Array(M);
  elecFft(re, im);
  const tones = [], pk = Math.max(...u.map(Math.abs), 1e-30), K = Math.min(M / 2 - 1, CLIP_HMAX);
  // (u = Re(c e^{i w t}): c = 2 X_k / M; the highest harmonics left out while all of them together move the waveform by
  // under a millionth of its peak anywhere, so clipSig samples no more than it needs)
  let top = K;
  for (let tail = 0; top > 1; top--) { tail += 2 * Math.hypot(re[top], im[top]) / M; if (tail > 1e-6 * pk) break; }
  for (let k = 1; k <= top; k++) {
    const c = [2 * re[k] / M, 2 * im[k] / M];
    if (c[0] || c[1]) tones.push({ f: k * f0, re: c[0], im: c[1] });
  }
  return { dc: re[0] / M, tones, atLim: atLim / M, intFree: 1 - atLim / M, Imean: Isum / M };
}
/* complex helpers for the transfer functions */
/* a Butterworth low-pass of order n, at s (normalised: s = i f / fc), as prod (-p_k) / (s - p_k) */
function butterLP(n, s) {
  let h = [1, 0];
  for (let k = 1; k <= n; k++) {
    const a = Math.PI * (2 * k + n - 1) / (2 * n), pk = [Math.cos(a), Math.sin(a)];
    h = cmul(h, cdiv([-pk[0], -pk[1]], [s[0] - pk[0], s[1] - pk[1]]));
  }
  return h;
}
/* through one pole of gain G and bandwidth B. (One pole lags and never overshoots: what goes in between two levels comes out
   between G times them; and to those very levels where it only makes the waveform wait: poleOff) */
function throughPole(S, G, B, unit, n2) {
  const H = pole(G, B), out = through(S, H, unit, n2), q = spanOf(S);
  recipeIs(out, poleWave(recipeOf(S), G, B, H, S));
  return q ? spanIs(out, G * q.lo, G * q.hi, q.met && S.tones.length >= 10 && poleOff(S, B) <= 1e-4 * (q.hi - q.lo), q.K) : out;
}
/* how much a pole at B changes a waveform's shape, at the most: its tones slow enough only wait, all alike, 1 / 2 pi B; off,
   how much each is changed beside that, all together */
const poleOff = (S, B) => S.tones.reduce((a, t) => { const x = t.f / B, h = cdiv([1, 0], [1, x]), c = Math.cos(x), s = Math.sin(x); return a + Math.hypot(t.re, t.im) * Math.hypot(h[0] * c - h[1] * s - 1, h[0] * s + h[1] * c); }, 0);
const pole = (G, B) => f => cdiv([G, 0], [1, f / B]);       // G / (1 + i f / B)
const ELEC_FILTER = {
  lpf: el => f => butterLP(el.order, [0, f / el.fc]),
  hpf: el => f => f > 0 ? butterLP(el.order, cdiv([1, 0], [0, f / el.fc])) : [0, 0],
  // low-pass to band-pass: s -> (s^2 + 1) / (b s), s = i f / f0, b = bandwidth / f0
  bpf: el => f => { if (!(f > 0)) return [0, 0]; const s = [0, f / el.f0], b = el.bw / el.f0; return butterLP(el.order, cdiv([1 - (f / el.f0) ** 2, 0], [b * s[0], b * s[1]])); },
};
/* the generator's waveform as its Fourier series: [DC, [[n, amplitude, phase of cos(n w t + phase)], ...]] */
const NH = 99;
function series(wave, A, duty, nmax) {
  const D = clamp(duty / 100, 0.001, 0.999), out = [];
  if (wave === 'sine') return [0, [[1, A, -Math.PI / 2]]];                         // A sin = A cos(. - pi/2)
  if (wave === 'triangle') {
    // 8A/pi^2 sum (-1)^((n-1)/2) sin(n w t) / n^2, odd n: rising through zero as the sine does
    for (let n = 1; n <= nmax; n += 2) out.push([n, 8 * A / (Math.PI * Math.PI * n * n) * ((n - 1) / 2 % 2 ? -1 : 1), -Math.PI / 2]);
    return [0, out];
  }
  // a pulse train, 1 for the first duty fraction of the period and 0 after: D + sum (2/(n pi)) sin(n pi D) cos(n w (t - D T / 2));
  // a square is 2 p - 1 (A for the first part, -A after), a pulse A p
  const sq = wave === 'square', k = sq ? 2 * A : A;
  for (let n = 1; n <= nmax; n++) { const c = k * 2 / (n * Math.PI) * Math.sin(n * Math.PI * D); if (Math.abs(c) > 1e-15 * A) out.push([n, c, -n * Math.PI * D]); }
  return [sq ? A * (2 * D - 1) : A * D, out];
}
/* its noise waveform: white over its noise bandwidth, its amplitude taken as three standard deviations (a peak to peak of six) */
export const GEN_NOISE_SIGMAS = 3;
const GEN_FM_TONES = 6000;
function generator(el, sync) {
  const S = zero('V'), f = el.f;
  if (!sync && el.wave === 'noise') {
    const sd = Math.max(0, el.amp) / GEN_NOISE_SIGMAS, bw = Math.max(1e-3, el.nbw), d = sd * sd / bw;
    S.dc = el.offset;
    for (let i = 0; i < NF; i++) S.psd[i] = FG[i] <= bw ? d : 0;
    return S;
  }
  if (!(f > 0)) return S;
  const nmax = Math.max(1, Math.min(NH, Math.floor(1e10 / f)));
  const [dc, terms] = sync ? series('square', 2.5, 50, nmax) : series(el.wave, el.amp, el.duty, nmax);
  S.dc = sync ? dc + 2.5 : dc + el.offset;
  const ph0 = el.phase * Math.PI / 180;                      // a phase shift of the whole waveform: n times it at the nth harmonic
  // its modulation (not its sync's, which marks the carrier's cycles): each harmonic's sidebands round it
  const fm = el.mfreq, mod = sync || !(fm > 0) ? 'off' : el.modn;
  for (const [n, a, ph] of terms) {
    if (mod === 'fm' && S.tones.length > GEN_FM_TONES) break;     // (a frequency-modulated waveform's highest harmonics, past so many tones, left out)
    const p = ph + n * ph0, c = [a * Math.cos(p), a * Math.sin(p)];
    if (mod === 'am') {
      // (1 + m cos wm t) times the waveform about its offset: the carrier, and m/2 of it either side at n f +- fm
      const m = Math.max(0, el.mdepth) / 100;
      addTone(S.tones, n * f, c[0], c[1]); sideTone(S, n * f, fm, 0.5 * m * c[0], 0.5 * m * c[1]); sideTone(S, n * f, -fm, 0.5 * m * c[0], 0.5 * m * c[1]);
    } else if (mod === 'fm') {
      // cos(n w t + n beta sin wm t): J_k(n beta) at n f + k fm, beta the deviation over the modulation frequency
      const be = n * Math.max(0, el.mdev) / fm, K = Math.min(400, Math.ceil(be + 6 + 3 * Math.cbrt(be)));
      for (let k = -K; k <= K; k++) { const J = besselJn(k, be); if (Math.abs(J) > 1e-7) sideTone(S, n * f, k * fm, J * c[0], J * c[1]); }
    } else addTone(S.tones, n * f, c[0], c[1]);
  }
  tidy(S);
  // (its waveform's own ends, which a series cut off at its last harmonic rings past)
  if (nmax < NH || mod !== 'off') return S;
  return sync ? spanIs(S, 0, 5) : spanIs(S, el.offset + (el.wave === 'pulse' ? 0 : -el.amp), el.offset + el.amp);
}
/* a tone of complex amplitude c at f0 + df: one below zero frequency is the same tone at -(f0 + df), conjugated; one at zero is DC */
function sideTone(S, f0, df, re, im) {
  const f = f0 + df;
  if (nearDc(f, f0)) S.dc += re;
  else if (f > 0) addTone(S.tones, f, re, im); else addTone(S.tones, -f, re, -im);
}
function mixer(A, B, k) {
  const out = zero('V');
  out.dc = k * A.dc * B.dc;
  for (const a of A.tones) addTone(out.tones, a.f, k * a.re * B.dc, k * a.im * B.dc);
  for (const b of B.tones) addTone(out.tones, b.f, k * b.re * A.dc, k * b.im * A.dc);
  // Re(a e^{i w1 t}) Re(b e^{i w2 t}) = (1/2) Re(a b e^{i (w1 + w2) t}) + (1/2) Re(a conj(b) e^{i (w1 - w2) t})
  for (const a of A.tones) for (const b of B.tones) {
    const ab = cmul([a.re, a.im], [b.re, b.im]), ac = cmul([a.re, a.im], [b.re, -b.im]);
    addTone(out.tones, a.f + b.f, 0.5 * k * ab[0], 0.5 * k * ab[1]);
    const d = a.f - b.f;
    if (nearDc(d, Math.max(a.f, b.f))) out.dc += 0.5 * k * ac[0];
    else if (d > 0) addTone(out.tones, d, 0.5 * k * ac[0], 0.5 * k * ac[1]);
    else addTone(out.tones, -d, 0.5 * k * ac[0], -0.5 * k * ac[1]);
  }
  // the noise on each input, moved by the other's DC and tones (noise times noise left out); a
  // tone a million times weaker in power than the strongest moves too little to count
  const strong = X => { const m = X.tones.map(t => (t.re * t.re + t.im * t.im) / 4), top = mostIn(m, q => q, 0); return X.tones.map((t, j) => [t.f, m[j]]).filter(q => q[1] > 1e-6 * top); };
  const sides = [[strong(A), B], [strong(B), A]].filter(([T, Y]) => T.length && Y.psd.some(p => p > 0));
  for (let i = 0; i < NF; i++) {
    const f = FG[i];
    let v = A.dc * A.dc * B.psd[i] + B.dc * B.dc * A.psd[i];
    for (const [T, Y] of sides) for (const [tf, m] of T) v += m * (elecPsdAt(Y, Math.abs(f - tf)) + elecPsdAt(Y, f + tf));
    out.psd[i] = k * k * v;
  }
  tidy(out);
  if (recipeOf(A) || recipeOf(B)) recipeIs(out, byWave(recipeFrom(A), recipeFrom(B), k));
  return A.tones.length && B.tones.length && (waveOf(A) || waveOf(B)) ? waveIs(out, waveJoin(A, B, (a, b) => k * a * b, false)) : out;
}
/* two tones, one of each, that addTone takes as one though they are apart by more than rounding: [Hz, how far], or null */
function tonesMet(A, B) {
  if (!A.tones.length || !B.tones.length) return null;
  const by = new Map(A.tones.map(t => [fkey(t.f), t.f]));
  for (const t of B.tones) { const f = by.get(fkey(t.f)); if (f && Math.abs(f - t.f) > 1e-10 * f) return [f, Math.abs(f - t.f)]; }
  return null;
}
function sum(A, B, ga, gb) {
  const out = zero(A.unit === B.unit ? A.unit : 'V');
  out.dc = ga * A.dc + gb * B.dc;
  for (const t of A.tones) addTone(out.tones, t.f, ga * t.re, ga * t.im);
  for (const t of B.tones) addTone(out.tones, t.f, gb * t.re, gb * t.im);
  for (let i = 0; i < NF; i++) out.psd[i] = ga * ga * A.psd[i] + gb * gb * B.psd[i];
  tidy(out);
  if (A.tones.length && B.tones.length && (waveOf(A) || waveOf(B))) waveIs(out, waveJoin(A, B, (a, b) => ga * a + gb * b, true));
  if (recipeOf(A) || recipeOf(B)) recipeIs(out, sumWave(recipeFrom(A), recipeFrom(B), ga, gb));
  return !B.tones.length ? spanOn(A, out, ga, gb * B.dc) : !A.tones.length ? spanOn(B, out, gb, ga * A.dc) : out;
}
/* ---------- what a block does past its limits ----------
   A block is either worked out or refused: never shown as if a limit were not there. */
/* a signal that is not worked out, and why: it reads nothing, and every block it reaches is refused too. cause: what kept
   it from being worked out where that is not a clipping (a loop not solved, a light model that does not read it), carried
   on with it, so what it reaches says that */
function refusedSig(unit, why, cause) { const S = zero(unit || 'V'); S.refused = why; if (cause) S.cause = cause; return S; }
/* light that several drives change together, on more than two frequencies that share no period (why 'apart'), of too many tones
   ('tones') or swinging it too far ('levels', of the bench to trace), is not worked out. The signal keeps whose drives they are, of: [part, port], and so does all that follows
   from it; what is said of it (apartSays) is one line, at the top of each panel it reaches */
const refusedApart = (unit, apart) => Object.assign(refusedSig(unit, 'drives that cannot be followed together', apart.why === 'apart' ? 'its drives share no period' : 'its drives cannot be followed together'), { apart });
const APART = 'Not worked out: ';
/* what makes the signal on a part's drive port, by its wires: generators, lock-ins on their own reference and choppers */
function makersOf(el, port) {
  if (!port) return [el];
  const wires = (project.fibres || []).filter(F => F.wire), X = elecExtra(el), k = X.findIndex(P => P.name === port), out = [], seen = new Set();
  const up = L => { for (const F of L) {
    const E = getEl(F.a[0]);
    if (!E || seen.has(E.id)) continue;
    seen.add(E.id);
    if (E.type === 'chopper' || E.kind === 'sig' || E.kind === 'lockin' && E.refsrc === 'int') out.push(E);
    else if (E.type === 'elec') { const P = E.kind === 'thru' ? partner(E) : null; up(wires.filter(G => G.b[0] === E.id || P && G.b[0] === P.id)); }
  } };
  up(wires.filter(F => pkey(...F.b) === pkey(el.id, portsOf(el).length - X.length + k)));
  return out;
}
const saidList = L => (L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1]);
/* names in a list, "Generators A, B and C" where a letter or a number is all that tells them apart; frequencies in one unit
   to the figures they were given, "25 and 20 MHz", or each in its own where they are far apart */
const namesSaid = N => { const m = N.map(n => /^(.*\S) ([A-Z]|\d+)$/.exec(n)); return N.length > 1 && m.every(q => q && q[1] === m[0][1]) ? m[0][1] + 's ' + saidList(m.map(q => q[2])) : saidList(N); };
const hzSaid = L => {
  const lo = Math.min(...L), [k, u] = lo >= 1e9 ? [1e9, 'GHz'] : lo >= 1e6 ? [1e6, 'MHz'] : lo >= 1e4 ? [1e3, 'kHz'] : [1, 'Hz'];
  return Math.max(...L) > 1e4 * lo ? saidList(L.map(f => fmtHzApart(f, L))) : saidList(L.map(f => String(+(f / k).toPrecision(9)))) + ' ' + u;
};
export function apartSays(apart) {
  const by = new Map(), f = e => (e.kind === 'lockin' ? e.fint : e.f);
  for (const [id, port] of apart.of) { const E = getEl(id); if (E) for (const e of makersOf(E, port)) by.set(e.id, e); }
  const M = [...by.values()], names = namesSaid(M.map(e => e.name)), sets = [];
  if (apart.why === 'tones') return APART + names + ' change the same light with more tones than can be followed together. Turn one off, or make its waveform simpler';
  if (apart.why === 'levels') return APART + names + ' change each other\u2019s light in more ways than ' + DRIVE_JOINT + ' settings of the bench can follow. Turn one off, or make their swings smaller';
  for (const e of M) { const s = sets.find(q => commonF0([...q, e].map(g => ({ f: f(g) })), JOINT_NMAX)); if (s) s.push(e); else sets.push([e]); }
  // (two periods can be followed: of three generators, any two given a common one leave two)
  return APART + names + ' (' + hzSaid(M.map(f)) + ') share no period. ' + (sets.length === 3 && M.length === 3 ? 'Give two of them a common one, or turn one off' : 'Two periods can be followed together: give more of them a common one, or turn some off');
}
/* the drives that leave a part's reading not worked out, a photodiode's light or what comes in at a block's inputs, or null */
export function apartOf(el) {
  if (isDet(el)) { const P = canDrive() && solve().thru.get(detKey(el.qpd ? { el, ch: 'all' } : { el })); return P && P.apart || null; }
  if (el.type !== 'elec' || !ELEC_KINDS[el.kind]) return null;
  for (let i = 0; i < ELEC_KINDS[el.kind].ins.length; i++) { const S = inputOf(el, i); if (S && S.apart) return S.apart; }
  return null;
}
/* a mixer's line: its two inputs' strongest tones, where no tone of the one is at a tone of the other's frequency, so that none
   of what it brings down is steady ('' where they share one, or one has none) */
export function mixerSays(el) {
  const [A, B] = [0, 1].map(i => inputOf(el, i));
  if (!A || !B || A.refused || B.refused) return '';
  const size = t => Math.hypot(t.re, t.im), top = S => S.tones.reduce((a, t) => (!a || size(t) > size(a) ? t : a), null), a = top(A), b = top(B);
  if (!a || !b) return '';
  const real = (S, m) => S.tones.filter(t => size(t) > 1e-6 * size(m)), Bt = real(B, b);
  if (real(A, a).some(t => Bt.some(q => nearDc(t.f - q.f, Math.max(t.f, q.f))))) return '';
  const dc = Math.abs(el.k * A.dc * B.dc) > 1e-6 * Math.abs(el.k) * size(a) * size(b);
  return 'Its inputs are at ' + hzSaid([a.f, b.f]) + ' and share no frequency: ' + (dc ? 'its DC is from their DC levels alone' : 'nothing at DC');
}
const upstreamWhy = S => S.apart ? 'not worked out' : S.cause ? 'not worked out (' + S.cause + ')' : 'clipped upstream and not worked out';
/* the standard normal's distribution and density (erf by Abramowitz and Stegun 7.1.26, to 1.5e-7) */
/* the mean and variance of f(X), X Gaussian (mean m, rms s), and its gain E[f'(X)] (Stein's lemma: E[(X - m) f(X)] / s^2):
   Simpson's rule over m +- 9 s in N steps */
function gaussMoments(f, m, s, N = 4000) {
  if (!(s > 0)) { const y = f(m); return { mean: y, varc: 0, gain: (f(m + 1e-6 * (Math.abs(m) || 1)) - f(m - 1e-6 * (Math.abs(m) || 1))) / (2e-6 * (Math.abs(m) || 1)) }; }
  const h = 18 * s / N;
  let a = 0, b = 0, c = 0;
  for (let i = 0; i <= N; i++) {
    const x = m - 9 * s + i * h, w = (i === 0 || i === N ? 1 : i % 2 ? 4 : 2) * h / 3 * stdPdf((x - m) / s) / s, y = f(x);
    a += w * y; b += w * y * y; c += w * (x - m) * y;
  }
  return { mean: a, varc: Math.max(0, b - a * a), gain: c / (s * s) };
}
/* A part that is not linear, f, met by a periodic waveform v (M samples over a period of 1/f0, M a power of two) and
   stationary Gaussian noise (S's density, rms sd) together. mom(x) gives f's mean, variance and gain over the noise about
   x (gaussMoments, clampMoments). The output's mean waveform E[f(v + n)] is exact, and so its DC and tones; its noise is
   split as Bussgang's theorem has it: the part in step with the input's noise, g(t) n(t) with g = E[f'(v + n)], exact
   (the noise moved by g's harmonics, as a mixer moves it), and the rest, whose power (the mean of the variance less that
   part's) is exact and whose spectrum is taken as the noise's shape. */
function noisyWave(v, f0, S, sd, mom, unit) {
  const M = v.length, y = new Float64Array(M), yi = new Float64Array(M), g = new Float64Array(M), gi = new Float64Array(M);
  let vc = 0, g2 = 0;
  for (let m = 0; m < M; m++) { const r = mom(v[m]); y[m] = r.mean; g[m] = r.gain; vc += r.varc / M; g2 += r.gain * r.gain / M; }
  elecFft(y, yi); elecFft(g, gi);
  const out = zero(unit), G = zero(unit), pk = Math.max(1e-300, ...Array.from(y.subarray(1, M / 2), (q, k) => Math.hypot(q, yi[k + 1])));
  out.dc = y[0] / M; G.dc = g[0] / M;
  const top = Math.min(M / 2, Math.floor(1e10 / f0) + 1), over = (a, b, least) => {      // (the size its CLIP_TONES strongest are over)
    if (top <= CLIP_TONES) return least;
    const z = Float64Array.from({ length: top - 1 }, (_, q) => Math.hypot(a[q + 1], b[q + 1])).sort(); return Math.max(least, z[z.length - CLIP_TONES - 1] || 0);
  }, yl = over(y, yi, 0.5e-9 * M * pk), gl = over(g, gi, -1);
  for (let k = 1; k < top; k++) {
    if (Math.hypot(y[k], yi[k]) > yl) addTone(out.tones, k * f0, 2 * y[k] / M, 2 * yi[k] / M);
    if (sd > 0 && Math.hypot(g[k], gi[k]) > gl) addTone(G.tones, k * f0, 2 * g[k] / M, 2 * gi[k] / M);
  }
  if (sd > 0) {
    const N0 = Object.assign(zero(S.unit), { psd: S.psd });
    out.psd = mixer(tidy(G), N0, 1).psd;
    const rest = Math.max(0, vc - g2 * sd * sd) / (sd * sd);
    for (let i = 0; i < NF; i++) out.psd[i] += S.psd[i] * rest;
  }
  return tidy(out);
}
/* noise alone (no tones) through a part that is not linear, Gaussian: its mean and rms exact, its spectrum's shape kept */
function noiseThrough(S, mom, unit) {
  const out = zero(unit || S.unit), s = elecNoiseRms(S, 0.01, 1e10), M = mom(S.dc, s);
  out.dc = M.mean;
  const k2 = s > 0 ? M.varc / (s * s) : 0;
  for (let i = 0; i < NF; i++) out.psd[i] = S.psd[i] * k2;
  return out;
}
/* a radix-2 FFT in place (re, im of length 2^k), forward: X_k = sum x_n e^{-2 pi i k n / N} */
const CLIP_HMAX = 4096, CLIP_MMAX = 1 << 17, CLIP_TONES = 4000;
/* A signal held between lo and hi, as an amplifier's output stage or an ADC's range holds it.
   - Inside, with its noise's 3 sigma: as it is.
   - Noise alone (no tones): its mean and rms exact for Gaussian noise held there, its spectrum's shape kept.
   - Tones: its waveform over their common period, held there, and its DC and harmonics read back (an FFT); the noise through
     it for the share of the time it is not held.
   - Tones that share no period: the same over every set of moments of the cycles of the frequencies they are made of
     (clipMany, core/many-clocks.js), up to CLOCKS_MOST of them. (many false, for a loop's own steps, which ask at every one: refused)
   - Otherwise (more frequencies than that, which may pass the limit): refused, with why.
   what names it for the notes ('Its output'). */
function clipSig(S, lo, hi, what, note, many = false) {
  if (S.refused) return S;
  const sd = elecNoiseRms(S, 0.01, 1e10), P = sigRange(S), nil = 1e-9 * (hi - lo);       // (nil: past the range by the arithmetic's rounding alone)
  const range = elecFmtSig(lo, S.unit) + ' to ' + elecFmtSig(hi, S.unit);
  if (P.lo - 3 * sd >= lo - nil && P.hi + 3 * sd <= hi + nil) return S;
  if (!S.tones.length) {
    const out = noiseThrough(S, (m, s) => clampMoments(m, s, lo, hi), S.unit);
    note(what + ' is held to its range (' + range + ')' + (sd > 0 ? ': its noise clipped there, worked out for Gaussian noise' : ''));
    return tidy(out);
  }
  const K0 = (spanOf(S) || {}).K, f0 = waveOf(S) ? 0 : commonF0(S.tones, CLIP_HMAX) || (recipeOf(S) && K0 && K0.length === 1 ? K0[0] : 0), hold = x => clampMoments(x, sd, lo, hi);
  const past = P.lo < lo - nil || P.hi > hi + nil;
  const said = (past, share, ofWhat) => note(what + (past ? ' is held at the end of its range (' + range + ') for ' + (+(100 * share).toPrecision(2) || 'under 0.01') + '% of ' + ofWhat : ' comes within its noise of the end of its range (' + range + ')') + (sd > 0 ? ', its noise clipped there too (worked out for Gaussian noise)' : ''));
  if (!f0) {
    const C = many ? clipMany(S, lo, hi, sd, P) : {};
    if (!C.out) {
      // (of more frequencies than are followed its ends are not known, only what they cannot pass)
      note(what + (P.sure ? ' would pass its range (' : ' may pass its range (') + range + '), and ' + (C.many ? 'its tones are of more than ' + CLOCKS_MOST + ' frequencies that share no period' : C.unplaced ? 'some of its tones could not be told apart as products of the frequencies it is made of' : 'its tones are too far apart in frequency to follow through one period') + ': not worked out');
      return refusedSig(S.unit, what + ' clips');
    }
    if (C.out === S) return S;
    said(C.past, C.held, 'the time');
    return recipeIs(spanOn(C.out, Object.assign({}, C.out)), heldWave(recipeFrom(S), lo, hi, sd));
  }
  const made = recipeFrom(S), nmax = Math.min(CLIP_HMAX, Math.round(mostIn(S.tones, t => t.f) / f0));
  // (a limit's edges last a small part of the quickest cycle: of a signal known at every moment, that is looked at finely too, up
  // to CLIP_MMAX moments a period, and of what comes out the strongest tones are kept)
  let M = 1024, held = 0; while (M < 16 * nmax || made && M < 256 * made.top / f0) M <<= 1;
  M = Math.min(M, CLIP_MMAX);
  const v = made ? waveAt(made, 0, 1 / f0 / M, M, 4) : clockGrid(S.tones.map(t => [Math.round(t.f / f0), 0, t.re, t.im]), M, 1);
  for (let m = 0; m < M; m++) { if (!made) v[m] += S.dc; if (v[m] < lo || v[m] > hi) held++; }
  // (as far as it goes, held: the ends are the waveform's own, whatever its series does)
  const out = spanIs(noisyWave(v, f0, S, sd, hold, S.unit), hold(P.lo).mean, hold(P.hi).mean, true, M / 2 > CLIP_TONES ? [f0] : null);
  said(past, held / M, 'each period');
  return recipeIs(out, heldWave(made, lo, hi, sd));
}
/* A signal of tones that share no period held between lo and hi (its noise sd, how far it goes P): { out, past, held: the share of
   the time it is at an end }; out is S itself where it never comes to one; null of more than CLOCKS_MOST frequencies. The tones it
   came with are kept as they are and what the limit takes off it is worked out (many-clocks.js), so that a tone far up is
   exact. Of the products only those over what the lattice is right to are kept, and over MANY_LEAST of the range. The last few answers are kept: a bench asks
   for the same ones again while other things on it move */
const MANY_LEAST = 5e-6, manyKept = [];
function clipMany(S, lo, hi, sd, P) {
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]), q = spanOf(S), key = [lo, hi, S.dc, sd, P.lo, P.hi, tonesExact, ...S.tones.flatMap(t => [t.f, t.re, t.im])];
  const had = manyKept.find(k => k.unit === S.unit && same(k.key, key) && same(k.psd, S.psd));
  if (had) return had.R.out === null ? { out: S } : had.R;
  const R = clipManyNow(S, lo, hi, sd, P, q && q.K);
  manyKept.unshift({ key, psd: S.psd, unit: S.unit, R: R.out === S ? { out: null } : R }); manyKept.length = Math.min(manyKept.length, 8);
  return R;
}
/* a signal's waveform at the lattice's moments: what came with it, or found from its tones and kept with it */
function waveIn(S, known) {
  const had = waveOf(S);
  if (had) return had;
  const W = waveFrom(S, known);
  if (W.get) waveIs(S, W);
  return W;
}
/* what a series over many clocks (seriesOf) is as a signal: F its own, G its gain's, for the noise, whose power left over the
   part in step with it is vc's less that; w its samples */
function fromSeries(F, G, S, W, w, unit, sd = 0, vc = 0) {
  const out = zero(unit), T = togetherAt(F.tones).filter(t => t.f <= 1e10), top = mostIn(T, t => Math.hypot(t.re, t.im), 0), on = new Map();
  out.dc = F.dc;
  out.tones = T.filter(t => Math.hypot(t.re, t.im) > 1e-6 * top).sort((a, b) => a.f - b.f).map(t => { if (t.n) on.set(t.f, t.n); return { f: t.f, re: t.re, im: t.im }; });
  if (sd > 0) {
    const g = zero(S.unit);
    g.dc = G.dc; g.tones = togetherAt(G.tones);
    out.psd = mixer(g, Object.assign(zero(S.unit), { psd: S.psd }), 1).psd;
    // (the rest of the noise, by its power: noisyWave)
    const rest = Math.max(0, vc - (g.dc * g.dc + g.tones.reduce((a, t) => a + (t.re * t.re + t.im * t.im) / 2, 0)) * sd * sd) / (sd * sd);
    for (let i = 0; i < NF; i++) out.psd[i] += S.psd[i] * rest;
  }
  return waveIs(out, waveMake(W.K, W.reach, () => w, on));
}
function clipManyNow(S, lo, hi, sd, P, known) {
  const given = waveOf(S), T = S.tones, W = waveIn(S, known);
  if (!W.get) return W;
  // (its waveform brought with it: the whole of what comes out is read. Else what the limit takes off is, beside its own tones)
  const { K, at } = W, whole = !!given && !at, x = W.get(), M = x.length, y = new Float32Array(M), off = whole ? y : new Float64Array(M), g = sd > 0 ? new Float64Array(M) : null;
  let least = Infinity, most = -Infinity, held = 0, vc = 0, free = 0;
  for (let m = 0; m < M; m++) { if (x[m] < least) least = x[m]; if (x[m] > most) most = x[m]; }
  // (its true ends, where they are known, are a little past the moments looked at)
  if (P.sure) { least = P.lo; most = P.hi; }
  const nil = 1e-7 * (hi - lo), past = least < lo - nil || most > hi + nil;
  if (least - 3 * sd >= lo - nil && most + 3 * sd <= hi + nil) return { out: S };
  // each moment averaged over the noise: near an end only, or, the noise large beside the swing, from a table by the level
  const N = 1 << 14, h = (most - least) / N, table = sd > 5 * h && P.sure ? Array.from({ length: N + 2 }, (_, i) => clampMoments(least + i * h, sd, lo, hi)) : null;
  for (let m = 0; m < M; m++) {
    const v = x[m];
    let r = v < lo ? lo : v > hi ? hi : v;
    if (v < lo - nil || v > hi + nil) held++;
    if (!(sd > 0)) { if (r === v) free++; } else if (table) {
      const u = Math.min(N, Math.max(0, (v - least) / h)), i = Math.floor(u), p = u - i, a = table[i], b = table[i + 1];
      // (its slope is the gain: a cubic between the two)
      const c = p * p * (3 - 2 * p);
      r = a.mean + c * (b.mean - a.mean) + h * p * (1 - p) * ((1 - p) * a.gain - p * b.gain);
      g[m] = a.gain + p * (b.gain - a.gain); vc += a.varc + p * (b.varc - a.varc);
    } else if (Math.abs(v - lo) > 8 * sd && Math.abs(v - hi) > 8 * sd) { g[m] = +(r === v); vc += g[m] * sd * sd; } else { const q = clampMoments(v, sd, lo, hi); r = q.mean; g[m] = q.gain; vc += q.varc; }
    y[m] = r; if (!whole) off[m] = r - v;
    if (g) free += g[m];
  }
  vc /= M; free /= M;
  const F = seriesOf(off, g, K, W.reach, MANY_LEAST * (hi - lo), 1e-3 * free);
  if (!whole) {
    F.w.dc += S.dc;
    const by = new Map(F.w.tones.map(t => [t.b, t]));
    // (a tone too weak to be placed goes through as the noise does, by the share of the time it is not held)
    T.forEach((t, i) => {
      if (!at[i]) { F.w.tones.push({ f: t.f, re: free * t.re, im: free * t.im }); return; }
      const q = by.get(placeIn(at[i], K.length));
      if (q && Math.abs(q.f - t.f) <= 1e-9 * t.f) { q.f = t.f; q.re += t.re; q.im += t.im; } else F.w.tones.push({ f: t.f, re: t.re, im: t.im, n: at[i] });
    });
  }
  const out = fromSeries(F.w, F.u, S, W, y, S.unit, sd, vc);
  // (as far as it goes, held: at an end it was seen to pass, else no further than it could without the limit)
  return { out: spanIs(out, clampMoments(P.lo, sd, lo, hi).mean, clampMoments(P.hi, sd, lo, hi).mean, P.sure || least < lo && most > hi, K), past, held: held / M };
}
/* a comparator: vhi where its input is above the threshold, vlo below. For a periodic input
   (its tones all harmonics of the lowest), the crossings over one period are found on a fine
   grid and placed by interpolation, and the output's Fourier series worked out from them
   exactly (it is piecewise constant): DC and up to NH harmonics. An input whose tones share no
   period is read by its DC and strongest tone. Noise on the input, which would make the edges
   jitter, is not carried. */
function comparator(el, S, note) {
  const out = zero('V'), thr = el.thr, hi = el.vhi, lo = el.vlo;
  if (!S.tones.length) {
    // noise alone: hi for the share of the time it is above the threshold, Gaussian (its spectrum's shape kept)
    const o = noiseThrough(S, (m, s) => { const p = s > 0 ? 1 - stdPhi((thr - m) / s) : m > thr ? 1 : 0; return { mean: lo + (hi - lo) * p, varc: (hi - lo) ** 2 * p * (1 - p) }; }, 'V');
    if (o.psd.some(v => v > 0)) note('Its input is noise alone: its output\u2019s mean and rms worked out for Gaussian noise, its spectrum taken as the noise\u2019s shape');
    return tidy(o);
  }
  let T = S.tones, f0 = T.length > 400 ? 0 : commonF0(T, 512);
  if (!f0) {
    note('Its input\u2019s tones are too far apart in frequency to follow through one period: not worked out');
    return refusedSig('V', 'tones too far apart');
  }
  const N = 4096, v = new Float64Array(N + 1);
  for (let i = 0; i <= N; i++) { const th = 2 * Math.PI * i / N; let x = S.dc; for (const t of T) { const a = Math.round(t.f / f0) * th; x += t.re * Math.cos(a) - t.im * Math.sin(a); } v[i] = x - thr; }
  // the crossings, as phases in [0, 2 pi), and the state at the start
  const cross = [];
  for (let i = 0; i < N; i++) if ((v[i] > 0) !== (v[i + 1] > 0)) cross.push(2 * Math.PI * (i + v[i] / (v[i] - v[i + 1])) / N);
  if (!cross.length) { out.dc = v[0] > 0 ? hi : lo; return out; }
  const nmax = Math.max(1, Math.min(NH, Math.floor(1e10 / f0)));
  const an = Array.from({ length: nmax + 1 }, () => [0, 0]);
  let up = v[0] > 0, a0 = 0;
  const seg = (a, b, y) => {
    out.dc += y * (b - a) / (2 * Math.PI);
    // a_n = (1/pi) int y e^{-i n th} dth = (y/pi) i (e^{-i n b} - e^{-i n a}) / n
    for (let n = 1; n <= nmax; n++) { const dr = Math.cos(n * b) - Math.cos(n * a), di = -Math.sin(n * b) + Math.sin(n * a); an[n][0] += -y / Math.PI * di / n; an[n][1] += y / Math.PI * dr / n; }
  };
  for (const c of cross) { seg(a0, c, up ? hi : lo); a0 = c; up = !up; }
  seg(a0, 2 * Math.PI, up ? hi : lo);
  for (let n = 1; n <= nmax; n++) addTone(out.tones, n * f0, an[n][0], an[n][1]);
  const sd = elecNoiseRms(S, 0.01, 1e10);
  if (!(sd > 0)) return spanIs(tidy(out), lo, hi, nmax === NH);
  // its input's noise: each edge moves with it. The slope through each crossing sets how far
  const sl = cross.map(c => { const x = c * N / (2 * Math.PI), i = Math.min(N - 1, Math.floor(x)); return Math.max(1e-300, Math.abs(v[i + 1] - v[i]) * N / (2 * Math.PI)); });
  const Mreq = 16 * 2 * Math.PI * Math.max(...sl) / sd;
  if (Mreq <= 65536) {
    // edges as wide as a sixteenth of the period's samples or more: the output averaged over the noise through one period (noisyWave)
    let M = 4096; while (M < Mreq) M <<= 1;
    const w = new Float64Array(M).fill(S.dc);
    for (const t of T) { const n = Math.round(t.f / f0); for (let m = 0; m < M; m++) { const a = 2 * Math.PI * ((n * m) % M) / M; w[m] += t.re * Math.cos(a) - t.im * Math.sin(a); } }
    note('Noise on its input (' + elecFmtSig(sd, S.unit) + ' rms) blurs its edges: worked out for Gaussian noise, the part of its output\u2019s noise not in step with the input\u2019s taken with the input noise\u2019s spectrum');
    return noisyWave(w, f0, S, sd, x => { const z = (x - thr) / sd, p = stdPhi(z); return { mean: lo + (hi - lo) * p, varc: (hi - lo) ** 2 * p * (1 - p), gain: (hi - lo) * stdPdf(z) / sd }; }, 'V');
  }
  // sharp edges: each edge moved by the noise (its time jitter sd / slope). The part in step with the input's noise is it
  // through a train of pulses at the crossings, (hi - lo) / slope each; all of it together, (hi - lo)^2 sd / (slope sqrt pi)
  // an edge each period
  const G = zero('V');
  let tot = 0;
  cross.forEach((c, k) => { G.dc += (hi - lo) / sl[k] / (2 * Math.PI); tot += (hi - lo) ** 2 * sd / (sl[k] * Math.sqrt(Math.PI)) / (2 * Math.PI); });
  let capt = G.dc * G.dc;
  for (let n = 1; n <= nmax; n++) {
    let re = 0, im = 0;
    cross.forEach((c, k) => { re += (hi - lo) / sl[k] * Math.cos(n * c) / Math.PI; im -= (hi - lo) / sl[k] * Math.sin(n * c) / Math.PI; });
    addTone(G.tones, n * f0, re, im); capt += (re * re + im * im) / 2;
  }
  out.psd = mixer(tidy(G), Object.assign(zero(S.unit), { psd: S.psd }), 1).psd;
  const rest = Math.max(0, tot - capt * sd * sd) / (sd * sd);
  for (let i = 0; i < NF; i++) out.psd[i] += S.psd[i] * rest;
  note('Noise on its input (' + elecFmtSig(sd, S.unit) + ' rms) makes its edges jitter: worked out for Gaussian noise, the part of its output\u2019s noise not in step with the input\u2019s taken with the input noise\u2019s spectrum');
  return tidy(out);
}
/* a bias tee: the RF input through its capacitor (a high-pass at fc), the DC through its inductor (a low-pass), added */
function biasTee(el, RF, DC) {
  const fc = Math.max(1e-6, el.fc);
  return sum(through(RF, f => cdiv([0, f / fc], [1, f / fc]), 'V'), through(DC, f => cdiv([1, 0], [1, f / fc]), 'V'), 1, 1);
}
/* a DAQ: its input sampled at fs and read with bits over +-range. Each tone lands at its alias
   in 0 to fs/2 (folded tones come back with their phase reversed; one at a multiple of fs reads
   as DC), and all the noise, with the quantisation's own (one step squared over 12), folds into
   that band, taken as flat there. Its output is the signal as read, rebuilt. */
function daq(el, S, note) {
  const fs = Math.max(1e-3, el.rate), bits = Math.round(clamp(el.bits, 1, 32)), rng = Math.max(1e-9, el.range), lsb = 2 * rng / 2 ** bits;
  S = clipSig(S, -rng, rng, 'Its input', note, true);
  if (S.refused) return { out: S, info: { fs, bits, lsb, qn: lsb / Math.sqrt(12), sd: 0, folded: [] } };
  const out = zero(S.unit), folded = [];
  out.dc = S.dc;
  for (const t of S.tones) {
    let fa = t.f % fs, im = t.im;
    if (fa > fs / 2) { fa = fs - fa; im = -im; }
    if (fa <= 1e-9 * fs) out.dc += t.re;
    else if (Math.abs(fa - fs / 2) <= 1e-9 * fs) addTone(out.tones, fs / 2, t.re, 0);
    else addTone(out.tones, fa, t.re, im);
    if (t.f > fs / 2 * (1 + 1e-9)) folded.push({ f: t.f, fa, amp: Math.hypot(t.re, t.im) });
  }
  const sd = elecNoiseRms(S, 0.01, 1e10), qn = lsb / Math.sqrt(12), dens = (sd * sd + qn * qn) / (fs / 2);
  for (let i = 0; i < NF; i++) out.psd[i] = FG[i] <= fs / 2 ? dens : 0;
  if (folded.length) note(folded.length + ' tone' + (folded.length > 1 ? 's' : '') + ' above half its sample rate (' + fmtHz(fs / 2) + ') fold back as aliases');
  return { out: tidy(out), info: { fs, bits, lsb, qn, sd, folded: folded.sort((a, b) => b.amp - a.amp) } };
}
/* ---------- the network, solved ----------
   Every output's signal, in the order the wires need: a block is worked out once all that
   feeds it is. An input left open reads nothing; a loop is reported and its blocks read
   nothing. Returns { out: Map(pkey -> signal), warn: Map(element id -> [notes]) }. */
let memo = { key: null, R: null }, liteMemo = { key: null, R: null };
/* ---------- driven parts on the bench ----------
   A part with a signal on a drive input (a laser's power or frequency, a modulator, a fibre stretcher, a chip's phase
   shifter, a steering mirror, a mirror on a piezo) stands, on the bench, where that signal puts it, by the one law of the
   input (applyDrive), which the photodiodes' levels and a servo's loop go by too. Its settings are where it rests: the file
   keeps them and the panel shows them. What the wires carry is the network's alone, so it is worked out without the light
   (solve(true)) and is the same on the page and in every worker; an input that hangs on a photodiode, a loop through the
   light, is left at rest here.
   The level shown is the signal's mean (an upconverter's IF, whose power goes as the volts squared: its rms), and while
   its drive plays (state/clock.js driveTime) the signal as it stands at the clock's time. A drive with nothing up to
   SLOW_HZ is not shown moving: the part stands at its mean and the photodiodes follow it (opticalSignals), from the
   parts at rest (drv.hold). A chopper is its own drive: open where it rests, and as its blade stands while it plays.
   The tracer sets the parts for the length of a trace (driveOn, in traceSceneOnce), its key carries their levels
   (driveKey), and what each laser launched is noted on the trace for whatever reads it after (srcPw). */
export const SLOW_HZ = 5;
const drv = { hold: 0, posed: 0, mean: 0, T: null, looped: false };
const restSaid = () => { drv.hold++; try { return traceKeyRestNow(); } finally { drv.hold--; } };
const restKey = () => look('key at rest', restKeyNow);
/* the trace's key, as it stands (traceKeyNow), once in a look */
export const keyInLook = () => look('key', traceKeyNow);
const restKeyNow = () => { drv.hold++; try { return traceKeyNow(); } finally { drv.hold--; } };
/* the quickest that is seen moving: SLOW_HZ of the clock's, so in Slow motion as many times quicker as the clock is slower */
export const slowHz = () => SLOW_HZ / CLOCK.rate;
const isSlow = t => t.f > 0 && t.f <= slowHz() && Math.hypot(t.re, t.im) > 0;
/* a signal at time T: its whole waveform where it repeats slowly and can be followed (a slow square's edges with it), else
   its slow tones alone */
const waveKept = new WeakMap();
/* a signal known at every moment by how it was made (core/wave-at.js), of nothing too quick to be seen */
const followed = S => { const R = recipeOf(S); return !!R && R.top <= slowHz(); };
function signalAt(S, T) {
  if (T === null || !S.tones.some(isSlow)) return S.dc;
  if (followed(S)) return waveAt(recipeOf(S), T, 0, 1)[0];
  if (!waveKept.has(S)) waveKept.set(S, { W: S.tones.length >= 10 ? oneCycle(S, CYCLE) : null, R: sigRange(S) });
  const { W, R } = waveKept.get(S), within = v => clamp(v, R.lo, R.hi);       // (a cut-off series rings past where the signal goes: light under nothing)
  if (W) return within(W.v[((Math.round(T * W.f0 * CYCLE) % CYCLE) + CYCLE) % CYCLE]);
  const f0 = S.tones.length < 10 ? commonF0(S.tones, CYCLE / 4) : 0, all = f0 > 0 && f0 <= slowHz();
  return within(S.dc + S.tones.reduce((a, t) => a + (all || t.f <= slowHz() ? t.re * Math.cos(2 * Math.PI * t.f * T) - t.im * Math.sin(2 * Math.PI * t.f * T) : 0), 0));
}
/* what of it is too quick to be seen at time T, about nothing: those tones (all of them in the steady state, T null) */
function quickRest(S, T) {
  if (T === null || !S.tones.some(isSlow)) return S.tones;
  if (followed(S)) return [];
  signalAt(S, T);
  if (waveKept.get(S).W) return [];
  const f0 = commonF0(S.tones, CYCLE / 4);
  return f0 > 0 && f0 <= slowHz() && S.tones.length < 10 ? [] : S.tones.filter(t => t.f > slowHz());
}
/* every drive on the bench: [{ el, port, S, id, from }], id the drive it plays with (what makes it), from their names */
const canDrive = () => project.elements.some(e => e.type === 'chopper') || (project.fibres || []).some(F => F.wire);
/* what the circuits' answer and all read from it go by beside the bench as it is set (inLook): null where the bench is
   being set by hand, at a drive's levels or for a study's step, and nothing may be taken as it was */
const lookOf = () => (drv.hold || drv.posed || drv.mean || STUDY.step ? null : [project, project.elements, project.elements.length, lastTrace, lastTraceKey, clockShown(), viewTime(), CLOCK.rate, CLOCK.hold, detFieldGen, answersGen, FL.gen, DRV.gen, loopGen(), loopLast(), MODS.rev]);
const look = (name, make, same) => { const of = lookOf(); return of ? inLook(name, of, make, same) : make(); };
const sameSaid = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
function drivesNow() {
  const K = look('drives', () => { const D = drivesOnBench(); return { D, looped: drv.looped }; }, (a, b) => a.looped === b.looped && a.D.length === b.D.length && a.D.every((d, i) => d.el === b.D[i].el && d.S === b.D[i].S && d.port === b.D[i].port));
  drv.looped = K.looped;
  return K.D;
}
/* the signal of a drive paused by itself, the level it is held at (state/clock.js CLOCK.hold): null for one that is not */
function heldAt(el, port, unit) {
  const q = CLOCK.hold.get(el.id + '|' + (port || ''));
  return q ? q.S || (q.S = Object.assign(zero(unit), { dc: q.v })) : null;
}
function drivesOnBench() {
  if (!canDrive()) return [];
  const L = solve(true), out = [], lock = lockNow();      // (lock: the servo's lock being played: its drives where the run has them then)
  drv.looped = false;
  for (const el of project.elements) {
    if (el.type === 'chopper') { const S = chopKept(el), h = heldAt(el, null, S.unit); out.push({ el, port: null, S: h || S, id: el.id, from: [el.id], ...(h ? { free: S } : {}) }); continue; }
    const D = L.get(el.id);
    if (!D || el.retro) continue;
    for (const port of Object.keys(D)) {
      const d = D[port];
      if (d.loop) drv.looped = true;
      if (d.S.refused || d.loop) continue;
      const x = lock && lockLevel(lock, el.id, port);
      if (x !== null) { out.push({ el, port, S: { dc: x, tones: [], psd: NO_PSD, unit: d.S.unit }, id: d.id, from: d.from }); continue; }
      // (free: what it is when it is not held)
      const Fa = actFactors(el, port), k = JSON.stringify(Fa), h = heldAt(el, port, d.S.unit);
      if (!d.by.has(k)) d.by.set(k, loopNoise(Fa.length ? through(d.S, f => factorsH(Fa, f), d.S.unit) : d.S, d.act, true));
      out.push({ el, port, S: h || d.by.get(k), id: d.id, from: d.from, ...(h ? { free: d.by.get(k) } : {}) });
    }
  }
  return out;
}
/* a drive of a servo's loop with the noise it has there with the loop closed (its own and what the loop makes of the rest's
   are not two noises that add); drawn: none, where it is too fine for the light to show (engines/loop.js) */
const NO_PSD = new Float64Array(NF);
const loopNoise = (S, act, drawn) => (act && !S.refused ? Object.assign({}, S, { psd: drawn && act.still ? NO_PSD : Float64Array.from(act.psd) }) : S);
let chopMemo = new Map();
function chopKept(el) {
  const k = el.f + '|' + el.duty + '|' + el.phase;
  if (!chopMemo.has(k)) { if (chopMemo.size > 50) chopMemo = new Map(); chopMemo.set(k, chopWave(el, 1)); }
  return chopMemo.get(k);
}
/* the level a drive puts its part at now */
function driveLevel(d) {
  if (d.free) return d.S.dc;
  const T = drv.mean ? null : driveTime(d.id);
  // (a chopper: its blade as it stands; open, too quick to be seen, as in the steady state)
  if (!d.port) return T === null || !d.S.tones.some(isSlow) ? 1 : signalAt(d.S, T);
  const v = signalAt(d.S, T);
  if (d.port !== 'if') return v;
  return Math.sqrt(v * v + quickRest(d.S, T).reduce((a, t) => a + (t.re * t.re + t.im * t.im) / 2, 0));
}
/* a level as the trace's key names it, and as the bench is traced at it: a sine is at one level twice a cycle, going up and coming
   down, the two apart in their last digit. Traced as they were, the trace kept from the one was shown for the other by the page and
   not by its worker, whose fields the page then turned away as another light's, and asked for again until the step was given up */
const asNamed = v => +v.toPrecision(9);
const driveKey = () => { if (drv.hold) return ''; const D = drivesNow(); return D.length ? JSON.stringify(D.map(d => [d.el.id, d.port, d.port ? asNamed(driveLevel(d)) : driveLevel(d) > 0.5, ...(quickable(d.el, d.port) ? [tonesKey(d.S)] : [])])) : ''; };
/* the lasers of a tab whose power is driven, as the bench is seen in time: [id, the most each comes to over its drive's cycle, mW];
   what is too quick to be seen stands at its mean. None in Steady state */
function lasersMost(tab) {
  const out = [];
  if (viewTime() === null) return out;
  for (const d of drivesNow()) {
    if (d.el.type !== 'source' || !d.port || d.port === 'fm' || d.el.bench !== tab) continue;
    const S = followed(d.S) ? d.S : { dc: d.S.dc, tones: d.S.tones.filter(isSlow) };
    if (!S.tones.length) continue;
    const R = sigRange(S);
    if (d.port === 'if') { const c = Object.assign({}, d.el); applyDrive(c, Math.max(Math.abs(R.lo), Math.abs(R.hi)), 'if'); out.push([d.el.id, lineMw(c)]); continue; }
    const k = Math.max(0, ...[R.lo, R.hi].map(v => 1 + modk(d.el) / 100 * v));
    for (const e of project.elements) if (e.type === 'source' && (e === d.el || splitRoot(e) === d.el)) out.push([e.id, lineMw(e) * k]);
  }
  return out;
}
/* put the driven parts (or the one given) where their drives have them; hands back what puts them back at rest */
function driveOn(one) {
  if (drv.hold || drv.posed) return () => {};
  const D = drivesNow().filter(d => !one || d.el === one);
  if (!D.length) return () => {};
  // (a laser's split copies go with it, and are brought in step with it by the trace)
  const els = new Set(D.map(d => d.el));
  if (D.some(d => d.el.type === 'source')) for (const e of project.elements) if (e.type === 'source') els.add(e);
  const snap = [...els].map(e => [e, Object.assign({}, e)]);
  drv.posed++;
  const back = () => { drv.posed--; for (const [e, s] of snap) { for (const k of Object.keys(e)) if (!(k in s)) delete e[k]; Object.assign(e, s); } };
  const Q = fastPlan(D, drv.T === null ? lastTrace.quick || 0 : drv.T);
  try { for (const d of D) { const q = Q && Q.get(d); applyDrive(d.el, asNamed(driveLevel(q ? Object.assign({}, d, { S: q.slow }) : d)), d.port, q && q.F); } } catch (err) { back(); throw err; }
  return back;
}
/* ---------- drives too quick to follow level by level ----------
   A drive is followed by setting its part at level after level (opticalAt), as if the light were across the bench at once. The
   light is T on its way (lightTime), so that leaves out about 2 pi f T of what a tone at f does. Where that is more than
   QUICK the tones are written on the light by the part instead, as sidebands (core/fastdrive.js), and the bench's own delays,
   cavities and dispersion act on each. Both follow from the part's one law and agree where they meet.
   What stays level by level, whatever its speed: the slower tones and the noise of the same drive, a chopper, a mirror's
   drives, a waveplate's, a horn's, and every drive on a bench with a servo's loop round the light. */
const QUICK = 1e-3, QUICK_NEAR = 0.03, QUICK_LOST = 0.01;
const tonesOf = new WeakMap();
const tonesKey = S => { if (!tonesOf.has(S)) tonesOf.set(S, JSON.stringify(S.tones.filter(t => t.f > SLOW_HZ))); return tonesOf.get(S); };
/* can what this input does be written on the light as sidebands, on this bench */
function quickable(el, port) {
  if (el.mmw || !port || port === 'if' || el.type === 'mirror' || el.type === 'waveplate' || isLaser(el) && el.tau > 0) return false;
  const E = project.elements, free = el.type === 'source' || el.type === 'eom' || el.type === 'aom', rays = lightMode() === 'rays';
  // (rays carry no beat, so nothing could read sidebands in them)
  if (rays && (free || E.some(e => e.type === 'fibre') && E.some(e => e.type === 'detector'))) return false;
  // (a pulse's samples are not split by a modulator; a doubling crystal makes each sideband's harmonic alone, not their sums)
  if (E.some(e => e.type === 'nlc' || isLaser(e) && e.tau > 0)) return false;
  return !free || (el.type === 'source' ? [el] : E.filter(e => e.type === 'source')).every(e => beamOn(e));
}
/* How long the light that matters is on its way, s: each beam's and each fibre wave's time from its laser, weighed by its
   amplitude (light of power p moves what beats with the rest by its square root); in the diffracted field, a cavity's own
   decay with it */
function lightTime() {
  let T = 0;
  for (const b of lastTrace.beams || []) if (b.w > 0) T = Math.max(T, Math.min(1, Math.sqrt(b.w)) * ((b.gpl || 0) + (b.endEl ? (b.ng || b.n || 1) * (b.len3 || b.len) : 0)));
  const net = lastTrace.net;
  if (net) for (const m of [net.pd, net.tips]) for (const G of m.values()) for (const L of G.values()) for (const w of L) T = Math.max(T, Math.min(1, Math.hypot(...w.E)) * (w.dl || 0));
  T /= C_MM;
  if (lightMode() === 'field') for (const c of findCavities()) if (c.seen.linewidth > 0) T = Math.max(T, 1 / (Math.PI * c.seen.linewidth));
  return T;
}
/* a drive's signal with T of the light's time to cross: { slow: what stays level by level, F: the rest, q: how much following
   it by levels would leave out }, or null where levels do for all of it; F null where it is made of too many frequencies */
const QF = new Map();
function quickPart(S, T) {
  const top = mostIn(S.tones, t => Math.hypot(t.re, t.im), 0);
  if (!(top > 0)) return null;
  const at = t => 2 * Math.PI * t.f * T, q = mostIn(S.tones, t => at(t) * Math.hypot(t.re, t.im) / top);
  if (!(q > QUICK)) return null;
  // (a waveform that repeats goes whole, all its harmonics together; else each tone by its own speed)
  const f0 = S.tones.length <= 400 ? commonF0(S.tones, CYCLE / 4) : 0, whole = f0 > SLOW_HZ, on = t => whole || f0 <= SLOW_HZ && t.f > SLOW_HZ && at(t) > QUICK;
  const quick = S.tones.filter(on);
  if (!quick.length) return null;
  const key = JSON.stringify(quick);
  if (!QF.has(key)) {
    if (QF.size > 60) QF.clear();
    const only = Object.assign(zero(S.unit), { tones: quick });
    let F = null;
    if (whole) { const C = oneCycle(only, CYCLE); F = C && { K: [C.f0], M: CYCLE, v: Array.from(C.v) }; } else {
      const K = quick.length <= 400 ? clocksOf(quick.map(t => t.f)) : null, M = K && K.length > 1 ? 128 : CYCLE, L = K && quick.every(t => { const c = clockAt(K, t.f); return c && Math.max(Math.abs(c[0]), Math.abs(c[1])) < M / 2; }) ? overClocks(only, K, M) : null;
      F = L && { K: L.dep === 3 ? K : [K[L.dep - 1]], M, v: Array.from(L.v) };
    }
    QF.set(key, F);
  }
  const slow = zero(S.unit); slow.dc = S.dc; slow.psd = S.psd; slow.tones = S.tones.filter(t => !quick.includes(t));
  return { slow, F: QF.get(key), q };
}
/* the quick drives among these, with the light T on its way: Map(drive -> { slow, F, q }), or null where there are none */
function fastPlan(D, T) {
  if (!(T > 0) || drv.looped) return null;
  const P = new Map();
  for (const d of D) if (d.port && d.S && !d.S.refused && quickable(d.el, d.port)) { const q = quickPart(d.S, T); if (q && q.F) P.set(d, q); }
  // (a chip is solved over the sidebands of one frequency: with more on it, its drives stay by levels)
  const chip = d => (d.el.type === 'pic' ? chipOf(d.el) : null), on = new Map();
  for (const [d, q] of P) { const c = chip(d); if (c) on.set(c, (on.get(c) || new Set()).add(q.F.K.join())); }
  for (const d of [...P.keys()]) { const c = chip(d); if (c && (on.get(c).size > 1 || P.get(d).F.K.length > 1)) P.delete(d); }
  return P.size ? P : null;
}
/* the tracer's side: with the drives at their levels traced, does any need writing on the light (the light's time, or 0); the
   time it is traced for (0: none; null: as the bench last was); and whether what was written held all but QUICK_LOST */
const quickDue = () => { if (drv.hold || drv.posed || !canDrive()) return 0; const D = drivesNow().filter(d => quickable(d.el, d.port) && d.S.tones.some(t => t.f > SLOW_HZ)), T = D.length ? lightTime() : 0; return fastPlan(D, T) ? T : 0; };
const quickFrom = T => { if (!drv.hold) drv.T = T; };
const quickHolds = () => { const P = fastPlan(drivesNow(), drv.T); return !P || [...P.values()].every(q => combLost(q.F) <= QUICK_LOST); };
/* The drives as the steady light goes through them (engines/steady.js), or null where none moves: { key, still: [[drive, its
   level]], groups }. A group is the drives that keep time with one another, { all(v): their levels where one signal sets them
   all, at v; wave(u): their levels at u of the way through their cycle; pts: that one signal's levels and how long it is at
   each, or null where they differ }. A quick drive's part that is on the light as sidebands stands still here (q.slow) */
/* a drive's rms noise over all it carries, kept by its density, which is never written again once the drive has it */
const sdOf = new WeakMap();
const driveSd = S => { let v = sdOf.get(S.psd); if (v === undefined) sdOf.set(S.psd, v = elecNoiseRms(S, 0.01, 1e10)); return v; };
/* what the steady light depends on, as a key: the bench and what drives it, and where the drives that play have it; '' where
   nothing is driven, nothing is left to average, or a loop holds the light. said: without the counts the page and a worker each
   keep of their own, for a key they share */
export const steadySig = said => look(said ? 'steady, said' : 'steady', () => steadySigNow(said));
function steadySigNow(said) {
  if (drv.hold || drv.mean || !canDrive()) return '';
  const T = viewTime(), D = drivesNow().map(d => [d, quickRest(d.S, T), d.port ? driveSd(d.S) : 0]);
  return drv.looped || !D.some(([, q, sd]) => q.length || sd > 0) ? '' : (said ? restSaid() : restKey()) + '|' + JSON.stringify(D.map(([d, q, sd]) => [d.el.id, d.port, d.from, signalAt(d.S, T), q, sd]));
}
export function steadyDrives() {
  if (!canDrive()) return null;
  const T0 = viewTime(), D = drivesNow();
  if (drv.looped) return null;
  const Q = fastPlan(D, drv.T === null ? lastTrace.quick || 0 : drv.T), still = [], vars = new Map();
  for (const d of D) {
    const q = Q && Q.get(d), S0 = q ? q.slow : d.S, S = T0 === null ? S0 : Object.assign({}, S0, { dc: signalAt(S0, T0), tones: quickRest(S0, T0) }), F = q ? q.F : undefined, e = { d, F };
    const sd = d.port ? driveSd(S) : 0;
    if (d.port === 'if' || !S.tones.some(t => Math.hypot(t.re, t.im) > 0) && !(sd > 0)) { still.push([e, driveLevel(q ? Object.assign({}, d, { S: S0 }) : d)]); continue; }
    const k = d.port ? d.from.join() + '|' + JSON.stringify([S.dc, S.tones, sd]) : d.el.id;
    if (!vars.has(k)) vars.set(k, { S, sd, chop: d.port ? null : d.el, on: [] });
    vars.get(k).on.push(e);
  }
  if (!vars.size) return null;
  const groups = [];
  for (const V of vars.values()) {
    const g = V.S.tones.length && groups.find(q => q.T.length && q.T.length + V.S.tones.length <= 800 && commonF0([...q.T, ...V.S.tones], CYCLE / 4));
    if (g) { g.V.push(V); g.T = g.T.concat(V.S.tones); } else groups.push({ V: [V], T: [...V.S.tones] });
  }
  return { still, groups: groups.map(({ V, T }) => {
    const f0 = T.length ? commonF0(T, CYCLE / 4) : 0, slow = T.length ? leastIn(T, t => t.f) : 0;
    // (tones that share no period: moments spread over a long run of them)
    const at = V.map(v => {
      const C = f0 ? overOne(v.S, f0) : null;
      // (a clipped signal's own waveform, looked up at moments as spread: its tones are thousands)
      const w = !C && waveOf(v.S) ? waveOf(v.S).get() : null;
      const s = C ? u => C[Math.floor(u * CYCLE) % CYCLE] : w ? u => w[Math.floor((u * 997.13 % 1) * w.length)] : u => v.S.dc + v.S.tones.reduce((a, t) => { const p = 2 * Math.PI * t.f * (u * 997.13 / slow); return a + t.re * Math.cos(p) - t.im * Math.sin(p); }, 0);
      return v.chop ? u => +(s(u) > 0.5) : s;
    });
    const one = V.length === 1 ? V[0] : null, sd = one ? one.sd : 0;
    let pts = null;
    if (one && one.chop) { const a = clamp(one.S.dc, 0, 1); pts = [[1, a], [0, 1 - a]].filter(p => p[1] > 0); } else if (one) {
      const N = T.length ? f0 ? CYCLE : 4 * CYCLE : 1, L = Array.from({ length: N }, (_, m) => [T.length ? at[0]((m + 0.5) / N) : one.S.dc, 1 / N]);
      pts = sd > 0 ? L.flatMap(([x, w]) => GH3.map(([z, g]) => [x + z * sd, w * g])) : L;
    }
    return { on: V.map(v => v.on), all: v => [v], wave: u => at.map(a => a(u)), pts };
  }) };
}
/* a signal over one cycle of f0, a long series smoothed as the scope draws it */
function overOne(S, f0) {
  const v = new Float64Array(CYCLE).fill(S.dc), top = mostIn(S.tones, t => Math.round(t.f / f0)), long = S.tones.length >= 10;
  for (const t of S.tones) { const n = Math.round(t.f / f0), a = long ? Math.PI * n / (top + 1) : 0, g = a ? Math.sin(a) / a : 1; for (let m = 0; m < CYCLE; m++) { const p = 2 * Math.PI * n * (m + 0.5) / CYCLE; v[m] += g * (t.re * Math.cos(p) - t.im * Math.sin(p)); } }
  return v;
}
/* the bench traced with its drives at one moment's levels (steadyMoments), and read */
export function steadyLevels(D, at, read) {
  const V = D.groups.flatMap(g => g.on);
  return withOptics(() => {
    for (const [{ d, F }, v] of D.still) applyDrive(d.el, v, d.port, F);
    V.forEach((on, i) => { for (const { d, F } of on) applyDrive(d.el, at[i], d.port, F); });
  }, read);
}
/* how far a steering mirror stands from rest now, degrees: [turned in the plane, tipped out of it] */
function steerPose(el) {
  if (!el.steer || el.type !== 'mirror') return [0, 0];
  const a = el.angle, t = el.tip || 0, back = driveOn(el);
  try { return [el.angle - a, (el.tip || 0) - t]; } finally { back(); }
}
/* a waveplate's retardance now, in waves: what it rests at and what its signal adds */
function retardNow(el) {
  const back = driveOn(el);
  try { return el.retard; } finally { back(); }
}
/* the drives as the page plays them, one a source: { id, from, to: [the drives], f: its slowest Hz, held }; only those
   slow enough to watch */
/* and every drive on the bench, quick ones too: { id, from, to, f: the Hz of its strongest tone }, the quickest first */
function driveAll() {
  const by = new Map();
  for (const d of drivesNow()) {
    const t = (d.free || d.S).tones.reduce((a, q) => (q.f > 0 && (!a || Math.hypot(q.re, q.im) > Math.hypot(a.re, a.im) * (1 + 1e-9)) ? q : a), null);
    if (!t) continue;
    const g = by.get(d.id) || { id: d.id, from: d.from, to: [], f: 0 };
    g.to.push(d); g.f = Math.max(g.f, t.f); by.set(d.id, g);
  }
  return [...by.values()].sort((a, b) => b.f - a.f);
}
function driveGroups() {
  const by = new Map();
  for (const d of drivesNow()) {
    const T = (d.free || d.S).tones.filter(isSlow);
    if (!T.length) continue;
    const g = by.get(d.id) || { id: d.id, from: d.from, to: [], f: Infinity };
    g.to.push(d); g.f = leastIn(T, t => t.f, g.f); by.set(d.id, g);
  }
  return [...by.values()];
}
const drivesOf = el => drivesNow().filter(d => d.el === el);
/* the slow tones of the drives that run: do any, their Hz on the bench's clock ([…], each once, slowest first: a waveform that repeats by its
   lowest), and what of them a cycle's steps depend on */
const slowRun = () => drivesNow().filter(d => driveRuns(d.id) && d.S.tones.some(isSlow));
// (a servo's lock being played: everything goes by its run, round and round)
const lockPlays = () => driveRuns(LOCK_ID) && !!lockNow();
const drivesMoving = () => lockPlays() || slowRun().length > 0;
const driveRates = () => lockPlays() ? [CLOCK.rate / (LOCK_ROUND * CLOCK.run)] : [...new Set(slowRun().flatMap(d => {
  const f0 = commonF0(d.S.tones, CYCLE / 4);
  return f0 > 0 && d.S.tones.some(t => Math.abs(t.f - f0) < 1e-9 * f0) ? [f0 * CLOCK.rate] : d.S.tones.filter(isSlow).map(t => t.f * CLOCK.rate);
}))].sort((a, b) => a - b);
const driveShape = () => slowRun().map(d => [d.el.id, d.port, d.S.dc, d.S.tones.map(t => [t.f, t.re, t.im])]);
/* the bench and its wiring, as a loop's answer goes by them; the bench as it stands */
const elecBlocks = (els, wires) => JSON.stringify([els.map(e => { const { x, y, angle, name, bench, sweeps, ...rest } = inOrder(e); return rest; }), wires.map(F => [F.a, F.b])]);
const loopKey = (els, blocks) => restKey() + '|' + blocks + (els.some(e => e.mod) ? '|' + MODS.rev : '');
const loopKeyNow = () => { const els = project.elements.filter(e => e.type === 'elec' && ELEC_KINDS[e.kind]); return loopKey(els, elecBlocks(els, (project.fibres || []).filter(F => F.wire))); };
export const solve = lite => look(lite ? 'wires' : 'circuits', () => solveNow(lite));
function solveNow(lite) {
  const els = project.elements.filter(e => e.type === 'elec' && ELEC_KINDS[e.kind]), wires = (project.fibres || []).filter(F => F.wire);
  // with light in it, the bench as a whole (the trace's key) decides it
  const optical = wires.some(F => [F.a, F.b].some(p => { const E = getEl(p[0]); return E && E.type !== 'elec'; })) || project.elements.some(e => e.type === 'chopper');
  // what the network is: each block's settings and the wiring, not where a block sits on the bench
  const blocks = elecBlocks(els, wires);
  // (lite: only what the wires carry to the bench's own parts, which no light decides: see driven parts above)
  // (and which of a part's drives each wire comes to, by name: a mirror made a piezo's from a steering one has another on the same port)
  const lkey0 = lite ? blocks + wires.map(F => [F.a, F.b].map(p => { const E = getEl(p[0]); return E && E.type !== 'elec' ? E.type + ':' + elecExtra(E).map(q => q.name) : ''; })).join('|') : '';
  const key0 = lite ? '' : (optical ? restKey() + '|' + detFieldGen + '.' + FL.gen + '.' + DRV.gen + (STUDY.step ? '.study' + STUDY.n : '') + (CLOCK.hold.size ? '|held ' + [...CLOCK.hold].map(([k, q]) => k + q.v) : '') : '') + '|' + blocks + (els.some(e => e.mod) ? '|' + MODS.rev : '');   // a mod's block: as its results stand
  // (and where a loop's solve stands: the open bench while it is worked out, the loop's answer once it is; asked for
  // first, as a loop solved here and now changes it)
  // (the loop's own key: the bench and its wiring, not the field results its photodiodes come back with)
  // (and what the wires carry from a servo of such a loop is known without the light too: its output, as solved)
  const looped = optical && !(lite && (loopAtRest() || !loopSystem())), lkey = looped ? loopKey(els, blocks) : '';
  const seeds = lite && !looped ? null : loopSeeds(lkey), stand = lite && !looped ? '' : loopState(lkey), key = lite ? lkey0 + (looped ? lkey + stand : '') : key0 + stand;
  if ((lite ? liteMemo : memo).key === key) return (lite ? liteMemo : memo).R;
  const feed = new Map(wires.map(F => [pkey(...F.b), F.a]));     // an input's port, to the output wired to it
  const out = new Map(), warn = new Map(), state = new Map(), lock = new Map(), light = new Map(), thru = new Map();   // (thru: that light through time, by detKey; light: what each photodetector takes in with the drives as they are, mW)
  const note = (el, msg) => { if (!warn.has(el.id)) warn.set(el.id, []); if (!warn.get(el.id).includes(msg)) warn.get(el.id).push(msg); };
  const byId = new Map(els.map(e => [e.id, e]));
  const input = (el, i, allowEmpty = false) => {
    const src = feed.get(pkey(el.id, i));
    if (!src) return allowEmpty ? null : zero();
    const E = byId.get(src[0]);
    if (!E) return fromOptics(src);
    // (an output already known, a lock-in's internal oscillator, is read as it is, not through its block a second time:
    // its SINE OUT round through the light and back into its own input is no loop)
    if (!out.has(pkey(...src))) visit(E);
    return out.get(pkey(...src)) || (allowEmpty ? null : zero());
  };
  // an optical part's output: a chopper's reference, or a photodiode's, which needs the light
  // worked out with every drive on the bench (once, the first time one is asked for)
  let optState = 0;
  const fromOptics = src => {
    const O = getEl(src[0]);
    if (!O) return zero();
    if (O.type === 'chopper') { const h = heldAt(O, null, ''); return h ? Object.assign(zero(), { dc: h.dc > 0.5 ? 5 : 0 }) : chopRef(O); }
    if (!isDet(O) || lite) return zero();                    // (a photodiode's output into a drive is a loop through the light: nothing, as below)
    if (optState === 1) { note(O, 'Its output feeds back into the light it reads: loops through the light are not solved, so it reads nothing'); return zero(); }
    runOptics();
    return out.get(pkey(...src)) || zero();
  };
  // the light through time at every photodiode, with every drive on the bench: once, when a
  // photodiode's output is first asked for, or at the end when something drives the light
  // (so each one's own signal plot shows it, wired or not)
  let driven = false;
  const runOptics = () => {
    if (optState === 0) {
      optState = 1;
      const drives = [], dets = [];
      for (const E of project.elements) {
        if (E.type === 'elec') continue;
        if (E.type === 'chopper') { const h = heldAt(E, null, ''); drives.push(h ? { el: E, port: null, S: h } : { el: E }); }
        const base = portsOf(E).length - elecExtra(E).length;
        elecExtra(E).forEach((P, k) => {
          // (through the actuator's own response, where it has one)
          if (P.elec === 'in' && feed.has(pkey(E.id, base + k))) { const Fa = actFactors(E, P.name), S0 = input(E, base + k), h = heldAt(E, P.name, S0.unit); drives.push({ el: E, port: P.name, from: pkey(...feed.get(pkey(E.id, base + k))), S: h || loopNoise(Fa.length && !S0.refused ? through(S0, f => factorsH(Fa, f), S0.unit) : S0, seeds && seeds.acts && seeds.acts.get(pkey(E.id, P.name))) }); }
        });
        // (a QPD read as its three outputs, each through time on its own, and all the light on it, its gap's too: 'all')
        if (isDet(E) && elecExtra(E).length) { if (E.qpd) for (const ch of [...QPD_CH, 'all']) dets.push({ el: E, ch }); else dets.push(...(isPair(E) ? diodesOf(E) : []).map(el => ({ el })), { el: E }); }
      }
      driven = drives.length > 0;
      // a drive that could not be worked out (clipped upstream): the light it moves is not worked out either
      const bad = drives.filter(D => D.S && D.S.refused);
      if (bad.length) {
        for (const D of bad) note(D.el, 'Its ' + D.port + ' input is ' + upstreamWhy(D.S) + ': it stands at rest on the bench, and the photodiodes read nothing worked out');
        for (const D of dets) if (D.ch !== 'all') {
          const [E, k] = detPort(D);
          out.set(pkey(E.id, k), refusedSig('V', bad[0].S.cause ? 'a drive not worked out' : 'a drive clipped upstream', bad[0].S.cause));
          if (D.ch !== 'y' && D.ch !== 'sum') note(E, 'A drive on the bench (' + bad[0].el.name + ') is ' + upstreamWhy(bad[0].S) + ': neither is the light here');
        }
        curDrives = drives.filter(D => !(D.S && D.S.refused));
        optState = 2;
        return;
      }
      curDrives = drives;
      const OS = opticalSignals(drives, dets, stand.startsWith('|loopwait'));
      meanBench(() => { for (const D of dets) {
        if (D.ch === 'all') { thru.set(detKey(D), OS.P.get(detKey(D))); continue; }
        const [E, k] = detPort(D);
        const P = OS.P.get(detKey(D)), why = E.type === 'detector' ? detectorReading(D.el).refused : '';
        if (why) { if (D.ch !== 'y' && D.ch !== 'sum') note(E, why); out.set(pkey(E.id, k), refusedSig('V', 'not read in this light model', 'its light is not read in this light model')); continue; }
        if (P.pending) { if (D.ch !== 'y' && D.ch !== 'sum') note(E, 'Its light is being worked out at each level of its drive: its output follows when it is'); out.set(pkey(E.id, k), pendingSig('V')); continue; }
        if (OS.old && !P.refused && D.ch !== 'y' && D.ch !== 'sum') note(E, 'Updating: its output with the drives on is of a moment ago');
        if (P.apart) { if (D.ch !== 'y' && D.ch !== 'sum') note(E, apartSays(P.apart)); out.set(pkey(E.id, k), refusedApart('V', P.apart)); thru.set(detKey(D), P); continue; }
        if (P.refused && D.ch !== 'y' && D.ch !== 'sum') note(E, 'Its light is not worked out (' + P.refused + '): neither is its output');
        if (!P.refused && !D.ch) light.set(D.el.id, P.dc);
        thru.set(detKey(D), P);
        out.set(pkey(E.id, k), P.refused ? refusedSig('V', P.refused) : detOutput(D.el, P, m => note(E, m), D.ch));
      } });
      for (const m of OS.notes) for (const { el: E, ch } of dets) if (ch !== 'y' && ch !== 'sum' && ch !== 'all' && wires.some(F => F.a[0] === E.id)) note(E, m);
      optState = 2;
    }
  };
  const isOff = el => !!(el.off && netSwitched(el));
  const visit = el => {
    const st = state.get(el.id);
    if (st === 2) return;
    if (st === 1) { note(el, 'Part of a loop: loops are not solved yet, so it reads nothing'); return; }
    state.set(el.id, 1);
    const K = ELEC_KINDS[el.kind], nIn = K.ins.length, set = (j, S) => out.set(pkey(el.id, nIn + j), S);
    const setLate = (name, S) => out.set(pkey(el.id, lateIx(K, name)), S), late = name => input(el, lateIx(K, name));
    const caseOff = isOff(el);
    const In = K.ins.map((_, i) => input(el, i, el.kind === 'custom'));
    // an input that could not be worked out (clipped upstream past what can be followed): nothing is worked out from it
    // (a servo round a loop through the light has its output from the loop's own solve, which checks its inputs itself)
    const refusedIn = caseOff || (el.kind === 'servo' && out.has(pkey(el.id, nIn))) ? -1 : In.findIndex(S => S && S.refused);
    // (or one still being worked out: so is everything from it)
    const pendIn = refusedIn >= 0 && !!In[refusedIn].pending;
    if (refusedIn >= 0 && (el.kind === 'scope' || el.kind === 'spec'))
      In.forEach((S, i) => { if (S && S.refused) note(el, 'Input ' + K.ins[i] + (S.pending ? ' is still being worked out: it is drawn when it is' : ' is ' + upstreamWhy(S) + ': it is not drawn')); });
    if (refusedIn >= 0 && el.kind !== 'scope' && el.kind !== 'spec') {
      // (drives that cannot be followed together are named once, at the top of its panel: apartSays)
      const apart = In[refusedIn].apart;
      note(el, apart ? apartSays(apart) : 'Input ' + K.ins[refusedIn] + (pendIn ? ' is still being worked out: so is this' : ' is ' + upstreamWhy(In[refusedIn]) + ': neither is this'));
      const cause = In[refusedIn].cause, why = cause ? 'input not worked out' : 'input clipped upstream', mk = () => pendIn ? pendingSig('V') : apart ? refusedApart('V', apart) : refusedSig('V', why, cause);
      K.outs.forEach((_, j) => set(j, mk()));
      (K.late || []).forEach(q => { if (q[1] === 'out') setLate(q[0], mk()); });
      if (el.kind === 'lockin' || el.kind === 'daq') lock.set(el.id, el.kind === 'lockin' ? { ok: false, refused: why } : null);
    }
    else if (K.mod) modBlock(el, K, In, set, m => note(el, m));
    // an instrument switched off at its POWER switch: nothing out of it (a lock-in reads nothing either)
    else if (caseOff) { K.outs.forEach((_, j) => set(j, zero())); (K.late || []).forEach(q => { if (q[1] === 'out') setLate(q[0], zero()); }); }
    else switch (el.kind) {
      // (an OUTPUT key off: its output open, nothing on it)
      case 'dc': { const S = zero(); if (el.out !== 'off') S.dc = el.v; set(0, S); break; }
      case 'sig': set(0, el.out === 'off' ? zero() : generator(el, false)); set(1, el.outsync === 'off' ? zero() : generator(el, true)); break;
      case 'noise': { const S = zero(), e2 = el.out === 'off' ? 0 : (el.psd * 1e-9) ** 2; for (let i = 0; i < NF; i++) S.psd[i] = FG[i] <= el.bw ? e2 : 0; set(0, S); break; }
      case 'amp': {
        if (In[0].unit === 'A') note(el, 'Its input is a current: a voltage amplifier reads it as volts; a TIA turns a current into a voltage');
        const S = clipSig(throughPole(In[0], el.gain, el.bw, 'V', () => (el.en * 1e-9) ** 2), -el.vmax, el.vmax, 'Its output', m => note(el, m), true);
        set(0, S); break;
      }
      case 'tia': {
        if (In[0].unit !== 'A' && (In[0].dc || In[0].tones.length)) note(el, 'Its input is a voltage: a TIA takes a current (a photodiode’s), and reads this as amps');
        // input current noise, and the feedback resistor's own (4kT/R)
        const S = clipSig(throughPole(In[0], el.gain, el.bw, 'V', () => (el.inoise * 1e-12) ** 2 + (el.gain > 0 ? 4 * KT / el.gain : 0)), -el.vmax, el.vmax, 'Its output', m => note(el, m), true);
        set(0, S); break;
      }
      case 'lpf': case 'hpf': case 'bpf': set(0, through(In[0], ELEC_FILTER[el.kind](el), In[0].unit)); break;
      case 'mixer': set(0, mixer(In[0], In[1], el.k)); break;
      case 'att': { const g = Math.pow(10, -Math.max(0, el.db) / 20); set(0, through(In[0], () => [g, 0], In[0].unit)); break; }
      case 'biastee': set(0, biasTee(el, In[0], In[1])); break;
      case 'comp': set(0, comparator(el, In[0], m => note(el, m))); break;
      case 'custom': {
        const S = customDcSignal(el.customDC, In[0], feed.has(pkey(el.id, 0)), m => note(el, m));
        if (S) set(0, S);
        break;
      }
      case 'daq': { const D = daq(el, In[0], m => note(el, m)); lock.set(el.id, D.info); set(0, D.out); break; }
      case 'sum': {
        const m = tonesMet(In[0], In[1]);
        if (m) note(el, 'Its inputs have tones at ' + (+m[0].toPrecision(6) >= 1e9 ? +(m[0] / 1e9).toPrecision(6) + ' GHz' : fmtHz(m[0])) + ' only ' + fmtHz(m[1]) + ' apart, closer than a part in 10\u2079: they are added as one frequency, and do not beat');
        set(0, sum(In[0], In[1], el.ga, el.gb)); break;
      }
      case 'servo': {
        if (out.has(pkey(el.id, nIn))) break;                  // round a loop: its output as the loop solve left it (seeded below)
        set(0, servoStatic(el, In[0], In[1], m => note(el, m))); break;
      }
      case 'node': out.set(pkey(el.id, 0), In[0]); break;     // its one port carries on what it is given
      // A feedthrough: the pair is one connector through the wall, with a signal wired into it on either tab. An end hands on
      // what is wired into its partner; with nothing wired into the partner, what is wired into itself (so a signal goes
      // through it on one tab too). Both wired: each hands on the other's, a signal each way, as the two-port ones did
      case 'thru': {
        const P = partner(el), own = feed.has(pkey(el.id, 0)), far = !!P && feed.has(pkey(P.id, 0));
        if (!P) note(el, 'No partner yet: it hands on what is wired into it on this tab. For another tab, give a feedthrough there the pair name ' + el.pair);
        else if (own && far) note(el, 'A signal is wired into it on both tabs: each side reads the other side\u2019s');
        out.set(pkey(el.id, 0), far ? input(P, 0) : own ? In[0] : zero());
        break;
      }
      case 'lockin': {
        const B = el.input === 'amb' ? late('b') : null;
        if (el.input === 'amb' && !feed.has(pkey(el.id, lateIx(K, 'b')))) note(el, 'Input B is not wired: A − B reads A alone');
        const L = lockin(el, In[0], el.refsrc === 'int' ? null : In[1], B);
        lock.set(el.id, L); set(0, L.outX); set(1, L.outY);
        // (its SINE OUT: its own oscillator's, set above; on an external reference, a sine locked to it)
        if (el.refsrc !== 'int') setLate('sine out', L.sine || zero());
        for (const m of L.notes || []) note(el, m);
        if (L.note) note(el, L.note); break;
      }
      default: K.outs.forEach((_, j) => set(j, zero()));
    }
    for (let i = 0; i < nIn; i++) if (!feed.has(pkey(el.id, i)) && el.kind !== 'scope' && el.kind !== 'thru' && el.kind !== 'custom' && !(el.kind === 'lockin' && i === 1 && el.refsrc === 'int') && !(el.kind === 'servo' && i === 1)) note(el, 'Input ' + K.ins[i] + ' is not wired: it reads nothing');
    state.set(el.id, 2);
  };
  // A lock-in's internal oscillator and a scope's calibrator read nothing: they are known before any part is visited, so
  // what they drive (a mirror, and the light back into the lock-in) is no loop, whatever order the parts are in
  for (const el of els) {
    const K = ELEC_KINDS[el.kind];
    if (isOff(el)) continue;
    if (el.kind === 'lockin' && el.refsrc === 'int') out.set(pkey(el.id, lateIx(K, 'sine out')), lockinSine(el));
    if (el.kind === 'scope') out.set(pkey(el.id, lateIx(K, 'probe comp')), scopeCal());
  }
  // A servo round a loop through the light: its output is what the loop's own solve leaves it at (engines/loop.js), known
  // before anything is visited, so the light is traced with the drive where the loop put it. While that solve is being
  // worked out, and in the open bench the loop solve itself starts from, it is at its offset
  if (seeds) for (const [id, L] of seeds) {
    const el = byId.get(id); if (!el) continue;
    out.set(pkey(id, ELEC_KINDS.servo.ins.length), L.S);
    for (const m of L.notes) note(el, m);
  }
  if (lite) {
    // what a wire's signal comes from: the blocks upstream of an output that make one, and is a photodiode among them
    const hz = e => (e.kind === 'lockin' ? e.fint : e.f), roots = (src, seen, R) => {
      const k = pkey(...src), E = getEl(src[0]);
      if (seen.has(k) || !E) return R;
      seen.add(k);
      if (isDet(E)) { R.loop = true; return R; }
      // (a servo of a loop through the light makes its own signal; what it does in step with another source's, by that)
      if (E.kind === 'servo' && seeds && seeds.has(E.id)) {
        const Q = seeds.get(E.id), by = Q.osc ? [] : project.elements.filter(e => (e.type === 'chopper' || e.kind === 'sig' || e.kind === 'lockin') && hz(e) > 0 && Q.S.tones.some(t => Math.abs(t.f - hz(e)) <= 1e-6 * t.f));
        R.els.push(...(by.length ? by : [E]));
        return R;
      }
      if (E.type === 'chopper') { R.els.push(E); return R; }
      if (!ELEC_KINDS[E.kind]) return R;
      const P = E.kind === 'thru' ? partner(E) : null, ins = [E, P].filter(Boolean).flatMap(B => wires.filter(F => F.b[0] === B.id).map(F => F.a));
      if (!ins.length || (E.kind === 'lockin' && E.refsrc === 'int')) R.els.push(E);
      for (const a of ins) roots(a, seen, R);
      return R;
    };
    const lv = new Map(), all = [];
    for (const E of project.elements) {
      if (E.type === 'elec' || E.type === 'chopper') continue;
      const X = elecExtra(E), base = portsOf(E).length - X.length, o = {};
      X.forEach((P, k) => {
        if (P.elec !== 'in' || !feed.has(pkey(E.id, base + k))) return;
        const S = input(E, base + k), R = roots(feed.get(pkey(E.id, base + k)), new Set(), { els: [], loop: false });
        const slow = R.els.filter(e => hz(e) > 0 && hz(e) <= SLOW_HZ);
        const from = (slow.length ? slow : R.els).map(e => e.id);
        all.push(o[P.name] = { S, loop: R.loop, act: seeds && seeds.acts && seeds.acts.get(pkey(E.id, P.name)), from: from.length ? from : [feed.get(pkey(E.id, base + k))[0]], by: new Map() });
      });
      if (Object.keys(o).length) lv.set(E.id, o);
    }
    // inputs that share a source play together, by the first of their sources
    for (let more = true; more;) { more = false; for (const p of all) for (const q of all) if (p.from.some(i => q.from.includes(i)) && q.from.some(i => !p.from.includes(i))) { p.from = [...new Set([...p.from, ...q.from])]; more = true; } }
    for (const p of all) { p.from.sort(); p.id = p.from[0]; }
    liteMemo = { key, R: lv };
    return lv;
  }
  for (const el of els) visit(el);
  if (optical && optState === 0) runOptics();
  memo = { key, R: { out, warn, lock, light, thru, driven } };
  return memo.R;
}
/* what one of a part's later ports carries (a lock-in's SINE OUT) */
export const lateSignalOf = (el, name) => solve().out.get(pkey(el.id, lateIx(ELEC_KINDS[el.kind], name))) || null;
export const signalOf = (el, j) => solve().out.get(pkey(el.id, el.kind === 'node' || el.kind === 'thru' ? 0 : ELEC_KINDS[el.kind].ins.length + j)) || null;
/* a photodiode's output as its electrical port carries it (beat notes, the bench's drives,
   its noise), for its own Signal views: what its out port would give, wired or not */
function elecDetSignalFull(el) {
  const S = elecDetSignal(el);
  if (S) return S;
  const P = zero('W'), pic = el.type === 'pic';
  if (pdSignal(el).pending) return pendingSig(el.diode ? 'A' : 'V');
  P.dc = el.type === 'fcomp' ? pdNetMw(el) : pic ? pdSignal(el).dc : detectorReading(el).mw;
  if (manyColours(el)) { P.I = zero('W'); P.I.dc = el.type === 'fcomp' ? pdNetMa(el) : detectorReading(el).mA; }
  return detOutput(el, P, () => {});
}
/* a photodiode's output with the bench's drives in it, for its own signal plot: null when
   nothing on the bench drives the light (its beat notes are then all there is) */
function elecDetSignal(el) {
  if (!isDet(el)) return null;
  const R = solve();
  return R.driven ? R.out.get(pkey(el.id, portsOf(el).length - 1)) || null : null;
}
/* the light behind that output through time, mW, its beat notes on it; null where it is not worked out */
function detLight(el) {
  const P = solve().thru.get(detKey(el.qpd ? { el, ch: 'all' } : { el }));
  if (!P || P.pending || P.refused) return null;
  const W = scaled(P, 1);
  for (const t of P.beat || pdSignal(el).tones) if (!t.incoh) addTone(W.tones, t.f, t.amp * Math.cos(t.ph), t.amp * Math.sin(t.ph));
  return W;
}
/* What a servo's loop makes of a photodetector, as solved: its light (mW) and output (V) where the run ends. The bench is
   traced there too, so this is that reading, and stands in for it while the light is still being worked out (shownReading).
   null where no loop is closed on the bench, or it is not solved; { pending } while it is worked out, with the last
   answer's figures where there are any ({ old: true }); no: why the loop holds nothing, where it does not */
export function loopReading(el) {
  if (el.type !== 'detector' || el.qpd || el.mmw || notRead(el)) return null;
  const L = loopStand();
  if (!L || L.refused) return null;
  if (!L.R) { const d = L.old && L.old.dets && L.old.dets[el.id]; return Object.assign({ pending: true }, d ? { old: true, ...d } : {}); }
  if (L.R.dets && L.R.dets[el.id]) { const no = notHeld(L.R, el); return Object.assign(no ? { no: no.why, unsure: no.ok === null } : {}, L.R.dets[el.id]); }
  // (one the loop does not read, in the light its drives move)
  const R = solve(), [E, k] = detPort({ el }), S = R.out.get(pkey(E.id, k)), mw = R.light.get(el.id);
  return S && S.pending ? { pending: true } : !S || S.refused || mw === undefined ? null : { V: S.dc, mw };
}
/* Is what a wire brings into a part's input (i; left out, any of them) made by a servo's loop, or by a photodetector in the light it
   holds, while the loop is worked out for the bench as it stands? The drives are then where the last answer had them, and what they
   give is of neither bench: the scope and the analyser mark it */
export function wireLate(el, i) {
  const L = loopStand();
  if (!L || L.refused || L.R) return false;
  const seen = new Set(), made = (id, k) => (project.fibres || []).some(F => {
    if (!F.wire || F.b[0] !== id || k !== undefined && F.b[1] !== k || seen.has(F.a[0])) return false;
    seen.add(F.a[0]);
    const E = getEl(F.a[0]);
    return !!E && (isDet(E) || E.type === 'elec' && (E.kind === 'servo' || made(E.id)));
  });
  return made(el.id, i);
}
/* What a photodiode reads in the steady state, where drives move its light: the mean over their cycle, and what it swings
   between. detectorReading is of the bench at one moment, or with each drive at its mean, which is no mean of the light: a
   modulator biased at its peak passes all of it at its drive's mean and less through the cycle. From the light through time
   that its signal is made of (opticalSignals), so the panel and the scope read one thing at any speed.
   { mw, mA, V, sat, noiseV, noiseI, snr, span: { mw, V } }, ch: a QPD's out by output; { pending } or { refused } where the light
   is still, or cannot be, worked out. null where nothing moves it, where a servo's loop holds it (loopReading), or
   while the drives play: the reading is then the moment's */
export const steadyReading = el => (viewTime() === null ? lightReading(el, null) : null);
/* and while the drives play: the same signals at the moment on show, what is too quick to be seen in them left at its mean
   (now: true; avg: where there is any, so that the reading is a mean). null as above, or where it cannot be had yet: the
   bench's own reading then stands */
function momentReading(el) {
  const T = viewTime();
  // (Live with nothing quick: the bench as it is traced now is the moment exactly)
  // (nor where its light beats at a rate that is seen, a modulator's own slow drive: the light as traced has that at its mean,
  // and a servo's answer to it moving)
  if (T === null || CLOCK.rate === 1 && drivesNow().every(d => !quickRest(d.S, T).length) && !(isDet(el) && !el.mmw && pdSignal(el).tones.some(t => !t.incoh && t.f <= SLOW_HZ))) return null;
  // (what is not worked out is not worked out at a moment either: with the quick drives at their means the bench has a light,
  // and it is no reading of this one. Nor while it still is being worked out: said so, as in the steady state)
  return lightReading(el, T);
}
/* either, as the page is seen: what a readout gives where drives move the light, null where the bench's own reading stands */
export const drivenReading = el => steadyReading(el) || momentReading(el);
/* the light on a detector at its mean over the drives' cycle, mW; null where that is not known */
const meanMw = el => { const m = lightReading(el, null); return m && m.mw >= 0 ? m.mw : null; };
// (most: its ends are what it cannot pass, not known to be reached)
const spanV = S => { const R = sigRange(S); return Object.assign([R.lo, R.hi], R.sure ? {} : { most: true }); };
function lightReading(el, T) {
  if (!isDet(el) || el.mmw || !canDrive() || el.type === 'detector' && notRead(el)) return null;
  const R = solve();
  if (!R.driven || !curDrives.some(d => !d.S || !d.S.refused && moves(d))) return null;
  // (the servo's lock being played: the bench as it is traced then)
  if (T !== null && lockNow()) return null;
  // (a study's bench has the loop's drives at rest: its own reading stands)
  const L = loopStand();
  if (L && !L.refused && STUDY.step) return null;
  const outOf = ch0 => { const [E, k] = detPort({ el, ch: ch0 === 'all' ? 'sum' : ch0 }); return R.out.get(pkey(E.id, k)); };
  const part = ch => {
    const S = outOf(ch), P = R.thru.get(detKey(ch ? { el, ch } : { el }));
    if (!P) return S && S.pending ? { pending: true } : S && S.refused ? { refused: S.cause || S.refused } : null;
    if (P.pending || S && S.pending) return { pending: true };
    if (P.refused) return { refused: P.refused, apart: P.apart };
    const W = scaled(P, 1);
    const B = (P.beat || (ch && ch !== 'all' ? qpdTones(el, ch) : pdSignal(el).tones)).filter(t => !t.incoh);
    for (const t of B) addTone(W.tones, t.f, t.amp * Math.cos(t.ph), t.amp * Math.sin(t.ph));
    if (B.length && lit(ch, el) && !spanOf(W)) spanIs(W, 0, Infinity, false);
    // (WI: its photocurrent, mA, where its colours have not all one responsivity)
    const WI = P.I ? currentOf(P, 0, B, false) : null;
    return { P, S, W, WI };
  };
  const main = part(el.qpd ? 'all' : '');
  if (!main || !main.P) return main;
  const fibre = el.type !== 'detector', rd = fibre ? null : detectorReading(el), Rw = fibre ? pdResp(el) : rd.mw > 0 ? rd.mA / rd.mw : responsivity(el, benchNms()[0]);
  const { P, S, W } = main, at = X => (T === null ? X.dc : signalAt(X, T)), mw = at(T === null ? P : W), mA = main.WI ? 1e3 * at(T === null ? scaled(P.I, 1e-3, 'A') : main.WI) : mw * Rw, no = !S || S.refused, vm = el.diode ? Infinity : pdLimit(el), g = el.diode ? 1e-3 : 1e-3 * pdGain(el);
  // (its output clipped past what can be followed: the light is known, the volts are not)
  const Vs = no ? null : spanV(S), q = 1.602176634e-19, n0 = fibre ? null : el.qpd ? rd.qpd.noiseI : rd.noiseI;
  // (a balanced one's shot noise: of the light on both its diodes as the drives have it)
  const more = fibre ? 0 : !isPair(el) ? mA - rd.mA : diodesOf(el).reduce((a, d, k) => { const r = lightReading(d, T); return a + (r && isFinite(r.mA) ? r.mA - rd.pair[k].mA : 0); }, 0);
  const Bn = Math.PI / 2 * el.bandwidth, noiseI = fibre ? null : Math.sqrt(Math.max(0, n0 ** 2 + 2 * q * more * 1e-3 * Bn));
  const sat = !el.diode && Math.abs(mA * g) > vm, out = { ...(T === null ? {} : { now: true, avg: quickRest(W, T).some(t => Math.hypot(t.re, t.im) > 1e-6 * Math.abs(W.dc)), moves: W.tones.some(t => isSlow(t) && Math.hypot(t.re, t.im) > 1e-6 * Math.abs(W.dc)) }), mw, mA, V: no ? null : at(S), why: no && S ? S.cause || S.refused : '', sat, noiseI, noiseV: noiseI === null ? null : noiseI * pdGain(el), snr: noiseI && mA > 0 && !sat ? 20 * Math.log10(mA * 1e-3 / noiseI) : null, span: { mw: spanV(W), V: Vs } };
  if (el.qpd) out.ch = Object.fromEntries(QPD_CH.map(ch => { const p = part(ch); return [ch, p && p.P ? { mw: at(T === null ? p.P : p.W), V: p.S && !p.S.refused ? at(p.S) : null, span: p.S && !p.S.refused ? spanV(p.S) : null } : p]; }));
  return out;
}
/* a free-space detector's reading as every readout gives it: detectorReading, with the steady state's figures where drives
   move its light (steady, or avg: a mean, over the drives' cycle or over what is too quick to be seen; moves: seen to move with a slow one all the same). off: why they are not worked out, where they are not */
export const shownReading = el => look(el, () => shownReadingNow(el), sameSaid);
function shownReadingNow(el) {
  const r0 = detectorReading(el), m = drivenReading(el);
  // (a balanced one's two diodes, each as it reads with the drives)
  const r = isPair(el) && r0.pair ? Object.assign({}, r0, { pair: diodesOf(el).map(shownReadingNow) }) : r0;
  // (its photocurrent at the loop's reading: by the volts, the difference of its light being no measure of it)
  const held1 = L => (isPair(el) ? L.V / el.gain * 1e3 : r.mw > 0 ? r.mA * L.mw / r.mw : r.mA);
  // (while a servo's loop is worked out for the bench as it stands, its drives are where the last answer had them, and the
  // light with them there is of neither bench: the last answer's own reading stands till the next)
  const held = loopReading(el);
  if (held && held.old) return Object.assign({}, r, { mw: held.mw, mA: held1(held), V: el.diode ? r.V : held.V, pending: false });
  if (!m) return r;
  // (held by a servo's loop: where the loop ends as solved, or as the bench stands until it is, not nothing)
  const L = m.pending ? held : null;
  if (L) return L.mw === undefined ? r : Object.assign({}, r, { mw: L.mw, mA: held1(L), V: el.diode ? r.V : L.V, pending: false });
  if (m.mw === undefined) return m.pending ? Object.assign({}, r, { pending: true }) : Object.assign({}, r, { mw: NaN, mA: NaN, V: NaN, snr: null, sat: false, off: m.refused, apart: m.apart });
  const o = Object.assign({}, r, { mw: m.mw, mA: m.mA, V: m.V === null ? NaN : m.V, sat: m.sat, noiseI: m.noiseI, noiseV: m.noiseV, snr: m.snr, ...(m.now ? { avg: m.avg, moves: m.moves } : { span: m.span, steady: true }), off: m.why || '' });
  if (r.qpd) o.qpd = Object.assign({}, r.qpd, ...QPD_CH.map(ch => { const c = m.ch[ch]; return c && c.mw !== undefined ? { [ch]: Object.assign({}, r.qpd[ch], { mw: c.mw, V: c.V === null ? NaN : c.V, ...(m.now ? {} : { span: c.span }) }) } : {}; }), { noiseI: m.noiseI, noiseV: m.noiseI * el.gain });
  return o;
}
/* the same for a fibre or a chip's photodiode (netPdReading) */
export function shownNet(el) {
  const r = netPdReading(el), m = drivenReading(el);
  if (!m) return r;
  if (m.mw === undefined) return m.pending ? Object.assign({}, r, { pending: true }) : Object.assign({}, r, { mw: NaN, mA: NaN, V: NaN, snr: null, sat: false, off: m.refused, apart: m.apart });
  return Object.assign({}, r, { mw: m.mw, mA: m.mA, V: el.diode ? null : m.V === null ? NaN : m.V, sat: m.sat, ...(m.now ? { avg: m.avg, moves: m.moves } : { span: m.span, steady: true }), off: m.why || '' });
}
/* what a part's input receives */
export function inputOf(el, i) {
  const F = (project.fibres || []).find(G => G.wire && pkey(...G.b) === pkey(el.id, i));
  const E = F && getEl(F.a[0]);
  return E ? solve().out.get(pkey(...F.a)) || null : null;          // a block's output, or an optical part's (a photodiode's)
}
/* ---------- the lock-in amplifier ----------
   Locks to its reference's fundamental (the lowest of its tones within a tenth of its
   strongest), times the harmonic asked for; zero phase is where that fundamental rises
   through zero, as a bench lock-in sets it from a TTL reference's rising edge (at harmonic
   n, a sine n times as fast rising through zero at that same edge). The signal
   is multiplied by sqrt(2) cos(w t + theta) and by sqrt(2) cos(w t + theta + 90 deg) (the
   mixer, noise and all), then filtered by n poles of time constant tau: X and Y are what
   is left at DC, in rms units, so a sine of amplitude A in phase reads X = A / sqrt(2).
   Their noise is the density beside the reference frequency times the filter's equivalent
   noise bandwidth (1/4, 1/8, 3/32 and 5/64 of 1/tau for 6 to 24 dB/oct). */
const ENBW = [0, 1 / 4, 1 / 8, 3 / 32, 5 / 64];
/* a signal's peak: the furthest its waveform goes from nothing */
const sigPeak = S => { const R = sigRange(S); return Math.max(Math.abs(R.lo), Math.abs(R.hi)); };
/* a lock-in's AC coupling's corner (Hz) and the input's full scale (V peak, 1 V rms): a typical bench lock-in's */
export const LOCKIN_AC_FC = 0.16, LOCKIN_IN_MAX = 1.414;
/* its current input, a transimpedance stage of its own: gain (V/A), bandwidth (Hz) and current noise (A/sqrt Hz), a
   typical bench lock-in's at each of its two gains */
export const LOCKIN_I = { i6: { G: 1e6, bw: 7e4, in: 130e-15 }, i8: { G: 1e8, bw: 2e3, in: 13e-15 } };
/* its sensitivities (full scale, V), 1-2-5 from 2 nV to 1 V; for a current, each over the input's gain */
export const LOCKIN_SENS = Array.from({ length: 30 }, (_, i) => +([1, 2, 5][i % 3] * Math.pow(10, -9 + Math.floor(i / 3))).toPrecision(3)).filter(v => v >= 2e-9 && v <= 1);
export const lockinSensList = el => { const I = LOCKIN_I[el.input]; return I ? LOCKIN_SENS.map(v => +(v / I.G).toPrecision(3)) : LOCKIN_SENS; };
/* the X or Y that puts 10 V on its outputs */
export const LOCKIN_OUT_FS = 10;
/* its internal oscillator, at its SINE OUT: a sine of samp V rms at fint, rising through zero at t = 0 (its zero phase) */
/* an oscilloscope's probe compensation output: a square at SCOPE_CAL.f from 0 to SCOPE_CAL.v, as its Fourier series */
export const SCOPE_CAL = { f: 1000, v: 3 };
function scopeCal() {
  const S = zero('V'), [dc, terms] = series('square', SCOPE_CAL.v / 2, 50, NH);
  S.dc = dc + SCOPE_CAL.v / 2;
  for (const [n, a, ph] of terms) addTone(S.tones, n * SCOPE_CAL.f, a * Math.cos(ph), a * Math.sin(ph));
  return spanIs(S, 0, SCOPE_CAL.v);
}
function lockinSine(el) {
  const S = zero('V'), A = Math.SQRT2 * Math.max(0, el.samp);
  if (el.fint > 0 && A > 0) S.tones.push({ f: el.fint, re: 0, im: -A });
  return S;
}
function lockin(el, SigA, Ref, SigB) {
  const notes = [];
  let Sig = SigA, gain = 1;
  // A − B: the difference of its two connectors, taken at its input
  if (SigB) Sig = sum(SigA, SigB, 1, -1);
  // a current, through its own transimpedance stage: its bandwidth and its current noise, read back in amps
  const I = LOCKIN_I[el.input];
  if (I) {
    if (SigA.unit !== 'A' && (SigA.dc || SigA.tones.length)) notes.push('Its current input reads this voltage as amps: a photodiode’s current is what it takes');
    Sig = through(SigA, pole(1, I.bw), 'A', () => I.in * I.in); gain = I.G;
  }
  // AC coupling: a first-order high-pass at its input, before the mixers (its level, and the slowest tones, kept out)
  if (el.couple === 'ac') Sig = through(Sig, ELEC_FILTER.hpf({ order: 1, fc: LOCKIN_AC_FC }), Sig.unit);
  const res = { outX: zero(Sig.unit), outY: zero(Sig.unit), ok: false, notes };
  // its input overloaded: the signal's peak (as volts after its current stage), its level and every tone's swing in step, over a typical full scale
  res.peak = sigPeak(Sig);
  res.inOver = res.over = res.peak * gain > LOCKIN_IN_MAX;
  // its reference: the internal oscillator, or what reaches its ref input
  if (!Ref) Ref = lockinSine(el);
  const pk = mostIn(Ref.tones, t => Math.hypot(t.re, t.im), 0);
  const fund = Ref.tones.filter(t => Math.hypot(t.re, t.im) >= 0.1 * pk).sort((a, b) => a.f - b.f)[0];
  if (!fund) { res.note = 'Its reference input carries no tone to lock to'; return res; }
  const h = Math.max(1, Math.round(el.harm)), fd = h * fund.f, th = h * (Math.atan2(fund.im, fund.re) + Math.PI / 2) - Math.PI / 2 + el.phase * Math.PI / 180;
  const refAt = sh => { const R = zero('V'); R.tones.push({ f: fd, re: Math.SQRT2 * Math.cos(th + sh), im: Math.SQRT2 * Math.sin(th + sh) }); return R; };
  const n = Math.round(clamp(el.slope, 1, 4)), tau = Math.max(1e-9, el.tau);
  const LP = f => { let hh = [1, 0]; for (let k = 0; k < n; k++) hh = cdiv(hh, [1, 2 * Math.PI * f * tau]); return hh; };
  const mX = mixer(Sig, refAt(0), 1), mY = mixer(Sig, refAt(Math.PI / 2), 1);
  res.outX = through(mX, LP, Sig.unit); res.outY = through(mY, LP, Sig.unit);
  const enbw = ENBW[n] / tau;
  // the noise on X (and Y): the density the mixer leaves at DC, over the equivalent bandwidth
  const sigma = Math.sqrt(mX.psd[0] * enbw);
  // what the filter lets through of everything else: the largest ripple left on X
  const ripple = mostIn(res.outX.tones, t => Math.hypot(t.re, t.im), 0);
  // a signal cos(wt + phi) against the reference sqrt2 cos(wt + th) gives X = cos(phi - th)/sqrt2 and, against the
  // reference turned 90 degrees, Y = sin(phi - th)/sqrt2: theta = atan2(Y, X) is how far the signal leads the reference
  const X = res.outX.dc, Y = res.outY.dc;
  Object.assign(res, { ok: true, fref: fund.f, fd, h, X, Y, R: Math.hypot(X, Y), theta: Math.atan2(Y, X) * 180 / Math.PI, sigma, enbw, ripple, tau, n, unit: Sig.unit,
    settle: tau * [0, 5, 7, 9, 10][n] });
  if (!Sig.tones.some(t => Math.abs(t.f - fd) <= 1e-9 * fd)) res.note = 'The signal has nothing at ' + fmtHz(fd) + ': X and Y read only its noise';
  // its SINE OUT on an external reference: a sine of samp V rms locked to it, rising through zero where it does
  const fa = Math.hypot(fund.re, fund.im), A = Math.SQRT2 * Math.max(0, el.samp);
  res.sine = zero('V'); if (A > 0) res.sine.tones.push({ f: fund.f, re: A * fund.re / fa, im: A * fund.im / fa });
  // a sensitivity set: X and Y as volts on its outputs, 10 V at full scale; past it, its output overloads
  if (el.sens > 0) {
    const k = LOCKIN_OUT_FS / el.sens;
    res.outX = through(res.outX, () => [k, 0], 'V'); res.outY = through(res.outY, () => [k, 0], 'V');
    res.outOver = Math.max(Math.abs(X), Math.abs(Y)) > el.sens;
    if (res.outOver) { res.over = true; notes.push('X or Y is past its sensitivity (' + elecFmtSig(el.sens, Sig.unit) + ' full scale): its outputs are held at ±' + LOCKIN_OUT_FS + ' V'); }
    res.outX = clipSig(res.outX, -LOCKIN_OUT_FS, LOCKIN_OUT_FS, 'Its X output', m => notes.push(m), true);
    res.outY = clipSig(res.outY, -LOCKIN_OUT_FS, LOCKIN_OUT_FS, 'Its Y output', m => notes.push(m), true);
  }
  return res;
}
/* ---------- the oscilloscope and the spectrum analyser ----------
   The scope rebuilds each channel from its tones over its time span, from the moment all
   the signals share (the start of the generators' cycles), with a band of +-1 sigma for
   the noise, both through its 100 MHz bandwidth. The analyser shows each tone as a peak at its rms
   level in dBV, over the noise in its resolution bandwidth. */
const CH = ['#db3550', '#0092b2'];   // Jek red, Jek blue
/* What the scope's channels show, as its front sets them: each input through its coupling (AC: a first-order high-pass at
   SCOPE_AC_FC, a typical scope's; GND: nothing), its own bandwidth or its 20 MHz limit (scopeBand), its averaging (N sweeps, each
   triggered on the same moment of the signals' cycles: the tones stay, the noise, unrelated from sweep to sweep, falls
   as 1/sqrt N); and its math trace, from the two as shown. Returns [ch1, ch2, math] (null for an open input, or no math). */
export const SCOPE_AC_FC = 10, SCOPE_BWL = 2e7, SCOPE_BW = 1e8;
/* a signal through a scope's front end, one pole at B (its own 100 MHz, or its limit): its tones smaller and later, its noise
   narrower. Kept by the signal, as the traces drawn from it are. Where the signal's ends are known (a square's flat tops, which
   its cut-off series does not say), the ends after the pole are those less what the pole takes off them */
const bandKept = new WeakMap(), ROUNDED = 3;
export function scopeBand(S, B = SCOPE_BW) {
  if (!S || S.refused) return S;
  const had = bandKept.get(S);
  if (had && had.B === B && had.dc === S.dc && had.n === S.tones.length) return had.out;
  const keep = out => { bandKept.set(S, { B, dc: S.dc, n: S.tones.length, out }); return out; };
  const H = pole(1, B), out = Object.assign({}, S, { tones: S.tones.map(t => { const h = H(t.f); return Object.assign({}, t, { re: t.re * h[0] - t.im * h[1], im: t.re * h[1] + t.im * h[0] }); }) });
  if (S.psd) out.psd = S.psd.map((p, i) => p / (1 + (FG[i] / B) ** 2));
  const q = spanOf(S), W = waveOf(S);
  if (W) waveIs(out, waveThrough(W, H, S));
  recipeIs(out, poleWave(recipeOf(S), 1, B, H, S));
  if (q) {
    spanOn(S, out, 1, 0, false);
    // (few tones say it themselves. Of many, those slow enough only wait: under a ten-thousandth of the swing together, the ends stand)
    const bare = X => sigRange({ dc: X.dc, tones: X.tones });
    if (W) { if (q.met && poleOff(S, B) <= 1e-4 * (q.hi - q.lo)) spanIs(out, q.lo, q.hi, true, q.K); return keep(out); }
    // (known at every moment, of one period: looked at through it)
    const R = recipeOf(out), f1 = R && R.op === 'pole' ? (q.K && q.K.length === 1 ? q.K[0] : commonF0(S.tones, CLIP_HMAX)) : 0;
    if (f1) { const N = Math.min(CLIP_MMAX, Math.max(4096, Math.ceil(256 * R.top / f1))), v = waveAt(R, 0, 1 / f1 / N, N, 8); spanIs(out, leastIn(v, x => x), mostIn(v, x => x), true, q.K); return keep(out); }
    if (!q.met || S.tones.length < 10 && bare(out).sure) return keep(out);
    if (poleOff(S, B) <= 1e-4 * (q.hi - q.lo)) spanOn(S, out);
    // (a series that goes well past the pole has its edges rounded by it: it no longer rings, and smoothing it as one with
    // steps in it is would take the top off a short pulse)
    else if (mostIn(out.tones, t => t.f) >= ROUNDED * B) { out.rounded = true; const b = sigRange({ dc: out.dc, tones: out.tones, rounded: true }); spanIs(out, Math.max(q.lo, b.lo), Math.min(q.hi, b.hi), true, q.K); } else if (drawFactors(out.tones).some(g => g !== 1)) { const a = bare(S), b = bare(out); spanIs(out, q.lo + Math.max(0, b.lo - a.lo), q.hi - Math.max(0, a.hi - b.hi), true, q.K); }
  }
  return keep(out);
}
/* what reaches an oscilloscope's external trigger input */
export const scopeExt = el => scopeBand(inputOf(el, lateIx(ELEC_KINDS.scope, 'ext trig')));
export function scopeSignals(el, raw) {
  const ch = (raw || [0, 1].map(i => inputOf(el, i))).map((S, i) => {
    if (!S || S.refused) return null;
    const c = el['c' + (i + 1)];
    if (c === 'gnd') return zero(S.unit);
    if (c === 'ac') S = through(S, ELEC_FILTER.hpf({ order: 1, fc: SCOPE_AC_FC }), S.unit);
    S = scopeBand(S, el.bwl === 'on' ? SCOPE_BWL : SCOPE_BW);
    const n = Math.max(1, +el.avg || 1);
    if (n > 1) S = spanOn(S, Object.assign({}, S, { psd: S.psd.map(p => p / n) }));
    // (inverted: every tone and its level the other way up)
    if (el['inv' + (i + 1)] === 'on') S = spanOn(S, Object.assign({}, S, { dc: -S.dc, tones: S.tones.map(t => Object.assign({}, t, { re: -t.re, im: -t.im })) }), -1);
    return S;
  });
  const [a, b] = ch;
  let m = null;
  if (el.math === 'add' || el.math === 'sub') m = a && b ? sum(a, b, 1, el.math === 'sub' ? -1 : 1) : null;
  else if (el.math === 'mul') m = a && b ? Object.assign(mixer(a, b, 1), { unit: a.unit === b.unit ? a.unit + '²' : a.unit + b.unit }) : null;
  return [a, b, m];
}
/* the same through a servo's lock while that is played: { t, ch: [ch1, ch2, math] } each { v, unit } or null, from the run's own
   record of the wires; null where neither input was in the run. (Its bandwidth is quicker than any step of a run) */
export function scopeRun(el) {
  const L = lockNow();
  if (!L || !L.R) return null;
  const S = scopeSignals(el), t = L.R.t, dt = t[1] - t[0], a = Math.exp(-2 * Math.PI * SCOPE_AC_FC * dt);
  const ch = [0, 1].map(i => {
    const F = (project.fibres || []).find(G => G.wire && pkey(...G.b) === pkey(el.id, i)), P = F && lockPort(L, pkey(...F.a)), c = el['c' + (i + 1)];
    if (!P || !S[i]) return null;
    let v = P.v;
    if (c === 'gnd') v = v.map(() => 0);
    if (c === 'ac') { let m = v[0]; v = v.map(x => { m = a * m + (1 - a) * x; return x - m; }); }
    return { v: el['inv' + (i + 1)] === 'on' ? v.map(x => -x) : v, unit: S[i].unit };
  });
  if (!ch[0] && !ch[1]) return null;
  // (a channel from outside the loop: its own waveform over the run)
  const of = i => ch[i] ? ch[i].v : S[i] && Float32Array.from(t, T => signalNow(S[i], T)), [A, B] = [of(0), of(1)];
  const m = S[2] && A && B ? { v: A.map((x, k) => (el.math === 'mul' ? x * B[k] : el.math === 'sub' ? x - B[k] : x + B[k])), unit: S[2].unit } : null;
  return { t, T: L.T, ch: [...ch.map((c, i) => c || (S[i] ? { v: of(i), unit: S[i].unit } : null)), m] };
}
/* and one photodiode's own output through it, for the scope in its panel */
export function pdRun(el, S) {
  const L = S ? lockNow() : null, P = L && L.R && lockPort(L, pkey(el.id, portsOf(el).length - 1));
  return P ? { t: P.t, T: L.T, ch: [{ v: P.v, unit: S.unit }] } : null;
}
const signalNow = (S, T) => S.dc + S.tones.reduce((a, q) => a + (q.incoh ? 0 : q.re * Math.cos(2 * Math.PI * q.f * T) - q.im * Math.sin(2 * Math.PI * q.f * T)), 0);
/* The analyser's input attenuator and its own noise: its mixer reads the input over the attenuation, and its noise floor,
   a typical displayed average noise level of -150 dBm/Hz in 50 ohms at 0 dB, rises with the attenuation as it is
   referred back to the input. Auto picks the least attenuation in 10 dB steps that keeps the mixer under SPEC_MIX_AUTO
   (-10 dBm, as volts peak); past SPEC_MIX_MAX (0 dBm) the input overloads. Returns { S (with its floor), atten, over }. */
export const SPEC_DANL = 1e-18 * 50, SPEC_MIX_AUTO = 0.1, SPEC_MIX_MAX = 0.316;
export function specSignal(el, raw) {
  const S0 = raw === undefined ? inputOf(el, 0) : raw;
  if (!S0 || S0.refused) return { S: null, atten: el.atten === 'auto' ? 0 : +el.atten, over: false };
  const pk = sigPeak(S0) + 3 * elecNoiseRms(S0, 0.01, 1e10);
  let at = +el.atten;
  if (el.atten === 'auto' || !isFinite(at)) { at = 0; while (at < 70 && pk * Math.pow(10, -at / 20) > SPEC_MIX_AUTO) at += 10; }
  const fl = S0.unit === 'A' ? 0 : SPEC_DANL * Math.pow(10, at / 10), S = Object.assign({}, S0, { psd: S0.psd.map(p => p + fl) });
  return { S, atten: at, over: pk * Math.pow(10, -at / 20) > SPEC_MIX_MAX };
}
const fmtSec = v => v >= 1 ? (+v.toPrecision(3)) + ' s' : v >= 1e-3 ? (+(v * 1e3).toPrecision(3)) + ' ms' : v >= 1e-6 ? (+(v * 1e6).toPrecision(3)) + ' µs' : (+(v * 1e9).toPrecision(3)) + ' ns';
/* ---------- readouts ---------- */
function elecFmtSig(v, unit) {
  const a = Math.abs(v);
  if (!(a > 0)) return '0 ' + unit;
  const [d, p] = a >= 1 ? [1, ''] : a >= 1e-3 ? [1e-3, 'm'] : a >= 1e-6 ? [1e-6, 'µ'] : a >= 1e-9 ? [1e-9, 'n'] : a >= 1e-12 ? [1e-12, 'p'] : [1e-15, 'f'];
  return (+(v / d).toPrecision(4)) + ' ' + p + unit;
}
/* rms noise from f1 to f2, from the density */
export function elecNoiseRms(S, f1, f2) {
  let v = 0;
  const n = 200, l1 = Math.log(Math.max(f1, 1e-2)), l2 = Math.log(f2);
  for (let i = 0; i < n; i++) { const f = Math.exp(l1 + (l2 - l1) * (i + 0.5) / n); v += elecPsdAt(S, f) * f * (l2 - l1) / n; }
  return Math.sqrt(v);
}
/* ---------- where light meets the electronics ----------
   Optical parts carry electrical ports too, after any fibre ports: a photodiode's or
   photodetector's output, a laser's modulation input, an AOM's RF level input, an EOM's
   modulation input, a steering mirror's tilt input and an optical chopper's reference output. Wires reach them as they
   reach any block.
   The light is worked out quasi-statically: the electronics are far slower than light
   crossing the bench, so each drive is set at levels across its swing, the bench traced
   again at each, and each photodiode's power read; the power then follows the drive through
   time by that table (exactly, by a straight line, when the table is one). A chopper is
   open or shut. With several drives each is taken alone, the others at their mean, and
   their effects multiply, as they do for parts in series on one beam. A free-space
   photodiode can be read through its diffracted field instead of the trace: slower, and
   right where rays are not (fringes, a focus smaller than the diode's edges). */
export const CHOP_HUB = 5;                                          // mm: the chopper's motor housing, beyond its blade
export function elecExtra(el) {
  const k = 1 / V().scale;
  switch (el.type) {
    case 'detector':  if (el.pairOf) return [];
                                             // at the back of its semicircle; a receiving horn's at its connector
      if (el.mmw && !el.mmw.part) return [{ x: hornGeom(el).back, y: 0, dx: -1, dy: 0, elec: 'out', name: el.mmw.rx === 'mixer' ? 'IF' : 'out' }];
      // (an amplified one's BNC is on its housing's top, toward the back; a bare photodiode's on the back of its mount)
      if (detHoused(el)) { const J = detJacks(el); return J.map(([x, y, , way], k) => ({ x, y, dx: way === 2 ? 0 : -1, dy: way === 2 ? -1 : 0, elec: 'out', name: el.qpd ? QPD_CH[k] : isPair(el) ? ['mon +', 'mon \u2212', 'out'][k] : 'out' })); }
      if (el.diode) return [{ x: -30, y: 0, dx: -1, dy: 0, elec: 'out', name: 'out' }];
      return [{ x: -detR(el), y: 0, dx: -1, dy: 0, elec: 'out', name: 'out' }];
    case 'source': {                                         // power and frequency modulation, on its back, when under external control
      if (el.mmw && !el.mmw.part) {                          // a feed horn: an upconverter's IF in, or its modulation inputs, at its connector
        const G = hornGeom(el), d = Math.max(1.5, 0.6 * G.rFl);
        if (el.mmw.tx === 'up') return [{ x: G.back, y: 0, dx: -1, dy: 0, elec: 'in', name: 'if' }];
        return !el.ext ? [] : [{ x: G.back, y: d, dx: -1, dy: 0, elec: 'in', name: 'mod' }, { x: G.back, y: -d, dx: -1, dy: 0, elec: 'in', name: 'fm' }];
      }
      if (!el.ext) return [];
      if (laserHoused(el)) return laserJacks(el).map(([x, y], k) => ({ x, y, dx: -1, dy: 0, elec: 'in', name: ['mod', 'fm'][k] }));      // (its BNC jacks)
      const { L, hw } = srcBody(el), d = hw / 2;
      return [{ x: -L, y: d, dx: -1, dy: 0, elec: 'in', name: 'mod' }, { x: -L, y: -d, dx: -1, dy: 0, elec: 'in', name: 'fm' }];
    }
    case 'mirror': {                                         // a steering mirror's two drives, on its back: its turn in the plane, its tip out of it
      const d = Math.min(el.length * 0.25, 9 * k), P = [];
      if (el.steer) P.push({ x: -6 * k, y: d, dx: -1, dy: 0, elec: 'in', name: 'turn' }, { x: -6 * k, y: -d, dx: -1, dy: 0, elec: 'in', name: 'tip' });
      // a mirror on a piezo: its drive, at the middle of its back (after a steering mirror's, so their wires keep their ports)
      if (el.piezo) P.push({ x: -6 * k, y: 0, dx: -1, dy: 0, elec: 'in', name: 'piezo' });
      return P;
    }
    case 'aom': return [{ x: 0, y: el.length / 2 + 4 * k, dx: 0, dy: 1, elec: 'in', name: 'rf' }];
    case 'eom': return [{ x: 0, y: el.length / 2 + 2 * k, dx: 0, dy: 1, elec: 'in', name: 'mod' }];
    // a waveplate set by a signal: on its edge, across from its axis's badge
    case 'waveplate': return el.driven ? [{ x: 0, y: -(el.length / 2 + 2 * k), dx: 0, dy: -1, elec: 'in', name: 'retard' }] : [];
    case 'chopper': return [{ x: 0, y: -(el.length / 2 + CHOP_HUB), dx: 0, dy: -1, elec: 'out', name: 'ref' }];
    case 'fcomp': {
      // a part at its real size (core/net-size.js): on its front, its -y side, where they are seen; a symbol on its top side
      const F = fcFit(el), ux = F.len / FC_W, side = F.T ? -1 : 1, top = side * fcDepth(el) / 2;
      // (a benchtop laser's two inputs on its front at the bottom right, beside its fibre output)
      if (el.kind === 'laser') return !el.ext ? [] : [{ x: (F.T ? 0.13 : -0.25) * F.len, y: top, dx: 0, dy: side, elec: 'in', name: 'mod' }, { x: (F.T ? 0.22 : 0.25) * F.len, y: top, dx: 0, dy: side, elec: 'in', name: 'fm' }];
      const n = { pd: ['out', 'out'], aom: ['in', 'rf'], eom: ['in', 'mod'], stretch: ['in', 'drive'] }[el.kind];
      return n ? [{ x: 0, y: top, dx: 0, dy: side, elec: n[0], name: n[1] }] : [];
    }
    case 'pic': {                                            // PIC hook: an on-chip photodiode's output, a phase shifter's drive
      const n = { pd: ['out', 'out'], ps: ['in', 'drive'] }[el.kind];
      return n ? [{ x: 0, y: FC_H / 2, dx: 0, dy: 1, elec: n[0], name: n[1] }] : [];
    }
  }
  return [];
}
/* the settings an optical part keeps for the electronics, saved only when set */
function elecNormExtra(e, o) {
  if ((o.type === 'detector' || ((o.type === 'fcomp' || o.type === 'pic') && o.kind === 'pd')) && e.diode === true && !o.qpd && !(o.type === 'detector' && o.balanced)) o.diode = true;   // no amplifier: a current out (a QPD always has its amplifiers)
  // (a detector once chose to read the diffracted field, fieldSample: the bench's light model decides now, and it is dropped)
  if (isLaser(o) && e.ext === true) o.ext = true;            // under external control: its mod and fm inputs
  for (const k of ['modk', 'fmk', 'vsat', 'vpi']) if (e[k] !== undefined && e[k] !== null && isFinite(e[k])) o[k] = +e[k];
  // how each drive input follows its signal (ACT_RESP): kept only where set, so a drive follows at once as before
  for (const port of Object.keys(ACT_RESP)) for (const k of Object.values(ACT_RESP[port])) if (e[k] !== undefined && e[k] !== null && isFinite(e[k]) && +e[k] > 0) o[k] = +e[k];
}
/* A drive input's own response, the actuator's: a bandwidth (one pole, Hz), and for a mechanical one its resonance (Hz)
   and Q. Unset (0), it follows its drive at once. The settings each port's part keeps: */
export const ACT_RESP = { fm: { bw: 'fmBw', f0: 'fmF0', q: 'fmQ' }, mod: { bw: 'modBw' }, rf: { bw: 'rfBw' }, turn: { f0: 'steerF0', q: 'steerQ' }, tip: { f0: 'steerF0', q: 'steerQ' },
  piezo: { f0: 'piezoF0', q: 'piezoQ' }, retard: { bw: 'retBw' } };
/* the factors of a drive's response, each d + r / (s - lambda) (complex, rad/s): one pole, a resonance's two */
export function actFactors(el, port) {
  const R = ACT_RESP[port], F = [];
  if (!R) return F;
  const bw = R.bw ? num(el[R.bw], 0) : 0, f0 = R.f0 ? num(el[R.f0], 0) : 0, Q = R.q ? Math.max(0.05, num(el[R.q], 10)) : 10;
  if (bw > 0) F.push({ d: [0, 0], lam: [-2 * Math.PI * bw, 0], r: [2 * Math.PI * bw, 0] });
  if (f0 > 0) {
    // w0^2 / (s^2 + w0 s / Q + w0^2) = (-s1) / (s - s1) times (-s2) / (s - s2), s1 s2 = w0^2
    const w0 = 2 * Math.PI * f0, a = -w0 / (2 * Q), b2 = w0 * w0 - a * a;
    const s1 = b2 >= 0 ? [a, Math.sqrt(b2)] : [a + Math.sqrt(-b2), 0], s2 = b2 >= 0 ? [a, -Math.sqrt(b2)] : [a - Math.sqrt(-b2), 0];
    F.push({ d: [0, 0], lam: s1, r: [-s1[0], -s1[1]] }, { d: [0, 0], lam: s2, r: [-s2[0], -s2[1]] });
  }
  return F;
}
/* the response of factors at f */
export function factorsH(F, f) {
  let h = [1, 0];
  const s = [0, 2 * Math.PI * f];
  for (const q of F) { const t = cdiv(q.r, [s[0] - q.lam[0], s[1] - q.lam[1]]); h = cmul(h, [q.d[0] + t[0], q.d[1] + t[1]]); }
  return h;
}
function elecNormChopper(e, base) {
  return Object.assign(base, { length: Math.max(0.1, num(e.length, 10)), f: Math.max(0, num(e.f, 1000)),
    duty: clamp(num(e.duty, 50), 0.1, 99.9), phase: num(e.phase, 0) });
}
const modk = el => num(el.modk, 100);
const fmk = el => num(el.fmk, 1);
const vsat = el => Math.max(1e-6, num(el.vsat, 1));
const vpi = el => Math.max(1e-6, num(el.vpi, 5));
export const isLaser = el => (el.type === 'source' && !isLedChip(el)) || (el.type === 'fcomp' && el.kind === 'laser');
/* is the light linear in this drive? a laser's power input (not its frequency), kept above zero
   over the swing, with nothing on the bench whose response depends on the power: no gain medium,
   amplifier, doubling crystal, vapour cell (they saturate) and no pulse (fibre nonlinearity) */
function linearDrive(d, lo, hi) {
  if (!isLaser(d.el) || d.port === 'fm' || d.port === 'if') return false;
  if (Math.min(1 + modk(d.el) / 100 * lo, 1 + modk(d.el) / 100 * hi) < 0) return false;
  return !project.elements.some(e => e.type === 'gain' || e.type === 'nlc' || e.type === 'cell' || (e.type === 'fcomp' && (e.kind === 'amp' || e.kind === 'soa')) || (isLaser(e) && e.tau > 0));
}
function applyDrive(el, v, port, F) {
  // (F, a quick part of the drive about v: written on the light as sidebands, core/fastdrive.js; the part's own setting is then its mean over it)
  if (F) { el['_F' + port] = F; el['_V' + port] = v; }
  // a laser's frequency by fmk GHz per volt: its vacuum wavelength moves by -lambda^2 df / c
  // an upconverting horn: the carrier's power follows the square of the IF voltage into its 50 ohm, less its conversion
  // loss, times the share its modes carry (as applyRf sets a horn's power)
  if (isLaser(el) && port === 'if') el.power = el.mmw ? 1000 * v * v / 50 * Math.pow(10, -(el.mmw.cl || 0) / 10) * rfBeam(el.mmw, el.mmw.ghz).g : 0;
  else if (isLaser(el) && port === 'fm') { const df = fmk(el) * 1e9 * v; el.wavelength = el.wavelength / (1 + el.wavelength * 1e-9 * df / 299792458); }
  else if (isLaser(el)) {
    // (and the copies split from it, each its own share of it)
    const at = u => Math.max(0, 1 + modk(el) / 100 * u), k = F ? driveMean(F, u => at(v + u)) : at(v);
    if (el.type === 'source') for (const e of project.elements) if (e.type === 'source' && e !== el && splitRoot(e) === el) e.power *= k;
    el.power *= k;
  }
  else if (el.type === 'aom' || (el.type === 'fcomp' && el.kind === 'aom')) {
    const at = u => Math.sin(Math.PI / 2 * u / vsat(el)) ** 2, eta = F ? driveMean(F, u => at(v + u)) : at(v);
    if (F) el._v = v;
    if (el.type === 'aom') { el._eff0 = el.eff; el.eff *= eta; } else el._eta = eta;
  }
  else if (el.type === 'eom' || (el.type === 'fcomp' && (el.kind === 'eom' || el.kind === 'stretch')) || (el.type === 'pic' && el.kind === 'ps')) el._v = v;
  // a steering mirror: turned in the plane, or tipped out of it, degrees a volt
  else if (el.type === 'mirror' && port === 'tip') el.tip = (el.tip || 0) + num(el.steerK, 1) * v;
  // a mirror on a piezo: moved along its axis by piezoK nm a volt, toward the light its face meets (its normal)
  else if (el.type === 'mirror' && port === 'piezo') { const d = num(el.piezoK, 20) * 1e-6 * v, a = el.angle * Math.PI / 180; el.x += d * Math.cos(a); el.y += d * Math.sin(a); }
  else if (el.type === 'mirror') el.angle = el.angle + num(el.steerK, 1) * v;
  // a waveplate set by a signal: retK waves a volt, on top of the retardance it rests at
  else if (el.type === 'waveplate') el.retard += num(el.retK, 0.1) * v;
  else if (el.type === 'chopper') el._closed = !(v > 0.5);
}
/* trace the bench with something changed, read it, and put everything back as it was */
function withOptics(apply, read, trace = traceSceneRaw) {
  traceScene();
  const keep = { T: lastTrace, K: lastTraceKey, ms: lastTraceMs, V: VSRC };
  const snap = project.elements.map(e => [e, Object.assign({}, e)]);
  drv.hold++;                                       // from the parts at rest: each drive is set by hand here
  try { apply(); levelSets = setsOf(snap); trace(); return read(); } finally {
    drv.hold--; levelSets = null;
    for (const [e, s] of snap) { for (const k of Object.keys(e)) if (!(k in s)) delete e[k]; Object.assign(e, s); }
    setLastTrace(keep.T); setLastTraceKey(keep.K); setLastTraceMs(keep.ms); setVSRC(keep.V);
    statsCache.clear(); diffCache.clear(); binCache.clear();
  }
}
/* the bench read with its drives at their means, where one is shown at a moment of its own: what a photodetector's output
   takes from the bench beside its light through time (its responsivity to the light there, the amplifiers' noise, a
   horn's link) is the drive's, not the moment's the solve happened on. (In the diffracted field it is read as it stands:
   that bench's field is not the page's to ask for) */
export const MEAN = { kept: null, traced: 0 };
// (ahead: what is on show is let be, where it is of a moment since gone too)
function meanBench(read, ahead) {
  if (lightMode() === 'field' || !drivesNow().some(d => driveTime(d.id) !== null)) return read();
  if (!ahead) traceScene();
  const keep = { T: lastTrace, K: lastTraceKey, ms: lastTraceMs, V: VSRC };
  drv.mean++;
  try {
    // (the light of that bench is kept, and the readings taken from it with it (deviceMemo): each answer that lands from a
    // worker has the circuits worked out again, and with them the bench traced and every photodiode on it read)
    const key = traceKeyNow(), M = MEAN.kept;
    if (M && M.key === key) { MEAN.kept.used++; setLastTrace(M.T); setVSRC(M.V); } else { traceSceneRaw(); MEAN.traced++; MEAN.kept = { key, T: lastTrace, V: VSRC, used: 0 }; }
    return read();
  } finally {
    drv.mean--;
    setLastTrace(keep.T); setLastTraceKey(keep.K); setLastTraceMs(keep.ms); setVSRC(keep.V);
    statsCache.clear(); diffCache.clear(); binCache.clear();
  }
}
/* The circuits read every photodiode on the bench at once: on one of 24, 0.35 s inside the click that first asked for them.
   One is read here, of the light the circuits take, for it to be there by then: false once there is none left to read. */
const readOnes = new WeakMap();       // light -> the photodiodes read of it so far
export function readAhead() {
  if (STUDY.step || drv.hold || drv.posed || drv.mean || lightMode() === 'field' || !lastTrace || viewTime() === null && lastTraceKey !== keyInLook() || !drivesNow().length) return false;
  const n = MEAN.traced;
  return meanBench(() => {
    if (MEAN.traced !== n) return true;       // (that light had to be traced first: a turn's work of its own)
    let done = readOnes.get(lastTrace); if (!done) readOnes.set(lastTrace, done = new Set());
    for (const el of project.elements) for (const f of el.type === 'detector' ? facesOf(el) : []) for (const [n, read] of [['mW', detectorReading], ['tones', pdSignal]]) {
      const k = n + readingKey(f); if (done.has(k)) continue;
      done.add(k); read(f); return true;
    }
    return false;
  }, true);
}
/* the light of the bench with its drives at their means, where it is traced already, and every part as it was set for it */
function meanLight() {
  drv.mean++;
  try {
    const key = traceKeyNow(), M = MEAN.kept, T = lastTraceKey === key ? lastTrace : M && M.key === key ? M.T : null;
    if (!T) return null;
    const back = driveOn(); try { return { T, said: JSON.stringify(project.elements) }; } finally { back(); }
  } finally { drv.mean--; }
}
/* what a level changed on the bench, as [id, the fields set, the fields taken away] a part: what the field worker sets to
   trace the bench as it was here (detLevels) */
function setsOf(snap) {
  const out = [];
  for (const [e, s] of snap) {
    const ch = {}, del = [];
    let any = false;
    for (const k of Object.keys(e)) if (!(k in s) || e[k] !== s[k]) { ch[k] = e[k]; any = true; }
    for (const k of Object.keys(s)) if (!(k in e)) { del.push(k); any = true; }
    if (any) out.push([e.id, ch, del]);
  }
  return out;
}
/* A detector that reads the diffracted field, read while its drives' levels are traced (withOptics): on the page each
   level's field is worked out in the field worker, all the levels it lacks asked for at once (askLevels), and until they
   come its output is being worked out (pendingSig), never the last reading or none taken for this one. In the tests,
   without a worker, or if the worker failed, on the spot. */
let levelSets = null;
const FL = { tones: [], got: new Map(), cavs: new Map(), at: [], want: new Map(), asked: '', gen: 0, failed: false };
// (what a level keeps: the whole disc's mW, and a QPD's X and Y outputs' too; a particle's scattered light on it added on
// the page, as detectorReading adds it, from the level's own trace)
// (I: each output's light by its colours, [[nm, mW], …], for its photocurrent)
const levelOf = (el, r) => ({ I: { sum: r.byNm || [], ...(r.q4Nm ? { x: qpdNm(r.q4Nm, 'x'), y: qpdNm(r.q4Nm, 'y') } : {}) }, sum: r.mw, x: r.q4 ? qpdOut(r.q4, 'x') : 0, y: r.q4 ? qpdOut(r.q4, 'y') : 0, tones: { sum: r.tones || [], ...(r.qtones || {}) } });
const qpdNm = (Q, ch) => Q.flatMap((L, n) => { const q = [0, 0, 0, 0]; q[n] = 1; const w = qpdOut(q, ch); return L.map(([nm, mw]) => [nm, w * mw]); });
/* (the tests) the levels kept: how many, and the characters of their names */
export const levelsKept = () => ({ n: FL.got.size, chars: [...FL.got.keys()].reduce((a, k) => a + k.length, 0) });
function fieldLevelMw(el, ch) {
  const J = popScreenPrep(el);
  FL.at = []; FL.tones = []; FL.mA = 0;
  if (!J) return 0;
  // (kept by a digest of the field's key: a cavity's light has a key of a megabyte and a half, a servo's loop reads some
  // sixty levels, and a sweep's 24 steps of it kept 2 GB of names in the workers)
  const field = detFieldKey(J, el), key = el.id + '|' + digest(field), pick = v => {
    const S = scatLight(el, ch), k = ch || 'sum';
    FL.tones = v.tones[k] || []; FL.mA = (v.I[k] || []).reduce((a, [nm, mw]) => a + mw * responsivity(el, nm), S[1]);
    const all = v.sum + scatLight(el)[0], mw = bareOf(v[k] + S[0], all);
    if (mw === 0 && k !== 'sum') FL.mA = bareOf(FL.mA, all);
    return mw;
  };
  FL.at = FL.cavs.get(key) || [];
  if (FL.got.has(key)) return pick(FL.got.get(key));
  // (a study that can wait asks for its levels too, once: what did not come is worked out here)
  const S = STUDY.step, here = S && !(S.waits && !S.asked.has('level|' + key));
  if (here || TEST_MODE && !S || FL.failed || !hooks.fieldWorker()) {
    // (the loop asks the photodiode first whether it can be read at all: its field at this level is then worked out already)
    const v = levelOf(el, detFieldKept(el, field) || detectorField(el, popRun(J.beams, J.srcs, { keep: J.keep })));
    FL.got.set(key, v); FL.cavs.set(key, FL.at = cavitiesOff(el));
    return pick(v);
  }
  FL.want.set(key, { id: el.id, sets: levelSets });
  FL.mA = NaN;
  return NaN;
}
function askLevels() {
  const list = [...FL.want].map(([key, w]) => ({ key, id: w.id, sets: w.sets })), sig = JSON.stringify(list.map(l => l.key));
  const S = STUDY.step;
  if (!S && FL.asked === sig) return;               // (asked already: the answer is on its way)
  if (!S) FL.asked = sig;
  // one trace a level, however many detectors read it
  const states = [], at = new Map();
  for (const l of list) { const k = JSON.stringify(l.sets); if (!at.has(k)) { at.set(k, states.length); states.push({ sets: l.sets, ids: [] }); } l.at = [at.get(k), states[at.get(k)].ids.push(l.id) - 1]; }
  const P = hooks.fwRequest('detlevels', 'detlevels', { states }).then(o => {
    // (kept by their own keys, whatever has been asked for since)
    if (FL.asked === sig) FL.asked = '';
    if (!o) return;
    if (FL.got.size > 20000) { FL.got.clear(); FL.cavs.clear(); }
    for (const l of list) FL.got.set(l.key, o.mw[l.at[0]][l.at[1]]);
    FL.gen++;                                       // the electronics read it again
    hooks.answered();
  }).catch(() => { FL.asked = ''; FL.failed = true; FL.gen++; hooks.answered(); });
  if (S) { for (const l of list) S.asked.add('level|' + l.key); S.owing.set('levels', P); }
}
/* the field worker's side: each state's detectors read from the field, with the bench set as the page had it */
export function detLevels(states) {
  return states.map(({ sets, ids }, i) => (hooks.jobSaid({ level: i + 1, of: states.length }), withOptics(() => {
    for (const [id, ch, del] of sets) { const e = getEl(id); if (!e) continue; Object.assign(e, ch); for (const k of del) delete e[k]; }
  }, () => ids.map(id => { const el = getEl(id), J = el && popScreenPrep(el); return J ? levelOf(el, detectorField(el, popRun(J.beams, J.srcs, { keep: J.keep }))) : levelOf(el, { mw: 0 }); }))));
}
/* how far off its cavities the light last read at a level was (cavitiesOff), kept with the level */
const levelCavs = () => FL.at;
const pendingSig = unit => Object.assign(refusedSig(unit, 'being worked out'), { pending: true });
export const isDet = el => el.type === 'detector' || ((el.type === 'fcomp' || el.type === 'pic') && el.kind === 'pd');
/* the light on a photodiode, mW, as the bench is traced now (D: { el, ch }, a QPD's output ch: what its quarters add to) */
/* the part a reading's output is on, and which of its ports: a QPD's three, a balanced detector's two monitors (its diodes', each a
   reading of its own) and then its difference; anything else's one, its last */
function detPort(D) {
  const E = D.el.pairOf ? getEl(D.el.pairOf) : D.el, n = portsOf(E).length;
  return [E, D.el.pairOf ? n - (D.el.id === diodesOf(E)[0].id ? 3 : 2) : D.ch ? n - QPD_CH.length + QPD_CH.indexOf(D.ch) : n - 1];
}
const detKey = D => D.el.id + (D.ch ? '|' + D.ch : '');
/* (readLate: the detectors read from a field that is not yet this bench's; their light is still being worked out too) */
const readLate = new Set();
// (what a quadrant photodiode's X or Y output adds and takes away can come to nothing: what is left then is the arithmetic's
// rounding, a different figure at every level of a drive, which no table of levels follows)
const bareOf = (v, all) => (Math.abs(v) <= 1e-12 * Math.abs(all) ? 0 : v);
function readDet(D) {
  const el = D.el;
  if (isPair(el) && levelSets && lightMode() === 'field' && !hooks.fieldHeld() && !notRead(el)) {
    // (each diode's own field at this level, and what each brought with it: its beat notes, its photocurrent, its cavities)
    const k = pairK(el), R = diodesOf(el).map(d => ({ mw: fieldLevelMw(d), tones: FL.tones, mA: FL.mA, at: FL.at })), [a, b] = R;
    FL.tones = a.tones.concat(b.tones.map(t => Object.assign({}, t, { k }, t.incoh ? {} : { ph: t.ph + Math.PI })));
    FL.mA = bareOf(a.mA - k * b.mA, a.mA + b.mA); FL.at = a.at.concat(b.at);
    return bareOf(a.mw - b.mw, a.mw + b.mw);
  }
  // in the diffracted field, a drive's levels from the field worker, off the page (all asked for at once; see fieldLevelMw)
  if (el.type === 'detector' && levelSets && lightMode() === 'field' && !hooks.fieldHeld() && !notRead(el)) return fieldLevelMw(el, D.ch === 'all' ? undefined : D.ch);
  if (el.type === 'detector' && detectorReading(el).pending || el.type !== 'detector' && lastTrace.net && lastTrace.net.pending) readLate.add(el.id);
  if (D.ch && D.ch !== 'all') { const Q = detectorReading(el).qpd; return bareOf(Q[D.ch].mw, Q.sum.mw); }
  if (el.type === 'fcomp') return pdNetMw(el);
  if (el.type === 'pic') return lastTrace.net ? netPower(lastTrace.net.pd.get(el.id), lastTrace.net.keys) : 0;
  return detectorReading(el).mw;
}
/* the photocurrent it makes, mA, as readDet reads the light: each colour at its own responsivity */
function readMa(D) {
  const el = D.el, mw = readDet(D);
  if (el.type !== 'detector') return pdNetMa(el);
  if (levelSets && lightMode() === 'field' && !hooks.fieldHeld() && !notRead(el)) return mw === mw ? FL.mA : NaN;
  const r = detectorReading(el);
  return D.ch && D.ch !== 'all' ? bareOf(r.qpd[D.ch].mA, r.qpd.sum.mA) : r.mA;
}
const scaled = (S, k, unit) => { const o = zero(unit || S.unit); o.dc = k * S.dc; o.tones = S.tones.map(t => ({ f: t.f, re: k * t.re, im: k * t.im })); for (let i = 0; i < NF; i++) o.psd[i] = k * k * S.psd[i]; return spanOn(S, o, k); };
/* a drive's waveform over one period of its lowest tone, when its tones are all harmonics of
   that one; a long series smoothed by Lanczos's factors, as on the scope */
function oneCycle(S, M, fejer, raw) {
  if (!S.tones.length || S.tones.length > 400) return null;
  const f0 = commonF0(S.tones, M / 4);
  if (!f0) return null;
  const nmax = mostIn(S.tones, t => Math.round(t.f / f0)), lz = !raw && S.tones.length >= 10 ? nmax + 1 : 0;
  const v = new Float64Array(M);
  for (const t of S.tones) {
    // Fejer's factors never overshoot (for the drive's true swing); Lanczos's follow it closer (for the waveform)
    const n = Math.round(t.f / f0), u = lz ? Math.PI * n / lz : 0, sg = !lz ? 1 : fejer ? 1 - n / lz : u ? Math.sin(u) / u : 1;
    for (let m = 0; m < M; m++) { const a = 2 * Math.PI * n * m / M; v[m] += sg * (t.re * Math.cos(a) - t.im * Math.sin(a)); }
  }
  for (let m = 0; m < M; m++) v[m] += S.dc;
  return { f0, v };
}
/* the chopper's opening, 1 open and 0 shut, as a signal: open for the first duty of each cycle from its phase */
function chopWave(el, hi) {
  const S = zero('V');
  if (!(el.f > 0)) { S.dc = hi; return S; }
  const [dc, terms] = series('pulse', hi, el.duty, Math.max(1, Math.min(NH, Math.floor(1e10 / el.f)))), ph0 = el.phase * Math.PI / 180;
  S.dc = dc;
  for (const [n, a, ph] of terms) { const p = ph - n * ph0; addTone(S.tones, n * el.f, a * Math.cos(p), a * Math.sin(p)); }
  return S.tones.length > 1 && el.f <= 1e10 / NH ? spanIs(tidy(S), 0, hi) : tidy(S);
}
const CYCLE = 512;
/* The light against a drive's level: a natural cubic spline through traced levels (any spacing), its ends two levels
   further out by cubic extrapolation of the last four, so its loose ends do not bend the curve where the drive goes.
   Returns P(v) (held at the end levels beyond them), its slope P1(v), and its largest curvature. */
function driveSpline(xs, ys) {
  const lag = (x4, y4, x) => y4.reduce((a, y, i) => a + y * x4.reduce((p, xj, j) => j === i ? p : p * (x - xj) / (x4[i] - xj), 1), 0);
  const n = xs.length, h0 = xs[1] - xs[0], h1 = xs[n - 1] - xs[n - 2];
  const fx = xs.slice(0, 4), fy = ys.slice(0, 4), bx = xs.slice(n - 4), by = ys.slice(n - 4);
  const X = [xs[0] - 2 * h0, xs[0] - h0, ...xs, xs[n - 1] + h1, xs[n - 1] + 2 * h1];
  const Y = [lag(fx, fy, X[0]), lag(fx, fy, X[1]), ...ys, lag(bx, by, X[n + 2]), lag(bx, by, X[n + 3])];
  const N = X.length, M = new Float64Array(N), c = new Float64Array(N), d = new Float64Array(N);
  // the tridiagonal solve for the second derivatives (zero at the outermost levels)
  for (let i = 1; i < N - 1; i++) {
    const ha = X[i] - X[i - 1], hb = X[i + 1] - X[i], r = 6 * ((Y[i + 1] - Y[i]) / hb - (Y[i] - Y[i - 1]) / ha);
    const m = 2 * (ha + hb) - (i > 1 ? ha * c[i - 1] : 0);
    c[i] = hb / m; d[i] = (r - (i > 1 ? ha * d[i - 1] : 0)) / m;
  }
  for (let i = N - 2; i >= 1; i--) M[i] = d[i] - c[i] * M[i + 1];
  const lo = xs[0], hi = xs[n - 1];
  const seg = v => { let a = 2, b = n + 1; while (b - a > 1) { const m = (a + b) >> 1; if (X[m] <= v) a = m; else b = m; } return a; };
  const P = v => {
    v = clamp(v, lo, hi); const i = seg(v), h = X[i + 1] - X[i], t = (v - X[i]) / h;
    return (1 - t) * Y[i] + t * Y[i + 1] + h * h / 6 * (((1 - t) ** 3 - (1 - t)) * M[i] + (t ** 3 - t) * M[i + 1]);
  };
  const P1 = v => {
    if (v < lo || v > hi) return 0;
    const i = seg(v), h = X[i + 1] - X[i], t = (v - X[i]) / h;
    return (Y[i + 1] - Y[i]) / h + h / 6 * (-(3 * (1 - t) ** 2 - 1) * M[i] + (3 * t * t - 1) * M[i + 1]);
  };
  let curv = 0; for (let i = 2; i < n + 2; i++) curv = Math.max(curv, Math.abs(M[i]));
  return { P, P1, curv };
}
/* The bench traced at levels of a drive from lo to hi: seventeen to start, and a level put between two wherever a spline
   through the others misses a level by more than a part in DRIVE_TOL/16 of what that detector reads (leaving one out
   doubles the spacing there, so the spline through them all is about sixteen times closer). Up to DRIVE_LVMAX levels;
   null if the light still is not followed then. trace(v) gives every detector's reading at v.
   A trace's reading can itself move in steps as the drive moves (a ray on or off a diode, the grid a beam is read on):
   once levels close enough together show it (rising, flat, rising), the step, the median of the changes between
   neighbours, is the reading's own resolution, and the levels need only follow it to that: steps[j] says how big.
   A reading can also wander a little from level to level with no steps (the diffracted field's own numerical grain):
   a smooth reading's misses fall about sixteenfold each time the levels are halved where they miss, so two halvings
   in a row that do not even halve the largest miss show a floor, the reading's resolution. One of at most
   DRIVE_FLOOR of what it reads is followed to that (floors[j], its share); a larger one is refined on, to the cap. */
const DRIVE_LV0 = 17, DRIVE_LVMAX = 257, DRIVE_TOL = 1e-5, DRIVE_FLOOR = 0.01;
function readingStep(y, sc) {
  const d = y.slice(1).map((v, i) => v - y[i]), z = 1e-12 * sc;
  let stair = false;
  for (let i = 1; i < d.length - 1 && !stair; i++) {
    if (Math.abs(d[i]) > z) continue;
    let a = i - 1, b = i + 1;
    while (b < d.length && Math.abs(d[b]) <= z) b++;
    if (b < d.length && Math.abs(d[a]) > z && Math.sign(d[a]) === Math.sign(d[b])) stair = true;
  }
  if (!stair) return 0;
  const nz = d.map(Math.abs).filter(v => v > z).sort((p, q) => p - q);
  return nz[nz.length >> 1];
}
function driveTable(lo, hi, trace) {
  let xs = Array.from({ length: DRIVE_LV0 }, (_, m) => lo + (hi - lo) * m / (DRIVE_LV0 - 1)), ys = xs.map(trace);
  const hist = [], floors = [], most = [];
  for (;;) {
    const nd = ys[0].length, bad = new Set(), steps = [];
    for (let j = 0; j < nd; j++) {
      const y = ys.map(r => r[j]), sc = Math.max(1e-300, ...y.map(Math.abs)), q = readingStep(y, sc), lim = Math.max(16 * DRIVE_TOL * sc, 2 * q, 2 * (floors[j] || 0) * sc);
      steps.push(q > 16 * DRIVE_TOL * sc / 2 ? q / sc : 0);
      let worst = 0;
      const miss = [];
      for (let m = 1; m < xs.length - 1 && xs.length > 5; m++) {
        const S = driveSpline(xs.filter((_, i) => i !== m), y.filter((_, i) => i !== m)), e = Math.abs(S.P(xs[m]) - y[m]);
        worst = Math.max(worst, e);
        if (e > lim) miss.push(m);
      }
      most[j] = worst;
      // (a floor: the largest miss not halved by two halvings in a row, and small)
      const H = hist[j] || (hist[j] = []);
      if (y.every(Number.isFinite) && miss.length) {
        H.push(worst);
        const n = H.length;
        if (!floors[j] && n >= 3 && H[n - 1] > H[n - 2] / 2 && H[n - 2] > H[n - 3] / 2 && Math.max(H[n - 1], H[n - 2]) <= DRIVE_FLOOR * sc) {
          floors[j] = Math.max(H[n - 1], H[n - 2]) / sc;
          miss.length = 0;
        }
      }
      for (const m of miss) { bad.add(m - 1); bad.add(m); }
    }
    if (!bad.size) return { xs, ys, steps, floors, miss: most };
    if (xs.length + bad.size > DRIVE_LVMAX) return null;
    const add = [...bad].map(m => (xs[m] + xs[m + 1]) / 2), ya = add.map(trace);
    const all = [...xs.map((x, i) => [x, ys[i]]), ...add.map((x, i) => [x, ya[i]])].sort((p, q) => p[0] - q[0]);
    xs = all.map(q => q[0]); ys = all.map(q => q[1]);
  }
}
/* ---------- several drives at once ----------
   Drives wired to one output move as one, and are one variable. Each variable's own table is traced with the others at
   their means; then the bench is traced with all of them moved at once, at a few places. Where that is the product of
   what each does alone (one modulator after another), or their changes added (two lasers on one photodiode), each is
   worked out through time by itself and they are put together so. Where it is neither (both arms of an interferometer)
   the ones that change each other's light are found in pairs and traced together, over every combination of their levels,
   or, where several share one smooth cycle, along that cycle. The light is then read through time over one cycle, or over
   the two cycles of two frequencies that share none, every pair of moments once: its tones are at n f1 + m f2. */
const DRIVE_JOINT = 2048;
/* a signal over the clocks' cycles, M moments of each: dep 0 a level, 1 or 2 one clock's (M values), 3 both (M x M, the
   first clock's moment running fastest). A long series is smoothed by Lanczos's factors, as oneCycle's is (raw: not) */
function overClocks(S, K, M, raw) {
  const at = S.tones.map(t => clockAt(K, t.f)), dep = at.reduce((d, q) => d | (q[0] ? 1 : 0) | (q[1] ? 2 : 0), 0);
  const top = i => mostIn(at, q => Math.abs(q[i]), 0), nm = [top(0) + 1, top(1) + 1], long = !raw && S.tones.length >= 10;
  const lz = (n, i) => { const u = long ? Math.PI * n / nm[i] : 0; return u ? Math.sin(u) / u : 1; };
  const v = new Float64Array(dep === 0 ? 1 : dep === 3 ? M * M : M).fill(S.dc);
  const cs = Float64Array.from({ length: M }, (_, m) => Math.cos(2 * Math.PI * m / M)), sn = Float64Array.from({ length: M }, (_, m) => Math.sin(2 * Math.PI * m / M));
  S.tones.forEach((t, i) => {
    const [n, m] = at[i], g = lz(n, 0) * lz(m, 1), re = g * t.re, im = g * t.im;
    if (dep === 3) for (let b = 0; b < M; b++) for (let a = 0; a < M; a++) { const p = (((n * a + m * b) % M) + M) % M; v[b * M + a] += re * cs[p] - im * sn[p]; }
    else { const h = dep === 1 ? n : m; for (let a = 0; a < M; a++) { const p = (((h * a) % M) + M) % M; v[a] += re * cs[p] - im * sn[p]; } }
  });
  return { dep, v };
}
/* the signal whose waveform over the clocks is w (dep as overClocks) */
function fromClocks(w, dep, K, M, unit) {
  const out = zero(unit);
  if (!dep) { out.dc = w[0]; return out; }
  const put = (f, re, im) => { if (Math.abs(f) <= 1e-9 * K[0]) out.dc += re; else if (Math.abs(f) <= 1e10) addTone(out.tones, Math.abs(f), re, f > 0 ? im : -im); };
  if (dep !== 3) {
    const re = Float64Array.from(w), im = new Float64Array(M), f0 = K[dep - 1];
    elecFft(re, im);
    out.dc = re[0] / M;
    for (let n = 1; n <= Math.min(NH, M / 2 - 1); n++) put(n * f0, 2 * re[n] / M, 2 * im[n] / M);
    return tidy(out);
  }
  const R = [], I = [], H = Math.min(NH, M / 2 - 1);
  for (let b = 0; b < M; b++) { const re = w.slice(b * M, (b + 1) * M), im = new Float64Array(M); elecFft(re, im); R.push(re); I.push(im); }
  const list = [];
  for (let n = 0; n <= H; n++) {
    const re = Float64Array.from(R, r => r[n]), im = Float64Array.from(I, r => r[n]);
    elecFft(re, im);
    for (let m = n ? -H : 0; m <= H; m++) { const q = (m + M) % M, s = n || m ? 2 / (M * M) : 1 / (M * M); list.push([n * K[0] + m * K[1], s * re[q], s * im[q]]); }
  }
  // (of thousands of products, those that count)
  const mag = q => Math.hypot(q[1], q[2]), top = mostIn(list, mag);
  for (const q of list.filter(l => mag(l) > 1e-8 * top).sort((a, b) => mag(b) - mag(a)).slice(0, 4000)) put(...q);
  return tidy(out);
}
/* The light through time from its readings Y at every combination of the axes' nodes (the first axis fastest). An axis:
   { n, at: { dep, w } } with w its nodes' weights at each moment, moment by moment; the light is the sum over the nodes
   of the product of the axes' weights. */
function overNodes(Y, axes, M) {
  const part = d => {                                        // the axes of one clock (or none), their weights multiplied out
    let n = 1, w = new Float64Array(d ? M : 1).fill(1);
    const rows = w.length;
    for (const A of axes) if (d ? A.at.dep === d : !A.at.dep) {
      const q = new Float64Array(rows * n * A.n);
      for (let r = 0; r < rows; r++) for (let j = 0; j < A.n; j++) for (let i = 0; i < n; i++) q[(r * A.n + j) * n + i] = w[r * n + i] * A.at.w[r * A.n + j];
      w = q; n *= A.n;
    }
    return { n, w, rows };
  };
  // the nodes put in the parts' order: still, first clock, second, both
  const order = [0, 1, 2, 3].map(d => axes.map((A, i) => i).filter(i => axes[i].at.dep === d)), stride = [];
  axes.reduce((s, A, i) => (stride[i] = s, s * A.n), 1);
  const offs = ids => ids.reduce((L, i) => { const o = []; for (let j = 0; j < axes[i].n; j++) for (const l of L) o.push(l + j * stride[i]); return o; }, [0]);
  const O = order.map(offs), P0 = part(0), P1 = part(1), P2 = part(2), X = order[3], nx = O[3].length, dep = axes.reduce((d, A) => d | A.at.dep, 0);
  const wx = (r, k) => { let g = 1; for (const i of X) { const A = axes[i]; g *= A.at.w[r * A.n + k % A.n]; k = Math.floor(k / A.n); } return g; };
  const Ra = dep & 1 ? M : 1, Rb = dep & 2 ? M : 1, out = new Float64Array(Ra * Rb), row = new Float64Array(Ra);
  for (let x = 0; x < nx; x++) {
    // T[b node][a moment]
    const T = O[2].map(ob => {
      const t = new Float64Array(Ra);
      O[1].forEach((oa, a) => {
        let y = 0; for (let s = 0; s < P0.n; s++) y += P0.w[s] * Y[O[0][s] + oa + ob + O[3][x]];
        if (y) for (let r = 0; r < Ra; r++) t[r] += y * P1.w[(P1.rows > 1 ? r : 0) * P1.n + a];
      });
      return t;
    });
    for (let b = 0; b < Rb; b++) {
      row.fill(0);
      for (let k = 0; k < P2.n; k++) { const g = P2.w[(P2.rows > 1 ? b : 0) * P2.n + k]; if (g) for (let r = 0; r < Ra; r++) row[r] += g * T[k][r]; }
      for (let r = 0; r < Ra; r++) out[b * Ra + r] += row[r] * (nx > 1 || X.length ? wx(b * Ra + r, x) : 1);
    }
  }
  return { dep, w: out };
}
/* the nodes' weights of a table's spline at v (one a moment), averaged over Gaussian noise of rms sd on it (three points,
   right to the noise's fourth power): the light, or its slope */
const GH3 = [[0, 2 / 3], [Math.sqrt(3), 1 / 6], [-Math.sqrt(3), 1 / 6]];
function splineWeights(xs, v, sd, slope) {
  const n = xs.length, w = new Float64Array(v.length * n);
  for (let j = 0; j < n; j++) {
    const s = driveSpline(xs, xs.map((_, i) => (i === j ? 1 : 0))), f = slope ? s.P1 : s.P;
    for (let r = 0; r < v.length; r++) { let y = 0; if (sd > 0) for (const [z, g] of GH3) y += g * f(v[r] + z * sd); else y = f(v[r]); w[r * n + j] = y; }
  }
  return w;
}
/* the weights of N even moments of a cycle at M (trigonometric interpolation) */
function cycleWeights(N, M) {
  const k = M / N, d = new Float64Array(M), w = new Float64Array(M * N);
  for (let r = 0; r < M; r++) { if (N === M) { d[r] = r ? 0 : 1; continue; } let s = 1; for (let h = 1; h < N / 2; h++) s += 2 * Math.cos(2 * Math.PI * h * r / M); d[r] = (s + Math.cos(Math.PI * N * r / M)) / N; }
  for (let r = 0; r < M; r++) for (let j = 0; j < N; j++) w[r * N + j] = d[(r - j * k + M) % M];
  return w;
}
/* Variables V (one table each) traced together. read(L) reads the bench with variables set, L a list of [variable, level],
   the rest at their means; late() says a reading is still to come. Gives sig(j), the light on photodiode j, or why not */
function jointLight(V, dets, read, late) {
  const K = clocksOf(V.flatMap(q => q.S.tones.map(t => t.f)));
  if (!K) return { why: 'apart' };
  if (V.some(q => q.S.tones.length > 400)) return { why: 'tones' };
  let M = CYCLE;
  const wave = () => V.map(q => overClocks(q.S, K, M, q.kind === 'chop'));
  let W = wave();
  if (W.some(q => q.dep === 3)) { M = CYCLE / 2; W = wave(); }
  // the axes: a chopper open and shut, a laser's power at its ends, a table's levels, or several along their one smooth cycle
  const thin = q => {                                        // (as few of its levels as give the rest)
    let xs = q.xs, ys = q.ys;
    while (xs.length >= 17 && xs.length % 2) {
      const X = xs.filter((_, i) => i % 2 === 0), Y = ys.filter((_, i) => i % 2 === 0);
      if (!dets.every((_, j) => { const y = ys.map(r => r[j]), sc = Math.max(...y.map(Math.abs)), P = driveSpline(X, Y.map(r => r[j])).P; return xs.every((x, i) => Math.abs(P(x) - y[i]) <= 8 * DRIVE_TOL * sc); })) break;
      xs = X; ys = Y;
    }
    return xs.slice();
  };
  const hOf = q => Math.max(Math.sqrt(3) * q.sd, 1e-3 * (q.hi - q.lo));
  const curveOf = (ids, N) => {
    const noisy = ids.filter(i => V[i].sd > 0), nodes = [], k = M / N;
    for (const [i, s] of [[-1, 0], ...noisy.flatMap(i => [[i, 1], [i, -1]])]) for (let t = 0; t < N; t++) nodes.push(ids.map(q => [q, W[q].v[W[q].dep ? t * k : 0] + (q === i ? s * hOf(V[q]) : 0)]));
    return { kind: 'curve', ids, N, noisy, nodes, n: nodes.length };
  };
  const table = i => { const xs = thin(V[i]); return { kind: 'table', ids: [i], xs, nodes: xs.map(x => [[i, x]]), n: xs.length }; };
  const still = i => { const h = hOf(V[i]); return { kind: 'still', ids: [i], h, nodes: [0, h, -h].map(d => [[i, V[i].S.dc + d]]), n: 3 }; };
  let axes = [];
  const tabs = [new Set(), new Set(), new Set(), new Set()];
  V.forEach((q, i) => {
    if (q.kind === 'chop') axes.push({ kind: 'line', ids: [i], xs: [0, 1], nodes: [[[i, 0]], [[i, 1]]], n: 2 });
    else if (q.kind === 'line') axes.push({ kind: 'line', ids: [i], xs: [q.lo, q.hi], nodes: [[[i, q.lo]], [[i, q.hi]]], n: 2 });
    else if (!W[i].dep) axes.push(still(i));
    else tabs[W[i].dep].add(i);
  });
  // (a waveform followed by N moments of its cycle, to a thousandth of its swing)
  const smooth = (v, N) => { const c = cycleWeights(N, M), y = Float64Array.from({ length: N }, (_, t) => v[t * M / N]); let lo = Infinity, hi = -Infinity, e = 0; for (const x of v) { lo = Math.min(lo, x); hi = Math.max(hi, x); } for (let r = 0; r < M; r++) { let s = 0; for (let t = 0; t < N; t++) s += c[r * N + t] * y[t]; e = Math.max(e, Math.abs(s - v[r])); } return e <= 1e-3 * (hi - lo); };
  for (const d of [1, 2, 3]) {
    const ids = [...tabs[d]], T = ids.map(table);
    if (d < 3 && ids.length > 1) {
      let N = 32; while (N < M && !ids.every(i => smooth(W[i].v, N))) N *= 2;
      const C = curveOf(ids, N);
      if (C.n < T.reduce((p, A) => p * A.n, 1)) { axes.push(C); continue; }
    }
    axes.push(...T);
  }
  // the readings, refined along each axis until each follows the light with the others anywhere
  const kept = new Map(), hist = new Map();
  let Y;
  for (;;) {
    const total = axes.reduce((p, A) => p * A.n, 1);
    if (total > DRIVE_JOINT) return { why: 'levels', lost: true };
    Y = dets.map(() => new Float64Array(total));
    for (let q = 0; q < total; q++) {
      const L = []; let k = q; for (const A of axes) { L.push(...A.nodes[k % A.n]); k = Math.floor(k / A.n); }
      L.sort((a, b) => a[0] - b[0]);
      const key = L.join(';'), r = kept.get(key) || read(L); kept.set(key, r);
      r.forEach((y, j) => { Y[j][q] = y; });
    }
    if (late()) return { late: true };
    let more = false, stride = 1;
    axes = axes.map((A, a) => {
      const st = stride; stride *= A.n;
      if (A.kind !== 'table' && A.kind !== 'curve' || A.kind === 'curve' && A.N >= M) return A;
      const bad = new Set(); let worst = 0;
      const c = A.kind === 'curve' ? cycleWeights(A.N / 2, A.N) : null;
      const drop = A.kind === 'table' ? A.xs.map((_, m) => (m && m < A.n - 1 ? splineWeights(A.xs.filter((_, i) => i !== m), [A.xs[m]], 0, false) : null)) : null;
      dets.forEach((_, j) => {
        let sc = 0; for (const y of Y[j]) sc = Math.max(sc, Math.abs(y));
        const lim = Math.max(16 * DRIVE_TOL, ...A.ids.map(i => 2 * Math.max(V[i].grain[j], V[i].floors[j]))) * sc;
        for (let q = 0; q < total; q++) {
          if (Math.floor(q / st) % A.n) continue;           // (each line along this axis, from its first node)
          const y = i => Y[j][q + i * st];
          if (drop) for (let m = 1; m < A.n - 1; m++) { let s = 0; for (let i = 0; i < A.n - 1; i++) s += drop[m][i] * y(i < m ? i : i + 1); const e = Math.abs(s - y(m)); if (sc) worst = Math.max(worst, e / sc); if (e > lim) { bad.add(m - 1); bad.add(m); } }
          else for (let u = 0; u < A.n; u += A.N) for (let r = 1; r < A.N; r += 2) { let s = 0; for (let t = 0; t < A.N / 2; t++) s += c[r * A.N / 2 + t] * y(u + 2 * t); const e = Math.abs(s - y(u + r)); if (sc) worst = Math.max(worst, e / sc); if (e > lim) bad.add(r); }
        }
      });
      if (!bad.size) return A;
      // (a floor, as driveTable's: two refinements in a row that do not halve a small miss)
      const H = hist.get(a) || []; hist.set(a, H); H.push(worst);
      const n = H.length;
      if (n >= 3 && worst <= DRIVE_FLOOR && H[n - 1] > H[n - 2] / 2 && H[n - 2] > H[n - 3] / 2) return A;
      more = true;
      if (A.kind === 'curve') return curveOf(A.ids, A.N * 2);
      const xs = [...A.xs, ...[...bad].map(m => (A.xs[m] + A.xs[m + 1]) / 2)].sort((p, q) => p - q);
      return { ...A, xs, nodes: xs.map(x => [[A.ids[0], x]]), n: xs.length };
    });
    if (!more) break;
  }
  // the weights of each axis: for the light, and for its slope with the drive whose noise it is (i)
  const weights = (A, i) => {
    const k = A.ids[0], q = V[k], D = W[k];
    if (A.kind === 'line') { const [a, b] = A.xs, w = new Float64Array(D.v.length * 2); D.v.forEach((v, r) => { const t = (v - a) / (b - a); w[2 * r] = i === k ? -1 / (b - a) : 1 - t; w[2 * r + 1] = i === k ? 1 / (b - a) : t; }); return { dep: D.dep, w }; }
    if (A.kind === 'still') { const c = q.sd * q.sd / (2 * A.h * A.h); return { dep: 0, w: i === k ? [0, 1 / (2 * A.h), -1 / (2 * A.h)] : [1 - 2 * c, c, c] }; }
    if (A.kind === 'table') return { dep: D.dep, w: splineWeights(A.xs, D.v, q.sd, i === k) };
    const dep = A.ids.reduce((d, p) => d | W[p].dep, 0), c = cycleWeights(A.N, M), w = new Float64Array(M * A.n);
    for (let r = 0; r < M; r++) for (let t = 0; t < A.N; t++) {
      const g = c[r * A.N + t], o = r * A.n;
      if (!A.ids.includes(i)) w[o + t] = g;
      A.noisy.forEach((p, z) => {
        const h = hOf(V[p]), u = o + (1 + 2 * z) * A.N + t;
        if (i === p) { w[u] = g / (2 * h); w[u + A.N] = -g / (2 * h); }
        else if (!A.ids.includes(i)) { const e = V[p].sd * V[p].sd / (2 * h * h); w[u] += e * g; w[u + A.N] += e * g; w[o + t] -= 2 * e * g; }
      });
    }
    return { dep, w };
  };
  const base = axes.map(A => ({ n: A.n, at: weights(A, -1) })), noisy = V.map((q, i) => i).filter(i => V[i].sd > 0);
  const slopes = noisy.map(i => axes.map((A, a) => (A.ids.includes(i) ? { n: A.n, at: weights(A, i) } : base[a])));
  return { traced: kept.size, sig: j => {
    const L = overNodes(Y[j], base, M), out = fromClocks(L.w, L.dep, K, M, 'W');
    noisy.forEach((i, z) => {
      const g = overNodes(Y[j], slopes[z], M), n = mixer(fromClocks(g.w, g.dep, K, M, 'W'), Object.assign(zero(V[i].S.unit), { psd: V[i].S.psd }), 1).psd;
      for (let k = 0; k < NF; k++) out.psd[k] += n[k];
    });
    return out;
  } };
}
/* The light on each photodiode with several variables moving it (V, each with its table and per, what it does alone), put
   together from what they do alone or worked out together. read and late as jointLight's. */
function drivesTogether(V, per, dets, ref, read, late) {
  for (const q of V) { q.grain = q.grain || dets.map(() => 0); q.floors = q.floors || dets.map(() => 0); }
  const n = V.length, all = V.map((_, i) => i), nJ = 6;
  const lim = dets.map((_, j) => { const sc = Math.max(...V.flatMap(q => q.ys.map(r => Math.abs(r[j])))); return sc * Math.max(2 * 16 * DRIVE_TOL, ...V.map(q => 4 * Math.max(q.grain[j], q.floors[j]))); });
  // a few places to try, each variable at a level of its table (a chopper shut in half of them)
  const node = (i, t) => { const q = V[i], x = (0.137 + 0.6180339887 * (t + 1) * (2 * i + 1) + 0.31 * i) % 1; return q.kind === 'table' ? Math.floor(x * q.xs.length) : (t + i) % 3 === 0 ? 1 : 0; };
  const list = (ids, t) => ids.map(i => [i, V[i].xs[node(i, t)]]), alone = (i, t, j) => V[i].ys[node(i, t)][j];
  const mulOf = (y, j) => (ref[j] > 0 ? y.reduce((p, v) => p * v / ref[j], ref[j]) : NaN), addOf = (y, j) => y.reduce((p, v) => p + v - ref[j], ref[j]);
  const near = (a, b, j) => Math.abs(a - b) <= Math.max(lim[j], 2 * 16 * DRIVE_TOL * Math.abs(b));
  const probes = Array.from({ length: nJ }, (_, t) => read(list(all, t)));
  if (late()) return { late: true };
  // how each photodiode's light goes together: { how: 'mul' | 'add', of: the parts, each a variable's index, a set of
  // them traced together, or another such }
  const goes = (how, of, j) => probes.every((p, t) => near((how === 'mul' ? mulOf : addOf)(of.map(i => alone(i, t, j)), j), p[j], j));
  const plan = dets.map((_, j) => (goes('mul', all, j) ? { how: 'mul', of: all } : goes('add', all, j) ? { how: 'add', of: all } : null));
  if (plan.includes(null)) {
    const pair = new Map();
    if (n === 2) plan.forEach((p, j) => { if (!p) plan[j] = { how: 'mul', of: [all] }; });
    else {
      for (const i of all) for (const k of all) if (k > i) pair.set(i + ',' + k, [0, 1, 2, 3].map(t => read(list([i, k], t))));
      if (late()) return { late: true };
      const rel = (i, k, j) => { const P = pair.get(Math.min(i, k) + ',' + Math.max(i, k)), ok = f => P.every((p, t) => near(f([alone(i, t, j), alone(k, t, j)], j), p[j], j)); return ok(mulOf) ? 'mul' : ok(addOf) ? 'add' : 'x'; };
      const sets = (items, joined) => { const out = []; for (const i of items) { const hit = out.filter(s => s.some(k => joined(i, k))); const s = [i, ...hit.flat()]; for (const h of hit) out.splice(out.indexOf(h), 1); out.push(s); } return out; };
      const tried = new Map(), at = (ids, t) => { const k = ids.join() + '|' + t; if (!tried.has(k)) tried.set(k, read(list(ids, t))); return tried.get(k); };
      dets.forEach((_, j) => {
        if (plan[j]) return;
        const groups = sets(all, (i, k) => rel(i, k, j) === 'x').map(s => s.sort((a, b) => a - b));
        // (those whose changes add are put together first, then multiplied by the rest)
        const adds = sets(groups, (a, b) => a.some(i => b.some(k => rel(i, k, j) === 'add'))), P = { how: 'mul', of: adds.map(s => (s.length === 1 ? s[0] : { how: 'add', of: s })) };
        const val = (q, t) => (Array.isArray(q) ? (q.length === 1 ? alone(q[0], t, j) : at(q, t)[j]) : (q.how === 'mul' ? mulOf : addOf)(q.of.map(o => val(o, t)), j));
        // (and tried against them all moved at once: if that is not it, they are all worked out together)
        plan[j] = groups.length > 1 && probes.every((p, t) => near(val(P, t), p[j], j)) ? P : { how: 'mul', of: [all] };
      });
      if (late()) return { late: true };
    }
  }
  // each set of them that has to be, traced together once for every photodiode that needs it
  const need = new Map(), J = new Map();
  const walk = (q, j) => { if (Array.isArray(q)) { if (q.length > 1) { const k = q.join(); if (!need.has(k)) need.set(k, []); need.get(k).push(j); } } else if (typeof q === 'object') q.of.forEach(o => walk(o, j)); };
  plan.forEach(walk);
  let lost = false;
  for (const [k, js] of need) {
    const ids = k.split(',').map(Number), own = ids.map(i => ({ ...V[i], ys: V[i].ys.map(r => js.map(j => r[j])), grain: js.map(j => V[i].grain[j]), floors: js.map(j => V[i].floors[j]) }));
    const L = jointLight(own, js, l => { const r = read(l.map(([i, v]) => [ids[i], v])); return js.map(j => r[j]); }, late);
    if (L.late) return { late: true };
    if (L.lost) lost = true;
    // (whose drives they are, and which way they cannot be followed: said once, apartSays)
    J.set(k, { ...L, js, apart: L.why && { why: L.why, of: ids.flatMap(i => (V[i].d.all || [V[i].d]).map(d => [d.el.id, d.port || null])) } });
  }
  const make = (q, j) => {
    if (typeof q === 'number') return per[q][j];
    if (Array.isArray(q)) { if (q.length === 1) return per[q[0]][j]; const L = J.get(q.join()); return L.why ? refusedApart('W', L.apart) : L.sig(L.js.indexOf(j)); }
    const S = q.of.map(o => make(o, j)), no = S.find(s => s.refused);
    if (no || S.length === 1) return no || S[0];
    if (q.how === 'mul') { const U = S.map((s, i) => (i ? scaled(s, 1 / ref[j]) : s)); return spanMade(U.reduce((P, s) => mixer(P, s, 1)), U, true); }
    const P = S.reduce((a, s) => sum(a, s, 1, 1)); P.dc -= (S.length - 1) * ref[j]; return spanMade(P, S, false, (S.length - 1) * ref[j]);
  };
  return { at: j => make(plan[j], j), lost };
}
/* What the photodiodes read with the drives on, as opticalRun works it out: the last few answers kept, so a bench come
   back to (an Undo) has its own at once. It traces the bench at every level of every drive, up to hundreds of times: on
   the page for at most DRV.HERE ms, and where that is not enough all of it in the field worker (DRV.slow: the bench whose
   last was, asked there straight away), the photodiodes pending meanwhile. While a sweep plays the last answer to come
   is shown instead, said to be old, and the one at work is let finish, as a loop's is (engines/loop.js askLoop). wait: a
   loop's own answer is still to come, and will move the drives: nothing is asked for until it has.
   Studies, the tests and a bench with a particle's answers on it (which the worker does not have) are worked out here. */
export const DRV = { kept: new Map(), landed: null, asked: '', slow: '', here: '', until: 0, gen: 0, failed: false, HERE: 60, gaveUp: 0 };
const DRV_KEEP = 16, DRV_LATE = { late: true };
function drvKeep(key, R) { DRV.kept.delete(key); DRV.kept.set(key, R); if (DRV.kept.size > DRV_KEEP) DRV.kept.delete(DRV.kept.keys().next().value); }
function opticalSignals(drives, dets, wait) {
  const key = restKey() + '|' + JSON.stringify(drives.map(d => [d.el.id, d.port, d.from, d.S ? [d.S.dc, d.S.tones, Array.from(d.S.psd)] : 0])) + '|' + dets.map(detKey);
  const had = DRV.kept.get(key), away = !STUDY.step && !TEST_MODE && !DRV.failed && !!hooks.fieldWorker();
  if (had) {
    drvKeep(key, had);
    // (one still at work for a bench since moved on from: dropped)
    if (away && DRV.asked && DRV.asked !== key && !hooks.playing()) { DRV.asked = ''; hooks.fwDrop('optical'); }
    return had;
  }
  const take = R => { if (!FL.want.size && !readLate.size) drvKeep(key, R); return R; };
  if (!away || DRV.here === key || traceAnswers().length) return take(opticalRun(drives, dets));
  const sig = loadGen + '|' + drives.map(d => d.el.id + '.' + d.port) + '|' + dets.map(detKey);
  // (not even begun here where one trace alone takes that long)
  if (DRV.slow !== sig && lastTraceMs <= DRV.HERE) {
    DRV.until = performance.now() + DRV.HERE;
    try { return take(opticalRun(drives, dets)); } catch (err) { if (err !== DRV_LATE) throw err; DRV.slow = sig; } finally { DRV.until = 0; }
    FL.want.clear(); readLate.clear();
  }
  const playing = hooks.playing();
  if (DRV.asked !== key && !(DRV.asked && playing) && !(wait && !playing)) {
    DRV.asked = key;
    hooks.fwRequest('optical', 'optical', { drives: drives.map(d => ({ id: d.el.id, port: d.port, from: d.from, S: d.S, q: d.S && spanOf(d.S), W: d.S && wavePack(waveOf(d.S)), R: d.S && recipeOf(d.S) })), dets: dets.map(D => ({ id: D.el.id, ch: D.ch })) }).then(o => {
      if (DRV.asked === key) DRV.asked = '';
      if (!o) return;
      opticalLanded(o);
      // (one the worker could not finish, a reading there still to come: worked out here after all)
      if ([...o.P.values()].some(S => S.pending)) DRV.here = key;
      else { drvKeep(key, { P: o.P, notes: o.notes }); DRV.landed = { sig, P: o.P, notes: o.notes }; }
      if (o.ms < DRV.HERE / 2 && DRV.slow === sig) DRV.slow = '';
      DRV.gen++;                                      // the electronics read it again
      hooks.answered();
    }).catch(() => { if (DRV.asked === key) DRV.asked = ''; DRV.failed = true; DRV.gen++; hooks.answered(); });
  }
  if (playing && DRV.landed && DRV.landed.sig === sig) return { P: DRV.landed.P, notes: DRV.landed.notes, old: true };
  return { P: new Map(dets.map(D => [detKey(D), pendingSig('W')])), notes: [] };
}
/* the field worker's side */
export function opticalJob({ drives, dets }) {
  for (const d of drives) { if (d.q) spanIs(d.S, d.q.lo, d.q.hi, d.q.met, d.q.K); if (d.W) waveIs(d.S, waveUnpack(d.W)); if (d.R) recipeIs(d.S, d.R); }
  const t0 = performance.now(), R = opticalRun(drives.map(d => ({ el: getEl(d.id), port: d.port, from: d.from, S: d.S })), dets.map(D => (D.ch ? { el: getEl(D.id), ch: D.ch } : { el: getEl(D.id) })));
  return { P: R.P, ends: [...R.P].map(([k, S]) => [k, spanOf(S), S.I && spanOf(S.I), wavePack(waveOf(S)), S.I && wavePack(waveOf(S.I)), recipeOf(S), S.I && recipeOf(S.I)]), notes: R.notes, ms: performance.now() - t0 };
}
/* What is known of a waveform's ends is kept beside the signal (spanIs), not in it, so it does not come across from the
   worker with it: it is sent as well and put back here. Without it light could go below nothing in a readout's Swings */
/* what a worker still works out for a bench that is gone, dropped: a servo's loop, and the levels of drives where nothing is
   driven any more */
export function elecLeft() {
  loopLeft();
  if (DRV.asked && !STUDY.step && !canDrive()) { DRV.asked = ''; hooks.fwDrop('optical'); }
}
export function opticalLanded(o) {
  for (const [k, q, qI, W, WI, A, AI] of o.ends || []) { const S = o.P.get(k); if (q) spanIs(S, q.lo, q.hi, q.met, q.K); if (qI) spanIs(S.I, qI.lo, qI.hi, qI.met, qI.K); if (W) waveIs(S, waveUnpack(W)); if (WI) waveIs(S.I, waveUnpack(WI)); recipeIs(S, A); if (AI) recipeIs(S.I, AI); }
  return o;
}
/* each photodiode's light through time, mW, given the drives: Map(id -> signal), and notes */
/* Weak light that crosses the power floor as a drive moves is there at one level and gone at the next, a step no table of
   levels follows: the bench is then traced with a lower floor, a hundredth each time, until the light is followed. */
const FLOOR_DOWN = [1, 1e-2, 1e-4, 1e-6];
function opticalRun(drives, dets) {
  const floor = project.minPower;
  let R = null;
  try {
    for (const k of FLOOR_DOWN) {
      if (R && (!R.dropped || floor * k < 1e-9)) break;
      project.minPower = floor * k;
      R = opticalAt(drives, dets);
      if (!R.lost) break;
    }
  } finally { project.minPower = floor; }
  return { P: R.P, notes: R.notes };
}
function opticalAt(drives, dets) {
  // (the bench traced at a level and read; given up, on the page, once it has had its time)
  let levels = 0, lost = false, dropped = false;
  // (about: how many there will be, once that can be told: what this drive and those after it start with. A light that bends
  // takes more, levels put between levels until it is followed)
  let thisTo = 0, after = 0;
  const level = (apply, read, way) => { levels++; const about = Math.max(thisTo, levels) + after; hooks.jobSaid(thisTo ? { level: levels, about } : { level: levels }); if (DRV.until) return timed(() => withOptics(apply, read, way)); return withOptics(apply, read, way); };
  // (on the page: given up as soon as the levels still to come could not be done in time were each as quick as the quickest
  // so far. A click that asks for the circuits waits for this, and all of the time was spent on what was then thrown away)
  let quickest = Infinity;
  const timed = go => {
    const t0 = performance.now(), left = thisTo ? Math.max(0, thisTo - levels + 1) + after : 0;
    if (t0 + (left && quickest < Infinity ? left * quickest : 0) > DRV.until) { DRV.gaveUp = levels; throw DRV_LATE; }
    const r = go();
    if (thisTo) quickest = Math.min(quickest, performance.now() - t0);
    return r;
  };
  // (each level after the first with the light alone that its drives can change, where that can be told: engines/drive-reach.js)
  const reach = driveReachOf(drives.map(d => d.el), dets.map(D => D.el));
  const at = apply => (reach ? level(() => { apply(); reach.level(); }, read, reach.trace) : level(apply, read));
  FL.want.clear(); readLate.clear();
  // (drives on one output, their signals the same: one variable, that sets them all)
  const chops = drives.filter(d => !d.S), analog = [], same = new Map();
  for (const d of drives) if (d.S) {
    const k = d.from ? d.from + '|' + JSON.stringify([d.S.dc, d.S.tones, Array.from(d.S.psd)]) : '', q = k && same.get(k);
    if (q) q.all.push(d); else { const v = { all: [d], S: d.S, el: d.el, port: d.port }; analog.push(v); if (k) same.set(k, v); }
  }
  const setTo = (d, v) => { for (const q of d.all) applyDrive(q.el, v, q.port, d.F && quickable(q.el, q.port) ? d.F : undefined); };
  const atMean = skip => { for (const d of analog) if (d !== skip) setTo(d, d.S.dc); };
  let ref = null;
  // the beat notes on each photodiode, which the drives move too (a laser's frequency on a cavity's line moves its sidebands'
  // beat; a slow amplitude modulator, all of it): each note is read with the light at every level, as two readings more, the
  // light plus its in-phase part and plus its quadrature (cols: { j, f, im }), so it is followed as closely as the light is
  let beats = null, cols = [];
  // (light of several colours on a photodiode: its photocurrent, mA, is read beside its light, and is followed as the light is;
  // cur: whose, nD: the readings before the beat notes'. mA: a note's part of the photocurrent, not of the light)
  const cur = dets.map((D, j) => j).filter(j => manyColours(dets[j].el)), nD = dets.length + cur.length;
  const field = D => D.el.type === 'detector' && lightMode() === 'field';
  const tonesAt = D => (field(D) ? levelSets && !hooks.fieldHeld() && !notRead(D.el) ? toneSum(FL.tones, D.el) : D.ch && D.ch !== 'all' ? qpdTones(D.el, D.ch) : pdSignal(D.el).tones : (D.ch && D.ch !== 'all' ? qpdTones(D.el, D.ch) : pdSignal(D.el).tones));
  const beatOf = D => tonesAt(D).map(t => ({ f: t.f, amp: t.amp, ph: t.ph, mA: t.mA, phA: t.phA, incoh: t.incoh }));
  const read = () => {
    dropped = dropped || lastTrace.dropped > 0;
    const row = [], T = [];
    dets.forEach((D, j) => { const old = reach && ref && !reach.fresh(j); row.push(old ? ref[j] : readDet(D)); if (cols.some(c => c.j === j)) T[j] = old ? null : tonesAt(D); });
    cur.forEach((j, k) => row.push(reach && ref && !reach.fresh(j) ? ref[dets.length + k] : readMa(dets[j])));
    cols.forEach((c, k) => {
      if (!T[c.j]) { row.push(ref[nD + k]); return; }
      const t = T[c.j].find(q => !q.incoh && Math.abs(q.f - c.f) < (c.f < 100 ? 0.005 : 0.5));
      const [a, ph] = !t ? [0, 0] : c.mA ? [t.mA, t.phA] : [t.amp, t.ph];
      row.push(row[c.mA ? dets.length + cur.indexOf(c.j) : c.j] + a * (c.im ? Math.sin(ph) : Math.cos(ph)));
    });
    return row;
  };
  // (at the means the bench is most often the one on show, or the one the circuits have just read (meanBench): where every
  // part is set as it was for that trace, the photodiodes are read of that light, and what was read of it stands)
  const had = lightMode() === 'field' || VSRC.length ? null : meanLight(), sameLight = () => { if (had && JSON.stringify(project.elements) === had.said) setLastTrace(had.T); };
// (the first is for how long the light is on its way: where a drive is then written on the light, the bench is read with it so,
  // and what was read of it without was thrown away)
  let first = true;
    const atMeans = () => level(() => { atMean(null); if (reach) reach.mean(); }, () => {
    if (first) {
      first = false; quickIn.T = lightTime(); quickIn.held = quickHeld();
      if (drives.length && fastPlan(analog, quickIn.T)) return null;
    }
    sameLight(); const r = dets.map(readDet).concat(cur.map(j => readMa(dets[j]))); beats = dets.map(D => D.el.mmw && !D.el.mmw.part ? null : beatOf(D)); quickIn.T = lightTime(); quickIn.held = quickHeld(); return r; }, reach ? reach.traceMean : undefined);
  const notes = [], quickIn = { T: 0, held: true };
  ref = drives.length ? atMeans() : read();
  // drives too quick to follow level by level, now that the light's time across the bench is known: written on the light
  const Q = drives.length ? fastPlan(analog, quickIn.T) : null, was = analog.map(d => d.S);
  if (Q) {
    for (const [d, q] of Q) if (d.all.every(e => quickable(e.el, e.port))) { d.S = q.slow; d.F = q.F; }
    ref = null; ref = atMeans();
    const lost = d => (d.F ? combLost(d.F) : 0);
    if (quickIn.held && analog.every(d => lost(d) <= QUICK_LOST)) {
      for (const d of analog) if (lost(d) > QUICK) notes.push(d.el.name + '\u2019s quick drive is written on its light as its ' + SB_MAX + ' strongest sidebands: ' + (+(100 * lost(d)).toPrecision(2)) + '% of the power is in the rest, left out');
    } else {
      for (const d of analog) if (lost(d) > QUICK_LOST) d.why = 'needs more than ' + SB_MAX + ' sidebands';
      analog.forEach((d, i) => { if (d.F && !d.why && !quickIn.held) d.why = 'makes more sidebands with the bench\u2019s other light than can be followed'; d.S = was[i]; d.F = null; });
      ref = null; ref = atMeans();
    }
  }
  // (a drive that ought to go on the light and cannot: by levels, where that leaves little out, or not at all)
  let cannot = '';
  if (!drv.looped) for (const d of analog) if (!d.F && d.S.tones.length && d.all.some(e => quickable(e.el, e.port))) {
    const q = quickPart(d.S, quickIn.T);
    if (!q) continue;
    const why = d.why || (q.F ? (d.el.type === 'pic' ? 'shares its chip with another at an unrelated frequency' : 'moves parts together that do not all write sidebands') : 'is made of too many unrelated frequencies');
    if (q.q <= QUICK_NEAR) notes.push(d.el.name + '\u2019s drive ' + why + ': it is followed as if light crossed the bench at once, right to about ' + (+(100 * q.q).toPrecision(1)) + '%');
    else { cannot = 'a drive too quick for the light\u2019s way across the bench'; notes.push(d.el.name + '\u2019s drive is quick against the light\u2019s time across the bench, and ' + why + ': not worked out'); }
  }
  if (cannot) return { P: new Map(dets.map(D => [detKey(D), refusedSig('W', cannot)])), notes: [...new Set(notes)], lost: false, dropped };
  const starts = d => (!d.S ? 1 : !moves(d) ? 0 : d.all.length === 1 && !d.F && linearDrive(d, d.S.dc, d.S.dc) ? 2 : DRIVE_LV0);
  const toCome = () => [...chops, ...analog].reduce((n, d) => n + starts(d), 0);
  const per = [], vars = [];       // (vars: what moves the light, with its table, for the ones that do so together)
  // (what notes there are: at the means and at two levels of each slow drive, as a modulator at its null has none)
  if (beats && !beats.every(b => !b) && (chops.length || analog.some(moves))) {
    const seen = new Map(), add = () => dets.forEach((D, j) => { for (const t of beats[j] ? tonesAt(D) : []) if (!t.incoh && t.f > 0) { const k = j + '|' + (t.f < 100 ? t.f.toFixed(2) : Math.round(t.f)); seen.set(k, { j, f: t.f, a: Math.max(t.amp, (seen.get(k) || { a: 0 }).a) }); } });
    const look = (fn, same) => level(fn, () => { if (same) sameLight(); dets.forEach((D, j) => { if (field(D)) readDet(D); }); add(); });
    after = toCome(); thisTo = levels + 1 + 2 * analog.filter(moves).length;
    // (each of these is the whole bench traced, and so no quicker than that)
    quickest = lastTraceMs;
    look(() => atMean(null), true);
    quickest = Infinity;
    for (const d of analog) if (moves(d)) for (const x of [-0.61, 0.83]) look(() => { atMean(d); setTo(d, d.S.dc + x * swingOf(d.S)); });
    const most = dets.map((_, j) => mostIn([...seen.values()].filter(q => q.j === j), q => q.a, ref[j]));
    cols = [...seen.values()].filter(q => q.a > 1e-6 * most[q.j]).flatMap(q => (cur.includes(q.j) ? [false, true] : [false]).flatMap(mA => [{ j: q.j, f: q.f, im: 0, mA }, { j: q.j, f: q.f, im: 1, mA }]));
    if (cols.length) { ref = null; ref = level(() => { atMean(null); if (reach) reach.mean(); }, read, reach ? reach.traceMean : undefined); }
  }
  const rows = [...dets, ...cur.map(j => dets[j]), ...cols.map(() => ({ el: null }))];
  after = toCome();
  const begun = d => { after -= starts(d); thisTo = levels + starts(d); };
  for (const d of chops) {
    begun(d);
    const shut = at(() => { atMean(null); applyDrive(d.el, 0); }), W = chopWave(d.el, 1);
    // P = P_shut + (P_open - P_shut) w(t)
    vars.push({ d, kind: 'chop', S: W, sd: 0, lo: 0, hi: 1, xs: [0, 1], ys: [shut, ref] });
    per.push(rows.map((_, j) => { const S = scaled(W, ref[j] - shut[j], 'W'); S.dc += shut[j]; return spanOn(W, S, ref[j] - shut[j], shut[j]); }));
  }
  for (const d of analog) {
    // (a steady level and no noise: it stands there, as in every other trace)
    if (!moves(d)) continue;
    begun(d);
    const S = d.S, C = oneCycle(S, CYCLE), Cf = oneCycle(S, CYCLE, true);
    // the drive's swing: from its waveform without the overshoot a cut-off series has (a square's
    // Gibbs ears are not in the square), so the bench is traced only where the drive really goes
    let lo = S.dc, hi = S.dc;
    if (Cf) for (const v of Cf.v) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    else { const R = sigRange(S); lo = R.lo; hi = R.hi; }
    const sd = elecNoiseRms(S, 0.01, 1e10);
    lo -= 4.5 * sd; hi += 4.5 * sd;
    if (!(hi - lo > 1e-12)) { lo -= 1e-3; hi += 1e-3; }
    // a laser's power, driven where it stays above zero, on a bench where nothing saturates: the
    // light everywhere is exactly in proportion to it, so its two ends give the whole straight line
    if (d.all.length === 1 && !d.F && linearDrive(d, lo, hi)) {
      const [y0, y1] = [lo, hi].map(v => at(() => { atMean(d); setTo(d, v); }));
      vars.push({ d, kind: 'line', S, sd, lo, hi, xs: [lo, hi], ys: [y0, y1] });
      per.push(rows.map((_, j) => {
        const k = (y1[j] - y0[j]) / (hi - lo), out = zero('W');
        out.dc = y0[j] + k * (S.dc - lo);
        out.tones = S.tones.map(t => ({ f: t.f, re: k * t.re, im: k * t.im }));
        for (let i = 0; i < NF; i++) out.psd[i] = k * k * S.psd[i];
        return spanOn(S, tidy(out), k, y0[j] - k * lo);
      }));
      continue;
    }
    const tb = driveTable(lo, hi, v => at(() => { atMean(d); setTo(d, v); }));
    if (!tb) {
      lost = true;
      notes.push('The light changes with ' + d.el.name + '\u2019s drive faster than ' + DRIVE_LVMAX + ' levels across its swing can follow: not worked out');
      vars.push(null);
      per.push(rows.map(() => refusedSig('W', 'the light not followed through its drive')));
      continue;
    }
    vars.push({ d, kind: 'table', S, sd, lo, hi, xs: tb.xs, ys: tb.ys, miss: tb.miss, grain: tb.steps, floors: rows.map((_, j) => tb.floors[j] || 0) });
    // the drive's noise alone (no tones), and its noise with the tones taken out (for the time-varying slope)
    const noiseOnly = Object.assign(zero(S.unit), { psd: S.psd });
    per.push(rows.map((_, j) => {
      const y = tb.ys.map(r => r[j]), sc = Math.max(1e-300, ...y.map(Math.abs)), sp = driveSpline(tb.xs, y), P = sp.P;
      if (tb.steps[j] && rows[j].el) notes.push('What it reads moves in steps of about ' + (+(100 * tb.steps[j]).toPrecision(2)) + '% as ' + d.el.name + '\u2019s drive moves (the trace\u2019s own resolution: its rays, or the grid its beam is read on): the light through the drive is followed to that');
      else if (tb.floors[j] && rows[j].el) notes.push('What it reads wanders by about ' + (+(100 * tb.floors[j]).toPrecision(2)) + '% from one level of ' + d.el.name + '\u2019s drive to the next (its own numerical grain: for the diffracted field, the grid it is worked out on): the light through the drive is followed to that');
      const slope = (y[y.length - 1] - y[0]) / (hi - lo), line = v => y[0] + slope * (v - lo);
      const straight = y.every((r, m) => Math.abs(r - line(tb.xs[m])) <= 1e-9 * sc);
      const out = zero('W');
      if (straight) {
        out.dc = line(S.dc);
        out.tones = S.tones.map(t => ({ f: t.f, re: slope * t.re, im: slope * t.im }));
        for (let i = 0; i < NF; i++) out.psd[i] = slope * slope * S.psd[i];
        return spanOn(S, tidy(out), slope, line(0));
      }
      if (!S.tones.length) {
        // noise alone: the light's mean and rms over the noise, Gaussian (its spectrum's shape kept)
        const o = noiseThrough(S, (m, s) => gaussMoments(P, m, s), 'W');
        if (sd > 0 && sp.curv * sd * sd / 2 > DRIVE_TOL * sc) notes.push('A drive of noise alone moves the light along a curve: its mean and rms worked out for Gaussian noise, its spectrum taken as the noise\u2019s shape');
        return tidy(o);
      }
      // (a drive held at a limit on the way: the light at every moment by the same curve)
      const onCurve = (o, f) => { const R = recipeOf(S); return R ? recipeIs(o, curveWave(R, f, lo, hi)) : o; }, smooth = f => (sd > 0 ? v => GH3.reduce((a, [z, g]) => a + g * f(v + z * sd), 0) : f);
      if (!C) {
        // tones that share no period: over the cycles of the two frequencies they are made of, or, with more of them,
        // right only where the light is straight across the swing
        const K = S.tones.length <= 400 ? clocksOf(S.tones.map(t => t.f)) : null;
        if (K) {
          const L = overClocks(S, K, CYCLE), o = fromClocks(Float64Array.from(L.v, smooth(P)), L.dep, K, CYCLE, 'W');
          if (sd > 0) o.psd = mixer(fromClocks(Float64Array.from(L.v, smooth(sp.P1)), L.dep, K, CYCLE, 'W'), noiseOnly, 1).psd;
          return onCurve(o, smooth(P));
        }
        // of more, at the lattice's moments of all their cycles (core/many-clocks.js)
        const W = waveIn(S);
        if (W.get) {
          const w = W.get(), y = Float32Array.from(w, smooth(P)), g = sd > 0 ? Float64Array.from(w, smooth(sp.P1)) : null;
          const F = seriesOf(y, g, W.K, W.reach, MANY_LEAST * (mostIn(y, v => v) - leastIn(y, v => v)), 1e-3 * Math.abs(slope)), o = fromSeries(F.w, F.u, S, W, y, 'W');
          if (sd > 0) { const G = zero(S.unit); G.dc = F.u.dc; G.tones = togetherAt(F.u.tones); o.psd = mixer(G, noiseOnly, 1).psd; }
          return onCurve(o, smooth(P));
        }
        const ls = sp.P1(S.dc), dev = Math.max(...tb.xs.map((v, m) => Math.abs(y[m] - (P(S.dc) + ls * (v - S.dc)))));
        if (dev > DRIVE_TOL * sc) {
          notes.push(d.el.name + '\u2019s drive ' + (W.many ? 'has tones of more than ' + CLOCKS_MOST + ' frequencies that share no period' : 'has tones that could not be told apart as products of the frequencies it is made of') + ', and its light does not follow it in a straight line: not worked out');
          return refusedSig('W', W.many ? 'a drive of more than ' + CLOCKS_MOST + ' frequencies that share no period' : 'a drive whose tones could not be told apart');
        }
        out.dc = P(S.dc);
        for (const t of S.tones) addTone(out.tones, t.f, ls * t.re, ls * t.im);
        for (let i = 0; i < NF; i++) out.psd[i] = ls * ls * S.psd[i];
        return tidy(out);
      }
      // noise large enough for the curve to bend under it, with tones: the light through one cycle averaged over the noise
      if (sd > 0 && sp.curv * sd * sd / 2 > DRIVE_TOL * sc) {
        notes.push('The noise on ' + d.el.name + '\u2019s drive moves the light along a curve: worked out for Gaussian noise, the part of the light\u2019s noise not in step with the drive\u2019s taken with the drive noise\u2019s spectrum');
        return onCurve(noisyWave(Float64Array.from(C.v), C.f0, S, sd, x => gaussMoments(P, x, sd, 240), 'W'), x => gaussMoments(P, x, sd, 240).mean);
      }
      // the light through one cycle, and its harmonics; the noise moved by the slope as it is through the cycle
      const w = Array.from(C.v, P), g = Array.from(C.v, sp.P1), sl = zero('W');
      out.dc = w.reduce((a, b) => a + b, 0) / CYCLE;
      sl.dc = g.reduce((a, b) => a + b, 0) / CYCLE;
      for (let n = 1; n <= Math.min(NH, CYCLE / 2 - 1); n++) {
        let re = 0, im2 = 0, gr = 0, gi = 0;
        for (let m = 0; m < CYCLE; m++) { const a = 2 * Math.PI * n * m / CYCLE, ca = Math.cos(a), sa = Math.sin(a); re += w[m] * ca; im2 += w[m] * sa; gr += g[m] * ca; gi += g[m] * sa; }
        addTone(out.tones, n * C.f0, 2 * re / CYCLE, -2 * im2 / CYCLE);
        addTone(sl.tones, n * C.f0, 2 * gr / CYCLE, -2 * gi / CYCLE);
      }
      if (sd > 0) out.psd = mixer(sl, noiseOnly, 1).psd;
      return onCurve(tidy(out), P);
    }));
  }
  // several at once: together where they change each other's light
  const pend = () => FL.want.size > 0 || readLate.size > 0;
  const puts = vars.length > 1 && !vars.includes(null) && !pend() ? drivesTogether(vars, per, rows, ref, L => at(() => {
    const set = new Map(L.map(([i, v]) => [vars[i].d, v]));
    for (const d of analog) setTo(d, set.has(d) ? set.get(d) : d.S.dc);
    for (const d of chops) if (set.has(d) && !set.get(d)) applyDrive(d.el, 0);
  }), pend) : null;
  if (puts && puts.lost) lost = true;
  const R = new Map();
  // (readings of the field still being worked out: those detectors' light is too, and is asked for)
  if (FL.want.size || readLate.size) {
    const ids = new Set([...FL.want.values()].map(w => w.id).concat([...readLate]));
    if (FL.want.size) askLevels();
    dets.forEach(D => R.set(detKey(D), ids.has(D.el.id) ? pendingSig('W') : null));
  }
  // (the light through a drive is right to a sixteenth of what the levels' own check misses by, driveTable: a tone under that
  // is the table's and not the light's)
  const good = j => vars.reduce((a, q) => a + (q && q.miss ? q.miss[j] / 16 : 0), 0);
  dets.forEach((D, j) => {
    if (R.has(detKey(D)) && R.get(detKey(D))) return;
    const lightOf = i => {
      const no = per.find(q => q[i].refused);
      if (no) return no[i];
      if (!per.length) { const P = zero('W'); P.dc = ref[i]; return P; }
      return per.length === 1 ? per[0][i] : puts ? puts.late ? pendingSig('W') : puts.at(i) : pendingSig('W');
    };
    let P = lightOf(j);
    if (P.refused) { R.set(detKey(D), P); return; }
    P.unit = 'W';
    const least = good(j);
    if (least > 0 && P.tones.some(t => Math.hypot(t.re, t.im) <= least)) {
      // (what it goes between is of the light before they are left out, which reaches the levels' own ends)
      if (per.length === 1 && !spanOf(P)) { const R1 = sigRange(P); if (R1.sure) spanIs(P, lit(D.ch, D.el) ? Math.max(0, R1.lo) : R1.lo, R1.hi); }
      P = spanOn(P, Object.assign({}, P, { tones: P.tones.filter(t => Math.hypot(t.re, t.im) > least) }));
    }
    if (lit(D.ch, D.el) && !spanOf(P)) spanIs(P, 0, Infinity, false);
    if (beats && beats[j]) {
      const mine = cols.map((c, k) => [c, nD + k]).filter(([c]) => c.j === j && !c.mA);
      if (!mine.length) P.beat = beats[j];
      else {
        const Y = mine.map(([c, i]) => [c, lightOf(i)]), no = Y.find(([, y]) => y.refused);
        if (no) { R.set(detKey(D), no[1]); return; }
        P = beatsOn(P, Y);
        if (lit(D.ch, D.el) && !spanOf(P)) spanIs(P, 0, Infinity, false);         // (light, still: nothing at the least)
        P.beat = [];
      }
    }
    // (its photocurrent through time, where its light is of several colours)
    if (cur.includes(j)) {
      const i = dets.length + cur.indexOf(j), mine = cols.map((c, k) => [c, nD + k]).filter(([c]) => c.j === j && c.mA), Y = mine.map(([c, k]) => [c, lightOf(k)]);
      let I = lightOf(i);
      const no = [I, ...Y.map(q => q[1])].find(y => y.refused);
      if (no) { R.set(detKey(D), no); return; }
      I.unit = 'W';
      const least = good(i);
      if (least > 0) I = spanOn(I, Object.assign({}, I, { tones: I.tones.filter(t => Math.hypot(t.re, t.im) > least) }));
      if (lit(D.ch, D.el) && !spanOf(I)) spanIs(I, 0, Infinity, false);
      if (Y.length) { I = beatsOn(I, Y); if (lit(D.ch, D.el) && !spanOf(I)) spanIs(I, 0, Infinity, false); }
      P.I = I;
    }
    R.set(detKey(D), P);
  });
  return { P: R, notes: [...new Set(notes)], lost, dropped };
}
/* does this reading add up light, so that it is never under nothing (a QPD's X and Y, and a balanced pair, take one from another) */
const lit = (ch, el) => (!ch || ch === 'sum' || ch === 'all') && !el.balanced;
const moves = d => d.S.tones.length > 0 || elecNoiseRms(d.S, 0.01, 1e10) > 0;
const swingOf = S => (waveOf(S) ? Math.max(...(R => [R.hi - S.dc, S.dc - R.lo])(sigRange(S))) : S.tones.reduce((a, t) => a + Math.hypot(t.re, t.im), 0)) || 3 * elecNoiseRms(S, 0.01, 1e10);
/* the light P with its beat notes on it, each as its drives move it: Y [{ f, im }, the light plus that part of the note through
   time]. A note a(t) cos wt - b(t) sin wt, with a and b going round at g, is light at w + g and w - g */
function beatsOn(P, Y) {
  const out = zero('W'), base = new Map(P.tones.map(t => [t.f, t])), L = [];
  out.dc = P.dc; out.psd = P.psd;
  for (const t of P.tones) L.push([t.f, t.re, t.im]);
  const put = (f, re, im) => L.push(f < 0 ? [-f, re, -im] : [f, re, im]);
  for (const [c, y] of Y) {
    // (the part times e^{i w t}, or i e^{i w t}: a real part a is a cos wt, a quadrature b is -b sin wt)
    const add = (g, re, im) => (c.im ? put(c.f + g, -im, re) : put(c.f + g, re, im)), seen = new Set();
    add(0, y.dc - P.dc, 0);
    const tone = (f, re, im) => { if (re || im) { add(f, re / 2, im / 2); add(-f, re / 2, -im / 2); } };
    for (const t of y.tones) { const p = base.get(t.f); seen.add(t.f); tone(t.f, t.re - (p ? p.re : 0), t.im - (p ? p.im : 0)); }
    for (const t of P.tones) if (!seen.has(t.f)) tone(t.f, -t.re, -t.im);
  }
  const top = mostIn(L, q => Math.hypot(q[1], q[2]), P.dc);
  for (const [f, re, im] of L) if (Math.hypot(re, im) > 1e-8 * top) { if (f > 1e-6) addTone(out.tones, f, re, im); else out.dc += re; }
  // (each note as strong as the light at every moment, as a modulator's behind choppers is: the light is the drives' part times
  // the notes', and its ends are theirs together)
  const M = Object.assign(zero(''), { dc: 1 }), alike = P.dc > 0 && Y.every(([c, y]) => {
    const k = y.dc / P.dc, m = new Map(y.tones.map(t => [t.f, t]));
    addTone(M.tones, c.f, c.im ? 0 : k - 1, c.im ? k - 1 : 0);
    return y.tones.length === P.tones.length && P.tones.every(t => { const u = m.get(t.f); return u && Math.hypot(u.re - k * t.re, u.im - k * t.im) <= 1e-5 * P.dc; });
  });
  return alike && P.tones.length ? spanMade(tidy(out), [P, tidy(M)], true) : tidy(out);
}
/* a photodiode's output, from the light on it (mW, through time): a current for a bare
   diode, a voltage through the amplifier of a photodetector, with the beat notes the light
   carries, shot noise and the amplifier's own */
let curDrives = [];
/* the photocurrent (A) light P (mW, through time) makes with its beat notes B on it: the light's own (P.I, mA) where its colours
   have not all one responsivity, R (A/W) times the light where they have. up: light, nothing at the least */
function currentOf(P, R, B, up) {
  const L = P.I ? scaled(P.I, 1) : scaled(P, R);
  for (const t of B) { const a = P.I ? t.mA : R * t.amp, p = P.I ? t.phA : t.ph; addTone(L.tones, t.f, a * Math.cos(p), a * Math.sin(p)); }
  if (B.length && up) spanIs(L, 0, Infinity, false);
  return scaled(L, 1e-3, 'A');
}
function detOutput(el, P, note, ch) {
  if (el.mmw && !el.mmw.part) return el.mmw.rx === 'mixer' ? rfMixerOutput(el, P, note) : rfVideoOutput(el, P, note);
  if (ch) return qpdOutput(el, P, note, ch);
  const fibre = el.type === 'fcomp' || el.type === 'pic', diode = !!el.diode, PS = pdSignal(el);
  const rd = fibre ? null : detectorReading(el);
  const R = fibre ? pdResp(el) : rd.mw > 0 ? rd.mA / rd.mw : responsivity(el, benchNms()[0]);
  // (its light of one colour: the photocurrent is that many times it; of several: worked out beside it)
  const B = (P.beat || PS.tones).filter(t => !t.incoh), I = currentOf(P, R, B, lit('', el)), q = 1.602176634e-19;
  let n2 = 2 * q * (Math.max(0, I.dc) + (el.dark || 0) * 1e-9);
  if (isPair(el)) n2 = rd.noiseI ** 2 / (Math.PI / 2 * el.bandwidth);          // (all the light on both, and one amplifier's)
  else if (!diode) n2 += (el.gain > 0 ? 4 * KT / el.gain : 0) + ((el.ampNoise || 0) * 1e-12) ** 2;
  if (fibre && PS.noise && PS.Bn > 0) n2 += (PS.noise.parts.sigAse + PS.noise.parts.aseAse) / PS.Bn;   // the beat noise's density (pdSignal's parts are over the noise bandwidth)
  let S = throughPole(I, diode ? 1 : pdGain(el), el.bandwidth, diode ? 'A' : 'V', () => n2);
  if (!diode) S = clipSig(S, -pdLimit(el), pdLimit(el), 'Its output', note, true);
  if (PS.tones.some(t => t.incoh)) note('Beat notes between different lasers are left out: their phase wanders');
  return S;
}
/* a QPD's output ch, from the light its quarters add to for it (mW, through time: right less left, top less bottom, or
   the sum): each quarter's photocurrent through its own amplifier, the outputs added and taken from each other, with the
   beat notes on the quarters and all four quarters' noise (qpdReading) */
function qpdOutput(el, P, note, ch) {
  const Q = detectorReading(el).qpd, C = Q[ch], S0 = Q.sum;
  // (amps per mW of the light this output adds: its own where it has any, else the quarters' together)
  const R = C.mw ? C.mA / C.mw : S0.mw ? S0.mA / S0.mw : responsivity(el, benchNms()[0]);
  const I = currentOf(P, R, (P.beat || qpdTones(el, ch)).filter(t => !t.incoh), false), n2 = Q.noiseI ** 2 / (Math.PI / 2 * el.bandwidth);
  const S = clipSig(throughPole(I, el.gain, el.bandwidth, 'V', () => n2), -el.vmax, el.vmax, 'Its ' + (ch === 'sum' ? 'sum' : ch.toUpperCase()) + ' output', note, true);
  if (!Q.split && ch !== 'sum') note('Behind a cavity its light is read from the solved field, whose quarters are not taken apart: X and Y read nothing');
  return S;
}
/* ---------- receiving horns ----------
   A video detector (a square-law diode) puts out its responsivity (V/W) times the power its
   mode takes in, with its NEP as noise, through its video bandwidth. A mixer puts out the IF:
   each feed horn's carrier comes down to |f - f_LO|, at the power it delivers less the
   conversion loss, as a tone of sqrt(2 R P) volts across 50 ohm, with the phase of the field at
   the horn (so two paths to one horn beat as they should), conjugated for a carrier below the LO. The receiver's noise temperature
   and what it looks into set the noise, k (T_ant + T_rx) R, referred to its input. Signals in either sideband
   come down at the full conversion gain; the noise is a sideband's: an SSB mixer (the default) has T_rx quoted
   SSB, its image band terminated cold (its noise in T_rx), so k (T_ant + T_rx) R; a DSB mixer has T_rx quoted
   DSB and takes in the antenna's noise in both sidebands, each at the full gain, so 2 k (T_ant + T_rx) R. A feed horn
   that is an upconverter sends its IF input up, a carrier of v^2 / 50 less its conversion loss, and this mixer brings it down
   as it does any carrier: the IF out is the drive, sqrt(2) times it and scaled by the link, mixed with the difference of the
   two local oscillators. A carrier
   whose power the bench's drives move puts its square root on the IF (linearised about the
   mean). */
const R_IF = 50;
function rfVideoOutput(el, P, note) {
  const rf = el.mmw, L = scaled(P, 1e-3 * rf.rv, 'V'), n2 = (rf.rv * rf.nep * 1e-12) ** 2;
  const S = clipSig(throughPole(L, 1, rf.vbw * 1e6, 'V', () => n2), -el.vmax, el.vmax, 'Its output', note, true);
  return S;
}
function rfMixerOutput(el, P, note) {
  const rf = el.mmw, C = rfCoupling(el), gcl = Math.pow(10, -rf.cl / 10);
  let out = zero('V');
  const tone = (f, ph) => { const T = zero('V'); if (f > 0) addTone(T.tones, f, Math.cos(ph), Math.sin(ph)); else T.dc = Math.cos(ph); return T; };
  if (C) for (const ln of C.lines) {
    // a carrier below the LO comes down conjugated: cos((ω_LO − ω)t − φ), its phase turned round
    const src = getEl(ln.id), fif = Math.abs(ln.ghz - rf.lo) * 1e9, ph = ln.ghz < rf.lo ? -ln.ph : ln.ph;
    if (fif > 1e10) { note('The IF from ' + (src ? src.name : 'a horn') + ' would be ' + fmtHz(fif) + ', past the electronics\u2019 10 GHz: left out'); continue; }
    if (src && src.mmw && src.mmw.tx === 'up') {
      const d = curDrives.find(q => q.el.id === ln.id && q.port === 'if');
      if (!d || !d.S) { note((src.name) + ' is an upconverter with nothing on its IF input: no carrier'); continue; }
      // from the IF in to the IF out: what arrives against what the horn sends as the bench is traced (its nominal power
      // times what its drive makes of it) gives the link's power gain
      const G = ln.mw / Math.pow(10, src.mmw.dbm / 10) * src.power / sourceMw(src) * Math.pow(10, -src.mmw.cl / 10) * gcl;
      // (v into 50 ohm is a carrier of v^2 / 50, whose amplitude there is sqrt(2) v: a steady level and a tone alike)
      out = sum(out, mixer(scaled(d.S, Math.sqrt(2 * G), 'V'), tone(fif, ph), 1), 1, 1);
      continue;
    }
    const Vp = Math.sqrt(2 * R_IF * ln.mw * 1e-3 * gcl), A = zero('V');
    A.dc = Vp;
    if (P && P.dc > 0) {                                   // the carrier's power moved by the bench's drives: its square root, about the mean
      for (const t of P.tones) addTone(A.tones, t.f, Vp * t.re / (2 * P.dc), Vp * t.im / (2 * P.dc));
      for (let i = 0; i < NF; i++) A.psd[i] = Vp * Vp * P.psd[i] / (4 * P.dc * P.dc);
      const sw = P.tones.reduce((a, t) => a + Math.hypot(t.re, t.im), 0);
      if (sw > 0.3 * P.dc) note('The carrier\u2019s power swings by more than 30%: the IF follows its square root, taken as a straight line about the mean');
    }
    out = sum(out, mixer(A, tone(fif, ph), 1), 1, 1);
  }
  const n2 = (rf.sideband === 'dsb' ? 2 : 1) * KT / 295 * (rf.tant + rf.trx) * R_IF * gcl;   // both sidebands' noise for a DSB mixer
  return through(out, pole(1, rf.ifbw * 1e6), 'V', () => n2);
}
/* the chopper's reference output: 0 to 5 V, rising as it opens */
const chopRef = el => chopWave(el, 5);
const elecHitChopper = (el, lx, ly, tol) => Math.abs(lx) <= 2.5 + tol && ly >= -(el.length / 2 + CHOP_HUB) - tol && ly <= el.length / 2 + tol;
const elecChopSurfaces = el => el._closed ? [makeSurf(el, 0, 0, 0, 0, [], el.length / 2, { kind: 'absorb' })] : [];
function elecChopperReadout(el) {
  return [[['Open', (+el.duty.toPrecision(3)) + '% of each ' + fmtSec(el.f > 0 ? 1 / el.f : Infinity) + ' cycle'], ['Reference', '0 to 5 V at ' + fmtHz(el.f)]],
    'Light through it is chopped: a photodiode behind it reads the light when open, and nothing from it when shut.'];
}
/* the electrical rows added to an optical part's readout */
function elecMoreReadout(el, parts) {
  const X = elecExtra(el);
  if (!X.length) return parts;
  const base = portsOf(el).length - X.length, wires = (project.fibres || []).filter(F => F.wire);
  const rows = parts ? parts[0].slice() : [];
  X.forEach((P, k) => {
    const p = pkey(el.id, base + k), F = wires.filter(G => pkey(...G.a) === p || pkey(...G.b) === p);
    if (!F.length) return;
    const ends = F.map(G => { const o = pkey(...G.a) === p ? G.b : G.a, E = getEl(o[0]); return E ? E.name + ' ' + portName(E, o[1]) : '?'; });
    rows.push([{ out: 'Out port', x: 'X out port', y: 'Y out port', sum: 'Sum out port', mod: 'Mod in port', fm: 'FM in port', rf: 'RF in port', ref: 'Ref out port', drive: 'Drive in port', if: 'IF in port', IF: 'IF out port' }[P.name] || P.name, (P.elec === 'out' ? '→ ' : '← ') + ends.join(', ')]);
    if (P.elec === 'out' && isDet(el)) rows.push(...describe(solve().out.get(p) || zero()));
  });
  for (const w of solve().warn.get(el.id) || []) if (!w.startsWith(APART)) rows.push(['Note', w]);
  return [rows, parts ? parts[1] : ''];
}
function makeOptic(kind, x, y) {
  if (kind === 'chopper') return normElement({ type: 'chopper', name: nextName('Chopper'), x, y, angle: 0, length: 20 });
  return null;
}
// from: a filter's input, for what it does to each tone
function describe(S, from) {
  if (S.apart) return [];                                      // (said at the top of the panel)
  if (S.pending) return [['Being worked out', 'At each level of its drive, in the background']];
  if (S.refused && S.cause) return [['Not worked out', S.cause[0].toUpperCase() + S.cause.slice(1) + ': see the notes']];
  if (S.refused) return [['Not worked out', 'Clipped past what can be followed (' + S.refused + '): see the notes']];
  const u = S.unit, rows = [];
  rows.push(['DC', elecFmtSig(S.dc, u)]);
  const big = S.tones.slice().sort((a, b) => Math.hypot(b.re, b.im) - Math.hypot(a.re, a.im)).slice(0, 5).sort((a, b) => a.f - b.f);
  for (const t of big) {
    const A = Math.hypot(t.re, t.im), hz = fmtHzApart(t.f, big.map(q => q.f));
    // a figure a row: its peak, its rms and its phase
    rows.push([hz + ', peak', elecFmtSig(A, u)], [hz + ', rms', elecFmtSig(A / Math.SQRT2, u)], [hz + ', phase', (+(Math.atan2(t.im, t.re) * 180 / Math.PI).toFixed(1)) + '°']);
    const q = from && !from.refused && from.tones.find(o => Math.abs(o.f - t.f) <= 1e-9 * t.f), h = q && Math.hypot(q.re, q.im) > 0 ? cdiv([t.re, t.im], [q.re, q.im]) : null;
    if (h) rows.push([hz + ', gain from its input', (+Math.hypot(h[0], h[1]).toPrecision(4)) + ' (' + (+(20 * Math.log10(Math.hypot(h[0], h[1]))).toFixed(2) || 0) + ' dB)'],
      [hz + ', phase from its input', (+(Math.atan2(h[1], h[0]) * 180 / Math.PI).toFixed(1) || 0) + '°']);
  }
  if (S.tones.length > 5) rows.push(['', (S.tones.length - 5) + ' more tones']);
  let pk = 0, fpk = 0; for (let i = 0; i < NF; i++) if (S.psd[i] > pk) { pk = S.psd[i]; fpk = FG[i]; }
  if (pk > 0) rows.push(['Noise density at 1 kHz', elecFmtSig(Math.sqrt(elecPsdAt(S, 1000)), u) + '/√Hz'], ['Noise, 1 Hz to 1 GHz', elecFmtSig(elecNoiseRms(S, 1, 1e9), u) + ' rms']);
  return rows;
}
function elecReadout(el) {
  const K = ELEC_KINDS[el.kind], R = solve(), rows = [];
  K.outs.forEach((name, j) => {
    const S = signalOf(el, j);
    if (!S || S.apart || el.kind === 'scope' || el.kind === 'spec' || el.kind === 'lockin') return;
    rows.push([K.outs.length > 1 ? 'Output ' + name : 'Output', '']);
    rows.push(...describe(S, ELEC_FILTER[el.kind] ? inputOf(el, 0) : null));
  });
  if (el.kind === 'lockin') {
    const L = R.lock.get(el.id), u = L && L.unit || 'V';
    if (L && L.ok) {
      rows.push(['Reference', fmtHz(L.fref) + (L.h > 1 ? ', detecting its harmonic ' + L.h + ' at ' + fmtHz(L.fd) : '')],
        ['X', elecFmtSig(L.X, u) + ' rms'], ['Y', elecFmtSig(L.Y, u) + ' rms'], ['R', elecFmtSig(L.R, u) + ' rms'], ['θ', (+L.theta.toFixed(2)) + '°'],
        ['Noise on X, Y', elecFmtSig(L.sigma, u) + ' rms'], ['Noise bandwidth', (+L.enbw.toPrecision(3)) + ' Hz'], ...(L.sigma > 0 ? [['R over the noise', String(+(L.R / L.sigma).toPrecision(3))]] : []),
        ['Settles to 99% in', fmtSec(L.settle)]);
      if (L.ripple > 1e-3 * Math.max(L.R, 1e-30)) rows.push(['Ripple', elecFmtSig(L.ripple, u) + ' left on X by the filter (lengthen the time constant or steepen the slope)']);
    }
    if (el.sens > 0) rows.push(['Outputs', LOCKIN_OUT_FS + ' V at ' + elecFmtSig(el.sens, u) + ' (its sensitivity)' + (L && L.outOver ? ': past it, overloaded' : '')]);
    if (L && L.inOver) rows.push(['Input', 'Overloaded: its peak ' + elecFmtSig(L.peak, u) + (LOCKIN_I[el.input] ? ' (' + elecFmtSig(L.peak * LOCKIN_I[el.input].G, 'V') + ' after its current stage)' : '') + ' is past its full scale']);
  }
  if (el.kind === 'spec') {
    const A = specSignal(el);
    if (A.S) rows.push(['Attenuator', A.atten + ' dB' + (el.atten === 'auto' ? ' (auto)' : '')], ['Its noise floor', elecFmtSig(Math.sqrt(SPEC_DANL * Math.pow(10, A.atten / 10)), 'V') + '/√Hz'],
      ...(A.over ? [['Input', 'Overloaded: its mixer is driven past its rating (raise the attenuation)']] : []));
  }
  if (el.kind === 'daq') {
    const D = R.lock.get(el.id);
    if (D) {
      rows.unshift(['Sample rate', (+D.fs.toPrecision(4)) + ' S/s'], ['Reads up to', fmtHz(D.fs / 2)], ['Bits', String(D.bits)],
        ['One step', elecFmtSig(D.lsb, 'V')], ['Quantisation noise', elecFmtSig(D.qn, 'V') + ' rms']);
      if (D.folded.length) rows.splice(5, 0, ['Aliases', D.folded.slice(0, 4).map(q => fmtHz(q.f) + ' \u2192 ' + fmtHz(q.fa)).join(', ') + (D.folded.length > 4 ? ', \u2026' : '')]);
    }
  }
  if (el.kind === 'servo') rows.push(...servoRows(el));
  for (const w of R.warn.get(el.id) || []) if (!w.startsWith(APART) && !rows.some(r => (r[0] === 'Note' || r[0] === 'Loop') && r[1] === w)) rows.push(['Note', w]);
  const what = el.kind === 'servo' ? (!loopOf(el) || loopOf(el).refused ? '' : 'The loop solved in time from its start (its offset), then about where it ends: the error and the output are their means ' + (loopOf(el).cycle ? 'over ' + (loopOf(el).cycle.own ? 'whole swings of the loop' : 'the cycle of the bench\u2019s other drives, ' + fmtSec(loopOf(el).cycle.P)) + ', and how far they swing in it' : 'over the run\u2019s last tenth') + '; the margins and the noise are from the loop gain there.')
    : el.kind === 'daq' ? 'The signal as it reads it: tones moved to their aliases below half the sample rate, the noise and quantisation folded into that band. Its output carries it on.'
    : el.kind === 'comp' ? 'Its output switches between its two levels as its input crosses the threshold.'
    : el.kind === 'custom' ? (rows.length ? 'Its function applied to the signal: DC, the tones it makes of the input’s (its harmonics too), and the noise by its slope, or averaged over the noise where the noise is large.' : '')
    : el.kind === 'lockin' ? 'X and Y are rms, as a bench lock-in reads them: a sine of amplitude A in phase gives X = A/√2. Its outputs carry X and Y on.'
    : el.kind === 'scope' || el.kind === 'spec' ? 'What reaches its inputs. The figures are of the settled waveform, whichever view the bench is in.'
    : 'Steady state: DC, the strongest tones (amplitude and phase of a cosine), and the noise density.';
  // (a servo's figures of a moment before, while its loop is solved again: every one of them marked late, third in its row, as
  // the readouts mark the rest; what says so, and the notes, are of now)
  const L = el.kind === 'servo' ? loopOf(el) : null;
  return [L && L.old ? rows.map(r => (r[0] === 'Loop' || r[0] === 'Note' ? r : [r[0], r[1], true])) : rows, what];
}

/* a servo's loop, as its readout gives it (loop.js) */
const sgn4 = v => String(+v.toPrecision(4));
const fmtQty = (v, u) => u === 'V' ? elecFmtSig(v, 'V') : u === 'Hz' ? (v < 0 ? '\u2212' : '') + fmtHz(Math.abs(v)) : sgn4(v) + ' ' + u;
const intPsd = p => { let a = 0; for (let i = 1; i < NF; i++) a += 0.5 * (p[i] + p[i - 1]) * (FG[i] - FG[i - 1]); return Math.sqrt(Math.max(0, a)); };
/* whether the loop holds its cavity: the laser, where the loop ends, against the cavity's strongest resonance, held when it is
   within a linewidth of it (a lock to a line's side stands about half of one off) and the loop holds it there (loop.js holdOf).
   Round no cavity there is no lock to tell of, only a loop that holds nothing */
const cavOff = c => (Math.abs(c.off) <= c.linewidth ? '' : 'cavity off by ' + fmtHz(Math.abs(c.off)));
function lockRows(el, L) {
  const C = el.lock === 'off' ? [] : L.cavs || [];
  const H = L.hold && !L.hold.ok ? L.hold : null;
  if (!C.length) return H ? [['Lock', H.ok === null ? 'Not known: ' + H.why : 'Not held: ' + H.why]] : [];
  return C.map(c => { const off = cavOff(c); return ['Lock' + (C.length > 1 ? ', ' + c.name : ''), !off && !H ? 'Locked' : !off && H.ok === null ? 'Not known: ' + H.why : 'Not locked: ' + [off, H && !(off && H.kind === 'moving') ? H.why : ''].filter(Boolean).join('; ')]; });
}
// (a mean that is nothing beside what it swings by: 0, not the run's rounding)
const near0 = (v, [a, b]) => (Math.abs(v) < 1e-5 * (b - a) ? 0 : v);
/* the same in one line, for the top of a servo's panel ('' for one round no loop through the light): what its solved run came
   to, by the judgement the Lock row gives (loop.js holdOf), in a few words; with its Loop on Open, that; and while the run is
   worked out, that, for the last answer may be of a loop that held and this one not */
const NOT_HELD = { none: 'no error signal', rail: 'at the end of its range', limit: 'its integrator is at its limit', gain: 'its gains are all 0', noise: 'its error signal is below its noise', weak: 'its loop gain is under 1', moving: 'still moving at the end of its run', swing: 'its error is as large as its setpoint', slip: 'it slips, past the turn of its error signal' };
export function servoSays(el) {
  const Sys = loopSystem();
  if (!Sys || !Sys.servos.includes(el)) return '';
  if (el.lock === 'off') return 'Open: its output stands at its offset';
  const L = loopOf(el);
  if (!L || L.old) return 'The loop is being solved\u2026';
  if (L.refused) return 'Not solved: the notes in its Readout say why';
  if (L.osc) return 'Oscillating at ' + fmtHz(L.osc.f) + ', ' + elecFmtSig(L.osc.amp, 'V') + ' either way on its output';
  if (L.ring) return 'Still settling: rings at ' + fmtHz(+L.ring.f.toPrecision(2)) + ', dying away. A longer run shows where it ends';
  const off = (L.cavs || []).map(cavOff).find(Boolean), c = L.cycle;
  if (L.hold && L.hold.ok === null) return 'Not worked out to its end: the notes in its Readout say why';
  if (L.hold && L.hold.kind === 'unstable') return 'Not stable: ' + tipsSaid(L.hold);
  if (L.hold && !L.hold.ok) return 'Not holding: ' + (NOT_HELD[L.hold.kind] || L.hold.why) + (L.hold.share ? ' for ' + shareSaid(L.hold.share) + ' of the cycle' : '');
  if (off) return 'Not holding: ' + off;
  // (in two figures; with the bench's other drives moving it, its error goes to and fro)
  const V = v => elecFmtSig(+v.toPrecision(2), 'V').replace('-', '\u2212'), none = 1e-9 * L.slope * (el.vmax - el.vmin), [a, b] = c ? c.e.map(v => near0(v, c.e)) : Array(2).fill(Math.abs(L.e) < none ? 0 : L.e);      // (none: the run's rounding)
  return 'Holding: error ' + (V(a) === V(b) ? V(a) : V(-a) === V(b) ? '\u00b1' + V(b) : V(a) + ' to ' + V(b));
}
function servoRows(el) {
  const L = loopOf(el);
  if (!L) return [['Loop', loopSystem() ? 'Working out the loop\u2026' : 'Not in a loop through the light: wire its output to a drive (a laser\u2019s fm or mod, a mirror\u2019s piezo or turn) and its input back from a photodiode that sees it']];
  if (L.refused) return [['Loop', 'Not solved: see the notes']];
  // (always there, so the rows below keep their place as a sweep plays)
  // (its margins with its Loop on Open are what it would have)
  const shut = el.lock === 'off' ? ', if closed' : '';
  const rows = [['Loop', L.old ? 'Updating: figures of a moment ago' : shut ? 'Open: its output stands at its offset' : 'Solved in time'], ...lockRows(el, L), ...['e', 'u'].flatMap(k => { const n = k === 'e' ? 'Error' : 'Output', c = L.cycle; return c ? [[n + ', its mean', elecFmtSig(near0(L[k], c[k]), 'V')], [n + ', swings', elecFmtSig(c[k][0], 'V') + ' to ' + elecFmtSig(c[k][1], 'V')]] : [[n + ' at the end', elecFmtSig(L[k], 'V')]]; })];
  for (const a of L.acts || []) rows.push([a.name + ', ' + a.port, fmtQty(a.xEnd * a.k, a.unit) + ' (its ' + a.what + ' from rest)']);
  if (L.fu > 0) rows.push(['Unity gain at' + shut, fmtHz(L.fu)], ['Phase margin' + shut, L.pm === null ? '\u2013' : (+L.pm.toFixed(1)) + '\u00b0']);
  if (L.f180 > 0) rows.push(['Phase \u2212180\u00b0 at' + shut, fmtHz(L.f180)], ['Gain margin' + shut, L.gm > 0 ? (+(20 * Math.log10(L.gm)).toFixed(1)) + ' dB' : '\u2013']);
  if (L.ring) rows.push(['Rings', 'at ' + fmtHz(L.ring.f) + ', dying away: ' + elecFmtSig(L.ring.amp, 'V') + ' either way on its output at the end, half of that after ' + fmtSec(L.ring.half)]);
  if (L.osc) rows.push(['Oscillates', 'at ' + fmtHz(L.osc.f) + ', ' + elecFmtSig(L.osc.amp, 'V') + ' either way on its output']);
  if (L.psdE && L.psdE.some(p => p > 0)) {
    rows.push(['Error, its noise', elecFmtSig(intPsd(L.psdE), 'V') + ' rms']);
    for (const a of L.acts || []) if (a.psd && a.psd.some(p => p > 0)) rows.push([a.name + ', its ' + a.what + '\u2019s noise', fmtQty(intPsd(a.psd) * a.k, a.unit) + ' rms']);
  }
  if (L.N) rows.push(['Solved over', fmtSec(L.N * L.dt) + ', in steps of ' + fmtSec(L.dt) + ', from ' + L.evals + ' traces of the bench (' + fmtSec(L.ms / 1000) + ')']);
  for (const n of L.notes || []) rows.push(['Note', n]);
  return rows;
}

/* what the loop's solve (engines/loop.js) works with: the blocks' own signal arithmetic, and the light's */
export const ELEC_IN = { zero, through, mixer, sum, pole, ELEC_FILTER, addTone, tidy, sideTone, FG, NF, KT, lockin, lockinSine, biasTee, comparator,
  customDcSignal, customDcValue, daq, applyDrive, withOptics, readDet, readMa, levelCavs, detOutput, detKey, lateIx, isOff: el => !!(el.off && netSwitched(el)),
  commonF0, chopKept, noiseRms: elecNoiseRms, quickPlan: D => fastPlan(D, lightTime()),
  servoH, clipSig, refusedSig, drv, restKey, restSaid, meanMw, loopKey: loopKeyNow, exactTones, fmk, piezoK: el => num(el.piezoK, 20), modk, LOCKIN_I, LOCKIN_AC_FC, LOCKIN_OUT_FS, partner };
export const ELEC = {
  lasersMost,
  KINDS: ELEC_KINDS,
  YELLOW: ELEC_YELLOW,
  norm: elecNorm,
  make: elecMake,
  hit: elecHit,
  halfSize: elecHalfSize,
  fit: el => elecFit(el),
  linkKind: elecLinkKind,
  dirOf: elecDirOf,
  orient: elecOrient,
  readout: elecReadout,
  extra: elecExtra,
  normExtra: elecNormExtra,
  normChopper: elecNormChopper,
  detSignal: elecDetSignal, detLight,
  detSignalFull: elecDetSignalFull,
  fmtSig: elecFmtSig, fmtHz,
  noiseRms: elecNoiseRms,
  psdAt: elecPsdAt,
  hitChopper: elecHitChopper,
  chopSurfaces: elecChopSurfaces,
  chopperReadout: elecChopperReadout,
  moreReadout: elecMoreReadout,
  ports: portList,
  driveOn, driveKey, quickDue, quickFrom, quickHolds, steerPose, retardNow, drivesMoving, driveGroups, driveAll, drivesOf, driveLevel, driveRates, driveShape,
  names: elecNames,
  label: el => ELEC_KINDS[el.kind] ? ELEC_KINDS[el.kind].label : 'Electronics',
};
