import { h } from '../../../shared/ui/dom.js';
import { EMBED } from '../../../shared/core/runtime.js';
import { benchView, CLOCK } from '../state/clock.js';
import { lightMode } from '../state/elements.js';
import { benchPlays, driveFollowed, driveFollows, driveFrom, drivesHeld, momentSaid, pauseBench, playBench, setCycle, setView, slowSaid } from './drives.js';
import { FIELD_FRAMES } from './sweeps.js';
import { sayText, setProp } from './say.js';

/* How the bench is seen in time, beside the light at its foot and drawn as it is: Play, then Steady state | Live | Slow
   motion, the one in use marked (ui/drives.js says what each is). Play is for all that moves on the bench, its sweeps too.
   Over it in Slow motion: how much slower, how long a cycle takes, and which drive it follows where there are several; and
   paused, the moment on show. Only on a bench with something driven. Where the three do not fit, the one in use
   stands alone and opens them. An embed has its own Play. */
const TIME_VIEWS = [['steady', 'Steady state', 'What the drives’ cycle averages to'], ['live', 'Live', 'In real time: a drive up to 5 Hz is seen moving, a quicker one at its average'],
  ['slow', 'Slow motion', 'Slowed until the drive followed goes through a cycle in 2, 4 or 8 s; quicker ones at their average. A servo’s lock can be followed too']];
