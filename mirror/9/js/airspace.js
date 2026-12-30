// Miniature interception game. Distances and times are tuned for the table.
// Both the pilot and the squadron use these tracks, launch gates and reloads.
import * as SM from './same.js';

const dist = (a,b) => SM.hypot(a.x-b.x,a.z-b.z);
const wrap = a => SM.atan2(SM.sin(a),SM.cos(a));
const cap = (v,m) => Math.min(m,Math.max(-m,v));
export const radarRange = (u,time) => u.T.radar * (u.scanUntil>time ? 1.35 : 1);
export const acquireTime = t => t?.linked ? .45 : .92;
export const lockRange = (u,t) => u.T.lock * (t?.linked ? 1.2 : 1);
export const visible = (u,team) => u.team===team || !u.screened && (!u.T.radar || !!u.tracked);

export function sweep(B) {
  if (B.t<B.nextSweep) return;
  B.nextSweep=B.t+.16;
  for (const t of B.veh) {
    if (!t.alive) continue;
    // With two sides a target has just one hostile track. No third-party
    // observer is allowed to reveal it to the team that owns the contact.
    t.tracked=t.linked=false;
    if(t.screened)continue;
    const fx=B.ops?.effects[1-t.team];
    if(fx?.id==='scan' && B.t<fx.until)t.tracked=t.linked=true;
    for (const u of B.veh) {
      if (!u.alive || u.team===t.team || dist(u,t)>radarRange(u,B.t)) continue;
      t.tracked=true;
      if (u.T.awacs) { t.linked=true; break; }
    }
    // The side's plot keeps the last observed place and course, never the
    // live position. Search patterns start there.
    if(t.tracked)t.seen={x:t.x,z:t.z,vx:t.vx,vz:t.vz,t:B.t,n:0};
  }
}

/** near the aircraft one's own side has to protect */
const threat=(B,u,t)=>{const m=B.ops?.mark;return !u.team && m?.alive && m.team===0 && t.T.fighter && dist(t,m)<62;};
export function vector(B,u) {
  const ordered=B.marked(u);
  if (u.T.awacs) { u.tgt=null; return; }
  // A fresh contact starts the next search from the enemy's side again.
  const engage=t=>{u.tgt=t;u.reverse=false;u.searchLeg=0;};
  if (ordered?.tracked) { engage(ordered); return; }
  let best=null, score=Infinity;
  for (const t of B.veh) {
    if (!t.alive || t.team===u.team || !t.tracked) continue;
    // An attacker goes for the aircraft the mission is about.
    let q=dist(u,t)-(t===u.tgt?5:0)-(u.team && t===B.ops?.mark ? 6 : 0)-(threat(B,u,t) ? 14 : 0);
    // Split a patrol across contacts unless the player orders focus fire.
    for (const p of B.veh) if (p!==u && p.alive && p.team===u.team && p.tgt===t) q+=7;
    if (q<score) { best=t; score=q; }
  }
  if(best)engage(best); else u.tgt=null;
}

/** Where to look for a contact that dropped off the plot: along its last
 * course, then outwards round that place. Only observed data goes in. */
const MEMORY=80;
export function lastSeen(B,t) {
  const s=t?.alive && !t.tracked && t.seen;
  if (!s || B.t-s.t>MEMORY) return null;
  const run=Math.min(10,B.t-s.t), r=s.n ? 15+11*s.n : 0, b=B.f.bounds;
  return {x:cap(s.x+s.vx*run+r*SM.cos(s.n*2.4),b.maxx-9),
    z:cap(s.z+s.vz*run+r*SM.sin(s.n*2.4),b.maxz-9)};
}
function trail(B,u) {
  const ordered=B.marked(u);
  let best=null, spot=null, score=Infinity;
  for (const t of B.veh) {
    if (t.team===u.team) continue;
    const p=lastSeen(B,t);
    if (!p) continue;
    const q=dist(u,p)+.5*(B.t-t.seen.t)-(t===ordered?500:0);
    if (q<score) { best=t; spot=p; score=q; }
  }
  if (best && dist(u,spot)<11 && B.t>(best.seen.next||0)) {
    best.seen.n++; best.seen.next=B.t+1;
    spot=lastSeen(B,best);
  }
  return spot;
}

