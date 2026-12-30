// Static rooms use baked skylight and one shadow map from the window.
// Geometry, light and the shader's projection all share the same room axes.
import * as T from 'three';

export const daylight = {
  tub:     { sun:[.53,.72,-1], direct:4.77, warm:0xffe0af, sky:0xc4dcff, fill:.43, floor:1.864 },
  sink:    { sun:[-.76,.67,-1],direct:4.06, warm:0xffdfba, sky:0xd1e4ff, fill:.49, floor:1.645 },
  pool:    { sun:[.39,.91,-1],direct:4.7,warm:0xffe8cb,sky:0xb5e1ff,fill:.54,floor:.46 },
  poolair: { sun:[.45,.98,-1],direct:4.56,warm:0xffdfae,sky:0xbeebff,fill:.58,floor:-12.54 },
  puddle:  { sun:[-.47,.62,-1],direct:3.8,warm:0xffdfac,sky:0xc6deff,fill:.77,floor:-.29 },
  avenue:  { sun:[-.52,.48,-1],direct:4.5,warm:0xffcd93,sky:0xaecbff,fill:.58,floor:-13.29 },
  living:  { sun:[.64,.61,-1], direct:5.04, warm:0xffcc8a, sky:0xc4dbff, fill:.306, floor:-13.24 },
  balcony: { sun:[-.65,.82,-1],direct:4.15, warm:0xffdfac, sky:0xcde6ff, fill:.62, floor:-13.24 }
};

const tiling = {
  asphalt:[17,17],waterTile:[5,5],
  floor:[31,31], tileFloor:[26,26], stone:[28,28], quartz:[37,37], plaster:[17,17],
  oak:[20,13], walnut:[15,10], linen:[3.8,3.8], hide:[9,9], knit:[3.2,3.2], rug:[6,6], textile:[5,5],
  glazetile:[8,7], terry:[4,4], sponge:[2.3,2.3]
};

export function coordinates(kind,normal,pos,uv,i) {
  const scale=tiling[kind];
  if (!scale) return [uv?.getX(i)||0,uv?.getY(i)||0];
  // Planar UV projections keep wood figure, tile spacing and weave at a
  // consistent scale even on the slender sides of rounded objects.
  const u=Math.abs(normal.x),v=Math.abs(normal.y),w=Math.abs(normal.z);
  let a=u>v && u>w ? pos.z : pos.x;
  let b=v>Math.max(w,u) ? pos.z : pos.y;
  if(kind==='walnut' && v<.5) [a,b]=[b,a];
  return [a/scale[0],b/scale[1]];
}

export async function finishes(id) {
  const wet = id==='tub'||id==='sink', outdoor=id==='balcony';
  const names = ['puddle','avenue','poolair','pool'].includes(id) ? ['evening','plaster','weave','slate','walnut'] : wet ? ['garden','plaster','weave',id==='sink'?'travertine':'slate','walnut'] :
    ['plaster','weave','walnut',...(outdoor?['coast','travertine']:['evening','parquet','hide'])];
  const tex={},loader=new T.TextureLoader();
  await Promise.all(names.map(async key=>{
    const t=await loader.loadAsync(new URL('../rooms/'+key+'.webp',import.meta.url).href);
    t.colorSpace=T.SRGBColorSpace;
    if(key!=='evening'&&key!=='coast'&&key!=='garden') t.wrapS=t.wrapT=T.RepeatWrapping;
    t.anisotropy=4;
    tex[key]=t;
  }));
  return tex;
}

