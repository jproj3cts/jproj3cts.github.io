#!/usr/bin/env node
/* How JEKray answers a hand: the same everyday actions, by a real mouse on a real screen (screen.mjs), timed by the page.
     node speed.mjs [--scenes opening,forty | driven | all] [--slow 4] [--size 1366x768] [--json out.json] [--quick] [--soak 10]
   USERSIM_WINDOW=1 on a laptop: in a window, drawn by its own graphics chip. Run it with nothing else at work.
   For each action: fps, frames a second while it lasts; gap, the longest time (ms) without a frame; task, the longest one thing
   the page did; answer, how long a click or a key waited for the next picture; done, ms after the hand let go until the page
   was at rest (the light caught up); lit, in a drag, the least light on the bench while it lasted, looked at five times a second,
   in percent of the light there before (the coloured dots of its picture: a few are the parts' own, so light that is not
   drawn leaves a small figure, not 0). A row over its target, or lit under it, is marked !. */
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HERE, PAGE, openScreen, watchLock, whenUnlocked } from './screen.mjs';
const args = process.argv.slice(2), val = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args[i + 1]; }, sleep = ms => new Promise(r => setTimeout(r, ms));
const slow = +val('--slow', 1), quick = args.includes('--quick'), DEMOS = join(HERE, '../../../demos');
export const TARGET = { fps: 30, gap: 500, task: 500, answer: 200, done: 500, lit: 60 };

/* forty parts: five lines of a laser, a lens, a splitter, mirrors and screens */
const biconvex = (f, d) => ({ diameter: d, surfaces: [{ R: +(1.03 * f).toFixed(1) }, { R: -+(1.03 * f).toFixed(1) }], gaps: [3], materials: [{ glass: 'N-BK7' }] });
const forty = () => ({ format: 'jekray', version: 1, light: { rays: false, envelope: true, field: false }, elements: Array.from({ length: 5 }, (_, k) => { const y = 160 - 80 * k, n = s => s + ' ' + (k + 1); return [
  { type: 'source', id: 'S' + k, name: n('Laser'), x: -180, y, angle: 0, wavelength: 633, gauss: true, w0: 0.5, width: 2, rays: 7 }, { type: 'lens', id: 'L' + k, name: n('Lens'), x: -120, y, angle: 0, ...biconvex(100, 20) },
  { type: 'cube', id: 'B' + k, name: n('Splitter'), x: -40, y, angle: 0, size: 20 }, { type: 'mirror', id: 'M' + k, name: n('Mirror'), x: 60, y, angle: 135, length: 25 }, { type: 'lens', id: 'K' + k, name: n('Second lens'), x: 10, y, angle: 0, ...biconvex(80, 20) },
  { type: 'stop', id: 'I' + k, name: n('Iris'), x: -80, y, angle: 0, aperture: 8 }, { type: 'screen', id: 'D' + k, name: n('Screen'), x: 60, y: y + 35, angle: -90, length: 20 }, { type: 'detector', id: 'P' + k, name: n('Detector'), x: -40, y: y + 35, angle: -90, length: 10 }]; }).flat() });
const field = () => ({ format: 'jekray', version: 1, light: { rays: false, envelope: false, field: true }, elements: [
  { type: 'source', id: 'S', name: 'Laser', x: -60, y: 0, angle: 0, wavelength: 633, gauss: true, w0: 1, width: 4, rays: 11 }, { type: 'lens', id: 'L', name: 'Lens', x: -20, y: 0, angle: 0, ...biconvex(50, 20) },
  { type: 'mirror', id: 'M', name: 'Mirror', x: 40, y: 0, angle: 135, length: 25 }, { type: 'screen', id: 'D', name: 'Screen', x: 40, y: 30, angle: -90, length: 20 }] });
const demo = n => () => JSON.parse(readFileSync(join(DEMOS, n + '.jekray'), 'utf8'));
/* --scenes all: every example as well */
export const SCENES = { ...Object.fromEntries(readdirSync(DEMOS).filter(f => /\.jekray$/.test(f)).map(f => [f.slice(0, -7), demo(f.slice(0, -7))])), opening: null, michelson: demo('michelson'), forty, field, 'whole-experiment': demo('whole-experiment'), 'levitated-trap': demo('levitated-trap'), 'polarisation-spectroscopy': demo('polarisation-spectroscopy') };

