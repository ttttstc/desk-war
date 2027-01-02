import assert from 'node:assert/strict';
import {Field} from '../mirror/9/js/field.js';
import {SquadBattle} from '../mirror/9/js/squads.js';
import {together} from '../mirror/9/js/battle.js';
import {dominate} from '../mirror/9/js/operations.js';
import {lure,reveal,advance} from '../mirror/9/js/diversion.js';

function make(difficulty=null){
  const nx=170,nz=100;
  const f=new Field({nx,nz,cell:.01,origin:[-.845,-.495],table:'office',
    mask:new Uint8Array(nx*nz).fill(1),height:new Float32Array(nx*nz)},.05);
  const B=new SquadBattle(f,{seed:55,human:difficulty?0:2,difficulty,operations:true,viewer:[0,9],
    army:[['ztz99a','ztz99a'],['abrams','abrams','abrams']],strikes:0});
  B.veh.forEach((u,i)=>Object.assign(u,{x:u.team?10:-10,z:i*1.5-3,y:0,a:u.team?Math.PI:0,
    cool:999,cool2:999,think:999,aps:0}));
  B.hash();
  return B;
}
const run=(B,n)=>{for(let i=0;i<n*60;i++)B.step(1/60);};
const near=(a,b)=>assert(Math.abs(a-b)<.0002,a+' != '+b);
{
  const idle=make('hard');
  assert(!idle.command(0,['f',[]]));run(idle,46);
  assert(!idle.over,'no artificial command deadline');
  // The difficulty changes how clever the computer is and nothing else: no side
  // gets a bonus, and the player's own troops behave alike on both.
  const hits=[null,'easy','hard'].map(d=>{
    const B=make(d),[a,b,e]=B.veh;
    B.command(0,['h',together([b.id])]);
    for(const [u,by] of [[a,e],[b,e],[e,a]])B.damage(u,10,by,0,1,'shell');
    return [a,b,e].map(u=>u.max-u.hp);
  });
  assert.deepEqual(hits[1],hits[0]);assert.deepEqual(hits[2],hits[0]);
  assert.deepEqual([make(),make('easy'),make('hard')].map(B=>B.ops.wit),[[1,1],[1,0],[1,2]]);
}
{
  const B=make(),[a,b]=B.veh;
  B.hands[1]=false;
  B.orderHold([b.id]);
  run(B,13);
  assert(a.order?.delegated && B.veh.some(u=>u.team===1 && u.order?.delegated),'both sides contest objectives when idle');
  assert.equal(b.order?.kind,'hold');
  assert.equal(B.ops.ready[0],0,'automatic orders reserve the player skill');
}
{
  const B=make(),[a,b,e]=B.veh;
  for(const u of [a,e])u.hp=.2*u.max;
  run(B,11);near(a.hp/a.max,.2);
  run(B,11);for(const u of [a,e])near(u.hp/u.max,.25);
  B.emit('fire',{u:a});B.damage(e,1,a,1,0,'shell');
  const h=e.hp;run(B,10);near(a.hp/a.max,.25);near(e.hp,h);
  run(B,40);for(const u of [a,e])near(u.hp/u.max,.4);
  a.hp=a.max*.1;b.hp=b.max*.3;b.protected=true;
  run(B,62);near(a.hp/a.max,.4);near(b.hp/b.max,.3);
  assert(!B.over);
}
{
  const B=make(),[a,b,e]=B.veh;
  B.damage(e,2,a,1,0,'shell');B.damage(e,2,a,-1,0,'shell');
  assert(!e.suppressed && e.hitSide==='背击');
  B.damage(e,2,b,0,1,'shell');
  assert(e.suppressed===5 && e.hitSide==='侧击');
  B.t=3;B.damage(e,2,a,1,0,'shell');assert.equal(e.suppressed,5);
  B.orderHold([a.id]);run(B,5);assert(a.concealed);
  B.shoot(a,a.T.gun,e);near(B.shots.at(-1).dmg,a.T.gun.dmg*1.1);
  assert(!a.concealed);
}
{
  const B=make(),[a,b,e]=B.veh,ids=together([a.id]);
  assert(!B.command(1,['route',[[0,0]],0,ids]));
  assert(!B.command(0,['route',[[NaN,0]],0,ids]));
  assert(B.command(0,['route',[[-7,-3],[-7,1],[-3,1]],e.id,ids]));
  let corner=false;
  for(let i=0;i<60*35;i++){
    B.step(1/60);
    if(Math.hypot(a.x+7,a.z-1)<1.2)corner=true;
    if(a.order?.target===e)break;
  }
  assert(corner && a.order?.target===e,'waypoints then focus');
  assert(B.command(0,['retreat',ids]));assert(a.order.withdraw);
  run(B,35);assert.equal(a.order?.kind,'hold');
  assert(B.command(0,['f',ids]) && !a.order && a.autonomous);
}
{
  const B=make(),[a,b,e,f,g]=B.veh;
  assert(B.command(0,['tactic','feint',0,0]));
  const p=B.feints[0];
  Object.assign(p,{x:4,y:0,z:0});
  for(const u of [e,f,g])u.cool=0;
  e.order={kind:'attack',target:a};assert(!lure(B,e));e.order=null;
  assert(lure(B,e)===p && lure(B,f)===p && !lure(B,g));
  reveal(B,{kind:'shell',team:1,x:5,y:.2,z:0},-1,0,0,2);
  advance(B,0);assert.equal(B.feints.length,2);
  B.t=18;advance(B,0);assert.equal(B.feints.length,0);
}
{
  const B=make(),o=B.ops;
  for(const z of o.zones)z.owner=0;
  dominate(o,10);assert.equal(o.win.t,20);
  o.zones[0].contested=true;dominate(o,10);assert.equal(o.win.t,30);
  o.zones[1].owner=1;dominate(o,10);assert.equal(o.win.t,30);
  o.zones[2].owner=1;dominate(o,35);assert.equal(o.win.team,1);assert.equal(o.win.t,5);
}
console.log('双边脱战恢复、交叉火力、伏击、路径集火、撤退、自主、假车识破、控制拉锯通过');
