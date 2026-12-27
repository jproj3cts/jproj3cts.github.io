/* The 2D field's steps as WebGPU compute shaders (WGSL), for field-gpu.js. A field on the card is two buffers of
   [re, im] a sample in 32 bits, its s and p components apart; sums come back sixty-four to one. The surface step is
   the compiled kernel's loop (wasm/src/lib.rs surface_loop) for a face with a ray of its own. */
// ---- the step along the beam, a pass at a time: src to dst, along rows (axis 0) or columns (axis 1) ----
export const WGSL_LINE = `
struct U { n: u32, mode: u32, len: u32, axis: u32, sign: f32, c: f32, s: f32, bits: u32, toff: u32, flag: u32, p0: u32, p1: u32 }
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> src: array<vec2f>;
@group(0) @binding(2) var<storage, read_write> dst: array<vec2f>;
@group(0) @binding(3) var<storage, read> tabs: array<vec2f>;
fn cmul(a: vec2f, b: vec2f) -> vec2f { return vec2f(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
@compute @workgroup_size(16, 16) fn main(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= u.n || g.y >= u.n) { return; }
  let o = g.y * u.n + g.x;
  var i = g.x; var stride = 1u;
  if (u.axis == 1u) { i = g.y; stride = u.n; }
  let base = o - i * stride;
  if (u.mode == 0u) {            // into bit-reversed order, the odd samples turned over first (the centred transform)
    let r = reverseBits(i) >> (32u - u.bits);
    var v = src[base + r * stride]; if ((r & 1u) == 1u) { v = -v; }
    dst[o] = v; return;
  }
  if (u.mode == 2u) { dst[o] = cmul(src[o], tabs[u.toff + i]); return; }             // a plan's phase by sample
  if (u.mode == 3u) { dst[o] = src[base + ((u.n - i) % u.n) * stride]; return; }      // a plan's reversal
  if (u.mode == 5u) { dst[o] = cmul(src[o], vec2f(u.c, u.s)); return; }               // the step's own phase
  let h = u.len / 2u; let pos = i % u.len; let b = base + (i - pos) * stride;        // a butterfly stage
  let q = pos % h;
  let w = tabs[q * (u.n / u.len)];
  let t = cmul(src[b + (q + h) * stride], vec2f(w.x, u.sign * w.y));
  let a = src[b + q * stride];
  var v = a - t; if (pos < h) { v = a + t; }
  if (u.flag == 1u && (i & 1u) == 1u) { v = -v; }                                     // (the last stage: odd samples back)
  dst[o] = v;
}`;

// ---- a leg's slices: each cut's weights down the rows, every cut of the leg in one pass ----
export const WGSL_CUTS = `
struct U { n: u32, t: u32, ooff: u32, pad: u32 }
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> src: array<vec2f>;
@group(0) @binding(2) var<storage, read> h: array<vec2f>;
@group(0) @binding(3) var<storage, read_write> dst: array<vec2f>;
@compute @workgroup_size(64, 1) fn main(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= u.n || g.y >= u.t) { return; }
  var a = vec2f(0.0);
  for (var j = 0u; j < u.n; j++) { let f = src[j * u.n + g.x]; let w = h[g.y * u.n + j]; a += vec2f(w.x * f.x - w.y * f.y, w.x * f.y + w.y * f.x); }
  dst[u.ooff + g.y * u.n + g.x] = a;
}`;

// ---- power and moments: each sample's eight numbers, then added up sixty-four at a time ----
export const WGSL_STATS = `
struct U { n: u32, two: u32, dx: f32, dy: f32 }
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> fs: array<vec2f>;
@group(0) @binding(2) var<storage, read> fp: array<vec2f>;
@group(0) @binding(3) var<storage, read_write> sums: array<vec4f>;
@compute @workgroup_size(16, 16) fn main(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= u.n || g.y >= u.n) { return; }
  let o = g.y * u.n + g.x; let a = fs[o]; var b = vec2f(0.0); if (u.two == 1u) { b = fp[o]; }
  let s = dot(a, a); let I = s + dot(b, b);
  let x = (f32(g.x) - f32(u.n / 2u)) * u.dx; let y = (f32(g.y) - f32(u.n / 2u)) * u.dy;
  sums[2u * o] = vec4f(I, I * x, I * y, I * x * x); sums[2u * o + 1u] = vec4f(I * y * y, s, 0.0, I);
}`;
export const WGSL_REDUCE = `
struct U { count: u32, pad0: u32, pad1: u32, pad2: u32 }
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> src: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> dst: array<vec4f>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) {
  let first = g.x * 64u; if (first >= u.count) { return; }
  var a = vec4f(0.0); var b = vec4f(0.0); var m = 0.0;
  for (var k = first; k < min(first + 64u, u.count); k++) { let p = src[2u * k]; let q = src[2u * k + 1u]; a += p; b += vec4f(q.x, q.y, q.z, 0.0); m = max(m, q.w); }
  dst[2u * g.x] = a; dst[2u * g.x + 1u] = vec4f(b.x, b.y, b.z, m);
}`;

