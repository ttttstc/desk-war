// node tools/check-rewards.mjs — isolated storage, actual office field and battle code.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {battlefields} from './battlefields.mjs';
import {Field} from '../mirror/9/js/field.js';
import {SquadBattle} from '../mirror/9/js/squads.js';
import {SCALES,reserves,requestReserve,tactic} from '../mirror/9/js/operations.js';
import {autoTake,units,eligible,checked,forces,fits,worth,BUDGETS} from '../mirror/9/js/army.js';
import {NATIONS} from '../mirror/9/js/arsenal.js';
import {advance,obscured} from '../mirror/9/js/diversion.js';

const code=readFileSync(new URL('../mirror/commander.js',import.meta.url),'utf8');
let data=null;
function load(){
  const window={};
  runInNewContext(code,{window,addEventListener(){},localStorage:{
    getItem:()=>JSON.stringify(data),setItem:(_,v)=>{data=JSON.parse(v);}
  }});
  return window.Commander;
}
const guest=load();
assert.equal(guest.finish({},true),'');
assert.equal(data,null);
data={session:'test',points:0,xp:0,chapters:[]};
const c=load(),match={};
assert.equal(c.points(),30);
assert.equal(load().points(),30);
c.finish(match,true,'alarm');c.finish(match,true,'alarm');
assert.equal(c.points(),130);
c.finish({},true,'alarm');c.finish({},false);
assert.equal(c.points(),155);
assert(!c.spend(200,true));
assert(c.spend(30));
assert(!c.spend(-1));
data.points=500;
assert(c.spend(200,true));assert(!c.spend(200,true));
for(const [i,row] of [[50,100,150,200],[50,101,152,203],[51,102,154,206],[51,103,156,209],[52,105,158,212],[52,106,160,214],[53,108,162,216]].entries()){
  data.xp=Math.max(0,i*5-1)*300;
  assert.deepEqual(BUDGETS.map(c.budget),row);
}
delete data.session;
assert(!c.spend(30));assert.equal(c.finish({},true),'');
assert.deepEqual(BUDGETS.map(c.budget),BUDGETS);
console.log('游客、登录、首胜、首通、重复结算、救援限额和七档成长通过');

for(const nation of Object.keys(NATIONS))for(const k of ['strike','shield','barrage','orbital']){
  assert(eligible(k,'land',nation));assert(!eligible(k,'sea',nation));assert(!eligible(k,'air',nation));
}
assert(units(autoTake(()=>.1,2,{},true,'land','cn'))>0);
assert.equal(worth({smoke:2,feint:2}),0);
for(const k of ['smoke','feint']){
  assert(!fits({[k]:2},k,50));
  assert(!checked({a:{ztz99a:1,[k]:1},v:[]},50));
}
const [{s,scale}]=battlefields(['office']);
function play(){
  const a=forces({ztz99a:2,smoke:1,feint:1,sniper:1},[],'cn'),b=forces({abrams:2},[],'us');
  const opts=Object.fromEntries(Object.keys(a).map(k=>[k,[a[k],b[k]]]));
  return new SquadBattle(new Field(s,scale*SCALES.land[1]),{...opts,vets:[],operations:true,seed:23,human:0,viewer:[0,9]});
}
{
  const B=play(),{x,z}=B.ops.zones[1],n=B.units.length,total=B.ops.total.slice();
  for(const k of ['silent','decoy','smoke','feint'])assert(!B.command(0,['tactic',k]));
  assert.equal(B.ops.ready[0],0);
  assert(!B.perk(0,'smoke',x,z) && !B.perk(0,'feint',x,z));
  assert(tactic(B,0,'smoke',x,z));assert(!tactic(B,0,'scan'));
  assert(obscured(B,{x:x-3,z},{x:x+3,z}));
  B.t=12;advance(B,0);assert(!B.clouds.length);
  B.t=44.99;assert(!tactic(B,0,'feint',x,z));
  B.t=45;assert(tactic(B,0,'feint',x,z));
  assert.equal(B.ops.ready[0],90);assert.equal(B.feints.length,3);
  const fake=B.feints[0],start=fake.x;
  for(let i=0;i<140;i++){B.t+=1/60;advance(B,1/60);}
  assert.notEqual(fake.x,start);
  assert.equal(B.units.length,n);assert.deepEqual(B.ops.total,total);
  assert(tactic(B,1,'scan'));advance(B,1/60);assert(!B.feints.length);
}
console.log('四种预算支援、免费烟幕、佯攻车队、侦察识破与共用冷却通过');
{
  const B=play(),o=B.ops,n=o.total[0];
  const slot=o.roster.find(s=>s.team===0 && s.type==='ztz99a');
  slot.crew[0].alive=false;slot.down=true;o.lost[0]=14;
  assert.equal(reserves(B,200).length,0);
  B.t=46;assert(!reserves(B,150).length);
  assert(reserves(B,200).includes(slot));
  B.support='trained';assert(!reserves(B,200).length);B.support=null;
  let paid=0;
  assert(requestReserve(B,200,slot,()=>++paid,ok=>assert(ok)));
  assert(!requestReserve(B,200,slot,()=>++paid,()=>{}));
  assert.equal(paid,0);
  for(let i=0;i<302;i++)B.step(1/60);
  assert.equal(paid,1);assert(slot.crew[0].replacement);
  assert.equal(o.total[0],n);assert(o.lost[0]>=14);
  assert.equal(B.report(0).length,3);
  assert(!reserves(B,200).length);
}
console.log('增援价格、时间、互斥、延迟扣款、战损与编队上限通过');
