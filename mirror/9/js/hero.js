// Near-view hero models (J-20A & Type 055). Source IDs and offline preprocessing are in tools/armory.
// Pure visual rendering: never mutates battle simulation state or calls B.rand().
import * as T from 'three';
import { unpackVehicle } from './vehicle-packet.js';
import { visible } from './airspace.js';
import { plotted } from './shipwar.js';

const base = new URL('../models/', import.meta.url);

async function fetchAsset(file) {
  const r = await fetch(new URL(file, base));
  if (!r.ok) throw new Error(file + ' ' + r.status);
  return r;
}

async function picture(file, color, maxDim = 0) {
  const blob = await (await fetchAsset(file)).blob();
  const options = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  if (maxDim > 0) Object.assign(options, { resizeWidth: maxDim, resizeHeight: maxDim, resizeQuality: 'high' });
  const bitmap = await createImageBitmap(blob, options);
  const texture = new T.Texture(bitmap);
  texture.flipY = false;
  texture.anisotropy = maxDim && maxDim <= 1024 ? 2 : 4;
  texture.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

async function packet(id) {
  const r = await fetchAsset(id + '_hero.bin');
  const bytes = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return unpackVehicle(bytes);
}

// Reconstruct de-quantized world-space geometry centered in the vehicle's length-1 frame.
function geometry(p) {
  const g = new T.BufferGeometry();
  const xyz = new Float32Array(p.p.length);
  const scale = p.ext / 32767;
  const cx = p.center[0], cy = p.center[1], cz = p.center[2];
  for (let i = 0; i < xyz.length; i += 3) {
    xyz[i]     = p.p[i]     * scale + cx;
    xyz[i + 1] = p.p[i + 1] * scale + cy;
    xyz[i + 2] = p.p[i + 2] * scale + cz;
  }
  g.setAttribute('position', new T.BufferAttribute(xyz, 3));
  g.setAttribute('normal', new T.BufferAttribute(p.nr, 4, true));
  g.setAttribute('uv', new T.BufferAttribute(p.uv, 2, true));
  g.setIndex(new T.BufferAttribute(p.i, 1));
  return g;
}

// One vertex-coloured batch for parametric hard-surface fittings, independent of part count.
export function fittings(parent, material) {
  const pos = [], normal = [], color = [], indices = [];
  const unit = new T.BoxGeometry();
  const ball16 = new T.SphereGeometry(1, 20, 14);
  const cyl12 = new T.CylinderGeometry(.5, .5, 1, 12);
  const v = new T.Vector3(), c = new T.Color();
  function add(g, tint, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    const offset = pos.length / 3;
    const q = new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz));
    c.set(tint);
    const pa = g.attributes.position, na = g.attributes.normal;
    for (let i = 0; i < pa.count; i++) {
      v.fromBufferAttribute(pa, i);
      v.set(v.x * w, v.y * h, v.z * d).applyQuaternion(q);
      pos.push(v.x + x, v.y + y, v.z + z);
      v.fromBufferAttribute(na, i);
      v.set(v.x / (w || 1), v.y / (h || 1), v.z / (d || 1)).normalize().applyQuaternion(q);
      normal.push(v.x, v.y, v.z);
      color.push(c.r, c.g, c.b);
    }
    for (const i of g.index.array) indices.push(offset + i);
  }
  function rod(tint, x0, y0, z0, x1, y1, z1, r) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-6) return;
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(dx / len, dy / len, dz / len));
    const e = new T.Euler().setFromQuaternion(q);
    add(cyl12, tint, (x0 + x1) * .5, (y0 + y1) * .5, (z0 + z1) * .5, r * 2, len, r * 2, e.x, e.y, e.z);
  }
  function finish(cast = true) {
    unit.dispose(); ball16.dispose(); cyl12.dispose();
    const g = new T.BufferGeometry();
    for (const [k, a] of [['position', pos], ['normal', normal], ['color', color]]) {
      g.setAttribute(k, new T.Float32BufferAttribute(a, 3));
    }
    g.setIndex(indices);
    const mesh = new T.Mesh(g, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  return { box: add.bind(null, unit), ball: add.bind(null, ball16), cyl: add.bind(null, cyl12), rod, add, finish };
}

// ============================================================================
// J-20A HERO AIRFRAME
// ============================================================================
function airframe(root, parts, map, normalMap, ormMap) {
  const hot = { value: 0 }, burnU = { value: 0 };
  const makeSkin = (exhaust) => {
    const mat = new T.MeshStandardMaterial({
      map, normalMap, normalScale: new T.Vector2(1.25, 1.25),
      roughnessMap: ormMap, metalnessMap: ormMap, aoMap: ormMap, aoMapIntensity: .72,
      roughness: 1, metalness: 1, envMapIntensity: 1.25,
    });
    mat.customProgramCacheKey = () => 'j20-pbr-' + (exhaust ? 'ex' : 'skin');
    mat.onBeforeCompile = s => {
      s.uniforms.heat = hot;
      s.uniforms.uBurn = burnU;
      s.vertexShader = 'varying vec3 localP;\n' + s.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nlocalP = position;');
      s.fragmentShader = 'varying vec3 localP; uniform float heat, uBurn;\n' + s.fragmentShader
        .replace('#include <map_fragment>', `
          #include <map_fragment>
          // Anisotropic micro-metallic RAM grain, anti-aliased with screen derivatives.
          float mip = clamp(2.2 - length(fwidth(vMapUv) * 2048.), 0., 1.);
          float grain = fract(52.982 * fract(dot(floor(vMapUv * 4096.), vec2(.06711, .00584)))) - .5;
          diffuseColor.rgb *= 1. + grain * .042 * mip;
          // Combat damage scorching (synced with v.u.uBurn).
          float charN = fract(sin(dot(floor(localP.xz * 260.), vec2(12.9898, 78.233))) * 43758.5453);
          float sc = smoothstep(0., .55, uBurn * 1.4 - charN * .35);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018, .016, .015), sc * .88);
          ${exhaust ? `
            // Titanium heat-bluing and oxidation gradient along serrated exhaust petals.
            float ring = length(vec2(localP.y + .00393, abs(localP.z) - .03925));
            float aft = smoothstep(-.36, -.452, localP.x);
            vec3 temper = mix(vec3(.78, .82, .92), vec3(.58, .50, .44), aft);
            temper = mix(temper, vec3(.48, .55, .74), smoothstep(.35, .75, aft) * (1. - aft));
            diffuseColor.rgb *= temper;
            float coreGlow = (1. - smoothstep(.017, .025, ring)) * smoothstep(-.38, -.42, localP.x);
            totalEmissiveRadiance += mix(vec3(1., .36, .08), vec3(1., .72, .36), heat * .55) * heat * coreGlow * 1.35;
          ` : ''}
        `)
        .replace('#include <roughnessmap_fragment>', `
          #include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor + grain * .035 * mip + uBurn * .32, .18, .96);
        `)
        .replace('#include <lights_fragment_end>', `
          #include <lights_fragment_end>
          ${exhaust ? '' : `
            // Subtle RAM silver-slate grazing sheen characteristic of J-20A stealth paint.
            float ndv = clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
            float fres = pow(1. - ndv, 3.4);
            reflectedLight.indirectSpecular += vec3(.048, .056, .068) * fres * (1. - uBurn * .8);
          `}
        `);
    };
    return mat;
  };
  const skin = makeSkin(false);
  const nozzle = makeSkin(true);
  const glass = new T.MeshStandardMaterial({
    color: 0x9b7944, transparent: true, opacity: .34, roughness: .09, metalness: .44,
    envMapIntensity: 1.85, depthWrite: false,
  });
  glass.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float edge = pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.2);
      outgoingLight += mix(vec3(.024, .048, .062), vec3(.46, .34, .16), edge);
      diffuseColor.a = .22 + .64 * edge;
      #include <opaque_fragment>`);
  };

  const m = {};
  for (const [key, p] of Object.entries(parts)) {
    const g = geometry(p);
    // Ensure aoMap reads the primary UV attribute
    g.setAttribute('uv1', g.attributes.uv);
    const mesh = new T.Mesh(g, key === 'glass' ? glass : key === 'exhaust' ? nozzle : skin);
    mesh.castShadow = key !== 'glass';
    mesh.receiveShadow = true;
    const joint = m[key] = new T.Group();
    const sign = key.endsWith('l') ? -1 : 1;
    if (key.startsWith('canard')) joint.position.set(.118, .019, sign * .105);
    if (key.startsWith('wing'))   joint.position.set(-.335, .013, sign * .18);
    if (key.startsWith('fin'))    joint.position.set(-.398, .027, sign * .10);
    if (key.startsWith('door'))   joint.position.set(.01, -.04, sign * .051);
    mesh.position.sub(joint.position);
    joint.add(mesh);
    root.add(joint);
  }

  // Parametric sculpted nozzles (dual-layer sawtooth petals + flameholder) & detailed pilot/cockpit!
  const trim = new T.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .48 });
  const fit = fittings(root, trim);
  const backCyl = new T.CylinderGeometry(.5, .5, 1, 32);
  for (const side of [-1, 1]) {
    const z = side * .03925;
    // Inner turbine shroud + soot-darkened flameholder hub + radial spraybars
    fit.add(backCyl, 0x141518, -.414, -.00393, z, .053, .012, .053, 0, 0, Math.PI / 2);
    fit.add(backCyl, 0x2c2420, -.420, -.00393, z, .013, .007, .013, 0, 0, Math.PI / 2);
    for (let i = 0; i < 18; i++) {
      const a = i * Math.PI / 9, dy = Math.cos(a), dz = Math.sin(a);
      // Outer dark heat-blued sawtooth feathers
      fit.box(i % 2 ? 0x3b3d46 : 0x2d323e, -.435, -.00393 + .0264 * dy, z + .0264 * dz,
        .037, .0018, .0092, a, 0, .135);
      // Inner recessed titanium-graphite overlapping petals
      const a2 = a + Math.PI / 18, dy2 = Math.cos(a2), dz2 = Math.sin(a2);
      fit.box(0x212228, -.432, -.00393 + .0242 * dy2, z + .0242 * dz2,
        .032, .0014, .0078, a2, 0, .11);
      // Flameholder radial spraybars (dark ceramic/soot steel)
      if (i % 2 === 0) {
        fit.box(0x3a2e28, -.419, -.00393 + .015 * dy, z + .015 * dz, .0022, .021, .0008, a + .15, 0, 0);
      }
    }
  }
  // Detailed ejection seat, anti-glare dashboard, HUD combiner, and sculpted pilot inside canopy
  fit.box(0x1b1e21, .239, .036, 0, .010, .031, .017, 0, 0, -.26);          // ejection seat back
  fit.box(0x22262a, .243, .053, 0, .008, .009, .014, 0, 0, -.22);          // headrest box
  fit.box(0xb89624, .246, .058, 0, .0022, .0025, .008, 0, 0, 0);           // ejection pull handle accent
  fit.box(0x14171a, .306, .039, 0, .026, .010, .024, 0, 0, .18);           // instrument coaming/glare shield
  fit.box(0x286e56, .295, .049, 0, .0012, .011, .011, 0, 0, -.52);         // emerald HUD combiner frame
  // Pilot torso, flight suit shoulders, harness straps, sculpted helmet, dark visor, oxygen mask & hose
  fit.ball(0x37413c, .254, .037, 0, .0095, .0135, .0145);                  // flight suit torso
  fit.ball(0x7c878d, .256, .0505, 0, .0078, .0082, .0073);                 // helmet shell (20x14 smooth!)
  fit.ball(0x121c22, .2615, .0508, 0, .0042, .0048, .0071);                // dark tinted visor
  fit.ball(0x23292b, .262, .0452, 0, .0040, .0042, .0044);                 // oxygen mask
  fit.rod(0x1d2224, .262, .044, .002, .258, .036, .0045, .0011);           // oxygen hose
  for (const side of [-1, 1]) {
    fit.box(0x525a52, .256, .041, .0072 * side, .011, .0022, .0028, 0, 0, .44);   // shoulder straps
    fit.ball(0x242c30, .256, .0485, .0068 * side, .0038, .0038, .0016);           // ear cups
  }
  fit.finish(true);
  backCyl.dispose();

  return {
    nozzles: { x: -.454, y: -.00393, z: .03925, r: .025 },
    update({ thrust = .3, pitch = 0, roll = 0, launch = 0, brake = 0, burn = 0 }) {
      hot.value = thrust;
      burnU.value = burn;
      m.exhaust.scale.set(1, 1 - .085 * thrust, 1);
      for (const side of ['l', 'r']) {
        const bank = (side === 'l' ? -1 : 1) * roll;
        m['canard' + side].rotation.z = .14 * pitch + .034 * bank;
        m['wing' + side].rotation.z   = -.13 * pitch + .135 * bank + .21 * brake;
        m['fin' + side].rotation.y    = .072 * roll + (side === 'l' ? -1 : 1) * .108 * brake;
        m['door' + side].rotation.x   = (side === 'l' ? 1 : -1) * launch * 1.25;
      }
    },
  };
}

