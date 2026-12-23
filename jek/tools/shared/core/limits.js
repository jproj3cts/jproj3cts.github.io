export const STL_KEEP = 40000;   // triangles kept with the bench from a .stl or STEP file (core/stl.js, core/step.js; JEKion shares it)

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const ZOOM_MAX = 1e5;          // px per mm: 10 nm a pixel, enough to see a standing wave's fringes
