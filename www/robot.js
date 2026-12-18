/* Rivet • original modular models and software 3D rasterizer.
   Coordinates are in part space, +Y up, +Z toward the viewer. No network,
   WebGL, binary model files or external libraries needed. */
window.RivetModel=function(scene,sky,cfg,stickers,logos){
'use strict';
const ctx=scene.getContext('2d'),back=sky.getContext('2d');
const cos=Math.cos,sin=Math.sin,abs=Math.abs,pi=Math.PI,tau=2*pi,min=Math.min,max=Math.max,cut=(a,b,c)=>a<b?b:a>c?c:a;
let finished=false,yaw=0,pitch=0,Y=65,pose=0,stride=0,lift=0,lean=0,separate=0,preview=false;
const stickerNames=['Heart','Lightning','Star','Flower','Checker flag','07'];
function stamp(i){
 const c=document.createElement('canvas'); c.width=c.height=128;
 const x=c.getContext('2d');x.lineJoin='round';x.lineCap='round';
 function poly(pts,fill,edge='#fffbed',b=8){
  x.beginPath();pts.forEach(([u,v],k)=>k?x.lineTo(u,v):x.moveTo(u,v));x.closePath();x.lineWidth=b;x.strokeStyle=edge;x.stroke();x.fillStyle=fill;x.fill()
 }
 if(i===0){poly([[13,31],[29,31],[29,16],[50,16],[50,31],[76,31],[76,16],[99,16],[99,31],[114,31],[114,65],[99,65],[99,81],[82,81],[82,96],[69,96],[69,109],[56,109],[56,96],[44,96],[44,81],[28,81],[28,65],[13,65]],'#ff3467');x.fillStyle='#ffb6bd';x.fillRect(28,34,17,13)}
 if(i===1){poly([[59,10],[102,10],[76,48],[106,48],[35,119],[46,75],[20,75]],'#ffba09','#fff5d0',11);poly([[59,10],[102,10],[76,48],[106,48],[35,119],[46,75],[20,75]],'#ffcf12','#572738',4)}
 if(i===2){poly(Array.from({length:10},(_,j)=>[64+(j%2?26:55)*sin(j*pi/5),65-(j%2?26:55)*cos(j*pi/5)]),'#ffb400');x.fillStyle='#632d49';[53,73].forEach(u=>x.fillRect(u,54,5,12))}
 if(i===3){for(let j=0;j<6;j++){x.fillStyle='#fff5f9';x.beginPath();x.arc(64+sin(j*pi/3)*33,64+cos(j*pi/3)*33,21,0,tau);x.fill()}x.beginPath();x.arc(64,64,25,0,tau);x.fillStyle='#ffb500';x.fill()}
 if(i===4){x.translate(64,64);x.rotate(-.2);x.fillStyle='#fffbed';x.fillRect(-55,-43,110,86);x.fillStyle='#16152e';for(let a=0;a<4;a++)for(let b=0;b<3;b++)if((a+b)%2===0)x.fillRect(a*24-48,b*24-36,24,24)}
 if(i===5){x.translate(6,0);x.transform(1,0,-.1,1,6,0);x.fillStyle='#fff8d9';x.fillRect(9,23,45,82);x.clearRect(24,38,15,52);x.fillRect(61,23,47,15);poly([[90,37],[108,37],[84,105],[65,105]],'#fff8d9','#fff8d9',1)}
 if(i>=6){
  x.beginPath();
  for(const stroke of logos[i-6]||[]){
    const [color,size,...p]=stroke;
    x.beginPath();x.strokeStyle=color;x.lineWidth=size;
    x.moveTo(p[0]||0,p[1]||0);
    for(let j=2;j<p.length;j+=2)x.lineTo(p[j],p[j+1]);
    if(p.length<4)x.lineTo(p[0]+.1,p[1]);
    x.stroke()
  }
 }
 return {c,data:x.getImageData(0,0,128,128).data};
}
const sheet=stickerNames.map((_,i)=>stamp(i));
function addLogo(){sheet.push(stamp(sheet.length))}
logos.forEach(addLogo);
function mat(hex,gloss=.25,emit=0){
 const n=parseInt(hex.slice(1),16);return [n>>16,(n>>8)&255,n&255,gloss,emit];
}
const dark=mat('#22243c',.22),seal=mat('#15162b',.13),iron=mat('#565479',.58),steel=mat('#b2b6c8',.56),milk=mat('#fff3d4',.32),gold=mat('#ffb32b',.44),copper=mat('#ae512b',.38),glass=mat('#091326',.085),glow=mat('#69ffe8',0,1),pink=mat('#ff719c',0,1),bulb=mat('#ffdd5d',.07,1),ivory=mat('#fff9cd',0,1);
let paint,trim,vers=[],tris=[],group=0;
const unit=a=>{const n=Math.hypot(...a)||1;return a.map(v=>v/n)},sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function vtx(x,y,z,nx,ny,nz,m,ao=1){
 vers.push([x,y,z,nx,ny,nz,m[0],m[1],m[2],m[3],m[4],ao,m===paint?1:0,group]);return vers.length-1;
}
function tri(a,b,c){tris.push(a,b,c,group+(vers[a][12]?32:0))}
function quad(a,b,c,d){tri(a,b,c);tri(a,c,d)}
function box(x,y,z,w,h,d,r,m,steps=3,ao=1){
 const center=[x,y,z],ext=[w/2,h/2,d/2],rad=Array.isArray(r)?r:[r,r,r];
 for(let j=0;j<3;j++)rad[j]=min(rad[j],ext[j]-.001);
 const ax=ext.map((n,k)=>{
  const pts=[];
  for(let i=steps;i>0;i--)pts.push(-(n-rad[k])-rad[k]*i/steps);
  pts.push(-(n-rad[k]),(n-rad[k]));
  for(let i=1;i<=steps;i++)pts.push((n-rad[k])+rad[k]*i/steps);
  return pts
 });
 for(let j=0;j<3;j++)for(let sign of [-1,1]){
  const u=(j+1)%3,v=(j+2)%3,beg=vers.length,L=ax[u].length;
  for(let a=0;a<ax[v].length;a++)for(let b=0;b<L;b++){
   const p=[];p[j]=ext[j]*sign;p[u]=ax[u][b];p[v]=ax[v][a];
   const f=p.map((s,k)=>cut(s,-ext[k]+rad[k],ext[k]-rad[k]));
   const n=unit(p.map((s,k)=>(s-f[k])/rad[k])),nn=unit(n.map((s,k)=>s/rad[k]));
   const xyz=f.map((s,k)=>center[k]+s+rad[k]*n[k]);
   const id=vtx(...xyz,...nn,m,ao);
   if(a&&b)quad(id-L-1,id-L,id,id-1);
  }
 }
}
function rod(a,b,r,m,seg=14,r2=r,ao=1){
 const w=unit(sub(b,a)),u=unit(cross(w,abs(w[0])<.8?[1,0,0]:[0,1,0])),v=cross(w,u),gap=Math.hypot(...sub(b,a)),slope=(r-r2)/(gap||1);
 const ac=vtx(...a,...w.map(t=>-t),m,ao),bc=vtx(...b,...w,m,ao);
 for(let j=0;j<=seg;j++){
  const angle=tau*j/seg,n=u.map((t,k)=>t*cos(angle)+v[k]*sin(angle)),pa=a.map((t,k)=>t+n[k]*r),pb=b.map((t,k)=>t+n[k]*r2),ns=unit(n.map((e,k)=>e+w[k]*slope));
  const s=vtx(...pa,...ns,m,ao);vtx(...pb,...ns,m,ao);vtx(...pa,...w.map(t=>-t),m,ao);vtx(...pb,...w,m,ao);
  if(j){quad(s-4,s-3,s+1,s);tri(ac,s-2,s+2);tri(bc,s-1,s+3)}
 }
}
function orb(x,y,z,r,m,seg=12,h=r,d=r){
 const base=vers.length;
 for(let j=0;j<=seg/2;j++)for(let k=0;k<=seg;k++){
  const a=tau*k/seg,b=(j*2/seg-.5)*pi,ex=cos(a)*cos(b),ey=sin(b),ez=sin(a)*cos(b);
  const i=vtx(x+r*ex,y+h*ey,z+d*ez,...unit([ex/r,ey/h,ez/d]),m);
  if(j&&k)quad(i-2-seg,i-1-seg,i,i-1)
 }
}
function plate(pts,z,d,m,slope=0){
 const normal=unit([-slope,0,1]),p=pts.map(([x,y])=>[x,y,z+x*slope]);
 for(const sign of [-1,1]){
  const b=p.map(v=>vtx(v[0],v[1],v[2]+sign*d/2,...normal.map(t=>sign*t),m));
  for(let j=2;j<b.length;j++)tri(b[0],b[j-1],b[j]);
 }
 const flip=((pts.reduce((s,a,j)=>s+a[0]*pts[(j+1)%pts.length][1]-pts[(j+1)%pts.length][0]*a[1],0))>0)?1:-1;
 for(let j=0;j<p.length;j++){
  const a=p[j],b=p[(j+1)%p.length],n=unit([(b[1]-a[1])*flip,(a[0]-b[0])*flip,0]);
  const V=(u,f)=>vtx(u[0],u[1],u[2]+d*f,...n,m,.84);
  quad(V(a,-.5),V(a,.5),V(b,.5),V(b,-.5));
 }
}
function ring(a,b,t0,t1,r,m,N=12,r2=r){
 const A=t=>a.map((v,k)=>v+(b[k]-v)*t);
 rod(A(t0),A(t1),r,m,N,r2)
}
function screw(x,y,z,r=2,m=gold){
 rod([x,y,z],[x,y,z+1.8],r,m,8);
 if(r>1.9)box(x,y,z+2,r*1.16,.85,.7,.3,dark,1);
}
function wing(s){
 const P=(points,z,d,m,f=.26)=>plate(points.map(([x,y])=>[s*x,Y+y]),z,d,m,-s*f);
 const W=(n,a,b,m)=>rod([s*a[0],Y+a[1],a[2]],[s*b[0],Y+b[1],b[2]],n,m,12);
 if(!cfg.wings)return;
 group=6;
 W(7,[20,47,-33],[66,76,-48],iron);
 W(5,[24,55,-30],[76,67,-50],gold);
 if(cfg.wings===1){
  for(let j=2;j>=0;j--){
   const top=126-29*j,end=139-j*8,a=74-j*2,b=62-j*9;
   P([[a,b],[end,top],[end-5,top-19],[a+13,b-19],[a-4,b-15]],-31+j*4,7,seal);
   P([[a,b],[end-2,top-2],[end-7,top-18],[a+13,b-16],[a-2,b-13]],-28+j*4,6,j===0?milk:paint);
   P([[a+4,b],[end-3,top-3],[end-7,top-11],[a+10,b-4]],-24+j*4,2,j===0?gold:milk);
   P([[a+9,b-9],[end-11,top-16],[a+12,b-12]],-22+j*4,1,j===0?trim:iron);
  }
  P([[43,48],[72,86],[85,76],[91,52],[67,32],[48,33]],-28,13,paint);
  W(12,[72,61,-56],[72,61,-34],gold);W(8,[72,61,-34],[72,61,-32],iron);W(5,[72,61,-32],[72,61,-31],glow);
 }else if(cfg.wings===2){
  const a=[60*s,Y+32,-45],b=[90*s,Y+103,-52];
  ring(a,b,0,.91,17,dark,16);ring(a,b,.18,.86,19,paint);ring(a,b,.82,.99,19,milk,18,9);
  ring(a,b,.92,1.06,10,trim,12,3);ring(a,b,.26,.35,19.5,gold);ring(a,b,0,.15,22,iron,16,20);
  ring(a,b,-.07,.05,18,gold,16);ring(a,b,-.26,-.04,9,glow,10,14);
  P([[89,78],[114,107],[110,60],[91,47]],-31,7,trim);
  P([[99,76],[108,90],[105,73],[98,65]],-27,4,milk);
 }else{
  for(const j of [-1,1]){
   let h=j===1?57:28;
   const pt=[[43,58],[94,59+j*h],[140,70+j*h],[143,52+j*h],[113,55+j*h*.5],[73,57]];
   const poly=pt.map(v=>[v[0],v[1]-3*j]);
   P(poly,-37,6,iron,.19);P(pt,-32,5,paint,.19);
   const line=pt.map(v=>[v[0]*.88+11,v[1]*.88+7]);
   P(line,-28,3,mat('#8af1e6',.26,.32),.19);
   for(let k of [1,2,4]){const [x,y]=line[k];W(1.3,[62,59,-34],[x,y,-25-x*.19],milk)}
  }
  W(12,[62,59,-47],[62,59,-31],trim);W(8,[62,59,-31],[62,59,-28],gold);
 }
}
// Geometric, nonfunctional toy accessories. Weapons have no aiming or firing system.
function claw(s){
 const origin=[s*75,Y+8,17];
 rod(origin,[s*79,Y-6,28],14,paint);
 for(const d of [-1,1]){
  const P=(x,y)=>[s*(80+x*d),Y+y,29];
  rod(P(4,0),P(18,-13),6,trim,8,5);
  rod(P(18,-13),P(7,-28),5,steel,8,2);
  orb(...P(18,-13),5,gold)
 }
 rod([s*80,Y-4,23],[s*80,Y-4,36],9,iron,12);screw(s*80,Y-4,36,5,gold)
}
function rifle(s,kind,built){
 const center=[s*80,Y+3,built?23:51];
 const dir=unit([s*.71,-.49,.47]);
 const v=unit(cross(dir,[0,0,1])).map(k=>k*-s);
 const loc=(p,h=0)=>center.map((a,i)=>a+dir[i]*p+v[i]*h);
 const shaft=(a,b,r,m,h=0,to=r)=>rod(loc(a,h),loc(b,h),r,m,10,to);
 function slab(pts,m,depth=5){
  const face=pts.map(([a,b])=>loc(a,b));
  const n=unit(cross(dir,v));
  const mark=(j,f,normal)=>vtx(...face[j].map((x,k)=>x+f*n[k]*depth),...normal,m);
  for(let sign of [-1,1]){
   const N=n.map(t=>t*sign);const b=face.map((_,i)=>mark(i,sign,N));
   for(let i=2;i<b.length;i++)tri(b[0],b[i-1],b[i]);
  }
  for(let i=0;i<face.length;i++){
   const j=(i+1)%face.length,N=unit(cross(sub(face[j],face[i]),n));
   quad(mark(i,-1,N),mark(j,-1,N),mark(j,1,N),mark(i,1,N))
  }
 }
 const wood=mat('#bd572f',.22);
 if(!built)rod([s*79,Y,31],loc(0,8),6,dark,8);
 else {shaft(-14,14,15,paint);shaft(-4,3,16,gold)}
 if(kind<5){
  shaft(-21,13,11,paint);shaft(-17,-10,12,trim);
  if(kind===3){
   for(const h of [-8,0,8]){shaft(11,51,4.4,iron,h);shaft(47,53,5,steel,h);shaft(53,54,3,seal,h)}
   shaft(28,35,15,gold)
  }else{
   shaft(10,38,10,dark);for(let a=15;a<=27;a+=6)shaft(a,a+3,11,kind===2?glow:pink);
   shaft(35,43,13,trim);shaft(43,45,10,iron);shaft(45,46,7,kind===2?glow:pink)
  }
 }else if(kind===5){
  slab([[-42,1],[-15,4],[-14,-2],[-41,-13]],wood);
  slab([[-16,-6],[21,-6],[21,7],[-17,7]],dark,6);
  slab([[2,-4],[12,-4],[17,-15],[24,-23],[16,-28],[6,-18]],iron,4.5);
  shaft(15,38,7,wood);shaft(34,59,3.4,iron);shaft(55,62,4,dark);
  shaft(13,45,2.4,steel,6);shaft(50,53,3,seal,5);shaft(61,63,2.6,trim)
 }else if(kind===6){
  slab([[-20,-2],[15,-2],[21,9],[-17,9]],trim,6);
  shaft(-13,25,4,steel,9);shaft(20,26,5,iron,9);shaft(25,27,3,bulb,9)
 }else if(kind===7){
  slab([[-32,-10],[-5,-6],[19,-3],[11,7],[-33,1]],wood,5);
  for(const h of [0,9]){shaft(-4,50,5,iron,h);shaft(45,52,5.7,steel,h);shaft(52,53,3,seal,h)}
  shaft(10,32,7,wood,-3)
 }else{
  shaft(-28,36,9,paint);shaft(28,55,4,iron);shaft(51,60,6,trim);
  shaft(-8,18,5,iron,13);shaft(15,23,7,gold,13);shaft(22,24,5,glow,13);
  shaft(21,26,9.5,glow);
 }
}
function moveBase(s){
 const h=Y-5;
 rod([s*18,Y+7,0],[s*27,h*.6,0],11,iron);
 if(cfg.drive===1){
  const r=Math.min(30,Y*.48);
  rod([s*28,Y-3,0],[s*30,r,0],9,steel);
  rod([s*20,r,0],[s*42,r,0],r,dark,22);
  rod([s*41,r,0],[s*45,r,0],r*.73,paint,22);
  rod([s*44,r,0],[s*47,r,0],r*.36,gold,14);
  for(let j=0;j<14;j++)rod([s*19,r+cos(j*tau/14)*r,sin(j*tau/14)*r],[s*43,r+cos(j*tau/14)*r,sin(j*tau/14)*r],2.3,iron,6);
  box(s*32,r*1.78,6,32,10,52,5,paint)
 }else if(cfg.drive===2){
  const k=Math.min(44,h*.84);
  box(s*33,k*.5,0,35,k,92,[5,k*.46,k*.46],seal);
  box(s*34,k+3,0,40,10,82,4,paint);
  for(let z=-26;z<=26;z+=26){
   rod([s*48,k*.5,z],[s*52,k*.5,z],k*.35,iron,14);
   rod([s*52,k*.5,z],[s*54,k*.5,z],k*.19,gold,10)
  }
  for(let j=1;j<=4;j++)box(s*33,j*k/5,44-Math.abs(j-2.5)*2,36,3.7,8,1.7,iron);
  box(s*33,k+4,40,21,4,5,2,bulb)
 }else if(cfg.drive===3){
  for(let j=-1;j<2;j++){
   const a=[s*18,h*.8,8*j],b=[s*(79-Math.abs(j)*23),h*.55,38*j],d=[s*(96-Math.abs(j)*36+j*17),4,j*60];
   rod(a,b,9,paint,10,7);orb(...b,10,trim);rod(b,d,6,steel,8,4);ring(b,d,.14,.74,8,iron,10,5);
   orb(...d,8,dark,10,5);ring(a,b,.52,.64,9.7,gold)
  }
 }else{
  const x=24*s;
  rod([x,h-5,0],[x,21,0],19,paint,16,23);
  rod([x,29,0],[x,20,0],24,iron,16);
  rod([x,21,0],[x,16,0],21,gold,16);
  rod([x,16,0],[x,2,0],16,glow,16,3);
  for(let j=0;j<3;j++)box(x,h-8-j*5,18,16,2,5,1,glow,1)
 }
}
function companion(){
 group=9;
 const x=cfg.buddy===1?-114:114,y=Y+135,z=30;
 box(x,y,z,34,29,25,9,cfg.buddy===1?gold:trim);
 box(x,y,z+10,27,17,10,5,glass,2);
 for(const s of [-1,1]){
  box(x+s*6,y,z+15,3,7,2,1,glow,1);
  if(cfg.buddy===1)plate([[x+s*13,y+3],[x+s*27,y+15],[x+s*23,y-1],[x+s*14,y-7]],z,5,milk);
  else plate([[x+s*3,y+11],[x+s*15,y+21],[x+s*14,y+6]],z,8,trim)
 }
 rod([x,y-14,z],[x,y-18,z],8,iron);rod([x,y-18,z],[x,y-27,z],6,glow,8,1)
}
function barrel(s,kind){
 const A=[76*s,Y+10,17],B=[s*(kind===3?101:105),Y-(kind===3?21:27),kind===1?59:56];
 const line=(t0,t1,r,m,r2=r,n=16)=>ring(A,B,t0,t1,r,m,n,r2);
 line(-.27,.16,14,iron);line(-.13,.12,18,gold);line(.08,.46,20,paint);line(.13,.21,20.8,trim);
 if(kind===2){
  line(.41,.49,21,iron);line(.5,1.02,5,gold);
  const e=unit(sub(B,A)),u=unit(cross(e,[0,1,0])),v=cross(e,u);
  for(let j=0;j<6;j++){
   const a=tau*j/6,off=u.map((k,i)=>11*(k*cos(a)+v[i]*sin(a)));
   const U=A.map((k,i)=>k+off[i]),V=B.map((k,i)=>k+off[i]);
   ring(U,V,.42,1,5,steel,10);ring(U,V,.94,1.04,5.4,dark,10);ring(U,V,1.035,1.05,3,seal,10);
  }
  line(.71,.78,18,iron);line(.83,.89,18.3,gold)
 }else{
  line(.42,.52,20,milk,16);line(.5,.95,13,dark);
  for(let j=0;j<3;j++)line(.54+j*.09,.582+j*.09,14,kind===1?glow:bulb);
  line(.77,.97,17,kind===1?trim:gold,18);line(.96,1.01,18,iron,15);
  line(1,1.02,12,seal);line(1.015,1.04,8.5,kind===1?glow:pink);
 }
}

function limbs(s){
 group=s===1?4:8;
 if(cfg.drive>0)moveBase(s);
 else{
 const f=30*s;
 box(f,6,7,51,12,69,5,dark,2);
 box(f,10,8,50,7,68,3.3,iron,2);
 box(f,17,8,48,20,65,8,paint);
 box(f,12,-19,47,12,15,4,trim,2);
 box(f,24,0,39,15,39,6,paint,2);
 box(f,27,1,40,6,41,2.5,gold,2);
 box(f,31,1,33,6,32,2,dark,2);
 for(let a of [-1,1])box(f+a*19,16,27,4,9,24,2,milk,2);
 const p=[f,27,0],t=[s*21,Y+5,-1];
 ring(p,t,0,1,12,seal);
 ring(p,t,.05,.84,11,steel);
 for(let j=0;j<4;j++)ring(p,t,.08+j*.21,.15+j*.21,12.8,iron);
 ring(p,t,.21,.58,14,paint);ring(p,t,.25,.33,14.5,milk);
 if(Y>56){
  orb(s*26,(Y+29)/2,9,12,iron);
  box(s*26,(Y+29)/2,14,22,17,12,5,paint,2);
  box(s*26,(Y+29)/2,20,11,3,2,1,gold,1)
 }

 }
 group=s===1?7:3;
 const a=[s*43,Y+46,0],b=[s*69,Y+20,0],c=[s*76,Y+4,18];
 rod(a,b,11,seal);for(let j=0;j<5;j++)ring(a,b,j*.18,j*.18+.115,12,j===2?gold:iron);
 orb(...b,13,iron);
 rod(b,c,11,seal);ring(b,c,.11,.74,14,milk);ring(b,c,.31,.72,15,paint);ring(b,c,.73,1,16,gold);
 box(s*54,Y+45,0,37,37,48,13,seal,3);
 box(s*55,Y+49,0,38,32,49,11,paint,3);
 box(s*55,Y+39,0,38,8,48,[10,3,10],milk,2);
 rod([s*72,Y+49,0],[s*75,Y+49,0],9.5,iron,12);
 rod([s*75,Y+49,0],[s*76,Y+49,0],6,gold,12);
 if(s===1)for(let j=-1;j<=1;j++)box(55+j*5,Y+51,24.5,2.6,8,1,1,dark,1);

 // Left and right are the robot's own, mirrored in the front view.
 const hand=s>0?'left':'right',kind=cfg[hand];
 if(kind===1){claw(s);return}
 if(kind>=2 && cfg[hand+'Fit']===0){
  if(kind<5)barrel(s,kind-1);
  else rifle(s,kind,true);
  return
 }
 box(77*s,Y+1,21,38,32,38,12,trim);
 for(let j=-1;j<=1;j++)box(s*(77+j*10),Y-6,34,10.4,19,14,4,trim,2);
 box(s*62,Y,31,15,21,17,6,trim);
 box(s*77,Y+9,37,24,6,5,2,milk,2);
 box(s*77,Y+9,40,11,4,2,1,gold,1);

 if(kind>=2)rifle(s,kind,false)
}
function body(){
 group=2;

 if(cfg.pack){
 box(0,Y+36,-34,70,63,29,9,dark);
 box(0,Y+38,-44,60,54,17,7,paint);
 box(0,Y+37,-52,42,35,7,4,iron);
 for(let j=-1;j<3;j++)box(0,Y+35+j*7,-57,28,3,4,1,j===2?glow:seal,1);
 for(let s of [-1,1])for(let j=0;j<2;j++)rod([21*s,Y+24+j*26,-56],[21*s,Y+24+j*26,-58],2.1,gold,8);

 }else{
  box(0,Y+37,-29,51,32,7,3,paint);
  for(let i=-1;i<2;i++)box(0,Y+37+i*7,-33,29,3,2,1,iron,1)
 }
 if(cfg.cape){
  plate([[-31,Y+64],[31,Y+64],[62,11],[0,3],[-62,11]],-65,4,trim);
  plate([[-25,Y+64],[25,Y+64],[50,18],[0,9],[-50,18]],-68,3,paint);
  plate([[0,Y+50],[15,Y+37],[0,Y+19],[-15,Y+37]],-70,3,gold);
 }
 box(0,Y+6,0,69,30,49,10,dark);
 box(0,Y+36,0,88,61,59,15,iron);
 box(0,Y+39,2,85,57,60,14,paint,4);
 for(let s of [-1,1]){
  box(s*33,Y+36,25,7,30,10,3,milk,2);
  screw(33*s,Y+24,29,2.5);
  screw(23*s,Y+50,32);
  box(41*s,Y+35,0,9,32,35,4,dark,2)
 }
 box(0,Y+6,1,80,14,57,[9,4,9],seal,2);
 box(0,Y+7,29,31,16,8,3.5,gold,2);
 box(0,Y+7,33,21,10,3,1.5,dark,2);
 box(0,Y+7,35,13,4,2,.8,glow,1);
 for(const x of [-29,29])box(x,Y+7,25,8,15,9,2,iron,1);
 box(0,Y+62,0,74,22,56,10,dark);
 if(!cfg.scarf){box(0,Y+68,0,73,14,59,7,iron);return}
 const cape=(pts,z,d,m)=>plate(pts.map(([x,y])=>[x,y+Y]),z,d,m,.45);
 cape([[-29,74],[-72,79],[-104,92],[-120,83],[-86,63],[-36,59]],-3,4,trim);
 cape([[-86,83],[-124,92],[-113,79],[-122,74],[-100,74]],-1,4,trim);
 cape([[-28,71],[-75,71],[-97,58],[-68,57],[-29,63]],-1,3,trim);
 box(0,Y+68,1,93,20,75,[17,9,17],trim,4);
 box(0,Y+64,4,79,13,73,[12,6,12],trim,3);
 box(-36,Y+65,29,23,21,19,7,trim);
 box(-36,Y+66,38,8,14,5,2,gold,2);
}
function helmet(){
 group=1;
 const H=Y+122;
 box(0,H,0,139,102,110,[43,42,42],paint,6);
 box(0,H,0,20,103.3,111.3,[.5,42,42],gold,5);
 for(const s of [-1,1]){
  box(s*14,H,0,3.5,103,111,[.4,42,42],milk,4);
  rod([s*62,H-6,0],[s*71,H-6,0],25,dark,24);
  rod([s*69,H-6,0],[s*72,H-6,0],23,steel,24);
  rod([s*72,H-6,0],[s*78,H-6,0],22,gold,24,20);
  rod([s*78,H-6,0],[s*79,H-6,0],16,copper,24);
  rod([s*79,H-6,0],[s*81,H-6,0],14,gold,24);
  rod([s*81,H-6,0],[s*82,H-6,0],6,iron,10);
  rod([s*82,H-6,0],[s*83,H-6,0],3.5,glow,12);
  for(let j=0;j<3;j++)box(32*s,H-18+j*7,-51,15,3,7,1.4,seal,2);
  rod([s*24,H+8,-54],[s*24,H+8,-56],3,iron,8);
 }
 box(0,H-9,27,129,76,65,[28,29,31],dark,5);
 box(0,H-12,32,126,72,60,[27,28,26],milk,5);
 box(0,H-7,35,122,62,59,[26,25,24],iron,5);
 box(0,H-7,37,119,58,59,[24,24,25],glass,6);
 for(let s of [-1,1]){
  screw(s*18,H-40,59,2.1,iron);
  const x=s*25,y=H-6,z=67;
  if(cfg.eyes===0){
   let old;
   for(let j=0;j<=10;j++){
    const a=pi*j/10,p=[x-10*cos(a),y-5+12*sin(a),z];
    if(old)rod(old,p,3.8,glow,8);orb(...p,3.8,glow,8);old=p
   }
  }else if(cfg.eyes===1){
   box(x,y,z,13,25,4,[6.4,6.4,1.8],glow,4)
  }else if(cfg.eyes===2){
   plate([[x-13*s,y-7],[x-13*s,y+1],[x+13*s,y+10],[x+12*s,y-3],[x+6*s,y-7]],z,2,bulb)
  }else{
   orb(x-5.5,y+3,z,7,pink);orb(x+5.5,y+3,z,7,pink);
   plate([[x-12,y+2],[x+12,y+2],[x+11,y-2],[x,y-13],[x-11,y-2]],z,2,pink)
  }
 }
 if(cfg.phones){
  for(const s of [-1,1]){
   rod([s*73,H-9,0],[s*84,H-9,0],29,seal,22);
   rod([s*84,H-9,0],[s*89,H-9,0],24,trim,20);
   rod([s*89,H-9,0],[s*90,H-9,0],14,gold,18);
   rod([s*90,H-9,0],[s*91,H-9,0],8,glow,16);
   rod([s*78,H+10,0],[s*66,H+42,0],6,trim);
   rod([s*66,H+42,0],[s*40,H+54,0],6,trim);
  }
  box(0,H+54,0,86,10,15,4,trim);
 }
 if(cfg.hat===4){
  rod([0,H+46,0],[0,H+60,0],36,gold,16,38);
  for(let j=0;j<9;j++){
   const x=sin(tau*j/9)*32,z=cos(tau*j/9)*32;
   rod([x,H+58,z],[x*1.17,H+77,z*1.17],10,gold,7,.5);
   orb(x*1.17,H+77,z*1.17,3.2,trim)
  }
  orb(0,H+59,37,7,pink)
 }
 if(cfg.hat===0){
  rod([6,H+49,0],[6,H+57,0],11,dark,18,8.5);
  rod([6,H+55,0],[6,H+59,0],8.5,gold,18,7.5);
  rod([6,H+57,0],[13,H+72,0],3.3,iron,12);rod([13,H+72,0],[26,H+80,0],3,iron,10);
  orb(13,H+72,0,3.3,iron,10);
  orb(26,H+80,0,11,gold,18);orb(26,H+80,4,8.4,bulb,16);
  orb(23,H+84,10,3.3,ivory,10);
 }else if(cfg.hat===1){
  for(let s of [-1,1]){
   plate([[22*s,H+43],[57*s,H+71],[63*s,H+69],[66*s,H+14]],-9,21,iron);
   plate([[23*s,H+44],[58*s,H+72],[64*s,H+70],[67*s,H+14]],0,14,paint);
   plate([[36*s,H+43],[58*s,H+61],[60*s,H+28]],7,3,trim);
   plate([[41*s,H+43],[56*s,H+54],[56*s,H+34]],9,2,milk)
  }
 }else if(cfg.hat===2){
  rod([0,H+45,0],[0,H+71,0],3,mat('#3c9273'),12);
  rod([0,H+50,0],[0,H+56,0],9,gold,14,7);
  for(let s of [-1,1]){
   const v=s>0?5:0;
   plate([[0,H+65],[10*s,H+78+v],[28*s,H+81+v],[42*s,H+78+v],[28*s,H+65],[10*s,H+62]],0,7,mat(s>0?'#79e76e':'#4bc878'));
   rod([0,H+64,4],[30*s,H+74+v,4],1.7,mat('#daf668'),8);
  }
 }
}
// Screen pose is kept separate from part-space decals. This lets a drawn
// sticker follow an arm through a pose or a helmet through a size change.
let frames=[],photoScale=0;
function positionParts(){
 function frame(id,x=0,y=0,angle=0,scale=1,ax=0,ay=0,az=0){
  const co=cos(angle),si=sin(angle),a=co*scale,b=si*scale;
  frames[id]=[a,b,x-ax*a+ay*b,y-ax*b-ay*a,scale,az,co,si];
 }
 frame(0);frame(2,0,lift);frame(6,0,lift,0,1,0,0,-separate*28);frame(9,0,lift*1.3+pose*7);
 const k=cfg.head/100;
 frame(1,0,Y+71+lift+separate*42,lean,k,0,Y+71);
 for(const s of [-1,1]){
  const hold=cfg[s===1?'left':'right']>1;
  const up=cfg.victory===0?(s<0?1:.18):cfg.victory===1?.93:cfg.victory===2?.47:.24;
  const raised=pose*up;
  const angle=s*(raised*(hold?1.38:1.95)+stride*.075);
  const pivotX=52*s,pivotY=Y+46;
  frame(s>0?7:3,pivotX+s*(cfg.shoulders+separate*33),pivotY+lift,angle,cfg.arms/100,pivotX,pivotY,stride*s*8);
  frame(s>0?4:8,s*separate*8,-separate*20+(cfg.drive===0||cfg.drive===3?max(0,stride*s)*12:lift),0,1,0,0,-s*stride*9)
 }
}
let mesh,idx,VX,VY,VZ,VR,VG,VB,NZ;
function assemble(){
 Y=cfg.legs;paint=mat(cfg.paint,cfg.finish===1?.94:.32,cfg.finish===3?.57:0);trim=mat(cfg.trim,.28);
 vers=[];tris=[];
 for(const s of [-1,1])wing(s);
 body();for(const s of [-1,1])limbs(s);helmet();if(cfg.buddy)companion();
 mesh=new Float32Array(vers.length*14);
 vers.forEach((v,i)=>mesh.set(v,i*14));
 idx=new Uint32Array(tris);
 [VX,VY,VZ,VR,VG,VB,NZ]=Array.from({length:7},()=>new Float32Array(vers.length));
 vers=[];tris=[]
}
let W=0,Ht=0,sc=1,bottom=0,dep,hit,skin,buf,rgba,C,S,U,T,fast=false;
function surface(moving){
 const bounds=scene.getBoundingClientRect();
 const factor=photoScale||min(moving?1.07:2.25,moving?370/bounds.height:740/bounds.height,moving?640/bounds.width:1150/bounds.width);
 const w=Math.round(bounds.width*factor),h=Math.round(bounds.height*factor);
 if(w<10||h<10)return false;
 if(W!==w||Ht!==h){
  W=w;Ht=h;scene.width=W;scene.height=Ht;buf=ctx.createImageData(W,Ht);
  dep=new Float32Array(W*Ht);hit=new Uint8Array(W*Ht);skin=new Uint8Array(W*Ht);rgba=buf.data;
 }
 const armed=cfg.right>=2||cfg.left>=2;
 const span=(52+cfg.shoulders)+(armed?115:68)*cfg.arms/100;
 const width=Math.max([243,317,278,322][cfg.wings],cfg.buddy?322:0,(finished?2*span:armed?277+cfg.shoulders*2:236+cfg.shoulders*2));
 const headExtra=51*(cfg.head/100-1),hh=260+(Y-65)*.67+headExtra*(cfg.hat===3?1.5:2)+(cfg.hat===3?-14:0);
 sc=min(W*.945/(width+separate*55),Ht*(finished?.775:.812)/(hh+separate*50));
 bottom=Ht*(finished?.872:.913)-separate*sc*18;
 fast=moving;
 return true
}

function light(){
 C=cos(yaw);S=sin(yaw);T=sin(pitch);U=cos(pitch);
 const mid=Y*.5+98,rootY=bottom-(1-U)*mid*sc,base=W/2;
 for(let i=0,p=0;i<VX.length;i++,p+=14){
  const a=frames[mesh[p+13]],xx=mesh[p],yy=mesh[p+1],zz=mesh[p+2];
  const x=xx*a[0]-yy*a[1]+a[2],y=xx*a[1]+yy*a[0]+a[3],z=zz*a[4]+a[5],f=z*C-x*S;
  VX[i]=base+(x*C+z*S)*sc;
  VY[i]=rootY-(y*U-f*T)*sc;
  VZ[i]=f*U+y*T;
  const h=mesh[p+3]*a[6]-mesh[p+4]*a[7],k=mesh[p+3]*a[7]+mesh[p+4]*a[6],l=mesh[p+5],v=l*C-h*S;
  const nx=h*C+l*S,ny=k*U-v*T,nz=NZ[i]=v*U+k*T;
  if(nz<-.5){VR[i]=VG[i]=VB[i]=0;continue}
  const emit=mesh[p+10],ao=mesh[p+11],sp=mesh[p+9];
  let key=max(0,-.48*nx+.73*ny+.485*nz),fill=max(0,.82*nx+.21*ny+.29*nz);
  const edge=1-cut(nz,0,1),rim=edge*edge*edge,up=max(0,ny),hot=max(0,.81*nx+.56*ny-.14*nz),shine=max(0,-.29*nx+.45*ny+.843*nz);
  let bright=(.56+key*.69+.14*ny+.07*fill)*ao;
  let spec=sp*(285*shine**26+68*shine**6+90*up**12)+rim*(20+90*up);
  if(mesh[p+12]){
    if(cfg.finish===1){bright=.4+.34*ny+.5*(.5+.5*sin(13*ny+2*nx));spec+=55+75*max(0,ny)+74*rim}
    if(cfg.finish===3)spec+=64*rim;
  }
  if(!finished){bright=Math.round(bright*6)/6;spec=Math.round(spec/11)*11}
  const warm=hot*hot*(35+rim*118)*(finished?1:.6),cool=fill*fill*(20+rim*42);
  const am=1-emit,lo=max(0,1-bright),extra=emit+bright*am;
  VR[i]=mesh[p+6]*extra+(spec+warm+5*lo)*am;
  VG[i]=mesh[p+7]*extra+(spec*.91+warm*.56+cool*.46+3*lo)*am;
  VB[i]=mesh[p+8]*extra+(spec*.78+warm*.25+cool+23*lo+rim*23)*am
 }
}
function raster(){
 dep.fill(-1e5);hit.fill(0);skin.fill(0);rgba.fill(0);
 for(let it=0;it<idx.length;it+=4){
  const a=idx[it],b=idx[it+1],c=idx[it+2],g=idx[it+3]&31,painted=idx[it+3]>>5;
  if(NZ[a]<=0&&NZ[b]<=0&&NZ[c]<=0)continue;
  const x1=VX[a],y1=VY[a],x2=VX[b],y2=VY[b],x3=VX[c],y3=VY[c];
  const lx=max(0,Math.ceil(min(x1,x2,x3))),rx=min(W-1,Math.floor(max(x1,x2,x3))),ly=max(0,Math.ceil(min(y1,y2,y3))),ry=min(Ht-1,Math.floor(max(y1,y2,y3)));
  if(lx>rx||ly>ry)continue;
  const u=x2-x1,v=y2-y1,p=x3-x1,q=y3-y1,D=u*q-p*v;
  if(abs(D)<.0001)continue;
  const xl=q/D,xm=-v/D,yl=-p/D,ym=u/D;
  const zz=VZ[a],za=VZ[b]-zz,zb=VZ[c]-zz;
  for(let y=ly;y<=ry;y++){
   let l=xl*(lx-x1)+yl*(y-y1),m=xm*(lx-x1)+ym*(y-y1);
   let j=y*W+lx;
   for(let x=lx;x<=rx;x++,j++,l+=xl,m+=xm){
    const n=1-l-m;
    if(l<-.0001||m<-.0001||n<-.0001)continue;
    const z=zz+l*za+m*zb;
    if(z<=dep[j])continue;
    dep[j]=z;hit[j]=g;skin[j]=painted;const pp=j*4;
    rgba[pp]=n*VR[a]+l*VR[b]+m*VR[c];
    rgba[pp+1]=n*VG[a]+l*VG[b]+m*VG[c];
    rgba[pp+2]=n*VB[a]+l*VB[b]+m*VB[c];rgba[pp+3]=255;
   }
  }
 }
}
// Use the inverse camera coordinates to keep the motifs steady on each panel.
function surfaceFinish(){
 const type=cfg.finish;
 if(!type||type===1)return;
 const cy=bottom-(1-U)*(Y*.5+98)*sc;
 for(let k=0;k<dep.length;k++){
  if(!skin[k])continue;
  const j=k*4,xp=(k%W-W/2)/sc,yp=(cy-Math.floor(k/W))/sc,d=dep[k],fz=d*U-yp*T;
  const a=frames[hit[k]],tx=C*xp-S*fz-a[2],ty=yp*U+d*T-a[3];
  const x=(tx*a[6]+ty*a[7])/a[4],y=(ty*a[6]-tx*a[7])/a[4],z=(S*xp+C*fz-a[5])/a[4];
  const noise=sin(x*.24+y*.21+sin(y*.32))+cos(y*.31+z*.17)+sin((x+z)*.45)*.4;
  if(type===2){
   const grain=sin(Math.floor(x*1.5)*42+Math.floor(y*1.5)*57+Math.floor(z*1.5)*15);
   if(noise+grain*.96>.52){let f=grain*29+noise*20;rgba[j]=134+f;rgba[j+1]=57+f*.6;rgba[j+2]=32+f*.33}
  }else if(type===3){
   if(noise>.91||noise< -1.62){rgba[j]+=46;rgba[j+1]+=86;rgba[j+2]+=94}
  }else if(type===4){
   const mask=noise>1.1?.42:noise>0?.68:noise< -1.38?1.12:1;
   for(let n=0;n<3;n++)rgba[j+n]=rgba[j+n]*mask+(mask>1?44:0);
  }else if(type===5){
   rgba[j+1]+=30;rgba[j+2]+=42;rgba[j+3]=140+min(100,abs(noise)*30)
  }
 }
}
function decals(){
 const cen=W*.5,origin=bottom-(1-U)*(Y*.5+98)*sc;
 for(const t of stickers){
  const a=frames[t.g];if(!a||!sheet[t.i])continue;
  const wx=t.x,wy=t.y+Y*t.k,X=wx*a[0]-wy*a[1]+a[2],A=wx*a[1]+wy*a[0]+a[3],Z=t.z*a[4]+a[5],R=t.d/2;
  const angle=(t.rot||0)*pi/180,cc=cos(angle)*a[6]-sin(angle)*a[7],ss=sin(angle)*a[6]+cos(angle)*a[7];
  const x=cen+(X*C+Z*S)*sc,y=origin-(A*U-(Z*C-X*S)*T)*sc,r=(R*1.5+13)*sc;
  const l=max(0,Math.floor(x-r)),high=min(W-1,Math.ceil(x+r)),top=max(0,Math.floor(y-r)),bt=min(Ht-1,Math.ceil(y+r)),tex=sheet[t.i].data;
  for(let j=top;j<=bt;j++){
   const cy=(origin-j)/sc;
   for(let i=l;i<=high;i++){
    const k=j*W+i;if(hit[k]!==t.g)continue;
    const cx=(i-cen)/sc,cz=dep[k],dy=cy*U+cz*T-A,f=cz*U-cy*T,dx=C*cx-S*f-X,x0=dx*cc+dy*ss,y0=dy*cc-dx*ss,z0=S*cx+C*f-Z;
    if(abs(x0)>=R||abs(y0)>=R||abs(z0)>min(12,R))continue;
    let n=((64-64*y0/R)|0)*512+4*((64+64*x0/R)|0),alpha=tex[n+3]/255;
    if(!alpha)continue;
    const pp=k*4,light=.995+.08*max(0,-S)-.23*S*S-.018*abs(z0);
    for(let u=0;u<3;u++)rgba[pp+u]=rgba[pp+u]*(1-alpha)+tex[n+u]*alpha*light;
   }
  }
 }
}
function shade(){
 const d=finished?1:max(1,Math.round(sc*1.15)),sy=d*W;
 const strength=finished?.54:.33;
 for(let k=sy+d;k<dep.length-sy-d;k++){
  const p=4*k;
  if(!hit[k]){
   if(!fast&&(hit[k+d]||hit[k-d]||hit[k+sy]||hit[k-sy])){
    rgba[p]=17;rgba[p+1]=14;rgba[p+2]=38;rgba[p+3]=finished?110:255
   }
   continue
  }
  const z=dep[k],edge=max(dep[k-d],dep[k+d],dep[k-sy],dep[k+sy])-z;
  if(edge>5){
   rgba[p]*=strength;rgba[p+1]*=strength;rgba[p+2]=rgba[p+2]*strength+10;
  }
 }
}
function draw(fastDraw=false){
 if(!surface(fastDraw))return;
 positionParts();light();raster();surfaceFinish();decals();shade();ctx.putImageData(buf,0,0);
}
function environment(){
 const {width:w,height:h}=scene.getBoundingClientRect();
 if(w<1||h<1)return;
 sky.width=Math.round(w*2);sky.height=Math.round(h*2);
 const c=back;c.setTransform(2,0,0,2,0,0);const X=w/2;
 let seed=1907;
 const rng=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296};
 const rect=(x,y,a,b,color)=>{c.fillStyle=color;c.fillRect(x,y,a,b)};
 function oval(x,y,rx,ry,fill,stroke,line=1){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,tau);if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=line;c.stroke()}
 }
 function line(x,y,x1,y1,col,size=1){
  c.beginPath();c.moveTo(x,y);c.lineTo(x1,y1);c.lineWidth=size;c.strokeStyle=col;c.stroke()
 }
 function grad(a,b,...colors){
  const g=c.createLinearGradient(0,a,0,b);colors.forEach((f,i)=>g.addColorStop(i/(colors.length-1),f));return g
 }
 function halo(x,y,r,tint,to){
  const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,tint);g.addColorStop(1,to);rect(x-r,y-r,2*r,2*r,g)
 }
 const floor=h*(finished?.872:.913);
 if(!finished||preview){
  rect(0,0,w,h,grad(0,h,'#121731','#223869','#17234c'));
  halo(X,h*.49,h*.64,'#4566a9b0','#19225300');
  const sz=24;for(let x=X%sz;x<w;x+=sz)rect(x,0,.6,h,'#8ed0ff28');
  for(let y=h*.48%sz;y<h;y+=sz)rect(0,y,w,.6,'#8ed0ff28');
  for(let i=-6;i<=6;i++)for(let j=-2;j<=2;j++){
   const x=X+i*sz*3,y=h*.48+j*sz*3;
   rect(x-2.5,y-.5,5,1,'#76ddff70');rect(x-.5,y-2.5,1,5,'#76ddff70')
  }
  const rr=min(w*.39,h*.392);
  oval(X,h*.477,rr,rr,null,'#a9d9ff32');
  c.setLineDash([2.1,5]);oval(X,h*.477,rr+6,rr+6,null,'#c6edff55',2);c.setLineDash([]);
  for(let s of [-1,1]){
   const x=s===1?w-15:15;
   for(let k=-9;k<=9;k++){
    const y=h*.48+k*9;
    line(x,y,x-(k%3?4:9)*s,y,'#a8e3ff60',k%3?.8:1.6)
   }
  }
  rect(0,h*.78,w,h*.22,grad(h*.78,h,'#0e183900','#0a0c29c2'));
  oval(X,floor,min(w*.305,h*.33),h*.048,'#0a10327d','#9fdcff55');
  oval(X,floor,min(w*.25,h*.27),h*.035,'#060d2e90');
 }else{
  rect(0,0,w,h,grad(0,h*.84,'#1d174c','#463d94','#b567bb','#ff8c85','#ffe7a3'));
  halo(w*.76,h*.56,h*.49,'#ffbe9180','#ffa56900');
  const sunX=w*.78,sunY=h*.56;
  halo(sunX,sunY,h*.24,'#ffe48aad','#ffe3b100');
  oval(sunX,sunY,h*.085,h*.085,'#fff2b8');
  for(let j=0;j<50;j++){
   const x=Math.floor(rng()*w),y=Math.floor(h*(.43+rng()*.26));
   rect(x,y,Math.floor(rng()*50)+7,2+Math.floor(rng()*2),'#ffd4ae45')
  }
  for(let layer=0;layer<3;layer++){
   const col=['#a65e9c','#563f88','#242252'][layer],shade=['#f6978d','#9261ab','#473677'][layer];
   let x=-4;
   while(x<w){
    const a=10+Math.floor(rng()*32),y=Math.floor(h*(.54+.087*layer+rng()*.199));
    rect(x,y,a,h,col);rect(x,y,3,h,shade);rect(x,y,a,2,shade);
    if(rng()>.26){
     rect(x+3,y-6,a/2,8,col);rect(x+6,y-19,2,14,col);rect(x+6,y-19,2,2,'#ffc680')
    }
    for(let v=y+4;v<h*.85;v+=7)for(let u=x+5;u<x+a-3;u+=6){
     if(rng()>.6)rect(u,v,3,3,rng()>.35?'#ffc66bbf':'#84dafe90')
    }
    x+=a+Math.round(rng()*3)
   }
  }
  for(let s of [-1,1]){
   const x=s===1?w-20:18,y=h*(s===1?.45:.52);
   const col='#211c4c';
   rect(x-3,y,6,h*.38,col);rect(x-12,y+6,25,4,col);rect(x-8,y,16,3,col);
   for(let i=0;i<2;i++){
    c.beginPath();c.moveTo(x,y+5+i*9);c.quadraticCurveTo(x-40*s,y+42+i*8,x-s*111,y-12+i*14);c.strokeStyle=col;c.lineWidth=1.4;c.stroke()
   }
  }
  rect(0,h*.819,w,h*.2,grad(h*.819,h,'#44367c','#251e47','#16172d'));
  rect(0,h*.817,w,2,'#ef91a8');
  for(let i=-12;i<13;i++)line(X+i*35,h,X+i*19,h*.82,'#ac85e347',1.2);
  const rx=min(w*.39,h*.39),ry=h*.091;
  rect(X-rx,floor,rx*2,13,'#181529');
  oval(X,floor+12,rx,ry,'#17182d','#171334',3);
  oval(X,floor+7,rx,ry,'#2f3763','#6581bc',2);
  oval(X,floor+3,rx,ry,'#1b1530','#ffe699',3);
  oval(X,floor,rx,ry,'#62558a','#fff6e9',1.5);
  oval(X,floor,rx*.9,ry*.88,'#403869','#9d97ec',2);
  oval(X,floor,rx*.76,ry*.77,'#37315d','#c8bcff99',1.3);
  oval(X,floor,rx*.59,ry*.51,'#17132d99');
  for(let i=0;i<85;i++){
   const x=rng()*w,y=rng()*h*.76;
   if(i%7===0){
    halo(x,y,9,'#ffe78788','#ffea7a00');rect(x-3,y-.6,7,1.4,'#ffeb9f');rect(x-.3,y-3.7,1.4,8,'#fff3c3')
   }else{const b=1+rng()*2.2;rect(x,y,b,b,y<h*.40?'#ffe1b9c9':'#ffdc5fd9')}
  }
 }
}
function point(clientX,clientY){
 const r=scene.getBoundingClientRect(),px=Math.round((clientX-r.left)*W/r.width),py=Math.round((clientY-r.top)*Ht/r.height);
 const index=py*W+px,g=hit[index],a=frames[g];
 if(!a||!g)return null;
 const u=(px-W/2)/sc-a[2],v=(bottom-py)/sc-a[3],z=(dep[index]-a[5])/a[4];
 const x=(u*a[6]+v*a[7])/a[4],y=(v*a[6]-u*a[7])/a[4];
 const k=g===4||g===8?cut((y-30)/(Y-30),0,1):1;
 return {x:Math.round(x),y:Math.round(y-Y*k),z:Math.round(z),g,k}
}
function render(params={}){
 const bg=finished!==!!params.final||preview!==!!params.preview;
 preview=!!params.preview;separate=params.separate||0;
 finished=!!params.final;yaw=params.yaw||0;pitch=params.pitch||0;pose=params.pose||0;
 lift=params.lift||0;lean=params.lean||0;stride=params.stride||0;
 photoScale=params.scale||0;
 if(bg||params.sky||sky.width===300)environment();
 draw(!!params.fast)
}
return {assemble,point,render,addLogo,sheet};
};
