/* The faults of the visits (test/usersim/SUITE-BUGS.md) that JEKsuite has been cured of, each with a check that fails without
   its repair: run after browser.mjs, against the same stand-in API. checkFaults(pw, base) returns [{ name, ok, why }]. */
import { WS, route } from './fake-api.mjs';

const HOUR = 3600e3;
export async function checkFaults(pw, base, only) {
  const out = [], b = await pw.chromium.launch(), url = base + '/jek/tools/jeksuite.html';
  /* a page of its own for each group of checks: what it does and what it needs */
  const visit = async (name, run, opts = {}) => {
    if (only && !new RegExp(only, 'i').test(name)) return;
    const p = await b.newPage({ viewport: { width: 1300, height: 860 } }), errs = [];
    p.setDefaultTimeout(5000); p.on('pageerror', e => errs.push(e.message));
    const ok = (what, pass, why) => out.push({ name: what, ok: !!pass, why: pass ? '' : JSON.stringify(why) });
    try {
      const calls = await route(p, Object.assign({ signedIn: true }, opts));
      if (opts.data) opts.data(calls.data);
      if (opts.store) await p.addInitScript(s => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); }, opts.store);
      await p.goto(url + (opts.hash || '#files'));
      await p.waitForSelector(opts.wait || '.rt-hcard'); await p.waitForTimeout(250);
      await run(p, ok, tools(p, calls), calls);
    } catch (err) { ok(name + ': ran to its end', false, err.message.slice(0, 400)); }
    ok(name + ': no page errors', !errs.length, errs);
    await p.close();
  };
  try { for (const g of GROUPS) await g(visit); } finally { await b.close(); }
  return out;
}
/* the list drawn for what was just asked of it: it is busy from the click until then, however long the answer takes */
const drawn = async (p, least = 300) => { await p.waitForTimeout(least); await p.waitForFunction(() => !document.getElementById('homeList').hasAttribute('aria-busy')); };
const tools = (p, calls) => ({
  toast: () => p.evaluate(() => document.getElementById('homeToast').textContent),
  said: re => p.waitForFunction(s => new RegExp(s).test(document.getElementById('homeToast').textContent), re.source),
  benches: () => p.evaluate(() => [...document.querySelectorAll('.rt-hcard[data-bench]')].map(c => c.dataset.bench)),
  rail: async t => { await p.evaluate(t => [...document.querySelectorAll('#homeRail button')].find(x => x.textContent.startsWith(t)).click(), t); await drawn(p); },
  menu: async (sel, item) => { await p.click(sel + ' .rt-hmore'); await p.evaluate(t => [...document.querySelectorAll('.rt-hmenu button')].find(x => x.textContent === t).click(), item); },
  sent: re => calls.filter(c => re.test(c)),
  me: () => calls.data.benches[WS],
  undo: () => p.click('#homeToast button'),
  // (a click selects one; with Ctrl one more)
  pick: async (...ids) => { for (const [i, id] of ids.entries()) await p.click('.rt-hcard[data-bench=' + id + '] .rt-hname', i ? { modifiers: ['Control'] } : {}); },
  newFolder: async name => { await p.click('#homeNew'); await p.click('.rt-hmenu button:has-text("Folder")'); await p.fill('.rt-hnewfolder input', name); await p.keyboard.press('Enter'); },
  sort: async t => { await p.click('#cmdSort'); await p.click('.rt-hmenu button:text-is("' + t + '")'); await drawn(p); },
  sorted: async () => { await p.click('#cmdSort'); const x = await p.textContent('.rt-hmenu [aria-checked=true] >> nth=0'); await p.keyboard.press('Escape'); return x; },
  view: async t => { await p.click('#cmdView'); await p.click('.rt-hmenu button:text-is("' + t + '")'); await p.waitForTimeout(300); },
  kind: async t => { await p.click('#homeKinds'); await p.click('.rt-hmenu button:has-text("' + t + '")'); await drawn(p); },
});
/* many benches at the top, for the limit of changes a minute */
const many = n => D => { for (let i = 0; i < n; i++) D.benches[WS].push({ id: 'm' + i, name: 'Trap ' + i, tool: 'jekray', folder_id: null, workspace_id: WS, updated_at: D.benches[WS][0].updated_at - (i + 1) * HOUR, size_bytes: 900, version: 1 }); };

