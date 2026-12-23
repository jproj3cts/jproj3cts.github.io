import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normFilm, filmPreset } from '../core/film.js';
import { filmSpecRecs } from '../io/film-pages.js';

// Record the text and check plot coordinates without a canvas, browser or PDF writer.
class Page {
  constructor(width, height, opts) {
    assert.deepEqual([width, height, opts.plain], [595, 842, true]);
    this.labels = [];
  }
  fillText(text, x, y) {
    this.labels.push(text);
    assert.ok(Number.isFinite(x) && Number.isFinite(y));
  }
  moveTo(x, y) { assert.ok(Number.isFinite(x) && Number.isFinite(y)); }
  lineTo(x, y) { this.moveTo(x, y); }
  setLineDash() {}
  fillRect() {}
  beginPath() {}
  stroke() {}
}

test('the coating specification and design have distinct pages with the same name and date', () => {
  const film = normFilm({ name: 'Protected silver', spec: { target: 'hr', design: 633 }, layers: filmPreset('agp', 633) });
  const pages = filmSpecRecs(Page, film, { date: '2026-11-01' });
  assert.equal(pages.length, 2);
  for (const [i, page] of pages.entries()) {
    assert.ok(page instanceof Page);
    assert.ok(page.labels.includes(film.name));
    assert.ok(page.labels.includes('2026-11-01'));
    assert.ok(page.labels.includes('Page ' + (i + 1) + ' of 2'));
  }
  assert.equal(pages[0].labels[0], 'Coating specification');
  assert.ok(pages[0].labels.includes('Verification'));
  assert.equal(pages[1].labels[0], 'Coating design');
  assert.ok(pages[1].labels.some(t => t.includes('(Ag)')));
  assert.ok(pages[1].labels.includes('Reflectance against wavelength'));
});
