import { layout, WIDTH, DEPTH } from './campaigns.js';
import { paint } from './cartography.js';
import { elevation, lineDistance, water } from './terrain.js';

const kx=29.06/WIDTH,kz=13.57/DEPTH;
const project=(x,z)=>[-5.6+x*kx,-7.65+z*kz];
function rect(x,z,w,d,height){
  return {points:[project(x,z),project(x+w,z),project(x+w,z+d),project(x,z+d)],height};
}

// The squad engine expects convex outlines. Coalesce identical scan lines so a
// river never becomes one convex wall spanning both of its bridges.
export function outlines(plan){
  const polys=plan.blocks.map(b=>rect(b.x-b.w/2,b.z-b.d/2,b.w,b.d,b.h*1.82));
  if(!plan.rivers.length)return polys;
  const bands=[],res=5;
  let above=new Map();
  for(let j=0;j<DEPTH*res;j++){
    const row=new Map();
    let start=-1;
    for(let i=0;i<=WIDTH*res;i++){
      if(i<WIDTH*res && water(plan,(i+.5)/res,(j+.5)/res)){
        if(start<0)start=i;
      }else if(start>=0){
        const key=start+','+i;
        const band=above.get(key)||{l:start,r:i,t:j,b:j};
        if(!above.has(key))bands.push(band);
        band.b=j+1;row.set(key,band);start=-1;
      }
    }
    above=row;
  }
  for(const b of bands)polys.push(rect(b.l/res,b.t/res,(b.r-b.l)/res,(b.b-b.t)/res,.08));
  return polys;
}

// Feet stay on the projected tabletop. Lift both endpoints by the local ground
// for sight and projectiles, while leaving navigation on its original 2-D graph.
function relief(board,plan) {
  if(!plan.hills.length&&!plan.cuts.length)return;
  const width=WIDTH*8+1,height=DEPTH*8+1;
  const map=new Float32Array(width*height);
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const x=i/8,z=j/8;
    const trench=plan.cuts.some(line=>lineDistance(x,z,line)<.22);
    map[i+j*width]=elevation(plan,x,z)*1.68-(trench?.68:0);
  }
  const sample=(x,z)=>{
    const i=Math.round((x+5.6)/kx*8),j=Math.round((z+7.65)/kz*8);
    return i<0||j<0||i>=width||j>=height?0:map[i+j*width];
  };
  const trace=board.trace;
  board.trace=(a,b,pad=0)=>{
    const hit=trace(a,b,pad);
    if(!(a.y>0||b.y>0)||pad>=board.radius)return hit;
    const dx=b.x-a.x,dz=b.z-a.z,dy=(b.y||0)-(a.y||0);
    const ya=(a.y||0)+sample(a.x,a.z), delta=(b.y||0)+sample(b.x,b.z)-ya;
    const n=Math.ceil(Math.hypot(dx,dz)*5);
    for(let i=1;i<n;i++){
      const t=i/n;
      if(hit && hit.t<=t)break;
      const x=a.x+dx*t,z=a.z+dz*t;
      if(ya+delta*t<sample(x,z)-.02)return {x,z,y:(a.y||0)+dy*t,t,nx:0,nz:0,name:'地形'};
    }
    return hit;
  };
}
export function squadCampaign(id, makeBoard){
  const plan=layout(id), board=makeBoard(outlines(plan));
  board.campaign=id;
  relief(board,plan);
  return {board,canvas:paint(plan,64)};
}
