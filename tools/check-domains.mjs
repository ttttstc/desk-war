import { tactic, SCALES } from '../mirror/9/js/operations.js';
// Node 22+. Use live shop prices, real nav grids and the ordinary hit solver.
import { seaSweep, launchAsm, strike, defend } from '../mirror/9/js/shipwar.js';
import assert from 'node:assert/strict';
import {infantry,roleOf} from '../mirror/9/js/infantry.js';
import {Field} from '../mirror/9/js/field.js';
import {arenaSurface,ARENAS} from '../mirror/9/js/arena.js';
import {SquadBattle} from '../mirror/9/js/squads.js';
import {SHOP,autoTake,BUDGETS,eligible,forces,worth,checked} from '../mirror/9/js/army.js';
import {EQUIPMENT,NATIONS} from '../mirror/9/js/arsenal.js';
import {sweep,lockRange} from '../mirror/9/js/airspace.js';
import {take,release} from '../mirror/9/js/control.js';
import {TYPES} from '../mirror/9/js/battle.js';
import {battlefields} from './battlefields.mjs';

const nations=Object.keys(NATIONS);
assert.equal(nations.length,7);
for(const retired of ['segol','biker','centauro','jammer','mlrs','sau','pickup','rocket','flak']){
  assert(!eligible(retired));
  assert(!checked({a:{[retired]:1},v:[]},50));
}
assert(eligible('f35','air','jp') && eligible('heli','land','gb'));
assert.deepEqual(nations.filter(k=>eligible('mech','land',k)),['cn','us']);
// Infantry sight checks may use a point in the air without a unit profile.
assert.equal(SquadBattle.prototype.eye({air:true, y:1.2}),1.2);
assert.equal(SquadBattle.prototype.eye({man:true, y:0, high:1}),.9);
assert(!checked({a:{j20:1},v:[]},50));
assert(!checked({a:{abrams:1},nation:'cn',v:[]},50));
for(const domain of ['land','sea','air'])for(const nation of ['',...nations])for(const budget of BUDGETS) {
  for(let i=0;i<12;i++){
    let seed=32684+i;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const bag=autoTake(rand,budget,{},true,domain,nation), keys=Object.keys(bag);
    const tag=[nation,domain,budget,JSON.stringify(bag)].join(' ');
    assert(keys.every(k=>eligible(k,domain,nation)),tag);
    // Aircraft are dear: at 50 points a few stay unspent, but never enough for another.
    const spare=domain==='land'?1:domain==='air'&&budget<100?Math.min(...Object.keys(SHOP).filter(k=>eligible(k,domain,nation)).map(k=>SHOP[k].cost))-1:Math.max(2,budget*.04);
    assert(worth(bag)>=budget-spare && worth(bag)<=budget,tag+" "+worth(bag));
    const roles=keys.map(k=>EQUIPMENT[k]?.role);
    if(domain==='land') {
      assert(keys.some(k=>TYPES[k]?.up||roleOf(k)==='sam'),tag+' AA');
      assert(keys.some(k=>['heavy','segol'].includes(EQUIPMENT[k]?.base||k)),tag+' armor');
      assert(keys.some(k=>roleOf(k)==='squad'),tag+' infantry');
    }else if(domain==='air')assert(roles.includes('intercept')&&roles.includes('escort')&&keys.filter(k=>EQUIPMENT[k].role==='awacs').reduce((n,k)=>n+bag[k],0)===Math.max(1,budget/100),tag);
    else {
      // No flat-top without escorts: 50 points do not pay for a supercarrier.
      const decks=Object.keys(SHOP).filter(k=>EQUIPMENT[k]?.role==='carrier' && eligible(k,'sea',nation) && SHOP[k].cost<=budget*.3);
      assert(roles.includes('line')&&roles.includes('screen')&&(!decks.length||roles.includes('carrier')),tag);
    }
  }
}
// The computer matches what the player spent, which is seldom a round number:
// it must not field half a force against 99 points.
for(const domain of ['land','sea','air'])for(const nation of ['',...nations])for(let budget=60;budget<=300;budget+=budget<100?3:7) {
  const bag=autoTake(()=>.37,budget,{},true,domain,nation),spent=worth(bag);
  assert(spent<=budget && spent>=budget*.88,[domain,nation,budget,spent,JSON.stringify(bag)].join(' '));
}
console.log('国别、费用、自动配兵、联机输入校验通过');

