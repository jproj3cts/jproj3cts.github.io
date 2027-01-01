import { savedFit } from '../../../shared/io/saved-line.js';
import { useLessonBench } from '../io/autosave.js';
import { cleanLesson, lessonCsv, fitDelays, fringeSpacing } from '../core/lessons.js';
import { keepHere } from '../../../shared/ui/pro.js';
import { account, accountLoaded, api } from '../../../shared/io/account.js';
import { appHooks } from '../../../shared/core/app-hooks.js';
import { cloud, cloudOpening } from '../core/constants.js';
import { getPath, setParam } from '../state/params.js';
import { detectorReading } from '../engines/fibre-face.js';
import { screenStats } from '../engines/screen-stats.js';
import { drawDiff } from './plots.js';
import { V, allParts, setSuppressed, project, selectedId, selectOne, history, future, setHistory, setFuture } from '../state/project.js';
import { loadProject, normElement, serialize, lightMode } from '../state/elements.js';
import { setLastTraceKey, traceScene } from '../engines/trace.js';
import { diffraction } from '../engines/pd-cavity.js';
import { pulseReport } from '../engines/pulse.js';
import { renderBenchTabs } from './tabs.js';
import { renderPanel, pins, setPins, panelClosed, setPanelClosed, vs } from './panel.js';
import { downloadFile, safeFileName, toast, updateUndoButtons, unsaved, markUnsaved } from './actions.js';
import { onPaper, requestRender, resize, sx, sy, symbolCanvas, wx, wy } from './render.js';
import { pauseAll } from './sweeps.js';
import { V3D } from './view3d.js';
import { lessonPlot } from './lesson-plot.js';
import { figureBlob, makeFigure } from '../io/figure.js';
import { dfZip } from '../../../shared/core/datafiles.js';
import { hideWelcome } from './welcome.js';

