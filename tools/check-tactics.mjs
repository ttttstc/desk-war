// Offline rules regression. Run with Node 22+ before packaging mirror/.
import {strict as assert} from 'node:assert';
import {CAMPAIGNS,layout} from '../mirror/9/js/campaigns.js';
import {campaignSurface} from '../mirror/9/js/terrain.js';
import {Field} from '../mirror/9/js/field.js';
import {SquadBattle} from '../mirror/9/js/squads.js';
import {together,TYPES} from '../mirror/9/js/battle.js';
import {EQUIPMENT} from '../mirror/9/js/arsenal.js';
import {LiveCover} from '../mirror/9/js/live-cover.js';
import {poseOf} from '../mirror/9/js/lock.js';

const makeField=id=>{const s=campaignSurface(layout(id));return new Field(s,s.tank);};
assert.equal(new Set(CAMPAIGNS.map(m=>m.id)).size,16);
for(const {id} of CAMPAIGNS){
  const plan=layout(id), f=makeField(id), k=2*plan.zoom, at=(x,z)=>[k*(x-13),k*(z-7)];
  const start=f.nearestOpen(-11*k,0,.5),end=f.nearestOpen(11*k,0,.5);
  assert(start[0]<-9*k && end[0]>9*k,id+' disconnected');
  const dest=f.idx(...end);
  assert.deepEqual(f.route(...start,...end,.5).at(-1),[f.cx(dest),f.cz(dest)],id+' route');
  assert.deepEqual(f.spawns(12,[0,8]).map(t=>t.length),[12,12],id+' spawns');
  for(const b of plan.bridges)assert(f.berth(...at(b.x,b.z),.57),id+' bridge');
  for(const b of plan.blocks){
    const p=f.idx(...at(b.x,b.z));
    assert(p>=0&&f.wall[p],id+' cover '+b.kind);
  }
  for(const line of plan.cuts){
    const [x,z]=line[0];
    assert(f.ground(...at(x,z))-f.foot(...at(x,z))>.18,id+' trench');
  }
  for(const b of plan.brush){assert.equal(f.kind(...at(b.x,b.z)),2,id+' brush '+b.x);assert(f.open(...at(b.x,b.z),.2),id+' brush shut '+b.x);}
  for(const b of plan.fords)assert(f.kind(...at(b.x,b.z))===3&&f.berth(...at(b.x,b.z),.4),id+' ford');
}
const river=makeField('arnhem');
assert(!river.open(0,0,.2));
assert(river.see(-4.4,.4,0,4.4,.4,0),'fire crosses water');
const hill=makeField('alamein');
assert(!hill.see(-19.8,1.95,-5.1,-4.95,1.95,-5.1),'ridge blocks fire');
assert(hill.see(-19.8,7.95,-5.1,-4.95,7.95,-5.1),'elevated fire');
console.log('16 张战场，双向部署、寻路、河桥、实体掩体、壕沟和高地通过');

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

// Hold and advance, for vehicles and for squads.
{
  const G=new SquadBattle(flatField(),{seed:5,human:2,men:[5,0],army:[['ztz99a','abrams'],['t90m']],strikes:0});
  const [u,v,foe]=G.veh,q=G.squads[0];
  const set=(w,x,z)=>Object.assign(w,{x,z,v:0,vx:0,vz:0,a:w.team?Math.PI:0,tur:0,cool:.2,cool2:99,path:null,goal:null});
  set(u,-4,0);set(v,-4,3);set(foe,14,0);foe.hp=foe.max=1e5;
  assert(G.command(0,['h',together([u.id,...q.men.map(m=>m.id)])]));
  assert(!G.command(0,['h',together([foe.id])]),'hold ignores the enemy');
  assert.equal(u.order.kind,'hold');assert(q.order.stay);
  const p0=[u.x,u.z];
  for(let i=0;i<900;i++)G.step(1/60);
  assert(Math.hypot(u.x-p0[0],u.z-p0[1])<1,'holding vehicle stays');assert.equal(u.order.kind,'hold');
  assert(q.order?.stay,'holding squad stays');
  // the other one advances past a target in range: it halts to fight and keeps its destination
  set(v,-3,-1);set(foe,3,-1);foe.order={kind:'hold',t:0};foe.cool=foe.cool2=1e9;foe.T={...foe.T,speed:0};
  assert(G.command(0,['g',6.5,-3,together([v.id])]));
  let fought=false;for(let i=0;i<360;i++){const hp=foe.hp;G.step(1/60);fought||=foe.hp<hp&&!v.path;}
  assert(fought&&v.order?.adv,'halts and fires on the advance');
  for(let i=0;i<900&&v.order;i++){foe.x=-15;foe.z=7;G.step(1/60);}
  assert(Math.hypot(v.x-6.5,v.z+3)<1.6,'then goes on');
  // and both are given back to themselves
  assert(!G.command(0,['f',together([foe.id])]),'as you see fit ignores the enemy');
  assert(G.command(0,['f',together([u.id,...q.men.map(m=>m.id)])]));
  assert.equal(u.order,null);assert(!q.order?.stay,'squad is free again');
  set(u,-4,0);set(foe,14,0);foe.hp=foe.max;const w0=[u.x,u.z];for(let i=0;i<900;i++)G.step(1/60);
  assert(Math.hypot(u.x-w0[0],u.z-w0[1])>1,'a vehicle left to itself looks for the enemy');
}
console.log('坚守、推进与自主，车辆和步兵班通过');