// ---- the surface step, a sample an invocation: surface_loop of the compiled kernel for a face with a ray of its
// own (flat, a sphere, a conic, an asphere, a cylinder; a mirror, glass, a grating), no mask, stop or outline.
// The numbers are the kernel's P with the origin moved to the beam's own point on the face (h), so that 32 bits
// are spent on the millimetres across the beam and not on where the part stands on the bench; the phases that are a
// small difference of two large ones are written as the difference.
export const WGSL_SURFACE = `
@group(0) @binding(0) var<storage, read> P: array<f32>;
@group(0) @binding(1) var<storage, read> inS: array<vec2f>;
@group(0) @binding(2) var<storage, read> inP: array<vec2f>;
@group(0) @binding(3) var<storage, read_write> outS: array<vec2f>;
@group(0) @binding(4) var<storage, read_write> outP: array<vec2f>;
@group(0) @binding(5) var<storage, read_write> emq: array<vec4f>;
@group(0) @binding(6) var<storage, read_write> sums: array<vec4f>;
@group(0) @binding(7) var<storage, read> tab: array<f32>;
const PI = 3.14159265358979;
fn g(k: u32) -> f32 { return P[k]; }
fn rawSag(s: u32, y: f32) -> f32 {
  let c = P[s]; let k = P[s + 1u]; let a2 = P[s + 2u]; let r2 = y * y; var v = 0.0;
  if (c != 0.0) { v = c * r2 / (1.0 + sqrt(max(0.0, 1.0 - (1.0 + k) * c * c * r2))); }
  v += a2 * r2;
  let na = u32(P[s + 3u]); var p = r2 * r2;
  for (var j = 0u; j < na; j++) { v += P[s + 4u + j] * p; p *= r2; }
  if (P[s + 14u] != 0.0) { let r = sqrt(r2); var q = r; let no = u32(P[s + 15u]); for (var j = 0u; j < no; j++) { v += P[s + 16u + j] * q; q *= r; } }
  return v;
}
fn rawDsag(s: u32, y: f32) -> f32 {
  let c = P[s]; let k = P[s + 1u]; let a2 = P[s + 2u]; let y2 = y * y; var v = 0.0;
  if (c != 0.0) { v = c * y / sqrt(max(1e-12, 1.0 - (1.0 + k) * c * c * y2)); }
  v += 2.0 * a2 * y;
  let na = u32(P[s + 3u]); var p = y2 * y;
  for (var j = 0u; j < na; j++) { v += (4.0 + 2.0 * f32(j)) * P[s + 4u + j] * p; p *= y2; }
  if (P[s + 14u] != 0.0) { let r = abs(y); let sg = sign(y); var q = 1.0; let no = u32(P[s + 15u]); for (var j = 0u; j < no; j++) { v += (f32(j) + 1.0) * P[s + 16u + j] * q * sg; q *= r; } }
  return v;
}
// the sag and its slopes at (u, lz)
fn sagAt(u: f32, lz: f32) -> vec3f {
  let flat = g(86u) != 0.0; let cyl = u32(g(87u));
  if (cyl == 2u) { return vec3f(rawSag(146u, lz), 0.0, rawDsag(146u, lz)); }
  if (flat) { return vec3f(0.0); }
  if (cyl == 1u) { return vec3f(rawSag(120u, u) - g(41u), rawDsag(120u, u), 0.0); }
  let rho = sqrt(u * u + lz * lz); let sp = rawDsag(120u, rho);
  if (rho > 0.0) { return vec3f(rawSag(120u, rho) - g(41u), sp * u / rho, sp * lz / rho); }
  return vec3f(rawSag(120u, rho) - g(41u), 0.0, 0.0);
}
fn edgeStep(t: f32) -> f32 {
  let ntab = u32(g(192u));
  if (t <= -16.0) { return 0.0; } if (t >= 16.0) { return 1.0; }
  let f = (t + 16.0) * 128.0; let i = min(floor(f), f32(ntab - 2u)); let q = f - i; let k = u32(i);
  return tab[k] + q * (tab[k + 1u] - tab[k]);
}
// The cosine and sine of an angle given in turns. A card's own cos and sin are only promised to about three figures
// (WGSL asks no more of them), and a software card's are no better than four; these are good to the last bit or two
// of 32: the angle brought within an eighth of a turn of a quarter turn, a short series there, and the quarter put back.
fn cosSin(turns: f32) -> vec2f {
  let t = turns - round(turns); let q = round(4.0 * t); let x = (t - 0.25 * q) * (2.0 * PI); let x2 = x * x;
  let s = x * (1.0 + x2 * (-1.0 / 6.0 + x2 * (1.0 / 120.0 + x2 * (-1.0 / 5040.0 + x2 * (1.0 / 362880.0)))));
  let c = 1.0 + x2 * (-0.5 + x2 * (1.0 / 24.0 + x2 * (-1.0 / 720.0 + x2 * (1.0 / 40320.0 + x2 * (-1.0 / 3628800.0)))));
  let k = i32(q);
  if (k == 0) { return vec2f(c, s); } if (k == 1) { return vec2f(-s, c); } if (k == -1) { return vec2f(s, -c); }
  return vec2f(-c, -s);
}
fn edgeRipple(t: f32) -> f32 {
  if (t <= -16.0 || t >= 16.0) { return 0.0; }
  let c = cosSin(t / 64.0).x; let c2 = c * c; return c2 * c2 * cosSin(0.375 * t).x;
}
// a curved wavefront's phase less its paraboloid's: the small difference itself
fn phiD(k: f32, irx: f32, iry: f32, x: f32, y: f32) -> f32 {
  if (irx * iry >= 0.0) {
    let s = x * x * irx + y * y * iry; let irm = 0.5 * (irx + iry); let a = 1.0 + irm * s;
    if (a <= 0.0) { return -0.5 * k * s; }
    let q = 1.0 + sqrt(a); return k * s * irm * s / (2.0 * q * q);
  }
  let ax = irx * irx * x * x; let qx = 1.0 + sqrt(1.0 + ax); let ay = iry * iry * y * y; let qy = 1.0 + sqrt(1.0 + ay);
  return k * irx * x * x * ax / (2.0 * qx * qx) + k * iry * y * y * ay / (2.0 * qy * qy);
}
fn orv(a: f32, b: f32) -> f32 { if (a != 0.0) { return a; } return b; }
fn cm(a: vec2f, b: vec2f) -> vec2f { return vec2f(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
@compute @workgroup_size(16, 16) fn main(@builtin(global_invocation_id) gid: vec3u) {
  let n = u32(g(193u));
  if (gid.x >= n || gid.y >= n) { return; }
  let o = gid.y * n + gid.x;
  outS[o] = vec2f(0.0); outP[o] = vec2f(0.0); emq[o] = vec4f(1.0, 0.0, 0.0, 0.0); sums[2u * o] = vec4f(0.0); sums[2u * o + 1u] = vec4f(0.0);
  let nh = f32(n / 2u); let nf = f32(n);
  let fdx = g(0u); let fdy = g(1u); let axd = g(2u); let ayd = g(3u); let axM = g(4u); let ayM = g(5u);
  var x = (f32(gid.x) - nh) * axd / axM; var y = (f32(gid.y) - nh) * ayd / ayM;
  if (g(92u) != 0.0) { let xo = (f32(gid.x) - nh) * axd; let yo = (f32(gid.y) - nh) * ayd; x = g(93u) * xo + g(94u) * yo; y = g(95u) * xo + g(96u) * yo; }
  // the field in at (x, y), and its slopes: sixteen neighbours
  let fx = x / fdx + nh; let fy = y / fdy + nh; let ixf = floor(fx); let iyf = floor(fy);
  if (ixf < 1.0 || iyf < 1.0 || ixf > nf - 3.0 || iyf > nf - 3.0) { return; }
  let tx = fx - ixf; let ty = fy - iyf;
  let wx = vec4f(((-tx + 2.0) * tx - 1.0) * tx / 2.0, (((3.0 * tx - 5.0) * tx) * tx + 2.0) / 2.0, ((-3.0 * tx + 4.0) * tx + 1.0) * tx / 2.0, ((tx - 1.0) * tx * tx) / 2.0);
  let wy = vec4f(((-ty + 2.0) * ty - 1.0) * ty / 2.0, (((3.0 * ty - 5.0) * ty) * ty + 2.0) / 2.0, ((-3.0 * ty + 4.0) * ty + 1.0) * ty / 2.0, ((ty - 1.0) * ty * ty) / 2.0);
  let ux = vec4f(((-3.0 * tx + 4.0) * tx - 1.0) / 2.0, (9.0 * tx - 10.0) * tx / 2.0, ((-9.0 * tx + 8.0) * tx + 1.0) / 2.0, (3.0 * tx - 2.0) * tx / 2.0);
  let vy = vec4f(((-3.0 * ty + 4.0) * ty - 1.0) / 2.0, (9.0 * ty - 10.0) * ty / 2.0, ((-9.0 * ty + 8.0) * ty + 1.0) / 2.0, (3.0 * ty - 2.0) * ty / 2.0);
  var us = vec2f(0.0); var up = vec2f(0.0); var dxs = vec2f(0.0); var dxp = vec2f(0.0); var dys = vec2f(0.0); var dyp = vec2f(0.0);
  var at = (u32(iyf) - 1u) * n + u32(ixf) - 1u;
  for (var b = 0u; b < 4u; b++) {
    let s0 = inS[at]; let s1 = inS[at + 1u]; let s2 = inS[at + 2u]; let s3 = inS[at + 3u];
    let p0 = inP[at]; let p1 = inP[at + 1u]; let p2 = inP[at + 2u]; let p3 = inP[at + 3u];
    let rs = wx.x * s0 + wx.y * s1 + wx.z * s2 + wx.w * s3; let rp = wx.x * p0 + wx.y * p1 + wx.z * p2 + wx.w * p3;
    us += wy[b] * rs; up += wy[b] * rp; dys += vy[b] * rs; dyp += vy[b] * rp;
    dxs += wy[b] * (ux.x * s0 + ux.y * s1 + ux.z * s2 + ux.w * s3); dxp += wy[b] * (ux.x * p0 + ux.y * p1 + ux.z * p2 + ux.w * p3);
    at += n;
  }
  dxs /= fdx; dxp /= fdx; dys /= fdy; dyp /= fdy;
  let uu = dot(us, us) + dot(up, up);
  if (uu <= g(6u)) { return; }
  sums[2u * o] = vec4f(uu, 0.0, 0.0, 0.0);
  // the sample's ray to the face and on to the plane out (the origin at h)
  let di = vec3f(g(11u), g(12u), g(13u)); let dO = vec3f(g(14u), g(15u), g(16u));
  let xi = vec3f(g(17u), g(18u), g(19u)); let yi = vec3f(g(20u), g(21u), g(22u));
  let xo = vec3f(g(23u), g(24u), g(25u)); let yo = vec3f(g(26u), g(27u), g(28u));
  let invRx = g(29u); let invRy = g(30u); let fc = g(33u); let fs = g(34u);
  let threeD = g(84u) != 0.0; let bend = u32(g(85u));
  var tx_ = x; var ty_ = y; if (g(119u) != 0.0) { tx_ = y; ty_ = x; }
  var w: vec3f; var d: vec3f;
  if (threeD) { w = tx_ * xi + ty_ * yi; d = di + tx_ * invRx * xi + ty_ * invRy * yi; }
  else { w = vec3f(tx_ * -di.y, tx_ * di.x, ty_); d = vec3f(di.x + tx_ * invRx * -di.y, di.y + tx_ * invRx * di.x, ty_ * invRy); }
  d = normalize(d);
  // (the face's own origin, taken through the turn in 64 bits beforehand: 194, 195)
  let px = w.x * fc + w.y * fs + g(194u); let py = -w.x * fs + w.y * fc + g(195u); var pz = w.z; if (threeD) { pz = w.z - g(36u); }
  let ld = vec3f(d.x * fc + d.y * fs, -d.x * fs + d.y * fc, d.z);
  var t = 0.0; var ok = true;
  for (var it = 0; it < 12; it++) {
    let sg = sagAt(py + t * ld.y + g(40u), pz + t * ld.z);
    let gq = px + t * ld.x - sg.x; let gp = ld.x - (sg.y * ld.y + sg.z * ld.z);
    if (!(abs(gp) > 1e-12)) { ok = false; break; }
    let dt = -gq / gp; t += dt;
    if (abs(dt) < 2e-7 * (1.0 + abs(t))) { break; }
  }
  // (a ray the face is never met by: the sample passed over, as the kernel does)
  if (!(abs(t) < 1e30)) { return; }
  let ly = py + t * ld.y; let lz = pz + t * ld.z;
  let sg = sagAt(ly + g(40u), lz);
  // the ray on from the face, worked out in the bench's own frame from the ray in (not turned into the face's frame
  // and back: a ray that goes straight on then leaves as exactly what came, and its path is exactly the planes')
  var nl = normalize(vec3f(1.0, -sg.y, -sg.z));
  var nw = vec3f(nl.x * fc - nl.y * fs, nl.x * fs + nl.y * fc, nl.z);
  var wn = d;
  if (bend == 3u) {
    let ey = ld.y + g(173u); let kk = 1.0 - ey * ey - ld.z * ld.z; if (kk < 0.0) { ok = false; }
    var sx = 1.0; if (ld.x < 0.0) { sx = -1.0; }
    let e = vec3f(g(174u) * sx * sqrt(max(0.0, kk)), ey, ld.z);
    wn = vec3f(e.x * fc - e.y * fs, e.x * fs + e.y * fc, e.z);
  } else if (bend != 0u) {
    var c = -dot(d, nw); if (c < 0.0) { nw = -nw; nl = -nl; c = -c; }
    if (bend == 1u) { wn = d + 2.0 * c * nw; }
    else { let eta = g(37u) / g(38u); let k = 1.0 - eta * eta * (1.0 - c * c); if (k < 0.0) { ok = false; } wn = eta * d + (eta * c - sqrt(max(0.0, k))) * nw; }
  }
  let pw = w + t * d;
  var r1: f32; var r2: f32; var t2: f32; var den: f32; var wdo: f32; var ddo: f32;
  if (threeD) { den = orv(dot(wn, dO), 1e-30); wdo = tx_ * g(196u) + ty_ * g(197u); ddo = dot(d, dO); t2 = -(wdo + t * ddo) / den; let q = pw + t2 * wn; r1 = dot(q, xo); r2 = dot(q, yo); }
  else { den = orv(wn.x * dO.x + wn.y * dO.y, 1e-30); wdo = tx_ * g(196u); ddo = d.x * dO.x + d.y * dO.y; t2 = -(wdo + t * ddo) / den; r1 = (pw.x + t2 * wn.x) * -dO.y + (pw.y + t2 * wn.y) * dO.x; r2 = pw.z + t2 * wn.z; }
  var r0 = t * (g(37u) - g(38u) * ddo / den) - g(38u) * wdo / den;
  if (g(86u) != 0.0 && u32(g(87u)) != 2u && bend != 3u) {
    // A flat face: the path is a slope across the beam, the small difference of two long legs. The slope for the
    // beam's own ray comes worked out in 64 bits (200, 201); only how this sample's ray differs from that one is
    // worked out here, from the same sums taken for both, so that a plane wave has the 64-bit slope exactly.
    // (the sample's ray less the beam's own: the small tilt itself, never the difference of two unit vectors)
    var dlt = vec3f(tx_ * invRx * -di.y, tx_ * invRx * di.x, ty_ * invRy); var d0 = normalize(vec3f(di.x, di.y, 0.0));
    if (threeD) { dlt = tx_ * invRx * xi + ty_ * invRy * yi; d0 = normalize(di); }
    let l2 = dot(dlt, dlt); let rt = sqrt(1.0 + l2); let dd = dlt / rt - d0 * (l2 / (rt * (1.0 + rt)));
    var n0 = vec3f(fc, fs, 0.0); var c0 = -dot(d0, n0); if (c0 < 0.0) { n0 = -n0; c0 = -c0; }
    var dw = dd;
    if (bend == 1u) { dw = dd - 2.0 * dot(dd, n0) * n0; }
    else if (bend == 2u) { let eta = g(37u) / g(38u); let dc = -dot(dd, n0); let k0_ = max(0.0, 1.0 - eta * eta * (1.0 - c0 * c0)); let k1_ = max(0.0, k0_ + eta * eta * dc * (2.0 * c0 + dc));
      dw = eta * dd + (eta * dc - eta * eta * dc * (2.0 * c0 + dc) / (sqrt(k1_) + sqrt(k0_))) * n0; }
    var dden = dot(dw, dO); var dddo = dot(dd, dO); if (!threeD) { dden = dw.x * dO.x + dw.y * dO.y; dddo = dd.x * dO.x + dd.y * dO.y; }
    let dq = g(37u) * dden - g(38u) * dddo; let dl = g(38u) * (dd.x * fc + dd.y * fs);
    let bxs = g(200u) + g(198u) * dq + g(196u) * dl; let bys = g(201u) + g(199u) * dq + g(197u) * dl;
    r0 = -(tx_ * bxs + ty_ * bys + g(194u) * (g(37u) * den - g(38u) * ddo)) / (ld.x * den);
  }
  if (!(abs(r0) + abs(r1) + abs(r2) < 1e30)) { return; }
  var r17 = 0.0;
  if (g(175u) != 0.0) { r17 = g(176u) * ly; r0 += (r17 - g(39u)) * g(42u); }
  let semi = g(43u);
  let rho = length(vec2f(ly, lz));
  let r3 = semi - rho;
  // the sample's polarisation across the face
  var pm0 = vec2f(g(111u), g(112u)); var pm1 = vec2f(g(113u), g(114u)); var pm2 = vec2f(g(115u), g(116u)); var pm3 = vec2f(g(117u), g(118u));
  let polKind = u32(g(91u));
  if (polKind != 2u) {
    var dd = d; var ee = wn;
    let k1 = g(49u); let ci = vec3f(g(76u), g(77u), g(78u));
    if (uu > 1e-12 * g(7u)) {
      var gx = (us.x * dxs.y - us.y * dxs.x + up.x * dxp.y - up.y * dxp.x) / uu; if (g(60u) != 0.0) { gx += -k1 * x / g(61u); }
      var gy = (us.x * dys.y - us.y * dys.x + up.x * dyp.y - up.y * dyp.x) / uu; if (g(62u) != 0.0) { gy += -k1 * y / g(63u); }
      let sx = -gx / k1; let sy = -gy / k1;
      if (g(97u) != 0.0) { dd = vec3f(g(98u), g(99u), g(100u)) + sx * vec3f(g(101u), g(102u), g(103u)) + sy * vec3f(g(104u), g(105u), g(106u)); }
      else { dd = vec3f(ci.x - sx * ci.y, ci.y + sx * ci.x, sy); }
      dd = normalize(dd);
      var m = nw; var c = -dot(dd, m); if (c < 0.0) { m = -m; c = -c; }
      if (g(107u) != 0.0) { ee = dd + 2.0 * c * m; }
      else if (g(108u) != 0.0) { let eta = g(109u) / g(110u); let kk = 1.0 - eta * eta * (1.0 - c * c); ee = eta * dd + (eta * c - sqrt(max(0.0, kk))) * m; }
      else { ee = dd; }
    }
    let iv = vec3f(g(64u), g(65u), g(66u)); let iu = vec3f(g(67u), g(68u), g(69u));
    let ov = vec3f(g(70u), g(71u), g(72u)); let ou = vec3f(g(73u), g(74u), g(75u));
    let cd = orv(dot(ci, dd), 1.0); let bs = iu - (dot(iu, dd) / cd) * ci; let bp = iv - (dot(iv, dd) / cd) * ci;
    if (polKind == 0u) { pm0 = vec2f(dot(ou, bs), 0.0); pm1 = vec2f(dot(ou, bp), 0.0); pm2 = vec2f(dot(ov, bs), 0.0); pm3 = vec2f(dot(ov, bp), 0.0); }
    else {
      var s = cross(dd, nw); let l = length(s);
      if (l > 1e-9) { s /= l; } else { s = vec3f(0.0, 0.0, 1.0); }
      if (s.z < 0.0) { s = -s; }
      let pi_ = cross(s, dd) * g(79u); let po = cross(s, ee) * g(80u);
      // the face's s and p coefficients by cosine, from the table after the edge's
      // (even in the square root of the cosine's distance from the critical angle's, 1024 steps each side: cardCoef)
      let cc = g(202u); let dc = clamp(abs(dot(dd, nw)), 0.0, 1.0) - cc;
      var cf = 1024.0 + 1024.0 * sqrt(max(0.0, dc) / (1.0 - cc)); if (dc < 0.0) { cf = 1024.0 * (1.0 - sqrt(-dc / cc)); }
      let ci0 = min(floor(cf), 2047.0); let cq = cf - ci0; let cb = u32(g(192u)) + 4u * u32(ci0);
      let cs = vec2f(mix(tab[cb], tab[cb + 4u], cq), -mix(tab[cb + 1u], tab[cb + 5u], cq)); let cp = vec2f(mix(tab[cb + 2u], tab[cb + 6u], cq), -mix(tab[cb + 3u], tab[cb + 7u], cq));
      let slz = dot(s, ou); let poz = dot(po, ou); let slw = dot(s, ov); let pow_ = dot(po, ov);
      let sls = dot(s, bs); let pis = dot(pi_, bs); let slp = dot(s, bp); let pip = dot(pi_, bp);
      pm0 = cs * (slz * sls) + cp * (poz * pis); pm1 = cs * (slz * slp) + cp * (poz * pip);
      pm2 = cs * (slw * sls) + cp * (pow_ * pis); pm3 = cs * (slw * slp) + cp * (pow_ * pip);
    }
  }
  if (!ok) { return; }
  // the open share of the sample, and a round rim as the samples can carry it
  let pus = axd / (g(46u) * g(45u)); let pvs = ayd / g(47u); let pxs = max(pus, pvs);
  var ramp = g(44u);
  if (abs(r3) < 2.0 * ramp && rho > 0.0) { ramp = max(1e-12, abs(ly / rho) * pus + abs(lz / rho) * pvs); }
  let cov = clamp(0.5 + r3 / ramp, 0.0, 1.0);
  var eM = 1.0; var eQ = 0.0;
  if (g(83u) != 0.0) {
    let au = abs(ly) * pus; let av = abs(lz) * pvs;
    var de = pxs; var dq = pxs; if (rho > 0.0) { de = max(au, av) / rho; dq = (au + av) / rho; }
    eM = edgeStep((semi - rho) / de) + edgeStep((semi + rho) / de) - 1.0; eQ = edgeRipple((semi - rho) / dq);
  }
  if (eM == 0.0 && eQ == 0.0 && cov == 0.0) { return; }
  sums[2u * o] = vec4f(uu, uu * cov, uu * cov, uu * eQ * eQ); sums[2u * o + 1u] = vec4f(uu * eM * eQ, uu * (eM * eM - cov), 0.0, 0.0);
  var ph = g(190u) * x * x + g(191u) * y * y; var ab = 0.0;
  if (g(90u) != 0.0) {
    let k2 = g(50u); let irxo = g(55u); let iryo = g(56u); let a1 = axM * x; let a2 = ayM * y;
    ab = -g(48u) * r0 + phiD(g(49u), g(53u), g(54u), x, y) - phiD(k2, irxo, iryo, r1, r2)
      + 0.5 * k2 * (irxo * (r1 - a1) * (r1 + a1) + iryo * (r2 - a2) * (r2 + a2));
    ph += ab; ab -= g(51u) * x * x + g(52u) * y * y;
  }
  // (the edge's share and ripple, and for the steep flag (WGSL_STEEP) the traced phase and whether the sample is bright
  // enough to count: a sample that comes to nothing is left at 0 there)
  var cnt = 1.0; if (uu > 1e-6 * g(7u) && eM > 0.01) { cnt = 2.0; }
  emq[o] = vec4f(eM, eQ, ab, cnt);
  let rot = cosSin(ph / (2.0 * PI)) * g(59u);
  let sv = cm(us, rot); let pv = cm(up, rot);
  outS[o] = cm(pm0, sv) + cm(pm1, pv); outP[o] = cm(pm2, sv) + cm(pm3, pv);
}`;

