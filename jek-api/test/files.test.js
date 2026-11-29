import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { purgeBin } from '../src/benches.js';
import { looksLike } from '../src/files.js';
import { bench, call, send, signedIn, withPlan } from './helpers.js';

// Files in the folders (src/files.js): what the apps read in, kept beside the projects.

const json = async (res) => ({ status: res.status, body: await res.json() });
// a binary STL of n triangles: 80 bytes of header, the count, 50 bytes a triangle
function stl(n = 1, fill = 0) {
  const b = new Uint8Array(84 + 50 * n).fill(fill, 84);
  new DataView(b.buffer).setUint32(80, n, true);
  return b;
}
const step = new TextEncoder().encode('ISO-10303-21;\nHEADER;\nENDSEC;\nEND-ISO-10303-21;\n');
async function pro(name) {
  const s = await signedIn(name);
  await withPlan(s.workspaceId);
  return s;
}
const up = (s, name, body, folder = '') =>
  call(`/v1/workspaces/${s.workspaceId}/files?name=${encodeURIComponent(name)}${folder ? '&folder=' + folder : ''}`, { method: 'POST', token: s.token, body, headers: { 'Content-Type': 'application/octet-stream' } });
const keyOf = async (id) => (await env.DB.prepare('SELECT file_key FROM benches WHERE id = ?').bind(id).first()).file_key;

