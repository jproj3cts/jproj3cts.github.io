// Lab links: a guided lab of JEKray's as a link a class can open (see migration 0028).
//
// Only a teacher's account makes one, and which accounts are teachers' is the owner's say (/ops/teachers, scripts/
// teachers.mjs). Opening one needs nothing, not even signing in, and nothing about who opened it is kept but a count.
// The lab is kept as JEKray wrote it, its PDF manual in it, and nothing here runs or trusts it: the app reads it through
// the same cleaning as any lesson. A lab saved but not shared is a closed one: only its maker opens it. A teacher can
// replace a lab (the link stays the same), share it, stop sharing it, or delete it. When someone stops being a teacher, the labs they have shared go on opening, so that a class is
// not cut off; they can still close or delete them, but not make or replace any. Labs go with their maker's account.

import { cleanName, readJson } from './benches.js';
import { requireOps } from './institutions.js';
import { newLinkId } from './links.js';
import { ApiError, newId, now } from './util.js';

export const LAB_BODY = 12 * 1024 * 1024;   // a lab with an 8 MB manual in base64, and its bench and slides
export const MAX_LABS = 100;                // labs one teacher may keep
const ID = /^[A-Z2-7]{10}$/;
const idOf = (v) => {
  const id = String(v || '').toUpperCase();
  if (!ID.test(id)) throw new ApiError(404, 'not_found', 'No such lab.');
  return id;
};
const meta = (r) => ({ id: r.id, name: r.name, size_bytes: r.size_bytes, version: r.version, created_at: r.created_at, updated_at: r.updated_at, closed_at: r.closed_at, opens: r.opens, opened_at: r.opened_at });

export async function isTeacher(env, user, t = now()) {
  return !!(await env.DB.prepare('SELECT 1 FROM teachers WHERE user_id = ? AND (until IS NULL OR until > ?)').bind(user.id, t).first());
}
async function mustTeach(env, user) {
  if (!(await isTeacher(env, user))) throw new ApiError(403, 'not_a_teacher', 'Sharing a lab needs a teacher account. Email support@jeksys.net to ask for one.');
}
async function mine(env, user, rawId) {
  const r = await env.DB.prepare('SELECT * FROM labs WHERE id = ? AND user_id = ?').bind(idOf(rawId), user.id).first();
  if (!r) throw new ApiError(404, 'not_found', 'No such lab.');
  return r;
}
// the lab as JEKray wrote it: JSON, and a lab's
async function readLab(req) {
  const text = await req.text();
  let lab;
  try { lab = JSON.parse(text); } catch { lab = null; }
  if (!lab || typeof lab !== 'object' || lab.format !== 'jeklab' || !Array.isArray(lab.pages) || !lab.bench) throw new ApiError(400, 'bad_lab', 'That is not a guided lab from JEKray.');
  return { text, name: cleanName(lab.title, 'Untitled lab') };
}
const put = async (env, user, id, text) => {
  const key = `lab/${user.id}/${id}/${newId()}`;
  await env.BENCHES.put(key, text, { httpMetadata: { contentType: 'application/json' } });
  return key;
};
const sizeOf = (text) => new TextEncoder().encode(text).length;

