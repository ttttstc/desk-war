import {cast} from './diversion.js';
import {choose} from './arms.js';
import {MIGHT} from './might.js';
// Battle-clock rules only. This module also runs during a replay without a renderer.
import * as SM from './same.js';

// The pace of a battle: how much more a unit takes and how much longer it loads
// than its profile says. A player needs time to see a hit coming and to answer.
export const PACE={land:{hp:3.1,reload:1.7,speed:.88},sea:{hp:.55,reload:1},air:{hp:1.75,reload:1.5}};
// A battle may take three to ten minutes. The limit only ends one that nobody
// can decide; QUIET is how long a side may search before it counts as a stall.
export const LIMITS={land:600,sea:600,air:600};
// At sea nobody breaks off: the last phase shows every ship to everybody.
const QUIET={land:90,sea:Infinity,air:150};
export const SCALES={land:[.37,.44,.55],sea:[.31,.36,.44],air:[.68,.81,.97]};
const dist=(a,b)=>SM.hypot(a.x-b.x,a.z-b.z);
const fighting=u=>u.alive && !u.T.awacs && !u.T.jam && u.type!=='fpv';
// A large battle is given more time, ten minutes at most.
const limitFor=points=>Math.min(900,10*Math.round(42+points*.16));
const domainOf=B=>B.f.surface.domain||'land';
// The places decide a free land battle. CAPTURE is how long one unit alone needs to
// lower a flag, and again to raise its own; Control is earned by holding a majority. A flag stays up when its troops leave.
export const CAPTURE=6;
/* A larger army makes a longer battle, clearly so at every step of the budget:
   it takes more control to win with, every unit holds out longer, and there is
   more time on the clock. */
export const controlFor=points=>10*Math.round(5+points*.09);
const stamina=points=>Math.min(1.5,Math.max(.85,Math.sqrt(Math.sqrt(points/100))*(1+Math.max(0,points-100)*.0004)));
// Nobody plants a flag on water or in the air: fleets and squadrons fight until one side is gone.
// A battle that is still open after this share of its time is pushed to an end:
// control is earned faster on land, and at sea nobody can hide any longer.
export const FINALE={from:.55,rate:1.5};
// A free land battle opens with time to look and to give orders: until then
// vehicles without an order stay where they are, on both sides.
export const DEPLOY=12;
function tune(u,domain,more=1) {
  const P=PACE[domain];
  u.max=u.hp*=P.hp*more;
  if(u.man)return;
  const slower=g=>g?.reload ? {...g,reload:g.reload*P.reload,...(g.rearm&&{rearm:g.rearm*P.reload})}:g;
  const T=u.T, arms=T.arms?.map(slower);
  // A scan is not a shot: early warning keeps its rhythm.
  u.T={...T,speed:T.speed*(P.speed||1),gun:T.awacs?T.gun:slower(T.gun),alt:arms?arms[0]:slower(T.alt),...(arms&&{arms})};
}

// A reserve replaces an entire lost crew. A surviving vehicle, a veteran's ID,
// or a soldier who joined another squad must never be duplicated.
function slots(B){
  const groups=[...B.veh.map(u=>[u]),...B.squads.map(q=>q.crew)];
  return groups.map(crew=>{
    const u=crew[0];
    return {crew,team:u.team,key:u.q?.slot,solo:!!u.q?.solo,
      type:u.type,nation:u.nation,x:u.x,z:u.z,a:u.a,air:u.air,awacs:!!u.T.awacs,
      role:u.pilot?'pilot':u.sam?'sam':u.mort?'mort':u.snipe?'snipe':'',
      value:u.man ? crew.length===5?5:u.mort||u.sam?3:2:u.T.cost||1};
  }).map(s=>({...s,might:MIGHT[s.type==='soldier' ? JOB[s.role]||'squad' : s.type] ?? s.value}));
}
const JOB={pilot:'operator',sam:'sam',mort:'mortar',snipe:'sniper'};

