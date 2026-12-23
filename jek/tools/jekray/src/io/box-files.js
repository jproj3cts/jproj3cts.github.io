import { BEAM_Z, cloud } from '../core/constants.js';
import { hooks } from '../core/hooks.js';
import { installHooks } from '../../../shared/core/app-hooks.js';
import { bxFile, bxFileOk, bxMembers, bxOwner } from '../core/boxes.js';
import { matesCopied, normMates } from '../core/mates.js';
import { deg } from '../core/maths.js';
import { dropParts, nextName, project, uid } from '../state/project.js';
import { NET_3D, normElement } from '../state/elements.js';
import { changed, clipOf, fitView, pasteClip, toast } from '../ui/actions.js';
import { stopSweepsFor } from '../ui/optimise.js';
import { checkpoint } from '../ui/tabs.js';
import { boxCan } from '../ui/boxes.js';
import { restParts } from '../ui/sweeps.js';
import { selection, setSelection } from '../ui/render.js';
import { startNewBench } from '../ui/tours.js';
import { account, accountLoaded, api } from '../../../shared/io/account.js';
import { filmFolder } from './film-coats.js';
import { pickCloudFile } from '../../../shared/io/my-files.js';

/* ==========================================================================
   Boxes kept in the cloud folders
   A box saved by itself is a .jekbox (core/boxes.js bxFile), kept in the folders as a project of its own kind (the
   API's tool 'jekbox'), so the same box can go on many benches. A bench that takes one in keeps a copy of its parts,
   as a face keeps a copy of its coating, and where they came from (the box's src: the saved Box, the version, which
   saved part each member is). When the saved Box has been saved again since, the box's panel offers the newer version:
   never taken unasked, so a saved bench does not change by itself. Updated, each part that is still in the Box keeps
   its id, so its fibres and wires to the rest of the bench stay plugged in.
   ========================================================================== */
const boxSeen = new Map();                                   // a saved Box's newest version, as last asked: id → version
const boxTold = new Set();                                   // 'id@version' already said this visit
const JSON_HEAD = { 'Content-Type': 'application/json' };
const boxFetch = async id => {
  const m = await api('/v1/benches/' + id), d = JSON.parse(m.content);
  if (!bxFileOk(d)) throw new Error('“' + m.name + '” is not a Box');
  boxSeen.set(m.id, m.version);
  return { meta: m, file: d };
};
/* the newer version of a box's saved Box, if there is one (asked once a visit for each; the panel redrawn when it is
   known) */
export function boxNewer(b) {
  if (!b.src || !account) return null;
  if (!boxSeen.has(b.src.id)) {
    boxSeen.set(b.src.id, 0);
    api('/v1/benches/' + b.src.id).then(m => { boxSeen.set(m.id, m.version); if (m.version > b.src.v) boxTell(); hooks.renderPanel(); }, () => { /* gone, or not ours: the copy stays */ });
  }
  return boxSeen.get(b.src.id) > b.src.v ? boxSeen.get(b.src.id) : null;
}
/* said once for each newer version: the box's panel has the offer */
function boxTell() {
  const stale = (project.boxes || []).filter(b => b.src && boxSeen.get(b.src.id) > b.src.v && !boxTold.has(b.src.id + '@' + boxSeen.get(b.src.id)));
  for (const b of stale) boxTold.add(b.src.id + '@' + boxSeen.get(b.src.id));
  if (stale.length) toast('“' + stale[0].name + '”' + (stale.length > 1 ? ' and ' + (stale.length - 1) + ' more' : '') + ' has a newer version in your folders: the box’s panel offers it');
}
/* a box saved to the folders: again over the Box it came from, or (anew, or its first time) as a new Box beside the
   bench's own project, at the top of My benches for a bench not in the cloud */
