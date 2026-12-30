import { DESIGNER, OPTIC, PAGE_FORMAT, VERSION } from '../core/constants.js';
import { asmKind, asmMembers, normCond } from '../core/assembly.js';
import { uid } from '../state/project.js';
import { designFigures, designPrescription } from '../engines/lens-design.js';
import { VecCtx, pdfDoc } from '../../../shared/io/pdf.js';
import { accountGate } from '../../../shared/ui/pro.js';
import { downloadFile, safeFileName, toast } from '../ui/actions.js';
import { layoutAspect, rpLayout } from '../ui/lens-report.js';
import { lensDesignAsm } from '../ui/lens-workspace.js';
import { layoutSvg } from './layout.js';
import { openJekray, openProjectData } from './open.js';
import { zmxAssembly, zmxElement } from './zmx-export.js';

/* ---------- The Optics designer's own files ----------
   Its File menu's lens files (.zmx, .zar), read in as the design itself rather than onto a bench, and its layout as a
   picture: the bench behind the designer, which the bench's own exports draw, has no light on it. */
const isLensFile = f => /\.(zmx|zar)$/i.test(f.name);
/* a lens file as a design's file: its lenses, mirrors and stop, and the conditions it was made for */
export function lensFileDesign(Z, el) {
  let A = zmxAssembly(Z, el, 'auto');
  if (!A) {
    // (one lens or mirror, with no stop of its own: a design of that part alone)
    if (asmKind(el) !== 'lens' && asmKind(el) !== 'mirror') throw new Error('It holds no lens or mirror to design. A prism or a window goes on a bench in JEKray, with File \u203a Import.');
    const c = Z.cond || {}, g = 'g' + uid().slice(1);
    el.group = g;
    A = { els: [el], asm: { id: g, name: el.name, ref: el.id, rev: false, cond: normCond({ ...(c.object ? { object: c.object } : {}), aperture: c.aperture || { kind: 'epd', v: el.diameter || el.length },
      fields: c.fields || undefined, waves: c.waves || undefined, primary: c.primary }) } };
  }
  if (el.assumed) for (const e of A.els) e.assumed = el.assumed;
  return { format: PAGE_FORMAT, version: VERSION, name: A.asm.name, elements: A.els, assemblies: [A.asm] };
}
/* a lens file opened in the Optics designer, in place of the design there (which is kept, as when a .optic is opened) */
export async function openLensFile(file) {
  if (!file) return;
  try {
    const { Z, el } = await zmxElement(file, 'auto'), data = lensFileDesign(Z, el);
    openProjectData(data, file.name);
    const w = [...Z.warnings];
    if (w.length) toast('Opened ' + file.name + '. Note: ' + w.join('; ') + '.', true);
  } catch (err) { toast(file.name + ' could not be opened: ' + err.message, true); }
}
/* the design's layout as the report draws it, on white: 'png' (three pixels a point), 'svg' or 'pdf' */
export async function saveDesignLayout(kind) {
  if (!accountGate('export the layout')) return null;
  const asm = lensDesignAsm(); if (!asm) return null;
  const P = designPrescription(asm), F = designFigures(asm, P), W = 800, H = Math.round(Math.max(160, Math.min(800, W * layoutAspect(asm, P, F) + 16)));
  const name = safeFileName(asm.name + ' - layout') + '.' + kind;
  const draw = g => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); rpLayout(g, asm, P, F, 0, 0, W, H); return g; };
  if (kind === 'png') {
    const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = 3 * W; cv.height = 3 * H; g.scale(3, 3); draw(g);
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    if (!blob) { toast('The layout could not be exported here.', true); return null; }
    downloadFile(name, blob);
  } else {
    const rec = draw(new VecCtx(W, H, { plain: true }));
    downloadFile(name, kind === 'svg' ? new Blob([layoutSvg(rec, asm.name)], { type: 'image/svg+xml' }) : await pdfDoc([rec], asm.name + ' layout'));
  }
  toast('Saved ' + name);
  return name;
}
/* a file let go over a designer, which covers the bench that takes them in JEKray (the browser would put it in the page's place) */
export function wireOpticFiles() {
  for (const k of ['png', 'svg', 'pdf']) document.getElementById('btnLayout_' + k).addEventListener('click', () => saveDesignLayout(k));
  if (!DESIGNER) return;
  window.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
  window.addEventListener('drop', e => {
    const f = e.dataTransfer && e.dataTransfer.files[0];
    if (!f || e.defaultPrevented) return;
    e.preventDefault();
    if (document.querySelector('dialog[open]')) return;
    if (OPTIC && isLensFile(f)) openLensFile(f); else openJekray(f);
  });
}
/* the designer's open design, for the .zmx it is exported as */
export const designOnPage = () => (OPTIC && lensDesignAsm() ? asmMembers(lensDesignAsm()) : null);
