// Loads the packed vehicles and builds the pictures of them: hull > turret > gun, wheels, rotors, and the pieces they burst into.
import { unpackVehicle } from './vehicle-packet.js';
import { WINGS } from './fleet.js';
import { EQUIPMENT } from './arsenal.js';
import * as THREE from 'three';

const column = (s,Type) => { if (s instanceof Type) return s; const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Type(u.buffer); };
async function vehicleData(base, name) {
  const packed = !!EQUIPMENT[name] || WINGS.has(name);
  const response = await fetch(base + name + (packed ? '.bin' : '.json'));
  if (!response.ok) throw new Error('模型未找到 ' + name);
  if (!packed) return response.json();
  // The native quantized vehicle format, compressed at build time. Static
  // mirrors do not need to negotiate an HTTP Content-Encoding header.
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  return unpackVehicle(await new Response(stream).arrayBuffer());
}
export const TEAM = [{ tint: [1.89, 1.75, 1.38], glow: [.12, .62, 1.0], ui: '#63c1ff' }, { tint: [1.02, 1.10, 1.16], glow: [1.0, .12, .04], ui: '#ff705c' }];

/** once a picture is a texture its source goes: Safari keeps a second unpacked copy of it otherwise */
export const letGo = (t) => { const i = t.image; t.onUpdate = null; t.source.data = { width: i.width, height: i.height }; i.close?.(); if (i.getContext) i.width = i.height = 1; };
/** most: the widest picture to keep (a phone shows the props small) */
/** Wing and fin tips carry a painted sleeve hardly thicker than the wing below. On a
 *  phone's depth buffer the two take turns, and the tips blink. Move the sleeves
 *  (closed pieces of two rings with eight points) outwards by a pixel's width. */
function sleeve(p) {
  const n = p.p.length / 3, at = new Map(), id = new Int32Array(n), P = p.p, N = p.nr;
  for (let i = 0; i < n; i++) { const k = P[i * 3] + '_' + P[i * 3 + 1] + '_' + P[i * 3 + 2]; if (!at.has(k)) at.set(k, at.size); id[i] = at.get(k); }
  const up = Int32Array.from({ length: at.size }, (_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < p.i.length; t += 3) { const a = root(id[p.i[t]]); up[root(id[p.i[t + 1]])] = a; up[root(id[p.i[t + 2]])] = a; }
  const size = new Int32Array(at.size), out = new Float32Array(at.size * 3); for (let i = 0; i < at.size; i++) size[root(i)]++;
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) out[id[i] * 3 + k] += N[i * 4 + k];
  for (let i = 0; i < n; i++) { const j = id[i] * 3; if (size[root(id[i])] !== 16) continue; const l = Math.hypot(out[j], out[j + 1], out[j + 2]) || 1; for (let k = 0; k < 3; k++) P[i * 3 + k] = Math.max(-32767, Math.min(32767, P[i * 3 + k] + 120 * out[j + k] / l)); }
}
/** names: which vehicles; into: what is already here (a vehicle is fetched when the first fight needs it) */
export async function loadModels(base, renderer, names, onProgress, into = {}, most = 0) {
  const phone = Math.min(screen.width, screen.height) < 600, small = (i, most) => { const c = document.createElement('canvas'), k = most / Math.max(i.width, i.height); c.width = i.width * k; c.height = i.height * k; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height); return c; };
  const L = new THREE.TextureLoader(), lib = into; names = names.filter(n => !lib[n]); let done = 0;
  const tex = (f, srgb, top = most) => new Promise((ok, no) => L.load(base + f, t => { if (top && t.image.width > top) t.image = small(t.image, top); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.onUpdate = letGo; ok(t); }, undefined, no));
  await Promise.all(names.map(async n => {
    const [D, a, nn, m] = await Promise.all([vehicleData(base,n), tex(n + '_a.webp', true), tex(n + '_n.webp'), tex(n + '_m.webp', false, phone ? 512 : most)]), parts = {};      // how rough and how much metal: half the size is plenty where a vehicle is a finger wide
    for (const [k, p] of Object.entries(D.parts)) {
      if (p.p instanceof Int16Array && EQUIPMENT[n]?.domain === 'air') sleeve(p);
      const g = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(column(p.p, Int16Array), 3, true);
      g.setAttribute('position', pos); g.setAttribute('normal', new THREE.BufferAttribute(column(p.nr, Int8Array), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(column(p.uv, Uint16Array), 2, true));
      g.setIndex(new THREE.BufferAttribute(column(p.i, (p.wide ? Uint32Array : Uint16Array)), 1)); g.computeBoundingBox(); g.computeBoundingSphere();
      parts[k] = { g, ext: p.ext, pivot: D.pivots[k] || [0, 0, 0], tris: p.tris };
    }
    lib[n] = { name: n, parts, map: a, normalMap: nn, rm: m, size: D.size, emissive: D.emissive, meta: D.meta || {}, muzzle: D.meta?.muzzle && new THREE.Vector3(...D.meta.muzzle) };
    onProgress?.(++done / names.length);
  }));
  return lib;
}

