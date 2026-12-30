import { project, history, future, setHistory, setFuture } from '../state/project.js';
import { CLOCK, clockT, setClockT } from '../state/clock.js';
import { getEl, selected } from '../state/elements.js';
import { getPath, setParam } from '../state/params.js';
import { benchName } from '../state/tabs.js';
import { fmtNum } from '../core/format.js';
import { gifStart, gifFrame, gifEnd } from '../core/gif.js';
import { videoCodecs, videoFrames, writeMp4, writeWebm } from '../core/video-file.js';
import { setExporting, traceScene } from '../engines/trace.js';
import { traceLater } from '../page/workers.js';
import { DPR, H, W, ctx, render, requestRender, setCtx, setDPR, benchBg } from '../ui/render.js';
import { V3D } from '../ui/view3d.js';
import { benchBox, mainPanel, panelInto, showSide, syncPanel, twoSided, vs } from '../ui/panel.js';
import { updateReadoutsIn } from '../ui/readouts.js';
import {
  allSweeps, playStepsOf, fieldRendered, isPlaying, pause, play, playAll, playing, renderedPeriod, setSweepT,
  sampleShown, stepValue, sweepHolding, sweepJob
} from '../ui/sweeps.js';
import { downloadFile, markUnsaved, safeFileName, toast, unsaved, updateUndoButtons } from '../ui/actions.js';
import { settingName } from '../ui/sweeps-window.js';
import { accountGate, needMark } from '../../../shared/ui/pro.js';
import { h } from '../../../shared/ui/dom.js';
import { track } from '../../../shared/io/usage.js';

/* ==========================================================================
   Video and GIF: the 2D bench or the 3D view recorded, for a set time as it stands (and plays), or a sweep one frame a
   step, so a sweep becomes a clip. WebM and MP4 by the browser's VideoEncoder, each frame at its own time, in a file
   written by core/video-file.js (where a browser has no VideoEncoder, by its MediaRecorder from a canvas); a GIF by
   core/gif.js. File › Export › Video or GIF…, and a sweep's Record this sweep.
   A recording changes nothing: a sweep recorded steps through the very steps the play does (stepValue, the same
   arithmetic as ui/optimise.js tick, so each step's trace, field and light are the ones the sweep's store keeps), each
   frame taken once its step is drawn in full; afterwards every swept setting, the sweeps' clock, what was playing and
   the Undo list are as they were. Stop asks whether what was recorded is saved or discarded. The page has its turn at every frame, however long one
   takes to draw, so the count is seen and Stop answers; and a file is saved only when the frames in it, counted by
   reading it back, are the frames taken.
   ========================================================================== */

/* the recording under way: while it steps a sweep, the play's own clock (ui/optimise.js tick) waits for it */
export const REC = { on: false, stepping: false, stop: false, bar: null };
export const recHolds = () => REC.stepping;

const VID_KEY = 'jek-rt-video';
export const VIDEO_DEFAULTS = { view: '2d', mode: 'time', fmt: 'webm', width: 960, scale: 1, fps: 24, seconds: 5, from: 1, to: 0, readouts: false, label: true };
const VIDEO_TYPES = { webm: ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'], mp4: ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4'] };
/* the browser's own recorder's type for a format, or null where it cannot record it */
export function videoType(fmt) {
  if (fmt === 'gif') return 'image/gif';
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return null;
  return (VIDEO_TYPES[fmt] || []).find(t => MediaRecorder.isTypeSupported(t)) || null;
}
/* what the browser's encoder is asked for a clip of this size and frame rate, or null where it has none that can */
async function encoderFor(fmt, w, h, fps) {
  if (fmt === 'gif' || typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
  for (const { codec, kind } of videoCodecs(fmt, w, h, fps)) {
    const config = { codec, width: w, height: h, framerate: fps, bitrate: videoBits(w, h, fps), latencyMode: 'quality', ...(kind === 'avc' ? { avc: { format: 'avc' } } : {}) };
    try { if ((await VideoEncoder.isConfigSupported(config)).supported) return { config, kind }; } catch (err) { /* not that one */ }
  }
  return null;
}
const videoBits = (w, h, fps) => Math.round(Math.min(40e6, Math.max(1e6, w * h * fps * 0.15)));
/* the formats this browser can make, one way or the other: asked of its encoder as the window opens */
const canEncode = { webm: false, mp4: false };
const canMake = fmt => !!(canEncode[fmt] || videoType(fmt));
async function askEncoder() {
  let more = false;
  for (const fmt of ['webm', 'mp4']) if (!canEncode[fmt] && await encoderFor(fmt, 640, 360, 24)) { more = more || !videoType(fmt); canEncode[fmt] = true; }
  return more;
}
const even = v => Math.max(2, 2 * Math.round(v / 2));
const wait = ms => new Promise(r => setTimeout(r, ms));
const frameDone = () => new Promise(r => requestAnimationFrame(() => r()));
/* the page's turn: what it has to draw is drawn and what was pressed is answered (out of sight there is nothing to draw) */
const pageTurn = () => new Promise(r => { const t = setTimeout(r, 250); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); r(); }, 0)); });

