// Local work survives reloads. The integration suite checks the other editors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { hooks } from '../../src/core/hooks.js';
import { keepHere } from '../../../shared/ui/pro.js';

const TOOLS = new URL('../../../', import.meta.url);
const src = f => fs.readFileSync(new URL(f, TOOLS), 'utf8');
const fnBody = (text, name) => { const i = text.indexOf('function ' + name + '('); assert.ok(i >= 0, name + ' is there'); return text.slice(i, text.indexOf('\n}', i)); };

test('work is kept in the browser signed in or not (signed out too, so a bench shown to someone survives a reload)', () => {
  const was = hooks.account;
  try {
    for (const a of [{ on: false, signedIn: false, known: false }, { on: true, signedIn: true, known: true }, { on: true, signedIn: false, known: true }, { on: true, signedIn: false, known: false }]) {
      hooks.account = () => a;
      assert.equal(keepHere(), true, JSON.stringify(a));
    }
  } finally { hooks.account = was; }
  // the one switch that would turn signed-out keeping off again
  assert.match(src('shared/ui/pro.js'), /const KEEP_SIGNED_OUT = true;/);
});

test('JEKray: the autosave, the earlier versions and Open recent each ask before they write', () => {
  const auto = src('jekray/src/io/autosave.js');
  const save = fnBody(auto, 'scheduleSave'), snap = fnBody(auto, 'keepSnapshot'), recent = fnBody(src('jekray/src/io/recent.js'), 'noteRecent');
  assert.ok(save.indexOf('keepHere()') >= 0 && save.indexOf('keepHere()') < save.indexOf('localStorage.setItem('), 'scheduleSave');
  assert.match(save, /if \(!keepHere\(\)\) \{ workChanged\(\);/, 'a skipped autosave is told to the sign');
  assert.ok(snap.indexOf('keepHere()') >= 0 && snap.indexOf('keepHere()') < snap.indexOf('localStorage.setItem('), 'keepSnapshot');
  assert.ok(recent.indexOf('keepHere()') >= 0 && recent.indexOf('keepHere()') < recent.indexOf('localStorage.setItem('), 'noteRecent');
});

test('JEKray: Open recent lists kept files only where keepHere allows, and Earlier versions is open to all', () => {
  const fill = fnBody(src('jekray/src/io/recent.js'), 'fillRecent');
  assert.match(fill, /out = !keepHere\(\), list = readRecent\(\)\.filter\(r => !out \|\| r\.kind === 'example'\)/);
  assert.match(src('jekray/src/ui/news.js'), /getElementById\('btnSnaps'\)\.addEventListener\('click', \(\) => \{ fill\(\); dlg\.showModal\(\); \}\)/);
  assert.doesNotMatch(src('jekray/page.html'), /id="btnSnaps"[^>]*data-need=/);
});

test('the sign beside Save is made only for someone signed out for sure, in an app whose Save needs an account or a plan', () => {
  const sign = fnBody(src('shared/ui/pro.js'), 'keepSign');
  assert.match(sign, /a\.on && a\.known && !a\.signedIn && save && save\.dataset\.need/);
  assert.match(sign, /appHooks\.exportSignIn\('keep your work'\)/);
  assert.match(src('jekray/page.html'), /id="btnSave"[^>]*data-need="(account|pro)"/);
});
