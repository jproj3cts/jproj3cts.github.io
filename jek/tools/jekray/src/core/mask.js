import { clamp } from '../../../shared/core/limits.js';
import { deg } from './maths.js';
import { sagFn } from './geometry.js';
import { modMaskFns } from '../engines/mods.js';

/* ---------- Mask functions ----------
   An amplitude or a delay given as a formula in x (along the element, in the bench
   plane), y (out of it), r and theta, in millimetres, with lambda the wavelength in mm.
   It is parsed here into a tree and compiled; only the names below exist in it, so
   nothing else can run. ^ is a power and binds tighter than a leading minus. */
const MASK_VARS = { x: 'x', y: 'y', r: 'Math.sqrt(x*x+y*y)', theta: 'Math.atan2(y,x)', lambda: 'lam', pi: 'Math.PI', e: 'Math.E' };
const MASK_FNS = {
  sin: ['Math.sin', 1], cos: ['Math.cos', 1], tan: ['Math.tan', 1], asin: ['Math.asin', 1], acos: ['Math.acos', 1],
  atan: ['Math.atan', 1], atan2: ['Math.atan2', 2], exp: ['Math.exp', 1], log: ['Math.log', 1], sqrt: ['Math.sqrt', 1],
  abs: ['Math.abs', 1], pow: ['Math.pow', 2], min: ['Math.min', -1], max: ['Math.max', -1], floor: ['Math.floor', 1],
  ceil: ['Math.ceil', 1], round: ['Math.round', 1], sign: ['Math.sign', 1], hypot: ['Math.hypot', -1],
  mod: ['H.mod', 2], step: ['H.step', 1], rect: ['H.rect', 1], circ: ['H.circ', 1], sinc: ['H.sinc', 1], gauss: ['H.gauss', 1],
};
const MASK_H = {
  mod: (a, b) => ((a % b) + b) % b,
  step: v => v >= 0 ? 1 : 0,
  rect: v => Math.abs(v) <= 0.5 ? 1 : 0,
  circ: v => v <= 1 ? 1 : 0,
  sinc: v => v === 0 ? 1 : Math.sin(Math.PI * v) / (Math.PI * v),
  gauss: v => Math.exp(-v * v),
};
export function compileMaskExpr(src) {
  const { js, constant, round } = numericExprJs(src, MASK_VARS);
  const f = new Function('H', '"use strict"; return function (x, y, lam) { return ' + js + '; };')(MASK_H);
  f.constant = constant; f.round = round;
  return f;
}
export function compileSignalFunction(body, input, returnName) {
  if (!returnName) throw new Error('Choose a variable to return');
  if (!/^[A-Za-z_]\w*$/.test(returnName)) throw new Error('Enter one variable name in the return field');
  // Expressions and statements are parsed before compilation. Author names only resolve to generated slots.
  const source = body.replace(/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/g, comment => comment.replace(/[^\r\n]/g, ' '));
  const vars = Object.assign(Object.create(null), { [input]: 'value', pi: 'Math.PI', e: 'Math.E' });
  const writable = new Set();
  let pos = 0, nextSlot = 0;
  const skip = () => { while (/\s/.test(source.charAt(pos))) pos++; };
  const fail = (message, at = pos) => { throw new Error('Line ' + source.slice(0, at).split('\n').length + ' — ' + message); };
  const take = pattern => {
    skip();
    const token = pattern.exec(source.slice(pos))?.[0] || '';
    pos += token.length;
    return token;
  };
  const expect = (pattern, message) => { if (!take(pattern)) fail(message); };
  const identifier = () => take(/^[A-Za-z_]\w*/);
  const child = scope => Object.assign(Object.create(null), scope);
  const expression = (end, scope) => {
    skip();
    const start = pos;
    let depth = 0;
    for (; pos < source.length; pos++) {
      const c = source[pos];
      if (c === end && depth === 0) break;
      if (c === '(') depth++;
      else if (c === ')' && depth > 0) depth--;
      else if (';{})'.includes(c)) fail('Expected “' + end + '”');
    }
    if (pos === source.length) fail('Expected “' + end + '”');
    const text = source.slice(start, pos++);
    try { return numericExprJs(text, scope).js; }
    catch (err) { fail(err.message, start); }
  };
  const statement = scope => {
    skip();
    const start = pos;
    if (take(/^;/)) return '';
    if (take(/^\{/)) return '{' + statements(child(scope), true) + '}';
    const first = identifier();
    if (first === 'if') {
      expect(/^\(/, 'Expected “(” after if');
      const condition = expression(')', scope);
      const yes = statement(child(scope));
      const no = take(/^else\b/) ? 'else {' + statement(child(scope)) + '}' : '';
      return 'if (' + condition + ') {' + yes + '}' + no;
    }
    if (first === 'let' || first === 'const') {
      const name = identifier();
      if (!name || /^(let|const|if|else|return)$/.test(name)) fail('Expected a variable name');
      if (Object.hasOwn(scope, name) || Object.hasOwn(MASK_FNS, name)) fail('The name “' + name + '” is already in use');
      const initialized = take(/^=(?!=)/);
      if (!initialized) {
        if (first === 'const') fail('Give “' + name + '” an initial value');
        expect(/^;/, 'Expected “=” or “;” after “' + name + '”');
      }
      const initial = initialized ? ' = ' + expression(';', scope) : '';
      const slot = 'v' + nextSlot++;
      scope[name] = slot;
      if (first === 'let') writable.add(slot);
      return first + ' ' + slot + initial + ';';
    }
    const op = take(/^(?:\*\*=|[+*\/\-%]=|=(?!=))/);
    if (!first || !op) fail('Use a declaration, an assignment or an if statement in the function body', start);
    if (!Object.hasOwn(scope, first)) fail('Declare “' + first + '” before assigning it', start);
    if (!writable.has(scope[first])) fail('“' + first + '” is read-only', start);
    return scope[first] + op + expression(';', scope) + ';';
  };
  const statements = (scope, block) => {
    const code = [];
    while (true) {
      skip();
      if (block && take(/^\}/)) break;
      if (pos === source.length) {
        if (block) fail('Expected “}”');
        break;
      }
      code.push(statement(scope));
    }
    return code.join('\n');
  };
  const js = statements(vars, false);
  if (!Object.hasOwn(vars, returnName)) {
    throw new Error('“' + returnName + '” is not defined at the return line');
  }
  return new Function('H', '"use strict"; return function (value) { ' + js + ' return ' + vars[returnName] + '; };')(MASK_H);
}
function numericExprJs(src, vars) {
  const toks = [], re = /\s*(?:((?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)|([A-Za-z_]\w*)|(\*\*|<=|>=|==|!=|&&|\|\||[-+*/^%(),<>!?:]))/y;
  let m, pos = 0;
  const s = String(src).trim();
  while (pos < s.length) {
    re.lastIndex = pos;
    m = re.exec(s);
    if (!m || m[0].length === 0) {
      if (/^\s+$/.test(s.slice(pos))) break;
      throw new Error('cannot read \u201c' + s.slice(pos, pos + 8) + '\u201d');
    }
    pos = re.lastIndex;
    if (m[1] !== undefined) toks.push({ t: 'n', v: m[1] });
    else if (m[2] !== undefined) toks.push({ t: 'id', v: m[2] });
    else toks.push({ t: 'op', v: m[3] });
  }
  let i = 0, varies = false, round = true;                 // (round: of r and lambda alone, so the same all the way round)
  const peek = () => toks[i], isOp = v => toks[i] && toks[i].t === 'op' && toks[i].v === v;
  const need = v => { if (!isOp(v)) throw new Error('expected \u201c' + v + '\u201d'); i++; };
  const ternary = () => {
    const c = orE();
    if (isOp('?')) { i++; const a = ternary(); need(':'); const b = ternary(); return '((' + c + ')?(' + a + '):(' + b + '))'; }
    return c;
  };
  const orE = () => { let l = andE(); while (isOp('||')) { i++; l = '(+(!!(' + l + ')||!!(' + andE() + ')))'; } return l; };
  const andE = () => { let l = cmp(); while (isOp('&&')) { i++; l = '(+(!!(' + l + ')&&!!(' + cmp() + ')))'; } return l; };
  const cmp = () => {
    let l = add();
    while (peek() && peek().t === 'op' && ['<', '>', '<=', '>=', '==', '!='].includes(peek().v)) {
      const op = toks[i++].v; l = '(+((' + l + ')' + op + '(' + add() + ')))';
    }
    return l;
  };
  const add = () => {
    let l = mul();
    while (isOp('+') || isOp('-')) { const op = toks[i++].v; l = '(' + l + op + mul() + ')'; }
    return l;
  };
  const mul = () => {
    let l = unary();
    while (isOp('*') || isOp('/') || isOp('%')) { const op = toks[i++].v; l = '(' + l + op + unary() + ')'; }
    return l;
  };
  const unary = () => {
    if (isOp('-')) { i++; return '(-' + unary() + ')'; }
    if (isOp('+')) { i++; return unary(); }
    if (isOp('!')) { i++; return '(+!(' + unary() + '))'; }
    return pow();
  };
  const pow = () => {
    const b = primary();
    if (isOp('^') || isOp('**')) { i++; return 'Math.pow(' + b + ',' + unary() + ')'; }
    return b;
  };
  const primary = () => {
    const tk = toks[i];
    if (!tk) throw new Error('ends too soon');
    if (tk.t === 'n') { i++; return '(' + tk.v + ')'; }
    if (tk.t === 'id') {
      i++;
      if (isOp('(')) {
        // own names only: never 'constructor' and the like from Object's prototype
        const F = Object.hasOwn(MASK_FNS, tk.v) ? MASK_FNS[tk.v] : null;
        if (!F) throw new Error('no function \u201c' + tk.v + '\u201d');
        i++;
        const args = [];
        if (!isOp(')')) { args.push(ternary()); while (isOp(',')) { i++; args.push(ternary()); } }
        need(')');
        if (F[1] >= 0 && args.length !== F[1]) throw new Error(tk.v + ' takes ' + F[1] + ' argument' + (F[1] === 1 ? '' : 's'));
        return F[0] + '(' + args.join(',') + ')';
      }
      if (!Object.hasOwn(vars, tk.v)) throw new Error('no variable \u201c' + tk.v + '\u201d');
      if (tk.v !== 'pi' && tk.v !== 'e') varies = true;
      if (tk.v === 'x' || tk.v === 'y' || tk.v === 'theta') round = false;
      return '(' + vars[tk.v] + ')';
    }
    if (isOp('(')) { i++; const e = ternary(); need(')'); return e; }
    throw new Error('unexpected \u201c' + tk.v + '\u201d');
  };
  if (!toks.length) throw new Error('empty');
  const js = ternary();
  if (i < toks.length) throw new Error('unexpected \u201c' + toks[i].v + '\u201d');
  return { js, constant: !varies, round };
}
const maskCache = new Map();
/* The element's pair (amplitude, delay in waves) as one function, and any error */
export function maskFns(el) {
  if (el.mod) return modMaskFns(el);                       // a mod's plate: its table, not a formula
  const key = el.amp + '\u0000' + el.delay;
  if (maskCache.has(key)) return maskCache.get(key);
  let out;
  try {
    const A = compileMaskExpr(el.amp), D = compileMaskExpr(el.delay);
    out = { fn: (u, v, lam) => { const a = A(u, v, lam), d = D(u, v, lam); return [isFinite(a) ? a : 0, isFinite(d) ? d : 0]; }, err: null };
    // the delay alone, the same number: a sample's footprint asks for it nine times and for the amplitude with it once
    out.fn.delay = (u, v, lam) => { const d = D(u, v, lam); return isFinite(d) ? d : 0; };
    out.fn.amp = (u, v, lam) => { const a = A(u, v, lam); return isFinite(a) ? a : 0; };
    // a side that is one number everywhere ('1', '0'): the number, which a footprint then never asks the formula for
    out.fn.constA = A.constant ? out.fn.amp(0, 0, 1) : null;
    out.fn.constD = D.constant ? out.fn.delay(0, 0, 1) : null;
    out.fn.round = () => A.round && D.round;
  } catch (e) {
    out = { fn: () => [1, 0], err: e.message };
  }
  maskCache.set(key, out);
  return out;
}
/* A mask's complex transmission A e^{-2 pi i D} at a point of its plane, as [re, im] */
function maskT(fn, u, v, lam) { const [A, D] = fn(u, v, lam), ph = -2 * Math.PI * D; return [A * Math.cos(ph), A * Math.sin(ph)]; }
/* (what a footprint is working on, held here and not in functions made anew for every sample: the formula, the
   sample's centre, each side's number where it is one number everywhere, and the smooth model of the delay) */
let fpFn = null, fpU = 0, fpV = 0, fpLam = 0, fpCA = null, fpCD = null, fpD0 = 0, fpGu = 0, fpGv = 0, fpHuu = 0, fpHuv = 0, fpHvv = 0, fpRelR = 0, fpRelI = 0;
// the delay at (a, b) from the centre: each side asked for alone where the formula gives it so, and not at all where it
// is one number everywhere (the same numbers as the pair, without the formula's sums)
const fpD = (a, b) => fpCD !== null ? fpCD : fpFn.delay ? fpFn.delay(fpU + a, fpV + b, fpLam) : fpFn(fpU + a, fpV + b, fpLam)[1];
// differences are taken modulo whole waves: a delay that wraps (a vortex's cut) is no edge
const fpWrap = d => d - Math.round(d);
// the transmission against the smooth model: 1 (times the amplitude) where smooth, the jump across an edge where
// there is one (left in fpRelR, fpRelI: nothing is made for the samples that turn out smooth, nearly all of them)
const fpRelOf = (A, Dv, a, b) => {
  // (a delay that is one number everywhere is its own model: the phase left is -0, whose cosine is 1 and sine -0)
  if (fpCD !== null) { fpRelR = A; fpRelI = A * -0; return; }
  const dm = fpD0 + fpGu * a + fpGv * b + 0.5 * (fpHuu * a * a + 2 * fpHuv * a * b + fpHvv * b * b), ph = -2 * Math.PI * (Dv - dm);
  fpRelR = A * Math.cos(ph); fpRelI = A * Math.sin(ph);
};
const fpRel = (a, b) => {
  if (fpFn.amp) fpRelOf(fpCA !== null ? fpCA : fpFn.amp(fpU + a, fpV + b, fpLam), fpD(a, b), a, b);
  else { const f = fpFn(fpU + a, fpV + b, fpLam); fpRelOf(f[0], f[1], a, b); }
};
/* Where a mask's formula jumps inside a sample, the sample takes the mean transmission over
   its footprint (du by dv about (u, v)), not the value at its centre: a hard edge in the
   formula is then anti-aliased the way a stop's edge is, amplitude and phase alike. A whole
   wave of delay is no jump, so a wrapped phase is left alone. Returns null where it is smooth,
   else [mean re, mean im, mean power]. */
export function maskFootprint(fn, u, v, du, dv, lam, radial) {
  // The formula's smooth behaviour about the sample's centre: its delay to second order, from
  // finite differences over a step far below the sample. Only a departure from that is an
  // edge: a lens-like phase turns fast everywhere yet has none, and the traced path already
  // carries it, so it must pass untouched.
  const e = 1e-3 * Math.min(du, radial ? du : dv);
  fpFn = fn; fpU = u; fpV = v; fpLam = lam;
  fpCD = fn.delay && fn.constD != null ? fn.constD : null; fpCA = fn.amp && fn.constA != null ? fn.constA : null;
  let A0, d0;
  if (fn.amp) { A0 = fpCA !== null ? fpCA : fn.amp(u + 0, v + 0, lam); d0 = fpD(0, 0); } else { const f0 = fn(u + 0, v + 0, lam); A0 = f0[0]; d0 = f0[1]; }
  fpD0 = d0;
  if (fpCD !== null) { fpGu = fpGv = fpHuu = fpHvv = 0; }
  else {
    const a1 = fpWrap(fpD(e, 0) - d0), a2 = fpWrap(d0 - fpD(-e, 0));
    const b1 = radial ? 0 : fpWrap(fpD(0, e) - d0), b2 = radial ? 0 : fpWrap(d0 - fpD(0, -e));
    fpGu = (a1 + a2) / (2 * e); fpGv = (b1 + b2) / (2 * e);
    fpHuu = (a1 - a2) / (e * e); fpHvv = (b1 - b2) / (e * e);
  }
  // (the cross term is wanted only off both axes, which is only in the average over a sample that has an edge: worked
  // out there, not for every sample)
  fpHuv = 0;
  fpRelOf(A0, d0, 0, 0);                           // the centre, whose pair is already in hand
  const t0r = fpRelR, t0i = fpRelI, tol = 0.05 * (1 + Math.hypot(t0r, t0i));
  const off = (a, b) => { fpRel(a, b); return Math.hypot(fpRelR - t0r, fpRelI - t0i) > tol; };
  // (across a ring, inside it too, at uneven places: detail finer than the sample can come round to the centre's value at its ends)
  if (!(off(0.5 * du, 0) || off(-0.5 * du, 0) || (radial && [0.31, -0.31, 0.19, -0.19, 0.07, -0.07].some(f => off(f * du, 0))) || (!radial && (off(0, 0.5 * dv) || off(0, -0.5 * dv))))) return null;
  if (!radial && fpCD === null) fpHuv = (fpWrap(fpD(e, e) - d0) - fpWrap(fpD(e, -e) - d0) - fpWrap(fpD(-e, e) - d0) + fpWrap(fpD(-e, -e) - d0)) / (4 * e * e);
  const K = radial ? 64 : 55;
  let sr = 0, si = 0, sp = 0, n = 0;
  for (let a = 0; a < K; a++) {
    // across a ring, sample at equal areas; across a square, on a Fibonacci lattice, whose 55 points stand at 55 places
    // each way, so an edge along either side is placed to a 55th of the sample (8 by 8 points place it to an eighth)
    const fa = (a + 0.5) / K, fb = fa * 21 % 1;
    const du1 = radial ? Math.sqrt(Math.max(0, (u - 0.5 * du) ** 2 + fa * ((u + 0.5 * du) ** 2 - (u - 0.5 * du) ** 2))) - u : (fa - 0.5) * du;
    fpRel(du1, radial ? 0 : (fb - 0.5) * dv);
    sr += fpRelR; si += fpRelI; sp += fpRelR * fpRelR + fpRelI * fpRelI; n++;
  }
  // back onto the centre's own phase: the mean relative to the smooth model, times e^{-2 pi i d0}
  const c = Math.cos(-2 * Math.PI * d0), s = Math.sin(-2 * Math.PI * d0), mr = sr / n, mi = si / n;
  return [mr * c - mi * s, mr * s + mi * c, sp / n];
}
/* The same for the samples of a grid taken a row at a time (the 2D field's surface step), which mostly asks the formula
   far less. A sample's check reads the formula half a sample to each side, and its neighbours read it at the same
   points: so each sample reads its centre, its right and its lower side only, and takes its left and upper from the
   samples before it (kept in S, from maskRows). With the centre before it that is four points in a line, evenly
   spaced, each way. Where the delay's third difference along them is under MASK_SMOOTH3 of a wave and the amplitude
   at each side is within half the check's own tolerance of the centre's, the formula is smooth across the sample,
   and the answer is maskFootprint's null without its model of the delay (four more readings) being made. A jump
   anywhere on those lines is a third difference of its own size or twice it, so every sample with one, and its
   neighbour, goes to maskFootprint as it always did, as does any sample whose neighbours are not there or not in
   step (the first row and column, a sample after a dark one, a grid that is not even on the mask). A crease (a
   slope that jumps) that falls midway between a sample and the one before it can pass as smooth here: its phase is
   continuous, and the sample's centre carries it as it carries any smooth phase. */
export const MASK_SMOOTH3 = 0.004;
export function maskRows(N) {
  // by column, the row above: where its sample was (u, v), its centre's pair and its lower side's; and the sample before in this row
  return { N, u: new Float64Array(N).fill(NaN), v: new Float64Array(N), a: new Float64Array(N), d: new Float64Array(N), la: new Float64Array(N), ld: new Float64Array(N),
    pu: NaN, pv: 0, pa: 0, pd: 0, ra: 0, rd: 0, fast: 0, slow: 0 };
}
export function maskFootprintRow(S, i, fn, u, v, du, dv, lam, A00, d00) {
  const cA = fn.amp && fn.constA != null ? fn.constA : null, cD = fn.delay && fn.constD != null ? fn.constD : null;
  let A0, d0, Ar, dr, Al, dl;
  if (fn.amp && fn.delay) {
    // (the centre's pair, where whoever asks has read it there already: the ray through the sample has)
    if (A00 !== undefined) { A0 = A00; d0 = d00; } else { A0 = cA !== null ? cA : fn.amp(u, v, lam); d0 = cD !== null ? cD : fn.delay(u, v, lam); }
    Ar = cA !== null ? cA : fn.amp(u + 0.5 * du, v, lam); dr = cD !== null ? cD : fn.delay(u + 0.5 * du, v, lam);
    Al = cA !== null ? cA : fn.amp(u, v + 0.5 * dv, lam); dl = cD !== null ? cD : fn.delay(u, v + 0.5 * dv, lam);
  } else {
    let f = A00 !== undefined ? [A00, d00] : fn(u, v, lam); A0 = f[0]; d0 = f[1];
    f = fn(u + 0.5 * du, v, lam); Ar = f[0]; dr = f[1];
    f = fn(u, v + 0.5 * dv, lam); Al = f[0]; dl = f[1];
  }
  // the sample before in the row, and the one above: in step with this one (to a thousandth of a sample)?
  const eu = 1e-3 * du, ev = 1e-3 * dv;
  const left = Math.abs(u - S.pu - du) <= eu && Math.abs(v - S.pv) <= ev, up = Math.abs(u - S.u[i]) <= eu && Math.abs(v - S.v[i] - dv) <= ev;
  let smooth = left && up;
  if (smooth) {
    const tol = 0.025 * (1 + Math.abs(A0));
    smooth = Math.abs(Ar - A0) <= tol && Math.abs(S.ra - A0) <= tol && Math.abs(Al - A0) <= tol && Math.abs(S.la[i] - A0) <= tol;
    if (smooth && cD === null) {
      const d3u = fpWrap(dr - d0) - 2 * fpWrap(d0 - S.rd) + fpWrap(S.rd - S.pd), d3v = fpWrap(dl - d0) - 2 * fpWrap(d0 - S.ld[i]) + fpWrap(S.ld[i] - S.d[i]);
      smooth = Math.abs(d3u) < MASK_SMOOTH3 && Math.abs(d3v) < MASK_SMOOTH3;
    }
  }
  S.pu = u; S.pv = v; S.pa = A0; S.pd = d0; S.ra = Ar; S.rd = dr;
  S.u[i] = u; S.v[i] = v; S.a[i] = A0; S.d[i] = d0; S.la[i] = Al; S.ld[i] = dl;
  if (smooth) { S.fast++; return null; }
  S.slow++;
  return maskFootprint(fn, u, v, du, dv, lam, false);
}
/* A mask whose formula jumps inside more than this share of the samples (by the light they
   pass) has detail finer than about four samples: features W samples wide put an edge in
   about 2/W of them. Those samples are averaged, which keeps the power right but not the
   shape of what the detail sends out. */
export const MASK_EDGE_SHARE = 0.5;
/* A mask delay's slope along u, in waves per mm, from just round (u, 0) where the formula is
   singular or jumps there: the mean of its slopes at four points 2 um away, each taken modulo
   whole waves, or 0 unless all four are smooth (a binary step bends nothing) */
export function maskMeanSlope(fn, u, lam, v = 0, up = false, cell = fn.cell) {
  // round a sampled delay's core (a mod's table), far enough out that the samples hold the vortex
  const h = 1e-4, e = Math.max(2e-3, 2.5 * (cell || 0)), w = d => d - Math.round(d);
  let sum = 0;
  for (const [a, b] of [[e, 0], [-e, 0], [0, e], [0, -e]]) {
    // (up: the slope along v, out of the bench plane, taken the same way)
    const D = (x) => fn(u + a + (up ? 0 : x), v + b + (up ? x : 0), lam)[1], d0 = D(0), dp = w(D(h) - d0), dm = w(d0 - D(-h));
    if (Math.abs(dp) > 0.45 || Math.abs(dm) > 0.45 || Math.abs(dp - dm) > 0.05) return 0;
    sum += (dp + dm) / (2 * h);
  }
  return sum / 4;
}
/* What a mask's delay does to a whole beam, where the delay at the beam's own ray is no guide to it.
   A lens bends a beam by its slope where the beam's ray crosses it and focuses it by its curvature
   there, because its slope runs on evenly across the beam. A grating finer than the beam does
   not: its slope under the ray is whatever part of a period the ray happens to cross (a sinusoidal
   phase grating's, anything from -beta/d to +beta/d waves per mm), while the light goes into orders
   set by the whole pattern. What the whole beam takes is the mean of the slope over its irradiance,
   which is where the centroid of the light it sends on goes (the mean of the transverse wavevector
   it adds), and the trend of the slope across it, which is the lens it makes.
   The slopes are sampled over the beam's footprint (1/e^2 half-widths wu along u and wv along v
   about (u0, v0)), each modulo whole waves, in pairs either side of the centre so that a vortex on
   the beam's ray cancels and a carrier stays; a straight-line fit across the footprint gives the
   trend. Where that fit accounts for most of the slope's variation (a lens, aberrated or not, an
   axicon) or what it leaves would not spread the beam, the answer is null and the delay at the
   ray stands, as before. Else { gu, gv, cu, cv, su, sv, ku, kv }: the mean slopes (waves/mm), their
   trends (waves/mm^2) along u and v, and what a grid needs to know of the rest (see below). */
export function maskBeamFit(fn, u0, v0, wu, wv, lam) {
  if (!(wu > 0) || !(wv > 0) || !isFinite(wu) || !isFinite(wv)) return null;
  const memo = BEAM_FIT.get(fn), key = u0 + ',' + v0 + ',' + wu + ',' + wv + ',' + lam;
  if (memo && memo.key === key) return memo.out;
  const h = 1e-4, w = d => d - Math.round(d), n = BEAM_FIT_N;
  // a slope from one-sided differences that agree; none at a step or a core
  const grad = (u, v) => {
    const f0 = fn(u, v, lam), d0 = f0[1];
    const a1 = w(fn(u + h, v, lam)[1] - d0), a2 = w(d0 - fn(u - h, v, lam)[1]), b1 = w(fn(u, v + h, lam)[1] - d0), b2 = w(d0 - fn(u, v - h, lam)[1]);
    if (Math.abs(a1) > 0.45 || Math.abs(a2) > 0.45 || Math.abs(a1 - a2) > 0.05 || Math.abs(b1) > 0.45 || Math.abs(b2) > 0.45 || Math.abs(b1 - b2) > 0.05) return null;
    return [(a1 + a2) / (2 * h), (b1 + b2) / (2 * h), f0[0] * f0[0], (a1 - a2) / (h * h), (b1 - b2) / (h * h)];
  };
  const A = new Float64Array(n), B = new Float64Array(n), GU = new Float64Array(n), GV = new Float64Array(n), W = new Float64Array(n), CU = new Float64Array(n), CV = new Float64Array(n);
  // Points on a Fibonacci lattice over the footprint out to 2.2 w, each weighted by the beam's
  // irradiance there, exp(-2 r^2 / w^2), and the mask's own transmission: a lattice sums a pattern
  // far finer than its own spacing to nothing, as it should, where points scattered at random
  // would leave a share of it. Point n - i is point i through the centre.
  const G = new Array(n), half = 2.2;
  let m = 0, s0 = 0, su = 0, sv = 0, all = 0, ok = 0;
  const at = i => [2 * half * wu * (i / n - 0.5), 2 * half * wv * ((i * BEAM_FIT_GEN % n) / n - 0.5)];
  for (let i = 1; i < n; i++) { const [a, b] = at(i); G[i] = grad(u0 + a, v0 + b); }
  for (let i = 1; i < n; i++) {
    const [a, b] = at(i), g = G[i], wt = Math.exp(-2 * (a * a / (wu * wu) + b * b / (wv * wv)));
    all += wt;
    if (!g || !G[n - i]) continue;
    ok += wt;
    A[m] = a; B[m] = b; GU[m] = g[0]; GV[m] = g[1]; W[m] = g[2] * wt; CU[m] = g[3]; CV[m] = g[4];
    s0 += W[m]; su += W[m] * g[0]; sv += W[m] * g[1]; m++;
  }
  let out = null;
  if (ok >= 0.5 * all && s0 > 0) {
    const gu = su / s0, gv = sv / s0;
    let aa = 0, bb = 0, ua = 0, ub = 0, va = 0, vb = 0, tot = 0;
    for (let i = 0; i < m; i++) {
      const du = GU[i] - gu, dv = GV[i] - gv, wt = W[i];
      aa += wt * A[i] * A[i]; bb += wt * B[i] * B[i]; ua += wt * du * A[i]; ub += wt * du * B[i]; va += wt * dv * A[i]; vb += wt * dv * B[i];
      tot += wt * (du * du + dv * dv);
    }
    const cu = aa > 0 ? ua / aa : 0, cuv = bb > 0 ? ub / bb : 0, cvu = aa > 0 ? va / aa : 0, cv = bb > 0 ? vb / bb : 0;
    let res = 0, ru = 0, rv = 0, qu = 0, qv = 0;
    const RU = [], RV = [];
    for (let i = 0; i < m; i++) {
      const du = GU[i] - gu - cu * A[i] - cuv * B[i], dv = GV[i] - gv - cvu * A[i] - cv * B[i];
      res += W[i] * (du * du + dv * dv); ru += W[i] * du * du; rv += W[i] * dv * dv;
      qu += W[i] * (CU[i] - cu) ** 2; qv += W[i] * (CV[i] - cv) ** 2;
      if (W[i] > 0) { RU.push(Math.abs(du)); RV.push(Math.abs(dv)); }
    }
    // what the fit leaves, as an angle (waves/mm times lambda), against the beam's own spread lambda / (pi w)
    if (res > 0.5 * tot && Math.sqrt(res / s0) * Math.PI * Math.min(wu, wv) > 0.5) {
      // and for the grid that must hold it: the steepest slope left (all but the hundredth of
      // the samples nearest a vortex's core, where it has no bound), in waves/mm, and how fast the
      // slope itself turns, rms(D'') / rms(D'), a sinusoid's 2 pi / d, in rad/mm
      const top = R => { R.sort((a, b) => a - b); return R.length ? R[Math.min(R.length - 1, Math.floor(0.99 * R.length))] : 0; };
      // (along an axis the mask leaves alone both are nothing: a ratio of rounding errors is no rate)
      const su = top(RU), sv = top(RV), live = (sl, wd) => sl * Math.PI * wd > 0.05;
      out = { gu, gv, cu, cv, su: live(su, wu) ? su : 0, sv: live(sv, wv) ? sv : 0, ku: live(su, wu) && ru > 0 ? Math.sqrt(qu / ru) : 0, kv: live(sv, wv) && rv > 0 ? Math.sqrt(qv / rv) : 0 };
    }
  }
  BEAM_FIT.set(fn, { key, out });
  return out;
}
const BEAM_FIT = new WeakMap(), BEAM_FIT_N = 1597, BEAM_FIT_GEN = 987;
/* How many whole waves a mask's delay resets by between two points (a blazed grating's or a
   kinoform's): its change less what its local slopes, taken modulo whole waves, account for */
export function maskResets(fn, u0, v0, u1, v1, lam) {
  const h = 1e-5, w = d => d - Math.round(d), D = (u, v) => fn(u, v, lam)[1];
  // a slope from one-sided differences that agree; none where they don't (a vortex's core, a step)
  const one = (u, v, a, b) => { const d0 = D(u, v), p = w(D(u + a, v + b) - d0), m = w(d0 - D(u - a, v - b)); return Math.abs(p - m) < 0.02 ? (p + m) / (2 * h) : 0; };
  const g = (u, v) => [one(u, v, h, 0), one(u, v, 0, h)];
  const g0 = g(u0, v0), g1 = g(u1, v1);
  const left = D(u1, v1) - D(u0, v0) - 0.5 * ((g0[0] + g1[0]) * (u1 - u0) + (g0[1] + g1[1]) * (v1 - v0)), n = Math.round(left);
  return n && Math.abs(left - n) < 0.25 ? n : 0;
}
/* Does a mask's formula jump anywhere along a line through the beam? */
export function maskJumps(fn, u0, v0, du, dv, lam) {
  let prev = null;
  for (let i = 0; i <= 600; i++) {
    const f = i / 600 * 2 - 1, t = maskT(fn, u0 + f * du, v0 + f * dv, lam);
    if (prev && Math.hypot(t[0] - prev[0], t[1] - prev[1]) > 0.2) return true;
    prev = t;
  }
  return false;
}
/* Is a mask round about where the beam crosses it? By its formula, which must be one of r and lambda alone, or, for a
   table of samples, by every sample being the same (fn.round, asked at the light's wavelength): readings at a few points
   miss whatever lies between them. And the beam must cross it at its middle. */
export function popMaskRound(ev, lam) {
  const fn = ev.surf.maskFn;
  if (Math.abs(ev.cth - 1) > 1e-9) return false;
  if (fn.constA != null && fn.constD != null) return true;
  return Math.abs(ev.ly) < 1e-9 * Math.max(1, ev.semi) && !!fn.round && fn.round(lam);
}
/* The openings of a mask that is dark away from the beam's middle, along a line through where the beam's ray crosses it
   (du, dv: as far as the beam reaches): [the narrowest, how far they reach from the ray], or null where light passes at
   the line's ends too, or nowhere on it. */
export function maskOpenings(fn, u0, v0, du, dv, lam) {
  const L = Math.hypot(du, dv), n = 4096, A = i => { const f = i / n * 2 - 1; return Math.abs(fn.amp ? fn.amp(u0 + f * du, v0 + f * dv, lam) : fn(u0 + f * du, v0 + f * dv, lam)[0]); };
  if (fn.constA != null || A(0) > 0 || A(n) > 0) return null;
  let from = -1, feat = Infinity, ext = 0;
  for (let i = 1; i <= n; i++) {
    const on = A(i) > 0;
    if (on && from < 0) from = i;
    else if (!on && from >= 0) { feat = Math.min(feat, i - from); ext = Math.max(ext, Math.abs(2 * from - n), Math.abs(2 * i - n)); from = -1; }
  }
  return ext > 0 ? [feat * 2 * L / n, ext * L / n] : null;
}
/* The width of the one dark bar a mask has across the same line, a wire's or a hair's, with light at both its ends; null where
   it has none, or more than one */
export function maskBar(fn, u0, v0, du, dv, lam) {
  const L = Math.hypot(du, dv), n = 4096, A = i => { const f = i / n * 2 - 1; return Math.abs(fn.amp ? fn.amp(u0 + f * du, v0 + f * dv, lam) : fn(u0 + f * du, v0 + f * dv, lam)[0]); };
  if (fn.constA != null || !(A(0) > 0) || !(A(n) > 0)) return null;
  let from = -1, bar = null;
  for (let i = 1; i <= n; i++) {
    const on = A(i) > 0;
    if (!on && from < 0) { if (bar !== null) return null; from = i; } else if (on && from >= 0) { bar = (i - from) * 2 * L / n; from = -1; }
  }
  return bar;
}
export const MASK_PRESETS = [
  ['clear', 'Clear', '1', '0'],
  ['gauss', 'Gaussian apodiser', 'exp(-(r/2)^2)', '0'],
  ['pinhole', 'Pinhole, 1 mm', 'circ(r/0.5)', '0'],
  ['annulus', 'Annulus', 'step(r-1)*step(2-r)', '0'],
  ['lens', 'Phase lens, f = 100 mm', '1', '-r^2/(2*100)/lambda'],
  ['axicon', 'Axicon, 10 mrad', '1', '-0.01*r/lambda'],
  ['vortex', 'Vortex, charge 1', '1', 'theta/(2*pi)'],
  ['vortex2', 'Spiral phase plate, charge 2', '1', '2*theta/(2*pi)'],
  ['fork', 'Fork hologram, charge 1, 0.1 mm (SLM)', '1', 'mod(x/0.1 + theta/(2*pi), 1)'],
  ['blazed', 'Blazed grating, 0.1 mm (SLM)', '1', 'mod(x/0.1, 1)'],
  ['pistep', '\u03c0 step across x (TEM\u2080\u2080 to HG\u2081\u2080)', '1', '0.5*step(x)'],
  ['pgrating', 'Binary phase grating, 0.2 mm', '1', '0.5*step(sin(2*pi*x/0.2))'],
  ['agrating', 'Amplitude grating, 0.2 mm', 'step(sin(2*pi*x/0.2))', '0'],
];

export const STOP_SHAPES = [['round', 'Iris'], ['slit', 'Slit'], ['double', 'Double slit'], ['comb', 'Multiple slits'], ['knife', 'Knife edge'], ['disc', 'Opaque disc']];
/* what a stop is called: by its shape, and a round hole made as one in a foil a pinhole */
export const stopName = el => el.pinhole ? 'Pinhole' : (STOP_SHAPES.find(s => s[0] === el.shape) || STOP_SHAPES[0])[1];
/* The openings of a slit-like stop, as their centres along it: one, two, or a comb's worth */
function stopSlitCentres(el) {
  if (el.shape === 'double') return [el.offset - el.sep / 2, el.offset + el.sep / 2];
  if (el.shape === 'comb') return Array.from({ length: el.count }, (_, i) => el.offset + (i - (el.count - 1) / 2) * el.pitch);
  return [el.offset];
}
export const stopSlitLike = el => el.shape === 'slit' || el.shape === 'double' || el.shape === 'comb';
/* How far the openings reach from the offset, for sizing grids */
export const stopExtent = el => el.shape === 'double' ? el.sep / 2 + el.aperture / 2
  : el.shape === 'comb' ? (el.count - 1) / 2 * el.pitch + el.aperture / 2 : el.aperture / 2;
/* The blocking parts of a stop along its length, as [from, to] in its own frame: round
   and slit leave an opening at the offset, a knife covers one side of its edge, a disc
   blocks only itself. Out of the plane a round opening is a circle, a slit has a height. */
export function stopBlades(el) {
  const b = el.outer / 2, a = el.aperture / 2, o = el.offset, out = [];
  const add = (lo, hi) => { lo = Math.max(-b, lo); hi = Math.min(b, hi); if (hi - lo > 1e-9) out.push([lo, hi]); };
  if (el.shape === 'knife') el.side > 0 ? add(o, b) : add(-b, o);
  else if (el.shape === 'disc') add(o - a, o + a);
  else if (stopSlitLike(el)) {
    // blades between the openings, merged where openings overlap
    const open = stopSlitCentres(el).map(c => [c - a, c + a]).sort((p, q) => p[0] - q[0]);
    let x = -b;
    for (const [lo, hi] of open) { if (lo > x) add(x, lo); x = Math.max(x, hi); }
    add(x, b);
  }
  else { add(-b, o - a); add(o + a, b); }
  return out;
}
/* how far a stop's plate reaches from its middle: half its outer size, or, a beam block, to the far edge of its disc */
export const stopReach = el => el.shape === 'disc' ? Math.abs(el.offset) + el.aperture / 2 : el.outer / 2;
/* Signed distance to a stop's edge at (u along it, v out of the plane): positive where
   light gets through. The plate itself is a disc of the outer size. */
export function stopMargin(el) {
  const b = el.outer / 2, a = el.aperture / 2, o = el.offset, h = el.height / 2;
  const plate = (u, v) => Math.hypot(u, v) - b;
  if (el.shape === 'knife') return (u, v) => Math.max(-el.side * (u - o), plate(u, v));
  if (el.shape === 'disc') return (u, v) => Math.hypot(u - o, v) - a;
  if (stopSlitLike(el)) {
    // through any one slit, or past the plate; the nearest slit decides the edge
    const cs = stopSlitCentres(el), pitch = el.shape === 'comb' ? el.pitch : 0, c0 = cs[0], n = cs.length;
    return (u, v) => {
      let best = -Infinity;
      if (pitch > 0) {
        const i = clamp(Math.round((u - c0) / pitch), 0, n - 1);
        for (const j of [i - 1, i, i + 1]) if (j >= 0 && j < n) best = Math.max(best, a - Math.abs(u - (c0 + j * pitch)));
      } else for (const c of cs) best = Math.max(best, a - Math.abs(u - c));
      if (h > 0) best = Math.min(best, h - Math.abs(v));
      // (|u| + |v| is no less than the distance: where that is short of the plate's edge by more, the root is not wanted)
      return Math.abs(u) + Math.abs(v) - b <= best ? best : Math.max(best, plate(u, v));
    };
  }
  return (u, v) => Math.max(a - Math.hypot(u - o, v), plate(u, v));
}

/* Lens edges (the ground rim) absorb light, returned as local line segments */
export function lensEdges(el, surfs) {
  // the rim runs between one face and the next: a face is the stack of the surfaces sharing a vertex (a gap of 0
  // between them), and its edge is its widest member's
  const stacks = [];
  surfs.forEach((s, i) => { if (!i || el.gaps[i - 1] !== 0) stacks.push({ wide: s, last: i }); else { const st = stacks[stacks.length - 1]; st.last = i; if (s.semi > st.wide.semi) st.wide = s; } });
  const segs = [];
  for (let i = 0; i < stacks.length - 1; i++) {
    if (el.materials[stacks[i].last].glass === 'AIR') continue;
    const a = stacks[i].wide, b = stacks[i + 1].wide;
    for (const sgn of [1, -1]) {
      segs.push([a.z + sagFn(a, sgn*a.semi), sgn*a.semi, b.z + sagFn(b, sgn*b.semi), sgn*b.semi]);
    }
  }
  return segs;
}

/* Faces of a lens that cross, so that the glass between them has less than no thickness somewhere: [the first of the two
   (from 0), the least thickness, mm], or null. Its surfaces as elementSurfaces gives them. Two at one vertex (a gap of 0)
   are a face in pieces, one set in the other (holes, clear radii of their own), or crossed when both reach all of it. */
export function facesCross(el, surfs) {
  if (el.type !== 'lens') return null;
  for (let i = 0; i + 1 < surfs.length; i++) {
    const a = surfs[i], b = surfs[i + 1], m = el.materials[Math.min(i, el.materials.length - 1)];
    if (!m || m.glass === 'AIR' || (el.gaps[i] === 0 && (a.semi !== b.semi || (a.hole || 0) !== (b.hole || 0)))) continue;
    const lo = Math.max(a.hole || 0, b.hole || 0), hi = Math.min(a.semi, b.semi), at = (s, y) => s.z + sagFn(s, y);
    let e = Math.min(...[1, -1].map(q => at(b, q * b.semi) - at(a, q * a.semi)).filter(isFinite));
    for (let k = -32; k <= 32; k++) { const y = hi * k / 32, t = Math.abs(y) < lo ? NaN : at(b, y) - at(a, y); if (t < e) e = t; }
    if (e < -1e-9 && isFinite(e)) return [i, e];
  }
  return null;
}
/* A lens's faces as the light meets them: two that cross before the rim bound no glass past where they meet, so each ends
   there, at a sharp edge, and light further out goes by (semi brought in to it; sharp where no other glass of the lens
   reaches further). Not a cylinder's, which cross along a line. surfs, its surfaces as elementSurfaces gives them, are changed and given back. */
export function endAtCrossing(el, surfs) {
  if (el.type !== 'lens' || el.cyl || !facesCross(el, surfs)) return surfs;
  for (let i = 0; i + 1 < surfs.length; i++) {
    const a = surfs[i], b = surfs[i + 1], m = el.materials[Math.min(i, el.materials.length - 1)];
    if (!m || m.glass === 'AIR' || !(el.gaps[i] > 0) || el.gaps[i - 1] === 0 || el.gaps[i + 1] === 0) continue;
    const hi = Math.min(a.semi, b.semi), thick = y => Math.min(...[y, -y].map(v => b.z + sagFn(b, v) - a.z - sagFn(a, v)).filter(isFinite)), N = 256;
    for (let k = 1; k <= N; k++) if (thick(hi * k / N) < -1e-9) {
      let lo = hi * (k - 1) / N, up = hi * k / N;
      for (let q = 0; q < 50; q++) { const v = 0.5 * (lo + up); if (thick(v) < 0) up = v; else lo = v; }
      if (lo > 0) { a.semi = Math.min(a.semi, lo); b.semi = Math.min(b.semi, lo); a.ends = b.ends = lo; }
      break;
    }
  }
  const most = Math.max(...surfs.map(s => s.semi));
  for (const s of surfs) if (s.ends === most) s.sharp = true;
  return surfs;
}
export function frame(el) {
  const a = el.angle * deg;
  return { ox: el.x, oy: el.y, c: Math.cos(a), s: Math.sin(a) };
}
export const toLocal = (f, x, y) => { const dx = x - f.ox, dy = y - f.oy; return [dx*f.c + dy*f.s, -dx*f.s + dy*f.c]; };
export const toLocalDir = (f, x, y) => [x*f.c + y*f.s, -x*f.s + y*f.c];
export const toWorld = (f, x, y) => [f.ox + x*f.c - y*f.s, f.oy + x*f.s + y*f.c];
export const toWorldDir = (f, x, y) => [x*f.c - y*f.s, x*f.s + y*f.c];

