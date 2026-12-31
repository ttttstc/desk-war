// What is each unit worth in a fight? Mixed forces meet at random, and a
// logistic fit over the results gives every type a value in points.
// node tools/rate.mjs air|sea|land seconds results.jsonl   (several at once may share a file)
// node tools/rate.mjs air|sea|land fit results.jsonl
import fs from 'node:fs';
import {battlefields} from './battlefields.mjs';
import {SCALES} from '../mirror/9/js/operations.js';
import {Field} from '../mirror/9/js/field.js';
import {SquadBattle} from '../mirror/9/js/squads.js';
import {ALL,SHOP,eligible,forces} from '../mirror/9/js/army.js';
import {PERKS} from '../mirror/9/js/battle.js';
import {EQUIPMENT} from '../mirror/9/js/arsenal.js';

const [domain,mode,file]=process.argv.slice(2);
if(mode==='fit')fit();else sample(+mode*1000);

function sample(ms) {
  const fields=[...battlefields([])].filter(q=>(q.s.domain||'land')===domain)
    .map(({s,scale})=>new Field(s,domain==='land'?scale*SCALES.land[1]:s.tank));
  // Foot soldiers of one nation stand for all of them.
  const keys=ALL.filter(k=>eligible(k,domain)&&!PERKS.includes(k)&&(EQUIPMENT[k]||!k.includes('_')));
  const of=(...roles)=>keys.filter(k=>roles.includes(EQUIPMENT[k]?.role));
  const pick=L=>L[Math.floor(Math.random()*L.length)], cost=k=>SHOP[k].cost;
  const team=goal=>{
    const T=domain==='land'?['squad']:domain==='air'?[pick(of('awacs'))]:Math.random()<.45?[pick(of('carrier'))]:[];
    const L=domain==='land'?keys:domain==='air'?of('intercept','escort'):of('line','screen');
    let sum=T.reduce((s,k)=>s+cost(k),0);
    for(let i=0;i<60&&sum<goal-2&&T.length<11;i++){const k=pick(L);if(sum+cost(k)>goal+3)continue;T.push(k);sum+=cost(k);}
    return T;
  };
  const pair=(a,b)=>{
    const [p,q]=[a,b].map(T=>{const A={};for(const k of T)A[k]=(A[k]||0)+1;return forces(A);});
    return Object.fromEntries(Object.keys(p).map(k=>[k,[p[k],q[k]]]));
  };
  const end=Date.now()+ms;
  while(Date.now()<end) {
    const goal=36+Math.random()*24,a=team(goal),b=team(goal);
    const B=new SquadBattle(pick(fields),{...pair(a,b),operations:true,seed:Math.floor(Math.random()*1e9),human:-1,emit(){}});
    while(!B.over&&B.t<620)B.step(1/60);
    if(B.over?.winner>=0)fs.appendFileSync(file,JSON.stringify({a,b,w:B.over.winner})+'\n');
  }
}

function fit() {
  const D=fs.readFileSync(file,'utf8').trim().split('\n').map(l=>JSON.parse(l));
  const K=[...new Set(D.flatMap(d=>[...d.a,...d.b]))],at=new Map(K.map((k,i)=>[k,i])),n=K.length;
  const X=D.map(d=>{const x=Array(n).fill(0);for(const k of d.a)x[at.get(k)]++;for(const k of d.b)x[at.get(k)]--;return x;});
  const c=K.map(k=>SHOP[k].cost), loose=10;   // how firmly today's price holds a value back
  let s=.1,w=c.map(v=>v*s),H;
  for(let round=0;round<80;round++) {
    const g=w.map((v,i)=>-(v-c[i]*s)*loose);
    H=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?loose:0));
    X.forEach((x,r)=>{
      const p=1/(1+Math.exp(-x.reduce((t,v,i)=>t+v*w[i],0))),e=1-D[r].w-p;
      for(let i=0;i<n;i++)if(x[i]){g[i]+=x[i]*e;for(let j=0;j<n;j++)if(x[j])H[i][j]+=x[i]*x[j]*p*(1-p);}
    });
    const d=solve(H,g);w=w.map((v,i)=>v+d[i]);
    s=w.reduce((t,v,i)=>t+v*c[i],0)/c.reduce((t,v)=>t+v*v,0);
  }
  console.log(D.length+' 场');
  K.map((k,i)=>[k,c[i],w[i]/s]).sort((a,b)=>b[2]-a[2]).forEach(([k,p,v])=>console.log(k.padEnd(14),'现价',String(p).padStart(3),'  战力',v.toFixed(1)));
}
function solve(H,g) {
  const A=H.map((r,i)=>[...r,g[i]]),n=g.length;
  for(let i=0;i<n;i++)for(let r=i+1;r<n;r++){const q=A[r][i]/A[i][i];if(q)for(let k=i;k<=n;k++)A[r][k]-=q*A[i][k];}
  const x=Array(n);
  for(let i=n-1;i>=0;i--){let v=A[i][n];for(let k=i+1;k<n;k++)v-=A[i][k]*x[k];x[i]=v/A[i][i];}
  return x;
}
