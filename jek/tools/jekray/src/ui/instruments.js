import { clamp } from '../../../shared/core/limits.js';
import { fmtHz, fmtHzApart, fmtMw, fmtTime } from '../core/format.js';
import { inkA, niceStep } from './render.js';
import { loadGen } from '../engines/trace.js';
import { ELEC, loopReading, pdRun, scopeBand, SLOW_HZ } from '../engines/elec.js';
import { osaLines, osaPeak, osaSpan, osaTrace, pdInstSignal, pdSignalAll } from '../engines/detector.js';
import { helpLine, bindSync, fid, panel, param, setFid, vs } from './panel.js';
import { h } from '../../../shared/ui/dom.js';
import { CLOCK, clockT, viewTime } from '../state/clock.js';
import { clockIdle, playing, renderedPeriod } from './sweeps.js';
import { LIGHT_NAMES, getEl, lightMode } from '../state/elements.js';
import { axisFont, drawAxes, plotArea, plotCsv, plotSaveRow } from './plots.js';
import { deg } from '../core/maths.js';
import { commonF0, drawFactors, leastIn, mostIn, recipeIs, recipeOf, sigEnvelope, sigFreq, sigRange, spanIs, spanOf } from '../core/waveform.js';
import { waveAt } from '../core/wave-at.js';

/* ==========================================================================
   Instruments: one oscilloscope and one spectrum analyser view, drawn the same wherever a
   signal is looked at (the electronics' scope and analyser, a photodetector's own Signal
   section). A signal is a DC level, tones (each a frequency and complex amplitude c, the
   signal Re(c e^{i 2 pi f t}); a tone marked incoh, two lasers beating, has no steady phase)
   and a noise density on ELEC's frequency grid, in volts or amps. The scope is given it through its bandwidth (scopeBand).
   The scope goes with the bench's view (viewOf): Normal in the steady state, Roll at the bench's own moment while it
   moves; or stays on either. Normal rebuilds the steady-state waveform from the tones over the time span, a
   tone too fast for the span filling a band as on a real scope, with +-1 sigma of noise round
   it; Roll draws the level over the last span of the bench's clock, the tones at each moment, flat
   with the same bands when nothing changes; while sweeps play, the reading step by step against
   the sweeps' own clock (sweepRoll). Time: auto (three periods of the slowest
   tone) or a span; each channel's vertical scale auto or volts a division and an offset (the
   level at the centre line), on eight divisions. The analyser: each tone at its rms level
   over the noise in the resolution bandwidth, in dB of a volt (or an amp), on a log or linear
   frequency axis, both axes auto or set.
   ========================================================================== */