// POST /v1/labs, the lab itself as the body: a new link; ?shared=0 keeps it closed until its teacher shares it
export async function create(req, env, user) {
  await mustTeach(env, user);
  const n = (await env.DB.prepare('SELECT COUNT(*) AS n FROM labs WHERE user_id = ?').bind(user.id).first()).n;
  if (n >= MAX_LABS) throw new ApiError(409, 'too_many', `You can keep ${MAX_LABS} labs; delete some old ones first.`);
  const { text, name } = await readLab(req);
  let id;
  for (let i = 0; i < 5 && !id; i++) {
    const c = newLinkId();
    if (!(await env.DB.prepare('SELECT 1 FROM labs WHERE id = ?').bind(c).first())) id = c;
  }
  if (!id) throw new ApiError(500, 'internal', 'Something went wrong on our side.');
  const key = await put(env, user, id, text), t = now();
  await env.DB.prepare('INSERT INTO labs (id, user_id, name, r2_key, size_bytes, created_at, updated_at, closed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(id, user.id, name, key, sizeOf(text), t, t, new URL(req.url).searchParams.get('shared') === '0' ? t : null).run();
  return meta(await mine(env, user, id));
}

// PUT /v1/labs/:id, the lab itself as the body: what the link opens from now on. ?from= the version it was made
// from: refused when the lab has changed since
export async function replace(req, env, user, rawId) {
  await mustTeach(env, user);
  const r = await mine(env, user, rawId), from = new URL(req.url).searchParams.get('from');
  if (from && +from !== r.version) throw new ApiError(409, 'changed', 'This lab was changed somewhere else since you opened it.');
  const { text, name } = await readLab(req), key = await put(env, user, r.id, text);
  await env.DB.prepare('UPDATE labs SET name = ?, r2_key = ?, size_bytes = ?, version = version + 1, updated_at = ? WHERE id = ?').bind(name, key, sizeOf(text), now(), r.id).run();
  await env.BENCHES.delete(r.r2_key);
  return meta(await mine(env, user, r.id));
}

// PATCH /v1/labs/:id { closed: true | false }
export async function patch(req, env, user, rawId) {
  const r = await mine(env, user, rawId), body = await readJson(req);
  if (typeof body.closed !== 'boolean') throw new ApiError(400, 'bad_request', 'Say whether the lab is closed.');
  await env.DB.prepare('UPDATE labs SET closed_at = ? WHERE id = ?').bind(body.closed ? r.closed_at || now() : null, r.id).run();
  return meta(await mine(env, user, r.id));
}

// GET /v1/labs/:id: the lab, for anyone with the link while it is shared, and for its maker always
export async function open(env, rawId, user) {
  const r = await env.DB.prepare('SELECT * FROM labs WHERE id = ?').bind(idOf(rawId)).first();
  if (!r) throw new ApiError(404, 'not_found', 'No such lab: check the link, or ask whoever sent it. It may have been deleted.');
  const own = !!user && user.id === r.user_id;
  if (r.closed_at && !own) throw new ApiError(410, 'closed', 'This lab is not shared just now. Ask your teacher to share it again.');
  const obj = await env.BENCHES.get(r.r2_key);
  if (!obj) throw new ApiError(404, 'not_found', 'No such lab: check the link, or ask whoever sent it. It may have been deleted.');
  const text = await obj.text();
  if (!own) await env.DB.prepare('UPDATE labs SET opens = opens + 1, opened_at = ? WHERE id = ?').bind(now(), r.id).run();
  // (the lab was read as JSON when it was kept, so it stands in the answer as it is)
  return new Response(`{"id":${JSON.stringify(r.id)},"version":${r.version},"lab":${text}}`, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}

// GET /v1/me/labs: the person's own, newest first, and whether they may make more
export async function list(env, user) {
  const { results } = await env.DB.prepare('SELECT * FROM labs WHERE user_id = ? ORDER BY created_at DESC').bind(user.id).all();
  return { teacher: await isTeacher(env, user), labs: results.map(meta) };
}

// DELETE /v1/labs/:id: only its maker
export async function remove(env, user, rawId) {
  const r = await mine(env, user, rawId);
  await env.DB.prepare('DELETE FROM labs WHERE id = ?').bind(r.id).run();
  await env.BENCHES.delete(r.r2_key);
}

// all of a person's labs, with their account (src/account.js)
export async function removeAll(env, userId) {
  const { results } = await env.DB.prepare('SELECT r2_key FROM labs WHERE user_id = ?').bind(userId).all();
  for (let i = 0; i < results.length; i += 1000) await env.BENCHES.delete(results.slice(i, i + 1000).map((r) => r.r2_key));
  await env.DB.prepare('DELETE FROM labs WHERE user_id = ?').bind(userId).run();
  await env.DB.prepare('DELETE FROM teachers WHERE user_id = ?').bind(userId).run();
}

// GET /ops/teachers: who they are, and how many labs each shares
export async function opsList(req, env) {
  requireOps(req, env);
  const { results } = await env.DB.prepare(`SELECT u.id, u.name, u.email, t.since, t.until, t.note, COUNT(l.id) AS labs, COALESCE(SUM(l.opens), 0) AS opens
    FROM teachers t JOIN users u ON u.id = t.user_id LEFT JOIN labs l ON l.user_id = t.user_id GROUP BY t.user_id ORDER BY t.since DESC`).all();
  return { teachers: results };
}

// POST /ops/teachers { email, do: 'add' | 'remove', until?, note? }: the account must exist, with that address
export async function opsDo(req, env) {
  requireOps(req, env);
  const body = await readJson(req), email = String(body.email || '').trim().toLowerCase();
  const { results } = await env.DB.prepare('SELECT id, name, email FROM users WHERE lower(email) = ? AND deleted_at IS NULL').bind(email).all();
  if (!email || !results.length) throw new ApiError(404, 'no_account', 'No account has that email address: they sign in to JEKray once first.');
  if (results.length > 1) throw new ApiError(409, 'many_accounts', 'More than one account has that email address.');
  const u = results[0];
  if (body.do === 'remove') await env.DB.prepare('DELETE FROM teachers WHERE user_id = ?').bind(u.id).run();
  else if (body.do === 'add') {
    const until = body.until === undefined || body.until === null ? null : body.until;
    if (until !== null && !(Number.isInteger(until) && until > now())) throw new ApiError(400, 'bad_until', 'The last day must be a day to come.');
    await env.DB.prepare('INSERT INTO teachers (user_id, since, until, note) VALUES (?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET until = excluded.until, note = COALESCE(excluded.note, note)')
      .bind(u.id, now(), until, body.note ? String(body.note).slice(0, 200) : null).run();
  } else throw new ApiError(400, 'bad_request', 'add or remove.');
  return { id: u.id, name: u.name, email: u.email, teacher: await isTeacher(env, u) };
}
