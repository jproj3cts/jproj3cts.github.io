/* ==========================================================================
   A WebM or MP4 file written round frames already encoded (by the browser's VideoEncoder), with no library: one track
   of video, each frame at the time it is given and shown until the next, however long it took to make. Two containers:
     WebM   (Matroska, RFC 9559, and WebM's own rules) round VP8 or VP9: the header, what the file holds, an index of
            its clusters (so it can be sought in), then the clusters, one from each key frame;
     MP4    (ISO 14496-12, -14 and -15) round H.264: ftyp, moov with its sample tables, then the frames (mdat), so it
            plays as it arrives.
   videoFrames counts the frames in a file of either, made here or by the browser's own recorder, by reading it. Pure: no
   page, so the tests read the files back.
     writeWebm({ codec, w, h, frames, seconds, colour })  or  writeMp4({ w, h, frames, seconds, colour, config })
       frames   { data: Uint8Array, key: is it a key frame, t: when it is shown (s) }, in order, the first a key frame
       seconds  how long the whole clip lasts
       colour   the encoder's colour space (VideoColorSpace), or null
       config   H.264's decoder configuration record (the encoder's `description`)
   Each returns the file as a list of Uint8Arrays, for a Blob.
   ========================================================================== */

/* the colour space's names as both containers number them (ITU-T H.273) */
const VF_PRIMARIES = { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9, smpte432: 12 };
const VF_TRANSFER = { bt709: 1, smpte170m: 6, linear: 8, 'iec61966-2-1': 13, pq: 16, hlg: 18 };
const VF_MATRIX = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6, 'bt2020-ncl': 9 };
const vfColour = c => (c ? { p: VF_PRIMARIES[c.primaries] ?? 2, t: VF_TRANSFER[c.transfer] ?? 2, m: VF_MATRIX[c.matrix] ?? 2, full: !!c.fullRange } : null);   // 2: not said

/* n as so many bytes, the highest first */
function vfInt(n, bytes) { const b = new Uint8Array(bytes); for (let i = bytes - 1; i >= 0; i--) { b[i] = n % 256; n = Math.floor(n / 256); } return b; }
const vfText = s => Uint8Array.from(s, c => c.charCodeAt(0));
const vfLength = parts => parts.reduce((n, p) => n + p.length, 0);
function vfCheck(o) {
  if (!o.frames || !o.frames.length) throw new Error('a clip needs a frame');
  if (!o.frames[0].key) throw new Error('a clip starts with a key frame');
}

/* ---------- WebM ---------- */
const vfId = id => vfInt(id, id > 0xffffff ? 4 : id > 0xffff ? 3 : id > 0xff ? 2 : 1);
/* an element: its name, its length (always as 8 bytes, so where things stand is known before they are written), its parts */
function vfEl(id, ...parts) {
  const body = parts.flat(), size = vfInt(vfLength(body), 8);
  size[0] = 1;
  return [vfId(id), size, ...body];
}
const vfUint = (id, n) => { let k = 1; while (k < 8 && n >= 256 ** k) k++; return vfEl(id, vfInt(n, k)); };
const vfPlace = (id, n) => vfEl(id, vfInt(n, 8));                       // a position: the same length whatever it is
const vfFloat = (id, x) => { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, x); return vfEl(id, b); };
const vfStr = (id, s) => vfEl(id, vfText(s));

