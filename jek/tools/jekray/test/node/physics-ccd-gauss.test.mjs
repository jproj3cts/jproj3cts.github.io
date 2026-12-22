/* The CCD's checks again, with the bench read with Gaussian beams: the beams' own fields on the sensor's face, each
   launch's added as fields, in place of the diffracted field (physics-ccd-bench.test.mjs has the checks) */
globalThis.JEK_CCD_MODE = 'gauss';
await import('./physics-ccd-bench.test.mjs');
