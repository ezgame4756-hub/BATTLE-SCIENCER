(() => {
  const boot=document.getElementById('boot'),title=document.getElementById('title-screen');
  const button=boot.querySelector('button'),meter=boot.querySelector('progress'),status=boot.querySelector('[role=status]');
  const fonts=document.getElementById('game-fonts');
  const cover=new Image();
  cover.src='assets/einstein-cover.webp';
  const model=new Promise(resolve=>{window.finishBootModel=resolve;});

  // Avoid a late stylesheet switching the menu font after a slow or failed request.
  async function loadFonts(){
    if(fonts.dataset.failed)throw Error('font stylesheet unavailable');
    if(!fonts.sheet)await new Promise((resolve,reject)=>{
      fonts.onload=resolve;
      fonts.onerror=reject;
    });
    if(!fonts.isConnected)return;
    fonts.media='all';
    // Resolve the updated title styles before reading the FontFaceSet promise.
    title.getBoundingClientRect();
    await document.fonts.ready;
  }
  async function prepare(task,limit,fail){
    let timer;
    try{
      const ok=await Promise.race([task,new Promise((_,reject)=>{timer=setTimeout(reject,limit);})]);
      if(ok===false)throw Error('resource unavailable');
      return true;
    }catch{
      fail?.();
      return false;
    }finally{
      clearTimeout(timer);
      meter.value++;
      status.textContent='게임 준비 중 · '+Math.round(meter.position*100)+'%';
    }
  }
  function enter(){
    button.disabled=true;
    try{sessionStorage.setItem('sciencer.intro','seen');}catch{}
    boot.classList.add('leaving');
    setTimeout(()=>{
      boot.remove();
      title.inert=false;
    },matchMedia('(prefers-reduced-motion: reduce)').matches?0:290);
  }
  Promise.all([
    prepare(boot.querySelector('img').decode(),6000),
    prepare(cover.decode(),8000),
    prepare(loadFonts(),4500,()=>fonts.remove()),
    prepare(model,10000)
  ]).then(([banner,art,font,actor])=>{
    status.textContent=!actor?'3D 모델 로딩 지연 · 메인 진입 가능':!art||!banner?'일부 이미지 로딩 지연':!font?'준비 완료 · 기본 글꼴 사용':'준비 완료 · 100%';
    button.disabled=false;
    button.onclick=enter;
    try{if(sessionStorage.getItem('sciencer.intro'))return enter();}catch{}
    button.focus({preventScroll:true});
  });
})();
