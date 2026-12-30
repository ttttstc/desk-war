// Alcove daylight, chrome fittings and everyday objects around the two bowls.
import * as T from 'three';
import {sheet} from './furnishings.js';

export function alcove({A,sink,wall,at,mesh,box,cyl,ball,disc,bend,potted,rand,top,back}) {
  const pi=Math.PI, white=0xede8dd, iron=0x293839, brass=0xbd8d55;
  const bench=sink?0xe7dfd1:0xc4bdb2;
  const x0=sink?-23.5:-13.4,x1=sink?-8.2:20.1;
  const sill=sink?3.73:4.35,head=21.91;
  const frame=sink?0x9c7150:0x293a3a;
  const tile=sink?0x86a69c:0x687675;
  const xStep=sink?4.23:6.67,yStep=sink?2.06:3.54;
  const fenestration=sink?2:5;

  function tileFace(w,h){
    // The back is buried in grout. A single bevel around the face suffices.
    const g=new T.BufferGeometry(),p=[],idx=[];
    for(const [a,b,z] of [[w/2,h/2,-.105],[w/2,h/2,.055],[w/2-.052,h/2-.052,.105]]){
      p.push(-a,-b,z,a,-b,z,a,b,z,-a,b,z);
    }
    for(let k=0;k<8;k++){
      const j=(k&4)+((k+1)%4);
      idx.push(k,j,j+4,j+4,k+4,k);
    }
    idx.push(8,9,10,8,10,11);g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setIndex(idx);g.computeVertexNormals();return g;
  }
  function tiled(l,r,b,t,depth=0){
    box((l+r)*.5,(b+t)*.5,depth-.223,r-l,t-b,.36,sink?0xbfbab1:0x787c78);
    const ny=Math.max(1,Math.round((t-b)/yStep)), nx=Math.max(1,Math.round((r-l)/xStep));
    const dx=(r-l)/nx,dy=(t-b)/ny;
    for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
      const v=new T.Color(tile).multiplyScalar(.81+.34*rand());
      mesh(tileFace(dx-.047,dy-.053),l+(i+.5)*dx,b+(j+.5)*dy,depth,v,'glazetile');
    }
  }
  wall(0,-1,-back,0,()=>{
    tiled(-41,x0,-3,29);tiled(x1,41,-3,29);
    tiled(x0,x1,-3,sill);tiled(x0,x1,head,29);
    const mid=(x1+x0)/2,w=x1-x0;
    box(mid,sill,0,w+1.4,.43,2.21,white,.09,'quartz');
    box(mid,head,0,w+.24,.51,.76,frame,.065,'metal');
    const glass=(x,w,b,t,c)=>{
      // Frosted glass, too distant for sharp details. It is emissive in the
      // reflection pass and doesn't occlude the incoming sun.
      box(x,(t+b)/2,-.49,w,t-b,.07,new T.Color(...c),0,'window');
    };
    for(let k=0;k<=fenestration;k++){
      const dx=w/fenestration, x=x0+dx*k;
      box(x,(head+sill)/2,0,.47,head-sill,.72,frame,.069,sink?'walnut':'metal');
      if(k===fenestration)continue;
      glass(x+dx*.5,dx,sill,15.56,[2.06,2.57,2.68]);
      glass(x+dx*.5,dx,15.56,head,[3.3,3.89,4.22]);
      for(const s of [1,-1])box(x+dx*.5+s*(dx*.5-.316),.5*(head+sill),-.14,.1,head-sill,.305,0xa3a493);
    }
    box(mid,15.56,.064,w,.39,.66,frame,.047,sink?'walnut':'metal');
    // Tilted louvres at the lintel break up the broad light.
    for(let i=0;i<6;i++){
      box(mid,head-.53-i*.735,.56,w-.26,.085,.91,sink?0xbb9166:0xe9e3d4,0,sink?'walnut':'satin').rotation.x=.57;
    }
    for(const x of [x0+1.6,x1-1.6])cyl(x,head-2.39,.689,.022,4.82,0xc6baaa,'satin',.02,5);
    if(sink) {
      // A stepped brass frame around a softened, silvered glass face.
      const x=6.04,y=15.83;
      for(const [r,z,c,m] of [[10.452,.239,iron,'satin'],[10.42,.471,brass,'brass'],[10.18,.634,0x96afa9,'mirror']]){
        const plate=cyl(x,y,z,r,.237,c,m,r,72); plate.rotation.x=pi/2;
      }
      for(const xx of [-6.77,19.04]){
        box(xx,15.8,.64,1.07,3.35,1,brass,.18,'brass');
        cyl(xx,15.8,1.38,.313,10.25,0xf2e6c6,'gloss');
        cyl(xx,15.8,1.38,.29,9.47,new T.Color(2.45,2.04,1.38),'light');
      }
    } else {
      // Walk-in shower mixer and wall niche at opposite ends of the window.
      for(const y of [7.4,15.6]){
        box(-20.15,y,1.64,9.74,.33,3.26,0xc2b699,.11,'quartz');
        for(const s of [-1,1])box(-20.15+s*3.7,y-.5,.31,.33,.87,.56,brass,.05,'brass');
      }
      const x=24.53;
      bend([[x,4.19,.59],[x,22.32,.59],[x,23.65,1.25],[x,23.9,5.47],[x,23.33,5.92]],.178,iron);
      cyl(x,23.12,5.92,2.99,.27,iron,'metal',3.05,40);
      cyl(x,22.948,5.92,2.797,.09,0x475259,'metal');
      for(const y of [5.53,17.64]){
        box(x,y,.47,.716,.714,.891,iron,.16,'metal');
      }
      for(const s of [-1,1]) {
        const v=cyl(x+1.67*s,4.46,.719,.52,1.61,0xe8dfcb,'metal');v.rotation.z=pi/2;
      }
      box(x,4.46,.72,3.085,1.17,1.11,iron,.249,'metal');
    }
  });
  // Keep the ceiling for first person and for reflections, but hide it from
  // an overhead camera. Thin recessed downlights remain visible in chrome.
  wall(0,0,28.64,0,()=>{
    box(0,28.84,5,82,.36,60,0xd5d6ce,0,'plaster');
    for(const x of [-19,0,19])for(const z of [-9,13]){
      cyl(x,28.607,z,1.19,.093,iron,'metal');
      cyl(x,28.542,z,1.006,.062,new T.Color(2.36,2.13,1.72),'light');
    }
  });
  for(const s of [-1,1])wall(s,0,39,s*pi/2,()=>{
    box(0,11,.1,65,37,.78,bench,0,'stone');
    box(1.08,10.53,-.76,16.5,.27,.295,iron,.126,'metal');
    for(const k of [-1,1])box(1.08+8*k,10.53,-.48,.42,.414,1.13,iron,.077,'metal');
    for(const k of [-1,1]){
      const towel=sheet(36,14,(u,v)=>[(u-.5)*6.22+1.13+k*3.27,10.75-8.19*v+.067*Math.sin(u*19),
        -1.1-.51*v-(.161+.188*v)*Math.sin(17.9*u+.35*Math.cos(v*7.1))]);
      mesh(towel,0,0,0,k===1?0xa5b9ba:0xe5d9cd,'textile');
    }
  });
  wall(0,1,30,0,()=>{
    box(0,11,0,81,38,.56,0xc9c0ae,0,'plaster');
    for(let i=0;i<5;i++){
      box((i-2)*11,12.1,-.5,10.92,24,.43,0x896748,.094,'walnut');
      box((i-2)*11-4.41,10.43,-.99,.19,4.38,.335,brass,.082,'brass');
    }
  });
  if (!sink) {
    // Bath board pushed against the outside edge, clear of all ship lanes.
    at(-14.87,-8.46,17.36,-.05,()=>{
      for(let i=0;i<8;i++)box(0,.214,(i-3.5)*.547,12.53,.292,.47,0xb28a5b,.089,'walnut');
      for(const s of [-1,1])box(s*5.23,.094,0,.67,.189,4.65,0x63402d,.06,'walnut');
      for(const [x,z,h,r] of [[-3.57,-.25,2.36,1.16],[-.79,.22,1.7,.876]]){
        cyl(x,.368+h/2,z,r,h,0xc6ac8b,'gloss');
        cyl(x,.366+h,z,r*.918,.07,0xf2e6c7);
        disc(x,.369+h,z,r*.97,.068,0xddceba);
        cyl(x,.466+h,z,.037,.25,0x463530,'satin',.038,6);
      }
      for(const s of [-1,1]) {
        const roll=cyl(3.34+s*1.087,1.439,0,1.08,3.87,0xd9dfda,'terry');
        roll.rotation.x=pi/2;
        for(let k=1;k<=4;k++){
          const thread=disc(3.34+s*1.087,1.439,1.947,.224*k,.028,0xc5c8be,'linen');
          thread.rotation.x=0;
        }
      }
    });
    potted(14.94,-8.46,18.516,1.737,.91,'fern');
  } else {
    // Pale stone soap dish and a wooden hair brush on the vanity.
    at(12.8,top,16.37,.17,()=>{
      box(0,.182,0,6.4,.371,3.19,0xb8bdab,.18,'quartz');
      box(0,.611,0,4.17,.76,2.42,0xf8f1d8,.376,'gloss');
    });
    at(-12.68,top,16.93,.18,()=>{
      box(.36,.38,0,8.9,.582,1.36,0xbd8d5a,.286,'walnut');
      box(-2.96,.47,0,5.76,.887,3.17,0xb48b5e,.441,'walnut');
      box(-2.96,.88,0,5.37,.28,2.798,0x6f5544,.13);
      for(let a=-5;a<6;a++)for(let b=-2;b<3;b++) {
        cyl(-2.96+a*.452,1.337,b*.49,.084,.711,0xd8b176,'satin',.095,6);
      }
    });
  }
}
