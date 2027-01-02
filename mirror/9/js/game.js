// The battle made visible: turns what battle.js decides into vehicles, flashes, explosions, wrecks and sounds on the real table.
import * as THREE from 'three';
import {diversions} from './diversion-view.js';
import { gunPort } from './arsenal.js';
import { Field } from './field.js';
import { TYPES, JET, FIRE } from './battle.js';
import { SquadBattle } from './squads.js';
import { Troops } from './troops.js';
import { buildVehicle, wreck, chunks, shards, without, drop, TEAM } from './models.js';
import { Powers } from './powers.js';
import { FX, Rigid, unlike } from './fx.js'; import { roofMount, contactPoints } from './contact.js';
import { World, Marks, Stripes } from './render.js';
import { Motes } from './motes.js';
import { Wakes } from './wakes.js'; import { Flags } from './flags.js';
import { Flames, Rush } from './jetfire.js';
import { Trails, SMOKE, VAPOUR, HAZE, ARC, ROPE, PILLAR } from './trails.js';
const SINGLE = new Set(['j10', 'f16c', 'f35', 'f35b', 'f35c', 'f2a', 'mirage', 'gripen']);

const V3 = THREE.Vector3, rand = Math.random, clamp = (v, a, b) => v < a ? a : v > b ? b : v, Y = new V3(0, 1, 0);
const wrap = a => { a %= 6.283185307; return a > Math.PI ? a - 6.283185307 : a < -Math.PI ? a + 6.283185307 : a; };
const hex = c => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
const RING = TEAM.map(t => hex(t.ui));

// A heavy machine gun on a pintle, a few centimetres long at real size, built from plain solids. Returns [gun, mount].
function roofGuns(max) {
  const box = (x, y, z, w, h, d) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), rod = (x0, x1, y, z, r, k = 8) => new THREE.CylinderGeometry(r, r, x1 - x0, k).rotateZ(-Math.PI / 2).translate((x0 + x1) / 2, y, z);
  const fuse = L => { const g = new THREE.BufferGeometry(), I = []; let n = 0; for (const q of L) n += q.attributes.position.count; for (const k of ['position', 'normal']) { const a = new Float32Array(n * 3); let o = 0; for (const q of L) { a.set(q.attributes[k].array, o); o += q.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(a, 3)); } let b = 0; for (const q of L) { for (const i of q.index.array) I.push(i + b); b += q.attributes.position.count; } g.setIndex(I); return g; };
  const gun = fuse([box(-.01, 0, 0, .115, .032, .026), box(-.075, .002, 0, .018, .022, .034), rod(.045, .13, .003, 0, .0105), rod(.13, .205, .003, 0, .0062), rod(.2, .222, .003, 0, .0096), box(.012, -.004, .034, .05, .04, .034), box(.05, .012, -.026, .005, .06, .026), box(.05, .012, .064, .005, .06, .026), box(.05, -.02, .019, .005, .016, .116), box(.0, .021, 0, .03, .008, .008)]);
  const mount = fuse([new THREE.CylinderGeometry(.012, .017, .062, 8).translate(0, -.031, 0), new THREE.CylinderGeometry(.034, .038, .012, 14).translate(0, -.056, 0), box(0, -.018, .016, .03, .022, .005), box(0, -.018, -.016, .03, .022, .005)]);
  const mat = new THREE.MeshStandardMaterial({ color: '#34362f', roughness: .5, metalness: .65 }); return [gun, mount].map(g => { const m = new THREE.InstancedMesh(g, mat, max); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; return m; });
}

