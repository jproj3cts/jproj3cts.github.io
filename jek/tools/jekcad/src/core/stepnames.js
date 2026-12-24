/* ==========================================================================
   The names in a STEP file (ISO 10303-21): the part's own put into the file OpenCascade has written, which names nothing,
   and a file's own name for the part in it read. Text in the file is ASCII: anything else is written \X2\....\X0\.
   ========================================================================== */
const stepText = s => String(s).replace(/[\u0000-\u001f]/g, ' ').replace(/\\/g, '\\\\').replace(/'/g, "''").replace(/[^\u0020-\u007e]+/g, m => '\\X2\\' + [...Array(m.length).keys()].map(i => m.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0')).join('') + '\\X0\\');
const stepRead = s => s.replace(/\r?\n/g, '').replace(/''/g, "'").replace(/\\X2\\((?:[0-9A-F]{4})+)\\X0\\|\\X\\([0-9A-F]{2})|\\\\/gi, (m, wide, one) => (wide ? wide.match(/.{4}/g).map(k => String.fromCharCode(parseInt(k, 16))).join('') : one ? String.fromCharCode(parseInt(one, 16)) : '\\'));
/* the file's text with its solids named, in the order they were given (names), and the thing they make (whole) */
export function stepNamed(text, names, whole) {
  const solid = /(=\s*(?:MANIFOLD_SOLID_BREP|BREP_WITH_VOIDS)\s*\(\s*)''/g, n = (text.match(solid) || []).length;
  let i = 0;
  if (n === names.length) text = text.replace(solid, (m, head) => head + "'" + stepText(names[i++]) + "'");
  const all = "'" + stepText(whole) + "'";
  return text.replace(/(=\s*PRODUCT\s*\(\s*)'Open CASCADE[^']*'(\s*,\s*)'Open CASCADE[^']*'/g, (m, head, comma) => head + all + comma + all);
}
/* the name a STEP file gives the one thing in it, or '' (several things, none named, or only by the program that wrote it) */
export function stepName(text) {
  const all = [...text.matchAll(/=\s*PRODUCT\s*\(\s*'((?:[^']|'')*)'/g)].map(m => stepRead(m[1]).trim());
  return all.length === 1 && !/^Open CASCADE/i.test(all[0]) ? all[0].slice(0, 80) : '';
}