// ============================================================================
// SHARED NAVAL PROCEDURAL PBR MATERIAL & DECALS (Type 055 + future warships)
// ============================================================================
function navalMaterial(burnU) {
  const mat = new T.MeshStandardMaterial({
    color: 0xffffff, roughness: .54, metalness: .24, envMapIntensity: 1.25,
  });
  mat.customProgramCacheKey = () => 'naval-pbr-v3';
  mat.onBeforeCompile = s => {
    s.uniforms.uBurn = burnU;
    s.vertexShader = 'varying vec3 vShipP, vShipN; varying vec2 vMatUv;\n' + s.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShipP = position; vShipN = normal; vMatUv = uv;');
    s.fragmentShader = `
      varying vec3 vShipP, vShipN;
      varying vec2 vMatUv;
      uniform float uBurn;
      float nhash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float nnoise(vec2 p){
        vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(nhash(i), nhash(i + vec2(1., 0.)), f.x),
                   mix(nhash(i + vec2(0., 1.)), nhash(i + vec2(1., 1.)), f.x), f.y);
      }
      float nfbm(vec2 p){
        float v = 0., a = .5;
        for (int i = 0; i < 4; i++) { v += a * nnoise(p); p *= 2.07; a *= .5; }
        return v;
      }
    ` + s.fragmentShader
      .replace('#include <map_fragment>', `
        int mId = int(floor(vMatUv.x * 16.0));
        float bakedAo = clamp(vMatUv.y, 0.0, 1.0);
        // Convert normalized ship length-1 coordinates to real-world metres (~180 m for 055)
        vec3 wm = vShipP * 180.0;
        vec3 an = abs(normalize(vShipN));
        vec2 triUv = an.y > .65 ? wm.xz : (an.x > .65 ? wm.zy : wm.xy);
        float pxSize = length(fwidth(triUv));
        float aaW = smoothstep(.75, .10, pxSize);
        float aaFine = smoothstep(.22, .03, pxSize);
        float fbm1 = nfbm(triUv * .36);
        float fbm2 = nfbm(triUv * 1.8 + 7.3);
        float grit = nnoise(triUv * 20.0);

        // Welded naval hull plating grid (4.2m × 1.85m steel strakes) with clean analytic anti-aliasing
        float seamX = 1. - smoothstep(.0, .052, abs(fract(triUv.x / 4.2) - .5) * 2. - .948);
        float seamY = 1. - smoothstep(.0, .052, abs(fract(triUv.y / 1.85) - .5) * 2. - .948);
        float plate = max(seamX, seamY) * aaW;
        // Subtle bevel highlight on top/left side of welded strake seams (zero 2x2 dFdx noise!)
        float bevelY = (1. - smoothstep(.0, .05, abs(fract(triUv.y / 1.85 - .025) - .5) * 2. - .95)) * aaW * (1. - seamY);
        float panelTone = nhash(floor(vec2(triUv.x / 4.2, triUv.y / 1.85))) - .5;
        float ribWave = sin(triUv.x * 2.2) * .018 * aaW;

        vec3 baseCol = vec3(.22, .255, .285);
        float rVal = .52, mVal = .22;

        if (mId == 0) {
          // PLAN Type 055 stealth haze-grey paint: welded steel strakes, tonal weathering, salt & scupper runoff
          float weather = (fbm1 - .5) * .16 + (fbm2 - .5) * .08 * aaW + panelTone * .072;
          baseCol = vec3(.225, .258, .289) * (1. + weather - plate * .17 + bevelY * .06 + ribWave);
          // Vertical rain/salt streaking on upright hull & superstructure walls
          float streak = nfbm(vec2(wm.x * 1.25 + wm.z * 1.0, wm.y * .13 + 2.4));
          float rainDrip = smoothstep(.52, .82, streak) * (1. - an.y);
          baseCol *= 1. - rainDrip * .14;
          // Boot-top waterline charcoal band & dried sea-salt spray crust near y = 0..2.4m
          float boot = smoothstep(.82, .58, wm.y) * smoothstep(-.45, -.12, wm.y);
          baseCol = mix(baseCol, vec3(.024, .027, .031), boot);
          float salt = smoothstep(2.8, .65, wm.y) * smoothstep(.42, .88, wm.y) * smoothstep(.32, .72, fbm2);
          baseCol = mix(baseCol, vec3(.36, .39, .41), salt * .36);
          // Subtle iron-oxide rust streaks below deck edge, anchor hawsepipes & scuppers
          float hawse = smoothstep(14., 0., abs(wm.x - 73.0)) * smoothstep(7.2, 1.0, wm.y);
          float rustSeed = nfbm(vec2(wm.x * 1.8, wm.y * .15 + 4.7));
          float rustMask = smoothstep(.56, .82, rustSeed + hawse * .26) * smoothstep(10.8, 1.2, wm.y) * (1. - an.y) * smoothstep(.1, .9, wm.y);
          baseCol = mix(baseCol, vec3(.175, .076, .036), rustMask * .50);
          // Gas-turbine exhaust soot darkening around twin midship funnel stacks
          float soot1 = smoothstep(11., 0., length(wm.xz - vec2(-4.0, 0.))) * smoothstep(13., 19., wm.y);
          float soot2 = smoothstep(11., 0., length(wm.xz - vec2(-22.0, 0.))) * smoothstep(11., 17., wm.y);
          baseCol *= 1. - max(soot1, soot2) * .38 * (.55 + .45 * fbm1);
          rVal = .47 + (fbm2 - .5) * .15 + plate * .14 + rainDrip * .10 + salt * .24 + rustMask * .28;
          mVal = .25 * (1. - rustMask * .85 - salt * .5);
        } else if (mId == 1) {
          // Dark charcoal anti-skid weather & flight deck (razor-sharp close-up diamond grit, smooth at distance!)
          float diag = abs(fract((wm.x + wm.z) * 4.8) - .5) + abs(fract((wm.x - wm.z) * 4.8) - .5);
          float deckTile = max(1. - smoothstep(.0, .055, abs(fract(wm.x / 3.2) - .5) * 2. - .945),
                               1. - smoothstep(.0, .055, abs(fract(wm.z / 3.2) - .5) * 2. - .945)) * aaW;
          baseCol = vec3(.048, .054, .062) * (.86 + .22 * fbm1 + .08 * grit * aaFine - .13 * deckTile - .06 * smoothstep(.62, .85, diag) * aaFine);
          rVal = .82 + (grit - .5) * .12 * aaFine - deckTile * .10;
          mVal = .12;
        } else if (mId == 2) {
          // Antifouling iron-oxide red lower hull + dark boot-top transition
          float boot = smoothstep(-.18, .28, wm.y);
          baseCol = mix(vec3(.19, .034, .025) * (.84 + .26 * fbm1 - .12 * plate), vec3(.024, .027, .031), boot);
          rVal = .64; mVal = .12;
        } else if (mId == 3) {
          // Type 346B S-band / X-band ceramic phased-array radar panels with bolted T/R module sub-grid
          float subX = 1. - smoothstep(.0, .075, abs(fract(triUv.x * 1.35) - .5) * 2. - .925);
          float subY = 1. - smoothstep(.0, .075, abs(fract(triUv.y * 1.35) - .5) * 2. - .925);
          float trGrid = max(subX, subY) * aaW;
          float micro = max(smoothstep(.88, .98, abs(fract(triUv.x * 5.4) - .5) * 2.),
                            smoothstep(.88, .98, abs(fract(triUv.y * 5.4) - .5) * 2.)) * aaFine;
          baseCol = vec3(.315, .325, .312) * (.94 + .06 * fbm2 - .14 * trGrid - .05 * micro);
          rVal = .38 + trGrid * .22; mVal = .10;
        } else if (mId == 4) {
          // Dark ordnance gunmetal / forged steel (CIWS barrels, anchor gear, hull number drop-shadow, louvers)
          baseCol = vec3(.032, .036, .042) * (.88 + .22 * fbm2);
          rVal = .34; mVal = .72;
        } else if (mId == 5) {
          // Dark reflective armored ship glazing
          baseCol = vec3(.010, .024, .034);
          rVal = .06; mVal = .42;
        } else if (mId == 6) {
          // Crisp marine white SATCOM radomes & whip masts
          baseCol = vec3(.62, .65, .68) * (.92 + .10 * fbm1);
          rVal = .42; mVal = .06;
        } else if (mId == 7) {
          // Medium naval steel / watertight doors / twin hangar shutters
          float slat = smoothstep(.78, .95, abs(fract(wm.y * 4.5) - .5) * 2.) * aaFine;
          baseCol = vec3(.115, .132, .150) * (.88 + .16 * fbm2 - .12 * plate - .14 * slat);
          rVal = .46; mVal = .44;
        } else if (mId == 8) {
          // Brass / hazard safety markings
          baseCol = vec3(.48, .34, .06);
          rVal = .40; mVal = .38;
        } else if (mId == 10) {
          // Conformal PLAN bow hull number '101' (crisp anti-glare marine white stencil!)
          baseCol = vec3(.78, .81, .84) * (.95 + .06 * fbm2);
          rVal = .58; mVal = .04;
        } else {
          // Flight deck safety netting / woven metallic grating
          float mesh = smoothstep(.35, .5, abs(fract((wm.x + wm.z) * 7.5) - .5));
          baseCol = mix(vec3(.07, .08, .09), vec3(.18, .20, .22), mesh * aaFine);
          rVal = .46; mVal = .62;
        }

        // Real Cycles baked hemisphere AO (deep crevice grounding!) + combat burn damage
        float aoFactor = mix(.36, 1.0, pow(bakedAo, .80));
        baseCol *= aoFactor;
        float sc = smoothstep(0., .55, uBurn * 1.4 - fbm2 * .4);
        baseCol = mix(baseCol, vec3(.015, .014, .013), sc * .88);
        diffuseColor.rgb *= baseCol;
      `)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rVal + uBurn * .35, .06, .98);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(mVal * (1. - uBurn * .8), 0., .95);');
  };
  return mat;
}

function makeFlightDeckTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 1024;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 1024, 1024);
  // Subtle deck non-skid wear & landing skid scuffs
  ctx.fillStyle = 'rgba(10, 13, 16, 0.16)';
  ctx.fillRect(0, 0, 1024, 1024);
  // Yellow perimeter safety line (U=along ship stern->hangar, V=port->starboard)
  ctx.strokeStyle = '#e4be38';
  ctx.lineWidth = 10;
  ctx.strokeRect(46, 56, 932, 912);
  // Outer red-white dashed foul line near aft edge
  ctx.strokeStyle = 'rgba(232, 238, 244, 0.85)';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(490, 512, 278, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#e4be38';
  ctx.beginPath();
  ctx.arc(490, 512, 244, 0, Math.PI * 2);
  ctx.stroke();
  // Landing 'H' (aligned with ship bow -> +X = right side of canvas!)
  ctx.fillStyle = 'rgba(236, 241, 246, 0.92)';
  ctx.fillRect(390, 412, 200, 28);
  ctx.fillRect(390, 584, 200, 28);
  ctx.fillRect(474, 412, 32, 200);
  // Centerline & twin Z-20 hangar traverse rails leading forward (+X = right)
  ctx.strokeStyle = 'rgba(234, 239, 244, 0.82)';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(64, 512); ctx.lineTo(205, 512);
  ctx.moveTo(775, 512); ctx.lineTo(980, 512);
  ctx.stroke();
  // Twin helicopter hangar guide tracks (port & starboard bays)
  ctx.strokeStyle = 'rgba(225, 232, 238, 0.65)';
  ctx.lineWidth = 8;
  for (const y of [332, 692]) {
    ctx.beginPath();
    ctx.moveTo(690, 512 + (y - 512) * .65);
    ctx.lineTo(800, y);
    ctx.lineTo(985, y);
    ctx.stroke();
  }
  // Yellow helicopter tie-down points around landing circle
  ctx.fillStyle = '#e4be38';
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    ctx.beginPath();
    ctx.arc(490 + Math.cos(a) * 326, 512 + Math.sin(a) * 326, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  // Subtle rotor-wash & tire wear darkening in landing spot
  const grad = ctx.createRadialGradient(490, 512, 20, 490, 512, 230);
  grad.addColorStop(0, 'rgba(12, 14, 16, 0.22)');
  grad.addColorStop(1, 'rgba(12, 14, 16, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(490, 512, 230, 0, Math.PI * 2); ctx.fill();

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ============================================================================
// 055 LIVE BRIDGE TACTICAL CONSOLE (3 Real-Time Canvas Displays)
// ============================================================================
function createBridgeInterior(root, textures) {
  const g = new T.Group();
  g.visible = false;
  // Captain's eye sits at bridgeEye = (0.1296, 0.0961, 0), directly behind the 055 panoramic armored windows
  // (x ≈ 0.1352, y ∈ [0.0924..0.0978]). Gives a clear view over the 1130 CIWS, 64-cell VLS, 130mm gun & bow,
  // with the 3-screen tactical bridge console angled cleanly along the lower third of the viewport!
  const cabMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .68, metalness: .32 });
  const fit = fittings(g, cabMat);

  // Bridge interior enclosure (ceiling, deck floor, aft wall, angled side panels & overhead instrument brow)
  fit.box(0x131920, .122, .0990, 0, .026, .0014, .076);                    // dark anti-glare bridge ceiling
  fit.box(0x0f141a, .122, .0872, 0, .026, .0014, .076);                    // bridge floor
  fit.box(0x171f28, .109, .0932, 0, .0018, .012, .076);                    // aft bulkhead
  // Slim overhead instrument fascia bar right along upper window brow (heading/wind/rudder housing)
  fit.box(0x151d25, .1342, .0980, 0, .0024, .0012, .068, 0, 0, .24);
  fit.box(0x1d7a94, .1331, .0978, 0, .0002, .00045, .0048);                // subtle cyan overhead heading repeater
  fit.box(0x2d404e, .1331, .0978, -.0048, .0002, .0004, .0024);            // port rudder repeater
  fit.box(0x2d404e, .1331, .0978,  .0048, .0002, .0004, .0024);            // stbd wind repeater

  // Sloped dark-slate PLAN helm & tactical display console tucked cleanly behind the glowing screen plane!
  fit.box(0x18212b, .1343, .09355, 0, .0010, .00135, .048, 0, 0, -.48);    // sloped display desk backing (x front=.1338)
  fit.box(0x10161d, .1345, .0916, 0, .0024, .0036, .068);                  // lower forward console apron
  // Slim low-profile glare-shield hood sitting above the screens (leaves VLS + 130mm gun & screen titles unclipped!)
  fit.box(0x11171e, .1338, .09434, 0, .0010, .00012, .048);
  // Subtle interior side window mullions framing left/right bridge wings (center bay wide open!)
  for (const pz of [-.024, -.0115, -.0048, .0048, .0115, .024]) {
    fit.box(0x161e26, .1348, .0956, pz, .0005, .0056, .00038, 0, 0, -.22);
  }
  // Low-profile twin engine telegraph throttles tucked cleanly to port side of displays (never blocks screen!)
  fit.box(0x242e38, .1332, .09355, -.0029, .0007, .00045, .0008);
  fit.rod(0x8a97a3, .1332, .09375, -.00308, .13345, .09412, -.00308, .00006);
  fit.rod(0x8a97a3, .1332, .09375, -.00272, .13345, .09412, -.00272, .00006);
  fit.ball(0xc93a2b, .13345, .09415, -.00308, .00011, .00009, .00011);
  fit.ball(0xc93a2b, .13345, .09415, -.00272, .00011, .00009, .00011);
  // Starboard bridge communication handset & autopilot knob cluster
  fit.box(0x242e38, .1332, .09355, .0029, .0007, .00045, .0008);
  fit.cyl(0x526270, .1332, .09385, .0029, .00028, .00022, .00028);
  fit.finish(false);

  // Live CanvasTexture spanning the 3 slanted bridge tactical displays (Radar | Weapons/VLS | Hull/Damage)
  // Positioned proudly IN FRONT of the desk backing at x = .13345, y = .09370 (zero z-fighting or occlusion!)
  const canvas = document.createElement('canvas');
  canvas.width = 1152; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const screenTex = new T.CanvasTexture(canvas);
  screenTex.colorSpace = T.SRGBColorSpace;
  screenTex.anisotropy = 4;
  textures.push(screenTex);

  const screenMat = new T.MeshBasicMaterial({ map: screenTex });
  const screenPlane = new T.PlaneGeometry(.0045, .00096);
  const screenMesh = new T.Mesh(screenPlane, screenMat);
  screenMesh.position.set(.13345, .09360, 0);
  screenMesh.rotation.order = 'YXZ';
  screenMesh.rotation.y = -Math.PI / 2; // face -X (toward captain)
  screenMesh.rotation.x = -.46;         // tilt ~26° up directly perpendicular to captain's line of sight!
  g.add(screenMesh);

  let lastDraw = -1;
  function drawScreens(time, unit, battle) {
    if (time - lastDraw < .095) return;
    lastDraw = time;
    ctx.fillStyle = '#040e16';
    ctx.fillRect(0, 0, 1152, 256);

    // Three wide crisp tactical bezels: [10..374] Radar, [392..758] Weapons/VLS, [776..1142] Hull & Threat
    const panels = [[10, 8, 366, 240, '战术雷达 · 航迹'], [392, 8, 368, 240, '武器与导弹单元'], [776, 8, 366, 240, '舰体损管与防空']];
    for (const [x, y, w, h, title] of panels) {
      ctx.fillStyle = '#061520';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#2482a1';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = '#0d2e42';
      ctx.fillRect(x, y, w, 30);
      ctx.fillStyle = '#9cf5ff';
      ctx.font = '700 16px "Desk Sans",system-ui,sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(title, x + 12, y + 21);
    }

    // --- PANEL 1: Live PPI Tactical Radar + Missile Tracks ---
    const cx = 193, cy = 144, R = 88;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#031018'; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    ctx.strokeStyle = 'rgba(78, 212, 245, 0.28)'; ctx.lineWidth = 1.4;
    for (const r of [29, 58, 87]) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); }
    ctx.beginPath();
    ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy);
    ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R);
    ctx.stroke();
    const sweepA = (time * 1.6) % (Math.PI * 2) - Math.PI / 2;
    ctx.strokeStyle = 'rgba(110, 255, 220, 0.75)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(sweepA) * R, cy + Math.sin(sweepA) * R); ctx.stroke();

    if (unit && battle) {
      const yaw = unit.a || 0, s = Math.sin(yaw), c = Math.cos(yaw);
      const scale = R / Math.max(40, unit.T?.mast || 80);
      for (const t of battle.veh || []) {
        if (!t.alive || t === unit || !t.T?.ship || t.hid) continue;
        if (t.team !== unit.team && !visible(t, unit.team)) continue;
        const dx = t.x - unit.x, dz = t.z - unit.z;
        const sx = cx + (c * dz - s * dx) * scale;
        const sy = cy - (c * dx + s * dz) * scale;
        if (t.team !== unit.team && !plotted(t)) {
          ctx.strokeStyle = '#ffd76a'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(sx, sy); ctx.stroke(); ctx.setLineDash([]);
          continue;
        }
        ctx.fillStyle = t.team === unit.team ? '#68d5ff' : (t === unit.hand?.lock ? '#ffe44d' : '#ff6b57');
        ctx.beginPath(); ctx.arc(sx, sy, t === unit.hand?.lock ? 6 : 4.5, 0, Math.PI * 2); ctx.fill();
      }
      for (const m of battle.shots || []) {
        if (!m.asm && !m.sam && m.kind !== 'torpedo') continue;
        const dx = m.x - unit.x, dz = m.z - unit.z;
        const sx = cx + (c * dz - s * dx) * scale;
        const sy = cy - (c * dx + s * dz) * scale;
        ctx.fillStyle = m.team === unit.team ? '#7ef5a8' : '#ff9a3c';
        ctx.fillRect(sx - 3, sy - 3, 6, 6);
      }
    }
    ctx.fillStyle = '#e8fbff';
    ctx.beginPath(); ctx.moveTo(cx, cy - 8); ctx.lineTo(cx + 5, cy + 5); ctx.lineTo(cx, cy + 2); ctx.lineTo(cx - 5, cy + 5); ctx.closePath(); ctx.fill();
    ctx.restore();
    const emconOn = unit ? !!unit.emit : true;
    ctx.fillStyle = emconOn ? '#6cf7b0' : '#ffd25a';
    ctx.font = '700 14px "Desk Sans",system-ui,sans-serif';
    ctx.fillText(emconOn ? '雷达开机' : '电磁静默', 22, 238);
    if (unit) {
      const hdg = ((Math.round((unit.a || 0) * 180 / Math.PI) + 90) % 360 + 360) % 360;
      ctx.fillStyle = '#9fe9ff';
      ctx.textAlign = 'right';
      ctx.fillText(`航向 ${String(hdg).padStart(3, '0')}°`, 364, 238);
    }

    // --- PANEL 2: Weapons & 112-Cell VLS Ammo Status ---
    ctx.textAlign = 'left';
    const arms = unit?.T?.arms || [{ name: '鹰击-18A', count: 28 }, { name: '鹰击-17', count: 3 }, { name: '鹰击-20', count: 3 }];
    let py = 58;
    arms.forEach((a, i) => {
      const cur = unit ? (i === unit.pick ? unit.racks : unit.stores?.[i]?.racks ?? a.count) : a.count;
      const sel = unit ? i === unit.pick : i === 0;
      ctx.fillStyle = sel ? '#ffe680' : '#b7e7f7';
      ctx.font = '700 16px "Desk Sans",system-ui,sans-serif';
      ctx.fillText((sel ? '▶ ' : '  ') + a.name, 404, py);
      ctx.textAlign = 'right';
      ctx.fillText(`${cur} / ${a.count}`, 746, py);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#113040';
      ctx.fillRect(406, py + 7, 338, 8);
      ctx.fillStyle = cur > 0 ? (sel ? '#ffcf54' : '#43c8e8') : '#5e2c2c';
      ctx.fillRect(406, py + 7, 338 * Math.max(0, Math.min(1, cur / Math.max(1, a.count))), 8);
      py += 34;
    });
    const sams = unit?.T?.sams || [{ name: '海红旗-9B', count: 22 }, { name: '海红旗-10', count: 18 }];
    sams.forEach((s, i) => {
      const cur = unit?.cells ? unit.cells[i] : s.count;
      ctx.fillStyle = '#97f2c4';
      ctx.font = '700 15px "Desk Sans",system-ui,sans-serif';
      ctx.fillText(s.name, 406, py + 2);
      ctx.textAlign = 'right';
      ctx.fillText(`${cur} / ${s.count}`, 746, py + 2);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#113040';
      ctx.fillRect(406, py + 7, 338, 7);
      ctx.fillStyle = cur > 0 ? '#4be09b' : '#5e2c2c';
      ctx.fillRect(406, py + 7, 338 * Math.max(0, Math.min(1, cur / Math.max(1, s.count))), 7);
      py += 31;
    });

    // --- PANEL 3: Hull Damage Schematic & Inbound Threat ---
    const hpRatio = unit ? Math.max(0, Math.min(1, unit.hp / Math.max(1, unit.max))) : 1;
    const hullCol = hpRatio > .65 ? '#4ce39e' : hpRatio > .35 ? '#f5c249' : '#ff5b4a';
    ctx.save();
    ctx.translate(1038, 134);
    ctx.fillStyle = 'rgba(20, 62, 78, 0.55)';
    ctx.strokeStyle = hullCol;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -76); ctx.lineTo(18, -32); ctx.lineTo(22, 54); ctx.lineTo(17, 74);
    ctx.lineTo(-17, 74); ctx.lineTo(-22, 54); ctx.lineTo(-18, -32); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = hullCol;
    ctx.globalAlpha = .32;
    ctx.fillRect(-10, -44, 20, 22);
    ctx.fillRect(-14, -14, 28, 42);
    ctx.fillRect(-12, 34, 24, 16);
    ctx.globalAlpha = 1;
    ctx.restore();

    ctx.fillStyle = hullCol;
    ctx.font = '700 24px "Desk Sans",system-ui,sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`舰体 ${Math.ceil(hpRatio * 100)}%`, 792, 74);
    ctx.fillStyle = '#9fe9ff';
    ctx.font = '600 15px "Desk Sans",system-ui,sans-serif';
    ctx.fillText(`干扰弹 ${unit ? unit.flares : 4}`, 792, 108);
    ctx.fillText('1130 近防就绪', 792, 134);
    ctx.fillText('101 南昌舰', 792, 160);
    let inbound = 0;
    if (unit && battle?.shots) {
      for (const s of battle.shots) if (s.asm && s.tgt === unit && s.team !== unit.team && !s.fooled && !s.down) inbound++;
    }
    ctx.fillStyle = inbound ? '#ff6452' : '#6cf7b0';
    ctx.font = '700 17px "Desk Sans",system-ui,sans-serif';
    ctx.fillText(inbound ? `⚠ 来袭导弹 ×${inbound}` : '防空警戒正常', 792, 228);

    screenTex.needsUpdate = true;
  }

  return { group: g, drawScreens };
}

