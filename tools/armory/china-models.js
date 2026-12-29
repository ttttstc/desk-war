import * as THREE from 'three';

// Geometry is baked once per vehicle/team; each moving part is one draw call.
const cache = new Map();
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .79, metalness: .24 });
const C = { olive: '#c9aa68', light: '#e2c888', dark: '#977747', brown: '#735c39', rubber: '#272925', track: '#514d40', metal: '#79766a', glass: '#314c4c', lamp: '#d9e3ca', black: '#1b211e', red: '#b42b25', yellow: '#e3bd48' };

function builder() {
  const parts = [];
  function add(g, color, x=0, y=0, z=0, rx=0, ry=0, rz=0) {
    g = g.index ? g.toNonIndexed() : g;
    g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x,y,z);
    const n = g.attributes.position.count, a = new Float32Array(n * 3), c = new THREE.Color(color);
    for (let i=0;i<n;i++) { a[i*3]=c.r; a[i*3+1]=c.g; a[i*3+2]=c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a,3)); parts.push(g);
  }
  const box = (x,y,z,w,h,d,c,rz=0) => add(new THREE.BoxGeometry(w,h,d),c,x,y,z,0,0,rz);
  const cyl = (x,y,z,r,len,c,axis='z',n=12) => add(new THREE.CylinderGeometry(r,r,len,n),c,x,y,z,axis==='z'?Math.PI/2:0,0,axis==='x'?Math.PI/2:0);
  // A chamfered slab: bottom and top rectangles can have different outlines.
  function hull(x0,x1,z0,z1,y0,y1,inset,c) {
    const shape = new THREE.Shape(); shape.moveTo(x0,z0); shape.lineTo(x1,z0); shape.lineTo(x1,z1); shape.lineTo(x0,z1); shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape,{depth:y1-y0,bevelEnabled:true,bevelThickness:inset,bevelSize:inset,bevelSegments:1,steps:1});
    g.rotateX(-Math.PI/2); g.translate(0,y0,0); add(g,c);
  }
  function wedge(x0,x1,z0,z1,y0,y1,frontInset,rearInset,c) {
    const v=[[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],[x0+rearInset,y1,z0],[x1-frontInset,y1,z0],[x1-frontInset,y1,z1],[x0+rearInset,y1,z1]];
    const faces=[[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]], p=[];
    for(const [a,b,c,d] of faces)for(const i of [a,c,b,a,d,c])p.push(...v[i]);
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.computeVertexNormals();add(g,c);
  }
  function finish() {
    const len=parts.reduce((s,g)=>s+g.attributes.position.count,0), p=new Float32Array(len*3), n=new Float32Array(len*3), c=new Float32Array(len*3); let o=0;
    for(const g of parts) { p.set(g.attributes.position.array,o*3); n.set(g.attributes.normal.array,o*3); c.set(g.attributes.color.array,o*3); o+=g.attributes.position.count; g.dispose(); }
    const out=new THREE.BufferGeometry(); out.setAttribute('position',new THREE.BufferAttribute(p,3)); out.setAttribute('normal',new THREE.BufferAttribute(n,3)); out.setAttribute('color',new THREE.BufferAttribute(c,3)); out.computeBoundingSphere(); return out;
  }
  return {add,box,cyl,hull,wedge,finish};
}