const fields=Object.fromEntries(Object.keys(ARENAS).map(id=>{const s=arenaSurface(id);return [id,new Field(s,s.tank)];}));
for(const {id,s,scale} of battlefields(['office']))fields[id]=new Field(s,scale*SCALES.land[1]);
function duel(id,a,b,extra={}) {
  return new SquadBattle(fields[id],{seed:345,army:[[a],[b]],men:[0,0],human:2,strikes:0,...extra});
}
// A flag changes nothing: the same equipment is equally strong for everybody.
for(const [id,k] of [['living','f22'],['tub','burke']])for(const flag of nations) {
  const [a,b]=duel(id,k,k,{nations:[flag,''],operations:true}).veh;
  assert(a.hp===b.hp && a.max===b.max && a.pow===b.pow,flag+' '+k);
}
// Mixed crews retain their own national kit.
{
  const keys=Object.keys(infantry);
  const A=Object.fromEntries(keys.map(k=>[k,1]));
  const f=forces(A,[{k:'squad_jp',n:4,id:13}]);
  const options=Object.fromEntries(['men','pilots','sams','mortars','snipers','crews'].map(k=>[k,[f[k],undefined]]));
  const B=duel('living','ztz99a','abrams',{...options,vets:f.vets});
  const mixed=B.roster(0).filter(p=>infantry[p.k]);
  assert.equal(mixed.length,keys.length+1);
  for(const k of keys){
    const crew=mixed.find(p=>p.k===k);
    assert(crew?.L.every(u=>u.nation===infantry[k].country),k);
    assert.equal(crew.L.length,roleOf(k)==='squad'?5:1);
    assert.deepEqual(nations.filter(n=>eligible(k,'land',n)),[infantry[k].country]);
  }
  assert.equal(B.report(0).find(p=>p.id===13)?.k,'squad_jp');
  assert.equal(mixed.find(p=>p.k==='squad').L[0].hp,mixed.find(p=>p.k==='squad_fr').L[0].hp);
}
for (const id of Object.keys(ARENAS)) {
  const domain=fields[id].surface.domain;
  const simulate=()=>{
    const army=['cn','us'].map(c=>forces(autoTake(()=>.2,50,{},true,domain,c)).army);
    const B=duel(id,'','',{army,nations:['cn','us']});
    const snap=[];
    for(let i=0;i<1800;i++){
      B.step(1/60);
      if(i%30===0)for(const u of B.units)if(u.alive) {
        assert(Number.isFinite(u.x+u.z+u.y+u.hp+u.a),id+' '+u.type);
        const b=B.f.bounds;
        assert(u.x>=b.minx && u.x<=b.maxx && u.z>=b.minz && u.z<=b.maxz,id+' bounds');
        snap.push([u.x,u.y,u.z,u.a,u.hp,u.kills]);
      }
    }
    return snap;
  };
  assert.deepEqual(simulate(),simulate(),id+' deterministic');
}