/* the options, from what was chosen last and what is asked */
export function videoOpts(o) {
  let kept = {};
  try { kept = JSON.parse(localStorage.getItem(VID_KEY)) || {}; } catch (err) { kept = {}; }
  const q = Object.assign({}, VIDEO_DEFAULTS, kept, o || {});
  q.view = q.view === '3d' ? '3d' : '2d';
  q.mode = q.mode === 'sweep' ? 'sweep' : 'time';
  q.fmt = ['webm', 'mp4', 'gif'].includes(q.fmt) ? q.fmt : 'webm';
  q.width = Math.max(64, Math.min(3840, Math.round(+q.width) || 960));
  q.scale = +q.scale === 2 ? 2 : 1;
  q.fps = Math.max(0.1, Math.min(q.fmt === 'gif' ? 50 : 60, +(+q.fps).toPrecision(4) || 24));
  q.seconds = Math.max(0.5, Math.min(120, +q.seconds || 5));
  q.from = Math.max(1, Math.round(+q.from) || 1);
  q.to = Math.max(0, Math.round(+q.to) || 0);
  q.readouts = !!q.readouts; q.label = q.label !== false;
  return q;
}
function videoKeep(q) {
  // (a sweep's frame rate is the sweep's own, or typed for this clip alone: the one kept is a set time's)
  try { const { sweep, ownRate, ...k } = q; if (q.mode === 'sweep') k.fps = videoOpts().fps; localStorage.setItem(VID_KEY, JSON.stringify(k)); } catch (err) { /* this visit only */ }
}

/* the sweeps a recording steps: the one asked for, else those playing, else every sweep on the bench */
function sweepList(q) {
  if (q.sweep) { const el = getEl(q.sweep.id); return el && el.sweeps && el.sweeps[q.sweep.path] ? [[el, q.sweep.path]] : []; }
  const on = [...playing.values()].map(p => [getEl(p.id), p.path]).filter(([e, p]) => e && e.sweeps && e.sweeps[p]);
  return on.length ? on : allSweeps();
}
/* how many steps a cycle the sweep plays on (its rendered field's, or its own) */
export function sweepStepsOf(q) {
  const list = sweepList(q);
  if (!list.length) return 0;
  const [el, path] = list[0];
  return fieldRendered && renderedPeriod() ? fieldRendered.n : playStepsOf(el.sweeps[path]);
}

/* the rate that plays a sweep's clip as the bench plays the sweep: its steps a second */
function sweepRate(q) {
  const list = sweepList(q), P = renderedPeriod();
  if (!list.length) return 0;
  return CLOCK.rate * (fieldRendered && P ? fieldRendered.n / P : sweepStepsOf(q) * list[0][0].sweeps[list[0][1]].freq);
}

/* ---- a frame: the bench (2D, drawn again at the size asked) or the 3D view, with the step's label and the readouts ---- */
function viewSize(q) {
  const s = q.view === '3d' ? V3D.size() : null;
  return s || [W, H];
}
function frameSize(q) {
  const [vw, vh] = viewSize(q), w = even(q.width * q.scale), hgt = even(q.width * q.scale * vh / vw);
  return { w, h: hgt, k: w / vw };
}
let scratch = null;
function drawView(q, c, F) {
  c.fillStyle = benchBg(); c.fillRect(0, 0, F.w, F.h);
  if (q.view === '3d' && V3D.snap(c, F.w, F.h, F.k)) return;
  // the bench drawn again into a canvas of the size asked, as an export draws it (without the handles)
  if (!scratch) scratch = document.createElement('canvas');
  if (scratch.width !== F.w || scratch.height !== F.h) { scratch.width = F.w; scratch.height = F.h; }
  const sc = scratch.getContext('2d'), keep = ctx, dpr = DPR;
  sc.setTransform(1, 0, 0, 1, 0, 0); sc.clearRect(0, 0, F.w, F.h);
  setCtx(sc); setDPR(F.k); setExporting(true);
  try { render(); } finally { setCtx(keep); setDPR(dpr); setExporting(false); }
  c.drawImage(scratch, 0, 0);
}
/* the rows of the selected part's Readout with its panel open on its Setup: a Readout made once, out of sight, and kept up to
   date */
