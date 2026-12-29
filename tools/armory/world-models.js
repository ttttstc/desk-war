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
    const count=variant==='t90m'?6:7;for(let i=0;i<count;i++){let x=variant==='t90m'?-.35+i*.14:-.36+i*.12;const r=variant==='t90m'?.047:.054;b.cyl(x,.09,s*.268,r,.012,0x89917b,'z',16);b.cyl(x,.09,s*.276,r*.74,.008,paint,'z',16);b.cyl(x,.09,s*.282,.012,.005,DEEP,'z');b.torus(x,.09,s*.284,r*.80,.0025,HIGHLIGHT);for(let k=0;k<6;k++){const a=k*Math.PI/3;b.cyl(x+Math.cos(a)*r*.48,.09+Math.sin(a)*r*.48,s*.286,.0026,.003,DEEP,'z',6);}}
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

function tank(id,team){
  const isA=id==='abrams', isT=id==='t90m';
  const paint=SAND, light=HIGHLIGHT, dark=SHADE;
  const b=builder(),t=builder(),g=builder(); runningGear(b,paint,id);
  const tx=isT?-.035:-.045, ty=.252;
  t.cyl(0,.018,0,.145,.035,C.shadow);
  // Low wedge turret with individual armour cheeks and rear bustle.
  if(isT){
    // Compact low turret, distinct rounded shoulders and an exposed rear deck.
    t.taper(-.01,.065,0,.47,.11,.32,.74,paint);
    t.box(.16,.067,-.10,.17,.08,.105,light,0,-.23,-.08);t.box(.16,.067,.10,.17,.08,.105,light,0,.23,-.08);
    t.box(-.25,.068,0,.09,.07,.25,dark);
    for(let i=0;i<7;i++)b.box(-.38+i*.024,.271,0,.009,.007,.25,C.shadow);
  }else if(isA){
    // The broad wedge front and extended bustle give Abrams a long arrow-shaped plan.
    t.taper(-.035,.085,0,.61,.15,.37,.79,paint);
    for(const side of [-1,1]){t.box(.155,.09,side*.105,.28,.12,.15,light,0,side*.26,-.10);t.box(.235,.075,side*.105,.13,.085,.125,paint,0,side*.30,-.13);}
    t.box(-.31,.085,0,.22,.10,.31,dark);t.box(-.41,.105,0,.16,.105,.35,paint);
  }else{
    // High sloped front cheeks and a broad, boxier rear are Challenger's silhouette.
    t.taper(-.03,.10,0,.58,.19,.38,.82,paint);
    for(const side of [-1,1]){t.box(.15,.10,side*.11,.27,.17,.16,light,0,side*.17,-.23);t.box(.25,.075,side*.105,.12,.12,.15,paint,0,side*.2,-.25);}
    t.box(-.27,.095,0,.18,.13,.31,dark);t.box(-.34,.11,0,.12,.11,.36,paint);
  }
  for(const s of [-1,1]){
    t.box(-.12,isT?.065:.085,s*(isT?.17:.19),isT?.25:.32,isT?.05:.075,.025,light);
    for(let i=0;i<4;i++)t.box(-.23+i*.07,.128,s*.198,.055,.025,.012,dark);
    t.box(.12,isT?.12:.155,s*.115,.17,.014,.11,light,0,s*.18,0);
    t.box(-.20,isT?.125:.16,s*.15,.11,.016,.06,dark);
  }
  t.cyl(-.07,.171,-.07,.061,.012,dark);t.cyl(-.07,.179,-.07,.045,.010,light);
  t.cyl(-.12,.17,.095,.049,.012,dark); t.box(.065,.175,.115,.08,.045,.07,dark);t.box(.075,.198,.115,.052,.016,.05,C.glass);
  t.box(-.22,.172,-.1,.13,.04,.10,paint);
  // A small sight and aerial catch the light in top-down view.
  t.cyl(-.28,.23,.15,.006,.13,C.shadow);t.box(.1,.188,-.13,.055,.035,.052,paint);t.box(.13,.19,-.13,.008,.022,.035,C.glass);
  for(const side of [-1,1]){for(let i=0;i<3;i++)t.cyl(.12-i*.032,.10,side*.208,.010,.044,SHADE,'z',8);t.box(-.22,.148,side*.18,.11,.012,.025,SHADE);t.box(-.22,.158,side*.18,.09,.009,.016,light);}
  if(isA){t.box(-.39,.17,0,.21,.065,.37,SHADE);for(let i=0;i<6;i++)t.box(-.49+i*.04,.208,0,.006,.006,.36,light);t.box(.03,.21,.11,.10,.04,.08,paint);t.cyl(-.06,.225,-.07,.05,.035,dark);t.box(-.04,.255,-.07,.11,.05,.085,light);t.box(.018,.257,-.07,.014,.024,.045,0x344c4c);t.cyl(.09,.264,-.07,.008,.15,C.shadow,'x',8);}
  if(isT){t.box(-.10,.157,-.02,.16,.008,.10,SHADE,0,-.35,0);t.box(-.15,.155,.11,.12,.009,.06,SHADE,0,.3,0);for(const s of [-1,1])for(let i=0;i<4;i++)t.box(.12-i*.075,.145,s*.18,.065,.035,.038,dark,0,s*.12,0);t.box(-.26,.09,0,.07,.06,.25,SHADE);}
  if(!isA&&!isT){t.box(-.08,.165,-.065,.12,.008,.08,SHADE,0,.28,0);t.box(-.20,.163,.11,.15,.009,.07,SHADE,0,-.3,0);t.box(.04,.177,0,.28,.028,.25,dark);t.box(.2,.14,-.16,.12,.07,.055,paint);t.cyl(-.23,.205,-.13,.006,.17,C.shadow);t.box(.05,.23,-.10,.105,.075,.09,light);t.box(.106,.235,-.10,.008,.04,.06,0x3e5856);t.box(-.13,.23,.11,.09,.06,.08,light);t.box(-.08,.235,.11,.008,.035,.05,0x3e5856);}
  for(const side of [-1,1]){
    for(let i=0;i<5;i++){const x=-.25+i*.09;t.cyl(x,.16,side*.195,.003,.004,HIGHLIGHT,'z',8);t.box(x,.156,side*.20,.035,.006,.004,DEEP);}
    for(let i=0;i<4;i++){const x=-.22+i*.13;t.torus(x,.18,side*.12,.011,.002,DEEP,'y');t.box(x,.18,side*.12,.024,.003,.01,SAND);}
    t.box(-.24,.17,side*.11,.13,.028,.045,SAND);t.box(-.24,.186,side*.11,.13,.004,.048,HIGHLIGHT);
    for(let i=0;i<3;i++)t.box(-.29+i*.05,.189,side*.11,.005,.003,.05,DEEP);
  }
  for(const q of [[-.07,-.07],[-.12,.095]]){t.torus(q[0],.183,q[1],.041,.0025,DEEP,'y');for(let i=0;i<8;i++){const a=i*Math.PI/4;t.cyl(q[0]+Math.cos(a)*.035,.186,q[1]+Math.sin(a)*.035,.002,.003,HIGHLIGHT,'y',6);}}
  t.box(-.23,.24,.15,.02,.055,.02,SHADE);t.cyl(-.23,.29,.15,.003,.09,C.shadow,'y',8);
  const teamColor=team===0?0x4bb9ef:0xf15d4a;
  for(const s of [-1,1]){t.box(-.14,.117,s*.206,.18,.012,.004,teamColor);if(isT)flag(t,-.25,.08,s*.208,[0xe3e1d5,0x466995,0xad5146]);else if(isA){flag(t,-.25,.08,s*.208,[0xe1dbcc,0xb04e44,0xe1dbcc]);t.box(-.26,.089,s*.211,.014,.009,.002,0x354f76);}else{t.box(-.25,.08,s*.208,.043,.027,.002,0x354f76);t.box(-.25,.08,s*.210,.043,.007,.002,0xe4e2d8);t.box(-.25,.08,s*.211,.007,.027,.002,0xe4e2d8);t.box(-.25,.08,s*.212,.043,.003,.002,0xb84d47);t.box(-.25,.08,s*.213,.003,.027,.002,0xb84d47);}}
  // Gun origin is the elevation pivot. The sleeve and muzzle move as one piece.
  g.cyl(.04,0,0,.047,.13,dark,'x');g.cyl(.32,0,0,.019,.58,paint,'x');g.cyl(.30,0,0,.025,.13,light,'x');g.cyl(.63,0,0,.022,.05,dark,'x');g.cyl(.658,0,0,.013,.004,C.shadow,'x');
  return {geometries:[b.finish(),t.finish(),g.finish()],turret:[tx,ty,0],gun:[.245,.095,0],muzzle:[.662,0,0]};
}
function gepard(team){
 const b=builder(),t=builder(),g=builder(),paint=SAND,light=HIGHLIGHT,dark=SHADE;runningGear(b,paint,'gepard');
 t.cyl(0,.025,0,.17,.05,dark);t.taper(-.015,.13,0,.48,.20,.36,.82,paint);t.box(-.22,.13,0,.12,.16,.28,dark);t.box(.16,.13,0,.15,.14,.3,light);
 for(const s of [-1,1]){t.box(0,.13,s*.202,.35,.12,.065,paint);t.box(-.07,.19,s*.24,.16,.045,.025,dark);t.box(-.13,.14,s*.24,.13,.012,.005,team?0xf15d4a:0x4bb9ef);flag(t,-.20,.13,s*.237,[0x242424,0xad4d3e,0xd6aa57]);}
 t.cyl(-.13,.255,0,.056,.014,dark);t.box(.05,.24,0,.14,.04,.12,light);
 // Large rear search radar and front tracking radar make the silhouette distinct.
 t.box(-.24,.30,0,.035,.18,.055,dark);t.cyl(-.25,.39,0,.105,.025,paint,'x',16);t.cyl(-.232,.39,0,.077,.006,C.shadow,'x',16);
 for(const side of [-1,1]){for(let i=0;i<3;i++)t.cyl(.08-i*.03,.17,side*.245,.009,.04,dark,'z',8);t.box(-.12,.215,side*.17,.13,.012,.04,light);}t.box(.18,.25,0,.05,.055,.11,dark);t.cyl(.21,.28,0,.065,.02,paint,'x');
 for(const side of [-1,1]){for(let i=0;i<9;i++){t.box(-.18+i*.036,.205,side*.235,.004,.025,.006,DEEP);t.cyl(-.18+i*.036,.18,side*.24,.0025,.004,HIGHLIGHT,'z',6);}t.torus(-.11,.255,side*.10,.034,.003,DEEP,'y');t.box(-.1,.25,side*.16,.15,.025,.04,SAND);}
 for(let i=0;i<12;i++){const a=i*Math.PI/6;t.cyl(-.23,.39+Math.cos(a)*.082,Math.sin(a)*.082,.002,.004,HIGHLIGHT,'x',6);}
 for(const s of [-1,1]){g.box(.03,0,s*.215,.13,.09,.075,dark);g.cyl(.30,0,s*.215,.014,.55,paint,'x');g.cyl(.58,0,s*.215,.019,.035,dark,'x');g.cyl(.60,0,s*.215,.009,.004,C.shadow,'x');}
 return {geometries:[b.finish(),t.finish(),g.finish()],turret:[-.04,.25,0],gun:[.15,.14,0],muzzle:[.604,0,0]};
}
function caesar(team){
 const b=builder(),t=builder(),g=builder(),paint=SAND,light=HIGHLIGHT,dark=SHADE;
 b.box(0,.14,0,.98,.11,.28,dark);b.box(-.13,.19,0,.62,.11,.30,paint);
 for(const s of [-1,1])for(const x of [-.35,-.12,.32]){b.cyl(x,.09,s*.195,.085,.075,C.rubber,'z',16);b.cyl(x,.09,s*.239,.045,.012,SHADE,'z');b.cyl(x,.09,s*.248,.018,.006,DEEP,'z');b.torus(x,.09,s*.25,.036,.003,HIGHLIGHT);for(let k=0;k<8;k++){const a=k*Math.PI/4;b.cyl(x+Math.cos(a)*.027,.09+Math.sin(a)*.027,s*.253,.0025,.004,DEEP,'z',6);}for(let i=0;i<16;i++){let a=i*Math.PI/8;b.box(x+Math.sin(a)*.080,.09+Math.cos(a)*.072,s*.195,.024,.012,.082,C.track,0,0,-a);}}
 b.profile([[.13,.18],[.13,.34],[.20,.39],[.43,.39],[.49,.31],[.50,.19]],.32,0,paint);b.box(.48,.315,0,.016,.105,.27,dark,0,0,-.34);b.box(.491,.318,-.062,.009,.07,.105,0x4b6262,0,0,-.34);b.box(.491,.318,.062,.009,.07,.105,0x4b6262,0,0,-.34);b.box(.505,.22,0,.02,.035,.28,SHADE);b.box(.515,.208,0,.01,.009,.22,HIGHLIGHT);for(const z of [-.10,.10])b.box(.519,.235,z,.008,.017,.04,C.lamp);
 for(const s of [-1,1]){b.box(.32,.30,s*.163,.16,.08,.007,0x4b6262);b.box(.245,.30,s*.168,.008,.075,.008,light);b.box(.395,.30,s*.168,.008,.075,.008,light);b.box(.32,.34,s*.168,.15,.008,.008,light);b.box(.28,.21,s*.173,.10,.035,.012,light);b.box(.38,.2,s*.17,.10,.01,.01,team?0xf15d4a:0x4bb9ef);flag(b,.26,.24,s*.18,[0x3b5687,0xe9e8db,0xc95149],true);}
 b.box(-.30,.252,-.08,.18,.015,.09,SHADE,0,.2,0);b.box(-.16,.252,.09,.18,.015,.09,HIGHLIGHT,0,-.3,0);b.box(-.39,.23,0,.19,.08,.32,light);b.box(-.48,.12,0,.06,.17,.34,dark);for(let i=0;i<4;i++)b.box(-.36+i*.04,.277,0,.012,.007,.25,dark);
 for(const side of [-1,1]){b.box(-.20,.21,side*.172,.34,.065,.035,SAND);for(let i=0;i<6;i++){b.box(-.34+i*.055,.246,side*.175,.004,.005,.04,DEEP);b.cyl(-.34+i*.055,.22,side*.193,.0025,.004,HIGHLIGHT,'z',6);}b.box(.19,.25,side*.172,.12,.025,.027,SHADE);b.torus(.23,.36,side*.17,.012,.002,DEEP,'y');}
 for(let i=0;i<12;i++)b.box(-.38+i*.015,.282,0,.006,.005,.23,DEEP);
 for(const side of [-1,1]){b.box(-.24,.285,side*.12,.20,.025,.07,SAND);for(let i=0;i<3;i++){b.box(-.30+i*.06,.300,side*.12,.005,.004,.075,DEEP);b.torus(-.30+i*.06,.306,side*.12,.008,.0018,DEEP,'y');}b.cyl(-.43,.185,side*.20,.014,.06,SHADE,'z');b.box(-.46,.16,side*.12,.04,.12,.04,SHADE);}
 b.torus(.30,.39,.06,.028,.0025,DEEP,'y');b.box(.30,.391,.06,.038,.004,.02,SAND);
 t.cyl(0,.02,0,.13,.04,dark);t.box(0,.09,0,.24,.13,.23,paint);t.box(-.12,.1,0,.13,.16,.28,light);t.box(.08,.15,0,.12,.08,.12,dark);for(const s of [-1,1]){t.box(-.13,.15,s*.16,.2,.05,.035,paint);t.box(-.1,.18,s*.15,.12,.015,.04,team?0xf15d4a:0x4bb9ef);}
 for(const side of [-1,1]){t.cyl(-.08,.20,side*.1,.012,.16,DEEP,'x',12);t.torus(-.1,.19,side*.15,.018,.003,DEEP,'y');for(let i=0;i<5;i++)t.cyl(-.2+i*.04,.15,side*.18,.003,.004,HIGHLIGHT,'z',8);}
 g.cyl(.05,0,0,.042,.16,dark,'x');g.cyl(.36,0,0,.021,.65,paint,'x');g.cyl(.69,0,0,.034,.08,dark,'x');g.box(.69,0,0,.06,.035,.074,dark);g.cyl(.735,0,0,.012,.004,C.shadow,'x');
 return {geometries:[b.finish(),t.finish(),g.finish()],turret:[-.18,.25,0],gun:[.08,.19,0],muzzle:[.74,0,0]};
}
// Additional original silhouettes. Hull and movable parts remain independently transformable.
function additionalTracked(id,team){
 const b=builder(),t=builder(),g=builder(), art=id==='pzh2000', leo=id==='leopard', leclerc=id==='leclerc';
 runningGear(b,SAND,id);
 const band=team?0xf15d4a:0x4bb9ef;
 if(leo){
   // Broad sharply swept modular cheeks and raised independent sight.
   t.taper(-.03,.09,0,.60,.16,.37,.78,SAND);
   for(const side of [-1,1]){t.box(.13,.10,side*.12,.28,.15,.15,HIGHLIGHT,0,side*.31,-.15);t.box(.23,.075,side*.105,.16,.11,.14,SAND,0,side*.40,-.2);t.box(-.10,.10,side*.19,.32,.08,.035,SHADE);t.box(-.25,.17,side*.14,.15,.025,.07,SAND);}
   t.box(-.32,.10,0,.16,.11,.35,SHADE);t.box(-.39,.16,0,.14,.07,.34,SAND);
   t.cyl(-.11,.19,-.09,.052,.015,DEEP);t.box(.01,.21,.12,.09,.07,.08,SAND);t.box(.06,.22,.12,.008,.04,.055,C.glass);
   for(const side of [-1,1])b.profile([[-.44,.14],[-.40,.235],[.32,.235],[.43,.185],[.4,.14]],.032,side*.213,SAND);
 }else if(leclerc){
   // Compact asymmetric turret, angular cheeks and pronounced rear bustle.
   t.taper(-.02,.085,0,.51,.15,.35,.78,SAND);t.box(.13,.095,-.10,.24,.12,.15,HIGHLIGHT,0,-.20,-.1);t.box(.10,.095,.10,.19,.12,.13,SAND,0,.14,-.08);
   t.box(-.28,.095,0,.18,.11,.32,SHADE);t.box(-.36,.12,0,.16,.12,.31,SAND);t.box(-.39,.19,0,.14,.04,.33,HIGHLIGHT);
   t.cyl(-.09,.18,-.085,.05,.015,DEEP);t.box(.06,.21,.10,.08,.08,.075,HIGHLIGHT);t.box(.105,.22,.10,.007,.042,.055,C.glass);
   for(const side of [-1,1]){b.box(-.27,.24,side*.18,.22,.04,.05,SAND);for(let i=0;i<5;i++)b.box(-.36+i*.12,.18,side*.223,.1,.07,.018,SAND);}
 }else{
   // Large slab-sided, rear-extended self-propelled artillery superstructure.
   t.taper(-.055,.15,0,.67,.27,.40,.90,SAND);t.box(-.29,.145,0,.20,.22,.37,SHADE);t.box(-.36,.15,0,.14,.23,.39,SAND);t.box(.23,.135,0,.18,.21,.34,HIGHLIGHT);
   for(const side of [-1,1]){t.box(-.08,.15,side*.205,.49,.15,.025,SAND);t.box(-.20,.245,side*.16,.22,.03,.065,SHADE);t.box(.12,.23,side*.15,.15,.035,.07,SAND);}
   for(const side of [-1,1]){
     t.box(-.17,.25,side*.18,.30,.025,.08,SHADE);t.box(-.17,.267,side*.18,.27,.012,.065,SAND);
     for(let i=0;i<6;i++){const x=-.30+i*.055;t.box(x,.275,side*.18,.004,.004,.07,DEEP);t.cyl(x,.215,side*.218,.003,.005,HIGHLIGHT,'z',8);}
     t.box(.12,.14,side*.22,.19,.13,.015,SAND);t.box(.12,.205,side*.23,.17,.006,.006,HIGHLIGHT);
     t.box(-.35,.14,side*.21,.08,.13,.025,SHADE);for(let i=0;i<4;i++)t.box(-.36,.10+i*.027,side*.226,.065,.006,.004,HIGHLIGHT);
   }
   t.cyl(-.13,.30,-.10,.065,.02,DEEP);t.cyl(-.13,.315,-.10,.05,.012,HIGHLIGHT);t.box(.03,.31,.11,.09,.06,.08,SAND);t.box(.08,.32,.11,.008,.035,.06,C.glass);
   for(const side of [-1,1])b.box(-.29,.24,side*.18,.26,.06,.05,SAND);
 }
 for(const side of [-1,1]){
   t.box(-.11,art?.13:.11,side*(art?.222:.21),.15,.012,.006,band);
   flag(t,-.23,art?.15:.11,side*(art?.223:.213),leclerc?[0x3b5687,0xe9e8db,0xc95149]:[0x242424,0xad4d3e,0xd6aa57],leclerc);
   for(let i=0;i<4;i++){t.cyl(.09-i*.032,art?.20:.11,side*(art?.22:.21),.009,.04,DEEP,'z',8);t.cyl(-.23+i*.10,art?.255:.16,side*(art?.22:.20),.0025,.004,HIGHLIGHT,'z',6);}
   t.box(-.23,art?.28:.18,side*.13,.14,.025,.055,SAND);for(let i=0;i<3;i++)t.box(-.28+i*.05,art?.296:.196,side*.13,.005,.004,.06,DEEP);
   for(let i=0;i<3;i++)t.torus(-.22+i*.14,art?.29:.19,side*.12,.012,.002,DEEP,'y');
 }
 for(const side of [-1,1]){t.box(-.30,art?.29:.195,side*.12,.10,.018,.05,HIGHLIGHT);t.box(-.30,art?.30:.205,side*.12,.09,.004,.052,DEEP);for(let i=0;i<5;i++)t.box(-.34+i*.02,art?.303:.208,side*.12,.004,.004,.052,SAND);}
 t.cyl(-.25,art?.37:.24,.14,.003,.16,C.shadow,'y',8);t.torus(-.11,art?.32:.19,-.09,.042,.0025,DEEP,'y');
 const gp=art?.18:.095;
 g.cyl(.04,0,0,.045,.13,SHADE,'x');g.cyl(art?.36:.32,0,0,art?.023:.019,art?.67:.58,SAND,'x',16);
 g.cyl(.30,0,0,art?.029:.025,.12,HIGHLIGHT,'x',16);g.cyl(art?.71:.63,0,0,art?.03:.022,art?.07:.05,DEEP,'x',16);g.cyl(art?.748:.658,0,0,.012,.004,C.shadow,'x',12);
 return {geometries:[b.finish(),t.finish(),g.finish()],turret:[-.045,.252,0],gun:[.245,gp,0],muzzle:[art?.752:.662,0,0]};
}
function amx10(team){
 const b=builder(),t=builder(),g=builder(),band=team?0xf15d4a:0x4bb9ef;
 // A low, wedge-nosed six-wheel hull distinct from the tall CAESAR truck.
 b.profile([[-.47,.13],[-.42,.23],[-.27,.27],[.22,.27],[.48,.15],[.43,.09],[-.44,.09]],.34,0,SAND);
 b.profile([[-.28,.23],[-.19,.30],[.16,.30],[.30,.23]],.31,0,SAND);
 for(const side of [-1,1]){
   for(const x of [-.32,0,.32]){
     b.cyl(x,.095,side*.21,.092,.085,C.rubber,'z',24);b.cyl(x,.095,side*.258,.055,.012,SHADE,'z',20);b.cyl(x,.095,side*.266,.037,.006,SAND,'z',20);b.torus(x,.095,side*.27,.042,.003,HIGHLIGHT);
     for(let i=0;i<10;i++){const a=i*Math.PI/5;b.cyl(x+Math.cos(a)*.028,.095+Math.sin(a)*.028,side*.271,.0025,.004,DEEP,'z',6);}
     for(let i=0;i<20;i++){const a=i*Math.PI/10;b.box(x+Math.sin(a)*.088,.095+Math.cos(a)*.088,side*.21,.017,.009,.087,C.track,0,0,-a);}
   }
   b.box(0,.20,side*.175,.76,.07,.03,SAND);b.box(-.31,.255,side*.17,.20,.025,.06,SHADE);b.box(.31,.21,side*.18,.16,.035,.04,HIGHLIGHT);
   for(let i=0;i<6;i++)b.cyl(-.34+i*.13,.23,side*.194,.0025,.004,DEEP,'z',6);
   b.torus(-.24,.28,side*.13,.013,.002,DEEP,'y');b.box(-.24,.28,side*.13,.026,.004,.012,SAND);
   b.box(.13,.25,side*.17,.13,.01,.005,band);flag(b,-.18,.23,side*.192,[0x3b5687,0xe9e8db,0xc95149],true);
 }
 for(const z of [-.12,.12]){b.box(.43,.18,z,.03,.025,.05,SHADE,0,0,-.15);b.box(.448,.185,z,.006,.014,.03,C.lamp);}
 for(let i=0;i<10;i++)b.box(-.38+i*.018,.25,0,.007,.004,.17,DEEP);
 t.cyl(0,.02,0,.14,.04,DEEP);t.taper(-.02,.08,0,.47,.14,.32,.75,SAND);
 for(const side of [-1,1]){t.box(.13,.085,side*.105,.2,.10,.12,HIGHLIGHT,0,side*.18,-.12);t.box(-.13,.08,side*.17,.25,.065,.035,SAND);for(let i=0;i<3;i++)t.cyl(.02-i*.03,.11,side*.19,.009,.035,DEEP,'z',8);t.torus(-.13,.16,side*.10,.01,.002,DEEP,'y');}
 for(const side of [-1,1]){t.box(-.15,.15,side*.13,.14,.025,.06,SAND);for(let i=0;i<3;i++)t.box(-.20+i*.05,.165,side*.13,.005,.004,.06,DEEP);t.box(-.13,.11,side*.187,.12,.01,.005,band);t.torus(-.18,.17,side*.09,.012,.002,DEEP,'y');}
 t.box(-.25,.1,0,.12,.09,.28,SHADE);t.cyl(-.08,.17,-.08,.05,.015,DEEP);t.cyl(-.08,.18,-.08,.038,.01,HIGHLIGHT);t.box(.02,.18,.10,.075,.055,.065,SAND);t.box(.06,.19,.10,.008,.032,.048,C.glass);t.cyl(-.23,.23,.12,.003,.14,C.shadow,'y',8);
 g.cyl(.04,0,0,.035,.12,SHADE,'x');g.cyl(.29,0,0,.018,.52,SAND,'x',16);g.cyl(.55,0,0,.024,.045,DEEP,'x',12);g.cyl(.574,0,0,.011,.004,C.shadow,'x',12);
 return {geometries:[b.finish(),t.finish(),g.finish()],turret:[-.035,.26,0],gun:[.20,.09,0],muzzle:[.578,0,0]};
}
/** Returns unparented groups; the caller parents body > turret > gun. */
export function worldModel(id,team=0){
 if(!['abrams','t90m','challenger','caesar','gepard','leopard','pzh2000','leclerc','amx10'].includes(id)) throw new Error(`Unknown world model: ${id}`);
 team=team===1?1:0;const key=id+team;let data=cache.get(key);if(!data){data=id==='caesar'?caesar(team):id==='gepard'?gepard(team):id==='amx10'?amx10(team):['leopard','pzh2000','leclerc'].includes(id)?additionalTracked(id,team):tank(id,team);cache.set(key,data);}
 const groups=data.geometries.map(geometry=>{const group=new THREE.Group();const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return group;});
 const [body,turret,gun]=groups;turret.position.fromArray(data.turret);gun.position.fromArray(data.gun);return {body,turret,gun,muzzle:new THREE.Vector3(...data.muzzle)};
}
