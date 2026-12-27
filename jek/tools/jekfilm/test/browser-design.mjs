/* The Design tab worked by hand in a browser (Playwright): the stack edited as a stack, λ₀ moved, presets, materials
   chosen, the search from several starts, limits, and the plots, in windows down to 1024 × 700. As test/browser.mjs:
   checkDesign(pw, base, shots) returns [{ name, ok, why }]. */
import { route } from './fake-api.mjs';

export async function checkDesign(pw, base, shots) {
  const out = [], ok = (name, pass, why) => out.push({ name, ok: !!pass, why: pass ? '' : JSON.stringify(why) });
  const b = await pw.chromium.launch();
  const page = async (size = [1366, 768], opts, url = opts ? '' : '?test') => {
    const c = await b.newContext({ viewport: { width: size[0], height: size[1] } }), p = await c.newPage(), errs = [];
    p.on('pageerror', e => errs.push(e.message));
    if (opts) await route(p, opts);
    await p.goto(base + '/jek/tools/jekfilm.html' + url); await p.waitForSelector('#filmLayers');
    return { p, errs, done: async name => { ok(name + ': no page errors', !errs.length, errs); await c.close(); } };
  };
  const load = (p, d) => p.evaluate(d => { window.JEKfilm.load({ format: 'jekfilm', version: 1, name: 'T', ...d }); window.JEKfilm.tab('design'); }, d);
  const stack = p => p.evaluate(() => window.JEKfilm.film().layers.map(L => (L.metal || L.n) + ':' + +L.d.toFixed(2)).join());
  const shot = async (p, name) => { if (shots) await p.screenshot({ path: shots + '/' + name + '.png' }); };
  try {
    // ---------- layers: chosen by their numbers, moved, repeated, others put beside them, each one step of Undo
    {
      const { p, done } = await page([1366, 1100]), was = '2.1:65,1.46:94,1.38:50', num = k => p.locator('#filmLayers [data-row="' + k + '"]'), btn = t => p.locator('#filmPick button', { hasText: t });
      await load(p, { spec: { target: 'hr' }, layers: [{ n: 2.1, d: 65 }, { n: 1.46, d: 94 }, { n: 1.38, d: 50 }] });
      const got = [], step = async (what, want, act) => { await act(); await p.waitForTimeout(40); const now = await stack(p); await p.evaluate(() => window.JEKfilm.undo()); const back = await stack(p); if (now !== want || back !== was) got.push([what, now, back]); };
      await step('move down', '1.46:94,2.1:65,1.38:50', async () => { await num(0).click(); await btn('Move down').click(); });
      await step('a pair moved down', '1.38:50,2.1:65,1.46:94', async () => { await num(0).click(); await num(1).click({ modifiers: ['Shift'] }); await btn('Move down').click(); });
      await step('a pair six times', '2.1:65,1.46:94,'.repeat(6) + '1.38:50', async () => { await num(0).click(); await num(1).click({ modifiers: ['Shift'] }); await p.getByLabel('Times in all').fill('6'); await btn('Repeat').click(); });
      await step('insert below 1', '2.1:65,1.38:99.64,1.46:94,1.38:50', async () => { await num(0).click(); await btn('Insert below').click(); });
      await step('insert above 1', '1.46:94.18,' + was, async () => { await num(0).click(); await btn('Insert above').click(); });
      await step('insert below the last', was + ',2.1:65.48', async () => { await num(2).click(); await btn('Insert below').click(); });
      await step('Alt+↓', '1.46:94,2.1:65,1.38:50', async () => { await num(0).focus(); await p.keyboard.press('Alt+ArrowDown'); });
      await num(0).focus(); await p.keyboard.press('Alt+ArrowDown'); await p.keyboard.press('Alt+ArrowDown'); const twice = await stack(p); await p.keyboard.press('Control+z'); await p.keyboard.press('Control+z');
      ok('Layers moved, repeated and put in by the line above the table and by Alt+arrows (the keyboard going with them), each one step of Undo', !got.length && twice === '1.46:94,1.38:50,2.1:65' && await stack(p) === was, [got, twice]);
      await load(p, { layers: [{ n: 2.1, d: 65 }, { n: 1.46, d: 94 }, { n: 1.38, d: 50 }] });
      await num(0).scrollIntoViewIfNeeded(); { const a = await num(0).boundingBox(), z = await num(2).boundingBox(); await p.mouse.move(a.x + 9, a.y + 9); await p.mouse.down(); await p.mouse.move(a.x + 12, a.y + 25, { steps: 4 }); await p.mouse.move(z.x + 60, z.y + z.height - 2, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(80); }
      const dragged = await stack(p); await p.click('#btnUndo'); ok('A layer dragged by its number to the end, one step of Undo', dragged === '1.46:94,1.38:50,2.1:65' && await stack(p) === was, [dragged, await stack(p)]);
      // the keyboard alone: down the numbers, two taken with Shift, Delete; Escape lets go
      await num(0).focus(); await p.keyboard.press('Shift+ArrowDown'); const two = await p.textContent('#filmPick b'); await p.keyboard.press('Escape'); const none = await p.locator('#filmPick b').count(); await num(0).focus(); await p.keyboard.press('Shift+ArrowDown'); await p.keyboard.press('Delete'); await p.waitForTimeout(40);
      ok('Shift+arrows take layers in, Escape lets them go, Delete takes them out', two === 'Layers 1–2' && none === 0 && await stack(p) === '1.38:50', [two, none, await stack(p)]);
      // quarter waves typed; a quarter wave of another material still one, and one that is not keeps its nm
      await load(p, { spec: { design: 1064 }, layers: [{ n: 2.1, d: 126.667 }, { n: 1.46, d: 94 }] });
      await p.getByLabel('Layer 2 quarter waves').fill('0.5'); await p.keyboard.press('Enter'); const half = await stack(p);
      await p.getByLabel('Layer 1 material').selectOption('1.38'); await p.getByLabel('Layer 2 material').selectOption('2.3');
      ok('A thickness typed in quarter waves at λ₀; a quarter wave stays one in another material, any other keeps its nm', half === '2.1:126.67,1.46:91.1' && await stack(p) === '1.38:192.75,2.3:91.1', [half, await stack(p)]);
      // more than a file keeps is refused, not cut short
      await load(p, { layers: Array.from({ length: 150 }, (_, i) => ({ n: i % 2 ? 1.46 : 2.1, d: 50 })) }); await num(0).click(); await num(99).click({ modifiers: ['Shift'] }); await btn('Repeat').click();
      ok('A repeat past 200 layers is refused and said', await p.evaluate(() => window.JEKfilm.film().layers.length === 150 && /1\d\d layers, and|a coating holds 200/.test(document.getElementById('filmToast').textContent)));
      await done('Layers by hand');
    }
    // ---------- λ₀ moved: said once, with the way to rescale; gone when used, undone, put away or no longer so
    {
      const { p, done } = await page(), box = p.getByLabel('Design wavelength (nm)'), note = () => p.evaluate(() => (document.getElementById('filmMadeFor') || { textContent: '' }).textContent), to = async v => { await box.fill(v); await p.keyboard.press('Enter'); await p.waitForTimeout(40); }, got = [];
      const is = async (what, want) => { const n = await note(); if (want === null ? n !== '' : !n.startsWith('The layers were made for λ₀ = ' + want + ' nm.')) got.push([what, n]); };
      await load(p, { spec: { design: 550 }, layers: [{ n: 2.1, d: 65.476 }, { n: 1, d: 100, metal: 'Al' }] });
      await is('opened', null); await to('1064'); await is('moved', '550'); await to('1000'); await is('moved again', '550'); await to('550'); await is('moved back', null);
      await to('1064'); await p.click('#btnUndo'); await is('undone', null); await p.click('#btnRedo'); await is('done again', '550');
      await p.locator('#filmMadeFor button').first().click(); await is('used', null); const scaled = await stack(p); await p.click('#btnUndo'); await is('its use undone', '550'); if (await stack(p) !== '2.1:65.48,Al:100') got.push(await stack(p));
      await p.getByRole('button', { name: 'Leave them' }).click(); await is('put away', null); await p.click('.film-qsw [data-q="T"]'); await p.click('.film-qsw [data-q="R"]'); await is('put away, drawn again', null);
      await to('800'); await is('moved again after it was put away', '550'); await p.getByRole('button', { name: 'Leave them' }).click();
      // (nor is a λ₀ they were never made for claimed of them after a reload, or from the file: FB-117)
      const file = await p.evaluate(() => JSON.stringify(window.JEKfilm.film())); await p.evaluate(t => window.JEKfilm.load(JSON.parse(t)), file); await is('opened again', null); await to('900'); await is('moved, opened again', '550'); await to('800'); await p.getByLabel('Layer 1 thickness (nm)').fill('70'); await p.keyboard.press('Enter'); await is('a layer changed', null);
      await load(p, { layers: [] }); await to('900'); await is('no layers', null); await load(p, { layers: [{ n: 1, d: 100, metal: 'Al' }] }); await to('900'); await is('a metal alone', null);
      ok('λ₀ moved: what the layers were made for is said with the way to rescale them, and goes when used, undone, put away or no longer so', !got.length && scaled === '2.1:126.67,Al:100', [got, scaled]);
      await load(p, { spec: { design: 550 }, layers: [{ n: 2.1, d: 65.476 }] }); await to('1064'); await shot(p, 'made-for');
      await done('λ₀ moved');
    }
    // ---------- presets: each sets what it is for; the V-coat is nothing at λ₀ on this glass, or says that it cannot be
    {
      const { p, done } = await page(), got = [], pick = v => p.selectOption('select[aria-label="A preset stack"]', v), st = () => p.evaluate(() => ({ t: window.JEKfilm.film().spec.target, note: (document.getElementById('filmPresetNote') || {}).textContent, R: document.querySelector('#filmAngleFigures tbody tr:last-child td:last-child').textContent, d: window.JEKfilm.film().layers.map(L => L.metal || L.mat || L.n).join() }));
      await load(p, { spec: { target: 'ar', lo: 1000, hi: 1100, design: 1064, sub: { glass: 'Fused silica' } }, make: { limits: { max: 0.4 } }, layers: [{ n: 1.38, d: 100 }] });
      await pick('hr'); let s = await st(); if (s.t !== 'hr') got.push(['hr', s]); await p.click('#btnUndo'); s = await st(); if (s.t !== 'ar' || s.d !== '1.38' || await p.evaluate(() => window.JEKfilm.film().make.limits.max) !== 0.4) got.push(['undone in one step, its limits back', s]);
      await pick('agp'); s = await st(); if (s.t !== 'hr') got.push(['silver', s]);
      await pick('vcoat'); s = await st(); if (s.t !== 'ar' || !/^0\.000$|10⁻/.test(s.R) || s.note !== 'This preset sets the target to Anti-reflection. It was High reflector.' || s.d !== 'SiO2,Ta2O5') got.push(['V-coat', s]);
      await p.evaluate(() => { const f = window.JEKfilm.film(); window.JEKfilm.load({ ...f, spec: { ...f.spec, angles: 'band', theta0: 45, theta: 45 } }); }); await pick('vcoat'); s = await st(); const least = /at 1064 nm and 45°, mean of s and p, the least they reach is ([\d.]+)%\.$/.exec(s.note || '');
      if (!least || Math.abs(+least[1] - +s.R) > 0.0011) got.push(['cannot be', s]); await shot(p, 'vcoat-cannot'); await p.click('#filmAddLayer'); s = await st(); if (s.note) got.push(['its note stayed', s]);
      ok('A preset sets its target, in one step of Undo; the V-coat is nothing at λ₀, or says the least that two layers reach', !got.length, got); await done('Presets');
    }
    // ---------- Choose materials asks first; what is ticked is remembered; nothing ticked, nothing to choose from
    {
      const { p, done } = await page(), got = [], ticks = () => p.$$eval('#filmMats input', b => b.filter(x => x.checked).map(x => x.value).join()), idle = () => p.waitForFunction(() => !window.JEKfilm.working(), null, { timeout: 30000 });
      await load(p, { spec: { lo: 450, hi: 650 }, layers: [{ n: 1.52, d: 94 }, { n: 1.52, d: 65 }] }); const was = await stack(p);
      await p.click('#filmMaterials'); const first = await ticks(); if (first !== '1.38,1.46,1.63,2.05,2.10,2.30') got.push(['ticked at first', first]); await shot(p, 'materials');
      if (await stack(p) !== was || await p.evaluate(() => window.JEKfilm.working())) got.push('it did not wait'); await p.getByRole('button', { name: 'Cancel' }).click(); if (await stack(p) !== was) got.push('cancelled, and changed');
      await p.click('#filmMaterials'); for (const v of ['1.38', '1.63', '2.05', '2.10', '2.30']) await p.click('#filmMats input[value="' + v + '"]'); await p.click('#filmMats input[value="1.46"]'); const off = await p.isDisabled('#filmMatsGo');
      await p.click('#filmMats input[value="1.46"]'); await p.click('#filmMatsGo'); await idle(); const ns = await p.evaluate(() => window.JEKfilm.film().layers.map(L => L.n)); if (!off || !ns.includes(1.46) || ns.some(n => ![1.46, 1.52].includes(n))) got.push(['only SiO2', off, ns]);
      await p.reload(); await p.waitForSelector('#filmLayers'); await load(p, { layers: [{ n: 1.52, d: 94 }] }); await p.click('#filmMaterials'); if (await ticks() !== '1.46') got.push(['remembered', await ticks()]); await p.getByRole('button', { name: 'Cancel' }).click();
      // a coating of published films: those measured over its band, all ticked, and a table of one's own in it; what is not ticked is not used
      await load(p, { spec: { lo: 450, hi: 650 }, layers: [{ n: 1, d: 90, mat: 'MgF2' }, { n: 1, d: 60, mat: { name: 'Run 7', nm: [400, 700], n: [2.2, 2], k: [0, 0] } }, { n: 1, d: 40, mat: 'SiO2' }] }); await p.click('#filmMaterials'); const films = await ticks(), words = await p.textContent('.film-matlist');
      if (films !== 'MgF2,SiO2,Al2O3,HfO2,Ta2O5,TiO2,Nb2O5,own:Run 7' || !/Run 7, my own \(2\.10 at λ₀\)/.test(words) || /ZrO2/.test(words)) got.push(['films', films, words]); await shot(p, 'materials-films');
      for (const v of ['MgF2', 'Al2O3', 'HfO2', 'TiO2', 'Nb2O5', 'own:Run 7']) await p.click('#filmMats input[value="' + v + '"]'); await p.click('#filmMatsGo'); await idle(); const used = await p.evaluate(() => window.JEKfilm.film().layers.map(L => L.mat.name || L.mat)); await load(p, { layers: [{ n: 1.52, d: 90 }] }); await p.click('#filmMaterials'); if (await ticks() !== '1.46') got.push(['the fixed ones’ ticks kept', await ticks()]); await p.getByRole('button', { name: 'Cancel' }).click(); if (!used.includes('Ta2O5') || used.some(m => ['Al2O3', 'HfO2', 'TiO2', 'Nb2O5'].includes(m))) got.push(['of films', used]);
      // the edits on films: a quarter wave typed, another film, λ₀ moved and rescaled, a pair repeated and one put in, each still films and still quarter waves
      await load(p, { spec: { lo: 450, hi: 650, design: 550 }, layers: [{ n: 1, d: 90, mat: 'Ta2O5' }, { n: 1, d: 60, mat: 'SiO2' }] }); for (const k of [1, 2]) { await p.getByLabel('Layer ' + k + ' quarter waves').fill('1'); await p.keyboard.press('Enter'); }
      await p.getByLabel('Layer 1 material').selectOption('mat:TiO2'); await p.getByLabel('Design wavelength (nm)').fill('1064'); await p.keyboard.press('Enter'); await p.locator('#filmMadeFor button').first().click();
      await p.click('#filmLayers [data-row="0"]'); await p.click('#filmLayers [data-row="1"]', { modifiers: ['Shift'] }); await p.getByLabel('Times in all').fill('3'); await p.locator('#filmPick button', { hasText: 'Repeat' }).click(); await p.locator('#filmPick button', { hasText: 'Insert below' }).click();
      const q = await p.evaluate(() => [window.JEKfilm.film().layers.map(L => L.mat).join(), [...document.querySelectorAll('#filmLayers input[aria-label$="quarter waves"]')].map(i => i.value).join(), window.JEKfilm.film().layers[1].n]); if (q[0] !== 'TiO2,SiO2,Ta2O5,TiO2,SiO2,TiO2,SiO2' || q[1] !== Array(7).fill('1.000').join() || Math.abs(q[2] - 1.4626) > 1e-4) got.push(q);
      ok('Choose materials asks which it may use, uses those alone and remembers them in this browser', !got.length, got); await done('Choose materials');
    }
    // ---------- the search from several starts, and Choose materials: a plan's, before anything is asked or done
    {
      const { p, done } = await page(undefined, { signedIn: true, pro: false }); await p.waitForSelector('#btnAcct.in', { timeout: 5000 }).catch(() => {}); const got = [], was = await stack(p);
      for (const id of ['filmStarts', 'filmMaterials']) { await p.click('#' + id); await p.waitForTimeout(150); const r = await p.evaluate(id => ({ asked: !!document.querySelector('#filmMats[open]'), prompt: !!document.querySelector('dialog[open]'), pro: document.getElementById(id).classList.contains('rt-proneed'), on: window.JEKfilm.working() }), id); if (r.asked || !r.prompt || !r.pro || r.on || await stack(p) !== was) got.push([id, r]); await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); }
      ok('A free account: Search from several starts and Choose materials, marked Pro, offer the plans and do nothing', !got.length, got); await done('Gates');
    }
    // ---------- limits: the reflectance needed given on the Design tab is Make it's limit; each may have its own wavelengths, be left out or asked for
    {
      const { p, done } = await page(), got = [], put = async (label, v) => { await p.getByLabel(label, { exact: true }).fill(v); await p.keyboard.press('Enter'); await p.waitForTimeout(40); }, make = () => p.evaluate(() => { const { limits, bands, use } = window.JEKfilm.film().make; return JSON.stringify([limits, bands, use]); });
      const rows = () => p.$$eval('#filmLimits tbody tr:not(.film-suggesthead)', r => r.filter(x => x.querySelector('th')).map(x => x.children[0].textContent + '|' + [...x.children[1].querySelectorAll('input')].map(i => i.value).join('-') + '|' + (x.closest('.film-suggest') ? 'suggested' : 'given') + '|' + x.children[4].textContent)), is = (what, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) got.push([what, a, b]); };
      await load(p, { spec: { target: 'hr', lo: 1040, hi: 1090, design: 1064 }, layers: Array.from({ length: 13 }, (_, i) => ({ n: i % 2 ? 1.46 : 2.1, d: 266 / (i % 2 ? 1.46 : 2.1) })) });
      await put('R min needed (%)', '99.5'); is('given', await make(), '[{"min":99.5},null,null]'); const foot = await p.textContent('#filmVerdict'); if (!/^Not met: R min ≥ 99\.5% over 1040–1090 nm\. The design gives 9\d\.\d+%, at \d+(\.\d)? nm\.$/.test(foot)) got.push(foot); await shot(p, 'design-need');
      await p.click('#tabMake'); is('in Make it', await rows(), ['R min|1040-1090|given|not met', 'R mean|1040-1090|suggested|']); if (await p.locator('#filmNoneOrdered').count()) got.push('one is given');
      await put('R min from (nm)', '1060'); await put('R min to (nm)', '1068'); is('its own wavelengths', await make(), '[{"min":99.5},{"min":[1060,1068]},null]'); await put('R min from (nm)', '1070'); is('from past to', (await rows())[0].split('|')[1], '1070-1078'); if (!/R min, to is now 1078 nm too/.test(await p.textContent('#filmToast'))) got.push(await p.textContent('#filmToast')); await p.click('#btnUndo');
      await p.getByLabel('Use R mean').click(); is('taken', (await rows()).map(r => r.split('|')[2]), ['given', 'given']); await p.getByLabel('Leave out R mean').click(); is('left out', (await rows()).map(r => r.split('|')[2]), ['given', 'suggested']); await p.selectOption('select[aria-label="Add a limit"]', 'lam'); is('added', (await rows())[1].split('|'), ['R at λ₀', '', 'given', 'met']);
      // the tolerance run follows: a limit's value counted again at once, its wavelengths only by another run, which is said
      const pass = await p.evaluate(async () => { await window.JEKfilm.tolerance(); return window.JEKfilm.yield().rows.map(r => r.key).join(); }); is('the yield’s', pass, 'min,lam'); await put('R min limit (%)', '90'); is('counted again', await p.evaluate(() => window.JEKfilm.yield().rows[0].pass), 200);
      await put('R min to (nm)', '1080'); await p.click('#tabTolerance'); if (!(await p.evaluate(() => window.JEKfilm.yield() === null && /Run again for the yield/.test(document.getElementById('filmTolBands').textContent)))) got.push('stale run'); await p.click('#tabMake');
      // another target has its own; the first gets all of its own back; the button puts everything back
      const mine = await make(); await p.getByLabel('What the coating is for').selectOption('ar'); is('another target', await make(), '[{},null,null]'); await p.getByLabel('What the coating is for').selectOption('hr'); is('back', await make(), mine);
      await put('R min to (nm)', ''); is('emptied: the band’s', (await rows())[0].split('|')[1], '1040-1090'); await p.getByLabel('Leave out R min').click(); await p.getByLabel('Leave out R at λ₀').click(); is('none given', [await make(), (await rows()).map(r => r.split('|')[2])], ['[{},null,null]', ['suggested', 'suggested']]);
      if (await p.textContent('#filmNoneOrdered') !== 'No limits are given, so the specification will order none.' || await p.textContent('#filmNoLimits') !== 'No limits are given.' || !/no limits ordered/.test(await p.textContent('#filmDrawingNote'))) got.push('said'); await p.getByRole('button', { name: 'Use these limits' }).click(); is('all taken', (await rows()).map(r => r.split('|').slice(2).join()), ['given,met', 'given,met']); if (await p.locator('#filmSuggested, #filmNoneOrdered').count()) got.push('still offered');
      ok('Limits: the R needed on the Design tab, their own wavelengths, left out, asked for, by target, in the yield', !got.length, got); await done('Limits');
    }
    // ---------- every limit given has its verdict on Design, T's too, those missed first, and its line in the view of what it is on (FB-125)
    {
      const { p, done } = await page(), got = [], said = () => p.$$eval('#filmVerdict p', q => q.map(x => x.textContent)), keys = () => p.$$eval('svg.film-plot[aria-label$="against wavelength"] ~ .film-key span', q => q.map(x => x.textContent));
      const lp = { spec: { target: 'edge', edge: 600, passBelow: false, lo: 450, hi: 750, design: 500, sub: { n: 1.52 } }, layers: Array.from({ length: 13 }, (_, i) => ({ n: i % 2 ? 2.1 : 1.46, d: (i % 12 ? 1 : 0.5) * 517 / 4 / (i % 2 ? 2.1 : 1.46) })) };
      await load(p, { ...lp, make: { limits: { refl: 40, tpass: 99.9 }, bands: { refl: [480, 540], tpass: [650, 740] } } }); const v = await said();
      if (!(v.length === 2 && /^Not met: T min, passed side ≥ 99\.9% over 650–740 nm\. The design gives [\d.]+%, at [\d.]+ nm\.$/.test(v[0]) && /^Met: R min, reflected side ≥ 40% over 480–540 nm\./.test(v[1]))) got.push(v);
      const inR = await keys(); await p.click('.film-qsw [data-q="T"]'); const inT = await keys(); if (inR.some(t => /^T min/.test(t)) || !inT.includes('T min, passed side ≥ 99.9%, 650–740 nm') || inT.includes('target')) got.push([inR, inT]); await shot(p, 'verdict-T'); await p.click('.film-qsw [data-q="R"]');
      await load(p, { spec: { target: 'split', R: 40, lo: 500, hi: 600, theta: 45, angles: 'band', theta0: 45 }, layers: [{ n: 2.35, d: 60 }], make: { limits: { min: 20, max: 30 } } }); const s = await said(); if (s.length !== 2 || !/^(Not met|Met): R (min|max) [≥≤] \d+% over 500–600 nm\./.test(s[0]) || !/^Not met/.test(s[0])) got.push(s);
      // one angle: such a band is shown as that, and it is chosen as that
      const how = () => p.locator('[aria-label="How the angles are judged"]').inputValue(), A = () => p.evaluate(() => { const s = window.JEKfilm.film().spec; return [s.angles, s.theta0, s.theta].join(); }); if (await how() !== 'one' || await p.getByLabel('Angle of incidence (degrees)', { exact: true }).inputValue() !== '45') got.push(['one', await how()]);
      await p.getByLabel('Angle of incidence (degrees)', { exact: true }).fill('30'); await p.keyboard.press('Enter'); if (await A() !== 'band,30,30') got.push(await A()); await p.getByLabel('How the angles are judged').selectOption('band'); if (await A() !== 'band,25,35') got.push(await A()); await p.getByLabel('How the angles are judged').selectOption('upto'); await p.getByLabel('How the angles are judged').selectOption('one'); if (await A() !== 'band,35,35') got.push(await A());
      ok('Every limit given has a verdict, T and a splitter’s too, misses first, drawn in the view of its quantity; one angle can be chosen', !got.length, got); await done('Verdicts');
    }
    // ---------- said where it is done: a preset's target, a layer too thin, a yield no coater can help, what Undo put back on another tab (FB-127, FB-128)
    {
      const { p, done } = await page([1280, 720]), got = [], text = s => p.evaluate(s => (document.querySelector(s) || { textContent: '' }).textContent, s), toastNow = () => text('#filmToast'), put = async (l, v) => { await p.getByLabel(l, { exact: true }).fill(v); await p.keyboard.press('Enter'); await p.waitForTimeout(40); };
      await load(p, { layers: [{ n: 1.38, d: 99 }] }); await p.getByLabel('A preset stack').selectOption('hr'); if (await text('#filmPresetNote') !== 'This preset sets the target to High reflector. It was Anti-reflection.') got.push(await text('#filmPresetNote')); 
      await put('Layer 2 thickness (nm)', '0.93'); if (await p.$$eval('#filmLayers tbody tr', q => q.map((r, i) => (r.querySelector('.film-thin') ? i + 1 : 0)).filter(Boolean).join()) !== '2') got.push('thin');
      // (a splitter-free AR that misses its own limit; the most runs there can be, and fewer)
      await load(p, { spec: { target: 'ar' }, layers: [{ n: 1.38, d: 99 }], make: { limits: { max: 1, tmean: 50 } }, tol: { runs: 2000 } }); await p.click('#tabTolerance'); await p.evaluate(() => window.JEKfilm.tolerance()); if (/More runs/.test(await text('#filmYieldKnown')) || await text('#filmYieldDesign') !== 'The design itself, with no error in it, misses R max.') got.push([await text('#filmYieldKnown'), await text('#filmYieldDesign')]);
      if (!/A run stands for one coating run/.test(await text('.rt-lmain > section'))) got.push('a run'); await put('Runs', '100'); await p.evaluate(() => window.JEKfilm.tolerance()); if (!/More runs/.test(await text('#filmYieldKnown'))) got.push('more runs');
      await p.click('#tabDesign'); await p.click('#filmAddLayer'); await put('Layer 1 thickness (nm)', '120'); await p.click('#tabTolerance'); const say = [];
      for (const b of ['#btnUndo', '#btnUndo', '#btnRedo']) { await p.click(b); say.push(await toastNow()); } if (say.join('|') !== 'Undone: the thickness of layer 1|Undone: 1 layer now, not 2|Redone: 2 layers now, not 1') got.push(say);
      await p.evaluate(() => document.getElementById('filmToast').classList.remove('show')); await p.click('#tabDesign'); await p.click('#btnUndo'); if (await p.locator('#filmToast.show').count()) got.push(['in view', await toastNow()]);
      // λ₀ moved with the page at its foot: no box moves
      for (const [layers, size, to] of [[1, [1280, 720], '532.5'], [12, [1024, 700], '532']]) {
        await p.setViewportSize({ width: size[0], height: size[1] }); await load(p, { layers: Array.from({ length: layers }, (_, i) => ({ n: i % 2 ? 1.46 : 2.1, d: 80 })) }); await p.evaluate(() => { const b = document.getElementById('filmBody'); b.scrollTop = b.scrollHeight; });
        const at = () => p.evaluate(() => ['Design wavelength (nm)', 'Band to (nm)', 'Layer 1 thickness (nm)'].map(l => Math.round(document.querySelector('[aria-label="' + l + '"]').getBoundingClientRect().top)).join()), was = await at(); await p.evaluate(to => { const i = document.querySelector('[aria-label="Design wavelength (nm)"]'); i.value = to; i.dispatchEvent(new Event('change', { bubbles: true })); }, to); await p.waitForTimeout(60);
        const now = await at(); if (!/made for λ₀ = 550/.test(await text('#filmMadeFor')) || now !== was) got.push(['λ₀', layers, was, now]);
      }
      ok('A preset’s new target, a layer too thin, a design that misses its own limit and what Undo put back elsewhere are said; λ₀ moved moves no box', !got.length, got); await done('Said where it is done');
    }
    // ---------- the field's plot: round marks apart, the layers and the substrate shaded and named; a mean reads the same with its limit and without (FB-129)
    {
      const { p, done } = await page([1024, 700]), got = [];
      await load(p, { layers: [{ n: 1.38, d: 95.9 }, { n: 2.3, d: 116.9 }, { n: 1.46, d: 43.78 }, { n: 2.3, d: 10.41 }, { n: 1.46, d: 99.64 }] }); await p.click('#tabTolerance'); if (!await p.locator('#filmField svg').count()) await p.click('#filmFieldShow');
      const f = await p.evaluate(() => { const s = document.querySelector('#filmField svg'), t = [...s.querySelectorAll('.axes text:not([text-anchor=end]):not(.title)')].map(x => [x.textContent, x.getBoundingClientRect()]); return { t: t.map(q => q[0]), gap: Math.min(...t.slice(1).map((q, i) => q[1].left - t[i][1].right)), z: [...s.querySelectorAll('.zones rect')].map(r => r.getAttribute('class')).join(), named: [...s.querySelectorAll('.zones text')].map(x => x.textContent), key: [...document.querySelectorAll('#filmField .film-zone')].map(x => x.textContent).join() }; });
      if (!(f.t.every(x => +x % 50 === 0) && f.t.length > 2 && f.gap > 6 && f.z === 'z0,z2,z1,z2,z1,sub' && f.named.includes('MgF2') && f.key === 'MgF2,TiO2,SiO2,substrate')) got.push(f); await shot(p, 'field');
      const q = n => ({ n, d: 1550 / 4 / n }), mean = () => p.evaluate(() => document.querySelector('#filmFigures tbody td').textContent), mirror = (d, use) => ({ spec: { target: 'hr', lo: 1530, hi: 1570, design: 1550, sub: { n: 1.444 } }, layers: Array.from({ length: 13 }, (_, i) => { const L = q(i % 2 ? 1.46 : 2.1); return { ...L, d: L.d + (i ? 0 : d) }; }), make: { use } });
      let tried = 0; for (let d = 0; d < 12; d++) { await load(p, mirror(d, {})); const a = await mean(); await load(p, mirror(d, { mean: false })); const b = await mean(); tried += 1; if (a !== b) got.push([d, a, b]); }
      ok('The field’s plot: round marks that do not meet, its layers by material and the substrate; R mean reads the same with its limit left out', !got.length && tried === 12, got); await done('Field and rounding');
    }
    // ---------- what the searches aim at: the limits given, else the merit; said beside them and at the end; a limit changed ends one (FB-124)
    {
      const { p, done } = await page(), got = [], text = s => p.textContent(s), four = { spec: { lo: 450, hi: 700, design: 550 }, layers: [{ n: 1.38, d: 100 }, { n: 2.3, d: 60 }, { n: 1.46, d: 90 }, { n: 2.3, d: 20 }] };
      await load(p, four); if (await text('#filmAim') !== 'They aim for the lowest merit, as no limits are given.') got.push(await text('#filmAim')); await p.evaluate(() => window.JEKfilm.optimise()); if (!/^Merit \S+ to \S+ in \d+ tries/.test(await text('#filmToast'))) got.push(await text('#filmToast'));
      await load(p, { ...four, make: { limits: { max: 0.8, tmean: 99.7 } } }); if (await text('#filmAim') !== 'They aim to meet the 2 limits you gave, then for the lowest merit.') got.push(await text('#filmAim')); await p.evaluate(() => window.JEKfilm.search('starts'));
      if (!/^Largest miss of a limit [\d.]+% to none, with all 2 limits met: merit \S+, the best of 24 starts/.test(await text('#filmToast')) || await p.$$eval('#filmVerdict p.ok', q => q.length) !== 2) got.push(await text('#filmToast')); await shot(p, 'aim');
      await load(p, { ...four, make: { limits: { max: 0.0001 } } }); await p.evaluate(() => window.JEKfilm.optimise()); if (!/^Largest miss of a limit [\d.]+% to [\d.]+%, with 0 of 1 met, in \d+ tries/.test(await text('#filmToast'))) got.push(await text('#filmToast'));
      await p.evaluate(() => { window.__run = window.JEKfilm.search('materials'); const i = document.querySelector('[aria-label="R max needed (%)"]'); i.value = '3'; i.dispatchEvent(new Event('change', { bubbles: true })); }); if (await p.evaluate(() => window.__run) !== null || !/was stopped: the coating was changed/.test(await text('#filmWorking'))) got.push(['changed', await text('#filmWorking')]);
      ok('The searches aim at the limits given, else at the merit, and say so, with how many are met at the end', !got.length, got); await done('Aim');
    }
    // ---------- a limit that cannot be judged is said to be so on every tab (FB-130); one that is met is not broken (FB-131); the small things of FB-132
    {
      const { p, done } = await page([1024, 700]), got = [], text = s => p.textContent(s), three = { layers: [{ n: 1.38, d: 90 }, { n: 2.1, d: 125 }, { n: 1.63, d: 80 }] }, IR = [8500, 10000], why = 'R max cannot be judged: N-BK7 has no index at 8500–10000 nm', is = (what, a, b) => { if (b instanceof RegExp ? !b.test(a) : a !== b) got.push([what, a]); };
      await load(p, { spec: { lo: 450, hi: 650 }, ...three, make: { limits: { max: 1 }, bands: { max: IR } } });
      is('verdict', await text('#filmVerdict'), 'Cannot be judged: R max ≤ 1% over 8500–10000 nm. N-BK7 has no index at 8500–10000 nm.'); is('aim', await text('#filmAim'), 'They aim for the lowest merit, as the limit you gave cannot be judged. ' + why + '.');
      await p.evaluate(() => window.JEKfilm.optimise()); is('closing words', await text('#filmToast'), new RegExp('^Merit \\S+ to \\S+, in \\d+ tries\\. ' + why + '$'));
      await p.evaluate(() => window.JEKfilm.tab('make')); is('Make it', await p.$$eval('#filmLimits tbody:first-of-type tr td', t => t.slice(2, 4).map(x => x.textContent).join('|')), '|cannot be judged'); is('Make it, why', await text('#filmUnjudged'), why + '.'); if (/NaN/.test(await text('#filmBody'))) got.push('NaN');
      await p.evaluate(() => window.JEKfilm.tab('tolerance')); await p.evaluate(() => window.JEKfilm.tolerance()); is('yield', await text('#filmYieldNone'), 'There is no yield to give: the limit given cannot be judged.');
      await load(p, { spec: { lo: 450, hi: 650 }, ...three, make: { limits: { max: 1, mean: 99 }, bands: { max: IR } } }); is('aim, of two', await text('#filmAim'), 'They aim to meet the limit you gave that can be judged, then for the lowest merit. ' + why + '.');
      await p.evaluate(() => window.JEKfilm.search('starts')); is('closing words, of two', await text('#filmToast'), /, with the limit met.*cannot be judged: N-BK7 has no index at 8500–10000 nm$/);
      await p.evaluate(() => window.JEKfilm.tab('tolerance')); await p.evaluate(() => window.JEKfilm.tolerance()); is('yield, of two', await text('#filmYieldLine'), /of 200 runs meet every limit that can be judged \(\d+ of 200\)\.$/); is('its row', await p.$eval('#filmYieldTable tbody tr:last-child td:last-child', t => t.textContent), 'cannot be judged');
      ok('A limit where the glass has no index is said to be one that cannot be judged, and why, on every tab and at the end of a search, and is never met', !got.length, got); await shot(p, 'unjudged');
      got.length = 0; await load(p, { spec: { target: 'split', lo: 550, hi: 550, design: 550 }, layers: [{ n: 2.1, d: 40 }, { n: 1.46, d: 60 }], make: { limits: { max: 5 } } });
      const R = await p.evaluate(() => { const J = window.JEKfilm, f = J.film(); J.tab('make'); const v = +document.querySelector('#filmLimits td.mono').textContent; J.tab('design'); return v; }), low = Math.floor(R * 1000 - 1) / 1000;
      await load(p, { spec: { target: 'split', lo: 550, hi: 550, design: 550 }, layers: [{ n: 2.1, d: 40 }, { n: 1.46, d: 60 }], make: { limits: { min: low, max: 5 } } }); await p.evaluate(() => window.JEKfilm.search('needle')); const rows = await p.$$eval('#filmVerdict p', q => q.map(x => x.className)); is('held', rows.sort().join(), 'miss,ok');
      ok('A search that lessens one miss keeps the limit that was met', !got.length, [got, R, low]);
      got.length = 0; await load(p, { spec: { target: 'edge', edge: 600, passBelow: false, lo: 450, hi: 750 }, layers: [{ n: 2.1, d: 0.5 }, { n: 1.46, d: 94 }], make: { limits: { refl: 90 } } });
      const alone = () => p.evaluate(() => { const out = [], w = document.createTreeWalker(document.getElementById('filmBody'), NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) for (const m of n.data.matchAll(/\S+ [≤≥]/g)) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); if (r.getClientRects().length > 1 && n.parentElement.offsetParent) out.push(m[0]); } return out; });
      for (const w of [1024, 1100, 1366]) { await p.setViewportSize({ width: w, height: 700 }); for (const font of [1, 1.1, 1.2, 1.35, 1.5]) { await p.evaluate(f => { document.getElementById('filmBody').style.zoom = f; }, font); got.push(...await alone()); } } await p.evaluate(() => { document.getElementById('filmBody').style.zoom = ''; });
      await p.evaluate(() => window.JEKfilm.tab('tolerance')); if (!await p.locator('#filmField svg').count()) await p.click('#filmFieldShow'); const depths = await p.$$eval('#filmFieldTable tbody tr', t => t.map(r => r.lastElementChild.textContent)); if (!depths.includes('0.5') || depths.some(d => /×/.test(d))) got.push(depths);
      ok('No ≤ or ≥ is parted from its name, and half a nanometre is written 0.5', !got.length, got); await done('Limits not judged');
    }
    // ---------- the plots: a mirror's on the scale its curve needs, s and p apart, one colour one thing, the bare surface, the readout, the writing's size
    {
      const { p, done } = await page(), got = [], band = () => p.evaluate(() => { const s = document.querySelector('svg.film-plot[aria-label$="against wavelength"]'), n = s.viewBox.baseVal, r = s.getBoundingClientRect(); return { y: [...s.querySelectorAll('.axes text[text-anchor=end]')].map(t => +t.textContent), x: [...s.querySelectorAll('.axes text:not([text-anchor=end]):not(.title)')].map(t => +t.textContent), px: parseFloat(getComputedStyle(s.querySelector('.axes text')).fontSize) * r.width / n.width, lines: [...s.querySelectorAll('.line')].map(l => l.getAttribute('class').slice(5) + (l.getAttribute('stroke-dasharray') === '11 5' ? '-long' : '')).join(), key: s.parentNode.querySelector('.film-key').textContent, d: s.querySelector('.line').getAttribute('d') }; });
      const height = d => { const y = [...d.matchAll(/ ([\d.]+)/g)].map(m => +m[1]); return y.reduce((a, b) => a + b, 0) / y.length; }, mirror = n => ({ spec: { target: 'hr', lo: 1050, hi: 1078, design: 1064, sub: { glass: 'Fused silica' } }, layers: Array.from({ length: n }, (_, i) => ({ n: i % 2 ? 1.46 : 2.1, d: 266 / (i % 2 ? 1.46 : 2.1) })) });
      await load(p, mirror(17)); const a = await band(); await load(p, mirror(21)); const c = await band();
      if (!(a.y[0] >= 99 && a.y[a.y.length - 1] === 100 && c.y[0] >= 99.8)) got.push(['a mirror’s scale', a.y, c.y]); if (!/bare surface: 3\.4%, off the plot/.test(c.key)) got.push(c.key);
      if (!(height(a.d) - 10 > 40)) got.push(['99.6% is well clear of 100', height(a.d)]);
      if (c.x[0] !== 1050 || c.x[c.x.length - 1] !== 1078) got.push(['the axis’s ends', c.x]); if (c.px < 11.9) got.push(['its writing', c.px]);
      const box = await p.locator('svg.film-plot').first().boundingBox(); await p.mouse.move(box.x + box.width / 2, box.y + 60); const said = await p.textContent('.film-read'); if (!/^10\d\d(\.\d+)? nm: R, 0° 99\.9\d\d?%$/.test(said)) got.push(said);
      await shot(p, 'mirror'); await p.getByLabel('Whole scale, 0 to 100%').click(); const w = await band(); if (w.y[0] !== 0 || w.y[w.y.length - 1] !== 100 || !w.lines.includes('bare')) got.push(['the whole scale', w]); await p.getByLabel('Whole scale, 0 to 100%').click(); if ((await band()).y[0] < 99.8) got.push('not back');
      await p.locator('[data-q="T"]').click(); await p.locator('[data-q="R"]').click();
      await load(p, { spec: { lo: 450, hi: 650, theta: 45 }, layers: [{ n: 1.38, d: 100 }] }); const m = await band(); if (m.lines !== 'mean,mean-long,tgt,bare' || !/R, 45° \(mean of s and p\)/.test(m.key)) got.push(['mean', m.lines, m.key]);
      await p.getByLabel('s and p apart').click(); const sp = await band(); if (sp.lines !== 'mean,s-long,p-long,tgt,bare' || !/Rs, 45°Rp, 45°/.test(sp.key)) got.push(['s and p', sp.lines, sp.key]); await shot(p, 'sp-apart');
      // Rs and Rp over the band are the angle table's, at λ₀: read where the pointer is put on 550 nm
      { const s = p.locator('svg.film-plot').first(), r = await s.boundingBox(), x = await s.evaluate(n => { const f = n.querySelector('.frame'); return (+f.getAttribute('x') + +f.getAttribute('width') / 2) / n.viewBox.baseVal.width; }); await p.mouse.move(r.x + r.width * x, r.y + 80); const t = await p.textContent('.film-read'), v = /^550 nm: R, 0° \S+, Rs, 45° ([\d.]+)%, Rp, 45° ([\d.]+)%$/.exec(t), tab = await p.$$eval('#filmAngleFigures tbody tr:last-child td', c => c.map(x => +x.textContent)); if (!v || Math.abs(v[1] - tab[0]) > 0.006 || Math.abs(v[2] - tab[1]) > 0.006) got.push([t, tab]); }
      await p.evaluate(() => { const f = window.JEKfilm.film(); window.JEKfilm.load({ ...f, spec: { ...f.spec, pol: 's' } }); }); await p.getByLabel('s and p apart').click(); const only = await band(); if (only.lines !== 'mean,s-long,tgt,bare' || !/Rs, 45°/.test(only.key)) got.push(['s alone', only.lines]);
      const ang = await p.evaluate(() => [...document.querySelectorAll('svg.film-plot[aria-label*="against angle"] .line')].map(l => l.getAttribute('class')).join()); if (ang !== 'line s,line p') got.push(ang);
      await load(p, { spec: { lo: 450, hi: 650, target: 'hr' }, make: { limits: { min: 99.5 } }, layers: mirror(21).layers.map(L => ({ ...L, d: L.d * 550 / 1064 })) }); const n = await band(); if (!/R min ≥ 99\.5%/.test(n.key) || /target/.test(n.key)) got.push(n.key);
      ok('The plots: a mirror on its own scale and the whole one, s and p apart, a colour for each, the bare surface, what is needed, both ends of the axis marked, its writing 12 px', !got.length, got); await done('Plots');
    }
    // ---------- windows from 1024 × 700: every table's last column and the layers' buttons in sight, the plots' writing its size
    for (const size of [[1024, 700], [1366, 768], [1920, 1080]]) {
      const { p, done } = await page(size), got = [];
      await p.evaluate(async () => { const J = window.JEKfilm; J.load({ format: 'jekfilm', version: 1, name: 'Edge', spec: { target: 'edge', edge: 1060.5, design: 1010.25, lo: 1000.25, hi: 1100.75, theta: 30 }, layers: Array.from({ length: 13 }, (_, i) => ({ n: i % 2 ? 1.46 : 2.1, d: 1234.56 })), make: { limits: { refl: 12.3456, pass: 98.7654, tpass: 1 } } }); await J.tolerance(); });
      for (const tab of ['Design', 'Tolerance', 'Make']) {
        await p.click('#tab' + tab); await p.waitForTimeout(80);
        got.push(...await p.evaluate(() => { const bad = []; for (const t of document.querySelectorAll('#filmBody table')) { const w = t.closest('.film-twrap') || t.parentElement, r = t.getBoundingClientRect(), q = w.getBoundingClientRect(); if (r.right > q.right + 1 || q.right > innerWidth) bad.push((t.id || t.className) + ' ' + Math.round(r.right - q.right) + ' px out'); }
          for (const x of document.querySelectorAll('.film-plot .axes text')) { const s = x.ownerSVGElement, r = x.getBoundingClientRect(), b = s.getBoundingClientRect(), px = parseFloat(getComputedStyle(x).fontSize) * b.width / s.viewBox.baseVal.width; if (px < 11.5 || px > 13 || r.left < b.left - 1 || r.right > b.right + 1) bad.push(x.textContent + ' ' + px.toFixed(1)); }
          for (const x of document.querySelectorAll('#filmLayers .film-tbtn')) if (x.getBoundingClientRect().right > innerWidth - 8) { bad.push('a layer’s button'); break; } return bad; }));
        await shot(p, 'at-' + size[0] + '-' + tab.toLowerCase());
      }
      ok('At ' + size.join(' × ') + ': the last column of every table and the layers’ buttons in sight, the plots’ writing 12 px and inside them', !got.length, got); await done('At ' + size[0]);
    }
    // ---------- a pasted table (FB-110), and what a preset puts out of use (FB-112)
    {
      const { p, done } = await page(), got = [], paste = async t => { await p.selectOption('[aria-label="Layer 1 material"]', 'table'); await p.fill('#filmOwnText', t); await p.click('#filmOwnUse'); await p.waitForTimeout(60); }, pick = v => p.selectOption('select[aria-label="A preset stack"]', v), note = () => p.evaluate(() => (document.getElementById('filmPresetNote') || {}).textContent || '');
      await load(p, { layers: [{ n: 1.38, d: 100 }] }); await paste('400,2,15\n500,2,14'); const why = await p.textContent('#filmOwnWhy'); if (!/^In line 1, “400,2,15”, a comma could be between two columns or be a decimal comma/.test(why)) got.push(why);
      await p.keyboard.press('Escape'); await paste('400;2,15\n450;oops\n500;2,14'); const mat = await p.evaluate(() => window.JEKfilm.film().layers[0].mat), said = await p.textContent('#filmToast'); if (mat.n.join() !== '2.15,2.14' || !/^Line 2 \(“450;oops”\) was left out, and the other 2 lines are the table/.test(said)) got.push([mat, said]);
      await p.click('#filmToast button'); if (await p.inputValue('#filmOwnText') !== '400;2,15\n450;oops\n500;2,14') got.push('not given back'); await p.keyboard.press('Escape');
      ok('A pasted table: decimal commas read, an unclear one refused, and a line left out said by its number and text, with the way back to it', !got.length, got); got.length = 0;
      await load(p, { spec: { target: 'ar' }, make: { limits: { max: 0.4 }, bands: { mean: [500, 600] }, use: { tmean: false } }, layers: [{ n: 1.38, d: 100 }] }); await pick('hr'); let n = await note();
      if (n !== 'This preset sets the target to High reflector, so what you gave for Anti-reflection is out of use: R mean over 500–600 nm, R max ≤ 0.4%. Undo brings it back.') got.push(n); await p.click('#btnUndo'); if (await note() || await p.evaluate(() => window.JEKfilm.film().make.limits.max) !== 0.4) got.push('undone');
      await load(p, { spec: { target: 'split', R: 70 }, layers: [{ n: 1.38, d: 100 }] }); await pick('bs5050'); n = await note(); if (n !== 'This preset sets the reflectance wanted to 50%. You had 70%, and Undo brings it back.') got.push(n);
      await load(p, { spec: { target: 'split', R: 70 }, layers: [{ n: 1.38, d: 100 }] }); await pick('mgf2'); n = await note(); if (!/out of use: the reflectance wanted, 70% ± 3%\. Undo/.test(n)) got.push(n); await load(p, { layers: [{ n: 1.38, d: 100 }] }); await pick('hr'); if (await note() !== 'This preset sets the target to High reflector. It was Anti-reflection.') got.push(['nothing given', await note()]); await p.click('#filmAddLayer'); await pick('hr'); if (await note()) got.push(['its target already', await note()]);
      ok('A preset that puts what was given out of use says what, and that Undo brings it back; one that only sets another target says that, and one that does not says nothing', !got.length, got); await done('Tables and presets');
    }
    // ---------- a limit over wavelengths of its own beyond the band: the curve goes there (FB-115); a place among the angles in plain figures (FB-116); a splitter's limits said for what they are (FB-114)
    {
      const { p, done } = await page(), got = [];
      await load(p, { spec: { target: 'ar', lo: 1000, hi: 1100, design: 1064 }, make: { limits: { max: 0.4 }, bands: { max: [1200, 1300] } }, layers: [{ n: 1.46, d: 239 }, { n: 2.1, d: 46 }] });
      const r = await p.evaluate(() => { const s = document.querySelector('svg.film-plot'), x = [...s.querySelectorAll('.axes text:not([text-anchor=end]):not(.title)')].map(t => +t.textContent), f = s.querySelector('.frame').getBBox(), end = l => { const b = l.getBBox(); return [b.x, b.x + b.width].map(v => Math.round(1000 + 300 * (v - f.x) / f.width)); }; return { x: [x[0], x.at(-1)], curve: end(s.querySelector('.line.mean')), limit: end(s.querySelector('.line.tgt')), marks: s.querySelectorAll('.mark').length, key: s.parentNode.querySelector('.film-key').textContent, said: document.getElementById('filmVerdict').textContent }; });
      if (r.x.join() !== '1000,1300' || r.curve.join() !== '1000,1300' || Math.abs(r.limit[0] - 1200) > 1 || r.limit[1] !== 1300 || r.marks !== 2 || !/R max ≤ 0\.4%, 1200–1300 nm/.test(r.key) || !/^Not met: R max ≤ 0\.4% over 1200–1300 nm\. The design gives [\d.]+%, at 1300 nm\.$/.test(r.said)) got.push(r);
      const csv = await p.evaluate(() => { const L = window.JEKfilm.csv().split('\r\n'), n = L.indexOf(''); return [L[n - 1], L.slice(1, n).filter(l => +l.split(',')[0] > 1100 && l.split(',')[2] !== '').length]; }); if (!/^1300,[\d.]+,$/.test(csv[0]) || csv[1]) got.push(csv);
      await load(p, { spec: { target: 'hr', lo: 1000, hi: 1100, design: 1064, theta: 30, pol: 'p' }, layers: Array.from({ length: 9 }, (_, i) => ({ n: i % 2 ? 1.46 : 2.1, d: 266 / (i % 2 ? 1.46 : 2.1) + 9 * (i % 3) })) });
      for (const spec of [{ target: 'ar', lo: 540, hi: 560, theta: 50 }, { target: 'ar', lo: 500, hi: 600, theta: 60, pol: 'p' }, { target: 'split', R: 30, theta: 45 }]) { await load(p, { spec, layers: [{ n: 1.46, d: 700 }, { n: 2.1, d: 900 }] }); const t = await p.textContent('#filmVerdict'); if (!/ nm and \d+(\.\d{1,2})?°\.$/.test(t)) got.push(t); }
      await load(p, { spec: { target: 'split', R: 30 }, make: { splitTol: 4 }, layers: [{ n: 2.1, d: 65 }] }); await p.click('#tabMake'); const auto = await p.textContent('#filmSuggestWords'); if (!/^Suggested: R min and R max are the reflectance wanted, 30% ± 4%; T min is what the limit on R max leaves\. Not part of the order until used\./.test(auto)) got.push(auto);
      await p.getByRole('button', { name: 'Use these limits' }).click(); await p.getByLabel('Reflectance wanted (%)', { exact: true }).fill('40'); await p.keyboard.press('Enter'); await p.waitForTimeout(40); const moved = await p.evaluate(() => JSON.stringify(window.JEKfilm.film().make.limits)); if (moved !== '{"min":36,"max":44,"tmin":66}') got.push(moved);
      ok('A limit beyond the band: the curve is drawn to it and its wavelengths stand by its verdict; places in plain figures; a splitter’s suggested limits are said for what they are, and taken go with the reflectance wanted', !got.length, got); await done('Limits beyond the band');
    }
    // ---------- the keyboard's place among the layers (FB-118), and the small ones of FB-121
    {
      const { p, done } = await page([1366, 1100]), got = [], num = k => p.locator('#filmLayers [data-row="' + k + '"]'), at = () => p.evaluate(() => (document.activeElement.dataset || {}).row || document.activeElement.textContent), four = [{ n: 2.1, d: 65 }, { n: 1.46, d: 94 }, { n: 1.38, d: 50 }, { n: 2.3, d: 40 }], was = '2.1:65,1.46:94,1.38:50,2.3:40';
      await load(p, { layers: four }); await num(0).click(); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); const on = await p.textContent('#filmPick b'); await p.keyboard.press('Delete'); await p.waitForTimeout(40); if (on !== 'Layer 3' || await stack(p) !== '2.1:65,1.46:94,2.3:40') got.push(['the layer the arrows are on', on, await stack(p)]);
      await load(p, { layers: four }); await num(1).focus(); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Delete'); await p.waitForTimeout(40); if (await stack(p) !== '2.1:65,1.46:94,2.3:40') got.push(['none chosen', await stack(p)]);
      await load(p, { layers: four }); await num(1).click(); const up = p.locator('#filmPick button', { hasText: 'Move up' }); await up.click(); await p.waitForTimeout(40); if (await at() !== '0') got.push(['moved to the top', await at()]);
      await load(p, { layers: four }); await num(3).click(); await up.click(); await p.waitForTimeout(40); if (await at() !== 'Move up') got.push(['the button kept', await at()]);
      await load(p, { layers: four }); await num(0).scrollIntoViewIfNeeded(); { const a = await num(0).boundingBox(), z = await num(2).boundingBox(); await p.mouse.move(a.x + 9, a.y + 9); await p.mouse.down(); await p.mouse.move(a.x + 12, a.y + 25, { steps: 4 }); await p.mouse.move(z.x + 60, z.y + z.height - 2, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(100); } if (await stack(p) !== '1.46:94,1.38:50,2.1:65,2.3:40' || await at() !== '2') got.push(['dragged', await stack(p), await at()]);
      ok('Delete takes the layer the keyboard is on, and after a move or a drag the keyboard is on the layer moved', !got.length, got); got.length = 0;
      await load(p, { layers: Array.from({ length: 200 }, () => ({ n: 1.46, d: 20 })) }); await p.click('#filmAddLayer'); if (!/^A coating holds 200 layers/.test(await p.textContent('#filmToast'))) got.push(await p.textContent('#filmToast'));
      await load(p, { layers: four }); await num(0).click(); await p.getByLabel('Times in all').fill('2.6'); await p.keyboard.press('Enter'); if (!/^Times: “2\.6” is not a whole number\. It is still 2$/.test(await p.textContent('#filmToast'))) got.push(await p.textContent('#filmToast'));
      await load(p, { spec: { target: 'hr', design: 550 }, layers: Array.from({ length: 21 }, (_, i) => ({ n: i % 2 ? 1.46 : 2.1, d: 137.5 / (i % 2 ? 1.46 : 2.1) })) }); await p.click('.film-qsw [data-q="T"]'); const top = await p.evaluate(() => Math.max(...[...document.querySelectorAll('svg.film-plot')][0].querySelectorAll('.axes text[text-anchor=end]').values().map(t => +t.textContent))), most = await p.evaluate(() => +document.querySelector('#filmFigures tbody td:nth-of-type(2)').textContent); if (!(top < 3 * most)) got.push(['T of a mirror', top, most]); await p.click('.film-qsw [data-q="R"]');
      const lists = await p.evaluate(() => [...document.querySelector('[aria-label="Layer 1 material"]').querySelectorAll('optgroup')].map(g => g.label.split(',')[0])); if (lists.join() !== 'Published films,My own,Metals,Fixed index') got.push(lists);
      await p.setViewportSize({ width: 1024, height: 700 }); await load(p, { layers: [{ n: 1.46, d: 188, mat: 'SiO2' }, { n: 1, d: 150, metal: 'Ag' }] }); const out = await p.evaluate(() => { const t = document.getElementById('filmLayers'); return [t.getBoundingClientRect().right - t.parentNode.getBoundingClientRect().right, document.querySelector('.film-metal').offsetHeight]; }); if (out[0] > 0.5 || out[1] > 40) got.push(['a metal’s row', out]); await p.click('#tabMake'); const cut = await p.evaluate(() => { const s = document.querySelector('[aria-label="Durability"]'), c = document.createElement('canvas').getContext('2d'); c.font = getComputedStyle(s).font; return [s.clientWidth, c.measureText(s.selectedOptions[0].textContent).width]; }); if (cut[0] < cut[1] + 10) got.push(['Durability', cut]);
      ok('Small ones: a full coating says so, 2.6 times is not a whole number, a mirror’s T on its own scale, the materials under their headings, the durability in full at 1024', !got.length, got); await done('Keyboard and small ones');
    }
    // ---------- a glass offered in the search, clicked: taken at once (FB-49)
    {
      const { p, done } = await page(); await p.selectOption('select[aria-label="The substrate"]', 'search'); await p.waitForSelector('.film-subsearch:focus');
      await p.evaluate(() => { const i = document.querySelector('.film-subsearch'); i.value = 'S-LAH64'; i.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText' })); }); await p.waitForTimeout(60);
      const g = await p.evaluate(() => [window.JEKfilm.film().spec.sub.glass, !!document.querySelector('.film-subsearch')]); await p.click('#btnUndo'); const back = await p.evaluate(() => window.JEKfilm.film().spec.sub.glass);
      ok('A glass offered by the search and clicked is taken there and then, as one step', g[0] === 'S-LAH64' && !g[1] && back === 'N-BK7', [g, back]); await done('Glass search');
    }
  } catch (err) { ok('the design checks run to the end', false, err.stack); }
  await b.close();
  return out;
}
