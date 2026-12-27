// Short pooled samples support both HTTPS and the standalone file:// build.
window.createBattleAudio=function(){
  const kits={
    einstein:['spark:1.21','rise:1.42 card:1','void:1.56 spark:.75','beam'],
    curie:['spray:1.18','spray:.72 cloud:1.5','cloud:1.32 hit:1.2','cloud'],
    turing:['card:1.1','servo:1.43','phase:1.38 card:.78','servo'],
    bohr:['spark:1.55 card:1.4','atom:1.48 slash:1.4','rise:1.65 atom:1.25','atom'],
    newton:['hit:.89 slash:1.37','void:1.29','crush:1.6 slash:.85','crush'],
    darwin:['slash:1.12','slash:.74 beast:1.46','servo:1.52 hit:.78','beast'],
    hawking:['spray:1.5 spark:.68','void:1.43 rise:1.15','phase:1.16 slash:1.26','void'],
    tesla:['spark:.89','servo:1.63 spark:1.15','storm:1.58','storm'],
    schrodinger:['card:1.5 spray:1.42','phase:1.53','phase:1.27 spark:1.4','phase'],
    archimedes:['crush:1.45 slash:.85','phase:1.14 cloud:1.45','void:1.24 storm:.8','meteor:.7'],
    galileo:['spark:1.32 slash:.97','card:.95 rise:1.72','meteor:1.53','meteor'],
    mendeleev:['card:1.38 spark:1.15','phase:1.45 rise:1.25','crush:1.22 spark:1.55','meteor:1.18 storm:1.1'],
    heisenberg:['slash:1.52','phase:1.68','phase:1.12 rise:1.5','slash:1.6 phase:1.4'],
    pasteur:['spark:1.48 spray:.9','rise:1.35 card:1.1','cloud:1.25 rise:1.1','rise:1.05 atom:1.2'],
    faraday:['crush:1.2 storm:1.6','servo:1.2','storm:.72','storm:.64 crush:.86'],
    lovelace:['card:1.4','servo:1.7','phase:1.25','card:.7 rise:1.25'],
    alhazen:['spark:1.6','atom:1.6','card:1.2','beam:1.4 spark:.8'],
    mendel:['spray:1.65','cloud:1.8','phase:.86','beast:1.3 cloud:1.1'],
    jang:['atom:1.35','servo:.8','card:1.55','atom:.73 rise:.8'],
    oppenheimer:['hit:1.18 spark:.9','card:1.22 crush:1.4','void:1.1 crush:1.2','crush:.62']
  };
  const samples=new Map(),last=new Map(),pool=[];
  let muted=false,priorityUntil=0;
  for(const name of new Set(Object.values(kits).flat().join(' ').split(' ').map(k=>k.split(':')[0]))){
    const a=new Audio('assets/sfx/'+name+'.wav');
    a.preload='auto';samples.set(name,a);pool.push(a);
  }
  // Decode once for rapid overlapping mobile attacks. Keep HTML audio for file://
  // and browsers that cannot start a Web Audio context.
  const buffers=new Map(),voices=new Set();
  let audio;
  const AudioEngine=window.AudioContext||window.webkitAudioContext;
  if(AudioEngine&&location.protocol!=='file:'&&matchMedia('(pointer: coarse)').matches){
    const unlock=()=>{
      try{
        if(!audio){
          audio=new AudioEngine({latencyHint:'interactive'});
          for(const [name,sample] of samples){
            fetch(sample.src).then(r=>r.arrayBuffer()).then(data=>audio.decodeAudioData(data))
              .then(buffer=>buffers.set(name,buffer)).catch(()=>{});
          }
        }
        if(audio.state!=='running')audio.resume().catch(()=>{});
      }catch{}
    };
    window.addEventListener('pointerdown',unlock,{passive:true});
  }
  function sound(buffer,rate,volume,priority){
    if(voices.size>=10){
      if(!priority)return;
      const first=voices.values().next().value;
      first.source.stop();voices.delete(first);
    }
    const source=audio.createBufferSource(),gain=audio.createGain();
    source.buffer=buffer;source.playbackRate.value=rate;gain.gain.value=volume;
    source.connect(gain).connect(audio.destination);
    const voice={source,gain};voices.add(voice);
    source.onended=()=>{voices.delete(voice);source.disconnect();gain.disconnect();};
    source.start();
  }
  // Keep original samples warm. Only spare voices may change their source.
  const spare=[],maxSpare=6;
  function stop(){
    for(const v of voices)v.source.stop();
    voices.clear();
    for(const a of pool)if(!a.paused)a.pause();
    last.clear();priorityUntil=0;
  }
  function play(sequence,volume,priority=false){
    if(muted||!sequence)return;
    const now=performance.now();
    if(now-(last.get(sequence)??-500)<65)return;
    last.set(sequence,now);
    if(priority){
      priorityUntil=now+950;
      for(const v of voices)v.gain.gain.value*=.38;
      for(const a of pool)if(!a.paused)a.volume*=.38;
    }else if(now<priorityUntil)volume*=.4;
    const layers=sequence.split(' ');
    for(const [i,part] of layers.entries()){
      const [name,rate=1]=part.split(':'),src=samples.get(name);
      if(!src)continue;
      if(audio?.state==='running'&&buffers.has(name)){
        sound(buffers.get(name),Number(rate),volume*(i?.49:1),priority);
        continue;
      }
      let a=pool.find(v=>v.paused&&v.src===src.src);
      if(!a&&spare.length<maxSpare){
        a=src.cloneNode();spare.push(a);pool.push(a);
      }
      if(!a)a=spare.find(v=>v.paused);
      if(!a&&priority)a=spare.reduce((x,y)=>x.volume<y.volume?x:y);
      if(!a)continue;
      if(a.src!==src.src)a.src=src.src;
      a.currentTime=0;a.preservesPitch=false;a.playbackRate=Number(rate);
      a.volume=volume*(i?.49:1);
      a.play().catch(()=>{});
    }
  }
  function skill(u,k){
    const kit=kits[u.character];if(!kit)return;
    const base=u.isPlayer?1:.45;
    play(kit[k],base*[.32,.45,.48,.84][k],k===3&&u.isPlayer);
  }
  return {play,skill,stop,setMuted(v){muted=v;if(v)stop();}};
};
