/* What is typed in a box for a number (src/core/typed.js): the ways people write one, and what is said of one not taken
   or changed to fit. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { typedAs, typedNumber } from '../../src/core/typed.js';

test('a decimal comma, thousands apart by a space or a thin one, either minus, and the unit after the number', () => {
  for (const [t, unit, v] of [['183.5', 'nm', 183.5], ['183,5', 'nm', 183.5], ['183,50', 'nm', 183.5], ['0,125', '', 0.125], ['1,5168', '', 1.5168], ['1 000', 'nm', 1000], ['1\u2009064,5', 'nm', 1064.5], ['1\u202f064', 'nm', 1064], ['1\u00a0064', 'nm', 1064],
    ['1,064.5', 'nm', 1064.5], ['1.064,5', 'nm', 1064.5], ['1,000,000', 'nm', 1e6], ['  550 ', 'nm', 550], ['550nm', 'nm', 550], ['550 nm', 'nm', 550], ['1.064 µm', 'nm', 1064], ['1.064\u03bcm', 'nm', 1064], ['0,55 um', 'nm', 550], ['1 mm', 'nm', 1e6], ['5 Å', 'nm', 0.5], ['5 A\u030a', 'nm', 0.5],
    ['45°', '°', 45], ['45 deg', '°', 45], ['0,5 %', '%', 0.5], ['0.5%', '%', 0.5], ['2000 runs', 'runs', 2000], ['−20', 'nm', -20], ['-20 nm', 'nm', -20], ['1e3', 'nm', 1000], ['1.5e-3', '%', 0.0015], ['.5', '%', 0.5], ['5.', '%', 5], ['5,', '%', 5], ['+3', '', 3]]) assert.deepEqual(typedNumber(t, unit), { v }, t);
});
test('what cannot be read, or can be read two ways, is refused with why', () => {
  for (const [t, unit, why] of [['', 'nm', /empty/], ['abc', 'nm', /^“abc” is not a number$/], ['12 34', 'nm', /not a number/], ['1.2.3', '', /not a number/], ['12abc', 'nm', /not in nm/], ['5 %', 'nm', /^“5 %” is not in nm$/], ['5 nm', '%', /not in %/], ['5 nm', '', /not a plain number/], ['1,064', 'nm', /^“1,064” could be 1064 or 1\.064, so type it without the comma$/],
    ['1,064 µm', 'nm', /could be 1064 or 1\.064/], ['Infinity', '', /not a/], ['0x10', '', /not a/], ['--5', '', /not a number/], ['NaN', '', /not a/]]) { const r = typedNumber(t, unit); assert.ok(!('v' in r), t); assert.match(r.why, why); }
});
test('what was typed beside what was taken: said when they differ', () => {
  assert.equal(typedAs('-5', -5, 100, 'nm'), '“-5” is too small: 100 nm was taken'); assert.equal(typedAs('95', 95, 89, '°'), '“95” is too large: 89° was taken');
  assert.equal(typedAs('5000', 5000, 2000, 'runs'), '“5000” is too large: 2000 runs were taken'); assert.equal(typedAs('12.5', 12.5, 13, 'runs'), '“12.5” is not a whole number: 13 runs were taken');
  assert.equal(typedAs('183,5', 183.5, 183.5, 'nm'), ''); assert.equal(typedAs('5.6', 5.6, 5.6000000000000005, '%'), '');
});
