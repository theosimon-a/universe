/* Universe Pintura R01 · campo de matéria em coordenadas do Universe.
 * O registro guarda gestos quantizados, nunca bitmaps, IDs de GPU ou um preset.
 * O mesmo integrador é usado no editor, na importação e na prova headless. */
(function (root) {
'use strict';
const N=128, HALF=3.2, VOXEL=2*HALF/N, STRIDE=16, STEP=1000/30;
const CAP=4096, MAX_STROKES=384, SEP=.46, KERNEL=.245, CRITICAL=21, FULL=54;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const len=v=>Math.hypot(...v), dot=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2];
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
const scale=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const diff=(a,b)=>add(a,b,-1);
const unit=(v,fallback=[1,0,0])=>len(v)>1e-7?scale(v,1/len(v)):fallback;
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const perpendicular=n=>unit(cross(n,Math.abs(n[1])<.87?[0,1,0]:[1,0,0]));
function hash(i){
 i=Math.imul(i^(i>>>16),0x7feb352d);i=Math.imul(i^(i>>>15),0x846ca68b);
 return ((i^(i>>>16))>>>0)/4294967296;
}
const profiles=Object.freeze([
 // Longitudinal, transversal, espessura, massa, emissão estelar, gás, absorção.
 [1.17,.77,.54,1,22,7,4],
 [1.32,1.04,.85,.84,3,35,5],
 [1.29,.57,.49,.71,2,5,43]
]);
const integer=(a,min,max)=>Number.isInteger(a)&&a>=min&&a<=max;
const check=(ok)=>{if(!ok)throw Error('Traço de pintura inválido.')};
function validate(strokes){
 check(Array.isArray(strokes)&&strokes.length<=MAX_STROKES);
 let size=0;
 for(const s of strokes){
  check(Array.isArray(s)&&s.length===7);
  const [k,r,i,x,y,z,points]=s;
  check(integer(k,0,2)&&integer(r,75,420)&&integer(i,10,100));
  check([x,y,z].every(v=>integer(v,-10000,10000))&&Math.abs(Math.hypot(x,y,z)-10000)<2);
  check(Array.isArray(points)&&points.length>0&&points.length%4===0);
  size+=points.length/4;check(size<=CAP);
  for(let j=0;j<points.length;j+=4){
   const [a,b,c,w]=points.slice(j,j+4);
   check([a,b,c].every(v=>integer(v,-28600,28600))&&Math.hypot(a,b,c)<=28602&&integer(w,1,2200));
  }
 }
}
// Inverse perspective of project() in motor.js, including parallax. The plane
// follows the eye for a stroke, never the screen after the gesture is recorded.
// Grazing rays meet the near part of the working sphere instead of a hard edge.
function unproject(view,x,y,plane){
 const {width:w,height:h,scale:s,eyeX:ex,eyeY:ey,quaternion:q}=view;
 let u=(x-w*.5)/s,v=(h*.49-y)/s;
 let z=clamp(plane,-.8,.8);
 const ax=(u-ex)/3.4,ay=(v-ey)/3.4;
 const R=2.85,A=1+ax*ax+ay*ay,B=u*ax+v*ay,C=u*u+v*v-R*R;
 const D=B*B-A*C;
 if(D<0)return null;
 z=clamp(z,(B-Math.sqrt(D))/A,(B+Math.sqrt(D))/A);
 const qi=[-q[0],-q[1],-q[2],q[3]];
 const rotate=root.UniverseOrientation.rotate;
 const point=rotate(qi,[u-ax*z,v-ay*z,z]);
 const normal=rotate(qi,[0,0,1]);
 return {point,normal,z,px:s*3.4/(3.4-z)};
}
const key=(x,y,z)=>x+64*y+4096*z;
class Field {
 constructor(strokes=[]){
  validate(strokes);
  this.voxels=new Uint8Array(N*N*N*4);
  this.instances=new Float32Array(CAP*STRIDE);
  this.strokes=strokes;
  this.future=[];this.recover=null;this.version=0;this.active=null;
  this.resetField();
 }
 resetField(){
  this.count=0;this.cores=[];this.cells=new Map();this.tidal=0;this.lastDensity=0;
  if(this.generation)this.voxels.fill(0);
  this.lo=[N,N,N];this.hi=[-1,-1,-1];this.dirty=null;
  this.generation=(this.generation||0)+1;this.version++;
  for(const s of this.strokes)for(let j=0;j<s[6].length;j+=4)this.deposit(s,j);
 }
 get full(){return this.count>=CAP||(!this.active&&this.strokes.length>=MAX_STROKES)}
 get canUndo(){return !!(this.strokes.length||this.recover)}
 get canRedo(){return this.future.length>0}
 get saturated(){return this.full||!!this.active?.saturated}
 report(){return {packets:this.count,gestures:this.strokes.length,tidal:this.tidal,
   density:Math.round(this.lastDensity*100)/100,threshold:CRITICAL,full:this.full,
   cores:this.cores.map(c=>({position:c.p.slice(),axis:c.axis.slice(),strength:c.strength,mass:c.mass})),
   bytes:this.voxels.byteLength+this.instances.byteLength,voxel:VOXEL,version:this.version}}
 snapshot(){return this.strokes.map(s=>[...s.slice(0,6),s[6].slice()])}
 undo(){
  if(this.active)return false;
  if(this.strokes.length)this.future.push(this.strokes.pop());
  else if(this.recover){this.strokes=this.recover;this.recover=null;this.future=[]}
  else return false;
  this.resetField();return true;
 }
 redo(){
  if(this.active||!this.future.length)return false;
  const s=this.future.pop();this.strokes.push(s);
  for(let j=0;j<s[6].length;j+=4)this.deposit(s,j);
  return true;
 }
 clear(){
  if(this.active||!this.strokes.length)return false;
  this.recover=this.strokes;this.strokes=[];this.future=[];this.resetField();return true;
 }
 // Local mass via a compact C1 kernel, accumulated across gestures in 3D.
 sample(p){
  const [x,y,z]=p.map(a=>Math.floor(a/KERNEL));
  let rho=0,cx=0,cy=0,cz=0;
  for(let k=z-1;k<=z+1;k++)for(let j=y-1;j<=y+1;j++)for(let i=x-1;i<=x+1;i++){
   const cell=this.cells.get(key(i,j,k));if(!cell)continue;
   for(const a of cell){
    const dx=p[0]-a[0],dy=p[1]-a[1],dz=p[2]-a[2];
    const f=1-(dx*dx+dy*dy+dz*dz)/(KERNEL*KERNEL);if(f<=0)continue;
    const mass=f*f*a[3];rho+=mass;cx+=a[0]*mass;cy+=a[1]*mass;cz+=a[2]*mass;
   }
  }
  return {rho,moment:[cx,cy,cz],cell:key(x,y,z)};
 }
 begin(brush,normal,point,time){
  if(this.active||this.full||!Number.isFinite(time))return false;
  const s=[brush.kind,brush.radius,brush.power,...unit(normal).map(v=>Math.round(v*10000)),[]];
  const a={s,at:time,lastInput:time,next:time+STEP,pos:point,last:point,lastAt:time,saturated:false};
  this.active=a;
  this.emit(point,1.35);
  return true;
 }
 emit(point,weight){
  const a=this.active;
  if(!a||this.count>=CAP||len(point)>2.86)return;
  const s=a.s,b=s[6],q=point.map(x=>Math.round(x*10000));
  const neighborhood=this.sample(scale(q,.0001)),rho=neighborhood.rho;
  a.saturated=rho>=FULL;
  if(a.saturated){this.lastDensity=rho;return}
  if(!b.length){this.strokes.push(s);this.future=[]}
  b.push(...q,clamp(Math.round(weight*1000),1,2200));
  this.deposit(s,b.length-4,neighborhood);
 }
 // Time flux plus a small travel flux. Spatial subdivision conserves both.
 // Timestamps are in ms. Interpolate event samples onto a fixed clock.
 segment(p,amount){
  const a=this.active,d=diff(p,a.last),travel=len(d)/(a.s[1]*.001);
  const n=clamp(Math.ceil(travel/.48),1,48),weight=(amount+.36*travel)/n;
  if(weight>.001)for(let i=1;i<=n&&!this.full;i++)this.emit(add(a.last,d,i/n),weight);
  a.last=p;
 }
 extend(time){
  // Leave one slow device sample available for interpolation. A stationary
  // press is visible immediately from begin(), then continues at fixed flux.
  if(this.active&&time-this.active.lastInput>=90)this.feed(time-18);
 }
 feed(time,point){
  const a=this.active;
  if(!a||!Number.isFinite(time)||time<a.at||this.full)return;
  if(point)a.lastInput=time;
  const p=point||a.pos;
  if(a.saturated&&len(diff(p,a.pos))<1e-6){a.at=a.lastAt=time;a.next=time+STEP;return}
  // A saturated hold stops scheduling frames. On the first subsequent move
  // the elapsed pause is not travel time, so do not replay it along the line.
  if(a.saturated&&time-a.at>STEP){a.at=a.lastAt=time-STEP;a.next=time}
  const dt=time-a.at;
  const delta=diff(p,a.pos);
  let budget=480;
  while(a.next<=time+1e-6&&!this.full&&budget-->0){
   const f=dt?clamp((a.next-a.at)/dt,0,1):1;
   this.segment(add(a.pos,delta,f),1);
   a.lastAt=a.next;a.next+=STEP;
   if(a.saturated&&len(delta)<1e-6)break;
  }
  if(a.next<time){a.next=time+STEP;a.lastAt=time}
  a.at=time;a.pos=p;
 }
 end(time,point){
  const a=this.active;if(!a)return;
  this.feed(time,point);
  if(!this.full&&(a.at>a.lastAt+.5||len(diff(a.pos,a.last))>.0001))
   this.segment(a.pos,clamp((a.at-a.lastAt)/STEP,0,1));
  this.active=null;
 }
 deposit(s,j,neighborhood){
  const [kind,rad,power,nx,ny,nz,buf]=s;
  const p=scale(buf.slice(j,j+3),.0001),w=buf[j+3]*.001;
  const normal=unit([nx,ny,nz]),r=rad*.001;
  const movement=j?diff(p,scale(buf.slice(j-4,j-1),.0001)):[0,0,0];
  const profile=profiles[kind],flux=(.15+.0085*power)*w;
  const mass=profile[3]*flux*clamp(Math.sqrt(.205/r),.8,1.18);
  const {rho,moment,cell}=neighborhood??this.sample(p);
  if(!this.cells.has(cell))this.cells.set(cell,[]);
  this.cells.get(cell).push([...p,mass]);
  const density=this.lastDensity=rho+mass;
  const center=scale(add(moment,p,mass),1/density);
  let nearest=null,distance=Infinity;
  for(const c of this.cores){
   const d=len(diff(c.p,center));
   if(d<distance){nearest=c;distance=d}
  }
  const nearby=distance<SEP;
  if(!nearby&&density>=CRITICAL&&this.cores.length<3){
   nearest={p:center,axis:normal,mass:density,strength:.14};
   this.cores.push(nearest);distance=0;
  }else if(nearby){
   nearest.mass=Math.min(120,nearest.mass+mass*Math.exp(-distance*distance/.046));
   nearest.strength=.14+.86*(1-Math.exp(-Math.max(0,nearest.mass-CRITICAL)/12));
  }
  const seed=this.count*41+37;
  let position=p,tangent=diff(movement,scale(normal,dot(movement,normal)));
  const speed=len(tangent)/r;
  if(speed<.005){
   const t=perpendicular(normal),a=hash(seed+2)*Math.PI*2;
   tangent=add(scale(t,Math.cos(a)),cross(normal,t),Math.sin(a));
  }
  tangent=unit(tangent);
  // A fourth over-density becomes a continuous stream winding towards its
  // nearest attractor. Preserve the user's moving line at low residence time.
  if(this.cores.length===3&&distance>=SEP){
   const v=diff(p,nearest.p),side=unit(cross(normal,v),tangent);
   const u=clamp(rho/40,0,1)/(1+5*speed);
   const t=u*(.87+.13*hash(seed+7)),a=1.05*t;
   const reach=1-.86*t;
   position=add(add(nearest.p,v,reach*Math.cos(a)),side,reach*len(v)*Math.sin(a));
   const bend=unit(add(scale(v,-.86*Math.cos(a)-reach*Math.sin(a)),side,
       len(v)*(-.86*Math.sin(a)+reach*Math.cos(a))),tangent);
   tangent=unit(add(scale(tangent,Math.min(1,2*speed)),bend,1/(1+4*speed)),tangent);
   tangent=unit(diff(tangent,scale(normal,dot(tangent,normal))),side);
   this.tidal++;
  }
  const side=cross(normal,tangent);
  // Correlated eddies change with position, with a smaller grain per packet.
  const wave=Math.sin(position[0]*11+position[1]*9+position[2]*5);
  position=add(position,side,r*(.14*wave+.25*(hash(seed)-.5)));
  position=add(position,normal,r*(.18*Math.sin(9*p[1]-5*p[0])+.3*(hash(seed+1)-.5)));
  const intensity=power*.01*w;
  this.instances.set([...position,r,...tangent,intensity,...side,kind,...normal,hash(seed+3)],this.count*STRIDE);
  this.count++;this.version++;
  this.splat(position,r,tangent,side,normal,profile,intensity,hash(seed+5));
 }
 splat(point,r,t,b,n,profile,strength,grain){
  const center=point.map(v=>(v+HALF)/VOXEL-.5),a=VOXEL/r;
  const T=scale(t,a/profile[0]),B=scale(b,a/profile[1]),Z=scale(n,a/profile[2]);
  const d=r*1.38/VOXEL;
  const l=center.map(e=>clamp(Math.floor(e-d),0,N-1));
  const h=center.map(e=>clamp(Math.ceil(e+d),0,N-1));
  if(!this.dirty)this.dirty={lo:l.slice(),hi:h.slice()};
  for(let k=0;k<3;k++){
   this.lo[k]=Math.min(this.lo[k],l[k]);this.hi[k]=Math.max(this.hi[k],h[k]);
   this.dirty.lo[k]=Math.min(this.dirty.lo[k],l[k]);this.dirty.hi[k]=Math.max(this.dirty.hi[k],h[k]);
  }
  const vox=this.voxels,c0=profile[4],c1=profile[5],c2=profile[6],c3=grain*9+3;
  const [x0,y0,z0]=center;
  for(let z=l[2];z<=h[2];z++)for(let y=l[1];y<=h[1];y++){
   const v=y-y0,w=z-z0;
   const tx=T[1]*v+T[2]*w,by=B[1]*v+B[2]*w,nz=Z[1]*v+Z[2]*w;
   let index=4*((z*N+y)*N+l[0]);
   for(let x=l[0];x<=h[0];x++,index+=4){
    const u=x-x0,i=u*T[0]+tx,j=u*B[0]+by,k=u*Z[0]+nz;
    const f=1-i*i-j*j-k*k;if(f<=0)continue;
    const weight=f*f*strength*(.77+.46*grain);
    const X=vox[index],Y=vox[index+1],A=vox[index+2],M=vox[index+3];
    vox[index]=X+Math.round((1-X/255)*weight*c0);
    vox[index+1]=Y+Math.round((1-Y/255)*weight*c1);
    vox[index+2]=A+Math.round((1-A/255)*weight*c2);
    vox[index+3]=M+Math.round((1-M/255)*weight*c3);
   }
  }
 }
}
root.UniversePaint=Object.freeze({Field,unproject,validate,N,HALF,VOXEL,CAP,STRIDE,STEP,SEP,CRITICAL,FULL,MAX_STROKES});
})(globalThis);
