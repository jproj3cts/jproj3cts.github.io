// What a save, a lease, a rename, a fork and a restore keep for two tabs, two computers or two people on one bench
// (migration 0025): the replaced version kept in the one step, a lease a tab, the name in the content, the picture.
import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { purgeLeases } from '../src/benches.js';
import { bench, call, send, signedIn, withPlan } from './helpers.js';

const json = async (r) => ({ status: r.status, body: await r.json() });
async function pro(name) { const s = await signedIn(name); await withPlan(s.workspaceId); return s; }
async function team(owner, other) {
  const id = 'team' + Math.random().toString(16).slice(2);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO workspaces (id, kind, name, owner_id, created_at) VALUES (?, 'team', 'Lab', ?, 0)").bind(id, owner.user.id),
    env.DB.prepare("INSERT INTO members VALUES (?, ?, 'owner', 1, 0)").bind(id, owner.user.id),
    env.DB.prepare("INSERT INTO members VALUES (?, ?, 'editor', 1, 0)").bind(id, other.user.id),
  ]);
  await withPlan(id);
  return id;
}
const make = async (s, name = 'Bench', ws = s.workspaceId, content = bench(name)) => (await json(await send(`/v1/workspaces/${ws}/benches`, 'POST', s.token, { name, content }))).body.id;
const put = async (s, id, v, body) => json(await send(`/v1/benches/${id}`, 'PUT', s.token, body, { 'If-Match': `"${v}"` }));
const get = async (s, path) => json(await call(path, { token: s.token }));
const history = async (s, id) => (await get(s, `/v1/benches/${id}/versions`)).body.versions;
const lease = async (s, id, body) => (await json(await send(`/v1/benches/${id}/lease`, 'POST', s.token, body))).body;
const letGo = (s, id, tab) => call(`/v1/benches/${id}/lease${tab ? '?tab=' + tab : ''}`, { method: 'DELETE', token: s.token });
const holder = (id) => env.DB.prepare('SELECT user_id, until FROM bench_leases WHERE bench_id = ?').bind(id).first();
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 8, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0, 0, 0, 0]);
const picture = (s, id) => call(`/v1/benches/${id}/thumb`, { method: 'PUT', token: s.token, body: WEBP, headers: { 'Content-Type': 'image/webp' } });

describe('a save over a version the saver had not seen', () => {
  it('keeps the replaced one in the history, in the same step, and says which', async () => {
    const s = await pro('Ada'), id = await make(s);
    const theirs = bench('Bench', { x: 1 }), mine = bench('Bench', { x: 2 });
    expect((await put(s, id, 1, { content: theirs })).body).toMatchObject({ version: 2, kept: null });
    expect((await history(s, id)).map((v) => v.version)).toEqual([1]);
    const r = await put(s, id, 1, { content: mine, over: true, checkpoint: true });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ version: 3, kept: 2 });
    expect((await get(s, `/v1/benches/${id}/versions/2`)).body.content).toBe(theirs);
    expect((await get(s, `/v1/benches/${id}`)).body.content).toBe(mine);
    expect((await history(s, id)).find((v) => v.version === 2).label).toBe('From another tab or device');
  });

  it('names the person whose it was, and does not keep twice one that is there', async () => {
    const a = await pro('Ada'), b = await pro('Ben'), ws = await team(a, b), id = await make(a, 'Bench', ws);
    await put(b, id, 1, { content: bench('Bench', { x: 1 }) });
    await put(a, id, 1, { content: bench('Bench', { x: 2 }), over: true });
    const v2 = (await history(a, id)).find((v) => v.version === 2);
    expect(v2).toMatchObject({ label: 'Saved by Ben', created_by: { id: b.user.id } });
    await put(b, id, 3, { content: bench('Bench', { x: 3 }), checkpoint: true, label: 'Ben’s own' });
    const r = await put(a, id, 3, { content: bench('Bench', { x: 4 }), over: true });
    expect(r.body).toMatchObject({ version: 5, kept: 4 });
    expect((await history(a, id)).find((v) => v.version === 4).label).toBe('Ben’s own');
  });

  it('without over is refused as before; keep: true keeps the version it replaces, and only that one', async () => {
    const s = await pro('Ada'), id = await make(s);
    const two = bench('Bench', { x: 1 });
    await put(s, id, 1, { content: two });
    expect((await put(s, id, 1, { content: bench(), keep: true })).status).toBe(409);
    expect((await put(s, id, 2, { content: bench(), keep: true })).body).toMatchObject({ version: 3, kept: 2 });
    expect((await get(s, `/v1/benches/${id}/versions/2`)).body.content).toBe(two);
  });

  it('of many at once, loses none: each version replaced unseen is in the history', async () => {
    const s = await pro('Ada'), id = await make(s);
    await put(s, id, 1, { content: bench('Bench', { x: 0 }) });
    const rs = await Promise.all([1, 2, 3].map((x) => put(s, id, 1, { content: bench('Bench', { x }), over: true })));
    expect(rs.map((r) => r.status)).toEqual([200, 200, 200]);
    const head = (await get(s, `/v1/benches/${id}`)).body.version;
    expect(head).toBe(5);
    const have = (await history(s, id)).map((v) => v.version);
    for (const v of [2, 3, 4]) expect(have).toContain(v);
  });

  it('is still refused while someone else is editing', async () => {
    const a = await pro('Ada'), b = await pro('Ben'), ws = await team(a, b), id = await make(a, 'Bench', ws);
    await lease(b, id, { tab: 'b1' });
    expect((await put(a, id, 1, { content: bench(), over: true })).status).toBe(423);
  });
});

