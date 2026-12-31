// Keep the static room separate from the animated water and boats. Use
// the same depth as the room when drawing the animated layer, so nothing
// shines through the lip of a basin or a fitting at a low camera angle.
import * as T from 'three';

const vertex=`
  varying vec2 v;
  void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
const fragment=`
  varying vec2 v;
  uniform sampler2D plate, depthMap;
  uniform mat4 ray;
  uniform vec3 eye, sun;
  uniform float exposure,focus,aperture;
  uniform vec2 lens,range;
  const vec3 Y=vec3(.2126,.7152,.0722);
  float window(vec3 q){
    vec2 p=q.xy+sun.xy*((20.+q.z)/-sun.z);
    #ifdef LIVING
      vec4 frame=vec4(-20.,21.,-10.27,14.6);
      float bar=abs(mod(p.x+4.2,9.6)-4.8);
    #elif defined(SINK)
      vec4 frame=vec4(-23.5,-8.2,3.73,21.9);
      float bar=abs(p.x+15.85);
    #else
      vec4 frame=vec4(-13.4,20.1,4.35,21.9);
      float bar=abs(mod(p.x+3.35,6.7)-3.35);
    #endif
    vec2 border=min(p-frame.xz,frame.yw-p);
    return smoothstep(-.24,.36,min(border.x,border.y))*(.31+.69*smoothstep(.11,.55,bar));
  }
  float away(float d){return range.x*range.y/(range.y-d*(range.y-range.x));}
  // A lens as close as this one holds only the battle in focus. Samples in
  // front of the pixel are left out, so a near edge never bleeds outwards.
  vec3 defocus(float z,vec3 sharp){
    float r=min(.021,aperture*max(0.,abs(z-focus)/z-.10));
    if(r<.0011)return sharp;
    float lod=max(0.,log2(r*lens.y*.42));
    vec3 sum=sharp*.6;float n=.6;
    // A fixed pattern: noise that stays on the glass while the room moves flickers.
    for(int i=0;i<14;i++){
      float k=sqrt((float(i)+.5)/14.),a=float(i)*2.39996;
      vec2 q=v+vec2(cos(a)*lens.y/lens.x,sin(a))*k*r;
      float w=smoothstep(.62,.9,away(texture2D(depthMap,q).r)/z);
      vec3 s=textureLod(plate,q,lod).rgb;
      w*=1.+1.6*smoothstep(.62,1.,max(s.r,max(s.g,s.b)));
      sum+=s*w;n+=w;
    }
    return mix(sharp,sum/n,smoothstep(.0011,.0032,r));
  }
  // Multisampling averages light before the film curve, so a dark edge in
  // front of a bright window stays jagged. Smooth along such edges here.
  vec3 fit(vec2 q){vec3 c=texture2D(plate,q).rgb;return c/(1.+max(c.r,max(c.g,c.b)));}
  vec3 edge(){
    vec2 px=1./vec2(textureSize(plate,0));
    vec3 m=fit(v);
    float a=dot(fit(v+px*vec2(-1.,-1.)),Y),b=dot(fit(v+px*vec2(1.,-1.)),Y);
    float e=dot(fit(v+px*vec2(-1.,1.)),Y),f=dot(fit(v+px),Y),g=dot(m,Y);
    float lo=min(g,min(min(a,b),min(e,f))),hi=max(g,max(max(a,b),max(e,f)));
    if(hi-lo>max(.02,hi*.09)){
      vec2 n=vec2(e+f-a-b,a+e-b-f);
      n=clamp(n/(min(abs(n.x),abs(n.y))+max((a+b+e+f)*.03,.008)),-6.,6.)*px;
      vec3 A=.5*(fit(v-n/6.)+fit(v+n/6.));
      vec3 B=.5*A+.25*(fit(v-n*.5)+fit(v+n*.5));
      float l=dot(B,Y);m=l<lo||l>hi?A:B;
    }
    return m/max(.004,1.-max(m.r,max(m.g,m.b)));
  }
  void main(){
    float d=texture2D(depthMap,v).r;
    vec3 c=edge();
    c=defocus(away(d),c);
    #ifdef WET
      gl_FragDepth=d;
    #endif
    vec4 point=ray*vec4(2.*v-1.,2.*d-1.,1.);
    vec3 to=point.xyz/point.w-eye;
    vec3 D=normalize(to);
    vec3 froth=textureLod(plate,v,4.25).rgb;
    vec3 bleed=textureLod(plate,v,5.9).rgb;
    // Keep highlights soft along glazing. No convolution of vehicles or HUD.
    vec3 flare=max(vec3(0.),froth-.59)*.118+max(vec3(0.),bleed-.39)*.147;
    float warm=pow(max(0.,dot(D,sun)),6.);
    float rolloff=smoothstep(.17,1.21,length(v-.5)*1.27);
    vec3 base=c*exposure;
    base=mix(vec3(dot(base,Y)),base,1.083);
    base=max(vec3(0.),base-.014);
    base+=vec3(.002,.006,.009);
    #if defined(TUB) || defined(SINK) || defined(LIVING)
      // Integrate the portion of the viewing ray that crosses sunlight
      // from the aperture. Clip to the camera's entry into the room.
      float len=length(to);
      float a=clamp((CEILING_Y-eye.y)/min(-.0001,D.y),0.,len);
      float z=min(len,a+46.);
      float light=0.;
      for(int i=0;i<9;i++) {
        vec3 q=eye+D*mix(a,z,(float(i)+.5)/9.);
        light+=window(q)*smoothstep(-21.,-19.,q.z)*(1.-smoothstep(12.,22.,q.z));
      }
      float fog=light*(z-a)*.000169;
      base=mix(base,vec3(1.,.741,.44),fog*(.57+1.04*warm));
    #endif
    base+=flare*(.8+warm*.44);
    base*=1.-.19*rolloff;
    vec3 shoulder=vec3(.72)+.28*(1.-exp((.72-base)/.28));
    gl_FragColor=vec4(mix(base,shoulder,step(.72,base)),1.);
  }