export function patrol(B,u) {
  const T=u.T, b=B.f.bounds, sign=u.team ? -1 : 1;
  let order=u.order?.kind==='move' ? u.order : null;
  const t=u.tgt?.alive && u.tgt.tracked ? u.tgt : null;
  u.mark=t;
  // No tail chase. After launch extend on a diagonal before turning back.
  // If a pass was missed, break early enough to avoid merging nose to nose.
  let a, leg;
  if (order && (dist(u,order)<Math.max(4,u.v*1.6) || B.late(u,40))) {
    // Arrived. The controller keeps its new station. Fighters cover the place
    // for a while, so an ordered escort does not wander off at once.
    if (T.awacs) { u.station={x:order.x,z:order.z}; u.order=null; }
    else u.order={kind:'hold',x:order.x,z:order.z,t:B.t,until:B.t+22};
    order=null;
  }
  const post=u.order?.kind==='hold' ? u.order : null;
  if (post && post.until<B.t) u.order=null;
  // Advancing or guarding aircraft engage what comes within reach. A plain
  // move keeps its course and only takes the shots that offer themselves.
  const reach=t && T.fighter && dist(u,t)<lockRange(u,t)*1.3 &&
    (!order && !post || order?.adv || post && dist(t,post)<lockRange(u,t)*1.5);
  if (T.fighter && u.extend>B.t && t && (!order || order.adv)) {
    leg='extend';
    a=SM.atan2(t.z-u.z,t.x-u.x)+u.side*2.48;
  } else if (order && !reach) {
    leg='vector';
    a=SM.atan2(order.z-u.z,order.x-u.x);
  } else if (T.awacs || post && !reach) {
    leg='patrol';
    const station=!T.awacs && post || u.station || {x:-sign*b.maxx*.62,z:0};
    const dz=Math.min(16,b.maxz*.55);
    if (!u.orbit) u.orbit=u.side;
    const z=cap(station.z+u.orbit*dz,b.maxz-4);
    if (Math.abs(u.z-z)<3) u.orbit*=-1;
    a=SM.atan2(z-u.z,station.x-u.x);
  } else if (t) {
    const d=dist(u,t), bearing=SM.atan2(t.z-u.z,t.x-u.x);
    if (d<13 && !(u.extend>B.t)) u.extend=B.t+5.5;
    if (u.extend>B.t || !u.racks) {
      leg='extend';
      a=bearing+u.side*2.48;
    } else {
      leg='intercept';
      a=bearing;
    }
  } else {
    leg='search';
    const spot=trail(B,u);
    if (spot) {
      u.leg=leg;
      return cap(wrap(SM.atan2(spot.z-u.z,spot.x-u.x)-u.a)*1.75,T.turn);
    }
    // Sweep the empty sector. Losing a track never reveals its new position.
    const x=sign*b.maxx*.77;
    // On reaching the edge search across the previous leg. Staying on the
    // original lane indefinitely left isolated aircraft outside radar range.
    if (Math.abs(u.x-(u.reverse?-x:x))<6){
      u.reverse=!u.reverse;
      u.searchLeg=(u.searchLeg||0)+1;
    }
    const z=u.searchLeg ? (u.searchLeg%3-1)*b.maxz*.56*u.side : u.lane;
    a=SM.atan2(z-u.z,(u.reverse?-x:x)-u.x);
  }
  u.leg=leg;
  return cap(wrap(a-u.a)*1.75,T.turn);
}

export function scan(B,u) {
  if (B.over || u.cool>0 || (u.hand ? !u.hand.fire : B.t<5)) return;
  u.cool=u.T.gun.reload; u.scanUntil=B.t+8;
  B.nextSweep=0;
}

export function intercept(B,u,t,dt) {
  const T=u.T, h=u.hand;
  if (!u.racks && u.cool2<=0) u.racks=T.racks;
  const d=t?.alive && t.tracked ? dist(u,t) : Infinity;
  const bearing=d<Infinity && Math.abs(wrap(SM.atan2(t.z-u.z,t.x-u.x)-u.a))<.41;
  const canLock=bearing && d<=lockRange(u,t);
  u.acquired=canLock ? (u.tracking===t ? u.acquired+dt : dt) : 0;
  u.tracking=canLock ? t : null;
  const delay=acquireTime(t);
  if (h) {
    if (!t) h.reason='搜索航迹';
    else if (!canLock) h.reason='超出锁定范围';
    else if (u.acquired<delay) h.reason='正在锁定';
    else h.reason=(t.linked?'预警引导':'雷达锁定')+' · '+Math.round(d);
  }
  if (!canLock || u.acquired<delay || B.over || u.cool2>0 || !u.racks ||
      (h ? !h.alt : u.leg!=='intercept' && u.leg!=='vector' || u.inward)) return;
  const g=T.alt, n=Math.min(u.racks,g.n);
  u.racks-=n;
  u.cool2=u.racks ? g.reload*(.92+B.rand()*.16) : 19;
  u.extend=B.t+5.4+B.rand()*1.6;
  u.loud=B.t+2;
  for (let k=0;k<n;k++) B.queue.push({t:k*g.gap,f:()=>{
    if (u.alive && t.alive && !B.over) B.missile(u,g,t,k%2?.22:-.22,k);
  }});
}
