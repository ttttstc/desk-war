import assert from 'node:assert/strict'
import {battlefields} from './battlefields.mjs';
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
 assert(!B.command(0,['tactic','silent']))
 for(const p of c.phases)if(p.unit)assert(B.veh.some(u=>u.type===p.unit && u.team===Number(p.kind==='hunt')),c.id+' '+p.unit)
 for(const z of o.zones)assert(d==='air'||f.berth(z.x,z.z,.56),c.id+' blocked zone')
 for(let i=0;i<60*303&&!B.over;i++){
   if(i%180===0){
    const p=c.phases[o.stage],ids=B.units.filter(u=>u.team===0 && u.alive && u!==o.convoy && !u.T.awacs).map(u=>u.id)
    if(d==='air' && B.t>80 && o.ready[0]<=B.t && !B.veh.some(u=>u.alive&&u.team===1&&u.tracked))
      B.command(0,['tactic','scan'])
    if(o.goal && p.kind!=='escort')B.orderMove(ids,o.goal.x,o.goal.z,true);
    else if(o.convoy && d==='land' && (p.kind==='escort'||p.kind==='protect'))
      B.orderMove(ids,o.goal?.x??o.convoy.x,o.goal?.z??o.convoy.z,false);
    else if(p.kind==='hunt'&&o.mark?.alive&&(!o.mark.T.radar||o.mark.tracked))B.command(0,['a',o.mark.id,ids])
   }
   B.step(1/60);
 }
 assert(B.over && o.reason && B.t<301,c.id+' no result')
 return [B.over.winner,o.stage,B.t,o.reason,B.units.map(u=>[u.id,u.x,u.z,u.hp])]

}

for(const c of CHAPTERS){
 const a=play(c)
 // A seeded defeat must still terminate; require at least one winning route.
 const victory=a[0]===0?a:play(c,1)
 assert.equal(victory[0],0,c.id+' no successful route')
 assert.equal(victory[1],c.phases.length-1)
 console.log(c.id,a[3],a[1]+1,Math.round(a[2]))
 if(['alarm','intercept','deck'].includes(c.id))assert.deepEqual(play(c),a,c.id+' replay')
}
