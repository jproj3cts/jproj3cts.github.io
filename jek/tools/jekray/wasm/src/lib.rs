//! The 2D diffracted field's array kernels (engines/field2d.js), each the JavaScript's own sums in the JavaScript's own
//! order, so its numbers are the JavaScript's to the last bit; what is gained is the compiler's and two doubles an
//! instruction where a loop allows it (the transform's butterflies). The JavaScript stays: it is what the tests hold
//! this against, and what runs where the module cannot.
//!
//! Memory is the caller's to lay out: `mem_alloc` hands out room from a pile that only grows, `mem_mark` and
//! `mem_reset` let a call's scratch go again. Nothing here allocates on its own, and nothing can panic (every index is
//! the caller's promise), so the module carries no formatting, no paths and no runtime.
#![no_std]
#![allow(clippy::missing_safety_doc, clippy::too_many_arguments)]

use core::arch::wasm32::*;

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

extern "C" {
    static __heap_base: u8;
}
static mut TOP: usize = 0;

/// Room for `bytes`, aligned to 16; the memory is grown when the pile reaches its end.
#[no_mangle]
pub unsafe extern "C" fn mem_alloc(bytes: usize) -> usize {
    if TOP == 0 {
        TOP = (core::ptr::addr_of!(__heap_base) as usize + 15) & !15;
    }
    let at = TOP;
    let end = at + ((bytes + 15) & !15);
    let have = memory_size(0) * 65536;
    if end > have {
        let pages = (end - have + 65535) / 65536;
        if memory_grow(0, pages) == usize::MAX {
            return 0;
        }
    }
    TOP = end;
    at
}
/// Where the pile stands, and back to where it stood.
#[no_mangle]
pub unsafe extern "C" fn mem_mark() -> usize {
    if TOP == 0 {
        mem_alloc(0);
    }
    TOP
}
#[no_mangle]
pub unsafe extern "C" fn mem_reset(mark: usize) {
    TOP = mark;
}

/// The bit-reversal permutation (rev from fftTable).
#[inline(always)]
unsafe fn permute(re: *mut f64, im: *mut f64, n: usize, rev: *const u32) {
    for i in 1..n {
        let j = *rev.add(i) as usize;
        if i < j {
            core::ptr::swap(re.add(i), re.add(j));
            core::ptr::swap(im.add(i), im.add(j));
        }
    }
}

/// fft(re, im, sign) of field2d.js: in place, unnormalised. `tw` holds, for each stage from len 4 up, that stage's
/// half cosines then half sines in a row (the same numbers the JavaScript reads from its table at a stride), so the
/// butterflies of a stage are met in order and two at a time. Each butterfly is the JavaScript's own arithmetic.
#[inline(always)]
unsafe fn fft(re: *mut f64, im: *mut f64, n: usize, mut tw: *const f64, rev: *const u32, sign: f64) {
    permute(re, im, n, rev);
    let mut a = 0;
    while a < n {
        let xr = *re.add(a + 1);
        let xi = *im.add(a + 1);
        *re.add(a + 1) = *re.add(a) - xr;
        *im.add(a + 1) = *im.add(a) - xi;
        *re.add(a) += xr;
        *im.add(a) += xi;
        a += 2;
    }
    let sg = f64x2_splat(sign);
    let mut len = 4;
    while len <= n {
        let half = len >> 1;
        let wc = tw;
        let ws = tw.add(half);
        tw = tw.add(len);
        let mut a0 = 0;
        while a0 < n {
            let ra = re.add(a0);
            let ia = im.add(a0);
            let rb = ra.add(half);
            let ib = ia.add(half);
            let mut k = 0;
            while k < half {
                let wr = v128_load(wc.add(k) as *const v128);
                let wi = f64x2_mul(sg, v128_load(ws.add(k) as *const v128));
                let br = v128_load(rb.add(k) as *const v128);
                let bi = v128_load(ib.add(k) as *const v128);
                let ar = v128_load(ra.add(k) as *const v128);
                let ai = v128_load(ia.add(k) as *const v128);
                let xr = f64x2_sub(f64x2_mul(br, wr), f64x2_mul(bi, wi));
                let xi = f64x2_add(f64x2_mul(br, wi), f64x2_mul(bi, wr));
                v128_store(rb.add(k) as *mut v128, f64x2_sub(ar, xr));
                v128_store(ib.add(k) as *mut v128, f64x2_sub(ai, xi));
                v128_store(ra.add(k) as *mut v128, f64x2_add(ar, xr));
                v128_store(ia.add(k) as *mut v128, f64x2_add(ai, xi));
                k += 2;
            }
            a0 += len;
        }
        len <<= 1;
    }
}
/// cdft: the centred transform, for n a multiple of 4.
#[inline(always)]
unsafe fn cdft(re: *mut f64, im: *mut f64, n: usize, tw: *const f64, rev: *const u32, sign: f64) {
    let mut i = 1;
    while i < n {
        *re.add(i) = -*re.add(i);
        *im.add(i) = -*im.add(i);
        i += 2;
    }
    fft(re, im, n, tw, rev, sign);
    let mut i = 1;
    while i < n {
        *re.add(i) = -*re.add(i);
        *im.add(i) = -*im.add(i);
        i += 2;
    }
}

/// One transform, plain or centred, for the tests and for callers with a line of their own.
#[no_mangle]
pub unsafe extern "C" fn fft_line(re: *mut f64, im: *mut f64, n: usize, tw: *const f64, rev: *const u32, sign: f64, centred: u32) {
    if centred != 0 {
        cdft(re, im, n, tw, rev, sign);
    } else {
        fft(re, im, n, tw, rev, sign);
    }
}

/// Whether a line of n has nothing in it: every real and imaginary part a zero. Most of a field's lines are (a
/// surface writes true zeros where there is no light), and a line of zeros through a plan's steps, or added into a
/// sum, is zeros still: such a line is left as it is. A line with light is given up on at its first number.
#[inline(always)]
unsafe fn line_empty(r: *const f64, q: *const f64, n: usize) -> bool {
    for i in 0..n {
        if *r.add(i) != 0.0 || *q.add(i) != 0.0 {
            return false;
        }
    }
    true
}

/// axisApply over every line of a block (field2Axis): `rows` lines of n, each taken through the plan's steps in turn.
/// A step is three doubles: its kind (0 a centred transform, 1 the line reversed, 2 each sample times a phase factor),
/// then the transform's sign, or where the factor's cosines and sines are.
#[no_mangle]
pub unsafe extern "C" fn axis_apply(re: *mut f64, im: *mut f64, n: usize, rows: usize, ops: *const f64, nops: usize, tw: *const f64, rev: *const u32) {
    for j in 0..rows {
        let r = re.add(j * n);
        let q = im.add(j * n);
        if line_empty(r, q, n) {
            continue;
        }
        for o in 0..nops {
            let kind = *ops.add(3 * o) as u32;
            let a = *ops.add(3 * o + 1);
            let b = *ops.add(3 * o + 2);
            if kind == 0 {
                cdft(r, q, n, tw, rev, a);
            } else if kind == 1 {
                let mut m = 1;
                while m < n / 2 {
                    core::ptr::swap(r.add(m), r.add(n - m));
                    core::ptr::swap(q.add(m), q.add(n - m));
                    m += 1;
                }
            } else {
                let c = a as usize as *const f64;
                let s = b as usize as *const f64;
                for i in 0..n {
                    let x = *r.add(i) * *c.add(i) - *q.add(i) * *s.add(i);
                    *q.add(i) = *r.add(i) * *s.add(i) + *q.add(i) * *c.add(i);
                    *r.add(i) = x;
                }
            }
        }
    }
}

/// field2Propagate's last step: every sample turned by one phase, c and s its cosine and sine.
#[no_mangle]
pub unsafe extern "C" fn rotate(re: *mut f64, im: *mut f64, n: usize, c: f64, s: f64) {
    for i in 0..n {
        let x = *re.add(i) * c - *im.add(i) * s;
        *im.add(i) = *re.add(i) * s + *im.add(i) * c;
        *re.add(i) = x;
    }
}

/// The rows of an n by n pair added up under each of t sets of weights at once (the sums behind popLeg2's cuts, one
/// set of weights a cut). h holds a set after a set, each its n real parts then its n imaginary; out the sums the
/// same way. Each sum takes the rows in order, as the JavaScript's does, a row going to every cut while it is in hand.
#[no_mangle]
pub unsafe extern "C" fn cut_lines(re: *const f64, im: *const f64, n: usize, h: *const f64, t: usize, out: *mut f64) {
    for i in 0..2 * n * t {
        *out.add(i) = 0.0;
    }
    for j in 0..n {
        let ur = re.add(j * n);
        let ui = im.add(j * n);
        let empty = line_empty(ur, ui, n);
        for k in 0..t {
            let a = *h.add(k * 2 * n + j);
            let b = *h.add(k * 2 * n + n + j);
            if a == 0.0 && b == 0.0 {
                continue;
            }
            // (a line of zeros adds nothing, under weights that are numbers)
            if empty && a - a == 0.0 && b - b == 0.0 {
                continue;
            }
            let gr = out.add(k * 2 * n);
            let gi = gr.add(n);
            for i in 0..n {
                *gr.add(i) += a * *ur.add(i) - b * *ui.add(i);
                *gi.add(i) += a * *ui.add(i) + b * *ur.add(i);
            }
        }
    }
}

/// An n by n array turned about its diagonal into another, in 32 by 32 blocks (transposeSq).
#[no_mangle]
pub unsafe extern "C" fn transpose(src: *const f64, dst: *mut f64, n: usize) {
    const T: usize = 32;
    let mut j0 = 0;
    while j0 < n {
        let j1 = if j0 + T < n { j0 + T } else { n };
        let mut i0 = 0;
        while i0 < n {
            let i1 = if i0 + T < n { i0 + T } else { n };
            for j in j0..j1 {
                for i in i0..i1 {
                    *dst.add(i * n + j) = *src.add(j * n + i);
                }
            }
            i0 += T;
        }
        j0 += T;
    }
}

/// popStats2's sums over the grid, into out: power's sum, the first and second moments' sums, the peak, and the s
/// component's own sum (re2 0: a scalar field, whose s sum is left 0). The JavaScript's order, one sample at a time.
#[no_mangle]
pub unsafe extern "C" fn stats2(re: *const f64, im: *const f64, re2: *const f64, im2: *const f64, n: usize, dx: f64, dy: f64, out: *mut f64) {
    let (mut p, mut mx, mut my, mut mxx, mut myy, mut peak, mut ps) = (0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64);
    let vec = !re2.is_null();
    let half = (n / 2) as f64;
    for j in 0..n {
        let y = (j as f64 - half) * dy;
        for i in 0..n {
            let o = j * n + i;
            let a = *re.add(o);
            let b = *im.add(o);
            let mut v = a * a + b * b;
            if vec {
                let c = *re2.add(o);
                let d = *im2.add(o);
                v += c * c + d * d;
            }
            let x = (i as f64 - half) * dx;
            p += v;
            mx += v * x;
            my += v * y;
            mxx += v * x * x;
            myy += v * y * y;
            if v > peak {
                peak = v;
            }
        }
    }
    if vec {
        for o in 0..n * n {
            let a = *re.add(o);
            let b = *im.add(o);
            ps += a * a + b * b;
        }
    }
    *out = p;
    *out.add(1) = mx;
    *out.add(2) = my;
    *out.add(3) = mxx;
    *out.add(4) = myy;
    *out.add(5) = peak;
    *out.add(6) = ps;
}