describe('Files', () => {
  it('keeps a file in a folder beside the projects, lists it as a file, and gives its bytes back with its version', async () => {
    const s = await pro('Ada');
    const f = (await json(await send(`/v1/workspaces/${s.workspaceId}/folders`, 'POST', s.token, { name: 'Mounts' }))).body;
    const r = await json(await up(s, 'Lens mount.stl', stl(2), f.id));
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ name: 'Lens mount.stl', tool: 'file', version: 1, folder_id: f.id, size_bytes: 184 });
    await send(`/v1/workspaces/${s.workspaceId}/benches`, 'POST', s.token, { name: 'Bench', folder_id: f.id, content: bench() });
    const l = (await json(await call(`/v1/workspaces/${s.workspaceId}/benches?folder=${f.id}`, { token: s.token }))).body;
    expect(l.benches.map((b) => b.tool).sort()).toEqual(['file', 'jekray']);
    expect(l.usage.bytes).toBeGreaterThanOrEqual(184);
    expect((await json(await call(`/v1/workspaces/${s.workspaceId}/benches?tool=file`, { token: s.token }))).body.benches.map((b) => b.name)).toEqual(['Lens mount.stl']);
    const got = await call(`/v1/files/${r.body.id}`, { token: s.token });
    expect([got.status, got.headers.get('ETag'), got.headers.get('Content-Type')]).toEqual([200, '"1"', 'model/stl']);
    expect(new Uint8Array(await got.arrayBuffer())).toEqual(stl(2));
  });

  it('keeps only the kinds the apps read, each as its content bears out', async () => {
    const s = await pro('Ada');
    expect((await json(await up(s, 'notes.txt', step))).body.error.code).toBe('bad_file');
    expect((await json(await up(s, 'part.stl', step))).body.error.code).toBe('bad_file');
    expect((await json(await up(s, 'mount', stl()))).body.error.code).toBe('bad_file');
    expect((await up(s, 'part.STP', step)).status).toBe(201);
    expect((await up(s, 'ascii.stl', new TextEncoder().encode('solid cube\nendsolid cube\n'))).status).toBe(201);
    for (const [k, ok, bad] of [
      ['zar', Uint8Array.of(0xec, 3, 0, 0, ...new Uint8Array(60)), Uint8Array.of(1, 2, 3)],
      ['zmx', new TextEncoder().encode('VERS 140101\nMODE SEQ\n'), Uint8Array.of(0, 0, 0, 1, 0)],
      ['dxf', new TextEncoder().encode('0\nSECTION\n2\nENTITIES\n'), new TextEncoder().encode('hello')],
      ['png', Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0), Uint8Array.of(0xff, 0xd8, 0xff, 0)],
      ['jpg', Uint8Array.of(0xff, 0xd8, 0xff, 0xe0), Uint8Array.of(0x89, 0x50)],
      ['webp', new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 '), new TextEncoder().encode('RIFF\0\0\0\0WAVEfmt ')],
    ]) expect([k, looksLike(k, ok), looksLike(k, bad)]).toEqual([k, true, false]);
    // and no file is written as a project
    const fake = JSON.stringify({ format: 'jekfile', version: 1, kind: 'stl' });
    expect((await json(await send(`/v1/workspaces/${s.workspaceId}/benches`, 'POST', s.token, { name: 'x', content: fake }))).status).toBe(400);
  });

  it('keeping needs a plan; reading does not, so files stay readable after a plan ends', async () => {
    const s = await signedIn('Ada');
    expect((await up(s, 'm.stl', stl())).status).toBe(402);
    await withPlan(s.workspaceId);
    const id = (await json(await up(s, 'm.stl', stl()))).body.id;
    await withPlan(s.workspaceId, 'canceled', Date.now() - 86400000 * 60);
    expect((await call(`/v1/files/${id}`, { token: s.token })).status).toBe(200);
    expect((await call(`/v1/files/${id}`, { method: 'PUT', token: s.token, body: stl(2) })).status).toBe(402);
  });

  it('uploaded again over: the same kind only, one more version, the old bytes gone, and a stale version told', async () => {
    const s = await pro('Ada');
    const id = (await json(await up(s, 'm.stl', stl(1)))).body.id;
    const k1 = await keyOf(id);
    const r = await json(await call(`/v1/files/${id}`, { method: 'PUT', token: s.token, body: stl(3), headers: { 'If-Match': '"1"' } }));
    expect(r.body).toMatchObject({ version: 2, size_bytes: 234 });
    expect(await env.BENCHES.get(k1)).toBeNull();
    expect(new Uint8Array(await (await call(`/v1/files/${id}`, { token: s.token })).arrayBuffer())).toEqual(stl(3));
    const stale = await json(await call(`/v1/files/${id}`, { method: 'PUT', token: s.token, body: stl(4), headers: { 'If-Match': '"1"' } }));
    expect([stale.status, stale.body.error.code]).toEqual([409, 'conflict']);
    expect((await json(await call(`/v1/files/${id}`, { method: 'PUT', token: s.token, body: step }))).body.error.code).toBe('bad_file');
  });

  it('is renamed and moved as a project is, keeping its kind; it cannot be saved over, forked or opened as a project', async () => {
    const s = await pro('Ada');
    const id = (await json(await up(s, 'm.stl', stl()))).body.id;
    expect((await json(await send(`/v1/benches/${id}`, 'PATCH', s.token, { name: 'Mount' }))).body.name).toBe('Mount.stl');
    expect((await json(await send(`/v1/benches/${id}`, 'PATCH', s.token, { name: 'Base.STL' }))).body.name).toBe('Base.STL');
    expect((await json(await send(`/v1/benches/${id}`, 'PUT', s.token, { content: bench() }, { 'If-Match': '"1"' }))).body.error.code).toBe('not_a_project');
    expect((await json(await send(`/v1/benches/${id}/fork`, 'POST', s.token, {}))).body.error.code).toBe('not_a_project');
    const p = (await json(await send(`/v1/workspaces/${s.workspaceId}/benches`, 'POST', s.token, { name: 'B', content: bench() }))).body;
    expect((await json(await call(`/v1/files/${p.id}`, { token: s.token }))).body.error.code).toBe('not_a_file');
  });

  it('is nobody else’s to read; the bin and the account take its bytes with it', async () => {
    const s = await pro('Ada'), o = await pro('Bob');
    const id = (await json(await up(s, 'm.stl', stl()))).body.id;
    expect((await call(`/v1/files/${id}`, { token: o.token })).status).toBe(404);
    expect((await call(`/v1/files/${id}`, { method: 'PUT', token: o.token, body: stl() })).status).toBe(404);
    const key = await keyOf(id);
    expect((await call(`/v1/benches/${id}`, { method: 'DELETE', token: s.token })).status).toBe(200);
    await purgeBin(env, Date.now() + 31 * 86400000);
    expect(await env.BENCHES.get(key)).toBeNull();
    const id2 = (await json(await up(s, 'n.stl', stl()))).body.id, key2 = await keyOf(id2);
    // in the account's export, under its own name and as it was uploaded
    const zip = new Uint8Array(await (await call('/v1/me/export', { token: s.token })).arrayBuffer());
    const at = new TextDecoder('latin1').decode(zip).indexOf('n.stl');
    expect(at).toBeGreaterThan(0);
    // (with no subscription to cancel at Stripe first)
    await env.DB.prepare('DELETE FROM subscriptions WHERE workspace_id = ?').bind(s.workspaceId).run();
    expect((await send('/v1/me', 'DELETE', s.token, { confirm: 'delete my account' })).status).toBeLessThan(300);
    expect(await env.BENCHES.get(key2)).toBeNull();
  });
});
