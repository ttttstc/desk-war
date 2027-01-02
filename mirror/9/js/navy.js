// A sortie is part of its carrier's purchase, never a permanent extra unit.
// The launch run and the landing pass are in the moving deck's coordinates.
import * as SM from './same.js';
import { wingStrike } from './shipwar.js';

const limit = (v,a,b) => Math.max(a,Math.min(b,v));
const wrap = a => SM.atan2(SM.sin(a),SM.cos(a));
const along = (u,d) => [u.x + d*SM.cos(u.a), u.z + d*SM.sin(u.a)];
const dist = (a,b) => SM.hypot(a.x-b.x,a.z-b.z);

// Ship weapons have independent aiming and reload cycles. Cruising missiles
// can clear low cover. Torpedoes commit to one bearing and can be dodged.
export function salvos(B,u,t) {
  const T=u.T, h=u.hand;
  if (B.over || !t?.alive || !t.T.ship || t.team===u.team) return;
  const d=dist(u,t), tube=T.torpedo;
  if (!tube || !u.tubes || h && !h.tube || u.tubeCD>0 || d<1.8 || d>tube.range) return;
  const lead=d/tube.v;
  const a=SM.atan2(t.z+SM.sin(t.a)*t.v*lead-u.z,t.x+SM.cos(t.a)*t.v*lead-u.x);
  const c=SM.cos(a), s=SM.sin(a), x=u.x+c*.29, z=u.z+s*.29;
  if (!h && B.f.hit(x,.033,z,x+c*d,.033,z+s*d)) return;
  u.tubes--;u.tubeCD=tube.reload;
  B.shots.push({id:++B.uid,kind:'torpedo',x,y:.033,z,vx:c*tube.v,vy:0,vz:s*tube.v,
    g:0,tgt:t,dmg:tube.dmg,splash:.59,team:u.team,by:u,life:tube.range/tube.v,age:0});
  B.emit('torpedo',{u,x,z});
}

export function launchWing(B,u,t) {
  if (!u.wingAmmo || !t?.alive || B.over || u.cool > 0 || dist(u,t) > u.T.range[1] ||
      B.jets.filter(j => j.carrier === u && j.alive).length >= u.T.deck) return;
  const [x,z] = along(u,-.57);
  const j = {id:++B.uid,type:u.wing || u.T.carrier,team:u.team,carrier:u,target:t,alive:true,
    x,y:.193,z,dx:SM.cos(u.a),dz:SM.sin(u.a),speed:0,heading:u.a,
    bank:0,pitch:0,sig:u.T.sigs[u.wing || u.T.carrier],hp:84,phase:'launch',elapsed:0,age:0,fired:0};
  j.payload=Math.min(u.wingAmmo,u.T.gun.n);u.wingAmmo-=j.payload;
  B.jets.push(j);
  u.cool = u.T.gun.reload; u.loud = B.t + 2.6;
  B.emit('jet',{team:j.team,jet:j,x,z});
}
function strike(B,j) {wingStrike(B,j);j.fired++;}

/** Return true when a plane has landed or left after losing its carrier. */
export function flyWing(B,j,dt) {
  const u=j.carrier;
  j.age+=dt; j.elapsed+=dt;
  const phase = s => { j.phase=s; j.elapsed=0; };
  if (!u.alive && j.phase!=='exit') phase('exit');
  if (j.phase==='launch') {
    const s = Math.min(1,j.elapsed/.93);
    [j.x,j.z]=along(u,-.57+1.55*s*s);
    j.y=.193+Math.max(0,s-.73)**2 * (u.type==='queen'||u.type==='kuznetsov'?1.09:.49);
    j.heading=u.a; j.pitch=.24*s*s; j.dx=SM.cos(j.heading); j.dz=SM.sin(j.heading);
    j.speed=3.33*s;
    if (s>=1) phase('attack');
    return false;
  }
  if (j.phase==='attack' && !j.target.alive) {
    const next=B.alive(1-u.team).filter(q=>q.T.ship).sort((a,b)=>dist(j,a)-dist(j,b))[0];
    if (next && !j.fired) j.target=next;
    else phase('return');
  }
  if (j.phase==='land') {
    // Capture from behind, follow the moving deck along the final glide.
    const s=Math.min(1,j.elapsed/1.39);
    const [x,z]=along(u,-.26);
    j.x=j.from[0]*(1-s)+x*s; j.z=j.from[1]*(1-s)+z*s;
    j.y=.193+(j.from[2]-.193)*(1-s)**1.7;
    j.heading+=wrap(u.a-j.heading)*Math.min(1,dt*4);
    j.dx=SM.cos(j.heading); j.dz=SM.sin(j.heading); j.bank*=Math.max(0,1-6*dt);
    j.pitch=-.18*(1-s);
    if (s>=1) {
      j.alive=false;
      u.wingAmmo+=j.payload-j.fired;
      u.cool=Math.max(u.cool,u.T.gun.reload*.38);
      B.emit('land',{jet:j,u});
      return true;
    }
    return false;
  }
  const attack=j.phase==='attack', exit=j.phase==='exit';
  const [x,z]=attack ? [j.target.x,j.target.z] : along(u,-3.4);
  const d=SM.hypot(x-j.x,z-j.z), err=wrap(SM.atan2(z-j.z,x-j.x)-j.heading);
  const turn=exit ? 0 : limit(err*2.75,-1.67,1.67);
  j.heading=wrap(j.heading+turn*dt);
  j.bank+=(turn*.59-j.bank)*Math.min(1,dt*3.6);
  j.dx=SM.cos(j.heading); j.dz=SM.sin(j.heading);
  const height=exit ? 5.9 : attack ? 2.39 : limit(.58+d*.24,.74,2.65);
  j.pitch+=(limit((height-j.y)*.63,-.39,.51)-j.pitch)*Math.min(1,dt*4);
  j.speed+=((attack||exit?5.6:limit(d*.8,1.6,5.4))-j.speed)*Math.min(1,dt*2.8);
  const speed=j.speed*SM.cos(j.pitch);
  j.x+=j.dx*speed*dt; j.z+=j.dz*speed*dt;
  j.vy=SM.sin(j.pitch)*j.speed; j.y+=j.vy*dt;
  if (exit) return j.elapsed>3;
  if (attack) {
    if (j.y>1 && d<27 && (Math.abs(err)<.53 || j.fired) && B.t>=(j.next || 0)) {
      strike(B,j);j.next=B.t+.3;
      if (j.fired>=j.payload) phase('return');
    } else if (j.elapsed>48) phase('return');
  } else if (d<.72 || j.elapsed>70) {
    j.from=[j.x,j.z,j.y];
    phase('land');
  }
  return false;
}