/// field2Slope along both axes at once: the steepest phase step between neighbours that runs on over the next step
/// too (rad a sample spacing, over dx and dy), where both have light. out: [along x, along y]. last: n of scratch (the
/// step before, a column, for the y scan, which goes over the grid row by row as the x scan does). Each axis's answer
/// is the greatest of the same terms the JavaScript takes, and so the same number whatever order they come in.
#[no_mangle]
pub unsafe extern "C" fn slope2(re: *const f64, im: *const f64, re2: *const f64, im2: *const f64, n: usize, dx: f64, dy: f64, last: *mut f64, out: *mut f64) {
    let vec = !re2.is_null();
    let mut pk = 0.0f64;
    for o in 0..n * n {
        let a = *re.add(o);
        let b = *im.add(o);
        let mut v = a * a + b * b;
        if vec {
            let c = *re2.add(o);
            let d = *im2.add(o);
            v += c * c + d * d;
        }
        if v > pk {
            pk = v;
        }
    }
    let floor = 1e-8 * pk;
    let (mut gx, mut gy) = (0.0f64, 0.0f64);
    for comp in 0..(if vec { 2 } else { 1 }) {
        let (r, q) = if comp == 0 { (re, im) } else { (re2, im2) };
        for i in 0..n {
            *last.add(i) = -1.0;
        }
        for j in 0..n {
            let row = j * n;
            let mut lx = -1.0f64;
            let mut pa = { let a = *r.add(row); let b = *q.add(row); a * a + b * b };
            for i in 0..n {
                let o = row + i;
                let (ur, ui) = (*r.add(o), *q.add(o));
                let a = pa;
                // along x: step i of row j (rows and steps short of the last, as the JavaScript's)
                if i + 1 < n {
                    let (vr, vi) = (*r.add(o + 1), *q.add(o + 1));
                    let b = vr * vr + vi * vi;
                    pa = b;
                    if j + 1 < n {
                        if a < floor || b < floor {
                            lx = -1.0;
                        } else {
                            let cr = vi * ur - vr * ui;
                            let dt = vr * ur + vi * ui;
                            let ub = if dt > 0.0 { cr.abs() / dt * 1.000001 } else { f64::INFINITY };
                            if ub / dx <= gx {
                                lx = ub;
                            } else {
                                let dph = js_atan2(cr, dt).abs();
                                if lx >= 0.0 {
                                    let m = (if dph < lx { dph } else { lx }) / dx;
                                    if m > gx {
                                        gx = m;
                                    }
                                }
                                lx = dph;
                            }
                        }
                    }
                }
                // along y: step j of column i
                if j + 1 < n && i + 1 < n {
                    let (vr, vi) = (*r.add(o + n), *q.add(o + n));
                    let b = vr * vr + vi * vi;
                    let ly = last.add(i);
                    if a < floor || b < floor {
                        *ly = -1.0;
                    } else {
                        let cr = vi * ur - vr * ui;
                        let dt = vr * ur + vi * ui;
                        let ub = if dt > 0.0 { cr.abs() / dt * 1.000001 } else { f64::INFINITY };
                        if ub / dy <= gy {
                            *ly = ub;
                        } else {
                            let dph = js_atan2(cr, dt).abs();
                            if *ly >= 0.0 {
                                let m = (if dph < *ly { dph } else { *ly }) / dy;
                                if m > gy {
                                    gy = m;
                                }
                            }
                            *ly = dph;
                        }
                    }
                }
            }
        }
    }
    *out = gx;
    *out.add(1) = gy;
}

/// The light's spectrum along one axis, summed over the lines across it (the surface step's M2): each line times the
/// phase factor (c, s by sample), transformed, its power added into p. lr, li: a line's scratch.
#[no_mangle]
pub unsafe extern "C" fn spec_power(r: *const f64, q: *const f64, n: usize, along_y: u32, c: *const f64, s: *const f64, p: *mut f64, lr: *mut f64, li: *mut f64, tw: *const f64, rev: *const u32) {
    for j in 0..n {
        for i in 0..n {
            let o = if along_y != 0 { i * n + j } else { j * n + i };
            let a = *r.add(o);
            let b = *q.add(o);
            *lr.add(i) = a * *c.add(i) - b * *s.add(i);
            *li.add(i) = a * *s.add(i) + b * *c.add(i);
        }
        cdft(lr, li, n, tw, rev, -1.0);
        for m in 0..n {
            let a = *lr.add(m);
            let b = *li.add(m);
            *p.add(m) += a * a + b * b;
        }
    }
}

/// field2Fill's sums for one component: the power's marginals along each axis (mx, my) and its spectra's from every
/// hop-th row and column (sx, sy). a, b: a line's scratch.
#[no_mangle]
pub unsafe extern "C" fn fill_sums(r: *const f64, q: *const f64, n: usize, hop: usize, mx: *mut f64, my: *mut f64, sx: *mut f64, sy: *mut f64, a: *mut f64, b: *mut f64, tw: *const f64, rev: *const u32) {
    for j in 0..n {
        for i in 0..n {
            let o = j * n + i;
            let u = *r.add(o);
            let v = *q.add(o);
            let p = u * u + v * v;
            *mx.add(i) += p;
            *my.add(j) += p;
        }
    }
    let mut j = hop >> 1;
    while j < n {
        // (a row of zeros has no spectrum to add)
        if line_empty(r.add(j * n), q.add(j * n), n) {
            j += hop;
            continue;
        }
        for i in 0..n {
            let g = if i & 1 != 0 { -1.0 } else { 1.0 };
            let o = j * n + i;
            *a.add(i) = *r.add(o) * g;
            *b.add(i) = *q.add(o) * g;
        }
        fft(a, b, n, tw, rev, -1.0);
        for i in 0..n {
            let u = *a.add(i);
            let v = *b.add(i);
            *sx.add(i) += u * u + v * v;
        }
        j += hop;
    }
    let mut i = hop >> 1;
    while i < n {
        let mut any = false;
        for j in 0..n {
            let g = if j & 1 != 0 { -1.0 } else { 1.0 };
            let o = j * n + i;
            *a.add(j) = *r.add(o) * g;
            *b.add(j) = *q.add(o) * g;
            any |= *a.add(j) != 0.0 || *b.add(j) != 0.0;
        }
        // (nor has a column of zeros)
        if !any {
            i += hop;
            continue;
        }
        fft(a, b, n, tw, rev, -1.0);
        for j in 0..n {
            let u = *a.add(j);
            let v = *b.add(j);
            *sy.add(j) += u * u + v * v;
        }
        i += hop;
    }
}

// ---------------------------------------------------------------------------------------------------------------
// The surface step's loop over samples (popSurface2 in engines/field2d.js) under a polarised field, for the surfaces
// it is written for (see surfaceLoop in engines/field-wasm.js, which lays out P): the ray through the face as
// engines/phase-screen.js traces it, in the plane or out of it, the sample's own direction and polarisation, the
// rim, a mask's edge check, the phase and the sums. What the page alone can give is called back: the browser's own
// cos, sin and hypot (so every number is the JavaScript loop's), a mask's formula, a coating's coefficients, an
// outline that is not a circle.
// ---------------------------------------------------------------------------------------------------------------
#[link(wasm_import_module = "env")]
extern "C" {
    fn js_cos(x: f64) -> f64;
    fn js_sin(x: f64) -> f64;
    fn js_hypot2(a: f64, b: f64) -> f64;
    fn js_hypot3(a: f64, b: f64, c: f64) -> f64;
    fn js_atan2(y: f64, x: f64) -> f64;
    fn mask_amp(u: f64, v: f64) -> f64;
    fn mask_delay(u: f64, v: f64) -> f64;
    /// maskFootprint the long way at (u, v): 1 and its three numbers at `out`, or 0
    fn mask_foot(u: f64, v: f64, du: f64, dv: f64, out: *mut f64) -> i32;
    fn mask_resets(u0: f64, v0: f64, u1: f64, v1: f64) -> f64;
    /// the face's outline, as the distance inside it (a part's maskMargin)
    fn edge_fn(u: f64, v: f64) -> f64;
    /// the face's s and p coefficients at this cosine and place: four numbers at `out`
    fn pol_coef(ci: f64, u: f64, v: f64, out: *mut f64);
    /// the page's own trace of the sample's ray, for a face this loop has no ray for: its eighteen numbers at `out`,
    /// and whether it met the face
    fn trace_js(x: f64, y: f64, out: *mut f64) -> i32;
}
#[inline(always)]
fn sqrt(x: f64) -> f64 { f64x2_extract_lane::<0>(f64x2_sqrt(f64x2_splat(x))) }
#[inline(always)]
fn floor(x: f64) -> f64 { f64x2_extract_lane::<0>(f64x2_floor(f64x2_splat(x))) }
#[inline(always)]
fn abs(x: f64) -> f64 { f64x2_extract_lane::<0>(f64x2_abs(f64x2_splat(x))) }
// Math.max and Math.min of two numbers (a NaN gives NaN)
#[inline(always)]
fn max(a: f64, b: f64) -> f64 { if a != a || b != b { f64::NAN } else if a > b { a } else { b } }
#[inline(always)]
fn min(a: f64, b: f64) -> f64 { if a != a || b != b { f64::NAN } else if a < b { a } else { b } }
// Math.round: the nearest whole number, a half going up
#[inline(always)]
fn round(x: f64) -> f64 { let f = floor(x); if x - f >= 0.5 { f + 1.0 } else { f } }
#[inline(always)]
fn wrap(d: f64) -> f64 { d - round(d) }
// JavaScript's a || b for numbers
#[inline(always)]
fn or(a: f64, b: f64) -> f64 { if a != 0.0 && a == a { a } else { b } }
const PI: f64 = core::f64::consts::PI;

const EDGE_K: f64 = 16.0;
const EDGE_SUB: f64 = 128.0;
const EDGE_J: f64 = 16.0;
const EDGE_NU: f64 = 0.75;
#[inline(always)]
unsafe fn edge_step(t: f64, tab: *const f64, ntab: usize) -> f64 {
    if t <= -EDGE_K { return 0.0; }
    if t >= EDGE_K { return 1.0; }
    let f = (t + EDGE_K) * EDGE_SUB;
    let i = min(floor(f), (ntab - 2) as f64);
    let q = f - i;
    let i = i as usize;
    *tab.add(i) + q * (*tab.add(i + 1) - *tab.add(i))
}
#[inline(always)]
unsafe fn edge_ripple(t: f64) -> f64 {
    if t <= -EDGE_J || t >= EDGE_J { return 0.0; }
    let c = js_cos(0.5 * PI * t / EDGE_J);
    let c2 = c * c;
    c2 * c2 * js_cos(PI * EDGE_NU * t)
}
#[inline(always)]
fn phi_exact(k: f64, irx: f64, iry: f64, x: f64, y: f64) -> f64 {
    let s = x * x * irx + y * y * iry;
    if irx * iry >= 0.0 {
        let irm = 0.5 * (irx + iry);
        return -k * s / (1.0 + sqrt(max(0.0, 1.0 + irm * s)));
    }
    let one = |ir: f64, u: f64| -k * ir * u * u / (1.0 + sqrt(max(0.0, 1.0 + ir * ir * u * u)));
    one(irx, x) + one(iry, y)
}
#[inline(always)]
fn phi_par(k: f64, irx: f64, iry: f64, x: f64, y: f64) -> f64 { -0.5 * k * (x * x * irx + y * y * iry) }
#[inline(always)]
fn dot3(a0: f64, a1: f64, a2: f64, b0: f64, b1: f64, b2: f64) -> f64 { a0 * b0 + a1 * b1 + a2 * b2 }

/// A face's figure (core/sag.js sagR2 by way of rawSag, and core/geometry.js rawDsag), from 26 numbers:
/// c, k, a2, the count of even terms and ten of them, whether it has odd terms, their count and ten of them.
#[inline(always)]
unsafe fn raw_sag(s: *const f64, y: f64) -> f64 {
    let (c, k, a2) = (*s, *s.add(1), *s.add(2));
    let r2 = y * y;
    let mut v = 0.0f64;
    if c != 0.0 && c == c {
        let arg = 1.0 - (1.0 + k) * c * c * r2;
        v = c * r2 / (1.0 + sqrt(max(0.0, arg)));
    }
    if a2 != 0.0 && a2 == a2 { v += a2 * r2; }
    let na = *s.add(3) as usize;
    let mut p = r2 * r2;
    for j in 0..na { v += *s.add(4 + j) * p; p *= r2; }
    if *s.add(14) != 0.0 {
        let r = sqrt(r2);
        let mut q = r;
        let no = *s.add(15) as usize;
        for j in 0..no { v += *s.add(16 + j) * q; q *= r; }
    }
    v
}
#[inline(always)]
unsafe fn raw_dsag(s: *const f64, y: f64) -> f64 {
    let (c, k, a2) = (*s, *s.add(1), *s.add(2));
    let y2 = y * y;
    let mut v = 0.0f64;
    if c != 0.0 {
        let arg = 1.0 - (1.0 + k) * c * c * y2;
        v = c * y / sqrt(max(1e-12, arg));
    }
    v += 2.0 * a2 * y;
    let na = *s.add(3) as usize;
    let mut p = y2 * y;
    for j in 0..na { v += (4.0 + 2.0 * j as f64) * *s.add(4 + j) * p; p *= y2; }
    if *s.add(14) != 0.0 {
        let r = abs(y);
        let sg = if y < -1e-12 { -1.0 } else if y > 1e-12 { 1.0 } else { 0.0 };
        let mut q = 1.0f64;
        let no = *s.add(15) as usize;
        for j in 0..no { v += (j as f64 + 1.0) * *s.add(16 + j) * q * sg; q *= r; }
    }
    v
}
/// the sag and its slopes at (u, lz): phase-screen.js sagAt
#[inline(always)]
unsafe fn sag_at(flat: bool, cyl: u32, s: *const f64, cs: *const f64, sag0: f64, u: f64, lz: f64) -> (f64, f64, f64) {
    if cyl == 2 { return (raw_sag(cs, lz), 0.0, raw_dsag(cs, lz)); }
    if cyl == 1 { if flat { return (0.0, 0.0, 0.0); } return (raw_sag(s, u) - sag0, raw_dsag(s, u), 0.0); }
    let rho = sqrt(u * u + lz * lz);
    if flat { return (0.0, 0.0, 0.0); }
    let sp = raw_dsag(s, rho);
    (raw_sag(s, rho) - sag0, if rho > 0.0 { sp * u / rho } else { 0.0 }, if rho > 0.0 { sp * lz / rho } else { 0.0 })
}

