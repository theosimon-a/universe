/* Universe Campo RD01 · especialização isolada do motor R10.2 / SCAR R30. */
(() => {
'use strict';
const types=['spiral','barred','elliptical','irregular'], tiers=['low','medium','high','ultra'];
const Q=window.UniverseOrientation;
const newDefaults=Object.freeze({armCount:3,symmetry:0,armPitch:50,armWidth:50,starSize:50,starDensity:50,backgroundStars:50,secondaryGalaxies:0,nebulae:0,backgroundDepth:50,backgroundVariation:50,zoom:1,azimuth:0});
const defaults=Object.freeze({...newDefaults,panX:0,panY:0,seed:213721,type:'spiral',hue:211,density:68,dust:66,core:62,tails:72,depth:55,tilt:48,rotation:344,speed:34,mode:'animated',quality:'medium'});
const limits={seed:[0,4294967295],hue:[0,360],tilt:[-180,180],rotation:[0,360],armCount:[2,6],zoom:[.6,6],panX:[-15,15],panY:[-15,15],azimuth:[0,360]};
function validate(p){
  for(const key of Object.keys(defaults)){
    const options={type:types,mode:['static','animated'],quality:tiers}[key];
    const [lo,hi]=limits[key]||[0,100],v=p[key];
    if(options?!options.includes(v):!Number.isFinite(v)||v<lo||v>hi||(['seed','armCount'].includes(key)&&!Number.isInteger(v)))throw Error('Parâmetro inválido · '+key);
  }
  if(p.cameraQuat!=null)Q.norm(p.cameraQuat);
  return p;
}
function checkSize(w,h){
  if(![w,h].every(x=>Number.isInteger(x)&&x>=256&&x<=8192)||w*h>16777216)throw new RangeError('Resolução incompatível. Use 256 a 8192 px por eixo e até 16.777.216 pixels.');
}
const formats={low:[1280,720],medium:[1920,1080],high:[2560,1440],ultra:[3840,2160]};
function toProject(p){
  p=validate({...defaults,...p});
  const preset=p.native?'native':p.preset??'custom';
  if(!p.native&&preset!=='custom'&&(!tiers.includes(preset)||formats[preset][0]!==p.width||formats[preset][1]!==p.height))throw Error('Preset de resolução incompatível.');
  if(!p.native)checkSize(p.width,p.height);
  const {seed,density,hue,dust,core,tails,depth,tilt,speed}=p;
  return {schemaVersion:1,product:'Universe',mode:p.mode,quality:p.quality,
    resolution:preset!=='custom'?{preset,width:null,height:null}:{preset,width:p.width,height:p.height},
    galaxy:{...Object.fromEntries(Object.keys(newDefaults).map(k=>[k,p[k]??newDefaults[k]])),modelId:p.type,seed,density,orientationDegrees:p.rotation,cameraQuaternion:Q.norm(p.cameraQuat??Q.legacy(p)),colors:[],morph:null,hue,dust,core,tails,depth,tilt,speed},
    target:{scope:'primary',monitorId:null},export:{format:'png'},
    playback:{targetFps:null,pauseOnFullscreen:true,pauseOnBatterySaver:true,pauseWhenHidden:true}};
}
function fromProject(p){
  const g=p?.galaxy,r=p?.resolution,b=p?.playback;
  function fields(obj,keys,extra=''){
    const required=keys.split(' '),allowed=required.concat(extra?extra.split(' '):[]);
    if(!obj||Array.isArray(obj)||required.some(k=>!Object.hasOwn(obj,k))||Object.keys(obj).some(k=>!allowed.includes(k)))throw Error('Campos incompatíveis com Universe v1.');
  }
  fields(p,'schemaVersion product mode resolution quality galaxy target export playback');
  fields(g,'modelId seed density orientationDegrees colors morph','cameraQuaternion hue dust core tails depth tilt speed '+Object.keys(newDefaults).join(' '));
  fields(r,'preset width height');
  fields(b,'targetFps pauseOnFullscreen pauseOnBatterySaver pauseWhenHidden');
  fields(p.target,'scope monitorId');
  fields(p.export,'format');
  if(p?.schemaVersion!==1||p.product!=='Universe'||!g||!r||!['custom','native',...tiers].includes(r.preset)||
     p.target?.scope!=='primary'||p.target.monitorId!==null||p.export?.format!=='png'||!Array.isArray(g.colors)||g.colors.length||
     g.morph!==null||b?.targetFps!==null||b.pauseOnFullscreen!==true||b.pauseOnBatterySaver!==true||b.pauseWhenHidden!==true)
    throw Error('Projeto incompatível com Universe R09.');
  const native=r.preset==='native';
  if(r.preset==='custom')checkSize(r.width,r.height);
  else if(r.width!==null||r.height!==null)throw Error('Dimensões nativas inválidas.');
  const [width,height]=formats[r.preset]||[r.width,r.height];
  const {seed}=g, {hue,dust,core,tails,depth,tilt,speed}={...defaults,...Object.fromEntries(Object.entries(g).filter(([,v])=>v!==null))};
  const density=g.density===null?defaults.density:g.density;
  const flat={panX:0,panY:0,...newDefaults,...Object.fromEntries(Object.keys(newDefaults).filter(k=>g[k]!=null).map(k=>[k,g[k]])),version:1,native,preset:r.preset,width,height,type:g.modelId===null?defaults.type:g.modelId,rotation:g.orientationDegrees===null?defaults.rotation:g.orientationDegrees,
    seed,density,hue,dust,core,tails,depth,tilt,speed,mode:p.mode,quality:p.quality};
  flat.cameraQuat=g.cameraQuaternion==null?Q.legacy(flat):Q.norm(g.cameraQuaternion);return validate(flat);
}
// Universe R09 • SCAR CORP • port of the production R30 renderer
const pixelCap=[2400000,1710000,1250000,820000];
const controlKeys=['panX','panY',...Object.keys(newDefaults),'hue','density','dust','core','tails','depth','tilt','rotation','speed'];
function seedVector(n){
 let i=(n^213721)>>>0;
 function next(){i=Math.imul(i^(i>>>16),0x7feb352d);i=Math.imul(i^(i>>>15),0x846ca68b);return ((i^(i>>>16))>>>0)/4294967296}
 return [next(),next(),next()];
}
function engine(canvas,initial,still=false){
 let target=validate({...defaults,...initial});target.cameraQuat=Q.norm(target.cameraQuat??Q.legacy(target));
 let state={...target,cameraQuat:target.cameraQuat.slice()},salt=seedVector(target.seed),desiredSalt=salt.slice();
 // Evaluate discontinuous shape decisions at fixed endpoints, never on a moving seed.
 let seedFrom=salt.slice(),seedTo=salt.slice(),seedPhase=1,seedMix=1;
 // Angle is measured in turns. Keep asymmetry by wrapping only whole turns.
 const maxRate=102/360, maxAccel=320/360;
 let spin=null,velocity=0,span=.91,direction=1,rate=1;
 function aim(){
   const speed=velocity;
   const brake=1.5*Math.abs(speed)/maxAccel;
   const start=salt[0],rest=start+.5*speed*brake;
   let arc=desiredSalt[0]-rest;arc-=Math.round(arc);
   // Quintic smoothstep: max slope 15/8 and max second derivative 10/sqrt(3).
   const distance=Math.abs(arc);
   const duration=distance<1e-10?0:Math.max(.91,1.875*distance/maxRate,Math.sqrt(5.774*distance/maxAccel));
   spin={elapsed:0,start,speed,brake,rest,arc,duration};
 }
 function advanceAngle(dt){
   if(!spin)return;
   const p=spin,t=p.elapsed+=dt;
   if(t<p.brake){
     const u=t/p.brake;
     velocity=p.speed*(1-u*u*(3-2*u));
     salt[0]=p.start+p.speed*p.brake*u*(1-u*u+.5*u*u*u);
   }else if(t<p.brake+p.duration){
     const u=(t-p.brake)/p.duration;
     salt[0]=p.rest+p.arc*u*u*u*(10-15*u+6*u*u);
     velocity=p.arc*30*u*u*(1-u)*(1-u)/p.duration;
   }else{
     salt[0]=desiredSalt[0];velocity=0;spin=null;
   }
 }
 function same(a,b){return a[0]===b[0]&&a[1]===b[1]&&a[2]===b[2]}
 function beginSeed(origin){
   seedFrom=origin;seedTo=desiredSalt.slice();direction=rate=1;
   span=Math.max(.91,spin?spin.duration+spin.brake-spin.elapsed:0);
   seedPhase=seedMix=same(origin,seedTo)?1:0;
 }
 function redirectSeed(){
   aim();
   if(seedPhase===1)beginSeed(seedTo);
   else if(seedPhase===0)beginSeed(seedFrom);
   else{
     // Keep the exact two procedural fields in flight. Ease back for an early
     // interruption, or coast to the nearer field, never speeding up the old mix.
     direction=same(desiredSalt,seedFrom)?-1:same(desiredSalt,seedTo)?1:seedPhase<.5?-1:1;
   }
 }
 function advanceSeed(dt){
   const step=Math.min(dt,.04);
   advanceAngle(step);
   if(seedPhase<1){
     const prev=rate;
     rate+=clamp(direction-rate,-12*step,12*step);
     seedPhase=clamp(seedPhase+step*(prev+rate)*.5/span,0,1);
     seedMix=seedPhase*seedPhase*(3-2*seedPhase);
     if(seedPhase===1||seedPhase===0){
       const endpoint=seedPhase===0?seedFrom:seedTo;
       salt[1]=endpoint[1];salt[2]=endpoint[2];
       beginSeed(endpoint);
     }
   }
   if(spin||seedPhase<1)animating=true;
 }
 const floorTier=()=>3-tiers.indexOf(target.quality);
 const useVolume=()=>!still&&perfTier>0;
 let weights=types.map(k=>+(state.type===k)),from=weights,to=weights,blend=1;
 const tint=new Float32Array(3);
 let closed=false,halt=false,hidden=false,host={},dirty=true,animating=false,job=false;
 let resized=true,inputTime=0,submitted=0,inputAge=0,lastTick=0,forcedW=0,forcedH=0;
 let exporter=null,sample=null,consuming=false;




// SCAR R30 · 3–4
let born=true,birthing=false,birth=born?1:0,birthT=0,life=born?8:0,phase=.20,time=0,tilt=.84,roll=-.28,yaw=0,eyeX=0,eyeY=0,targetX=0,targetY=0,flow=0,power=0,powerClock=0,powerTarget=0,idleClock=0,ignitionClock=2.1,wakeX=0,wakeY=0,mouse=null,locked=null,last=0,raf=0,W=1,H=1,D=1,S=1,lensX=0,lensY=0,baseS=1,quality=1,ready=false,soft=false,render=()=>{},renderer='',frameMs=16.7,slow=0,drawCalls=0,starCount=0,baseStarCount=0,oceanCount=0,trailCount=0,gpuMs=[],query=null,timer=null;
const DURATION=6.0;
const manualEco=false,perfMobile=false,rm={matches:false};

// SCAR R30 · 8–11
const DESKTOP_PERF=[{name:'high',m:1,o:1,d:1,step:1,fps:60,ign:1},{name:'balanced',m:.61,o:.39,d:.94,step:.86,fps:60,ign:.81},{name:'economic',m:.38,o:.20,d:.84,step:.72,fps:perfMobile||manualEco?30:60,ign:.62},{name:'minimum',m:.20,o:.085,d:.78,step:.58,fps:30,ign:.46}];
const PERF=perfMobile?[{name:'mobile-high',m:.78,o:.50,d:.91,step:.75,fps:30,ign:.70},{name:'mobile-balanced',m:.55,o:.29,d:.83,step:.60,fps:30,ign:.45},{name:'mobile-economic',m:.32,o:.15,d:.72,step:.40,fps:30,ign:.30},{name:'mobile-minimum',m:.17,o:.06,d:.62,step:.30,fps:30,ign:.20},{name:'mobile-rescue',m:.09,o:.025,d:.54,step:.25,fps:24,ign:.16}]:DESKTOP_PERF;
 let perfTier=floorTier(),perfOld=perfTier,perfTarget=perfTier,perfMix=1,perfLastRAF=0,perfNextEval=0,perfRaf=[],perfCPU=[],perfBad=0,perfGood=0,perfHold=0,perfCount=0,perfGPUFactor=1,perfLock=false,perfFrameDraws=0,perfFrameVertices=0,perfLodCounts=[],perfLastReason='startup';
function perc(a,q){if(!a.length)return 0;let b=a.slice().sort((x,y)=>x-y);return b[Math.min(b.length-1,Math.floor(b.length*q))]}
function perfDpr(){return still?1:Math.min(devicePixelRatio,Math.sqrt(pixelCap[perfTier]/(W*H)),[1.15,1,.93,.84][perfTier])}

// SCAR R30 · 13–25
function perfSetBuffer(){let d=perfDpr(),w=Math.max(1,Math.round(W*d)),h=Math.max(1,Math.round(H*d));D=d;if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;}
function perfChoose(next,reason,instant=false){next=clamp(Math.round(next),0,PERF.length-1);if(!instant&&next===perfTarget)return;perfLastReason=reason;perfOld=instant?next:perfTier;perfTarget=next;perfMix=instant?1:0;if(instant){perfTier=next;perfSetBuffer()}perfHold=performance.now()+4200;perfBad=perfGood=0;}
function perfAdvance(raw){if(birthing&&!perfMobile)return;if(perfMix<1){perfMix=Math.min(1,perfMix+raw/(perfMobile?420:850));if(perfMix>=1){perfTier=perfTarget;perfOld=perfTier;perfSetBuffer()}}}
function perfObserve(t,raw){if(perfMobile){if(raw>0&&raw<=1500){perfRaf.push(raw);if(perfRaf.length>36)perfRaf.shift()}if(perfLock||t<perfNextEval||perfRaf.length<8||perfMix<1)return;perfNextEval=t+750;let q=perc(perfRaf,.80),cpu=perc(perfCPU,.8),gpu=perc(gpuMs.slice(-24),.8)*perfGPUFactor;let severe=q>60||cpu>23||gpu>40,bad=q>29||cpu>14||gpu>27,good=q<19.8&&cpu<5&&(!timer||(gpu>0&&gpu<12));if(severe&&perfTier<3){perfChoose(3,'mobile severe frame budget',true);perfRaf.length=0;return}if(t<perfHold)return;if(severe&&perfTier===3){perfChoose(4,'mobile sustained overload');perfRaf.length=0;return}if(bad){perfBad++;perfGood=0}else if(good){perfGood++;perfBad=0}else{perfBad=perfGood=0}if(perfBad>=2&&perfTier<3){perfChoose(perfTier+1,'mobile frame budget');perfRaf.length=0}else if(perfGood>=12&&perfTier>(manualEco?2:1)&&!birthing){perfChoose(perfTier-1,'mobile sustained headroom');perfRaf.length=0}return}if(raw>0&&raw<180){perfRaf.push(raw);if(perfRaf.length>110)perfRaf.shift()}if(perfLock||t<perfNextEval||perfRaf.length<35)return;perfNextEval=t+850;if(perfMix<1||t<perfHold||birthing)return;let q=perc(perfRaf,.88),cpu=perc(perfCPU,.8),gpu=perc(gpuMs.slice(-40),.8)*perfGPUFactor,goal=1000/PERF[perfTier].fps;
let bad=q>(PERF[perfTier].fps===30?30:24)||cpu>goal*.68||(gpu>goal*.82);let good=q<19.7&&cpu<7.1&&(!gpu||gpu<11.0);if(bad){perfBad++;perfGood=0}else if(good){perfGood++;perfBad=0}else{perfBad=Math.max(0,perfBad-1);perfGood=0}
if(perfBad>=2&&perfTier<3)perfChoose(perfTier+1,'measured frame budget');else if(perfGood>=5&&perfTier>floorTier())perfChoose(perfTier-1,'measured sustained headroom');}
function perfSteps(){if(perfMobile)return Math.max(8,Math.round(35*PERF[perfTier].step));let orig=still?48:39;return Math.max(20,Math.round(orig*PERF[perfTier].step))}
function perfIgn(){return Math.max(perfMobile?1200:5000,Math.round((perfMobile?10000:W<700?16000:42000)*PERF[perfTier].ign))}
function perfRank(i){let v=(Math.imul(i,1664525)+1013904223)>>>0;v=(v^(v>>>16))>>>0;v=Math.imul(v,2246822519)>>>0;return (v&65535)/65535}
function perfDraw(mode,first,count){if(count<=0)return;gl.drawArrays(mode,first,count);perfFrameDraws++;perfFrameVertices+=count}
function perfInfo(){return {tier:perfTier,target:perfTarget,label:PERF[perfTier].name,transition:perfMix,mobileStart:perfMobile,manualEconomy:manualEco,dpr:D,steps:target.paintField?window.UniverseMaterial.stepBudget(perfTier,still):perfSteps(),targetFPS:PERF[perfTier].fps,mobileVolume:useVolume()?mobileVolumeScale():1,volumeCanvas:useVolume()?[mobileVolW,mobileVolH]:[canvas.width,canvas.height],frameDraws:perfFrameDraws,frameVertices:perfFrameVertices,lodCounts:perfLodCounts.slice(),gpuP80:perc(gpuMs.slice(-40),.8),rafP88:perc(perfRaf,.88),cpuP80:perc(perfCPU,.8),cpuSamples:perfCPU.length,reason:perfLastReason,frames:perfCount}}
let mobileVolW=0,mobileVolH=0;function mobileVolumeScale(){return [1,.82,.71,.59][perfTier]}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),smooth=(a,b,x)=>{let u=clamp((x-a)/(b-a),0,1);return u*u*(3-2*u)};

// SCAR R30 · 30–33
const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,premultipliedAlpha:false,powerPreference:perfMobile?'default':'high-performance'});if(!gl)throw Error('WebGL 2 indisponível.');
const rendererExt=gl.getExtension('WEBGL_debug_renderer_info');renderer=rendererExt?gl.getParameter(rendererExt.UNMASKED_RENDERER_WEBGL):'';soft=/swiftshader|llvmpipe|software|basic render/i.test(renderer);quality=soft?.55:1;if(soft&&!still)throw Error('Universe R09 requer aceleração WebGL 2.');