function reinforce(B,s,authorize=()=>true) {
  const {team,a,role}=s, land=B.ops.land;
  const man=s.type==='soldier', radius=man?.14:B.girth(s.crew[0].r);
  let x=s.x,z=s.z;
  if(!s.air) {
    const open=(i,j)=>B.inside(i,j,team)>.25 && !B.veh.some(v=>v.alive&&!v.air&&SM.hypot(v.x-i,v.z-j)<radius+v.r);
    // Not on top of the enemy, as long as there is a safer place.
    const safe=(i,j)=>open(i,j) && !B.units.some(v=>v.alive&&v.team!==team&&!v.air&&SM.hypot(v.x-i,v.z-j)<(land?4.5:9));
    if(!B.f.berth(x,z,radius)||!safe(x,z)){
      const p=B.f.nearBerth(x,z,radius,safe)||B.f.nearBerth(x,z,radius,open);
      if(!p)return false;
      [x,z]=p;
    }
  }
  if(!authorize())return false;
  const crew=[];
  const q=man && {id:++B.qid,team,men:[],crew,x,z,st:'wait',until:0,think:.2,tgt:null,goal:null,path:null,
    phase:0,swap:0,hot:-9,order:null,late:B.t+.25,solo:s.solo,slot:s.key};
  if(q)B.squads.push(q);
  for(let j=0;j<s.crew.length;j++){
    const place=j && B.f.nearestOpen(x-.23*(j%2?1:-1),z+.22*(j>2?1:-1),.07,.7);
    const u=B.add(s.type,team,place?place[0]:x,place?place[1]:z,a);
    if(q){
      B.enlist(u,q,j);
      if(role)u[role]=true;
      if(role==='pilot')u.drone=2;
      if(role==='mort')Object.assign(u,{mm:'mortar',set:0,mload:2,mlook:.5,mt:null});
      if(role==='snipe')Object.assign(u,{slook:.5,prey:null});
      if(s.solo && role!=='pilot')u.gren=0;
    }
    u.nation=s.nation; u.pow=1;
    tune(u,domainOf(B),B.ops.more);
    if(domainOf(B)==='air')u.lane=u.z;
    crew.push(u);
    B.emit('reinforcement',{u});
  }
  s.crew=crew;s.down=false;
  return true;
}

// Replace a lost slot, never append another score-bearing slot.
export function reserves(B,base) {
  const o=B.ops, cap=({50:3,100:8,200:16,300:22})[base];
  if(!o || o.mission || B.over || B.support || B.t<45 || o.limit-B.t<30 ||
    o.lost[0]<o.total[0]*.4 || (o.win?.team>=0 && o.win.need-o.win.t<=10*Math.abs(o.win.rate)) ||
    !B.alive(0).length || !B.alive(1).length)return [];
  return o.roster.filter(s=>s.team===0 && s.down && !s.awacs && s.value<=cap &&
    !s.crew.some(u=>u.vet || u.alive || u.T.carrier || u.T.wingOptions) &&
    !['df26','fpv'].includes(s.type));
}
export function requestReserve(B,base,slot,authorize,notify){
  if(!reserves(B,base).includes(slot))return false;
  B.support='pending';
  B.queue.push({t:5,f:()=>{
    B.support=null;
    if(!B.over && slot.down && B.alive(0).length && B.alive(1).length && reinforce(B,slot,authorize)){
      B.support='reserve';
      for(const u of slot.crew)u.replacement=true;
      arrive(B,0);B.hash();notify(true);
    }else notify(false);
  }});
  return true;
}

