// What is drawn within a clip is cut to it in a PDF as on the canvas (shared/io/pdf.js), and only that (SP-258).
import { test } from 'node:test';
import assert from 'node:assert/strict';
const g = { get fillStyle() { return '#000000'; }, set fillStyle(v) { }, font: '10px sans-serif', measureText: t => ({ width: 5 * t.length }) };
globalThis.document = { createElement: () => ({ getContext: () => g }) };
const { VecCtx, pdfDoc } = await import('../../../shared/io/pdf.js');
const paint = async f => { const c = new VecCtx(100, 100); f(c); return { c, lines: (await (await pdfDoc([c], 't', { raw: true })).text()).split('\n').filter(l => /^q /.test(l)) }; };
const box = (c, x, y, w, h) => { c.beginPath(); c.rect(x, y, w, h); };

test('a fill, a stroke and words in a clip are cut to it and to the clip it is within; restore ends it', async () => {
  const { c, lines } = await paint(c => {
    box(c, 0, 0, 9, 9); c.fill();
    c.save(); box(c, 10, 10, 50, 50); c.clip();
    c.save(); c.translate(5, 0); box(c, 20, 20, 8, 8); c.rect(22, 22, 2, 2); c.clip('evenodd');
    c.translate(40, 0); box(c, 0, 0, 90, 90); c.fill(); c.stroke(); c.fillText('in', 5, 5);
    c.restore(); box(c, 0, 0, 80, 80); c.fill(); c.restore(); box(c, 0, 0, 7, 7); c.fill();
  });
  assert.equal(lines.length, 6);
  const outer = '10 10 m 60 10 l 60 60 l 10 60 l h 10 10 m W n ', cuts = l => (l.match(/ W\*? n /g) || []).join('');
  assert.deepEqual(lines.map(cuts), ['', ' W n  W* n ', ' W n  W* n ', ' W n  W* n ', ' W n ', '']);
  for (const l of lines.slice(1, 4)) assert.ok(l.startsWith('q ' + outer + '25 20 m 33 20 l 33 28 l 25 28 l h'), l);      // (where it was set, whatever moved since)
  assert.ok(c.ops[1].clip.up && !c.ops[5].clip);
});
test('a clip of no path leaves nothing', async () => {
  const { lines } = await paint(c => { c.beginPath(); c.clip(); box(c, 0, 0, 5, 5); c.fill(); });
  assert.match(lines[0], /^q 0 0 0 0 re W n /);
});