// ---- the steepest phase slope along one axis where there is light (field2Slope): each step counts only as much as
// the step before it, a lone big step being a vortex's core. The floor is the brightest sample's, from the sums kept.
export const WGSL_SLOPE = `
struct U { n: u32, axis: u32, slot: u32, pad: u32 }
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> fs: array<vec2f>;
@group(0) @binding(2) var<storage, read> fp: array<vec2f>;
@group(0) @binding(3) var<storage, read_write> sums: array<vec4f>;
@group(0) @binding(4) var<storage, read> kept: array<vec4f>;
fn stepOf(a: vec2f, b: vec2f, fl: f32) -> f32 {
  if (dot(a, a) < fl || dot(b, b) < fl) { return -1.0; }
  return abs(atan2(b.y * a.x - b.x * a.y, b.x * a.x + b.y * a.y));
}
@compute @workgroup_size(16, 16) fn main(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= u.n || g.y >= u.n) { return; }
  let o = g.y * u.n + g.x;
  sums[2u * o] = vec4f(0.0); sums[2u * o + 1u] = vec4f(0.0);
  var i = g.x; var j = g.y; var st = 1u;
  if (u.axis == 1u) { i = g.y; j = g.x; st = u.n; }
  if (i < 1u || i + 1u >= u.n || j + 1u >= u.n) { return; }
  let fl = 1e-8 * kept[2u * u.slot + 1u].w;
  var m = 0.0;
  let a = stepOf(fs[o - st], fs[o], fl); let b = stepOf(fs[o], fs[o + st], fl);
  if (a >= 0.0 && b >= 0.0) { m = min(a, b); }
  let c = stepOf(fp[o - st], fp[o], fl); let d = stepOf(fp[o], fp[o + st], fl);
  if (c >= 0.0 && d >= 0.0) { m = max(m, min(c, d)); }
  sums[2u * o + 1u] = vec4f(0.0, 0.0, 0.0, m);
}`;

