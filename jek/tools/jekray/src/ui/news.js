import { EMBED } from '../../../shared/core/runtime.js';
import { RFAPP } from '../core/constants.js';
import { exerciseInvite } from './challenge.js';
import { project } from '../state/project.js';
import { phoneSheet } from './panel.js';
import { h } from '../../../shared/ui/dom.js';
import { saveFile, toast, typingIn } from './actions.js';
import { shareBase, shareHash } from '../io/share.js';
import { openProjectData } from '../io/open.js';
import { exp, expOn, expWhy, setExperimental } from './experimental.js';
import { expWindow } from '../../../shared/ui/exp-window.js';
import { keeper } from '../io/autosave.js';
import { earlierRows } from '../../../shared/io/earlier.js';
import { diffProject, showValue } from '../../../shared/io/merge.js';
import { benchToSave } from './sweeps.js';
import { openDemo, startTour } from './tours.js';
import { API_BASE } from '../../../shared/io/account.js';
import { accountOffer } from '../io/nudges.js';
import { goal } from '../../../shared/io/usage.js';
import { themeDark } from './render.js';
import { NEWS } from './news-data.js';

/* ---------- Version, what's new, citing ---------- */
export const APP_VERSION = '1.1', APP_DATE = '12 October 2026';
/* What's new: each version's number, its date, its latest changes, the few that matter most (shown first, from 1.1) and
   how many changes it has in all. Written by build.mjs into ./news-data.js from the whole list, ../../news.mjs, which
   is where an entry is added; all of them are on the docs' Release notes page */
const CITE_URL = 'https://jeksys.net/jek/tools/jekray.html';
/* A bug report by email: what happened, what was expected, the version and browser, and
   (if wanted) a link that opens the bench as it is. An email link carries a few thousand
   characters at most; a bench too big for that is asked for as a file instead. */
const BUG_TO = 'support@jeksys.net', BUG_MAILTO_MAX = 1900;

/* The examples, by group: file name in demos/, title, and one line on what it shows. The
   gallery shows each with a picture from demos/thumbs/ (demos/thumbs/light/ in the Light theme). */