/** black oil smoke that leans with the wind and stands for seconds; bad: 0 a wisp, 1 a pillar */
const F_smoke=(F,x,y,z,bad)=>{const c=.13-.07*bad;F.puffs.put(x,y,z,.16+rand()*.1,.62+.3*bad+rand()*.2,.05*(rand()-.5),2.6+2.2*bad+rand(),c,c*.97,c*.93,.3+.42*bad,.1,.42+.55*bad,.12);};
export class Game {
  constructor({ renderer, lib, fxData, audio, external = true, onEvent = () => { } }) {
    this.r = renderer; this.lib = lib; this.fxData = fxData; this.audio = audio; this.onEvent = onEvent; this.world = new World(renderer, { external }); this.scene = this.world.scene; this.cam = this.world.cam;
    this.time = 0; this.speed = 1; this.slow = 0; this.sel = new Set(); this.vis = new Map(); this.made = []; this.wrecks = []; this.jets = new Map(); this.aim = null; this.t1 = new V3(); this.t2 = new V3(); this.t3 = new V3(); this.q = new THREE.Quaternion();
    this.marks = new Marks(this.scene, 620); this.stripes = new Stripes(this.scene); this.motes = new Motes(this.scene); this.trails = new Trails(this.scene); this.flames = new Flames(this.scene); this.rush = new Rush(this.scene); this.wakes = new Wakes(this.scene); this.flags = new Flags(this.scene); this.powers = new Powers(this.scene, this); this.me = 0; this.duel = null; this.heard = (k, e) => { try { this['on_' + k]?.(e); } catch (x) { console.error('picture', k, x); } };          // it is called in the middle of a step: an error in the picture must not cut the step short, or two phones compute two battles
    this.ring = RING; this.troops = lib.soldier === null ? null : new Troops(this, lib.soldier);
    const rg = new THREE.CylinderGeometry(.028, .034, .26, 8).rotateZ(-Math.PI / 2), nose = new THREE.ConeGeometry(.028, .07, 8).rotateZ(-Math.PI / 2).translate(.165, 0, 0); const n = rg.attributes.position.count + nose.attributes.position.count, g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal']) { const a = new Float32Array(n * 3); a.set(rg.attributes[k].array); a.set(nose.attributes[k].array, rg.attributes[k].array.length); g.setAttribute(k, new THREE.BufferAttribute(a, 3)); } g.setIndex([...rg.index.array, ...Array.from(nose.index.array, i => i + rg.attributes.position.count)]);
    this.ammo = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: '#8a8d86', roughness: .5, metalness: .4 }), 90); this.ammo.count = 0; this.ammo.frustumCulled = false; this.ammo.castShadow = true; this.scene.add(this.ammo);
    this.guns = roofGuns(64); this.scene.add(...this.guns);
    this.path = this.makePath(); this.scene.add(this.path);
  }
  // the true end of every barrel, for shells and flashes; and the best place on every roof for the machine gun
  tips(names) {
    const all = names.map(n => [n, this.lib[n]]).filter(q => q[1]); for (const [n, M] of all) if (TYPES[n]?.guns && M.parts.mg0) { const g = M.parts.mg0.pivot, t = M.parts.turret.pivot; TYPES[n].mg = [g[0] - t[0], g[1], 0, t[0], t[2], 0]; }
    for (const [n, M] of all) {
      if (TYPES[n]?.hatch && M.parts.turret) { const q = TYPES[n].hatch, t = M.parts.turret.pivot; TYPES[n].mg = [q[0], q[1], q[2], t[0], t[2], 0]; continue; } const T = TYPES[n], cab = n === 'rocket' || !M.parts?.turret, t = cab ? M.parts?.hull : M.parts.turret; if (T?.perch) { const q = T.perch; T.mg = [0, q[1], 0, q[0], q[2], 1]; continue; } if (!T || T.air || T.noAA || T.guns || !t) continue; 
      const best = roofMount(t,cab);
      if (best) T.mg = cab ? [0, t.pivot[1] + best[1] + .062, 0, t.pivot[0] + best[0], t.pivot[2] + best[2], 1] : [best[0], t.pivot[1] + best[1] + .062, best[2], t.pivot[0], 0, 0];
    }
    for (const [n, M] of all) { const T = TYPES[n]; if (!T) continue; const g = M.parts.gun, t = M.parts.turret; if (!g || !t) continue; const b = g.g.boundingBox, e = g.ext; T.tip = { tx: t.pivot[0], gx: g.pivot[0] - t.pivot[0], y: g.pivot[1], len: M.muzzle?.x ?? b.max.x * e, cy: M.muzzle?.y ?? (b.max.y + b.min.y) / 2 * e, w: Math.max(b.max.z, -b.min.z) * e, z: (b.max.z + b.min.z) / 2 * e }; }
  }

  // ---- table ----
  setSurface(surface, tank) {
    this.clear(); this.used = false;                          // first: the pieces of the last fight are listed in the old `rigid`
    if (surface.water) { surface.water.unit=tank; surface.water.fleet=this.vis; }
    this.surface = surface; this.tank = tank; this.field = new Field(surface, tank); this.world.setField(this.field, surface, tank); this.marks.setField(this.field); this.toLocal = surface.toWorld ? new THREE.Matrix4().fromArray(surface.toWorld).invert() : null;
    if (this.fx) this.fx.reset(this.field); else this.fx = new FX({ scene: this.scene, renderer: this.r, defs: this.fxData.defs, T: this.fxData.T, field: this.field }); this.rigid = new Rigid(this.field, this.fx);
  }
  clear() {
    this.releaseHero();
    if (this.line) this.line.visible = false; this.hold = false; this.lifted = null; this.troops?.clear(); for (const v of this.vis.values()) this.scene.remove(v.root); this.vis.clear(); for (const w of this.wrecks) this.scene.remove(w.root); this.wrecks = []; if (this.rigid) { for (const b of this.rigid.L) this.scene.remove(b.obj); this.rigid.L = []; } for (const j of this.jets.values()) this.scene.remove(j.root); this.jets.clear(); this.sel.clear(); this.aim = null; this.battle = null; this.later = []; this.slugs = [];
    if (this.ammo) this.ammo.count = 0; this.fx?.empty(); this.trails?.clear(); this.wakes?.clear(); this.flags?.clear(); this.powers.clear(); for (const v of this.made) { for (const g of v.own || []) drop(g); v.mat.dispose(); v.discs?.[0].material.dispose(); } this.made = [];                   // every vehicle has its own materials; the shapes and pictures are shared
    const u = this.world.u; for (const k of ['uShock', 'uLp']) for (const q of u[k].value) q.w = 0; for (const q of u.uShade.value) q.w = 0;   // no light, shade or shock wave of the last fight stays on the camera picture
  }
  /** 0: the own side, 1: the enemy. The own one is always blue, whichever army of the two it is */
  look(team) { return team ^ this.me; }
  /** what the player tells his units: at once, or, with a second player, on both phones a moment later */
  command(c) { this.onEvent?.('ordered', c); return this.duel ? this.duel.send(c) : !!this.battle?.command(this.me, c); }
  // o.me: the side the player leads; o.duel: the fight is shared with another phone; o.quiet: it is computed first, and shown by present()
  start(o = {}) {
    this.me = o.me || 0; this.duel = o.duel || null; this.ring = this.me ? [RING[1], RING[0]] : RING;
    if (this.used) this.setSurface(this.surface, this.tank); this.used = true; this.later = []; this.slow = 0; this.lastKill = null;
    const p = this.cam.position; this.battle = new SquadBattle(this.field, { seed: o.seed ?? (rand() * 1e9 | 0), viewer: [p.x, p.z], human: 0, ...o, emit: o.quiet ? () => { } : this.heard }); if (o.quiet) { this.hold = false; this.deploy = 0; return this.battle; }
    this.hold = !!o.hold; const t = this.bring(o.hold ? this.me : null); this.deploy = o.hold ? 1e9 : t; if (o.hold) this.border(); this.world.bakeEnv(); this.r.shadowMap.needsUpdate = true; return this.battle;
  }
  /** a fight that was computed without a picture is shown as it stands now */
  present() {
    const B = this.battle; B.notify = this.heard; if (this.field.liveRows) this.on_cover(); for (const u of B.veh) if (u.alive) { const v = this.addUnit(u, 0); v.fall = 0; v.landed = v.settled = true; v.rise = 1; } else if (!u.air && u.type !== 'biker' && !u.T.walk) this.ruin(u); for (const u of B.men) if (u.alive) this.troops.add(u, 0);
    for (const s of B.shields) if (s.alive) this.powers.shield(s); for (const f of B.fires) this.on_ignite({ f }); for (const jet of B.jets) this.on_jet({ jet }); this.world.bakeEnv(); this.r.shadowMap.needsUpdate = true; if (B.over) this.on_over(B.over); this.onEvent('present');
  }
  /** a tank that was destroyed while nobody looked: burnt out, without its turret */
  ruin(u) { const v = this.addUnit(u, 0), W = wreck(v.M, v.seed), hull = v.parts.hull.children[0]; if (v.turret) { v.turret.visible = false; v.turret = v.gun = null; } hull.geometry = W.g; v.fall = 0; v.landed = v.dead = v.root.visible = true; v.root.position.set(u.x, u.y, u.z); v.mat.side = THREE.DoubleSide; v.mat.needsUpdate = true; v.u.uPower.value = 0; v.burn = 1; v.t = 6; v.hot = 0; v.burnFor = 4; v.seat = { r: u.roll, p: u.pitch, y: u.y }; this.vis.delete(u.id); this.wrecks.push(v); this.world.scorch(u.x, u.y, u.z, u.T.size, .9); }
  /** the units of one side, or of both, drop onto the table; returns how long that takes */
  bring(team) {
    let i = 0, j = 0; for (const u of this.battle.veh) if (team == null || u.team === team) this.addUnit(u, .15 + .07 * i++ + (u.air ? .7 : 0)); for (const q of this.battle.squads) if (team == null || q.team === team) { const w = .2 + .06 * (j++ % 20); q.men.forEach((u, k) => this.troops.add(u, w + .05 * k)); } return .15 + .07 * i + .8;
  }

  // ---- the player places his units: the enemy is not there yet, nothing moves by itself ----
  release() { if (!this.hold) return; this.hold = false; this.sel.clear(); this.lifted = null; if (this.line) this.line.visible = false; this.deploy = this.bring(1 - this.me); }
  /** the place under a point of the screen, for a unit held there */
  carry(u, x01, y01) { const q = this.pickTable(x01, y01); if (!q || !this.battle.put(u, q[0], q[1])) return; this.lifted = u; }
  foot(u, W, H) { const x = u.man ? u.q.x : u.x, z = u.man ? u.q.z : u.z, v = this.t1.set(x, Math.max(0, this.fx.floor(x, z)), z).project(this.cam); return [(v.x * .5 + .5) * W, (.5 - v.y * .5) * H]; }
  border() {
    const g = this.me ? -1 : 1, H = this.battle.half, h = { x: H.x, z: H.z, dx: H.dx * g, dz: H.dz * g }, f = this.field, reach = k => { let r = 0; while (r < 40 && f.solid(h.x - h.dz * r * k, h.z + h.dx * r * k) > -1e3) r += .1; return r; }, a = reach(1), b = reach(-1), L = a + b, D = 2.4;
    const m = this.line?.material || new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, uniforms: { L: { value: 1 }, D: { value: D }, c: { value: new THREE.Color(...RING[0]) } }, vertexShader: 'varying vec2 p; uniform float L, D; void main(){ p = vec2(position.x * L, (.5 - position.z) * D); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 p; uniform float L, D; uniform vec3 c; void main(){ float e = smoothstep(L * .5, L * .5 - .5, abs(p.x)), w = fwidth(p.x) + .01, s = abs(fract(p.x / .42) - .5) * .42; float dash = smoothstep(.125 + w, .125 - w, s) * smoothstep(.045 + w, .045, abs(p.y - .05)); float g = pow(1. - clamp(p.y / D, 0., 1.), 2.6) * .2; gl_FragColor = vec4(c, (dash * .95 + g * (1. - dash)) * e); }' });
    if (!this.line) { this.line = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m); this.line.renderOrder = 2; this.line.frustumCulled = false; this.scene.add(this.line); }
    m.uniforms.L.value = L; const o = (a - b) / 2, x = h.x - h.dz * o - h.dx * D / 2, z = h.z + h.dx * o - h.dz * D / 2; this.line.position.set(x, .03, z); this.line.rotation.y = Math.atan2(h.dx, h.dz); this.line.scale.set(L, 1, D); this.line.visible = true;
  }
  addUnit(u, delay) {
    const M = u.nano ? this.nano ||= { ...this.lib.hornet, k: TYPES.fpv.size / TYPES.hornet.size * .66 } : u.type === 'fpv' ? this.mini ||= { ...this.lib.hornet, k: TYPES.fpv.size / TYPES.hornet.size } : this.lib[u.type], v = buildVehicle(M, this.look(u.team)); v.unit = u; v.delay = delay; v.fall = u.air || u.T.ship ? 0 : 7.5 + rand() * 1.5; v.vy = 0; v.landed = !!(u.air || u.T.ship); v.settled = !!u.T.ship; v.rec = 0; v.smoke = 0; v.trackS = 0; v.pow = 0; v.hot = 0; v.spun = 0; v.seed = 1 + (rand() * 2 | 0); v.root.visible = false; v.root.rotation.order = 'YZX'; v.left = 1; v.gone = {}; v.own = []; if (u.type === 'fpv') { v.rise = 1; this.warhead(v); } this.scene.add(v.root); this.vis.set(u.id, v); this.made.push(v); return v;
  }

  // ---- helpers ----
  world3(v, node, x, y, z) { node.updateWorldMatrix(true, false); return new V3(x, y, z).applyMatrix4(node.matrixWorld); }
  /** Seen from high above, a jet or a ship would be a few specks. It is drawn
   *  larger there and shrinks to its true size as the view comes down to it. */
  grow(u) {
    if (!u.T.ship && !u.T.plane || this.battle?.driver) return 1;
    const c = this.cam.position, d = Math.hypot(c.x - u.x, c.y - u.y, c.z - u.z) || 1;
    const px = u.T.size * this.cam.projectionMatrix.elements[5] * innerHeight * .5 / d;
    return clamp((u.T.ship ? Math.max(46, innerHeight * .05) : Math.max(24, innerHeight * .031)) / px, 1, u.T.ship ? 3.6 : 14);
  }
  tip(u, side = 0, k = 0, missile = false) {
    const v = this.vis.get(u.id), M = v.M;
    if (u.T.fighter) return this.world3(v, v.body, (missile ? .09 : .41)*u.T.size, missile ? -.08 : .014, missile ? (k%2 ? 1 : -1)*.17*u.T.size : .05);
    if (u.T.ship && missile) return this.world3(v, v.body, .13*u.T.size, .16, k%2 ? -.05 : .05);
    if (v.legs) return this.world3(v, v.turret, .17, 1.10 - .872 + rand() * .13, (side < 0 ? -1 : 1) * (.44 + rand() * .08)); if (u.T.plane) { const b = M.parts.barrel; return side ? this.world3(v, v.body, .2, -.12, side * 1.09) : this.world3(v, v.body, b.pivot[0] + b.g.boundingBox.max.x * b.ext, b.pivot[1], b.pivot[2]); }
    if (u.T.mount) return this.world3(v, v.gun, ...gunPort(u.type,k,missile));
    if (v.gun && (u.type === 'pickup' || u.type === 'mlrs' || u.type === 'tos')) { const many = u.type !== 'pickup', g = M.parts.gun, b = g.g.boundingBox, e = g.ext, r = k => .2 + .6 * k; return this.world3(v, v.gun, b.max.x * e, (b.min.y + (b.max.y - b.min.y) * (many ? r(rand()) : .5)) * e, (b.min.z + (b.max.z - b.min.z) * (many ? r(rand()) : side < 0 ? .22 : .78)) * e); }
    if (v.gun) { const g = M.parts.gun, b = g.g.boundingBox, e = g.ext; const z = u.type === 'flak' ? (side < 0 ? b.min.z : b.max.z) * e * .85 : u.type === 'rocket' ? (rand() - .5) * (b.max.z - b.min.z) * e * .7 : (b.max.z + b.min.z) / 2 * e; const y = u.type === 'rocket' ? (b.min.y + (b.max.y - b.min.y) * (.25 + .5 * rand())) * e : u.type === 'flak' ? (b.max.y * .6 + b.min.y * .4) * e : (v.tipY ??= this.barrelY(M)); return this.world3(v, v.gun, b.max.x * e, y, z); }
    return this.world3(v, v.body, M.size ? .42 * u.T.size : .4, -.07 * u.T.size, side * .7);
  }
  barrelY(M) { if (M.by != null) return M.by; const g = M.parts.gun, p = g.g.attributes.position, mx = g.g.boundingBox.max.x; let s = 0, n = 0; for (let i = 0; i < p.count; i++) if (p.getX(i) > mx - .04) { s += p.getY(i); n++; } return M.by = n ? s / n * g.ext : 0; }
  dir(a, p) { return new V3(Math.cos(a) * Math.cos(p), Math.sin(p), Math.sin(a) * Math.cos(p)); }
  snd(n, p, o) { this.audio?.play(n, p, this.cam, o); }

  // ---- events from the fight ----
  on_fire({ u, g, a, p }) { const v = this.vis.get(u.id), P = this.tip(u), d = this.dir(a, p); v.rec = 1; this.fx.muzzle(P, d, .95, g.big ? 'heavy' : 'shell'); this.snd(g.big ? 'heavy' : 'cannon', P); if (g.kind === 'lob') { const F = this.fx, y = Math.max(0, F.floor(u.x, u.z)); F.dust(u.x, y, u.z, 12, { speed: 1.7, s0: .05, s1: .4, alpha: .26 }); for (let i = 0; i < 9; i++) F.puffs.put(P.x, P.y, P.z, d.x * (.6 + rand() * 1.6) + (rand() - .5) * .6, d.y * (.6 + rand() * 1.4), d.z * (.6 + rand() * 1.6) + (rand() - .5) * .6, 1.2 + rand() * .8, .74, .73, .71, .34, .05, .34, .12); } }
  on_mortar(e) { this.troops.mortar(e); }
  on_burst({ u }) { if (u.T.gun.mini) { const v = this.vis.get(u.id); v.spun = this.time + u.T.gun.spin + u.T.gun.n * u.T.gun.gap; this.snd('flakgun', v.root.position, { v: .8, rate: .98 + rand() * .05 }); return; } if (u.T.plane) { this.snd('minigun', this.vis.get(u.id).root.position, { v: .8, rate: .97 + rand() * .05 }); return; } this.snd('burst', this.vis.get(u.id).root.position, { v: u.air ? .45 : .65, rate: u.air ? 1.25 : 1 }); }
  /** one round of the rotary guns: fire at the mouth now here, now there, brass that falls, thin smoke that stays behind */
  spit(v, u, a, p, side) {
    const F = this.fx, P = this.tip(u, side), d = this.dir(a, p), n = v.shot = (v.shot || 0) + 1; v.rec = .22 + rand() * .2; if (n % 3) F.muzzle(P, d, .85 + rand() * .35, 'round'); if (n % 4 < 2) F.sparks(P.x - d.x * .42, P.y - .05, P.z - d.z * .42, 1, { dir: this.t1.set(-d.z * (side < 0 ? -1 : 1), .5, d.x * (side < 0 ? -1 : 1)).normalize(), cone: .5, speed: 1.5, life: .55, size: .007, col: [1, .78, .36] });
    if (n % 5 === 0) F.puffs.put(P.x, P.y, P.z, d.x * 1.1, d.y * .8 + .15, d.z * 1.1, .7 + rand() * .5, .82, .81, .79, .16, .03, .2, .1); if (n % 9 === 1) F.light(P.x, P.y, P.z, 1, .74, .36, 1.1, .09, 2.2);
  }
  on_round({ u, a, p, side, k }) { const v = this.vis.get(u.id); if (!v) return; if (v.minis) { this.spit(v, u, a, p, side); return; } v.rec = .45; if (v.barrel) { v.whirl = 60; const P = this.tip(u), d = this.dir(a, p); if ((v.shot = (v.shot || 0) + 1) % 2) this.fx.muzzle(P, d, 1.5, 'round'); else { const F = this.fx; F.puffs.put(P.x, P.y, P.z, d.x * 1.4 + u.vx * .5, .1, d.z * 1.4 + u.vz * .5, .5 + rand() * .4, .8, .79, .77, .2, .03, .16, .1); F.sparks(P.x - d.x * .5, P.y - .03, P.z - d.z * .5, 1, { dir: this.t1.set(0, -1, 0), cone: .4, speed: 1.2, life: .5, size: .006, col: [1, .8, .4] }); } return; } this.fx.muzzle(this.tip(u, side, k), this.dir(a, p), u.T.aa ? .92 : .75, 'round'); }
  /** a burning patch of ground: flames as long as it burns, a black spot under them */
  on_ignite({ f }) { this.fx.blaze(f.x, f.y + .005, f.z, () => f.t, .1); this.world.scorch(f.x, f.y, f.z, .62 + rand() * .2, .55); }
  burning(dt) {
    const L = this.battle?.fires, F = this.fx; if (!L?.length) return; if (rand() < dt * 34) { const f = L[rand() * L.length | 0]; F.light(f.x, f.y + .3, f.z, 1, .46, .13, 1.3 + rand() * .7, .12, 3); }
    for (const f of L) { if (rand() < dt * 3.2) F.puffs.put(f.x + (rand() - .5) * .5, f.y + .35, f.z + (rand() - .5) * .5, .08, .55, .05, 2 + rand(), .07, .066, .062, .34 * Math.min(1, f.t), .1, .6, .7); if (rand() < dt * 1.6) F.sparks(f.x + (rand() - .5) * .5, f.y + .1, f.z + (rand() - .5) * .5, 1, { speed: .8, life: 1.3, grav: -.7, size: .011 }); }
  }
  on_torpedo({x,z}) { this.spray(x,z,.54); }
  on_launch({ u, x, y, z, missile, k, fire, pod, side, sortie, asm }) {
    if (u && this.heroSeat?.v.unit === u && !sortie) {
      this.heroSeat.launchAt = this.time;
      this.heroSeat.model?.openCell?.(x, z, u, this.time);
    }
    if (asm && !sortie) {
      // A cell opens: a flash, a column of fire, smoke rolling over the deck.
      const F=this.fx, P=new V3(x,y,z), big=asm===1;
      F.sheet('muzzle',{pos:P,dir:new V3(0,1,0),size:big?.62:.42,rate:1.5});
      F.light(x,y+.1,z,1,.68,.34,big?2.4:1.4,.26,3);
      // Exhaust keeps rolling over the deck while the missile climbs.
      if(big)for(let i=1;i<7;i++)this.later.push({t:i*.09,f:()=>F.puffs.put(x+(rand()-.5)*.14,y+.1+i*.16,z+(rand()-.5)*.14,(rand()-.5)*.12,.18,(rand()-.5)*.12,3.2+rand()*1.6,.84,.81,.76,.5,.1,.34+rand()*.16,.05)});
      for (let i=0;i<(big?9:5);i++) {
        const a=rand()*6.28,v=.25+rand()*(big?.95:.6);
        F.puffs.put(x,y+.02,z,Math.cos(a)*v*.7,.1+rand()*.5,Math.sin(a)*v*.7,.9+rand()*.9,.8,.81,.82,.36,.03,big?.2:.13,.12);
      }
      F.sparks(x,y,z,big?12:6,{dir:new V3(0,1,0),cone:.35,speed:3.2,life:.32});
      this.snd('missile',P,{v:big?.62:.4,rate:(big?.82:1.3)+rand()*.2});
      return;
    }
    if (pod) { const v = this.vis.get(u.id), F = this.fx; if (!v) return; const P = this.world3(v, v.body, .34, -.12, side), a = u.a; F.sheet('muzzle', { pos: P, dir: this.dir(a, u.pitch), size: .55, rate: 1.9 }); F.light(P.x, P.y, P.z, 1, .62, .26, 1.4, .12, 2.4); for (let i = 0; i < 4; i++) F.puffs.put(P.x - Math.cos(a) * .3, P.y, P.z - Math.sin(a) * .3, -Math.cos(a) * (1 + rand() * 2.2), -.1 - rand() * .5, -Math.sin(a) * (1 + rand() * 2.2), .9 + rand() * .6, .76, .74, .72, .34, .04, .30, .12); this.snd('missile', P, { v: .42, rate: 1.15 + rand() * .2 }); return; }
    if (fire) { if (!this.vis.has(u.id)) return; const P = this.tip(u), a = u.a + u.tur, F = this.fx, d = this.dir(a, u.gp); this.vis.get(u.id).rec = .35; F.sheet('muzzle', { pos: P, dir: d, size: .9, rate: 1.5 }); F.light(P.x, P.y, P.z, 1, .6, .22, 2.2, .16, 3); for (let i = 0; i < 4; i++) F.puffs.put(P.x - d.x * .7, P.y - d.y * .7, P.z - d.z * .7, -d.x * (1 + rand() * 2), .1 + rand() * .3, -d.z * (1 + rand() * 2), 1.2 + rand(), .66, .64, .61, .34, .07, .5, .16); if (!k) this.snd('salvo', P, { v: .9 }); return; }
    if (!this.vis.has(u.id)) return; const P = sortie || u.T.ship ? new V3(x,y,z) : this.tip(u, side ?? (this.flip = -(this.flip || 1)) * .5, k, missile), a = u.a + u.tur, F = this.fx; this.vis.get(u.id).rec = .5; F.light(P.x, P.y, P.z, 1, .65, .3, 1.5, .22, 2.4); for (let i = 0; i < 7; i++) F.puffs.put(P.x, P.y, P.z, -Math.cos(a) * (1 + rand() * 2.2), .2 + rand() * .4, -Math.sin(a) * (1 + rand() * 2.2), 1 + rand(), .74, .72, .7, .42, .06, .42, .2); F.sparks(P.x, P.y, P.z, 10, { speed: 3, life: .3 }); this.snd('missile', P, { v: missile ? .6 : .5, rate: .9 + rand() * .25 });
  }
  on_flares({ u, L }) { for (let i = 0; i < L.length; i += 2) this.later.push({ t: L[i].wait + .01, f: () => { const f = L[i]; this.fx.light(f.x, f.y, f.z, 1, .8, .5, 1.6, .2, 2.6); this.fx.sparks(f.x, f.y, f.z, 10, { speed: 1.8, up: 0, life: .4, col: [1, .8, .45] }); this.snd('missile', new V3(f.x, f.y, f.z), { v: .28, rate: 1.9 }); } }); }
  on_aps({ u, x, y, z }) {                                                 // a short blast from the tank meets the rocket in the air
    if (u.T.ship) {
      // The close-in gun: a hose of tracers that ends in a flash.
      const F=this.fx, c=Math.cos(u.a), s=Math.sin(u.a), l=.2*u.T.size, M=new V3(u.x-c*l,u.y+.27,u.z-s*l);
      const dx=x-M.x,dy=y-M.y,dz=z-M.z;
      for(let i=0;i<18;i++)this.later.push({t:i*.025,f:()=>{
        const w=rand()*.8,j=()=>(rand()-.5)*.11;
        F.streaks.put(this.t2.set(M.x+dx*w,M.y+dy*w,M.z+dz*w),this.t3.set(M.x+dx*(w+.2)+j(),M.y+dy*(w+.2)+j(),M.z+dz*(w+.2)+j()),.014,.036,1,.82,.42,1.5);
        if(i%3===0)F.light(M.x,M.y,M.z,1,.7,.35,.8,.05,1.6);
      }});
      this.snd('flakgun',M,{v:.6,rate:1.5});
      this.on_intercept({x,y,z,by:u});
      return;
    }
    const F = this.fx, P = new V3(x, y, z), c = u.y + .42 * u.T.size, d = this.t1.set(x - u.x, y - c, z - u.z).normalize().clone(), M = new V3(u.x + d.x * .34, c + d.y * .34, u.z + d.z * .34); F.sheet('muzzle', { pos: M, dir: d, size: 1.5, rate: 1.5 }); F.sparks(M.x, M.y, M.z, 34, { dir: d, cone: .22, speed: 8, life: .22, size: .012, col: [1, .85, .55] });
    F.sheet('airburst', { pos: P, size: 1.5 }); F.sheet('explosion_a', { pos: P, size: .95, rate: 2.2 }); F.sparks(P.x, P.y, P.z, 60, { speed: 4.2, up: 0, life: .55 }); F.light(P.x, P.y, P.z, 1, .75, .4, 2.6, .2, 3); F.shock(P.x, P.y, P.z, .5); for (let i = 0; i < 8; i++) F.puffs.put(P.x, P.y, P.z, (rand() - .5) * 1.4, (rand() - .3) * .9, (rand() - .5) * 1.4, .9 + rand() * .7, .3, .29, .28, .4, .06, .34, .1); this.snd('boom2', P, { v: .6, rate: 1.7 }); this.snd('clang', P, { v: .4, rate: 1.6 });
  }
  on_plasma({ u }) { const v = this.vis.get(u.id), P = this.tip(u), c = this.look(u.team) ? [1, .3, .1] : [.2, .6, 1], d = this.dir(u.a + u.tur, u.gp); v.rec = 1; v.pow = 2.6; this.fx.light(P.x, P.y, P.z, ...c, 3, .3, 3.2); this.fx.sparks(P.x, P.y, P.z, 34, { dir: d, cone: .5, speed: 4.5, life: .35, size: .012, col: c.map(q => Math.min(1, q + .3)) }); this.fx.shock(P.x, P.y, P.z, .4); this.snd('laser', P, { v: .55, rate: 1.75 }); }
  on_plasmaburst({ x, y, z, r, team }) { this.powers.burst(x, y, z, r, team); this.world.scorch(x, Math.max(0, this.fx.floor(x, z)), z, .5, .5); const P = new V3(x, y, z); this.snd('boom2', P, { v: .7, rate: 1.5 }); this.snd('laser', P, { v: .35, rate: .7 }); }
  on_ram({ u, t, x, y, z }) {
    const v = this.vis.get(u.id), P = new V3(x, y, z), big = !u.air; if (v) { this.sel.delete(u.id); v.dead = true; this.fx.boom(P, big ? 1.05 : .72); if (big) this.world.scorch(x, u.y, z, 1.05, 1); else this.world.scorch(x, Math.max(0, this.fx.floor(x, z)), z, .5, .6); this.snd('boom', P, { v: big ? 1 : .8, rate: big ? .9 : 1.25 }); this.breakUp(v, new V3(-Math.cos(u.a) * 1.4, 2.2, -Math.sin(u.a) * 1.4), 3, big ? 1.2 : .7); this.away(v); } this.onEvent('kill', { u, by: null });
  }
  on_flag({z,team,lost}) {
    const own=team===this.me;
    if(!lost)this.flags.raised(z);
    this.onEvent('flag',{z,team,lost});
    this.audio.signal(lost ? own?'taking':'losing' : own?'ours':'theirs');
  }
  on_reinforcement({u}) {
    if (u.man) this.troops.add(u,0);
    else this.addUnit(u,0);
  }
  on_spawn({ u }) { this.addUnit(u, 0); this.fx.dust(u.x, u.y - .1, u.z, 4, { speed: .6, s0: .03, s1: .16, alpha: .2 }); }
  on_beacon({ x, y, z, r, wait, team }) { const P = new V3(x, y, z); this.powers.beacon(x, y, z, r, wait, team); for (let i = 0; i < 8; i++) this.later.push({ t: wait * (1 - (1 - i / 8) ** 1.4), f: () => this.snd('hit', P, { v: .28, rate: 2 + i * .09 }) }); }
  on_orbital({ x, y, z, r, time, team }) { const P = new V3(x, y, z); this.powers.orbital(x, y, z, r, time, team); this.fx.shake = Math.max(this.fx.shake, 1.1); this.snd('laser', P, { v: 1, rate: .6 }); this.snd('boom', P, { v: 1, rate: .7 }); }
  on_barrage({ x, y, z, r }) { this.powers.ring(x, y, z, r, [1, .56, .14], 2, 2.6, .5); }
  on_shield({ s }) { this.powers.shield(s); this.snd('laser', new V3(s.x, s.y, s.z), { v: .5, rate: .8 }); }
  on_ward(e) { this.powers.ward(e); if (e.kind === 'grenade') { const l = Math.hypot(e.x - e.s.cx, e.z - e.s.cz) || 1; this.on_impact({ x: e.x, y: e.y, z: e.z, n: [(e.x - e.s.cx) / l, .3, (e.z - e.s.cz) / l], kind: 'rocket', on: 'air' }); } if (e.soft ? rand() < .12 : 1) this.snd(e.soft ? 'hit' : 'laser', new V3(e.x, e.y, e.z), { v: e.soft ? .14 : .4, rate: e.soft ? 2 : 1.9 }); }
  on_shieldoff({ s, broken }) { const c = Math.cos(s.a), q = Math.sin(s.a); if (broken) for (let i = 0; i < 9; i++) { const a = s.a + (i / 8 - .5) * 2, x = s.cx + Math.cos(a) * 2.5, z = s.cz + Math.sin(a) * 2.5; this.fx.sparks(x, s.y + .3 + rand() * .9, z, 16, { dir: new V3(-c * .3, .2, -q * .3), cone: 1, speed: 2.6, life: .6, size: .013, col: this.look(s.team) ? [1, .5, .3] : [.5, .8, 1] }); } this.snd('laser', new V3(s.x, s.y, s.z), { v: broken ? .6 : .3, rate: broken ? .55 : 1.2 }); }
  on_mthrow({ u }) { }
  on_mhit(e) { this.troops.hit(e); }
  on_beam({ u, time }) { const v = this.vis.get(u.id); v.pow = 1; this.snd('laser', v.root.position, { v: .8 }); }
  on_mshot(e) { this.troops.shot(e); }
  on_mlaunch(e) { this.troops.launch(e); }
  on_mpick(e) { this.troops.pick(e); }
  away(v) { this.scene.remove(v.root); this.vis.delete(v.unit.id); }
  on_mkill(e) { this.sel.delete(e.u.id); this.troops.down(e); this.onEvent('kill', e); }
  // rifle fire: hundreds of rounds, so only a spark and a little dust
  prick(x, y, z, on, u, dx, dz) {
    const F = this.fx; if (on === 'unit') { if (u?.man) { if (rand() < .6) F.puffs.put(x, y, z, dx * .6, .15, dz * .6, .35, .5, .46, .4, .3, .015, .08, .05); } else { F.sparks(x, y, z, 3, { dir: new V3(-dx, .4, -dz), cone: .8, speed: 2.4, life: .18, size: .007 }); if (rand() < .12) this.snd('hit', new V3(x, y, z), { v: .12, rate: 1.9 }); } return; }
    if (rand() < .55) F.puffs.put(x, y, z, (rand() - .5) * .3, .45, (rand() - .5) * .3, .5, .6, .56, .5, .28, .015, .1, .06); if (rand() < .3) F.sparks(x, y, z, 1, { speed: 1.6, life: .2, size: .006 }); if (rand() < .1) this.world.scorch(x, y, z, .05, 0, null, true);
  }
  on_intercept({x,y,z,by,miss}) {
    const F=this.fx, P=new V3(x,y,z);
    F.sheet('airburst',{pos:P,size:miss?.72:1.25,rate:1.3});
    F.light(x,y,z,1,.76,.42,miss?1:2.5,.2,3.4);
    F.sparks(x,y,z,miss?10:36,{speed:miss?2:4,up:0,life:.5});
    if (!miss) {
      F.sheet('explosion_a',{pos:P,size:.72,rate:1.9});
      // Wreckage falls burning into the sea.
      for(let i=0;i<7;i++)F.puffs.put(x,y,z,(rand()-.5)*1.4,(rand()-.3)*.8,(rand()-.5)*1.4,1.4+rand(),.27,.26,.25,.42,.05,.34,.12);
      if(y<1.4)this.later.push({t:.3+y*.3,f:()=>this.spray(x,z,.5)});
    }
    this.snd('boom2',P,{v:miss?.22:.5,rate:1.5+rand()*.3});
  }
  spray(x, z, scale) {
    this.surface?.water?.impact(x,z,scale);
    for (let i=0; i<Math.ceil(17*scale); ++i) {
      const a=rand()*6.28, v=(.22+rand()*.7)*scale;
      this.fx.puffs.put(x,.03,z,Math.cos(a)*v,(.24+rand()*1.7)*scale,Math.sin(a)*v,.27+rand()*.32,.73,.91,.99,.55,.038,.18*scale,.06);
    }
  }
  on_impact({ x, y, z, n, wall, kind, big, on, u, small, fire, dx = 0, dy = -1, dz = 0 }) {
    if (on === 'unit' && u && kind !== 'round') this.onEvent('hurt', u);
    if (kind==='torpedo' || kind==='missile' && u?.T.ship) {
      this.spray(x,z,kind==='torpedo'?1.72:1.16);
      if (kind==='torpedo') kind='rocket';
    }
    if (this.surface.domain === 'sea' && on === 'table' && y < .08) {
      this.spray(x,z,small ? .48 : big ? 1.36 : .88);
      if (!small) this.snd('boom2', new V3(x,y,z), {v:.23,rate:1.45});
      return;
    }
    if (fire && this.fx.thermo(new V3(x, Math.max(y - .05, this.fx.floor(x, z)), z))) {      // the rocket of the flamethrower: a soft burst and the mist, half a second later the cloud goes off
      const P = new V3(x, y, z), T = on === 'table' ? this.world.meet(x, y, z, dx, dy, dz, wall) : null; this.snd('boom2', P, { v: .16, rate: 1.7 + rand() * .3 }); this.snd('boom', P, { v: .5, rate: .72 + rand() * .2, delay: FIRE.mist });
      this.later.push({ t: FIRE.mist, f: () => { if (T) this.world.scorch(...T.p, .36 + rand() * .1, .35, T); else if (u?.alive && !u.man) { const v = this.vis.get(u.id); if (v) { v.hot = Math.max(v.hot, .35); v.shock = [dx, dz]; } } } }); return;
    }
    if (u && !u.man && on === 'unit') { const v = this.vis.get(u.id); if (v) { v.at = [x, y, z]; if (!small && kind !== 'round') v.shock = [dx, dz]; } } if (kind === 'arty' || kind === 'lob') { kind = 'shell'; big = 1; } else if (kind === 'grenade' || kind === 'mortar') kind = 'rocket';
    if (small) { this.prick(x, y, z, on, u, dx, dz); return; }
    const W = this.world, T = on === 'table' ? W.meet(x, y, z, dx, dy, dz, wall) : null; if (T) { [x, y, z] = T.p; n = T.n; } const P = new V3(x, y, z); this.fx.impact(P, n, kind, on, big);
    if (on === 'table') { if (kind === 'round') { if (rand() < .5) W.scorch(x, y, z, .09 + rand() * .05, 0, T, true); } else W.scorch(x, y, z, kind === 'bomb' ? 1.05 : big ? .8 : .42 + rand() * .12, kind === 'bomb' || big ? .8 : .35, T); }
    if (kind === 'round') { if (rand() < .3) this.snd('hit', P, { v: .2, rate: 1.4 + rand() * .5 }); return; } if (on === 'unit' && u && !u.man) { const v = this.vis.get(u.id); if (v) v.hot = Math.max(v.hot, .35); this.snd('clang', P, { v: .6, rate: .85 + rand() * .3 }); }
    this.snd(kind === 'bomb' || big ? 'boom' : 'boom2', P, { v: kind === 'bomb' ? 1 : big ? .85 : .5, rate: .92 + rand() * .25 });
  }
  on_ricochet({ x, y, z, dx, dz }) { this.fx.sparks(x, y, z, 40, { dir: new V3(dx * .3, .8, dz * .3), cone: .5, speed: 6, life: .5 }); this.fx.light(x, y + .1, z, 1, .8, .5, 1.4, .1, 2); this.snd('clang', new V3(x, y, z), { v: .8, rate: 1.3 }); }
  on_bump({ x, y, z, power }) { this.fx.sparks(x, y, z, 8, { speed: 2, life: .3, size: .011 }); this.snd('clang', new V3(x, y, z), { v: Math.min(.5, power * .3), rate: .6 + rand() * .15 }); }
  on_jet({ jet }) { const M = jet.carrier ? { ...this.lib[jet.type], k:.49 } : this.lib.jet; if (!M) return; const v = buildVehicle(M, this.look(jet.team)); v.jet = jet; v.root.rotation.order = 'YZX'; v.fire = 0; this.scene.add(v.root); this.jets.set(jet.id, v); this.made.push(v); this.snd('jet', this.world.center, { v: 1 }); this.onEvent('jet', jet); }
  on_jetgun({ jet }) { const v = this.jets.get(jet.id); if (!v) return; const p = this.world3(v, v.root, JET.size * .3, -.12, .16); this.fx.muzzle(p, new V3(jet.dx, -.3, jet.dz).normalize(), .8, 'round'); if ((v.gs = (v.gs || 0) + 1) % 9 === 1) this.snd('burst', p, { v: .8, rate: 1.1 }); }
  on_jetdown({ jet }) { const v = this.jets.get(jet.id); if (v) { v.burning = 1; this.fx.airburst(v.root.position.clone(), .8); this.snd('boom', v.root.position, { v: .7 }); } }
  on_jetcrash({ jet, x, y, z }) { const v = this.jets.get(jet.id);
    if (jet.carrier) { this.fx.boom(new V3(x,y,z),.66); this.spray(x,z,1); this.snd('boom',new V3(x,y,z),{v:.62}); return; }
    this.fx.boom(new V3(x, y, z), 1.5); this.world.scorch(x, y, z, 1.7, 1); this.snd('boom', new V3(x, y, z), { v: 1, rate: .8 }); if (v) { this.breakUp(v, new V3(jet.dx * 5, 3, jet.dz * 5), 6, 1.2); this.scene.remove(v.root); this.jets.delete(jet.id); } }
  on_cover() { this.world.updateCover(); this.marks.setField(this.field); this.r.shadowMap.needsUpdate = true; }
  on_over(o) { this.slow = 2.2; this.onEvent('closing', this.decisive()); this.later.push({ t: 2.6, f: () => this.onEvent('over', o) }); }
  on_finale() { this.onEvent('finale'); }
  on_salvo(e) { this.onEvent('salvo', e); }
  on_contact(e) { this.onEvent('contact', e); }
  /** the place that decided the battle: the last kill if it was just now, else the last flag */
  decisive() { const B = this.battle, k = this.lastKill, t = B.ops?.taken; return k && B.t - k.t < 3 ? k : t ? B.ops.zones[t.zone] : k; }
  on_kill({ u, by, dx, dz, dmg }) {
    if (this.heroSeat?.v.unit === u) this.releaseHero();
    this.lastKill = { x: u.x, z: u.z, t: this.battle.t };
    const v = this.vis.get(u.id), p = v.root.position.clone(), S = u.T.size; this.sel.delete(u.id); v.dead = true; this.onEvent('kill', { u, by });
    if (u.T.ship) {
      v.sink = .001;
      this.fx.boom(p,.8*S); this.spray(u.x,u.z,S); this.snd('boom2',p,{v:.9,rate:.82});
      // The magazine goes up a moment later; then oil burns where the ship went down.
      const q=p.clone().setY(.2), T=this.time;
      this.later.push({t:.45,f:()=>{this.fx.boom(q,1.15*S);this.fx.light(q.x,.6,q.z,1,.62,.26,4.5,.5,6);this.fx.sparks(q.x,q.y,q.z,70,{speed:5,up:1,life:1.1,size:.016});this.snd('boom',q,{v:.9,rate:.7});}});
      this.fx.sheet('fire_loop',{pos:new V3(p.x,.07,p.z),size:.62*S,loop:true,...unlike(),t:rand()*2,follow:()=>this.time-T<9});
      const burn=()=>{if(this.time-T>12)return;F_smoke(this.fx,q.x+(rand()-.5)*.5,.12,q.z+(rand()-.5)*.5,1-(this.time-T)/14);this.later.push({t:.12,f:burn});};
      this.later.push({t:.9,f:burn});
      return;
    }
    if (u.type === 'biker') { this.fx.boom(p, .6); this.snd('boom2', p, { v: .8 }); this.world.scorch(p.x, p.y, p.z, .55, .6); this.breakUp(v, new V3(dx, 1.8, dz), 3, .8); this.away(v); return; }
    if (u.air) { const S = Math.min(1.25, u.T.size); this.fx.airburst(p, S); this.snd('boom2', p, { v: .8 }); this.breakUp(v, new V3(u.vx * .7 + dx, 1.2, u.vz * .7 + dz), 5, 1); this.scene.remove(v.root); this.vis.delete(u.id); return; }
    if (u.T.boom?.big) { this.fx.nova(p); this.snd('blast', p, { v: 1.15 }); this.world.scorch(p.x, p.y, p.z, 2.3, 1); } else { this.fx.boom(p, .92 * S ** .8); this.snd('boom', p, { v: 1, rate: S > 1.2 ? .8 : .95 + rand() * .15 }); this.world.scorch(p.x, p.y, p.z, 1.0 * S, .9); } if (u.T.boom && !u.T.boom.big) { this.powers.burst(p.x, p.y + .2, p.z, u.T.boom.r, u.team); this.snd('laser', p, { v: .6, rate: .6 }); }
    if (v.legs) { this.collapse(v, dx, dz); return; }
    // the turret goes up
    if (v.turret) { const high = rand() < .78, up = high ? 4.6 + rand() * 1.9 : 1.6, M = v.M, b = M.parts.turret.g.boundingBox.clone(), e = M.parts.turret.ext; b.min.multiplyScalar(e); b.max.multiplyScalar(e); if (M.parts.gun) b.max.x = Math.max(b.max.x, v.gun.position.x + M.parts.gun.g.boundingBox.max.x * M.parts.gun.ext * .45); this.loose(v.turret, b, new V3(dx * (.7 + rand()) + (rand() - .5) * 1.4, up / Math.sqrt(S), dz * (.7 + rand()) + (rand() - .5) * 1.4), new V3((rand() - .5) * 9, (rand() - .5) * 5, (rand() - .5) * 9).multiplyScalar(high ? 1 : .4), { fire: 1.1, e: .22, onHit: (q, w, x, y, z) => { if (w > 1.8) this.snd('clang', q.obj.position, { v: Math.min(.8, w * .2), rate: .62 }); } }); v.turret = null; v.gun = null; }
    // the hull tears
    const W = wreck(v.M, v.seed), hull = v.parts.hull.children[0]; hull.geometry = v.gone.hull ? this.own(v, without(W.g, v.gone.hull)) : W.g; for (const c of W.fly) this.piece(v, v.parts.hull, c, new V3(dx * 1.3 + (rand() - .5) * 3.4, 2.4 + rand() * 2.8, dz * 1.3 + (rand() - .5) * 3.4));
    for (const w of v.spin) if (w.userData.kind === 'wheel' && rand() < .4) { const g = w.children[0].geometry.boundingBox.clone(), e = w.children[0].scale.x; g.min.multiplyScalar(e); g.max.multiplyScalar(e); this.loose(w, g, new V3((rand() - .5) * 4, 2 + rand() * 2.5, (rand() - .5) * 4), new V3(rand() * 10, rand() * 6, rand() * 10), { fire: .6 }); }
    v.mat.side = THREE.DoubleSide; v.mat.needsUpdate = true; v.u.uPower.value = 0; v.burn = 1; v.t = 0; v.hot = 1; v.seat = { r: u.roll, p: u.pitch, y: u.y }; this.vis.delete(u.id); this.wrecks.push(v);
    v.fire = this.fx.sheet('fire_loop', { pos: new V3(p.x, p.y + .12 * S, p.z), size: .95 * S, loop: true, ...unlike(), t: rand() * 2, follow: q => v.t < v.burnFor }); v.burnFor = 9 + rand() * 12; if (v.fire) v.fire.t = rand() * 2;
    if (rand() < .4) this.later.push({ t: .5 + rand() * 1.6, f: () => { const q = v.root.position; this.fx.boom(new V3(q.x, q.y + .1, q.z), .5); this.snd('boom2', q, { v: .8 }); v.hot = 1; } });
  }
  loose(node, box, vel, spin, o) {
    const c = box.getCenter(new V3()), half = box.getSize(new V3()).multiplyScalar(.5); node.updateWorldMatrix(true, false); const g = new THREE.Group(), p = new V3(), q = new THREE.Quaternion(), s = new V3(); node.matrixWorld.decompose(p, q, s); g.quaternion.copy(q); g.scale.copy(s); half.multiply(s); g.position.copy(c).applyMatrix4(node.matrixWorld); node.parent.remove(node); node.position.copy(c).negate(); node.rotation.set(0, 0, 0); g.add(node); this.scene.add(g); return this.rigid.add(g, half, vel, spin, { ...o, points: contactPoints(g) });
  }
  piece(v, part, c, vel, o = {}) { const me = new THREE.Mesh(c.g, v.mat), n = new THREE.Group(); me.scale.setScalar(c.ext); me.castShadow = true; n.add(me); part.add(n); return this.loose(n, new THREE.Box3(c.center.clone().sub(c.half), c.center.clone().add(c.half)), vel, new V3((rand() - .5) * 14, (rand() - .5) * 10, (rand() - .5) * 14), { fire: .5 + rand() * .7, ...o }); }
  own(v, g) { v.own.push(g); return g; }
  /** a hit takes plates off: the ones nearest to it leave the vehicle and stay on the table */
  tear(v, n = 1) {
    const L = ['hull', ...(v.turret && !v.legs ? ['turret'] : v.legs ? ['turret', 'turret'] : [])], at = v.at, m = this._tm ||= new THREE.Matrix4(); v.root.updateMatrixWorld(true);
    for (let i = 0; i < n; i++) {
      let best = null, bd = 1e9; for (const k of L) { const node = v.parts[k]; if (!node) continue; const lost = v.gone[k] || []; if (lost.length >= (v.legs ? 5 : 4)) continue; const p = at ? this.t1.set(...at).applyMatrix4(m.copy(node.matrixWorld).invert()) : null; for (const s of shards(v.M, k)) { if (lost.includes(s)) continue; const d = (p ? p.distanceTo(s.center) : 0) + rand() * (p ? .16 : 1); if (d < bd) { bd = d; best = [k, node, s]; } } } if (!best) return;
      const [k, node, s] = best, mesh = node.children[0], L2 = v.gone[k] ||= []; L2.push(s); const old = mesh.geometry; mesh.geometry = this.own(v, without(v.M.parts[k].g, L2)); if (L2.length > 1) { v.own.splice(v.own.indexOf(old), 1); drop(old); } if (v.mat.side !== THREE.DoubleSide) { v.mat.side = THREE.DoubleSide; v.mat.needsUpdate = true; }
      const out = this.t2.copy(s.center).setY(s.center.y * .3).normalize().transformDirection(node.matrixWorld), u = v.unit, q = v.shock || [0, 0]; this.piece(v, node, s, new V3(out.x * (.9 + rand()) + q[0] * .5 + (u.vx || 0) * .4, 1.5 + rand() * 1.5, out.z * (.9 + rand()) + q[1] * .5 + (u.vz || 0) * .4), { fire: .12 + rand() * .3, e: .22, onHit: (b, w) => { if (w > 1.5) this.snd('clang', b.obj.position, { v: Math.min(.3, w * .08), rate: 1.3 + rand() * .3 }); } }); v.at = null;
      const c = this.t3.copy(s.center).applyMatrix4(node.matrixWorld); this.fx.sparks(c.x, c.y, c.z, 22, { dir: out.clone(), cone: .9, speed: 3.6, life: .45, size: .012 }); for (let j = 0; j < 3; j++) this.fx.puffs.put(c.x, c.y, c.z, out.x * rand(), .3, out.z * rand(), .8 + rand() * .5, .16, .15, .14, .4, .05, .28, .3);
    }
  }
  /** a walking robot does not burn where it stands: the body falls off the legs, the legs fall over */
  collapse(v, dx, dz) {
    const u = v.unit, p = v.root.position.clone(), F = this.fx, box = k => { const P = v.M.parts[k], b = P.g.boundingBox.clone(); b.min.multiplyScalar(P.ext); b.max.multiplyScalar(P.ext); return b; }, thud = (b, w) => { if (w > 1) { this.snd('clang', b.obj.position, { v: Math.min(.9, w * .3), rate: .42 + rand() * .1 }); F.dust(b.obj.position.x, Math.max(0, F.floor(b.obj.position.x, b.obj.position.z)), b.obj.position.z, 8, { speed: 1.8, s1: .45, alpha: .3 }); } }; v.mat.side = THREE.DoubleSide; v.mat.needsUpdate = true; v.u.uPower.value = 0; v.u.uBurn.value = .8; v.u.uHeat.value = .6;
    const tb = box('turret'); tb.min.multiplyScalar(.8); tb.max.multiplyScalar(.8); this.loose(v.turret, tb, new V3(dx * .9 + (rand() - .5), 2.1 + rand(), dz * .9 + (rand() - .5)), new V3((rand() - .5) * 3, (rand() - .5) * 2, (rand() - .5) * 3 - dx), { fire: 3, e: .12, onHit: thud });
    v.legs.forEach((g, i) => { const b = new THREE.Box3(new V3(-.10, -g.L1 - g.L2 * .9, -.09), new V3(.2, .08, .09)); this.loose(g.t, b, new V3(dx * .5 + (rand() - .5) * .8, .7 + rand() * .5, dz * .5 + (i ? -1 : 1) * .5), new V3((rand() - .5) * 2, 0, (rand() - .5) * 4), { fire: 1.2, e: .1, onHit: thud }); }); this.loose(v.parts.hull, box('hull'), new V3(dx * .5, .8, dz * .5), new V3(rand() * 2, 0, rand() * 2), { fire: 2, e: .1, onHit: thud });
    const T = 8 + rand() * 6, t0 = this.time; F.sheet('fire_loop', { pos: p.clone().setY(p.y + .1), size: .95, loop: true, ...unlike(), t: rand() * 2, follow: () => this.time - t0 < T }); const smoke = () => { if (this.time - t0 > T + 4) return; const c = .06; F.puffs.put(p.x + (rand() - .5) * .3, p.y + .3, p.z + (rand() - .5) * .3, .1, .5, .05, 2.6, c, c, c, .4, .1, .55, .75); this.later.push({ t: .14, f: smoke }); }; smoke(); this.away(v);
  }
  warhead(v) { this.bomb ||= [new THREE.CylinderGeometry(.05, .05, .26, 10).rotateZ(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4c5236', roughness: .6, metalness: .3 }), new THREE.ConeGeometry(.05, .12, 10).rotateZ(-Math.PI / 2).translate(.19, 0, 0)]; for (const g of [this.bomb[0], this.bomb[2]]) { const m = new THREE.Mesh(g, this.bomb[1]); m.position.set(.06, -.13, 0); v.body.add(m); } }
  breakUp(v, vel, n, k) { v.mat.side = THREE.DoubleSide; v.mat.needsUpdate = true; v.u.uPower.value = 0; v.u.uBurn.value = .75; v.u.uHeat.value = .5; v.root.updateMatrixWorld(true); for (const c of chunks(v.M, 'hull', n, v.seed || 1)) this.piece(v, v.parts.hull, c, new V3(vel.x + (rand() - .5) * 3 * k, vel.y + rand() * 2 * k, vel.z + (rand() - .5) * 3 * k), { fire: 1.4 }); for (const s of v.spin) s.visible = false; for (const s of v.discs || []) s.visible = false; }

  // Only the locally controlled vehicle requests the close-up. A late
  // response for a departed seat must never reattach to a wreck or a new match.
  releaseHero() {
    const slot = this.heroSeat;
    if (!slot) return;
    this.heroSeat = null;
    slot.v.body.visible = true;
    slot.model?.dispose();
  }
  syncHero(B) {
    const u = B.driver;
    const v = u?.alive && u.hand && !B.over &&
      (u.type === 'j20' || u.type === 'nanchang') ? this.vis.get(u.id) : null;
    if (this.heroSeat && this.heroSeat.v !== v) this.releaseHero();
    if (!v) return;
    if (!this.heroSeat) {
      const slot = this.heroSeat = { v, launchAt: -10 };
      const phone = matchMedia('(pointer:coarse)').matches || Math.min(innerWidth,innerHeight) < 600;
      import('./hero.js').then(m => this.heroSeat === slot ? m.loadHero(u.type,phone) : null).then(model => {
        if (!model) return;
        if (this.heroSeat !== slot) { model.dispose(); return; }
        slot.model = model;
        model.root.scale.setScalar(u.T.size);
        model.root.visible = false;
        v.root.add(model.root);
      }).catch(error => console.warn('Close-up unavailable', u.type, error.message));
    }
    const {model, launchAt} = this.heroSeat;
    if (!model) return;
    model.root.visible = !!(u.T.ship || this.chase);
    v.body.visible = !model.root.visible;
    if (!model.root.visible) return;
    const age = this.time - launchAt;
    model.update({
      time:this.time, thrust:v.thrust, burn:v.u.uBurn.value,
      pitch:clamp(u.pitch*2,-1,1), roll:clamp(u.roll,-1,1),
      brake:clamp((.8-u.v/u.T.speed)*3,0,1),
      launch:clamp(Math.min(age*9,(.8-age)*5),0,1),
      turret:-u.tur, gun:u.gp, bridge:!!v.inBridge, unit:u, battle:B,
    });
  }

  // ---- every frame ----
  update(dtReal) {
    const F = this.fx, B = this.battle; let sp = this.speed; if (this.slow > 0) { this.slow -= dtReal; sp *= clamp(1 - Math.min(this.slow, .6) / .6 * .78, .22, 1); } let dt = Math.min(.05, dtReal) * sp, steps = -1; if (!F) return;
    const D = this.duel; if (B && D && !this.hold && !(this.deploy > 0) && !B.over) {      // two players: whole steps, as many as both have agreed on. The picture stands while the other phone is silent
      if (D.lost) { if (!D.B || !D.rush(12)) { F.beginFrame(); return; } this.present(); } steps = D.due(dtReal); const begun = D.T || D.i; if (!steps && begun && D.wait > .3) { F.beginFrame(); return; } if (steps || begun) dt = steps / 60;
    } this.dt = dt; this.time += dt;
    for (let i = this.later?.length - 1; i >= 0; i--) { const l = this.later[i]; if ((l.t -= dt) <= 0) { this.later.splice(i, 1); l.f(); } }
    F.beginFrame(); this.marks.begin(); this.powers.step(dt); if (B) {
      this.syncHero(B);
      if (this.deploy > 0) this.deploy -= dt; else if (steps >= 0) { for (let i = 0; i < steps && !B.over; i++) D.step(); D.flush(); } else { const n = Math.max(1, Math.ceil(dt * 62)); for (let i = 0; i < n; i++) B.step(dt / n); }
      this.flames.begin(dt); this.troops?.update(dt); let moving = 0, rot = 0; for (const v of this.vis.values()) { this.unit(v, dt); if (v.unit.hand && !v.unit.T.ship && !this.chase) v.root.visible=false; if (v.unit.air) rot++; else moving += Math.min(1, Math.abs(v.unit.v)); } for (const w of this.wrecks) this.wreck(w, dt); for (const v of this.jets.values()) this.jet(v, dt); this.shots(B, dt); if (this.slugs?.length) this.slug(dt); this.burning(dt); this.powers.balled(); this.audio?.engines(moving, rot, B.driver);
    }
    if (this.pings?.length) { const q0 = this.q.identity(); this.pings = this.pings.filter(p => (p.t += dt) < .6); for (const p of this.pings) { const k = p.t / .6, e = 1 - (1 - k) ** 3; this.marks.put(p.x, Math.max(0, this.fx.floor(p.x, p.z)), p.z, q0, .1, .1, 0, .15 + .55 * (1 - e), p.col, (1 - k * k)); } }
    diversions(this,B);
    this.world.escort = B?.driver;
    if (B && this.sel.size && !B.over) this.chosen(B); this.roof(dt); this.rigid.step(dt); this.order(dt); this.motes.update(B?.driver, this.time, innerHeight, this.world.toSun); this.trails.step(dt); this.flames.end(); { const d = B?.driver; this.rush.step(this.world.cam.position, d?.T.fighter && d.alive && !B.over ? d : null, this.calm ??= matchMedia('(prefers-reduced-motion: reduce)').matches); } if (this.surface?.domain === 'sea') this.wakes.step(dt, this.vis); this.flags.step(dt, B, this.me, this.cam.position); F.step(dt, this.cam.position); this.marks.end(); this.ranks(); this.world.syncFx(F, dt); this.world.paint(dt); F.setLight(this.world.key, this.world.amb);
  }
  // the machine guns on the roofs: they turn and rise on their own, so one instanced gun and one mount for everybody
  roof(dt) {
    const [G, K] = this.guns, m = this._g ||= new THREE.Matrix4(), q = this.q, E = this._e ||= new THREE.Euler(0, 0, 0, 'YZX'), SZ = this._one ||= { light: new V3(1.15, 1.15, 1.15), heavy: new V3(1.42, 1.62, 1.62), weak: new V3(.86, .86, .86) }; let n = 0;
    if (this.battle) for (const v of this.vis.values()) { const u = v.unit; if (u.air || !u.T.mg || !v.root.visible) continue; if (v.legs) { for (const k of [0, 1]) { const g = v.parts['mg' + k]; if (!g) continue; g.rotation.y = -wrap(u.mg.a - u.a - u.tur); g.rotation.z = clamp(u.mg.p, -.5, .9); } continue; } const one = SZ[u.T.roof || 'light'], w = u.T.mg, on = !w[5] && v.turret, P = on ? this.world3(v, v.turret, w[0], w[1] - v.turret.position.y, w[2]) : this.world3(v, v.body, w[3], w[1], w[4]); P.y += .056 * (one.y - 1.15); v.mgp = P; v.mgr = (v.mgr || 0) * Math.exp(-dt * 22); const g = u.mg; E.set(0, -g.a, 0); m.compose(P, q.setFromEuler(E), one); K.setMatrixAt(n, m); E.set(0, -g.a, g.p); q.setFromEuler(E); this.t1.set(-v.mgr * .02, 0, 0).applyQuaternion(q).add(P); m.compose(this.t1, q, one); G.setMatrixAt(n++, m); if (n >= 64) break; }
    for (const g of [G, K]) { g.count = n; g.visible = n > 0; if (n) g.instanceMatrix.needsUpdate = true; }
  }
  on_mgburst({ u, W, Y }) { const v = this.vis.get(u.id); if (!v) return; if (Y) { this.snd('flakgun', v.root.position, { v: .62, rate: 1.08 + rand() * .05 }); return; } if (v.legs) this.snd('mgmech', v.root.position, { v: .85, rate: .96 + rand() * .08 }); else this.snd('mgcar', v.root.position, W.big ? { v: .44, rate: .88 + rand() * .06 } : { v: u.T.roof ? .24 : .32, rate: (u.T.roof ? 1.14 : 1.02) + rand() * .08 }); }
  on_mground({ u, a, p, side, W }) { const v = this.vis.get(u.id); if (!v) return; const d = this.dir(a, p); if (v.legs) { const g = v.parts[side < 0 ? 'mg1' : 'mg0']; if (g) { const b = v.M.parts.mg0; this.fx.muzzle(this.world3(v, g, b.g.boundingBox.max.x * b.ext, 0, 0), d, .62, 'round'); } return; } if (u.T.copter) { this.fx.muzzle(this.world3(v, v.body, .95, -.25, 0), d, .62, 'round'); return; } if (!v.mgp) return; v.mgr = 1; this.fx.muzzle(v.mgp.clone().addScaledVector(d, W.big ? .33 : .27), d, W.big ? .6 : .4, 'round'); }
  /** the signs of the veterans: over a vehicle, or over the first man of a squad */
  ranks() {
    const S = this.stripes, B = this.battle; S.begin(); if (B) { S.u.uH.value = innerHeight; for (const u of B.veh) if (u.rank && u.alive) { const v = this.vis.get(u.id); if (v?.root.visible && !v.dead) S.put(u.x, v.root.position.y + (u.T.walk ? u.T.high : u.air ? .34 * u.T.size : .62 * u.T.size) + .1, u.z, u.rank); }
      for (const q of B.squads) if (q.crew?.[0]?.rank) { const u = q.crew.find(u => u.alive); if (u && !(this.deploy > 0 && !this.hold && this.deploy > 1.2)) S.put(u.x, u.y + .42, u.z, u.rank); } } S.end();
  }
  /** the springs after the landing, only in the picture: what the fight computes must not depend on how it is drawn */
  bounce(v, dt) { for (let n = Math.max(1, Math.ceil(dt * 90)), h = dt / n; n-- > 0;) { if (v.vbp !== undefined) { v.vbp += (-v.bp * 190 - v.vbp * 15) * h; v.bp += v.vbp * h; v.vby += (-v.by * 260 - v.vby * 24) * h; v.by += v.vby * h; } } if (Math.abs(v.vby || 0) + Math.abs(v.vbp || 0) + Math.abs(v.by || 0) * 9 + Math.abs(v.bp || 0) * 9 < .01) { v.by = v.bp = 0; v.settled = true; } }
  unit(v, dt) {
    if (v.sink) {
      v.sink+=dt;
      v.root.position.y=-v.sink*v.sink*.22;
      v.root.rotation.z=-v.sink*.22;
      v.root.rotation.x=v.sink*.25;
      if (v.sink>1.9) this.away(v);
      else if (rand()<dt*26) F_smoke(this.fx,v.root.position.x,.15,v.root.position.z,.9);
      return;
    }
    const u = v.unit, r = v.root, F = this.fx, grow = this.grow(u), S = u.T.size * grow; r.scale.setScalar(grow);
    if(u.screened && u.team!==this.me && u.alive && !this.battle.over){r.visible=false;return;}
    if (u.T.mast && u.alive && u.team!==this.me && (!u.tracked || u.faint) && this.battle.human!==-1 && !this.battle.over) { r.visible=false; return; }
    if (u.T.radar && u.alive && u.team!==this.me && (!u.tracked || this.battle.driver &&
        Math.hypot(u.x-this.battle.driver.x,u.z-this.battle.driver.z)>70) && this.battle.human!==-1 && !this.battle.over) {
      r.visible=false; return;
    }
    v.delay -= dt; if (v.delay > 0) return; r.visible = true; if (v.fall > 0) { v.vy += 30 * dt; v.fall -= v.vy * dt; if (v.fall <= 0) { v.fall = 0; v.landed = true; v.by = v.bp = 0; v.vby = -2.2; v.vbp = (rand() - .5) * 1.2; F.dust(u.x, u.y, u.z, 14, { speed: 2.2, s1: .5, alpha: .3 }); this.snd('clang', r.position, { v: .3, rate: .45 + rand() * .1 }); } }
    if (this.lifted === u && !u.air) { v.fall = .16 * S; v.vy = 0; } if (v.landed && !v.settled && !u.air) this.bounce(v, dt); if (u.air && v.rise == null) v.rise = 0; if (u.air) v.rise = Math.min(1, v.rise + dt * .9); const k = u.air ? 1 - (1 - v.rise) ** 3 : 1;
    if (u.T.plane || u.type === 'fpv') v.rise = 1; r.position.set(u.x, u.air ? u.y * k + (u.type === 'fpv' ? 0 : .1) : u.y + v.fall + (v.by || 0), u.z); r.rotation.set(u.air ? u.roll : -u.roll, -u.a, u.pitch + (v.bp || 0)); v.rec *= Math.exp(-dt * 5.5);
    if(u.hand && u.T.fighter && v.pilotPose){
      r.position.copy(v.pilotPose.position);r.rotation.copy(v.pilotPose.rotation);
    }
    if (v.legs) this.stride(v, u, dt); if (u.type === 'biker') { v.lean = (v.lean || 0) + (clamp((u.w || 0) * .2, -.65, .65) - (v.lean || 0)) * Math.min(1, dt * 9); r.rotation.x += v.lean; r.rotation.z += clamp((u.T.speed * .9 - u.v) * .02, 0, .04); }
    if (v.minis) { const on = this.time < (v.spun || 0); v.whirl = clamp((v.whirl || 0) + (on ? 190 : -46) * dt, 0, 52); if (v.whirl) for (const m of v.minis) m.rotation.x += v.whirl * dt * Math.sign(m.position.z); }
    if (v.barrel) { v.whirl = Math.max(0, (v.whirl || 0) - dt * 26); v.barrel.rotation.x += v.whirl * dt; } if (u.T.plane) this.engines2(v, u, dt);
    if (v.turret) v.turret.rotation.y = u.T.jam ? v.turret.rotation.y + dt * 1.1 : -u.tur; if (v.gun) { v.gun.rotation.z = u.gp; if (u.type !== 'rocket') v.gun.position.x = v.gunX - v.rec * (u.type === 'heavy' ? .12 : .075); }
    for (const s of v.spin) if (s.userData.kind === 'fan') s.rotation.z += dt * 61; else if (s.userData.kind === 'rot') s.rotation.y += dt * 43 * (s.position.z > 0 ? 1 : -1); else s.rotation.z -= u.v * dt / s.userData.r; v.u.uTime.value += dt; const hp = u.hp / u.max;
    v.hot = Math.max(0, v.hot - dt * .5); let hot = v.hot * .5; if (u.T.jam && v.landed && this.battle.t > 0 && (v.pulse = (v.pulse ?? 1) - dt) <= 0) { v.pulse = 3.2; v.pow = 2.2; this.powers.wave(u.x, u.y, u.z, u.T.jam, this.look(u.team)); } if (u.beam) { v.pow = 1.9; } else if (u.charge) this.load(v, u, dt); else v.pow += (1 - v.pow) * Math.min(1, dt * 2); if (v.M.emissive) v.u.uPower.value = v.pow * (u.type === 'laser' ? 1 + .15 * Math.sin(this.time * 5 + u.id) : u.T.jam || u.type === 'rail' ? .3 : .8); v.u.uBurn.value += ((1 - hp) * .62 - v.u.uBurn.value) * Math.min(1, dt * 4); v.u.uHeat.value = hot;
    // wounded: plates come off, smoke, then flames
    if (!u.T.soft && v.root.visible) { const lvl = hp < .22 ? 4 : hp < .42 ? 3 : hp < .62 ? 2 : hp < .82 ? 1 : 0; if (lvl >= v.left) { this.tear(v, lvl > 2 ? 2 : 1); v.left = lvl + 1; } }
    if (hp < .5 && !u.T.soft && (v.smoke -= dt) <= 0) { const bad = clamp((.5 - hp) / .4, 0, 1), c = .34 - .26 * bad; v.smoke = .16 - .09 * bad; F.puffs.put(r.position.x - Math.cos(u.a) * .22 * S, r.position.y + (u.air ? 0 : .26 * S), r.position.z - Math.sin(u.a) * .22 * S, .1, .35, 0, 1.5 + rand(), c, c * .97, c * .94, .28 + .3 * bad, .05, .3 + .2 * bad, .5); }
    if (hp < .6 && u.T.ship && u.alive && (v.plume = (v.plume || 0) - dt) <= 0) {
      // A ship that has been hit trails a black column from where it burns.
      const bad = clamp((.6 - hp) / .45, .15, 1), l = .2 * S; v.plume = .17 - .08 * bad;
      F_smoke(F, r.position.x - Math.cos(u.a) * l, .3, r.position.z - Math.sin(u.a) * l, bad);
      if (bad > .5 && rand() < .5) F_smoke(F, r.position.x + Math.cos(u.a) * l, .3, r.position.z + Math.sin(u.a) * l, bad * .8);
    }
    if (hp < .24 && !v.fl && !u.T.soft) { v.fl = F.sheet('fire_loop', { pos: r.position, size: .5 * S, loop: true, ...unlike(), t: rand() * 2, follow: q => { q.pos.set(r.position.x - Math.cos(u.a) * .24 * S, r.position.y + (u.air ? .02 : .2 * S), r.position.z - Math.sin(u.a) * .24 * S); return u.alive; } }) || 1; }
    if (u.T.ship) {
      r.position.y+=.008*Math.sin(this.time*2.7+u.id);
      r.rotation.x+=.022*Math.sin(this.time*1.87+u.id);
      if (Math.abs(u.v)>.1 && (v.trackS-=dt)<=0) {
        v.trackS=.072;
        this.surface?.water?.wake(u);
        const c=Math.cos(u.a), s=Math.sin(u.a);
        for (const side of [-1,1]) {
          const w=.069*S*side;
          // Bow spray only: the lane itself is drawn by the wake ribbon.
          if(rand()<Math.abs(u.v)/u.T.speed*.7)F.puffs.put(u.x+c*S*.41-s*w*.4,.02,u.z+s*S*.41+c*w*.4,-s*w*2.2+c*u.v*.4,.12+rand()*.2,c*w*2.2+s*u.v*.4,.42,.88,.97,1,.34,.016*S,.05*S,.05);
        }
      }
      if (!u.hand) this.marks.put(u.x,0,u.z,r.quaternion,.48*S,S*(u.T.carrier ? .107 : .075),.69,.61*S,this.ring[u.team],this.sel.has(u.id) ? .93 : .29);
    } else if (!u.air && v.landed && !u.hand) {
      if (!v.legs) v.trackS += Math.abs(u.v) * dt; const w = u.T.wide * S * .56; if (v.trackS > w) { v.trackS = 0; this.world.track(u.x, u.z, u.a, w); if (rand() < .55) F.puffs.put(u.x - Math.cos(u.a) * S * .5, u.y + .03, u.z - Math.sin(u.a) * S * .5, 0, .08, 0, 1.1, .6, .56, .5, .13, .06, .26, .12); }
      const y = u.y, on = this.sel.has(u.id), mine = this.battle.human !== -1 && u.team === this.me; if (v.legs) { r.updateMatrixWorld(); for (const g of v.legs) { const p = g.f.getWorldPosition(this.t1), c = Math.cos(u.a), s = Math.sin(u.a), h = Math.max(0, p.y - y - g.A[1] * S); this.marks.put(p.x + c * .04, y, p.z + s * .04, r.quaternion, .13, .085, .95 * Math.max(.15, 1 - h * 5), 0, null, 0); } this.marks.put(u.x, y, u.z, r.quaternion, -.40 * S, -.36 * S, .42, .66 * S, this.ring[u.team], on ? .95 : .34 * (mine ? 1 : .9)); } else this.marks.put(u.x, y, u.z, r.quaternion, .47 * S, u.T.wide * S * .46, v.fall > 1 ? .2 : .95, .66 * S, this.ring[u.team], on ? .95 : .34 * (mine ? 1 : .9));
    } else if (u.air && !u.hand) { const g = F.floor(u.x, u.z); if (g > -.5) this.marks.put(u.x, g, u.z, this.q.identity(), -.7 * S, -.7 * S, .2 * k, .42 * S, this.ring[u.team], this.sel.has(u.id) ? .9 : .22); }
    if (u.beam && u.beam.ex != null) this.beam(v, u, dt);
  }
  /** the railgun loads: the coils brighten, small arcs jump along the rails */
  load(v, u, dt) {
    const k = clamp(1 - u.charge.t / u.charge.T, 0, 1), F = this.fx, A = this.tip(u), c = this.look(u.team) ? [1, .42, .2] : [.4, .75, 1]; v.pow = 1 + 3.4 * k * k + .5 * k * rand(); if (rand() < dt * (8 + 60 * k)) { const s = rand() * .7, x = A.x - Math.cos(u.a + u.tur) * s, z = A.z - Math.sin(u.a + u.tur) * s; F.sparks(x, A.y - Math.sin(u.gp) * s, z, 2, { speed: 1.6 + 2 * k, up: .2, life: .22, size: .008, col: c.map(q => Math.min(1, q + .3)) }); }
    if (rand() < dt * 30) F.light(A.x, A.y, A.z, ...c, .5 + 1.6 * k, .07, 1.6 + k); F.streaks.glow(A, .05 + .16 * k * (.8 + .4 * rand()), ...c, .9 * k);
  }
  on_charge({ u, time }) { const v = this.vis.get(u.id); if (v) this.audio?.whine?.(v.root.position, this.cam, time); }
  /** the slug is at the other end at once: what is left in the air is a white line that goes out and a thin trail that drifts apart */
  on_rail({ u, ex, ey, ez, dx, dy, dz, n, ward, L }) {
    const v = this.vis.get(u.id), F = this.fx, A = this.tip(u), E = new V3(ex, ey, ez), d = new V3(dx, dy, dz), D = A.distanceTo(E), c = this.look(u.team) ? [1, .45, .22] : [.45, .78, 1]; v.rec = 2.1; v.pow = 5; (this.slugs ||= []).push({ A, E, c, t: 0 });
    F.muzzle(A, d, 1.15, 'heavy'); F.sparks(A.x, A.y, A.z, 60, { dir: d, cone: .32, speed: 9, life: .3, size: .012, col: c.map(q => Math.min(1, q + .25)) }); F.light(A.x, A.y, A.z, ...c, 4.5, .22, 5); F.shock(A.x, A.y, A.z, .9); F.shake = Math.max(F.shake, .5); F.dust(u.x, Math.max(0, F.floor(u.x, u.z)), u.z, 14, { speed: 2.1, s0: .05, s1: .4, alpha: .28 });
    for (let s = .3; s < D; s += .17) { const w = s * 5.2; F.puffs.put(A.x + dx * s, A.y + dy * s, A.z + dz * s, -dz * Math.cos(w) * .12 + dx * .5, .05 + Math.sin(w) * .1, dx * Math.cos(w) * .12 + dz * .5, .7 + rand() * .7, .84, .86, .88, .26, .018, .10, .03); }
    this.snd('cannon', A, { v: .75, rate: 1.55 }); this.snd('laser', A, { v: .7, rate: 2.3 }); this.snd('blast', A, { v: .3, rate: 2.2 });
    for (const { e, x, y, z } of L) { const P = new V3(x, y, z); if (e.man) continue; const q = this.vis.get(e.id); if (q) { q.at = [x, y, z]; q.shock = [dx, dz]; q.hot = 1; } F.impact(P, [-dx, .3, -dz], 'shell', 'unit', 1); F.sparks(x + dx * .4, y, z + dz * .4, 46, { dir: d, cone: .4, speed: 8, life: .45, size: .014 }); this.snd('clang', P, { v: .8, rate: .8 }); this.snd('boom2', P, { v: .6, rate: 1.2 }); }
    if (ward) { F.sparks(ex, ey, ez, 60, { dir: d.clone().negate(), cone: .9, speed: 5, life: .5, size: .013, col: c }); return; } if (n) { const T = this.world.meet(ex, ey, ez, dx, dy, dz, n.wall), P = T ? new V3(...T.p) : E; F.impact(P, T?.n || n.n || [0, 1, 0], 'shell', 'table', 1); this.world.scorch(P.x, P.y, P.z, .5, .8, T); this.snd('boom2', P, { v: .6, rate: .9 }); }
  }
  slug(dt) { const F = this.fx, S = this.slugs; for (let i = S.length - 1; i >= 0; i--) { const s = S[i], k = 1 - (s.t += dt) / .26; if (k <= 0) { S.splice(i, 1); continue; } F.streaks.put(s.A, s.E, .012 * k + .002, .012 * k + .002, 1, 1, 1, 1.4 * k); F.streaks.put(s.A, s.E, .05 * k, .05 * k, ...s.c, 1.1 * k * k); } }
  /** its signal is gone: the drone flickers, the missile loses its way */
  on_pulse({u}) { this.powers.wave(u.x,u.y,u.z,u.T.jam*1.45,this.look(u.team)); }
  on_jammed({ u, e, s }) { const o = e || s, F = this.fx, v = this.vis.get(u.id); if (v) v.pow = 3; F.sparks(o.x, o.y + (e ? .1 : 0), o.z, 18, { speed: 1.7, up: 0, life: .35, size: .009, col: this.look(u.team) ? [1, .55, .35] : [.5, .85, 1] }); F.light(o.x, o.y, o.z, .5, .8, 1, .8, .12, 1.6); this.snd('hit', new V3(o.x, o.y, o.z), { v: .3, rate: 2.6 }); }
  /** two legs: each foot stands still on the table while the body goes over it, then swings through */
  stride(v, u, dt) {
    const L = .66, ST = .62, on = v.walk = (v.walk || 0) + (clamp((Math.abs(u.v) + Math.abs(u.w || 0) * .25) / .16, 0, 1) - (v.walk || 0)) * Math.min(1, dt * 5), f = ((u.steps || 0) / L) % 1, half = L * ST / 2, back = u.v < 0 ? -1 : 1; let sink = .012 * on * Math.cos(f * 12.566); v.body.position.y = sink - .02 * on; v.body.rotation.x = Math.sin(f * 6.2832) * .035 * on; if (v.turret) v.turret.rotation.z = Math.sin(f * 12.566 + .8) * .012 * on - v.rec * .02;
    v.legs.forEach((g, i) => { const p = (f + i * .5) % 1; let x, y = 0, pit = 0; if (p < ST) { x = half - 2 * half * p / ST; if (g.air) { g.air = false; if (on > .3) this.stomp(v, u, i); } } else { const s = (p - ST) / (1 - ST), e = s * s * (3 - 2 * s); x = -half + 2 * half * e; y = .13 * Math.sin(Math.PI * s); pit = -.35 * Math.sin(Math.PI * s) * (1 - s); g.air = true; }
      const X = g.A[0] + x * back * on - g.H[0], Y = g.A[1] + y * on - v.body.position.y - g.H[1], D = clamp(Math.hypot(X, Y), .15, (g.L1 + g.L2) * .998), ph = Math.atan2(Y, X), al = Math.acos(clamp((g.L1 * g.L1 + D * D - g.L2 * g.L2) / (2 * g.L1 * D), -1, 1)), t1 = ph + al, kx = Math.cos(t1) * g.L1, ky = Math.sin(t1) * g.L1, t2 = Math.atan2(Math.sin(ph) * D - ky, Math.cos(ph) * D - kx); g.t.rotation.z = t1 - g.a1; g.s.rotation.z = t2 - g.a2 - g.t.rotation.z; g.f.rotation.z = -(t2 - g.a2) + pit * on; });
  }
  stomp(v, u, i) { const c = Math.cos(u.a), s = Math.sin(u.a), q = i ? -.36 : .36, x = u.x + c * .2 - s * q, z = u.z + s * .2 + c * q, y = Math.max(0, this.fx.floor(x, z)); this.fx.dust(x, y, z, 7, { speed: 1.1, s0: .05, s1: .3, alpha: .26 }); this.fx.shake = Math.max(this.fx.shake, .12); this.snd('clang', new V3(x, y, z), { v: .22, rate: .38 + rand() * .06 }); }
  /** two fans at the back of the attack plane, and its thin trails in a turn */
  /** the outermost point of the wing, measured on the model */
  wingTips(u, v) {
    const p=new V3(), m=new THREE.Matrix4(), back=new THREE.Matrix4().copy(v.root.matrixWorld).invert();
    let best=[-.08,-.02,u.T.size*.31];
    v.root.traverse(o=>{
      const a=o.isMesh && o.geometry?.attributes.position;
      if(!a || a.count<300)return;
      m.multiplyMatrices(back,o.matrixWorld);
      for(let i=0;i<a.count;i+=2){p.fromBufferAttribute(a,i).applyMatrix4(m);if(p.z>best[2] && p.z<u.T.size)best=[p.x,p.y,p.z];}
    });
    return best;
  }
  engines2(v, u, dt) {
    const r = v.root; r.updateMatrixWorld();
    if (u.T.fighter && r.visible && !this.battle.over) {
      // Two hot nozzles, or one. The flame grows with the throttle.
      const S = u.T.size, one = SINGLE.has(u.type), k = u.boosting ? 1 : clamp((u.v / u.T.speed - .7) * .9, .2, .55), f = .9 + .1 * rand();
      for (const s of one ? [0] : [-1, 1]) {
        const outlet = !v.body.visible && this.heroSeat?.v === v ? this.heroSeat.model?.nozzles : null;
        const x = outlet?.x ?? -.475, y = outlet?.y ?? .004, z = outlet?.z ?? .047;
        const p = this.t1.set(x*S,y*S,s*S*z).applyMatrix4(r.matrixWorld), q = this.t2.set((x - (u.boosting ? .3 : .16) * k * f) * S, y*S,s*S*z).applyMatrix4(r.matrixWorld);
        this.fx.streaks.glow(p, S * (.03 + .022 * k), 1, .6, .3, (.34 + .4 * k) * f);
        v.thrust = (v.thrust ?? k) + (k - (v.thrust ?? k)) * Math.min(1, dt * 7);
        this.flames.put(p, q.sub(p).normalize(), S * (outlet?.r ?? (one ? .033 : .027)), S * (.1 + .42 * v.thrust), v.thrust, u.id + s * .3);
      }
      if (u.boosting && !v.lit) v.ring = .34;
      v.lit = u.boosting;
      if (v.ring > 0 && u.hand) {
        // The air condenses in a ring as the afterburner lights.
        v.ring -= dt;
        for (let i = 0; i < 5; i++) {
          const a = rand() * 6.283, w = this.t1.set((.02 - .1 * rand()) * S, Math.cos(a) * .19 * S, Math.sin(a) * .24 * S).applyMatrix4(r.matrixWorld);
          this.fx.puffs.put(w.x, w.y, w.z, Math.cos(u.a) * u.v * .8, 0, Math.sin(u.a) * u.v * .8, .24, .93, .96, 1, .1, .03 * S, .07 * S, 0);
        }
      }
    }
    if (u.T.fighter && r.visible && !this.battle.over) {
      // Damp air condenses at the wing tips while the wing is working hard.
      const S=u.T.size, load=clamp((Math.abs(u.w||0)*u.v/u.T.speed-.42)/.7,0,1)+clamp((Math.abs(u.gr||0)-.4)/.6,0,.6);
      if(load>.3 && u.hand && rand()<dt*70) {
        // and in a thin sheet over the roots.
        for(const s of [-1,1]) {
          const w=this.t1.set((.02-.22*rand())*S,.045*S,s*(.09+.13*rand())*S).applyMatrix4(r.matrixWorld);
          this.fx.puffs.put(w.x,w.y,w.z,Math.cos(u.a)*u.v*.72,0,Math.sin(u.a)*u.v*.72,.26,.94,.97,1,.13*load,.03*S,.1*S,0);
        }
      }
      const [bx,by,bz]=v.tips||=this.wingTips(u,v);
      for (const s of [-1,1]) {
        const p=this.t1.set(bx,by,s*bz).applyMatrix4(r.matrixWorld);
        this.trails.add(u.id*4+(s>0?.25:.5),p.x,p.y,p.z,VAPOUR,Math.min(1,load));
      }
    } else if (Math.abs(u.roll) > .5) for (const s of [-1, 1]) { const p = this.t1.set(-.08, -.02, s * (u.T.fighter ? u.T.size*.31 : .87)).applyMatrix4(r.matrixWorld); this.fx.puffs.put(p.x, p.y, p.z, 0, 0, 0, .5, .9, .9, .92, .12 * (Math.abs(u.roll) - .5), .012, .03, 0); } }
  beam(v, u, dt) {
    const b = u.beam, F = this.fx, A = this.tip(u), E = new V3(b.ex, b.ey, b.ez), t = b.T - b.t, k = Math.min(1, t * 14) * Math.min(1, b.t * 9), col = this.look(u.team) ? [1, .10, .04] : [.10, .50, 1]; F.beam(A, E, col, k, .034 + .014 * k); F.light(A.x, A.y, A.z, ...col, .9 * k, .05, 2); F.light(E.x, E.y + .08, E.z, ...(b.hit || b.n ? [1, .55, .25] : col), 2.1 * k, .05, 2.6);
    if (b.hit || b.n) { const N = b.n ? new V3(b.n.n[0], b.n.n[1], b.n.n[2]) : new V3(-b.dx, .5, -b.dz); v.bs = (v.bs || 0) + dt * 170; const n = v.bs | 0; v.bs -= n; F.sparks(E.x, E.y, E.z, n, { dir: N, cone: .8, speed: 4.4, life: .5, size: .013 }); if (rand() < dt * 26) F.puffs.put(E.x, E.y, E.z, N.x * .4, .5, N.z * .4, 1.1, .3, .29, .28, .3, .04, .3, .4); if (b.hit) { const q = this.vis.get(b.hit.id); if (q) q.hot = Math.min(1.3, q.hot + dt * 2.2); } }
    if (b.n) { const l = v.lb; if (!l || Math.hypot(l[0] - E.x, l[1] - E.z) > .07) { v.lb = [E.x, E.z]; this.world.scorch(E.x, E.y, E.z, .12, 1, this.world.meet(E.x, E.y, E.z, E.x - A.x, E.y - A.y, E.z - A.z, b.n.wall), true); } }
  }
  wreck(v, dt) {
    v.t += dt; const k = clamp(v.t * 7, 0, 1), u = v.unit, S = u.T.size; v.u.uBurn.value = Math.max(v.u.uBurn.value, k); v.hot = Math.max(0, v.hot - dt * .11); v.u.uHeat.value = v.hot * (.85 + .15 * Math.sin(v.t * 9 + v.seed)); const q = Math.min(1, v.t * 3); v.root.position.y = v.seat.y - .035 * S * q + Math.sin(Math.min(1, v.t * 4) * Math.PI) * .09; v.root.rotation.set(-v.seat.r + .05 * q * (v.seed > 1 ? 1 : -1), -u.a, v.seat.p - .03 * q);
    this.marks.put(u.x, v.seat.y, u.z, v.root.quaternion, .47 * S, u.T.wide * S * .46, 1, 0, null, 0); const end = v.burnFor + 14; if (v.t < end && (v.smoke = (v.smoke || 0) - dt) <= 0) { const e = 1 - v.t / end; v.smoke = .1 + .16 * (1 - e); const c = .05 + .1 * (1 - e), p = v.root.position; this.fx.puffs.put(p.x + (rand() - .5) * .2, p.y + .3 * S, p.z + (rand() - .5) * .2, .12, .5, .05, 2.6 + rand() * 1.2, c, c * .97, c * .94, .5 * e + .08, .1, .55, .75); }
    if (v.t < v.burnFor && rand() < dt * 5) { const p = v.root.position; this.fx.sparks(p.x, p.y + .25, p.z, 1, { speed: .9, life: 1.3, grav: -.7, size: .011 }); } if (v.t < v.burnFor) { const p = v.root.position; if (rand() < .5) this.fx.light(p.x, p.y + .3, p.z, 1, .45, .12, .55 + .2 * rand(), .06, 1.8); }
  }
  jet(v, dt) {
    const j = v.jet, r = v.root; if (!this.battle.jets.includes(j)) { this.scene.remove(r); this.jets.delete(j.id);
      if (j.carrier) { v.mat.dispose(); this.made.splice(this.made.indexOf(v),1); }
      return; } r.position.set(j.x, j.y, j.z); r.rotation.set(j.bank, -Math.atan2(j.dz, j.dx), j.pitch || 0); r.updateMatrixWorld();
    if (j.carrier) {
      const size=this.battle.driver?1:clamp(this.cam.position.distanceTo(r.position)/36,1,2.5);
      r.scale.setScalar(size);r.updateMatrixWorld();
      const h=this.fx.floor(j.x,j.z);
      if (h>-.5 && j.y>.31) this.marks.put(j.x,h,j.z,this.q.identity(),-.27,-.18,.17,0,null,0);
      if (j.phase==='attack' || j.phase==='return') {
        const a=this.t1.set(-.21,0,0).applyMatrix4(r.matrixWorld);
        const b=this.t2.set(-.33,0,0).applyMatrix4(r.matrixWorld);
        this.fx.streaks.put(b,a,.014,.045,1,.5,.22,.77);
      }
      if (v.burning || j.hp<34) this.fx.puffs.put(j.x,j.y,j.z,0,.14,0,.83,.23,.24,.28,.38,.05,.21,.1);
      return;
    }
    for (const s of [-1, 1]) { const a = this.t1.set(-JET.size * .5, 0, s * .1 * JET.size * .6).applyMatrix4(r.matrixWorld), b = this.t2.set(-JET.size * (.72 + .06 * rand()), 0, s * .1 * JET.size * .6).applyMatrix4(r.matrixWorld); this.fx.streaks.put(b, a, .02, .085, 1, .5, .22, .85); }
    const jf = this.fx.floor(j.x, j.z); if (jf > -.5) this.marks.put(j.x, jf, j.z, this.q.setFromAxisAngle(this.t1.set(0, 1, 0), -Math.atan2(j.dz, j.dx)), -1.35, -1.0, .17, 0, null, 0);
    if (!v.burning && j.hp < JET.hp * .6) { const c = .22 + .3 * j.hp / JET.hp; v.gap = (v.gap || 0) + JET.speed * dt; for (; v.gap > .17; v.gap -= .17) { const a = .7 + v.gap; this.fx.puffs.put(j.x - j.dx * a, j.y, j.z - j.dz * a, 0, .15, 0, 1.3 + rand() * .6, c, c, c, .26, .12, .42, .3); } }   // hit but still flying
    if (v.burning) { v.u.uBurn.value = Math.min(.7, v.u.uBurn.value + dt); for (let i = 0; i < 3; i++) { this.fx.puffs.put(j.x - j.dx * rand(), j.y, j.z - j.dz * rand(), 0, .2, 0, 2.2, .08, .075, .07, .6, .14, .6, .3); } this.fx.sparks(j.x, j.y, j.z, 5, { speed: 1.5, life: .7, size: .03, grav: 1, col: [1, .4, .08] }); }
  }
  shots(B, dt) {
    const F = this.fx, m = this._m ||= new THREE.Matrix4(), one = new V3(1, 1, 1); let n = 0; for (const s of B.shots) {
      const L = Math.hypot(s.vx, s.vy, s.vz) || 1, dx = s.vx / L, dy = s.vy / L, dz = s.vz / L, h = this.t1.set(s.x, s.y, s.z);
      if (s.kind==='torpedo') {
        const tail=this.t2.set(s.x-dx*.78,.065,s.z-dz*.78);
        F.streaks.put(tail,h,.055,.09,1,.65,.18,1);
        for (const side of [-.21,.21]) {
          F.streaks.put(this.t3.set(s.x-2.5*dx-side*dz,.067,s.z-2.5*dz+side*dx),h,.04,.085,.77,.94,1,.88);
        }
        if ((s.foam=(s.foam||0)-dt)<=0) {
          s.foam=.064;
          this.surface.water?.trail(s.x,s.z,Math.atan2(dz,dx));
          F.puffs.put(tail.x,.037,tail.z,0,.016,0,.6,.72,.92,1,.42,.047,.15,.03);
        }
      }
      else if (s.kind === 'shell') { F.streaks.put(this.t2.set(s.x - dx * (s.big ? 1.1 : .75), s.y - dy * .75, s.z - dz * (s.big ? 1.1 : .75)), h, .008, s.big ? .052 : .034, 1, .58, .2, 1); if (s.big && rand() < .8) F.puffs.put(s.x - dx * .3, s.y - dy * .3, s.z - dz * .3, 0, .05, 0, .7, .7, .69, .68, .14, .03, .13, .03); }
      else if (s.kind === 'plasma') this.powers.ball(s, dt);
      else if (s.kind === 'grenade') { if (n < 90) { this.q.setFromAxisAngle(this.t3.set(.6, .2, .77), s.age * 14); m.compose(h, this.q, this.t2.set(.26, .55, .55)); this.ammo.setMatrixAt(n++, m); } }
      else if (s.kind === 'arty') { if (!s.sung) { s.sung = 1; const left = s.y / -s.vy; this.snd('howl', this.t2.set(s.x + s.vx * left, 0, s.z + s.vz * left), { v: .45, rate: .9 + rand() * .2, left }); } F.streaks.put(this.t2.set(s.x - dx * .9, s.y - dy * .9, s.z - dz * .9), h, .01, .05, 1, .62, .3, .8); if (n < 90) { this.q.setFromUnitVectors(this.t3.set(1, 0, 0), this.t2.set(dx, dy, dz)); m.compose(h, this.q, this.t3.set(1.2, 1.5, 1.5)); this.ammo.setMatrixAt(n++, m); } }
      else if (s.kind === 'lob' || s.kind === 'mortar') { const b = s.kind === 'lob', l = b ? 1 : .42, left = s.T - s.age; if (!s.sung && left < (b ? 1.35 : 1.05)) { s.sung = 1; if (left > .2) this.snd(b ? 'howl' : 'whistle', this.t2.set(s.X, s.Y, s.Z), { v: b ? .5 : .3, rate: .94 + rand() * .13, left }); } F.streaks.put(this.t2.set(s.x - dx * l, s.y - dy * l, s.z - dz * l), h, b ? .008 : .003, b ? .038 : .014, 1, .64, .34, b ? .7 : .45); if (rand() < (b ? .7 : .4)) for (let q = b ? 2 : 1; q--;) { const o = .1 + rand() * .34; F.puffs.put(s.x - dx * o, s.y - dy * o, s.z - dz * o, 0, .03, 0, b ? .8 : .5, .72, .71, .7, .13, b ? .035 : .015, b ? .13 : .06, .03); } if (n < 90) { this.q.setFromUnitVectors(this.t3.set(1, 0, 0), this.t2.set(dx, dy, dz)); m.compose(h, this.q, b ? this.t3.set(.72, .78, .78) : this.t3.set(.2, .34, .34)); this.ammo.setMatrixAt(n++, m); } }
      else if (s.hv) F.streaks.put(this.t2.set(s.x - dx * .6, s.y - dy * .6, s.z - dz * .6), h, .005, .020, 1, .78, .40, 1);
      else if (s.snipe) F.streaks.put(this.t2.set(s.x - dx * 1.5, s.y - dy * 1.5, s.z - dz * 1.5), h, .001, .011, 1, .90, .66, 1.2);
      else if (s.small) F.streaks.put(this.t2.set(s.x - dx * .3, s.y - dy * .3, s.z - dz * .3), h, .002, .0075, 1, .80, .45, .8);
      else if (s.mg === 2) F.streaks.put(this.t2.set(s.x - dx * .44, s.y - dy * .44, s.z - dz * .44), h, .004, .016, 1, .72, .32, 1);
      else if (s.mg) F.streaks.put(this.t2.set(s.x - dx * .3, s.y - dy * .3, s.z - dz * .3), h, .003, .011, 1, .80, .42, .9);
      else if (s.mini) { const k = s.id % 3 ? .6 : 1, l = .95 + .45 * k; F.streaks.put(this.t2.set(s.x - dx * l, s.y - dy * l, s.z - dz * l), h, .006, .015 + .010 * k, 1, .62 + .12 * k, .24, .75 + .75 * k); }
      else if (s.kind === 'round') F.streaks.put(this.t2.set(s.x - dx * .42, s.y - dy * .42, s.z - dz * .42), h, .005, .017, 1, .72, .32, .95);
      else {
        if (n < 90) { this.q.setFromUnitVectors(this.t3.set(1, 0, 0), this.t2.set(dx, dy, dz)); m.compose(h, this.q, s.kind === 'bomb' ? this.t3.set(1.5, 2, 2) : this.t3.set(.8, .8, .8)); this.ammo.setMatrixAt(n++, m); }
        if (s.asm || s.sam) {
          const fast=s.family==='hyper'||s.family==='fast', tail=this.t2.set(s.x-dx*.13,s.y-dy*.13,s.z-dz*.13), up=s.age<.9;
          F.streaks.glow(tail,s.sam?.075:fast?.13:.085,1,.72,.4,.8);
          F.streaks.put(this.t3.set(s.x-dx*(up?.75:fast?1.25:.5),s.y-dy*(up?.75:fast?1.25:.5),s.z-dz*(up?.75:fast?1.25:.5)),tail,.003,up?.05:.026,1,.8,.5,1.3);
          // The climb out of the cell stands as a pillar, the flight is a line of its own.
          const rise=s.asm && s.vls && s.age<1;
          if(s.asm && s.vls && s.age<1.1)this.trails.add('p'+s.id,tail.x,tail.y,tail.z,PILLAR,1);
          if(!rise)this.trails.add(s.id,tail.x,tail.y,tail.z,s.sam?ARC:s.family==='hyper'?ROPE:HAZE,s.idle?.3:1);
          if (s.asm && s.y<.6 && s.age>1.2 && (s.foam=(s.foam||0)-dt)<=0) {
            // The wash of a sea skimmer: spray torn from the crests.
            s.foam=.05;
            this.surface.water?.trail(s.x,s.z,Math.atan2(dz,dx));
            F.puffs.put(s.x-dx*.3,.03,s.z-dz*.3,(rand()-.5)*.3,.14+rand()*.25,(rand()-.5)*.3,.42,.86,.95,1,.36,.03,.16,.04);
          }
          if(up && rand()<.5)F.light(s.x,s.y,s.z,1,.66,.32,.9,.05,1.9);
          continue;
        }
        if (s.by?.T?.fighter && s.kind==='missile') {
          const jet=this.t2.set(s.x-dx*.16,s.y-dy*.16,s.z-dz*.16);
          F.streaks.glow(jet,.115,1,.69,.34,.82);
          F.streaks.put(this.t3.set(s.x-dx*1.5,s.y-dy*1.5,s.z-dz*1.5),jet,.004,.028,1,.87,.61,1.3);
          this.trails.add(s.id,s.x-dx*.2,s.y-dy*.2,s.z-dz*.2,SMOKE,s.lost?.5:1);
        }
        if (s.kind !== 'bomb') { const tail = this.t2.set(s.x - dx * .1, s.y - dy * .1, s.z - dz * .1); F.streaks.put(this.t3.set(s.x - dx * ((s.fire ? .62 : .34) + .1 * rand()), s.y - dy * (s.fire ? .66 : .38), s.z - dz * (s.fire ? .66 : .38)), tail, .008, s.fire ? .062 : .042, 1, s.fire ? .46 : .55, s.fire ? .12 : .2, s.fire ? 1.5 : 1.1); s.p = (s.p || 0) + L * dt; const st = s.fire ? .30 : s.by?.T?.fighter ? 1.1 : .085; while (s.p > st) { s.p -= st; F.puffs.put(s.x - dx * (.2 + s.p), s.y - dy * (.2 + s.p), s.z - dz * (.2 + s.p), (rand() - .5) * .12, .04, (rand() - .5) * .12, .9 + rand() * .7, .76, .75, .74, .27, .046, .19, .05); } if (rand() < (s.fire ? .08 : .4)) F.light(s.x, s.y, s.z, 1, .6, .25, s.fire ? 1.2 : .45, .05, s.fire ? 2.4 : 1.3); }
      }
    }
    for (const f of B.flares) if (!(f.wait > 0)) {                         // burning flares: a white-hot point that drips sparks, with thin smoke behind it
      const k = Math.min(1, f.t * 3) * (.8 + rand() * .35), l = Math.hypot(f.vx, f.vy, f.vz) || 1; F.streaks.glow(this.t1.set(f.x, f.y, f.z), .15, 1, .72, .36, k); F.streaks.put(this.t2.set(f.x - f.vx / l * .2, f.y - f.vy / l * .2, f.z - f.vz / l * .2), this.t1, .003, .018, 1, .7, .34, .8 * k); if (rand() < .3) F.light(f.x, f.y, f.z, 1, .75, .42, .4 * k, .06, 1.5);
      if(f.u?.T.fighter) {
        const head=this.t1.set(f.x,f.y,f.z);
        F.streaks.glow(head,.31,1,.42,.13,k*.54);
        F.streaks.put(this.t2.set(f.x-f.vx*.18,f.y-f.vy*.18,f.z-f.vz*.18),head,.002,.026,1,.9,.64,k);
      }
      f.p = (f.p || 0) + l * dt; while (f.p > .08) { f.p -= .08; F.puffs.put(f.x, f.y, f.z, (rand() - .5) * .1, .06, (rand() - .5) * .1, .8 + rand() * .6, .82, .81, .8, .2, .035, .15, .04); } if (rand() < dt * 26) F.sparks(f.x, f.y, f.z, 1, { speed: .5, life: .5, size: .010, col: [1, .74, .36] });
    }
    this.ammo.count = n; this.ammo.visible = n > 0; if (n) this.ammo.instanceMatrix.needsUpdate = true;
  }

  // ---- aiming the air strike: a run of moving chevrons on the table ----
  makePath() {
    const g = new THREE.PlaneGeometry(1, 1, 60, 6).rotateX(-Math.PI / 2), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, uniforms: { t: { value: 0 }, k: { value: 1 }, L: { value: 8 } }, vertexShader: 'varying vec2 p; uniform float L; void main(){ p = position.xz; vec4 w = modelMatrix * vec4(position, 1.); gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'varying vec2 p; uniform float t, k, L; void main(){ float x = p.x * L, y = abs(p.y) * 2.; float c = fract(x * 1.1 - y * .55 - t * 1.9); float ch = smoothstep(.0, .06, c) * smoothstep(.42, .36, c) * smoothstep(1., .92, y); float edge = smoothstep(.93, .97, y); float a = (ch * .75 + edge * .9 + .14) * smoothstep(.5, .36, abs(p.x)) * k; gl_FragColor = vec4(mix(vec3(1., .42, .10), vec3(1., .85, .5), ch * .5), a); }' });
    const q = new THREE.Mesh(g, m); q.visible = false; q.renderOrder = 3; q.frustumCulled = false; return q;
  }
  setAim(a) { this.aim = a; }
  /** the enemies the selected units have been told to attack: two red rings that breathe round each of them */
  chosen(B) {
    const S = this._ch ||= new Set(), q0 = this.q.identity(), k = .5 + .5 * Math.sin(this.time * 7); S.clear(); for (const u of B.units) if (u.alive && this.sel.has(u.id)) { const t = u.man ? u.q.hunt : u.order?.kind === 'attack' ? u.order.target : null; if (!t) continue; if (t.crew) S.add(t); else if (t.man) S.add(t.q); else if (t.alive) S.add(t); }
    for (const t of S) for (const e of t.crew || [t]) if (e.alive && (!e.T.radar && !e.T.mast || e.tracked)) { const R = (e.man ? .15 : .74 * e.T.size), y = e.air ? e.y : Math.max(0, e.y); this.marks.put(e.x, y, e.z, q0, .1, .1, 0, R * (1.02 + .10 * k), RING[1], .95); if (!e.man) this.marks.put(e.x, y, e.z, q0, .1, .1, 0, R * (1.30 - .12 * k), RING[1], .5 + .3 * k); }
  }
  ping(x, z, foe) { (this.pings ||= []).push({ x, z, t: 0, col: foe ? RING[1] : RING[0] }); }
  /** the place for a perk that strikes a circle: { x, z, r } or nothing */
  setPoint(a) { this.powers.point(a); }
  order(dt) { const a = this.aim, p = this.path; p.visible = !!a; if (!a) return; p.material.uniforms.t.value += dt; const L = 9; p.position.set(a.x, Math.max(.03, this.field.ground(a.x, a.z) + .03), a.z); p.rotation.y = -Math.atan2(a.dz, a.dx); p.scale.set(L, 1, 1.7); }

  // ---- picking ----
  ray(x01, y01) { const o = this.cam.position, d = this.t3.set(x01 * 2 - 1, 1 - y01 * 2, .5).applyMatrix4(this.cam.projectionMatrixInverse).applyMatrix4(this.cam.matrixWorld).sub(o).normalize(); return { o, d }; }
  pickTable(x01, y01) { const { o, d } = this.ray(x01, y01); if (!this.field) { if (d.y > -.02) return null; const t = -o.y / d.y; return [o.x + d.x * t, o.z + d.z * t]; } const L = 90, h = this.field.hit(o.x, o.y, o.z, o.x + d.x * L, o.y + d.y * L, o.z + d.z * L); if (h) return [h.x, h.z]; if (d.y > -.02) return null; const t = -o.y / d.y; return [o.x + d.x * t, o.z + d.z * t]; }
  screen(u, W, H) {
    if ((u.screened || (u.T?.radar || u.T?.mast) && !u.tracked) && u.team!==this.me && this.battle.human!==-1 && !this.battle.over) return null;
    const v = this.t1.set(u.x, u.y + (u.air ? 0 : .2), u.z).project(this.cam); return v.z > 1 ? null : [(v.x * .5 + .5) * W, (.5 - v.y * .5) * H]; }
  /** the unit under the finger or the nearest one beside it; `beside`: how far beside it, in points of the screen. A big vehicle is hit anywhere on its body, for one in the air the finger may be less exact */
  pickUnit(px, py, W, H, max = 40, team = null) { let b = null, bd = max; for (const u of this.battle?.units || []) { if (!u.alive || (team != null && u.team !== team)) continue; const s = this.screen(u, W, H); if (!s) continue; const far = Math.hypot(u.x - this.cam.position.x, u.y - this.cam.position.y, u.z - this.cam.position.z), size = u.T.size * this.cam.projectionMatrix.elements[5] * H * .5 / far, d = Math.hypot(s[0] - px, s[1] - py) - Math.min(60, size * .3) - (u.air ? 8 : 0); if (d < bd) { bd = d; b = u; } } this.beside = bd; return b; }

  /** A model is about to be dropped while the old battle is still on the screen: nothing may draw it any more. */
  part(M) { const L = []; this.scene.traverse(o => { if (o.isMesh && [o.material].flat().some(m => m?.map === M.map)) L.push(o); }); for (const o of L) o.removeFromParent(); }

  // compile everything before the first shot, so nothing stutters in the fight
  async warm(names = Object.keys(this.lib)) {
    const S = this.scene, R = this.r, L = Object.fromEntries(names.map(n => [n, this.lib[n]]).filter(q => q[1])), keep = [], c = new V3(0, -50, 0), turn = () => new Promise(requestAnimationFrame);
    this.world.bakeEnv(); this.world.warm();      // the room's reflections are part of every vehicle's shader
    // every picture goes to the graphics chip now, one a turn: the first explosion must not wait for its own
    for (const t of new Set([...Object.values(L).flatMap(M => [M.map, M.normalMap, M.rm]), ...Object.values(this.fxData.T), ...Object.values(this.fxData.defs).map(d => d?.mvTex)].filter(t => t?.isTexture))) { if (!R.properties.get(t).__webglInit) { R.initTexture(t); await turn(); } }
    for (const n of Object.keys(L)) for (const ds of [0, 1]) { const v = buildVehicle(L[n], 0); if (ds) { v.mat.side = THREE.DoubleSide; } v.root.position.copy(c); S.add(v.root); keep.push(v); if (L[n].parts.hull && ds) for (const s of [1, 2]) { wreck(L[n], s); for (const k of ['hull', 'turret']) if (L[n].parts[k] && n !== 'jet') shards(L[n], k); if (n === 'biker') chunks(L[n], 'hull', 3, s); else if (n === 'hornet') { chunks(L[n], 'hull', 5, s); chunks(L[n], 'hull', 3, s); } else if (TYPES[n]?.air) chunks(L[n], 'hull', 5, s); else if (n === 'jet') chunks(L[n], 'hull', 6, s); } }
    const vis = []; S.traverse(o => { if (o.isMesh && !o.visible) { o.visible = true; vis.push(o); } }); try { await R.compileAsync(S, this.cam); } catch { }
    // drawn once for real, shapes and shadows too, and at once covered by the picture that belongs there
    const all = []; for (const v of keep) v.root.traverse(o => { if (o.isMesh) { o.frustumCulled = false; all.push(o); } }); R.resetState(); this.world.render(); for (const o of vis) o.visible = false; for (const v of keep) S.remove(v.root); this.world.render();
  }
}
