/* Universe · referências reais. O catálogo não escreve na pintura nem inicia frames.
 * Os parâmetros pertencem ao motor visual. Somente a geometria e as referências
 * em cada ficha têm interpretação observacional, com as ressalvas em FONTES.md. */
(function(root){
'use strict';
const Q=root.UniverseOrientation;
const DEG=Math.PI/180,mod=(x,n)=>((x%n)+n)%n;
const source=(name,url)=>Object.freeze({name,url});
const hubble='https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-';
const messier=n=>source('Hubble · M'+n,hubble+'messier-catalog/messier-'+n+'/');
const caldwell=n=>source('Hubble · C'+n,hubble+'caldwell-catalog/caldwell-'+n+'/');
const phangs=source('PHANGS–MUSE · geometria','https://academic.oup.com/view-large/406962566');
const things=source('THINGS · geometria','https://arxiv.org/pdf/0810.2125#page=8');
const disk=(inclination,pa,detail={})=>Object.freeze({inclination,pa,...detail});
// Canonical R02/R03 pose. PA is measured east of north, modulo 180°.
// The base phase and seed rotate the intrinsic bar BEFORE the camera.
function barAzimuth(seed,geometry){
 let i=(seed^213721)>>>0;
 i=Math.imul(i^(i>>>16),0x7feb352d);i=Math.imul(i^(i>>>15),0x846ca68b);
 const turns=((i^(i>>>16))>>>0)/4294967296;
 const phi=geometry.barIntrinsic??Math.atan(Math.tan((geometry.barPA-geometry.pa)*DEG)/Math.cos(geometry.inclination*DEG))/DEG;
 return Math.round(10*mod(phi-.2/DEG-360*turns,180))/10;
}
const catalog=[
 {
  id:'m31',name:'Andrômeda',code:'M31',family:'Espiral',
  feature:'Disco muito inclinado, bojo luminoso e faixas de poeira.',
  limit:'O ângulo da barra vem de um estudo dinâmico. Os anéis e as galáxias satélites ficam de fora.',
  geometry:disk(77,38,{barIntrinsic:54.7}),
  sources:[messier(31),source('Blaña Díaz et al. · barra e disco','https://arxiv.org/pdf/1808.07494#page=3'),source('NASA · anéis','https://science.nasa.gov/photojournal/andromeda/')],
  model:{type:'barred',seed:31328,armCount:2,symmetry:76,armPitch:90,armWidth:56,hue:214,density:69,dust:80,core:48,tails:48,depth:42,starSize:38,starDensity:48,backgroundStars:32,zoom:1.18}
 },
 {
  id:'m51a',name:'Redemoinho',code:'M51a',family:'Espiral de dois braços',
  feature:'Dois braços bem marcados envolvem a galáxia principal, NGC 5194.',
  limit:'A companheira NGC 5195 e sua ação gravitacional não são simuladas.',
  geometry:disk(22,173,{pitch:18.2}),
  sources:[messier(51),source('Webb · estrutura','https://esawebb.org/images/comparisons/potm2308/'),source('PAWS · geometria','https://arxiv.org/abs/1401.3759'),source('Abertura dos braços','https://arxiv.org/pdf/2502.14989#page=5')],
  model:{type:'spiral',seed:51167,armCount:2,symmetry:45,armPitch:100,armWidth:51,hue:207,density:73,dust:65,core:34,tails:57,depth:44,starSize:42,starDensity:50,backgroundStars:22,azimuth:280,zoom:.98}
 },
 {
  id:'m87',name:'M87',code:'NGC 4486',family:'Elíptica gigante',
  feature:'Uma concentração de estrelas se dissolve num halo sem braços espirais.',
  limit:'O jato e o buraco negro central ficam fora do modelo estelar.',
  geometry:null,
  sources:[messier(87),source('NASA · jato','https://science.nasa.gov/image-article/apod-2025-february-20-messier-87/')],
  model:{type:'elliptical',seed:87323,armCount:2,symmetry:100,armPitch:50,armWidth:50,hue:43,density:67,dust:4,core:14,tails:76,depth:84,starSize:27,starDensity:41,backgroundStars:19,azimuth:50.1,tilt:15,rotation:28,zoom:1.13}
 },
 {
  id:'m33',name:'Triângulo',code:'M33',family:'Espiral floculenta',
  feature:'Os agrupamentos jovens desenham uma espiral fragmentada.',
  limit:'As faixas largas sugerem fragmentos. A barra da população antiga não aparece.',
  geometry:disk(56,23),
  sources:[messier(33),source('PHATTER · populações','https://arxiv.org/abs/2308.11618'),source('Tabatabaei et al. · geometria','https://arxiv.org/pdf/0706.0261#page=2')],
  model:{type:'spiral',seed:33828,armCount:3,symmetry:8,armPitch:60,armWidth:91,hue:201,density:57,dust:39,core:9,tails:47,depth:53,starSize:43,starDensity:43,backgroundStars:35,azimuth:35,zoom:1.09}
 },
 {
  id:'m101',name:'Catavento',code:'M101',family:'Espiral assimétrica',
  feature:'Vista quase de frente, a espiral mostra muitos segmentos irregulares.',
  limit:'Cinco faixas sugerem a assimetria. O número de braços é uma escolha visual.',
  geometry:disk(18,39,{pitch:22.77}),
  sources:[messier(101),things,source('Waller et al. · segmentos','https://arxiv.org/abs/astro-ph/9612165'),source('Abertura dos braços','https://arxiv.org/pdf/2002.02307#page=4')],
  model:{type:'spiral',seed:101987,armCount:5,symmetry:0,armPitch:97,armWidth:34,hue:218,density:61,dust:48,core:22,tails:73,depth:39,starSize:37,starDensity:46,backgroundStars:27,azimuth:315,zoom:.96}
 },
 {
  id:'m81',name:'Bode',code:'M81',family:'Espiral de dois braços',
  feature:'Braços azulados contornam um bojo amarelado e concentrado.',
  limit:'A abertura se inspira no gás neutro. M82 e as pontes de gás ficam de fora.',
  geometry:disk(59,330,{pitch:15}),
  sources:[messier(81),things,source('Choi et al. · dois braços em H I','https://arxiv.org/pdf/1507.07000#page=3')],
  model:{type:'spiral',seed:81135,armCount:2,symmetry:87,armPitch:99,armWidth:29,hue:211,density:63,dust:63,core:55,tails:49,depth:42,starSize:39,starDensity:46,backgroundStars:21,azimuth:330,zoom:1.10}
 },
 {
  id:'m74',name:'Fantasma',code:'M74',family:'Espiral de dois braços',
  feature:'A vista quase frontal destaca os braços e suas faixas de poeira.',
  limit:'A simetria é aproximada. A emissão de cada nebulosa foi simplificada.',
  geometry:disk(8.9,20.7,{pitch:16.2}),
  sources:[messier(74),source('ESA/Hubble · braços','https://esahubble.org/news/heic0719/'),phangs,source('Kendall et al. · abertura','https://arxiv.org/pdf/1411.5792#page=7')],
  model:{type:'spiral',seed:74922,armCount:2,symmetry:96,armPitch:98,armWidth:38,hue:196,density:53,dust:72,core:20,tails:52,depth:38,starSize:35,starDensity:44,backgroundStars:18,azimuth:95,zoom:1.05}
 },
 {
  id:'ngc1300',name:'NGC 1300',code:'NGC 1300',family:'Espiral barrada',
  feature:'Dois braços partem das pontas de uma barra longa e proeminente.',
  limit:'O desenho representa a barra principal. A espiral interna não é resolvida.',
  geometry:disk(31.8,278,{barIntrinsic:0}),
  sources:[source('Hubble · barra e braços','https://science.nasa.gov/image-detail/ngc-1300/'),phangs,source('Barra e linha de nós','https://arxiv.org/pdf/astro-ph/0311143#page=8')],
  model:{type:'barred',seed:1300008,armCount:2,symmetry:88,armPitch:58,armWidth:41,hue:215,density:72,dust:68,core:34,tails:69,depth:43,starSize:40,starDensity:47,backgroundStars:23,zoom:.95}
 },
 {
  id:'ngc253',name:'Moeda de Prata',code:'NGC 253',family:'Espiral barrada',
  feature:'Poeira e formação estelar intensa marcam o disco visto quase de perfil.',
  limit:'A barra fica encurtada pela projeção. O vento galáctico não é modelado.',
  geometry:disk(78.5,52,{barPA:70}),
  sources:[caldwell(65),source('Geometria da barra e do disco','https://arxiv.org/pdf/astro-ph/0010252#page=28'),source('Estrutura do disco','https://arxiv.org/abs/1405.7301')],
  model:{type:'barred',seed:253623,armCount:2,symmetry:39,armPitch:83,armWidth:78,hue:29,density:78,dust:96,core:39,tails:58,depth:58,starSize:36,starDensity:49,backgroundStars:28,zoom:1.24}
 },
 {
  id:'ngc891',name:'NGC 891',code:'NGC 891',family:'Espiral de perfil',
  feature:'Uma faixa escura de poeira divide o disco quase de perfil.',
  limit:'A vista lateral não permite contar os braços. A estrutura interna é ilustrativa.',
  geometry:disk(89.8,22),
  sources:[caldwell(23),source('Alton et al. · inclinação','https://orca.cardiff.ac.uk/id/eprint/38201/1/Alton%202000.pdf#page=3'),source('Eixo maior no céu','https://arxiv.org/pdf/0903.4211#page=5')],
  model:{type:'spiral',seed:891763,armCount:2,symmetry:74,armPitch:67,armWidth:50,hue:39,density:61,dust:95,core:26,tails:55,depth:34,starSize:31,starDensity:43,backgroundStars:35,azimuth:5,zoom:1.08}
 },
 {
  id:'ngc6822',name:'Barnard',code:'NGC 6822',family:'Anã irregular',
  feature:'Nuvens com formação de estrelas se espalham sem um padrão espiral.',
  limit:'Os grupos são sintéticos. A posição de cada nebulosa é ilustrativa.',
  geometry:null,
  sources:[source('ESO · galáxia de Barnard','https://www.eso.org/public/news/eso0938/'),caldwell(57)],
  model:{type:'irregular',seed:6822714,armCount:2,symmetry:0,armPitch:50,armWidth:50,hue:222,density:50,dust:27,core:29,tails:54,depth:57,starSize:47,starDensity:39,backgroundStars:43,azimuth:160.7,tilt:27,rotation:61,zoom:1.16}
 },
 {
  id:'ic1613',name:'IC 1613',code:'IC 1613',family:'Anã irregular',
  feature:'A pouca poeira deixa à vista uma população difusa de estrelas.',
  limit:'A distribuição dos grupos é artística. A poeira relativa não mede a massa de gás.',
  geometry:null,
  sources:[source('ESO · estrutura e poeira','https://www.eso.org/public/news/eso1603/')],
  model:{type:'irregular',seed:1613727,armCount:2,symmetry:0,armPitch:50,armWidth:50,hue:200,density:35,dust:3,core:3,tails:37,depth:79,starSize:38,starDensity:33,backgroundStars:17,azimuth:107.2,tilt:6,rotation:338,zoom:1.21}
 }
];
const items=Object.freeze(catalog.map(entry=>{
 const model={secondaryGalaxies:0,nebulae:0,backgroundDepth:51,backgroundVariation:47,...entry.model},g=entry.geometry;
 if(g){
  model.tilt=g.inclination;
  model.rotation=Number(mod(g.pa+90,180).toFixed(1));
  if(model.type==='barred')model.azimuth=barAzimuth(model.seed,g);
 }
 return Object.freeze({...entry,model:Object.freeze(model),sources:Object.freeze(entry.sources)});
}));
const byId=new Map(items.map(item=>[item.id,item])),bySeed=new Map(items.map(item=>[item.model.seed,item]));
const bodyKeys=['type','hue','density','dust','core','tails','depth','starSize','starDensity'];
const arms=['symmetry','armPitch','armWidth'];
function apply(id){
 const item=byId.get(id);
 if(!item)throw new RangeError('Galáxia desconhecida.');
 return {...item.model,cameraQuat:Q.legacy(item.model)};
}
function match(state){
 if(!state||state.paintField)return null;
 const item=bySeed.get(state.seed);
 if(!item||!bodyKeys.every(k=>state[k]===item.model[k]))return null;
 if(state.type==='spiral'&&state.armCount!==item.model.armCount)return null;
 if((state.type==='barred'||state.type==='spiral')&&!arms.every(k=>state[k]===item.model[k]))return null;
 return item.id;
}
// Small geometric keys, never image assets. Their angles refer to the initial pose.
function glyph(item){
 const ns='http://www.w3.org/2000/svg';
 function svg(name,attrs){
  const e=document.createElementNS(ns,name);
  for(const [key,val] of Object.entries(attrs))e.setAttribute(key,String(val));
  return e;
 }
 const icon=svg('svg',{viewBox:'-12 -12 24 24','aria-hidden':true,focusable:false});
 if(item.geometry){
  const g=item.geometry,ellipse=svg('g',{transform:'rotate('+(-item.model.rotation)+')'});
  const k=Math.cos(g.inclination*DEG);
  ellipse.append(svg('ellipse',{rx:10,ry:Math.max(.7,10*k)}));
  if(item.model.type==='barred'){
   const a=(g.barIntrinsic??Math.atan(Math.tan((g.barPA-g.pa)*DEG)/k)/DEG)*DEG;
   const x=6*Math.cos(a),y=-6*Math.sin(a)*k;
   ellipse.append(svg('line',{x1:-x,y1:-y,x2:x,y2:y,'stroke-width':2}));
  }else ellipse.append(svg('circle',{r:1.4,fill:'currentColor',stroke:'none'}));
  icon.append(ellipse);
 }else if(item.model.type==='elliptical'){
  for(const r of [9,5,2])icon.append(svg('ellipse',{rx:r,ry:r*.86,transform:'rotate(-28)'}));
 }else{
  const points=item.id==='ngc6822'?[[-4,7],[-3,4],[-2,0],[2,1],[4,-5],[0,-7],[-6,-2],[6,-2]]:[[-8,2],[-5,-6],[-1,-3],[0,5],[4,7],[8,-2],[4,-4],[6,2]];
  for(const [cx,cy] of points)icon.append(svg('circle',{cx,cy,r:1.2,fill:'currentColor',stroke:'none'}));
 }
 return icon;
}
function mount({onSelect}){
 if(typeof onSelect!=='function')throw new TypeError('Informe a seleção de galáxia.');
 const $=id=>document.getElementById(id);
 const selector=$('recommended'),generic=$('type');
 if(!selector||!generic||!$('view-shape')||$('galaxias-reais'))throw Error('Painel de galáxias indisponível.');
 function node(tag,cls,txt){
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(txt!=null)el.textContent=txt;
  return el;
 }
 const box=node('section','gr-box'),deck=node('div','gr-grid'),heading=node('div','gr-head');
 const oldControls=selector.getAttribute('aria-controls');
 box.id='galaxias-reais';box.setAttribute('aria-label','Galáxias reais');
 selector.setAttribute('aria-controls',generic.id+' '+box.id);
 heading.append(node('strong','','Galáxias reais'),node('span','',String(items.length)+' modelos'));
 const intro=node('p','gr-note','Interpretações artísticas com dados astronômicos.');
 deck.setAttribute('role','group');deck.setAttribute('aria-label','Escolha uma galáxia');
 box.append(heading,intro,deck);
 const card=node('section','gr-card');card.hidden=true;card.setAttribute('aria-label','Sobre a referência');
 generic.after(box,card);
 const buttons=new Map();
 for(const item of items){
  const title=item.code===item.name?item.name:item.name+' · '+item.code;
  const button=node('button','gr-choice');
  button.type='button';button.dataset.galaxyId=item.id;
  button.setAttribute('aria-pressed','false');
  button.setAttribute('aria-label',title+' · '+item.family);
  button.title=title+' · '+item.feature;
  const text=node('span','gr-name');
  text.append(node('strong','',item.name),node('small','',item.code===item.name?item.family:item.code));
  button.append(glyph(item),text);deck.append(button);buttons.set(item.id,button);
  button.addEventListener('click',()=>onSelect(item.id));
 }
 const expand=()=>{box.hidden=generic.hidden};
 const watcher=new MutationObserver(expand);
 watcher.observe(generic,{attributes:true,attributeFilter:['hidden']});expand();
 const fmt=n=>String(n).replace('.',',')+'°';
 function showCard(it){
  card.replaceChildren();
  card.hidden=!it;
  if(!it)return;
  const head=node('div','gr-head');
  head.append(node('strong','',it.name===it.code?it.code:it.name+' · '+it.code));
  const label=node('span','gr-model','Modelo artístico');
  head.append(label);
  const geo=it.geometry;
  const info=geo?'Vista inicial · inclinação '+fmt(geo.inclination)+' · PA '+fmt(geo.pa):'Enquadramento artístico';
  const pos=node('p','gr-geo',info);
  const details=node('details','gr-detail');
  const explanation=geo?'O eixo maior segue o ângulo de posição (PA), medido do norte para o leste. Você pode girar a câmera.':'A câmera foi escolhida para mostrar a forma desta galáxia.';
  details.append(node('summary','','Como foi representada'),node('p','',explanation),node('p','',it.limit),node('p','','Cores, tempo e escala são ilustrativos.'));
  if(it.id==='m51a')details.append(node('p','','O traçado usa como referência os ângulos de 19,6° e 16,8° medidos no infravermelho.'));
  else if(geo?.pitch)details.append(node('p','','A abertura dos braços foi aproximada em '+fmt(geo.pitch)+' antes das variações locais.'));
  if(it.id==='m101')details.append(node('p','','A orientação do disco e a abertura vêm de estudos que adotam projeções diferentes.'));
  const links=node('div','gr-links');
  for(const ref of it.sources){
   const a=node('a','',ref.name+' ↗');a.href=ref.url;a.target='_blank';a.rel='noopener noreferrer';
   a.setAttribute('aria-label',ref.name+', abre em nova guia');links.append(a);
  }
  details.append(links);
  card.append(head,node('p','gr-family',it.family),pos,node('p','',it.feature),details);
 }
 let current=null;
 function sync(id,standard){
  const item=standard?null:byId.get(id)??null;
  const next=item?.id??null;
  expand();
  if(current!==next){
   if(current)buttons.get(current).setAttribute('aria-pressed','false');
   if(next)buttons.get(next).setAttribute('aria-pressed','true');
   showCard(item);
   if(current&&!item&&!standard){
    const base=generic.querySelector('[aria-pressed="true"]')?.textContent.trim()||'Galáxia';
    $('sceneTitle').textContent=base;
    $('sceneKicker').textContent='GALÁXIAS RECOMENDADAS';
    $('sceneHint').textContent='Arraste para orbitar · Roda para aproximar';
    $('galaxy').setAttribute('aria-label','Prévia da galáxia '+base.toLowerCase()+'. Setas para orbitar, mais e menos para aproximar.');
   }
   current=next;
  }
  if(!item)return;
  const write=(id,v)=>{if($(id).textContent!==v)$(id).textContent=v};
  write('sceneKicker',(item.code===item.name?item.family.toUpperCase():item.code)+' · MODELO ARTÍSTICO');
  write('sceneTitle',item.name);
  write('sceneHint','Arraste para orbitar · Roda para aproximar');
  const label='Modelo artístico de '+item.name+'. Setas para orbitar, mais e menos para aproximar. Shift para precisão e Alt com setas para rotação axial.';
  if($('galaxy').getAttribute('aria-label')!==label)$('galaxy').setAttribute('aria-label',label);
 }
 function destroy(){
  watcher.disconnect();box.remove();card.remove();
  if(oldControls===null)selector.removeAttribute('aria-controls');else selector.setAttribute('aria-controls',oldControls);
 }
 return Object.freeze({sync,destroy});
}
root.UniverseGalaxias=Object.freeze({version:'RD01',items,apply,match,mount});
})(globalThis);
