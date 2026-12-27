import { VecCtx, pdfDoc } from '../../../shared/io/pdf.js';
import { designPro } from '../../../shared/ui/pro.js';
import { track } from '../../../shared/io/usage.js';
import { film, filmTolResult, filmYieldResult } from '../ui/designer.js';
import { toast } from '../ui/bar.js';
import { downloadBlob, filmFileName } from './files.js';
import { filmSpec, noFigures } from '../../../shared/core/film.js';
import { filmSpecRecs } from '../../../shared/io/film-pages.js';

/* ==========================================================================
   The coating specification saved from JEKfilm: the pages (shared/io/film-pages.js) with the coating's own tolerance run and
   yield when it has them. JEKrayPro's, as JEKray's design reports are.
   ========================================================================== */
export const filmSpecPdf = (f, o) => {
  o = Object.assign({}, o);
  // the coating here: its tolerance run and yield, if it has one (another coating: only what it is given)
  if (o.tol === undefined && f === film) { o.tol = filmTolResult(); o.yield = filmYieldResult(); }
  return pdfDoc(filmSpecRecs(VecCtx, f, o), f.name + ' coating specification', o);
};
/* Make it › Coating specification (PDF): JEKrayPro's */
export async function saveFilmSpec() {
  if (!designPro('make a coating specification')) return false;
  const none = noFigures(film, filmSpec(film));
  if (none) { toast(none + ': there is no specification to send', true); return false; }
  try {
    const name = filmFileName(film.name + ' coating specification', 'pdf');
    downloadBlob(name, await filmSpecPdf(film));
    toast('Saved ' + name); track('report', 'film-spec');
    return true;
  } catch (err) { toast('Could not write the PDF: ' + err.message, true); return false; }
}