/* R21: local Eulerian velocity, advected Lagrangian material coordinates. No screen texture warp. */

// SCAR R30 · 34–34
const GX=still||floorTier()<2?52:44,GY=still||floorTier()<2?34:29,GN=GX*GY,fluidV=new Float32Array(GN*2),fluidNext=new Float32Array(GN*2),fluidD=new Float32Array(GN*2);let introX=0,introY=0,introHoldX=0,introHoldY=0,nucleusX=0,nucleusY=0,projectZ=0,projectEnabled=false,projectGravityEnabled=false;const ePower=[0,0,0],eClock=[0,0,0];let basePhase=.20,phaseOffset=0,phaseVelocity=0,phaseAlignGoal=0,phaseAlignLive=false,radialFlow=0,baseAngularRate=.028;let fluidEnabled=!perfMobile,starVariation=true,fluidTex=null,fluidActive=false,fluidMax=0,fluidSpeed=0,fluidAffected=0,fluidInput=null,fluidNow=0,fluidLast=0,fluidLastEvent=null,fluidDX=0,fluidDY=0,fluidAge=9,fluidTurn=0;

// SCAR R30 · 36–51
function fluidReset(){fluidV.fill(0);fluidD.fill(0);fluidNext.fill(0);fluidInput=fluidLastEvent=null;fluidAge=9;fluidDX=fluidDY=fluidTurn=fluidMax=fluidSpeed=fluidAffected=0;fluidActive=false;if(fluidTex)uploadFluid()}
function fluidSample(arr,x,y,k){let ix=clamp(x/W*GX-.5,0,GX-1.001),iy=clamp(y/H*GY-.5,0,GY-1.001),i=Math.floor(ix),j=Math.floor(iy),u=ix-i,v=iy-j,o=(j*GX+i)*2+k;return (arr[o]*(1-u)+arr[o+2]*u)*(1-v)+(arr[o+GX*2]*(1-u)+arr[o+GX*2+2]*u)*v}
function fluidPointer(x,y,stamp){if(fluidLastEvent){let dt=clamp((stamp-fluidLastEvent[2])/1000,.008,.12),dx=(x-fluidLastEvent[0])/dt,dy=(y-fluidLastEvent[1])/dt,mag=Math.hypot(dx,dy),gain=Math.min(1,2200/Math.max(1,mag));dx*=gain;dy*=gain;let cross=fluidDX*dy-fluidDY*dx,den=Math.max(1,Math.hypot(fluidDX,fluidDY)*Math.hypot(dx,dy));fluidTurn=.74*fluidTurn+.26*clamp(cross/den*4,-1,1);fluidDX=.28*fluidDX+.72*dx;fluidDY=.28*fluidDY+.72*dy;fluidAge=0;fluidInput=[x,y];fluidActive=true}fluidLastEvent=[x,y,stamp]}
function initFluid(){fluidTex=allocate('Texture');gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,fluidTex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RG16F,GX,GY,0,gl.RG,gl.FLOAT,fluidD);for(const x of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,x,gl.LINEAR);for(const x of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,x,gl.CLAMP_TO_EDGE);gl.activeTexture(gl.TEXTURE0)}
function uploadFluid(){gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,fluidTex);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,GX,GY,gl.RG,gl.FLOAT,fluidD);gl.activeTexture(gl.TEXTURE0)}
function advanceFluid(dt){if(!fluidEnabled||rm.matches||!fluidActive||!fluidTex)return;fluidAge+=dt;const speed=Math.hypot(fluidDX,fluidDY),input=fluidInput&&fluidAge<.115&&speed>12,decay=Math.exp(-dt*(fluidInput?1.76:3.65)),rad=Math.min(166,Math.max(70,Math.min(W,H)*.205)),r2=rad*rad,push=input?Math.min(1,speed/660):0,limit=Math.min(132,Math.min(W,H)*.18),edge=Math.max(18,rad*.32);let mx=0,mv=0,affected=0;
  const rampValue=1-Math.exp(-dt*15);for(let j=0;j<GY;j++)for(let i=0;i<GX;i++){let n=2*(j*GX+i),x=(i+.5)*W/GX,y=(j+.5)*H/GY,bx=x-fluidV[n]*dt,by=y-fluidV[n+1]*dt,u=fluidSample(fluidV,bx,by,0)*decay,v=fluidSample(fluidV,bx,by,1)*decay;if(input){let dx=x-fluidInput[0],dy=y-fluidInput[1],l2=dx*dx+dy*dy;if(l2<r2*2.2){let a=Math.exp(-l2/r2*2.15),d=Math.sqrt(l2),ramp=rampValue,out=push*430*d/rad*a,swirl=push*fluidTurn*690*d/rad*a;u+=(fluidDX*.70*a+out*dx/Math.max(8,d)-swirl*dy/Math.max(8,d))*ramp;v+=(fluidDY*.70*a+out*dy/Math.max(8,d)+swirl*dx/Math.max(8,d))*ramp}}
  let border=smooth(0,edge,Math.min(x,W-x,y,H-y)),m=Math.sqrt(u*u+v*v),cap=Math.min(1,680/Math.max(1,m));fluidNext[n]=u*cap*border;fluidNext[n+1]=v*cap*border;mv=Math.max(mv,m)}
  fluidV.set(fluidNext);
  for(let j=0;j<GY;j++)for(let i=0;i<GX;i++){let n=2*(j*GX+i),x=(i+.5)*W/GX,y=(j+.5)*H/GY,dx=fluidD[n],dy=fluidD[n+1],vx=fluidSample(fluidV,x+dx,y+dy,0),vy=fluidSample(fluidV,x+dx,y+dy,1);let returnRate=(fluidInput?1.05:2.48)+ .43*(1-smooth(0,48,Math.sqrt(dx*dx+dy*dy)));dx+=(vx-dx*returnRate)*dt;dy+=(vy-dy*returnRate)*dt;let len=Math.sqrt(dx*dx+dy*dy),c=Math.min(1,limit/Math.max(1,len));dx*=c;dy*=c;fluidD[n]=dx;fluidD[n+1]=dy;mx=Math.max(mx,len*c);if(len>2)affected++}
  // Constrain neighboring material-map gradients; prevent caustic line folding during strong circular input.
  const maxX=W/GX*.47,maxY=H/GY*.47;
  for(let pass=0;pass<4;pass++){
    let changed=false;
    for(let j=0;j<GY;j++)for(let i=0;i<GX;i++){
      const n=2*(j*GX+i);
      for(let axis=0;axis<2;axis++){
        if(axis===0?i+1>=GX:j+1>=GY)continue;
        const nb=axis===0?n+2:n+GX*2,dx=fluidD[nb]-fluidD[n],dy=fluidD[nb+1]-fluidD[n+1];
        const m2=dx*dx+dy*dy,c=axis===0?maxX:maxY;
        if(m2>c*c){
          const z=.5*(1-c/Math.sqrt(m2));
          fluidD[n]+=dx*z;fluidD[n+1]+=dy*z;fluidD[nb]-=dx*z;fluidD[nb+1]-=dy*z;changed=true;
        }
      }
    }
    if(!changed)break;
  }
  mx=0;affected=0;for(let n=0;n<fluidD.length;n+=2){let d=Math.sqrt(fluidD[n]*fluidD[n]+fluidD[n+1]*fluidD[n+1]);mx=Math.max(mx,d);if(d>2)affected++}fluidMax=mx;fluidSpeed=mv;fluidAffected=affected;if(!input&&mx<.15&&mv<.20){fluidReset();return}uploadFluid();
}