export function wireGuidedLabs(){
const $=id=>document.getElementById(id),dialog=$('labDialog'),bar=$('lessonBar');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(x,n=5)=>Number.isFinite(x)?String(+x.toPrecision(n)):'—',clone=o=>JSON.parse(JSON.stringify(o)),newId=()=>'course'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const scenes=[{"format": "jekray", "version": 1, "name": "Double-slit interference", "elements": [{"id": "eqrdn4g3", "type": "source", "name": "Laser", "x": -100, "y": 0, "angle": 0, "wavelength": 633, "colourAuto": true, "colour": "#ff4200", "width": 3, "divergence": 0, "gauss": true, "w0": 1.5, "z0": 100, "beamView": "field", "beamScale": "log", "popN": 256, "popModel": "auto", "traceRays": true, "pol": "s", "polAngle": 45, "lines": [], "rays": 41, "sweeps": {}}, {"id": "ey5y9dey", "type": "stop", "name": "Double slit", "x": 0, "y": 0, "angle": 0, "aperture": 0.1, "outer": 25.4, "shape": "double", "sep": 0.5, "pitch": 0.2, "count": 5, "offset": 0, "height": 0, "side": 1, "sweeps": {}}, {"id": "eb4fh4eu", "type": "screen", "name": "Screen", "x": 500, "y": 0, "angle": 180, "length": 40, "absorb": true, "R": null, "binWidth": 0, "binInterp": true, "mapScale": "lin", "mtfFreq": 50, "sweeps": {}}], "view": {"cx": 220, "cy": 0, "scale": 1}, "light": {"rays": false, "envelope": false, "field": true, "scale": "lin"}, "snap": 0, "library": [], "maxBounces": 40, "ghosts": false}, {"format": "jekray", "version": 1, "name": "Two-pulse time of flight", "elements": [{"id": "laser", "type": "source", "name": "Pulsed laser", "x": -180, "y": 0, "angle": 0, "wavelength": 800, "colourAuto": true, "colour": "#ff5c8a", "width": 2, "divergence": 0, "gauss": false, "w0": 0.35, "z0": 0, "beamView": "envelope", "beamScale": "lin", "popN": 256, "popModel": "auto", "traceRays": true, "pol": "s", "polAngle": 45, "lines": [], "rays": 3, "power": 0.001, "coh": 0.09523267407878018, "splitFrom": null, "splitPhase": 0, "splitPath": 0, "lineshape": "gauss", "m2": 1, "tau": 100000, "pshape": "sech2", "rep": 10, "gdd0": 0, "sweeps": {}}, {"id": "e4j38p7s", "type": "cube", "name": "50/50 cube", "x": 0, "y": 0, "angle": 0, "size": 12.7, "mode": "npbs", "reflect": 50, "reflectS": 99, "reflectP": 1, "material": {"glass": "N-BK7", "abs": 0}, "coat": {"mode": "custom", "R": 0}, "source": null, "sweeps": {}}, {"id": "ewcv39ks", "type": "mirror", "name": "Rail mirror", "x": 400, "y": 0, "angle": 180, "length": 25, "reflect": 100, "offset": 0, "k": 0, "R": null, "sweeps": {"x": {"min": 90, "max": 90.000633, "freq": 0.2, "phase": 0, "wave": "sine"}}}, {"id": "eifgt28u", "type": "mirror", "name": "Reference mirror", "x": 0, "y": 150, "angle": -90, "length": 25, "reflect": 100, "offset": 0, "k": 0, "R": null, "sweeps": {}}, {"id": "pd", "type": "detector", "name": "Fast photodiode", "x": 0, "y": -150, "angle": 90, "length": 5, "material": "si", "resp": 0.5, "gain": 50, "bandwidth": 2000000000, "dark": 1, "ampNoise": 2, "vmax": 10, "demodF": 0, "demodPhase": 0, "absorb": true, "sweeps": {}}], "view": {"cx": 220, "cy": 0, "scale": 1}, "light": {"rays": true, "envelope": false, "field": false, "scale": "lin"}, "snap": 0, "library": [], "maxBounces": 40, "ghosts": false}];
// Reconstruct normalised optical envelopes from the actual JEKray pulse branches.
// No electronic impulse response, noise model or precomputed flight times.
function flightPages(){
 const pages=[
 slide(0,'Measuring the speed of light','Split a pulse into two paths. One returns from a fixed mirror. The other travels to a movable mirror and back. A single photodiode receives both pulses.','layout'),
 slide(0,'Two peaks, one clock','Measure the time between the two peaks. A common trigger delay shifts both by the same amount, so the difference stays the same.','flight','Δt = tB − tA'),
 slide(0,'Why the distance doubles','Moving the rail mirror by Δx adds Δx on the way out and Δx on the way back. The fixed arm does not move. The slope of the delay against mirror position is twice the inverse speed.','layout','Δt = b + 2x / v'),
 slide(1,'Pulsed laser','The 800 nm source sends a 100 ps pulse every 100 ns. That interval is long enough to separate one pair of returns from the next.','pulse','A picosecond is one thousandth of a nanosecond.'),
 slide(1,'50/50 cube','The cube splits each pulse between the two arms. On the return pass it directs part of each reflection to the same photodiode.','layout'),
 slide(1,'Reference mirror','The upper mirror stays 150 mm from the cube. Its return gives the earlier peak, A. Keep this arm fixed throughout the scan.','layout'),
 slide(1,'Rail mirror','This plane mirror moves along the horizontal axis. It returns the beam along the same path under ideal normal alignment. In the physical teaching lab a corner cube makes alignment easier.','layout'),
 slide(1,'Fast photodiode','The detector receives both returns. Our teaching display uses their optical arrival times and pulse widths to show normalised envelopes. A real oscilloscope would show voltages shaped by the detector and electronics.','flight'),
 slide(2,'Build both arms','Place the cube at the centre. Put the light source on its left, the rail mirror on its right, the fixed mirror above and the diode below.','layout','','align'),
 slide(3,'Identify the returns','Use the arm switches to isolate each return. Hide the reference arm to leave peak B, then hide the rail arm to leave peak A. Restore both for timing.','flight','','isolate')
 ];
 [400,600,800,1000,1200].forEach((x,i)=>pages.push(slide(3,i?'Move the rail mirror':'Measure the peak separation',i?'Choose a new mirror position. Peak A should remain fixed. Mark the new position of peak B and record the separation.':'Click the two peaks in the timing display. Cursor A marks the reference return and B marks the longer path. The cursors sample time in 0.01 ns steps.','flight','','read',x)));
 pages.push(slide(4,'Fit all five readings','Fit delay against mirror position with a free intercept. The intercept absorbs fixed optical paths and timing offsets. A millimetre per nanosecond is one million metres per second.','analysis','m = slope in ns/mm     v = 2 × 10⁶ / m  m/s'),
 slide(5,'Speed from the slope','A 1 mm shift changes the round trip by 2 mm. The speed follows from the slope. The fit error reflects scatter from the cursor grid alone. Real timing also depends on detector bandwidth, alignment and rail calibration.','result'));
 return pages
}
function readPeaks(){
 const branches=pulseReport(piece(4))?.branches||[];
 if(branches.length!==2)return null;
 return branches.map(b=>({time:b.GD/1e6,width:b.dur/1e6,power:b.share/Math.max(...branches.map(a=>a.share))}))
}
function cursorPair(){
 const trace=readPeaks(),v=active.cursors||[];
 if(!trace||![0,1].every(i=>Number.isFinite(v[i])&&Math.abs(v[i]-trace[i].time)<.055))throw Error('Place one cursor on each peak before recording.');
 return {A:v[0],B:v[1],y:+(v[1]-v[0]).toFixed(2)}
}
function addScope(){
 const peaks=readPeaks();
 if(!peaks){right.insertAdjacentHTML('beforeend','<p>Two returns are needed. Reset the layout.</p>');return}
 const isolate=stepNow().action==='isolate',x=piece(2).x;
 if(!active.cursors||x!==active.lastX){active.cursors=[active.cursors?.[0],null];active.lastX=x}
 const a=active.cursors;
 const box=makeBox('flightScope','section');right.append(box);graphs.push(scopeGraph(peaks));
 const masks=['Reference','Rail'];
 if(!active.visible)active.visible=[true,true];
 if(!isolate)active.visible=[true,true];
 function repaint(){
  const visible=active.visible,show=v=>Number.isFinite(v)?v.toFixed(2):'—';
  const X=v=>32+v*36;
  let svg='';
  for(let j=0;j<=10;j++)svg+='<path d="M'+X(j)+' 22V179" stroke="#3a4348"/><text x="'+X(j)+'" y="199">'+j+'</text>';
  for(let j=0;j<=4;j++)svg+='<path d="M32 '+(179-j*38)+'h360" stroke="#3a4348"/>';
  peaks.forEach((p,i)=>{
   if(!visible[i])return;
   let pts='';
   for(let k=0;k<=1000;k++){
    const t=k/100,u=1.762747*(t-p.time)/p.width;
    const val=p.power/Math.cosh(u)**2;
    pts+=X(t).toFixed(2)+','+(179-138*val).toFixed(2)+' '
   }
   const col=i?'#ffb347':'#73b9ca';
   svg+='<polyline points="'+pts+'" fill="none" stroke="'+col+'" stroke-width="2.4"/>';
   if(Number.isFinite(a[i]))svg+='<path d="M'+X(a[i])+' 22V180" stroke="'+col+'" stroke-dasharray="5 4"/><text x="'+X(a[i])+'" y="17">'+(i?'B':'A')+'</text>'
  });
  box.innerHTML='<small>Fast photodiode</small><h3>Pulse timing</h3><div class="maskRow">'+(isolate?masks.map((v,j)=>'<label><input type="checkbox" data-arm="'+j+'" '+(visible[j]?'checked':'')+'> '+v+'</label>').join(''):'')+'</div>'+
  '<svg viewBox="0 0 416 231" aria-label="Normalised optical pulses versus time"><g text-anchor="middle" font-size="15" fill="#e7e3db">'+svg+'<text x="212" y="221">Time (ns)</text></g></svg>'+
  '<small>Normalised optical envelope · 10 ps grid</small>'+
  (isolate?'<p class="ft-help">Isolate A and B in turn, then restore both traces. These switches filter the display.</p>':
  '<div class="timerRow">'+[0,1].map(i=>'<button type="button" data-snap="'+i+'">'+(i?'B':'A')+' &nbsp; '+show(a[i])+' ns</button>').join('')+'</div><output data-read="pair">Δt = '+(a.every(Number.isFinite)?show(a[1]-a[0]):'—')+' ns</output><p class="ft-help">Click each peak or use A and B to centre the cursors.</p>');
  box.querySelectorAll('[data-arm]').forEach(c=>c.onchange=()=>{
   const j=+c.dataset.arm;visible[j]=c.checked;
   if(visible[0]!==visible[1])active.seen=(active.seen||0)|(visible[0]?1:2);
   say(visible[0]&&visible[1]?'Both returns visible.':visible[0]?'A is the reference return.':visible[1]?'B is the rail return.':'Show one arm at a time.');
   repaint()
  });
  if(!isolate){
   const snap=i=>{a[i]=Math.round(100*peaks[i].time)/100;repaint();say('Cursor '+(i?'B':'A')+' at '+a[i].toFixed(2)+' ns.')};
   box.querySelectorAll('[data-snap]').forEach(b=>b.onclick=()=>snap(+b.dataset.snap));
   box.querySelector('svg').onclick=ev=>{
    const rect=ev.currentTarget.getBoundingClientRect(),t=((ev.clientX-rect.left)*416/rect.width-32)/36;
    const j=Math.abs(peaks[0].time-t)<Math.abs(peaks[1].time-t)?0:1;
    if(Math.abs(peaks[j].time-t)>.4){say('Click closer to a peak.',true);return}
    snap(j)
   }
  }
 }
 repaint()
}
// the timing display as a graph to keep: the same envelopes, over the same ten nanoseconds
function scopeGraph(peaks){
 const curve=p=>Array.from({length:1001},(_,k)=>[k/100,p.power/Math.cosh(1.762747*(k/100-p.time)/p.width)**2]);
 return {name:'Pulse timing',plot:{title:'Pulse timing',x:'Time (ns)',y:'Normalised optical envelope',series:peaks.map((p,i)=>({name:i?'B, rail':'A, reference',pts:curve(p)}))}}
}
function flightLog(){
 right.insertAdjacentHTML('beforeend','<section><h3>Recorded pairs</h3><table><thead><tr><th>x (mm)</th><th>A (ns)</th><th>B (ns)</th><th>Δt (ns)</th></tr></thead><tbody>'+active.rows.map(r=>'<tr><td>'+r.L+'</td><td>'+r.A.toFixed(2)+'</td><td>'+r.B.toFixed(2)+'</td><td>'+r.y.toFixed(2)+'</td></tr>').join('')+'</tbody></table></section>')
}

const stages=['Purpose','Equipment','Layout','Procedure','Analysis','Conclusion'];
const slide=(stage,title,text,art,eq='',action='',target=null)=>({stage,title,text,art,eq,action,target});
function course(i){
 const slit=!i,bench=scenes[i],steps=[500,750,1000];
 const pages=slit?[
 slide(0,'Double-slit interference','Two narrow openings turn a single beam into a pattern of light and dark. We will see how the spacing of the bright bands changes as the screen moves away.','waves'),
 slide(0,'Why the bands appear','Light from the two slits adds as a pair of waves. When one path is a whole wavelength longer, the waves reinforce. Halfway between those conditions, they cancel.','waves','Bright bands    d sin θ = mλ'),
 slide(0,'Distance sets the scale','At small angles, the screen position of a band is approximately L sin θ. Adjacent orders differ by one wavelength in path length. Their spacing therefore grows with the screen distance L.','geometry','Δy ≈ λL / d'),
 slide(1,'Laser','A single 633 nm source illuminates both slits. Because they share the same incident wave, their relative phase stays stable.','laser','In the lab, keep direct and reflected beams away from eyes.'),
 slide(1,'Double slit','The opening width a sets the broad diffraction envelope. The centre spacing d sets the finer interference pattern. These are two settings of the existing aperture.','slit','a = 0.10 mm       d = 0.50 mm'),
 slide(1,'Screen','The Diffraction tab shows the light across the screen. The distance between the central bright band and its neighbour is one fringe spacing.','fringes','Read centre to centre, not the width of one band.'),
 slide(2,'The optical layout','The two slits sit at X = 0 mm. The laser shines from the left. The screen faces the source at X = 500 mm. All three centres lie on Y = 0 mm.','layout'),
 slide(2,'Build the optical path','Drag each instrument from the list onto its position in the diagram. The laser goes to −100 mm, the double slit to 0 mm and the screen to 500 mm.','layout','','align')
 ]:flightPages();
 if(slit){
 steps.forEach((x,k)=>pages.push(slide(3,k?'Reading '+(k+1)+' of 3':'Take the first reading',k?'Change one unlocked quantity and watch the pattern respond. For a distance scan, keep λ, d and a unchanged.':'The curves on the right come from the screen. Start with the supplied settings, then record a baseline before changing one quantity at a time.','fringes','','read',x)));
 pages.push(slide(4,'From peaks to spacing','Locate the first bright peak on either side of the centre. Their separation spans two fringes. Dividing by two gives the mean spacing near the centre.','analysis','Δy = (y₊₁ − y₋₁) / 2'));
 pages.push(slide(5,'What sets the spacing','At small angles, increasing λ or L spreads the bands apart. Increasing d brings them closer. The slit width a sets the envelope and can shift the peaks slightly from λL/d.','result'));
 }
 return configured({format:'jeklab',version:5,id:slit?'slits15':'light15',kind:slit?'slits':'flight',title:pages[0].title,bench,pages});
}
function kit(l){
 return l.bench.elements.filter(e=>!e.suppressed&&e.type!=='draw'&&e.type!=='stl'&&(!l.bench.tab||!e.bench||e.bench===l.bench.tab))
}
function optionsFor(l){
 const list=[],pins=[],slit=l.kind==='slits',custom=l.kind==='custom';
 for(const [n,e] of kit(l).entries()){
  const add=(path,name,unit,min,max,step)=>{
   const v=getPath(e,path);
   if(!Number.isFinite(v))return;
   list.push({n,key:n+'.'+path,path,name,unit,min:Math.min(v,min),max:Math.max(v,max),step,v})
  };
  const pin=(type,name)=>pins.push({key:n+'.'+type,n,type,name});
  if(e.type==='source'&&!e.mmw&&l.kind!=='flight'){
   add('wavelength','Wavelength λ','nm',380,850,1);
   if(custom){
    add('power','Optical power P','mW',0,100,0.1);
    if(e.gauss)add('w0','Waist radius w₀','mm',.01,10,.01);
    else add('width','Beam width','mm',.01,20,.01);
    add('divergence','Divergence θ','°',-30,30,.1);
    if(e.tau>0)add('tau','Pulse duration τ','fs',10,2000,1);
    add('polAngle','Polarisation angle','°',0,180,1)
   }
  }
  if(e.type==='stop'){
   if(e.shape==='double')add('sep','Slit separation d','mm',.25,.9,.01);
   add('aperture',e.shape==='double'?'Slit width a':'Aperture width','mm',.04,e.shape==='double'?.20:20,.005)
  }
  if(e.type==='screen'){
   if(!custom)add('x','Screen distance L','mm',slit?350:100,slit?1000:900,1);
   if(l.bench.light?.field){
    pin('map','Diffraction · Irradiance');pin('psf','Diffraction · Profiles');
    pin('phase','Diffraction · Phase');pin('mtf','Diffraction · MTF');
   }
   if(kit(l).some(r=>r.tau>0))pin('delay','Pulse · Delay');
   if(slit)pin('gap','Fringe spacing Δy');
   pin('power','Screen power');pin('centroid','Beam centroid');pin('rms','RMS width')
  }
  if(l.kind==='flight'&&n===2)add('x','Rail position x','mm',400,1200,1);
  if(l.kind==='flight'&&n===4){pin('scope','Pulse timing');pin('log','Recorded pairs')}
  else if(e.type==='detector'){pin('mw','Optical power');pin('V','Output voltage')}
  if(custom){
   add('x','Position x','mm',e.x-100,e.x+100,.1);add('y','Position y','mm',e.y-100,e.y+100,.1);
   add('angle','Rotation θ','°',-180,180,.1);
   if(['polariser','waveplate'].includes(e.type))add('axis','Axis angle α','°',0,180,.5);
   if(e.type==='lens'){
    add('diameter','Lens diameter D','mm',1,100,.1);
    (e.surfaces||[]).forEach((r,i)=>{if(r.R)add('surfaces.'+i+'.R','Radius R'+(i+1),'mm',r.R<0?-500:1,r.R<0?-1:500,.1)})
   }
   if(e.type==='mirror')add('reflect','Reflectance','%',0,100,.1);
   if(e.type==='grating')add('density','Groove density','lines/mm',1,2400,1)
  }
 }
 return {list,pins}
}
// Placement, the teacher's choice for a lab of their own. 'set': each part has a marked place. 'free': the student chooses
// where each part goes and which way it faces, and may move and turn it for the rest of the lab. What is checked is then the
// light: each screen and detector must get at least a tenth of what it gets in the teacher's own layout (l.light).
const LIGHT_SHARE=.1,free=()=>active.lab.placement==='free';
const lightOn=e=>{const v=e.type==='screen'?screenStats(e)?.mw:e.type==='detector'?detectorReading(e)?.mw:null;return Number.isFinite(v)?v:0};
const PLACE_TEXT={set:'Use the diagram to place each instrument on the bench. Each marker corresponds to one of the supplied parts.',free:'Decide where each instrument belongs, then place it on the bench and turn it to face the right way. The light has to reach every screen and detector.'};
function configured(l){
 const {list,pins}=optionsFor(l);
 l.controls=list.filter(c=>l.kind==='slits'||l.kind==='flight'&&c.path==='x').map(({key,min,max})=>({key,min,max}));
 l.pinned=l.kind==='custom'?pins.slice(0,1).map(p=>p.key):pins.filter(p=>['map','psf','delay','scope','log'].includes(p.type)).map(p=>p.key);
 return l
}
function chosen(l){
 const {list,pins}=optionsFor(l);
 return {controls:list.filter(c=>l.controls.some(x=>x.key===c.key)).map(c=>{const {min,max}=l.controls.find(x=>x.key===c.key);return {...c,min,max}}),pins:pins.filter(p=>l.pinned.includes(p.key))}
}
function validateSettings(l){
 const {list,pins}=optionsFor(l);
 if(!Array.isArray(l.controls)||!Array.isArray(l.pinned)||!kit(l).length||l.pinned.some(id=>!pins.some(p=>p.key===id)))throw Error('Check the instruments and readouts.');
 for(const x of l.controls){
  const c=list.find(r=>r.key===x.key);
  if(!c||!Number.isFinite(x.min)||!Number.isFinite(x.max)||x.min>=x.max||x.min>c.v||x.max<c.v||x.min<c.min||x.max>c.max)throw Error('Choose a range within the limits that includes the initial value for '+(c?.name||'each control')+'.')
 }
 if(l.kind==='flight'&&(!l.pinned.includes('4.scope')||!l.controls.some(x=>x.key==='2.x'&&x.max-x.min>=40)))throw Error('Keep Pulse timing and a mirror range of at least 40 mm for five distinct readings.');
 const actions=l.pages.filter(p=>p.action).map(p=>p.action);
 if(actions[0]!=='align'||actions.filter(a=>a==='align').length!==1)throw Error('The layout slide must come before the practical.');
 if(l.kind==='custom'&&actions.some(a=>!['align','practice'].includes(a)))throw Error('Invalid practical.');
 if(l.kind!=='custom'&&(!l.controls.length||l.kind==='flight'&&!l.controls.some(c=>c.key==='2.x')))throw Error('This experiment needs '+(l.kind==='flight'?'the rail mirror position.':'at least one adjustable quantity.'));
}
function settingsPage(){
 reset();
 const l=editState.lab,{list,pins}=optionsFor(l),parts=kit(l);
 const form=parts.map((e,n)=>{
  const inputs=list.filter(c=>c.n===n).map(c=>{
   const x=l.controls.find(x=>x.key===c.key);
   return '<div class="allow"><label><input type="checkbox" data-switch="'+c.key+'" '+(x?'checked':'')+'>'+esc(c.name)+' · '+esc(c.unit)+'</label>'+(x?['min','max'].map(k=>'<label>'+k+'<input type="number" step="any" min="'+c.min+'" max="'+c.max+'" data-limit="'+c.key+'" data-end="'+k+'" value="'+x[k]+'"></label>').join(''):'')+'</div>'
  }).join('');
  const outputs=pins.filter(p=>p.n===n).map(p=>'<label><input type="checkbox" data-pin="'+p.key+'" '+(l.pinned.includes(p.key)?'checked':'')+'>'+esc(p.name)+'</label>').join('');
  return '<article><h3>'+esc(e.name||e.type)+'</h3><div>'+ (inputs||'Fixed settings')+'</div><div>'+ (outputs||'—')+'</div></article>'
 }).join('');
 const where=l.kind==='custom'?'<label class="where">Placing the parts<select data-place><option value="set">Marked places: each part has its own spot</option><option value="free" '+(l.placement==='free'?'selected':'')+'>Free: students choose where parts go and how they face</option></select></label>':'';
 openCard('author settings','<header><strong>Student settings</strong><span class="grow"></span>'+btn('Reset defaults',()=>{configured(l);editState.dirty=true;settingsPage()})+'</header><section>'+where+'<label class="where"><input type="checkbox" data-sweeps '+(l.sweeps===false?'':'checked')+'>Students can sweep a setting and plot the number readouts you tick</label><small>Students place each instrument on your layout. Only checked controls can be changed. Keep the starting value inside each range.</small><article class="legend"><b>Equipment</b><b>Left · Adjustable quantities</b><b>Right · Pinned readouts</b></article>'+form+'</section><div class="glfoot"><span class="grow"></span>'+next('Done',()=>{validateSettings(l);settingsDone()})+'</div>');
 dialog.querySelector('[data-sweeps]').onchange=ev=>{l.sweeps=ev.target.checked;editState.dirty=true};
 const place=dialog.querySelector('[data-place]');
 if(place)place.onchange=()=>{
  const p=l.pages.find(q=>q.action==='align');if(p&&p.text===PLACE_TEXT[l.placement||'set'])p.text=PLACE_TEXT[place.value];
  l.placement=place.value;editState.dirty=true
 };
 dialog.querySelectorAll('[data-limit]').forEach(i=>i.oninput=()=>{l.controls.find(x=>x.key===i.dataset.limit)[i.dataset.end]=i.valueAsNumber;editState.dirty=true});
 dialog.querySelectorAll('[data-switch],[data-pin]').forEach(i=>i.onchange=()=>{
  const k=i.dataset.switch||i.dataset.pin;
  if(i.dataset.pin)l.pinned=i.checked?l.pinned.concat(k):l.pinned.filter(a=>a!==k);
  else{
   const {key,min,max}=list.find(c=>c.key===k);
   l.controls=i.checked?l.controls.concat({key,min,max}):l.controls.filter(c=>c.key!==key)
  }
  const y=dialog.querySelector('section').scrollTop;editState.dirty=true;settingsPage();dialog.querySelector('section').scrollTop=y
 })
}

const examples=[course(0),course(1)];
let active=null,editState=null,preview=false,original=null,db=null,myLabs=null,callbacks=[],view='',working=false;
const stepNow=()=>active.lab.pages[active.i],screen=()=>project.elements.find(e=>e.type==='screen'&&e.id===active.lab.bench.elements.at(-1).id);
function btn(label,fn,cl='',attr=''){
 const k=callbacks.push(fn)-1;
 return '<button type="button" data-gl="'+k+'" class="rt-btn '+cl+'" '+attr+'>'+esc(label)+'</button>'
}
const next=(label,fn)=>btn(label,fn,'action');
const closeBtn=fn=>btn('×',fn,'close','aria-label="Close"');
const reset=()=>{callbacks=[]};
function errorMsg(m){const q=dialog.open?dialog.querySelector('.error'):bar.querySelector('.instruction');if(q){q.textContent=m;q.classList.add('problem')}else toast(m,true)}
function openCard(mode,html){
 view=mode;bar.hidden=true;dialog.className='rt-dialog gl '+mode;
 dialog.innerHTML=html+'<div class="error" role="status"></div>';
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;dialog.querySelector('.action')?.focus({preventScroll:true})
}
for(const el of [dialog,bar])el.addEventListener('click',async e=>{
 const b=e.target.closest('[data-gl]');if(!b||working)return;
 e.stopPropagation();try{const fn=callbacks[+b.dataset.gl];if(fn)await fn()}catch(err){errorMsg(err.message)}
});
dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss()});
dialog.addEventListener('keydown',e=>{
 e.stopPropagation();if(view!=='deck'||e.altKey||e.ctrlKey||e.metaKey)return;
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();if(e.repeat)return;if(e.key==='ArrowLeft')back();else proceed()}
});
function dismiss(){if(active)end();else if(view==='settings')settingsDone();else if(editState)closeEdit();else dialog.close()}
function cat(){return '<img class="cat" src="/jek/assets/img/photon-education.svg" alt="">'}

