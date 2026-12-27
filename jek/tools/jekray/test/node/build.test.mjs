import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as acorn from '../../../shared/vendor/acorn.mjs';
import * as walk from '../../../shared/vendor/acorn-walk.mjs';
import { build, lint, parse, moduleRefs, undefinedNames, PAGE, order, stripModule, mainModule, workerModule, devPage, MAIN, WORKER_MAIN, DEV_PAGE, NEWS_DATA, newsModule, newsAgrees } from '../../build.mjs';

test('every module imports what it uses from where it is declared', () => {
  const { errors } = lint();
  assert.deepEqual(errors, []);
});
test('a name declared only inside another function is said, a function declared further down its own is not', () => {
  const said = text => { const ast = parse(text); return undefinedNames(new Map([['a.js', { ast, text, decls: new Map([['f', 'function'], ['g', 'function']]), imports: new Map(), uses: new Set(moduleRefs(ast).map(n => n.name)) }]])); };
  assert.deepEqual(said('function f() { const gold = 1; return gold; }\nfunction g() { return gold; }'), ['a.js uses gold, which nothing declares']);
  assert.deepEqual(said('function f() { return later() + arguments.length; function later() { return 1; } }\nfunction g() { class K {} return new K(); }'), []);
});
test('the built page is the one committed', () => {
  assert.equal(build(), fs.readFileSync(PAGE, 'utf8'), 'jek/tools/jekray.html is out of date: run node build.mjs');
});
test('the dev page and its entry modules are current', () => {
  assert.equal(fs.readFileSync(MAIN, 'utf8'), mainModule());
  assert.equal(fs.readFileSync(WORKER_MAIN, 'utf8'), workerModule());
  // (what the page carries of the release notes, written from news.mjs; its newest version the page's own)
  assert.equal(fs.readFileSync(NEWS_DATA, 'utf8'), newsModule(), 'src/ui/news-data.js is out of date: run node build.mjs');
  assert.ok(newsAgrees(), 'news.mjs and ui/news.js name the same version and date');
  assert.equal(fs.readFileSync(DEV_PAGE, 'utf8'), devPage());
});
test('the build drops import lines and export keywords and nothing else', () => {
  const src = "import { a } from './a.js';\n// Shared mutable state read or set here, not yet imported (see state/shared.md): b\n\nexport const x = 1;\nfunction f() { return 'export '; }\n";
  assert.equal(stripModule(src), "const x = 1;\nfunction f() { return 'export '; }\n");
  assert.equal(stripModule("const y = 2;\n"), "const y = 2;\n");
  // a line among the imports that is not one would be left out with them, and what uses it would find nothing
  assert.throws(() => stripModule("import { a } from './a.js';\nconst b = () => a;\nimport {\n  c, d\n} from './c.js';\n\nb();\n"), /const b/);
  assert.equal(stripModule("import {\n  c, d\n} from './c.js';\n// a note\nimport './e.js';\n\nc();\n"), 'c();\n');
});
test('code among a module\u2019s imports stops the build, as the page would lose it', () => {
  assert.throws(() => stripModule("import { a } from './a.js';\nconst b = () => a();\nimport { c } from './c.js';\n\nexport const d = b;\n"), /among a module.s imports.*const b/s);
});
test('order.json lists every module once, and every module exists', () => {
  const files = order();
  assert.equal(new Set(files).size, files.length);
  for (const f of files) assert.ok(fs.existsSync(new URL('../../src/' + f, import.meta.url)), f);
});
test('JEKray builds with local and shared modules alone', () => {
  const local = new URL('../../src/', import.meta.url), shared = new URL('../../../shared/', import.meta.url);
  for (const f of order()) {
    const path = new URL(f, local).href;
    assert.ok(path.startsWith(local.href) || path.startsWith(shared.href), f);
  }
});
