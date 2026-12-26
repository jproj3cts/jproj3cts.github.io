import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { prune, purgeBin, BIN_MS } from '../src/benches.js';
import { crc32 } from '../src/zip.js';
import { bench, call, send, signedIn, withPlan } from './helpers.js';

const DAY = 86400000;
const json = async (res) => ({ status: res.status, body: await res.json(), etag: res.headers.get('ETag') });

async function pro(name) {
  const s = await signedIn(name);
  await withPlan(s.workspaceId);
  return s;
}
async function make(s, name = 'Bench', extra = {}) {
  const r = await json(await send(`/v1/workspaces/${s.workspaceId}/benches`, 'POST', s.token, { name, content: bench(name), ...extra }));
  expect(r.status).toBe(201);
  return r.body;
}
// a team workspace with a plan, owned by `s`
async function teamOf(s) {
  const id = 'w_team_' + Math.random().toString(36).slice(2, 10);
  await env.DB.prepare("INSERT INTO workspaces (id, kind, name, owner_id, created_at) VALUES (?, 'team', 'Lab', ?, ?)").bind(id, s.user.id, Date.now()).run();
  await env.DB.prepare("INSERT INTO members VALUES (?, ?, 'owner', 0, 0)").bind(id, s.user.id).run();
  await withPlan(id);
  return id;
}
const put = (s, id, version, content, extra = {}) =>
  send(`/v1/benches/${id}`, 'PUT', s.token, { content, ...extra }, { 'If-Match': `"${version}"` });
const versionsOf = async (s, id) => (await json(await call(`/v1/benches/${id}/versions`, { token: s.token }))).body.versions;

describe('creating and reading', () => {
  it('creates a bench, lists it, and returns its content and version', async () => {
    const s = await pro('Ada');
    const b = await make(s, 'Michelson');
    expect(b).toMatchObject({ name: 'Michelson', version: 1, folder_id: null, updated_by: { id: s.user.id, name: 'Ada' } });
    const list = (await json(await call(`/v1/workspaces/${s.workspaceId}/benches`, { token: s.token }))).body;
    expect(list.benches.map((x) => x.id)).toEqual([b.id]);
    expect(list).toMatchObject({ role: 'owner', active: true });
    expect(list.usage.quota).toBe(1024 ** 3);
    expect(list.usage.bytes).toBe(2 * bench('Michelson').length); // the head and version 1
    const got = await json(await call(`/v1/benches/${b.id}`, { token: s.token }));
    expect(got.body.content).toBe(bench('Michelson'));
    expect(got.etag).toBe('"1"');
    // Version 1 is in R2.
    const v = await versionsOf(s, b.id);
    expect(v.map((x) => x.version)).toEqual([1]);
    expect(await (await env.BENCHES.get(`w/${s.workspaceId}/b/${b.id}/v/1.jekray`)).text()).toBe(bench('Michelson'));
  });

  it('needs a plan to create, but not to read', async () => {
    const s = await signedIn();
    const r = await json(await send(`/v1/workspaces/${s.workspaceId}/benches`, 'POST', s.token, { name: 'x', content: bench() }));
    expect(r.status).toBe(402);
    expect(r.body.error.code).toBe('no_plan');
    expect((await call(`/v1/workspaces/${s.workspaceId}/benches`, { token: s.token })).status).toBe(200);
  });

  it('refuses what is not a bench, and anything over 10 MB', async () => {
    const s = await pro();
    const url = `/v1/workspaces/${s.workspaceId}/benches`;
    for (const content of [undefined, 42, 'not json', '[1,2]', '{"no":"format"}']) {
      const r = await json(await send(url, 'POST', s.token, { name: 'x', content }));
      expect(r.status).toBe(400);
    }
    const big = bench('big', { notes: 'x'.repeat(10 * 1024 * 1024) });
    expect((await send(url, 'POST', s.token, { name: 'x', content: big })).status).toBe(413);
  });

  it('keeps a bench over 1 MB in R2, and its head follows every save, restore, fork, export and purge', async () => {
    const s = await pro();
    const large = (tag) => bench('Large', { notes: tag + 'x'.repeat(3 * 1024 * 1024) });
    const row = (id) => env.DB.prepare('SELECT head_json, head_key FROM benches WHERE id = ?').bind(id).first();
    const there = async (key) => !!(await env.BENCHES.get(key));
    const r = await json(await send(`/v1/workspaces/${s.workspaceId}/benches`, 'POST', s.token, { name: 'Large', content: large('one') }));
    expect(r.status).toBe(201);
    const id = r.body.id;
    let h = await row(id);
    expect(h.head_json).toBe('');
    expect(await there(h.head_key)).toBe(true);
    const got = await json(await call(`/v1/benches/${id}`, { token: s.token }));
    expect(got.body.content).toBe(large('one'));
    // another large save: a new key, the old one gone
    const k1 = h.head_key;
    expect((await put(s, id, 1, large('two'))).status).toBe(200);
    h = await row(id);
    expect(h.head_key).not.toBe(k1);
    expect(await there(k1)).toBe(false);
    expect((await json(await call(`/v1/benches/${id}`, { token: s.token }))).body.content).toBe(large('two'));
    // a save that loses the race leaves the winner's head as it was, and no head of its own behind
    expect((await put(s, id, 1, large('late'))).status).toBe(409);
    expect((await json(await call(`/v1/benches/${id}`, { token: s.token }))).body.content).toBe(large('two'));
    const { objects } = await env.BENCHES.list({ prefix: `w/${s.workspaceId}/b/${id}/h/` });
    expect(objects.map((o) => o.key)).toEqual([h.head_key]);
    // a small save comes back into D1
    const k2 = h.head_key;
    expect((await put(s, id, 2, bench('Small'))).status).toBe(200);
    h = await row(id);
    expect(h.head_key).toBe(null);
    expect(h.head_json).toBe(bench('Small'));
    expect(await there(k2)).toBe(false);
    // restoring the large first version puts it back in R2
    expect((await call(`/v1/benches/${id}/versions/1/restore`, { method: 'POST', token: s.token })).status).toBe(200);
    h = await row(id);
    expect(h.head_json).toBe('');
    expect((await json(await call(`/v1/benches/${id}`, { token: s.token }))).body.content).toBe(large('one'));
    // a fork of it has a head of its own
    const f = await json(await send(`/v1/benches/${id}/fork`, 'POST', s.token, {}));
    expect(f.status).toBe(201);
    const fh = await row(f.body.id);
    expect(fh.head_key).toBeTruthy();
    expect(fh.head_key).not.toBe(h.head_key);
    expect((await json(await call(`/v1/benches/${f.body.id}`, { token: s.token }))).body.content).toBe(large('one').replace('"Large"', '"Large (fork)"'));
    // the export carries it
    expect(new TextDecoder().decode(await (await call('/v1/me/export', { token: s.token })).arrayBuffer())).toContain('one' + 'x'.repeat(100));
    // binned and purged: the head goes with the rest
    expect((await call(`/v1/benches/${id}`, { method: 'DELETE', token: s.token })).status).toBe(200);
    await env.DB.prepare('UPDATE benches SET deleted_at = ? WHERE id = ?').bind(Date.now() - BIN_MS - 1, id).run();
    await purgeBin(env);
    expect(await there(h.head_key)).toBe(false);
  }, 30000);

  it('cleans names: control characters out, blank becomes Untitled', async () => {
    const s = await pro();
    expect((await make(s, '  Two\u0000 lenses\n ')).name).toBe('Two lenses');
    const r = await json(await send(`/v1/workspaces/${s.workspaceId}/benches`, 'POST', s.token, { name: '   ', content: bench() }));
    expect(r.body.name).toBe('Untitled bench');
  });

  it('searches by name, treating % and _ as plain characters', async () => {
    const s = await pro();
    await make(s, 'Laser 100% power');
    await make(s, 'Laser_A');
    await make(s, 'Telescope');
    const q = async (t) => (await json(await call(`/v1/workspaces/${s.workspaceId}/benches?q=${encodeURIComponent(t)}`, { token: s.token }))).body.benches.map((b) => b.name).sort();
    expect(await q('laser')).toEqual(['Laser 100% power', 'Laser_A']);
    expect(await q('%')).toEqual(['Laser 100% power']);
    expect(await q('_')).toEqual(['Laser_A']);
  });
});

