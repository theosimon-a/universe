/* Universe RD03: transient, bounded brush feedback. Not part of the saved field.
   Particles follow the existing cores and their solved gravity gains; no
   neighbours, voxel changes, persistent deposits, or new global simulation. */
(function(root){
'use strict';
const CAP=32, STRIDE=16, STEP=1/60, EPS2=.54*.54, AMAX=1.4, VMAX=.42;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
function unit(v){const m=Math.hypot(v[0],v[1],v[2])||1;return v.map(x=>x/m)}
function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}
class Echo {
 constructor(brush,normal){
  this.cap=CAP; this.instances=new Float32Array(CAP*STRIDE);
  this.packets=new Float32Array(CAP*3); this.slots=Array.from({length:CAP},()=>({alive:false}));
  this.normal=unit(normal);this.u=unit(cross(this.normal,Math.abs(this.normal[1])<.87?[0,1,0]:[1,0,0]));
  this.v=cross(this.normal,this.u);
  this.radius=brush.radius*.001;this.power=brush.power*.01;this.kind=brush.kind;this.gravity=brush.gravity*.01;
  this.last=null;this.carry=0;this.birthCarry=1;this.serial=1;this.live=0;this.revision=0;this.visible=false;
 }
 random(){let x=this.serial++|0;x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);return ((x^(x>>>16))>>>0)/4294967296}
 spawn(point,field){
  const p=this.slots.find(x=>!x.alive);if(!p)return;
  const angle=this.random()*Math.PI*2,rad=this.radius*(.08+.32*Math.sqrt(this.random()));
  const drift=.06+.13*this.random(),normalDrift=(this.random()-.5)*.055;
  const ca=Math.cos(angle),sa=Math.sin(angle),u=this.u,v=this.v,n=this.normal;
  p.x=point[0]+rad*(ca*u[0]+sa*v[0]);p.y=point[1]+rad*(ca*u[1]+sa*v[1]);p.z=point[2]+rad*(ca*u[2]+sa*v[2]);
  p.vx=drift*(ca*u[0]+sa*v[0])+normalDrift*n[0];p.vy=drift*(ca*u[1]+sa*v[1])+normalDrift*n[1];p.vz=drift*(ca*u[2]+sa*v[2])+normalDrift*n[2];
  p.age=0;p.life=1.15+.65*this.random();p.phase=this.random();
  p.born=(field.flow.tick||0)/60-2;p.alive=true;this.live++;
 }
 step(dt,emitting,point,field){
  if(emitting){this.birthCarry+=dt*18;while(this.birthCarry>=1){this.birthCarry-=1;this.spawn(point,field)}}
  const cores=field.cores,gains=field.flow.gain,damping=Math.exp(-dt*1.1);
  for(const p of this.slots){
   if(!p.alive)continue;
   p.age+=dt;if(p.age>=p.life){p.alive=false;this.live--;continue}
   let ax=0,ay=0,az=0;
   for(let i=0;i<cores.length&&i<3;i++){
    const c=cores[i].p,dx=c[0]-p.x,dy=c[1]-p.y,dz=c[2]-p.z;
    const d2=dx*dx+dy*dy+dz*dz+EPS2,mu=(gains[i]||0)/(d2*Math.sqrt(d2));
    ax+=mu*dx;ay+=mu*dy;az+=mu*dz;
   }
   const am=Math.hypot(ax,ay,az),ac=am>AMAX?AMAX/am:1;
   p.vx=(p.vx+ax*ac*dt)*damping;p.vy=(p.vy+ay*ac*dt)*damping;p.vz=(p.vz+az*ac*dt)*damping;
   const speed=Math.hypot(p.vx,p.vy,p.vz),vc=speed>VMAX?VMAX/speed:1;
   p.vx*=vc;p.vy*=vc;p.vz*=vc;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
  }
 }
 advance(now,emitting,point,field){
  if(!Number.isFinite(now)||!point||field!==this.field&&this.field)return false;
  if(!this.field)this.field=field;
  if(this.last===null)this.last=now-STEP*1000;
  const elapsed=clamp((now-this.last)/1000,0,.10);this.last=now;
  this.carry=Math.min(.10,this.carry+elapsed);
  while(this.carry>=STEP-1e-9){this.step(STEP,emitting,point,field);this.carry-=STEP}
  const d=this.instances,q=this.packets,u=this.u,v=this.v,n=this.normal;
  for(let i=0;i<CAP;i++){
   const p=this.slots[i],k=i*STRIDE,j=i*3;
   if(!p.alive){d[k+7]=0;continue}
   const fade=smooth(p.age/.16)*smooth((p.life-p.age)/.35);
   d[k]=p.x;d[k+1]=p.y;d[k+2]=p.z;d[k+3]=.014+this.radius*.075;
   d[k+4]=u[0];d[k+5]=u[1];d[k+6]=u[2];d[k+7]=fade*this.power*.43;
   d[k+8]=v[0];d[k+9]=v[1];d[k+10]=v[2];d[k+11]=this.kind;
   d[k+12]=n[0];d[k+13]=n[1];d[k+14]=n[2];d[k+15]=p.phase;
   q[j]=p.born;q[j+1]=this.gravity;q[j+2]=1;
  }
  this.visible=this.live>0;this.revision++;return this.visible;
 }
 release(){for(const p of this.slots)if(p.alive)p.life=Math.min(p.life,p.age+.35);this.birthCarry=0}
}
root.UniverseBrushEcho=Object.freeze({Echo,CAP,STEP});
})(globalThis);