let outBox = null, outFor = '';
function readOut() {
  const el = selected();
  if (!el || !twoSided(el)) return null;
  if (outFor !== el.id) {
    const t = vs(el).screenTab;
    outBox = document.createElement('div'); outFor = el.id;
    try { showSide(el, 'read'); panelInto(outBox, el); } finally { vs(el).screenTab = t; }
  }
  updateReadoutsIn(outBox, el);
  return outBox.querySelector('[data-readout] dl');
}
/* the readout of the part whose panel is open (or the bench's), as its rows */
function readoutRows() {
  for (const p of [mainPanel, benchBox]) {
    if (!p || p.style.display === 'none') continue;
    let dl = p.querySelector('[data-readout] dl');
    if (!dl && p === mainPanel) dl = readOut();
    if (!dl) continue;
    const dt = [...dl.querySelectorAll('dt')], dd = [...dl.querySelectorAll('dd')];
    const rows = dt.map((d, i) => [d.textContent.trim(), (dd[i] ? dd[i].textContent : '').trim()]).filter(r => r[0]);
    if (rows.length) return rows;
  }
  return [];
}
/* the line naming what the sweeps are at: each swept setting and its value, and in a sweep, the step */
function stepLabel(list, step) {
  const parts = list.map(([el, path]) => el.name + ': ' + settingName(el, path) + ' = ' + fmtNum(getPath(el, path)));
  if (step) parts.push('step ' + step.i + ' of ' + step.n);
  return parts.join(' \u00b7 ');
}
function overlay(c, F, label, rows) {
  const px = Math.max(11, Math.round(F.h / 42)), pad = Math.round(px * 0.6), lh = Math.round(px * 1.35);
  c.save();
  c.textBaseline = 'top';
  const box = (x, y, w, hh) => { c.fillStyle = 'rgba(16, 20, 23, 0.72)'; c.fillRect(x, y, w, hh); };
  if (rows.length) {
    c.font = px + 'px ui-monospace, Menlo, Consolas, monospace';
    const shown = rows.slice(0, 12).map(([a, b]) => { const t = a + '  ' + b; return t.length > 90 ? t.slice(0, 89) + '\u2026' : t; });
    const w = Math.min(F.w - 2 * pad, Math.max(...shown.map(t => c.measureText(t).width)) + 2 * pad), hh = shown.length * lh + 2 * pad;
    box(pad, pad, w, hh);
    c.fillStyle = '#f3efe6';
    shown.forEach((t, i) => c.fillText(t, 2 * pad, 2 * pad + i * lh, w - 2 * pad));
  }
  if (label) {
    c.font = '600 ' + px + 'px system-ui, sans-serif';
    const w = Math.min(F.w - 2 * pad, c.measureText(label).width + 2 * pad), y = F.h - lh - 3 * pad;
    box(pad, y, w, lh + 2 * pad);
    c.fillStyle = '#f3efe6';
    c.fillText(label, 2 * pad, y + pad, w - 2 * pad);
  }
  c.restore();
}

/* ---- the encoders. Each takes frames (add) at the place each has in the clip, counted in 1/fps from its start: a frame
   is shown until the next one's place, the last until `end`. frames: how many it has taken ---- */
function gifSink(F, q) {
  const G = gifStart(F.w, F.h), cs = () => Math.max(2, Math.round(100 / q.fps));
  let held = null, taken = 0;                                          // (a GIF's frame says how long it is shown, known once the next has come)
  const put = next => { if (held) gifFrame(G, held.px, cs() * Math.max(1, next - held.at)); held = null; };
  return {
    type: 'image/gif', ext: 'gif',
    async add(c, at) { put(at); held = { px: c.getContext('2d').getImageData(0, 0, F.w, F.h).data, at }; taken++; },
    async end(at) { put(at); return new Blob([gifEnd(G)], { type: 'image/gif' }); },
    get frames() { return taken; },
  };
}
/* the browser's VideoEncoder: a frame is handed over with its time, and no more is drawn while the encoder is behind; the
   file round what it gives back is written at the end (core/video-file.js) */
