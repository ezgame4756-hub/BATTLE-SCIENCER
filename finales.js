// Finisher effects use simulation time. Cut-ins and hit-stop never advance them.
window.createFinales=function(ctx){
  const live=[],tau=Math.PI*2;
  const palettes={
    einstein:['#b34cff','#ff9efa'],curie:['#9cff32','#f2ff99'],turing:['#ff309a','#ffcb67'],
    bohr:['#35dfff','#ffcc4b'],newton:['#ff721d','#ffe782'],darwin:['#96ff42','#ff9334'],
    hawking:['#9b50ff','#ff993d'],tesla:['#16eaff','#b9fcff'],schrodinger:['#ff54cb','#7d58ff'],archimedes:[window.academy.archimedes[3],'#ffe2ae'],galileo:['#ffbf26','#fff1a6'],mendeleev:['#0fd68a','#e8eff5'],
    faraday:['#548aff','#ffad65'],lovelace:['#ff7da6','#ffdc90'],alhazen:['#fff5cf','#46ffe8'],
    mendel:['#c8fa48','#ffea90'],jang:['#a5acff','#ffd478'],
    heisenberg:['#b84dff','#f2f2ff'],pasteur:['#34f5c5','#f0fffb'],oppenheimer:['#ff6a1a','#fff7eb']
  };
  const durations={einstein:.82,curie:1.95,turing:6.55,bohr:3.4,newton:1.52,darwin:6,
    hawking:3.7,tesla:3.35,schrodinger:5,archimedes:1.45,galileo:2.46,mendeleev:2.6,
    heisenberg:1.2,pasteur:2.2,oppenheimer:2.5,faraday:3.6,lovelace:1.55,alhazen:.95,mendel:2.3,jang:2.3};
  const sat=x=>Math.max(0,Math.min(1,x));
  function begin(u,fields){
    const id=u.character;
    const target=fields.find(f=>f.u===u&&f.life===f.duration&&
      (f.generator||f.giant||f.bell||f.kind==='trinity'||f.kind==='periodic'||f.kind==='lever'||f.kind==='hole'||f.kind==='apple'||f.kind==='meteor'||(f.kind==='orbit'&&!f.follow)));
    const point=id==='turing'?u.golem:target||(['darwin','tesla','schrodinger'].includes(id)?u:{x:u.x,y:u.y});
    live.push({id,u,point,t:0,end:durations[id],dir:u.punch&&{dx:u.punch.dx,dy:u.punch.dy}});
  }
  function tick(dt){
    for(let j=live.length-1;j>=0;j--){
      const f=live[j];f.t+=dt;
      if(f.t>=f.end||(f.id==='turing'&&!f.point.hp)||(!f.u.hp&&f.point===f.u))live.splice(j,1);
    }
  }
  function stroke(pts,c,w=2,fill=false){
    ctx.beginPath();for(const [x,y] of pts)ctx.lineTo(x,y);
    if(fill){ctx.fillStyle=c;ctx.fill();}
    else{ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke();}
  }
  function ellipse(x,y,r,h,c,w=2,a=0,start=0,end=tau){
    ctx.beginPath();ctx.ellipse(x,y,r,h,a,start,end);
    ctx.lineWidth=w;ctx.strokeStyle=c;ctx.stroke();
  }
  // Rasterize reusable light and smoke gradients once, outside the combat loop.
  const smoke=[
    ['#7d5338cc','#382824aa','#1a121000'],
    ['#5e3422e0','#291a16cc','#120b0900'],
    ['#8a4522d6','#361e18cc','#120b0900'],
    ['#fff4d9dd','#ff7722cc','#ff440000'],
    ['#693521e6','#261614dd','#0f080700'],
    ['#ffcf77ee','#ff5c14d8','#801a0000'],
    ['#fffff2f2','#ffaa44cc','#ff660000'],
  ];
  const textures=new Map();
  function texture(key,colors,stop,offset=false){
    let tile=textures.get(key);
    if(tile)return tile;
    tile=document.createElement('canvas');
    tile.width=tile.height=128;
    const out=tile.getContext('2d');
    const g=offset?out.createRadialGradient(52.48,49.92,3.84,64,64,64):out.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,colors[0]);g.addColorStop(stop,colors[1]);g.addColorStop(1,colors[2]);
    out.fillStyle=g;out.fillRect(0,0,128,128);
    textures.set(key,tile);
    return tile;
  }
  function light(c,stop){
    const key=c+':'+stop;
    return textures.get(key)||texture(key,['#fff',c,c+'00'],stop);
  }
  function warm(id){
    for(const c of palettes[id]||[])light(c,.13);
    if(id==='oppenheimer')smoke.forEach((colors,i)=>texture(i,colors,.52,true));
  }
  function puff(x,y,r,i){
    const tile=textures.get(i)||texture(i,smoke[i],.52,true);
    ctx.drawImage(tile,x-r,y-r,2*r,2*r);
  }
  function flare(x,y,r,c){
    ctx.drawImage(light(c,.13),x-r,y-r,2*r,2*r);
  }
  function glow(x,y,r,c){
    ctx.drawImage(light(c,.26),x-r,y-r,2*r,2*r);
  }
  function star(x,y,r,c){
    stroke([[x-r,y],[x-r*.1,y-r*.13],[x,y-r*1.45],[x+r*.1,y-r*.13],[x+r,y],[x+r*.1,y+r*.13],[x,y+r*1.45],[x-r*.1,y+r*.13]],c,1,true);
  }
  function impact(age,c,r=155){
    if(age<0||age>.64)return;
    const p=age/.64,k=1-(1-p)**3;
    ctx.save();ctx.globalAlpha*=1-p;
    ellipse(0,0,r*k,r*k*.74,c,2+10*(1-p)**3);
    ellipse(0,0,r*k*.88,r*k*.65,'white',1.7);
    for(let j=0;j<28;j++){
      const a=2.4*j,l=k*r*(.48+(j%9)*.11);
      ctx.save();ctx.scale(1,.77);ctx.rotate(a);
      stroke([[l*.6,0],[l,-1-j%4],[l+18,0],[l,2]],j%3?c:'white',1,true);
      ctx.restore();
    }
    flare(0,0,100*(1-p)+2,c);ctx.restore();
  }
  function lightning(x,y,dx,dy,t,c){
    const pts=Array.from({length:18},(_,i)=>{
      const n=i/17,j=Math.sin(n*Math.PI)*Math.sin(19*i+Math.floor(t*22))*24;
      return [x+dx*n+j,y+dy*n+.3*j];
    });
    stroke(pts,c,8);stroke(pts,'#fff',2.8);
    for(let j=3;j<15;j+=4){
      const [a,b]=pts[j],s=j%3?1:-1;
      stroke([[a,b],[a+32*s,b+12],[a+18*s,b+23],[a+49*s,b+56]],c,2);
    }
  }
  function render(project,motion,online){
    for(const {u,id,point,t,end,dir} of live){
      const [c,h]=palettes[id],q=project(point,.35),p=sat(t/.58);
      const local=u.isPlayer,fade=sat((end-t)*3.4);
      ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
      ctx.globalAlpha=fade;
      if(local&&motion&&p<1){
        const v=ctx.createRadialGradient(q.x,q.y,60,q.x,q.y,610);
        v.addColorStop(0,'#05061700');v.addColorStop(1,'#040314af');
        ctx.save();ctx.globalAlpha*=1-p;ctx.fillStyle=v;ctx.fillRect(0,0,960,600);
        ctx.translate(q.x,q.y);
        for(let j=0;j<44;j++){
          ctx.rotate(2.4);
          const x=145+(j%8)*33+p*260;
          stroke([[x,0],[x+270,-1-j%5],[x+380,1]],j%5?c+'66':'#fff9',1,true);
        }
        ctx.restore();
      }
      ctx.translate(q.x,q.y);
      if(!motion)ctx.globalAlpha*=.72;
      if(id==='einstein'){
        const b=project({x:point.x+dir.dx*680,y:point.y+dir.dy*680},.35);
        ctx.rotate(Math.atan2(b.y-q.y,b.x-q.x));
        const reach=Math.hypot(b.x-q.x,b.y-q.y)*sat(t/.36);
        if(t<.55){
          for(let j=0;j<4;j++){
            const f=(j/4+t*4)%1;
            ellipse(reach*f,0,11+8*f,58+12*f,j%2?h:'#fff',3,0,1.7,4.6);
          }
          flare(reach,0,84,h);
          for(let j=0;j<16;j++){
            const x=reach*((j*.618+t*2)%1),y=(j%2?1:-1)*(50+j*2);
            stroke([[x-54,y],[x-13,y-3],[x,y]],j%3?c:'#fff',2);
          }
        }
        impact(t,c,119);
      }else if(id==='curie'){
        impact(t,c,310);
        const top=-132*sat(t*3.8);
        ctx.globalAlpha*=.84;
        for(let j=0;j<32;j++){
          const f=(j*.618+t*.57)%1,x=Math.cos(j*2.4+t)*f*173,y=top*f+Math.sin(j)*33;
          flare(x,y,9+j%7,c);
        }
        for(let j=0;j<3;j++){
          const r=75+39*j+16*Math.sin(t*3+j);
          ellipse(0,top+15*j,r,r*.22,j===1?'#fff':c,3,-.08,t*2+j,t*2+j+4.7);
        }
        ctx.translate(0,top);ctx.scale(.83,.83);
        for(let j=0;j<3;j++)ellipse(0,0,26,26,'#22471b',22,t,j*tau/3,j*tau/3+1.05);
        ellipse(0,0,6,6,'#22471b',9);
      }else if(id==='turing'){
        impact(t,c);impact(t-6,h,180);
        ctx.scale(1,.77);
        for(let j=0;j<16;j++){
          ctx.save();ctx.rotate(j*tau/16+t*.5);
          const l=71+Math.sin(t*5+j)*5;
          stroke([[l,0],[l+12,0],[l+18,7],[l+26,7]],j%3?c:h,2);
          ctx.fillStyle=j%3?c:h;ctx.fillRect(l+23,4,6,6);ctx.restore();
        }
        for(let j=0;j<6;j++){
          const a=t*1.5+j*tau/6;
          ellipse(0,0,66,66,h,3,a,0,.75);
          ctx.font='bold 13px monospace';ctx.fillStyle='#fff5bc';ctx.textAlign='center';
          ctx.fillText((j+Math.floor(6*t))%2?'01':'10',Math.cos(a)*77,Math.sin(a)*77-70);
        }
      }else if(id==='bohr'){
        const cycle=t%.5;
        for(let j=0;j<3;j++){
          const a=t*2+j*tau/3;
          ctx.save();ctx.rotate(a);
          ellipse(0,0,138,42,j===1?h:c,2,0,t*6,t*6+4.8);
          const x=138*Math.cos(6*t),y=42*Math.sin(6*t);
          flare(x,y,26,j===1?h:c);stroke([[x,y],[0,0]],c+'8d',2);ctx.restore();
        }
        flare(0,0,28+36*(1-cycle*2),h);impact(t-3,c,163);
      }else if(id==='newton'){
        if(t<.7){
          const y=-350*(1-(t/.7)**2);
          for(let j=-3;j<=3;j++)stroke([[j*17,y-170],[j*12,y-18]],j%2?c:h,3);
          flare(0,y,90,c);
          for(const side of [-1,1]){
            ctx.fillStyle='#ec3215';ctx.beginPath();ctx.ellipse(side*14,y,30,38,-side*.3,0,tau);ctx.fill();
          }
          stroke([[0,y-30],[7,y-55]],'#43210f',6);ellipse(-11,y-47,13,4,'#a6ff56',6,.3);
          star(-21,y-18,12,'#fff');
        }else{
          impact(t-.7,h,175);
          for(let i=0;i<11;i++){
            ctx.rotate(2.4);stroke([[0,0],[42,2],[56,15],[91,-9],[130+i%4*12,3]],'#361f24',6);
            stroke([[0,0],[42,2],[56,15],[91,-9],[130+i%4*12,3]],c,2);
          }
        }
      }else if(id==='darwin'){
        impact(t,c,116);
        const l=1+.15*Math.sin(8*t);
        ctx.scale(l,l);
        for(const side of [-1,1]){
          ctx.save();ctx.scale(side,1);
          for(let j=0;j<4;j++){
            const x=32+j*10,y=-46+j*21;
            stroke([[x,y+19],[x+2,y-10],[x+22,y-32],[x+7,y-3]],j%2?h:c,1,true);
          }
          ctx.restore();
        }
        if(t<.78)for(let j=0;j<3;j++)
          stroke([[-107+j*24,-136],[-17+j*23,-6],[42+j*24,72]],j===1?'#fff':h,7*(1-t));
      }else if(id==='hawking'){
        if(t<3){
          ctx.rotate(-.26);
          for(let j=0;j<26;j++){
            const a=j*2.4-t*3,r=(1-((j*.618+t*.72)%1))*145+35;
            star(Math.cos(a)*r,Math.sin(a)*r,3+j%5,j%3?c:h);
          }
          const r=54+9*Math.sin(t*5);
          for(let i=0;i<7;i++)ellipse(0,0,r+i*4,r+i*4,i%2?c:h,2,0,i+t*3,i+t*3+2.2);
          ctx.fillStyle='#090217c4';ctx.beginPath();ctx.arc(0,0,r,0,tau);ctx.fill();
          ellipse(0,0,r,r,'#fff2ee',3);
          for(let i=0;i<5;i++)ellipse(0,0,r*2+i*6,12+i*3,i%2?'#fff8bc':h,2.5,0,0,Math.PI);
        }else impact(t-3,c,214);
      }else if(id==='tesla'){
        const a=Math.floor(t*2)*2.4,x=110*Math.cos(a),y=68*Math.sin(a);
        if(t<3){
          lightning(x,y,30,-395,t,c);lightning(0,-16,x,y+16,t,c);
          if(u.coil){const g=project(u.coil,.6);lightning(0,-16,g.x-q.x,g.y-q.y+16,t,h);}
          flare(x,y,39,c);
        }
        impact(t-3,c,190);
      }else if(id==='schrodinger'){
        if(u.cat){
          const g=project(u.cat,.35),dx=g.x-q.x,dy=g.y-q.y;
          for(const side of [-1,1]){
            const pts=Array.from({length:32},(_,j)=>{
              const f=j/31;return [dx*f,dy*f+Math.sin(f*tau*2+t*6)*26*side];
            });
            stroke(pts,side===1?c:h,3);star(...pts[Math.floor(t*28)%32],12,'white');
          }
          ctx.translate(dx,dy);
        }
        const a=sat(1-t*.7);ctx.scale(1+a,1+a);ctx.translate(0,-35);
        stroke([[-27,0],[-32,-25],[-13,-16],[13,-16],[32,-25],[27,0],[14,13],[0,17],[-14,13],[-27,0]],'#211239bc',1,true);
        for(const side of [-1,1]){star(side*12,-4,7,c);for(let j=0;j<3;j++)stroke([[side*17,3],[side*42,j*6-4]],h,2);}
      }else if(id==='archimedes'){
        if(t<.7){
          const y=-40-126*Math.sin(Math.PI*t/.7);
          stroke([[-114,4],[-88,-53],[-62,4]],c,4);
          stroke([[-176,-106-y],[0,y+40]],c,13);
          stroke([[-176,-106-y],[0,y+40]],'white',3);
          flare(0,y,85,h);
          ctx.save();ctx.translate(0,y);ctx.rotate(t*3);
          ctx.fillStyle='#116da7';ctx.beginPath();ctx.arc(0,0,40,0,tau);ctx.fill();
          stroke([[-32,-17],[-15,-34],[6,-25],[1,-7],[-10,2],[-20,26],[-25,7]],h,1,true);
          stroke([[13,1],[33,-14],[36,8],[18,28],[8,13]],h,1,true);
          ellipse(0,0,40,40,h,3);ellipse(0,0,56,13,c,3);
          ctx.restore();
        }else{
          impact(t-.7,c,172);impact(t-.81,h,137);
          for(let i=0;i<12;i++){
            const a=i*tau/12,l=165*sat((t-.7)*3);
            star(l*Math.cos(a),l*.74*Math.sin(a),10,i%2?c:h);
          }
        }
      }else if(id==='galileo'){
        for(let j=0;j<5;j++){
          const age=t-(.45+j*.33),x=(j-2)*22;
          if(age<-.5||age>.31)continue;
          ctx.save();ctx.translate(x,0);
          if(age<0){
            const y=age*665;
            stroke([[y*.44,y],[y*.44-100,y-186],[y*.44-58,y-166]],'#ffc34aaf',1,true);
            star(y*.44,y,36,h);flare(y*.44,y,34,c);
          }else impact(age*2,c,101);
          ctx.restore();
        }
        ellipse(0,0,122,93,c,2);
        for(let j=0;j<8;j++)star(122*Math.cos(j*tau/8),93*Math.sin(j*tau/8),7,'#fff1a4');
      }else if(id==='mendeleev'){
        const cols=['#ff6a2b','#4de6ff','#ffe24d'];
        if(t<2){
          const pulse=Math.floor(t/.5),col=cols[pulse%3];
          // Volumetric emerald floor glow
          const bg=ctx.createRadialGradient(0,0,12,0,0,210);
          bg.addColorStop(0,col+'55');bg.addColorStop(.5,'#0fd68a28');bg.addColorStop(1,'#0000');
          ctx.save();ctx.scale(1,.72);ctx.fillStyle=bg;ctx.beginPath();ctx.arc(0,0,210,0,tau);ctx.fill();ctx.restore();
          // Tilted hologram periodic table grid with shimmering depth
          const s=.94+.05*Math.sin(t*10);
          ctx.save();ctx.scale(s,s*.68);
          for(let r=-2;r<=2;r++)for(let colI=-4;colI<=4;colI++){
            const x=colI*31,y=r*26,active=((colI+r+pulse+9)%3)===0,ec=cols[(colI+r+9)%3];
            const g=ctx.createLinearGradient(x-12,y-10,x+12,y+10);
            g.addColorStop(0,active?ec+'bb':'#0d363399');
            g.addColorStop(1,active?'#fff8':'#081b2199');
            ctx.fillStyle=g;ctx.fillRect(x-13,y-10,26,20);
            ctx.strokeStyle=active?'#fff':c;ctx.lineWidth=active?2:1;ctx.strokeRect(x-13,y-10,26,20);
          }
          ctx.restore();
          ellipse(0,0,182,126,c,2.5,t*.35);
          ellipse(0,0,152,104,h,1.4,-t*.5);
          flare(0,0,66+18*Math.sin(t*10),col);
          // 3 orbiting elemental cards tethered with live energy rays
          for(let j=0;j<3;j++){
            const a=t*2.9+j*tau/3,x=148*Math.cos(a),y=98*Math.sin(a)-14;
            stroke([[0,0],[x*.5,y*.5+Math.sin(t*18+j)*8],[x,y]],cols[j],3);
            stroke([[0,0],[x,y]],'#fff',1);
            ctx.save();ctx.translate(x,y);ctx.rotate(Math.sin(t*4+j)*.22);
            const cg=ctx.createLinearGradient(-12,-17,12,17);
            cg.addColorStop(0,'#fff');cg.addColorStop(.35,cols[j]);cg.addColorStop(1,'#0d1e2b');
            ctx.fillStyle=cg;ctx.fillRect(-12,-17,24,34);
            ctx.strokeStyle=h;ctx.lineWidth=2;ctx.strokeRect(-12,-17,24,34);
            ctx.restore();
          }
        }else{
          const ft=t-2;
          impact(ft,'#ff6a2b',210);impact(ft-.12,'#4de6ff',170);impact(ft-.24,'#ffe24d',140);
          // Elemental crystal shards & lightning arcs on detonation
          for(let j=0;j<6;j++){
            const a=j*tau/6+ft*.8,len=195*sat(ft*2.6);
            lightning(0,0,Math.cos(a)*len,Math.sin(a)*len*.72,t,'#ffe24d');
          }
          for(let j=0;j<16;j++){
            const a=j*2.4,d=215*sat(ft*2.2),px=Math.cos(a)*d,py=Math.sin(a)*d*.7;
            star(px,py,9*(1-sat(ft)),cols[j%3]);
          }
        }
      }else if(id==='heisenberg'){
        // Overlapping monochrome glitch rings
        for(let j=0;j<3;j++){
          const offX=Math.sin(t*37+j*2)*6,offY=Math.cos(t*29+j)*4;
          ellipse(offX,offY,105+j*24,72+j*16,j%2?'#f4f4ff88':c,j===1?1.5:2.5,t*3+j);
        }
        // Time-sliced crescent slash arcs matching 0.22s phantom strikes
        for(let j=0;j<3;j++){
          const st=t-j*.22;if(st<0||st>.42)continue;
          const sp=st/.42,a=j*tau/3-.4;
          ctx.save();ctx.rotate(a);ctx.globalAlpha*=(1-sp);
          const r=92+sp*24;
          ctx.strokeStyle='#0d0718';ctx.lineWidth=22*(1-sp)+4;
          ctx.beginPath();ctx.arc(0,0,r,-1.1,1.1);ctx.stroke();
          ctx.strokeStyle=c;ctx.lineWidth=12*(1-sp)+2;
          ctx.beginPath();ctx.arc(0,0,r,-1.05,1.05);ctx.stroke();
          ctx.strokeStyle='#fff';ctx.lineWidth=4*(1-sp)+1;
          ctx.beginPath();ctx.arc(0,0,r+2,-.95,.95);ctx.stroke();
          flare(r,0,46*(1-sp),c);
          ctx.restore();
        }
        impact(t-.22,c,155);
      }else if(id==='pasteur'){
        const k=1-(1-sat(t/1.6))**3,fadeC=sat((end-t)*1.6);
        ctx.save();ctx.globalAlpha*=fadeC;
        // Soft rising sanctuary light pillar
        const colG=ctx.createLinearGradient(0,-240,0,20);
        colG.addColorStop(0,'#34f5c500');colG.addColorStop(.55,'#34f5c538');colG.addColorStop(1,'#f0fffb66');
        ctx.fillStyle=colG;ctx.fillRect(-130*k,-240,260*k,255);
        // Floor healing glow
        const fg=ctx.createRadialGradient(0,0,10,0,0,265*k);
        fg.addColorStop(0,'#f0fffb99');fg.addColorStop(.45,'#34f5c555');fg.addColorStop(1,'#34f5c500');
        ctx.save();ctx.scale(1,.72);ctx.fillStyle=fg;ctx.beginPath();ctx.arc(0,0,265*k,0,tau);ctx.fill();ctx.restore();
        ellipse(0,0,265*k,190*k,c,3.5);
        ellipse(0,0,215*k,154*k,h,1.8);
        // Double-helix life ribbons ascending
        for(const s of [-1,1]){
          const pts=Array.from({length:24},(_,i)=>{
            const f=i/23,a=f*tau*2-t*4+(s<0?Math.PI:0);
            return [Math.cos(a)*(85+28*f),-f*195+Math.sin(a)*20];
          });
          stroke(pts,s>0?c:h,3.5);
        }
        // Glossy volumetric healing orbs floating upward
        const orbCols=['#34f5c5','#ffd85e','#6be8ff'];
        for(let j=0;j<16;j++){
          const f=(j*.17+t*.55)%1,a=j*2.4+t*.9,rad=60+(j%5)*32;
          const ox=Math.cos(a)*rad,oy=-f*210+Math.sin(a)*rad*.35,or=5+(j%4)*3.5;
          const og=ctx.createRadialGradient(ox-or*.3,oy-or*.3,1,ox,oy,or);
          og.addColorStop(0,'#fff');og.addColorStop(.45,orbCols[j%3]+'cc');og.addColorStop(1,orbCols[j%3]+'00');
          ctx.fillStyle=og;ctx.beginPath();ctx.arc(ox,oy,or,0,tau);ctx.fill();
        }
        ctx.restore();
      }else if(id==='faraday'){
        for(let j=0;j<8;j++){
          const a=t*6+j*tau/8;
          ellipse(0,-j*10,164,94,h,3,0,a,a+4);
          if(j%2===0)lightning(0,-40,165*Math.cos(a),94*Math.sin(a),t,c);
        }
        impact(t-3,c,200);
      }else if(id==='lovelace'){
        for(let i=0;i<3;i++){
          ctx.save();ctx.translate((i-1)*70,-65+18*Math.sin(t*5+i));ctx.rotate((i-1)*.24);
          ctx.fillStyle='#621835';ctx.fillRect(-27,-39,54,78);
          ctx.strokeStyle=h;ctx.strokeRect(-27,-39,54,78);
          for(let j=0;j<12;j++)star(-14+j%3*14,-24+16*Math.floor(j/3),4,j%2?c:h);
          impact(t-i*.35,h,65);ctx.restore();
        }
      }else if(id==='alhazen'){
        for(let i=0;i<7;i++)ellipse(0,0,40+90*t,16+55*t,['#ff6363','#ffa954','#fffe91','#68ff85','#63eaff','#719aff','#d692ff'][i],3,i*.45+t);
        flare(0,0,62,h);
      }else if(id==='mendel'){
        for(let i=0;i<20;i++){
          const y=-i*9*sat(t*2),x=45*Math.cos(t*4+i*.45);
          stroke([[x,y],[-x,y]],h,2);
          flare(x,y,17,c);flare(-x,y,15,h);
        }
        impact(t-.35,c,195);
      }else if(id==='jang'){
        for(let i=0;i<3;i++){
          ellipse(0,-42,112,47,h,3,t+i);
          impact(t-.5-i*.56,c,103+52*i);
        }
        stroke([[-38,-22],[-24,-40],[-17,-80],[0,-92],[17,-80],[24,-40],[38,-22],[-38,-22]],h,5);
        star(0,-18,14,c);
      }else if(id==='oppenheimer'){
        if(t<1.2){
          const p=t/1.2;
          ctx.save();ctx.setTransform(1,0,0,1,0,0);
          ctx.fillStyle=`rgba(6,6,10,${0.62*p})`;ctx.fillRect(0,0,960,600);
          ctx.restore();
          ellipse(0,0,245*(1-p)+18,176*(1-p)+13,h,2.2);
          ellipse(0,0,200*(1-p)+10,144*(1-p)+7,c,1.6);
          flare(0,0,22+86*p,p>.75?h:c);
        }else{
          const ft=t-1.2,rise=1-Math.pow(1-sat(ft/1.05),3),cloudAlpha=sat((end-t)*1.6);
          // Blinding initial thermal flash
          if(ft<.32){
            ctx.save();ctx.setTransform(1,0,0,1,0,0);
            ctx.fillStyle=`rgba(255,250,240,${Math.pow(1-ft/.32,1.6)})`;ctx.fillRect(0,0,960,600);
            ctx.restore();
          }
          ctx.save();ctx.globalAlpha*=cloudAlpha;
          // 1) Ground Mach-stem dust skirt
          const dustR=215*(.25+.75*sat(ft/.75));
          ctx.save();ctx.scale(1,.36);
          for(let i=0;i<14;i++){
            const a=i*tau/14+ft*.25,px=Math.cos(a)*dustR*.78,py=Math.sin(a)*dustR*.55;
            puff(px,py,52+14*(i%3),0);
          }
          ctx.restore();
          // 2) Rising volumetric stem column (dark outer smoke + incandescent inner core)
          const stemH=185*rise;
          for(let i=0;i<10;i++){
            const f=i/9,y=-f*stemH,w=26+36*(1-f)*(1-f)+14*f*f;
            const sw=Math.sin(i*1.9+ft*2.4)*9;
            puff(sw-10,y,w*1.12,1);
            puff(sw+10,y,w*1.05,2);
            puff(sw,y,w*.78,3);
          }
          // 3) Wilson condensation vapor rings wrapping the stem
          for(const [hf,rr] of [[.38,98],[.62,132]]){
            const ra=sat((ft-.18)*2.5)*sat(1-ft*1.1);
            if(ra>0){
              ctx.save();ctx.globalAlpha*=.68*ra;
              ellipse(0,-stemH*hf,rr*(.65+.55*sat(ft/1.1)),rr*.17,'#f8fbff',12);
              ellipse(0,-stemH*hf,rr*(.65+.55*sat(ft/1.1)),rr*.17,'#ffffff',4);
              ctx.restore();
            }
          }
          // 4) Toroidal volumetric mushroom cap (dark underbelly -> amber fire -> blinding crest)
          const capY=-stemH-12,capW=155*(.28+.72*rise),capH=72*(.3+.7*rise);
          // Shadow underbelly skirt
          for(let i=0;i<14;i++){
            const a=i*tau/14,px=Math.cos(a)*capW*.76,py=capY+20+Math.sin(a)*capH*.26;
            puff(px,py,38+12*(i%3),4);
          }
          // Mid incandescent fire billows
          for(let i=0;i<12;i++){
            const a=i*tau/12+.2,px=Math.cos(a)*capW*.62,py=capY-4+Math.sin(a)*capH*.32;
            puff(px,py,46+14*(i%2),5);
          }
          // Top blinding dome crest
          for(let i=0;i<9;i++){
            const f=(i-4)/4,px=f*capW*.56,py=capY-capH*.34+f*f*22;
            puff(px,py,48-Math.abs(f)*14,6);
          }
          // 5) Rising hot ash & embers
          for(let i=0;i<24;i++){
            const a=i*2.4,d=capW*(.35+.95*((i*.38+ft*.55)%1));
            const ex=Math.cos(a)*d,ey=capY-ft*38+Math.sin(a)*capH*.8+(i%5)*14;
            ctx.fillStyle=i%3?'#ffb347':'#fff4cc';
            ctx.fillRect(ex,ey,3,3);
          }
          ctx.restore();
          impact(ft,h,265);impact(ft-.1,c,220);
        }
      }
      ctx.restore();
    }
  }
  return {begin,render,tick,palettes,warm,glow,reset(){live.length=0;}};
};