/* ---------- saying truly what happened ---------- */
async function saying(visit) {
  await visit('The limit of changes a minute', async (p, ok, t, calls) => {
    let writes = 0, again = false;
    calls.fail = m => { if (m === 'GET') return null; writes++; if (writes === 13 && !again) { again = true; return { status: 429, message: 'Too many requests just now.', retry_after: 1 }; } return null; };
    await p.keyboard.press('Control+a'); await p.keyboard.press('Delete');
    // (the folders picked too are asked about; this check is of the files)
    await p.click('#spaceAskOk');
    await t.said(/Deleting 12 of \d+… Only so many/);
    const wait = await t.toast();
    await t.said(/moved to the bin/);
    ok('SU-1: the limit of changes a minute: the note says how far it is, and it carries on by itself to the end', /^Deleting 12 of \d+…/.test(wait) && t.me().length === 0 && calls.data.folders[WS].length === 0, [wait, t.me().length, await t.toast()]);
  }, { data: many(20) });
  await visit('A run of changes stopped', async (p, ok, t, calls) => {
    let writes = 0;
    calls.fail = m => (m !== 'GET' && ++writes > 5 ? 'offline' : null);
    const row = p.locator('.rt-hcard[data-bench]'); await row.nth(0).click(); await row.nth(8).click({ modifiers: ['Shift'] });
    await p.keyboard.press('Delete');
    await t.said(/5 of 9/);
    const said = await t.toast(), left = await p.evaluate(() => document.querySelectorAll('.rt-hcard.picked').length);
    calls.fail = null; const n = t.me().length;
    await t.undo(); await t.said(/Put back/);
    ok('SU-1: stopped part way, it says how many were done and why, with an Undo for those', /^5 of 9 deleted: there is no connection/.test(said) && n + 5 === t.me().length && t.sent(/undelete/).length === 5, [said, left, n, t.me().length]);
  }, { data: many(12) });
  await visit('A move undone', async (p, ok, t) => {
    await p.dragAndDrop('.rt-hcard[data-bench=b1]', '#homeRail .rt-htnode[data-tree=f1] .rt-htgo'); await t.said(/Moved/);
    const said = await t.toast(), there = t.me().find(x => x.id === 'b1').folder_id;
    await p.waitForTimeout(6000);
    await t.undo(); await t.said(/Put back/);
    ok('SU-11: a move has an Undo, still there after 6 s, which puts it back', said === 'Moved “Spectrophotometer” to “Levisense” Undo' && there === 'f1' && !t.me().find(x => x.id === 'b1').folder_id, [said, there]);
    await p.dragAndDrop('.rt-hcard[data-bench=b1]', '#homeRail button:has-text("Levitation lab")'); await p.click('#spaceAskOk'); await t.said(/Moved/); await t.undo(); await t.said(/Put back/);
    ok('SU-11: a move to another workspace too', t.me().some(x => x.id === 'b1'), t.me().map(x => x.id));
  });
  await visit('No connection', async (p, ok, t, calls) => {
    calls.fail = () => 'offline';
    await t.rail('Levisense');
    const off = await p.evaluate(() => ({ cards: document.querySelectorAll('.rt-hcard[data-bench]').length, note: document.getElementById('homeOff').textContent, crumbs: document.getElementById('homeCrumbs').textContent }));
    ok('SU-24: with no connection the list stays, with plain words and Try again', off.cards === 2 && /^There is no connection, so this is the list as it last was\. Try again$/.test(off.note) && off.crumbs === 'My files', off);
    await t.newFolder('Traps'); await t.said(/not made/);
    const kept = await p.evaluate(() => (document.querySelector('.rt-hnewfolder input') || {}).value), said = await t.toast();
    await p.keyboard.press('Enter'); await p.waitForTimeout(200);
    ok('SU-25: a new folder that fails says what was not done and why; the name typed stays in its box, and Enter tries again', kept === 'Traps' && said === 'The folder “Traps” was not made: there is no connection. Try again when you are online.' && t.sent(/^POST .*folders$/).length === 2, [kept, said, t.sent(/^POST/)]);
    await p.keyboard.press('Escape');
    await p.dragAndDrop('.rt-hcard[data-bench=b1]', '.rt-hcard.folder[data-folder=f1]'); await t.said(/Not moved/);
    ok('SU-25: a move that fails says so', /^Not moved: there is no connection/.test(await t.toast()), await t.toast());
    calls.fail = null;
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    await p.waitForSelector('.rt-hcard[data-bench=b3]');
    ok('SU-24: online again, it goes by itself to the folder asked for', await p.evaluate(() => document.getElementById('homeOff').hidden && document.getElementById('homeCrumbs').textContent === 'My files › Levisense'), 'not there');
  });
  await visit('Changed elsewhere', async (p, ok, t, calls) => {
    t.me().find(x => x.id === 'b1').name = 'Renamed on another computer';
    await p.evaluate(() => window.dispatchEvent(new Event('focus')));
    await p.waitForFunction(() => /Renamed on another/.test(document.querySelector('.rt-hcard[data-bench=b1]').textContent)).catch(() => {});
    ok('SU-62: back in the page, what was done elsewhere shows', /Renamed on another/.test(await p.textContent('.rt-hcard[data-bench=b1]')), 'the old name');
    await p.evaluate(() => { document.querySelector('.rt-hcard[data-bench=b2]').dataset.same = '1'; window.dispatchEvent(new Event('focus')); });
    await p.waitForTimeout(700);
    ok('SU-62: and with nothing new, the list is not drawn again', await p.evaluate(() => document.querySelector('.rt-hcard[data-bench=b2]').dataset.same === '1'), 'drawn again');
    calls.data.benches[WS] = t.me().filter(x => x.id !== 'b1');
    await p.focus('.rt-hcard[data-bench=b1] .rt-hopen'); await p.keyboard.press('F2'); await p.fill('.rt-hrename', 'Mine'); await p.keyboard.press('Enter'); await t.said(/deleted elsewhere/);
    ok('SU-62: a rename of one deleted elsewhere says that, and that it may be in the Bin', /was not renamed: it was deleted elsewhere, and may be in the Bin/.test(await t.toast()), await t.toast());
  });
  await visit('Uploads', async (p, ok, t) => {
    const f = (name, n = 184) => ({ name, mimeType: 'model/stl', buffer: Buffer.alloc(n) });
    const ch = p.waitForEvent('filechooser'); await p.click('#cmdUpload');
    await (await ch).setFiles([f('a.stl'), f('b.stl'), f('notes.txt')]); await t.said(/Kept/);
    const said = await t.toast();
    ok('SU-63: several uploaded, one refused: one note, of what was kept and what was not and why', /^Kept 2 files in the folder\. Not kept: “notes\.txt” \(the folders keep/.test(said), said);
  });
  await visit('The bin', async (p, ok, t, calls) => {
    await p.evaluate(async () => { for (const i of ['b1', 'b3', 'b7']) await fetch('http://localhost:8787/v1/benches/' + i, { method: 'DELETE' }); });
    await t.rail('Bin');
    const bin = await p.evaluate(() => ({ note: /30 days/.test(document.getElementById('homeList').textContent), days: [...document.querySelectorAll('.rt-hcard[data-bench] .rt-hc.when')].map(x => / · 30 days left/.test(x.textContent)), restore: document.querySelectorAll('.rt-hcard .rt-hrestore').length }));
    ok('SU-114: the bin says 30 days with something in it, the days left on each, and Restore on each card', bin.note && bin.days.length === 3 && bin.days.every(Boolean) && bin.restore === 3 && await p.evaluate(() => { const m = document.getElementById('homeMain'); return m.scrollWidth <= m.clientWidth && document.querySelector('.rt-hcard .rt-hmore').getBoundingClientRect().right <= m.getBoundingClientRect().right; }), bin);
    await p.click('.rt-hcard[data-bench=b7] .rt-hrestore'); await t.said(/Restored/);
    const one = await t.toast();
    await p.waitForFunction(() => document.querySelectorAll('.rt-hcard[data-bench]').length === 2);
    await p.keyboard.press('Control+a'); await p.click('#homeDetails .rt-btn:has-text("Restore")'); await t.said(/Restored 2/);
    ok('SU-46: what is restored says where it went', one === 'Restored “First absorption run” to “Absorption › Old runs”' && await t.toast() === 'Restored 2 benches: 1 to “Levisense”, 1 to My files' || /^Restored 2 benches: 1 to My files, 1 to “Levisense”$/.test(await t.toast()), [one, await t.toast()]);
  });
  await visit('A folder deleted', async (p, ok, t, calls) => {
    const before = JSON.stringify(t.me().map(x => [x.id, x.folder_id]).sort());
    await t.menu('.rt-hcard[data-folder=f2]', 'Delete');
    const q = await p.textContent('#spaceAskDialog');
    await p.click('#spaceAskDialog .rt-btn:has-text("Cancel")'); await p.waitForTimeout(100);
    const none = t.sent(/^DELETE/).length;
    await t.menu('.rt-hcard[data-folder=f2]', 'Delete'); await p.click('#spaceAskOk'); await t.said(/deleted/);
    const gone = [calls.data.folders[WS].map(f => f.id).join(), t.me().map(x => x.id).join()], said = await t.toast();
    await t.undo(); await t.said(/Put back/); await p.waitForTimeout(200);
    const F = calls.data.folders[WS], abs = F.find(f => f.name === 'Absorption'), old = F.find(f => f.name === 'Old runs');
    const back = t.me().map(x => [x.id, x.folder_id === (abs || {}).id ? 'f2' : x.folder_id === (old || {}).id ? 'f3' : x.folder_id]).sort();
    ok('SU-47: a folder with things in it is asked about once, saying how many', /Delete “Absorption”\?/.test(q) && /It has 4 items and 1 folder in it, counting those in the folders inside/.test(q) && none === 0, [q, none]);
    ok('SU-47: then its files go to the bin and its folders are deleted', gone[0] === 'f1' && gone[1] === 'b1,b2,b3,b9,b6' && /^4 items moved to the bin for 30 days\. 2 folders deleted Undo$/.test(said), [gone, said]);
    ok('SU-45, 47: its Undo makes the folders again and puts everything back in its place', abs && old && old.parent_id === abs.id && JSON.stringify(back) === before, [F, back]);
    await t.newFolder('Empty one'); await p.waitForSelector('.rt-hcard.folder:has-text("Empty one")');
    await t.menu('.rt-hcard.folder:has-text("Empty one")', 'Delete'); await t.said(/The folder “Empty one” deleted/);
    const asked = !!(await p.$('#spaceAskDialog'));
    await t.undo(); await t.said(/Put back “Empty one”/);
    ok('SU-45: an empty folder goes with no question, and its Undo makes it again', !asked && calls.data.folders[WS].some(f => f.name === 'Empty one'), asked);
  });
}
/* ---------- finding and opening ---------- */
async function finding(visit) {
  await visit('The place in the address', async (p, ok, t) => {
    const hash = () => p.evaluate(() => location.hash), crumbs = () => p.textContent('#homeCrumbs');
    await t.rail('Absorption'); await p.dblclick('.rt-hcard[data-folder=f3] .rt-hname'); await p.waitForSelector('.rt-hcard[data-bench=b7]');
    const deep = [await hash(), await crumbs()];
    await p.reload(); await p.waitForSelector('.rt-hcard[data-bench=b7]');
    const again = await crumbs();
    await t.rail('Recent'); const recent = await hash(); await t.rail('Bin'); const bin = await hash(); await t.rail('Shared links'); const links = await hash();
    await p.goBack(); await p.goBack(); await p.waitForFunction(() => /Recent/.test(document.getElementById('homeCrumbs').textContent));
    await p.goBack(); await p.waitForSelector('.rt-hcard[data-bench=b7]'); const back = [await hash(), await crumbs()];
    ok('SU-14: the folder is in the address: a reload stays in it, and Back goes through the places', deep.join() === '#folder=f3,My files › Absorption › Old runs' && again === deep[1] && [recent, bin, links].join() === '#recent,#bin,#links' && back.join() === deep.join(), [deep, again, recent, bin, links, back]);
    await t.menu('.rt-hcard[data-bench=b7]', 'History'); await p.waitForSelector('.rt-hevs'); await p.reload(); await p.waitForSelector('.rt-hevs');
    const h = await hash(); await p.goBack(); await p.waitForSelector('.rt-hcard[data-bench=b7]');
    ok('SU-14: a history is still there after a reload, and Back leaves it', h === '#versions=b7' && await hash() === '#folder=f3', [h, await hash()]);
    await p.evaluate(() => { location.hash = '#parts'; }); await p.waitForSelector('.rt-hcard[data-bench=b1]');
    ok('SU-14: #parts is still the top', await crumbs() === 'My files' && await hash() === '#files', await hash());
  });
  await visit('Clicks', async (p, ok, t) => {
    const opened = () => p.evaluate(() => window.__opened.map(x => x[0]));
    // (the place of the folder's row is where a file of the folder comes up)
    const r = await p.evaluate(() => { const c = document.querySelector('.rt-hcard[data-folder=f1]').getBoundingClientRect(); return [c.left + 200, c.top + 20]; });
    await p.mouse.click(...r); await p.waitForTimeout(700); const still = await p.textContent('#homeCrumbs'), sel = await p.evaluate(() => document.querySelector('.rt-hcard.picked').dataset.folder);
    await p.mouse.dblclick(...r); await p.waitForSelector('.rt-hcard[data-bench=b3]'); await p.waitForTimeout(200);
    ok('A click on a folder selects it, a double-click opens it (SU-27: and nothing that comes up under it)', still === 'My files' && sel === 'f1' && !(await opened()).length, [still, sel, await opened()]);
    await t.rail('My files'); await p.click('.rt-hcard[data-bench=b1] .rt-hname'); await p.waitForTimeout(100); const none = (await opened()).length; await p.dblclick('.rt-hcard[data-bench=b1] .rt-hname'); const card = (await opened()).slice(-1)[0];
    await p.focus('.rt-hcard[data-bench=b1] .rt-hopen'); await p.keyboard.press('F2'); const f2 = !!(await p.$('.rt-hrename')); await p.keyboard.press('Escape');
    await t.view('Pictures'); await p.dblclick('.rt-hcard[data-bench=b2] .rt-hname'); const row = (await opened()).slice(-1)[0];
    ok('SU-28: a click on a file’s name selects it and a double-click opens it, in the list and as a picture; F2 still renames it', !none && /jekray\.html#cloud=b1$/.test(card) && /jekion\.html#cloud=b2$/.test(row) && f2, [none, card, row, f2]);
    await t.view('List');
    const items = async sel => { await p.click(sel, { button: 'right' }); const m = await p.evaluate(() => [...document.querySelectorAll('.rt-hmenu button')].map(x => x.textContent).join()); await p.keyboard.press('Escape'); return m; };
    const got = [await items('.rt-hcard[data-bench=b1] .rt-hopen'), await items('.rt-hcard[data-folder=f1] .rt-hopen'), await items('#homeRail [data-tree=f1] .rt-htgo')];
    await p.click('#homeRail [data-tree=f1] .rt-htgo', { button: 'right' }); await p.click('.rt-hmenu button:has-text("Rename")'); await p.fill('#homeRail .rt-hrename', 'Sensing'); await p.keyboard.press('Enter');
    await p.waitForSelector('.rt-hcard[data-folder=f1]:has-text("Sensing")').catch(() => {});
    ok('SU-29: the right button opens the page’s own menu on a card, a folder and a folder in the rail, where Rename types in place', /^Open in JEKray,History,Make a copy/.test(got[0]) && got[1] === 'Open,CutCtrl+X,CopyCtrl+C,Rename,Move to…,Delete' && got[2] === 'Open,Rename,Move to…,Delete' && !!(await p.$('.rt-hcard[data-folder=f1]:has-text("Sensing")')), got);
  });
  await visit('Search', async (p, ok, t, calls) => {
    const find = async q => { await p.fill('#homeSearch', q); await drawn(p, 600); };
    await t.rail('Recent'); await find('trap');
    ok('SU-2: a search from Recent covers everything', (await t.benches()).length === 41, (await t.benches()).length);
    await p.evaluate(() => { document.getElementById('homeMain').scrollTop = 900; });
    await find('tra');
    ok('SU-77: a new search starts at the top', await p.evaluate(() => document.getElementById('homeMain').scrollTop) === 0, 'scrolled');
    await find('trap '); await t.sort('Name');
    const names = await p.evaluate(() => [...document.querySelectorAll('.rt-hcard[data-bench] .rt-hname')].map(x => x.lastChild.textContent));
    ok('SU-78: the numbers in names are in order as numbers', names.filter(x => /^Trap/.test(x)).join() === Array.from({ length: 40 }, (_, i) => 'Trap ' + i).join(), names);
    await p.click('.rt-hcard[data-bench=m1] .rt-hopen', { trial: true }); await p.focus('.rt-hcard[data-bench=m1] .rt-hopen'); await p.keyboard.press('F2'); await p.fill('.rt-hrename', 'Paul'); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
    const kept = await p.evaluate(() => (document.querySelector('.rt-hcard[data-bench=m1] .rt-hname') || {}).textContent);
    await find('trap 2');
    ok('SU-93: a card renamed out of a search stays until the next search', /Paul$/.test(kept || '') && !(await t.benches()).includes('m1'), [kept, await t.benches()]);
    await find('old');
    ok('SU-49: a search shows the folders that match too', !!(await p.$('.rt-hcard[data-folder=f3]')) && !(await p.$('.rt-hcard[data-folder=f1]')), await p.textContent('#homeList'));
  }, { data: many(40) });
  await visit('Orders and chips', async (p, ok, t) => {
    const sel = t.sorted;
    await p.fill('#homeSearch', 'r'); await drawn(p, 600); await t.sort('Folder');
    await t.rail('Levisense');
    ok('SU-79: the sort box shows the order in use', await sel() === 'Changed', await sel());
    await t.sort('Kind'); await t.rail('Recent');
    const first = (await t.benches()).slice(0, 3).join(), at = await sel(); await t.sort('Name'); const named = (await t.benches())[0];
    await t.rail('Levisense'); const kept = await sel(); await t.rail('Recent');
    ok('SU-108: Recent is by date, the newest first, whatever the last folder’s order, until another is chosen there', first === 'b1,b5,b6' && at === 'Changed' && named === 'b9' && kept === 'Kind' && (await t.benches())[0] === 'b1', [first, at, named, kept]);
    await t.rail('My files'); await t.kind('JEKion bench'); const chip = (await t.benches()).join();
    await t.rail('Levisense');
    const after = [(await t.benches()).length, !!(await p.$('#homeOnly'))];
    await t.kind('JEKcad part'); await p.fill('#homeSearch', 'mich'); await drawn(p, 600);
    ok('SU-48, 81: one kind alone is let go of in another folder, and in a search', chip === 'b2' && after.join() === '3,false' && (await t.benches()).join() === 'b3', [chip, after, await t.benches()]);
  });
  await visit('Picking everything', async (p, ok, t) => {
    const n = () => p.evaluate(() => [document.querySelectorAll('.rt-hcard[data-bench].picked').length, document.querySelectorAll('.rt-hcard[data-folder].picked').length].join());
    const at = [700, 700], none = '0,0';
    await p.mouse.click(...at, { button: 'right' }); await p.click('.rt-hmenu button:has-text("Select all")'); const menu = await n(); await p.mouse.click(...at); const let1 = await n();
    await t.pick('b1'); await p.keyboard.press('Control+a'); const keys = await n(); await p.keyboard.press('Escape'); const let2 = await n();
    await t.kind('JEKion bench'); await p.keyboard.press('Control+a'); const kind = await n(); await p.click('#homeOnly button'); await p.waitForTimeout(300); await p.keyboard.press('Escape');
    ok('SU-51: Select all in the menu of the empty part, and Ctrl+A, take everything; a click there and Escape let go', menu === '2,2' && let1 === none && keys === '2,2' && let2 === none, [menu, let1, keys, let2]);
    ok('SU-12: with one kind alone, Select all leaves the folders alone', kind === '1,0', kind);
    // a box dragged over the empty part takes what it touches; the pointer over a row drags the row
    const last = await box0(p, '.rt-hcard[data-bench=b1]'); await p.mouse.move(700, last.b + 60); await p.mouse.down(); await p.mouse.move(500, last.t + 5, { steps: 5 }); await p.mouse.up(); const band = await n();
    ok('A box dragged over the empty part of the list selects what it touches', band === '1,0' && !(await p.$('.rt-hband')), band);
  });
  await visit('A long path', async (p, ok, t, calls) => {
    await t.rail('Recent');
    const at = await p.evaluate(() => { const l = document.querySelector('.rt-hcard[data-bench=b7] .rt-hpath'), c = l.closest('.rt-hc').getBoundingClientRect(), e = l.querySelector('.last').getBoundingClientRect(); return { title: l.title, seen: e.right <= c.right + 1 && e.width > 20, cut: l.querySelector('.up').scrollWidth > l.querySelector('.up').clientWidth }; });
    ok('SU-76: a long path keeps its last folder in sight, with all of it in its title', at.seen && at.cut && at.title === 'A folder with a long name for the absorption cell › Old runs', at);
  }, { data: D => { D.folders[WS][1].name = 'A folder with a long name for the absorption cell'; } });
  await visit('Signed out', async (p, ok) => {
    const s = await p.evaluate(() => { const x = document.getElementById('homeSearch'); return [x.disabled, x.title]; });
    ok('SU-95: signed out, the search box is off and says why', s[0] && s[1] === 'Sign in to search your files', s);
  }, { signedIn: false, wait: '#homeSignIn' });
}
/* ---------- layout, and the owner's decisions ---------- */
async function layout(visit) {
  const box = (p, sel) => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }, sel);
  const apart = (x, y) => x.r <= y.l || y.r <= x.l || x.b <= y.t || y.b <= x.t;
  await visit('Ticks and menus', async (p, ok, t) => {
    const a = await box(p, '.rt-hcard[data-bench=b2]'); await t.pick('b1'); const c = await box(p, '.rt-hcard[data-bench=b2]');
    ok('SU-10: selecting moves nothing in the list', a.t === c.t && a.l === c.l && /1 selected/.test(await p.textContent('#stripCount')), [a, c]);
    await p.keyboard.press('Escape');
    await p.click('.rt-hcard[data-bench=b1] .rt-hmore'); const tall = apart(await box(p, '.rt-hmenu'), await box(p, '.rt-hcard[data-bench=b1]')); await p.keyboard.press('Escape');
    await p.setViewportSize({ width: 1300, height: 520 }); await p.click('.rt-hcard[data-bench=b1] .rt-hmore');
    const low = apart(await box(p, '.rt-hmenu'), await box(p, '.rt-hcard[data-bench=b1]')); await p.keyboard.press('Escape'); await p.setViewportSize({ width: 1300, height: 860 });
    ok('SU-126: a card’s menu is clear of the card, near the foot of the page too', tall && low, [tall, low]);
    await t.menu('.rt-hcard[data-bench=b1]', 'Move to…'); await p.waitForSelector('.rt-hmenu [data-to]');
    const places = await p.evaluate(() => [...document.querySelectorAll('.rt-hmenu [data-to]')].map(x => x.textContent));
    await p.keyboard.press('Escape');
    ok('SU-127: Move to… shows the places at once', places.join() === 'Absorption,Absorption › Old runs,Levisense,Levitation lab (workspace)', places);
    const f2 = await p.evaluate(() => ({ count: document.querySelector('[data-folder=f2] .rt-hcount').textContent, rail: document.querySelector('[data-tree=f2] .rt-hcount').title, tip: document.querySelector('[data-folder=f2] .rt-hcount').title }));
    ok('SU-52, 84, 112: a folder’s row says how many things are in it, its tip the folders and what is in them by app; the rail’s number says it counts the folders inside', f2.count === '3 items' && f2.rail === '4, with the folders inside it' && f2.tip === '1 folder, 4 items, with what is in the folders inside it: 1 JEKray bench, 1 coating, 1 JEKcad part studio, 1 file', f2);
    await p.evaluate(() => { window.__drag = []; const f = DataTransfer.prototype.setDragImage; DataTransfer.prototype.setDragImage = function (el, x, y) { window.__drag.push([el.textContent, el.getBoundingClientRect().height]); return f.call(this, el, x, y); }; });
    await t.pick('b1', 'b2'); await p.dragAndDrop('.rt-hcard[data-bench=b1]', '#homeCrumbs');
    const drag = await p.evaluate(() => window.__drag[0]);
    ok('SU-50, 85: what is dragged is a small label, with how many there are', drag && drag[0] === '2 benches' && drag[1] < 60, drag);
  });
  await visit('New, in a folder', async (p, ok, t) => {
    await t.rail('Levisense'); await p.click('#homeNew'); await p.click('.rt-hmenu button:has-text("JEKray bench")');
    const note = await p.textContent('#spaceNewDialog .rt-subsmall'); await p.fill('#spaceNewName', 'Ring'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
    ok('SU-33: Return in the New window makes it, and the window names the folder', t.sent(/^POST .*w_me\/benches$/).length === 1 && !(await p.$('#spaceNewDialog[open]')) && /in the folder “Levisense”/.test(note), note);
  }, {});
  await visit('History', async (p, ok, t, calls) => {
    calls.kept = { b1: [6], b2: [3] };
    t.me().find(x => x.id === 'b1').content = JSON.stringify({ elements: [{ id: 'S', name: 'Screen', x: 75 }] });
    await t.menu('.rt-hcard[data-bench=b1]', 'History'); await p.waitForSelector('.rt-hevs');
    const rows = await p.evaluate(() => [...document.querySelectorAll('.rt-hev .what')].map(x => x.textContent));
    await p.click('.rt-hev >> nth=0 >> text=Compare…'); await p.click('text=Compare with v7'); await p.waitForSelector('#diffBody .rt-difflist');
    const diff = await p.textContent('#diffBody .fields'); await p.click('#diffClose');
    ok('SU-36: the bench as it is now is in its history when it is not kept as a version, and can be compared', rows.length === 2 && /^Version 7 as it is now, not kept/.test(rows[0]) && /x: 60 to 75/.test(diff), [rows, diff]);
    calls.kept.b1 = [6, 7]; await p.click('.rt-hev >> text=Restore'); await t.said(/Restored version 6 Undo/); await t.undo(); await t.said(/Put back as it was/);
    ok('SU-37: a restore has an Undo, which puts back the version there was', t.sent(/restore$/).map(c => c.split('/')[5]).join() === '6,7', t.sent(/restore$/));
    await t.rail('My files'); await t.menu('.rt-hcard[data-bench=b2]', 'History'); await p.waitForSelector('.rt-hevs');
    ok('SU-36: with one state only, Compare is not offered', !(await p.$('.rt-hev >> text=Compare…')), 'offered');
  });
  await visit('Signed out, at 1366', async (p, ok) => {
    await p.setViewportSize({ width: 1366, height: 768 });
    ok('SU-3: Sign in is not cut off', await p.evaluate(() => { const b = document.getElementById('btnAcct'); return b.scrollWidth <= b.clientWidth && b.offsetWidth > 50; }), 'cut off');
  }, { signedIn: false, wait: '#homeSignIn' });
  for (const theme of ['dark', 'light']) await visit('Reading and pressing, ' + theme, async (p, ok, t) => {
    await p.evaluate(v => { localStorage.setItem('jekray-theme', v); document.documentElement.dataset.rtTheme = v; }, theme); await p.waitForTimeout(400);
    await p.evaluate(() => { document.getElementById('btnGetPro').hidden = false; }); await t.rail('Absorption'); await t.pick('b5');
    // the contrast of an element's words with what is behind them (each colour painted to read it)
    const read = sel => p.evaluate(sel => {
      const x = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), el = document.querySelector(sel), stack = [];
      for (let n = el; n; n = n.parentElement) stack.unshift(getComputedStyle(n).backgroundColor);
      const px = cs => { x.clearRect(0, 0, 1, 1); for (const c of cs) { x.fillStyle = c; x.fillRect(0, 0, 1, 1); } return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3); };
      const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const a = lum(px(stack)), b = lum(px([...stack, getComputedStyle(el).color]));
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    }, sel);
    const got = { pro: await read('#btnGetPro'), kind: await read('.rt-hcard.picked .rt-hkind'), other: await read('.rt-hcard:not(.picked) .rt-hkind'), head: await read('.rt-hsort'), state: await read('#stripState'), count: await read('#stripCount'), kept: await read('#homeDetails dd.ok'), about: await read('#homeDetails dt'), open: await read('#sideOpen'), path: await read('#homeCrumbs .rt-link'), pressed: await read('#cmdDetails') }; await p.keyboard.press('Control+a'); got.bar = await read('#homeDetails .danger'); await t.pick('b5');
    await p.keyboard.press('Escape'); await p.click('.rt-hcard[data-bench=b5] .rt-hmore'); got.del = await read('.rt-hmenu .danger'); await p.keyboard.press('Escape');
    await p.click('#btnAcct'); got.initials = await read('.rt-hmenu .rt-avatar'); await p.keyboard.press('Escape');
    const small = await p.evaluate(() => ({ words: [...document.querySelectorAll('.rt-hkind, .rt-hcount, #homeStrip span')].filter(e => e.textContent && e.offsetWidth).map(e => parseFloat(getComputedStyle(e).fontSize)),
      press: [...document.querySelectorAll('#home button, #home a, #home input')].filter(e => e.offsetWidth && e.checkVisibility()).map(e => [e.id || e.className || e.textContent, e.offsetWidth, e.offsetHeight]).filter(x => x[1] < 24 || x[2] < 24),
      named: [...document.querySelectorAll('#home button')].filter(e => e.offsetWidth && !(e.getAttribute('aria-label') || e.textContent.trim())).map(e => e.id || e.className) }));
    await t.rail('Shared links'); got.help = await read('.rt-helpbtn'); const i = await box(p, '.rt-helpbtn');
    ok('SU-41, 99: Get Pro, the kinds, the headings, the strip, the details, the path, Delete, the initials and ⓘ have a contrast of 4.5, ' + theme, Object.values(got).every(v => v >= 4.5), got);
    ok('SU-100, 101: kinds and numbers 11 px; everything pressed 24 px, with a name for a reader, ' + theme, small.words.every(v => v >= 11) && !small.press.length && !small.named.length && i.w >= 24 && i.h >= 24, [small, i]);
  });
  await visit('A short window', async (p, ok) => {
    await p.setViewportSize({ width: 1366, height: 500 });
    const hs = await p.evaluate(() => [...document.querySelectorAll('#homeRail button')].map(b => b.offsetHeight));
    ok('SU-82: the rail’s rows are not squeezed when there are many', Math.min(...hs) >= 24, hs);
  }, { data: D => { for (let i = 0; i < 20; i++) D.folders[WS].push({ id: 'x' + i, name: 'Folder ' + i, parent_id: null }); } });
  await visit('A viewer', async (p, ok) => {
    await p.route('**/v1/teams/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': base0(p), 'Access-Control-Allow-Credentials': 'true' }, body: JSON.stringify({ id: 'w_lab', name: 'Levitation lab', role: 'viewer', active: true, plan: null, seats: { paid: 3, min: 3, billed: 3 }, members: [], invites: [], activity: [] }) }));
    await p.click('#btnAcct'); await p.click('.rt-hmenu button:has-text("Levitation lab…")'); await p.waitForFunction(() => /You are/.test(document.getElementById('teamBody').textContent));
    ok('SU-90: “You are a viewer”', /You are a viewer of this team/.test(await p.textContent('#teamBody')), await p.textContent('#teamBody'));
  });
}
/* ---------- the owner's decisions on the bin, teams, this browser, comparing and copies ---------- */
async function decided(visit) {
  const ask = async p => { await p.waitForSelector('#spaceAskDialog[open]'); return p.textContent('#spaceAskDialog'); };
  const binAll = async (p, t) => { for (const id of ['b1', 'b2']) await t.menu('.rt-hcard[data-bench=' + id + ']', 'Delete').then(() => t.said(/moved to the bin/)).then(() => p.waitForTimeout(150)); };
  await visit('Emptying the bin', async (p, ok, t, calls) => {
    await binAll(p, t); await t.rail('Levisense'); await p.keyboard.press('Control+a'); await p.keyboard.press('Delete'); await t.said(/3 items moved/);
    await t.rail('Bin'); await t.menu('.rt-hcard[data-bench=b1]', 'Delete for good…'); const one = await ask(p); await p.click('#spaceAskDialog button >> text=Cancel');
    const kept = calls.binned.length; await t.menu('.rt-hcard[data-bench=b1]', 'Delete for good…'); await p.click('#spaceAskOk'); await t.said(/Deleted “Spectrophotometer” for good/); await p.waitForTimeout(200);
    ok('SU-104: one thing in the bin is deleted for good, asked first by its name', /“Spectrophotometer”/.test(one) && /history/.test(one) && kept === 5 && !calls.binned.some(x => x[1].id === 'b1') && calls.binned.length === 4, [one, kept, calls.binned.length]);
    // several picked
    await t.pick('b2', 'b3'); await p.click('#homeDetails button >> text=Delete for good');
    const two = await ask(p); await p.click('#spaceAskOk'); await t.said(/Deleted 2 benches for good/); await p.waitForTimeout(200);
    ok('SU-104: and several picked', /“Quadrupole trap”/.test(two) && /“Michelson, 1064 nm”/.test(two) && calls.binned.map(x => x[1].id).sort().join() === 'b6,b9', [two, calls.binned.map(x => x[1].id)]);
    // the whole bin: what is binned since the list was read stays, and the API's turns are all taken
    calls.binned.push([WS, { id: 'late', name: 'Late', tool: 'jekray', deleted_at: Date.now() + 1e6, updated_at: 0, size_bytes: 1 }], [WS, { id: 'old', name: 'Old', tool: 'jekray', deleted_at: 5, updated_at: 0, size_bytes: 1 }]);
    await p.click('#homeEmptyBin'); const all = await ask(p); await p.click('#spaceAskOk'); await t.said(/The Bin is empty/);
    ok('SU-104: Empty the Bin asks, naming what goes, and takes what was listed', /2 items go/.test(all) && /“Lens mount”/.test(all) && calls.binned.map(x => x[1].id).join() === 'late', [all, calls.binned.map(x => x[1].id)]);
    calls.fail = m => (m === 'POST' ? { status: 413, code: 'quota', message: 'This workspace has used its 1 GB of cloud storage.' } : null);
    await t.rail('My files'); await p.click('#homeNew'); await p.click('.rt-hmenu button:has-text("JEKray bench")'); await p.click('#spaceNewMake'); await t.said(/was not made/);
    ok('SU-104: a full storage says that the bin counts, and that emptying it makes room', /used its 1 GB of cloud storage\. What is in the Bin counts towards it for its 30 days: empty the Bin to make room\./.test(await t.toast()), await t.toast());
  }, { purges: true });
  await visit('The bin of an API that cannot empty it', async (p, ok, t, calls) => {
    await t.menu('.rt-hcard[data-bench=b1]', 'Delete'); await t.said(/moved to the bin/); await t.rail('Bin'); await p.click('.rt-hcard[data-bench=b1] .rt-hmore');
    const items = await p.evaluate(() => document.querySelector('.rt-hmenu').textContent), note = await p.textContent('.rt-hbinnote'); await p.keyboard.press('Escape'); await t.pick('b1');
    ok('SU-104: with the API from before, nothing is offered that it cannot do, and the bin says that it counts', !/for good/.test(items + await p.textContent('#homeDetails')) && await p.getAttribute('#cmdDelete', 'aria-disabled') === 'true' && !(await p.$('#homeEmptyBin')) && /counts towards the storage/.test(note), [items, note]);
    calls.fail = m => (m === 'POST' ? { status: 413, code: 'quota', message: 'This workspace has used its 1 GB of cloud storage.' } : null);
    await t.rail('My files'); await p.click('#homeNew'); await p.click('.rt-hmenu button:has-text("JEKray bench")'); await p.click('#spaceNewMake'); await t.said(/was not made/);
    ok('SU-104: and so does a full storage', /counts towards it for its 30 days\.$/.test(await t.toast()), await t.toast());
  });
  /* a drag from one thing to another, by the mouse: taken, or not */
  const drag = async (p, from, to) => { await p.dragAndDrop(from, to); await p.waitForTimeout(300); };
  const railTeam = '#homeRail .root button[title="Levitation lab"]', railMine = '#homeRail button[title="My files"]';
  await visit('A team’s owner', async (p, ok, t, calls) => {
    await drag(p, '.rt-hcard[data-bench=b1]', railTeam); const into = await ask(p); await p.click('#spaceAskDialog button >> text=Cancel'); await p.waitForTimeout(150);
    const none = t.sent(/^PATCH/).length; await drag(p, '.rt-hcard[data-bench=b1]', railTeam); await p.click('#spaceAskOk'); await t.said(/Moved “Spectrophotometer” to Levitation lab Undo/);
    ok('SU-74: a move into a team asks first, saying who will see it', /Everyone in Levitation lab will be able to open it, and its owner, admins and editors to change it\.$/.test(into.split('Cancel')[0]) && !none && calls.data.benches.w_lab.some(b => b.id === 'b1'), [into, none]);
    await t.undo(); await t.said(/Put back/); await t.rail('Levitation lab');
    await drag(p, '.rt-hcard[data-bench=b4]', railMine); const out = await ask(p); await p.click('#spaceAskOk'); await t.said(/Moved “Shared trap” to My files Undo/); await t.undo(); await t.said(/Put back/);
    ok('SU-88: a move out of a team asks first, saying that the team will no longer have it, and can be undone', /The team Levitation lab will no longer have it/.test(out) && calls.data.benches.w_lab.map(b => b.id).join() === 'b4' && t.me().some(b => b.id === 'b1'), out);
    await p.waitForTimeout(200); await p.click('#cmdMembers'); const who = await p.textContent('#spaceMembers');
    ok('SU-75: Members on a team’s page: each person’s role and what it may do', /You are the owner of this team/.test(who) && /OwnerOpens and changes everything.*Jo Kelly \(you\)/.test(who), who);
    calls.data.activity = [{ action: 'bench.move_out', target: '308a6d49308a6d49308a6d49308a6d49', at: 1, who: 'Sam' }, { action: 'bench.delete', target: '308a6d49308a6d49308a6d49308a6d49', name: 'Ring', at: 1, who: 'Sam' }, { action: 'folder.delete', target: 'Old', at: 1, who: 'Sam' }];
    await p.click('#spaceMembersTeam'); await p.waitForSelector('#teamBody .team-log'); const log = await p.textContent('#teamBody .team-log');
    ok('SU-89: the activity is in words and names, with no codes (an API from before too), folders among them', /Moved a file no longer here out of the team/.test(log) && /Deleted “Ring”/.test(log) && /Deleted the folder “Old”/.test(log) && !/308a/.test(log), log);
  });
  await visit('A team’s editor', async (p, ok, t, calls) => {
    await drag(p, '.rt-hcard[data-bench=b1]', railTeam); const into = await ask(p); await p.click('#spaceAskOk'); await t.said(/Moved “Spectrophotometer” to Levitation lab$/); await p.waitForTimeout(200);
    ok('SU-74: an editor is told that they cannot take it out again', /Only its owner and admins can move it out again/.test(into), into);
    await t.rail('Levitation lab'); await t.menu('.rt-hcard[data-bench=b4]', 'Move to…'); const m = await p.textContent('.rt-hmenu'); await p.keyboard.press('Escape');
    ok('SU-74: and why a team’s file cannot be moved out, where Move to lists places', /Only the owner and admins of Levitation lab can move files out of the team\. Copy to… makes a copy elsewhere/.test(m), m);
    const n = calls.length; await drag(p, '.rt-hcard[data-bench=b4]', railMine); await t.said(/Only the owner and admins/);
    ok('SU-87: a drag that cannot be done says why', !calls.slice(n).some(c => /^PATCH/.test(c)), calls.slice(n));
  }, { teamRole: 'editor' });
  await visit('A team’s viewer', async (p, ok, t, calls) => {
    await t.rail('Levitation lab'); const top = await p.textContent('#homeCrumbs'); await p.click('.rt-hcard[data-bench=b4] .rt-hmore');
    const items = await p.evaluate(() => [...document.querySelectorAll('.rt-hmenu > *')].map(x => x.textContent).filter(Boolean)); await p.keyboard.press('Escape');
    ok('SU-87: a viewer sees “View only” beside the team’s name, and in the menu in place of what they may not do', top === 'Levitation lab View only' && items.some(x => /^View only: you are a viewer of Levitation lab/.test(x)) && !items.some(x => /^(Rename|Delete|Move)/.test(x)), [top, items]);
    calls.data.folders.w_lab.push({ id: 'g1', name: 'Rigs', parent_id: null }); await t.rail('My files'); await t.rail('Levitation lab');
    await drag(p, '.rt-hcard[data-bench=b4]', '.rt-hcard[data-folder=g1]'); await t.said(/View only: you are a viewer/);
    await t.rail('My files'); await drag(p, '.rt-hcard[data-bench=b1]', railTeam); await t.said(/Nothing was moved: you are a viewer of Levitation lab/);
    ok('SU-87: and a drag there says so', !t.sent(/^PATCH/).length, t.sent(/^PATCH/));
  }, { teamRole: 'viewer' });
  const keeps = (more = {}) => ({ store: Object.assign({
    'jek-raytracer-session-v1': { cloudOf: null, keptBy: 'x', keptAt: Date.now() - 3 * HOUR, name: 'Ring cavity', elements: [{ id: 'a', type: 'mirror' }] },
    'jek-film-v1': { cloudOf: null, keptBy: 'x', keptAt: 5e11, name: 'V coat', format: 'jekfilm', layers: [{ n: 2, d: 100 }] },
    'jek-ion-session-v1': { cloudOf: 'b2', keptBy: 'x', keptAt: 9, cloudLink: { id: 'b2', dirty: true }, name: 'Quadrupole trap', electrodes: [{}] },
  }, more) });
  const kept = p => p.evaluate(() => [...document.querySelectorAll('#homeKept .rt-hkeptrow')].map(x => x.dataset.kept + ':' + x.querySelector('b').textContent).join());
  await visit('Kept in this browser', async (p, ok, t) => {
    const was = await p.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => /session|film-v1/.test(k)))), home = await kept(p), row = await p.textContent('[data-kept=jekray]');
    const cards = await p.evaluate(() => [...document.querySelectorAll('.rt-hwaits')].map(x => x.closest('[data-bench]').dataset.bench + ' ' + x.textContent).join());
    ok('SU-23: My files lists the work kept in this browser alone, with its app, name and time', home === 'jekray:Ring cavity,jekfilm:V coat' && /^JEKrayRing cavityKept .+Open$/.test(row), [home, row]);
    ok('SU-17: a cloud bench with changes waiting in this browser says so on its card', cards === 'b2 Changes waiting in this browser', cards);
    await p.click('[data-kept=jekfilm] button'); const opened = await p.evaluate(() => window.__opened.pop());
    await t.rail('Recent'); const recent = await kept(p); await t.rail('Levisense'); const folder = await kept(p);
    await p.fill('#homeSearch', 'ring'); await drawn(p, 600); const found = await kept(p), none = await p.textContent('#homeList');
    ok('SU-23: Recent has it, a folder does not, the search finds it, and Open opens its app', recent === home && !folder && found === 'jekray:Ring cavity' && !/Nothing matches/.test(none) && /jekfilm\.html$/.test(opened[0]), [recent, folder, found, opened]);
    ok('SU-23: the apps’ stores are as they were', await p.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => /session|film-v1/.test(k)))) === was, 'changed');
  }, keeps());
  await visit('Kept in this browser, signed out', async (p, ok) => { ok('SU-23: it is under the sign-in panel, with a cloud file\u2019s changes the cloud has not had', await kept(p) === 'jekray:Ring cavity,jekfilm:V coat,jekion:Quadrupole trap', await kept(p)); }, Object.assign(keeps(), { signedIn: false, wait: '#homeSignIn' }));
  /* what a tab's New took the place of is in that app's earlier versions */
  const olds = { store: { 'jek-raytracer-session-v1': { cloudOf: null, keptBy: 'x', keptAt: 9, name: 'Untitled bench', elements: [] }, 'jek-raytracer-snapshots': [{ t: Date.now() - HOUR, why: 'Before a new bench', name: 'My first laser', n: 2, json: '{}' }, { t: 5, why: 'Autosave', name: 'Older', n: 1, json: '{}' }] } };
  const before = p => p.evaluate(() => { const n = document.getElementById('homeBefore'); return n && [n.textContent, n.querySelector('button').title].join(' | '); });
  await visit('Earlier versions, a free account', async (p, ok) => {
    const said = await before(p); await p.click('#homeBefore button'); const opened = await p.evaluate(() => window.__opened.pop());
    ok('SU-133: with nothing but an empty bench in the app, Files says there are earlier versions, and opens the app at them', /JEKray \(2\) \| The last is “My first laser”/.test(said) && /jekray\.html#versions$/.test(opened[0]), [said, opened]);
  }, Object.assign({ free: true, wait: '#homeBefore', usage: 0 }, olds));
  await visit('Kept work beside no cloud files', async (p, ok) => {
    const said = await p.textContent('.rt-hempty'); ok('SU-133: under work kept in this browser it is said that the cloud has none, not that there is none', /^No files in the cloud yet/.test(said), said);
  }, Object.assign(keeps(), { data: D => { D.benches[WS].length = 0; D.folders[WS].length = 0; }, wait: '.rt-hempty' }));
  await visit('Signed out part way', async (p, ok, t, calls) => {
    calls.fail = () => ({ status: 401, message: 'Sign in' }); await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await p.waitForSelector('#homeSignIn');
    const said = await p.textContent('.rt-hsignin'), rows = await kept(p); await p.click('[data-kept=jekion] button'); const opened = await p.evaluate(() => window.__opened.pop());
    ok('SU-137: signed out part way, it says so, that the files are in the cloud still, and lists the changes that are not', /You have been signed out/.test(said) && /still in the cloud/.test(said) && /Sign in again/.test(said) && /jekion:Quadrupole trap/.test(rows) && /#cloud=b2$/.test(opened[0]), [said.slice(0, 200), rows, opened]);
  }, keeps());
  await visit('Loaded with the service out of reach', async (p, ok, t, calls) => {
    calls.fail = () => 'offline'; await p.reload(); await p.waitForSelector('#homeAway'); const said = await p.textContent('.rt-hsignin');
    calls.fail = null; await p.waitForSelector('[data-bench=b1]', { timeout: 20000 }).catch(() => {}); const back = await p.locator('[data-bench=b1]').count();
    ok('FB-113: loaded while the service cannot be reached, it does not say to sign in to see the files, and shows them by itself once it can be', /cannot be shown just now/.test(said) && !/Sign in to see your files/.test(said) && back === 1, [said.slice(0, 200), back]);
  });
  await visit('No connection, and changes made since', async (p, ok, t, calls) => {
    const marks = () => p.evaluate(() => [...document.querySelectorAll('.rt-hwaits')].map(x => x.closest('[data-bench]').dataset.bench).join()), was = await marks();
    calls.fail = () => 'offline'; await p.evaluate(() => { localStorage.setItem('jek-raytracer-session-v1', JSON.stringify({ cloudOf: 'b1', keptBy: 'x', keptAt: Date.now(), cloudLink: { id: 'b1', dirty: true }, name: 'Spectrophotometer', elements: [{ id: 'a' }] })); window.dispatchEvent(new Event('focus')); });
    await p.waitForSelector('#homeOff:not([hidden])'); const off = await marks(); calls.fail = null;
    await p.waitForSelector('#homeOff[hidden]', { state: 'attached', timeout: 9000 }); await p.waitForTimeout(300); const on = await marks(), strip = await p.textContent('#stripSend'); await p.click('#stripSend'); const opened = await p.evaluate(() => window.__opened.pop());
    ok('SU-134: with no connection the list as it was still marks what was changed since; it looks again by itself, and says how to send them, with the way', was === '' && off === 'b1' && on === 'b1' && /open to send/.test(strip) && /jekray\.html#cloud=b1$/.test(opened[0]), [was, off, on, strip, opened]);
  });
  await visit('A search in the Bin', async (p, ok, t) => {
    const names = () => p.evaluate(() => [...document.querySelectorAll('.rt-hcard[data-bench] .rt-hname')].map(x => x.textContent));
    await p.keyboard.press('Control+a'); await p.keyboard.press('Delete'); await p.click('#spaceAskOk'); await t.said(/moved to the bin/); await t.rail('Bin'); const all = await names(), hint = await p.getAttribute('#homeSearch', 'placeholder');
    await p.fill('#homeSearch', all[0].slice(0, 5)); await drawn(p, 600); const found = await names(), at = await p.textContent('#homeCrumbs'), restore = await p.locator('.rt-hrestore').count();
    await p.fill('#homeSearch', 'zzz'); await drawn(p, 600); const none = await p.textContent('.rt-hempty'); await p.fill('#homeSearch', ''); await drawn(p, 600); const back = await names();
    ok('SU-46: a search in the Bin is of the Bin, and stays there', hint === 'Search the Bin' && all.length > found.length && found.length > 0 && found.every(n => n.toLowerCase().includes(all[0].slice(0, 5).toLowerCase())) && /Bin/.test(at) && restore === found.length && /Nothing in the Bin/.test(none) && back.length === all.length, [hint, all, found, at, restore, none, back]);
  });
  await visit('Where a found file is, on a phone', async (p, ok) => {
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300); await p.fill('#homeSearch', 'lens'); await drawn(p, 700);
    const at = await p.evaluate(() => { const w = document.querySelector('.rt-hwhere'), r = document.createRange(); r.selectNodeContents(w.firstChild); return [w.textContent, Math.round(r.getBoundingClientRect().top), Math.round(w.lastElementChild.getBoundingClientRect().top)]; });
    ok('Small: \u201cin\u201d and the folder\u2019s name are on one line', /^in ?Levisense/.test(at[0]) && Math.abs(at[1] - at[2]) < 6, at);
  });
  await visit('A folder put back', async (p, ok, t) => {
    await t.menu('.rt-hcard.folder:has-text("Levisense")', 'Delete'); await p.click('#spaceAskOk'); await t.said(/moved to the bin/); await t.undo(); await t.said(/Put back/); const said = await t.toast();
    ok('Small: a folder\u2019s Undo counts files and folders as they were counted', /^Put back 3 files and 1 folder/.test(said), said);
  });
  await visit('A free account', async (p, ok, t) => {
    const foot = await p.textContent('#homeStrip'); await t.rail('Recent'); const recent = await p.textContent('#homeList');
    ok('SU-9: no storage shown that a free account cannot use; Recent says where the work is', !/used/.test(foot) && /each app keeps yours in this browser/.test(recent), [foot, recent]);
  }, { free: true, wait: '.rt-hempty', usage: 0 });
  const mirror = (o = {}) => ({ id: 'm', type: 'mirror', name: 'M1', x: 0, y: 0, length: 25.4, ...o }), doc = (els, o = {}) => ({ format: 'jekray', version: 1, name: 'Spectrophotometer', elements: els, fibres: [], ...o });
  await visit('Compare', async (p, ok, t, calls) => {
    const long = 'Run at 20 °C with the cell filled and the lamp warmed for an hour, then ';
    calls.data.contents = { 'b1@6': doc([mirror()], { notes: long + 'once more', view: { cx: 1 } }), 'b1@7': doc([mirror({ length: 30, named: true, k: 0, reflect: 100, beamView: 'field' })], { notes: long + 'twice', view: { cx: 9 }, tab: 'b2', maxBounces: 200 }) };
    await t.menu('.rt-hcard[data-bench=b1]', 'History'); await p.waitForSelector('.rt-hevs'); await p.click('.rt-hev >> nth=0 >> text=Compare…'); await p.waitForSelector('.rt-hev.cmp');
    const picked = await p.evaluate(() => [...document.querySelectorAll('.rt-hev.cmp')].map(x => x.querySelector('.what').textContent).join());
    ok('SU-128: the version picked to compare is marked', /^Version 7 to compare/.test(picked), picked);
    await p.click('text=Compare with v7'); await p.waitForSelector('#diffBody .rt-difflist'); const said = await p.textContent('#diffBody'), rows = await p.evaluate(() => [...document.querySelectorAll('#diffBody .fields')].map(x => x.textContent));
    ok('SU-13: Compare lists what was changed, by the panel’s names with units, and counts what it lists', /: 2 changes\./.test(said) && rows[0] === 'Width: 25.4 to 30 mm' && rows.length === 2, [said, rows]);
    ok('SU-128: a long value is shown from where it differs', /once more/.test(rows[1]) && /twice/.test(rows[1]), rows);
  });
  await visit('Copies', async (p, ok, t, calls) => {
    const b3 = t.me().find(x => x.id === 'b3'), b1 = t.me().find(x => x.id === 'b1');
    await t.rail('Levisense'); await t.menu('.rt-hcard[data-bench=b3]', 'Make a copy…'); const box = await p.textContent('#spaceNameDialog'), name = await p.inputValue('#spaceNameInput');
    await p.click('#spaceNameOk'); await t.said(/Made the copy/); const note = await t.toast();
    ok('SU-32: “Make a copy”, in the page’s own box, names the folder', /It goes in the folder “Levisense”/.test(box) && name === 'Michelson, 1064 nm (copy)' && /in the folder “Levisense”$/.test(note), [box, name, note]);
    // a copy's changes brought into what it was made from
    b3.forked_from = { id: 'b1', version: 6, name: 'Spectrophotometer' }; b1.content = JSON.stringify(doc([mirror({ named: true })])); b3.content = JSON.stringify(doc([mirror({ length: 30, k: 0 }), { id: 's', type: 'screen', name: 'Screen', x: 5 }], { view: { cx: 3 } })); calls.data.contents = { 'b1@6': doc([mirror()]) };
    await t.rail('My files'); await t.rail('Levisense'); const from = await p.textContent('.rt-hcard[data-bench=b3] .rt-hfork'); await t.menu('.rt-hcard[data-bench=b3]', 'Bring its changes into “Spectrophotometer”…');
    await p.waitForSelector('#mergeBody .rt-difflist'); const m = await p.textContent('#mergeBody'), title = await p.textContent('#mergeTitle'), n = await p.textContent('#mergeCount'), listed = await p.locator('#mergeBody .rt-difflist > li').count();
    ok('SU-32: a copy says where it came from, and its menu offers its changes to it', from === 'from “Spectrophotometer”' && title === 'Bring the changes of “Michelson, 1064 nm” into “Spectrophotometer”', [from, title]);
    ok('SU-13: a merge counts what it lists', n === '2 changes go in' && listed === 2 && /Width: 25.4 to 30 mm/.test(m) && /Nothing clashes/.test(m), [n, listed, m]);
  });
  await visit('Downloads', async (p, ok, t) => {
    const got = async go => { const [d] = await Promise.all([p.waitForEvent('download'), go()]); return d.suggestedFilename(); };
    t.me().find(x => x.id === 'b1').content = JSON.stringify(doc([])); t.me().find(x => x.id === 'b2').content = JSON.stringify({ format: 'jekion', name: 'Q' });
    const names = [await got(() => t.menu('.rt-hcard[data-bench=b1]', 'Download')), await got(() => t.menu('.rt-hcard[data-bench=b2]', 'Download'))]; Object.assign(t.me().find(x => x.id === 'b5'), { name: 'BBAR', content: JSON.stringify({ format: 'jekfilm', name: 'BBAR' }) }); await t.rail('Absorption');
    names.push(await got(() => t.menu('.rt-hcard[data-bench=b5]', 'Download')));
    ok('SU-30: a bench and a coating have Download, each as its app’s own file', names[0] === 'Spectrophotometer.jekray' && names[1] === 'Quadrupole trap.jekion' && names[2] === 'BBAR.coat', names);
    await p.click('#homeExport'); const what = await ask(p), zip = await got(() => p.click('#spaceAskOk'));
    ok('SU-70: Download everything says what is in it, and to unzip it', /in its folders/.test(what) && /Bin is not in it/.test(what) && /Unzip it first/.test(what) && /zip$/.test(zip), [what, zip]);
  });
}
const box0 = (p, sel) => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { t: r.top, b: r.bottom, l: r.left, r: r.right }; }, sel);
const base0 = p => new URL(p.url()).origin;
/* ---------- on a phone (412 px across), and a wide window as it was ---------- */
const twins = D => {
  const T = D.benches[WS][0].updated_at, twin = (id, days, size) => ({ id, name: 'Trap for the levitated nanosphere, 1550 nm', tool: 'jekray', folder_id: null, workspace_id: WS, updated_at: T - days * 24 * HOUR, size_bytes: size, version: 1 });
  D.benches[WS].push(twin('t1', 1, 22000), twin('t2', 9, 15400));
  D.folders[WS].push({ id: 'f9', name: 'Measurements_for_the_absorption_paper_of_autumn_2026', parent_id: null });
};
async function phone(visit) {
  const PLACES = ['JEKray', 'Optics designer', 'Coating designer', 'JEKrf', 'RF designer', 'JEKion', 'JEKcad', 'My files', 'Absorption', 'Levisense', 'Levitation lab', 'Recent', 'My links', 'Bin', 'Download everything (.zip)'];
  const WIDE = ['My files', 'Absorption', 'Levisense', 'Levitation lab', 'Recent', 'Shared links', 'Bin', 'Download everything (.zip)'];
  const at412 = { width: 412, height: 772 }, isOpen = p => p.evaluate(() => { const r = document.getElementById('homeRail'); return r.classList.contains('open') && getComputedStyle(r).visibility === 'visible' && r.contains(document.activeElement); });
  const closed = p => p.evaluate(() => getComputedStyle(document.getElementById('homeRail')).visibility === 'hidden' && document.activeElement.id === 'homeMenu' && !document.getElementById('homeMain').inert);
  const open = async p => { await p.click('#homeMenu'); await p.waitForTimeout(300); };
  await visit('On a phone, the drawer', async (p, ok, t) => {
    await p.setViewportSize(at412); await p.waitForTimeout(400);
    await open(p); const was = await isOpen(p), missed = [];
    for (const name of PLACES) {
      const b = p.locator('#homeRail button').filter({ has: p.locator('xpath=self::*[starts-with(normalize-space(.), "' + name + '")]') }).first();
      try { await b.click({ trial: true, timeout: 1500 }); const r = await b.boundingBox(); if (r.x < 0 || r.x + r.width > 412 || r.height < 40) missed.push([name, r]); } catch (err) { missed.push(name); }
    }
    ok('SU-92, 103: on a phone every place in the rail can be pressed, in the drawer, by its name', was && !missed.length, [was, missed]);
    const inside = []; await p.focus('#homeExport'); await p.keyboard.press('Tab'); inside.push(await isOpen(p)); await p.keyboard.press('Shift+Tab'); inside.push(await p.evaluate(() => document.activeElement.id === 'homeExport'));
    await p.keyboard.press('Escape'); await p.waitForTimeout(300); const shut = [await closed(p)];
    await open(p); await p.mouse.click(400, 500); await p.waitForTimeout(300); shut.push(await closed(p));
    await p.fill('#homeSearch', 'trap'); await drawn(p, 600); await open(p); await p.goBack(); await p.waitForTimeout(400); shut.push(await closed(p) && (await t.benches()).length > 0 && await p.inputValue('#homeSearch') === 'trap');
    ok('On a phone the drawer keeps the focus, and Escape, a tap beside it and Back close it, the place and the search as they were', inside.every(Boolean) && shut.every(Boolean), [inside, shut]);
    await open(p); await p.click('#homeRail .rt-htgo:has-text("Levisense")'); await p.waitForSelector('.rt-hcard[data-bench=b3]'); await p.waitForTimeout(300); const there = [await closed(p), new URL(p.url()).hash];
    await p.goBack(); await p.waitForSelector('.rt-hcard[data-bench=b1]'); const back = [await closed(p), new URL(p.url()).hash];
    ok('On a phone a place chosen closes the drawer, and one Back is the place before', there.join() === 'true,#folder=f1' && back.join() === 'true,#files', [there, back]);
  }, { data: twins });
  await visit('On a phone, the list', async (p, ok, t) => {
    await p.setViewportSize(at412); await p.waitForTimeout(400);
    const small = () => p.evaluate(() => [...document.querySelectorAll('#home button, #home select, #home a, #home input')].filter(e => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().height < 39.5).map(e => e.id || e.className));
    const wide = [], low = [];
    for (const width of [412, 360]) for (const rows of [false, true]) for (const hash of ['files', 'recent', 'bin', 'links', 'app=jekray', 'versions=b1', 'ws=w_lab']) {
      await p.setViewportSize({ width, height: 700 });
      await p.evaluate(([rows, hash]) => { localStorage.setItem('jek-home-view', JSON.stringify({ rows })); history.replaceState(null, '', location.pathname + (hash ? '#' + hash : '')); }, [rows, hash]);
      await p.reload(); await p.waitForSelector('#homeRail h2', { state: 'attached' }); await p.waitForTimeout(150);
      const over = await p.evaluate(() => ['homeMain', 'homeList', 'homeTools'].map(id => document.getElementById(id)).concat(document.documentElement).filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.id || 'page'));
      if (over.length) wide.push([width, rows, hash, over]);
      const s = await small(); if (s.length) low.push([width, rows, hash, s]);
    }
    ok('SU-103: on a phone no page is wider than its window, as cards or a list', !wide.length, wide);
    ok('On a phone everything to press is 40 px high', !low.length, low);
    await p.setViewportSize(at412); await p.evaluate(() => { localStorage.setItem('jek-home-view', '{"rows":true}'); history.replaceState(null, '', location.pathname + '#files'); });
    // (on a day of the files' own year, and a year on, when a date has its year with it)
    for (const [when, now, dated] of [['the year they were saved', '2026-11-08T12:00:00Z', /\d \w+ \d\d:\d\d.* KB/], ['the year after', '2027-01-01T12:00:00Z', /\d \w+ 2026 \d\d:\d\d.* KB/]]) {
      await p.clock.setFixedTime(new Date(now)); await p.reload(); await p.waitForSelector('.rt-hcard[data-bench=t1]');
      const said = await p.evaluate(() => ['t1', 't2'].map(id => { const c = document.querySelector('.rt-hcard[data-bench=' + id + '] .rt-hinfo'), n = c.querySelector('.rt-hname'), s = c.querySelector('small'); return { name: n.textContent, cut: n.scrollHeight > n.clientHeight + 1 || s.scrollWidth > s.clientWidth + 1, more: s.innerText }; }));
      ok('SU-91, 102: in a phone’s list a long name is whole, and two of one name are told apart by date and size, ' + when, said[0].name === said[1].name && !said.some(x => x.cut) && said[0].more !== said[1].more && said.every(x => dated.test(x.more)), said);
    }
    const ticks = () => p.evaluate(() => [...document.querySelectorAll('.rt-hpick')].filter(x => x.checkVisibility({ visibilityProperty: true })).length), none = await ticks();
    await t.menu('.rt-hcard[data-bench=t1]', 'Select'); const all = await ticks(); await p.click('.rt-hcard[data-bench=t2]', { position: { x: 200, y: 20 } });
    const n = await p.evaluate(() => document.querySelectorAll('.rt-hcard.picked').length), opened = await p.evaluate(() => window.__opened.length);
    ok('On a phone Select in the ⋯ menu shows the ticks, and a tap then picks', none === 0 && all > 2 && n === 2 && opened === 0, [none, all, n, opened]);
  }, { data: twins });
  await visit('A wide window', async (p, ok) => {
    await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(300);
    const r = await p.evaluate(() => { const e = document.getElementById('homeRail'), b = e.getBoundingClientRect(), s = getComputedStyle(e); return { box: [b.left, b.width, Math.round(innerHeight - b.bottom)], at: s.position, seen: s.visibility, menu: getComputedStyle(document.getElementById('homeMenu')).display, h: e.querySelector('.rt-htgo').offsetHeight,
      words: [...e.querySelectorAll('button > span:not(.rt-htwist), #homeExport')].map(x => x.textContent) }; });
    ok('The rail of a wide window (1366 px): 15rem down the side between the commands and the strip, the workspaces and their folders first, then Recent, the links and the Bin; no apps, no menu button', r.box.slice(0, 2).join() === '0,240' && r.box[2] > 20 && r.at === 'static' && r.seen === 'visible' && r.menu === 'none' && r.h < 34 && r.words.join() === WIDE.join(), r);
    // narrower, the commands are marks with their names in tips, and the details give way; nothing is wider than the window
    await p.setViewportSize({ width: 1024, height: 768 }); await p.waitForTimeout(400);
    const m = await p.evaluate(() => ({ words: [...document.querySelectorAll('#homeCmd .w')].filter(x => x.offsetWidth).length, tips: [...document.querySelectorAll('#homeCmd button')].filter(x => x.offsetWidth).every(x => x.title && (x.getAttribute('aria-label') || x.id === 'homeNew')), side: document.getElementById('homeDetails').offsetWidth, over: document.documentElement.scrollWidth > innerWidth || document.getElementById('homeMain').scrollWidth > document.getElementById('homeMain').clientWidth }));
    ok('At 1024 px the commands are marks with tips, and the details give way', !m.words && m.tips && !m.side && !m.over, m);
  });
}
/* ---------- like a computer's own folders (the owner, 26 Dec 2026) ---------- */
async function folders(visit) {
  const off = (p, id) => p.evaluate(i => { const b = document.getElementById(i); return b.getAttribute('aria-disabled') === 'true' ? b.title : ''; }, id), crumbs = p => p.textContent('#homeCrumbs');
  const sel = p => p.evaluate(() => [...document.querySelectorAll('.rt-hcard.picked')].map(c => c.dataset.bench || c.dataset.folder).join());
  await visit('Back, Forward and Up', async (p, ok, t) => {
    const start = [await off(p, 'homeBack'), await off(p, 'homeFwd'), await off(p, 'homeUp')];
    await p.dblclick('.rt-hcard[data-folder=f2]'); await p.waitForSelector('.rt-hcard[data-folder=f3]'); await p.dblclick('.rt-hcard[data-folder=f3]'); await p.waitForSelector('.rt-hcard[data-bench=b7]');
    await p.click('#homeBack'); await p.waitForSelector('.rt-hcard[data-folder=f3]'); const back = [await crumbs(p), await off(p, 'homeFwd')];
    await p.reload(); await p.waitForSelector('.rt-hcard[data-folder=f3]'); const kept = await off(p, 'homeFwd');
    await p.click('#homeFwd'); await p.waitForSelector('.rt-hcard[data-bench=b7]'); const fwd = [await crumbs(p), await off(p, 'homeFwd')];
    await p.click('#homeUp'); await p.waitForSelector('.rt-hcard[data-folder=f3]'); await p.keyboard.press('Backspace'); await p.waitForSelector('.rt-hcard[data-bench=b1]'); const up = await crumbs(p);
    ok('Back, Forward and Up go where they say, are greyed with a reason where there is nowhere to go, and still know after a reload', start.every(Boolean) && back.join() === 'My files › Absorption,' && !kept && fwd[0] === 'My files › Absorption › Old runs' && fwd[1] && up === 'My files', [start, back, kept, fwd, up]);
    await p.dragAndDrop('.rt-hcard[data-bench=b1]', '#homeRail [data-tree=f3] .rt-htgo').catch(() => {}); await t.rail('Absorption'); await p.dragAndDrop('.rt-hcard[data-bench=b5]', '#homeCrumbs .rt-link >> nth=0'); await t.said(/Moved/);
    ok('A file dropped on a part of the path is moved there', !t.me().find(b => b.id === 'b5').folder_id, t.me().find(b => b.id === 'b5'));
  });
  await visit('The tree of a team', async (p, ok, t, calls) => {
    calls.data.folders.w_lab.push({ id: 'g1', name: 'Rigs', parent_id: null });
    await p.click('#homeRail .root:has-text("Levitation lab") .rt-htwist'); await p.waitForSelector('[data-tree=g1]'); await p.dragAndDrop('.rt-hcard[data-bench=b1]', '[data-tree=g1] .rt-htgo'); await p.click('#spaceAskOk'); await t.said(/Moved/);
    const moved = calls.data.benches.w_lab.find(b => b.id === 'b1');
    await p.click('[data-tree=g1] .rt-htgo'); await p.waitForSelector('.rt-hcard[data-bench=b1]');
    ok('A team opens in the tree with its folders, one of which takes a file dropped on it, asked first', moved && moved.folder_id === 'g1' && await crumbs(p) === 'Levitation lab › Rigs', [moved, await crumbs(p)]);
  });
  await visit('The keys of the list', async (p, ok) => {
    await p.keyboard.press('ArrowDown'); const first = await sel(p); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Shift+ArrowDown'); const run = await sel(p);
    await p.keyboard.press('s'); const named = await sel(p); await p.keyboard.press('Control+Home'); await p.keyboard.press(' ').catch(() => {}); await p.waitForTimeout(950); await p.keyboard.press(' '); const two = await sel(p);
    ok('The arrows select, Shift takes a run, a letter jumps to a name, Ctrl leaves what is selected, and the space bar adds one', first === 'f2' && run === 'f1,b2' && named === 'b1' && two === 'f2,b1', [first, run, named, two]);
    await p.keyboard.press('Home'); await p.keyboard.press('Enter'); await p.waitForSelector('.rt-hcard[data-folder=f3]'); await p.keyboard.press('Alt+ArrowUp'); await p.waitForSelector('.rt-hcard[data-bench=b1]');
    ok('Enter opens a folder, Alt+Up goes up out of it', await crumbs(p) === 'My files', await crumbs(p));
  });
  await visit('Cut and paste', async (p, ok, t) => {
    const why = [await off(p, 'cmdCut'), await off(p, 'cmdPaste')];
    await t.pick('b1'); await p.click('#cmdCut'); const faded = await p.evaluate(() => !!document.querySelector('[data-bench=b1].cut')); await p.keyboard.press('Escape'); const letGo = [await p.evaluate(() => !!document.querySelector('.cut')), await off(p, 'cmdPaste')];
    await p.keyboard.press('Control+x'); const here = await off(p, 'cmdPaste'); await t.rail('Levisense'); await p.keyboard.press('Control+v'); await t.said(/Moved/); await p.waitForTimeout(200);
    ok('Cut fades it, Escape lets go; pasted elsewhere it is moved, and selected there', why.every(Boolean) && faded && !letGo[0] && letGo[1] && /here already/.test(here) && t.me().find(b => b.id === 'b1').folder_id === 'f1' && await sel(p) === 'b1' && !!(await off(p, 'cmdPaste')), [why, faded, letGo, here, await sel(p)]);
    await t.undo(); await t.said(/Put back/); ok('and its Undo puts it back', !t.me().find(b => b.id === 'b1').folder_id, 'not back');
    // a folder, not into itself
    await t.rail('My files'); await p.click('.rt-hcard[data-folder=f2] .rt-hname'); await p.keyboard.press('Control+x'); await t.rail('Absorption');
    ok('A folder cut cannot be pasted into itself, and the tip says so', /cannot go into itself/.test(await off(p, 'cmdPaste')), await off(p, 'cmdPaste'));
  });
  await visit('Copy and paste', async (p, ok, t) => {
    await t.pick('b1'); await p.keyboard.press('Control+c'); await p.keyboard.press('Control+v'); await t.said(/Copied “Spectrophotometer” to My files/); const beside = t.me().find(b => b.id === 'bcopy');
    await t.rail('Levisense'); await p.mouse.click(600, 600, { button: 'right' }); await p.click('.rt-hmenu button:has-text("Paste")'); await t.said(/to “Levisense”/); const away = t.me().find(b => b.id === 'bcopy2');
    ok('Copy then Paste makes a copy in the place pasted into, named (copy) beside the original', beside && beside.name === 'Spectrophotometer (copy)' && !beside.folder_id && away && away.name === 'Spectrophotometer' && away.folder_id === 'f1' && t.sent(/fork$/).length === 2, [beside, away]);
    await t.undo(); await t.said(/Put back/); ok('and its Undo bins the copy', !t.me().some(b => b.id === 'bcopy2') && t.me().some(b => b.id === 'b1'), t.me().map(b => b.id));
    await t.rail('My files'); await p.click('#homeRail [data-tree=f2] .rt-htwist'); await p.click('#homeRail [data-tree=f3] .rt-htgo'); await p.waitForSelector('[data-bench=b10]'); await t.pick('b10'); const file = await off(p, 'cmdCopy'); await t.rail('My files'); await p.click('.rt-hcard[data-folder=f1] .rt-hname');
    ok('An uploaded file and a folder have no copy here: the button’s tip says so', /uploaded file cannot be copied here/.test(file) && /folder cannot be copied/.test(await off(p, 'cmdCopy')), [file, await off(p, 'cmdCopy')]);
    await t.pick('b1'); await p.keyboard.press('Control+c'); await t.rail('Levitation lab'); await p.keyboard.press('Control+v'); const q = await p.textContent('#spaceAskDialog'); await p.click('#spaceAskDialog button >> text=Cancel');
    ok('Pasted into a team, it asks first', /Everyone in Levitation lab will be able to open the copy/.test(q) && t.sent(/fork$/).length === 2, q);
  });
  await visit('The details', async (p, ok, t) => {
    const side = () => p.textContent('#homeDetails'), none = await side(); await t.pick('b1'); const one = await side(); await t.pick('b1', 'b2'); const two = await side();
    ok('The details: the place, then the file selected with what can be done to it, then the count and sizes of several', /^My files/.test(none) && /^SpectrophotometerJEKray benchFolderMy filesChanged.*Size18 KBKeptIn the cloud, version 7Open in JEKrayHistoryDownload$/.test(one) && /^2 selected2 filesSize27 KB/.test(two), [none, one, two]);
    await p.click('#cmdDetails'); await p.reload(); await p.waitForSelector('.rt-hcard'); await p.waitForTimeout(200); const away = await p.isVisible('#homeDetails'); await p.click('#cmdDetails');
    ok('Details puts them away, for the next visit too, and brings them back', !away && await p.isVisible('#homeDetails'), away);
    await t.view('Pictures'); await p.reload(); await p.waitForSelector('.rt-hcard'); ok('Pictures is kept for the next visit', !!(await p.$('.rt-hpics')), 'a list');
  });
  await visit('The switcher', async (p, ok, t) => {
    await p.click('#btnSpace'); const menu = await p.evaluate(() => [...document.querySelectorAll('#suiteMenu [role=menuitem]')].map(x => (x.classList.contains('sub') ? '- ' : '') + x.textContent).join());
    const at = () => p.evaluate(() => (document.activeElement.dataset || {}).place), here = await at(); await p.keyboard.press('ArrowDown'); const next = await at(); await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowUp'); const up = await at(); await p.keyboard.press('Escape');
    const shut = [await p.evaluate(() => document.activeElement.id), !!(await p.$('#suiteMenu'))]; await p.click('#btnSpace'); await p.mouse.click(700, 600); shut.push(!!(await p.$('#suiteMenu')));
    ok('JEKsuite’s mark opens its home, the files, the apps with their designers and the account, the place shown marked; the arrows, Escape and a press beside it', menu === 'JEKsuite home,Filesyou are here,JEKray,- Optics designer,- Coating designer,JEKcad,JEKrf,- RF designer,JEKion,Account, plan and teams' && here === 'files' && next === 'jekray' && up === 'home' && shut.join() === 'btnSpace,false,false', [menu, here, next, up, shut]);
    await p.click('#btnSpace'); await p.click('#suiteMenu [data-place=jekcad]'); const cad = await p.evaluate(() => window.__opened.pop()); await p.click('#btnSpace'); await p.click('#suiteMenu [data-place=account]'); await p.waitForSelector('.rt-acctmenu'); await p.keyboard.press('Escape');
    await p.click('#btnSpace'); await p.click('#suiteMenu [data-place=home]'); await p.waitForSelector('#startFiles', { state: 'visible' });
    ok('and each goes there: an app to its tab, the home on the page itself', cad.join() === '/jek/tools/jekcad.html,jekcad' && await p.evaluate(() => location.hash) === '', cad);
  });
  await visit('A search in a folder', async (p, ok, t) => {
    await t.rail('Absorption'); await p.fill('#homeSearch', 'r'); await drawn(p, 600); const inside = (await t.benches()).sort().join(), said = await p.textContent('#homeScope');
    await p.click('#homeScope button'); await p.waitForTimeout(400); const all = await t.benches();
    ok('A search is of the folder shown and all inside it, with a way to search everything', inside === 'b5,b7' && /Search all of My files/.test(said) && all.includes('b1') && all.includes('b9'), [inside, said, all]);
    await p.click('#homeBack'); await p.waitForTimeout(400); ok('Back leaves the search for the folder', await crumbs(p) === 'My files › Absorption' && await p.inputValue('#homeSearch') === '', await crumbs(p));
  });
}
const GROUPS = [saying, finding, layout, decided, phone, folders];
