// A place for devices without a camera: the same interface as ar.js, but the "camera picture" is a real room with a table, a worktop, a shelf or a piece of land in it.
// The places are made by make/places: a path tracer finds the light, pack.py writes the files. near = the field and what stands on it, each point with the light it throws; far = the room,
// drawn small and out of focus as a lens does it; env = what mirrors. The game adds the mirroring and then lays the curve of a film over all of it.
import { AGX } from './curve.js';
import * as THREE from 'three';

const V3 = THREE.Vector3, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// The photographs hold about a quarter of a millimetre. From the seat of a
// tank that is coarse, so fibres and pores too fine for them are laid over
// the first hand's breadth in front of the eye.
const CLOSE=`
{ float reach=1.-smoothstep(.07,.42,length(vViewPosition));
  if(reach>.01) {
    vec3 face=abs(normalize(cross(dFdx(vAt),dFdy(vAt))));
    vec2 at=face.y>.6?vAt.xz:face.x>face.z?vAt.zy:vAt.xy;
    float fibre=.7*texture2D(uFleck,at.yx*vec2(61.,53.)).g-.35;
    // Fibres run along a flat top. A toy or a cup only has its pores.
    float top=smoothstep(.9,.985,face.y);
    fibre=fibre*(.22+.78*top)+top*(texture2D(uFleck,at*vec2(9.,47.)).r-.5);
    totalEmissiveRadiance*=1.+reach*.62*fibre;
  } }`;