describe('saving', () => {
  it('saves on top of the version it was based on', async () => {
    const s = await pro();
    const b = await make(s);
    const r = await json(await put(s, b.id, 1, bench('Bench', { notes: 'v2' })));
    expect(r.status).toBe(200);
    expect(r.body.version).toBe(2);
    expect(r.etag).toBe('"2"');
    expect((await json(await call(`/v1/benches/${b.id}`, { token: s.token }))).body.content).toContain('v2');
  });

  it('refuses a save based on an older version, saying which is newer', async () => {
    const s = await pro();
    const b = await make(s);
    await put(s, b.id, 1, bench('Bench', { notes: 'tab A' }));
    const r = await json(await put(s, b.id, 1, bench('Bench', { notes: 'tab B' })));
    expect(r.status).toBe(409);
    expect(r.body.error).toMatchObject({ code: 'conflict', version: 2 });
    expect((await json(await call(`/v1/benches/${b.id}`, { token: s.token }))).body.content).toContain('tab A');
  });

  it('renames with the save when a name comes with it', async () => {
    const s = await pro();
    const b = await make(s, 'Before');
    const r = await json(await put(s, b.id, 1, bench('After'), { name: 'After' }));
    expect(r.body).toMatchObject({ version: 2, name: 'After' });
    expect((await json(await put(s, b.id, 2, bench('x')))).body.name).toBe('After'); // no name: kept
  });

  it('needs If-Match', async () => {
    const s = await pro();
    const b = await make(s);
    const r = await send(`/v1/benches/${b.id}`, 'PUT', s.token, { content: bench() });
    expect(r.status).toBe(428);
  });

  it('cuts a version on Save, and otherwise at most every 10 minutes', async () => {
    const s = await pro();
    const b = await make(s);
    await put(s, b.id, 1, bench('a'));                       // autosave: too soon after version 1
    await put(s, b.id, 2, bench('b'), { checkpoint: true }); // Save
    await put(s, b.id, 3, bench('c'));                       // autosave: too soon
    expect((await versionsOf(s, b.id)).map((v) => v.version)).toEqual([3, 1]);
    await env.DB.prepare('UPDATE bench_versions SET created_at = created_at - 11 * 60000 WHERE bench_id = ?').bind(b.id).run();
    await put(s, b.id, 4, bench('d'));                       // autosave, 11 minutes on
    const v = await versionsOf(s, b.id);
    expect(v.map((x) => x.version)).toEqual([5, 3, 1]);
    expect(v[0].created_by).toEqual({ id: s.user.id, name: s.user.name });
  });

  it('stops saving when the plan lapses, but reading, deleting and export carry on', async () => {
    const s = await pro();
    const b = await make(s);
    await withPlan(s.workspaceId, 'canceled', Date.now() - DAY);
    expect((await put(s, b.id, 1, bench('x'))).status).toBe(402);
    expect((await call(`/v1/benches/${b.id}`, { token: s.token })).status).toBe(200);
    expect((await call(`/v1/benches/${b.id}/versions/1`, { token: s.token })).status).toBe(200);
    expect((await call('/v1/me/export', { token: s.token })).status).toBe(200);
    expect((await call(`/v1/benches/${b.id}`, { method: 'DELETE', token: s.token })).status).toBe(200);
  });

  it('keeps saving through 7 days of grace after a failed payment', async () => {
    const s = await pro();
    const b = await make(s);
    await withPlan(s.workspaceId, 'past_due', Date.now() - 2 * DAY);
    expect((await put(s, b.id, 1, bench('x'))).status).toBe(200);
    await withPlan(s.workspaceId, 'past_due', Date.now() - 8 * DAY);
    expect((await put(s, b.id, 2, bench('y'))).status).toBe(402);
  });

  it('refuses to go over the workspace quota', async () => {
    const s = await pro();
    const b = await make(s);
    await env.DB.prepare("INSERT INTO bench_versions VALUES (?, 999, 'none', ?, 0, ?, 'filler')").bind(b.id, 1024 ** 3, s.user.id).run();
    const r = await json(await put(s, b.id, 1, bench('Bench', { notes: 'grow' })));
    expect(r.status).toBe(413);
    expect(r.body.error.code).toBe('quota');
  });
});