// ============================================================================
// TYPE 055 (NANCHANG) HERO DESTROYER
// ============================================================================
function warship055(root, data, textures) {
  const burnU = { value: 0 };
  const hullMat = navalMaterial(burnU);
  const bridgeGlassMat = new T.MeshStandardMaterial({
    color: 0x0b1f29, transparent: true, opacity: .88, roughness: .07, metalness: .42,
    envMapIntensity: 1.9, depthWrite: false, side: T.DoubleSide,
  });

  const pivots = data.pivots || {
    turret: [.3185, .0489, .0008],
    gun:    [.3254, .0611, .0008],
    ciws:   [.1765, .0630, .0004],
    hq10:   [-.3356, .0654, -.0012],
    radar:  [.1155, .1127, -.0148],
  };

  // Assemble DWV1 parts with clean hierarchy: turret -> gun, plus ciws, hq10, radar, bridge_glass
  const nodes = {};
  const addPart = (key, parent, pivot = [0, 0, 0], mat = hullMat) => {
    const p = data.parts[key];
    if (!p) return null;
    const mesh = new T.Mesh(geometry(p), mat);
    mesh.castShadow = key !== 'bridge_glass';
    mesh.receiveShadow = true;
    const joint = new T.Group();
    joint.position.set(pivot[0], pivot[1], pivot[2]);
    mesh.position.set(-pivot[0], -pivot[1], -pivot[2]);
    joint.add(mesh);
    parent.add(joint);
    nodes[key] = joint;
    return joint;
  };

  addPart('hull', root, [0, 0, 0], hullMat);
  addPart('bridge_glass', root, [0, 0, 0], bridgeGlassMat);
  const turret = addPart('turret', root, pivots.turret, hullMat);
  if (turret && data.parts.gun) {
    const gp = pivots.gun, tp = pivots.turret;
    const gunMesh = new T.Mesh(geometry(data.parts.gun), hullMat);
    gunMesh.castShadow = gunMesh.receiveShadow = true;
    const gunJoint = new T.Group();
    gunJoint.position.set(gp[0] - tp[0], gp[1] - tp[1], gp[2] - tp[2]);
    gunMesh.position.set(-gp[0], -gp[1], -gp[2]);
    gunJoint.add(gunMesh);
    turret.add(gunJoint);
    nodes.gun = gunJoint;
  }
  addPart('ciws', root, pivots.ciws, hullMat);
  addPart('hq10', root, pivots.hq10, hullMat);
  addPart('radar', root, pivots.radar, hullMat);

  // --- 112 Articulated Parametric VLS Cells (64 Forward + 48 Aft via 2 InstancedMeshes!) ---
  const vlsCoords = [...(data.vls?.fwd || []), ...(data.vls?.aft || [])];
  const cellCount = vlsCoords.length;
  const cellW = .0058, cellH = .0011, cellD = .0048;
  const wellGeo = new T.BoxGeometry(cellW * .94, .0016, cellD * .94);
  const wellMat = new T.MeshBasicMaterial({ color: 0xffffff });
  const wells = new T.InstancedMesh(wellGeo, wellMat, cellCount);
  wells.receiveShadow = false;

  // Armored beveled VLS hatch pivoted at its aft edge (-cellW/2) so rotation.z opens cleanly!
  const hatchGeo = new T.BoxGeometry(cellW * .86, cellH, cellD * .84).translate(cellW * .43, cellH * .5, 0);
  const hatchMat = new T.MeshStandardMaterial({ color: 0x6a747e, roughness: .46, metalness: .36 });
  const hatches = new T.InstancedMesh(hatchGeo, hatchMat, cellCount);
  hatches.castShadow = hatches.receiveShadow = true;

  const dummy = new T.Object3D();
  const baseWellCol = new T.Color(0x14191e), hotWellCol = new T.Color(0xff7d2b), tmpCol = new T.Color();
  const cellState = vlsCoords.map(([x, y, z], i) => {
    dummy.position.set(x, y - .0002, z);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    wells.setMatrixAt(i, dummy.matrix);
    wells.setColorAt(i, baseWellCol);
    dummy.position.set(x - cellW * .44, y + .0004, z);
    dummy.updateMatrix();
    hatches.setMatrixAt(i, dummy.matrix);
    return { x, y, z, openedAt: -99 };
  });
  wells.instanceMatrix.needsUpdate = true;
  if (wells.instanceColor) wells.instanceColor.needsUpdate = true;
  hatches.instanceMatrix.needsUpdate = true;
  root.add(wells, hatches);

  // --- Parametric Deck & Hull Fittings (1 draw call: railings, ladders, life rafts, bollards, anchors, mast details) ---
  const trimMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .52, metalness: .34 });
  const fit = fittings(root, trimMat);
  const addRail = (pts, h = .0062, tint = 0x8e99a4) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0, z0] = pts[i], [x1, y1, z1] = pts[i + 1];
      const len = Math.hypot(x1 - x0, z1 - z0);
      const steps = Math.max(2, Math.round(len / .012));
      for (const kh of [.52, 1.0]) fit.rod(tint, x0, y0 + h * kh, z0, x1, y1 + h * kh, z1, .00038);
      for (let k = 0; k <= steps; k++) {
        const f = k / steps;
        const x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f, z = z0 + (z1 - z0) * f;
        fit.rod(tint, x, y, z, x, y + h, z, .00045);
      }
    }
  };
  for (const s of [-1, 1]) {
    // Forecastle & main weather-deck guardrails following bow flare
    addRail([
      [.485, .0485, s * .005], [.420, .0472, s * .025], [.340, .0462, s * .042],
      [.220, .0454, s * .053], [.040, .0454, s * .058], [-.250, .0454, s * .056],
    ]);
    // Bridge wing & upper superstructure guardrails
    addRail([[.136, .102, s * .042], [.080, .102, s * .042], [.080, .102, s * .018]], .0052);
    // White cylindrical inflatable life-raft canisters on grey steel cradles (4 per side)
    for (let i = 0; i < 4; i++) {
      const rx = -.025 - i * .018, ry = .052, rz = s * .052;
      fit.box(0x525c66, rx, ry - .0025, rz, .009, .002, .004);
      fit.cyl(0xdce3ea, rx, ry, rz, .0038, .0088, .0038, 0, 0, Math.PI / 2);
      fit.box(0x283038, rx - .0022, ry, rz, .0008, .0041, .0041);
      fit.box(0x283038, rx + .0022, ry, rz, .0008, .0041, .0041);
    }
    // Inclined exterior deck ladders seated cleanly against superstructure steps (away from deck rails)
    for (const [lx, ly0, ly1, lz] of [[.200, .0454, .0592, s * .026], [-.135, .0454, .067, s * .040]]) {
      fit.rod(0x7c8792, lx, ly0, lz - .0016, lx - .007, ly1, lz - .0016, .0004);
      fit.rod(0x7c8792, lx, ly0, lz + .0016, lx - .007, ly1, lz + .0016, .0004);
      for (let r = 1; r <= 6; r++) {
        const f = r / 7;
        fit.box(0x4b545e, lx - .007 * f, ly0 + (ly1 - ly0) * f, lz, .0016, .00045, .0032);
      }
    }
    // Forecastle heavy anchor chains, capstan drums & twin mooring bollards
    fit.rod(0x23272c, .445, .0478, s * .011, .388, .0468, s * .014, .0013);
    fit.cyl(0x2c3239, .385, .0488, s * .014, .0055, .0042, .0055);
    for (const [bx, bz] of [[.442, .016], [.395, .027], [.348, .037], [-.445, .042], [-.478, .034]]) {
      const by = bx < -.35 ? .0322 : .0468;
      fit.box(0x3a434c, bx, by, s * bz, .0065, .0012, .0034);
      fit.cyl(0x242a30, bx - .0016, by + .0018, s * bz, .0018, .0030, .0018);
      fit.cyl(0x242a30, bx + .0016, by + .0018, s * bz, .0018, .0030, .0018);
    }
    // Navigation lights (port red, starboard green) + mast whip antennas
    fit.ball(s < 0 ? 0xd9362b : 0x26b858, .122, .1015, s * .044, .0012, .0012, .0012);
    fit.rod(0x525d68, .052, .162, s * .016, .048, .195, s * .022, .00038);
  }
  // Bow jackstaff & integrated mast top lightning/IFF whip
  fit.rod(0x88939e, .492, .049, 0, .495, .068, 0, .0005);
  fit.rod(0x6c7782, .054, .206, 0, .054, .225, 0, .00045);
  // Recessed dark twin hangar bay backing plates so doors show realistic depth
  fit.box(0x14191f, -.363, .043, -.018, .002, .020, .022);
  fit.box(0x14191f, -.363, .043,  .018, .002, .020, .022);
  fit.finish(true);

  // --- Procedural Crisp Flight Deck Markings (bow hull number '101' is built conformally into the DWV1 bow!) ---
  const deckTex = makeFlightDeckTexture();
  textures.push(deckTex);
  const deckMat = new T.MeshStandardMaterial({
    map: deckTex, transparent: true, roughness: .86, metalness: .06,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  });
  const deckPlane = new T.Mesh(new T.PlaneGeometry(.124, .090).rotateX(-Math.PI / 2), deckMat);
  deckPlane.position.set(-.433, .0316, 0);
  deckPlane.receiveShadow = true;
  root.add(deckPlane);

  // --- Live 055 Bridge Interior ---
  const bridgeRig = createBridgeInterior(root, textures);
  root.add(bridgeRig.group);

  let dirtyVls = false;
  let lastOpenedIdx = -1;

  return {
    // Ship-local camera position inside the bridge directly behind the panoramic forward windows
    bridgeEye: { x: .1296, y: .0961, z: 0 },
    openCell(wx, wz, u, time) {
      if (!cellCount) return;
      // Convert world launch point (wx, wz) to ship-local normalized (lx, lz)
      const dx = wx - u.x, dz = wz - u.z;
      const ca = Math.cos(u.a), sa = Math.sin(u.a), S = u.T.size || 1.6;
      const lx = (dx * ca + dz * sa) / S;
      const lz = (-dx * sa + dz * ca) / S;
      // Pick closest currently-closed cell so salvos ripple across adjacent hatches!
      let best = -1, bd = 1e9;
      for (let i = 0; i < cellCount; i++) {
        const c = cellState[i];
        if (time - c.openedAt < 2.2) continue;
        const d = Math.hypot(c.x - lx, c.z - lz) + (i === lastOpenedIdx ? .04 : 0);
        if (d < bd) { bd = d; best = i; }
      }
      if (best < 0) best = (lastOpenedIdx + 1) % cellCount;
      cellState[best].openedAt = time;
      lastOpenedIdx = best;
      dirtyVls = true;
    },
    update({ time = 0, burn = 0, turret: tur = 0, gun = 0, bridge = false, unit, battle }) {
      burnU.value = burn;
      if (nodes.turret) nodes.turret.rotation.y = tur;
      if (nodes.gun)    nodes.gun.rotation.z = Math.max(-.08, Math.min(.75, gun));
      if (nodes.radar)  nodes.radar.rotation.y = time * 2.4;
      if (nodes.ciws)   nodes.ciws.rotation.y = Math.sin(time * .65) * .45;
      if (nodes.hq10)   nodes.hq10.rotation.y = Math.sin(time * .42 + 1.4) * .32;

      // Toggle bridge interior & hide reflective exterior glass while inside so the foredeck stays crystal-clear
      bridgeRig.group.visible = !!bridge;
      if (nodes.bridge_glass) nodes.bridge_glass.visible = !bridge;
      if (bridge) bridgeRig.drawScreens(time, unit, battle);

      // Animate any recently fired VLS hatches opening/closing + brief exhaust glow
      if (dirtyVls) {
        let anyActive = false;
        for (let i = 0; i < cellCount; i++) {
          const c = cellState[i];
          const age = time - c.openedAt;
          if (age < 0 || age > 3.1) continue;
          let open = 0;
          if (age < .22) open = age / .22;
          else if (age < 2.35) open = 1;
          else if (age < 2.95) open = 1 - (age - 2.35) / .6;
          if (age <= 3.0) anyActive = true;
          dummy.position.set(c.x - cellW * .44, c.y + .0004, c.z);
          dummy.rotation.set(0, 0, open * 1.42);
          dummy.updateMatrix();
          hatches.setMatrixAt(i, dummy.matrix);
          const glow = age < .85 ? Math.max(0, 1 - age / .85) : 0;
          tmpCol.copy(baseWellCol).lerp(hotWellCol, glow * glow);
          wells.setColorAt(i, tmpCol);
        }
        hatches.instanceMatrix.needsUpdate = true;
        if (wells.instanceColor) wells.instanceColor.needsUpdate = true;
        dirtyVls = anyActive;
      }
    },
  };
}