let flecks;
function fleck() {
  if(flecks)return flecks;
  const N=256,D=new Uint8Array(N*N*4),F=[0,1].map(()=>new Float32Array(N*N));
  let seed=40503;const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  for(const f of F)for(const [cells,k] of [[8,.5],[32,.7],[64,.8],[128,.75]]) {
    const G=Float32Array.from({length:cells*cells},rand),at=(x,y)=>G[(y%cells)*cells+x%cells];
    for(let j=0;j<N;j++)for(let i=0;i<N;i++) {
      const x=i*cells/N,y=j*cells/N,a=x|0,b=y|0,u=x-a,v=y-b;
      f[j*N+i]+=k*((at(a,b)*(1-u)+at(a+1,b)*u)*(1-v)+(at(a,b+1)*(1-u)+at(a+1,b+1)*u)*v-.5);
    }
  }
  for(let i=0;i<N*N;i++){for(const c of [0,1])D[4*i+c]=Math.max(0,Math.min(255,127.5+150*F[c][i]));D[4*i+3]=255;}
  flecks=new THREE.DataTexture(D,N,N);flecks.wrapS=flecks.wrapT=THREE.RepeatWrapping;
  flecks.magFilter=THREE.LinearFilter;flecks.minFilter=THREE.LinearMipmapLinearFilter;flecks.generateMipmaps=true;flecks.anisotropy=4;flecks.needsUpdate=true;
  return flecks;
}
export async function createDemo({ renderer, base, table = 'table', onStatus = () => { } }) {
  const r = renderer, dir = `${base}tables/${table}/`, L = new THREE.TextureLoader(), small = Math.min(screen.width, screen.height) < 600, any = Math.min(8, r.capabilities.getMaxAnisotropy()), ok = (q) => { if (!q.ok) throw new Error('table ' + q.status); return q; };
  const load = async (f, colour, from = dir) => { const t = await L.loadAsync(from + f + '.webp'); t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; };
  // a table may be laid anew: it then has a base, whose room, light and remaining things it uses, and brings only its own board and what now stands on it (add)
  // Fetch the room and images as soon as the small index resolves. Do not
  // serialize these requests behind the download and decompression of the mesh.
  const index = d => fetch(d + 'table.json').then(q => ok(q).json());
  const shape = d => fetch(d + 'shape.bin').then(ok);
  const mesh = async (meta, response) => [meta, await (meta.compression === 'gzip'
    ? new Response(response.body.pipeThrough(new DecompressionStream('gzip')))
    : response).arrayBuffer()];
  const pics = d => Promise.all([load(small ? 'near-s' : 'near', 1, d), load('gloss', 0, d), load('metal', 1, d)]);
  const [meta, response] = await Promise.all([index(dir), shape(dir)]);
  const base0 = meta.base ? `${base}tables/${meta.base}/` : '', home = base0 || dir;
  const [mine, roomData, [near, gloss, metal], own, far, sky, grain] = await Promise.all([
    mesh(meta, response), base0 ? Promise.all([index(home), shape(home)]).then(args => mesh(...args)) : null,
    pics(home), base0 ? pics(dir) : null, load('far', 1, home), light(home + 'env.webp'),
    meta.grain ? load('grain', 0, home) : null
  ]);
  const old = roomData || mine, J = base0 ? { ...meta, far: old[0].far } : meta;
  if (grain) { grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.anisotropy = any; } near.anisotropy = any; gloss.anisotropy = 4; if (own) { own[0].anisotropy = any; own[1].anisotropy = 4; }
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(56, 1, .03, 40), rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const pm = new THREE.PMREMGenerator(r), envT = pm.fromEquirectangular(sky), env = envT.texture; pm.dispose(); scene.environment = env;
  const part = (k) => { const [q, buf] = J.tab[k] ? mine : old, [at, n, t] = q.tab[k]; return new ({ '<i2': Int16Array, '|i1': Int8Array, '<u2': Uint16Array, '<u4': Uint32Array, '|u1': Uint8Array })[t](buf, at, n); }, solid = (k) => { const g = new THREE.BufferGeometry(), n = J[k].n, i = part(k + 'i'); g.setAttribute('position', new THREE.BufferAttribute(part(k + 'p'), 4, true)); g.setAttribute('normal', new THREE.BufferAttribute(part(k + 'n'), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(part(k + 'u'), 2, true)); g.setIndex(new THREE.BufferAttribute(n > 65535 ? i : Uint16Array.from(i), 1)); g.computeBoundingSphere(); return g; }, H = J.hold.toFixed(2);

  // the room: drawn small, then every point of light spread to a disc, as behind a lens that looks at the table. What stands between the eye and the table is cut away
  const back = new THREE.Scene(), eye2 = new THREE.PerspectiveCamera(), dim = [0, 1].map(i => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: !i, generateMipmaps: !i, minFilter: i ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter })), sheet = new THREE.Scene(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.PlaneGeometry(2, 2);
  const room = new THREE.Mesh(solid('far'), new THREE.ShaderMaterial({ uniforms: { t: { value: far }, cut: { value: 0 } }, vertexShader: 'varying vec2 u; varying vec2 q; void main() { u = uv; vec4 w = modelMatrix * vec4(position, 1.); gl_Position = projectionMatrix * viewMatrix * w; q = vec2(gl_Position.w, w.y); }', fragmentShader: `varying vec2 u; varying vec2 q; uniform sampler2D t; uniform float cut; void main() { if (q.x < cut && q.y > .01) discard; gl_FragColor = vec4(texture2D(t, u).rgb * ${H}, 1.); }` })); room.scale.setScalar(J.far.size); room.frustumCulled = false;
  const air = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: sky } }, vertexShader: 'varying vec3 v; void main() { v = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.); gl_Position.z = gl_Position.w * .99999; }', fragmentShader: 'varying vec3 v; uniform sampler2D t; void main() { vec3 d = normalize(v); gl_FragColor = vec4(textureLod(t, vec2(atan(d.z, d.x) * .15915494 + .5, asin(clamp(d.y, -1., 1.)) * .31830989 + .5), 0.).rgb, 1.); }' })); air.frustumCulled = false; air.renderOrder = -1; back.add(air, room);
  const lens = new THREE.Mesh(quad, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, k: { value: new THREE.Vector2() }, m: { value: 0 } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 u; uniform sampler2D t; uniform vec2 k; uniform float m; void main() { vec3 s = vec3(0.); float w = 0.; for (int i = 0; i < 40; i++) { float a = float(i) * 2.39996323, r = sqrt((float(i) + .5) / 40.); vec3 c = min(textureLod(t, u + vec2(cos(a), sin(a)) * r * k, m).rgb, 9.); s += c; w += 1.; } gl_FragColor = vec4(s / w, 1.); }' })); lens.frustumCulled = false; sheet.add(lens);
  const behind = new THREE.Mesh(quad, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: dim[1].texture } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: `varying vec2 u; uniform sampler2D t; ${AGX} void main() { gl_FragColor = vec4(agx(texture2D(t, u).rgb), 1.); }` })); behind.frustumCulled = false; behind.renderOrder = -10; scene.add(behind);

  // the field and what stands on it: its light is in its picture (as far as `hold` times white), what mirrors comes on top where nothing stands before it, then the curve
  // a fight on the floor of the room: towards the edge of the sharp part everything goes over into the room out of focus
  const size = new THREE.Vector2(4, 4), E = J.edge, over = E ? `\nfloat gone = 1. - smoothstep(0., ${E[2].toFixed(2)}, min(${E[0].toFixed(2)} - abs(vAt.x), ${E[1].toFixed(2)} - vAt.z)) * smoothstep(${E[3].toFixed(2)}, ${(E[3] - .25).toFixed(2)}, vAt.y); if (gone > 0.) outgoingLight = mix(outgoingLight, agx(texture2D(uBack, gl_FragCoord.xy / uSize).rgb), gone);` : '';
  const near2 = J.grain && grain ? `${J.relief ? '' : 'if (abs(vAt.y) < .006) '}totalEmissiveRadiance *= 1. + (texture2D(uGrain, vAt.xz * ${(.5 / J.grain[3]).toFixed(3)}).r - .5) * ${(J.grain[4] * 2).toFixed(2)};` : ''; const near0 = near, gloss0 = gloss, metal0 = metal, G = solid('near'), T = J.near, shade = (o, leaf, [near, gloss, metal] = [near0, gloss0, metal0]) => { const m = new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#fff', map: metal, emissiveMap: near, roughnessMap: gloss, metalnessMap: gloss, roughness: 1, metalness: 1, side: THREE.DoubleSide, ...o }); m.onBeforeCompile = s => { const put = (a, b) => { if (!s.fragmentShader.includes(`#include <${a}>`)) console.error('place shader: ' + a); s.fragmentShader = s.fragmentShader.replace(`#include <${a}>`, b); };
    put('common', '#include <common>\nvarying vec3 vAt; uniform sampler2D uGrain, uBack, uFleck; uniform vec2 uSize;\n' + AGX); s.uniforms.uGrain = { value: grain }; s.uniforms.uBack = { value: dim[1].texture }; s.uniforms.uSize = { value: size }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.)).xyz;'); put('emissivemap_fragment', `#include <emissivemap_fragment>\n${leaf ? '' : near2 + CLOSE}`); s.uniforms.uFleck = { value: fleck() }; put('roughnessmap_fragment', `vec3 gl3 = texture2D(roughnessMap, vRoughnessMapUv).rgb; ${leaf ? 'if (gl3.b < .1) discard;' : ''} float roughnessFactor = clamp(gl3.g, .06, 1.);`); // the mirror picture was taken from over the field; what looks down from a cup or a kettle sees the field right beside it, not the floor behind the table
    const ibl = THREE.ShaderChunk.envmap_physical_pars_fragment, turn = 'reflectVec = inverseTransformDirection( reflectVec, viewMatrix );'; if (!ibl.includes(turn)) console.error('place shader: mirror'); put('envmap_physical_pars_fragment', ibl.replace(turn, turn + `\nif (reflectVec.y < -.01) { vec3 q = vAt - reflectVec * (vAt.y / reflectVec.y); float w = smoothstep(${(TW * .5 + .12).toFixed(2)}, ${(TW * .5).toFixed(2)}, abs(q.x)) * smoothstep(${(TD * .5 + .1).toFixed(2)}, ${(TD * .5).toFixed(2)}, abs(q.z)); reflectVec = normalize(mix(reflectVec, normalize(q - vec3(0., .7, 0.)), w)); }`));
    put('metalnessmap_fragment', 'float metalnessFactor = clamp((gl3.b - .2) * 1.25, 0., 1.);');
    put('opaque_fragment', `outgoingLight = agx(${leaf ? '1.45 * ' : 'gl_FrontFacing ? '}totalEmissiveRadiance * ${H} + totalSpecular * gl3.r * mix(gl3.r, 1., metalnessFactor)${leaf ? '' : ` : totalEmissiveRadiance * ${H} * .3`});${over}\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => 'place' + !!leaf + [J.hold, J.relief, J.grain, E]; return m; };
  // 2 of the three: a wall right behind the field, which does not stand in the way of an eye behind it
  const way = (T.way || 0) * 3, cut = (T.tris - T.leaf) * 3 - way; G.addGroup(0, cut, 0); if (way) G.addGroup(cut, way, 2); if (T.leaf) G.addGroup(cut + way, T.leaf * 3, 1); const set = new THREE.Mesh(G, [shade({}), shade({}, true), shade({ side: THREE.FrontSide })]); set.scale.setScalar(T.size); set.frustumCulled = false; scene.add(set);
  const more = own && solid('add'); if (more) { const m = new THREE.Mesh(more, shade({}, false, own)); m.scale.setScalar(J.add.size); m.frustumCulled = false; scene.add(m); }
  // bottles and lids one sees through: only what they mirror and a little of their tint, the far side first
  if (own && J.clear?.n) {
    const g = new THREE.BufferGeometry(), i = part('cleari'); g.setAttribute('position', new THREE.BufferAttribute(part('clearp'), 4, true)); g.setAttribute('normal', new THREE.BufferAttribute(part('clearn'), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(part('clearc'), 4, true)); g.setIndex(new THREE.BufferAttribute(J.clear.n > 65535 ? i : Uint16Array.from(i), 1));
    for (const side of [THREE.BackSide, THREE.FrontSide]) {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: .05, metalness: 0, side });
      m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + AGX).replace('#include <opaque_fragment>', `float rim = pow(1. - abs(dot(normalize(normal), normalize(vViewPosition))), 2.5); vec3 mir = totalSpecular * (1. + 3. * rim); float hid = clamp(diffuseColor.a + rim * .42 + dot(mir, vec3(.33)) * .8, 0., .96); outgoingLight = agx((diffuseColor.rgb * ${side === THREE.BackSide ? '.35' : '.55'} * (diffuseColor.a + rim * .42) + mir) / hid); diffuseColor.a = hid;\n#include <opaque_fragment>`); };
      const o = new THREE.Mesh(g, m); o.scale.setScalar(J.add.size); o.frustumCulled = false; o.renderOrder = side === THREE.BackSide ? 1 : 2; scene.add(o);
    }
  }

  const [nx, nz, cell] = J.field, TW = nx * cell, TD = nz * cell, deep = part('h'), mask = Uint8Array.from(part('on'));
  const surface = { cell, nx, nz, table, origin: [-TW / 2 + cell / 2, -TD / 2 + cell / 2], height: Float32Array.from(deep, v => v / 10000), mask, confidence: new Float32Array(nx * nz).fill(1), unitsPerMetre: 1, trench: J.trench, relief: J.relief, toWorld: new THREE.Matrix4().toArray(), light: { dir: J.dir, key: Math.min(.5, Math.max(...J.sun) / (Math.max(...J.sun) + Math.max(...J.sky)) * .72), sun: J.sun, sky: J.sky } }; {
    const own = (g, q, tris) => { const p = g.attributes.position.array, n = g.attributes.normal.array, P = new Float32Array(q.n * 3), N = new Float32Array(q.n * 3); for (let i = 0; i < q.n; i++) for (let k = 0; k < 3; k++) { P[i * 3 + k] = p[i * 4 + k] / 32767 * q.size; N[i * 3 + k] = n[i * 4 + k] / 127; } return { P, N, I: g.index.array.subarray(0, tris * 3) }; };
    surface.real = own(G, T, J.relief ? T.tris - T.leaf - T.way : T.hi);
    if (more) { const a = surface.real, b = own(more, J.add, J.add.tris), join = (T, x, y) => { const o = new T(x.length + y.length); o.set(x); o.set(y, x.length); return o; }; surface.real = { P: join(Float32Array, a.P, b.P), N: join(Float32Array, a.N, b.N), I: join(Uint32Array, a.I, b.I) }; for (let i = a.I.length; i < surface.real.I.length; i++) surface.real.I[i] += T.n; }
  }

  function blur(orb,eye,W,HH) {
    const d = cam.position.distanceTo(eye.set(orb.x, .01, orb.z)), k = clamp(.0125 / Math.max(.35, d) * (W < HH ? .8 : 1) / Math.tan(cam.fov * Math.PI / 360), .008, .06); eye2.copy(cam, false); eye2.near = J.edge ? .05 : Math.max(.05, d - .8); room.material.uniforms.cut.value = J.edge ? d - .8 : 0; eye2.far = 60; eye2.updateProjectionMatrix(); eye2.updateMatrixWorld();
    r.setRenderTarget(dim[0]); r.render(back, eye2); lens.material.uniforms.t.value = dim[0].texture; lens.material.uniforms.k.value.set(k / cam.aspect, k); lens.material.uniforms.m.value = Math.max(0, Math.log2(k * dim[0].height * 1.77 / 6.3) + .7); r.setRenderTarget(dim[1]); r.render(sheet, flat);
  }

  return drive({ r, J, cam, scene, surface, rt, envT, table, onStatus, blur,
    resize(w,h) { const q = Math.min(1, 460 / Math.min(w, h)); for (const t of dim) t.setSize(Math.max(4, Math.round(w * q)), Math.max(4, Math.round(h * q))); size.set(w,h); },
    dispose() { grain?.dispose(); for (const t of [near, gloss, metal, ...own || [], far, sky, ...dim]) t.dispose(); for (const q of [scene, back, sheet]) q.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) m?.dispose(); }); }
  });
}

