// Deterministic network playback using the same update functions as the game.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const src=readFileSync(new URL('../game.js', import.meta.url),'utf8');
const lines=src.split('\n');
const helpers=['const walls =','const clamp =','function circleRect('].map(prefix=>lines.find(l=>l.trimStart().startsWith(prefix))).join('\n');
const body=src.slice(src.indexOf('  function sampleRemote('),src.indexOf('  function update(dt)'));
const setup=new Function(`
  const W=960,H=600;
  let elapsed=0;
  ${helpers}
  ${body}
  return {sampleRemote,advance(u,dt){elapsed+=dt;advanceRemote(u,dt)}};
`);
function simulation(isBot=false){
  const {sampleRemote,advance}=setup();
  const u={x:100,y:180,tx:100,ty:180,r:17,vx:0,vy:0,walk:0,isBot};
  return {u,receive:(x,vx)=>sampleRemote(u,x,180,vx,0),step:(dt=1/60)=>advance(u,dt)};
}
for(const fps of [30,60,120]){
  for(const bot of [false,true]){
    const {u,receive,step}=simulation(bot);
    let next=0,i=0,prev=u.x;
    for(let f=0;f<fps;f++){
      const t=f/fps;
      if(t>=next){
        receive(100+Math.round(t*150),150);
        next+=(bot?.125:.066)+[0,.028,-.022,.016][i++%4];
      }
      step(1/fps);
      assert.ok(u.x>=prev-.01,'unexpected backward step');
      assert.ok(Math.abs(u.x-(100+t*150))<14,'excessive tracking error');
      prev=u.x;
    }
    receive(250,0);
    for(let i=0;i<fps;i++)step(1/fps);
    assert.ok(Math.abs(u.x-250)<.1);
    receive(620,1900);step();
    assert.equal(u.x,620);
    assert.equal(u.vx,0);
  }
}
{
  const {u,step,receive}=simulation();
  receive(100,180);
  for(let i=0;i<60;i++)step();
  assert.equal(u.vx,0);
  assert.ok(Math.abs(u.x-100)<.1);
  receive(331,160);
  for(let i=0;i<20;i++){step();assert.ok(u.x+u.r<=350);}
}
console.log('Remote motion tests passed');