// ---- an edge's step and so much of its ripple as brings the power to the open area's (popSurface2): the share from
// the surface step's own sums, kept on the card
export const WGSL_EDGE = `
struct U { n: u32, slot: u32, p0: u32, p1: u32 }
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read_write> fs: array<vec2f>;
@group(0) @binding(2) var<storage, read_write> fp: array<vec2f>;
@group(0) @binding(3) var<storage, read> emq: array<vec4f>;
@group(0) @binding(4) var<storage, read> kept: array<vec4f>;
@compute @workgroup_size(16, 16) fn main(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= u.n || g.y >= u.n) { return; }
  let o = g.y * u.n + g.x; let e = emq[o];
  if (e.x == 1.0 && e.y == 0.0) { return; }
  let eA = kept[2u * u.slot].w; let eB = kept[2u * u.slot + 1u].x; let eC = kept[2u * u.slot + 1u].y;
  var al = 0.0;
  // (the smaller root, written so that 32 bits keep it where the edges already hold the power: eC over the sum, not a difference)
  if (eA > 0.0) { let disc = eB * eB - eA * eC; if (disc > 0.0) { if (eB >= 0.0) { al = -eC / (eB + sqrt(disc)); } else { al = eC / (sqrt(disc) - eB); } } else { al = -eB / eA; } }
  let f = e.x + al * e.y;
  fs[o] = fs[o] * f; fp[o] = fp[o] * f;
}`;

