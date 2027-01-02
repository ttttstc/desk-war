// Miniature interception game. Distances and times are tuned for the table.
// Both the pilot and the squadron use these tracks, launch gates and reloads.
import * as SM from './same.js';
import { armOf, choose, rearm, left, spent } from './arms.js';

const dist = (a,b) => SM.hypot(a.x-b.x,a.z-b.z);
const wrap = a => SM.atan2(SM.sin(a),SM.cos(a));
const cap = (v,m) => Math.min(m,Math.max(-m,v));
export const radarRange = (u,time) => u.T.radar * (u.scanUntil>time ? 1.35 : 1);
export const acquireTime = t => t?.linked ? .45 : .92;
/** A stealthy target has to be closer for a radar missile; a heat seeker does not care. */
export const lockRange = (u,t,arm=armOf(u)) => u.T.lock * (arm?.reach||1) * (t?.linked ? 1.2 : 1) * (arm?.family==='dog' ? 1 : t?.T?.sig||1);
/** seconds of steady aim this missile needs */
export const seekTime = (u,t) => acquireTime(t) * (armOf(u)?.seek||1);
export const visible = (u,team) => u.team===team || !u.screened && (!u.T.radar && !u.T.mast || !!u.tracked);

export function sweep(B) {
  if (B.t<B.nextSweep) return;
  B.nextSweep=B.t+.16;
  for (const t of B.veh) {
    if (!t.alive) continue;
    // A contact on the rim of the radar does not blink: it is lost a little later.
    // With two sides a target has just one hostile track. No third-party
    // observer is allowed to reveal it to the team that owns the contact.
    const held=t.tracked;
    t.tracked=t.linked=false;
    if(t.screened)continue;
    const fx=B.ops?.effects[1-t.team];
    if(fx?.id==='scan' && B.t<fx.until)t.tracked=t.linked=true;
    for (const u of B.veh) {
      if (!u.alive || u.team===t.team || dist(u,t)>Math.max(20,radarRange(u,B.t)*(t.T.sig||1))*(held?1.05:1)) continue;
      t.tracked=true;
      if (u.T.awacs) { t.linked=true; break; }
    }
    // The side's plot keeps the last observed place and course, never the
    // live position. Search patterns start there.
    if(t.tracked)t.seen={x:t.x,z:t.z,vx:t.vx,vz:t.vz,t:B.t,n:0};
  }
}

/** near the aircraft one's own side has to protect */
const threat=(B,u,t)=>{const m=B.ops?.mark;return !u.team && m?.alive && m.team===0 && t.T.fighter && dist(t,m)<95;};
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
const MEMORY=120;
export function lastSeen(B,t) {
  const s=t?.alive && !t.tracked && t.seen;
  if (!s || B.t-s.t>MEMORY) return null;
  const run=Math.min(10,B.t-s.t), r=s.n ? 24+18*s.n : 0, b=B.f.bounds;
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
  if (best && dist(u,spot)<18 && B.t>(best.seen.next||0)) {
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
  // Unassigned fighters defend their sector. Free delegates the full search.
  const local=(B.ops?.mission || B.ops?.difficulty==='hard') && B.hands[u.team] && !u.autonomous && !u.order && T.fighter;
  const post=u.order?.kind==='hold' ? u.order : local ? (u.sector??={x:u.x,z:u.z}) : null;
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
    const dz=Math.min(30,b.maxz*.55);
    if (!u.orbit) u.orbit=u.side;
    const z=cap(station.z+u.orbit*dz,b.maxz-4);
    if (Math.abs(u.z-z)<3) u.orbit*=-1;
    a=SM.atan2(z-u.z,station.x-u.x);
  } else if (t) {
    const d=dist(u,t), bearing=SM.atan2(t.z-u.z,t.x-u.x);
    if (d<15 && !(u.extend>B.t)) u.extend=B.t+7;
    if (u.extend>B.t || spent(u)) {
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
    if (Math.abs(u.x-(u.reverse?-x:x))<11){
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
  rearm(u,dt);
  // Unassigned patrols conserve their long-range missiles for self-defence.
  if(B.ops?.difficulty==='hard' && u.team===B.ops.player && !h && !u.order && !u.autonomous && t && dist(u,t)>18)return;
  if (h?.swap) {
    const n=T.arms.length;
    choose(u,(u.pick+h.swap+n)%n);h.swap=0;
  } else if (!h && t?.alive && t.tracked && B.t>=(u.sort||0)) {
    // The shortest missile that still reaches; an empty rail is passed over.
    u.sort=B.t+.8;
    let best=-1, score=1e9;
    T.arms.forEach((a,i)=>{
      const ready=left(u,i) && (i===u.pick?u.cool2:u.stores[i].cool)<=.8;
      const far=dist(u,t)>lockRange(u,t,a)*.96;
      const q=(ready?0:40)+(far?20-a.reach:a.reach*4);
      if(q<score){score=q;best=i;}
    });
    if(best>=0)choose(u,best);
  }
  const d=t?.alive && t.tracked ? dist(u,t) : Infinity;
  const bearing=d<Infinity && Math.abs(wrap(SM.atan2(t.z-u.z,t.x-u.x)-u.a))<armOf(u).cone;
  const canLock=bearing && d<=lockRange(u,t);
  const delay=seekTime(u,t);
  // Thrust shakes off the radar as well: the lock slips while the target burns.
  const slip=canLock && t.boosting && d>4;
  u.acquired=canLock ? Math.max(0,Math.min(delay+.4,(u.tracking===t ? u.acquired : 0)+(slip ? -(.7+Math.abs(t.roll)) : 1)*dt)) : 0;
  u.tracking=canLock ? t : null;
  if (h) {
    if (!t) h.reason='搜索航迹';
    else if (!canLock) h.reason='超出锁定范围';
    else if (u.acquired<delay) h.reason='正在锁定';
    else h.reason=(t.linked?'预警引导':'雷达锁定')+' · '+Math.round(d);
  }
  if (!canLock || u.acquired<delay || B.over || u.cool2>0 || !u.racks ||
      (h ? !h.alt : u.leg!=='intercept' && u.leg!=='vector' || u.inward)) return;
  // One attack at a time on an aircraft that a player flies, and a breather
  // after each one that was shaken off.
  const seat=!h && !!t.hand;
  if (seat && (t.relief>B.t || B.shots.some(s=>s.kind==='missile' && s.tgt===t && s.team===u.team))) return;
  const g=armOf(u), n=seat ? 1 : Math.min(u.racks,g.n);
  u.racks-=n;
  u.cool2=u.racks ? g.reload*(.92+B.rand()*.16) : g.rearm;
  u.extend=B.t+6.6+B.rand()*2;
  u.loud=B.t+2;
  for (let k=0;k<n;k++) B.queue.push({t:k*g.gap,f:()=>{
    if (u.alive && t.alive && !B.over) B.missile(u,g,t,k%2?.22:-.22,k);
  }});
}