describe('other people’s benches', () => {
  it('cannot be listed, read, saved, renamed, deleted or restored', async () => {
    const owner = await pro('Owner');
    const b = await make(owner, 'Private');
    const other = await pro('Other');
    const tries = [
      call(`/v1/workspaces/${owner.workspaceId}/benches`, { token: other.token }),
      send(`/v1/workspaces/${owner.workspaceId}/benches`, 'POST', other.token, { name: 'x', content: bench() }),
      call(`/v1/workspaces/${owner.workspaceId}/folders`, { token: other.token }),
      call(`/v1/benches/${b.id}`, { token: other.token }),
      put(other, b.id, 1, bench('hijack')),
      send(`/v1/benches/${b.id}`, 'PATCH', other.token, { name: 'mine' }),
      call(`/v1/benches/${b.id}`, { method: 'DELETE', token: other.token }),
      call(`/v1/benches/${b.id}/versions`, { token: other.token }),
      call(`/v1/benches/${b.id}/versions/1`, { token: other.token }),
      call(`/v1/benches/${b.id}/versions/1/restore`, { method: 'POST', token: other.token }),
      call(`/v1/benches/${b.id}/undelete`, { method: 'POST', token: other.token }),
    ];
    for (const res of await Promise.all(tries)) expect(res.status).toBe(404);
    const exported = await (await call('/v1/me/export', { token: other.token })).arrayBuffer();
    expect(new TextDecoder().decode(exported)).not.toContain('Private');
    const still = (await json(await call(`/v1/benches/${b.id}`, { token: owner.token }))).body;
    expect(still).toMatchObject({ name: 'Private', version: 1, deleted_at: null });
  });

  it('cannot be moved into a folder of another workspace', async () => {
    const a = await pro();
    const b = await pro();
    const f = (await json(await send(`/v1/workspaces/${b.workspaceId}/folders`, 'POST', b.token, { name: 'Theirs' }))).body;
    const mine = await make(a);
    const r = await send(`/v1/benches/${mine.id}`, 'PATCH', a.token, { folder_id: f.id });
    expect(r.status).toBe(400);
  });

  it('moves a bench to another workspace the mover can save to, history and all, into a folder there or the top', async () => {
    const me = await pro();
    const lab = await teamOf(me);
    const f = (await json(await send(`/v1/workspaces/${lab}/folders`, 'POST', me.token, { name: 'Shared' }))).body;
    const b = await make(me);
    await put(me, b.id, 1, bench('two'), { checkpoint: true });
    const before = (await versionsOf(me, b.id)).length;
    const r = await json(await send(`/v1/benches/${b.id}`, 'PATCH', me.token, { workspace_id: lab, folder_id: f.id }));
    expect(r.status).toBe(200);
    expect(r.body.workspace_id).toBe(lab);
    expect(r.body.folder_id).toBe(f.id);
    expect((await versionsOf(me, b.id)).length).toBe(before);
    expect((await json(await call(`/v1/benches/${b.id}`, { token: me.token }))).body.content).toBe(bench('two'));
    const mine = (await json(await call(`/v1/workspaces/${me.workspaceId}/benches`, { token: me.token }))).body.benches;
    expect(mine.some((x) => x.id === b.id)).toBe(false);
    // back again, to the top: a folder of the workspace it left is not carried over
    const back = await json(await send(`/v1/benches/${b.id}`, 'PATCH', me.token, { workspace_id: me.workspaceId }));
    expect(back.body.workspace_id).toBe(me.workspaceId);
    expect(back.body.folder_id).toBe(null);
    const acts = (await env.DB.prepare("SELECT action FROM audit WHERE substr(target, 1, 32) = ? AND action LIKE 'bench.move%' ORDER BY at").bind(b.id).all()).results.map((x) => x.action);
    expect(acts.sort()).toEqual(['bench.move_in', 'bench.move_in', 'bench.move_out', 'bench.move_out']);
  });

  it('only a team’s owner and admins move a bench out of it; anyone who can save there moves one in', async () => {
    const owner = await pro();
    const lab = await teamOf(owner);
    const editor = await pro();
    await env.DB.prepare("INSERT INTO members VALUES (?, ?, 'editor', 0, 0)").bind(lab, editor.user.id).run();
    const shared = (await json(await send(`/v1/workspaces/${lab}/benches`, 'POST', owner.token, { name: 'Shared', content: bench('Shared') }))).body;
    expect((await send(`/v1/benches/${shared.id}`, 'PATCH', editor.token, { workspace_id: editor.workspaceId })).status).toBe(403);
    expect((await json(await call(`/v1/benches/${shared.id}`, { token: owner.token }))).body.workspace_id).toBe(lab);
    const own = await make(editor);
    expect((await send(`/v1/benches/${own.id}`, 'PATCH', editor.token, { workspace_id: lab })).status).toBe(200);
    await env.DB.prepare("UPDATE members SET role = 'admin' WHERE workspace_id = ? AND user_id = ?").bind(lab, editor.user.id).run();
    expect((await send(`/v1/benches/${shared.id}`, 'PATCH', editor.token, { workspace_id: editor.workspaceId })).status).toBe(200);
  });

  it('does not move a bench to a workspace the mover is not in, cannot save to, or that has no plan or room', async () => {
    const me = await pro();
    const other = await pro();
    const b = await make(me);
    expect((await send(`/v1/benches/${b.id}`, 'PATCH', me.token, { workspace_id: other.workspaceId })).status).toBe(404);
    const lab = await teamOf(other);
    await env.DB.prepare("INSERT INTO members VALUES (?, ?, 'viewer', 0, 0)").bind(lab, me.user.id).run();
    expect((await send(`/v1/benches/${b.id}`, 'PATCH', me.token, { workspace_id: lab })).status).toBe(403);
    await env.DB.prepare("UPDATE members SET role = 'editor' WHERE workspace_id = ? AND user_id = ?").bind(lab, me.user.id).run();
    const theirs = (await json(await send(`/v1/workspaces/${other.workspaceId}/folders`, 'POST', other.token, { name: 'Theirs' }))).body;
    expect((await send(`/v1/benches/${b.id}`, 'PATCH', me.token, { workspace_id: lab, folder_id: theirs.id })).status).toBe(400);
    await env.DB.prepare('DELETE FROM subscriptions WHERE workspace_id = ?').bind(lab).run();
    expect((await send(`/v1/benches/${b.id}`, 'PATCH', me.token, { workspace_id: lab })).status).toBe(402);
    expect((await json(await call(`/v1/benches/${b.id}`, { token: me.token }))).body.workspace_id).toBe(me.workspaceId);
  });

  it('does not move a bench someone else has open to edit', async () => {
    const owner = await pro();
    const lab = await teamOf(owner);
    const editor = await pro();
    await env.DB.prepare("INSERT INTO members VALUES (?, ?, 'editor', 0, 0)").bind(lab, editor.user.id).run();
    const shared = (await json(await send(`/v1/workspaces/${lab}/benches`, 'POST', owner.token, { name: 'Shared', content: bench('Shared') }))).body;
    await env.DB.prepare('INSERT OR REPLACE INTO bench_leases (bench_id, user_id, since, until) VALUES (?, ?, ?, ?)').bind(shared.id, editor.user.id, Date.now(), Date.now() + 60000).run();
    expect((await send(`/v1/benches/${shared.id}`, 'PATCH', owner.token, { workspace_id: owner.workspaceId })).status).toBe(423);
  });

  it('viewers can read but not change a team’s benches', async () => {
    const owner = await pro();
    const b = await make(owner);
    const viewer = await signedIn();
    await env.DB.prepare("INSERT INTO members VALUES (?, ?, 'viewer', 0, 0)").bind(owner.workspaceId, viewer.user.id).run();
    expect((await call(`/v1/benches/${b.id}`, { token: viewer.token })).status).toBe(200);
    for (const res of [
      await put(viewer, b.id, 1, bench('x')),
      await send(`/v1/benches/${b.id}`, 'PATCH', viewer.token, { name: 'y' }),
      await call(`/v1/benches/${b.id}`, { method: 'DELETE', token: viewer.token }),
    ]) expect(res.status).toBe(403);
  });
});