function codecSink(F, q, c, E) {
  const got = [], places = new Map();
  let taken = 0, meta = null, bad = null, lastKey = -Infinity;
  const enc = new VideoEncoder({
    output: (chunk, m) => { if (m && m.decoderConfig) meta = m.decoderConfig; const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data); got.push({ data, key: chunk.type === 'key', t: places.get(chunk.timestamp) / q.fps }); },
    error: e => { bad = e; },
  });
  enc.configure(E.config);
  return {
    type: 'video/' + q.fmt, ext: q.fmt,
    async add(_, at) {
      while (!bad && enc.encodeQueueSize > 1) await wait(2);
      if (bad) throw bad;
      const us = Math.round(at * 1e6 / q.fps), f = new VideoFrame(c, { timestamp: us }), key = at - lastKey >= 2 * q.fps;       // a key frame every 2 s, so the clip can be sought in
      if (key) lastKey = at;
      places.set(us, at);
      try { enc.encode(f, { keyFrame: key }); } finally { f.close(); }
      taken++;
    },
    async end(at) {
      if (!taken) { enc.close(); return null; }
      await enc.flush(); enc.close();
      if (bad) throw bad;
      const o = { codec: E.kind, w: F.w, h: F.h, frames: got, seconds: at / q.fps, colour: meta && meta.colorSpace, config: meta && meta.description && new Uint8Array(ArrayBuffer.isView(meta.description) ? meta.description.buffer.slice(meta.description.byteOffset, meta.description.byteOffset + meta.description.byteLength) : meta.description) };
      return new Blob(q.fmt === 'mp4' ? writeMp4(o) : writeWebm(o), { type: 'video/' + q.fmt });
    },
    drop() { try { enc.close(); } catch (err) { /* closed by its own error */ } },
    get frames() { return taken; },
  };
}
/* MediaRecorder, for a browser without VideoEncoder, runs in real time: each frame is held for its time in the clip, and
   while the next is drawn the recorder is paused. It says nothing of a frame it did not take: the file is counted after */
function mediaSink(F, q, c, type) {
  const stream = c.captureStream(0), trk = stream.getVideoTracks()[0], chunks = [];
  const mr = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: videoBits(F.w, F.h, q.fps) });
  mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  let taken = 0, began = null;
  return {
    type: type.split(';')[0], ext: q.fmt,
    async add() {
      if (!began) { began = new Promise(r => { mr.onstart = r; setTimeout(r, 1000); }); mr.start(); await began; }
      else if (mr.state === 'paused') mr.resume();
      if (trk.requestFrame) trk.requestFrame();
      taken++;
      await pageTurn();                                                // (the stream passes a canvas's frame on as the page is drawn)
      await wait(1000 / q.fps);
      if (mr.state === 'recording') mr.pause();
    },
    end() {
      return new Promise(resolve => {
        if (!taken) { trk.stop(); resolve(null); return; }
        mr.onstop = () => { trk.stop(); resolve(new Blob(chunks, { type: type.split(';')[0] })); };
        if (mr.state === 'paused') mr.resume();
        if (mr.state === 'inactive') mr.onstop(); else mr.stop();
      });
    },
    drop() { try { trk.stop(); if (mr.state !== 'inactive') mr.stop(); } catch (err) { /* it had stopped */ } },
    get frames() { return taken; },
  };
}

/* ---- the bar while it records: how far, and Stop ---- */
function recBar(text) {
  if (!REC.bar) {
    REC.bar = h('div', { class: 'rt-recbar', role: 'status', 'aria-live': 'polite' }, h('span', { class: 'rt-recdot', 'aria-hidden': 'true' }), h('span', { class: 'rt-rectext' }),
      h('button', { class: 'rt-btn', type: 'button', id: 'recStop', onclick: () => { REC.stop = true; } }, 'Stop'));
    document.body.append(REC.bar);
  }
  REC.bar.querySelector('.rt-rectext').textContent = text;
}
function recBarGone() { if (REC.bar) { REC.bar.remove(); REC.bar = null; } }

