/* Each part's page in the docs, by what the part is: its type, or its kind in the fibre, circuit and chip palettes.
   A page is under its palette's folder by the part's type or kind unless it has a name of its own here
   (test/node/part-docs.test.mjs checks each against the docs). */
const DOC_NAMES = {
  'free-space': { fibre: 'fibre-tip', particle: 'scattering' },
  fibre: { split: 'splitter', fmir: 'mirror', stretch: 'stretcher', tbf: 'tunable-filter', circ: 'circulator', iso: 'isolator', voa: 'attenuator', pc: 'polarisation-controller', pol: 'polariser',
    depol: 'depolariser', fm: 'faraday-mirror', fbg: 'bragg-grating', term: 'terminator', pd: 'photodetector', thru: 'feedthrough', amp: 'amplifier' },
  electronics: { dc: 'dc-source', sig: 'signal-generator', noise: 'noise-source', amp: 'amplifier', lpf: 'low-pass', hpf: 'high-pass', bpf: 'band-pass', att: 'attenuator', biastee: 'bias-tee', comp: 'comparator',
    custom: 'custom-component', sum: 'summing-junction', scope: 'oscilloscope', spec: 'spectrum-analyser', lockin: 'lock-in', thru: 'feedthrough' },
  chips: { gc: 'grating-coupler', dc: 'directional-coupler', mmi12: 'mmi-1x2', mmi22: 'mmi-2x2', ringad: 'ring-add-drop', ps: 'phase-shifter', pd: 'photodiode' },
};
const DOC_FOLDER = { fcomp: 'fibre', elec: 'electronics', pic: 'chips' };
/* the page's address, or '' for what has none (a drawing, a module from a pack) */
export function partDocs(el) {
  if (el.mod || el.type === 'draw') return '';
  const dir = DOC_FOLDER[el.type] || 'free-space';
  const key = DOC_FOLDER[el.type] ? el.kind : el.type === 'source' && el.lamp ? (el.lampShape === 'chip' ? 'led' : 'lamp') : el.type === 'detector' && el.qpd ? 'qpd' : el.type === 'detector' && el.balanced ? 'balanced-detector'  : el.type === 'mirror' && el.film && el.film.um ? 'pellicle' : el.type === 'prism' && el.sampler ? 'beam-sampler' : el.type === 'prism' && el.lenslets ? 'microlens-array' : el.type === 'ccd' && el.arr ? 'wavefront-sensor' : el.type;
  return '/jek/docs/jekray/' + dir + '/' + (DOC_NAMES[dir][key] || key) + '/';
}
