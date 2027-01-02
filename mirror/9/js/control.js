// Direct control in solo battles. The UI only sets intent. Motion, targeting,
// weapon state and cooldowns are evaluated in simulation time.
import { strike, plotted } from './shipwar.js';
import * as SM from './same.js';
import { intercept, visible } from './airspace.js';
import { launchWing, salvos } from './navy.js';

const cap = (v,a,b) => Math.max(a,Math.min(b,v));
const wrap = a => SM.atan2(SM.sin(a),SM.cos(a));
export const controllable = (u,team) => u?.alive && u.team===team && u.type!=='fpv';

export function release(B) {
  const u=B?.driver;
  if (!u) return;
  const post=u.hand?.post;
  u.hand=null;
  // A guard goes back to guarding, where the player left it.
  if (post && u.alive && !u.order) u.order={...post,x:u.x,z:u.z,t:B.t};
  if (u.T.fighter) u.boosting=false;
  u.path=u.tgt=u.foe=u.mark=u.mt=u.prey=null;
  u.think=u.look=u.slook=u.mlook=u.aimT=0;
  if (u.man) { u.q.think=0; u.mode='ready'; u.set=0; u.sure=0; }
  if (u.T.copter) u.leg=null;
  B.driver=null;
}

export function take(B,u,team) {
  if (!B || B.over || !controllable(u,team) || !B.units.includes(u)) return false;
  release(B);
  const post=u.order?.kind==='hold' ? {kind:'hold'} : null;
  u.path=u.goal=u.order=u.tgt=u.foe=u.mark=null;
  u.hand={yaw:u.a+(u.tur||0),pitch:u.T.plane ? u.g||0 : u.air ? -.13 : -.025,
    gas:0,turn:0,climb:0,steer:0,fire:false,alt:false,flare:false,boost:false,lock:null,reason:'',post};
  // Taken over behind cover, a helicopter first climbs to where it can see.
  if (u.air && !u.T.plane) u.hand.altitude=Math.max(u.y,u.T.alt0);
  u.trigger=u.special=0;
  B.driver=u;
  return true;
}

export function targetInSight(B,u) {
  const h=u.hand, T=u.T, air=T.plane, guided=air || T.ship || T.jam;
  const yaw=air ? u.a : h.yaw, pitch=air ? u.g||0 : h.pitch;
  if (T.fighter || T.mast) {
    if (h.cycle) {
      const tracks=B.veh.filter(v=>v.alive && v.team!==u.team && visible(v,u.team));
      h.designated=tracks[(tracks.indexOf(h.designated||h.lock)+1)%tracks.length]||null;
      h.cycle=false;
    }
    if (!h.designated?.alive || !visible(h.designated,u.team)) h.designated=null;
  }
  // The plot holds a chosen contact, wherever the captain is looking.
  if (T.mast && h.designated) return h.lock=h.designated;
  let best=null, score=1e6;
  const eye=B.eye(u);
  for(const t of B.units) {
    if (h.designated && h.designated!==t) continue;
    if (!t.alive || t.team===u.team || t.hid || !visible(t,u.team) || t.type==='fpv' && T.ship) continue;
    if (!u.man && !T.jam && !T.ram && !B.canHit(u,t)) continue;
    const dx=t.x-u.x,dz=t.z-u.z, d=SM.hypot(dx,dz);
    if (!T.fighter && d>Math.max(28,(T.mast||0)*1.75,T.lock||0,(T.range?.[1]||0)*1.45)) continue;
    const a=wrap(SM.atan2(dz,dx)-yaw), p=SM.atan2(B.mid(t)-eye,d)-pitch;
    const off=SM.hypot(a,p), radius=(t.man?.13:t.T.size*.31)/Math.max(.42,d);
    if (off>(guided?.36:.125)+Math.min(radius,.32)) continue;
    const q=off+(T.mast?.0008:.0032)*d-(h.lock===t?.025:0);
    if(q<score && (T.ship || T.rod || T.gun.kind==='rocket' || u.mort || B.sees(u,t))) {
      best=t; score=q;
    }
  }
  h.lock=best;
  return best;
}

