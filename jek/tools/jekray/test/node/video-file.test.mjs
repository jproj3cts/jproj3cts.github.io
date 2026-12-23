/* The WebM and MP4 writers (core/video-file.js): six frames of 64 × 48 that Chromium's VideoEncoder made of a bar moving
   across (video-frames.fixture.json: VP8, VP9 and H.264, key frames the first and the fifth), put in a file at uneven
   times and read back by a reader written here from each format, and by ffprobe, which decodes them, where it is installed. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MP4_TICKS, videoCodecs, videoFrames, writeMp4, writeWebm } from '../../src/core/video-file.js';

const bytes = s => new Uint8Array(Buffer.from(s, 'base64')), FIX = JSON.parse(readFileSync(new URL('./video-frames.fixture.json', import.meta.url), 'utf8'));
const TIMES = [0, 0.1, 0.2, 0.45, 40, 40.1], SECONDS = 41;                   // (the third to the fourth and the fifth a long wait: a frame that was slow to come)
const clip = (kind, over) => ({ codec: kind, w: 64, h: 48, seconds: SECONDS, colour: FIX[kind].colour, config: FIX[kind].config && bytes(FIX[kind].config), frames: FIX[kind].frames.map((f, i) => ({ data: bytes(f.data), key: f.key, t: TIMES[i] })), ...over });
const file = parts => new Uint8Array(Buffer.concat(parts));

/* WebM: every element, as a tree */
const MASTER = new Set([0x1a45dfa3, 0x18538067, 0x114d9b74, 0x4dbb, 0x1549a966, 0x1654ae6b, 0xae, 0xe0, 0x55b0, 0x1c53bb6b, 0xbb, 0xb7, 0x1f43b675, 0xa0]);
function ebml(b, p = 0, end = b.length) {
  const out = [];
  while (p < end) {
    const at = p, k = Math.clz32(b[p]) - 23, id = b.subarray(p, p + k).reduce((v, x) => v * 256 + x, 0); p += k;
    const s = Math.clz32(b[p]) - 23; let size = b[p] & (0xff >> s); for (let i = 1; i < s; i++) size = size * 256 + b[p + i]; p += s;
    assert.ok(p + size <= end, 'element ' + id.toString(16) + ' inside its parent');
    out.push({ id, at, body: p, data: b.subarray(p, p + size), kids: MASTER.has(id) ? ebml(b, p, p + size) : null });
    p += size;
  }
  return out;
}
const kid = (e, ...ids) => ids.reduce((x, id) => (Array.isArray(x) ? x : x.kids).find(k => k.id === id), e), num = e => e.data.reduce((v, x) => v * 256 + x, 0);

for (const kind of ['vp8', 'vp9']) test('WebM round ' + kind + ': each frame whole and at its time, the index and the seek head point where they say', () => {
  const o = clip(kind), b = file(writeWebm(o)), top = ebml(b), seg = top[1];
  assert.equal(top.length, 2); assert.equal(Buffer.from(kid(top, 0x1a45dfa3, 0x4282).data).toString(), 'webm');
  assert.equal(Buffer.from(kid(seg, 0x1654ae6b, 0xae, 0x86).data).toString(), kind === 'vp8' ? 'V_VP8' : 'V_VP9');
  assert.deepEqual([num(kid(seg, 0x1654ae6b, 0xae, 0xe0, 0xb0)), num(kid(seg, 0x1654ae6b, 0xae, 0xe0, 0xba))], [64, 48]);
  const d = kid(seg, 0x1549a966, 0x4489).data; assert.equal(new DataView(d.buffer, d.byteOffset).getFloat64(0), SECONDS * 1000);
  const got = seg.kids.filter(k => k.id === 0x1f43b675).flatMap(c => c.kids.filter(k => k.id === 0xa3 || k.id === 0xa0).map(k => {
    const q = (k.id === 0xa0 ? kid(k, 0xa1) : k).data;
    return { t: num(kid(c, 0xe7)) + ((q[1] << 8 | q[2]) << 16 >> 16), data: q.subarray(4), key: k.id === 0xa0 ? !kid(k, 0xfb) : !!(q[3] & 0x80), lasts: k.id === 0xa0 ? num(kid(k, 0x9b)) : null };
  }));
  assert.deepEqual(got.map(g => g.t), TIMES.map(t => t * 1000)); assert.deepEqual(got.map(g => g.key), o.frames.map(f => f.key));
  got.forEach((g, i) => assert.deepEqual(Buffer.from(g.data), Buffer.from(o.frames[i].data)));
  assert.equal(got[5].lasts, 900, 'the last frame is shown to the end');
  for (const s of kid(seg, 0x114d9b74).kids) assert.ok(seg.kids.some(k => k.at - seg.body === num(kid(s, 0x53ac)) && k.id === num(kid(s, 0x53ab))), 'the seek head');
  for (const c of kid(seg, 0x1c53bb6b).kids) { const at = num(kid(c, 0xb7, 0xf1)), k = seg.kids.find(x => x.at - seg.body === at); assert.ok(k && k.id === 0x1f43b675 && num(kid(k, 0xe7)) === num(kid(c, 0xb3)), 'the index'); }
  assert.equal(videoFrames(b), 6); assert.equal(videoFrames(b.subarray(0, 110)), 0, 'a header alone holds none');
});

