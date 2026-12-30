import { popCoarseNow, popGridMax, popRun, popRunCard, popSliceCache, popStepCache, setPopCoarse, runTold } from './beam-tree.js';
import { fieldGpuInfo, fieldGpuPeek, fieldGpuStart, gpuDrop, gpuFault } from './field-gpu.js';

/* ---------- When the graphics card is used, and when it is believed ----------
   A field run asked for on the card (engines/field-gpu.js) is the processor's where the card is not there, not quicker,
   or not to be trusted. A card can fail aloud (its driver restarted, its device lost) or without a word (memory run
   out, a pass its driver gets wrong), so:
   - a run the card fails, or that leaves a number that is none, is worked out again on the processor;
   - the first run a card does is checked: the same bench on a coarse grid, on the card and on the processor, must be
     the same light, or the processor's is taken;
   - a card that has failed CARD_FAILS times is left alone until the page is opened again. */
const CARD_FAILS = 2, CARD_OFF = 0.05, CARD_DARK = 1e-9, CARD_CHECK_N = 128, CARD_WAIT_MS = 500;
const TRUST = { fails: 0, proved: null, why: '' };           // (proved: the device that has been checked, by its info)
/* (tests) a card that goes wrong: 'lost', its device gone part way; 'wrong', its light in the wrong places */
let cardHurt = '';
export function setCardHurt(k) { cardHurt = k || ''; TRUST.fails = 0; TRUST.proved = null; TRUST.why = ''; }
export const cardTrust = () => ({ fails: TRUST.fails, proved: !!TRUST.proved, why: TRUST.why });

/* Whether a run goes to the card. want: the page's choice, 'card', or 'auto', whichever is likely quicker; step: it is a
   sweep's step. On 'auto' a software renderer is passed over (slower than the processor), and so is a sweep's step on a
   grid under 512: the steps are spread over the processor's cores already, which a small grid's card does not beat. Nor
   does the first field wait long for the card's passes to be made: past CARD_WAIT_MS it is the processor's, and the next
   the card's. */
async function cardFor(want, srcs, step) {
  if ((want !== 'card' && want !== 'auto') || !srcs.length || TRUST.fails >= CARD_FAILS) return false;
  if (want === 'card') return fieldGpuStart();
  if (step && popGridMax(srcs) < 512) return false;
  const p = await fieldGpuPeek();
  if (!p || p.soft) return false;
  return Promise.race([fieldGpuStart(), new Promise(r => setTimeout(() => r(false), CARD_WAIT_MS))]);
}
/* What the page is told of the card: null, there is none; undefined, not known yet; else { vendor, arch, name, soft },
   with bad: why it is no longer used */
export async function cardSays() {
  const p = await fieldGpuPeek();
  return p && TRUST.fails >= CARD_FAILS ? { ...p, bad: TRUST.why } : p;
}
/* How far two runs' drawn slices differ at worst, as a share of each slice's brightest: { worst, dark }. dark: those both
   runs draw at the floor, a dark port, left out. Infinity: they are not the same slices, or a number is none */
export function cardApart(A, C) {
  const o = { worst: A.segs.length === C.segs.length ? 0 : Infinity, dark: 0 };
  for (let i = 0; i < Math.min(A.segs.length, C.segs.length); i++) {
    const a = A.segs[i].draw, c = C.segs[i].draw;
    if (!a !== !c || (a && a.lin.length !== c.lin.length)) { o.worst = Infinity; break; }
    if (!a) continue;
    if (Math.max(...a.gs) <= 0.0301 && Math.max(...c.gs) <= 0.0301) { o.dark++; continue; }
    let m = 0, pk = 0;
    for (let k = 0; k < a.lin.length; k++) { pk = Math.max(pk, Math.abs(a.lin[k])); const d = Math.abs(a.lin[k] - c.lin[k]); m = d >= 0 ? Math.max(m, d) : Infinity; }
    if (pk > 0) o.worst = Math.max(o.worst, m / pk);
  }
  return o;
}
/* The same light, whatever grid each run put it on: for each beam drawn, the rms difference of its two pictures at the same
   places on the bench, as a share of the processor's. (After an edge a grid is as fine as the steepest of its fringes asks,
   met down to a hundred-millionth of the light: 32 bits and 64 find another one there, and a grid a tenth finer with it,
   so the samples themselves cannot be held against each other.) A beam with no light in the bench plane, a dark line of its
   own, is left out: its picture is rounding. null: nothing to go by */