`;

// Off-axis projection through the actual brass frame. The mirror occupies
// only part of a wall. Render just its rectangle, only when it is in view.
function vanity(scene,root) {
  const face=root.getObjectByName('mirror');
  if(!face)return;
  const rt=new T.WebGLRenderTarget(320,320,{type:T.HalfFloatType});
  const box=new T.Box3().setFromObject(face);
  const attr=face.geometry.attributes, p=new T.Vector3();
  for(let i=0;i<attr.position.count;i++) {
    face.localToWorld(p.fromBufferAttribute(attr.position,i));
    box.getParameter(p,p);
    attr.uv.setXY(i,1-p.x,p.y);
  }
  face.material=new T.MeshBasicMaterial({map:rt.texture,color:0xedf6fa});
  face.castShadow=false;
  const frustum=new T.Frustum(), cam=new T.PerspectiveCamera();
  cam.rotation.y=Math.PI;
  // The mirror can show the opposite wall after the player orbits past it.
  const cut=[];
  return {
    capture(r,viewer,view) {
      const {x,y,z}=viewer.position, d=z-box.max.z;
      if(d<=.001 || !frustum.setFromProjectionMatrix(view).intersectsBox(box))return;
      cam.position.set(x,y,box.max.z-d);
      cam.projectionMatrix.makePerspective(x-box.max.x,x-box.min.x,box.max.y-y,box.min.y-y,d,d+6);
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      const parts=root.children;
      for(let i=0;i<parts.length;i++){cut[i]=parts[i].visible;parts[i].visible=true;}
      face.visible=false;
      r.setRenderTarget(rt);r.render(scene,cam);
      face.visible=true;
      for(let i=0;i<parts.length;i++)parts[i].visible=cut[i];
    },
    dispose(){face.material.dispose();rt.dispose();}
  };
}

export function roomView(id,scene,root,moving,wave,scale,sun) {
  const wet=!!wave, mirror=vanity(scene,root);
  const local=new T.Matrix4().makeScale(1/scale,1/scale,1/scale);
  const plane=new T.PlaneGeometry(2,2), flat=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const bg=new T.WebGLRenderTarget(4,4,{
    depthTexture:new T.DepthTexture(4,4,T.UnsignedIntType),
    type:T.HalfFloatType,minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true,samples:4
  });
  const uniforms={
    plate:{value:bg.texture},depthMap:{value:bg.depthTexture},
    focus:{value:1},aperture:{value:0},lens:{value:new T.Vector2(1,1)},range:{value:new T.Vector2(.003,40)},
    sun:{value:sun},eye:{value:new T.Vector3()},ray:{value:new T.Matrix4()},
    exposure:{value:({living:1.065,balcony:.981,tub:1.071,sink:1.052,pool:1.03,poolair:1.03,puddle:1.08,avenue:1.08})[id]}
  };
  const film=uniforms.exposure.value;
  const defines={[id.toUpperCase()]:1, CEILING_Y:wet?'28.55':'15.62'};
  if(wet)defines.WET=1;
  const grade=new T.Mesh(plane,new T.ShaderMaterial({
    uniforms,defines,depthTest:wet,depthWrite:wet,depthFunc:T.AlwaysDepth,vertexShader:vertex,fragmentShader:fragment
  }));
  const dynamic=wet?[...moving,wave.water]:[];
  const fixed=root.children.filter(o=>!dynamic.includes(o));
  const view=new T.Matrix4(), prev=new T.Matrix4(), cut=[];
  return {
    draw(r,cam,rt,distance){
      // From a cockpit the far walls soften; over the whole field only a trace.
      const air=!wet && scale<.05 && ['living','balcony','poolair','avenue'].includes(id);
      uniforms.focus.value=distance?Math.max(.02,distance):scale*(air?20:9);
      uniforms.aperture.value=distance?Math.min(.013,.0052/Math.max(.35,distance)):air?.0052:.0098;
      // The pilot's film is a little faster than the one of the still room.
      uniforms.exposure.value=film*(!distance && air?1.16:1);
      uniforms.lens.value.set(rt.width,rt.height);
      uniforms.range.value.set(cam.near,cam.far);
      view.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
      // At sea level the walls are out of focus anyway: a smaller plate saves
      // a phone a quarter of the frame.
      const k=wet&&!distance?.7:1,w=Math.ceil(rt.width*k),h=Math.ceil(rt.height*k);
      if(!prev.equals(view)||w!==bg.width||h!==bg.height){
        prev.copy(view);
        mirror?.capture(r,cam,view);
        bg.setSize(w,h);
        uniforms.eye.value.copy(cam.position).multiplyScalar(1/scale);
        uniforms.ray.value.copy(view).invert().premultiply(local);
        for(const part of dynamic)part.visible=false;
        r.setRenderTarget(bg); r.render(scene,cam);
        for(const part of dynamic)part.visible=true;
      }
      r.setRenderTarget(rt); r.render(grade,flat);
      if(wet) {
        const color=scene.background;scene.background=null;
        r.autoClear=false;
        for(let i=0;i<fixed.length;i++){cut[i]=fixed[i].visible;fixed[i].visible=false;}
        r.render(scene,cam);
        for(let i=0;i<fixed.length;i++)fixed[i].visible=cut[i];
        r.autoClear=true;
        scene.background=color;
      }
      r.setRenderTarget(null);
    },
    dispose(){
      mirror?.dispose();bg.dispose();plane.dispose();grade.material.dispose();
    }
  };
}