/// a round edge of radius big_r about (o, 0), as the samples can carry it: the step and the ripple (roundEdge)
#[inline(always)]
unsafe fn round_edge(u: f64, v: f64, big_r: f64, o: f64, pus: f64, pvs: f64, pxs: f64, tab: *const f64, ntab: usize) -> (f64, f64) {
    let du = u - o;
    let rho = js_hypot2(du, v);
    let au = abs(du) * pus;
    let av = abs(v) * pvs;
    let de = if rho > 0.0 { max(au, av) / rho } else { pxs };
    let m = edge_step((big_r - rho) / de, tab, ntab) + edge_step((big_r + rho) / de, tab, ntab) - 1.0;
    let q = edge_ripple((big_r - rho) / (if rho > 0.0 { (au + av) / rho } else { pxs }));
    (m, q)
}

/// P: the step's numbers. F: the field in, four arrays of n*n; O: the field out, four more, and EM, EQ; rows: the
/// mask's rows, six arrays of n (nine with the slits'), then a number for each block of four by four samples; res: the sums out.
#[no_mangle]
pub unsafe extern "C" fn surface_loop(p: *const f64, n: usize, fre: *const f64, fim: *const f64, fre2: *const f64, fim2: *const f64,
    ore: *mut f64, oim: *mut f64, ore2: *mut f64, oim2: *mut f64, em: *mut f64, eq: *mut f64, rows: *mut f64, tab: *const f64, ntab: usize, res: *mut f64, slit: *const f64) {
    let g = |k: usize| *p.add(k);
    let (fdx, fdy, axd, ayd, ax_m, ay_m, dark_in, peak_in) = (g(0), g(1), g(2), g(3), g(4), g(5), g(6), g(7));
    let (h0, h1, h2, di0, di1, di2, do0, do1, do2) = (g(8), g(9), g(10), g(11), g(12), g(13), g(14), g(15), g(16));
    let (xi0, xi1, xi2, yi0, yi1, yi2) = (g(17), g(18), g(19), g(20), g(21), g(22));
    let (xo0, xo1, xo2, yo0, yo1, yo2) = (g(23), g(24), g(25), g(26), g(27), g(28));
    let (inv_rx, inv_ry, fox, foy, fc, fs, sz, zel) = (g(29), g(30), g(31), g(32), g(33), g(34), g(35), g(36));
    let (n1t, n2t, d_ref, y_off, sag0) = (g(37), g(38), g(39), g(40), g(41));
    let (lam0, semi, pix, cth, a_ax, a_ay, k0, k1, k2) = (g(42), g(43), g(44), g(45), g(46), g(47), g(48), g(49), g(50));
    let (bx, by, irxi, iryi, irxo, iryo, cx, cy, gg) = (g(51), g(52), g(53), g(54), g(55), g(56), g(57), g(58), g(59));
    let (sph_xi, qx0, sph_yi, qy0) = (g(60) != 0.0, g(61), g(62) != 0.0, g(63));
    let (iv0, iv1, iv2, iu0, iu1, iu2) = (g(64), g(65), g(66), g(67), g(68), g(69));
    let (ov0, ov1, ov2, ou0, ou1, ou2) = (g(70), g(71), g(72), g(73), g(74), g(75));
    let (ci0, ci1, ci2, sgi, sgo) = (g(76), g(77), g(78), g(79), g(80));
    let (c_a, c_d, semi_finite) = (g(81), g(82), g(83) != 0.0);
    let (three_d, bend, flat, cyl) = (g(84) != 0.0, g(85) as u32, g(86) != 0.0, g(87) as u32);
    let (has_mask, has_margin, traced, pol_kind, has_ai) = (g(88) != 0.0, g(89) != 0.0, g(90) != 0.0, g(91) as u32, g(92) != 0.0);
    let (ai0, ai1, ai2, ai3) = (g(93), g(94), g(95), g(96));
    let has_g3 = g(97) != 0.0;
    let (gc0, gc1, gc2, gx0, gx1, gx2, gy0, gy1, gy2) = (g(98), g(99), g(100), g(101), g(102), g(103), g(104), g(105), g(106));
    let (mode_r, refr, n1f, n2f) = (g(107) != 0.0, g(108) != 0.0, g(109), g(110));
    let swapped = g(119) != 0.0;
    let (by_page, gk, gsign, ramp_on, rk) = (g(172) != 0.0, g(173), g(174), g(175) != 0.0, g(176));
    let (stop, shape, st_a, st_o, st_b, st_h, st_side, nslit) = (g(177) != 0.0, g(178) as u32, g(179), g(180), g(181), g(182), g(183), g(184));
    let has_slits = nslit >= 0.0;
    let nslit = if has_slits { nslit as usize } else { 0 };
    // (a stop's slits depend on u alone: worked out once for each u, which a flat stop met square repeats down every column)
    let (sl_u, sl_m, sl_q) = (rows.add(6 * n), rows.add(7 * n), rows.add(8 * n));
    for i in 0..n { *sl_u.add(i) = f64::NAN; }
    let mut rb = [0.0f64; 18];
    let sg_s = p.add(120);
    let sg_c = p.add(146);
    let (exix, exiy, exox, exoy) = (-di1, di0, -do1, do0);
    let nn = n * n;
    let nh = (n / 2) as f64;
    for o in 0..nn { *ore.add(o) = 0.0; *oim.add(o) = 0.0; *ore2.add(o) = 0.0; *oim2.add(o) = 0.0; *em.add(o) = 1.0; *eq.add(o) = 0.0; }
    // the mask's rows (maskRows): by column the row above's u, v, centre pair and lower side's pair; the sample before
    let (su, sv, sa, sd, sla, sld) = (rows, rows.add(n), rows.add(2 * n), rows.add(3 * n), rows.add(4 * n), rows.add(5 * n));
    for i in 0..n { *su.add(i) = f64::NAN; }
    let (mut spu, mut spv, mut spd, mut sra, mut srd) = (f64::NAN, 0.0f64, 0.0f64, 0.0f64, 0.0f64);
    let (mut p_u, mut p_f, mut p_fe, mut p_area, mut p_amp, mut e_a, mut e_b, mut e_c) = (0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64);
    let (mut steep, mut em_used) = (0.0f64, 0.0f64);
    let pus = axd / (a_ax * cth);
    let pvs = ayd / a_ay;
    let pxs = max(pus, pvs);
    let mut fp = [0.0f64; 3];
    let mut cf = [0.0f64; 4];
    let mut pm = [0.0f64; 8];
    if pol_kind == 2 { for k in 0..8 { pm[k] = g(111 + k); } }
    let edge_of = |u: f64, v: f64| if has_margin { edge_fn(u, v) } else { semi - js_hypot2(u, v) };
    // The brightest sample of the field in, in each block of four by four (after the rows' nine arrays): most of a grid
    // is dark, and a sample out whose sixteen neighbours in are all dark enough is dark too, without being worked out.
    // The interpolation's weights along an axis add up, without their signs, to 1.25 at most, so each of the four
    // components is at most 1.5625 times its largest neighbour, and the sample's light at most 9.77 times the
    // brightest neighbour's: under 16 times is certain. (A block with a number that is not one counts as bright.)
    let nb = (n + 3) / 4;
    let bm = rows.add(9 * n);
    for b in 0..nb * nb { *bm.add(b) = 0.0; }
    for j in 0..n {
        let row = j * n;
        let brow = (j >> 2) * nb;
        for i in 0..n {
            let o = row + i;
            let (a, b, c, d) = (*fre.add(o), *fim.add(o), *fre2.add(o), *fim2.add(o));
            let v = a * a + b * b + c * c + d * d;
            let at = bm.add(brow + (i >> 2));
            if v != v { *at = f64::INFINITY; } else if v > *at { *at = v; }
        }
    }
    for j in 0..n {
        let y0j = (j as f64 - nh) * ayd / ay_m;
        let (mut prev_ok, mut prev, mut prev_edge, mut prev_uv, mut pu0, mut pv0, mut prev_big) = (false, 0.0f64, false, false, 0.0f64, 0.0f64, false);
        for i in 0..n {
            let mut x = (i as f64 - nh) * axd / ax_m;
            let mut y = y0j;
            if has_ai { let xo = (i as f64 - nh) * axd; let yo = (j as f64 - nh) * ayd; x = ai0 * xo + ai1 * yo; y = ai2 * xo + ai3 * yo; }
            // (dark for certain, by its neighbours' blocks: as the dark sample below, with nothing worked out)
            {
                let ixf = floor(x / fdx + nh);
                let iyf = floor(y / fdy + nh);
                if !(ixf < 1.0 || iyf < 1.0 || ixf > (n as f64 - 3.0) || iyf > (n as f64 - 3.0)) && ixf == ixf && iyf == iyf {
                    let (ix, iy) = (ixf as usize, iyf as usize);
                    let (b0, b1, r0b, r1b) = ((ix - 1) >> 2, (ix + 2) >> 2, ((iy - 1) >> 2) * nb, ((iy + 2) >> 2) * nb);
                    let mut m = *bm.add(r0b + b0);
                    let m1 = *bm.add(r0b + b1); if m1 > m { m = m1; }
                    let m2 = *bm.add(r1b + b0); if m2 > m { m = m2; }
                    let m3 = *bm.add(r1b + b1); if m3 > m { m = m3; }
                    if 16.0 * m <= dark_in { prev_ok = false; continue; }
                }
            }
            // interp2g (its values are interp2v's)
            let (mut ur, mut ui, mut vr, mut vi) = (0.0f64, 0.0f64, 0.0f64, 0.0f64);
            let (mut dx0, mut dx1, mut dx2, mut dx3, mut dy0, mut dy1, mut dy2, mut dy3) = (0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64);
            {
                let fx = x / fdx + nh;
                let fy = y / fdy + nh;
                let ixf = floor(fx);
                let iyf = floor(fy);
                if !(ixf < 1.0 || iyf < 1.0 || ixf > (n as f64 - 3.0) || iyf > (n as f64 - 3.0)) && ixf == ixf && iyf == iyf {
                    let tx = fx - ixf;
                    let ty = fy - iyf;
                    let x0 = ((-tx + 2.0) * tx - 1.0) * tx / 2.0; let x1 = (((3.0 * tx - 5.0) * tx) * tx + 2.0) / 2.0; let x2 = ((-3.0 * tx + 4.0) * tx + 1.0) * tx / 2.0; let x3 = ((tx - 1.0) * tx * tx) / 2.0;
                    let y0 = ((-ty + 2.0) * ty - 1.0) * ty / 2.0; let y1 = (((3.0 * ty - 5.0) * ty) * ty + 2.0) / 2.0; let y2 = ((-3.0 * ty + 4.0) * ty + 1.0) * ty / 2.0; let y3 = ((ty - 1.0) * ty * ty) / 2.0;
                    let u0 = ((-3.0 * tx + 4.0) * tx - 1.0) / 2.0; let u1 = (9.0 * tx - 10.0) * tx / 2.0; let u2 = ((-9.0 * tx + 8.0) * tx + 1.0) / 2.0; let u3 = (3.0 * tx - 2.0) * tx / 2.0;
                    let v0 = ((-3.0 * ty + 4.0) * ty - 1.0) / 2.0; let v1 = (9.0 * ty - 10.0) * ty / 2.0; let v2 = ((-9.0 * ty + 8.0) * ty + 1.0) / 2.0; let v3 = (3.0 * ty - 2.0) * ty / 2.0;
                    let wy = [y0, y1, y2, y3];
                    let wv = [v0, v1, v2, v3];
                    let mut o = (iyf as usize - 1) * n + ixf as usize - 1;
                    let (mut r, mut q, mut r2, mut q2) = (0.0f64, 0.0f64, 0.0f64, 0.0f64);
                    let (mut ar, mut ai, mut ar2, mut ai2, mut br, mut bi, mut br2, mut bi2) = (0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64);
                    for b in 0..4 {
                        let (f0, f1, f2, f3) = (*fre.add(o), *fre.add(o + 1), *fre.add(o + 2), *fre.add(o + 3));
                        let (g0, g1, g2, g3) = (*fim.add(o), *fim.add(o + 1), *fim.add(o + 2), *fim.add(o + 3));
                        let (p0, p1, p2, p3) = (*fre2.add(o), *fre2.add(o + 1), *fre2.add(o + 2), *fre2.add(o + 3));
                        let (q0, q1, q2_, q3) = (*fim2.add(o), *fim2.add(o + 1), *fim2.add(o + 2), *fim2.add(o + 3));
                        let (mut rr, mut ri, mut qr, mut qi) = (0.0f64, 0.0f64, 0.0f64, 0.0f64);
                        rr += x0 * f0; ri += x0 * g0; qr += x0 * p0; qi += x0 * q0;
                        rr += x1 * f1; ri += x1 * g1; qr += x1 * p1; qi += x1 * q1;
                        rr += x2 * f2; ri += x2 * g2; qr += x2 * p2; qi += x2 * q2_;
                        rr += x3 * f3; ri += x3 * g3; qr += x3 * p3; qi += x3 * q3;
                        let wb = wy[b];
                        let vb = wv[b];
                        r += wb * rr; q += wb * ri; r2 += wb * qr; q2 += wb * qi;
                        br += vb * rr; bi += vb * ri; br2 += vb * qr; bi2 += vb * qi;
                        ar += wb * (u0 * f0 + u1 * f1 + u2 * f2 + u3 * f3); ai += wb * (u0 * g0 + u1 * g1 + u2 * g2 + u3 * g3);
                        ar2 += wb * (u0 * p0 + u1 * p1 + u2 * p2 + u3 * p3); ai2 += wb * (u0 * q0 + u1 * q1 + u2 * q2_ + u3 * q3);
                        o += n;
                    }
                    ur = r; ui = q; vr = r2; vi = q2;
                    dx0 = ar / fdx; dx1 = ai / fdx; dx2 = ar2 / fdx; dx3 = ai2 / fdx;
                    dy0 = br / fdy; dy1 = bi / fdy; dy2 = br2 / fdy; dy3 = bi2 / fdy;
                }
            }
            let uu = ur * ur + ui * ui + vr * vr + vi * vi;
            if uu <= dark_in { prev_ok = false; continue; }
            p_u += uu;
            // the ray through the sample (popScreen's trace, or popScreen3's)
            let (mut ok, r0, r1, r2v, r3, r5, r6, r7, r17, dx, dy, dz, nw0, nw1, nw2, wx, wyy, wz): (bool, f64, f64, f64, f64, f64, f64, f64, f64, f64, f64, f64, f64, f64, f64, f64, f64, f64);
            if by_page {
                if trace_js(x, y, rb.as_mut_ptr()) == 0 { prev_ok = false; continue; }
                ok = true;
                r0 = rb[0]; r1 = rb[1]; r2v = rb[2]; r3 = rb[3]; r5 = rb[5]; r6 = rb[6]; r7 = rb[7]; r17 = rb[17];
                dx = rb[8]; dy = rb[9]; dz = rb[10]; nw0 = rb[11]; nw1 = rb[12]; nw2 = rb[13]; wx = rb[14]; wyy = rb[15]; wz = rb[16];
            } else {
                let t = {
            let (tx_, ty_) = if swapped { (y, x) } else { (x, y) };
            let (xw, yw, zw, mut dx, mut dy, mut dz): (f64, f64, f64, f64, f64, f64);
            if three_d {
                xw = h0 + tx_ * xi0 + ty_ * yi0; yw = h1 + tx_ * xi1 + ty_ * yi1; zw = h2 + tx_ * xi2 + ty_ * yi2;
                dx = di0 + tx_ * inv_rx * xi0 + ty_ * inv_ry * yi0; dy = di1 + tx_ * inv_rx * xi1 + ty_ * inv_ry * yi1; dz = di2 + tx_ * inv_rx * xi2 + ty_ * inv_ry * yi2;
            } else {
                xw = h0 + tx_ * exix; yw = h1 + tx_ * exiy; zw = ty_;
                dx = di0 + tx_ * inv_rx * exix; dy = di1 + tx_ * inv_rx * exiy; dz = ty_ * inv_ry;
            }
            let dl = sqrt(dx * dx + dy * dy + dz * dz);
            dx /= dl; dy /= dl; dz /= dl;
            let ox = xw - fox;
            let oy = yw - foy;
            let px = ox * fc + oy * fs - sz;
            let py = -ox * fs + oy * fc;
            let pz = if three_d { zw - zel } else { zw };
            let ldx = if three_d { dx * fc + dy * fs - 0.0 } else { dx * fc + dy * fs };
            let ldy = -dx * fs + dy * fc;
            let ldz = dz;
            let mut t = 0.0f64;
            let mut ok_n = true;
            for it in 0..40 {
                let ly = py + t * ldy;
                let lz = pz + t * ldz;
                let (s_s, s_y, s_z) = sag_at(flat, cyl, sg_s, sg_c, sag0, ly + y_off, lz);
                let gq = px + t * ldx - s_s;
                let gp = ldx - (s_y * ldy + s_z * ldz);
                if !(abs(gp) > 1e-12) { ok_n = false; break; }
                let dt = -gq / gp;
                t += dt;
                if abs(dt) < 1e-13 * (1.0 + abs(t)) { break; }
                if it == 39 { ok_n = false; }
            }
            let lost = !(t - t == 0.0);
            let ly = py + t * ldy;
            let lz = pz + t * ldz;
            let (_, s_y, s_z) = sag_at(flat, cyl, sg_s, sg_c, sag0, ly + y_off, lz);
            let (mut ex, mut ey, mut ez) = (ldx, ldy, ldz);
            let (mut nx, mut ny, mut nz) = (1.0f64, -s_y, -s_z);
            { let nl = sqrt(nx * nx + ny * ny + nz * nz); nx /= nl; ny /= nl; nz /= nl; }
            if bend == 3 {
                ey = ldy + gk; ez = ldz;
                let kk = 1.0 - ey * ey - ez * ez;
                if kk < 0.0 { ok_n = false; }
                ex = gsign * (if ldx < 0.0 { -1.0 } else { 1.0 }) * sqrt(max(0.0, kk));
            } else if bend != 0 {
                let mut c = -(ldx * nx + ldy * ny + ldz * nz);
                if c < 0.0 { nx = -nx; ny = -ny; nz = -nz; c = -c; }
                if bend == 1 { ex = ldx + 2.0 * c * nx; ey = ldy + 2.0 * c * ny; ez = ldz + 2.0 * c * nz; }
                else {
                    let eta = n1t / n2t;
                    let k = 1.0 - eta * eta * (1.0 - c * c);
                    if k < 0.0 { ok_n = false; }
                    let m = eta * c - sqrt(max(0.0, k));
                    ex = eta * ldx + m * nx; ey = eta * ldy + m * ny; ez = eta * ldz + m * nz;
                }
            }
            let wxn = ex * fc - ey * fs;
            let wyn = ex * fs + ey * fc;
            let wzn = ez;
            let (nn0, nn1, nn2) = (nx * fc - ny * fs, nx * fs + ny * fc, nz);
            let pxw = xw + t * dx;
            let pyw = yw + t * dy;
            let pzw = zw + t * dz;
            let (r1n, r2n, t2): (f64, f64, f64);
            if three_d {
                let den = wxn * do0 + wyn * do1 + wzn * do2;
                t2 = ((h0 - pxw) * do0 + (h1 - pyw) * do1 + (h2 - pzw) * do2) / or(den, 1e-30);
                let e0 = pxw + t2 * wxn - h0;
                let e1 = pyw + t2 * wyn - h1;
                let e2 = pzw + t2 * wzn - h2;
                r1n = e0 * xo0 + e1 * xo1 + e2 * xo2;
                r2n = e0 * yo0 + e1 * yo1 + e2 * yo2;
            } else {
                let den = wxn * do0 + wyn * do1;
                t2 = ((h0 - pxw) * do0 + (h1 - pyw) * do1) / or(den, 1e-30);
                let e0 = pxw + t2 * wxn - h0;
                let e1 = pyw + t2 * wyn - h1;
                r1n = e0 * exox + e1 * exoy;
                r2n = pzw + t2 * wzn;
            }
            let mut r0n = n1t * t + n2t * t2;
            let mut r5n = 1.0f64;
            let mut r17n = 0.0f64;
            if has_mask {
                r5n = if c_a == c_a { c_a } else { mask_amp(ly, lz) };
                r17n = if c_d == c_d { c_d } else { mask_delay(ly, lz) };
                r0n += (r17n - d_ref) * lam0;
            } else if ramp_on {
                // a grating's phase ramp, as the mask machinery carries it
                r17n = rk * ly;
                r0n += (r17n - d_ref) * lam0;
            }
            let r3n = if has_margin { edge_fn(ly, lz) } else { semi - sqrt(ly * ly + lz * lz) };
                (ok_n, r0n, r1n, r2n, r3n, r5n, ly, lz, r17n, dx, dy, dz, nn0, nn1, nn2, wxn, wyn, wzn, lost)
                };
                ok = t.0; r0 = t.1; r1 = t.2; r2v = t.3; r3 = t.4; r5 = t.5; r6 = t.6; r7 = t.7; r17 = t.8;
                dx = t.9; dy = t.10; dz = t.11; nw0 = t.12; nw1 = t.13; nw2 = t.14; wx = t.15; wyy = t.16; wz = t.17;
                if t.18 { prev_ok = false; continue; }
            }
            let _ = &mut ok;
            // the sample's polarisation across the face: its own direction from the slope of its phase
            if pol_kind != 2 {
                let (mut d0, mut d1, mut d2) = (dx, dy, dz);
                let (mut e0, mut e1, mut e2) = (wx, wyy, wz);
                if uu > 1e-12 * peak_in {
                    let gx = (ur * dx1 - ui * dx0 + vr * dx3 - vi * dx2) / uu + (if sph_xi { -k1 * x / qx0 } else { 0.0 });
                    let gy = (ur * dy1 - ui * dy0 + vr * dy3 - vi * dy2) / uu + (if sph_yi { -k1 * y / qy0 } else { 0.0 });
                    let tx = -gx / k1;
                    let ty = -gy / k1;
                    if has_g3 { d0 = gc0 + tx * gx0 + ty * gy0; d1 = gc1 + tx * gx1 + ty * gy1; d2 = gc2 + tx * gx2 + ty * gy2; }
                    else { d0 = ci0 + tx * -ci1; d1 = ci1 + tx * ci0; d2 = ty; }
                    let l = js_hypot3(d0, d1, d2);
                    d0 /= l; d1 /= l; d2 /= l;
                    let (mut m0, mut m1, mut m2) = (nw0, nw1, nw2);
                    let mut c = -(d0 * m0 + d1 * m1 + d2 * m2);
                    if c < 0.0 { m0 = -m0; m1 = -m1; m2 = -m2; c = -c; }
                    if mode_r { e0 = d0 + 2.0 * c * m0; e1 = d1 + 2.0 * c * m1; e2 = d2 + 2.0 * c * m2; }
                    else if refr {
                        let eta = n1f / n2f;
                        let kk = 1.0 - eta * eta * (1.0 - c * c);
                        let m = eta * c - sqrt(max(0.0, kk));
                        e0 = eta * d0 + m * m0; e1 = eta * d1 + m * m1; e2 = eta * d2 + m * m2;
                    } else { e0 = d0; e1 = d1; e2 = d2; }
                }
                if pol_kind == 0 {
                    // polUnitTo
                    let cd = or(dot3(ci0, ci1, ci2, d0, d1, d2), 1.0);
                    let zd = dot3(iu0, iu1, iu2, d0, d1, d2) / cd;
                    let vd = dot3(iv0, iv1, iv2, d0, d1, d2) / cd;
                    let (bs0, bs1, bs2) = (iu0 - zd * ci0, iu1 - zd * ci1, iu2 - zd * ci2);
                    let (bp0, bp1, bp2) = (iv0 - vd * ci0, iv1 - vd * ci1, iv2 - vd * ci2);
                    pm[0] = dot3(ou0, ou1, ou2, bs0, bs1, bs2); pm[1] = 0.0;
                    pm[2] = dot3(ou0, ou1, ou2, bp0, bp1, bp2); pm[3] = 0.0;
                    pm[4] = dot3(ov0, ov1, ov2, bs0, bs1, bs2); pm[5] = 0.0;
                    pm[6] = dot3(ov0, ov1, ov2, bp0, bp1, bp2); pm[7] = 0.0;
                } else {
                    // polMatrixTo
                    let (n0, n1, n2) = (nw0, nw1, nw2);
                    let (mut s0, mut s1, mut s2) = (d1 * n2 - d2 * n1, d2 * n0 - d0 * n2, d0 * n1 - d1 * n0);
                    let l = js_hypot3(s0, s1, s2);
                    if l > 1e-9 { s0 /= l; s1 /= l; s2 /= l; } else { s0 = 0.0; s1 = 0.0; s2 = 1.0; }
                    if s2 < 0.0 { s0 = -s0; s1 = -s1; s2 = -s2; }
                    let (pi0, pi1, pi2) = ((s1 * d2 - s2 * d1) * sgi, (s2 * d0 - s0 * d2) * sgi, (s0 * d1 - s1 * d0) * sgi);
                    let (po0, po1, po2) = ((s1 * e2 - s2 * e1) * sgo, (s2 * e0 - s0 * e2) * sgo, (s0 * e1 - s1 * e0) * sgo);
                    pol_coef(abs(dot3(d0, d1, d2, n0, n1, n2)), r6, r7, cf.as_mut_ptr());
                    let (cs0, cs1, cp0, cp1) = (cf[0], -cf[1], cf[2], -cf[3]);
                    let cd = or(dot3(ci0, ci1, ci2, d0, d1, d2), 1.0);
                    let zd = dot3(iu0, iu1, iu2, d0, d1, d2) / cd;
                    let vd = dot3(iv0, iv1, iv2, d0, d1, d2) / cd;
                    let (bs0, bs1, bs2) = (iu0 - zd * ci0, iu1 - zd * ci1, iu2 - zd * ci2);
                    let (bp0, bp1, bp2) = (iv0 - vd * ci0, iv1 - vd * ci1, iv2 - vd * ci2);
                    let slz = dot3(s0, s1, s2, ou0, ou1, ou2);
                    let poz = dot3(po0, po1, po2, ou0, ou1, ou2);
                    let slw = dot3(s0, s1, s2, ov0, ov1, ov2);
                    let pow = dot3(po0, po1, po2, ov0, ov1, ov2);
                    let sls = dot3(s0, s1, s2, bs0, bs1, bs2);
                    let pis = dot3(pi0, pi1, pi2, bs0, bs1, bs2);
                    let slp = dot3(s0, s1, s2, bp0, bp1, bp2);
                    let pip = dot3(pi0, pi1, pi2, bp0, bp1, bp2);
                    let (mut a_s, mut a_p) = (slz * sls, poz * pis);
                    pm[0] = cs0 * a_s + cp0 * a_p; pm[1] = cs1 * a_s + cp1 * a_p;
                    a_s = slz * slp; a_p = poz * pip;
                    pm[2] = cs0 * a_s + cp0 * a_p; pm[3] = cs1 * a_s + cp1 * a_p;
                    a_s = slw * sls; a_p = pow * pis;
                    pm[4] = cs0 * a_s + cp0 * a_p; pm[5] = cs1 * a_s + cp1 * a_p;
                    a_s = slw * slp; a_p = pow * pip;
                    pm[6] = cs0 * a_s + cp0 * a_p; pm[7] = cs1 * a_s + cp1 * a_p;
                }
            }
            if !ok { prev_ok = false; continue; }
            // the share of the sample on the open side, and the edge as the samples can carry it
            let mut ramp = pix;
            if abs(r3) < 2.0 * pix {
                let e = 1e-4;
                let gu = (edge_of(r6 + e, r7) - edge_of(r6 - e, r7)) / (2.0 * e);
                let gv = (edge_of(r6, r7 + e) - edge_of(r6, r7 - e)) / (2.0 * e);
                ramp = max(1e-12, abs(gu) * pus + abs(gv) * pvs);
            }
            let cov = min(1.0, max(0.0, 0.5 + r3 / ramp));
            let (mut e_m, mut e_q) = (1.0f64, 0.0f64);
            if stop {
                // a stop's own edges (edgeAt): a disc, a family of slits, a knife, a round hole; and the plate's own rim
                let (u, v) = (r6, r7);
                let mut plate = true;
                if shape == 1 { let (m, q) = round_edge(u, v, st_a, st_o, pus, pvs, pxs, tab, ntab); e_m = 1.0 - m; e_q = q; plate = false; }
                else if has_slits {
                    if !(*sl_u.add(i) == u) {
                        let (mut m, mut q) = (0.0f64, 0.0f64);
                        for k in 0..nslit { let t = (u - *slit.add(k)) / pus; m += if k & 1 == 1 { -edge_step(t, tab, ntab) } else { edge_step(t, tab, ntab) }; q += edge_ripple(t); }
                        *sl_u.add(i) = u; *sl_m.add(i) = m; *sl_q.add(i) = q;
                    }
                    e_m = *sl_m.add(i); e_q = *sl_q.add(i);
                    if st_h > 0.0 {
                        let t1 = (v + st_h) / pvs;
                        let t2 = (v - st_h) / pvs;
                        let mv = edge_step(t1, tab, ntab) - edge_step(t2, tab, ntab);
                        e_q = e_q * mv + e_m * (edge_ripple(t1) + edge_ripple(t2));
                        e_m *= mv;
                    }
                } else if shape == 2 { let t = -st_side * (u - st_o) / pus; e_m = edge_step(t, tab, ntab); e_q = edge_ripple(t); }
                else { let (m, q) = round_edge(u, v, st_a, st_o, pus, pvs, pxs, tab, ntab); e_m = m; e_q = q; }
                if plate && js_hypot2(u, v) > st_b - EDGE_K * pxs {
                    let (open, q) = (e_m, e_q);
                    let (m, q2) = round_edge(u, v, st_b, 0.0, pus, pvs, pxs, tab, ntab);
                    let past = 1.0 - m;
                    e_m = open + past - open * past;
                    e_q = q2 + q;
                }
            } else if !has_margin {
                if semi_finite {
                    let du = r6 - 0.0;
                    let rho = js_hypot2(du, r7);
                    let au = abs(du) * pus;
                    let av = abs(r7) * pvs;
                    let de = if rho > 0.0 { max(au, av) / rho } else { pxs };
                    e_m = edge_step((semi - rho) / de, tab, ntab) + edge_step((semi + rho) / de, tab, ntab) - 1.0;
                    e_q = edge_ripple((semi - rho) / (if rho > 0.0 { (au + av) / rho } else { pxs }));
                }
            } else if abs(r3) >= EDGE_K * pxs { e_m = if r3 > 0.0 { 1.0 } else { 0.0 }; e_q = 0.0; }
            else {
                let e = 1e-4;
                let gu = abs(edge_fn(r6 + e, r7) - edge_fn(r6 - e, r7)) / (2.0 * e) * pus;
                let gv = abs(edge_fn(r6, r7 + e) - edge_fn(r6, r7 - e)) / (2.0 * e) * pvs;
                let t = r3 / max(max(1e-12, gu), gv);
                e_m = edge_step(t, tab, ntab);
                e_q = edge_ripple(r3 / max(1e-12, gu + gv));
            }
            let mut fr = r5;
            let mut fi = 0.0f64;
            let mut t2m = fr * fr;
            let mut has_fp = false;
            if has_mask {
                // the mask's edge check, a row at a time (maskFootprintRow)
                let (u, v, a0, dd0) = (r6, r7, r5, r17);
                let ar_ = if c_a == c_a { c_a } else { mask_amp(u + 0.5 * pus, v) };
                let dr_ = if c_d == c_d { c_d } else { mask_delay(u + 0.5 * pus, v) };
                let al_ = if c_a == c_a { c_a } else { mask_amp(u, v + 0.5 * pvs) };
                let dl_ = if c_d == c_d { c_d } else { mask_delay(u, v + 0.5 * pvs) };
                let eu = 1e-3 * pus;
                let ev = 1e-3 * pvs;
                let left = abs(u - spu - pus) <= eu && abs(v - spv) <= ev;
                let up = abs(u - *su.add(i)) <= eu && abs(v - *sv.add(i) - pvs) <= ev;
                let mut smooth = left && up;
                if smooth {
                    let tol = 0.025 * (1.0 + abs(a0));
                    smooth = abs(ar_ - a0) <= tol && abs(sra - a0) <= tol && abs(al_ - a0) <= tol && abs(*sla.add(i) - a0) <= tol;
                    if smooth && c_d != c_d {
                        let d3u = wrap(dr_ - dd0) - 2.0 * wrap(dd0 - srd) + wrap(srd - spd);
                        let d3v = wrap(dl_ - dd0) - 2.0 * wrap(dd0 - *sld.add(i)) + wrap(*sld.add(i) - *sd.add(i));
                        smooth = abs(d3u) < 0.004 && abs(d3v) < 0.004;
                    }
                }
                spu = u; spv = v; spd = dd0; sra = ar_; srd = dr_;
                *su.add(i) = u; *sv.add(i) = v; *sa.add(i) = a0; *sd.add(i) = dd0; *sla.add(i) = al_; *sld.add(i) = dl_;
                has_fp = if smooth { false } else { mask_foot(u, v, pus, pvs, fp.as_mut_ptr()) != 0 };
                if has_fp {
                    let ph0 = 2.0 * PI * r17;
                    let (s0, c0) = sin_cos(ph0);
                    fr = fp[0] * c0 - fp[1] * s0; fi = fp[0] * s0 + fp[1] * c0; t2m = fp[2];
                    if !traced { fr = js_hypot2(fr, fi); fi = 0.0; }
                }
                let u0m = uu * cov * t2m;
                p_f += u0m;
                if has_fp { p_fe += u0m; }
            }
            let edge_here = has_fp;
            let me = e_m;
            if (e_m == 0.0 && e_q == 0.0 && cov == 0.0) || (fr == 0.0 && fi == 0.0) { prev_ok = false; continue; }
            let uf = uu * (fr * fr + fi * fi);
            p_area += uu * t2m * cov;
            p_amp += uf * cov;
            let o = j * n + i;
            if e_m != 1.0 || e_q != 0.0 { em_used = 1.0; *em.add(o) = e_m; *eq.add(o) = e_q; }
            e_a += uf * e_q * e_q;
            e_b += uf * e_m * e_q;
            e_c += uf * (e_m * e_m - cov);
            let mut ab = 0.0f64;
            let mut cur_uv = false;
            if traced {
                ab = -k0 * r0 - bx * x * x - by * y * y + phi_exact(k1, irxi, iryi, x, y) - phi_par(k1, irxi, iryi, x, y)
                    - phi_exact(k2, irxo, iryo, r1, r2v) + phi_par(k2, irxo, iryo, ax_m * x, ay_m * y);
                cur_uv = true;
            }
            let big = prev_ok && !edge_here && !prev_edge && abs(ab - prev) > 2.0
                && !(has_mask && prev_uv && cur_uv && abs(ab - prev + 2.0 * PI * mask_resets(pu0, pv0, r6, r7)) <= 2.0)
                && uu > 1e-6 * peak_in && me > 0.01;
            if big && prev_big { steep = 1.0; }
            prev_big = big;
            prev = ab; prev_ok = true; prev_edge = edge_here; prev_uv = cur_uv; pu0 = r6; pv0 = r7;
            let ph = ab + cx * x * x + cy * y * y;
            let amp = 1.0 * gg;
            let (sp, cp) = sin_cos(ph);
            let c0 = cp * amp;
            let s0 = sp * amp;
            let c = c0 * fr - s0 * fi;
            let s = c0 * fi + s0 * fr;
            let s_r = ur * c - ui * s;
            let s_i = ur * s + ui * c;
            let p_r = vr * c - vi * s;
            let p_i = vr * s + vi * c;
            *ore.add(o) = pm[0] * s_r - pm[1] * s_i + pm[2] * p_r - pm[3] * p_i;
            *oim.add(o) = pm[0] * s_i + pm[1] * s_r + pm[2] * p_i + pm[3] * p_r;
            *ore2.add(o) = pm[4] * s_r - pm[5] * s_i + pm[6] * p_r - pm[7] * p_i;
            *oim2.add(o) = pm[4] * s_i + pm[5] * s_r + pm[6] * p_i + pm[7] * p_r;
        }
    }
    let out = [p_u, p_f, p_fe, p_area, p_amp, e_a, e_b, e_c, steep, em_used];
    for k in 0..10 { *res.add(k) = out[k]; }
}

