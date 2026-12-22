import { project, history, future, setHistory, setFuture } from '../state/project.js';
import { getEl } from '../state/elements.js';
import { getPath, setParam } from '../state/params.js';
import { benchName } from '../state/tabs.js';
import { fmtNum } from '../core/format.js';
import { gifStart, gifFrame, gifEnd } from '../core/gif.js';
import { setExporting, traceScene } from '../engines/trace.js';
import { traceLater } from '../page/workers.js';
import { DPR, H, W, ctx, render, requestRender, setCtx, setDPR, benchBg } from '../ui/render.js';
import { V3D } from '../ui/view3d.js';
import { benchBox, mainPanel, syncPanel } from '../ui/panel.js';
import {
  allSweeps, clockT, fieldFramesOf, fieldRendered, isPlaying, paramLabel, pause, play, playAll, playing, renderedPeriod,
  sampleShown, setClockT, stepValue, sweepHolding, sweepJob,
} from '../ui/sweeps.js';
import { downloadFile, markUnsaved, safeFileName, toast, unsaved, updateUndoButtons } from '../ui/actions.js';
import { accountGate, needMark } from '../../../shared/ui/pro.js';
import { h } from '../../../shared/ui/dom.js';
import { track } from '../../../shared/io/usage.js';

/* ==========================================================================
   Video and GIF: the 2D bench or the 3D view recorded, for a set time as it stands (and plays), or a sweep one frame a
   step, so a sweep becomes a clip. WebM (and MP4 where the browser has it) by the browser's own MediaRecorder from a
   canvas; a GIF by core/gif.js. File › Export › Video or GIF…, and a sweep's Record this sweep.
   A recording changes nothing: a sweep recorded steps through the very steps the play does (stepValue, the same
   arithmetic as ui/optimise.js tick, so each step's trace, field and light are the ones the sweep's store keeps), each
   frame taken once its step is drawn in full; afterwards every swept setting, the sweeps' clock, what was playing and
   the Undo list are as they were. Stop keeps what was recorded.
   ========================================================================== */

/* the recording under way: while it steps a sweep, the play's own clock (ui/optimise.js tick) waits for it */
export const REC = { on: false, stepping: false, stop: false, bar: null };
export const recHolds = () => REC.stepping;

