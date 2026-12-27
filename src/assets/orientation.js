/* Universe R10: screen-space rotations; unit quaternion [x,y,z,w]. */
(() => {
'use strict';
const rad=Math.PI/180;
const norm=q=>{
 if(!Array.isArray(q)||q.length!==4||!q.every(Number.isFinite))throw Error('Orientação de câmera inválida.');
 const n=Math.hypot(...q);if(n<1e-8||!Number.isFinite(n))throw Error('Orientação de câmera inválida.');
 return q.map(v=>v/n);
};
const mul=(a,b)=>[
 a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],
 a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],
 a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],
 a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]
];
const axis=(x,y,z,d)=>{const h=d*rad/2,s=Math.sin(h);return [x*s,y*s,z*s,Math.cos(h)]};
const legacy=p=>norm(mul(axis(0,0,1,p.rotation||0),mul(axis(1,0,0,p.tilt||0),axis(0,0,1,p.azimuth||0))));
/* Each movement is relative to the screen: horizontal around its vertical
   axis, vertical around its horizontal axis; Shift applies deliberate roll. */
const turn=(q,h,v,r)=>{const m=Math.hypot(h,v),swing=m?axis(v/m,h/m,0,m):[0,0,0,1];return norm(mul(axis(0,0,1,r),mul(swing,norm(q))))};
const slerp=(a,b,t)=>{
 a=norm(a);b=norm(b);let dot=a.reduce((s,x,i)=>s+x*b[i],0);
 if(dot<0){b=b.map(x=>-x);dot=-dot}dot=Math.min(1,Math.max(-1,dot));
 if(dot>.9995)return norm(a.map((v,i)=>v+(b[i]-v)*t));
 const theta=Math.acos(dot),s=Math.sin(theta),aWeight=Math.sin((1-t)*theta)/s,bWeight=Math.sin(t*theta)/s;
 return norm(a.map((v,i)=>v*aWeight+b[i]*bWeight));
};
const rotate=(q,v)=>{
 q=norm(q);const [x,y,z,w]=q,[a,b,c]=v;
 const tx=2*(y*c-z*b),ty=2*(z*a-x*c),tz=2*(x*b-y*a);
 return [a+w*tx+(y*tz-z*ty),b+w*ty+(z*tx-x*tz),c+w*tz+(x*ty-y*tx)];
};
const delta=(to,from)=>((to-from+540)%360)-180;
window.UniverseOrientation=Object.freeze({norm,mul,axis,legacy,turn,slerp,rotate,delta});
})();