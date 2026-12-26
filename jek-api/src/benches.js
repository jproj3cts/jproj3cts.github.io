// Cloud benches: the current .jekray (the head) in D1, earlier versions in R2. A head over 1 MB is kept in R2 too
// (stowHead), as D1 keeps strings of at most 2,000,000 bytes.
//
// Every save carries the version it was based on (If-Match); a save based on
// an older one gets 409 with the newer number, so two tabs or two devices
// never silently overwrite each other. The head's version goes up by one on
// every save; a copy is cut into R2 on create, on an explicit Save, at most
// every 10 minutes of editing, and before a restore. History keeps the last
// 50 copies plus one a day for 90 days.
//
// Reading and exporting always work. Saving needs an active plan on the
// workspace (or its grace period) and a role of editor or above.

import { licenceFor } from './institutions.js';
import { planActive, teamSeatActive } from './users.js';
import { kindOfName } from './files.js';
import { ApiError, newId, now } from './util.js';

export const MAX_BENCH = 10 * 1024 * 1024;
const MAX_MB = MAX_BENCH / 1024 / 1024;
// the largest head kept in D1 itself (its strings are at most 2,000,000 bytes); a larger one goes to R2
export const HEAD_INLINE = 1024 * 1024;
// a bench's request: its text as a JSON string (each quote in it escaped, so up to twice as long) and the rest
export const BENCH_BODY = 2 * MAX_BENCH + 256 * 1024;
export const QUOTA = { personal: 1024 ** 3, team: 10 * 1024 ** 3, institution: 10 * 1024 ** 3 };
const CUT_EVERY = 10 * 60 * 1000;
const KEEP_RECENT = 50;
const KEEP_DAILY_MS = 90 * 24 * 60 * 60 * 1000;
export const BIN_MS = 30 * 24 * 60 * 60 * 1000;
const WRITERS = new Set(['owner', 'admin', 'editor']);
const MOVERS = new Set(['owner', 'admin']);   // who may take a bench out of a team
// an editing lease: renewed by the app every minute while the bench is open
export const LEASE_MS = 2 * 60 * 1000;
const OVER_TRIES = 8;     // a save over another's, begun again when a third arrives in between

const r2Key = (ws, bench, version) => `w/${ws}/b/${bench}/v/${version}.jekray`;
const bytes = (s) => new TextEncoder().encode(s).length;
const headR2Key = (ws, bench, version) => `w/${ws}/b/${bench}/h/${version}-${newId()}.json`;

