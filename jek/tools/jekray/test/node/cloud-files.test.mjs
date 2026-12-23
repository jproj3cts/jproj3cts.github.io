/* Files in the cloud folders (io/my-files.js, io/cloud-files.js): an STL object brought in from them keeps where its
   shape came from (the file, the version taken, and for a STEP file how it came in and which part), through a save and
   an open; anything else in its place is dropped, and an object from this computer has none. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { openBench } = await import('../../headless.mjs');

const ID = '0123456789abcdef0123456789abcdef';
// a one-triangle mesh, as the bench keeps it (the tool writes these: see core/stl.js meshEncode)
const { meshEncode } = await import('../../src/core/stl.js');
const mesh = meshEncode(new Float32Array([0, 0, 0, 10, 0, 0, 0, 10, 0]), 'cage.stl');
const obj = (src) => ({ type: 'stl', id: 'M', name: 'Cage', x: 0, y: 0, angle: 0, mesh, units: 'mm', ...(src !== undefined ? { src } : {}) });
test('an object from the cloud folders keeps its source through a save and an open', async () => {
  const B = await openBench({ format: 'jekray', version: 1, elements: [obj({ id: ID, v: '4', name: 'Cage.step', as: 'parts', part: 2, junk: 1 })] });
  assert.deepEqual(B.element('M').src, { id: ID, v: 4, name: 'Cage.step', as: 'parts', part: 2 });
  const again = await openBench(JSON.parse(JSON.stringify({ format: 'jekray', version: 1, elements: [B.element('M')] })));
  assert.deepEqual(again.element('M').src, { id: ID, v: 4, name: 'Cage.step', as: 'parts', part: 2 });
});
test('a source that is not one is dropped; an object from this computer has none', async () => {
  for (const src of [{ id: 'not-an-id', v: 1 }, 'cage.stl', null, { v: 2 }]) {
    const B = await openBench({ format: 'jekray', version: 1, elements: [obj(src)] });
    assert.equal(B.element('M').src, undefined, JSON.stringify(src));
  }
  assert.equal((await openBench({ format: 'jekray', version: 1, elements: [obj()] })).element('M').src, undefined);
});
test('my files, asked for signed out, opens the sign-in window; while the account is not known, a line says to sign in', async () => {
  const had = globalThis.location, { hooks } = await import('../../src/core/hooks.js'), was = { account: hooks.account, exportSignIn: hooks.exportSignIn, toast: hooks.toast };
  globalThis.location = had || { hostname: 'localhost' };
  try {
    const { pickCloudFile } = await import('../../../shared/io/my-files.js'), said = [];
    hooks.exportSignIn = what => said.push('window: ' + what); hooks.toast = t => said.push('line: ' + t);
    for (const a of [{ on: true, signedIn: false, known: true }, { on: true, signedIn: false, known: false }]) {
      hooks.account = () => a;
      assert.equal(await pickCloudFile({ kinds: ['stl'] }), null);
    }
    assert.deepEqual(said, ['window: use the files in your cloud folders', 'line: Sign in to use the files in your cloud folders']);
  } finally { Object.assign(hooks, was); if (!had) delete globalThis.location; }
});