// ---------- The round field's transform (hankelCore of engines/field.js) ----------

/// out[m] = scale * sum over k of c[m][k] g[k], for g's real and imaginary parts: the n by n kernel times a line.
/// Four rows at a time as the JavaScript takes them, each row's two sums side by side in one register; every sum
/// still adds its terms in order, so the numbers are the JavaScript's.
#[no_mangle]
pub unsafe extern "C" fn hankel(c: *const f64, n: usize, gr: *const f64, gi: *const f64, scale: f64, or: *mut f64, oi: *mut f64) {
    let mut m = 0;
    while m + 3 < n {
        let (r0, r1, r2, r3) = (c.add(m * n), c.add((m + 1) * n), c.add((m + 2) * n), c.add((m + 3) * n));
        let (mut a, mut b, mut cc, mut d) = (f64x2_splat(0.0), f64x2_splat(0.0), f64x2_splat(0.0), f64x2_splat(0.0));
        for k in 0..n {
            let g = f64x2(*gr.add(k), *gi.add(k));
            a = f64x2_add(a, f64x2_mul(f64x2_splat(*r0.add(k)), g));
            b = f64x2_add(b, f64x2_mul(f64x2_splat(*r1.add(k)), g));
            cc = f64x2_add(cc, f64x2_mul(f64x2_splat(*r2.add(k)), g));
            d = f64x2_add(d, f64x2_mul(f64x2_splat(*r3.add(k)), g));
        }
        for (i, v) in [a, b, cc, d].into_iter().enumerate() {
            *or.add(m + i) = f64x2_extract_lane::<0>(v) * scale;
            *oi.add(m + i) = f64x2_extract_lane::<1>(v) * scale;
        }
        m += 4;
    }
    while m < n {
        let row = c.add(m * n);
        let (mut sr, mut si) = (0.0f64, 0.0f64);
        for k in 0..n {
            sr += *row.add(k) * *gr.add(k);
            si += *row.add(k) * *gi.add(k);
        }
        *or.add(m) = sr * scale;
        *oi.add(m) = si * scale;
        m += 1;
    }
}