// ============================================================================
// PUBLIC LOADER
// ============================================================================
export async function loadHero(id, phone = false) {
  if (id !== 'j20' && id !== 'nanchang') throw new Error('Unknown close-up: ' + id);
  const root = new T.Group(), textures = [];
  function dispose() {
    root.removeFromParent();
    const resources = new Set(textures);
    root.traverse(o => {
      if (o.isMesh) {
        resources.add(o.geometry);
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) resources.add(m);
      }
    });
    for (const item of resources) { item.image?.close?.(); item.dispose(); }
  }
  try {
    const data = await packet(id);
    if (id === 'j20') {
      const specs = [
        ['j20_hero_a.webp', true,  phone ? 1024 : 0],
        ['j20_hero_n.webp', false, phone ? 1024 : 0],
        ['j20_hero_m.webp', false, phone ? 512  : 0],
      ];
      const images = await Promise.allSettled(specs.map(([f, col, dim]) => picture(f, col, dim)));
      for (const im of images) if (im.status === 'fulfilled') textures.push(im.value);
      const err = images.find(im => im.status === 'rejected');
      if (err) throw err.reason;
      return { root, dispose, ...airframe(root, data.parts, ...textures) };
    }
    return { root, dispose, ...warship055(root, data, textures) };
  } catch (error) {
    dispose();
    throw error;
  }
}