export async function boxSave(b, anew) {
  if (!boxCan()) return;
  if (!account) { toast('Sign in to keep a Box in your cloud folders', true); return; }
  const members = bxMembers(project, b).filter(e => project.elements.includes(e));
  const content = JSON.stringify(bxFile(clipOf(restParts(members)), b));
  try {
    let m;
    if (b.src && !anew) m = await api('/v1/benches/' + b.src.id, { method: 'PUT', headers: { ...JSON_HEAD, 'If-Match': '"' + b.src.v + '"' }, body: JSON.stringify({ content, name: b.name, checkpoint: true }) });
    else {
      const own = account.workspaces.find(w => w.kind === 'personal') || account.workspaces[0], here = cloud && filmFolder.benchId === cloud.id && filmFolder.ws;
      m = await api('/v1/workspaces/' + (here ? filmFolder.ws : own.id) + '/benches', { method: 'POST', headers: JSON_HEAD, body: JSON.stringify({ name: b.name, content, ...(here && filmFolder.folder ? { folder_id: filmFolder.folder } : {}) }) });
    }
    b.src = { id: m.id, v: m.version, name: m.name, map: Object.fromEntries(members.map(e => [e.id, e.id])) };
    boxSeen.set(m.id, m.version);
    changed(true);
    toast('“' + m.name + '” saved to your folders' + (m.version > 1 ? ', version ' + m.version : ': put it on any bench with Box from my files…'));
  } catch (err) {
    toast(err.status === 409 ? 'A newer version of “' + b.name + '” is in your folders. Update to it, or save this one as a new Box.'
      : err.status === 402 ? 'Keeping a Box in your folders needs JEKrayPro.' : 'The Box was not saved: ' + err.message, true);
    if (err.status === 409 && b.src) boxSeen.set(b.src.id, err.version || b.src.v + 1);
  }
  hooks.renderPanel();
}
/* a saved Box's parts put on the bench as a box, linked to it */
function boxPlace(meta, file, at) {
  const saved = file.boxes[0], ids = new Set(saved.members);
  const clip = Object.assign({}, file, { format: 'jekray-clip', from: null, elements: file.elements.filter(e => ids.has(e.id)) });
  if (!pasteClip(clip, at)) return null;
  const b = selection()[0] && bxOwner(project, selection()[0]);
  if (!b) return null;
  b.name = meta.name || b.name;
  if (b.members.length === saved.members.length) b.src = { id: meta.id, v: meta.version, name: meta.name, map: Object.fromEntries(b.members.map((id, i) => [id, saved.members[i]])) };
  setSelection([]);
  changed(true);
  return b;
}
/* Box from my files…: one chosen in the folders, put where the menu was opened */
export async function boxInsert(at) {
  if (!boxCan()) return;
  const got = await pickCloudFile({ tool: 'jekbox', title: 'Box from my files', note: 'Shows the Boxes saved in this folder. A box is saved from its panel on a bench.',
    empty: 'No Boxes here. Save one from a box’s panel: Save to my files.', ...(cloud && filmFolder.benchId === cloud.id && filmFolder.ws ? { ws: filmFolder.ws, folder: filmFolder.folder } : {}) });
  if (!got || !got.bench) return;
  try {
    const { meta, file } = await boxFetch(got.bench.id), b = boxPlace(meta, file, at);
    if (b) toast('“' + b.name + '” is on the bench: a copy, linked to the Box in your folders');
  } catch (err) { toast('Could not fetch the Box: ' + err.message, true); }
}
/* a saved Box opened from JEKsuite (#cloud=<id>): on a new bench of its own, where its panel saves it again */
function boxOpened(meta, file) {
  if (!bxFileOk(file)) { toast('“' + meta.name + '” is not a Box', true); return; }
  startNewBench();
  const b = boxPlace(meta, file, null);
  if (b) { b.collapsed = false; changed(true); fitView(); toast('“' + b.name + '” is a Box from your folders, on a new bench. Its panel saves it again.'); }
}
/* the box brought up to its saved Box's newest version, as one step of Undo: its parts replaced where the box stands
   (turned as it is turned, on its floor), a part still in the Box under the id it had */