// Where a head of this size is kept: in D1 (head_json) when it is small, else in R2 under a key of its own (no two
// saves share one, so a save that loses a race cannot overwrite the winner's), written before the row that names it,
// so a reader never meets a key with nothing behind it.
async function stowHead(env, ws, bench, version, content) {
  if (bytes(content) <= HEAD_INLINE) return { json: content, key: null };
  const key = headR2Key(ws, bench, version);
  await env.BENCHES.put(key, content, { httpMetadata: { contentType: 'application/json' } });
  return { json: '', key };
}
// a row's head (head_json, head_key), wherever it is kept
export async function headOf(env, row) {
  if (!row.head_key) return row.head_json;
  const obj = await env.BENCHES.get(row.head_key);
  if (!obj) throw new ApiError(500, 'lost', 'This bench could not be read just now.');
  return obj.text();
}
// The content with the bench's name written in it, where a content says its name: a bench opened from its content alone
// has the name it was last given. Written as it was (a file saved with indents keeps them).
export function named(content, name) {
  let data;
  try { data = JSON.parse(content); } catch { return content; }
  if (!data || typeof data !== 'object' || typeof data.name !== 'string' || data.name === name || data.format === 'jekfile') return content;
  data.name = name;
  const indent = /^\{\r?\n([ \t]+)"/.exec(content);
  const out = JSON.stringify(data, null, indent ? indent[1] : undefined);
  return bytes(out) > MAX_BENCH ? content : out;
}
const dropHead = async (env, key) => { if (key) await env.BENCHES.delete(key); };

// ---------- access ----------

// A workspace's plan counts, or, for a personal one, a university's licence
// or a paid seat in a team covers its owner (the only member a personal
// workspace has).
async function activeFor(env, user, row) {
  if (planActive(row.status && row)) return true;
  if (row.kind !== 'personal') return false;
  const lic = await licenceFor(env, user);
  if (lic && !lic.full) return true;
  return teamSeatActive(env, user);
}

// The caller's role in a workspace, and whether its plan is active.
export async function workspaceAccess(env, user, wsId) {
  const row = await env.DB.prepare(
    `SELECT w.id, w.kind, m.role, s.plan, s.status, s.period_end, s.past_due_since, s.stripe_customer
       FROM workspaces w JOIN members m ON m.workspace_id = w.id AND m.user_id = ?
       LEFT JOIN subscriptions s ON s.workspace_id = w.id
      WHERE w.id = ?`,
  )
    .bind(user.id, wsId)
    .first();
  // Someone else's workspace looks the same as one that does not exist.
  if (!row) throw new ApiError(404, 'not_found', 'No such workspace.');
  return { ws: row.id, kind: row.kind, role: row.role, active: await activeFor(env, user, row) };
}

export async function benchAccess(env, user, benchId, { bin = false } = {}) {
  const row = await env.DB.prepare(
    `SELECT b.id, b.workspace_id, b.folder_id, b.name, b.head_version, b.size_bytes, b.created_at,
            b.updated_at, b.deleted_at, u.name AS updated_by_name, u.avatar_key AS updated_by_avatar, b.updated_by, b.thumb_key,
            b.forked_from, b.forked_version, b.forked_name, b.tool, b.head_key, w.kind, m.role, s.plan, s.status, s.period_end, s.past_due_since, s.stripe_customer,
            l.user_id AS lease_user, l.since AS lease_since, l.until AS lease_until, lu.name AS lease_name, lu.avatar_key AS lease_avatar
       FROM benches b
       JOIN workspaces w ON w.id = b.workspace_id
       JOIN members m ON m.workspace_id = b.workspace_id AND m.user_id = ?
       LEFT JOIN subscriptions s ON s.workspace_id = b.workspace_id
       LEFT JOIN users u ON u.id = b.updated_by
       LEFT JOIN bench_leases l ON l.bench_id = b.id AND l.until > ?
       LEFT JOIN users lu ON lu.id = l.user_id
      WHERE b.id = ?`,
  )
    .bind(user.id, now(), benchId)
    .first();
  if (!row || (row.deleted_at && !bin)) throw new ApiError(404, 'not_found', 'No such bench.');
  return { bench: row, role: row.role, active: await activeFor(env, user, row), kind: row.kind };
}

export function canWrite(a, { plan = true } = {}) {
  // a university's licence is not a place for benches
  if (a.kind === 'institution') throw new ApiError(403, 'forbidden', 'Benches cannot be saved to a university licence.');
  if (!WRITERS.has(a.role)) throw new ApiError(403, 'forbidden', 'Your role in this workspace cannot change benches.');
  if (plan && !a.active) throw new ApiError(402, 'no_plan', 'Saving to the cloud needs JEKrayPro.');
}

// a person as the app shows them: name and, when they have one, picture
export const avatarPath = (id, key) => (key ? `/v1/users/${id}/avatar?k=${key.slice(key.lastIndexOf('/') + 1)}` : null);
const person = (id, name, key) => (id ? { id, name, avatar: avatarPath(id, key) } : null);

const meta = (b) => ({
  id: b.id,
  workspace_id: b.workspace_id,
  folder_id: b.folder_id,
  name: b.name,
  version: b.head_version,
  size_bytes: b.size_bytes,
  created_at: b.created_at,
  updated_at: b.updated_at,
  updated_by: person(b.updated_by, b.updated_by_name, b.updated_by_avatar),
  // who holds its editing lease just now, if anyone
  editing: b.lease_user ? { ...person(b.lease_user, b.lease_name, b.lease_avatar), since: b.lease_since, until: b.lease_until } : null,
  deleted_at: b.deleted_at,
  tool: b.tool || 'jekray',
  thumb: thumbPath(b.id, b.thumb_key),
  forked_from: b.forked_from ? { id: b.forked_from, version: b.forked_version, name: b.forked_name } : null,
});

// ---------- input ----------

export async function readJson(req) {
  const len = Number(req.headers.get('Content-Length') || 0);
  if (len > BENCH_BODY) throw new ApiError(413, 'too_large', `A bench can be at most ${MAX_MB} MB.`);
  try {
    return await req.json();
  } catch {
    throw new ApiError(400, 'bad_request', 'The request body is not valid JSON.');
  }
}

// Which tool a bench's content is for: a .jekion says format 'jekion', a .coat (a coating from JEKray's Coating
// designer, once JEKfilm, whose older files are .jekfilm) format
// 'jekfilm', a .jekcad (a JEKcad part studio) format 'jekcad', a .optic (a design in JEKray's Optics designer) format
// 'jekoptic', a .jekrf (a JEKrf bench) 'jekrf', a .rfd (a design in JEKrf's RF designer) 'jekrfd' and a .jekbox (a
// Box saved from a JEKray bench) 'jekbox'; anything else
// is JEKray's.
export const TOOLS = { jekray: { name: 'JEKray', ext: 'jekray' }, jekion: { name: 'JEKion', ext: 'jekion' }, jekfilm: { name: 'Coating designer', ext: 'coat', thing: 'coating', label: 'a coating' }, jekcad: { name: 'JEKcad', ext: 'jekcad', thing: 'part studio' },
  jekoptic: { name: 'Optics designer', ext: 'optic', thing: 'design', label: 'an Optics designer design' }, jekrf: { name: 'JEKrf', ext: 'jekrf' }, jekrfd: { name: 'RF designer', ext: 'rfd', thing: 'design', label: 'an RF designer design' },
  // a Box saved by itself from a JEKray bench (a .jekbox), to put on other benches
  jekbox: { name: 'Box', ext: 'jekbox', thing: 'box', label: 'a Box' },
  // a file an app reads in (src/files.js): its name carries its own extension
  file: { name: 'File', ext: null, thing: 'file', label: 'a file' } };
export function toolOf(content) {
  try {
    const f = JSON.parse(content).format;
    return f === 'jekion' || f === 'jekfilm' || f === 'jekcad' || f === 'jekoptic' || f === 'jekrf' || f === 'jekrfd' || f === 'jekbox' ? f : 'jekray';
  } catch {
    return 'jekray';
  }
}

// The .jekray or .jekion text, checked to be a JSON object of at most MAX_BENCH.
function benchContent(body) {
  const c = body && body.content;
  if (typeof c !== 'string') throw new ApiError(400, 'bad_request', 'content must be the .jekray text.');
  if (bytes(c) > MAX_BENCH) throw new ApiError(413, 'too_large', `A bench can be at most ${MAX_MB} MB.`);
  let data;
  try {
    data = JSON.parse(c);
  } catch {
    throw new ApiError(400, 'bad_bench', 'That is not a .jekray bench.');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data) || data.format === undefined) {
    throw new ApiError(400, 'bad_bench', 'That is not a .jekray bench.');
  }
  // a file's description is written by the API alone, when the file is uploaded (src/files.js)
  if (data.format === 'jekfile') throw new ApiError(400, 'bad_bench', 'A file is kept by uploading it.');
  return c;
}

export function cleanName(v, fallback) {
  const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120) : '';
  if (s) return s;
  if (fallback !== undefined) return fallback;
  throw new ApiError(400, 'bad_request', 'A name is needed.');
}

export async function folderIn(env, ws, folderId) {
  if (folderId === null || folderId === undefined || folderId === '') return null;
  const f = await env.DB.prepare('SELECT id FROM folders WHERE id = ? AND workspace_id = ?').bind(folderId, ws).first();
  if (!f) throw new ApiError(400, 'bad_folder', 'No such folder in this workspace.');
  return f.id;
}

// ---------- quota ----------

export async function usage(env, ws) {
  const r = await env.DB.prepare(
    `SELECT (SELECT COALESCE(SUM(size_bytes), 0) FROM benches WHERE workspace_id = ?1)
          + (SELECT COALESCE(SUM(v.size_bytes), 0) FROM bench_versions v JOIN benches b ON b.id = v.bench_id WHERE b.workspace_id = ?1) AS n`,
  )
    .bind(ws)
    .first();
  return r.n;
}

export async function checkQuota(env, ws, kind, adding) {
  const limit = QUOTA[kind] || QUOTA.personal;
  if ((await usage(env, ws)) + adding > limit) {
    throw new ApiError(413, 'quota', `This workspace has used its ${limit / 1024 ** 3} GB of cloud storage.`);
  }
}