function insignia(b,x,y,z,team) {
  const stripe=team===0?'#6ecde8':'#f36e58';
  b.box(x,y,z,.095,.012,.006,stripe);
  b.box(x-.10,y+.012,z,.055,.029,.006,C.red);
  b.box(x-.118,y+.015,z+(z>0?.004:-.004),.009,.009,.003,C.yellow);
}
function wheel(b,x,z,r=.093) {
  b.cyl(x,r,z,r,.065,C.rubber); b.cyl(x,r,z+(z>0?.035:-.035),r*.69,.006,C.dark); b.cyl(x,r,z+(z>0?.039:-.039),r*.35,.008,C.metal);
  for(let i=0;i<10;i++){const a=i*Math.PI/5; b.cyl(x+Math.cos(a)*r*.46,r+Math.sin(a)*r*.46,z+(z>0?.044:-.044),.004,.004,C.light,'z',8);}
  for(let i=0;i<24;i++){const a=i*Math.PI/12;b.box(x+Math.cos(a)*r*.92,r+Math.sin(a)*r*.92,z,.009,.008,.068,C.track,a);}
}
function camoTop(b,x,y,z,step=.035) { const colors=[C.dark,C.brown,C.light]; for(let i=0;i<12;i++){const u=(i%6-2.5)*step,v=(Math.floor(i/6)-.5)*step*.75;b.box(x+u,y,z+v,step*.8,.003,step*.48,colors[(i*5+Math.floor(i/6))%3]);} }
function camoSide(b,x,y,z) {for(let i=0;i<7;i++) b.box(x+(i-3)*.065,y+(i%2)*.023,z,.04+(i%3)*.012,.014,.004,[C.dark,C.light,C.brown][i%3]);}
function vents(b,x,y,z,count,step,axis='x') { for(let i=0;i<count;i++) b.box(x+(axis==='x'?i*step:0),y,z+(axis==='z'?i*step:0),axis==='x'?.009:.065,.004,axis==='z'?.009:.065,C.dark); }
function lights(b,x,y,z) { for(const s of [-1,1]) { b.box(x,y,s*z,.013,.027,.05,C.black); b.box(x+.008,y,s*z,.006,.018,.038,C.lamp); } }
function bolts(b,x,y,z,dx,dz,n,axis='y') {for(let i=0;i<n;i++)b.cyl(x+i*dx,y,z+i*dz,.0025,.003,C.brown,axis,8);}
function hatch(b,x,y,z,r) {b.cyl(x,y,z,r,.012,C.brown,'y',24);b.cyl(x,y+.008,z,r*.88,.008,C.olive,'y',24);b.box(x,y+.014,z,r*.85,.004,.005,C.metal);for(let i=0;i<8;i++){const a=i*Math.PI/4;b.cyl(x+Math.cos(a)*r*.73,y+.014,z+Math.sin(a)*r*.73,.002,.003,C.brown,'y',8);}}
function panels(b,x,y,z,n,step) {for(let i=0;i<n;i++){let p=x+i*step;b.box(p,y,z,step*.86,.052,.008,C.light);b.box(p,y-.022,z+Math.sign(z)*.005,step*.74,.003,.003,C.brown);for(const q of [-.32,.32])b.cyl(p+q*step,y+.018,z+Math.sign(z)*.006,.0025,.003,C.metal,'z',8);}}
function aerial(b,x,y,z,h=.13){b.cyl(x,y+.01,z,.009,.02,C.brown,'y',10);b.cyl(x,y+h/2+.02,z,.0018,h,C.metal,'y',8);}
function sight(b,x,y,z){b.box(x,y,z,.055,.036,.048,C.brown);b.box(x+.025,y+.002,z,.004,.023,.036,C.glass);b.box(x,y+.020,z,.044,.005,.04,C.light);}
function details(b,team) { for(const s of [-1,1]) { insignia(b,-.12,.23,s*.254,team); } }
function track(b,z) {
  const s=Math.sign(z);
  b.box(-.015,.092,z,.785,.151,.105,C.track);
  for(const end of [-1,1]){
    const x=-.015+end*.392;
    b.cyl(x,.092,z,.084,.106,C.track,'z',20);
    b.cyl(x,.092,z+s*.054,.055,.004,C.brown,'z',16);
    for(let i=-4;i<=4;i++){
      const a=i*Math.PI/9;
      const u=x+end*Math.cos(a)*.087, v=.092+Math.sin(a)*.087;
      b.box(u,v,z,.009,.027,.115,C.metal,end*a);
      b.box(u+end*Math.cos(a)*.004,v+Math.sin(a)*.004,z,.007,.017,.082,C.track,end*a);
    }
  }
  b.box(-.015,.007,z,.78,.014,.108,C.track); for(let i=0;i<20;i++) b.box(-.37+i*.038,.007,z,.012,.014,.112,C.metal);
  for(let i=0;i<6;i++){let x=-.34+i*.135; b.cyl(x,.083,z+s*.059,.061,.01,C.rubber,'z',20); b.cyl(x,.083,z+s*.066,.048,.008,C.olive,'z',20); b.cyl(x,.083,z+s*.071,.018,.008,C.metal,'z',16);for(let k=0;k<8;k++){const a=k*Math.PI/4;b.cyl(x+Math.cos(a)*.032,.083+Math.sin(a)*.032,z+s*.076,.003,.003,C.brown,'z',8);}}
  for(let i=0;i<30;i++){const x=-.4+i*.026;b.box(x,.174,z,.018,.009,.112,C.track);b.box(x,.18,z,.011,.004,.073,C.metal);for(const q of [-1,1])b.cyl(x,.18,z+q*.044,.002,.003,C.brown,'y',6);}
  b.box(-.01,.203,z,.78,.061,.116,C.olive); panels(b,-.32,.205,z+s*.061,5,.15);
}
function tank(team) {
 const b=builder(),t=builder(),g=builder();
 for(const s of [-1,1]) track(b,s*.205);
 b.wedge(-.45,.46,-.15,.15,.09,.22,.13,.05,C.olive); b.box(.31,.218,0,.18,.012,.29,C.light,-.02); b.box(-.29,.224,0,.28,.025,.29,C.dark); vents(b,-.38,.24,-.105,7,.023); camoTop(b,-.02,.224,0,.018); lights(b,.46,.17,.14); details(b,team);
 // Interlocking frontal tiles, sloping skirts and towing eyes.
 for(const side of [-1,1]) {
   b.wedge(.29,.455,side*.2-.064,side*.2+.064,.161,.23,.068,.008,C.olive);
   b.box(.34,.233,side*.202,.12,.009,.12,C.light);
   b.box(.447,.12,side*.124,.036,.026,.024,C.metal);
   b.cyl(.453,.115,side*.122,.008,.032,C.dark,'z',8);
   for(let j=0;j<4;j++){
     const z=side*(.021+.038*j);
     b.box(.377,.192,z,.105,.016,.036,C.olive,-.70);
     b.box(.333,.229,z,.026,.008,.035,C.light,-.35);
   }
   for(let j=0;j<6;j++){
     const x=-.322+j*.128;
     b.box(x,.156,side*.268,.121,.05,.009,C.dark);
     b.box(x,.194,side*.271,.117,.063,.012,C.olive);
     b.box(x-.015,.221,side*.278,.057,.005,.004,C.light);
     for(const a of [-1,1]) b.cyl(x+.046*a,.172,side*.278,.003,.004,C.metal,'z',6);
   }
 }
 // Turret: offset wedge plates, bustle, roof equipment and optical housings.
 t.wedge(-.29,.22,-.17,.17,0,.105,.08,.055,C.olive); t.box(-.25,.045,0,.16,.075,.32,C.dark);
 for(const s of [-1,1]) {t.wedge(.06,.24,s<0?-.17:.065,s<0?-.065:.17,.025,.105,.07,.0,C.light); t.box(-.10,.068,s*.18,.19,.075,.025,C.light); for(let i=0;i<3;i++)t.box(-.16+i*.055,.071,s*.197,.045,.048,.008,C.dark); camoSide(t,-.04,.047,s*.204); insignia(t,-.02,.064,s*.209,team);}
 // Small, stepped cheek modules, then the slatted stowage basket.
 for(const side of [-1,1]){
   for(let i=0;i<4;i++){
     const z=side*(.073+i*.029),l=.298-.024*i;
     t.wedge(.087,l,z-.014,z+.014,.028,.103,.103,.008,i%2?C.olive:C.light);
     t.box(l-.051,.069,z,.112,.005,.026,C.olive,-.628);
   }
   t.box(-.275,.095,side*.16,.14,.009,.008,C.brown);
   for(let i=0;i<4;i++)t.box(-.336+i*.036,.068,side*.16,.006,.055,.008,C.dark);
 }
 for(let i=0;i<3;i++)t.box(-.337,.032+i*.024,0,.009,.007,.325,C.dark);
 for(let i=-3;i<=3;i++)t.box(-.337,.065,i*.052,.007,.067,.006,C.brown);
 camoTop(t,-.07,.108,0,.018);
 t.cyl(-.07,.121,-.07,.055,.018,C.dark,'y',16); t.cyl(-.07,.133,-.07,.043,.009,C.light,'y',16); t.box(-.12,.135,.095,.09,.045,.07,C.dark); t.box(-.12,.158,.10,.06,.008,.052,C.glass); t.box(.065,.13,.07,.075,.038,.06,C.dark); t.box(.082,.145,.07,.012,.018,.042,C.glass);
 hatch(t,-.07,.139,-.07,.035);hatch(t,-.17,.112,.02,.032);sight(t,.035,.14,-.10);aerial(t,-.25,.12,.11);aerial(t,-.25,.12,-.11,.09);bolts(t,-.23,.115,.14,.035,0,10);vents(b,-.38,.245,.05,7,.022);
 for(const s of [-1,1]) for(let i=0;i<4;i++)t.cyl(-.12+i*.022,.105,s*.18,.012,.055,C.dark,'x',8);
 g.box(.015,0,0,.09,.075,.11,C.dark); g.cyl(.25,0,0,.019,.50,C.olive,'x',12); g.cyl(.18,0,0,.026,.085,C.light,'x',12); g.cyl(.507,0,0,.022,.018,C.dark,'x',12); g.cyl(.518,0,0,.013,.003,C.black,'x',12);
 return {geometries:[b.finish(),t.finish(),g.finish()],pivot:[-.03,.255,0],gun:[.19,.065,0],muzzle:[.52,0,0]};
}
function ifv(team) {
 const b=builder(),t=builder(),g=builder();
 for(const s of [-1,1]) for(const x of [-.34,-.115,.11,.335]) wheel(b,x,s*.203,.098);
 b.wedge(-.47,.46,-.19,.19,.115,.265,.15,.035,C.olive); b.box(-.24,.27,0,.35,.025,.32,C.olive); b.box(-.18,.288,0,.19,.014,.18,C.dark); for(const s of [-1,1]) {b.box(-.02,.205,s*.202,.78,.035,.018,C.dark); camoSide(b,-.04,.24,s*.202); insignia(b,-.13,.24,s*.215,team); b.box(.30,.267,s*.105,.10,.006,.09,C.glass); b.box(.30,.275,s*.105,.08,.005,.004,C.metal);}
 vents(b,-.36,.286,-.12,5,.025); camoTop(b,-.04,.269,.02,.027); lights(b,.455,.16,.15); b.box(-.47,.21,0,.018,.13,.25,C.dark);
 t.wedge(-.16,.17,-.13,.13,0,.085,.05,.02,C.olive); t.box(-.10,.09,.06,.1,.025,.08,C.dark); t.cyl(-.04,.105,-.055,.041,.018,C.dark,'y',14); t.box(.04,.1,.075,.06,.04,.05,C.dark); t.box(.071,.104,.075,.006,.024,.038,C.glass); camoTop(t,-.03,.088,0,.012);
 hatch(t,-.04,.12,-.055,.027);sight(t,.03,.12,.075);aerial(t,-.12,.10,.08);for(const s of [-1,1])panels(b,-.34,.236,s*.206,6,.12);bolts(b,-.39,.293,-.13,.035,0,9);
 for(const s of [-1,1]) for(let i=0;i<3;i++) t.cyl(-.09+i*.025,.075,s*.13,.009,.045,C.dark,'x',8);
 for(const s of [-1,1]) { t.box(-.04,.06,s*.145,.12,.045,.025,C.light); insignia(t,-.04,.08,s*.16,team); }
 g.box(.005,0,0,.065,.055,.07,C.dark); g.cyl(.19,0,0,.011,.38,C.dark,'x',10); g.cyl(.39,0,0,.015,.035,C.metal,'x',10); g.cyl(.41,0,0,.009,.003,C.black,'x',10);
 return {geometries:[b.finish(),t.finish(),g.finish()],pivot:[-.07,.29,0],gun:[.16,.05,0],muzzle:[.413,0,0]};
}
function rocket(team) {
 const b=builder(),t=builder(),g=builder();
 for(const s of [-1,1]) for(const x of [-.34,-.13,.12,.34]) wheel(b,x,s*.205,.098);
 b.box(0,.15,0,.90,.11,.30,C.dark); b.wedge(.19,.48,-.19,.19,.16,.31,.04,.025,C.olive); b.box(.32,.305,0,.20,.015,.35,C.light);
 for(const s of [-1,1]) {b.box(.462,.267,s*.082,.008,.064,.12,C.glass); b.box(.34,.267,s*.193,.11,.055,.008,C.glass); b.box(.34,.267,s*.199,.005,.056,.008,C.metal); b.box(.23,.22,s*.198,.09,.06,.018,C.dark); insignia(b,.28,.19,s*.21,team); b.box(-.10,.19,s*.18,.48,.055,.04,C.olive); camoSide(b,-.12,.215,s*.203);}
 lights(b,.482,.185,.135); b.box(-.12,.21,0,.58,.035,.32,C.metal); for(let i=0;i<6;i++) b.box(-.35+i*.085,.23,0,.013,.012,.32,C.dark);
 t.cyl(-.05,.012,0,.12,.025,C.dark,'y',16); t.box(-.10,.025,0,.49,.04,.34,C.olive); t.box(-.33,.06,0,.07,.08,.34,C.dark);
 for(const s of [-1,1]) {panels(b,-.35,.206,s*.205,4,.10);aerial(b,.20,.31,s*.15,.075);b.box(-.26,.16,s*.215,.11,.045,.025,C.brown);bolts(b,-.30,.186,s*.225,.025,0,4);}
 vents(b,.255,.317,-.09,6,.016); hatch(b,.27,.318,.07,.025);
 // Two box-shaped launch modules; dark capped circles on their visible ends.
 for(const s of [-1,1]) {g.box(-.05,.055,s*.09,.52,.14,.16,C.olive); g.box(-.05,.13,s*.09,.48,.012,.14,C.light); camoSide(g,-.05,.06,s*.174); for(let i=0;i<5;i++){g.box(-.25+i*.1,.06,s*.178,.008,.12,.008,C.dark);for(const q of [-1,1])g.cyl(-.25+i*.1,.06+q*.048,s*.184,.003,.003,C.metal,'z',8);} for(const dy of [-.033,.033]) for(const dz of [-.034,.034]) {g.cyl(.215,.055+dy,s*.09+dz,.025,.009,C.dark,'x',16); g.cyl(.221,.055+dy,s*.09+dz,.017,.004,C.black,'x',16);} }
 const launcher=g.finish(); launcher.translate(.31,0,0);
 return {geometries:[b.finish(),t.finish(),launcher],pivot:[-.11,.245,0],gun:[-.39,.045,0],muzzle:[.535,.055,0]};
}