export function controlStep(B,u,dt,flareWait) {
  const h=u.hand;
  h.reason='';
  if (h.flare && u.flares>0 && B.t-u.flareT>=flareWait) B.decoy(u);
  if (u.T.jam) {
    u.cool-=dt;
    if(h.fire && u.cool<=0) {
      u.pulseUntil=B.t+2.8;u.cool=13;
      B.emit('pulse',{u});
    }
  }
  if (u.T.ram && h.fire) B.burst(u,null);
}

export function hover(B,u,dt) {
  const h=u.hand, T=u.T, f=B.f, b=f.bounds;
  const speed=T.speed / Math.max(1,SM.hypot(h.gas,h.turn));
  const c=SM.cos(h.yaw),s=SM.sin(h.yaw);
  const ax=(h.gas*c-h.turn*s)*speed, az=(h.gas*s+h.turn*c)*speed;
  u.vx+=(ax-u.vx)*Math.min(1,dt*3);
  u.vz+=(az-u.vz)*Math.min(1,dt*3);
  u.x=cap(u.x+u.vx*dt,b.minx+.28,b.maxx-.28);
  u.z=cap(u.z+u.vz*dt,b.minz+.28,b.maxz-.28);
  u.a=wrap(u.a+cap(wrap(h.yaw-u.a)*5,-T.turn,T.turn)*dt);
  const floor=Math.max(0,f.solid(u.x,u.z),f.solid(u.x+u.vx*.4,u.z+u.vz*.4));
  h.altitude=cap((h.altitude??u.y)+h.climb*dt*1.52,.65,Math.max(T.alt0*1.7,3.4));
  u.y+=cap(Math.max(floor+.69,h.altitude)-u.y,-1.58*dt,2.3*dt);
  u.pitch+=(-h.gas*.14-u.pitch)*Math.min(1,dt*5);
  u.roll+=(h.turn*.25-u.roll)*Math.min(1,dt*5);
}

