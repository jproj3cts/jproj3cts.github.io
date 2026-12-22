// Files in the cloud folders (see migration 0023): what an app reads in, kept beside the projects.
//
// A file is a row of benches with tool 'file', so the folders, renaming, moving, the bin and teams treat it as
// they treat a project (src/benches.js). Its bytes are one object in R2 (file_key), the latest upload only: an
// upload over it replaces the bytes and counts one more version (head_version). A project that took a file in
// keeps its own copy and the version it took, so the app can say when the file has changed since.
//
// Only the kinds the apps read are kept, each checked by its first bytes as well as its name. Keeping and
// replacing a file needs what saving a project needs (a plan and a writer's role); reading one needs only to be a
// member of its workspace, so files stay readable after a plan ends, as projects do.

import { benchAccess, canWrite, checkQuota, cleanName, folderIn, metaOf, workspaceAccess } from './benches.js';
import { ApiError, newId, now } from './util.js';

export const MAX_FILE = 50 * 1024 * 1024;
const MB = MAX_FILE / 1024 / 1024;

// what each kind is, and the extensions that are the same kind (a .stp is a .step)
export const FILE_KINDS = {
  stl: { type: 'model/stl', what: 'an STL mesh' },
  step: { type: 'model/step', what: 'a STEP model', also: ['stp'] },
  zmx: { type: 'text/plain', what: 'a Zemax lens file' },
  zar: { type: 'application/octet-stream', what: 'a Zemax archive' },
  dxf: { type: 'image/vnd.dxf', what: 'a DXF drawing' },
  png: { type: 'image/png', what: 'a PNG picture' },
  jpg: { type: 'image/jpeg', what: 'a JPEG picture', also: ['jpeg'] },
  webp: { type: 'image/webp', what: 'a WebP picture' },
};
const EXT_KIND = new Map();
for (const [k, v] of Object.entries(FILE_KINDS)) for (const e of [k, ...(v.also || [])]) EXT_KIND.set(e, k);
export const kindOfName = (name) => {
  const m = /\.([A-Za-z0-9]+)$/.exec(name || '');
  return m ? EXT_KIND.get(m[1].toLowerCase()) || null : null;
};

const u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
const ascii = (b, n) => String.fromCharCode(...b.subarray(0, Math.min(n, b.length)));
// text with no NUL bytes in its first 4 KB, or UTF-16 (a byte-order mark, or every other byte zero)
const texty = (b) => (b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff) || (b.length > 8 && b[1] === 0 && b[3] === 0) || !b.subarray(0, 4096).includes(0);

// does the content look like the kind its name says?
export function looksLike(kind, b) {
  if (!b.length) return false;
  switch (kind) {
    case 'stl': return (b.length >= 84 && b.length === 84 + 50 * u32(b, 80)) || /^\s*solid\b/i.test(ascii(b, 80));
    case 'step': return /^\s*ISO-10303-21\s*;/.test(ascii(b, 64).replace(/^﻿|^\xEF\xBB\xBF/, ''));
    case 'zmx': return texty(b);
    case 'zar': return b.length > 48 && [1002, 1003, 1004].includes(u32(b, 0));
    case 'dxf': return texty(b) && /\bSECTION\b/.test(ascii(b, 4096));
    case 'png': return b.length > 8 && b[0] === 0x89 && ascii(b.subarray(1), 3) === 'PNG';
    case 'jpg': return b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case 'webp': return b.length > 12 && ascii(b, 4) === 'RIFF' && ascii(b.subarray(8), 4) === 'WEBP';
    default: return false;
  }
}

const fileKey = (ws, id) => `w/${ws}/f/${id}/${newId()}`;
const describe = (kind, size) => JSON.stringify({ format: 'jekfile', version: 1, kind, size });

// the upload: its bytes, at most 50 MB, of a kind its name gives and its content bears out
async function readFile(req, name) {
  if (Number(req.headers.get('Content-Length') || 0) > MAX_FILE) throw new ApiError(413, 'too_large', `A file can be at most ${MB} MB.`);
  const kind = kindOfName(name);
  if (!kind) throw new ApiError(415, 'bad_file', 'Only files the apps read in can be kept: .stl, .step, .stp, .zmx, .zar, .dxf, .png, .jpg and .webp.');
  const body = new Uint8Array(await req.arrayBuffer());
  if (body.length > MAX_FILE) throw new ApiError(413, 'too_large', `A file can be at most ${MB} MB.`);
  if (!looksLike(kind, body)) throw new ApiError(415, 'bad_file', `That is not ${FILE_KINDS[kind].what}, as its name says.`);
  return { kind, body };
}

