/* ==========================================================================
   An animated GIF (GIF89a) written from RGBA frames, with no library: the bench or a sweep as a clip.
   Each frame carries its own palette of up to 256 colours: its own colours exactly when it has no
   more (a drawing of the bench often has fewer), or else a median cut of them, each pixel then the
   nearest of the palette (no dithering, which a line drawing does not want and which compresses
   badly). The pixels are LZW-coded as the format has them. Pure: no page, so the tests decode it.
     const G = gifStart(w, h); gifFrame(G, rgba, delayCs); …; const bytes = gifEnd(G);
   ========================================================================== */

/* the file's start: its header, the screen's size (no global palette: each frame has its own), and the loop (0: for ever) */
export function gifStart(w, h, opts = {}) {
  w = Math.max(1, Math.min(65535, Math.round(w))); h = Math.max(1, Math.min(65535, Math.round(h)));
  const out = gifBytes();
  out.str('GIF89a'); out.u16(w); out.u16(h);
  out.u8(0x70); out.u8(0); out.u8(0);                 // no global table, 8 bits a channel; background 0; square pixels
  // the NETSCAPE2.0 block: how many times it loops
  out.u8(0x21); out.u8(0xff); out.u8(11); out.str('NETSCAPE2.0'); out.u8(3); out.u8(1); out.u16(Math.max(0, Math.round(opts.loop || 0))); out.u8(0);
  return { w, h, out, frames: 0 };
}

/* a frame: rgba of w × h pixels (alpha ignored: a frame is opaque), shown for delayCs hundredths of a second */
export function gifFrame(G, rgba, delayCs) {
  const n = G.w * G.h;
  if (!rgba || rgba.length < 4 * n) throw new Error('A GIF frame needs ' + G.w + ' × ' + G.h + ' pixels');
  const { palette, index } = gifQuantise(rgba, n);
  let bits = 1;
  while ((1 << bits) < palette.length / 3) bits++;
  const out = G.out;
  // its timing: shown delayCs, left in place for the next (disposal 1)
  out.u8(0x21); out.u8(0xf9); out.u8(4); out.u8(0x04); out.u16(Math.max(0, Math.min(65535, Math.round(delayCs || 0)))); out.u8(0); out.u8(0);
  // the image: the whole screen, its own colour table
  out.u8(0x2c); out.u16(0); out.u16(0); out.u16(G.w); out.u16(G.h); out.u8(0x80 | (bits - 1));
  for (let i = 0; i < (3 << bits); i++) out.u8(i < palette.length ? palette[i] : 0);
  const min = Math.max(2, bits);
  out.u8(min);
  const data = gifLzw(index, min);
  for (let i = 0; i < data.length; i += 255) { const k = Math.min(255, data.length - i); out.u8(k); out.bytes(data.subarray(i, i + k)); }
  out.u8(0);
  G.frames++;
}

/* the file's end: its bytes */
export function gifEnd(G) {
  G.out.u8(0x3b);
  return G.out.done();
}

/* a growing byte buffer */
function gifBytes() {
  let buf = new Uint8Array(1 << 16), len = 0;
  const room = k => { if (len + k <= buf.length) return; let m = buf.length * 2; while (m < len + k) m *= 2; const b = new Uint8Array(m); b.set(buf.subarray(0, len)); buf = b; };
  return {
    u8(v) { room(1); buf[len++] = v & 255; },
    u16(v) { room(2); buf[len++] = v & 255; buf[len++] = (v >> 8) & 255; },
    str(s) { room(s.length); for (let i = 0; i < s.length; i++) buf[len++] = s.charCodeAt(i) & 255; },
    bytes(a) { room(a.length); buf.set(a, len); len += a.length; },
    done: () => buf.slice(0, len),
  };
}

/* A frame's palette (r, g, b, …) and each pixel's place in it. Its own colours when it has 256 or fewer; else a median
   cut of its colours (to 5 bits a channel, weighted by how many pixels have each), each pixel the nearest entry. */