/* a recording stopped: the clip so far saved, or discarded. Only Discard loses it: Escape, or the question closed any other
   way, saves it */
let keepDlg = null;
function askKeep(frames, seconds) {
  if (!keepDlg) {
    keepDlg = h('dialog', { class: 'rt-dialog', id: 'recKeepDialog', 'aria-labelledby': 'recKeepTitle' },
      h('h2', { id: 'recKeepTitle' }, 'Recording stopped'),
      h('p', null),
      h('div', { class: 'rt-actions' },
        h('button', { class: 'rt-btn', type: 'button', id: 'recDiscard', onclick: () => keepDlg.close('discard') }, 'Discard'),
        h('button', { class: 'rt-btn primary', type: 'button', id: 'recKeep', autofocus: '', onclick: () => keepDlg.close('save') }, 'Save the clip so far')));
    document.body.append(keepDlg);
  }
  keepDlg.querySelector('p').textContent = 'It has ' + frames + (frames === 1 ? ' frame' : ' frames') + ', ' + fmtNum(+seconds.toPrecision(3)) + ' s. Escape saves it too.';
  keepDlg.returnValue = '';
  return new Promise(r => { keepDlg.addEventListener('close', () => r(keepDlg.returnValue !== 'discard'), { once: true }); keepDlg.showModal(); });
}

/* a step drawn in full: its trace (not one catching up in the background), its field and screens, its particles' light */
async function stepReady(limitMs) {
  const t0 = performance.now();
  for (;;) {
    render();
    await frameDone();
    if (!traceLater() && sampleShown()) return true;
    if (REC.stop || performance.now() - t0 > limitMs) return false;
  }
}

/* File › Export › Video or GIF…'s Record, and a sweep's Record this sweep: the clip made and saved. Returns the file's name,
   or null. q: videoOpts' options, sweep { id, path } for one sweep, and ownRate: the frame rate is the sweep's own. */
export async function recordVideo(o) {
  if (o && o.fmt === 'gif' ? !accountGate('export a GIF') : !accountGate('export a video')) return null;
  if (REC.on) { toast('A recording is already under way', true); return null; }
  const q = videoOpts(o);
  if (q.view === '3d' && !V3D.size()) q.view = '2d';
  const list = q.mode === 'sweep' ? sweepList(q) : [];
  if (q.mode === 'sweep' && !list.length) { toast('There is no sweep on this bench to record', true); return null; }
  REC.on = true; REC.stop = false;
  recBar('Getting ready\u2026');
  let sink = null, blob = null, ran = null, err = null, held = 0;
  try {
    await pageTurn();                                                  // the window closed and the bar in sight before anything is drawn
    const F = frameSize(q), E = await encoderFor(q.fmt, F.w, F.h, q.fps), type = videoType(q.fmt);
    if (!E && !type) { toast('This browser cannot record ' + q.fmt.toUpperCase() + ' at ' + F.w + ' \u00d7 ' + F.h + ': choose another format or a smaller width', true); return null; }
    videoKeep(q);
    const c = h('canvas', { width: String(F.w), height: String(F.h) }), c2 = c.getContext('2d', { willReadFrequently: q.fmt === 'gif' });
    sink = q.fmt === 'gif' ? gifSink(F, q) : E ? codecSink(F, q, c, E) : mediaSink(F, q, c, type);
    ran = q.mode === 'sweep' ? await recordSweep(q, list, F, c2, sink) : await recordTime(q, F, c2, sink);
    if (sink.frames) { recBar('Writing the file\u2026'); await pageTurn(); }
    blob = await sink.end(ran.end);
    // the file read back: saved only with every frame that was taken in it
    if (blob && q.fmt !== 'gif') held = videoFrames(new Uint8Array(await blob.arrayBuffer()));
  } catch (e) { err = e; if (sink && sink.drop) sink.drop(); } finally { REC.on = false; REC.stepping = false; REC.stop = false; recBarGone(); }
  if (err) { toast('The recording could not be made: ' + err.message + (q.fmt === 'gif' ? '' : '. A GIF is made without the browser\u2019s encoder: try that'), true); return null; }
  if (!blob || !sink.frames) { toast('Nothing was recorded'); return null; }
  if (q.fmt !== 'gif' && held !== sink.frames) { toast('Not saved: the browser\u2019s recorder kept ' + held + ' of the ' + sink.frames + ' frames. Choose GIF, which keeps every one', true); return null; }
  if (ran.stopped && !(await askKeep(sink.frames, ran.end / q.fps))) { toast('Recording discarded'); return null; }
  const name = safeFileName(project.name) + (project.benches.length > 1 ? ' - ' + safeFileName(benchName(project.tab)) : '') + (q.mode === 'sweep' ? ' - sweep' : '') + '.' + sink.ext;
  downloadFile(name, blob);
  track('video', q.fmt + '.' + q.mode + '-' + q.view);
  toast('Saved ' + name + ' (' + sink.frames + (sink.frames === 1 ? ' frame' : ' frames') + (ran.stopped ? ', stopped early' : ran.slow ? ' in ' + fmtNum(q.seconds) + ' s: the bench is slower to draw than ' + q.fps + ' a second, and a smaller width is quicker' : '') + ')');
  return name;
}