// What the land is worth: undergrowth hides, a shot gives away, height reaches farther and hits harder.
{
  const plan=layout('kursk'),field=makeField('kursk'),k=2*plan.zoom;
  const G=new SquadBattle(field,{seed:9,human:2,men:[0,0],army:[['ztz99a'],['abrams']],strikes:0});
  const [u,e]=G.veh,b=plan.brush[0];
  Object.assign(e,{x:k*(b.x-13),z:k*(b.z-7)});e.y=field.ground(e.x,e.z);
  Object.assign(u,{x:e.x+7,z:e.z});u.y=field.ground(u.x,u.z);
  assert(G.veiled(u,e));e.loud=G.t+1;assert(!G.veiled(u,e),'a shot gives it away');e.loud=0;
  u.x=e.x+3;assert(!G.veiled(u,e),'seen from close by');
  const hit=dy=>{u.y=e.y+dy;const hp=e.hp=e.max;G.damage(e,10,u,1,0,'shell');return hp-e.hp;};
  assert(hit(2)>hit(0)*1.24&&hit(-2)===hit(0),'high ground');
}
console.log('林草隐蔽、开火暴露和高地增益通过');

// A 35-unit/s tracer covers more than two nav cells in a single tick.
// Cover must win even when the next target is reached in that same tick.
function firingRange(friend='ztz99a', foes=['ajax'], men=0, wall=false) {
  const s={...blank(),table:'office'};
  const f=new Field(s,tank);
  if(wall)for(let z=-1;z<1;z+=.1)f.h[f.idx(.05,z)]=1.2;
  const game=new SquadBattle(f,{seed:100,human:2,men:[0,men],army:[[friend],foes],strikes:0});
  for(const u of game.units)Object.assign(u,{x:u.team?1:-2,z:0,y:u.air?1.7:0,
    a:u.team?Math.PI:0,tur:0,v:0,cool:0,cool2:0,think:0,aps:0});
  game.hash();
  return game;
}
for(const wall of [false,true]){
  const g=firingRange('ztz99a',['ajax'],5,wall),[by,t]=g.veh,m=g.men[0];
  t.x=.73;
  Object.assign(m,{x:.47,z:.25});
  g.shots.push({x:-.21,y:g.mid(t),z:0,vx:35,vy:0,vz:0,kind:'round',life:2,dmg:10,splash:0,team:0,by,g:0});
  g.fly_shots(1/60);
  assert.equal(t.hp<t.max,!wall,'fast projectile vs cover');
  const hp=t.hp;
  g.splash(-.26,.16,0,1.65,20,by,0,null);
  assert.equal(t.hp<hp,!wall,'blast vs covered vehicle');
  assert.equal(m.hp<m.max,!wall,'blast vs covered soldier');
}
for(const wave of [false,true]){
  const g=firingRange('ztz99a',['ajax'],5),m=g.men[0];
  g.splash(m.x,3,m.z,1,50,g.veh[0],0,null,wave);
  assert.equal(m.hp,m.max,'airburst above a squad');
  g.splash(m.x,.08,m.z,1,50,g.veh[0],0,null,wave);
  assert(!m.alive,'ground explosion at point blank');
}
{
  const g=firingRange('ztz99a',['abrams']),[by,t]=g.veh;
  const loss=(dx,dz)=>{t.hp=t.max;g.damage(t,30,by,dx,dz,'shell');return t.max-t.hp;};
  assert(loss(1,0)<loss(0,1)&&loss(0,1)<loss(-1,0),'front, side and rear armour');
}
console.log('同帧掩体碰撞、隔墙爆炸、空爆高度与正侧后装甲通过');

