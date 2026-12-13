// Cloud box templates. Their contents are ordinary simulator components, never a second physics model.
import { workspaceAccess, canWrite, readJson, MAX_BENCH, QUOTA } from './benches.js';
import { ApiError, newId, now, sha256 } from './util.js';
import { bxValidate, bxSync } from '../../jek/tools/jekray/src/core/boxes.js';
import { portsOf } from '../../jek/tools/jekray/src/engines/fibre.js';

const boxBytes = s => new TextEncoder().encode(s).length;
const signature = e => portsOf(e).map(p => ({ elec: p.elec || '', chip: !!p.chip }));
const stmt = (env, sql, ...args) => env.DB.prepare(sql).bind(...args);
const conflict = () => new ApiError(409, 'box_conflict', 'The template or affected experiments changed. Review the affected list again.');

async function entitled(env, user) {
  const own = await stmt(env, "SELECT id FROM workspaces WHERE owner_id=? AND kind='personal'", user.id).first();
  const a = own && await workspaceAccess(env, user, own.id);
  if (!a || !a.active) throw new ApiError(402, 'no_plan', 'Cloud boxes need JEKrayPro or a paid team seat.');
}
async function access(env, user, ws, write = false) {
  const a = await workspaceAccess(env, user, ws);
  await entitled(env, user);
  if (!a.active) throw new ApiError(402, 'no_plan', 'This workspace needs an active plan.');
  if (write) canWrite(a);
  return a;
}
async function rowOf(env, user, id, write = false) {
  const row = await stmt(env, 'SELECT * FROM boxes WHERE id=?', id).first();
  if (!row) throw new ApiError(404, 'not_found', 'No such box.');
  await access(env, user, row.workspace_id, write);
  return row;
}
function checked(value) {
  try {
    const t = bxValidate(value);
    if (typeof t.name !== 'string' || !t.name.trim()) throw Error('A box name is required.');
    t.name = t.name.trim().slice(0, 120);
    if (boxBytes(JSON.stringify(t)) > MAX_BENCH) throw Error('A box can be at most 2 MB.');
    return t;
  } catch (err) { throw new ApiError(400, 'bad_box', err.message); }
}
const resultRow = row => ({ ...JSON.parse(row.content), workspaceId: row.workspace_id });
export async function list(env, user, ws) {
  const a = await access(env, user, ws);
  const { results } = await stmt(env, 'SELECT * FROM boxes WHERE workspace_id=? ORDER BY name,id', ws).all();
  return { templates: results.map(resultRow), role: a.role };
}
export async function get(env, user, id) { return resultRow(await rowOf(env, user, id)); }
export async function create(req, env, user, ws) {
  await access(env, user, ws, true);
  const t = checked((await readJson(req)).template);
  t.id = 'bx-' + newId(); t.revision = 1; delete t.workspaceId;
  const content = JSON.stringify(t), at = now();
  await checkBoxQuota(env, ws, boxBytes(content) * 2);
  await env.DB.batch([
    stmt(env, 'INSERT INTO boxes VALUES (?,?,?,?,?,?,?)', t.id, ws, t.name, 1, content, at, user.id),
    stmt(env, 'INSERT INTO box_versions VALUES (?,?,?,?,?)', t.id, 1, content, at, user.id),
  ]);
  return { ...t, workspaceId: ws };
}
async function checkBoxQuota(env, ws, growth) {
  const row = await stmt(env, `SELECT w.kind,
    (SELECT COALESCE(SUM(size_bytes),0) FROM benches WHERE workspace_id=w.id) +
    (SELECT COALESCE(SUM(v.size_bytes),0) FROM bench_versions v JOIN benches b ON b.id=v.bench_id WHERE b.workspace_id=w.id) +
    (SELECT COALESCE(SUM(length(CAST(content AS BLOB))),0) FROM boxes WHERE workspace_id=w.id) +
    (SELECT COALESCE(SUM(length(CAST(v.content AS BLOB))),0) FROM box_versions v JOIN boxes b ON b.id=v.box_id WHERE b.workspace_id=w.id) AS used
    FROM workspaces w WHERE id=?`, ws).first();
  if (!row || row.used + growth > (QUOTA[row.kind] || QUOTA.personal)) throw new ApiError(413, 'quota', 'The workspace storage is full.');
}
async function affected(env, id) {
  const { results } = await stmt(env, `SELECT b.* FROM benches b WHERE b.deleted_at IS NULL
    AND EXISTS (SELECT 1 FROM json_each(b.head_json,'$.boxes') j WHERE json_extract(j.value,'$.templateId')=?) ORDER BY b.id`, id).all();
  return results;
}
async function preview(env, user, row) {
  const epoch = (await env.DB.prepare('SELECT epoch FROM box_epoch WHERE id=1').first()).epoch;
  const rows = await affected(env, row.id);
  const visible = new Set((await stmt(env, 'SELECT workspace_id FROM members WHERE user_id=?', user.id).all()).results.map(r => r.workspace_id));
  const token = await sha256(JSON.stringify([row.id, row.revision, epoch, rows.map(r => [r.id, r.head_version])]));
  return { rows, epoch, token, experiments: rows.filter(r => visible.has(r.workspace_id)).map(r => ({ id: r.id, name: r.name,
    count: (JSON.parse(r.head_json).boxes || []).filter(b => b.templateId === row.id).length })), hidden: rows.filter(r => !visible.has(r.workspace_id)).length };
}
export async function impact(env, user, id) {
  const row = await rowOf(env, user, id, true), p = await preview(env, user, row);
  return { revision: row.revision, token: p.token, experiments: p.experiments, hidden: p.hidden };
}
// New bench saves resolve the current template and prove access to each referenced workspace.
// Never accept a client-authored template revision as permission to overwrite a server template.
export async function prepareContent(env, user, content) {
  const data = JSON.parse(content);
  if (!data.boxes?.length) return content;
  await entitled(env, user);
  if (!Array.isArray(data.boxes) || !Array.isArray(data.elements) || data.boxes.some(b => !b || typeof b.templateId !== 'string' || !Number.isInteger(b.revision) || b.revision < 1 || !b.map || typeof b.map !== 'object' || !Array.isArray(b.baseline) || !b.template || !Array.isArray(b.template.elements))) throw new ApiError(400, 'bad_box', 'Invalid box instance.');
  const templates = [];
  for (const id of new Set(data.boxes.map(b => b.templateId))) templates.push(await get(env, user, id));
  for (const b of data.boxes) if (b.revision > templates.find(t => t.id === b.templateId).revision) throw new ApiError(400, 'bad_box', 'The box revision is not known.');
  const out = bxSync(data, templates, signature);
  if (out.errors.length) throw new ApiError(409, 'box_ports', out.errors[0].message);
  const value = JSON.stringify(data);
  if (boxBytes(value) > MAX_BENCH) throw new ApiError(413, 'too_large', 'The updated experiment exceeds 2 MB.');
  return value;
}
export async function update(req, env, user, id) {
  const row = await rowOf(env, user, id, true), body = await readJson(req);
  if (Number(req.headers.get('If-Match')?.replaceAll('"', '')) !== row.revision) throw conflict();
  const p = await preview(env, user, row);
  if (body.impactToken !== p.token) throw conflict();
  const t = checked(body.template); t.id = id; t.revision = row.revision + 1; delete t.workspaceId;
  const content = JSON.stringify(t), at = now(), guards = [], writes = [], historyKeys = [], updates = [];
  const operation = newId();
  // A failing CHECK rolls back the whole D1 batch, including all experiment heads.
  guards.push(stmt(env, `INSERT INTO box_guard VALUES (?,(SELECT CASE WHEN epoch=? AND
    (SELECT revision FROM boxes WHERE id=?)=? THEN 1 ELSE 0 END FROM box_epoch WHERE id=1))`, operation, p.epoch, id, row.revision));
  await checkBoxQuota(env, row.workspace_id, boxBytes(content) * 2 - boxBytes(row.content));
  writes.push(stmt(env, 'UPDATE boxes SET name=?,revision=?,content=?,updated_at=?,updated_by=? WHERE id=?', t.name, t.revision, content, at, user.id, id));
  const growthByWorkspace = new Map();
  for (const b of p.rows) {
    const data = JSON.parse(b.head_json), out = bxSync(data, [t], signature);
    if (out.errors.length) throw new ApiError(409, 'box_ports', 'A linked experiment has a connection that this edit would break. Disconnect that port first.');
    const next = JSON.stringify(data), size = boxBytes(next);
    if (size > MAX_BENCH) throw new ApiError(413, 'too_large', 'A linked experiment would exceed 2 MB.');
    growthByWorkspace.set(b.workspace_id, (growthByWorkspace.get(b.workspace_id) || 0) + Math.max(0, size - b.size_bytes) + b.size_bytes);
    // Preserve the exact previous head even when it had not yet received an autosave checkpoint.
    const key = `box-updates/${operation}/${b.id}/${b.head_version}.jekray`;
    historyKeys.push(key);
    updates.push({ b, next, size, key });
  }
  for (const [ws, growth] of growthByWorkspace) await checkBoxQuota(env, ws, growth);
  for (const { b, next, size, key } of updates) {
    await env.BENCHES.put(key, b.head_json);
    writes.push(stmt(env, `INSERT OR IGNORE INTO bench_versions (bench_id,version,r2_key,size_bytes,created_at,created_by,label) VALUES (?,?,?,?,?,?,?)`,
      b.id, b.head_version, key, b.size_bytes, at, user.id, 'Before box template update'));
    writes.push(stmt(env, 'UPDATE benches SET head_json=?,head_version=head_version+1,size_bytes=?,updated_at=?,updated_by=?,thumb_key=NULL WHERE id=?', next, size, at, user.id, b.id));
  }
  writes.push(stmt(env, 'INSERT INTO box_versions VALUES (?,?,?,?,?)', id, t.revision, content, at, user.id),
    stmt(env, 'INSERT INTO audit (id,workspace_id,user_id,action,target,at) VALUES (?,?,?,?,?,?)', newId(), row.workspace_id, user.id, 'box.update', id, at),
    stmt(env, 'DELETE FROM box_guard WHERE id=?', operation));
  try { await env.DB.batch([...guards, ...writes]); }
  catch (err) { if (historyKeys.length) await env.BENCHES.delete(historyKeys).catch(() => {}); if (String(err).includes('CHECK')) throw conflict(); throw err; }
  // Unreferenced pre-update objects (a checkpoint for that version already existed) are disposable.
  for (const { b, key } of updates) {
    const kept = await stmt(env, 'SELECT r2_key FROM bench_versions WHERE bench_id=? AND version=?', b.id, b.head_version).first();
    if (kept?.r2_key !== key) await env.BENCHES.delete(key).catch(() => {});
  }
  return { template: { ...t, workspaceId: row.workspace_id }, affected: p.rows.length, updated: p.rows.filter(b => p.experiments.some(e => e.id === b.id)).map(b => ({ id: b.id, from: b.head_version, version: b.head_version + 1 })) };
}
export async function remove(req, env, user, id) {
  const row = await rowOf(env, user, id, true), p = await preview(env, user, row);
  // Include the bin: restoring a deleted experiment must not leave a dangling template.
  const linked = await stmt(env, `SELECT id FROM benches WHERE EXISTS
    (SELECT 1 FROM json_each(head_json,'$.boxes') j WHERE json_extract(j.value,'$.templateId')=?) LIMIT 1`, id).first();
  if (linked) throw new ApiError(409, 'box_in_use', 'This box is used by a saved experiment. Detach its instances first (including experiments in the bin).');
  const key = newId();
  try { await env.DB.batch([
    stmt(env, 'INSERT INTO box_guard VALUES (?,(SELECT CASE WHEN epoch=? THEN 1 ELSE 0 END FROM box_epoch WHERE id=1))', key, p.epoch),
    stmt(env, 'DELETE FROM boxes WHERE id=? AND revision=?', id, row.revision), stmt(env, 'DELETE FROM box_guard WHERE id=?', key),
  ]); } catch (err) { if (String(err).includes('CHECK')) throw conflict(); throw err; }
  return { ok: true };
}
