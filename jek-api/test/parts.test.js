import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { call, send, signedIn, withPlan } from './helpers.js';

// My parts became projects (migration 0023): each kept part a project of its own in a "My parts" folder ("Team
// parts" in a team). The old rows stay readable for a release; nothing new can be kept there.

const json = async (res) => ({ status: res.status, body: await res.json() });
const clip = (n = 1) => JSON.stringify({ format: 'jekray-clip', version: 1, from: 'b1',
  elements: Array.from({ length: n }, (_, i) => ({ id: 'e' + i, type: 'lens', name: 'Lens ' + i, x: i * 10, y: 0 })), fibres: [],
  assemblies: [{ id: 'a1', name: 'Pair' }] });
const cad = JSON.stringify({ format: 'jekcad-part', version: 1, part: 'fext1', studio: { name: 'Part Studio 1', units: 'mm', variables: [], features: [{ id: 'fext1', type: 'extrude' }] } });

let k = 0;
async function keepOld(s, name, content, palette = 'free') {
  const id = 'part' + (++k).toString().padStart(4, '0');
  await env.DB.prepare(`INSERT INTO parts (id, workspace_id, name, summary, palette, content, size_bytes, icon, created_at, created_by, updated_at)
                        VALUES (?, ?, ?, 'Part', ?, ?, ?, NULL, 1000, ?, 2000)`)
    .bind(id, s.workspaceId, name, palette, content, content.length, s.user.id).run();
  return id;
}
// migration 0023 run again, as it runs on the live database once the parts are there
async function migrate() {
  const m = env.TEST_MIGRATIONS.find((x) => x.name.startsWith('0023'));
  await env.DB.batch(m.queries.filter((q) => !/^\s*ALTER/i.test(q)).map((q) => env.DB.prepare(q)));
}
const benches = async (s, folder) => (await json(await call(`/v1/workspaces/${s.workspaceId}/benches${folder !== undefined ? '?folder=' + folder : ''}`, { token: s.token }))).body;

describe('My parts, moved to projects', () => {
  it('turns each part into a project in a My parts folder, JEKray parts as .jekray, JEKcad parts as their Part Studio', async () => {
    const s = await signedIn('Ada');
    const a = await keepOld(s, 'Lens pair', clip(2));
    const b = await keepOld(s, 'Bracket', cad, 'cad');
    await migrate();
    const folders = (await json(await call(`/v1/workspaces/${s.workspaceId}/folders`, { token: s.token }))).body.folders;
    expect(folders.map((f) => [f.name, f.parent_id])).toEqual([['My parts', null]]);
    const list = (await benches(s, folders[0].id)).benches;
    expect(list.map((x) => [x.id, x.name, x.tool]).sort()).toEqual([[a, 'Lens pair', 'jekray'], [b, 'Bracket', 'jekcad']].sort());
    const ray = JSON.parse((await json(await call(`/v1/benches/${a}`, { token: s.token }))).body.content);
    expect(ray).toMatchObject({ format: 'jekray', version: 1, name: 'Lens pair', fibres: [], assemblies: [{ id: 'a1', name: 'Pair' }] });
    expect(ray.elements.map((e) => e.name)).toEqual(['Lens 0', 'Lens 1']);
    expect(ray.from).toBeUndefined();
    const st = JSON.parse((await json(await call(`/v1/benches/${b}`, { token: s.token }))).body.content);
    expect(st).toMatchObject({ format: 'jekcad', version: 1, name: 'Bracket', units: 'mm', features: [{ id: 'fext1', type: 'extrude' }] });
    // their dates and maker kept; nothing counted twice
    const row = await env.DB.prepare('SELECT created_at, updated_at, created_by FROM benches WHERE id = ?').bind(a).first();
    expect(row).toEqual({ created_at: 1000, updated_at: 2000, created_by: s.user.id });
    expect((await benches(s)).usage.bytes).toBe(list.reduce((n, x) => n + x.size_bytes, 0));
  });

  it('is safe to run again, uses a My parts folder already there, and names a team’s Team parts', async () => {
    const s = await signedIn('Ada');
    await withPlan(s.workspaceId);
    const mine = (await json(await send(`/v1/workspaces/${s.workspaceId}/folders`, 'POST', s.token, { name: 'My parts' }))).body;
    await keepOld(s, 'Lens', clip());
    await migrate();
    await migrate();
    const folders = (await json(await call(`/v1/workspaces/${s.workspaceId}/folders`, { token: s.token }))).body.folders;
    expect(folders.map((f) => f.id)).toEqual([mine.id]);
    expect((await benches(s, mine.id)).benches).toHaveLength(1);
    const tw = 'teamws1';
    await env.DB.prepare("INSERT INTO workspaces (id, kind, name, owner_id, created_at) VALUES (?, 'team', 'Lab', ?, 1)").bind(tw, s.user.id).run();
    await env.DB.prepare(`INSERT INTO parts (id, workspace_id, name, summary, palette, content, size_bytes, created_at, created_by, updated_at)
                          VALUES ('teampart1', ?, 'Shared lens', 'Part', 'free', ?, 10, 1, ?, 1)`).bind(tw, clip(), s.user.id).run();
    await migrate();
    const tf = await env.DB.prepare('SELECT name FROM folders WHERE workspace_id = ?').bind(tw).all();
    expect(tf.results.map((f) => f.name)).toEqual(['Team parts']);
  });

  it('keeps the old list readable, and says where parts are now when one is kept or renamed', async () => {
    const s = await signedIn('Ada');
    await withPlan(s.workspaceId);
    const id = await keepOld(s, 'Lens', clip());
    const l = (await json(await call(`/v1/workspaces/${s.workspaceId}/parts`, { token: s.token }))).body;
    expect(l.parts.map((p) => p.id)).toEqual([id]);
    expect((await json(await call(`/v1/parts/${id}`, { token: s.token }))).body.content).toBe(clip());
    const kept = await json(await send(`/v1/workspaces/${s.workspaceId}/parts`, 'POST', s.token, { name: 'P', content: clip() }));
    expect([kept.status, kept.body.error.code]).toEqual([410, 'moved']);
    expect((await json(await send(`/v1/parts/${id}`, 'PATCH', s.token, { name: 'Q' }))).status).toBe(410);
    expect((await call(`/v1/parts/${id}`, { method: 'DELETE', token: s.token })).status).toBe(200);
  });
});
