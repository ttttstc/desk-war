// Offline rules regression. Run with Node 22+ before packaging mirror/.
import {strict as assert} from 'node:assert';
import {CAMPAIGNS,layout,TANK} from '../mirror/9/js/campaigns.js';
import {campaignSurface} from '../mirror/9/js/terrain.js';
import {Field} from '../mirror/9/js/field.js';
import {SquadBattle} from '../mirror/9/js/squads.js';
import {together,TYPES} from '../mirror/9/js/battle.js';
import {EQUIPMENT} from '../mirror/9/js/arsenal.js';
import {LiveCover} from '../mirror/9/js/live-cover.js';
import {poseOf} from '../mirror/9/js/lock.js';

const makeField=id=>new Field(campaignSurface(layout(id)),TANK);
assert.equal(new Set(CAMPAIGNS.map(m=>m.id)).size,12);
for(const {id} of CAMPAIGNS){
  const plan=layout(id), f=makeField(id);
  const start=f.nearestOpen(-22,0,.5),end=f.nearestOpen(22,0,.5);
  assert(start[0]<-18 && end[0]>18,id+' disconnected');
  const dest=f.idx(...end);
  assert.deepEqual(f.route(...start,...end,.5).at(-1),[f.cx(dest),f.cz(dest)],id+' route');
  assert.deepEqual(f.spawns(12,[0,8]).map(t=>t.length),[12,12],id+' spawns');
  for(const b of plan.bridges)assert(f.berth(2*b.x-26,2*b.z-14,.57),id+' bridge');
  for(const b of plan.blocks){
    const p=f.idx(2*b.x-26,2*b.z-14);
    assert(p>=0&&f.wall[p],id+' cover '+b.kind);
  }
  for(const line of plan.cuts){
    const [x,z]=line[0];
    assert(f.ground(2*x-26,2*z-14)-f.foot(2*x-26,2*z-14)>.18,id+' trench');
  }
}
const river=makeField('arnhem');
assert(!river.open(0,0,.2));
assert(river.see(-4.4,.4,0,4.4,.4,0),'fire crosses water');
const hill=makeField('alamein');
assert(!hill.see(-13.2,1.3,-3.4,-3.3,1.3,-3.4),'ridge blocks fire');
assert(hill.see(-13.2,5.3,-3.4,-3.3,5.3,-3.4),'elevated fire');
console.log('12 张战场，双向部署、寻路、河桥、实体掩体、壕沟和高地通过');

// A fixed camera looking straight down, with the same image format as lock.js.
function blank(){
  const nx=160,nz=100,cell=.01;
  return {live:true,nx,nz,cell,origin:[-.795,-.495],mask:new Uint8Array(nx*nz).fill(1),
    height:new Float32Array(nx*nz),toWorld:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]};
}
const surface=blank(),tank=.05,f=new Field(surface,tank);
const w=360,h=240,K=[200,200,w/2,h/2],pose={p:[0,1,0],q:[-Math.SQRT1_2,0,0,Math.SQRT1_2]};
const C=poseOf(pose.p,pose.q),tracking={C,on:51,px:.7};
function frame(boxes=[],light=0,shift=0){
  const g=new Uint8Array(w*h);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=i+shift;
    const obj=boxes.some(([a,b,c,d])=>x>=a&&x<c&&j>=b&&j<d);
    g[j*w+i]=light+(obj?36:140+Math.round(Math.sin(x*.17)*15+Math.sin(j*.23)*14));
  }
  return {g,w,h};
}
const base=frame(),detector=new LiveCover(surface,tank,{K,pictures:[base,base],views:[pose,pose]});
const left=[162,103,198,137],right=[235,137,271,163],results=[];
let now=0;
function burst(n,scene,track=tracking){
  while(n--){now+=300;detector.observe({K,L:[scene]},track,now,list=>{results.push(list);return true;});}
}
burst(5,frame([],39));
burst(4,frame([],0,12),{...tracking,C:{...C,p:[.06,1,0]}});
burst(5,frame([left]),{...tracking,on:5});
burst(5,frame([[20,17,310,198]]));
burst(2,frame([left]));burst(4,base);
assert.deepEqual(results,[],'transient or invalid camera changes');
burst(5,frame([left]));
assert.equal(results.length,1);
const rows=results[0];assert(rows.length>0);
const B=new SquadBattle(f,{seed:93,human:2,men:[5,5],army:[['ztz99a','zbl08'],['abrams','gepard']],strikes:0});
const u=B.veh[0],q=B.squads[0];
u.x=0;u.z=0;u.path=[[.5,.5]];u.goal=[.5,.5];q.path=[[.2,.5]];
assert(f.berth(0,0,.5));
assert.equal(B.command(1,['cover',rows]),false,'guest cannot change the map');
for(const invalid of [[[-1,0,1,1,99]],[[1,0,1,1,99]],[[0,0,2,3,999]],[[0,0,160,100,80]],[[0,0,3,NaN,80]]])
  assert.equal(B.command(0,['cover',invalid]),false,'invalid live packet');
assert(B.command(0,['cover',rows]));
assert(!f.berth(0,0,.5)&&!f.see(-3,.4,0,3,.4,0),'cover blocks movement and fire');
assert(f.coverSurface().height.some(k=>k>0)&&surface.height.every(h=>h===0));
assert(f.open(u.x,u.z,.3)&&u.path===null&&q.path.length===0,'separate and reroute');
assert(f.route(-4,0,4,0,.5).length>1);
for(let i=0;i<60;i++)B.step(1/60);
burst(6,frame([left,right]));assert(results.at(-1).length>rows.length);
burst(6,frame([right]));assert(results.at(-1).length>0&&results.at(-1).every(r=>r[0]>f.nx/2));
burst(6,base);assert.deepEqual(results.at(-1),[]);
assert(B.command(0,['cover',[]]));
assert(f.berth(0,0,.5)&&f.see(-3,.4,0,3,.4,0)&&f.coverSurface()===surface);
assert(!hill.setCover(rows),'virtual games reject live changes');
console.log('相机合成帧，曝光、位移、遮镜、物件增减、重新寻路和原地图恢复通过');

