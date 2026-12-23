// Run node .github/scripts/check-app-dependencies.mjs from the repository root.
// The inventory permits reviewed computed imports only. No app may depend on sibling source.
// Paths on both sides are relative to jek/tools. Computed imports are listed verbatim.
import { readdirSync, readFileSync } from 'node:fs';
import { posix as path } from 'node:path';
import { parse } from '../../jek/tools/shared/vendor/acorn.mjs';
import { ancestor } from '../../jek/tools/shared/vendor/acorn-walk.mjs';

const tools = new URL('../../jek/tools/', import.meta.url);
const apps = new Set(['jekcad', 'jekfilm', 'jekion', 'jekray', 'jeksuite']);

export function dependencies(file, text) {
  const owner = file.split('/')[0], edges = new Set();
  function record(specifier) {
    if (typeof specifier !== 'string' || !/[\\/]/.test(specifier)) return;
    // A path can start at a source file, a test helper's base, jek/tools, or the site root.
    const raw = specifier.split(/[?#]/, 1)[0].replaceAll('\\', '/');
    const name = path.normalize(raw).replace(/^(?:\.\.\/)+/, '').replace(/^\/?(?:jek\/)?tools\//, '');
    const target = name.split('/')[0];
    if (target !== owner && apps.has(target) && name.includes('/') && !name.endsWith('/')) {
      edges.add(file + ' -> ' + name);
    }
  }

  function script(text) {
    // Include literal paths read by builds and tests as well as imports, re-exports and worker URLs.
    const ast = parse(text, { ecmaVersion: 'latest', sourceType: 'module', sourceFile: file });
    const pathCall = n => n?.type === 'CallExpression' && ['join', 'resolve'].includes(n.callee.name ?? n.callee.property?.name);
    const literal = n => n.type === 'TemplateLiteral' && !n.expressions.length ? n.quasis[0].value.cooked : n.value;
    function single(node, parents) {
      if (!pathCall(parents.at(-2))) record(literal(node));
    }
    ancestor(ast, {
      Literal: single,
      TemplateLiteral: single,
      CallExpression(node) {
        if (!pathCall(node)) return;
        // Treat adjacent literal arguments as one path, e.g. join(HERE, '..', 'jekray', 'style.css').
        let parts = [];
        for (const arg of node.arguments) {
          const value = literal(arg);
          if (typeof value === 'string') parts.push(value);
          else { record(parts.join('/')); parts = []; }
        }
        record(parts.join('/'));
      },
      ImportExpression({ source }) {
        // Computed imports (e.g. the vendored CAD kernel) need individual review.
        if (source.type !== 'Literal' && !(source.type === 'TemplateLiteral' && !source.expressions.length)) {
          edges.add(file + ' -> import(' + text.slice(source.start, source.end) + ')');
        }
      },
    });
  }

  if (file.endsWith('/order.json')) {
    for (const module of JSON.parse(text)) record(module);
  } else if (/\.[cm]?js$/.test(file)) {
    script(text);
  } else if (file.endsWith('.css')) {
    for (const match of text.matchAll(/(?:@import\s+["']|url\(\s*["']?)([^"'\s)]+)/gi)) record(match[1]);
  } else if (file.endsWith('.html')) {
    for (const [, attrs, body] of text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
      const type = attrs.match(/\btype\s*=\s*["']?([^"'\s>]+)/i)?.[1];
      if (!type || /^(module|(?:text|application)\/javascript)$/i.test(type)) script(body);
    }
    for (const match of text.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)) record(match[1]);
  }
  return edges;
}

function inventory() {
  const actual = new Set();
  function visit(dir) {
    for (const entry of readdirSync(new URL(dir + '/', tools), { withFileTypes: true })) {
      const file = dir + '/' + entry.name;
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules') visit(file);
      } else if (/\.(?:[cm]?js|css|html)$|\/order\.json$/.test(file)) {
        // Generated from order.json and checked by every app's build --check.
        if (/^jek[^/]+\/src\/main\.js$/.test(file) || /^jek(cad|ion|ray)\/src\/worker-main\.js$/.test(file)) continue;
        for (const edge of dependencies(file, readFileSync(new URL(file, tools), 'utf8'))) actual.add(edge);
      }
    }
  }
  for (const dir of [...apps, 'shared']) visit(dir);
  return actual;
}

function baseline() {
  const text = readFileSync(new URL('./app-dependencies.txt', import.meta.url), 'utf8');
  return new Set(text.split(/\r?\n/).filter(Boolean));
}

export function check(actual = inventory(), allowed = baseline()) {
  const errors = [];
  for (const edge of actual) {
    if (edge.startsWith('shared/')) errors.push('Shared code must be independent of apps: ' + edge);
    else if (!edge.includes(' -> import(') || !allowed.has(edge)) errors.push('New dependency: ' + edge);
  }
  for (const edge of allowed) {
    if (!actual.has(edge)) errors.push('Remove obsolete exception from app-dependencies.txt: ' + edge);
  }
  return errors;
}

if (import.meta.filename === process.argv[1]) {
  const errors = check();
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  } else console.log('No new dependencies between apps');
}