/* the third campaign's benches of driven parts (files/make3.mjs): as they open, and seen moving, in Live and in Slow motion
   (--scenes driven, driven2; any scene as name@live or name@slow): the bench is then never at rest, so done is not told */
for (const n of ['modulated-beam', 'mixed-drives', 'driven-24']) { const get = () => JSON.parse(readFileSync(join(HERE, 'files', n + '.jekray'), 'utf8')); SCENES[n] = get; }
for (const n of ['power-lock', 'power-lock-ringing', 'three-tones']) SCENES[n] = () => JSON.parse(readFileSync(join(HERE, 'files', n + '.jekray'), 'utf8'));
const DRIVEN = ['modulated-beam', 'modulated-beam@live', 'mixed-drives', 'mixed-drives@live', 'driven-24', 'driven-24@live', 'driven-24@slow'], DRIVEN2 = ['power-lock', 'power-lock@slow', 'mixed-drives@slow', 'lockin-absorption@slow', 'mm-wave-heterodyne@live', 'whole-experiment@live', 'whole-experiment@slow', 'pdh-lock'];

const PROBE = `(() => { if (window.__sp) return; const S = window.__sp = { lt: [], fr: [], ev: [] };
  new PerformanceObserver(l => { for (const e of l.getEntries()) S.lt.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
  new PerformanceObserver(l => { for (const e of l.getEntries()) if (/^(pointerdown|click|keydown|wheel|pointerup)$/.test(e.name)) S.ev.push([e.startTime, e.duration]); }).observe({ type: 'event', durationThreshold: 16, buffered: true });
  // (read off a copy: a canvas read back itself is drawn slower from then on)
  S.lit = () => { const b = document.getElementById('bench'), c = S.cv || (S.cv = document.createElement('canvas')); c.width = b.width; c.height = b.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 70) n++; return n; };
  S.watch = () => { S.was = S.lit(); S.least = null; S.eye = setInterval(() => { const n = S.lit(); S.least = S.least === null ? n : Math.min(S.least, n); }, 200); };
  S.seen = () => { clearInterval(S.eye); return S.was && S.least !== null ? Math.round(100 * S.least / S.was) : null; };
  const f = () => { S.fr.push(performance.now()); requestAnimationFrame(f); }; requestAnimationFrame(f); })()`;

