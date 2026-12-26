/* JEKsuite in a browser (Playwright), against the stand-in API (fake-api.mjs): what a person sees signed out and
   signed in, and where each thing they do sends them. check(pw, base) returns [{ name, ok, why }]; shots, when
   given a folder, keeps pictures of the page signed in, dark and light. */
import { route } from './fake-api.mjs';

export async function check(pw, base, shots) {
  const out = [], ok = (name, pass, why) => out.push({ name, ok: !!pass, why: pass ? '' : why });
  const b = await pw.chromium.launch();
  try {
    // signed out: the ways in, and the apps
    {
      const p = await b.newPage({ viewport: { width: 1300, height: 860 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
      await route(p, { signedIn: false });
      await p.goto(base + '/jek/tools/jeksuite.html');
      await p.waitForSelector('#homeSignIn', { timeout: 10000 }).catch(() => {});
      const s = await p.evaluate(() => ({ signIn: !!document.getElementById('homeSignIn'), apps: [...document.querySelectorAll('.rt-happlinks button')].map(a => a.textContent), cards: document.querySelectorAll('.rt-happ').length, appsBtn: !!document.getElementById('homeApps'), btn: document.getElementById('btnAcct').textContent }));
      ok('Signed out: a sign-in panel, and the apps under it as buttons (no cards, no Apps button), JEKrf and JEKion not among them (experimental, for accounts)', s.signIn && s.apps.join() === 'Open JEKray,Open Optics designer,Open Coating designer,Open JEKcad' && !s.cards && !s.appsBtn && s.btn === 'Sign in', JSON.stringify(s));
      await p.click('#homeSignIn');
      const menu = await p.evaluate(() => [...document.querySelectorAll('.rt-hmenu button')].map(x => x.textContent));
      ok('Signed out: Sign in offers Google, Microsoft and email', ['Continue with Google', 'Continue with Microsoft (university or work)', 'Continue with email'].every(t => menu.includes(t)), menu.join(' | '));
      await p.keyboard.press('Escape');
      await p.evaluate(() => [...document.querySelectorAll('.rt-happlinks button')].find(x => x.textContent === 'Open JEKcad').click());
      const op = await p.evaluate(() => window.__opened.slice(-1)[0]);
      ok('Signed out: an app opens in its own tab', op && op[0] === '/jek/tools/jekcad.html' && op[1] === 'jekcad', JSON.stringify(op));
      await p.click('#homeNew');
      await p.evaluate(() => [...document.querySelectorAll('.rt-hmenu button')].find(x => x.textContent === 'JEKray bench').click());
      const nw = await p.evaluate(() => window.__opened.slice(-1)[0]);
      ok('Signed out: New › JEKray bench starts one in the app itself (#new)', nw && nw[0] === '/jek/tools/jekray.html#new', JSON.stringify(nw));
      // an app's launch page, signed out: what it does, the ways to start, and a sign-in line for its benches
      await p.evaluate(() => [...document.querySelectorAll('#homeRail button')].find(x => x.textContent === 'JEKray').click());
      await p.waitForSelector('.rt-happhead', { timeout: 5000 }).catch(() => {});
      const so = await p.evaluate(() => ({ hash: location.hash, head: !!document.querySelector('.rt-happhead.jekray'), open: !!document.getElementById('appOpen'), signIn: /Sign in to see your JEKray benches/.test(document.getElementById('homeList').textContent), opened: window.__opened.length }));
      ok('Signed out: the rail’s JEKray opens its launch page here, with a sign-in line for its benches', so.hash === '#app=jekray' && so.head && so.open && so.signIn, JSON.stringify(so));
      if (shots) await p.screenshot({ path: shots + '/jeksuite-launch-signed-out.png' });
      ok('Signed out: no page errors', !errs.length, errs.join(' | '));
      await p.close();
    }
    // a free account with nothing in the cloud: what the empty list says it can do
    {
      const p = await b.newPage({ viewport: { width: 1300, height: 860 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
      await route(p, { signedIn: true, free: true });
      await p.goto(base + '/jek/tools/jeksuite.html');
      await p.waitForSelector('.rt-hempty', { timeout: 10000 }).catch(() => {});
      const list = await p.evaluate(() => (document.querySelector('.rt-hempty') || {}).textContent);
      if (shots) await p.screenshot({ path: shots + '/jeksuite-free.png' });
      await p.evaluate(() => [...document.querySelectorAll('#homeRail button')].find(x => x.textContent === 'JEKray').click());
      await p.waitForSelector('.rt-happhead', { timeout: 5000 }).catch(() => {});
      const app = await p.evaluate(() => (document.querySelector('#homeList .rt-hempty') || {}).textContent);
      ok('A free account’s empty list says that the cloud needs JEKrayPro and where its work is kept, and does not send it to Save to cloud', [list, app].every(t => /needs JEKrayPro.*in this browser/.test(t) && !/Save to cloud/.test(t)), JSON.stringify([list, app]));
      ok('A free account: no page errors', !errs.length, errs.join(' | '));
      await p.close();
    }
    // signed in: benches of both apps, the filter, opening, New, the account menu, history
    {
      const p = await b.newPage({ viewport: { width: 1300, height: 860 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
      const calls = await route(p, { signedIn: true });
      await p.addInitScript(() => { try { localStorage.removeItem('jek-home-view'); } catch (e) { /* fine */ } });
      await p.goto(base + '/jek/tools/jeksuite.html');
      await p.waitForSelector('.rt-hcard[data-bench]', { timeout: 10000 }).catch(() => {});
      const s = await p.evaluate(() => ({ benches: [...document.querySelectorAll('.rt-hcard[data-bench]')].map(c => c.dataset.bench), tools: [...document.querySelectorAll('.rt-hcard[data-bench] .rt-hkind')].map(t => t.textContent),
        folders: document.querySelectorAll('.rt-hcard.folder').length, cards: document.querySelectorAll('.rt-happ').length, acct: document.getElementById('btnAcct').classList.contains('in') }));
      ok('Signed in: a list first, by name, of the folders and the benches of both apps with their kinds, no app cards', s.benches.join() === 'b2,b1' && s.tools.join() === 'JEKion bench,JEKray bench' && s.folders === 2 && !s.cards && s.acct, JSON.stringify(s));
      if (shots) await p.screenshot({ path: shots + '/jeksuite-dark.png' });
      const rail = await p.evaluate(() => [...document.querySelectorAll('#homeRail button')].map(x => x.textContent));
      const tree = await p.evaluate(() => [...document.querySelectorAll('#homeRail .rt-htnode .rt-htgo')].map(x => x.textContent));
      await p.click('#homeKinds'); const chips0 = await p.evaluate(() => [...document.querySelectorAll('.rt-hmenu button')].map(x => x.textContent)); await p.keyboard.press('Escape');
      ok('My files: the workspace’s folders as a tree in the rail, each with what it holds, and the kinds there are here under the Kind heading', tree.join() === 'Absorption4,Levisense3' && rail.includes('My files') && rail.includes('Bin') && !rail.includes('All benches') && chips0.join() === 'Every kind,Folder2,JEKion bench1,JEKray bench1' && rail.indexOf('My files') < rail.indexOf('Recent') && rail.indexOf('Shared links') < rail.indexOf('JEKray'), JSON.stringify([rail, tree, chips0]));
      // the rail's JEKion: its launch page here (not a new tab), its benches alone, the last changed picked, Open in JEKion
      const n0 = await p.evaluate(() => window.__opened.length);
      await p.evaluate(() => [...document.querySelectorAll('#homeRail button')].find(x => x.textContent === 'JEKion').click());
      await p.waitForSelector('.rt-happhead.jekion', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(200);
      const ion = await p.evaluate(() => ({ hash: location.hash, opened: window.__opened.length, benches: [...document.querySelectorAll('.rt-hcard[data-bench]')].map(c => c.dataset.bench),
        side: (document.querySelector('#homeDetails h2') || {}).textContent, cur: [...document.querySelectorAll('#homeRail button[aria-current=true]')].map(x => x.textContent) }));
      ok('The rail’s JEKion opens its launch page here: its benches alone, in the same list with the same details', ion.hash === '#app=jekion' && ion.opened === n0 && ion.benches.join() === 'b2' && ion.side === 'JEKion' && ion.cur.join() === 'JEKion', JSON.stringify(ion));
      if (shots) await p.screenshot({ path: shots + '/jeksuite-launch-jekion.png' });
      await p.click('.rt-hcard[data-bench=b2]'); await p.click('#sideOpen'); await p.waitForTimeout(200);
      const op = await p.evaluate(() => window.__opened.slice(-1)[0]);
      ok('Open in JEKion: the bench in JEKion’s tab, at #cloud=<id>', op && op[0] === '/jek/tools/jekion.html#cloud=b2' && op[1] === 'jekion', JSON.stringify(op));
      // JEKray's: a click shows a bench beside the list, a double-click or Enter opens it; its folders count its benches
      await p.evaluate(() => [...document.querySelectorAll('#homeRail button')].find(x => x.textContent === 'JEKray').click());
      await p.waitForSelector('.rt-happhead.jekray', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(300);
      const n1 = await p.evaluate(() => window.__opened.length);
      await p.click('.rt-hcard[data-bench=b1] .rt-hopen'); await p.waitForTimeout(150);
      const ray = await p.evaluate(() => ({ benches: [...document.querySelectorAll('.rt-hcard[data-bench]')].map(c => c.dataset.bench), sel: !!document.querySelector('.rt-hcard[data-bench=b1].picked') && document.querySelector('#homeDetails h2').textContent === 'Spectrophotometer', opened: window.__opened.length,
        counts: [...document.querySelectorAll('.rt-hcard.folder .rt-hcount')].map(x => x.textContent), starts: [...document.querySelectorAll('.rt-happhead button.rt-btn')].map(x => x.textContent) }));
      ok('JEKray’s launch page: its benches alone, the one clicked shown (not opened), its folders count its benches (Absorption the one in its folder Old runs), New bench (its designers are in the rail, under it)', ray.benches.join() === 'b1' && ray.sel && ray.opened === n1 && ray.counts.join() === '1 bench,1 bench'
        && ray.starts.join('|') === 'Open JEKray|New bench', JSON.stringify(ray));
      if (shots) await p.screenshot({ path: shots + '/jeksuite-launch-dark.png' });
      await p.dblclick('.rt-hcard[data-bench=b1] .rt-hopen'); await p.waitForTimeout(150);
      const dbl = await p.evaluate(() => window.__opened.slice(-1)[0]);
      await p.focus('.rt-hcard[data-bench=b1] .rt-hopen'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
      const ent = await p.evaluate(() => [window.__opened.slice(-1)[0], window.__opened.length]);
      ok('A double-click, or Enter, opens the bench in JEKray', dbl && dbl[0] === '/jek/tools/jekray.html#cloud=b1' && ent[0][0] === '/jek/tools/jekray.html#cloud=b1' && ent[1] === n1 + 2, JSON.stringify([dbl, ent]));
      // anything else in the rail leaves it; the back button comes back to it
      await p.evaluate(() => [...document.querySelectorAll('#homeRail button')].find(x => x.textContent === 'My files' || x.textContent === 'All benches').click());
      await p.waitForTimeout(300);
      const left = await p.evaluate(() => ({ hash: location.hash, head: !!document.querySelector('.rt-happhead'), benches: [...document.querySelectorAll('.rt-hcard[data-bench]')].map(c => c.dataset.bench) }));
      await p.goBack(); await p.waitForTimeout(400);
      const back = await p.evaluate(() => ({ hash: location.hash, head: !!document.querySelector('.rt-happhead.jekray') }));
      ok('My files in the rail leaves the launch page; Back returns to it', !left.hash && !left.head && left.benches.join() === 'b2,b1' && back.hash === '#app=jekray' && back.head, JSON.stringify([left, back]));
      await p.evaluate(() => [...document.querySelectorAll('#homeRail button')].find(x => x.textContent === 'All benches' || x.textContent === 'My files').click());
      await p.waitForTimeout(300);
      await p.dblclick('.rt-hcard[data-bench=b1] .rt-hname'); await p.waitForTimeout(200);
      const op2 = await p.evaluate(() => window.__opened.slice(-1)[0]);
      ok('A JEKray bench opens in JEKray’s tab', op2 && op2[0] === '/jek/tools/jekray.html#cloud=b1' && op2[1] === 'jekray', JSON.stringify(op2));
      // New: only what can be started (opening an app is on its page), a bench in each app first, then JEKray's designers
      await p.click('#homeNew');
      const kinds = await p.evaluate(() => [...document.querySelectorAll('.rt-hmenu button')].map(x => x.textContent));
      const subs = await p.evaluate(() => [...document.querySelectorAll('.rt-hmenu button.rt-hsub')].map(x => x.textContent));
      ok('New offers a folder, and a bench in each app, each one’s designers under it (JEKray’s optical design and coating, JEKrf’s RF design), and no way to merely open an app', kinds.join('|') === 'Folder|JEKray bench|Optical design|Coating|JEKrf bench|RF design|JEKion bench|JEKcad part studio' && subs.join('|') === 'Optical design|Coating|RF design', kinds.join('|') + ' / ' + subs.join('|'));
      await p.evaluate(() => [...document.querySelectorAll('.rt-hmenu button')].find(x => x.textContent === 'Optical design').click());
      await p.click('#spaceNewMake'); await p.waitForTimeout(400);
      const op3 = await p.evaluate(() => window.__opened.slice(-1)[0]);
      ok('New › Optical design: a design (.optic) made in the cloud, opened in the Optics designer’s tab', op3 && op3[0] === '/jek/tools/jekray.html?optic#cloud=bnew' && op3[1] === 'jekoptic' && calls.some(c => c === 'POST /v1/workspaces/w_me/benches'), JSON.stringify(op3));
      await p.click('#homeNew');
      await p.evaluate(() => [...document.querySelectorAll('.rt-hmenu button')].find(x => x.textContent === 'JEKion bench').click());
      await p.click('#spaceNewMake'); await p.waitForTimeout(400);
      const op4 = await p.evaluate(() => window.__opened.slice(-1)[0]);
      ok('New › JEKion bench: made in the cloud and opened in JEKion', op4 && op4[0] === '/jek/tools/jekion.html#cloud=bnew', JSON.stringify(op4));
      await p.click('#homeNew');
      await p.evaluate(() => [...document.querySelectorAll('.rt-hmenu button')].find(x => x.textContent === 'Coating').click());
      const film = await p.evaluate(() => ({ title: document.getElementById('spaceNewTitle').textContent, name: document.getElementById('spaceNewName').value }));
      const posted = p.waitForRequest(r => r.method() === 'POST' && /\/v1\/workspaces\/w_me\/benches$/.test(r.url()));
      await p.click('#spaceNewMake');
      const body = JSON.parse((await posted).postData()); await p.waitForTimeout(300);
      const op5 = await p.evaluate(() => window.__opened.slice(-1)[0]);
      ok('New › Coating: an untitled coating made in the cloud (a .jekfilm) and opened in the Coating designer’s tab', film.title === 'New Coating' && film.name === 'Untitled coating' && JSON.parse(body.content).format === 'jekfilm'
        && op5 && op5[0] === '/jek/tools/jekfilm.html#cloud=bnew' && op5[1] === 'jekfilm', JSON.stringify([film, op5]));
      await p.click('#homeNew');
      await p.evaluate(() => [...document.querySelectorAll('.rt-hmenu button')].find(x => x.textContent === 'JEKcad part studio').click());
      const cad = await p.evaluate(() => ({ title: document.getElementById('spaceNewTitle').textContent, name: document.getElementById('spaceNewName').value }));
      const postedCad = p.waitForRequest(r => r.method() === 'POST' && /\/v1\/workspaces\/w_me\/benches$/.test(r.url()));
      await p.click('#spaceNewMake');
      const cadBody = JSON.parse((await postedCad).postData()); await p.waitForTimeout(300);
      const op6 = await p.evaluate(() => window.__opened.slice(-1)[0]);
      ok('New › JEKcad part studio: an empty .jekcad made in the cloud and opened in JEKcad’s tab', cad.title === 'New JEKcad part studio' && cad.name === 'Untitled part studio' && JSON.parse(cadBody.content).format === 'jekcad'
        && op6 && op6[0] === '/jek/tools/jekcad.html#cloud=bnew' && op6[1] === 'jekcad', JSON.stringify([cad, op6]));
      // the account menu: plan, teams, theme
      await p.click('#btnAcct');
      const acct = await p.evaluate(() => document.querySelector('.rt-hmenu').innerText);
      ok('The account menu: plans, teams, billing, theme', /Levitation lab…/.test(acct) && /Create a team…/.test(acct) && /Billing and invoices…/.test(acct) && /Theme/.test(acct), acct.slice(0, 300));
      await p.evaluate(() => [...document.querySelectorAll('.rt-hmenu button')].find(x => x.textContent === 'Levitation lab…').click());
      await p.waitForSelector('#teamDialog[open] table', { timeout: 5000 }).catch(() => {});
      ok('A team opens with its members', await p.evaluate(() => document.getElementById('teamDialog').open && /Jo Kelly/.test(document.getElementById('teamBody').textContent)), 'no team dialog');
      await p.click('#teamClose');
      // a bench's history
      await p.click('.rt-hcard[data-bench=b1] .rt-hmore');
      await p.evaluate(() => [...document.querySelectorAll('.rt-hmenu button')].find(x => x.textContent === 'History').click());
      await p.waitForSelector('.rt-hevs', { timeout: 5000 }).catch(() => {});
      const hist = await p.evaluate(() => document.querySelectorAll('.rt-hev').length);
      ok('A bench’s history: its versions', hist === 2, 'rows ' + hist);
      await p.getByText('Compare…', { exact: true }).first().click();
      await p.getByText('Compare with v7', { exact: true }).click();
      await p.waitForSelector('#diffBody .rt-difflist');
      const diff = await p.locator('#diffBody .fields').allTextContents();
      ok('Comparing in reverse selection order shows older values first, then the newer ones', diff.join('|') === 'x: 60 to 70|off to on', JSON.stringify(diff));
      await p.click('#diffClose');
      await checkUnlike(p, ok);
      // a version restored: the picture of what was there before is not shown for it, until an app saves a new one; and the apps are told
      const b1 = calls.data.benches.w1 ? calls.data.benches.w1.find(x => x.id === 'b1') : Object.values(calls.data.benches).flat().find(x => x.id === 'b1');
      b1.thumb = '/v1/benches/b1/thumb?k=old';
      await p.evaluate(() => { window.__told = []; new BroadcastChannel('jek-cloud').onmessage = e => window.__told.push(e.data); location.hash = '#history=b1'; });
      await p.waitForSelector('.rt-hside img', { timeout: 5000 }).catch(() => {});
      const pic0 = await p.evaluate(() => !!document.querySelector('.rt-hside img'));
      await p.evaluate(() => [...document.querySelectorAll('.rt-hev button')].find(x => x.textContent === 'Restore').click());
      await p.waitForFunction(() => !document.querySelector('.rt-hside img'), null, { timeout: 5000 }).catch(() => {});
      const pic1 = await p.evaluate(() => ({ side: !!document.querySelector('.rt-hside img'), told: window.__told, hash: location.hash }));
      b1.thumb = '/v1/benches/b1/thumb?k=new'; await p.evaluate(() => { location.hash = '#history=b1'; }); await p.waitForSelector('.rt-hside img', { timeout: 5000 }).catch(() => {});
      const pic2 = await p.evaluate(() => !!document.querySelector('.rt-hside img')); delete b1.thumb;
      ok('#history=<id> opens a bench’s history (an app’s File › History of this bench…), again when asked again; a version restored shows no picture of the one before; the apps are told', pic0 && !pic1.side && pic2 && pic1.hash === '#versions=b1' && pic1.told.some(m => m.id === 'b1' && m.changed), JSON.stringify([pic0, pic1, pic2]));
      // the team's workspace
      await p.evaluate(() => [...document.querySelectorAll('#homeRail button')].find(x => x.textContent === 'Levitation lab').click());
      await p.waitForSelector('.rt-hcard[data-bench=b4]', { timeout: 5000 }).catch(() => {});
      ok('A team’s workspace: its benches', await p.evaluate(() => !!document.querySelector('.rt-hcard[data-bench=b4]')), 'no b4');
      if (shots) {
        await p.evaluate(() => [...document.querySelectorAll('#homeRail button')].find(x => x.textContent === 'My files').click());
        await p.evaluate(() => { localStorage.setItem('jekray-theme', 'light'); document.documentElement.dataset.rtTheme = 'light'; });
        await p.waitForTimeout(500);
        await p.screenshot({ path: shots + '/jeksuite-light.png' });
        await p.evaluate(() => { location.hash = 'app=jekray'; }); await p.waitForTimeout(600);
        await p.screenshot({ path: shots + '/jeksuite-launch-light.png' });
        await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(400);
        await p.screenshot({ path: shots + '/jeksuite-launch-phone.png', fullPage: true });
        await p.evaluate(() => { location.hash = ''; }); await p.waitForTimeout(500);
        await p.screenshot({ path: shots + '/jeksuite-phone.png' });
      }
      ok('Signed in: no page errors', !errs.length, errs.join(' | '));
      await p.close();
    }
    // a link to an app's launch page: #app=jekion
    {
      const p = await b.newPage({ viewport: { width: 1300, height: 860 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
      await route(p, { signedIn: true });
      await p.goto(base + '/jek/tools/jeksuite.html#app=jekion');
      await p.waitForSelector('.rt-happhead.jekion', { timeout: 10000 }).catch(() => {}); await p.waitForTimeout(200);
      const d = await p.evaluate(() => ({ benches: [...document.querySelectorAll('.rt-hcard[data-bench]')].map(c => c.dataset.bench), where: document.getElementById('homeWhere').textContent }));
      ok('#app=jekion opens JEKion’s launch page', d.benches.join() === 'b2' && d.where === 'JEKion' && !errs.length, JSON.stringify(d) + errs.join(' | '));
      await p.close();
    }
    // experimental features: off, JEKion is out of the rail and New; JEKsuite's dialog turns it on, for every app
    {
      const p = await b.newPage({ viewport: { width: 1300, height: 860 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
      await route(p, { signedIn: true, exp: false });
      await p.goto(base + '/jek/tools/jeksuite.html');
      await p.waitForSelector('.rt-hcard[data-bench]', { timeout: 10000 }).catch(() => {}); await p.waitForTimeout(300);
      const rail = () => p.evaluate(() => [...document.querySelectorAll('#homeRail .rt-happbtn')].map(x => x.textContent));
      const off = await rail();
      await p.click('#homeNew');
      const kinds = await p.evaluate(() => [...document.querySelectorAll('.rt-hmenu button')].map(x => x.textContent));
      await p.keyboard.press('Escape');
      await p.click('#btnAcct');
      await p.evaluate(() => document.getElementById('homeExp').click());
      await p.waitForSelector('#homeExpDialog[open]', { timeout: 5000 }).catch(() => {});
      const dlg = await p.evaluate(() => ({ apps: [...document.querySelectorAll('#homeExpDialog [data-exp]')].map(x => x.dataset.exp), on: document.getElementById('homeExpOn').checked }));
      // the window's list: the search box and the filters leave the rows that match, and the row picked is described
      await p.fill('#homeExpFind', 'degenerate');
      const found = await p.evaluate(() => ({ rows: [...document.querySelectorAll('#homeExpList li:not([hidden])')].map(x => x.dataset.key), about: document.querySelector('#homeExpAbout h3').textContent }));
      await p.fill('#homeExpFind', 'no such thing');
      const nothing = await p.evaluate(() => ({ rows: document.querySelectorAll('#homeExpList li:not([hidden])').length, note: !document.querySelector('#homeExpDialog .rt-exppane .rt-expnone').hidden }));
      await p.fill('#homeExpFind', ''); await p.click('.rt-expfilter[data-show="Apps"]');
      const appsOnly = await p.evaluate(() => [...document.querySelectorAll('#homeExpList li:not([hidden])')].map(x => x.dataset.key));
      await p.click('.rt-expfilter[data-show="All"]'); await p.click('#homeExpList li[data-key="pic"] .rt-exprow');
      const pickedRow = await p.evaluate(() => ({ about: document.querySelector('#homeExpAbout h3').textContent, count: document.getElementById('homeExpCount').textContent }));
      await p.click('#homeExpAboutOn');
      const unticked = await p.evaluate(() => ({ row: document.querySelector('#homeExpList [data-exp="pic"]').checked, kept: JSON.parse(localStorage.getItem('jek-raytracer-experimental-picks') || '{}').pic }));
      await p.click('#homeExpAboutOn');
      ok('The Experimental features window: the search box and the filters leave the rows that match, the row picked is described beside the list, and its tick there is the row\u2019s', found.rows.join() === 'cavx' && /degenerate/.test(found.about) && nothing.rows === 0 && nothing.note && appsOnly.join() === 'jekrf,jekion' && pickedRow.about === 'Photonic circuits' && pickedRow.count === 'All off' && unticked.row === false && unticked.kept === false, JSON.stringify([found, nothing, appsOnly, pickedRow, unticked]));
      await p.click('#homeExpOn'); await p.waitForTimeout(300);
      const stored = await p.evaluate(() => localStorage.getItem('jek-raytracer-experimental'));
      await p.evaluate(() => document.getElementById('homeExpDialog').close()); await p.waitForTimeout(300);
      const on = await rail();
      ok('Experimental features off: JEKrf, its RF designer and JEKion are not in the rail or New', !off.includes('JEKion') && !off.includes('JEKrf') && !off.includes('RF designer') && !kinds.includes('JEKion bench') && !kinds.includes('RF design') && off.includes('JEKcad'), JSON.stringify([off, kinds]));
      ok('The account menu’s Experimental features: the apps JEKrf and JEKion first, the switch kept for every app, both then in the rail', dlg.apps.slice(0, 2).join() === 'jekrf,jekion' && dlg.apps.includes('pic') && !dlg.on && stored === '1' && on.includes('JEKion') && on.includes('JEKrf') && !errs.length, JSON.stringify([dlg, stored, on, errs]));
      await p.goto(base + '/jek/tools/jeksuite.html#experimental');
      await p.waitForSelector('#homeExpDialog[open]', { timeout: 5000 }).catch(() => {});
      ok('#experimental (JEKray’s Help item) opens the dialog', !!(await p.$('#homeExpDialog[open]')), '');
      await p.close();
    }
    // JEKray's designers: under it in the rail, indented; the Optics designer's page lists its designs (.optic), and
    // New there makes one in the cloud, opened in the designer's own tab
    {
      const p = await b.newPage({ viewport: { width: 1300, height: 860 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
      const calls = await route(p, { signedIn: true });
      await p.goto(base + '/jek/tools/jeksuite.html#app=jekoptic');
      await p.waitForSelector('.rt-happhead.jekoptic', { timeout: 10000 }).catch(() => {}); await p.waitForTimeout(300);
      const d = await p.evaluate(() => ({ rail: [...document.querySelectorAll('#homeRail .rt-happbtn')].map(x => (x.classList.contains('rt-hsub') ? '  ' : '') + x.textContent),
        head: document.querySelector('.rt-happhead h2').textContent, parent: (document.querySelector('.rt-happhead .rt-hparent') || {}).textContent, held: !!document.getElementById('appHeld'),
        benches: document.querySelectorAll('.rt-hcard[data-bench]').length, counts: [...document.querySelectorAll('.rt-hcard.folder:not([hidden]) .rt-hcount')].map(x => x.textContent), where: document.getElementById('homeWhere').textContent }));
      ok('The rail lists each app’s designers under it, indented: JEKray’s Optics and Coating designers, JEKrf’s RF designer; then JEKion and JEKcad', d.rail.join('|') === 'JEKray|  Optics designer|  Coating designer|JEKrf|  RF designer|JEKion|JEKcad', d.rail.join('|'));
      ok('#app=jekoptic: the Optics designer’s page, JEKray above its name, its designs alone, counted in their folder', d.head === 'Optics designer' && d.parent === 'JEKray' && !d.held && !d.benches && d.counts.join() === '1 optical design' && d.where === 'Optics designer', JSON.stringify(d));
      const posted = p.waitForRequest(r => r.method() === 'POST' && /\/v1\/workspaces\/w_me\/benches$/.test(r.url()));
      await p.click('#appNew'); await p.click('#spaceNewMake');
      const made = JSON.parse(JSON.parse((await posted).postData()).content); await p.waitForTimeout(300);
      const op = await p.evaluate(() => window.__opened.slice(-1)[0]);
      ok('New optical design: a .optic made in the cloud (its own uid), opened in the Optics designer’s tab', made.format === 'jekoptic' && /^o[a-z0-9]{8,}$/.test(made.uid) && op && op[0] === '/jek/tools/jekray.html?optic#cloud=bnew' && op[1] === 'jekoptic', JSON.stringify([made, op]));
      await p.click('#appOpen'); await p.waitForTimeout(200);
      const op2 = await p.evaluate(() => window.__opened.slice(-1)[0]);
      ok('Open Optics designer: its own page, in its own tab', op2 && op2[0] === '/jek/tools/jekray.html?optic' && op2[1] === 'jekoptic', JSON.stringify(op2));
      if (shots) await p.screenshot({ path: shots + '/jeksuite-launch-jekoptic.png' });
      ok('The Optics designer’s page: no page errors', !errs.length, errs.join(' | '));
      await p.close();
    }
    // JEKfilm's launch page: its coatings alone, in their folders, counted as coatings; one opens in JEKfilm
    {
      const p = await b.newPage({ viewport: { width: 1300, height: 860 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
      await route(p, { signedIn: true });
      await p.goto(base + '/jek/tools/jeksuite.html#app=jekfilm');
      await p.waitForSelector('.rt-happhead.jekfilm', { timeout: 10000 }).catch(() => {}); await p.waitForTimeout(300);
      const d = await p.evaluate(() => ({ benches: [...document.querySelectorAll('.rt-hcard[data-bench]')].map(c => c.dataset.bench), counts: [...document.querySelectorAll('.rt-hcard.folder:not([hidden]) .rt-hcount')].map(x => x.textContent), put: [...document.querySelectorAll('.rt-hcard.folder[hidden]')].map(c => c.dataset.folder),
        starts: [...document.querySelectorAll('.rt-happhead button.rt-btn')].map(x => x.textContent), about: !!document.querySelector('.rt-happhead a') }));
      ok('#app=jekfilm: the Coating designer’s launch page, its coatings counted in their folders, a folder with none of them not shown, New coating, About', !d.benches.length && d.counts.join() === '1 coating' && d.put.join() === 'f1' && d.starts.join('|') === 'Open Coating designer|New coating' && d.about, JSON.stringify(d));
      await p.dblclick('.rt-hcard.folder:has-text("Absorption")');
      await p.waitForSelector('.rt-hcard[data-bench=b5]', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(200);
      const tag = await p.evaluate(() => { const c = document.querySelector('.rt-hcard[data-bench=b5]'); return c && [c.querySelector('.rt-hkind').textContent, c.querySelector('.rt-hkindic').className, c.querySelector('.rt-hopen').title]; });
      await p.click('.rt-hcard[data-bench=b5]'); await p.click('#sideOpen'); await p.waitForTimeout(200);
      const op = await p.evaluate(() => window.__opened.slice(-1)[0]);
      ok('A coating in its folder, marked Coating, opens in the Coating designer’s tab', tag && tag[0] === 'Coating' && /jekfilm/.test(tag[1]) && /opens it in Coating designer/.test(tag[2]) && op && op[0] === '/jek/tools/jekfilm.html#cloud=b5' && op[1] === 'jekfilm', JSON.stringify([tag, op]));
      if (shots) await p.screenshot({ path: shots + '/jeksuite-launch-jekfilm.png' });
      ok('JEKfilm’s launch page: no page errors', !errs.length, errs.join(' | '));
      await p.close();
    }
    // JEKcad's launch page: its part studios alone, counted in their folders; one opens in JEKcad's tab
    {
      const p = await b.newPage({ viewport: { width: 1300, height: 860 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
      await route(p, { signedIn: true });
      await p.goto(base + '/jek/tools/jeksuite.html#app=jekcad');
      await p.waitForSelector('.rt-happhead.jekcad', { timeout: 10000 }).catch(() => {}); await p.waitForTimeout(300);
      const d = await p.evaluate(() => ({ counts: [...document.querySelectorAll('.rt-hcard.folder .rt-hcount')].map(x => x.textContent), starts: [...document.querySelectorAll('.rt-happhead button.rt-btn')].map(x => x.textContent), where: document.getElementById('homeWhere').textContent }));
      ok('#app=jekcad: JEKcad’s launch page, its part studios counted in their folders (one the API marked JEKray’s among them, known by its content), New part studio', d.where === 'JEKcad' && d.counts.join() === '1 part studio,1 part studio' && d.starts.join('|') === 'Open JEKcad|New part studio', JSON.stringify(d));
      await p.dblclick('.rt-hcard.folder:has-text("Levisense")');
      await p.waitForSelector('.rt-hcard[data-bench=b6]', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(200);
      const tag = await p.evaluate(() => { const c = document.querySelector('.rt-hcard[data-bench=b6]'); return c && [c.querySelector('.rt-hkind').textContent, c.querySelector('.rt-hkindic').className]; });
      await p.click('.rt-hcard[data-bench=b6]'); await p.click('#sideOpen'); await p.waitForTimeout(200);
      const op = await p.evaluate(() => window.__opened.slice(-1)[0]);
      ok('A part studio in its folder, marked JEKcad, opens in JEKcad’s tab', tag && tag[0] === 'JEKcad part' && /jekcad/.test(tag[1]) && op && op[0] === '/jek/tools/jekcad.html#cloud=b6' && op[1] === 'jekcad', JSON.stringify([tag, op]));
      if (shots) await p.screenshot({ path: shots + '/jeksuite-launch-jekcad.png' });
      ok('JEKcad’s launch page: no page errors', !errs.length, errs.join(' | '));
      await p.close();
    }
    // the file system: the tree, the chips, the table, picking, dragging, names typed in place
    {
      const p = await b.newPage({ viewport: { width: 1300, height: 860 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
      const calls = await route(p, { signedIn: true });
      await p.goto(base + '/jek/tools/jeksuite.html');
      await p.waitForSelector('.rt-hcard[data-bench]', { timeout: 10000 }).catch(() => {}); await p.waitForTimeout(300);
      const benchesNow = () => p.evaluate(() => [...document.querySelectorAll('.rt-hcard[data-bench]')].map(c => c.dataset.bench));
      const railGo = t => p.evaluate(t => [...document.querySelectorAll('#homeRail button')].find(x => x.textContent.startsWith(t)).click(), t);
      const sent = re => calls.filter(c => re.test(c));
      // a folder's card says what it holds; a bench with no picture has its app's mark
      const cards = await p.evaluate(() => ({ counts: [...document.querySelectorAll('.rt-hcard.folder')].map(c => c.querySelector('.rt-hcount').textContent + ': ' + c.querySelector('.rt-hcount').title),
        pics: [...document.querySelectorAll('.rt-hcard[data-bench] .rt-hkindic')].map(x => x.className.split(' ').pop() + (x.querySelector('svg') ? '' : '?')) }));
      ok('A folder’s row: how many things are in it, and in its tip what of each app’s, counting the folders inside; a file: its app’s mark', cards.counts.join('|') === '3 items: 1 folder, 4 items, with what is in the folders inside it: 1 JEKray bench, 1 coating, 1 JEKcad part studio, 1 file|3 items: 3 items, with what is in the folders inside it: 1 JEKray bench, 1 optical design, 1 JEKcad part studio' && cards.pics.join() === 'jekion,jekray', JSON.stringify(cards));
      // the Kind heading's menu: one kind alone, and again all
      const kind = async t => { await p.click('#homeKinds'); await p.evaluate(t => [...document.querySelectorAll('.rt-hmenu button')].find(x => x.textContent.startsWith(t)).click(), t); await p.waitForTimeout(300); };
      await kind('JEKion bench');
      const one = await benchesNow(), onlySaid = await p.textContent('#homeOnly'), foldersThen = await p.locator('.rt-hcard.folder').count();
      await p.click('#homeOnly button'); await p.waitForTimeout(300);
      ok('The Kind heading’s menu shows one kind alone, saying plainly that it does; Show all brings all of them back', one.join() === 'b2' && !foldersThen && onlySaid === 'Only JEKion benches shown: 1 of 4 items. Show all' && (await benchesNow()).join() === 'b2,b1' && !(await p.$('#homeOnly')), JSON.stringify([one, onlySaid]));
      // the tree: a folder with folders in it opens; a folder in it goes there
      await p.click('#homeRail .rt-htnode[data-tree=f2] .rt-htwist'); await p.waitForSelector('#homeRail .rt-htnode[data-tree=f3]', { timeout: 5000 }).catch(() => {});
      await p.click('#homeRail .rt-htnode[data-tree=f3] .rt-htgo'); await p.waitForSelector('.rt-hcard[data-bench=b7]', { timeout: 5000 }).catch(() => {});
      const deep = await p.evaluate(() => ({ crumbs: document.getElementById('homeCrumbs').textContent, cur: [...document.querySelectorAll('#homeRail [aria-current=true]')].map(x => x.textContent) }));
      ok('The tree opens a folder’s folders and goes to one', (await benchesNow()).join() === 'b10,b7' && deep.crumbs === 'My files › Absorption › Old runs' && deep.cur.join() === 'Old runs2', JSON.stringify(deep));
      // a file kept in the folder (an STL): tagged with its kind, its picture a file's mark; downloaded on a click; its menu
      // without History or Fork; files from this computer uploaded into the folder shown; no My parts in the rail
      const fileCard = await p.evaluate(() => { const c = document.querySelector('.rt-hcard[data-bench=b10]'); return c && { tag: c.querySelector('.rt-hkind').textContent, pic: c.querySelector('.rt-hkindic').className }; });
      const dl = p.waitForEvent('download', { timeout: 5000 }).catch(() => null);
      await p.dblclick('.rt-hcard[data-bench=b10] .rt-hname');
      const got = await dl;
      await p.click('.rt-hcard[data-bench=b10] .rt-hmore');
      const fileMenu = await p.evaluate(() => [...document.querySelectorAll('.rt-hmenu [role=menuitem]')].map(x => x.textContent));
      await p.keyboard.press('Escape');
      const upBtn = await p.$('#cmdUpload');
      const chooser = p.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null);
      if (upBtn) await upBtn.click();
      const fc = await chooser;
      const stl = Buffer.alloc(184); stl.writeUInt32LE(2, 80);
      if (fc) await fc.setFiles([{ name: 'Mirror mount.stl', mimeType: 'model/stl', buffer: stl }, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') }]);
      await p.waitForSelector('.rt-hcard[data-bench=bup]', { timeout: 5000 }).catch(() => {});
      const upped = sent(/^POST \/v1\/workspaces\/w_me\/files/);
      const railNow = await p.evaluate(() => [...document.querySelectorAll('#homeRail button')].map(x => x.textContent));
      ok('A file in a folder: its kind, downloaded on a double-click, its own menu; files from this computer uploaded into the folder shown (only kinds the apps read); no My parts', fileCard && fileCard.tag === 'STL file' && /file/.test(fileCard.pic) && got && got.suggestedFilename() === 'Cage plate.stl'
        && fileMenu.join() === 'Download,Upload a new version…,CutCtrl+X,CopyCtrl+C,Rename,Move to…,Delete' && upped.length === 1 && /name=Mirror\+mount\.stl&folder=f3/.test(upped[0]) && !railNow.some(x => /parts/i.test(x)), JSON.stringify([fileCard, got && got.suggestedFilename(), fileMenu, upped, railNow]));
      // Recent as cards: where each bench is, as a link there
      await railGo('Recent'); await p.waitForSelector('.rt-hcard[data-bench=b7]', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(200);
      const where = await p.evaluate(() => (document.querySelector('.rt-hcard[data-bench=b7] .rt-hc.where') || {}).textContent);
      // picking: a click, Shift for a run, Ctrl+A for all, Escape for none
      await p.click('.rt-hcard[data-bench=b1] .rt-hname'); await p.click('.rt-hcard[data-bench=b6] .rt-hname', { modifiers: ['Shift'] });
      const run = await p.evaluate(() => ({ picked: [...document.querySelectorAll('.rt-hcard.picked')].map(c => c.dataset.bench), bar: document.getElementById('stripCount').textContent, opened: window.__opened.length }));
      await p.keyboard.press('Control+a');
      const all = await p.evaluate(() => document.querySelectorAll('.rt-hcard.picked').length);
      await p.keyboard.press('Escape');
      const none = await p.evaluate(() => [document.querySelectorAll('.rt-hcard.picked').length, !/selected/.test(document.getElementById('stripCount').textContent)]);
      ok('Recent: a bench’s folder in full, as a link; a click and a Shift-click pick a run (nothing opens), Ctrl+A all, Escape none', where === 'Absorption › Old runs' && run.picked.join() === 'b1,b5,b6' && run.bar === '10 items · 3 selected, 24 KB' && run.opened === 0 && all === 10 && none[0] === 0 && none[1], JSON.stringify([where, run, all, none]));
      // the list: a table, sorted by a heading, turned round by pressing it again
      const heads = await p.evaluate(() => [...document.querySelectorAll('.rt-hth .rt-hsort')].map(x => x.textContent.trim()));
      await p.evaluate(() => [...document.querySelectorAll('.rt-hth .rt-hsort')].find(x => x.textContent.startsWith('Name')).click()); await p.waitForTimeout(300);
      const az = await benchesNow();
      await p.evaluate(() => [...document.querySelectorAll('.rt-hth .rt-hsort')].find(x => x.textContent.startsWith('Name')).click()); await p.waitForTimeout(300);
      const za = await benchesNow();
      await p.evaluate(() => [...document.querySelectorAll('.rt-hth .rt-hsort')].find(x => x.textContent.startsWith('Kind')).click()); await p.waitForTimeout(300);
      const byApp = await p.evaluate(() => [...document.querySelectorAll('.rt-hcard[data-bench] .rt-hkind')].map(t => t.textContent));
      ok('The list is a table: Name, Kind, Folder, Changed and Size, each heading sorting by its column and turning it round', heads.join() === 'Name,Kind,Folder,Changed ▾,Size' && az.join() === 'b9,b8,b5,b10,b7,b6,b3,bup,b2,b1' && za.join() === az.slice().reverse().join()
        && byApp.join() === 'Coating,JEKcad part,JEKcad part,JEKion bench,JEKray bench,JEKray bench,JEKray bench,Optical design,STL file,STL file', JSON.stringify([heads, az, za, byApp]));
      // picked benches moved from the details, then binned with Delete
      await p.click('.rt-hcard[data-bench=b1] .rt-hname'); await p.click('.rt-hcard[data-bench=b2] .rt-hname', { modifiers: ['Control'] });
      await p.evaluate(() => [...document.querySelectorAll('#homeDetails .rt-btn')].find(x => /Move to/.test(x.textContent)).click());
      await p.click('.rt-hmenu [data-to=f1]'); await p.waitForTimeout(400);
      const movedBar = sent(/^PATCH \/v1\/benches\/b[12]$/).length;
      await p.click('.rt-hcard[data-bench=b2] .rt-hname'); await p.keyboard.press('Delete'); await p.waitForTimeout(400);
      ok('The picked benches move together from the details, and Delete bins them', movedBar === 2 && sent(/^DELETE \/v1\/benches\/b2$/).length === 1 && !(await benchesNow()).includes('b2'), JSON.stringify(calls.slice(-8)));
      // dragging: a bench onto a folder's card, onto a folder in the tree, onto the top in the breadcrumbs; a folder into a folder
      await railGo('My files'); await p.waitForSelector('.rt-hcard.folder[data-folder=f1]', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(300);
      await railGo('Levisense'); await p.waitForSelector('.rt-hcard[data-bench=b1]', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(200);
      await p.dragAndDrop('.rt-hcard[data-bench=b1]', '#homeRail .rt-htnode[data-tree=f2] .rt-htgo'); await p.waitForTimeout(400);
      const toTree = sent(/^PATCH \/v1\/benches\/b1$/).length === 2 && !(await benchesNow()).includes('b1');
      await p.dragAndDrop('.rt-hcard[data-bench=b3]', '#homeCrumbs .rt-link'); await p.waitForTimeout(400);
      const toTop = sent(/^PATCH \/v1\/benches\/b3$/).length === 1;
      await railGo('My files'); await p.waitForSelector('.rt-hcard[data-bench=b3]', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(200);
      await p.dragAndDrop('.rt-hcard[data-bench=b3]', '.rt-hcard.folder[data-folder=f2]'); await p.waitForTimeout(400);
      const toCard = sent(/^PATCH \/v1\/benches\/b3$/).length === 2 && !(await benchesNow()).includes('b3');
      await p.dragAndDrop('.rt-hcard.folder[data-folder=f1]', '.rt-hcard.folder[data-folder=f2]'); await p.waitForTimeout(400);
      const folderIn = sent(/^PATCH \/v1\/workspaces\/w_me\/folders\/f1$/).length === 1 && !(await p.$('.rt-hcard.folder[data-folder=f1]'));
      ok('Dragging: a bench onto a folder in the tree, onto the top in the breadcrumbs and onto a folder’s card; a folder into a folder', toTree && toTop && toCard && folderIn, JSON.stringify([toTree, toTop, toCard, folderIn, calls.slice(-6)]));
      // names typed in place: a folder made, a folder and a bench renamed (F2, or the menu), Escape leaving it as it was
      await p.click('#homeNew'); await p.click('.rt-hmenu button:has-text("Folder")'); await p.fill('.rt-hnewfolder input', 'Traps'); await p.keyboard.press('Enter'); await p.waitForSelector('.rt-hcard.folder[data-folder^=fnew]', { timeout: 5000 }).catch(() => {});
      const made = sent(/^POST \/v1\/workspaces\/w_me\/folders$/).length === 1;
      await p.focus('.rt-hcard.folder[data-folder=f2] .rt-hopen'); await p.keyboard.press('F2'); await p.fill('.rt-hcard.folder[data-folder=f2] .rt-hrename', 'Absorption cell'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
      const fname = await p.evaluate(() => document.querySelector('.rt-hcard.folder[data-folder=f2] .rt-hname').textContent);
      await railGo('Absorption cell'); await p.waitForSelector('.rt-hcard[data-bench=b5]', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(200);
      await p.click('.rt-hcard[data-bench=b5] .rt-hmore');
      await p.evaluate(() => [...document.querySelectorAll('.rt-hmenu button')].find(x => x.textContent === 'Rename').click());
      await p.waitForSelector('.rt-hcard[data-bench=b5] .rt-hrename', { timeout: 5000 }).catch(() => {});
      await p.fill('.rt-hcard[data-bench=b5] .rt-hrename', 'Not this'); await p.keyboard.press('Escape');
      const kept = await p.evaluate(() => document.querySelector('.rt-hcard[data-bench=b5] .rt-hname').textContent);
      await p.focus('.rt-hcard[data-bench=b5] .rt-hopen'); await p.keyboard.press('F2'); await p.fill('.rt-hcard[data-bench=b5] .rt-hrename', 'BBAR visible'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
      const bname = await p.evaluate(() => document.querySelector('.rt-hcard[data-bench=b5] .rt-hname').textContent);
      ok('Names are typed in place: a new folder, a folder and a bench renamed with F2 or the menu, Escape leaving the name alone', made && fname === 'Absorption cell' && kept === 'BBAR 450–650' && bname === 'BBAR visible' && sent(/^PATCH \/v1\/benches\/b5$/).length === 1, JSON.stringify([made, fname, kept, bname]));
      // a folder moved from its menu; folders picked with benches; a bench binned and brought back with Undo
      await railGo('My files'); await p.waitForSelector('.rt-hcard.folder[data-folder=f2]', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(300);
      const newF = await p.evaluate(() => document.querySelector('.rt-hcard.folder[data-folder^=fnew]').dataset.folder);
      await p.click('.rt-hcard.folder[data-folder=' + newF + '] .rt-hmore');
      await p.evaluate(() => [...document.querySelectorAll('.rt-hmenu button')].find(x => x.textContent === 'Move to…').click());
      await p.waitForSelector('.rt-hmenu [data-to]', { timeout: 5000 }).catch(() => {});
      const offered = await p.evaluate(() => [...document.querySelectorAll('.rt-hmenu [data-to]')].map(o => o.textContent));
      await p.click('.rt-hmenu [data-to=f2]'); await p.waitForTimeout(400);
      const fmoved = sent(new RegExp('^PATCH /v1/workspaces/w_me/folders/' + newF + '$')).length === 1 && !(await p.$('.rt-hcard.folder[data-folder=' + newF + ']'));
      ok('A folder’s menu moves it into another folder (not into itself, nor where it is)', fmoved && offered.join('|') === 'Absorption cell|Absorption cell › Levisense|Absorption cell › Old runs', JSON.stringify([fmoved, offered]));
      await railGo('Absorption cell'); await p.waitForSelector('.rt-hcard[data-bench=b5]', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(300);
      await p.click('.rt-hcard.folder[data-folder=f3] .rt-hname'); await p.click('.rt-hcard[data-bench=b5] .rt-hname', { modifiers: ['Control'] });
      const mixed = await p.evaluate(() => document.querySelector('#homeDetails .rt-hsidekind').textContent);
      await p.keyboard.press('Escape');
      const n0 = sent(/^POST \/v1\/benches\/b5\/undelete$/).length;
      await p.click('.rt-hcard[data-bench=b5] .rt-hmore');
      await p.evaluate(() => [...document.querySelectorAll('.rt-hmenu button')].find(x => x.textContent === 'Delete').click());
      await p.waitForSelector('#homeToast.act button', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(300);
      const gone = !(await benchesNow()).includes('b5'), note = await p.evaluate(() => document.getElementById('homeToast').textContent);
      await p.click('#homeToast button'); await p.waitForSelector('.rt-hcard[data-bench=b5]', { timeout: 5000 }).catch(() => {});
      ok('Folders are picked with benches; a bench binned has an Undo in its note, which brings it back', mixed === '1 folder and 1 file' && gone && /moved to the bin for 30 days Undo$/.test(note) && sent(/^POST \/v1\/benches\/b5\/undelete$/).length === n0 + 1 && (await benchesNow()).includes('b5'), JSON.stringify([mixed, gone, note]));
      // to another workspace: a bench dragged onto it in the rail, or chosen in Move to…
      await railGo('My files'); await p.waitForSelector('.rt-hcard[data-bench]', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(300);
      await railGo('Absorption cell'); await p.waitForSelector('.rt-hcard[data-bench=b8]', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(300);
      await p.dragAndDrop('.rt-hcard[data-bench=b8]', '#homeRail button:has-text("Levitation lab")'); await p.click('#spaceAskOk'); await p.waitForTimeout(500);
      const draggedOut = !(await benchesNow()).includes('b8'), said = await p.evaluate(() => document.getElementById('homeToast').textContent);
      await p.click('.rt-hcard[data-bench=b1] .rt-hmore');
      await p.evaluate(() => [...document.querySelectorAll('.rt-hmenu button')].find(x => x.textContent === 'Move to…').click());
      await p.click('.rt-hmenu [data-to="ws:w_lab"]'); await p.click('#spaceAskOk'); await p.waitForTimeout(500);
      await railGo('Levitation lab'); await p.waitForSelector('.rt-hcard[data-bench=b4]', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(300);
      const inTeam = await benchesNow();
      await railGo('My files'); await p.waitForSelector('.rt-hcard.folder', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(300);
      await railGo('Absorption cell'); await p.waitForSelector('.rt-hcard[data-bench=b5]', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(300);
      ok('A bench goes to another workspace: dragged onto it in the rail, or chosen in Move to…', draggedOut && /^Moved “Alignment cap” to Levitation lab/.test(said) && ['b1', 'b4', 'b8'].every(id => inTeam.includes(id)), JSON.stringify([draggedOut, said, inTeam]));
      // the arrows go from card to card; a fork's name is asked for in the page; the kind shown alone is kept; dark and light
      const first = (await benchesNow())[0];
      await p.focus('.rt-hcard[data-bench=' + first + '] .rt-hopen'); await p.keyboard.press('ArrowDown');
      const right = await p.evaluate(() => (document.activeElement.closest('.rt-hcard') || {}).dataset.bench);
      await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowUp');
      const up = await p.evaluate(() => (document.activeElement.closest('.rt-hcard') || {}).dataset.folder);
      await p.keyboard.press('End');
      const end = await p.evaluate(() => (document.activeElement.closest('.rt-hcard') || {}).dataset.bench);
      const here = await benchesNow();
      ok('The arrow keys go from row to row, up to the folders, End to the last', here.length > 1 && right === here[1] && !!up && end === here[here.length - 1], JSON.stringify([here, right, up, end]));
      let asked = 0; p.on('dialog', d => { asked++; d.dismiss(); });
      await p.click('.rt-hcard[data-bench=b5] .rt-hmore');
      await p.evaluate(() => [...document.querySelectorAll('.rt-hmenu button')].find(x => x.textContent === 'Make a copy…').click());
      await p.waitForSelector('#spaceNameDialog[open]', { timeout: 5000 }).catch(() => {});
      await p.fill('#spaceNameInput', 'BBAR try'); await p.click('#spaceNameOk'); await p.waitForTimeout(400);
      const forked = calls.includes('POST /v1/benches/b5/fork') && !(await p.$('#spaceNameDialog'));
      ok('A copy’s name is asked for in the page, not in the browser’s own box', forked && !asked, JSON.stringify([forked, asked]));
      await kind('Coating');
      await p.reload(); await p.waitForSelector('#homeOnly', { timeout: 10000 }).catch(() => {}); await p.waitForTimeout(400);
      const keptChip = await p.evaluate(() => (document.querySelector('#homeOnly') || {}).textContent);
      await p.evaluate(() => document.querySelector('#homeOnly button').click());
      const t0 = await p.evaluate(() => document.documentElement.dataset.rtTheme);
      await p.click('#homeTheme');
      const t1 = await p.evaluate(() => [document.documentElement.dataset.rtTheme, localStorage.getItem('jekray-theme')]);
      await p.click('#homeTheme');
      const t2 = await p.evaluate(() => document.documentElement.dataset.rtTheme);
      ok('The kind shown alone is kept for the next visit; the bar’s button turns the page light and dark', /^Only coatings shown/.test(keptChip || '') && t0 === 'dark' && t1.join() === 'light,light' && t2 === 'dark', JSON.stringify([keptChip, t0, t1, t2]));
      if (shots) { await railGo('Recent'); await p.waitForTimeout(400); await p.screenshot({ path: shots + '/jeksuite-recent.png' }); await p.click('#cmdView'); await p.click('.rt-hmenu button:has-text("Pictures")'); await p.waitForTimeout(400); await p.screenshot({ path: shots + '/jeksuite-pictures.png' }); }
      ok('The file system: no page errors', !errs.length, errs.join(' | '));
      await p.close();
    }
  } finally { await b.close(); }
  return out;
}
/* a file whose contents the comparison does not know (CB-136): Compare says so, Merge is not offered, and one that is
   asked for all the same (a bench marked another app's) is refused before anything is written */
async function checkUnlike(p, ok) {
  const cad = d => JSON.stringify({ format: 'jekcad', version: 1, name: 'Plate', features: [{ id: 'f1', type: 'extrude', depth: d }] }), wrote = [];
  let tool = 'jekcad';
  const hook = r => {
    const req = r.request(), path = new URL(req.url()).pathname, j = o => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': req.headers().origin, 'Access-Control-Allow-Credentials': 'true' }, body: JSON.stringify(o) });
    if (!/^\/v1\/benches\/unlike/.test(path) || req.method() === 'OPTIONS') return r.fallback();
    if (req.method() !== 'GET') { wrote.push(req.method() + ' ' + path); return j({ version: 9 }); }
    const b = { id: 'unlike', name: 'Plate', tool, workspace_id: 'w_me', version: 2, updated_at: 2, size_bytes: 9 };
    if (path.endsWith('/versions')) return j({ bench: b, versions: [{ version: 2, created_at: 2, size_bytes: 9 }, { version: 1, created_at: 1, size_bytes: 9 }], forks: [{ id: 'unlikefork', name: 'Plate (fork)', version: 1, created_at: 3 }], forked_from: { id: 'unlikefrom', name: 'First plate', version: 1 } });
    return j(Object.assign({ content: cad(/1$/.test(path) ? '10' : '77') }, b));
  };
  await p.route('http://localhost:8787/**', hook);
  const show = async () => { await p.evaluate(() => { location.hash = '#history=unlike'; }); await p.waitForFunction(() => document.querySelector('.rt-hev.origin') && !/history=/.test(location.hash)); };
  const said = id => p.locator('#' + id).innerText(), merges = () => p.locator('.rt-hev button').filter({ hasText: /Merge|Bring / }).count();
  await show();
  const none = await merges();
  await p.getByText('Compare…', { exact: true }).first().click();
  const at = await said('diffBody'); await p.click('#diffClose');
  // marked JEKray's: known only once its content is read
  tool = 'jekray'; await show();
  await p.getByText('Compare…', { exact: true }).first().click(); await p.getByText('Compare with v2', { exact: true }).click();
  await p.waitForFunction(() => !/Comparing/.test(document.getElementById('diffBody').textContent));
  const read = await said('diffBody'); await p.click('#diffClose');
  const offered = await merges(), refused = [];
  for (const words of ['Bring its changes into this one…', 'Bring this copy’s changes into it…', 'Bring its changes in…']) {
    await p.getByText(words, { exact: true }).click(); await p.waitForFunction(() => !/Working out/.test(document.getElementById('mergeBody').textContent));
    refused.push(/JEKcad documents cannot be merged yet/.test(await said('mergeBody')) && await p.locator('#mergeGo').isDisabled());
    await p.click('#mergeCancel');
  }
  await p.unroute('http://localhost:8787/**', hook);
  ok('A JEKcad document: Compare says it cannot be compared yet, and no Merge is offered (CB-136)', /JEKcad documents cannot be compared yet/.test(at) && !/No difference/.test(at) && none === 0, JSON.stringify([at, none]));
  ok('One marked JEKray’s is told by its content: not compared, and each Merge refused with nothing written (CB-136)', /JEKcad documents cannot be compared yet/.test(read) && offered === 3 && refused.every(Boolean) && !wrote.length, JSON.stringify([read, offered, refused, wrote]));
}