// ---- a whole field by one number
export const WGSL_SCALE = `
struct U { n: u32, p0: u32, f: f32, q: f32 }
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read_write> fs: array<vec2f>;
@group(0) @binding(2) var<storage, read_write> fp: array<vec2f>;
@compute @workgroup_size(16, 16) fn main(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= u.n || g.y >= u.n) { return; }
  let o = g.y * u.n + g.x; let a = fs[o]; let b = fp[o];
  fs[o] = vec2f(a.x * u.f - a.y * u.q, a.x * u.q + a.y * u.f); fp[o] = vec2f(b.x * u.f - b.y * u.q, b.x * u.q + b.y * u.f);
}`;

// ---- a slit's pattern on samples set elsewhere along an axis (field2At): each of them twelve of the line's, by weights
// worked out on the page. t, for each sample along the axis: the first of the twelve (none, below -n / 2), then their weights;
// past an end of the line comes its other end
export const WGSL_AT = `
struct U { n: u32, axis: u32, p0: u32, p1: u32 }
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> t: array<f32>;
@group(0) @binding(2) var<storage, read> fs: array<vec2f>;
@group(0) @binding(3) var<storage, read> fp: array<vec2f>;
@group(0) @binding(4) var<storage, read_write> os: array<vec2f>;
@group(0) @binding(5) var<storage, read_write> op: array<vec2f>;
@compute @workgroup_size(16, 16) fn main(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= u.n || g.y >= u.n) { return; }
  let n = i32(u.n); let k = 13u * select(g.x, g.y, u.axis == 1u); let a = i32(t[k]);
  var s = vec2f(0.0); var p = vec2f(0.0);
  if (2 * a > -n) {
    for (var q = 0; q < 12; q++) {
      let r = u32((a + q + n) % n); let w = t[k + 1u + u32(q)];
      let o = select(g.y * u.n + r, r * u.n + g.x, u.axis == 1u);
      s += w * fs[o]; p += w * fp[o];
    }
  }
  let o = g.y * u.n + g.x; os[o] = s; op[o] = p;
}`;

