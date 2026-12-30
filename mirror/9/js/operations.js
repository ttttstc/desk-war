// Battle-clock rules only. This module also runs during a replay without a renderer.
import * as SM from './same.js';
import { nationalGain } from './arsenal.js';

export const LAND_HP=1.30, LAND_RELOAD=1.22, LIMIT=300;
export const SCALES={land:[.66,.80,.98],sea:[.70,.84,1.02],air:[.72,.86,1.03]};
const dist=(a,b)=>SM.hypot(a.x-b.x,a.z-b.z);
const fighting=u=>u.alive && !u.T.awacs && !u.T.jam && u.type!=='fpv';
export const RESERVES=[70,140];

function tune(u) {
  u.max=u.hp*=LAND_HP;
  if(u.man)return;
  const slower=g=>g?.reload ? {...g,reload:g.reload*LAND_RELOAD}:g;
  u.T={...u.T,gun:slower(u.T.gun),alt:slower(u.T.alt)};
}

// A reserve replaces an entire lost crew. A surviving vehicle, a veteran's ID,
// or a soldier who joined another squad must never be duplicated.
function slots(B){
  const groups=[...B.veh.map(u=>[u]),...B.squads.map(q=>q.crew)];
  return groups.map(crew=>{
    const u=crew[0];
    return {crew,team:u.team,key:u.q?.slot,solo:!!u.q?.solo,
      type:u.type,nation:u.nation,x:u.x,z:u.z,a:u.a,air:u.air,
      role:u.pilot?'pilot':u.sam?'sam':u.mort?'mort':u.snipe?'snipe':'',
      value:u.man ? crew.length===5?5:u.mort||u.sam?3:2:u.T.cost||1};
  });
}

function reinforce(B,s) {
  const {team,a,role}=s;
  const man=s.type==='soldier', radius=man?.14:B.girth(s.crew[0].r);
  let x=s.x,z=s.z;
  if(!s.air) {
    const open=(i,j)=>B.inside(i,j,team)>.25 && !B.veh.some(v=>v.alive&&!v.air&&SM.hypot(v.x-i,v.z-j)<radius+v.r);
    if(!B.f.berth(x,z,radius)||!open(x,z)){
      const p=B.f.nearBerth(x,z,radius,open);
      if(!p)return;
      [x,z]=p;
    }
  }
  const crew=[],gain=nationalGain(B.nations[team],'land');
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
    u.nation=s.nation; u.hp*=gain; u.pow=gain;
    tune(u); crew.push(u);
    B.emit('reinforcement',{u});
  }
  s.crew=crew;
}

function objective(B,offset,forward=0){
  const h=B.half,b=B.f.bounds;
  const span=Math.min(b.maxx-b.minx,b.maxz-b.minz);
  const x=h.x+span*(forward*h.dx-offset*h.dz), z=h.z+span*(forward*h.dz+offset*h.dx);
  const p=B.f.surface.domain==='air'?[x,z]:B.f.nearBerth(x,z,.56);
  return {x:p?.[0]??h.x,z:p?.[1]??h.z,r:Math.max(1.5,span*.125),owner:-1,progress:0};
}
export function startOperation(B,mission=null) {
  const land=!B.f.surface.domain;
  if(land)B.units.forEach(tune);
  const roster=slots(B);
  const zones=[-.29,0,.29].map(v=>objective(B,v));
  B.ops={land,ready:[0,0],effects:[{},{}],roster,waves:land?RESERVES.length:0,arrived:-10,mission,zones,score:[0,0],sample:0,
    total:[0,1].map(t=>roster.filter(s=>s.team===t).reduce((sum,s)=>sum+s.value,0)),
    stage:0,phaseStart:0,objectiveTime:0,reason:''};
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
  const points=t=>Math.round(70*strength(B,t)+30*o.score[t]/Math.max(1,o.score[0]+o.score[1]));
  o.points=[points(0),points(1)];o.reason=reason;
  return o.points[0]===o.points[1]?-1:o.points[0]>o.points[1]?0:1;
}
function sample(B,dt){
  const o=B.ops;
  for(const t of B.veh)if(t.alive){
    t.screened=screened(B,t) && !B.units.some(u=>u.alive && u.team!==t.team && dist(u,t)<(t.air?6:u.T.scout?6.5:3));
    if(t.screened)t.tracked=t.linked=false;
  }
  for(const z of o.zones){
    const n=[0,0];
    for(const u of B.units)if(fighting(u) && (!o.land || !u.air) && dist(u,z)<=z.r)n[u.team]+=u.man?.3:1;
    z.control=n[0]===n[1]?-1:n[0]>n[1]?0:1;
    if(z.control!==-1){
      const dir=z.control===0?1:-1;
      z.progress=Math.max(-1,Math.min(1,z.progress+dir*dt/4));
      if(Math.abs(z.progress)>=1)z.owner=z.control;
      else if(z.owner!==z.control && z.progress*dir>=0)z.owner=-1;
    }
    if(z.owner!==-1)o.score[z.owner]+=dt;
  }
}

