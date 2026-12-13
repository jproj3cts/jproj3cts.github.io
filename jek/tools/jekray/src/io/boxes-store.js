import { account, api } from './account.js';

/* Cloud templates only. Never persist a reusable template library in browser storage. */
export const bxWorkspaces = () => (account?.workspaces || []).filter(w => w.kind !== 'institution' && w.active);
export const bxCanUse = () => !!account?.workspaces?.some(w => w.kind === 'personal' && w.active);
export function bxRequire() {
  if (!account) throw new Error('Sign in to use cloud boxes.');
  if (!bxCanUse()) throw new Error('Cloud boxes need JEKrayPro or a paid team seat.');
}
const bxRequest = (path, method, body, revision) => api(path, { method, headers: { 'Content-Type': 'application/json', ...(revision ? { 'If-Match': String(revision) } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
export async function bxList(ws) { bxRequire(); return api('/v1/workspaces/' + encodeURIComponent(ws) + '/boxes'); }
export async function bxGet(id) { bxRequire(); return api('/v1/boxes/' + encodeURIComponent(id)); }
export async function bxCreate(ws, template) { bxRequire(); return bxRequest('/v1/workspaces/' + encodeURIComponent(ws) + '/boxes', 'POST', { template }); }
export async function bxUpdate(template, revision, impactToken) { bxRequire(); return bxRequest('/v1/boxes/' + encodeURIComponent(template.id), 'PUT', { template, impactToken }, revision); }
export async function bxDelete(id) { bxRequire(); return bxRequest('/v1/boxes/' + encodeURIComponent(id), 'DELETE'); }
export async function bxPreview(id) { bxRequire(); return api('/v1/boxes/' + encodeURIComponent(id) + '/impact'); }
