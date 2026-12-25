/* The vapour cell's formula (core/nlc.js evalPlan) is asked for the same points of a cell again and again by a field: each
   is worked out once and kept, and what the other beams do to the atoms once a slice. The numbers are to the last digit
   those of the formula written straight out (straight, below), for every plan the example benches' cells make. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openBench, engine } from '../../headless.mjs';
await engine();
const NLC = await import('../../src/core/nlc.js'), { beamShape, evalPlan } = NLC;
const { traceScene } = await import('../../src/engines/trace.js');

const CELL_SLICES = 12;
function straight(plan, u, v) {
  // (each slice's path: longer by 1 / cos for light crossing the cell at an angle, in the plane or tipped out of it)
  const N = CELL_SLICES, dx = plan.L / N, dm = dx * 1e-3 * (plan.sec || 1), S = plan.self;
  let od = 0, dsp = 0, Trun = 1;
  const IP = new Float64Array(plan.pumps.length);
  for (let k = 0; k < N; k++) {
    const x = plan.dirSign * (-plan.L / 2 + (k + 0.5) * dx);            // mm along the cell, from its centre
    const Is = S ? S.I * Trun * beamShape(S, u - S.ly, v) : 0;
    plan.pumps.forEach((P, i) => {
      if (!P) return;
      const d = isFinite(P.w) ? (u + x * plan.tan) - (P.ly + x * P.tan) : 0;
      IP[i] = P.I * (P.prof ? P.prof(x) : 1) * (isFinite(P.w) ? beamShape(P, d, v) : 1);
    });
    // absorption at a given own intensity: a midpoint step, as the beam saturates less as it fades
    const at = I0 => {
      let al = 0, dp = 0;
      for (const q of plan.tr) {
        const sat = I0 > 0 ? 1 / Math.sqrt(1 + I0 * q.k) : 1;
        let keep = 1, kd = 0;
        for (const hl of q.holes) { const s = IP[hl.p] * hl.k; if (s > 1e-9) { const h2 = 0.5 * (1 - 1 / Math.sqrt(1 + s)); keep -= hl.wgt * h2; kd += hl.wd * h2; } }
        al += q.al * sat * Math.max(0, keep); dp += q.dp * sat - q.al * sat * kd;
      }
      return [al, dp];
    };
    let [al, dp] = at(Is);
    if (Is > 0) [al, dp] = at(Is * Math.exp(-al * dm / 2));
    od += al * dm; dsp += dp * dm; Trun *= Math.exp(-al * dm);
  }
  return { amp: Math.exp(-od / 2), ph: -dsp / 2, od };
}
for (const f of ['polarisation-spectroscopy', 'saturated-absorption', 'davll-lock', 'faraday-filter']) test('the cell’s light at a point, kept, is the formula’s to the last digit: ' + f, async () => {
  const d = JSON.parse(fs.readFileSync(new URL('../../../demos/' + f + '.jekray', import.meta.url), 'utf8'));
  await openBench({ ...d, light: { rays: false, envelope: true, field: false } });
  traceScene();
  const plans = [...NLC.cellPlanMemo.values()].filter(p => p && p.tr);
  assert.ok(plans.length, 'its cell has plans');
  for (const p of plans) for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
    const u = i * 0.37, v = j * 0.41, got = evalPlan(p, u, v), want = straight(p, u, v);
    for (const k of ['amp', 'ph', 'od']) assert.ok(Object.is(got[k], want[k]), k + ' at ' + u + ', ' + v + ': ' + got[k] + ' for ' + want[k]);
    assert.ok(evalPlan(p, u, v) === got, 'asked again, not worked out again');
  }
});
