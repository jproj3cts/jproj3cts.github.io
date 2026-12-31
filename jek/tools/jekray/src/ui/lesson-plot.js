import { inkA } from './render.js';

/* A graph of a guided lab's own numbers (a sweep, the readings and their line), for the side of the bench or for a report:
   on paper it is black on white, whatever the theme. */
const LESSON_INKS = ['#00769a', '#d9542b', '#7a4fa3', '#3f7d3a'];
export function lessonTicks(a, b, target = 6) {
  const raw = (b - a) / target, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 5, 10].find(q => q * p >= raw * 0.999) * p, out = [];
  for (let i = Math.ceil(a / s - 1e-9); i * s <= b + 1e-9 * s; i++) out.push(+(i * s).toPrecision(12));
  return out;
}
/* P { title, x, y (the axes' words), series [{ name, pts [[x, y]], dots, dash }] }; a point with no reading is a gap */
export function lessonPlot(P, { w = 640, h = 400, k = 3, paper = true } = {}) {
  const cv = document.createElement('canvas'), c = cv.getContext('2d'), ink = paper ? a => 'rgba(0,0,0,' + a + ')' : inkA;
  cv.width = Math.round(w * k); cv.height = Math.round(h * k); c.scale(k, k);
  if (paper) { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); }
  const fs = w > 500 ? 14 : 12, font = b => (b ? '600 ' : '') + fs + 'px "Source Sans 3", sans-serif', all = P.series.flatMap(s => s.pts).filter(q => q[1] !== null && Number.isFinite(q[1]));
  c.font = font(); c.textBaseline = 'middle';
  if (!all.length) { c.fillStyle = ink(0.7); c.textAlign = 'center'; c.fillText('No signal', w / 2, h / 2); return cv; }
  const span = (i, room) => { let a = Infinity, b = -Infinity; for (const q of all) { a = Math.min(a, q[i]); b = Math.max(b, q[i]); } const d = b - a > 1e-9 * Math.max(Math.abs(a), Math.abs(b)) ? (b - a) * room : Math.abs(a) * 0.1 || 1; return [a - d, b + d]; };
  const X = span(0, 0.02), Y = span(1, 0.07), ty = lessonTicks(...Y, h > 300 ? 6 : 4), tx = lessonTicks(...X, w > 500 ? 7 : 4);
  const word = v => String(+v.toPrecision(6)).replace('-', '−'), L = 14 + fs * 1.5 + Math.max(...ty.map(v => c.measureText(word(v)).width)), R = 18, T = P.title ? fs * 2.6 : 12, B = fs * 3.4;
  const px = v => L + (v - X[0]) / (X[1] - X[0]) * (w - L - R), py = v => h - B - (v - Y[0]) / (Y[1] - Y[0]) * (h - B - T);
  c.lineWidth = 1; c.strokeStyle = ink(0.13); c.fillStyle = ink(0.8);
  c.textAlign = 'center'; for (const v of tx) { c.beginPath(); c.moveTo(px(v), T); c.lineTo(px(v), h - B); c.stroke(); c.fillText(word(v), px(v), h - B + fs); }
  c.textAlign = 'right'; for (const v of ty) { c.beginPath(); c.moveTo(L, py(v)); c.lineTo(w - R, py(v)); c.stroke(); c.fillText(word(v), L - 6, py(v)); }
  c.strokeStyle = ink(0.6); c.strokeRect(L, T, w - L - R, h - B - T);
  c.textAlign = 'center'; c.fillText(P.x, (L + w - R) / 2, h - fs * 0.9);
  c.save(); c.translate(fs * 0.9, (T + h - B) / 2); c.rotate(-Math.PI / 2); c.fillText(P.y, 0, 0); c.restore();
  if (P.title) { c.font = font(true); c.fillText(P.title, (L + w - R) / 2, fs * 1.2, w - 20); c.font = font(); }
  P.series.forEach((s, i) => {
    const dots = s.dots || s.pts.length < 2;
    c.strokeStyle = c.fillStyle = LESSON_INKS[i % LESSON_INKS.length]; c.lineWidth = 2; c.setLineDash(s.dash ? [7, 5] : []); c.beginPath();
    let on = false; for (const [x, y] of s.pts) { if (y === null || !Number.isFinite(y)) { on = false; continue; } if (dots) { c.moveTo(px(x) + 4, py(y)); c.arc(px(x), py(y), 4, 0, 7); } else if (on) c.lineTo(px(x), py(y)); else c.moveTo(px(x), py(y)); on = true; }
    if (dots) c.fill(); else c.stroke();
    c.setLineDash([]);
    if (P.series.length > 1) { c.textAlign = 'right'; c.fillText(s.name, w - R - 10, T + fs * (1 + 1.4 * i)); }
  });
  return cv;
}