// ---------- A sine and cosine together (sinCosTo of core/special.js) ----------

const SC_TOINT: f64 = 6755399441055744.0;
const SC_INVPIO2: f64 = 6.36619772367581382433e-01;
const SC_PIO2_1: f64 = 1.57079632673412561417e+00;
const SC_PIO2_2: f64 = 6.07710050630396597660e-11;
const SC_PIO2_2T: f64 = 2.02226624879595063154e-21;
const SC_S: [f64; 6] = [-1.66666666666666324348e-01, 8.33333333332248946124e-03, -1.98412698298579493134e-04, 2.75573137070700676789e-06, -2.50507602534068634195e-08, 1.58969099521155010221e-10];
const SC_C: [f64; 6] = [4.16666666666666019037e-02, -1.38888888888741095749e-03, 2.48015872894767294178e-05, -2.75573143513906633035e-07, 2.08757232129817482790e-09, -1.13596475577881948265e-11];

/// (sin x, cos x): sinCosTo's steps one for one, so the two give the same bits. One reduction of the angle for both,
/// then fdlibm's kernels; past a million radians, or for no number at all, the browser's own.
#[inline(always)]
unsafe fn sin_cos(x: f64) -> (f64, f64) {
    if !(x < 1.0e6 && x > -1.0e6) {
        return (js_sin(x), js_cos(x));
    }
    let f = (x * SC_INVPIO2 + SC_TOINT) - SC_TOINT;
    let t = x - f * SC_PIO2_1;
    let w0 = f * SC_PIO2_2;
    let r = t - w0;
    let w = f * SC_PIO2_2T - ((t - r) - w0);
    let y0 = r - w;
    let y1 = (r - y0) - w;
    let z = y0 * y0;
    let zz = z * z;
    let rs = SC_S[1] + z * (SC_S[2] + z * SC_S[3]) + z * zz * (SC_S[4] + z * SC_S[5]);
    let v = z * y0;
    let ks = y0 - ((z * (0.5 * y1 - v * rs) - y1) - v * SC_S[0]);
    let rc = z * (SC_C[0] + z * (SC_C[1] + z * SC_C[2])) + zz * zz * (SC_C[3] + z * (SC_C[4] + z * SC_C[5]));
    let hz = 0.5 * z;
    let wc = 1.0 - hz;
    let kc = wc + (((1.0 - wc) - hz) + (z * rc - y0 * y1));
    match (f as i32) & 3 {
        0 => (ks, kc),
        1 => (kc, -ks),
        2 => (-ks, -kc),
        _ => (-kc, ks),
    }
}

