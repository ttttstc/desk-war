// Draws a whole crowd of soldiers with one call: every man has a row of bone matrices in a float picture, the vertex shader bends his copy of the body with it.
import * as THREE from 'three';
import { noise, ROOM, TEAM, letGo } from './models.js';
import { buildBody } from './body.js';
const SIDE = [[1.09, 1.08, .87], [.50, .56, .61]];           // sand against dark steel
import { BONES } from './pose.js';

const KITS = { cn:1, us:2, ru:3, gb:4, fr:5, de:6, jp:7 };
const HEAD = `attribute vec4 bone; attribute vec4 man; attribute vec4 tone; uniform highp sampler2D uBones; mat3 gM; vec3 gP;
  void skin(vec3 p){ int y = int(man.x); vec4 a[3]; for (int k = 0; k < 3; k++) a[k] = mix(texelFetch(uBones, ivec2(int(bone.x) * 3 + k, y), 0), texelFetch(uBones, ivec2(int(bone.y) * 3 + k, y), 0), bone.z);
    // Keep the grip fixed. The muzzle, optic and helmet profiles also apply in the depth pass.
    if (man.w > .5) {
      if (bone.w == 1.) {
        float barrel = man.w == 1. ? 1.03 : man.w == 2. ? .83 : man.w == 3. ? 1.16 : man.w == 4. ? .70 : man.w == 5. ? .91 : man.w == 6. ? 1.09 : .865;
        p.x += max(p.x - .12, 0.) * (barrel - 1.);
        if (p.x > .021 && p.x < .085 && p.y < .024) {
          if (man.w == 4.) p.x -= .125;
          if (man.w == 3.) p.x += max(-p.y,0.)*.32;
        }
        if (p.y > .055) p.y += man.w == 4. || man.w == 6. ? .012 : .004;
      } else if(bone.w==0. && p.y>.615 && p.y<.79 && p.x<-.09) {
        p.x += (p.x+.09)*(man.w==3.?.23:man.w==7.?-.18:man.w==6.?.12:0.);
      } else if (bone.w == 0. && p.y > .925) {
        float brim = smoothstep(.925, .946, p.y);
        p.z *= 1. + brim * (man.w == 3. ? .115 : man.w == 2. ? -.05 : man.w==7. ? .075 : man.w==4. ? -.025 : .035);
        p.x += max(p.x, 0.) * brim * (man.w == 1. || man.w == 5. ? .1 : .02);
      }
    }
    float show = bone.w < .5 || abs(bone.w - 1. - man.y) < .5 ? 1. : 0.;
    if(bone.w>4.5){
      float k=man.w;
      bool on=bone.w==5. ? (k==2.||k==4.||k==5.||k==7.) :
        bone.w==6. ? (k==1.||k==3.||k==6.||k==7.) :
        bone.w==7. ? (k==3.||k==6.) :
        bone.w==8. ? (k==1.||k==2.||k==4.||k==5.) :
        bone.w==9. ? (k==1.||k==2.||k==5.) :
        bone.w==10. ? k==6. : bone.w==11. ? (k==4.||k==5.) :
        bone.w==12. ? (k==1.||k==2.||k==7.) : bone.w==13. ? k==3. : bone.w==14. ? k==4. :
        bone.w==15. ? (k==3.||k==1.) : bone.w==16. ? (k==4.||k==7.) :
        bone.w==17. ? (k==2.||k==5.) : bone.w==18. ? (k==3.||k==6.||k==7.) :
        bone.w==19. ? (k==3.||k==4.) : (k==1.||k==2.||k==5.);
      show=(on && (bone.w<10. || bone.w>14. || man.y==0.))?1.:0.;
    }
    vec4 q = vec4(p * show, 1.); gP = vec3(dot(a[0], q), dot(a[1], q), dot(a[2], q)); gM = mat3(a[0].x, a[1].x, a[2].x, a[0].y, a[1].y, a[2].y, a[0].z, a[1].z, a[2].z); }`;

