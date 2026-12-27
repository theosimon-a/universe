(() => {
'use strict';
const $=id=>document.getElementById(id), app=$('app');let canvas=$('galaxy');
let studio,galaxias,realId=null;
const storageKey='Universe.web.pintura.campo.rd01',Q=window.UniverseOrientation;const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
const ranges=[
 ['armCount','Braços',2,6,'','rangesShape',1,['spiral']],['symmetry','Simetria bilateral',0,100,'%','rangesShape',1,['spiral','barred']],['armPitch','Enrolamento',0,100,'%','rangesShape',1,['spiral','barred']],['armWidth','Largura dos braços',0,100,'%','rangesShape',1,['spiral','barred']],
 ['hue','Matiz',0,360,'°','rangesMatter'],['density','Densidade',0,100,'%','rangesMatter'],['core','Luz do núcleo',0,100,'%','rangesMatter'],['dust','Poeira',0,100,'%','rangesParticles'],['tails','Caudas',0,100,'%','rangesParticles'],['depth','Profundidade',0,100,'%','rangesParticles'],['starSize','Tamanho das estrelas',0,100,'%','rangesParticles'],['starDensity','Densidade estelar',0,100,'%','rangesParticles'],
 ['backgroundStars','Campo estelar',0,100,'%','rangesSpace'],['secondaryGalaxies','Galáxias distantes',0,100,'%','rangesSpace'],['nebulae','Nebulosas',0,100,'%','rangesSpace'],['backgroundDepth','Profundidade do fundo',0,100,'%','rangesSpaceAdvanced'],['backgroundVariation','Variação do fundo',0,100,'%','rangesSpaceAdvanced'],
 ['azimuth','Giro horizontal',0,360,'°','rangesMotion',.1],['tilt','Giro vertical',-180,180,'°','rangesMotion',.1],['rotation','Rotação axial',0,360,'°','rangesMotion',.1],['zoom','Zoom',.6,6,'×','rangesMotion',.01],['speed','Velocidade',0,100,'%','rangesMotion']
];
const groups=['type','quality','mode'], names={spiral:'Espiral',barred:'Barrada',elliptical:'Elíptica',irregular:'Irregular'};
const resolutionTiers={'1280x720':'low','1920x1080':'medium','2560x1440':'high','3840x2160':'ultra'};
let cameraFrame=0,pendingCamera=null,rangeGesture=null,lastOrbitFrame=0,settleFrame=0,lastCameraEdit=0;const turnQueue=[],rangeDisplay=Object.create(null),identityQuat=[0,0,0,1];const wrap=deg=>((deg%360)+360)%360,wrapSigned=deg=>wrap(deg+180)-180,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
let engine,state,drag,noticeTimer,saveTimer,paused=false,ready=false,exporting=false,valid=true,pageRetired=false;let canvasEvents,previewEpoch=0,phase="initial",exportToken=null;let motionBlocked=false,motionGranted=false,observedReduced=motionPreference.matches;const effectivePaused=()=>paused||motionBlocked;
// One controller authority for the new continuous brush response. Match the
// motor's mode/speed/halt contract, and keep reduced-motion brush effects off
// even when the user explicitly grants motion to the existing scene.
function reconcileMotionPreference(){
 const reduced=motionPreference.matches;
 if(reduced===observedReduced)return false;
 observedReduced=reduced;
 if(reduced){motionGranted=false;motionBlocked=true}
 return true; // Leaving reduced motion never clears the latch.
}
function brushMotionAllowed(){
 // Reconcile at the active caller even if MediaQueryList.change was delayed.
 // This call updates the device/UI, never calls back into Studio.
 if(reconcileMotionPreference()){applyMotionDevice();updateButtons()}
 return !!state&&state.mode==='animated'&&state.speed>0&&!effectivePaused()&&!observedReduced;
}
function notice(text){clearTimeout(noticeTimer);$('status').textContent=text;$('status').hidden=false;noticeTimer=setTimeout(()=>$('status').hidden=true,4200)}
function monitor(){return {width:Math.round(screen.width*devicePixelRatio),height:Math.round(screen.height*devicePixelRatio)}}
function initial(){return {...SCAR.defaults,cameraQuat:Q.legacy(SCAR.defaults),version:1,native:true,preset:'native',...monitor(),mode:motionPreference.matches?'static':'animated'}}
function randomSeed(){return crypto.getRandomValues(new Uint32Array(1))[0]}
// Snapshot pending user intent atomically without rendering or animating in a hidden page.
function intendedState(){
 const intended={...state,...(pendingCamera||{})};
 for(const item of turnQueue){
   const [h,v,r]=item.delta;
   if(h)intended.azimuth=wrap(intended.azimuth+h);
   if(v)intended.tilt=wrapSigned(intended.tilt+v);
   if(r)intended.rotation=wrap(intended.rotation+r);
   intended.cameraQuat=Q.norm(Q.mul(item.quaternion,intended.cameraQuat??Q.legacy(intended)))
 }
 return intended
}
function queueSave(){clearTimeout(saveTimer);saveTimer=setTimeout(saveLocal,350)}
function saveLocal(){
 clearTimeout(saveTimer);
 if(!pageRetired&&state&&valid&&studio)try{
  localStorage.setItem(storageKey,JSON.stringify(studio.encode(intendedState())));
 }catch{studio.storageFailed()}
}
// A finished input queue is not enough: the renderer may still be easing
// toward that target. Enable output only after the matching image is submitted.
function cameraSettled(){
 if(!ready||!engine||!state||!lastCameraEdit)return true;
 const info=engine.stats(),q=info.cameraQuat,target=state.cameraQuat;
 return Array.isArray(q)&&Array.isArray(target)&&info.submitted>=lastCameraEdit&&
   Math.abs(state.zoom-info.zoom)<.00011&&Math.abs(state.panX-info.panX)<.00011&&Math.abs(state.panY-info.panY)<.00011&&
   Math.abs(q.reduce((sum,x,i)=>sum+x*target[i],0))>=.999999
}
function monitorSettle(){
 if(settleFrame||document.hidden||!ready)return;
 settleFrame=requestAnimationFrame(()=>{settleFrame=0;updateButtons()})
}
function updateButtons(){
 const pending=turnQueue.length>0||pendingCamera!==null;
 const settling=!pending&&ready&&!cameraSettled();

 if(settling)monitorSettle();
 $('pause').hidden=state?.mode!=='animated';$('pause').disabled=!ready;
 const stopped=effectivePaused();
 $('pause').querySelector('path').setAttribute('d',stopped?'M7 4l12 8-12 8Z':'M8 5v14M16 5v14');
 $('pause').title=stopped?'Retomar animação':'Pausar animação';$('pause').setAttribute('aria-label',$('pause').title);
 const showMotionHint=motionBlocked&&state?.mode==='animated';
 $('motionHint').hidden=!showMotionHint;
 if(showMotionHint)$('pause').setAttribute('aria-describedby','motionHint');
 else $('pause').removeAttribute('aria-describedby')
}
function dimensions(){
 const {width:w,height:h,native}=state;
 valid=[w,h].every(n=>Number.isInteger(n)&&n>=256&&n<=8192)&&w*h<=16777216;
 $('formatError').hidden=valid;$('formatError').textContent=(native?'Escolha outra resolução. ':'')+'Use 256 a 8192 px por eixo e até 16.777.216 pixels no total.';
 $('pixels').textContent=valid?w+' × '+h+' px':'Dimensões inválidas';
 $('format').options[0].textContent='Monitor · '+monitor().width+' × '+monitor().height;
 updateButtons()
}
function paintRange(id){
 const el=$(id),display=Object.hasOwn(rangeDisplay,id)?rangeDisplay[id]:state[id];
 if(id==='zoom'){el.max=$(id+'Value').max=studio?.standard()?6:2}
 el.value=display;
 el.style.setProperty('--level',100*(el.valueAsNumber-Number(el.min))/(Number(el.max)-Number(el.min))+'%');
 $(id+'Value').value=String(Number(display.toFixed(id==='zoom'?2:1)))
}
function clearRangeDisplay(){for(const id of ['azimuth','tilt','rotation'])delete rangeDisplay[id]}
function syncCapabilities(){for(const [id,,,,,,,types] of ranges){$(id).closest('.range').hidden=(id==='speed'&&state.mode!=='animated')||Boolean(types&&!types.includes(state.type))||Boolean(studio?.standard()&&['tails','depth'].includes(id))}if($('symmetry')){const bilateral=state.type==='barred'||state.armCount%2===0;document.querySelector('label[for=symmetry]').textContent=bilateral?'Simetria bilateral':'Regularidade dos braços';$('symmetryValue').setAttribute('aria-label',bilateral?'Simetria bilateral, valor preciso':'Regularidade dos braços, valor preciso');}if($('zoomReadout'))$('zoomReadout').textContent=Math.round((state.zoom||1)*100)+'%';const orient=$('orientationGlyph');if(orient){orient.setAttribute('transform','rotate('+state.azimuth+' 12 12)');orient.setAttribute('aria-label','Indicador de giro horizontal acumulado, não orientação absoluta');$('cameraReset').title='Restaurar orientação inicial da câmera';}}
function sync(){
 for(const id of groups)for(const option of $(id).children)option.setAttribute('aria-pressed',option.value===state[id]);
 $('seed').value=state.seed;for(const [id] of ranges)paintRange(id);syncCapabilities();
 $('speed').closest('.range').hidden=state.mode!=='animated';
 $('sceneTitle').textContent=names[state.type];canvas.setAttribute('aria-label','Prévia da galáxia '+names[state.type].toLowerCase()+'. Setas para orbitar; mais e menos para aproximar. Shift: precisão; Alt com setas: rotação axial.');
 $('width').value=state.width;$('height').value=state.height;
 const key=state.width+'x'+state.height;$('format').value=state.native?'auto':state.preset==='custom'&&![...$('format').options].some(o=>o.value===key)?'manual':key;
 if(!$('format').value)$('format').value='manual';
 document.querySelector('.dimensions').hidden=$('format').value!=='manual';studio.sync();syncGalaxias(true);dimensions()
}
function syncGalaxias(force=false){
 if(!galaxias||!state)return;
 const standard=studio.standard(),id=standard?null:UniverseGalaxias.match(state);
 if(!force&&id===realId)return;
 if(!standard&&!id&&realId){$('sceneTitle').textContent=names[state.type];studio.sync()}
 realId=id;
 if(!standard)for(const button of $('type').children)button.setAttribute('aria-pressed',String(!id&&state.type===button.value));
 galaxias.sync(id,standard);
}
function failure(text,recover=true,status='terminal'){
 studio?.stop(null,true);ready=false;phase=status;drag=null;$('failureText').textContent=text;$('failure').hidden=false;$('retry').hidden=!recover;
 updateButtons()
}
function previewReady(){ready=true;phase='ready';$('failure').hidden=true;updateButtons()}
function retirePreview(){
 studio?.stop(null,true);previewEpoch++;cancelCameraQueue();if(settleFrame)cancelAnimationFrame(settleFrame);settleFrame=0;lastCameraEdit=0;canvasEvents?.abort();canvasEvents=null;drag=null;
 const old=engine;engine=null;ready=false;
 try{old?.destroy()}catch(error){console.warn('Universe: falha ao encerrar prévia',error)}
}
function revokeReducedGrant(){if(motionPreference.matches){motionGranted=false;motionBlocked=true}}
function failTerminal(text,error){
 if(error)console.warn('Universe:',error);
 revokeReducedGrant();failure(text,true,'terminal');try{engine?.pause(true)}catch{}
}
// The lens offset uses the same world scale for drawing, hit testing and
// PNG. When zooming out, the framing returns continuously to the full view.
function framing(raw,event){
 const a={...state,...pendingCamera};
 const zoom=clamp(raw,.6,studio.standard()?6:2);
 let panX=0,panY=0;
 if(zoom>1&&studio.standard()){
  const initial=Math.max(1,a.zoom),k=zoom/initial;
  if(event&&k>1){
   const r=canvas.getBoundingClientRect(),s=Math.min(.4*r.width,.356*r.height);
   panX=k*a.panX+(1-k)*(event.clientX-r.left-.5*r.width)/s;
   panY=k*a.panY+(1-k)*(.49*r.height-event.clientY+r.top)/s;
  }else if(a.zoom>1){
   const f=(zoom-1)/(a.zoom-1);panX=a.panX*f;panY=a.panY*f;
  }
 }
 const bound=3*Math.max(0,zoom-1);
 studio.hide();
 return {zoom,panX:clamp(panX,-bound,bound),panY:clamp(panY,-bound,bound)};
}
function bindCanvas(c){
 canvasEvents=new AbortController();const opt={signal:canvasEvents.signal};
 studio.bind(c,opt);
 // The engine error event does not bubble. Install before create.
 c.addEventListener('universeerror',e=>{
   if(c!==canvas)return;
   const detail=e.detail||{};
   failTerminal(detail.stage==='restore'?'Não foi possível restaurar a prévia. Reabra a prévia.':'A prévia foi interrompida. Reabra a prévia.',detail.message)
 },opt);
 c.addEventListener('webglcontextlost',e=>{
   e.preventDefault();
   if(c===canvas&&phase!=='terminal'){revokeReducedGrant();failure('Contexto gráfico perdido. Aguarde a restauração ou reabra a prévia.',true,'lost')}
 },opt);
 // The engine listener replaces all resources later in this same dispatch.
 // Wait until every listener has run before submitting state to that context.
 c.addEventListener('webglcontextrestored',()=>setTimeout(()=>{
   if(c!==canvas||phase!=='lost'||!engine)return;
   try{
     if(engine.stats()?.terminal){failure('Não foi possível restaurar a prévia. Reabra a prévia.');return}
     applyPreviewState();previewReady()
   }catch(error){failTerminal('Não foi possível restaurar a prévia. Reabra a prévia.',error)}
 }),opt);
 c.addEventListener('pointerdown',e=>{
   if(!e.isPrimary||!ready||exporting||drag||studio.active())return;
   if(studio.down(e))return;
   if(e.button!==0&&!(e.button===2&&studio.standard()))return;
   studio.hide();c.focus({preventScroll:true});c.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,started:false,shift:e.shiftKey};
 },opt);
 c.addEventListener('pointermove',e=>{
   if(drag?.id!==e.pointerId||!ready)return;
   const height=Math.max(320,c.clientHeight),scale=360/height;
   const dx=e.clientX-drag.lastX,dy=e.clientY-drag.lastY;
   if(!drag.started){if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4)return;drag.started=true;c.classList.add('orbiting');}
   drag.lastX=e.clientX;drag.lastY=e.clientY;
   // Preserve each signed physical movement in arrival order; do not wrap it
   // into an absolute angle before the next rendering frame.
   requestTurn(drag.shift?0:dx*scale,dy*scale,drag.shift?dx*scale:0);
 },opt);
 const end=e=>{if(drag?.id!==e.pointerId)return;drag=null;c.classList.remove('orbiting')};c.addEventListener('lostpointercapture',end,opt);c.addEventListener('pointerup',end,opt);c.addEventListener('pointercancel',end,opt);
 c.addEventListener('wheel',e=>{if(!ready||exporting||studio.active())return;e.preventDefault();const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?c.clientHeight:1);requestCamera(framing((pendingCamera?.zoom??state.zoom)*Math.exp(-clamp(delta,-270,270)*.0017),e));},{...opt,passive:false});
 c.addEventListener('keydown',e=>{if(!ready||exporting||studio.active())return;const step=e.shiftKey?.25:3,current={...state,...pendingCamera};
   if(e.key==='ArrowLeft')requestTurn(e.altKey?0:-step,0,e.altKey?-step:0);
   else if(e.key==='ArrowRight')requestTurn(e.altKey?0:step,0,e.altKey?step:0);
   else if(e.key==='ArrowUp')requestTurn(0,-step,0);
   else if(e.key==='ArrowDown')requestTurn(0,step,0);
   else if(e.key==='+'||e.key==='=')requestCamera(framing(current.zoom*1.08));
   else if(e.key==='-')requestCamera(framing(current.zoom/1.08));
   else return;e.preventDefault()},opt)
}
// Keep signed screen-space events in arrival order. The frame consumer
// combines small events and paces large ones, so delayed frames cannot reverse
// a >180 degree turn or erase a revolution through shortest-arc interpolation.
function requestTurn(h,v,r,fromSlider=false){
 const length=Math.hypot(h,v,r);
 if(![h,v,r].every(Number.isFinite)||!length)return;
 if(!fromSlider){if(h)delete rangeDisplay.azimuth;if(v)delete rangeDisplay.tilt;if(r)delete rangeDisplay.rotation}
 // Small ordered rotations retain direction over 180 degrees. Each segment
 // carries its own quaternion, so partial-frame consumption and immediate
 // persistence compose to exactly the same target even for combined axes.
 const parts=Math.ceil(length/40),delta=[h/parts,v/parts,r/parts];
 const wasIdle=turnQueue.length===0;
 for(let i=0;i<parts;i++)turnQueue.push({delta:delta.slice(),quaternion:Q.turn(identityQuat,...delta)});
 if(wasIdle)updateButtons();scheduleCamera()
}
function cancelCameraQueue(){
 const wasBusy=turnQueue.length>0||pendingCamera!==null;
 if(cameraFrame)cancelAnimationFrame(cameraFrame);
 cameraFrame=0;pendingCamera=null;turnQueue.length=0;rangeGesture=null;lastOrbitFrame=0;
 if(wasBusy&&state)updateButtons()
}
function scheduleCamera(){
 if(cameraFrame)return;
 cameraFrame=requestAnimationFrame(now=>{
   cameraFrame=0;
   if(!ready||exporting){pendingCamera=null;turnQueue.length=0;lastOrbitFrame=0;updateButtons();return}
   const p={...pendingCamera};pendingCamera=null;
   if(turnQueue.length){
     // Bound the path length delivered per rendered frame and per second.
     // The 1500 deg/s cap keeps the engine's smoothing well below 180 deg of
     // backlog at high refresh rates; normal small gestures remain immediate.
     const elapsed=lastOrbitFrame?clamp(now-lastOrbitFrame,1,50):1000/60;
     let budget=Math.min(45,elapsed*1.5);lastOrbitFrame=now;
     while(turnQueue.length&&budget>1e-7){
       const item=turnQueue[0],d=item.delta,len=Math.hypot(...d),fraction=Math.min(1,budget/len);
       const [h,v,r]=d.map(x=>x*fraction);
       if(h)p.azimuth=wrap((p.azimuth??state.azimuth)+h);
       if(v)p.tilt=wrapSigned((p.tilt??state.tilt)+v);
       if(r)p.rotation=wrap((p.rotation??state.rotation)+r);
       const applied=Q.slerp(identityQuat,item.quaternion,fraction);
       p.cameraQuat=Q.norm(Q.mul(applied,p.cameraQuat??state.cameraQuat??Q.legacy(state)));
       budget-=len*fraction;
       if(fraction>=1-1e-10)turnQueue.shift();
       else {item.delta=d.map(x=>x*(1-fraction));item.quaternion=Q.slerp(identityQuat,item.quaternion,1-fraction)}
     }
     if(!turnQueue.length)lastOrbitFrame=0
   }
   if(Object.keys(p).length){change(p,true,false,true);for(const k of Object.keys(p))if($(k))paintRange(k);syncCapabilities()}
   if(turnQueue.length||pendingCamera)scheduleCamera();else updateButtons()
 })
}
function requestCamera(patch){
 if(Object.hasOwn(patch,'cameraQuat')){clearRangeDisplay();if(turnQueue.length){turnQueue.length=0;lastOrbitFrame=0;updateButtons()}}
 pendingCamera={...pendingCamera,...patch};updateButtons();scheduleCamera()
}
function requestRange(id,value,continuing=false){
 if(id==='zoom'){
  const p=framing(value);
  if(pendingCamera)Object.assign(pendingCamera,p);
  change(p);updateButtons();return
 }
 if(!['azimuth','tilt','rotation'].includes(id)){change({[id]:value});return}
 // The requested value is separate from the currently animated camera pose.
 // If a new gesture interrupts a pending one, start from the actual pose.
 let start=rangeGesture?.value;
 if(!continuing||rangeGesture?.id!==id){
   const interrupted=turnQueue.length>0;
   const axis={azimuth:0,tilt:1,rotation:2}[id];
   // A new axis does not supersede an earlier axis: preserve its queued path
   // and start from this axis's pending target. A new gesture on the same
   // axis still replaces the old path, from the pose already applied.
   const differentAxis=interrupted&&!turnQueue.some(item=>Math.abs(item.delta[axis])>1e-7);
   if(differentAxis){
     start=rangeDisplay[id]??intendedState()[id];
     rangeGesture=null
   }else{
     start=interrupted?state[id]:(rangeDisplay[id]??state[id]);
     cancelCameraQueue();
     if(interrupted){clearRangeDisplay();for(const axisId of ['azimuth','tilt','rotation'])paintRange(axisId)}
   }
   if(continuing)rangeGesture={id,value:start}
 }
 const d=value-(rangeGesture?.value??start);
 if(rangeGesture)rangeGesture.value=value;
 rangeDisplay[id]=value;paintRange(id);
 requestTurn(id==='azimuth'?d:0,id==='tilt'?d:0,id==='rotation'?d:0,true)
}
function applyPreviewState(){
 reconcileMotionPreference();
 engine.lifecycle({visible:!document.hidden});
 // The persisted mode stays intact. A paused fresh/restored context draws one requested pose.
 engine.pause(effectivePaused());engine.set({...state})
}
function applyMotionDevice(){
 if(ready)try{engine.pause(effectivePaused())}catch(error){failTerminal('A prévia foi interrompida. Reabra a prévia.',error)}
}
function applyPause(){
 reconcileMotionPreference();applyMotionDevice();studio?.motionChanged();updateButtons()
}
function motionChanged(){
 // One reconciliation, one notification; gate callbacks never notify Studio.
 if(reconcileMotionPreference()){applyMotionDevice();studio?.motionChanged();updateButtons()}
}
function startPreview(replace=false){
 if(replace){
   revokeReducedGrant();retirePreview();
   const fresh=canvas.cloneNode(false);fresh.removeAttribute('width');fresh.removeAttribute('height');canvas.replaceWith(fresh);canvas=fresh
 }
 phase='initial';ready=false;bindCanvas(canvas);
 try{
   engine=SCAR.create(canvas,{...state});
   if(phase==='terminal')return;
   applyPreviewState();previewReady()
 }catch(error){failTerminal('Não foi possível iniciar a prévia gráfica. Reabra a prévia.',error)}
}
function change(patch,render=true,explicitMode=false,fromCamera=false){const preferenceChanged=reconcileMotionPreference();clearTimeout(noticeTimer);$('status').hidden=true;
 if(!fromCamera&&['azimuth','tilt','rotation','cameraQuat'].some(k=>Object.hasOwn(patch,k))){cancelCameraQueue();clearRangeDisplay()}
 if(state&&!Object.hasOwn(patch,'cameraQuat')&&['azimuth','tilt','rotation'].some(k=>Object.hasOwn(patch,k))){
  const d=k=>Object.hasOwn(patch,k)?Q.delta(patch[k],state[k]):0;
  patch={...patch,cameraQuat:Q.turn(state.cameraQuat??Q.legacy(state),d('azimuth'),d('tilt'),d('rotation'))};
 }
 const modeEdit=Object.hasOwn(patch,'mode');
 if(modeEdit){
   if(patch.mode==='static'){paused=false;motionGranted=false;motionBlocked=motionBlocked||motionPreference.matches}
   else if(explicitMode){motionGranted=true;motionBlocked=false;paused=false}
   else if(motionPreference.matches&&!motionGranted)motionBlocked=true
 }
 Object.assign(state,patch);
 if(render&&ready)try{if(modeEdit||preferenceChanged)engine.pause(effectivePaused());if(Object.hasOwn(patch,'cameraQuat')||Object.hasOwn(patch,'zoom'))lastCameraEdit=performance.now();engine.set(patch)}catch(error){failTerminal('Falha ao atualizar a prévia. Reabra a prévia.',error)}
 if(preferenceChanged&&(!render||!ready))applyMotionDevice();
 if(preferenceChanged||modeEdit||Object.hasOwn(patch,'speed')){studio.motionChanged();updateButtons()}
 if(!fromCamera&&!studio.standard())syncGalaxias();
 queueSave()
}
function load(project){
 const flat=SCAR.fromProject(project);if(flat.zoom>2)throw Error("Preset fora da faixa v1");if(flat.native)Object.assign(flat,monitor(),{preset:'native'});else flat.preset??='custom';
 if((!flat.native&&(![flat.width,flat.height].every(n=>Number.isInteger(n)&&n>=256&&n<=8192)||flat.width*flat.height>16777216))||
 groups.some(id=>![...$(id).children].some(b=>b.value===flat[id]))||
 !Number.isInteger(flat.seed)||flat.seed<0||flat.seed>4294967295||
 ranges.some(([id,,min,max])=>!Number.isFinite(flat[id])||flat[id]<min||flat[id]>max))throw new Error('Preset inválido');
 return flat
}
const tablist=document.querySelector('.tabs'),tabRail=document.createElement('span');
tabRail.className='tab-rail';tabRail.setAttribute('aria-hidden','true');tablist.append(tabRail);
let activeTab='shape';const tabScroll=new Map();
function moveTabRail(tab){const t=tab.getBoundingClientRect(),n=tablist.getBoundingClientRect();tabRail.style.width=t.width+'px';tabRail.style.transform='translateX('+(t.left-n.left)+'px)'}
requestAnimationFrame(()=>moveTabRail($('tab-shape')));
if(window.ResizeObserver)new ResizeObserver(()=>moveTabRail($('tab-'+activeTab))).observe(tablist);
function selectTab(name,focus=false){
 const target=$('tab-'+name),next=$('view-'+name);if(!target||!next)return;
 if(name===activeTab){if(focus)target.focus({preventScroll:true});return}
 const old=$('view-'+activeTab),content=$('panelContent');
 tabScroll.set(activeTab,content.scrollTop);
 const shouldFocus=focus||old.contains(document.activeElement);
 // Swap the content atomically. Only the incoming panel has an entrance motion.
 for(const v of document.querySelectorAll('[role=tabpanel]')){
   v.getAnimations().forEach(a=>a.cancel());
   const active=v===next;v.hidden=!active;v.inert=!active;
 }
 for(const t of tablist.querySelectorAll('[role=tab]')){
   const active=t===target;t.setAttribute('aria-selected',active);t.tabIndex=active?0:-1
 }
 activeTab=name;content.scrollTop=tabScroll.get(name)??0;moveTabRail(target);if(shouldFocus)target.focus({preventScroll:true})
}
function setFocus(yes){
 motionChanged();
 app.classList.toggle('focus-mode',yes);$('closeFocus').hidden=!yes;
 for(const el of document.querySelectorAll('.app-chrome'))el.inert=yes;
 $(yes?'closeFocus':'focus').focus({preventScroll:true})
}
if(!window.UniverseStudio||!window.UniverseMaterial||!window.UniversePaint||!window.SCAR||SCAR.version!=='R10'){failure('Motor gráfico indisponível. Verifique o arquivo motor.js.',false);document.querySelectorAll('.app-chrome').forEach(e=>e.inert=true);return}
for(const [id,label,min,max,unit,container,step=1] of ranges){
 const item=document.createElement('div');item.className='range';
 const row=document.createElement('div');row.className='range-row';
 const labelEl=document.createElement('label');labelEl.htmlFor=id;labelEl.textContent=label;
 const read=document.createElement('span');read.className='range-read';const output=document.createElement('input');output.type='number';output.id=id+'Value';output.min=min;output.max=max;output.step=step;output.setAttribute('aria-label',label+' valor preciso');const units=document.createElement('span');units.textContent=unit;read.append(output,units);output.addEventListener('change',()=>{if(!Number.isFinite(output.valueAsNumber)){paintRange(id);return}requestRange(id,Number(clamp(Math.round((output.valueAsNumber-min)/step)*step+min,min,max).toFixed(2)));if(!['azimuth','tilt','rotation'].includes(id))paintRange(id);syncCapabilities()});output.addEventListener('keydown',e=>{if(e.key==='Enter')output.blur();if(e.key==='Escape'){paintRange(id);output.blur()}});
 const input=document.createElement('input');input.id=id;input.type='range';input.min=min;input.max=max;input.step=step;input.dataset.unit=unit;
 if(['azimuth','tilt','rotation'].includes(id)){const help='Giro acumulado: a orientação 3D também depende do trajeto. Use Restaurar câmera para voltar à referência.';labelEl.title=help;input.title=help;output.title=help;input.setAttribute('aria-description',help);output.setAttribute('aria-description',help)}
 row.append(labelEl,read);item.append(row,input);$(container).append(item);
 input.addEventListener('input',e=>{requestRange(id,e.target.valueAsNumber,true);if(!['azimuth','tilt','rotation'].includes(id))paintRange(id);syncCapabilities()});
 input.addEventListener('change',()=>{if(rangeGesture?.id===id){rangeGesture=null;if(!turnQueue.length)paintRange(id)}})
}
studio=UniverseStudio({initial,load,intendedState,state:()=>state,engine:()=>engine,canvas:()=>canvas,change,sync,
 orbiting:()=>!!drag,ready:()=>ready,busy:()=>exporting,queueSave,notice,
 brushMotionAllowed,
 settled:()=>!turnQueue.length&&!pendingCamera&&cameraSettled()});
