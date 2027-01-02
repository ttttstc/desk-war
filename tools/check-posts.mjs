// node tools/check-posts.mjs — all built-in free battle maps and three scales.
import assert from 'node:assert/strict';
import {battlefields,table} from './battlefields.mjs';
import {Field,originalDesk,tableScale} from '../mirror/9/js/field.js';
import {SquadBattle} from '../mirror/9/js/squads.js';
import {SCALES} from '../mirror/9/js/operations.js';

const maps=[...battlefields([]),...Array.from(originalDesk,([id,scale])=>({id,s:table(id),scale}))];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const ratios=[];
for(const {id,s,scale} of maps){
  if(s.domain)continue;
  for(const ratio of SCALES.land){
    const field=new Field(s,tableScale(id,scale,ratio,1));
    const B=new SquadBattle(field,{army:[['ztz99a'],['abrams']],
      operations:true,human:2,viewer:[0,9],men:[0,0]});
    const {zones}=B.ops,{minx,maxx,minz,maxz}=field.bounds,h=B.half;
    const tag=id+' '+ratio;
    // A duel deals the sides by the seed of the battle. The places do not move with it.
    const other=new SquadBattle(field,{army:[['ztz99a'],['abrams']],operations:true,human:2,viewer:[0,9,1],men:[0,0]});
    assert(other.half.dx*h.dx+other.half.dz*h.dz<0,tag+' sides do not swap');
    for(const p of other.ops.zones)assert(zones.some(z=>distance(z,p)<1),tag+' a place moved with the sides');
    // Compare with the old perpendicular line after snapping around obstacles.
    const old=[-1,0,1].map(k=>{
      const offset=Math.min(maxx-minx,maxz-minz)*k*.43;
      const [x,z]=field.nearBerth(h.x-offset*h.dz,h.z+offset*h.dx,.56);
      return {x,z};
    });
    for(const i of [0,2]){
      const gain=distance(zones[i],zones[1])/distance(old[i],old[1]);
      // 3%, not 5%: on the shelves the places with the same way for both sides lie a little closer.
      assert(gain>1.03,tag+' adjacent spacing '+gain);
      ratios.push(gain);
    }
    for(const p of zones){
      assert(p.x>=minx+p.r && p.x<=maxx-p.r && p.z>=minz+p.r && p.z<=maxz-p.r,tag+' edge');
      assert(B.veh.every(u=>distance(p,u)>4*p.r),tag+' spawn');
    }
    if(id==='office'){
      const reverse=new SquadBattle(field,{army:[['ztz99a'],['abrams']],operations:true,human:2,viewer:[0,-9],men:[0,0]});
      const [a,b,c]=reverse.ops.zones;
      assert(distance(a,c)>1.8*Math.max(distance(a,b),distance(b,c)),tag+' opposite lanes');
    }
    // A* can return partial paths. Check physical connectivity independently.
    const seen=new Uint8Array(field.wall.length),q=[field.idx(zones[1].x,zones[1].z)];
    seen[q[0]]=1;
    for(let i=0;i<q.length;i++){
      const p=q[i],n=field.nx;
      for(const t of [p-1,p+1,p-n,p+n]){
        if(!seen[t] && !field.wall[t] && field.dist[t]>=.45 && Math.abs(p%n-t%n)<=1){
          seen[t]=1;q.push(t);
        }
      }
    }
    for(const p of [...B.veh,...zones])assert(seen[field.idx(p.x,p.z)],tag+' no route');
  }
}
ratios.sort((a,b)=>a-b);
console.log(ratios.length/2,'种地图与尺寸组合，间距增幅最小值、中位数、最大值',
  [ratios[0],ratios[ratios.length/2],ratios.at(-1)].map(n=>Math.round((n-1)*100)+'%'));
