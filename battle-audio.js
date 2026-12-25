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
    oppenheimer:['hit:1.18 spark:.9','card:1.22 crush:1.4','void:1.1 crush:1.2','crush:.62']
  };
  const samples=new Map(),last=new Map(),pool=[];
  let muted=false,priorityUntil=0;
  for(const name of new Set(Object.values(kits).flat().join(' ').split(' ').map(k=>k.split(':')[0]))){
    const a=new Audio('assets/sfx/'+name+'.wav');
    a.preload='auto';samples.set(name,a);pool.push(a);
  }
  // Keep original samples warm. Only spare voices may change their source.
  const spare=[],maxSpare=6;
  function stop(){
    for(const a of pool)a.pause();
    last.clear();priorityUntil=0;
    try{window.speechSynthesis?.cancel();}catch{}
  }
  function speak(text,female=false){
    if(muted||!text||typeof window.speechSynthesis==='undefined')return;
    try{
      const synth=window.speechSynthesis;
      synth.cancel();
      const utter=new SpeechSynthesisUtterance(text);
      utter.lang='ko-KR';
      utter.rate=1.02;
      utter.volume=.92;
      const voices=synth.getVoices().filter(v=>/^ko/i.test(v.lang));
      const pick=female
        ?voices.find(v=>/sunhi|yuna|heami|sora|jiyoung|female|woman|여성/i.test(v.name))||voices[0]
        :voices.find(v=>/injoon|hyunsu|minsu|bongjin|male|man|남성/i.test(v.name))||voices[0];
      if(pick)utter.voice=pick;
      utter.pitch=female?1.2:.84;
      synth.speak(utter);
    }catch{}
  }
  function play(sequence,volume,priority=false){
    if(muted||!sequence)return;
    const now=performance.now();
    if(now-(last.get(sequence)??-500)<65)return;
    last.set(sequence,now);
    if(priority){
      priorityUntil=now+950;
      for(const a of pool)if(!a.paused)a.volume*=.38;
    }else if(now<priorityUntil)volume*=.4;
    const layers=sequence.split(' ');
    for(const [i,part] of layers.entries()){
      const [name,rate=1]=part.split(':'),src=samples.get(name);
      if(!src)continue;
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
  return {play,skill,speak,stop,setMuted(v){muted=v;if(v)stop();}};
};
