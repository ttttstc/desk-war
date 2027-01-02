import * as THREE from 'three';
import {SMOKE_RADIUS} from './diversion.js';

// Lazily allocate a small shared pool. Decoys have no physics or selection ID.
export function diversions(G,B) {
  if(!G.diversionPool && !B?.clouds?.length && !B?.feints?.length)return;
  const pool=G.diversionPool??={clouds:[],feints:[]};
  for(const name of ['clouds','feints']){
    const list=(B && !B.over && B[name] || []).filter(p=>p.start==null||B.t>=p.start && p.alive);
    pool[name].forEach((group,i)=>group.visible=i<list.length);
    list.forEach((p,i)=>{
      const smoke=name==='clouds';
      const g=pool[name][i]??=smoke?cloud(pool):column(pool);
      if(!g.parent)G.scene.add(g);
      g.visible=true;
      g.position.set(p.x,B.f.ground(p.x,p.z),p.z);
      if(smoke){
        const t=12+B.t-p.until;
        g.rotation.y=t*.12;
        g.scale.setScalar(Math.min(1,.45+t*2));
        g.children[0].material.opacity=.78*Math.min(1,p.until-B.t);
      }else{
        g.rotation.y=-p.a;
        const mat=g.children[0].material;
        mat.color.set(p.team===G.me?0x99eaca:0xc35336);
        mat.opacity=p.team===G.me?.52:1;
      }
    });
  }
}
function cloud(pool){
  const g=new THREE.Group();
  if(!pool.texture){
    const c=document.createElement('canvas');c.width=c.height=128;
    const ctx=c.getContext('2d'),fade=ctx.createRadialGradient(64,64,0,64,64,64);
    fade.addColorStop(0,'#e5e4dc');fade.addColorStop(.5,'#b0b2afbb');fade.addColorStop(1,'#989c9c00');
    ctx.fillStyle=fade;ctx.fillRect(0,0,128,128);
    pool.texture=new THREE.CanvasTexture(c);
  }
  const mat=new THREE.SpriteMaterial({map:pool.texture,transparent:true,depthWrite:false});
  for(let i=0;i<17;i++){
    const p=new THREE.Sprite(mat),a=i*2.4,r=SMOKE_RADIUS*Math.sqrt(i/17)*.76;
    p.position.set(Math.cos(a)*r,.34+.17*Math.sin(i*4),Math.sin(a)*r);
    p.scale.set(1.85,1.35,1);g.add(p);
  }
  return g;
}
function column(pool){
  const g=new THREE.Group(),mat=new THREE.MeshStandardMaterial({transparent:true,roughness:.75});
  const box=(x,y,z,w,h,d)=>{
    const m=new THREE.Mesh(pool.box??=new THREE.BoxGeometry(),mat);
    m.position.set(x,y,z);m.scale.set(w,h,d);g.add(m);
  };
  {
    for(const side of [-.19,.19])box(0,.09,side,.76,.16,.12);
    box(0,.2,0,.71,.14,.39);
    box(0,.33,0,.36,.15,.32);
    box(.37,.35,0,.5,.045,.045);
  }
  return g;
}
