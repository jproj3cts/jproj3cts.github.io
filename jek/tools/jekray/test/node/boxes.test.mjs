import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bxCapture, bxPlace, bxClone, bxSync, bxRefresh, bxRotation, bxOverrides, bxImpact, bxOuterPorts, bxCopyRecords, bxPasteRecords } from '../../src/core/boxes.js';
const raw = () => ({ format: 'jekray', version: 1, tab: 'b1', name: 'ABCD', elements: ['A','B','C','D'].map((id,i) => ({ id, name:id, type:'waveplate', x:i*20, y:0, angle:0, bench:'b1', retard:0.25, axis:45 })), fibres:[], boxes:[] });
const empty = () => ({ ...raw(), elements:[] });
const template = () => bxCapture(raw(), ['A','B','C','D'], 'BoxA');
const member = (doc, box, id) => doc.elements.find(e=>e.id===box.map[id]);

test('BoxA follows identity, not matching component contents or names', () => {
  const a=template(), b=bxCapture(raw(), ['A','B','C','D'], 'BoxB'), docs=[empty(),empty(),empty(),raw()];
  bxPlace(docs[0],a); bxPlace(docs[1],a); bxPlace(docs[2],b);
  const rows=docs.map((data,i)=>({id:String(i+1),name:'Experiment '+(i+1),data}));
  assert.deepEqual(bxImpact(rows,a.id).map(e=>e.id),['1','2']);
  const next=bxClone(a);next.revision=2;next.elements[1].axis=12;
  docs.forEach(d=>assert.equal(bxSync(d,[next]).errors.length,0));
  assert.deepEqual(docs.map(d=>d.elements.find(e=>e.name==='B').axis),[12,12,45,45]);
  assert.deepEqual(docs.map(d=>d.boxes[0]?.revision||0),[2,2,1,0]);
});
test('an instance override persists through template changes and round trips; a new instance gets defaults', () => {
  const t=template(), d=empty(), b=bxPlace(d,t); member(d,b,'B').axis=21;
  const next=bxClone(t);next.revision=2;next.elements[1].axis=75;next.elements[2].retard=0.5;
  const copy=bxClone(d);assert.equal(bxSync(copy,[next]).errors.length,0);
  assert.equal(member(copy,copy.boxes[0],'B').axis,21);assert.equal(member(copy,copy.boxes[0],'C').retard,0.5);
  const fresh=bxPlace(copy,next);assert.equal(member(copy,fresh,'B').axis,75);assert.equal(t.elements[1].axis,45);
  bxRefresh(copy,copy.boxes[0],next,null,true);assert.equal(member(copy,copy.boxes[0],'B').axis,75);
});
test('moving and rotating the entire box preserves pose when its template gains a component', () => {
  const t=template(),d=empty(),b=bxPlace(d,t,{x:100,y:30});
  d.elements.forEach(e=>{const x=e.x;e.x=-e.y+40;e.y=x+50;e.angle=90;});
  const before=bxClone(d.elements),n=bxClone(t);n.revision=2;n.elements.push({...n.elements[3],id:'E',name:'E',x:80});
  bxRefresh(d,b,n); before.forEach(e=>{const v=d.elements.find(v=>v.id===e.id);assert.ok(Math.hypot(v.x-e.x,v.y-e.y)<1e-8);assert.equal(v.angle,90);});
  assert.equal(new Set(d.elements.map(e=>e.id)).size,5);assert.equal(bxOverrides(d,b).E,undefined);
});
test('adjusting the first component does not move the other components on template update', () => {
  const t=template(),d=empty(),b=bxPlace(d,t);const previous=bxClone(d.elements);
  member(d,b,'A').x+=7;member(d,b,'A').angle=20;
  const n=bxClone(t);n.revision=2;n.elements[1].axis=80;bxRefresh(d,b,n);
  assert.equal(member(d,b,'A').x,previous[0].x+7);assert.equal(member(d,b,'A').angle,20);
  ['B','C','D'].forEach((id,i)=>{assert.equal(member(d,b,id).x,previous[i+1].x);assert.equal(member(d,b,id).angle,0);});
});
test('external ports stay available; internal connections and external connection IDs survive update', () => {
  const r=raw(); r.fibres=[{id:'inside',a:['A',1],b:['B',0]}];const t=bxCapture(r,['A','B'],'Fibre box'),d=empty(),b=bxPlace(d,t);
  d.elements.push({id:'outside',type:'waveplate',x:90,y:0}); d.fibres.push({id:'outside-link',a:[b.map.B,1],b:['outside',0]});
  const ports=()=>[{elec:''},{elec:''}];assert.deepEqual(bxOuterPorts(d,b,ports).map(p=>[p.element.name,p.port]),[['A',0],['B',1]]);
  const ext=bxClone(d.fibres[1]),n=bxClone(t);n.revision=2;n.elements[0].axis=0;bxRefresh(d,b,n,ports);
  assert.deepEqual(d.fibres.find(f=>f.id==='outside-link'),ext);assert.equal(d.fibres.length,2);
});
test('deleting a connected component is rejected without partially changing the document', () => {
  const t=template(),d=empty(),b=bxPlace(d,t);d.elements.push({id:'outside',x:100,y:0,type:'waveplate'});d.fibres=[{id:'link',a:[b.map.B,0],b:['outside',0]}];
  const before=bxClone(d),n=bxClone(t);n.revision=2;n.elements=n.elements.filter(e=>e.id!=='B');
  assert.throws(()=>bxRefresh(d,b,n,()=>[{}]),/external port/);assert.deepEqual(d,before);
});
test('deleting an unconnected component and adding one propagates only to linked instances', () => {
  const t=template(),d=empty(),b=bxPlace(d,t);const n=bxClone(t);n.revision=2;n.elements=n.elements.filter(e=>e.id!=='B');n.elements.push({...n.elements[0],id:'E',name:'E'});
  bxRefresh(d,b,n);assert.deepEqual(d.elements.map(e=>e.name),['A','C','D','E']);assert.equal(b.map.B,undefined);
});
test('two instances of the same template have distinct global IDs and separate overrides', () => {
  const t=template(),d=empty(),a=bxPlace(d,t),b=bxPlace(d,t,{x:100,y:0});member(d,a,'B').axis=5;
  const n=bxClone(t);n.revision=2;n.elements[1].axis=65;bxSync(d,[n]);assert.equal(member(d,a,'B').axis,5);assert.equal(member(d,b,'B').axis,65);
  assert.equal(new Set(d.elements.map(e=>e.id)).size,8);
});
test('copy/paste carries template identity but assigns a new instance identity', () => {
  const t=template(),d=empty(),b=bxPlace(d,t);member(d,b,'B').axis=10;
  const ids=d.elements.map(e=>e.id),records=bxCopyRecords(d,ids),map=new Map(ids.map(id=>[id,'copy-'+id]));
  d.elements.push(...d.elements.map(e=>({...e,id:map.get(e.id),x:e.x+200})));
  bxPasteRecords(d,records,map);assert.equal(d.boxes.length,2);assert.notEqual(d.boxes[1].instanceId,b.instanceId);assert.equal(d.boxes[1].templateId,t.id);assert.equal(bxOverrides(d,d.boxes[1]).B.axis.value,10);
});
test('real JEK ray and screen results are identical before and after boxing and reload', async () => {
  const {engine,openBench}=await import('../../headless.mjs'); const E=await engine();
  const doc={...empty(),elements:[{id:'s',name:'Laser',type:'source',x:-60,y:0,angle:0,rays:7,width:2,wavelength:633,pol:'p'}, {id:'q',name:'QWP',type:'waveplate',x:-20,y:0,angle:0,axis:45,retard:0.25},{id:'p',name:'Polariser',type:'polariser',x:20,y:0,angle:0,axis:0},{id:'d',name:'Screen',type:'screen',x:60,y:0,angle:0,length:30}]};
  const bench=await openBench(doc),trace=bench.trace(),screen=bench.screen('Screen'),normal=E.EL.serialize();
  const t=bxCapture(normal,normal.elements.map(e=>e.id),'Optical box'); const boxed={...normal,elements:[],fibres:[],boxes:[]};
  const cx=t.elements.reduce((n,e)=>n+e.x,0)/t.elements.length,cy=t.elements.reduce((n,e)=>n+e.y,0)/t.elements.length;bxPlace(boxed,t,{x:cx,y:cy},normal.tab);
  const after=await openBench(boxed);assert.deepEqual(after.trace(),trace);assert.deepEqual(after.screen('Screen'),screen);
  const reload=await openBench(E.EL.serialize());assert.deepEqual(reload.trace(),trace);assert.equal(E.ST.project.boxes.length,1);
});
test('copying a box preserves relative geometry overrides when the template is later updated', () => {
  const t=template(),d=empty(),b=bxPlace(d,t);member(d,b,'A').x+=5;member(d,b,'B').axis=18;
  const originals=bxClone(d.elements),ids=d.elements.map(e=>e.id),records=bxCopyRecords(d,ids),map=new Map(ids.map(id=>[id,'copy-'+id]));
  d.elements.push(...d.elements.map(e=>({...e,id:map.get(e.id),x:e.x+200})));
  bxPasteRecords(d,records,map,originals);const c=d.boxes[1];assert.equal(bxOverrides(d,c).A.x.delta,5);
  const n=bxClone(t);n.revision=2;n.elements[2].axis=15;const previous=member(d,c,'A').x;bxSync(d,[n]);assert.equal(member(d,c,'A').x,previous);assert.equal(member(d,c,'B').axis,18);
});
test('implicit beam height and explicit 75 mm remain coplanar after normalization and template updates', () => {
  const t=template(); t.elements[0].z=75;
  const d=empty(),b=bxPlace(d,t); delete member(d,b,'A').z; // JEK normalizes the default by omitting z.
  assert.deepEqual(bxOverrides(d,b),{});
  const n=bxClone(t);n.revision=2;n.elements[1].axis=73;n.elements.push({...n.elements[2],id:'E',name:'E',x:90});
  bxRefresh(d,b,n);assert.deepEqual(d.elements.map(e=>e.z??75),[75,75,75,75,75]);
});
test('a lifted box keeps all old and newly added components at the lifted plane', () => {
  const t=template();t.elements[0].z=75;t.elements[2].z=75;
  const d=empty(),b=bxPlace(d,t);d.elements.forEach(e=>{e.z=95;});
  const n=bxClone(t);n.revision=2;n.elements.push({...n.elements[1],id:'E',name:'E',x:90});
  bxRefresh(d,b,n);assert.deepEqual(d.elements.map(e=>e.z??75),[95,95,95,95,95]);
  assert.deepEqual(bxOverrides(d,b),{});
});
test('explicit zero height and an individual height override are not replaced by the default plane', () => {
  const t=template(),d=empty(),b=bxPlace(d,t);member(d,b,'B').z=0;member(d,b,'C').z=85;
  const n=bxClone(t);n.revision=2;n.elements[2].axis=20;bxRefresh(d,b,n);
  assert.deepEqual(d.elements.map(e=>e.z??75),[75,0,85,75]);
  const copy=bxClone(d);n.revision=3;bxRefresh(copy,copy.boxes[0],n);
  assert.deepEqual(copy.elements.map(e=>e.z??75),[75,0,85,75]);
});
test('a 37 degree rigid rotation and cover preference persist through template update and JSON reload', () => {
  const t=template(),d=empty(),b=bxPlace(d,t);b.collapsed=false;
  const a=37*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  d.elements.forEach(e=>{const x=e.x,y=e.y;e.x=c*x-s*y;e.y=s*x+c*y;e.angle=37;});
  assert.ok(Math.abs(bxRotation(d,b)-37)<1e-9);assert.deepEqual(bxOverrides(d,b),{});
  const n=bxClone(t);n.revision=2;n.elements[1].axis=62;bxRefresh(d,b,n);
  const copy=bxClone(d);assert.ok(Math.abs(bxRotation(copy,copy.boxes[0])-37)<1e-9);assert.equal(copy.boxes[0].collapsed,false);
  const second=bxPlace(copy,n);assert.equal(bxRotation(copy,second),0);assert.equal(second.collapsed,true);
});