/* the examples a program shows: JEKrf's RF ones alone, JEKray's the rest (J.examples() and #demo= reach every one) */
export const examplesShown = () => EXAMPLES.filter(g => (g[0] === 'RF and millimetre waves') === RFAPP);
export const EXAMPLES = [
  ['Interference and cavities', false, [
    ['michelson', 'Michelson interferometer', 'Move a mirror and watch the fringes at the output port walk.'],
    ['mach-zehnder', 'Mach–Zehnder interferometer', 'Two arms, two outputs: the power swaps between them with the path difference.'],
    ['fabry-perot', 'Fabry–Perot cavity', 'Free spectral range, finesse, linewidth and the cavity’s Gaussian mode.'],
    ['fox-li', 'Fox–Li: a cavity finds its mode', 'Light bounced round a cavity settles into its lowest-loss mode.'],
    ['pdh-lock', 'Pound–Drever–Hall lock', 'Sidebands, a cavity and a photodiode give the error signal, and a servo on the laser’s tuning holds it on the cavity.'],
    ['green-pdh-lock', 'Green cavity lock', 'A Nd:YAG laser doubled to 532 nm in PPKTP, its green locked to a cavity by sidebands, a mixer and a servo on the laser’s tuning.'],
    ['laser-threshold', 'Laser cavity with gain', 'A Nd:YAG gain sheet in a cavity: threshold, output power and the mode.']]],
  ['Diffraction and imaging', false, [
    ['youngs-double-slit', 'Young’s double slit', 'Two slits and a screen 1 m away: fringes λL/d = 1.27 mm apart.'],
    ['poissons-spot', 'Poisson’s spot', 'The bright spot in the shadow of an opaque disc.'],
    ['plano-convex', 'Plano-convex lens, both ways round', 'Why the curved side should face the collimated beam.'],
    ['lens-aberrations', 'Aberrations of a singlet across the field', 'Seidel and Zernike terms, spot diagrams, field curvature and distortion.'],
    ['tight-focus', 'A tight focus, vector', 'A high-NA focus where polarisation shapes the spot.'],
    ['maltese-cross', 'Maltese cross', 'A steep focus seen through a polariser.'],
    ['off-axis-parabola', 'Off-axis parabola', 'A 90° off-axis mirror focuses with no spherical aberration.'],
    ['bessel-beam', 'Axicon: a Bessel beam', 'A cone lens makes a long, narrow line focus.'],
    ['vortex-beams', 'Vortex beams: mode converter and SLM', 'Light with orbital angular momentum, made two ways.'],
    ['optical-differentiator', 'Optical differentiator', 'A 4f system with a ramp in its Fourier plane takes the derivative of the light.'],
    ['optical-integrator', 'Optical integrator', 'The same 4f system with a 1/x mask integrates it instead.']]],
  ['Polarisation and spectra', false, [
    ['wollaston-polarimeter', 'Wollaston polarimeter', 'A half-wave plate and a calcite Wollaston split s from p.'],
    ['optical-isolator', 'Optical isolator', 'A Faraday rotator stops light getting back into the laser.'],
    ['grating-spectrometer', 'Grating spectrometer', 'Mercury lines spread out by a transmission grating.'],
    ['czerny-turner', 'Czerny–Turner spectrometer', 'A slit, two concave mirrors and a grating, beside the Spectrometer part.'],
    ['dispersing-prism', 'Dispersing prism', 'White light split into colours by an N-SF11 prism.'],
    ['dichroic-combiner', 'Dichroic combiner, two tables', 'Two lasers combined, carried between tabs by link planes.']]],
  ['Fibre', false, [
    ['fibre-heterodyne', 'Fibre heterodyne (AOM beat note)', 'An AOM shifts one arm; the photodiode sees the beat.'],
    ['split-laser', 'Two fibre launches from one laser', 'One laser, split and launched into two fibres, recombined in free space.'],
    ['fibre-michelson', 'Fibre Michelson, Faraday mirrors', 'An all-fibre interferometer that cancels polarisation drift.'],
    ['fibre-amplifier', 'Fibre amplifier and its noise', '20 km of fibre, an erbium amplifier, and the noise it adds.']]],
  ['Atoms and traps', false, [
    ['saturated-absorption', 'Saturated absorption, rubidium', 'Doppler-free hyperfine lines from a pump and probe.'],
    ['polarisation-spectroscopy', 'Polarisation spectroscopy', 'A circular pump makes the vapour birefringent: a dispersive lock signal.'],
    ['davll-lock', 'DAVLL: a lock from a magnetic field', 'Zeeman-split absorption gives a wide error signal.'],
    ['faraday-filter', 'Faraday filter', 'A hot cell in a field between crossed polarisers passes a narrow band.'],
    ['dipole-trap', 'Optical dipole trap, rubidium', 'A focused 1064 nm beam: trap depth, frequencies and scattering.'],
    ['optical-lattice', 'Two-dimensional optical lattice', 'Four beams make a grid of traps.'],
    ['optical-tweezers', 'Optical tweezers in water', 'A bead held by an NA 1.2 objective: stiffness and forces.'],
    ['levitated-nanoparticle', 'Levitated nanoparticle in air', 'A 150 nm silica sphere held in air at 5 mbar by a tight focus.'],
    ['scattering-sphere', 'Light scattered by a 300 nm sphere', 'A silica sphere in a tight 1550 nm focus: the light it scatters collected ahead and at 90°, and a split detector that reads its place.']]],
  ['Pulses', false, [
    ['pulse-compressor', 'Grating pulse compressor', 'A grating pair takes a chirped pulse back to its transform limit.'],
    ['fibre-solitons', 'Self-phase modulation and a soliton', 'The same pulse broadens in one fibre and holds its shape in another.']]],
  ['Nonlinear optics', false, [
    ['frequency-doubling', 'Frequency doubling: PPLN and PPKTP', '1560 nm to 780 nm and 1064 nm to 532 nm in poled crystals.'],
    ['fibre-solitons', 'Self-phase modulation and a soliton', 'Spectral broadening from the Kerr effect in fibre.']]],
  ['Electronics', false, [
    ['lockin-absorption', 'Lock-in absorption measurement', 'A sample’s transmission from two lock-ins, the light square-wave modulated at 1 kHz.']]],
  ['Modules', false, [
    ['mod-vortex', 'A module: vortex through a metalens', 'A part pack with code: a spiral phase plate and a metalens written as a module.', 'mods']]],
  ['RF and millimetre waves', false, [
    ['rf-10ghz-pla-lens', 'PLA lens, 10 GHz', 'A horn\u2019s beam collimated by a PLA lens: its loss, its edge taper, and whether it can be made.'],
    ['rf-24ghz-grin-lens', 'Graded-index lens, 24 GHz', 'A flat disc whose density falls from its centre to its edge focuses a horn\u2019s beam: its design and what it comes to.'],
    ['rf-24ghz-abs-lens', 'ABS lens, 24 GHz radar', 'A radar horn behind an ABS lens: the band where plastic RF lenses of this size work best.'],
    ['rf-24ghz-lens-antenna', 'Lens antenna, 24 GHz (RF designer)', 'A worked example: a PLA lens designed for its horn, its gain over the band, its tolerances and its quote.'],
    ['rf-150ghz-telescope', 'Gaussian beam telescope, 150 GHz (RF designer)', 'A worked example: two hyperbolic lenses image a feed horn onto a receiver; what each loss takes across the band.'],
    ['mm-wave-link', 'Millimetre-wave link, 150 GHz', 'Two feed horns and two HDPE lenses: the power a horn takes in, in dBm.'],
    ['mm-wave-mesh-filter', 'Mesh filter, swept', 'A band-pass mesh in a Gaussian beam telescope: the receiver\u2019s S21 against frequency, and its link budget.'],
    ['mm-wave-grid-diplexer', 'Wire-grid diplexer, 150 GHz', 'A wire grid at 45\u00b0 sends the field along its wires one way and passes the other: what it reflects and leaks, from its pitch and wires.'],
    ['mm-wave-heterodyne', 'Heterodyne link, 150 GHz', 'A 1 GHz tone up on a 150 GHz carrier, across two lenses and down through a mixer to a spectrum analyser.']]],
  ['Photonic circuits', false, [
    ['ring-filter', 'Ring filter on a chip', 'A ring between two waveguides drops one line of a laser tuned across it.', 'pic']]],
  ['From a paper', false, [
    ['levitated-trap', 'Levitated nanorod trap (Hu et al. 2023)', 'The standing-wave trap from a Nature Communications paper.']]],
];
/* What else an example is looked for by, where its title and line do not say it: what it is (a whole experiment, laser to
   reading), its other names, and what is in it. Read by the search, not shown. */
