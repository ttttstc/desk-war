import { WIDTH, DEPTH, SCALE, lineDistance } from './campaigns.js';

export { lineDistance };

// One authored map unit spans two standard vehicles. The renderer, the command picker and the squad
// obstacle outlines all sample this same plan, irrespective of preview size.
export function elevation(plan,x,z) {
  let y=0;
  for(const h of plan.hills) {
    const r=Math.hypot((x-h.x)/h.w,(z-h.z)/h.d);
    if(r<1)y+=h.h*(1+Math.cos(Math.PI*r))*.5;
  }
  return y;
}

const inside=(b,x,z)=> Math.abs(b.x-x)<=b.w*.5 && Math.abs(b.z-z)<=b.d*.5;

export function water(plan,x,z) {
  return plan.rivers.some(r=>lineDistance(x,z,r.points)<r.width*.5) &&
    !plan.bridges.some(b=>inside(b,x,z)) && !plan.fords.some(b=>inside(b,x,z));
}

// The ground under one point: 0 open, 1 road, 2 undergrowth, 3 ford (see field.js).
export const GROUND=['open','road','brush','ford'];
export function groundKind(plan,x,z){
  if(plan.fords.some(b=>inside(b,x,z)) && plan.rivers.some(r=>lineDistance(x,z,r.points)<r.width*.5)
    && !plan.bridges.some(b=>inside(b,x,z)))return 3;
  if(plan.ways.some(path=>(path.kind==='road'||path.kind==='strip') && lineDistance(x,z,path.points)<=path.width/2))return 1;
  if(plan.brush.some(b=>((x-b.x)/b.w*2)**2+((z-b.z)/b.d*2)**2<1))return 2;
  return 0;
}

export function campaignSurface(plan) {
  const nx=WIDTH*10,nz=DEPTH*10,cell=SCALE/10;
  const height=new Float32Array(nx*nz),mask=new Uint8Array(nx*nz),terrain=new Uint8Array(nx*nz);
  for(let j=0,p=0;j<nz;j++)for(let i=0;i<nx;i++,p++){
    const x=(i+.5)/10,z=(j+.5)/10;
    let cover=0;
    for(const b of plan.blocks)if(inside(b,x,z))cover=Math.max(cover,b.h);
    height[p]=(elevation(plan,x,z)+cover)*SCALE;
    // Rivers stop ground units. The mask deliberately lets shells fly over.
    mask[p]=water(plan,x,z)?0:1;
    terrain[p]=groundKind(plan,x,z);
  }
  const trench=plan.cuts.length ? {half:.22*SCALE/plan.zoom,deep:.22*plan.tank,
    lines:plan.cuts.map(line=>line.map(([x,z])=>[(x-WIDTH/2)*SCALE,(z-DEPTH/2)*SCALE]))} : null;
  return {table:'campaign',campaign:plan.id,labels:plan.labels,tank:plan.tank,nx,nz,cell,height,mask,terrain,trench,
    origin:[(1-nx)*cell/2,(1-nz)*cell/2],unitsPerMetre:1,
    confidence:new Float32Array(nx*nz).fill(1),
    toWorld:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],
    light:{dir:[-.6,.85,-.32],key:.52,sun:[1.65,1.44,1.19],sky:[.32,.36,.43]}};
}
