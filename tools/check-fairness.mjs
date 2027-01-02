// Seat bias and national strength, measured apart. Every pairing is played twice
// with the same armies and the sides exchanged, both led by the computer.
// node tools/check-fairness.mjs [--pairs=3] [--budget=100] [--seed=1] [map ...]
import {Worker,isMainThread,parentPort} from 'node:worker_threads';
import os from 'node:os';
import {battlefields} from './battlefields.mjs';
import {SquadBattle} from '../mirror/9/js/squads.js';
import {autoTake,forces} from '../mirror/9/js/army.js';
import {Field} from '../mirror/9/js/field.js';
import {SCALES} from '../mirror/9/js/operations.js';
import {rng} from '../mirror/9/js/battle.js';

const NATIONS=['cn','us','ru','gb','de','fr','jp'];
const both=(a,b)=>Object.fromEntries(Object.keys(a).map(k=>[k,[a[k],b[k]]]));
const grounds=new Map();
function ground(id){
  if(!grounds.has(id))grounds.set(id,[...battlefields([id])][0]);
  const {s,scale}=grounds.get(id), d=s.domain||'land';
  return [new Field(s,scale*SCALES[d][1]),d];
}
function play({id,a,b,seed,budget,flip}){
  const [f,d]=ground(id), r=rng(seed*7919+13);
  const A=forces(autoTake(r,budget,{},false,d,a),[],a), E=forces(autoTake(r,budget,{},false,d,b),[],b);
  const [x,y]=flip?[E,A]:[A,E];
  const B=new SquadBattle(f,{...both(x,y),operations:true,nations:flip?[b,a]:[a,b],vets:[],seed,human:-1,viewer:[0,9]});
  for(let i=0;i<60*900&&!B.over;i++)B.step(1/60);
  return {winner:B.over?B.over.winner:-1,t:B.t,reason:B.ops?.reason||''};
}
if(!isMainThread)parentPort.on('message',j=>parentPort.postMessage({j,r:play(j)}));
else{
  const args=process.argv.slice(2), num=(k,v)=>Number(args.find(a=>a.startsWith('--'+k+'='))?.split('=')[1]??v);
  const pairs=num('pairs',3), budget=num('budget',100), first=num('seed',1), names=args.filter(a=>!a.startsWith('--'));
  const jobs=[];
  let n=first*1000;
  for(const {id} of battlefields(names))
    for(let i=0;i<7;i++)for(let j=i+1;j<7;j++)for(let k=0;k<pairs;k++,n++)
      for(const flip of [0,1])jobs.push({id,a:NATIONS[i],b:NATIONS[j],seed:n,budget,flip});
  const maps={}, wins=Object.fromEntries(NATIONS.map(k=>[k,[0,0]]));
  let next=0;
  await Promise.all(Array.from({length:Math.min(os.availableParallelism(),jobs.length)},()=>new Promise((ok,no)=>{
    const w=new Worker(new URL(import.meta.url));
    const feed=()=>next<jobs.length?w.postMessage(jobs[next++]):(w.terminate(),ok());
    w.on('message',({j,r})=>{
      const m=maps[j.id]||={seat:[0,0],draw:0,t:[],ends:{}};
      m.t.push(r.t);m.ends[r.reason]=(m.ends[r.reason]||0)+1;
      if(r.winner<0)m.draw++;
      else{
        m.seat[r.winner]++;
        const side=j.flip?1-r.winner:r.winner;
        wins[side?j.b:j.a][0]++;wins[side?j.a:j.b][1]++;
      }
      feed();
    }).on('error',no);
    feed();
  })));
  for(const [id,m] of Object.entries(maps)){
    const t=m.t.sort((a,b)=>a-b), q=p=>Math.round(t[Math.floor(p*(t.length-1))]);
    console.log(id.padEnd(9),'先手/后手/平',[...m.seat,m.draw].join('/').padEnd(9),'用时',q(.1),q(.5),q(.9),' ',
      Object.entries(m.ends).sort((a,b)=>b[1]-a[1]).map(e=>e.join(' ')).join('，'));
  }
  console.log('胜率',NATIONS.map(k=>k+' '+Math.round(100*wins[k][0]/Math.max(1,wins[k][0]+wins[k][1]))+'%').join('  '));
}
