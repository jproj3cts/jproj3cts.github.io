/* The faults of the visits (test/usersim/SUITE-BUGS.md) that JEKsuite has been cured of, each with a check that fails without
   its repair: run after browser.mjs, against the same stand-in API. checkFaults(pw, base) returns [{ name, ok, why }]. */
import { WS, route } from './fake-api.mjs';

const HOUR = 3600e3;
export async function checkFaults(pw, base) {
  const out = [], b = await pw.chromium.launch(), url = base + '/jek/tools/jeksuite.html';
  /* a page of its own for each group of checks: what it does and what it needs */
  const visit = async (name, run, opts = {}) => {
    const p = await b.newPage({ viewport: { width: 1300, height: 860 } }), errs = [];
    p.setDefaultTimeout(5000); p.on('pageerror', e => errs.push(e.message));
    const ok = (what, pass, why) => out.push({ name: what, ok: !!pass, why: pass ? '' : JSON.stringify(why) });
    try {
      const calls = await route(p, Object.assign({ signedIn: true }, opts));
      if (opts.data) opts.data(calls.data);
      await p.goto(url + (opts.hash || ''));
      await p.waitForSelector(opts.wait || '.rt-hcard'); await p.waitForTimeout(250);
      await run(p, ok, tools(p, calls), calls);
    } catch (err) { ok(name + ': ran to its end', false, err.message.slice(0, 400)); }
    ok(name + ': no page errors', !errs.length, errs);
    await p.close();
  };
  try { for (const g of GROUPS) await g(visit); } finally { await b.close(); }
  return out;
}
const tools = (p, calls) => ({
  toast: () => p.evaluate(() => document.getElementById('homeToast').textContent),
  said: re => p.waitForFunction(s => new RegExp(s).test(document.getElementById('homeToast').textContent), re.source),
  benches: () => p.evaluate(() => [...document.querySelectorAll('.rt-hcard[data-bench]')].map(c => c.dataset.bench)),
  rail: async t => { await p.evaluate(t => [...document.querySelectorAll('#homeRail button')].find(x => x.textContent.startsWith(t)).click(), t); await p.waitForTimeout(300); },
  menu: async (sel, item) => { await p.click(sel + ' .rt-hmore'); await p.evaluate(t => [...document.querySelectorAll('.rt-hmenu button')].find(x => x.textContent === t).click(), item); },
  sent: re => calls.filter(c => re.test(c)),
  me: () => calls.data.benches[WS],
  undo: () => p.click('#homeToast button'),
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
    await p.evaluate(() => { for (const c of [...document.querySelectorAll('.rt-hcard[data-bench] .rt-hpick')].slice(0, 9)) c.click(); });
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
    await p.dragAndDrop('.rt-hcard[data-bench=b1]', '#homeRail button:has-text("Levitation lab")'); await t.said(/Moved/); await t.undo(); await t.said(/Put back/);
    ok('SU-11: a move to another workspace too', t.me().some(x => x.id === 'b1'), t.me().map(x => x.id));
  });
  await visit('No connection', async (p, ok, t, calls) => {
    calls.fail = () => 'offline';
    await t.rail('Levisense');
    const off = await p.evaluate(() => ({ cards: document.querySelectorAll('.rt-hcard[data-bench]').length, note: document.getElementById('homeOff').textContent, crumbs: document.getElementById('homeCrumbs').textContent }));
    ok('SU-24: with no connection the list stays, with plain words and Try again', off.cards === 2 && /^There is no connection, so this is the list as it last was\. Try again$/.test(off.note) && off.crumbs === 'My benches', off);
    await p.click('#homeNewFolder'); await p.fill('.rt-hnewfolder input', 'Traps'); await p.keyboard.press('Enter'); await t.said(/not made/);
    const kept = await p.evaluate(() => (document.querySelector('.rt-hnewfolder input') || {}).value), said = await t.toast();
    await p.keyboard.press('Enter'); await p.waitForTimeout(200);
    ok('SU-25: a new folder that fails says what was not done and why; the name typed stays in its box, and Enter tries again', kept === 'Traps' && said === 'The folder “Traps” was not made: there is no connection. Try again when you are online.' && t.sent(/^POST .*folders$/).length === 2, [kept, said, t.sent(/^POST/)]);
    await p.keyboard.press('Escape');
    await p.dragAndDrop('.rt-hcard[data-bench=b1]', '.rt-hcard.folder[data-folder=f1]'); await t.said(/Not moved/);
    ok('SU-25: a move that fails says so', /^Not moved: there is no connection/.test(await t.toast()), await t.toast());
    calls.fail = null;
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    await p.waitForSelector('.rt-hcard[data-bench=b3]');
    ok('SU-24: online again, it goes by itself to the folder asked for', await p.evaluate(() => document.getElementById('homeOff').hidden && document.getElementById('homeCrumbs').textContent === 'My benches › Levisense'), 'not there');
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
    const ch = p.waitForEvent('filechooser'); await p.click('#homeUpload');
    await (await ch).setFiles([f('a.stl'), f('b.stl'), f('notes.txt')]); await t.said(/Kept/);
    const said = await t.toast();
    ok('SU-63: several uploaded, one refused: one note, of what was kept and what was not and why', /^Kept 2 files in the folder\. Not kept: “notes\.txt” \(the folders keep/.test(said), said);
  });
  await visit('The bin', async (p, ok, t, calls) => {
    await p.evaluate(async () => { for (const i of ['b1', 'b3', 'b7']) await fetch('http://localhost:8787/v1/benches/' + i, { method: 'DELETE' }); });
    await t.rail('Bin');
    const bin = await p.evaluate(() => ({ note: /30 days/.test(document.getElementById('homeList').textContent), days: [...document.querySelectorAll('.rt-hcard[data-bench] .rt-hinfo small:not(.rt-hwhere)')].map(x => / · 30 days left/.test(x.textContent)), restore: document.querySelectorAll('.rt-hcard .rt-hrestore').length }));
    ok('SU-114: the bin says 30 days with something in it, the days left on each, and Restore on each card', bin.note && bin.days.length === 3 && bin.days.every(Boolean) && bin.restore === 3, bin);
    await p.click('.rt-hcard[data-bench=b7] .rt-hrestore'); await t.said(/Restored/);
    const one = await t.toast();
    await p.waitForFunction(() => document.querySelectorAll('.rt-hcard[data-bench]').length === 2);
    await p.keyboard.press('Control+a'); await p.click('#homePicked .rt-btn:has-text("Restore")'); await t.said(/Restored 2/);
    ok('SU-46: what is restored says where it went', one === 'Restored “First absorption run” to “Absorption › Old runs”' && await t.toast() === 'Restored 2 benches: 1 to “Levisense”, 1 to My benches' || /^Restored 2 benches: 1 to My benches, 1 to “Levisense”$/.test(await t.toast()), [one, await t.toast()]);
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
    await p.click('#homeNewFolder'); await p.fill('.rt-hnewfolder input', 'Empty one'); await p.keyboard.press('Enter'); await p.waitForSelector('.rt-hcard.folder:has-text("Empty one")');
    await t.menu('.rt-hcard.folder:has-text("Empty one")', 'Delete'); await t.said(/The folder “Empty one” deleted/);
    const asked = !!(await p.$('#spaceAskDialog'));
    await t.undo(); await t.said(/Put back “Empty one”/);
    ok('SU-45: an empty folder goes with no question, and its Undo makes it again', !asked && calls.data.folders[WS].some(f => f.name === 'Empty one'), asked);
  });
}
const GROUPS = [saying];
