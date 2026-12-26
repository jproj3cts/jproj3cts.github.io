#!/usr/bin/env node
/* The accounts API (jek-api) on this machine for JEKsuite's simulated users: its own code in wrangler's local runtime (port
   8788), a database made fresh here, made-up people with their files in it, and in front of it, on the port the pages ask
   (8787), a door that notes what each visit asked for and can fail it: the connection gone, the API slow, down, signed out.
   No key of ours is in it: no email is sent, and Stripe, Google and the live database are never reached.
     node api.mjs --dir <a copy of jek-api with npm ci done> [--site <the copy of the site served>]
   leaves people.json there; stays up until stopped. The door is told by POST /__sim/<the visit's site port> { log, down, faults }:
   log a file each request is noted in; down: no answer at all; faults: [{ on, n, then, for }], from the n-th request whose
   "METHOD path" matches on, for so many seconds: 'slow' (12 s late), 'dead' (500), 'gone' (no connection), 'cut' (the API does it, the
   answer is lost), 'out' (401), 'plan' (402). */
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { appendFileSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { join, resolve } from 'node:path';
import { HERE, REPO, SITE_PORTS } from './screen.mjs';
const val = (n, d) => { const i = process.argv.indexOf(n); return i < 0 ? d : process.argv[i + 1]; };
const dir = resolve(val('--dir')), demos = join(resolve(val('--site', REPO)), 'jek/tools/demos'), hex = n => randomBytes(n).toString('hex'), DOOR = 8787, API = 8788;
const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' }, bin = join(dir, 'node_modules/.bin/wrangler'), w = (...a) => execFileSync(bin, a, { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 }), q = s => "'" + String(s).replace(/'/g, "''") + "'";
const sql = (name, lines) => { writeFileSync(join(dir, name), lines.join('\n')); w('d1', 'execute', 'jek', '--local', '--file', name); };
rmSync(join(dir, '.wrangler'), { recursive: true, force: true }); rmSync(join(dir, 'used'), { recursive: true, force: true });
const sites = SITE_PORTS.map(p => 'http://localhost:' + p);
writeFileSync(join(dir, '.dev.vars'), `APP_ORIGINS="${sites.join(',')}"\nAPI_URL="http://localhost:${DOOR}"\nAPP_URL="${sites[0]}/jek/tools/jeksuite.html"\nPASSWORD_PEPPER="${hex(24)}"\n`);
w('d1', 'migrations', 'apply', 'jek', '--local');

/* ---------- the people. free, pro: nothing saved; some: a dozen files; full: 300; big: almost no room left; ended: a plan
   that has ended; teams of an owner, an editor and a viewer (teamO, teamE, teamV), who are Pro themselves */
const t0 = Date.now(), DAY = 864e5, later = t0 + 300 * DAY, people = [], base = [];
const NAMES = ['Sam Reed', 'Priya Nair', 'Tom Hale', 'Ana Costa', 'Li Wei', 'Nora Lind', 'Omar Aziz', 'Eve Hart'];
const person = (kind, i, plan) => {
  const p = { kind, id: hex(16), ws: hex(16), token: hex(32), email: `${kind.toLowerCase()}${i}@example.com`, name: NAMES[people.length % NAMES.length] }, made = t0 - 400 * DAY; people.push(p);
  base.push(`INSERT INTO users (id,name,email,created_at) VALUES ('${p.id}','${p.name}','${p.email}',${made});`, `INSERT INTO workspaces (id,kind,name,owner_id,created_at) VALUES ('${p.ws}','personal','${p.name}','${p.id}',${made});`,
    `INSERT INTO members (workspace_id,user_id,role,seat,created_at) VALUES ('${p.ws}','${p.id}','owner',1,${made});`, `INSERT INTO identities (provider,subject,user_id,created_at) VALUES ('email','${p.email}','${p.id}',${made});`,
    `INSERT INTO sessions (token_hash,user_id,created_at,expires_at,user_agent) VALUES ('${createHash('sha256').update(p.token).digest('hex')}','${p.id}',${t0},${later},'usersim');`);
  if (plan) base.push(`INSERT INTO subscriptions (workspace_id,stripe_customer,stripe_subscription,plan,seats,status,period_end,updated_at) VALUES ('${p.ws}','cus_${p.id}','sub_${p.id}','individual',1,'${plan}',${plan === 'active' ? later : t0 - 9 * DAY},0);`);
  return p;
};
const maker = person('maker', 0, 'active'), many = (k, n, plan) => Array.from({ length: n }, (_, i) => person(k, i, plan));
many('free', 14); many('pro', 30, 'active'); many('some', 40, 'active'); many('full', 20, 'active'); many('big', 4, 'active'); many('ended', 4, 'canceled');
const teams = Array.from({ length: 10 }, (_, i) => {
  const m = ['teamO', 'teamE', 'teamV'].map(k => person(k, i, 'active')), id = hex(16);
  base.push(`INSERT INTO workspaces (id,kind,name,owner_id,created_at) VALUES ('${id}','team','Levitation lab','${m[0].id}',${t0 - 200 * DAY});`, `INSERT INTO subscriptions (workspace_id,stripe_customer,stripe_subscription,plan,seats,status,period_end,updated_at) VALUES ('${id}','cus_${id}','sub_${id}','team',5,'active',${later},0);`,
    ...m.map((p, j) => `INSERT INTO members (workspace_id,user_id,role,seat,created_at) VALUES ('${id}','${p.id}','${['owner', 'editor', 'viewer'][j]}',${j < 2 ? 1 : 0},${t0 - 190 * DAY});`));
  m[0].mate = m[1].token; m[1].mate = m[0].token; m[2].mate = m[1].token; return { id, m };
});
sql('seed.sql', base);

/* ---------- the API, and the door in front of it */
const p = spawn(bin, ['dev', '--local', '--port', String(API), '--ip', '127.0.0.1'], { cwd: dir, env, stdio: ['ignore', 'ignore', 'inherit'] });
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => p.kill(s)); p.on('exit', c => process.exit(c ?? 0));
const up = () => fetch(`http://127.0.0.1:${API}/v1/me`).then(() => true, () => false);
for (let i = 0; i < 120 && !await up(); i++) await new Promise(r => setTimeout(r, 500));