export function lightRoom(scene,surface,id,buckets,root,walls,contact) {
  const d=daylight[id], unit=surface.roomUnit, wet=surface.domain==='sea';
  const dir=new T.Vector3(...d.sun).normalize();
  const hemi=new T.HemisphereLight(d.sky,0xffd5af,d.fill);
  const sun=new T.DirectionalLight(d.warm,d.direct);
  sun.position.copy(dir).multiplyScalar(4);
  sun.castShadow=true;
  const h=sun.shadow, span=unit*(wet?35:43);
  Object.assign(h.camera,{left:-span,right:span,top:span,bottom:-span,near:.05,far:8.2});
  h.camera.updateProjectionMatrix();
  h.mapSize.set(2048,2048);
  h.autoUpdate=false; h.needsUpdate=true;
  h.bias=-.000095; h.normalBias=.0013; h.radius=3.1;
  scene.add(hemi,sun,sun.target);
  scene.environmentIntensity=wet?.39:.31;
  const reflective=new Set(['metal','glass','ice','brass','gloss','mirror']);
  for (const [name,m] of buckets) {
    if (!m.isMeshStandardMaterial) continue;
    if (reflective.has(name)) m.envMapIntensity=name==='metal'?2.24:1.34;
    else m.envMapIntensity=.61;
    m.onBeforeCompile=s=>{
      s.uniforms.uScale={value:1/unit};
      s.uniforms.uIndirect={value:contact};
      s.uniforms.uFloor={value:d.floor};
      s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
        varying vec3 vRoom; uniform float uScale;`)
        .replace('#include <project_vertex>',`#include <project_vertex>
          vRoom=(modelMatrix*vec4(transformed,1.)).xyz*uScale;`);
      s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
         varying vec3 vRoom; uniform sampler2D uIndirect; uniform float uFloor;`)
        .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
          vec2 mapUV=vRoom.xz/vec2(76.,50.)+.5;
          float contact=mix(1.,texture2D(uIndirect,mapUV).r,1.-smoothstep(.26,.31,abs(vRoom.y-uFloor)));
          float windowFill=1.-smoothstep(-19.,19.,vRoom.z);
          vec3 bounce=mix(vec3(.058,.044,.029),vec3(.145,.186,.228),windowFill);
          reflectedLight.indirectDiffuse += diffuseColor.rgb*bounce;
          reflectedLight.indirectDiffuse *= contact;
          reflectedLight.indirectSpecular *= .49+.51*contact;
          reflectedLight.directDiffuse *= .71+.29*contact;`)
        .replace('#include <opaque_fragment>',`
          // The camera feed is linear HDR. Compress only its shoulder so
          // highlights retain their hue under the game's final sRGB transfer.
          vec3 c=max(vec3(0.),outgoingLight);
          vec3 Nw=inverseTransformDirection(normal,viewMatrix);
          float facing=max(0.,dot(Nw,normalize(vec3(.04,.35,-1.))));
          float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
          c+=vec3(.215,.222,.236)*windowFill*(.08+facing*.7+rim*.34)*diffuseColor.rgb;
          c+=vec3(.018,.016,.013)*rim*windowFill;
          c*=1.+.19*(windowFill-.36);
          c=mix(c, .56+.44*(1.-exp((.56-c)/.44)),step(.56,c));
          outgoingLight=c;
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey=()=> 'room-daylight';
  }
  root.traverse(o=>{
    if (!o.isMesh) return;
    const m=o.material;
    o.castShadow=!!m.isMeshStandardMaterial && !m.transparent;
    o.receiveShadow=!!m.isMeshStandardMaterial;
    // use both sides of thin panels in the one-time depth pass
    if(o.castShadow) m.shadowSide=T.DoubleSide;
  });
  // Generate the stationary shadow map with all walls present, including a
  // window frame behind a camera that has orbited outside the room.
  const scratch = new T.WebGLRenderTarget(4,4);
  const shutter = new T.OrthographicCamera(-.01,.01,.01,-.01,.01,.03);
  shutter.position.y=4;
  let cold=true;
  return {
    dir, warm:new T.Color(d.warm),
    prepare(r){
      if(!cold) return;
      cold=false;
      const state=r.shadowMap.needsUpdate;
      for(const [,,,group] of walls)group.visible=true;
      r.shadowMap.needsUpdate=true;
      r.setRenderTarget(scratch); r.render(scene,shutter); r.setRenderTarget(null);
      r.shadowMap.needsUpdate=state; scratch.dispose();
    },
    dispose(){ h.dispose(); scratch.dispose();contact.dispose(); }
  };
}
