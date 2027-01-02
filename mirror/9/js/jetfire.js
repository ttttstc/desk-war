// What an aircraft does to the air: the flame behind each nozzle, and the
// specks that rush past the camera of a pilot. Drawing only.
import * as T from 'three';

const MOST=72;
export class Flames {
  constructor(scene) {
    const rings=14,sides=16,P=[],I=[];
    for(let i=0;i<=rings;i++)for(let j=0;j<=sides;j++)P.push(i/rings,Math.cos(j/sides*Math.PI*2),Math.sin(j/sides*Math.PI*2));
    for(let i=0;i<rings;i++)for(let j=0;j<sides;j++){const a=i*(sides+1)+j,b=a+1,c=a+sides+1;I.push(a,c,b,b,c,c+1);}
    const g=this.g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setIndex(I);
    this.m=[0,1,2].map(k=>{const a=new T.InstancedBufferAttribute(new Float32Array(MOST*4),4);a.setUsage(T.DynamicDrawUsage);g.setAttribute('i'+k,a);return a;});
    this.u={uT:{value:0}};
    this.mesh=new T.Mesh(g,new T.ShaderMaterial({uniforms:this.u,transparent:true,depthWrite:false,side:T.BackSide,blending:T.AdditiveBlending,
      // i0: the nozzle and the thrust; i1: the way back and the length; i2: radius, which layer, a phase
      vertexShader:`attribute vec4 i0,i1,i2; uniform float uT; varying vec3 N,E; varying vec4 q;
        void main(){
          float x=position.x, w=i0.w, core=i2.y;
          vec3 f=i1.xyz, s=normalize(cross(f,vec3(.02,1.,.03))), t=cross(s,f);
          float beat=1.+.05*sin(uT*47.+i2.z*9.)+.03*sin(uT*83.+i2.z*5.);
          // It swells behind the nozzle, then draws to a point.
          float r=i2.x*mix(1.+.34*sin(min(1.,x*2.6)*3.1416)*w,.62,core)*pow(max(0.,1.-x*x),mix(.6,.9,core));
          vec3 p=i0.xyz+f*(x*i1.w*beat*mix(1.,.72,core))+(s*position.y+t*position.z)*r;
          vec4 e=modelViewMatrix*vec4(p,1.);
          N=normalMatrix*(s*position.y+t*position.z);E=-e.xyz;q=vec4(x,w,core,i2.z);
          gl_Position=projectionMatrix*e;
        }`,
      fragmentShader:`varying vec3 N,E; varying vec4 q; uniform float uT;
        void main(){
          float x=q.x,w=q.y,f=abs(dot(normalize(N),normalize(E)));
          float soft=pow(f,mix(1.7,1.1,q.z));
          // Shock diamonds: bright knots that fade down the flame.
          float d=pow(.5+.5*cos(x*(19.+3.*w)-.6),5.)*exp(-x*2.3)*smoothstep(.35,.9,w);
          vec3 outer=mix(vec3(.55,.62,1.),vec3(1.,.42,.12),smoothstep(.02,.5,x));
          vec3 inner=mix(vec3(.72,.84,1.),vec3(1.,.62,.28),smoothstep(0.,.7,x));
          vec3 c=mix(outer*.55,inner*(1.05+2.1*d),q.z);
          float a=soft*pow(1.-x,1.7)*mix(.3,.5,w)*smoothstep(0.,.04,x);
          gl_FragColor=vec4(c*a,1.);
        }`}));
    this.mesh.frustumCulled=false;this.mesh.renderOrder=12;scene.add(this.mesh);this.n=0;
  }
  begin(dt) {this.n=0;this.u.uT.value=(this.u.uT.value+dt)%1000;}
  /** at: the nozzle; back: a unit vector; r: its radius; thrust 0 to 1 */
  put(at,back,r,long,thrust,phase) {
    for(const core of [0,1]) {
      if(this.n>=MOST)return;
      const [a,b,c]=this.m,i=this.n++;
      a.setXYZW(i,at.x,at.y,at.z,thrust);b.setXYZW(i,back.x,back.y,back.z,long);c.setXYZW(i,r,core,phase,0);
    }
  }
  end() {
    this.g.instanceCount=this.n;this.mesh.visible=this.n>0;
    if(this.n)for(const a of this.m){a.clearUpdateRanges();a.addUpdateRange(0,this.n*4);a.needsUpdate=true;}
  }
}

/** Specks in the air. They stand still in the room; the flight draws them out into lines. */
const BOX=[9,5,9];
export class Rush {
  constructor(scene,n=150) {
    const P=[],K=[];let s=77;const r=()=>(s=(s*16807)%2147483647)/2147483647;
    for(let i=0;i<n;i++){const p=[r(),r(),r()],k=r();P.push(...p,...p);K.push(0,k,1,k);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('k',new T.Float32BufferAttribute(K,2));
    this.u={uC:{value:new T.Vector3()},uV:{value:new T.Vector3()},uA:{value:0},uB:{value:new T.Vector3(...BOX)}};
    this.mesh=new T.LineSegments(g,new T.ShaderMaterial({uniforms:this.u,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`attribute vec2 k; uniform vec3 uC,uV,uB; uniform float uA; varying float a;
        void main(){
          vec3 p=mod(position*uB-uC,uB)-.5*uB, q=abs(p)/(.5*uB);
          float edge=smoothstep(1.,.62,max(q.x,max(q.y,q.z)));
          p+=uC+uV*(k.x-.5)*(.6+.8*k.y);
          vec4 e=modelViewMatrix*vec4(p,1.);
          a=uA*edge*(.35+.65*k.y)*smoothstep(.5,1.5,-e.z)*(k.x<.5?.15:1.);
          gl_Position=projectionMatrix*e;
        }`,
      fragmentShader:'varying float a; void main(){gl_FragColor=vec4(vec3(.86,.94,1.)*a,1.);}'}));
    this.mesh.frustumCulled=false;this.mesh.renderOrder=13;this.mesh.visible=false;scene.add(this.mesh);
  }
  /** eye: the camera; u: the aircraft in hand, or nothing */
  step(eye,u,reduced) {
    const on=!!u && !reduced;this.mesh.visible=on;if(!on)return;
    const c=Math.cos(u.g||0),v=u.v*.05*(u.boosting?1.5:1);
    this.u.uC.value.copy(eye);this.u.uV.value.set(Math.cos(u.a)*c*v,Math.sin(u.g||0)*v,Math.sin(u.a)*c*v);
    const want=u.boosting?.62:Math.max(.05,.2*(u.v/u.T.speed));
    this.u.uA.value+=(want-this.u.uA.value)*.08;
  }
}