export function writeWebm(o) {
  vfCheck(o);
  const ms = o.frames.map(f => Math.round(f.t * 1000)), end = Math.max(ms[ms.length - 1] + 1, Math.round(o.seconds * 1000)), c = vfColour(o.colour);
  const info = vfEl(0x1549a966, vfUint(0x2ad7b1, 1e6), vfFloat(0x4489, end), vfStr(0x4d80, 'JEKray'), vfStr(0x5741, 'JEKray'));                 // times in ms
  const video = [vfUint(0xb0, o.w), vfUint(0xba, o.h)];
  if (c) video.push(vfEl(0x55b0, vfUint(0x55b1, c.m), vfUint(0x55b9, c.full ? 2 : 1), vfUint(0x55ba, c.t), vfUint(0x55bb, c.p)));
  const tracks = vfEl(0x1654ae6b, vfEl(0xae, vfUint(0xd7, 1), vfUint(0x73c5, 1), vfUint(0x9c, 0), vfUint(0x83, 1), vfStr(0x86, o.codec === 'vp8' ? 'V_VP8' : 'V_VP9'), vfEl(0xe0, ...video)));
  // the clusters: a new one at each key frame, and before a block's time in it (16 bits, signed) could run out
  const clusters = [];
  let at = 0, inIt = null;
  const put = () => { if (inIt) clusters.push({ t: at, key: inIt.key, parts: vfEl(0x1f43b675, vfUint(0xe7, at), ...inIt.blocks) }); };
  o.frames.forEach((f, i) => {
    if (!inIt || f.key || ms[i] - at > 30000) { put(); at = ms[i]; inIt = { key: f.key, blocks: [] }; }
    const last = i === o.frames.length - 1, head = Uint8Array.of(0x81, (ms[i] - at) >> 8, (ms[i] - at) & 255, f.key && !last ? 0x80 : 0);
    // (the last frame says how long it lasts, as no other follows it)
    inIt.blocks.push(last ? vfEl(0xa0, vfEl(0xa1, head, f.data), vfUint(0x9b, end - ms[i]), ...(f.key ? [] : [vfEl(0xfb, vfInt(2 ** 32 + ms[i - 1] - ms[i], 4))])) : vfEl(0xa3, head, f.data));
  });
  put();
  const indexed = clusters.filter(k => k.key), cues = pos => vfEl(0x1c53bb6b, ...indexed.map(k => vfEl(0xbb, vfUint(0xb3, k.t), vfEl(0xb7, vfUint(0xf7, 1), vfPlace(0xf1, pos ? pos.get(k) : 0)))));
  const seek = (a, b, d) => vfEl(0x114d9b74, ...[[0x1549a966, a], [0x1654ae6b, b], [0x1c53bb6b, d]].map(([id, p]) => vfEl(0x4dbb, vfEl(0x53ab, vfId(id)), vfPlace(0x53ac, p))));
  const s0 = vfLength(seek(0, 0, 0)), s1 = s0 + vfLength(info), s2 = s1 + vfLength(tracks), pos = new Map();
  let p = s2 + vfLength(cues(null));
  for (const k of clusters) { pos.set(k, p); p += vfLength(k.parts); }
  return [
    ...vfEl(0x1a45dfa3, vfUint(0x4286, 1), vfUint(0x42f7, 1), vfUint(0x42f2, 4), vfUint(0x42f3, 8), vfStr(0x4282, 'webm'), vfUint(0x4287, 4), vfUint(0x4285, 2)),
    ...vfEl(0x18538067, seek(s0, s1, s2), info, tracks, cues(pos), ...clusters.map(k => k.parts)),
  ];
}

/* ---------- MP4 ---------- */
const vfBox = (type, ...parts) => { const body = parts.flat(); return [vfInt(8 + vfLength(body), 4), vfText(type), ...body]; };
const vfFull = (type, flags, ...parts) => vfBox(type, vfInt(flags, 4), ...parts);          // (version 0)
const vf16 = (...n) => { const b = new Uint8Array(2 * n.length); n.forEach((v, i) => { b[2 * i] = v >> 8; b[2 * i + 1] = v & 255; }); return b; };
const vf32 = (...n) => { const b = new Uint8Array(4 * n.length), d = new DataView(b.buffer); n.forEach((v, i) => d.setUint32(4 * i, v)); return b; };
export const MP4_TICKS = 90000;                                         // a second: every usual frame rate is a whole number of them

export function writeMp4(o) {
  vfCheck(o);
  if (!o.config) throw new Error('H.264 needs its decoder configuration');
  const n = o.frames.length, T = o.frames.map(f => Math.round(f.t * MP4_TICKS)), end = Math.max(T[n - 1] + 1, Math.round(o.seconds * MP4_TICKS)), c = vfColour(o.colour);
  const unity = vf32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
  // how long each frame is shown, in runs of the same length
  const runs = [];
  for (let i = 0; i < n; i++) { const d = (i + 1 < n ? T[i + 1] : end) - T[i], r = runs[runs.length - 1]; if (r && r[1] === d) r[0]++; else runs.push([1, d]); }
  const keys = o.frames.flatMap((f, i) => (f.key ? [i + 1] : []));
  const entry = vfBox('avc1', new Uint8Array(6), vf16(1), new Uint8Array(16), vf16(o.w, o.h), vf32(0x480000, 0x480000, 0), vf16(1), new Uint8Array(32), vf16(24, 0xffff),
    vfBox('avcC', new Uint8Array(o.config)), ...(c ? [vfBox('colr', vfText('nclx'), vf16(c.p, c.t, c.m), Uint8Array.of(c.full ? 128 : 0))] : []));
  const moov = first => vfBox('moov',
    vfFull('mvhd', 0, vf32(0, 0, MP4_TICKS, end, 0x10000), vf16(0x100, 0), vf32(0, 0), unity, new Uint8Array(24), vf32(2)),
    vfBox('trak',
      vfFull('tkhd', 3, vf32(0, 0, 1, 0, end, 0, 0), vf16(0, 0, 0, 0), unity, vf32(o.w * 65536, o.h * 65536)),
      vfBox('mdia',
        vfFull('mdhd', 0, vf32(0, 0, MP4_TICKS, end), vf16(0x55c4, 0)),                    // (the language: not said)
        vfFull('hdlr', 0, vf32(0), vfText('vide'), new Uint8Array(12), vfText('JEKray\0')),
        vfBox('minf', vfFull('vmhd', 1, new Uint8Array(8)), vfBox('dinf', vfFull('dref', 0, vf32(1), vfFull('url ', 1))),
          vfBox('stbl',
            vfFull('stsd', 0, vf32(1), entry),
            vfFull('stts', 0, vf32(runs.length, ...runs.flat())),
            vfFull('stss', 0, vf32(keys.length, ...keys)),
            vfFull('stsc', 0, vf32(1, 1, n, 1)),
            vfFull('stsz', 0, vf32(0, n, ...o.frames.map(f => f.data.length))),
            vfFull('stco', 0, vf32(1, first)))))));
  const ftyp = vfBox('ftyp', vfText('isom'), vf32(0x200), vfText('isomiso2avc1mp41')), data = o.frames.map(f => f.data);
  return [...ftyp, ...moov(vfLength(ftyp) + vfLength(moov(0)) + 8), vfInt(8 + vfLength(data), 4), vfText('mdat'), ...data];
}

