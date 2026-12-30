import { room } from './table.js';

// Dimensions are in miniature vehicle lengths. Each floating object is both a
// visible mesh and a waterline footprint. Leave two flanking lanes and a central gap.
export const ARENAS = {
  tub: {width:46, depth:24, tank:.041, radius:8.3, floats:[
    ['sponge', -7.8,-4.8,4.2,2.5,.97,-.31], ['soap',7.6,4.7,3.7,2.2,.77,-.42],
    ['duck', .65,-7.3,2.65,2.12,2.37,-.65], ['sponge',-.66,7.3,3.4,2.07,.89,.29],
    ['soap', 9.8,-4.1,2.9,1.8,.74,.37], ['duck',-10.1,4.25,2.55,2.03,2.14,2.5]
  ]},
  sink: {width:40,depth:25,tank:.041,radius:6.6,floats:[
    ['soap',-7.5,5,3.96,2.3,.83,.36], ['soap',7.5,-5,3.96,2.3,.83,.36],
    ['sponge',-1.65,-5,4,2.5,.84,-.49], ['sponge',1.65,5,4,2.5,.84,-.49],
    ['cap',10.6,3.2,1.92,1.92,.78,0], ['cap',-10.6,-3.2,1.92,1.92,.78,0]
  ]},
  pool: {width:62,depth:32,tank:.033,radius:.48,floats:[
    ['board',-13,-7,4.6,2.9,.48,.38],['board',13,7,4.6,2.9,.48,-.63],
    ['ring',-2,8,3.85,3.85,1.03,.21],['ring',2,-8,3.85,3.85,1.03,.32],
    ['ball',15,-6,2.3,2.3,2.04,1.85],['ball',-15,6,2.3,2.3,2.04,-.55]
  ]},
  puddle: {width:52,depth:30,tank:.038,radius:9.2,floats:[
    ['leaf',-11,-6,5.5,2.96,.56,.3],['leaf',11,6,5.5,2.96,.56,-.54],
    ['leaf',2,-8,5,2.72,.47,-.44],['leaf',-2,8,5,2.72,.47,.21],
    ['cap',10,-5,2.6,2.6,.85,0],['cap',-10,5,2.6,2.6,.85,0]
  ]},
  poolair: {width:66,depth:34,tank:.032,radius:0,floats:[]},
  avenue: {width:70,depth:38,tank:.031,radius:0,floats:[]},
  living: {width:54,depth:32,tank:.038,radius:0,floats:[]},
  balcony: {width:58,depth:30,tank:.037,radius:0,floats:[]}
};

// How many aircraft lengths fit into one authored unit of a room. A crossing
// at cruise takes three to four minutes, so there is room to turn away.
export const AIR=10;
/** real size of one authored unit in metres, read off the ceiling height, the
 *  swimming lanes and the storeys of the street */
const METRE={living:.095,balcony:.095,poolair:.4,avenue:.5};
/** metres per simulation unit, and how high the plot lies above the floor */
export const airScale=(id,tank)=>METRE[id]?({unit:METRE[id]*tank/ARENAS[id].tank,base:METRE[id]*13.2}):({unit:tank,base:0});

export function arenaSurface(id) {
  const {width,depth,tank,radius,floats} = ARENAS[id];
  const nx = width*7, nz = depth*7, cell = tank/7;
  const mask = new Uint8Array(nx*nz), height = new Float32Array(nx*nz);
  for (let j=0;j<nz;j++) for (let i=0;i<nx;i++) {
    const x=(i+.5)/7-width/2, z=(j+.5)/7-depth/2, k=j*nx+i;
    const dx=Math.max(0,Math.abs(x)-width/2+radius), dz=Math.max(0,Math.abs(z)-depth/2+radius);
    const bank=id==='puddle'?1.16+.43*Math.sin(.68*x+.32*z)+.36*Math.sin(1.56*z-.38*x)+.23*Math.sin(2.17*x+.72*z):0;
    if (dx*dx+dz*dz > (radius-bank)**2) continue;
    mask[k]=1;
    for (const [kind,a,b,w,d,h,angle] of floats) {
      const c=Math.cos(angle),s=Math.sin(angle);
      const X=(x-a)*c-(z-b)*s, Z=(z-b)*c+(x-a)*s;
      const p=kind==='sponge' ? 6 : kind==='soap' ? 3 : 2;
      if (Math.pow(Math.abs(X)*2/w,p)+Math.pow(Math.abs(Z)*2/d,p)<1) height[k]=tank*h;
    }
  }
  // Keep real room dimensions, light maps and waterline masks in their authored
  // space. Only the miniature and its simulation coordinates change scale.
  const domain = room(id).domain;
  return {table:id,domain,roomUnit:tank,tank:tank/(domain==='air'?AIR:1.4),width:width*tank,depth:depth*tank,
    cell,nx,nz,mask,height,origin:[(.5-nx/2)*cell,(.5-nz/2)*cell],
    confidence:new Float32Array(nx*nz).fill(1),unitsPerMetre:1,
    light:{dir:[.384,.768,-.512],key:.52,sun:[1.6,1.49,1.28],sky:[.34,.37,.39]}};
}