// ---------- A slice through beams that run together (popGroupCut of engines/beam-tree.js) ----------

/// What the module is told of each member of the group: PART_F numbers.
/// [x, re, im, re2, im2 (where they are in memory; re2 0 for one field), samples, sym, b, x0, cx, cz, kn, g (-1 for
/// a mirrored second field, else 1), J0, J1, J2, J3, dz]
const PART_F: usize = 18;

/// cutRawTo: a cut's field at x before its sphere's phase is put back, and whether x is inside the cut.
#[inline(always)]
unsafe fn cut_raw(xs: *const f64, re: *const f64, im: *const f64, n: usize, sym: bool, x: f64, seat: &mut usize) -> (f64, f64, bool) {
    let q = if sym { x.abs() } else { x };
    if q <= *xs {
        return if sym { (*re, *im, true) } else { (0.0, 0.0, false) };
    }
    if !(q < *xs.add(n - 1)) {
        return (0.0, 0.0, false);
    }
    let mut lo = *seat;
    let mut hi = lo + 1;
    if !(hi < n && *xs.add(lo) <= q && q < *xs.add(hi)) {
        lo = 0;
        hi = n - 1;
        while hi - lo > 1 {
            let mid = (lo + hi) >> 1;
            if *xs.add(mid) <= q { lo = mid } else { hi = mid }
        }
        *seat = lo;
    }
    let t = (q - *xs.add(lo)) / (*xs.add(hi) - *xs.add(lo));
    (*re.add(lo) + (*re.add(hi) - *re.add(lo)) * t, *im.add(lo) + (*im.add(hi) - *im.add(lo)) * t, true)
}

/// Math.round: to the nearest whole number, a half going up.
#[inline(always)]
fn js_round(x: f64) -> f64 {
    let r = f64x2_extract_lane::<0>(f64x2_floor(f64x2_splat(x)));
    if x - r >= 0.5 { r + 1.0 } else { r }
}

/// The rows of popGroupCut: every member's field at each sample across the slice, turned by its sphere and its path,
/// the fringes of each pair weighed by how well the samples resolve them, and the light the sum carries. The
/// JavaScript's steps in its order, so the numbers are its numbers. `scratch` holds n*n + n*n + 6n numbers.
/// Writes x, I and dys (m each) and [sumC, sumI] at `sums`.
#[no_mangle]
pub unsafe extern "C" fn group_rows(
    parts: *const f64, n: usize, m: usize, yg: f64, yin: f64, even: i32, modes: *const f64, nmodes: usize, scratch: *mut f64,
    out_x: *mut f64, out_i: *mut f64, out_dys: *mut f64, sums: *mut f64,
) {
    let even = even != 0;
    let pair_v = scratch;
    let opp = scratch.add(n * n);
    let w = scratch.add(2 * n * n);
    let g = w.add(4 * n);
    let need = g.add(n);
    let pf = |q: usize, k: usize| *parts.add(q * PART_F + k);
    let mut seats = [0usize; 64];
    let pairs = n > 1;
    if pairs {
        for q in 0..n { *need.add(q) = 0.0; }
        for q in 0..n {
            for r in q + 1..n {
                let (aq, ar) = (pf(q, 17), pf(r, 17));
                let o = aq * ar < 0.5 && (aq - ar).abs() > 0.5;
                *opp.add(q * n + r) = if o { 1.0 } else { 0.0 };
                if !o { *need.add(q) = 1.0; *need.add(r) = 1.0; }
            }
        }
    }
    let field = |k: *const f64| -> f64 {
        let mut v = 0.0f64;
        for q in 0..n {
            let a = if k.is_null() { 1.0 } else { *k.add(q) };
            let wq = w.add(4 * q);
            v += a * a * (*wq * *wq + *wq.add(1) * *wq.add(1) + *wq.add(2) * *wq.add(2) + *wq.add(3) * *wq.add(3));
            for r in q + 1..n {
                let vv = if pairs { *pair_v.add(q * n + r) } else { 1.0 };
                if vv == 0.0 || vv != vv { continue; }
                let b = if k.is_null() { 1.0 } else { *k.add(r) };
                let wr = w.add(4 * r);
                v += 2.0 * a * b * vv * (*wq * *wr + *wq.add(1) * *wr.add(1) + *wq.add(2) * *wr.add(2) + *wq.add(3) * *wr.add(3));
            }
        }
        v
    };
    let mf = m as f64;
    let mut dy_row = 2.0 * yg / mf;
    let mut h_row = 1e-3 * dy_row;
    let (mut sum_c, mut sum_i) = (0.0f64, 0.0f64);
    let q4 = m / 4;
    let q4f = mf / 4.0;
    for i in 0..m {
        let fi = i as f64;
        let mut y = ((fi + 0.5) / mf * 2.0 - 1.0) * yg;
        if !even {
            let f = if i < q4 { (fi + 0.5) / q4f } else if i < 3 * q4 { (fi - q4f + 0.5) / (2.0 * q4f) } else { (fi - 3.0 * q4f + 0.5) / q4f };
            y = if i < q4 { -yg + f * (yg - yin) } else if i < 3 * q4 { -yin + f * 2.0 * yin } else { yin + f * (yg - yin) };
            dy_row = if i < q4 || i >= 3 * q4 { (yg - yin) / q4f } else { 2.0 * yin / (2.0 * q4f) };
            h_row = 1e-3 * dy_row;
            *out_dys.add(i) = dy_row;
        }
        *out_x.add(i) = y;
        let mut inc = 0.0f64;
        for q in 0..n {
            let (xs, re, im, re2, im2) = (pf(q, 0) as usize as *const f64, pf(q, 1) as usize as *const f64, pf(q, 2) as usize as *const f64, pf(q, 3) as usize as *const f64, pf(q, 4) as usize as *const f64);
            let (len, sym, b, x0, cx, cz, kn) = (pf(q, 5) as usize, pf(q, 6) != 0.0, pf(q, 7), pf(q, 8), pf(q, 9), pf(q, 10), pf(q, 11));
            let xq = x0 + y * cx;
            let wq = w.add(4 * q);
            let (ur, ui, ins) = cut_raw(xs, re, im, len, sym, xq, &mut seats[q]);
            if !ins {
                *wq = 0.0; *wq.add(1) = 0.0; *wq.add(2) = 0.0; *wq.add(3) = 0.0;
            } else {
                let (sn, cs) = sin_cos(b * xq * xq - kn * y * cz);
                let er = ur * cs - ui * sn;
                let ei = ur * sn + ui * cs;
                if re2.is_null() {
                    let (j0, j1, j2, j3) = (pf(q, 13), pf(q, 14), pf(q, 15), pf(q, 16));
                    *wq = er * j0 - ei * j1; *wq.add(1) = er * j1 + ei * j0; *wq.add(2) = er * j2 - ei * j3; *wq.add(3) = er * j3 + ei * j2;
                } else {
                    let (pr, pi, _) = cut_raw(xs, re2, im2, len, sym, xq, &mut seats[q]);
                    let gp = pf(q, 12);
                    *wq = er; *wq.add(1) = ei; *wq.add(2) = gp * (pr * cs - pi * sn); *wq.add(3) = gp * (pr * sn + pi * cs);
                }
            }
            inc += *wq * *wq + *wq.add(1) * *wq.add(1) + *wq.add(2) * *wq.add(2) + *wq.add(3) * *wq.add(3);
        }
        if pairs {
            for q in 0..n {
                if *need.add(q) == 0.0 { continue; }
                // slope: the member's own phase slope across the rows, from its field a hair either side
                let (xs, re, im, re2, im2) = (pf(q, 0) as usize as *const f64, pf(q, 1) as usize as *const f64, pf(q, 2) as usize as *const f64, pf(q, 3) as usize as *const f64, pf(q, 4) as usize as *const f64);
                let (len, sym, b, x0, cx, cz, kn) = (pf(q, 5) as usize, pf(q, 6) != 0.0, pf(q, 7), pf(q, 8), pf(q, 9), pf(q, 10), pf(q, 11));
                let xa = x0 + (y - h_row) * cx;
                let xb = x0 + (y + h_row) * cx;
                let (mut ar, mut ai, in_a) = cut_raw(xs, re, im, len, sym, xa, &mut seats[q]);
                let (mut br, mut bi, in_b) = cut_raw(xs, re, im, len, sym, xb, &mut seats[q]);
                if !re2.is_null() {
                    let (pr, pi, _) = cut_raw(xs, re2, im2, len, sym, xa, &mut seats[q]);
                    if pr * pr + pi * pi > ar * ar + ai * ai {
                        ar = pr; ai = pi;
                        let (qr, qi, _) = cut_raw(xs, re2, im2, len, sym, xb, &mut seats[q]);
                        br = qr; bi = qi;
                    }
                }
                let mut d = 0.0f64;
                if in_a && in_b && (ar != 0.0 || ai != 0.0) && (br != 0.0 || bi != 0.0) {
                    d = js_atan2(bi * ar - br * ai, br * ar + bi * ai) + b * (xb - xa) * (xb + xa);
                    d -= 2.0 * PI * js_round(d / (2.0 * PI));
                }
                *g.add(q) = d / (2.0 * h_row) - kn * cz;
            }
            for q in 0..n {
                for r in q + 1..n {
                    if *opp.add(q * n + r) != 0.0 { *pair_v.add(q * n + r) = 0.0; continue; }
                    let f = (*g.add(q) - *g.add(r)).abs() * dy_row;
                    // clamp(2 - f / (PI / 4), 0, 1), as Math.min(1, Math.max(0, v))
                    let v = 2.0 - f / (PI / 4.0);
                    let lo = if v != v { v } else if v > 0.0 { v } else { 0.0 };
                    *pair_v.add(q * n + r) = if lo != lo { lo } else if lo < 1.0 { lo } else { 1.0 };
                }
            }
        }
        let mut tot = 0.0f64;
        if nmodes > 0 { for k in 0..nmodes { tot += field(modes.add(k * n)); } } else { tot = field(core::ptr::null()); }
        *out_i.add(i) = tot;
        sum_c += tot * (if even { 1.0 } else { dy_row });
        sum_i += inc * (if even { 1.0 } else { dy_row });
    }
    *sums = sum_c;
    *sums.add(1) = sum_i;
}

