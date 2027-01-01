import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { call, send, signedIn } from './helpers.js';

const OPS = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const json = async (res) => ({ status: res.status, body: await res.json() });
const ops = async (body) => json(await call('/ops/teachers', { origin: null, method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { Authorization: `Bearer ${OPS}`, 'Content-Type': 'application/json' } }));
const lab = (title = 'Double slit', extra = {}) => ({ format: 'jeklab', version: 5, kind: 'custom', title, bench: { format: 'jekray', elements: [{ id: 's' }] }, pages: [{ title: 'Purpose — “λ”' }], controls: [], pinned: [], ...extra });
async function teacher(name) {
  const s = await signedIn(name), email = `${name.toLowerCase()}@example.ac.uk`;
  await env.DB.prepare('UPDATE users SET email = ? WHERE id = ?').bind(email, s.user.id).run();
  expect((await ops({ do: 'add', email })).body.teacher).toBe(true);
  return { ...s, email };
}
const keysOf = async (id) => (await env.BENCHES.list({ prefix: `lab/${id}/` })).objects.map((o) => o.key);

describe('lab links', () => {
  it('only a teacher makes one; anyone opens it, signed in or not, and gets the lab as it was sent', async () => {
    const plain = await signedIn('Nora');
    const no = await json(await send('/v1/labs', 'POST', plain.token, lab()));
    expect([no.status, no.body.error.code]).toEqual([403, 'not_a_teacher']);
    expect((await call('/v1/labs', { method: 'POST', body: JSON.stringify(lab()) })).status).toBe(401);
    const t = await teacher('Tess');
    expect((await json(await call('/v1/me', { token: t.token }))).body.teacher).toBe(true);
    expect((await json(await call('/v1/me', { token: plain.token }))).body.teacher).toBe(false);
    const r = await json(await send('/v1/labs', 'POST', t.token, lab()));
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ name: 'Double slit', version: 1, closed_at: null, opens: 0 });
    expect(r.body.id).toMatch(/^[A-Z2-7]{10}$/);
    const o = await json(await call(`/v1/labs/${r.body.id.toLowerCase()}`));
    expect(o.status).toBe(200);
    expect(o.body).toEqual({ id: r.body.id, version: 1, lab: lab() });
    const l = (await json(await call('/v1/me/labs', { token: t.token }))).body;
    expect(l.teacher).toBe(true);
    expect(l.labs.map((x) => [x.id, x.opens])).toEqual([[r.body.id, 1]]);
  });

  it('is replaced under the same link, closed and opened again, and deleted, by its maker alone', async () => {
    const t = await teacher('Uma'), other = await teacher('Vic');
    const id = (await json(await send('/v1/labs', 'POST', t.token, lab()))).body.id;
    for (const [m, body] of [['PUT', lab('Mine now')], ['PATCH', { closed: true }], ['DELETE', {}]]) expect((await send(`/v1/labs/${id}`, m, other.token, body)).status).toBe(404);
    const up = await json(await send(`/v1/labs/${id}`, 'PUT', t.token, lab('Corrected')));
    expect(up.body).toMatchObject({ id, name: 'Corrected', version: 2 });
    expect((await json(await call(`/v1/labs/${id}`))).body).toMatchObject({ version: 2, lab: { title: 'Corrected' } });
    expect(await keysOf(t.user.id)).toHaveLength(1);          // the lab it replaced is not left behind
    await send(`/v1/labs/${id}`, 'PATCH', t.token, { closed: true });
    const shut = await json(await call(`/v1/labs/${id}`));
    expect([shut.status, shut.body.error.code]).toEqual([410, 'closed']);
    await send(`/v1/labs/${id}`, 'PATCH', t.token, { closed: false });
    expect((await call(`/v1/labs/${id}`)).status).toBe(200);
    expect((await send(`/v1/labs/${id}`, 'DELETE', t.token, {})).status).toBe(200);
    expect((await call(`/v1/labs/${id}`)).status).toBe(404);
    expect(await keysOf(t.user.id)).toHaveLength(0);
  });

  it('is kept without being shared, opened then by its maker alone, and their own openings are not counted', async () => {
    const t = await teacher('Ivy'), other = await teacher('Jon');
    const r = (await json(await send('/v1/labs?shared=0', 'POST', t.token, lab()))).body, at = `/v1/labs/${r.id}`;
    expect(r.closed_at).toBeGreaterThan(0);
    expect([(await call(at)).status, (await call(at, { token: other.token })).status]).toEqual([410, 410]);
    expect((await json(await call(at, { token: t.token }))).body.lab).toEqual(lab());
    expect((await json(await send(at, 'PUT', t.token, lab('Later')))).body).toMatchObject({ name: 'Later', closed_at: r.closed_at });     // saving does not share
    expect((await json(await send(at, 'PATCH', t.token, { closed: false }))).body).toMatchObject({ closed_at: null, opens: 0 });
    expect((await call(at, { token: other.token })).status).toBe(200);
    expect((await json(await call('/v1/me/labs', { token: t.token }))).body.labs[0].opens).toBe(1);
  });

  it('saved from an older version is refused, and the newer one stays', async () => {
    const t = await teacher('Kit'), id = (await json(await send('/v1/labs', 'POST', t.token, lab()))).body.id;
    expect((await json(await send(`/v1/labs/${id}?from=1`, 'PUT', t.token, lab('Two')))).body.version).toBe(2);
    const no = await json(await send(`/v1/labs/${id}?from=1`, 'PUT', t.token, lab('Stale')));
    expect([no.status, no.body.error.code]).toEqual([409, 'changed']);
    expect((await json(await call(`/v1/labs/${id}`))).body).toMatchObject({ version: 2, lab: { title: 'Two' } });
    expect(await keysOf(t.user.id)).toHaveLength(1);
  });

  it('takes a lab with an 8 MB manual, and nothing that is not a lab or is larger', async () => {
    const t = await teacher('Wes');
    const big = await json(await send('/v1/labs', 'POST', t.token, lab('With its manual', { pdf: 'JVBERi0' + 'A'.repeat(Math.ceil(8 * 1024 * 1024 / 3) * 4) })));
    expect(big.status).toBe(201);
    expect((await send('/v1/labs', 'POST', t.token, lab('Too much', { pdf: 'A'.repeat(12 * 1024 * 1024) }))).status).toBe(413);
    for (const x of [{ format: 'jekray' }, [], 'x', null]) expect((await send('/v1/labs', 'POST', t.token, x)).status).toBe(400);
  });

  it('when someone stops being a teacher their labs still open, and they can close them but make no more', async () => {
    const t = await teacher('Xan'), id = (await json(await send('/v1/labs', 'POST', t.token, lab()))).body.id;
    expect((await ops({ do: 'remove', email: t.email })).body.teacher).toBe(false);
    expect((await call(`/v1/labs/${id}`)).status).toBe(200);
    expect((await send('/v1/labs', 'POST', t.token, lab())).status).toBe(403);
    expect((await send(`/v1/labs/${id}`, 'PUT', t.token, lab())).status).toBe(403);
    expect((await send(`/v1/labs/${id}`, 'PATCH', t.token, { closed: true })).status).toBe(200);
    // a teacher until a day that has passed is one no longer
    await env.DB.prepare('INSERT INTO teachers (user_id, since, until) VALUES (?, 1, 2)').bind(t.user.id).run();
    expect((await send('/v1/labs', 'POST', t.token, lab())).status).toBe(403);
  });

  it('the owner alone says who teaches', async () => {
    expect((await call('/ops/teachers', { origin: null })).status).toBe(404);
    const s = await signedIn('Yan');
    expect((await call('/ops/teachers', { origin: null, method: 'POST', token: s.token, body: '{}', headers: { 'Content-Type': 'application/json' } })).status).toBe(404);
    expect((await ops({ do: 'add', email: 'nobody@example.com' })).body.error.code).toBe('no_account');
    const t = await teacher('Zoe');
    expect((await ops()).body.teachers.find((x) => x.id === t.user.id)).toMatchObject({ email: t.email, until: null, labs: 0 });
    expect((await ops({ do: 'add', email: t.email, until: 5 })).status).toBe(400);
  });

  it('goes with its maker\'s account, and is in their export', async () => {
    const t = await teacher('Abe'), id = (await json(await send('/v1/labs', 'POST', t.token, lab()))).body.id;
    const zip = new TextDecoder('latin1').decode(new Uint8Array(await (await call('/v1/me/export', { token: t.token })).arrayBuffer()));
    expect(zip).toContain(`Labs/Double slit (${id}).json`);
    const { removeAll } = await import('../src/labs.js');
    await removeAll(env, t.user.id);
    expect((await call(`/v1/labs/${id}`)).status).toBe(404);
    expect(await keysOf(t.user.id)).toHaveLength(0);
  });
});
