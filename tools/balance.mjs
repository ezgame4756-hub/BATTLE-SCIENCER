// Run from the repository root with node tools/balance.mjs [seeds].
// Uses the actual combat function bodies with rendering, transport and audio stubbed.
import {readFileSync} from 'node:fs';
const game=readFileSync('game.js','utf8');
function section(start,end){
  const a=game.indexOf(start),b=game.indexOf(end,a+1);
  if(a<0||b<0)throw Error('Missing combat section: '+start);
  return game.slice(a,b);
}
const scope={};
new Function('window',readFileSync('academy.js','utf8'))(scope);
const ids=['einstein','curie','turing',...Object.keys(scope.academy)];
const noop=()=>{};
const net={state:{isHost:true,myId:'observer'},sendHit:noop,sendGame:noop};
scope.battleNet=net;
const simulate=new Function('window','net','noop',`
  const W=960,H=600,academy=window.academy,keys=new Set(),title={classList:{contains:()=>true}};
  const document={getElementById:()=>({dataset:{}})},ui={overlay:{classList:{add:noop}}};
  const fx={tick:noop,reset:noop,emit:noop},finales=fx,sfx={play:noop,stop:noop,skill:noop};
  const sceneOn={checked:false},canvas={style:{}},spectating=false,prepareFinale=noop,updateSkills=noop,burst=noop;
  let intro=0,expectedInMatch=false,pendingFinale=null,flash=0;
  function finish(){ended=true;}
  ${section('  const walls =', '  const pause=')}
  ${section('  function impact(', '  function action(code)')}
  ${section('  // Route around', '  function draw()')}
  ${section('  function cutDuration()', '  function cutIn()')}
  return function(lineup,seed,seat){
    const MathRandom=globalThis.Math.random;
    globalThis.Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    try {
      reset(lineup.map((character,i)=>({character,id:String(i),team:i%2,name:character,isBot:true,seat:seat??(i>>1)})));
      player={team:0};for(let f=0;f<1800&&!ended;f++)update(1/60);
      const health=[0,0];
      for(const u of units)health[u.team]+=u.hp;
      if(!Number.isFinite(health[0]+health[1]))throw Error('Invalid health');
      return {health,secs:elapsed,win:!ended||health[0]===health[1]?null:health[0]>health[1]?0:1};
    }finally{globalThis.Math.random=MathRandom;}
  }
`)(scope,net,noop);
const seeds=Number(process.argv[2]||3);
const stats=()=>Object.fromEntries(ids.map(id=>[id,{games:0,wins:0,draws:0,margin:0}]));
const solo=stats(),team=stats();
function match(lineup,seed,seat){
  const {health,win}=simulate(lineup,seed,seat);
  lineup.forEach((id,i)=>{
    const s=(lineup.length===2?solo:team)[id];s.games++;
    if(win===null)s.draws++;else if(win===i%2)s.wins++;
    s.margin+=health[i%2]-health[1-i%2];
  });
}
for(let seed=1;seed<=seeds;seed++){
  for(const a of ids)for(const b of ids)if(a!==b)match([a,b],seed*731,(seed-1)%3);
  // Balanced exposure: rotate through a shuffled roster, alternating teams.
  let n=seed*7237;
  const shuffled=ids.slice();
  for(let i=shuffled.length-1;i>0;i--){
    n=(Math.imul(n,1664525)+1013904223)>>>0;
    const j=Math.floor(n/4294967296*(i+1));
    [shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];
  }
  for(let i=0;i<ids.length;i++){
    const lineup=shuffled.concat(shuffled).slice(i,i+6);
    match(lineup,seed*173);match([lineup[1],lineup[0],lineup[3],lineup[2],lineup[5],lineup[4]],seed*173);
  }
}
const pct=s=>+(100*(s.wins+s.draws*.5)/s.games).toFixed(1);
console.table(ids.map(id=>({id,solo:pct(solo[id]),draws:solo[id].draws,hp:Math.round(solo[id].margin/solo[id].games),team:pct(team[id])})));
