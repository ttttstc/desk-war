import assert from 'node:assert/strict'
import {battlefields} from './battlefields.mjs';
import {together} from '../mirror/9/js/battle.js';
import {SquadBattle} from '../mirror/9/js/squads.js';
import {eligible,forces} from '../mirror/9/js/army.js';
import {Field} from '../mirror/9/js/field.js';
import {CHAPTERS} from '../mirror/9/js/campaign.js'
import {SCALES} from '../mirror/9/js/operations.js'
function play(c,seed=19,scale=1,resume=0){
 const [{s,scale:base}]=battlefields([c.map]),d=s.domain||'land';
 for(const [nation,bag] of [[c.side,c.army],[c.rival,c.enemy]])for(const k in bag)assert(eligible(k,d,nation),k)
 const [a,b]=[forces(c.army,[],c.side),forces(c.enemy,[],c.rival)],args=Object.fromEntries(Object.keys(a).map(k=>[k,[a[k],b[k]]]));
 const f=new Field(s,base*SCALES[d][scale]);
 const B=new SquadBattle(f,{...args,operations:true,mission:{...c,resume},nations:[c.side,c.rival],vets:[],seed,human:0,viewer:[0,9]});
 const o=B.ops;
 assert.equal(o.stage,resume)
 assert(B.command(0,['tactic','scan']))
 assert(!B.command(0,['tactic','scan']))
 for(const p of c.phases)if(p.unit)assert(B.veh.some(u=>u.type===p.unit && u.team===Number(p.kind==='hunt')),c.id+' '+p.unit)
 for(const z of o.zones)assert(d==='air'||f.berth(z.x,z.z,.56),c.id+' blocked zone')
 for(let i=0;i<60*(o.limit+2)&&!B.over;i++){
   if(i%180===0){
    const p=c.phases[o.stage],ids=B.units.filter(u=>u.team===0 && u.alive && u!==o.convoy && !u.T.awacs).map(u=>u.id)
    if(d==='air' && B.t>80 && o.ready[0]<=B.t && !B.veh.some(u=>u.alive&&u.team===1&&u.tracked))
      B.command(0,['tactic','scan'])
    if(o.goal && p.kind!=='escort')B.orderMove(ids,o.goal.x,o.goal.z,true);
    else if(o.convoy && d==='land' && (p.kind==='escort'||p.kind==='protect'))
      B.orderMove(ids,o.goal?.x??o.convoy.x,o.goal?.z??o.convoy.z,false);
    else if(p.kind==='hunt'&&o.mark?.alive&&(!o.mark.T.radar||o.mark.tracked))B.command(0,['a',o.mark.id,together(ids)])
    else if(d==='air' || d==='sea')B.command(0,['f',together(ids)])
   }
   B.step(1/60);
 }
 assert(B.over && o.reason && B.t<=o.limit+1,c.id+' no result')
 return [B.over.winner,o.stage,B.t,o.reason,B.units.map(u=>[u.id,u.x,u.z,u.hp])]

}

const chosen=process.argv.slice(2)
for(const c of CHAPTERS){
 if(chosen.length&&!chosen.includes(c.id))continue
 const a=play(c)
 if(c.id==='alarm')assert.equal(a[0],0,'opening mission must be winnable on the first reference run')
 // A seeded defeat must still terminate; require at least one winning route.
 // How often each one is won, lost or timed out: tools/measure-pacing.mjs.
 let victory=a
 for(const seed of [1,2,3,4])if(victory[0]!==0)victory=play(c,seed)
 assert.equal(victory[0],0,c.id+' no successful route')
 assert.equal(victory[1],c.phases.length-1)
 console.log(c.id,victory[3],victory[1]+1,Math.round(victory[2]))
 if(['alarm','intercept','deck'].includes(c.id))assert.deepEqual(play(c),a,c.id+' replay')
}

// Air orders: a fighter shoots on the move, guards its post, resumes an advance
// and searches where a lost contact was last seen, never where it is now.
{
 const {arenaSurface}=await import('../mirror/9/js/arena.js')
 const {sweep,lastSeen}=await import('../mirror/9/js/airspace.js')
 const s=arenaSurface('living')
 const make=(a,b,seen=()=>{})=>new SquadBattle(new Field(s,s.tank),{seed:5,army:[a,b],men:[0,0],human:2,strikes:0,operations:true,emit:seen})
 for(const adv of [false,true]){
  const B=make(['j20'],['f22']),[u,e]=B.veh
  Object.assign(u,{x:-20,z:0,a:0,cool2:0});Object.assign(e,{x:12,z:0,a:0,cool2:999,flares:0})
  B.orderMove([u.id],60,0,adv)
  let launched=0,away=false
  for(let i=0;i<60*9;i++){B.step(1/60);if(B.shots.some(m=>m.by===u&&m.kind==='missile'))launched=launched||B.t;if(launched&&u.leg==='extend')away=true}
  assert(launched,'fighter under orders holds its fire');assert.equal(away,adv,'only an advance breaks off')
  assert.equal(u.order?.kind,'move')
 }
 const B=make(['j20'],['a50']),[u,e]=B.veh
 Object.assign(u,{x:-30,z:10});Object.assign(e,{x:100,z:0});e.station={x:100,z:0}
 B.orderHold([u.id])
 for(let i=0;i<60*40;i++){B.step(1/60);assert(Math.hypot(u.x+30,u.z-10)<34,'post left')}
 const C=make(['j20'],['a50']),[v,w]=C.veh
 Object.assign(v,{x:0,z:0});Object.assign(w,{x:20,z:0,vx:0,vz:0});sweep(C);assert(w.tracked)
 Object.assign(w,{x:130,z:-40});C.nextSweep=0;sweep(C);assert(!w.tracked)
 const p=lastSeen(C,w);assert(p&&Math.hypot(p.x-20,p.z)<1,'the live position leaked')
 C.t+=200;assert.equal(lastSeen(C,w),null)
 console.log('移动射击、推进脱离、驻点巡逻、最后已知位置通过')
}
// Objectives: enemy control takes time back, squads count once, scaled limits.
{
 const c=CHAPTERS[0],[{s,scale}]=battlefields([c.map]),a=forces(c.army,[],c.side),b=forces(c.enemy,[],c.rival)
 const B=new SquadBattle(new Field(s,scale*SCALES.land[1]),{...Object.fromEntries(Object.keys(a).map(k=>[k,[a[k],b[k]]])),operations:true,mission:{...c,resume:1},nations:[c.side,c.rival],vets:[],seed:3,human:0,viewer:[0,9]})
 const squad=B.squads.find(q=>q.team===1&&q.crew.length===5)
 squad.crew.slice(0,4).forEach(u=>{u.alive=false;u.hp=0})
 for(let i=0;i<20;i++)B.step(1/60)
 assert.equal(B.ops.objectiveTime,0,'a soldier is not a squad')
 squad.crew[4].alive=false
 for(let i=0;i<20;i++)B.step(1/60)
 assert.equal(B.ops.objectiveTime,1)
}