const noise = new THREE.DataTexture((() => {                                 // tiling value noise, 128², 4 octaves in r, detail in g
  const N = 128, d = new Uint8Array(N * N * 4), R = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(), gr = [8, 16, 32, 64].map(n => ({ n, v: Float32Array.from({ length: n * n }, R) }));
  const at = (q, x, y) => { const u = x * q.n, v = y * q.n, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), f = (p, r) => q.v[(r % q.n) * q.n + p % q.n]; return (f(i, j) * (1 - s) + f(i + 1, j) * s) * (1 - t) + (f(i, j + 1) * (1 - s) + f(i + 1, j + 1) * s) * t; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = (y * N + x) * 4, a = gr.map(q => at(q, x / N, y / N)); d[k] = 255 * (a[0] * .5 + a[1] * .25 + a[2] * .15 + a[3] * .1); d[k + 1] = 255 * (a[2] * .5 + a[3] * .5); d[k + 2] = 255 * R(); d[k + 3] = 255; }
  return d;
})(), 128, 128, THREE.RGBAFormat); noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.magFilter = THREE.LinearFilter; noise.minFilter = THREE.LinearMipmapLinearFilter; noise.generateMipmaps = true; noise.needsUpdate = true;
export { noise };

// One material per vehicle: same shader program, own state (team paint, soot, glowing metal, hologram while it lands).
/** where the light of the room does not reach: a map of the table (render.js) */
export const ROOM = { uLit: { value: null }, uLitBox: { value: new THREE.Vector4(0, 0, 1, 1) } };
export function vehicleMaterial(M, team) {
  const T = TEAM[team], m = new THREE.MeshStandardMaterial({ map: M.map, normalMap: M.normalMap, roughnessMap: M.rm, metalnessMap: M.rm, roughness: 1, metalness: 1, envMapIntensity: 1.0, shadowSide: THREE.DoubleSide }); if (M.meta.objN) m.normalMapType = THREE.ObjectSpaceNormalMap;
  const u = m.userData.u = { uBurn: { value: 0 }, uHeat: { value: 0 }, uTint: { value: new THREE.Vector3(...T.tint) }, uGlow: { value: new THREE.Vector3(...T.glow) }, uPower: { value: M.emissive ? 1 : 0 }, uNoise: { value: noise }, uDirt: { value: .35 }, uTime: { value: 0 }, uLow: { value: M.parts.turret ? 0 : -M.size[1] * .5 } };
  if (M.meta.armory) u.uTint.value.setScalar(1.08);
  // Aircraft and ships wear their own grey, clean, with seams and fasteners drawn
  // finer than any picture of the whole hull could hold them.
  const domain = EQUIPMENT[M.name]?.domain; u.uFine = { value: domain === 'air' ? 14 : domain === 'sea' ? 7 : 0 };
  if (domain === 'air') { u.uTint.value.set(...(team ? [1.0, 1.05, 1.1] : [.99, 1.16, 1.4])); u.uDirt.value = .05; }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, ROOM);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOb, vWo; varying float vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOb = position * length(modelMatrix[0].xyz); vOn = normal.y; vWo = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uFine; float gSeam, gPlate;
      float h1(float n){ return fract(sin(n * 91.345) * 47453.5453); }
      // Plates in rows, each row cut at its own places. x: the seam, y: the tone of the plate, z: its fasteners
      vec3 plates(vec2 p){
        float row = floor(p.y), len = 1. + 1.7 * h1(row + 3.), x = p.x / len + h1(row * 1.7), col = floor(x), id = h1(col * 7.3 + row * 13.1);
        vec2 d = vec2((.5 - abs(fract(x) - .5)) * len, .5 - abs(fract(p.y) - .5)); float w = max(fwidth(p.x), fwidth(p.y)), t = .006;
        float s = 1. - smoothstep(t, t + w * 1.2, min(d.x, d.y)); s *= min(1., t * 2.2 / max(w, 1e-4)) * (id < .3 ? .4 : 1.);
        vec2 r = vec2(fract(p.x * 11.) - .5, fract(p.y * 11.) - .5); float edge = step(d.y, .1) * step(.045, d.y), side = step(d.x, .1) * step(.045, d.x);
        float dot1 = edge * (1. - smoothstep(.13, .13 + w * 11., length(vec2(r.x, (d.y - .073) * 11.)))), dot2 = side * (1. - smoothstep(.13, .13 + w * 11., length(vec2((d.x - .073) * 11., r.y))));
        return vec3(s, id - .5, max(dot1, dot2) * smoothstep(.055, .02, w));
      }
      uniform float uBurn, uHeat, uPower, uDirt, uTime; uniform vec3 uTint, uGlow; uniform sampler2D uNoise;
      float gBurn; float gN; varying vec3 vOb, vWo; varying float vOn; uniform float uLow; uniform sampler2D uLit; uniform vec4 uLitBox;`)
      // in the shade of a real thing the room's main light is gone
      .replace('#include <lights_fragment_begin>', 'float gLit = mix(texture2D(uLit, (vWo.xz - uLitBox.xy) / uLitBox.zw).r, 1., smoothstep(.5, 2., vWo.y));\n' + THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= gLit;'))
      .replace('#include <map_fragment>', `#include <map_fragment>
        gN = texture2D(uNoise, vOb.xz * .8 + vOb.y * .55).r * .6 + texture2D(uNoise, vOb.zy * 2.6 + vOb.x * .7).r * .4;
        diffuseColor.rgb *= uTint;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.30, .245, .18), uDirt * smoothstep(.5, .75, gN) * .55);
        gSeam = 0.; gPlate = 0.;
        if (uFine > 0.) {
          vec3 f = mix(plates(vOb.xy * uFine + 5.), plates(vOb.xz * uFine), smoothstep(.35, .6, abs(vOn)));
          gSeam = f.x; gPlate = f.y; diffuseColor.rgb *= (1. + .11 * f.y) * (1. - .42 * f.x) * (1. - .16 * f.z);
          // Streaks along the air flow, where fuel and heat have passed.
          diffuseColor.rgb *= 1. - .12 * smoothstep(.45, .8, texture2D(uNoise, vec2(vOb.x * .35, vOb.z * 5. + vOb.y * 4.)).g);
        }
        if (!gl_FrontFacing) diffuseColor.rgb = vec3(.035, .032, .03);      // where a plate is gone you look into the dark inside
        gBurn = smoothstep(0., .45, uBurn * 1.45 - gN);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.012, .011, .010), vec3(.11, .085, .07), smoothstep(.45, .8, gN) * .8), gBurn);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(max(roughnessFactor, .48), .94, max(gBurn, uDirt * .25 * smoothstep(.5, .75, gN))); roughnessFactor = clamp(roughnessFactor + gPlate * .14 * step(.001, uFine), .2, 1.);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = metalnessFactor * (1. - gBurn * .85) * .6;')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        float occ = mix(.30, 1., smoothstep(uLow - .03, uLow + .24, vOb.y + .11 * vOn)) * mix(.72, 1., smoothstep(-.6, .75, vOn)); reflectedLight.indirectDiffuse *= occ; reflectedLight.indirectSpecular *= occ * occ;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #ifdef USE_ROUGHNESSMAP
        float em = smoothstep(.34, .85, texture2D(roughnessMap, vRoughnessMapUv).r); totalEmissiveRadiance += uGlow * em * uPower * (1. - gBurn) * 5.5;
        #endif
        float crack = smoothstep(.030, .004, abs(gN - .47)); float hot = uHeat * uHeat * (smoothstep(.44, .26, gN) * .8 + crack * .55);
        totalEmissiveRadiance += vec3(1.9, .30, .018) * hot * hot * 1.5;`);
  };
  m.customProgramCacheKey = () => 'vehicle'; return m;
}

/** the anti-aircraft tank: its thin barrels go, a rotary gun with six barrels comes in the place of each pair. They turn: v.minis */
let six = null; const steel = new THREE.MeshStandardMaterial({ color: '#2b2c2b', roughness: .42, metalness: .75 });
function rotary(v, M) {
  const P = M.parts.gun, g = P.g, p = g.attributes.position, e = P.ext, X = .185 / e; if (!M.minis) {
    const C = [[0, 0, 0], [0, 0, 0]], keep = []; for (let i = 0; i < p.count; i++) if (p.getX(i) * e > .25) { const c = C[p.getZ(i) > 0 ? 1 : 0]; c[0] += p.getY(i) * e; c[1] += p.getZ(i) * e; c[2]++; }
    const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) if (Math.max(p.getX(ix[i]), p.getX(ix[i + 1]), p.getX(ix[i + 2])) < X || Math.min(p.getX(ix[i]), p.getX(ix[i + 1]), p.getX(ix[i + 2])) < .02 / e) keep.push(ix[i], ix[i + 1], ix[i + 2]); g.setIndex(new THREE.BufferAttribute(new ix.constructor(keep), 1)); M.minis = C.map(c => [c[0] / c[2], c[1] / c[2]]);
  }
  if (!six) {
    const rod = (a, b, r, R, k, n) => { const L = [], w = (i, x) => { const q = i / n * 6.2832; return new THREE.CylinderGeometry(r, r, b - a, k).rotateZ(-Math.PI / 2).translate((a + b) / 2, Math.cos(q) * R, Math.sin(q) * R); }; for (let i = 0; i < n; i++) L.push(w(i)); return L; };
    const all = [...rod(0, .255, .0076, .0178, 7, 6), ...rod(-.012, .035, .0305, 0, 14, 1), ...rod(.118, .130, .0285, 0, 14, 1), ...rod(.226, .238, .0275, 0, 14, 1), ...rod(.03, .20, .008, 0, 6, 1)], N = all.reduce((s, q) => s + q.attributes.position.count, 0), h = new THREE.BufferGeometry(), I = []; let o = 0; const A = { position: new Float32Array(N * 3), normal: new Float32Array(N * 3) };
    for (const q of all) { for (const k in A) A[k].set(q.attributes[k].array, o * 3); for (const i of q.index.array) I.push(i + o); o += q.attributes.position.count; } for (const k in A) h.setAttribute(k, new THREE.BufferAttribute(A[k], 3)); h.setIndex(I); six = h;
  }
  v.minis = M.minis.map(([y, z]) => { const m = new THREE.Mesh(six, steel); m.position.set(.158, y, z); m.castShadow = m.receiveShadow = true; v.gun.add(m); return m; });
}
const DISC = new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2);
/** turning blades drawn one by one jump from picture to picture (a strobe): only the hub keeps its shape, the blades become a disc. R: how far the blades reach */
function hub(P, fan) {
  if (P.blades) return P.blades; const g = P.g, p = g.attributes.position, ix = g.index.array, d = i => fan ? Math.hypot(p.getX(i), p.getY(i)) : Math.hypot(p.getX(i), p.getZ(i)); let R = 0; for (let i = 0; i < p.count; i++) R = Math.max(R, d(i));
  const keep = []; for (let i = 0; i < ix.length; i += 3) if (Math.max(d(ix[i]), d(ix[i + 1]), d(ix[i + 2])) < R * .13) keep.push(ix[i], ix[i + 1], ix[i + 2]); g.setIndex(new THREE.BufferAttribute(new ix.constructor(keep), 1)); return P.blades = { R: R * P.ext, y: (g.boundingBox.max.y + g.boundingBox.min.y) / 2 * P.ext };
}
/** the veil of a rotor. As much of the sky as the blades cover at each distance from the hub, their light tips as a fine ring, the light of the lamp on it, and a slow uneven shimmer */
const veil = (t, big) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t, big: { value: big } }, vertexShader: 'varying vec2 p; varying vec3 n, e; void main(){ p = position.xz; vec4 w = modelMatrix * vec4(position, 1.); n = normalize(mat3(modelMatrix) * vec3(0., 1., 0.)); e = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `varying vec2 p; varying vec3 n, e; uniform float t, big; void main(){
  float r = length(p), a = atan(p.y, p.x), w = fwidth(r), edge = smoothstep(1., 1. - max(.012, w * 1.5), r); vec3 N = normalize(n), E = normalize(e); float f = abs(dot(N, E));
  float cover = min(.62, .105 / max(r, .05) + .05) * mix(1.5, 1.25, big) / mix(1., max(f, .22), .55), wave = 1. + .20 * sin(a * 2. + t * 2.3) * sin(a - t * 1.1 + 1.) * smoothstep(.1, .5, r), tip = smoothstep(.945, .965, r) * smoothstep(1., .985, r);
  float glint = pow(max(0., dot(reflect(-E, N * sign(dot(N, E))), normalize(vec3(-.45, .85, .28)))), 7.); vec3 c = mix(vec3(.045, .047, .05), vec3(.72, .70, .64), clamp(glint * .6 + tip * .6 * big, 0., 1.));
  gl_FragColor = vec4(c, clamp((cover * wave + tip * .16 * big + glint * .14) * edge * smoothstep(.05, .13, r), 0., .62)); }` });
export function buildVehicle(M, team) {
  const mat = vehicleMaterial(M, team), root = new THREE.Group(), body = new THREE.Group(); root.add(body); if (M.k) body.scale.setScalar(M.k);
  const add = (k, parent, rel) => { const P = M.parts[k]; if (!P) return null; const n = new THREE.Group(), me = new THREE.Mesh(P.g, mat); me.scale.setScalar(P.ext); me.castShadow = true; me.receiveShadow = true; n.add(me); n.position.set(P.pivot[0] - rel[0], P.pivot[1] - rel[1], P.pivot[2] - rel[2]); parent.add(n); return n; };
  const v = { root, body, mat, u: mat.userData.u, M, parts: {} }; v.parts.hull = add('hull', body, [0, 0, 0]);
  if (M.parts.turret) { v.turret = v.parts.turret = add('turret', body, [0, 0, 0]); if (M.parts.gun) v.gun = v.parts.gun = add('gun', v.turret, M.parts.turret.pivot); if (v.gun) v.gunX = v.gun.position.x; if (v.gun && M.name === 'flak') rotary(v, M); }
  if (M.parts.thigh0) v.legs = [0, 1].map(i => { const p = k => M.parts[k + i].pivot, t = v.parts['thigh' + i] = add('thigh' + i, body, [0, 0, 0]), s = v.parts['shin' + i] = add('shin' + i, t, p('thigh')), f = v.parts['foot' + i] = add('foot' + i, s, p('shin')), H = p('thigh'), K = p('shin'), A = p('foot'), a = [K[0] - H[0], K[1] - H[1]], b = [A[0] - K[0], A[1] - K[1]]; return { t, s, f, H, A, L1: Math.hypot(...a), L2: Math.hypot(...b), a1: Math.atan2(a[1], a[0]), a2: Math.atan2(b[1], b[0]), up: 0 }; });
  for (const k of ['mg0', 'mg1']) if (M.parts[k] && v.turret) { const g = v.parts[k] = add(k, v.turret, M.parts.turret.pivot); g.rotation.order = 'YZX'; } if (M.parts.barrel) v.barrel = v.parts.barrel = add('barrel', body, [0, 0, 0]);
  v.spin = []; for (const k of Object.keys(M.parts)) if (/^(rot|wheel|fan)/.test(k)) { const n = v.parts[k] = add(k, body, [0, 0, 0]); n.userData.kind = k.startsWith('rot') ? 'rot' : k.startsWith('fan') ? 'fan' : 'wheel'; n.userData.r = Math.max(.05, M.parts[k].pivot[1]); v.spin.push(n); }
  if (M.name === 'jet' || M.name === 'warthog' || M.name === 'gj11' || v.spin.some(s => s.userData.kind === 'rot')) root.traverse(o => { o.castShadow = false; });   // too high above the table for a sharp shadow: a soft patch is drawn instead
  if (v.spin.some(s => s.userData.kind === 'rot')) {                          // blurred blades
    const big = M.name === 'heli' ? 1 : 0, bm = veil(v.u.uTime, big);
    for (const s of v.spin) { const kind = s.userData.kind; if (kind === 'wheel') continue; const fan = kind === 'fan', B = hub(M.parts[Object.keys(v.parts).find(k => v.parts[k] === s)], fan), d = new THREE.Mesh(DISC, bm); d.scale.setScalar(B.R); if (fan) { d.rotation.x = Math.PI / 2; d.userData.fan = 1; } else d.position.y = B.y; body.add(d); d.position.add(s.position); d.renderOrder = 4; v.discs = (v.discs || []).concat(d); }
  }
  return v;
}

// Splits a part into n chunks along random planes, once per model and kind; the index is regrouped, the vertices are shared.
const chunkCache = new Map();
export function chunks(M, part, n, seed = 1) {
  const key = M.name + part + n + '_' + seed; if (chunkCache.has(key)) return chunkCache.get(key);
  const P = M.parts[part], g = P.g, pos = g.attributes.position, ix = g.index.array, bb = g.boundingBox, sz = bb.getSize(new THREE.Vector3()); let s = seed * 9301 + 49297; const R = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  const C = Array.from({ length: n }, (_, i) => [bb.min.x + sz.x * (i + .2 + .6 * R()) / n, bb.min.y + sz.y * R(), bb.min.z + sz.z * (.15 + .7 * R())]), out = C.map(() => []);
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i], b = ix[i + 1], c = ix[i + 2], x = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3, y = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3, z = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3; let q = 0, d = 1e9;
    C.forEach((p, k) => { const e = (x - p[0]) ** 2 + (y - p[1]) ** 2 * 1.4 + (z - p[2]) ** 2 + Math.sin(x * 31 + y * 17 + z * 23 + k) * .012; if (e < d) { d = e; q = k; } }); out[q].push(a, b, c);
  }
  const res = out.filter(o => o.length > 60).map(o => {
    const h = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) h.setAttribute(k, g.attributes[k]); h.setIndex(new THREE.BufferAttribute(pos.count > 65535 ? new Uint32Array(o) : new Uint16Array(o), 1));
    const b = new THREE.Box3(), v = new THREE.Vector3(); for (const i of o) b.expandByPoint(v.fromBufferAttribute(pos, i)); h.boundingBox = b; h.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); return { g: h, ext: P.ext, center: b.getCenter(new THREE.Vector3()).multiplyScalar(P.ext), half: b.getSize(new THREE.Vector3()).multiplyScalar(P.ext / 2) };
  });
  chunkCache.set(key, res); return res;
}

// Plates a hit can tear off: small patches of the outer skin, spread over the part; found once per model.
const shardCache = new Map();
export function shards(M, part, n = 12) {
  const key = M.name + part; if (shardCache.has(key)) return shardCache.get(key); const P = M.parts[part], g = P.g, pos = g.attributes.position, ix = g.index.array, N = ix.length / 3, e = P.ext, C = new Float32Array(N * 3), D = new Float32Array(N * 3), bb = g.boundingBox, lo = bb.min.y * e, H = (bb.max.y - bb.min.y) * e, big = Math.max(...M.size) * .5, X = [];
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], n1 = new THREE.Vector3(), n2 = new THREE.Vector3(); for (let t = 0; t < N; t++) { for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, ix[t * 3 + k]).multiplyScalar(e); n1.subVectors(v[1], v[0]); n2.subVectors(v[2], v[0]); n1.cross(n2); const a = n1.length(); n1.divideScalar(a || 1); for (let k = 0; k < 3; k++) { C[t * 3 + k] = (v[0].getComponent(k) + v[1].getComponent(k) + v[2].getComponent(k)) / 3; D[t * 3 + k] = n1.getComponent(k); } if (a > 1e-5 && C[t * 3 + 1] > lo + H * .3 && n1.y > -.3) X.push(t); }
  const S = [], far = new Float32Array(X.length).fill(9); let q = X[X.length * .37 | 0]; for (let i = 0; i < n && q != null; i++) { S.push(q); let b = -1; X.forEach((t, k) => { far[k] = Math.min(far[k], Math.hypot(C[t * 3] - C[q * 3], C[t * 3 + 1] - C[q * 3 + 1], C[t * 3 + 2] - C[q * 3 + 2])); if (b < 0 || far[k] > far[b]) b = k; }); q = X[b]; }
  const used = new Uint8Array(N), out = S.map((s, i) => { const R = big * (.17 + .07 * ((i * 7) % 5) / 4), T = []; for (let t = 0; t < N; t++) { if (used[t]) continue; const x = C[t * 3] - C[s * 3], y = C[t * 3 + 1] - C[s * 3 + 1], z = C[t * 3 + 2] - C[s * 3 + 2], d = Math.hypot(x, y, z); if (d > R * (.8 + .3 * Math.sin(x * 61 + z * 47 + y * 83 + i))) continue; if (D[t * 3] * D[s * 3] + D[t * 3 + 1] * D[s * 3 + 1] + D[t * 3 + 2] * D[s * 3 + 2] < -.1) continue; used[t] = 1; T.push(t); }
    if (T.length < 6) return null; const h = new THREE.BufferGeometry(), I = new (pos.count > 65535 ? Uint32Array : Uint16Array)(T.length * 3), b = new THREE.Box3(); for (const k of ['position', 'normal', 'uv']) h.setAttribute(k, g.attributes[k]); T.forEach((t, k) => { for (let c = 0; c < 3; c++) { I[k * 3 + c] = ix[t * 3 + c]; b.expandByPoint(v[0].fromBufferAttribute(pos, ix[t * 3 + c])); } }); h.setIndex(new THREE.BufferAttribute(I, 1)); h.boundingBox = b; h.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); return { g: h, ext: e, center: b.getCenter(new THREE.Vector3()).multiplyScalar(e), half: b.getSize(new THREE.Vector3()).multiplyScalar(e / 2).max(new THREE.Vector3(.012, .012, .012)) }; }).filter(Boolean);
  shardCache.set(key, out); return out;
}
/** a shape without the plates that are gone */
export function without(g, gone) {
  const off = new Set(), ix = g.index.array; for (const s of gone) { const a = s.g.index.array; for (let i = 0; i < a.length; i += 3) off.add(a[i] * 1e6 + a[i + 1]); } const I = new ix.constructor(ix.length); let n = 0; for (let i = 0; i < ix.length; i += 3) if (!off.has(ix[i] * 1e6 + ix[i + 1])) { I[n++] = ix[i]; I[n++] = ix[i + 1]; I[n++] = ix[i + 2]; }
  const h = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) h.setAttribute(k, g.attributes[k]); h.setIndex(new THREE.BufferAttribute(I.slice(0, n), 1)); h.boundingBox = g.boundingBox; h.boundingSphere = g.boundingSphere; return h;
}
/** throws away such a shape, not the points it shares with the others */
export const drop = g => { for (const k of Object.keys(g.attributes)) g.deleteAttribute(k); g.dispose(); };

/** a vehicle nobody needs now leaves the graphics memory; it is fetched again when it is needed */
export function forget(lib, n) {
  const M = lib[n]; if (!M) return; for (const t of [M.map, M.normalMap, M.rm]) t.dispose(); for (const c of [chunkCache, shardCache, wreckCache]) for (const [k, v] of c) if (k.startsWith(n)) { for (const q of Array.isArray(v) ? v : [v]) q?.g?.dispose(); c.delete(k); } for (const p of Object.values(M.parts)) p.g.dispose(); delete lib[n];
}

// The burnt-out hull: most of the chunks stay together as the wreck, a few are torn away and fly.
const wreckCache = new Map();
export function wreck(M, seed) {
  const key = M.name + seed; if (wreckCache.has(key)) return wreckCache.get(key);
  const all = chunks(M, 'hull', 9, seed), vol = c => c.half.x * c.half.y * c.half.z, by = [...all].sort((a, b) => (b.center.y + b.half.y * .5) - (a.center.y + a.half.y * .5)), big = [...all].sort((a, b) => vol(b) - vol(a)).slice(0, 2);
  const fly = by.filter(c => !big.includes(c)).slice(0, Math.min(3, all.length - 3)), keep = all.filter(c => !fly.includes(c)), g = new THREE.BufferGeometry(), P = M.parts.hull; for (const k of Object.keys(P.g.attributes)) g.setAttribute(k, P.g.attributes[k]);
  let n = 0; for (const c of keep) n += c.g.index.count; const ix = new (P.g.attributes.position.count > 65535 ? Uint32Array : Uint16Array)(n); n = 0; for (const c of keep) { ix.set(c.g.index.array, n); n += c.g.index.count; } g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingBox = P.g.boundingBox; g.boundingSphere = P.g.boundingSphere;
  const r = { g, ext: P.ext, fly }; wreckCache.set(key, r); return r;
}