// ---------- versions ----------

async function cutVersion(env, ws, bench, version, content, userId, label = null) {
  const key = r2Key(ws, bench, version);
  await env.BENCHES.put(key, content, { httpMetadata: { contentType: 'application/json' } });
  await env.DB.prepare(
    `INSERT OR REPLACE INTO bench_versions (bench_id, version, r2_key, size_bytes, created_at, created_by, label)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(bench, version, key, bytes(content), now(), userId, label)
    .run();
  await prune(env, bench);
}

// Keep the newest 50, then the newest of each UTC day for 90 days.
export async function prune(env, bench, t = now()) {
  // a version a fork was made from is kept, so the history can show where each fork left
  const { results } = await env.DB.prepare(
    `SELECT version, r2_key, created_at FROM bench_versions v
      WHERE bench_id = ?1 AND NOT EXISTS (SELECT 1 FROM benches f WHERE f.forked_from = ?1 AND f.forked_version = v.version)
      ORDER BY version DESC`,
  )
    .bind(bench)
    .all();
  const days = new Set();
  const drop = [];
  results.forEach((v, i) => {
    if (i < KEEP_RECENT) return;
    const day = Math.floor(v.created_at / 86400000);
    if (t - v.created_at < KEEP_DAILY_MS && !days.has(day)) days.add(day);
    else drop.push(v);
  });
  if (!drop.length) return;
  await env.BENCHES.delete(drop.map((v) => v.r2_key));
  await env.DB.batch(
    drop.map((v) => env.DB.prepare('DELETE FROM bench_versions WHERE bench_id = ? AND version = ?').bind(bench, v.version)),
  );
}

async function lastCut(env, bench) {
  const r = await env.DB.prepare('SELECT MAX(created_at) AS t FROM bench_versions WHERE bench_id = ?').bind(bench).first();
  return r.t || 0;
}

const audit = (env, ws, user, action, target) =>
  env.DB.prepare('INSERT INTO audit (id, workspace_id, user_id, action, target, at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(newId(), ws, user, action, target, now())
    .run();

// ---------- handlers ----------

// GET /v1/workspaces/:w/benches?folder=&q=&bin=1
export async function list(req, env, user, wsId) {
  const a = await workspaceAccess(env, user, wsId);
  const url = new URL(req.url);
  const bin = url.searchParams.get('bin') === '1';
  const q = (url.searchParams.get('q') || '').trim();
  const folder = url.searchParams.get('folder');
  const tool = url.searchParams.get('tool');
  let sql = `SELECT b.id, b.workspace_id, b.folder_id, b.name, b.head_version, b.size_bytes, b.created_at,
                    b.updated_at, b.deleted_at, b.updated_by, u.name AS updated_by_name, u.avatar_key AS updated_by_avatar, b.thumb_key,
                    b.forked_from, b.forked_version, b.forked_name, b.tool,
                    l.user_id AS lease_user, l.since AS lease_since, l.until AS lease_until, lu.name AS lease_name, lu.avatar_key AS lease_avatar
               FROM benches b LEFT JOIN users u ON u.id = b.updated_by
               LEFT JOIN bench_leases l ON l.bench_id = b.id AND l.until > ?
               LEFT JOIN users lu ON lu.id = l.user_id
              WHERE b.workspace_id = ? AND b.deleted_at ${bin ? `> ${PURGING}` : 'IS NULL'}`;
  const args = [now(), a.ws];
  if (TOOLS[tool]) {
    sql += ' AND b.tool = ?';
    args.push(tool);
  }
  if (q) {
    sql += " AND b.name LIKE ? ESCAPE '\\'";
    args.push('%' + q.replace(/[\\%_]/g, (c) => '\\' + c) + '%');
  } else if (folder !== null && !bin) {
    if (folder === '') sql += ' AND b.folder_id IS NULL';
    else {
      sql += ' AND b.folder_id = ?';
      args.push(folder);
    }
  }
  sql += bin ? ' ORDER BY b.deleted_at DESC' : ' ORDER BY b.updated_at DESC';
  const { results } = await env.DB.prepare(sql).bind(...args).all();
  const used = await usage(env, a.ws);
  return {
    benches: results.map(meta),
    role: a.role,
    active: a.active,
    // this API can delete for good what is in the bin (purgeOne, emptyBin): the page offers it only when told so here
    purges: MOVERS.has(a.role),
    usage: { bytes: used, quota: QUOTA[a.kind] || QUOTA.personal },
  };
}

// POST /v1/workspaces/:w/benches  {name, folder_id?, content}
export async function create(req, env, user, wsId) {
  const a = await workspaceAccess(env, user, wsId);
  canWrite(a);
  const body = await readJson(req);
  const content = benchContent(body);
  const name = cleanName(body.name, 'Untitled bench');
  const folder = await folderIn(env, a.ws, body.folder_id);
  await checkQuota(env, a.ws, a.kind, 2 * bytes(content));
  const id = newId();
  const t = now();
  const head = await stowHead(env, a.ws, id, 1, content);
  await env.DB.prepare(
    `INSERT INTO benches (id, workspace_id, folder_id, name, head_json, head_key, head_version, size_bytes,
                          created_at, created_by, updated_at, updated_by, tool)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, a.ws, folder, name, head.json, head.key, bytes(content), t, user.id, t, user.id, toolOf(content))
    .run();
  await cutVersion(env, a.ws, id, 1, content, user.id, body.label ? cleanName(body.label, null) : null);
  const { bench } = await benchAccess(env, user, id);
  return meta(bench);
}

// a bench's (or a file's) description as the list gives it
export async function metaOf(env, user, id) {
  const { bench } = await benchAccess(env, user, id);
  return meta(bench);
}

// GET /v1/benches/:b
export async function get(env, user, benchId) {
  const { bench } = await benchAccess(env, user, benchId, { bin: true });
  const row = await env.DB.prepare('SELECT head_json, head_key FROM benches WHERE id = ?').bind(bench.id).first();
  return { ...meta(bench), content: await headOf(env, row) };
}