// All three posts count equally. Owning one never modifies combat stats.
export const POSTS=['A','B','C'];
function objective(B,offset,forward=0,size=.125){
  const h=B.half,b=B.f.bounds;
  const span=Math.min(b.maxx-b.minx,b.maxz-b.minz);
  const x=h.x+span*(forward*h.dx-offset*h.dz), z=h.z+span*(forward*h.dz+offset*h.dx);
  const p=B.f.surface.domain==='air'?[x,z]:B.f.nearBerth(x,z,.56);
  return {x:p?.[0]??h.x,z:p?.[1]??h.z,r:Math.max(1.5,span*size),owner:-1,progress:0,control:-1,contested:false};
}
// Spread the outer flags along the diagonal across the two deployment areas.
// Keep a full capture radius inside the board when snapping to navigable ground.
function controlPoints(B){
  const {minx,maxx,minz,maxz}=B.f.bounds,w=maxx-minx,d=maxz-minz;
  const h=B.half,wide=w>=d,r=Math.max(1.5,Math.min(w,d)*.095);
  // Use clear lanes by the calculator and the laptop, even if the camera swaps sides.
  const office=B.f.surface.table==='office';
  const along=office ? .16 : .29, across=office ? .395 : .36;
  const dx=(wide?along:across)*w*(h.dz>0?-1:1);
  const dz=(wide?across:along)*d*(h.dx<0?-1:1);
  const inside=(x,z)=>x>=minx+r && x<=maxx-r && z>=minz+r && z<=maxz-r;
  const planned=[-1,0,1].map(k=>{
    // The parcel pile pushes both deployment areas towards the same edge.
    // Use the two open lanes beside the stack instead of mirroring its blocked corner.
    const parcel=B.f.surface.table==='parcels';
    const x=(minx+maxx)/2+k*(parcel ? (k<0 ? .36 : .24)*w : dx);
    const z=(minz+maxz)/2+k*(parcel ? (k<0 ? .22 : .39)*d : dz);
    return B.f.nearBerth(x,z,.56,inside) || B.f.nearBerth(x,z,.56);
  });
  return even(B,planned,r,inside).map((p,i)=>p ? {x:p[0],z:p[1],r,owner:-1,progress:0,control:-1,contested:false} : objective(B,(i-1)*.43,0,.095));
}
/** how far a vehicle has to drive from (x,z) to every cell of the table */
function drive(f,x,z){
  const open=f.roam(.56),{nx,cell}=f,D=new Float64Array(open.length).fill(Infinity),s=f.idx(x,z);
  D[s]=0;
  for(let q=[s];q.length;){
    const next=[];
    for(const p of q)for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){
      const t=p+a+b*nx,i=p%nx+a;
      if(i<0||i>=nx||t<0||t>=open.length||!open[t])continue;
      const d=D[p]+(a&&b ? 1.4142 : 1)*cell;
      if(d<D[t]-1e-6){D[t]=d;next.push(t);}
    }
    q=next;
  }
  return D;
}
// how much farther the centre is from the left side than from the right, by battlefield
const LEAN={repair:-5,cook:-2};
/* Obstacles make mirrored places unequal: on the dorm desk one side needed half
   as long again to its own flag, and lost thirteen battles of fourteen. Each
   place moves to a spot nearby from which both sides have the same way to drive. */
