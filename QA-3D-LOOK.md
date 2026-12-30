# For the JEKray QA campaign: the new 3D look is on main

The visual overhaul landed on main on 29 Dec 2026 as merge d9a7edbb and GitHub reports the site published. Please plan a QA campaign for it. **Plan only for now:** send the owner the plan, with batches, order and rough effort, and start fixing once they say go. The laptop timing below changes nothing in the repository, and the owner wants it done, so it can go first.

## What changed
- **3D:** new metal, glass, anodised and steel materials, softer light and shading, a steel breadboard, silver M6 bolts and washers, a solid view cube, and a closer opening shot. View > Background has a plain default.
- **View > 3D graphics:** Fast, Fine (the default) and Finest. Fast drops effects such as room reflections and keeps smooth edges. With no graphics card, 3D starts at Fast.
- **Parts:** optics and their mounts redrawn to one standard, sensible starting sizes (cubes and mirrors 1 inch), a new beam block, a bigger laser module, instruments about half as deep, and new parts icons. Old files must still open as they did.
- **Examples:** optics stand on real mounts, with instruments behind the optics and cables kept clear of mounts where possible.
- **2D speed:** mounts' outlines are worked out in two background workers (`src/ui/parts/stl.js`, `src/core/topview.js`), so a mount shows as a plain shape until its own is ready. A bench with imported bodies has its light traced in the trace worker after a change (`src/page/workers.js`).
- **Sweeps:** the dock has a pull-out arrow, and a row no longer shows the last play's rate.

## Already checked
All 15 test jobs passed on exactly these files before the push, 1,267 of the checks in a browser.

## Failed on main's own run: look at these first
Main's run on the same files then failed four checks:
- JEKsuite: "SU-48, 81: one kind alone is let go of in another folder, and in a search" (`jeksuite/test/browser-faults.mjs`)
- JEKray: "A change of theme shows its colours and its name at once" (threw: null 'click')
- JEKray: "The accuracy turned down drops the fields under way for the old one"
- JEKray: "A drive's frequency changed as it plays"

Each passed when repeated in a cloud container. Timing on a slow machine is likely but not proven. Find the cause; do not loosen or skip the checks.

## The jobs to plan
These are in `PLANS.md` under "The 3D look, what is left".
1. Time Fast, Fine and Finest on heavy benches with a real graphics card (below).
2. Go through the examples in 3D, in both themes.
3. Closer gallery pictures for Fox-Li, Young's slits and Poisson's spot.
4. Mounts for the radio examples: the stock ones stop short of 100 to 200 mm optics and horns.
5. The same icons in JEKion, JEKfilm and JEKcad, and the view cube in JEKcad.
6. A moving bench in place of the welcome box. Show the owner a mock-up before building it.

Worth trying hard: changing benches or tabs, undoing, and exporting while outlines are still being worked out; sweeps that tip a mount; typing a position that puts a beam onto a mount; old files; switching 3D graphics back and forth.

**Turned down by the owner, so please do not propose:** true reflections in mirrors, corner shadows, wear and scratches, beam glow, blurred background, a photo button, a calmer side panel, studio picture export. No fix may thin the rays or coarsen the field for speed, and Fast must not get jagged edges.

## Laptop timing (the ThinkPad)
Plugged in, nothing heavy running, browser window maximised and in view. Open each of these and reload with Ctrl+Shift+R:
- https://jeksys.net/jek/tools/jekray.html#demo=michelson
- https://jeksys.net/jek/tools/jekray.html#demo=pdh-lock
- https://jeksys.net/jek/tools/jekray.html#demo=optical-lattice

On each: time how long the mounts stay plain shapes in 2D, note which 3D graphics setting it starts on, wait for it to settle, then run this in the browser's console. It turns the 3D view for 5 s at each setting, puts the setting back, and prints the frame rates.

```js
(async () => {
  const V = JEKray.view3d, raf = () => new Promise(r => requestAnimationFrame(r)), wait = ms => new Promise(r => setTimeout(r, ms));
  await V.set(true); await wait(2000);
  const g = document.createElement('canvas').getContext('webgl'), e = g.getExtension('WEBGL_debug_renderer_info');
  const out = { card: g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER), window: innerWidth + ' x ' + innerHeight + ' at ' + devicePixelRatio };
  const all = [...document.querySelectorAll('[data-gfx]')], was = all.find(b => b.getAttribute('aria-checked') === 'true');
  for (const b of all.length ? all : [null]) {
    if (b) { b.click(); await wait(2500); }
    const o = [400, 300], L = [], end = performance.now() + 5000; let last = 0;
    V.pointer('pointerdown', ...o, { button: 2, buttons: 2 });
    for (let k = 1; performance.now() < end; k++) {
      V.pointer('pointermove', o[0] + 120 * Math.sin(Math.PI * k / 45), o[1] + 20 * Math.sin(Math.PI * k / 22.5), { button: 2, buttons: 2 });
      const t = await raf(); if (last) L.push(t - last); last = t;
    }
    V.pointer('pointerup', ...o, { button: 2, buttons: 0 });
    L.sort((a, b) => a - b);
    out[b ? b.textContent : 'Current version'] = Math.round(1000 * L.length / L.reduce((a, b) => a + b, 0)) + ' fps, slowest frame ' + Math.round(L[L.length - 1]) + ' ms';
  }
  if (was) was.click();
  console.log(JSON.stringify(out, null, 1));
})();
```

Report the printed results in full, the browser and version, the starting setting, and the outline time. If the "card" line says SwiftShader, llvmpipe or Basic Render, the graphics card is not being used and the figures do not count. The question to answer: should ordinary laptops start on Fast instead of Fine?