timer=gl.getExtension('EXT_disjoint_timer_query_webgl2');

let orbit=null,cameraQ=Q.legacy(target);
function inspect(view){
 strokeToken=null;
 if(view==null)orbit=null;
 else {
   const {azimuth,elevation,roll=state.rotation}=view;
   if(![azimuth,elevation,roll].every(Number.isFinite)||Math.abs(elevation)>90)throw RangeError('Vista orbital inválida.');
   orbit={azimuth:azimuth%360,elevation,roll:roll%360};
 }
 orient();dirty=true;schedule();
}
// SCAR R30 · 64–66
function camera(p){return Q.rotate(cameraQ,p)}
function inverseCamera(p,t=.84,r=-.28){let [x,y,z]=p,c=Math.cos(r),s=Math.sin(r),a=x*c+y*s,b=-x*s+y*c,ct=Math.cos(t),st=Math.sin(t);return [a,b*ct+z*st,-b*st+z*ct]}
function project(p){let [x,y,z]=camera(p),pers=3.4/(3.4-z);return [W*(.5+.5*lensX)+S*((x-eyeX)*pers+eyeX),H*(.49-.5*lensY)-S*((y-eyeY)*pers+eyeY)]}
function frameLens(){
 lensX=target.paintField?2*baseS*state.panX/W:0;
 lensY=target.paintField?2*baseS*state.panY/H:0;
}
function resize(){
 strokeToken=null;
 W=still?forcedW:Math.max(1,canvas.clientWidth);
 H=still?forcedH:Math.max(1,canvas.clientHeight);
 baseS=Math.min(W*.40,H*.356);S=baseS*state.zoom;frameLens();
 fluidReset();perfSetBuffer();resized=false;
}
function awake(){return !closed&&ready&&!hidden&&!document.hidden&&host.visible!==false&&!host.minimized&&!host.fullscreen&&!host.suspended&&!host.batterySaver&&!job}
let activityUntil=0,painting=false,strokeToken=null,brushSample=null;
 function hover(){
  return target.paintField?target.paintField.flow.hover*.01:1;
 }
