/* The page written only where it changes. What is brought up to date with every picture (a panel's rows, the 2D and 3D
   switch, a hint) is mostly as it was, and written again all the same it costs the browser its working out of styles
   and layout: a third of each picture of a drag went on words already there. Whatever syncs by the picture writes
   through these. */
export const sayText = (n, t) => { const s = t === null || t === undefined ? '' : String(t); if (n.textContent !== s) n.textContent = s; };
/* a property of an element (hidden, disabled, title), and an attribute, likewise */
export const setProp = (n, k, v) => { if (n[k] !== v) n[k] = v; };
export const setMark = (n, k, v) => { if (n.getAttribute(k) !== v) n.setAttribute(k, v); };