const EXAMPLE_WORDS = {
  michelson: 'experiment interference path difference beamsplitter', 'mach-zehnder': 'experiment interference beamsplitter mzi',
  'fabry-perot': 'resonator etalon fsr mirrors', 'fox-li': 'resonator laser mode', 'green-pdh-lock': 'experiment pdh doubled 532 green ppktp ktp resonator feedback servo eom', 'pdh-lock': 'experiment pdh laser frequency stabilisation stabilization feedback eom modulator resonator',
  'laser-threshold': 'experiment resonator pump slope', 'youngs-double-slit': 'experiment interference wave', 'poissons-spot': 'experiment arago fresnel shadow',
  'plano-convex': 'spherical aberration singlet focus focal length focusing', 'lens-aberrations': 'coma astigmatism focus focal', 'tight-focus': 'lens objective microscope numerical aperture',
  'maltese-cross': 'objective microscope polarization', 'off-axis-parabola': 'oap mirror', 'vortex-beams': 'oam spiral phase plate laguerre',
  'optical-differentiator': 'fourier optics spatial filter', 'optical-integrator': 'fourier optics spatial filter',
  'wollaston-polarimeter': 'experiment polarization waveplate balanced', 'optical-isolator': 'polarization polariser', 'grating-spectrometer': 'experiment diffraction wavelength',
  'czerny-turner': 'experiment monochromator wavelength', 'dispersing-prism': 'experiment newton rainbow dispersion', 'dichroic-combiner': 'mirror wavelength beam combining',
  'fibre-heterodyne': 'experiment fiber interferometer acousto-optic', 'split-laser': 'experiment fiber interferometer interference', 'fibre-michelson': 'experiment fiber sensor',
  'fibre-amplifier': 'experiment fiber edfa ase telecom', 'saturated-absorption': 'experiment spectroscopy atoms lamb dip vapour vapor cell', 'polarisation-spectroscopy': 'experiment polarization atoms rubidium vapor',
  'davll-lock': 'experiment dichroic atomic vapour vapor laser frequency stabilisation', 'faraday-filter': 'experiment atomic vapour vapor', 'dipole-trap': 'experiment cold atoms',
  'optical-lattice': 'cold atoms interference', 'optical-tweezers': 'experiment trap microscope', 'levitated-nanoparticle': 'experiment optomechanics tweezers', 'scattering-sphere': 'experiment mie nanoparticle detection',
  'pulse-compressor': 'experiment ultrafast femtosecond treacy', 'fibre-solitons': 'experiment fiber ultrafast spm kerr', 'frequency-doubling': 'experiment shg second harmonic crystal',
  'lockin-absorption': 'experiment chopper noise lock in', 'mod-vortex': 'metasurface script', 'ring-filter': 'resonator waveguide integrated',
  'rf-10ghz-pla-lens': '3d print antenna', 'rf-24ghz-grin-lens': 'grin antenna', 'rf-24ghz-abs-lens': '3d print antenna', 'rf-24ghz-lens-antenna': '3d print', 'rf-150ghz-telescope': 'quasi-optics',
  'mm-wave-link': 'experiment antenna quasi-optics', 'mm-wave-mesh-filter': 'experiment quasi-optics fss', 'mm-wave-grid-diplexer': 'polariser quasi-optics', 'mm-wave-heterodyne': 'experiment receiver quasi-optics',
  'levitated-trap': 'experiment optomechanics fibre fiber metalens tweezers',
};
/* does an example answer a search: each word of it in the example's group, title, line or words above */
export const exampleHit = (group, [id, t, d], q) => { const s = (group + ' ' + t + ' ' + d + ' ' + (EXAMPLE_WORDS[id] || '')).toLowerCase(); return q.toLowerCase().split(/\s+/).every(w => s.includes(w)); };
/* Examples whose model is still in beta, where their whole group is not: they have no check of
   their own on the validation page yet (polarisation spectroscopy, a lattice), or fail one
   (a levitated sphere's gas damping, against Gieseler et al.'s measurements) */
