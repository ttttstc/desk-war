// Real-scale room around a miniature play area. One unit here is a vehicle
// length. The waterline, the floating things and the nav grid share ARENAS.
import * as T from 'three';
import { ARENAS, arenaSurface } from './arena.js';
import { finishes as loadSurfaces, coordinates, lightRoom } from './daylight.js';
import { plants, cushion, sheet, drape } from './furnishings.js';
import { apartment } from './apartment.js';
import { alcove } from './washroom.js';
import { roomView } from './room-view.js';

const pi = Math.PI, tau = 2*pi, V = T.Vector3;
function ring(w,d,r,n=12) {
  const path=[];
  for(let i=0;i<4;i++) for(let j=0;j<=n;j++) {
    const a=(i+j/n)*pi/2;
    path.push([(i===0||i===3 ? 1:-1)*(w/2-r)+r*Math.cos(a),
      (i<2 ? 1:-1)*(d/2-r)+r*Math.sin(a)]);
  }
  return path;
}
function shape(w,d,r) {
  return new T.Shape(ring(w,d,r).map(([x,z])=>new T.Vector2(x,-z)));
}
function profile(stations) {
  const p=[],tri=[];
  for(const [w,d,r,y] of stations) {
    const edge=ring(w,d,r),n=edge.length,base=p.length/3;
    for(const [x,z] of edge) p.push(x,y,z);
    if(base) for(let k=0;k<n;k++){
      const i=base+k,j=base+(k+1)%n;
      tri.push(i-n,j-n,i, i,j-n,j);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setIndex(tri); g.computeVertexNormals();
  return g;
}

// Bevels catch the window light. Keep only the corner segments on the long
// sides, even for the biggest pieces of furniture.
function rounded(w,h,d,r) {
  if (!r) return new T.BoxGeometry(w,h,d);
  r=Math.min(r,w*.49,h*.49,d*.49);
  const steps=r<.19?3:5;
  const g=new T.BoxGeometry(w,h,d,steps,steps,steps),p=g.attributes.position,n=g.attributes.normal;
  const u=new V(),q=new V(),sign=new V(),size=new V(w,h,d);
  for(let i=0;i<p.count;i++){
    u.fromBufferAttribute(p,i); sign.set(Math.sign(u.x),Math.sign(u.y),Math.sign(u.z));
    q.copy(size).multiplyScalar(.5).addScalar(-r).multiply(sign);
    u.divide(size).multiplyScalar(steps).addScaledVector(sign,-.5).normalize();
    n.setXYZ(i,u.x,u.y,u.z); q.addScaledVector(u,r); p.setXYZ(i,q.x,q.y,q.z);
  }
  return g;
}

function canvasMap(w,h,draw) {
  const c=document.createElement('canvas'); c.width=w;c.height=h;
  draw(c.getContext('2d'),w,h);
  const t=new T.CanvasTexture(c); t.wrapS=t.wrapT=T.RepeatWrapping;
  t.colorSpace=T.SRGBColorSpace; t.anisotropy=4;
  return t;
}

export function receivers(root,moving) {
  const result=[];
  for (const part of root.children) if (!moving.includes(part)) part.traverse(o=>{
    if(o.isMesh && o.material.isMeshStandardMaterial && !o.material.transparent)result.push(o);
  });
  return result;
}
async function skylight(id) {
  const url=name=>new URL('../rooms/'+id+name,import.meta.url).href;
  const [ao,light]=await Promise.all([
    fetch(url('.bin')).then(r=>new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),
    new T.TextureLoader().loadAsync(url('-light.webp'))
  ]);
  light.flipY=false;
  return {ao:new Uint8Array(ao),light};
}

export async function roomScene(id, baking=false) {
  const [tex,baked]=await Promise.all([loadSurfaces(id),baking?null:skylight(id)]);
  const surface=arenaSurface(id), A=ARENAS[id], scene=new T.Scene(), root=new T.Group();
  root.scale.setScalar(A.tank); scene.add(root);
  scene.background=new T.Color(0xc8e2e9);
  scene.fog=new T.FogExp2(0xefede8,.048);
  const textures=Object.values(tex), buckets=new Map(), moving=[], walls=[];
  let seed=6876;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const map=(...args)=>{ const t=canvasMap(...args); textures.push(t); return t; };
  const shade=map(96,96,g=>{
    const a=g.createRadialGradient(48,48,0,48,48,48);
    a.addColorStop(0,'rgba(29,17,7,.78)');a.addColorStop(.59,'rgba(31,18,5,.42)');a.addColorStop(1,'rgba(25,20,11,0)');
    g.fillStyle=a; g.fillRect(0,0,96,96);
  });

  // Bake per-object transforms and tints into a handful of material batches.
  // Separate the cutaway sides so orbiting the camera never looks through a wall.
  const cloth={map:tex.weave,roughness:.93,bumpMap:tex.weave,bumpScale:.00058};
  const stone=tex.slate||tex.travertine;
  const finishes = {
    satin:{roughness:.47}, gloss:{roughness:.19}, metal:{metalness:.94,roughness:.139},
    brass:{metalness:.78,roughness:.26}, ice:{roughness:.095,metalness:.34},
    oak:{map:tex.walnut,roughness:.5}, walnut:{map:tex.walnut,roughness:.37},
    plaster:{map:tex.plaster,roughness:.89}, stone:{map:stone,roughness:.41},
    quartz:{map:tex.plaster,roughness:.236}, tileFloor:{map:stone,roughness:.69},
    floor:{map:tex.parquet,roughness:.42}, linen:cloth, knit:cloth, terry:cloth, rug:cloth,
    hide:{map:tex.hide,roughness:.55,bumpMap:tex.hide,bumpScale:.00066},
    sponge:{map:tex.weave,roughness:.76,bumpMap:tex.weave,bumpScale:.0015},
    leaf:{roughness:.56,side:T.DoubleSide}, textile:{...cloth,side:T.DoubleSide},
    tile:{roughness:.27}, glazetile:{map:tex.plaster,roughness:.17},
    rim:{roughness:.14,side:T.DoubleSide}, glass:{roughness:.07,metalness:.54},mirror:{roughness:.155,metalness:.79},
    shadow:{map:shade,transparent:true,depthWrite:false,opacity:.72},
    view:{map:tex.coast||tex.evening,side:T.DoubleSide,fog:false},
    window:{map:tex.garden,side:T.DoubleSide,fog:false}, light:{side:T.DoubleSide}
  };
  if(id==='puddle'||id==='avenue'){
    const gravel=map(512,512,(g,w,h)=>{
      const img=g.createImageData(w,h);
      let seed=486;
      for(let i=0;i<img.data.length;i+=4){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const grey=96+(seed>>>25);
        img.data[i]=img.data[i+1]=img.data[i+2]=grey;img.data[i+3]=255;
      }
      g.putImageData(img,0,0);
    });
    finishes.asphalt={map:gravel,bumpMap:gravel,bumpScale:.00063,roughness:.52};
  }
  if(id==='poolair')finishes.waterTile={map:tex.plaster,roughness:.31,emissive:0x0c5562};
  let group=root;
  const at=(x,y,z,angle,draw)=>{
    const o=new T.Group(), parent=group;
    group.add(o);group=o;o.position.set(x,y,z);o.rotation.y=angle;draw(o);group=parent;
    return o;
  };
  function mesh(geo,x,y,z,color,finish='satin',ry=0,rz=0,rx=0) {
    const m=new T.Mesh(geo,null);m.userData={color:new T.Color(color),finish};
    m.position.set(x,y,z);m.rotation.set(rx,ry,rz,'YXZ');group.add(m);
    return m;
  }
  const box=(x,y,z,w,h,d,c,r=0,f,a=0)=>mesh(rounded(w,h,d,r),x,y,z,c,f,a);
  const ball=(x,y,z,w,h,d,c,f='satin',n=16)=>mesh(new T.SphereGeometry(1,n,n>>1).scale(w,h,d),x,y,z,c,f);
  const cyl=(x,y,z,r,h,c,f='satin',b=r,n=24)=>mesh(new T.CylinderGeometry(r,b,h,n),x,y,z,c,f);
  const disc=(x,y,z,r,thick,c,f='gloss',sides=24)=>mesh(new T.TorusGeometry(r,thick,5,sides),x,y,z,c,f,0,0,pi/2);
  const shadow=(x,y,z,w,d= w)=>mesh(new T.PlaneGeometry(w,d),x,y+.008,z,0xffffff,'shadow',0,0,-pi/2);
  function bend(points,r,color,finish='metal',sides=8) {
    const line=new T.CatmullRomCurve3(points.map(p=>new V(...p)));
    return mesh(new T.TubeGeometry(line,points.length*3,r,sides,false),0,0,0,color,finish);
  }
  function batch(parent) {
    const sets=new Map();
    parent.updateWorldMatrix(true,true);
    const inv=parent.matrixWorld.clone().invert(), m=new T.Matrix4(), v=new V(), nor=new V();
    parent.traverse(o=>{
      if(!o.isMesh || !o.userData.finish) return;
      const {color,finish}=o.userData;
      if(!sets.has(finish)) sets.set(finish,{p:[],n:[],uv:[],c:[],tri:[]});
      const a=sets.get(finish), geo=o.geometry, {position,normal,uv}=geo.attributes, off=a.p.length/3;
      // Dye the woven border into the fold. Separate strips can intersect
      // the puffed terry surface and cast black dashes.
      const hem=finish==='terry' ? Array.from({length:position.count},(_,i)=>
        Math.abs(Math.abs(position.getZ(i))-4.52)<.33 ? .64:1) : null;
      m.multiplyMatrices(inv,o.matrixWorld);
      geo.applyMatrix4(m);
      for(let i=0;i<position.count;i++) {
        v.fromBufferAttribute(position,i); a.p.push(v.x,v.y,v.z);
        const [u,t]=coordinates(finish,nor.fromBufferAttribute(normal,i),v,uv,i);
        a.n.push(nor.x,nor.y,nor.z);
        const tint=(hem?.[i]??1)*(finish==='view'?1:.95+.05*nor.y)*(finishes[finish].map && finish!=='shadow' && finish!=='view'&&finish!=='window'?1.45:1);
        a.c.push(color.r*tint,color.g*tint,color.b*tint);
        if (finish==='window') a.uv.push((v.x+(id==='sink'?26:13.4))/(id==='sink'?21:33.5),(v.y-3.3)/19);
        else a.uv.push(u,t);
      }
      const idx=geo.index;
      for(let i=0;i<(idx?.count??position.count);i++)a.tri.push(off+(idx?idx.getX(i):i));
      geo.dispose();
    });
    parent.clear();
    for(const [key,a] of sets){
      if(!buckets.has(key)){
        const options={vertexColors:true,...finishes[key]};
        buckets.set(key,['view','window','light','shadow'].includes(key)?new T.MeshBasicMaterial(options):new T.MeshStandardMaterial(options));
      }
      const g=new T.BufferGeometry();
      for(const [k,t,n] of [['position','p',3],['normal','n',3],['color','c',3],['uv','uv',2]]) g.setAttribute(k,new T.Float32BufferAttribute(a[t],n));
      g.setIndex(a.tri);
      const o=new T.Mesh(g,buckets.get(key));o.name=key; parent.add(o);
    }
  }
  // Animated floats and cutaways are batched in local coordinates.
  function separate(x,y,z,a,draw) {
    const o=at(x,y,z,a,draw); batch(o); root.remove(o);return o;
  }
  const steel=0xd7dcdd, enamel=0xfffcf4, brass=0xb58346;
  function bottle(x,y,z,h,r,c,dispenser=false) {
    shadow(x,y,z,3.6*r,3*r);
    const top=y+h*.76;
    cyl(x,y+h*.36,z,r,h*.69,c,'gloss',r*.98,28);
    ball(x,y+h*.692,z,r,r*.43,r,c,'gloss');
    cyl(x,top,z,.46*r,h*.155,dispenser?steel:0xeeeade,dispenser?'metal':'gloss');
    cyl(x,y+h*.4,z,r*1.004,h*.27,0xf0ebd9);
    for(const d of [-.043,-.021,.043]) cyl(x,y+h*(.4+d),z,r*1.013,h*.006,0x747b77);
    if(dispenser) {
      cyl(x,y+h*.895,z,.19*r,h*.11,steel,'metal');
      box(x+r*.45,y+h*.966,z,r*1.68,h*.075,r*.55,steel,r*.12,'metal');
    }
  }
  const potted=plants({cyl,disc,box,mesh,ball,bend,shadow,rand});
  const wall=(x,z,edge,angle,draw)=>walls.push([x,z,edge,separate(x*edge,0,z*edge,angle,draw)]);
  const soft=(x,y,z,w,h,d,r,color,pillow=false,f='linen')=>mesh(cushion(w,h,d,r,pillow),x,y,z,color,f);
  function float(kind,w,d,h) {
    if(kind==='sponge') {
      box(0,h*.38,0,w,h*1.17,d,0xe4b449,.25,'sponge');
      box(0,.003,0,w*.997,.16,d*.996,0x32745e,.085,'linen');
      for(let i=0;i<23;i++) {
        const a=rand()*.065+.012;
        ball((rand()-.5)*(w-.46),h*.96,(rand()-.5)*(d-.48),a,.012,a*.81,0xb18d38,'satin',6);
      }
    } else if(kind==='duck') {
      const yolk=0xffc625;
      ball(-.08,h*.25,0,w*.48,h*.36,d*.49,yolk,'gloss',26);
      const head=ball(w*.18,h*.674,0,h*.338,h*.33,d*.366,0xffcd25,'gloss',24);
      head.rotation.z=-.13;
      ball(w*.44,h*.63,0,.384,.132,.379,0xef7929,'gloss');
      ball(w*.421,h*.581,0,.319,.096,.351,0xf67a28,'gloss');
      ball(-w*.41,h*.4,0,.33,.23,.49,yolk,'gloss').rotation.z=-.5;
      for(const s of [-1,1]) {
        ball(w*.372,h*.767,s*d*.257,.095,.108,.097,0x17181b,'gloss');
        ball(w*.393,h*.791,s*d*.284,.029,.032,.029,0xffffff,'gloss',8);
        ball(-w*.092,h*.292,s*d*.385,w*.307,.435,.232,0xfcb91f,'gloss').rotation.z=-.31;
      }
    } else if(kind==='soap') {
      const c=id==='sink'?0xf0bcae:0xb9dfce;
      box(0,h*.32,0,w,h*1.26,d,c,.59,'gloss');
      box(0,h*.54,0,w*.81,h*.91,d*.8,c,.36,'gloss');
      for(let i=0;i<3;i++) ball((i-1)*w*.044,h*.988,0,.049,.018,.29,c,'satin',10).rotation.y=-.38;
    } else {
      cyl(0,h*.27,0,d*.5,h*.99,0x4296b7,'gloss',d*.48);
      disc(0,h*.805,0,d*.476,.062,0x5ba0c0);
      cyl(0,h*.816,0,d*.407,.075,0xabcad2,'gloss');
      for(let i=0;i<40;i++) {
        const a=i*tau/40;
        box(Math.cos(a)*d*.499,h*.44,Math.sin(a)*d*.499,.033,h*.56,.038,0x83bdd2,0,'gloss',-a);
      }
    }
  }
  function bath() {
    const {width:w,depth:d,radius:r}=A, sink=id==='sink', edge=sink?1.33:1.88;
    const lip=sink?1.9:2.12;
    const course=(q,y)=>[w+q*2,d+q*2,r+q,y];
    mesh(profile([course(-1.1,-3),course(-.08,-.27),course(.09,.26),course(.21,lip-.35),
      course(.32,lip-.13),course(.53,lip),...(sink?[]:[course(.66,lip+.045),course(edge-.41,lip+.045)]),course(edge-.28,lip+.02),course(edge,lip-.21),...(sink?[course(edge+.13,-4)]:[course(edge+.06,lip-.55),course(edge-.22,-2.9),course(edge-1.04,-7.46),course(edge-1.39,-8.18),course(edge-1.96,-8.45)])]),
      0,0,0,enamel,'rim');
    const surround=sink?0xf7efe0:0xb8b5aa;
    if(sink)box(0,-2.35,0,91,1.3,68,surround,.12);
    // Counter surrounds the open bowl without a plane crossing the water.
    const border=new T.Shape([[-51,-43],[51,-43],[51,43],[-51,43]].map(v=>new T.Vector2(...v)));
    border.holes.push(shape(w+.64,d+.64,r+.32));
    const top=lip-.256;
    if(sink) mesh(new T.ShapeGeometry(border),0,top,0,surround,'quartz',0,0,-pi/2);
    else {
      box(0,-9.11,0,119,1.3,90,0xd6cfc5,0,'tileFloor');
      shadow(0,-8.46,0,67,41);
      box(0,top-5.23,-d*.5-edge-3.2,88,10.46,6.4,surround,.09,'stone');
      box(0,1.18,-d*.5-.106,2.38,.36,.18,steel,.086,'metal');
      box(0,1.16,-d*.5-.004,2.02,.163,.09,0x383d3b,.044);
      for(let i=-8;i<=8;i++)box(i*7,-8.41,0,.039,.019,88,0x827e75);
      for(let i=-4;i<=4;i++)box(0,-8.41,i*9,116,.019,.039,0x827e75);
    }
    const back=-d/2-edge-5.8;
    alcove({A,sink,wall,at,mesh,box,cyl,ball,disc,bend,potted,rand,top,back});
    if(sink)for(const side of [-1,1]) {
      box(0,top+.009,side*(d/2+edge+9),78,.016,.054,0x8e8270);
      box(side*(w/2+edge+9),top+.011,0,.034,.016,61,0x8e8270);
    }
    at(sink?0:-10,top,-d*.5-edge-1.05,0,()=>{
      shadow(0,0,0,8,4);
      if(sink){
        cyl(0,.19,0,1.56,.38,steel,'metal');
        cyl(0,1.97,0,1.14,3.78,steel,'metal');
        disc(0,3.04,0,1.137,.047,0x5d6364,'metal');
        box(0,3.57,2.21,1.89,.82,5.5,steel,.269,'metal');
        cyl(0,3.1,4.17,.59,.39,steel,'metal');
        cyl(0,2.86,4.17,.495,.15,0x383e3f,'metal');
        box(0,4.38,1.12,1.54,.36,4.6,steel,.162,'metal').rotation.x=-.095;
        for(const s of [-1,1])ball(s*.38,4.57,1,.129,.041,.13,s>0?0x2474a9:0xd66151,'gloss',10);
      } else {
        bend([[0,0,0],[0,4,0],[0,5.54,.82],[0,5.88,2.24],[0,5.41,3.98],[0,4.5,4.35]],.425,steel);
        cyl(0,.17,0,.998,.34,steel,'metal');
        disc(0,4.46,4.35,.39,.078,steel,'metal');
        for(const s of [-1,1]){
          cyl(2.72*s,.15,0,.9,.3,steel,'metal');
          cyl(2.72*s,.88,0,.68,1.43,steel,'metal');
          box(3.17*s,1.57,0,2.3,.32,.67,steel,.14,'metal');
          cyl(2.72*s,1.746,0,.16,.04,s>0?0x2b699b:0xbb5245);
        }
      }
    });
    const rz=-d/2-edge-2.25;
    bottle(w*.33,top,rz,6.34,1.23,sink?0x78998d:0x93502c,true);
    bottle(w*.41,top,rz-.81,5.26,1.08,sink?0xf1e8cb:0xd6ad7c);
    if(!sink) {
      bottle(-22,7.58,back+1.58,4.87,.962,0x474331,true);
      bottle(-19.65,7.58,back+1.34,4.1,.921,0x866643,true);
      bottle(-21.2,15.78,back+1.66,3.78,.98,0x869087);
    }
    if(sink) {
      at(-12,top,rz,.12,()=>{
        shadow(0,0,0,6,4);
        cyl(0,1.83,0,1.54,3.65,0xf3ede7,'gloss',1.28);
        disc(0,3.65,0,1.5,.082,enamel);
        cyl(0,3.6,0,1.41,.04,0x6a675d);
        for(const s of [-1,1])at(s*.42,3.5,0,s*.44,g=>{
          g.rotation.z=-.235*s;
          box(0,1.17,0,.362,5.72,.27,s===1?0x547b9c:0xd58b66,.13,'gloss');
          box(0,4.36,0,.52,1.45,.34,enamel,.151,'gloss');
          for(let k=0;k<9;k++)box(0,3.76+k*.14,.356,.453,.104,.451,k%4?0xeaf0dc:0x9fcac8);
        });
      });
    }
    potted(sink?-19.26:1.72,top,rz-.62,1.53,.79,'fern');
    for(const [x,z,c,a] of [[w*.5+edge+3.1,-1.51,0xeae0cc,-.1],[-w*.5-edge-3.8,2.33,sink?0x83aaa6:0x96bec1,.17]]){
      at(x,sink?top:-8.46,z,a,()=>{
        shadow(0,0,0,10,19);
        for(let i=0;i<3;i++) {
          soft(i*.091,.414+i*.677,0,6,.741,12-i*.32,.365,c,false,'terry').rotation.y=i*.017;
        }
      });
    }
    for(const [kind,x,z,fw,fd,fh,a] of A.floats) {

      moving.push(separate(x,0,z,a,()=>float(kind,fw,fd,fh)));
    }
    for(let i=0;i<22;i++){
      const a=tau*rand(),x=(w/2-r)*Math.sign(Math.cos(a))+Math.cos(a)*(r-.22),
        z=(d/2-r)*Math.sign(Math.sin(a))+Math.sin(a)*(r-.22);
      for(let j=0;j<4;j++){
        const b=.047+rand()**2*.184;
        ball(x+rand()*1.52-.76,.031,z+rand()*1.38-.69,b,b*.77,b,0xeaf8ff,'ice',6);
      }
    }
  }
  function airRoom() {
    const outside=id==='balcony', width=A.width, depth=A.depth;
    const floor=-13.25, wood=0xc19a73, ivory=0xeee9dc;
    const back=-depth/2-4.26;
    // Turning lengthwise exposes the floor behind the cutaway, outside the
    // playable footprint. Keep the window edge fixed and carry the boards
    // through to the adjoining dining space.
    box(0,floor-.54,55,224,1.08,depth+122,0xe6c9a1,0,outside?'tileFloor':'floor');
    apartment({outside,floor,width,depth,back,wall,at,mesh,box,ball,cyl,disc,bend,potted,shadow,rand});
    const leg=(x,y,z,w,h,d,c)=>box(x,y,z,w,h,d,c,0,'oak');
    function seat(x,z,a,cloth,wooden) {
      at(x,floor,z,a,()=>{
        shadow(0,0,0,16.12,14.5);
        for(const s of [-1,1])for(const h of [-1,1])leg(4.09*s,2.37,h*3.46,.58,4.74,.58,0x895a38);
        box(0,4.78,0,10.31,1.15,8.91,wood,.16,'oak');
        if(wooden) {
          for(let i=-4;i<=4;i++)box(1.051*i,8.32,-4,.78,7.54,.61,wood,.146,'oak').rotation.x=-.11;
          box(0,11.94,-4.44,10.38,.86,.94,wood,.2,'oak');
        } else soft(0,8.75,-3.96,10.43,6.76,2.72,.94,cloth,false,'hide').rotation.x=-.13;
        soft(0,6.23,.55,10.23,1.98,8.35,.81,cloth,false,wooden?'linen':'hide');
        const thread=wooden?0xc3ae95:0x9b6444;
        for (const y of [5.73,6.76])bend([[-4.89,y,3.9],[-4.51,y,4.54],[0,y,4.757],[4.51,y,4.54],[4.89,y,3.9]],.039,thread,'linen');
        if(wooden)soft(1.3,8.885,-1.982,5.08,4.26,1.62,.8,0xece2ca,true).rotation.set(-.35,-.12,-.12);
        for(const s of [-1,1]){
          box(s*5.04,7.75,0,1.12,.94,8.58,wood,.26,'oak');
          leg(s*5.04,5.92,3.47,.62,3.63,.63,wood);
        }
      });
    }
    function mug(x,y,z,c) {
      shadow(x,y,z,3.88,3.58);
      cyl(x,y+.044,z,1.58,.087,0x775136,'walnut');
      disc(x,y+.086,z,1.528,.058,0x8e6346,'walnut');
      cyl(x,y+1.01,z,1.021,1.84,c,'gloss',.843);
      disc(x,y+1.91,z,.98,.064,c);
      cyl(x,y+1.939,z,.916,.024,0x321f18,'gloss');
      disc(x,y+1.973,z,.841,.029,0x9c7756);
      mesh(new T.TorusGeometry(.589,.122,8,16),x+1,y+1,z,c,'gloss');
    }
    const passage=depth/2+6;
    box(0,floor+.036,passage,width+12,.072,1.12,0x876248,0,'walnut');
    at(-3,floor,passage+18,0,()=>{
      shadow(0,0,0,39,24);
      for(const side of [-1,1]) {
        for(const edge of [-1,1])leg(side*12.1,4.04,edge*5.11,.82,8.08,.82,0x77543b);
        for(const row of [-1,1]) {
          const x=side*6.68,z=row*9.04;
          shadow(x,0,z,11,9);
          for(const i of [-1,1])for(const j of [-1,1])leg(x+i*2.5,2.28,z+j*2.18,.46,4.56,.46,0x634633);
          box(x,4.72,z,6.92,.87,6.32,0x526866,.32,'linen');
          for(const i of [-1,1])leg(x+i*2.83,6.71,z+row*2.95,.47,4.36,.43,wood);
          box(x,8.91,z+row*3,7.17,2.79,.68,wood,.2,'oak');
        }
      }
      box(0,8.37,0,28.46,.66,13.17,0xb07c56,.21,'walnut');
      for(const i of [-1,1]) {
        box(i*7,8.75,0,8.91,.09,6.52,0xbbad95,.035,'linen');
        cyl(i*7,8.94,0,2.64,.32,ivory,'gloss',2.21);
        disc(i*7,9.12,0,2.53,.083,ivory);
        mug(i*11.37,8.7,-2.95,i===1?0x45867e:ivory);
      }
    });
    if(!outside) {
      // Large wool rug, sprung seat cushions and a wood-framed chaise.
      const linen=0x425e59;
      box(0,floor+.104,.41,41.65,.19,25.51,0xc4b59d,.081,'rug');
      // Woven border and a short broken fringe rather than raised diamonds.
      for(const s of [-1,1]){
        for(const off of [.26,.47,1.03]){
          box(0,floor+.207,.41+s*(12.6-off),41.04,.018,.077,0x78674f);
          box(s*(20.65-off),floor+.207,.41,.081,.018,24.66,0x78674f);
        }
        for(let j=0;j<128;j++) {
          const l=.38+.43*rand();
          box(s*(20.79+l*.49),floor+.116,-12.12+.197*j,l,.044,.102,0xd4c7ad,0,'satin',rand()*.17);
        }
      }
      at(-4,floor,-11.76,.039,()=>{
        shadow(0,.27,0,42,21.31);
        for(const s of [-1,1])for(const z of [-4,4]) leg(14.59*s,.92,z,.67,1.84,.67,0x67442a);
        box(0,2.55,0,34.59,3.64,11.95,linen,.89,'linen');
        box(0,6.94,-4.97,33.96,7.63,2.87,linen,1.16,'linen');
        for(const s of [-1,1]) box(s*16.39,5.06,.14,2.14,5.53,11.89,linen,.93,'linen');
        for(let i=-1;i<2;i++) {
          const x=i*10.17;
          soft(x,5.04,i===-1?4.39:1.28,10.145,2.64,i===-1?15.56:9.4,1.07,0x6f918b);
          soft(x,8.41,-2.96,10.17,6.68,2.48,1.12,0x63817a).rotation.x=-.212;
        }
        for(const [x,tint,angle] of [[-11.64,0xd4975a,.21],[11.51,0xdacdb2,-.23],[6.95,0xc17556,.11]]){
          const pillow=soft(x,8.713,-.309,5.63,5.36,2.33,1.09,tint,true);
          pillow.rotation.set(-.38,angle,-angle*.8);
        }
      });
      seat(20.8,2.44,-1.29,0xbd7952,false);
      // A folded throw running over the end of the chaise.
      at(-14.125,floor,.825,.039,()=>{
        function fold(u,v) {
          const end=Math.max(0,v-.594)*2.46;
          const x=(u-.5)*7.81+.087*Math.sin(14*v+3*u);
          const ripple=.088*Math.sin(20*u+1.4*v)+.046*Math.sin(37*u+v*3.2);
          const y=6.717-4.93*end+ripple+.088*Math.cos((u-.5)*3.4);
          const z=-3.58+Math.min(.59,v)*7.055+.46*Math.sin(end*2.29)+ripple*end;
          return [x,y,z];
        }
        mesh(sheet(40,23,fold),0,0,0,0xb78c62,'textile');
        for(const v of [.847,.881,.899])mesh(sheet(40,1,(u,t)=>{
          const [x,y,z]=fold(u,v+t*.011); return [x,y,z+.01];
        }),0,0,0,0x623923,'textile');
        for(let i=0;i<42;i++){
          const [x,y,z]=fold(i/41,1);
          box(x,y-.44,z,.079,.89+rand()*.47,.064,0xd2b499);
        }
      });
      at(1.52,floor+.25,3.54,-.108,()=>{
        shadow(0,0,0,23,13.9);
        for(const s of [-1,1])for(const t of [-1,1])leg(6.44*s,2.69,3.23*t,.64,5.38,.64,0x684632);
        box(0,5.44,0,18.71,.96,10.23,0xaa7952,.374,'oak');
        at(-4.76,5.94,-.93,.122,()=>{
          shadow(0,0,0,9,7);
          box(0,.27,0,6.47,.51,4.41,0xfaf3df,.103);
          for(const h of [.044,.54])box(0,h,0,6.59,.076,4.56,0x384644);
          box(.52,.714,.26,5.45,.25,3.56,0xc79663,.048,'oak',-.28);
          box(.6,.936,.29,2.79,.183,1.33,0x25312f,.087,'ice',-.16);
        });
        mug(5.74,5.94,1.78,0xdeeae6);
        potted(1.43,5.94,-1.8,1.23,.58,'fern');
        at(-1.01,5.974,2.48,-.6,()=>{
            box(0,.157,0,3.89,.32,1,0x27262a,.131,'satin');
            for(let i=0;i<6;i++)for(let j=-1;j<=1;j++)box(-1.478+i*.306,.339,j*.238,.164,.069,.134,0x494747,.031);
            cyl(1.223,.356,0,.336,.138,0x8e9194,'metal');
            cyl(1.223,.43,0,.243,.062,0x25282b);
          });
      });
      potted(-25.86,floor,-10.84,2.43,.82,'palm');
      potted(21.12,floor,-12.06,2.83,.813);
    } else {
      for(let i=0;i<7;i++) {
        const x=(i-3)*8.34;
        const kind=['palm','bloom','fern','ficus','bloom','fern','palm'][i];
        const offsets=[-2.26,1.34,-1.78,.76,2.27,.5,-1.42];
        potted(x+offsets[i],floor,-12.31+offsets[6-i]*.75,1.44+.25*(i%3)+.49*rand(),.73+.32*rand(),kind);
      }
      seat(-15.19,.61,.63,0xd6ad62,true);
      seat(15.79,-.61,-.98,0x548c83,true);
      at(-.23,floor,.99,0,()=>{
        shadow(0,0,0,19.39,17.65);
        cyl(0,3.69,0,.48,7.38,0x272c30,'metal');cyl(0,.46,0,3.63,.58,0x282d31,'metal');
        cyl(0,7.69,0,7.06,.69,0xa57546,'oak',6.95,48);
        disc(0,7.94,0,6.97,.116,0x775337);
        for(let i=-4;i<=4;i++) box(0,8.041,i*1.52,2*Math.sqrt(46-(i*1.52)**2),.018,.072,0x724f34);
        mug(-4.44,8.053,.84,ivory); mug(3.56,8.053,1.84,0xadd3d2);
        potted(0,8.043,-2.64,1.45,.58,'bloom');
        cyl(-.64,8.26,2.44,2.24,.32,ivory,'gloss');
        for(let i=0;i<3;i++)ball(-.64+Math.cos(i*tau/3),8.98,2.44+Math.sin(i*tau/3),.78,.739,.78,0xe99520);
      });
      for(const s of [-1,1])potted(24.71*s,floor,8,2.69,.66,s===1?'palm':'fern');
    }
  }
  const wet=surface.domain==='sea';
  if(['pool','poolair','avenue','puddle'].includes(id)){
    const {exterior}=await import('./outings.js');
    exterior({id,A,wall,at,mesh,box,cyl,ball,disc,bend,potted,rand,wet,
      floating:(kind,x,z,w,d,h,a,draw)=>moving.push(separate(x,0,z,a,draw || (()=>float(kind,w,d,h))))});
  }else if(wet) bath(); else airRoom();
  batch(root);
  for(const o of moving)root.add(o);
  for(const [,,,o] of walls)root.add(o);
  if(!wet) {
    // The free space for a camera: inside every wall and below the ceiling.
    const edge=(i,s)=>Math.min(...walls.filter(w=>w[i]===s).map(w=>w[2]));
    const top=walls.find(w=>!w[0]&&!w[1]);
    surface.inside={x:(edge(0,1)-6.2)*A.tank,z:(Math.min(edge(1,1),edge(1,-1))-4.4)*A.tank,y:((top?top[2]:26)-2.8)*A.tank};
  }
  if (baking) return {scene,surface,root,walls,moving};
  const {ao,light:contact}=baked;
  const meshes=receivers(root,moving);
  // A stale cache must not be applied to another mesh after a scene edit.
  let k=0;
  if (meshes.reduce((n,m)=>n+m.geometry.attributes.color.count,0)===ao.length) {
    for(const m of meshes){
      const colors=m.geometry.attributes.color;
      const floor=['floor','tileFloor','quartz','stone','rug'].includes(m.name);
      // Thin folded cloth and polished curved enamel receive strong local bounce.
      const bounce=m.name==='rim'?.86:m.name==='terry'?.58:0;
      for(let i=0;i<colors.count;i++){
        const f=bounce+(1-bounce)*ao[k++]/255;
        if(!floor)colors.setXYZ(i,colors.getX(i)*f,colors.getY(i)*f,colors.getZ(i)*f);
      }
    }
  } else console.warn('room light geometry mismatch',id);
  const light=lightRoom(scene,surface,id,buckets,root,walls,contact);
  surface.light.dir=light.dir.toArray();
  surface.light.sun=light.warm.toArray().map(v=>.42+1.3*v);
  scene.userData.detail=finishes.asphalt?.map||tex.plaster;
  const wave=wet ? (await import('./water.js')).makeWater(scene,root,surface,A,light.dir) : null;
  const picture=roomView(id,scene,root,moving,wave,A.tank,light.dir);
  scene.userData.drawRoom=picture.draw;
  const time={value:0};
  scene.userData.prepare=r=>light.prepare(r);
  scene.userData.mirrors=t=>{for(const k of ['metal','brass','glass','mirror','ice'])if(buckets.has(k))buckets.get(k).envMap=t;};
  scene.userData.animate=(dt,cam,r,driving)=>{
    light.prepare(r);
    time.value+=dt;
    for(let i=0;i<moving.length;i++){
      const o=moving[i], t=time.value*1.84+i*3.52;
      o.position.y=Math.sin(t)*.027;
      o.rotation.z=Math.sin(t*.84)*.019;
      o.rotation.x=Math.cos(t)*.017;
    }
    for(const [x,z,edge,o] of walls) o.visible=!wet || (x||z?cam.position.x*x+cam.position.z*z:cam.position.y)<(edge-(driving?.32:5.6))*A.tank;
    wave?.update(r,cam,dt);
  };
  return {scene,surface,dispose(){
    picture.dispose();wave?.dispose(); light.dispose();
    scene.traverse(o=>{ if(o.isMesh){ o.geometry.dispose(); if(o.material.isShaderMaterial)o.material.dispose(); } });
    for(const m of buckets.values())m.dispose();
    for(const t of textures)t.dispose();
  }};
}
