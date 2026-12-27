#!/usr/bin/env node
/* Writes the files the documentation takes from the tool: _data/jekray_params.json (the docs' parameter tables,
   docsParams()), jek/tools/jekray-ai-guide.md (the AI guide, aiGuideText()) and jek/docs/jekray/release-notes.md
   (release history across the apps) and jek/tools/shared/core/part-words.js (the parts' settings by name, part-words.mjs). Run this after editing the guide, part fields or any app’s release notes:
     node docs.mjs            # writes them
     node docs.mjs --check    # says whether they are current, writes nothing */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../../..');
const PARAMS = path.join(ROOT, '_data/jekray_params.json'), GUIDE = path.join(ROOT, 'jek/tools/jekray-ai-guide.md');
// the modules run as the worker runs them: no page
const { workerShim } = await import('../shared/worker/shim.js');
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const G = await import('./src/io/guide.js');
// the worked examples the guide quotes, as the page reads them
const ex = {};
for (const k of ['michelson', 'fabry-perot', 'pdh-lock', 'split-laser']) ex[k] = fs.readFileSync(path.join(ROOT, 'jek/tools/demos', k + '.jekray'), 'utf8');
const md = G.aiGuideText(ex), P = G.docsParams();
// a part's settings by the names its panel gives them, for the comparison every app shares (part-words.mjs)
const { partWords } = await import('./part-words.mjs'), { loadProject, normElement } = await import('./src/state/elements.js');
const WORDS = path.join(ROOT, 'jek/tools/shared/core/part-words.js'), words = partWords(HERE, P, normElement, loadProject);
const sameW = fs.existsSync(WORDS) && fs.readFileSync(WORDS, 'utf8') === words;
// The site generator reads data-only release lists without loading the other editors.
const NOTES = path.join(ROOT, 'jek/docs/jekray/release-notes.md');
const { releaseNotes } = await import('../../../.github/scripts/release-notes.mjs');
const notes = releaseNotes(await import('../../../.github/scripts/release-data.mjs'));
const oldN = fs.existsSync(NOTES) ? fs.readFileSync(NOTES, 'utf8') : '', sameN = oldN === notes;
const oldP = fs.readFileSync(PARAMS, 'utf8'), oldM = fs.readFileSync(GUIDE, 'utf8');
const sameP = JSON.stringify(JSON.parse(oldP)) === JSON.stringify(P), sameM = oldM === md;
if (process.argv.includes('--check')) {
  console.log((sameP ? 'parameter tables current' : 'parameter tables STALE') + '; ' + (sameM ? 'AI guide current' : 'AI guide STALE') + '; ' + (sameN ? 'release notes current' : 'release notes STALE') + '; ' + (sameW ? 'part words current' : 'part words STALE'));
  process.exit(sameP && sameM && sameN && sameW ? 0 : 1);
}
// the file's own indent kept
const ind = /^\{\n( +)/.exec(oldP);
if (!sameP) fs.writeFileSync(PARAMS, JSON.stringify(P, null, ind ? ind[1].length : 1) + (oldP.endsWith('\n') ? '\n' : ''));
if (!sameM) fs.writeFileSync(GUIDE, md);
if (!sameW) fs.writeFileSync(WORDS, words);
if (!sameN) fs.writeFileSync(NOTES, notes);
console.log((sameP ? 'parameter tables unchanged' : 'wrote ' + path.relative(ROOT, PARAMS)) + '; ' + (sameM ? 'AI guide unchanged' : 'wrote ' + path.relative(ROOT, GUIDE)) + (sameN ? '' : '; wrote ' + path.relative(ROOT, NOTES)) + (sameW ? '' : '; wrote ' + path.relative(ROOT, WORDS)));