// A player's order only changes the named recipients. Fire discipline and
// visibility are verified with running simulations, not UI labels.
const flatField=()=>new Field(blank(),tank);
const fire=[];
const test=new SquadBattle(flatField(),{seed:16,human:2,men:[10,5],army:[['ztz99a','ztz99a','zbl08'],['abrams','t90m']],strikes:0,
  emit:(k,e)=>{if(k==='fire')fire.push([e.u.id,e.u.tgt?.id]);}});
const [a,b,c,enemy,other]=test.veh;
const ids=together([a.id,b.id,enemy.id]);
assert(test.command(0,['m',1,1,ids]));
assert.equal(a.order?.kind,'move');assert.equal(b.order?.kind,'move');
assert(!c.order&&!enemy.order);
const original=[a.x,a.z],distance=()=>Math.hypot(a.x-1,a.z-1);
const before=distance();
for(let i=0;i<165;i++)test.step(1/60);
assert(distance()<before-.4&&Math.hypot(a.x-original[0],a.z-original[1])>.4,'move made progress');
assert(!test.command(0,['a',b.id,ids]),'no friendly fire');
for(const [u,x,z] of [[a,-2,-.8],[b,-2,.8],[c,-12,7],[enemy,4,0],[other,2,3]]){
  u.x=x;u.z=z;u.cool=.1;u.v=0;u.a=u.team?Math.PI:0;u.tur=0;
}
assert(test.command(0,['a',enemy.id,ids]));
assert.equal(a.order.target,enemy);assert.equal(b.order.target,enemy);assert.equal(a.path,null);
assert(!c.order&&!enemy.order);
const men=test.squads[0],reserve=test.squads[1];
assert(test.command(0,['m',-.5,2,together(men.men.map(m=>m.id))]));
assert(men.order&&!reserve.order);
assert(test.command(0,['a',enemy.id,together(men.men.map(m=>m.id))]));
assert.equal(men.hunt,enemy);assert(!reserve.hunt);
for(let i=0;i<180;i++)test.step(1/60);
for(const unit of [a,b])assert(fire.some(([id,t])=>id===unit.id&&t===enemy.id),'selected vehicle fired at named target');
console.log('局部指挥，车辆移动、打断移动、步兵班命令、指定目标实弹集火和友军过滤通过');

const keys=Object.keys(EQUIPMENT);
assert.equal(keys.length,19);
for(const k of keys){
  assert(TYPES[k].gun && TYPES[k].hp>0);
  assert.notEqual(TYPES[k].gun,TYPES[EQUIPMENT[k].base].gun);
}
// Fixed-range firing lane. Hold the target still, with no interceptors and
// no return fire. A volley must come from the designated unit and do damage.
for(const type of keys){
  const shots=[];
  const sim=new SquadBattle(flatField(),{seed:222,human:2,men:[0,0],army:[[type],['heavy']],strikes:0,
    emit:(kind,e)=>{
      if(e.u?.team===0 && ['fire','round','launch'].includes(kind))shots.push([kind,e.u.tgt?.id,e.k]);
    }});
  const [unit,target]=sim.veh,{range,gun}=unit.T,distance=(range[0]+range[1])/2;
  for(const u of sim.veh){
    Object.assign(u,{x:(u.team?.5:-.5)*distance,z:0,a:u.team?Math.PI:0,tur:0,v:0,cool:u.team?99:.2,cool2:99,think:0});
  }
  target.hp=10000;target.aps=0;
  assert(sim.command(0,['a',target.id,together([unit.id])]));
  for(let i=0;i<330;i++){
    sim.step(1/60);target.x=distance/2;target.z=0;target.v=0;
    assert(sim.shots.every(p=>[p.x,p.y,p.z,p.vx,p.vy,p.vz].every(Number.isFinite)),type+' projectile');
  }
  const expected={lob:'fire',shell:'fire',round:'round',rocket:'launch',missile:'launch'}[gun.kind];
  const volley=shots.slice(0,gun.n||1);
  assert.equal(volley.length,gun.n||1,type+' volley length');
  assert(volley.every(([event,id,k],i)=>event===expected && id===target.id && (gun.n?i===k:true)),type+' port order');
  assert(target.hp<10000,type+' impact');
}
console.log('逐款射击，十九款装备的主武器齐射数量、发射顺序、弹道和命中伤害通过');

const options={seed:888,human:2,men:[5,5],army:[keys,keys.slice().reverse()],strikes:0};
const [host,peer]=[0,1].map(()=>new SquadBattle(flatField(),options));
for(let n=0;n<1800;n++){
  for(const game of [host,peer]){
    if(n===100)assert(game.command(0,['cover',rows]));
    if(n===400)assert(game.command(0,['cover',[]]));
    if(!game.over)game.step(1/60);
  }
}
assert(host.units.every(u=>[u.x,u.z,u.y,u.hp].every(Number.isFinite)));
const snapshot=game=>game.units.map(u=>[u.type,u.id,u.x,u.z,u.hp,u.alive]);
assert.deepEqual(snapshot(host),snapshot(peer));
console.log('十九款专属装备双方同场，含实物增减的 1800 步双端模拟状态一致');
