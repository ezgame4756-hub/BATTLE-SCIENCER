import {clone} from './utils/SkeletonUtils.js';
import * as THREE from './vendor/three.module.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';

// The game simulation remains in game.js; this module visualizes its state.
try {
  const renderer = new THREE.WebGLRenderer({antialias:true, alpha:true, preserveDrawingBuffer:true});
  renderer.setSize(960,600,false); renderer.setPixelRatio(1);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const scene=new THREE.Scene(); scene.background=new THREE.Color('#8bc6dc');
  scene.fog=new THREE.Fog('#9cd0df',28,70);
  const camera=new THREE.OrthographicCamera(-11.8,11.8,7.375,-7.375,.1,100);
  camera.position.set(0,16,13);camera.lookAt(0,0,0);
  scene.add(new THREE.HemisphereLight('#d4f7ff','#536b69',2.1));
  const sun=new THREE.DirectionalLight('#fff1da',2.7);sun.position.set(-8,18,9);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-15,right:15,top:15,bottom:-15,near:.1,far:50});scene.add(sun);
  const mat=(color,roughness=.86,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
  const floor=mat('#726d67'),edge=mat('#3c5158'),wood=mat('#826d5d'),lightStone=mat('#a4a7a1'),darkStone=mat('#465760'),gold=mat('#d3a84d',.5,.25),aqua=mat('#52e2e8',.38,.18);
  function box(w,h,d,material,x,y,z,shadow=true){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.castShadow=shadow;m.receiveShadow=true;scene.add(m);return m;}
  // Floating arena: one unit corresponds to 50 simulation pixels.
  box(19.7,.85,12.45,edge,0,-.62,0);box(19.2,.28,12,floor,0,-.08,0);
  box(19.6,.18,.18,lightStone,0,.12,-6.05);box(19.6,.18,.18,lightStone,0,.12,6.05);
  box(.18,.18,12.1,lightStone,-9.7,.12,0);box(.18,.18,12.1,lightStone,9.7,.12,0);
  // Floor plates with low contrast keep players and attacks easy to see.
  for(let x=-8;x<=8;x+=2)for(let z=-5;z<=5;z+=2){const tile=box(1.97,.025,1.97,((x+z)/2)%2?floor:wood,x,.072,z,false);tile.material=tile.material.clone();tile.material.color.multiplyScalar(.92+((x*x+z*z)%5)*.018);}
  // A concentric science emblem at the center of the arena.
  for(const radius of [1.2,2.0,2.65]){const ring=new THREE.Mesh(new THREE.RingGeometry(radius,radius+.035,64),gold);ring.rotation.x=-Math.PI/2;ring.position.y=.095;scene.add(ring);}
  for(let i=0;i<8;i++){const line=box(.035,.012,3.8,gold,0,.099,0,false);line.rotation.y=i*Math.PI/8;}
  // Rails, corner pillars and distant floating fragments establish depth.
  for(const x of [-9.1,9.1])for(const z of [-5.5,5.5]){box(.55,.8,.55,darkStone,x,.45,z);box(.7,.12,.7,lightStone,x,.9,z);}
  for(let x=-8;x<=8;x+=4){box(.2,.7,.2,darkStone,x,.43,-5.8);box(.2,.7,.2,darkStone,x,.43,5.8);}
  box(17,.12,.16,darkStone,0,.79,-5.8);box(17,.12,.16,darkStone,0,.79,5.8);
  const rocks=[];for(let i=0;i<9;i++){const m=new THREE.Mesh(new THREE.DodecahedronGeometry(.55+(i%3)*.3,0),mat(i%2?'#8aa9b3':'#688d9b'));m.position.set((i-4)*3.8,-3-(i%3)*.7,-13-(i%2)*4);m.rotation.set(i,.4*i,.2*i);scene.add(m);rocks.push(m);}
  const wallMeshes=[];
  const wallData=[{x:350,y:130,w:42,h:155},{x:568,y:315,w:42,h:155},{x:455,y:255,w:50,h:90}];
  for(const w of wallData){const x=(w.x+w.w/2-480)*.02,z=(w.y+w.h/2-300)*.02;wallMeshes.push(box(w.w*.02,1.0,w.h*.02,darkStone,x,.58,z));box(w.w*.02+.10,.12,w.h*.02+.1,lightStone,x,1.14,z);}
  const playerGroup=new THREE.Group();scene.add(playerGroup);
  const selection=new THREE.Mesh(new THREE.RingGeometry(.40,.46,48),new THREE.MeshBasicMaterial({color:'#68f5ff',side:THREE.DoubleSide}));selection.rotation.x=-Math.PI/2;selection.position.y=.105;playerGroup.add(selection);
  const fallback=new THREE.Mesh(new THREE.CapsuleGeometry(.23,.75,4,8),aqua);fallback.position.y=.65;playerGroup.add(fallback);
  const bones={};let model=null,einstein=null,mixer=null,clips={},einsteinAnimations=[],current=null,previousElapsed=0;
  const previewModels={};
  function addPreview(name,gltf){
    const actor=clone(gltf.scene);actor.visible=true;actor.scale.setScalar(1);
    const idle=new THREE.AnimationMixer(actor);const clip=gltf.animations.find(a=>a.name==='Idle');if(clip)idle.clipAction(clip).play();
    previewModels[name]={actor,idle};
  }
  new GLTFLoader().load('./assets/models/einstein-slim.glb',gltf=>{model=gltf.scene;einstein=model;einsteinAnimations=gltf.animations;addPreview('einstein',gltf);
    const portrait=document.getElementById('portrait');
    const preview=new THREE.Scene(),eye=new THREE.OrthographicCamera(-1.35,1.35,1.54,-1.54,.1,30);
    eye.position.set(0,1.75,6);eye.lookAt(0,1.27,0);
    const light=new THREE.DirectionalLight(0xffecd4,2.5);light.position.set(3,5,4);
    preview.add(light,new THREE.HemisphereLight(0xe4ffff,0x9daadd,2));
    const output=portrait.getContext('2d');
    function pose(t){
      requestAnimationFrame(pose);
      if(!document.getElementById('book').open||document.getElementById('manual').hidden||document.getElementById('hero').hidden)return;
      const name=window.battle3D?.previewEinstein===false?'curie':'einstein';
      const entry=previewModels[name];if(!entry)return;
      const {actor,idle}=entry;
      for(const item of Object.values(previewModels))if(item.actor.parent===preview&&item.actor!==actor)preview.remove(item.actor);
      if(actor.parent!==preview)preview.add(actor);
      actor.rotation.y=.27*Math.sin(t*.00095);idle.setTime(t*.001);
      renderer.setClearColor(0,0);renderer.render(preview,eye);
      output.clearRect(0,0,420,480);output.drawImage(renderer.domElement,0,0,420,480);
      portrait.hidden=false;portrait.previousElementSibling.hidden=true;
    }
    requestAnimationFrame(pose);
    model.scale.setScalar(.82);model.traverse(o=>{if(o.isBone)bones[o.name.replace(".","")]=o;if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});playerGroup.add(model);fallback.visible=false;mixer=new THREE.AnimationMixer(model);for(const clip of gltf.animations)clips[clip.name]=mixer.clipAction(clip);if(window.battle3D?.character==='curie'&&curie)window.battle3D.selectCharacter('curie');},undefined,error=>console.warn('3D model load failed:',error));
  let curie=null,curieAnimations=[];
  new GLTFLoader().load('./assets/models/marie-curie-prototype.glb',g=>{addPreview('curie',g);curie=g.scene;curieAnimations=g.animations;curie.scale.setScalar(.82);curie.visible=false;curie.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});playerGroup.add(curie);if(window.battle3D?.character==='curie')window.battle3D.selectCharacter('curie');});
  const enemyGroup=new THREE.Group();scene.add(enemyGroup);
  function enemyPart(geom,material,x,y,z){const mesh=new THREE.Mesh(geom,material);mesh.position.set(x,y,z);mesh.castShadow=true;enemyGroup.add(mesh);return mesh;}
  const red=mat('#b04b54'),cream=mat('#f0b492'),enemyDark=mat('#3b343d');
  enemyPart(new THREE.CapsuleGeometry(.29,.50,4,10),red,0,.85,0);enemyPart(new THREE.SphereGeometry(.25,14,10),cream,0,1.45,0);
  for(const side of [-1,1]){enemyPart(new THREE.CapsuleGeometry(.09,.45,4,8),red,side*.38,.85,0).rotation.z=side*.25;enemyPart(new THREE.CapsuleGeometry(.11,.35,4,8),enemyDark,side*.14,.28,0);}
  const enemyRing=new THREE.Mesh(new THREE.RingGeometry(.40,.46,48),new THREE.MeshBasicMaterial({color:'#ff776c',side:THREE.DoubleSide}));enemyRing.rotation.x=-Math.PI/2;enemyRing.position.y=.11;enemyGroup.add(enemyRing);
  const targetRing=new THREE.Mesh(new THREE.RingGeometry(.54,.58,48),new THREE.MeshBasicMaterial({color:'#ffe786',side:THREE.DoubleSide}));targetRing.rotation.x=-Math.PI/2;targetRing.position.y=.13;enemyGroup.add(targetRing);targetRing.visible=false;
  const curieShot=new THREE.MeshBasicMaterial({color:'#8cff72'});
  const shotGeo=new THREE.SphereGeometry(.10,10,8),shotBlue=new THREE.MeshBasicMaterial({color:'#9bf7ff'}),shotRed=new THREE.MeshBasicMaterial({color:'#ff9680'});
  const shots=new THREE.Group();scene.add(shots);
  const zones=new THREE.Group();scene.add(zones);
  const directionLine=new THREE.Mesh(new THREE.ConeGeometry(.14,.48,3),new THREE.MeshBasicMaterial({color:'#bdffff'}));directionLine.rotation.x=Math.PI/2;directionLine.position.set(0,.14,.7);playerGroup.add(directionLine);
  // A radial lens bends a Cartesian grid toward the gravity well.
  const well=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{age:{value:0},remaining:{value:0}},
    vertexShader:`varying vec2 v;
      void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform float age,remaining;
      void main(){
        float r=length(v);
        if(r>1.) discard;
        vec2 q=v*(1.+.58/(.16+r*r));
        vec2 grid=q*4.;
        vec2 edge=abs(fract(grid-.5)-.5)/max(fwidth(grid),vec2(.001));
        float lines=1.-smoothstep(.15,1.1,min(edge.x,edge.y));
        float rim=smoothstep(.92,.99,r);
        float wave=exp(-65.*abs(r-fract(1.-age*.85)));
        float start=exp(-28.*abs(r-age*4.));
        float core=exp(-33.*r*r);
        vec3 col=mix(vec3(.12,.045,.34),vec3(.38,.14,.81),r);
        col+=vec3(.34,.42,.67)*(lines*.68+rim+wave+start);
        col=mix(col,vec3(.028,.01,.1),core);
        gl_FragColor=vec4(col,min(.96,.52+lines*.18+rim+wave+start+core)*smoothstep(0.,.2,remaining));
      }`
  }));
  well.rotation.x=-Math.PI/2;
  scene.add(well);
  const gasMat=new THREE.MeshBasicMaterial({color:'#72eb63',transparent:true,opacity:.32,depthWrite:false,side:THREE.DoubleSide});
  const gasEdgeMat=new THREE.MeshBasicMaterial({color:'#c6ff97',transparent:true,opacity:.75,depthWrite:false,side:THREE.DoubleSide});
  const gasGroup=new THREE.Group();scene.add(gasGroup);const gasPool=[];
  function buildGasGeometry(gas){
    const localPts=gas.polygon.map(v=>[(v.x-gas.x)*.02,0,(v.y-gas.y)*.02]);
    const fillPos=[],edgePos=[];
    for(let i=0;i<localPts.length-1;i++){
      const a=localPts[i],b=localPts[i+1];
      fillPos.push(0,0,0,a[0],0,a[2],b[0],0,b[2]);
    }
    const loop=gas.circle?localPts:[[0,0,0],...localPts,[0,0,0]];
    const halfW=.045;
    for(let i=0;i<loop.length-1;i++){
      const [x1,,z1]=loop[i],[x2,,z2]=loop[i+1];
      const dx=x2-x1,dz=z2-z1,len=Math.hypot(dx,dz);
      if(len<1e-5)continue;
      const nx=(-dz/len)*halfW,nz=(dx/len)*halfW;
      edgePos.push(x1-nx,.002,z1-nz,x1+nx,.002,z1+nz,x2+nx,.002,z2+nz,x1-nx,.002,z1-nz,x2+nx,.002,z2+nz,x2-nx,.002,z2-nz);
    }
    const fillGeo=new THREE.BufferGeometry();fillGeo.setAttribute('position',new THREE.Float32BufferAttribute(fillPos,3));
    const edgeGeo=new THREE.BufferGeometry();edgeGeo.setAttribute('position',new THREE.Float32BufferAttribute(edgePos,3));
    return {fillGeo,edgeGeo};
  }
  const punchGeo=new THREE.BoxGeometry(.65,.20,1),punchMaterial=new THREE.MeshBasicMaterial({color:'#a650ff',transparent:true,opacity:.75});
  function clear(group){while(group.children.length)group.remove(group.children[0]);}
  function setPosition(object,u){object.position.set((u.x-480)*.02,0,(u.y-300)*.02);}
  function switchClip(name){if(!mixer||!clips[name]||current===name)return;const next=clips[name];if(current)clips[current].fadeOut(.12);next.reset().fadeIn(.12).play();current=name;}
  const remoteActors=new Map(),remoteGroup=new THREE.Group();scene.add(remoteGroup);
  function getRemoteActor(u){
    const char=u.character==='curie'?'curie':'einstein';
    let entry=remoteActors.get(u.id);
    if(entry&&entry.char===char)return entry;
    if(entry){remoteGroup.remove(entry.group);remoteActors.delete(u.id);}
    const src=char==='curie'?curie:einstein;
    const srcAnims=char==='curie'?curieAnimations:einsteinAnimations;
    if(!src)return null;
    const group=new THREE.Group(),actor=clone(src);
    actor.visible=true;actor.scale.setScalar(.82);
    actor.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
    const ring=new THREE.Mesh(new THREE.RingGeometry(.40,.46,48),new THREE.MeshBasicMaterial({color:u.team===0?'#68f5ff':'#ff776c',side:THREE.DoubleSide}));
    ring.rotation.x=-Math.PI/2;ring.position.y=.105;
    const rMixer=new THREE.AnimationMixer(actor),rClips={};
    for(const c of srcAnims)rClips[c.name]=rMixer.clipAction(c);
    group.add(ring,actor);remoteGroup.add(group);
    entry={char,group,actor,mixer:rMixer,clips:rClips,current:null};
    remoteActors.set(u.id,entry);
    return entry;
  }
  window.battle3D={canvas:renderer.domElement,ready:true,character:'einstein',previewEinstein:true,selectCharacter(name){
    this.character=name;const next=name==='curie'?curie:einstein;
    if(!next)return;
    if(model)model.visible=false;next.visible=true;model=next;current=null;clips={};for(const key of Object.keys(bones))delete bones[key];model.traverse(o=>{if(o.isBone)bones[o.name.replace('.','')]=o});mixer=new THREE.AnimationMixer(model);
    const animations=name==='curie'?curieAnimations:einsteinAnimations;for(const clip of animations)clips[clip.name]=mixer.clipAction(clip);
  },setTarget(target){targetRing.visible=Boolean(target);},project(u){const v=new THREE.Vector3((u.x-480)*.02,u.height??1.9,(u.y-300)*.02).project(camera);return {x:(v.x+1)*480,y:(1-v.y)*300};},render(state){
    const {player,enemy,units,bullets,fields,gases,punch,punches,elapsed,onlineMode}=state;
    const dt=THREE.MathUtils.clamp(elapsed-previousElapsed,0,.05);
    setPosition(playerGroup,player);playerGroup.visible=player.hp>0;
    enemyGroup.visible=!onlineMode&&enemy.hp>0;
    if(!onlineMode)setPosition(enemyGroup,enemy);
    const activeIds=new Set();
    if(onlineMode&&Array.isArray(units)){
      for(const u of units){
        if(u.isPlayer||u.hp<=0)continue;
        activeIds.add(u.id);
        const ra=getRemoteActor(u);
        if(!ra)continue;
        ra.group.visible=true;setPosition(ra.group,u);
        const raAngle=Math.atan2(u.dx,u.dy);
        const dAng=Math.atan2(Math.sin(raAngle-ra.actor.rotation.y),Math.cos(raAngle-ra.actor.rotation.y));
        ra.actor.rotation.y+=dAng*(elapsed===previousElapsed?0:1-Math.exp(-18*Math.abs(elapsed-previousElapsed)));
        const rMoving=Math.hypot(u.vx,u.vy)>22;
        const nextClip=u.animation==='punch'?'Punch':u.animation==='photon'?'Photon':rMoving?'Run':'Idle';
        if(ra.current!==nextClip&&ra.clips[nextClip]){if(ra.current&&ra.clips[ra.current])ra.clips[ra.current].fadeOut(.12);ra.clips[nextClip].reset().fadeIn(.12).play();ra.current=nextClip;}
        ra.mixer.update(dt);
      }
    }
    for(const [id,ra] of remoteActors.entries())if(!activeIds.has(id))ra.group.visible=false;
    // A model's authored front faces +Z after Blender's glTF axis conversion.
    const angle=Math.atan2(punch?.dx??player.dx,punch?.dy??player.dy);directionLine.position.set(player.dx*.7,.14,player.dy*.7);directionLine.rotation.z=-Math.atan2(player.dx,player.dy);
    if(model){const delta=Math.atan2(Math.sin(angle-model.rotation.y),Math.cos(angle-model.rotation.y));model.rotation.y+=delta*(elapsed===previousElapsed?0:1-Math.exp(-18*Math.abs(elapsed-previousElapsed)));}
    enemyGroup.rotation.y=Math.atan2(enemy.dx,enemy.dy);
    const moving=Math.hypot(player.vx,player.vy)>22;
    switchClip(player.animation==='punch'?'Punch':player.animation==='photon'?'Photon':moving?'Run':'Idle');
    if(mixer){for(const b of Object.values(bones))if(b.lastPose)b.quaternion.copy(b.lastPose);
      mixer.update(dt);
      if(punch&&current==='Punch'){
        clips.Punch.time=clips.Punch.getClip().duration*(punch.windup>0?.43*(1-punch.windup/1):.43+.57*(1-punch.life/.55));
        mixer.update(0);
      }
      // Restore the sampled pose every frame before layering short reactions.
      for(const b of Object.values(bones)){

        b.lastPose=b.quaternion.clone();
      }
      const pulse=(start,duration)=>Math.sin(Math.PI*THREE.MathUtils.clamp((elapsed-(start??-10))/duration,0,1));
      const cast=punch?0:pulse(player.castAt,.48);
      const hit=pulse(player.hitAt,.24);
      if(bones.body){
        bones.body.rotateX(-hit*.39+(player.cast==='field'?.36:-.14)*cast);
        bones.head.rotateX(-hit*.22);
        for(const [name,side] of [['armL',-1],['armR',1]]){
          const arm=bones[name];
          arm.rotateX(-cast*(player.cast==='boost'?1.6:.62));
          arm.rotateZ(side*cast*(player.cast==='boost'?.6:-.48));
        }
      }

      const recoil=pulse(enemy.hitAt,.26);
      for(const part of enemyGroup.children)if(part.castShadow){
        part.rest??=part.position.clone();
        part.position.z=part.rest.z-recoil*part.rest.y*.27;
        part.rotation.x=-recoil*.35;
      }
    }previousElapsed=elapsed;
    clear(shots);for(const b of bullets){const shot=new THREE.Mesh(shotGeo,b.hostile?shotRed:b.curie?curieShot:shotBlue);shot.position.set((b.x-480)*.02,.55,(b.y-300)*.02);shots.add(shot);}
    for(let i=0;i<gases.length;i++){
      let part=gasPool[i];if(!part){part=new THREE.Group();part.add(new THREE.Mesh(new THREE.BufferGeometry(),gasMat),new THREE.Mesh(new THREE.BufferGeometry(),gasEdgeMat));gasPool.push(part);gasGroup.add(part);}
      const g=gases[i];part.visible=true;
      if(part.userData.gas!==g&&g.polygon){
        part.userData.gas=g;
        const {fillGeo,edgeGeo}=buildGasGeometry(g);
        part.children[0].geometry.dispose();part.children[0].geometry=fillGeo;
        part.children[1].geometry.dispose();part.children[1].geometry=edgeGeo;
      }
      part.position.set((g.x-480)*.02,.16,(g.y-300)*.02);
      part.rotation.y=0;part.scale.setScalar(1);
    }
    for(let i=gases.length;i<gasPool.length;i++)gasPool[i].visible=false;
    clear(zones);
    const field=fields[0];
    well.visible=!!field;
    if(field){
      setPosition(well,field);well.position.y=.124;
      well.scale.setScalar(field.r*.02);
      well.material.uniforms.age.value=elapsed-field.start;
      well.material.uniforms.remaining.value=field.life;
    }
    const allPunches=Array.isArray(punches)&&punches.length?punches:(punch?[punch]:[]);
    for(const p of allPunches){const length=p.windup>0?13.6:13.6*Math.max(.001,Math.min(1,(.55-p.life)/.36));const beam=new THREE.Mesh(punchGeo,punchMaterial);beam.position.set((p.x-480)*.02+p.dx*length/2,.35,(p.y-300)*.02+p.dy*length/2);beam.scale.set(2.4/.65,1,length);beam.rotation.y=Math.atan2(p.dx,p.dy);punchMaterial.opacity=p.windup>0?.12:.3;zones.add(beam);}
    const charge=punch&&state.motion?(state.intro?Math.min(1,(1.15-state.intro)*3):punch.windup>0?0:Math.pow(punch.life/.55,3)):0;
    const focus=playerGroup.position.clone().multiplyScalar(charge*.76);
    camera.position.set(focus.x+charge*2,16-charge*6,focus.z+13);
    camera.lookAt(focus.x,charge*.85,focus.z);
    camera.zoom=1+charge*.94;
    camera.updateProjectionMatrix();
    renderer.render(scene,camera);
  }};
} catch(error) {console.warn('3D view unavailable; using 2D fallback.',error);}