{
  const g=firingRange('mshorad',['ajax','gj11']);
  const u=g.veh[0], air=g.veh.find(v=>v.air), tank=g.veh.find(v=>v.type==='ajax');
  Object.assign(tank,{x:1,z:1});air.x=4;
  g.brain(u);
  assert.equal(u.tgt,air,'AA covers the formation even with a closer vehicle');
  assert(g.command(0,['a',tank.id,together([u.id])]));
  g.brain(u);
  assert.equal(u.tgt,tank,'explicit focus fire overrides automatic AA priority');
  tank.z=0;tank.x=6;air.z=3;u.a=u.tur=0;
  g.gunner(u,1/60);
  assert(!u.beam,'outside the ground engagement envelope');
  tank.z=3;air.z=0;air.x=6;u.tgt=air;
  g.gunner(u,1/60);
  assert(u.beam,'can engage an aircraft at the same distance');
  g.beam(u,1/60);
  assert(air.hp<air.max,'beam connected');
  air.alive=false;g.beam(u,1/60);
  assert.equal(u.beam,null,'beam off when target is gone');
}
{
  const g=firingRange('krasukha',['gj11','heli']);
  const jam=g.veh[0],drone=g.veh.find(v=>v.type==='gj11'),heli=g.veh.find(v=>v.type==='heli');
  assert.equal(jam.T.gun.kind,'none');
  drone.x=jam.x+jam.T.jam+.1;g.jams();
  assert(!drone.blind,'outside interference radius');
  drone.x=jam.x+jam.T.jam-.1;
  g.shoot(drone,drone.T.gun,jam);
  g.queue.shift().f();
  g.jams();
  assert(drone.blind>g.t&&!heli.blind,'interference only affects drones');
  g.queue.shift().f();
  assert.equal(g.shots.length,1,'no second guided release after losing lock');
}
for(const k of ['phl191','himars']){
  const g=firingRange(k,['ajax','t90m']),[u,t,other]=g.veh;
  const min=u.T.gun.standoff;
  u.tgt=t;t.x=u.x+min-.1;other.x=u.x+8;
  g.gunner(u,1/60);
  assert.equal(g.queue.length,0,k+' minimum range');
  g.brain(u);assert.equal(u.tgt,other,k+' prefer a valid firing solution');
  g.gunner(u,1/60);
  assert.equal(g.queue.length,u.T.gun.n);
  u.tgt=t;g.queue.shift().f();
  assert(g.shots[0].vx>0,k+' stays on its original salvo');
  other.x=t.x;g.queue.shift().f();
  assert.equal(g.shots.length,1,k+' cease fire inside the minimum range');
}
{
  const g=firingRange('t90m'),[u,t]=g.veh;u.tgt=t;
  g.gunner(u,1/60);
  assert.deepEqual(g.shots.map(s=>s.kind),['missile']);
  assert(u.cool>0 && u.cool2>u.cool && g.queue.length===0,'one tube, one reload');
  u.cool=0;g.gunner(u,1/60);
  assert.deepEqual(g.shots.map(s=>s.kind),['missile','shell']);
}
console.log('防空优先与手动集火、电子干扰、火箭炮最短射程及共用炮管通过');

// In the Ardennes, two vehicles at the same junction must search
// different sectors after the last visible opponent takes cover.
{
  const g=new SquadBattle(makeField('ardennes'),{seed:131,human:2,men:[0,0],
    army:[['challenger','skyranger'],['ztz100']],strikes:0});
  g.combing=[true,false];
  const [a,b]=[0,1].map(()=>g.unseen(0,0,0,.5));
  assert(Math.hypot(a[0]-b[0],a[1]-b[1])>=4,'spread out to search');
}

// Search the last exposed position once, even if the sniper has since moved.
{
  const g=new SquadBattle(makeField('cassino'),{seed:131,human:2,men:[0,0],
    snipers:[0,1],army:[['challenger'],[]],strikes:0});
  const m=g.men[0],{x,z}=m;
  m.hid=false;
  g.combs(1);
  m.hid=true;
  m.x+=10;
  g.combs(1);
  const p=g.unseen(0,0,0,.3);
  assert(p && Math.hypot(p[0]-x,p[1]-z)<2,'search last exposed position');
  assert.equal(m.lastSeen,null);
}

const keys=Object.keys(EQUIPMENT);
assert(keys.length>=19);
for(const k of keys){
  assert(TYPES[k].gun && TYPES[k].hp>0);
  assert.notEqual(TYPES[k].gun,TYPES[EQUIPMENT[k].base].gun);
}
// Fixed-range firing lane. Hold the target still, with no interceptors and
// no return fire. A volley must come from the designated unit and do damage.
for(const type of keys){if(TYPES[type].gun.kind==='none')continue;
  const shots=[];
  const sim=new SquadBattle(flatField(),{seed:222,human:2,men:[0,0],army:[[type],['heavy']],strikes:0,
    emit:(kind,e)=>{
      if(e.u?.team===0 && ['fire','round','launch','beam'].includes(kind))shots.push([kind,e.u.tgt?.id,e.k]);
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
  const expected={lob:'fire',shell:'fire',round:'round',rocket:'launch',missile:'launch',beam:'beam'}[gun.kind];
  const volley=shots.slice(0,gun.n||1);
  assert.equal(volley.length,gun.n||1,type+' volley length');
  assert(volley.every(([event,id,k],i)=>event===expected && id===target.id && (gun.n?i===k:true)),type+' port order');
  assert(target.hp<10000,type+' impact');
}
console.log('逐款射击，'+keys.length+' 款装备的主武器齐射数量、发射顺序、弹道和命中伤害通过');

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
console.log(keys.length+' 款专属装备双方同场，含实物增减的 1800 步双端模拟状态一致');
