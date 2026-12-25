#!/usr/bin/env node
/* Does File › Open… put its window on the test's own screen?  USERSIM_WINDOW=1 node filecheck.mjs   (prints the picture's path) */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openScreen } from './screen.mjs';
const s = await openScreen({ out: mkdtempSync(join(tmpdir(), 'filecheck-')), size: '1366x768', filmed: false, files: [new URL('./files/forty.jekray', import.meta.url).pathname] });
await new Promise(r => setTimeout(r, 3000));
const at = async id => JSON.parse(await s.ask(`(()=>{const r=document.getElementById('${id}').getBoundingClientRect();return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2+outerHeight-innerHeight})})()`));
await s.act('click', await at('btnFile')); await s.act('click', await at('btnOpen'));
const r = await s.act('wait', { seconds: 3 }); console.log(r.image);
await s.close(); process.exit(0);