try{
 const saved=JSON.parse(localStorage.getItem(storageKey)||'null');
 if(![2,3].includes(saved?.schemaVersion))state=studio.start();
 if(saved)state=studio.decode(saved);
}catch{state??=studio.start();notice('Não foi possível restaurar a última sessão. Tente recarregar a pagina.')}

if(window.UniverseGalaxias)galaxias=UniverseGalaxias.mount({onSelect:id=>{
 if(exporting||drag||studio.active())return;
 const patch=UniverseGalaxias.apply(id);
 if(!patch)return;
 if(studio.standard())studio.switchScene(patch.type);
 change({...patch,paintField:null,panX:0,panY:0});sync();
 if(!$('type').hidden)$('recommended').click();
 $('panelContent').scrollTop=0;$('recommended').focus({preventScroll:true});
}});
observedReduced=motionPreference.matches;motionBlocked=observedReduced;motionPreference.addEventListener('change',motionChanged);sync();
$('cameraReset').addEventListener('click',()=>requestCamera({azimuth:SCAR.defaults.azimuth,tilt:SCAR.defaults.tilt,rotation:SCAR.defaults.rotation,zoom:SCAR.defaults.zoom,panX:0,panY:0,cameraQuat:Q.legacy(SCAR.defaults)}));
$('zoomIn').addEventListener('click',()=>requestCamera(framing((pendingCamera?.zoom??state.zoom)*1.1)));$('zoomOut').addEventListener('click',()=>requestCamera(framing((pendingCamera?.zoom??state.zoom)/1.1)));
$('retry').addEventListener('click',()=>startPreview(true));startPreview();
for(const id of groups)for(const btn of $(id).children)btn.addEventListener('click',()=>{
 if(id==='type'){
  if(exporting||drag||studio.active())return;
  studio.switchScene(btn.value);
  if(galaxias&&UniverseGalaxias.items.some(v=>v.model.seed===state.seed)){
   const {quality,mode,speed}=state;
   change({...SCAR.defaults,quality,mode,speed,type:btn.value,cameraQuat:Q.legacy(SCAR.defaults)});sync();
  }
  return
 }
 if(state[id]===btn.value){
   const changed=reconcileMotionPreference();
   if(id==='mode'&&btn.value==='animated'&&motionBlocked){motionGranted=true;motionBlocked=false;paused=false;applyPause()}
   else if(changed)applyPause();
   return
 }
 change({[id]:btn.value},true,id==='mode');for(const b of $(id).children)b.setAttribute('aria-pressed',b===btn);
 if(id==='mode'){$('speed').closest('.range').hidden=state.mode!=='animated';updateButtons()}
});
/* Desloca somente o desenho, nunca a area clicavel, e apenas sob o ponteiro. */
for(const b of document.querySelectorAll('.types button')){
 b.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;const r=b.getBoundingClientRect();const x=Math.max(-3,Math.min(3,(e.clientX-r.left-r.width/2)*.07)),y=Math.max(-3,Math.min(3,(e.clientY-r.top-r.height/2)*.07));b.style.setProperty('--mx',x+'px');b.style.setProperty('--my',y+'px')});
 b.addEventListener('pointerleave',()=>{b.style.setProperty('--mx','0px');b.style.setProperty('--my','0px')});
}
for(const tab of document.querySelectorAll('[role=tab]')){
  // Native pointer focus must not precede selection of an inactive tab.
 tab.addEventListener('pointerdown',e=>{if(e.isPrimary&&e.button===0)e.preventDefault()});
 tab.addEventListener('click',()=>selectTab(tab.dataset.tab,true));
 tab.addEventListener('keydown',e=>{if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;e.preventDefault();const all=[...document.querySelectorAll('[role=tab]:not([hidden])')],i=all.indexOf(tab);const n=e.key==='Home'?0:e.key==='End'?all.length-1:(i+(e.key==='ArrowRight'?1:-1)+all.length)%all.length;selectTab(all[n].dataset.tab,true)})
}
$('seed').addEventListener('change',()=>{const v=$('seed').value.trim();if(!/^\d{1,10}$/.test(v)||Number(v)>4294967295)notice('Use uma semente inteira entre 0 e 4294967295.');else change({seed:Number(v)});$('seed').value=state.seed});
$('seed').addEventListener('keydown',e=>{if(e.key==='Escape')$('seed').value=state.seed;if(e.key==='Escape'||e.key==='Enter')$('seed').blur()});
$('shuffle').addEventListener('click',()=>{change({seed:randomSeed()});$('seed').value=state.seed});
$('reset').addEventListener('click',()=>{if(studio.reset())return;change({...SCAR.defaults,cameraQuat:Q.legacy(SCAR.defaults),quality:state.quality,mode:state.mode});sync();notice('Composição inicial restaurada. Saída e modo preservados.')});
$('pause').addEventListener('click',()=>{if(!ready)return;
 reconcileMotionPreference();
 if(motionBlocked){motionGranted=true;motionBlocked=false;paused=false}else paused=!paused;
 applyPause()
});
$('focus').addEventListener('click',()=>setFocus(true));$('closeFocus').addEventListener('click',()=>setFocus(false));
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&app.classList.contains('focus-mode'))setFocus(false)});
$('panelToggle').addEventListener('click',()=>{const hidden=app.classList.toggle('panel-hidden');$('panelWrap').inert=hidden;$('panelToggle').setAttribute('aria-expanded',String(!hidden));$('panelToggle').textContent=hidden?'Mostrar ajustes':'Ocultar ajustes'});
$('format').addEventListener('change',()=>{const format=$('format').value;document.querySelector('.dimensions').hidden=format!=='manual';if(format==='auto')change({native:true,preset:'native',...monitor()},false);else if(format==='manual')change({native:false,preset:'custom'},false);else{const [width,height]=format.split('x').map(Number);change({native:false,preset:resolutionTiers[format]||'custom',width,height},false)}$('width').value=state.width;$('height').value=state.height;dimensions()});
for(const id of ['width','height'])$(id).addEventListener('input',()=>{change({width:$('width').valueAsNumber,height:$('height').valueAsNumber},false);dimensions()});
window.addEventListener('resize',()=>{const size=monitor();$('format').options[0].textContent='Monitor · '+size.width+' × '+size.height;if(state.native&&(state.width!==size.width||state.height!==size.height)){change(size,false);$('width').value=state.width;$('height').value=state.height;dimensions()}});
$('open').addEventListener('click',()=>$('file').click());
$('file').addEventListener('change',async()=>{
 const file=$('file').files[0];if(!file)return;$('file').value='';
 try{
  if(file.size>1024*1024)throw Error();
  const documentData=JSON.parse((await file.text()).replace(/^\uFEFF/,''));
  if(exporting||studio.active()||drag){notice('Conclua o gesto antes de abrir um projeto.');return}
  const flat=studio.decode(documentData);change(flat);sync();
  notice(documentData.schemaVersion===1?'Preset carregado. Sua pintura continua no Standard.':'Projeto de pintura carregado.');
 }catch(error){notice(error instanceof RangeError?error.message:'Projeto incompatível. Escolha um JSON do Universe de até 1 MB.')}
});
window.addEventListener('focus',motionChanged);
document.addEventListener('visibilitychange',()=>{motionChanged();if(document.hidden){studio.stop();studio.hide();saveLocal();if(settleFrame)cancelAnimationFrame(settleFrame);settleFrame=0}if(ready)try{engine.lifecycle({visible:!document.hidden});if(!document.hidden)updateButtons()}catch(error){failTerminal('A prévia foi interrompida. Reabra a prévia.',error)}});
window.addEventListener('pagehide',e=>{studio.stop();saveLocal();if(!e.persisted){pageRetired=true;retirePreview()}});
})();