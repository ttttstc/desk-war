import * as THREE from 'three';
import { WIDTH, DEPTH, SCALE, layout, dice } from './campaigns.js';
import { paint, colors } from './cartography.js';
import { tableTop } from './campaign-table.js';
import { elevation, campaignSurface, lineDistance } from './terrain.js';

// A single vertex-coloured batch for the miniature structures. Lighting is
// baked once when a board is opened, even in the software-rendered fallback.
function miniatures(plan) {
  const rand=dice(3815+plan.index*757), c=colors(plan.palette), pos=[], rgb=[], indices=[];
  const fine=1/plan.zoom, snow=plan.palette==='snow',east=plan.region==='中国';
  const ground=(x,z)=>elevation(plan,x,z);
  const primitive={ cube:new THREE.BoxGeometry(), rock:new THREE.DodecahedronGeometry(.5),
    pine:new THREE.ConeGeometry(.5,1,7),stack:new THREE.CylinderGeometry(.42,.5,1,10),
    cap:new THREE.SphereGeometry(.5,10,6,0,2*Math.PI,0,Math.PI/2) };
  const v=new THREE.Vector3(),N=new THREE.Vector3(),sun=new THREE.Vector3(-.64,.91,-.4).normalize();
  const tint=new THREE.Color(),rot=new THREE.Euler(),q=new THREE.Quaternion();
  function piece(type,x,y,z,w,h,d,color,angle=0,tilt=0){
    const mesh=primitive[type], vi=mesh.index, a=mesh.attributes;
    tint.set(color);q.setFromEuler(rot.set(tilt,angle,0,'YXZ'));
    const start=pos.length/3;
    for(let i=0;i<(vi?.count||a.position.count);i++)indices.push(start+(vi?vi.getX(i):i));
    for(let j=0;j<a.position.count;j++){
      v.fromBufferAttribute(a.position,j);v.set(v.x*w,v.y*h,v.z*d).applyQuaternion(q);
      pos.push(x+v.x,y+v.y,z+v.z);
      N.fromBufferAttribute(a.normal,j).applyQuaternion(q);
      const light=.49+.68*Math.max(0,N.dot(sun))+.095*N.y;
      rgb.push(tint.r*light*1.02,tint.g*light,tint.b*(.43+.6*light));
    }
  }
  const box=(...args)=>piece('cube',...args);
  function tree(x,z,r,h){
    const y=ground(x,z);
    piece('stack',x,y+h*.28,z,.12,h*.66,.12,'#58452d');
    if(snow || plan.id==='ardennes'){
      for(let j=0;j<3;j++){
        const w=r*(1-j*.17);
        piece('pine',x,y+h*(.41+j*.21),z,w,h*.62,w,c.tree,j);
        piece('pine',x,y+h*(.48+j*.21),z,w*.87,h*.51,w*.87,j===2?'#e0e6e4':'#c4d0cb',j);
      }
    }else{
      piece('rock',x,y+h*.57,z,r,h*.72,r*.93,rand()<.3?'#42583b':c.tree,rand()*6);
      piece('rock',x+r*.09,y+h*.8,z,r*.86,h*.65,r*.79,rand()<.34?'#758842':c.leaf,rand()*6);
    }
  }
  function gable(x,y,z,w,d,color,overhang){
    const rise=Math.min(d*.26,.32);
    overhang*=fine;
    for(const s of [-1,1]){
      box(x,y+rise*.5,z+s*d*.26,w+overhang,.085,Math.hypot(d*.53,rise)+.06,color,0,s*Math.atan2(rise,d*.53));
    }
    box(x,y+rise+.02,z,w+overhang+.035,.064,.11,east?'#44443f':color);
    if(east)for(const j of [-1,1])for(const s of [-1,1])
      box(x+j*(w+overhang)*.49,y+.052,z+s*d*.51,.105,.09,.18,'#393c3a',0,-s*.32);
  }
  const dark='#392f28', pewter='#5f6661';
  function town(x,z,w,d,h){
    const rows=Math.max(1,Math.round(d/(.82*fine))),cols=Math.max(1,Math.round(w/(.83*fine)));
    const roofRows=east?['#565551','#585455','#656566']:snow?[c.tile,'#d1dada']:
      plan.palette==='city'?['#695a53','#767574','#884e40']:[c.tile,'#884636','#6b5c50','#965a43'];
    const limewash=east?['#dcc7a4','#b7ac97','#b9ac9b']:[c.stone,'#d0bb97','#b58669','#beab91'];
    for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
      const u=x-w*.5+(col+.5)*w/cols, v=z-d*.5+(row+.5)*d/rows;
      const W=w/cols-.045,D=d/rows-.06, y=ground(u,v);
      const eave=Math.max(.22*fine,h-(east?.13:.17)*fine-rand()*.105);
      const tile=roofRows[rand()*roofRows.length|0];
      box(u,y+eave*.5-.11,v,W,eave+.22,D,limewash[rand()*limewash.length|0]);
      box(u,y+eave-.024,v,W+.032,.04,D+.03,'#614b3b');
      box(u,y+.042,v,W+.015,.084,D+.02,'#786555');
      const n=Math.max(2,Math.floor(W/.217)), floors=eave>.465?2:1;
      for(const sign of [-1,1]){
        for(let i=0;i<n;i++)for(let j=0;j<floors;j++){
          const door=i===0&&!j, a=u+W*((i+.5)/n-.5), b=v+sign*(D/2+.006);
          const win=door?.195:Math.min(.135,eave*.49);
          const y0=y+(door?win/2:eave*((j+.55)/floors));
          box(a,y0,b,door?.105:.078,win,.018,door?'#503426':'#35363a');
          if(!door)box(a,y0-win/2,b+sign*.006,.104,.021,.029,'#c8bca4');
        }
        if(col===0 || col===cols-1)for(let j=0;j<floors;j++){
          for(const a of [-1,1])box(u+sign*(W*.5+.004),y+eave*(j+.55)/floors,v+a*.205*D,.018,Math.min(.13,eave*.45),.084,dark);
        }
      }
      gable(u,y+eave,v,W,D,tile,east?.095:.049);
      if(!east && W>.47*fine && W>.4 && rand()>.13){
        const a=u-W*.28,b=v-D*.21;
        box(a,y+eave+.118,b,.087,.28,.085,'#764836');
        box(a,y+eave+.264,b,.11,.043,.11,'#55483c');
      }
    }
  }
  for(const {kind,x,z,w,d,h} of plan.blocks){
    const y=ground(x,z), y1=y+h, front=z+d/2;
    if(kind==='wood'||kind==='hedge'){
      const hedged=kind==='hedge';
      const nx=Math.max(1,Math.round(w/(hedged?.35:.53*fine))),nz=Math.max(1,Math.round(d/(hedged?.35:.54*fine)));
      for(let a=0;a<nx;a++)for(let b=0;b<nz;b++){
        const u=x+w*((a+.3+rand()*.4)/nx-.5),v=z+d*((b+.3+rand()*.4)/nz-.5);
        if(hedged)piece('rock',u,ground(u,v)+.29,v,.58,.62+rand()*.33,.55,rand()<.5?c.leaf:c.tree,rand());
        else tree(u,v,(.56+rand()*.33)*fine**.85,(.78+rand()*.59)*fine**.7);
      }
      continue;
    }
    if(kind==='rock'){
      for(let i=0;i<w*d*4+3;i++){
        const u=x+(rand()-.5)*w*.8,v=z+(rand()-.5)*d*.8;
        piece('rock',u,ground(u,v)+h*.22,v,.32+rand()*.55,h*(.83+rand()*.53),.42+rand()*.59,rand()<.5?c.stone:'#857961',rand()*6,.3);
      }
      continue;
    }
    if(kind==='house'){
      town(x,z,w,d,h);
      continue;
    }
    // Foundations extend into the ground on the downhill side.
    box(x,y-.18,z,w,.6,d,'#635744');
    if(kind==='ruin'){
      const brick=rand()<.5?'#8a6250':'#ad937b';
      box(x,y+.18,z,w,.19,d,'#504b41');
      for(const sign of [-1,1]){
        box(x,y+h*.43,z+sign*(d*.5-.07),w,.86*h,.14,brick);
        const a=.28+rand()*.55;
        box(x+sign*(w*.5-.065),y+h*.5,z-sign*(1-a)*d/2,.13,h,d*a,brick);
        for(let j=0;j<w-.2;j+=.43)box(x-w*.5+.18+j,y+.53,z+sign*d*.5,.16,.23,.029,dark);
        box(x+sign*w*.28,y1-.09,z+sign*(d*.5-.075),w*.36,.29,.15,brick);
      }
      for(let k=0;k<w*d*7;k++){
        const u=x+(rand()-.5)*w*1.13,v=z+(rand()-.5)*d*1.14;
        box(u,y+.28+rand()*.14,v,.1+rand()*.31,.12,.21,rand()<.4?brick:'#75675a',rand()*3,rand());
      }
      continue;
    }
    if(kind==='wall'){
      box(x,y+h*.5,z,w,h,d,c.stone);box(x,y1,z,w+.06,.072,d+.06,'#9c8e79');
      const l=Math.max(w,d);
      for(let a=.19;a<l;a+=.41)box(x+(w>d?a-l/2:0),y1+.086,z+(d>w?a-l/2:0),w>d?.21:w,.14,d>w?.21:d,c.stone);
      continue;
    }
    if(kind==='bunker'){
      box(x,y+.22,z,w*.93,.46,d*.92,'#817967');
      box(x,y1-.2,z,w*.86,.11,d*.83,'#252521');box(x,y1-.06,z,w,.18,d,'#928570');
      piece('stack',x,y1+.055,z,.34,.09,.34,pewter);
      continue;
    }
    const factory=kind==='factory',hall=kind==='hall',gate=kind==='gate',abbey=kind==='abbey';
    const eave=h-(hall?.12:.22);
    box(x,y+eave*.5,z,w,eave,d,factory?'#945e49':gate?'#9f4834':c.stone);
    for(const s of [-1,1]){
      for(let j=.2;j<w-.06;j+=.38){
        const u=x-w/2+j;
        box(u,y+eave*.59,z+s*(d/2+.01),.15,gate?.45:eave*.38,.028,dark);
        if(factory)box(u,y+eave*.59,z+s*(d/2+.03),.025,eave*.38,.02,'#c5a783');
      }
      for(let j=.23;j<d-.1;j+=.4)box(x+s*(w*.5+.01),y+eave*.53,z-d*.5+j,.022,eave*.37,.14,dark);
    }
    if(hall||abbey){
      box(x,y+eave,z,w+.14,.14,d+.14,'#e5d4b3');
      for(let j=0;j<7;j++)piece('stack',x+w*(j-3)*.115,y+eave*.49,front+.062,.11,eave,.11,'#e3dabe');
      for(const a of [-1,1])for(const b of [-1,1]){
        const u=x+w*.41*a,v=z+d*.4*b;
        box(u,y+eave*.6,v,.49,eave*1.26,.54,c.stone);
        box(u,y+eave*1.23,v,.55,.12,.59,c.tile);
      }
      if(hall){
        box(x,y+eave+.12,z,w*.75,.18,d*.75,'#747568');
        piece('cap',x,y+eave+.2,z,1.24,1.03,1.17,'#667d78');
        piece('stack',x,y+eave+.76,z,.19,.24,.19,'#425854');
      }else{
        box(x,y+eave+.07,z,.86,.12,.58,'#594535');
        box(x+.68,y+1.06,z-.32,.37,.93,.4,'#e7d4aa');
        gable(x+.68,y+1.54,z-.32,.43,.45,c.tile,.04);
      }
    }else if(factory){
      const n=Math.ceil(d/.85);
      for(let j=0;j<n;j++)gable(x,y+eave,z-d/2+(j+.5)*d/n,w,d/n,pewter,.025);
      const u=x-w*.35,v=z-d*.31;
      piece('stack',u,y+.91,v,.38,1.85,.38,'#8b5139');
      piece('stack',u,y+1.79,v,.36,.13,.36,'#b89a83');piece('stack',u,y+1.86,v,.28,.06,.28,dark);
    }else{
      gable(x,y+eave,z,w,d,c.tile,east?.18:.09);
      if(gate)gable(x,y+eave*.65,z,w+.1,d+.17,c.tile,.18);
      else if(!east)box(x+w*.24,y1-.02,z-d*.24,.13,.39,.15,'#796155');
    }
  }
  // Undergrowth: low tufts with gaps, never as tall as a wood, so that it reads as passable.
  for(const {x,z,w,d} of plan.brush){
    const dry=['sand','wheat','ash','city'].includes(plan.palette);
    const tones=snow?['#8d9486','#b9c1b8','#6f7a66']:dry?['#8f8a4a','#a89a56','#6d6c39']:[c.leaf,'#8fa159',c.tree];
    const n=w*d*8*plan.zoom**1.1;
    for(let i=0;i<n;i++){
      const a=rand()*6.283,r=Math.sqrt(rand())*.48,u=x+Math.cos(a)*r*w,v=z+Math.sin(a)*r*d,s=(.1+rand()*.1)*fine**.6;
      piece('pine',u,ground(u,v)+s*.62,v,s*1.15,s*1.5,s*.95,tones[rand()*3|0],rand()*6,(rand()-.5)*.5);
    }
  }
  for(const {x,z,w,d} of plan.fords){
    for(let i=0;i<w*d*5;i++){
      const u=x+(rand()-.5)*w*.94,v=z+(rand()-.5)*d*.9,s=.06+rand()*.09;
      piece('rock',u,ground(u,v)+.01,v,s*1.5,s*.7,s*1.2,rand()<.5?c.stone:'#8a897c',rand()*6);
    }
  }
  for(const {x,z,w,d} of plan.bridges){
    const l=Math.max(w,d),b=Math.min(w,d);
    if(plan.id==='arnhem'){
      // Steel through-arch bridge and a separate, lower railway truss.
      const rail=z<5,steel=rail?'#555649':'#4c615b', n=12, step=l/n;
      const profile=j=>rail?.38:.16+.76*Math.sin(j*Math.PI/n);
      const beam=(a,z0,y0,b,y1,thick)=>{
        const angle=Math.atan2(y1-y0,b-a);
        box((a+b)*.5,(y0+y1)*.5,z0,thick,thick,Math.hypot(b-a,y1-y0)+.02,steel,Math.PI/2,-angle);
      };
      for(const s of [-1,1]){
        const edge=z+s*(b*.5-.045);
        box(x,.078,edge,l,.055,.064,steel);
        for(let i=0;i<=n;i++){
          const u=x-l/2+i*step,h=profile(i);
          box(u,h/2,edge,.04,h,.045,steel);
          if(i<n){
            beam(u,edge,h,u+step,profile(i+1),.075);
            if(rail)beam(u,edge,i%2?.085:h,u+step,i%2?h:.085,.04);
          }
        }
        for(const t of [-1,1]){
          const u=x+t*(l*.5-.18);
          box(u,.19,edge,.27,.38,.22,'#91816c');
          box(u,.39,edge,.32,.055,.265,'#cdb696');
        }
      }
      continue;
    }
    for(const s of [-1,1]){
      const a=s*(b/2-.035),steel='#806949', y=ground(x,z);
      for(let j=0;j<=8;j++){
        const p=l*(j/8-.5),h=.14;
        box(x+(w>d?p:a),y+h*.5,z+(w>d?a:p),.065,h,.065,steel);
        if(j<8){
          const next=.14;
          const angle=Math.atan((next-h)*8/l);
          box(x+(w>d?p+l/16:a),y+(next+h)/2,z+(w>d?a:p+l/16),.063,.058,l/8+.04,steel,w>d?Math.PI/2:0,-angle);
        }
      }
    }
  }
  // Layered wooden plinth, brass edges and measuring ticks.
  for(const [pad,y,h,color] of [[.35,-.36,.17,'#322521'],[.3,-.253,.06,'#ac8044'],[.28,-.14,.19,'#513925'],[.24,-.045,.07,'#322b22']])
    box(13,y,7,26+pad*2,h,14+pad*2,color);
  for(const a of [-1,1]){
    for(let i=0;i<=52;i++)box(i*.5,-.008,7+a*7.108,.024,.018,i%4?.056:.14,'#d8ae67');
    for(let i=0;i<=28;i++)box(13+a*13.108,-.008,i*.5,i%4?.056:.14,.018,.024,'#d8ae67');
  }
  // Fill the cut edges where a hill reaches the border.
  for(let i=0;i<=260;i++)for(const z of [0,14]){
    const x=i*.1,y=ground(x,z);if(y>.01)box(x,y*.5-.01,z,.102,y+.01,.03,'#745639');
  }
  for(let j=0;j<=140;j++)for(const x of [0,26]){
    const z=j*.1,y=ground(x,z);if(y>.01)box(x,y*.5-.01,z,.03,y+.01,.102,'#745639');
  }
  Object.values(primitive).forEach(p=>p.dispose());
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geometry.setIndex(indices);
  geometry.setAttribute('color',new THREE.BufferAttribute(Uint8Array.from(rgb,n=>Math.min(255,n*255+.5)),3,true));
  geometry.translate(-WIDTH/2,0,-DEPTH/2);
  return new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true}));
}