export const INST = (() => {
  const fmtSig = (v, u) => ELEC.fmtSig(v, u);
  const CH = ['#db3550', '#0092b2', '#d98a1c'];   // Jek red, Jek blue; a math trace in orange
  const DIV_X = 10, DIV_Y = 8;
  /* Roll runs on the bench's clock (state/clock.js), in real time while no sweep plays: the signal each channel had, recorded
     at every redraw while a Roll view is showing ([from, signal, to]), each sample drawn from the one of its own moment, so a
     1 kHz wave rolls past as it would on a bench scope, and one a sweep makes larger is seen growing */
  const hist = new Map();
  let histGen = '';
  const alike = (A, B) => A === B || A.dc === B.dc && A.tones.length === B.tones.length && A.tones.every((t, i) => { const q = B.tones[i]; return t.f === q.f && t.re === q.re && t.im === q.im; });
  function record(key, S, t, late = false) {          // (late: of a servo's loop still being worked out, engines/elec.js wireLate)
    const gen = loadGen + '|' + CLOCK.rate + '|' + (viewTime() === null);
    if (histGen !== gen) { hist.clear(); histGen = gen; }   // a bench loaded, or its clock another: its scopes start afresh
    let H = hist.get(key);
    if (!H) hist.set(key, H = []);
    if (H.length && t < H[H.length - 1][2]) {
      // (a field rendered ahead goes round and round its cycle: what went before is a cycle earlier. The clock put back any other way: afresh)
      const P = renderedPeriod();
      if (P > 0 && t + P >= H[H.length - 1][2] - 1e-9 * P) for (const r of H) { r[0] -= P; r[2] -= P; } else H.length = 0;
    }
    if (H.length && H[H.length - 1][3] === late && alike(H[H.length - 1][1], S)) { H[H.length - 1][2] = t; return; }       // unchanged: the last entry lasts longer
    // (its waveform alone, without its noise)
    const q = spanOf(S), W = recipeIs({ dc: S.dc, tones: S.tones, unit: S.unit }, recipeOf(S));
    H.push([t, q ? spanIs(W, q.lo, q.hi, q.met) : W, t, late]);
    while (H.length > 6000 || (H.length && H[0][2] < t - 3600)) H.shift();
  }
  // what was recorded of a channel at time t: the last at or before it (the first, before any)
  function entryThen(H, t) {
    if (!H || !H.length) return null;
    let lo = 0, hi = H.length - 1;
    if (t < H[0][0]) return H[0];
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (H[m][0] <= t) lo = m; else hi = m - 1; }
    return H[lo];
  }
  /* what is drawn of a servo's loop not solved yet: as dim as the page's other late figures (style.css .rt-late), and said on the axis */
  const DIM = 0.45, LATE_SAID = '; dim: loop being worked out';
  /* the views in Roll, redrawn every frame while they are on the page */
  const rolling = new Map();
  let rollRaf = 0;
  function rollTick() {
    rollRaf = -1;                                   // drawing: the views asking again are already in hand
    for (const [cv, fn] of [...rolling]) { if (!cv.isConnected) { rolling.delete(cv); continue; } fn(); }
    rollRaf = rolling.size ? requestAnimationFrame(rollTick) : 0;
  }
  /* ---------- Roll while sweeps play: the reading against the sweeps' own time ----------
     A sweep moves over seconds and a beat over nanoseconds: a Roll view three beat periods wide, in real time, shows
     nothing of the sweep (and with the level flat across it, nothing at all moved). So while any sweep plays, Roll is
     drawn on the sweeps' clock (simulated seconds: every sweep's value is its waveform at that
     time, at its own rate, so it is one axis for however many play together). At each step shown the channel's level
     and each tone's swing are recorded at the step's clock time, which is the time the step stands for, not when the
     page got round to drawing it. Drawn over the last span of that clock (auto: one cycle of the slowest sweep
     playing): the level as the trace, each of the strongest tones' amplitude as a line of its own, named by its frequency. */
  const swHist = new Map();
  let swGen = -1;
  const TONE_COLS = ['#e8a23a', '#7a5cd6', '#2f9e6b', '#8a8f98'];
  function sweepSpan() {
    let f = Infinity;
    for (const p of playing.values()) { const el = getEl(p.id), sw = el && el.sweeps && el.sweeps[p.path]; if (sw && sw.freq > 0) f = Math.min(f, sw.freq); }
    return isFinite(f) ? 1 / f : 4;
  }
  function sweepRecord(key, S, late) {
    if (swGen !== loadGen) { swHist.clear(); swGen = loadGen; }
    let H = swHist.get(key);
    if (!H) swHist.set(key, H = []);
    const T = clockT, last = H[H.length - 1];
    if (last && T < last.T - 1e-9) H.length = 0;                 // the clock put back (the sweeps started again): afresh
    const tones = S.tones.filter(q => q.f > 0).map(q => [q.f, Math.hypot(q.re, q.im)]);
    const row = { T, dc: S.dc, tones, late: !!late };
    // (a row a step: the clock runs on between steps, the reading does not, and a reading as it was is the step still on show)
    const same = last && H.length && last.dc === row.dc && last.tones.length === tones.length && tones.every((q, i) => q[0] === last.tones[i][0] && q[1] === last.tones[i][1]);
    if (same) { last.late = last.late && row.late; return H; }
    if (H.length && Math.abs(H[H.length - 1].T - T) < 1e-9) H[H.length - 1] = row; else H.push(row);
    while (H.length > 4000) H.shift();
    return H;
  }
  function sweepRoll(cv, c, w, hgt, chans, st, title) {
    const span = st.span > 0 ? st.span : sweepSpan(), t1 = clockT, t0 = t1 - span;
    const tr = chans.map(q => {
      if (!q.S) return null;
      // (with the last row before the span, for the level at its left edge)
      // (not when a row stands on the edge itself: the two would share a time)
      const all = sweepRecord(q.key, q.S, q.late), i0 = all.findIndex(r => r.T >= t0 - 1e-9), onEdge = i0 >= 0 && all[i0].T - t0 <= 1e-9;
      const H = i0 < 0 ? all.slice(-1) : all.slice(Math.max(0, onEdge ? i0 : i0 - 1));
      // the tones drawn: the strongest four of the reading now, each by its frequency through the rows
      const top = q.S.tones.filter(x => x.f > 0).map(x => [x.f, Math.hypot(x.re, x.im)]).sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0]).sort((a, b) => a - b);
      const rows = H.map(r => [Math.max(0, r.T - t0), r.dc, ...top.map(f => { const m = r.tones.find(x => Math.abs(x[0] - f) <= 1e-9 * f); return m ? m[1] : 0; })]);
      return { rows, late: H.map(r => r.late), top, unit: q.S.unit === 'A' ? 'A' : 'V' };
    });
    const fi = tr.findIndex(Boolean), u0 = fi >= 0 ? tr[fi].unit : 'V';
    let lo = Infinity, hi = -Infinity;
    for (const T of tr) if (T) for (const r of T.rows) for (let k = 1; k < r.length; k++) { if (r[k] < lo) lo = r[k]; if (r[k] > hi) hi = r[k]; }
    if (!(hi >= lo)) { lo = 0; hi = 1; }
    const pad = Math.max(0.08 * (hi - lo), 0.05 * Math.max(Math.abs(lo), Math.abs(hi)), 1e-12);
    lo -= pad; hi += pad;
    const sy = { kind: 'plain', title: u0, fmt: v => fmtSig(v, u0) }, dim = tr.some(T => T && T.late.includes(true)), sx = { kind: 's', title: 'sweep time, last ' + fmtTime(span) + (dim ? LATE_SAID : '') };
    cv._late = dim ? 'part' : '';
    const A = plotArea(c, w, hgt, [lo, hi], sy), X = t => A.l + t / span * A.w, Y = v => A.t + A.h - (v - lo) / (hi - lo) * A.h;
    c.strokeStyle = inkA(0.07); c.lineWidth = 1; c.beginPath();
    for (let i = 1; i < DIV_X; i++) { const x = Math.round(A.l + A.w * i / DIV_X) + 0.5; c.moveTo(x, A.t); c.lineTo(x, A.t + A.h); }
    for (let i = 1; i < DIV_Y; i++) { const y = Math.round(A.t + A.h * i / DIV_Y) + 0.5; c.moveTo(A.l, y); c.lineTo(A.l + A.w, y); }
    c.stroke();
    c.save(); c.beginPath(); c.rect(A.l, A.t, A.w, A.h); c.clip();
    // each value held from its step to the next (the reading is the step's), a dot at each step
    const line = (rows, k, col, wide, dash, late) => {
      if (!rows.length) return;
      c.strokeStyle = col; c.fillStyle = col; c.lineWidth = wide; c.setLineDash(dash || []);
      const x = rows.map(r => X(Math.max(0, r[0]))).concat(X(span)), y = rows.map(r => Y(r[k]));
      for (let i = 0; i < rows.length;) {              // (each run of steps solved, or not solved yet, a line of its own)
        const m = late[i]; c.globalAlpha = m ? DIM : 1; c.beginPath(); c.moveTo(x[i], y[i ? i - 1 : 0]);
        for (; i < rows.length && late[i] === m; i++) { c.lineTo(x[i], y[i]); c.lineTo(x[i + 1], y[i]); }
        c.stroke();
      }
      c.setLineDash([]);
      if (rows.length <= 200) rows.forEach((r, i) => { c.globalAlpha = late[i] ? DIM : 1; c.beginPath(); c.arc(x[i], y[i], wide + 0.6, 0, 2 * Math.PI); c.fill(); });
      c.globalAlpha = 1;
    };
    const legend = [];
    tr.forEach((T, i) => {
      if (!T) return;
      T.top.forEach((f, j) => { line(T.rows, 2 + j, TONE_COLS[j % TONE_COLS.length], 1.2, [4, 3], T.late); legend.push([TONE_COLS[j % TONE_COLS.length], (chans.length > 1 ? chans[i].name + ' ' : '') + fmtHz(f) + ' amplitude']); });
      line(T.rows, 1, CH[i] || CH[0], 1.6, null, T.late);
      legend.unshift([CH[i] || CH[0], (chans.length > 1 ? chans[i].name + ' ' : '') + 'level']);
    });
    c.restore();
    drawAxes(c, A, [0, span], [lo, hi], sx, sy, { noGrid: true });
    // which line is which, along the top
    c.save(); c.font = axisFont(); c.textBaseline = 'top'; c.textAlign = 'left';
    let lx = A.l + 4, ly = A.t;
    for (const [col, text] of legend) { const tw = c.measureText(text).width; if (lx > A.l + 4 && lx + tw + 14 > A.l + A.w) { lx = A.l + 4; ly += 13; } c.fillStyle = col; c.fillRect(lx, ly + 5, 8, 2); c.fillText(text, lx + 11, ly + 1); lx += tw + 20; }
    c.restore();
    const F = fi >= 0 ? tr[fi] : null;
    plotCsv(cv, title + ' (sweep)', ['sweep_time_s', ...chans.flatMap((q, i) => tr[i] ? [q.name + '_level_' + tr[i].unit, ...tr[i].top.map(f => q.name + '_swing_at_' + f + '_Hz')] : [])],
      () => (F ? F.rows : []).map((r, k) => [r[0], ...tr.flatMap(T => T ? (T.rows[k] || T.rows[T.rows.length - 1] || []).slice(1) : [])]));
    for (const T of tr) if (T) T.sweep = true;
    return tr;
  }
  const autoSpan = S => { const f = S && S.tones.filter(t => !t.incoh && t.f > 0).map(t => t.f); return f && f.length ? 3 / leastIn(f, q => q) : 1e-3; };
  /* how a scope draws now: its mode ('normal' goes with the bench's view, 'hold' is Normal, whatever the bench does, 'roll'
     is Roll), its signals and the time span set. { roll, span, at: the moment on show, in the drives' own seconds, null
     in the steady state, seen: is there anything slow enough in them to see move }. With the bench: the settled waveform in
     the steady state, and while the bench moves the trace up to the moment it shows, if anything on any channel is seen to
     move. The time span set is used there if it can be watched, a second to a minute of ours; else a few cycles */
  const allOf = S => (Array.isArray(S) ? S : [S]).filter(Boolean);
  function viewOf(mode, S, span) {
    const L = allOf(S), at = viewTime(), tones = L.flatMap(q => q.tones.filter(t => !t.incoh && t.f > 0)), seen = tones.filter(t => t.f * CLOCK.rate <= SLOW_HZ * (1 + 1e-9));
    const roll = mode === 'roll' || mode !== 'hold' && at !== null && seen.length > 0, s = span / CLOCK.rate, see = at !== null && seen.length > 0;
    if (!roll || at === null) return { roll, at, seen: see, span: span > 0 ? span : roll && !tones.length ? 10 : autoSpan(L.find(q => q.tones.some(t => !t.incoh && t.f > 0)) || L[0]) };
    return { roll, at, seen: see, span: s >= 1 && s <= 60 ? span : Math.min(60, Math.max(CLOCK.slow ? 12 : 1, seen.length && !CLOCK.slow ? 3 / (leastIn(seen, t => t.f) * CLOCK.rate) : 10)) * CLOCK.rate };
  }
  /* a signal as a scope with samples dt apart draws it: at(t) → its level at t, and what the tones too fast to draw take it
     between there (null with none). Kept by the signal, for the views that ask at every frame */
  const drawnAs = new WeakMap();
  /* how a signal's waveform was made (core/wave-at.js), where it is known and samples dt apart follow it: it is then drawn as it
     is at each moment, its edges as steep as they are, and not from the tones that were kept of it */
  const wholeAt = (S, dt) => { const R = recipeOf(S); return R && R.top * dt < 0.25 ? R : null; };
  function drawn(S, dt) {
    const had = drawnAs.get(S);
    if (had && had.dt === dt && had.dc === S.dc && had.n === S.tones.length) return had;
    const made = wholeAt(S, dt);
    if (made) { const D = { dt, dc: S.dc, n: S.tones.length, at: t => waveAt(made, t, dt, 1)[0], env: null, run: (t0, N) => waveAt(made, t0, dt, N) }; drawnAs.set(S, D); return D; }
    const R = sigRange(S), quick = q => q.incoh || q.f * dt >= 0.25, all = S.rounded ? S.tones.map(() => 1) : drawFactors(S.tones), slow = [], sg = [];
    S.tones.forEach((q, j) => { if (!quick(q)) { slow.push(q); sg.push(all[j]); } });
    // (a cut-off series smoothed, so that it does not ring, and held to where the signal goes)
    const w = slow.map(q => 2 * Math.PI * q.f);
    // a fast tone that is a low harmonic of one drawn (a square's or a comparator's edges) is the sharpness of an edge the trace
    // already draws as steep as a pixel allows, not a band: only the rest (a fast carrier, light beating) is drawn as one
    const f1 = slow.length ? leastIn(slow, q => q.f) : 0;
    const edge = q => !q.incoh && f1 > 0 && q.f / f1 <= 200 && Math.abs(q.f / f1 - Math.round(q.f / f1)) < 1e-6;
    const env = sigEnvelope(S, q => quick(q) && !edge(q));
    const at = t => {
      let x = S.dc;
      for (let j = 0; j < slow.length; j++) { const a = w[j] * t; x += sg[j] * (slow[j].re * Math.cos(a) - slow[j].im * Math.sin(a)); }
      return Math.max(R.lo, Math.min(R.hi, x));
    };
    // at N moments dt apart from t0, each tone turned on by the same step from one to the next (a sine and a cosine a tone, and
    // not a tone a moment: a clipped signal has thousands of tones)
    const run = (t0, N) => {
      const v = new Float64Array(N).fill(S.dc);
      for (let j = 0; j < slow.length; j++) {
        const c = Math.cos(w[j] * dt), s = Math.sin(w[j] * dt), a = w[j] * t0, p = Math.cos(a), q = Math.sin(a), { re, im } = slow[j];
        let x = sg[j] * (re * p - im * q), y = sg[j] * (re * q + im * p);
        for (let k = 0; k < N; k++) { v[k] += x; const z = x * c - y * s; y = x * s + y * c; x = z; }
      }
      for (let k = 0; k < N; k++) v[k] = Math.max(R.lo, Math.min(R.hi, v[k]));
      return v;
    };
    const D = { dt, dc: S.dc, n: S.tones.length, at, env, run };
    drawnAs.set(S, D);
    return D;
  }
  /* the noise a trace that long shows, rms: from what changes across it up (its signals come through the scope's bandwidth,
     engines/elec.js scopeBand, which is where the noise ends) */
  const noiseOver = (S, span) => (S.psd && 1 / span < 1e10 ? ELEC.noiseRms(S, 1 / span, 1e10) : 0);
  const unitOf = S => (S.unit === 'A' || /²$/.test(S.unit || '') ? S.unit : 'V');
  /* one channel over a span: the trace v; lo and hi, the band the tones too fast to draw fill (null with none; band: half
     its width where it is widest); the noise sd */
  function trace(S, span, N, t0 = 0) {
    const dt = span / (N - 1), D = drawn(S, dt), v = D.run(t0, N), lo = D.env ? new Float64Array(N) : null, hi = D.env ? new Float64Array(N) : null;
    let band = 0;
    for (let k = 0; k < N; k++) {
      if (D.env) { [lo[k], hi[k]] = D.env(t0 + k * dt, v[k]); band = Math.max(band, (hi[k] - lo[k]) / 2); }
    }
    return { v, lo, hi, band, sd: noiseOver(S, span), unit: unitOf(S) };
  }
  /* where a triggered sweep starts: the first moment, in one period of the slowest tone, at which the signal crosses the
     level the way asked ('rise' or 'fall'); none (a level it never reaches, or no tone at all) and it runs free, from 0 */
  const slowest = S => { const f = S ? S.tones.filter(t => !t.incoh && t.f > 0).map(t => t.f) : []; return f.length ? leastIn(f, q => q) : 0; };
  /* the moment between a and b at which v(t), on either side of level there, comes to it */
  function comesTo(v, level, a, b) {
    const up = v(b) >= level;
    for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if ((v(m) >= level) === up) b = m; else a = m; }
    return b;
  }
  function trigAt(S, how, lev) {
    const f1 = slowest(S);
    if (!(how === 'rise' || how === 'fall') || !f1) return { t0: 0, ok: false };
    const sg = how === 'rise' ? 1 : -1, made = recipeOf(S), top = made ? made.top : 0;
    // (a waveform known at every moment may have no period, and its slowest tone can be a product far below what it is made of: looked
    // along in steps its quickest cannot hide in, as far as twenty periods of its strongest)
    if (top > 0) {
      const R = sigRange(S), f = sigFreq(S) || f1, dt = 1 / (40 * top), n = lev < R.lo || lev > R.hi ? 0 : Math.min(20000, Math.ceil(20 / f / dt)), D = drawn(S, dt);
      for (let k = 0; k < n; k += 500) {
        const v = D.run(k * dt, 501);
        for (let i = 1; i <= 500; i++) if (sg * (v[i - 1] - lev) < 0 && sg * (v[i] - lev) >= 0) return { t0: comesTo(D.at, lev, (k + i - 1) * dt, (k + i) * dt), ok: true };
      }
      return { t0: 0, ok: false };
    }
    const M = 2000, P = 1 / f1, T = trace(S, P, M);
    for (let k = 1; k < M; k++) {
      const a = sg * (T.v[k - 1] - lev), b = sg * (T.v[k] - lev);
      if (a < 0 && b >= 0) return { t0: (k - 1 + a / (a - b)) * P / (M - 1), ok: true };
    }
    return { t0: 0, ok: false };
  }
  /* a channel's measurements, as a bench scope's MEASURE shows them: its frequency (how often it rises through the middle of
     its swing), peak to peak (the least to the most of its waveform, and 2 sigma of noise either side), its mean and its rms */
  function measure(S) {
    const f = sigFreq(S), R = sigRange(S), sd = noiseOver(S, f ? 2 / f : 1e-3);
    const rms = Math.sqrt(S.dc * S.dc + S.tones.reduce((a, t) => a + (t.re * t.re + t.im * t.im) / 2, 0) + sd * sd);
    return { f, vpp: R.hi - R.lo + 4 * sd, max: R.hi + 2 * sd, min: R.lo - 2 * sd, mean: S.dc, rms, unit: unitOf(S) };
  }
  /* one of a scope's measurements (engines/elec.js SCOPE_MEAS), of a channel's signal S (B the other channel's, for the
     phase and delay): its value and unit, or null when it cannot be read (no tone to time). An edge's 10 to 90 % time, and
     the duty cycle (the part of a period above the middle of its swing), on one period drawn finely; the phase and delay of
     Ch2 after Ch1 at Ch1's frequency */
  function measureOne(kind, S, B) {
    if (!S) return null;
    const M = measure(S), f = M.f, u = M.unit;
    if (kind === 'freq') return f ? { v: f, unit: 'Hz' } : null;
    if (kind === 'per') return f ? { v: 1 / f, unit: 's' } : null;
    if (kind === 'vpp') return { v: M.vpp, unit: u };
    if (kind === 'mean') return { v: M.mean, unit: u };
    if (kind === 'rms') return { v: M.rms, unit: u };
    if (kind === 'max' || kind === 'min') return { v: M[kind], unit: u };
    if (!f) return null;
    if (kind === 'rise' || kind === 'fall' || kind === 'duty') {
      const N = 4000, dt = 1 / f / (N - 1);
      if (kind !== 'duty' && wholeAt(S, dt)) {
        // (it has no period: the first whole edge in three of its cycles, its ends found between the moments looked at)
        const D = drawn(S, dt), v = D.run(0, 3 * N), R = sigRange(S), up = kind === 'rise', [a, b] = up ? [0.1, 0.9] : [0.9, 0.1], at = q => R.lo + q * (R.hi - R.lo);
        const past = (k, q) => (up ? v[k] >= at(q) : v[k] <= at(q));
        for (let k = 1, from = -1; k < 3 * N; k++) {
          if (!past(k - 1, a) && past(k, a)) from = k;
          if (from > 0 && past(k, b)) return { v: comesTo(D.at, at(b), (k - 1) * dt, k * dt) - comesTo(D.at, at(a), (from - 1) * dt, from * dt), unit: 's' };
        }
        return null;
      }
      const v = Array.from(trace(S, 1 / f, N).v), lo = Math.min(...v), hi = Math.max(...v), sw = hi - lo;
      if (!(sw > 0)) return null;
      if (kind === 'duty') return { v: 100 * v.filter(x => x > lo + sw / 2).length / N, unit: '%' };
      // (round the period twice, so an edge across its end is found whole)
      const w = v.concat(v), sg = kind === 'rise' ? 1 : -1, a = sg > 0 ? lo + 0.1 * sw : hi - 0.1 * sw, b = sg > 0 ? lo + 0.9 * sw : hi - 0.9 * sw;
      for (let k = 1; k < N; k++) {
        if (sg * (w[k - 1] - a) < 0 && sg * (w[k] - a) >= 0) {
          for (let j = k; j < k + N; j++) if (sg * (w[j] - b) >= 0) return { v: (j - k) / (N - 1) / f, unit: 's' };
          return null;
        }
      }
      return null;
    }
    if (kind === 'phase' || kind === 'delay') {
      const t1 = S.tones.find(t => !t.incoh && Math.abs(t.f - f) <= 1e-9 * f), t2 = B && B.tones.find(t => !t.incoh && Math.abs(t.f - f) <= 1e-9 * f);
      if (!t1 || !t2) return null;
      // (each tone A cos(2 pi f t + p); Ch2 after Ch1 by the difference of their phases, between -180 and 180 degrees)
      let d = (Math.atan2(t1.im, t1.re) - Math.atan2(t2.im, t2.re)) * 180 / Math.PI;
      d = ((d + 180) % 360 + 360) % 360 - 180;
      return kind === 'phase' ? { v: d, unit: '°' } : { v: d / 360 / f, unit: 's' };
    }
    return null;
  }
  /* XY: the second channel up against the first across, over the same record as the traces against time. Signals too quick for
     that record, which it would draw at their means, over the period the two share instead. A dot at the bench's moment */
  function drawXY(cv, c, w, hgt, chans, tr, rg, o) {
    cv._late = chans.some(q => q.S && q.late) ? 'all' : '';
    if (!tr[0] || !tr[1]) {
      c.fillStyle = inkA(0.65); c.font = axisFont(); c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('XY needs a signal on both channels', w / 2, hgt / 2);
      plotCsv(cv, o.title + ' XY', [], () => []);
      return tr;
    }
    const f0 = !o.roll && (tr[0].band > 0 || tr[1].band > 0) ? commonF0([0, 1].flatMap(i => chans[i].S.tones.filter(t => !t.incoh)), 4000) : 0;
    const T = f0 > 0 ? [0, 1].map(i => trace(chans[i].S, 1 / f0, 4000, o.t0)) : tr, v = [0, 1].map(i => (o.roll ? T[i].rows.map(r => r[1]) : Array.from(T[i].v)).slice(0, f0 > 0 ? 4000 : o.upto));
    const R = [0, 1].map(i => { if (!(f0 > 0)) return rg[i]; const lo = leastIn(v[i], q => q), hi = mostIn(v[i], q => q), m = Math.max(0.08 * (hi - lo), 1e-9); return [Math.min(rg[i][0], lo - m), Math.max(rg[i][1], hi + m)]; });
    const ax = i => ({ kind: 'plain', title: 'ch' + (i + 1) + ', ' + tr[i].unit, fmt: q => fmtSig(Math.abs(q) < 1e-9 * (R[i][1] - R[i][0]) ? 0 : q, tr[i].unit) });
    const A = plotArea(c, w, hgt, R[1], ax(1)), X = q => A.l + (q - R[0][0]) / (R[0][1] - R[0][0]) * A.w, Y = q => A.t + A.h - (q - R[1][0]) / (R[1][1] - R[1][0]) * A.h;
    c.save(); c.beginPath(); c.rect(A.l, A.t, A.w, A.h); c.clip();
    c.strokeStyle = CH[1]; c.lineWidth = 1.5; c.beginPath();
    v[0].forEach((q, k) => (k ? c.lineTo(X(q), Y(v[1][k])) : c.moveTo(X(q), Y(v[1][k])))); c.stroke();
    const n = v[0].length - 1;
    if (o.at) { c.fillStyle = CH[1]; c.beginPath(); c.arc(X(v[0][n]), Y(v[1][n]), 4, 0, 2 * Math.PI); c.fill(); }
    c.restore();
    drawAxes(c, A, R[0], R[1], ax(0), ax(1));
    plotCsv(cv, o.title + ' XY', ['ch1_' + tr[0].unit, 'ch2_' + tr[1].unit], () => v[0].map((q, k) => [q, v[1][k]]));
    tr.forEach((q, i) => { if (q) q.range = R[i]; });
    return Object.assign(tr, { xy: v });
  }
  /* the scope. chans: [{ S, key, name }] (S null for an open input); st: { mode, span, ch: [{ vdiv, off }] }.
     Returns, per channel, { v, band, sd, unit } as drawn (Normal), or the recorded rows (Roll). */
  function scope(cv, chans, st, title, redraw) {
    const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 280, hgt = st.xy ? 240 : 170, c = cv.getContext('2d');
    cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr); cv.style.height = hgt + 'px';
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, hgt);
    const N = 1200, run = st.mode !== 'hold' && st.run || null, VW = run ? { roll: false, span: run.t[run.t.length - 1], at: run.T } : viewOf(st.mode, chans.map(q => q.S), +st.span || 0), { span, at, seen } = VW, rolls = CLOCK.slow || seen;
    // (XY is one figure of the two channels: while sweeps play, of the step's own waveforms, not of their levels against time)
    const roll = VW.roll && !(st.xy && playing.size > 0 && !rolls);
    cv._roll = roll;
    // (run: a servo's lock being played, engines/elec.js scopeRun: its own record of the wires, drawn up to the moment on show)
    // (auto: three cycles of the slowest tone; in Roll with no tones, the last ten seconds)
    // each channel as drawn: Normal from its tones over the span from t = 0; Roll over the last span of
    // the bench's clock, its level as recorded and its tones at each sample's own moment
    if ((roll || run) && redraw) { rolling.set(cv, redraw); if (!rollRaf) rollRaf = requestAnimationFrame(rollTick); } else rolling.delete(cv);
    // (while sweeps play: on their clock, the reading step by step; with a drive slow enough to be seen, its wave, as the sweeps have it)
    if (roll && playing.size > 0 && !rolls) return sweepRoll(cv, c, w, hgt, chans, st, title);
    const t1 = at === null ? clockIdle() : at;
    // (Normal, triggered: every channel from the moment the first connected one crosses the level)
    // (its trigger source's channel, the other if that one is open; the trace from its delay after the trigger)
    // (or its external trigger input; and in Normal, a trigger not found draws nothing)
    const src = st.tsrc === 'ext' ? { S: st.ext } : (st.tsrc === 'ch2' ? [chans[1], chans[0]] : [chans[0], chans[1]]).find(q => q && q.S);
    const TG = trigAt(src && src.S, st.trig, st.tlev || 0), t0 = roll || run ? 0 : TG.t0 + (+st.hpos || 0);
    if (!roll && !run && st.tmode === 'normal' && !TG.ok) chans = chans.map(q => Object.assign({}, q, { S: null }));
    const tr = chans.map((q, i) => {
      if (run) { const c = run.ch[i], m = run.t.length - 1; return c ? { v: Float64Array.from({ length: N }, (_, k) => c.v[Math.round(k / (N - 1) * m)]), band: 0, sd: 0, unit: c.unit } : null; }
      if (!q.S) return null;
      const T = trace(q.S, span, N, t0);
      if (!roll) return T;
      record(q.key, q.S, t1, !!q.late);
      const H = hist.get(q.key), dt = span / (N - 1);
      let band = 0;
      const late = new Uint8Array(N), rows = Array.from({ length: N }, (_, k) => {
        const t = t1 - (N - 1 - k) * dt, e = entryThen(H, t), D = drawn(e ? e[1] : q.S, dt), v = D.at(t), [lo, hi] = D.env ? D.env(t, v) : [v, v];   // the last sample is now
        band = Math.max(band, (hi - lo) / 2);
        if (e && e[3]) late[k] = 1;
        return [k * dt, v, lo, hi, T.sd];
      });
      return { rows, late, unit: T.unit, band, sd: T.sd };
    });
    // each channel's vertical range: set (offset +- 4 divisions) or fitted to its own trace and bands
    const range = (T, set) => {
      if (set && set.vdiv > 0) return [set.off - DIV_Y / 2 * set.vdiv, set.off + DIV_Y / 2 * set.vdiv];
      const vals = roll ? T.rows.flatMap(r => [r[2] - r[4], r[3] + r[4]]) : [Math.min(...(T.lo || T.v)) - T.sd, Math.max(...(T.hi || T.v)) + T.sd];
      let lo = leastIn(vals, q => q), hi = mostIn(vals, q => q);
      // a trace with no swing at all (a steady level, no noise) sits mid-screen with a tenth of its level either side
      const flat = !(hi - lo > 1e-12 * Math.max(1e-12, Math.abs(lo), Math.abs(hi)));
      // and a ripple under a percent of the level is not blown up to fill the screen: drawn flat at the level, as a bench scope's
      // eight bits would show it
      const mid = (lo + hi) / 2, half = Math.max((hi - lo) / 2, flat ? Math.max(0.1 * Math.abs(mid), 1e-3) : 0.01 * Math.abs(mid), 1e-9 * Math.max(1, Math.abs(mid)));
      const r = half > (hi - lo) / 2 ? [mid - half, mid + half] : [lo - 0.08 * (hi - lo), hi + 0.08 * (hi - lo)];
      r.swing = hi - lo; r.mid = mid;
      // (the scale it chose, kept out of the saved settings: an offset typed with it on auto holds it there)
      if (set) for (const [k, v] of [['autoDiv', (r[1] - r[0]) / DIV_Y], ['autoMid', mid]]) Object.defineProperty(set, k, { value: v, writable: true, configurable: true, enumerable: false });
      return r;
    };
    const rg = tr.map((T, i) => T ? range(T, st.ch && st.ch[i]) : null), fi = tr.findIndex(Boolean);
    // two channels in one unit, both on auto, on comparable scales (two lock-in outputs, say): one scale for both, so each sits
    // at its own height rather than both filling the screen; a channel whose swing would shrink to a sliver keeps its own
    const autoCh = i => !(st.ch && st.ch[i] && st.ch[i].vdiv > 0);
    let shared = false, own = false;
    if (tr[0] && tr[1] && tr[0].unit === tr[1].unit && autoCh(0) && autoCh(1)) {
      const lo = Math.min(rg[0][0], rg[1][0]), hi = Math.max(rg[0][1], rg[1][1]);
      // each either flat at this scale (its swing under a percent of its level) or still filling a third of the screen; and not
      // two alike, which on one scale lie one over the other and look like one
      // (st.share: which it was as a sweep began to play, kept while it plays, so that the axes do not come and go)
      const vOf = (T, k) => (roll ? T.rows[k][1] : T.v[k]), apart = () => { for (let k = 0; k < N; k += 7) if (Math.abs(vOf(tr[0], k) - vOf(tr[1], k)) > 0.01 * (hi - lo)) return true; return false; };
      own = true;
      if (st.share != null ? st.share : rg.every(r => r.swing <= 0.01 * Math.abs(r.mid) || r.swing >= (hi - lo) / 3) && apart()) { const m = 0.08 * (hi - lo); rg[0] = rg[1] = [lo - m, hi + m]; shared = true; own = false; }
      cv._share = shared;
    }
    // a math trace has a scale to be read by: that of a channel in its unit, widened to hold it where it is on auto: the one it
    // widens least (a sum of 1 V and 10 mV goes with the first). In a unit of its own (V²) it has the whole height, its ends said
    let host = -1;
    if (tr[2] && !st.xy) {
      const m = rg[2], fits = [0, 1].map(i => { if (!tr[i] || tr[i].unit !== tr[2].unit) return Infinity; const [a, b] = rg[i], w = (Math.max(b, m[1]) - Math.min(a, m[0])) / (b - a); return autoCh(i) || w <= 1.2 ? w : 1e9 * w; });
      if (Math.min(...fits) < Infinity) {
        host = fits[1] < fits[0] ? 1 : 0;
        if (autoCh(host)) { const r = Object.assign([Math.min(rg[host][0], m[0]), Math.max(rg[host][1], m[1])], { swing: rg[host].swing, mid: rg[host].mid }); if (shared) rg[0] = rg[1] = r; else rg[host] = r; }
      }
    }
    // (_late: 'part' of it dimmed here; 'all' in Normal, whose whole trace is of now: its view dims the canvas)
    const dim = roll && tr.some(T => T && T.late.includes(1));
    cv._late = dim ? 'part' : !roll && !run && chans.some(q => q.S && q.late) ? 'all' : '';
    if (st.xy) return drawXY(cv, c, w, hgt, chans, tr, rg, { N, span, at: roll && at !== null || !!run, roll, upto: run ? Math.max(1, Math.ceil(at / span * (N - 1)) + 1) : N, t0, title });
    // a small swing on a large level, auto-scaled, is read as an offset and the swing about it
    const off = rg.map((r, i) => r && !(st.ch && st.ch[i] && st.ch[i].vdiv > 0) && Math.abs(r[0] + r[1]) / 2 > 500 * (r[1] - r[0]) ? (r[0] + r[1]) / 2 : 0);
    // (a channel with nothing on it but noise, its scale fitted to that: said, or its band is taken for a signal)
    const hiss = tr.map((T, i) => (T && T.sd > 0 && !(T.band > 0) && !(st.ch && st.ch[i] && st.ch[i].vdiv > 0) && rg[i].swing <= 2.02 * T.sd && rg[i][1] - rg[i][0] < 4 * T.sd ? ', noise alone' : ''));
    // two channels each fitted to a scale of its own would be drawn one over the other: the first has the upper half, the second the lower
    const parted = tr[0] && tr[1] && !shared && autoCh(0) && autoCh(1), own0 = parted ? rg[0] : null, own1 = parted ? rg[1] : null;
    if (parted) { const [a, b] = rg; rg[0] = [a[0] - 1.04 * (a[1] - a[0]), a[1]]; rg[1] = [b[0], b[1] + 1.04 * (b[1] - b[0])]; }
    if (host >= 0) rg[2] = rg[host];
    tr.forEach((T, i) => { if (T) T.range = rg[i]; });
    const u0 = fi >= 0 ? tr[fi].unit : 'V', two = !!(tr[0] && tr[1]), named = i => 'ch' + (i + 1) + (host === i ? ', math ' : ' '), set0 = fi >= 0 && st.ch && st.ch[fi] && st.ch[fi].vdiv > 0;
    const [lo, hi] = fi >= 0 ? rg[fi].map(v => v - off[fi]) : [-1, 1];
    const sy = { kind: 'plain', own: parted ? own0.map(v => v - off[0]) : null, title: (two ? (shared ? 'ch1, ch2' + (host >= 0 ? ', math ' : ' ') : named(fi)) : '') + (set0 ? fmtSig(st.ch[fi].vdiv, u0) + '/div' : u0) + (off[fi] ? ', swing about the level' : '') + (hiss[fi] || ''),
      fmt: v => Math.abs(v) < 1e-9 * Math.max(1e-15, Math.abs(hi - lo)) ? fmtSig(off[fi] || 0, u0) : (off[fi] && v > 0 ? '+' : off[fi] ? '\u2212' : v < 0 ? '-' : '') + fmtSig(Math.abs(v), u0) };
    const sx = { kind: 's', title: roll ? 'time, last ' + fmtTime(span) + (dim ? LATE_SAID : ' (rolling)') : run ? 'time in the servo\u2019s lock' : 'time' };
    // a second channel on a scale of its own: down the right-hand edge, outside the traces, in its colour, its ticks round numbers
    // (of its swing about the level, where that is drawn as an offset)
    const other = two && !shared ? 1 - fi : -1, side = [];
    let sideTitle = '', right = 6;
    if (other >= 0) {
      // (in halves, its ticks are its own half's, as close as on a scale that has the height to itself)
      const [a, b] = parted ? own1 : rg[other], u = tr[other].unit, o = off[other], set = st.ch && st.ch[other] && st.ch[other].vdiv > 0, step = niceStep((b - a) / 5);
      for (let i = Math.ceil((a - o) / step - 1e-9); i * step <= b - o + step * 1e-9; i++) {
        const v = i * step;
        side.push([o + v, i === 0 ? fmtSig(o, u) : (o && v > 0 ? '+' : v < 0 ? '\u2212' : '') + fmtSig(Math.abs(v), u)]);
      }
      sideTitle = named(other) + (own ? (host === other ? 'on their own scale, ' : 'on its own scale, ') : '') + (set ? fmtSig(st.ch[other].vdiv, u) + '/div' : u) + hiss[other];
      c.font = axisFont(); right = Math.ceil(Math.max(...side.map(q => c.measureText(q[1]).width), 0)) + 9;
    }
    const A = plotArea(c, w, hgt, [lo, hi], sy, { right });
    const X = t => A.l + t / span * A.w;
    // the graticule: ten divisions across, eight up
    c.strokeStyle = inkA(0.07); c.lineWidth = 1; c.beginPath();
    for (let i = 1; i < DIV_X; i++) { const x = Math.round(A.l + A.w * i / DIV_X) + 0.5; c.moveTo(x, A.t); c.lineTo(x, A.t + A.h); }
    for (let i = 1; i < DIV_Y; i++) { const y = Math.round(A.t + A.h * i / DIV_Y) + 0.5; c.moveTo(A.l, y); c.lineTo(A.l + A.w, y); }
    c.stroke();
    const dotP = !roll && !run && at !== null ? commonF0(chans.flatMap(q => (q.S ? q.S.tones.filter(t => !t.incoh) : [])), 4000) : 0;
    c.save(); c.beginPath(); c.rect(A.l, A.t, A.w, A.h); c.clip();
    tr.forEach((T, i) => {
      if (!T) return;
      const [a, b] = rg[i], Y = v => A.t + A.h - (v - a) / (b - a) * A.h, col = CH[i] || CH[0];
      const pts = roll ? T.rows.map(r => [X(r[0]), r[1], r[2], r[3], r[4]]) : Array.from(T.v, (v, k) => [X(span * k / (N - 1)), v, T.lo ? T.lo[k] : v, T.hi ? T.hi[k] : v, T.sd]).slice(0, run ? Math.max(1, Math.ceil(at / span * (N - 1)) + 1) : N);
      const fill = (lo, hi, alpha) => { c.fillStyle = col + alpha; c.beginPath(); for (const q of pts) c.lineTo(q[0], Y(hi(q))); for (let k = pts.length - 1; k >= 0; k--) c.lineTo(pts[k][0], Y(lo(pts[k]))); c.fill(); };
      if (T.band > 0) fill(q => q[2] - q[4], q => q[3] + q[4], '26');        // tones too fast to draw, and the noise round them
      if (T.sd > 0) fill(q => q[1] - q[4], q => q[1] + q[4], '40');            // the noise, +-1 sigma
      c.strokeStyle = col; c.lineWidth = 1.5;
      const slow = k => !!(roll && (T.late[k] || T.late[k + 1]));        // (the way from k to the next: of a loop not solved yet at either end)
      for (let k = 0; k < pts.length; k++) {
        const m = slow(k); c.globalAlpha = m ? DIM : 1; c.beginPath(); c.moveTo(pts[k][0], Y(pts[k][1]));
        while (++k < pts.length && (c.lineTo(pts[k][0], Y(pts[k][1])), k < pts.length - 1 && slow(k) === m));
        c.stroke(); if (k < pts.length - 1) k--;
      }
      c.globalAlpha = 1;
      // (Normal while the bench moves: a dot where on the waveform the bench stands)
      if (run) { const q = pts[pts.length - 1]; c.fillStyle = col; c.beginPath(); c.arc(q[0], Y(q[1]), 4, 0, 2 * Math.PI); c.fill(); return; }
      // (all of them at one moment of the period they share: a channel's own would put one instant at two times on the axis)
      if (dotP > 0 && commonF0(chans[i].S.tones.filter(t => !t.incoh), 4000) * CLOCK.rate <= SLOW_HZ * (1 + 1e-9)) {
        const s = (((at - t0) * dotP) % 1 + 1) % 1 / dotP;
        if (s <= span) { c.fillStyle = col; c.beginPath(); c.arc(X(s), Y(T.v[Math.round(s / span * (N - 1))]), 4, 0, 2 * Math.PI); c.fill(); }
        T.dot = s;
      }
    });
    c.restore();
    drawAxes(c, A, [0, span], [lo, hi], sx, sy, { noGrid: true, titleRoom: sideTitle ? w - c.measureText(sideTitle).width - 12 : 0 });
    if (tr[2] && host < 0) {
      // (a math trace in a unit neither axis has: what the foot and the top of the screen are for it, in its colour, under the time)
      const [a, b] = rg[2].map(v => (v < 0 ? '\u2212' : '') + fmtSig(+Math.abs(v).toPrecision(3), tr[2].unit)), u = / .*$/.exec(b);
      c.save(); c.font = axisFont(); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = CH[2];
      c.fillText('math ' + (u && a.endsWith(u[0]) ? a.slice(0, -u[0].length) : a) + ' to ' + b, 2, Math.round(A.t + A.h) + 26.5); c.restore();
    }
    if (other >= 0) {
      const [a, b] = rg[other], x0 = Math.round(A.l + A.w) + 0.5;
      c.save(); c.fillStyle = c.strokeStyle = CH[other]; c.font = axisFont(); c.lineWidth = 1; c.textAlign = 'left'; c.textBaseline = 'middle';
      c.beginPath(); c.moveTo(x0, A.t); c.lineTo(x0, A.t + A.h);
      for (const [v, text] of side) { const p = Math.round(A.t + A.h - (v - a) / (b - a) * A.h) + 0.5; c.moveTo(x0, p); c.lineTo(x0 + 4, p); c.fillText(text, x0 + 6, p); }
      c.stroke(); c.textAlign = 'right'; c.textBaseline = 'alphabetic'; c.fillText(sideTitle, w - 2, A.t - 8);
      c.restore();
    }
    // the numbers behind it
    if (roll) plotCsv(cv, title + ' (roll)', ['time_s', ...chans.flatMap((q, i) => tr[i] ? [q.name + '_' + tr[i].unit, q.name + '_low', q.name + '_high', q.name + '_noise_sd'] : [])],
      () => (tr[fi] ? tr[fi].rows : []).map((r, k) => [r[0], ...tr.flatMap(T => T ? (T.rows[k] || T.rows[T.rows.length - 1]).slice(1) : [])]));
    else {
      const one = chans.length === 1, T0 = tr[0];
      const cols = one ? ['time_s', 'output_' + u0, ...(T0 && T0.band > 0 ? ['band_low_' + u0, 'band_high_' + u0] : []), ...(T0 && T0.sd > 0 ? ['noise_sd_' + u0] : [])]
        : ['time_s', ...chans.map((q, i) => q.name + (tr[i] ? '_' + tr[i].unit : ''))];
      plotCsv(cv, title + ' traces', cols, () => Array.from({ length: N }, (_, k) => {
        const t = span * k / (N - 1);
        if (!one) return [t, ...tr.map(T => T ? T.v[k] : '')];
        if (!T0) return [t, ''];
        return [t, T0.v[k], ...(T0.band > 0 ? [T0.lo[k], T0.hi[k]] : []), ...(T0.sd > 0 ? [T0.sd] : [])];
      }));
    }
    return tr;
  }
  /* the analyser: one signal; st: { scale: 'log' | 'linear', fmin, fmax (0: auto), rbw, ref, dbdiv (0: auto) } */
  function spectrum(cv, S, st, title) {
    rolling.delete(cv);
    const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 280, hgt = 170, c = cv.getContext('2d');
    cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr); cv.style.height = hgt + 'px';
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, hgt);
    const log = st.scale !== 'linear', rbw = Math.max(1e-3, st.rbw || 1000), dB = v => 10 * Math.log10(Math.max(v, 1e-30)), u = S && S.unit === 'A' ? 'A' : 'V';
    const fs = S ? S.tones.filter(t => t.f > 0).map(t => t.f) : [];
    // the frequency span: set, or round the tones (a decade either side on log, from 0 on linear)
    let f1 = st.fmin > 0 ? st.fmin : log ? (fs.length ? leastIn(fs, q => q) / 10 : 10) : 0;
    let f2 = st.fmax > 0 ? st.fmax : fs.length ? mostIn(fs, q => q) * (log ? 10 : 1.15) : 1e6;
    if (log) { f1 = Math.max(1e-2, Math.min(f1, f2 / 10)); f2 = Math.min(1e10, Math.max(f2, f1 * 10)); } else if (!(f2 > f1)) f2 = f1 + 1;
    const xOf = f => log ? Math.log10(f) : f, x1 = xOf(Math.max(f1, log ? 1e-2 : 0)), x2 = xOf(f2), N = 400;
    const fAt = k => log ? Math.pow(10, x1 + (x2 - x1) * k / (N - 1)) : f1 + (f2 - f1) * k / (N - 1);
    const floor = S && S.psd ? Array.from({ length: N }, (_, k) => dB(ELEC.psdAt(S, Math.max(fAt(k), 1e-2)) * rbw)) : [];
    const tones = S ? S.tones.filter(t => t.f >= f1 && t.f <= f2).map(t => ({ f: t.f, db: dB((t.re * t.re + t.im * t.im) / 2), incoh: t.incoh })) : [];
    // the level span: set (the top and dB a division, ten down), or fitted
    let lo, hi;
    if (st.dbdiv > 0) { hi = st.ref; lo = st.ref - 10 * st.dbdiv; }
    else {
      hi = Math.ceil((mostIn(tones, t => t.db, mostIn(floor, q => q, -200)) + 6) / 10) * 10;
      lo = Math.max(hi - 140, Math.floor((leastIn(tones, t => t.db, leastIn(floor, q => q, hi - 20)) - 6) / 10) * 10);
      if (!isFinite(hi)) { hi = 0; lo = -140; }
    }
    const sy = { kind: 'plain', title: 'dB' + u + (st.dbdiv > 0 ? ', ' + st.dbdiv + ' dB/div' : ''), ...(st.dbdiv > 0 ? { step: st.dbdiv, from: st.ref } : {}) };
    const sx = log ? { kind: 'plain', title: 'frequency', fmt: v => Math.abs(v - Math.round(v)) < 1e-9 ? fmtHz(Math.pow(10, Math.round(v))) : '' } : { kind: 'hz', title: 'frequency' };
    const A = plotArea(c, w, hgt, [lo, hi], sy);
    const X = f => A.l + (xOf(f) - x1) / (x2 - x1) * A.w, Y = v => A.t + A.h - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * A.h;
    plotCsv(cv, title + ' spectrum', ['frequency_Hz', 'level_dB' + u, 'kind'], () => [...floor.map((v, k) => [fAt(k), v, 'noise in RBW']), ...tones.map(t => [t.f, t.db, t.incoh ? 'tone, two lasers' : 'tone'])]);
    c.save(); c.beginPath(); c.rect(A.l, A.t, A.w, A.h); c.clip();
    c.strokeStyle = CH[0]; c.lineWidth = 1.4; c.beginPath();
    floor.forEach((v, k) => { const x = A.l + k / (N - 1) * A.w; k ? c.lineTo(x, Y(v)) : c.moveTo(x, Y(v)); }); c.stroke();
    c.lineWidth = 1.8;
    for (const t of tones) {
      const x = X(t.f), base = S.psd ? dB(ELEC.psdAt(S, t.f) * rbw) : lo;
      if (t.db <= base) continue;             // (under the noise, where no analyser shows it; it is in the numbers behind the plot)
      c.strokeStyle = t.incoh ? CH[1] + '80' : CH[1];
      c.beginPath(); c.moveTo(x, Y(Math.max(base, lo))); c.lineTo(x, Y(t.db)); c.stroke();
    }
    c.restore();
    drawAxes(c, A, [x1, x2], [lo, hi], sx, sy);
    return { tones, rbw, floor, f1, f2 };
  }
  /* the settings rows for a view, from a settings object kept wherever the caller keeps it */
  // a view's own number: changing it is not an edit of the bench (no undo step); blank is auto (0)
  function viewNum(id, get, set, auto) {
    const inp = h('input', { id, type: 'text', inputmode: 'decimal', spellcheck: 'false', autocomplete: 'off', placeholder: auto ? 'auto' : '' });
    const show = () => { const v = get(); inp.value = auto && !v ? '' : String(+(+v || 0).toPrecision(6)); };
    show();
    inp.addEventListener('change', () => { const r = inp.value.trim(), v = r === '' ? 0 : Number(r); if (isFinite(v)) set(v); show(); });
    return inp;
  }
  const blankNum = (id, get, set) => viewNum(id, get, set, true);
  const plainNum = (id, get, set) => viewNum(id, get, set, false);
  function field(label, inp) { const id = inp.id; return h('div', { class: 'rt-f' }, h('label', { for: id }, label), inp); }
  function scopeControls(st, nCh, redraw) {
    const sel = h('select', { id: 'rtf' + (setFid(fid + 1)) }, h('option', { value: 'normal' }, 'With the bench'), h('option', { value: 'hold' }, 'Normal'), h('option', { value: 'roll' }, 'Roll'));
    sel.value = ['roll', 'hold'].includes(st.mode) ? st.mode : 'normal';
    sel.addEventListener('change', () => { st.mode = sel.value; redraw(true); });
    const rows = h('div', { class: 'rt-rows' }, field('Mode', sel),
      field('Time span (s)', blankNum('rtf' + (setFid(fid + 1)), () => st.span, v => { st.span = Math.max(0, v); redraw(); })));
    st.ch = st.ch || [];
    for (let i = 0; i < nCh; i++) {
      const c = st.ch[i] || (st.ch[i] = { vdiv: 0, off: 0 }), nm = nCh > 1 ? 'Ch' + (i + 1) + ' ' : '';
      const pdIn = blankNum('rtf' + (setFid(fid + 1)), () => c.vdiv, v => { c.vdiv = Math.max(0, v); redraw(); });
      rows.append(field(nm + 'Per division', pdIn),
        // an offset moves the trace against a set scale, as on a bench scope: typed while the scale is automatic, the scale
        // on the screen is kept as Per division, so the trace moves by it
        field(nm + 'Offset', plainNum('rtf' + (setFid(fid + 1)), () => c.off, v => {
          if (!(c.vdiv > 0) && c.autoDiv > 0) {
            // a scale that keeps the trace on the screen about the new middle: the automatic one, or wider, in 1-2-5 steps
            const need = Math.max(c.autoDiv, isFinite(c.autoMid) ? 2.5 * Math.abs(c.autoMid - v) / DIV_Y : 0), p10 = Math.pow(10, Math.floor(Math.log10(need)));
            c.vdiv = [1, 2, 5, 10].map(m => m * p10).find(x => x >= need * 0.999);
            pdIn.value = String(+c.vdiv.toPrecision(6));
          }
          c.off = v; redraw();
        })));
    }
    return rows;
  }
  function spectrumControls(st, redraw) {
    const sel = h('select', { id: 'rtf' + (setFid(fid + 1)) }, h('option', { value: 'linear' }, 'Linear'), h('option', { value: 'log' }, 'Log'));
    sel.value = st.scale === 'log' ? 'log' : 'linear';
    sel.addEventListener('change', () => { st.scale = sel.value; redraw(true); });
    return h('div', { class: 'rt-rows' }, field('Frequency axis', sel),
      field('Resolution bandwidth (Hz)', plainNum('rtf' + (setFid(fid + 1)), () => st.rbw, v => { if (v > 0) { st.rbw = v; redraw(); } })),
      field('From (Hz)', blankNum('rtf' + (setFid(fid + 1)), () => st.fmin, v => { st.fmin = Math.max(0, v); redraw(); })),
      field('To (Hz)', blankNum('rtf' + (setFid(fid + 1)), () => st.fmax, v => { st.fmax = Math.max(0, v); redraw(); })),
      field('dB per division', blankNum('rtf' + (setFid(fid + 1)), () => st.dbdiv, v => { st.dbdiv = Math.max(0, v); redraw(); })),
      field('Top (dB)', plainNum('rtf' + (setFid(fid + 1)), () => st.ref, v => { st.ref = v; redraw(); })));
  }
  return { CH, scope, spectrum, record, trace, trigAt, measure, measureOne, scopeControls, spectrumControls, autoSpan, viewOf };
})();

