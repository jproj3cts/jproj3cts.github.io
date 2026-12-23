// node test/compare-folders.mjs <reference> <repeat or candidate>
// Decode PNGs using the same browser as the capture. Do not apply tolerances or masks.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [base, other] = process.argv.slice(2);
assert(base && other && realpathSync(base) !== realpathSync(other), 'Give two different capture directories');
const files = readdirSync(base).sort();
assert.deepEqual(readdirSync(other).sort(), files);
const images = files.filter(f => f.endsWith('.png'));
const records = files.filter(f => f.endsWith('.json'));
assert.equal(images.length, 2 * 2 * 2 * 9, 'Expected nine states for each build, theme and viewport');
assert.equal(records.length, 2 * 2 * 2 + 2, 'Expected eight sessions, counts and environment');
const read = (dir, f) => readFileSync(join(dir, f));
const json = (dir, f) => JSON.parse(read(dir, f));

function compareValues(a, b, path) {
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    assert.equal(Array.isArray(a), Array.isArray(b), path);
    assert.deepEqual(Object.keys(a), Object.keys(b), path);
    for (const key of Object.keys(a)) compareValues(a[key], b[key], path + '/' + key);
  } else assert.equal(b, a, path + ' expected ' + a + ', found ' + b);
}

// The controls run on disposable in-memory copies, leaving both directories intact.
const original = json(base, 'counts.json'), wrong = structuredClone(original);
wrong[0][1][0][1]++;
assert.throws(() => compareValues(original, wrong, 'counts'), /counts\/0\/1\/0\/1 /);
console.log('Detected one changed folder count at counts/0/1/0/1');
for (const f of records) compareValues(json(base, f), json(other, f), f);
console.log(records.length + ' identical JSON records');

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ offline: true });
  async function comparePixels(file, control = false) {
    const png = dir => read(dir, file).toString('base64');
    const diff = await page.evaluate(async ([a, b, test]) => {
      async function decode(encoded) {
        const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
        const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        const { width, height } = image;
        const ctx = new OffscreenCanvas(width, height).getContext('2d');
        ctx.drawImage(image, 0, 0);
        image.close();
        return ctx.getImageData(0, 0, width, height);
      }
      const left = await decode(a), right = await decode(b);
      if (left.width !== right.width || left.height !== right.height)
        return 'size ' + [left.width, left.height] + ' vs ' + [right.width, right.height];
      if (test) right.data[4 * (left.width + 2)] ^= 1;
      for (let i = 0; i < left.data.length; i++) if (left.data[i] !== right.data[i])
        return 'pixel ' + (Math.floor(i / 4) % left.width) + ',' + Math.floor(i / (4 * left.width)) + ' channel ' + i % 4;
      return null;
    }, [png(base), png(control ? base : other), control]);
    assert(!diff, file + ' ' + diff);
  }
  await assert.rejects(comparePixels(images[0], true), /pixel 2,1 channel 0/);
  console.log('Detected one changed pixel at (2,1)');
  for (const f of images) await comparePixels(f);
  console.log(images.length + ' identical images, zero changed pixels');
} finally {
  await browser.close();
}