// Direct fire must generate real rounds, not just flash the HUD. Park a target
// without a return salvo so different models can be tested on the same bearing.
function exercise(type,alt=false) {
  const T=TYPES[type], id=T.ship?'tub':'living', events=[];
  const B=duel(id,type,T.ship?'burke':T.plane?'j20':'heavy',{emit:(k,e)=>events.push(k)});
  const [u,e]=B.veh;
  Object.assign(u,{x:-3,z:0,a:0,cool:0,cool2:0});
  const far=T.carrier?26:3;
  Object.assign(e,{x:far,z:0,a:Math.PI,cells:[],cool:999,cool2:999,aps:0,flares:0,think:900,hp:1000,max:1000});
  e.mg.cool=999; u.mg.cool=999;
  assert(!take(B,e,0));
  assert(take(B,u,0));
  Object.assign(u.hand,{fire:!alt,alt,gas:.4});
  let damage=0;
  for(let i=0;i<(T.carrier?3000:480);i++) {
    Object.assign(e,{x:far,z:0,y:T.plane?T.alt0:0,a:Math.PI,v:0,vx:0,vy:0,vz:0,aps:0});
    B.step(1/60);
    damage=Math.max(damage,1000-e.hp);
    if(T.carrier && events.includes('land') || !T.carrier && damage>0)break;
  }
  if(T.carrier) assert(events.includes('jet')&&events.includes('land'),type+' return');
  assert(damage>0,type+' impact '+events.slice(0,8));
  assert(u.x> -3,type+' motion');
  if(T.plane && alt)assert(u.racks<T.racks && events.includes('launch'),type+' missile');
  release(B);assert(!B.driver&&!u.hand);
}
// Stealth shortens radar range and radar locks, but not a heat seeker's.
{
  const at=(type,x)=>{const B=duel('living','j16',type);Object.assign(B.veh[0],{x:-x/2,z:0});Object.assign(B.veh[1],{x:x/2,z:0});sweep(B);return B.veh;};
  const [u,plain]=at('f16c',52), [,hidden]=at('f22',52), [,near]=at('f22',30);
  assert(plain.tracked && !hidden.tracked && near.tracked);
  assert(lockRange(u,near)<lockRange(u,plain)*.7);
  const dog=u.T.arms.find(a=>a.family==='dog');
  assert.equal(lockRange(u,near,dog),lockRange(u,plain,dog));
}
for(const [k,item] of Object.entries(EQUIPMENT)) {
  if(item.domain==='sea')exercise(k);
  if(item.role==='awacs') {
    const B=duel('living',k,'f16c',{army:[[k,'j10'],['f16c']]});
    const [u,friend,e]=B.veh;
    Object.assign(u,{x:-34,z:0});
    Object.assign(friend,{x:-14,z:0});
    Object.assign(e,{x:62,z:0});
    sweep(B);
    assert(e.linked && e.tracked && lockRange(friend,e)>lockRange(friend,{}),k+' relay');
    assert(take(B,u,0));
    u.hand.fire=true;
    B.step(1/60);
    assert(u.scanUntil>B.t && !B.shots.length && !B.canHit(u,e),k+' scan');
    u.alive=false;B.nextSweep=0;B.step(1/60);
    assert(!e.linked && !e.tracked && lockRange(friend,e)===lockRange(friend,{}),k+' lost link');
  } else if(item.domain==='air')exercise(k,true);
}
exercise('segol'); exercise('nanchang',true);
{
  const B=duel('pool','fujian','burke'),[u]=B.veh;
  assert(take(B,u,0));
  u.hand.swap=1;
  for(let i=0;i<6;i++) B.step(1/60);
  assert.equal(u.wing,'j15t');
  u.hand.swap=-1;B.step(1/60);
  assert.equal(u.wing,'j35');
}
{
  const B=duel('living','j20','f22'),[u]=B.veh;
  assert(take(B,u,0));
  const move=(climb,n)=>{u.hand.climb=climb;for(let i=0;i<n;i++)B.step(1/60);};
  move(1,22);const up=u.hand.pitch;
  move(0,22);assert(up>.25 && u.g>.1 && u.hand.pitch===up);
  move(-1,48);assert(u.hand.pitch<-.25);
  u.hand.level=true;move(0,1);assert.equal(u.hand.pitch,0);
}
console.log('八图双端回放、舰炮、反舰及空空导弹命中、起降、接管与交还通过');