export async function runScene(name, o = {}) {
  const make = SCENES[name.split('@')[0]], s = await openScreen({ out: process.env.SPEED_SHOTS || mkdtempSync(join(tmpdir(), 'jekray-speed-')), size: o.size || '1366x768', filmed: false, slow: o.slow || 1, path: PAGE }), rows = {}, errs = [];
  const ask = async e => { let t; const v = await Promise.race([s.ask(`(async()=>{${e}})()`), new Promise((_, no) => { t = setTimeout(() => no(new Error('the page did not answer in 3 minutes')), 180000); })]).finally(() => clearTimeout(t)); return typeof v === 'string' && /^[[{]/.test(v) ? JSON.parse(v) : v; };
  try {
    for (let i = 0; i < 240 && !await s.ask('!!(window.JEKray && JEKray.serialize)').catch(() => false); i++) await sleep(250);
    await s.ask(PROBE);
    // (settled() waits a third of a second of calm: when that began is when the page was at rest)
    let still = 0, moving = false; const rest = async (ms = 25000) => { if (moving) { await sleep(1000); still = 0; return; } const [ok, t] = await ask(`const ok=await JEKray.settled(${ms});return JSON.stringify([ok,performance.now()-(ok?320:0)])`); if (!ok) errs.push('not at rest in ' + ms / 1000 + ' s'); still = t; };
    if (name === 'opening') {
      await rest(); rows.open = await ask(`const S=__sp,p=performance.getEntriesByType('paint').at(-1);return JSON.stringify({done:Math.round(S.lt.length?S.lt.at(-1)[0]+S.lt.at(-1)[1]:0),task:Math.round(Math.max(0,...S.lt.map(e=>e[1]))),paint:p?Math.round(p.startTime):null})`);
    }
    await s.xdo('key', 'Escape'); await sleep(300); await ask(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Got it')?.click()`); await sleep(300);
    if (make) { const t0 = await ask('return performance.now()'), w = await ask(`const t=performance.now();JEKray.load(${JSON.stringify(make())});return performance.now()-t`); await rest(120000); const solved = Math.round(still - t0); await ask(`document.getElementById('btnFit')?.click()`); await rest(); rows.load = { task: Math.round(w), done: solved }; }
    const view = name.split('@')[1], see = v => ask(`const b=document.querySelector('.rt-viewswitch [data-view="${v}"]');b?.click();return b?1:0`);
    if (view) { moving = true; if (!await see(view)) errs.push('no time switch'); await sleep(1500); }
    /* a bench left moving: frames a second, the longest freeze and the memory in each minute */
    if (o.soak) {
      for (let m = 1; m <= o.soak; m++) { const a = await ask('return performance.now()'); await sleep(60000); rows['minute ' + m] = await ask(`const S=__sp,a=${a},f=S.fr.filter(t=>t>=a),l=S.lt.filter(e=>e[0]>=a);return JSON.stringify({fps:Math.round(f.length/((performance.now()-a)/1000)),gap:Math.round(Math.max(0,...f.map((t,i)=>i?t-f[i-1]:0))),task:Math.round(Math.max(0,...l.map(e=>e[1]))),held:Math.round(l.reduce((q,e)=>q+e[1],0)/600)/100,MB:Math.round((performance.memory||{}).usedJSHeapSize/1e6)})`); }
      await s.close(); return { scene: name, rows, errs };
    }
    const top = await ask('return outerHeight-innerHeight');
    const box = id => ask(`const r=document.getElementById('${id}').getBoundingClientRect();return JSON.stringify(r.width?[r.x+r.width/2,r.y+r.height/2+${top}]:[])`);
    const click = async p => { if (!p.length) throw new Error('not on the screen'); await s.xdo('mousemove', ...p.map(Math.round), 'sleep', 0.1, 'click', 1); };
    const path = pts => pts.flatMap(([x, y]) => ['mousemove', Math.round(x), Math.round(y), 'sleep', 0.016]);
    /* one thing done, timed: go() returns when the hand has let go */
    const state = () => ask(`const s=JEKray.serialize();return JSON.stringify({parts:JSON.stringify(s.elements),light:JSON.stringify(s.light),view:JSON.stringify([JEKray.elScreen(s.elements.find(e=>e.name).name),JEKray.view3d?.camera?.()])})`);
    const MOVES = { 'drag a part': 'parts', 'drag in field': 'parts', 'type a value': 'parts', 'to field': 'light', 'to rays': 'light', 'to Gaussian': 'light', pan: 'view', '3D orbit': 'view' };
    const time = async (what, go) => {
      await rest(); const was = MOVES[what] && await state(), eye = /^drag/.test(what); let lit = null; if (eye) await ask('__sp.watch()'); const a = await ask('return performance.now()'); let z;
      try { await go(); z = await ask('return performance.now()'); if (eye) lit = await ask('return __sp.seen()'); await rest(); } catch (e) { errs.push(what + ': ' + e.message.split('\n')[0]); return; }
      if (was && (await state())[MOVES[what]] === was[MOVES[what]]) errs.push(what + ': changed nothing');
      if (process.env.SPEED_SHOTS) await s.act('look');
      rows[what] = await ask(`const S=__sp,a=${a},z=${z},f=S.fr.filter(t=>t>=a&&t<=z+200),g=[a,...f].map((t,i,q)=>(q[i+1]??Math.max(t,z+200))-t),l=S.lt.filter(e=>e[0]>=a),v=S.ev.filter(e=>e[0]>=a).map(e=>e[1]),e=l.at(-1),st=${still};
        return JSON.stringify({fps:Math.round(f.length/((z+200-a)/1000)),gap:Math.round(Math.max(0,...g)),task:Math.round(Math.max(0,...l.map(e=>e[1]))),answer:Math.round(Math.max(0,...v)),done:${moving ? 'null' : 'Math.round(Math.max(0,st-z,e&&e[0]<st+50?e[0]+e[1]-z:0))'}})`);
      if (lit !== null) rows[what] = Object.fromEntries(Object.entries(rows[what]).flatMap(([k, v]) => (k === 'fps' ? [[k, v], ['lit', lit]] : [[k, v]])));
    };
    const grab = await ask(`const J=JEKray,r=document.getElementById('bench').getBoundingClientRect();const q=J.serialize().elements.filter(e=>e.name&&!e.lock&&['lens','mirror','screen','splitter','detector'].includes(e.type)).map(e=>{const p=J.elScreen(e.name);return{n:e.name,t:e.type,x:p[0]+r.x,y:p[1]+r.y}}).filter(e=>e.x>400&&e.x<innerWidth-90&&e.y>r.y+70&&e.y<r.bottom-60&&document.elementFromPoint(e.x,e.y)?.id==='bench');q.sort((a,b)=>(b.t==='lens')-(a.t==='lens'));return JSON.stringify(q[0]||{})`);
    let drag = null;
    if (grab.n) {
      const x = grab.x, y = grab.y + top;
      await time('select', () => click([x, y]));
      drag = async () => { const [gx, gy] = await ask(`const p=JEKray.elScreen(${JSON.stringify(grab.n)}),r=document.getElementById('bench').getBoundingClientRect();return JSON.stringify([p[0]+r.x,p[1]+r.y+${top}])`); await s.xdo('mousemove', gx, gy, 'sleep', 0.1, 'mousedown', 1, ...path(Array.from({ length: 90 }, (_, i) => [gx + 45 * Math.sin((i + 1) / 90 * 2 * Math.PI) + i / 9, gy + 28 * Math.sin((i + 1) / 90 * 4 * Math.PI)])), 'mouseup', 1); };
      await time('drag a part', () => drag());
      const f = await ask(`const i=[...document.querySelectorAll('input')].filter(i=>i.inputMode==='decimal'&&i.offsetWidth&&!i.disabled&&!i.readOnly).map(i=>[i,i.getBoundingClientRect()]).find(([i,r])=>r.y>150&&r.bottom<innerHeight-20&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===i);return JSON.stringify(i?[i[1].x+i[1].width/2,i[1].y+i[1].height/2+${top},+i[0].value]:[])`);
      if (f.length) await time('type a value', () => s.xdo('mousemove', Math.round(f[0]), Math.round(f[1]), 'sleep', 0.1, 'click', '--repeat', 3, '--delay', 60, 1, 'type', '--delay', 60, '--', String(+(f[2] + 0.5).toFixed(3)))
        .then(() => s.xdo('key', 'Return'))); else errs.push('no box to type in');
    } else errs.push('no part to take hold of');
    await time('zoom', () => s.xdo('mousemove', 800, 480, 'sleep', 0.1, ...Array.from({ length: 24 }, (_, i) => ['click', i % 8 < 4 ? 4 : 5, 'sleep', 0.04]).flat()));
    const bare = await ask(`const J=JEKray,b=document.getElementById('bench'),r=b.getBoundingClientRect(),P=J.serialize().elements.filter(e=>e.name).map(e=>J.elScreen(e.name)).filter(Boolean).map(p=>[p[0]+r.x,p[1]+r.y]);let m=[0];for(let x=Math.max(420,r.x+110);x<Math.min(innerWidth,r.right)-110;x+=20)for(let y=r.y+120;y<Math.min(innerHeight,r.bottom)-70;y+=20){if([[0,0],[90,0],[-90,0],[0,45],[0,-45]].some(([a,c])=>document.elementFromPoint(x+a,y+c)!==b))continue;const d=Math.min(...P.map(p=>Math.hypot(p[0]-x,p[1]-y)));if(d>m[0])m=[d,x,y]}return JSON.stringify(m)`);
    const [, bx, by] = bare, cy = by + top;
    if (bare.length < 2) errs.push('no bare bench to pan by'); else await time('pan', () => s.xdo('mousemove', bx, cy, 'sleep', 0.1, 'mousedown', 2, ...path(Array.from({ length: 60 }, (_, i) => [bx + 80 * Math.sin((i + 1) / 60 * 2 * Math.PI) + i / 3, cy - 40 * Math.sin((i + 1) / 60 * 2 * Math.PI)])), 'mouseup', 2));
    await ask(`document.getElementById('btnFit')?.click()`);
    await time('menu', async () => { await click(await box('btnSettings')); await sleep(300); });
    for (const [what, id] of [['to rays', 'btnLightRays'], ['to Gaussian', 'btnLightEnv'], ['to field', 'btnLightField']]) {
      if (quick && id !== 'btnLightField') continue;
      if (!(await box(id)).length) { await click(await box('btnSettings')); await sleep(400); }
      const b = await box(id); await time(what, () => click(b)); await s.xdo('key', 'Escape'); await sleep(200);
    }
    if (grab.n) await time('drag in field', () => drag());
    await ask(`document.getElementById('btnLightEnv').click()`); await rest();
    await ask(`const J=JEKray,s=J.serialize();if(!s.elements.some(e=>e.sweeps&&Object.keys(e.sweeps).length)){const e=s.elements.find(e=>['lens','mirror'].includes(e.type));if(e){e.sweeps={x:{min:e.x-2,max:e.x+2,freq:0.5,phase:0,wave:'sine'}};J.load(s)}}`);
    if (view) for (const v of ['steady', 'live', 'slow']) await time('to ' + v, async () => { if (!await see(v)) throw new Error('no time switch'); await sleep(1500); });
    await time('play sweeps', async () => { await ask(`document.getElementById('btnPlayAll').click()`); await sleep(5000); await ask('JEKray.sweepPause()'); });
    // (the view is got ready while the 2D bench works, for as long as the shaders take: the orbit begun before it is up timed the
    // end of that, not the orbit, so the opening has a row of its own)
    await time('open 3D', async () => { await ask(`document.getElementById('btnView3d').click()`); const t0 = Date.now(); while (await ask('return JEKray.view3d.opening?.() ? 1 : 0') && Date.now() - t0 < 60000) await sleep(100); });
    await sleep(1500);
    await time('3D orbit', () => s.xdo('mousemove', 800, 450, 'sleep', 0.1, 'mousedown', 3, ...path(Array.from({ length: 90 }, (_, i) => [800 + 100 * Math.sin((i + 1) / 90 * 2 * Math.PI) + i / 3, 450 + 30 * Math.sin((i + 1) / 90 * 4 * Math.PI)])), 'mouseup', 3));
    rows.memory = { MB: await ask('return Math.round((performance.memory||{}).usedJSHeapSize/1e6)') };
  } catch (e) { errs.push('stopped: ' + e.message.split('\n')[0]); }
  await s.close();
  return { scene: name, rows, errs };
}
/* the machine itself, with nothing of JEKray's in it: ms for a fixed piece of arithmetic, for setting --slow to match another */
export const yardstick = `(()=>{const run=()=>{const t=performance.now();let x=1,s=0;const a=new Float64Array(4096);for(let k=0;k<4000;k++)for(let i=0;i<4096;i++){x=(x*16807)%2147483647;a[i]=a[i]*0.5+Math.sin(x*1e-9);s+=a[i]}return performance.now()-t+s*0};return Math.round(Math.min(run(),run(),run()))})()`;

if (process.argv[1] && import.meta.url.endsWith('speed.mjs') && process.argv[1].endsWith('speed.mjs')) {
  const all = [], soak = +val('--soak', 0); let y = null;
  await whenUnlocked();
  { const s = await openScreen({ out: mkdtempSync(join(tmpdir(), 'jekray-speed-')), size: '1366x768', filmed: false, slow }); await sleep(3000); y = await s.ask(yardstick); console.log(`arithmetic ${y} ms, slowed ${slow}×, ` + await s.ask(`(()=>{const g=document.createElement('canvas').getContext('webgl2'),x=g&&g.getExtension('WEBGL_debug_renderer_info');return innerWidth+' × '+innerHeight+' page, '+(x?g.getParameter(x.UNMASKED_RENDERER_WEBGL):'no 3D')})()`)); await s.close(); }
  for (const n of (val('--scenes') === 'driven' ? DRIVEN : val('--scenes') === 'driven2' ? DRIVEN2 : val('--scenes') === 'all' ? Object.keys(SCENES) : val('--scenes', 'opening,michelson,forty,field,whole-experiment,levitated-trap,polarisation-spectroscopy').split(','))) {
    let r, spoiled; do { await whenUnlocked(); const locked = watchLock(); r = await runScene(n, { slow, soak, size: val('--size') }); spoiled = locked(); if (spoiled) console.log(`\n${n}: the screen was locked meanwhile, so again`); } while (spoiled); all.push(r);
    console.log(`\n${n}${r.errs.length ? '   (' + r.errs.join('; ') + ')' : ''}`);
    for (const [k, v] of Object.entries(r.rows)) console.log('  ' + k.padEnd(14) + Object.entries(v).map(([m, x]) => `${m} ${x}${m === 'fps' || m === 'lit' ? (x < TARGET[m] ? '!' : '') : m === 'done' && k === 'open' ? (x > 5000 ? '!' : '') : TARGET[m] && x > TARGET[m] ? '!' : ''}`.padEnd(14)).join(''));
  }
  if (val('--json')) writeFileSync(val('--json'), JSON.stringify({ slow, yardstick: y, when: new Date().toISOString(), scenes: all }, null, 1));
  process.exit(0);
}