const BETA_EXAMPLES = new Set(['polarisation-spectroscopy', 'optical-lattice', 'levitated-nanoparticle']);
/* on a phone: the link emailed, to open on a computer later. The address goes to the API, which sends one fixed
   email and keeps no copy of it (jek-api src/remind.js) */
export function remindForm() {
  const input = h('input', { type: 'email', id: 'remindAddr', autocomplete: 'email', placeholder: 'you@example.com', spellcheck: 'false', 'aria-label': 'Your email address' });
  const btn = h('button', { class: 'rt-btn primary', type: 'submit' }, 'Send');
  const say = h('p', { class: 'rt-wsay', hidden: '', role: 'status' });
  const form = h('form', { class: 'rt-remind' }, h('label', { for: 'remindAddr' }, 'Email me a link for my computer'), h('div', null, input, btn), say);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const v = input.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { say.textContent = 'That does not look like an email address.'; say.hidden = false; input.focus(); return; }
    btn.disabled = true; say.hidden = true;
    try {
      const res = await fetch(API_BASE + '/v1/remind', { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: v }) });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body && body.error && body.error.message || 'It could not be sent just now.');
      goal('remind');
      form.replaceChildren(h('p', { class: 'rt-wsay', role: 'status' }, 'Sent: open it on your computer. We keep no copy of your address.'));
    } catch (err) { say.textContent = err.message; say.hidden = false; btn.disabled = false; }
  });
  return form;
}
/* the first visit: what to do first, and where the examples are */
export function hideWelcome() {
  const w = document.getElementById('welcome');
  if (w) w.remove();
  try { localStorage.setItem('jek-raytracer-welcomed', '1'); } catch (err) { /* shown again next time: fine */ }
}
export function showWelcome() {
  try { if (localStorage.getItem('jek-raytracer-welcomed')) return; } catch (err) { return; }
  const pick = h('button', { class: 'rt-btn', type: 'button', onclick: () => openGallery() }, 'Browse examples');
  // on a touch screen, the touch ways; a phone is told the designers and plots want a desktop
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches, phone = phoneSheet();
  document.getElementById('stage').append(h('div', { class: 'rt-welcome', id: 'welcome', role: 'note' },
    h('button', { class: 'rt-wx', type: 'button', title: 'Close', 'aria-label': 'Close the welcome note', onclick: hideWelcome }, '\u00d7'),
    h('h3', null, 'Welcome to JEKray'),
    phone ? h('p', { class: 'rt-wdesk' }, 'JEKray is best used on a desktop or laptop: the bench works here, but the designers, plots and shortcuts need a larger screen and a mouse.') : null,
    phone ? remindForm() : null,
    touch ? h('ul', null,
      h('li', null, 'Tap + Add, at the top of the bench, to add parts, or pick one from the lists beside it.'),
      h('li', null, 'Drag a part to move it; drag the blue handle to turn it. Drag the empty bench with one finger to pan, pinch to zoom.'),
      h('li', null, 'Tap a part for its settings and readings: they open at the bottom, \u2191 makes them taller. Tap the empty bench to close them.'))
    : h('ul', null,
      h('li', null, 'Add parts with Add, the first button of the parts rail across the top of the bench (or press A), or from the rail\u2019s own buttons; its switcher changes it between Parts and Draw.'),
      h('li', null, 'Drag to move, scroll to zoom, right-drag (or middle-drag, or Space-drag) to pan.'),
      h('li', null, 'Click anything for its settings and readings; right-click for more. The arrow tab on the bench\u2019s left edge brings out the bench\u2019s own settings.'),
      h('li', null, 'Ctrl+K finds any command, part or example by name; ? lists every shortcut.')),
    exerciseInvite(),
    accountOffer('welcome'),
    h('div', { class: 'rt-actions' }, pick, h('button', { class: 'rt-btn', type: 'button', onclick: () => startTour('focus') }, 'Take the tour'),
      h('button', { class: 'rt-btn primary', type: 'button', onclick: hideWelcome }, 'Got it'))));
}