describe('a lease a tab', () => {
  it('says the bench’s name and version, and that this API keeps what a save goes over', async () => {
    const s = await pro('Ada'), id = await make(s, 'Trap');
    expect(await lease(s, id, { tab: 't1' })).toMatchObject({ held: true, name: 'Trap', version: 1, keeps: true });
    await send(`/v1/benches/${id}`, 'PATCH', s.token, { name: 'Trap 2' });
    expect((await lease(s, id, { tab: 't1' })).name).toBe('Trap 2');
  });

  it('is let go of by its own tab: the person keeps the bench while another of theirs is open', async () => {
    const a = await pro('Ada'), b = await pro('Ben'), ws = await team(a, b), id = await make(a, 'Bench', ws);
    await lease(a, id, { tab: 't1' }); await lease(a, id, { tab: 't2' });
    await letGo(a, id, 't2');
    expect((await lease(b, id, { tab: 'b1' })).held).toBe(false);
    await letGo(a, id, 't1');
    expect(await holder(id)).toBeNull();
    expect((await lease(b, id, { tab: 'b1' })).held).toBe(true);
  });

  it('works with a page from before it, which names no tab: neither lets go of the other’s', async () => {
    const s = await pro('Ada'), id = await make(s);
    await lease(s, id, {}); await lease(s, id, { tab: 't1' });
    await letGo(s, id);                                     // the old page closes
    expect((await holder(id)).user_id).toBe(s.user.id);
    await letGo(s, id, 't1');
    expect(await holder(id)).toBeNull();
    // the old page alone, as before
    await lease(s, id, {}); await letGo(s, id);
    expect(await holder(id)).toBeNull();
  });

  it('ends with a tab that went without a word, and with a takeover', async () => {
    const a = await pro('Ada'), b = await pro('Ben'), ws = await team(a, b), id = await make(a, 'Bench', ws);
    await lease(a, id, { tab: 'gone' }); await lease(a, id, { tab: 't1' });
    await env.DB.prepare("UPDATE bench_tabs SET until = ? WHERE tab = 'gone'").bind(Date.now() - 1).run();
    await letGo(a, id, 't1');
    expect(await holder(id)).toBeNull();
    await lease(a, id, { tab: 't1' });
    expect((await lease(b, id, { tab: 'b1', take: true })).held).toBe(true);
    await letGo(a, id, 't1');                               // Ada's tab closing takes nothing from Ben
    expect((await holder(id)).user_id).toBe(b.user.id);
    await env.DB.prepare('UPDATE bench_tabs SET until = 1').run();
    await purgeLeases(env);
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM bench_tabs').first()).n).toBe(0);
  });
});

