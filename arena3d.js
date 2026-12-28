import {clone} from './utils/SkeletonUtils.js';
import * as THREE from './vendor/three.module.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';

// The game simulation remains in game.js; this module visualizes its state.
try {
  const mobile=/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)||matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({antialias:!mobile, alpha:false, preserveDrawingBuffer:!mobile});
  renderer.setSize(960,600,false); renderer.setPixelRatio(mobile?.8:1);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFShadowMap;
  const scene=new THREE.Scene(); scene.background=new THREE.Color('#8bc6dc');
  scene.fog=new THREE.Fog('#9cd0df',28,70);
  const camera=new THREE.OrthographicCamera(-11.8,11.8,7.375,-7.375,.1,100);
  camera.position.set(0,16,13);camera.lookAt(0,0,0);
  scene.add(new THREE.HemisphereLight('#d4f7ff','#536b69',2.1));
  const sun=new THREE.DirectionalLight('#fff1da',2.7);sun.position.set(-8,18,9);sun.castShadow=true;sun.shadow.mapSize.setScalar(mobile?512:1024);Object.assign(sun.shadow.camera,{left:-15,right:15,top:15,bottom:-15,near:.1,far:50});scene.add(sun);
  const mat=(color,roughness=.86,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
  const floor=mat('#726d67'),edge=mat('#3c5158'),wood=mat('#826d5d'),lightStone=mat('#a4a7a1'),darkStone=mat('#465760'),gold=mat('#d3a84d',.5,.25),aqua=mat('#52e2e8',.38,.18);
  // Batch static arena pieces by material and shadow policy.
  const batches=new Map();
  function box(w,h,d,material,x,y,z,shadow=true,yaw=0,tint=1){
    const key=material.id+':'+shadow;
    if(!batches.has(key))batches.set(key,{material,shadow,items:[]});
    const matrix=new THREE.Matrix4().makeRotationY(yaw);
    matrix.scale(new THREE.Vector3(w,h,d)).setPosition(x,y,z);
    batches.get(key).items.push({matrix,tint});
  }
  // Floating arena: one unit corresponds to 50 simulation pixels.
  box(19.7,.85,12.45,edge,0,-.62,0);box(19.2,.28,12,floor,0,-.08,0);
  box(19.6,.18,.18,lightStone,0,.12,-6.05);box(19.6,.18,.18,lightStone,0,.12,6.05);
  box(.18,.18,12.1,lightStone,-9.7,.12,0);box(.18,.18,12.1,lightStone,9.7,.12,0);
  // Floor plates with low contrast keep players and attacks easy to see.
  for(let x=-8;x<=8;x+=2)for(let z=-5;z<=5;z+=2)box(1.97,.025,1.97,((x+z)/2)%2?floor:wood,x,.072,z,false,0,.92+((x*x+z*z)%5)*.018);
  // A concentric science emblem at the center of the arena.
  for(const radius of [1.2,2.0,2.65]){const ring=new THREE.Mesh(new THREE.RingGeometry(radius,radius+.035,64),gold);ring.rotation.x=-Math.PI/2;ring.position.y=.095;scene.add(ring);}
  for(let i=0;i<8;i++)box(.035,.012,3.8,gold,0,.099,0,false,i*Math.PI/8);
  // Rails, corner pillars and distant floating fragments establish depth.
  for(const x of [-9.1,9.1])for(const z of [-5.5,5.5]){box(.55,.8,.55,darkStone,x,.45,z);box(.7,.12,.7,lightStone,x,.9,z);}
  for(let x=-8;x<=8;x+=4){box(.2,.7,.2,darkStone,x,.43,-5.8);box(.2,.7,.2,darkStone,x,.43,5.8);}
  box(17,.12,.16,darkStone,0,.79,-5.8);box(17,.12,.16,darkStone,0,.79,5.8);
  const rocks=[];for(let i=0;i<9;i++){const m=new THREE.Mesh(new THREE.DodecahedronGeometry(.55+(i%3)*.3,0),mat(i%2?'#8aa9b3':'#688d9b'));m.position.set((i-4)*3.8,-3-(i%3)*.7,-13-(i%2)*4);m.rotation.set(i,.4*i,.2*i);scene.add(m);rocks.push(m);}

  const playerGroup=new THREE.Group();scene.add(playerGroup);
  const selection=new THREE.Mesh(new THREE.RingGeometry(.40,.46,48),new THREE.MeshBasicMaterial({color:'#68f5ff',side:THREE.DoubleSide}));selection.rotation.x=-Math.PI/2;selection.position.y=.105;playerGroup.add(selection);
  const fallback=new THREE.Mesh(new THREE.CapsuleGeometry(.23,.75,4,8),aqua);fallback.position.y=.65;playerGroup.add(fallback);
  const projected=new THREE.Vector3();
  let shadowTick=-1,shadowPlayer=null;
  renderer.shadowMap.autoUpdate=false;
  const block=new THREE.BoxGeometry();
  for(const {material,shadow,items} of batches.values()){
    const mesh=new THREE.InstancedMesh(block,material,items.length);
    const shaded=items.some(item=>item.tint!==1);
    items.forEach(({matrix,tint},i)=>{
      mesh.setMatrixAt(i,matrix);
      if(shaded)mesh.setColorAt(i,new THREE.Color(tint,tint,tint));
    });
    mesh.castShadow=shadow;mesh.receiveShadow=true;
    scene.add(mesh);
  }
  batches.clear();
  // Reuse wall instances across rounds. Moving a wall also invalidates shadow bounds.
  const barriers=[darkStone,lightStone,gold].map(material=>{
    const mesh=new THREE.InstancedMesh(block,material,8);
    mesh.castShadow=mesh.receiveShadow=true;
    scene.add(mesh);return mesh;
  });
  // Bake the map illustration once when the arena changes, never during combat.
  const deck=document.createElement('canvas');
  deck.width=960;deck.height=600;
  const print=new THREE.CanvasTexture(deck);
  print.colorSpace=THREE.SRGBColorSpace;
  const decal=new THREE.Mesh(new THREE.PlaneGeometry(19.2,12),new THREE.MeshBasicMaterial({map:print,transparent:true,depthWrite:false}));
  decal.rotation.x=-Math.PI/2;decal.position.y=.109;scene.add(decal);
  function paintDeck(id,trim){
    decal.visible=id!=='lab';
    if(!decal.visible)return;
    const c=deck.getContext('2d');
    c.clearRect(0,0,960,600);c.save();c.translate(480,300);
    c.strokeStyle=c.fillStyle=trim;c.lineWidth=2;
    if(id==='orbit'){
      for(let i=0;i<170;i++){
        const x=i*397%956-478,y=i*i*67%592-296;
        c.globalAlpha=.25+i%4*.15;c.fillRect(x,y,2,2);
        if(i%7===0){c.fillRect(x-4,y,10,1);c.fillRect(x,y-4,1,10);}
      }
      for(const a of [-.38,.38]){
        c.globalAlpha=.43;c.beginPath();c.ellipse(0,0,396,146,a,0,Math.PI*2);c.stroke();
        c.beginPath();c.arc(396*Math.cos(a),396*Math.sin(a),9,0,Math.PI*2);c.fill();
      }
    }else if(id==='reactor'){
      c.shadowColor='#ff6622';c.shadowBlur=10;
      for(const k of [-1,1]){
        c.save();c.scale(k,1);
        for(const y of [-174,174]){
          c.globalAlpha=.8;c.lineWidth=3;c.beginPath();c.moveTo(480,y);c.lineTo(130,y);c.lineTo(70,y*.67);c.stroke();
          for(let x=160;x<465;x+=18){c.globalAlpha=.45;c.lineWidth=8;c.beginPath();c.moveTo(x,y+9);c.lineTo(x+8,y+24);c.stroke();}
        }
        for(let j=0;j<3;j++){c.lineWidth=4;c.beginPath();c.moveTo(355+j*27,-24);c.lineTo(335+j*27,0);c.lineTo(355+j*27,24);c.stroke();}
        c.restore();
      }
    }else{
      for(const x of [-1,1])for(const y of [-1,1]){
        c.save();c.scale(x,y);c.translate(470,282);c.rotate(.48);
        c.globalAlpha=.52;c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(-122,-64,-320,0);c.stroke();
        for(let i=0;i<9;i++){
          const a=-15-i*33,b=-30*Math.sin(i*.35);
          c.beginPath();c.ellipse(a,b,32-i*1.5,11,i%2?.76:-.76,0,Math.PI*2);
          c.globalAlpha=.18;c.fill();c.globalAlpha=.54;c.stroke();
        }
        c.restore();
      }
    }
    c.restore();print.needsUpdate=true;
  }
  let currentPalette,currentCount;
  function setArena({arenaId,palette,walls}){
    if(!palette||currentPalette===palette&&currentCount===walls.length)return;
    currentPalette=palette;currentCount=walls.length;
    const [sky,base,side,cap,trim]=palette;
    paintDeck(arenaId,trim);
    scene.background.set(sky);scene.fog.color.set(sky);
    floor.color.set(base);darkStone.color.set(side);lightStone.color.set(cap);gold.color.set(trim);
    edge.color.set(side);wood.color.set(base).lerp(gold.color,.05);
    const transform=new THREE.Matrix4();
    barriers.forEach((mesh,layer)=>{
      mesh.count=walls.length;
      walls.forEach(({x,y,w,h},i)=>{
        const lip=layer===1?.08:layer===2?.04:0;
        transform.makeScale(w*.02+lip,[1,.12,.055][layer],h*.02+lip);
        transform.setPosition((x+w/2-480)*.02,[.58,1.14,.98][layer],(y+h/2-300)*.02);
        mesh.setMatrixAt(i,transform);
      });
      mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
    });
    renderer.shadowMap.needsUpdate=true;
  }
  const bones={};let model=null,einstein=null,mixer=null,clips={},einsteinAnimations=[],current=null,previousElapsed=0;
  const previewModels={},extras=new Map();
  function addPreview(name,gltf){
    const actor=clone(gltf.scene);actor.visible=true;actor.scale.setScalar(1);
    const idle=new THREE.AnimationMixer(actor);const clip=gltf.animations.find(a=>a.name==='Idle');if(clip)idle.clipAction(clip).play();
    previewModels[name]={actor,idle};
  }
  const failed=new Set();
  const loader=new GLTFLoader();
  function loadModel(id){
    if(typeof OFFLINE_GLBS==='undefined')return loader.loadAsync('./assets/models/'+id+'.glb'+(['faraday','lovelace','alhazen','mendel','jang'].includes(id)?'?v=40':id==='archimedes'||id==='mendeleev'||id==='heisenberg'||id==='pasteur'||id==='oppenheimer'?'?v=25':''));
    const buffer=Uint8Array.from(atob(OFFLINE_GLBS[id]),c=>c.charCodeAt(0)).buffer;
    return loader.parseAsync(buffer,'');
  }
  function onFailure(id,error){
    failed.add(id);
    console.warn('3D model load failed:',id,error);
  }
  function startPreview(){
    const portrait=document.getElementById('portrait');
    const preview=new THREE.Scene(),eye=new THREE.OrthographicCamera(-1.35,1.35,1.54,-1.54,.1,30);
    eye.position.set(0,1.75,6);eye.lookAt(0,1.27,0);
    const light=new THREE.DirectionalLight(0xffecd4,2.5);light.position.set(3,5,4);
    preview.add(light,new THREE.HemisphereLight(0xe4ffff,0x9daadd,2));
    const status=document.getElementById('model-status');
    const detail=portrait.closest('.roster');
    let output,lastPreview=0;

    function pose(t){
      requestAnimationFrame(pose);
      if(!document.getElementById('book').open||document.getElementById('manual').hidden||detail.hidden||document.getElementById('hero').hidden)return;
      if(document.hidden||(mobile&&t-lastPreview<33))return;
      lastPreview=t;
      if(!output){
        output=new THREE.WebGLRenderer({canvas:portrait,alpha:true,antialias:true});
        output.setClearColor(0,0);
      }
      const name=document.getElementById('stage').dataset.character||'einstein';
      const entry=previewModels[name];
      if(!entry){
        status.textContent=failed.has(name)?'모델을 불러오지 못했어요. 새로고침해 주세요.':'3D 모델 불러오는 중…';
        return;
      }
      const {actor,idle}=entry;
      for(const item of Object.values(previewModels))if(item.actor.parent===preview&&item.actor!==actor)preview.remove(item.actor);
      if(actor.parent!==preview)preview.add(actor);
      actor.rotation.y=.27*Math.sin(t*.00095);idle.setTime(t*.001);
      if(extras.has(name))animateParts(actor,{character:name,preview:true},t*.001);
      if(name==='turing'){
        animateParts(actor.children[0],{},t*.001);
        animateParts(actor.children[1],{},t*.001,true);
      }
      output.render(preview,eye);
      portrait.hidden=false;
      status.hidden=true;
    }
    requestAnimationFrame(pose);
  }
  startPreview();
  let curie=null,curieAnimations=[];
  function registerModel(id,gltf){
    addPreview(id,gltf);
    const actor=gltf.scene;
    actor.scale.setScalar(.82);
    actor.visible=false;
    actor.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true;});
    playerGroup.add(actor);
    if(id==='einstein'){einstein=actor;einsteinAnimations=gltf.animations;}
    else if(id==='curie'){curie=actor;curieAnimations=gltf.animations;}
    else extras.set(id,actor);
    if(window.battle3D.character===id)window.battle3D.selectCharacter(id);
  }
  // Give the initial fighter priority over the rest of the roster.
  async function loadFighter(id,file=id){
    try{registerModel(id,await loadModel(file));return true;}
    catch(error){onFailure(id,error);return false;}
  }
  async function loadRoster(){
    const ready=await loadFighter('einstein','einstein-slim');
    window.finishBootModel?.(ready);
    const queue=['curie',...Object.keys(window.academy)];
    async function worker(){
      while(queue.length){
        const id=queue.shift();
        await loadFighter(id,id==='curie'?'marie-curie-prototype':id);
        await new Promise(resolve=>setTimeout(resolve,0));
      }
    }
    await Promise.all([worker(),worker()]);
  }
  loadRoster();
  const enemyGroup=new THREE.Group();scene.add(enemyGroup);
  function enemyPart(geom,material,x,y,z){const mesh=new THREE.Mesh(geom,material);mesh.position.set(x,y,z);mesh.castShadow=true;enemyGroup.add(mesh);return mesh;}
  const red=mat('#b04b54'),cream=mat('#f0b492'),enemyDark=mat('#3b343d');
  enemyPart(new THREE.CapsuleGeometry(.29,.50,4,10),red,0,.85,0);enemyPart(new THREE.SphereGeometry(.25,14,10),cream,0,1.45,0);
  for(const side of [-1,1]){enemyPart(new THREE.CapsuleGeometry(.09,.45,4,8),red,side*.38,.85,0).rotation.z=side*.25;enemyPart(new THREE.CapsuleGeometry(.11,.35,4,8),enemyDark,side*.14,.28,0);}
  const enemyRing=new THREE.Mesh(new THREE.RingGeometry(.40,.46,48),new THREE.MeshBasicMaterial({color:'#ff776c',side:THREE.DoubleSide}));enemyRing.rotation.x=-Math.PI/2;enemyRing.position.y=.11;enemyGroup.add(enemyRing);
  const targetRing=new THREE.Mesh(new THREE.RingGeometry(.54,.58,48),new THREE.MeshBasicMaterial({color:'#ffe786',side:THREE.DoubleSide}));targetRing.rotation.x=-Math.PI/2;targetRing.position.y=.13;enemyGroup.add(targetRing);targetRing.visible=false;
  const curieShot=new THREE.MeshBasicMaterial({color:'#8cff72'});
  const shotGeo=new THREE.SphereGeometry(.10,10,8),shotBlue=new THREE.MeshBasicMaterial({color:'#9bf7ff'}),shotRed=new THREE.MeshBasicMaterial({color:'#ff9680'});
  const shotPool=[],beamPool=[];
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
  function setPosition(object,u){object.position.set((u.x-480)*.02,u.lift>0?1.4*Math.sin(Math.PI*u.lift/.8):0,(u.y-300)*.02);}
  let turing,golem;
  const joints=new WeakMap();
  function animateParts(actor,u,t,robot=false){
    if(!joints.has(actor)){
      const map={};actor.traverse(o=>{if(!o.isMesh)map[o.name]=o;});joints.set(actor,map);
    }
    const parts=joints.get(actor),stride=Math.sin(u.walk||0)*(robot?.24:.51);
    const cast=u.preview?.14*(1+Math.sin(t*2)):Math.sin(Math.PI*THREE.MathUtils.clamp((t-(u.castAt??-2))/.38,0,1));
    const hit=Math.sin(Math.PI*THREE.MathUtils.clamp((t-(u.hitAt??-2))/.22,0,1));
    const punch=Math.sin(Math.PI*THREE.MathUtils.clamp((t-(u.attackAt??-2))/.33,0,1));
    if(robot){
      parts.Scanner.rotation.y=.16*Math.sin(t*2);
      parts.Chassis.rotation.x=.035*Math.sin(t*3)+punch*.22-hit*.26;
      for(const i of [-1,1]){
        parts['Servo_hip'+i].rotation.x=i*stride;
        parts['Servo_shoulder'+i].rotation.x=-i*stride-punch*1.24-(u.dash>0?.95:0);
      }
    }else{
      parts.Jacket.rotation.x=.04*Math.sin(t*3)-hit*.34;
      parts.Head.rotation.y=.12*Math.sin(t*1.8);
      parts['Shoulder-1'].rotation.x=-.12*Math.sin(t*3)-cast*.77;
      parts.Shoulder1.rotation.x=-stride-cast*1.35;
      const walking=Math.hypot(u.vx||0,u.vy||0)>10?stride:0;
      parts.Hip1.rotation.x=walking;parts['Hip-1'].rotation.x=-walking;
      if(parts.Orbit){parts.Orbit.rotation.y=t*2;parts.Orbit.rotation.x=t*.9;}
      if(parts.Cat){parts.Cat.rotation.y=.4*Math.sin(t*2);parts.Cat.visible=!u.cat;}
      if(parts.Wheel1){
        parts['Shoulder-1'].rotation.x=-cast*.55;parts.Shoulder1.rotation.x=-cast*.31;
        for(const side of [-1,1])parts['Wheel'+side].rotation.x=(u.walk||0)*.8;
      }else parts.Shoulder1.rotation.x=-walking-cast*(u.skill===3?2.35:1.35);
      if(parts.ShellArmor){
        parts.ShellArmor.visible=u.armor>0;
        for(const side of [-1,1]){
          const wing=parts['Wing'+side],paw=parts['Paw'+side];
          paw.scale.setScalar(u.frenzy?1.18:u.preview?.96:.001+cast);
          wing.visible=!!(u.frenzy||u.flight);
          wing.rotation.z=side*(.23+.37*Math.sin(t*12));
        }
      }
      if(u.character==='archimedes'){
        parts.Shoulder1.rotation.x=-walking*.35-cast*(u.skill===3?2.1:1.25);
        parts.Jacket.rotation.y=cast*(u.skill===2?1.1:.56);
        parts.Elbow1.rotation.z=-cast*.53;
      }
      if(u.character==='mendeleev'){
        if(parts.Cards)parts.Cards.rotation.y=t*(cast?3.6:1.35);
        if(parts.Shoulder1)parts.Shoulder1.rotation.x=-walking*.25-cast*(u.skill===3?2.0:1.45);
        if(parts.Elbow1)parts.Elbow1.rotation.z=-cast*.35;
        if(parts.Jacket)parts.Jacket.rotation.y=cast*(u.skill===3?.8:.4);
      }
      if(u.character==='heisenberg'){
        if(parts.GhostRings)parts.GhostRings.rotation.y=t*(u.phase?5:2.2);
        if(parts.Shoulder1)parts.Shoulder1.rotation.x=-walking*.4-cast*1.8;
        if(parts['Shoulder-1'])parts['Shoulder-1'].rotation.x=walking*.4-cast*1.3;
        if(parts.Jacket)parts.Jacket.rotation.y=cast*(u.skill===3?2.2:.9);
      }
      if(u.character==='pasteur'){
        if(parts.Shoulder1)parts.Shoulder1.rotation.x=-walking*.2-cast*1.2;
        if(parts.Elbow1)parts.Elbow1.rotation.z=-cast*.3;
      }
      if(u.character==='oppenheimer'){
        if(parts.Neutrons)parts.Neutrons.rotation.y=t*(u.fission?4.5:1.6);
        if(parts.Shoulder1)parts.Shoulder1.rotation.x=-walking*.2-cast*(u.skill===3?2.1:1.3);
      }
      if(u.character==='faraday'){
        parts.Jacket.rotation.y=cast*.62;
        parts.Shoulder1.rotation.x=-walking*.55-1.64*cast;
        parts['Shoulder-1'].rotation.x=.25*cast;
      }
      if(['lovelace','alhazen','mendel','jang'].includes(u.character)){
        parts['Shoulder-1'].rotation.x=-.1*Math.sin(t*2)-cast*(u.skill===3?1.22:.55);
        parts['Elbow-1'].rotation.z=cast*.42;
        parts.Jacket.rotation.y=-cast*.32;
      }
      if(u.character==='galileo')parts['Shoulder-1'].rotation.x=-.14-Math.min(.65,cast);
    }
  }
  Promise.all(['alan-turing','turing-golem'].map(loadModel)).then(([a,b])=>{
    turing=a.scene;golem=b.scene;
    for(const src of [turing,golem])src.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true;});
    const duo=new THREE.Group(),human=clone(turing),robot=clone(golem);
    human.scale.setScalar(.85);human.position.set(-.36,.05,.55);
    robot.scale.setScalar(.77);robot.position.set(.12,.13,-.37);
    duo.add(human,robot);previewModels.turing={actor:duo,idle:new THREE.AnimationMixer(duo)};
    turing.visible=false;turing.scale.setScalar(.82);playerGroup.add(turing);
    if(window.battle3D.character==='turing')window.battle3D.selectCharacter('turing');
  }).catch(e=>onFailure('turing',e));
  const robots=new Map();
  function drawRobots(units,time,dt){
    if(!golem)return;
    for(const entry of robots.values())entry.visible=false;
    for(const u of units){
      const g=u.golem;if(!g?.hp||!u.hp)continue;
      if(!robots.has(u.id)){
        const robot=clone(golem);
        const halo=new THREE.Mesh(new THREE.RingGeometry(.66,.72,48),new THREE.MeshBasicMaterial({color:0xff47be,side:THREE.DoubleSide}));
        halo.rotation.x=-Math.PI/2;halo.position.y=.12;robot.add(halo);
        scene.add(robot);robots.set(u.id,robot);
      }
      const actor=robots.get(u.id);actor.visible=true;setPosition(actor,g);
      const yaw=Math.atan2(g.dx,g.dy)-actor.rotation.y;
      actor.rotation.y+=Math.atan2(Math.sin(yaw),Math.cos(yaw))*(1-Math.exp(-20*dt));
      actor.scale.setScalar((g.awake?.95:.72)*THREE.MathUtils.clamp((time-g.born)*4,.02,1));
      animateParts(actor,g,time,true);
    }
    for(const [id,actor] of robots)if(!units.some(u=>u.id===id)){
      scene.remove(actor);robots.delete(id);
      const halo=actor.children.at(-1);halo.geometry.dispose();halo.material.dispose();
    }
  }
  const companions=new Map();
  function drawCompanions(units,time){
    for(const actor of companions.values())actor.visible=false;
    for(const u of units){
      if(!u.cat||!u.hp||!extras.has('schrodinger'))continue;
      if(!companions.has(u.id)){
        const cat=clone(extras.get('schrodinger').getObjectByName('Cat'));
        cat.scale.setScalar(2.2);scene.add(cat);companions.set(u.id,cat);
      }
      const cat=companions.get(u.id);
      cat.visible=true;setPosition(cat,u.cat);cat.position.y=.32+.09*Math.sin(time*5);
      cat.rotation.y=Math.atan2(u.dx,u.dy);
    }
    for(const [id,cat] of companions)if(!units.some(u=>u.id===id)){
      scene.remove(cat);companions.delete(id);
    }
  }
  function switchClip(name){if(!mixer||!clips[name]||current===name)return;const next=clips[name];if(current)clips[current].fadeOut(.12);next.reset().fadeIn(.12).play();current=name;}
  const remoteActors=new Map(),remoteGroup=new THREE.Group();scene.add(remoteGroup);
  function getRemoteActor(u){
    const char=window.academy[u.character]?u.character:u.character==='turing'?'turing':u.character==='curie'?'curie':'einstein';
    let entry=remoteActors.get(u.id);
    if(entry&&entry.char===char)return entry;
    if(entry){remoteGroup.remove(entry.group);remoteActors.delete(u.id);}
    const src=window.academy[char]?extras.get(char):char==='turing'?turing:char==='curie'?curie:einstein;
    const srcAnims=window.academy[char]||char==='turing'?[]:char==='curie'?curieAnimations:einsteinAnimations;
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
  window.battle3D={canvas:renderer.domElement,ready:true,character:'einstein',selectCharacter(name){
    this.character=name;const next=window.academy[name]?extras.get(name):name==='turing'?turing:name==='curie'?curie:einstein;
    if(model)model.visible=false;
    fallback.visible=!next;
    if(!next)return;
    next.visible=true;model=next;current=null;clips={};for(const key of Object.keys(bones))delete bones[key];model.traverse(o=>{if(o.isBone)bones[o.name.replace('.','')]=o});mixer=new THREE.AnimationMixer(model);
    const animations=window.academy[name]||name==='turing'?[]:name==='curie'?curieAnimations:einsteinAnimations;for(const clip of animations)clips[clip.name]=mixer.clipAction(clip);
  },setTarget(target){targetRing.visible=Boolean(target);},project(u){const v=projected.set((u.x-480)*.02,u.height??1.9,(u.y-300)*.02).project(camera);return {x:(v.x+1)*480,y:(1-v.y)*300};},render(state){
    setArena(state);
    const {player,enemy,units,bullets,fields,gases,punch,punches,elapsed,onlineMode}=state;
    const dt=THREE.MathUtils.clamp(elapsed-previousElapsed,0,.05);
    drawRobots(units,elapsed,dt);drawCompanions(units,elapsed);
    if(model&&(model===turing||extras.get(player.character)===model))animateParts(model,player,elapsed);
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
        ra.group.children[0].material.color.set(u.team===player.team?'#68f5ff':'#ff776c');
        ra.group.visible=true;setPosition(ra.group,u);
        const raAngle=Math.atan2(u.dx,u.dy);
        const dAng=Math.atan2(Math.sin(raAngle-ra.actor.rotation.y),Math.cos(raAngle-ra.actor.rotation.y));
        ra.actor.rotation.y+=dAng*(elapsed===previousElapsed?0:1-Math.exp(-18*Math.abs(elapsed-previousElapsed)));
        const rMoving=Math.hypot(u.vx,u.vy)>22;
        const nextClip=u.animation==='punch'?'Punch':u.animation==='photon'?'Photon':rMoving?'Run':'Idle';
        if(ra.current!==nextClip&&ra.clips[nextClip]){if(ra.current&&ra.clips[ra.current])ra.clips[ra.current].fadeOut(.12);ra.clips[nextClip].reset().fadeIn(.12).play();ra.current=nextClip;}
        ra.mixer.update(dt);if(u.character==='turing'||extras.has(u.character))animateParts(ra.actor,u,elapsed);
      }
    }
    for(const [id,ra] of remoteActors.entries())if(!activeIds.has(id)){
      ra.group.visible=false;
      if(!onlineMode||!units.some(u=>u.id===id)){remoteGroup.remove(ra.group);remoteActors.delete(id);}
    }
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
    let used=0;
    for(const b of bullets){
      if(b.card||b.science)continue;
      if(!shotPool[used]){shotPool[used]=new THREE.Mesh(shotGeo,shotBlue);shots.add(shotPool[used]);}
      const shot=shotPool[used++];shot.visible=true;
      shot.material=b.hostile?shotRed:b.curie?curieShot:shotBlue;
      shot.position.set((b.x-480)*.02,.55,(b.y-300)*.02);
    }
    for(let i=used;i<shotPool.length;i++)shotPool[i].visible=false;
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
    for(const beam of beamPool)beam.visible=false;
    const field=fields[0];
    well.visible=!!field;
    if(field){
      setPosition(well,field);well.position.y=.124;
      well.scale.setScalar(field.r*.02);
      well.material.uniforms.age.value=elapsed-field.start;
      well.material.uniforms.remaining.value=field.life;
    }
    const allPunches=Array.isArray(punches)&&punches.length?punches:(punch?[punch]:[]);
    for(const [i,p] of allPunches.entries()){const length=p.windup>0?13.6:13.6*Math.max(.001,Math.min(1,(.55-p.life)/.36));if(!beamPool[i]){beamPool[i]=new THREE.Mesh(punchGeo,punchMaterial.clone());zones.add(beamPool[i]);}const beam=beamPool[i];beam.visible=true;beam.position.set((p.x-480)*.02+p.dx*length/2,.35,(p.y-300)*.02+p.dy*length/2);beam.scale.set(p.radius*.04/.65,1,length);beam.rotation.y=Math.atan2(p.dx,p.dy);beam.material.opacity=p.windup>0?.12:.3;}
    const charge=punch&&state.motion?(state.intro?Math.min(1,(1.15-state.intro)*3):punch.windup>0?0:Math.pow(punch.life/.55,3)):0;
    const kick=state.motion&&!onlineMode?Math.sin(Math.PI*(state.flash||0)/.62)**2:0;
    const focus=playerGroup.position.clone().multiplyScalar(charge*.76+kick*.13);
    camera.position.set(focus.x+charge*2,16-charge*6,focus.z+13);
    camera.lookAt(focus.x,charge*.85,focus.z);
    camera.zoom=1+charge*.94+kick*.13;
    camera.updateProjectionMatrix();
    // Shadow depth maps depend on the light and actors, not cut-in camera motion.
    const tick=Math.floor(elapsed*(mobile?8:onlineMode&&units.length>2?20:30));
    if(shadowTick!==tick||shadowPlayer!==player){
      renderer.shadowMap.needsUpdate=true;
      shadowTick=tick;shadowPlayer=player;
    }
    renderer.render(scene,camera);
  }};
} catch(error) {window.finishBootModel?.(false);document.getElementById('model-status').textContent='WebGL 3D를 시작할 수 없어요. 브라우저 하드웨어 가속을 확인해 주세요.';console.warn('3D view unavailable; using 2D fallback.',error);}
