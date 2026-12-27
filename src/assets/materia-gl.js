/* SCAR CORP · Universe Campo RD01. Specialisation of the R10.2 pipeline.
 * Both passes sample the same matter and use inverse/forward shell rotations.
 * The original presets never receive the painted field. */
(function(root){
'use strict';
const {N,HALF,STRIDE,CAP}=root.UniversePaint;
const {WIDTH}=root.UniverseCampo;
const optics=`
uniform int attractors;
uniform vec4 centre[3];
uniform vec3 camCentre[3];
uniform vec3 axisOf[3];
uniform float lensStrength;
uniform vec3 masses,formation,innerTwist;
uniform highp sampler2D orbits;
vec2 bendAt(vec2 nd,float z){
 vec2 delta=vec2(0.);
 for(int i=0;i<3;i++){
  if(i>=attractors)break;
  vec3 c=camCentre[i];
  if(c.z<=z)continue;
  vec2 r=(nd-projected(c))*size/(2.*scale);
  float r2=dot(r,r);
  delta+=r*(.0031/(.017+r2))*lensStrength*masses[i]*
      smoothstep(.015,.85,c.z-z)*(1.-smoothstep(.12,.8,r2));
 }
 return delta*2.*scale/size;
}
vec3 convey(vec3 p,float direction,float response){
 for(int j=0;j<3;j++){
  if(j>=attractors)break;
  int i=direction>0.?j:attractors-1-j;
  vec3 r=p-centre[i].xyz;
  float d2=dot(r,r);
  if(d2>=1.)continue;
  float row=float(i)*2.+(direction>0.?.5:1.5);
  vec3 q=textureLod(orbits,vec2((sqrt(d2)*96.+.5)/97.,row/6.),0.).xyz;
  // Newly deposited stars enter the already moving gas with zero initial
  // speed. Critical damping in radius and tan(half-angle) prevents a jump
  // on the first frame. The inverse gas path always uses the full map.
  if(response<1.){
   float h=response*q.z/(2.+q.y);
   q=vec3(q.x*response,vec2(-h,1.)*(2.*h/(1.+h*h)));
  }
  vec3 axis=axisOf[i];
  p+=q.x*r+(1.+q.x)*(q.y*(r-axis*dot(axis,r))+q.z*cross(axis,r));
 }
 return p;
}
float heatAt(vec3 p){
 float h=0.;
 for(int i=0;i<3;i++){
  if(i>=attractors)break;
  vec3 delta=p-centre[i].xyz;
  h+=formation[i]*(.64+.36*centre[i].w)*exp(-dot(delta,delta)*54.);
 }
 return h;
}
`;
const volumeShader=`
in vec2 uv;
uniform highp sampler3D noiseMap, fieldMap, supportMap;
uniform vec3 lower,upper;
uniform float steps, hasMatter;
layout(location=0) out vec4 outColor;
layout(location=1) out vec4 column;
layout(location=2) out vec4 farColumn;
layout(location=3) out vec4 wings;
float cloud(vec3 p){return texture(noiseMap,fract(p+vec3(.134,.29,.37))).r;}
// A very distant turbulent veil in world coordinates. Observer motion changes
// the sampled ray, leaving empty space and nearby deposits at different depths.
vec3 sky(vec3 d,vec2 pos){
 vec3 q=d*mix(.54,.90,environmentR09.z)+seed3;
 float n=cloud(q*.31+.13);
 float m=cloud(q*.71+.38);
 float f=cloud(q*2.21+.17);
 float g=cloud(q*6.35+.72);
 float turbulence=.44*n+.32*m+.17*f+.07*g;
 float arc=dot(d,normalize(vec3(.38,-.52,.83)))+.17*(n-.5)+.09*(m-.5);
 float ribbon=exp(-arc*arc*24.);
 float filaments=smoothstep(.30,.84,turbulence)*(.35+.9*m+.48*g);
 float fog=exp(-dot(pos,pos)*1.6);
 vec3 bg=vec3(.006,.011,.025)+vec3(.003,.009,.019)*fog;
 vec3 mist=mix(vec3(.029,.071,.132),vec3(.093,.051,.118),
               smoothstep(.35,.78,n)*environmentR09.w);
 return bg+mist*(.19+.81*ribbon)*filaments*(.31+1.24*environmentR09.y);
}
vec4 matter(vec3 p){
 vec3 q=convey(p,-1.,1.);
 vec4 a=texture(fieldMap,q/6.4+.5);
 if(a.a+a.r+a.g+a.b<.002)return vec4(0.);
 vec3 coord=q+vec3(.002*time,.0014*time,.0008*time);
 float n=cloud(coord*.205);
 float f=cloud(coord*.73+vec3(.28,.59,.17));
 float g=cloud(coord*2.39+.67);
 float cloudiness=.49*n+.34*f+.17*g;
 float grain=smoothstep(.28,.76,cloudiness);
 float turbulence=(.24+1.73*grain*grain)*(.68+.68*g);
 float h=min(1.,heatAt(p));
 float ember=clamp(h*.74+smoothstep(.54,.82,cloudiness)*.14,0.,.92);
 vec3 cool=colorize(vec3(.34,.62,1.));
 vec3 warm=vec3(1.,.77,.53);
 vec3 emission=mix(cool,warm,ember)*(a.r*1.8+.44*a.a)*(.49+.51*turbulence);
 vec3 plasma=mix(colorize(vec3(.36,.64,1.)),vec3(.93,.28,.57),
   .18+.73*smoothstep(.48,.74,cloudiness));
 emission+=plasma*a.g*turbulence*3.1;
 emission+=vec3(.95,.52,.24)*a.b*grain*grain*.92;
 // Protect chroma at a concentration. The optical gain never drives the force.
 emission+=mix(vec3(.68,.43,.22),vec3(.9,.71,.52),h)*h*(.08+.54*controls.y)*a.a;
 emission*=1./(1.+1.30*h);
 float extinction=(a.b*(2.5+6.5*(1.-grain))+a.g*.68+a.a*.19)*(.03+1.4*controls.x);
 return vec4(emission*(.34+.93*population),extinction);
}
void main(){
 vec2 nd=uv*2.-1.,pos=nd-vec2(0.,.02)-lens;
 vec3 camO=vec3(eye,F),camD=normalize(vec3(pos*size/(2.*scale)-eye,-F));
 vec3 o=toWorld(camO),d=toWorld(camD);
 vec3 bg=sky(d,pos),rgb=vec3(0.);
 float tr=1.;vec4 front=vec4(0.),back=vec4(0.),edges=vec4(0.);
 if(hasMatter>.5){
  vec3 inv=1./mix(vec3(.000001),d,greaterThan(abs(d),vec3(.000001)));
  vec3 a=(lower-o)*inv,b=(upper-o)*inv;
  vec3 lo=min(a,b),hi=max(a,b);
  float start=max(.001,max(max(lo.x,lo.y),lo.z)),stop=min(min(hi.x,hi.y),hi.z);
  if(stop>start){
   vec3 dustInverse=vec3(0.);
   if(fluidOn>.5){
    vec2 u=vec2(uv.x,1.-uv.y),df=flowAt(u);
    df=flowAt(u-df/size);
    dustInverse=toWorld(vec3(-df.x,df.y,0.)/scale);
   }
   float count=clamp(ceil((stop-start)*32.),8.,steps);
   float ds=(stop-start)/count;
   uint key=uint(gl_FragCoord.x)+uint(gl_FragCoord.y)*65537u;
   key=(key^(key>>16u))*2246822519u;key=(key^(key>>13u))*3266489917u;
   float jitter=.25+.50*float((key^(key>>16u))&65535u)/65535.;
   for(int i=0;i<72;i++){
    if(float(i)>=count||tr<.008)break;
    float t=start+(float(i)+jitter)*ds;
    float z=camO.z+camD.z*t;
    vec3 world=o+d*t;
    // Screen deflection is at most .012 per lens. For z >= -7 the
    // resulting displacement is < .111. Add .05 for linear filtering.
    // Outside the core guards, the .20 ring covers both, with slack.
    // Skip only an empty sample. Preserve start, jitter, ds and order.
    // Sample support AFTER inverting the cursor. Then only lens deflection
    // and the shared, compact gravitational field remain to be covered.
    if(fluidOn>.5)world+=dustInverse*clamp(1.+z*.27,.42,1.36)*((F-z)/F);
    if(z>=-7. && z<=3.4 && texture(supportMap,world/6.4+.5).r<.5)continue;
    world-=toWorld(vec3(bendAt(nd,z)*size/(2.*scale),0.))*((F-z)/F);
    vec4 mat=matter(world);
    float absorb=mat.a*ds*2.7;
    rgb+=tr*mat.rgb*ds*2.3*exp(-.5*absorb);tr*=exp(-absorb);
    edges+=absorb*step(vec4(.91,.80,-.80,-.91),vec4(z));
    front+=absorb*step(vec4(.68,.32,.12,0.),vec4(z));
    back.xyz+=absorb*step(vec3(-.12,-.32,-.68),vec3(z));
   }
  }
 }
 column=exp(-front);wings=exp(-edges);farColumn=vec4(exp(-back.xyz),tr);
 outColor=vec4(bg*tr+1.-exp(-rgb),1.);
}
`;
const starShader=`
layout(location=0) in vec4 source;
layout(location=1) in vec4 pathT;
layout(location=2) in vec4 pathB;
layout(location=3) in vec4 pathN;
layout(location=4) in float sampleId;
layout(location=5) in vec3 packet;
uniform float exposure;
uniform vec3 evolution; // local time, stroke coupling, static flag
out vec3 C;out float A;out float depthVal;out float starClass;
uint rng;
float nextRand(){
 rng=(rng^(rng>>16u))*2246822519u;rng=(rng^(rng>>13u))*3266489917u;
 return float((rng^(rng>>16u))&65535u)/65535.;
}
float scatter(){return nextRand()+nextRand()+nextRand()-1.5;}
void main(){
 rng=uint(gl_InstanceID)*70397u+uint(sampleId)*1777u+1741u;
 // Stable instance IDs and sample prefixes across all preview tiers.
 // The first 16 ranks cover the brightest 8% of 200 possible stars.
 float family=pathB.w;
 float rank=sampleId<16.?1.-.08*nextRand():.92*nextRand();
 float lum=nextRand(),warm=nextRand();
 float chance=family<.5?1.:family<1.5?.27:.11;
 if(nextRand()>chance){
  gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;C=vec3(0.);A=depthVal=starClass=0.;return;
 }
 float t=scatter(),b=scatter(),z=scatter();
 float dispersion=nextRand()<.18?1.54:.83;
 float phaseK=pathN.w*6.2831853;
 float filament=(.16+.16*sin(t*4.7+phaseK))*sin(phaseK+t*2.8);
 vec3 offset=pathT.xyz*(t*1.14)+pathB.xyz*(b*.73+filament)+pathN.xyz*(z*.53+.12*sin(phaseK+3.*t));
 // Constant per-source rank and RNG stream. Offset, density and birth time
 // are all in material coordinates. A camera move never reseeds a cohort.
 float age=max(0.,evolution.x-packet.x);
 float spread=min(1.,length(offset)*.68);
 float dense=packet.z;
 float lag=fract(lum*7.223+warm*9.116+pathN.w)*(.05+.12*spread)+.035*(1.-dense);
 float rise=.24+.26*(1.-dense)+.095*spread;
 float u=max(0.,age-lag);
 float shine=1.;
 if(evolution.z<.5){
  // Short-lived stars fade fully before a new luminous interval.
  // Long-lived stars retain the original grain and all bright ranks.
  float period=1.86+3.7*fract(warm*6.13+pathN.w)+1.1*spread-.48*dense;
  bool transient=sampleId>=16.&&fract(lum*11.47+pathN.w)<.21;
  if(transient){
   float cycle=mod(age,period);
   shine=smoothstep(lag,lag+rise,cycle)*(1.-smoothstep(period-.67,period-.10,cycle));
  }else shine=smoothstep(lag,lag+rise,age);
 }
 // Local self-contraction of a packet about its deposited centre. Analytic
 // critically damped response to the stored brush power. No neighbour loop.
 float tau=u*(3.6+2.3*dense);
 float fall=(evolution.z>.5||tau>=12.)?1.:1.-(1.+tau)*exp(-tau);
 float sizeFactor=1.-.24*evolution.y*packet.y*dense*fall*(1.-.42*spread);
 vec3 p=source.xyz+offset*source.w*dispersion*sizeFactor;
 vec3 moved=convey(p,1.,fall);
 float heat=min(1.,heatAt(moved));
 vec3 q=toCam(moved);
 vec2 nd=projected(q);
 nd=advectDust(nd,q.z);nd+=bendAt(nd,q.z);
 float w=(F-q.z)/F;
 gl_Position=vec4(nd*w,(zdepth(q)*2.-1.)*w,w);
 depthVal=zdepth(q);
 starClass=rank>.99948?3.:rank>.995?2.:rank>.969?1.:0.;
 float physical=clamp(pow(scale/340.,.56),.69,2.4);
 float diameter=starClass>2.5?16.+lum*10.:starClass>1.5?7.+lum*4.:starClass>.5?3.2+lum*1.7:.83+lum*lum*1.4;
 gl_PointSize=clamp(diameter*physical*dpr*F/max(.2,F-q.z)*mix(.48,1.52,starsR09.x),1.,48.);
 float brightness=starClass>2.5?1.35:starClass>1.5?.91:starClass>.5?.56:.055+.23*lum;
 vec3 cold=colorize(mix(vec3(.40,.63,.93),vec3(.69,.86,1.),lum));
 vec3 tint=mix(cold,vec3(1.,.74,.49),clamp(.13+.6*heat+.7*step(.914,warm),0.,1.));
 if(family>1.5)tint=mix(tint,vec3(1.,.68,.43),.65);
 C=mix(tint,vec3(1.,.98,.91),.21*step(1.5,starClass));
 float pulse=.94+.06*sin(time*.72+phaseK+lum*8.);
 A=brightness*pathT.w*(.18+1.2*population)*pulse*(starClass>.5?1.:exposure)*(.18+1.64*starsR09.y);
 // Dust and unresolved central sources. Preserve the original exposure
 // and the complete R03 sample sequence everywhere outside that column.
 float pile=(.60+1.45*starsR09.y)*(.64+population)*(.58+.84*starsR09.x);
 float footprint=clamp(1.28-.0011*scale,.45,1.25);
 A*=shine/(1.+heat*(1.4+1.77*pile*pile)*footprint);
}
`;
const nucleusShader=`
out float CPower;out vec2 haloOffset;out vec4 rayLength;out vec4 rayTip;out float coreDepth;out vec2 plane;
void main(){
 // Two triangles replace one large GL_POINT in the SAME nucleus draw.
 // A nucleus can cross a frame edge without losing the visible half.
 int i=gl_VertexID/6,k=gl_VertexID-6*i;
 vec4 c=centre[i];
 vec3 q=toCam(c.xyz),normal=toCam(axisOf[i]);
 float w=(F-q.z)/F;
 vec2 nd=advectDust(projected(q),q.z);nd+=bendAt(nd,q.z);
 vec2 tangent=vec2(-normal.y,normal.x);
 haloOffset=dot(tangent,tangent)<.000001?vec2(1.,0.):normalize(tangent);
 plane=vec2((k==1||k==4||k==5)?.5:-.5,(k==2||k==3||k==5)?.5:-.5);
 float diameter=clamp(scale*.38*(.73+.30*c.w)/max(w,.19),20.,1.8*max(size.x,size.y));
 gl_Position=vec4((nd+2.*plane*diameter/size)*w,(zdepth(q)*2.-1.)*w,w);
 coreDepth=q.z;
 rayLength=vec4(.30+.7*abs(normal.z),normal.z,innerTwist[i],float(i)*2.7);
 rayTip=vec4(0.);
 CPower=formation[i]*(.24+.39*c.w);
}
`;
const disk=`
void main(){
 vec2 a=haloOffset;
 vec2 d=vec2(dot(plane,a),dot(plane,vec2(-a.y,a.x))/rayLength.x);
 float r=length(d);
 // The orientation and winding follow the solved inner shell.
 vec2 dir=d/max(r,.001);
 float winding=rayLength.z;
 float phase=(1.1+1.72*winding)*log(1.+27.*r)+rayLength.w-1.54*winding;
 float arm=dot(dir,vec2(cos(phase),sin(phase)));
 float stripe=arm*arm;
 float edge=smoothstep(.015,.062,r)*(1.-smoothstep(.19,.43,r));
 float energy=exp(-r*8.5)*edge;
 float ridge=smoothstep(.62,.99,stripe);
 float lit=.32+.63*smoothstep(.05,1.39,winding);
 vec3 colour=mix(vec3(.31,.59,1.),vec3(1.,.67,.34),.53+.40*dir.x*rayLength.y);
 float transmissionAtCore=transmission(coreDepth)*CPower*brightCore;
 float envelope=(1.-smoothstep(.32,.48,length(plane)))*transmissionAtCore;
 vec3 fine=colour*energy*ridge*(1.04+.35*arm)*lit;
 vec3 broad=colour*energy*(.61+.42*stripe)+vec3(.090,.103,.17)*exp(-dot(plane,plane)*29.);
 outColor=vec4((broad+fine*(1.-psfSplit))*envelope,1.);
 crispColor=vec4(fine*psfSplit*envelope,0.);
}
`;
function stepBudget(tier,still){return still?72:[54,44,36,26][tier]}
function emptySpace(gl,allocate){
 // One cell spans four voxels or 0.2 world units. Keep a full ring around
 // every block containing a nonzero RGBA byte. No threshold on faint matter.
 const M=N>>2,S=M*M,L=S*M,grid=new Uint8Array(L),seen=new Uint8Array(L);
 const map=allocate('Texture');
 gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_3D,map);
 gl.texStorage3D(gl.TEXTURE_3D,1,gl.R8,M,M,M);
 for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_3D,p,gl.NEAREST);
 for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(gl.TEXTURE_3D,p,gl.CLAMP_TO_EDGE);
 gl.activeTexture(gl.TEXTURE0);
 let words=null,coreCount=0,changed=false,sent=0,updates=0,scans=0;
 function mark(x,y,z){
  const i=x+y*M+z*S;
  if(!grid[i]){grid[i]=255;changed=true}
 }
 function dilate(x,y,z){
  for(let k=Math.max(0,z-1);k<=Math.min(M-1,z+1);k++)
   for(let j=Math.max(0,y-1);j<=Math.min(M-1,y+1);j++)
    for(let i=Math.max(0,x-1);i<=Math.min(M-1,x+1);i++)mark(i,j,k);
 }
 function guard(p){
  // Keep every cell that could enter the FIRST non-identity rotation.
  // 1 + 3*.012*(3.4+7)/3.4 < 1.111. Core centres never move
  // within a generation. This also covers overlapping rotations.
  const dx=2*HALF/M;
  const gap=p.map(v=>Array.from({length:M},(_,i)=>Math.max(0,Math.abs((i+.5)*dx-HALF-v)-dx*.5)**2));
  for(let z=0;z<M;z++)for(let y=0;y<M;y++){
   const d=gap[1][y]+gap[2][z];if(d>1.12*1.12)continue;
   for(let x=0;x<M;x++)if(d+gap[0][x]<=1.12*1.12)mark(x,y,z);
  }
 }
 function update(f,rebuild){
  if(rebuild){
   grid.fill(0);seen.fill(0);coreCount=0;changed=true;
   words=new Uint32Array(f.voxels.buffer,f.voxels.byteOffset,N*N*N);
  }
  // In a generation voxels only accumulate. Look at dirty rows, four
  // aligned voxels at a time. A missed upload or a reset rebuilds the map.
  const box=rebuild?f:f.dirty;
  if(f.count&&box){
   const {lo,hi}=box;
   for(let z=lo[2];z<=hi[2];z++)for(let y=lo[1];y<=hi[1];y++){
    const row=(z*N+y)*N,b=(z>>2)*S+(y>>2)*M;
    for(let x=lo[0]>>2;x<=(hi[0]>>2);x++){
     if(seen[b+x])continue;
     const i=row+(x<<2);
     if(words[i]|words[i+1]|words[i+2]|words[i+3]){
      seen[b+x]=1;dilate(x,y>>2,z>>2);
     }
    }
   }
   while(coreCount<f.cores.length)guard(f.cores[coreCount++].p);
   scans++;
  }
  if(changed){
   gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_3D,map);
   gl.texSubImage3D(gl.TEXTURE_3D,0,0,0,0,M,M,M,gl.RED,gl.UNSIGNED_BYTE,grid);
   gl.activeTexture(gl.TEXTURE0);sent+=L;updates++;changed=false;
  }
 }
 return {update,stats:()=>({scans,updates,sent,cpuBytes:L*2,textureBytes:L})};
}
function create(api){
 const {gl,allocate,program,common,uniforms,U,volumeVert,starFrag,coreStarFrag,
     distantSource,cosmicSource,cosmicFrag,perfDraw,instanced,compose,vao,nt}=api;
 const header='#version 300 es\n'+common;
 function link(v,f){
  const prog=program(v,f),u=U(prog);
  for(const name of ['supportMap','fieldMap','hasMatter','lower','upper','attractors','centre[0]','camCentre[0]','axisOf[0]','exposure','evolution','orbits','masses','formation','innerTwist'])
   u[name]=gl.getUniformLocation(prog,name);
  return {prog,u};
 }
 const support=emptySpace(gl,allocate);
 const volume=link(volumeVert,header+volumeShader);
 const distant=link(distantSource(common,true),starFrag),cosmic=link(cosmicSource(common),cosmicFrag);
 const stars=link(header+starShader,starFrag);
 const prefix=coreStarFrag.slice(0,coreStarFrag.indexOf('void main()'))
   .replace('in float CPower;','in vec2 plane;in float coreDepth;in float CPower;');
 const nucleus=link(header+nucleusShader,prefix+disk);
 const collapse=allocate('Texture'),packetBuffer=allocate('Buffer');
 gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,collapse);
 gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16F,WIDTH,6);
 for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
 for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
 gl.activeTexture(gl.TEXTURE0);
 const starVao=allocate('VertexArray'),buffer=allocate('Buffer'),tex=allocate('Texture');
 gl.bindVertexArray(starVao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 gl.bufferData(gl.ARRAY_BUFFER,CAP*STRIDE*4,gl.DYNAMIC_DRAW);
 for(let i=0;i<4;i++){
  gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,STRIDE*4,i*16);
  gl.vertexAttribDivisor(i,1);
 }
 gl.bindBuffer(gl.ARRAY_BUFFER,packetBuffer);
 gl.bufferData(gl.ARRAY_BUFFER,CAP*12,gl.DYNAMIC_DRAW);
 gl.enableVertexAttribArray(5);gl.vertexAttribPointer(5,3,gl.FLOAT,false,12,0);
 gl.vertexAttribDivisor(5,1);
 // ANGLE requires an enabled per-vertex stream with a divisor of zero.
  const sampleBuffer=allocate('Buffer');gl.bindBuffer(gl.ARRAY_BUFFER,sampleBuffer);
 gl.bufferData(gl.ARRAY_BUFFER,Float32Array.from({length:200},(_,i)=>i),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(4);gl.vertexAttribPointer(4,1,gl.FLOAT,false,4,0);
  // Small fixed transient stream shares the approved star shader; never the saved field.
  const echoVao=allocate('VertexArray'),echoBuffer=allocate('Buffer'),echoPacket=allocate('Buffer');
  gl.bindVertexArray(echoVao);gl.bindBuffer(gl.ARRAY_BUFFER,echoBuffer);
  gl.bufferData(gl.ARRAY_BUFFER,32*STRIDE*4,gl.DYNAMIC_DRAW);
  for(let i=0;i<4;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,STRIDE*4,i*16);gl.vertexAttribDivisor(i,1)}
  gl.bindBuffer(gl.ARRAY_BUFFER,echoPacket);gl.bufferData(gl.ARRAY_BUFFER,32*12,gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(5);gl.vertexAttribPointer(5,3,gl.FLOAT,false,12,0);gl.vertexAttribDivisor(5,1);
  gl.bindBuffer(gl.ARRAY_BUFFER,sampleBuffer);gl.enableVertexAttribArray(4);gl.vertexAttribPointer(4,1,gl.FLOAT,false,4,0);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_3D,tex);
 gl.texStorage3D(gl.TEXTURE_3D,1,gl.RGBA8,N,N,N);
 for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_3D,p,gl.LINEAR);
 for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(gl.TEXTURE_3D,p,gl.CLAMP_TO_EDGE);
 gl.activeTexture(gl.TEXTURE0);
 let last=null,version=-1,generation=-1,uploaded=0,bytes=0;
 const centers=new Float32Array(12),axes=new Float32Array(9),camCenters=new Float32Array(9);
 // Camera-space lens centres are invariant during every material draw.
 // Preserve shader highp operation order on the uploaded float32 values.
 const f32=Math.fround;
 function cameraCentres(f){
  const q=api.paintView().quaternion.map(f32),[x,y,z,w]=q;
  for(let i=0;i<f.cores.length;i++){
   const k=i*4,m=i*3,a=centers[k],b=centers[k+1],c=centers[k+2];
   const tx=f32(2*f32(f32(y*c)-f32(z*b))),ty=f32(2*f32(f32(z*a)-f32(x*c))),tz=f32(2*f32(f32(x*b)-f32(y*a)));
   camCenters[m]=f32(f32(a+f32(w*tx))+f32(f32(y*tz)-f32(z*ty)));
   camCenters[m+1]=f32(f32(b+f32(w*ty))+f32(f32(z*tx)-f32(x*tz)));
   camCenters[m+2]=f32(f32(c+f32(w*tz))+f32(f32(x*ty)-f32(y*tx)));
  }
 }
 const lower=new Float32Array(3),upper=new Float32Array(3);
 // The radial map cannot increase distance from its own centre.
 // Enclose the affected portion of a box, ordered as in the vertex shader.
 function swept(lo,hi,cores,all=false){
  for(const c of cores){
   let gap=0,far=0;
   for(let i=0;i<3;i++){
    const a=lo[i]-c.p[i],b=hi[i]-c.p[i];
    gap+=Math.max(a,-b,0)**2;far+=Math.max(a*a,b*b);
   }
   if(!all&&gap>1.01)continue;
   const r=all?1.006:Math.min(1,Math.sqrt(far))+.006;
   // For radius >= .64, .76, .86 the arc r * theta is bounded by
   // .46, .29, .14 (theta <= 1.95*(1-(r-1/96)^2)^2). Take the tighter
   // of the inner ball and the arc for each side. Include roundoff.
   for(let i=0;i<3;i++){
    const p=c.p[i],u=Math.sqrt(Math.max(0,1-c.axis[i]**2));
    const extent=h=>all?r:Math.min(r,.006+Math.min(Math.max(.64,h+.46*u),Math.max(.76,h+.29*u),Math.max(.86,h+.14*u)));
    lo[i]=Math.min(lo[i],p-extent(p-lo[i]));hi[i]=Math.max(hi[i],p+extent(hi[i]-p));
   }
  }
 }
 let revision=-1,orbitBytes=0,orbitUpdates=0,packetBytes=0;
 function upload(f){
  if(last!==f||revision!==f.flow.revision){
   revision=f.flow.revision;
   if(f.cores.length){
    const rows=2*f.cores.length;
    gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,collapse);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,WIDTH,rows,gl.RGBA,gl.FLOAT,f.flow.atlas);
    gl.activeTexture(gl.TEXTURE0);orbitBytes+=rows*WIDTH*16;orbitUpdates++;
   }
  }
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_3D,tex);
  if(last===f&&version===f.version){gl.activeTexture(gl.TEXTURE0);return}
  const fresh=last!==f||generation!==f.generation;
  const full=fresh||!f.dirty;
  if(f.count||uploaded){
   const lo=full?[0,0,0]:f.dirty.lo,hi=full?[N-1,N-1,N-1]:f.dirty.hi;
   const [x,y,z]=lo,[w,h,d]=hi.map((v,i)=>v-lo[i]+1);
   gl.pixelStorei(gl.UNPACK_ROW_LENGTH,N);gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT,N);
   try{gl.texSubImage3D(gl.TEXTURE_3D,0,x,y,z,w,h,d,gl.RGBA,gl.UNSIGNED_BYTE,f.voxels,4*(x+N*(y+N*z)))}
   finally{gl.pixelStorei(gl.UNPACK_ROW_LENGTH,0);gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT,0)}
   bytes+=w*h*d*4;
  }
  gl.activeTexture(gl.TEXTURE0);
  support.update(f,full);
  const from=fresh?0:uploaded;
  if(f.count>from){
   gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
   gl.bufferSubData(gl.ARRAY_BUFFER,from*STRIDE*4,f.instances,from*STRIDE,(f.count-from)*STRIDE);
   bytes+=(f.count-from)*STRIDE*4;
   gl.bindBuffer(gl.ARRAY_BUFFER,packetBuffer);
   gl.bufferSubData(gl.ARRAY_BUFFER,from*12,f.flow.packets,from*3,(f.count-from)*3);
   packetBytes+=(f.count-from)*12;
  }
  centers.fill(0);axes.fill(0);
  f.cores.forEach((c,i)=>{centers.set(c.p,i*4);centers[i*4+3]=c.strength;axes.set(c.axis,i*3)});
  for(let i=0;i<3;i++){
   lower[i]=f.lo[i]*(2*HALF/N)-HALF;
   upper[i]=(f.hi[i]+1)*(2*HALF/N)-HALF;
  }
  swept(lower,upper,f.cores);
  last=f;generation=f.generation;version=f.version;uploaded=f.count;f.dirty=null;
 }
 function bind(pass,f,state,array=vao){
  const u=pass.u;
  gl.useProgram(pass.prog);gl.bindVertexArray(array);uniforms(u);
  if(u.attractors)gl.uniform1i(u.attractors,f.cores.length);
  if(u['centre[0]'])gl.uniform4fv(u['centre[0]'],centers);
   if(u['camCentre[0]'])gl.uniform3fv(u['camCentre[0]'],camCenters);
  if(u['axisOf[0]'])gl.uniform3fv(u['axisOf[0]'],axes);
  if(u.orbits)gl.uniform1i(u.orbits,7);
  if(u.masses)gl.uniform3fv(u.masses,f.flow.lenses);
  if(u.formation)gl.uniform3fv(u.formation,f.flow.formation);
  if(u.innerTwist)gl.uniform3fv(u.innerTwist,f.flow.shear);
  if(u.lensStrength)gl.uniform1f(u.lensStrength,1);
  if(u.evolution)gl.uniform3f(u.evolution,f.flow.tick/60,f.flow.gravity*.01*(.36+.64*state.density*.01),state.mode==='static'?1:0);
  if(u.brightCore)gl.uniform1f(u.brightCore,state.core*.01);
  return u;
 }
 // Reuse the four optical targets only during a fixed-view stroke.
 // A change of global bounds changes the ray quadrature everywhere. Changing
 // a lens, camera, time, quality or gesture also invalidates the entire pass.
 let previousToken=null,previousKey='',clipped=0,volumePasses=0,volumePixels=0,fullPixels=0;
 function coverage(f,token,tier,w,h){
  const changed=f.dirty;
  const key=token?[w,h,tier,...f.lo,...f.hi,...f.cores.map(c=>c.strength),...f.flow.lenses,...f.flow.formation].join():'';
  const allowed=token&&previousToken===token&&previousKey===key&&last===f&&generation===f.generation;
  previousKey=key;previousToken=token;
  if(!allowed||!changed)return null;
  const dx=2*HALF/N;
  // During a stroke the shared optical map can evolve even if no lens
  // changes mass. Include each affected support before projecting the tile.
  const lo=changed.lo.map(v=>(v-1)*dx-HALF),hi=changed.hi.map(v=>(v+2)*dx-HALF);
  swept(lo,hi,f.cores,revision!==f.flow.revision);
  const {width,height,scale}=api.paintView();
  let x0=w,x1=0,y0=h,y1=0;
  for(let mask=0;mask<8;mask++){
   const p=[mask&1?lo[0]:hi[0],mask&2?lo[1]:hi[1],mask&4?lo[2]:hi[2]];
   if(api.camera(p)[2]>=3.39)return null;
   const [u,v]=api.project(p),x=u*w/width,y=(1-v/height)*h;
   x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
  }
  // |r|*.0031/(.017+r²) <= .01189 per lens, plus two boundary pixels.
  const pad=2+Math.ceil(.012*scale*f.cores.length*Math.max(w/width,h/height));
  x0=Math.max(0,Math.floor(x0)-pad);x1=Math.min(w,Math.ceil(x1)+pad);
  y0=Math.max(0,Math.floor(y0)-pad);y1=Math.min(h,Math.ceil(y1)+pad);
  if(x1<=x0||y1<=y0||(x1-x0)*(y1-y0)>.9*w*h)return null;
  return [x0,y0,x1-x0,y1-y0];
 }
 function draw(f,state,tier,still,active,token,w,h){
  const tile=coverage(f,active||still?null:token,tier,w,h);
  upload(f);
  cameraCentres(f);
  const u=bind(volume,f,state);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_3D,nt);
  gl.uniform1i(u.noiseMap,0);gl.uniform1i(u.fieldMap,1);gl.uniform1i(u.supportMap,3);
  gl.uniform1f(u.hasMatter,f.count?1:0);
  gl.uniform1f(u.steps,stepBudget(tier,still));
  const margin=(f.cores.length?.19:.025)+(active?.27:0);
  gl.uniform3f(u.lower,lower[0]-margin,lower[1]-margin,lower[2]-margin);
  gl.uniform3f(u.upper,upper[0]+margin,upper[1]+margin,upper[2]+margin);
  volumePasses++;fullPixels+=w*h;
  if(tile){gl.enable(gl.SCISSOR_TEST);gl.scissor(...tile);clipped++;volumePixels+=tile[2]*tile[3]}
  else volumePixels+=w*h;
  try{perfDraw(gl.TRIANGLES,0,3)}finally{if(tile)gl.disable(gl.SCISSOR_TEST)}
  compose();
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
  bind(distant,f,state);perfDraw(gl.POINTS,0,Math.round(84000*state.backgroundStars*.01));
  if(state.secondaryGalaxies>.02||state.nebulae>.02){
   const cu=bind(cosmic,f,state),budget=[1300,900,620,360][tier];
   for(const [kind,amount] of [state.secondaryGalaxies,state.nebulae].entries()){
    if(amount<=.02)continue;
    const per=kind===0?budget:Math.round(budget*.48);
    gl.uniform1f(cu.cosmicMode,kind);gl.uniform1f(cu.cosmicAmount,amount*.01);gl.uniform1f(cu.cosmicBudget,per);
    perfDraw(gl.POINTS,0,per*(kind===0?9:6));
   }
  }
  if(f.count&&state.starDensity>.01){
   const su=bind(stars,f,state,starVao);
   // Count every deposit, in order, before any visibility test. Preserve the high preview exposure.
   const limit=still?300000:225000;
   const samples=Math.min(200,Math.floor(limit/f.count));
   gl.uniform1f(su.exposure,Math.min(2.4,Math.pow(200/samples,.65)));
   instanced(samples,f.count);
  }
  const echo=f.brushEcho;
  if(!still&&echo?.visible){
   const su=bind(stars,f,state,echoVao);gl.uniform1f(su.exposure,1);
   gl.bindBuffer(gl.ARRAY_BUFFER,echoBuffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,echo.instances);
   gl.bindBuffer(gl.ARRAY_BUFFER,echoPacket);gl.bufferSubData(gl.ARRAY_BUFFER,0,echo.packets);
   instanced(3,32);
  }
  if(f.cores.length&&state.core>.01){
   bind(nucleus,f,state);perfDraw(gl.TRIANGLES,0,6*f.cores.length);
  }
  gl.disable(gl.BLEND);
 }
 return {draw,stats:()=>({uploaded,bytes:bytes+support.stats().sent+packetBytes+orbitBytes,packetBytes,orbitBytes,orbitUpdates,revision,support:support.stats(),version,clipped,volumePasses,volumePixels,fullPixels})};
}
root.UniverseMaterial=Object.freeze({optics,create,stepBudget});
})(globalThis);
