/* JEKfilm in a browser (Playwright): the designer on its own (?test, no accounts), then against the stand-in API
   (fake-api.mjs) signed out, with a free account, and with JEKrayPro: what is gated, and the cloud. check(pw, base,
   shots) returns [{ name, ok, why }]; shots, when given a folder, keeps pictures of the page. */
import { FW_APPS, checkFolderWindow } from '../../shared/test/folder-window.mjs';
import { COATING, route } from './fake-api.mjs';

export async function check(pw, base, shots) {
  const out = [], ok = (name, pass, why) => out.push({ name, ok: !!pass, why: pass ? '' : why });
  const b = await pw.chromium.launch();
  const page = async (url, opts) => {
    const p = await b.newPage({ viewport: { width: 1300, height: 900 } }), errs = [];
    p.on('pageerror', e => errs.push(e.message));
    const api = opts ? await route(p, opts) : null;
    await p.goto(base + '/jek/tools/jekfilm.html' + url);
    await p.waitForSelector('#filmLayers', { timeout: 10000 }).catch(() => {});
    return { p, errs, api };
  };
  const idle = p => p.waitForFunction(() => !window.JEKfilm.working(), null, { timeout: 30000 }).catch(() => {});
  const figures = p => p.evaluate(() => document.getElementById('filmFigures').innerText);
  try {
    // opened again on each tab: the page as it was left, its right side drawn
    {
      const { p, errs } = await page(''), got = {}, want = { Design: 'Reflectance,Layers', Tolerance: 'Tolerance,Field in the stack', Make: 'Make it' };
      for (const t of Object.keys(want)) {
        await p.click('#tab' + t); await p.waitForTimeout(500); await p.reload(); await p.waitForSelector('#filmBody section', { timeout: 10000 }); await p.waitForTimeout(200);
        got[t] = await p.evaluate(() => [...document.querySelectorAll('.rt-lmain > section')].map(x => x.getAttribute('aria-label')).join());
      }
      ok('Reloaded on each of the three tabs, the tab is there with all of its page', JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got));
      ok('Reloaded: no page errors', !errs.length, errs.join(' | ')); await p.close();
    }
    // a number typed and entered, in a browser that reports a box's change as the box is taken off the page (Chrome 141 does)
    {
      const { p, errs } = await page('');
      await p.evaluate(() => {
        const was = Element.prototype.replaceChildren;
        Element.prototype.replaceChildren = function (...a) {
          const f = document.activeElement, kid = f && f.matches('input.rt-lnum') && [...this.children].find(c => c.contains(f));
          if (kid) { f.dispatchEvent(new Event('change')); if (kid.parentNode !== this) throw new Error('The node to be removed is no longer a child of this node.'); }
          return was.apply(this, a);
        };
      });
      const f = p.getByLabel('Layer 1 thickness (nm)').first(); await f.fill('51'); await f.press('Enter'); await p.waitForTimeout(1500);
      const st = await p.evaluate(() => ({ d: window.JEKfilm.film().layers[0].d, kept: ((JSON.parse(localStorage.getItem('jek-film-v1') || '{}').layers || [])[0] || {}).d }));
      ok('A number typed and entered is kept, whenever the browser reports its change', st.d === 51 && st.kept === 51 && !errs.length, JSON.stringify({ st, errs }));
      await p.close();
    }
    // a button pressed straight after typing in a box: the box's change and the button's click both count (real presses,
    // quick and slow, as the change is reported at the press and the click comes at the release)
    for (const held of [0, 120]) {
      const { p, errs } = await page('?test'), ran = [];
      const three = { format: 'jekfilm', version: 1, name: 'Three', spec: { lo: 450, hi: 650, design: 550 }, layers: [{ n: 1.38, d: 90 }, { n: 2.1, d: 60 }, { n: 1.63, d: 70 }] };
      const press = async loc => { await loc.scrollIntoViewIfNeeded(); const r = await loc.boundingBox(); await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await p.mouse.down(); await p.waitForTimeout(held); await p.mouse.up(); await p.waitForTimeout(80); };
      const type = async (label, v) => { const i = p.locator('#filmBody input[aria-label="' + label + '"]'); await i.scrollIntoViewIfNeeded(); const r = await i.boundingBox(); await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2, { clickCount: 3 }); await p.keyboard.type(v); };
      const st = () => p.evaluate(() => { const J = window.JEKfilm, f = J.film(); return { d: f.layers.map(L => +L.d.toFixed(2)), sigma: f.tol.sigma, limits: f.make.limits, tab: document.querySelector('.film-tabs [aria-selected="true"]').dataset.tab, boxes: [...document.querySelectorAll('#filmLayers input[aria-label$="(nm)"]')].map(i => +i.value), ran: !!document.getElementById('filmTolTable'), title: (document.querySelector('svg.film-plot[aria-label*="runs"]') || { getAttribute() {} }).getAttribute('aria-label'), focus: (document.activeElement.getAttribute('aria-label') || document.activeElement.id) }; });
      const fresh = tab => p.evaluate(([c, t]) => { window.JEKfilm.load(c); window.JEKfilm.tab(t); }, [three, tab]);
      const step = async (what, tab, label, v, target, good) => { await fresh(tab); await type(label, v); await press(target()); await idle(p); const s = await st(); ran.push([what, good(s), JSON.stringify(s)]); };
      const T1 = 'Layer 1 thickness (nm)', $ = s => p.locator(s);
      await step('σ then Run', 'tolerance', 'Thickness error σ', '3', () => $('#filmTolRun'), s => s.sigma === 3 && s.ran && /σ 3 %/.test(s.title));
      await step('thickness then Add layer', 'design', T1, '51', () => $('#filmAddLayer'), s => s.d.length === 4 && s.d[0] === 51 && s.boxes.length === 4 && s.boxes[0] === 51);
      await step('thickness then ✕ of another layer', 'design', T1, '51', () => $('[aria-label="Remove layer 2"]'), s => s.d.join() === '51,70' && s.boxes.join() === '51,70');
      await step('λ₀ then λ/4 of a layer', 'design', 'Design wavelength (nm)', '600', () => $('#filmLayers button[title^="Make this layer"]').nth(1), s => s.d[1] === 71.43 && s.boxes[1] === 71.43);
      await step('thickness then a tab', 'design', T1, '51', () => $('#tabMake'), s => s.tab === 'make' && s.d[0] === 51);
      await step('thickness then the T of the plots', 'design', T1, '51', () => $('.film-qsw [data-q="T"]'), s => s.d[0] === 51 && s.boxes[0] === 51);
      const q = await p.evaluate(() => document.querySelector('.film-qsw .on').dataset.q); ran.push(['and T is shown', q === 'T', q]); await press($('.film-qsw [data-q="R"]'));
      await step('thickness then another box', 'design', T1, '51', () => $('[aria-label="Layer 3 thickness (nm)"]'), s => s.d[0] === 51 && s.focus === 'Layer 3 thickness (nm)');
      await p.keyboard.press('Control+a'); await p.keyboard.type('33'); await press($('#filmAddLayer')); { const s = await st(); ran.push(['which can be typed in', s.d.slice(0, 3).join() === '51,60,33' && s.d.length === 4, JSON.stringify(s)]); }
      await step('thickness then ⓘ', 'design', T1, '51', () => $('.rt-helpbtn'), s => s.d[0] === 51); ran.push(['its words stay open', await p.evaluate(() => !document.querySelector('.rt-helpmore').hidden), 'shut']); await press($('.rt-helpbtn'));
      // Undo: what was typed is taken up and taken back, on a coating never changed too (its Undo was off until then)
      await step('thickness then Undo', 'design', T1, '51', () => $('#btnUndo'), s => s.d[0] === 90 && s.boxes[0] === 90);
      await p.reload(); await p.waitForSelector('#filmLayers'); const d0 = (await st()).d[0]; await type(T1, '51'); await press($('#btnUndo'));
      { const s = await st(), u = await p.evaluate(() => [document.getElementById('btnUndo').disabled, document.getElementById('btnRedo').disabled]); ran.push(['the first change then Undo', s.d[0] === d0 && s.boxes[0] === d0 && u[0] && !u[1], JSON.stringify([s, u])]); }
      // a limit then the PDF: made with the limit typed
      await fresh('make'); await type('R mean limit (%)', '7.77');
      const pdf = p.waitForEvent('download', { timeout: 5000 }).catch(() => null); await press($('#filmSpecPdf')); const dl = await pdf, s = await st();
      ran.push(['a limit then the PDF', !!dl && /specification\.pdf$/.test(dl.suggestedFilename()) && s.limits.mean === 7.77, JSON.stringify([!!dl, s])]);
      // a list of choices opened by the press stays open, and its choice counts
      await fresh('design'); await type(T1, '51'); const sel = $('[aria-label="Layer 2 material"]'); await press(sel); await sel.evaluate(n => { window.__sel = n; }); ran.push(['a list pressed after typing is still there', await p.evaluate(() => window.__sel.isConnected), 'replaced']);
      await p.keyboard.press('Escape'); await sel.selectOption('1.46'); await p.waitForTimeout(80); { const f = await p.evaluate(() => window.JEKfilm.film().layers.slice(0, 2)); ran.push(['and its choice counts', f[0].d === 51 && f[1].n === 1.46, JSON.stringify(f)]); }
      ok('Buttons pressed straight after typing in a box' + (held ? ', the press held' : '') + ': the typing and the click both count', ran.every(r => r[1]), ran.filter(r => !r[1]).map(r => r[0] + ': ' + r[2]).join(' | '));
      ok('Buttons after typing: no page errors', !errs.length, errs.join(' | '));
      await p.close();
    }
    // the keyboard: Tab goes on to what is next, Enter keeps the box, words half typed outlast a redrawing, Ctrl+Z
    {
      const { p, errs } = await page('?test');
      await p.evaluate(() => window.JEKfilm.load({ format: 'jekfilm', version: 1, name: 'Two', spec: {}, layers: [{ n: 1.38, d: 90 }, { n: 2.1, d: 60 }] }));
      const at = () => p.evaluate(() => { const a = document.activeElement; return (a.getAttribute('aria-label') || a.title || a.id || a.tagName) + '=' + a.value + (a.selectionEnd > a.selectionStart ? ' all' : ''); }), d = () => p.evaluate(() => window.JEKfilm.film().layers.map(L => L.d).join()), got = [];
      const box = p.locator('[aria-label="Design wavelength (nm)"]'); await box.focus(); await p.keyboard.press('Control+a'); await p.keyboard.type('600'); await p.keyboard.press('Tab'); await p.waitForTimeout(50); got.push(await at());
      await p.keyboard.type('460'); await p.keyboard.press('Tab'); await p.waitForTimeout(50); got.push(await at()); await p.keyboard.press('Shift+Tab'); await p.waitForTimeout(50); got.push(await at());
      const t1 = p.locator('[aria-label="Layer 1 thickness (nm)"]'); await t1.focus(); await p.keyboard.press('Control+a'); await p.keyboard.type('77'); await p.keyboard.press('Enter'); await p.waitForTimeout(50); got.push(await at(), await d());
      await p.keyboard.press('Control+z'); await p.waitForTimeout(50); got.push(await d(), await at());
      // (drawn again for another reason, the theme's change, while a box is half typed)
      await t1.focus(); await p.keyboard.press('Control+a'); await p.keyboard.type('12'); await p.evaluate(() => document.dispatchEvent(new CustomEvent('rt-theme'))); got.push(await at()); await p.keyboard.press('Tab'); await p.waitForTimeout(50); got.push(await d(), await at());
      // ✕ by the keyboard: the place goes to the layer that took its row
      await p.locator('[aria-label="Remove layer 1"]').focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(50); got.push(await at(), await d());
      const want = ['Band from (nm)=450 all', 'Band to (nm)=650 all', 'Band from (nm)=460 all', 'Layer 1 thickness (nm)=77.00', '77,60', '90,60', 'Layer 1 thickness (nm)=90.00', 'Layer 1 thickness (nm)=12', '12,60', 'Layer 1 quarter waves=0.110 all', 'Remove layer 1=', '60'];
      ok('The keyboard keeps its place through a change: Tab, Shift+Tab, Enter, Ctrl+Z, words half typed', JSON.stringify(got) === JSON.stringify(want) && !errs.length, JSON.stringify([got, errs]));
      await p.close();
    }
    // what is typed and not entered yet is entered before the box comes to stand for something else, before anything is
    // made of the coating, and as the page goes
    {
      const three = { format: 'jekfilm', version: 1, name: 'Three', spec: { lo: 450, hi: 650, design: 550 }, layers: [{ n: 1.38, d: 90 }, { n: 2.1, d: 60 }, { n: 1.46, d: 50 }] }, got = [], T3 = 'Layer 3 thickness (nm)';
      const { p, errs } = await page('?test');
      const half = async (sel, v) => { await p.locator(sel).focus(); await p.keyboard.press('Control+a'); await p.keyboard.type(v); }, box = l => '#filmBody [aria-label="' + l + '"]';
      const st = () => p.evaluate(() => { const f = window.JEKfilm.film(), a = document.activeElement; return { name: f.name, box: document.getElementById('filmName').value, L: f.layers.map(L => L.n + ':' + L.d).join(), shown: [...document.querySelectorAll('#filmLayers tbody input[aria-label$="(nm)"]')].map(i => +i.value).join(), line: document.getElementById('filmWorking').textContent, at: a.getAttribute('aria-label') + '=' + a.value }; });
      const fresh = () => p.evaluate(c => { document.activeElement.blur(); window.JEKfilm.load(c); window.JEKfilm.tab('design'); }, three), step = async (what, good) => { await p.waitForTimeout(150); const s = await st(); if (!good(s)) got.push([what, s]); };
      // a search that ends meanwhile: it says what will come of it, and waits for the box, whose words and caret are left as they are, and the
      // rest typed is the same number; that is a change, so what the search came to is offered, for the coating it was for (FB-105)
      const waits = async sel => { await p.waitForFunction(() => /^Done: /.test(document.getElementById('filmWorking').textContent), null, { timeout: 30000 }); await p.waitForTimeout(150); return p.evaluate(s => { const a = document.activeElement; return [a === document.querySelector(s), a.value, a.selectionStart].join(); }, sel); };
      await fresh(); await p.evaluate(() => { window.__run = window.JEKfilm.search('needle').then(o => { window.__came = o; }); }); await half(box(T3), '0.'); { const w = await waits(box(T3)); if (w !== 'true,0.,2') got.push(['the box under a search that ended', w]); }
      await p.keyboard.type('5'); await p.keyboard.press('Enter'); await p.evaluate(() => window.__run);
      await step('a search lands', s => s.L === '1.38:90,2.1:60,1.46:0.5' && s.shown === '90,60,0.5' && /^Add layers ended before your change, for the coating as it was: merit \S+ to \S+\. Put it in instead of the change$/.test(s.line)); if (await p.evaluate(() => window.__came) !== null) got.push(['the search was put in']);
      await p.click('#filmPutResult'); await step('the offer taken', s => !s.L.startsWith('1.38:90,2.1:60') && !/:0\.5(,|$)/.test(s.L) && s.line === ''); await p.click('#btnUndo'); await step('and undone', s => s.L === '1.38:90,2.1:60,1.46:0.5');
      // the box put back with Escape: the result goes in; another coating opened instead: said, and nothing left to press
      await fresh(); await p.evaluate(() => { window.__run = window.JEKfilm.search('needle'); }); await half(box(T3), '5'); await waits(box(T3)); if (!/^Done: it goes in when you leave the box as it was \(Escape\)\. If you enter a change, it is offered beside it$/.test((await st()).line)) got.push(['the promise', (await st()).line]);
      await p.keyboard.press('Escape'); if (await p.inputValue(box(T3)) !== '50.00') got.push(['Escape', await p.inputValue(box(T3))]); await p.evaluate(() => window.__run); await step('Escape, and the result in', s => !s.L.startsWith('1.38:90,2.1:60') && s.line === '');
      await fresh(); await p.evaluate(() => { window.__run = window.JEKfilm.search('needle'); }); await half(box(T3), '7'); await waits(box(T3)); await p.evaluate(() => window.JEKfilm.load({ format: 'jekfilm', version: 1, name: 'Other', spec: {}, layers: [{ n: 2.3, d: 11 }] })); await p.evaluate(() => window.__run);
      await step('another coating over the offer', s => s.name === 'Other' && s.L === '2.3:11' && /was not put in before another coating took its place/.test(s.line)); if (await p.$('#filmPutResult')) got.push(['an offer for a coating that is gone']);
      // Escape with nothing running: the box, and Undo as it was; the name’s too
      await fresh(); await half(box(T3), '77'); await p.keyboard.press('Escape'); await p.keyboard.press('Tab'); await step('Escape in a box', s => s.L === '1.38:90,2.1:60,1.46:50' && s.shown === '90,60,50'); await half('#filmName', 'Mine'); await p.keyboard.press('Escape'); await step('Escape in the name', s => s.name === 'Three' && s.box === 'Three');
      // two cells pasted are not one number (FB-106)
      for (const [cells, good] of [['100\n131', s => s.L === '1.38:90,2.1:60,1.46:50'], ['100\t131', s => s.L === '1.38:90,2.1:60,1.46:50'], ['131.5\r\n', s => s.L === '1.38:90,2.1:60,1.46:131.5']]) {
        await fresh(); await p.locator(box(T3)).focus(); await p.keyboard.press('Control+a'); await p.evaluate(t => { const d = new DataTransfer(); d.setData('text/plain', t); const e = new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }); if (document.activeElement.dispatchEvent(e)) document.execCommand('insertText', false, t.trim()); }, cells);
        const toast = await p.evaluate(() => document.getElementById('filmToast').textContent); if (/100/.test(cells) && !/^Layer 3 thickness: “100 \| 131” is more than one number: put in one at a time\. It is still 50 nm$/.test(toast)) got.push(['pasted', cells, toast]);
        await p.keyboard.press('Enter'); await step('pasted ' + JSON.stringify(cells), good);
      }
      // the name half typed is not the coating's a search is for: both are taken up
      await fresh(); await p.evaluate(() => { window.__run = window.JEKfilm.search('needle'); }); await half('#filmName', 'My '); { const w = await waits('#filmName'); if (w !== 'true,My ,3') got.push(['the name under a search that ended', w]); } await p.keyboard.type('own'); await p.keyboard.press('Enter'); await p.evaluate(() => window.__run); await step('a search lands, the name half typed', s => s.name === 'My own' && s.box === 'My own' && s.L !== '1.38:90,2.1:60,1.46:50');
      // words put back as they were: nothing has changed, so what it came to goes in; and Stop still stops it
      await fresh(); await p.evaluate(() => { window.__run = window.JEKfilm.search('needle'); }); await half(box(T3), '5'); await waits(box(T3)); await p.keyboard.press('Control+a'); await p.keyboard.type('50.00'); await p.evaluate(() => window.__run); await step('the words put back', s => s.L !== '1.38:90,2.1:60,1.46:50' && !/stopped/.test(s.line));
      // the page hidden while something is half typed: kept with the words in it, the page's own box and coating as they were
      for (const [tab, l, a, z, read] of [['design', 'Design wavelength (nm)', '10', '64', f => f.spec.design === 1064], ['make', 'R mean limit (%)', '1.0', '5', f => f.make.limits.mean === 1.05], ['tolerance', 'Thickness error σ', '0.', '5', f => f.tol.sigma === 0.5]]) {
        await fresh(); await p.evaluate(t => window.JEKfilm.tab(t), tab); await half(box(l), a); const was = await p.evaluate(() => JSON.stringify(window.JEKfilm.film()));
        await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); });
        const s = await p.evaluate(() => [JSON.stringify(window.JEKfilm.film()), document.activeElement.value, document.activeElement.selectionStart]); if (s[0] !== was || s[1] !== a || s[2] !== a.length) got.push(['hidden, ' + l, s]);
        await p.keyboard.type(z); await p.keyboard.press('Enter'); if (!read(await p.evaluate(() => window.JEKfilm.film()))) got.push(['hidden then typed on, ' + l]);
      }
      // another coating put in its place, by the console or an example: entered on the one it was typed for (Undo brings it back so), and nothing of it on the other
      for (const [how, sel, v] of [['load', box(T3), '5'], ['load', '#filmName', 'Mine'], ['example', box(T3), '5'], ['example', '#filmName', 'Mine']]) {
        await fresh(); await half(sel, v);
        await p.evaluate(how => (how === 'example' ? window.JEKfilm.example('hr-1064') : window.JEKfilm.load({ format: 'jekfilm', version: 1, name: 'Other', spec: {}, layers: [{ n: 2.3, d: 11 }, { n: 1.38, d: 12 }, { n: 1.7, d: 13 }] })), how);
        const name = how === 'example' ? 'HR mirror, 1064 nm' : 'Other'; await step(how + ' over ' + sel, s => s.name === name && s.box === name && (how === 'example' ? s.L.split(',').length === 21 : s.L === '2.3:11,1.38:12,1.7:13' && s.shown === '11,12,13'));
        await p.evaluate(() => document.activeElement.blur()); await step(how + ' over ' + sel + ', the box left', s => s.name === name && s.box === name && !/:5(,|$)/.test(s.L));
        await p.evaluate(() => window.JEKfilm.undo()); await step(how + ' over ' + sel + ', undone', s => (v === '5' ? s.name === 'Three' && s.L.endsWith(',1.46:5') : s.name === 'Mine' && s.L.endsWith(',1.46:50')));
      }
      // Ctrl+S, and buttons pressed with the keyboard's place still in the box
      for (const [sel, v, good] of [[box(T3), '5', f => f.layers[2].d === 5], ['#filmName', 'Mine', f => f.name === 'Mine']]) {
        await fresh(); await half(sel, v); const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }), p.keyboard.press('Control+s')]);
        const f = JSON.parse(await (await import('node:fs/promises')).readFile(await dl.path(), 'utf8')); if (!good(f)) got.push(['Ctrl+S ' + sel, f]);
        await step('Ctrl+S keeps its place ' + sel, s => (v === '5' ? s.at === T3 + '=5.00' : s.box === 'Mine')); await p.keyboard.press('Control+a');
        await p.keyboard.type(v + (v === '5' ? '1' : ' too')); await p.evaluate(() => document.getElementById('btnShareMenu').click()); await p.waitForSelector('#filmShareUrl', { timeout: 5000 });
        const h = await p.evaluate(async () => { const u = document.getElementById('filmShareUrl').value; document.getElementById('filmShare').close(); return window.JEKfilm.readHash(u.split('#p=')[1]); }); if (!(v === '5' ? h.layers[2].d === 51 : h.name === 'Mine too')) got.push(['Share ' + sel, h]);
      }
      // half a glass's name in the search of the catalogues is not one: left as it is
      await fresh(); await p.selectOption('select[aria-label="The substrate"]', 'search'); await p.waitForTimeout(30); await p.keyboard.type('S-LA'); await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); delete document.visibilityState; });
      if (await p.evaluate(() => document.activeElement.value) !== 'S-LA') got.push(['half a glass']);
      await p.close();
      // the page reloaded, closed, or gone from sight
      for (const [how, sel, v] of [['reload', box(T3), '5'], ['reload', '#filmName', 'Mine'], ['close', box(T3), '5'], ['hidden', '#filmName', 'Mine']]) {
        const c = await b.newContext(), q = await c.newPage(); await route(q, { signedIn: false }); await q.goto(base + '/jek/tools/jekfilm.html'); await q.waitForSelector('#filmLayers'); await q.evaluate(f => window.JEKfilm.load(f), three); await q.locator('#filmAddLayer').click(); await q.waitForTimeout(500);
        await q.locator(sel).focus(); await q.keyboard.press('Control+a'); await q.keyboard.type(v); let r = q;
        if (how === 'reload') await q.reload(); else if (how === 'close') { await q.close({ runBeforeUnload: true }); await new Promise(res => setTimeout(res, 300)); r = await c.newPage(); await route(r, { signedIn: false }); await r.goto(base + '/jek/tools/jekfilm.html'); }
        else await q.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); });
        await r.waitForSelector('#filmLayers'); const kept = await r.evaluate(() => JSON.parse(localStorage.getItem('jek-film-v1'))); if (!(kept && (v === '5' ? kept.layers[2].d === 5 && kept.layers.length === 4 : kept.name === 'Mine'))) got.push([how + ' ' + sel, kept]);
        await c.close();
      }
      ok('What is typed and not entered is entered before a search lands, another coating is opened, a file, a link, a reload or a close, and never on another layer or coating', !got.length, JSON.stringify(got));
      ok('Typed and not entered: no page errors', !errs.length, errs.join(' | '));
    }
    // numbers as people type them, in every box that takes one: read, or said to be refused or changed, by the box's name
    {
      const { p, errs } = await page('?test'), got = [], said = () => p.evaluate(() => { const t = document.getElementById('filmToast'); return t.classList.contains('show') ? t.textContent : ''; });
      const c = { format: 'jekfilm', version: 1, name: 'T', spec: { target: 'split', angles: 'band', theta0: 10, theta: 20, sub: { n: 1.5 } }, layers: [{ n: 1.38, d: 90 }, { n: 2.1, d: 60 }] };
      const put = async (l, v) => { await p.evaluate(() => { document.getElementById('filmToast').classList.remove('show'); }); await p.locator('#filmBody input[aria-label="' + l + '"]').first().fill(v); await p.keyboard.press('Enter'); await p.waitForTimeout(40); return said(); };
      const fresh = tab => p.evaluate(([c, t]) => { window.JEKfilm.load(c); window.JEKfilm.tab(t); }, [c, tab]), film = () => p.evaluate(() => window.JEKfilm.film());
      // every box there is on the three tabs says so of a word that is no number, and stays as it was
      for (const tab of ['design', 'tolerance', 'make']) {
        await fresh(tab); if (tab === 'tolerance' && !await p.locator('#filmField svg').count()) await p.click('#filmFieldShow');
        const boxes = await p.$$eval('#filmBody input[type="text"]', q => q.map(i => [i.getAttribute('aria-label'), i.value])); if (boxes.length < 4) got.push([tab, boxes]);
        for (const [l, was] of boxes) { const t = await put(l, 'abc'), now = await p.locator('#filmBody input[aria-label="' + l + '"]').first().inputValue(); if (!/: “abc” is not a number/.test(t) || now !== was) got.push([l, t, was, now]); }
      }
      if (await p.locator('#filmField svg').count()) await p.click('#filmFieldShow');
      const T1 = 'Layer 1 thickness (nm)', cases = [
        ['design', T1, '183,5', f => f.layers[0].d === 183.5, /^$/], ['design', T1, '0,1835 µm', f => f.layers[0].d === 183.5, /^$/], ['design', T1, '1\u2009183.5 nm', f => f.layers[0].d === 1183.5, /^$/],
        ['design', T1, '-20', f => f.layers[0].d === 90, /^Layer 1 thickness: “-20” is too small: the least is 0\.01 nm\. It is still 90 nm$/], ['design', T1, '', f => f.layers[0].d === 90, /^Layer 1 thickness: the box was empty\. It is still 90 nm$/],
        ['design', 'Design wavelength (nm)', '-5', f => f.spec.design === 550, /^Reference λ₀: “-5” is too small: the least is 100 nm\. It is still 550 nm$/], ['design', 'Design wavelength (nm)', '1,064', f => f.spec.design === 550, /could be 1064 or 1\.064.*still 550 nm$/],
        ['design', 'Band from (nm)', '700', f => f.spec.lo === 700 && f.spec.hi === 900, /^Band to is now 900 nm too, to go with Band from$/], ['design', 'Band to (nm)', '400', f => f.spec.lo === 200 && f.spec.hi === 400, /^Band from is now 200 nm too, to go with Band to$/],
        ['design', 'Largest angle of incidence (degrees)', '95', f => f.spec.theta === 20, /^Angles to: “95” is too large: the most is 89°\. It is still 20°$/], ['design', 'Smallest angle of incidence (degrees)', '30°', f => f.spec.theta0 === 30 && f.spec.theta === 40, /^Angles to is now 40° too/],
        ['design', 'Substrate index', '0.5', f => f.spec.sub.n === 1.5, /^Substrate n: “0\.5” is too small: the least is 1\. It is still 1\.5$/], ['tolerance', 'Thickness error σ', '-1', f => f.tol.sigma === 1, /“-1” is too small: the least is 0%\. It is still 1%$/], ['tolerance', 'Runs', '5000', f => f.tol.runs === 200, /^Runs: “5000” is too large: the most is 2000 runs\. It is still 200 runs$/], ['tolerance', 'Runs', '12.5', f => f.tol.runs === 200, /^Runs: “12\.5” is not a whole number\. It is still 200 runs$/],
        ['make', 'R max limit (%)', '110', f => f.make.limits.max === undefined, /^R max limit: “110” is too large: the most is 100%\. It is still not given$/], ['make', 'R max limit (%)', '0,5 %', f => f.make.limits.max === 0.5, /^$/], ['make', 'Splitter tolerance (%)', '60', f => f.make.splitTol === 3, /^Splitter tolerance: “60” is too large: the most is 50%\. It is still 3%$/]];
      for (const [tab, l, v, good, words] of cases) { await fresh(tab); const t = await put(l, v), f = await film(); if (!good(f) || !words.test(t)) got.push([l, v, t, f.spec, f.layers[0], f.tol, f.make]); }
      // the index of one's own, asked for; and a refusal is not lost to what the button pressed next says
      await fresh('design'); p.once('dialog', d => d.accept('1,75')); await p.locator('[aria-label="Layer 1 material"]').selectOption('custom'); await p.waitForTimeout(60); if ((await film()).layers[0].n !== 1.75) got.push(['index 1,75', (await film()).layers]);
      p.once('dialog', d => d.accept('0.5')); await p.locator('[aria-label="Layer 1 material"]').selectOption('custom'); await p.waitForTimeout(60); if (!/^Layer 1 index: “0\.5” is too small: the least is 1\. It is still 1\.75$/.test(await said())) got.push(['index 0.5', await said()]);
      await fresh('design'); await p.locator('[aria-label="' + T1 + '"]').fill('-20'); await p.keyboard.press('Control+s'); await p.waitForTimeout(200); if (!/“-20” is too small: the least is 0\.01 nm\. It is still 90 nm\. Down/.test(await said())) got.push(['then Save', await said()]);
      // the box refused stays marked, drawn again or on another tab and back, till Escape or something good; a limit emptied says it is given no more
      const marks = () => p.$$eval('#filmBody input[aria-invalid="true"]', q => q.map(i => i.getAttribute('aria-label') + ' ' + i.value + ': ' + i.title).join('|')), marked = async (what, re) => { const m = await marks(); if (!re.test(m)) got.push([what, m]); };
      await fresh('design'); await put(T1, '-20'); await marked('refused', /^Layer 1 thickness \(nm\) 90\.00: “-20” is too small: the least is/); await put('Band to (nm)', '600'); await p.click('#tabTolerance'); await p.click('#tabDesign'); await marked('still', /^Layer 1/); await p.locator('[aria-label="' + T1 + '"]').press('Escape'); await marked('Escape', /^$/);
      await put(T1, 'x'); await marked('a word', /^Layer 1/); await put(T1, '80'); await marked('put right', /^$/); await put(T1, 'x'); await p.click('#btnUndo'); await marked('Undo', /^$/); await fresh('make'); await put('R max limit (%)', '20'); if (!/^R max limit: given no more, and a suggestion again$/.test(await put('R max limit (%)', ''))) got.push(['emptied', await said()]);
      // a hidden page with something that is no number half typed says nothing of it
      await fresh('design'); await p.evaluate(() => { document.getElementById('filmToast').classList.remove('show'); }); await p.locator('[aria-label="' + T1 + '"]').fill('9x'); await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); delete document.visibilityState; }); if (await said()) got.push(['hidden', await said()]);
      // λ₀ past the glass's formula is said to be λ₀, not the band; a layer whose fringes fall between the points
      await p.keyboard.press('Enter'); await p.waitForTimeout(60);
      const warn = async (spec, layers) => p.evaluate(([spec, layers]) => { window.JEKfilm.load({ format: 'jekfilm', version: 1, name: 'W', spec: { sub: { glass: 'S-LAH64' }, ...spec }, layers }); const w = id => (document.getElementById(id) || {}).textContent || ''; return [w('filmBeyond'), w('filmThick')]; }, [spec, layers]);
      const L = [{ n: 1.38, d: 90 }], w = [await warn({ lo: 450, hi: 650, design: 300 }, L), await warn({ lo: 450, hi: 3000, design: 550 }, L), await warn({ lo: 200, hi: 650, design: 300 }, L), await warn({ lo: 450, hi: 650, design: 550 }, L), await warn({ lo: 450, hi: 650, design: 550 }, [L[0], { n: 1.46, d: 1e6 }])];
      if (!(/\. λ₀, 300 nm, is beyond it/.test(w[0][0]) && !/band/.test(w[0][0]) && /\. The band, 450–3000 nm, runs beyond it/.test(w[1][0]) && !/λ₀/.test(w[1][0]) && /λ₀, 300 nm, and the band, 200–650 nm, run beyond it/.test(w[2][0]) && !w[3][0] && !w[3][1] && /^Layer 2 is 1000000 nm thick\. Its fringes are 0\.069 nm apart/.test(w[4][1]))) got.push(['warnings', w]);
      ok('Numbers as they are typed, in every box: a decimal comma, a thin space, a unit; what is refused or changed to fit is said by name, and so are λ₀ beyond the glass’s range and fringes too close to draw', !got.length && !errs.length, JSON.stringify([got, errs]));
      await p.close();
    }
    // one figure, one way of writing it: Design's table and foot, Make it, the tolerance table and the yield at no error, the curve drawn; and a plot for one wavelength (FB-107)
    {
      const { p, errs } = await page('?test'), got = [], q = (n, l) => ({ n, d: +(l / 4 / n).toFixed(3) }), mirror = m => Array.from({ length: 2 * m + 1 }, (_, i) => q(i % 2 ? 1.46 : 2.1, 633));
      const cells = id => p.evaluate(id => Object.fromEntries([...document.querySelectorAll('#' + id + ' tbody tr')].map(r => [r.children[0].textContent.replace(' (%)', ''), [...r.children].slice(1).map(c => (c.querySelector('input') || { value: c.textContent }).value)])), id).then(t => Object.fromEntries(Object.entries(t).map(([k, v]) => [k.replace(/ \*$/, ''), v])));
      for (const [spec, layers, row] of [[{ target: 'ar', lo: 450, hi: 650, design: 550 }, [q(1.38, 550)], 'R max'], [{ target: 'hr', lo: 500, hi: 800, design: 633 }, [...mirror(6), { n: 1.46, d: 217 }, ...mirror(6)], 'R min'], [{ target: 'split', lo: 500, hi: 700, design: 600, R: 30, theta0: 45, theta: 45, angles: 'band' }, [q(2.1, 600)], 'R max'], [{ target: 'hr', lo: 700, hi: 1500, design: 1064 }, mirror(10), 'R min']]) {
        await p.evaluate(f => { window.JEKfilm.load(f); window.JEKfilm.tab('design'); }, { format: 'jekfilm', version: 1, name: 'One', spec: { sub: { glass: 'N-BK7' }, ...spec }, layers, tol: { sigma: 0, runs: 10 } });
        const design = Object.values(await cells('filmFigures'))[0][row === 'R max' ? 1 : 2], mean = Object.values(await cells('filmFigures'))[0][0], foot = await p.evaluate(() => /^[^:]*: ([\d.]+)%, at/.exec(document.getElementById('filmVerdict').textContent));
        const csv = await p.evaluate(() => window.JEKfilm.csv().split('\r\n').slice(1).map(l => +l.split(',')[1]).slice(0, 121)), all = await p.evaluate(() => { const L = window.JEKfilm.csv().split('\r\n'), n = L.indexOf(''); return L.slice(1, n).map(l => +l.split(',')[1]); });
        await p.evaluate(async () => { window.JEKfilm.tab('make'); }); await p.locator('#filmSuggested').getByRole('button', { name: 'Use these limits' }).click(); const make = (await cells('filmLimits'))[row][2], makeMean = ((await cells('filmLimits'))['R mean'] || [])[2];
        await p.evaluate(async () => { window.JEKfilm.tab('tolerance'); await window.JEKfilm.tolerance(); }); const tol = await cells('filmTolTable'), y = (await cells('filmYieldTable'))[row];
        const same = [make, ...tol[row], y[2], y[3], ...(spec.target === 'split' ? [] : [foot[1]])], means = makeMean ? [makeMean, ...tol['R mean']] : [], far = row === 'R max' ? Math.max(...all) : Math.min(...all);
        if (!same.every(t => t === design) || !means.every(t => t === mean) || new Set(tol.Merit).size !== 1 || Math.abs(far - +design) > 1.1e-3 || csv.length < 121) got.push([spec, design, same, mean, means, tol.Merit, far]);
      }
      await p.evaluate(() => { window.JEKfilm.load({ format: 'jekfilm', version: 1, name: 'Line', spec: { lo: 633, hi: 633, design: 633 }, layers: [{ n: 1.38, d: 114.7 }] }); window.JEKfilm.tab('design'); });
      const line = await p.evaluate(() => [...document.querySelectorAll('svg.film-plot')][0].querySelector('path.line.mean').getAttribute('d')); if (!/^M[\d.]+ [\d.]+L[\d.]+ [\d.]+$/.test(line)) got.push(['one wavelength', line]);
      ok('One figure is one figure: Design, its foot, Make it, the tolerance run and the yield at no error, and the curves; a band of one wavelength is drawn', !got.length && !errs.length, JSON.stringify([got, errs]));
      await p.close();
    }
    // the designer alone: a new coating, the optimiser and undo, a preset, the targets, the curves as CSV
    {
      const { p, errs } = await page('?test');
      const s = await p.evaluate(() => ({ title: document.title, name: document.getElementById('filmName').value, rows: document.querySelectorAll('#filmLayers tbody tr').length, plots: document.querySelectorAll('svg.film-plot path.line').length, f: window.JEKfilm.film() }));
      ok('A new coating: one MgF2 layer on N-BK7, its two plots drawn', s.title === 'Untitled coating | Coating designer' && s.name === 'Untitled coating' && s.rows === 1 && s.plots === 5 && s.f.layers[0].mat === 'MgF2' && Math.abs(s.f.layers[0].n - 1.3838) < 1e-4, JSON.stringify(s));
      await p.selectOption('select[aria-label="A preset stack"]', 'bb3');
      const before = await p.evaluate(() => window.JEKfilm.film().layers.length);
      await p.click('#filmOptimise'); await idle(p);
      const opt = await p.evaluate(() => ({ toast: document.getElementById('filmToast').textContent, d: window.JEKfilm.film().layers.map(L => L.d) }));
      await p.click('#btnUndo'); await p.waitForTimeout(100);
      await p.click('#filmNeedle'); await idle(p);
      const nd = await p.evaluate(() => ({ n: window.JEKfilm.film().layers.length, toast: document.getElementById('filmToast').textContent }));
      ok('Add layers (needle): layers put in where they help, or said that none does', nd.n >= 3 && /^Merit .* layers$|^No layer added helps/.test(nd.toast), JSON.stringify(nd));
      if (nd.n > 3) { await p.click('#btnUndo'); await p.waitForTimeout(100); }
      const undone = await p.evaluate(() => window.JEKfilm.film().layers.map(L => L.d));
      ok('A preset, then Optimise thicknesses: the merit falls; Undo puts the thicknesses back', before === 3 && /^Merit .* to .* in \d+ tries$/.test(opt.toast) && JSON.stringify(opt.d) !== JSON.stringify(undone) && undone.length === 3, JSON.stringify([opt, undone]));
      // the properties, for every kind of coating: inside their panel, their units too
      const outside = [];
      for (const t of await p.$$eval('select[aria-label="What the coating is for"] option', o => o.map(x => x.value))) {
        await p.selectOption('select[aria-label="What the coating is for"]', t);
        const over = await p.evaluate(() => { const T = document.querySelector('.film-props'), q = T.parentElement; return T.getBoundingClientRect().right - (q.getBoundingClientRect().right - parseFloat(getComputedStyle(q).paddingRight)); });
        if (over > 0.5) outside.push(t + ' by ' + over.toFixed(1) + ' px');
      }
      ok('The Design panel’s properties, units and all, stay inside its border', !outside.length, outside.join(', '));
      await p.selectOption('select[aria-label="What the coating is for"]', 'edge');
      const edge = await p.evaluate(() => ({ turns: !!document.querySelector('input[aria-label="Edge wavelength (nm)"]'), passes: !!document.querySelector('select[aria-label="Which side passes"]') }));
      await p.click('#tabTolerance'); await p.waitForTimeout(100);
      const tabbed = await p.evaluate(() => ({ layers: !!document.getElementById('filmLayers'), tol: !!document.getElementById('filmTolRun'), sel: document.getElementById('tabTolerance').getAttribute('aria-selected') }));
      await p.click('#filmTolRun'); await idle(p);
      const tl = await p.evaluate(() => ({ rows: [...document.querySelectorAll('#filmTolTable tbody tr')].map(r => r.firstChild.textContent), head: document.querySelector('#filmTolTable thead th:last-child').textContent, plot: !!document.querySelector('svg.film-plot[aria-label^="Reflectance at 0° over 200 runs"]') }));
      ok('The Tolerance tab: its own page (no layers table); Run gives the merit and the edge’s two sides as nominal, median and 9 runs in 10, and the spread drawn', !tabbed.layers && tabbed.tol && tabbed.sel === 'true' && tl.rows.join() === 'Merit,R min, reflected side (%),R max, passed side (%)' && tl.head === '9 runs in 10' && tl.plot, JSON.stringify([tabbed, tl]));
      const yl = await p.evaluate(() => ({ order: [...document.querySelectorAll('.rt-lmain > section')].map(x => x.getAttribute('aria-label')), inTol: !!document.querySelector('section[aria-label="Tolerance"] #filmYield'), line: (document.getElementById('filmYieldLine') || {}).textContent || '', rows: document.querySelectorAll('#filmYieldTable tbody tr').length, y: window.JEKfilm.yield() }));
      const nothing = await p.evaluate(() => [window.JEKfilm.yield().rows.length, document.getElementById('filmYield').textContent, !!document.getElementById('filmYieldLine')]);
      ok('Yield with no limit given: there is nothing to judge by, and those suggested are offered (FB-123)', nothing[0] === 0 && /^YieldNo limits are given, so there is nothing to judge the runs by\.Suggested: R min, reflected side ≥ [\d.]+%, .*T min, passed side ≥ [\d.]+%\. Use these limits$/.test(nothing[1]) && !nothing[2], JSON.stringify(nothing));
      await p.locator('#filmYield button').click(); Object.assign(yl, await p.evaluate(() => ({ line: document.getElementById('filmYieldLine').textContent, rows: document.querySelectorAll('#filmYieldTable tbody tr').length, y: window.JEKfilm.yield() })));
      ok('Yield, in the Tolerance box under the run: the share of the runs meeting every Make it limit, and each limit alone', yl.order.join() === 'Tolerance,Field in the stack' && yl.inTol && /^[\d.]+ % of 200 runs meet every limit/.test(yl.line) && yl.rows >= 2 && yl.y.runs === 200 && yl.rows === yl.y.rows.length, JSON.stringify(yl));
      // the field in the stack: shut until asked for, then |E|² against depth with a table of where it peaks
      const shut = await p.evaluate(() => ({ card: !!document.getElementById('filmField'), plot: !!document.querySelector('svg.film-plot[aria-label^="|E|²"]') }));
      await p.click('#filmFieldShow'); await p.waitForTimeout(100);
      const fv = await p.evaluate(() => ({ plot: !!document.querySelector('svg.film-plot[aria-label^="|E|²"]'), marks: document.querySelectorAll('svg.film-plot[aria-label^="|E|²"] line.mark').length,
        rows: [...document.querySelectorAll('#filmFieldTable tbody tr th')].map(t => t.textContent), front: window.JEKfilm.field().surface }));
      await p.selectOption('[aria-label="Polarisation for the field"]', 'p'); await p.fill('[aria-label="Angle of incidence for the field (degrees)"]', '60'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
      const fp = await p.evaluate(() => { const F = window.JEKfilm.field({ pol: 'p', deg: 60 }); return { sides: F.sides[1].map(v => v.toFixed(3)).join(' | '), jump: Math.abs(F.sides[1][0] - F.sides[1][1]), rows: [...document.querySelectorAll('#filmFieldTable tbody tr')].map(t => t.textContent), words: document.getElementById('filmField').textContent }; });
      ok('For p at an angle the table gives both sides of each boundary, and says which is which', fp.jump > 0.01 && fp.rows[3].includes(fp.sides) && fp.rows[0].includes(' | ') && /, at its (outer|inner) side|in layer/.test(fp.rows[1]) && fp.words.includes('the outer side | the inner side'), JSON.stringify(fp));
      await p.selectOption('[aria-label="Polarisation for the field"]', 's'); await p.fill('[aria-label="Angle of incidence for the field (degrees)"]', '0'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
      await p.click('#filmFieldShow'); await p.waitForTimeout(100);
      ok('The field in the stack, on the Tolerance tab: shut by default; shown, |E|² against depth with the interfaces marked and where it peaks', shut.card && !shut.plot && fv.plot && fv.marks >= 2 && fv.rows[0] === 'Outer surface' && fv.rows.length === 4 + fv.marks - 2 && fv.front > 0, JSON.stringify([shut, fv]));
      await p.click('#tabMake'); await p.waitForTimeout(100);
      const mk = await p.evaluate(() => ({ rows: [...document.querySelectorAll('#filmLimits tbody tr')].map(r => r.querySelector('th').textContent + '|' + r.querySelector('.film-met').textContent), pdf: !!document.getElementById('filmSpecPdf'),
        note: (document.getElementById('filmDrawingNote') || {}).textContent || '' }));
      // the words where people stop (FB-10, 23, 39, 44, 48, 67, 68)
      {
        const m = await p.evaluate(async () => {
          const J = window.JEKfilm, was = J.film(), $ = s => (document.querySelector(s) || {}).textContent || '', out = {}, foot = () => $('#filmVerdict') + ' | ' + $('#filmFigures tfoot'), row = l => [...document.querySelectorAll('.film-props tr')].map(r => [...r.children].map(c => c.textContent)).find(r => r[0].startsWith(l));
          const load = (spec, layers, tab = 'design', tol = {}) => { J.load({ format: 'jekfilm', version: 1, name: 'W', spec, layers, tol }); J.tab(tab); }, three = [{ n: 1.38, d: 99 }, { n: 2.1, d: 131 }, { n: 1.63, d: 84 }];
          load({ lo: 450, hi: 650, theta: 40, sub: { glass: 'S-LAH64' } }, three); out.ar = foot(); out.lost = row('Absorbed'); J.tab('make'); out.max = [...document.querySelectorAll('#filmLimits tbody tr')].find(r => r.firstChild.textContent === 'R max').querySelector('td.mono').textContent; J.tab('design');
          out.sw = getComputedStyle(document.querySelector('#filmFigures tfoot td')).whiteSpace; out.wide = document.querySelector('#filmFigures').scrollWidth <= document.querySelector('#filmFigures').parentNode.clientWidth;
          document.querySelector('.film-qsw [data-q="T"]').click(); out.T = foot(); document.querySelector('.film-qsw [data-q="R"]').click();
          load({ target: 'hr', sub: { glass: 'N-LAK22' }, design: 2800, lo: 450, hi: 650 }, three); out.hr = foot(); out.none = row('Absorbed'); load({ target: 'split', R: 30, sub: { n: 1.5 } }, []); out.split = foot(); load({ target: 'edge', edge: 550, sub: { n: 1.5 } }, three); out.edge = foot();
          const q = (n, i) => ({ n, d: 550 / (4 * n) }); load({ target: 'hr', sub: { n: 1.5 } }, [q(2.1), q(1.46), q(2.1), q(1.46)], 'tolerance'); if (!document.querySelector('#filmField svg')) document.getElementById('filmFieldShow').click();
          out.field = [...document.querySelectorAll('#filmFieldTable tbody th')].map(x => x.textContent); document.getElementById('filmFieldShow').click(); out.before = $('.rt-lmain > section .rt-lsub'); J.load({ ...J.film(), make: { limits: { min: 20 } } }); await J.tolerance(); out.known = $('#filmYieldKnown'); out.after = $('.rt-lmain > section .rt-lsub'); out.key = $('.rt-lmain .film-key');
          J.load(was); J.tab('make'); return out;
        });
        const good = { ar: /^Largest R over 450–650 nm and 0–40°: ([\d.]+)%, at [\d.]+ nm and 40°\. \| Merit \S+ \(lower is better\)$/, hr: /^Smallest R over 450–650 nm: [\d.]+%, at [\d.]+ nm\. \| Merit /, split: /^R furthest from 30% over 450–650 nm: 4\.000%, at/, edge: /^R furthest from its target over 450–650 nm: [\d.]+%/, T: /T is through this one face, into the substrate/, known: /^From 200 runs the yield is known to be between [\d.]+% and [\d.]+%, 19 times in 20\. More runs narrow that\.$/, before: /^σ is how far a layer is typically off/, after: /^σ is how far a layer is typically off/, key: /5th and 95th percentiles: 9 runs in 10 are between them/ };
        const bad = Object.entries(good).filter(([k, r]) => !r.test(m[k])).map(([k]) => k); if (good.ar.exec(m.ar) && good.ar.exec(m.ar)[1] !== m.max) bad.push('not Make it’s largest');
        if (!(m.lost && m.lost[2] === '%' && m.none && m.none[1] === 'no data' && m.none[2] === '' && m.sw === 'normal' && m.wide)) bad.push('absorbed, or the table too wide');
        if (m.field.join('|') !== 'Outer surface|Highest, between layers 1 (Ta2O5) and 2 (SiO2)|Highest at an interface|Between layers 1 (Ta2O5) and 2 (SiO2)|Between layers 2 (SiO2) and 3 (Ta2O5)|Between layers 3 (Ta2O5) and 4 (SiO2)|Into the substrate') bad.push('field');
        ok('The words where people stop: the merit, the worst over the band and the angles and where, T’s one face, no data, σ, the yield’s own uncertainty, the plot’s percentiles, and a peak on a boundary in both its layers', !bad.length, JSON.stringify([bad, m]));
      }
      const mkBox = await p.evaluate(() => ({ boxes: [...document.querySelectorAll('.rt-lmain > section')].map(x => x.getAttribute('aria-label')), parts: [...document.querySelectorAll('.rt-lmain .film-part > h3')].map(x => x.textContent) }));
      ok('The Make it tab is one box, its parts under small headings', mkBox.boxes.join() === 'Make it' && mkBox.parts.join() === 'Coating and substrate,Performance,Durability and checks,Drawing note,Files for the maker', JSON.stringify(mkBox));
      ok('The Make it tab: R and T limits with what the design gives, the drawing note, and the specification button', mk.rows.length >= 2 && mk.rows.some(r => /^T /.test(r)) && mk.pdf && /^Coating \(λ in a circle on the surface\), light from air:/.test(mk.note) && /τ\(λ\)/.test(mk.note) && /Durability: /.test(mk.note), JSON.stringify(mk));
      // a limit set, then its box emptied: back to the design's own (0 is a limit too, and stays one)
      {
        const box = () => p.getByLabel('R max limit (%)', { exact: true }), shown = async () => await box().inputValue() || 'suggested ' + await box().getAttribute('placeholder'), put = async v => { await box().fill(v); await box().press('Tab'); await p.waitForTimeout(50); return [await shown(), await p.evaluate(() => JSON.stringify(window.JEKfilm.film().make.limits))]; };
        await p.evaluate(() => { window.JEKfilm.load({ format: 'jekfilm', version: 1, name: 'T', spec: { lo: 450, hi: 650 }, layers: [{ n: 1.38, d: 99 }] }); window.JEKfilm.tab('make'); }); const was = await shown(), set = await put('0.7'), nil = await put('0'), gone = await put('');
        ok('A limit’s box emptied: given no more, and what the design suggests again', /^suggested \d/.test(was) && set[0] === '0.7' && /:0\.7}$/.test(set[1]) && nil[0] === '0' && /:0}$/.test(nil[1]) && was !== '0.7' && gone[0] === was && gone[1] === '{}', JSON.stringify([was, set, nil, gone]));
      }
      // limits set by hand are the target's they were set for: another starts from its own, the first gets its own back, Undo too
      {
        const m = await p.evaluate(() => {
          const J = window.JEKfilm, was = J.film(), out = [], $ = s => document.querySelector(s), put = (n, v) => { n.value = v; n.dispatchEvent(new Event('change', { bubbles: true })); return new Promise(r => setTimeout(r, 5)); };
          const to = t => put($('select[aria-label="What the coating is for"]'), t), set = (l, v) => put($('#filmLimits input[aria-label="' + l + ' limit (%)"]'), v), lim = () => { const f = J.film(); out.push(f.spec.target + JSON.stringify(f.make.limits)); };
          return (async () => {
            J.load({ format: 'jekfilm', version: 1, name: 'T', spec: { lo: 450, hi: 650 }, layers: [{ n: 1.38, d: 99 }] }); J.tab('make'); await new Promise(r => setTimeout(r, 5));
            await set('R mean', '0.3'); await set('R max', '0.6'); lim(); await to('hr'); lim(); out.push(/0\.3 %|0\.6 %/.test($('#filmDrawingNote').textContent)); await set('R min', '90');
            const nm = $('#filmName'); await put(nm, 'Named'); await to('split'); lim(); await to('ar'); lim(); await to('hr'); lim(); J.undo(); J.undo(); lim(); J.undo(); lim(); J.undo(); J.undo(); lim(); J.undo(); lim(); await to('hr'); lim(); await to('ar'); lim();
            J.load({ ...J.film(), name: 'Another', spec: { target: 'split' }, make: {} }); await to('ar'); lim(); J.undo(); J.undo(); await to('hr'); await to('ar'); lim(); J.load(was); return out;
          })();
        });
        const ar = 'ar{"mean":0.3,"max":0.6}'; ok('Limits set by hand stay with the target they were set for, through other targets, Undo and another coating', JSON.stringify(m) === JSON.stringify([ar, 'hr{}', false, 'split{}', ar, 'hr{"min":90}', 'split{}', 'hr{"min":90}', 'hr{}', ar, 'hr{}', ar, 'ar{}', ar]), JSON.stringify(m));
      }
      {
        const m = await p.evaluate(() => { const J = window.JEKfilm, was = J.film(), out = []; for (const n0 of [1, 1.33]) { J.load({ ...was, spec: { ...was.spec, n0 } }); out.push(document.getElementById('filmMedium').textContent, document.getElementById('filmDrawingNote').textContent.split('\n')[0]); } J.load(was); return out; });
        ok('Make it and its drawing note name the medium the light comes from: air, or its index and not air', m[0] === 'Air' && /, light from air:$/.test(m[1]) && m[2] === 'A medium of n = 1.33, not air' && /n = 1\.33, not air:$/.test(m[3]), JSON.stringify(m));
      }
      {
        const m = await p.evaluate(async () => {
          const J = window.JEKfilm, was = J.film(), row = (id, n) => [...[...document.querySelectorAll(id + ' tbody tr')].find(r => r.firstChild.textContent.startsWith('R min')).children].slice(n).map(x => x.textContent);
          J.load({ format: 'jekfilm', version: 1, name: 'Mirror', spec: { target: 'hr', lo: 1060, hi: 1068, design: 1064 }, layers: Array.from({ length: 61 }, (_, i) => ({ n: i % 2 ? 1.46 : 2.1, d: 266 / (i % 2 ? 1.46 : 2.1) })), make: { limits: { min: 99.9995 } }, tol: { sigma: 0.1, runs: 10 } });
          const make = row('#filmLimits', 3); J.tab('tolerance'); await J.tolerance(); const out = { make, yld: row('#filmYieldTable', 2), tol: row('#filmTolTable', 1) }; J.load(was); J.tab('make'); return out;
        });
        ok('A mirror a hair from 100% reads as meeting its limit of 99.9995 in Make it, the yield and the tolerance table', +m.make[0] >= 99.9995 && m.make[1] === 'met' && m.yld[0] === '≥ 99.9995' && +m.yld[1] >= 99.9995 && +m.yld[2] >= 99.9995 && m.yld[3] === '100.0' && m.tol.every(t => +t >= 99.9995), JSON.stringify(m));
      }
      // a glass with no index in the band: its warning, and no number in any figure of the band, on the page, the note or the file
      {
        const none = await p.evaluate(async () => {
          const J = window.JEKfilm, was = J.film(), out = {}, cells = s => [...document.querySelectorAll(s)].map(x => x.textContent);
          J.load({ format: 'jekfilm', version: 1, name: 'Ge', spec: { target: 'ar', sub: { glass: 'Germanium' }, lo: 380, hi: 390, design: 385 }, layers: [{ n: 1.38, d: 100 }] });
          J.tab('design'); out.warn = !!document.getElementById('filmNoIndex'); out.figs = cells('#filmFigures td.mono, #filmAngleFigures td.mono'); out.foot = document.querySelector('#filmFigures tfoot').textContent;
          J.tab('tolerance'); out.run = await J.tolerance(); J.tab('make'); out.design = cells('#filmLimits td.mono'); out.limits = [...document.querySelectorAll('#filmLimits input[aria-label$="limit (%)"]')].map(i => i.value); out.note = document.getElementById('filmDrawingNote').textContent;
          out.csv = J.csv().split('\r\n')[1]; out.pdf = await (await J.specPdf({ raw: true })).text(); out.nan = /NaN|Infinity/.test(document.body.innerText + out.note + J.csv() + out.pdf); delete out.pdf;
          J.load(was); return out;
        });
        ok('No index in the band: said, and nothing printed as a number', none.warn && [...none.figs, ...none.design].every(t => t === '—') && /^Merit —$/.test(none.foot) && !none.run && none.limits.every(v => v === '') && /no limits ordered on/.test(none.note) && none.csv === '380,,0' && !none.nan, JSON.stringify(none));
      }
      // an opaque substrate, in the band or at λ₀ alone: the same, and the optimiser, the run and the PDF each say why and do nothing
      for (const [lo, hi, design] of [[450, 650, 550], [8000, 12000, 550], [1500, 3000, 2500]]) {
        const r = await p.evaluate(async ([lo, hi, design]) => {
          const J = window.JEKfilm, was = J.film(), out = {}, cells = s => [...document.querySelectorAll(s)].map(x => x.textContent), said = () => document.getElementById('filmToast').textContent;
          J.load({ format: 'jekfilm', version: 1, name: 'Ge', spec: { target: 'ar', sub: { glass: 'Germanium' }, lo, hi, design }, layers: [{ n: 2.2, d: 62.5 }], make: { limits: { mean: 1, max: 2, tmean: 90 } } });
          J.tab('design'); out.warn = document.getElementById('filmNoIndex').textContent; out.figs = cells('#filmFigures td.mono, #filmAngleFigures td.mono'); out.foot = document.querySelector('#filmFigures tfoot').textContent;
          out.opt = await J.optimise(); out.toasts = [said()]; J.tab('tolerance'); out.run = await J.tolerance(); out.toasts.push(said());
          J.tab('make'); out.met = cells('.film-met'); out.why = (document.getElementById('filmNoSpec') || {}).textContent; out.misses = /misses/.test(document.getElementById('filmBody').innerText);
          document.getElementById('filmSpecPdf').click(); await new Promise(res => setTimeout(res, 300)); out.toasts.push(said());
          J.load(was); return out;
        }, [lo, hi, design]);
        ok('Germanium, ' + lo + '–' + hi + ' nm at ' + design + ' nm: no figure, no limit met or missed, no optimiser, run or PDF, and why', /Germanium is (not )?transparent.*no figures/.test(r.warn) && r.figs.every(t => t === '—') && /^Merit —$/.test(r.foot) && !r.opt && !r.run
          && r.met.length === 3 && r.met.every(t => t === 'cannot be judged') && /Germanium/.test(r.why || '') && !r.misses && r.toasts.every(t => /Germanium is .*: there is no/.test(t)), JSON.stringify(r));
      }
      const [pdf, plain] = await p.evaluate(async () => { const J = window.JEKfilm, was = J.film(), text = async () => await (await J.specPdf({ raw: true })).text(), plain = await text(); J.load({ ...was, make: { limits: { max: 90, pass: 90, mean: 90, refl: 1, min: 1 } } }); const pdf = await text(); J.load(was); J.tab('make'); return [pdf, plain]; });
      ok('The coating specification with no limit given: the design’s figures for information, and that no limits are ordered (FB-123)', plain.includes('(What the design gives)') && !plain.includes('(Performance)') && /No limits on its performance are ordered/.test(plain), plain.slice(0, 80));
      // Greek letters and ≤ in the PDF as themselves, by the standard Symbol font; in a report's plain page by name, as before
      ok('The PDF writes ρ(λ) ≤ as the page does', /\/BaseFont\/Symbol>>/.test(pdf) && /\/F5 8\.5 Tf \(r\) Tj \/F3 8\.5 Tf \(\\\(\) Tj \/F5 8\.5 Tf \(l\) Tj \/F3 8\.5 Tf \(\\\) \) Tj \/F5 8\.5 Tf \(\\243\) Tj/.test(pdf) && !/lambda|<=/.test(pdf), pdf.slice(-900));
      // Make it: beside each limit met, how many of the run's stacks meet it, once there is a run
      {
        const m = await p.evaluate(async () => { const J = window.JEKfilm, was = J.film(), met = () => [...document.querySelectorAll('.film-met')].map(x => x.textContent); J.load({ format: 'jekfilm', version: 1, name: 'V', spec: { target: 'split', theta: 45, sub: { n: 1.5 } }, layers: [{ n: 1.38, d: 99 }, { n: 2.1, d: 60 }], make: { limits: { max: 90, min: 0 } } }); J.tab('make'); const a = met(); await J.tolerance(); const out = [a, met(), J.yield().rows.map(r => r.pass / 2), (document.getElementById('filmSplitPols') || {}).textContent]; J.load(was); J.tab('make'); return out; });
        ok('Make it: “met” has the share of the tolerance run’s stacks that meet it beside it, once there is a run; s and p of a splitter judged on their mean', m[0].slice(0, 2).join() === 'met,met' && m[1].slice(0, 2).every((t, i) => t === 'met in ' + m[2][i].toFixed(1) + '% of runs') && /^The limits are on the mean of s and p\. The design reflects [\d.]+% of s and [\d.]+% of p at 45°, at 550 nm\.$/.test(m[3]), JSON.stringify(m));
      }
      ok('The coating specification: a two-page PDF with the order and the design', /^%PDF-1\.4/.test(pdf) && (pdf.match(/\/Type\s*\/Page\b/g) || []).length === 2 && pdf.includes('(Coating specification)') && pdf.includes('(Performance)') && pdf.includes('(Layers, from the incident medium to the substrate)') && pdf.includes('(Coating and substrate)') && pdf.includes('(Durability)') && pdf.includes('(Drawing note)'), pdf.slice(0, 80));
      await p.click('#tabDesign'); await p.waitForTimeout(100);
      // the plots' switch: reflectance, transmittance into the substrate, or the share absorbed; R + T + A = 100 % everywhere
      const qs = {};
      for (const q of ['T', 'A', 'R']) {
        await p.click('.film-qsw [data-q="' + q + '"]'); await p.waitForTimeout(120);
        qs[q] = await p.evaluate(() => ({ band: !!document.querySelector('svg.film-plot[aria-label$="against wavelength"]') && document.querySelector('svg.film-plot[aria-label$="against wavelength"]').getAttribute('aria-label'),
          head: [...document.querySelectorAll('#filmFigures thead th')].map(t => t.textContent).join('|'), mean: +document.querySelector('#filmFigures tbody td').textContent, on: document.querySelector('.film-qsw [aria-checked="true"]').dataset.q }));
      }
      ok('The plots switch between R, T and A: titles, columns and the switch follow, and R + T + A comes to 100 %', qs.T.band === 'Transmittance against wavelength' && qs.A.band === 'Absorbed against wavelength' && qs.R.band === 'Reflectance against wavelength'
        && qs.T.head.startsWith('Angle|T mean') && qs.A.head.startsWith('Angle|A mean') && qs.T.on === 'T' && qs.R.on === 'R' && Math.abs(qs.R.mean + qs.T.mean + qs.A.mean - 100) < 0.01, JSON.stringify(qs));
      // Share at the top right, as the other apps have it, and in File; on a narrow screen only File's (as JEKray), and File keeps its examples
      const shareSeen = await p.evaluate(() => ({ bar: getComputedStyle(document.getElementById('btnShare')).display, menu: !!document.getElementById('btnShareMenu'), right: document.getElementById('btnShare').getBoundingClientRect().left > innerWidth / 2 }));
      ok('Share: a button at the top right and File › Share a link…', shareSeen.bar !== 'none' && shareSeen.menu && shareSeen.right, JSON.stringify(shareSeen));
      // the readout: the angle and the wavelength it gives are those its values are for, and the cursor stands there
      {
        await p.evaluate(() => { window.__was = window.JEKfilm.film(); window.JEKfilm.load({ format: 'jekfilm', version: 1, name: 'Bare', spec: { lo: 450, hi: 650, design: 587.6, theta: 60 }, layers: [] }); });
        const n = nm => { const x = (nm / 1000) ** 2; return Math.sqrt(1 + 1.03961212 * x / (x - 0.00600069867) + 0.231792344 * x / (x - 0.0200179144) + 1.01046945 * x / (x - 103.560653)); };
        const rs = (deg, N) => { const c = Math.cos(deg * Math.PI / 180), k = Math.sqrt(N * N - 1 + c * c); return 100 * ((c - k) / (c + k)) ** 2; }, got = [];
        for (const [label, frac, want] of [['Reflectance against angle', 60.045 / 89, x => rs(x, n(587.6))], ['Reflectance against angle', 70.7 / 89, x => rs(x, n(587.6))], ['Reflectance against wavelength', 0.4333, x => rs(0, n(x))], ['Reflectance against wavelength', 0.0037, x => rs(0, n(x))]]) {
          const svg = p.locator('svg.film-plot[aria-label^="' + label + '"]'); await svg.scrollIntoViewIfNeeded(); const r = await svg.boundingBox(), [x0, w, all] = await svg.evaluate(s => { const f = s.querySelector('.frame'); return [+f.getAttribute('x'), +f.getAttribute('width'), s.viewBox.baseVal.width]; });
          await p.mouse.move(r.x + r.width * (x0 + w * frac) / all, r.y + r.height / 2);
          const g = await svg.evaluate(s => ({ t: s.parentNode.querySelector('.film-read').textContent, at: +s.querySelector('.cursor').getAttribute('x1') })), m = /^([\d.]+)(?:°| nm): \S+(?: \S+°)? ([\d.]+)%/.exec(g.t) || [], x = +m[1], v = +m[2];
          const drawn = x0 + w * (label.endsWith('angle') ? x / 89 : (x - 450) / 200);
          got.push([g.t, want(x), Math.abs(v - want(x)) <= 0.5 * Math.pow(10, Math.floor(Math.log10(v)) - 2) * 1.02 && Math.abs(g.at - drawn) < 0.01]);
        }
        ok('A plot’s readout gives the values at the angle or wavelength it names, where its cursor stands', got.every(g => g[2]), JSON.stringify(got));
        await p.evaluate(() => window.JEKfilm.load(window.__was));
      }
      {
        const a = await p.evaluate(() => {
          const J = window.JEKfilm, was = J.film(), th = s => [...document.querySelectorAll(s + ' tbody th')].map(x => x.textContent);
          J.load({ format: 'jekfilm', version: 1, name: 'Brewster', spec: { lo: 10000, hi: 12000, design: 10600, angles: 'band', theta0: 56.602, theta: 56.604, sub: { glass: 'ZnSe' } }, layers: [{ n: 1.38, d: 1900 }] });
          const out = { band: th('#filmFigures'), angle: th('#filmAngleFigures'), key: [...document.querySelectorAll('.film-fig .film-key')][0].textContent, marks: [...document.querySelectorAll('svg.film-plot[aria-label$="wavelength"] .axes text')].map(t => t.textContent).filter(t => /^1/.test(t)) };
          J.load(was); return out;
        });
        ok('Two angles a hundredth of a degree apart or less are told apart, and no axis mark in the infrared is written twice', a.band.join() === '56.602°,56.604°' && a.angle.join() === '0°,56.602°,56.604°' && /R, 56\.602° \(mean of s and p\)R, 56\.604° \(mean of s and p\)/.test(a.key) && a.marks.length > 3 && new Set(a.marks).size === a.marks.length && a.marks.includes('10500'), JSON.stringify(a));
      }
      {
        const foot = await p.evaluate(() => {
          const J = window.JEKfilm, was = J.film(), out = [], sp = (o, l) => { J.load({ format: 'jekfilm', version: 1, name: 'Bare', spec: { lo: 522, hi: 542, design: 532, ...o }, layers: l || [{ n: 2.1, d: 67 }] }); out.push(document.querySelector('#filmAngleFigures tfoot').textContent); };
          sp({ angles: 'band', theta0: 45, theta: 45, pol: 's' }); sp({ angles: 'band', theta0: 40, theta: 50, pol: 'p' }); sp({}); document.querySelector('.film-qsw [data-q="T"]').click(); sp({ angles: 'band', theta0: 45, theta: 45, pol: 's' }); document.querySelector('.film-qsw [data-q="R"]').click();
          J.load(was); return out;
        });
        // Fresnel's own, for N-BK7 at 532 nm (1.51947)
        const fr = (deg, pol) => { const c = Math.cos(deg * Math.PI / 180), N = 1.51947, k = Math.sqrt(N * N - 1 + c * c); return 100 * (pol === 's' ? ((c - k) / (c + k)) ** 2 : ((N * N * c - k) / (N * N * c + k)) ** 2); }, nums = t => [...t.matchAll(/([\d.]+) % at/g)].map(m => +m[1]);
        const near = (t, w) => nums(t).length === w.length && nums(t).every((v, i) => Math.abs(v - w[i]) < 0.002);
        ok('The bare substrate beside a coating is at the angle, or each of the two, and in the polarisation judged, and says so', near(foot[0], [fr(45, 's')]) && /^At λ₀ = 532 nm · bare substrate, s: .* at 45°$/.test(foot[0]) && near(foot[1], [fr(40, 'p'), fr(50, 'p')]) && /, p: .* at 40°, .* at 50°$/.test(foot[1])
          && near(foot[2], [fr(0, 's')]) && /mean of s and p: .* at 0°$/.test(foot[2]) && near(foot[3], [100 - fr(45, 's')]), JSON.stringify(foot));
      }
      ok('The field in the stack is not on the Design tab', !(await p.evaluate(() => !!document.getElementById('filmField'))));
      ok('A dichroic edge asks where it turns and which side passes', edge.turns && edge.passes, JSON.stringify(edge));
      await p.selectOption('select[aria-label="How the angles are judged"]', 'band'); await p.waitForTimeout(100);
      const band = await p.evaluate(() => ({ from: (document.querySelector('input[aria-label="Smallest angle of incidence (degrees)"]') || {}).value, to: (document.querySelector('input[aria-label="Largest angle of incidence (degrees)"]') || {}).value,
        rows: [...document.querySelectorAll('#filmFigures tbody th')].map(t => t.textContent), angs: [...document.querySelectorAll('#filmAngleFigures tbody th')].map(t => t.textContent), spec: window.JEKfilm.spec() }));
      ok('Angles as a band: from and to (40° to 50° to start), judged and shown there', band.from === '40' && band.to === '50' && band.spec.theta0 === 40 && band.spec.theta === 50 && band.rows.join() === '40°,50°' && band.angs.join() === '0°,40°,50°', JSON.stringify(band));
      await p.selectOption('select[aria-label="How the angles are judged"]', 'upto');
      await p.selectOption('select[aria-label="A preset stack"]', 'agp'); await p.waitForTimeout(100);
      const ag = await p.evaluate(() => ({ cells: [...document.querySelectorAll('#filmLayers tbody tr.film-metal td')].map(t => t.textContent), sel: [...document.querySelectorAll('#filmLayers tbody tr.film-metal select')].map(s => s.value), R: document.getElementById('filmFigures').innerText }));
      ok('Protected silver: the silver layer marked a metal, its n − ik at λ₀ shown, no quarter waves for it', ag.sel.join() === 'metal:Ag' && /^0\.\d{3} − \d\.\d{3}i$/.test(ag.cells[2]) && ag.cells[4] === '—', JSON.stringify(ag));
      await p.selectOption('select[aria-label="The substrate"]', 'g:Germanium');
      ok('Germanium in the visible: said to be opaque there', /Germanium is not transparent at 550 nm/.test(await p.evaluate(() => document.querySelector('.film-warn') ? document.querySelector('.film-warn').textContent : '')), 'no warning');
      await p.evaluate(c => window.JEKfilm.load(c), COATING);
      const l = await p.evaluate(() => ({ name: document.getElementById('filmName').value, rows: document.querySelectorAll('#filmLayers tbody tr').length, fig: document.getElementById('filmAngleFigures').innerText, heads: [...document.querySelectorAll('#filmFigures thead th')].map(t => t.textContent), csv: window.JEKfilm.csv().split('\r\n').slice(0, 2) }));
      ok('A coating opened: its name, layers and figures at its design wavelength; its curves as CSV with units', l.name === 'V-coat 1064' && l.rows === 2 && /At λ₀ = 1064 nm/.test(l.fig) && l.heads.join('|') === 'Angle|R mean (%)|R max (%)|R min (%)' && l.csv[0] === '﻿wavelength (nm),R square on (%),target R (%)' && /^1000,/.test(l.csv[1]), JSON.stringify(l));
      await p.click('#btnFile'); await p.click('#btnFilmExamples'); await p.waitForTimeout(100);
      const exs = await p.evaluate(() => [...document.querySelectorAll('#filmExamples .film-ex')].map(b => b.dataset.ex));
      await p.click('#filmExamples [data-ex="hr-1064"]'); await p.waitForFunction(() => window.JEKfilm.film().name === 'HR mirror, 1064 nm', null, { timeout: 5000 }).catch(() => {});
      const hr = await p.evaluate(() => window.JEKfilm.film().layers.length);
      ok('File › Open an example…: six examples; one opens as a coating', exs.length === 6 && hr === 21, JSON.stringify([exs, hr]));
      // File › Export data…: the formats, each written (no accounts here, so no gate)
      const dl = [];
      p.on('download', d => dl.push(d.suggestedFilename()));
      for (const fm of ['csv', 'xlsx', 'npz', 'mat']) await p.evaluate(x => window.JEKfilm.exportData(x), fm);
      await p.waitForTimeout(300);
      const ds = await p.evaluate(() => window.JEKfilm.dataSet().items.map(i => i.name + ':' + i.cols.length));
      ok('Export data: the band, angle, layer, limit and index tables, as CSV (zip), Excel, NumPy and MATLAB files', dl.join('|') === 'HR mirror, 1064 nm data.zip|HR mirror, 1064 nm data.xlsx|HR mirror, 1064 nm data.npz|HR mirror, 1064 nm data.mat' && ds.join() === 'band:3,angle:3,layers:7,figures:5,indices:5', JSON.stringify([dl, ds]));
      // the films: an old coating's fixed indices said, and made films only when asked; a film from the list, whose figures are said, beyond its table too; a table of one's own
      const old = { format: 'jekfilm', version: 1, name: 'Old', spec: { lo: 450, hi: 650, design: 550 }, layers: [{ n: 1.46, d: 94 }, { n: 1.7, d: 60 }, { n: 2.1, d: 65 }] };
      await p.evaluate(c => window.JEKfilm.load(c), old);
      const say = () => p.evaluate(() => ({ L: window.JEKfilm.film().layers, fixed: (document.getElementById('filmFixed') || {}).textContent || '', beyond: [...document.querySelectorAll('.film-beyond')].map(n => n.textContent), body: document.getElementById('filmBody').textContent, on: document.querySelector('[aria-label="Layer 1 material"]').selectedOptions[0].textContent }));
      const f0 = await say(); await p.click('#filmPublished'); const f1 = await say();
      ok('An old coating opens with its fixed indices, says so, and takes the published films only by its button', JSON.stringify(f0.L) === JSON.stringify(old.layers) && f0.on === 'SiO2, fixed index 1.46' && /^Fixed index, the same at every wavelength: SiO2 \(1\.46\), Mid index \(1\.70\), Ta2O5 \(2\.10\)\./.test(f0.fixed)
        && f1.L.map(x => x.mat || x.n).join() === 'SiO2,1.7,Ta2O5' && f1.on === 'SiO2' && Math.abs(f1.L[0].d * f1.L[0].n - 94 * 1.46) < 1e-6 && /^Fixed index[^:]*: Mid index \(1\.70\)\.$/.test(f1.fixed.trim()) && /SiO2: D\. Franta/.test(f1.body), JSON.stringify([f0.L, f0.on, f0.fixed, f1.L, f1.on, f1.fixed]));
      await p.evaluate(() => window.JEKfilm.undo()); const f2 = await say(); await p.selectOption('[aria-label="Layer 1 material"]', 'mat:HfO2'); const f3 = await say(); await p.evaluate(c => window.JEKfilm.load({ ...c, layers: [{ n: 2, d: 94, mat: 'ZrO2' }, ...c.layers.slice(1)] }), old); const z = await say(), offered = await p.evaluate(() => [1, 2].map(k => !!document.querySelector('[aria-label="Layer ' + k + ' material"] option[value="mat:ZrO2"]')));
      await p.fill('[aria-label="Band from (nm)"]', '300'); await p.press('[aria-label="Band from (nm)"]', 'Tab'); await p.waitForTimeout(60); const f4 = await say();
      ok('A film chosen from the list keeps its thickness; Undo; a crystal’s table is offered to no layer but one of a file that names it, and said, as is a band beyond it', JSON.stringify(f2.L) === JSON.stringify(old.layers) && f3.L[0].mat === 'HfO2' && f3.L[0].d === 94 && z.L[0].mat === 'ZrO2' && offered.join() === 'true,false' && /ZrO2: .*bulk crystal/.test(z.body) && !z.beyond.length && f4.beyond.length === 1 && /^ZrO2’s index is measured over 361–5135 nm\. The band, 300–650 nm, runs beyond it/.test(f4.beyond[0]), JSON.stringify([f3.L, f4.beyond]));
      await p.selectOption('[aria-label="Layer 2 material"]', 'table'); await p.fill('#filmOwnName', 'Run 7'); await p.fill('#filmOwnText', '400, 2.2'); await p.click('#filmOwnUse'); const why = await p.textContent('#filmOwnWhy');
      await p.fill('#filmOwnText', 'nm,n,k\n400,2.2,0.02\n700,2.0,0'); await p.click('#filmOwnUse'); await p.waitForTimeout(60); const f5 = await say(), kept = await p.evaluate(() => document.querySelector('[aria-label="Layer 3 material"]').textContent);
      ok('A table of one’s own: a bad one refused in words, a good one put on its layer and offered to the others', /^No table there/.test(why) && f5.L[1].mat.name === 'Run 7' && f5.L[1].d === 60 && Math.abs(f5.L[1].n - 2.1) < 1e-9 && /Run 7, my own/.test(kept) && /Run 7: a table of your own, 400–700 nm/.test(f5.body), JSON.stringify([why, f5.L[1]]));
      // renamed in the bar
      await p.fill('#filmName', 'V-coat, fused silica'); await p.press('#filmName', 'Enter'); await p.waitForTimeout(100);
      ok('Renamed in the bar: the coating and the tab', await p.evaluate(() => window.JEKfilm.film().name === 'V-coat, fused silica' && document.title === 'V-coat, fused silica | Coating designer'), 'not renamed');
      if (shots) await p.screenshot({ path: shots + '/jekfilm-dark.png' });
      await p.click('#btnTheme'); await p.click('#themeMenu [role=menuitemradio]:nth-child(2)'); await p.waitForTimeout(200);
      ok('The light theme', await p.evaluate(() => document.documentElement.dataset.rtTheme === 'light'), 'still dark');
      if (shots) await p.screenshot({ path: shots + '/jekfilm-light.png' });
      await p.evaluate(() => { try { localStorage.removeItem('jekray-theme'); } catch (e) { /* fine */ } });
      // a layer's material read whole in its list, where the table has the room and in a small window
      {
        const cut = [], was = await p.evaluate(() => window.JEKfilm.film()); await p.evaluate(() => { window.JEKfilm.load({ format: 'jekfilm', version: 1, name: 'M', spec: {}, layers: [{ n: 1.38, d: 100 }, { n: 1.7, d: 100 }, { n: 2.1, d: 1000.25 }, { n: 1.61803, d: 90 }] }); window.JEKfilm.tab('design'); });
        for (const width of [1024, 1366]) {
          await p.setViewportSize({ width, height: 768 }); await p.waitForTimeout(150);
          cut.push(...await p.evaluate(w => { const t = document.getElementById('filmLayers'), out = t.offsetWidth > t.parentNode.clientWidth ? [[w, 'the table is too wide']] : []; for (const s of [...t.querySelectorAll('select')]) { const words = s.selectedOptions[0].text, e = document.createElement('select'); e.className = s.className; e.append(new Option(words)); e.style.cssText = 'max-width:none;width:max-content;min-width:0'; s.parentNode.append(e); const need = e.offsetWidth; e.remove(); if (need > s.offsetWidth) out.push([w, words, need, s.offsetWidth]); } return out; }, width));
        }
        ok('A layer’s material is read whole in its list', !cut.length, JSON.stringify(cut)); await p.evaluate(c => window.JEKfilm.load(c), was);
      }
      await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(200);
      const wide = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.getElementById('filmBody').scrollWidth <= document.getElementById('filmBody').clientWidth + 1);
      ok('At phone width: nothing wider than the screen', wide, 'scrolls sideways');
      const narrowFile = await p.evaluate(() => ['btnFilmExamples', 'btnShareMenu'].map(id => getComputedStyle(document.getElementById(id)).display));
      ok('At phone width File still has Open an example… and Share a link…', narrowFile.every(d => d !== 'none'), JSON.stringify(narrowFile));
      if (shots) await p.screenshot({ path: shots + '/jekfilm-phone.png', fullPage: true });
      // a coating through a link (no accounts here: the coating in the link itself) and back
      const link = await p.evaluate(async () => { const before = JSON.stringify(window.JEKfilm.film()); const h = await window.JEKfilm.shareHash(); window.JEKfilm.load({ format: 'jekfilm', version: 1, name: 'Other', layers: [] }); await window.JEKfilm.openHash(h); return { kind: h[0], same: JSON.stringify(window.JEKfilm.film()) === before, len: h.length }; });
      ok('A coating through a share link and back is the same coating (deflated, “f”)', link.kind === 'f' && link.same, JSON.stringify(link));
      ok('The designer alone: no page errors', !errs.length, errs.join(' | '));
      await p.close();
    }
    // the work that takes its time: off the page's thread, told of, stopped, put in only on the coating it was started from
    const stack = (n, spec) => ({ format: 'jekfilm', version: 1, name: 'Mirror of ' + n, spec: { target: 'hr', sub: { glass: 'Fused silica' }, lo: 1000, hi: 1130, design: 1064, theta: 45, ...spec }, tol: { runs: 2000, sigma: 1 }, layers: Array.from({ length: n }, (_, i) => ({ n: i % 2 ? 1.46 : 2.1, d: 266 / (i % 2 ? 1.46 : 2.1) })) });
    // (a job sure to be still running however quick the machine: a long stack far from any best, on which a new layer always helps, so that there are rounds upon rounds of it)
    const long = () => { const c = stack(60); c.layers.forEach((L, i) => { L.d *= 0.6 + 0.8 * (i * 0.618 % 1); }); return c; };
    const watch = p => p.evaluate(() => { window.__held = 0; let l = performance.now(); const ch = new MessageChannel(); ch.port1.onmessage = () => { const n = performance.now(); window.__held = Math.max(window.__held, n - l); l = n; setTimeout(() => ch.port2.postMessage(0), 4); }; ch.port2.postMessage(0); });
    const IDS = { optimise: 'filmOptimise', starts: 'filmStarts', needle: 'filmNeedle', materials: 'filmMaterials', tolerance: 'filmTolRun' };
    // (as the page is; and where no worker can be made, by the browser or by the page's policy)
    for (const how of ['worker', 'no Worker', 'refused']) {
      const p = await b.newPage({ viewport: { width: 1300, height: 900 } }), errs = [], got = []; p.on('pageerror', e => errs.push(e.message));
      if (how === 'no Worker') await p.addInitScript(() => { delete window.Worker; });
      else await p.addInitScript(() => { const W = window.Worker; window.__workers = 0; window.Worker = class extends W { constructor(...a) { super(...a); window.__workers++; } }; });
      if (how === 'refused') await p.route('**/jekfilm.html*', async r => { const res = await r.fetch(); await r.fulfill({ response: res, body: (await res.text()).replace("worker-src 'self' blob:", "worker-src 'none'") }); });
      await p.goto(base + '/jek/tools/jekfilm.html?test'); await p.waitForSelector('#filmLayers'); await watch(p);
      const st = () => p.evaluate(ids => { const g = id => document.getElementById(id); return { on: window.JEKfilm.working(), btn: Object.fromEntries(Object.entries(ids).filter(([, id]) => g(id)).map(([k, id]) => [k, (g(id).querySelector('b') || g(id)).textContent + (g(id).disabled ? ' off' : '')])), line: g('filmWorking') ? g('filmWorking').textContent : '', film: JSON.stringify(window.JEKfilm.film().layers), undo: !g('btnUndo').disabled, toast: g('filmToast').textContent, held: Math.round(window.__held) }; }, IDS);
      for (const kind of Object.keys(IDS)) {
        await p.evaluate(([c, t]) => { window.JEKfilm.load(c); window.JEKfilm.tab(t); }, [long(), kind === 'tolerance' ? 'tolerance' : 'design']); await p.waitForTimeout(200);
        const was = await st(); await p.evaluate(() => { window.__held = 0; }); await p.click('#' + IDS[kind]); if (kind === 'materials') await p.click('#filmMatsGo'); await p.waitForFunction(id => document.getElementById(id).textContent === 'Stop' && /\d+%|merit/.test(document.getElementById('filmWorking').textContent), IDS[kind], { timeout: 30000 }).catch(() => {});
        // (drawn again meanwhile, by the theme and by going to another tab and back: still Stop, and nothing else to start)
        await p.evaluate(() => document.dispatchEvent(new CustomEvent('rt-theme'))); const a = await st();
        await p.click(kind === 'tolerance' ? '#tabDesign' : '#tabTolerance'); const other = await st(), second = await p.evaluate(k => Promise.all([window.JEKfilm.optimise(), window.JEKfilm.search('needle'), window.JEKfilm.tolerance()]).then(r => r.every(x => x === null) && window.JEKfilm.working().kind === k), kind);
        await p.click(kind === 'tolerance' ? '#tabTolerance' : '#tabDesign'); await p.click('#' + IDS[kind]); await idle(p); const z = await st();
        const rest = o => Object.entries(o.btn).filter(([k]) => k !== kind).every(([, t]) => / off$/.test(t));
        if (!(a.on && a.on.kind === kind && a.btn[kind] === 'Stop' && /\d+%|merit/.test(a.line) && rest(a) && /, on the (Design|Tolerance) tab: /.test(other.line) && rest(other) && second && !z.on && z.film === was.film && z.btn[kind] !== 'Stop' && Object.values(z.btn).every(t => !/ off$/.test(t)) && /^Stopped: /.test(z.toast) && z.line === '' && z.held < 500)) got.push([kind, a, other, second, z]);
      }
      ok('Optimise, several starts, needle, materials and the tolerance run at 60 layers to 45° (' + how + '): the page never held half a second, how far each has come, one at a time, and Stop leaves the coating as it was', !got.length, JSON.stringify(got));
      if (how !== 'no Worker') { const n = await p.evaluate(() => window.__workers); ok('(' + how + ') a worker is started afresh only after a Stop, or tried once where it is refused', how === 'worker' ? n === 5 : n === 1, n + ' started'); }
      // to its end: the same figures as the sums done straight through, one step of Undo; the coating renamed meanwhile is the same coating
      const A = await import('../src/core/film-aim.js'), O = await import('../src/core/film-opt.js'), ST = await import('../src/core/film-starts.js'), F = await import('../../shared/core/film.js'), CD = await import('../../shared/core/coatdesign.js'), TL = await import('../../shared/core/film-tol.js'), M = await import('../../shared/core/film-make.js');
      const c = F.normFilm(stack(6, { theta: 20 })), s = F.filmSpec(c), T = TL.filmTolerance(c.layers, s, c.tol), Y = M.filmYield(T.stacks, c, s, c.make);
      const want = { optimise: CD.coatOptimise(c.layers, s, A.FILM_SEARCH).layers, starts: ST.filmStarts(c.layers, s).layers, needle: O.filmNeedle(c.layers, s).layers, materials: O.filmMaterials(c.layers, s).layers }, near = (x, y) => JSON.stringify(x, (k, v) => (typeof v === 'number' ? +v.toPrecision(11) : v)) === JSON.stringify(y, (k, v) => (typeof v === 'number' ? +v.toPrecision(11) : v)), ends = [];
      for (const kind of Object.keys(want)) {
        const r = await p.evaluate(async ([c, kind]) => { const J = window.JEKfilm; J.load(c); J.tab('design'); const run = kind === 'optimise' ? J.optimise() : J.search(kind), i = document.getElementById('filmName'); i.value = 'Renamed'; i.dispatchEvent(new Event('change')); await run; const f = J.film(), out = [f.layers, f.name]; J.undo(); out.push(J.film().layers, J.film().name); return out; }, [c, kind]);
        if (!(near(r[0], want[kind]) && r[1] === 'Renamed' && r[3] === 'Renamed' && JSON.stringify(r[2]) === JSON.stringify(c.layers))) ends.push([kind, r, want[kind]]);
      }
      for (const kind of ['optimise', 'starts', 'needle', 'materials']) {
        const m = await p.evaluate(async ([c, kind]) => { const J = window.JEKfilm, foot = () => /^Merit (\S+)/.exec(document.querySelector('#filmFigures tfoot').textContent)[1]; J.load(c); J.tab('design'); const was = foot(); await (kind === 'optimise' ? J.optimise() : J.search(kind)); return [document.getElementById('filmToast').textContent, was, foot()]; }, [stack(6, { theta: 20 }), kind]);
        if (!m[0].startsWith('Merit ' + m[1] + ' to ' + m[2])) ends.push(m);
      }
      const r = await p.evaluate(async c => { const J = window.JEKfilm; J.load(c); J.tab('tolerance'); await J.tolerance(); return [J.yield(), document.querySelectorAll('#filmTolTable tbody tr').length]; }, c); if (!(near(r[0], Y) && r[1] === 3)) ends.push(['tolerance', r, Y]);
      ok('Each to its end (' + how + '): what the sums come to straight through, as one step of Undo, on a coating renamed meanwhile too, and the merits told are the page’s', !ends.length, JSON.stringify(ends));
      // another coating opened, or the coating changed, while it runs: nothing is put in, and it is said
      const lost = [];
      for (const [what, change] of [['opened', () => window.JEKfilm.example('vcoat-1064')], ['λ₀', () => { const i = document.querySelector('[aria-label="Design wavelength (nm)"]'); i.value = '1000'; i.dispatchEvent(new Event('change')); }], ['a layer', () => document.querySelector('[aria-label="Remove layer 2"]').click()]]) {
        await p.evaluate(c => { window.JEKfilm.load(c); window.JEKfilm.tab('design'); window.__run = window.JEKfilm.search('materials').then(o => { window.__came = o; }); }, long()); await p.evaluate(change); await p.waitForTimeout(150);
        const now = await st(), came = await p.evaluate(async () => { await window.__run; return window.__came; }); await p.waitForTimeout(700); const z = await st();
        if (!(!now.on && came === null && z.film === now.film && /^Choose materials was stopped: the coating was changed/.test(z.line) && z.btn.materials === 'Choose materials…' && !z.on)) lost.push([what, now, came, z]);
      }
      // another coating of the very same layers and settings: opened, opened again, an example's twin undone to; none of them is what the search was for
      if (how === 'worker') for (const [what, start, change] of [['a twin opened', 0, c => window.JEKfilm.load({ ...c, name: 'B' })], ['the same opened again', 0, c => window.JEKfilm.load(c)], ['a twin undone to', 1, () => window.JEKfilm.undo()]]) {
        await p.evaluate(([c, start]) => { const J = window.JEKfilm; J.load(c); if (start) J.load({ ...c, name: 'B' }); J.tab('design'); window.__run = J.optimise(); }, [long(), start]); await p.evaluate(change, long());
        const now = await st(), came = await p.evaluate(() => window.__run); if (!(!now.on && came === null && (await st()).film === now.film && /was stopped/.test(now.line))) lost.push([what, now, came]);
      }
      // Stop held down as the search ends: let go, it starts nothing
      if (how === 'worker') {
        await p.evaluate(c => { window.JEKfilm.load(c); window.JEKfilm.tab('design'); }, stack(40)); await p.click('#filmOptimise'); await p.waitForFunction(() => document.getElementById('filmOptimise').textContent === 'Stop', null, { timeout: 5000 });
        await p.hover('#filmOptimise'); await p.mouse.down(); if (!(await st()).on) lost.push('it had ended before Stop was held'); await idle(p); await p.waitForTimeout(80); await p.mouse.up(); await p.waitForTimeout(150); const z = await st(); if (z.on || z.btn.optimise !== 'Optimise thicknesses') lost.push(['Stop held', z]);
      }
      ok('A search whose coating is changed, or another opened, ends there (' + how + '): what is on the page stays, and it is said', !lost.length, JSON.stringify(lost));
      ok('The work that takes its time (' + how + '): no page errors', !errs.length, errs.join(' | '));
      await p.close();
    }
    // the page reloaded in the middle of a search: the coating as it was
    {
      const { p, errs } = await page('', { signedIn: true, pro: true }); await p.waitForSelector('#btnAcct.in', { timeout: 5000 }).catch(() => {}); await p.evaluate(c => window.JEKfilm.load(c), long()); await p.click('#filmAddLayer'); await p.waitForTimeout(900);
      const was = await p.evaluate(() => JSON.stringify(window.JEKfilm.film().layers)); await p.click('#filmMaterials'); await p.click('#filmMatsGo'); await p.waitForFunction(() => (window.JEKfilm.working() || {}).kind === 'materials' && document.getElementById('filmMaterials').textContent === 'Stop', null, { timeout: 30000 }).catch(() => {}); const on = await p.evaluate(() => (window.JEKfilm.working() || {}).kind);
      await p.reload(); await p.waitForSelector('#filmLayers'); const z = await p.evaluate(() => [JSON.stringify(window.JEKfilm.film().layers), window.JEKfilm.working()]);
      ok('Reloaded in the middle of a search: the coating is as it was, and nothing runs', on === 'materials' && z[0] === was && z[1] === null && !errs.length, JSON.stringify([on, z, errs]));
      await p.close();
    }
    // signed out: saving and exporting each ask for a free account; optimising and the cloud are JEKrayPro's
    {
      const { p, errs } = await page('', { signedIn: false });
      await p.waitForSelector('#btnAcct', { timeout: 5000 }); await p.waitForTimeout(400);
      const marks = await p.evaluate(() => { const c = id => document.getElementById(id).classList; return { opt: c('filmOptimise').contains('rt-proneed') && !c('filmOptimise').contains('rt-acctneed'), save: c('btnSaveFile').contains('rt-acctneed') && !c('btnSaveFile').contains('rt-proneed'), csv: c('btnExportCsv').contains('rt-acctneed'), cloud: c('btnCloudSave').contains('rt-proneed') }; });
      ok('Signed out: Save as .jekfilm and Export the curves marked Free account; Optimise and Save to cloud marked Pro', marks.opt && marks.save && marks.csv && marks.cloud, JSON.stringify(marks));
      const d0 = await p.evaluate(() => window.JEKfilm.film().layers[0].d);
      await p.click('#filmOptimise'); await p.waitForTimeout(200);
      const so = await p.evaluate(() => ({ open: !!document.querySelector('#filmSignIn[open]'), h: (document.querySelector('#filmSignIn h2') || {}).textContent, text: (document.querySelector('#filmSignIn') || {}).textContent, d: window.JEKfilm.film().layers[0].d }));
      ok('Signed out: Optimise asks to sign in for JEKrayPro, and changes nothing', so.open && so.h === 'This needs JEKrayPro' && /free account does not include it/.test(so.text) && so.d === d0, JSON.stringify(so));
      await p.keyboard.press('Escape');
      await p.click('#btnFile'); await p.click('#btnExportCsv'); await p.waitForTimeout(200);
      ok('Signed out: Export the curves asks for a free account', await p.evaluate(() => (document.querySelector('#filmSignIn[open] h2') || {}).textContent === 'Exporting needs a free account'), 'no prompt');
      ok('Signed out: no page errors', !errs.length, errs.join(' | '));
      await p.close();
    }
    // a free account: the file saves; the optimiser and the cloud offer the plans
    {
      const { p, errs } = await page('', { signedIn: true, pro: false });
      await p.waitForSelector('#btnAcct.in', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(300);
      const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }).catch(() => null), p.keyboard.press('Control+s')]);
      const d0 = await p.evaluate(() => window.JEKfilm.film().layers[0].d);
      await p.click('#filmOptimise'); await p.waitForTimeout(1200);
      const ran = await p.evaluate(() => ({ prompt: !!document.querySelector('#filmSignIn[open]'), d: window.JEKfilm.film().layers[0].d, marked: document.getElementById('filmOptimise').classList.contains('rt-proneed') || document.getElementById('filmOptimise').classList.contains('rt-acctneed') }));
      ok('A free account: Ctrl+S saves the .coat file; Optimise, marked Pro, offers the plans and changes nothing', !!dl && /\.coat$/.test(dl.suggestedFilename()) && ran.prompt && ran.marked && ran.d === d0, JSON.stringify([dl && dl.suggestedFilename(), ran, d0]));
      await p.keyboard.press('Escape');
      await p.click('#btnFile'); await p.click('#btnCloudSave'); await p.waitForTimeout(300);
      const s = await p.evaluate(() => ({ h: (document.querySelector('#filmSignIn[open] h2') || {}).textContent, plans: !!document.querySelector('#filmSignIn[open] .rt-btn.primary') }));
      ok('A free account: Save to cloud says JEKrayPro is needed, with the plans', s.h === 'This needs JEKrayPro' && s.plans, JSON.stringify(s));
      ok('A free account: no page errors', !errs.length, errs.join(' | '));
      await p.close();
    }
    // A refused save must leave both the edited coating and the previous cloud version recoverable.
    for (const status of [503, 401]) {
      const opts = { signedIn: true, pro: true, saveError: status };
      const { p, api, errs } = await page('#cloud=c1', opts);
      await p.waitForFunction(() => window.JEKfilm.link()?.version === 3);
      await p.click('#filmAddLayer');
      await p.keyboard.press('Control+s');
      await p.waitForFunction(t => document.getElementById('status').textContent.includes(t), status === 401 ? 'have been signed out. Sign in to go on saving' : 'Not saved');
      await p.waitForFunction(() => JSON.parse(localStorage.getItem('jek-film-v1'))?.layers.length === 3);
      const state = await p.evaluate(() => ({
        link: window.JEKfilm.link(), layers: window.JEKfilm.film().layers,
        kept: JSON.parse(localStorage.getItem('jek-film-v1')).layers, status: document.getElementById('status').textContent,
      }));
      ok('Save refused (' + status + '): visible failure, edits and local copy kept, cloud version unchanged',
        state.link?.dirty && state.link.version === 3 && api.benches.c1.version === 3 && state.layers.length === 3
        && JSON.stringify(state.kept) === JSON.stringify(state.layers) && (status !== 401 || state.status.includes('signed out')), JSON.stringify(state));
      if (status === 503) {
        opts.saveError = 0;
        await p.keyboard.press('Control+s');
        await p.waitForFunction(() => window.JEKfilm.link()?.version === 4);
        ok('Retry saves the same edits once and clears the unsaved mark', api.bodies.length === 2
          && api.bodies[0].content === api.bodies[1].content && !await p.evaluate(() => window.JEKfilm.link().dirty), JSON.stringify(api.calls));
      }
      ok('No page errors after a refused save (' + status + ')', !errs.length, errs.join('; '));
      await p.close();
    }
    // JEKrayPro: a cloud coating opened, edited and saved; a new one saved into a folder; another app's bench sent to it
    {
      const { p, errs, api } = await page('#cloud=c1', { signedIn: true, pro: true });
      await p.waitForFunction(() => window.JEKfilm.link(), null, { timeout: 8000 }).catch(() => {});
      const o = await p.evaluate(() => ({ name: window.JEKfilm.film().name, link: window.JEKfilm.link(), where: document.getElementById('savedLine').textContent, hash: location.hash }));
      ok('#cloud=<id>: the coating opened from the cloud and linked to it', o.name === 'V-coat 1064' && o.link && o.link.id === 'c1' && o.link.version === 3 && /^Saved to the cloud/.test(o.where) && !o.hash, JSON.stringify(o));
      await p.click('#filmAddLayer'); await p.waitForTimeout(100);
      const dirty = await p.evaluate(() => document.getElementById('savedLine').textContent);
      await p.keyboard.press('Control+s'); await p.waitForTimeout(400);
      const put = api.bodies.slice(-1)[0], saved = await p.evaluate(() => window.JEKfilm.link());
      ok('Edited, then Ctrl+S: saved to the cloud as a version, with three layers', dirty === 'Not saved yet' && put && put.checkpoint && JSON.parse(put.content).layers.length === 3 && saved.version === 4 && !saved.dirty, JSON.stringify([dirty, put && put.checkpoint, saved]));
      ok('Its picture sent for JEKsuite', api.calls.includes('PUT /v1/benches/c1/thumb'), api.calls.join(' '));
      // a newer version saved elsewhere: the person chooses
      api.benches.c1.version = 9; api.benches.c1.content = JSON.stringify(Object.assign(JSON.parse(api.benches.c1.content), { layers: [{ n: 1.38, d: 111 }] }));
      await p.click('#filmAddLayer'); await p.keyboard.press('Control+s'); await p.waitForTimeout(400);
      ok('Saved elsewhere since: asked which to keep', await p.evaluate(() => !!document.querySelector('#filmConflict[open]')), 'no dialog');
      await p.evaluate(() => [...document.querySelectorAll('#filmConflict button')].find(x => x.textContent === 'Save mine over it').click()); await p.waitForTimeout(400);
      const keptThere = Object.values(api.benches.c1.kept || {}).some(k => JSON.parse(k.content).layers[0].d === 111 && /another tab/.test(k.label || ''));
      ok('Saved over it: the other is in the history first, under its label, and this one on top', keptThere && await p.evaluate(() => window.JEKfilm.link().version) === 11, 'version ' + await p.evaluate(() => window.JEKfilm.link().version));
      // a new coating, saved into a folder
      await p.click('#btnFile'); await p.click('#btnNew'); await p.waitForTimeout(100);
      await p.click('#btnFile'); await p.click('#btnCloudSave');
      await p.waitForSelector('#folderWindow[open]', { timeout: 3000 }).catch(() => {}); await p.waitForTimeout(300);
      const go = n => p.locator('#fwList [role="option"]', { hasText: n }).dblclick(), way = () => p.evaluate(() => [...document.querySelectorAll('#fwPath button')].map(x => x.textContent).join(' › ')), folders = [await way()];
      await go('Nd:YAG laser'); folders.push(await way()); await go('Cavity'); folders.push(await way());
      await p.fill('#fwName', 'AR 1064'); await p.click('#fwGo'); await p.waitForTimeout(400);
      const post = api.bodies.slice(-1)[0], nl = await p.evaluate(() => window.JEKfilm.link());
      ok('Save to cloud…: a new coating named and put in a folder (its path shown), then linked', folders.join('|') === 'My files|My files › Nd:YAG laser|My files › Nd:YAG laser › Cavity' && post.folder_id === 'f2' && post.name === 'AR 1064'
        && JSON.parse(post.content).format === 'jekfilm' && nl && nl.id === 'cnew', JSON.stringify([folders, post && post.folder_id, nl]));
      if (shots) await p.screenshot({ path: shots + '/jekfilm-cloud.png' });
      // a JEKray bench sent here goes to JEKray
      await p.evaluate(() => { location.hash = 'cloud=b1'; }); await p.waitForTimeout(500);
      const op = await p.evaluate(() => window.__opened.slice(-1)[0]);
      ok('A JEKray bench’s link opens it in JEKray’s tab', op && op[0] === '/jek/tools/jekray.html#cloud=b1' && op[1] === 'jekray', JSON.stringify(op));
      // a short link: made with JEKrayPro (/f/<id>), and opened by anyone (#s=<id>) as a copy linked to nothing
      await p.click('#btnShare');
      await p.waitForSelector('#filmShare[open]', { timeout: 3000 }).catch(() => {});
      const opened = await p.evaluate(() => [!!document.getElementById('filmShareUrl'), !!document.getElementById('filmShareMake')]), sentYet = api.bodies.some(b => b.data);
      ok('Opening Share makes no link', !opened[0] && opened[1] && !sentYet, JSON.stringify([opened, sentYet]));
      await p.click('#filmShareMake'); await p.waitForSelector('#filmShareUrl', { timeout: 3000 }).catch(() => {});
      const url = await p.evaluate(() => (document.getElementById('filmShareUrl') || {}).value), posted = api.bodies.slice(-1)[0];
      ok('Make a link: a short link on /f/, holding the coating', /\/f\/ABCDEFGHJK$/.test(url || '') && posted && posted.data[0] === 'f' && posted.name === 'AR 1064', JSON.stringify([url, posted && posted.name]));
      ok('JEKrayPro: no page errors', !errs.length, errs.join(' | '));
      await p.close();
    }
    // a coating marked as a JEKray bench (saved by an API from before JEKfilm): opened here all the same
    {
      const { p, errs } = await page('#cloud=c3', { signedIn: true, pro: true });
      await p.waitForFunction(() => window.JEKfilm.link(), null, { timeout: 8000 }).catch(() => {});
      const o = await p.evaluate(() => ({ name: window.JEKfilm.film().name, link: window.JEKfilm.link(), opened: window.__opened.length }));
      ok('A coating marked JEKray’s by an old API opens in JEKfilm, by its content', o.name === '1550-5%' && o.link && o.link.id === 'c3' && !o.opened, JSON.stringify(o));
      ok('Mismarked coating: no page errors', !errs.length, errs.join(' | '));
      await p.close();
    }
    // someone else editing a coating: said, saving refused until taken over; the lease let go when the page goes
    {
      const { p, errs, api } = await page('#cloud=c2', { signedIn: true, pro: true, othersEditing: true });
      await p.waitForSelector('#filmLock[open]', { timeout: 8000 }).catch(() => {});
      const asked = await p.evaluate(() => ({ open: !!document.querySelector('#filmLock[open]'), h: (document.querySelector('#filmLock h2') || {}).textContent, where: document.getElementById('savedLine').textContent }));
      ok('A coating someone else is editing: who, and look, take over or copy', asked.open && asked.h === 'Sam Reid is editing this coating' && /Sam Reid is editing/.test(asked.where), JSON.stringify(asked));
      await p.click('#flLook');
      await p.click('#filmAddLayer'); await p.keyboard.press('Control+s'); await p.waitForTimeout(300);
      const refused = !api.calls.some(c => c === 'PUT /v1/benches/c2') && await p.evaluate(() => !!document.querySelector('#filmLock[open]'));
      await p.click('#flTake'); await p.waitForTimeout(500);
      const took = api.calls.filter(c => c === 'POST /v1/benches/c2/lease').length >= 2 && api.calls.filter(c => c === 'PUT /v1/benches/c2').length === 2 && api.benches.c2.version === 4 && !!api.benches.c2.kept?.[3];     // (theirs, in no history, is kept there first)
      ok('Looking, Ctrl+S saves nothing and asks again; Take over takes the lease and saves', refused && took, JSON.stringify([refused, api.calls.filter(c => /c2/.test(c))]));
      await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
      for (let i = 0; i < 50 && !api.calls.includes('DELETE /v1/benches/c2/lease'); i++) await p.waitForTimeout(100);       // (as long as a busy machine takes to send it)
      ok('Leaving the page lets the lease go', api.calls.includes('DELETE /v1/benches/c2/lease'), api.calls.filter(c => /lease/.test(c)).join(' '));
      ok('Editing leases: no page errors', !errs.length, errs.join(' | '));
      await p.close();
    }
    // from a JEKray face (#design=…): its glass, wavelength and stack to start; saved to the bench's folder, sent back to the face
    {
      const pass = { seed: { format: 'jekfilm', version: 1, name: 'Window, surface 1 coating', spec: { target: 'ar', sub: { glass: 'Fused silica', n: 1.4496 }, design: 1064, lo: 904, hi: 1224 }, layers: [{ n: 1.38, d: 192.75 }] },
        face: 'fabc123', label: 'Window, surface 1', ws: 'w_me', folder: 'f2' };
      const hash = '#design=' + Buffer.from(JSON.stringify(pass), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const { p, errs, api } = await page(hash, { signedIn: true, pro: true });
      await p.waitForSelector('#filmFor:not([hidden])', { timeout: 8000 }).catch(() => {});
      await p.evaluate(() => { window.__said = []; const ch = new BroadcastChannel('jek-film'); ch.onmessage = e => window.__said.push(e.data); });
      const s = await p.evaluate(() => ({ f: window.JEKfilm.film(), bar: document.getElementById('filmFor').textContent, hash: location.hash }));
      ok('#design=… from a JEKray face: the face’s glass, wavelength and stack, and a line saying which face it is for', s.f.spec.sub.glass === 'Fused silica' && s.f.spec.design === 1064 && s.f.layers.length === 1 && /For JEKray: Window, surface 1/.test(s.bar) && /save it to the cloud/.test(s.bar) && /Put it on the face/.test(s.bar) && !s.hash, JSON.stringify(s));
      await p.click('#btnFile'); await p.click('#btnCloudSave');
      await p.waitForSelector('#folderWindow[open]', { timeout: 3000 }).catch(() => {}); await p.waitForTimeout(400);
      const place = await p.evaluate(() => document.querySelector('#fwTree [aria-selected="true"]').dataset.key.split('/'));
      await p.click('#fwGo'); await p.waitForTimeout(500);
      const said = await p.evaluate(() => window.__said), post = api.bodies.slice(-1)[0];
      const gone = await p.evaluate(() => document.getElementById('filmFor').hidden);
      ok('Saved to the cloud: the bench’s own folder chosen, and the coating sent back to that face (its token on jek-film); the line goes', place.join() === 'w_me,f2' && post.folder_id === 'f2'
        && said.length === 1 && said[0].face === 'fabc123' && said[0].id === 'cnew' && gone, JSON.stringify([place, said]));
      ok('From a JEKray face: no page errors', !errs.length, errs.join(' | '));
      await p.close();
      const free = await page(hash, { signedIn: true });
      await free.p.waitForSelector('#filmFor:not([hidden])', { timeout: 8000 }).catch(() => {}); await free.p.waitForTimeout(600);
      const fb = await free.p.evaluate(() => document.getElementById('filmFor').textContent);
      ok('From a JEKray face on a free account: the line gives the way through a .coat file, and says the cloud is JEKrayPro’s', /Save as \.coat/.test(fb) && /A coating from a file/.test(fb) && /With JEKrayPro/.test(fb) && !/Save it to the cloud/.test(fb), fb);
      // Put it on the face: nobody answers, then a page that has the face takes it, on a free account
      const put = async answer => {
        await free.p.evaluate(ans => { window.__got = []; if (window.__ch) window.__ch.close(); const ch = window.__ch = new BroadcastChannel('jek-film'); ch.onmessage = e => { window.__got.push(e.data); if (ans !== null && e.data.coat) ch.postMessage({ put: e.data.put, ok: ans }); }; }, answer);
        await free.p.click('#filmPut'); await free.p.waitForTimeout(answer === null ? 2900 : 400);
        return free.p.evaluate(() => ({ got: window.__got, toast: document.getElementById('filmToast').textContent, bar: !document.getElementById('filmFor').hidden }));
      };
      const none = await put(null), yes = await put(true), no = await put(false);
      ok('Put it on the face, on a free account: the coating sent to its face by the pages’ channel, and the line kept to put it on again', yes.got.length === 1 && yes.got[0].face === 'fabc123' && yes.got[0].coat.format === 'jekfilm' && yes.got[0].coat.layers.length === 1 && /On Window, surface 1 in JEKray/.test(yes.toast) && yes.bar, JSON.stringify(yes));
      ok('With no bench open, or the face gone, it says so and gives the .coat file', /No bench with that face is open/.test(none.toast) && /Save as \.coat/.test(none.toast) && /no longer on the bench/.test(no.toast), JSON.stringify([none.toast, no.toast]));
      await free.p.close();
    }
    // the line for a face belongs to its design: through a second face, Undo, Redo, New, an example, a file and a reload; it says
    // what is on the face, another glass with both reflectances, and why a coating could not be put on
    {
      const at = (face, label, glass, d) => '#design=' + Buffer.from(JSON.stringify({ seed: { format: 'jekfilm', version: 1, name: label + ' coating', spec: { target: 'ar', sub: { glass, n: 1.5 }, design: 1064, lo: 904, hi: 1224 }, layers: [{ n: 1.38, d }] }, face, label, ws: null, folder: null }), 'utf8').toString('base64url');
      const { p, errs } = await page(at('fone', 'Lens, face 1', 'Fused silica', 150), { signedIn: true }), bad = [];
      await p.waitForSelector('#filmFor:not([hidden])', { timeout: 8000 }); await p.waitForTimeout(400);
      const listen = () => p.evaluate(() => { window.__got = []; window.__ans = true; const ch = window.__ch = new BroadcastChannel('jek-film'); ch.onmessage = e => { if (!e.data.coat) return; window.__got.push([e.data.face, (e.data.coat.layers[0] || {}).d]); if (window.__ans !== null) ch.postMessage({ put: e.data.put, ok: window.__ans }); }; });
      const st = () => p.evaluate(() => { const b = document.getElementById('filmFor'); return { bar: b.hidden ? '' : b.textContent, d: (window.JEKfilm.film().layers[0] || {}).d, face: (window.JEKfilm.forFace() || {}).face || '', toast: document.getElementById('filmToast').textContent, put: (document.getElementById('filmPut') || {}).textContent }; });
      const is = async (what, face, d) => { await p.waitForTimeout(120); const s = await st(); if (s.face !== face || (face ? !s.bar.includes(face === 'fone' ? 'Lens, face 1' : 'Prism, face 2') : s.bar) || (d && s.d !== d)) bad.push([what, s]); return s; };
      await listen(); await p.click('#filmPut'); let s = await is('put on', 'fone', 150); if (!/On the face: this coating as it is now, put on at \d\d:\d\d\./.test(s.bar) || s.put !== 'Put it on again') bad.push(['put on said', s]);
      // typed, and Put it on again pressed at once: the change goes too
      await p.locator('[aria-label="Layer 1 thickness (nm)"]').fill('160'); s = await st(); { const r = await p.locator('#filmPut').boundingBox(); await p.mouse.move(r.x + 9, r.y + 9); await p.mouse.down(); await p.waitForTimeout(60); await p.mouse.up(); } await p.waitForTimeout(200);
      if ((await p.evaluate(() => window.__got.slice(-1)[0].join())) !== 'fone,160') bad.push(['typed then put', await p.evaluate(() => window.__got)]);
      await p.locator('[aria-label="Layer 1 thickness (nm)"]').fill('170'); await p.keyboard.press('Enter'); s = await is('changed', 'fone', 170); if (!/On the face: this coating as it was at \d\d:\d\d\. It has changed here since\./.test(s.bar)) bad.push(['changed said', s]);
      // another face's design in its place, and the way back
      await p.evaluate(h => { location.hash = h; }, at('ftwo', 'Prism, face 2', 'N-SF11', 200)); s = await is('a second face', 'ftwo', 200); if (!/“Lens, face 1 coating” made way for Prism, face 2\. Undo brings it back/.test(s.toast) || /On the face:/.test(s.bar)) bad.push(['made way', s]);
      await p.click('#btnUndo'); await is('Undo', 'fone', 170); await p.click('#filmPut'); await p.waitForTimeout(150); await p.click('#btnRedo'); await is('Redo', 'ftwo', 200); await p.click('#filmPut'); await p.waitForTimeout(150);
      const sent = await p.evaluate(() => window.__got.map(x => x.join()).join(' ')); if (sent !== 'fone,150 fone,160 fone,170 ftwo,200') bad.push(['each to its own face', sent]);
      await p.click('#btnFile'); await p.click('#btnNew'); await is('New', ''); await p.click('#btnUndo'); await is('Undo of New', 'ftwo', 200);
      await p.evaluate(() => window.JEKfilm.example('vcoat-1064')); await is('an example', ''); await p.click('#btnUndo'); await is('Undo of an example', 'ftwo', 200);
      await p.setInputFiles('#fileFilm', { name: 'x.coat', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'jekfilm', version: 1, name: 'X', spec: {}, layers: [{ n: 1.38, d: 9 }] })) }); await is('a file', '', 9); await p.click('#btnUndo'); await is('Undo of a file', 'ftwo', 200);
      await p.reload(); await p.waitForSelector('#filmLayers'); s = await is('reloaded', 'ftwo', 200); if (!/On the face: this coating as it is now/.test(s.bar)) bad.push(['reloaded said', s]);
      await p.click('#btnFile'); await p.click('#btnNew'); await p.waitForTimeout(500); await p.reload(); await p.waitForSelector('#filmLayers'); await is('New, reloaded', '');
      // another glass: both reflectances, Fresnel's for the bare surfaces at 1064 nm (N-SF11 7.42%, fused silica 3.37%)
      await p.evaluate(h => { location.hash = h; }, at('ftwo', 'Prism, face 2', 'N-SF11', 200)); await is('again', 'ftwo', 200); await listen();
      if (/That face is/.test((await st()).bar)) bad.push(['the same glass']);
      await p.locator('[aria-label="Remove layer 1"]').click(); await p.selectOption('select[aria-label="The substrate"]', 'g:Fused silica'); await p.waitForTimeout(100); { const b = await p.evaluate(() => document.getElementById('filmOtherGlass').textContent), m = /^That face is N-SF11, where this coating reflects ([\d.]+)% at 1064 nm; on Fused silica, as designed here, ([\d.]+)%\. $/.exec(b); if (!m || Math.abs(m[1] - 7.49) > 0.1 || Math.abs(m[2] - 3.37) > 0.02) bad.push(['another glass', b]); }
      // refused: a sign at once, and which it is: the tab closed, the bench opened again since, or not known
      const refuse = async (opener, words) => { await p.evaluate(o => { window.__ans = null; Object.defineProperty(window, 'opener', { value: o && { closed: o.closed, location: { pathname: '/jek/tools/jekray.html' }, performance: { timeOrigin: Date.now() + o.later } }, configurable: true }); }, opener); await p.click('#filmPut'); await p.waitForTimeout(150); const a = await p.evaluate(() => [document.getElementById('filmPut').textContent, document.getElementById('filmPut').disabled]); await p.waitForTimeout(2700); const b = await st(); if (!/^Asking JEKray…/.test(a[0]) || !a[1] || !words.test(b.bar) || !words.test(b.toast) || !/choose A coating from a file/.test(b.bar)) bad.push(['refused', opener, a, b]); };
      await refuse({ closed: true, later: 0 }, /its tab has been closed/); await refuse({ closed: false, later: 5000 }, /JEKray has been loaded again since, and the bench open in it does not have that face/); await refuse({ closed: false, later: -1e7 }, /No bench with that face is open in JEKray\./); await refuse(null, /No bench with that face is open in JEKray\./);
      await p.evaluate(() => { window.__ans = true; }); await p.click('#filmPut'); await p.waitForTimeout(200); s = await st(); if (/loaded again|No bench with that face/.test(s.bar)) bad.push(['the refusal stays', s]);
      // JEKray says the coating is off its face (an Undo there), then back on
      const jek = on => p.evaluate(on => window.__ch.postMessage({ face: 'ftwo', on }), on).then(() => p.waitForTimeout(150)).then(st);
      s = await jek(false); if (!/No longer on the face: it was put on at \d\d:\d\d, and JEKray has taken it off or changed it since\./.test(s.bar) || /On the face:/.test(s.bar)) bad.push(['taken off in JEKray', s]);
      s = await jek(true); if (!/On the face: this coating as it is now/.test(s.bar)) bad.push(['back on it', s]);
      ok('The line for a face goes with its design through another face, Undo, Redo, New, an example, a file and a reload, so no design is put on another’s face; it says what is on the face, another glass with both reflectances, and why one could not be put on', !bad.length && !errs.length, JSON.stringify([bad, errs])); await p.close();
    }
    // files and the cloud, in words: badges as the gates are, a file by its own name and date, one cut short, λ₀ off the band
    {
      const { p, errs } = await page('', { signedIn: true, pro: false }), bad = []; await p.waitForTimeout(400);
      const said = () => p.evaluate(() => document.getElementById('filmToast').textContent), put = async (name, text) => { await p.setInputFiles('#fileFilm', { name, mimeType: 'application/json', buffer: Buffer.from(text) }); await p.waitForTimeout(120); return said(); };
      const marks = await p.evaluate(() => Object.fromEntries(['btnExportData', 'btnExportCsv', 'btnSaveFile', 'btnCloudSave', 'btnShareMenu', 'filmOptimise'].map(id => { const c = document.getElementById(id).classList; return [id, c.contains('rt-proneed') ? 'pro' : c.contains('rt-acctneed') ? 'free' : '']; })));
      if (JSON.stringify(marks) !== JSON.stringify({ btnExportData: 'pro', btnExportCsv: '', btnSaveFile: '', btnCloudSave: 'pro', btnShareMenu: '', filmOptimise: 'pro' })) bad.push(marks);
      const whole = JSON.stringify(COATING, null, 2); let t = await put('X (1).coat', whole); if (!/^Opened X \(1\)\.coat, last saved today \d\d:\d\d$/.test(t)) bad.push(t);
      t = await put('X.coat', whole.slice(0, whole.length - 40)); if (!/^X\.coat is a coating file that has been cut short or damaged/.test(t)) bad.push(t); t = await put('notes.coat', 'hello'); if (!/^Could not read notes\.coat: it is not a coating file/.test(t)) bad.push(t);
      if (!/\.coat or \.jekfilm/.test(await p.evaluate(() => document.getElementById('btnOpen').textContent))) bad.push('Open');
      await p.keyboard.press('Control+s'); await p.waitForTimeout(100); t = await said(); if (!/^Downloaded to this computer as “.*\.coat”\. If there is one of that name already, your browser adds a number$/.test(t)) bad.push(t);
      const off = d => p.evaluate(d => { window.JEKfilm.load({ format: 'jekfilm', version: 1, name: 'O', spec: { lo: 450, hi: 650, design: d }, layers: [] }); return (document.getElementById('filmOffBand') || {}).textContent || ''; }, d); if (await off(1064) !== 'λ₀, 1064 nm, is outside the band.' || await off(650)) bad.push('λ₀');
      ok('Files in words: the badges as the gates are, a file opened by its own name and time, one cut short told from another kind, a download that does not promise its name, λ₀ outside the band', !bad.length && !errs.length, JSON.stringify([bad, errs])); await p.close();
    }
    // a link that is dead: said until put away, over one's own last coating, named
    {
      const { p, errs } = await page('#s=ABCDEFGHJZ', { signedIn: false }); await p.waitForSelector('#stay-link', { timeout: 6000 }).catch(() => {}); await p.waitForTimeout(6000);
      const t = await p.evaluate(() => (document.querySelector('#stay-link p') || {}).textContent || ''); await p.evaluate(() => { location.hash = 'p=fnonsense'; }); await p.waitForTimeout(300); const t2 = await p.evaluate(() => (document.querySelector('#stay-link p') || {}).textContent || '');
      ok('A dead link’s message stays, and says that what is there is one’s own', /^That link could not be opened: .*\. What is here is yours, “Untitled coating”, and not the coating that was shared\.$/.test(t) && /could not be opened: the link is damaged/.test(t2) && !errs.length, JSON.stringify([t, t2, errs])); await p.close();
    }
    // the cloud: an earlier version opened is cut off from it, said, with the way back; a version kept is told from a save; a newer one taken up says that Undo starts again
    {
      const { p, errs, api } = await page('#cloud=c1', { signedIn: true, pro: true }), bad = [], said = () => p.evaluate(() => document.getElementById('filmToast').textContent); await p.waitForFunction(() => window.JEKfilm.link(), null, { timeout: 8000 });
      await p.click('#filmAddLayer'); await p.keyboard.press('Control+s'); await p.waitForTimeout(500); if (!/^Saved to the cloud, and kept as version 4 in its history$/.test(await said())) bad.push(await said());
      await p.click('#filmAddLayer'); await p.waitForTimeout(500); await p.click('#btnFile'); await p.click('#btnSnaps'); await p.waitForTimeout(150);
      const rows = await p.evaluate(() => [...document.querySelectorAll('#snapsList .how')].map(x => x.textContent)); if (!rows.length || !rows.every(r => /^As it is on the screen now$|^Anti-reflection, [\d.]+–[\d.]+ nm, \d+ nm thick, merit \S+$/.test(r))) bad.push(rows);
      await p.locator('#snapsList button').first().click(); await p.waitForTimeout(200); const cut = await p.evaluate(() => [(document.querySelector('#stay-cut p') || {}).textContent || '', window.JEKfilm.link()]);
      if (!/^This is the version from .*, in this browser only: changes to it do not reach the cloud\. “V-coat 1064” is in the cloud as you left it\.$/.test(cut[0]) || cut[1]) bad.push(cut);
      await p.locator('#stay-cut button', { hasText: 'Open the one in the cloud' }).click(); await p.waitForTimeout(700); if (!await p.evaluate(() => window.JEKfilm.link() && window.JEKfilm.link().id === 'c1' && !document.getElementById('stay-cut'))) bad.push('the way back');
      // saved elsewhere, nothing changed here: taken up, its Undo said to start again
      await p.waitForTimeout(600); await p.click('#filmAddLayer'); await p.keyboard.press('Control+s'); await p.waitForTimeout(600); const b1 = api.benches.c1; b1.version += 1; b1.content = JSON.stringify(Object.assign(JSON.parse(b1.content), { layers: [{ n: 1.38, d: 222 }] }));
      await p.evaluate(() => { const c = new BroadcastChannel('jek-cloud'); c.postMessage({ page: 'x', id: 'c1', version: 99 }); }); await p.waitForFunction(() => window.JEKfilm.film().layers[0].d === 222, null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(150); if (!/^Opened the newer version of .*\. Undo starts again from here$/.test(await said())) bad.push(await said());
      ok('The cloud in words: a version kept is told from a save, earlier versions from each other, one opened says that it is cut off and has the way back, and a newer one taken up that Undo starts again', !bad.length && !errs.length, JSON.stringify([bad, errs])); await p.close();
    }
    // a short link opened signed out: the coating, a copy linked to nothing
    {
      const hash = await (async () => { const p0 = await b.newPage(); await p0.goto(base + '/jek/tools/jekfilm.html?test'); await p0.waitForSelector('#filmLayers'); const hh = await p0.evaluate(async c => { window.JEKfilm.load(c); return window.JEKfilm.shareHash(); }, COATING); await p0.close(); return hh; })();
      const { p, errs } = await page('#s=ABCDEFGHJK', { signedIn: false, links: { ABCDEFGHJK: hash } });
      await p.waitForFunction(() => window.JEKfilm.film().name === 'V-coat 1064', null, { timeout: 8000 }).catch(() => {});
      const o = await p.evaluate(() => ({ name: window.JEKfilm.film().name, layers: window.JEKfilm.film().layers.length, link: window.JEKfilm.link(), hash: location.hash }));
      ok('#s=<id>, signed out: the shared coating opens here, linked to nothing', o.name === 'V-coat 1064' && o.layers === 2 && !o.link && !o.hash, JSON.stringify(o));
      ok('A shared link: no page errors', !errs.length, errs.join(' | '));
      await p.close();
    }
    await checkFolderWindow(b, base, { ...FW_APPS.jekfilm, ok });
  } finally { await b.close(); }
  return out;
}