// Undefined keeps the battle running. Loss of a force pulls the next reserve
// forward. No idle waiting with a completely empty board.
export function resolveOperation(B,alive) {
  const o=B.ops;
  if(o.waves && (B.t>=RESERVES[RESERVES.length-o.waves] || !alive[0] || !alive[1])) {
    o.waves--;
    const before=B.units.length;
    for(const s of o.roster)if(!s.crew.some(u=>u.alive))reinforce(B,s);
    if(B.units.length>before)o.arrived=B.t;
    B.hash();
    alive=[0,1].map(t=>B.units.some(u=>u.team===t && fighting(u)));
  }
  const elapsed=B.t-o.sample;
  if(elapsed>=.25){o.sample=B.t;sample(B,elapsed);}
  if(o.mission)return missionStep(B,alive,elapsed>=.25?elapsed:0);
  if(!alive[0]||!alive[1]) {
    o.reason='主力耗尽';
    return alive[0]?0:alive[1]?1:-1;
  }
  if(B.t>=LIMIT)return decide(B,'时间到');
  if(B.t>180 && B.t-(B.hurtT||0)>60)return decide(B,'交战停滞');
}

function startPhase(B){
  const o=B.ops, phase=o.mission.phases[o.stage];
  o.phaseStart=B.t;
  o.objectiveTime=0;
  o.crossed=new Set();
  o.losses=B.units.filter(u=>!u.alive && u.team===1 && u.type!=='fpv').length;
  o.goal=phase.zone==null ? null : o.zones[phase.zone];
  o.mark=phase.unit ? B.veh.find(u=>u.alive && u.type===phase.unit && u.team===(phase.kind==='hunt'?1:0)) : null;
  if(o.mark && o.mark===o.convoy && phase.kind==='protect' && !o.mark.air)B.orderHold([o.mark.id]);
  o.nextMove=0;
}

function missionStep(B,alive,dt){
  const o=B.ops, p=o.mission.phases[o.stage], goal=o.goal, mark=o.mark;
  function lose(reason){o.reason=reason;return 1;}
  if(!alive[0] && !o.waves)return lose('我方主力耗尽');
  if(B.t>=LIMIT)return lose('未能按时完成目标');
  if(o.convoy && !o.convoy.alive || (p.kind==='protect' || p.kind==='escort') && !mark?.alive)return lose('保护目标损失');
  if(!dt)return;
  const empty=!alive[1] && !o.waves;
  let done=false;
  if(o.waves && !alive[1])return;
  switch(p.kind){
    case 'secure':
      if(goal.control===0)o.objectiveTime+=dt;
      done=o.objectiveTime>=p.seconds;
      break;
    case 'hunt':
      done=!mark?.alive;
      break;
    case 'repel':
      o.objectiveTime=B.units.reduce((n,u)=>n+Number(!u.alive && u.team===1 && u.type!=='fpv'),0)-o.losses;
      done=empty || o.objectiveTime>=p.count;
      break;
    case 'protect':
      o.objectiveTime=B.t-o.phaseStart;
      done=o.objectiveTime>=p.seconds || empty;
      break;
    case 'escort':
      done=dist(mark,goal)<=goal.r;
      if(!done && !mark.hand && (!mark.order || !o.nextMove && mark.order.kind==='hold') && B.t>=o.nextMove){
        B.orderMove([mark.id],goal.x,goal.z);o.nextMove=B.t+3;
      }
      break;
    case 'cross':
      for(const u of B.veh)if(u.alive && u.team===0 && !u.T.ram && !u.T.awacs && dist(u,goal)<=goal.r)o.crossed.add(u.id);
      o.objectiveTime=o.crossed.size;
      done=o.crossed.size>=p.count;
      if(!done && !o.waves && o.objectiveTime+B.veh.filter(u=>fighting(u)&&u.team===0&&!o.crossed.has(u.id)).length<p.count)return lose('可撤离的单位不足');
      break;
  }
  if(!done)return;
  if(o.stage+1===o.mission.phases.length){
    o.reason='任务完成';o.stars=1+Number(B.t<=240)+Number(strength(B,0)>=.45);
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
    const targets=new Set(B.shots.filter(s=>s.kind==='missile' && !s.fooled && s.tgt?.alive &&
      s.team!==team && s.tgt.team===team && !s.tgt.flare && SM.hypot(s.x-s.tgt.x,s.y-s.tgt.y,s.z-s.tgt.z)<4).map(s=>s.tgt));
    if(!targets.size)return false;
    for(const u of targets){
      const n=u.flares,used=u.flareT;
      B.decoy(u); u.flares=n; u.flareT=used;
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
