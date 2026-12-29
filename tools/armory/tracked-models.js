import * as THREE from 'three';

// Original game-scale miniatures. Each moving part has its own baked, vertex-coloured mesh.
const cache = new Map();
const material = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.83, metalness:.18});
const SAND = 0xc9aa68, HIGHLIGHT = 0xe2c888, SHADE = 0x977747, DEEP = 0x735c39;
const C = {rubber:0x202624, track:0x343b36, shadow:0x222a27, steel:0x626960, glass:0x293f43, lamp:0xe6dca5, white:0xe6e4d3};
function builder() {
  const all=[];
  function add(g,c,x=0,y=0,z=0,rx=0,ry=0,rz=0) {
    if(g.index) g=g.toNonIndexed(); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz)),new THREE.Vector3(1,1,1)));
    const col=new THREE.Color(c), colors=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<colors.length;i+=3){colors[i]=col.r;colors[i+1]=col.g;colors[i+2]=col.b;} g.setAttribute('color',new THREE.BufferAttribute(colors,3)); all.push(g);
  }
  const box=(x,y,z,w,h,d,c,rx=0,ry=0,rz=0)=>add(new THREE.BoxGeometry(w,h,d),c,x,y,z,rx,ry,rz);
  const cyl=(x,y,z,r,len,c,axis='y',segments=12)=>add(new THREE.CylinderGeometry(r,r,len,segments),c,x,y,z,axis==='z'?Math.PI/2:0,0,axis==='x'?Math.PI/2:0);
  const torus=(x,y,z,r,t,c,axis='z')=>add(new THREE.TorusGeometry(r,t,6,24),c,x,y,z,axis==='y'?Math.PI/2:0,0,axis==='x'?Math.PI/2:0);
  const taper=(x,y,z,w,h,d,top,c)=>{const g=new THREE.BoxGeometry(w,h,d); const p=g.attributes.position; for(let i=0;i<p.count;i++) if(p.getY(i)>0){p.setX(i,p.getX(i)*top);p.setZ(i,p.getZ(i)*top);} g.computeVertexNormals();add(g,c,x,y,z);};
  const profile=(points,depth,z,c)=>{const shape=new THREE.Shape();shape.moveTo(...points[0]);for(const p of points.slice(1))shape.lineTo(...p);shape.closePath();const geom=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:8});geom.translate(0,0,z-depth/2);add(geom,c);};
  const capsule=(x,y,z,length,r,depth,c)=>{const s=new THREE.Shape(),a=length/2-r;s.moveTo(-a,-r);s.lineTo(a,-r);s.absarc(a,0,r,-Math.PI/2,Math.PI/2,false);s.lineTo(-a,r);s.absarc(-a,0,r,Math.PI/2,Math.PI*1.5,false);const geom=new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:false,curveSegments:8});geom.translate(x,y,z-depth/2);add(geom,c);};
  function finish(){const attrs=['position','normal','color'], out=new THREE.BufferGeometry(); for(const a of attrs){const n=all.reduce((s,g)=>s+g.attributes[a].array.length,0), arr=new Float32Array(n);let off=0;for(const g of all){arr.set(g.attributes[a].array,off);off+=g.attributes[a].array.length;}out.setAttribute(a,new THREE.BufferAttribute(arr,3));} all.forEach(g=>g.dispose());out.computeBoundingSphere();return out;}
  return {box,cyl,torus,taper,profile,capsule,finish};
}
function flag(b,x,y,z,colors,vertical=false){colors.forEach((c,i)=>b.box(x+(vertical?(i-1)*.013:0),y+(vertical?0:(1-i)*.009),z,.013,.009,.002,c));}
function runningGear(b,paint,variant){
  // Side profile gives the hull its sloped glacis and raised engine deck.
  b.profile([[-.48,.08],[-.45,.20],[-.37,.25],[.25,.25],[.48,.17],[.43,.075]],.35,0,paint);
  b.profile([[-.40,.21],[-.34,.27],[.22,.27],[.42,.205]],.34,0,paint);
  for(const s of [-1,1]){
    b.capsule(0,.095,s*.213,.96,.088,.085,C.track);
    b.capsule(0,.095,s*.258,.86,.070,.006,0x586354);
    const count=variant==='stormer'?5:variant==='t90m'?6:7;for(let i=0;i<count;i++){let x=variant==='stormer'?-.32+i*.16:variant==='t90m'?-.35+i*.14:-.36+i*.12;const r=variant==='t90m'?.047:.054;b.cyl(x,.09,s*.268,r,.012,0x89917b,'z',16);b.cyl(x,.09,s*.276,r*.74,.008,paint,'z',16);b.cyl(x,.09,s*.282,.012,.005,DEEP,'z');b.torus(x,.09,s*.284,r*.80,.0025,HIGHLIGHT);for(let k=0;k<6;k++){const a=k*Math.PI/3;b.cyl(x+Math.cos(a)*r*.48,.09+Math.sin(a)*r*.48,s*.286,.0026,.003,DEEP,'z',6);}}
    // Tread pads follow the flat run and the curved drive/idler ends.
    for(let i=0;i<17;i++)for(const y of [.009,.181])b.box(-.38+i*.0475,y,s*.213,.027,.009,.09,0x7b8271);
    for(const x of [-.392,.392])for(let i=-3;i<=3;i++){const a=i*Math.PI/8+(x>0?Math.PI/2:-Math.PI/2), px=x+Math.sin(a)*.086, py=.095+Math.cos(a)*.086;b.box(px,py,s*.213,.026,.009,.09,0x7b8271,0,0,-a);}
    if(variant==='t90m'){for(let i=0;i<6;i++){const x=-.36+i*.132;b.profile([[x-.062,.15],[x-.062,.224],[x+.055,.224],[x+.062,.15]],.03,s*.213,i%2?paint:SHADE);b.box(x,.177,s*.231,.095,.008,.004,SHADE);}}
    else if(variant==='challenger'){b.profile([[-.44,.135],[-.40,.234],[.33,.234],[.43,.185],[.42,.135]],.032,s*.209,paint);for(let i=0;i<6;i++)b.box(-.32+i*.13,.182,s*.229,.004,.087,.004,SHADE);}
    else {b.profile([[-.44,.165],[-.41,.225],[-.27,.235],[.34,.235],[.43,.20],[.40,.165]],.026,s*.203,paint);for(let i=0;i<6;i++)b.box(-.32+i*.13,.195,s*.22,.004,.055,.003,C.shadow);}
    b.box(.34,.235,s*.13,.23,.025,.08,paint,0,0,-.17);
    b.box(-.34,.25,s*.17,.16,.025,.045,SHADE);
    for(let i=0;i<20;i++){const x=-.38+i*.04;b.box(x,.184,s*.213,.006,.005,.08,DEEP);b.box(x,.008,s*.213,.006,.005,.08,DEEP);}
    for(let i=0;i<6;i++){const x=-.31+i*.12;b.cyl(x,.231,s*.224,.003,.004,HIGHLIGHT,'z',8);b.box(x,.226,s*.207,.07,.005,.022,SHADE);}
    for(let i=0;i<3;i++){const x=-.26+i*.24;b.torus(x,.251,s*.175,.013,.0025,DEEP,'y');b.box(x,.249,s*.175,.03,.004,.012,SAND);}
    b.box(-.27,.261,s*.145,.21,.018,.028,SHADE);b.box(-.27,.271,s*.145,.19,.004,.018,HIGHLIGHT);
  }
  b.box(.425,.205,0,.15,.035,.30,paint,0,0,-.32);
  for(const z of [-.13,.13]){b.box(.468,.212,z,.015,.023,.043,SHADE);b.box(.478,.216,z,.006,.012,.024,C.lamp);}
  for(let i=0;i<6;i++)b.box(-.32+i*.032,.266,0,.009,.006,.19,C.shadow);
  b.box(-.455,.19,0,.025,.06,.29,SHADE);
  for(let i=0;i<10;i++) b.box(-.39+i*.018,.273,.09,.008,.004,.115,DEEP);
  for(const z of [-.12,.12]){b.cyl(.425,.233,z,.008,.008,HIGHLIGHT,'y',10);b.box(.36,.252,z,.10,.006,.015,SHADE);}
  b.box(-.47,.185,-.10,.005,.014,.032,0xb75d45);b.box(-.47,.185,.10,.005,.014,.032,0xb75d45);
}