const bytes = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
/** the generated soldier (models/soldier.json: make/rig.py) with the weapons of the plain one: bodies for Crowd, joints for Rig and his picture */
export async function loadSoldier(base, renderer) {
  const [D, map] = await Promise.all([fetch(base + 'soldier.json').then(r => r.json()), new Promise((ok, no) => new THREE.TextureLoader().load(base + 'soldier_a.webp', t => { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); t.onUpdate = letGo; ok(t); }, undefined, no))]);
  const bodies = ['fine', 'coarse'].map((k, q) => {
    const d = D[k], P = new Int16Array(bytes(d.p)), N = new Int8Array(bytes(d.n)), U = new Uint16Array(bytes(d.uv)), S = new Uint8Array(bytes(d.b)), I = new Uint16Array(bytes(d.i)), w = buildBody(1 - q), old = [], at = new Map(); for (let i = 0; i < w.position.length / 3; i++) if (w.bone[i * 4 + 3] > 0) { at.set(i, d.v + old.length); old.push(i); }
    const n = d.v + old.length, o = { position: new Float32Array(n * 3), normal: new Float32Array(n * 3), uv: new Float32Array(n * 2).fill(-1), color: new Float32Array(n * 4).fill(1), bone: new Float32Array(n * 4), joints: D.joints, grips: w.grips };
    for (let i = 0; i < d.v * 3; i++) { o.position[i] = P[i] / 32767; o.normal[i] = N[i] / 127; } for (let i = 0; i < d.v * 2; i++) o.uv[i] = U[i] / 65535; for (let i = 0; i < d.v; i++) { o.bone.set([S[i * 4], S[i * 4 + 1], S[i * 4 + 2] / 255, 0], i * 4); o.color[i * 4 + 3] = S[i * 4 + 3] / 255; }
    old.forEach((s, k) => { const t = d.v + k; for (let c = 0; c < 3; c++) { o.position[t * 3 + c] = w.position[s * 3 + c]; o.normal[t * 3 + c] = w.normal[s * 3 + c]; } for (let c = 0; c < 4; c++) { o.color[t * 4 + c] = w.color[s * 4 + c]; o.bone[t * 4 + c] = w.bone[s * 4 + c]; } });
    const J = []; for (let i = 0; i < w.index.length; i += 3) if (at.has(w.index[i])) J.push(at.get(w.index[i]), at.get(w.index[i + 1]), at.get(w.index[i + 2])); o.index = new Uint16Array(I.length + J.length); o.index.set(I); o.index.set(J, I.length); return o;
  });
  return { bodies, map };
}

