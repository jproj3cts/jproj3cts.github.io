import { fmtFs, fmtLen } from '../../core/format.js';
import { FIBRE_NG, cohGamma, lagOf, splitChain, splitRoot } from '../../core/coherence.js';
import { applyPulse, gsmModes, m2Of } from '../../core/pulses.js';
import { fanFromGauss, isHigherMode, lgComps, modeM2 } from '../../core/beams-hom.js';
import { wavelengthColour } from '../../core/colour.js';
import { V, project, pulsedSource } from '../../state/project.js';
import { laserHoused, laserLabels, laserSet, laserUnder, letteringInk, paintLaserWarning } from '../../core/laser-housing.js';
import { holderKind } from '../../core/holders.js';
import { checkpoint } from '../tabs.js';
import { getEl, holderOf, lampFootprint, lampRaysOf, lightOf, srcBody } from '../../state/elements.js';
import { frame, toWorld } from '../../core/mask.js';
import { RAY_PATTERNS, rayPattern, sourceLines, zOf } from '../../engines/trace.js';
import { ctx, drawHorn, getCss, bodyText, partsBw, pathLocal, plateFill, selInk, sx, sy, untinted } from '../render.js';
import { applyFibre } from '../../engines/fibre-face.js';
import { mfdRow } from './fibre.js';
import { setParam } from '../../state/params.js';
import { fanApart, gaussFromFan } from '../../engines/cavity.js';
import { fanEdgeAuto } from '../../core/fan-edge.js';
import { beginEdit, bindSync, coherenceNote, coherenceRows, endEdit, panel, propTable, renderPanel, helpLine, setStockHolder } from '../panel.js';
import { h } from '../../../../shared/ui/dom.js';
import { pulseLine } from '../panels.js';
import { LED_BACK, LED_LINES, isLedChip, ledHalf } from '../../core/led-chip.js';
import { popLine, popNote } from '../heavy.js';
import { playing } from '../sweeps.js';
import { ELEC } from '../../engines/elec.js';
import { changed } from '../actions.js';
import { gridRow, raysRow } from '../accuracy.js';
import { sayText, setProp } from '../say.js';

/* Source on the page: drawn on the bench, picked by the pointer, edited in its panel. What it is: parts/source.js */

/* what a source whose fan and waist are not of one beam (engines/cavity.js fanApart) says of itself; '' where they are */
export function fanApartSaid(el) {
  const F = fanApart(el);
  if (!F) return '';
  // (kept short: the panel sends a note of more than 240 characters to Help › About, ui/panel.js sectionise)
  const say = (w, d) => fmtLen(w) + ' wide, ' + (Math.abs(d) > 1e-4 ? 'divergence ' + String(+d.toPrecision(3)).replace('-', '\u2212') + '\u00b0' : 'collimated');
  return 'Its rays and its waist are not of one beam. At the source the rays are ' + say(el.width, el.divergence || 0) + '; the waist, which Gaussian beams and the field use, makes it ' + say(F.width, F.divergence) + '. Changing either sets the other to match.';
}

/* a Lamp: its shape seen from above at its size (a circle, or a tube's rectangle), filled with its light, and short
   strokes round it for its glow; drawn at least a few pixels across, so a millimetre's lamp can be found and picked */
const LAMP_MIN_PX = 5;
function lampHalf(el) {
  const k = 1 / V().scale, m = LAMP_MIN_PX * k, F = lampFootprint(el);
  return [Math.max(F.a, m), Math.max(F.b, m), F.round];
}
/* an LED from above: its package, its chip glowing on the front of it, and its light going out in front, shorter to the sides
   as it is dimmer there; in a housing, the housing's wall round it */
