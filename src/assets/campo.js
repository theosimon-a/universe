/* Universe Campo RD01 · dinâmica visual em unidades da pintura.
   Sem pares de partículas. Reservatório de matéria e IDs continuam na R03.
   Cada centro tem anéis lagrangianos de raio de referência R. A mesma
   solução move as estrelas e leva o raio óptico de volta ao campo de gás. */
(function(root){
'use strict';
const Base=root.UniversePaint,{CAP,CRITICAL}=Base;
const BINS=96, WIDTH=BINS+1, RADIUS=1, DR=RADIUS/BINS, HZ=60, DT=1/HZ;
const EPS2=.54*.54, K=5, DAMP=5.1, TORQUE=.68, KTH=3.2, DRAG=3.6;
const drive=f=>Math.min(1.64*KTH,TORQUE*f);
const AMAX=1.4,VMAX=.42,ALPHA=3.4,WMAX=1.15,MAXANGLE=1.72;
const DEFAULT=Object.freeze({brush:82,gravity:90,hover:35});
const clamp=(x,a,b)=>x<a?a:x>b?b:x;
const check=b=>{if(!b)throw Error('Estado de gravidade inválido.')};
const pct=x=>Number.isInteger(x)&&x>=0&&x<=100;
const bounded=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const range=(i)=>i*DR;
const curve=new Float64Array(WIDTH),limit=new Float64Array(WIDTH);
for(let i=0;i<WIDTH;i++){
 curve[i]=(1-(i/BINS)**2)**2;
 // Bound also checked on import. Drives a conservative camera-space crop.
 limit[i]=Math.min(MAXANGLE,1.95*curve[i]);
}
function coeff(r,mu){
 const q=r*r+EPS2;
 return mu/(q*Math.sqrt(q));
}
function initial(g){
 const q=new Float64Array(WIDTH*4);
 for(let i=0;i<=BINS;i++)q[4*i]=range(i);
 return {g,q,mu:-1,rest:false,dirty:true,changed:true};
}
function checkRings(q){
 check(Array.isArray(q)&&q.length===WIDTH*4);
 for(let i=0;i<=BINS;i++){
  const k=4*i,r=q[k];
  check(bounded(r,range(i)*.30,range(i))&&(!i||r>=q[k-4]+.24*DR));
  check(bounded(q[k+1],-VMAX,VMAX)&&bounded(q[k+2],0,limit[i])&&bounded(q[k+3],-WMAX,WMAX));
  if(i===0||i===BINS)check(r===range(i)&&!q[k+1]&&!q[k+2]&&!q[k+3]);
 }
}
// The softened central force acts on the current radius, not on a screen
// coordinate. Pressure, dissipation and a finite shear support keep this
// illustration bound. This is not an N-body solver or a cosmological clock.
function solve(s,mu,steps,instant){
 const q=s.q;
 if(s.rest&&s.mu===mu)return false;
 if(!steps&&!instant)return false;
 let atRest=true;
 for(let i=1;i<BINS;i++){
  const k=4*i,R=range(i),power=mu*curve[i];
  let r=q[k],v=q[k+1],a=q[k+2],w=q[k+3];
  if(instant){
   // Quasi-static solution for a single still. No invented elapsed time.
   let lo=R*.30,hi=R;
   if(power>0)for(let j=0;j<22;j++){
    const m=.5*(lo+hi);
    if(K*(R-m)>coeff(m,power)*m)lo=m;else hi=m;
   }
   r=power>0?.5*(lo+hi):R;
   a=drive(coeff(r,power))/KTH;w=v=0;
  }else{
   const f=coeff(r,power);
   const acc=clamp(K*(R-r)-f*r-DAMP*v,-AMAX,AMAX);
   const turn=clamp(drive(f)-KTH*a-DRAG*w,-ALPHA,ALPHA);
   v=clamp(v+acc*DT,-VMAX,VMAX);
   w=clamp(w+turn*DT,-WMAX,WMAX);
   r+=v*DT;a+=w*DT;
   const min=Math.max(.30*R,q[k-4]+.26*DR);
   if(r<min){r=min;v=0}else if(r>R){r=R;v=0}
   if(a<0){a=0;w=0}else if(a>limit[i]){a=limit[i];w=0}
   if(Math.abs(acc)+Math.abs(v)+Math.abs(turn)+Math.abs(w)>1e-5)atRest=false;
   if(power===0&&Math.abs(R-r)+Math.abs(v)+Math.abs(a)+Math.abs(w)<1e-6){r=R;a=v=w=0}
  }
  q[k]=r;q[k+1]=v;q[k+2]=a;q[k+3]=w;
 }
 s.rest=atRest;s.mu=mu;s.dirty=true;
 return true;
}
// One row forward and one inverse per nucleus. The inverse is constructed by
// walking the ordered radii once. Store residuals for an exact neutral map.
function table(out,s,id){
 const q=s.q,base=id*WIDTH*8;
 let j=1;
 for(let i=0;i<=BINS;i++){
  const r=range(i),k=4*i,x=base+k,y=x+4*WIDTH;
  const scale=i?q[k]/r:q[4]/DR,theta=i?q[k+2]:q[6];
  out[x]=scale-1;out[x+1]=Math.cos(theta)-1;out[x+2]=Math.sin(theta);
  out[x+3]=1-scale;
  while(j<BINS&&q[j*4]<r)j++;
  const n=4*j,t=(r-q[n-4])/(q[n]-q[n-4]);
  const from=(j-1+t)*DR,angle=j===1?q[6]:q[n-2]+t*(q[n+2]-q[n-2]);
  out[y]=(i?from/r:DR/q[4])-1;
  out[y+1]=Math.cos(angle)-1;out[y+2]=-Math.sin(angle);out[y+3]=i?1-r/from:1-scale;
 }
 s.dirty=false;
}
class Flow {
 constructor(field,doc){
  this.field=field;this.history=new WeakMap();this.sources=[];
  Object.assign(this,DEFAULT);
  this.tick=0;this.carry=0;this.revision=0;this.steps=0;
  this.packets=new Float32Array(3*CAP);
  this.atlas=new Float32Array(WIDTH*6*4);
  this.formation=new Float32Array(3);this.shear=new Float32Array(3);
  this.lenses=new Float32Array(3);this.gain=new Float32Array(3);
  this.static=true;this.fromFile=true;
  if(!doc)return;
  check(doc.version===1&&pct(doc.brush)&&pct(doc.hover)&&pct(doc.gravity)&&Number.isSafeInteger(doc.tick)&&doc.tick>=0&&doc.tick<1e10&&bounded(doc.carry,0,1));
  check(Array.isArray(doc.strokes)&&doc.strokes.length===field.strokes.length);
  this.tick=doc.tick;this.carry=doc.carry;this.gravity=doc.gravity;this.brush=doc.brush;this.hover=doc.hover;
  for(let i=0;i<field.strokes.length;i++){
   const s=field.strokes[i],m=doc.strokes[i];
   check(pct(m.g)&&Array.isArray(m.birth)&&m.birth.length===s[6].length/4&&
    m.birth.every(t=>Number.isSafeInteger(t)&&t>=-120&&t<=this.tick));
   this.history.set(s,{g:m.g,birth:m.birth.slice(),wells:new Map()});
  }
 }
 restore(doc){
  if(doc){
   check(Array.isArray(doc.cores)&&doc.cores.length===this.sources.length);
   for(let i=0;i<this.sources.length;i++){
    const src=doc.cores[i],s=this.sources[i];
    check(pct(src.g));checkRings(src.q);
    s.g=src.g;s.q.set(src.q);s.dirty=true;
   }
  }
  this.fromFile=false;this.sync();
 }
 snapshot(){
  return {version:1,brush:this.brush,gravity:this.gravity,hover:this.hover,tick:this.tick,carry:this.carry,
   strokes:this.field.strokes.map(s=>{const m=this.history.get(s);return {g:m.g,birth:m.birth.slice()}}),
   cores:this.sources.map(s=>({g:s.g,q:Array.from(s.q)}))};
 }
 reset(){
  this.sources.length=0;this.atlas.fill(0);this.lenses.fill(0);this.formation.fill(0);this.shear.fill(0);this.gain.fill(0);this.revision++;
 }
 deposited(s,j,previous){
  let m=this.history.get(s);
  if(!m){
   m={g:this.brush,birth:[],wells:new Map()};
   this.history.set(s,m);
  }
  const f=this.field,k=3*(f.count-1),slot=j/4;
  if(m.birth[slot]===undefined)m.birth[slot]=(this.fromFile?-120:this.tick-(this.static?60:0));
  // Three immutable values per packet. Nothing in this buffer is recycled
  // on a frame boundary, on a quality change, or when a camera is moved.
  this.packets[k]=m.birth[slot]/HZ;
  this.packets[k+1]=m.g*.01;
  this.packets[k+2]=Math.min(1,.22*s[2]*.01+.78*Math.sqrt(Math.min(1,f.lastDensity/CRITICAL)));
  if(previous!==f.cores.length){
   if(!m.wells.has(slot))m.wells.set(slot,initial(m.g));
   const a=m.wells.get(slot);
   a.born=m.birth[slot];a.dirty=true;this.sources.push(a);
  }
 }
 sync(){
  let changed=false;
  for(let i=0;i<this.sources.length;i++){
   const s=this.sources[i];
   if(s.dirty){table(this.atlas,s,i);changed=true}
  }
  if(changed)this.revision++;
 }
 // Called only by an existing paint submission. Never owns a timer or RAF.
 // The 30 Hz input interpolator remains the only producer of deposits.
 advance(seconds,density,instant=false,held=false){
  this.static=instant||held;
  const moving=!instant&&!held&&this.field.count>0;
  let n=0;
  if(moving){
   this.carry+=clamp(seconds,0,.25)*HZ;
   n=Math.floor(this.carry+1e-9);this.carry=Math.max(0,this.carry-n);
   this.tick+=n;this.steps+=n;
  }
  const g=this.gravity*.01*(.36+.64*clamp(density*.01,0,1));
  for(let i=0;i<this.sources.length;i++){
   const a=this.sources[i],c=this.field.cores[i];
   const strength=(.38+.62*Math.sqrt(c.strength))*a.g*.01*g;
   const age=instant?1:clamp((this.tick-a.born)/(HZ*.52),0,1);
   this.formation[i]=age*age*(3-2*age);
   this.lenses[i]=strength*this.formation[i];this.gain[i]=1.43*strength;
   if(instant)solve(a,this.gain[i],0,true);
   else for(let j=0;j<n;j++)if(!solve(a,this.gain[i],1,false))break;
   this.shear[i]=a.q[4*24+2];
  }
  this.sync();
 }
 // For verification and picking. Mirrors GLSL, with CPU floats before the
 // texture is converted to RGBA16F by WebGL.
 map(point,inverse=false){
  let [x,y,z]=point;
  const cores=this.field.cores;
  for(let p=0;p<cores.length;p++){
   const i=inverse?cores.length-1-p:p,c=cores[i];
   const u=x-c.p[0],v=y-c.p[1],w=z-c.p[2],d=Math.hypot(u,v,w);
   if(d>=RADIUS)continue;
   const s=d/DR,j=Math.floor(s),t=s-j,m=(i*2+(inverse?1:0))*4*WIDTH+4*j;
   const lut=this.atlas,at=k=>lut[m+k]+(lut[m+k+4]-lut[m+k])*t;
   const a=at(0),b=at(1),h=at(2),[nx,ny,nz]=c.axis,q=u*nx+v*ny+w*nz;
   x+=a*u+(1+a)*(b*(u-nx*q)+h*(ny*w-nz*v));
   y+=a*v+(1+a)*(b*(v-ny*q)+h*(nz*u-nx*w));
   z+=a*w+(1+a)*(b*(w-nz*q)+h*(nx*v-ny*u));
  }
  return [x,y,z];
 }
}
class Field extends Base.Field {
 constructor(strokes=[],motion=null){
  Base.validate(strokes);super([]);
  this.strokes=strokes;this.flow=new Flow(this,motion);
  for(const s of strokes)for(let j=0;j<s[6].length;j+=4)this.deposit(s,j);
  this.flow.restore(motion);
 }
 resetField(){this.flow?.reset();super.resetField();this.flow?.sync()}
 deposit(s,j,hood){
  const n=this.cores.length;
  super.deposit(s,j,hood);this.flow.deposited(s,j,n);
 }
}
function unproject(view,x,y,plane){
 return Base.unproject(view,x-(view.shiftX||0),y+(view.shiftY||0),plane);
}
root.UniverseCampo=Object.freeze({Flow,BINS,WIDTH,RADIUS,HZ,DT,EPS2,AMAX,VMAX,ALPHA,WMAX,DEFAULT});
root.UniversePaint=Object.freeze({...Base,Field,unproject});
})(globalThis);