export async function createCustomDemo({ renderer: r, base, record, table }) {
  const { scene, surface, dispose } = table.startsWith('photo-')
    ? await (await import('./photo-field.js')).photoScene(record)
    : await (await import('./rooms.js')).roomScene(table);
  const sky = await light(base + 'tables/table/env.webp');
  const pm = new THREE.PMREMGenerator(r); let envT = pm.fromEquirectangular(sky);
  sky.dispose();
  let studio = null;
  if (surface.domain) {
    // The room is lit by the desk's panorama. Whatever drives, sails or flies
    // in it mirrors the room itself: its window, walls and furniture.
    scene.environment = envT.texture; studio = envT;
    const wet = surface.domain === 'sea', tone = r.toneMapping;
    r.toneMapping = THREE.NoToneMapping;
    scene.userData.prepare(r);
    envT = pm.fromScene(scene, 0, .003, 40, { size: 128, position: new THREE.Vector3(0, surface.roomUnit * (wet ? 4 : 1), 0) });
    r.toneMapping = tone;
    scene.userData.mirrors(envT.texture);
  }
  pm.dispose();
  const cam = new THREE.PerspectiveCamera(44, 1, .003, 40);
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  return drive({ r, J: { light: [.52, 1.08, 1, .92] }, cam, scene, surface, rt, envT, table, dispose() { dispose(); studio?.dispose(); } });
}

