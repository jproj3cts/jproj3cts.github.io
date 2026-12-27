/* A stand-in for the JEK API at http://localhost:8787 (the page's API on localhost), for the browser check and its
   screenshots: one person, their workspace and a team, two folders, benches of every app (a JEKfilm coating and a JEKcad part studio among them), a bench's history, prices.
   route(page, { signedIn }) installs it on a Playwright page; what the page asked for is kept in calls. A check may set
   calls.fail = (method, path) => 'offline' or { status, code, message, retry_after }, to have a call fail. */
const T0 = Date.UTC(2026, 10, 8, 12);
export const WS = 'w_me', TEAM = 'w_lab';
export function fakeData() {
  return {
    me: { user: { id: 'u1', name: 'Jo Kelly', email: 'jo@example.ac.uk', created_at: T0 - 9e9 }, identities: [{ provider: 'google', subject: 'x' }],
      workspaces: [{ id: WS, kind: 'personal', name: 'Jo', role: 'owner', active: true, plan: { plan: 'individual', billing: true, status: 'active', interval: 'month', period_end: T0 + 2e9 } },
        { id: TEAM, kind: 'team', name: 'Levitation lab', role: 'owner', active: true, plan: { plan: 'team', billing: true, status: 'active', interval: 'year', seats: 3 } }] },
    folders: { [WS]: [{ id: 'f1', name: 'Levisense', parent_id: null }, { id: 'f2', name: 'Absorption', parent_id: null }, { id: 'f3', name: 'Old runs', parent_id: 'f2' }], [TEAM]: [] },
    benches: {
      [WS]: [
        { id: 'b1', name: 'Spectrophotometer', tool: 'jekray', folder_id: null, workspace_id: WS, updated_at: T0 - 3600e3, size_bytes: 18400, version: 7 },
        { id: 'b2', name: 'Quadrupole trap', tool: 'jekion', folder_id: null, workspace_id: WS, updated_at: T0 - 7200e3, size_bytes: 9100, version: 3 },
        { id: 'b3', name: 'Michelson, 1064 nm', tool: 'jekray', folder_id: 'f1', workspace_id: WS, updated_at: T0 - 86400e3, size_bytes: 12000, version: 2 },
        { id: 'b5', name: 'BBAR 450–650', tool: 'jekfilm', folder_id: 'f2', workspace_id: WS, updated_at: T0 - 5400e3, size_bytes: 600, version: 4 },
        // a design, from the Optics designer (a .optic)
        { id: 'b9', name: 'Achromat, 50 mm', tool: 'jekoptic', folder_id: 'f1', workspace_id: WS, updated_at: T0 - 9000e3, size_bytes: 3400, version: 2 },
        // a part studio an API from before JEKcad marked JEKray's: its content says what it is
        { id: 'b8', name: 'Alignment cap', tool: 'jekray', folder_id: 'f2', workspace_id: WS, updated_at: T0 - 6500e3, size_bytes: 5600, version: 1, content: JSON.stringify({ format: 'jekcad', version: 1, name: 'Alignment cap', features: [] }) },
        { id: 'b6', name: 'Lens mount', tool: 'jekcad', folder_id: 'f1', workspace_id: WS, updated_at: T0 - 6400e3, size_bytes: 5200, version: 2 },
        { id: 'b7', name: 'First absorption run', tool: 'jekray', folder_id: 'f3', workspace_id: WS, updated_at: T0 - 9e6, size_bytes: 8000, version: 1 },
        // a file an app reads in, kept beside the projects (an STL mesh)
        { id: 'b10', name: 'Cage plate.stl', tool: 'file', folder_id: 'f3', workspace_id: WS, updated_at: T0 - 9.5e6, size_bytes: 184, version: 2 },
      ],
      [TEAM]: [{ id: 'b4', name: 'Shared trap', tool: 'jekion', folder_id: null, workspace_id: TEAM, updated_at: T0 - 4000e3, size_bytes: 4000, version: 1, updated_by: { name: 'Sam' } }],
    },
  };
}
export async function route(page, opts = {}) {
  const D = fakeData(), calls = [], binned = [];
  let made = 0;
  // a free account: the workspace without a plan, and nothing in it
  if (opts.free) { D.me.workspaces = [{ id: WS, kind: 'personal', name: 'Jo', role: 'owner', active: false, plan: null }]; D.folders[WS] = []; D.benches[WS] = []; }
  // someone who is not the team's owner
  const teamRole = opts.teamRole || 'owner';
  D.me.workspaces.forEach(w => { if (w.id === TEAM) w.role = teamRole; });
  // the experimental features switched on (JEKion shown to a signed-in account), unless asked not to (exp: false)
  if (opts.exp !== false) await page.addInitScript(() => { try { if (localStorage.getItem('jek-raytracer-experimental') === null) localStorage.setItem('jek-raytracer-experimental', '1'); } catch (err) { /* none */ } });
  const corsOf = req => ({ 'Access-Control-Allow-Origin': req.headers().origin || '*', 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': 'Content-Type, If-Match', 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE' });
  await page.route('http://localhost:8787/**', async r => {
    const req = r.request(), u = new URL(req.url()), m = req.method(), p = u.pathname, cors = corsOf(req);
    const j = (o, s = 200) => r.fulfill({ status: s, contentType: 'application/json', headers: cors, body: JSON.stringify(o) });
    if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    calls.push(m + ' ' + p + u.search);
    const bad = calls.fail && calls.fail(m, p, u.search);
    if (bad === 'offline') return r.abort('internetdisconnected');
    if (bad) return j({ error: Object.assign({ code: 'failed', message: 'Failed' }, bad) }, bad.status);
    if (p === '/v1/events') return j({ ok: true });
    if (p === '/v1/me') return opts.signedIn ? j(D.me) : j({ error: { code: 'signed_out', message: 'Sign in' } }, 401);
    if (p === '/v1/me/links') return j({ links: [{ id: 'abc123', name: 'Spectrophotometer', created_at: T0 - 9e6, size_bytes: 9000, opens: 2, opened_at: T0 }] });
    if (p === '/v1/billing/prices') return j({ pro_monthly: { amount: 999, currency: 'gbp', interval: 'month' }, pro_yearly: { amount: 9900, currency: 'gbp', interval: 'year' }, academic_monthly: { amount: 499, currency: 'gbp', interval: 'month' }, academic_yearly: { amount: 4900, currency: 'gbp', interval: 'year' }, team_monthly: { amount: 999, currency: 'gbp', interval: 'month' }, team_yearly: { amount: 9999, currency: 'gbp', interval: 'year' } });
    let mm = p.match(/^\/v1\/workspaces\/(\w+)\/folders$/);
    if (mm && m === 'POST') { const f = Object.assign({ id: 'fnew' + (++made > 1 ? made : ''), parent_id: null }, JSON.parse(req.postData())); (D.folders[mm[1]] = D.folders[mm[1]] || []).push(f); return j(f); }
    if (mm) return j({ folders: D.folders[mm[1]] || [] });
    mm = p.match(/^\/v1\/workspaces\/(\w+)\/benches$/);
    if (mm && m === 'GET') {
      const all = D.benches[mm[1]] || [], q = u.searchParams.get('q'), folder = u.searchParams.get('folder');
      const tool = u.searchParams.get('tool');
      if (u.searchParams.get('bin') === '1') return j({ benches: binned.filter(x => x[0] === mm[1]).map(x => x[1]), role: mm[1] === TEAM ? teamRole : 'owner', active: !opts.free, purges: opts.purges, usage: { bytes: opts.usage ?? 43500, quota: 1073741824 } });
      let list = q ? all.filter(b => b.name.toLowerCase().includes(q.toLowerCase())) : u.searchParams.has('folder') ? all.filter(b => (b.folder_id || '') === folder) : all;
      if (tool) list = list.filter(b => b.tool === tool);
      return j({ benches: list, role: mm[1] === TEAM ? teamRole : 'owner', active: !opts.free, purges: opts.purges, usage: { bytes: opts.usage ?? 43500, quota: 1073741824 } });
    }
    if (mm && m === 'POST') { const b = JSON.parse(req.postData()); return j({ id: 'bnew', name: b.name, workspace_id: mm[1], version: 1, tool: JSON.parse(b.content).format }); }
    // files: uploaded (the name in the query), uploaded again over, read
    mm = p.match(/^\/v1\/workspaces\/(\w+)\/files$/);
    if (mm && m === 'POST') { const b = { id: 'bup' + (D.benches[mm[1]].filter(x => /^bup/.test(x.id)).length || ''), name: u.searchParams.get('name'), tool: 'file', folder_id: u.searchParams.get('folder') || null, workspace_id: mm[1], updated_at: T0, size_bytes: (req.postDataBuffer() || []).length, version: 1 }; D.benches[mm[1]].push(b); return j(b); }
    mm = p.match(/^\/v1\/files\/(\w+)$/);
    if (mm && m === 'PUT') { const b = Object.values(D.benches).flat().find(x => x.id === mm[1]); b.version++; return j(b); }
    if (mm) { const stl = new Uint8Array(184); new DataView(stl.buffer).setUint32(80, 2, true); return r.fulfill({ status: 200, contentType: 'model/stl', headers: Object.assign({ ETag: '"2"', 'Access-Control-Expose-Headers': 'ETag' }, cors), body: Buffer.from(stl) }); }
    mm = p.match(/^\/v1\/benches\/(\w+)\/versions$/);
    if (mm) { const b = Object.values(D.benches).flat().find(x => x.id === mm[1]); if (!b) return j({ error: { message: 'No such bench.' } }, 404); const kept = calls.kept && calls.kept[b.id]; return j({ bench: b, versions: kept ? kept.map(v => ({ version: v, created_at: b.updated_at - (b.version - v) * 6e5, size_bytes: b.size_bytes })) : [{ version: b.version, created_at: b.updated_at, size_bytes: b.size_bytes }, { version: b.version - 1, created_at: b.updated_at - 6e5, size_bytes: b.size_bytes }], forks: (D.forks || {})[b.id] || [], forked_from: b.forked_from || null }); }
    // (D.contents: what a version holds, by 'id@version')
    mm = p.match(/^\/v1\/benches\/(\w+)\/versions\/(\d+)$/);
    if (mm && D.contents && D.contents[mm[1] + '@' + mm[2]]) return j({ content: JSON.stringify(D.contents[mm[1] + '@' + mm[2]]) });
    if (p === '/v1/me/export') return r.fulfill({ status: 200, headers: Object.assign({ 'Content-Disposition': 'attachment; filename="jek-files-2026-12-26.zip"' }, cors), contentType: 'application/zip', body: 'PK' });
    mm = p.match(/^\/v1\/benches\/b1\/versions\/(6|7)$/);
    if (mm) {
      const newer = mm[1] === '7';
      return j({ content: JSON.stringify({ elements: [{ id: 'S', name: 'Screen', x: newer ? 70 : 60 }], ghosts: newer }) });
    }
    // an older version put back: the head's picture stays the old one, as the API leaves it
    mm = p.match(/^\/v1\/benches\/(\w+)\/versions\/(\d+)\/restore$/);
    if (mm) { const b = Object.values(D.benches).flat().find(x => x.id === mm[1]); b.version++; return j(b); }
    // what the file system changes: a bench moved, renamed or binned, a folder made, renamed or moved
    mm = p.match(/^\/v1\/benches\/(\w+)$/);
    if (mm && (m === 'PATCH' || m === 'DELETE')) {
      for (const [w, list] of Object.entries(D.benches)) { const i = list.findIndex(x => x.id === mm[1]); if (i < 0) continue; if (m === 'DELETE') { const [b] = list.splice(i, 1); b.deleted_at = Date.now(); binned.push([w, b]); } else { const body = JSON.parse(req.postData()); Object.assign(list[i], body); if (body.workspace_id && body.workspace_id !== w) { const [b] = list.splice(i, 1); b.folder_id = body.folder_id || null; D.benches[body.workspace_id].push(b); } } return j({ ok: true }); }
      return j({ error: { code: 'not_found', message: 'No such bench.' } }, 404);
    }
    // (opts.purges: the API that can delete for good; the one before it knows no such address)
    mm = opts.purges && m === 'DELETE' && p.match(/^\/v1\/workspaces\/(\w+)\/bin(?:\/(\w+))?$/);
    if (mm) {
      const upTo = Number(u.searchParams.get('before')) || Infinity, go = binned.filter(([w, b]) => w === mm[1] && (mm[2] ? b.id === mm[2] : b.deleted_at <= upTo)).slice(0, 2);
      if (mm[2] && !go.length) return j({ error: { code: 'not_found', message: 'That is not in the bin.' } }, 404);
      for (const x of go) binned.splice(binned.indexOf(x), 1);
      return j({ ok: true, deleted: go.length, left: binned.filter(([w, b]) => w === mm[1] && b.deleted_at <= upTo).length });
    }
    mm = p.match(/^\/v1\/benches\/(\w+)\/undelete$/);
    if (mm) { const i = binned.findIndex(x => x[1].id === mm[1]); if (i >= 0) { const [w, b] = binned.splice(i, 1)[0]; delete b.deleted_at; D.benches[w].push(b); return j(b); } return j({ error: { code: 'not_deleted', message: 'That bench is not in the bin.' } }, 409); }
    mm = p.match(/^\/v1\/benches\/(\w+)\/fork$/);
    if (mm) { const body = JSON.parse(req.postData() || '{}'); // (a copy named and put somewhere is kept there, as the API does; an uploaded file has none)
      const src = Object.values(D.benches).flat().find(x => x.id === mm[1]), w = body.workspace_id || (src && src.workspace_id);
      if (src && src.tool === 'file') return j({ error: { code: 'not_a_project', message: 'A file cannot be forked: download it and upload a copy.' } }, 400);
      if (!src || !('folder_id' in body)) return j({ id: 'bfork', name: body.name || 'A fork' });
      const b = Object.assign({}, src, { id: 'bcopy' + (++made > 1 ? made : ''), name: body.name || src.name + ' (fork)', workspace_id: w, folder_id: body.folder_id, version: 1, forked_from: { id: src.id, version: src.version, name: src.name } });
      D.benches[w].push(b); return j(b); }
    mm = p.match(/^\/v1\/workspaces\/(\w+)\/folders\/(\w+)$/);
    // (a folder goes only when it is empty, as the API has it; what of it is in the bin loses its folder)
    if (mm && m === 'DELETE') {
      if (D.folders[mm[1]].some(f => f.parent_id === mm[2]) || D.benches[mm[1]].some(b => b.folder_id === mm[2])) return j({ error: { code: 'not_empty', message: 'Empty the folder first.' } }, 409);
      D.folders[mm[1]] = D.folders[mm[1]].filter(f => f.id !== mm[2]);
      for (const [, b] of binned) if (b.folder_id === mm[2]) b.folder_id = null;
      return j({ ok: true });
    }
    if (mm && m === 'PATCH') { const f = (D.folders[mm[1]] || []).find(x => x.id === mm[2]); if (f) Object.assign(f, JSON.parse(req.postData())); return j(f || {}); }
    mm = p.match(/^\/v1\/benches\/(\w+)$/);
    if (mm) { const b = Object.values(D.benches).flat().find(x => x.id === mm[1]); return b ? j(b) : j({ error: { message: 'not found' } }, 404); }
    if (p === '/v1/teams' && m === 'POST') return j({ id: 'w_new' });
    if (p.startsWith('/v1/teams/')) return j({ id: TEAM, name: 'Levitation lab', role: teamRole, active: true, plan: D.me.workspaces[1].plan, seats: { paid: 3, min: 3, billed: 3 }, members: teamRole === 'owner' ? [{ user_id: 'u1', name: 'Jo Kelly', role: 'owner', seat: true, joined_at: T0 - 9e9 }] : [{ user_id: 'u2', name: 'Sam', role: 'owner', seat: true, joined_at: T0 - 9e9 }, { user_id: 'u1', name: 'Jo Kelly', role: teamRole, seat: teamRole !== 'viewer', joined_at: T0 - 8e9 }], invites: [], activity: D.activity || [] });
    return j({ ok: true });
  });
  // the apps the hub opens: kept, not opened
  await page.addInitScript(() => { window.__opened = []; window.open = (url, name) => { window.__opened.push([url, name]); return { focus() {} }; }; });
  calls.data = D; calls.binned = binned;
  return calls;
}