function even(B,planned,r,inside){
  const f=B.f,h=B.half;
  if(planned.some(p=>!p))return planned;
  const camps=f.spawns(10).map(L=>L.reduce((m,q)=>[m[0]+q[0]/L.length,m[1]+q[1]/L.length],[0,0]));
  if(camps.length<2)return planned;
  const lies=([x,z])=>(x-h.x)*h.dx+(z-h.z)*h.dz;
  if(lies(camps[0])>lies(camps[1]))camps.reverse();
  const D=camps.map(c=>{const p=f.nearBerth(c[0],c[1],.56);return drive(f,p[0],p[1]);});
  const ways=planned.map(p=>{const i=f.idx(p[0],p[1]);return [D[0][i],D[1][i]];});
  if(ways.flat().some(v=>!Number.isFinite(v)))return planned;
  const gap=(p,q)=>SM.hypot(p[0]-q[0],p[1]-q[1]), open=f.roam(.56), {nx}=f, sq=v=>v*v;
  const step=Math.max(1,Math.round(.9/f.cell));
  // Spots around a planned place, each with both ways to it.
  const spots=(p,reach)=>{
    const i=f.idx(p[0],p[1]),L=[{q:p,t:i,a:D[0][i],b:D[1][i],away:0}];
    for(let t=0;t<open.length;t++)if(open[t] && t%nx%step===0 && (t/nx|0)%step===0){
      const q=[f.cx(t),f.cz(t)],away=gap(p,q);
      if(away<reach && inside(q[0],q[1]) && camps.every(c=>gap(c,q)>4.4*r+3))L.push({q,t,a:D[0][t],b:D[1][t],away});
    }
    return L;
  };
  // Cover near the centre favours whoever comes from one side; there the centre lies that much
  // farther from it. Measured in battles of equal armies.
  const lean=(LEAN[f.surface.table]||0)*(h.dx>0 ? 1 : -1);
  const centre=spots(planned[1],9).reduce((m,c)=>{const v=sq(c.a-c.b-lean)+c.away*c.away*.06;return v<m.v ? {v,q:c.q} : m;},{v:Infinity,q:planned[1]}).q;
  // The outer two are chosen together: to the own flag the same way for both, and to the other one too.
  // And from both it is equally far to the centre: on the dorm desk one side could cover the centre from its flag.
  const E=(c=>drive(f,c[0],c[1]))(centre);
  const side=lies(planned[0])<lies(planned[2]), rooms=[0,2].map(k=>gap(planned[k],planned[1]));
  let low=Infinity,pick=null;
  // Look close by first, and farther out only where the table leaves no choice.
  for(const [reach,room] of [[13,.97],[20,.92],[44,.8]]) {
    if(low<25)break;
    const [P,Q]=[0,1].map(k=>spots(planned[2*k],reach).filter(c=>gap(c.q,centre)>=rooms[k]*room && Number.isFinite(c.e=E[c.t])));
    for(const u of P)for(const v of Q){
      // u lies on the ground of one side, v on that of the other.
      const near=side ? [u.a,v.b] : [u.b,v.a], far=side ? [u.b,v.a] : [u.a,v.b];
      const value=sq(near[0]-near[1])+.35*sq(u.e-v.e)+.5*sq(far[0]-far[1])+.05*(u.away*u.away+v.away*v.away)+.25*sq(Math.max(0,near[0]+near[1]-far[0]-far[1]+8));
      if(value<low){low=value;pick=[u.q,centre,v.q];}
    }
  }
  return pick||planned;
}
export function startOperation(B,mission=null,difficulty=null) {
  const land=!B.f.surface.domain;
  // Anti-ship missiles by side: launched, home, and stopped by the defence.
  if(domainOf(B)==='sea')B.naval={fired:[0,0],hit:[0,0],stopped:[0,0]};
  const roster=slots(B), total=[0,1].map(t=>roster.filter(s=>s.team===t).reduce((sum,s)=>sum+s.value,0)), points=Math.max(...total);
  const more=mission ? 1 : stamina(points);
  B.units.forEach(u=>tune(u,domainOf(B),more));
  // A mission may put its places towards the enemy or back at the own side.
  const zones=mission ? (mission.zones||[[-.29],[0],[.29]]).map(z=>objective(B,...z))
    : land ? controlPoints(B) : [];
  // Difficulty is local to single player. Replays and network matches stay neutral.
  const player=[0,1].includes(B.human)?B.human:null;
  B.ops={land,sea:domainOf(B)==='sea',player,difficulty:player==null?null:difficulty,commandUntil:0,ready:[0,0],effects:[{},{}],roster,arrived:-10,mission,zones,limit:mission?.limit||LIMITS[domainOf(B)],
    downs:[0,0],lost:[0,0],press:6,sample:0,
    total,more,
    stage:0,phaseStart:0,objectiveTime:0,reason:''};
  if(!mission){
    B.ops.limit=limitFor(points);
    if(land){
      B.ops.deploy=B.ops.press=DEPLOY;
      for(const u of B.veh)if(u.air){u.cool=Math.max(u.cool,DEPLOY+4);u.cool2=Math.max(u.cool2,DEPLOY+4);}
    }
    if(zones.length)B.ops.win={team:-1,t:0,need:controlFor(points),rate:0,paused:false};
  }
  if(mission){
    B.ops.stage=mission.resume||0;
    B.ops.convoy=B.veh.find(u=>u.team===0 && mission.phases.some(p=>p.kind==='escort' && p.unit===u.type));
    const vip=B.ops.convoy || B.veh.find(u=>!u.team && mission.phases[0].kind==='protect' && u.type===mission.phases[0].unit);
    if(vip && land){
      const rear=B.veh.filter(v=>!v.team && !v.air && v.r>=vip.r)
        .sort((a,b)=>B.inside(b.x,b.z,0)-B.inside(a.x,a.z,0))[0];
      if(rear && rear!==vip && B.f.berth(vip.x,vip.z,B.girth(rear.r))){
        for(const axis of ['x','z']) [rear[axis],vip[axis]]=[vip[axis],rear[axis]];
        B.level(rear,0,0);B.level(vip,0,0);
        for(const s of roster){s.x=s.crew[0].x;s.z=s.crew[0].z;}
      }
      B.orderHold([vip.id]);B.hash();
    }
    // Whoever everything depends on is a hardened vehicle, not a lucky one.
    const wards=new Set(mission.phases.filter(p=>p.kind==='protect'||p.kind==='escort').map(p=>p.unit));
    for(const type of wards){
      const u=B.veh.find(u=>!u.team && u.type===type);
      if(u){u.protected=true;u.max=u.hp*=land?2.3:1.75;}
    }
    // Ground escorts start in a defensive line. The driver follows the column
    // only after the player has secured a receiving area.
    if(difficulty==='hard' && land && B.ops.convoy)
      B.orderHold(B.veh.filter(u=>u.team===player && !u.air).map(u=>u.id));
    startPhase(B);
  }
}