function choose(ext,fn){const i=document.createElement('input');i.type='file';i.accept=ext;i.onchange=async()=>{try{const f=i.files[0];if(f){if(f.size>16000000)throw Error('Select a smaller file.');await fn(f)}}catch(e){errorMsg(e.message)}};i.click()}
function pdf(l){let s=atob(l.pdf),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);const url=URL.createObjectURL(new Blob([a],{type:'application/pdf'}));window.open(url,'_blank','noopener');setTimeout(()=>URL.revokeObjectURL(url),180000)}

function art(key,l,p={}){
 if(!key||key==='none')return '';
 const slit=l.kind==='slits',values=active?.rows||[];
 const wrap=(svg,caption='')=>'<figure><svg viewBox="0 0 500 320" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+esc(caption)+'">'+svg+'</svg>'+(caption?'<figcaption>'+esc(caption)+'</figcaption>':'')+'</figure>';
 const text=(x,y,t,size=16,fill='var(--jek-ink)',anchor='middle')=>'<text x="'+x+'" y="'+y+'" fill="'+fill+'" text-anchor="'+anchor+'" font-size="'+size+'">'+esc(t)+'</text>';
 const path=(d,col='var(--gl-line)',w=2,more='')=>'<path d="'+d+'" fill="none" stroke="'+col+'" stroke-width="'+w+'" '+more+'/>';
 const line=(x,y,X,Y,c,w,more)=>path('M'+x+' '+y+'L'+X+' '+Y,c,w,more);
 const dot=(x,y,c='var(--gl-line)',r=5)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>';
 const teal='var(--gl-line)',orange='var(--gl-warm)',dark='var(--jek-ink)',grey='var(--jek-line-2)',dash='stroke-dasharray="5 6"';
 const laser=(x,y)=>'<g transform="translate('+x+' '+y+')"><rect x="-78" y="-11" width="78" height="22" rx="2" fill="#586b71"/><path d="M-72 -7H-4" stroke="#a3b3b7" stroke-width="3"/><path d="M-5 -12V12" stroke="#33494d" stroke-width="6"/></g>';
 const apert=(x,y)=>path('M'+x+' '+(y-77)+'v44m0 14v38m0 14v44',dark,9);
 let s='';
 if(l.kind==='flight'&&key==='layout'){
  s+=laser(105,156)+line(105,156,447,156,orange,3)+line(203,56,203,253,teal,3);
  s+='<rect x="186" y="139" width="34" height="34" fill="var(--jek-sky)" fill-opacity=".45" stroke="var(--jek-ink)"/>'+path('M186 173L220 139',teal,3);
  s+=path('M172 52H234M448 125V187M175 255H231',dark,9);
  s+=text(64,119,'Laser')+text(164,202,'50/50 cube')+text(203,27,'Reference mirror')+text(220,98,'150 mm',15,teal,'start');
  s+=text(399,102,'Rail mirror')+text(202,296,'Fast photodiode')+path('M228 208v9H448v-9',teal)+text(352,244,'x = 400 mm',17,teal);
  return wrap(s,'Top view · Both pulses return to the cube')
 }
 if(key==='layout'){
  if(l.kind==='custom'){
   const es=kit(l),xx=es.map(e=>e.x),yy=es.map(e=>e.y),L=Math.min(...xx),R=Math.max(...xx),B=Math.min(...yy),T=Math.max(...yy),k=Math.min(350/(R-L||1),180/(T-B||1));
   es.forEach((e,i)=>{const x=250+(e.x-(L+R)/2)*k,y=150-(e.y-(B+T)/2)*k;s+=dot(x,y,teal,9)+text(x,y+4,i+1,12,'var(--jek-panel)')+text(x,y+(i%2?-18:27),e.name||e.type,13)});
   return wrap(s,'Top view · '+es.length+(es.length===1?' part':' parts'))
  }
  const X=p.target||l.bench.elements.at(-1).x,x=slit?200:114;
  s+=(slit?'<path d="M110 141L200 118V182L110 159Z" fill="var(--gl-warm)" opacity=".18"/>'+path('M110 143L200 124M110 157L200 176',orange,1.5):line(110,150,426,150,orange,3))+laser(110,150)+(slit?apert(x,150):'')+path('M426 78V222',dark,11);
  s+=text(68,110,slit?'Laser':'Pulsed laser')+text(68,202,slit?'−100 mm':'0 mm');
  if(slit)s+=text(x,53,'Double slit')+text(x,251,'0 mm')+path('M426 100L200 124L426 150L200 176L426 200M200 124L426 200M200 176L426 100',orange,1.4);
  s+=text(422,55,'Screen')+text(422,251,X+' mm')+path('M'+x+' 268v12H426v-12',teal)+text((x+426)/2,306,'L = '+X+' mm',17,teal);
  return wrap(s,'Top view · Y = 0 mm · Not to scale')
 }
 if(key==='waves'||key==='slit'){
  if(key==='slit')return wrap(path('M118 28V92M118 116V204M118 228V292',dark,26)+path('M161 92h20v24h-20M263 104h20v112h-20',teal)+path('M96 104H300M96 216H300',grey,1,dash)+text(202,84,'a = 0.10 mm',17,teal)+text(302,166,'d = 0.50 mm',18,teal,'start'),'Two openings in one aperture')
  for(let x=12;x<145;x+=22)s+=line(x,30,x,290,teal,2);
  s+='<defs><clipPath id="glClip"><rect x="150" y="24" width="297" height="272"/></clipPath></defs><g clip-path="url(#glClip)">';
  for(const y of [120,200])for(let r=12;r<385;r+=22)s+=path('M145 '+(y-r)+'a'+r+' '+r+' 0 0 1 0 '+(2*r),y===120?teal:'var(--jek-sky)',1.7);
  s+='</g>'+path('M145 24V112M145 128V192M145 208V296',dark,8);
  for(let i=-135;i<=135;i++)s+=line(455,160+i,477,160+i,orange,1.6,'opacity="'+Math.cos(Math.PI*(Math.hypot(310,i-40)-Math.hypot(310,i+40))/22)**2+'"');
  return wrap(s,'One wavefront · Two openings · Bright and dark bands')
 }
 if(key==='geometry'){
  s+=line(64,45,64,260,dark,5)+line(435,28,435,262,dark,5)+path('M64 150H435',grey,1.4,dash)+path('M64 130L435 52L64 170',orange,2)+path('M64 150L435 52',teal,2)+dot(435,52,orange,6)+path('M64 273v10H435v-10',teal)+text(249,306,'L')+text(461,105,'y')+path('M446 52h6V150h-6',dark,1.5)+text(37,156,'d')+text(213,144,'θ',20,teal)+dot(64,130,orange)+dot(64,170,orange);
  return wrap(s,'Path difference ≈ d sin θ')
 }
 if(key==='laser'){
  s+=path('M188 159H463',orange,7)+'<g transform="translate(-50 -160) scale(2)">'+laser(119,160)+'</g>';
  for(let x=218;x<460;x+=24)s+=line(x,120,x,200,teal,1.8);
  return wrap(s+text(341,93,'633 nm',23,teal),'Parallel wavefronts at the slits')
 }
 if(key==='fringes'){
  for(let i=0;i<=440;i++){
   const u=(i-220)/40,q=Math.PI*u/5,v=Math.cos(Math.PI*u)**2*(q?Math.sin(q)/q:1)**2;
   s+=line(30+i,50,30+i,105,orange,1.4,'opacity="'+v+'"');
   s+=line(30+i,252,30+i,252-113*v,teal,1.2)
  }
  return wrap(s+path('M250 43V30H290V43',dark)+text(270,22,'Δy')+text(250,285,'Position on screen'),'Illustration · Intensity across the screen')
 }
 if(key==='flight'||key==='pulse'){
  const single=key==='pulse';
  for(let i=0;i<(single?1:2);i++){
   const y=single?209:135+i*130,c=single?250:i?354:161,f=single?44:18;
   s+=line(38,y,465,y,grey,1.5)+text(c,y-(single?113:92),single?'100 ps pulse':i?'Later arrival':'Earlier arrival',17,teal);
   let d='';
   for(let x=40;x<464;x++){const a=Math.exp(-.5*((x-c)/f)**2);d+=(x===40?'M':'L')+x+' '+(y-(single?89:70)*a)}
   s+=path(d,i?orange:teal,3)
  }
  return wrap(s+text(252,302,'Time →'),single?'Pulse envelope · Schematic':'A · reference return     B · rail return')
 }
 if(!values.length)return '';
 if(l.kind==='flight'&&['analysis','result'].includes(key)){
  const fit=fitDelays(values);
  if(!fit)return '';
  const {m,b,v,res}=fit;
  if(key==='result')return wrap(text(250,75,'Speed from your cursor readings',20,teal)+text(250,147,fmt(v/1e8,4)+' × 10⁸ m/s',39,dark)+text(250,202,'Slope  '+fmt(m*1000,5)+' ps/mm',20,teal)+text(250,251,'Fit SE on speed  '+fmt(fit.sv/1e6,3)+' × 10⁶ m/s',18,dark),'Simulated free-space propagation');
  const X=x=>65+395*x/1250,Y=t=>233-178*t/7.6;
  s+=text(58,27,'Peak separation Δt (ns)',17,teal,'start')+path('M65 46V233H470',grey,1.5);
  for(let t=0;t<=7;t+=2)s+=text(45,Y(t)+4,t,14)+line(65,Y(t),460,Y(t),grey,1,dash);
  for(let x=0;x<=1200;x+=200)s+=text(X(x),255,x,14);
  s+=line(X(350),Y(350*m+b),X(1200),Y(1200*m+b),orange,2.5);
  for(const r of values)s+=dot(X(r.L),Y(r.y));
  return wrap(s+text(258,282,'Rail position x (mm)',15)+text(255,309,'Δt = '+fmt(m,5)+' x '+(b<0?'−':'+')+' '+fmt(Math.abs(b),4),17,teal),'Least-squares fit · Free intercept')
 }
 if(key==='result'){
  const a=values[0],z=values.at(-1);
  return wrap(text(250,100,'Fringe spacing',19,teal)+text(250,174,fmt(a.y,3)+' → '+fmt(z.y,4)+' mm',37,dark)+text(250,223,'First and last readings',18,teal),slit?'Measured on the simulated screen':'Simulated free-space propagation')
 }
 if(key==='analysis'){
  if(slit){
   s+=text(18,35,'Measured and ideal spacing',20,dark,'start');
   const columns=[['λ',40,'nm'],['d',110,'mm'],['a',180,'mm'],['L',250,'mm'],['Δy',345,'mm'],['λL/d',445,'mm']];
   for(const [label,x,u] of columns)s+=text(x,85,label,19,teal)+text(x,107,u,14,'var(--jek-ink-soft)');
   values.forEach((r,i)=>{
    const y=145+i*60;
    s+=line(8,y-25,492,y-25,'var(--jek-line)',1);
    [r.nm,r.d,r.a,r.L,r.y,r.ideal].forEach((val,j)=>s+=text(columns[j][1],y+8,fmt(val,j<4?5:4),17,j===4?teal:dark))
   });
   return wrap(s,'Δy from JEKray · λL/d from the small-angle model')
  }
 }
 return ''
}
// ---- What a student takes away for their report: readings, sweeps, graphs, the setup. Theirs, account or not (owner,
// 31 Dec 2026); nothing is handed in through JEKray.
const UNITS={gap:'mm',delay:'ns',mw:'mW',V:'V',power:'mW',centroid:'mm',rms:'mm'};
function numberOf(e,k){
 let v=null;
 try{v=k==='gap'?fringeSpacing(diffraction(e)?.cutX)?.y:k==='delay'?delay(e):k==='mw'||k==='V'?detectorReading(e)?.[k]:screenStats(e)?.[k==='power'?'mw':k]}catch{}
 return Number.isFinite(v)?v:null
}
// the readouts that are one number: those the teacher shows, and the double slit's spacing, which is what it is about
const numbers=l=>optionsFor(l).pins.filter(p=>UNITS[p.type]&&(l.pinned.includes(p.key)||l.kind==='slits'&&p.type==='gap'));
const partName=n=>caption(kit(active.lab)[n]),colOf=(n,name,unit)=>(name.startsWith(partName(n))?'':partName(n)+' ')+name+' ('+unit+')';
const baseName=()=>safeFileName(active.lab.title+(active.who?.name?' - '+active.who.name:''));
function takeAway(name,data,type){downloadFile(name,data instanceof Blob?data:new Blob([data],{type}))}
const csvOf=(head,rows,at)=>{const w=active.who||{};return lessonCsv([['name','student_number','group','lab','recorded',...head],...rows.map((r,i)=>[w.name||'',w.number||'',w.group||'',active.lab.title,at(i)||'',...r.map(v=>v??'')])])};
const pngOf=cv=>new Promise((ok,no)=>cv.toBlob(b=>b?ok(b):no(Error('The graph could not be saved here.')),'image/png'));
// what a student may change, and with free placement where each part is too
function settingsOf(l){
 const list=chosen(l).controls.map(c=>({n:c.n,path:c.path,name:c.name,unit:c.unit}));
 if(l.placement==='free')for(const [n] of kit(l).entries())for(const [path,name,unit] of [['x','Position x','mm'],['y','Position y','mm'],['angle','Rotation θ','°']])if(!list.some(c=>c.n===n&&c.path===path))list.push({n,path,name,unit});
 return list
}
const noteCols=l=>[...settingsOf(l),...numbers(l).map(p=>({n:p.n,name:p.name,unit:UNITS[p.type]}))].map(c=>colOf(c.n,c.name,c.unit));
function noteReading(){
 if(pending)refreshReadings();
 const l=active.lab,row=[...settingsOf(l).map(c=>getPath(piece(c.n),c.path)),...numbers(l).map(p=>numberOf(piece(p.n),p.type))];
 if(active.notes.length>=500)throw Error('That is 500 readings. Download them and clear some first.');
 active.notes.push({at:new Date().toISOString(),v:row});active.fresh=true;persist();
 say('Reading '+active.notes.length+' noted. It is in My results.')
}
const sweepGraph=(s,j)=>({title:s.reads[j]+' against '+s.name,x:s.name,y:s.reads[j],series:[{name:s.reads[j],pts:s.rows.map(r=>[r[0],r[j+1]])}]});
function readingsGraph(){
 const {lab,rows}=active,pts=rows.map(r=>[r.L,r.y]).sort((a,b)=>a[0]-b[0]);
 if(lab.kind==='slits')return {title:'Fringe spacing against screen distance',x:'Screen distance L (mm)',y:'Fringe spacing Δy (mm)',series:[{name:'Measured',pts,dots:true},{name:'λL/d',pts:rows.map(r=>[r.L,r.ideal]).sort((a,b)=>a[0]-b[0]),dash:true}]};
 const f=fitDelays(rows);
 return {title:'Delay against mirror position',x:'Mirror position x (mm)',y:'Delay Δt (ns)',series:[{name:'Measured',pts,dots:true},...(f?[{name:'Straight-line fit',pts:pts.map(q=>[q[0],f.m*q[0]+f.b]),dash:true}]:[])]}
}
function readingsCsv(){
 const {lab,rows}=active,slit=lab.kind==='slits',fit=slit?null:fitDelays(rows)||{};
 const head=slit?['L_mm','left_peak_mm','right_peak_mm','spacing_mm','ideal_mm','wavelength_nm','separation_mm','width_mm']:['mirror_x_mm','reference_A_ns','rail_B_ns','delta_t_ns','fit_ns','residual_ns','slope_ns_per_mm','intercept_ns','speed_m_per_s','slope_se_ns_per_mm','speed_se_m_per_s'];
 return csvOf(head,rows.map(r=>slit?[r.L,r.left,r.right,r.y,r.ideal,r.nm,r.d,r.a]:[r.L,r.A,r.B,r.y,fit.m*r.L+fit.b,r.y-fit.m*r.L-fit.b,fit.m,fit.b,fit.v,fit.se,fit.sv]),i=>rows[i].at)
}
function setupCsv(){
 const l=active.lab,list=optionsFor(l).list.map(c=>[partName(c.n),c.name,getPath(piece(c.n),c.path),c.unit]);
 for(const [n] of kit(l).entries())for(const [k,w,u] of [['x','Position x','mm'],['y','Position y','mm'],['angle','Rotation θ','°']])if(!optionsFor(l).list.some(c=>c.n===n&&c.path===k))list.push([partName(n),w,piece(n)[k],u]);
 return lessonCsv([['part','setting','value','unit'],...list])
}
// everything there is to take, each with the files it comes as; made only when asked for
let graphs=[];
const graphPng=g=>pngOf(g.plot?lessonPlot(g.plot):onPaper(()=>{
 const cv=document.createElement('canvas'),c=document.createElement('canvas');cv._dpr=4;g.paint(cv);
 c.width=cv.width;c.height=cv.height;const q=c.getContext('2d');q.fillStyle='#fff';q.fillRect(0,0,c.width,c.height);q.drawImage(cv,0,0);return c
}));
const graphCsv=g=>{const D=g.plot?{cols:[g.plot.x,...g.plot.series.map(s=>s.name)],rows:g.plot.series[0].pts.map((q,i)=>[q[0],...g.plot.series.map(s=>s.pts[i][1])])}:g.cv._csv;return lessonCsv([D.cols,...(typeof D.rows==='function'?D.rows():D.rows)])};
function results(){
 const {lab,rows,notes,sweeps}=active,csv=(name,make)=>({as:'CSV',name:name+'.csv',type:'text/csv',make}),png=(name,make,as='PNG')=>({as,name:name+'.png',make}),out=[],n=(k,w)=>k+' '+w+(k===1?'':'s');
 if(rows.length)out.push({what:'Readings from the steps',about:n(rows.length,'reading'),files:[csv('Readings',readingsCsv),png('Readings',()=>pngOf(lessonPlot(readingsGraph())))]});
 if(notes.length)out.push({what:'Readings you noted',about:n(notes.length,'reading'),files:[csv('Noted readings',()=>csvOf(noteCols(lab),notes.map(r=>r.v),i=>notes[i].at))],drop:()=>{active.notes=[]}});
 sweeps.forEach((s,i)=>{
  const name='Sweep '+(i+1)+' '+safeFileName(s.name.replace(/ \([^)]*\)$/,''));
  out.push({what:'Sweep of '+s.name,about:n(s.rows.length,'point'),files:[csv(name,()=>csvOf([s.name,...s.reads],s.rows,()=>s.at)),...s.reads.map((r,j)=>png(name+(s.reads.length>1?' - '+safeFileName(r.replace(/ \([^)]*\)$/,'')):''),()=>pngOf(lessonPlot(sweepGraph(s,j))),s.reads.length>1?'PNG '+(j+1):'PNG'))],drop:()=>{sweeps.splice(i,1)}})
 });
 if(active.prepared&&!remaining()){
  for(const g of graphs)out.push({what:g.name,about:'as the bench is now',files:[...(g.plot||g.cv._csv?[csv(safeFileName(g.name),()=>graphCsv(g))]:[]),png(safeFileName(g.name),()=>graphPng(g))]});
  out.push({what:'The setup',about:'as the bench is now',files:[csv('Setup',setupCsv),png('Setup',()=>figureBlob(makeFigure('journal',{width:174,fmt:'png'})))]})
 }
 return out
}
async function takeOne(f){try{takeAway(baseName()+' - '+f.name,await f.make(),f.type)}catch(e){errorMsg(e.message)}}
async function takeAll(){
 const base=baseName(),files=[];
 try{
  for(const r of results())for(const f of r.files){const d=await f.make();if(!active)return;files.push({name:base+'/'+f.name,data:typeof d==='string'?d:new Uint8Array(await d.arrayBuffer())})}
  takeAway(base+'.zip',await dfZip(files),'application/zip');if(active)active.fresh=false
 }catch(e){errorMsg(e.message)}
}
function resultsPage(){
 stopSweep();if(pending)refreshReadings();cancelPending();reset();
 const list=results();
 openCard('results','<header>'+cat()+'<div><strong>My results</strong><small>'+esc(active.lab.title)+'</small></div><span class="grow"></span>'+closeBtn(present)+'</header><section><p>Download what you need for your report. Your results are kept in this browser until you finish the lab.</p>'+
 (list.length?'<div class="takes">'+list.map(r=>'<div><b>'+esc(r.what)+'</b><small>'+esc(r.about)+'</small><span>'+r.files.map(f=>btn(f.as,()=>takeOne(f),'quiet','aria-label="'+esc(r.what+', '+f.as)+'"')).join('')+(r.drop?btn('Clear',()=>{r.drop();persist();resultsPage()},'quiet','aria-label="'+esc('Clear '+r.what)+'"'):'')+'</span></div>').join('')+'</div>':'<p>Nothing yet. Place the parts and take a reading first.</p>')+'</section><div class="glfoot">'+btn('← Back',present)+'<span class="grow"></span>'+(list.length?next('Download all (.zip)',takeAll):'')+'</div>')
}
// ---- A sweep: one setting stepped across its range, every number read at each step from the bench traced there
const SWEEPS_KEPT=20;
function stopSweep(){const r=active?.run;if(!r)return;active.run=null;setParam(r.e,r.path,r.was);left.querySelectorAll(':scope>:not(.sweep)').forEach(x=>{x.inert=false})}
async function runSweep(c,from,to,count){
 const l=active.lab,reads=numbers(l),e=piece(c.n),mine=active;
 if(![from,to].every(v=>Number.isFinite(v)&&v>=c.min&&v<=c.max)||from===to)throw Error('Sweep '+c.name+' between two values from '+c.min+' to '+c.max+' '+c.unit+'.');
 if(!Number.isInteger(count)||count<2||count>201)throw Error('Choose from 2 to 201 points.');
 if(active.sweeps.length>=SWEEPS_KEPT)throw Error('That is '+SWEEPS_KEPT+' sweeps. Clear some in My results first.');
 cancelPending();const run=active.run={e,path:c.path,was:getPath(e,c.path)},rows=[];
 left.querySelectorAll(':scope>:not(.sweep)').forEach(x=>{x.inert=true});
 const go=left.querySelector('.sweep button');go.textContent='Stop';
 for(let i=0;i<count&&active===mine&&active.run===run;i++){
  setParam(e,c.path,from+(to-from)*i/(count-1));setLastTraceKey(null);traceScene();requestRender();
  rows.push([getPath(e,c.path),...reads.map(p=>numberOf(piece(p.n),p.type))]);
  say('Sweeping '+c.name+': '+(i+1)+' of '+count);await new Promise(r=>setTimeout(r,0))
 }
 if(active!==mine)return;
 const done=active.run===run;stopSweep();
 if(done){active.sweeps.push({name:colOf(c.n,c.name,c.unit),reads:reads.map(p=>colOf(p.n,p.name,UNITS[p.type])),rows,at:new Date().toISOString()});active.fresh=true}
 persist();if(!studentOn())return;
 controlsPanel();refreshReadings();say(done?'Sweep done. The graph is on the right, and in My results.':'Sweep stopped.')
}
const canSweep=()=>active.lab.sweeps!==false&&numbers(active.lab).length>0&&chosen(active.lab).controls.length>0;
function sweepPanel(){
 if(!canSweep())return;
 const list=chosen(active.lab).controls,box=makeBox('','section');box.removeAttribute('id');box.className='sweep';
 box.innerHTML='<h3>Sweep</h3><select aria-label="Setting to sweep">'+list.map((c,i)=>'<option value="'+i+'">'+esc(partName(c.n)+' · '+c.name)+'</option>').join('')+'</select><div class="pose">'+[['from','From'],['to','To'],['count','Points']].map(([k,w])=>'<label>'+w+'<input type="number" step="any" data-sweep="'+k+'"></label>').join('')+'</div><button type="button">Run sweep</button>';
 const pick=box.querySelector('select'),at=k=>box.querySelector('[data-sweep='+k+']'),keep=active.sweepAt;
 const fill=()=>{const c=list[+pick.value];at('from').value=c.min;at('to').value=c.max};
 pick.onchange=fill;at('count').value=keep?.count||21;
 if(keep&&list[keep.i]){pick.value=keep.i;at('from').value=keep.from;at('to').value=keep.to}else fill();
 box.querySelector('button').onclick=()=>{
  if(active.run){stopSweep();return}
  const from=at('from').valueAsNumber,to=at('to').valueAsNumber,count=at('count').valueAsNumber;active.sweepAt={i:+pick.value,from,to,count};
  runSweep(list[+pick.value],from,to,count).catch(e=>say(e.message,true))
 };
 const before=left.querySelector('.gl-clear');if(before)before.after(box);else left.append(box)
}
// the graphs of the last sweep, over the readouts, and the buttons that save a graph
function saveRow(files){const r=makeBox('','div');r.removeAttribute('id');r.className='saves';for(const f of files){const b=document.createElement('button');b.type='button';b.textContent=f.as;b.setAttribute('aria-label','Save '+f.name);b.onclick=()=>takeOne(f);r.append(b)}return r}
function sweepShown(){
 const s=active.sweeps.at(-1);if(!s||!canSweep())return;
 const box=makeBox('','section');box.removeAttribute('id');box.innerHTML='<small>Last sweep</small><h3>'+esc(s.name)+'</h3>';
 s.reads.forEach((r,j)=>{const cv=lessonPlot({...sweepGraph(s,j),title:''},{w:300,h:200,k:Math.max(2,window.devicePixelRatio||1),paper:false});cv.setAttribute('role','img');cv.setAttribute('aria-label',r+' against '+s.name);box.append(cv)});
 box.append(saveRow(results().find(r=>r.what==='Sweep of '+s.name&&r.files[0].name.startsWith('Sweep '+active.sweeps.length+' ')).files));right.append(box)
}

