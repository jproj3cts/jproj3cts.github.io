/* The GIF encoder (core/gif.js): its files read back by a decoder written here from the format, which checks the header,
   the loop, each frame's size, timing and palette, and its pixels: exact for a frame of 256 colours or fewer, near for
   more, through the LZW's code widths and its table filling and clearing. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gifStart, gifFrame, gifEnd, gifLzw } from '../../src/core/gif.js';

/* a GIF decoder: the parts JEKray writes (and the format's others skipped) */
function gifDecode(b) {
  let p = 0;
  const u8 = () => b[p++], u16 = () => { const v = b[p] | (b[p + 1] << 8); p += 2; return v; }, str = k => { let s = ''; for (let i = 0; i < k; i++) s += String.fromCharCode(b[p++]); return s; };
  const blocks = () => { const parts = []; for (let k = u8(); k; k = u8()) { parts.push(b.subarray(p, p + k)); p += k; } const all = new Uint8Array(parts.reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of parts) { all.set(x, o); o += x.length; } return all; };
  const G = { sig: str(6), w: u16(), h: u16(), frames: [], loop: null };
  const flags = u8(); u8(); u8();
  let global = null;
  if (flags & 0x80) { global = b.slice(p, p + 3 * (2 << (flags & 7))); p += 3 * (2 << (flags & 7)); }
  let gce = null;
  for (;;) {
    const t = u8();
    if (t === 0x3b) break;
    if (t === 0x21) {
      const label = u8();
      if (label === 0xf9) { u8(); const pk = u8(), delay = u16(), tr = u8(); u8(); gce = { disposal: (pk >> 2) & 7, delay, transparent: pk & 1 ? tr : null }; }
      else if (label === 0xff) { const n = u8(), id = str(n), data = blocks(); if (id === 'NETSCAPE2.0') G.loop = data[1] | (data[2] << 8); }
      else blocks();
      continue;
    }
    if (t !== 0x2c) throw new Error('unexpected block ' + t + ' at ' + (p - 1));
    const x = u16(), y = u16(), w = u16(), h = u16(), pk = u8();
    let pal = global;
    if (pk & 0x80) { const n = 3 * (2 << (pk & 7)); pal = b.slice(p, p + n); p += n; }
    const min = u8(), data = blocks();
    const idx = lzwDecode(data, min, w * h);
    G.frames.push({ x, y, w, h, palette: pal, index: idx, gce, interlaced: !!(pk & 0x40) });
    gce = null;
  }
  return G;
}
function lzwDecode(data, min, n) {
  const clear = 1 << min, eoi = clear + 1, out = new Uint8Array(n);
  let width = min + 1, bitpos = 0, o = 0, prev = null;
  let table = [];
  const reset = () => { table = []; for (let i = 0; i < clear; i++) table.push([i]); table.push(null, null); width = min + 1; prev = null; };
  reset();
  const read = () => { let v = 0; for (let i = 0; i < width; i++, bitpos++) if (data[bitpos >> 3] & (1 << (bitpos & 7))) v |= 1 << i; return v; };
  for (;;) {
    if (bitpos + width > data.length * 8) throw new Error('ran out of data');
    const code = read();
    if (code === clear) { reset(); continue; }
    if (code === eoi) break;
    let entry;
    if (code < table.length && table[code]) entry = table[code];
    else if (code === table.length && prev) entry = prev.concat(prev[0]);
    else throw new Error('bad code ' + code);
    for (const v of entry) { if (o >= n) throw new Error('too many pixels'); out[o++] = v; }
    if (prev) { table.push(prev.concat(entry[0])); if (table.length === (1 << width) && width < 12) width++; }
    prev = entry;
  }
  if (o !== n) throw new Error('decoded ' + o + ' of ' + n + ' pixels');
  return out;
}
const rgbaOf = (w, h, f) => { const a = new Uint8ClampedArray(4 * w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = f(x, y), q = 4 * (y * w + x); a[q] = r; a[q + 1] = g; a[q + 2] = b; a[q + 3] = 255; } return a; };
const pixel = (F, x, y) => { const k = F.index[y * F.w + x]; return [F.palette[3 * k], F.palette[3 * k + 1], F.palette[3 * k + 2]]; };