// ---- a launched beam made on the card (gpuLaunch): each sample the sum over its terms of the term's x factor at its
// column times its y factor at its row times the term's two coefficients (s, p). d: [n, terms, 0, 0], then each term's
// [x factor's start, y factor's start, s re, s im, p re, p im, 0, 0], then the factors ([re, im] a sample)
export const WGSL_LAUNCH = `
@group(0) @binding(0) var<storage, read> d: array<f32>;
@group(0) @binding(1) var<storage, read_write> fs: array<vec2f>;
@group(0) @binding(2) var<storage, read_write> fp: array<vec2f>;
@compute @workgroup_size(16, 16) fn main(@builtin(global_invocation_id) g: vec3u) {
  let n = u32(d[0]); let nt = u32(d[1]);
  if (g.x >= n || g.y >= n) { return; }
  var s = vec2f(0.0); var p = vec2f(0.0);
  for (var t = 0u; t < nt; t++) {
    let b = 4u + 8u * t; let xo = 4u + 8u * nt + 2u * (u32(d[b]) + g.x); let yo = 4u + 8u * nt + 2u * (u32(d[b + 1u]) + g.y);
    let x = vec2f(d[xo], d[xo + 1u]); let y = vec2f(d[yo], d[yo + 1u]);
    let v = vec2f(x.x * y.x - x.y * y.y, x.x * y.y + x.y * y.x);
    s += vec2f(v.x * d[b + 2u] - v.y * d[b + 3u], v.x * d[b + 3u] + v.y * d[b + 2u]);
    p += vec2f(v.x * d[b + 4u] - v.y * d[b + 5u], v.x * d[b + 5u] + v.y * d[b + 4u]);
  }
  let o = g.y * n + g.x; fs[o] = s; fp[o] = p;
}`;

// ---- how much of its grid a field fills (field2Fill in field2d.js): mode 0 the light down each column (axis 0) or
// along each row (axis 1); mode 1 the power spectrum of each sampled row or column (u.l of them, hop apart from hop/2),
// the odd samples turned over so that the zero frequency is in the middle; mode 2 those spectra added up
export const WGSL_FILL = `
struct U { n: u32, mode: u32, axis: u32, hop: u32, off: u32, l: u32, p0: u32, p1: u32 }
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> fs: array<vec2f>;
@group(0) @binding(2) var<storage, read> fp: array<vec2f>;
@group(0) @binding(3) var<storage, read> tw: array<vec2f>;
@group(0) @binding(4) var<storage, read_write> spec: array<f32>;
@group(0) @binding(5) var<storage, read_write> dst: array<f32>;
@compute @workgroup_size(64, 1) fn main(@builtin(global_invocation_id) g: vec3u) {
  let n = u.n; let k = g.x;
  if (k >= n) { return; }
  // (sample i of line j: a column's sample is row i)
  var si = 1u; var sj = n; if (u.axis == 1u) { si = n; sj = 1u; }
  if (u.mode == 0u) {
    var a = 0.0;
    for (var i = 0u; i < n; i++) { let o = k * si + i * sj; let s = fs[o]; let p = fp[o]; a += dot(s, s) + dot(p, p); }
    dst[u.off + u.axis * n + k] = a; return;
  }
  if (u.mode == 1u) {
    if (g.y >= u.l) { return; }
    let j = u.hop / 2u + g.y * u.hop;
    var xs = vec2f(0.0); var xp = vec2f(0.0);
    for (var i = 0u; i < n; i++) {
      let o = j * sj + i * si; let w = tw[(i * k) % n];
      var s = fs[o]; var p = fp[o]; if ((i & 1u) == 1u) { s = -s; p = -p; }
      xs += vec2f(s.x * w.x - s.y * w.y, s.x * w.y + s.y * w.x); xp += vec2f(p.x * w.x - p.y * w.y, p.x * w.y + p.y * w.x);
    }
    spec[g.y * n + k] = dot(xs, xs) + dot(xp, xp); return;
  }
  var a = 0.0;
  for (var r = 0u; r < u.l; r++) { a += spec[r * n + k]; }
  dst[u.off + (2u + u.axis) * n + k] = a;
}`;

// ---- the surface's steep flag (the compiled loop's): along each row, two steps running, each of more than 2 radians in
// the traced phase between samples that both count, the light on them over a millionth of the brightest in and their
// edge share over a hundredth. Mode 0 a row an invocation, mode 1 the rows' flags into the surface's sums (place 7).
export const WGSL_STEEP = `
struct U { n: u32, slot: u32, mode: u32, p0: u32 }
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> emq: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> rows: array<f32>;
@group(0) @binding(3) var<storage, read_write> kept: array<vec4f>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) {
  let n = u.n; let j = g.x;
  if (u.mode == 1u) {
    if (j != 0u) { return; }
    var f = 0.0;
    for (var r = 0u; r < n; r++) { f = max(f, rows[r]); }
    kept[2u * u.slot + 1u].z = f; return;
  }
  if (j >= n) { return; }
  var ok = false; var prev = 0.0; var pbig = false; var f = 0.0;
  for (var i = 0u; i < n; i++) {
    let e = emq[j * n + i];
    if (e.w == 0.0) { ok = false; continue; }
    let big = ok && abs(e.z - prev) > 2.0 && e.w == 2.0;
    if (big && pbig) { f = 1.0; }
    pbig = big; prev = e.z; ok = true;
  }
  rows[j] = f;
}`;

// (a phase by sample worked out on the card: phaseRec in field-gpu.js)
const WGSL_PHASE = `
fn cosSin(turns: f32) -> vec2f {
  let t = turns - round(turns); let q = round(4.0 * t); let x = (t - 0.25 * q) * (2.0 * PI); let x2 = x * x;
  let s = x * (1.0 + x2 * (-1.0 / 6.0 + x2 * (1.0 / 120.0 + x2 * (-1.0 / 5040.0 + x2 * (1.0 / 362880.0)))));
  let c = 1.0 + x2 * (-0.5 + x2 * (1.0 / 24.0 + x2 * (-1.0 / 720.0 + x2 * (1.0 / 40320.0 + x2 * (-1.0 / 3628800.0)))));
  let k = i32(q);
  if (k == 0) { return vec2f(c, s); } if (k == 1) { return vec2f(-s, c); } if (k == -1) { return vec2f(s, -c); }
  return vec2f(-c, -s);
}
// the fraction of A q in turns: (hi, lo) a 64-bit fraction, q an integer; the carry from lo q into the product's top
// 32 bits of fraction from lo's and q's 16-bit halves, then hi q wrapped; as a 32-bit float, good to 2^-24 of a turn
fn fracTurns(hi: u32, lo: u32, q: u32) -> f32 {
  let a0 = lo & 0xFFFFu; let a1 = lo >> 16u; let b0 = q & 0xFFFFu; let b1 = q >> 16u;
  let p00 = a0 * b0; let p01 = a0 * b1; let p10 = a1 * b0; let p11 = a1 * b1;
  let mid = (p00 >> 16u) + (p01 & 0xFFFFu) + (p10 & 0xFFFFu);
  let top = p11 + (p01 >> 16u) + (p10 >> 16u) + (mid >> 16u);
  // (the bits below the top 32 matter only by what they carry into them)
  let f = hi * q + top;
  return f32(f >> 8u) * (1.0 / 16777216.0);
}
`;

