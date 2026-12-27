/* Universe Campo RD01. The pointer gesture and the scene being edited are
 * separate decisions. No preset is composed underneath a painted scene. */
(function(root){
'use strict';
const {Field,unproject,CRITICAL,FULL}=root.UniversePaint;
const defaults=()=>({kind:0,radius:205,power:72,plane:0,gravity:UniverseCampo.DEFAULT.brush,hover:UniverseCampo.DEFAULT.hover});
const $=id=>document.getElementById(id),app=$('app');
const blank=()=>({backgroundStars:78,nebulae:31,backgroundDepth:61,backgroundVariation:68});
function output(s){
 const {native,preset,width,height,quality,mode}=s;
 return {native,preset,width,height,quality,mode};
}
function validBrush(b){
 return b&&Number.isInteger(b.kind)&&b.kind>=0&&b.kind<=2&&
  Number.isInteger(b.radius)&&b.radius>=75&&b.radius<=420&&
  Number.isInteger(b.power)&&b.power>=10&&b.power<=100&&
  Number.isInteger(b.plane)&&b.plane>=-100&&b.plane<=100;
}
root.UniverseStudio=function(api){
 let brush=defaults(),parked={...api.initial(),paintField:null},tool='paint';
 let gesture=null,holdFrame=0,tailFrame=0,tail=null,orbitKey=false,over=null,toastShown=false;
 const standard=()=>!!api.state()?.paintField;
 const painting=()=>standard()&&tool==='paint'&&!orbitKey;
 const motionAllowed=api.brushMotionAllowed;
 const field=()=>api.state().paintField;
 function start(){return {...api.initial(),...blank(),paintField:new Field()}}
 function encode(live,manual=false){
  if(manual&&!live.paintField)return SCAR.toProject(live);
  const a=live.paintField?live:parked,b=live.paintField?parked:live;
  return {product:'Universe',schemaVersion:3,workspace:'pintura-campo-rd01',
    field:a.paintField.flow.snapshot(),frame:[a.zoom,a.panX||0,a.panY||0],selected:live.paintField?'standard':'recommended',
    standard:SCAR.toProject({...a,...output(live),zoom:Math.min(2,a.zoom)}),recommended:SCAR.toProject({...b,...output(live)}),
    brush:{...brush},strokes:a.paintField.snapshot()};
 }
 function decode(project){
  if(project?.schemaVersion===1){
   const v1=api.load(project);
   if(standard())parked=api.intendedState();
   return {...v1,paintField:null};
  }
  const legacy=project?.schemaVersion===2&&project.workspace==='pintura-r01';
  const current=project?.schemaVersion===3&&project.workspace==='pintura-campo-rd01';
  if(project?.product!=='Universe'||(!legacy&&!current)||
    !['standard','recommended'].includes(project.selected)||!validBrush(project.brush)||
    !Array.isArray(project.strokes))throw Error('Projeto de pintura inválido.');
  // Decode everything before committing either scene.
  const a={...api.load(project.standard),paintField:null},b={...api.load(project.recommended),paintField:null};
  if(a.zoom>2||b.zoom>2)throw Error('Zoom legado inválido.');
  if(current){
   const z=project.frame;
   if(!project.field||!Array.isArray(z)||z.length!==3||!z.every(Number.isFinite)||z[0]<.6||z[0]>6||
      Math.min(2,z[0])!==a.zoom||Math.max(Math.abs(z[1]),Math.abs(z[2]))>Math.max(0,z[0]-1)*3+.00001)
     throw Error('Enquadramento inválido.');
   [a.zoom,a.panX,a.panY]=z;
  }
  a.paintField=new Field(project.strokes,current?project.field:null);
  const chosen=project.selected==='standard';
  const {kind,radius,power,plane}=project.brush;
  brush={kind,radius,power,plane,gravity:a.paintField.flow.brush,hover:a.paintField.flow.hover};tool='paint';
  parked=chosen?b:a;
  return chosen?a:b;
 }
 function switchScene(type){
  if(gesture||api.orbiting()||api.busy())return;
  const current=api.state();
  if(!!current.paintField===!type){
   if(type&&type!==current.type){api.change({type});api.sync()}
   return;
  }
  const next={...parked,...output(current)};
  // Snapshot the queued target before the next scene cancels the renderer queue.
  parked=api.intendedState();
  if(type)next.type=type;
  else{tool='paint';expand(false)}
  api.change(next);api.sync();
 }
 function reset(){
  if(!standard())return false;
  if(gesture||api.busy())return true;
  const f=field();f.clear();brush=defaults();Object.assign(f.flow,UniverseCampo.DEFAULT);tool='paint';expand(false);
  api.change({...SCAR.defaults,...blank(),cameraQuat:UniverseOrientation.legacy(SCAR.defaults),
      mode:api.state().mode,quality:api.state().quality,paintField:f});
  api.sync();api.notice('Standard restaurado. Use Desfazer para recuperar a pintura.');
  return true;
 }
 function history(redo){
  if(!standard()||gesture||api.busy())return;
  if(redo?field().redo():field().undo()){
   api.engine()?.redraw(false);refresh();api.queueSave();
  }
 }
 function expand(yes){
  $('recommended').setAttribute('aria-expanded',String(yes));$('type').hidden=!yes;
 }
 function refresh(){
  if(!standard())return;
  const f=field(),n=f.cores.length;
  syncGravity();
  $('undoPaint').disabled=!f.canUndo||!!gesture;
  $('redoPaint').disabled=!f.canRedo||!!gesture;
  const text='Núcleos '+n+' / 3';
  if($('coreReadout').textContent!==text)$('coreReadout').textContent=text;
  document.querySelectorAll('.nuclei-lights i').forEach((el,i)=>el.classList.toggle('lit',i<n));
  const help=f.full?'Limite físico atingido. O fluxo visual é temporário; salve ou desfaça para continuar a composição.':
   n===3?'Três núcleos formados. Novas concentrações se curvam em braços.':
   tool==='orbit'?'Arraste para girar em 360°. Segure Shift para girar no eixo da câmera.':
   'Alt + roda ajusta a distorção do hover. Botão direito para orbitar.';
  if($('brushNote').textContent!==help)$('brushNote').textContent=help;
 }
 function updateTool(){
  const enabled=standard(),active=painting();
  if(enabled)field().brushTool=active;
  app.classList.toggle('brushing',active);
  $('brushDock').hidden=!enabled;
  $('paintTool').setAttribute('aria-pressed',String(active));
  $('orbitTool').setAttribute('aria-pressed',String(!active));
  if(!active)hide();
  $('brushCursor').style.setProperty('--progress',100);
  $('sceneKicker').textContent=enabled?'CAMPO DE CRIAÇÃO':'GALÁXIAS RECOMENDADAS';
  $('sceneHint').textContent=active?'Arraste para pintar · Segure para formar um núcleo':'Arraste para orbitar · Roda para aproximar';
  if(enabled){
   $('sceneTitle').textContent='Standard';
   api.canvas().setAttribute('aria-label','Pintura Standard. B para pintar, O para orbitar. Segure para formar um núcleo. Setas para girar, mais e menos para aproximar. Ctrl Z para desfazer.');
   refresh();
  }
 }
 function setTool(value){
  if(gesture||api.orbiting()||api.busy())return;
  if(!standard())switchScene();
  tool=value;updateTool();
 }
 function updateBrush(){
  app.dataset.brush=String(brush.kind);
  for(const b of $('brushes').children)b.setAttribute('aria-pressed',String(Number(b.value)===brush.kind));
  for(const key of ['power','gravity','hover','radius','plane']){
   const input=$('brush-'+key),v=brush[key];
   input.value=v;
   input.style.setProperty('--level',100*(v-Number(input.min))/(Number(input.max)-Number(input.min))+'%');
   const text=key==='plane'?(v===0?'Centro':Math.abs(v)+'% '+(v>0?'perto':'fundo')):
     key==='radius'?(v/10).toLocaleString('pt-BR')+'%':v+'%';
   $('brush-'+key+'-value').textContent=text;input.setAttribute('aria-valuetext',text);
  }
  for(const b of document.querySelectorAll('[data-z]'))b.classList.toggle('current',+b.dataset.z===brush.plane);
  if(over&&!gesture&&painting())locate(over);
 }
 function sync(){
  const yes=standard();$('gravityControls').hidden=!yes;
  $('presetSeed').hidden=$('rangesShape').hidden=yes;
  $('brushPanel').hidden=!yes;$('returnStandard').hidden=yes;
  $('reset').title=yes?'Limpar a pintura e restaurar a vista':'Restaurar a composição recomendada';
  if(yes)for(const b of $('type').children)b.setAttribute('aria-pressed','false');
  $('tab-shape').lastChild.textContent=yes?'Criar':'Forma';
  updateBrush();updateTool();
 }
 function hide(){over=null;$('brushCursor').hidden=true;api.canvas().style.removeProperty('cursor')}
 function locate(event){
  if(!painting()||!api.ready()||api.busy()){hide();return null}
  const c=api.canvas(),r=c.getBoundingClientRect(),x=event.clientX-r.left,y=event.clientY-r.top;
  if(x<0||x>r.width||y<0||y>r.height){hide();return null}
  const view=gesture?.view||api.engine().paintView();
  const a=unproject(view,x,y,(gesture?.plane??brush.plane)*.008);
  if(!a){hide();c.style.cursor='not-allowed';return null}
  c.style.removeProperty('cursor');
  over={clientX:event.clientX,clientY:event.clientY};
  const cursor=$('brushCursor'),size=2*a.px*(gesture?.radius??brush.radius)*.001;
  cursor.style.transform='translate3d('+(x-size/2)+'px,'+(y-size/2)+'px,0)';
  cursor.style.setProperty('--diameter',size+'px');
  cursor.hidden=false;
  return a;
 }
 // A fixed, temporary pool is separate from the persistent field and save data.
 function clearTail(){
  if(tailFrame)cancelAnimationFrame(tailFrame);tailFrame=0;
  if(tail&&tail.field.brushEcho===tail.echo)tail.field.brushEcho=null;
  tail=null;
 }
 function clearGestureEcho(g){
  if(!g?.echo)return false;
  if(g.field.brushEcho===g.echo)g.field.brushEcho=null;
  g.echo=null;g.echoEmitting=false;return true;
 }
 function discardMotion(){
  $('brushCursor').classList.remove('moving');
  const hadTail=!!tail;if(hadTail)clearTail();
  const hadEcho=clearGestureEcho(gesture);
  if((hadTail||hadEcho)&&api.ready())api.engine().redraw(!!gesture);
 }
 function motionChanged(){
  // Keep actual painting in all modes; only the saturated animation is optional.
  if(gesture){renderGesture();return}
  const animate=motionAllowed();if(!animate)discardMotion();
  $('brushCursor').classList.toggle('moving',animate);
 }
 function tailPump(now){
  tailFrame=0;
  if(!tail||document.hidden||!api.ready()||field()!==tail.field){clearTail();return}
  if(!motionAllowed()){discardMotion();return}
  const t=tail;
  if(!t.echo.advance(now,false,t.point,t.field)){clearTail();api.engine().redraw(false);return}
  if(now-t.drawn>=33){t.drawn=now;api.engine().redraw(false)}
  tailFrame=requestAnimationFrame(tailPump);
 }
 function renderGesture(){
  if(!gesture)return;
  const f=gesture.field,animate=motionAllowed();
  if(!animate)discardMotion();
  if(f.version!==gesture.version){
   gesture.version=f.version;
   api.engine().redraw(true);
   const charge=Math.min(1,f.lastDensity/gesture.goal);
   $('brushCursor').style.setProperty('--progress',100*(1-charge));
   if(f.cores.length!==gesture.n||f.full){
    gesture.n=f.cores.length;refresh();
   }
  }
  const limited=!!f.saturated,cursor=$('brushCursor');
  cursor.classList.toggle('limited',limited);cursor.classList.toggle('moving',animate);
  // An unsaturated held pointer still deposits at the original fixed time flux.
  // Once physically saturated, static/reduced modes return to event-driven idle.
  if(limited&&!animate){if(holdFrame)cancelAnimationFrame(holdFrame);holdFrame=0}
  else if(!holdFrame&&!document.hidden)holdFrame=requestAnimationFrame(pump);
 }
 function pump(now){
  holdFrame=0;
  if(!gesture||document.hidden||!api.ready())return;
  // Fixed time flux is maintained by Field independently of frame rate.
  const g=gesture,f=g.field,animate=motionAllowed();
  if(!animate)discardMotion();
  if(!g.visualOnly)f.extend(now);
  const limited=!!f.saturated;
  if(animate&&limited){
   if(!g.echo)g.echo=new UniverseBrushEcho.Echo(g.brush,g.normal);
   f.brushEcho=g.echo;g.echo.advance(now,true,g.point,f);g.echoEmitting=true;
  }else if(g.echo){
   if(g.echoEmitting){g.echo.release();g.echoEmitting=false}
   if(!g.echo.advance(now,false,g.point,f)){if(f.brushEcho===g.echo)f.brushEcho=null;g.echo=null}
  }
  if(g.echo&&now-g.lastEchoDraw>=33){g.lastEchoDraw=now;api.engine().redraw(true)}
  renderGesture();
 }
 function down(e){
  if(e.button!==0||!painting())return false;
  if(gesture||api.orbiting()||!api.ready()||api.busy())return true;
  motionAllowed();
  if(!api.settled()){api.notice('A câmera ainda está em movimento.');return true}
  const f=field(),v=api.engine().paintView(),a=locate(e);
  if(!a){api.notice('Aproxime a câmera para alcançar essa região.');return true}
  clearTail();
  const visualOnly=f.full;
  if(visualOnly)api.notice('Limite físico atingido. O fluxo visual é temporário.');
  const c=api.canvas();
  e.preventDefault();c.focus({preventScroll:true});c.setPointerCapture(e.pointerId);
  const version=f.version,n=f.cores.length;
  if(!visualOnly&&!f.begin(brush,a.normal,a.point,e.timeStamp)){c.releasePointerCapture(e.pointerId);return true}
  gesture={field:f,id:e.pointerId,view:v,version,n,goal:n===3?FULL:CRITICAL,radius:brush.radius,plane:brush.plane,brush:{...brush},normal:a.normal,point:a.point,visualOnly,echo:null,echoEmitting:false,lastEchoDraw:0};
  app.classList.add('depositing');
  if(version===f.version)api.engine().redraw(true);
  refresh();renderGesture();return true;
 }
 function move(e){
  if(!gesture){
   if(e.isPrimary&&!e.buttons&&e.pointerType!=='touch')locate(e);
   else if(e.buttons)hide();
   return;
  }
  if(gesture.id!==e.pointerId)return;
  if(!(e.buttons&1)){stop(e);return}
  const events=e.getCoalescedEvents?.()||[];
  const samples=events.length?events:[e];
  for(let i=0;i<samples.length;i++){
   const event=samples[i],a=locate(event);
   if(!a){stop(event);return}
   gesture.point=a.point;
   if(!gesture.visualOnly)gesture.field.feed(event.timeStamp,a.point);
  }
  renderGesture();
 }
 function stop(e,silent=false){
  if(!gesture){if(!e||document.hidden)clearTail();return}
  if(e&&e.pointerId!==gesture.id)return;
  const active=gesture,c=api.canvas(),f=active.field;
  if(holdFrame)cancelAnimationFrame(holdFrame);holdFrame=0;
  const p=e?.type==='pointerup'?locate(e)?.point:null;
  if(!active.visualOnly)f.end(e?.timeStamp??performance.now(),p);
  gesture=null;
  $('brushCursor').classList.remove('limited');
  $('brushCursor').classList.toggle('moving',motionAllowed());
  if(active.echo){
   if(e&&!document.hidden&&api.ready()&&motionAllowed()){
    active.echo.release();tail={field:f,echo:active.echo,point:active.point,drawn:0};
    tailFrame=requestAnimationFrame(tailPump);
   }else if(f.brushEcho===active.echo)f.brushEcho=null;
  }
  if(c.hasPointerCapture(active.id))c.releasePointerCapture(active.id);
  app.classList.remove('depositing');
  $('brushCursor').style.setProperty('--progress',100);
  if(!e||e.type!=='pointerup'||e.pointerType==='touch')hide();
  if(!silent&&api.ready())api.engine().redraw(false);
  refresh();api.queueSave();
 }
 function applyHover(value,notify=false){
  const f=field(),gain=Math.max(0,Math.min(100,Math.round(value)));
  brush.hover=f.flow.hover=gain;
  const eng=api.engine(),view=eng?.stats();
  if(view&&(view.fluidActive||view.eyeX||view.eyeY||view.targetX||view.targetY))eng.redraw();
  if(notify){
   updateBrush();api.queueSave();
   api.notice('Distorção do hover · '+gain+'%'+(api.state().mode==='static'?' · disponível em Animado':''));
  }
 }
 function bind(c,opt){
  c.addEventListener('wheel',e=>{
   if(!e.altKey||!standard()||api.busy()||!e.deltaY)return;
   e.preventDefault();e.stopImmediatePropagation();
   applyHover(brush.hover-Math.sign(e.deltaY)*(e.shiftKey?1:5),true);
  },{...opt,passive:false});
  c.addEventListener('pointermove',move,opt);
  c.addEventListener('pointerleave',()=>{if(!gesture)hide()},opt);
  c.addEventListener('contextmenu',e=>{if(standard())e.preventDefault()},opt);
  for(const name of ['lostpointercapture','pointerup','pointercancel'])c.addEventListener(name,e=>stop(e),opt);
 }
 function syncGravity(){
  if(!standard())return;
  const flow=field().flow;
  for(let i=-1;i<3;i++){
   const id=i<0?'field-gravity':'field-'+i,box=$(id).closest('.range');
   const v=i<0?flow.gravity:flow.sources[i]?.g;
   box.hidden=v==null;
   if(v==null)continue;
   $(id).value=v;$(id).style.setProperty('--level',v+'%');
   $(id).setAttribute('aria-valuetext',v+'%');$(id+'-value').textContent=v+'%';
  }
 }
 function init(){
  for(let i=-1;i<3;i++){
   const name=i<0?'Gravidade geral':'Núcleo '+(i+1);
   const block=document.createElement('div'),row=document.createElement('div');
   const label=document.createElement('label'),input=document.createElement('input'),out=document.createElement('output');
   block.className='range';row.className='range-row';label.textContent=name;
   input.type='range';input.id=i<0?'field-gravity':'field-'+i;input.min=0;input.max=100;input.step=1;
   input.title=label.title=i<0?'Escala a atração de todos os traços e núcleos.':'Atração deste núcleo pela ordem em que foi criado.';
   label.htmlFor=input.id;out.id=input.id+'-value';out.setAttribute('for',input.id);
   row.append(label,out);block.append(row,input);$('gravityRanges').append(block);
   input.addEventListener('input',()=>{
    if(!standard()||api.busy())return;
    const m=field().flow;
    if(i<0)m.gravity=input.valueAsNumber;
    else if(m.sources[i])m.sources[i].g=input.valueAsNumber;
    syncGravity();api.engine()?.redraw(false);api.queueSave();
   });
  }
  for(const [key,title,min,max,step,info] of [
   ['power','Fluxo de matéria',10,100,1,'Massa depositada por tempo e distância. Mais fluxo forma o núcleo mais cedo.'],
   ['gravity','Gravidade do pincel',0,100,1,'Concentra as estrelas do próximo traço e define a força de um núcleo que ele formar. Ajuste cada núcleo em Matéria.'],
   ['hover','Distorção do hover',0,100,1,'Na prévia animada, Alt + roda ou [ e ] ajustam o rastro mesmo durante o traço. Em zero, o cursor não distorce a imagem.'],
   ['radius','Raio',75,420,5,'Raio relativo à unidade de espaço do Universe'],
   ['plane','Plano de pintura',-100,100,1,'Profundidade da próxima pincelada em relação à câmera']
  ]){
   const block=document.createElement('div'),row=document.createElement('div');
   const label=document.createElement('label'),input=document.createElement('input'),out=document.createElement('output');
   block.className='range';row.className='range-row';label.textContent=title;
   input.type='range';input.id='brush-'+key;input.min=min;input.max=max;input.step=step;
   input.title=label.title=info;label.htmlFor=input.id;out.id=input.id+'-value';
   out.setAttribute('for',input.id);
   row.append(label,out);block.append(row,input);$('brushRanges').append(block);
   input.addEventListener('input',()=>{brush[key]=input.valueAsNumber;
    if(key==='gravity'&&standard())field().flow.brush=brush.gravity;
    if(key==='hover'&&standard())applyHover(brush.hover);
    updateBrush();api.queueSave()});
  }
  for(const b of $('brushes').children)b.addEventListener('click',()=>{
   brush.kind=Number(b.value);setTool('paint');updateBrush();api.queueSave();
  });
  for(const b of document.querySelectorAll('[data-z]'))b.addEventListener('click',()=>{
   brush.plane=+b.dataset.z;updateBrush();api.queueSave();
  });
  $('recommended').addEventListener('click',()=>expand($('type').hidden));
  $('returnStandard').addEventListener('click',()=>switchScene());
  $('paintTool').addEventListener('click',()=>setTool('paint'));
  $('orbitTool').addEventListener('click',()=>setTool('orbit'));
  $('undoPaint').addEventListener('click',()=>history(false));
  $('redoPaint').addEventListener('click',()=>history(true));
  window.addEventListener('keydown',e=>{
   if(e.target.closest?.('input,select,textarea,[contenteditable=true]')||e.altKey||api.busy())return;
   const key=e.key.toLowerCase(),cmd=e.ctrlKey||e.metaKey;
   if(cmd&&standard()&&['z','y'].includes(key)){e.preventDefault();history(key==='y'||e.shiftKey);return}
   if(!cmd&&standard()&&(key==='['||key===']')){
    e.preventDefault();applyHover(brush.hover+(key===']'?5:-5),true);return;
   }
   if(cmd||gesture||api.orbiting()||e.repeat)return;
   if(key==='b')setTool('paint');
   if(key==='o'&&standard())setTool('orbit');
   if(key===' '&&standard()&&e.target===api.canvas()){
    e.preventDefault();orbitKey=true;updateTool();
   }
  });
  const releaseKey=()=>{if(orbitKey){orbitKey=false;updateTool()}};
  window.addEventListener('keyup',e=>{if(e.key===' ')releaseKey()});
  window.addEventListener('blur',()=>{stop();releaseKey();hide()});
  window.addEventListener('resize',()=>{stop();hide()});
 }
 init();
 return {start,decode,encode,reset,sync,standard,switchScene,bind,down,stop,hide,motionChanged,
  active:()=>!!gesture, storageFailed(){if(!toastShown){api.notice('Sem salvamento local no navegador. Sua pintura pode ser perdida ao fechar.');toastShown=true}}};
};
})(globalThis);
