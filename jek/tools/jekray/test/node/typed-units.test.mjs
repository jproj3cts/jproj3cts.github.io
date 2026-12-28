/* Numbers typed with their unit, a wrong unit refused with a short reason, and a value stepped by hand (TB-43, TB-66). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';
await engine();
const { labelUnit, readQuantity, stepped } = await import('../../src/core/units.js'), { readEntry } = await import('../../src/ui/panel.js');
const v = (text, unit) => (readQuantity(text, unit) || {}).v, why = (text, unit) => (readQuantity(text, unit) || {}).why;

test('a number with a unit that fits is taken in the box’s own', () => {
  for (const [t, u, want] of [['50 MHz', 'Hz', 50e6], ['50MHz', 'MHz', 50], ['20k', 'Hz', 20000], ['20k', 'kHz', 20], ['1.5G', 'MHz', 1500], ['300 mV', 'V', 0.3], ['300m', 'V', 0.3], ['-0.3 V', 'mV', -300], ['\u22122 mm', 'mm', -2],
    ['5 m', 'mm', 5000], ['5 \u00b5m', 'mm', 0.005], ['5 um', 'mm', 0.005], ['5 \u03bcm', '\u00b5m', 5], ['1064 nm', '\u00b5m', 1.064], ['0.5 cm', 'mm', 5], ['1 in', 'mm', 25.4], ['20 ms', 's', 0.02], ['1e3 kHz', 'MHz', 1], ['2 min', 's', 120],
    ['1 rad', '\u00b0', 180 / Math.PI], ['10 mrad', 'deg'.replace('deg', '\u00b0'), 0.572957795131], ['45 deg', '\u00b0', 45], ['2 W', 'mW', 2000], ['5 \u00b5V/\u221aHz', 'nV/\u221aHz', 5000], ['1 cm\u00b2', 'mm\u00b2', 100], ['50 %', '%', 50], ['20K', 'Hz', 20000], ['4 K', 'K', 4], ['3k', '', 3000], ['3 khz', 'Hz', 3000]])
    assert.ok(Math.abs(v(t, u) - want) <= 1e-11 * Math.abs(want), t + ' in ' + u + ': ' + v(t, u) + ' for ' + want);
});
test('a unit that does not fit is refused, with why; a prefix is never guessed at', () => {
  assert.equal(why('50 V', 'Hz'), 'V does not fit: this is in Hz'); assert.equal(why('5 mm', '\u00b0'), 'mm does not fit: this is in \u00b0'); assert.equal(why('5 V', 'V/A'), 'V does not fit: this is in V/A'); assert.match(why('5 mm', ''), /no unit/);
  assert.match(why('50 mhz', 'Hz'), /MHz.*mHz/); assert.match(why('2k', 'mm'), /unit too/);
  for (const t of ['12,5', 'abc', '5 apples', '1 2', '5+3', '']) assert.equal(readQuantity(t, 'mm'), null, t);
  // the number boxes' own reading: a plain number as ever, and what is no number still says so
  assert.deepEqual(readEntry('12', undefined, 'mm'), { v: 12 }); assert.equal(readEntry('300 mV', undefined, 'V').v, 0.3); assert.match(readEntry('300 mV').why, /is not a number/); assert.match(readEntry('5 apples', undefined, 'mm').why, /is not a number/);
});
test('the unit is the one in the setting’s label', () => {
  for (const [l, u] of [['Radius (mm)', 'mm'], ['Time span (s; 0: auto)', 's'], ['Amplitude (peak) (V)', 'V'], ['Input noise (nV/\u221aHz)', 'nV/\u221aHz'], ['Angle (\u00b0)', '\u00b0'], ['Dispersion (ps/(nm km))', 'ps/(nm km)'], ['Gain, a', ''], ['Ch1 per division (0: auto)', ''], ['Width (fraction of the screen)', ''], ['Open (% of cycle)', '']]) assert.equal(labelUnit(l), u, l);
});
test('stepped by hand: one in the second figure, to and fro through a power of ten', () => {
  for (const [a, b] of [[50, 51], [0.5, 0.51], [1200, 1300], [9.9, 10], [0, 1], [633, 640]]) assert.equal(stepped(a, true), b);
  for (const [a, b] of [[51, 50], [10, 9.9], [0, -1], [-50, -51]]) assert.equal(stepped(a, false), b); assert.equal(stepped(-10, true), -9.9);
});