export async function boxUpdate(b) {
  if (!boxCan() || !b.src) return;
  try { const { meta, file } = await boxFetch(b.src.id); boxSwap(b, meta, file); } catch (err) { toast('Could not fetch the Box: ' + err.message, true); }
}
export function boxSwap(b, meta, file) {
  const saved = file.boxes[0], wanted = new Set(saved.members), fresh = file.elements.filter(e => wanted.has(e.id));
  const old = bxMembers(project, b), oldIds = new Set(old.map(e => e.id)), localOf = new Map(Object.entries(b.src.map || {}).filter(([l]) => oldIds.has(l)).map(([l, f]) => [f, l]));
  // where it goes: a part that stays (the first) stays where it is; with none, the box's middle
  const mid = list => ({ x: list.reduce((n, e) => n + e.x, 0) / list.length, y: list.reduce((n, e) => n + e.y, 0) / list.length });
  const stay = fresh.find(e => localOf.has(e.id)), from = stay ? { x: stay.x, y: stay.y } : mid(fresh), to = stay ? (({ x, y }) => ({ x, y }))(old.find(e => e.id === localOf.get(stay.id))) : mid(old);
  const turn = (b.angle || 0) - (Number(saved.angle) || 0), c = Math.cos(turn * deg), s = Math.sin(turn * deg), dz = (b.floor || 0) - (Number(saved.floor) || 0);
  const put = (x, y) => [to.x + (x - from.x) * c - (y - from.y) * s, to.y + (x - from.x) * s + (y - from.y) * c];
  checkpoint();
  const kept = new Set(fresh.map(f => localOf.get(f.id)).filter(Boolean)), gone = old.filter(e => !kept.has(e.id));
  const record = { ...b, members: b.members.slice() }, at = project.boxes.indexOf(b), bench = old[0].bench;
  // (a part no longer in the Box goes, with whatever was plugged into it or followed it)
  if (gone.length) { for (const e of gone) stopSweepsFor(e); dropParts(new Set(gone.map(e => e.id))); }
  const map = new Map(), made = [], goneIds = new Set(gone.map(e => e.id));
  for (const f of fresh) {
    const e = normElement(Object.assign({}, f, { id: undefined, bench, locked: false }));
    if (!e) continue;
    const keep = localOf.get(f.id), was = keep && !goneIds.has(keep) ? project.elements.findIndex(x => x.id === keep) : -1;
    e.id = was >= 0 ? keep : uid();
    if (project.elements.some((x, i) => i !== was && x.name === e.name)) e.name = nextName(String(f.name).replace(/\s+\d+$/, ''));
    [e.x, e.y] = put(e.x, e.y).map(v => +v.toFixed(4)); e.angle = ((e.angle + turn) % 360 + 540) % 360 - 180;
    if (!NET_3D.has(e.type) && dz) e.z = Math.max(0, (e.z === undefined ? BEAM_Z : e.z) + dz);
    if (was >= 0) project.elements[was] = e; else project.elements.push(e);
    map.set(f.id, e.id); made.push(e);
  }
  // the fibres, wires and mates among its parts: the saved Box's, in place of the ones it had
  const ids = new Set(made.map(e => e.id)), inside = F => ids.has(F.a[0]) && ids.has(F.b[0]);
  project.fibres = (project.fibres || []).filter(F => !inside(F));
  for (const F of file.fibres || []) {
    if (!map.has(F.a[0]) || !map.has(F.b[0])) continue;
    const G = JSON.parse(JSON.stringify(F));
    G.id = uid(); G.a[0] = map.get(F.a[0]); G.b[0] = map.get(F.b[0]);
    for (const n of G.path || []) { [n.x, n.y] = put(n.x, n.y); for (const k of ['h1', 'h2']) if (n[k]) n[k] = [n[k][0] * c - n[k][1] * s, n[k][0] * s + n[k][1] * c]; }
    project.fibres.push(G);
  }
  project.mates = (project.mates || []).filter(m => !(ids.has(m.a.el) && ids.has(m.b.el))).concat(matesCopied(normMates(file.mates, fresh), map));
  // (removing parts may have taken the box's record with them: it goes back where it was, with its new members)
  const next = Object.assign(record, { members: made.map(e => e.id), src: { id: meta.id, v: meta.version, name: meta.name, map: Object.fromEntries([...map].map(([f, l]) => [l, f])) } });
  project.boxes = (project.boxes || []).filter(x => x.id !== b.id); project.boxes.splice(Math.min(Math.max(at, 0), project.boxes.length), 0, next);
  setSelection([]);
  changed(true);
  toast('“' + next.name + '” is now version ' + meta.version + ' of the Box in your folders');
}
/* (for the tests: a box as its file, a file put on the bench, a box brought up to a file) */
export const boxTestKit = { file: b => bxFile(clipOf(bxMembers(project, b).filter(e => project.elements.includes(e))), b), place: boxPlace, swap: boxSwap };
export function wireBoxFiles() {
  installHooks({ boxSave, boxUpdate, boxNewer, boxInsert, boxOpened });
  // a bench opened with boxes from the folders: asked once the account is known, said if any has moved on
  Promise.resolve().then(() => { if (accountLoaded) accountLoaded.then(() => { for (const b of project.boxes || []) boxNewer(b); }); });
}