// POST /v1/workspaces/:w/files?name=&folder=  with the file itself as the body
export async function upload(req, env, user, wsId) {
  const a = await workspaceAccess(env, user, wsId);
  canWrite(a);
  const url = new URL(req.url);
  const name = cleanName(url.searchParams.get('name'));
  const folder = await folderIn(env, a.ws, url.searchParams.get('folder'));
  const { kind, body } = await readFile(req, name);
  await checkQuota(env, a.ws, a.kind, body.length);
  const id = newId(), key = fileKey(a.ws, id), t = now();
  await env.BENCHES.put(key, body, { httpMetadata: { contentType: FILE_KINDS[kind].type } });
  await env.DB.prepare(
    `INSERT INTO benches (id, workspace_id, folder_id, name, head_json, head_version, size_bytes,
                          created_at, created_by, updated_at, updated_by, tool, file_key)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, 'file', ?)`,
  )
    .bind(id, a.ws, folder, name, describe(kind, body.length), body.length, t, user.id, t, user.id, key)
    .run();
  return fileMeta(env, user, id);
}

// PUT /v1/files/:b  [If-Match: <version>]  with the new bytes as the body: the same kind of file, uploaded again
export async function replace(req, env, user, id) {
  const a = await benchAccess(env, user, id);
  if (a.bench.tool !== 'file') throw new ApiError(400, 'not_a_file', 'That is a project, not a file.');
  canWrite(a);
  const match = Number((req.headers.get('If-Match') || '').replace(/[W/"]/g, ''));
  if (match && match !== a.bench.head_version) {
    throw new ApiError(409, 'conflict', 'This file was uploaded again since you last looked.', { version: a.bench.head_version });
  }
  const was = kindOfName(a.bench.name);
  const { kind, body } = await readFile(req, a.bench.name);
  if (kind !== was) throw new ApiError(415, 'bad_file', `This is ${FILE_KINDS[was].what}: upload the same kind of file over it.`);
  const old = await env.DB.prepare('SELECT file_key FROM benches WHERE id = ?').bind(id).first();
  await checkQuota(env, a.bench.workspace_id, a.kind, Math.max(0, body.length - a.bench.size_bytes));
  const key = fileKey(a.bench.workspace_id, id), t = now();
  await env.BENCHES.put(key, body, { httpMetadata: { contentType: FILE_KINDS[kind].type } });
  // only over the version this upload saw: of two at once, the second is told and its bytes dropped
  const r = await env.DB.prepare(
    `UPDATE benches SET file_key = ?, head_json = ?, size_bytes = ?, head_version = head_version + 1, updated_at = ?, updated_by = ?
      WHERE id = ? AND head_version = ?`,
  )
    .bind(key, describe(kind, body.length), body.length, t, user.id, id, a.bench.head_version)
    .run();
  if (!r.meta.changes) {
    await env.BENCHES.delete(key);
    throw new ApiError(409, 'conflict', 'This file was uploaded again at the same time.');
  }
  if (old && old.file_key) await env.BENCHES.delete(old.file_key);
  return fileMeta(env, user, id);
}

// GET /v1/files/:b — the bytes, the version in the ETag
export async function download(env, user, id) {
  const { bench } = await benchAccess(env, user, id, { bin: true });
  if (bench.tool !== 'file') throw new ApiError(400, 'not_a_file', 'That is a project, not a file: open it in its app.');
  const row = await env.DB.prepare('SELECT file_key FROM benches WHERE id = ?').bind(id).first();
  const obj = row && row.file_key && (await env.BENCHES.get(row.file_key));
  if (!obj) throw new ApiError(404, 'not_found', 'This file’s contents could not be found.');
  return new Response(obj.body, {
    headers: {
      'Content-Type': obj.httpMetadata.contentType || 'application/octet-stream',
      'Content-Length': String(obj.size),
      ETag: `"${bench.head_version}"`,
      'Cache-Control': 'private, no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-site',
    },
  });
}

const fileMeta = (env, user, id) => metaOf(env, user, id);

// every file object a workspace's rows name, for deleting the workspace (or a person's own)
export async function fileKeys(env, ws) {
  // a file's bytes, and a large project's head (src/benches.js, stowHead)
  const { results } = await env.DB.prepare(
    'SELECT file_key, head_key FROM benches WHERE workspace_id = ? AND (file_key IS NOT NULL OR head_key IS NOT NULL)',
  ).bind(ws).all();
  return results.flatMap((r) => [r.file_key, r.head_key].filter(Boolean));
}
export async function deleteKeys(env, keys) {
  for (let i = 0; i < keys.length; i += 1000) await env.BENCHES.delete(keys.slice(i, i + 1000));
}