/** fighting value still standing, in points: a damaged unit counts for what is left of it */
export function power(B,team,by='value') {
  const o=B.ops;
  let n=0;
  for(const s of o.roster)if(s.team===team){
    for(const u of s.crew)if(u.alive)n+=s[by]*u.hp/u.max/s.crew.length;
  }
  return n;
}
/** how much of its opening strength a side still has, each unit weighed by measured
    strength. Both begin at 1. For the display alone: no rule may read it. */
export const might=(B,team)=>power(B,team,'might')/Math.max(1,B.ops.roster.reduce((n,s)=>n+(s.team===team?s.might:0),0));
const strength=(B,team)=>power(B,team)/Math.max(1,B.ops.total[team]);
function decide(B,reason) {
  const o=B.ops, flags=[0,1].map(t=>o.zones.filter(z=>z.owner===t).length);
  if(o.win?.team>=0){
    o.reason=reason+'，控制领先';o.points=[0,1].map(t=>t===o.win.team?Math.ceil(o.win.t):0);
    return o.win.team;
  }
  if(!o.mission && flags[0]!==flags[1]){
    o.points=flags;o.reason=reason+'，占点较多';
    return flags[0]>flags[1]?0:1;
  }
  o.points=[0,1].map(t=>Math.round(100*strength(B,t)));o.reason=reason+'，比剩余兵力';
  return o.points[0]===o.points[1]?-1:o.points[0]>o.points[1]?0:1;
}
const SPOT=9;
// In the last phase empty ships are given one more salvo at a time, so that a
// battle is decided by missiles and not by chasing an unarmed carrier with guns.
const SUPPLY=40;
function resupply(B){
  for(const u of B.veh)if(u.alive && u.T.ship){
    if(u.T.carrier){if(u.wingAmmo<2)u.wingAmmo+=u.T.deck;}
    else if(u.stores && u.stores.every((s,i)=>!(i===u.pick?u.racks:s.racks))){choose(u,0);u.racks=u.stores[0].racks=u.T.arms[0].n;u.cool2=Math.min(u.cool2,3+B.rand()*3);}
  }
}
function sample(B,dt){
  const o=B.ops;
  // Crews, not single soldiers: a squad is down when its last man is.
  for(const s of o.roster)if(!s.down && s.type!=='fpv' && !s.crew.some(u=>u.alive)){
    s.down=true;o.downs[s.team]++;o.lost[s.team]+=s.value;
  }
  // A scout with a clear view points out the nearest vehicle to everybody else.
  if(o.land)for(const u of B.veh)if(u.alive && u.T.scout){
    let best=null,range=SPOT;
    for(const t of B.veh)if(t.alive && !t.air && t.team!==u.team){
      const d=dist(u,t);
      if(d<range && B.sees(u,t)){best=t;range=d;}
    }
    if(best)best.spotted=B.t+1;
  }
  for(const z of o.zones){
    const n=[0,0];
    for(const u of B.units)if(fighting(u) && (!o.land || !u.air) && dist(u,z)<=z.r)n[u.team]+=u.man?.3:1;
    if(o.mission)z.control=n[0]===n[1]?-1:n[0]>n[1]?0:1;
    else flag(B,z,n,dt);
  }
  if(!o.finale && (o.win || o.sea && !o.mission) && B.t>=o.limit*FINALE.from){o.finale=true;B.emit('finale',{});}
  if(o.win)dominate(o,o.finale?dt*FINALE.rate:dt);
  else if(o.finale){
    for(const u of B.veh)if(u.alive)u.spotted=B.t+1;
    if(B.t>=(o.supply||0)){o.supply=B.t+SUPPLY;resupply(B);}
  }
}
/** One place of a free battle. Progress is the height of the flag: 1 is side 0's
 * at the top, -1 side 1's, 0 an empty pole. */
