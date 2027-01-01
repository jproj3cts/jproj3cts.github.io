/* A plot's axis over readings that differ by rounding alone: a tolerance study of a reading the settings do not move gave a
   range of an ulp or two, its ticks a step too small to count by, and the page stopped for good. In a process of its own,
   ended if it does not come back. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

test('an axis whose range is rounding alone has no ticks, and comes back', () => {
  const at = f => JSON.stringify(new URL(f, import.meta.url).href);
  const code = `globalThis.self = globalThis; globalThis.location = { hostname: '', hash: '', search: '', href: '' };
    (await import(${at('../../../shared/worker/shim.js')})).workerShim();
    const { plotArea } = await import(${at('../../src/ui/plots.js')});
    let n = 0; const c = { measureText: t => { n++; return { width: 6 * t.length }; } }, at = (a, b) => { n = 0; plotArea(c, 500, 250, [a, b], { kind: 'plain', title: '' }); return n; };
    console.log(JSON.stringify([at(3.0860669992418375, 3.0860669992418392), at(1e9, 1e9 + 1e-6), at(3.086, 3.087), at(0, 1e-15)])); process.exit(0);`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', timeout: 20000 });
  assert.equal(r.status, 0, 'came back: ' + (r.stderr || '').slice(0, 400));
  const [noise, big, small, tiny] = JSON.parse(r.stdout.trim().split('\n').pop());
  assert.deepEqual([noise, big], [0, 0]);
  assert.ok(small >= 2 && tiny >= 2, 'a real range has its ticks: ' + [small, tiny]);
});

test('a spectrum ruled at so many decibels a division has a line at each, down from its top', () => {
  const at = f => JSON.stringify(new URL(f, import.meta.url).href);
  const code = `globalThis.self = globalThis; globalThis.location = { hostname: '', hash: '', search: '', href: '' };
    (await import(${at('../../../shared/worker/shim.js')})).workerShim();
    const { plotArea } = await import(${at('../../src/ui/plots.js')});
    const said = [], c = new Proxy({ measureText: t => { said.push(t); return { width: 6 * t.length }; } }, { get: (o, k) => o[k] || (() => {}), set: () => true });
    plotArea(c, 500, 250, [-200, 0], { kind: 'plain', title: '', step: 20, from: 0 }); console.log(JSON.stringify(said)); process.exit(0);`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', timeout: 20000 });
  assert.equal(r.status, 0, (r.stderr || '').slice(0, 400));
  const said = JSON.parse(r.stdout.trim().split('\n').pop()).filter(t => t).map(t => +String(t).replace('\u2212', '-'));
  assert.deepEqual(said.sort((a, b) => b - a), [0, -20, -40, -60, -80, -100, -120, -140, -160, -180, -200].map(v => v || 0));
});