// Same shot and initial heading. Turning across the approach at speed can
// force an overshoot. Neither the boost input nor the turn grants immunity.
function evade(boost, turn) {
  const B=duel('living','j20','f22',{seed:87});
  const [u,e]=B.veh;
  Object.assign(u,{x:0,z:0,a:Math.PI*.6,cool:999,cool2:999,side:1});
  Object.assign(e,{x:-25,z:0,a:0,cool:999,cool2:999,think:999,side:1});
  assert(take(B,u,0));
  B.missile(e,e.T.alt,u,.22);
  const m=B.shots[0];
  u.hand.boost=boost;
  for(let i=0;i<300 && B.shots.includes(m);i++) {
    u.hand.turn=turn && B.t<1.7?1:0;
    B.step(1/60);
  }
  assert(!B.shots.includes(m));
  return [u.hp<u.max,!!m.lost,u.flares,u.x,u.z];
}
for(const [boost,turn] of [[false,false],[false,true],[true,false],[true,true]]) {
  const replay=evade(boost,turn);
  assert.deepEqual(replay,evade(boost,turn));
  assert.deepEqual(replay.slice(0,3),[!(boost&&turn),boost&&turn,TYPES.j20.flares]);
}
{
  const B=duel('balcony','j20','f22'),[u]=B.veh;
  assert(take(B,u,0));
  const run=frames=>{for(let i=0;i<frames;i++)B.step(1/60);};
  u.hand.boost=true;
  run(60);
  assert(u.boosting && u.v>u.T.speed*1.8 && u.reserve<.8 && u.reserve>.7);
  const reserve=u.reserve;
  release(B);
  assert(!u.boosting && take(B,u,0) && u.reserve===reserve);
  u.hand.boost=true;
  run(190);
  assert(u.cooling && !u.boosting && u.reserve<.04);
  u.hand.boost=false;
  u.hand.gas=-1;
  run(65);
  assert(u.cooling && u.v<u.T.speed*.75);
  run(125);
  assert(!u.cooling && u.reserve>.25);
  u.hand.boost=true;
  u.hand.gas=0;
  run(4);
  assert(u.boosting);
  release(B);
  const balance=u.reserve;
  run(18);
  assert(u.reserve>balance && !u.boosting);
}
// Thrust also shakes off the radar before anything is launched.
{
  const hold=boost=>{
    const B=duel('living','j20','f22',{seed:87}),[u,e]=B.veh;
    Object.assign(u,{x:0,z:0,a:Math.PI/2,cool:999,cool2:999});
    Object.assign(e,{x:-27,z:0,a:0,cool:999,cool2:999,racks:8});
    assert(take(B,u,0));u.hand.boost=boost;
    let most=0;
    for(let i=0;i<150;i++){e.a=Math.atan2(u.z-e.z,u.x-e.x);e.mark=e.tgt=u;e.cool2=999;B.step(1/60);if(i>60)most=Math.max(most,e.acquired);}
    return most;
  };
  assert(hold(false)>.8 && hold(true)<.2,'radar hold '+hold(false)+' '+hold(true));
}
console.log('加力、减速、交还、储量恢复及相同来袭角度下的机动摆脱通过');