export class Crowd {
  /** bodies: [fine, coarse]; max: how many men at the most */
  constructor(scene, bodies, max = 256, map = null, parts = false) {
    this.parts = parts;
    this.max = max; this.data = new Float32Array(BONES * 3 * 4 * max); const t = this.tex = new THREE.DataTexture(this.data, BONES * 3, max, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
    const u = this.u = { uSkin: { value: map }, uBones: { value: t }, uNoise: { value: noise }, uSideA: { value: new THREE.Vector3(...SIDE[0]) }, uSideB: { value: new THREE.Vector3(...SIDE[1]) }, uBandA: { value: new THREE.Color(TEAM[0].ui) }, uBandB: { value: new THREE.Color(TEAM[1].ui) }, ...ROOM };
    const m = this.mat = new THREE.MeshStandardMaterial({ roughness: .86, metalness: 0, envMapIntensity: 1 }); if (map) m.defines = { ...m.defines, SKINPIC: 1 }; m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD} attribute vec4 paint; attribute vec2 uv0; varying vec2 vUv0; varying vec4 vPaint, vTone; varying vec3 vRest, vWo; varying float vSide, vKit;`).replace('#include <beginnormal_vertex>', 'skin(position); vec3 objectNormal = normalize(gM * normal);').replace('#include <begin_vertex>', 'vec3 transformed = gP; vPaint = paint; vUv0 = uv0; vTone = tone; vRest = position; vWo = gP; vSide = man.z; vKit = man.w;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vPaint, vTone; varying vec3 vRest, vWo; varying float vSide, vKit; varying vec2 vUv0; uniform sampler2D uSkin; uniform sampler2D uNoise, uLit; uniform vec4 uLitBox; uniform vec3 uSideA, uSideB, uBandA, uBandB;')
        .replace('#include <lights_fragment_begin>', 'float gLit = mix(texture2D(uLit, (vWo.xz - uLitBox.xy) / uLitBox.zw).r, 1., smoothstep(.5, 2., vWo.y));\n' + THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= gLit;'))
        .replace('#include <map_fragment>', `#include <map_fragment>
          float n1 = texture2D(uNoise, vRest.zy * 1.7 + vRest.x * .9 + vTone.w).r, n2 = texture2D(uNoise, vRest.zy * 6.1 + vRest.x * 4.3).g; vec3 side = vSide < .5 ? uSideA : uSideB; vec3 c = vPaint.a > 1.5 ? (vSide < .5 ? uBandA : uBandB) * .8 : vPaint.rgb * mix(vec3(1.), side * vTone.rgb, vPaint.a);
          
          #ifdef SKINPIC
          if (vUv0.x > -.5) { c = texture2D(uSkin, vUv0).rgb * 1.12 * mix(vec3(1.), side * vTone.rgb, vPaint.a); if (vKit > .5 && vPaint.a > .05) {
            // Reuse the two existing noise samples. The original side band remains visible at range.
            vec3 cloth = vKit < 1.5 ? vec3(.63,.92,.77) : vKit < 2.5 ? vec3(1.08,1.03,.90) :
                         vKit < 3.5 ? vec3(.49,.69,.43) : vKit < 4.5 ? vec3(1.22,1.14,.93) :
                         vKit < 5.5 ? vec3(.76,.84,.58) : vKit < 6.5 ? vec3(.62,.56,.45) : vec3(.53,.72,.49);
            // Digital blocks on the field uniforms, flecks on the darker
            // woodland kits and larger patches on temperate cloth.
            vec2 uvCloth=vRest.zy+vRest.x*vec2(.81,.49);
            float fleck=mix(n1,n2,.32);
            if(vKit==1. || vKit==3.) {
              vec2 cell=floor(uvCloth*(vKit==1.?76.:105.));
              fleck=texture2D(uNoise,cell*.029).r;
            } else if(vKit==6. || vKit==7.) fleck=mix(n1,n2,.73);
            else if(vKit==5.) fleck=n1;
            vec3 dye=fleck<.414?vec3(.45,.46,.39):fleck<.52?vec3(.82,.99,.76):
              fleck<.61?vec3(1.08,.88,.75):vec3(1.27,1.23,1.09);
            if(vKit==3.) dye*=vec3(.83,1.09,.76);
            if(vKit==4.) dye*=fleck<.48?vec3(.52,.83,.63):vec3(.97,1.,.92);
            if(vKit==6.) dye=fleck<.37?vec3(.21,.23,.24):fleck<.47?vec3(1.28,.56,.32):vec3(.55,1.06,.62);
            if(vKit==7.) dye=fleck<.43?vec3(.28,.34,.29):fleck<.54?vec3(1.23,.89,.65):vec3(.73,1.25,.66);
            float field=smoothstep(.12,.64,vPaint.a);
            vec3 kitColor=mix(vec3(.76,.79,.71),cloth*dye,field);
            c *= mix(vec3(1.),kitColor,smoothstep(.04,.37,vPaint.a));
            vec2 uv = (vRest.xy - vec2(-.038,.692)) / vec2(.049,.031);
            if (abs(vRest.z) > .119 && min(uv.x,uv.y) > 0. && max(uv.x,uv.y) < 1.) {
              vec3 red = vec3(.56,.035,.02), blue = vec3(.025,.065,.175), white = vec3(.72);
              float x = uv.x, y = uv.y;
              if (vKit < 1.5) c = distance(uv,vec2(.25,.70)) < .125 ? vec3(.98,.72,.04) : red;
              else if (vKit < 2.5) c = x < .43 && y > .47 ? blue : mod(y*13.,2.) < 1. ? red : white;
              else if (vKit < 3.5) c = y < .33 ? red : y < .66 ? blue : white;
              else if (vKit < 4.5) c = min(abs(x-.5),abs(y-.5)) < .09 ? red : min(abs(x-y),abs(x+y-1.)) < .1 ? white : blue;
              else if (vKit > 6.5) c = length((uv-.5)*vec2(1.5,1.)) < .29 ? red : white;
              else if (vKit < 5.5) c = x < .33 ? blue : x < .66 ? white : red;
              else c = y < .33 ? vec3(.94,.57,.04) : y < .66 ? red : vec3(.012);
              c *= .78;
            }
          }
          float band = smoothstep(.934, .937, vRest.y) * (1. - smoothstep(.945, .948, vRest.y)) * step(vRest.x, .052); c = mix(c, (vSide < .5 ? uBandA : uBandB) * .8, band); }
          #endif
          if(vUv0.x<-.5 && vKit>.5 && vRest.y>.48) {
            c *= vKit==2.||vKit==4.?vec3(1.48,1.26,.98):vKit==3.||vKit==6.?vec3(.51,.66,.48):vec3(.77,.88,.69);
          }
          c *= .76 + .48 * n1; c *= .85 + .30 * n2; c = mix(c, vec3(.30, .245, .18), .28 * smoothstep(.42, .0, vRest.y) * n2); diffuseColor.rgb = c;`)
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nfloat occ = mix(.55, 1., smoothstep(.02, .55, vRest.y)); reflectedLight.indirectDiffuse *= occ; reflectedLight.indirectSpecular *= occ;');
    }; m.customProgramCacheKey = () => 'crowd';
    const d = this.depth = new THREE.MeshDepthMaterial(); d.onBeforeCompile = s => { s.uniforms.uBones = u.uBones; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <begin_vertex>', 'skin(position); vec3 transformed = gP;'); }; d.customProgramCacheKey = () => 'crowd-shadow';
    this.meshes = bodies.map(b => {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(b.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(b.normal, 3)); if (b.uv) g.setAttribute('uv0', new THREE.BufferAttribute(b.uv, 2)); g.setAttribute('paint', new THREE.BufferAttribute(b.color, 4)); g.setAttribute('bone', new THREE.BufferAttribute(b.bone, 4)); g.setIndex(new THREE.BufferAttribute(b.index, 1));
      const man = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), tone = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); for (const a of [man, tone]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('man', man); g.setAttribute('tone', tone); g.instanceCount = 0;
      const q = new THREE.Mesh(g, m); q.customDepthMaterial = d; q.frustumCulled = false; q.castShadow = q.receiveShadow = true; q.matrixAutoUpdate = false; q.visible = false; scene.add(q); return { mesh: q, g, man, tone, tris: b.index.length / 3 };
    });
  }
  begin() { for (const m of this.meshes) m.n = 0; }
  /** row: the man's place in the picture, kind: 0 rifle, 1 tube, -1 empty hands */
  put(fine, row, kind, team, tone, nation) { const m = this.meshes[this.parts ? fine : fine ? 0 : this.meshes.length - 1]; if (m.n >= this.max) return; const i = m.n++; m.man.setXYZW(i, row, kind, team, KITS[nation] || 0); m.tone.setXYZW(i, ...tone); }
  end(moved = true) { if (moved) this.tex.needsUpdate = true; for (const m of this.meshes) { m.g.instanceCount = m.n; m.mesh.visible = m.n > 0; for (const a of [m.man, m.tone]) { a.clearUpdateRanges(); a.addUpdateRange(0, m.n * 4); a.needsUpdate = true; } } }
}