test('MP4 round H.264: the sample tables give each frame its time, its length and its bytes', () => {
  const o = clip('avc'), b = file(writeMp4(o)), D = new DataView(b.buffer, b.byteOffset), IN = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl']), at = {};
  const walk = (p, end) => { while (p < end) { const n = D.getUint32(p), t = Buffer.from(b.subarray(p + 4, p + 8)).toString(); assert.ok(n >= 8 && p + n <= end, t + ' inside its parent'); at[t] = p + 8; if (IN.has(t)) walk(p + 8, p + n); p += n; } };
  walk(0, b.length);
  const u = (t, i) => D.getUint32(at[t] + 4 * i);
  const times = []; let t = 0; for (let r = 0; r < u('stts', 1); r++) for (let i = 0; i < u('stts', 2 + 2 * r); i++) { times.push(t / MP4_TICKS); t += u('stts', 3 + 2 * r); }
  assert.deepEqual(times, TIMES); assert.equal(t / MP4_TICKS, SECONDS);
  assert.deepEqual([u('stss', 1), u('stss', 2), u('stss', 3)], [2, 1, 5]);
  let p = u('stco', 2); assert.equal(p, at.mdat); assert.equal(u('stsz', 2), 6);
  o.frames.forEach((f, i) => { const n = u('stsz', 3 + i); assert.deepEqual(Buffer.from(b.subarray(p, p + n)), Buffer.from(f.data)); p += n; });
  assert.equal(p, b.length);
  assert.equal(videoFrames(b), 6); assert.equal(videoFrames(new Uint8Array(0)), 0);
});

const ff = spawnSync('ffprobe', ['-version']).status === 0;
test('ffprobe decodes every frame of each, at its time and in the picture drawn', { skip: ff ? false : 'ffprobe is not installed' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'jek-video-'));
  try {
    for (const [kind, name, write] of [['vp8', 'a.webm', writeWebm], ['vp9', 'b.webm', writeWebm], ['avc', 'c.mp4', writeMp4]]) {
      const f = join(dir, name); writeFileSync(f, file(write(clip(kind))));
      const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'frame=pts_time,width,height,pict_type:format=duration', '-of', 'json', f], { encoding: 'utf8' }), J = JSON.parse(r.stdout);
      assert.equal(r.stderr, '', kind + ': nothing to complain of');
      assert.deepEqual(J.frames.map(x => +(+x.pts_time).toFixed(3)), TIMES, kind); assert.ok(J.frames.every(x => x.width === 64 && x.height === 48));
      assert.deepEqual(J.frames.map(x => x.pict_type === 'I'), FIX[kind].frames.map(x => x.key)); assert.equal(+J.format.duration, SECONDS);
      const g = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-f', 'rawvideo', '-pix_fmt', 'gray', '-fps_mode', 'passthrough', '-'], { maxBuffer: 1e7 });
      if (g.status === 0) for (let i = 0; i < 6; i++) { const row = g.stdout.subarray(i * 3072 + 24 * 64, i * 3072 + 25 * 64); assert.ok(row[i * 10 + 5] < 60 && row[(i * 10 + 35) % 64] > 200, kind + ' frame ' + i + ': the bar where it was drawn'); }
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the encoder is asked for a level that holds the size and frame rate', () => {
  assert.equal(videoCodecs('mp4', 640, 516, 12)[0].codec, 'avc1.42e01e');
  assert.equal(videoCodecs('mp4', 1920, 1080, 30)[0].codec, 'avc1.42e028');
  assert.equal(videoCodecs('webm', 960, 540, 24)[0].codec, 'vp09.00.30.08');
  assert.deepEqual(videoCodecs('mp4', 20000, 20000, 60), []);
});
