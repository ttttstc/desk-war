// Dust in the sunlight. It gives a pilot something near to fly past, and a
// gunner the depth between his sight and the far side of the room. A fixed
// cloud wraps round the camera, so nothing is created while driving.
import * as T from 'three';

const N=260;
export class Motes {
  constructor(scene) {
    const p=new Float32Array(N*3), k=new Float32Array(N);
    let seed=9127;
    const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    for(let i=0;i<N;i++){for(let j=0;j<3;j++)p[i*3+j]=rand();k[i]=rand();}
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(p,3));
    g.setAttribute('kind',new T.BufferAttribute(k,1));
    this.u={span:{value:12},time:{value:0},px:{value:400},sun:{value:new T.Vector3(.4,.8,-.5)}};
    this.mesh=new T.Points(g,new T.ShaderMaterial({
      uniforms:this.u,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`attribute float kind; uniform float span,time,px; uniform vec3 sun; varying float glow;
        void main(){
          vec3 drift=vec3(sin(time*.31+kind*40.),cos(time*.23+kind*71.)*.6,sin(time*.27+kind*23.))*.02;
          vec3 q=mod(position*span+drift*span-cameraPosition,span)-.5*span;
          float d=length(q);
          vec4 e=viewMatrix*vec4(cameraPosition+q,1.);
          gl_Position=projectionMatrix*e;
          float size=span*.0021*(.5+kind)*px/max(.02,-e.z);
          gl_PointSize=clamp(size,1.,px*.012);
          float forward=.5+.5*dot(q/max(d,.001),sun);
          glow=(.34+.6*pow(forward,4.))*smoothstep(.5*span,.3*span,d)*smoothstep(.03*span,.09*span,d)*min(1.,size);
        }`,
      fragmentShader:`varying float glow;
        void main(){ float r=length(gl_PointCoord-.5)*2.; float a=(1.-smoothstep(.2,1.,r))*glow; if(a<.004)discard; gl_FragColor=vec4(vec3(1.,.86,.62)*a,1.); }`
    }));
    this.mesh.frustumCulled=false;this.mesh.visible=false;this.mesh.renderOrder=6;
    scene.add(this.mesh);
  }
  update(u,time,height,sun) {
    this.mesh.visible=!!u && !u.T.ship;
    if(!this.mesh.visible)return;
    this.u.span.value=u.T.fighter?15:7;
    this.u.time.value=time;this.u.px.value=height*1.2;
    if(sun)this.u.sun.value.copy(sun);
  }
}