/* ---------- real files, made through the API by one person, with pictures; then copied to the rest in the database */
const call = async (m, path, body, type = 'application/json') => { const r = await fetch(`http://127.0.0.1:${API}${path}`, { method: m, headers: { Origin: sites[0], Cookie: 'jek_session=' + maker.token, 'Content-Type': type }, body }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`${m} ${path}: ${r.status} ${JSON.stringify(j)}`); return j; };
const DEMOS = ['michelson.jekray', 'fabry-perot.jekray', 'grating-spectrometer.jekray', 'optical-tweezers.jekray', 'pdh-lock.jekray', 'mach-zehnder.jekray', 'fibre-michelson.jekray', 'polarisation-spectroscopy.jekray', 'frequency-doubling.jekray', 'optical-isolator.jekray', 'hr-1064.jekfilm', 'bbar-visible.jekfilm', 'longpass-600.jekfilm', 'lens-mount-plate.jekcad'];
const has = new Set(readdirSync(join(demos, 'thumbs'))), src = {};
await Promise.all(DEMOS.map(async f => {
  const b = await call('POST', `/v1/workspaces/${maker.ws}/benches`, JSON.stringify({ name: f.replace(/\..*/, ''), content: readFileSync(join(demos, f), 'utf8') })), th = f.replace(/\..*/, '.webp');
  if (has.has(th)) await call('PUT', `/v1/benches/${b.id}/thumb`, readFileSync(join(demos, 'thumbs', th)), 'image/webp').catch(() => { /* too big: no picture */ });
  src[f] = b.id;
}));
for (const f of ['cube.stl', 'block.step', 'lens.zmx', 'gasket.dxf']) src[f] = (await call('POST', `/v1/workspaces/${maker.ws}/files?name=${f}`, readFileSync(join(HERE, 'files', f)), 'application/octet-stream')).id;
/* the copies share one stored picture, which goes with the first new one a copy is given: kept here for the rest */
const pics = new Map(); for (const b of (await call('GET', `/v1/workspaces/${maker.ws}/benches`)).benches) if (b.thumb) pics.set(b.thumb.split('k=')[1], Buffer.from(await (await fetch(`http://127.0.0.1:${API}${b.thumb}`, { headers: { Cookie: 'jek_session=' + maker.token } })).arrayBuffer()));
const C = JSON.parse(String(w('d1', 'execute', 'jek', '--local', '--json', '--command', 'PRAGMA table_info(benches)')))[0].results.map(c => c.name), out = [];
const folder = (ws, name, parent, at) => { const id = hex(16); out.push(`INSERT INTO folders (id,workspace_id,parent_id,name,created_at) VALUES ('${id}','${ws}',${parent ? q(parent) : 'NULL'},${q(name)},${at || t0 - 300 * DAY});`); return id; };
/* one file: its days ago made and changed; its content's own name is changed with it, and it has a version or two behind it */
const put = (ws, by, from, name, fold, made, changed, size) => {
  const id = hex(16), a = Math.round(t0 - made * DAY), c = Math.round(t0 - changed * DAY);
  const set = { id: q(id), workspace_id: q(ws), folder_id: fold ? q(fold) : 'NULL', name: q(name), created_at: a, updated_at: c, created_by: q(by), updated_by: q(by), ...(size ? { size_bytes: size } : {}), ...(DEMOS.includes(from) ? { head_json: `json_set(head_json,'$.name',${q(name)})`, size_bytes: `length(CAST(json_set(head_json,'$.name',${q(name)}) AS BLOB))`, head_version: made > changed ? 2 : 1 } : {}) };
  out.push(`INSERT INTO benches (${C.join()}) SELECT ${C.map(k => set[k] ?? k).join()} FROM benches WHERE id='${src[from]}';`);
  if (DEMOS.includes(from)) for (const [v, at] of made > changed ? [[1, a], [2, c]] : [[1, a]]) out.push(`INSERT INTO bench_versions (bench_id,version,r2_key,size_bytes,created_at,created_by) SELECT '${id}',${v},r2_key,size_bytes,${at},'${by}' FROM bench_versions WHERE bench_id='${src[from]}' AND version=1;`);
  return id;
};
const film = 'hr-1064.jekfilm', cad = 'lens-mount-plate.jekcad';
const dozen = (ws, by) => {
  const lab = folder(ws, 'Lab'), old = folder(ws, 'Old');
  put(ws, by, 'michelson.jekray', 'Michelson', lab, 60, 7.2); put(ws, by, 'michelson.jekray', 'Michelson v2', lab, 30, 3.1); put(ws, by, 'michelson.jekray', 'Michelson v2 final', null, 20, 12);
  put(ws, by, 'fabry-perot.jekray', 'Cavity for the 1064 laser', lab, 50, 6.4); put(ws, by, film, 'Mirror coating 1064', null, 45, 6.6); put(ws, by, cad, 'Lens mount', null, 14, 2.2);
  put(ws, by, 'pdh-lock.jekray', 'Untitled bench', null, 90, 90); put(ws, by, 'optical-isolator.jekray', 'Untitled bench', null, 33, 33); put(ws, by, 'grating-spectrometer.jekray', 'Spectrometer', old, 200, 150);
  put(ws, by, 'cube.stl', 'mirror mount.stl', lab, 40, 40); put(ws, by, 'lens.zmx', 'collimator.zmx', null, 40, 40);
};
const WORDS = ['Michelson', 'Cavity', 'Spectrometer', 'Telescope', 'Fibre coupling', 'AOM double pass', 'Lock', 'Isolator'], KIND = i => (i % 6 === 4 ? DEMOS[10 + i % 3] : i % 13 === 5 ? cad : i % 17 === 3 ? ['cube.stl', 'block.step', 'lens.zmx', 'gasket.dxf'][i % 4] : DEMOS[i % 10]);
const filled = (ws, by) => {
  const F = [null]; let up = null;
  for (const n of ['PhD', 'Year 2', 'Rubidium experiment', 'Laser lock', 'Attempts', 'Before Christmas']) F.push(up = folder(ws, n, up));
  for (const n of ['Teaching lab', 'Thesis figures, chapter 3, the versions sent to the printer', 'Coatings', 'Group meeting', 'temp']) F.push(folder(ws, n));
  F.push(folder(ws, 'Teaching lab', F[1]), folder(ws, 'temp', F[2]));
  for (let i = 0; i < 295; i++) {
    const from = KIND(i), ext = /\.(stl|step|zmx|dxf)$/.exec(from), at = 8 + (i * 37 % 390) + i % 7 / 9;
    const name = ext ? `part ${i}${ext[0]}` : i % 7 === 0 ? (from === cad ? 'Untitled part studio' : from.endsWith('film') ? 'Untitled coating' : 'Untitled bench') : i % 11 === 0 ? `Rubidium saturated absorption with the double-pass AOM and the new photodiode, version ${i}` : `${WORDS[i % 8]}${i % 3 ? ' ' + (i % 30) : ''}${i % 19 === 1 ? ' (copy)' : ''}`;
    put(ws, by, from, name, i < 60 ? null : F[1 + i % (F.length - 1)], at + i % 40, at);
  }
  // the ones the tasks ask for
  put(ws, by, 'polarisation-spectroscopy.jekray', 'Untitled bench', F[4], 6.3, 6.1); put(ws, by, 'optical-tweezers.jekray', 'Trap for the poster', F[6], 71, 70); put(ws, by, 'optical-tweezers.jekray', 'Trap for the poster', F[11], 71, 40);
  put(ws, by, film, 'Notch for 780', F[3], 100, 99); put(ws, by, 'cube.stl', 'detector housing.stl', F[13], 100, 99);
};
for (const x of people) { if (x.kind === 'some' || x.kind === 'ended' || x.kind === 'big') dozen(x.ws, x.id); if (x.kind === 'full') filled(x.ws, x.id); if (x.kind === 'big') put(x.ws, x.id, 'cube.stl', 'scan of the whole room.stl', null, 80, 80, 1024 ** 3 - 66800); }
for (const { id, m } of teams) { dozen(id, m[0].id); put(m[1].ws, m[1].id, 'mach-zehnder.jekray', 'My own Mach-Zehnder', null, 9, 8); }
sql('files.sql', out);
writeFileSync(join(dir, 'people.json'), JSON.stringify(people.slice(1)));