// A combat patrol must fire from outside visual range, then separate.
for (const id of ['living','balcony']) {
  let first, guns=0, closest=Infinity;
  const army=['cn','us'].map(c=>forces(autoTake(()=>.2,50,{},true,'air',c)).army);
  const B=duel(id,'','',{army,emit:(k,e)=>{
    if(k==='launch' && e.missile && !first) {
      const t=B.shots.at(-1).tgt;
      first=[B.t,Math.hypot(e.x-t.x,e.z-t.z)];
    }
  }});
  for(let i=0;i<60*60 && !B.over;i++) {
    B.step(1/60);
    if(B.shots.some(s=>s.kind==='round')) guns++;
    for(const u of B.alive(0))for(const t of B.alive(1))
      closest=Math.min(closest,Math.hypot(u.x-t.x,u.z-t.z));
  }
  assert(first && first[0]>12 && first[1]>25 && !guns && closest>4,id+' intercept '+first+' closest '+closest);
}
for(const id of ['tub','sink']) {
  const B=duel(id,'yueyang','burke'), [u,t]=B.veh;
  Object.assign(u,{x:-10,z:0,a:0,cool:999,cool2:0});
  Object.assign(t,{x:10,z:0,a:Math.PI,think:999,cool:999,cool2:999});
  u.emit=true;assert(take(B,u,0));u.hand.alt=true;B.step(1/60);
  B.step(1/60); B.step(1/60);
  assert(B.shots.some(s=>s.vls && s.vy>3),id+' independent launch');
  B.shots.length=0;u.hand.alt=false;u.hand.fire=true;
  t.x=-1; t.tubeCD=999; t.aps=5;
  for(let i=0;i<270;i++)B.step(1/60);
  assert(t.hp<t.max && t.aps===5 && u.tubeCD>0,id+' torpedo');
}
// A ship cannot fill empty launch cells by swapping weapons or waiting.
{
  const B=duel('pool','burke','ford'),[u,t]=B.veh;
  assert(t.T.sams.length===1 && !t.T.arms && t.T.deck===8 && t.wingAmmo===72);
  assert(u.tubes===6 && u.T.torpedo.reload>=40);
  u.tubes=0;u.cool2=u.racks=0;u.cells.fill(0);
  for(const s of u.stores)s.racks=s.cool=0;
  t.tracked=true;
  for(let i=0;i<100;i++){
    B.t++;strike(B,u,t,1);defend(B,1);
    assert.equal(u.racks,0);
  }
  assert(!B.shots.length && !u.cells.some(Boolean) && !u.tubes);
}
// A screening ship cannot see the target, but its larger escort can.
// Formerly the escort switched off after every successful sweep.
{
  const B=duel('pool','yueyang','burke',{army:[['yueyang','nanchang'],['burke']]});
  for(const u of B.veh)Object.assign(u,{x:u.team?30:-30,z:0});
  const t=B.veh.find(u=>u.team);
  for(let i=0;i<80;i++){
    B.t=31+i*.25;defend(B,.25);seaSweep(B);
    assert(t.tracked && !t.faint,'radar contact flickered');
  }
}
// A radar is heard beyond its own reach. A silent ship stays off the plot.
{
  const plot=(emit,gap)=>{
    const B=duel('pool','nanchang','burke'),[u,t]=B.veh;
    Object.assign(u,{x:-gap/2,z:0,a:0});Object.assign(t,{x:gap/2,z:0,a:Math.PI});
    B.t=1;u.emit=emit[0];t.emit=emit[1];B.nextSweep=0;seaSweep(B);
    return [!!t.tracked&&!t.faint,!!t.faint,!!u.tracked&&!u.faint,!!u.faint];
  };
  assert.deepEqual(plot([false,false],50),[false,false,false,false]);
  assert.deepEqual(plot([true,false],50),[true,false,false,true]);
  assert.deepEqual(plot([false,true],90),[false,true,false,false]);
  assert.deepEqual(plot([false,false],15),[true,false,true,false]);
}
// Layered defence stops a pair of sea skimmers more often than not, and a
// saturating salvo gets through. Decoys pull some of the rest away.
{
  const leak=(n,ready=true)=>{
    let hits=0,shot=0;
    for(let seed=1;seed<=24;seed++) {
      const B=duel('pool','nanchang','burke',{seed,emit:(k,e)=>{if(k==='impact'&&e.on==='unit'&&e.kind==='missile')hits++;}}),[u,t]=B.veh;
      Object.assign(u,{x:-24,z:0,a:0,cool:999,cool2:999,think:999});
      Object.assign(t,{x:24,z:0,a:Math.PI/2,think:999,cool:999,cool2:999,tubeCD:999,hp:5000,max:5000});
      if(!ready){t.cells.fill(0);t.aps=0;t.flares=0;}
      u.stores.forEach(s=>s.cool=999);t.stores.forEach(s=>s.cool=999);
      for(let k=0;k<n;k++)launchAsm(B,u,t,{...u.T.arms[0],n},k);
      for(let i=0;i<60*16&&B.shots.some(s=>s.asm);i++){t.v=0;B.step(1/60);}
      shot+=n;
    }
    return hits/shot;
  };
  const open=leak(2,false),pair=leak(2),wave=leak(12);
  assert(open>.75,'undefended '+open);
  assert(pair<.4,'pair '+pair);
  assert(wave>pair+.12 && wave<.85,'saturation '+pair+' '+wave);
  console.log('海上探测、静默、分层防空：双发突防 '+Math.round(100*pair)+'%，十二发齐射 '+Math.round(100*wave)+'%');
}
// Floats stand higher than a mast. A sea skimmer climbs over the duck.
{
  const s=arenaSurface('tub'),f=new Field(s,s.tank*SCALES.sea[1]),b=f.bounds;
  const B=new SquadBattle(f,{seed:4,army:[['nanchang'],['burke']],men:[0,0]}),[u,t]=B.veh;
  let top=[0,0,0];
  for(let x=b.minx;x<b.maxx;x+=.7)for(let z=b.minz;z<b.maxz;z+=.7)if(f.solid(x,z)>top[0])top=[f.solid(x,z),x,z];
  assert(top[0]>5,'a tall float');
  const side=top[1]>0?-1:1;
  Object.assign(u,{x:top[1]-side*30,z:top[2],cool2:999});
  Object.assign(t,{x:top[1]+side*14,z:top[2],a:0,cool2:999,cells:[],aps:0,flares:0,hp:9000,max:9000});
  for(const q of [u,t]){q.think=999;q.stores.forEach(s=>s.cool=999);}
  const hp=t.hp;
  launchAsm(B,u,t,{...u.T.arms[0],n:1},0);
  for(let i=0;i<60*20&&B.shots.some(s=>s.asm);i++){t.v=0;B.step(1/60);}
  assert(t.hp<hp,'missile stopped by a float');
}
// Capturing all three posts must not grant combat bonuses.
{
  const run=owner=>{
    const B=duel('office','ztz99a','abrams',{operations:true}),[u,t]=B.veh;
    assert.equal(B.ops.zones.length,3);
    const [a,b,c]=B.ops.zones,gap=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z)-p.r-q.r;
    assert(gap(a,b)>a.r && gap(b,c)>a.r,'places apart');
    Object.assign(u,{x:-60,z:0,think:999,cool:50,hp:u.max/2});Object.assign(t,{x:60,z:0,think:999,cool:50});
    for(const z of B.ops.zones){z.owner=owner;z.progress=owner<0?0:owner===0?1:-1;}
    for(let i=0;i<60*4;i++){u.v=t.v=0;B.step(1/60);}
    return {hp:u.hp/u.max,cool:u.cool,marked:t.spotted>B.t,other:t.cool};
  };
  const none=run(-1),own=run(0);
  assert.equal(none.hp,.5);assert.equal(none.marked,false);
  assert.deepEqual(own,none,'no healing, faster reload or automatic spotting for side 0');
  assert.deepEqual(run(1),none,'no bonus for side 1');
  for(const pair of [['living','f22','j20'],['pool','burke','kunming']]){
    const o=duel(...pair,{operations:true}).ops;
    assert(!o.zones.length && !o.win,'nobody takes a place at sea or in the air');
  }
}
// Flags: raised by presence, frozen while disputed, kept when left alone, and
// lowered before the other side's goes up. All three, held long enough, win.
{
  const B=duel('office','ztz99a','abrams',{operations:true}),[u,t]=B.veh,o=B.ops,[a,b,c]=o.zones;
  const run=s=>{for(let i=0;i<s*60&&!B.over;i++){u.v=t.v=0;for(const q of [u,t]){q.think=q.cool=q.cool2=999;q.order=null;q.x=q.at.x;q.z=q.at.z;q.hp=q.max;}o.press=1e9;B.hurtT=B.t;B.step(1/60);}};
  const away={x:u.x,z:u.z},far={x:t.x,z:t.z};
  u.at=a;t.at=far;run(4);assert(a.owner===-1 && a.progress>.3,'half way up');
  run(5);assert.equal(a.owner,0);
  u.at=away;run(20);assert(a.owner===0 && a.progress===1,'the flag stays');
  t.at=a;u.at={x:a.x+1,z:a.z};run(6);assert(a.owner===0 && a.progress===1 && a.contested,'disputed');
  u.at=away;run(9);assert(a.owner===-1 && a.progress<=0,'lowered first');run(9);assert.equal(a.owner,1);
  t.at=far;for(const z of o.zones)Object.assign(z,{owner:0,progress:1});
  run(20);assert(o.win.team===0 && o.win.t>38 && o.win.t<41,'counting');
  t.at=b;const held=o.win.t;run(3);assert(o.win.rate===1 && o.win.t>held+2 && o.win.t<held+4,'two still count');
  run(7);assert(b.owner===-1 && o.win.team===0 && o.win.t>held+9,'majority persists');
  t.at=far;Object.assign(b,{owner:0,progress:1});run(o.win.need+2);
  assert(B.over?.winner===0 && o.reason==='控制优势达标','three places win');
  // Nobody comes back: neither ships nor aircraft.
  const A=duel('living','f22','j20',{operations:true});A.veh[1].hp=0;A.damage(A.veh[1],1e6,A.veh[0],1,0,'missile');
  for(let i=0;i<60&&!A.over;i++)A.step(1/60);
  assert(A.over?.winner===0 && A.units.length===2,'no spare aircraft');
}
// Ship countermeasures stay available after the team decoy is removed.
{
  const B=duel('pool','fujian','burke',{operations:true}),[u,e]=B.veh;
  const jet={id:9001,alive:true,team:0,carrier:u,x:0,y:2,z:0,hp:84};
  B.shots.push({kind:'missile',sam:1,team:1,by:e,tgt:jet,x:1,y:2,z:0});
  assert.equal(tactic(B,0,'decoy'),false);
  B.shots.length=0;u.flares=0;
  launchAsm(B,e,u,e.T.arms[0],0);Object.assign(B.shots[0],{x:u.x+9,z:u.z});
  assert(!tactic(B,0,'decoy'));u.flares=1;B.decoy(u);assert(u.flares===0 && B.flares.length>0,'ship countermeasures');
}
console.log('远距交战、舰炮装填期间垂直发射、直航鱼雷通过');