export function osaSection(el) {
  panel.append(h('h3', null, 'Spectrum'));
  const cv = h('canvas', { height: '190', style: 'width:100%;display:block' });
  panel.append(cv, plotSaveRow(cv));
  bindSync(cv, () => {
    const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 280, hgt = 190, c = cv.getContext('2d');
    cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr); cv.style.height = hgt + 'px';
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, hgt);
    const lines = osaLines(el), [lo, hi] = osaSpan(el, lines);
    const top = el.ref, bot = el.ref - 10 * Math.max(0.1, el.dbdiv), T = osaTrace(el, lines, lo, hi, 600);
    const dbm = p => p > 0 ? 10 * Math.log10(p) : -1e9;
    const sy = { kind: 'plain', title: 'dBm' }, sx = { kind: 'plain', title: 'wavelength, nm' };
    const A = plotArea(c, w, hgt, [bot, top], sy), X = x => A.l + (x - lo) / (hi - lo) * A.w, Y = v => A.t + A.h - (Math.max(bot, Math.min(top, v)) - bot) / (top - bot) * A.h;
    c.save(); c.beginPath(); c.rect(A.l, A.t, A.w, A.h); c.clip();
    c.strokeStyle = '#db3550'; c.lineWidth = 1.5; c.beginPath();
    T.xs.forEach((x, i) => { const y = Y(dbm(T.ys[i])); i ? c.lineTo(X(x), y) : c.moveTo(X(x), y); }); c.stroke(); c.restore();
    drawAxes(c, A, [lo, hi], [bot, top], sx, sy);
    // its marker, a small triangle over the highest point (its figures are in the Readout)
    const M = el.mkr === 'peak' ? osaPeak(el, lines, lo, hi) : null;
    if (M) { const x = X(M.nm), y = Math.max(A.t + 9, Y(M.dbm) - 1); c.fillStyle = '#0092b2'; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 5, y - 8); c.lineTo(x + 5, y - 8); c.closePath(); c.fill(); }
    plotCsv(cv, el.name + ' spectrum', ['wavelength_nm', 'power_dBm'], () => T.xs.map((x, i) => [x, T.ys[i] > 0 ? 10 * Math.log10(T.ys[i]) : '']));
  });
}
/* the signal section of a photodiode's panel */
export function signalSection(el) {
  panel.append(h('h3', { 'data-side': 'read' }, 'Signal'));
  if (el.type !== 'pic') panel.append(h('div', { class: 'rt-rows' }, param('Demod. at (MHz)', el, 'demodF'), param('Demod. phase (\u00b0)', el, 'demodPhase')));
  // the same scope and analyser as the electronics', on this photodiode's output; their settings are the view's
  const vsEl = vs(el);
  vsEl.sigView = vsEl.sigView || 'rf';
  const sc = vsEl.scope || (vsEl.scope = { mode: 'normal', span: 0, ch: [{ vdiv: 0, off: 0 }] });
  const spc = vsEl.spec || (vsEl.spec = { scale: 'linear', rbw: 1000, fmin: 0, fmax: 0, dbdiv: 0, ref: 0 });
  const tabs = h('div', { class: 'rt-tabs', style: 'margin-top:0.4rem' }), ctl = h('div', { style: 'margin-top:0.3rem' });
  const cv = h('canvas', { height: '170', style: 'width:100%;display:block' });
  /* (a reading still to come: the picture before it stays, dimmed, and none is drawn of nothing. held: the light a servo's loop
     holds, while that is worked out: drawn, and marked) */
  const held = () => { const L = loopReading(el); return !!(L && L.pending); }, unread = S => { const L = S.pending ? null : loopReading(el); return !!(S.pending || L && L.pending && !L.old); };
  let drew = '';
  const draw = () => {
    const S = pdInstSignal(el);
    if (unread(S)) { cv.hidden = drew !== vsEl.sigView; cv.classList.add('rt-late'); return; }
    drew = vsEl.sigView; cv.hidden = false;
    if (vsEl.sigView === 'time') INST.scope(cv, [{ S: scopeBand(S), key: el.id, name: 'output', late: held() }], { ...sc, run: pdRun(el, S) }, el.name, draw); else INST.spectrum(cv, S, spc, el.name);
    cv.classList.toggle('rt-late', vsEl.sigView === 'time' ? cv._late === 'all' : held());
  };
  const showCtl = () => ctl.replaceChildren(vsEl.sigView === 'time' ? INST.scopeControls(sc, 1, draw) : INST.spectrumControls(spc, draw));
  for (const [k, label] of [['rf', 'Spectrum'], ['time', 'Oscilloscope']]) {
    const b = h('button', { class: 'rt-tab' + (vsEl.sigView === k ? ' on' : ''), type: 'button', onclick: () => { vsEl.sigView = k; [...tabs.children].forEach(x => x.classList.toggle('on', x === b)); showCtl(); draw(); } }, label);
    tabs.append(b);
  }
  showCtl();
  const plot = h('div', null, tabs, ctl, h('div', { style: 'margin-top:0.3rem' }, cv), plotSaveRow(cv));
  panel.append(plot);
  const rows = h('div', { class: 'rt-readout' });
  panel.append(rows);
  let sig = '', had = null;
  const LOOP_ROW = ['Servo\u2019s loop', 'being worked out\u2026'];
  const putRows = r => { const s2 = JSON.stringify(r); if (s2 !== sig) { sig = s2; rows.replaceChildren(h('dl', null, ...r.flatMap(([a, b, late]) => [h('dt', null, a), h('dd', late ? { class: 'rt-late' } : null, b)]))); } };
  bindSync(cv, () => {
    const S = pdSignalAll(el), f = v => Math.abs(v) >= 0.01 || v === 0 ? String(+v.toPrecision(4)) : v.toExponential(3), u = S.unit === 'A' ? ' A' : ' V';
    // (nothing read, or not worked out: that and why, and no flat line drawn or 0 given as if it were a reading)
    const no = S.refused || S.notDone;
    // (still being worked out: what it read before stays, dimmed; with nothing before, no plot and no 0)
    if (unread(S) && !no) {
      const before = plot.hidden || !had ? [] : had;
      if (!before.length) plot.hidden = true; else draw();
      putRows([['DC', 'being worked out\u2026'], ...before.filter(q => q[0] !== 'DC' && q[0] !== LOOP_ROW[0]).map(([a, b]) => [a, b, true])]);
      return;
    }
    plot.hidden = !!no;
    const r = no ? [['DC', S.refused ? 'not read in ' + LIGHT_NAMES[lightMode()] : 'not worked out'], ...(S.apart ? [] : [['Why', no[0].toUpperCase() + no.slice(1)]])] : [['DC', fmtMw(S.dc) + ', ' + f(clamp(S.Vdc, -S.vmax, S.vmax)) + u + (Math.abs(S.Vdc) > S.vmax ? ', at its limit' : '')]];
    if (no) { had = null; putRows(r); return; }
    if (S.driven) r.push(['Modulated', 'by what drives the light on the bench (the tones below)']);
    // the strongest, in order of frequency
    const top = S.tones.slice().sort((a, b) => b.V - a.V).slice(0, 8).sort((a, b) => a.f - b.f);
    for (const t of top) r.push([(t.incoh || !S.driven ? 'Beat at ' : 'At ') + fmtHzApart(t.f, top.map(q => q.f)), fmtMw(t.amp) + ' amplitude, ' + f(t.V) + u + (t.incoh ? ' (two lasers: phase wanders, line of both)' : ', phase ' + (t.phV / deg).toFixed(1) + '\u00b0')]);
    if (S.tones.length > 8) r.push(['', (S.tones.length - 8) + ' more']);
    if (S.mixer !== undefined) r.push(['Mixer output', f(S.mixer) + ' V']);
    if (S.noise) {
      const N = S.noise, big = Object.entries(N.parts).sort((a, b) => b[1] - a[1])[0];
      if (N.ase > 0) r.push(['Broadband light (ASE, LEDs) reaching it', fmtMw(N.ase) + ' (in the DC)']);
      r.push(['Noise', f(N.V) + ' V rms over a noise bandwidth of ' + fmtHz(S.Bn) + ' (\u03c0/2 \u00d7 ' + fmtHz(S.B) + '), mostly ' + { shot: 'shot noise', thermal: 'the gain resistor\u2019s', sigAse: 'signal\u2013ASE beat', aseAse: 'ASE\u2013ASE beat', amp: 'the amplifier\u2019s' }[big[0]]]);
      if (N.sat || N.snr !== null) r.push(['Signal to noise', N.sat ? 'none: at its limit' : N.snr.toFixed(1) + ' dB (electrical, DC signal)']);
    }
    had = r;
    putRows(held() ? [LOOP_ROW, ...r.map(([a, b]) => [a, b, true])] : r);
    draw();
  });
  panel.append(helpLine('The beat between two frequencies, demodulated into an error signal.', ['Light of one laser at two frequencies (shifted by an AOM, or an EOM\u2019s sidebands) beats at their difference; the amplifier passes each beat through its bandwidth. The mixer multiplies the output by a cosine at the demodulation frequency and phase and keeps what averages out steady: with an EOM\u2019s drive frequency, off a cavity\u2019s reflection, that is the Pound\u2013Drever\u2013Hall error signal. The spectrum and oscilloscope are the electronics\u2019 own, on this output: the spectrum each tone at its rms level over the noise in the resolution bandwidth; the oscilloscope, which has a bandwidth of 100 MHz, in Normal a few periods of the slowest tone by itself (or the span set), tones too fast for it filling a band, with \u00b11\u03c3 of noise; in Roll the output as the sweeps play, so slow changes (a mirror scanning, a wavelength tuning) show as they happen. Leave a setting blank for auto.'], 'note', 'margin-top:0.4rem'));
}

