/* The made-up people api.mjs leaves (people.json). Each is met once: a visit starts with files as they were made. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
export function claim(dir, kind) {
  if (!dir) throw new Error('this task is signed in: --api <the folder api.mjs runs from>');
  mkdirSync(join(dir, 'used'), { recursive: true });
  for (const p of JSON.parse(readFileSync(join(dir, 'people.json'), 'utf8'))) if (p.kind === kind) { try { writeFileSync(join(dir, 'used', p.email), '', { flag: 'wx' }); return p; } catch { /* met */ } }
  throw new Error('nobody left of kind ' + kind + ': start api.mjs again');
}
/* everything a person can reach in the cloud, asked of the API itself (not through the door): workspace, folder, name, version */
export async function cloudOf(token) {
  const get = p => fetch('http://127.0.0.1:8788' + p, { headers: { Cookie: 'jek_session=' + token, Origin: 'http://localhost:8771' } }).then(r => r.json());
  const me = await get('/v1/me'), out = {};
  for (const w of me.workspaces || []) {
    const { folders } = await get(`/v1/workspaces/${w.id}/folders`), by = new Map(folders.map(f => [f.id, f])), path = id => { const f = by.get(id); return f ? (f.parent_id ? path(f.parent_id) + ' › ' : '') + f.name : 'top'; };
    for (const f of folders) out['folder ' + f.id] = { folder: path(f.id), ws: w.name };
    for (const bin of ['', '?bin=1']) for (const b of (await get(`/v1/workspaces/${w.id}/benches${bin}`)).benches) out[b.id] = { name: b.name, tool: b.tool, in: bin ? 'the bin' : path(b.folder_id), ws: w.kind === 'personal' ? 'own' : w.name, version: b.version, size: b.size_bytes, forked: b.forked_from ? b.forked_from.name : undefined };
  }
  out.links = ((await get('/v1/me/links')).links || []).length;
  return out;
}
export function cloudDiff(a, b) {
  const say = o => (o === undefined ? 'nothing' : typeof o !== 'object' ? String(o) : o.folder ? `folder ${o.ws}: ${o.folder}` : `“${o.name}” (${o.tool}, ${o.ws}, in ${o.in}, version ${o.version}, ${o.size} B${o.forked ? ', forked from ' + o.forked : ''})`);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(k => `- ${say(a[k])} → ${say(b[k])}`);
}
