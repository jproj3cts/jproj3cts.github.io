import { describe, it, expect } from 'vitest';
import { env } from 'cloudflare:workers';
import { signedIn, withPlan, send, call, bench } from './helpers.js';
import { bxPlace } from '../../jek/tools/jekray/src/core/boxes.js';

const template = (name = 'BoxA') => ({ format:'jek-box', schema:1, id:'client-id', revision:1, name,
  elements:[{id:'A',type:'source',name:'A',x:0,y:0,z:75,angle:0,power:10},{id:'B',type:'waveplate',name:'B',x:30,y:0,z:75,angle:0,ret:.25}],fibres:[],assemblies:[],mates:[],library:[],mods:[] });
const doc = t => { const d = JSON.parse(bench('Experiment',{benches:[{id:'b1',name:'Bench'}],tab:'b1',boxes:[],fibres:[]})); if(t)bxPlace(d,t,{x:0,y:0},'b1'); return d; };
async function pro() { const u=await signedIn();await withPlan(u.workspaceId);return u; }
async function make(u, t=template(), ws=u.workspaceId) {const r=await send(`/v1/workspaces/${ws}/boxes`,'POST',u.token,{template:t});expect(r.status).toBe(201);return r.json();}
async function saveBench(u,d,name='Experiment') {const r=await send(`/v1/workspaces/${u.workspaceId}/benches`,'POST',u.token,{name,content:JSON.stringify(d)});expect(r.status).toBe(201);return r.json();}
async function edit(u,t,change,preview=null) {
 const impact=preview || await (await call(`/v1/boxes/${t.id}/impact`,{token:u.token})).json();
 const next=structuredClone(t);change(next);
 return send(`/v1/boxes/${t.id}`,'PUT',u.token,{template:next,impactToken:impact.token},{'If-Match':String(t.revision)});
}
const head=async(u,id)=>{const r=await call('/v1/benches/'+id,{token:u.token});expect(r.status).toBe(200);return r.json();};
async function team() {
 const owner=await pro(), editor=await signedIn(), viewer=await pro(), outsider=await pro();
 const id=crypto.randomUUID();
 await env.DB.prepare("INSERT INTO workspaces(id,kind,name,owner_id,created_at) VALUES (?,'team','Lab',?,0)").bind(id,owner.user.id).run();
 for(const [u,role] of [[owner,'owner'],[editor,'editor'],[viewer,'viewer']])await env.DB.prepare('INSERT INTO members(workspace_id,user_id,role,seat,created_at) VALUES(?,?,?,?,0)').bind(id,u.user.id,role,role==='viewer'?0:1).run();
 await withPlan(id);await env.DB.prepare("UPDATE subscriptions SET plan='team' WHERE workspace_id=?").bind(id).run();
 return {id,owner,editor,viewer,outsider};
}
describe('Pro cloud boxes',()=>{
 it('denies anonymous and free API requests, including reads',async()=>{
  const u=await signedIn();
  expect((await call(`/v1/workspaces/${u.workspaceId}/boxes`)).status).toBe(401);
  expect((await call(`/v1/workspaces/${u.workspaceId}/boxes`,{token:u.token})).status).toBe(402);
  expect((await send(`/v1/workspaces/${u.workspaceId}/boxes`,'POST',u.token,{template:template()})).status).toBe(402);
 });
 it('creates distinct identities for identical component sets',async()=>{
  const u=await pro(),a=await make(u),b=await make(u);
  expect(a.id).not.toBe(b.id);expect(a.id).not.toBe('client-id');
  const r=await (await call(`/v1/workspaces/${u.workspaceId}/boxes`,{token:u.token})).json();expect(r.templates).toHaveLength(2);
 });
 it('shares through team roles and denies outside users',async()=>{
  const s=await team(),t=await make(s.owner,template(),s.id);
  expect((await call(`/v1/boxes/${t.id}`,{token:s.editor.token})).status).toBe(200);
  expect((await call(`/v1/boxes/${t.id}`,{token:s.viewer.token})).status).toBe(200);
  expect((await call(`/v1/boxes/${t.id}/impact`,{token:s.viewer.token})).status).toBe(403);
  expect((await send(`/v1/workspaces/${s.id}/boxes`,'POST',s.viewer.token,{template:template()})).status).toBe(403);
  expect((await call(`/v1/boxes/${t.id}`,{token:s.outsider.token})).status).toBe(404);
  expect((await edit(s.editor,t,v=>v.name='Editor update')).status).toBe(200);
 });
 it('updates only BoxA references, retaining instance overrides and version history',async()=>{
  const u=await pro(),a=await make(u),b=await make(u,template('BoxB'));
  const d1=doc(a), d2=doc(a);d2.elements.find(e=>e.type==='source').power=99;
  const e1=await saveBench(u,d1,'E1'),e2=await saveBench(u,d2,'E2'),e3=await saveBench(u,doc(b),'E3'),e4=await saveBench(u,{...doc(),elements:template().elements},'E4');
  const before3=await head(u,e3.id),before4=await head(u,e4.id);
  const impact=await (await call(`/v1/boxes/${a.id}/impact`,{token:u.token})).json();expect(impact.experiments.map(e=>e.name).sort()).toEqual(['E1','E2']);
  const r=await edit(u,a,t=>t.elements[0].power=25,impact);expect(r.status).toBe(200);
  const h1=await head(u,e1.id),h2=await head(u,e2.id);
  expect(JSON.parse(h1.content).elements.find(e=>e.type==='source').power).toBe(25);
  expect(JSON.parse(h2.content).elements.find(e=>e.type==='source').power).toBe(99);
  expect(h1.version).toBe(2);expect((await head(u,e3.id)).content).toBe(before3.content);expect((await head(u,e4.id)).content).toBe(before4.content);
  const old=await (await call(`/v1/benches/${e1.id}/versions/1`,{token:u.token})).json();expect(JSON.parse(old.content).elements.find(e=>e.type==='source').power).toBe(10);
 });
 it('refuses an outdated preview without applying part of the update',async()=>{
  const u=await pro(),a=await make(u),e=await saveBench(u,doc(a));
  const p=await (await call(`/v1/boxes/${a.id}/impact`,{token:u.token})).json();
  await saveBench(u,doc(a),'New dependency');
  expect((await edit(u,a,t=>t.elements[0].power=25,p)).status).toBe(409);
  expect((await head(u,e.id)).version).toBe(1);
  expect((await (await call(`/v1/boxes/${a.id}`,{token:u.token})).json()).revision).toBe(1);
 });
 it('refuses stale template revisions',async()=>{
  const u=await pro(),a=await make(u);expect((await edit(u,a,t=>t.name='New')).status).toBe(200);
  expect((await edit(u,a,t=>t.name='Stale')).status).toBe(409);
 });
 it('blocks deleting a referenced template and permits an unused one',async()=>{
  const u=await pro(),a=await make(u),b=await make(u);await saveBench(u,doc(a));
  expect((await send(`/v1/boxes/${a.id}`,'DELETE',u.token)).status).toBe(409);
  expect((await send(`/v1/boxes/${b.id}`,'DELETE',u.token)).status).toBe(200);
 });
 it('preserves external connections and rejects a template deleting their endpoint',async()=>{
  const u=await pro(),raw=template();raw.elements=[{id:'A',name:'Coupler',type:'fcomp',kind:'coupler',x:0,y:0},{id:'B',name:'Tip',type:'ftip',x:30,y:0}];
  const a=await make(u,raw),d=doc(a);d.elements.push({id:'outside',type:'ftip',x:60,y:0});d.fibres=[{id:'wire',a:[d.boxes[0].map.B,0],b:['outside',0]}];
  const e=await saveBench(u,d);
  expect((await edit(u,a,t=>t.elements=t.elements.filter(e=>e.id!=='B'))).status).toBe(409);
  expect((await head(u,e.id)).version).toBe(1);
 });
 it('updates a saved stale instance before creating a new experiment',async()=>{
  const u=await pro(),a=await make(u),stale=doc(a);
  expect((await edit(u,a,t=>t.elements[0].power=42)).status).toBe(200);
  const e=await saveBench(u,stale);expect(JSON.parse((await head(u,e.id)).content).elements.find(e=>e.type==='source').power).toBe(42);
 });
 it('does not reveal private experiment names in an impact preview',async()=>{
  const s=await team(),t=await make(s.owner,template(),s.id);
  await saveBench(s.editor,doc(t),'Private bench secret');
  const p=await (await call(`/v1/boxes/${t.id}/impact`,{token:s.owner.token})).json();
  expect(p.experiments).toEqual([]);expect(p.hidden).toBe(1);expect(JSON.stringify(p)).not.toContain('Private bench secret');
  expect((await edit(s.owner,t,v=>v.elements[0].power=31,p)).status).toBe(200);
 });
 it('denies a non-Pro viewer using a team plan as a free seat',async()=>{
  const s=await team();await env.DB.prepare('DELETE FROM subscriptions WHERE workspace_id=?').bind(s.viewer.workspaceId).run();
  expect((await call(`/v1/workspaces/${s.id}/boxes`,{token:s.viewer.token})).status).toBe(402);
 });
 it('denies foreign-origin template writes',async()=>{
  const u=await pro();const r=await call(`/v1/workspaces/${u.workspaceId}/boxes`,{method:'POST',token:u.token,origin:'https://elsewhere.invalid',headers:{'Content-Type':'application/json'},body:JSON.stringify({template:template()})});expect(r.status).toBe(403);
 });
 it('refuses invalid component identities',async()=>{
  const u=await pro(),t=template();t.elements[1].id='A';
  expect((await send(`/v1/workspaces/${u.workspaceId}/boxes`,'POST',u.token,{template:t})).status).toBe(400);
 });
});
