// Node 22+. Use live shop prices, real nav grids and the ordinary hit solver.
import assert from 'node:assert/strict';
import {Field} from '../mirror/9/js/field.js';
import {arenaSurface,ARENAS} from '../mirror/9/js/arena.js';
import {SquadBattle} from '../mirror/9/js/squads.js';
import {autoTake,BUDGETS,eligible,forces,worth,checked} from '../mirror/9/js/army.js';
import {EQUIPMENT,NATIONS,nationalGain} from '../mirror/9/js/arsenal.js';
import {take,release} from '../mirror/9/js/control.js';
import {TYPES} from '../mirror/9/js/battle.js';

const nations=Object.keys(NATIONS);
assert.equal(nationalGain('cn'),nationalGain('us'));
for(const k of nations.filter(k=>!['cn','us'].includes(k)))assert(nationalGain(k)<nationalGain('cn'));
assert.equal(nationalGain(''),1);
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
    assert(worth(bag)>=budget-1 && worth(bag)<=budget,tag);
    const roles=keys.map(k=>EQUIPMENT[k]?.role);
    if(domain==='land') {
      assert(keys.some(k=>TYPES[k]?.up||k==='sam'),tag+' AA');
      assert(keys.some(k=>['heavy','segol'].includes(EQUIPMENT[k]?.base||k)),tag+' armor');
      assert(bag.squad,tag+' infantry');
    }else if(domain==='air')assert(roles.includes('intercept')&&roles.includes('escort'),tag);
    else assert(roles.includes('line')&&roles.includes('screen')&&(nation==='de'||roles.includes('carrier')),tag);
  }
}
console.log('国别、费用、自动配兵、联机输入校验通过');

const fields=Object.fromEntries(Object.keys(ARENAS).map(id=>{const s=arenaSurface(id);return [id,new Field(s,s.tank)];}));
function duel(id,a,b,extra={}) {
  return new SquadBattle(fields[id],{seed:345,army:[[a],[b]],men:[0,0],human:2,strikes:0,...extra});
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
  Object.assign(e,{x:3,z:0,a:Math.PI,cool:999,cool2:999,aps:0,flares:0,think:900,hp:1000,max:1000});
  e.mg.cool=999; u.mg.cool=999;
  assert(!take(B,e,0));
  assert(take(B,u,0));
  Object.assign(u.hand,{fire:!alt,alt,gas:.4});
  let damage=0;
  for(let i=0;i<(T.carrier?1500:480);i++) {
    Object.assign(e,{x:3,z:0,y:T.plane?T.alt0:0,a:Math.PI,v:0,vx:0,vy:0,vz:0,aps:0});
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
for(const [k,item] of Object.entries(EQUIPMENT)) {
  if(item.domain==='sea')exercise(k);
  if(item.domain==='air')exercise(k,true);
}
exercise('segol'); exercise('nanchang',true);
console.log('四图双端回放、舰炮、反舰及空空导弹命中、起降、接管与交还通过');