function trackedParts(id,team){
 const b=builder(),t=builder(),g=builder();
 const stormer=id==='stormer', msta=id==='msta', as90=id==='as90';
 const band=team===1?0xf15d4a:0x4bb9ef;
 runningGear(b,SAND,msta?'t90m':id);
 if(as90){
   // Shorter tall turret, angular forward glacis and a strong rear bustle.
   t.cyl(0,.025,0,.165,.05,DEEP, 'y',20);
   t.taper(-.055,.155,0,.60,.27,.38,.85,SAND);
   t.box(-.28,.14,0,.20,.22,.35,SHADE);t.box(-.36,.15,0,.14,.22,.37,SAND);t.box(-.39,.24,0,.10,.11,.39,HIGHLIGHT);t.box(-.20,.30,0,.23,.025,.30,SAND);
   for(const side of [-1,1]){t.box(.16,.14,side*.105,.23,.20,.15,HIGHLIGHT,0,side*.15,-.15);t.box(-.10,.15,side*.195,.42,.16,.025,SAND);t.box(-.22,.25,side*.15,.23,.04,.07,SHADE);t.box(-.23,.275,side*.15,.20,.02,.065,SAND);}
   t.cyl(-.12,.30,-.10,.062,.02,DEEP,'y',20);t.cyl(-.12,.315,-.10,.047,.01,HIGHLIGHT,'y',20);
   t.box(.04,.31,.10,.10,.07,.075,SAND);t.box(.096,.32,.10,.008,.035,.055,C.glass);
   g.cyl(.04,0,0,.045,.13,SHADE,'x',16);g.cyl(.37,0,0,.022,.67,SAND,'x',16);g.cyl(.30,0,0,.028,.12,HIGHLIGHT,'x',16);g.cyl(.72,0,0,.032,.08,DEEP,'x',16);g.box(.72,0,0,.075,.044,.075,SHADE);g.cyl(.764,0,0,.012,.004,C.shadow,'x');
 }else if(msta){
   // Long, low front and rounded shoulders flowing into a tall rear turret.
   t.cyl(0,.025,0,.16,.05,DEEP,'y',20);t.taper(-.09,.125,0,.70,.23,.37,.76,SAND);
   t.box(-.30,.14,0,.23,.23,.34,SAND);t.box(-.39,.16,0,.12,.22,.36,SHADE);t.box(-.25,.258,0,.23,.025,.29,HIGHLIGHT,0,0,.08);for(let i=0;i<6;i++)t.box(-.34+i*.03,.275,0,.009,.005,.25,DEEP);
   for(const side of [-1,1]){t.box(.14,.105,side*.105,.30,.15,.15,HIGHLIGHT,0,side*.18,-.22);t.box(-.13,.13,side*.19,.36,.15,.025,SAND);t.box(-.28,.22,side*.15,.21,.035,.07,SHADE);t.box(-.29,.244,side*.15,.18,.014,.06,SAND);}
   t.cyl(-.16,.255,-.08,.058,.018,DEEP,'y',20);t.cyl(-.16,.267,-.08,.045,.008,SAND,'y',20);
   t.box(.045,.25,.11,.09,.06,.075,SAND);t.box(.095,.26,.11,.008,.03,.055,C.glass);
   g.cyl(.045,0,0,.041,.14,SHADE,'x',16);g.cyl(.37,0,0,.022,.67,SAND,'x',16);g.cyl(.27,0,0,.028,.11,HIGHLIGHT,'x',16);g.cyl(.72,0,0,.032,.08,DEEP,'x',16);g.box(.72,0,0,.07,.043,.068,SHADE);g.cyl(.764,0,0,.012,.004,C.shadow,'x');
 }else{
   // Open upper platform, paired multi-tube missile packs and central optical mast.
   b.box(-.19,.28,0,.34,.08,.30,SAND);b.box(-.19,.325,0,.29,.018,.28,HIGHLIGHT);
   t.cyl(0,.025,0,.145,.05,DEEP,'y',20);t.box(0,.09,0,.36,.13,.27,SAND);t.taper(-.08,.16,0,.25,.10,.25,.85,SAND);
   t.box(-.10,.25,0,.06,.17,.07,SHADE);t.cyl(-.10,.34,0,.04,.04,DEEP,'y',16);t.box(-.07,.365,0,.10,.065,.10,SAND);t.box(-.012,.37,0,.01,.04,.075,C.glass);
   t.box(.12,.14,0,.09,.09,.10,SHADE);t.cyl(-.20,.25,.13,.003,.18,C.shadow,'y',8);
   for(const side of [-1,1]){
     g.box(.10,0,side*.18,.37,.11,.12,SAND);g.box(.10,.062,side*.18,.34,.012,.13,SHADE);
     for(let row=0;row<2;row++)for(let col=0;col<2;col++){
       const y=(row-.5)*.050,z=side*.18+(col-.5)*.053;
       g.cyl(.30,y,z,.023,.04,DEEP,'x',16);g.cyl(.323,y,z,.017,.005,C.shadow,'x',12);g.cyl(.326,y,z,.020,.003,HIGHLIGHT,'x',12);g.cyl(.329,y,z,.015,.003,C.shadow,'x',12);
       g.cyl(-.10,y,z,.021,.025,SHADE,'x',12);
     }
     g.box(.08,-.062,side*.18,.26,.012,.10,DEEP);
   }
 }
 for(const side of [-1,1]){
   const high=stormer?.18:as90?.27:.235, outer=stormer?.14:.205;
   t.box(-.13,stormer?.10:.15,side*outer,.14,.012,.006,band);
   flag(t,-.24,stormer?.11:.13,side*(outer+.005),msta?[0xe3e1d5,0x466995,0xad5146]:[0x354f76,0xe4e2d8,0xb84d47]);
   t.box(-.23,high,side*.13,.16,.025,.06,SAND);for(let i=0;i<3;i++)t.box(-.29+i*.055,high+.015,side*.13,.005,.004,.065,DEEP);
   for(let i=0;i<4;i++){t.cyl(.09-i*.035,stormer?.14:.19,side*(outer+.01),.009,.035,DEEP,'z',8);t.cyl(-.25+i*.10,high-.04,side*(outer+.015),.003,.004,HIGHLIGHT,'z',8);}
   for(let i=0;i<2;i++)t.torus(-.24+i*.14,high+.015,side*.10,.01,.002,DEEP,'y');
 }
 if(!stormer){
   for(const side of [-1,1]){
     for(let i=0;i<5;i++){let x=-.32+i*.055;t.box(x,as90?.295:.265,side*.14,.005,.004,.06,DEEP);t.cyl(x,.16,side*.22,.0025,.004,HIGHLIGHT,'z',6);}
     t.box(-.35,.13,side*.20,.09,.12,.025,SHADE);for(let i=0;i<4;i++)t.box(-.35,.09+i*.025,side*.216,.065,.005,.004,HIGHLIGHT);
   }
   t.cyl(-.25,.34,.13,.003,.16,C.shadow,'y',8);
 }
 const geometries=[b.finish(),t.finish(),g.finish()];
 // The Stormer is a shorter light carrier with a visibly smaller running gear.
 if(stormer)geometries[0].scale(.84,.90,.90);
 return {geometries,turret:stormer?[-.10,.32,0]:[-.045,.252,0],gun:stormer?[.13,.15,0]:[.245,as90?.16:.135,0],muzzle:stormer?[.33,0,0]:[.768,0,0]};
}

/** Parts are returned separately: body.add(turret); turret.add(gun). */
export function trackedModel(id,team=0){
 if(!['as90','stormer','msta'].includes(id))throw new Error(`Unknown tracked model: ${id}`);
 team=team===1?1:0;const key=id+team;let data=cache.get(key);if(!data){data=trackedParts(id,team);cache.set(key,data);}
 const [body,turret,gun]=data.geometries.map(geometry=>{const group=new THREE.Group(),mesh=new THREE.Mesh(geometry,material);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return group;});
 turret.position.fromArray(data.turret);gun.position.fromArray(data.gun);return {body,turret,gun,muzzle:new THREE.Vector3(...data.muzzle)};
}