describe('the name', () => {
  const name = async (s, id, v) => JSON.parse((await get(s, `/v1/benches/${id}${v ? '/versions/' + v : ''}`)).body.content).name;
  it('of a rename is written in the content, which stays the version it was', async () => {
    const s = await pro('Ada'), id = await make(s, 'Old', s.workspaceId, JSON.stringify(JSON.parse(bench('Old')), null, 2));
    const before = (await get(s, `/v1/benches/${id}`)).body;
    const r = await json(await send(`/v1/benches/${id}`, 'PATCH', s.token, { name: 'New' }));
    expect(r.body).toMatchObject({ name: 'New', version: 1, updated_at: before.updated_at });
    const now = (await get(s, `/v1/benches/${id}`)).body;
    expect(now.content).toBe(before.content.replace('"name": "Old"', '"name": "New"'));
    expect(now.size_bytes).toBe(new TextEncoder().encode(now.content).length);
    expect((await put(s, id, 1, { content: bench('New') })).status).toBe(200);
  });

  it('of a fork is in the fork’s content and its first version, and the original keeps its own', async () => {
    const s = await pro('Ada'), id = await make(s, 'Trap');
    const f = (await json(await send(`/v1/benches/${id}/fork`, 'POST', s.token, { name: 'Trap, my way' }))).body;
    expect([await name(s, f.id), await name(s, f.id, 1), await name(s, id)]).toEqual(['Trap, my way', 'Trap, my way', 'Trap']);
  });

  it('is the bench’s own after a restore of a version from before it was renamed', async () => {
    const s = await pro('Ada'), id = await make(s, 'Old');
    await send(`/v1/benches/${id}`, 'PATCH', s.token, { name: 'New' });
    await call(`/v1/benches/${id}/versions/1/restore`, { method: 'POST', token: s.token });
    expect(await name(s, id)).toBe('New');
  });

  it('of a bench over 1 MB is written too, and what it replaced is dropped', async () => {
    const s = await pro('Ada'), big = JSON.stringify({ ...JSON.parse(bench('Big')), notes: 'x'.repeat(1100000) }), id = await make(s, 'Big', s.workspaceId, big);
    await send(`/v1/benches/${id}`, 'PATCH', s.token, { name: 'Bigger' });
    expect(await name(s, id)).toBe('Bigger');
    expect((await env.BENCHES.list({ prefix: `w/${s.workspaceId}/b/${id}/h/` })).objects.length).toBe(1);
  });
});

describe('the picture', () => {
  it('of the replaced version goes with a restore, and the next one sent is the bench’s', async () => {
    const s = await pro('Ada'), id = await make(s);
    await put(s, id, 1, { content: bench('Bench', { x: 9 }) });
    expect((await picture(s, id)).status).toBe(200);
    await call(`/v1/benches/${id}/versions/1/restore`, { method: 'POST', token: s.token });
    expect((await get(s, `/v1/benches/${id}/versions`)).body.bench.thumb).toBeNull();
    expect((await env.BENCHES.list({ prefix: `w/${s.workspaceId}/b/${id}/t/` })).objects.length).toBe(0);
    expect((await picture(s, id)).status).toBe(200);
  });
});

// The pages in use when the API is deployed, until they are reloaded: they ask for none of it.
describe('a page from before', () => {
  it('saves over a newer version in its own two steps, and lets go of its lease without naming a tab', async () => {
    const s = await pro('Ada'), id = await make(s), theirs = bench('Bench', { x: 1 });
    await lease(s, id, {});
    await put(s, id, 1, { content: theirs });
    const no = await put(s, id, 1, { content: bench('Bench', { x: 2 }) });
    expect(no.status).toBe(409);
    expect(no.body.error.version).toBe(2);
    const head = (await get(s, `/v1/benches/${id}`)).body;
    const kept = (await put(s, id, head.version, { content: head.content, checkpoint: true, label: 'From another tab or device' })).body;
    expect((await put(s, id, kept.version, { content: bench('Bench', { x: 2 }), checkpoint: true })).body.version).toBe(4);
    expect((await get(s, `/v1/benches/${id}/versions/${kept.version}`)).body.content).toBe(theirs);
    expect(await (await letGo(s, id)).json()).toEqual({ ok: true });
    expect(await holder(id)).toBeNull();
  });
});
