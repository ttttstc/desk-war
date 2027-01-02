// Paired sensitivity check. Each side plays both spawn points, with and without
// the extra unit, using identical starting armies and seeds. Not a win-rate gate.
import assert from 'node:assert/strict';
import {battlefields} from './battlefields.mjs';
import {Field} from '../mirror/9/js/field.js';
import {SquadBattle} from '../mirror/9/js/squads.js';
import {forces,autoTake,worth} from '../mirror/9/js/army.js';
import {SCALES} from '../mirror/9/js/operations.js';

const [{s,scale}]=battlefields(['office']);
function fight(a,b,seed,seat) {
  if(seat)[a,b]=[b,a];
  const opts=Object.fromEntries(Object.keys(a).map(k=>[k,[a[k],b[k]]]));
  const g=new SquadBattle(new Field(s,scale*SCALES.land[1]),{
    ...opts,nations:[a.nation,b.nation],vets:[],foeVets:[],
    operations:true,seed,human:-1,viewer:[0,9]
  });
  for(let j=0;j<36100&&!g.over;j++)g.step(1/60);
  assert(g.over);
  return g.over.winner===seat?'胜':g.over.winner<0?'平':'负';
}
for(const [base,max,...extra] of [[50,53,'mortar'],[100,108,'zbl08'],[200,216,'ztz100'],[300,324,'ztz100','zbl08']]){
  const results=[[],[]];
  for(const seed of [131,241]){
    let x=seed;
    const rand=()=> (x=Math.imul(1664525,x)+1013904223>>>0)/4294967296;
    const A=autoTake(rand,base,{},false,'land','cn');
    const B=autoTake(rand,base,{},false,'land','us');
    const more={...A};
    for(const k of extra)more[k]=(more[k]||0)+1;
    assert(worth(more)<=max && worth(more)-worth(A)===max-base);
    for(const seat of [0,1])for(const [i,army] of [A,more].entries()){
      results[i].push(fight(forces(army,[],'cn'),forces(B,[],'us'),seed,seat));
    }
  }
  console.log(base,extra.join('+'),results[0].join(''),'→',results[1].join(''));
}