function flag(B,z,n,dt){
  const o=B.ops;
  z.contested=n[0]>0 && n[1]>0;
  z.control=z.contested||!n[0]&&!n[1] ? -1 : n[0]?0:1;
  if(z.contested)return;
  const rate=dt/CAPTURE;
  if(z.control===-1){
    // Nobody there: a half-done change is undone, a raised flag stays.
    const rest=z.owner<0?0:z.owner?-1:1, d=rest-z.progress;
    z.progress+=Math.sign(d)*Math.min(Math.abs(d),rate*.5);
    return;
  }
  const dir=z.control?-1:1, crowd=Math.min(1.75,Math.max(1,.75+.25*n[z.control]));
  const before=z.progress;
  z.progress=Math.max(-1,Math.min(1,before+dir*rate*crowd));
  if(z.owner===1-z.control && z.progress*dir>=0){
    z.owner=-1;z.progress=0;
    o.taken={zone:o.zones.indexOf(z),team:z.control,t:B.t,lost:true};
    B.emit('flag',{z,team:z.control,lost:true});
  }else if(z.owner!==z.control && z.progress*dir>=1){
    z.owner=z.control;
    o.taken={zone:o.zones.indexOf(z),team:z.control,t:B.t};
    B.emit('flag',{z,team:z.control});
  }
}
// A single signed score: taking the majority first cancels the other side's lead.
export function dominate(o,dt){
  const w=o.win, held=[0,0];
  for(const z of o.zones)if(z.owner>=0 && !z.contested && (z.control<0 || z.control===z.owner))held[z.owner]++;
  w.rate=Math.max(0,held[0]-1)-Math.max(0,held[1]-1);
  const score=(w.team===1?-w.t:w.t)+dt*w.rate;
  w.t=Math.min(w.need,Math.abs(score));
  if(w.t<1e-6)w.t=0;
  w.team=w.t?(score>0?0:1):-1;
  w.paused=!w.rate;
}

// Undefined keeps the battle running.
export function resolveOperation(B,alive) {
  const o=B.ops;
  if(o.difficulty==='easy' && B.driver?.team===o.player){
    const h=B.driver.hand;
    if(h && (h.fire || h.alt || h.gas || h.turn || h.climb))o.commandUntil=B.t+18;
  }
  const elapsed=B.t-o.sample, due=elapsed>=.25;
  if(due){o.sample=B.t;sample(B,elapsed);pressure(B);}
  if(o.mission)return missionStep(B,alive,due?elapsed:0);
  if(!alive[0]||!alive[1]) {
    o.reason='一方全军覆没';
    return alive[0]?0:alive[1]?1:-1;
  }
  if(o.win?.team>=0 && o.win.t>=o.win.need){o.reason='控制优势达标';o.points=[0,1].map(t=>t===o.win.team?o.win.need:0);return o.win.team;}
  if(B.t>=o.limit)return decide(B,'时间到');
  if(B.t>180 && !o.win && B.t-(B.hurtT||0)>QUIET[domainOf(B)])return decide(B,'交战停滞');
}

function arrive(B,team){
  B.ops.arrived=B.t;B.ops.arrivedFor=team;
  B.emit('reserves',{team});
}

/** The computer plays the ground as well: it sends part of its troops to the
 * place the mission is about, or to a sector it does not hold. The others stay
 * free to pick their own targets. Aircraft choose by contact, see vector(). */
