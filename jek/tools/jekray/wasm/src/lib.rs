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

/// axisApply over every line of a block (field2Axis): `rows` lines of n, each taken through the plan's steps in turn.
/// A step is three doubles: its kind (0 a centred transform, 1 the line reversed, 2 each sample times a phase factor),
/// then the transform's sign, or where the factor's cosines and sines are.
#[no_mangle]
pub unsafe extern "C" fn axis_apply(re: *mut f64, im: *mut f64, n: usize, rows: usize, ops: *const f64, nops: usize, tw: *const f64, rev: *const u32) {
    for j in 0..rows {
        let r = re.add(j * n);
        let q = im.add(j * n);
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
        for j in 0..n {
            let g = if j & 1 != 0 { -1.0 } else { 1.0 };
            let o = j * n + i;
            *a.add(j) = *r.add(o) * g;
            *b.add(j) = *q.add(o) * g;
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
