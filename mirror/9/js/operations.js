// Battle-clock rules only. This module also runs during a replay without a renderer.
import * as SM from './same.js';

// The pace of a battle: how much more a unit takes and how much longer it loads
// than its profile says. A player needs time to see a hit coming and to answer.
export const PACE={land:{hp:3.1,reload:1.7,speed:.88},sea:{hp:1.15,reload:1.12},air:{hp:1.75,reload:1.5}};
// A battle may take three to ten minutes. The limit only ends one that nobody
// can decide; QUIET is how long a side may search before it counts as a stall.
export const LIMITS={land:600,sea:600,air:600};
const QUIET={land:90,sea:110,air:150};
export const SCALES={land:[.40,.48,.60],sea:[.33,.39,.47],air:[.72,.86,1.03]};
const dist=(a,b)=>SM.hypot(a.x-b.x,a.z-b.z);
const fighting=u=>u.alive && !u.T.awacs && !u.T.jam && u.type!=='fpv';
// Free battles last as long as their forces do. A skirmish gets no second wave,
// and a large battle is given more time, ten minutes at most.
const wavesFor=points=>points<=30?0:points<=70?1:2;
const limitFor=points=>Math.min(600,Math.round(420+2.4*points));
// Seconds at which lost crews come back; none at sea: a sunken ship stays sunk.
export const RESERVES={land:[130,260],sea:[],air:[]};
// In the air each side has spare aircraft. SCRAMBLE seconds after a fighter is
// shot down the next one comes in from the own edge, as long as any are left.
// Early warning aircraft are never replaced.
export const SCRAMBLE=24;
export const nextReserve=o=>o.schedule[o.schedule.length-o.waves];
const domainOf=B=>B.f.surface.domain||'land';

// A free land battle opens with time to look and to give orders: until then
// vehicles without an order stay where they are, on both sides.
export const DEPLOY=12;
function tune(u,domain) {
  const P=PACE[domain];
  u.max=u.hp*=P.hp;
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
  });
}

function reinforce(B,s) {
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
    tune(u,domainOf(B));
    if(domainOf(B)==='air')u.lane=u.z;
    crew.push(u);
    B.emit('reinforcement',{u});
  }
  s.crew=crew;s.down=false;
  return true;
}

// What each place gives the side that holds it in a free battle, for as long as
// it does: slow repairs, every enemy marked (and hit harder for it), quicker loading.
export const POSTS=[
  {name:'维修点',tip:'修复',gain:'全队缓慢修复'},
  {name:'雷达站',tip:'增伤',gain:'敌军被标定，受到的伤害增加'},
  {name:'弹药库',tip:'快装',gain:'全队装填加快两成'},
];
const REPAIR=.001, HASTE=.25;
function support(B,dt){
  const [repair,radar,ammo]=B.ops.zones.map(z=>z.owner);
  for(const u of B.units)if(u.alive){
    if(u.team===repair)u.hp=Math.max(u.hp,Math.min(u.max,u.hp+u.max*REPAIR*dt));
    if(u.man)continue;
    if(u.team===1-radar && radar>=0 && !u.air)u.spotted=B.t+1;
    if(u.team===ammo && !u.T.awacs){
      u.cool-=HASTE*dt;u.cool2-=HASTE*dt;
      u.stores?.forEach((s,i)=>{if(i!==u.pick)s.cool-=HASTE*dt;});
    }
  }
}
function objective(B,offset,forward=0,size=.125){
  const h=B.half,b=B.f.bounds;
  const span=Math.min(b.maxx-b.minx,b.maxz-b.minz);
  const x=h.x+span*(forward*h.dx-offset*h.dz), z=h.z+span*(forward*h.dz+offset*h.dx);
  const p=B.f.surface.domain==='air'?[x,z]:B.f.nearBerth(x,z,.56);
  return {x:p?.[0]??h.x,z:p?.[1]??h.z,r:Math.max(1.5,span*size),owner:-1,progress:0};
}
export function startOperation(B,mission=null) {
  const land=!B.f.surface.domain;
  B.units.forEach(u=>tune(u,domainOf(B)));
  const roster=slots(B);
  // A mission may put its places towards the enemy or back at the own side.
  const zones=(mission ? mission.zones||[[-.29],[0],[.29]] : domainOf(B)==='air' ? [] : [[-.43,0,.095],[0,0,.095],[.43,0,.095]]).map(z=>objective(B,...z));
  B.ops={land,ready:[0,0],effects:[{},{}],roster,pool:[0,0],schedule:RESERVES[domainOf(B)],waves:RESERVES[domainOf(B)].length,arrived:-10,mission,zones,limit:mission?.limit||LIMITS[domainOf(B)],
    downs:[0,0],lost:[0,0],press:6,score:[0,0],sample:0,
    total:[0,1].map(t=>roster.filter(s=>s.team===t).reduce((sum,s)=>sum+s.value,0)),
    stage:0,phaseStart:0,objectiveTime:0,reason:''};
  if(!mission){
    const points=Math.max(...B.ops.total);
    B.ops.limit=limitFor(points);
    if(land){
      B.ops.deploy=B.ops.press=DEPLOY;
      for(const u of B.veh)if(u.air){u.cool=Math.max(u.cool,DEPLOY+4);u.cool2=Math.max(u.cool2,DEPLOY+4);}
    }
    B.ops.schedule=B.ops.schedule.slice(0,wavesFor(points));
    B.ops.waves=B.ops.schedule.length;
  }
  if(domainOf(B)==='air')for(const t of [0,1]){
    const n=roster.filter(s=>s.team===t && !s.awacs).length;
    B.ops.pool[t]=mission ? (t ? Math.floor(n/3) : Math.ceil(n/2)) : Math.floor(n/2);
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
      if(u)u.max=u.hp*=land?2:1.5;
    }
    startPhase(B);
  }
}