function playing(){
 return !halt&&target.mode==='animated'&&target.speed>0&&
  (!target.paintField||(painting?!!(target.paintField.saturated&&target.paintField.brushEcho):(performance.now()<activityUntil||fluidActive||Math.abs(eyeX-targetX)+Math.abs(eyeY-targetY)>.0002)));
}
function wakePaint(){
 if(target.paintField&&!still)activityUntil=performance.now()+2300;
}
function redraw(active){
 if(closed)return;
 if(active===true&&!painting)strokeToken={};
 if(active!==undefined)painting=!!active;
 if(!painting){strokeToken=null;brushSample=null}
 if(!hover()){
  sample=brushSample=mouse=fluidInput=fluidLastEvent=null;targetX=targetY=eyeX=eyeY=0;
  if(fluidActive)fluidReset();
 }
 if(painting){sample=mouse=null;targetX=targetY=0}
 else wakePaint();
 dirty=true;schedule();
}
function paintView(){
 return {quaternion:cameraQ.slice(),width:W,height:H,scale:S,eyeX,eyeY,shiftX:.5*W*lensX,shiftY:.5*H*lensY};
}
function stop(){
 if(raf)cancelAnimationFrame(raf);
 raf=last=perfLastRAF=lastTick=0;
}
function schedule(){
 if(still)return;
 if(!awake()){stop();return}
 if(!raf&&(dirty||(!halt&&(animating||playing()||perfMix<1))))raf=requestAnimationFrame(loop);
}
function pointer(x,y,stamp=performance.now()){
 if(closed)return;
 // Leaving must invalidate pending input even when the animation clock is stopped.
 if(x==null){
   if(target.paintField&&(eyeX||eyeY)&&!painting){wakePaint();dirty=true;schedule()}
   sample=mouse=fluidInput=fluidLastEvent=null;fluidAge=9;
   fluidDX=fluidDY=fluidTurn=0;targetX=targetY=0;inputTime=0;
   return;
 }
 if(!hover())return;
 if(target.paintField&&awake()&&!painting)wakePaint();
 if(!awake()||!playing())return;
 if(Number.isFinite(x)&&Number.isFinite(y)){
   mouse=[x,y];fluidPointer(x,y,stamp);
   // Keep the painting plane fixed when the brush is over the field.
   const near=target.paintField?(target.paintField.brushTool?Infinity:Math.max(1,state.zoom/1.55)/hover()):1;
   targetX=clamp((x/W-.5)*.36,-.18,.18)/near;targetY=clamp((.49-y/H)*.28,-.14,.14)/near;
 }
 inputTime=stamp;dirty=true;if(!consuming)schedule();
}
function orient(){
 S=baseS*state.zoom;frameLens();
 tilt=(orbit?90-orbit.elevation:state.tilt)*Math.PI/180;roll=(orbit?.roll??state.rotation)*Math.PI/180;yaw=(orbit?.azimuth??state.azimuth)*Math.PI/180;
 cameraQ=orbit?Q.legacy({tilt:90-orbit.elevation,rotation:orbit.roll,azimuth:orbit.azimuth}):Q.norm(state.cameraQuat);
 const h=state.hue/60;
 for(let i=0;i<3;i++){
   const c=Math.max(0,Math.min(1,Math.abs(((h+[0,4,2][i]+60)%6)-3)-1));
   tint[i]=.36+1.08*c;
 }
}
function approach(dt){
 animating=false;
 for(const k of controlKeys){
   const cyclic=k==='rotation'||k==='azimuth'||k==='tilt'||k==='hue';
   let d=target[k]-state[k];if(cyclic)d=((d%360+540)%360)-180;
   if(Math.abs(d)<(k==='zoom'||k==='panX'||k==='panY'?.0001:.035))state[k]=target[k];
   else{state[k]+=d*(1-Math.exp(-dt*(k==='tilt'||k==='rotation'||k==='azimuth'?53:28)));animating=true}
 }
  const dot=Math.abs(state.cameraQuat.reduce((s,v,i)=>s+v*target.cameraQuat[i],0));
  if(1-dot>1e-10){state.cameraQuat=Q.slerp(state.cameraQuat,target.cameraQuat,1-Math.exp(-dt*53));animating=true}else state.cameraQuat=target.cameraQuat.slice();
  advanceSeed(dt);
  if(blend<1){
   blend=Math.min(1,blend+dt/.82);
   const f=blend*blend*(3-2*blend);
   for(let i=0;i<4;i++)weights[i]=from[i]+(to[i]-from[i])*f;
   if(blend<1)animating=true;
 }
 orient();
}
function loop(t){
 raf=0;if(!awake())return;
 const rr=perfLastRAF?t-perfLastRAF:16.67;perfLastRAF=t;
 if(playing()||painting)perfObserve(t,rr);
 const interval=1000/PERF[perfTier].fps;
 if(!dirty&&lastTick&&t<lastTick+interval-1.8){schedule();return}
 lastTick=lastTick&&t-lastTick<interval*1.65?lastTick+interval:t;
 const raw=last?t-last:16.67;last=t;
 const tickStart=performance.now();
 if(resized)resize();
 if(sample){consuming=true;const r=canvas.getBoundingClientRect();pointer(sample.clientX-r.left,sample.clientY-r.top,sample.timeStamp);consumedStamp=sample.timeStamp;sample=null;consuming=false;}
 const dt=clamp(raw/1000,0,.085);
 if(!halt){perfAdvance(raw);if(!painting)approach(dt);else animating=false}
 if(playing()){
   let span=dt*state.speed/34;
   const n=Math.max(1,Math.ceil(span/.045)),step=span/n;
   for(let i=0;i<n;i++){
     idleClock+=step;time+=step;life+=step;powerClock+=step;
     for(let g=0;g<3;g++)eClock[g]+=step;
     advanceGalaxyPhase(step);
   }
    // Continue the existing brush fluid input when gravity remains active at saturation.
    if(painting&&brushSample){
     const r=canvas.getBoundingClientRect();
     fluidPointer(brushSample.clientX-r.left,brushSample.clientY-r.top,brushSample.timeStamp);
     brushSample=null;
    }
   // R30 camera relaxation, with a shorter response time for direct manipulation.
   const k=1-Math.exp(-dt*19);
   if(mouse){wakeX+=(mouse[0]/W*2-1-wakeX)*k;wakeY+=(1-mouse[1]/H*2-wakeY)*k}
   eyeX+=(targetX-eyeX)*k;eyeY+=(targetY-eyeY)*k;flow+=((mouse?1:0)-flow)*k;
   advanceFluid(Math.min(.035,dt));
 }else if(painting&&hover()&&!halt&&target.mode==='animated'&&target.speed>0){
  if(brushSample){
   const r=canvas.getBoundingClientRect();
   fluidPointer(brushSample.clientX-r.left,brushSample.clientY-r.top,brushSample.timeStamp);
   brushSample=null;
  }
  advanceFluid(Math.min(.035,dt));
 }
 dirty=false;
 try{
  // One consumer of the existing draw clock. Painting never extrapolates
  // input. The solver only consumes the deposits that Field already owns.
  if(target.paintField){
   const fixed=target.mode==='static',held=halt||!target.speed;
   const dtField=!fixed&&!held&&(painting||playing())?dt*target.speed/34:0;
   target.paintField.flow.advance(dtField,target.density,fixed,held);
  }
  render();
 }catch(error){
   ready=false;stop();disposeGPU();
   canvas.dispatchEvent(new CustomEvent('universeerror',{detail:{stage:'render',message:error.message}}));
   return;
 }
 submitted=performance.now();
 if(inputTime){inputAge=submitted-inputTime;inputTime=0}
 perfCPU.push(submitted-tickStart);if(perfCPU.length>110)perfCPU.shift();
 perfCount++;
 if(!playing()&&!animating&&perfMix===1)last=lastTick=perfLastRAF=0;
 schedule();
}
function canonical(){
 phase=basePhase=.20;phaseOffset=phaseVelocity=phaseAlignGoal=radialFlow=0;
 life=8;time=idleClock=powerClock=0;eClock.fill(0);
 eyeX=eyeY=targetX=targetY=flow=wakeX=wakeY=0;mouse=null;
 brushSample=null;fluidReset();
}
function set(changes){
 if(closed)throw Error('Motor encerrado.');
 const next=validate({...target,...changes});
 strokeToken=null;
 if(!Object.hasOwn(changes,'cameraQuat')&&['tilt','azimuth','rotation'].some(k=>Object.hasOwn(changes,k)))next.cameraQuat=Q.legacy(next);
 next.cameraQuat=Q.norm(next.cameraQuat);
 const changedQ=next.quality!==target.quality;
 if(next.type!==target.type){
   from=weights.slice();to=types.map(k=>+(next.type===k));blend=0;
 }
 if(next.seed!==target.seed){desiredSalt=seedVector(next.seed);redirectSeed()}
 if(next.mode==='static'&&target.mode!=='static')canonical();
 const swapSeed=next.seed!==target.seed,swapType=next.type!==target.type;target=next;state.mode=target.mode;if(halt){for(const k of controlKeys)if(Object.hasOwn(changes,k)&&next[k]!==state[k])state[k]=next[k];if(swapSeed){spin=null;velocity=0;salt=desiredSalt.slice();seedFrom=seedTo=salt.slice();seedPhase=seedMix=1}if(swapType){weights=to.slice();blend=1}state.cameraQuat=next.cameraQuat.slice();orient()}
 if(changedQ)perfChoose(floorTier(),'quality',true);
 if(Object.hasOwn(changes,'paintField')){
  painting=false;canonical();
  if(!next.paintField&&material&&perfTier!==floorTier())perfChoose(floorTier(),'recommended scene',true);
 }
 if(target.paintField)wakePaint();
 inputTime=performance.now();dirty=true;schedule();
}
const originalOptics=`uniform float lensStrength;
vec2 bendAt(vec2 nd,float z){
 vec2 p=(nd-vec2(0.,.02))*size/(2.*scale);
 float r2=dot(p,p);
 return p*(.0026/(.018+r2))*lensStrength*smoothstep(.015,.85,-z)*(1.-smoothstep(.12,.8,r2))*2.*scale/size;
}`;
const sharedShader=optics=>`precision highp float;
uniform vec4 orientationQ;uniform vec4 shape,controls,armsR09,starsR09,environmentR09;uniform vec3 palette,seed3,seedFrom,seedTo;uniform float seedMix;uniform float population;uniform vec2 size,viewport,eye,mouse,lens,introCenter,nucleusCenter;uniform vec4 projectAnchor;uniform float projectHover,projectGravity;uniform vec3 electronPower,electronClock;uniform sampler2D fluidMap;uniform float fluidOn,hoverGain,starVariation,materialResponse,coreStarOn;uniform float radialFlow;uniform float scale,tilt,roll,yaw,phase,time,birth,life,spin,vel,flow,dpr,power,powerClock,idleClock,idleFade,ignitionClock,ignitionRay,galaxyGrowth,arcPower,arcMatter,birthWavePower;
const float PI=3.14159265359;const float F=3.4;
vec3 rotateQ(vec3 p,vec4 q){vec3 t=2.*cross(q.xyz,p);return p+q.w*t+cross(q.xyz,t);}
vec3 toCam(vec3 p){return rotateQ(p,orientationQ);}
vec3 toWorld(vec3 q){return rotateQ(q,vec4(-orientationQ.xyz,orientationQ.w));}
vec2 projected(vec3 q){return vec2(0.,.02)+lens+((q.xy-eye)*F/(F-q.z)+eye)*scale*2./size;}
// Coherent forward and inverse deformation in CSS pixels. Translation near
// the centre stays small relative to the projected radius of the orbit.
vec2 flowAt(vec2 uv){
 vec2 delta=(uv-vec2(.5,.49))*size;
 float r=length(delta)/scale;
 vec2 d=texture(fluidMap,clamp(uv,vec2(0.),vec2(1.))).rg;
 float gain=.024+.79*smoothstep(.12,.99,r);
 float cap=scale*(.008+.255*r);
 return d*(hoverGain*gain*inversesqrt(1.+dot(d,d)*gain*gain/(cap*cap)));
}
vec2 advectDust(vec2 nd,float z){
 if(fluidOn<.5)return nd;
 vec2 uv=vec2(nd.x*.5+.5,.5-nd.y*.5);
 return nd+flowAt(uv)*vec2(2.,-2.)/size*clamp(1.+z*.27,.42,1.36);
}
float zdepth(vec3 q){return clamp((F-q.z)/7.,0.,1.);}
vec3 rotateZ(vec3 p,float a){float c=cos(a),s=sin(a);p.xy=mat2(c,s,-s,c)*p.xy;return p;}
float armDrift(float r){return .115*sin(time*.106+r*2.7)+.032*sin(time*.23+r*5.2);}float armAngle(float r){return seed3.x*6.283185+1.78*log(max(.058,r)/.23)+phase+armDrift(r);}
// R04 in presets. Each painted nucleus has its own position and optical depth.
${optics}
float sq(float v){return v*v;}
vec2 dir(float a){return vec2(cos(a),sin(a));}
// Both fields and stars use the same intrinsic coordinate system.
vec2 traits(){return mix(seedFrom.yz,seedTo.yz,seedMix);}
float twist(float r){
 vec2 t=traits();
 return ((2.65-1.23*t.y+.72*t.x)*log(1.+r*(5.8+3.3*t.x))+.11*sin(9.*r+time*.106+t.x*4.))*mix(.57,1.43,armsR09.z);
}
float barEnd(){return .391+.086*traits().x;}
float barSpin(float r){
 float d=max(0.,r-barEnd());
 return (1.81+.59*traits().y)*log(1.+d*3.65)*mix(.57,1.43,armsR09.z);
}
float skew(float r,float a){
 vec2 t=traits();
 return smoothstep(.14,.7,r)*(.22*mix(sin(a+3.8*r+t.y*5.),sin(2.*a+3.8*r+t.y*5.),armsR09.y)+.08*sin(2.*a-5.*r+t.x*6.));
}
float reach(float a){
 vec2 t=traits();
 return .985+(.064+.11*t.y)*mix(sin(a+1.9+t.x*6.),sin(2.*a+1.9+t.x*6.),armsR09.y)+.079*t.y*cos(2.*a-3.*t.x);
}
float extent(){return .86+.58*controls.z;}
float depthScale(){return .53+.85*controls.w;}
float angle0(){return phase+6.2831853*seed3.x;}
vec3 groupPos(int i){
 vec2 t=traits();float k=float(i);
 vec3 a=i==0?vec3(-.21,-.07,.055):i==1?vec3(.36,.13,-.15):i==2?vec3(-.56,.34,-.11):vec3(.65,-.29,.21);
 vec3 G=vec3(.83,.79,.68)*(a+vec3(.28*sin(k*2.4+t.y*5.2),.31*cos(k*3.+t.x*6.),.18*cos(k*1.7+t.y*4.))*(i==0?.54:1.)); if(i==2)G.xy*=.89; if(i>=2)G.z=mix(G.z,.075-.14*G.x,.34); return G;
}
vec3 groupSize(int i){
 vec2 t=traits();
 vec3 s=i==0?vec3(.36,.23,.17):i==1?vec3(.205,.29,.15):i==2?vec3(.24,.15,.09):vec3(.21,.108,.078);
 return s*(i==0?1.06:i==1?.90:i==2?.82:.76)*(1.+.27*sin(vec3(1.,2.,4.)*float(i)+vec3(t.x,t.y,t.x)*6.));
}

// Irregular only. Common triaxial population with an asymmetric depth gradient.
vec3 envelopeAxes(){
 vec2 t=traits();
 return vec3(.80+.10*controls.z,.475+.084*t.y,.348+.06*t.x);
}
vec2 populationOffset(float x){
 return vec2(.13*x*x-.19*x-.035,.075-.14*x+.04*traits().y);
}
vec3 colorize(vec3 raw){
 float y=dot(raw,vec3(.24,.50,.26));
 return mix(raw,y*palette,.65)*(1.-.18*shape.z)+raw*.08;
}

`;
const common=sharedShader(originalOptics);
const volumeVert='#version 300 es\nprecision highp float;out vec2 uv;void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}';
const volFrag='#version 300 es\n'+common+`
uniform highp sampler3D noiseMap;uniform vec4 e1,e2,e3;uniform vec3 d1,d2,d3,electronTension,electronDrive;uniform float steps,electronPalette,bodyVolume;in vec2 uv;
float noise3(vec3 p){
 vec3 uv=p*.081+vec3(.13,.29,.37);
 if(seedMix>=1.)return texture(noiseMap,fract(uv+seedTo)).r;
 return mix(texture(noiseMap,fract(uv+seedFrom)).r,texture(noiseMap,fract(uv+seedTo)).r,seedMix);
}

// Integrate emission and optical depth in the same world coordinates as the stars.
layout(location=0) out vec4 outColor;
layout(location=1) out vec4 column;layout(location=2) out vec4 farColumn;layout(location=3) out vec4 wings;
vec4 material(vec3 p){
 vec3 q=rotateZ(p,-angle0());
 float h=depthScale();q.z/=h;
 // Empty outskirts of the irregular population. Fade the same support during morph.
 vec2 edge=(q.yz+vec2(.16,.14)*q.x-vec2(0.,.085))*vec2(.88,1.18);
 float edge2=dot(edge,edge);
 if(shape.w==1. && edge2>=1.)return vec4(0.);
 float R=length(q.xy),r=R/extent();
 float center=length(q*vec3(1.,1.,1.27));
 vec3 sampleP=q*vec3(1.,1.,1.48)+vec3(0.,0.,time*.018);
 float n=noise3(sampleP*2.35),fine=noise3(sampleP*9.2+vec3(.2,.8,0)),microN=noise3(sampleP*26.0+vec3(.7,.3,.5));
 float clouds=(n*.49+fine*.33+microN*.18);
 float knot=smoothstep(.29,.76,clouds);
 float grain=(.30+2.2*knot*knot)*(.6+.78*microN);
 vec3 cold=colorize(vec3(.285,.545,1.));
 cold=mix(cold,cold.gbr,.21*traits().y);
 vec3 warm=mix(vec3(1.,.77,.55),vec3(.84,.91,1.),.42);
 vec3 light=vec3(0.);
 float opacity=0.;
 if(shape.x+shape.y>.00001){
   float a=atan(q.y,q.x+.000001);
   r/=reach(a);
   float offset=(n-.5)*.82+(fine-.5)*.31;
   float az=a-skew(r,a);
   float width=(.245+.19*exp(-r*4.)+.076*mix(sin(a+7.*r),sin(2.*a+7.*r),armsR09.y)+.082*knot)*mix(.52,1.48,armsR09.w);
   float armPhase=az-twist(r)+offset*.72; float nlo=floor(armsR09.x),nhi=ceil(armsR09.x),armMix=fract(armsR09.x);
   float psi=.5*nlo*armPhase, psi2=.5*nhi*armPhase;
   float beta=az-barSpin(r)+offset*.65;
   float seam=exp(-sq(sin(psi)/(.105+width)));
   float ridge=exp(-sq(sin(psi-.41)/width))*.56;
   if(armMix>.001){seam=mix(seam,exp(-sq(sin(psi2)/(.105+width))),armMix);ridge=mix(ridge,exp(-sq(sin(psi2-.41)/width))*.56,armMix);}
   float end=smoothstep(barEnd()-.09,barEnd()+.09,r);
   float bar=exp(-sq((q.y+offset*.061)/(.058+.033*n))-sq(r/.76));
   float lanes=exp(-sq(sin(beta)/(.82*width)))+.39*exp(-sq(sin(beta+.46)/(.6*width)));
   float relief=.89+.37*sin(2.*a+8.*r+traits().x*4.)+.21*mix(sin(a+4.*r),sin(2.*a+4.*r),armsR09.y);
   float spiral=(seam+ridge)*smoothstep(.045,.19,r)*relief;
   float roots=exp(-sq((r-barEnd())/.091)-sq(sin(beta)/.255));
   float barred=(1.-end)*bar*1.91+end*lanes*(.84+.39*sin(a+5.*r+traits().y*3.)+.44*knot)+roots*.76;
   float arms=shape.x*spiral+shape.y*barred;
   float spiralDust=exp(-sq(sin(psi+.36)/.21));if(armMix>.001)spiralDust=mix(spiralDust,exp(-sq(sin(psi2+.36)/.21)),armMix);
   float dust=shape.x*spiralDust+shape.y*exp(-sq(sin(beta-.30)/.18))*end;
   float warp=.028*r*sin(a*2.+r*3.8)+(n-.5)*.046;
   float z=q.z-warp;
   float disk=exp(-sq(z/(.052+.035*r)));
   float fall=exp(-r*1.37)*(1.-smoothstep(.65,1.14,r));
   float base=shape.x+shape.y;
   float gas=disk*fall*(.16*shape.x+.108*shape.y+arms)*grain;
   float lane=exp(-sq((q.y-.073*sin(5.*q.x)+offset*.032)/.027));
   dust+=shape.y*lane*(1.-end)*smoothstep(.05,.24,r)*.48;
   float dark=exp(-sq(z/(.018+.019*r)))*fall*(.47*base+2.5*dust);
   opacity+=dark*(2.1+3.8*n)+gas*1.32;
   vec3 nursery=mix(cold,vec3(1.,.26,.43),.59*smoothstep(.555,.775,clouds));
   vec3 amber=vec3(1.,.69,.395);
   light+=shape.y*amber*(bar*(1.-end)*1.31+roots*.86)*disk*(.67+.41*knot);
   light+=mix(nursery,amber,shape.y*(1.-end)*.84)*gas*4.15;
   light+=mix(warm,cold,.42)*base*.31*fall*exp(-sq(q.z/.129))*(.68+.4*n);
   float bulge=exp(-length(q*vec3(1.,1.,1.36))*7.6)*(1.-smoothstep(.42,.69,abs(q.z)));
   light+=warm*bulge*(.89+controls.y*1.92)*(shape.x+.64*shape.y);

 }
 if(shape.z>.00001){
   vec3 e=q/vec3(1.,.76+.13*mix(seedFrom.z,seedTo.z,seedMix),.57+.17*mix(seedFrom.y,seedTo.y,seedMix));
   float rho=length(e);
   float halo=exp(-rho*(3.1-.65*controls.z))*(1.-smoothstep(.83,1.54,rho));
   float inner=exp(-rho*9.);
   light+=shape.z*mix(warm,cold,.13+.50*smoothstep(.09,.97,rho))*
     (1.14*halo+inner*(1.6+controls.y*2.6))*(.91+.15*n);
   opacity+=shape.z*.56*halo*clouds;
 }
 if(shape.w>.00001){
   vec3 commonPos=q;
   commonPos.yz-=populationOffset(q.x);
   commonPos/=envelopeAxes();
   float radius2=dot(commonPos,commonPos);
   float older=max(0.,exp(-radius2*1.45)-.009);
   float field=0.,nurseries=0.;
   vec3 mottling=vec3(n-.5,fine-.5,clouds-.5);
   for(int i=0;i<4;i++){
     vec3 d=(q-groupPos(i))/groupSize(i)+mottling*vec3(.64,.78,.57);
     float region=exp(-dot(d,d))*(i==0?1.:i==1?.89:i==2?.72:.68);
     field+=region;
     nurseries+=region*(i==0?.30:i==1?.84:i==2?1.:.42);
   }
   float fadeOuter=shape.w*(1.-smoothstep(.82,1.,edge2));
   float gaps=knot;
   float dark=older*(.28+2.2*sq(1.-gaps))+field*(.51+4.1*sq(1.-n));
   opacity+=fadeOuter*dark;
   vec3 mature=mix(vec3(1.,.755,.53),cold,.23+.48*min(radius2*.75,1.));
   float pink=knot*knot*min(1.,nurseries*1.86);
   vec3 young=mix(cold,vec3(1.,.25,.37),pink);
   light+=fadeOuter*(mature*older*(.29+.42*gaps+.16*controls.y)+
       young*grain*(field*1.73+field*field*controls.y*.90)+
       vec3(1.,.29,.42)*nurseries*.60*knot*knot);
 }
 light+=warm*(1.-shape.w)*controls.y*exp(-center*37.)*14.;
 return vec4(light*(.39+.92*population)/h,opacity*(.02+controls.x*1.47)/h);
}
void main(){
 vec2 nd=uv*2.-1.,pos=nd-vec2(0.,.02)-lens;
 vec3 camO=vec3(eye,F),camD=normalize(vec3(pos*size/(2.*scale)-eye,-F));
 vec3 o=toWorld(camO),d=toWorld(camD);
 vec3 dustInverse=vec3(0.);
 if(fluidOn>.5){
   vec2 u=vec2(uv.x,1.-uv.y),df=flowAt(u);
   df=flowAt(u-df/size);
   dustInverse=toWorld(vec3(-df.x,df.y,0.)/scale);
 }
 float height=depthScale()*(.72+shape.z*.49+shape.w*.22);
 vec3 radii=vec3(1.75,1.75,height);
 vec3 O=o/radii,V=d/radii;
 float a=dot(V,V),b=dot(O,V),delta=b*b-a*(dot(O,O)-1.);
 float tr=1.;vec4 edges=vec4(0.),front=vec4(0.),back=vec4(0.);vec3 rgb=vec3(0.);
 if(delta>0.){
   float halfLen=sqrt(delta)/a,start=-b/a-halfLen;
   float ds=2.*halfLen/steps;
   // Sample optical depth more densely around the local disk midplane.
   // Integrate with the Jacobian of the inverse hyperbolic map.
   uint key=uint(gl_FragCoord.x)+uint(gl_FragCoord.y)*65537u;
   key=(key^(key>>16u))*2246822519u;key=(key^(key>>13u))*3266489917u;
   float jitter=.23+.54*float((key^(key>>16u))&65535u)/65535.;
   float width=depthScale()*(.159+shape.z*2.7+shape.w*.52);
   bool compress=abs(d.z)*halfLen>.001;
   float u0=asinh((o.z+start*d.z)/width);
   float du=(asinh((o.z+(start+2.*halfLen)*d.z)/width)-u0)/steps;
   float rate=compress?du/d.z:0.;
   for(int i=0;i<64;i++){
     if(float(i)>=steps||tr<.008)break;
     float index=float(i)+jitter;
     float t;
     if(compress){
       float posExp=exp(u0+du*index);
       float negExp=1./posExp;
       t=(.5*width*(posExp-negExp)-o.z)/d.z;
       ds=.5*width*(posExp+negExp)*rate;
     }else t=start+index*ds;
     float z=camO.z+camD.z*t;
     vec3 world=o+d*t;
     world+=(dustInverse*clamp(1.+z*.27,.42,1.36)-
             toWorld(vec3(bendAt(nd,z)*size/(2.*scale),0.)))*((F-z)/F);
     vec4 mat=material(world);
     float absorb=mat.a*ds*2.7;
     rgb+=tr*mat.rgb*ds*2.3*exp(-.5*absorb);tr*=exp(-absorb);
     // Optical depth accumulated at ordered camera-space cuts in a single sweep.
     edges+=absorb*step(vec4(.91,.80,-.80,-.91),vec4(z));
     front+=absorb*step(vec4(.68,.32,.12,0.),vec4(z));
     back.xyz+=absorb*step(vec3(-.12,-.32,-.68),vec3(z));
   }
 }
 column=exp(-front);wings=exp(-edges);
 farColumn=vec4(exp(-back.xyz),tr);
 float fog=exp(-dot(pos,pos)*1.5);
 vec3 bg=vec3(.009,.015,.032)+vec3(.004,.011,.023)*fog;
 outColor=vec4(bg*tr+1.-exp(-rgb),1.);
}

`;
const starOnly='#version 300 es\n'+common+`in vec3 p;in vec3 c;in vec4 data;in vec2 meta;
uniform vec2 ambientOld,ambientNew;
uniform float ambientMix,extraPass;
out vec3 C;out float A;out float depthVal;out float starClass;
// Keep the endpoint assignments stable across a seed transition.
vec3 body(float r,float id,float u,float h,float z,float spread){
 float a=angle0();
 float s0=fract(meta.y*137.31+data.w*19.13+seed3.y),h0=fract(data.z*91.7+seed3.z);
 float side=step(.5,fract(meta.y*137.31+data.w*19.13)),azimuth=s0,depthKey=h0,orbit=h0;
 vec3 cl=groupPos(s0<.40?0:s0<.70?1:s0<.89?2:3);
 vec3 gs=groupSize(s0<.40?0:s0<.70?1:s0<.89?2:3);
 if(seedMix<1.){
   float s1=fract(meta.y*137.31+data.w*19.13+seedTo.y),h1=fract(data.z*91.7+seedTo.z);

   azimuth+=seedMix*(fract(s1-s0+.5)-.5);
   depthKey=mix(h0,h1,seedMix);
   orbit+=seedMix*(fract(h1-h0+.5)-.5);
   int other=s1<.40?0:s1<.70?1:s1<.89?2:3;
   cl=mix(cl,groupPos(other),seedMix);gs=mix(gs,groupSize(other),seedMix);
 }
 float alo=floor(armsR09.x),ahi=ceil(armsR09.x);
 float arm0=mod(id,alo)*6.2831853/alo,arm1=mod(id,ahi)*6.2831853/ahi;
 float aa=armsR09.x==3.?mod(id,3.)*2.0943951:arm0+atan(sin(arm1-arm0),cos(arm1-arm0))*fract(armsR09.x);
 float arm=twist(r)+aa+spread*1.36*mix(.52,1.48,armsR09.w);
 float end=smoothstep(barEnd()-.078,barEnd()+.098,r);
 float bar=barSpin(r)+side*PI+spread*.88*mix(.52,1.48,armsR09.w)+.57*(depthKey-.5)*end;
 arm+=skew(r,arm);
 bar+=skew(r,bar)*end;
 float R=r*extent();
 vec3 spiral=vec3(dir(arm)*R*reach(arm),z+.028*r*sin(2.*arm+3.8*r));
 vec3 barred=vec3(dir(bar)*R*reach(bar),z+.024*r*sin(2.*bar+3.8*r));
 barred.y+=(.121*(h-.5)+.075*(depthKey-.5))*(1.-end);
 float az=6.283185*azimuth;
 float v=depthKey*2.-1.;
 vec3 oval=vec3(dir(az)*sqrt(max(0.,1.-v*v)),v)*vec3(1.,.76+.13*mix(seedFrom.z,seedTo.z,seedMix),.57+.17*mix(seedFrom.y,seedTo.y,seedMix));
 oval*=pow(r,1.22)*(.81+.49*controls.z);
 vec3 irr=vec3(0.);
 if(shape.w>0.){
   if(fract(data.w*17.9+u*23.6)<.49){
     irr=vec3(dir(az)*sqrt(max(0.,1.-v*v)),v)*envelopeAxes()*sqrt(r)*1.41;
     irr.yz+=populationOffset(irr.x);
     irr.z+=z*.42;
   }else{
     irr=cl+gs*vec3(dir(6.283185*orbit)*r*1.77,(u-.5)*2.32);
     irr.z+=z*.61;
   }
 }
 vec3 pt=spiral*shape.x+barred*shape.y+oval*shape.z+irr*shape.w;
 pt.z*=depthScale();
 return rotateZ(pt,a);
}
void main(){
 float id=float(gl_VertexID),kind=meta.x;
 float u=data.z,v=data.w*.5+.5,rank=meta.y;
 float R=length(p.xy);
 float r=kind<.5?R/1.24:.44+.97*u;
 float residual=atan(p.y,p.x)-1.78*log(max(.058,R)/.23)-mod(id,3.)*2.094395;
 residual=atan(sin(residual),cos(residual));
 float spread=kind<.5?residual:residual*.45;
 float z=kind<.5?p.z*.74:p.z*.24;
 if(extraPass>.5){ r=clamp(r+(.5-u)*.075,.005,1.5);spread+=.27*sin(id*.417);z+=.04*sin(id*.112);u=fract(u+.381);v=fract(v+.672);}
 vec3 pt=body(r,id,u,v,z,spread);
 if(kind>.5){
   // The outer reservoir feeds the halo and a sparse three-dimensional tidal envelope.
   pt=mix(pt,rotateZ(p,phase+armDrift(R)),.17+.16*shape.z);
 }
 vec3 q=toCam(pt);
 vec2 nd=projected(q);
 nd=advectDust(nd,q.z);
 nd+=bendAt(nd,q.z);
 float lensRatio=F/max(.2,F-q.z);
 float w=(F-q.z)/F;
 gl_Position=vec4(nd*w,(zdepth(q)*2.-1.)*w,w);
 depthVal=zdepth(q);
 starClass=rank>.99972?3.:rank>.997?2.:rank>.974?1.:0.;
 float physical=clamp(pow(scale/340.,.56),.69,2.4);
 float diameter=starClass>2.5?16.+u*10.:starClass>1.5?7.+u*4.:starClass>.5?3.2+u*1.7:data.x;
 gl_PointSize=clamp(diameter*physical*dpr*lensRatio*mix(.48,1.52,starsR09.x),1.,48.);
 float lum=starClass>2.5?1.22:starClass>1.5?.86:starClass>.5?.54:data.y;
 float fade=1.-smoothstep(.63,1.12,r);
 if(kind>.5){
   uint key=uint(gl_VertexID)*1664525u+1013904223u;key=(key^(key>>16u))*2246822519u;
   float choice=float(key&65535u)/65535.;
   float lo=kind>1.10?ambientOld.y:ambientOld.x,hi=kind>1.10?ambientNew.y:ambientNew.x;
   float lod=rank>.963||data.y>.30?1.:mix(step(choice,lo),step(choice,hi),ambientMix);
   fade=(.18+controls.z*.28)*lod*(1.-smoothstep(.68,1.42,r));
 }
 float pulse=.93+.07*sin(time*.72+data.w*12.4);
 float crowd=1.-.50*shape.z-.36*shape.y*(1.-smoothstep(.14,.40,r));
 A=crowd*lum*(.15+1.13*population)*fade*pulse*(.80+.20*controls.y)*(.94-.22*shape.w);
 vec3 cold=colorize(c);
 vec3 hot=vec3(1.,.79,.56);hot=mix(hot,vec3(1.,.72,.465),shape.y);
 float warm=.13+.66*shape.z+.65*shape.y*(1.-smoothstep(barEnd()-.065,barEnd()+.082,r))+.18*step(.91,u);
 if(starsR09.y<.5)A*=mix(1.,smoothstep(rank-.03,rank+.03,.10+1.8*starsR09.y),smoothstep(0.,.025,.5-starsR09.y));
 if(extraPass>.5)A*=smoothstep(rank-.025,rank+.025,2.*starsR09.y-1.)*.70;
 C=mix(cold,hot,clamp(warm,0.,1.));
 C=mix(C,vec3(1.,.98,.91),.27*step(1.5,starClass));
 if(shape.w>0.){
   float older=1.-step(.49,fract(data.w*17.9+u*23.6));
   vec3 tint=mix(vec3(1.,.76,.51),cold,.16+.31*r);
   vec3 local=mix(C,vec3(1.,.37,.48),step(.83,v)*.71);
   C=mix(C,mix(local,tint,older),shape.w);
   A*=1.+shape.w*(.13-.23*older);
 }
}

`;
const distantSource=(common,painted=false)=>'#version 300 es\n'+common+`out vec3 C;out float A;out float depthVal;out float starClass;
float fr(float x){uint i=uint(x);i^=i>>16u;i*=2246822519u;i^=i>>13u;${painted?'i*=3266489917u;i^=i>>16u;':''}return float(i&65535u)/65535.;}
void main(){
 float id=float(gl_VertexID);
 float v=fr(id+4321.)*2.-1.,az=${painted?'6.2831853*fr(id+98329.)':'id*2.399963'};
 vec3 d=toCam(vec3(dir(az)*sqrt(max(0.,1.-v*v)),v));
 float distance0=9.+12.*fr(id+3.);
 if(environmentR09.z!=.5)distance0*=mix(.65,1.35,environmentR09.z);
 vec3 q=d*distance0;
 float w=(F-q.z)/F;
 if(w<=.01){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;C=vec3(0.);A=depthVal=starClass=0.;return;}
 vec2 nd=projected(q);
 nd+=bendAt(nd,q.z);
 gl_Position=vec4(nd*w,.99*w,w);
 float lum=fr(id+7.);
 starClass=lum>.999?2.:lum>.974?1.:0.;
 gl_PointSize=clamp((starClass>1.5?13.:starClass>.5?5.:.76+lum*1.3)*dpr*pow(scale/320.,.52),1.,24.);
 depthVal=1.;
 A=(.065+.54*pow(lum,4.))*(.94+.06*sin(id+time*.4));
 C=mix(vec3(.44,.65,1.),vec3(1.,.82,.69),step(.89,fr(id+17.)));
}

`;
const distantVert=distantSource(common);
const cosmicSource=common=>'#version 300 es\n'+common+`uniform float cosmicMode,cosmicAmount,cosmicBudget;out vec3 C;out float A;out float depthVal;out float starClass;out float softCloud;
float h(float n){return fract(sin(n*12.9898+78.233)*43758.5453);}
float g(float n){return h(n)+h(n+1.)+h(n+2.)+h(n+3.)-2.;}
void main(){
 float id=float(gl_VertexID),cluster=floor(id/cosmicBudget),j=mod(id,cosmicBudget);
 float key=cluster*71.13+19.7;
 float seedShift=mix(seedFrom.y,seedTo.y,seedMix)*6.283185;
 vec2 a=dir(cluster*2.399963+seedShift+roll+yaw);
 // A distant shell, varied angular elevations; no foreground intersections.
 float z=-9.-14.*h(key+2.)*mix(.6,1.4,environmentR09.z);
 float baselineScale=min(size.x*.40,size.y*.356);
 vec2 halfSky=size/(2.*baselineScale)*(F-z)/F;
 vec2 center=a*halfSky*(.57+.32*h(key+4.));
 // A far-field coordinate shell. Tilt exposes depth-dependent offsets without
 // projecting a distant source through the foreground main galaxy.
 center+=vec2(sin(tilt)*.09,cos(tilt)*.05)*halfSky*(z+15.)*.09;
 vec3 q=vec3(center,z);

 vec2 axes=vec2(cos(key+2.4),sin(key+2.4));
 float r=pow(h(j+key+3.),1.38),k=float(int(j)%2);
 float an=6.283185*h(j+key)+4.5*log(1.+r*4.);
 float spread=g(j*.713+key);
 vec2 local;
 if(cosmicMode<.5){
   float spiral=smoothstep(.15,.45,h(key+7.)*.68+environmentR09.w*.32);
   float theta=mix(an,2.8*log(1.+r*4.)+k*PI+spread*.52,spiral);
   local=dir(theta)*r*vec2(1.0,.3+.6*h(key+8.));
   local*=1.05+4.65*pow(h(key+1.),1.7);
   local*=mix(.85,1.5,environmentR09.w);
 }else{
   float theta=6.283185*h(j+key);
   local=dir(theta)*r*vec2(1.,.46)+vec2(g(j+2.1),g(j+8.1))*.36;
   local*=3.4+3.0*h(key+8.);
   local+=vec2(.55*sin(5.*local.y),.34*cos(6.*local.x));
 }
 q.xy+=mat2(axes.x,axes.y,-axes.y,axes.x)*local;
 vec2 nd=projected(q); nd+=bendAt(nd,q.z);
 float w=(F-q.z)/F;
 gl_Position=vec4(nd*w,.995*w,w);
 softCloud=cosmicMode;
 float lum=h(j+key+4.5);
 float tint=mix(h(key+11.),1.-h(key+11.),environmentR09.w);
 C=mix(vec3(.37,.54,.93),vec3(.96,.53,.61),tint*.68);
 if(cosmicMode<.5){
  C=mix(C,vec3(1.,.82,.61),exp(-r*8.)*.9);
  gl_PointSize=clamp((.75+pow(lum,8.)*2.4)*dpr,1.,6.);
  A=cosmicAmount*(.09+.41*pow(lum,3.))*(.24+.76*exp(-r*2.9));
 }else{
  C=mix(C,vec3(.28,.46,.75),h(j+1.)*.5);
  gl_PointSize=clamp((12.+34.*h(j+key+6.))*dpr,5.,52.);
  A=cosmicAmount*(.011+.049*lum)*exp(-r*1.7);
 }
 // Stable seed influence on all added structures; smooth blend at transitions.
 A*=1.-smoothstep(.85,1.10,max(abs(nd.x),abs(nd.y)));
 depthVal=1.;starClass=0.;
}`;
const cosmicVert=cosmicSource(common);
const attenuation=`uniform sampler2D optical,farOptical,wingOptical;
uniform highp vec2 imageSize;
float transmission(float z){
 highp vec2 uv=gl_FragCoord.xy/imageSize;
 vec4 a=texture(optical,uv);
 vec4 b=texture(farOptical,uv);
 vec4 edge=z>=0.?a:b.zyxw;
 float t=abs(z);
 float inner=z>=0.?1.:b.w;
 if(t>=.68){
   vec4 wing=texture(wingOptical,uv);
   vec2 v=z>=0.?wing.yx:wing.zw;
   if(t>=.91)return mix(v.y,inner,clamp((t-.91)/.24,0.,1.));
   if(t>=.80)return mix(v.x,v.y,(t-.80)/.11);
   return mix(edge.x,v.x,(t-.68)/.12);
 }
 if(t>=.32)return mix(edge.y,edge.x,(t-.32)/.36);
 if(t>=.12)return mix(edge.z,edge.y,(t-.12)/.20);
 return mix(a.w,edge.z,t/.12);

}`;
const starFrag='#version 300 es\nprecision mediump float;in vec3 C;in float A;in float depthVal;in float starClass;uniform float psfSplit,psfCoreBias;layout(location=0) out vec4 outColor;layout(location=1) out vec4 crispColor;'+attenuation+'void main(){vec2 d=gl_PointCoord-.5;float k=dot(d,d);float g=exp(-k*17.)*(1.-smoothstep(.13,.25,k));float sharp=g*(.08+.82*exp(-k*24.));if(starClass>.5){float core=exp(-k*(starClass>2.5?180.:100.)),halo=exp(-k*14.)*.22+exp(-k*48.)*.21;float cross=0.;if(starClass>2.5){vec2 ad=abs(d);cross=(exp(-ad.x*97.)*exp(-ad.y*8.)+exp(-ad.y*97.)*exp(-ad.x*8.))*.35;}float m=1.-smoothstep(.16,.25,k);g=(core+halo+cross)*m;sharp=(core+.25*cross)*m;}if(g<.007)discard;sharp=mix(sharp,g,psfCoreBias)*psfSplit;vec3 rgb=C*A*transmission(3.4-depthVal*7.);outColor=vec4(rgb*max(0.,g-sharp),1.);crispColor=vec4(rgb*sharp,0.);}' ;
const coreStarVert='#version 300 es\n'+common+`out float CPower;out vec2 haloOffset;out vec4 rayLength;out vec4 rayTip;void main(){vec3 q=toCam(vec3(0.));float w=(F-q.z)/F;gl_Position=vec4((projected(q)+introCenter+nucleusCenter)*w,(zdepth(q)*2.-1.)*w,w);float extent=clamp(min(size.x,size.y)*.135,42.,118.);float pre=idleFade,pulse=.94+.058*sin(idleClock*1.38)+.027*sin(idleClock*2.31+.7);gl_PointSize=extent*dpr;haloOffset=eye*.060*pre;float clicked=step(.000001,birth),pinch=smoothstep(.02,.59,life)*(1.-smoothstep(.61,1.29,life))*clicked,burst=smoothstep(.65,1.28,life)*(1.-smoothstep(1.25,2.1,life))*clicked;float sizeRay=(1.-.73*pinch+.36*burst)*mix(.88,1.,pre);float t=idleClock;rayLength=sizeRay*vec4(.94+.17*sin(t*1.89+.2)+.075*sin(t*3.16),.97+.14*sin(t*1.58+1.6)+.07*sin(t*2.93+2.),.94+.16*sin(t*1.74+2.3)+.07*sin(t*3.36+1.),.96+.17*sin(t*1.51+3.2)+.061*sin(t*3.71));rayTip=.70+.30*vec4(sin(t*2.97),sin(t*2.61+1.3),sin(t*3.26+2.2),sin(t*2.84+3.5));float settledGlow=power*smoothstep(.99,1.,birth);vec4 pulseTips=.5+.5*vec4(sin(t*3.11+.1),sin(t*2.79+1.7),sin(t*3.47+2.4),sin(t*2.94+3.8));rayTip=clamp(rayTip+settledGlow*(.085+.10*pulseTips),0.,1.17);rayLength*=1.+settledGlow*.065*(.28+.72*pulseTips);CPower=coreStarOn*(smoothstep(.74,.98,birth)*(.91+.09*sin(time*.99+.25*sin(time*.71)))*(.92+.08*cos(time*.53))*(1.+.14*power)+pre*(.90+.18*sin(idleClock*1.38)+.06*sin(idleClock*2.31)));}`;
const cosmicFrag='#version 300 es\nprecision mediump float;in vec3 C;in float A;in float depthVal;in float starClass;in float softCloud;out vec4 outColor;'+attenuation+'void main(){vec2 d=gl_PointCoord-.5;float k=dot(d,d);float g=exp(-k*(softCloud>.5?11.:25.))*(1.-smoothstep(.12,.25,k));outColor=vec4(C*A*g*transmission(-3.6),1.);}';
const coreStarFrag='#version 300 es\nprecision mediump float;in float CPower;in vec2 haloOffset;in vec4 rayLength;in vec4 rayTip;uniform float psfSplit;layout(location=0) out vec4 outColor;layout(location=1) out vec4 crispColor;uniform float brightCore;'+attenuation+'void main(){vec2 d=gl_PointCoord-.5,a=abs(d),h=d-haloOffset;float r=dot(d,d),hr=dot(h,h);float core=exp(-r*1300.),inner=exp(-hr*135.)*.41,glow=exp(-hr*18.)*.092,halo=exp(-hr*7.)*.018;float ly=max(.14,d.y>0.?rayLength.x:rayLength.y),lx=max(.14,d.x>0.?rayLength.z:rayLength.w);float ty=d.y>0.?rayTip.x:rayTip.y,tx=d.x>0.?rayTip.z:rayTip.w;float sy=exp(-a.y*8./ly),sx=exp(-a.x*8./lx);float spike=exp(-a.x*95.)*sy*(.82+.29*ty*smoothstep(.035,.15,a.y))+exp(-a.y*95.)*sx*(.72+.29*tx*smoothstep(.035,.15,a.x));float fringe=(exp(-a.x*44.)*sy+exp(-a.y*44.)*sx)*.13;float mask=1.-smoothstep(.15,.25,r);vec3 e=vec3(.76,.89,1.)*core*1.30+vec3(.38,.64,1.)*(inner+glow+halo+fringe)+vec3(.70,.86,1.)*spike*1.15;vec3 crisp=(vec3(.76,.89,1.)*core*1.30+vec3(.70,.86,1.)*spike*.46)*psfSplit;outColor=vec4(max(vec3(0.),e-crisp)*CPower*mask,1.);crispColor=vec4(crisp*CPower*mask,0.);outColor.rgb*=brightCore*transmission(0.);crispColor.rgb*=brightCore*transmission(0.);}' ;
function compile(t,s){let x=gl.createShader(t);if(!x)throw Error("Shader indisponível.");try{gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(x)+"\n"+s.split("\n").map((v,i)=>(i+1)+": "+v).slice(36,46).join("\n"));return x}catch(err){gl.deleteShader(x);throw err}}

