// How battles really end. Natural endings, time limits, stalls and failed
// objectives are counted apart; one average would hide which of them happened.
// node tools/measure-pacing.mjs [--seeds=12] [--budget=100] [--free|--missions] [map or mission ...]
// --compare runs paired policies. --matchups checks idle play from the normal
// player seat with separately generated armies, without mirroring results.
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import os from 'node:os';
import {appendFileSync} from 'node:fs';
import {battlefields} from './battlefields.mjs';
import {SquadBattle} from '../mirror/9/js/squads.js';
import {autoTake,forces} from '../mirror/9/js/army.js';
import {Field} from '../mirror/9/js/field.js';
import {CHAPTERS} from '../mirror/9/js/campaign.js';
import {SCALES} from '../mirror/9/js/operations.js';

// An ordinary small generator; the battle draws its own numbers from the seed.
const rng=a=>()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const NATIONS=['cn','us','ru','gb','de','fr','jp'];
const difficulty=workerData?.difficulty || (process.argv.includes('--hard')?'hard':'easy');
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
  return {...m,stars:B.ops?.stars||0,control:B.ops?.win?.t,loss:B.ops.lost[B.human]/B.ops.total[B.human]||0,t:B.t,winner:B.over?B.over.winner:-2,reason:B.ops?.reason||'无结果',stage:B.ops?.stage};
}
// Paired command test: same armies, spawn, seed and automated opponent.
function commandTest({id,seed,budget,seat,policy}){
  const [f,d]=ground(id),r=rng(seed*7919+13),nation=NATIONS[seed%7];
  const bag=autoTake(r,budget,{},false,d,nation);
  const army=()=>forces(bag,[],nation);
  const B=new SquadBattle(f,{...both(army(),army()),operations:true,difficulty,nations:[nation,nation],vets:[],seed,human:seat,viewer:[0,9]});
  const o=B.ops,active=policy==='active';
  const act=i=>{
    if(i%(active?180:900))return;
    const own=B.units.filter(u=>u.alive && u.team===seat && !u.T.awacs && !u.T.ram);
    const enemy=B.veh.filter(u=>u.alive && u.team!==seat && (o.land||u.tracked&&!u.faint));
    const target=enemy.find(u=>u.T.awacs)||enemy[0];
    if(active)useSkill(B,seat,d,o.zones[1]);
    if(!o.zones.length){
      if(target)B.command(seat,['a',target.id,own.map(u=>u.id)]);
      else B.command(seat,['f',own.map(u=>u.id)]);
      return;
    }
    const points=o.zones.filter(z=>z.owner!==seat || z.contested || z.control===1-seat);
    if(!points.length)return;
    // An ordinary player: a third of the troops goes for a flag and fights on
    // the way, the others are left to their own judgement.
    if(policy==='plain'){
      useSkill(B,seat,d,points[0]);
      const ids=own.filter(u=>(u.q?.id??u.id)%3===0 && !u.order).map(u=>u.id);
      if(ids.length)B.command(seat,['g',points[0].x,points[0].z,ids]);
      return;
    }
    if(active && o.land){
      const injured=own.find(u=>!u.air&&!u.man&&u.hp<u.max*.25&&!u.order?.withdraw && !u.order?.kind);
      if(injured)B.command(seat,['retreat',[injured.id]]);
    }
    for(let k=0;k<Math.min(points.length,2);k++){
      const z=points[k],ids=own.filter(u=>!u.order?.withdraw && (points.length===1 || (u.q?.id??u.id)%2===k) &&
        Math.hypot(u.x-z.x,u.z-z.z)>z.r*.8).map(u=>u.id);
      if(ids.length)B.command(seat,[active && z.owner!==seat && !z.contested?'m':'g',z.x,z.z,ids]);
    }
  };
  return {...watch(B,policy==='idle'?null:act),nation,bag};
}
function useSkill(B,seat,d,goal){
  if(B.ops.ready[seat]>B.t || B.t<12)return;
  if(d==='land' && !B.feints?.some(p=>p.team!==seat)){
    const weak=B.veh.find(u=>u.team===seat&&u.alive&&!u.air&&u.hp<u.max*.35&&B.t-u.hurt<4);
    if(weak)B.command(seat,['tactic','smoke',weak.x,weak.z]);
    else if(goal)B.command(seat,['tactic','feint',goal.x,goal.z]);
  }else if(d==='land'||!B.veh.some(u=>u.team!==seat&&u.alive&&u.tracked&&!u.faint))B.command(seat,['tactic','scan']);
}
function free(id,seed,budget,matchups){
  const [f,d]=ground(id), r=rng(seed*7919+13);
  const a=NATIONS[seed%7], b=NATIONS[matchups?(seed+1+Math.floor(seed/7)%6)%7:(seed*3+1)%7];
  const [A,E]=[a,b].map(n=>forces(autoTake(r,budget,{},!matchups,d,n),[],n));
  return watch(new SquadBattle(f,{...both(A,E),operations:true,difficulty:matchups?difficulty:null,nations:[a,b],vets:[],seed,human:matchups?0:-1,viewer:[0,9]}));
}
/** idle: nobody gives an order. plain: sends the troops to the objective. scan: also uses the reconnaissance skill */
function mission(id,seed,policy){
  const c=CHAPTERS.find(c=>c.id===id),[f,d]=ground(c.map);
  const [A,E]=[forces(c.army,[],c.side),forces(c.enemy,[],c.rival)];
  const B=new SquadBattle(f,{...both(A,E),operations:true,difficulty,mission:{...c,resume:0},nations:[c.side,c.rival],vets:[],seed,human:0,viewer:[0,9]});
  const o=B.ops;
  return watch(B,policy==='idle'?null:i=>{
    if(i%(policy==='slow'?900:180))return;
    if(policy==='active')useSkill(B,0,d,o.goal);
    const p=c.phases[o.stage],ids=B.units.filter(u=>u.team===0&&u.alive&&u!==o.convoy&&!u.T.awacs).map(u=>u.id);
    if(policy==='scan'&&d==='air'&&B.t>45&&o.ready[0]<=B.t&&!B.veh.some(u=>u.alive&&u.team===1&&u.tracked))B.command(0,['tactic','scan']);
    if(o.goal&&p.kind!=='escort')B.command(0,['g',o.goal.x,o.goal.z,ids]);
    else if(o.convoy&&d==='land'&&(p.kind==='escort'||p.kind==='protect'))B.command(0,['g',o.goal?.x??o.convoy.x,o.goal?.z??o.convoy.z,ids]);
    else if(p.kind==='hunt'&&o.mark?.alive&&(!o.mark.T.radar||o.mark.tracked))B.command(0,['a',o.mark.id,ids]);
    else if(d==='air'||d==='sea' && (policy==='active'||policy==='slow'))B.command(0,['f',ids]);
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
  parentPort.on('message',j=>parentPort.postMessage({j,r:j.free&&j.policy?commandTest(j):j.free?free(j.id,j.seed,j.budget,j.matchups):mission(j.id,j.seed,j.policy)}));
}else{
  const args=process.argv.slice(2), num=(k,v)=>Number(args.find(a=>a.startsWith('--'+k+'='))?.split('=')[1]??v);
  const seeds=num('seeds',12), budget=num('budget',100), names=args.filter(a=>!a.startsWith('--'));
  const jobs=[], want=id=>!names.length||names.includes(id);
  const compare=args.includes('--compare'),log=args.find(a=>a.startsWith('--log='))?.slice(6);
  const policies=args.find(a=>a.startsWith('--policy='))?.slice(9).split(',')||(args.includes('--idle')?['idle']:['idle','slow','active']);
  if(!args.includes('--missions'))for(const {id} of battlefields([]))if(want(id))
    for(let s=num('start',1);s<=seeds;s++){
      if(compare)for(const seat of [0,1])for(const policy of policies)jobs.push({free:1,id,seed:s,budget,seat,policy});
      else jobs.push({free:1,id,seed:s,budget,matchups:args.includes('--matchups')});
    }
  if(!args.includes('--free'))for(const c of CHAPTERS)if(want(c.id))
    for(const policy of compare?policies:['idle','plain',...(['intercept','falcon','altitude','horizon'].includes(c.id)?['scan']:[])])
      for(let s=1;s<=seeds;s++)jobs.push({id:c.id,seed:s,policy});
  const groups=new Map(), keyOf=j=>j.policy?j.id+' '+j.policy:j.id;
  for(const j of jobs)if(!groups.has(keyOf(j)))groups.set(keyOf(j),[]);
  let next=0;
  await Promise.all(Array.from({length:Math.min(num('workers',os.availableParallelism()),jobs.length)},()=>new Promise((ok,no)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:{difficulty}});
    const feed=()=>next<jobs.length?w.postMessage(jobs[next++]):(w.terminate(),ok());
    w.on('message',({j,r})=>{if(r.winner===-2)throw Error(j.id+' no result');
      if(log)appendFileSync(log,JSON.stringify({...j,difficulty,...r})+'\n');
      if(j.seat===1&&r.winner>=0)r.winner=1-r.winner;
      groups.get(keyOf(j)).push(r);feed();}).on('error',no);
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