export function cardOff(A, C) {
  if (A.segs.length !== C.segs.length) return [Infinity];
  const off = [];
  A.segs.forEach((sg, i) => {
    const a = sg.draw, c = C.segs[i].draw;
    if (!a || !(a.top > CARD_DARK * sg.root)) return;
    if (!c) { off.push(Infinity); return; }
    const R = a.lin.length / a.ts.length, n = c.ts.length;
    let d2 = 0, p2 = 0, at = 0;
    a.ts.forEach((t, k) => {
      while (at < n - 2 && c.ts[at + 1] < t) at++;
      const b = Math.min(at + 1, n - 1), f = c.ts[b] > c.ts[at] ? Math.min(1, Math.max(0, (t - c.ts[at]) / (c.ts[b] - c.ts[at]))) : 0;
      // (row r of a column and where it is across the beam, both ways: popSlices)
      const read = (q, s, y) => { const Y = c.Ys[q], Yi = c.Yi[q]; if (y > Y) return 0;
        const p = Math.min(R - 1, Math.max(0, (s * (y <= Yi ? 0.5 * y / Yi : 0.5 + 0.5 * (y - Yi) / (Y - Yi)) + 1) / 2 * R - 0.5)), j = Math.min(R - 2, Math.floor(p)); return c.lin[q * R + j] + (c.lin[q * R + j + 1] - c.lin[q * R + j]) * (p - j); };
      for (let r = 0; r < R; r++) {
        const u = (r + 0.5) / R * 2 - 1, s = Math.sign(u), v = Math.abs(u); if (v > 0.6) continue;        // (the outer rows fade to nothing where each run ends its own picture)
        const y = v <= 0.5 ? 2 * v * a.Yi[k] : a.Yi[k] + (2 * v - 1) * (a.Ys[k] - a.Yi[k]), l = a.lin[k * R + r], d = l - (read(at, s, y) * (1 - f) + read(b, s, y) * f);
        d2 += d * d; p2 += l * l;
      }
    });
    // (each picture is against its own brightest: how bright that is, apart)
    const lit = c.top / a.top;
    off.push(lit > 1 / 1.5 && lit < 1.5 ? (p2 > 0 ? Math.sqrt(d2 / p2) : 0) : Infinity);
  });
  return off.length ? off : null;
}
/* whether two such runs are the same light: a quarter of the beams at most further off than CARD_OFF (a clipped edge's
   fringes on two grids, see cardOff). A pass a card gets wrong puts out every beam after it */
export const cardSame = off => !off || off.filter(v => !(v <= CARD_OFF)).length <= off.length / 4;
const cardClear = () => { for (const c of [popStepCache, popSliceCache]) { c.map.clear(); c.bytes = 0; } };
const sound = R => R.segs.every(sg => !sg.draw || sg.draw.lin.every(Number.isFinite));
const hurt = R => { if (cardHurt === 'wrong') for (const sg of R.segs) if (sg.draw) sg.draw.lin = sg.draw.lin.map((v, i, L) => 0.5 * (v + L[L.length - 1 - (i * 7) % L.length])); return R; };
/* the bench on a coarse grid on both: whether the card's is the processor's */
export async function cardProof(beams, srcs, opts) {
  const n = popCoarseNow(), { said, done } = runTold;
  runTold.said = runTold.done = () => {};
  try {
    setPopCoarse(CARD_CHECK_N);
    cardClear(); const C = hurt(await popRunCard(beams, srcs, opts));
    cardClear(); const A = popRun(beams, srcs, opts);
    return cardOff(A, C);
  } finally { cardClear(); setPopCoarse(n); runTold.said = said; runTold.done = done; }
}
/* A run on the card where it is to be used, else on the processor. go(card): the run itself, a promise of its result
   (null: given up) */
export async function cardRun(want, srcs, step, beams, opts, go) {
  if (!(await cardFor(want, srcs, step))) return go(false);
  let why = '';
  try {
    if (cardHurt === 'lost') setTimeout(gpuDrop);
    const R = await go(true);
    if (!R || !R.card) return R;                    // (given up, or one the card has no way to take: the processor's already)
    hurt(R);
    why = gpuFault();
    if (!why && !sound(R)) why = 'a number that is none';
    if (!why && TRUST.proved !== fieldGpuInfo()) {
      const same = cardSame(await cardProof(beams, srcs, opts));
      why = gpuFault();
      if (!why && !same) why = 'not the processor\u2019s field';
      if (!why) TRUST.proved = fieldGpuInfo();
    }
    if (!why) return R;
  } catch (err) { why = (err && err.message) || 'failed'; }
  TRUST.fails++; TRUST.why = why; TRUST.proved = null;
  gpuDrop(); cardClear();
  return go(false);
}