// SCAR R30 · 237–282
function program(v,f){let p=allocate('Program');for(const [k,src] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){let sh=compile(k,src);gl.attachShader(p,sh);gl.deleteShader(sh)}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)||"Falha ao vincular o programa.");return p}
const names='orientationQ armsR09 starsR09 environmentR09 cosmicMode cosmicAmount cosmicBudget extraPass brightCore shape controls palette seed3 seedFrom seedTo seedMix population size viewport eye lens fluidMap fluidOn hoverGain scale tilt roll yaw phase time birth life dpr coreStarOn idleClock steps noiseMap optical farOptical wingOptical imageSize lensStrength'.split(' ');
const U=p=>Object.fromEntries(names.map(n=>[n,gl.getUniformLocation(p,n)]));
function uniforms(u){
 if(u.orientationQ)gl.uniform4fv(u.orientationQ,cameraQ);
 if(u.armsR09)gl.uniform4f(u.armsR09,state.armCount,state.symmetry*.01,state.armPitch*.01,state.armWidth*.01);
 if(u.starsR09)gl.uniform4f(u.starsR09,state.starSize*.01,state.starDensity*.01,state.backgroundStars*.01,0);
 if(u.environmentR09)gl.uniform4f(u.environmentR09,state.secondaryGalaxies*.01,state.nebulae*.01,state.backgroundDepth*.01,state.backgroundVariation*.01);
 if(u.shape)gl.uniform4fv(u.shape,weights);
 if(u.controls)gl.uniform4f(u.controls,state.dust*.01,state.core*.01,state.tails*.01,state.depth*.01);
 if(u.population)gl.uniform1f(u.population,state.density*.01);
 if(u.palette)gl.uniform3fv(u.palette,tint);
 if(u.seed3)gl.uniform3fv(u.seed3,salt);
 if(u.seedFrom)gl.uniform3fv(u.seedFrom,seedFrom);
 if(u.seedTo)gl.uniform3fv(u.seedTo,seedTo);
 if(u.seedMix)gl.uniform1f(u.seedMix,seedMix);
 if(u.brightCore)gl.uniform1f(u.brightCore,state.core/62*(1-weights[3])*(1-.75*weights[2]));
 if(u.optical)gl.uniform1i(u.optical,4);if(u.wingOptical)gl.uniform1i(u.wingOptical,6);if(u.farOptical)gl.uniform1i(u.farOptical,5);
 if(u.imageSize)gl.uniform2f(u.imageSize,canvas.width,canvas.height);
 if(u.lensStrength)gl.uniform1f(u.lensStrength,state.core/100*(1-weights[3]));
 if(u.size)gl.uniform2f(u.size,W,H);
 if(u.eye)gl.uniform2f(u.eye,eyeX,eyeY);
 if(u.lens)gl.uniform2f(u.lens,lensX,lensY);
 if(u.scale)gl.uniform1f(u.scale,S);
 if(u.fluidMap)gl.uniform1i(u.fluidMap,2);
 if(u.fluidOn)gl.uniform1f(u.fluidOn,fluidActive&&hover()?1:0);
 if(u.hoverGain)gl.uniform1f(u.hoverGain,hover());
 if(u.coreStarOn)gl.uniform1f(u.coreStarOn,1);

if(u.tilt)gl.uniform1f(u.tilt,tilt);
if(u.roll)gl.uniform1f(u.roll,roll);
if(u.yaw)gl.uniform1f(u.yaw,yaw);
if(u.phase)gl.uniform1f(u.phase,phase);
if(u.radialFlow)gl.uniform1f(u.radialFlow,radialFlow);
if(u.time)gl.uniform1f(u.time,time);
if(u.birth)gl.uniform1f(u.birth,birth);
if(u.life)gl.uniform1f(u.life,life);
if(u.dpr)gl.uniform1f(u.dpr,D);
if(u.idleClock)gl.uniform1f(u.idleClock,idleClock);
}
let seed=213721;const rand=()=>((seed=seed*16807%2147483647)/2147483647),normal=()=>rand()+rand()+rand()+rand()-2;
function advanceGalaxyPhase(dt){basePhase+=dt*.028;phase=basePhase}
function createData(){let N=soft?7000:perfMobile?10800:W<700?32000:104000,M=soft?2000:perfMobile?3400:W<700?11000:26000,O=perfMobile?9200:W<700?42000:124000,arr=new Float32Array((N+M+O)*15),used=0;function push(v,color,sp,alpha,z,w,k,g=0,scatter=[0,0,0]){let seed=Math.sin((used/15+1)*12.9898+v[0]*17.2+v[1]*31.9)*43758.5453;g=seed-Math.floor(seed);arr[used++]=v[0];arr[used++]=v[1];arr[used++]=v[2];arr[used++]=color[0];arr[used++]=color[1];arr[used++]=color[2];arr[used++]=sp;arr[used++]=alpha;arr[used++]=z;arr[used++]=w;arr[used++]=k;arr[used++]=g;arr[used++]=scatter[0];arr[used++]=scatter[1];arr[used++]=scatter[2]}
for(let i=0;i<N;i++){let r=.035+Math.pow(rand(),.72)*1.20,core=i%11===0,arm=i%3,phaseArm=1.78*Math.log(Math.max(.058,r)/.23)+arm*2.094+Math.sin(arm+1)*.095+.20*(i%7===0?1:0),a=phaseArm+normal()*(.135+.09*r)+.035*Math.sin(r*19.+arm);if(i%9===0)a=rand()*Math.PI*2;if(core){r=.012+Math.pow(rand(),1.9)*.48;a=rand()*Math.PI*2}let z=normal()*(core?.105:.033+.039*r);z+=.024*r*Math.sin(a*2.1+r*3.8);let bright=rand()>.977,sp=bright?1.65+rand()*2.1:.70+rand()**2*1.05,alpha=bright?.33+.39*rand():.035+.18*rand(),t=rand();push([r*Math.cos(a),r*Math.sin(a),z],[.38+.30*t,.60+.27*t,.82+.17*t],sp,alpha,rand(),rand()*2-1,0)}
for(let i=0;i<M;i++){let r=1.05+Math.pow(rand(),i%4===0?1.8:.84)*3.6,a=i%3===0?rand()*Math.PI*2:1.78*Math.log(r/.23)+(i%3)*2.094+normal()*.85,z=normal()*(.26+.13*r),bright=rand()>.95,sp=bright?1.40+rand()*2.0:.65+rand()**2*1.05,alpha=(bright?.43+.26*rand():.06+.19*rand())*Math.exp(-.12*(r-1));push([r*Math.cos(a),r*Math.sin(a),z],[.30+.18*rand(),.48+.25*rand(),.70+.23*rand()],sp,alpha,rand(),rand()*2-1,1)}baseStarCount=used/15;
for(let i=0;i<O;i++){let band=i%3,rr=i%3===0?1.20+Math.pow(rand(),.77)*2.55:.58+Math.pow(rand(),.72)*2.15,arm=i%3,filament=i%5<2,a=1.78*Math.log(rr/.23)+arm*2.094+(filament?.38*Math.sin(rr*2.2+band)+normal()*(.095+.045*rr):normal()*(.35+.15*rr))+.16*Math.sin(rr*3.9+band);if(i%6===0)a=rand()*Math.PI*2;let layer=band===0?-.24:band===1?.03:.29,z=layer+normal()*(.17+.12*rr)+.08*Math.sin(a*2.5+rr*2.7),haze=i%5===0,bright=rand()>.984,sp=haze?1.30+rand()*2.0:bright?1.5+rand()**2*1.65:.66+rand()**2*1.2,alpha=(haze?.041+.057*rand():bright?.17+.14*rand():.055+.14*rand())*Math.exp(-.12*rr),c=rand();push([rr*Math.cos(a),rr*Math.sin(a),z],[.24+.13*c,.40+.23*c,.61+.24*c],sp,alpha,rand(),rand()*2-1,1.25)}oceanCount=used/15-baseStarCount;starCount=used/15;
return arr}
// R30: mobile grain is optically wider, with area-normalized energy and softer aperture.
let disposeGPU,material=null;
const resources=[];
function allocate(kind){
 const obj=gl['create'+kind]();
 if(!obj)throw Error('Falha ao reservar '+kind);
 resources.push([kind,obj]);return obj;
}
function releaseObjects(){
 gl.useProgram(null);gl.bindVertexArray(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 gl.bindBuffer(gl.ARRAY_BUFFER,null);
 if(query){gl.deleteQuery(query);query=null}
 for(let i=resources.length-1;i>=0;i--){
   const [kind,obj]=resources[i];gl['delete'+kind](obj);
 }
 resources.length=0;
}
try
{resize();initFluid();const volume=program(volumeVert,volFrag),stellar=program(starOnly,starFrag),spu=U(stellar),coreStar=program(coreStarVert,coreStarFrag),csu=U(coreStar),distantParticles=program(distantVert,starFrag),du=U(distantParticles),cosmic=program(cosmicVert,cosmicFrag),cu=U(cosmic),vu=U(volume),vao=allocate('VertexArray'),pvao=allocate('VertexArray'),vbuf=allocate('Buffer'),nt=allocate('Texture'),noise=new Uint8Array(64*64*64);for(let i=0;i<noise.length;i++)noise[i]=Math.floor(rand()*255);gl.bindTexture(gl.TEXTURE_3D,nt);gl.texImage3D(gl.TEXTURE_3D,0,gl.R8,64,64,64,0,gl.RED,gl.UNSIGNED_BYTE,noise);gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);for(let t of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(gl.TEXTURE_3D,t,gl.REPEAT);
let lastSpiral=null;
const wingColumns=allocate('Texture'),farColumns=allocate('Texture'),columns=allocate('Texture'),emission=allocate('Texture'),volumeFbo=allocate('Framebuffer');
 // Some drivers specialize the procedural volume on its first draw. Prime
 // just one offscreen pixel while constructing the laboratory. Nothing is
 // blitted. The first Standard frame rewrites all four attachments in full.
 if(target.paintField&&!still){
  orient();prep();
  gl.enable(gl.SCISSOR_TEST);gl.scissor(0,0,1,1);
  try{
   gl.useProgram(volume);gl.bindVertexArray(vao);uniforms(vu);
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_3D,nt);
   gl.uniform1i(vu.noiseMap,0);gl.uniform1f(vu.steps,1);
   gl.drawArrays(gl.TRIANGLES,0,3);gl.flush();
  }finally{gl.disable(gl.SCISSOR_TEST);gl.bindFramebuffer(gl.FRAMEBUFFER,null)}
 }
gl.bindVertexArray(pvao);gl.bindBuffer(gl.ARRAY_BUFFER,vbuf);let data=still&&target.paintField?new Float32Array(0):createData();gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);const lodBuffers=[null],lodCounts=[starCount];for(let tier=1;tier<PERF.length;tier++){let out=new Uint32Array(starCount),n=0;for(let i=0;i<starCount;i++){let z=i*15,kind=data[z+10],key=(kind<.5&&(!perfMobile||tier<4))||data[z+11]>.963||data[z+7]>.30,cut=kind<.5?.46:kind>1.10?PERF[tier].o:PERF[tier].m;if(key||perfRank(i)<=cut)out[n++]=i;}let b=allocate('Buffer');gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,out.subarray(0,n),gl.STATIC_DRAW);lodBuffers.push(b);lodCounts.push(n);}perfLodCounts=lodCounts;spu.ambientOld=gl.getUniformLocation(stellar,"ambientOld");spu.ambientNew=gl.getUniformLocation(stellar,"ambientNew");spu.ambientMix=gl.getUniformLocation(stellar,"ambientMix");if(perfMobile)spu.structuralLod=gl.getUniformLocation(stellar,"structuralLod");for(let [name,n,off] of [['p',3,0],['c',3,12],['data',4,24],['meta',2,40],['scatter',3,48]]){let loc=gl.getAttribLocation(stellar,name);if(loc>=0){gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,n,gl.FLOAT,false,60,off)}}
function drawStellar(){let A=PERF[perfOld],B=PERF[perfTarget],tier=Math.min(perfOld,perfTarget);gl.uniform2f(spu.ambientOld,A.m,A.o);gl.uniform2f(spu.ambientNew,B.m,B.o);gl.uniform1f(spu.ambientMix,perfMix);if(perfMobile&&spu.structuralLod!=null)gl.uniform2f(spu.structuralLod,perfOld>=4?.46:1,perfTarget>=4?.46:1);if(tier===0){perfDraw(gl.POINTS,0,starCount)}else{gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,lodBuffers[tier]);gl.drawElements(gl.POINTS,lodCounts[tier],gl.UNSIGNED_INT,0);perfFrameDraws++;perfFrameVertices+=lodCounts[tier]}}
function prep(){
 const ratio=useVolume()?mobileVolumeScale():1;
 const w=Math.max(1,Math.round(canvas.width*ratio)),h=Math.max(1,Math.round(canvas.height*ratio));
 gl.bindFramebuffer(gl.FRAMEBUFFER,volumeFbo);
 if(w!==mobileVolW||h!==mobileVolH){
   lastSpiral=null;
   gl.activeTexture(gl.TEXTURE4);
   for(const [i,tex] of [emission,columns,farColumns,wingColumns].entries()){
     gl.bindTexture(gl.TEXTURE_2D,tex);
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
     for(const a of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,a,gl.LINEAR);
     for(const a of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,a,gl.CLAMP_TO_EDGE);
     gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,tex,0);
   }
   gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1,gl.COLOR_ATTACHMENT2,gl.COLOR_ATTACHMENT3]);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Volume indisponível.');
   mobileVolW=w;mobileVolH=h;
 }
 gl.viewport(0,0,w,h);
}
function compose(){
 gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);
 gl.readBuffer(gl.COLOR_ATTACHMENT0);
 gl.blitFramebuffer(0,0,mobileVolW,mobileVolH,0,0,canvas.width,canvas.height,gl.COLOR_BUFFER_BIT,gl.LINEAR);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 gl.viewport(0,0,canvas.width,canvas.height);
 gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,columns);gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,farColumns);gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,wingColumns);
 gl.activeTexture(gl.TEXTURE0);
}
// The scheduler, adaptive volume FBO, optical columns, point-spread functions,
 // noise map and resource ownership are shared by both scene paths.
 function initMaterial(){
  return window.UniverseMaterial.create({gl,allocate,program,common:sharedShader(window.UniverseMaterial.optics),
   uniforms,U,volumeVert,starFrag,coreStarFrag,distantSource,cosmicSource,cosmicFrag,perfDraw,compose,vao,nt,project,camera,paintView,
   instanced(n,k){gl.drawArraysInstanced(gl.POINTS,0,n,k);perfFrameDraws++;perfFrameVertices+=n*k}});
 }
 if(target.paintField)material=initMaterial();