// ---------- A screen's map (popDiffraction of engines/diffraction.js) ----------

/// What the module is told of each arrival at the screen: MAP_F numbers (mapPart of diffraction.js).
/// [two, x (the round field's radii; 0 for a 2D field), re, im, re2, im2 (0 for one field), n (rings, or the grid's
/// side), dx, dy, k, cz, bR, bx, by, J0, J1, J2, J3, g, ly, lz, tip, hx, ez, lcz, p, c (the arrival's weight)]
const MAP_F: usize = 27;

/// mapFieldTo: an arrival's field at (u, v) on the screen, as [s re, s im, p re, p im], or None off its grid.
#[inline(always)]
unsafe fn map_field(d: *const f64, u: f64, v: f64, seat: &mut usize) -> Option<[f64; 4]> {
    let f = |k: usize| *d.add(k);
    let (k, cz) = (f(9), f(10));
    let s = u - f(19);
    let dv = v - f(20);
    let tip = f(21) != 0.0;
    let x = s * f(25);
    let y = if tip { f(22) * dv - f(23) * f(24) * s } else { dv };
    let mut ph = if tip { -k * (s * cz * f(22) + dv * f(23)) } else { -k * s * cz };
    let (j0, j1, j2, j3) = (f(14), f(15), f(16), f(17));
    let (re, im) = (f(2) as usize as *const f64, f(3) as usize as *const f64);
    if f(0) != 0.0 {
        let n = f(6);
        let fx = x / f(7) + n / 2.0;
        let fy = y / f(8) + n / 2.0;
        let fl = f64x2_floor(f64x2(fx, fy));
        let (i0, jf) = (f64x2_extract_lane::<0>(fl), f64x2_extract_lane::<1>(fl));
        if !(i0 >= 0.0 && jf >= 0.0 && i0 < n - 1.0 && jf < n - 1.0) {
            return None;
        }
        let (tx, ty) = (fx - i0, fy - jf);
        let nn = n as usize;
        let q = jf as usize * nn + i0 as usize;
        let (w00, w10, w01, w11) = ((1.0 - tx) * (1.0 - ty), tx * (1.0 - ty), (1.0 - tx) * ty, tx * ty);
        ph += f(12) * x * x + f(13) * y * y;
        let (sn, c) = sin_cos(ph);
        let bl = |a: *const f64| w00 * *a.add(q) + w10 * *a.add(q + 1) + w01 * *a.add(q + nn) + w11 * *a.add(q + nn + 1);
        let (a, b) = (bl(re), bl(im));
        let (s0, s1) = (a * c - b * sn, a * sn + b * c);
        let re2 = f(4) as usize as *const f64;
        if re2.is_null() {
            return Some([s0 * j0 - s1 * j1, s0 * j1 + s1 * j0, s0 * j2 - s1 * j3, s0 * j3 + s1 * j2]);
        }
        let im2 = f(5) as usize as *const f64;
        let (a2, b2) = (bl(re2), bl(im2));
        let g = f(18);
        return Some([s0, s1, g * (a2 * c - b2 * sn), g * (a2 * sn + b2 * c)]);
    }
    let r = f(1) as usize as *const f64;
    let n = f(6) as usize;
    let q = f64x2_extract_lane::<0>(f64x2_sqrt(f64x2_splat(x * x + y * y)));
    let (ur, ui);
    if q <= *r {
        ur = *re;
        ui = *im;
    } else if q < *r.add(n - 1) {
        let mut lo = *seat;
        let mut hi = lo + 1;
        if !(hi < n && *r.add(lo) <= q && q < *r.add(hi)) {
            lo = 0;
            hi = n - 1;
            while hi - lo > 1 {
                let mid = (lo + hi) >> 1;
                if *r.add(mid) <= q { lo = mid } else { hi = mid }
            }
            *seat = lo;
        }
        let t = (q - *r.add(lo)) / (*r.add(hi) - *r.add(lo));
        ur = *re.add(lo) + (*re.add(hi) - *re.add(lo)) * t;
        ui = *im.add(lo) + (*im.add(hi) - *im.add(lo)) * t;
    } else {
        return None;
    }
    ph += f(11) * q * q;
    let (sn, c) = sin_cos(ph);
    let (er, ei) = (ur * c - ui * sn, ur * sn + ui * c);
    Some([er * j0 - ei * j1, er * j1 + ei * j0, er * j2 - ei * j3, er * j3 + ei * j2])
}

/// How fast an arrival's phase runs at (u, v) along the screen and up it, radians per mm: the steep part of what
/// map_field turns by (mapSlopeTo of diffraction.js).
#[inline(always)]
unsafe fn map_slope(d: *const f64, u: f64, v: f64) -> (f64, f64) {
    let f = |k: usize| *d.add(k);
    let (k, cz) = (f(9), f(10));
    let s = u - f(19);
    let dv = v - f(20);
    let tip = f(21) != 0.0;
    let x = s * f(25);
    let y = if tip { f(22) * dv - f(23) * f(24) * s } else { dv };
    let (bx, by) = if f(0) != 0.0 { (f(12), f(13)) } else { (f(11), f(11)) };
    if tip {
        (-k * cz * f(22) + 2.0 * bx * x * f(25) - 2.0 * by * y * f(23) * f(24), -k * f(23) + 2.0 * by * y * f(22))
    } else {
        (-k * cz + 2.0 * bx * x * f(25), 2.0 * by * y)
    }
}

/// The mean of cos(q + x t) over -1 < t < 1, over cos q.
#[inline(always)]
unsafe fn mean_cos(x: f64) -> f64 {
    if x < 1e-4 && x > -1e-4 { 1.0 } else { sin_cos(x).0 / x }
}

/// One launch's arrivals added over a screen's map, pixel by pixel, as popDiffraction adds them: the summed s and p
/// fields' power into map, the arrivals' own powers into inc, the cross terms into xr and xi, the Stokes sums into s1,
/// s2, s3 and (at `stokes`, four running sums) over the whole spot, and the strongest launch's field into e. The maps
/// are 32-bit and each sum is taken as the JavaScript takes it into a Float32Array. With mean set each pixel's power and
/// Stokes sums are the means over its area, each pair's cross term by how far its phase runs across the pixel, where the
/// fringes are too fine for a point to stand for it. (tab: 2 n n rows of mn numbers, for how much is left of each pair
/// along and up; on a face not tipped the one depends on the column alone and the other on the row.)
#[no_mangle]
pub unsafe extern "C" fn screen_map(
    parts: *const f64, n: usize, mn: usize, cu: f64, cv: f64, h: f64, dom: i32, mean: i32, tab: *mut f64,
    map: *mut f32, inc: *mut f32, xr: *mut f32, xi: *mut f32, s1: *mut f32, s2: *mut f32, s3: *mut f32, e: *mut f32, stokes: *mut f64,
) {
    let mut seats = [0usize; 64];
    let mut es = [[0.0f64; 4]; 64];
    let mut who = [0usize; 64];
    let mut flat = mean != 0;
    for q in 0..n { if *parts.add(q * MAP_F + 21) != 0.0 { flat = false; } }
    let mf = mn as f64;
    let half = h / mf;
    if flat {
        for i in 1..n { for j in 0..i { for o in 0..mn {
            let w = cv + ((o as f64 + 0.5) / mf * 2.0 - 1.0) * h;
            let u = cu + ((o as f64 + 0.5) / mf * 2.0 - 1.0) * h;
            let (di, dj) = (parts.add(i * MAP_F), parts.add(j * MAP_F));
            *tab.add((i * n + j) * mn + o) = mean_cos((map_slope(di, u, cv).0 - map_slope(dj, u, cv).0) * half);
            *tab.add((n * n + i * n + j) * mn + o) = mean_cos((map_slope(di, cu, w).1 - map_slope(dj, cu, w).1) * half);
        } } }
    }
    let add = |p: *mut f32, v: f64| *p = (*p as f64 + v) as f32;
    let (mut k0, mut k1, mut k2, mut k3) = (*stokes, *stokes.add(1), *stokes.add(2), *stokes.add(3));
    for jv in 0..mn {
        let v = cv + ((jv as f64 + 0.5) / mf * 2.0 - 1.0) * h;
        for iu in 0..mn {
            let u = cu + ((iu as f64 + 0.5) / mf * 2.0 - 1.0) * h;
            let (mut sr, mut si, mut pr, mut pi, mut ii, mut xxr, mut xxi) = (0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64);
            let mut m = 0;
            for q in 0..n {
                let d = parts.add(q * MAP_F);
                if let Some(ev) = map_field(d, u, v, &mut seats[q]) {
                    let c = *d.add(26);
                    let (e0, e1, e2, e3) = (c * ev[0], c * ev[1], c * ev[2], c * ev[3]);
                    xxr += e0 * sr + e1 * si + e2 * pr + e3 * pi;
                    xxi += e1 * sr - e0 * si + e3 * pr - e2 * pi;
                    sr += e0; si += e1; pr += e2; pi += e3;
                    ii += e0 * e0 + e1 * e1 + e2 * e2 + e3 * e3;
                    if mean != 0 {
                        es[m] = [e0, e1, e2, e3];
                        who[m] = q;
                        m += 1;
                    }
                }
            }
            let mut is = sr * sr + si * si;
            let mut ip = pr * pr + pi * pi;
            let mut ps2 = 2.0 * (pr * sr + pi * si);
            let mut ps3 = -2.0 * (pi * sr - pr * si);
            for i in 1..m {
                for j in 0..i {
                    let (a, b) = (es[i], es[j]);
                    let (mu, mv) = if flat {
                        (*tab.add((who[i] * n + who[j]) * mn + iu), *tab.add((n * n + who[i] * n + who[j]) * mn + jv))
                    } else {
                        let (p, q) = (map_slope(parts.add(who[i] * MAP_F), u, v), map_slope(parts.add(who[j] * MAP_F), u, v));
                        (mean_cos((p.0 - q.0) * half), mean_cos((p.1 - q.1) * half))
                    };
                    let w = 2.0 * (1.0 - mu * mv);
                    is -= w * (a[0] * b[0] + a[1] * b[1]);
                    ip -= w * (a[2] * b[2] + a[3] * b[3]);
                    ps2 -= w * (a[2] * b[0] + a[3] * b[1] + b[2] * a[0] + b[3] * a[1]);
                    ps3 += w * (a[3] * b[0] - a[2] * b[1] + b[3] * a[0] - b[2] * a[1]);
                }
            }
            let o = jv * mn + iu;
            add(map.add(o), is + ip);
            add(inc.add(o), ii);
            add(xr.add(o), xxr);
            add(xi.add(o), xxi);
            k0 += is + ip; k1 += ip - is; k2 += ps2; k3 += ps3;
            add(s1.add(o), if m > 0 { ip - is } else { pr * pr + pi * pi - sr * sr - si * si });
            add(s2.add(o), ps2);
            add(s3.add(o), ps3);
            if dom != 0 {
                *e.add(4 * o) = sr as f32; *e.add(4 * o + 1) = si as f32; *e.add(4 * o + 2) = pr as f32; *e.add(4 * o + 3) = pi as f32;
            }
        }
    }
    *stokes = k0; *stokes.add(1) = k1; *stokes.add(2) = k2; *stokes.add(3) = k3;
}