function library(){
 hideWelcome();if(active){present();return}if(teacher){teacherAction('slides');return}if(editState){editor();return}
 reset();const mine=account?.teacher||myLabs?.length;
 openCard('library','<header><b>JEKray</b>'+closeBtn(()=>dialog.close())+'</header><section><h1>Guided Labs</h1>'+
 drafts.map(d=>'<div class="row draft"><span><b>'+esc(d.lab.title||'Untitled lab')+'</b> has changes that are not saved.</span>'+btn('Carry on',()=>resumeDraft(d))+btn('Discard',()=>{if(confirm('Discard these changes?')){forgetDraft(d.id);library()}})+'</div>').join('')+'<div class="cards">'+examples.map(l=>
 '<article><div class="thumb">'+art(l.kind==='slits'?'waves':'flight',l)+'</div><h2>'+esc(l.title)+'</h2><div class="row">'+next('Start',()=>begin(l))+(saved(l)?btn(saved(l).who?.name?'Resume '+saved(l).who.name+'’s work':'Resume',()=>begin(l,saved(l))):'')+btn('Adapt',()=>{if(teachGate())edit(l,true)})+'</div></article>').join('')+'</div>'+(mine?'<h2 class="mine">My labs</h2>'+myLabRows():'')+'</section><div class="glfoot">'+btn('Create lab',()=>{if(teachGate())create(false)})+'<a href="mailto:sales@jeksys.net?subject=Guided%20Labs">Teaching support</a></div>');
 if(account&&!myLabs)loadLabs()
}
// the labs in the account, asked for each time the library is opened from elsewhere, and filled in when they come
function loadLabs(){
 api('/v1/me/labs').then(r=>{myLabs=r.labs;if(dialog.open&&view==='library')library()},e=>{if(dialog.open&&view==='library'&&account?.teacher)errorMsg('Your labs did not load. '+e.message+(/[.!?]$/.test(e.message)?'':'.'))})
}
function openLibrary(){if(!active&&!teacher&&!editState)myLabs=null;library()}
function myLabRows(){
 if(!myLabs)return '<p>Loading your labs…</p>';
 if(!myLabs.length)return '<p>None yet. Choose Create lab, and Save keeps it in your account.</p>';
 const change=(l,m,body)=>async()=>{await api('/v1/labs/'+l.id,{method:m,headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify(body||{})});myLabs=(await api('/v1/me/labs')).labs;library()};
 return '<div class="takes">'+myLabs.map(l=>'<div><b>'+esc(l.name)+'</b><small>'+(l.closed_at?'not shared':'shared, opened '+l.opens+' time'+(l.opens===1?'':'s'))+'</small><span>'+(account?.teacher?btn('Edit',()=>editMine(l),'quiet'):'')+(l.closed_at?btn('Share link',async()=>{await change(l,'PATCH',{closed:false})();linkPage(l)},'quiet'):btn('Copy link',()=>copyLink(l.id),'quiet')+btn('Stop sharing',async()=>{if(confirm('Stop sharing this lab? Students cannot open it, or get back to results they have not downloaded, until you share it again.'))await change(l,'PATCH',{closed:true})()},'quiet'))+(account?.teacher?btn('Make a copy',async()=>edit(await fetchLab(l.id),true),'quiet'):'')+btn('Delete',async()=>{if(confirm('Delete '+l.name+'? '+(l.closed_at?'':'Its link stops working. ')+'This cannot be undone.'))await change(l,'DELETE')()},'quiet')+'</span></div>').join('')+'</div>'
}
// ---- A teacher's labs are kept in their account, each with a link that opens it for a class once it is shared, no account
// needed (jek-api/src/labs.js; not shared is `closed` there). Which accounts are
// teachers' is JEK Systems' say; while the account is not known, or without accounts, making a lab is open, as exports are.
const labUrl=id=>location.origin+'/l/'+id;
function teachWhy(){
 const a=appHooks.account();
 return !a.on||!a.known?'':!a.signedIn?'Sign in with your teacher account.':account?.teacher?'':'This account is not a teacher account yet.'
}
function teachGate(){
 const why=teachWhy();if(!why)return true;
 reset();hideWelcome();
 openCard('teach','<header>'+cat()+'<strong>Photon</strong><span class="grow"></span>'+closeBtn(()=>dialog.close())+'</header><section><h1>Making labs is for teachers</h1><p>'+esc(why)+' While Guided Labs is on trial, we set teacher accounts up by email.</p></section><div class="glfoot">'+btn('Labs',library)+'<span class="grow"></span>'+(appHooks.account().signedIn?'':btn('Sign in',()=>{dialog.close();appHooks.exportSignIn('use your teacher account')}))+'<a class="rt-btn" href="mailto:support@jeksys.net?subject=Teacher%20account%20for%20Guided%20Labs">Email us for a teacher account</a></div>');
 return false
}
// The lab kept in the account: under the id it has there, which stays the same, or as a new one. share: open to a class too.
// A lab changed somewhere else since it was opened here is replaced only if the teacher says so.
async function sendLab(l,share){
 if(working)return null;
 valid(l);if(!teachGate())return null;
 const {link,from,...lab}=l,body=JSON.stringify(lab),was=teacher?fingerprint():'',send=(path,method,b=body)=>api(path,{method,headers:{Accept:'application/json','Content-Type':'application/json'},body:b});
 const put=async q=>{try{return await send('/v1/labs/'+link+q,'PUT')}catch(e){if(e.status===404)return null;throw e}};
 working=true;if(editState)editState.dirty=false;let r=null;
 try{
  if(link)try{r=await put(from?'?from='+from:'')}catch(e){
   if(e.code!=='changed')throw e;
   if(!confirm('This lab was changed somewhere else since you opened it. Replace that version with this one?')){if(editState)editState.dirty=true;return null}
   r=await put('')
  }
  const again=!!r&&!r.closed_at;if(!r)r=await send('/v1/labs'+(share?'':'?shared=0'),'POST');
  l.link=r.id;l.from=r.version;
  if(share&&r.closed_at)r=await send('/v1/labs/'+r.id,'PATCH','{"closed":false}');
  if(teacher)teacher.initial=was;
  // (something changed while it was being sent stays a draft)
  if(!editState?.dirty&&!(teacher&&was!==fingerprint()))forgetDraft(l.id);
  myLabs=null;return {...r,again}
 }catch(e){if(editState)editState.dirty=true;throw e}
 finally{working=false}
}
async function saveLab(l){
 const r=await sendLab(l,false);if(!r)return;
 const t=r.closed_at?'Saved to your account. Students cannot open it until you share it.':'Saved. The link your class has now opens this version.';
 if(teacher&&!dialog.open)teacherHint(t);else toast(t)
}
async function shareLab(l){
 const onBench=teacher&&!dialog.open,r=await sendLab(l,true);if(!r)return;
 if(onBench)editState.toBench=true;linkPage(r,r.again)
}
async function copyLink(id){
 try{await navigator.clipboard.writeText(labUrl(id));toast('Link copied')}catch{throw Error('The link could not be copied here. Select it and copy it yourself.')}
}
function linkPage(r,again){
 reset();const done=()=>editState?settingsDone():library();
 openCard('link','<header>'+cat()+'<div><strong>'+(again?'Link updated':'Your lab link')+'</strong><small>'+esc(r.name)+'</small></div><span class="grow"></span>'+closeBtn(done)+'</header><section><h1>Give this link to your class</h1><input readonly aria-label="Lab link" value="'+esc(labUrl(r.id))+'"><p>'+(again?'The link is the same as before and now opens this version. A student who has started keeps their results and goes back to the first slide.':'Anyone with it can do the lab, with no account. If you change the lab and save it, the link stays the same.')+'</p></section><div class="glfoot"><span class="grow"></span>'+btn('Done',done)+next('Copy link',()=>copyLink(r.id))+'</div>');
 dialog.querySelector('input').onfocus=e=>e.target.select()
}
async function fetchLab(id){
 const r=await api('/v1/labs/'+id),l=cleanLesson(r.lab,normElement);valid(l);l.id=newId();l.link=id;l.from=r.version;return l
}
// (one with changes not saved here goes on from those)
async function editMine(m){const d=drafts.find(d=>d.lab.link===m.id);if(d)resumeDraft(d);else edit(await fetchLab(m.id),false)}
// a link opened: straight into the lab, on what this browser has kept of it
async function openLab(id){
 if(active||editState||teacher){toast('Close the lab you have open, then open the link again.',true);return}
 hideWelcome();let r,l;
 try{
  await Promise.race([accountLoaded,new Promise(done=>setTimeout(done,3000))]);r=await api('/v1/labs/'+encodeURIComponent(id));l=cleanLesson(r.lab,normElement);valid(l)}
 catch(e){
  reset();openCard('teach','<header>'+cat()+'<strong>Photon</strong><span class="grow"></span>'+closeBtn(()=>dialog.close())+'</header><section><h1>This lab did not open</h1><p>'+esc(e.message)+(/[.!?]$/.test(e.message)?'':'.')+'</p></section><div class="glfoot"><span class="grow"></span>'+next('Try again',()=>openLab(id))+'</div>');return
 }
 l.id='link-'+r.id;l.version=5;const was=saved(l),go=p=>{begin(l,p,r.version)};
 // (a lab changed by its teacher since: the results stay, the steps start again)
 const kept=was&&was.v!==r.version?{...was,i:0,prepared:false,scene:null}:was;
 if(!was||!was.who&&!was.rows?.length&&!was.notes?.length&&!was.sweeps?.length){go(null);return}
 reset();const whose=was.who?.name?was.who.name+'’s work':'the work';
 openCard('teach','<header>'+cat()+'<div><strong>Photon</strong><small>'+esc(l.title)+'</small></div><span class="grow"></span>'+closeBtn(()=>dialog.close())+'</header><section><h1>Carry on with '+esc(whose)+'?</h1><p>This browser has a lab already started. Starting again clears its results from here.</p></section><div class="glfoot">'+btn('Start again',()=>{if(confirm('Clear '+whose+' and start again?')){localStorage.removeItem('gl15-'+l.id);go(null)}})+'<span class="grow"></span>'+next('Carry on',()=>go(kept))+'</div>')
}
const labInAddress=()=>(/^#lab=([A-Za-z2-7]{10})$/.exec(location.hash)||[])[1];
function saved(l){try{return JSON.parse(localStorage.getItem('gl15-'+l.id))}catch{return null}}
function persist(){
 if(!active||preview||!keepHere())return;
 const {i,rows,lab,prepared,who,notes,sweeps,v}=active;if(active.run)return;
 try{localStorage.setItem('gl15-'+lab.id,JSON.stringify({i,rows,prepared,who,notes,sweeps,v,scene:prepared?serialize():active.scene||null}))}catch{}
}
function preserve(){
 if(cloud||cloudOpening)throw Error('A bench from the cloud is open. Choose File › New bench first, then come back to Guided Labs.');
 if(original)return;
 original={dirty:unsaved,b:clone(serialize()),sel:selectedId,pins:pins.slice(),panelClosed,h:history.slice(),f:future.slice(),three:V3D.active()};
 useLessonBench(true);pauseAll();setPins([]);setPanelClosed(true);
 if(V3D.active())V3D.setOn(false);
}
function install(b,sel=null){
 pauseAll();loadProject(clone(b));selectOne(sel);setHistory([]);setFuture([]);setLastTraceKey(null);
 $('projName').value=project.name;savedFit();renderBenchTabs();renderPanel();updateUndoButtons();resize();traceScene();requestRender()
}
function restore(){
 if(!original)return;
 const o=original;original=null;
 setPanelClosed(o.panelClosed);setPins(o.pins);install(o.b,o.sel);setHistory(o.h);setFuture(o.f);updateUndoButtons();markUnsaved(o.dirty);savedFit();useLessonBench(!!teacher);
 if(o.three)V3D.setOn(true)
}
// Whose work it is: asked at the start, no account and never required, said at the top of each slide and in every row of
// the CSV. Not offered again to the next student at the same computer.
function askName(){
 reset();const w=active.who||{};
 const start=()=>{const v=k=>dialog.querySelector('[data-who='+k+']').value.trim();active.who={name:v('name'),number:v('number'),group:v('group')};present()};
 openCard('who','<header>'+cat()+'<div><strong>Photon</strong><small>'+esc(active.lab.title)+'</small></div><span class="grow"></span>'+closeBtn(()=>active.who?present():end())+'</header><section><h1>Whose work is this?</h1><p>These go on the readings you download for your report. They stay in this browser.</p><div class="row who"><label>Name<input data-who="name" maxlength="80" autocomplete="off" value="'+esc(w.name)+'"></label><label>Student number<input data-who="number" maxlength="40" autocomplete="off" value="'+esc(w.number)+'"></label><label>Class or group<input data-who="group" maxlength="80" autocomplete="off" value="'+esc(w.group)+'"></label></div></section><div class="glfoot">'+(active.v&&account?.teacher?btn('Make a copy to edit',copyOpened):'')+'<span class="grow"></span>'+next(active.who?'Done':'Start the lab',start)+'</div>');
 const box=dialog.querySelector('[data-who=name]');box.focus();
 dialog.querySelectorAll('[data-who]').forEach(i=>i.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();start()}})
}
// a teacher who opens someone's link can take a copy of the lab into the editor
function copyOpened(){const l=active.lab;end();edit(l,true)}
function begin(l,progress=null,v){
 active={v,lab:clone(l),i:progress?.i||0,rows:progress?.rows||[],notes:progress?.notes||[],sweeps:progress?.sweeps||[],prepared:false,scene:progress?.scene,who:progress?.who||null};
 if(preview||progress)present();else askName()
}
function end(finished=false){
 stopSweep();if(finished&&!preview&&active.fresh&&!confirm('Finish without downloading all your results? They are cleared from this browser when you finish.')){resultsPage();return}
 graphs=[];
 if(finished&&!preview){try{localStorage.removeItem('gl15-'+active.lab.id)}catch{}}else persist();
 const linked=!!active.v;stopStudent();active=null;if(linked&&labInAddress())window.history.replaceState(null,'',location.pathname+location.search);dialog.close();bar.hidden=true;restore();
 if(preview){preview=false;if(teacher){studio.hidden=false;if(teacher.previewBench){teacher.previewBench=false;returnToBench();return}}editor()}else if(finished&&!linked)library();else if(finished)toast('Lab finished.')
}
function present(){
 stopSweep();cancelPending();
 reset();const {lab:l,i}=active,p=stepNow(),last=i===l.pages.length-1;
 const picture=p.action==='align'&&free()?'':art(p.art,l,p),act=!!p.action;
 const guide=p.action==='read'&&chosen(l).controls.find(c=>c.path==='x'&&p.target>=c.min&&p.target<=c.max);
 const note=p.eq||(guide?(l.kind==='flight'?'Suggested position  x = ':'Suggested distance  L = ')+p.target+' mm':'');
 openCard('deck','<header>'+cat()+'<div><strong>Photon</strong><small>'+esc(l.title)+'</small></div><span class="grow"></span>'+(preview?'':btn(active.who?.name||'Add your name',askName,'quiet','title="Whose work this is"'))+(l.pdf?btn('Manual',()=>pdf(l)):'')+closeBtn(()=>end())+'</header>'+
 '<main class="slide '+(picture?'':'noart')+'"><div class="copy"><h1>'+esc(p.title)+'</h1><p>'+esc(p.text)+'</p>'+(note?'<div class="equation">'+esc(note)+'</div>':'')+'</div>'+picture+'</main>'+
 '<div class="glfoot">'+(active.prepared||active.rows.length||active.notes.length||active.sweeps.length?btn('My results',resultsPage):'')+(i||!active.v?btn(i?'← Back':preview?'Editor':'Labs',back):'')+'<div class="pages"><span>'+esc(stages[p.stage])+' · '+(i+1)+' of '+l.pages.length+'</span><progress max="'+l.pages.length+'" value="'+(i+1)+'"></progress></div>'+next(act?'Open bench →':last?(preview?'Return to editor':'Finish'):'Next →',proceed)+'</div>');
 persist()
}
function back(){if(active.i){active.i--;present()}else if(active.v)return;else{end();if(!editState)library()}}
function advance(){if(active.i+1===active.lab.pages.length)end(true);else{active.i++;present()}}
function proceed(){if(stepNow().action)openBenchTask();else advance()}
// One student view on the native canvas. Suppressed parts and parked links use the
// same state as JEKray's parts list. Only the author-selected settings are writable.
const shell=$('stage').closest('.rt-app');
const makeBox=(id,tag='div')=>{const el=document.createElement(tag);el.id=id;return el};
const left=makeBox('labLeft','aside'),right=makeBox('labRight','aside'),surface=makeBox('labSurface');
$('stageCol').before(left);$('stageCol').after(right);$('stage').append(surface);
let pending=0,chosenPart=null,drag=null,dragBadge=null,layoutObserver=null;
const studentOn=()=>shell.classList.contains('studentLab')&&!bar.hidden&&!dialog.open;
function cancelPending(){clearTimeout(pending);pending=0}
function clearDrag(){drag=null;dragBadge?.remove();dragBadge=null}
function stopStudent(){
 cancelPending();clearDrag();layoutObserver?.disconnect();layoutObserver=null;
 shell.classList.remove('studentLab','flightLab');
 for(const node of [left,right,surface,bar])node.replaceChildren()
}
for(const type of ['keydown','keyup','keypress','paste','drop','dragover','contextmenu','dblclick']){
 window.addEventListener(type,e=>{
  if(!studentOn())return;
  if(type==='keydown'&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();present();return}
  if(type==='keydown'&&e.key==='Enter'&&e.target.matches('#labLeft input[type=number]'))e.target.blur();
  if(!e.target.closest?.('#lessonBar,#labLeft,#labRight,#labSurface')||['drop','dragover','contextmenu','paste'].includes(type)){
   e.stopImmediatePropagation();if(type!=='keydown'||e.key!=='Tab')e.preventDefault()
  }
 },true)
}
for(const box of [bar,surface,left,right]){
 for(const type of ['keydown','keyup','keypress','pointerdown','wheel','click'])box.addEventListener(type,e=>e.stopPropagation())
}
const piece=n=>allParts().find(e=>e.id===kit(active.lab)[n].id);
const remaining=()=>kit(active.lab).filter((e,n)=>piece(n)?.suppressed).length;
// (where the teacher put a part, and the way it faces, are not given away: it starts facing along the bench)
function unplace(b){const ids=new Set(kit(active.lab).map(e=>e.id));for(const e of b.elements)if(ids.has(e.id))e.angle=0}
function openBenchTask(){
 const l=active.lab,p=stepNow(),first=!active.prepared;
 preserve();dialog.close();shell.classList.add('studentLab');shell.classList.toggle('flightLab',l.kind==='flight');
 if(first){
  const bench=clone(active.scene||l.bench);
  if(!active.scene)bench.elements.forEach(e=>{e.suppressed=true});if(free())unplace(bench);
  install(bench);active.prepared=true
 }
 if(p.action!=='align'&&remaining()){active.i=l.pages.findIndex(q=>q.action==='align');openBenchTask();return}
 chosenPart=null;reset();bar.hidden=false;
 const place=p.action==='align',practice=p.action==='practice'||p.action==='isolate';
 const instruction=place?(free()?'Drag each part to where it belongs. Drag it again to move it, and type its angle to turn it.':'Drag each part onto the bench or select it and click its position.'):practice?(p.action==='isolate'?'Show each arm alone, then switch both back on.':p.text):'Reading '+(l.pages.filter(q=>q.action==='read').indexOf(p)+1)+' / '+l.pages.filter(q=>q.action==='read').length+'  ·  '+(l.kind==='slits'?'Watch the fringes as you adjust one quantity.':'Mark both peaks and record the separation.');
 bar.innerHTML=btn('← Slide',present)+'<div class="instruction" role="status">'+esc(instruction)+'</div>'+(place?'':(p.action==='practice'&&numbers(l).length?btn('Note reading',noteReading,'','title="Keep these settings and readouts in My results"'):'')+btn('My results',resultsPage))+next(place?'Check layout':practice?'Continue':'Record reading',completeTask)+btn('×',()=>end(),'close','aria-label="Exit lesson"');
 surface.classList.toggle('placing',place);
 if(place)inventory();else controlsPanel();
 resize();frameLayout();refreshReadings();persist();
 layoutObserver?.disconnect();layoutObserver=new ResizeObserver(()=>{if(studentOn()){resize();frameLayout();queueReadings()}});
 layoutObserver.observe($('stage'));layoutObserver.observe(right);
}
function frameLayout(){
 const l=active.lab,parts=kit(l),xs=parts.map(e=>e.x),ys=parts.map(e=>e.y);
 if(stepNow().action!=='align'){
  for(const c of l.placement==='free'?[]:chosen(l).controls)if(c.path==='x'||c.path==='y')(c.path==='x'?xs:ys).push(c.min,c.max)
 }
 const room=l.placement==='free'?.25*Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys),80):0;
 const a=Math.min(...xs)-55-room,b=Math.max(...xs)+35+room,c=Math.min(...ys)-30-room,d=Math.max(...ys)+30+room;
 const w=surface.clientWidth,h=surface.clientHeight;
 Object.assign(V(),{cx:(a+b)/2,cy:(c+d)/2,scale:Math.max(.05,Math.min(5,(w-88)/(b-a),(h-128)/(d-c)))});
 requestRender();drawTargets()
}
function drawTargets(){
 const l=active.lab,parts=kit(l);
 if(stepNow().action!=='align'){
  surface.innerHTML='<div class="gl-scale">JEKray &nbsp; / &nbsp; '+esc(l.title)+'</div>';
  if(l.kind!=='custom'){
   const flight=l.kind==='flight',distance=flight?piece(2).x:screen().x,x0=sx(0),x1=sx(distance),y=flight?sy(-150)+60:sy(0)+65;
   surface.innerHTML+='<span class="dimension" style="left:'+x0+'px;top:'+y+'px;width:'+(x1-x0)+'px">'+(flight?'x':'L')+' = '+fmt(distance,6)+' mm</span>'
  }
  return
 }
 if(free()){surface.innerHTML='<div class="gl-scale">Placement &nbsp; / &nbsp; '+(parts.length-remaining())+' of '+parts.length+'</div>';return}
 surface.innerHTML=parts.map((e,n)=>{
  const x=sx(e.x),y=sy(e.y),placed=!piece(n)?.suppressed;
  const label=l.kind==='custom'?'#'+(n+1):l.kind==='flight'?['−180 mm','0','400 mm','+150 mm','−150 mm'][n]:fmt(e.x)+' mm';
  return '<button type="button" class="slot '+(placed?'filled':'')+'" data-slot="'+n+'" style="left:'+x+'px;top:'+y+'px" aria-label="Position '+(n+1)+', '+fmt(e.x)+' by '+fmt(e.y)+' mm" '+(placed?'disabled':'')+'><span style="'+(l.kind==='flight'&&n===1?'left:70px;':'')+'top:'+(l.kind==='flight'&&n===1?12:n%2?-48:60)+'px">'+esc(label)+'</span></button>'
 }).join('')+'<div class="gl-scale">Placement &nbsp; / &nbsp; '+(parts.length-remaining())+' of '+parts.length+'</div>'
}
function inventory(){
 const l=active.lab;
 left.innerHTML='<h2>Equipment</h2><small>Place on the bench</small>'+kit(l).map((e,n)=>'<button class="supply" type="button" data-part="'+n+'" aria-pressed="false" '+(piece(n)?.suppressed?'':'disabled')+'><span>'+esc(e.name||e.type)+'</span><b>'+(piece(n)?.suppressed?'⠿':'✓')+'</b></button>').join('')+(free()?poses():'')+'<button class="gl-clear" type="button">Reset layout</button>';
 if(free())wirePoses();
 left.querySelectorAll('[data-part]').forEach(b=>{
  const n=+b.dataset.part,e=piece(n);
  if(e)b.prepend(symbolCanvas(e,54,34,1.7));
  b.onpointerdown=ev=>{
   if(ev.button!==0||b.disabled)return;
   ev.preventDefault();selectSupply(n);drag={n,x:ev.clientX,y:ev.clientY,pointer:ev.pointerId}
  };
  b.onclick=()=>selectSupply(n)
 });
 left.querySelector('.gl-clear').onclick=()=>{
  active.rows=[];const b=clone(l.bench);b.elements.forEach(e=>e.suppressed=true);if(free())unplace(b);install(b);openBenchTask()
 }
}
// free placement: where each part on the bench is, and the way it faces, to type; dragging it on the bench moves it too
function poses(){
 const on=kit(active.lab).map((e,n)=>[piece(n),n]).filter(([e])=>e&&!e.suppressed);
 return on.length?'<section class="poses"><h3>On the bench</h3>'+on.map(([e,n])=>'<div class="pose" data-pose="'+n+'"><b>'+esc(e.name||e.type)+'</b>'+[['x','x','mm'],['y','y','mm'],['angle','Angle','°']].map(([k,w,u])=>'<label>'+w+' ('+u+')<input type="number" step="any" data-at="'+k+'" value="'+(+e[k].toFixed(3))+'"></label>').join('')+'</div>').join('')+'</section>':''
}
function wirePoses(){
 left.querySelectorAll('[data-pose] input').forEach(i=>i.onchange=()=>{
  const e=piece(+i.closest('[data-pose]').dataset.pose),k=i.dataset.at,v=i.valueAsNumber;
  if(Number.isFinite(v)&&Math.abs(v)<=(k==='angle'?360:1e5))setParam(e,k,v);
  i.value=+e[k].toFixed(3);queueReadings();requestRender();persist();moved()
 })
}
// (a word about the layout as it was is not left standing over the layout as it is)
function moved(){if(stepNow().action==='align'&&!remaining())say('All parts are on the bench. Choose Check layout when the light goes where it should.')}
function moveTo(n,x,y){
 const e=piece(n);setParam(e,'x',Math.round(wx(x)));setParam(e,'y',Math.round(wy(y)));
 for(const k of ['x','y']){const i=left.querySelector('[data-pose="'+n+'"] [data-at='+k+']');if(i)i.value=e[k]}
 requestRender()
}
let carried=null;
surface.addEventListener('pointerdown',ev=>{
 if(ev.button!==0||!studentOn()||!free()||chosenPart!==null||active.run)return;
 const r=surface.getBoundingClientRect(),x=ev.clientX-r.left,y=ev.clientY-r.top;
 const near=kit(active.lab).map((e,n)=>[piece(n),n]).filter(([e])=>e&&!e.suppressed).map(([e,n])=>({n,d:Math.hypot(sx(e.x)-x,sy(e.y)-y),dx:sx(e.x)-x,dy:sy(e.y)-y})).sort((a,b)=>a.d-b.d)[0];
 if(!near||near.d>34)return;
 ev.preventDefault();carried={...near,pointer:ev.pointerId};surface.setPointerCapture?.(ev.pointerId)
});
surface.addEventListener('pointermove',ev=>{
 if(!carried||ev.pointerId!==carried.pointer||!studentOn())return;
 const r=surface.getBoundingClientRect(),at=(v,most)=>Math.max(8,Math.min(most-8,v));
 carried.moved=true;moveTo(carried.n,at(ev.clientX-r.left+carried.dx,r.width),at(ev.clientY-r.top+carried.dy,r.height));queueReadings()
});
for(const type of ['pointerup','pointercancel'])surface.addEventListener(type,()=>{if(carried?.moved&&studentOn()){refreshReadings();persist();moved()}carried=null});
function selectSupply(n){
 chosenPart=n;
 left.querySelectorAll('[data-part]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.part===n)));
 say('Place '+(piece(n).name||piece(n).type)+' on the bench.')
}
function say(msg,bad=false){const b=bar.querySelector('.instruction');b.textContent=msg;b.classList.toggle('problem',bad)}
function tryPlace(n,x,y,explicit){
 if(!studentOn()||stepNow().action!=='align')return;
 if(n===null&&free()&&remaining()<kit(active.lab).length)return;
 if(n===null){say('Select a part on the left first.',true);return}
 const parts=kit(active.lab),e=parts[n];
 if(!piece(n)?.suppressed)return;
 if(free()){moveTo(n,x,y);placed(n);return}
 const gap=k=>Math.hypot(x-sx(parts[k].x),y-sy(parts[k].y));
 const nearest=parts.reduce((a,_,k)=>gap(k)<gap(a)?k:a,n);
 if((gap(n)<5?false:explicit!==undefined?explicit!==n:gap(n)>34||nearest!==n)){
  say('That position does not match '+(e.name||e.type)+'. Check the layout and try again.',true);return
 }
 placed(n)
}
function placed(n){
 const e=kit(active.lab)[n];
 setSuppressed([piece(n)],false);chosenPart=null;
 const count=remaining();
 if(!count){
  const ids=new Set(active.lab.bench.elements.filter(a=>!a.suppressed&&(a.type==='stl'||a.type==='draw')).map(a=>a.id));
  setSuppressed(allParts().filter(a=>ids.has(a.id)),false)
 }
 inventory();drawTargets();refreshReadings();persist();
 say(count?(e.name||e.type)+' placed. '+count+' remaining.':'All parts are in position. Choose Check layout.')
}
surface.onclick=ev=>{
 if(!studentOn()||stepNow().action!=='align')return;
 const s=ev.target.closest('[data-slot]'),r=surface.getBoundingClientRect();
 tryPlace(chosenPart,ev.clientX-r.left,ev.clientY-r.top,s?+s.dataset.slot:undefined)
};
window.addEventListener('pointermove',ev=>{
 if(!drag||ev.pointerId!==drag.pointer||!studentOn())return;
 if(!dragBadge&&Math.hypot(ev.clientX-drag.x,ev.clientY-drag.y)>5){
  dragBadge=makeBox('labCarry');dragBadge.textContent=piece(drag.n).name||piece(drag.n).type;document.body.append(dragBadge)
 }
 if(dragBadge){dragBadge.style.left=ev.clientX+10+'px';dragBadge.style.top=ev.clientY+10+'px'}
},true);
window.addEventListener('pointercancel',clearDrag,true);
window.addEventListener('pointerup',ev=>{
 if(!drag||ev.pointerId!==drag.pointer)return;
 const r=surface.getBoundingClientRect(),x=ev.clientX-r.left,y=ev.clientY-r.top,n=drag.n;
 clearDrag();if(x>=0&&y>=0&&x<=r.width&&y<=r.height)tryPlace(n,x,y)
},true);
function controlsPanel(){
 const l=active.lab,controls=chosen(l).controls.filter(c=>!free()||!['x','y','angle'].includes(c.path));
 left.innerHTML='<h2>Controls</h2>'+(free()?poses():'')+kit(l).map((e,n)=>{
  const rows=controls.filter(c=>c.n===n);
  if(free()&&!rows.length)return '';
  return '<section><h3>'+esc(e.name||e.type)+'</h3>'+(rows.length?rows.map(c=>{
   const v=getPath(piece(n),c.path);
   return '<div class="gl-control" data-control="'+c.key+'"><label for="lab'+c.key+'">'+esc(c.name)+'</label><div><input id="lab'+c.key+'" type="number" step="any" min="'+c.min+'" max="'+c.max+'" value="'+v+'"><span>'+esc(c.unit)+'</span></div><input type="range" aria-label="'+esc(c.name)+'" min="'+c.min+'" max="'+c.max+'" step="'+c.step+'" value="'+v+'"></div>'
  }).join(''):'<small>Fixed by teacher</small>')+'</section>'
 }).join('')+(controls.length?'<button type="button" class="gl-clear">Reset values</button>':'');
 left.querySelectorAll('[data-control]').forEach(row=>{
  const c=controls.find(c=>c.key===row.dataset.control),[num,range]=row.querySelectorAll('input'),e=piece(c.n);
  function update(v){
   if(!Number.isFinite(v)||v<c.min||v>c.max){say('Choose '+c.name+' between '+c.min+' and '+c.max+' '+c.unit+'.',true);num.value=getPath(e,c.path);return}
   setParam(e,c.path,v);range.value=num.value=getPath(e,c.path);
   say(c.name+' = '+num.value+' '+c.unit);drawTargets();queueReadings();persist()
  }
  range.oninput=()=>update(range.valueAsNumber);
  num.onchange=()=>update(num.valueAsNumber)
 });
 if(free())wirePoses();
 sweepPanel();
 const resetBtn=left.querySelector('.gl-clear');
 if(resetBtn)resetBtn.onclick=()=>{
  controls.forEach(c=>setParam(piece(c.n),c.path,c.v));controlsPanel();drawTargets();refreshReadings();persist();say('Starting values restored.')
 }
}
function queueReadings(){
 cancelPending();right.setAttribute('aria-busy','true');
 pending=setTimeout(()=>{if(studentOn())refreshReadings()},120)
}
function delay(e){
 const R=pulseReport(e);
 return R?.branches?.length===1&&R.branches[0].GD>0?R.branches[0].GD/1e6:null
}
function refreshReadings(){
 cancelPending();setLastTraceKey(null);traceScene();requestRender();
 const l=active.lab,{pins}=chosen(l),waiting=remaining()>0,scroll=right.scrollTop;
 right.removeAttribute('aria-busy');
 right.innerHTML='<h2>Readouts</h2>'+(stepNow().action==='align'&&!free()?'<div class="mini">'+art('layout',l)+'</div>':'');
 graphs=[];if(!pins.length)right.innerHTML+='<small>No pinned readouts</small>';
 if(stepNow().action!=='align')sweepShown();
 const fields=new Map();
 for(const p of pins){
  const e=piece(p.n),k=p.type;
  if(l.kind==='flight'){
   if(stepNow().action==='align')continue;
   if(k==='scope')addScope();if(k==='log'&&stepNow().action==='read')flightLog();
   continue
  }
  const section=document.createElement('section');right.append(section);
  section.innerHTML='<small>'+esc(e.name||e.type)+'</small><h3>'+esc(p.name)+'</h3>';
  if(waiting){section.insertAdjacentHTML('beforeend','<small>Waiting for the layout</small>');continue}
  let v=null,u='';
  try{
   if(['map','psf','phase','mtf','gap'].includes(k)){
    if(!fields.has(e.id))fields.set(e.id,diffraction(e));
    const D=fields.get(e.id);
    if(D&&k!=='gap'){
     const cv=document.createElement('canvas'),s=vs(e);
     cv.dataset.plot=k;
     active.scale=active.scale||{};
     const zoom=document.createElement('select');
     zoom.setAttribute('aria-label',p.name+' zoom');
     for(const z of [1,2,4,8,16])zoom.append(new window.Option(z+'×',String(z)));
     zoom.value=String(active.scale[p.key]||(l.kind==='slits'?(k==='map'?4:k==='psf'?2:1):1));
     const paint=(cv0=cv)=>{
      const old=s.diffView,oldZoom=s.zoom,z=+zoom.value;
      try{
       s.diffView=k;
       s.zoom={[k]:{kx:z,ky:k==='map'||k==='phase'?z:1,cx:.5,cy:.5,own:true}};
       drawDiff(cv0,D,e,false)
      }finally{s.diffView=old;s.zoom=oldZoom}
     };
     zoom.onchange=()=>{active.scale[p.key]=+zoom.value;paint()};
     section.prepend(zoom);section.append(cv);paint();
     const g={name:p.name.replace(/^.*· /,'')+' at '+caption(e),cv,paint};graphs.push(g);
     section.append(saveRow([...(cv._csv?[{as:'CSV',name:safeFileName(g.name)+'.csv',type:'text/csv',make:()=>graphCsv(g)}]:[]),{as:'PNG',name:safeFileName(g.name)+'.png',make:()=>graphPng(g)}]));
     continue
    }
   }
   if(UNITS[k]){v=numberOf(e,k);u=UNITS[k]}
  }catch{v=null}
  const value=document.createElement('output');value.dataset.read=k;
  value.textContent=Number.isFinite(v)?fmt(v,7)+' '+u:'No signal';section.append(value)
 }
 right.scrollTop=scroll
}
function completeTask(){
 const {lab:l,rows}=active,p=stepNow();
 if(active.run)throw Error('Wait for the sweep to finish, or stop it.');
 if(remaining())throw Error('Place all the supplied instruments first.');
 if(p.action==='align'&&free()){
  if(pending)refreshReadings();
  const dark=(l.light||[]).find(q=>piece(q.n)&&lightOn(piece(q.n))<LIGHT_SHARE*q.mw);
  if(dark)throw Error('Too little light reaches '+caption(piece(dark.n))+'. Check where each part is and which way it faces.')
 }
 if(p.action==='isolate'&&(active.seen!==3||!active.visible?.every(Boolean)))throw Error('Show each arm on its own, then restore both traces.');
 if(p.action!=='read'){advance();return}
 if(pending)refreshReadings();
 const slit=l.kind==='slits',scr=screen(),L=slit?scr.x:piece(2).x;
 let row={target:p.target,L,at:new Date().toISOString()};
 if(slit){
  const source=piece(0),stop=piece(1);
  if(lightMode()!=='field')throw Error('The bench needs the diffracted field model.');
  const peaks=fringeSpacing(diffraction(scr)?.cutX);
  if(!peaks)throw Error('Side peaks are unresolved. Try a narrower slit or a larger separation.');
  Object.assign(row,peaks,{nm:source.wavelength,d:stop.sep,a:stop.aperture,ideal:source.wavelength*1e-6*L/stop.sep})
 }else{
  Object.assign(row,cursorPair())
 }
 if(rows.some(r=>r.target!==row.target&&r.L===L&&(!slit||r.nm===row.nm&&r.d===row.d&&r.a===row.a)))throw Error(slit?'Change one adjustable quantity before recording again.':'Move the rail mirror to a distinct position for each reading.');
 const found=rows.findIndex(r=>r.target===p.target);
 if(found<0)rows.push(row);else rows[found]=row;active.fresh=true;
 if(!slit){rows.sort((a,b)=>a.L-b.L);active.cursors=[null,null]}advance()
}

// The teacher draws on the actual JEKray bench. Preserve the original project separately
// so that a nested student preview can save and restore the working copy as well.
let teacher=null;
const studio=document.createElement('section');
studio.id='labStudio';studio.hidden=true;bar.before(studio);
const blank=()=>({format:'jekray',version:1,name:'New optical bench',elements:[],view:{cx:0,cy:0,scale:3},light:{rays:true,envelope:false,field:false},library:[],snap:0});
const caption=e=>e.name||e.type;
function intro(e){
 const text={
  source:'The source launches light along its optical axis. Its wavelength sets the length scale for diffraction and interference. In a physical lab, avoid direct and reflected beams.',
  mirror:'The mirror redirects the beam. Its normal bisects the incident and reflected directions. A small tilt changes the reflected direction by twice that angle.',
  lens:'The curved surfaces refract the light. Parallel rays entering a converging lens meet near the focal plane.',
  cube:'The cube splits incident light into reflected and transmitted paths. Its coating sets the division of power.',
  screen:'The screen samples light where it intercepts the beam. The brightness pattern shows how the incident optical power is distributed.',
  stop:'The aperture transmits part of the incident wave. Its opening sets the scale of the diffraction pattern.',
  detector:'A photodiode converts light into current. A transimpedance amplifier converts the current to voltage. For a time series V(t), subtract the mean, window the samples and Fourier transform. Normalise squared magnitude by sample rate and window energy to obtain a two-sided PSD in V²/Hz.',
  polariser:'A linear polariser transmits the electric field projected onto its transmission axis.',
  waveplate:'A wave plate delays one polarisation component relative to the other. The phase difference determines the output polarisation.',
  pic:'This component connects optical modes on a photonic circuit. Its port connections determine the path through the circuit.'
 };
 return text[e.type]||'Locate '+caption(e)+' in the layout. Follow the connections into and out of this component as you assemble the bench.'
}
function seed(l,old){
 const parts=kit(l),previous=old?.pages||[];
 const equipment=parts.map(e=>{
  const last=previous.find(p=>p.equipment===e.id);
  if(last){if(last.title===last.autoName)last.title=caption(e);last.autoName=caption(e);return last}
  return {...slide(1,caption(e),intro(e),'none'),equipment:e.id,autoName:caption(e)}
 });
 if(old){
  const pages=previous.filter(p=>!p.equipment);
  let j=pages.findIndex(p=>p.stage>=2);if(j<0)j=pages.length;
  pages.splice(j,0,...equipment);return pages
 }
 return [slide(0,'Purpose and principle','Trace the light through this optical system and relate a change in the setup to the observed output.','none'),
 ...equipment,slide(2,'Build the optical path',PLACE_TEXT[l.placement==='free'?'free':'set'],'layout','','align'),
 slide(3,'Take a reading','Inspect the starting configuration. Change one available control at a time and note the response.','none','','practice'),
 slide(4,'Compare the observations','Compare the initial and final readings using the same units. Identify the quantity held constant and the quantity you varied.','none'),
 slide(5,'Conclusion','Relate the observed change to the optical path and the function of each instrument.','none')]
}
function create(fromCurrent=false,lab=null){
 if(active||teacher)return;
 hideWelcome();preserve();
 teacher={parent:original,initial:null};original=null;
 const b=lab?.bench||(fromCurrent?teacher.parent.b:blank());
 editState={lab:lab||{id:newId(),format:'jeklab',version:5,kind:'custom',title:'',bench:clone(b),pages:[],controls:[],pinned:[]},i:0,dirty:false};
 studio.innerHTML='<div class="st-top"><b>Teacher</b><input aria-label="Lab title" placeholder="Name your lab" maxlength="120"><button data-teach="reuse">Use current bench</button><span class="grow"></span><button data-teach="settings">Student settings</button><button data-teach="slides">Lesson slides</button><button data-teach="preview">Preview</button><button data-teach="save">Save</button><button data-teach="share" class="action">Share link</button><button data-teach="exit" aria-label="Exit teacher mode">×</button></div><div class="st-help" role="status"></div>';
 studio.querySelector('input').value=editState.lab.title;
 studio.querySelector('input').oninput=ev=>{editState.lab.title=ev.target.value;editState.dirty=true};
 studio.querySelector('[data-teach=reuse]').disabled=!kit({bench:teacher.parent.b}).length;
 dialog.close();bar.hidden=true;studio.hidden=false;
 setPanelClosed(false);install(b);
 teacher.initial=fingerprint();
 returnToBench();
 if(!kit({bench:b}).length)studio.querySelector('input').focus()
}
function fingerprint(){const b=clone(serialize());delete b.view;delete b.saved;for(const t of b.benches||[])delete t.view;return JSON.stringify(b)}
function returnToBench(){
 if(!teacher)return;
 dialog.close();bar.hidden=true;studio.hidden=false;view='teacher';
 studio.querySelector('input').value=editState.lab.title;
 teacherHint('Use + Add to place equipment in JEKray. This layout is the student target. Choose Student settings for controls and readouts, then Lesson slides.');
 resize();requestRender()
}
function teacherHint(msg,bad=false){const status=studio.querySelector('.st-help');if(status){status.textContent=msg;status.classList.toggle('problem',bad)}}
function exitTeacher(){
 if(!teacher)return;
 const t=teacher;teacher=null;studio.hidden=true;studio.replaceChildren();original=t.parent;restore()
}
function syncBench(){
 const b=clone(serialize()),l=editState.lab;
 const parts=kit({bench:b});
 if(!parts.length)throw Error('Choose + Add to place at least one instrument, or choose Use current bench.');
 if(!l.title.trim()){l.title=b.name&&b.name!=='Untitled bench'&&b.name!=='New optical bench'?b.name:'Optics lab';studio.querySelector('input').value=l.title}
 if(teacher.initial!==fingerprint())editState.dirty=true;
 const old=l.pages.length?clone(l):null;
 l.bench=b;l.pages=seed(l,old);
 editState.i=Math.min(editState.i,l.pages.length-1);
 setLastTraceKey(null);traceScene();
 l.light=parts.flatMap((e,n)=>{const q=project.elements.find(a=>a.id===e.id),mw=q?lightOn(q):0;return mw>0?[{n,mw}]:[]});
 configured(l);
 if(old){
  const opts=optionsFor(l),prev=kit(old);
  const updateKey=k=>{const [n,...path]=k.split('.');const j=parts.findIndex(a=>a.id===prev[n]?.id);return j+'.'+path.join('.')};
  l.controls=old.controls.flatMap(x=>{
   const key=updateKey(x.key),c=opts.list.find(a=>a.key===key);if(!c)return [];
   return [{key,min:Math.min(c.v,Math.max(c.min,x.min)),max:Math.max(c.v,Math.min(c.max,x.max))}]
  });
  l.pinned=old.pinned.map(updateKey).filter(k=>opts.pins.some(p=>p.key===k));
  for(const p of opts.pins)if(!prev.some(e=>e.id===parts[p.n].id)&&!l.pinned.some(k=>k.startsWith(p.n+'.')))l.pinned.push(p.key)
 }
}
function previewCourse(l){
 valid(l);if(teacher)studio.hidden=true;
 preview=true;begin(l)
}
function teacherAction(k){
 if(!teacher||active)return;
 if(k==='exit'){
  if((editState.dirty||teacher.initial!==fingerprint())&&!confirm('Leave this lab without saving the latest changes?'))return;
  forgetDraft(editState.lab.id);exitTeacher();editState=null;library();return
 }
 if(k==='reuse'){
  if(project.elements.length&&!confirm('Replace this teaching layout with a copy of your original bench?'))return;
  install(teacher.parent.b);editState.dirty=true;returnToBench();return
 }
 try{
  syncBench();const l=editState.lab;
  if(k==='settings'){editState.toBench=true;settingsPage()}
  if(k==='slides')editor();
  if(k==='preview'){teacher.previewBench=true;previewCourse(l)}
  if(k==='save')saveLab(l).catch(err=>teacherHint(err.message,true));
  if(k==='share')shareLab(l).catch(err=>teacherHint(err.message,true))
 }catch(err){teacherHint(err.message,true)}
}
studio.onclick=e=>{const b=e.target.closest('[data-teach]');if(b)teacherAction(b.dataset.teach)};
studio.onkeydown=e=>e.stopPropagation();
function settingsDone(){if(teacher&&editState.toBench){editState.toBench=false;returnToBench()}else editor()}
function editLayout(){
 if(teacher){returnToBench();return}
 const l=editState.lab;
 if(l.kind!=='custom'){
  if(!confirm('Create a custom lab from this layout? The original example stays available. Custom labs use teacher-written analysis in place of the built-in measurement sequence.'))return;
  const b=clone(l.bench),copy=configured({id:newId(),format:'jeklab',version:5,kind:'custom',title:l.title,bench:b,pages:[],pdf:l.pdf});
  copy.pages=seed(copy,null);
  copy.pages.splice(0,1,...clone(l.pages.filter(p=>p.stage===0&&!p.action)));
  create(false,copy)
 }else create(false,l)
}

function edit(l,copy){editState={lab:clone(l),i:0,dirty:false};if(copy){editState.lab.id=newId();delete editState.lab.link;delete editState.lab.from}if(l.kind==='custom')create(false,editState.lab);else editor()}
function closeEdit(){if(teacher){returnToBench();return}if(editState.dirty&&!confirm('Leave the editor without saving your changes?'))return;forgetDraft(editState.lab.id);exitTeacher();editState=null;library()}
function valid(l){
 if(l?.format!=='jeklab'||l.version!==5||!['custom','flight','slits'].includes(l.kind)||!l.title?.trim()||l.bench?.format!=='jekray'||!l.bench?.elements?.length||!Array.isArray(l.pages)||!l.pages.length||l.pages.length>200)throw Error('This lesson is incomplete. Give it a title and at least one slide.');
 if(!l.pages.every(p=>p.title?.trim()&&p.text?.trim()&&Number.isInteger(p.stage)&&stages[p.stage]&&['','practice','align','read','isolate'].includes(p.action)))throw Error('Give each slide a heading and a short explanation.');
 if(l.kind!=='custom'){
  const ex=examples.find(a=>a.kind===l.kind);
  const series=a=>JSON.stringify(a.pages.filter(p=>p.action).map(p=>[p.action,p.target]));
  if(series(l)!==series(ex)||JSON.stringify(l.bench)!==JSON.stringify(ex.bench))throw Error('The template no longer matches its optical layout.');
 }
 validateSettings(l);
 }
function editor(){
 if(teacher){teacher.previewBench=false;editState.toBench=false}
 reset();const {lab:l,i}=editState,p=l.pages[i],canDelete=l.pages.length>1&&(!p.action||p.action==='practice');
 const input=(n,k,v,box=false)=>'<label>'+n+(box?'<textarea rows="4" data-key="'+k+'">'+esc(v)+'</textarea>':'<input data-key="'+k+'" value="'+esc(v)+'">')+'</label>';
 const mutate=fn=>()=>{fn();editState.dirty=true;editor()};
 openCard('author','<header><strong>Lesson slides</strong>'+btn(teacher?'Back to bench':'Edit bench',editLayout)+'<span class="grow"></span>'+btn('Student settings',settingsPage)+'<span class="grow"></span>'+btn('Preview',()=>{previewCourse(l)})+closeBtn(closeEdit)+'</header><section class="editing"><nav>'+l.pages.map((a,j)=>btn((j+1)+'  '+a.title,()=>{editState.i=j;editor()},j===i?'selected':'')).join('')+'</nav><div class="form">'+input('Course title','course',l.title)+'<div class="row"><label>Stage<select data-key="stage">'+stages.map((t,k)=>'<option value="'+k+'" '+(p.stage===k?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'+btn(l.pdf?'Replace PDF':'Attach PDF',()=>choose('.pdf',async f=>{
 if(f.size>8000000||!((await f.slice(0,5).text()).startsWith('%PDF-')))throw Error('Select a PDF up to 8 MB.');
 const reader=new FileReader();reader.onload=()=>{l.pdf=reader.result.split(',')[1];editState.dirty=true;editor()};reader.readAsDataURL(f)
 }))+(l.pdf?btn('Remove PDF',mutate(()=>delete l.pdf)):'')+'</div>'+input('Slide heading','title',p.title)+input('Explanation','text',p.text,true)+input('Equation or note','eq',p.eq)+
 (l.kind==='custom'&&p.action!=='align'?'<label>After this slide<select data-key="action"><option value="">Next slide</option><option value="practice" '+(p.action?'selected':'')+'>Open the student bench</option></select></label>':p.action?'<small>This slide opens the student bench. Use Student settings to choose its controls and readouts.</small>':'')+
 '<div class="row">'+btn('Add slide',mutate(()=>{l.pages.splice(i+1,0,slide(p.stage,'New slide','','none'));editState.i++}))+(canDelete?btn('Delete slide',mutate(()=>{l.pages.splice(i,1);editState.i=Math.max(0,i-1)})):'')+'</div></div></section><div class="glfoot">'+btn('Save',()=>saveLab(l))+'<span class="grow"></span>'+next('Share link',()=>shareLab(l))+'</div>');
 dialog.querySelector('nav .selected')?.scrollIntoView({block:'nearest'});
 dialog.querySelectorAll('[data-key]').forEach(el=>el.oninput=()=>{const k=el.dataset.key;if(k==='course')l.title=el.value;else p[k]=k==='stage'?+el.value:el.value;editState.dirty=true;if(k==='title')dialog.querySelector('nav .selected').textContent=(i+1)+'  '+el.value})
}
// A lab being made is kept in this browser every two seconds while it changes, apart from the labs saved: the bench as it
// stands beside the lab, whose settings belong to the bench it was last read from (syncBench). Closing it or
// saving it ends the draft; a reload leaves it, and the library offers it again.
let drafts=[],draftKept='';
function keepDraft(){
 if(!editState||active||!db||!keepHere())return;
 if(!editState.dirty&&!(teacher&&teacher.initial!==fingerprint()))return;
 const lab=editState.lab,bench=teacher?clone(serialize()):null,now=JSON.stringify([{...lab,pdf:lab.pdf?.length},teacher?fingerprint():'']);
 if(now===draftKept)return;
 draftKept=now;
 const d={id:lab.id,lab:clone(lab),bench,at:Date.now()};
 try{db.transaction('drafts','readwrite').objectStore('drafts').put(d);drafts=drafts.filter(x=>x.id!==d.id).concat([d])}catch{draftKept=''}
}
function forgetDraft(id){
 draftKept='';drafts=drafts.filter(d=>d.id!==id);
 try{const tx=db?.transaction(['courses','drafts'],'readwrite');tx?.objectStore('courses').delete(id);tx?.objectStore('drafts').delete(id)}catch{}
}
function resumeDraft(d){
 const l=clone(d.lab);
 if(l.kind!=='custom'){editState={lab:l,i:0,dirty:true};editor();return}
 create(false,l);if(!teacher)return;
 if(d.bench)install(d.bench);
 teacher.initial='';editState.dirty=true;returnToBench()
}
try{
 const r=indexedDB.open('jekray-lessons-15',2);
 r.onupgradeneeded=()=>{for(const s of ['courses','drafts'])if(!r.result.objectStoreNames.contains(s))r.result.createObjectStore(s,{keyPath:'id'})};
 r.onsuccess=()=>{
  db=r.result;db.onversionchange=()=>{db.close();db=null};
  // (labs the first version kept in the browser alone, 'courses', are offered as drafts until they are saved or discarded)
  const tx=db.transaction(['courses','drafts']),labs=tx.objectStore('courses').getAll(),kept=tx.objectStore('drafts').getAll();
  tx.oncomplete=()=>{
   const old=labs.result.flatMap(l=>{try{return [{id:l.id,lab:cleanLesson(l,normElement),bench:null}]}catch{return []}}).filter(o=>!kept.result.some(d=>d.id===o.id));
   drafts=kept.result.concat(old).filter(d=>d.lab&&(!editState||editState.lab.id!==d.id));
   if(dialog.open&&view==='library')library()
  }
 }
}catch{}
setInterval(keepDraft,2000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')keepDraft()});
window.addEventListener('pagehide',keepDraft);

$('openGuidedLabs').onclick=openLibrary;
$('makeGuidedLab').onclick=()=>{if(active||editState)library();else if(teachGate())create(true)};
window.addEventListener('pagehide',persist);
const labCame=()=>{const id=labInAddress();if(id)openLab(id.toUpperCase())};
window.addEventListener('hashchange',labCame);if(labInAddress())setTimeout(labCame,80);
if(location.hash==='#guided-labs'||location.hash==='#create-lab')setTimeout(()=>location.hash==='#guided-labs'?library():create(),80);
}
