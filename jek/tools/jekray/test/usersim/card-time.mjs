/* The diffracted field on the processor and on the graphics card, side by side, on the machine it is run on: for each example, how long
   until the light is right after a part is nudged (three times each, the middle one), and whether the
   two fields agree (JEKray.fieldCardCheck).
     node card-time.mjs [out.json]          BENCHES=youngs-double-slit,... ; USERSIM_WINDOW=1 on a laptop; USERSIM_SITE as speed.mjs */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openScreen } from './screen.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), sleep = ms => new Promise(r => setTimeout(r, ms));
const BENCHES = (process.env.BENCHES || 'poissons-spot,youngs-double-slit,tight-focus,optical-lattice,vortex-beams,optical-differentiator,michelson,laser-scanner').split(','), all = [];
const bench = n => { const d = JSON.parse(readFileSync(join(HERE, '../../../demos', n + '.jekray'), 'utf8')); d.light = { rays: false, envelope: false, field: true }; return d; };
for (const n of BENCHES) {
  const s = await openScreen({ out: mkdtempSync(join(tmpdir(), 'jekray-card-')), size: '1366x768', filmed: false, path: '/jek/tools/jekray.html' }), row = { bench: n };
  const ask = e => { let t; return Promise.race([s.ask(`(async()=>{${e}})()`), new Promise((_, no) => { t = setTimeout(() => no(new Error('no answer in 90 s')), 90000); })]).finally(() => clearTimeout(t)); };
  try {
    for (let i = 0; i < 240 && !await s.ask('!!(window.JEKray && JEKray.serialize)').catch(() => false); i++) await sleep(250);
    await s.xdo('key', 'Escape'); await sleep(500);
    await ask(`JEKray.load(${JSON.stringify(bench(n))}); await JEKray.settled(60000)`);
    for (const on of ['Cpu', 'Card']) {
      const r = JSON.parse(await ask(`const J=JEKray,b=document.getElementById('btnFieldOn${on}');if(b.disabled)return JSON.stringify({off:b.title});b.click();await J.settled(60000);
        const e=J.project().elements.find(q=>q.type==='source'),T=[];for(let i=1;i<=3;i++){const t=performance.now();J.set(e.name,{w0:(e.w0||1)*(1+0.01*i)});const ok=await J.settled(25000);T.push(ok?Math.round(performance.now()-t-320):null)}
        return JSON.stringify({nudge:T.sort((a,b)=>(a??1e9)-(b??1e9))[1],on:J.fieldCard()})`));
      row[on.toLowerCase()] = { nudge: r.nudge, off: r.off, gpu: r.on && r.on.gpu, card: r.on && r.on.card };
    }
    row.check = JSON.parse(await ask(`const c=await JEKray.fieldCardCheck();delete c.lin;return JSON.stringify(c)`));
  } catch (err) { row.err = String(err && err.message || err); }
  await Promise.resolve(s.close && s.close()).catch(() => {});
  all.push(row); console.log(JSON.stringify(row));
}
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(all, null, 1));
process.exit(0);