describe('rename, folders and the bin', () => {
  it('renames and moves between folders, and lists by folder', async () => {
    const s = await pro();
    const ws = `/v1/workspaces/${s.workspaceId}`;
    const optics = (await json(await send(`${ws}/folders`, 'POST', s.token, { name: 'Optics' }))).body;
    const lasers = (await json(await send(`${ws}/folders`, 'POST', s.token, { name: 'Lasers', parent_id: optics.id }))).body;
    const b = await make(s, 'Old name');
    const p = (await json(await send(`/v1/benches/${b.id}`, 'PATCH', s.token, { name: 'New name', folder_id: lasers.id }))).body;
    expect(p).toMatchObject({ name: 'New name', folder_id: lasers.id });
    const inFolder = async (f) => (await json(await call(`${ws}/benches?folder=${f}`, { token: s.token }))).body.benches.length;
    expect(await inFolder(lasers.id)).toBe(1);
    expect(await inFolder('')).toBe(0);
    expect((await json(await call(`${ws}/folders`, { token: s.token }))).body.folders.map((f) => f.name)).toEqual(['Lasers', 'Optics']);
    // A folder cannot go inside its own subfolder; a non-empty folder stays.
    expect((await send(`${ws}/folders/${optics.id}`, 'PATCH', s.token, { parent_id: lasers.id })).status).toBe(400);
    expect((await call(`${ws}/folders/${optics.id}`, { method: 'DELETE', token: s.token })).status).toBe(409);
    expect((await call(`${ws}/folders/${lasers.id}`, { method: 'DELETE', token: s.token })).status).toBe(409);
    await send(`/v1/benches/${b.id}`, 'PATCH', s.token, { folder_id: null });
    expect((await call(`${ws}/folders/${lasers.id}`, { method: 'DELETE', token: s.token })).status).toBe(200);
    expect((await send(`${ws}/folders/${optics.id}`, 'PATCH', s.token, { name: 'Optics 2' })).status).toBe(200);
  });

  it('deletes to the bin and brings back', async () => {
    const s = await pro();
    const b = await make(s);
    const ws = `/v1/workspaces/${s.workspaceId}/benches`;
    await call(`/v1/benches/${b.id}`, { method: 'DELETE', token: s.token });
    expect((await json(await call(ws, { token: s.token }))).body.benches).toEqual([]);
    const bin = (await json(await call(`${ws}?bin=1`, { token: s.token }))).body.benches;
    expect(bin.map((x) => x.id)).toEqual([b.id]);
    expect(bin[0].deleted_at).toBeGreaterThan(0);
    expect((await put(s, b.id, 1, bench('x'))).status).toBe(404);
    expect((await call(`/v1/benches/${b.id}/undelete`, { method: 'POST', token: s.token })).status).toBe(200);
    expect((await json(await call(ws, { token: s.token }))).body.benches.map((x) => x.id)).toEqual([b.id]);
    const log = await env.DB.prepare('SELECT action FROM audit WHERE target = ? ORDER BY at').bind(b.id).all();
    expect(log.results.map((r) => r.action)).toEqual(['bench.delete', 'bench.undelete']);
  });

  it('empties the bin after 30 days, history included', async () => {
    const s = await pro();
    const old = await make(s, 'Old');
    const recent = await make(s, 'Recent');
    const t = Date.now();
    await env.DB.prepare('UPDATE benches SET deleted_at = ? WHERE id = ?').bind(t - BIN_MS - DAY, old.id).run();
    await env.DB.prepare('UPDATE benches SET deleted_at = ? WHERE id = ?').bind(t - BIN_MS + DAY, recent.id).run();
    expect(await purgeBin(env, t)).toBeGreaterThanOrEqual(1);
    expect(await env.DB.prepare('SELECT id FROM benches WHERE id = ?').bind(old.id).first()).toBeNull();
    expect(await env.DB.prepare('SELECT 1 FROM bench_versions WHERE bench_id = ?').bind(old.id).first()).toBeNull();
    expect(await env.BENCHES.get(`w/${s.workspaceId}/b/${old.id}/v/1.jekray`)).toBeNull();
    expect(await env.DB.prepare('SELECT id FROM benches WHERE id = ?').bind(recent.id).first()).not.toBeNull();
  });
});

