/* The Optics designer visitors' files:  node make-optics.mjs <a folder pass.mjs has written>
   cooke.optic, the Cooke triplet of optics/structures.mjs; cooke-spoilt.optic, the same knocked out of shape; cassegrain.zmx, the
   telescope M4 as other programs write one: signed spacings after a mirror, the stop at the primary, no coordinate breaks. */
import { readFileSync, writeFileSync } from 'node:fs';
const here = n => new URL(n, import.meta.url), D = JSON.parse(readFileSync(process.argv[2] + '/optic/C3.optic', 'utf8')), M = JSON.parse(readFileSync(process.argv[2] + '/pass.json', 'utf8')).find(d => d.id === 'M4');
for (const e of D.elements) e.name = e.type === 'stop' ? 'Stop' : 'Lens ' + (1 + D.elements.filter(q => q.type === 'lens').indexOf(e));
D.name = 'Cooke triplet'; writeFileSync(here('./cooke.optic'), JSON.stringify(D, null, 1) + '\n');
let i = 0; for (const e of D.elements) if (e.type === 'lens') for (const q of e.surfaces) if (q.R) q.R = +(q.R * [1.12, 0.9, 0.93, 1.08, 1.1, 0.94][i++ % 6]).toFixed(3);
D.name = 'Cooke triplet, spoilt'; writeFileSync(here('./cooke-spoilt.optic'), JSON.stringify(D, null, 1) + '\n');
const [p, s] = M.surfaces, surf = (n, o) => `SURF ${n}\r\n${Object.entries(o).map(([k, v]) => `  ${k} ${v}`).join('\r\n')}\r\n`, c = v => (v ? 1 / v : 0).toExponential(15);
writeFileSync(here('./cassegrain.zmx'), `VERS 180512 0 0\r\nMODE SEQ\r\nNAME Classical Cassegrain\r\nUNIT MM X W X CM MR CPMM\r\nENPD ${M.epd}\r\nFTYP 0 0 2 1 0 0 0\r\nXFLN 0 0\r\nYFLN 0 0.25\r\nWAVM 1 0.55 1\r\nPWAV 1\r\n`
  + surf(0, { TYPE: 'STANDARD', CURV: '0.0 0 0 0 0', DISZ: 'INFINITY', DIAM: '0 0 0 0 1' })
  + surf(1, { STOP: '', TYPE: 'STANDARD', CURV: c(p.R) + ' 0 0 0 0', CONI: p.k, DISZ: -M.gaps[0], GLAS: 'MIRROR 0 0 1.5 40', DIAM: `${M.epd / 2} 1 0 0 1` })
  + surf(2, { TYPE: 'STANDARD', CURV: c(-s.R) + ' 0 0 0 0', CONI: s.k, DISZ: M.image, GLAS: 'MIRROR 0 0 1.5 40', DIAM: '32 1 0 0 1' })
  + surf(3, { TYPE: 'STANDARD', CURV: '0.0 0 0 0 0', DISZ: 0, DIAM: '12 0 0 0 1' }));