/* how a copy differs from the bench on the screen: its first differences, and how many more ('' for none) */
export function benchDiffers(json) { const s = changesSaid(benchToSave(), JSON.parse(json)); return s && 'Against now: ' + s; }
/* what is different in one bench (to) from another, in a few words */
export function changesSaid(from, to) {
  const seen = b => ({ ...b, benches: (b.benches || []).map(({ view, ...rest }) => rest) });     // (where each tab was looked at from is no difference)
  const d = diffProject(seen(from), seen(to));
  const say = [...d.items.map(i => (i.change === 'added' ? 'with ' : i.change === 'removed' ? 'without ' : '') + i.label + (i.fields && i.fields.length ? ', ' + (i.fields[0].label || i.fields[0].key) + ' ' + showValue(i.fields[0].to) + ' (now ' + showValue(i.fields[0].from) + ')' : '')),
    ...d.settings.filter(f => !['view', 'tab', 'labelMm'].includes(f.key)).map(f => f.key + ' differs')];
  return say.length ? say.slice(0, 2).join('; ') + (say.length > 2 ? '; and ' + (say.length - 2) + ' more' : '') : '';
}

/* the page's wiring for this module: done once, from boot.js, after every module is loaded */
export function wireNews() {
  {
    document.getElementById('appVersion').textContent = APP_VERSION;
    const dlg = document.getElementById('newsDialog'), dot = document.getElementById('newsDot');
    // the Help button carries the What's new dot, its menu being shut
    new MutationObserver(() => { document.getElementById('helpDot').hidden = dot.hidden; }).observe(dot, { attributes: true, attributeFilter: ['hidden'] });
    const NEWS_KEY = 'jek-raytracer-news';
    try {
      const seen = localStorage.getItem(NEWS_KEY);
      // someone new has nothing to catch up on; someone back since an older version does
      if (!seen && !localStorage.getItem('jek-raytracer-welcomed')) localStorage.setItem(NEWS_KEY, APP_VERSION);
      else if (seen !== APP_VERSION && !EMBED) dot.hidden = false;
    } catch (err) { /* no store: no dot */ }
    document.getElementById('btnNews').addEventListener('click', () => {
      const body = document.getElementById('newsBody');
      const list = items => { const ul = h('ul'); for (const t of items) { const li = h('li'); li.innerHTML = t; ul.append(li); } return ul; };
      body.replaceChildren(...NEWS.flatMap(([v, date, items, top, total]) => {
        const head = h('h3', null, /^\d/.test(v) ? 'Version ' + v : v, h('span', null, date));
        // the version's highlights first, its every change folded beneath them
        // (a version with more changes than the page carries: its latest here, all of them on the docs' Release notes page)
        const more = total > items.length ? [h('p', { class: 'note' }, h('a', { href: '/jek/docs/jekray/release-notes/', target: '_blank', rel: 'noopener' }, 'All ' + total + ' changes in ' + v + ', on the release notes page'))] : [];
        if (top) return [head, list(top), h('details', { class: 'rt-news-all' }, h('summary', null, (more.length ? 'The latest ' + items.length + ' of ' + total : 'All ' + items.length) + ' changes in ' + v), list(items), ...more)];
        return [head, list(items), ...more];
      }));
      dot.hidden = true;
      try { localStorage.setItem(NEWS_KEY, APP_VERSION); } catch (err) { /* shown again: fine */ }
      dlg.showModal();
    });
    document.getElementById('newsClose').addEventListener('click', () => dlg.close());
  }

  {
    const dlg = document.getElementById('citeDialog');
    document.getElementById('btnCite').addEventListener('click', () => {
      const d = new Date(), iso = d.toISOString().slice(0, 10), year = APP_DATE.slice(-4);
      document.getElementById('citeText').value = 'JEK Systems (' + year + '). JEKray bench simulator, version ' + APP_VERSION + '. ' + CITE_URL + ' (accessed ' + d.getDate() + ' ' + d.toLocaleString('en-GB', { month: 'long' }) + ' ' + d.getFullYear() + ').';
      document.getElementById('citeBib').value = '@software{jekray,\n  author  = {{JEK Systems}},\n  title   = {{JEKray}: bench simulator},\n  version = {' + APP_VERSION + '},\n  year    = {' + year + '},\n  url     = {' + CITE_URL + '},\n  urldate = {' + iso + '}\n}';
      dlg.showModal();
    });
    dlg.addEventListener('click', e => {
      const b = e.target.closest('[data-copy]');
      if (!b) return;
      const ta = document.getElementById(b.dataset.copy);
      ta.select();
      (navigator.clipboard ? navigator.clipboard.writeText(ta.value) : Promise.reject()).then(() => toast('Copied'), () => { document.execCommand('copy'); toast('Copied'); });
    });
    document.getElementById('citeClose').addEventListener('click', () => dlg.close());
  }

  {
    // JEKray's own experimental features, in a window here (ui/exp-window.js); every app's are in JEKsuite's account
    // menu, a button away. The switch and the ticks are one store's either way.
    document.getElementById('btnExp').addEventListener('click', () => expWindow({ id: 'expWin', only: 'JEKray', signedIn: !expWhy(), toast,
      changed: S => setExperimental(S.on, S.picks),
      more: { label: 'Every app\u2019s, in JEKsuite\u2026', go: () => { const w = window.open('/jek/tools/jeksuite.html#experimental', 'jeksuite'); if (w) w.focus(); } } }));
    document.getElementById('expDot').hidden = !(expOn && !expWhy());
  }

  {
    const dlg = document.getElementById('bugDialog'), note = document.getElementById('bugNote');
    const what = document.getElementById('bugWhat'), expect = document.getElementById('bugExpect'), withBench = document.getElementById('bugBench');
    const report = async () => {
      const lines = ['What happened:', what.value.trim() || '(not given)', '', 'What I expected:', expect.value.trim() || '(not given)', '', '---',
        'JEKray ' + APP_VERSION + ' (' + APP_DATE + ')', 'Browser: ' + navigator.userAgent,
        'Bench: ' + (project.name || 'Untitled') + ', ' + project.elements.length + ' parts on ' + project.benches.length + ' tab' + (project.benches.length === 1 ? '' : 's')];
      let link = null;
      if (withBench.checked) { try { link = shareBase() + '#p=' + await shareHash(); } catch (err) { link = null; } }
      return { lines, link };
    };
    const mailto = (subject, body) => 'mailto:' + BUG_TO + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    document.getElementById('btnBug').addEventListener('click', () => { note.textContent = ''; dlg.showModal(); what.focus(); });
    document.getElementById('bugClose').addEventListener('click', () => dlg.close());
    document.getElementById('bugSend').addEventListener('click', async () => {
      const { lines, link } = await report(), subject = 'JEKray bug: ' + (what.value.trim().split('\n')[0].slice(0, 60) || project.name || 'report');
      let url = mailto(subject, lines.concat(link ? ['', 'Link to the bench: ' + link] : []).join('\n'));
      if (link && url.length > BUG_MAILTO_MAX) {
        // too big to travel in the email link: without it, and ask for the file
        url = mailto(subject, lines.concat(['', 'The bench is attached as a .jekray file.']).join('\n'));
        note.replaceChildren('This bench is too big to travel in an email link. Please attach it to the email: ',
          h('button', { class: 'rt-link', type: 'button', onclick: () => saveFile() }, 'save it as a .jekray file'), ', then add that file to the email.');
      }
      window.location.href = url;
      if (!note.textContent) note.textContent = 'Your email app should open with the report. If nothing happens, use Copy the report and send it to ' + BUG_TO + '.';
    });
    document.getElementById('bugCopy').addEventListener('click', async () => {
      const { lines, link } = await report(), text = 'To: ' + BUG_TO + '\n\n' + lines.concat(link ? ['', 'Link to the bench: ' + link] : []).join('\n');
      try { await navigator.clipboard.writeText(text); toast('Copied: paste it into an email to ' + BUG_TO); }
      catch (err) { toast('Could not copy here; please email ' + BUG_TO, true); }
    });
  }

  {
    const dlg = document.getElementById('snapsDialog'), box = document.getElementById('snapsList');
    const differs = json => benchDiffers(json) || 'As it is on the screen now, but for the view';
    const fill = () => box.replaceChildren(...earlierRows(keeper.read(), { current: keeper.current(), link: keeper.link, word: ['part', 'parts'], now: () => JSON.stringify(benchToSave()), differs, open: (data, when) => {
      dlg.close();
      try { openProjectData(data, 'the version from ' + when); }
      catch (err) { toast('Could not open that version (' + err.message + ').', true); }
    } }));
    document.getElementById('btnSnaps').addEventListener('click', () => { fill(); dlg.showModal(); });
    document.getElementById('snapsClose').addEventListener('click', () => dlg.close());
  }

  {
    const dlg = document.getElementById('galleryDialog'), grid = document.getElementById('galleryGrid');
    const search = document.getElementById('gallerySearch');
    const fill = () => {
      const q = search.value.trim();
      grid.replaceChildren();
      for (const [group, beta, list] of examplesShown()) {
        const hits = list.filter(E => (!E[3] || exp(E[3])) && exampleHit(group, E, q));
        if (!hits.length) continue;
        grid.append(h('h3', null, group, beta ? h('span', { class: 'rt-beta' }, 'Beta') : null),
          h('div', { class: 'rt-gcards' }, ...hits.map(([id, t, d, x]) => h('button', { class: 'rt-card', type: 'button', 'data-demo': id },
            h('img', { src: 'demos/thumbs/' + (themeDark() ? '' : 'light/') + id + '.webp', alt: '', loading: 'lazy', width: 320, height: 200 }), h('b', null, t, x ? h('span', { class: 'rt-exp' }, 'Experimental') : !beta && BETA_EXAMPLES.has(id) ? h('span', { class: 'rt-beta' }, 'Beta') : null), h('span', null, d)))));
      }
      if (!grid.children.length) grid.append(h('p', { class: 'rt-gempty' }, 'No example matches “' + search.value.trim() + '”.'));
    };
    window.openGallery = () => { hideWelcome(); search.value = ''; fill(); dlg.showModal(); grid.scrollTop = 0; search.focus(); };
    search.addEventListener('input', fill);
    document.getElementById('btnExamples').addEventListener('click', () => openGallery());
    document.getElementById('galleryClose').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', e => {
      if (e.target === dlg) { dlg.close(); return; }                      // a click on the backdrop
      const b = e.target.closest('[data-demo]');
      if (b) { dlg.close(); openDemo(b.dataset.demo); }
    });
  }

  {
    const dlg = document.getElementById('helpDialog');
    // (from its top: the browser would scroll to the first thing that takes the focus, a link at its foot)
    const show = () => { hideWelcome(); dlg.showModal(); dlg.scrollTop = 0; };
    document.getElementById('btnHelp').addEventListener('click', () => { show(); });
    document.getElementById('helpClose').addEventListener('click', () => dlg.close());
    document.addEventListener('keydown', e => {
      if (e.key !== '?' || e.ctrlKey || e.metaKey || typingIn(e.target) || document.querySelector('dialog[open]')) return;
      e.preventDefault(); show();
    });
  }

}