export function gifQuantise(rgba, n) {
  const index = new Uint8Array(n), seen = new Map();
  let exact = true;
  for (let p = 0, q = 0; p < n; p++, q += 4) {
    const c = (rgba[q] << 16) | (rgba[q + 1] << 8) | rgba[q + 2];
    let k = seen.get(c);
    if (k === undefined) {
      if (seen.size >= 256) { exact = false; break; }
      k = seen.size; seen.set(c, k);
    }
    index[p] = k;
  }
  if (exact) {
    const palette = new Uint8Array(Math.max(2, seen.size) * 3);
    for (const [c, k] of seen) { palette[3 * k] = c >> 16; palette[3 * k + 1] = (c >> 8) & 255; palette[3 * k + 2] = c & 255; }
    return { palette, index };
  }
  // the histogram, 5 bits a channel
  const hist = new Uint32Array(32768);
  for (let p = 0, q = 0; p < n; p++, q += 4) hist[((rgba[q] >> 3) << 10) | ((rgba[q + 1] >> 3) << 5) | (rgba[q + 2] >> 3)]++;
  const bins = [];
  for (let b = 0; b < 32768; b++) if (hist[b]) bins.push(b);
  const ch = (b, c) => c === 0 ? b >> 10 : c === 1 ? (b >> 5) & 31 : b & 31;
  const boxOf = list => {
    let lo = [31, 31, 31], hi = [0, 0, 0], count = 0;
    for (const b of list) { count += hist[b]; for (let c = 0; c < 3; c++) { const v = ch(b, c); if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; } }
    return { list, count, lo, hi };
  };
  const boxes = [boxOf(bins)];
  while (boxes.length < 256) {
    // the box to cut: the most pixels over the widest spread, that can be cut
    let best = -1, score = -1;
    boxes.forEach((B, i) => { const span = Math.max(B.hi[0] - B.lo[0], B.hi[1] - B.lo[1], B.hi[2] - B.lo[2]); if (B.list.length > 1 && span > 0 && B.count * span > score) { score = B.count * span; best = i; } });
    if (best < 0) break;
    const B = boxes[best], spans = [0, 1, 2].map(c => B.hi[c] - B.lo[c]), c = spans.indexOf(Math.max(...spans));
    B.list.sort((a, b) => ch(a, c) - ch(b, c));
    // at the median pixel, each half keeping at least one colour
    let acc = 0, cut = 1;
    for (let i = 0; i < B.list.length - 1; i++) { acc += hist[B.list[i]]; if (acc >= B.count / 2) { cut = i + 1; break; } cut = i + 1; }
    boxes.splice(best, 1, boxOf(B.list.slice(0, cut)), boxOf(B.list.slice(cut)));
  }
  // each box's colour: the mean of its pixels' (at the bins' middles)
  const palette = new Uint8Array(boxes.length * 3);
  boxes.forEach((B, i) => {
    let r = 0, g = 0, bl = 0;
    for (const b of B.list) { const w = hist[b]; r += w * (ch(b, 0) * 8 + 4); g += w * (ch(b, 1) * 8 + 4); bl += w * (ch(b, 2) * 8 + 4); }
    palette[3 * i] = Math.round(r / B.count); palette[3 * i + 1] = Math.round(g / B.count); palette[3 * i + 2] = Math.round(bl / B.count);
  });
  // each pixel the nearest entry, worked out once a bin
  const near = new Int16Array(32768).fill(-1), m = boxes.length;
  for (let p = 0, q = 0; p < n; p++, q += 4) {
    const b = ((rgba[q] >> 3) << 10) | ((rgba[q + 1] >> 3) << 5) | (rgba[q + 2] >> 3);
    let k = near[b];
    if (k < 0) {
      let d = Infinity;
      for (let i = 0; i < m; i++) {
        const dr = palette[3 * i] - rgba[q], dg = palette[3 * i + 1] - rgba[q + 1], db = palette[3 * i + 2] - rgba[q + 2], e = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
        if (e < d) { d = e; k = i; }
      }
      near[b] = k;
    }
    index[p] = k;
  }
  return { palette, index };
}

/* the GIF's LZW: codes of growing width (min + 1 bits up to 12), packed least significant bit first, a clear code
   when the table is full */
export function gifLzw(index, min) {
  const clear = 1 << min, eoi = clear + 1, out = [];
  let acc = 0, nbits = 0, width = min + 1, next = eoi + 1;
  const put = code => { acc |= code << nbits; nbits += width; while (nbits >= 8) { out.push(acc & 255); acc >>>= 8; nbits -= 8; } };
  // the table: (prefix code, next index) → code, the slots of earlier tables told apart by a generation
  const codes = new Int16Array(4096 * 256), gen = new Uint16Array(4096 * 256);
  let g = 1;
  put(clear);
  if (!index.length) { put(eoi); if (nbits) out.push(acc & 255); return Uint8Array.from(out); }
  let prefix = index[0];
  for (let i = 1; i < index.length; i++) {
    const k = index[i], slot = (prefix << 8) | k;
    if (gen[slot] === g) { prefix = codes[slot]; continue; }
    put(prefix);
    if (next < 4096) {
      codes[slot] = next; gen[slot] = g;
      if (next === (1 << width) && width < 12) width++;
      next++;
    } else {
      put(clear); width = min + 1; next = eoi + 1;
      if (++g === 65536) { gen.fill(0); g = 1; }
    }
    prefix = k;
  }
  put(prefix);
  put(eoi);
  if (nbits) out.push(acc & 255);
  return Uint8Array.from(out);
}
