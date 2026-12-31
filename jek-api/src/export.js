// GET /v1/me/export: everything we hold about the person, as a zip — their
// account as JSON, the current version of every bench in every workspace
// they belong to, in its folders, their saved parts, and the benches in their
// share links (with a list of the links), and the part packs they signed.
// Works with or without a plan.

import { me } from './users.js';
import { headOf, TOOLS } from './benches.js';
import { zip } from './zip.js';

// A file or folder name that every unzip tool keeps inside the folder it
// unzips into: no slashes or reserved characters, and no leading dots (so
// never '.' or '..').
const safe = (s) =>
  String(s || 'Untitled').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').trim().slice(0, 80) || 'Untitled';

// a share link's bench as JSON text: its text is a letter (z, i, f: deflated JSON of JEKray, JEKion, the Coating designer (once JEKfilm); j, k, g:
// plain) then base64url; and the file it is kept as
export const LINK_EXT = { z: 'jekray', j: 'jekray', i: 'jekion', k: 'jekion', f: 'coat', g: 'coat', c: 'jekcad', d: 'jekcad' };
async function linkBench(t) {
  try {
    const b = atob(t.slice(1).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((t.length - 1 + 3) % 4));
    let bytes = Uint8Array.from(b, (c) => c.charCodeAt(0));
    if ('zifc'.includes(t[0])) bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    const json = new TextDecoder().decode(bytes);
    JSON.parse(json);
    return json;
  } catch {
    return null;
  }
}

export async function exportAll(env, user) {
  const account = await me(env, user);
  const files = [];
  for (const w of account.workspaces) {
    const top = w.kind === 'personal' ? 'My files' : safe(w.name);
    const { results: folders } = await env.DB.prepare('SELECT id, parent_id, name FROM folders WHERE workspace_id = ?')
      .bind(w.id)
      .all();
    const byId = new Map(folders.map((f) => [f.id, f]));
    const path = (id) => {
      const parts = [];
      for (let f = byId.get(id), n = 0; f && n < 50; f = byId.get(f.parent_id), n++) parts.unshift(safe(f.name));
      return parts.join('/');
    };
    const { results: benches } = await env.DB.prepare(
      'SELECT folder_id, name, head_json, head_key, tool, file_key FROM benches WHERE workspace_id = ? AND deleted_at IS NULL ORDER BY name',
    )
      .bind(w.id)
      .all();
    const taken = new Set();
    for (const b of benches) {
      const dir = [top, path(b.folder_id)].filter(Boolean).join('/');
      // a file (src/files.js) as it was uploaded, under its own name; a project as its app's file
      const file = b.tool === 'file', dot = b.name.lastIndexOf('.');
      const ext = file ? b.name.slice(dot + 1) : (TOOLS[b.tool] || TOOLS.jekray).ext, stem = file ? b.name.slice(0, dot) : b.name;
      let name = `${dir}/${safe(stem)}.${ext}`;
      for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${dir}/${safe(stem)} (${i}).${ext}`;
      taken.add(name.toLowerCase());
      if (!file) files.push({ name, data: await headOf(env, b) });
      else {
        const obj = b.file_key && (await env.BENCHES.get(b.file_key));
        if (obj) files.push({ name, data: new Uint8Array(await obj.arrayBuffer()) });
      }
    }
  }
  // share links: each link's bench as its app's file, and the links themselves listed
  const { results: links } = await env.DB.prepare('SELECT id, name, r2_key, created_at, opens, opened_at FROM share_links WHERE user_id = ? ORDER BY created_at')
    .bind(user.id)
    .all();
  const site = String(env.APP_ORIGINS || 'https://jeksys.net').split(',')[0].trim();
  for (const l of links) {
    const obj = await env.BENCHES.get(l.r2_key);
    const raw = obj && (await obj.text()), text = raw && (await linkBench(raw));
    if (text) files.push({ name: `Share links/${safe(l.name)} (${l.id}).${LINK_EXT[raw[0]] || 'jekray'}`, data: text });
  }
  if (links.length) {
    files.push({ name: 'Share links/links.json', data: JSON.stringify(links.map((l) => ({ url: `${site}/s/${l.id}`, name: l.name, created_at: l.created_at, opens: l.opens, opened_at: l.opened_at })), null, 2) });
  }
  // the labs they share by link, each as its .jeklab file, and the links listed
  const { results: labs } = await env.DB.prepare('SELECT id, name, r2_key, created_at, updated_at, closed_at, opens FROM labs WHERE user_id = ? ORDER BY created_at').bind(user.id).all();
  for (const l of labs) {
    const obj = await env.BENCHES.get(l.r2_key);
    if (obj) files.push({ name: `Labs/${safe(l.name)} (${l.id}).jeklab`, data: await obj.text() });
  }
  if (labs.length) files.push({ name: 'Labs/labs.json', data: JSON.stringify(labs.map((l) => ({ url: `${site}/l/${l.id}`, name: l.name, created_at: l.created_at, updated_at: l.updated_at, closed_at: l.closed_at, opens: l.opens })), null, 2) });
  const { results: sessions } = await env.DB.prepare(
    'SELECT created_at, expires_at, user_agent FROM sessions WHERE user_id = ?',
  )
    .bind(user.id)
    .all();
  // part packs signed with the account (only their record is kept: id, hash, version, when)
  const { results: packs } = await env.DB.prepare(
    "SELECT id, pack_version, kind, hash, signer_name, signed_at, revoked_at, reason FROM pack_sigs WHERE (signer_kind = 'person' AND signer_id = ?) OR asked_by = ? ORDER BY signed_at",
  ).bind(user.id, user.id).all();
  if (packs.length) files.push({ name: 'Part packs signed.json', data: JSON.stringify(packs, null, 2) });
  files.unshift({ name: 'account.json', data: JSON.stringify({ ...account, sessions, exported_at: new Date().toISOString() }, null, 2) });
  return zip(files);
}
