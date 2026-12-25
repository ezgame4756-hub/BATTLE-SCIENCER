// Finisher effects use simulation time. Cut-ins and hit-stop never advance them.
window.createFinales=function(ctx){
  const live=[],tau=Math.PI*2;
  const palettes={
    einstein:['#b34cff','#ff9efa'],curie:['#9cff32','#f2ff99'],turing:['#ff309a','#ffcb67'],
    bohr:['#35dfff','#ffcc4b'],newton:['#ff721d','#ffe782'],darwin:['#96ff42','#ff9334'],
    hawking:['#9b50ff','#ff993d'],tesla:['#16eaff','#b9fcff'],schrodinger:['#ff54cb','#7d58ff'],archimedes:[window.academy.archimedes[3],'#ffe2ae'],galileo:['#ffbf26','#fff1a6'],mendeleev:['#0fd68a','#e8eff5'],
    heisenberg:['#b84dff','#f2f2ff'],pasteur:['#34f5c5','#f0fffb'],oppenheimer:['#ff6a1a','#fff7eb']
  };
  const durations={einstein:.82,curie:1.95,turing:6.55,bohr:3.4,newton:1.52,darwin:6,
    hawking:3.7,tesla:3.35,schrodinger:5,archimedes:1.45,galileo:2.46,mendeleev:2.6,
    heisenberg:1.2,pasteur:2.2,oppenheimer:2.5};
  const sat=x=>Math.max(0,Math.min(1,x));
  function begin(u,fields){
    const id=u.character;
    const target=fields.find(f=>f.u===u&&f.life===f.duration&&
      (f.kind==='trinity'||f.kind==='periodic'||f.kind==='lever'||f.kind==='hole'||f.kind==='apple'||f.kind==='meteor'||(f.kind==='orbit'&&!f.follow)));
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
  function flare(x,y,r,c){
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'#fff');g.addColorStop(.13,c);g.addColorStop(1,c+'00');
    ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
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
      ctx.globalAlpha=fade*(online&&!local?.58:1);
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
          const pulse=Math.floor(t/.5);
          const col=cols[pulse%3];
          const s=.92+.08*Math.sin(t*12);
          ctx.save();ctx.scale(s,s*.72);
          for(let r=-2;r<=2;r++)for(let colI=-4;colI<=4;colI++){
            const x=colI*30,y=r*26;
            const active=((colI+r+pulse)%3)===0;
            ctx.fillStyle=active?col+'66':'#0c2a2a88';
            ctx.strokeStyle=active?h:c;ctx.lineWidth=active?2.4:1.3;
            ctx.fillRect(x-12,y-10,24,20);ctx.strokeRect(x-12,y-10,24,20);
          }
          ctx.restore();
          ellipse(0,0,175,126,c,3,t*.4);
          flare(0,0,58+24*Math.sin(t*10),col);
          for(let j=0;j<3;j++){
            const a=t*2.8+j*tau/3,x=145*Math.cos(a),y=98*Math.sin(a);
            ctx.save();ctx.translate(x,y);ctx.rotate(a+.4);
            ctx.fillStyle=cols[j];ctx.fillRect(-10,-14,20,28);
            ctx.strokeStyle=h;ctx.lineWidth=2;ctx.strokeRect(-10,-14,20,28);
            ctx.restore();
          }
        }else{
          impact(t-2,c,205);impact(t-2.08,'#ff6a2b',155);impact(t-2.16,'#4de6ff',125);impact(t-2.24,'#ffe24d',95);
        }
      }else if(id==='heisenberg'){
        for(let j=0;j<3;j++){
          const a=j*tau/3+t*6,x=Math.cos(a)*88*(1-t*.5),y=Math.sin(a)*58*(1-t*.5);
          stroke([[x-36,y-18],[x,y],[x+36,y+18]],j%2?h:c,4*(1-t*.4));
          ellipse(x,y,18,18,c,2);
        }
        impact(t-.35,c,140);
      }else if(id==='pasteur'){
        const k=1-(1-sat(t/1.8))**3;
        ellipse(0,0,280*k,200*k,c,4);
        ellipse(0,0,240*k,170*k,h,2.2);
        for(let j=0;j<10;j++){
          const a=j*tau/10+t*1.2,l=120+40*Math.sin(t*3+j);
          star(Math.cos(a)*l,Math.sin(a)*l*.72-t*24,9,j%2?h:c);
        }
        flare(0,-20,90*(1-sat(t/1.4)),c);
      }else if(id==='oppenheimer'){
        if(t<1.2){
          const p=t/1.2;
          ctx.save();ctx.setTransform(1,0,0,1,0,0);
          ctx.fillStyle=`rgba(10,10,14,${0.55*p})`;ctx.fillRect(0,0,960,600);
          ctx.restore();
          ellipse(0,0,240*(1-p)+20,175*(1-p)+14,h,2.5);
          flare(0,0,20+80*p,p>.75?h:c);
        }else{
          const ft=t-1.2,rise=sat(ft/.9);
          if(ft<.26){
            ctx.save();ctx.setTransform(1,0,0,1,0,0);
            ctx.fillStyle=`rgba(255,250,240,${1-ft/.26})`;ctx.fillRect(0,0,960,600);
            ctx.restore();
          }
          // Mushroom cloud silhouette rising over ground zero
          const cloudAlpha=sat((end-t)*1.8)*.88;
          ctx.save();ctx.globalAlpha*=cloudAlpha;
          const stemH=155*rise,capW=135*(.3+.7*rise),capH=68*(.35+.65*rise);
          ctx.fillStyle='#2b1b18';ctx.beginPath();ctx.moveTo(-36,6);ctx.quadraticCurveTo(-18,-stemH*.5,-24,-stemH);ctx.lineTo(24,-stemH);ctx.quadraticCurveTo(18,-stemH*.5,36,6);ctx.closePath();ctx.fill();
          ctx.fillStyle='#ff6a1a';ctx.beginPath();ctx.ellipse(0,-stemH,capW,capH,0,0,tau);ctx.fill();
          ctx.fillStyle='#fff3dc';ctx.beginPath();ctx.ellipse(0,-stemH-8,capW*.72,capH*.55,0,0,tau);ctx.fill();
          ellipse(0,-stemH*.45,capW*.9,capH*.26,'#fff7eb',3);
          ctx.restore();
          impact(ft,h,265);impact(ft-.08,c,215);impact(ft-.16,'#181214',145);
        }
      }
      ctx.restore();
    }
  }
  return {begin,render,tick,palettes,reset(){live.length=0;}};
};