// ---------- The dipole array's sums (core/dda.js) ----------

/// fftLine of core/dda.js: a line transformed in place by its plan's cosines, sines and bit-reversed places.
#[inline(always)]
unsafe fn dda_line(re: *mut f64, im: *mut f64, n: usize, cos: *const f64, sin: *const f64, rev: *const i32) {
    for i in 0..n {
        let j = *rev.add(i) as usize;
        if j > i {
            core::ptr::swap(re.add(i), re.add(j));
            core::ptr::swap(im.add(i), im.add(j));
        }
    }
    let mut size = 2;
    while size <= n {
        let half = size >> 1;
        let step = n / size;
        let mut s = 0;
        while s < n {
            for m in 0..half {
                let wr = *cos.add(m * step);
                let wi = *sin.add(m * step);
                let a = s + m;
                let b = a + half;
                let xr = *re.add(b) * wr - *im.add(b) * wi;
                let xi = *re.add(b) * wi + *im.add(b) * wr;
                *re.add(b) = *re.add(a) - xr;
                *im.add(b) = *im.add(a) - xi;
                *re.add(a) += xr;
                *im.add(a) += xi;
            }
            s += size;
        }
        size <<= 1;
    }
}

/// The same transform of many lines at once, the lines lying side by side: sample i of every line is a run of w
/// numbers starting at i * w, so a butterfly is taken along two runs with one factor. Each line goes through exactly
/// dda_line's steps in dda_line's order; only whose turn it is differs, and the runs are read in order, not gathered
/// one number at a time from across the box.
unsafe fn dda_lines(re: *mut f64, im: *mut f64, n: usize, w: usize, cos: *const f64, sin: *const f64, rev: *const i32) {
    for i in 0..n {
        let j = *rev.add(i) as usize;
        if j > i {
            for e in 0..w {
                core::ptr::swap(re.add(i * w + e), re.add(j * w + e));
                core::ptr::swap(im.add(i * w + e), im.add(j * w + e));
            }
        }
    }
    let mut size = 2;
    while size <= n {
        let half = size >> 1;
        let step = n / size;
        let mut s = 0;
        while s < n {
            for m in 0..half {
                let wr = *cos.add(m * step);
                let wi = *sin.add(m * step);
                let ra = re.add((s + m) * w);
                let ia = im.add((s + m) * w);
                let rb = re.add((s + m + half) * w);
                let ib = im.add((s + m + half) * w);
                for e in 0..w {
                    let xr = *rb.add(e) * wr - *ib.add(e) * wi;
                    let xi = *rb.add(e) * wi + *ib.add(e) * wr;
                    *rb.add(e) = *ra.add(e) - xr;
                    *ib.add(e) = *ia.add(e) - xi;
                    *ra.add(e) += xr;
                    *ia.add(e) += xi;
                }
            }
            s += size;
        }
        size <<= 1;
    }
}

/// fft3 of core/dda.js: a box of mx by my by mz (x fastest) transformed in place, along x, then y, then z.
/// plans: nine words, each axis's cosines, sines and reversed places.
#[no_mangle]
pub unsafe extern "C" fn dda_fft3(re: *mut f64, im: *mut f64, mx: usize, my: usize, mz: usize, plans: *const usize) {
    let pl = |a: usize| (*plans.add(3 * a) as *const f64, *plans.add(3 * a + 1) as *const f64, *plans.add(3 * a + 2) as *const i32);
    let (c, s, r) = pl(0);
    for l in 0..my * mz {
        dda_line(re.add(l * mx), im.add(l * mx), mx, c, s, r);
    }
    let (c, s, r) = pl(1);
    for z in 0..mz {
        dda_lines(re.add(z * mx * my), im.add(z * mx * my), my, mx, c, s, r);
    }
    let (c, s, r) = pl(2);
    dda_lines(re, im, mz, mx * my, c, s, r);
}

/// ddaConv's sum: every dipole's field from all the others, as a convolution over the lattice's box. p and out hold
/// n dipoles' three components, real then imaginary; at[j] is dipole j's place in the box. kk: the tensor's six
/// components transformed, twelve boxes one after another (each its real part then its imaginary); xx: room for six
/// boxes, yy for two. fwd and inv: the plans each way (see dda_fft3).
#[no_mangle]
pub unsafe extern "C" fn dda_conv(p: *const f64, out: *mut f64, n: usize, at: *const i32, mx: usize, my: usize, mz: usize, kk: *const f64, xx: *mut f64, yy: *mut f64,
    fwd: *const usize, inv: *const usize) {
    let m = mx * my * mz;
    for c in 0..3 {
        let re = xx.add(2 * c * m);
        let im = re.add(m);
        for g in 0..2 * m {
            *re.add(g) = 0.0;
        }
        for j in 0..n {
            let g = *at.add(j) as usize;
            *re.add(g) = *p.add(6 * j + 2 * c);
            *im.add(g) = *p.add(6 * j + 2 * c + 1);
        }
        dda_fft3(re, im, mx, my, mz, fwd);
    }
    let (x0r, x0i, x1r, x1i, x2r, x2i) = (xx as *const f64, xx.add(m) as *const f64, xx.add(2 * m) as *const f64, xx.add(3 * m) as *const f64, xx.add(4 * m) as *const f64, xx.add(5 * m) as *const f64);
    // the tensor's component for (row, column): xx xy xz / yx yy yz / zx zy zz
    const COMP: [[usize; 3]; 3] = [[0, 1, 2], [1, 3, 4], [2, 4, 5]];
    let yr = yy;
    let yi = yy.add(m);
    let md = m as f64;
    for r in 0..3 {
        let ar = kk.add(2 * COMP[r][0] * m);
        let ai = ar.add(m);
        let br = kk.add(2 * COMP[r][1] * m);
        let bi = br.add(m);
        let cr = kk.add(2 * COMP[r][2] * m);
        let ci = cr.add(m);
        for g in 0..m {
            *yr.add(g) = *ar.add(g) * *x0r.add(g) - *ai.add(g) * *x0i.add(g) + *br.add(g) * *x1r.add(g) - *bi.add(g) * *x1i.add(g) + *cr.add(g) * *x2r.add(g) - *ci.add(g) * *x2i.add(g);
            *yi.add(g) = *ar.add(g) * *x0i.add(g) + *ai.add(g) * *x0r.add(g) + *br.add(g) * *x1i.add(g) + *bi.add(g) * *x1r.add(g) + *cr.add(g) * *x2i.add(g) + *ci.add(g) * *x2r.add(g);
        }
        dda_fft3(yr, yi, mx, my, mz, inv);
        for j in 0..n {
            let g = *at.add(j) as usize;
            *out.add(6 * j + 2 * r) = *yr.add(g) / md;
            *out.add(6 * j + 2 * r + 1) = *yi.add(g) / md;
        }
    }
}

/// ddaSolver's direct product: out = (1 / alpha) p - sum G p, each pair's tensor read from the table t by the pair's
/// lattice offset (lin[j] the dipole's place in the table's box, c0 the offset of none); ir, ii: 1 / alpha.
#[no_mangle]
pub unsafe extern "C" fn dda_direct(t: *const f64, lin: *const i32, c0: i32, n: usize, p: *const f64, out: *mut f64, ir: f64, ii: f64) {
    for j in 0..n {
        let lj = *lin.add(j) + c0;
        let (mut xr, mut xi, mut yr, mut yi, mut zr, mut zi) = (0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64);
        for q in 0..n {
            if q == j {
                continue;
            }
            let g = t.add(12 * (lj - *lin.add(q)) as usize);
            let b = p.add(6 * q);
            let (pxr, pxi, pyr, pyi, pzr, pzi) = (*b, *b.add(1), *b.add(2), *b.add(3), *b.add(4), *b.add(5));
            let (g0, g1, g2, g3, g4, g5, g6, g7, g8, g9, g10, g11) =
                (*g, *g.add(1), *g.add(2), *g.add(3), *g.add(4), *g.add(5), *g.add(6), *g.add(7), *g.add(8), *g.add(9), *g.add(10), *g.add(11));
            xr += g0 * pxr - g1 * pxi + g2 * pyr - g3 * pyi + g4 * pzr - g5 * pzi;
            xi += g0 * pxi + g1 * pxr + g2 * pyi + g3 * pyr + g4 * pzi + g5 * pzr;
            yr += g2 * pxr - g3 * pxi + g6 * pyr - g7 * pyi + g8 * pzr - g9 * pzi;
            yi += g2 * pxi + g3 * pxr + g6 * pyi + g7 * pyr + g8 * pzi + g9 * pzr;
            zr += g4 * pxr - g5 * pxi + g8 * pyr - g9 * pyi + g10 * pzr - g11 * pzi;
            zi += g4 * pxi + g5 * pxr + g8 * pyi + g9 * pyr + g10 * pzi + g11 * pzr;
        }
        let b = 6 * j;
        *out.add(b) = ir * *p.add(b) - ii * *p.add(b + 1) - xr;
        *out.add(b + 1) = ir * *p.add(b + 1) + ii * *p.add(b) - xi;
        *out.add(b + 2) = ir * *p.add(b + 2) - ii * *p.add(b + 3) - yr;
        *out.add(b + 3) = ir * *p.add(b + 3) + ii * *p.add(b + 2) - yi;
        *out.add(b + 4) = ir * *p.add(b + 4) - ii * *p.add(b + 5) - zr;
        *out.add(b + 5) = ir * *p.add(b + 5) + ii * *p.add(b + 4) - zi;
    }
}

/// ddaFar's sums on a lattice: for each of ndir directions, every dipole's moment times its phase (the product of
/// three, one along each axis, from that direction's tables: 2 nx numbers, then 2 ny, then 2 nz, cosine and sine by
/// site), added up, and the part across the direction kept, times k2. p: n dipoles; dirs: three numbers a direction;
/// out: six a direction.
#[no_mangle]
pub unsafe extern "C" fn dda_far(p: *const f64, ix: *const i32, iy: *const i32, iz: *const i32, n: usize, tabs: *const f64, ndir: usize, nx: usize, ny: usize, nz: usize,
    dirs: *const f64, k2: f64, out: *mut f64) {
    let per = 2 * (nx + ny + nz);
    for i in 0..ndir {
        let ax = tabs.add(i * per);
        let ay = ax.add(2 * nx);
        let az = ay.add(2 * ny);
        let (ux, uy, uz) = (*dirs.add(3 * i), *dirs.add(3 * i + 1), *dirs.add(3 * i + 2));
        let (mut xr, mut xi, mut yr, mut yi, mut zr, mut zi) = (0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64);
        for j in 0..n {
            let a = 2 * *ix.add(j) as usize;
            let bb = 2 * *iy.add(j) as usize;
            let cc = 2 * *iz.add(j) as usize;
            let pr = *ax.add(a) * *ay.add(bb) - *ax.add(a + 1) * *ay.add(bb + 1);
            let pi = *ax.add(a) * *ay.add(bb + 1) + *ax.add(a + 1) * *ay.add(bb);
            let c = pr * *az.add(cc) - pi * *az.add(cc + 1);
            let s = pr * *az.add(cc + 1) + pi * *az.add(cc);
            let b = p.add(6 * j);
            xr += *b * c - *b.add(1) * s;
            xi += *b * s + *b.add(1) * c;
            yr += *b.add(2) * c - *b.add(3) * s;
            yi += *b.add(2) * s + *b.add(3) * c;
            zr += *b.add(4) * c - *b.add(5) * s;
            zi += *b.add(4) * s + *b.add(5) * c;
        }
        let dr = ux * xr + uy * yr + uz * zr;
        let di = ux * xi + uy * yi + uz * zi;
        let f = out.add(6 * i);
        *f = k2 * (xr - ux * dr);
        *f.add(1) = k2 * (xi - ux * di);
        *f.add(2) = k2 * (yr - uy * dr);
        *f.add(3) = k2 * (yi - uy * di);
        *f.add(4) = k2 * (zr - uz * dr);
        *f.add(5) = k2 * (zi - uz * di);
    }
}
