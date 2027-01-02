// Painted steel and ice. Dirt, scratches, rust runs, frost and the haze of distance are worked out per pixel.
import * as THREE from 'three';
import { U } from './sky.js';

const HEAD_V = '#include <common>\nuniform float uClip; varying vec3 vWp,vOp,vOn;', HEAD_F = '#include <common>\nvarying vec3 vWp,vOp,vOn; uniform samplerCube uSky; uniform float uFog,uClip,uFrost,uTime; uniform sampler2D uWear;\nvec4 tri(vec3 p,vec3 n,float s){ vec3 w=pow(abs(n),vec3(5.)); w/=w.x+w.y+w.z; return texture(uWear,p.zy*s)*w.x+texture(uWear,p.xz*s)*w.y+texture(uWear,p.xy*s)*w.z; }';
/** gives a three.js material the haze, the cut at the water line for reflections, and extra code */
export function air(m, o = {}) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, o.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', HEAD_V + (o.vhead || '')).replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wq=vec4(transformed,1.); vec3 nq=objectNormal;
      #ifdef USE_INSTANCING
        wq=instanceMatrix*wq; nq=mat3(instanceMatrix)*nq;
      #endif
      vWp=(modelMatrix*wq).xyz; vOp=position; vOn=normalize(normal); { float cd=distance(vWp.xz,cameraPosition.xz); mvPosition=viewMatrix*vec4(vWp.x,vWp.y-cd*cd*.0000000785*(1.-2.*uClip),vWp.z,1.); gl_Position=projectionMatrix*mvPosition; } ${o.vert || ''}`);
    let f = s.fragmentShader.replace('#include <common>', HEAD_F + (o.fhead || '')).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if(uClip>.5&&vWp.y<-.1)discard;')
      .replace('#include <opaque_fragment>', `${o.out || ''}\n#include <opaque_fragment>\n vec3 vd=vWp-cameraPosition; float fd=length(vd); vd.y=max(vd.y,0.)+.012*fd; gl_FragColor.rgb=mix(gl_FragColor.rgb,textureLod(uSky,vd,3.5).rgb,1.-exp(-fd*uFog));`);
    for (const k in o.swap || {}) f = f.replace(k, o.swap[k]); s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => o.key || 'air'; return m;
}
/** the ship material. `hull`: rust runs and ice along the sides */
export function steel(o = {}) {
  return air(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 1, ...o.mat }), {
    key: 'steel' + (o.scale || 1) + (o.ice ?? 1), vhead: 'attribute vec4 surf; varying vec4 vS;', vert: 'vS=surf;',
    fhead: 'varying vec4 vS;',
    swap: {
      '#include <color_fragment>': `#include <color_fragment>
        float S=${(o.scale || 1).toFixed(3)}; vec3 wn=normalize(vOn); vec4 wa=tri(vOp,wn,.21/S),wb=tri(vOp,wn,1.1/S); vec3 un=inverseTransformDirection(normalize(vNormal),viewMatrix);
        vec2 run=vec2(vOp.x*.62/S,vOp.y*.045/S); float side=1.-abs(wn.y); float streak=smoothstep(.5,.95,texture(uWear,run).r*.75+texture(uWear,run*vec2(3.1,1.7)).g*.5)*side*(1.-vS.y)*step(.12,vS.x);
        float worn=vS.w*smoothstep(.3,.7,wb.g+.25*wa.r); float dirt=wa.r*.55+wb.r*.3;
        diffuseColor.rgb*=.8+.36*(1.-dirt); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.62,.5,.42)+vec3(.018,.008,.003),streak*.5); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.35,.36),worn*.55*(1.-vS.y)); diffuseColor.rgb+=.03*(wb.g-.3)*(1.-vS.z);
        float gx=abs(fract(vOp.x/3.2)-.5)*3.2,gy=abs(fract(vOp.y/1.55+.3)-.5)*1.55,fw=length(fwidth(vOp))*.9; float seam=max(smoothstep(.03+fw,.0,abs(gx-1.6)),smoothstep(.03+fw,0.,abs(gy-.775)))*side*(.03/(.03+fw)); diffuseColor.rgb*=1.-.3*seam*step(.3,vS.x); diffuseColor.rgb*=.95+.09*step(.5,fract(sin(dot(floor(vOp.xy/vec2(3.2,1.55)+vec2(.0,.3)),vec2(12.9,78.2)))*437.5))*side; float ice=${(o.ice ?? 1).toFixed(2)}*uFrost*smoothstep(.42,.86,un.y+(wa.r-.5)*.75+(wb.r-.5)*.4)*(1.-vS.z)*step(.13,vS.x); float salt=${(o.ice ?? 1).toFixed(2)}*uFrost*.28*side*smoothstep(.55,1.,wa.r*.7+wb.g*.6)*step(.13,vS.x);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.72,.78),clamp(ice*.88+salt,0.,1.));`,
      '#include <roughnessmap_fragment>': 'float roughnessFactor=clamp(vS.x+.22*(wb.g-.4)+.16*(wa.r-.5)-worn*.15,.04,1.); roughnessFactor=mix(roughnessFactor,.62,ice*.8);',
      '#include <metalnessmap_fragment>': 'float metalnessFactor=clamp(vS.y+worn*.55,0.,1.)*(1.-ice);',
      '#include <normal_fragment_maps>': '#include <normal_fragment_maps>\n { vec2 nb=(wa.ba-.5)*.5+(wb.ba-.5)*(.3+ice*.3); vec3 t=normalize(cross(normal,abs(normal.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.))),bt=cross(normal,t); normal=normalize(normal+(t*nb.x+bt*nb.y)*(1.-.7*step(vS.x,.12))); }',
      '#include <emissivemap_fragment>': 'totalEmissiveRadiance+=vColor.rgb*vS.z;',
    },
  });
}
export const ice = () => air(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .6, metalness: 0 }), {
  key: 'ice', uniforms: { uSun: U.uSun, uSunC: U.uSunC },
  fhead: 'uniform vec3 uSun,uSunC;',
  swap: {
    '#include <color_fragment>': `#include <color_fragment>
      vec3 wn=normalize(vOn),un=inverseTransformDirection(normalize(vNormal),viewMatrix); vec4 a=tri(vWp,un,.017),b=tri(vWp,un,.071),c=tri(vWp,un,.34); float snow=smoothstep(.34,.72,un.y+(a.r-.5)*.5+(b.r-.5)*.35);
      float lay=sin((vWp.y+a.r*9.+vWp.x*.05)*1.15)*.5+.5; lay=smoothstep(.72,1.,lay)*(1.-snow); float crack=smoothstep(.07,.0,abs(b.r-.47))*(1.-snow)*a.g; float low=smoothstep(7.,.0,vWp.y+(b.r-.5)*4.);
      vec3 col=mix(vec3(.5,.69,.8),vec3(.8,.87,.92),a.r*.6+b.r*.4); col=mix(col,vec3(.13,.42,.56),clamp(lay*.5+crack*.8,0.,1.)); col=mix(col,vec3(.9,.93,.96),snow); col=mix(col,vec3(.1,.4,.47),low*.72); diffuseColor.rgb=col;`,
    '#include <roughnessmap_fragment>': 'float roughnessFactor=mix(.34+.3*b.r,.86,snow); roughnessFactor=mix(roughnessFactor,.16,low*.8);',
    '#include <normal_fragment_maps>': '#include <normal_fragment_maps>\n { vec2 nb=(a.ba-.5)*1.3+(b.ba-.5)*.9+(c.ba-.5)*.5; nb*=mix(1.,.3,snow); vec3 t=normalize(cross(normal,abs(normal.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.))),bt=cross(normal,t); normal=normalize(normal+t*nb.x+bt*nb.y); }',
    // light that soaks through the edges towards the eye
    '#include <emissivemap_fragment>': 'vec3 vv=normalize(cameraPosition-vWp); float thru=pow(max(dot(-vv,uSun),0.),2.)*.5+.2; float thin=1.-max(dot(un,vv),0.); totalEmissiveRadiance+=vec3(.05,.34,.46)*uSunC*thru*(.018+.075*thin*thin)*(1.-.75*snow)+vec3(.0,.03,.035)*uSunC*low*.1;',
  },
});
