import * as SM from './same.js';

const distance=(a,b)=>SM.hypot(a.x-b.x,a.z-b.z);
const weapons=new Set(['fire','burst','round','launch','mground','mgburst','beam','rail','plasma','pulse']);
export function recordFire(B,event,u){
  if(B.ops && u && weapons.has(event))u.lastFire=B.t;
}
export function recover(B,u,dt){
  // The limit is a ceiling, not a pool. Driving does not interrupt repairs.
  u.repairing=u.alive && !u.protected && !u.T.ram && u.type!=='fpv' &&
    u.hp>0 && u.hp<u.max*.4 && !u.beam && B.t-Math.max(u.hurt||0,u.lastFire||0)>=12;
  if(u.repairing)u.hp=Math.min(u.max*.4,u.hp+u.max*.005*dt);
}

// Remember independent shooters, not impacts in a machine gun burst.
export function impact(B,e,by,dx,dz,aspect){
  if(!B.ops?.land || !by || by.team===e.team || by.air || e.air || !e.T.arm)return;
  e.hitSide=aspect<-.6?'背击':aspect<=.6?'侧击':'';
  e.hitAt=B.t;
  if((e.crossReady||0)>B.t)return;
  const source=by.q||by;
  const hits=e.directions=(e.directions||[]).filter(h=>B.t-h.t<=4 && h.source!==source);
  if(hits.some(h=>dx*h.dx+dz*h.dz<=0)){
    e.suppressed=B.t+5;e.crossReady=B.t+10;e.directions=[];
  }else hits.push({source,t:B.t,dx,dz});
}

export function ambush(B,u,t){
  if(!B.ops?.land || u.air || !t || t.air || t.fake || !t.alive || u.order?.kind!=='hold' ||
    u.hand || Math.abs(u.v)>.08 || B.t<(u.nextAmbush||0) ||
    B.t-Math.max(u.order.t,u.lastFire||0,u.hurt||0)<4)return false;
  return u.concealed;
}
function conceal(B,u){
  if(u.order?.kind!=='hold' || Math.abs(u.v)>.08 || B.t<(u.nextAmbush||0)){
    u.hiddenSince=null;u.concealed=false;return;
  }
  const fx=B.ops.effects[1-u.team];
  if(fx.id==='scan' && fx.until>B.t){u.hiddenSince=null;u.concealed=false;return;}
  if(u.concealed)return;
  const seen=B.units.some(v=>v.alive && v.team!==u.team && distance(u,v)<(v.T.range?.[1]||7) && B.sees(v,u));
  if(seen)u.hiddenSince=null;
  else u.hiddenSince??=B.t;
  u.concealed=u.hiddenSince!=null && B.t-u.hiddenSince>=4;
}

function actors(B,ids){
  const selected=new Set(ids);
  return [...new Set(B.units.filter(u=>u.alive && selected.has(u.id)).map(u=>u.q||u))];
}
const members=u=>u.men?u.men.filter(m=>m.alive).map(m=>m.id):[u.id];
export function drawRoute(B,ids,path,target){
  if(!B.ops || !ids.length || !Array.isArray(path) || path.length<1 || path.length>5 ||
    !path.every(p=>Array.isArray(p) && p.length===2 && p.every(Number.isFinite) && B.f.idx(...p)>=0))return false;
  if(!B.orderMove(ids,...path[0]))return false;
  for(const u of actors(B,ids))if(u.order)u.order.route={rest:path.slice(1),target};
  return true;
}

// Prefer cover on the way back to the deployment area, with a fallback to home.
export function retreat(B,ids,auto=false){
  if(!B.ops)return false;
  let moved=false;
  for(const u of actors(B,ids)){
    const unit=u.men?u.men[0]:u;
    const home=B.ops.roster.find(s=>s.crew.includes(unit));
    if(!unit || !home || unit.hand)continue;
    unit.autonomous=false;
    let x=home.x,z=home.z;
    if(B.ops.land && !unit.air){
      const foes=B.veh.filter(v=>v.alive && v.team!==u.team && !v.air && !v.hid);
      const near=foes.sort((a,b)=>distance(a,u)-distance(b,u))[0];
      if(near){
        const a=SM.atan2(u.z-near.z,u.x-near.x);
        let best=-Infinity;
        for(const turn of [0,-.6,.6,-1,1]){
          const p=B.f.nearestOpen(u.x+8*SM.cos(a+turn),u.z+8*SM.sin(a+turn),u.men ? .12 : B.girth(u.r),2);
          if(!p)continue;
          const q={x:p[0],z:p[1]},score=Math.min(...foes.map(v=>distance(q,v)))-distance(q,home)*.35+
            (B.f.see(near.x,B.eye(near),near.z,q.x,B.f.ground(...p)+.25,q.z)?0:5);
          if(score>best){best=score;x=q.x;z=q.z;}
        }
      }
    }
    if(B.orderMove(members(u),x,z) && u.order){
      u.order.withdraw=true;u.order.autoRetreat=auto;u.nextRetreat=B.t+65;
      moved=true;
    }
  }
  return moved;
}
function follow(B,u){
  const o=u.order;
  if(!o || (!o.route && !o.withdraw))return;
  const radius=u.men?1.1:u.T.radar?Math.max(5,u.v*1.7):u.T.ship?1.8:.85;
  if(distance(o,u)>radius)return;
  const ids=members(u);
  if(o.withdraw){
    B.orderHold(ids);
    if(u.order && o.autoRetreat)u.order.resumeAt=B.t+30;
    return;
  }
  const {rest,target}=o.route;
  if(rest.length)drawRoute(B,ids,rest,target);
  else{
    delete o.route;
    const victim=B.units.find(v=>v.id===target && v.alive && v.team!==u.team && !v.hid && !v.screened &&
      (!(v.T.radar||v.T.mast)||v.tracked&&!v.faint));
    if(victim)B.orderAttack(ids,victim);
  }
}

export function maneuverStep(B,dt){
  if(!B.ops || B.over)return;
  for(const u of B.veh)if(u.alive){
    recover(B,u,dt);
    follow(B,u);
    if(u.order?.resumeAt && (B.t>=u.order.resumeAt || u.hp>=u.max*.4))B.orderFree([u.id]);
  }
  for(const q of B.squads||[])if(!q.gone)follow(B,q);
  if(!B.ops.land || B.t<(B.nextReview||0))return;
  B.nextReview=B.t+.5;
  for(const u of B.veh)if(u.alive && !u.air)conceal(B,u);
  for(const team of [0,1]){
    if(B.ops.mission && B.hands[team] || !B.wit(team))continue;
    const group=B.veh.filter(u=>u.team===team && u.alive && !u.air && !u.T.ram && !u.protected);
    if(group.length<2 || group.filter(u=>u.order?.withdraw||u.order?.resumeAt).length>=Math.max(1,Math.floor(group.length/4)))continue;
    const hurt=group.find(u=>!u.hand && (!B.hands[team] || !u.order || u.order.delegated) && u.hp<u.max*.3 && B.t>=(u.nextRetreat||0) && !u.order?.withdraw &&
      !B.ops.zones.some(p=>distance(p,u)<p.r && (p.contested || B.ops.win?.t>100)));
    if(hurt)retreat(B,[hurt.id],true);
  }
}
