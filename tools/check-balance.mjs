// Play both seats of each match at 60 Hz. Use a real field and shop prices,
// and report skew by roster separately from skew by spawn. Node 22+.
// node tools/check-balance.mjs [office dorm ...]
import assert from 'node:assert/strict';
import {battlefields} from './battlefields.mjs';
import {SCALES,LIMITS} from '../mirror/9/js/operations.js';
import {Field} from '../mirror/9/js/field.js';
import {SquadBattle} from '../mirror/9/js/squads.js';
import {forces,worth} from '../mirror/9/js/army.js';
import {EQUIPMENT} from '../mirror/9/js/arsenal.js';

const pairs=[
  [{ztz99a:1,bradley:1,skyranger:1,himars:1,squad:1},
   {t90m:1,ajax:1,pgz09:1,msta:1,squad:1}],
  [{ztz100:1,gj11:1,mshorad:1,m1126:1,mortar:1,operator:1},
   {challenger:1,skyranger:1,krasukha:1,jaguar:1,squad:1,operator:1,sam:1}],
  [{leclerc:1,caesar:1,phl191:1,stormer:1,sniper:2},
   {leopard:1,pzh2000:1,gepard:1,amx10:1,operator:1}],
  [{abrams:1,as90:1,gepard:1,bradley:1,squad:1},
   {ztz99a:1,pgz09:1,himars:1,bradley:1,mortar:1,sam:1}],
  [{ztz99a:1,ajax:1,stormer:1,gj11:1,squad:1},
   {t90m:1,jaguar:1,mshorad:1,pgz09:1,mortar:1,sam:1}],
  [{df26:1,ztz99a:1,pgz09:1,zbl08:1,sam:1,mortar:1},
   {abrams:1,bradley:1,himars:1,mshorad:1,mortar:1}],
  [{ztq15:1,plz05:1,z10:1,stormer:1,sam:1},
   {m109a7:1,m1126:1,patriot:1,abrams:1,sniper:2}],
  [{type10:1,type16:1,type99:1,type89:1,operator:1},
   {sprut:1,bmp3:1,ka52:1,pantsir:1}],
  [{puma:1,wiesel:1,tigeruht:1,gepard:1,squad:1},
   {mamba:1,tigerhad:1,leclerc:1,boxer:1}],
  [{type03:1,ah1s:1,type10:1,jaguar:1},
   {archer:1,challenger:1,stormer:1,ajax:1,mortar:1}],
  [{boxer:1,fennek:1,type19:1,abrams:1,stormer:1,sam:1},
   {ztz99a:1,pgz09:1,plz05:1,zbl08:1,squad:1}]
];
const tested=new Set();
for(const roster of pairs.flat()){
  // About fifty points: these test every vehicle in play, and a new price must not break them.
  assert(Math.abs(worth(roster)-50)<=6,JSON.stringify(roster)+' '+worth(roster));
  for(const k of Object.keys(roster))tested.add(k);
}
for(const k of Object.keys(EQUIPMENT))if(!EQUIPMENT[k].domain)assert(tested.has(k),k+' missing');

function play(field,league,A,B){
  const [a,b]=[forces(A),forces(B)];
  const options=Object.fromEntries(Object.keys(a).map(k=>[k,[a[k],b[k]]]));
  const g=new SquadBattle(field,{...options,operations:true,seed:131,human:2,viewer:[0,9]});
  const jammed=new Map();
  for(let i=0;i<(LIMITS.land+1)*60&&!g.over;i++){
    g.step(1/60);
    if(i%30)continue;
    for(const u of g.units){
      if(!u.alive)continue;
      assert([u.hp,u.x,u.y,u.z].every(Number.isFinite),league+' '+u.type+' invalid state');
      if(u.air||u.man)continue;
      // A fresh wreck can fall across a hull. It has to back out within a second.
      const inside=!field.open(u.x,u.z,.001);
      jammed.set(u.id,inside?(jammed.get(u.id)||0)+1:0);
      assert(jammed.get(u.id)<3 && !field.wall[field.idx(u.x,u.z)],league+' '+u.type+' inside cover');
    }
  }
  assert(g.over,league+' no result within operation time limit: '+g.units.filter(u=>u.alive).map(u=>u.type));
  return g.over;
}

const wins=pairs.map(()=>[0,0,0]);
const times=[];
let first=0;
for(const {id,s,scale} of battlefields(process.argv.slice(2))){
  if(s.domain) continue; // Sea and air use check-domains.mjs.
  let left=0, ties=0;
  for(const [i,pair] of pairs.entries())for(const seat of [0,1]){
    const {winner,t}=play(new Field(s,scale*SCALES.land[1]),id+' #'+(i+1)+' seat '+seat,pair[seat],pair[1-seat]);
    if(winner===0)left++;
    if(winner===-1)ties++;
    wins[i][winner<0?2:winner^seat]++;
    times.push(t);
  }
  first+=left;
  console.log(id,'出生点胜/负/平',left,pairs.length*2-left-ties,ties);
}
times.sort((a,b)=>a-b);
console.log('每组阵容的胜/负/平',wins.map(row=>row.join('/')).join('  '));
console.log(times.length+' 场，首个出生点胜 '+first+' 场，中位耗时 '+times[times.length>>1].toFixed(1)+' 秒');
