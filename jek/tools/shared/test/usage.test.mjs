// Run the production modules with an in-memory page. No requests leave the test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { stripModule } from '../build.mjs';

const script = ['core/runtime.js', 'core/app-hooks.js', 'core/src-tag.js', 'io/usage.js']
  .map(f => stripModule(readFileSync(new URL('../' + f, import.meta.url), 'utf8'))).join('\n');

function page({ search = '', navigator = {}, off = false } = {}) {
  const listeners = {}, sent = [], storage = new Map();
  if (off) storage.set('jek-usage-off', '1');
  const addEventListener = (name, fn) => { listeners[name] = fn; };
  const api = runInNewContext(script + '\n({ installHooks, wireUsage, usageFlush, setUsageOff })', {
    window: {}, self: {}, location: { search, hash: '' }, navigator,
    addEventListener, document: { addEventListener },
    localStorage: { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) },
    setTimeout: () => 1, clearTimeout() {},
    fetch: async (url, options) => sent.push({ url, ...options, body: JSON.parse(options.body) }),
  });
  api.installHooks({ apiBase: () => 'https://example.invalid', usageTier: () => 'free' });
  const click = (id, disabled = false) => listeners.click?.({ target: { closest: () => ({ id, disabled }) } });
  return { ...api, click, sent, listeners };
}

test('a page counts only its own enabled buttons, using the supplied labels and account tier', () => {
  const p = page();
  p.wireUsage({ save: ['save', 'project'] }, 'editor');
  p.click('save'); p.click('save'); p.click('save', true); p.click('other'); p.click('constructor');
  p.listeners.error({ message: 'other', filename: 'other.html', lineno: 2 });
  p.listeners.error({ message: 'local', filename: 'editor.html', lineno: 3 });
  p.usageFlush();
  assert.equal(p.sent.length, 1);
  assert.equal(p.sent[0].url, 'https://example.invalid/v1/events');
  assert.equal(p.sent[0].credentials, 'omit');
  assert.deepEqual(p.sent[0].body, { tier: 'free', ev: [['save', 'project', 2]], err: [['local', 'editor.html:3']] });
});

test('the hub can omit clicks and opting out discards queued counts', () => {
  const hub = page();
  hub.wireUsage(); hub.click('save'); hub.usageFlush();
  assert.deepEqual(hub.sent, []);
  const p = page();
  p.wireUsage({ save: ['save', 'project'] });
  p.click('save'); p.setUsageOff(true); p.click('save'); p.setUsageOff(false); p.usageFlush();
  assert.deepEqual(p.sent, []);
});

test('test mode, embedding, browser privacy controls and the stored opt-out suppress counts', () => {
  for (const options of [{ search: '?test' }, { search: '?embed' }, { navigator: { doNotTrack: '1' } },
    { navigator: { globalPrivacyControl: true } }, { off: true }]) {
    const p = page(options);
    p.wireUsage({ save: ['save', 'project'] });
    p.click('save'); p.usageFlush();
    assert.deepEqual(p.sent, [], JSON.stringify(options));
  }
});