function strength(B,team) {
  const o=B.ops;
  let n=0;
  for(const s of o.roster)if(s.team===team){
    for(const u of s.crew)if(u.alive)n+=s.value*u.hp/u.max/s.crew.length;
  }
  return n/Math.max(1,o.total[team]);
}
function decide(B,reason) {
  const o=B.ops;
  // What a side has lost counts even after a reserve took its place.
  const force=t=>Math.max(0,strength(B,t)-.4*o.lost[t]/Math.max(1,o.total[t]));
  const points=t=>Math.round(70*force(t)+30*o.score[t]/Math.max(1,o.score[0]+o.score[1]));
  o.points=[points(0),points(1)];o.reason=reason;
  return o.points[0]===o.points[1]?-1:o.points[0]>o.points[1]?0:1;
}
const SPOT=9;
function sample(B,dt){
  const o=B.ops;
  // Crews, not single soldiers: a squad is down when its last man is.
  for(const s of o.roster)if(!s.down && s.type!=='fpv' && !s.crew.some(u=>u.alive)){
    s.down=true;o.downs[s.team]++;o.lost[s.team]+=s.value;
  }
  for(const t of B.veh)if(t.alive){
    t.screened=screened(B,t) && !B.units.some(u=>u.alive && u.team!==t.team && dist(u,t)<(t.air?6:u.T.scout?6.5:3));
    if(t.screened)t.tracked=t.linked=false;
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
  if(!o.mission && o.zones.length)support(B,dt);
  for(const z of o.zones){
    const n=[0,0];
    for(const u of B.units)if(fighting(u) && (!o.land || !u.air) && dist(u,z)<=z.r)n[u.team]+=u.man?.3:1;
    z.control=n[0]===n[1]?-1:n[0]>n[1]?0:1;
    if(z.control!==-1){
      const dir=z.control===0?1:-1;
      z.progress=Math.max(-1,Math.min(1,z.progress+dir*dt/4));
      if(Math.abs(z.progress)>=1){
        if(z.owner!==z.control)o.taken={zone:o.zones.indexOf(z),team:z.control,t:B.t};
        z.owner=z.control;
      }
      else if(z.owner!==z.control && z.progress*dir>=0)z.owner=-1;
    }
    if(z.owner!==-1)o.score[z.owner]+=dt;
  }
}

// Undefined keeps the battle running. Loss of a force pulls the next reserve
// forward. No idle waiting with a completely empty board.
export function resolveOperation(B,alive) {
  const o=B.ops;
  const elapsed=B.t-o.sample, due=elapsed>=.25;
  if(due){o.sample=B.t;sample(B,elapsed);pressure(B);}
  if(o.waves && (B.t>=nextReserve(o) || !alive[0] || !alive[1])) {
    o.waves--;
    const before=B.units.length;
    for(const s of o.roster)if(s.down && !s.awacs && !(o.mission && s.team && (!o.land || s.type===o.killed)))reinforce(B,s);
    if(B.units.length>before)arrive(B,-1);
    B.hash();
    alive=[0,1].map(t=>B.units.some(u=>u.team===t && fighting(u)));
  }
  // The last one of a side was lost since the count: do not call it a defeat yet.
  if(!due && [0,1].some(t=>!alive[t] && o.pool[t]>0)){o.sample=B.t;sample(B,elapsed);}
  for(const s of o.roster)if(s.down && !s.awacs && o.pool[s.team]>0){
    s.back??=B.t+SCRAMBLE;
    if(B.t<s.back && alive[s.team])continue;
    if(!reinforce(B,s))continue;
    s.back=undefined;o.pool[s.team]--;alive[s.team]=true;
    arrive(B,B.t-o.arrived<3 && o.arrivedFor!==s.team?-1:s.team);
    B.hash();
  }
  if(o.mission)return missionStep(B,alive,due?elapsed:0);
  if(!alive[0]||!alive[1]) {
    o.reason='主力耗尽';
    return alive[0]?0:alive[1]?1:-1;
  }
  if(B.t>=o.limit)return decide(B,'时间到');
  if(B.t>180 && B.t-(B.hurtT||0)>QUIET[domainOf(B)])return decide(B,'交战停滞');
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
  o.press=B.t+8;
  const p=o.mission?.phases[o.stage];
  for(const team of [0,1]){
    if(B.hands[team])continue;
    const groups=[...B.veh.filter(u=>u.alive&&u.team===team&&!u.air&&!u.T.jam&&!u.T.ram&&!u.T.carrier&&!u.T.up&&!BACK.has(u.T.gun?.kind)).map(u=>[u]),
      ...B.squads.filter(q=>!q.gone&&q.team===team&&!q.solo).map(q=>q.men.filter(u=>u.alive))].filter(g=>g.length);
    groups.forEach((g,i)=>{
      if(i%3===2 || (g[0].q||g[0]).order)return;
      let to=null;
      if(p){
        const at=o.goal||(p.kind==='protect'?o.mark:null);
        if(at?.alive!==false)to=at;
      }else{
        const z=o.zones[(i+(team?1:0))%o.zones.length];
        if(z.owner!==team)to=z;
      }
      if(!to || dist(g[0],to)<2.4)return;
      B.orderMove(g.map(u=>u.id),to.x+(B.rand()-.5)*2.6,to.z+(B.rand()-.5)*2.6,true);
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
  o.nextMove=0;
}

function missionStep(B,alive,dt){
  const o=B.ops, p=o.mission.phases[o.stage], goal=o.goal, mark=o.mark;
  function lose(reason){o.reason=reason;return 1;}
  if(!alive[0] && !o.waves)return lose('我方主力耗尽');
  if(B.t>=o.limit)return lose('未能按时完成目标');
  if(o.convoy && !o.convoy.alive || (p.kind==='protect' || p.kind==='escort') && !mark?.alive)return lose('保护目标损失');
  if(!dt)return;
  const empty=!alive[1] && !o.waves;
  let done=false;
  if(o.waves && !alive[1])return;
  switch(p.kind){
    case 'secure':
      // Held by the enemy the count runs back, slower than it was won.
      if(goal.control===0)o.objectiveTime+=dt;
      else if(goal.control===1)o.objectiveTime=Math.max(0,o.objectiveTime-dt*.5);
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
      done=dist(mark,goal)<=goal.r;
      if(!done && !mark.hand){
        // The charge does not drive on alone into the enemy. It waits until
        // somebody of its own is close by, or until the way is clear.
        const far=mark.air?52:6;
        const near=(team,r)=>B.units.filter(u=>u.alive && u!==mark && u.team===team && !u.T.awacs && dist(u,mark)<r && !u.hid).length;
        const wait=near(1,far)>0 && near(0,far*.8)<2;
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
      if(!done && !o.waves && !o.pool[0] && o.objectiveTime+B.veh.filter(u=>fighting(u)&&u.team===0&&!o.crossed.has(u.id)).length<p.count)return lose('可撤离的单位不足');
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

// One shared cooldown makes the timing of a countermeasure a team decision.
export function tactic(B,team,id) {
  const o=B.ops;
  if(!o || B.over || o.ready[team]>B.t || !['scan','silent','decoy'].includes(id))return false;
  if(id==='decoy'){
    const targets=new Set(B.shots.filter(s=>s.kind==='missile' && !s.sam && !s.fooled && s.tgt?.alive &&
      s.team!==team && s.tgt.team===team && !s.tgt.flare && SM.hypot(s.x-s.tgt.x,s.y-s.tgt.y,s.z-s.tgt.z)<(s.asm?16:4)).map(s=>s.tgt));
    if(!targets.size)return false;
    for(const u of targets){
      const n=u.flares,used=u.flareT;
      B.decoy(u,true); u.flares=n; u.flareT=used;
    }
  }
  o.ready[team]=B.t+45;
  o.effects[team]={id,until:B.t+(id==='decoy'?1.6:12)};
  return true;
}
export function screened(B,t){
  if(!B.ops || t.man || B.t<(t.loud||0))return false;
  const own=B.ops.effects[t.team],enemy=B.ops.effects[1-t.team];
  return own.id==='silent' && own.until>B.t && !(enemy.id==='scan' && enemy.until>B.t);
}
