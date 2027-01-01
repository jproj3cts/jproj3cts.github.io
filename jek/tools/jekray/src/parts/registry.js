import { RF } from './rf.js';
import { STL } from './stl.js';
import { SOURCE } from './source.js';
import { MIRROR } from './mirror.js';
import { SCREEN } from './screen.js';
import { WAVEPLATE } from './waveplate.js';
import { POLARISER } from './polariser.js';
import { MASK } from './mask.js';
import { STOP } from './stop.js';
import { BLOCK } from './block.js';
import { CUBE } from './cube.js';
import { PRISM } from './prism.js';
import { LENS } from './lens.js';
import { GRATING } from './grating.js';
import { FIBRE } from './fibre.js';
import { DETECTOR } from './detector.js';
import { SPECTROMETER } from './spectrometer.js';
import { CCD } from './ccd.js';
import { FARADAY } from './faraday.js';
import { ISOLATOR } from './isolator.js';
import { CRYSTAL } from './crystal.js';
import { FILTER } from './filter.js';
import { LINK } from './link.js';
import { AOM } from './aom.js';
import { EOM } from './eom.js';
import { FCOMP } from './fcomp.js';
import { DRAW } from './draw.js';
import { PIC_PART } from './pic.js';
import { ELEC_PART } from './elec.js';
import { CHOPPER } from './chopper.js';
import { NLC_PART } from './nlc.js';
import { CELL } from './cell.js';
import { GAIN } from './gain.js';
import { PARTICLE } from './particle.js';

/* ==========================================================================
   The parts: one module each in this folder, gathered here. A part says what it is called, how the
   picker lists it (picker, and its place in FREE_GROUPS), what a new one is (make), what a saved one
   is taken to be (norm: every field checked and given its default), its extent out of the bench
   plane (zHalf, zSquare) and what the AI guide says of it (guide). How it is drawn, picked and
   edited on the page: ui/parts/<type>.js. How the light meets it, and its 3D model, still find it
   by type in engines/trace.js and ui/view3d.js.
   ========================================================================== */
export const PARTS = {
  stl: STL, source: SOURCE, mirror: MIRROR, screen: SCREEN, waveplate: WAVEPLATE, polariser: POLARISER, mask: MASK, stop: STOP, block: BLOCK, cube: CUBE, prism: PRISM, lens: LENS, grating: GRATING, fibre: FIBRE, detector: DETECTOR, spectrometer: SPECTROMETER, ccd: CCD, faraday: FARADAY, isolator: ISOLATOR, crystal: CRYSTAL, filter: FILTER, link: LINK, aom: AOM, eom: EOM, fcomp: FCOMP, draw: DRAW, pic: PIC_PART, elec: ELEC_PART, chopper: CHOPPER, nlc: NLC_PART, cell: CELL, gain: GAIN, particle: PARTICLE
};
/* the order the guide and the labels list them in */
export const PART_ORDER = ['source', 'mirror', 'lens', 'screen', 'stop', 'block', 'cube', 'prism', 'waveplate', 'polariser', 'mask', 'grating', 'fibre', 'detector', 'spectrometer', 'ccd', 'faraday', 'isolator', 'stl', 'crystal', 'filter', 'gain', 'cell', 'nlc', 'particle', 'link', 'aom', 'eom', 'chopper', 'draw'];
export const TYPE_LABEL = Object.fromEntries(PART_ORDER.map(t => [t, PARTS[t].label]));
/* the free-space palette: its parts in the picker's order, and the rail's groups */
export const FREE_PARTS = [SOURCE, MIRROR, LENS, CUBE, PRISM, WAVEPLATE, POLARISER, STOP, BLOCK, MASK, SCREEN, GRATING, CRYSTAL, FILTER, FARADAY, ISOLATOR, GAIN, CELL, NLC_PART, PARTICLE, FIBRE, DETECTOR, SPECTROMETER, CCD, CHOPPER, AOM, EOM, LINK];
export const FREE_GROUPS = [['Sources', ['source', 'pulsed', 'ledchip', 'lamp']],
  ['Screens', ['screen', 'phosphor']],
  ['Detectors', ['detector', 'photodiode', 'balanced', 'qpd', 'spectrometer', 'ccd', 'ccdline', 'wfs']],
  ['Mirrors', ['mirror', 'spherical', 'parabolic', 'chirped', 'steering', 'dichroic', 'retro']],
  ['Lenses', ['lens', 'diverging', 'asphere', 'diffractive', 'grinrod', 'cylinder', 'axicon']],
  ['Beam splitters', ['cube', 'platesplit', 'pellicle', 'sampler']],
  ['Polarisation', ['waveplate', 'halfwave', 'polariser', 'crystal', 'faraday', 'isolator']],
  ['Apertures', ['stop', 'pinhole', 'slit', 'doubleslit', 'multislit', 'knife', 'disc', 'block', 'mask']],
  ['Filters and dispersion', ['filter', 'grating', 'prism', 'window', 'mla']],
  ['Active and atomic', ['gain', 'cell', 'nlc', 'particle']],
  ['Modulators', ['aom', 'eom', 'chopper']],
  ['Tabs', ['link', 'fibre', 'collimator']]];
/* Every palette the same way: its parts (each with its picker entries) and its groups, the parts' own. The free-space
   one is many parts, the others one each (the fibre components, the circuit blocks, the RF family, the photonic parts). */
export const PALETTE_PARTS = { free: FREE_PARTS, fibre: [FCOMP], elec: [ELEC_PART], rf: [RF], pic: [PIC_PART] };
export const PALETTE_GROUPS = { free: FREE_GROUPS, fibre: FCOMP.groups, elec: ELEC_PART.groups, rf: RF.groups, pic: PIC_PART.groups };
/* the picker's rows, [key, short, long?, experimental feature?], from the parts' entries */
export const pickerRows = parts => parts.flatMap(p => (p.picker || []).map(it => it.exp ? [it.key, it.short, it.long || it.short, it.exp] : it.long ? [it.key, it.short, it.long] : [it.key, it.short]));
/* a picker key (lens, asphere, splitter, ...) to the part that makes it */
export const PART_BY_KEY = Object.fromEntries(Object.values(PARTS).flatMap(p => (p.keys || []).map(k => [k, p])));
