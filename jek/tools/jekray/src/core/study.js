/* ==========================================================================
   A study's reading (a scan, a tolerance, the optimiser, a horn's frequency sweep): what the engines answer
   while one is taken. On the page several of them hand the slow work to a worker and give back their last
   answer meanwhile (the diffracted field on a photodiode, a fibre tip or a horn, a drive's levels, a loop
   through the light, a particle's scattering, a pulse through a fibre, a mod's results). On show that is
   put right a moment later; in a study it would be another step's figure, kept as this one's. So while a
   step is read (STUDY.step) an engine that lacks its answer for the bench as it stands goes through
   studyAnswer: worked out there and then, or, where the study can wait (its loop gives the page its turn),
   asked of the worker, the reading left as owed and taken again once the answer is in.
   ========================================================================== */
export const STUDY = { step: null, n: 0 };
/* One step's reading: waits, whether it may be owed. take(read) gives { v, owed }: v read with every answer its own, or
   owed, a promise, to be waited for and the reading taken again */
export function studyStep(waits) {
  const S = { waits: !!waits, asked: new Set(), got: new Map(), owing: new Map() };
  S.take = read => {
    const was = STUDY.step;
    STUDY.step = S; STUDY.n++; S.owing.clear();
    let v;
    try { v = read(); } finally { STUDY.step = was; }
    return S.owing.size ? { v: null, owed: Promise.all(S.owing.values()) } : { v, owed: null };
  };
  return S;
}
/* An engine's answer for this step, under a key that says all it depends on: now() works it out here, ask() is a promise
   of it from the worker (or null where there is none to ask). undefined: owed, and the reading will be taken again.
   What was asked for once and did not come is worked out here. */
export function studyAnswer(key, now, ask) {
  const S = STUDY.step;
  if (S.got.has(key)) return S.got.get(key);
  if (S.owing.has(key)) return undefined;
  const P = S.waits && !S.asked.has(key) ? ask() : null;
  if (P) {
    S.asked.add(key);
    S.owing.set(key, P.then(v => { if (v !== undefined) S.got.set(key, v); }, () => {}));
    return undefined;
  }
  // (worked out here: everything it rests on too)
  const w = S.waits;
  S.waits = false;
  try { const v = now(); S.got.set(key, v); return v; } finally { S.waits = w; }
}
/* a reading worked out here and now, whatever it takes (a script's, the tests', a sweep in the worker) */
export const studyNow = read => studyStep(false).take(read).v;
