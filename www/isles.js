/* Original pixel scenery and sprites. Everything uses an integer grid and nearest-neighbour scaling. */
window.IslesArt=(()=>{
  'use strict';
  const round=Math.round;
  const nodes=[[73,186],[207,191],[246,109],[65,103],[156,72]];
  const earth=[
    ['#224d50','#32744f','#56a452','#88cc58','#c5ec72','#eaff9b'],
    ['#1e5261','#268476','#35ae89','#6fd691','#ffdf92','#fff0b3'],
    ['#442f4c','#71415b','#a95050','#d87646','#ffa24c','#ffe386'],
    ['#264a77','#497fba','#70b3d7','#abdef0','#dbfcff','#fffef6'],
    ['#302343','#513466','#794987','#a55aa6','#de93be','#ffd6dd']
  ];
  // All artwork for the map and arenas is drawn once per scene, then animated in a separate pass.
  function brush(canvas,seed=7723){
    const ctx=canvas.getContext('2d',{alpha:false}),W=canvas.width,H=canvas.height;
    ctx.imageSmoothingEnabled=false;
    const rand=n=>Math.floor(((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)*n);
    const pick=arr=>arr[rand(arr.length)], round=Math.round;
    const rect=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(round(x),round(y),round(w),round(h));};
    const dot=(x,y,c)=>rect(x,y,1,1,c);
    function oval(x,y,w,h,c){
      for(let j=-h;j<=h;j++){const v=round(w*Math.sqrt(1-j*j/(h*h)));rect(x-v,y+j,2*v+1,1,c);}
    }
    function line(x,y,a,b,c,t=1){
      const d=Math.max(1,Math.ceil(Math.max(Math.abs(a-x),Math.abs(b-y))));
      for(let i=0;i<=d;i++)rect(x+(a-x)*i/d,y+(b-y)*i/d,t,t,c);
    }
    function band(y,end,a,b,steps=14){
      const rgb=s=>s.match(/[a-f0-9]{2}/gi).map(n=>parseInt(n,16)), p=rgb(a), q=rgb(b);
      for(let k=0;k<steps;k++)rect(0,y+Math.floor(k*(end-y)/steps),W,Math.ceil((end-y)/steps)+1,
        'rgb('+p.map((n,i)=>round(n+(q[i]-n)*k/(steps-1))).join(',')+')');
    }
    function star(x,y,c='#fff6ae',r=2){
      rect(x-r,y,2*r+1,1,c);rect(x,y-r,1,2*r+1,c);dot(x,y,'#fff');
    }
    function glow(x,y,r,hex){
      const g=ctx.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,hex+'be');g.addColorStop(0.4,hex+'52');g.addColorStop(1,hex+'00');rect(x-r,y-r,2*r,2*r,g);
    }
    function cloud(x,y,s,c,light){
      rect(x-s,y,s*2,2,c);rect(x-s*.55,y-3,s,4,c);rect(x-s*.25,y-6,s*.34,6,c);
      rect(x-s*.22,y-7,s*.22,1,light);rect(x-s*.53,y-4,s*.24,1,light);rect(x+s*.44,y-1,s*.35,1,light);
      rect(x+s*.75,y+4,s*.49,1,c);rect(x-s*.82,y+3,s*.25,1,c);
    }
    function sky(horizon,sun,night=false){
      band(0,horizon,night?'#241942':'#41469d',night?'#cc6286':'#ffa18b',18);
      for(let i=0;i<57;i++)dot(rand(W),rand(horizon-12),pick(['#fff8c9','#b9b3fa','#eea695']));
      for(let i=0;i<8;i++)rect(rand(W),horizon-16+rand(15),rand(47),1,'#ffc39959');
      glow(sun,horizon-20,32,'#ffb568');
      oval(sun,horizon-20,12,12,'#ffe693');oval(sun,horizon-21,11,10,'#fff2bc');
      for(let i=0;i<9;i++)cloud(rand(W),horizon-9-rand(horizon-17),10+rand(30),'#f9919b93','#ffd7bd9e');
      for(let layer=0;layer<3;layer++){
        let t=0,peak=0;
        for(let x=-6;x<W;x++){
          if(t<=0){t=8+rand(13);peak=rand(16)-7;}
          const base=4+8*Math.sin(.046*x+layer)+7*Math.sin(x*.09+1)+Math.sin(x*.25)*3;
          const hh=round((base+peak*t/18)*(1-.22*layer)+11-layer*4);
          rect(x,horizon-hh,1,hh+2,['#925785','#654a86','#3c3a73'][layer]);t--;
        }
      }
    }
    function sea(horizon,sun){
      band(horizon,H,'#498ab1','#133c69',28);
      for(let i=0;i<W*2;i++){
        const x=rand(W), y=horizon+rand(H-horizon);
        rect(x,y,2+rand(8),1,pick(['#29609580','#1b3d664a','#60d2d837','#69e7df47']));
      }
      for(let i=0;i<80;i++)rect(sun-18+rand(32),horizon+rand(33),2+rand(8),1,pick(['#ffb98680','#ffcbb089','#fff6c597']));
      for(let i=0;i<13;i++){
        const x=rand(W), y=rand(H-horizon-15)+horizon+6;
        rect(x-4,y,10,1,'#74dcd9');oval(x,y-2,4,2,'#213657');rect(x-3,y-4,4,2,'#497086');rect(x-2,y-5,2,1,'#a1afb7');
      }
    }
    function pine(x,y,s,p){
      const pal=earth[p];
      rect(x-1,y-4,3,5,'#352c46');
      for(let i=0;i<3;i++){
        const h=round(s*.48), w=round(s*(.32-.05*i)), base=y-2-round(i*s*.225);
        for(let a=0;a<h;a++){
          const d=round(w*(1-a/h));
          rect(x-d,base-a,d*2+1,1,[pal[0],pal[1],pal[2]][i]);
          rect(x-d,base-a,d+1,1,[pal[1],pal[2],pal[3]][i]);
          if(a>h/3) dot(x-d,base-a,pal[4]);
        }
      }
    }
    function bush(x,y,s,p){
      const pal=earth[p];oval(x,y,s,round(s*.68),pal[0]);
      oval(x,y-2,s-1,round(s*.62),pal[1]);oval(x-1,y-3,s-1,round(s*.49),pal[2]);
      oval(x-2,y-4,s-2,round(s*.28),pal[3]);dot(x-2,y-5,pal[5]);
    }
    function land(x,y,rx,ry,p,depth=11){
      const pal=earth[p],shape=[];
      for(let j=-ry;j<=ry;j++){
        const tw=round(rx*Math.sqrt(1-(j/ry)**2));
        shape.push([x-tw-rand(4),x+tw+rand(5)]);
      }
      const layers=[[12,12,'#164163'],[10,10,'#19748a'],[7,7,'#23a1ac'],[5,5,'#45d5cc'],[3,3,'#b8f9db']];
      for(const [m,n,c] of layers){
        shape.forEach(([l,r],j)=>rect(l-m,y-ry+j+depth-n,r-l+m*2,2*n,c));
      }
      for(let j=depth;j>=0;j--)shape.forEach(([l,r],k)=>{
        const edge=j>depth*.75?'#17294c':j>depth*.47?'#363358':j>depth*.2?'#574259':'#996654';
        rect(l,y-ry+k+j,r-l,1,edge);
      });
      for(let i=-rx;i<rx;i++){
        const dy=y+Math.floor(ry*Math.sqrt(1-(i/rx)**2));
        rect(x+i,dy+1,1,depth-1,pick(['#342f514f','#ffc46a47','#130f3950']));
        if(rand(5)===1)rect(x+i,dy+1,2,rand(5)+2,pal[1]);
      }
      shape.forEach(([l,r],j)=>{rect(l,y-ry+j,r-l,1,pal[1]);rect(l+2,y-ry+j-2,r-l-4,1,pal[3]);});
      for(let j=0;j<rx*2.6;j++){
        const dz=rand(ry*2), [l,r]=shape[dz];
        if(r-l<10) continue;
        rect(l+3+rand(r-l-7),y-ry+dz-2,1+rand(5),1,pick([pal[2],pal[2],pal[4],pal[4],pal[5]]));
      }
    }
    function peak(x,y,w,h,p){
      const pal=earth[p];
      for(let j=0;j<h;j++){
        const size=round((j/h)*w+rand(3)), k=x-round(j/5);
        rect(x-size,y-h+j,size*2+1,1,pal[0]);rect(x-size,y-h+j,size,1,pal[2]);
        rect(k-1,y-h+j,round(j*.22)+1,1,pal[1]);
        if(j<h*.36){
          rect(x-size,y-h+j,size,1,p===2?'#ff7237':pal[5]);rect(x,y-h+j,size,1,p===2?'#ab343b':pal[3]);
        }
      }
    }
    function roof(x,y,w,h,c,d){
      for(let j=0;j<h;j++){
        const size=round(w*(1-j/h));
        rect(x-size-1,y-j,size*2+3,1,'#28223e');rect(x-size,y-j-1,size*2+1,1,d);rect(x-size,y-j-1,size,1,c);
        if(j%3===0)rect(x-size,y-j-1,size*2,1,'#ffcd8a47');
      }
    }
    function cottage(x,y,p){
      const c=p===4?'#cf639b':'#ff914f';
      rect(x-7,y-10,15,11,'#433347');rect(x-6,y-10,9,10,'#ffdb96');rect(x+3,y-10,4,10,'#b26c5b');
      rect(x-5,y-6,3,6,'#613a48');rect(x,y-6,3,3,'#ff9b33');rect(x+1,y-6,1,3,'#ffffbb');
      rect(x+4,y-17,2,6,'#67455a');roof(x,y-10,9,8,c,'#b74753');
    }
    function turret(x,y,h,wide=6,p=4,lit=false){
      const dark='#29253f', cols=lit?['#ffde7a','#ff9340']:['#bc8dfb','#8447b1'];
      rect(x-wide,y-h,wide*2+1,h,dark);rect(x-wide+1,y-h,wide*2-1,h-1,p===4?'#514673':'#7681a3');
      rect(x-wide+1,y-h,wide-1,h-1,p===4?'#8d79ad':'#e0e4db');
      rect(x-wide-1,y-h,wide*2+3,4,dark);rect(x-wide,y-h,wide*2+1,2,cols[0]);
      for(let j=y-h+6;j<y-3;j+=7)rect(x-1,j,2,3,cols[0]);
      roof(x,y-h-1,wide+2,wide*2,cols[1],lit?'#be4c37':'#593382');
      const flag=y-h-wide*2;
      rect(x,flag-7,1,8,dark);rect(x+1,flag-7,6,3,lit?'#fff078':'#ff6093');rect(x+3,flag-6,6,2,lit?'#ff9a34':'#ad265b');
    }
    function landmark(x,y,p,lit){
      if(p===0){
        cottage(x-18,y+4,0);cottage(x+19,y+2,0);
        rect(x-8,y-27,17,27,'#653c4d');rect(x-7,y-26,14,26,'#ec9862');rect(x-7,y-26,8,26,'#ffe4ac');
        rect(x-3,y-8,5,8,'#75384d');rect(x-7,y-11,15,2,'#ab5452');
        roof(x,y-24,11,11,'#f15b3f','#ae334d');
        for(let j=0;j<4;j++){
          const a=Math.PI*j/2+0.55,dx=Math.cos(a),dy=Math.sin(a);
          line(x,y-20,x+16*dx,y-20+16*dy,'#623749',2);
          for(let k=1;k<=3;k++)line(x+dx*5-dy*k,y-20+dy*5+dx*k,x+dx*16-dy*k,y-20+dy*16+dx*k,k===3?'#ffb768':'#fffbd1');
        }
        oval(x,y-20,3,3,'#72364f');oval(x,y-20,1,1,'#fff7ce');
      }else if(p===1){
        cottage(x-16,y+2,0);
        for(let i=0;i<33;i++){
          const w=8-round(i/9);
          rect(x-w,y-i,2*w+1,1,'#353451');rect(x-w+1,y-i,2*w-1,1,i%15<7?'#b74151':'#91b6d5');
          rect(x-w+1,y-i,w,1,i%15<7?'#ff6554':'#fffad4');
        }
        rect(x-8,y-32,17,3,'#443c61');rect(x-5,y-40,11,8,'#233852');rect(x-4,y-39,9,7,'#ffcb56');rect(x-2,y-39,4,7,'#fffaae');
        roof(x,y-40,7,5,'#cd5052','#8b425f');glow(x,y-36,lit?19:9,'#ffbf5b');
      }else if(p===2){
        peak(x+8,y,21,37,2);peak(x-17,y,16,30,2);
        rect(x-17,y-15,34,16,'#482443');rect(x-15,y-14,30,14,'#843c46');
        for(const d of [-16,-9,9,16]){rect(x+d-2,y-20,5,21,'#3d2446');rect(x+d-1,y-18,2,19,'#cf6143');}
        oval(x,y-6,8,9,'#311b37');rect(x-8,y-6,17,6,'#311b37');
        oval(x,y-5,5,7,'#ff4923');oval(x,y-3,3,5,'#ffde61');
        for(let a=0;a<11;a++)rect(x+round(3*Math.sin(a/2))-2,y+a,6,1,pick(['#ff6740','#ffbf31']));
        glow(x,y-5,14,'#ff7228');
      }else if(p===3){
        peak(x-12,y-3,18,29,3);peak(x+11,y,20,39,3);
        for(const [dx,h] of [[-9,22],[9,18],[0,32]]){
          for(let j=0;j<h;j++){
            const w=round(6*Math.min(j/7,1,(h-j)/9));
            rect(x+dx-w,y-h+j,w*2+1,1,'#435fb6');rect(x+dx-w,y-h+j,w+1,1,'#4ae7ff');
            dot(x+dx-w,y-h+j,'#fff');dot(x+dx,y-h+j,'#aeffff');
          }
          star(x+dx,y-h);glow(x+dx,y-h,10,'#61caff');
        }
      }else{
        turret(x-10,y-5,22,5,4,lit);turret(x+10,y-5,22,5,4,lit);turret(x,y-5,33,7,4,lit);
        rect(x-22,y-16,45,17,'#312545');rect(x-20,y-14,41,13,'#68527b');
        for(let i=-5;i<=5;i++)rect(x+i*4-1,y-18,3,5,'#a492ab');
        turret(x-20,y+3,18,5,4,lit); turret(x+20,y+3,18,5,4,lit);
        oval(x,y-6,6,7,'#302345');rect(x-6,y-6,13,7,'#302345');
        oval(x,y-6,3,5,lit?'#ffce56':'#ae5aff');rect(x-3,y-5,7,6,lit?'#fffca7':'#cc7af6');
        glow(x,y-5,13,lit?'#ffdc55':'#c959ff');
      }
    }
    return {W,H,ctx,pick,rand,rect,dot,oval,line,band,star,glow,cloud,sky,sea,pine,bush,land,peak,roof,cottage,turret,landmark};
  }
  function world(b, lit){
    const {W,H,rand,pick,dot,rect,line,oval,glow,star,sky,sea,pine,bush,land,cottage,landmark}=b;
    sky(47,215,lit<5);sea(47,215);
    for(const [x,y,p] of [[22,154,0],[298,166,1],[107,149,0],[15,56,3],[304,62,4],[148,212,1],[295,211,1]]){
      land(x,y,9,4,p,4);pine(x-3,y,10,p);pine(x+3,y-1,7,p);
    }
    const islands=[[75,179,58,26,10],[216,184,52,22,9],[250,101,48,19,12],[63,95,49,22,13],[157,67,39,16,9]];
    for(let i=4;i>=0;i--){
      const [x,y,w,h,d]=islands[i], p=earth[i];
      land(x,y,w,h,i,d);
      for(let k=0;k<17;k++){
        const side=k%2?1:-1, dx=side*(w-8-rand(w-27)),dy=rand(17)-11;
        if(i===1 && k%3===0) continue;
        if(i===2){rect(x+dx,y+dy,3,3,p[1]);rect(x+dx,y+dy-1,2,1,p[5]);}
        else if(k%3===2) bush(x+dx,y+dy,5+rand(3),i);
        else pine(x+dx,y+dy,7+rand(13),i);
      }
      for(let k=-6;k<=h-3;k++)rect(x-3+round(Math.sin(k/5)*4),y+k,6,1,pick(['#d89852','#efb95e','#ffe082']));
      if(i===3||i===0){
        const dx=x+26,dy=y+h-(i===3?6:3);
        oval(dx,dy+d,9,3,'#97f9ef');
        for(let k=0;k<9;k++)rect(dx+k-4,dy-3-rand(3),1,d+5,pick(['#b9ffff','#56c7f4','#42b6e0','#d5fff2']));
      }
      landmark(x+(i===1?10:0),y-5,i,i<lit);
      for(let k=0;k<9;k++){
        const dx=x+rand(w)-w/2,dy=y+9+rand(5);
        rect(dx,dy,1,3,p[1]);rect(dx-1,dy,2,1,pick([p[5],'#ffcf5f','#fff5dd']));
      }
      if(i<lit){glow(x,y-22,23,'#ffd657');star(x,y-22,'#fff7ad',3);}
    }
    function bridge(x,y,to,end){
      for(let i=x;i<=to;i++){
        const t=(i-x)/(to-x), j=Math.round(y+(end-y)*t+3*Math.sin(t*Math.PI));
        rect(i,j,1,7,'#3b3051');rect(i,j,1,4,i%4?'#d18753':'#734755');dot(i,j,'#ffc47d');
        if(i%9===0){rect(i,j-3,2,5,'#703d41');rect(i,j-3,2,1,'#ffdc91');rect(i,j+4,2,5,'#603444');}
      }
    }
    bridge(120,181,172,187);bridge(96,100,216,110);
    function path(points,index){
      for(let i=1;i<points.length;i++){
        const [x,y]=points[i-1], [ex,ey]=points[i], len=Math.hypot(ex-x,ey-y);
        for(let k=0;k<len;k+=6){
          const a=x+(ex-x)*k/len,h=y+(ey-y)*k/len;
          rect(a-1,h,3,3,'#16193fa1');rect(a-1,h,2,2,index<lit?'#ffef91':'#e5ecf5');
        }
      }
    }
    path([[82,186],[123,183],[152,189],[198,191]],0);
    path([[218,191],[253,185],[275,156],[270,141],[252,117]],1);
    path([[238,110],[214,112],[170,111],[137,109],[103,103],[74,104]],2);
    path([[65,92],[92,78],[117,72],[146,72]],3);
    for(const [x,y] of [[33,135],[180,142],[300,90]]){
      rect(x-6,y,13,2,'#3b2343');rect(x-4,y+2,9,1,'#331d3f');rect(x,y-10,1,11,'#39234a');
      for(let j=0;j<8;j++)rect(x+1,y-9+j,1+Math.floor(.65*j),1,'#fff0c1');
      rect(x-1,y-11,4,2,'#ff7a68'); rect(x-8,y+3,16,1,'#8de4eb');
    }
  }
  function panorama(b,index,header=false){
    const {W,H,sky,sea,land,pine,rect,rand,peak,cottage,bush,oval,landmark,pick,star,glow}=b;
    const y=header?45:60, p=earth[index];
    sky(y,header?128:172,index===4);sea(y,header?128:172);
    const base=header?67:80;
    for(let j=0;j<2;j++){
      const x=header?[86,193][j]:[29,254][j];
      land(x,base-9,header?41:54,12,index,6);
      for(let i=-35;i<=35;i+=9)pine(x+i,base-10,10+rand(17),index);
      if(j)landmark(x,base-12,header?4:index,false);
      else if(index===0||index===1)cottage(x,base-10,0);else peak(x,base-6,25,35,index);
    }
    for(const x of [1,15,W-20,W-9,W+4]) pine(x,base+9,20+rand(26),index);
    if(header){
      land(135,88,51,14,0,4);pine(159,79,23,0);bush(114,81,8,0);return;
    }
    for(let a=0;a<W;a++){
      const k=82+Math.round(4*Math.sin(.04*a)+1.5*Math.sin(.1*a))+rand(2);
      rect(a,k,1,H-k,p[1]);rect(a,k+1,1,H-k,p[2]);
      rect(a,k+4,1,Math.max(1,H-k-10),p[3]);
    }
    for(let j=0;j<530;j++)rect(rand(W),89+rand(H-89),rand(6)+1,1,pick([p[2],p[4],p[3],p[4]]));
    for(const x of [62,W-63]){
      oval(x,H-19,43,9,p[1]);oval(x,H-21,42,9,p[4]);oval(x,H-21,39,8,p[3]);
    }
    for(let i=0;i<23;i++){
      const x=rand(W),k=H-2+rand(6);
      if(x<28 || x>W-30) bush(x,k,5+rand(9),index);
      else rect(x,k-3,2,2,p[5]);
    }
    if(index===2) glow(W-40,68,23,'#ff9644');
    star(138,14);
  }
  const keeper=[
    '......kkkkkk..........',
    '....kkggyyggkk........',
    '...kgyyoooggggk.......',
    '..kggoorrrrrgggk......',
    '..kgorrkkkkkkook......',
    '.kgorkkbbbbbbkkk....w.',
    '.kgrkbbbkbybbybk...kwk',
    '.kgrkbbbkbybbybk..kwwk',
    '..krkkbbbbbbbbkk.kwwk.',
    '...kroogggggook.kwwk..',
    '.kkroorrroooorkkwdk...',
    'kroogkttkykttkwwgk....',
    '.kkkrkttdddtkbbkgk....',
    '...kkktddddttgkgk.....',
    '...kttdddyddttkk......',
    '..kddttkkbkkddtk......',
    '..kkkkkbkkbbkkkk......',
    '.....kbbk.kbbk........',
    '....kdddk.kdddk.......',
    '....kkkkk.kkkkk.......'
  ];
  const heroColors={k:'#19162e',g:'#ff9842',y:'#fff48e',o:'#f65738',r:'#a42045',b:'#2d2249',t:'#42d6c4',d:'#256491',w:'#e5fff5'};
  const enemies=[
    ['...k.....k...','..klk...klk..','...kskkksk...','..kslllhlsk..','.kslhhhhhssk.','ksskhhshhkssk','kskkykkkkkykk','ksskkykkkyksk','kssskkkkksdsk','.kddsssssddk.','..kkdkkkdkk..'],
    ['..kk...k...kk..','.klk..khk..klk.','klskkklhlkkkslk','kddslhhhhhlsddk','.kdshyhhhysddk.','..kshlssslhsk..','.ksskkkkkkkssk.','.kdkyykdkyykdk.','.kdkkkdddkkkdk.','kllsddkkkddsllk','kshldkwwwkdlhsk','kdsskdddddkssdk','.kkkdshyhsdkkk.','..klddsssddlk..','.kllkddkddkllk.','.kkk.kk.kk.kkk.'],
    ['....kkkkk....','...khhhllk...','..khlhllssk..','.khlkllskssk.','.kssykskyssk.','.kdkkykykkdk.','..ksskkkssk..','kklldsssdlskk','kskkssddsskkk','.k.sk.kk.sk..','...k.....k...'],
    ['......kk.........','....kkllk....kk..','...klwwhlkk.khlk.','..kshhlhllskhdsk.','.kslsssyysslddk..','.kskyykkksldsk...','kskkkykddkkssk...','kswwwkkkkdkslk...','.kkksssdddkhsk...','..ksddkkkshsdk...','.ksslkk.khssk..kk','kllshk..ksdlkkkhl','ksdddk...kdsshhsk','.ksssk....kksssk.','..kssskkkkkdkkk..','...kksssssskk....','.....kkkkkk......'],
    ['.....k.......','..k.khk..k...','.khkhlkkklk..','.kllylhllsk..','klhyhyyylhsk.','ksssllhllssk.','kskkksskkksk.','kdkyykkyyksk.','.ksskyykssk..','..ksdddssk...','...kkkkkk....'],
    ['....kk...kk....','...khk.k.khk...','..klskkhkkslk..','..kshlhyhlhsk..','..kskykdkyksk..','.kkdkkdddkkdkk.','kllskssyssksllk','khhkdkyhykdkhhk','klskdkyyykdkslk','ksskkdkykdkkssk','ksddksdddskddsk','kdddkssssskdddk','.kkkddkkkddkkk.','..ksdsk.kssdk..','.ksssdk.kdsssk.','.kkkkkk.kkkkkk.'],
    ['......kk......','..k..khhk..k..','.klkkhlhlkkhk.','klhlshhhlslhhk','.klsyyyyyyssk.','.kskyykkyyksk.','khlkkkddkkklhk','.kkdssyyssdkk.','...ksllhlsk...','..khksllskhk..','..kk.kssk.kk..','......kk......'],
    ['..k....k....k..','.khk..khk..khk.','.kllkkhlhkkllk.','..kslhlylhlsk..','..kskslllsksk..','..kdkyydyykdk..','...kskkdkksk...','..khlssdsslhk..','.khlhklylkhlhk.','kllskdhyhdksllk','klskdshyhsdkslk','khkdsssssssdkhk','.kdslllslllsdk.','.kshlsdddslhsk.','klskdddkdddkslk','kkk.kkk.kkk.kkk'],
    ['......k......','.....khk.....','....khhlk....','..kkllhllkk..','.kskyykyyksk.','ksskkykykkssk','klddkkkkkddlk','.ksdkwwwkdsk.','..kkdsssdkk..','...ksdddsk...','....kkdkk....','......k......'],
    ['k......k......k','kk....kyk....kk','khkk.khyhk.kkhk','klhlkhyhyhklhlk','ksllsssssssllsk','.kdkyykdkyykdk.','..kskkyyykksk..','..kddkkykkddk..','.khlsddkddslhk.','kshskksyskkshsk','kldkdshyhsdkdlk','kkkdslhyhlsdkkk','.kdslshyhslsdk.','.kdlsddyddsldk.','ksllsddkddsllsk','ksssdkdkdkdsssk','kkk.k.k.k.k.kkk']
  ];
  const colors=[
    ['#4c2670','#862ebb','#cf60e5','#ffaaee','#f6ff64'],['#452043','#933940','#cb6435','#ffb446','#fff59f'],
    ['#302c89','#475ccd','#59adf6','#7cfeff','#ffdb5c'],['#243469','#227794','#44c6a1','#90ffe9','#ffe055'],
    ['#86203a','#e34420','#ff9428','#ffdf69','#fffb9d'],['#482044','#863950','#d35733','#ffa453','#fff187'],
    ['#33348b','#6578d0','#82cee6','#e7fffa','#faf289'],['#242d6e','#4775bf','#65cefa','#cbfff9','#ffed7a'],
    ['#3d174c','#711683','#c1328d','#fa78c3','#fff585'],['#341344','#66207e','#ae418b','#ff9068','#ffe98f']
  ].map(([d,s,l,h,y])=>({k:'#18132e',d,s,l,h,y,w:'#fff1b9'}));
  function sprite(b,rows,palette,x,y,z,flash=false){
    const left=x-Math.floor(rows[0].length*z/2), top=y-rows.length*z;
    rows.forEach((line,j)=>{
      for(let i=0;i<line.length;i++) if(palette[line[i]])b.rect(left+i*z,top+j*z,z,z,flash?'#fffbd5':palette[line[i]]);
    });
  }
  function keeperAt(b,x,y,z,t=0,flash=false){
    const f=Math.sin(t*4);
    for(let j=0;j<9;j++)b.rect(x-z*(9+j),y-z*(10+Math.round(f*1.5+Math.sin(t*5-j*.55))),z,2*z,j<5?'#ee4537':'#fe8535');
    sprite(b,keeper,heroColors,x,y,z,flash);
    if(Math.sin(t*2)>0.5)b.star(x+z*9,y-z*15);
  }
  function foe(b,x,y,z,i,t,flash=false){
    const pal=colors[i], {line,rect,oval,glow}=b, q=Math.sin(t*4);
    if([1,2,7,8,9].includes(i))for(const side of [-1,1]){
      const u=y-z*8;
      for(let j=0;j<9;j++){
        const h=(9-j)*z,xx=x+side*(6+j)*z,yy=u+Math.round((2*q-j*(.9+.3*q))*z);
        rect(xx,yy,z,h,pal.k); rect(xx,yy+z,z,h*.68,pal.d);
        rect(xx,yy+z,z,z,pal.l);
        if(j%3===0)rect(xx,yy+h*.48,z,h*.7,pal.s);
      }
    }
    if([4,5,6,7,9].includes(i)){
      glow(x,y-8*z,17*z,pal.l);
      for(let j=0;j<8;j++){
        const a=t*1.6+Math.PI*2*j/8;
        const px=x+Math.cos(a)*z*11, py=y-9*z+Math.sin(a)*z*6;
        rect(px,py,z,z,pal.h);
      }
    }
    sprite(b,enemies[i],pal,x,y,z,flash);
  }
  function splash(canvas){
    const b=brush(canvas);panorama(b,0,true);keeperAt(b,134,78,2,0.5);b.star(157,40);
  }
  function paint(canvas,scene){
    const battle=scene.type==='battle', index=scene.index||0;
    canvas.width=battle?288:320; canvas.height=battle?120:230;
    const base=document.createElement('canvas');base.width=canvas.width;base.height=canvas.height;
    const ground=brush(base,520+index*(battle?43:0)), b=brush(canvas);
    if(battle) panorama(ground,index);else world(ground,Math.floor(scene.stage/2));
    const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let start=performance.now(),raf,last=0;
    function frame(now){
      if(!canvas.isConnected) return;
      if(!reduce) raf=requestAnimationFrame(frame);
      if(document.hidden||last && now-last<52) return;
      last=now;
      const t=reduce?0:(now-start)/1000;
      b.ctx.drawImage(base,0,0);
      for(let i=0;i<15;i++){
        const phase=t*2+i;
        if(Math.sin(phase)>.55){
          const px=(i*79+20)%b.W,py=5+(i*17)%(battle?46:35);
          if(Math.sin(phase)>.95)b.star(px,py,'#fffadb',1);else b.dot(px,py,'#ffeacd');
        }
      }
      if(!battle){
        for(let i=0;i<40;i++){
          const px=(i*41+17+Math.floor(t*3))%320,py=53+(i*79)%176;
          if((py>132&&py<152||px<10||px>308) && Math.sin(2*t+i)>.35)b.rect(px,py,3,1,'#90edf1');
        }
        const [x,y]=nodes[Math.min(4,Math.floor(scene.stage/2))];
        b.oval(x-16,y+1,8,2,'#20183e88');
        keeperAt(b,x-16,y+1+Math.round(Math.sin(t*3)),1,t);
        if(scene.stage<10) foe(b,x+18,y+1+Math.round(Math.sin(t*3+1)*1.6),1,scene.stage,t);
        for(let j=0;j<5;j++){
          const [a,h]=nodes[j];
          if(scene.stage>=j*2+2){b.glow(a,h-22,15,'#ffdc4d');b.star(a,h-20+Math.round(Math.sin(t*4+j)*2));}
        }
      }else{
        const step=scene.stage, hit=scene.effect;
        const jab=hit && t<.32?Math.sin(t*Math.PI/.32):0, reply=hit && t>.31&&t<.65?Math.sin((t-.31)*Math.PI/.34):0;
        const defend=hit==='guard', magic=hit==='flare';
        const x=62+(defend?0:jab*30), y=98+Math.round(Math.sin(t*4));
        b.oval(62,99,24,4,'#20163a66');b.oval(225,99,31,4,'#20163a88');
        keeperAt(b,x,y,3,t,reply>.66&&!defend);
        foe(b,225-reply*20,94+Math.round(Math.sin(t*3)*3),step%2?4:3,step,t,jab>.72);
        if(jab>0){
          b.line(93,58,93+jab*123,68,magic?'#ff7643':'#a9f6ff',magic?6:2);
          for(let j=0;j<12;j++)b.star(211+Math.sin(j*4)*jab*24,64+Math.cos(j*3)*jab*24,magic?'#ffdf70':'#ffffcd',2);
        }
        if(reply>0){
          if(defend){b.glow(99,68,29,'#7dfbfa');b.rect(101,44,2,43,'#fff');b.rect(104,49,3,34,'#6affd6');}
          b.line(191,71,191-reply*93,65,colors[step].h,4);
        }
        for(let j=0;j<19;j++){
          const a=(7+j*79+Math.sin(t+j)*7),k=87-((j*49+t*11)%82);
          b.rect(a%b.W,k,1,2,index===3?'#f4ffff':'#fff596');
        }
      }
    }
    frame(start);
    return ()=>cancelAnimationFrame(raf);
  }
  // One short, non-competitive animation. The controller owns the clock.
  // Only static scenery is cached. Taps, the keeper and the stars share a grid.
  function starTrail(canvas,index,positions){
    const back=document.createElement('canvas');
    back.width=canvas.width;back.height=canvas.height;
    const bg=brush(back,820+index*27),b=brush(canvas);
    const pal=earth[index];
    bg.sky(77,117,index===4);bg.sea(77,117);
    bg.land(265,91,48,10,index,7);
    for(let j=0;j<5;j++)bg.pine(251+j*10,84,19+bg.rand(14),index);
    bg.landmark(250,89,index,true);
    bg.land(11,104,41,14,index,5);
    for(let j=0;j<4;j++)bg.pine(6+j*12,102,14+bg.rand(25),index);
    bg.land(19,140,60,20,index,7);
    bg.bush(7,126,14,index);bg.bush(58,133,8,index);
    for(const x of [264,275,290])bg.bush(x,145,17,index);
    for(let k=0;k<15;k++)bg.dot(bg.rand(58),123+bg.rand(17),pal[5]);
    for(let i=0;i<3;i++){
      const [x,y]=positions[i];
      for(let j=1;j<10;j++){
        const [a,h]=positions[i-1]||[42,93], t=j/10;
        bg.rect(a+(x-a)*t,h+(y-h)*t-9*Math.sin(Math.PI*t),2,2,'#ffeda596');
      }
    }
    function gold(x,y){
      // A thick outline keeps the collectible visible against both sky and water.
      const rows=[1,1,2,2,3,4,12,12,11,10,9,8,7,7,7,8,8,8,9,9];
      for(let j=0;j<rows.length;j++){
        const w=rows[j],gap=Math.max(0,(j-14)*1.6);
        for(let k=-w;k<=w;k++)if(Math.abs(k)>=gap){
          let c=j<9?'#fff278':j<14?'#ffcf39':'#ff9236';
          if(j<=1||Math.abs(k)>=w-1||gap>0&&Math.abs(k)<gap+2||j===19)c='#723a42';
          else if(k<0&&j<8||Math.abs(k)===w-2)c='#fff9cd';
          b.rect(x+k,y-10+j,1,1,c);
        }
      }
      b.rect(x-4,y-1,2,4,'#422343');b.rect(x+3,y-1,2,4,'#422343');
      b.rect(x-6,y+3,2,1,'#fa7731');b.rect(x+5,y+3,2,1,'#fa7731');
    }
    return (elapsed,caught,reduced)=>{
      const t=reduced?0:elapsed/1000;
      b.ctx.drawImage(back,0,0);
      for(let n=0;n<18;n++){
        if(Math.sin(t*2+n*1.8)>.6)b.star(6+(n*79)%280,5+(n*27)%123,'#fff2d6',1);
      }
      const complete=caught.every(v=>v!=null);
      b.oval(31,125,15,3,'#2635518c');
      keeperAt(b,31,125-(complete?round(5*Math.abs(Math.sin(t*8))):0),2,t);
      positions.forEach(([x,y],i)=>{
        if(caught[i]==null){
          const h=y+round(3*Math.sin(t*3+i*1.2));
          b.glow(x,h,24,'#ffc533');gold(x,h);
          b.star(x-13,h-9,'#fffef5',2);
          b.star(x+13,h+7,'#fffaa8',1);
        }else{
          const age=Math.min(1,(elapsed-caught[i])/520);
          if(!reduced&&age<1){
            for(let j=0;j<10;j++){
              const a=(j/10)*Math.PI*2,r=age*27;
              b.star(x+Math.cos(a)*r,y+Math.sin(a)*r+age*age*5,j%2?'#fff89d':'#fffef0',age<.6?2:1);
            }
          }
          b.glow(x,y,12,'#ffc432');b.star(x,y,'#fff5ac',5);
        }
      });
      if(complete){
        b.glow(249,62,34,'#ffcb52');b.star(249,62,'#fffacc',6);
        for(let n=0;n<48;n++)b.rect((n*53)%288,(n*37+round(t*68))%140,2,3,['#ffe569','#c9ffef','#ffa899'][n%3]);
      }
    };
  }
  return {splash,paint,nodes,starTrail};
})();