function mark(b,x,y,z,team,nation) {
 const s=Math.sign(z), stripe=team===0?'#6ecde8':'#f36e58';b.box(x,y,z,.085,.010,.005,stripe);
 if(nation==='cn') {b.box(x-.10,y+.015,z,.05,.028,.006,C.red);b.box(x-.115,y+.018,z+s*.004,.008,.008,.003,C.yellow);return;}
 b.box(x-.095,y+.015,z,.055,.03,.006,'#eee9d6');
 if(nation==='us'){for(let i=0;i<3;i++)b.box(x-.095,y+.006+i*.009,z+s*.004,.052,.004,.003,C.red);b.box(x-.111,y+.021,z+s*.006,.020,.012,.003,'#355180');}
 else {b.box(x-.095,y+.015,z+s*.004,.052,.009,.003,'#436a9c');b.box(x-.095,y+.005,z+s*.004,.052,.009,.003,C.red);}
}
function pgz(team){
 const b=builder(),t=builder(),g=builder();for(const s of [-1,1]){track(b,s*.205);mark(b,-.12,.24,s*.275,team,'cn');}
 b.wedge(-.45,.46,-.15,.15,.09,.22,.12,.05,C.olive);b.box(-.29,.225,0,.25,.02,.28,C.dark);vents(b,-.38,.24,-.10,8,.022);lights(b,.46,.17,.14);hatch(b,.26,.23,.075,.026);
 t.wedge(-.22,.19,-.17,.17,0,.125,.04,.025,C.olive);for(const s of [-1,1]){panels(t,-.16,.07,s*.175,4,.075);mark(t,-.04,.10,s*.187,team,'cn');for(let i=0;i<3;i++)t.cyl(-.12+i*.024,.125,s*.16,.01,.045,C.brown,'x',10);}
 hatch(t,-.10,.13,-.06,.034);sight(t,.08,.15,.09);aerial(t,-.18,.13,.12);t.box(-.14,.16,-.09,.07,.06,.055,C.dark);t.box(-.14,.20,-.09,.14,.016,.085,C.olive);t.box(-.14,.215,-.09,.11,.013,.065,C.glass);
 t.box(-.20,.18,.06,.07,.06,.05,C.brown);t.box(-.20,.224,.06,.04,.055,.10,C.olive);for(let i=0;i<6;i++)t.box(-.225,.23,.02+i*.016,.006,.045,.007,C.dark);
 for(const s of [-1,1]){g.box(.02,0,s*.07,.09,.07,.06,C.brown);g.cyl(.20,0,s*.07,.012,.40,C.metal,'x',14);g.cyl(.40,0,s*.07,.016,.035,C.dark,'x',14);g.cyl(.42,0,s*.07,.009,.004,C.black,'x',12);for(let i=0;i<3;i++)g.cyl(.10+i*.09,0,s*.07,.015,.01,C.olive,'x',12);}
 return {geometries:[b.finish(),t.finish(),g.finish()],pivot:[-.035,.255,0],gun:[.16,.06,0],muzzle:[.423,0,.07]};
}
function bradley(team){
 const b=builder(),t=builder(),g=builder();for(const s of [-1,1]){track(b,s*.205);mark(b,-.14,.245,s*.275,team,'us');}
 b.wedge(-.45,.46,-.15,.15,.10,.245,.14,.03,C.olive);b.box(-.27,.255,0,.23,.025,.28,C.light);hatch(b,-.29,.27,.04,.04);hatch(b,.16,.253,-.075,.03);vents(b,-.36,.275,-.10,8,.019);lights(b,.455,.16,.14);
 for(const s of [-1,1]){panels(b,-.34,.23,s*.258,5,.14);b.box(-.18,.29,s*.14,.27,.02,.04,C.dark);}
 t.wedge(-.18,.18,-.13,.13,0,.115,.045,.03,C.olive);for(const s of [-1,1]){panels(t,-.12,.065,s*.137,3,.085);mark(t,-.03,.095,s*.151,team,'us');}hatch(t,-.09,.12,-.055,.035);hatch(t,-.04,.12,.075,.035);sight(t,.07,.145,-.07);aerial(t,-.16,.13,.10);t.box(-.04,.075,.18,.20,.075,.075,C.brown);t.box(-.04,.08,.222,.17,.058,.012,C.light);for(const x of [-.09,.01])t.cyl(x,.08,.231,.018,.006,C.black,'z',16);
 g.box(.015,0,0,.09,.06,.09,C.brown);g.cyl(.18,0,0,.012,.36,C.metal,'x',14);g.cyl(.37,0,0,.016,.025,C.dark,'x',14);g.cyl(.385,0,0,.009,.004,C.black,'x',12);
 return {geometries:[b.finish(),t.finish(),g.finish()],pivot:[-.09,.275,0],gun:[.17,.06,0],muzzle:[.39,0,0]};
}
function himars(team){
 const b=builder(),t=builder(),g=builder();for(const s of [-1,1])for(const x of [-.31,-.095,.30])wheel(b,x,s*.205,.105);
 b.box(-.01,.15,0,.90,.10,.30,C.brown);b.wedge(.14,.47,-.19,.19,.15,.30,.035,.02,C.olive);b.box(.30,.305,0,.27,.015,.34,C.light);for(const s of [-1,1]){b.box(.452,.255,s*.085,.01,.06,.13,C.glass);b.box(.29,.254,s*.193,.14,.055,.008,C.glass);b.box(.29,.254,s*.198,.006,.05,.004,C.metal);mark(b,.25,.19,s*.21,team,'us');panels(b,-.34,.19,s*.20,4,.105);aerial(b,.16,.31,s*.14,.065);b.box(.18,.23,s*.23,.07,.012,.06,C.brown);b.box(.19,.28,s*.245,.035,.05,.008,C.black);for(let i=0;i<6;i++)b.cyl(.19+i*.035,.175,s*.215,.003,.003,C.metal,'z',8);}lights(b,.47,.17,.14);vents(b,.18,.316,-.08,6,.018);
 t.cyl(-.06,.012,0,.12,.025,C.brown,'y',20);t.box(-.14,.03,0,.52,.04,.33,C.olive);t.box(-.36,.07,0,.06,.08,.33,C.dark);
 g.box(.26,.06,0,.54,.15,.31,C.olive);g.box(.26,.14,0,.50,.012,.29,C.light);for(const s of [-1,1]){for(let i=0;i<6;i++){g.box(.04+i*.09,.06,s*.16,.009,.12,.009,C.dark);for(const q of [-1,1])g.cyl(.04+i*.09,.06+q*.048,s*.166,.003,.003,C.metal,'z',8);}mark(g,.25,.08,s*.168,team,'us');}
 for(const y of [.025,.09])for(const z of [-.10,0,.10]){g.cyl(.535,y,z,.032,.010,C.dark,'x',16);g.cyl(.542,y,z,.023,.004,C.black,'x',16);}return {geometries:[b.finish(),t.finish(),g.finish()],pivot:[-.10,.24,0],gun:[-.33,.05,0],muzzle:[.55,.06,0]};
}
function pantsir(team){
 const b=builder(),t=builder(),g=builder();for(const s of [-1,1])for(const x of [-.34,-.12,.12,.34])wheel(b,x,s*.21,.10);
 b.box(0,.155,0,.94,.11,.32,C.brown);b.wedge(.19,.49,-.20,.20,.16,.32,.04,.025,C.olive);b.box(.34,.32,0,.24,.018,.36,C.light);for(const s of [-1,1]){b.box(.474,.265,s*.085,.008,.065,.13,C.glass);b.box(.34,.27,s*.204,.13,.06,.008,C.glass);mark(b,.30,.20,s*.218,team,'ru');panels(b,-.36,.20,s*.21,4,.11);}lights(b,.49,.18,.14);vents(b,.26,.334,-.08,6,.018);
 t.cyl(-.04,.02,0,.15,.04,C.brown,'y',20);t.box(-.06,.09,0,.38,.13,.24,C.olive);t.wedge(-.20,.12,-.12,.12,.14,.23,.05,.02,C.light);hatch(t,-.14,.235,.04,.03);sight(t,.05,.24,-.05);aerial(t,-.17,.23,.09);t.box(-.12,.28,0,.08,.09,.08,C.brown);t.box(-.12,.335,0,.13,.025,.18,C.dark);for(let i=0;i<9;i++)t.box(-.12,.352,-.075+i*.018,.12,.008,.006,C.light);
 for(const s of [-1,1]) {g.box(-.03,.04,s*.15,.24,.08,.07,C.brown);for(const y of [0,.055])for(const z of [s*.15,s*.205,s*.26]){g.cyl(-.015,y+.05,z,.025,.24,C.olive,'x',14);g.cyl(.11,y+.05,z,.018,.008,C.black,'x',12);}for(const z of [s*.12,s*.15]){g.cyl(.22,-.03,z,.010,.42,C.metal,'x',12);g.cyl(.435,-.03,z,.014,.02,C.dark,'x',12);g.cyl(.448,-.03,z,.007,.004,C.black,'x',10);}}
 return {geometries:[b.finish(),t.finish(),g.finish()],pivot:[-.13,.24,0],gun:[.05,.14,0],muzzle:[.45,-.03,.135]};
}

export function chinaModel(id, team=0) {
 const makers={ztz99a:tank,phl191:rocket,zbl08:ifv,pgz09:pgz,bradley,himars,pantsir}; if(!makers[id]) throw new Error(`Unknown vehicle: ${id}`);
 const key=`${id}:${team===1?1:0}`; let model=cache.get(key); if(!model){model=makers[id](team===1?1:0);cache.set(key,model);}
 const groups=model.geometries.map(geometry=>{const group=new THREE.Group(), mesh=new THREE.Mesh(geometry,material); mesh.castShadow=mesh.receiveShadow=true; group.add(mesh); return group;});
 const [body,turret,gun]=groups; turret.position.fromArray(model.pivot); gun.position.fromArray(model.gun);
 return {body,turret,gun,muzzle:new THREE.Vector3(...model.muzzle)};
}