function drive({ r, J, cam, scene, surface, rt, envT, table, dispose, resize, onStatus = () => {}, blur }) {
  const env = envT.texture;
  const [li, lr, lg, lb] = J.light;
  const orb = { az: .55, el: .72, d: 1.12, x: 0, z: .02, taz: .55, tel: .72, td: 1.12, tx: 0, tz: .02, idle: 0, speed: 9 }; let W = 4, HH = 4, running = false, raf = 0, last = null, t0 = 0, manual = false;
  const f = { position: [0, 0, 0], quaternion: [0, 0, 0, 1], projection: new Float32Array(16), texture3: rt.texture, textureSize: [4, 4], uv: [1, 0, 0, 0, 1, 0, 0, 0, 1], tracking: 'normal', light: { intensity: li, r: lr, g: lg, b: lb } };
  // In a room the commander stands in it: the camera stops at the walls and the
  // ceiling. Farther out only the angle of the lens widens.
  const inside=surface.inside, WIDE=1.75, HIGH=.03;
  const reach=(az,el)=>Math.min(inside.x/Math.max(1e-4,Math.abs(Math.cos(az)*Math.cos(el))),
    inside.z/Math.max(1e-4,Math.abs(Math.sin(az)*Math.cos(el))),(inside.y-HIGH)/Math.max(1e-4,Math.sin(el)));
  function within(o) {
    const d=Math.min(o.d,reach(o.az,o.el)),c=Math.cos(o.el),asp=W/HH;
    cam.position.set(clamp(o.x+Math.cos(o.az)*c*d,-inside.x,inside.x),Math.min(inside.y,HIGH+Math.sin(o.el)*d),clamp(o.z+Math.sin(o.az)*c*d,-inside.z,inside.z));
    const got=Math.hypot(cam.position.x-o.x,cam.position.y-HIGH,cam.position.z-o.z);
    cam.aspect=asp;
    cam.fov=Math.min(84,Math.atan(Math.tan((asp<1?58:44)*Math.PI/360)*clamp(o.d/Math.max(.01,got),1,WIDE))*360/Math.PI);
    cam.lookAt(o.x,HIGH,o.z);cam.updateProjectionMatrix();cam.updateMatrixWorld();
  }
  // A basin has a rim. Ships are drawn over the kept picture of the room, so the
  // eye must see over the near rim: seen from low outside it rises as far as needed.
  const unit=surface.roomUnit||0, rim=surface.domain==='sea' ? ({tub:2.17,sink:1.95,pool:.9})[table]*unit||0 : 0;
  function over(o) {
    if(!rim)return o;
    const c=Math.cos(o.az),s=Math.sin(o.az),w=surface.width/2,h=surface.depth/2;
    const R=Math.min((w-o.x*Math.sign(c))/Math.max(1e-4,Math.abs(c)),(h-o.z*Math.sign(s))/Math.max(1e-4,Math.abs(s)))+1.4*unit;
    let el=o.el;
    while(el<1.38){const D=o.d*Math.cos(el),Y=o.d*Math.sin(el);if(D<=R || Y>rim && rim*(D-R)/(Y-rim)<1.9*unit)break;el+=.01;}
    return el===o.el ? o : {...o,el};
  }
  const aim = (o) => { if(inside)return within(o); o = over(o); const asp = W / HH, fit = asp < .8 ? 1.5 : asp < 1.2 ? 1.12 : .95, d = o.d * fit; cam.aspect = asp; cam.fov = asp < 1 ? 58 : 44; cam.position.set(o.x + Math.cos(o.az) * Math.cos(o.el) * d, Math.sin(o.el) * d, o.z + Math.sin(o.az) * Math.cos(o.el) * d); cam.lookAt(o.x, .01, o.z); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
  // the place on the table that a spot of the screen shows, in the view the camera is on its way to. grab() keeps away from the horizon, where a finger's width would be metres
  const eye = new THREE.Vector3(), under = (u, v) => { aim({ az: orb.taz, el: orb.tel, d: orb.td, x: orb.tx, z: orb.tz }); eye.set(u * 2 - 1, 1 - v * 2, .5).unproject(cam).sub(cam.position); const t = cam.position.y / Math.max(1e-3, -eye.y); return [cam.position.x + eye.x * t, cam.position.z + eye.z * t]; };
  /** the camera is in the player's hand: it follows at once. Where the game moves it, it glides (speed 9) */
  const hand = (speed = 45) => { orb.idle = 0; orb.held = true; orb.speed = speed; };
  // a wall and tall things stand behind some places: the camera does not go round there
  const keep = J.limits ? (a) => { a = ((a + Math.PI / 2) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI / 2; return clamp(a, ...J.limits); } : (a) => a;
  // the closest view that keeps every point inside the free part of the screen (margins as shares of it: left, top, right, bottom)
  function frameAll(pts, m, azs, now) {
    if(inside) {
      // The whole airspace, from the wall behind the own side.
      let az=azs[0];
      while(az-orb.taz>Math.PI)az-=2*Math.PI;
      while(az-orb.taz<-Math.PI)az+=2*Math.PI;
      const all=reach(az,.5)*WIDE, o={az,el:.5,d:all,x:0,z:0};
      if(pts.near) {
        // The fight, not the empty street: from as close as keeps every aircraft in the picture.
        const v=new THREE.Vector3(),mid=k=>(Math.min(...pts.map(q=>q[k]))+Math.max(...pts.map(q=>q[k])))/2;
        o.x=mid('x');o.z=mid('z');
        o.x=clamp(o.x,-inside.x*.7,inside.x*.7);o.z=clamp(o.z,-inside.z*.6,inside.z*.6);
        for(o.d=pts.near;o.d<all;o.d+=.05){
          aim(o);
          if(pts.every(q=>{v.copy(q).project(cam);return v.z<1 && v.x>m[0]*2-1 && v.x<1-m[2]*2 && v.y<1-m[1]*2 && v.y>m[3]*2-1;}))break;
        }
        if(o.d>=all)Object.assign(o,{d:all,x:0,z:0});
      }
      Object.assign(orb,{speed:9,taz:az,tel:o.el,td:o.d,tx:o.x,tz:o.z});
      if(now)Object.assign(orb,{az,el:o.el,d:o.d,x:o.x,z:o.z});
      return o;
    }
    let best = null; const v = new THREE.Vector3(), L = m[0] * 2 - 1, R = 1 - m[2] * 2, T = 1 - m[1] * 2, B = m[3] * 2 - 1; let cx = 0, cz = 0; for (const q of pts) { cx += q.x / pts.length; cz += q.z / pts.length; }
    if (J.limits) { const ok = azs.filter(a => Math.cos(a - keep(a)) > .95); azs = (ok.length ? ok : azs).map(keep); }
    for (const az of azs) for (const el of !blur ? [1.24,1.12] : W < HH ? [1.02, .8] : HH / W < .62 ? [.8, .95] : [.72, .9]) for (let d = .6; d < (surface.domain ? 4.2 : 2.4) && (!best || d < best.d - .05); d += .04) {
      const o = { az, el, d, x: cx, z: cz }; let ok = false; for (let k = 0; k < 7; k++) {
        aim(o); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const q of pts) { v.copy(q).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
        ok = x0 >= L && x1 <= R && y0 >= B && y1 <= T; if (ok || x1 - x0 > R - L + .02 || y1 - y0 > T - B + .02) break; const h = Math.tan(cam.fov * Math.PI / 360) * cam.position.distanceTo(v.set(o.x, .01, o.z)), ex = ((x0 + x1) - (L + R)) / 2 * h * cam.aspect, ey = ((y0 + y1) - (T + B)) / 2 * h / Math.sin(el), c = Math.cos(az), n = Math.sin(az); o.x += n * ex - c * ey; o.z += -c * ex - n * ey;
      }
      if (ok) { best = o; break; }
    }
    if (best) { orb.speed = 9; let t = best.az; while (!J.limits && t - orb.taz > Math.PI) t -= 2 * Math.PI; while (!J.limits && t - orb.taz < -Math.PI) t += 2 * Math.PI; orb.taz = t; orb.tel = best.el; orb.td = best.d; orb.tx = best.x; orb.tz = best.z; if (now || (!blur && !surface.domain)) { orb.az = orb.taz; orb.el = orb.tel; orb.d = orb.td; orb.x = orb.tx; orb.z = orb.tz; } } return best;
  }
  const defaultNear = cam.near;
  // Reuse the full-resolution camera texture on stationary views. The battle
  // and its effects advance on every tick. Waves and floating props never freeze.
  const cached = new THREE.Matrix4(), view = new THREE.Matrix4();
  let valid = false, focusX, focusZ;
  function unchanged() {
    if (!valid || focusX !== orb.x || focusZ !== orb.z) return false;
    return cached.equals(view);
  }
  function draw(dt) {
    orb.idle += dt; if (blur && orb.idle > 3 && !manual && api.drift) orb.taz += dt * .035; orb.taz = keep(orb.taz); const settled = Math.abs(orb.taz-orb.az) + Math.abs(orb.tel-orb.el) + Math.abs(orb.td-orb.d) + Math.abs(orb.tx-orb.x) + Math.abs(orb.tz-orb.z) < 1e-7;
    const k = settled ? 1 : 1 - Math.exp(-dt * orb.speed); orb.az += (orb.taz - orb.az) * k; orb.el += (orb.tel - orb.el) * k; orb.d += (orb.td - orb.d) * k; orb.x += (orb.tx - orb.x) * k; orb.z += (orb.tz - orb.z) * k;
    const driving = api.firstPerson?.(cam,W/HH);
    if (!driving) {
      cam.near=defaultNear;
      aim(orb);
    }
    const still = !driving && surface.domain !== 'sea';
    if (still) view.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    if (!still || !unchanged()) {

      const sm = r.shadowMap.autoUpdate, tm = r.toneMapping, ac = r.autoClear;
      r.toneMapping = THREE.NoToneMapping; r.shadowMap.autoUpdate = false; r.autoClear = true;
      scene.userData.animate?.(dt,cam,r,!!driving);
      if(scene.userData.drawRoom) scene.userData.drawRoom(r,cam,rt,driving?0:orb.d);
      else { blur?.(orb,eye,W,HH); r.setRenderTarget(rt); r.render(scene, cam); r.setRenderTarget(null); }
      r.autoClear = ac; r.shadowMap.autoUpdate = sm; r.toneMapping = tm;
      valid = still;
      if (still) { cached.copy(view); focusX=orb.x; focusZ=orb.z; }
    }
    cam.position.toArray(f.position); cam.quaternion.toArray(f.quaternion); cam.projectionMatrix.toArray(f.projection); f.driving=!!driving;f.span=!!surface.domain; last = f; api.onFrame(f);
  }
  let lastDraw=0;
  const loop = t => {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    if (api.skipFrame?.()) { t0=lastDraw=t; return; }
    const hz=api.frameLimit?.(), elapsed=t-lastDraw;
    if (hz && elapsed+.55 < 1000/hz) return;
    lastDraw = hz ? t - Math.max(0, (elapsed+.55) % (1000/hz) - .55) : t;
    const dt=Math.min(.05,(t-t0)/1000 || .016);
    t0=t; draw(dt);
  };
  const api = {
    kind: 'demo', virtual: true, name: table, drift: false, frameAll, env, envT, orb, onFrame: () => { }, unitsPerMetre: 1, table: { found: true, point: [0, 0, 0], normal: [0, 1, 0] }, get frame() { return last; },
    async start(o = {}) { running = true; manual = !!o.stepped; onStatus({ state: 'table' }); if (!manual) raf = requestAnimationFrame(loop); else draw(.016); }, async step(dt = 1 / 60) { draw(dt); return f; },
    turn(dx, dy) {
      hand();
      orb.taz = keep(orb.taz + dx * 3.4);
      orb.tel = clamp(orb.tel + dy * 2.4, blur ? .2 : inside ? .14 : surface.domain ? .33 : .72, 1.38);
    },
    /** moves over the board as the commander looks at it: x to the right, y ahead, in seconds of travel */
    pan(x, y) {
      hand(14);
      const v = orb.td * .85, c = Math.cos(orb.taz), s = Math.sin(orb.taz);
      const edge = surface.domain ? surface.width/2 : .6, depth = surface.domain ? surface.depth/2 : .4;
      orb.tx = clamp(orb.tx + (s * x - c * y) * v, -edge, edge);
      orb.tz = clamp(orb.tz + (-c * x - s * y) * v, -depth, depth);
    },
    /** the table follows the hand: what lay under (u0, v0) of the screen lies under (u1, v1) afterwards, seen from k times as far */
    grab(u0, v0, u1, v1, k = 1, speed, twist = 0) {
      hand(speed);
      const low = Math.max(0, .5 - Math.tan(orb.tel * .4) / (2 * Math.tan(cam.fov * Math.PI / 360)) - Math.min(v0, v1));
      const a = under(u0, v0 + low);
      orb.td = clamp(orb.td * k, .2, inside ? Math.max(.3,reach(orb.taz,orb.tel)*WIDE) : surface.domain ? 3.6 : 2.4);
      orb.taz = keep(orb.taz + twist);
      const b = under(u1, v1 + low), edge = surface.domain ? surface.width/2 : .6, depth = surface.domain ? surface.depth/2 : .4;
      orb.tx = clamp(orb.tx + a[0] - b[0], -edge, edge);
      orb.tz = clamp(orb.tz + a[1] - b[1], -depth, depth);
    },
    hitTable() { return null; }, startScan(cb) { cb?.({ progress: 1, keyframes: 12, hint: 'done' }); }, async finishScan() { return surface; }, lockTable() { }, recenter() { orb.speed = 9; orb.taz = blur ? .55 : Math.PI / 2; orb.tel = blur ? .72 : 1.23; orb.td = blur ? 1.12 : 1.44; orb.tx = 0; orb.tz = .02; }, pause() { running = false; cancelAnimationFrame(raf); }, resume() { if (!running && !manual) { running = true; t0 = performance.now(); raf = requestAnimationFrame(loop); } },
    resize(w, h) { valid = false; W = w; HH = h; rt.setSize(w, h); resize?.(w,h); f.textureSize = [w,h]; },
    /** gives all of the room back before the camera or another table starts; the light `env` stays, the game may still use it */
    stop() { running = false; cancelAnimationFrame(raf); rt.dispose(); dispose(); },
  };
  return api;
}

// the light of the room for all that mirrors: 0..16, kept as a square root. Half numbers: a phone cannot blend between whole ones, and all that mirrors would be black
async function light(url) {
  const im = await new THREE.ImageLoader().loadAsync(url), c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height, o = new Uint16Array(W * H * 4), half = THREE.DataUtils.toHalfFloat, one = half(1);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = (y * W + x) * 4, b = ((H - 1 - y) * W + x) * 4; for (let k = 0; k < 3; k++) o[b + k] = half((d[a + k] / 255) ** 2 * 16); o[b + 3] = one; }
  const t = new THREE.DataTexture(o, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