// ---- a whole axis's plan in one pass (field2d.js axisPlan: transforms, reversals, phases by sample), the lines held in
// the workgroup's own memory from load to store: u.lines lines a workgroup (2048 samples in all), each op in u.ops
// (two vec4 an op: [0: a transform, its sign's bits], [1: a reversal], [2: phases by sample, worked out here from
// phaseRec's words]); tabs the transform's own table; the step's own phase put on as it is stored when u.ph is 1. The
// transforms' sums in the same order as WGSL_LINE's passes.
export const WGSL_PLAN = `
struct U { n: u32, axis: u32, nops: u32, bits: u32, c: f32, s: f32, ph: u32, lines: u32, ops: array<vec4u, 32> }
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> src: array<vec2f>;
@group(0) @binding(2) var<storage, read_write> dst: array<vec2f>;
@group(0) @binding(3) var<storage, read> tabs: array<vec2f>;
var<workgroup> L: array<vec2f, 2048>;
const PI = 3.14159265358979;
fn cmul(a: vec2f, b: vec2f) -> vec2f { return vec2f(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
${WGSL_PHASE}
// (the place in memory of the idx-th sample loaded: along a row, a line at a time; down columns, the workgroup's
// columns side by side, so that neighbouring invocations read neighbouring samples either way)
fn at(idx: u32, l0: u32) -> vec2u {
  let n = u.n; let C = u.lines;
  if (u.axis == 0u) { let c = idx / n; let j = idx % n; return vec2u(c * n + j, (l0 + c) * n + j); }
  let c = idx % C; let j = idx / C; return vec2u(c * n + j, j * n + l0 + c);
}
@compute @workgroup_size(256) fn main(@builtin(local_invocation_index) t: u32, @builtin(workgroup_id) wg: vec3u) {
  let n = u.n; let tot = n * u.lines; let l0 = wg.x * u.lines;
  for (var idx = t; idx < tot; idx += 256u) { let p = at(idx, l0); L[p.x] = src[p.y]; }
  workgroupBarrier();
  var R: array<vec2f, 8>;
  for (var k = 0u; k < u.nops; k++) {
    let op = u.ops[2u * k];
    if (op.x == 0u) {
      // into bit-reversed order, the odd samples turned over first (the centred transform)
      var m = 0u;
      for (var idx = t; idx < tot; idx += 256u) { let i = idx % n; let r = reverseBits(i) >> (32u - u.bits); var v = L[idx - i + r]; if ((r & 1u) == 1u) { v = -v; } R[m] = v; m++; }
      workgroupBarrier();
      m = 0u;
      for (var idx = t; idx < tot; idx += 256u) { L[idx] = R[m]; m++; }
      workgroupBarrier();
      let sg = bitcast<f32>(op.y); let hn = n / 2u;
      for (var len = 2u; len <= n; len <<= 1u) {
        let h = len / 2u;
        for (var b = t; b < tot / 2u; b += 256u) {
          let kk = b % hn; let q = kk % h; let i0 = (b / hn) * n + (kk / h) * len + q; let i1 = i0 + h;
          let w = tabs[q * (n / len)];
          let tt = cmul(L[i1], vec2f(w.x, sg * w.y)); let a = L[i0];
          L[i0] = a + tt; L[i1] = a - tt;
        }
        workgroupBarrier();
      }
      // (and the odd samples back)
      for (var idx = t; idx < tot; idx += 256u) { if ((idx & 1u) == 1u) { L[idx] = -L[idx]; } }
      workgroupBarrier();
    } else if (op.x == 1u) {
      var m = 0u;
      for (var idx = t; idx < tot; idx += 256u) { let i = idx % n; R[m] = L[idx - i + (n - i) % n]; m++; }
      workgroupBarrier();
      m = 0u;
      for (var idx = t; idx < tot; idx += 256u) { L[idx] = R[m]; m++; }
      workgroupBarrier();
    } else {
      let cc = u.ops[2u * k + 1u]; let C = vec2f(bitcast<f32>(cc.x), bitcast<f32>(cc.y)); let hn = n / 2u;
      for (var idx = t; idx < tot; idx += 256u) {
        var e = C;
        if (op.z != 0u || op.w != 0u) { let d = i32(idx % n) - i32(hn); e = cmul(C, cosSin(fracTurns(op.z, op.w, u32(d * d)))); }
        L[idx] = cmul(L[idx], e);
      }
      workgroupBarrier();
    }
  }
  for (var idx = t; idx < tot; idx += 256u) {
    let p = at(idx, l0); var v = L[p.x];
    if (u.ph == 1u) { v = cmul(v, vec2f(u.c, u.s)); }
    dst[p.y] = v;
  }
}`;

// ---- WGSL_FILL's spectra by the fast transform, where a line fits the workgroup's memory: u.lines sampled lines a
// workgroup, s and p each transformed and their power added; the same spec[line * n + k] as WGSL_FILL's mode 1
export const WGSL_FILLFFT = `
struct U { n: u32, axis: u32, hop: u32, bits: u32, lines: u32, p0: u32, p1: u32, p2: u32 }
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> fs: array<vec2f>;
@group(0) @binding(2) var<storage, read> fp: array<vec2f>;
@group(0) @binding(3) var<storage, read> tw: array<vec2f>;
@group(0) @binding(4) var<storage, read_write> spec: array<f32>;
var<workgroup> L: array<vec2f, 2048>;
@compute @workgroup_size(256) fn main(@builtin(local_invocation_index) t: u32, @builtin(workgroup_id) wg: vec3u) {
  let n = u.n; let tot = n * u.lines; let hn = n / 2u; let r0 = wg.x * u.lines;
  var si = 1u; var sj = n; if (u.axis == 1u) { si = n; sj = 1u; }
  var acc: array<f32, 8>;
  for (var m = 0u; m < 8u; m++) { acc[m] = 0.0; }
  for (var comp = 0u; comp < 2u; comp++) {
    for (var idx = t; idx < tot; idx += 256u) {
      let c = idx / n; let i = idx % n; let ri = reverseBits(i) >> (32u - u.bits);
      let o = (u.hop / 2u + (r0 + c) * u.hop) * sj + ri * si;
      var v = fs[o]; if (comp == 1u) { v = fp[o]; }
      if ((ri & 1u) == 1u) { v = -v; }
      L[idx] = v;
    }
    workgroupBarrier();
    for (var len = 2u; len <= n; len <<= 1u) {
      let h = len / 2u;
      for (var b = t; b < tot / 2u; b += 256u) {
        let kk = b % hn; let q = kk % h; let i0 = (b / hn) * n + (kk / h) * len + q; let i1 = i0 + h; let w = tw[q * (n / len)];
        let a = L[i0]; let cc = L[i1]; let tt = vec2f(cc.x * w.x - cc.y * w.y, cc.x * w.y + cc.y * w.x);
        L[i0] = a + tt; L[i1] = a - tt;
      }
      workgroupBarrier();
    }
    var m = 0u;
    for (var idx = t; idx < tot; idx += 256u) { let v = L[idx]; acc[m] += dot(v, v); m++; }
    workgroupBarrier();
  }
  var m = 0u;
  for (var idx = t; idx < tot; idx += 256u) { spec[(r0 + idx / n) * n + idx % n] = acc[m]; m++; }
}`;

