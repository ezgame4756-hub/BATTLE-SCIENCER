// World-space anchors are projected each frame so bursts track camera motion.
window.createSkillEffects = function(ctx) {
  const active=[],tau=Math.PI*2;
  const colors={einstein:'#52eeff',curie:'#adff47',turing:'#ff59be'};
  const tint=id=>colors[id]||window.academy[id]?.[3]||'#fff';
  const point=p=>({x:p.x,y:p.y});
  function emit(u,key,start,dir=u){
    const id=u.character,ult=key===3;
    if(active.length>=96)active.shift();
    const anchor=id==='turing'&&u.golem?u.golem:id==='schrodinger'&&u.cat?u.cat:u;
    active.push({id,key,start:point(start),end:point(u),anchor:point(anchor),
      target:dir.target&&point(dir.target),angle:Math.atan2(dir.dy,dir.dx),age:0,local:u.isPlayer,
      life:key===0?.25:ult?1.05:.64,boost:u.buff>0});
  }
  function tick(dt){
    for(let i=active.length-1;i>=0;i--)if((active[i].age+=dt)>=active[i].life)active.splice(i,1);
  }
  function path(points,color,width=2,fill=false){
    ctx.beginPath();
    for(const [x,y] of points)ctx.lineTo(x,y);
    if(fill){ctx.fillStyle=color;ctx.fill();}
    else {ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();}
  }
  function ring(x,y,r,h,c,w=2,angle=0,a=0,b=tau){
    ctx.beginPath();ctx.ellipse(x,y,r,h,angle,a,b);ctx.lineWidth=w;ctx.strokeStyle=c;ctx.stroke();
  }
  function star(x,y,r,c){
    path([[x-r,y],[x-.16*r,y-.16*r],[x,y-r*1.35],[x+.16*r,y-.16*r],[x+r,y],[x+.16*r,y+.16*r],[x,y+r*1.35],[x-.16*r,y+.16*r]],c,1,true);
  }
  function poly(x,y,r,n,phase,c,w=2){
    path(Array.from({length:n+1},(_,i)=>[x+r*Math.cos(phase+i*tau/n),y+r*Math.sin(phase+i*tau/n)]),c,w);
  }
  function bolt(x,y,X,Y,c,t){
    const pts=Array.from({length:14},(_,j)=>{
      const f=j/13,n=Math.sin(j*23+Math.floor(t*12))*Math.sin(f*Math.PI)*10;
      return [x+(X-x)*f+n,y+(Y-y)*f+n*.53];
    });
    path(pts,c,5);path(pts,'white',1.4);
  }
  function render(project,online,reduced){
    for(const e of active){
      const {key:k,id}=e,ult=k===3,t=e.age/e.life,s=1-(1-t)**3;
      const color=id==='einstein'?[e.boost?'#ffe265':'#65faff','#ffd952','#b594ff','#d074ff'][k]:tint(id);
      const base=project(e.start,k===0?.75:.25),end=project(e.end,.25),anchor=project(e.anchor,.35);
      const dx=end.x-base.x,dy=end.y-base.y;
      const ax=anchor.x-base.x,ay=anchor.y-base.y;
      const r=(k===0?30:ult?105:63)*(.25+.75*s);
      ctx.save();ctx.translate(base.x,base.y);ctx.lineJoin=ctx.lineCap='round';
      ctx.globalAlpha=.93*(1-t*t);
      ctx.shadowColor=color;ctx.shadowBlur=online||reduced?0:7;
      if(!k){
        ctx.rotate(Math.atan2(.77*Math.sin(e.angle),Math.cos(e.angle)));
        ctx.translate(14+s*14,0);
        switch(id){
          case 'einstein':
            for(const j of [-1,1])ring(0,0,19,5,color,1.6,j*(t+1));star(0,0,11,'white');break;
          case 'curie':
            for(let j=-3;j<=3;j++)ring(r,j*r*.19,3+2*s,3+2*s,j%2?color:'#efffa3',1.4);break;
          case 'turing':
            for(let j=0;j<3;j++)poly(j*11-12,0,7-j,4,.785,color);break;
          case 'bohr':
            for(let j=0;j<3;j++)ring(0,0,14,5,j===1?'#ffce52':color,1.7,t+j*1.047);break;
          case 'newton':
            for(let j=0;j<3;j++)path([[-j*9,-9],[9-j*9,0],[-j*9,9]],color,2.5);break;
          case 'darwin':
            for(let j=-1;j<=1;j++)path([[0,j*9-13],[34,j*10],[49,j*11+20]],j?'#ffba5d':'white',3);break;
          case 'hawking':
            ring(0,0,r*.53,r*.53,color,4);ring(0,0,r,4,'#ffd3ac',2,-.33);break;
          case 'tesla':bolt(0,-21,27,0,color,t);bolt(0,21,27,0,color,t+.2);break;
          case 'schrodinger':
            for(const side of [-1,1])ring(0,side*4,8,14,color,2,side*t);break;
          case 'archimedes':
            path([[0,0],[46,-18],[63,-16]],color,7);star(52,-17,18,'white');break;
          case 'galileo':star(0,0,19,'#ffffdf');path([[-8,0],[48,0]],color,2);break;
          case 'mendeleev':
            poly(0,0,13,4,.785,'#e8eff5',2);poly(0,0,8,4,.785,color,2);star(0,0,9,'#fff');break;
          case 'heisenberg':
            path([[0,-16],[34,0],[0,16]],'#fff',2.5);path([[4,-12],[26,0],[4,12]],color,3);break;
          case 'pasteur':
            ring(0,0,10,10,color,2.5);star(0,0,10,'#fff');break;
          case 'faraday':bolt(-12,-8,44,0,color,t);break;
          case 'lovelace':poly(16,0,14,4,t*4,color,3);break;
          case 'alhazen':star(20,0,22,color);break;
          case 'mendel':for(let j=0;j<3;j++)ring(12*j,0,6,6,color,3);break;
          case 'jang':ring(18,0,15,8,color,3,t*4);break;
          case 'oppenheimer':
            ring(0,0,8,8,'#fff',2.5);ring(0,0,14,14,color,2);break;
        }
        ctx.restore();continue;
      }
      // Echoes across displaced positions. Segments are visual only.
      if(Math.hypot(dx,dy)>12){
        for(const j of [-1,1]){
          const points=Array.from({length:22},(_,i)=>{
            const f=i/21;return [dx*f,dy*f+j*(5+11*Math.sin(f*Math.PI))];
          });
          path(points,color,2);
          for(let i=0;i<6;i++)star(...points[Math.floor(((t+i/6)%1)*21)],4,'white');
        }
      }
      switch(id){
        case 'einstein':
          if(k===1){
            for(let i=0;i<12;i++){
              const a=i*tau/12;
              path([[r*Math.cos(a),r*.75*Math.sin(a)],[(r+9)*Math.cos(a),(r+9)*.75*Math.sin(a)]],color,2);
            }
            path([[0,-30],[0,0],[r*Math.cos(t*10),r*.75*Math.sin(t*10)]],'#fff9be',3);
          }else if(k===2){
            for(let i=-4;i<=4;i++){
              const pts=Array.from({length:25},(_,j)=>{
                const x=(j-12)*8,y=i*19,f=1-.65*Math.exp(-(x*x+y*y)/2200)*s;
                return [x*f,y*f*.7];
              });
              path(pts,color,1.3);path(pts.map(([x,y])=>[y,x*.72]),color,1.3);
            }
          }else{
            for(let i=0;i<20;i++){
              const a=i*2.4+t*4,d=98*(1-t);
              path([[d*Math.cos(a),d*Math.sin(a)],[d*.67*Math.cos(a+.18),d*.67*Math.sin(a+.18)]],i%3?color:'white',2);
            }
          }break;
        case 'curie':
          if(k===2&&e.target){
            const pos=project(e.target,.6);ctx.translate(pos.x-base.x,pos.y-base.y);
          }
          for(let i=0;i<3;i++){
            const a=i*tau/3+t*2;
            ring(0,0,r*.57,r*.41,color,Math.max(2,16*(1-t)),0,a,a+1.06);
          }
          ring(0,0,r*.18,r*.13,'white',3);
          for(let j=0;j<(ult?18:8);j++){
            const a=j*2.4;poly(r*Math.cos(a),r*.7*Math.sin(a)-32*t,4+j%5,6,a+t,color,1.5);
          }break;
        case 'turing':
          if(k===2)for(let i=0;i<4;i++){
            const f=(i/4+t)%1;
            poly(dx*f,dy*f-18,10,4,t,'white');
          }
          ctx.translate(ax,ay);
          for(let i=0;i<8;i++){
            const a=i*tau/8;
            ctx.save();ctx.rotate(a);
            path([[18,0],[r*.6,0],[r*.75,11],[r,11]],color,2);
            poly(r,11,4,4,.785,'white');ctx.restore();
          }
          if(ult)for(let j=0;j<3;j++)poly(0,-24,38+j*14,6,t+j*.22,j===1?'white':color);
          break;
        case 'bohr':
          ctx.translate(dx,dy);
          for(let j=0;j<(ult?5:3);j++){
            const a=t+j*Math.PI/3,theta=t*8+j;
            ring(0,-18,r,r*.32,j%2?color:'#ffd877',2,a);
            ctx.save();ctx.rotate(a);star(r*Math.cos(theta),r*.32*Math.sin(theta),8,'white');ctx.restore();
          }break;
        case 'newton':
          for(let i=0;i<10;i++){
            const a=i*tau/10,l=k===1?95*(1-t):r;
            ctx.save();ctx.rotate(a);ctx.translate(l,0);
            if(k===1)ctx.rotate(Math.PI);
            path([[-14,-6],[0,0],[-14,6]],color,3);
            poly(-21,0,4+i%4,5,a+t,'#ffe2a8',1.5);ctx.restore();
          }break;
        case 'faraday':case 'lovelace':case 'alhazen':case 'mendel':case 'jang':
          for(let j=0;j<6;j++){
            const a=t*4+j*tau/6,x=r*Math.cos(a),y=.65*r*Math.sin(a);
            if(id==='faraday')bolt(0,0,x,y,color,t);
            if(id==='lovelace')poly(x,y,11,4,a,color,2);
            if(id==='alhazen')star(x,y,12,color);
            if(id==='mendel')ring(x,y,7,17,color,4,a);
            if(id==='jang')ring(0,0,r,r*.45,color,1.5,a);
          }break;
        case 'archimedes':
          if(k===1){
            for(let i=0;i<4;i++)ring(0,-i*15*s,36+i*3,12,i%2?color:'#ffe2ae',3);
          }else{
            poly(0,-9,24,3,-Math.PI/2,color,4);
            path([[-r,-20+r*.34],[r,-20-r*.34]],color,6);
            star(r,-20-r*.34,16,'white');
          }
          break;
        case 'darwin':
          if(ult){
            for(const side of [-1,1])for(let j=0;j<3;j++)
              path([[side*(8+j*8),-66],[side*(34+j*10),-18],[side*(28+j*11),20]],'#ffb84f',4);
          }
          if(k===2){
            for(let i=0;i<6;i++)poly(26*Math.cos(i*tau/6),26*Math.sin(i*tau/6)-19,15,6,Math.PI/6,color,2);
            poly(0,-19,15,6,Math.PI/6,'white');
          }else{
            ctx.translate(dx,dy);
            for(const side of [-1,1])for(let i=0;i<9;i++){
              const x=side*(r+24-i*4),y=-85+i*12;
              path([[side*13,-24],[x*.65,y*.69],[x,y],[x*.68,y*.69+9],[side*13,-24]],i%2?color:'#ffdf85',1.5);
            }
          }break;
        case 'hawking':
          for(const [x,y] of k===1?[[0,0]]:[[0,0],[dx,dy]]){
            for(let j=0;j<4;j++)ring(x,y-24,r*.54,r*.19,j%2?color:'#ffbd79',2,t+j*.78);
            for(let i=0;i<12;i++)star(x+r*Math.cos(i*2.4+t),y+r*.55*Math.sin(i*2.4+t),4,'#ebe3ff');
          }break;
        case 'tesla':
          if(k===2){
            for(let i=0;i<4;i++){
              const wave=(i*.25+t)%1;
              ring(0,-18,r*wave,14+wave*24,color,3-wave*2,wave*.5);
            }
            break;
          }
          for(let i=0;i<(ult?6:3);i++){
            const a=i*tau/(ult?6:3);
            bolt(r*Math.cos(a),ult?-185:-40+r*.62*Math.sin(a),0,-18,color,t+i*.13);
          }break;
        case 'schrodinger':
          if(k===2)for(const sign of [-1,1]){
            const trail=Array.from({length:28},(_,j)=>{
              const q=j/27;return [dx*q,dy*q-18+sign*Math.sin(q*tau*2+t*4)*16];
            });
            path(trail,sign===1?'white':color,2);
          }
          for(const [x,y] of [[0,0],[ax,ay]]){
            ctx.save();ctx.translate(x,y-19);
            for(let i=0;i<3;i++)poly(0,0,r*.47+i*6,4,.78+t+i*.1,i===1?'white':color,1.6);
            path([[-21,4],[-24,-21],[-10,-11],[10,-11],[24,-21],[21,4],[0,17],[-21,4]],color,3);
            for(const side of [-1,1])star(side*9,0,4,'white');ctx.restore();
          }break;
        case 'galileo':
          if(ult){
            const points=Array.from({length:7},(_,i)=>[r*Math.cos(i*2.4),r*.72*Math.sin(i*2.4)]);
            path(points,color,1.5);
            for(const pt of points)star(...pt,8,'white');
          }
          if(e.target){
            const q=project(e.target,.72);ctx.translate(q.x-base.x,q.y-base.y);
          }
          for(let j=0;j<4;j++){ctx.rotate(tau/4);path([[r*.4,0],[r,0]],color,2);}
          ring(0,0,r*.73,r*.73,color,2);
          for(let i=0;i<6;i++)star(r*Math.cos(i*tau/6+t),r*Math.sin(i*tau/6+t),i%2?5:10,'#fff6a9');
          break;
        case 'mendeleev':
          if(k===1){
            for(let j=0;j<3;j++){
              const a=j*tau/3+t*4;
              poly(38*Math.cos(a),24*Math.sin(a)-14,11,4,.785,['#ff6a2b','#4de6ff','#ffe24d'][j],2.5);
            }
            ring(0,-14,r*.7,r*.28,'#e8eff5',2);
          }else{
            for(let i=-2;i<=2;i++)for(let j=-1;j<=1;j++)
              poly(i*20,j*16-14,8,4,.785,(i+j)%2?color:'#e8eff5',1.6);
            if(ult)ring(0,-14,r,r*.55,'#e8eff5',3);
          }
          break;
        case 'heisenberg':
          for(let j=0;j<3;j++)poly((j-1)*24*s,-14,14,4,.785+t*3,j===1?'#fff':color,2.4);
          if(k===1)path([[-dx,-dy],[0,0]],color,3);
          break;
        case 'pasteur':
          for(let j=0;j<3;j++)ring(0,-14,r*(.45+j*.25),r*(.28+j*.16),j%2?'#fff':color,2.2);
          path([[0,-26],[0,-2]],'#fff',3);path([[-12,-14],[12,-14]],'#fff',3);
          break;
        case 'oppenheimer':
          for(let j=0;j<4;j++)ring(0,-10,r*(.35+j*.2),r*(.25+j*.15),j%2?'#fff':color,2.5);
          break;
      }
      ctx.restore();
    }
  }
  return {emit,tick,render,reset(){active.length=0;}};
};
