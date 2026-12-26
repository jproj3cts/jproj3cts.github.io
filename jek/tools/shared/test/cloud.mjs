// A signed-in workspace with one document. The first save fails, and the retry succeeds.
import assert from 'node:assert/strict';

export function mockAccount(workspace = 'w_me') {
  return { user: { id: 'u1', name: 'Jo', email: 'jo@example.ac.uk', created_at: 0 }, identities: [],
    workspaces: [{ id: workspace, kind: 'personal', name: 'Jo', role: 'owner', active: true,
      plan: { plan: 'individual', billing: true, status: 'active', interval: 'month', period_end: Date.now() + 9e9 } }] };
}

export async function mockCloud(page, bench) {
  const me = mockAccount(bench.workspace_id);
  const saves = [];
  await page.route('http://localhost:8787/**', route => {
    const req = route.request(), path = new URL(req.url()).pathname;
    const headers = { 'Access-Control-Allow-Origin': req.headers().origin || '*', 'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Headers': 'Content-Type, If-Match', 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE' };
    const send = (json, status = 200) => route.fulfill({ status, headers, json });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (path === '/v1/me') return send(me);
    if (path.endsWith('/lease')) return send({ ok: true, held: true });
    if (path === '/v1/benches/' + bench.id + '/versions') return send({ versions: [{ version: bench.version }] });       // (as it is now, in its history)
    if (path !== '/v1/benches/' + bench.id) return send({});
    if (req.method() === 'GET') return send(bench);
    if (req.method() !== 'PUT') return send({}, 405);
    const data = req.postDataJSON();
    saves.push({ match: req.headers()['if-match'], content: data.content });
    if (saves.length === 1) return send({ error: 'Save unavailable' }, 503);
    return send({ name: data.name, version: bench.version + 1 });
  });
  return saves;
}

// Check the durable link, which the autosave carries (io/earlier.js), as well as the requests sent to the server.
export async function checkRetry(page, saves, push, key, id, name) {
  const link = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)).cloudLink, key + '-session-v1');
  await page.waitForFunction(([k, n]) => JSON.parse(localStorage.getItem(k))?.name === n, [key + '-session-v1', name]);
  const before = await link();
  assert.equal(before.id, id);
  assert.equal(before.dirty, true);
  assert.equal(await page.evaluate(push), false);
  const { sent, ...failed } = await link(), { sent: none, ...was } = before;
  assert.deepEqual(failed, was);
  assert.equal((sent || []).length, (none || []).length + 1, 'the save with no answer is remembered');
  assert.equal(JSON.parse(saves[0].content).name, name);
  assert.equal(saves[0].match, '"' + before.version + '"');
  assert.equal(await page.evaluate(push), true);
  assert.deepEqual(saves, [saves[0], saves[0]]);
  const after = await link();
  assert.equal(after.id, id);
  assert.equal(after.version, before.version + 1);
  assert.equal(after.dirty, false);
}