const BACK=new Set(['lob','rocket','salvo','rail']);
function pressure(B){
  const o=B.ops;
  if(B.t<o.press || domainOf(B)==='air')return;
  const hard=o.difficulty==='hard';
  o.press=B.t+(hard?5:8);
  const p=o.mission?.phases[o.stage];
  for(const team of [0,1]){
    if((o.mission || hard) && B.hands[team])continue;
    if(!B.hands[team] && o.land && B.t>=o.ready[team]){
      const weak=B.veh.find(u=>u.alive && !u.air && u.team===team && u.hp<u.max*.4 && B.t-u.hurt<4);
      const enemyFake=B.feints?.some(p=>p.team!==team && p.alive);
      if(enemyFake)tactic(B,team,'scan');
      else if(weak)tactic(B,team,'smoke',weak.x,weak.z);
      else if(B.t>=15){
        const goal=o.goal||o.zones.find(z=>z.owner!==team);
        if(goal)tactic(B,team,'feint',goal.x,goal.z);
      }
    }
    const groups=[...B.veh.filter(u=>u.alive&&u.team===team&&!u.air&&!u.T.jam&&!u.T.ram&&!u.T.carrier&&!u.T.up&&!BACK.has(u.T.gun?.kind)).map(u=>[u]),
      ...B.squads.filter(q=>!q.gone&&q.team===team&&!q.solo).map(q=>q.men.filter(u=>u.alive))].filter(g=>g.length);
    groups.forEach((g,i)=>{
      // Behind on flags nobody stays out of it.
      const behind=!p && o.zones.filter(z=>z.owner===1-team).length>1;
      const leader=g[0].q||g[0];
      if(!o.land && !p && B.t<35)return;
      if(!hard && (i%3===2 || !o.land && !p && i>0) && !behind || leader.order || g[0].hand)return;
      let to=null;
      if(p){
        const at=o.goal||(p.kind==='protect'?o.mark:null);
        if(at?.alive!==false)to=at;
      }else{
        // Spread over what is not ours yet, the nearest first when it is urgent.
        // When outscored at sea, sail into an enemy circle even under fire.
        const open=o.zones.filter(z=>behind && !o.land ? z.owner===1-team : z.owner!==team);
        // Seen from home, so that both sides share out their troops alike: the armour to the centre.
        const h=B.half, off=z=>((z.x-h.x)*h.dx+(z.z-h.z)*h.dz)*(team ? -1 : 1);
        open.sort((a,b)=>off(a)-off(b));
        if(open.length)to=behind?open.reduce((a,b)=>dist(g[0],b)<dist(g[0],a)?b:a):open[(i+1)%open.length];
      }
      if(!to || dist(g[0],to)<2.4)return;
      B.orderMove(g.map(u=>u.id),to.x+(B.rand()-.5)*2.6,to.z+(B.rand()-.5)*2.6,(!behind && !hard) || o.land);
      if(leader.order)leader.order.delegated=true;
    });
  }
}

function startPhase(B){
  const o=B.ops, phase=o.mission.phases[o.stage];
  o.phaseStart=B.t;
  o.objectiveTime=0;
  o.engaged=o.waiting=o.escorting=false;
  o.crossed=new Set();
  o.losses=o.downs[1];
  // A counterattack brings real troops, not just a new line of text.
  if(phase.wave){
    let n=phase.wave;
    for(const s of o.roster)if(n && s.team===1 && s.down && !s.awacs && s.type!==o.killed && reinforce(B,s))n--;
    if(n<phase.wave){arrive(B,1);B.hash();}
  }
  o.goal=phase.zone==null ? null : o.zones[phase.zone];
  o.mark=phase.unit ? B.veh.find(u=>u.alive && u.type===phase.unit && u.team===(phase.kind==='hunt'?1:0)) : null;
  if(phase.kind==='hunt')o.killed=phase.unit;
  if(o.mark && o.mark===o.convoy && phase.kind==='protect' && !o.mark.air)B.orderHold([o.mark.id]);
  o.nextMove=0;o.lastEscort=null;
}

