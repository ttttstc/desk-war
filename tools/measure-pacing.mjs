// How battles really end. Natural endings, time limits, stalls and failed
// objectives are counted apart; one average would hide which of them happened.
// node tools/measure-pacing.mjs [--seeds=12] [--budget=100] [--free|--missions] [map or mission ...]
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import os from 'node:os';
import {battlefields} from './battlefields.mjs';
import {SquadBattle} from '../mirror/9/js/squads.js';
import {autoTake,forces} from '../mirror/9/js/army.js';
import {Field} from '../mirror/9/js/field.js';
import {CHAPTERS} from '../mirror/9/js/campaign.js';
import {SCALES} from '../mirror/9/js/operations.js';

// An ordinary small generator; the battle draws its own numbers from the seed.
const rng=a=>()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const NATIONS=['cn','us','ru','gb','de','fr','jp'];
const MAX=60*900;
const both=(a,b)=>Object.fromEntries(Object.keys(a).map(k=>[k,[a[k],b[k]]]));
const grounds=new Map();
function ground(id){
  if(!grounds.has(id)){
    const [{s,scale}]=battlefields([id]),d=s.domain||'land';
    grounds.set(id,[s,scale*SCALES[d][1],d]);
  }
  const [s,scale,d]=grounds.get(id);
  return [new Field(s,scale),d];
}
/** first damage, the longest quiet spell and the contact a pilot waits for */
function watch(B,act){
  const m={first:0,quiet:0,contact:0};
  let last=0;
  for(let i=0;i<MAX&&!B.over;i++){
    act?.(i);
    B.step(1/60);
    if(B.hurtT && B.hurtT!==last){
      if(!m.first)m.first=B.hurtT; else m.quiet=Math.max(m.quiet,B.hurtT-last);
      last=B.hurtT;
    }
    if(!m.contact && B.veh.some(u=>u.team===1&&u.tracked))m.contact=B.t;
  }
  m.quiet=Math.max(m.quiet,B.t-Math.max(last,m.first));
  return {...m,t:B.t,winner:B.over?B.over.winner:-2,reason:B.ops?.reason||'无结果',stage:B.ops?.stage};
}
function free(id,seed,budget){
  const [f,d]=ground(id), r=rng(seed*7919+13);
  const a=NATIONS[seed%7], b=NATIONS[(seed*3+1)%7];
  const [A,E]=[a,b].map(n=>forces(autoTake(r,budget,{},true,d,n),[],n));
  return watch(new SquadBattle(f,{...both(A,E),operations:true,nations:[a,b],vets:[],seed,human:-1,viewer:[0,9]}));
}
/** idle: nobody gives an order. plain: sends the troops to the objective. scan: also uses the reconnaissance skill */
function mission(id,seed,policy){
  const c=CHAPTERS.find(c=>c.id===id),[f,d]=ground(c.map);
  const [A,E]=[forces(c.army,[],c.side),forces(c.enemy,[],c.rival)];
  const B=new SquadBattle(f,{...both(A,E),operations:true,mission:{...c,resume:0},nations:[c.side,c.rival],vets:[],seed,human:0,viewer:[0,9]});
  const o=B.ops;
  return watch(B,policy==='idle'?null:i=>{
    if(i%180)return;
    const p=c.phases[o.stage],ids=B.units.filter(u=>u.team===0&&u.alive&&u!==o.convoy&&!u.T.awacs).map(u=>u.id);
    if(policy==='scan'&&d==='air'&&B.t>45&&o.ready[0]<=B.t&&!B.veh.some(u=>u.alive&&u.team===1&&u.tracked))B.command(0,['tactic','scan']);
    if(o.goal&&p.kind!=='escort')B.command(0,['g',o.goal.x,o.goal.z,ids]);
    else if(o.convoy&&d==='land'&&(p.kind==='escort'||p.kind==='protect'))B.command(0,['g',o.goal?.x??o.convoy.x,o.goal?.z??o.convoy.z,ids]);
    else if(p.kind==='hunt'&&o.mark?.alive&&(!o.mark.T.radar||o.mark.tracked))B.command(0,['a',o.mark.id,ids]);
    else if(d==='air')B.command(0,['f',ids]);
  });
}

if(!isMainThread){
  // Orders over the wire name troops in runs, see together() in battle.js.
  const {together}=await import('../mirror/9/js/battle.js');
  const plain=SquadBattle.prototype.command;
  SquadBattle.prototype.command=function(team,c){
    const last=c.at(-1);
    return plain.call(this,team,Array.isArray(last)?[...c.slice(0,-1),together(last)]:c);
  };
  parentPort.on('message',j=>parentPort.postMessage({j,r:j.free?free(j.id,j.seed,j.budget):mission(j.id,j.seed,j.policy)}));
}else{
  const args=process.argv.slice(2), num=(k,v)=>Number(args.find(a=>a.startsWith('--'+k+'='))?.split('=')[1]??v);
  const seeds=num('seeds',12), budget=num('budget',100), names=args.filter(a=>!a.startsWith('--'));
  const jobs=[], want=id=>!names.length||names.includes(id);
  if(!args.includes('--missions'))for(const {id} of battlefields([]))if(want(id))
    for(let s=1;s<=seeds;s++)jobs.push({free:1,id,seed:s,budget});
  if(!args.includes('--free'))for(const c of CHAPTERS)if(want(c.id))
    for(const policy of ['idle','plain',...(['intercept','falcon','altitude','horizon'].includes(c.id)?['scan']:[])])
      for(let s=1;s<=seeds;s++)jobs.push({id:c.id,seed:s,policy});
  const groups=new Map(), keyOf=j=>j.free?j.id:j.id+' '+j.policy;
  for(const j of jobs)if(!groups.has(keyOf(j)))groups.set(keyOf(j),[]);
  let next=0;
  await Promise.all(Array.from({length:Math.min(os.availableParallelism(),jobs.length)},()=>new Promise((ok,no)=>{
    const w=new Worker(new URL(import.meta.url));
    const feed=()=>next<jobs.length?w.postMessage(jobs[next++]):(w.terminate(),ok());
    w.on('message',({j,r})=>{groups.get(keyOf(j)).push(r);feed();}).on('error',no);
    feed();
  })));
  const q=(L,p)=>{const s=[...L].sort((a,b)=>a-b);return Math.round(s[Math.min(s.length-1,Math.floor(p*s.length))]);};
  for(const [k,L] of groups){
    const ends={};
    for(const r of L)ends[r.reason]=(ends[r.reason]||0)+1;
    const w=[0,1,-1].map(t=>L.filter(r=>r.winner===t).length).join('/');
    console.log(k.padEnd(18),'用时',[.1,.5,.9].map(p=>String(q(L.map(r=>r.t),p)).padStart(3)).join(' '),
      ' 首伤',q(L.map(r=>r.first),.5),' 最长无伤',q(L.map(r=>r.quiet),.5),' 胜/负/平',w,' ',
      Object.entries(ends).sort((a,b)=>b[1]-a[1]).map(e=>e.join(' ')).join('，'));
  }
}
