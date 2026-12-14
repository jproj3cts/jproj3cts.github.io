# The field's WebAssembly kernels

`src/lib.rs` is Rust for the 2D diffracted field's loops over whole arrays: the transform along every line of a grid
(`axis_apply`), a field's power, centre, size and peak (`stats2`), the surface step's spectrum (`spec_power`), the
grid-fill sums (`fill_sums`), the phase a step along the beam ends with (`rotate`) and the sums over the rows behind
every cut drawn along a leg, all the leg's cuts in one pass over its field (`cut_lines`). Each is the JavaScript in `src/engines/field2d.js` written again with the same sums in the
same order, so the numbers are the same to the last bit. `test/node/field-wasm.test.mjs` holds the two against each
other, line by line and over whole example benches.

The dipole array's sums are here too (`core/dda.js`, a particle's scattering): the 3D transforms and products of its
convolution (`dda_fft3`, `dda_conv`), the direct sum over pairs (`dda_direct`) and the far field's sum over dipoles
(`dda_far`). These keep their boxes in memory from one product to the next, so they run in a second copy of the module
with memory of its own (`wasmSpare` in `src/engines/field-wasm.js`), laid out for one lattice at a time. The transforms
along y and z take neighbouring lines together, run against run, where the JavaScript gathers each line from across
the box; each line still goes through the same steps in the same order.

The round (1D) diffracted field's transform is here as well (`hankel`, for `hankelCore` in `src/engines/field.js`): its
kernel of n by n numbers times the field's line. The kernel for each grid size is copied into the module once and kept
there (up to 2048 rings; a larger one stays in JavaScript). Each row's sum adds its terms in the JavaScript's order, a
row's real and imaginary sums side by side. The Bessel series that reads a round field between its rings
(`popFieldSeries`) was tried here and was no faster: its time is in divisions, which cost the same either way.

The slice drawn through beams that run together is here too (`group_rows`, for the rows of `popGroupCut` in
`src/engines/beam-tree.js`): each member's cut read at every sample across the slice, turned by its sphere and its path
(`sin_cos`), each pair's fringes weighed by how well the samples resolve them, and the light the sum carries. The
arctangent behind a member's phase slope is the browser's, called back.

A screen's map where beams interfere is here too (`screen_map`, for the map loop of `popDiffraction` in
`src/engines/diffraction.js`): at each pixel every arrival's field is read from its grid or its rings, turned by its
tilt and sphere (`sin_cos`) and added, and the powers, cross terms and Stokes sums are taken as the JavaScript takes
them (`mapFieldTo` is the JavaScript of the same steps). The maps stay in the module while a screen's launches are
added and are read out once at the end.

A sample's sine and cosine in the surface loop are `sin_cos`, the same steps as `sinCosTo` in `src/core/special.js`
(one reduction of the angle for both, then fdlibm's kernels), so the two loops give the same bits. The loop's other
trigonometry (the edge's ripple) and `hypot` are still the browser's, called back.

The JavaScript stays. It is the reference, and it runs wherever the module does not: on the page until the module has
compiled, in a browser without WebAssembly's 128-bit instructions, and with `setFieldWasm(false)`.

`surface_loop` is more than an array kernel: the surface step's whole loop over samples under a polarised field. It
traces each sample's ray through the face as `engines/phase-screen.js` does (flat, curved, aspheric or cylindrical; in
the bench plane or out of it; passed, reflected, refracted or sent into a grating's order), follows the sample's
direction and polarisation, the rim or a stop's edges, a mask's edge check, the phase and the sums. What only the page
has is called back: a mask's formula (the page's own compiled JavaScript), a coating's coefficients, an outline that
is not a circle, the browser's `cos`, `sin` and `hypot`, and, for a face it has no ray for (stepped, diffractive,
tipped or rolled), the page's trace of each sample. So here too the numbers are the JavaScript loop's to the last
bit. A cavity's own passes, a field turned a quarter at a tipped part and a field that is not polarised take the
JavaScript loop.

## Building

```
node wasm.mjs            # cargo build, then writes src/engines/field-wasm-bin.js (the module as base64; committed)
node wasm.mjs --check    # CI: the committed module is what this source builds
node build.mjs           # the page then carries it like any module
```

Needs rustup. `rust-toolchain.toml` pins the compiler and the `wasm32-unknown-unknown` target, which cargo fetches on
its first run here. The crate has no dependencies and no standard library; its memory is a pile that only grows
(`mem_alloc`, `mem_mark`, `mem_reset`), filled and read by `src/engines/field-wasm.js`.

## Changing a kernel

Change the JavaScript and the Rust together, in the same order of sums: a product and a sum fused into one instruction,
or a sum taken in another order, moves the last bit and the comparison test fails. Then `node wasm.mjs`,
`node build.mjs` and `node --test test/node/field-wasm.test.mjs`.