export function campaignScene(id){
  const plan=layout(id),surface=campaignSurface(plan);
  const scene=new THREE.Scene();
  const ground=new THREE.PlaneGeometry(WIDTH,DEPTH,surface.nx,surface.nz);
  ground.rotateX(-Math.PI/2);
  const attr=ground.attributes.position;
  for(let i=0;i<attr.count;i++){
    const x=attr.getX(i)+WIDTH/2,z=attr.getZ(i)+DEPTH/2;
    let y=elevation(plan,x,z);
    for(const path of plan.cuts){
      const d=lineDistance(x,z,path);
      const half=.22/plan.zoom;
      if(d<half)y-=Math.min(.22*plan.tank/SCALE,(half-d)*2.2);
    }
    attr.setY(i,y);
  }
  const map=new THREE.CanvasTexture(paint(plan,72,false));
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  const base=new THREE.Mesh(ground,new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide}));
  const props=miniatures(plan), desk=tableTop(plan);
  const walnut=new THREE.CanvasTexture(desk.canvas);
  walnut.colorSpace=THREE.SRGBColorSpace;walnut.anisotropy=2;
  const top=new THREE.Mesh(new THREE.PlaneGeometry(desk.w,desk.h).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({map:walnut}));
  top.position.y=-.46*SCALE;
  for(const m of [base,props,top]){m.scale.setScalar(SCALE);scene.add(m);}
  scene.background=new THREE.Color(0x181512);
  return {surface,scene,dispose(){
    for(const m of [base,props,top]){m.geometry.dispose();m.material.dispose();}
    map.dispose();walnut.dispose();
  }};
}