// ---- WGSL_FILL's light down each column and along each row, many invocations a line: mode 0 a row's sum, a workgroup a
// row, added up in its memory; mode 1 the columns' sums over a chunk of the rows (64 columns side by side, 4 rows at a
// time), into part[chunk * n + column]; mode 2 those chunks added up
export const WGSL_MARG = `
struct U { n: u32, mode: u32, off: u32, chunks: u32 }
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> fs: array<vec2f>;
@group(0) @binding(2) var<storage, read> fp: array<vec2f>;
@group(0) @binding(3) var<storage, read_write> part: array<f32>;
@group(0) @binding(4) var<storage, read_write> dst: array<f32>;
var<workgroup> S: array<f32, 256>;
fn I(o: u32) -> f32 { let s = fs[o]; let p = fp[o]; return dot(s, s) + dot(p, p); }
@compute @workgroup_size(256) fn main(@builtin(local_invocation_index) t: u32, @builtin(workgroup_id) wg: vec3u) {
  let n = u.n;
  if (u.mode == 2u) {
    let col = wg.x * 256u + t;
    if (col < n) { var a = 0.0; for (var c = 0u; c < u.chunks; c++) { a += part[c * n + col]; } dst[u.off + col] = a; }
    return;
  }
  var a = 0.0;
  if (u.mode == 0u) {
    for (var i = t; i < n; i += 256u) { a += I(wg.x * n + i); }
    S[t] = a;
    workgroupBarrier();
    for (var h = 128u; h > 0u; h >>= 1u) { if (t < h) { S[t] += S[t + h]; } workgroupBarrier(); }
    if (t == 0u) { dst[u.off + n + wg.x] = S[0]; }
    return;
  }
  let col = wg.x * 64u + t % 64u; let ly = t / 64u; let rows = n / u.chunks; let r0 = wg.y * rows;
  if (col < n) { for (var r = ly; r < rows; r += 4u) { a += I((r0 + r) * n + col); } }
  S[t] = a;
  workgroupBarrier();
  if (ly == 0u && col < n) { part[wg.y * n + col] = S[t] + S[t + 64u] + S[t + 128u] + S[t + 192u]; }
}`;

// ---- the cuts' lines each moved along the beam by its own plan (field2d.js axisPlan, for that cut's distance), in
// place, a workgroup a line held in its memory. A line's plan is 8 records of two vec4u in rec: [0: a transform, its
// sign's bits], [1: a reversal], [2: a factor C e^{2 pi i frac(A q)}, q = (m - n/2)^2, A a 64-bit fraction (hi, lo), C's
// bits in the second], [3: the end]. A q times A is worked out exactly in 32-bit integers, so that a phase of tens of
// thousands of radians keeps its last digits as the processor's 64 bits do.
export const WGSL_CUTPLAN = `
struct U { n: u32, bits: u32, p0: u32, p1: u32 }
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read_write> lines: array<vec2f>;
@group(0) @binding(2) var<storage, read> rec: array<vec4u>;
@group(0) @binding(3) var<storage, read> tw: array<vec2f>;
var<workgroup> L: array<vec2f, 2048>;
const PI = 3.14159265358979;
fn cmul(a: vec2f, b: vec2f) -> vec2f { return vec2f(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
${WGSL_PHASE}
@compute @workgroup_size(256) fn main(@builtin(local_invocation_index) t: u32, @builtin(workgroup_id) wg: vec3u) {
  let n = u.n; let base = wg.x * n; let rb = wg.x * 16u; let hn = n / 2u;
  for (var i = t; i < n; i += 256u) { L[i] = lines[base + i]; }
  workgroupBarrier();
  var R: array<vec2f, 8>;
  for (var k = 0u; k < 8u; k++) {
    let op = rec[rb + 2u * k];
    if (op.x == 3u) { break; }
    if (op.x == 0u) {
      var m = 0u;
      for (var i = t; i < n; i += 256u) { let r = reverseBits(i) >> (32u - u.bits); var v = L[r]; if ((r & 1u) == 1u) { v = -v; } R[m] = v; m++; }
      workgroupBarrier();
      m = 0u;
      for (var i = t; i < n; i += 256u) { L[i] = R[m]; m++; }
      workgroupBarrier();
      let sg = bitcast<f32>(op.y);
      for (var len = 2u; len <= n; len <<= 1u) {
        let h = len / 2u;
        for (var b = t; b < hn; b += 256u) {
          let q = b % h; let i0 = (b / h) * len + q; let i1 = i0 + h; let w = tw[q * (n / len)];
          let tt = cmul(L[i1], vec2f(w.x, sg * w.y)); let a = L[i0];
          L[i0] = a + tt; L[i1] = a - tt;
        }
        workgroupBarrier();
      }
      for (var i = t; i < n; i += 256u) { if ((i & 1u) == 1u) { L[i] = -L[i]; } }
      workgroupBarrier();
    } else if (op.x == 1u) {
      var m = 0u;
      for (var i = t; i < n; i += 256u) { R[m] = L[(n - i) % n]; m++; }
      workgroupBarrier();
      m = 0u;
      for (var i = t; i < n; i += 256u) { L[i] = R[m]; m++; }
      workgroupBarrier();
    } else {
      let cc = rec[rb + 2u * k + 1u]; let C = vec2f(bitcast<f32>(cc.x), bitcast<f32>(cc.y));
      for (var i = t; i < n; i += 256u) {
        var e = C;
        if (op.z != 0u || op.w != 0u) { let d = i32(i) - i32(hn); e = cmul(C, cosSin(fracTurns(op.z, op.w, u32(d * d)))); }
        L[i] = cmul(L[i], e);
      }
      workgroupBarrier();
    }
  }
  for (var i = t; i < n; i += 256u) { lines[base + i] = L[i]; }
}`;