test('a GIF of three frames reads back: GIF89a, its size, three frames each the whole screen, their delays, a loop for ever', () => {
  const w = 37, h = 23, G = gifStart(w, h);
  const cols = [[245, 240, 230], [230, 120, 40], [30, 30, 30]];
  for (let f = 0; f < 3; f++) gifFrame(G, rgbaOf(w, h, (x, y) => cols[(x + y + f) % 3]), 4 + f);
  const bytes = gifEnd(G), D = gifDecode(bytes);
  assert.equal(D.sig, 'GIF89a');
  assert.equal(D.w, w); assert.equal(D.h, h);
  assert.equal(D.loop, 0, 'loops for ever');
  assert.equal(D.frames.length, 3);
  D.frames.forEach((F, f) => {
    assert.deepEqual([F.x, F.y, F.w, F.h], [0, 0, w, h], 'frame ' + f + ' covers the screen');
    assert.equal(F.gce.delay, 4 + f, 'its delay');
    assert.equal(F.gce.disposal, 1);
    assert.equal(F.interlaced, false);
    assert.ok(F.palette.length >= 9 && F.palette.length <= 768 && (F.palette.length / 3 & (F.palette.length / 3 - 1)) === 0, 'a palette of a power of two colours');
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) assert.deepEqual(pixel(F, x, y), cols[(x + y + f) % 3], 'frame ' + f + ' at ' + x + ', ' + y);
  });
  assert.equal(bytes[bytes.length - 1], 0x3b, 'it ends with the trailer');
});

test('a frame of up to 256 colours keeps them exactly, through the code widths and the table cleared when full', () => {
  // 256 colours scattered, enough pixels (300 × 200) that the table fills and is cleared many times
  const w = 300, h = 200, G = gifStart(w, h, { loop: 3 });
  const col = (x, y) => { const k = (x * 7 + y * 13 + ((x * y) >> 3)) & 255; return [k, (k * 37) & 255, 255 - k]; };
  gifFrame(G, rgbaOf(w, h, col), 10);
  const D = gifDecode(gifEnd(G)), F = D.frames[0];
  assert.equal(D.loop, 3);
  assert.equal(F.palette.length, 768, 'all 256 colours');
  let bad = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = pixel(F, x, y), b = col(x, y); if (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2]) bad++; }
  assert.equal(bad, 0);
});

test('a frame of more colours than 256 is cut to a palette of 256, each pixel near its own colour', () => {
  const w = 128, h = 96, G = gifStart(w, h);
  const col = (x, y) => [x * 2, y * 2 + 30, (x + y) & 255];          // a smooth ramp of thousands of colours
  gifFrame(G, rgbaOf(w, h, col), 5);
  const F = gifDecode(gifEnd(G)).frames[0];
  assert.equal(F.palette.length, 768);
  let worst = 0, sum = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = pixel(F, x, y), b = col(x, y), e = Math.max(...a.map((v, i) => Math.abs(v - b[i]))); worst = Math.max(worst, e); sum += e; }
  assert.ok(sum / (w * h) < 8, 'on average within 8 levels: ' + (sum / (w * h)).toFixed(2));
  assert.ok(worst < 40, 'and none far off: ' + worst);
});

test('the smallest frames: one pixel, one colour, and two colours', () => {
  for (const [w, h, f] of [[1, 1, () => [1, 2, 3]], [5, 1, x => (x & 1 ? [0, 0, 0] : [255, 255, 255])], [1, 9, () => [9, 9, 9]]]) {
    const G = gifStart(w, h); gifFrame(G, rgbaOf(w, h, f), 0);
    const F = gifDecode(gifEnd(G)).frames[0];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) assert.deepEqual(pixel(F, x, y), f(x, y));
  }
  assert.throws(() => gifFrame(gifStart(4, 4), new Uint8ClampedArray(10), 1), /needs 4 × 4 pixels/);
  // the LZW alone: a long run of one value, its codes growing to 12 bits
  const run = new Uint8Array(100000).fill(1);
  assert.deepEqual(Array.from(lzwDecode(gifLzw(run, 2), 2, run.length)).every(v => v === 1), true);
});
