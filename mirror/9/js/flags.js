// The flags over the places of a free battle. The height of the cloth is the
// progress of the capture, so a glance tells who is taking what: the old flag
// comes down, the new one goes up, and it stays when the troops move on.
import * as T from 'three';
import {POSTS} from './operations.js';

const TINT=[['#0f6fc0','#083e78'],['#cc2f1c','#741208']], RING=['#5cc4ff','#ff7a5c'], IDLE='#f3ead0';
const HIGH=2.5, WIDE=1.25, TALL=.78;
const tone=c=>new T.Color(c).convertLinearToSRGB();
const TONES={0:tone(RING[0]),1:tone(RING[1]),idle:tone(IDLE),both:tone('#ffd84d')};

/** Same letter as the overview and capture bar. */
function cloth(kind,side){
  const c=document.createElement('canvas');c.width=256;c.height=160;
  const g=c.getContext('2d'),[a,b]=TINT[side],fill=g.createLinearGradient(0,0,0,160);
  fill.addColorStop(0,a);fill.addColorStop(1,b);g.fillStyle=fill;g.fillRect(0,0,256,160);
  g.fillStyle='#ffffff1c';for(let x=-160;x<256;x+=34){g.beginPath();g.moveTo(x,160);g.lineTo(x+160,0);g.lineTo(x+174,0);g.lineTo(x+14,160);g.fill();}
  g.strokeStyle='#ffffffd8';g.lineWidth=7;g.strokeRect(9,9,238,142);
  g.translate(128,80);g.fillStyle=g.strokeStyle='#fff';g.lineCap='round';g.lineJoin='round';
  g.font='bold 136px sans-serif';g.textAlign='center';g.textBaseline='middle';
  g.fillText(POSTS[kind],0,7);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
}
// The ground of a post: a rim whose bright part is the capture, a tint of the
// owner that fades towards the middle, and a rim that runs while it is fought for.
const PAD={
  vertexShader:'varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 p;uniform vec3 base,by;uniform float fill,busy,time,strong;
    void main(){
      float r=length(p),w=fwidth(r)*1.2,a=atan(p.x,-p.y)/6.2831853+.5;
      float rim=smoothstep(.93-w,.94,r)*(1.-smoothstep(1.,1.+w,r));
      float inner=smoothstep(.905-w,.905,r)*(1.-smoothstep(.915,.915+w,r));
      float done=step(a,fill),dash=smoothstep(.2,.3,abs(fract(a*24.-time*.9)-.5)*2.);
      float glow=pow(clamp(r,0.,1.),5.)*(1.-smoothstep(.93,.96,r));
      vec3 c=mix(base,by,done*step(.001,fill));
      float k=rim*(.34+.56*max(done*step(.001,fill),strong))*mix(1.,.35+.65*dash,busy)+inner*.3+glow*(.1+.2*strong)*(1.+busy*.5*sin(time*7.));
      if(k<.004)discard;
      gl_FragColor=vec4(c,k);
    }`
};
export class Flags {
  constructor(scene){
    this.scene=scene;this.list=[];this.time=0;this.maps=new Map();
    this.pole=new T.CylinderGeometry(.022,.03,HIGH,8).translate(0,HIGH/2,0);
    this.knob=new T.SphereGeometry(.05,10,8).translate(0,HIGH+.03,0);
    this.foot=new T.CylinderGeometry(.17,.23,.1,18).translate(0,.05,0);
    this.buoy=new T.CylinderGeometry(.3,.38,.26,20).translate(0,.02,0);
    this.sheet=new T.PlaneGeometry(WIDE,TALL,18,5).translate(WIDE/2+.02,0,0);
    this.disc=new T.PlaneGeometry(2.1,2.1).rotateX(-Math.PI/2);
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
      const ring=new T.Mesh(this.disc,new T.ShaderMaterial({...PAD,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-6,
        uniforms:{base:{value:tone(IDLE)},by:{value:tone(IDLE)},fill:{value:0},busy:{value:0},time:{value:0},strong:{value:0}}}));
      ring.position.set(z.x,(sea?0:Math.max(0,B.f.ground(z.x,z.z)))+.04,z.z);ring.scale.setScalar(z.r);ring.renderOrder=2;
      this.scene.add(root,ring);
      this.list.push({z,i,root,flag,skin,ring,time,y,k,shown:0,pop:0});
    });
  }
  /** the top of a pole, where the overview hangs its letter */
  top(z){const f=this.list.find(f=>f.z===z);return f && {x:f.root.position.x,y:f.y+(HIGH+.55)*f.k,z:f.root.position.z,air:true};}
  /** a flag has reached the top */
  raised(z){const f=this.list.find(f=>f.z===z);if(f)f.pop=1;}
  step(dt,B,me,eye){
    if(!B?.ops || B.ops.mission || !B.ops.zones.length){if(this.list.length)this.clear();return;}
    if(this.ops!==B.ops)this.build(B);
    this.time+=dt;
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
      const m=f.ring.material.uniforms,held=z.owner>=0;
      m.base.value.copy(z.contested?TONES.both:held?TONES[z.owner^me]:TONES.idle);
      m.by.value.copy(z.contested?TONES.both:TONES[look]);
      m.fill.value=h;m.time.value=this.time;
      m.busy.value=z.contested || h>.01 && h<.99 ? 1 : 0;
      m.strong.value+=((held || z.contested?1:0)-m.strong.value)*Math.min(1,dt*4);
      f.ring.scale.setScalar(z.r*(1+.12*Math.sin(f.pop*Math.PI)));
    }
  }
}
