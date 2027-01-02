// Tactical contacts are deliberately outside units, roster, collisions and scoring.
import * as SM from './same.js';
export const SMOKE_RADIUS=1.65;
export function obscured(B,a,b){
  if(!B.clouds?.length || a.air || b.air)return false;
  const dx=b.x-a.x,dz=b.z-a.z,d2=dx*dx+dz*dz;
  if(d2<1)return false;
  return B.clouds.some(p=>{
    const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/d2));
    return (a.x+t*dx-p.x)**2+(a.z+t*dz-p.z)**2<SMOKE_RADIUS**2;
  });
}
export function cast(B,team,kind,x,z){
  if(!B.ops?.land || !Number.isFinite(x) || !Number.isFinite(z) || B.f.idx(x,z)<0)return false;
  if(kind==='smoke'){
    (B.clouds??=[]).push({x,z,until:B.t+12});
    return true;
  }
  if(kind!=='feint')return false;
  const home=B.ops.roster.find(s=>s.team===team&&!s.air);
  if(!home)return false;
  const path=B.f.route(home.x,home.z,x,z,.28);
  if(!path?.length)return false;
  const column={guns:new Set(),until:B.t+18};
  for(let i=0;i<3;i++)(B.feints??=[]).push({
    column,team,x:home.x,z:home.z,y:B.f.ground(home.x,home.z),a:home.a,
    path:path.slice(),index:i,start:B.t+i,until:column.until,alive:true,fake:true,T:{size:1},v:0
  });
  return true;
}
const distance=(u,p)=>SM.hypot(u.x-p.x,u.z-p.z);
export function advance(B,dt){
  if(B.clouds?.length)B.clouds=B.clouds.filter(p=>p.until>B.t);
  if(!B.feints?.length)return;
  B.feints=B.feints.filter(p=>{
    const fx=B.ops.effects[1-p.team];
    if(!p.alive || B.t>=p.until || fx.id==='scan' && fx.until>B.t)return false;
    if(B.t<p.start)return true;
    if(B.units.some(u=>u.alive && !u.air && u.team!==p.team && distance(u,p)<(u.T.scout?6.5:3)))return false;
    const dest=p.path[0];
    if(dest && (p.path.length>1 || SM.hypot(dest[0]-p.x,dest[1]-p.z)>p.index)){
      const dx=dest[0]-p.x,dz=dest[1]-p.z,d=SM.hypot(dx,dz);
      if(d>.01)p.a=SM.atan2(dz,dx);
      const t=Math.min(1,dt/Math.max(.001,d));
      p.x+=dx*t;p.z+=dz*t;p.y=B.f.ground(p.x,p.z);p.v=1;
      if(t===1)p.path.shift();
    }else p.v=0;
    return true;
  });
}
// The decoys compete only for automatic direct fire. No retargeting of orders.
export function lure(B,u){
  if(!B.feints?.length || u.air || u.order?.kind==='attack' || u.order?.withdraw ||
      !['shell','round'].includes(u.T.gun?.kind) || u.T.aa || u.cool>.8)return null;
  for(const p of B.feints){
    if(!p.alive || p.team===u.team || B.t<p.start || distance(u,p)>u.T.range[1] || !B.sees(u,p))continue;
    const guns=p.column.guns;
    if(guns.has(u.id) || guns.size<2){guns.add(u.id);return p;}
  }
  return null;
}
// A projectile can reveal an illusion but continues on its physical trajectory.
export function reveal(B,s,dx,dy,dz,end){
  if(s.kind!=='shell' && s.kind!=='round')return;
  for(const p of B.feints){
    if(!p.alive || p.team===s.team || B.t<p.start)continue;
    const x=p.x-s.x,y=p.y+.2-s.y,z=p.z-s.z,t=Math.min(end,Math.max(0,x*dx+y*dy+z*dz));
    if(SM.hypot(x-dx*t,y-dy*t,z-dz*t)<.42)p.alive=false;
  }
}