function spiralTile(){
 const w=mobileVolW,h=mobileVolH;
 if(still||fluidActive||lensX||lensY||perfMix!==1||seedMix!==1||blend!==1||
    target.type!=='spiral'||weights[0]!==1||weights[1]||weights[2]||weights[3]||
    w>4096||h>4096||w<16||h<16){
  lastSpiral=null;return null;
 }
 // Project the same ellipsoid as volFrag. Its covariance in camera space
 // is rr I + L nn^T. A tangent at screen coordinate p satisfies
 // F^2 p^2 = F^2 u + 2 F v (p-e) + c (p-e)^2, with eye offset e.
 const n=camera([0,0,1]),F=3.4,rr=1.75**2;
 const L=(.72*(.53+.85*state.depth*.01))**2-rr;
 const c=rr+L*n[2]**2,a=F*F-c;
 function bounds(i,e,extent,dim,center){
  const u=rr+L*n[i]*n[i],v=L*n[i]*n[2],b=F*v-c*e,d=F*F*u-2*F*v*e+c*e*e;
  const root=Math.sqrt(b*b+a*d),s=S*extent/(dim*a);
  // Cover projection, raster and highp roundoff on the supported grids.
  return [Math.max(0,Math.floor(center*extent+(b-root)*s)-3),
          Math.min(extent,Math.ceil(center*extent+(b+root)*s)+3)];
 }
 const [x,X]=bounds(0,eyeX,w,W,.5),[y,Y]=bounds(1,eyeY,h,H,.51);
 if(!(X>x&&Y>y)){lastSpiral=null;return null}
 // A miss writes only the stationary UV fog and unit transmission.
 // Include the previous footprint to erase the departing silhouette.
 const old=lastSpiral;
 lastSpiral={x,X,y,Y,w,h,W,H,S,tier:perfTier,depth:state.depth,seed:state.seed};
 if(!old||old.w!==w||old.h!==h||old.W!==W||old.H!==H||old.S!==S||
    old.tier!==perfTier||old.depth!==state.depth||old.seed!==state.seed)return null;
 const left=Math.min(old.x,x),bottom=Math.min(old.y,y);
 const width=Math.max(old.X,X)-left,height=Math.max(old.Y,Y)-bottom;
 return width*height<.95*w*h?[left,bottom,width,height]:null;
}
function paint(){
 gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);prep();
 if(target.paintField){
  lastSpiral=null;
  material??=initMaterial();
  material.draw(target.paintField,state,perfTier,still,fluidActive,painting?strokeToken:null,mobileVolW,mobileVolH);return;
 }
 gl.useProgram(volume);gl.bindVertexArray(vao);uniforms(vu);
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_3D,nt);
 gl.uniform1i(vu.noiseMap,0);gl.uniform1f(vu.steps,perfSteps());
 const tile=spiralTile();
 if(tile){gl.enable(gl.SCISSOR_TEST);gl.scissor(...tile)}
 try{perfDraw(gl.TRIANGLES,0,3)}finally{if(tile)gl.disable(gl.SCISSOR_TEST)}
 compose();
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
 gl.useProgram(distantParticles);gl.bindVertexArray(vao);uniforms(du);perfDraw(gl.POINTS,0,Math.round(84000*state.backgroundStars*.01));
 if(state.secondaryGalaxies>.02||state.nebulae>.02){
   gl.useProgram(cosmic);gl.bindVertexArray(vao);uniforms(cu);
   const tier=perfTier,budget=[1300,900,620,360][tier];
   for(const [kind,amount] of [state.secondaryGalaxies,state.nebulae].entries()){
     if(amount<=.02)continue;
     const per=kind===0?budget:Math.round(budget*.48);
     gl.uniform1f(cu.cosmicMode,kind);gl.uniform1f(cu.cosmicAmount,amount*.01);gl.uniform1f(cu.cosmicBudget,per);
     perfDraw(gl.POINTS,0,per*(kind===0?9:6));
   }
 }
 gl.useProgram(stellar);gl.bindVertexArray(pvao);uniforms(spu);gl.uniform1f(spu.extraPass,0);drawStellar();
 if(state.starDensity>50.04){
   gl.uniform1f(spu.extraPass,1);
   perfDraw(gl.POINTS,0,Math.round(Math.min(baseStarCount, [64000,42000,28000,16000][perfTier])*(state.starDensity-50)/50));
 }
 gl.useProgram(coreStar);gl.bindVertexArray(vao);uniforms(csu);perfDraw(gl.POINTS,0,1);
 gl.disable(gl.BLEND);
}
disposeGPU=releaseObjects;
render=()=>{perfFrameDraws=perfFrameVertices=0;let startQ=false;if(timer){if(query&&gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE)){if(!gl.getParameter(timer.GPU_DISJOINT_EXT)){gpuMs.push(gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6);if(gpuMs.length>180)gpuMs.shift()}gl.deleteQuery(query);query=null}if(!query){query=gl.createQuery();gl.beginQuery(timer.TIME_ELAPSED_EXT,query);startQ=true}}try{paint()}finally{if(startQ)gl.endQuery(timer.TIME_ELAPSED_EXT)}drawCalls=perfFrameDraws;};
}
catch(error){releaseObjects();throw error}
orient();canonical();ready=true;
let consumedStamp=-1;
const move=e=>{
 if(target.paintField&&!hover())return;
 if(e.buttons){
  if(painting&&(e.buttons&1)&&target.mode==='animated'&&target.speed&&!halt&&awake()){
   if(!brushSample||e.timeStamp>=brushSample.timeStamp)brushSample=e;
  }else leave();
  return;
 }
 if(target.paintField&&awake()&&!painting&&target.mode==='animated')wakePaint();
 if(!playing()||!awake()||e.timeStamp===consumedStamp)return;
 if(!sample||e.timeStamp>=sample.timeStamp)sample=e;
 dirty=true;schedule();
};
const leave=()=>{sample=null;pointer(null)};
let observer,intersection;
function lost(e){e.preventDefault();ready=false;stop()}
function destroy(release=true){
 if(closed)return;
 closed=true;stop();observer?.disconnect();intersection?.disconnect();
 canvas.removeEventListener('pointerrawupdate',move);canvas.removeEventListener('pointermove',move);
 canvas.removeEventListener('pointerleave',leave);
 canvas.removeEventListener('pointerdown',leave);
 canvas.removeEventListener('webglcontextlost',lost);
 document.removeEventListener('visibilitychange',schedule);
 if(release&&!gl.isContextLost()){
   disposeGPU();
   gl.getExtension('WEBGL_lose_context')?.loseContext();
 }
}
if(still)return {destroy};
try{
observer=new ResizeObserver(()=>{if(canvas.clientWidth!==W||canvas.clientHeight!==H){resized=dirty=true;schedule()}});
intersection=new IntersectionObserver(([e])=>{hidden=!e.isIntersecting;schedule()});
observer.observe(canvas);intersection.observe(canvas);
if('onpointerrawupdate' in canvas)canvas.addEventListener('pointerrawupdate',move,{passive:true});
canvas.addEventListener('pointermove',move,{passive:true});
canvas.addEventListener('pointerleave',leave,{passive:true});
canvas.addEventListener('pointerdown',leave,{passive:true});
canvas.addEventListener('webglcontextlost',lost);
document.addEventListener('visibilitychange',schedule);
schedule();
}catch(error){destroy();throw error}
return {inspect,set,pointer,paintView,redraw,destroy,pause(v){halt=!!v;if(halt){sample=null;stop()}else{wakePaint();dirty=true;schedule()}},
 lifecycle(p){host={...host,...p};schedule()},
 stats(){return {...perfInfo(),paint:target.paintField?material?.stats():null,cameraQuat:cameraQ.slice(),zoom:state.zoom,panX:state.panX,panY:state.panY,renderer,paused:!awake()||halt,eyeX,eyeY,targetX,targetY,fluidActive,fluidMax,hoverGain:hover(),time,submitted,inputAge,morph:blend,width:canvas.width,height:canvas.height,gpuMs:gpuMs.at(-1)}}};
}
function create(canvas,initial={}){
 let params={...defaults,...initial},host={},paused=false,instance=engine(canvas,params);
 function restore(){
   instance.destroy(false);
   let next;
   try{
     next=engine(canvas,params);
     next.lifecycle(host);
     next.pause(paused);
     instance=next;
   }catch(error){
     canvas.removeEventListener('webglcontextrestored',restore);
     next?.destroy();
     const detail=Object.freeze({stage:'restore',terminal:true,message:error?.message||'Falha ao restaurar WebGL 2.'});
     const idle=()=>{},fail=()=>{throw Error(detail.message)};
     instance={destroy:idle,pause:idle,lifecycle:idle,pointer:idle,inspect:fail,set:fail,redraw:idle,paintView:fail,
       stats:()=>({paused:true,terminal:true,error:detail})};
     canvas.dispatchEvent(new CustomEvent('universeerror',{detail}));
   }
 }
 canvas.addEventListener('webglcontextrestored',restore);
 return {paintView:()=>instance.paintView(),redraw:active=>instance.redraw(active),inspect:view=>instance.inspect(view),set(p){instance.set(p);params={...params,...p}},lifecycle(p){host={...host,...p};instance.lifecycle(p)},
 pause(v){paused=!!v;instance.pause(v)},pointer(...args){instance.pointer(...args)},stats:()=>instance.stats(),
 destroy(){canvas.removeEventListener('webglcontextrestored',restore);instance.destroy()}};
}
const capabilities=Object.freeze(Object.fromEntries(Object.entries(newDefaults).map(([key,value])=>[key,Object.freeze({min:limits[key]?.[0]??0,max:limits[key]?.[1]??100,step:key==='zoom'?.01:1,default:value,...(key==='armCount'?{types:['spiral']}:['symmetry','armWidth','armPitch'].includes(key)?{types:['spiral','barred']}:{} )})])));
window.UniverseMotor=window.SCAR=Object.freeze({create,defaults,capabilities,fromProject,toProject,version:'R10'});
})();
