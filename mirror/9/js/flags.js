// The flags over the places of a free battle. The height of the cloth is the
// progress of the capture, so a glance tells who is taking what: the old flag
// comes down, the new one goes up, and it stays when the troops move on.
import * as T from 'three';

const TINT=[['#0f6fc0','#083e78'],['#cc2f1c','#741208']], RING=['#5cc4ff','#ff7a5c'], IDLE='#f3ead0';
const HIGH=2.5, WIDE=1.25, TALL=.78;

/** the sign of a place on its cloth: spanner, radar, shells */
function cloth(kind,side){
  const c=document.createElement('canvas');c.width=256;c.height=160;
  const g=c.getContext('2d'),[a,b]=TINT[side],fill=g.createLinearGradient(0,0,0,160);
  fill.addColorStop(0,a);fill.addColorStop(1,b);g.fillStyle=fill;g.fillRect(0,0,256,160);
  g.fillStyle='#ffffff1c';for(let x=-160;x<256;x+=34){g.beginPath();g.moveTo(x,160);g.lineTo(x+160,0);g.lineTo(x+174,0);g.lineTo(x+14,160);g.fill();}
  g.strokeStyle='#ffffffd8';g.lineWidth=7;g.strokeRect(9,9,238,142);
  g.translate(128,80);g.fillStyle=g.strokeStyle='#fff';g.lineCap='round';g.lineJoin='round';
  if(kind===0){
    g.rotate(-.72);g.lineWidth=19;g.beginPath();g.moveTo(-30,0);g.lineTo(34,0);g.stroke();
    g.lineWidth=13;for(const [x,a0] of [[-46,2.4],[48,-.74]]){g.beginPath();g.arc(x,0,17,a0+.75,a0+5.5);g.stroke();}
  }else if(kind===1){
    g.lineWidth=9;for(const r of [22,40,58]){g.beginPath();g.arc(0,34,r,-Math.PI*.8,-Math.PI*.2);g.stroke();}
    g.beginPath();g.arc(0,34,9,0,7);g.fill();
  }else for(const x of [-34,0,34]){
    g.beginPath();g.moveTo(x-11,6);g.quadraticCurveTo(x-10,-32,x,-46);g.quadraticCurveTo(x+10,-32,x+11,6);g.fill();
    g.fillRect(x-11,13,22,32);
  }
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
}
export class Flags {
  constructor(scene){
    this.scene=scene;this.list=[];this.time=0;this.maps=new Map();
    this.pole=new T.CylinderGeometry(.022,.03,HIGH,8).translate(0,HIGH/2,0);
    this.knob=new T.SphereGeometry(.05,10,8).translate(0,HIGH+.03,0);
    this.foot=new T.CylinderGeometry(.17,.23,.1,18).translate(0,.05,0);
    this.buoy=new T.CylinderGeometry(.3,.38,.26,20).translate(0,.02,0);
    this.sheet=new T.PlaneGeometry(WIDE,TALL,18,5).translate(WIDE/2+.02,0,0);
    this.disc=new T.RingGeometry(.955,1,96,1).rotateX(-Math.PI/2);
    this.metal=new T.MeshStandardMaterial({color:'#c9ccc8',roughness:.34,metalness:.85});
    this.base=new T.MeshStandardMaterial({color:'#30363a',roughness:.6,metalness:.35});
    this.float=new T.MeshStandardMaterial({color:'#e8792b',roughness:.55});
  }
  map(kind,side){
    const k=kind*2+side;
    if(!this.maps.has(k))this.maps.set(k,cloth(kind,side));
    return this.maps.get(k);
  }
  clear(){
    for(const f of this.list){this.scene.remove(f.root,f.ring);f.skin.dispose();f.ring.material.dispose();}
    this.list=[];this.ops=null;
  }
  /** beside the middle, so that nobody parks in the pole, and on the same level */
  spot(B,z){
    const f=B.f,y=f.ground(z.x,z.z);
    for(const r of [.55,.35,.75])for(let i=0;i<8;i++){
      const a=.6+i*Math.PI/4,x=z.x+Math.cos(a)*z.r*r,q=z.z+Math.sin(a)*z.r*r;
      if(f.berth(x,q,.5) && Math.abs(f.ground(x,q)-y)<.1)return [x,q];
    }
    return [z.x,z.z];
  }
  build(B){
    this.clear();this.ops=B.ops;
    const sea=B.f.surface.domain==='sea';
    this.sea=sea;
    B.ops.zones.forEach((z,i)=>{
      // A desk flag, not a real one: it has to be read from across the room.
      const k=z.r/1.25,[x,q]=this.spot(B,z),y=sea?0:Math.max(0,B.f.ground(x,q));
      const root=new T.Group(),time={value:0};
      const skin=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.72,map:this.map(i,0),emissive:'#ffffff',emissiveMap:this.map(i,0),emissiveIntensity:.07});
      // The cloth is fixed at the pole and waves more towards its free end.
      skin.onBeforeCompile=s=>{
        s.uniforms.wind=time;
        s.vertexShader='uniform float wind;\n'+s.vertexShader
          .replace('#include <beginnormal_vertex>',`float reach=position.x/${WIDE.toFixed(2)};
            float slope=(cos(position.x*5.4-wind*5.6+position.y*1.3)*5.4*.1+cos(position.x*9.1-wind*8.3)*9.1*.025)*reach;
            vec3 objectNormal=normalize(vec3(-slope,0.,1.));`)
          .replace('#include <begin_vertex>',`vec3 transformed=position;
            transformed.z+=(sin(position.x*5.4-wind*5.6+position.y*1.3)*.1+sin(position.x*9.1-wind*8.3)*.025)*reach;
            transformed.y-=.07*reach*reach;`);
      };
      const flag=new T.Mesh(this.sheet,skin);flag.castShadow=true;flag.visible=false;
      for(const [g,m] of [[this.pole,this.metal],[this.knob,this.metal],sea?[this.buoy,this.float]:[this.foot,this.base]]){
        const e=new T.Mesh(g,m);e.castShadow=true;root.add(e);
      }
      root.add(flag);root.scale.setScalar(k);root.position.set(x,y,q);root.rotation.y=.35;
      const ring=new T.Mesh(this.disc,new T.MeshBasicMaterial({color:IDLE,transparent:true,opacity:.5,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-6}));
      ring.position.set(z.x,(sea?0:Math.max(0,B.f.ground(z.x,z.z)))+.04,z.z);ring.scale.setScalar(z.r);ring.renderOrder=2;
      this.scene.add(root,ring);
      this.list.push({z,i,root,flag,skin,ring,time,y,k,shown:0,pop:0});
    });
  }
  /** a flag has reached the top */
  raised(z){const f=this.list.find(f=>f.z===z);if(f)f.pop=1;}
  step(dt,B,me,eye){
    if(!B?.ops || B.ops.mission || !B.ops.zones.length){if(this.list.length)this.clear();return;}
    if(this.ops!==B.ops)this.build(B);
    this.time+=dt;
    const win=B.ops.win;
    for(const f of this.list){
      const z=f.z;
      // The rules move four times a second, the picture glides.
      f.shown+=(z.progress-f.shown)*Math.min(1,dt*6);
      const h=Math.abs(f.shown),side=f.shown>0?0:1,look=side^me;
      f.flag.visible=h>.03;
      if(f.look!==look){f.look=look;f.skin.map=f.skin.emissiveMap=this.map(f.i,look);}
      f.pop=Math.max(0,f.pop-dt*1.6);
      f.flag.position.y=.5+(HIGH-.5-TALL/2)*h;
      f.flag.scale.setScalar(1+.28*Math.sin(f.pop*Math.PI));
      f.time.value=this.time+f.i*1.7;
      if(this.sea){f.root.position.y=f.y+.05*f.k*Math.sin(this.time*1.3+f.i*2);f.root.rotation.z=.045*Math.sin(this.time*1.1+f.i);}
      // The wind is kind: the cloth always turns its face to the viewer.
      const to=Math.atan2(eye.x-f.root.position.x,eye.z-f.root.position.z)+.3,d=to-f.root.rotation.y;
      f.root.rotation.y+=Math.atan2(Math.sin(d),Math.cos(d))*Math.min(1,dt*2.5);
      const m=f.ring.material,busy=z.contested || win?.team>=0;
      m.color.set(z.contested?'#ffd84d':z.owner<0?IDLE:RING[z.owner^me]);
      m.opacity=busy?.55+.35*Math.sin(this.time*7):z.owner<0?.45:.75;
      f.ring.scale.setScalar(z.r*(1+.12*Math.sin(f.pop*Math.PI)));
    }
  }
}