describe('history', () => {
  it('restores an old version, keeping the current one first', async () => {
    const s = await pro();
    const b = await make(s, 'R');
    await put(s, b.id, 1, bench('R', { notes: 'second' }));  // version 2, not cut
    const r = await json(await call(`/v1/benches/${b.id}/versions/1/restore`, { method: 'POST', token: s.token }));
    expect(r.status).toBe(200);
    expect(r.body.version).toBe(3);
    const head = (await json(await call(`/v1/benches/${b.id}`, { token: s.token }))).body;
    expect(head.content).toBe(bench('R'));
    const v = await versionsOf(s, b.id);
    expect(v.map((x) => [x.version, x.label])).toEqual([[3, 'Restored from version 1'], [2, null], [1, null]]);
    expect((await json(await call(`/v1/benches/${b.id}/versions/2`, { token: s.token }))).body.content).toContain('second');
    expect((await call(`/v1/benches/${b.id}/versions/9`, { token: s.token })).status).toBe(404);
  });

  it('keeps the last 50, then one a day for 90 days', async () => {
    const s = await pro();
    const b = await make(s);
    const t = Date.now();
    // 120 more versions: 60 in the last hour, then two a day going back 30 days.
    const rows = [];
    for (let i = 0; i < 60; i++) rows.push([1000 - i, t - i * 60000]);
    for (let d = 1; d <= 30; d++) for (const h of [2, 14]) rows.push([900 - d * 2 - (h === 14 ? 0 : 1), t - d * DAY - h * 3600000]);
    rows.push([10, t - 100 * DAY]); // older than 90 days
    for (const [v, at] of rows) {
      await env.BENCHES.put(`k${b.id}${v}`, 'x');
      await env.DB.prepare("INSERT OR REPLACE INTO bench_versions VALUES (?, ?, ?, 1, ?, ?, NULL)").bind(b.id, v, `k${b.id}${v}`, at, s.user.id).run();
    }
    await prune(env, b.id, t);
    const kept = (await env.DB.prepare('SELECT version, created_at FROM bench_versions WHERE bench_id = ? ORDER BY version DESC').bind(b.id).all()).results;
    expect(kept.slice(0, 50).map((v) => v.version)).toEqual(rows.slice(0, 50).map((r) => r[0]));
    const older = kept.slice(50);
    const days = older.map((v) => Math.floor(v.created_at / DAY));
    expect(new Set(days).size).toBe(days.length);            // at most one a day
    expect(older.every((v) => t - v.created_at < 90 * DAY)).toBe(true);
    expect(await env.BENCHES.get(`k${b.id}10`)).toBeNull();   // removed from R2 too
  });
});

describe('export', () => {
  // Reads a stored zip's entries back.
  function unzip(buf) {
    const d = new DataView(buf), out = {};
    let p = 0;
    while (d.getUint32(p, true) === 0x04034b50) {
      const crc = d.getUint32(p + 14, true), size = d.getUint32(p + 18, true), nl = d.getUint16(p + 26, true);
      const name = new TextDecoder().decode(new Uint8Array(buf, p + 30, nl));
      const data = new Uint8Array(buf, p + 30 + nl, size);
      expect(crc32(data)).toBe(crc);
      out[name] = new TextDecoder().decode(data);
      p += 30 + nl + size;
    }
    return out;
  }

  it('computes the standard CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('gives the account and every current bench, in folders, as a zip', async () => {
    const s = await pro('Exporter');
    const f = (await json(await send(`/v1/workspaces/${s.workspaceId}/folders`, 'POST', s.token, { name: 'Lasers' }))).body;
    await make(s, 'Same');
    await make(s, 'Same');
    await make(s, 'In / folder', { folder_id: f.id });
    await make(s, 'Trap', { content: JSON.stringify({ format: 'jekion', version: 1, name: 'Trap' }) });
    await make(s, 'BBAR', { content: JSON.stringify({ format: 'jekfilm', version: 1, name: 'BBAR' }) });
    const gone = await make(s, 'Deleted one');
    await call(`/v1/benches/${gone.id}`, { method: 'DELETE', token: s.token });
    const res = await call('/v1/me/export', { token: s.token });
    expect(res.headers.get('Content-Type')).toBe('application/zip');
    expect(res.headers.get('Content-Disposition')).toMatch(/attachment; filename="jek-files-\d{4}-\d\d-\d\d\.zip"/);
    const files = unzip(await res.arrayBuffer());
    expect(Object.keys(files).sort()).toEqual([
      'My benches/BBAR.coat', 'My benches/Lasers/In folder.jekray', 'My benches/Same (2).jekray', 'My benches/Same.jekray', 'My benches/Trap.jekion', 'account.json',
    ]);
    expect(JSON.parse(files['account.json']).user.name).toBe('Exporter');
    expect(files['My benches/Same.jekray']).toBe(bench('Same'));
  });
});

describe('the export', () => {
  it('keeps every path inside the folder it unzips into', async () => {
    const s = await pro('Zip');
    const f = (await json(await send(`/v1/workspaces/${s.workspaceId}/folders`, 'POST', s.token, { name: '..' }))).body;
    await make(s, '../../evil', { folder_id: f.id });
    const r = await call('/v1/me/export', { token: s.token });
    // each name appears twice in a zip: with its file, and in the index at the end
    const names = [...new Set([...new TextDecoder('latin1').decode(new Uint8Array(await r.arrayBuffer())).matchAll(/My benches\/[^\u0000]*?\.jekray/g)].map((m) => m[0]))];
    expect(names.length).toBe(1);
    expect(names[0].split('/').every((p) => p !== '..' && p !== '.' && !p.startsWith('.'))).toBe(true);
  });
});