/* for a set time: a frame each 1/fps of the clock on the wall, the bench as it stands then (sweeps playing play on). Where
   drawing one takes longer than that, the frames due meanwhile are not taken and the last is shown through them, so what
   moves still moves at its own speed and the clip is as long as was asked. Returns { stopped, end (where the clip ends, in
   1/fps), slow (some were not taken) } */
async function recordTime(q, F, c, sink) {
  const n = Math.max(1, Math.round(q.seconds * q.fps)), list = [...playing.values()].map(p => [getEl(p.id), p.path]).filter(([e]) => e);
  const t0 = performance.now();
  let i = 0, end = 0, seen = t0, slow = false;
  while (i < n && !REC.stop) {
    recBar('Recording: ' + fmtNum(+(i / q.fps).toFixed(1)) + ' of ' + fmtNum(q.seconds) + ' s, ' + (sink.frames + 1) + (sink.frames ? ' frames' : ' frame'));
    drawView(q, c, F);
    overlay(c, F, q.label && list.length ? stepLabel(list) : '', q.readouts ? readoutRows() : []);
    await sink.add(c.canvas, i);
    end = i + 1;
    // the page has its turn, then the next frame is waited for, or if that is past, the one due now
    if (performance.now() - seen > 50) { await pageTurn(); seen = performance.now(); }
    const next = Math.max(end, Math.floor((performance.now() - t0) * q.fps / 1000));
    slow = slow || Math.min(next, n) > end;
    i = next;
    await wait(Math.max(0, t0 + i * 1000 / q.fps - performance.now()));
  }
  return { stopped: i < n, end: i < n ? end : n, slow };
}

/* a sweep, a frame a step: played (its field rendered first, where the bench shows it), then held while each step from
   q.from to q.to is set as the play sets it, drawn in full and taken; then everything put back */
async function recordSweep(q, list, F, c, sink) {
  const before = new Set(playing.keys()), saved = list.map(([el, path]) => getPath(el, path)), t0 = clockT;
  const hist = history.length, fut = future.slice(), uns = unsaved;
  let stopped = false, taken = 0;
  try {
    recBar('Getting the sweep ready\u2026');
    if (q.sweep) { if (!isPlaying(list[0][0], list[0][1])) play(list[0][0], list[0][1]); }
    else if (!playing.size) playAll();
    // its field rendered for every step first (a render held too), as the play has it
    while (sweepJob || sweepHolding()) { if (REC.stop) return { stopped: true, end: 0 }; await wait(50); }
    if (!playing.size) throw new Error('the sweep did not start');
    REC.stepping = true;
    const P = renderedPeriod(), on = [...playing.values()].map(p => [getEl(p.id), p.path]).filter(([e, p]) => e && e.sweeps && e.sweeps[p]);
    const sw0 = list[0][0].sweeps[list[0][1]], n = P ? fieldRendered.n : playStepsOf(sw0), dt = P ? P / n : 1 / (n * sw0.freq);
    const { from, to, total } = stepsAsked(q, n);
    if (q.ownRate) q.fps = videoOpts({ fmt: q.fmt, fps: CLOCK.rate / dt }).fps;     // (sweeps rendered together share a cycle, known only now)
    for (let s = from; s <= to; s++) {
      if (REC.stop) { stopped = true; break; }
      const i = s - 1, t = i * dt;
      recBar('Recording: step ' + s + ' (' + (s - from + 1) + ' of ' + total + ')');
      // each sweep at this step, as ui/optimise.js tick sets it at this point of the clock
      for (const [el, path] of on) {
        const sw = el.sweeps[path];
        if (P) setParam(el, path, stepValue(sw, ((i % n) + n) % n, n, P));
        else { const m = playStepsOf(sw), own = Math.round(t * m * sw.freq); setParam(el, path, stepValue(sw, ((own % m) + m) % m, m, 1 / sw.freq)); }
      }
      setSweepT(t); CLOCK.at = P ? (((i % n) + n) % n) * P / n / CLOCK.rate : null;      // (the slow drives with it)
      traceScene(); syncPanel();
      if (!(await stepReady(30000)) && REC.stop) { stopped = true; break; }
      drawView(q, c, F);
      overlay(c, F, q.label ? stepLabel(on, { i: ((i % n) + n) % n + 1, n }) : '', q.readouts ? readoutRows() : []);
      await sink.add(c.canvas, taken++);
      await pageTurn();
    }
  } finally {
    REC.stepping = false;
    // as it was: what was not playing stops, every swept setting and the clock back, no Undo step added
    for (const [el, path] of allSweeps()) if (!before.has(el.id + '|' + path) && isPlaying(el, path)) pause(el, path);
    list.forEach(([el, path], k) => { if (getEl(el.id)) setParam(el, path, saved[k]); });
    setClockT(t0); CLOCK.at = null;
    if (history.length > hist) { setHistory(history.slice(0, hist)); setFuture(fut); markUnsaved(uns); updateUndoButtons(); }
    traceScene(); syncPanel(); requestRender();
  }
  return { stopped, end: taken };
}