const VID_KEY = 'jek-rt-video';
export const VIDEO_DEFAULTS = { view: '2d', mode: 'time', fmt: 'webm', width: 960, scale: 1, fps: 24, seconds: 5, from: 1, to: 0, readouts: false, label: true };
const VIDEO_TYPES = { webm: ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'], mp4: ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4'] };
/* the browser's own type for a format, or null where it cannot record it */
export function videoType(fmt) {
  if (fmt === 'gif') return 'image/gif';
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return null;
  return (VIDEO_TYPES[fmt] || []).find(t => MediaRecorder.isTypeSupported(t)) || null;
}
const even = v => Math.max(2, 2 * Math.round(v / 2));
const wait = ms => new Promise(r => setTimeout(r, ms));
const frameDone = () => new Promise(r => requestAnimationFrame(() => r()));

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
  q.fps = Math.max(1, Math.min(q.fmt === 'gif' ? 50 : 60, Math.round(+q.fps) || 24));
  q.seconds = Math.max(0.5, Math.min(120, +q.seconds || 5));
  q.from = Math.max(1, Math.round(+q.from) || 1);
  q.to = Math.max(0, Math.round(+q.to) || 0);
  q.readouts = !!q.readouts; q.label = q.label !== false;
  return q;
}
function videoKeep(q) {
  try { const { sweep, ...k } = q; localStorage.setItem(VID_KEY, JSON.stringify(k)); } catch (err) { /* this visit only */ }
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
  return fieldRendered && renderedPeriod() ? fieldRendered.n : fieldFramesOf(el.sweeps[path]);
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
/* the readout of the part whose panel is open (or the bench's), as its rows */
function readoutRows() {
  for (const p of [mainPanel, benchBox]) {
    if (!p || p.style.display === 'none') continue;
    const dl = p.querySelector('[data-readout] dl');
    if (!dl) continue;
    const dt = [...dl.querySelectorAll('dt')], dd = [...dl.querySelectorAll('dd')];
    const rows = dt.map((d, i) => [d.textContent.trim(), (dd[i] ? dd[i].textContent : '').trim()]).filter(r => r[0]);
    if (rows.length) return rows;
  }
  return [];
}
/* the line naming what the sweeps are at: each swept setting and its value, and in a sweep, the step */
function stepLabel(list, step) {
  const parts = list.map(([el, path]) => el.name + ': ' + paramLabel(path) + ' = ' + fmtNum(getPath(el, path)));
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

/* ---- the encoders: a GIF written as it goes, or the browser's MediaRecorder from the frame's canvas ---- */
function gifSink(F, q) {
  const G = gifStart(F.w, F.h), cs = Math.max(2, Math.round(100 / q.fps));
  return {
    type: 'image/gif', ext: 'gif',
    add(c) { gifFrame(G, c.getImageData(0, 0, F.w, F.h).data, cs); return Promise.resolve(); },
    async end() { return new Blob([gifEnd(G)], { type: 'image/gif' }); },
    get frames() { return G.frames; },
  };
}
/* MediaRecorder runs in real time: each frame is shown for its 1/fps, and while a sweep's next step is worked out the
   recorder is paused, so the clip keeps the frame rate however long a step takes */
function mediaSink(F, q, c, type) {
  const stream = c.captureStream(0), trk = stream.getVideoTracks()[0], chunks = [];
  const mr = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: Math.round(Math.min(40e6, Math.max(1e6, F.w * F.h * q.fps * 0.15))) });
  mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  let frames = 0, started = false;
  const live = q.mode === 'time';
  return {
    type: type.split(';')[0], ext: q.fmt,
    async add() {
      if (!started) { mr.start(); started = true; }
      else if (mr.state === 'paused') mr.resume();
      if (trk.requestFrame) trk.requestFrame();
      frames++;
      if (!live) { await wait(1000 / q.fps); mr.pause(); }
    },
    end() {
      return new Promise(resolve => {
        if (!started) { resolve(null); return; }
        mr.onstop = () => { trk.stop(); resolve(new Blob(chunks, { type: type.split(';')[0] })); };
        if (mr.state === 'paused') mr.resume();
        // (the last frame held for its time, then the recording ended)
        setTimeout(() => mr.stop(), live ? 1000 / q.fps : 0);
      });
    },
    get frames() { return frames; },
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
   or null. q: videoOpts' options, and sweep { id, path } for one sweep. */
export async function recordVideo(o) {
  if (o && o.fmt === 'gif' ? !accountGate('export a GIF') : !accountGate('export a video')) return null;
  if (REC.on) { toast('A recording is already under way', true); return null; }
  const q = videoOpts(o);
  const type = videoType(q.fmt);
  if (!type) { toast('This browser cannot record ' + q.fmt.toUpperCase() + ': choose another format', true); return null; }
  if (q.view === '3d' && !V3D.size()) q.view = '2d';
  const list = q.mode === 'sweep' ? sweepList(q) : [];
  if (q.mode === 'sweep' && !list.length) { toast('There is no sweep on this bench to record', true); return null; }
  videoKeep(q);
  const F = frameSize(q), c = h('canvas', { width: String(F.w), height: String(F.h) }), c2 = c.getContext('2d', { willReadFrequently: q.fmt === 'gif' });
  const sink = q.fmt === 'gif' ? gifSink(F, q) : mediaSink(F, q, c, type);
  REC.on = true; REC.stop = false;
  let blob = null, stopped = false, err = null;
  try {
    if (q.mode === 'sweep') stopped = await recordSweep(q, list, F, c2, sink);
    else stopped = await recordTime(q, F, c2, sink);
    blob = await sink.end();
  } catch (e) { err = e; } finally { REC.on = false; REC.stepping = false; REC.stop = false; recBarGone(); }
  if (err) { toast('The recording could not be made: ' + err.message, true); return null; }
  if (!blob || !sink.frames) { toast('Nothing was recorded'); return null; }
  const name = safeFileName(project.name) + (project.benches.length > 1 ? ' - ' + safeFileName(benchName(project.tab)) : '') + (q.mode === 'sweep' ? ' - sweep' : '') + '.' + sink.ext;
  downloadFile(name, blob);
  track('video', q.fmt + '.' + q.mode + '-' + q.view);
  toast('Saved ' + name + ' (' + sink.frames + (sink.frames === 1 ? ' frame' : ' frames') + (stopped ? ', stopped early' : '') + ')');
  return name;
}

/* for a set time: a frame each 1/fps of the clock on the wall, the bench as it stands then (sweeps playing play on) */
async function recordTime(q, F, c, sink) {
  const n = Math.max(1, Math.round(q.seconds * q.fps)), t0 = performance.now(), list = [...playing.values()].map(p => [getEl(p.id), p.path]).filter(([e]) => e);
  for (let i = 0; i < n; i++) {
    if (REC.stop) return true;
    const due = t0 + i * 1000 / q.fps, now = performance.now();
    if (due > now) await wait(due - now);
    recBar('Recording: frame ' + (i + 1) + ' of ' + n);
    drawView(q, c, F);
    overlay(c, F, q.label && list.length ? stepLabel(list) : '', q.readouts ? readoutRows() : []);
    await sink.add(c);
  }
  return false;
}

/* a sweep, a frame a step: played (its field rendered first, where the bench shows it), then held while each step from
   q.from to q.to is set as the play sets it, drawn in full and taken; then everything put back */
async function recordSweep(q, list, F, c, sink) {
  const before = new Set(playing.keys()), saved = list.map(([el, path]) => getPath(el, path)), t0 = clockT;
  const hist = history.length, fut = future.slice(), uns = unsaved;
  let stopped = false;
  try {
    recBar('Getting the sweep ready\u2026');
    if (q.sweep) { if (!isPlaying(list[0][0], list[0][1])) play(list[0][0], list[0][1]); }
    else if (!playing.size) playAll();
    // its field rendered for every step first (a render held too), as the play has it
    while (sweepJob || sweepHolding()) { if (REC.stop) return true; await wait(50); }
    if (!playing.size) throw new Error('the sweep did not start');
    REC.stepping = true;
    const P = renderedPeriod(), on = [...playing.values()].map(p => [getEl(p.id), p.path]).filter(([e, p]) => e && e.sweeps && e.sweeps[p]);
    const sw0 = list[0][0].sweeps[list[0][1]], n = P ? fieldRendered.n : fieldFramesOf(sw0), dt = P ? P / n : 1 / (n * sw0.freq);
    const from = Math.min(q.from, 20 * n), to = q.to > 0 ? Math.max(from, Math.min(q.to, from + 20 * n)) : from + n - 1, total = to - from + 1;
    for (let s = from; s <= to; s++) {
      if (REC.stop) { stopped = true; break; }
      const i = s - 1, t = i * dt;
      recBar('Recording: step ' + s + ' (' + (s - from + 1) + ' of ' + total + ')');
      // each sweep at this step, as ui/optimise.js tick sets it at this point of the clock
      for (const [el, path] of on) {
        const sw = el.sweeps[path];
        if (P) setParam(el, path, stepValue(sw, ((i % n) + n) % n, n, P));
        else { const m = fieldFramesOf(sw), own = Math.round(t * m * sw.freq); setParam(el, path, stepValue(sw, ((own % m) + m) % m, m, 1 / sw.freq)); }
      }
      setClockT(t);
      traceScene(); syncPanel();
      if (!(await stepReady(30000)) && REC.stop) { stopped = true; break; }
      drawView(q, c, F);
      overlay(c, F, q.label ? stepLabel(on, { i: ((i % n) + n) % n + 1, n }) : '', q.readouts ? readoutRows() : []);
      await sink.add(c);
    }
  } finally {
    REC.stepping = false;
    // as it was: what was not playing stops, every swept setting and the clock back, no Undo step added
    for (const [el, path] of allSweeps()) if (!before.has(el.id + '|' + path) && isPlaying(el, path)) pause(el, path);
    list.forEach(([el, path], k) => { if (getEl(el.id)) setParam(el, path, saved[k]); });
    setClockT(t0);
    if (history.length > hist) { setHistory(history.slice(0, hist)); setFuture(fut); markUnsaved(uns); updateUndoButtons(); }
    traceScene(); syncPanel(); requestRender();
  }
  return stopped;
}

/* ---- the dialog ---- */
let vidDlg = null, vidSweep = null;
const VID_FIELDS = [
  ['view', 'Record', () => [['2d', 'The 2D bench'], ...(V3D.size() ? [['3d', 'The 3D view']] : [])]],
  ['mode', 'For', () => [['time', 'A set time'], ...(sweepList({ sweep: vidSweep }).length ? [['sweep', 'A sweep, a frame a step']] : [])]],
  ['seconds', 'Length (s)', 'num', q => q.mode === 'time'],
  ['from', 'From step', 'num', q => q.mode === 'sweep'],
  ['to', 'To step', 'num', q => q.mode === 'sweep'],
  ['fmt', 'Format', () => [['webm', 'WebM'], ...(videoType('mp4') ? [['mp4', 'MP4']] : []), ['gif', 'GIF']]],
  ['width', 'Width (px)', 'num'],
  ['scale', 'Scale', () => [[1, '1\u00d7'], [2, '2\u00d7']]],
  ['fps', 'Frame rate (a second)', 'num'],
  ['label', 'The sweep\u2019s step label', 'tick'],
  ['readouts', 'The readouts', 'tick'],
];
function vidFill() {
  const q = videoOpts(vidSweep ? { mode: 'sweep', sweep: vidSweep } : null), box = vidDlg.querySelector('.rt-vidopts');
  if (!videoType(q.fmt)) q.fmt = 'gif';
  box.replaceChildren();
  for (const [key, label, kind, when] of VID_FIELDS) {
    if (when && !when(q)) continue;
    let field;
    if (kind === 'num') {
      field = h('input', { type: 'text', inputmode: 'decimal', 'data-key': key, value: key === 'to' && !q.to ? '' : String(q[key]), placeholder: key === 'to' ? String((q.from || 1) + Math.max(1, sweepStepsOf(q)) - 1) : '' });
      field.addEventListener('change', () => { const s = vidState(); s[key] = field.value.trim() === '' ? 0 : +field.value; videoKeep(videoOpts(s)); vidFill(); });
    } else if (kind === 'tick') {
      field = h('input', { type: 'checkbox', 'data-key': key, checked: q[key] ? '' : null });
      field.addEventListener('change', () => { const s = vidState(); s[key] = field.checked; videoKeep(videoOpts(s)); });
    } else {
      const choices = kind();
      if (!choices.some(c => String(c[0]) === String(q[key]))) q[key] = choices[0][0];
      field = h('select', { 'data-key': key, 'aria-label': label });
      for (const [v, t] of choices) field.append(h('option', { value: String(v), selected: String(q[key]) === String(v) ? '' : null }, t));
      field.addEventListener('change', () => { const s = vidState(); s[key] = field.value; videoKeep(videoOpts(s)); vidFill(); });
    }
    box.append(h('label', { class: 'rt-figrow' + (kind === 'tick' ? ' rt-vidtick' : '') }, h('span', null, label), field));
  }
  const F = frameSize(videoOpts(vidState())), n = q.mode === 'sweep' ? sweepStepsOf(q) : 0;
  vidDlg.querySelector('.rt-vidnote').textContent = F.w + ' \u00d7 ' + F.h + ' pixels' +
    (q.mode === 'sweep' ? '; the sweep plays on ' + n + ' steps a cycle, each recorded once it is drawn in full' + (vidSweep ? '' : ' (the sweeps playing, or every sweep)') : '; ' + Math.max(1, Math.round(q.seconds * q.fps)) + ' frames') + '.';
}
/* the options as the dialog shows them */
function vidState() {
  const s = Object.assign({}, videoOpts(vidSweep ? { mode: 'sweep', sweep: vidSweep } : null));
  for (const f of vidDlg.querySelectorAll('[data-key]')) s[f.dataset.key] = f.type === 'checkbox' ? f.checked : f.value;
  if (vidSweep) s.sweep = vidSweep;
  return s;
}
/* the dialog, for the bench, or for one sweep (Record this sweep) */
export function openVideo(sweep) {
  vidSweep = sweep || null;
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
}
/* the page's wiring for this module: done once, from boot.js */
export function wireVideo() {
  const b = document.getElementById('btnExportVideo');
  if (b) b.addEventListener('click', () => openVideo(null));
}