export function manualGunner(B,u,dt,gravity) {
  const h=u.hand, T=u.T, g=T.gun;
  if (u.beam) B.beam(u,dt);
  if (u.charge) B.charging(u,dt);
  const blind=u.blind>B.t, t=blind?null:targetInSight(B,u);
  u.tgt=t;
  const d=t?SM.hypot(t.x-u.x,t.z-u.z):Infinity;
  const reach=(t?.air && T.up) || T.range[1];
  if(T.fighter) {
    u.tur=0; u.gp=u.g||0; u.mark=t;
    intercept(B,u,t,dt);
    return;
  }
  if(T.mast && h.radar) {u.emit=!u.emit;h.radar=false;}
  if(T.carrier) {
    if(T.wingOptions && h.swap) {
      const wings=T.wingOptions;
      u.wing=wings[(wings.indexOf(u.wing || T.carrier)+1)%wings.length];
    }
    h.swap=0;
    if(!u.wingAmmo) h.reason='空射弹耗尽';
    else if(!t) h.reason='等待目标';
    else if(!plotted(t)) h.reason='只有电磁信号 · 开雷达或靠近';
    else if(d>reach) h.reason='超出航程';
    else if(h.fire) launchWing(B,u,t);
    return;
  }
  if (T.ship) {
    // One key for everything that is short of the missiles: guns and tubes.
    h.tube=h.fire;
    strike(B,u,t,dt);
    salvos(B,u,t);
  }
  const plane=T.plane, indirect=T.rod || g.kind==='rocket';
  const free=g.kind==='shell' || g.kind==='round';
  const use=t && d<=reach*1.08;
  let aim=h.yaw, pitch=h.pitch;
  if (use && !plane) {
    const time=g.v ? d/g.v : 0;
    const vx=t.air||t.man ? t.vx : SM.cos(t.a)*t.v;
    const vz=t.air||t.man ? t.vz : SM.sin(t.a)*t.v;
    aim=SM.atan2(t.z+vz*time-u.z,t.x+vx*time-u.x);
    pitch=SM.atan2(B.mid(t)-B.eye(u)+(g.kind==='shell'?gravity*time*time*.5:0),d);
    if(T.rod) {
      if(u.laid!==t || (u.lay-=dt)<=0) {
        u.laid=t; u.lay=.3; u.fly=B.lobbed(u,t);
        u.rise=u.fly?Math.min(1.45,SM.atan2(u.fly.vy,d/u.fly.T)):.9;
      }
      pitch=u.rise;
    } else if(g.kind==='rocket') pitch=.62;
  }
  if (plane) {
    u.tur=0; u.gp=u.g||0; u.mark=t;
  } else {
    const slew=T.slew||T.turn;
    u.tur=wrap(u.tur+cap(wrap(aim-u.a-u.tur),-slew*dt,slew*dt));
    const limit=T.fix || (u.air?.4:Math.PI);
    u.tur=cap(u.tur,-limit,limit);
    u.gp+=cap(cap(pitch,u.air?-1.1:-.3,T.rod?1.45:.67)-u.gp,-1.6*dt,1.6*dt);
  }
  const ready=plane || Math.abs(wrap(aim-u.a-u.tur))<.086;
  const close=d<(g.standoff || (indirect?T.range[0]*.7:0));
  const stop=T.rod && Math.abs(u.v)>.1 || g.kind==='rail' && Math.abs(u.v)>.25;
  if (T.ship) {if(h.fire && d>reach) h.reason='舰炮射程外';}
  else if (blind) h.reason='受到干扰';
  else if(stop) h.reason='停车射击';
  else if(!ready) h.reason=T.fix?'转动车身':'正在瞄准';
  else if(close) h.reason='距离过近';
  else if(!t && !free) h.reason='瞄准目标';
  else if(t && !use && !(plane && d<T.lock)) h.reason='射程外';
  else if(T.rod && (!u.fly || Math.abs(u.gp-u.rise)>.05)) h.reason='调整弹道';
  else if(u.charge) h.reason='正在蓄能';
  // A tap in the last second of loading, or while the turret still turns,
  // fires as soon as the gun can.
  if(h.fire) u.trigger=B.t+.8+Math.max(0,Math.min(1,u.cool));
  if(h.alt) u.special=B.t+.8+Math.max(0,Math.min(1,u.cool2));
  if(B.over || blind || stop || u.charge || u.beam || !ready) return;
  if(!T.ship && B.t<u.special && T.alt && u.cool2<=0 && (!T.alt.shared || u.cool<=0) && u.racks>0) {
    const a=T.alt;
    if(!t || d>(T.lock||reach)) h.reason='进入锁定范围';
    else if(!plane && (d<=2.5 || t.man && T.alt.shared)) h.reason='改用主炮';
    else {
      const n=Math.min(a.n||1,u.racks);
      u.cool2=a.reload*(a.shared?1:.8+B.rand()*.5);
      if (a.shared) u.cool=g.reload*(.85+B.rand()*.35);
      u.loud=B.t+2; u.racks-=n; u.special=0;
      for(let i=0;i<n;i++) B.queue.push({t:i*(a.gap||0), f:()=>{
        if(u.alive) B.missile(u,a,t,a.shared?0:i%2?.22:-.22,i);
      }});
      return;
    }
  }
  if(!(B.t<u.trigger) || u.cool>0 || close || !free && !use || T.rod && (!u.fly || Math.abs(u.gp-u.rise)>.05)) return;
  if(g.kind==='rail' && B.inLine(u,t.x,t.z)[1]) {h.reason='友军挡住射线';return;}
  u.trigger=0;
  B.shoot(u,g,t);
}