/* ---- the dialog ---- */
let vidDlg = null, vidSweep = null, vidRate = 0;       // (vidRate: the frame rate typed for a sweep's clip, 0 for the sweep's own)
/* the steps asked for of a sweep of n a cycle: the first, the last and how many (up to twenty cycles) */
function stepsAsked(q, n) {
  const from = Math.min(q.from, 20 * n), to = q.to > 0 ? Math.max(from, Math.min(q.to, from + 20 * n)) : from + n - 1;
  return { from, to, total: to - from + 1 };
}
const VID_FIELDS = [
  ['view', 'Record', () => [['2d', 'The 2D bench'], V3D.size() ? ['3d', 'The 3D view'] : ['3d', 'The 3D view (open it first)', true]]],
  ['mode', 'For', () => [['time', 'A set time'], ...(sweepList({ sweep: vidSweep }).length ? [['sweep', 'A sweep, a frame a step']] : [])]],
  ['seconds', 'Length (s)', 'num', q => q.mode === 'time'],
  ['from', 'From step', 'num', q => q.mode === 'sweep'],
  ['to', 'To step', 'num', q => q.mode === 'sweep'],
  ['fmt', 'Format', () => [['webm', 'WebM'], ...(canMake('mp4') ? [['mp4', 'MP4']] : []), ['gif', 'GIF']]],
  ['width', 'Width (px)', 'num'],
  ['scale', 'Scale', () => [[1, '1\u00d7'], [2, '2\u00d7']]],
  ['fps', 'Frame rate (a second)', 'num'],
  ['label', 'The sweep\u2019s step label', 'tick'],
  ['readouts', 'The readouts', 'tick'],
];
function vidFill() {
  const q = videoOpts(vidSweep ? { mode: 'sweep', sweep: vidSweep } : null), box = vidDlg.querySelector('.rt-vidopts');
  if (q.fmt !== 'gif' && !canMake(q.fmt)) q.fmt = 'gif';
  if (q.mode === 'sweep') q.fps = videoOpts({ fmt: q.fmt, fps: vidRate || sweepRate(q) }).fps;
  box.replaceChildren();
  for (const [key, label, kind, when] of VID_FIELDS) {
    if (when && !when(q)) continue;
    let field;
    if (kind === 'num') {
      field = h('input', { type: 'text', inputmode: 'decimal', 'data-key': key, value: key === 'to' && !q.to ? '' : String(q[key]), placeholder: key === 'to' ? String((q.from || 1) + Math.max(1, sweepStepsOf(q)) - 1) : '' });
      field.addEventListener('input', () => { if (key === 'fps' && q.mode === 'sweep') vidRate = Math.max(0, +field.value || 0); vidNote(); });
      field.addEventListener('change', () => { const s = vidState(); s[key] = field.value.trim() === '' ? 0 : +field.value; videoKeep(videoOpts(s)); vidFill(); });
    } else if (kind === 'tick') {
      field = h('input', { type: 'checkbox', 'data-key': key, checked: q[key] ? '' : null });
      field.addEventListener('change', () => { const s = vidState(); s[key] = field.checked; videoKeep(videoOpts(s)); });
    } else {
      const choices = kind();
      if (!choices.some(c => !c[2] && String(c[0]) === String(q[key]))) q[key] = choices[0][0];
      field = h('select', { 'data-key': key, 'aria-label': label });
      for (const [v, t, off] of choices) field.append(h('option', { value: String(v), disabled: off ? '' : null, selected: String(q[key]) === String(v) ? '' : null }, t));
      field.addEventListener('change', () => { const s = vidState(); s[key] = field.value; if (key === 'mode') s.fps = videoOpts().fps; videoKeep(videoOpts(s)); vidFill(); });
    }
    box.append(h('label', { class: 'rt-figrow' + (kind === 'tick' ? ' rt-vidtick' : '') }, h('span', null, label), field));
  }
  vidNote();
}
/* the clip as the boxes ask for it: its size, its frames and how long it plays, kept to what is typed as it is */
function vidNote() {
  const q = videoOpts(vidState()), F = frameSize(q), n = q.mode === 'sweep' ? sweepStepsOf(q) : 0, N = n ? stepsAsked(q, n).total : 0, plays = +(N / q.fps).toPrecision(3), bench = n ? +(N / sweepRate(q)).toPrecision(3) : 0;
  vidDlg.querySelector('.rt-vidnote').textContent = F.w + ' \u00d7 ' + F.h + ' pixels' +
    (n ? '; the sweep plays on ' + n + ' steps a cycle, each recorded once it is drawn in full' + (vidSweep ? '' : ' (the sweeps playing, or every sweep)') + ': ' + N + (N === 1 ? ' frame' : ' frames') + ', which play in ' + plays + ' s, ' + (plays === bench ? 'as on the bench' : 'against ' + bench + ' s on the bench') : '; ' + Math.max(1, Math.round(q.seconds * q.fps)) + ' frames') + '.';
}
/* the options as the dialog shows them */
function vidState() {
  const s = Object.assign({}, videoOpts(vidSweep ? { mode: 'sweep', sweep: vidSweep } : null));
  for (const f of vidDlg.querySelectorAll('[data-key]')) s[f.dataset.key] = f.type === 'checkbox' ? f.checked : f.value;
  if (vidSweep) s.sweep = vidSweep;
  s.ownRate = s.mode === 'sweep' && !vidRate;
  return s;
}
/* the dialog, for the bench, or for one sweep (Record this sweep) */
export function openVideo(sweep) {
  vidSweep = sweep || null; vidRate = 0;
  if (!vidDlg) {
    vidDlg = h('dialog', { class: 'rt-dialog rt-video', id: 'videoDialog', 'aria-labelledby': 'videoTitle' },
      h('h2', { id: 'videoTitle' }, 'Video or GIF'),
      h('p', null, 'The bench or the 3D view as a clip, for a set time, or a sweep a frame a step. ', h('a', { class: 'rt-link', href: '/jek/docs/jekray/data-export/#video-and-gif', target: '_blank', rel: 'noopener' }, 'How it records')),
      h('div', { class: 'rt-vidopts rt-figopts' }),
      h('p', { class: 'note rt-vidnote', 'aria-live': 'polite' }),
      h('div', { class: 'rt-actions' },
        h('button', { class: 'rt-btn', type: 'button', onclick: () => vidDlg.close() }, 'Cancel'),
        h('button', { class: 'rt-btn primary', type: 'button', id: 'videoGo', onclick: () => { const s = vidState(); vidDlg.close(); recordVideo(s); } }, 'Record')));
    needMark(vidDlg.querySelector('#videoGo'), 'account', 'export a video');
    document.body.append(vidDlg);
  }
  vidDlg.querySelector('#videoTitle').textContent = sweep ? 'Record this sweep' : 'Video or GIF';
  vidFill();
  vidDlg.showModal();
  askEncoder().then(more => { if (more && vidDlg.open) vidFill(); });
}
/* the page's wiring for this module: done once, from boot.js */
export function wireVideo() {
  const b = document.getElementById('btnExportVideo');
  if (b) b.addEventListener('click', () => openVideo(null));
}