describe('the tools', () => {
  it('migration 0019 marks a coating saved as a JEKray bench (by an API from before JEKfilm) as JEKfilm\u2019s, by its content', async () => {
    const s = await pro('Mig');
    const c = await make(s, 'Saved early', { content: JSON.stringify({ format: 'jekfilm', version: 1, name: 'Saved early', layers: [] }) });
    const r = await make(s, 'A bench');
    await env.DB.prepare("UPDATE benches SET tool = 'jekray' WHERE id = ?").bind(c.id).run();
    expect((await json(await call(`/v1/benches/${c.id}`, { token: s.token }))).body.tool).toBe('jekray');
    const sql = (await import('../migrations/0019_bench_tool_from_content.sql?raw')).default;
    for (const st of sql.split(';').map((x) => x.replace(/--.*$/gm, '').trim()).filter(Boolean)) await env.DB.prepare(st).run();
    expect((await json(await call(`/v1/benches/${c.id}`, { token: s.token }))).body.tool).toBe('jekfilm');
    expect((await json(await call(`/v1/benches/${r.id}`, { token: s.token }))).body.tool).toBe('jekray');
  });
  it('migration 0020 marks a part studio saved as a JEKray bench (by an API from before JEKcad) as JEKcad’s, by its content', async () => {
    const s = await pro('Mig2');
    const c = await make(s, 'test-part', { content: JSON.stringify({ format: 'jekcad', version: 1, name: 'test-part', units: 'mm', variables: [], features: [], rollback: null, parts: {} }) });
    const r = await make(s, 'A bench');
    await env.DB.prepare("UPDATE benches SET tool = 'jekray' WHERE id = ?").bind(c.id).run();
    const sql = (await import('../migrations/0020_bench_tool_jekcad.sql?raw')).default;
    for (const st of sql.split(';').map((x) => x.replace(/--.*$/gm, '').trim()).filter(Boolean)) await env.DB.prepare(st).run();
    expect((await json(await call(`/v1/benches/${c.id}`, { token: s.token }))).body.tool).toBe('jekcad');
    expect((await json(await call(`/v1/benches/${r.id}`, { token: s.token }))).body.tool).toBe('jekray');
  });
  it('migration 0021 marks a design saved as a JEKray bench (by an API from before the Optics designer) as the Optics designer’s, by its content', async () => {
    const s = await pro('Mig3');
    const c = await make(s, 'Doublet', { content: JSON.stringify({ format: 'jekoptic', version: 1, name: 'Doublet', uid: 'o12345678', elements: [] }) });
    const r = await make(s, 'A bench');
    await env.DB.prepare("UPDATE benches SET tool = 'jekray' WHERE id = ?").bind(c.id).run();
    const sql = (await import('../migrations/0021_bench_tool_jekoptic.sql?raw')).default;
    for (const st of sql.split(';').map((x) => x.replace(/--.*$/gm, '').trim()).filter(Boolean)) await env.DB.prepare(st).run();
    expect((await json(await call(`/v1/benches/${c.id}`, { token: s.token }))).body.tool).toBe('jekoptic');
    expect((await json(await call(`/v1/benches/${r.id}`, { token: s.token }))).body.tool).toBe('jekray');
  });
  const ion = (name) => JSON.stringify({ format: 'jekion', version: 1, name, electrodes: [], ions: [] });
  const film = (name) => JSON.stringify({ format: 'jekfilm', version: 1, name, spec: { target: 'ar' }, layers: [{ n: 1.38, d: 99.6 }] });
  it('a bench is JEKray’s or JEKion’s by its content, the list says which and filters by it', async () => {
    const s = await pro('Ida');
    const r = await make(s, 'Optics');
    const i = await make(s, 'Trap', { content: ion('Trap') });
    expect(r.tool).toBe('jekray');
    expect(i.tool).toBe('jekion');
    const all = (await json(await call(`/v1/workspaces/${s.workspaceId}/benches`, { token: s.token }))).body.benches;
    expect(all.map((b) => [b.name, b.tool]).sort()).toEqual([['Optics', 'jekray'], ['Trap', 'jekion']]);
    const ions = (await json(await call(`/v1/workspaces/${s.workspaceId}/benches?tool=jekion`, { token: s.token }))).body.benches;
    expect(ions.map((b) => b.id)).toEqual([i.id]);
    const rays = (await json(await call(`/v1/workspaces/${s.workspaceId}/benches?tool=jekray`, { token: s.token }))).body.benches;
    expect(rays.map((b) => b.id)).toEqual([r.id]);
    expect((await json(await call(`/v1/benches/${i.id}`, { token: s.token }))).body.tool).toBe('jekion');
  });
  it('a bench keeps its tool: the other tool’s content is refused on save, a fork and a restore carry it', async () => {
    const s = await pro('Ivo');
    const i = await make(s, 'Trap', { content: ion('Trap') });
    const wrong = await json(await put(s, i.id, 1, bench('Trap')));
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.code).toBe('bad_bench');
    const ok = await json(await put(s, i.id, 1, ion('Trap 2'), { checkpoint: true }));
    expect(ok.status).toBe(200);
    const f = (await json(await send(`/v1/benches/${i.id}/fork`, 'POST', s.token, {}))).body;
    expect(f.tool).toBe('jekion');
    const back = await json(await send(`/v1/benches/${i.id}/versions/1/restore`, 'POST', s.token, {}));
    expect(back.status).toBe(200);
    expect((await json(await call(`/v1/benches/${i.id}`, { token: s.token }))).body.tool).toBe('jekion');
  });
  it('a JEKfilm coating is its own tool: listed by it, and no other tool’s content saves over it, nor it over theirs', async () => {
    const s = await pro('Ines');
    const r = await make(s, 'Optics');
    const c = await make(s, 'BBAR', { content: film('BBAR') });
    expect(c.tool).toBe('jekfilm');
    const films = (await json(await call(`/v1/workspaces/${s.workspaceId}/benches?tool=jekfilm`, { token: s.token }))).body.benches;
    expect(films.map((b) => b.id)).toEqual([c.id]);
    const over = await json(await put(s, c.id, 1, bench('BBAR')));
    expect(over.status).toBe(400);
    expect(over.body.error.message).toMatch(/This is a coating: a \.jekray cannot/);
    const back = await json(await put(s, r.id, 1, film('Optics')));
    expect(back.status).toBe(400);
    expect((await json(await put(s, c.id, 1, film('BBAR 2')))).status).toBe(200);
  });
  const cad = (name) => JSON.stringify({ format: 'jekcad', version: 1, name, units: 'mm', variables: [], features: [], rollback: null, parts: {} });
  it('a JEKcad part studio is its own tool: listed by it, kept by forks, and no other tool’s content saves over it, nor it over theirs', async () => {
    const s = await pro('Isla');
    const r = await make(s, 'Optics');
    const c = await make(s, 'Mount', { content: cad('Mount') });
    expect(c.tool).toBe('jekcad');
    const cads = (await json(await call(`/v1/workspaces/${s.workspaceId}/benches?tool=jekcad`, { token: s.token }))).body.benches;
    expect(cads.map((b) => b.id)).toEqual([c.id]);
    const over = await json(await put(s, c.id, 1, bench('Mount')));
    expect(over.status).toBe(400);
    expect(over.body.error.message).toMatch(/JEKcad part studio: a \.jekray cannot/);
    const back = await json(await put(s, r.id, 1, cad('Optics')));
    expect(back.status).toBe(400);
    expect((await json(await put(s, c.id, 1, cad('Mount 2'), { checkpoint: true }))).status).toBe(200);
    const f = (await json(await send(`/v1/benches/${c.id}/fork`, 'POST', s.token, {}))).body;
    expect(f.tool).toBe('jekcad');
  });
  const optic = (name) => JSON.stringify({ format: 'jekoptic', version: 1, name, uid: 'o12345678abc', elements: [], assemblies: [] });
  it('a design (.optic) is the Optics designer’s: listed by it, kept by forks, and no bench saves over it, nor it over a bench', async () => {
    const s = await pro('Olga');
    const r = await make(s, 'Optics');
    const d = await make(s, 'Doublet', { content: optic('Doublet') });
    expect(d.tool).toBe('jekoptic');
    const designs = (await json(await call(`/v1/workspaces/${s.workspaceId}/benches?tool=jekoptic`, { token: s.token }))).body.benches;
    expect(designs.map((b) => b.id)).toEqual([d.id]);
    const over = await json(await put(s, d.id, 1, bench('Doublet')));
    expect(over.status).toBe(400);
    expect(over.body.error.message).toMatch(/Optics designer design: a \.jekray cannot/);
    const back = await json(await put(s, r.id, 1, optic('Optics')));
    expect(back.status).toBe(400);
    expect(back.body.error.message).toMatch(/a \.optic cannot/);
    expect((await json(await put(s, d.id, 1, optic('Doublet 2'), { checkpoint: true }))).status).toBe(200);
    const f = (await json(await send(`/v1/benches/${d.id}/fork`, 'POST', s.token, {}))).body;
    expect(f.tool).toBe('jekoptic');
  });
  it('migration 0022 marks JEKrf benches and RF designs saved as JEKray benches (by an API from before JEKrf) by their content', async () => {
    const s = await pro('Mig4');
    const b = await make(s, 'Horn test', { content: JSON.stringify({ format: 'jekrf', version: 1, name: 'Horn test', elements: [] }) });
    const d = await make(s, 'Lens 24 GHz', { content: JSON.stringify({ format: 'jekrfd', version: 1, name: 'Lens 24 GHz', uid: 'o12345678', elements: [] }) });
    const r = await make(s, 'A bench');
    for (const id of [b.id, d.id]) await env.DB.prepare("UPDATE benches SET tool = 'jekray' WHERE id = ?").bind(id).run();
    const sql = (await import('../migrations/0022_bench_tool_jekrf.sql?raw')).default;
    for (const st of sql.split(';').map((x) => x.replace(/--.*$/gm, '').trim()).filter(Boolean)) await env.DB.prepare(st).run();
    expect((await json(await call(`/v1/benches/${b.id}`, { token: s.token }))).body.tool).toBe('jekrf');
    expect((await json(await call(`/v1/benches/${d.id}`, { token: s.token }))).body.tool).toBe('jekrfd');
    expect((await json(await call(`/v1/benches/${r.id}`, { token: s.token }))).body.tool).toBe('jekray');
  });
  it('a JEKrf bench and an RF design are tools of their own: listed by them, and neither saves over the other or a JEKray bench', async () => {
    const s = await pro('Rafe');
    const r = await make(s, 'Optics');
    const b = await make(s, 'Horns', { content: JSON.stringify({ format: 'jekrf', version: 1, name: 'Horns', elements: [] }) });
    const d = await make(s, 'Lens', { content: JSON.stringify({ format: 'jekrfd', version: 1, name: 'Lens', uid: 'o12345678abc', elements: [] }) });
    expect([b.tool, d.tool]).toEqual(['jekrf', 'jekrfd']);
    const rfs = (await json(await call(`/v1/workspaces/${s.workspaceId}/benches?tool=jekrf`, { token: s.token }))).body.benches;
    expect(rfs.map((x) => x.id)).toEqual([b.id]);
    const over = await json(await put(s, d.id, 1, JSON.stringify({ format: 'jekrf', version: 1, name: 'Lens', elements: [] })));
    expect(over.status).toBe(400);
    expect(over.body.error.message).toMatch(/RF designer design: a \.jekrf cannot/);
    expect((await json(await put(s, r.id, 1, JSON.stringify({ format: 'jekrf', version: 1, name: 'Optics', elements: [] })))).status).toBe(400);
    expect((await json(await put(s, b.id, 1, JSON.stringify({ format: 'jekrf', version: 1, name: 'Horns 2', elements: [] })))).status).toBe(200);
  });
  it('a Box saved from a JEKray bench is a kind of its own: listed by it, saved again as a Box only', async () => {
    const s = await pro('Boxer');
    const box = (name) => JSON.stringify({ format: 'jekbox', version: 1, name, elements: [{ id: 'e1', type: 'lens' }], fibres: [], boxes: [{ id: 'bx1', name, members: ['e1'] }] });
    const r = await make(s, 'A bench');
    const b = await make(s, 'Seed laser', { content: box('Seed laser') });
    expect(b.tool).toBe('jekbox');
    const boxes = (await json(await call(`/v1/workspaces/${s.workspaceId}/benches?tool=jekbox`, { token: s.token }))).body.benches;
    expect(boxes.map((x) => [x.id, x.tool, x.version])).toEqual([[b.id, 'jekbox', 1]]);
    const again = await json(await put(s, b.id, 1, box('Seed laser 2')));
    expect([again.status, again.body.version]).toEqual([200, 2]);
    const over = await json(await put(s, b.id, 2, JSON.stringify({ format: 'jekray', version: 1, name: 'x', elements: [] })));
    expect(over.status).toBe(400);
    expect(over.body.error.message).toMatch(/a Box: a \.jekray cannot/);
    expect((await json(await put(s, r.id, 1, box('Not a bench')))).status).toBe(400);
  });
});