/* ---------- how many frames a file holds, by reading it: of WebM its blocks, of MP4 its sample tables (a recorder's file
   may come in fragments, each with its own). A file cut short counts what is there. ---------- */
const VF_INSIDE_WEBM = new Set([0x18538067, 0x1f43b675, 0xa0]), VF_INSIDE_MP4 = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'moof', 'traf']);
export function videoFrames(b) {
  let p = 0, n = 0;
  const num = k => { let v = 0; for (let i = 0; i < k; i++) v = v * 256 + (b[p + i] || 0); return v; };
  if (b.length > 4 && num(4) === 0x1a45dfa3) {
    while (p < b.length) {
      let k = 1; while (k < 5 && !(b[p] & (0x80 >> (k - 1)))) k++;
      if (k > 4) break;
      const id = num(k); p += k;
      let s = 1; while (s < 9 && !(b[p] & (0x80 >> (s - 1)))) s++;
      if (s > 8) break;
      let size = b[p] & (0x7f >> (s - 1)); for (let i = 1; i < s; i++) size = size * 256 + (b[p + i] || 0);     // (its first bits, how long it is, taken off before it is too big for a number)
      p += s;
      if (id === 0xa3 || id === 0xa1) { if (size > 4 && p + size <= b.length) n++; }
      if (!VF_INSIDE_WEBM.has(id)) p += size;                             // (one of unknown length is gone into: only these have it)
    }
    return n;
  }
  while (p + 8 <= b.length) {
    const at = p; let size = num(4), head = 8;
    const type = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]);
    if (size === 1) { p += 8; size = num(8); head = 16; } else if (!size) size = b.length - at;
    if (size < head) break;
    p = at + head;
    if (type === 'stsz') { p += 8; n += num(4); } else if (type === 'trun') { p += 4; n += num(4); }
    p = VF_INSIDE_MP4.has(type) ? at + head : at + size;
  }
  return n;
}

/* ---------- what to ask the encoder for ---------- */
/* H.264's levels, each the most 16-pixel blocks in a frame and a second; VP9's, the most pixels in the same */
const AVC_LEVELS = [[0x1e, 1620, 40500], [0x1f, 3600, 108000], [0x20, 5120, 216000], [0x28, 8192, 245760], [0x2a, 8704, 522240], [0x32, 22080, 589824], [0x33, 36864, 983040], [0x34, 36864, 2073600], [0x3c, 139264, 4177920], [0x3e, 139264, 16711680]];
const VP9_LEVELS = [[10, 36864, 829440], [11, 73728, 2764800], [20, 122880, 4608000], [21, 245760, 9216000], [30, 552960, 20736000], [31, 983040, 36864000], [40, 2228224, 83558400], [41, 2228224, 160432128], [50, 8912896, 311951360], [51, 8912896, 588251136], [60, 35651584, 1176502272], [61, 35651584, 2353004544]];
/* the codecs for a format at a size and frame rate, best first, each { codec: the encoder's name for it, kind }: at
   the lowest level that holds it, H.264 in its baseline profile first (its frames come in the order they are shown) */
export function videoCodecs(fmt, w, h, fps) {
  const level = (L, a) => (L.find(l => a <= l[1] && a * fps <= l[2]) || [null])[0];
  if (fmt === 'webm') { const l = level(VP9_LEVELS, w * h); return [...(l ? [{ codec: 'vp09.00.' + l + '.08', kind: 'vp9' }] : []), { codec: 'vp8', kind: 'vp8' }]; }
  const l = level(AVC_LEVELS, Math.ceil(w / 16) * Math.ceil(h / 16));
  return l ? [{ codec: 'avc1.42e0' + l.toString(16), kind: 'avc' }, { codec: 'avc1.4d00' + l.toString(16), kind: 'avc' }] : [];
}