const visits = new Map(), CORS = o => ({ 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Credentials': 'true', 'Content-Type': 'application/json' });
const say = { dead: [500, 'server_error', 'Something went wrong on our side.'], out: [401, 'signed_out', 'Sign in'], plan: [402, 'no_plan', 'Saving to the cloud needs JEKrayPro.'] };
createServer((req, rs) => {
  const chunks = []; req.on('data', d => chunks.push(d)); req.on('error', () => {});
  req.on('end', () => {
    const body = Buffer.concat(chunks), sim = /^\/__sim\/(\d+)$/.exec(req.url);
    if (sim) { const v = visits.get(sim[1]) || {}, n = JSON.parse(body); if (n.faults) v.count = []; visits.set(sim[1], Object.assign(v, n)); rs.end('{}'); return; }
    const o = req.headers.origin || '', v = visits.get(o.split(':')[2]) || {}, what = req.method + ' ' + req.url, at = Date.now(); let fault = null;
    if (req.method !== 'OPTIONS') for (const [i, f] of (v.faults || []).entries()) {
      const c = (v.count[i] ||= { n: 0, from: 0 });
      if (!c.from && new RegExp(f.on).test(what) && ++c.n >= f.n) c.from = at;
      if (c.from && at - c.from < (f.for || 1e6) * 1000 && !(f.then === 'cut' && !new RegExp(f.on).test(what)) && !(f.then === 'plan' && req.method === 'GET')) fault = f.then;
    }
    if (v.down) fault = 'gone';
    const log = s => { if (v.log && req.method !== 'OPTIONS' && !/\/v1\/events/.test(req.url)) appendFileSync(v.log, JSON.stringify({ at, ms: Date.now() - at, what, status: s, fault: fault || undefined, bytes: body.length }) + '\n'); };
    if (fault === 'gone') { log('no answer'); req.socket.destroy(); return; }
    if (say[fault]) { const [s, code, message] = say[fault]; log(s); rs.writeHead(s, CORS(o)); rs.end(JSON.stringify({ error: { code, message } })); return; }
    const go = () => { const up = request({ host: '127.0.0.1', port: API, method: req.method, path: req.url, headers: { ...req.headers, 'content-length': body.length } }, r => {
      log(r.statusCode); if (fault === 'cut') { r.resume(); req.socket.destroy(); return; }
      const pic = r.statusCode === 404 && pics.get(req.url.split('/thumb?k=')[1]);
      if (pic) { r.resume(); rs.writeHead(200, { ...CORS(o || sites[0]), 'Content-Type': 'image/webp', 'Cross-Origin-Resource-Policy': 'same-site' }); rs.end(pic); return; }
      rs.writeHead(r.statusCode, r.headers); r.pipe(rs);
    }); up.on('error', () => req.socket.destroy()); up.end(body); };
    if (fault === 'slow') setTimeout(go, 12000); else go();
  });
}).listen(DOOR, '127.0.0.1', () => console.log('ready'));