describe('deleting for good', () => {
  const bin = (s, ws, id = '') => call(`/v1/workspaces/${ws}/bin${id}`, { method: 'DELETE', token: s.token });
  const drop = (s, id) => call(`/v1/benches/${id}`, { method: 'DELETE', token: s.token });
  const stored = async (ws, id) => (await env.BENCHES.list({ prefix: `w/${ws}/b/${id}/` })).objects.length;
  const row = (id) => env.DB.prepare('SELECT * FROM benches WHERE id = ?').bind(id).first();
  // someone in another's workspace, with a role
  const joins = async (ws, role) => {
    const s = await signedIn();
    await env.DB.prepare('INSERT INTO members (workspace_id, user_id, role, created_at) VALUES (?, ?, ?, 0)').bind(ws, s.user.id, role).run();
    return s;
  };

  it('takes one binned bench whole: its head, versions, picture and rows, and only from the bin', async () => {
    const s = await pro();
    const b = await make(s, 'Going', { content: bench('Going', { pad: 'x'.repeat(1.2 * 1024 * 1024) }) }), other = await make(s, 'Staying');
    await env.BENCHES.put(`w/${s.workspaceId}/b/${b.id}/t/pic`, 'p');
    await env.DB.prepare('UPDATE benches SET thumb_key = ? WHERE id = ?').bind(`w/${s.workspaceId}/b/${b.id}/t/pic`, b.id).run();
    expect(await stored(s.workspaceId, b.id)).toBe(3);
    // not one that is not in the bin
    expect((await bin(s, s.workspaceId, '/' + b.id)).status).toBe(404);
    expect(await row(b.id)).not.toBeNull();
    await drop(s, b.id);
    await drop(s, other.id);
    const before = (await json(await call(`/v1/workspaces/${s.workspaceId}/benches?bin=1`, { token: s.token }))).body;
    expect(before.purges).toBe(true);
    expect((await bin(s, s.workspaceId, '/' + b.id)).status).toBe(200);
    expect(await row(b.id)).toBeNull();
    expect(await env.DB.prepare('SELECT 1 FROM bench_versions WHERE bench_id = ?').bind(b.id).first()).toBeNull();
    expect(await stored(s.workspaceId, b.id)).toBe(0);
    // the other is still in the bin, comes back, and the room is free again
    const after = (await json(await call(`/v1/workspaces/${s.workspaceId}/benches?bin=1`, { token: s.token }))).body;
    expect(after.benches.map((x) => x.id)).toEqual([other.id]);
    expect(after.usage.bytes).toBeLessThan(before.usage.bytes - 2 * 1024 * 1024);
    expect((await call(`/v1/benches/${other.id}/undelete`, { method: 'POST', token: s.token })).status).toBe(200);
    expect((await bin(s, s.workspaceId, '/' + b.id)).status).toBe(404);
    expect((await env.DB.prepare("SELECT target FROM audit WHERE workspace_id = ? AND action = 'bench.purge'").bind(s.workspaceId).first()).target).toBe('Going');
  });

  it('empties a bin, so many at a time, leaving what was binned since and what is not in it', async () => {
    const s = await pro();
    const kept = await make(s, 'Kept'), late = await make(s, 'Late'), first = await make(s, 'First');
    const t = Date.now();
    await drop(s, first.id);
    await env.DB.prepare('UPDATE benches SET deleted_at = ? WHERE id = ?').bind(t - 1000, first.id).run();
    await env.DB.batch(Array.from({ length: 60 }, (_, i) => env.DB.prepare(
      "INSERT INTO benches (id, workspace_id, name, head_json, head_version, size_bytes, created_at, created_by, updated_at, updated_by, deleted_at, tool) VALUES (?, ?, 'x', '{}', 1, 2, 0, ?, 0, ?, ?, 'jekray')",
    ).bind(`${s.workspaceId}-${i}`, s.workspaceId, s.user.id, s.user.id, t - 500)));
    await env.DB.prepare('UPDATE benches SET deleted_at = ? WHERE id = ?').bind(t + 5000, late.id).run();
    const one = await json(await bin(s, s.workspaceId, '?before=' + t));
    expect(one.body).toEqual({ deleted: 50, left: 11 });
    const two = await json(await bin(s, s.workspaceId, '?before=' + t));
    expect(two.body).toEqual({ deleted: 11, left: 0 });
    expect(await row(first.id)).toBeNull();
    expect(await stored(s.workspaceId, first.id)).toBe(0);
    expect(await row(late.id)).not.toBeNull();
    expect(await row(kept.id)).toMatchObject({ deleted_at: null });
    expect(await stored(s.workspaceId, kept.id)).toBe(1);
  });

  it('is for the owner and admins, with or without a plan, not for an editor, and in no one else’s workspace', async () => {
    const s = await pro();
    const b = await make(s, 'Shared'), c = await make(s, 'Shared too');
    await drop(s, b.id);
    await drop(s, c.id);
    const viewer = await joins(s.workspaceId, 'viewer'), editor = await joins(s.workspaceId, 'editor'), admin = await joins(s.workspaceId, 'admin'), stranger = await pro();
    expect((await bin(viewer, s.workspaceId, '/' + b.id)).status).toBe(403);
    expect((await bin(viewer, s.workspaceId)).status).toBe(403);
    expect((await bin(editor, s.workspaceId, '/' + b.id)).status).toBe(403);
    expect((await bin(editor, s.workspaceId)).status).toBe(403);
    expect((await json(await call(`/v1/workspaces/${s.workspaceId}/benches?bin=1`, { token: editor.token }))).body.purges).toBe(false);
    expect((await bin(stranger, s.workspaceId, '/' + b.id)).status).toBe(404);
    expect((await bin(stranger, stranger.workspaceId, '/' + b.id)).status).toBe(404);   // (named as if in their own)
    expect((await json(await bin(stranger, stranger.workspaceId))).body.deleted).toBe(0);
    expect((await call(`/v1/workspaces/${s.workspaceId}/bin`, { method: 'DELETE' })).status).toBe(401);
    expect(await row(b.id)).not.toBeNull();
    await env.DB.prepare('DELETE FROM subscriptions WHERE workspace_id = ?').bind(s.workspaceId).run();
    expect((await bin(admin, s.workspaceId, '/' + b.id)).status).toBe(200);
    expect((await json(await bin(admin, s.workspaceId))).body).toEqual({ deleted: 1, left: 0 });
  });

  it('one on its way out cannot be brought back, is not listed, and the daily job finishes it', async () => {
    const s = await pro();
    const b = await make(s, 'Half gone');
    await env.DB.prepare('UPDATE benches SET deleted_at = 1 WHERE id = ?').bind(b.id).run();
    expect((await call(`/v1/benches/${b.id}/undelete`, { method: 'POST', token: s.token })).status).toBe(409);
    expect((await json(await call(`/v1/workspaces/${s.workspaceId}/benches?bin=1`, { token: s.token }))).body.benches).toEqual([]);
    await purgeBin(env);
    expect(await row(b.id)).toBeNull();
  });
});
