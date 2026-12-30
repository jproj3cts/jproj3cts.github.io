/* The parts bar's icons (ui/group-icons.js): every group of every palette has one of its own, drawn in the bar's ink and
   its palette's colour alone, none the same as another; and no icon is left over from a group that is gone. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { PALETTE_GROUPS } = await import('../../src/parts/registry.js');
const { GROUP_ICONS, groupIconOf } = await import('../../src/ui/group-icons.js');

test('every group of parts has its own icon, and every icon its group', () => {
  const seen = new Map();
  for (const [pal, groups] of Object.entries(PALETTE_GROUPS)) {
    for (const [name] of groups) {
      const svg = groupIconOf(pal, name);
      assert.ok(svg, pal + ': ' + name + ' has no icon');
      assert.ok(!seen.has(svg), pal + ': ' + name + ' is drawn as ' + seen.get(svg)); seen.set(svg, pal + ': ' + name);
      assert.match(svg, /class="a"/, name + ' shows its light or signal');
      assert.doesNotMatch(svg, /stroke=|fill=|style=/, name + ' takes its colours from the page');
    }
    assert.deepEqual(Object.keys(GROUP_ICONS[pal]).sort(), groups.map(g => g[0]).sort(), pal);
  }
});

test('every part offered has an icon of its own, and every icon its part', async () => {
  const { PALETTE_PARTS } = await import('../../src/parts/registry.js'), { PART_ICONS, partIconOf } = await import('../../src/ui/part-icons.js');
  const keys = new Set(Object.values(PALETTE_PARTS).flatMap(P => P.flatMap(e => (e.picker || []).map(k => k.key)))), seen = new Map();
  for (const k of keys) {
    const svg = partIconOf(k);
    assert.ok(svg, k + ' has no icon');
    assert.ok(!seen.has(svg), k + ' is drawn as ' + seen.get(svg)); seen.set(svg, k);
    assert.match(svg, /class="(a|dot)"/, k + ' shows its light or signal');
    assert.doesNotMatch(svg, /stroke=|fill=|style=|NaN|undefined/, k + ' takes its colours from the page');
  }
  assert.deepEqual(Object.keys(PART_ICONS).sort(), [...keys].sort());
});