// PUT /v1/benches/:b  If-Match: <version>  {content, name?, checkpoint?, label?, over?, keep?}
// The name travels with the content, so a save that is the last thing a
// closing page does still renames the bench.
// If-Match is the version the page last saw. One saved since refuses the save (409), unless `over` says to go over it:
// the version replaced is then put into the history first, whoever saved it, in this one request. `keep` keeps the
// version replaced even though it was seen. The answer's `kept` is the version kept (null: nothing had to be).
export async function save(req, env, user, benchId) {
  const a = await benchAccess(env, user, benchId);
  canWrite(a);
  const match = Number((req.headers.get('If-Match') || '').replace(/[W/"]/g, ''));
  if (!Number.isInteger(match) || match < 1) {
    throw new ApiError(428, 'version_needed', 'Say which version this save is based on (If-Match).');
  }
  if (a.bench.tool === 'file') throw new ApiError(400, 'not_a_project', 'A file is changed by uploading it again.');
  const body = await readJson(req);
  const content = benchContent(body);
  const b = a.bench;
  const was = TOOLS[b.tool] ? b.tool : 'jekray', given = toolOf(content);
  if (given !== was) {
    throw new ApiError(400, 'bad_bench', `This is ${TOOLS[was].label || `a ${TOOLS[was].name} ${TOOLS[was].thing || 'bench'}`}: a .${TOOLS[given].ext} cannot be saved over it.`);
  }
  // someone else is editing it: they hold its lease (take it over first, or open theirs)
  if (b.lease_user && b.lease_user !== user.id) {
    throw new ApiError(423, 'locked', `${b.lease_name} is editing this bench.`, { editing: meta(b).editing, version: b.head_version });
  }
  const growth = bytes(content) - b.size_bytes;
  if (growth > 0) await checkQuota(env, b.workspace_id, a.kind, growth);
  const t = now();
  let next, kept = null, done = false, on_ = b;
  // (over: from the top again when another save arrives in between, so that one is kept too)
  for (let i = 0; i < (body.over ? OVER_TRIES : 1) && !done; i++) {
    const on = body.over ? await env.DB.prepare('SELECT head_json, head_key, head_version, updated_by, name FROM benches WHERE id = ? AND deleted_at IS NULL').bind(b.id).first() : { ...b, head_version: match };
    if (!on) break;
    kept = null;
    if ((body.over && on.head_version !== match) || (body.keep && b.head_version === match)) kept = await keepReplaced(env, b, on, user);
    if (kept === undefined) continue;          // (replaced while it was being read)
    next = on.head_version + 1;
    const head = await stowHead(env, b.workspace_id, b.id, next, content);
    // Only succeeds if nobody saved since the version the app started from (or, over, the one just kept).
    const r = await env.DB.prepare(
      `UPDATE benches SET head_json = ?, head_key = ?, head_version = ?, size_bytes = ?, updated_at = ?, updated_by = ?, name = COALESCE(?, name)
        WHERE id = ? AND head_version = ? AND deleted_at IS NULL`,
    )
      .bind(head.json, head.key, next, bytes(content), t, user.id, cleanName(body.name, null), b.id, on.head_version)
      .run();
    done = !!r.meta.changes;
    on_ = on;
    if (!done) await dropHead(env, head.key);   // this save's own head, which no row names
  }
  if (!done) {
    const cur = await env.DB.prepare('SELECT b.head_version, b.updated_at, b.updated_by, u.name, u.avatar_key FROM benches b LEFT JOIN users u ON u.id = b.updated_by WHERE b.id = ?').bind(b.id).first();
    throw new ApiError(409, 'conflict', 'This bench was saved somewhere else since you opened it.', {
      version: cur ? cur.head_version : null,
      updated_at: cur ? cur.updated_at : null,
      updated_by: cur ? person(cur.updated_by, cur.name, cur.avatar_key) : null,
    });
  }
  // the head this save replaced, when it was the one read above (else a save between left it; the bin's purge or the
  // workspace's deletion clears what is left)
  if ((body.over || b.head_version === match) && on_.head_key) await dropHead(env, on_.head_key);
  const label = typeof body.label === 'string' ? cleanName(body.label, null) : null;
  if (body.checkpoint || label || t - (await lastCut(env, b.id)) >= CUT_EVERY) {
    await cutVersion(env, b.workspace_id, b.id, next, content, user.id, label);
  }
  return { id: b.id, version: next, updated_at: t, size_bytes: bytes(content), name: cleanName(body.name, on_.name), kept };
}
// The head about to be replaced, put into the history unless it is there: its version, or undefined when it has been
// replaced by another save meanwhile (its content is read from where a large one is kept, dropped once it is replaced)
async function keepReplaced(env, b, on, user) {
  if (await env.DB.prepare('SELECT 1 FROM bench_versions WHERE bench_id = ? AND version = ?').bind(b.id, on.head_version).first()) return on.head_version;
  const row = on.head_json === undefined ? await env.DB.prepare('SELECT head_json, head_key FROM benches WHERE id = ? AND head_version = ?').bind(b.id, on.head_version).first() : on;
  if (!row) return undefined;
  const obj = row.head_key ? await env.BENCHES.get(row.head_key) : null;
  if (row.head_key && !obj) return undefined;
  const by = on.updated_by && on.updated_by !== user.id ? await env.DB.prepare('SELECT name FROM users WHERE id = ?').bind(on.updated_by).first() : null;
  await cutVersion(env, b.workspace_id, b.id, on.head_version, obj ? await obj.text() : row.head_json, on.updated_by, by ? `Saved by ${by.name}` : 'From another tab or device');
  return on.head_version;
}

// The bench's name written into its content too, the version staying what it is (nothing on the bench changed). Only
// over the head it was read from, and only while the name is still that one: a save or a rename in between has the word.
async function nameWithin(env, id) {
  for (let i = 0; i < 3; i++) {
    const row = await env.DB.prepare('SELECT workspace_id, name, head_json, head_key, head_version FROM benches WHERE id = ?').bind(id).first();
    const obj = row.head_key ? await env.BENCHES.get(row.head_key) : null;
    if (row.head_key && !obj) continue;
    const was = obj ? await obj.text() : row.head_json, content = named(was, row.name);
    if (content === was) return;
    const head = await stowHead(env, row.workspace_id, id, row.head_version, content);
    const r = await env.DB.prepare('UPDATE benches SET head_json = ?, head_key = ?, size_bytes = ? WHERE id = ? AND head_version = ? AND head_key IS ? AND name = ?')
      .bind(head.json, head.key, bytes(content), id, row.head_version, row.head_key, row.name)
      .run();
    if (r.meta.changes) { await dropHead(env, row.head_key); return; }
    await dropHead(env, head.key);
  }
}

// PATCH /v1/benches/:b  {name?, folder_id?, workspace_id?}
export async function patch(req, env, user, benchId) {
  const a = await benchAccess(env, user, benchId);
  canWrite(a);
  const body = await readJson(req);
  const sets = [];
  const args = [];
  if (body.name !== undefined) {
    // a file keeps its kind: a new name without its extension takes the old one on
    let name = cleanName(body.name);
    if (a.bench.tool === 'file' && kindOfName(name) !== kindOfName(a.bench.name)) name = cleanName(name + a.bench.name.slice(a.bench.name.lastIndexOf('.')));
    sets.push('name = ?');
    args.push(name);
  }
  // To another workspace: the bench goes whole, its history and forks with it (what is stored is found by the
  // bench, not by the workspace). Out of a team only its owner and admins may take one, since the rest of the team
  // loses it; into a workspace anyone who can save there may bring one, within its storage. Not while someone else
  // has it open to edit. It lands in the folder given there, or at the top.
  const to = body.workspace_id !== undefined && body.workspace_id !== a.bench.workspace_id ? await workspaceAccess(env, user, body.workspace_id) : null;
  if (to) {
    canWrite(to);
    if (a.kind !== 'personal' && !MOVERS.has(a.role)) throw new ApiError(403, 'forbidden', 'Only the team’s owner and admins can move a bench out of the team.');
    if (a.bench.lease_user && a.bench.lease_user !== user.id) {
      throw new ApiError(423, 'locked', `${a.bench.lease_name} is editing this bench.`, { editing: meta(a.bench).editing, version: a.bench.head_version });
    }
    const kept = await env.DB.prepare('SELECT COALESCE(SUM(size_bytes), 0) AS n FROM bench_versions WHERE bench_id = ?').bind(a.bench.id).first();
    await checkQuota(env, to.ws, to.kind, a.bench.size_bytes + kept.n);
    sets.push('workspace_id = ?', 'folder_id = ?');
    args.push(to.ws, await folderIn(env, to.ws, body.folder_id));
  } else if (body.folder_id !== undefined) {
    sets.push('folder_id = ?');
    args.push(await folderIn(env, a.bench.workspace_id, body.folder_id));
  }
  if (!sets.length) throw new ApiError(400, 'bad_request', 'Nothing to change.');
  await env.DB.prepare(`UPDATE benches SET ${sets.join(', ')} WHERE id = ?`).bind(...args, a.bench.id).run();
  if (body.name !== undefined && a.bench.tool !== 'file') await nameWithin(env, a.bench.id);
  if (to) {
    await audit(env, a.bench.workspace_id, user.id, 'bench.move_out', `${a.bench.id} ${a.bench.name}`);   // (its name as it left: what it is called after is not the team's to see)
    await audit(env, to.ws, user.id, 'bench.move_in', a.bench.id);
  }
  const { bench } = await benchAccess(env, user, benchId);
  return meta(bench);
}

// DELETE /v1/benches/:b — to the bin. Allowed without a plan, so a lapsed
// subscriber can still tidy up.
export async function remove(env, user, benchId) {
  const a = await benchAccess(env, user, benchId);
  canWrite(a, { plan: false });
  await env.DB.prepare('UPDATE benches SET deleted_at = ? WHERE id = ?').bind(now(), a.bench.id).run();
  await audit(env, a.bench.workspace_id, user.id, 'bench.delete', a.bench.id);
}

// POST /v1/benches/:b/undelete — back from the bin.
export async function undelete(env, user, benchId) {
  const a = await benchAccess(env, user, benchId, { bin: true });
  canWrite(a, { plan: false });
  if (!a.bench.deleted_at) throw new ApiError(409, 'not_deleted', 'That bench is not in the bin.');
  const back = await env.DB.prepare(`UPDATE benches SET deleted_at = NULL WHERE id = ? AND deleted_at > ${PURGING}`).bind(a.bench.id).run();
  if (!back.meta.changes) throw new ApiError(409, 'not_deleted', 'That bench is not in the bin.');
  await audit(env, a.bench.workspace_id, user.id, 'bench.undelete', a.bench.id);
  const { bench } = await benchAccess(env, user, benchId);
  return meta(bench);
}

// GET /v1/benches/:b/versions: the bench, where it was forked from, its forks, and its kept versions
export async function versions(env, user, benchId) {
  const { bench } = await benchAccess(env, user, benchId, { bin: true });
  const { results } = await env.DB.prepare(
    `SELECT v.version, v.size_bytes, v.created_at, v.label, v.created_by, u.name AS created_by_name
       FROM bench_versions v LEFT JOIN users u ON u.id = v.created_by
      WHERE v.bench_id = ? ORDER BY v.version DESC`,
  )
    .bind(bench.id)
    .all();
  return {
    bench: meta(bench),
    forked_from: meta(bench).forked_from,
    forks: await forksOf(env, user, bench.id),
    versions: results.map((v) => ({
      version: v.version,
      size_bytes: v.size_bytes,
      created_at: v.created_at,
      label: v.label,
      created_by: v.created_by ? { id: v.created_by, name: v.created_by_name } : null,
    })),
  };
}

async function versionContent(env, benchId, version) {
  const v = await env.DB.prepare('SELECT r2_key FROM bench_versions WHERE bench_id = ? AND version = ?')
    .bind(benchId, version)
    .first();
  const obj = v && (await env.BENCHES.get(v.r2_key));
  if (!obj) throw new ApiError(404, 'not_found', 'No such version.');
  return obj.text();
}

// GET /v1/benches/:b/versions/:v
export async function version(env, user, benchId, v) {
  const { bench } = await benchAccess(env, user, benchId, { bin: true });
  return { id: bench.id, version: Number(v), content: await versionContent(env, bench.id, Number(v)) };
}

// POST /v1/benches/:b/versions/:v/restore — the old version becomes the head,
// after the current head is kept as a version of its own.
export async function restore(env, user, benchId, v) {
  const a = await benchAccess(env, user, benchId);
  canWrite(a);
  const b = a.bench;
  const old = named(await versionContent(env, b.id, Number(v)), b.name);
  const head = await headOf(env, await env.DB.prepare('SELECT head_json, head_key FROM benches WHERE id = ?').bind(b.id).first());
  const cut = await env.DB.prepare('SELECT 1 FROM bench_versions WHERE bench_id = ? AND version = ?')
    .bind(b.id, b.head_version)
    .first();
  if (!cut) await cutVersion(env, b.workspace_id, b.id, b.head_version, head, b.updated_by);
  const next = b.head_version + 1;
  const t = now();
  const stowed = await stowHead(env, b.workspace_id, b.id, next, old);
  const r = await env.DB.prepare(
    `UPDATE benches SET head_json = ?, head_key = ?, head_version = ?, size_bytes = ?, updated_at = ?, updated_by = ?, thumb_key = NULL
      WHERE id = ? AND head_version = ?`,
  )
    .bind(stowed.json, stowed.key, next, bytes(old), t, user.id, b.id, b.head_version)
    .run();
  if (!r.meta.changes) {
    await dropHead(env, stowed.key);
    throw new ApiError(409, 'conflict', 'This bench was saved somewhere else meanwhile; try again.');
  }
  if (b.head_key && b.head_key !== stowed.key) await dropHead(env, b.head_key);
  // the picture was of what it replaced: none until the bench is next saved in its app
  if (b.thumb_key) await env.BENCHES.delete(b.thumb_key);
  await cutVersion(env, b.workspace_id, b.id, next, old, user.id, `Restored from version ${Number(v)}`);
  await audit(env, b.workspace_id, user.id, 'bench.restore', `${b.id}@${Number(v)}`);
  return { id: b.id, version: next, updated_at: t, size_bytes: bytes(old) };
}

// ---------- forks ----------
//
// A fork is a new bench made from another's current state or one of its
// versions, that remembers where it came from (its parent only, as in git).
// The original is untouched. Reading the original is all it takes; the fork
// goes where the caller may save.

// POST /v1/benches/:b/fork  {version?, name?, workspace_id?, folder_id?}
export async function fork(req, env, user, benchId) {
  const src = (await benchAccess(env, user, benchId)).bench;
  if (src.tool === 'file') throw new ApiError(400, 'not_a_project', 'A file cannot be forked: download it and upload a copy.');
  const body = await readJson(req);
  const ws = body.workspace_id || src.workspace_id;
  const a = await workspaceAccess(env, user, ws);
  canWrite(a);
  const v = body.version === undefined || body.version === null ? null : Number(body.version);
  if (v !== null && !(Number.isInteger(v) && v >= 1)) throw new ApiError(400, 'bad_request', 'version must be a version number.');
  // the head and its number read together, so a save meanwhile cannot pair one with the other
  let content, from = v;
  if (v === null) {
    const row = await env.DB.prepare('SELECT head_json, head_key, head_version FROM benches WHERE id = ?').bind(src.id).first();
    content = await headOf(env, row);
    from = row.head_version;
  }
  else content = await versionContent(env, src.id, v);
  // the original's version the fork leaves from is kept in its history (by whoever saved it)
  if (v === null && !(await env.DB.prepare('SELECT 1 FROM bench_versions WHERE bench_id = ? AND version = ?').bind(src.id, from).first())) {
    await cutVersion(env, src.workspace_id, src.id, from, content, src.updated_by);
  }
  const folder = body.folder_id === undefined && a.ws === src.workspace_id ? src.folder_id : await folderIn(env, a.ws, body.folder_id);
  const name = cleanName(body.name, cleanName(`${src.name} (fork)`));
  content = named(content, name);
  await checkQuota(env, a.ws, a.kind, 2 * bytes(content));
  const id = newId();
  const t = now();
  const head = await stowHead(env, a.ws, id, 1, content);
  await env.DB.prepare(
    `INSERT INTO benches (id, workspace_id, folder_id, name, head_json, head_key, head_version, size_bytes,
                          created_at, created_by, updated_at, updated_by, forked_from, forked_version, forked_name, tool)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, a.ws, folder, name, head.json, head.key, bytes(content), t, user.id, t, user.id, src.id, from, src.name, src.tool || 'jekray')
    .run();
  await cutVersion(env, a.ws, id, 1, content, user.id, `Forked from “${src.name}”, version ${from}`);
  // the original's picture, when the fork is of how it is now
  if (v === null && src.thumb_key) {
    const obj = await env.BENCHES.get(src.thumb_key);
    if (obj) {
      const key = `w/${a.ws}/b/${id}/t/${newId()}`;
      await env.BENCHES.put(key, await obj.arrayBuffer(), { httpMetadata: obj.httpMetadata });
      await env.DB.prepare('UPDATE benches SET thumb_key = ? WHERE id = ?').bind(key, id).run();
    }
  }
  await audit(env, a.ws, user.id, 'bench.fork', `${id}<${src.id}@${from}`);
  return meta((await benchAccess(env, user, id)).bench);
}

// The forks of a bench that the caller can see (in workspaces they belong to).
async function forksOf(env, user, benchId) {
  const { results } = await env.DB.prepare(
    `SELECT b.id, b.workspace_id, b.name, b.forked_version, b.created_at, b.updated_at, b.thumb_key, u.name AS created_by_name,
            (SELECT COUNT(*) FROM benches g JOIN members gm ON gm.workspace_id = g.workspace_id AND gm.user_id = ?1
              WHERE g.forked_from = b.id AND g.deleted_at IS NULL) AS forks
       FROM benches b JOIN members m ON m.workspace_id = b.workspace_id AND m.user_id = ?1
       LEFT JOIN users u ON u.id = b.created_by
      WHERE b.forked_from = ?2 AND b.deleted_at IS NULL
      ORDER BY b.created_at DESC LIMIT 100`,
  )
    .bind(user.id, benchId)
    .all();
  return results.map((f) => ({
    id: f.id, workspace_id: f.workspace_id, name: f.name, version: f.forked_version, created_at: f.created_at,
    updated_at: f.updated_at, created_by: f.created_by_name, thumb: thumbPath(f.id, f.thumb_key), forks: f.forks,
  }));
}

// ---------- thumbnails ----------
//
// A small picture of the bench, drawn by the app after a save and shown in
// My benches. One per bench, in R2 under a fresh name each time, so its URL
// changes when it does and the browser can keep each one for good.

// ---------- editing leases ----------
// Whoever has a bench open to edit holds its lease, renewed by the app every
// minute and good for LEASE_MS, by each tab they have it open in (bench_tabs): the lease goes with the last of them. Another person opening it is told who is
// editing and can look, fork or take over; a save against someone else's
// live lease is refused (423). A viewer, or someone without a plan, never
// takes one: they only learn who holds it.

// what the app polls: the lease, and the head it may be behind
const leaseState = (b, held) => ({
  held, editing: meta(b).editing, until: held ? b.lease_until : null,
  name: b.name, version: b.head_version, updated_at: b.updated_at, updated_by: person(b.updated_by, b.updated_by_name, b.updated_by_avatar),
  // this API keeps the version a save goes over (save(), over and keep): a page asks for it only when told so here
  keeps: true,
});
// which of a person's tabs: a name of the page's own, '' for a page from before it gave one
const tabOf = (v) => (typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : '');

// POST /v1/benches/:b/lease  {take?, tab?} — take the lease if free (or theirs, or
// expired), renew it if held, take it over with take: true.
export async function lease(req, env, user, benchId) {
  const a = await benchAccess(env, user, benchId);
  const b = a.bench;
  const body = (await req.json().catch(() => null)) || {};
  const writer = a.kind !== 'institution' && WRITERS.has(a.role) && a.active;
  const theirs = b.lease_user && b.lease_user !== user.id;
  if (!writer || (theirs && !body.take)) return leaseState(b, false);
  const t = now();
  const since = b.lease_user === user.id ? b.lease_since : t;
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO bench_leases (bench_id, user_id, since, until) VALUES (?, ?, ?, ?)
         ON CONFLICT (bench_id) DO UPDATE SET user_id = excluded.user_id, since = excluded.since, until = excluded.until`,
    ).bind(b.id, user.id, since, t + LEASE_MS),
    env.DB.prepare('DELETE FROM bench_tabs WHERE bench_id = ? AND (user_id != ? OR until < ?)').bind(b.id, user.id, t),
    env.DB.prepare('INSERT OR REPLACE INTO bench_tabs (bench_id, user_id, tab, until) VALUES (?, ?, ?, ?)').bind(b.id, user.id, tabOf(body.tab), t + LEASE_MS),
  ]);
  if (theirs) await audit(env, b.workspace_id, user.id, 'bench.takeover', b.id);
  return leaseState({ ...b, lease_user: user.id, lease_name: user.name, lease_avatar: user.avatar_key || null, lease_since: since, lease_until: t + LEASE_MS }, true);
}

// DELETE /v1/benches/:b/lease?tab= — a tab lets go of it, and the person with their last (nothing happens if it is
// not theirs)
export async function release(req, env, user, benchId) {
  const { bench } = await benchAccess(env, user, benchId, { bin: true });
  await env.DB.batch([
    env.DB.prepare('DELETE FROM bench_tabs WHERE bench_id = ? AND user_id = ? AND (tab = ? OR until < ?)').bind(bench.id, user.id, tabOf(new URL(req.url).searchParams.get('tab')), now()),
    env.DB.prepare('DELETE FROM bench_leases WHERE bench_id = ?1 AND user_id = ?2 AND NOT EXISTS (SELECT 1 FROM bench_tabs WHERE bench_id = ?1 AND user_id = ?2)').bind(bench.id, user.id),
  ]);
  return { ok: true };
}

// leases a day past their end are cleared out (the scheduled job)
export async function purgeLeases(env) {
  const past = now() - 24 * 60 * 60 * 1000;
  await env.DB.batch(['bench_leases', 'bench_tabs'].map((table) => env.DB.prepare(`DELETE FROM ${table} WHERE until < ?`).bind(past)));
}

export const MAX_THUMB = 128 * 1024;
const thumbPath = (id, key) => (key ? `/v1/benches/${id}/thumb?k=${key.slice(key.lastIndexOf('/') + 1)}` : null);

// The image's type from its first bytes; anything else is refused, so what
// is served back can only ever be one of these.
export function imageType(b) {
  const at = (i, ...xs) => xs.every((x, j) => b[i + j] === x);
  if (b.length > 12 && at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp';
  if (b.length > 8 && at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (b.length > 3 && at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  return null;
}

// PUT /v1/benches/:b/thumb  with the image itself as the body
export async function putThumb(req, env, user, benchId) {
  const a = await benchAccess(env, user, benchId);
  canWrite(a);
  if (Number(req.headers.get('Content-Length') || 0) > MAX_THUMB) throw new ApiError(413, 'too_large', 'A thumbnail can be at most 128 KB.');
  const body = new Uint8Array(await req.arrayBuffer());
  if (body.length > MAX_THUMB) throw new ApiError(413, 'too_large', 'A thumbnail can be at most 128 KB.');
  const type = imageType(body);
  if (!type) throw new ApiError(415, 'bad_image', 'A thumbnail must be a WebP, PNG or JPEG image.');
  const b = a.bench;
  const key = `w/${b.workspace_id}/b/${b.id}/t/${newId()}`;
  await env.BENCHES.put(key, body, { httpMetadata: { contentType: type } });
  // Only replaces the one this request saw: of two at once, the loser's image is dropped.
  const r = await env.DB.prepare('UPDATE benches SET thumb_key = ? WHERE id = ? AND thumb_key IS ?').bind(key, b.id, b.thumb_key).run();
  if (!r.meta.changes) {
    await env.BENCHES.delete(key);
    throw new ApiError(409, 'conflict', 'Another thumbnail was saved at the same time.');
  }
  if (b.thumb_key) await env.BENCHES.delete(b.thumb_key);
  return { thumb: thumbPath(b.id, key) };
}

// GET /v1/benches/:b/thumb
export async function getThumb(env, user, benchId) {
  const { bench } = await benchAccess(env, user, benchId, { bin: true });
  const obj = bench.thumb_key && (await env.BENCHES.get(bench.thumb_key));
  if (!obj) throw new ApiError(404, 'not_found', 'This bench has no thumbnail yet.');
  return new Response(obj.body, {
    headers: {
      'Content-Type': obj.httpMetadata.contentType,
      'Content-Length': String(obj.size),
      // its URL names this image alone, and only this person may see it
      'Cache-Control': 'private, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-site',
    },
  });
}

// ---------- folders ----------

export async function folders(env, user, wsId) {
  const a = await workspaceAccess(env, user, wsId);
  const { results } = await env.DB.prepare(
    'SELECT id, parent_id, name, created_at FROM folders WHERE workspace_id = ? ORDER BY name COLLATE NOCASE',
  )
    .bind(a.ws)
    .all();
  return { folders: results };
}

export async function createFolder(req, env, user, wsId) {
  const a = await workspaceAccess(env, user, wsId);
  canWrite(a);
  const body = await readJson(req);
  const parent = await folderIn(env, a.ws, body.parent_id);
  const f = { id: newId(), parent_id: parent, name: cleanName(body.name), created_at: now() };
  await env.DB.prepare('INSERT INTO folders (id, workspace_id, parent_id, name, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(f.id, a.ws, f.parent_id, f.name, f.created_at)
    .run();
  return f;
}

export async function patchFolder(req, env, user, wsId, folderId) {
  const a = await workspaceAccess(env, user, wsId);
  canWrite(a);
  const id = await folderIn(env, a.ws, folderId);
  if (!id) throw new ApiError(404, 'not_found', 'No such folder.');
  const body = await readJson(req);
  if (body.name !== undefined) {
    await env.DB.prepare('UPDATE folders SET name = ? WHERE id = ?').bind(cleanName(body.name), id).run();
  }
  if (body.parent_id !== undefined) {
    const parent = await folderIn(env, a.ws, body.parent_id);
    // A folder cannot go inside itself or one of its own subfolders.
    for (let p = parent; p; ) {
      if (p === id) throw new ApiError(400, 'bad_folder', 'A folder cannot go inside itself.');
      p = (await env.DB.prepare('SELECT parent_id FROM folders WHERE id = ?').bind(p).first()).parent_id;
    }
    await env.DB.prepare('UPDATE folders SET parent_id = ? WHERE id = ?').bind(parent, id).run();
  }
  return env.DB.prepare('SELECT id, parent_id, name, created_at FROM folders WHERE id = ?').bind(id).first();
}

// Only an empty folder goes (no benches, deleted ones included, no subfolders).
export async function deleteFolder(env, user, wsId, folderId) {
  const a = await workspaceAccess(env, user, wsId);
  canWrite(a, { plan: false });
  const id = await folderIn(env, a.ws, folderId);
  if (!id) throw new ApiError(404, 'not_found', 'No such folder.');
  const r = await env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM benches WHERE folder_id = ?1 AND deleted_at IS NULL)
          + (SELECT COUNT(*) FROM folders WHERE parent_id = ?1) AS n,
            (SELECT name FROM folders WHERE id = ?1) AS name`,
  )
    .bind(id)
    .first();
  if (r.n) throw new ApiError(409, 'not_empty', 'Empty the folder first.');
  await env.DB.batch([
    env.DB.prepare('UPDATE benches SET folder_id = NULL WHERE folder_id = ?').bind(id),
    env.DB.prepare('DELETE FROM folders WHERE id = ?').bind(id),
  ]);
  await audit(env, a.ws, user.id, 'folder.delete', r.name);
}

// ---------- the bin, emptied daily ----------

// What goes with a bench: its picture, a large head, a file's bytes, every version, then its row (the versions' rows go
// with it). PURGING marks one on its way out: an undelete can no longer reach it, so nothing comes back without its
// history, and what an interrupted request leaves is past its 30 days, for the daily job.
const PURGING = 1;
const PURGE_AT_ONCE = 50;   // (D1 binds at most 100 values in a statement)

async function purge(env, rows) {
  if (!rows.length) return;
  const ids = rows.map((r) => r.id), marks = ids.map(() => '?').join(', ');
  const keys = rows.flatMap((r) => [r.thumb_key, r.head_key, r.file_key]).filter(Boolean);
  const { results: vs } = await env.DB.prepare(`SELECT r2_key FROM bench_versions WHERE bench_id IN (${marks})`).bind(...ids).all();
  keys.push(...vs.map((v) => v.r2_key));
  for (let i = 0; i < keys.length; i += 1000) await env.BENCHES.delete(keys.slice(i, i + 1000));
  await env.DB.prepare(`DELETE FROM benches WHERE id IN (${marks})`).bind(...ids).run();
}

export async function purgeBin(env, t = now()) {
  const { results } = await env.DB.prepare('SELECT id, thumb_key, file_key, head_key FROM benches WHERE deleted_at IS NOT NULL AND deleted_at < ?')
    .bind(t - BIN_MS)
    .all();
  for (let i = 0; i < results.length; i += PURGE_AT_ONCE) await purge(env, results.slice(i, i + PURGE_AT_ONCE));
  return results.length;
}

// Deleting for good is for the owner and, in a team, its admins too, as taking a bench out of the team is; with or without a plan.
async function binOf(env, user, wsId) {
  const a = await workspaceAccess(env, user, wsId);
  canWrite(a, { plan: false });
  if (!MOVERS.has(a.role)) throw new ApiError(403, 'forbidden', 'Only the team’s owner and admins can delete for good.');
  return a.ws;
}
const TAKEN = 'RETURNING id, name, thumb_key, file_key, head_key';

// DELETE /v1/workspaces/:w/bin/:b: one thing in the bin, for good.
export async function purgeOne(env, user, wsId, benchId) {
  const ws = await binOf(env, user, wsId);
  const row = await env.DB.prepare(`UPDATE benches SET deleted_at = ${PURGING} WHERE id = ? AND workspace_id = ? AND deleted_at > ${PURGING} ${TAKEN}`).bind(benchId, ws).first();
  if (!row) throw new ApiError(404, 'not_found', 'That is not in the bin.');
  await purge(env, [row]);
  await audit(env, ws, user.id, 'bench.purge', row.name);   // (its name: nothing is left to look it up by)
}

// DELETE /v1/workspaces/:w/bin?before=<time>: everything in the bin deleted no later than that (what the person was
// shown, and not what someone else binned since). So many at a time: `left` says how many are still to go.
export async function emptyBin(req, env, user, wsId) {
  const ws = await binOf(env, user, wsId);
  const before = Number(new URL(req.url).searchParams.get('before')) || now();
  const { results } = await env.DB.prepare(
    `UPDATE benches SET deleted_at = ${PURGING} WHERE id IN
       (SELECT id FROM benches WHERE workspace_id = ? AND deleted_at > ${PURGING} AND deleted_at <= ? ORDER BY deleted_at LIMIT ${PURGE_AT_ONCE}) ${TAKEN}`,
  ).bind(ws, before).all();
  await purge(env, results);
  if (results.length) await audit(env, ws, user.id, 'bin.empty', String(results.length));
  const { n } = await env.DB.prepare(`SELECT COUNT(*) AS n FROM benches WHERE workspace_id = ? AND deleted_at > ${PURGING} AND deleted_at <= ?`).bind(ws, before).first();
  return { deleted: results.length, left: n };
}
