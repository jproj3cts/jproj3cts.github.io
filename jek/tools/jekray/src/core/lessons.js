/* ==========================================================================
   Guided Labs: a lesson file read safely, and the sums its readings go through. Pure, so test/node/lessons.test.mjs
   reads them without a page.
   ========================================================================== */
export const LESSON_VERSION = 5;
const LESSON_KINDS = ['custom', 'flight', 'slits'];
const LESSON_ACTIONS = ['', 'practice', 'align', 'read', 'isolate'];
const LESSON_ART = ['none', 'layout', 'waves', 'slit', 'geometry', 'laser', 'fringes', 'flight', 'pulse', 'analysis', 'result'];
const LESSON_PAGES = 200, LESSON_PARTS = 2000;

/* A lesson as it is used, made afresh from what a file says: only the fields a lesson has, each of its own kind, and
   every part through JEKray's own reading of a part (normPart: normElement). A lesson file is passed from one person to
   another, so nothing in it reaches the page as it was written. Throws, in words for the person opening it. */
export function cleanLesson(file, normPart) {
  if (!file || typeof file !== 'object' || file.format !== 'jeklab') throw new Error('This is not a Guided Labs lesson (.jeklab).');
  if (file.version > LESSON_VERSION) throw new Error('This lesson was made by a newer version of JEKray. Reload the page and try again.');
  const bench = file.bench, words = (v, most) => (typeof v === 'string' ? v : '').slice(0, most);
  if (file.version !== LESSON_VERSION || !LESSON_KINDS.includes(file.kind) || !words(file.title, 200).trim() ||
    !bench || bench.format !== 'jekray' || !Array.isArray(bench.elements) || !bench.elements.length || !Array.isArray(file.pages) || !file.pages.length)
    throw new Error('This lesson is incomplete. Ask whoever made it to export it again.');
  if (file.pages.length > LESSON_PAGES || bench.elements.length > LESSON_PARTS) throw new Error('This lesson is too large to open.');
  const elements = bench.elements.map(e => (e && typeof e === 'object' ? normPart(e) : null)).filter(Boolean);
  if (!elements.length) throw new Error('This lesson has no parts that JEKray knows.');
  const key = k => typeof k === 'string' && /^\d{1,4}\.[A-Za-z][\w.]{0,60}$/.test(k);
  const lesson = {
    format: 'jeklab', version: LESSON_VERSION, id: words(file.id, 60).replace(/[^\w-]/g, ''), kind: file.kind, title: words(file.title, 200),
    // (a built-in lesson's bench is held to the built-in one, to the letter, by whoever asks for this)
    bench: file.kind === 'custom' ? { ...bench, elements } : bench,
    pages: file.pages.map(p => {
      const q = p && typeof p === 'object' ? p : {};
      return {
        stage: Number.isInteger(q.stage) && q.stage >= 0 && q.stage <= 5 ? q.stage : 0,
        title: words(q.title, 300), text: words(q.text, 20000), eq: words(q.eq, 2000),
        art: LESSON_ART.includes(q.art) ? q.art : 'none', action: LESSON_ACTIONS.includes(q.action) ? q.action : '',
        target: Number.isFinite(q.target) ? q.target : null,
        ...(typeof q.equipment === 'string' ? { equipment: words(q.equipment, 200), autoName: words(q.autoName, 300) } : {}),
      };
    }),
    controls: (Array.isArray(file.controls) ? file.controls : []).filter(c => c && key(c.key) && Number.isFinite(c.min) && Number.isFinite(c.max)).map(c => ({ key: c.key, min: c.min, max: c.max })),
    // where students put the parts: marked places, or free (a lab of a teacher's own); and the light (mW) each screen and
    // detector gets in the teacher's layout, part by part, which a free layout is held to
    placement: file.kind === 'custom' && file.placement === 'free' ? 'free' : 'set',
    light: (Array.isArray(file.light) ? file.light : []).filter(q => q && Number.isInteger(q.n) && q.n >= 0 && q.n < elements.length && q.mw > 0 && Number.isFinite(q.mw)).map(q => ({ n: q.n, mw: q.mw })),
    sweeps: file.sweeps !== false,                           // may students sweep a setting and plot the readouts
    pinned: (Array.isArray(file.pinned) ? file.pinned : []).filter(key),
  };
  if (typeof file.link === 'string' && /^[A-Z2-7]{10}$/.test(file.link)) lesson.link = file.link;      // the link its teacher shares it by, in their own browser
  if (file.pdf !== undefined) {
    if (typeof file.pdf !== 'string' || !/^JVBERi0[A-Za-z0-9+/=]+$/.test(file.pdf)) throw new Error('The manual in this lesson is not a PDF.');
    lesson.pdf = file.pdf;
  }
  return lesson;
}

/* The speed of light from delay (y, ns) against mirror position (L, mm): a straight line by least squares with a free
   intercept, and the standard error of its slope. The light goes there and back, so v = 2 / slope (2e6 / m, in m/s). */
export function fitDelays(rows) {
  const n = rows.length, mean = f => rows.reduce((s, r) => s + f(r), 0) / n;
  const x = mean(r => r.L), t = mean(r => r.y), xx = mean(r => (r.L - x) ** 2);
  if (n < 2 || !(xx > 0)) return null;
  const m = mean(r => (r.L - x) * (r.y - t)) / xx, b = t - m * x;
  const res = Math.sqrt(mean(r => (r.y - m * r.L - b) ** 2)), se = n > 2 ? res / Math.sqrt((n - 2) * xx) : NaN, v = 2e6 / m;
  return { m, b, v, res, se, sv: Math.abs(v * se / m) };
}

/* Half the distance between the bright fringes either side of the middle one, from the light along a line across the
   screen ({ x, I }); null where they are not resolved. Each peak is placed by the parabola through its three samples. */
export function fringeSpacing(cut) {
  if (!cut) return null;
  const { x, I } = cut, top = I.reduce((a, b) => Math.max(a, b), 0), peaks = [];
  for (let j = 1; j + 1 < x.length; j++) if (I[j] > 0.08 * top && I[j] >= I[j - 1] && I[j] > I[j + 1])
    peaks.push(x[j] + 0.5 * (x[j + 1] - x[j]) * (I[j - 1] - I[j + 1]) / (I[j - 1] - 2 * I[j] + I[j + 1]));
  const n = peaks.reduce((a, b, j) => (Math.abs(b) < Math.abs(peaks[a]) ? j : a), 0);
  if (!(peaks[n - 1] < 0 && peaks[n + 1] > 0)) return null;
  return { left: peaks[n - 1], right: peaks[n + 1], y: (peaks[n + 1] - peaks[n - 1]) / 2 };
}

/* Rows as CSV (RFC 4180, with the mark that has Excel read it as UTF-8). Words that a spreadsheet would run as a formula
   are led by an apostrophe: a student types them and a teacher opens them. */
export function lessonCsv(rows) {
  const cell = v => {
    if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
    const s = /^[=+\-@\t\r]/.test(v) ? "'" + v : String(v);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
