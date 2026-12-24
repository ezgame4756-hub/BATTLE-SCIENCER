(() => {
  'use strict';
  const canvas = document.querySelector('#game'), ctx = canvas.getContext('2d');
  const ui = Object.fromEntries(['hp','hpbar','energy','energybar','basic','buff','field','ultimate','overlay','result','result-detail'].map(id => [id, document.getElementById(id)]));
  const W = canvas.width, H = canvas.height, keys = new Set();
  const fighterArt = new Image();
  fighterArt.src = 'assets/einstein-fighter.png';
  const motionFrames = Object.fromEntries(Object.entries({idle:4,run:6,photon:4,punch:5}).map(([name,count]) => [name,Array.from({length:8},(_,direction)=>Array.from({length:count},(_,i)=>{const image=new Image();image.src=`assets/einstein-motion/${name}-${direction}-${i}.png`;return image;}))]));
  const title = document.querySelector('#title-screen');
  document.querySelector('#start-game').onclick = () => { title.classList.add('closed'); document.querySelector('main').inert=false; reset(); }; 
  const walls = [{x:350,y:130,w:42,h:155},{x:568,y:315,w:42,h:155},{x:455,y:255,w:50,h:90}];
  const config = {hp:1000, speed:180, shotSpeed:490, shotDamage:25, shotInterval:.42, buffDuration:4, buffCooldown:12, fieldDuration:3, fieldCooldown:14, ultimateCharge:10, punchDamage:225, punchRange:680, punchWindup:1};
  let selectedCharacter="einstein",onlineMode=false,matchMode='1v1',units=[],punches=[];
  let player, enemy, bullets, fields, gases, punch, particles, ended, last, elapsed;
  const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
  const length = (x,y) => Math.hypot(x,y) || 1;
  let hits=[],explosions=[],pendingCurie=false,freeze=0,paused=false;
  const pause=document.querySelector('#pause'),pauseMenu=document.querySelector('#pause-menu');
  function toggle(){
    if(ended||!title.classList.contains('closed'))return;
    paused=!paused;keys.clear();
    pauseMenu.classList.toggle('hidden',!paused);
  }
  pause.onclick=toggle;
  window.addEventListener('keydown',e=>{if(e.code==='Escape'&&!e.repeat)toggle()});
  function impact(unit,damage,big=false){
    unit.hitAt=elapsed;hits.push({x:unit.x,y:unit.y,damage,big,t:0,color:unit===player?'#ff7668':(unit.character||selectedCharacter)==='curie'?'#8cff72':big?'#ffcf43':'#65faff'});
    freeze=big?.085:.026;
    sound(1);
  }
  function createUnit(opts){
    return {id:opts.id||'local',name:opts.name||'',character:opts.character||'einstein',team:opts.team??0,isPlayer:!!opts.isPlayer,isBot:!!opts.isBot,x:opts.x??155,y:opts.y??300,tx:opts.x??155,ty:opts.y??300,r:opts.r??17,hp:opts.hp??config.hp,maxHp:opts.maxHp??config.hp,dx:opts.dx??1,dy:0,shot:opts.shot??0,buff:0,buffCd:0,fieldCd:0,energy:100,vx:0,vy:0,walk:0,trail:[],animation:'',animationTime:0,marks:0,markTime:0,move:0,strafe:1,punch:null,pendingCurie:false};
  }
  function reset(onlineRoster=null){
    if(paused)toggle();intro=0;pendingCurie=false;explosions=[];punches=[];canvas.style.transform="";
    if(Array.isArray(onlineRoster)&&onlineRoster.length){
      onlineMode=true;
      const myId=window.battleNet?.state.myId||'local';
      const counts=[0,0];
      units=onlineRoster.map(m=>{
        const idx=counts[m.team]++;
        const ySlots=[300,180,420];
        const x=m.team===0?155:805,y=ySlots[idx%3];
        return createUnit({id:m.id,name:m.name,character:m.character||'einstein',team:m.team,isPlayer:m.id===myId,x,y,dx:m.team===0?1:-1,hp:config.hp,maxHp:config.hp});
      });
      player=units.find(u=>u.isPlayer)||units[0];
      enemy=units.find(u=>u.team!==player.team)||units[1]||player;
      selectedCharacter=player.character;
      if(window.battle3D)window.battle3D.selectCharacter(selectedCharacter);
      updateSkills();
    }else{
      onlineMode=false;
      player=createUnit({id:'player',name:nickname,character:selectedCharacter,team:0,isPlayer:true,x:155,y:300,dx:1,hp:config.hp,maxHp:config.hp});
      enemy=createUnit({id:'bot',name:'훈련 상대',character:'bot',team:1,isBot:true,x:805,y:300,r:18,dx:-1,hp:99999,maxHp:99999,shot:1.2});
      units=[player,enemy];
    }
    bullets=[]; fields=[]; gases=[]; punch=null; hits=[];freeze=0;particles=[]; ended=false; elapsed=0; keys.clear(); ui.overlay.classList.add('hidden');
  }
  function circleRect(x,y,r,rect){const nx=clamp(x,rect.x,rect.x+rect.w),ny=clamp(y,rect.y,rect.y+rect.h);return (x-nx)**2+(y-ny)**2<r*r;}
  function move(unit,dx,dy){let x=clamp(unit.x+dx,unit.r,W-unit.r), y=clamp(unit.y+dy,unit.r,H-unit.r);if(!walls.some(w=>circleRect(x,unit.y,unit.r,w)))unit.x=x;if(!walls.some(w=>circleRect(unit.x,y,unit.r,w)))unit.y=y;}
  // Distance from an origin to the first wall on a ray, in game coordinates.
  function wallDistance(x,y,dx,dy,maxDistance){
    let closest=maxDistance;
    for(const wall of walls){
      let near=0,far=closest;
      for(const [origin,direction,min,max] of [[x,dx,wall.x,wall.x+wall.w],[y,dy,wall.y,wall.y+wall.h]]){
        if(Math.abs(direction)<1e-9){if(origin<min||origin>max){near=Infinity;break;}continue;}
        let a=(min-origin)/direction,b=(max-origin)/direction;if(a>b)[a,b]=[b,a];
        near=Math.max(near,a);far=Math.min(far,b);if(near>far)break;
      }
      if(near<=far&&far>=0&&near<closest)closest=Math.max(0,near);
    }
    return closest;
  }
  function visibleFrom(x,y,target){const dx=target.x-x,dy=target.y-y,d=Math.hypot(dx,dy);return d<1e-9||wallDistance(x,y,dx/d,dy/d,d)>=d-1e-6;}
  function gasPolygon(gas){
    const center=Math.atan2(gas.dy,gas.dx),half=gas.circle?Math.PI:gas.halfAngle;
    const angles=Array.from({length:gas.circle?97:49},(_,i)=>-half+i*2*half/(gas.circle?96:48));
    for(const wall of walls)for(const x of [wall.x,wall.x+wall.w])for(const y of [wall.y,wall.y+wall.h]){
      let angle=Math.atan2(y-gas.y,x-gas.x)-center;angle=Math.atan2(Math.sin(angle),Math.cos(angle));
      for(const offset of [-.0001,0,.0001])if(angle+offset>=-half&&angle+offset<=half)angles.push(angle+offset);
    }
    angles.sort((a,b)=>a-b);
    return angles.map(a=>{const t=center+a,dx=Math.cos(t),dy=Math.sin(t),d=wallDistance(gas.x,gas.y,dx,dy,gas.range);return {x:gas.x+dx*d,y:gas.y+dy*d};});
  }
  function addGas(gas){gas.polygon=gasPolygon(gas);gases.push(gas);}
  function aim(unit, candidates){let nearest=null,best=Infinity;for(const target of candidates){if(target.hp<=0)continue;const x=target.x-unit.x,y=target.y-unit.y,d=Math.hypot(x,y);if(d>0&&x*unit.dx+y*unit.dy>0&&d<best){nearest=target;best=d;}}return nearest?{dx:(nearest.x-unit.x)/best,dy:(nearest.y-unit.y)/best,target:nearest}:{dx:unit.dx,dy:unit.dy,target:null};}
  const enemiesOf=unit=>units.filter(u=>u.team!==unit.team&&u.hp>0);
  const canResolveDamage=()=>!onlineMode||Boolean(window.battleNet?.state.isHost);
  function applyDamage(target,damage,big=false,marksDelta=0,resetMarks=false){
    if(!canResolveDamage())return;
    target.hp=Math.max(0,target.hp-damage);
    if(resetMarks){target.marks=0;target.markTime=0;}
    else if(marksDelta){target.marks=Math.min(10,target.marks+marksDelta);target.markTime=6;}
    impact(target,damage,big);
    if(onlineMode&&window.battleNet)window.battleNet.sendHit({targetId:target.id,hp:target.hp,marks:target.marks,markTime:target.markTime,damage,big});
  }
  function fire(unit, hostile=false){
    const char=unit.character||selectedCharacter;
    const targets=enemiesOf(unit);
    if(!hostile&&char==='curie'){
      const direction=aim(unit,targets);sound(0);
      addGas({owner:unit,team:unit.team,x:unit.x,y:unit.y,dx:direction.dx,dy:direction.dy,age:0,range:230,halfAngle:Math.PI/6,entered:new Set(),tick:0});
      unit.shot=.7;unit.animation='photon';unit.animationTime=.3;return;
    }
    const boost=!hostile&&unit.buff>0, direction=hostile?unit:aim(unit,targets);if(!hostile)sound(0);bullets.push({owner:unit,team:unit.team,curie:!hostile&&char==='curie',boost,x:unit.x+direction.dx*(unit.r+5),y:unit.y+direction.dy*(unit.r+5),dx:direction.dx,dy:direction.dy,speed:hostile?300:config.shotSpeed*(boost?1.2:1),damage:hostile?10:config.shotDamage*(boost?1.15:1),hostile,life:2.2});unit.shot=hostile?1.05:config.shotInterval*(boost?.8:1);if(!hostile&&unit.animation!=='punch'){unit.animation='photon';unit.animationTime=.3;}}
  function gasDamage(attacker,target){
    const damage=20;
    applyDamage(target,damage,false,1,false);
    if(attacker)attacker.energy=clamp(attacker.energy+config.ultimateCharge,0,100);
    burst(target.x,target.y,'#9bff76');
  }
  function detonate(target,multiplier,ultimate=false){
    if(target.marks<=0)return;
    explosions.push({x:target.x,y:target.y,t:0,ultimate});
    const damage=target.marks*multiplier;
    applyDamage(target,damage,true,0,true);
    burst(target.x,target.y,'#83ff71');
  }
  function curieAction(unit,code){
    const targets=enemiesOf(unit);
    if(code==='Numpad8'){if(unit.buffCd<=0){unit.buffCd=8;unit.cast='field';unit.castAt=elapsed;sound(0);addGas({owner:unit,team:unit.team,x:unit.x,y:unit.y,dx:1,dy:0,age:0,range:300,halfAngle:Math.PI,circle:true,entered:new Set(),tick:0});return true;}return false;}
    if(code==='Numpad9'){if(unit.fieldCd<=0){unit.fieldCd=10;unit.cast='field';unit.castAt=elapsed;const target=aim(unit,targets).target;if(target&&Math.hypot(target.x-unit.x,target.y-unit.y)<500&&visibleFrom(unit.x,unit.y,target))detonate(target,35);return true;}return false;}
    if(code==='Numpad6'){if(unit.energy>=100&&!unit.pendingCurie){unit.energy=0;unit.cast='boost';unit.castAt=elapsed;unit.pendingCurie=true;if(unit===player){pendingCurie=true;intro=sceneOn.checked?1.15:0;if(!intro)releaseCurie(unit);}else{releaseCurie(unit);}return true;}return false;}
    return false;
  }
  function releaseCurie(unit=player){
    if(!unit.pendingCurie)return;unit.pendingCurie=false;if(unit===player)pendingCurie=false;sound(2);
    explosions.push({x:unit.x,y:unit.y,t:0,ultimate:true,area:true});
    for(const t of enemiesOf(unit)){
      if(Math.hypot(t.x-unit.x,t.y-unit.y)<360){
        if(canResolveDamage())t.marks=Math.min(10,t.marks+2);
        detonate(t,55,true);
      }
    }
  }
  function performAction(unit,code,remote=false){
    const char=unit.character||selectedCharacter;
    let triggered=false;
    if(char==='curie'){triggered=curieAction(unit,code);}
    else{
      if(code==='Numpad8'&&unit.buffCd<=0){unit.cast='boost';unit.castAt=elapsed;unit.buff=config.buffDuration;unit.buffCd=config.buffCooldown;triggered=true;}
      if(code==='Numpad9'&&unit.fieldCd<=0){unit.cast='field';unit.castAt=elapsed;fields.push({owner:unit,team:unit.team,start:elapsed,x:unit.x,y:unit.y,r:115,life:config.fieldDuration});unit.fieldCd=config.fieldCooldown;triggered=true;}
      if(code==='Numpad6'&&unit.energy>=100&&!unit.punch){const direction=aim(unit,enemiesOf(unit));if(unit===player)intro=0;unit.energy=0;unit.animation='punch';unit.animationTime=1.55;const p={owner:unit,team:unit.team,x:unit.x,y:unit.y,dx:direction.dx,dy:direction.dy,windup:config.punchWindup,life:.55,hit:new Set()};unit.punch=p;punches.push(p);if(unit===player)punch=p;triggered=true;}
    }
    if(triggered&&!remote&&unit===player&&onlineMode&&window.battleNet){
      window.battleNet.sendAction(code,{x:Math.round(unit.x),y:Math.round(unit.y),dx:unit.dx,dy:unit.dy});
    }
  }
  function action(code){if(ended||paused||intro||!title.classList.contains("closed"))return;performAction(player,code,false);}
  window.addEventListener('keydown',e=>{
    if(!title.classList.contains('closed')||paused||e.ctrlKey||e.metaKey||e.altKey)return;
    const code=base[layout.indexOf(e.code)];
    if(!code)return;
    e.preventDefault();if(!e.repeat)action(code);keys.add(code);
  });
  window.addEventListener('keyup',e=>keys.delete(base[layout.indexOf(e.code)]));window.addEventListener('blur',()=>keys.clear());
  document.querySelector('#restart').onclick=reset;document.querySelector('#again').onclick=reset;
  function burst(x,y,color){for(let i=0;i<9;i++){const a=Math.random()*Math.PI*2,s=25+Math.random()*90;particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.35,color});}}
  function finish(win){ended=true;keys.clear();ui.result.textContent=win?'실험 성공!':'다시 도전!';ui['result-detail'].textContent=win?'훈련 상대를 쓰러뜨렸어요.':'훈련 상대에게 쓰러졌어요.';ui.overlay.classList.remove('hidden');}
  function update(dt){
    if(ended||!title.classList.contains('closed'))return;elapsed+=dt;
    const smoothing=1-Math.exp(-14*dt);
    for(const u of units){
      u.animationTime=Math.max(0,u.animationTime-dt);if(!u.animationTime)u.animation='';
      if(u.markTime>0){u.markTime=Math.max(0,u.markTime-dt);if(!u.markTime)u.marks=0;}
      for(const key of ['shot','buff','buffCd','fieldCd'])u[key]=Math.max(0,u[key]-dt);
      if(u.hp<=0){u.vx=u.vy=0;continue;}
      if(u.isPlayer){
        let mx=(keys.has('KeyD')?1:0)-(keys.has('KeyA')?1:0),my=(keys.has('KeyS')?1:0)-(keys.has('KeyW')?1:0);
        if(u.punch){mx=my=0;u.vx=u.vy=0;}if(mx||my){const n=length(mx,my);u.dx=mx/n;u.dy=my/n;}
        const targetX=mx?mx/length(mx,my)*config.speed:0,targetY=my?my/length(mx,my)*config.speed:0;
        u.vx+=(targetX-u.vx)*smoothing;u.vy+=(targetY-u.vy)*smoothing;move(u,u.vx*dt,u.vy*dt);u.walk+=Math.hypot(u.vx,u.vy)*dt*.065;
        if(onlineMode&&window.battleNet)window.battleNet.sendMove(u);
        if(!u.punch&&keys.has('Numpad7')&&u.shot<=0){
          fire(u);
          if(onlineMode&&window.battleNet)window.battleNet.sendAction('Numpad7',{x:Math.round(u.x),y:Math.round(u.y),dx:u.dx,dy:u.dy});
        }
      }else if(u.isBot){
        const ex=player.x-u.x,ey=player.y-u.y,dist=length(ex,ey);u.dx=ex/dist;u.dy=ey/dist;u.move-=dt;if(u.move<=0){u.strafe=Math.random()<.5?-1:1;u.move=1.2+Math.random()*1.4;}
        let speed=95*(fields.some(f=>f.team!==u.team&&Math.hypot(u.x-f.x,u.y-f.y)<f.r)?.75:1), radial=dist>410?1:dist<240?-1:0;move(u,(u.dx*radial-u.dy*.5*u.strafe)*speed*dt,(u.dy*radial+u.dx*.5*u.strafe)*speed*dt);if(u.shot<=0)fire(u,true);
      }else{
        u.x+=(u.tx-u.x)*smoothing;u.y+=(u.ty-u.y)*smoothing;
        u.walk+=Math.hypot(u.vx,u.vy)*dt*.065;
      }
      if(u.buff>0){
        u.trail.push({x:u.x,y:u.y,t:elapsed});
        u.trail=u.trail.filter(v=>elapsed-v.t<.25);
      }else u.trail.length=0;
    }
    for(const gas of gases){
      gas.age=Math.min(2,gas.age+dt);
      const tick=Math.min(2,Math.floor(gas.age+1e-9));
      for(const target of units){
        if(target.team===gas.team||target.hp<=0)continue;
        const x=target.x-gas.x,y=target.y-gas.y,d=Math.hypot(x,y);
        const inside=d<=gas.range+target.r&&visibleFrom(gas.x,gas.y,target)&&(gas.circle||d<=target.r||(x*gas.dx+y*gas.dy)/d>=Math.cos(gas.halfAngle));
        let first=false;
        if(inside&&!gas.entered.has(target)){gas.entered.add(target);first=true;gasDamage(gas.owner,target);}
        if(inside&&!first&&tick>gas.tick)gasDamage(gas.owner,target);
      }
      gas.tick=tick;
    }
    gases=gases.filter(g=>g.age<2);
    fields.forEach(f=>f.life-=dt);fields=fields.filter(f=>f.life>0);
    for(const b of bullets){
      const slow=fields.some(f=>f.team!==b.team&&Math.hypot(b.x-f.x,b.y-f.y)<f.r)?.65:1;
      b.x+=b.dx*b.speed*slow*dt;b.y+=b.dy*b.speed*slow*dt;b.life-=dt;
      if(b.x<0||b.x>W||b.y<0||b.y>H||walls.some(w=>circleRect(b.x,b.y,4,w))){b.life=0;continue;}
      for(const target of units){
        if(target.team===b.team||target.hp<=0)continue;
        if(Math.hypot(b.x-target.x,b.y-target.y)<target.r+4){
          applyDamage(target,b.damage,false,!b.hostile&&(b.owner?.character==='curie')?1:0,false);
          b.life=0;burst(b.x,b.y,b.hostile?'#ff9b86':'#85edff');
          if(!b.hostile&&b.owner)b.owner.energy=clamp(b.owner.energy+config.ultimateCharge,0,100);
          break;
        }
      }
    }
    bullets=bullets.filter(b=>b.life>0);
    for(const p of punches){
      if(p.windup>0){p.windup=Math.max(0,p.windup-dt);if(p.windup===0){if(p.owner===player)intro=sceneOn.checked?1.15:0;sound(2);}}
      if(p.windup<=0){
        if(!(p.owner===player&&intro))p.life=Math.max(0,p.life-dt);
        const reach=config.punchRange*Math.min(1,(.55-p.life)/.36);
        for(const target of units){
          if(target.team===p.team||target.hp<=0||p.hit.has(target))continue;
          const vx=target.x-p.x,vy=target.y-p.y,along=vx*p.dx+vy*p.dy,across=Math.abs(vx*p.dy-vy*p.dx);
          if(along>=0&&along<=reach+target.r&&across<target.r+60){applyDamage(target,config.punchDamage,true);p.hit.add(target);move(target,p.dx*30,p.dy*30);burst(target.x,target.y,'#e1a0ff');}
        }
        if(p.life<=0){if(p.owner)p.owner.punch=null;if(p===punch)punch=null;}
      }
    }
    punches=punches.filter(p=>p.life>0);
    particles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;});particles=particles.filter(p=>p.life>0);
    if(!onlineMode){
      if(enemy.hp<=0)finish(true);else if(player.hp<=0)finish(false);
    }else if(window.battleNet?.state.isHost){
      const t0=units.some(u=>u.team===0&&u.hp>0),t1=units.some(u=>u.team===1&&u.hp>0);
      if(!t0||!t1){
        const winTeam=t0?0:1;
        window.battleNet.sendGame({type:'end',winTeam});
        finish(player.team===winTeam);
      }
    }
  }
  function draw(){
    if(window.battle3D && window.battle3D.ready){
      window.battle3D.render({player,enemy,units,bullets,fields,gases,punch:player.punch,punches,walls,elapsed,ended,intro,motion:motionOn.checked,onlineMode});
      ctx.clearRect(0,0,W,H);ctx.drawImage(window.battle3D.canvas,0,0,W,H);
      for(const unit of units){
        if(unit.hp<=0)continue;
        const max=unit.maxHp||config.hp,color=unit.team===player.team?'#69e8e3':'#ff8077',label=unit.isPlayer?(nickname==='아인슈타인'&&selectedCharacter==='curie'?'마리 퀴리':nickname):(unit.name||'상대');
        const pos=window.battle3D.project(unit);ctx.textAlign='center';ctx.font='bold 12px sans-serif';ctx.lineWidth=3;ctx.strokeStyle='#10232b';ctx.strokeText(label,pos.x,pos.y-10);ctx.fillStyle='#fff';ctx.fillText(label,pos.x,pos.y-10);ctx.fillStyle='#152d37';ctx.fillRect(pos.x-27,pos.y-4,54,6);ctx.fillStyle=color;ctx.fillRect(pos.x-26,pos.y-3,52*Math.max(0,unit.hp)/max,4);if(unit.marks){ctx.fillStyle='#a4ff6a';ctx.font='bold 14px sans-serif';ctx.fillText('☢ '+unit.marks+'/10',pos.x,pos.y-24);}ctx.textAlign='left';
      }
      const target=aim(player,enemiesOf(player)).target;
      window.battle3D.setTarget(target);
      ui.hp.textContent=`${Math.max(0,Math.ceil(player.hp))} / ${player.maxHp}`;ui.hpbar.style.width=`${100*Math.max(0,player.hp)/player.maxHp}%`;ui.energy.textContent=`${Math.floor(player.energy)}%`;ui.energybar.style.width=`${player.energy}%`;ui.basic.textContent=player.shot>0?`${player.shot.toFixed(1)}초`:'준비';ui.buff.textContent=player.buff>0?`강화 ${player.buff.toFixed(1)}초`:player.buffCd>0?`${player.buffCd.toFixed(1)}초`:'준비';ui.field.textContent=player.fieldCd>0?`${player.fieldCd.toFixed(1)}초`:'준비';ui.ultimate.textContent=player.energy>=100?'사용 가능':'충전 중';
      return;
    }
    const sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#78bfdb');sky.addColorStop(.55,'#b5d6d4');sky.addColorStop(1,'#436d83');ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
    ctx.fillStyle='rgba(237,250,247,.35)';for(let i=0;i<8;i++){ctx.beginPath();ctx.ellipse((i*173+elapsed*2)%1100-70,90+(i%3)*105,110,20,0,0,Math.PI*2);ctx.fill();}
    ctx.fillStyle='#344855';ctx.beginPath();ctx.moveTo(38,78);ctx.lineTo(900,78);ctx.lineTo(948,135);ctx.lineTo(948,530);ctx.lineTo(892,575);ctx.lineTo(65,575);ctx.lineTo(12,525);ctx.lineTo(12,135);ctx.closePath();ctx.fill();
    ctx.fillStyle='#66747a';ctx.beginPath();ctx.moveTo(38,58);ctx.lineTo(900,58);ctx.lineTo(948,115);ctx.lineTo(948,505);ctx.lineTo(892,550);ctx.lineTo(65,550);ctx.lineTo(12,505);ctx.lineTo(12,115);ctx.closePath();ctx.fill();
    ctx.save();ctx.beginPath();ctx.moveTo(38,58);ctx.lineTo(900,58);ctx.lineTo(948,115);ctx.lineTo(948,505);ctx.lineTo(892,550);ctx.lineTo(65,550);ctx.lineTo(12,505);ctx.lineTo(12,115);ctx.closePath();ctx.clip();ctx.strokeStyle='rgba(31,49,60,.27)';ctx.lineWidth=2;for(let x=-600;x<W+600;x+=78){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+420,H);ctx.stroke();ctx.beginPath();ctx.moveTo(x+420,0);ctx.lineTo(x,H);ctx.stroke();}ctx.restore();
    ctx.strokeStyle='#a5b5b4';ctx.lineWidth=4;ctx.strokeRect(12,58,W-24,492);ctx.fillStyle='#e6f6f7';ctx.font='bold 11px sans-serif';ctx.fillText('TRAINING ARENA  /  01',26,82);
    for(const f of fields){ctx.fillStyle='rgba(76,176,213,.13)';ctx.strokeStyle='rgba(110,220,244,.7)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(f.x,f.y,f.r,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.beginPath();ctx.arc(f.x,f.y,f.r*.7,elapsed,elapsed+Math.PI*1.5);ctx.stroke();}
    for(const w of walls){ctx.fillStyle='#304655';ctx.fillRect(w.x,w.y,w.w,w.h);ctx.strokeStyle='#5a7480';ctx.lineWidth=2;ctx.strokeRect(w.x,w.y,w.w,w.h);ctx.fillStyle='#6b8790';ctx.fillRect(w.x+4,w.y+4,w.w-8,3);}
    if(punch){const x2=punch.x+punch.dx*config.punchRange,y2=punch.y+punch.dy*config.punchRange;ctx.beginPath();ctx.moveTo(punch.x,punch.y);ctx.lineTo(x2,y2);ctx.lineCap='round';ctx.strokeStyle=punch.windup>0?'rgba(255,205,111,.45)':'rgba(255,225,139,.85)';ctx.lineWidth=punch.windup>0?8:48;ctx.stroke();if(punch.windup<=0){ctx.strokeStyle='#fff9d3';ctx.lineWidth=12;ctx.stroke();}ctx.lineCap='butt';}
    for(const b of bullets){ctx.beginPath();ctx.fillStyle=b.hostile?'#ff9b83':'#a8f4ff';ctx.shadowBlur=14;ctx.shadowColor=ctx.fillStyle;ctx.arc(b.x,b.y,5,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;}
    function character(u,isPlayer){
      const moving=isPlayer?Math.min(1,Math.hypot(u.vx,u.vy)/config.speed):1, phase=isPlayer?u.walk:elapsed*7, bob=Math.sin(phase*2)*2*moving;
      if(isPlayer){const name=u.animation||(moving>.12?'run':'idle'),direction=(Math.round(Math.atan2(u.dy,u.dx)/(Math.PI/4))+8)%8,frames=motionFrames[name][direction],duration=name==='punch'?.63:.3;let index=u.animation?Math.min(frames.length-1,Math.floor((1-u.animationTime/duration)*frames.length)):Math.floor((name==='run'?u.walk*.8:elapsed*2)%frames.length);const sprite=frames[index];if(sprite&&sprite.complete&&sprite.naturalWidth){ctx.save();ctx.translate(u.x,u.y);ctx.fillStyle='rgba(9,22,28,.4)';ctx.beginPath();ctx.ellipse(0,16,25,10,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#7df5ff';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,15,25,10,0,0,Math.PI*2);ctx.stroke();ctx.drawImage(sprite,-58,-87,116,116);ctx.restore();ctx.strokeStyle='#a6f7ff';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(u.x+u.dx*20,u.y+u.dy*20);ctx.lineTo(u.x+u.dx*32,u.y+u.dy*32);ctx.stroke();ctx.fillStyle='#182a36';ctx.fillRect(u.x-25,u.y-70,50,6);ctx.fillStyle='#61e6e5';ctx.fillRect(u.x-25,u.y-70,50*Math.max(0,u.hp)/u.maxHp,6);if(u.buff>0){ctx.strokeStyle='#b4faff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(u.x,u.y,30,0,Math.PI*2);ctx.stroke();}return;}}
      if(isPlayer && fighterArt.complete && fighterArt.naturalWidth){
        ctx.save();ctx.translate(u.x,u.y);ctx.fillStyle='rgba(9,22,28,.4)';ctx.beginPath();ctx.ellipse(0,16,25,10,0,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle='#7df5ff';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,15,25,10,0,0,Math.PI*2);ctx.stroke();
        ctx.translate(0,bob);ctx.rotate(Math.sin(phase)*.035*moving);ctx.scale(u.dx < 0 ? -1 : 1,1);ctx.drawImage(fighterArt,-44,-65,88,88);ctx.restore();
        ctx.strokeStyle='#a6f7ff';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(u.x+u.dx*20,u.y+u.dy*20);ctx.lineTo(u.x+u.dx*32,u.y+u.dy*32);ctx.stroke();
        ctx.fillStyle='#182a36';ctx.fillRect(u.x-25,u.y-70,50,6);ctx.fillStyle='#61e6e5';ctx.fillRect(u.x-25,u.y-70,50*Math.max(0,u.hp)/u.maxHp,6);
        if(u.buff>0){ctx.strokeStyle='#b4faff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(u.x,u.y,30,0,Math.PI*2);ctx.stroke();}return;
      }
      ctx.save();ctx.translate(u.x,u.y);ctx.fillStyle='rgba(9,22,28,.4)';ctx.beginPath();ctx.ellipse(0,17,22,9,0,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle=isPlayer?'#7df5ff':'#ff9884';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,15,24,10,0,0,Math.PI*2);ctx.stroke();
      ctx.translate(0,bob);ctx.lineCap='round';ctx.strokeStyle='#1d2936';ctx.lineWidth=9;ctx.beginPath();ctx.moveTo(-7,5);ctx.lineTo(-9+Math.sin(phase)*5*moving,17);ctx.moveTo(7,5);ctx.lineTo(9-Math.sin(phase)*5*moving,17);ctx.stroke();
      ctx.fillStyle=isPlayer?'#e8f1ed':'#943f42';ctx.strokeStyle='#293d48';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-13,-11);ctx.quadraticCurveTo(-18,3,-16,11);ctx.lineTo(-8,14);ctx.lineTo(0,6);ctx.lineTo(8,14);ctx.lineTo(16,11);ctx.quadraticCurveTo(18,3,13,-11);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.fillStyle=isPlayer?'#315263':'#512d35';ctx.fillRect(-5,-9,10,18);ctx.strokeStyle=isPlayer?'#e7f2ed':'#c75e58';ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(-12,-8);ctx.lineTo(-19,-1+Math.sin(phase)*3*moving);ctx.moveTo(12,-8);ctx.lineTo(19,-1-Math.sin(phase)*3*moving);ctx.stroke();
      ctx.fillStyle='#dbb49a';ctx.beginPath();ctx.arc(0,-17,11,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#293d48';ctx.lineWidth=1.5;ctx.stroke();
      ctx.fillStyle=isPlayer?'#f9fbf1':'#dc6d60';ctx.beginPath();ctx.moveTo(-12,-19);ctx.lineTo(-17,-26);ctx.lineTo(-9,-25);ctx.lineTo(-12,-33);ctx.lineTo(-3,-27);ctx.lineTo(1,-35);ctx.lineTo(5,-27);ctx.lineTo(14,-31);ctx.lineTo(11,-24);ctx.lineTo(17,-22);ctx.lineTo(10,-17);ctx.lineTo(6,-23);ctx.lineTo(-6,-23);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.fillStyle='#f6f8eb';ctx.beginPath();ctx.ellipse(-3,-14,4,2,-.3,0,Math.PI*2);ctx.ellipse(3,-14,4,2,.3,0,Math.PI*2);ctx.fill();ctx.restore();
      ctx.strokeStyle=isPlayer?'#a6f7ff':'#ffc1a8';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(u.x+u.dx*19,u.y+u.dy*19);ctx.lineTo(u.x+u.dx*31,u.y+u.dy*31);ctx.stroke();ctx.fillStyle='#182a36';ctx.fillRect(u.x-25,u.y-52,50,6);ctx.fillStyle=isPlayer?'#61e6e5':'#ff8478';ctx.fillRect(u.x-25,u.y-52,50*Math.max(0,u.hp)/(u.maxHp||config.hp),6);
      if(isPlayer&&u.buff>0){ctx.strokeStyle='#b4faff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(u.x,u.y,29,0,Math.PI*2);ctx.stroke();}
    }
    character(player,true);character(enemy,false);const target=aim(player,[enemy]).target;if(target){ctx.strokeStyle='#ffe891';ctx.lineWidth=2;ctx.beginPath();ctx.arc(target.x,target.y,28,0,Math.PI*2);ctx.stroke();}for(const p of particles){ctx.fillStyle=p.color;ctx.globalAlpha=clamp(p.life/.35,0,1);ctx.fillRect(p.x,p.y,3,3);}ctx.globalAlpha=1;
    ui.hp.textContent=`${Math.max(0,Math.ceil(player.hp))} / ${player.maxHp}`;ui.hpbar.style.width=`${100*Math.max(0,player.hp)/player.maxHp}%`;ui.energy.textContent=`${Math.floor(player.energy)}%`;ui.energybar.style.width=`${player.energy}%`;ui.basic.textContent=player.shot>0?`${player.shot.toFixed(1)}초`:'준비';ui.buff.textContent=player.buff>0?`강화 ${player.buff.toFixed(1)}초`:player.buffCd>0?`${player.buffCd.toFixed(1)}초`:'준비';ui.field.textContent=player.fieldCd>0?`${player.fieldCd.toFixed(1)}초`:'준비';ui.ultimate.textContent=player.energy>=100?'사용 가능':'충전 중';
  }
  const sounds=['music-0.4s-871ce6d21b97','music-0.5s-189672be93ce','music-1.6s-7e443950c7c4'].map(name=>new Audio('assets/'+name+'.wav'));
  const mute=document.querySelector('#mute');
  let muted=false;
  mute.onclick=()=>{muted=!muted;persist();audioOn.checked=!muted;mute.textContent=muted?'소리 끔':'소리 켬';sounds.forEach(a=>a.muted=muted)};
  function sound(i){
    const a=sounds[i]; if(muted)return;
    a.volume=[.23,.48,.72][i];a.currentTime=0;a.play().catch(()=>{});
  }
  const hud=document.querySelector('#hud');
  const cells=['7 광양자','8 상대성','9 공간 왜곡','6 E=mc²'].map(name=>{
    const el=document.createElement('div');el.innerHTML='<strong>'+name+'</strong><b></b>';hud.append(el);return el;
  });
  
  function feedback(){
    const project=(u,height=.7)=>window.battle3D?.ready?window.battle3D.project({...u,height}):u;
    [ui.basic,ui.buff,ui.field,ui.ultimate].forEach((el,i)=>{
      const value=i===3&&player.energy<100?player.energy+'%':el.textContent;
      cells[i].lastChild.textContent=value;
      cells[i].classList.toggle('ready',value==='준비'||value==='사용 가능');
    });
    ctx.save();ctx.textAlign='center';ctx.lineJoin='round';
    function label(str,x,y,size,color){
      ctx.font='italic 1000 '+size+'px Malgun Gothic, sans-serif';
      ctx.strokeStyle='#091931';ctx.lineWidth=5;ctx.strokeText(str,x,y);ctx.fillStyle=color;ctx.fillText(str,x,y);
    }
    const topEnemy=enemiesOf(player)[0]||enemy;
    for(const [u,max,x,c,nm] of [[player,player.maxHp||config.hp,24,'#56f4e9',nickname==='아인슈타인'&&selectedCharacter==='curie'?'마리 퀴리':nickname],[topEnemy,topEnemy.maxHp||99999,656,'#ff6777',topEnemy.name||'훈련 상대']]){
      ctx.fillStyle='#091831';ctx.fillRect(x,17,280,24);ctx.fillStyle=c;
      ctx.fillRect(x+3,20,274*Math.max(0,u.hp)/max,18);
      label(nm+'   '+Math.max(0,Math.ceil(u.hp))+' / '+max,x+140,35,16,'white');
    }
    if(player.energy===100)label(keyName(layout[7])+'   '+(selectedCharacter==='curie'?'연쇄 붕괴':'E=mc²')+' 준비',480,37,19,'#ffe36e');
    ctx.save();
    const tau=Math.PI*2;
    function arc(x,y,rx,ry,start,end,color,width=2,angle=0){
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
      ctx.ellipse(x,y,rx,ry,angle,start,end);ctx.stroke();
    }
    function glow(x,y,r,c){
      const g=ctx.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,'white');g.addColorStop(.26,c);g.addColorStop(1,c+'00');
      ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
    }
    if(!window.battle3D?.ready){
      for(const gas of gases){ctx.save();ctx.fillStyle='rgba(112,235,90,.32)';ctx.strokeStyle='#c6ff97';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(gas.x,gas.y);for(const v of gas.polygon)ctx.lineTo(v.x,v.y);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();}
      if(enemy.marks)label('☢ '+enemy.marks+'/10',enemy.x,enemy.y-65,16,'#a4ff6a');
    }
    // Gas billows stay inside the same footprint used by damage checks.
    for(const gas of gases){
      const lifeFade=Math.min(1,gas.age*6,(2-gas.age)*3);
      ctx.save();ctx.beginPath();const origin=project(gas,.15);ctx.moveTo(origin.x,origin.y);for(const v of gas.polygon){const q=project(v,.15);ctx.lineTo(q.x,q.y);}ctx.closePath();ctx.clip();ctx.globalAlpha=.32*Math.max(0,lifeFade);ctx.globalCompositeOperation='screen';
      for(let i=0;i<28;i++){
        const seed=(i*0.61803398875)%1;
        const theta=(gas.circle?seed*Math.PI*2:(seed*2-1)*gas.halfAngle)+Math.atan2(gas.dy,gas.dx);
        const radius=gas.range*(.13+.76*((i*.381966)%1));
        const q=project({x:gas.x+Math.cos(theta)*radius,y:gas.y+Math.sin(theta)*radius},.18+(i%4)*.18);
        const r=12+(i%5)*3+3*Math.sin(elapsed*2+i);
        const grad=ctx.createRadialGradient(q.x,q.y,0,q.x,q.y,r);grad.addColorStop(0,i%3?'#9dff70aa':'#dcffb6bb');grad.addColorStop(1,'#60b83a00');
        ctx.fillStyle=grad;ctx.beginPath();ctx.arc(q.x,q.y,r,0,Math.PI*2);ctx.fill();
      }
      ctx.restore();
    }
    for(const blast of explosions){
      const p=project(blast,blast.area?.15:.65),t=blast.t/(blast.ultimate?1.8:.75),fade=Math.max(0,1-t),big=blast.ultimate;
      ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=Math.min(1,fade*2);ctx.shadowColor='#8dff34';ctx.shadowBlur=big?28:14;
      const ring=(big&&blast.area?150:big?78:48)*(1-Math.exp(-t*8));
      ctx.strokeStyle='#d8ffad';ctx.lineWidth=big?7:4;ctx.beginPath();ctx.ellipse(p.x,p.y,ring,ring*.37,0,0,Math.PI*2);ctx.stroke();
      for(let i=0;i<(big?18:10);i++){
        const a=i*Math.PI*2/(big?18:10),dist=ring*(.5+t*.8),r=(big?15:8)*(1-t*.6);
        ctx.fillStyle=i%2?'#81ee45':'#d4ff9a';ctx.beginPath();ctx.arc(p.x+Math.cos(a)*dist,p.y+Math.sin(a)*dist*.45,r,0,Math.PI*2);ctx.fill();
      }
      if(big&&blast.area){
        const rise=Math.min(1,t*5),stem=95*rise,alpha=Math.min(1,fade*3);
        ctx.globalAlpha=alpha*.7;ctx.fillStyle='#a1f465';
        for(let i=0;i<6;i++){ctx.beginPath();ctx.arc(p.x+Math.sin(i*2+blast.t*2)*8,p.y-i*stem/6,18+i*1.4,0,Math.PI*2);ctx.fill();}
        for(let i=0;i<9;i++){const x=(i-4)*15,y=p.y-stem-15+Math.abs(i-4)*3;ctx.fillStyle=i%2?'#c8ff8b':'#7bd34d';ctx.beginPath();ctx.arc(p.x+x,y,25-(Math.abs(i-4)*2),0,Math.PI*2);ctx.fill();}
      }
      ctx.restore();
    }
    for(const f of fields){
      const a=project(f,.15),rx=project({...f,x:f.x+f.r},.15).x-a.x,ry=project({...f,y:f.y+f.r},.15).y-a.y;
      const age=elapsed-f.start;
      ctx.save();ctx.translate(a.x,a.y);ctx.scale(rx,ry);
      ctx.globalAlpha=Math.min(1,f.life*5);
      if(!window.battle3D?.ready){
        ctx.fillStyle='#39147699';ctx.beginPath();ctx.arc(0,0,1,0,tau);ctx.fill();
        for(let i=1;i<7;i++)arc(0,0,(i/7)**1.6,(i/7)**1.6,0,tau,'#b995ff99',.012);
      }
      arc(0,0,1,1,0,tau,'#ddbaff',.024);
      arc(0,0,1.04,1.04,-Math.PI/2,-Math.PI/2+tau*f.life/config.fieldDuration,'#ffffff',.018);
      for(let i=0;i<22;i++){
        const r=1-((i*.317+age*.56)%1),theta=i*2.4+age*2-r*3;
        arc(0,0,r,r,theta,theta+.19,'#ede0ff',.018*(1-r*.6));
      }
      ctx.restore();
      if(Math.hypot(enemy.x-f.x,enemy.y-f.y)<f.r){
        const e=project(enemy,.1);label('감속 ↓',e.x,e.y+26,16,'#eed1ff');
      }
    }
    if(player.buff>0){
      const a=project(player,.12),age=config.buffDuration-player.buff;
      ctx.save();ctx.translate(a.x,a.y);
      ctx.globalAlpha=Math.min(1,player.buff*5);
      for(const side of [-1,1]){
        ctx.beginPath();ctx.moveTo(0,-18);
        for(const v of [...player.trail].reverse()){
          const q=project(v,.45);
          ctx.lineTo(q.x-a.x+side*18,q.y-a.y-8+side*5);
        }
        ctx.strokeStyle='#ffcd53aa';ctx.lineWidth=4;ctx.stroke();
      }
      if(age<.38)arc(0,0,22+age*119,16+age*84,0,tau,'#fff6a9',5*(1-age/.38));
      for(let i=0;i<24;i++){
        const t=tau*i/24;
        ctx.fillStyle=i%3?'#ffbf33':'#fffbc4';
        ctx.fillRect(31*Math.cos(t),22*Math.sin(t),2,i%3?2:5);
      }
      arc(0,0,35,26,-Math.PI/2,-Math.PI/2+tau*player.buff/config.buffDuration,'#ffe073',3);
      ctx.shadowColor='#ff9e12';ctx.shadowBlur=8;
      for(let i=0;i<3;i++){
        const t=age*7+i*tau/3;
        arc(0,-12-i*10,31,8,t,t+2.1,'#fff3a2',2,-.3);
        glow(26*Math.cos(t),-12-i*10+8*Math.sin(t),6,'#ffac12');
      }
      ctx.restore();
    }
    for(const b of bullets){
      const a=project(b,.55),z=project({x:b.x-b.dx*30,y:b.y-b.dy*30},.55);
      ctx.save();ctx.translate(a.x,a.y);ctx.rotate(Math.atan2(a.y-z.y,a.x-z.x));
      if(b.hostile){
        const slow=fields.some(f=>Math.hypot(b.x-f.x,b.y-f.y)<f.r);
        glow(0,0,10,'#ff5832');
        if(slow)arc(0,0,10,10,0,tau,'#eccaff');
      }else{
        const color=b.curie?'#80ff68':b.boost?'#ffc32c':'#00deff';
        ctx.shadowBlur=6;ctx.shadowColor=color;
        for(const sign of [-1,1]){
          ctx.beginPath();
          for(let i=0;i<=34;i++){
            const y=sign*7*Math.sin(i*.29+elapsed*19)*Math.sin(Math.PI*i/34);
            ctx.lineTo(-i,y);
          }
          ctx.strokeStyle=sign===1?'white':color;ctx.lineWidth=1.6;ctx.stroke();
        }
        glow(0,0,b.boost?17:13,color);
        arc(0,0,5,5,0,tau,'white',2);
        arc(0,0,4,10,0,tau,color,1.6,elapsed*8);
      }
      ctx.restore();
    }
    ctx.restore();
    if(punch){
      const a=project(punch,.35),b=project({x:punch.x+punch.dx*680,y:punch.y+punch.dy*680},.35);
      ctx.save();ctx.translate(a.x,a.y);ctx.rotate(Math.atan2(b.y-a.y,b.x-a.x));
      const d=Math.hypot(b.x-a.x,b.y-a.y);
      const edge=project({x:punch.x-punch.dy*60,y:punch.y+punch.dx*60},.35),beamWidth=2*Math.hypot(edge.x-a.x,edge.y-a.y);
      const charging=punch.windup>0;
      const t=charging?1-Math.max(0,punch.windup)/config.punchWindup:1-Math.max(0,punch.life)/.55;
      ctx.lineCap='round';ctx.shadowColor='#bb48ff';ctx.shadowBlur=22;
      if(charging){
        ctx.strokeStyle='rgba(220,172,255,.85)';ctx.lineWidth=2;ctx.setLineDash([12,9]);ctx.beginPath();ctx.moveTo(0,-beamWidth/2);ctx.lineTo(d,-beamWidth/2);ctx.moveTo(0,beamWidth/2);ctx.lineTo(d,beamWidth/2);ctx.stroke();ctx.setLineDash([]);
        for(let i=0;i<10;i++){const angle=i*Math.PI/5+t*4,r=65-42*t;ctx.fillStyle=i%2?'#e8bbff':'#b849ff';ctx.save();ctx.translate(Math.cos(angle)*r,Math.sin(angle)*r);ctx.rotate(angle);ctx.fillRect(-5,-5,10,10);ctx.restore();}
        ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(0,0,5+12*t,0,Math.PI*2);ctx.fill();
      }else{
        const reach=d*Math.min(1,(.55-Math.max(0,punch.life))/.36);const fade=Math.min(1,(1-t)*5);ctx.globalAlpha=fade;ctx.globalCompositeOperation='lighter';
        for(const [width,color] of [[beamWidth,'#450d9b'],[beamWidth*.72,'#6414cb'],[beamWidth*.47,'#aa4aff'],[beamWidth*.22,'#e0aaff'],[5,'#fffaff']]){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(reach,0);ctx.stroke();}
        for(let i=0;i<8;i++){const x=((i/8+t*.35)%1)*reach;ctx.strokeStyle=i%2?'#fff':'#d082ff';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x,0,8,24+8*Math.sin(t*8+i),0,-1.2,1.2);ctx.stroke();}
        ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(0,0,25+10*t,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(reach,0,15+8*Math.sin(t*Math.PI),0,Math.PI*2);ctx.fill();
        for(let i=0;i<14;i++){const x=reach*((i*.618+t*.8)%1),side=i%2?1:-1,y=side*(27+(i%4)*7);ctx.strokeStyle=i%3?'#c482ff':'#ffffff';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x-27,y);ctx.lineTo(x-9,y-side*8);ctx.lineTo(x,y+side*6);ctx.lineTo(x+24,y-side*6);ctx.stroke();} 
      }
      ctx.restore();
      label('E = mc²',480,94,punch.windup>0?30:39,'#e0aaff');
    }
    let shake=0;
    for(const h of hits){
      const a=project(h),t=h.t/.52,r=(h.big?86:42)*Math.sqrt(t);
      if(t<.23)shake=Math.max(shake,(h.big?8:3)*(1-t/.23));
      ctx.globalAlpha=Math.max(0,1-t*2);ctx.strokeStyle=h.color;ctx.lineWidth=h.big?6:3;
      ctx.beginPath();ctx.arc(a.x,a.y,r*.65,0,7);ctx.stroke();
      for(let i=0;i<12;i++){
        const x=Math.cos(i*.524)*r,y=Math.sin(i*.524)*r;
        ctx.beginPath();ctx.moveTo(a.x+x*.6,a.y+y*.6);ctx.lineTo(a.x+x*1.45,a.y+y*1.45);ctx.stroke();
      }
      ctx.globalAlpha=Math.min(1,(1-t)*4);
      label(String(h.damage),a.x+26,a.y-14-49*t,h.big?46:26,h.color);
    }
    ctx.restore();
    canvas.style.transform=shake&&motionOn.checked?'translate('+shake*Math.sin(elapsed*240)+'px,'+shake+'px)':'';
  }
  const by=id=>document.getElementById(id);
  const sceneOn=by('sceneOn'),motionOn=by('motionOn'),audioOn=by('audioOn');
  let intro=0;
  const art=new Image();art.src='assets/einstein-cover.png';const curieArt=new Image();curieArt.src='assets/models/marie-curie-prototype-preview.png';
  const base=['KeyW','KeyA','KeyS','KeyD','Numpad7','Numpad8','Numpad9','Numpad6'];
  const names=['위','왼쪽','아래','오른쪽','광양자','특수 상대성 이론','공간 왜곡','E=mc²'];
  const keyName=k=>k.replace(/^Key|^Digit/,'').replace('Numpad','Num ').replace('Arrow','');
  let prefs={};
  try{prefs=JSON.parse(localStorage.getItem('battle.v1'))||{}}catch{}
  let layout=prefs.layout||base,nickname=prefs.nickname||'아인슈타인',pending=-1,draft,slot=0;
  const book=by('book');
  muted=!!prefs.muted;
  mute.textContent=muted?'소리 끔':'소리 켬';
  sceneOn.checked=prefs.scene??true;motionOn.checked=prefs.motion??true;
  function persist(){
    try{localStorage.setItem('battle.v1',JSON.stringify({layout,nickname,muted,scene:sceneOn.checked,motion:motionOn.checked}))}catch{}
  }
  function refresh(){
    const labels=layout.map(keyName);
    const moveText=labels.slice(0,4).join(' ')+' 이동';
    document.querySelector('.title-copy small').textContent=moveText+' · '+labels.slice(4).join(' / ')+' · Esc 일시정지';
    cells.forEach((cell,i)=>{
      cell.firstChild.textContent=labels[i+4]+' '+names[i+4];
      by('details').children[i].firstChild.textContent=cell.firstChild.textContent;
    });
  }
  refresh();
  const buttons=names.map((name,i)=>{
    const btn=document.createElement('button');
    btn.onclick=()=>{pending=i;bindings('새 키를 입력해 줘.')};
    by('bindings').append(btn);return btn;
  });
  function bindings(msg=''){
    buttons.forEach((b,i)=>b.textContent=names[i]+'  ·  '+(pending===i?'…':keyName(draft[i])));
    by('notice').textContent=msg;
  }
  by('settings').onclick=()=>{
    by('options').hidden=false;by('manual').hidden=true;by('lobby').hidden=true;
    draft=[...layout];pending=-1;bindings();by('nick').value=nickname;
    audioOn.checked=!muted;book.showModal();
  };
  by('defaults').onclick=()=>{draft=[...base];pending=-1;bindings()};
  let savedMotion,savedScene;
  by('settings').addEventListener('click',()=>{savedMotion=motionOn.checked;savedScene=sceneOn.checked});
  book.onclose=()=>{
    if(!by('options').hidden){motionOn.checked=savedMotion;sceneOn.checked=savedScene}
    pending=-1;
  };
  by('save').onclick=()=>{
    if(pending>=0)return bindings('키를 입력하거나 Esc로 취소해 줘.');
    savedMotion=motionOn.checked;savedScene=sceneOn.checked;
    layout=draft;nickname=by('nick').value.trim()||'아인슈타인';
    if(audioOn.checked===muted)mute.click();
    refresh();persist();book.close();
  };
  const einsteinDetails=by('details').innerHTML;
  const curieDetails='<p><b>방사선 가스</b><br>전방에 가스를 2초 살포. 최초 피해와 1초마다 추가 피해, 매 피해마다 표식 1개. 표식 최대 10개, 6초 유지.</p><p><b>방사능 확산</b><br>자신 주변에 넓은 원형 가스를 2초간 살포. 피해를 줄 때마다 표식 1개. 재사용 8초.</p><p><b>표식 폭발</b><br>전방의 표식 소비, 표식당 피해 35. 재사용 10초.</p><p><b>연쇄 붕괴</b><br>주변 적에게 표식 2개를 추가하고 폭발, 표식당 피해 55.</p>';
  function updateSkills(){const titles=selectedCharacter==='curie'?['방사선 가스','방사능 확산','표식 폭발','연쇄 붕괴']:['광양자','특수 상대성 이론','공간 왜곡','E=mc²'];cells.forEach((c,i)=>c.firstChild.textContent=keyName(layout[i+4])+' '+titles[i]);}
  function showSlot(index){
    slot=(index+3)%3;
    const locked=slot===2,curie=slot===1;
    by('hero').hidden=locked;by('stage').classList.toggle('locked',locked);
    by('heroName').textContent=locked?'Coming Soon':curie?'마리 퀴리':'아인슈타인';
    by('category').textContent=locked?'미공개 / 03':curie?'화학 · 물리학 / 표식 폭발형':'물리학 / 균형형';
    by('details').hidden=locked;by('details').innerHTML=curie?curieDetails:einsteinDetails;
    by('choose').disabled=by('try').disabled=locked;
    by('prev').innerHTML='‹ '+(slot===1?'아인슈타인':slot===2?'마리 퀴리':'<strong>?</strong>Coming Soon');
    by('next').innerHTML=(slot===0?'마리 퀴리':slot===1?'<strong>?</strong>Coming Soon':'아인슈타인')+' ›';
    by('portrait').hidden=true;by('hero').querySelector('img').hidden=false;
    by('hero').querySelector('img').src=curie?'assets/models/marie-curie-prototype-preview.png':'assets/models/einstein-slim-preview.png';
    if(window.battle3D)window.battle3D.previewEinstein=!curie;

  }
  by('guide').onclick=()=>{
    by('manual').hidden=false;by('options').hidden=true;by('lobby').hidden=true;showSlot(0);book.showModal();
  };
  by('prev').onclick=()=>showSlot(slot-1);
  by('next').onclick=()=>showSlot(slot+1);
  let pressX;
  by('stage').onpointerdown=e=>pressX=e.clientX;
  by('stage').onpointerup=e=>{
    if(Math.abs(e.clientX-pressX)>50&&!e.target.closest('button'))showSlot(slot+Math.sign(pressX-e.clientX));
  };
  by('choose').onclick=()=>{selectedCharacter=slot===1?'curie':'einstein';book.close();by('start-game').textContent='테스트';if(window.battle3D)window.battle3D.selectCharacter(selectedCharacter);updateSkills();};
  by('try').onclick=()=>{by('choose').click();by('start-game').click()};
  book.onkeydown=e=>{
    if(!by('manual').hidden){
      if(['ArrowLeft','ArrowRight'].includes(e.code)){e.preventDefault();showSlot(slot+(e.code==='ArrowRight'?1:-1))}
      return;
    }
    if(pending<0)return;
    e.preventDefault();
    if(e.code==='Escape'){pending=-1;return bindings()}
    if(e.ctrlKey||e.altKey||e.metaKey||! /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Arrow(Up|Left|Down|Right)|Space|ShiftLeft|ShiftRight)$/.test(e.code))return bindings('문자, 숫자, 방향키, Shift 또는 Space를 사용해 줘.');
    if(draft.some((v,i)=>v===e.code&&i!==pending))return bindings('이미 사용 중인 키야. 다른 키를 눌러 줘.');
    draft[pending]=e.code;pending=-1;bindings();
  };
  by('home').onclick=()=>{
    if(onlineMode&&window.battleNet)window.battleNet.leaveRoom();
    reset();sounds.forEach(a=>a.pause());title.classList.remove('closed');
    document.querySelector('main').inert=true;by('start-game').focus();
  };
  by('showcase').onclick=()=>{
    by('start-game').click();player.energy=100;action('Numpad6');
  };
  // 온라인 대전 로비 & Supabase Realtime 연동
  const net=window.battleNet;
  function showLobby(){
    by('lobby').hidden=false;by('manual').hidden=true;by('options').hidden=true;
    if(net){const cfg=net.getSavedConfig();by('sbUrl').value=cfg.url;by('sbKey').value=cfg.anonKey;}
    by('lobbyNotice').textContent='';book.showModal();
  }
  by('online').onclick=showLobby;
  document.querySelectorAll('.mode-btn').forEach(btn=>btn.onclick=()=>{
    document.querySelectorAll('.mode-btn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');matchMode=btn.dataset.mode;
    by('roomModeLabel').textContent=matchMode==='3v3'?'3 대 3':'1 대 1';
  });
  by('sbSave').onclick=()=>{
    if(!net)return;
    net.saveConfig(by('sbUrl').value,by('sbKey').value);
    by('lobbyNotice').textContent='Supabase 연결 정보를 저장했습니다.';
  };
  async function enterRoom(code){
    if(!net)return;
    by('lobbyNotice').textContent='방에 연결 중...';
    try{
      await net.joinRoom(code,{name:nickname,character:selectedCharacter,team:0});
      by('lobby-connect').hidden=true;by('lobby-room').hidden=false;
      by('roomLabel').textContent=net.state.roomCode;
      by('roomModeLabel').textContent=matchMode==='3v3'?'3 대 3':'1 대 1';
      by('lobbyNotice').textContent='연결됨! 친구에게 방 코드를 공유하세요.';
    }catch(err){by('lobbyNotice').textContent=err.message||'연결 실패';}
  }
  by('createRoom').onclick=()=>{
    const code=by('roomCode').value.trim()||Math.random().toString(36).slice(2,7).toUpperCase();
    by('roomCode').value=code;enterRoom(code);
  };
  by('joinRoom').onclick=()=>{
    const code=by('roomCode').value.trim();
    if(!code){by('lobbyNotice').textContent='입장할 방 코드를 입력해 주세요.';return;}
    enterRoom(code);
  };
  by('leaveRoom').onclick=async()=>{
    if(net)await net.leaveRoom();
    by('lobby-room').hidden=true;by('lobby-connect').hidden=false;
    by('lobbyNotice').textContent='';
  };
  by('switchTeam').onclick=async()=>{
    if(!net||!net.state.connected)return;
    const me=net.state.members.find(m=>m.id===net.state.myId);
    const nextTeam=me?.team===0?1:0;
    await net.updateProfile({team:nextTeam});
  };
  by('startMatch').onclick=()=>{
    if(!net||!net.state.isHost)return;
    const roster=net.state.members.map(m=>({id:m.id,name:m.name,character:m.character,team:m.team??0}));
    net.sendGame({type:'start',mode:matchMode,roster});
    book.close();title.classList.add('closed');document.querySelector('main').inert=false;reset(roster);
  };
  if(net){
    net.on('presence',({members,hostId,isHost,myId})=>{
      const t0=by('team0'),t1=by('team1');t0.innerHTML='';t1.innerHTML='';
      for(const m of members){
        const li=document.createElement('li');
        li.innerHTML=`<span>${m.name||'플레이어'}${m.id===hostId?' ★':''}${m.id===myId?' (나)':''}</span><small>${m.character==='curie'?'마리 퀴리':'아인슈타인'}</small>`;
        (m.team===1?t1:t0).append(li);
      }
      by('startMatch').disabled=!isHost;
      by('startMatch').textContent=isHost?'대전 시작':'방장만 시작 가능';
    });
    net.on('move',p=>{
      if(!onlineMode)return;
      const u=units.find(x=>x.id===p.id);if(!u||u.isPlayer)return;
      u.tx=p.x;u.ty=p.y;u.vx=p.vx;u.vy=p.vy;u.dx=p.dx;u.dy=p.dy;
    });
    net.on('action',p=>{
      if(!onlineMode)return;
      const u=units.find(x=>x.id===p.id);if(!u||u.isPlayer)return;
      if(p.x!=null){u.x=u.tx=p.x;u.y=u.ty=p.y;}
      if(p.dx!=null){u.dx=p.dx;u.dy=p.dy;}
      if(p.code==='Numpad7')fire(u);else performAction(u,p.code,true);
    });
    net.on('hit',p=>{
      if(!onlineMode||net.state.isHost)return;
      const target=units.find(x=>x.id===p.targetId);if(!target)return;
      target.hp=p.hp;target.marks=p.marks;target.markTime=p.markTime;
      impact(target,p.damage,p.big);
    });
    net.on('game',p=>{
      if(p.type==='start'){
        matchMode=p.mode||'1v1';book.close();title.classList.add('closed');document.querySelector('main').inert=false;reset(p.roster);
      }else if(p.type==='end'){
        finish(player.team===p.winTeam);
      }
    });
  }
  function cutIn(){
    const t=1-intro/1.15, travel=motionOn.checked?Math.pow(1-t,4):0;
    ctx.save();
    ctx.fillStyle='rgba(25,3,49,.58)';ctx.fillRect(0,0,W,H);
    ctx.translate(-travel*W,0);
    ctx.save();ctx.beginPath();ctx.moveTo(0,157);ctx.lineTo(W,41);ctx.lineTo(W,419);ctx.lineTo(0,533);ctx.closePath();ctx.clip();
    ctx.fillStyle=selectedCharacter==='curie'?'#20451d':'#007883';ctx.fillRect(0,0,W,H);
    const cutArt=selectedCharacter==='curie'?curieArt:art;
    if(cutArt.naturalWidth){
      const z=motionOn.checked?1+t*.12:1;
      if(selectedCharacter==='curie')ctx.drawImage(cutArt,440,25,510*z,510*z);else ctx.drawImage(cutArt,740*(1-z),66,960*z,540*z);
    }
    const g=ctx.createLinearGradient(0,0,630,0);g.addColorStop(0,'#001327');g.addColorStop(1,'#00132700');
    ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    ctx.restore();ctx.strokeStyle='#76fff3';ctx.lineWidth=4;ctx.stroke();
    ctx.rotate(-.118);ctx.translate(30,270);
    ctx.fillStyle='#88ffef';ctx.font='bold 21px monospace';ctx.fillText(selectedCharacter==='curie'?'RADIOACTIVITY   /   MARIE CURIE':'E = mc²   /   EINSTEIN',0,0);
    ctx.fillStyle='#fff';ctx.shadowColor='#052336';ctx.shadowOffsetY=7;
    ctx.font='italic 1000 88px Malgun Gothic';ctx.fillText(selectedCharacter==='curie'?'연쇄 붕괴':'E=mc²',0,105);
    ctx.font='bold 22px Malgun Gothic';ctx.fillText(selectedCharacter==='curie'?'표식이 연쇄적으로 폭발한다.':'질량을 에너지로 전환한다.',8,162);
    ctx.restore();
  }
  function loop(t){if(last===undefined)last=t;const dt=Math.min((t-last)/1000,.05);last=t;if(!paused&&!ended&&title.classList.contains("closed")){
      if(intro>0){intro=Math.max(0,intro-dt);if(!intro&&pendingCurie)releaseCurie();}else if(freeze>0)freeze-=dt;else update(dt);
      for(const h of hits)h.t+=dt;for(const e of explosions)e.t+=dt;explosions=explosions.filter(e=>e.t<(e.ultimate?1.8:.75));
      hits=hits.filter(h=>h.t<.52);
    }
    if(title.classList.contains('closed')){draw();feedback();if(intro)cutIn();}requestAnimationFrame(loop);}reset();requestAnimationFrame(loop);
})();