function missionStep(B,alive,dt){
  const o=B.ops, p=o.mission.phases[o.stage], goal=o.goal, mark=o.mark;
  function lose(reason){o.reason=reason;return 1;}
  if(!alive[0])return lose('我方主力耗尽');
  if(B.t>=o.limit)return lose('未能按时完成目标');
  if(o.convoy && !o.convoy.alive || (p.kind==='protect' || p.kind==='escort') && !mark?.alive)return lose('保护目标损失');
  if(!dt)return;
  const empty=!alive[1];
  let done=false;
  switch(p.kind){
    case 'secure':
      // Held by the enemy the count runs back, slower than it was won.
      if(goal.control===0)o.objectiveTime+=dt;
      else if(goal.control===1)o.objectiveTime=Math.max(0,o.objectiveTime-dt*.3);
      done=o.objectiveTime>=p.seconds;
      break;
    case 'hunt':
      done=!mark?.alive;
      break;
    case 'repel':
      o.objectiveTime=o.downs[1]-o.losses;
      done=empty || o.objectiveTime>=p.count;
      break;
    case 'protect':
      // In the air the watch begins with the first shots, not with the long
      // approach: otherwise it is over before anybody is in danger.
      if(mark.air && !o.engaged && B.t-o.phaseStart<100){
        if((B.hurtT||0)>o.phaseStart || B.shots.some(s=>s.kind==='missile'&&s.team===1))o.engaged=true;
        else o.phaseStart+=dt;
      }
      o.objectiveTime=B.t-o.phaseStart;
      done=o.objectiveTime>=p.seconds || empty;
      break;
    case 'escort':
      const escortRequired=o.difficulty==='hard' && !mark.air;
      const escort=u=>u.team===0 && u!==mark && u.alive && !u.air && !u.T.ram;
      if(escortRequired && !B.veh.some(escort))return lose('护卫车辆损失');
      const covered=!escortRequired || B.veh.some(u=>escort(u) && dist(u,goal)<=goal.r);
      if(escortRequired && !covered && !mark.hand && dist(mark,goal)>goal.r){
        if(mark.order?.kind!=='hold')B.orderHold([mark.id]);
        o.waiting=true;break;
      }
      done=dist(mark,goal)<=goal.r && covered;
      if(!done && !mark.hand && dist(mark,goal)>goal.r){
        // The charge does not drive on alone into the enemy. It waits until
        // somebody of its own is close by, or until the way is clear.
        const far=mark.air?52:6;
        const near=(team,r)=>B.units.filter(u=>u.alive && u!==mark && u.team===team && !u.T.awacs && dist(u,mark)<r && !u.hid).length;
        const wait=near(1,far)>0 && near(0,far*.8)<2;
        if(!wait && !mark.air && (!o.lastEscort || B.t-o.lastEscort.time>=6)){
          if(o.lastEscort && dist(o.lastEscort,mark)<.35)o.escorting=false;
          o.lastEscort={time:B.t,x:mark.x,z:mark.z};
        }
        if(wait && !o.waiting && o.escorting)B.orderHold([mark.id]);
        else if(!wait && (o.waiting || !mark.order || !o.escorting) && B.t>=o.nextMove){
          B.orderMove([mark.id],goal.x,goal.z);o.nextMove=B.t+3;o.escorting=true;
        }
        o.waiting=wait;
      }
      break;
    case 'cross':
      for(const u of B.veh)if(u.alive && u.team===0 && !u.T.ram && !u.T.awacs && dist(u,goal)<=goal.r)o.crossed.add(u.id);
      o.objectiveTime=o.crossed.size;
      done=o.crossed.size>=p.count;
      if(!done && o.objectiveTime+B.veh.filter(u=>fighting(u)&&u.team===0&&!o.crossed.has(u.id)).length<p.count)return lose('可撤离的单位不足');
      break;
  }
  if(!done)return;
  if(o.stage+1===o.mission.phases.length){
    o.reason='任务完成';o.stars=1+Number(B.t<=(o.mission.par||o.limit*.6))+Number(o.lost[0]<=.5*o.total[0]);
    return 0;
  }
  o.stage++;
  startPhase(B);
}

export const TACTIC_COOLDOWN=45;
export function activeTactic(B,team){
  const fx=B.ops?.effects[team];
  return fx && B.t<fx.until ? fx.id : null;
}
// Charges are spent only when the command is valid.
export function tactic(B,team,id,x,z) {
  const o=B.ops;
  if(!o || B.over || o.ready[team]>B.t)return false;
  if(id!=='scan' && (!['smoke','feint'].includes(id) || !cast(B,team,id,x,z)))return false;
  o.ready[team]=B.t+TACTIC_COOLDOWN;
  o.effects[team]={id,until:B.t+(id==='feint'?18:12)};
  return true;
}
