// Build-time checks for the ordered ES modules combined into a single script.
import { posix as path } from 'node:path';
import * as acorn from './vendor/acorn.mjs';
import * as walk from './vendor/acorn-walk.mjs';

const DECL = /^(?:async\s+)?(function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/;
/* the names a column-0 declaration line declares (a `const a = 1, b = 2` declares two) */
export function declared(line) {
  const m = line.match(DECL);
  if (!m) return null;
  const names = [m[2]];
  if (m[1] === 'const' || m[1] === 'let' || m[1] === 'var') {
    let d = 0, buf = '';
    for (const ch of line.slice(m[0].length)) {
      if ('([{'.includes(ch)) d++; else if (')]}'.includes(ch)) d--;
      if (ch === ',' && d === 0) { const n = buf.match(/^\s*([A-Za-z_$][\w$]*)\s*=/); if (n) names.push(n[1]); buf = ''; } else buf += ch;
    }
    const n = buf.match(/^\s*([A-Za-z_$][\w$]*)\s*=/); if (n && !names.includes(n[1])) names.push(n[1]);
  }
  return { kind: m[1], names };
}
export const parse = text => acorn.parse(text, { ecmaVersion: 2024, sourceType: 'module' });
export const isScope = n => /Function|Program|BlockStatement|For(In|Of)?Statement|SwitchStatement|CatchClause|ClassExpression/.test(n.type);
/* the names each scope declares, so a reference can be told from a local of the same name */
export function scopesOf(ast) {
  const S = new Map(), add = (node, n) => { if (!S.has(node)) S.set(node, new Set()); S.get(node).add(n); };
  const names = (p, out) => { if (!p) return out; switch (p.type) { case 'Identifier': out.push(p.name); break; case 'ObjectPattern': for (const q of p.properties) names(q.type === 'RestElement' ? q.argument : q.value, out); break; case 'ArrayPattern': for (const q of p.elements) names(q, out); break; case 'RestElement': names(p.argument, out); break; case 'AssignmentPattern': names(p.left, out); break; } return out; };
  walk.fullAncestor(ast, (node, st, anc) => {
    const up = re => { for (let i = anc.length - 1; i >= 0; i--) if (re.test(anc[i].type)) return anc[i]; };
    if (node.type === 'VariableDeclaration') { const sc = node.kind === 'var' ? up(/Function|Program/) : up(/BlockStatement|Program|For(In|Of)?Statement|SwitchStatement|CatchClause|Function/); for (const d of node.declarations) for (const n of names(d.id, [])) add(sc, n); }
    else if (/Function/.test(node.type)) { for (const p of node.params) for (const n of names(p, [])) add(node, n); if (node.type === 'FunctionDeclaration' && node.id) add(up(/BlockStatement|Program|For(In|Of)?Statement|SwitchStatement|CatchClause|Function/), node.id.name); if (node.type === 'FunctionExpression' && node.id) add(node, node.id.name); }
    else if (node.type === 'ClassDeclaration' && node.id) add(up(/BlockStatement|Program|Function/), node.id.name);
    else if (node.type === 'ClassExpression' && node.id) add(node, node.id.name);
    else if (node.type === 'CatchClause' && node.param) for (const n of names(node.param, [])) add(node, n);
  });
  return S;
}
/* identifiers that refer to a module-scope binding (not a property, key, label or local) */
export function moduleRefs(ast) {
  const S = scopesOf(ast), out = [];
  walk.fullAncestor(ast, (node, st, anc) => {
    if (node.type !== 'Identifier') return;
    const p = anc[anc.length - 2];
    if (p.type === 'MemberExpression' && p.property === node && !p.computed) return;
    if ((p.type === 'Property' || p.type === 'PropertyDefinition' || p.type === 'MethodDefinition') && p.key === node && !p.computed && !p.shorthand) return;
    if (p.type === 'VariableDeclarator' && p.id === node) return;
    if (/Function|Class/.test(p.type) && (p.id === node || (p.params || []).includes(node))) return;
    if (/^(ImportSpecifier|ImportDefaultSpecifier|ExportSpecifier|LabeledStatement|BreakStatement|ContinueStatement)$/.test(p.type)) return;
    if ((p.type === 'AssignmentPattern' && p.left === node) || p.type === 'RestElement' || p.type === 'ArrayPattern') return;
    for (let i = anc.length - 2; i >= 1; i--) { const a = anc[i]; if (isScope(a) && S.get(a) && S.get(a).has(node.name)) return; }
    out.push(node);
  });
  return out;
}
/* what each module declares, exports, imports and refers to at module scope */
export function scanModules(app, files, read) {
  // Leave a parent above tools so an extra ../ cannot silently resolve back into shared/.
  const root = '/tools/' + app + '/src';
  const mods = new Map();
  for (const f of files) {
    const text = read(f), ast = parse(text);
    const decls = new Map(), exported = new Set(), imports = new Map(), uses = new Set();
    for (const st of ast.body) {
      if (st.type === 'ImportDeclaration') {
        const to = path.relative(root, path.resolve(root, path.dirname(f), st.source.value));
        for (const s of st.specifiers) imports.set(s.local.name, to);
        continue;
      }
      const d = st.type === 'ExportNamedDeclaration' ? st.declaration : st, ex = st.type === 'ExportNamedDeclaration';
      if (!d) continue;
      const names = d.type === 'VariableDeclaration' ? d.declarations.filter(v => v.id.type === 'Identifier').map(v => v.id.name) : d.id ? [d.id.name] : [];
      const kind = d.type === 'VariableDeclaration' ? d.kind : d.type === 'ClassDeclaration' ? 'class' : d.type === 'FunctionDeclaration' ? 'function' : null;
      if (kind) for (const n of names) { decls.set(n, kind); if (ex) exported.add(n); }
    }
    for (const id of moduleRefs(ast)) uses.add(id.name);
    mods.set(f, { decls, exported, imports, uses, ast, text });
  }
  return mods;
}

// Classify layers relative to the app or shared source root.
const externalRoot = /^\.\.\/\.\.\/shared\//;
export const isShared = f => externalRoot.test(f);
export const layerPath = f => f.replace(externalRoot, '');
const engineSide = f => /^(core|state|parts|engines|worker)\//.test(layerPath(f));

export function loadStatements(f, text, allowed, ast = parse(text)) {
  if (f === 'ui/boot.js') return [];
  const out = [];
  for (const st of ast.body) {
    if (/Declaration$/.test(st.type)) continue;
    const code = text.slice(st.start, st.end);
    if (allowed[f]?.test(code)) continue;
    out.push({ line: text.slice(0, st.start).split('\n').length, text: code.split('\n')[0].slice(0, 80) });
  }
  return out;
}
/* the names a module's top-level initialisers read as the module loads: outside any function, or
   inside one called there and then (an IIFE) */
export function loadTimeReads(ast, text) {
  const out = [], FN = /^(FunctionExpression|ArrowFunctionExpression)$/;
  const refs = moduleRefs(ast), inInit = [];
  for (const st of ast.body) {
    const d = st.type === 'ExportNamedDeclaration' ? st.declaration : st;
    if (!d || d.type !== 'VariableDeclaration') continue;
    for (const v of d.declarations) if (v.init) {
      // the stretches of the initialiser that run now: everything but function bodies not called at once
      const lazy = [];
      walk.recursive(v.init, null, {
        FunctionExpression(n) { lazy.push([n.start, n.end]); }, ArrowFunctionExpression(n) { lazy.push([n.start, n.end]); }, FunctionDeclaration(n) { lazy.push([n.start, n.end]); },
        CallExpression(n, st, c) { if (FN.test(n.callee.type)) { c(n.callee.body, st); for (const a of n.arguments) c(a, st); } else { c(n.callee, st); for (const a of n.arguments) c(a, st); } },
        Property(n, st, c) { if (n.kind === 'get' || n.kind === 'set') lazy.push([n.value.start, n.value.end]); else c(n.value, st); },
      });
      inInit.push([v.init.start, v.init.end, lazy]);
    }
  }
  for (const id of refs) for (const [s, e, lazy] of inInit) if (id.start >= s && id.end <= e && !lazy.some(([a, b]) => id.start >= a && id.end <= b)) out.push([id.name, text.slice(0, id.start).split('\n').length]);
  return out;
}

/* what a browser, its workers and the page's own <script> tags give every module */
const PAGE_NAMES = new Set(`self window document location screen innerWidth innerHeight addEventListener matchMedia getComputedStyle
  requestAnimationFrame cancelAnimationFrame localStorage sessionStorage indexedDB alert confirm prompt createImageBitmap
  WorkerGlobalScope Worker OffscreenCanvas ImageData ImageBitmap Image FileReader MediaRecorder VideoEncoder VideoFrame ResizeObserver MutationObserver
  Node HTMLCanvasElement HTMLInputElement PointerEvent WheelEvent KeyboardEvent GPUBufferUsage GPUMapMode qrcode`.split(/\s+/));
/* a name a module uses that nothing declares: it would only fail once that line runs. (Node's own globals pass; so does a
   name set on window by a module, and any name declared at some depth in the same module.) Every tool's lint asks this. */
export function undefinedNames(mods) {
  const known = new Set(PAGE_NAMES), errors = [];
  for (const [, m] of mods) {
    for (const n of m.decls.keys()) known.add(n);
    for (const s of m.text.matchAll(/\bwindow\.([\w$]+)\s*=(?!=)/g)) known.add(s[1]);
  }
  for (const [f, m] of mods) {
    const local = new Set(); for (const names of scopesOf(m.ast).values()) for (const n of names) local.add(n);
    for (const n of m.uses) if (!known.has(n) && !local.has(n) && !m.imports.has(n) && !(n in globalThis)) errors.push(f + ' uses ' + n + ', which nothing declares');
  }
  return errors;
}

export function lintModules(mods, allowed, shared) {
  const errors = [], warnings = [];
  for (const [f, m] of mods) {
    for (const s of loadStatements(f, m.text, allowed, m.ast)) {
      errors.push(f + ':' + s.line + ' runs code as it loads (' + s.text.trim() + '): put it in a wire function called from boot.js');
    }
    if (!engineSide(f)) continue;
    const bad = [...new Set([...m.imports.values()].filter(from => !engineSide(from)))];
    if (bad.length) errors.push(f + ' imports from the page side (' + bad.join(', ') + '): core, state, parts, engines and the worker reach the page through hooks');
  }
  // the page runs the modules in order.json's order, in one scope: a value a module works out as it
  // loads (an object, a table, an IIFE) must not read a const, let or class a later module declares
  { const at = new Map(); [...mods.keys()].forEach((f, i) => at.set(f, i));
    const homeOf = new Map(); for (const [f, m] of mods) for (const [n, kind] of m.decls) if (kind !== 'function') homeOf.set(n, f);
    for (const [f, m] of mods) for (const [n, line] of loadTimeReads(m.ast, m.text)) { const h = homeOf.get(n); if (h && h !== f && at.get(h) > at.get(f)) errors.push(f + ':' + line + ' reads ' + n + ' as it loads, but ' + h + ' comes later in order.json'); } }
  // a module cannot assign another's binding: a shared let is set through its setter (setX)
  for (const [f, m] of mods) walk.simple(m.ast, {
    AssignmentExpression(n) { if (n.left.type === 'Identifier' && m.imports.has(n.left.name)) errors.push(f + ':' + m.text.slice(0, n.start).split('\n').length + ' assigns ' + n.left.name + ', which ' + m.imports.get(n.left.name) + ' declares: use its setter'); },
    UpdateExpression(n) { if (n.argument.type === 'Identifier' && m.imports.has(n.argument.name)) errors.push(f + ':' + m.text.slice(0, n.start).split('\n').length + ' changes ' + n.argument.name + ', which ' + m.imports.get(n.argument.name) + ' declares: use its setter'); },
  });
  const home = new Map();
  for (const [f, m] of mods) for (const [n, kind] of m.decls) { if (home.has(n)) errors.push(n + ' is declared in both ' + home.get(n).f + ' and ' + f); home.set(n, { f, kind }); }
  for (const n of shared) { const h = home.get(n); if (!h) errors.push('shared.md lists ' + n + ', which no module declares'); else if (h.kind !== 'let' && h.kind !== 'var') errors.push('shared.md lists ' + n + ', a ' + h.kind + ', which should be imported instead'); }
  for (const [f, m] of mods) {
    for (const [n, from] of m.imports) {
      const h = home.get(n);
      if (!h) errors.push(f + ' imports ' + n + ', which no module declares');
      else if (h.f !== from) errors.push(f + ' imports ' + n + ' from ' + from + ', but it is declared in ' + h.f);
      else if (!mods.get(h.f).exported.has(n)) errors.push(f + ' imports ' + n + ', which ' + h.f + ' does not export');
      if (!m.uses.has(n)) warnings.push(f + ' imports ' + n + ' and does not use it');
    }
    for (const n of m.uses) {
      if (m.decls.has(n) || m.imports.has(n) || shared.has(n)) continue;
      const h = home.get(n);
      if (h) errors.push(f + ' uses ' + n + ' from ' + h.f + ' without importing it');
    }
  }
  errors.push(...undefinedNames(mods));
  return { errors, warnings };
}