const fieldTip = () => '. In the diffracted field the light is shown in ' + FIELD_FRAMES + ' steps a cycle, each once its field is worked out';
let VS = null;
const timeListOpen = on => { setProp(VS.list, 'hidden', !on); VS.said.style.visibility = on ? 'hidden' : ''; VS.one.setAttribute('aria-expanded', String(on)); };
function pickView(v) { const back = VS.small && VS.wrap.contains(document.activeElement); timeListOpen(false); setView(v); if (back) VS.one.focus(); }
function makeTimeSwitch() {
  const stage = document.getElementById('stage');
  if (EMBED || !stage) return false;
  const play = h('button', { type: 'button', class: 'play', onclick: () => (benchPlays() ? pauseBench() : playBench()) });
  const wide = TIME_VIEWS.map(([k, name, title]) => [k, h('button', { type: 'button', 'data-view': k, 'aria-pressed': 'false', title, onclick: () => pickView(k) }, name)]);
  const items = TIME_VIEWS.map(([k, name, title]) => [k, h('button', { type: 'button', role: 'menuitemradio', 'data-view': k, 'aria-checked': 'false', title, onclick: () => pickView(k) }, name)]);
  const word = h('span'), one = h('button', { type: 'button', class: 'on one', 'aria-haspopup': 'true', 'aria-expanded': 'false', title: 'How the bench is seen in time: click for the other two', onclick: () => timeListOpen(VS.list.hidden) }, word);
  const three = h('div', { class: 'three' }, ...wide.map(w => w[1])), list = h('div', { class: 'list', role: 'menu', hidden: true }, ...items.map(w => w[1]));
  const rate = h('span'), moment = h('span', { title: 'The moment on show, by the bench’s own clock' });
  const pace = h('select', { 'aria-label': 'How long a cycle takes in Slow motion', onchange: () => setCycle(+pace.value) }, ...[2, 4, 8].map(s => h('option', { value: String(s) }, s + ' s a cycle')));
  const sel = h('select', { 'aria-label': 'What Slow motion follows', onchange: () => setView('slow', sel.value) }), follow = h('label', null, 'Follow: ', sel);
  const said = h('div', { class: 'said', hidden: true }, moment, rate, follow, pace);
  const wrap = h('div', { class: 'rt-v3dswitch rt-lightswitch rt-viewswitch', role: 'group', 'aria-label': 'Time: steady state, live or slow motion', hidden: true }, play, three, one, list, said);
  stage.append(wrap);
  VS = { wrap, play, three, one, word, list, wide, items, said, rate, moment, pace, follow, sel, small: false, shown: '', opts: '', fit: null };
  document.addEventListener('pointerdown', e => { if (!VS.list.hidden && !wrap.contains(e.target)) timeListOpen(false); }, true);
  wrap.addEventListener('keydown', e => { if (e.key === 'Escape' && !VS.list.hidden) { e.stopPropagation(); timeListOpen(false); VS.one.focus(); } });
  return true;
}
/* kept to the bench as it is: asked at each drawing of it */
export function viewSwitchShown() {
  if (!(VS || makeTimeSwitch())) return;
  const A = driveFollows(), v = benchView(), run = benchPlays(), g = v === 'slow' ? driveFollowed() : null, at = v !== 'steady' && !run && drivesHeld() ? momentSaid() : '', field = lightMode() === 'field';
  const now = JSON.stringify([A.map(q => [q.id, q.f, driveFrom(q)]), v, run, g && g.id, CLOCK.rate, CLOCK.cycle, at, field]);
  if (now === VS.shown) return;
  VS.shown = now;
  const was = VS.wrap.hidden;
  setProp(VS.wrap, 'hidden', !A.length);
  sayText(VS.play, run ? '\u275a\u275a' : '\u25b6'); VS.play.title = (run ? 'Pause' : 'Play') + ' all that moves on the bench'; VS.play.setAttribute('aria-label', run ? 'Pause' : 'Play');
  for (const [k, b] of VS.wide) { b.classList.toggle('on', k === v); b.setAttribute('aria-pressed', String(k === v)); }
  for (const [k, b] of [...VS.wide, ...VS.items]) setProp(b, 'title', TIME_VIEWS.find(q => q[0] === k)[2] + (field && k !== 'steady' ? fieldTip() : ''));
  for (const [k, b] of VS.items) { b.classList.toggle('on', k === v); b.setAttribute('aria-checked', String(k === v)); }
  sayText(VS.word, TIME_VIEWS.find(q => q[0] === v)[1]);
  setProp(VS.said, 'hidden', !g && !at);
  sayText(VS.moment, at ? 'Paused at ' + at : ''); setProp(VS.moment, 'hidden', !at);
  for (const q of [VS.rate, VS.pace, VS.follow]) setProp(q, 'hidden', !g);
  if (g) {
    sayText(VS.rate, slowSaid()); setProp(VS.rate, 'title', 'How much of the bench’s time goes by in a second' + (field ? fieldTip() : ''));
    setProp(VS.pace, 'hidden', !!g.lock); VS.pace.value = String(CLOCK.cycle); setProp(VS.follow, 'hidden', A.length < 2 && !g.lock);
    const opts = JSON.stringify(A.map(q => [q.id, driveFrom(q)]));
    if (opts !== VS.opts) { VS.opts = opts; VS.sel.replaceChildren(...A.map(q => h('option', { value: q.id }, driveFrom(q)))); }
    VS.sel.value = g.id;
  }
  if (was !== VS.wrap.hidden && VS.fit) VS.fit();
}
/* where it stands, by the room the light's switch leaves it (ui/light-switch.js): right, how far from the bench's edge;
   room, how much is free before the tabs; up, on a phone, over the light's. Hands back the width it takes along the foot */
export function fitTimeView(right, room, up, fit) {
  if (!VS) return 0;
  VS.fit = fit;
  if (VS.wrap.hidden) return 0;
  const p = VS.play.offsetWidth, small = up || p + VS.three.offsetWidth > room, high = up || p + VS.one.offsetWidth > room;
  if (small !== VS.small) { VS.small = small; VS.wrap.classList.toggle('small', small); timeListOpen(false); }
  VS.wrap.classList.toggle('high', high && !up); VS.wrap.classList.toggle('up2', up);
  VS.wrap.style.right = (high ? 0 : right + 10) + 'px';
  // (its line of words reaches right over the light's switch, clear of the overview in the corner, and leaves the scale bar be)
  const out = small || high ? 0 : Math.max(0, right + 10 - 195);
  VS.said.style.right = -out + 'px';
  // (no wider than the bench has to its left: on two lines there, never off the edge)
  VS.said.style.maxWidth = Math.max(120, VS.wrap.parentElement.clientWidth - (high ? 0 : right + 10) + out - 8) + 'px';
  return high ? 0 : 10 + p + (small ? VS.one.offsetWidth : VS.three.offsetWidth);
}