const ledBox = el => { const m = LAMP_MIN_PX / V().scale; return { hw: Math.max(ledHalf(el), m), back: Math.min(LED_BACK, -m), chip: Math.max(el.lampD / 2, 0.55 * m) }; };
function drawLed(el, sel) {
  const f = frame(el), k = 1 / V().scale, { hw, back, chip } = ledBox(el), line = (w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(); };
  pathLocal(f, [[back, -hw], [0, -hw], [0, hw], [back, hw]], true);
  ctx.fillStyle = plateFill('#9aa4ab'); ctx.fill(); line(sel ? 2 : 1.3, sel ? selInk() : getCss('--rt-source'));
  const t = 1.5 * k; pathLocal(f, [[-t, -chip], [t, -chip], [t, chip], [-t, chip]], true); ctx.fillStyle = el.colour; ctx.fill();
  const half = el.lampCone > 0 ? Math.min(89.5, el.lampCone / 2) : 90;
  if (half < 90) {
    const R = Math.hypot(hw, back) + 4 * k, P = []; for (let i = 0; i <= 40; i++) { const q = (half + (360 - 2 * half) * i / 40) * Math.PI / 180; P.push([R * Math.cos(q), R * Math.sin(q)]); }
    pathLocal(f, P); line(3, sel ? selInk() : getCss('--rt-strong'));
  }
  for (const d of [-60, -30, 0, 30, 60]) { if (Math.abs(d) > half) continue; const c = Math.cos(d * Math.PI / 180), q = Math.sin(d * Math.PI / 180), r0 = 4 * k, r1 = (4 + 7 * c) * k, y = chip * q; pathLocal(f, [[r0 * c, y + r0 * q], [r1 * c, y + r1 * q]]); line(1.5, el.colour); }
}
/* the sign on a pulsed laser's body: a pulse, on its back half, once the body is wide enough to hold it */
function drawPulseSign(el, f) {
  const { L, hw } = srcBody(el), s = V().scale, a = Math.min(0.5 * hw, L / 8, 9 / s); if (a * s < 2.5 || el.body === 'none') return;
  const x0 = laserHoused(el) ? -L + 2.6 * a : -0.7 * L, P = [];
  for (let i = -16; i <= 16; i++) { const u = i / 8; P.push([x0 + u * a, a * (1.7 * Math.exp(-u * u * 4) - 0.7)]); }
  pathLocal(f, P); ctx.strokeStyle = letteringInk(el.bodyColour || '#2b3338'); ctx.lineWidth = 1.5; ctx.stroke();
}
function drawLamp(el, sel) {
  if (isLedChip(el)) return drawLed(el, sel);
  const f = frame(el), [a, b, round] = lampHalf(el), k = 1 / V().scale;
  ctx.save();
  if (!round) pathLocal(f, [[a, -b], [a, b], [-a, b], [-a, -b]], true);
  else { ctx.beginPath(); ctx.arc(sx(el.x), sy(el.y), a * V().scale, 0, 2 * Math.PI); }
  ctx.fillStyle = el.colour; ctx.globalAlpha = 0.45; ctx.fill(); ctx.globalAlpha = 1;            // its light, gently: a lit surface, not a glare
  ctx.strokeStyle = sel ? selInk() : getCss('--rt-source'); ctx.lineWidth = sel ? 2 : 1.5; ctx.stroke();
  // in a housing: its wall seen from above, round the lamp but for its opening, which the glow alone shows through
  const half = el.lampCone > 0 ? Math.min(180, el.lampCone / 2) * Math.PI / 180 : 0;
  if (half) {
    const R = Math.max(a, b) + 4 * k, a0 = (el.angle || 0) * Math.PI / 180;
    ctx.beginPath(); ctx.arc(sx(el.x), sy(el.y), R * V().scale, -(a0 - half), -(a0 + half) + 2 * Math.PI, false);
    ctx.strokeStyle = sel ? selInk() : getCss('--rt-strong'); ctx.lineWidth = 3; ctx.stroke();
  }
  // the glow: eight short strokes out from the outline (in a housing, those through its opening)
  ctx.strokeStyle = el.colour; ctx.lineWidth = 1.5; ctx.beginPath();
  const g0 = 3 * k, g1 = 7 * k;
  for (let i = 0; i < 8; i++) {
    const t = i * Math.PI / 4, c = Math.cos(t), s = Math.sin(t);
    if (half) { const dt = Math.abs(((t - (el.angle || 0) * Math.PI / 180) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI); if (dt > half) continue; }
    // from the outline's edge in that direction (a rectangle's, or the circle's)
    const e = !round ? Math.min(Math.abs(c) > 1e-9 ? a / Math.abs(c) : Infinity, Math.abs(s) > 1e-9 ? b / Math.abs(s) : Infinity) : a;
    pathLocal(f, [[c * (e + g0), s * (e + g0)], [c * (e + g1), s * (e + g1)]]);
    ctx.stroke(); ctx.beginPath();
  }
  ctx.restore();
}
/* a Circular lamp: a point shining round the bench plane only, the quick flat fan of a 2D bench */
/* its power: with more than one wavelength, what they share between them (the name says so as lines are added) */
const powerRow = el => ({ name: 'Power', path: 'power', unit: 'mW', title: 'All it sends out: with more wavelengths, shared equally between them',
  row: r => { const t = r.querySelector('label').firstChild; bindSync(r, () => { t.data = sourceLines(el).length > 1 ? 'Power, all lines' : 'Power'; }); } });
/* a light's more wavelengths, for white light: typed, beside a list of the usual sets (each fires the same rays) */
const WL_SETS = [['', 'None'], ['486.1,656.3', 'F and C lines'], ['450,550,650', 'Visible (3)'], ['1530,1565', 'Telecom C-band']];
const wlRows = el => {
  const now = () => { const cur = el.lines.join(','); return WL_SETS.some(q => q[0] === cur) ? cur : 'custom'; };
  return [
    { name: 'More wavelengths', text: () => el.lines.join(', '), placeholder: 'nm, as 486, 656', set: v => {
      const a = v.split(/[,;\s]+/).filter(Boolean).map(Number);
      if (a.every(q => isFinite(q) && q >= 100 && q <= 20000)) el.lines = a.slice(0, 12);
    }, title: 'Wavelengths besides the first (nm), comma separated: each fires the same rays, so chromatic focal shift and lateral colour show directly' },
    { name: 'Or add a set', choose: WL_SETS, title: 'A usual set, added to the wavelength above: the power is shared equally between them all', get: now, set: v => { if (v !== 'custom') el.lines = v ? v.split(',').map(Number) : []; },
      // (kept to what is typed above it: Typed is in the list only while it is so)
      row: r => { const s = r.querySelector('select'), typed = h('option', { value: 'custom' }, 'Typed'); bindSync(s, () => { const v = now(); if (v === 'custom') s.prepend(typed); else typed.remove(); s.value = v; }); } }];
};
/* which way a lamp shines: every way (a bulb with a shape and size) or round the bench plane only (a point, quick); the
   change gives it the other's own rays and size, as a new one has */
const lampShines = el => ({ name: 'Shines', choose: [['3d', 'Every way (3D)'], ['2d', 'Round the bench plane only (2D, fast)']], get: () => (el.lampFlat ? '2d' : '3d'), set: v => {
  if (v === '2d') Object.assign(el, { lampFlat: true, lampD: 0, elev: 0, lampShape: 'sphere', rays: 180 });
  else Object.assign(el, { lampFlat: false, lampD: 1, elev: 90, lampShape: 'sphere', rays: 500, rings: 0 });
} });
/* a lamp's housing: a black can whose opening lets out a cone (lampCone, full angle; none when 0), its axis the lamp's
   direction tipped up; its rays all go through the opening, each carrying its share of the light that does */
function lampHousing(el) {
  panel.append(h('h3', null, 'Housing'), propTable(el, [
    { name: 'Opening across', path: 'lampCone', unit: '°', opts: { placeholder: 'none', blank: 0, fmt: v => (v > 0 ? String(v) : '') }, title: 'The full angle of the cone of light the housing\u2019s opening lets out; empty or 0: no housing, the lamp shines every way' },
    !el.lampFlat && !isLedChip(el) ? { name: 'Opening tipped up', path: 'lampConeUp', unit: '°', title: 'The opening\u2019s axis tipped up from the lamp\u2019s direction' } : null,
    { name: 'Light let out', unit: '%', read: () => { if (!(el.lampCone > 0)) return null; const sh = el.lampFlat ? el.lampCone / 360 : lampRaysOf(el).share; return sh === undefined ? null : String(+(100 * sh).toPrecision(3)); }, title: isLedChip(el) ? 'The share of its light that leaves through the opening: sin\u00b2 of the cone\u2019s half-angle, for a flat glowing face. The housing takes the rest.' : 'The share of the lamp\u2019s light that leaves through the opening: the cone\u2019s solid angle over the directions the lamp shines in (a circular lamp: its angle over 360°). The housing takes the rest.' }]));
  panel.append(helpLine('A housing puts every ray through its opening.', ['A lamp in a black housing whose opening lets out a cone: its rays are all spent on that cone (aim it with the lamp\u2019s direction), each carrying its share of the light that gets out, so a lens in front catches many rays, not the few of a lamp shining every way. The housing is an idealised hood: the cone is its opening, sharp-edged even for a lamp with a size, and light coming back is taken by the lamp\u2019s body, not by the can.'], 'note', 'margin-top:0.1rem'));
}
function flatLampPanel(el) {
  panel.append(h('h3', null, 'Lamp'), propTable(el, [lampShines(el),
    { name: 'Wavelength', path: 'wavelength', unit: 'nm' }, powerRow(el), darkRow(el), raysRow(el, el.lampCone > 0 ? 'Rays across it' : 'Rays round it'), ...wlRows(el)]));
  lampHousing(el);
  panel.append(helpLine('A point shining round the bench plane only: quick, for 2D benches.', ['A point whose rays leave round the bench plane only, 360° over their number apart, the first along its direction: the plain fan of a 2D bench, traced quickly. For light every way, from a lamp with a shape and size, set Shines to every way. Its power is shared by its rays, so a detector reads the share that reaches it.'], 'note', 'margin-top:0.2rem'));
}
/* an LED: its chip and its band, its housing, its rays. It is not focused or turned down to a beam here: what is in front of
   it does that */
function ledPanel(el) {
  panel.append(h('h3', null, 'Light'), propTable(el, [{ name: 'Wavelength', path: 'wavelength', unit: 'nm', title: 'The middle of its band' },
    { name: 'Bandwidth', path: 'bw', unit: 'nm', dflt: 20, title: 'The width of its spectrum, FWHM' },
    { name: 'Coherence length', read: () => fmtLen(el.wavelength * el.wavelength * 1e-6 / el.bw), title: 'The wavelength squared over the bandwidth: paths differing by more than this show no fringes' },
    powerRow(el), darkRow(el), { name: 'Chip across', path: 'lampD', unit: 'mm', dflt: 1, title: 'The side of its square glowing chip' }, raysRow(el, 'Rays')]));
  panel.append(helpLine('A flat chip that glows evenly, its light spread over everything in front of it.', ['Its rays start from all over the chip and go out in front of it, more of them straight ahead than to the sides, as a flat glowing face shines (Lambertian). Each ray carries its whole band, as ' + LED_LINES + ' wavelengths. Its light is traced as rays in every light model: a source this wide and this mixed has no single beam.'], 'note', 'margin-top:0.1rem'));
  lampHousing(el);
}
function lampPanel(el) {
  if (el.lampFlat) return flatLampPanel(el);
  // its shape and size
  panel.append(h('h3', null, 'Lamp'), propTable(el, [lampShines(el),
    { name: 'Shape', choose: [['sphere', 'Sphere'], ['cylinder', 'Cylinder']], get: () => el.lampShape, set: v => { el.lampShape = v; if (v === 'cylinder' && !isFinite(el.lampTip)) el.lampTip = 90; } },
    { name: 'Diameter', path: 'lampD', unit: 'mm', opts: { placeholder: '0: a point' } },
    ...(el.lampShape === 'cylinder' ? [{ name: 'Length', path: 'lampL', unit: 'mm' }, { name: 'Axis tipped up', path: 'lampTip', unit: '°', opts: { placeholder: '90: standing' } }] : [])]));
  panel.append(helpLine('It shines all round from its surface; its body takes light that comes back to it.', ['A lamp with a size sends each ray from its face as seen that way, from all across it, as a glowing surface looks: so its size shows, a lens imaging it as a patch its size times the magnification, and a lighthouse’s beam spreading by the lamp’s size over the lens’s focal length. A cylinder’s axis lies along the lamp’s direction tipped up by its tip: 90° stands it up, 0° lays it along its direction. Each ray starts from across the face the lamp shows its way, in 3D: a sphere’s disc, a cylinder’s side and ends, so rays leave from all its heights too. A diameter of 0 makes it a point. Its body absorbs light that comes back to it, as a bulb in front of a mirror does.'], 'note', 'margin-top:0.1rem'));
  lampHousing(el);
  // its light
  panel.append(h('h3', null, 'Light'));
  panel.append(propTable(el, [{ name: 'Wavelength', path: 'wavelength', unit: 'nm' }, powerRow(el), darkRow(el), ...wlRows(el)]));
  // its rays: spread evenly over the directions it shines in, rings of them above and below the plane (0: a flat fan)
  panel.append(h('h3', null, 'Rays'));
  panel.append(propTable(el, [raysRow(el, 'Rays in all'), { name: 'Up and down to', path: 'elev', unit: '°', opts: { placeholder: '0: flat' } },
    el.elev > 0 ? { name: 'Rings each way', path: 'rings', opts: { placeholder: 'auto', blank: 0, fmt: v => (v > 0 ? String(v) : '') } } : null]));
  const tot = h('p', { class: 'note', style: 'margin-top:0.1rem' });
  bindSync(tot, () => { const W = 1 + (el.lines || []).length, L = lampRaysOf(el), rings = new Set(L.map(q => q[4].toFixed(6))).size; sayText(tot, L.length + ' rays' + (el.lampCone > 0 ? ' through its housing\u2019s opening' : rings > 1 ? ' over ' + rings + ' rings' + (el.elev >= 90 ? ', every way' : ', to ' + el.elev + '° up and down') : ' round it') + (W > 1 ? ', at each of ' + W + ' wavelengths' : '') + (el.pol === 'unpolarised' ? ', each in two halves (unpolarised)' : '') + '.'); });
  panel.append(tot);
  panel.append(h('p', null, 'Its rays in all are spread evenly over the directions it shines in: every way (Up and down to 90°), or a band about the bench plane, in rings of latitude, each ring given rays by its share of the sphere and every other ring turned half a step, so they pack evenly. Its power is shared by them all; more wavelengths each fire the same rays.'));
}

/* the housing's colour, picked */
function colourCell(el) {
  const c = h('input', { type: 'color', 'aria-label': 'Housing colour' });
  bindSync(c, () => { c.value = el.bodyColour; });
  c.addEventListener('change', () => { checkpoint(); el.bodyColour = c.value; changed(false); });
  return c;
}
/* the lettering on a housing's top as it is seen from above, along it and the right way up */
function drawLettering(el, f) {
  const { warn, text } = laserLabels(el), s = V().scale, a = ((el.angle || 0) % 360 + 360) % 360, turn = -(a + (a > 90 && a <= 270 ? 180 : 0)) * Math.PI / 180;
  const at = (x, fn) => { const [X, Y] = toWorld(f, x, 0); ctx.save(); ctx.translate(sx(X), sy(Y)); ctx.rotate(turn); (partsBw() || el.lineColour ? g => g() : untinted)(fn); ctx.restore(); };
  if (warn && warn.wid * s >= 4) at(warn.x, () => paintLaserWarning(ctx, warn.len * s, warn.wid * s));
  if (text && text.size * s >= 4) at(text.x, () => {
    ctx.font = '600 ' + (text.size * s).toFixed(1) + 'px ' + (getCss('--jek-sans') || 'sans-serif'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    bodyText(letteringInk(el.bodyColour), el.bodyText, 0, 0, text.len * s);
  });
}

function drawSource(el, sel) {
  if (el.lamp) return drawLamp(el, sel);
  if (el.mmw && !el.mmw.part) return drawHorn(el, sel);
  const f = frame(el);
  const k = 1 / V().scale;             // px → mm
  const { L, hw } = srcBody(el);
  // (its body is drawn from above; here its emitting face in the ray colour, a strip inside the front of the body)
  const ew = Math.min(hw, el.width / 2), ed = Math.min(L * 0.5, 3 * k);
  pathLocal(f, [[-ed, -ew], [0, -ew], [0, ew], [-ed, ew]], true);
  ctx.fillStyle = el.colour; ctx.fill();
  if (laserHoused(el)) drawLettering(el, f);
  if (pulsedSource(el)) drawPulseSign(el, f);
}

/* the fan's soft edge: automatic (enough for the field grid) until a value is typed, 0 included */

function edgeRows(el) {
  if (el.softAuto !== false) el.soft = fanEdgeAuto(el.width, el.popN);
  return [
    // typing a value, 0 included, ends the automatic one
    { name: 'Edge softness', path: 'soft', unit: 'mm', opts: { onTake: () => { el.softAuto = false; } } },
    { name: 'Automatic: just enough for the field grid', tick: () => { const a = fanEdgeAuto(el.width, el.popN); if (el.softAuto !== false && el.soft !== a) el.soft = a; return el.softAuto !== false; },
      set: on => { el.softAuto = on; if (on) el.soft = fanEdgeAuto(el.width, el.popN); } }];
}

/* a source's polarisation as seen looking along its beam: the bench plane across (p in it, s out of it), and its electric
   field's swing: one line for a linear state (s, p or at its angle from p), lines every way for unpolarised light */
function polDiagram(el) {
  const cv = h('canvas', { class: 'rt-poldiag', width: 96, height: 96, role: 'img' });
  const txt = h('span'), cap = h('p', { class: 'rt-polcap' }, h('b', null, 'Looking along the beam'), h('br'), txt);
  const box = h('div', { class: 'rt-polbox' }, cv, cap);
  let drawn = '';
  const draw = () => {
    const g = cv.getContext && cv.getContext('2d');
    const P = el, pol = P.pol, ang = pol === 's' ? 90 : pol === 'p' ? 0 : pol === 'linear' ? (+P.polAngle || 0) : null;
    // (drawn again only where what it shows has changed: a canvas set to its size and font at each picture of a drag has the
    // styles of the whole page worked out for it)
    const now = [pol, ang, el.colour, window.devicePixelRatio, getCss('--jek-ink'), getCss('--jek-ink-soft'), getCss('--jek-sans')].join('|');
    if (now === drawn) return;
    drawn = now;
    sayText(txt, pol === 'unpolarised' ? 'Unpolarised: its field swings every way across the beam, half s and half p.'
      : pol === 's' ? 's: its field swings out of the bench plane.' : pol === 'p' ? 'p: its field swings in the bench plane.'
        : 'Linear, ' + (+(+P.polAngle || 0).toPrecision(4)) + '° from p (the bench plane) towards s.');
    cv.setAttribute('aria-label', 'Its polarisation, looking along the beam: ' + txt.textContent);
    if (!g) return;
    const dpr = window.devicePixelRatio || 1, W = 96;
    cv.width = W * dpr; cv.height = W * dpr; cv.style.width = W + 'px'; cv.style.height = W + 'px';
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, W);
    const ink = getCss('--jek-ink') || '#222', soft = getCss('--jek-ink-soft') || '#777', c = W / 2, r = 34;
    // the beam's cross-section, the bench plane through it, and the two directions named
    g.fillStyle = (el.colour || '#d33') + '22'; g.beginPath(); g.arc(c, c, r, 0, 2 * Math.PI); g.fill();
    g.strokeStyle = soft; g.lineWidth = 1; g.stroke();
    g.setLineDash([3, 3]); g.beginPath(); g.moveTo(4, c); g.lineTo(W - 4, c); g.stroke(); g.setLineDash([]);
    g.fillStyle = soft; g.font = '10px ' + (getCss('--jek-sans') || 'sans-serif'); g.textBaseline = 'middle';
    g.textAlign = 'right'; g.fillText('p', W - 3, c - 8); g.textAlign = 'center'; g.fillText('s', c + 8, 7);
    // its field's swing: a double-headed arrow (or one each way, faint, for unpolarised light)
    const arrow = (deg, a) => {
      const t = deg * Math.PI / 180, dx = Math.cos(t) * (r - 6), dy = -Math.sin(t) * (r - 6);
      g.globalAlpha = a; g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = 2;
      g.beginPath(); g.moveTo(c - dx, c - dy); g.lineTo(c + dx, c + dy); g.stroke();
      for (const sg of [1, -1]) {
        const x = c + sg * dx, y = c + sg * dy, ux = sg * Math.cos(t), uy = -sg * Math.sin(t);
        g.beginPath(); g.moveTo(x, y); g.lineTo(x - 7 * ux - 4 * uy, y - 7 * uy + 4 * ux); g.lineTo(x - 7 * ux + 4 * uy, y - 7 * uy - 4 * ux); g.closePath(); g.fill();
      }
      g.globalAlpha = 1;
    };
    if (ang === null) for (const d of [0, 45, 90, 135]) arrow(d, 0.45); else arrow(ang, 1);
    // a linear state's angle from p, marked
    if (pol === 'linear' && Math.abs(ang) > 1) {
      const t = ang * Math.PI / 180;
      g.strokeStyle = soft; g.lineWidth = 1; g.beginPath(); g.arc(c, c, 15, -Math.max(t, 0), -Math.min(t, 0)); g.stroke();
    }
  };
  bindSync(box, draw);
  return box;
}
// (at 0 mW it is not launched at all: said beside its power)
const darkRow = el => ({ name: 'Light sent', read: () => (el.power > 0 ? null : 'none'), title: 'At 0 mW it sends no light, in any light model' });
/* a pulsed laser's pulse: how long it is at its transform limit, in fs, ps or ns as it reads best, its shape, how many a
   second and the chirp it leaves with. A copy split from a pulsed laser has that laser's */
const tauScale = v => (v >= 1e6 ? { unit: 'ns', k: 1e6 } : v >= 1e3 ? { unit: 'ps', k: 1e3 } : { unit: 'fs', k: 1 });
function sourcePulse(el, root) {
  panel.append(h('h3', null, 'Pulse'));
  const pl = h('p', { class: 'note', style: 'margin-top:0.5rem' });
  if (root !== el) bindSync(pl, () => sayText(pl, 'The pulse is ' + root.name + '\u2019s: ' + fmtFs(root.tau) + ', ' + (root.pshape === 'gauss' ? 'Gaussian' : 'sech\u00b2') + '. The extra fibre below delays it.'));
  else {
    panel.append(propTable(el, [
      { name: 'Duration', path: 'tau', unit: 'fs', opts: { scale: tauScale, refuse: v => (v > 0 ? '' : 'A pulse has a duration. For a steady beam, add a CW laser') }, title: 'FWHM of its intensity at its transform limit. Type fs, ps or ns' },
      { name: 'Shape', choose: [['sech2', 'sech\u00b2'], ['gauss', 'Gaussian']], get: () => el.pshape, set: v => { el.pshape = v; applyPulse(el); }, title: 'sech\u00b2: a soliton\u2019s, as from a Kerr-lens mode-locked laser; or Gaussian' },
      { name: 'Rep. rate', path: 'rep', unit: 'MHz' }, { name: 'Chirp, GDD', path: 'gdd0', unit: 'fs\u00b2', dflt: 0 }]));
    bindSync(pl, () => sayText(pl, pulseLine(el)));
  }
  panel.append(pl);
}
function sourcePanel(el) {
  if (isLedChip(el)) return ledPanel(el);
  if (el.lamp) return lampPanel(el);
  panel.append(h('h3', null, 'Light'));
  const col = h('input', { type: 'color', 'aria-label': 'Colour' });
  col.addEventListener('input', () => { beginEdit(col); el.colour = col.value; el.colourAuto = false; changed(false); });
  col.addEventListener('change', endEdit);
  bindSync(col, () => { col.value = el.colour; });
  const root = splitRoot(el), linked = root !== el;
  // its wavelength (a copy split from a laser has the laser's) and power; more wavelengths; the colour it is drawn in
  panel.append(propTable(el, [
    linked ? { name: 'Wavelength', unit: 'nm', read: () => String(root.wavelength), title: 'Set on ' + root.name } : { name: 'Wavelength', path: 'wavelength', unit: 'nm' },
    powerRow(el), darkRow(el),
    ...wlRows(el),
    { name: 'Colour from its wavelength', tick: () => !!el.colourAuto, set: on => { el.colourAuto = on; if (on) el.colour = wavelengthColour(el.wavelength); } },
    el.colourAuto ? null : { name: 'Colour', cell: col }]));
  panel.append(h('p', null, 'Each extra wavelength fires the same fan of rays, so chromatic focal shift and lateral colour show up directly. Set width to 0 and give a divergence for a point source, or divergence to 0 for a collimated beam.'));

  if (pulsedSource(el)) sourcePulse(el, root);
  // (made the other kind by a script or a sweep: its panel is that kind's)
  const pulsedNow = pulsedSource(el);
  bindSync(panel.lastChild, () => { if (pulsedSource(el) !== pulsedNow) setTimeout(renderPanel); });
  // what it looks like: a laser module, a laser in its housing, a chip's die (a VCSEL, an LED), or nothing (inside a device drawn round it)
  if (!el.mmw) {
    panel.append(h('h3', null, 'Body'), propTable(el, [
      { name: 'Body', choose: [['module', 'Laser module'], ['head', 'Laser head'], ['tunable', 'Tunable diode laser'], ['hene', 'HeNe tube'], ['chip', 'Chip'], ['none', 'None']], get: () => el.body || 'module',
        set: v => { const H = holderOf(el); if (H && H.bodies.some(b => b.stock) && !holderKind({ ...el, body: v })) setStockHolder(el, '', false); laserSet(el, v); setTimeout(renderPanel); },
        title: 'How it is drawn and held. A laser module: 60 mm long and 11 mm across, in a V-clamp; in its holder it stops light that meets it. A laser head, a tunable diode laser or a HeNe tube: a housing at its own size, standing on posts. A chip: a millimetre deep (a VCSEL\u2019s or an LED\u2019s die). None: for a source inside a device modelled round it, or one that light can pass. The light it gives is the same.' },
      ...(laserHoused(el) ? [
        { name: 'Length', path: 'bodyL', unit: 'mm' }, { name: el.body === 'hene' ? 'Diameter' : 'Width', path: 'bodyW', unit: 'mm' },
        ...(el.body === 'hene' ? [] : [{ name: 'Height', path: 'bodyH', unit: 'mm' }, { name: 'Beam above its base', path: 'bodyB', unit: 'mm' }]),
        { name: 'Housing colour', cell: colourCell(el) },
        { name: 'Lettering', text: () => el.bodyText || '', set: v => { if (v) el.bodyText = v.slice(0, 40); else delete el.bodyText; }, placeholder: 'on its top' },
        { name: 'Warning label', tick: () => !!el.bodyWarn, set: on => { el.bodyWarn = on; }, title: 'The yellow laser warning label on its top.' }] : [])]));
    if (laserHoused(el)) {
      const low = h('p', { class: 'note', style: 'margin-top:0.3rem' });
      bindSync(low, () => { const d = laserUnder(el) - zOf(el); setProp(low, 'hidden', !(d > 1e-6)); sayText(low, d > 1e-6 ? 'Its underside is ' + fmtLen(d) + ' below the breadboard: raise the beam, or lower where it leaves the housing.' : ''); });
      panel.append(low, h('p', { class: 'note', style: 'margin-top:0.3rem' }, 'Light that meets the housing or its posts stops there, light sent back into the laser too.'));
    }
  }
  // the ray fan (always traced; the bench's Light turns the rays off for every source)
  panel.append(h('h3', null, 'Rays'));
  {
    panel.append(propTable(el, [
      { name: 'Beam width', path: 'width', unit: 'mm' },
      { name: 'Divergence', path: 'divergence', unit: '°', dflt: 0, title: 'Its full angle of spread: 0 collimated, negative converging' },
      { name: 'Point source', read: () => (el.width > 0 || el.divergence ? null : 'needs a divergence'), title: 'With no width, the divergence alone sets the beam' },
      raysRow(el, 'Rays'),
      // (those spread up and down too, or from more than one point of what it looks like: more than the row above says)
      { name: 'Rays in all', read: () => { const n = rayPattern(el, el.rays).length * (el.angularSize > 0 ? el.angularRays || 5 : 1); return n === el.rays ? null : n; }, title: 'What its pattern makes of that many rays across the beam, at each wavelength' },
      // how wide the source looks (the sun, half a degree): rays across that angle from each point of the beam
      { name: 'Angular size', path: 'angularSize', unit: '°', dflt: 0, opts: { placeholder: 'a point', blank: 0 } },
      el.angularSize > 0 ? { name: 'Rays across it', path: 'angularRays' } : null,
      // the pattern across the beam: the line of the 2D bench, or spread up and down too
      { name: 'Rays across the beam', choose: RAY_PATTERNS, get: () => el.pattern || 'line', set: v => { if (v === 'line') delete el.pattern; else el.pattern = v; } },
      // a line of rays standing for a round beam's power (an f-stop halves it, as in 3D)
      el.pattern ? null : { name: 'Power as across a round beam', tick: () => !!el.round, set: on => { if (on) el.round = true; else delete el.round; },
        title: 'Each ray carries the ring of a round beam it stands for, so an iris at half the width passes a quarter of the light, and one f-stop halves it' }]));
    if (Math.abs(el.divergence) >= 360) panel.append(h('p', { class: 'note', style: 'margin-top:0.3rem' }, 'A lamp: its rays all round, evenly spaced.'));
    if (el.angularSize > 0) panel.append(h('p', { class: 'note', style: 'margin-top:0.3rem' }, (el.angularRays || 5) + ' rays across its ' + el.angularSize + '\u00b0 from each point: ' + rayPattern(el, el.rays).length * (el.angularRays || 5) + ' in all.'));
    const pn = h('p', { class: 'note', style: 'margin-top:0.3rem' });
    bindSync(pn, () => { const N = rayPattern(el, el.rays).length; sayText(pn, N + ' rays' + (el.pattern ? ' across the beam, up and down it too' : ' in the bench plane') + ', each traced in 3D; a screen\u2019s Rays tab shows where they land.'); });
    panel.append(pn);
  }
  // what its field starts from: a Gaussian beam along its axis (a new source's), or even illumination across the fan (a
  // uniform pupil: a lens's Airy pattern, Strehl and MTF); the bench's light model is the same for every source
  panel.append(h('h3', null, 'Field'));
  panel.append(propTable(el, [{ name: 'Starts from', choose: [['gauss', 'A Gaussian beam'], ['flat', 'Even illumination']], title: 'A Gaussian beam along its axis, or even illumination across the ray fan: a uniform pupil, as a lens\u2019s Airy pattern, Strehl and MTF are worked out from',
    get: () => (el.gauss ? 'gauss' : 'flat'), set: v => { el.gauss = v === 'gauss'; if (el.gauss) gaussFromFan(el); } }]));
  if (!el.gauss) {
    // the fan's width and divergence shape the field: a top-hat of its width, its edge soft enough for the grid
    if (lightOf().field) panel.append(propTable(el, edgeRows(el)));
    panel.append(helpLine('The field starts as even illumination across the fan.', ['The field starts as even illumination across the ray fan: a uniform pupil of its width (its edge soft just enough for the grid) and its divergence, as a lens\u2019s textbook Airy pattern, Strehl ratio and diffraction-limited MTF assume. Choose A Gaussian beam for a laser.'], 'note', 'margin-top:0.4rem'));
  }
  else {
    const lam0 = () => el.wavelength * 1e-6;
    panel.append(propTable(el, [
      { name: 'Launch from a single-mode fibre', tick: () => !!el.fibre, set: on => { if (on) { el.fibre = { core: 4.4, na: 0.12 }; applyFibre(el); } else delete el.fibre; } },
      ...(el.fibre ? [{ name: 'Fibre core', path: 'fibre.core', unit: 'µm' }, { name: 'Fibre NA', path: 'fibre.na' }, mfdRow('Fibre mode field diameter', () => el.fibre.core, () => el.fibre.na, v => setParam(el, 'fibre.na', v), () => el.wavelength)] : [
        { name: 'Waist radius', path: 'w0', unit: 'mm' },
        { name: 'Waist at', path: 'z0', unit: 'mm', dflt: 0, title: 'How far ahead of the source its waist sits; negative puts it behind' },
        { name: 'Beam mode', choose: [['gauss', 'Gaussian TEM₀₀'], ['hg', 'Hermite–Gauss'], ['lg', 'Laguerre–Gauss']], get: () => el.tem, set: v => { el.tem = v; fanFromGauss(el); },
          title: 'Gaussian (TEM₀₀); Hermite–Gauss HGₘₙ, m and n nodes in and out of the bench plane; Laguerre–Gauss LGₚₗ, a vortex of charge l' },
        ...(el.tem === 'gauss' ? [{ name: 'M² (beam quality)', path: 'm2', dflt: 1 }] : el.tem === 'hg' ? [{ name: 'm (in the plane)', path: 'hm' }, { name: 'n (out of it)', path: 'hn' }]
          : [{ name: 'p (radial order)', path: 'lp' }, { name: 'l (vortex charge)', path: 'll' }])]),
      // what follows from them, for a plain Gaussian beam (a higher mode's are in the line under)
      { name: 'Rayleigh range', read: () => (isHigherMode(el) ? null : fmtLen(Math.PI * el.w0 * el.w0 / (m2Of(el) * lam0()))) },
      { name: 'Far-field half-angle', unit: 'mrad', read: () => (isHigherMode(el) ? null : String(+(1000 * m2Of(el) * lam0() / (Math.PI * el.w0)).toPrecision(3))) }]));
    // a file's fan and waist that are not of one beam: which light uses which
    const apart = h('p', { class: 'note', style: 'margin-top:0.5rem' });
    bindSync(apart, () => { sayText(apart, fanApartSaid(el)); setProp(apart, 'hidden', !apart.textContent); });
    panel.append(apart);
    const line = h('p', { class: 'note', style: 'margin-top:0.5rem' });
    bindSync(line, () => {
      if (isHigherMode(el)) {
        setProp(line, 'hidden', false);
        const lam = el.wavelength * 1e-6, [mx, my] = modeM2(el), zR = Math.PI * el.w0 * el.w0 / lam;
        sayText(line, (el.tem === 'hg' ? 'HG' + el.hm + el.hn : 'LG' + el.lp + (el.ll < 0 ? '\u2212' : '') + Math.abs(el.ll)) + ' of a Gaussian of waist ' + fmtLen(el.w0) +
          ': M\u00b2 ' + mx + (my !== mx ? ' in the bench plane, ' + my + ' out of it' : '') + ', so its second-moment waist is ' + fmtLen(el.w0 * Math.sqrt(mx)) + (my !== mx ? ' (' + fmtLen(el.w0 * Math.sqrt(my)) + ' out of the plane)' : '') +
          ' and its far-field half-angle ' + (+(1000 * Math.sqrt(mx) * lam / (Math.PI * el.w0)).toPrecision(3)) + ' mrad; Rayleigh range ' + fmtLen(zR) + '. ' +
          (el.tem === 'lg' ? 'It is carried as a coherent sum of ' + lgComps(el.lp, el.ll).length + ' Hermite\u2013Gauss modes, each with its own Gouy phase, so a pair of cylindrical lenses converts it as in the lab. ' : '') +
          'The diffracted field uses the 2D model.');
        return;
      }
      const lam = el.wavelength * 1e-6, M2 = m2Of(el);
      const zR = Math.PI * el.w0 * el.w0 / (M2 * lam);
      setProp(line, 'hidden', !(M2 > 1));                       // (a plain Gaussian beam's two figures are rows of the table above)
      sayText(line, 'Rayleigh range ' + fmtLen(zR) + ', far-field half-angle ' +
        (+(1000 * M2 * lam / (Math.PI * el.w0)).toPrecision(3)) + ' mrad.' +
        (M2 > 1 ? ' With M\u00b2 above 1 the beam is partly coherent across itself: a sum of ' + gsmModes(M2).length +
          ' Hermite\u2013Gauss modes of a Gaussian ' + (+Math.sqrt(M2).toPrecision(3)) + '\u00d7 narrower, added as powers (a Gaussian Schell-model beam, as from a multimode laser or an LED). The diffracted field runs once per mode, so it is that much slower.' : ''));
    });
    panel.append(line);
    // how it is shown (envelope, field) is the bench's, for every source alike; how its field is worked out is its own
    panel.append(propTable(el, [
      { name: 'Field model', choose: [['auto', 'Round if it can'], ['2d', 'Always 2D']], get: () => el.popModel, set: v => { el.popModel = v; }, title: 'Round if it can: a radial profile while the beam stays round, 2D once it is not; Always 2D: a 2D field throughout, with polarisation' },
      gridRow(el)]));
    panel.append(helpLine('Rays, beams or field: one model for the whole bench.', ['Whether the light is rays, Gaussian beams or their diffracted field, drawn and read, is set for the whole bench: View, or the Bench panel\u2019s Light (click empty bench).'], 'note', 'margin-top:0.4rem'));
    if (lightOf().field) {
      const pn = h('p', { class: 'note', style: 'margin-top:0.5rem' });
      const line = popLine();
      bindSync(pn, () => sayText(pn, line(popNote(el), playing.size > 0 || ELEC.drivesMoving())));
      panel.append(pn);
      panel.append(h('p', { style: 'margin-top:0.5rem' }, 'The field is propagated by diffraction, physical optics propagation with a pilot Gaussian choosing between near- and far-field steps. Each surface is a phase screen found by tracing rays through the real surface, so aberrations and clear apertures are included. While the beam stays round it is a radial profile moved with Hankel transforms; a tilted curved face, a tilted refracting face, an off-axis segment or an off-centre hit makes it a 2D field with separate pilots in and out of the bench plane, and what you see is the cut through the plane. Each slice is scaled to its own peak; the dashed lines are the 1/e\u00b2 radius of the Gaussian envelope for comparison.'));
    }
    panel.append(h('p', { style: 'margin-top:0.5rem' }, 'The waist sits this far ahead of the source; negative puts it behind. The ray fan\u2019s width and divergence (under Rays) stay in step with this: the rays are the wavefront normals, so the fan spans the beam diameter and a converging beam gives a negative divergence.'));
  }

  panel.append(h('h3', null, 'Polarisation and coherence'));
  // its polarisation drawn, as seen along the beam; then its state, the laser it is split from, its spectrum
  panel.append(polDiagram(el));
  // its polarisation; the laser it is split from, if any (one launch with it); its spectrum: two to a row
  const others = project.elements.filter(e => e.type === 'source' && !isLedChip(e) && e !== el && !splitChain(e).includes(el));
  const pulsed = !linked && el.tau > 0;
  panel.append(propTable(el, [
    { name: 'State', choose: [['unpolarised', 'Unpolarised'], ['s', 's (out of plane)'], ['p', 'p (in plane)'], ['linear', 'Linear, at angle']], get: () => el.pol, set: v => { el.pol = v; } },
    el.pol === 'linear' ? { name: 'Angle from p', path: 'polAngle', unit: '°' } : null,
    { name: 'Split from', choose: [['', 'Its own laser'], ...others.map(e => [e.id, e.name])], get: () => (el.splitFrom && getEl(el.splitFrom) ? el.splitFrom : ''), set: v => { el.splitFrom = v || null; },
      title: 'Another source this one’s light is split from before the bench (a fibre coupler): the two interfere' },
    ...(linked ? [{ name: 'Phase against it', path: 'splitPhase', unit: '°' }, { name: 'Extra fibre', path: 'splitPath', unit: 'mm' }] : []),
    ...(!linked && !pulsed ? coherenceRows(el) : [])]));
  panel.append(h('p', null, 'Everything here happens in one plane, so s and p never mix: each surface simply splits their power differently.'));
  if (linked) {
    const sl = h('p', { class: 'note', style: 'margin-top:0.2rem' });
    bindSync(sl, () => {
      const r = splitRoot(el), lag = lagOf(el), g = cohGamma(r);
      sayText(sl, 'Light from ' + r.name + ', split before it reaches the bench (a fibre coupler, say): the two add as fields wherever they meet, so they interfere. ' +
        'This one keeps its own power, place, beam and polarisation; its wavelength and line are ' + r.name + '’s. ' +
        'The phase between them is set by the fibres to within a wavelength, which in practice drifts: sweep it to see the fringes move. ' +
        'The extra fibre is counted at a group index of ' + FIBRE_NG + ': ' + fmtLen(Math.abs(lag)) + ' of optical path against ' + r.name +
        (g ? ', so fringes with its light have at most ' + (+g(lag).toPrecision(3)) + ' of full contrast.' : ', which matters only once the laser has a coherence length (set on ' + r.name + ').'));
    });
    panel.append(sl);
  }
  const cl = h('p', { class: 'note', style: 'margin-top:0.2rem' });
  bindSync(cl, () => {
    if (linked) { sayText(cl, 'The line is ' + splitRoot(el).name + '\u2019s' + (el.coh > 0 ? ': coherence length ' + fmtLen(el.coh) + '.' : ': a single frequency.')); return; }
    if (el.tau > 0) { sayText(cl, 'Set by the pulse (above): coherence length ' + fmtLen(el.coh) + ', Gaussian.'); return; }
    sayText(cl, coherenceNote(el));
  });
  panel.append(cl);
}
function hitSource(el, lx, ly, tol) { if (isLedChip(el)) { const B = ledBox(el); return lx <= tol + 1 / V().scale && lx >= B.back - tol && Math.abs(ly) <= B.hw + tol; } if (el.lamp) { const [a, b, round] = lampHalf(el); return !round ? Math.abs(lx) <= a + tol && Math.abs(ly) <= b + tol : Math.hypot(lx, ly) <= a + tol; } const { L, hw } = srcBody(el); return lx <= tol && lx >= -L - tol && Math.abs(ly) <= hw + tol; }

export const SOURCE_UI = {
  draw: drawSource, hit: hitSource, panel: sourcePanel, rank: 0, table: true,
};
