(() => {
  'use strict';
  const canvas = document.querySelector('#game'), ctx = canvas.getContext('2d');
  const ui = Object.fromEntries(['hp','hpbar','energy','energybar','basic','buff','field','ultimate','overlay','result','result-detail'].map(id => [id, document.getElementById(id)]));
  const mobileRender=/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)||matchMedia('(pointer: coarse)').matches;
  const W = canvas.width, H = canvas.height, keys = new Set();
  // Keep game coordinates fixed while reducing the iPhone HUD's pixel workload.
  const iphone=/iPhone|iPod/i.test(navigator.userAgent);
  if(iphone){canvas.width=Math.round(W*.75);canvas.height=Math.round(H*.75);ctx.scale(.75,.75);}

  const fighterArt = new Image();
  // Only the 2D fallback needs sprites. Fetch frames on first use, not on page load.
  const motionFrames=new Map(),frameCounts={idle:4,run:6,photon:4,punch:5};
  function fallbackFrame(name,direction,index){
    if(!fighterArt.src)fighterArt.src='assets/einstein-fighter.png';
    const key=name+'-'+direction+'-'+index;
    if(!motionFrames.has(key)){
      const img=new Image();
      img.src='assets/einstein-motion/'+key+'.png';
      motionFrames.set(key,img);
    }
    return motionFrames.get(key);
  }
  const fx=window.createSkillEffects(ctx);
  const finales=window.createFinales(ctx);
  const sfx=window.createBattleAudio();
  let pendingFinale=null,flash=0,spectating=false,previousHero='',nextView=0;
  const title = document.querySelector('#title-screen');
  document.querySelector('#start-game').onclick = () => { title.classList.add('closed'); document.querySelector('main').inert=false; reset(); }; 
  const walls = [];
  // All geometry is in simulation coordinates, including the lobby preview.
  const arenas={
    lab:['공중 연구소','엇갈린 벽 사이로 파고드는 기본 전장',['#8bc6dc','#726d67','#465760','#a4a7a1','#d3a84d'],[[350,130,42,155],[568,315,42,155],[455,255,50,90]]],
    orbit:['달빛 관측소','중앙 사선이 길게 열린 저격전',['#191935','#393b61','#24294a','#8e8bbe','#d6afff'],[[255,130,128,38],[577,130,128,38],[255,432,128,38],[577,432,128,38]]],
    reactor:['용광로 심장부','긴 방벽을 돌아 측면을 노리는 전장',['#923d32','#65433c','#382837','#bf7650','#ffab38'],[[305,165,44,270],[611,165,44,270],[185,72,115,36],[660,492,115,36]]],
    grove:['유리 온실','기둥을 오가며 거리를 좁히는 근접전',['#78c6af','#46635c','#204444','#8ecca0','#bcff76'],[[235,130,56,70],[669,130,56,70],[235,400,56,70],[669,400,56,70],[332,264,52,72],[576,264,52,72],[340,68,45,50],[575,482,45,50]]]
  };
  const rules={duel:['섬멸전','상대 팀을 전멸시키면 승리'],hold:['중앙 점령전','중앙 거점 단독 점령 누적 18초 승리 · 5초 후 부활'],relay:['이동 쟁탈전','12초마다 거점 이동 · 단독 점령 누적 18초 승리 · 5초 후 부활']};
  const points=[{x:480,y:300},{x:480,y:105},{x:480,y:495}];
  let arenaId='lab',rule='duel',challenge=null,control=null;
  function setupArena(options){
    arenaId=Object.hasOwn(arenas,options?.arena)?options.arena:'lab';
    rule=Object.hasOwn(rules,options?.rule)?options.rule:'duel';
    control=rule==='duel'?null:{scores:[0,0],index:0,owner:0,remaining:12};
    walls.length=0;
    for(const [x,y,w,h] of arenaWalls(arenaId,rule))walls.push({x,y,w,h});
    buildRoutes();
  }
  function arenaWalls(id,mode){
    const blocks=arenas[id][3];
    return id==='lab'&&mode!=='duel'?blocks.slice(0,2):blocks;
  }
  const respawnDelay=5;
  function revive(u,life){
    const {id,name,character,team,isPlayer,isBot,maxHp,spawn,energy,buffCd,fieldCd}=u;
    // Preserve the object referenced by projectiles, player controls and AI.
    for(const key of Object.keys(u))delete u[key];
    Object.assign(u,createUnit({id,name,character,team,isPlayer,isBot,maxHp,hp:maxHp,
      x:spawn.x,y:spawn.y,dx:team?-1:1,energy}),{spawn,life,buffCd,fieldCd});
    pulseAt(u,62);
  }
  function tickRespawns(dt){
    for(const u of units){
      if(u.hp>0)continue;
      if(u.respawn==null){
        u.respawn=respawnDelay;
        u.pendingCurie=false;
        if(u===player){releaseAttack();pendingCurie=false;}
      }else u.respawn=Math.max(0,u.respawn-dt);
      if(!u.respawn&&canResolveDamage())revive(u,u.life+1);
    }
  }
  function scorePoint(dt){
    if(rule==='relay'){
      control.index=Math.floor(elapsed/12)%points.length;
      control.remaining=12-elapsed%12;
    }
    let mask=0;
    for(const u of units)if(u.hp>0&&dist(u,points[control.index])<=84)mask|=1<<u.team;
    control.owner=mask;
    if(mask===1||mask===2){
      const team=mask-1;
      control.scores[team]=Math.min(18,control.scores[team]+dt);
      if(control.scores[team]>=18){
        if(onlineMode)window.battleNet.sendGame({type:'end',winTeam:team,control});
        finish(player.team===team);
      }
    }
  }
  const config = {hp:2000, speed:180, shotSpeed:490, shotDamage:28, shotInterval:.42, buffDuration:4, buffCooldown:12, fieldDuration:3, fieldCooldown:14, ultimateCharge:10, punchDamage:280, punchRange:680, beamRadius:72, punchWindup:1};
  // Temporary playtest tuning. Speed is in world units per second.
  const fighterStats={
    einstein:[2000,180,10],curie:[2050,176,4],turing:[1900,175,11],
    bohr:[1900,188,10],newton:[2100,178,11],darwin:[2200,190,13],
    hawking:[2050,165,10],tesla:[2100,180,9],schrodinger:[1900,185,9],
    galileo:[1650,170,13],archimedes:[2300,176,12],mendeleev:[1850,178,10],
    heisenberg:[2000,192,13],pasteur:[1900,182,10],oppenheimer:[1800,170,12],
    faraday:[2250,180,12],lovelace:[1850,180,10],alhazen:[1700,172,8],
    mendel:[1950,172,10],jang:[2000,175,11]
  };
  const statsFor=id=>fighterStats[id]||[config.hp,config.speed,10];
  function chargeFor(u,amount=statsFor(u.character)[2]){
    if(u?.hp>0)u.energy=Math.min(100,u.energy+amount);
  }
  let selectedCharacter="einstein",onlineMode=false,matchMode='1v1',units=[],punches=[];
  let player, enemy, bullets, fields, gases, punch, particles, ended, last, elapsed;
  const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
  const length = (x,y) => Math.hypot(x,y) || 1;
  let hits=[],explosions=[],pendingCurie=false,freeze=0,paused=false;
  const pause=document.querySelector('#pause'),pauseMenu=document.querySelector('#pause-menu');
  function toggle(){
    if(ended||!title.classList.contains('closed'))return;
    paused=!paused;releaseAttack();keys.clear();
    pauseMenu.classList.toggle('hidden',!paused);
  }
  pause.onclick=toggle;
  window.addEventListener('keydown',e=>{if(e.code==='Escape'&&!e.repeat)toggle()});
  function impact(unit,damage,big=false){
    unit.hitAt=elapsed;hits.push({x:unit.x,y:unit.y,damage,big,t:0,color:unit===player?'#ff7668':(unit.character||selectedCharacter)==='curie'?'#8cff72':big?'#ffcf43':'#65faff'});
    if(!onlineMode&&!mobileRender)freeze=big?.085:.026;
    sfx.play(big?'hit:.74':'hit:1.17',big?.49:.23);
  }
  function createUnit(opts){
    return {id:opts.id||'local',name:opts.name||'',character:opts.character||'einstein',team:opts.team??0,isPlayer:!!opts.isPlayer,isBot:!!opts.isBot,x:opts.x??155,y:opts.y??300,tx:opts.x??155,ty:opts.y??300,r:opts.r??17,hp:opts.hp??config.hp,maxHp:opts.maxHp??config.hp,dx:opts.dx??1,dy:0,shot:opts.shot??0,buff:0,buffCd:0,fieldCd:0,energy:opts.energy??100,vx:0,vy:0,walk:0,trail:[],animation:'',animationTime:0,marks:0,markTime:0,move:0,strafe:1,punch:null,pendingCurie:false};
  }
  function reset(onlineRoster=null,options=null){
    if(onlineRoster)challenge=null;
    setupArena(options||challenge);
    document.getElementById('resultHome').hidden=true;
    document.getElementById('again').dataset.watch=String(spectating);
    document.getElementById('restart').hidden=!!onlineRoster;
    document.getElementById('again').textContent=onlineRoster?'방으로 돌아가기 →':'다시 도전하기 →';
    pendingFinale=null;flash=0;finales.reset();sfx.stop();fx.reset();scienceFX.length=0;linkBursts.length=0;linkCooldown.clear();linkCasts.clear();nextGolemSync=0;pulses.length=0;if(paused)toggle();intro=0;pendingCurie=false;explosions=[];punches=[];canvas.style.transform="";
    if(Array.isArray(onlineRoster)&&onlineRoster.length){
      onlineMode=true;expectedInMatch=true;
      const myId=window.battleNet?.state.myId||'local';
      const counts=[0,0];
      units=onlineRoster.map(m=>{
        const idx=m.seat??counts[m.team]++;
        const ySlots=[300,180,420];
        const x=m.team===0?155:805,y=ySlots[idx%3];
        return createUnit({id:m.id,name:m.name,character:m.character||'einstein',team:m.team,isPlayer:m.id===myId,isBot:m.isBot,x,y,dx:m.team===0?1:-1,energy:0,hp:statsFor(m.character)[0],maxHp:statsFor(m.character)[0]});
      });
      player=units.find(u=>u.isPlayer)||units[0];
      if(spectating)player.isPlayer=true;
      enemy=units.find(u=>u.team!==player.team)||units[1]||player;
      selectedCharacter=player.character;
      for(const unit of units){finales.warm?.(unit.character);if(typeof loadCutin==='function')loadCutin(unit.character);}
      if(window.battle3D)window.battle3D.selectCharacter(selectedCharacter);
      updateSkills();
    }else{
      onlineMode=false;window.battle3D?.selectCharacter(selectedCharacter);
      player=createUnit({id:'player',name:displayName(),character:selectedCharacter,team:0,isPlayer:true,x:155,y:300,dx:1,hp:statsFor(selectedCharacter)[0],maxHp:statsFor(selectedCharacter)[0]});
      enemy=createUnit({id:'bot',name:'훈련 상대',character:'bot',team:1,isBot:true,x:805,y:300,r:18,dx:-1,hp:99999,maxHp:99999,shot:1.2});
      if(challenge){
        const id=challenge.opponent,hp=statsFor(id)[0];
        player.energy=0;
        enemy=createUnit({id:'ai-'+id,name:'AI · '+heroNames[id],character:id,team:1,isBot:true,x:805,y:300,dx:-1,hp,maxHp:hp,energy:0});
        loadCutin(id);
      }
      units=[player,enemy];
    }
    if(control)for(const u of units){u.spawn={x:u.x,y:u.y};u.life=0;}
    bullets=[]; fields=[]; gases=[]; punch=null; hits=[];freeze=0;particles=[]; ended=false; elapsed=0; keys.clear(); ui.overlay.classList.add('hidden');
  }
  function circleRect(x,y,r,rect){const nx=clamp(x,rect.x,rect.x+rect.w),ny=clamp(y,rect.y,rect.y+rect.h);return (x-nx)**2+(y-ny)**2<r*r;}
  function move(unit,dx,dy){let x=clamp(unit.x+dx,unit.r,W-unit.r), y=clamp(unit.y+dy,unit.r,H-unit.r);if(!walls.some(w=>circleRect(x,unit.y,unit.r,w)))unit.x=x;if(!walls.some(w=>circleRect(unit.x,y,unit.r,w)))unit.y=y;}
  // Distance from an origin to the first wall on a ray, in game coordinates.
  function wallDistance(x,y,dx,dy,maxDistance,pad=0){
    let closest=maxDistance;
    for(const wall of walls){
      let near=0,far=closest;
      for(const [origin,direction,min,max] of [[x,dx,wall.x-pad,wall.x+wall.w+pad],[y,dy,wall.y-pad,wall.y+wall.h+pad]]){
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
  function telescope(u,targets){
    const visible=t=>t?.hp>0&&targets.includes(t)&&dist(u,t)<=980&&visibleFrom(u.x,u.y,t);
    if(u.scope&&visible(u.focus))return u.focus;
    if(visible(u.starLock))return u.starLock;
    return aim(u,targets.filter(visible)).target;
  }
  function mirrorAim(u){
    const clear=v=>dist(u,v)<=790&&visibleFrom(u.x,u.y,v);
    const mirrors=(u.mirrors||[]).filter(clear);
    const aligned=mirrors.filter(m=>(m.x-u.x)*u.dx+(m.y-u.y)*u.dy>=dist(u,m)*.9);
    const direct=aim(u,aligned.filter(m=>{
      const deliberate=!u.isBot&&(m.x-u.x)*u.dx+(m.y-u.y)*u.dy>=dist(u,m)*.985;
      return deliberate||opticalRay(u,false,false,aim(u,[m]));
    }));
    if(direct.target)return direct;
    const enemy=aim(u,enemiesOf(u).filter(clear));
    return enemy.target?enemy:aim(u,mirrors);
  }
  function markedTarget(u){
    return aim(u,enemiesOf(u).filter(t=>t.marks>0&&dist(u,t)<500&&visibleFrom(u.x,u.y,t))).target;
  }
  function basicTarget(u){
    if(u.character==='galileo')return telescope(u,enemiesOf(u));
    if(u.character==='alhazen')return mirrorAim(u).target;
    return aim(u,enemiesOf(u)).target;
  }
  // Lead moving targets a short distance at launch. The shot never homes.
  function shotAim(unit,source,targets,speed){
    if(unit.character==='galileo'){
      const t=telescope(unit,targets);
      unit.starLock=t;
      if(!t)return {dx:unit.dx,dy:unit.dy};
      // Solve the constant-velocity intercept once at launch. No steering in flight.
      const x=t.x-source.x,y=t.y-source.y,vx=clamp(t.vx,-245,245),vy=clamp(t.vy,-245,245);
      const a=speed*speed-vx*vx-vy*vy,b=x*vx+y*vy;
      const time=(b+Math.sqrt(b*b+a*(x*x+y*y)))/a;
      const dx=x+vx*time,dy=y+vy*time,n=Math.hypot(dx,dy);
      return n?{dx:dx/n,dy:dy/n}:{dx:unit.dx,dy:unit.dy};
    }
    const aimNow=aim(unit,targets),t=aimNow.target;
    if(!t)return aimNow;
    const lead=Math.min(.33,dist(source,t)/speed*.8);
    const x=t.x-source.x+clamp(t.vx,-245,245)*lead;
    const y=t.y-source.y+clamp(t.vy,-245,245)*lead;
    const n=Math.hypot(x,y);
    return n?{dx:x/n,dy:y/n}:aimNow;
  }
  const combatants=()=>units.concat(units.flatMap(u=>u.hp>0&&u.golem?.hp>0?[u.golem]:[]));
  const enemiesOf=unit=>combatants().filter(u=>u.team!==unit.team&&u.hp>0);
  const grounded=u=>!u.immune&&fields.some(f=>f.team!==u.team&&dist(u,f)<f.r);
  const canResolveDamage=()=>!onlineMode||Boolean(window.battleNet?.state.isHost);
  function applyDamage(target,damage,big=false,marksDelta=0,resetMarks=false){
    if(!canResolveDamage()||!target.hp)return;
    damage=Math.ceil(damage*1.5);
    // Host applies the strongest reduction once, regardless of cut-in preferences.
    if(target.guardUntil>elapsed)damage=Math.ceil(damage/5);
    else if(target.phase)damage=Math.ceil(damage*.35);
    else if(target.armor)damage=Math.ceil(damage*.5);
    else if(target.character==='heisenberg'&&Math.hypot(target.vx||0,target.vy||0)>22)damage=Math.ceil(damage*.75);
    if(target.ward>0){
      const absorbed=Math.min(target.ward,damage);
      damage-=absorbed;target.ward-=absorbed;
    }
    target.hp=Math.max(0,target.hp-damage);
    if(resetMarks){target.marks=0;target.markTime=0;}
    else if(marksDelta){target.marks=Math.min(10,target.marks+marksDelta);target.markTime=6;}
    impact(target,damage,big);
    if(onlineMode&&window.battleNet)window.battleNet.sendHit({targetId:target.id,ward:target.ward||0,lift:target.lift||0,hp:target.hp,marks:target.marks,markTime:target.markTime,stun:target.stun||0,damage,big});
  }
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const pulses=[];
  let nextGolemSync=0;
  // Host snapshots correct divergence from locally predicted movement and cooldowns.
  function syncGolems(){
    if(!onlineMode||!canResolveDamage()||elapsed<nextGolemSync)return;
    nextGolemSync=elapsed+.125;
    const states=units.filter(u=>u.character==='turing').map(u=>{
      const g=u.golem;
      return {id:u.id,energy:u.energy,cd:u.buffCd,bot:g?.hp>0?
        [Math.round(g.x),Math.round(g.y),g.hp,g.awake,g.dx,g.dy]:null};
    });
    const bots=units.filter(u=>u.isBot&&u.hp>0).map(u=>{
      const cast=u.botCast;u.botCast=null;
      return [u.id,Math.round(u.x),Math.round(u.y),u.dx,u.dy,u.shots||0,cast];
    });
    let view;
    if(net.state.viewers&&net.state.members[0]?.isPublic&&elapsed>=nextView){
      nextView=elapsed+.65;
      view=units.map(({id,name,character,team,isBot,x,y,dx,dy,hp,marks,energy,buff,guardUntil})=>
        ({id,name,character,team,isBot,x,y,dx,dy,hp,marks,energy,buff,guard:Math.max(0,(guardUntil||0)-elapsed)}));
    }
    const lives=control?units.map(u=>[u.life,u.hp>0?null:u.respawn??respawnDelay]):undefined;
    if(states.length||bots.length||view||control)net.sendGame({type:'golems',states,bots,view,control,lives,arena:view?arenaId:undefined,rule:view?rule:undefined});
  }
  function pulseAt(a,r,duration=.48){
    pulses.push({x:a.x,y:a.y,r,duration,start:elapsed});
  }
  function summon(u){
    const g=createUnit({id:u.id+':golem',team:u.team,character:'golem',name:'골렘',hp:500,maxHp:500,x:u.x,y:u.y,dx:u.dx});
    g.dy=u.dy;g.born=elapsed;g.awake=0;
    for(let i=0;i<8;i++){
      const a=Math.atan2(-u.dy,-u.dx)+i*Math.PI/4;
      const x=u.x+65*Math.cos(a),y=u.y+65*Math.sin(a);
      if(x>17&&x<W-17&&y>17&&y<H-17&&!walls.some(w=>circleRect(x,y,17,w))&&visibleFrom(u.x,u.y,{x,y})){
        g.x=x;g.y=y;break;
      }
    }
    u.golem=g;pulseAt(g,76);return g;
  }
  function slam(g,r,damage,stun=0){
    pulseAt(g,r);g.attackAt=elapsed;
    for(const target of enemiesOf(g)){
      if(dist(g,target)>r+target.r||!visibleFrom(g.x,g.y,target))continue;
      target.stun=Math.max(target.stun||0,stun);
      applyDamage(target,damage,true);
    }
  }
  function turingAction(u,code,remote){
    let g=u.golem?.hp>0?u.golem:null;
    if(code==='Numpad8'&&(remote||!u.buffCd)){
      if(!g)summon(u);
      else{
        const dir=aim(u,enemiesOf(u)),target=dir.target;
        const a=target?Math.atan2(target.y-g.y,target.x-g.x):Math.atan2(dir.dy,dir.dx);
        g.dash=.32;g.dx=Math.cos(a);g.dy=Math.sin(a);
      }
      u.buffCd=g?4:1;
    }else if(code==='Numpad9'&&g&&(remote||!u.fieldCd)){
      [u.x,g.x]=[g.x,u.x];[u.y,g.y]=[g.y,u.y];
      u.tx=u.x;u.ty=u.y;g.dash=0;u.fieldCd=10;
      pulseAt(u,65);slam(g,110,65,.7);
    }else if(code==='Numpad6'&&(remote||u.energy>=100)&&!g?.awake){
      u.energy=0;g??=summon(u);g.awake=6;u.buffCd=0;
      if(u===player&&sceneOn.checked)intro=cutDuration();
      pulseAt(g,155,.8);
    }else return false;
    u.castAt=elapsed;return true;
  }
  function card(u,origin,targets){
    const dir=shotAim(origin,origin,targets,600);
    if(origin!==u&&u.order?.hp>0&&u.orderUntil>elapsed&&visibleFrom(origin.x,origin.y,u.order)){
      const d=dist(origin,u.order);
      if(d){dir.dx=(u.order.x-origin.x)/d;dir.dy=(u.order.y-origin.y)/d;}
    }
    bullets.push({owner:u,team:u.team,card:true,echo:origin!==u,x:origin.x,y:origin.y,
      dx:dir.dx,dy:dir.dy,speed:600,damage:origin===u?22:10,life:1.45});
  }
  function updateGolem(u,dt){
    const g=u.golem;if(!g)return;
    if(!g.hp||!u.hp){pulseAt(g,70);u.golem=null;u.buffCd=7;return;}
    g.shot=Math.max(0,g.shot-dt);
    g.markTime=Math.max(0,g.markTime-dt);if(!g.markTime)g.marks=0;
    if(g.awake){
      g.awake=Math.max(0,g.awake-dt);
      if(!g.awake){slam(g,170,110);sfx.play('crush:1.24',u.isPlayer?.58:.32);}
    }
    if(g.lift)g.lift=Math.max(0,g.lift-dt);
    g.stun=Math.max(0,(g.stun||0)-dt);
    if(g.stun)return;
    if(g.dash>0){
      const step=Math.min(dt,g.dash)*760;
      for(let i=0;i<4;i++)move(g,g.dx*step/4,g.dy*step/4);
      g.dash-=dt;
      if(g.dash<=0||enemiesOf(g).some(t=>dist(t,g)<52&&visibleFrom(g.x,g.y,t))){
        g.dash=0;slam(g,85,48);
      }
      return;
    }
    const enemies=enemiesOf(g).filter(t=>dist(u,t)<510&&visibleFrom(g.x,g.y,t));
    const target=enemies.find(t=>u.order===t&&u.orderUntil>elapsed)||
      enemies.filter(t=>dist(g,t)<(g.awake?430:310)).sort((a,b)=>dist(a,g)-dist(b,g))[0];
    const dest=target||u,d=dist(dest,g);
    if(d>1){g.dx=(dest.x-g.x)/d;g.dy=(dest.y-g.y)/d;}
    const reach=g.awake?86:65;
    if(target&&d<=reach){
      if(!g.shot){
        if(g.awake)slam(g,100,29);
        else{g.attackAt=elapsed;applyDamage(target,26);pulseAt(target,35,.25);}
        g.shot=g.awake?.57:.96;
      }
    }else if(d>(target?reach:72)){
      const speed=(target?(g.awake?240:195):245)*dt;
      move(g,g.dx*speed,g.dy*speed);g.walk+=speed*.055;
      if(!target&&dist(g,u)>285){g.x=u.x;g.y=u.y;pulseAt(g,55);}
    }
  }
  // Timed fields, impacts and summons share the match clock, including hit-stop.
  const scienceFX=[];
  // Only exact recipes trigger. An ultimate can stand in for that hero's skill.
  const links={
    curvature:['이론 응용','시공간 특이점',{einstein:2,hawking:1},'#ae82ff','meteor:.72 void:1.3','호킹은 일반상대론으로 블랙홀의 특이점을 연구했어.','gravity'],
    collapse:['이론 응용','항성 수축',{einstein:2,oppenheimer:2},'#ff9576','crush:.62 void:1.3','오펜하이머와 스나이더는 일반상대론으로 별의 중력 붕괴를 계산했어.','gravity'],
    horizon:['이론 연결','붕괴의 경계',{oppenheimer:2,hawking:1},'#ed78ff','crush:.8 void:1.1','별의 중력 붕괴가 호킹이 연구한 블랙홀로 이어져.','gravity'],
    singularity:['이론 종합','블랙홀의 탄생',{einstein:2,oppenheimer:2,hawking:1},'#ce9aff','meteor:.62 void:.74 crush:1.3','휘어진 시공간에서 별이 붕괴하고 사건의 지평선이 형성돼.','gravity'],
    freefall:['이론 연결','낙하의 법칙',{newton:1,galileo:2},'#ffbc67','meteor:.72 crush:.9','갈릴레이가 연구한 자유 낙하의 가속도를 뉴턴의 중력 법칙으로 설명해.','fall'],
    induction:['발명 원리','공진 유도',{tesla:1,faraday:1},'#38edff','storm:.68 spark:1.6','테슬라 코일은 패러데이의 전자기 유도로 두 코일 사이에 에너지를 전달해.','electric'],
    radium:['이론 연결','88번 원소 · 라듐',{curie:1,mendeleev:2},'#cdff66','crush:.62 atom:.76','퀴리가 발견에 참여한 라듐은 주기율표에서 화학적 성질이 비슷한 바륨 바로 아래에 있어.','nuclear'],
    sterile:['후대 응용','방사선 멸균',{curie:1,pasteur:2},'#50ffdf','cloud:.9 rise:1.3','파스퇴르의 미생물 연구와 퀴리의 방사능 연구가 후대의 의료 기구 멸균 기술에서 만나.','sterile'],
    evolution:['후대 종합','진화의 종합',{darwin:1,mendel:1},'#75ff9f','beast:1.15 rise:1.3','현대 진화론은 멘델의 유전 법칙과 다윈의 자연선택을 결합했어.','life'],
    objection:['논문 속 논쟁','러브레이스의 반론',{turing:1,lovelace:1},'#ff88b2','servo:.85 card:1.4','기계는 시킨 일만 한다는 러브레이스의 견해에 튜링이 1950년 논문에서 답했어.','logic'],
    copenhagen:['공동 연구','코펜하겐의 해석',{bohr:2,heisenberg:1},'#76caff','phase:.85 atom:1.4','보어와 하이젠베르크는 코펜하겐에서 양자역학의 해석을 함께 탐구했어.','orbit'],
    equivalence:['수학적 동등성','파동과 행렬',{schrodinger:1,heisenberg:1},'#ff61de','phase:.75 slash:1.4','슈뢰딩거는 자신의 파동역학과 하이젠베르크의 행렬역학이 동등함을 보였어.','quantum'],
    hydrogen:['이론 연결','수소의 준위',{bohr:2,schrodinger:1},'#a3a4ff','atom:.92 beam:1.2','보어 모형의 수소 에너지 준위가 슈뢰딩거 방정식에서도 나와.','orbit'],
    spectrum:['이론 종합','수소 스펙트럼',{bohr:2,heisenberg:1,schrodinger:1},'#ff89ee','phase:.65 slash:1.4 beam:1.2','보어가 설명한 수소의 선 스펙트럼을 행렬역학과 파동역학으로도 설명할 수 있어.','orbit'],
    floatClock:['발명 원리','부력의 시보',{jang:1,archimedes:1},'#46baff','cloud:.7 crush:.84','자격루의 부표가 물과 함께 떠올라 시보 장치를 작동시키는 원리가 부력이야.','hydro'],
    lenses:['발명 원리','굴절 망원경',{alhazen:2,galileo:1},'#ffec87','beam:1.34 spark:1.15','알하이삼이 연구한 빛의 굴절로 갈릴레이 망원경의 렌즈가 빛을 꺾어.','light']
  };
  const linkEffects={gravity:'중력 붕괴로 기절',fall:'낙하 충격으로 기절',electric:'번개 3연타',nuclear:'라듐 폭발',sterile:'정화 파동과 아군 전체 보호막',life:'덩굴 타격과 아군 전체 보호막',logic:'명령 격자 4연타',orbit:'전자 궤도 2연타',quantum:'균열 절단 2연타',hydro:'물기둥으로 띄우기',light:'집속 광선 2연타'};
  function linkRecipe(people){
    if(new Set(people.map(m=>m.hero)).size!==people.length)return;
    return Object.keys(links).find(id=>{
      const required=links[id][2];
      return Object.keys(required).length===people.length&&people.every(m=>required[m.hero]&&(m.key===3||m.key===required[m.hero]));
    });
  }
  const linkBursts=[],linkCooldown=new Map(),linkCasts=new Map();
  const linkDelay=1.65,joinTime=1,linkRest=16;
  function showLink(p){
    const old=linkBursts.find(v=>v.team===p.team);
    if(old){
      if(old.people.length>=p.people.length)return;
      Object.assign(old,p);
      sfx.play('phase:1.3 rise:1.6',.68,true);
    }else{
      linkBursts.push({...p,start:elapsed,hits:0});
      sfx.play('rise:.86 atom:1.32',.66,true);
    }
    linkCooldown.set(p.team,(old?.start??elapsed)+linkRest);
  }
  function castLink(u,key){
    if(!canResolveDamage()||units.length<3)return;
    const team=u.team,hero=u.character;
    const member={hero,key,x:u.x,y:u.y,ult:key===3};
    const active=linkBursts.find(p=>p.team===team);
    let event;
    if(active){
      if(elapsed-active.start>joinTime||active.people.length!==2||active.people.some(v=>v.hero===hero))return;
      const group=linkRecipe([...active.people,member]);
      if(!group)return;
      event={type:'fusion',team,group,x:active.x,y:active.y,people:[...active.people,member]};
    }else{
      if((linkCooldown.get(team)||0)>elapsed)return;
      const recent=(linkCasts.get(team)||[]).filter(v=>elapsed-v.time<=3&&v.unit.hp);
      const match=recent.find(v=>linkRecipe([v,member]));
      if(!match){
        linkCasts.set(team,[{...member,time:elapsed,unit:u},...recent.filter(v=>v.hero!==hero||v.key!==key)]);
        return;
      }
      const group=linkRecipe([match,member]);
      const targets=enemiesOf(u);
      const target=aim(u,targets).target||targets.sort((a,b)=>dist(a,u)-dist(b,u))[0];
      if(!target)return;
      event={type:'fusion',team,group,x:target.x,y:target.y,people:[{hero:match.hero,key:match.key,x:match.unit.x,y:match.unit.y,ult:match.ult},member]};
      linkCasts.delete(team);
    }
    showLink(event);
    if(onlineMode)window.battleNet.sendGame(event);
  }
  function fusionRadius(p){return p.people.length===3?202:157;}
  function checkLinks(){
    for(let i=linkBursts.length-1;i>=0;i--){
      const p=linkBursts[i],age=elapsed-p.start;
      const triple=p.people.length===3;
      const fx=links[p.group][6];
      const count=({logic:4,electric:3,quantum:2,orbit:2,light:2})[fx]||1;
      if(p.hits<count&&age>=linkDelay+p.hits*.23){
        if(!p.hits)sfx.play(links[p.group][4],triple?.95:.8,true);
        else sfx.play('hit:1.3',.42);
        p.hits++;
        if(canResolveDamage()){
          const power=(triple?186:116)+p.people.filter(v=>v.ult).length*12;
          const damage=Math.round(power*(({life:.58,sterile:.58,gravity:.83,fall:.83,hydro:.8})[fx]??1));
          if(fx==='life'||fx==='sterile'){
            const shields=units.filter(v=>v.hp&&v.team===p.team).map(v=>{
              v.ward=Math.min(135,(v.ward||0)+(triple?90:55));v.wardTime=3;
              return [v.id,v.ward];
            });
            if(onlineMode)window.battleNet.sendGame({type:'fusionShield',shields});
          }
          for(const v of nearby(p,p,fusionRadius(p))){
            if((fx==='gravity'||fx==='fall'||fx==='hydro')&&!v.immune){
              v.stun=Math.max(v.stun||0,triple?.75:.45);
              if(fx==='hydro')v.lift=v.stun;
            }
            applyDamage(v,Math.round(damage*p.hits/count)-Math.round(damage*(p.hits-1)/count),true);
          }
        }
      }
      if(age>3.05)linkBursts.splice(i,1);
    }
  }

  function effect(u,kind,at,r,life,extra={}){
    const fx={x:at.x,y:at.y,u,kind,r,life,duration:life,color:academy[u.character][3],...extra};
    scienceFX.push(fx);return fx;
  }
  function nearby(u,p,r){
    return enemiesOf(u).filter(v=>dist(p,v)<=r+v.r&&visibleFrom(p.x,p.y,v));
  }
  function displace(u,dx,dy){
    const n=Math.ceil(Math.hypot(dx,dy)/7);
    for(let j=0;j<n;j++)move(u,dx/n,dy/n);
    if(!u.isPlayer){u.tx=u.x;u.ty=u.y;}
  }
  function chain(u,source,range,damage,basic=false){
    const struck=new Set();
    let start=source;
    for(let i=0;i<3;i++){
      const pool=nearby(u,start,i?165:range).filter(v=>!struck.has(v));
      const target=!i&&basic?aim(u,pool).target:pool.sort((a,b)=>dist(a,start)-dist(b,start))[0];
      if(!target){
        if(!i)effect(u,'arc',source,0,.16,{end:{x:source.x+u.dx*90,y:source.y+u.dy*90}});
        break;
      }
      effect(u,'arc',start,0,.21,{end:{x:target.x,y:target.y}});
      applyDamage(target,i?Math.ceil(damage*.75):damage);
      if(!i&&basic)chargeFor(u);
      struck.add(target);start=target;
    }
  }
  function scienceShot(u,source,damage,speed,angle=0,echo=false){
    const dir=shotAim(u,source,enemiesOf(u),speed);
    const a=Math.atan2(dir.dy,dir.dx)+angle;
    bullets.push({owner:u,team:u.team,x:source.x,y:source.y,dx:Math.cos(a),dy:Math.sin(a),
      speed,damage,life:1.6,science:u.character,echo});
  }
  function basicScience(u){
    const id=u.character;
    u.castAt=elapsed;u.skill=0;u.shot=.43;
    if(id==='faraday'){
      if(u.inductor&&u.inductor.life>0&&dist(u,u.inductor)<=u.inductor.r)
        u.inductor.charge=Math.min(4,u.inductor.charge+1);
      const group=nearby(u,u,119),d=aim(u,group);
      effect(u,'sweep',u,119,.31,{angle:Math.atan2(d.dy,d.dx)});
      let hit=false;
      for(const v of group)if((v.x-u.x)*d.dx+(v.y-u.y)*d.dy>=0){
        applyDamage(v,39);hit=true;
      }
      if(hit)chargeFor(u);
    }else if(id==='lovelace'){
      const cmd=u.command||'일반';u.command=null;
      u.program=[...(u.program||[]),cmd].slice(-3);
      executeCard(u,cmd,false);
    }else if(id==='alhazen'){
      u.shot=.55;opticalRay(u,false);
    }else if(id==='tesla')chain(u,u,340,21,true);
    else if(id==='archimedes'){
      u.shot=.5;
      const targets=nearby(u,u,113),d=aim(u,targets);
      effect(u,'sweep',u,113,.32,{angle:Math.atan2(d.dy,d.dx)});
      let hit=false;
      for(const v of targets)if((v.x-u.x)*d.dx+(v.y-u.y)*d.dy>=dist(u,v)*.2){
        applyDamage(v,34);hit=true;
      }
      if(hit)chargeFor(u);
    }else if(id==='heisenberg'){
      u.shot=.36;
      const targets=nearby(u,u,118),d=aim(u,targets),still=Math.hypot(u.vx||0,u.vy||0)<22;
      effect(u,'claw',u,118,.26,{angle:Math.atan2(d.dy,d.dx)});
      let hit=false;
      for(const v of targets)if((v.x-u.x)*d.dx+(v.y-u.y)*d.dy>=dist(u,v)*.15){
        applyDamage(v,still?42:29,still);hit=true;
      }
      if(hit)chargeFor(u);
    }else if(id==='darwin'){
      const targets=nearby(u,u,105),d=aim(u,targets);
      const a=Math.atan2(d.dy,d.dx);
      effect(u,'claw',u,112,.31,{angle:a});
      let hit=false;
      for(const v of targets)if((v.x-u.x)*d.dx+(v.y-u.y)*d.dy>dist(u,v)*.22){
        applyDamage(v,u.frenzy?54:39);hit=true;
      }
      if(hit)chargeFor(u);
    }else if(id==='schrodinger'){
      // Each emitter can hit a target once per volley, even at point blank.
      for(const source of [u,u.cat].filter(Boolean)){
        const volley=new Set();
        for(const a of (u.quantum?[0,-.24,.24]:[0])){
          const damage=source===u?(u.quantum?34:26):(u.quantum?19:14);
          scienceShot(u,source,damage,710,a,source!==u);
          bullets.at(-1).volley=volley;
        }
      }
    }else{
      const [damage,speed,delay]={jang:[30,640,.46],mendel:[30,615,.44],bohr:[28,660,.39],newton:[35,575,.51],hawking:[28,530,.43],galileo:[32,790,.65],mendeleev:[29,670,.47],pasteur:[29,660,.44],oppenheimer:[24,640,.52]}[id];
      u.shot=delay;scienceShot(u,u,damage,speed);
      if(id==='galileo')Object.assign(bullets.at(-1),{startX:u.x,startY:u.y,observed:u.scope?u.focus:null});
      if(id==='mendeleev')bullets.at(-1).elem=u.element||0;
    }
  }
  function scienceAction(u,code,remote){
    const k=['Numpad8','Numpad9','Numpad6'].indexOf(code);
    if(k<0||(!remote&&[u.buffCd>0,u.fieldCd>0,u.energy<100][k]))return false;
    const id=u.character,def=academy[id],d=aim(u,enemiesOf(u));
    const aimAt=(max=400)=>{
      const len=d.target?Math.min(max,dist(u,d.target)):Math.min(215,max);
      return {x:clamp(u.x+d.dx*len,17,W-17),y:clamp(u.y+d.dy*len,17,H-17)};
    };
    const travel=n=>{if(grounded(u)){hits.push({x:u.x,y:u.y-20,damage:'구속!',big:false,t:0,color:'#d8a6ff'});return;}displace(u,u.dx*n,u.dy*n);};
    const shock=(at,r,damage,push=0)=>{
      effect(u,'wave',at,r,.44);
      for(const v of nearby(u,at,r)){
        applyDamage(v,damage,true);
        if(push){const f=push/Math.max(1,dist(at,v));displace(v,(v.x-at.x)*f,(v.y-at.y)*f);}
      }
    };
    const cat=()=>{const p={x:u.x,y:u.y,r:17};displace(p,d.dx*160,d.dy*160);u.cat={x:p.x,y:p.y,life:8};};
    if(!k&&id==='galileo'&&!telescope(u,enemiesOf(u)))return false;
    if(k===1&&((id==='jang'&&!u.timer)||(id==='alhazen'&&!u.mirrors?.length)||(id==='faraday'&&!u.inductor)))return false;
    if(id==='schrodinger'&&k===1&&!u.cat)return false;
    u.castAt=elapsed;u.skill=k+1;
    if(k===0)u.buffCd=def[7];
    if(k===1)u.fieldCd=def[8];
    if(k===2){
      u.energy=0;
      if(u===player&&sceneOn.checked)intro=cutDuration();
      effect(u,'wave',u,145,.55);
    }

    switch(id){
      case 'faraday':
        if(k===1){
          shock(u.inductor,158+24*u.inductor.charge,50+18*u.inductor.charge);
          u.inductor.charge=0;u.armor=2;
        }else{
          const f=effect(u,'induction',aimAt(k?150:95),k?208:145,k?3:8,{charge:0,inside:new Map(),generator:k===2});
          if(!k){if(u.inductor)u.inductor.life=0;u.inductor=f;}
          else f.final=130;
        }
        break;
      case 'lovelace':
        if(k<2)u.command=k?'보호':'관통';
        else u.queue={list:['일반','일반','일반',...(u.program||[])].slice(-3),delay:0};
        break;
      case 'alhazen':
        if(!k){
          const at={x:u.x,y:u.y,r:8};displace(at,u.dx*118,u.dy*118);
          const m={...at,angle:Math.atan2(u.dy,u.dx)};
          u.mirrors=[...(u.mirrors||[]),m].slice(-4);
        }else if(k===1){
          mirrorVolley(u);
        }
        else opticalRay(u,true);
        break;
      case 'mendel':{
        if(k<2)u.genes=[...(u.genes||[]),k].slice(-2);
        const genes=u.genes||[],n=k===2?(genes.length===2?genes[0]+genes[1]:1):k;
        effect(u,'garden',aimAt(k===1?50:210),k===2?200:155,6,{attack:k===2?2-n:1-k,protect:k===2?n:k,pulses:0,giant:k===2});
        break;
      }
      case 'jang':
        if(!k)u.timer=effect(u,'clock',aimAt(460),139,3,{final:95});
        if(k===1){
          const late=remote?u.delayBell:!u.isBot&&keys.has('Numpad7');
          u.delayBell=late;u.timer.life=late?Math.min(5,u.timer.life+2):.3;
          u.timer.duration=Math.max(u.timer.duration,u.timer.life);
        }
        if(k===2)for(let i=0;i<3;i++)effect(u,'clock',aimAt(510),103+i*52,.5+i*.56,{final:65,bell:i+1});
        break;
      case 'bohr':
        if(!k){effect(u,'wave',u,70,.32);travel(155);for(const a of [-.24,0,.24])scienceShot(u,u,28,660,a,true);}
        if(k===1)effect(u,'orbit',u,145,4,{follow:true,tick:.5,damage:18});
        if(k===2)effect(u,'orbit',aimAt(680),175,3,{tick:.5,damage:34});
        break;
      case 'newton':
        if(!k)effect(u,'gravity',aimAt(),137,2,{pull:175});
        if(k===1){shock(u,142,60,112);travel(-65);}
        if(k===2)effect(u,'apple',aimAt(720),151,.7,{final:210});
        break;
      case 'archimedes':
        if(!k)u.armor=2.5;
        if(k===1)effect(u,'spiral',u,190,1.5,{follow:true,pull:213,tick:.5,damage:16});
        if(k===2)effect(u,'lever',aimAt(235),159,.7,{final:145});
        break;
      case 'mendeleev':
        if(!k){u.element=((u.element||0)+1)%3;effect(u,'wave',u,78,.36);}
        if(k===1){
          const t=d.target&&dist(u,d.target)<460?d.target:null;
          if(t){
            if(t.elem===0){shock(t,112,60);t.elem=null;t.elemTime=0;}
            else if(t.elem===1){t.stun=Math.max(1.2,t.stun||0);t.slow=Math.max(2,t.slow||0);applyDamage(t,38,true);effect(u,'wave',t,86,.45);t.elem=null;t.elemTime=0;}
            else if(t.elem===2){applyDamage(t,44,true);chain(u,t,220,34);t.elem=null;t.elemTime=0;}
            else{t.elem=u.element||0;t.elemTime=6;applyDamage(t,26);effect(u,'wave',t,68,.38);}
          }else effect(u,'wave',aimAt(240),75,.36);
        }
        if(k===2)effect(u,'periodic',aimAt(520),185,2,{tick:.5,damage:24,final:82});
        break;
      case 'heisenberg':
        if(!k){effect(u,'afterimage',u,42,1.5);travel(190);effect(u,'wave',u,72,.32);}
        if(k===1)u.phase=1.8;
        if(k===2){
          const t=d.target&&dist(u,d.target)<320?d.target:null;
          if(t){
            effect(u,'phantom',t,95,.7,{tick:.22,target:t});
            if(!grounded(u)){u.x=clamp(t.x-d.dx*52,17,W-17);u.y=clamp(t.y-d.dy*52,17,H-17);u.tx=u.x;u.ty=u.y;}
          }else{travel(180);shock(u,120,60);}
        }
        break;
      case 'pasteur':
        if(!k){
          for(const ally of units)if(ally.team===u.team&&ally.hp>0&&dist(u,ally)<260){ally.immune=3.5;ally.stun=0;ally.slow=0;effect(u,'wave',ally,62,.35);if(ally!==u)effect(u,'tether',ally,40,.5,{from:{x:u.x,y:u.y}});}
        }
        if(k===1)effect(u,'healzone',aimAt(180),145,3.5,{tick:.5,damage:18,heal:8});
        if(k===2){
          for(const ally of units)if(ally.team===u.team&&ally.hp>0){
            ally.hp=Math.min(ally.maxHp||100,ally.hp+32);ally.armor=Math.max(2.5,ally.armor||0);ally.immune=Math.max(2.5,ally.immune||0);ally.stun=0;ally.slow=0;
            hits.push({x:ally.x,y:ally.y,damage:'+32',big:true,t:0,color:'#34f5c5'});
            if(ally!==u)effect(u,'tether',ally,40,.65,{from:{x:u.x,y:u.y}});
          }
        }
        break;
      case 'oppenheimer':
        if(!k)u.fission=4;
        if(k===1){
          effect(u,'wave',u,260,.45);
          for(const v of nearby(u,u,260)){
            v.unstable=Math.min(5,(v.unstable||0)+2);v.unstableTime=6;
            if(v.unstable>=5){applyDamage(v,54,true);v.unstable=0;v.unstableTime=0;effect(u,'wave',v,110,.45);}
          }
        }
        if(k===2)effect(u,'trinity',aimAt(520),250,1.2,{final:145});
        break;
      case 'darwin':
        if(!k){u.flight=.76;travel(190);shock(u,105,50);}
        if(k===1)u.armor=2.5;
        if(k===2)u.frenzy=6;
        break;
      case 'hawking':
        if(!k)effect(u,'horizon',aimAt(),132,3,{tick:.5,damage:12});
        if(k===1){shock(u,112,55);travel(170);effect(u,'wave',u,74,.34);}
        if(k===2)effect(u,'hole',aimAt(690),170,3,{tick:.5,damage:14,pull:158,final:110});
        break;
      case 'tesla':
        if(!k)u.coil={x:u.x,y:u.y,life:7,delay:0};
        if(k===1){shock(u,160,52);if(u.coil)shock(u.coil,160,52);}
        if(k===2)effect(u,'storm',u,390,3,{follow:true,tick:.5});
        break;
      case 'schrodinger':
        if(!k)cat();
        if(k===1&&!grounded(u)){
          [u.x,u.cat.x]=[u.cat.x,u.x];[u.y,u.cat.y]=[u.cat.y,u.y];
          u.tx=u.x;u.ty=u.y;shock(u,118,50);shock(u.cat,118,50);
        }else if(k===1)hits.push({x:u.x,y:u.y-20,damage:'구속!',big:false,t:0,color:'#d8a6ff'});
        if(k===2){cat();u.quantum=5;}
        break;
      case 'galileo':{
        const point=u.focus?.hp>0?u.focus:aimAt(980);
        if(!k){u.focus=telescope(u,enemiesOf(u));u.scope=u.focus?5:0;effect(u,'wave',u,90,.45);}
        if(k===1)effect(u,'meteor',point,89,.5,{final:78});
        if(k===2)for(let i=0;i<5;i++)effect(u,'meteor',point,134,.45+i*.33,{final:35,offset:i-2});
        break;
      }
    }
    return true;
  }
  function showParticleHeal(owner,ally,at,amount){
    hits.push({x:ally.x,y:ally.y,damage:'+'+amount,big:false,t:0,color:'#34f5c5'});
    effect(owner,'tether',ally,40,.35,{from:{x:at.x,y:at.y}});
  }
  function protect(u,at,r,amount,cap=135){
    for(const v of units)if(v.hp&&v.team===u.team&&dist(v,at)<=r){
      const current=v.ward||0;
      if(current>=cap)continue;
      v.ward=Math.min(cap,current+amount);v.wardTime=3;
    }
  }
  function executeCard(u,cmd,big){
    if(cmd==='보호'){
      protect(u,u,180,big?85:72);effect(u,'wave',u,180,.4);return;
    }
    const pierce=cmd==='관통';
    scienceShot(u,u,pierce?(big?82:62):(big?54:32),710,0,big);
    if(pierce)Object.assign(bullets.at(-1),{pierce:true,volley:new Set()});
  }
  // Select only visible targets and never revisit a mirror on the same ray.
  function nextReflection(u,from,mirrors,hit=new Set(),range=Infinity){
    const candidates=[
      ...enemiesOf(u).filter(v=>!hit.has(v)),
      ...mirrors.filter(m=>m!==from)
    ];
    return candidates.filter(v=>dist(from,v)>1&&dist(from,v)<=range&&visibleFrom(from.x,from.y,v))
      .sort((a,b)=>dist(from,a)-dist(from,b))[0]||null;
  }
  function mirrorCanReach(u,source){
    let from=source;
    const unvisited=u.mirrors.filter(m=>m!==source);
    for(let i=0;i<4;i++){
      const target=nextReflection(u,from,unvisited,new Set(),550);
      if(!target)return false;
      const index=unvisited.indexOf(target);
      if(index<0)return true;
      unvisited.splice(index,1);from=target;
    }
    return false;
  }
  function mirrorVolley(u){
    const counts=new Map();
    for(const source of u.mirrors){
      let from=source;
      const unvisited=u.mirrors.filter(m=>m!==source);
      effect(u,'wave',source,62,.4);
      for(let bounce=0;bounce<4;bounce++){
        const target=nextReflection(u,from,unvisited,new Set(),550);
        if(!target)break;
        effect(u,'ray',from,0,.35,{end:{x:target.x,y:target.y},big:false});
        const index=unvisited.indexOf(target);
        if(index<0){
          const hits=counts.get(target)||0;
          applyDamage(target,hits?15:40,true);
          counts.set(target,hits+1);
          break;
        }
        unvisited.splice(index,1);from=target;
      }
    }
  }
  function opticalRay(u,big,preview=false,probe=null){
    const hit=new Set(),mirrors=[...(u.mirrors||[])];
    let a=u,d=probe||(big?aim(u,enemiesOf(u)):mirrorAim(u)),left=big?1350:790;
    for(let j=0;j<5&&left>0;j++){
      if(big&&j===0){
        const target=mirrors.find(v=>visibleFrom(a.x,a.y,v))||enemiesOf(u).filter(v=>visibleFrom(a.x,a.y,v)).sort((x,y)=>dist(a,x)-dist(a,y))[0];
        if(target&&dist(a,target)>0)d={dx:(target.x-a.x)/dist(a,target),dy:(target.y-a.y)/dist(a,target)};
      }
      const along=v=>(v.x-a.x)*d.dx+(v.y-a.y)*d.dy;
      const offset=v=>Math.abs((v.x-a.x)*d.dy-(v.y-a.y)*d.dx);
      let len=wallDistance(a.x,a.y,d.dx,d.dy,left);
      const m=mirrors.filter(v=>along(v)>0&&along(v)<=len&&offset(v)<27).sort((x,y)=>along(x)-along(y))[0];
      if(m)len=along(m);
      if(!preview)for(const v of enemiesOf(u).filter(v=>!hit.has(v)&&along(v)>=0&&along(v)<=len&&offset(v)<v.r+(big?24:5)).sort((x,y)=>along(x)-along(y))){
        if(probe)return j>0;
        applyDamage(v,big?155+j*35:32+j*8,big);hit.add(v);
        if(!big){chargeFor(u);len=along(v);break;}
      }
      const end={x:a.x+d.dx*len,y:a.y+d.dy*len};
      if(!probe)effect(u,'ray',a,0,preview?.09:big?.56:.17,{end,big,preview});
      if(!m||(!big&&hit.size))break;
      // Each reflection has its own range, so a long multi-mirror route
      // can still reach its final target.
      left=big?1350:790;
      mirrors.splice(mirrors.indexOf(m),1);
      const target=nextReflection(u,m,mirrors,hit,left);
      if(!target)break;
      const angle=Math.atan2(target.y-end.y,target.x-end.x);
      m.angle=(Math.atan2(d.dy,d.dx)+angle)/2;
      d={dx:Math.cos(angle),dy:Math.sin(angle)};a=end;
    }
  }
  function tickScience(dt){
    for(const u of units){
      for(const key of ['unstableTime','phase','immune','fission','elemTime','lift','armor','flight','frenzy','quantum','scope','slow'])if(u[key])u[key]=Math.max(0,u[key]-dt);
      if(u.wardTime>0&&(u.wardTime-=dt)<=0)u.ward=0;
      if(u.queue&&u.hp&&(u.queue.delay-=dt)<=0){
        executeCard(u,u.queue.list.shift(),true);u.queue.delay+=.35;
        if(!u.queue.list.length)u.queue=null;
      }
      if(u.mirrors?.length){
        if(u===player&&u.hp&&elapsed>=(u.previewAt||0)){opticalRay(u,false,true);u.previewAt=elapsed+.075;}
      }
      if(!u.elemTime)u.elem=null;
      if(!u.unstableTime)u.unstable=0;
      if(u.immune){u.stun=0;u.slow=0;}
      if(!u.scope)u.focus=null;
      if(u.coil){
        if((u.coil.life-=dt)<=0||!u.hp)u.coil=null;
        else if((u.coil.delay-=dt)<=0){chain(u,u.coil,245,11);u.coil.delay=.85;}
      }
      if(u.cat&&((u.cat.life-=dt)<=0||!u.hp))u.cat=null;
    }
    for(let i=scienceFX.length-1;i>=0;i--){
      const f=scienceFX[i],{u,kind}=f;
      if(kind==='spiral'&&!u.hp){scienceFX.splice(i,1);continue;}
      if(f.follow){f.x=u.x;f.y=u.y;}
      f.life-=dt;
      if(kind==='induction'){
        for(const v of [u,...enemiesOf(u)]){
          const inside=dist(f,v)<f.r;
          if(f.inside.has(v)&&inside!==f.inside.get(v))f.charge=Math.min(4,f.charge+1);
          f.inside.set(v,inside);
        }
        if(f.generator)f.final=130+18*f.charge;
        if(f.life<=0&&u.inductor===f)u.inductor=null;
      }
      // Pulse at age 0, 1, ... only. Fractional frame times must not add a final tick.
      if(kind==='garden'&&u.hp&&f.pulses<f.duration&&f.duration-f.life+1e-6>=f.pulses){
        f.pulses++;
        const v=nearby(u,f,f.r).sort((a,b)=>dist(f,a)-dist(f,b))[0];
        if(v&&f.attack){applyDamage(v,f.attack===2?32:f.giant?21:15);effect(u,'ray',f,0,.18,{end:v});}
        if(f.protect)protect(u,f,f.r,f.protect===2?22:f.giant?15:10,100);
      }
      if(kind==='clock'&&f.life<=0){
        if(u.timer===f)u.timer=null;
        sfx.play(['atom:1.4','crush:.84','spark:1.2'][(f.bell||1)-1],.45);
      }
      const pulse=f.tick&&f.duration-f.life+1e-6>=(f.count||0)*f.tick+f.tick;
      if(pulse)f.count=(f.count||0)+1;
      if(pulse&&kind==='storm'){
        chain(u,u,f.r,23);if(u.coil)chain(u,u.coil,300,10);
      }
      if(pulse&&kind==='phantom'&&f.target?.hp>0){
        const ang=((f.count||1)-1)*Math.PI*2/3;
        f.x=f.target.x;f.y=f.target.y;
        applyDamage(f.target,34,true);
        burst(f.target.x,f.target.y,'#b84dff');
        effect(u,'claw',f.target,98,.22,{angle:ang});
        sfx.play('slash:1.6',u.isPlayer?.65:.32);
      }
      if(pulse&&kind==='healzone'){
        for(const ally of units)if(ally.team===u.team&&ally.hp>0&&dist(f,ally)<f.r){
          ally.hp=Math.min(ally.maxHp||100,ally.hp+f.heal);
          hits.push({x:ally.x,y:ally.y,damage:'+'+f.heal,big:false,t:0,color:'#34f5c5'});
          if(ally!==u)effect(u,'tether',ally,40,.4,{from:{x:f.x,y:f.y}});
        }
      }
      if(f.pull||kind==='horizon'||(pulse&&f.damage)||(f.final&&f.life<=0)){
        for(const v of nearby(u,f,f.r)){
          if(f.pull){
            const r=Math.max(1,dist(f,v)),m=Math.min(1,f.pull*dt/r);
            displace(v,(f.x-v.x)*m,(f.y-v.y)*m);
          }
          if(kind==='horizon')v.slow=.12;
          if(pulse&&f.damage){
            if(kind==='periodic'){v.elem=(f.count||0)%3;v.elemTime=6;}
            applyDamage(v,f.damage);
          }
          if(f.final&&f.life<=0){
            if(kind==='apple')v.stun=1;
            if(kind==='lever'){v.lift=.8;v.stun=Math.max(.8,v.stun||0);}
            if(kind==='periodic')v.stun=Math.max(.7,v.stun||0);
            if(kind==='trinity'){v.stun=Math.max(1,v.stun||0);const bonus=(v.unstable||0)*12;v.unstable=0;v.unstableTime=0;applyDamage(v,f.final+bonus,true);continue;}
            applyDamage(v,f.final,true);
          }
        }
      }
      if(f.life<=0){
        scienceFX.splice(i,1);
        if(f.final)effect(u,'wave',f,f.r,.46);
        if(kind==='lever')sfx.play('crush:.72 hit:.8',u.isPlayer?.82:.36,true);
        if(kind==='periodic')sfx.play('crush:.82 storm:1.1',u.isPlayer?.82:.36,true);
        if(kind==='trinity')sfx.play('crush:.55',u.isPlayer?.95:.42,true);
        if(kind==='apple')sfx.skill(u,3);
        if(kind==='hole')sfx.play('crush:.78',u.isPlayer?.65:.32);
        if(kind==='meteor')sfx.play('hit:.83',u.isPlayer?.43:.2);
      }
    }
  }
  function fire(unit, hostile=false){
    if(!hostile){
      const target=basicTarget(unit),n=target&&dist(unit,target);
      fx.emit(unit,0,unit,n?{dx:(target.x-unit.x)/n,dy:(target.y-unit.y)/n,target}:unit);sfx.skill(unit,0);}
    if(!hostile&&academy[unit.character])return basicScience(unit);
    const char=unit.character||selectedCharacter;
    const targets=enemiesOf(unit);
    if(!hostile&&char==='turing'){
      card(unit,unit,targets);
      if(unit.golem?.awake)card(unit,unit.golem,targets);
      unit.shot=.44;unit.castAt=elapsed;return;
    }
    if(!hostile&&char==='curie'){
      const direction=aim(unit,targets);
      addGas({owner:unit,team:unit.team,x:unit.x,y:unit.y,dx:direction.dx,dy:direction.dy,age:0,range:230,halfAngle:Math.PI/6,entered:new Set(),tick:0});
      unit.shot=.7;unit.animation='photon';unit.animationTime=.3;return;
    }
    const boost=!hostile&&unit.buff>0, direction=hostile?unit:shotAim(unit,unit,targets,config.shotSpeed*(boost?1.28:1));bullets.push({owner:unit,team:unit.team,curie:!hostile&&char==='curie',boost,x:unit.x+direction.dx*(unit.r+5),y:unit.y+direction.dy*(unit.r+5),dx:direction.dx,dy:direction.dy,speed:hostile?300:config.shotSpeed*(boost?1.28:1),damage:hostile?10:Math.ceil(config.shotDamage*(boost?1.3:1)),hostile,life:2.2});unit.shot=hostile?1.05:config.shotInterval*(boost?.78:1);if(!hostile&&unit.animation!=='punch'){unit.animation='photon';unit.animationTime=.3;}}
  function gasDamage(attacker,target){
    const damage=14;
    applyDamage(target,damage,false,1,false);
    if(attacker)chargeFor(attacker);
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
    if(code==='Numpad8'){if(unit.buffCd<=0){unit.buffCd=8;unit.cast='field';unit.castAt=elapsed;addGas({owner:unit,team:unit.team,x:unit.x,y:unit.y,dx:1,dy:0,age:0,range:300,halfAngle:Math.PI,circle:true,entered:new Set(),tick:0});return true;}return false;}
    if(code==='Numpad9'&&unit.fieldCd<=0){
      const target=markedTarget(unit);
      if(!target)return false;
      unit.fieldCd=10;unit.cast='field';unit.castAt=elapsed;
      detonate(target,23);return true;
    }
    if(code==='Numpad6'){if(unit.energy>=100&&!unit.pendingCurie){unit.energy=0;unit.cast='boost';unit.castAt=elapsed;unit.pendingCurie=true;if(onlineMode){
        unit.releaseAt=elapsed+cutDuration();
        if(unit===player&&sceneOn.checked)intro=cutDuration();
      }else if(unit===player){pendingCurie=true;intro=sceneOn.checked?cutDuration():0;if(!intro)releaseCurie(unit);}else releaseCurie(unit);
      return true;}return false;}
    return false;
  }
  function releaseCurie(unit=player){
    if(!unit.pendingCurie)return;unit.pendingCurie=false;if(unit===player)pendingCurie=false;
    explosions.push({x:unit.x,y:unit.y,t:0,ultimate:true,area:true});
    for(const t of enemiesOf(unit)){
      if(Math.hypot(t.x-unit.x,t.y-unit.y)<360){
        if(canResolveDamage())t.marks=Math.min(10,t.marks+2);
        detonate(t,37,true);
      }
    }
  }
  function performAction(unit,code,remote=false){
    if(!unit.hp||unit.stun>0)return;
    const char=unit.character||selectedCharacter;
    let triggered=false;
    const origin={x:unit.x,y:unit.y,dx:unit.dx,dy:unit.dy};
    if(academy[char])triggered=scienceAction(unit,code,remote);
    else if(char==='turing')triggered=turingAction(unit,code,remote);
    else if(char==='curie'){triggered=curieAction(unit,code);}
    else{
      if(code==='Numpad8'&&unit.buffCd<=0){unit.cast='boost';unit.castAt=elapsed;unit.buff=config.buffDuration;unit.buffCd=config.buffCooldown;triggered=true;}
      if(code==='Numpad9'&&unit.fieldCd<=0){unit.cast='field';unit.castAt=elapsed;fields.push({owner:unit,team:unit.team,start:elapsed,x:unit.x,y:unit.y,r:153,life:config.fieldDuration});unit.fieldCd=config.fieldCooldown;triggered=true;}
      if(code==='Numpad6'&&unit.energy>=100&&!unit.punch){const direction=aim(unit,enemiesOf(unit));if(unit===player)intro=0;unit.energy=0;unit.animation='punch';unit.animationTime=1.55;const p={owner:unit,team:unit.team,x:unit.x,y:unit.y,dx:direction.dx,dy:direction.dy,windup:config.punchWindup,radius:config.beamRadius,life:.55,hit:new Set()};unit.punch=p;punches.push(p);if(unit===player)punch=p;triggered=true;}
    }
    if(triggered){
      const key={'Numpad8':1,'Numpad9':2,'Numpad6':3}[code];
      if(key===3&&onlineMode){
        unit.guardUntil=elapsed+cutDuration()+(unit.punch?config.punchWindup+.55:0);
      }
      castLink(unit,key);
      fx.emit(unit,key,origin,aim(unit,enemiesOf(unit)));
      if(key!==3)sfx.skill(unit,key);
      else if(char==='einstein')sfx.play('rise',unit.isPlayer?.6:.32);
      else prepareFinale(unit);
    }
    if(triggered&&unit.isBot&&!remote)unit.botCast={code,...origin};
    if(triggered&&!remote&&unit===player&&onlineMode&&window.battleNet){
      if(academy[char])return window.battleNet.sendAction(code,{...origin,delayBell:unit.delayBell});
      if(char==='turing'&&code==='Numpad9'){
        window.battleNet.sendAction(code,{x:unit.golem.x,y:unit.golem.y,dx:unit.dx,dy:unit.dy,swapX:unit.x,swapY:unit.y});return;
      }
      window.battleNet.sendAction(code,{x:Math.round(unit.x),y:Math.round(unit.y),dx:unit.dx,dy:unit.dy});
    }
    return triggered;
  }
  function action(code){if(spectating||ended||paused||intro||!title.classList.contains("closed"))return;performAction(player,code,false);}
  window.addEventListener('keydown',e=>{
    if(spectating||!title.classList.contains('closed')||paused||e.ctrlKey||e.metaKey||e.altKey)return;
    const code=base[layout.indexOf(e.code)];
    if(!code)return;
    e.preventDefault();
    if(!e.repeat){if(code==='Numpad7')beginAttack();else action(code);}
    keys.add(code);
  });
  function beginAttack(){
    if(player.character==='galileo'&&!keys.has('Numpad7')){
      player.starLock=null;
      player.starLock=telescope(player,enemiesOf(player));
    }
    keys.add('Numpad7');
  }
  function releaseAttack(){keys.delete('Numpad7');if(player)player.starLock=null;}
  window.addEventListener('keyup',e=>{
    const code=base[layout.indexOf(e.code)];
    if(code==='Numpad7')releaseAttack();else keys.delete(code);
  });
  window.addEventListener('blur',()=>{releaseAttack();keys.clear();});
  document.querySelector('#restart').onclick=()=>onlineMode?by('home').click():reset();
  ui.overlay.onkeydown=e=>{
    if(e.key==='Tab'){
      e.preventDefault();
      (document.activeElement===by('again')&&!by('resultHome').hidden?by('resultHome'):by('again')).focus();
    }
  };
  document.querySelector('#resultHome').onclick=()=>by('home').click();
  document.querySelector('#again').onclick=()=>{
    if(!onlineMode)return reset();
    if(!net.state.connected&&by('again').dataset.watch==='true'){by('home').click();showLobby();return;}
    if(!net.state.connected)return by('home').click();
    reset();title.classList.remove('closed');document.querySelector('main').inert=true;
    book.showModal();renderRoom(net.state);
  };
  function burst(x,y,color){for(let i=0;i<(mobileRender?5:9);i++){const a=Math.random()*Math.PI*2,s=25+Math.random()*90;particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.35,color});}}
  function showResult(win,watch,keep){
    const outcome=win==null?'stop':watch?(win===(player.team===0)?'blue':'red'):win?'win':'loss';
    const text={
      win:['승리','VICTORY'],loss:['패배','DEFEAT'],stop:[watch?'관전 종료':'대전 중단','MATCH ENDED'],
      blue:['블루 팀 승리','BLUE TEAM'],red:['레드 팀 승리','RED TEAM']
    }[outcome];
    const hero=watch&&win!=null?units.find(u=>u.team===(win?player.team:1-player.team)&&u.hp>0)||player:player;
    const id=hero.character;
    const victory=win===true||(watch&&win!=null);
    const seconds=Math.floor(elapsed);
    const clock=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
    const mode=watch?'관전':onlineMode?(player.team===0?'블루 팀':'레드 팀'):challenge?'AI 대전':'훈련';
    const overlay=ui.overlay;
    overlay.dataset.outcome=outcome;
    overlay.style.setProperty('--focus',({einstein:87,tesla:98,hawking:94,schrodinger:95,galileo:94,bohr:86,curie:72,darwin:79,turing:86,newton:84,archimedes:87,mendeleev:88,heisenberg:85,pasteur:86,oppenheimer:88,faraday:84,lovelace:86,alhazen:87,mendel:84,jang:85})[id]+'%');

    overlay.classList.remove('victory-art');
    const fallback=()=>overlay.style.setProperty('--portrait','url("'+loadCutin(id).src+'")');
    overlay.dataset.hero=id;
    if(victory){
      overlay.style.setProperty('--portrait','none');
      const portrait=new Image();
      const current=()=>overlay.dataset.outcome===outcome&&overlay.dataset.hero===id;
      portrait.onerror=()=>{if(current())fallback();};
      portrait.onload=()=>{
        if(!current())return;
        overlay.style.setProperty('--portrait','url("'+portrait.src+'")');
        overlay.classList.add('victory-art');
      };
      portrait.src='assets/victory/'+id+'.webp';
    }else fallback();
    const animate=motionOn.checked&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
    overlay.classList.toggle('still',!animate);
    by('resultEnglish').textContent=text[1];
    ui.result.textContent=text[0];
    by('resultMeta').textContent=[mode,heroNames[id],clock].join('   /   ');
    const scoreText=control?' · 블루 '+control.scores[0].toFixed(1)+'초 / 레드 '+control.scores[1].toFixed(1)+'초':'';
    const summary=battleLabel({arena:arenaId,rule})+scoreText;
    ui['result-detail'].textContent=win==null?'참가자가 나갔거나 연결이 끊겼어요.':
      watch||challenge?summary:
      onlineMode?(keep?summary+' · 방에서 재대결 가능':'방이 닫혔어요.'):
      win?'훈련 상대를 쓰러뜨렸어요.':'훈련 상대에게 쓰러졌어요.';
    by('resultHome').hidden=onlineMode&&!watch&&!keep;
    by('again').textContent=watch?'공개 방 목록 →':!onlineMode?'다시 도전하기 →':keep?'방으로 돌아가기 →':'메인으로 →';
    const sparks=by('resultSparks');
    sparks.replaceChildren();
    if(animate&&win!=null){
      for(let i=0;i<38;i++){
        const shard=document.createElement('i');
        const a=i*2.4,r=22+(i*17%59);
        shard.style.cssText='--x:'+Math.cos(a)*r+'vmax;--y:'+Math.sin(a)*r+'vmax;--a:'+i*137+'deg;--delay:'+((i*23)%260)+'ms';
        sparks.append(shard);
      }
    }
    overlay.classList.remove('hidden');
    by('again').focus({preventScroll:true});
    if(win!=null)sfx.play(watch||win?'rise:1.36 atom:1.15':'crush:.76 void:.81',.65,true);
  }
  function finish(win){
    if(ended)return;
    ended=true;paused=false;pauseMenu.classList.add('hidden');keys.clear();
    intro=0;pendingFinale=null;sfx.stop();
    const watch=spectating;
    const keep=onlineMode&&!watch&&net.state.connected&&net.state.hostId===expectedHost;
    if(keep&&net.state.isHost){net.unlist();net.updateProfile({playing:false,ready:false});}
    showResult(win,watch,keep);
    if(onlineMode&&!keep)clearRoom();
  }
  // Route around corners with clearance for the character's collision circle.
  let corners,lanes;
  function walkable(a,b){
    const d=dist(a,b);
    if(d<1)return true;
    return wallDistance(a.x,a.y,(b.x-a.x)/d,(b.y-a.y)/d,d,16)>=d-.01;
  }
  function buildRoutes(){
    corners=walls.flatMap(w=>[w.x-23,w.x+w.w+23].flatMap(x=>
      [w.y-23,w.y+w.h+23].map(y=>({x,y}))));
    lanes=corners.map(a=>corners.map(b=>walkable(a,b)?dist(a,b):Infinity));
    for(let k=0;k<corners.length;k++)for(const row of lanes)for(let j=0;j<row.length;j++)
      row[j]=Math.min(row[j],row[k]+lanes[k][j]);
  }
  function waypoint(u,t){
    if(walkable(u,t))return t;
    const ends=corners.map(b=>walkable(b,t)?dist(b,t):Infinity);
    let best=Infinity,point=t;
    corners.forEach((a,i)=>{
      if(!walkable(u,a)||dist(u,a)<5)return;
      const cost=dist(u,a)+Math.min(...lanes[i].map((n,j)=>n+ends[j]));
      if(cost<best){point=a;best=cost;}
    });
    return point;
  }
  // Return skill keys in tactical priority order. Cooldowns and resource costs
  // are still enforced by the same action functions used by players.
  function botSkills(u,t,d,clear){
    const close=d<140;
    switch(u.character){
      case 'einstein':return [d<195&&9,d<645&&(!clear||d<410||t.slow)&&6,clear&&d<510&&8];
      case 'curie':return [clear&&d<280&&8,d<305&&(t.marks>=3||d<145||t.hp<115)&&6,
        markedTarget(u)?.marks>=2&&!u.pendingCurie&&9];
      case 'turing':return [!u.golem&&8,d<440&&6,close&&u.golem&&9,u.golem&&dist(u.golem,t)>95&&d<470&&8];
      case 'bohr':return [clear&&d<275&&9,clear&&d>165&&d<315&&8,clear&&d<420&&6];
      case 'newton':return [clear&&d<435&&8,clear&&d<580&&6,close&&9];
      case 'archimedes':return [d<300&&8,clear&&d<195&&9,clear&&d<220&&6];
      case 'mendeleev':return [clear&&d<450&&t.elem!=null&&9,clear&&d<480&&6,clear&&d<420&&t.elem==null&&8];
      case 'heisenberg':return [d<310&&6,clear&&d>130&&d<290&&8,d<220&&9];
      case 'pasteur':return [units.some(a=>a.team===u.team&&a.hp>0&&a.hp<a.maxHp*.65)&&6,d<240&&9,units.some(a=>a.team===u.team&&a.hp>0&&dist(u,a)<250)&&8];
      case 'faraday':return [d<218&&6,d<200&&!u.inductor&&8,d<200&&u.inductor&&9,d<200&&8];
      case 'lovelace':return [clear&&d<540&&6,!u.command&&8,!u.command&&9];
      case 'alhazen':return [clear&&d<720&&6,u.mirrors?.some(m=>mirrorCanReach(u,m))&&9,(u.mirrors?.length||0)<4&&8];
      case 'mendel':return [d<380&&6,d<380&&8,d<440&&9];
      case 'jang':return [d<500&&6,d<500&&8,u.timer&&9];
      case 'oppenheimer':return [clear&&d<510&&6,d<250&&(t.unstable||0)>=2&&9,clear&&d<520&&8];
      case 'darwin':return [d<325&&6,d<235&&9,clear&&d>112&&d<282&&8];
      case 'hawking':return [clear&&d<610&&6,clear&&d<425&&8,d<105&&9];
      case 'tesla':return [d<335&&6,d<260&&8,(d<155||u.coil&&dist(u.coil,t)<155)&&9];
      case 'schrodinger':return [clear&&d<375&&6,clear&&!u.cat&&d<380&&8,u.cat&&(d<110||dist(u.cat,t)<105&&d<180)&&9];
      case 'galileo':return [clear&&d<850&&8,d<860&&6,d<840&&9];
      default:return [];
    }
  }
  function botLinkSkill(u,target,d){
    if(!canResolveDamage()||!target||d>600)return 0;
    const ready=k=>k===1?!u.buffCd:k===2?!u.fieldCd:false;
    const active=linkBursts.find(p=>p.team===u.team&&elapsed-p.start<=joinTime&&p.people.length===2);
    if(active){
      for(const row of Object.values(links)){
        const k=row[2][u.character];
        if(k&&ready(k)&&linkRecipe([...active.people,{hero:u.character,key:k}]))return k+7;
      }
      return 0;
    }
    if((linkCooldown.get(u.team)||0)>elapsed)return 0;
    const recent=(linkCasts.get(u.team)||[]).filter(v=>v.unit.hp&&elapsed-v.time<=3);
    for(const row of Object.values(links)){
      const k=row[2][u.character];
      if(k&&ready(k)&&recent.some(v=>linkRecipe([v,{hero:u.character,key:k}])))return k+7;
    }
    // Initiate only when another AI can respond with its skill ready.
    for(const row of Object.values(links)){
      const required=row[2],members=Object.keys(required),k=required[u.character];
      if(members.length!==2||!k||!ready(k))continue;
      const ally=units.find(v=>v!==u&&v.team===u.team&&v.hp&&v.isBot&&required[v.character]);
      if(!ally||ally.stun>0||ally.punch||ally.pendingCurie)continue;
      const ak=required[ally.character];
      if((ak===1&&ally.buffCd)||(ak===2&&ally.fieldCd))continue;
      if((ally.nextCast||0)>elapsed+2||dist(ally,target)>600)continue;
      return k+7;
    }
    return 0;
  }
  function updateTeammate(u,dt){
    if(u.punch||u.pendingCurie){u.vx=u.vy=0;return;}
    if(!u.goal?.hp||elapsed>=u.thinkAt){
      const score=t=>dist(u,t)+(visibleFrom(u.x,u.y,t)?0:155)+t.hp*.12+(t===u.goal?-50:0);
      u.goal=enemiesOf(u).sort((a,b)=>score(a)-score(b))[0];
      if(!u.goal){
        if(control){
          const point=points[control.index];
          if(dist(u,point)>45){
            if(!u.capturePath||elapsed>=u.thinkAt||dist(u,u.capturePath)<7){
              u.capturePath=waypoint(u,point);u.thinkAt=elapsed+.16;
            }
            const speed=statsFor(u.character)[1]/Math.max(1,dist(u,u.capturePath));
            u.vx=(u.capturePath.x-u.x)*speed;u.vy=(u.capturePath.y-u.y)*speed;
            move(u,u.vx*dt,u.vy*dt);u.walk+=Math.hypot(u.vx,u.vy)*dt*.065;
          }else u.vx=u.vy=0;
        }
        return;
      }
      u.path=waypoint(u,u.goal);
      if(control)u.capturePath=waypoint(u,points[control.index]);
      u.thinkAt=elapsed+.16;
    }
    const target=u.goal,d=Math.max(1,dist(u,target)),clear=visibleFrom(u.x,u.y,target);
    u.dx=(target.x-u.x)/d;u.dy=(target.y-u.y)/d;
    if(elapsed>=(u.nextCast??.55)){
      u.nextCast=elapsed+.16;
      const linkKey=botLinkSkill(u,target,d);
      for(const key of [linkKey,...botSkills(u,target,d,clear)]){
        if(!key||(key===6&&u.energy<100)||(key===8&&u.buffCd)||(key===9&&u.fieldCd))continue;
        if(performAction(u,'Numpad'+key)){
          u.nextCast=elapsed+.55+Math.random()*.28;
          u.shot=Math.max(u.shot,.22);u.thinkAt=0;return;
        }
      }
    }
    const range=({faraday:110,alhazen:720,heisenberg:115,archimedes:110,darwin:100,curie:225,tesla:330,galileo:820})[u.character]||630;
    const wanted=Math.min(({galileo:440,bohr:105,schrodinger:270})[u.character]||315,range*.72);
    const radial=d>wanted+14?1:d<wanted*.63?-.82:0;
    const strafe=(range<120?.18:.55)*Math.sin(elapsed*2.8+u.team+u.name.length);
    let mx=radial*u.dx-strafe*u.dy,my=radial*u.dy+strafe*u.dx;
    if(!clear||d>wanted+14&&u.path!==target){
      const len=Math.max(1,dist(u,u.path));
      mx=(u.path.x-u.x)/len;my=(u.path.y-u.y)/len;
      if(len<6)u.thinkAt=0;
    }else{
      // React to one threat at a time instead of reversing every frame.
      if(elapsed>=(u.dodgeReady||0))for(const b of bullets){
        if(b.team===u.team)continue;
        const x=u.x-b.x,y=u.y-b.y,along=x*b.dx+y*b.dy,offset=y*b.dx-x*b.dy;
        if(along<35||along>135||Math.abs(offset)>29)continue;
        const side=offset>=0?1:-1;
        u.evade={x:-b.dy*side,y:b.dx*side,start:elapsed+.09};
        u.dodgeReady=elapsed+.9;break;
      }
      if(u.evade&&elapsed>=u.evade.start&&elapsed<u.evade.start+.16){
        mx+=u.evade.x;my+=u.evade.y;
      }
      for(const v of units)if(v!==u&&v.hp>0&&dist(u,v)<54){
        mx+=(u.x-v.x)/28;my+=(u.y-v.y)/28;
      }
    }
    if(control&&u.capturePath&&dist(u,points[control.index])>58){
      const p=u.capturePath,len=Math.max(1,dist(u,p));
      mx=(p.x-u.x)/len;my=(p.y-u.y)/len;
      if(len<7)u.thinkAt=0;
    }
    const speed=statsFor(u.character)[1]*(u.buff?1.22:1)*(u.phase?1.45:u.immune?1.2:u.frenzy||(u.character==='archimedes'&&u.armor)?1.35:1)*(u.slow?.48:1)*(grounded(u)?.55:1);
    const k=speed/Math.max(1,Math.hypot(mx,my));
    u.vx=k*mx;u.vy=k*my;
    move(u,u.vx*dt,u.vy*dt);u.walk+=Math.hypot(u.vx,u.vy)*dt*.065;
    if(clear&&d<range&&u.shot<=0){
      fire(u);
      const delay=(u.character==='schrodinger'&&u.cat) ? .025 : .08;
      u.shot+=delay+Math.random()*.09;u.shots=(u.shots||0)+1;
    }
  }
  // Players send at ~15 Hz, bots at 8 Hz. Never infer running speed from a teleport.
  function sampleRemote(u,x,y,vx,vy){
    const gap=elapsed-(u.sampleAt??elapsed);
    const normal=u.isBot?.125:.066;
    if(gap>0&&gap<.25){
      u.interval=(u.interval||normal)*.8+clamp(gap,normal*.7,normal*1.6)*.2;
    }
    u.sampleAt=elapsed;
    u.tx=x;u.ty=y;
    const speed=Math.hypot(vx,vy);
    u.vx=speed<=360?vx:0;u.vy=speed<=360?vy:0;
    if(Math.hypot(x-u.x,y-u.y)>100){u.x=x;u.y=y;}
  }
  function advanceRemote(u,dt){
    const age=elapsed-(u.sampleAt??-1);
    const horizon=Math.min(.15,(u.interval||(u.isBot?.125:.066))+.025);
    // Limit prediction to a single update; ease back only after a prolonged gap.
    const lead=Math.min(age+.025,horizon)*clamp((.38-age)/.18,0,1);
    let x=u.tx+u.vx*lead,y=u.ty+u.vy*lead;
    if(walls.some(w=>circleRect(x,y,u.r,w))){x=u.tx;y=u.ty;}
    const weight=1-Math.exp(-18*dt);
    u.x+=(clamp(x,u.r,W-u.r)-u.x)*weight;
    u.y+=(clamp(y,u.r,H-u.r)-u.y)*weight;
    if(age>.38)u.vx=u.vy=0;
    u.walk+=Math.hypot(u.vx,u.vy)*dt*.065;
  }
  function update(dt){
    if(ended||!title.classList.contains('closed'))return;elapsed+=dt;
    if(control)tickRespawns(dt);
    flash=Math.max(0,flash-dt);finales.tick(dt);fx.tick(dt);checkLinks();tickScience(dt);
    const smoothing=1-Math.exp(-14*dt);
    for(const u of units){
      u.animationTime=Math.max(0,u.animationTime-dt);if(!u.animationTime)u.animation='';
      if(u.hp>0&&onlineMode&&u.pendingCurie&&elapsed>=u.releaseAt)releaseCurie(u);
      if(u.markTime>0){u.markTime=Math.max(0,u.markTime-dt);if(!u.markTime)u.marks=0;}
      for(const key of ['shot','buff','buffCd','fieldCd'])u[key]=Math.max(0,u[key]-dt);
      if(u.hp<=0){u.vx=u.vy=0;continue;}
      if(u.stun>0){u.stun=Math.max(0,u.stun-dt);u.vx=u.vy=0;continue;}
      if(u.isPlayer&&!spectating){
        let mx=(keys.has('KeyD')?1:0)-(keys.has('KeyA')?1:0)+touchVec.x,my=(keys.has('KeyS')?1:0)-(keys.has('KeyW')?1:0)+touchVec.y;
        if(u.punch){mx=my=0;u.vx=u.vy=0;}if(mx||my){const n=length(mx,my);u.dx=mx/n;u.dy=my/n;}
        const speed=statsFor(u.character)[1]*(u.buff?1.22:1)*(u.phase?1.45:u.immune?1.2:u.frenzy||(u.character==='archimedes'&&u.armor)?1.35:1)*(u.slow?.48:1)*(grounded(u)?.55:1);
        const targetX=mx?mx/length(mx,my)*speed:0,targetY=my?my/length(mx,my)*speed:0;
        u.vx+=(targetX-u.vx)*smoothing;u.vy+=(targetY-u.vy)*smoothing;move(u,u.vx*dt,u.vy*dt);u.walk+=Math.hypot(u.vx,u.vy)*dt*.065;
        if(onlineMode&&window.battleNet)window.battleNet.sendMove(u);
        if(u.character==='galileo'&&keys.has('Numpad7'))u.starLock=telescope(u,enemiesOf(u));
        if(!intro&&!u.punch&&keys.has('Numpad7')&&u.shot<=0){
          fire(u);
          if(onlineMode&&window.battleNet)window.battleNet.sendAction('Numpad7',{star:u.starLock?.id,x:Math.round(u.x),y:Math.round(u.y),dx:u.dx,dy:u.dy});
        }
      }else if(u.isBot&&(onlineMode||challenge)&&canResolveDamage()){
        updateTeammate(u,dt);
      }else if(u.isBot&&!onlineMode){
        const ex=player.x-u.x,ey=player.y-u.y,dist=length(ex,ey);u.dx=ex/dist;u.dy=ey/dist;u.move-=dt;if(u.move<=0){u.strafe=Math.random()<.5?-1:1;u.move=1.2+Math.random()*1.4;}
        let speed=95*(u.slow?.48:1)*(fields.some(f=>f.team!==u.team&&Math.hypot(u.x-f.x,u.y-f.y)<f.r)?.55:1), radial=dist>410?1:dist<240?-1:0;move(u,(u.dx*radial-u.dy*.5*u.strafe)*speed*dt,(u.dy*radial+u.dx*.5*u.strafe)*speed*dt);if(u.shot<=0)fire(u,true);
      }else{
        advanceRemote(u,dt);
      }
      if(u.buff>0){
        u.trail.push({x:u.x,y:u.y,t:elapsed});
        u.trail=u.trail.filter(v=>elapsed-v.t<.25);
      }else u.trail.length=0;
    }
    for(const u of units){
      updateGolem(u,dt);
      const g=u.golem;
      if(!g||g.dash>0)continue;
      const d=dist(u,g),min=g.awake?85:67;
      if(d<min){
        const a=d?Math.atan2(g.y-u.y,g.x-u.x):Math.atan2(-u.dy,-u.dx);
        const step=Math.min(min-d,dt*260);
        move(g,Math.cos(a)*step,Math.sin(a)*step);
      }
    }
    syncGolems();
    while(pulses.length>0&&elapsed-pulses[0].start>1)pulses.shift();
    for(const gas of gases){
      gas.age=Math.min(2,gas.age+dt);
      const tick=Math.min(2,Math.floor(gas.age+1e-9));
      for(const target of combatants()){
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
      const slow=fields.some(f=>f.team!==b.team&&Math.hypot(b.x-f.x,b.y-f.y)<f.r)?.55:1;
      b.x+=b.dx*b.speed*slow*dt;b.y+=b.dy*b.speed*slow*dt;b.life-=dt;
      if(b.x<0||b.x>W||b.y<0||b.y>H||walls.some(w=>circleRect(b.x,b.y,4,w))){b.life=0;continue;}
      const fighters=combatants();
      if(b.science==='pasteur'&&!b.healed&&canResolveDamage()){
        let ally=null,best=Infinity;
        for(const v of fighters){
          if(v.team!==b.team||v===b.owner||v.hp<=0||v.hp>=v.maxHp)continue;
          const d=dist(b,v);
          if(d<=v.r+58&&d<best&&visibleFrom(b.x,b.y,v)){ally=v;best=d;}
        }
        if(ally){
          b.healed=true;
          const amount=Math.min(20,ally.maxHp-ally.hp);
          ally.hp+=amount;
          showParticleHeal(b.owner,ally,b,amount);
          if(onlineMode)window.battleNet.sendGame({type:'particleHeal',caster:b.owner.id,recipient:ally.id,hp:ally.hp,amount,x:b.x,y:b.y});
        }
      }
      for(const target of fighters){
        if(target.team===b.team||target.hp<=0)continue;
        if(Math.hypot(b.x-target.x,b.y-target.y)<target.r+4){
          if(b.pierce&&b.volley.has(target))continue;
          if(b.volley?.has(target)){b.life=0;break;}
          b.volley?.add(target);
          if(b.science==='newton')displace(target,b.dx*22,b.dy*22);
          if(b.science==='galileo'){
            const range=Math.hypot(target.x-b.startX,target.y-b.startY);
            b.damage+=(b.observed===target?11:0)+Math.round(16*clamp((range-200)/600,0,1));
          }
          if(b.science==='mendeleev'){target.elem=b.elem??0;target.elemTime=6;}
          if(b.science==='oppenheimer'&&!b.echo){
            target.unstable=Math.min(5,(target.unstable||0)+1);target.unstableTime=6;
            if(b.owner?.fission){for(const ang of [-.55,0,.55]){const sa=Math.atan2(b.dy,b.dx)+ang;bullets.push({owner:b.owner,team:b.team,x:b.x,y:b.y,dx:Math.cos(sa),dy:Math.sin(sa),speed:610,damage:10,life:.45,science:'oppenheimer',echo:true});}}
          }
          if(b.card&&!b.echo){b.owner.order=target;b.owner.orderUntil=elapsed+3;}
          applyDamage(target,b.damage,false,!b.hostile&&(b.owner?.character==='curie')?1:0,false);
          if(!b.pierce)b.life=0;burst(b.x,b.y,b.hostile?'#ff9b86':'#85edff');
          if(!b.hostile&&!b.echo&&b.owner&&!b.owner.golem?.awake)chargeFor(b.owner);
          break;
        }
      }
    }
    bullets=bullets.filter(b=>b.life>0);
    for(const p of punches){
      if(p.windup>0){p.windup=Math.max(0,p.windup-dt);if(p.windup===0){if(onlineMode)p.releaseAt=elapsed+cutDuration();if(p.owner===player)intro=sceneOn.checked?cutDuration():0;prepareFinale(p.owner);}}
      if(p.windup<=0&&!(p.releaseAt>elapsed)){
        if(!(p.owner===player&&intro))p.life=Math.max(0,p.life-dt);
        const reach=config.punchRange*Math.min(1,(.55-p.life)/.36);
        for(const target of combatants()){
          if(target.team===p.team||target.hp<=0||p.hit.has(target))continue;
          const vx=target.x-p.x,vy=target.y-p.y,along=vx*p.dx+vy*p.dy,across=Math.abs(vx*p.dy-vy*p.dx);
          if(along>=0&&along<=reach+target.r&&across<target.r+config.beamRadius){applyDamage(target,config.punchDamage,true);p.hit.add(target);move(target,p.dx*30,p.dy*30);burst(target.x,target.y,'#e1a0ff');}
        }
        if(p.life<=0){if(p.owner)p.owner.punch=null;if(p===punch)punch=null;}
      }
    }
    punches=punches.filter(p=>p.life>0);
    particles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;});particles=particles.filter(p=>p.life>0);
    if(control){
      if(canResolveDamage())scorePoint(dt);
      return;
    }
    if(!onlineMode){
      if(enemy.hp<=0)finish(true);else if(player.hp<=0)finish(false);
    }else if(window.battleNet?.state.isHost){
      const t0=units.some(u=>u.team===0&&u.hp>0),t1=units.some(u=>u.team===1&&u.hp>0);
      if(!t0||!t1){
        const winTeam=t0?0:1;
        window.battleNet.sendGame({type:'end',winTeam,control});
        finish(player.team===winTeam);
      }
    }
  }
  function draw(){
    if(window.battle3D && window.battle3D.ready){
      window.battle3D.render({player,enemy,units,bullets,fields,gases,punch:player.punch,punches,walls,arenaId,palette:arenas[arenaId][2],elapsed,ended,intro,flash,motion:motionOn.checked,onlineMode:onlineMode||!!challenge});
      ctx.clearRect(0,0,W,H);
      const world=window.battle3D.canvas;
      if(mobileRender){
        // Composite WebGL behind the transparent HUD without a GPU-to-2D copy.
        if(!world.isConnected){
          world.id='arena-layer';world.setAttribute('aria-hidden','true');canvas.before(world);
        }
      }else ctx.drawImage(world,0,0,W,H);
      window.battle3D.setTarget(null);
      if(mobileRender&&touchPrefs.enabled)return;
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
    for(const b of bullets){ctx.beginPath();ctx.fillStyle=b.hostile?'#ff9b83':'#a8f4ff';ctx.shadowBlur=onlineMode||mobileRender?0:14;ctx.shadowColor=ctx.fillStyle;ctx.arc(b.x,b.y,5,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;}
    function character(u,isPlayer){
      const moving=isPlayer?Math.min(1,Math.hypot(u.vx,u.vy)/config.speed):1, phase=isPlayer?u.walk:elapsed*7, bob=Math.sin(phase*2)*2*moving;
      if(academy[u.character]){
        ctx.fillStyle=academy[u.character][3];ctx.beginPath();ctx.arc(u.x,u.y,u.r,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='white';ctx.fillText(heroNames[u.character],u.x-24,u.y-24);return;
      }
      if(u.character==='turing'){
        ctx.fillStyle='#253960';ctx.fillRect(u.x-14,u.y-18,28,35);
        ctx.fillStyle='#ff85d7';ctx.fillRect(u.x-4,u.y-12,8,18);
        ctx.fillStyle='#fff';ctx.fillText('앨런 튜링',u.x-22,u.y-24);return;
      }
      if(isPlayer){const name=u.animation||(moving>.12?'run':'idle'),direction=(Math.round(Math.atan2(u.dy,u.dx)/(Math.PI/4))+8)%8,count=frameCounts[name],duration=name==='punch'?.63:.3;let index=u.animation?Math.min(count-1,Math.floor((1-u.animationTime/duration)*count)):Math.floor((name==='run'?u.walk*.8:elapsed*2)%count);const sprite=fallbackFrame(name,direction,index);if(sprite&&sprite.complete&&sprite.naturalWidth){ctx.save();ctx.translate(u.x,u.y);ctx.fillStyle='rgba(9,22,28,.4)';ctx.beginPath();ctx.ellipse(0,16,25,10,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#7df5ff';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,15,25,10,0,0,Math.PI*2);ctx.stroke();ctx.drawImage(sprite,-58,-87,116,116);ctx.restore();ctx.strokeStyle='#a6f7ff';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(u.x+u.dx*20,u.y+u.dy*20);ctx.lineTo(u.x+u.dx*32,u.y+u.dy*32);ctx.stroke();ctx.fillStyle='#182a36';ctx.fillRect(u.x-25,u.y-70,50,6);ctx.fillStyle='#61e6e5';ctx.fillRect(u.x-25,u.y-70,50*Math.max(0,u.hp)/u.maxHp,6);if(u.buff>0){ctx.strokeStyle='#b4faff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(u.x,u.y,30,0,Math.PI*2);ctx.stroke();}return;}}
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
    if(player.hp)character(player,true);if(enemy.hp)character(enemy,false);const target=basicTarget(player);if(target){ctx.strokeStyle='#ffe891';ctx.lineWidth=2;ctx.beginPath();ctx.arc(target.x,target.y,28,0,Math.PI*2);ctx.stroke();}for(const p of particles){ctx.fillStyle=p.color;ctx.globalAlpha=clamp(p.life/.35,0,1);ctx.fillRect(p.x,p.y,3,3);}ctx.globalAlpha=1;
    ui.hp.textContent=`${Math.max(0,Math.ceil(player.hp))} / ${player.maxHp}`;ui.hpbar.style.width=`${100*Math.max(0,player.hp)/player.maxHp}%`;ui.energy.textContent=`${Math.floor(player.energy)}%`;ui.energybar.style.width=`${player.energy}%`;ui.basic.textContent=player.shot>0?`${player.shot.toFixed(1)}초`:'준비';ui.buff.textContent=player.buff>0?`강화 ${player.buff.toFixed(1)}초`:player.buffCd>0?`${player.buffCd.toFixed(1)}초`:'준비';ui.field.textContent=player.fieldCd>0?`${player.fieldCd.toFixed(1)}초`:'준비';ui.ultimate.textContent=player.energy>=100?'사용 가능':'충전 중';
  }
  const mute=document.querySelector('#mute');
  let muted=false;
  mute.onclick=()=>{
    muted=!muted;sfx.setMuted(muted);persist();audioOn.checked=!muted;
    mute.textContent=muted?'소리 끔':'소리 켬';
  };
  function ignite(unit){
    if(unit===player)flash=.62;
    // Newton's impact is synchronized to the falling apple in tickScience.
    if(unit.character==='newton')sfx.play('slash:.73',unit.isPlayer?.56:.28);
    else sfx.skill(unit,3);
  }
  function prepareFinale(unit){
    finales.begin(unit,scienceFX);
    if(unit===player&&intro){
      pendingFinale=unit;sfx.play(onlineMode?'slash:1.1':'rise:0.91 card:0.8',.6,true);
    }else ignite(unit);
  }
  const hud=document.querySelector('#hud');
  const cells=['7 광양자','8 상대성','9 공간 왜곡','6 E=mc²'].map(name=>{
    const el=document.createElement('div');el.innerHTML='<strong>'+name+'</strong><b></b>';hud.append(el);return el;
  });
  
  function drawLinks(project,label){
    const full=motionOn.checked,tau=Math.PI*2;
    const colorOf=h=>academy[h]?.[3]||({einstein:'#61f6ff',curie:'#a1ff5b',turing:'#ff86de'})[h];
    for(const p of linkBursts){
      const [discipline,name,,c]=links[p.group],t=elapsed-p.start,n=p.people.length;
      const ally=p.team===player.team,edge=ally?'#50caff':'#ff526c';
      const at=project(p,.15),r=project({...p,x:p.x+fusionRadius(p)},.15).x-at.x;
      const ry=Math.abs(project({...p,y:p.y+fusionRadius(p)},.15).y-at.y);
      const hit=t-linkDelay,charge=Math.min(1,t/linkDelay),fade=clamp((3.05-t)*2,0,1);
      const spin=full?t:0;
      const line=(points,color,width)=>{
        ctx.beginPath();for(const [x,y] of points)ctx.lineTo(x,y);
        ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
      };
      const ring=(x,y,w,h,color,width,rot=0)=>{
        ctx.beginPath();ctx.ellipse(x,y,Math.abs(w),Math.abs(h),rot,0,tau);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
      };
      const core=(x,y,size)=>{
        const g=ctx.createRadialGradient(x,y,0,x,y,size);
        g.addColorStop(0,'white');g.addColorStop(.2,c);g.addColorStop(1,c+'00');
        ctx.fillStyle=g;ctx.fillRect(x-size,y-size,size*2,size*2);
      };
      ctx.save();ctx.translate(at.x,at.y);ctx.globalAlpha=fade;
      ctx.lineJoin='round';ctx.lineCap='round';
      ring(0,0,r,ry,edge,3);ctx.fillStyle=edge+'24';ctx.fill();
      ctx.setLineDash([11,8]);ctx.lineDashOffset=-spin*73;ring(0,0,r-6,ry-5,c,2);ctx.setLineDash([]);
      if(hit<0)ring(0,0,r*(1-charge),ry*(1-charge),'#ffffffbe',2);
      ctx.globalCompositeOperation='lighter';
      if(full&&hit<.1){
        p.people.forEach((m,i)=>{
          const q=project(m,.85),x=q.x-at.x,y=q.y-at.y;
          const side=i%2?1:-1;
          const a=clamp(t*1.25,0,1),points=[];
          for(let j=0;j<=24;j++){
            const k=j*a/24,w=Math.sin(k*Math.PI);
            points.push([x*(1-k)+w*side*73,y*(1-k)-w*(90+i*25)-k*42]);
          }
          line(points,colorOf(m.hero)+'55',10);line(points,colorOf(m.hero),2);
          core(...points.at(-1),20);
        });
      }
      if(hit>=0&&full){
        const wave=Math.min(1,hit*1.6);
        ctx.globalAlpha=1-wave;
        ring(0,0,r*wave*1.35,ry*wave*1.35,'#fff',9-7*wave);
        core(0,-20,26+wave*r);
        for(let i=0;i<26;i++){
          const a=i*2.4,d=r*wave*(.76+i%5*.17);
          line([[Math.cos(a)*d,Math.sin(a)*d*.7],[Math.cos(a)*(d+32),Math.sin(a)*(d+32)*.7]],i%3?c:'#ffffff',2+i%4);
        }
      }
      ctx.globalAlpha=fade*(full?.85:.42);
      const power=hit<0?.23+.53*charge:1;
      if(hit<0&&full)ctx.translate(0,-(1-charge)*68);
      const time=full?hit:.2;
      ctx.save();ctx.scale(power,power);
      switch(links[p.group][6]){
        case 'fall':{
          const d=Math.max(0,-hit)*300;
          for(let i=-1;i<=1;i++){
            const x=i*71;
            line([[x,-450],[x,-d]],c+'88',12);
            core(x,-d,44);
            if(hit>=0)ring(x,0,24+time*90,9+time*30,c,4,0);
          }break;
        }
        case 'sterile':
          for(let i=0;i<10;i++){
            const a=i*tau/10+spin,k=(i/10+spin)%1,x=Math.cos(a)*110,y=Math.sin(a)*46-k*135;
            line([[x-9,y],[x+9,y]],'white',5);line([[x,y-9],[x,y+9]],c,5);
            if(i<3)ring(0,-i*41,120,44,c,4,0);
          }break;
        case 'orbit':
          for(let i=0;i<3;i++){
            ctx.save();ctx.translate(0,-53);ctx.rotate(i*tau/6+spin*.45);
            const a=spin*6+i*2,col=['#77faff','#ff72ac','#9a84ff'][i];
            ring(0,0,115,34,col,3,0);core(115*Math.cos(a),34*Math.sin(a),23);
            if(n===3&&hit>=0)line([[-260,i*12],[260,i*12]],col,5);
            ctx.restore();
          }
          core(0,-53,51);break;
        case 'gravity':{
          const y=0;
          for(let i=0;i<14;i++){
            const a=i*tau/14+spin*4,d=52+(1-charge)*245+i%3*14;
            line([[Math.cos(a)*d,Math.sin(a)*d*.55],[Math.cos(a+.6)*d*.7,Math.sin(a+.6)*d*.4]],c,3);
          }
          if(n===3&&hit>=0)line([[-75,280],[75,-280]],'#fff4bd',15);
          for(let i=0;i<5;i++)ring(0,-14,40+i*19,9+i*6,c,3,i*.22+spin*2);
          ring(0,0,127,25,'#ffb34b',6,-.27);
          core(0,y,93);ctx.globalCompositeOperation='source-over';
          ctx.fillStyle='#090420';ctx.beginPath();ctx.arc(0,y,38,0,tau);ctx.fill();ctx.strokeStyle='#ffe6ad';ctx.lineWidth=4;ctx.stroke();break;
        }
        case 'electric':
          for(let i=0;i<5;i++){
            const x=(i-2)*r*.34,pts=[];
            for(let j=0;j<14;j++)pts.push([x*(1-j/18)+Math.sin(i*23+j*8+Math.floor(spin*18))*17,-j*31+Math.sin(i*5)*33]);
            line(pts,c+'66',11);line(pts,'#cefcff',2.6);core(...pts[0],30);
          }break;
        case 'nuclear':
          if(hit<0){
            ctx.fillStyle='white';ctx.font='bold 36px monospace';ctx.textAlign='center';
            ctx.strokeStyle=c;ctx.strokeRect(-65,-191,130,60);ctx.fillText('88 Ra',0,-149);
          }
          for(let i=0;i<5;i++)ring(0,-44,108,26,c,3,i*.62+spin*3);
          core(0,-44,53+charge*45);
          if(hit>=0)for(let i=0;i<9;i++)core(Math.sin(i*7)*i*11,-i*19-70*Math.max(0,time),61);break;
        case 'quantum':
          for(let i=-1;i<=1;i++){
            const a=i*.78+spin*.32,d=(Math.max(0,.27-time+i*.16))*95;
            ctx.save();ctx.rotate(a);line([[-190,d],[190,d]],c+'86',16);line([[-200,d],[200,d]],'white',3);ctx.restore();
          }break;
        case 'life':
          for(let i=0;i<12;i++){
            const a=i*tau/12+spin*.6;
            ring(Math.cos(a)*63,Math.sin(a)*47,59,15,c,3,a);
            core(Math.cos(a)*114,Math.sin(a)*84,16);
          }
          for(let i=0;i<12;i++){
            const y=-i*14,x=Math.sin(i*.48+spin*5)*31;
            line([[-x,y],[x,y]],'#c1ff90',2);core(x,y,10);core(-x,y,10);
          }break;
        case 'logic':
          ctx.save();ctx.transform(1,.36,-.74,.54,0,-15);
          for(let i=-4;i<=4;i++){
            line([[-120,i*30],[120,i*30]],c,1.8);line([[i*30,-120],[i*30,120]],c,1.8);
            ctx.fillStyle=c+'99';ctx.fillRect(i*30-15,(Math.floor(spin*7+i*13)%7)*30-90,26,26);
          }
          ctx.restore();
          ctx.font='bold 17px monospace';ctx.fillStyle='white';
          for(let i=0;i<16;i++)ctx.fillText(i%2?'01':'10',i*16-120,-(i*67+spin*210)%180);
          break;
        case 'hydro':
          ring(0,-195,41,41,'#ffe09a',4,0);
          line([[0,-225],[0,-195],[25,-180]],'white',4);
          core(0,-155*charge,27);
          for(let i=0;i<14;i++){
            const k=(i/14+spin*.8)%1;
            ring(Math.sin(k*5)*27,-k*225,36+75*k,10+k*20,c,3,-.24*Math.cos(spin*5+k*6));
          }break;
        case 'light':
          for(let i=-3;i<=3;i++){
            const x=i*(hit<0?110:36);
            line([[x,-540],[0,0]],c+'65',14);line([[x,-540],[0,0]],'white',3);
          }
          core(0,0,89);ring(0,-132,90,28,c,5,spin*.6);break;
      }
      ctx.restore();ctx.restore();
      // Opposing teams get separate lanes even when both unleash at once.
      ctx.save();
      const enter=full?Math.pow(Math.max(0,1-t*5),3):0;
      ctx.translate(ally?235-W*enter:725+W*enter,100);
      ctx.globalAlpha=fade;
      ctx.fillStyle='#050e23f5';ctx.strokeStyle=edge;ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(-228,43);ctx.lineTo(-204,-48);ctx.lineTo(228,-48);ctx.lineTo(204,43);ctx.closePath();ctx.fill();ctx.stroke();
      p.people.forEach((m,i)=>{
        const img=loadCutin(m.hero),x=-205+i*174/n,w=174/n;
        ctx.save();ctx.translate(x,0);
        ctx.beginPath();ctx.moveTo(0,-46);ctx.lineTo(w,-46);ctx.lineTo(w-21,41);ctx.lineTo(-21,41);ctx.closePath();ctx.clip();
        ctx.fillStyle=colorOf(m.hero);ctx.fillRect(-22,-47,w+22,90);
        if(img.naturalWidth)ctx.drawImage(img,-119+(w-58)/2,-51,192,108);
        ctx.fillStyle='#04102bdb';ctx.fillRect(-22,16,w+22,26);
        ctx.font='900 12px Malgun Gothic';ctx.fillStyle='white';ctx.fillText(heroNames[m.hero].split(' ').at(-1),w/2-16,34,w-4);
        ctx.restore();
      });
      label((ally?'아군':'적군')+'  /  '+discipline+'   '+n+'인 합동기',78,-25,15,edge);
      label(name,78,6,24,c);
      const join=n===2&&t<joinTime&&units.find(u=>u.hp&&u.team===p.team&&linkRecipe([...p.people,{hero:u.character,key:3}]));
      const needed=join&&links[linkRecipe([...p.people,{hero:join.character,key:3}])][2][join.character];
      label(join?heroNames[join.character].split(' ').at(-1)+' '+needed+'스킬 / 궁  '+(joinTime-t).toFixed(1)+'초':hit<0?'발동까지 '+(-hit).toFixed(1)+'초':n===3?'TRIPLE  SYNERGY':'DOUBLE  SYNERGY',78,30,14,'white');
      ctx.fillStyle=c;ctx.fillRect(-228,43,432*charge,3);
      ctx.restore();
    }
  }
  function overlayLinks(){
    ctx.save();ctx.textAlign='center';
    drawLinks((u,height)=>window.battle3D?.ready?window.battle3D.project({...u,height}):u,(str,x,y,size,color)=>{
      ctx.fillStyle=color;ctx.font='900 '+size+'px Malgun Gothic';ctx.fillText(str,x,y);
    });
    ctx.restore();
  }
  function feedback(){
    const project=(u,height=.7)=>window.battle3D?.ready?window.battle3D.project({...u,height}):u;
    if(window.battle3D?.ready&&!spectating&&player.hp){
      const t=basicTarget(player);
      if(t){
        const point=project(t,.12),locked=player.character==='galileo'&&(player.starLock===t||player.focus===t);
        ctx.save();ctx.translate(point.x,point.y);ctx.scale(1,.75);
        ctx.strokeStyle=locked?'#fff7a6':'#ffe786';ctx.lineWidth=locked?3:2;
        ctx.beginPath();ctx.arc(0,0,27,0,2*Math.PI);ctx.stroke();
        if(locked)for(let i=0;i<4;i++){
          ctx.rotate(Math.PI/2);ctx.fillStyle='#fff7a6';ctx.fillRect(20,-2,14,4);
        }
        ctx.restore();
      }
    }
    if(!mobileRender||!touchPrefs.enabled){
      if(selectedCharacter==='schrodinger'&&!player.cat)ui.field.textContent='고양이 필요';
      if(selectedCharacter==='turing'){
        const g=player.golem;
        if(!player.buffCd)ui.buff.textContent=g?'돌진':'소환';
        if(!g)ui.field.textContent='골렘 필요';
        if(g?.awake)ui.ultimate.textContent='각성 '+g.awake.toFixed(1)+'초';
      }
      [ui.basic,ui.buff,ui.field,ui.ultimate].forEach((el,i)=>{
        const value=i===3&&!player.golem?.awake&&player.energy<100?player.energy+'%':el.textContent;
        if(cells[i].lastChild.textContent!==value)cells[i].lastChild.textContent=value;
        cells[i].classList.toggle('ready',value==='준비'||value==='사용 가능');
      });
    }
    ctx.save();ctx.textAlign='center';ctx.lineJoin='round';
    function label(str,x,y,size,color){
      ctx.font='italic 1000 '+size+'px Malgun Gothic, sans-serif';
      ctx.strokeStyle='#091931';ctx.lineWidth=5;ctx.strokeText(str,x,y);ctx.fillStyle=color;ctx.fillText(str,x,y);
    }
    for(const u of units){
      const g=u.golem;if(!g?.hp||!u.hp)continue;
      const a=project(u,.18),b=project(g,.18);
      ctx.save();ctx.strokeStyle='#ff8de490';ctx.setLineDash([5,7]);ctx.lineDashOffset=-elapsed*40;
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.restore();
      if(g.awake){
        const top=project(g,3.15);
        label('각성 '+g.awake.toFixed(1),top.x,top.y-26,14,'#ffacf1');
      }
      if(!window.battle3D?.ready){ctx.fillStyle='#dda460';ctx.fillRect(b.x-20,b.y-20,40,40);label('골렘 '+g.hp,b.x,b.y,13,'#ffd0f5');}
    }
    for(const e of pulses){
      const t=(elapsed-e.start)/e.duration;if(t>=1)continue;
      const q=project(e,.2),r=(project({...e,x:e.x+e.r},.2).x-q.x)*Math.sqrt(t);
      ctx.save();ctx.translate(q.x,q.y);ctx.scale(1,.76);ctx.globalAlpha=1-t;
      ctx.shadowBlur=onlineMode||mobileRender?0:14;ctx.shadowColor='#ff26ae';ctx.strokeStyle='#ff87df';ctx.lineWidth=5;
      ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();
      ctx.strokeStyle='#fff7d7';ctx.lineWidth=2;ctx.rotate(t);
      for(let i=0;i<12;i++){ctx.rotate(Math.PI/6);ctx.strokeRect(r*.8,-3,r*.3,6);}
      ctx.restore();
    }
    ctx.save();
    const tau=Math.PI*2;
    function arc(x,y,rx,ry,start,end,color,width=2,angle=0){
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
      ctx.ellipse(x,y,rx,ry,angle,start,end);ctx.stroke();
    }
    const glow=finales.glow;
    function collectStatuses(u){
      const top=[],bottom=[];
      const badge=text=>bottom.push({text,color:academy[u.character]?.[3]||'#91fbff',ratio:1});
      if(u.ward)badge('방어 '+u.ward);
      if(u.inductor)badge('전하 '+u.inductor.charge+'/4');
      if(u.command)badge('다음 '+u.command);
      if(u.program?.length)badge(u.program.map(c=>c[0]).join('→'));
      if(u.genes?.length)badge(u.genes.map(n=>n?'방어':'공격').join('·'));
      if(u.timer)badge('시보 '+u.timer.life.toFixed(1));
      if(u.stun>0)top.push({text:'기절 '+u.stun.toFixed(1),color:'#ffe04d',ratio:clamp(u.stun/1.2,0,1)});
      if(u.lift>0)top.push({text:'공중',color:'#ff9b70',ratio:clamp(u.lift/.8,0,1)});
      if(grounded(u))top.push({text:'구속',color:'#d8a6ff',ratio:1});
      if(u.slow>0)top.push({text:'감속',color:'#a58bff',ratio:clamp(u.slow/2,0,1)});
      if(u.marks>0)top.push({text:'☢ '+u.marks+'/10',color:'#a4ff6a',ratio:clamp(u.markTime/6,0,1)});
      if(u.elem!=null)top.push({text:['화염','냉기','전격'][u.elem]+' '+u.elemTime.toFixed(1),color:['#ff6a2b','#4de6ff','#ffe24d'][u.elem],ratio:clamp(u.elemTime/6,0,1)});
      if(u.unstable>0)top.push({text:'불안정 '+u.unstable+'/5',color:'#ff6a1a',ratio:clamp(u.unstableTime/6,0,1)});
      if(u.buff>0)bottom.push({text:'상대성 '+u.buff.toFixed(1),color:'#ffe073',ratio:clamp(u.buff/config.buffDuration,0,1)});
      if(u.frenzy>0)bottom.push({text:'진화 '+u.frenzy.toFixed(1),color:'#9def53',ratio:clamp(u.frenzy/6,0,1)});
      if(u.armor>0)bottom.push({text:(u.character==='archimedes'?'부력 ':u.character==='pasteur'?'보호막 ':u.character==='faraday'?'자기장 ':'등갑 ')+u.armor.toFixed(1),color:'#65faff',ratio:clamp(u.armor/2.5,0,1)});
      if(u.quantum>0)bottom.push({text:'중첩 '+u.quantum.toFixed(1),color:'#ff83db',ratio:clamp(u.quantum/5,0,1)});
      if(u.phase>0)bottom.push({text:'위상 '+u.phase.toFixed(1),color:'#b84dff',ratio:clamp(u.phase/1.8,0,1)});
      if(u.immune>0)bottom.push({text:'면역 '+u.immune.toFixed(1),color:'#34f5c5',ratio:clamp(u.immune/3.5,0,1)});
      if(u.fission>0)bottom.push({text:'핵분열 '+u.fission.toFixed(1),color:'#ff8a47',ratio:clamp(u.fission/4,0,1)});
      if(u.character==='mendeleev')bottom.push({text:'원소:'+['화염','냉기','전격'][u.element||0],color:['#ff6a2b','#4de6ff','#ffe24d'][u.element||0],ratio:1});
      return {top,bottom};
    }
    function drawBadgeRow(items,cx,cy,big=false){
      if(!items.length)return;
      ctx.save();
      const font=big?'bold 12px Malgun Gothic, sans-serif':'bold 10px Malgun Gothic, sans-serif';
      ctx.font=font;ctx.textAlign='center';ctx.textBaseline='middle';
      const padX=big?9:6,h=big?23:17,gap=big?6:4;
      const widths=items.map(it=>ctx.measureText(it.text).width+padX*2);
      const total=widths.reduce((a,b)=>a+b,0)+gap*(items.length-1);
      let x=cx-total/2;
      for(let i=0;i<items.length;i++){
        const it=items[i],w=widths[i],r=big?6:5;
        ctx.fillStyle='rgba(7,17,30,.9)';
        ctx.beginPath();ctx.roundRect(x,cy-h/2,w,h,r);ctx.fill();
        if(it.ratio<1){
          ctx.fillStyle=it.color;
          ctx.fillRect(x+2,cy+h/2-3,(w-4)*it.ratio,2);
        }
        ctx.strokeStyle=it.color;ctx.lineWidth=1.4;
        ctx.beginPath();ctx.roundRect(x,cy-h/2,w,h,r);ctx.stroke();
        ctx.fillStyle='#f4fbff';
        ctx.fillText(it.text,x+w/2,cy-.5);
        x+=w+gap;
      }
      ctx.restore();
    }
    for(const u of units){
      if(u.hp<=0)continue;
      const pos=project(u,.7),head=project(u,1.9);
      if(academy[u.character]){
        const color=academy[u.character][3];
        if(u.coil){
          const {x,y}=project(u.coil,.15);
          ctx.fillStyle='#10213a';ctx.fillRect(x-7,y-36,14,36);
          for(let i=0;i<6;i++)arc(x,y-i*5,11,3,0,tau,'#ffac51',2);
          glow(x,y-37,17,color);
        }
        if(u.cat){const a=project(u.cat,.1);arc(a.x,a.y,24,13,0,tau,color,2);}
        if(u.focus?.hp>0){
          const a=project(u.focus,.92);
          for(let i=0;i<4;i++)arc(a.x,a.y,33,33,i*1.57+.2,i*1.57+1.37,color,3);
          drawBadgeRow([{text:'관측 '+u.scope.toFixed(1),color,ratio:clamp(u.scope/5,0,1)}],a.x,a.y+46,false);
        }
        if(u.frenzy||u.armor||u.quantum){
          for(let j=0;j<3;j++)arc(pos.x,pos.y,44+j*5,30+j*6,elapsed*4+j*2,elapsed*4+j*2+2,color,2,j*.6);
        }
      }
      const {top,bottom}=collectStatuses(u);
      drawBadgeRow(top,head.x,head.y-30,false);
      drawBadgeRow(bottom,pos.x,pos.y+40,false);
    }
    if(player&&player.hp>0){
      const mine=collectStatuses(player);
      drawBadgeRow([...mine.top,...mine.bottom],W/2,566,true);
    }
    for(const u of units)for(const m of u.mirrors||[]){
      const a=project(m,.15);ctx.save();ctx.translate(a.x,a.y);ctx.scale(1,.77);ctx.rotate(m.angle);
      ctx.fillStyle=u.team===player.team?'#47cfff':'#ff5367';ctx.fillRect(-28,-5,56,10);
      ctx.fillStyle='#fff';ctx.fillRect(-26,-2,52,4);ctx.restore();
    }
    for(const f of scienceFX){
      const p=project(f,.15),r=project({...f,x:f.x+f.r},.15).x-p.x;
      const age=1-f.life/f.duration,c=f.color;
      ctx.save();ctx.translate(p.x,p.y);ctx.shadowColor=c;ctx.shadowBlur=onlineMode||mobileRender?0:6;
      if(onlineMode)ctx.globalAlpha=.9;
      if(f.kind==='ray'){
        const q=project(f.end,.15);
        ctx.globalAlpha=(1-age)*(f.preview?.48:1);
        if(f.preview)ctx.setLineDash([7,6]);
        ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(q.x-p.x,q.y-p.y);
        ctx.strokeStyle=f.u.team===player.team?'#47cfff':'#ff5367';ctx.lineWidth=f.big?24:6;ctx.stroke();
        ctx.strokeStyle=c;ctx.lineWidth=f.big?18:3;ctx.stroke();glow(q.x-p.x,q.y-p.y,10,c);
      }else if(['garden','induction','clock'].includes(f.kind)){
        arc(0,0,r,r*.77,0,tau,c,2);
        if(f.kind==='induction'&&!f.generator){
          const blast=r*(158+24*f.charge)/f.r;
          ctx.save();ctx.setLineDash([6,5]);arc(0,0,blast,blast*.77,0,tau,c,1.5);ctx.restore();
        }
        const clock=f.kind==='clock',garden=f.kind==='garden';
        if(clock)arc(0,0,r-5,(r-5)*.77,-tau/4,tau*(.75-age),c,5);
        for(let i=0;i<6;i++){
          const a=i*tau/6+elapsed;
          if(garden)arc(Math.cos(a)*14,Math.sin(a)*11-24,7,12,0,tau,f.attack?'#caff57':'#62e8ff',5,a);
          else if(!clock)arc(0,-i*4,r*.76,r*.49,a,a+3,c,2);
        }
        label(clock?f.life.toFixed(1):garden?(f.attack&&f.protect?'혼합':f.attack?'공격':'방어'):('⚡ '+f.charge),0,-8,15,c);
      }else if(f.kind==='sweep'){
        ctx.scale(1,.77);ctx.rotate(f.angle);
        ctx.globalAlpha*=1-age;
        const end=-1.37+2.74*Math.sqrt(age);
        arc(0,0,r,r,-1.37,end,c,10);
        arc(0,0,r*.91,r*.91,-1.37,end,'#fffbe4',3);
        glow(r*Math.cos(end),r*Math.sin(end),22,c);
      }else if(f.kind==='afterimage'){
        ctx.globalAlpha*=1-age;
        ctx.fillStyle='#b84dff55';ctx.strokeStyle='#e2b3ff';ctx.lineWidth=2;
        ctx.beginPath();ctx.ellipse(0,-20,16,32,0,0,tau);ctx.fill();ctx.stroke();
        ctx.beginPath();ctx.arc(0,-58,12,0,tau);ctx.fill();ctx.stroke();
      }else if(f.kind==='phantom'){
        ctx.scale(1,.77);
        for(let j=0;j<3;j++){
          const a=j*tau/3+age*tau;
          ctx.fillStyle='#b84dff88';
          ctx.beginPath();ctx.arc(Math.cos(a)*r*.65,Math.sin(a)*r*.65,12,0,tau);ctx.fill();
        }
      }else if(f.kind==='tether'){
        const src=project(f.from,.7),dst=project(f,.7);
        ctx.globalAlpha*=1-age;
        ctx.strokeStyle='#34f5c5';ctx.lineWidth=7*(1-age)+1;
        ctx.beginPath();ctx.moveTo(src.x-p.x,src.y-p.y);ctx.lineTo(dst.x-p.x,dst.y-p.y);ctx.stroke();
        ctx.strokeStyle='#f0fffb';ctx.lineWidth=2.5*(1-age)+.5;
        ctx.stroke();
      }else if(f.kind==='healzone'){
        ctx.scale(1,.77);
        arc(0,0,r,r,0,tau,'#34f5c5',3);
        ctx.fillStyle='#34f5c533';ctx.beginPath();ctx.arc(0,0,r,0,tau);ctx.fill();
        ctx.fillStyle='#f0fffb';ctx.fillRect(-10,-32,20,6);ctx.fillRect(-3,-39,6,20);
      }else if(f.kind==='trinity'){
        ctx.scale(1,.77);
        arc(0,0,r,r,0,tau,'#fff7eb',3);
        arc(0,0,r*(1-age),r*(1-age),0,tau,'#ff6a1a',4);
      }else if(f.kind==='periodic'){
        ctx.scale(1,.77);
        const col=['#ff6a2b','#4de6ff','#ffe24d'][Math.floor(age*6)%3];
        arc(0,0,r,r,0,tau,c,2.5);
        for(let gy=-2;gy<=2;gy++)for(let gx=-3;gx<=3;gx++){
          const x=gx*r*.24,y=gy*r*.22;
          ctx.fillStyle=((gx+gy+Math.floor(age*6))%3===0)?col+'55':'#0b2c2a88';
          ctx.strokeStyle='#e8eff5aa';ctx.lineWidth=1.2;
          ctx.fillRect(x-13,y-10,26,20);ctx.strokeRect(x-13,y-10,26,20);
        }
      }else if(f.kind==='spiral'){
        ctx.scale(1,.77);ctx.rotate(-age*tau*2);
        for(let j=0;j<3;j++){
          ctx.rotate(tau/3);ctx.beginPath();
          for(let i=0;i<=48;i++){
            const a=i*.106,l=r*i/48;
            ctx.lineTo(l*Math.cos(a),l*Math.sin(a));
          }
          ctx.strokeStyle=j===0?'#ffe2ae':c;ctx.lineWidth=3;ctx.stroke();
          glow(r*Math.cos(5.088),r*Math.sin(5.088),14,c);
        }
      }else if(f.kind==='orbit'){
        const phase=elapsed*3.6;
        for(let i=0;i<3;i++){
          const a=i*Math.PI/3+age*.8,theta=phase+i*2.094;
          ctx.save();ctx.scale(1,.77);ctx.rotate(a);
          arc(0,0,r,r*.31,0,tau,i===1?'#ffdf80':c,1.7);
          for(let j=0;j<7;j++)glow(r*Math.cos(theta-j*.054),r*.31*Math.sin(theta-j*.054),12-j*1.5,i===1?'#ffb32c':c);
          ctx.restore();
        }
        arc(0,0,r,r*.77,0,tau,c,1);
      }else if(f.kind==='gravity'){
        ctx.scale(1,.77);
        arc(0,0,r,r,0,tau,'#ffd3a1',2);
        for(let i=0;i<14;i++){
          const a=i*tau/14+age*.6,l=r*(1-((age*3+i*.37)%1));
          ctx.save();ctx.rotate(a);ctx.translate(l,0);
          ctx.beginPath();ctx.moveTo(12,-6);ctx.lineTo(0,0);ctx.lineTo(12,6);ctx.strokeStyle=i%3?c:'white';ctx.lineWidth=2;ctx.stroke();
          ctx.fillStyle='#ff9a50';ctx.fillRect(18,-2,8,4);ctx.restore();
        }
        glow(0,0,22,c);
      }else if(f.kind==='storm'){
        ctx.setLineDash([8,16]);ctx.lineDashOffset=-elapsed*44;arc(0,0,r,r*.77,0,tau,c,1.6);
        ctx.setLineDash([]);
        for(let i=0;i<3;i++){
          const a=Math.floor(age*6)*2.4+i*2.09,x=r*.69*Math.cos(a),y=r*.54*Math.sin(a);
          ctx.globalAlpha*=.82;
          ctx.beginPath();ctx.moveTo(x,y);
          for(let j=1;j<=8;j++)ctx.lineTo(x+Math.sin(i+j*18+elapsed*21)*13+j*3,y-j*17);
          ctx.strokeStyle=c;ctx.lineWidth=2;ctx.stroke();
          glow(x,y,20,c);
        }
      }else if(f.kind==='arc'){
        const e=project(f.end,.95);
        ctx.globalAlpha*=1-age;
        for(let j=0;j<2;j++){
          ctx.beginPath();ctx.moveTo(0,-30);
          for(let i=1;i<=14;i++){
            const t=i/14,n=i===14?0:Math.sin(i*7+age*8+j)*10;
            ctx.lineTo((e.x-p.x)*t+n,(e.y-p.y)*t-30*(1-t)+n);
          }
          ctx.strokeStyle=j?'white':c;ctx.lineWidth=j?1.5:5;ctx.stroke();
        }
      }else if(f.kind==='claw'){
        ctx.scale(1,.79);ctx.rotate(f.angle);ctx.globalAlpha=1-age;
        for(let j=0;j<3;j++)arc(-10,-18,r-j*12,r-j*10,-1.28,-.45+age*2,c,6-j);
      }else if(f.kind==='wave'){
        ctx.globalAlpha*=1-age;
        for(let j=0;j<3;j++)arc(0,0,r*Math.sqrt(age)*(1-j*.13),r*.76*Math.sqrt(age)*(1-j*.13),0,tau,j===0?'white':c,4-j);
      }else if(f.final&&f.kind!=='hole'){
        arc(0,0,r,.75*r,0,tau,c,2);arc(0,0,r*age,r*.75*age,0,tau,'white',2);
        // The five-shot version and Newton's apple are rendered by finales.js.
        if(f.kind==='meteor'&&f.offset==null){
          const y=-330*(1-age);
          glow(0,y,44,c);
          ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(28,y-95);ctx.strokeStyle=c;ctx.lineWidth=6;ctx.stroke();
        }
      }else{
        ctx.scale(1,.77);
        ctx.fillStyle=c+(onlineMode?'0b':'20');ctx.beginPath();ctx.arc(0,0,r,0,tau);ctx.fill();
        arc(0,0,r,r,0,tau,c,2);
        if(f.kind==='hole'||f.kind==='horizon'){
          ctx.fillStyle='#08041b';ctx.beginPath();ctx.arc(0,0,r*.35,0,tau);ctx.fill();
          arc(0,0,r*.35,r*.35,0,tau,'#eee4ff',4);
          arc(0,0,r*.72,r*.12,0,tau,'#ffba63',5,-.3);
          for(let j=0;j<10;j++){
            const a=j*2.4+elapsed*(2+j*.34);
            arc(0,0,r*(.41+j*.042),r*(.08+j*.012),a,a+1.24,j%2?'#ffe4b7':'#dfacff',1.8,-.3);
          }
        }
        for(let i=0;i<(onlineMode?3:6);i++){
          const a=elapsed*4+i*tau/(onlineMode?3:6),orbit=f.kind==='orbit';
          const radius=r*(orbit?.78:1-((elapsed+i/6)%1)*.75);
          arc(0,0,radius,radius, a,a+.75,c,2);
          glow(Math.cos(a)*radius,Math.sin(a)*radius,orbit?15:8,i%2?c:'#ffe58e');
        }
      }
      ctx.restore();
      if(f.r>35){ctx.save();ctx.globalAlpha=Math.min(1,f.life*4);arc(p.x,p.y,r,r*.77,0,tau,f.u.team===player.team?'#47cfff':'#ff5367',2);ctx.restore();}
    }
    if(!window.battle3D?.ready){
      for(const gas of gases){ctx.save();ctx.fillStyle='rgba(112,235,90,.32)';ctx.strokeStyle='#c6ff97';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(gas.x,gas.y);for(const v of gas.polygon)ctx.lineTo(v.x,v.y);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();}
    }
    // Gas billows stay inside the same footprint used by damage checks.
    for(const gas of gases){
      const lifeFade=Math.min(1,gas.age*6,(2-gas.age)*3);
      ctx.save();ctx.beginPath();const origin=project(gas,.15);ctx.moveTo(origin.x,origin.y);for(const v of gas.polygon){const q=project(v,.15);ctx.lineTo(q.x,q.y);}ctx.closePath();ctx.clip();ctx.globalAlpha=.32*Math.max(0,lifeFade);ctx.globalCompositeOperation='screen';
      for(let i=0;i<(iphone?8:28);i++){
        const seed=(i*0.61803398875)%1;
        const theta=(gas.circle?seed*Math.PI*2:(seed*2-1)*gas.halfAngle)+Math.atan2(gas.dy,gas.dx);
        const radius=gas.range*(.13+.76*((i*.381966)%1))*Math.min(1,.18+gas.age*3.4);
        const q=project({x:gas.x+Math.cos(theta)*radius,y:gas.y+Math.sin(theta)*radius},.18+(i%4)*.18);
        const r=12+(i%5)*3+3*Math.sin(elapsed*2+i);
        const grad=ctx.createRadialGradient(q.x,q.y,0,q.x,q.y,r);grad.addColorStop(0,i%3?'#9dff70aa':'#dcffb6bb');grad.addColorStop(1,'#60b83a00');
        ctx.fillStyle=grad;ctx.beginPath();ctx.arc(q.x,q.y,r,0,Math.PI*2);ctx.fill();
      }
      ctx.restore();
      ctx.save();ctx.globalAlpha=Math.max(0,lifeFade);ctx.strokeStyle=gas.team===player.team?'#47cfff':'#ff5367';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(origin.x,origin.y);for(const v of gas.polygon){const q=project(v,.15);ctx.lineTo(q.x,q.y);}ctx.closePath();ctx.stroke();ctx.restore();
    }
    for(const blast of explosions){
      const p=project(blast,blast.area?.15:.65),t=blast.t/(blast.ultimate?1.8:.75),fade=Math.max(0,1-t),big=blast.ultimate;
      ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=Math.min(1,fade*2);ctx.shadowColor='#8dff34';ctx.shadowBlur=onlineMode||mobileRender?0:big?10:6;
      const ring=(big&&blast.area?150:big?78:48)*(1-Math.exp(-t*8));
      ctx.strokeStyle='#d8ffad';ctx.lineWidth=big?7:4;ctx.beginPath();ctx.ellipse(p.x,p.y,ring,ring*.37,0,0,Math.PI*2);ctx.stroke();
      for(let i=0;i<(big?18:10);i++){
        const a=i*Math.PI*2/(big?18:10),dist=ring*(.5+t*.8),r=(big?15:8)*(1-t*.6);
        ctx.fillStyle=i%2?'#81ee45':'#d4ff9a';ctx.beginPath();ctx.arc(p.x+Math.cos(a)*dist,p.y+Math.sin(a)*dist*.45,r,0,Math.PI*2);ctx.fill();
      }
      for(let n=0;n<3;n++){
        const angle=t*2.4+n*tau/3;
        arc(p.x,p.y,ring*.72,ring*.4,angle,angle+1.12,'#b4ff42',big?9:4);
      }
      if(big&&blast.area){
        const rise=Math.min(1,t*5),stem=95*rise,alpha=Math.min(1,fade*3);
        ctx.globalCompositeOperation='source-over';ctx.globalAlpha=alpha*.64;ctx.fillStyle='#90e747';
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
      arc(0,0,1,1,0,tau,f.team===player.team?'#47cfff':'#ff5367',.035);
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
    for(const caster of units.filter(u=>u.buff>0&&u.hp>0)){
      const a=project(caster,.12),age=config.buffDuration-caster.buff;
      ctx.save();ctx.translate(a.x,a.y);
      ctx.globalAlpha=Math.min(1,caster.buff*5);
      for(const side of [-1,1]){
        ctx.beginPath();ctx.moveTo(0,-18);
        for(const v of [...caster.trail].reverse()){
          const q=project(v,.45);
          ctx.lineTo(q.x-a.x+side*18,q.y-a.y-8+side*5);
        }
        ctx.strokeStyle='#ffcd53aa';ctx.lineWidth=4;ctx.stroke();
      }
      const hand=age*6;
      ctx.beginPath();ctx.moveTo(0,-16);ctx.lineTo(0,0);ctx.lineTo(26*Math.cos(hand),19*Math.sin(hand));
      ctx.strokeStyle='#fff9ae';ctx.lineWidth=2.5;ctx.stroke();
      if(age<.38)arc(0,0,22+age*119,16+age*84,0,tau,'#fff6a9',5*(1-age/.38));
      for(let i=0;i<24;i++){
        const t=tau*i/24;
        ctx.fillStyle=i%3?'#ffbf33':'#fffbc4';
        ctx.fillRect(31*Math.cos(t),22*Math.sin(t),2,i%3?2:5);
      }
      arc(0,0,35,26,-Math.PI/2,-Math.PI/2+tau*caster.buff/config.buffDuration,'#ffe073',3);
      ctx.shadowColor='#ff9e12';ctx.shadowBlur=onlineMode||mobileRender?0:8;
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
      if(b.science){
        const color=academy[b.science][3];
        ctx.strokeStyle=color;ctx.lineWidth=4;ctx.shadowColor=color;ctx.shadowBlur=onlineMode||mobileRender?0:10;
        ctx.beginPath();ctx.moveTo(b.science==='galileo'?-66:-28,0);ctx.lineTo(0,0);ctx.stroke();
        glow(0,0,13,color);
        if(b.science==='newton'){
          ctx.fillStyle='#ff3838';ctx.beginPath();ctx.arc(0,0,9,0,tau);ctx.fill();
          arc(4,-7,4,5,3,5,'#9eff6f',3);
        }else if(b.science==='mendeleev'){
          const ec=['#ff6a2b','#4de6ff','#ffe24d'][b.elem||0];
          ctx.rotate(elapsed*11);ctx.fillStyle='#10263a';ctx.fillRect(-7,-10,14,20);
          ctx.strokeStyle='#e8eff5';ctx.lineWidth=1.6;ctx.strokeRect(-7,-10,14,20);
          ctx.fillStyle=ec;ctx.fillRect(-4,-7,8,14);
        }else if(b.science==='hawking')arc(0,0,6,6,0,tau,'#230837',6);
        else if(b.science==='schrodinger'){
          for(let j=0;j<3;j++)arc(-j*9,0,4,10,0,tau,color,2);
        }else arc(0,0,6,11,0,tau,'white',1.5,elapsed*8);
      }else if(b.card){
        ctx.shadowColor='#ff35ba';ctx.shadowBlur=onlineMode||mobileRender?0:9;ctx.fillStyle='#ff51b8';ctx.fillRect(-23,-2,22,4);
        ctx.rotate(elapsed*10);ctx.fillStyle='#240b38';ctx.fillRect(-6,-9,12,18);
        ctx.strokeStyle='#ffc77a';ctx.lineWidth=1.5;ctx.strokeRect(-6,-9,12,18);
        ctx.fillStyle='#ff77d5';for(let i=-1;i<=1;i++)ctx.fillRect(-3,i*4-1,6,2);
      }else if(b.hostile){
        const slow=fields.some(f=>Math.hypot(b.x-f.x,b.y-f.y)<f.r);
        glow(0,0,10,'#ff5832');
        if(slow)arc(0,0,10,10,0,tau,'#eccaff');
      }else{
        const color=b.curie?'#80ff68':b.boost?'#ffc32c':'#00deff';
        ctx.shadowBlur=onlineMode||mobileRender?0:6;ctx.shadowColor=color;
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
      arc(0,0,12,12,0,tau,b.team===player.team?'#47cfff':'#ff5367',2.4);
      ctx.restore();
    }
    ctx.restore();
    for(const punch of punches){
      const a=project(punch,.35),b=project({x:punch.x+punch.dx*680,y:punch.y+punch.dy*680},.35);
      ctx.save();ctx.translate(a.x,a.y);ctx.rotate(Math.atan2(b.y-a.y,b.x-a.x));
      const d=Math.hypot(b.x-a.x,b.y-a.y);
      const edge=project({x:punch.x-punch.dy*config.beamRadius,y:punch.y+punch.dx*config.beamRadius},.35),beamWidth=2*Math.hypot(edge.x-a.x,edge.y-a.y);
      const charging=punch.windup>0;
      const t=charging?1-Math.max(0,punch.windup)/config.punchWindup:1-Math.max(0,punch.life)/.55;
      ctx.lineCap='round';ctx.shadowColor='#bb48ff';ctx.shadowBlur=onlineMode||mobileRender?0:22;
      if(charging){
        ctx.strokeStyle='rgba(220,172,255,.85)';ctx.lineWidth=2;ctx.setLineDash([12,9]);ctx.beginPath();ctx.moveTo(0,-beamWidth/2);ctx.lineTo(d,-beamWidth/2);ctx.moveTo(0,beamWidth/2);ctx.lineTo(d,beamWidth/2);ctx.stroke();ctx.setLineDash([]);
        for(let i=0;i<10;i++){const angle=i*Math.PI/5+t*4,r=65-42*t;ctx.fillStyle=i%2?'#e8bbff':'#b849ff';ctx.save();ctx.translate(Math.cos(angle)*r,Math.sin(angle)*r);ctx.rotate(angle);ctx.fillRect(-5,-5,10,10);ctx.restore();}
        ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(0,0,5+12*t,0,Math.PI*2);ctx.fill();
      }else{
        const reach=d*Math.min(1,(.55-Math.max(0,punch.life))/.36);const fade=Math.min(1,(1-t)*5);ctx.globalAlpha=fade*.87;ctx.globalCompositeOperation='source-over';ctx.shadowBlur=onlineMode||mobileRender?0:9;
        ctx.strokeStyle=punch.team===player.team?'#47cfff':'#ff5367';ctx.lineWidth=beamWidth+5;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(reach,0);ctx.stroke();
        for(const [width,color] of [[beamWidth,'#450d9b'],[beamWidth*.72,'#6414cb'],[beamWidth*.47,'#aa4aff'],[beamWidth*.22,'#e0aaff'],[5,'#fffaff']]){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(reach,0);ctx.stroke();}
        for(let j=0;j<4;j++){
          const wave=(t*3+j*.25)%1;
          arc(reach-wave*48,0,8+13*wave,beamWidth*(.32+wave*.49),0,tau,'#ddabff',3*(1-wave));
        }
        for(let i=0;i<8;i++){const x=((i/8+t*.35)%1)*reach;ctx.strokeStyle=i%2?'#fff':'#d082ff';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x,0,8,24+8*Math.sin(t*8+i),0,-1.2,1.2);ctx.stroke();}
        ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(0,0,25+10*t,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(reach,0,15+8*Math.sin(t*Math.PI),0,Math.PI*2);ctx.fill();
        for(let i=0;i<14;i++){const x=reach*((i*.618+t*.8)%1),side=i%2?1:-1,y=side*(27+(i%4)*7);ctx.strokeStyle=i%3?'#c482ff':'#ffffff';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x-27,y);ctx.lineTo(x-9,y-side*8);ctx.lineTo(x,y+side*6);ctx.lineTo(x+24,y-side*6);ctx.stroke();} 
      }
      ctx.restore();
      if(punch.owner===player)label('E = mc²',480,94,punch.windup>0?30:39,'#e0aaff');
    }
    fx.render(project,onlineMode||mobileRender,!motionOn.checked);
    finales.render(project,motionOn.checked,onlineMode);
    if(!intro)drawLinks(project,label);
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
      const offset=h.big?72:53;
      label(String(h.damage),a.x+(a.x>W-offset-42?-offset:offset),a.y-14-49*t,h.big?38:24,h.color);
    }
    ctx.restore();
    // Keep gameplay information above bright additive layers.
    if(window.battle3D?.ready){
      ctx.save();
      for(const unit of combatants()){
        if(unit.hp<=0)continue;
        const max=unit.maxHp||config.hp,color=unit.team===player.team?'#69e8e3':'#ff8077',label=unit.isPlayer&&!spectating?(displayName()):(unit.name||heroNames[unit.character]||'상대');
        if(unit.character==='golem')unit.height=unit.awake?3.15:2.45;
        const pos=window.battle3D.project(unit);
        if(unit.guardUntil>elapsed){
          ctx.textAlign='center';ctx.font='bold 13px sans-serif';ctx.lineWidth=3;ctx.strokeStyle='#071526';
          ctx.strokeText('피해 감소 80%',pos.x,pos.y-39);ctx.fillStyle='#81fff5';ctx.fillText('피해 감소 80%',pos.x,pos.y-39);
        }
        ctx.textAlign='center';ctx.font='bold 12px sans-serif';ctx.lineWidth=3;ctx.strokeStyle='#10232b';ctx.strokeText(label,pos.x,pos.y-10);ctx.fillStyle='#fff';ctx.fillText(label,pos.x,pos.y-10);ctx.fillStyle='#152d37';ctx.fillRect(pos.x-27,pos.y-4,54,6);ctx.fillStyle=color;ctx.fillRect(pos.x-26,pos.y-3,52*Math.max(0,unit.hp)/max,4);ctx.textAlign='left';
      }
      ctx.restore();
    }
    ctx.save();ctx.textAlign='center';ctx.lineJoin='round';
    const topEnemy=enemiesOf(player)[0]||enemy;
    for(const [u,max,x,c,nm] of [[player,player.maxHp||config.hp,24,'#56f4e9',spectating?player.name:displayName()],[topEnemy,topEnemy.maxHp||99999,656,'#ff6777',topEnemy.name||(onlineMode?heroNames[topEnemy.character]:'훈련 상대')]]){
      ctx.fillStyle='#091831';ctx.fillRect(x,17,280,24);ctx.fillStyle=c;
      ctx.fillRect(x+3,20,274*Math.max(0,u.hp)/max,18);
      label(nm+'   '+Math.max(0,Math.ceil(u.hp))+' / '+max,x+140,35,16,'white');
    }
    if(control){
      const {scores,owner,index,remaining}=control,c=['#ffdf65','#56f4e9','#ff6777','#fff'][owner];
      const ring=(point,color,dashed)=>{
        const a=project(point,.13),b=project({...point,x:point.x+84},.13),d=project({...point,y:point.y+84},.13);
        ctx.save();ctx.beginPath();ctx.ellipse(a.x,a.y,Math.abs(b.x-a.x),Math.abs(d.y-a.y),0,0,Math.PI*2);
        if(!dashed){ctx.strokeStyle='#091831ad';ctx.lineWidth=8;ctx.stroke();}
        ctx.strokeStyle=color;ctx.lineWidth=dashed?2:4;
        if(dashed)ctx.setLineDash([6,5]);
        ctx.stroke();ctx.globalAlpha=dashed?.05:.16;ctx.fillStyle=color;ctx.fill();ctx.restore();
      };
      ring(points[index],c,false);
      if(rule==='relay'&&remaining<3)ring(points[(index+1)%3],'#ffdf65',true);
      ctx.fillStyle='#08152bea';ctx.fillRect(320,9,320,50);
      for(const i of [0,1]){
        const x=330+206*i,tint=i?'#ff6777':'#56f4e9';
        label(scores[i].toFixed(1)+'초',x+47,35,18,tint);
        ctx.fillStyle='#40536b';ctx.fillRect(x,44,94,5);
        ctx.fillStyle=tint;ctx.fillRect(x,44,94*scores[i]/18,5);
      }
      label(['거점 대기','블루 점령','레드 점령','경합 중'][owner],480,28,16,c);
      label(rule==='relay'?Math.ceil(remaining)+'초 뒤 이동':'목표 18초',480,48,13,'white');
    }
    if(onlineMode&&elapsed<3&&!spectating){
      ctx.save();ctx.globalAlpha=Math.min(1,3-elapsed);
      label(battleLabel({arena:arenaId,rule}),480,control?88:64,18,'#fff');
      ctx.restore();
    }
    if(control&&!player.hp&&!spectating){
      const seconds=Math.ceil(player.respawn??respawnDelay);
      ctx.fillStyle='#061831ea';ctx.fillRect(382,84,196,44);
      label(seconds?seconds+'초 후 부활':'부활 중',480,113,22,'#95f8ff');
      ctx.fillStyle='#60edef';ctx.fillRect(382,125,196*(1-(player.respawn??respawnDelay)/respawnDelay),3);
    }else if(player.energy===100)label(keyName(layout[7])+'   '+(skillNames[selectedCharacter][3])+' 준비',480,control?79:37,19,'#ffe36e');
    ctx.restore();
    canvas.style.transform=!mobileRender&&shake&&motionOn.checked?'translate('+shake*Math.sin(elapsed*240)+'px,'+shake+'px)':'';
  }
  const by=id=>document.getElementById(id);
  const sceneOn=by('sceneOn'),motionOn=by('motionOn'),audioOn=by('audioOn');
  let intro=0;

  const base=['KeyW','KeyA','KeyS','KeyD','Numpad7','Numpad8','Numpad9','Numpad6'];
  const names=['위','왼쪽','아래','오른쪽','광양자','특수 상대성 이론','공간 왜곡','E=mc²'];
  const keyName=k=>k.replace(/^Key|^Digit/,'').replace('Numpad','Num ').replace('Arrow','');
  let prefs={};
  try{prefs=JSON.parse(localStorage.getItem('battle.v1'))||{}}catch{}
  let layout=prefs.layout||base,nickname=prefs.nickname||'아인슈타인',pending=-1,draft,slot=0;
  const isMobileDevice=()=>/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)||navigator.maxTouchPoints>0||matchMedia('(pointer: coarse)').matches;
  const defaultTouch={enabled:isMobileDevice(),userToggled:false,joyScale:100,skillScale:100,joyPos:{x:15,y:74},skillPos:{x:84,y:72}};
  let touchPrefs={...defaultTouch,...(prefs.touch||{}),joyPos:{...defaultTouch.joyPos,...(prefs.touch?.joyPos||{})},skillPos:{...defaultTouch.skillPos,...(prefs.touch?.skillPos||{})}};
  if(isMobileDevice()&&!touchPrefs.userToggled)touchPrefs.enabled=true;
  let touchVec={x:0,y:0},editingTouch=false;
  function enterMobileFullscreen(){
    if(!isMobileDevice()&&!touchPrefs.enabled)return;
    const el=document.documentElement;
    if(!document.fullscreenElement){
      const req=el.requestFullscreen||el.webkitRequestFullscreen;
      if(req)try{Promise.resolve(req.call(el)).then(()=>{screen.orientation?.lock?.('landscape').catch(()=>{});}).catch(()=>{});}catch{}
    }
  }
  const book=by('book');
  muted=!!prefs.muted;sfx.setMuted(muted);
  const lobbyMusic=by('lobbyMusic'),musicOn=by('musicOn');
  let musicEnabled=prefs.music??!muted;
  lobbyMusic.volume=.28;
  function syncMusic(){
    if(!musicEnabled||document.hidden||title.classList.contains('closed')){
      lobbyMusic.pause();return;
    }
    if(lobbyMusic.paused)lobbyMusic.play().catch(()=>{});
  }
  new MutationObserver(syncMusic).observe(title,{attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange',syncMusic);
  document.addEventListener('click',syncMusic);
  document.addEventListener('keydown',syncMusic);
  window.addEventListener('pagehide',()=>lobbyMusic.pause());
  window.addEventListener('pageshow',syncMusic);
  mute.textContent=muted?'소리 끔':'소리 켬';
  sceneOn.checked=prefs.scene??true;motionOn.checked=prefs.motion??true;
  function persist(){
    try{localStorage.setItem('battle.v1',JSON.stringify({layout,nickname,muted,music:musicEnabled,scene:sceneOn.checked,motion:motionOn.checked,touch:touchPrefs}))}catch{}
  }
  let touchLayoutState=-1,nextTouchPaint=0;
  window.addEventListener('resize',()=>applyTouchPrefs());
  function applyTouchPrefs(force=true){
    const tc=by('touch-controls'),joy=by('joy-pad'),sp=by('skill-pad');
    if(!tc||!joy||!sp)return;
    const inGame=title.classList.contains('closed')&&!ended&&!paused;
    const mobile=touchPrefs.enabled&&title.classList.contains('closed');
    const state=Number(mobile)+2*Number(inGame)+4*Number(editingTouch);
    if(force||state!==touchLayoutState){
      touchLayoutState=state;
      layoutTouchControls(tc,joy,sp,inGame,mobile);
    }
    if(inGame&&player&&!tc.hidden&&(force||performance.now()>=nextTouchPaint)){
      nextTouchPaint=performance.now()+50;
      updateTouchButtons(sp);
    }
  }
  function layoutTouchControls(tc,joy,sp,inGame,mobile){
    document.body.classList.toggle('mobile-mode',mobile);
    tc.hidden=!(editingTouch||(touchPrefs.enabled&&inGame));
    tc.classList.toggle('editing',editingTouch);
    by('edit-touch-bar').hidden=!editingTouch;
    by('mobile-top-btns').hidden=editingTouch||!inGame;
    const autoFit=Math.min(1,Math.max(.58,Math.min(innerWidth/760,innerHeight/400)));
    const js=(touchPrefs.joyScale/100)*autoFit,ss=(touchPrefs.skillScale/100)*autoFit;
    joy.style.setProperty('--joy-scale',js);
    sp.style.setProperty('--skill-scale',ss);
    const jHalfX=Math.min(45,(64*js+10)/Math.max(1,innerWidth)*100);
    const jHalfY=Math.min(45,(64*js+10)/Math.max(1,innerHeight)*100);
    const sHalfX=Math.min(45,(95*ss+10)/Math.max(1,innerWidth)*100);
    const sHalfY=Math.min(45,(88*ss+10)/Math.max(1,innerHeight)*100);
    joy.style.left=clamp(touchPrefs.joyPos.x,jHalfX,100-jHalfX)+'%';
    joy.style.top=clamp(touchPrefs.joyPos.y,jHalfY,100-jHalfY)+'%';
    joy.style.bottom='auto';
    sp.style.left=clamp(touchPrefs.skillPos.x,sHalfX,100-sHalfX)+'%';
    sp.style.top=clamp(touchPrefs.skillPos.y,sHalfY,100-sHalfY)+'%';
    sp.style.bottom='auto';
  }
  function updateTouchButtons(sp){
    const atk=sp.querySelector('.atk'),s1=sp.querySelector('.s1'),s2=sp.querySelector('.s2'),ult=sp.querySelector('.ult');
    const setBtn=(el,label,ratio,cooling,ready)=>{
      if(!el)return;
      if(el.textContent!==label)el.textContent=label;
      const percent=String(Math.round(clamp(ratio,0,1)*100));
      if(el.style.getPropertyValue('--p')!==percent)el.style.setProperty('--p',percent);
      el.classList.toggle('cooling',cooling);
      el.classList.toggle('ready',ready);
    };
    const shotCd=player.shot||0,bCd=player.buffCd||0,fCd=player.fieldCd||0,en=Math.floor(player.energy||0);
    const bMax=academy[selectedCharacter]?.[7]||config.buffCooldown;
    const fMax=academy[selectedCharacter]?.[8]||config.fieldCooldown;
    setBtn(atk,shotCd>.05?shotCd.toFixed(1):'공격',shotCd>.05?shotCd/.7:0,shotCd>.05,shotCd<=.05);
    setBtn(s1,bCd>.05?bCd.toFixed(1):'스킬 1',bCd>.05?bCd/Math.max(1,bMax):0,bCd>.05,bCd<=.05);
    setBtn(s2,fCd>.05?fCd.toFixed(1):'스킬 2',fCd>.05?fCd/Math.max(1,fMax):0,fCd>.05,fCd<=.05);
    setBtn(ult,en>=100?'궁극기':en+'%',en/100,false,en>=100);
  }
  // Prevent unwanted browser selection, drag-save, context menus & pull-to-refresh
  window.addEventListener('contextmenu',e=>{if(!e.target.closest('input,textarea'))e.preventDefault();});
  window.addEventListener('dragstart',e=>e.preventDefault());
  // Virtual joystick (multi-touch safe)
  const joyPad=by('joy-pad'),joyKnob=by('joy-knob'),skillPad=by('skill-pad');
  let joyId=null;
  function updateKnob(cx,cy){
    const r=joyPad.getBoundingClientRect(),ox=r.left+r.width/2,oy=r.top+r.height/2;
    const max=r.width*.38,dx=cx-ox,dy=cy-oy,d=Math.hypot(dx,dy)||1,cl=Math.min(d,max);
    const nx=(dx/d)*(cl/max),ny=(dy/d)*(cl/max);
    touchVec.x=nx;touchVec.y=ny;
    joyKnob.style.transform=`translate(${nx*42}px,${ny*42}px)`;
  }
  joyPad.addEventListener('pointerdown',e=>{
    if(editingTouch)return;
    e.preventDefault();joyId=e.pointerId;joyPad.setPointerCapture(e.pointerId);updateKnob(e.clientX,e.clientY);
  });
  joyPad.addEventListener('pointermove',e=>{if(!editingTouch&&e.pointerId===joyId)updateKnob(e.clientX,e.clientY);});
  function releaseJoy(e){if(e.pointerId!==joyId)return;joyId=null;touchVec.x=0;touchVec.y=0;joyKnob.style.transform='';}
  joyPad.addEventListener('pointerup',releaseJoy);joyPad.addEventListener('pointercancel',releaseJoy);
  // Touch skill buttons
  document.querySelectorAll('#skill-pad .touch-btn').forEach(btn=>{
    const code=btn.dataset.code;
    btn.addEventListener('pointerdown',e=>{
      if(editingTouch)return;
      e.preventDefault();btn.setPointerCapture(e.pointerId);btn.classList.add('pressed');
      if(code==='Numpad7')beginAttack();else action(code);
    });
    const rel=()=>{btn.classList.remove('pressed');if(code==='Numpad7')releaseAttack();};
    btn.addEventListener('pointerup',rel);btn.addEventListener('pointercancel',rel);
  });
  // Drag-to-reposition touch UI in edit mode
  function bindDrag(el,key){
    let dragging=false;
    el.addEventListener('pointerdown',e=>{if(!editingTouch)return;e.preventDefault();dragging=true;el.setPointerCapture(e.pointerId);});
    el.addEventListener('pointermove',e=>{
      if(!dragging||!editingTouch)return;
      touchPrefs[key]={x:clamp(e.clientX/innerWidth*100,6,94),y:clamp(e.clientY/innerHeight*100,14,92)};
      applyTouchPrefs();
    });
    el.addEventListener('pointerup',()=>dragging=false);
    el.addEventListener('pointercancel',()=>dragging=false);
  }
  bindDrag(joyPad,'joyPos');bindDrag(skillPad,'skillPos');
  by('touchOn').checked=touchPrefs.enabled;
  by('joyScale').value=touchPrefs.joyScale;
  by('skillScale').value=touchPrefs.skillScale;
  by('touchOn').onchange=()=>{touchPrefs.enabled=by('touchOn').checked;touchPrefs.userToggled=true;applyTouchPrefs();persist();};
  by('mobilePauseBtn').onclick=e=>{e.stopPropagation();toggle();};
  by('mobileFsBtn').onclick=e=>{e.stopPropagation();if(document.fullscreenElement)document.exitFullscreen?.().catch(()=>{});else enterMobileFullscreen();};
  // Let the user choose when the browser's fullscreen notice may cover the arena.
  by('joyScale').oninput=()=>{touchPrefs.joyScale=Number(by('joyScale').value);applyTouchPrefs();};
  by('skillScale').oninput=()=>{touchPrefs.skillScale=Number(by('skillScale').value);applyTouchPrefs();};
  by('editTouch').onclick=()=>{book.close();editingTouch=true;applyTouchPrefs();};
  by('resetTouchPos').onclick=()=>{touchPrefs.joyPos={...defaultTouch.joyPos};touchPrefs.skillPos={...defaultTouch.skillPos};touchPrefs.joyScale=100;touchPrefs.skillScale=100;by('joyScale').value=100;by('skillScale').value=100;applyTouchPrefs();};
  by('doneTouchPos').onclick=()=>{editingTouch=false;persist();applyTouchPrefs();};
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
    audioOn.checked=!muted;musicOn.checked=musicEnabled;book.showModal();
  };
  by('defaults').onclick=()=>{draft=[...base];pending=-1;bindings()};
  let savedMotion,savedScene;
  by('settings').addEventListener('click',()=>{savedMotion=motionOn.checked;savedScene=sceneOn.checked});
  book.onclose=()=>{
    if(!book.open&&!by('lobby').hidden&&!onlineMode)clearRoom();
    if(!by('options').hidden){motionOn.checked=savedMotion;sceneOn.checked=savedScene}
    pending=-1;
  };
  by('save').onclick=()=>{
    if(pending>=0)return bindings('키를 입력하거나 Esc로 취소해 줘.');
    savedMotion=motionOn.checked;savedScene=sceneOn.checked;
    layout=draft;nickname=by('nick').value.trim()||'아인슈타인';
    musicEnabled=musicOn.checked;syncMusic();
    if(audioOn.checked===muted)mute.click();
    refresh();persist();book.close();
  };
  const einsteinDetails=by('details').innerHTML;
  const curieDetails='<p><b>방사선 가스</b><br>2초간 가스 살포. 최대 3회, 매번 피해 14·표식 +1·에너지 +4%. 표식은 6초간 최대 10개.</p><p><b>방사능 확산</b><br>자신 주변에 넓은 원형 가스를 2초간 살포. 피해를 줄 때마다 표식 1개. 재사용 8초.</p><p><b>표식 폭발</b><br>전방 500 이내, 벽에 가리지 않은 가장 가까운 표식 보유 적의 표식을 소모해 개당 피해 23을 줘. 재사용 10초.</p><p><b>방사성 원소 붕괴</b><br>주변 적에게 표식 2개를 추가하고 폭발, 표식당 피해 37.</p>';
  const academy=window.academy;
  const roster=['einstein','curie','turing',...Object.keys(academy)];
  const heroNames={einstein:'아인슈타인',curie:'마리 퀴리',turing:'앨런 튜링'};
  const displayName=()=>nickname==='아인슈타인'?heroNames[selectedCharacter]:nickname;
  const skillNames={
    einstein:['광양자','특수 상대성 이론','공간 왜곡','E=mc²'],
    curie:['방사선 가스','방사능 확산','표식 폭발','방사성 원소 붕괴'],
    turing:['명령 입력','튜링 기계','모방 게임','범용 튜링 기계']
  };
  const turingDetails=[
    '피해 22의 카드를 발사해. 골렘이 적중한 적을 3초간 우선 추적해.',
    '체력 500의 골렘을 소환해. 다시 누르면 돌진 후 피해 48. 돌진 재사용 4초, 파괴 후 재소환 7초.',
    '골렘과 위치를 바꿔. 골렘이 착지하며 피해 65와 0.7초 기절을 줘. 재사용 10초.',
    '골렘이 없으면 소환해. 6초간 광역 공격과 카드 복제를 사용하고 마지막에 피해 110의 충격파를 방출해.'
  ].map(text=>'<p><b></b><br>'+text+'</p>').join('');
  const cutins={};
  const quotes={einstein:'질량을 에너지로 전환한다.',curie:'보이지 않는 빛이 모든 것을 깨뜨린다.',turing:'기계는 생각할 수 있는가? 답은 지금 증명된다.'};
  const heroQuote=id=>academy[id]?academy[id][4]:(quotes[id]||quotes.einstein);
  for(const [id,def] of Object.entries(academy)){
    heroNames[id]=def[0];skillNames[id]=def[5];
  }
  function artUrl(id){
    const file=id==='einstein'?'einstein-cover':id==='curie'?'marie-curie-cutin':id+'-cutin';
    return 'assets/'+file+'.webp';
  }
  function loadCutin(id){
    if(!cutins[id]){const img=new Image();img.src=artUrl(id);cutins[id]=img;}
    return cutins[id];
  }
  // Decode and resize once before combat, keeping at most two prepared portraits.
  const preparedArt=new Map();
  function warmCutin(id){
    finales.warm(id);
    if(preparedArt.has(id))return;
    const img=loadCutin(id);
    if(preparedArt.size>=2)preparedArt.delete(preparedArt.keys().next().value);
    preparedArt.set(id,null);
    img.decode().then(()=>{
      if(!preparedArt.has(id))return;
      const surface=document.createElement('canvas');surface.width=960;surface.height=540;
      surface.getContext('2d').drawImage(img,0,0,960,540);
      preparedArt.set(id,surface);
    }).catch(()=>preparedArt.delete(id));
  }
  warmCutin(selectedCharacter);
  function updateSkills(){
    warmCutin(selectedCharacter);
    names.splice(4,4,...skillNames[selectedCharacter]);
    cells.forEach((c,i)=>c.firstChild.textContent=keyName(layout[i+4])+' '+names[i+4]);
  }
  function showSlot(index){
    slot=(index+roster.length)%roster.length;
    const id=roster[slot],def=academy[id];
    if(def)loadCutin(id);
    const accent=def?.[3]||['#56e4ff','#a8fa70','#ff79c9'][slot];
    by('manual').style.setProperty('--accent',accent);
    by('stage').classList.add('scientist');
    by('stage').dataset.number=String(slot+1).padStart(2,'0')+' / '+roster.length;

    const pairs=Object.values(links).filter(row=>row[2][id]);
    const toggle=by('linkToggle'),guide=by('linkGuide');
    guide.innerHTML='<small>아군 두 명이 3초 안에 지정 기술 사용 · 3인기는 1초 내 추가 합류 · 각자 궁극기로 대체 가능 · 팀 재사용 16초</small>'+
      pairs.map(([relation,name,required,,,why,fx])=>{
        const moves=Object.entries(required).map(([h,k])=>(h===id?'나':heroNames[h])+' 〈'+skillNames[h][k]+'〉');
        return '<p><b>'+name+' · '+relation+'</b><br>'+moves.join(' + ')+'<br>'+why+'<br>✦ '+linkEffects[fx]+'</p>';
      }).join('');
    const switchGuide=open=>{
      guide.hidden=!open;by('details').hidden=open;
      (open?guide:by('details')).scrollTop=0;
      toggle.textContent=open?'스킬 보기':'✦ 팀 연계 '+pairs.length;
      toggle.setAttribute('aria-expanded',String(open));
    };
    switchGuide(false);toggle.onclick=()=>switchGuide(guide.hidden);
    by('heroName').textContent=heroNames[id];
    by('heroName').dataset.en=def?.[1]||['ALBERT EINSTEIN','MARIE CURIE','ALAN TURING'][slot];
    by('category').textContent=(def?def[2]:['물리학 / 균형형','화학 · 물리학 / 표식 폭발형','컴퓨터 과학 / 소환형 전략가'][slot])+' · 체력 '+statsFor(id)[0]+' · 이동 '+statsFor(id)[1]+' · 평타 충전 '+statsFor(id)[2]+'%'+(id==='curie'?'/틱':'');
    by('details').innerHTML=def?def[6].map((v,i)=>'<p><b></b><br>'+v+(i===1||i===2?' 재사용 '+def[i+6]+'초.':'')+'</p>').join(''):[einsteinDetails,curieDetails,turingDetails][slot];
    by('details').insertAdjacentHTML('afterbegin','<p class="balance-notice">표기된 기본 피해에 1.5배 적용 후 올림 · 온라인 궁극기 충전 0%로 시작</p>');
    [...by('details').children].filter(el=>!el.classList.contains('balance-notice')).forEach((el,i)=>el.firstElementChild.textContent=keyName(layout[i+4])+'  '+skillNames[id][i]);
    by('prev').textContent='‹ '+heroNames[roster[(slot+roster.length-1)%roster.length]];
    by('next').textContent=heroNames[roster[(slot+1)%roster.length]]+' ›';
    by('portrait').hidden=true;
    by('portrait').setAttribute('aria-label',heroNames[id]+' 3D 모델');
    by('model-status').hidden=false;
    by('stage').dataset.character=id;
  }
  function buildRosterGrid(){
    const grid=by('roster-grid');
    grid.innerHTML='';
    roster.forEach((id,i)=>{
      const card=document.createElement('button');
      card.type='button';
      card.className='char-card'+(id===selectedCharacter?' active':'');
      const accent=academy[id]?.[3]||['#56e4ff','#a8fa70','#ff79c9'][i]||'#56e4ff';
      card.style.setProperty('--c',accent);
      const src=artUrl(id);
      const img=document.createElement('img');img.src=src;img.alt=heroNames[id];img.loading='lazy';
      const labelEl=document.createElement('span');labelEl.textContent=heroNames[id];
      card.append(img,labelEl);
      card.onclick=()=>{showSlot(i);showRosterDetail();};
      grid.append(card);
    });
  }
  function showRosterGrid(){
    buildRosterGrid();
    by('roster-grid').hidden=false;
    document.querySelector('#manual .roster').hidden=true;
    by('backToGrid').hidden=true;
  }
  function showRosterDetail(){
    by('roster-grid').hidden=true;
    document.querySelector('#manual .roster').hidden=false;
    by('backToGrid').hidden=false;
  }
  by('backToGrid').onclick=showRosterGrid;
  const roomHero=by('roomHero'),closeRoster=book.querySelector('form button');
  let pickingInRoom=false;
  function openRoster(inRoom){
    pickingInRoom=inRoom;
    by('manual').toggleAttribute('data-room',inRoom);
    by('try').hidden=inRoom;
    closeRoster.textContent=inRoom?'방으로 돌아가기':'닫기 ×';
    by('manual').hidden=false;by('options').hidden=true;by('lobby').hidden=true;
    showRosterGrid();
    if(!book.open)book.showModal();
    book.scrollTop=0;
    by('roster-grid').querySelector('.active')?.focus();
  }
  function returnToRoom(){
    if(!pickingInRoom)return;
    pickingInRoom=false;
    by('manual').hidden=true;by('lobby').hidden=false;
    closeRoster.textContent='닫기 ×';
    by('try').hidden=false;
    roomHero.focus();
  }
  function cancelRoomPick(e){
    if(pickingInRoom){e.preventDefault();returnToRoom();}
  }
  book.addEventListener('cancel',cancelRoomPick);
  closeRoster.form.addEventListener('submit',cancelRoomPick);
  by('guide').onclick=()=>openRoster(false);
  roomHero.onclick=()=>{
    if(net?.state.connected&&!onlineMode&&!spectating&&!missingTimer)openRoster(true);
  };
  by('prev').onclick=()=>showSlot(slot-1);
  by('next').onclick=()=>showSlot(slot+1);
  let pressX;
  by('stage').onpointerdown=e=>pressX=e.clientX;
  by('stage').onpointerup=e=>{
    if(Math.abs(e.clientX-pressX)>50&&!e.target.closest('button'))showSlot(slot+Math.sign(pressX-e.clientX));
  };
  by('choose').onclick=()=>{
    const character=roster[slot];
    if(!pickingInRoom){book.close();setHero(character);return;}
    const {members,myId,connected}=net.state;
    const me=members.find(m=>m.id===myId);
    returnToRoom();
    if(!connected||onlineMode||spectating||missingTimer||me?.seat==null||character===me.character)return;
    warmCutin(character);
    net.updateProfile({character,name:nickname==='아인슈타인'?heroNames[character]:nickname,ready:false});
  };
  function setHero(id){
    slot=roster.indexOf(id);selectedCharacter=id;
    title.dataset.character=selectedCharacter;
    const def=academy[selectedCharacter];
    title.querySelector('.title-art').style.backgroundImage=def?'linear-gradient(90deg,#060f20ed,transparent 73%),url('+artUrl(selectedCharacter)+')':'';
    title.querySelector('.title-number').textContent=def?String(slot+1).padStart(2,'0')+' / '+def[1]:['01 / EINSTEIN','02 / CURIE','03 / TURING'][slot];
    title.querySelector('.title-description').innerHTML=(def?def[0]:heroNames[selectedCharacter])+'<br>'+heroQuote(selectedCharacter);
    by('start-game').textContent='테스트';if(window.battle3D)window.battle3D.selectCharacter(selectedCharacter);updateSkills();};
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
    if(onlineMode)clearRoom();
    challenge=null;reset();title.classList.remove('closed');
    document.querySelector('main').inert=true;by('start-game').focus();
  };
  function battleLabel(p){
    return (Object.hasOwn(arenas,p.arena)?arenas[p.arena]:arenas.lab)[0]+' · '+(Object.hasOwn(rules,p.rule)?rules[p.rule]:rules.duel)[0];
  }
  function buildPicker(root,initial,onChange){
    root.className='battle-picker';
    root.innerHTML='<div class="map-tabs"></div><div class="map-info"><svg viewBox="0 0 960 600" aria-hidden="true"></svg><div><select aria-label="승리 조건"></select><small></small></div></div>';
    const tabs=root.querySelector('.map-tabs'),select=root.querySelector('select');
    let arena=initial;
    function preview(){
      const [,hint,palette]=arenas[arena];
      for(const button of tabs.children)button.setAttribute('aria-pressed',String(button.dataset.key===arena));
      const mode=select.value;
      root.style.setProperty('--map-color',palette[4]);
      const svg=root.querySelector('svg');
      svg.style.background=palette[1];
      svg.innerHTML=arenaWalls(arena,mode).map(([x,y,w,h])=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="#fff"/>').join('')+
        '<circle cx="155" cy="300" r="37" fill="#60ffff"/><circle cx="805" cy="300" r="37" fill="#ff6378"/>'+
        points.slice(0,mode==='relay'?3:mode==='hold'?1:0).map(p=>'<circle cx="480" cy="'+p.y+'" r="84" stroke="#ffdf68" stroke-width="14" fill="#ffe05444"/>').join('');
      root.querySelector('small').textContent=hint+' · '+rules[mode][1];
    }
    for(const [id,[name]] of Object.entries(arenas)){
      const button=document.createElement('button');button.type='button';button.dataset.key=id;button.textContent=name;
      button.onclick=()=>{arena=id;preview();onChange?.();};tabs.append(button);
    }
    for(const [id,[name]] of Object.entries(rules))select.add(new Option(name,id));
    select.onchange=()=>{preview();onChange?.();};preview();
    return settings=>{
      if(settings){
        arena=Object.hasOwn(arenas,settings.arena)?settings.arena:'lab';
        select.value=Object.hasOwn(rules,settings.rule)?settings.rule:'duel';
        preview();
      }
      return {arena,rule:select.value};
    };
  }
  const soloSetup=buildPicker(by('soloPicker'),'orbit'),roomSetup=buildPicker(by('roomPicker'),'lab');
  for(const id of roster)by('opponent').add(new Option(heroNames[id],id));
  by('challenge').onclick=()=>by('skirmish').showModal();
  by('launchAI').onclick=()=>{
    challenge={...soloSetup(),opponent:by('opponent').value||roster[Math.floor(Math.random()*roster.length)]};
    by('skirmish').close();title.classList.add('closed');document.querySelector('main').inert=false;reset();
  };
  by('showcase').onclick=()=>{
    by('start-game').click();player.energy=100;action('Numpad6');
  };
  // 온라인 대전 로비 & Supabase Realtime 연동
  const net=window.battleNet;
  let missingTimer=0,watchTimer=0,expectedInMatch=false;
  let lobbyRequest=0, expectedHost='';
  function refreshRooms(){
    by('roomList').textContent='공개 방을 찾고 있어요…';
    net.browse();
  }
  by('refreshRooms').onclick=refreshRooms;
  net.on('rooms',rooms=>{
    const list=by('roomList');
    list.replaceChildren();
    if(!rooms){list.textContent='목록 연결 실패 · 새로고침해 주세요.';return;}
    if(!rooms.length){list.textContent='지금은 대기 중인 공개 방이 없어요.';return;}
    for(const r of rooms){
      const row=document.createElement('div'),label=document.createElement('span'),button=document.createElement('button');
      row.className='public-row';
      row.dataset.host=r.host;
      label.textContent=r.name.slice(0,24)+' 님의 방 · '+(r.mode==='3v3'?'3 대 3':'1 대 1')+' · '+battleLabel(r)+' · '+r.count+'/'+(r.mode==='3v3'?6:2);
      button.type='button';button.textContent=r.playing?'관전':'입장';
      if(r.playing){label.textContent+=' · 대전 중';button.className='watch';}
      button.onclick=()=>enterRoom(r.code,false,r);
      row.append(label,button);list.append(row);
    }
  });
  net.on('listingError',()=>{by('lobbyNotice').textContent='공개 목록 등록 실패 · 코드로 입장할 수 있어요.';});
  function clearRoom(message=''){
    returnToRoom();
    clearTimeout(watchTimer);clearTimeout(missingTimer);missingTimer=0;expectedInMatch=false;
    lobbyRequest++;expectedHost="";
    if(spectating){selectedCharacter=previousHero;spectating=false;by('watchExit').hidden=true;by('hud').hidden=false;}
    net?.stopBrowsing();
    net?.leaveRoom();
    by('matchSettings').open=false;
    by('lobby-room').hidden=true;by('lobby-connect').hidden=false;
    by('roomCode').value='';by('roomLabel').textContent='';
    by('team0').replaceChildren();by('team1').replaceChildren();
    by('startMatch').disabled=true;by('lobbyNotice').textContent=message;
    if(book.open&&!by('lobby').hidden)refreshRooms();
  }
  function interrupted(){
    if(onlineMode&&ended){
      clearRoom();by('resultHome').hidden=true;by('again').textContent='메인으로 →';
      ui['result-detail'].textContent='방이 닫혔어요.';
    }else if(onlineMode)finish(null);
    else clearRoom('연결이 끊겼어요. 다시 입장해 주세요.');
  }
  window.addEventListener('pageshow',e=>{
    if(e.persisted&&(onlineMode&&!ended||book.open&&!by('lobby').hidden))interrupted();
  });
  function showLobby(){
    by('lobby').hidden=false;by('manual').hidden=true;by('options').hidden=true;
    if(net){const cfg=net.getSavedConfig();by('sbUrl').value=cfg.url;by('sbKey').value=cfg.anonKey;}
    by('lobbyNotice').textContent='';book.showModal();refreshRooms();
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
  async function enterRoom(code,creator=false,listed=null){
    if(!net)return;
    const request=++lobbyRequest;
    net.stopBrowsing();
    expectedHost=listed?.host||'';
    spectating=!!listed?.playing;
    if(spectating)previousHero=selectedCharacter;
    roomHero.disabled=true;by('readyMatch').disabled=true;by('switchTeam').disabled=true;
    const isPublic=creator&&by('publicRoom').checked;
    by('lobbyNotice').textContent='방에 연결 중...';
    try{
      const joined=await net.joinRoom(code,{name:displayName(),character:selectedCharacter,team:creator?0:listed?.nextTeam??1,spectator:spectating,creator,isPublic,...roomSetup(),aiMask:0,aiCharacters:[],revision:0,ready:false,mode:document.querySelector(".mode-btn.active").dataset.mode});
      if(!joined||request!==lobbyRequest)return;
      if(spectating){
        if(!onlineMode){
          by('lobbyNotice').textContent='관전 연결 중…';
          watchTimer=setTimeout(()=>{
            if(request===lobbyRequest&&!onlineMode)clearRoom('진행 중인 경기 정보를 받지 못했어요.');
          },10000);
        }
        return;
      }
      by('lobby-connect').hidden=true;by('lobby-room').hidden=false;
      by('roomLabel').textContent=net.state.roomCode;
      by('roomModeLabel').textContent=(matchMode==='3v3'?'3 대 3':'1 대 1')+' · '+battleLabel(net.state.members[0]||roomSetup());
      if(!net.state.members.some(m=>m.id===net.state.myId))by('lobbyNotice').textContent='참가자 확인 중…';
    }catch(err){if(request===lobbyRequest)clearRoom(err.message||'연결 실패');}
  }
  by('createRoom').onclick=()=>{
    const code=by('roomCode').value.trim()||Math.random().toString(36).slice(2,7).toUpperCase();
    by('roomCode').value=code;enterRoom(code,true);
  };
  by('joinRoom').onclick=()=>{
    const code=by('roomCode').value.trim();
    if(!code){by('lobbyNotice').textContent='입장할 방 코드를 입력해 주세요.';return;}
    enterRoom(code);
  };
  by('leaveRoom').onclick=()=>clearRoom();
  const settingsPanel=by('matchSettings'),sizeSelect=by('roomSize');
  const matchSetup=buildPicker(by('matchPicker'),'lab',applyRoomRules);
  function checkRoomSize(){
    const blocked=[0,1].some(t=>net.state.members.filter(m=>m.team===t).length>1);
    sizeSelect.querySelector('[value="1v1"]').disabled=blocked;
    by('matchHelp').textContent='선택 즉시 적용되고 모두의 레디가 해제돼요.'+(blocked?' 1 대 1은 팀당 한 명까지 가능해요.':'');
    return !blocked||sizeSelect.value!=='1v1';
  }
  sizeSelect.onchange=applyRoomRules;
  by('applyMatch').onclick=()=>{settingsPanel.open=false;};
  settingsPanel.querySelector('summary').onclick=()=>{
    if(settingsPanel.open)return;
    const host=net.state.members[0];
    if(!host||!net.state.isHost)return;
    sizeSelect.value=host.mode;
    matchSetup(host);checkRoomSize();
  };
  function applyRoomRules(){
    const {isHost,members}=net.state,host=members[0];
    if(!host||!isHost||onlineMode||missingTimer||host.playing||!checkRoomSize()){
      if(host){matchSetup(host);sizeSelect.value=host.mode;}
      return;
    }
    const {arena,rule}=matchSetup(),mode=sizeSelect.value;
    if(host.mode===mode&&host.arena===arena&&host.rule===rule)return;
    net.updateProfile({arena,rule,mode,revision:host.revision+1,ready:false});
  }
  const prepared=(m,host)=>m.ready===true&&m.readyRevision===host.revision&&!m.playing;
  function teamSlots(members,team){
    const host=members[0],limit=host.mode==='3v3'?3:1;
    const humans=members.filter(m=>m.team===team).length;
    const seats=Array.from({length:limit},(_,i)=>members.find(m=>m.team===team&&m.seat===i));
    const enabled=seats.map((m,i)=>!m&&!!(host.aiMask&(1<<(team*3+i))));
    return {humans,seats,enabled,bots:enabled.filter(Boolean).length,limit};
  }
  function canStart({members,isHost}){
    const host=members[0];
    if(!isHost||!host?.creator||!members.every(m=>m.seat!=null&&prepared(m,host)))return false;
    return [0,1].every(team=>{
      const {humans,bots,limit}=teamSlots(members,team);
      return humans<=limit&&humans+bots>0;
    });
  }
  by('readyMatch').onclick=()=>{
    const {members,myId}=net.state,me=members.find(m=>m.id===myId);
    if(!me||onlineMode||missingTimer)return;
    net.updateProfile({ready:!prepared(me,members[0]),readyRevision:members[0].revision});
  };
  function toggleBot(team,index){
    const {members,isHost}=net.state;
    if(!isHost||onlineMode||missingTimer)return;
    const {limit,seats}=teamSlots(members,team);
    if(index>=limit||seats[index])return;
    const host=members[0];
    net.updateProfile({aiMask:host.aiMask^(1<<(team*3+index)),ready:false,revision:host.revision+1});
  }
  function setBotCharacter(team,index,character){
    const {members,isHost}=net.state;
    if(!isHost||onlineMode||missingTimer||!teamSlots(members,team).enabled[index])return;
    if(character&&!roster.includes(character))return;
    const host=members[0],choices=Array.from({length:6},(_,i)=>host.aiCharacters?.[i]||'');
    choices[team*3+index]=character;
    net.updateProfile({aiCharacters:choices,ready:false,revision:host.revision+1});
  }
  function drawSeats(team,slots,host,myId,isHost){
    const list=by('team'+team);
    list.replaceChildren();
    for(let i=0;i<3;i++){
      const li=document.createElement('li'),m=slots.seats[i];
      const number=document.createElement('span');
      number.className='seat-no';number.textContent='0'+(i+1);
      li.append(number);list.append(li);
      if(i>=slots.limit){
        li.className='locked';li.append('1 대 1 · 사용 안 함');continue;
      }
      if(m){
        li.className='human-seat'+(m.id===myId?' mine':'');
        li.classList.toggle('prepared',prepared(m,host));
        const avatar=document.createElement('span'),info=document.createElement('div');
        avatar.className='seat-avatar';
        avatar.setAttribute('aria-label','플레이어');
        if(roster.includes(m.character))avatar.style.backgroundImage='url('+artUrl(m.character)+')';
        const name=document.createElement('strong'),detail=document.createElement('small');
        name.textContent=(m.id===host.id?'★ ':'')+(m.name||'플레이어')+(m.id===myId?' (나)':'');
        detail.textContent=(heroNames[m.character]||'')+(prepared(m,host)?' · ✓ 레디':' · 대기');
        info.append(name,detail);li.append(avatar,info);
      }else{
        const on=slots.enabled[i],button=document.createElement('button');
        li.className=on?'ai-slot':'vacant';
        if(on){
          const select=document.createElement('select');
          select.className='ai-character';
          select.setAttribute('aria-label',(team?'레드':'블루')+' 팀 '+(i+1)+'번 AI 캐릭터');
          select.add(new Option('랜덤',''));
          for(const id of roster)select.add(new Option(heroNames[id],id));
          select.value=roster.includes(host.aiCharacters?.[team*3+i])?host.aiCharacters[team*3+i]:'';
          select.disabled=!isHost;
          select.onchange=()=>setBotCharacter(team,i,select.value);
          li.append(select);
        }else li.append('빈자리');
        button.type='button';button.textContent=on?'AI ON':'AI OFF';
        button.setAttribute('aria-pressed',String(on));
        button.setAttribute('aria-label',(team?'레드':'블루')+' 팀 '+(i+1)+'번 자리 AI');
        button.disabled=!isHost;button.title=isHost?'AI 켜기 / 끄기':'방장만 변경할 수 있어요';
        button.onclick=()=>toggleBot(team,i);li.append(button);
      }
    }
  }
  function makeRoster(members){
    const fighters=members.map(m=>({id:m.id,name:m.name,character:m.character,team:m.team??0,seat:m.seat}));
    // Draw once on the host, without replacement among bots, on every round.
    const pool=[...roster];
    let number=0;
    for(const team of [0,1]){
      const {enabled}=teamSlots(members,team);
      for(let i=0;i<enabled.length;i++){
        if(!enabled[i])continue;
        const chosen=members[0].aiCharacters?.[team*3+i];
        const character=roster.includes(chosen)?chosen:pool.splice(Math.floor(Math.random()*pool.length),1)[0];
        fighters.push({id:'ai-'+team+'-'+i,name:'AI '+(++number)+' · '+heroNames[character],team,seat:i,character,isBot:true});
      }
    }
    return fighters;
  }
  by('switchTeam').onclick=async()=>{
    if(!net||!net.state.connected)return;
    const me=net.state.members.find(m=>m.id===net.state.myId);
    const nextTeam=me?.team===0?1:0;
    await net.updateProfile({team:nextTeam,ready:false});
  };
  by('startMatch').onclick=()=>{
    if(onlineMode||missingTimer||!canStart(net.state))return;
    settingsPanel.open=false;
    const roster=makeRoster(net.state.members);
    const host=net.state.members[0];
    if(host.isPublic)net.advertise({code:net.state.roomCode,host:host.id,name:host.name,arena:host.arena,rule:host.rule,mode:matchMode,count:net.state.members.length,playing:true});
    nextView=0;
    const round={type:'start',mode:host.mode,roster,arena:host.arena,rule:host.rule};
    net.sendGame(round);
    book.close();title.classList.add('closed');document.querySelector('main').inert=false;reset(roster,round);
    net.updateProfile({playing:true,ready:false,revision:host.revision+1});
  };
  function renderRoom({members,hostId,isHost,myId,previousHost}){
      if(previousHost&&previousHost===expectedHost){
        expectedHost=hostId;
        if(onlineMode&&!ended){finish(null);return;}
      }
      const missing=!members[0]?.creator||(expectedHost&&hostId!==expectedHost)||
        (onlineMode&&!ended&&units.some(u=>!u.isBot&&!members.some(m=>m.id===u.id)));
      if(missing){
        by('startMatch').disabled=true;
        if(!missingTimer)missingTimer=setTimeout(()=>{
          missingTimer=0;
          if(onlineMode)interrupted();else clearRoom('방이 닫혔거나 존재하지 않아요.');
        },expectedHost&&onlineMode?2200:8500);
        return;
      }
      clearTimeout(missingTimer);missingTimer=0;
      if(onlineMode)return;
      if(spectating){
        if(!members[0].isPublic)return clearRoom('공개 방만 관전할 수 있어요.');
        return;
      }
      if(!members.some(m=>m.id===myId))return;
      by('readyMatch').disabled=members.find(m=>m.id===myId).seat==null;
      const host=members[0];

      if(host.playing&&!expectedInMatch)return clearRoom('이미 대전이 시작된 방이에요.');
      if(!isHost&&members.some(m=>m.id===myId&&m.creator))return clearRoom('이미 사용 중인 방 코드예요.');
      expectedHost=hostId;
      settingsPanel.hidden=!isHost;
      if(!isHost)settingsPanel.open=false;
      if(settingsPanel.open)checkRoomSize();
      matchMode=host.mode==='3v3'?'3v3':'1v1';
      const limit=matchMode==='3v3'?6:2;
      if(members.findIndex(m=>m.id===myId)>=limit)return clearRoom('정원이 찼어요.');
      const blue=members.filter(m=>m.team===0).length;
      if(isHost&&host.isPublic&&!host.playing)net.advertise({code:net.state.roomCode,host:myId,name:host.name,arena:host.arena,rule:host.rule,mode:matchMode,count:members.length,nextTeam:blue>members.length-blue?1:0});
      by('roomModeLabel').textContent=(matchMode==='3v3'?'3 대 3':'1 대 1')+' · '+battleLabel(host);
      by('lobbyNotice').textContent=(host.isPublic?'공개 방':'비공개 방')+' · '+members.length+'/'+limit+'명';
      const slots=[0,1].map(team=>teamSlots(members,team));
      slots.forEach((s,team)=>drawSeats(team,s,host,myId,isHost));
      const me=members.find(m=>m.id===myId);
      roomHero.disabled=me.seat==null;
      if(roster.includes(me.character)&&roomHero.dataset.character!==me.character){
        roomHero.dataset.character=me.character;
        roomHero.querySelector('img').src=artUrl(me.character);
        roomHero.querySelector('strong').textContent=heroNames[me.character];
      }
      if(me.character!==selectedCharacter&&roster.includes(me.character))setHero(me.character);
      by('switchTeam').disabled=me.seat==null||slots[1-me.team].humans>=limit/2;
      const ready=prepared(members.find(m=>m.id===myId),host);
      by('readyMatch').textContent=ready?'레디 취소':'레디';
      by('readyMatch').setAttribute('aria-pressed',String(ready));
      by('readyCount').textContent='레디 '+members.filter(m=>prepared(m,host)).length+' / '+members.length;
      by('startMatch').disabled=!canStart(net.state);
      by('startMatch').textContent=isHost?'대전 시작':'방장만 시작 가능';
      if(Math.max(blue,members.length-blue)>limit/2)by('lobbyNotice').textContent='한 팀의 인원이 너무 많아요. 팀을 변경해 주세요.';
      else if(slots.some(s=>!s.humans&&!s.bots))by('lobbyNotice').textContent+=' · 양 팀에 한 명 이상 필요해요.';
      else if(host.aiMask)by('lobbyNotice').textContent+=' · AI 포함 '+slots.map(s=>s.humans+s.bots).join(' 대 ');
      if(previousHost)by('lobbyNotice').textContent+=isHost?' · 방장을 이어받았어요.':' · 방장이 변경됐어요.';
  }
  if(net){
    net.on('disconnect',interrupted);
    net.on('presence',renderRoom);
    net.on('move',p=>{
      if(!onlineMode||ended)return;
      const u=units.find(x=>x.id===p.id);if(!u||!u.hp||(u.isPlayer&&!spectating))return;
      sampleRemote(u,p.x,p.y,p.vx,p.vy);u.dx=p.dx;u.dy=p.dy;
    });
    net.on('action',p=>{
      if(!onlineMode||ended)return;
      const u=units.find(x=>x.id===p.id);if(!u||!u.hp||(u.isPlayer&&!spectating))return;
      if(p.x!=null){u.x=u.tx=p.x;u.y=u.ty=p.y;u.sampleAt=elapsed;}
      if(p.dx!=null){u.dx=p.dx;u.dy=p.dy;}
      u.delayBell=p.delayBell;
      if(p.swapX!=null&&u.golem){u.golem.x=p.swapX;u.golem.y=p.swapY;}
      if(p.code==='Numpad7'){
        if(u.character==='galileo')u.starLock=enemiesOf(u).find(v=>v.id===p.star);
        if(!u.stun)fire(u);
      }else performAction(u,p.code,true);
      if(p.x!=null&&Math.hypot(u.x-p.x,u.y-p.y)>45)u.vx=u.vy=0;
    });
    net.on('hit',p=>{
      if(!onlineMode||ended||net.state.isHost)return;
      const target=combatants().find(x=>x.id===p.targetId);if(!target)return;
      target.ward=p.ward||0;target.lift=p.lift||0;target.stun=p.stun||0;target.hp=p.hp;target.marks=p.marks;target.markTime=p.markTime;
      impact(target,p.damage,p.big);
    });
    by('watchExit').onclick=()=>{by('home').click();showLobby();};
    net.on('game',p=>{
      if(spectating&&p.id===expectedHost&&p.id===net.state.hostId&&net.state.members[0]?.isPublic&&p.view?.length){
        if(!onlineMode){
          book.close();title.classList.add('closed');document.querySelector('main').inert=false;
          clearTimeout(watchTimer);reset(p.view,p);by('watchExit').hidden=false;by('hud').hidden=true;
        }
        for(const v of p.view){
          const u=units.find(m=>m.id===v.id);if(!u)continue;
          if(!u.seen){u.x=v.x;u.y=v.y;u.seen=true;}
          Object.assign(u,{tx:v.x,ty:v.y,dx:v.dx,dy:v.dy,hp:v.hp,marks:v.marks,energy:v.energy,buff:v.buff,guardUntil:elapsed+v.guard});
        }
      }
      if(ended&&onlineMode)return;
      if(onlineMode&&control&&p.id===net.state.hostId&&!net.state.isHost&&p.control&&['golems','end'].includes(p.type)){
        // Host and peers use the same start roster ordering, including spectators.
        if(p.lives?.length===units.length)units.forEach((u,i)=>{
          const [life,wait]=p.lives[i];
          if(life>u.life){
            revive(u,life);
            const view=p.view?.[i];
            if(spectating&&view)Object.assign(u,{x:view.x,tx:view.x,y:view.y,ty:view.y,hp:view.hp,energy:view.energy});
          }
          if(wait!=null&&life===u.life){
            if(u===player&&u.hp)releaseAttack();
            u.hp=0;u.respawn=wait;u.pendingCurie=false;
          }
        });
        if(Number.isInteger(p.control.index)&&points[p.control.index]&&Array.isArray(p.control.scores)&&
           p.control.scores.length===2&&p.control.scores.every(Number.isFinite))control=p.control;
      }
      if(p.type==='golems'&&onlineMode&&!net.state.isHost&&p.id===net.state.hostId){
        for(const [id,x,y,dx,dy,shots,cast] of p.bots||[]){
          const u=units.find(v=>v.isBot&&v.id===id);
          if(!u||u.hp<=0)continue;
          if(cast){
            Object.assign(u,{x:cast.x,y:cast.y,dx:cast.dx,dy:cast.dy});
            if(cast.code==='Numpad6')u.energy=100;
            if(cast.code==='Numpad8')u.buffCd=0;
            if(cast.code==='Numpad9')u.fieldCd=0;
            performAction(u,cast.code,true);
            u.tx=x;u.ty=y;
          }
          sampleRemote(u,x,y,(x-u.tx)*8,(y-u.ty)*8);u.dx=dx;u.dy=dy;
          if(shots>(u.shots||0)){u.shots=shots;fire(u);}
        }
        for(const state of p.states){
          const u=units.find(v=>v.id===state.id&&v.character==='turing');
          if(!u)continue;
          u.energy=state.energy;u.buffCd=state.cd;
          if(!state.bot){u.golem=null;continue;}
          const g=u.golem||summon(u);
          const [x,y,hp,awake,dx,dy]=state.bot;
          Object.assign(g,{x,y,hp,awake,dx,dy});
        }
        return;
      }
      if(p.id!==net.state.hostId)return;
      if(p.type==='particleHeal'&&onlineMode&&!net.state.isHost){
        const owner=units.find(u=>u.id===p.caster&&u.character==='pasteur');
        const ally=combatants().find(v=>v.id===p.recipient);
        if(owner&&ally&&ally.team===owner.team){
          ally.hp=p.hp;
          showParticleHeal(owner,ally,p,p.amount);
        }
        return;
      }
      if(p.type==='fusion'&&onlineMode&&!net.state.isHost&&Object.hasOwn(links,p.group)){
        showLink(p);return;
      }
      if(p.type==='fusionShield'&&onlineMode&&!net.state.isHost){
        for(const [id,ward] of p.shields){
          const ally=units.find(u=>u.id===id);
          if(ally){ally.ward=ward;ally.wardTime=3;}
        }
        return;
      }
      if(p.type==='end'&&spectating&&!onlineMode)return clearRoom('대전이 종료됐어요.');
      if(p.type==='start'&&!onlineMode&&book.open&&p.roster?.some(m=>m.id===net.state.myId)){
        matchMode=p.mode||'1v1';returnToRoom();book.close();title.classList.add('closed');document.querySelector('main').inert=false;reset(p.roster,p);
      }else if(p.type==='end'&&onlineMode){
        finish(player.team===p.winTeam);
      }
    });
  }
  // Keep the competitive view unobstructed before the first delayed impacts.
  function cutDuration(){return onlineMode?.38:1.15;}
  function cutIn(){
    const t=1-intro/cutDuration(), travel=motionOn.checked?Math.pow(Math.max(0,1-4*t),3):0;
    ctx.save();
    const [accent,edge]=finales.palettes[selectedCharacter];
    const rush=motionOn.checked?Math.pow(t,9):0;
    ctx.fillStyle='rgba(10,2,33,.73)';ctx.fillRect(0,0,W,H);
    ctx.save();
    ctx.translate(480,300);ctx.rotate(-.118);
    for(let j=0;j<38;j++){
      const y=(j%2?1:-1)*(185+j*3.8),x=((j*179+(motionOn.checked?t*1350:0))%1500)-885;
      ctx.fillStyle=j%4?accent:edge;ctx.globalAlpha=.24+.15*(j%4);
      ctx.fillRect(x,y,80+j%6*58,1+j%3);
    }
    ctx.restore();
    ctx.translate(rush*W*.7,0);
    ctx.translate(-travel*W,0);
    ctx.save();ctx.beginPath();ctx.moveTo(0,157);ctx.lineTo(W,41);ctx.lineTo(W,419);ctx.lineTo(0,533);ctx.closePath();ctx.clip();
    ctx.fillStyle=selectedCharacter==='curie'?'#20451d':'#007883';ctx.fillRect(0,0,W,H);
    const isTuring=selectedCharacter==='turing';
    const def=academy[selectedCharacter];
    const cutArt=loadCutin(selectedCharacter);
    if(preparedArt.get(selectedCharacter)||cutArt.naturalWidth){
      const z=motionOn.checked?1+t*.12:1;
      ctx.drawImage(preparedArt.get(selectedCharacter)||cutArt,740*(1-z),def||isTuring?15+260*(1-z):66,960*z,540*z);
    }
    const g=ctx.createLinearGradient(0,0,630,0);g.addColorStop(0,'#001327');g.addColorStop(1,'#00132700');
    ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    ctx.restore();ctx.strokeStyle=accent;ctx.lineWidth=4;
    ctx.shadowBlur=onlineMode||mobileRender?0:15;ctx.shadowColor=accent;ctx.stroke();ctx.shadowBlur=0;
    ctx.rotate(-.118);ctx.translate(30,270);
    ctx.fillStyle=accent;ctx.fillRect(0,122,440*(motionOn.checked?Math.min(1,t*3):1),3);
    for(let i=0;i<6;i++)ctx.fillRect(450+i*9,122,5,3);
    ctx.textAlign='left';ctx.fillStyle=def?def[3]:isTuring?'#ff98d9':'#88ffef';ctx.font='bold 21px monospace';ctx.fillText(def?def[1]:isTuring?'UNIVERSAL MACHINE  /  ALAN TURING':selectedCharacter==='curie'?'RADIOACTIVITY   /   MARIE CURIE':'E = mc²   /   EINSTEIN',0,0);
    ctx.fillStyle='#fff';ctx.shadowColor='#052336';ctx.shadowOffsetY=7;
    ctx.font=def||isTuring?'italic 900 60px Malgun Gothic':'italic 1000 88px Malgun Gothic';ctx.fillText(skillNames[selectedCharacter][3],0,105,520);
    ctx.font='bold 22px Malgun Gothic';ctx.fillText(heroQuote(selectedCharacter),8,162,560);
    ctx.restore();
    if(rush>.12){
      ctx.save();ctx.globalAlpha=rush*.42;ctx.fillStyle=accent;ctx.fillRect(0,0,W,H);ctx.restore();
    }
  }
  function loop(t){if(last===undefined)last=t;const dt=Math.min((t-last)/1000,.05);last=t;if((!paused||onlineMode)&&!ended&&title.classList.contains("closed")){
      if(intro>0){intro=Math.max(0,intro-dt);if(!intro){
        if(pendingCurie)releaseCurie();
        if(pendingFinale){ignite(pendingFinale);pendingFinale=null;}
      }if(onlineMode)update(dt);}else if(freeze>0)freeze-=dt;else update(dt);
      for(const h of hits)h.t+=dt;for(const e of explosions)e.t+=dt;explosions=explosions.filter(e=>e.t<(e.ultimate?1.8:.75));
      hits=hits.filter(h=>h.t<.52);
    }
    if(!ended&&title.classList.contains('closed')){draw();feedback();if(intro){cutIn();if(linkBursts.length)overlayLinks();}}applyTouchPrefs(false);requestAnimationFrame(loop);}reset();requestAnimationFrame(loop);
})();

