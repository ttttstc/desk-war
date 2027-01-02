import { stock } from './arms.js';
import { commission, seaSweep, defend, strike, command, steerAsm, steerSam, plotted, chaff } from './shipwar.js';
import {recordFire, maneuverStep, drawRoute, retreat, ambush, impact} from './maneuvers.js';
import { resolveOperation, tactic, activeTactic } from './operations.js';
// The fight itself, without any drawing: driving, collisions, tactics, weapons, air strikes. 1 unit = one main battle tank.
// Heading a: forward = (cos a, sin a) in (x, z); three.js draws it with rotation.y = -a.
import { controlStep, hover, manualGunner, release } from './control.js';
import { sweep, vector, scan, intercept } from './airspace.js';
import { flyWing, launchWing, salvos } from './navy.js';
import { addEquipment, EQUIPMENT, gunPort } from './arsenal.js';
import * as SM from './same.js'; import { PACE, deskTank } from './field.js'; import { fly } from './flight.js'; import { copter } from './copter.js';

export const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const wrap = a => { a %= 6.283185307; return a > Math.PI ? a - 6.283185307 : a < -Math.PI ? a + 6.283185307 : a; };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// arm = damage taken from the front / side / rear
export const TYPES = {
  centauro: { name: 'Wheeled tank', cost: 8, size: 1.02, wide: .4, hp: 104, speed: 1.75, turn: 2.0, mass: .7, arm: [.8, 1.05, 1.3], slew: 2.4, range: [3.2, 9.5], gun: { kind: 'shell', dmg: 30, reload: 2.5, v: 17, spread: .022, splash: .43 } },
  segol: { name: 'Main battle tank', cost: 10, size: 1.08, wide: .5, hp: 135, speed: 1.15, turn: 1.45, mass: 1.2, roof: 'heavy', arm: [.58, 1, 1.4], slew: 1.6, range: [3, 8.5], gun: { kind: 'shell', dmg: 31, reload: 3.1, v: 17, spread: .018, splash: .48 }, alt: { kind: 'missile', dmg: 26, reload: 13, n: 2, gap: .35, v: 5.2, splash: .65 } },
  heavy: { name: 'Superheavy tank', aps: 1, roof: 'heavy', cost: 14, size: 1.42, wide: .62, hp: 262, speed: .72, turn: .8, mass: 2.6, arm: [.55, .9, 1.25], slew: .85, range: [3.5, 10], gun: { kind: 'shell', big: 1, dmg: 45, reload: 5.2, v: 14, spread: .02, splash: .95 } },
  laser: { name: 'Laser tank', cost: 11, size: 1.06, wide: .48, hp: 105, speed: 1.4, turn: 1.9, mass: .9, arm: [.8, 1, 1.25], slew: 2.0, range: [2.6, 7.5], gun: { kind: 'beam', dps: 92, time: .95, reload: 3.6 } },
  rocket: { name: 'Rocket carrier', cost: 9, size: 1.0, wide: .46, hp: 74, speed: 1.05, turn: 1.4, mass: .85, arm: [.95, 1.1, 1.35], slew: 1.2, range: [5.5, 13], gun: { kind: 'rocket', dmg: 30, reload: 9.5, n: 6, gap: .17, spread: .055, splash: .55 } },
  flak: { name: 'Flak tank', cost: 8, size: .98, wide: .46, hp: 88, speed: 1.3, turn: 1.6, mass: .85, arm: [.85, 1.05, 1.3], slew: 3.2, range: [2.4, 6.8], up: 9.6, gun: { kind: 'round', mini: 1, spin: .3, dmg: .5, air: 5, plane: 4, reload: 2.5, n: 44, gap: .032, v: 27, spread: .024, splash: 0 } },      // two rotary guns: a second and a half without a break, made for what flies, light on armour
  hornet: { name: 'Hornet drone', cost: 6, air: 1, size: .72, wide: .5, hp: 92, speed: 2.7, turn: 3.2, alt0: 1.75, range: [2.2, 5.5], gun: { kind: 'round', dmg: 2.5, reload: 1.9, n: 8, gap: .075, v: 20, spread: .04, splash: 0 } },
  manta: { name: 'Manta drone', cost: 8, air: 1, size: .95, wide: .7, hp: 112, speed: 2.0, turn: 2.2, alt0: 2.15, range: [2.5, 6.5], gun: { kind: 'missile', dmg: 16, reload: 5.8, n: 2, gap: .28, v: 6, splash: .55 } },
  // fast and cheap: two missiles that reach far and hit hard in the air, weak against armour, no armour of its own; `up` = how far it shoots at aircraft
  pickup: { name: 'Rocket pickup', cost: 5, size: .92, wide: .42, hp: 44, speed: 2.3, turn: 2.5, mass: .45, arm: [1, 1.1, 1.25], slew: 2.8, range: [2.4, 7.4], up: 10, aa: 1, gun: { kind: 'missile', dmg: 15, air: 3.6, reload: 5.4, n: 2, gap: .3, v: 8.5, splash: .5 } },
  // eight rockets at once from far away, nothing against aircraft
  mlrs: { name: 'Rocket salvo truck', cost: 13, size: 1.3, wide: .36, hp: 70, speed: 1, turn: 1.2, mass: 1, arm: [1, 1.15, 1.35], slew: 1, range: [6, 17], noAA: 1, gun: { kind: 'rocket', dmg: 42, reload: 10.5, n: 8, gap: .13, splash: .95, wide: 1.1 } },
  // stays far behind, out of sight, and fires over everything in a high arc. Thin plates, a weak machine gun; the gun turns only a little (`fix`): the whole vehicle turns with it
  sau: { name: 'Self-propelled gun', cost: 10, size: 1.2, wide: .36, hp: 72, speed: .95, turn: 1.2, mass: 1.1, arm: [1, 1.15, 1.35], slew: .8, fix: .2, hide: 1, range: [5.5, 19], roof: 'weak', perch: [-.17, .425, -.1], rod: [-.1, .285, .98], gun: { kind: 'lob', big: 1, dmg: 62, reload: 3.9, splash: 1.25, wide: .5, g: 46 } },
  // heavy flamethrower: from half as far as the self-propelled gun, twenty burning rockets in a high arc over a wide patch, and the ground there goes on burning. Hardly any armour; when it is hit
  // its own rockets go up: `boom.big` hurts everybody round it, friend and foe, evenly less with the distance
  tos: { name: 'Heavy flamethrower', cost: 14, size: 1.14, wide: .5, hp: 105, speed: 1.2, turn: 1.3, mass: 1.1, arm: [1, 1.15, 1.35], slew: .9, hide: 1, range: [4, 10.5], noAA: 1, rod: [-.434, .30, .70], boom: { r: 3.2, dmg: 105, big: 1 }, gun: { kind: 'salvo', dmg: 30, reload: 11, n: 20, gap: .1, splash: .72, wide: 2.1, g: 13, up: 2.7 } },
  // two legs, four missiles, two machine guns on top
  mech: { name: 'Walking robot', cost: 20, size: 1.15, wide: .8, hp: 295, speed: .5, turn: .9, mass: 3.2, arm: [.75, .9, 1.2], slew: 1.3, range: [2, 8], walk: 1, high: 1.45, guns: 2, roof: 'heavy', gun: { kind: 'missile', dmg: 24, reload: 6.5, n: 4, gap: .2, v: 6, splash: .65 }, flares: 2 },
  // a slow ball of plasma that bursts over a wide patch; blown up, it hurts everybody near it
  plasma: { name: 'Plasma tank', cost: 11, size: 1.04, wide: .5, hp: 70, speed: 1.3, turn: 1.7, mass: .8, arm: [.95, 1.1, 1.3], slew: 1.6, range: [2.6, 7.5], boom: { r: 1.75, dmg: 48 }, gun: { kind: 'plasma', dmg: 32, reload: 4.4, v: 3.5, splash: 1.45, area: 50 } },
  // rides into the most valuable thing he can find
  biker: { name: 'Kamikaze biker', cost: 4, size: .5, wide: .4, hp: 7, dodge: .62, speed: 3.5, turn: 4.6, mass: .1, arm: [1, 1, 1], slew: 9, range: [0, 40], soft: 1, noAA: 1, ram: 1, gun: { kind: 'ram', dmg: 270, splash: 1.05, area: 34 } },
  // flies a pass, turns round, comes back; the gun is fixed in the nose: it hits what the nose looks at
  warthog: { name: 'Attack plane', cost: 18, air: 1, plane: 1, size: 1.8, wide: .9, hp: 190, speed: 4, turn: 1.3, alt0: 2.9, range: [1.4, 7], gun: { kind: 'round', hv: 1, nose: 1, dmg: 2.9, air: 1.45, reload: 2.2, n: 46, gap: .022, v: 26, spread: .013, splash: 0 }, flares: 2, racks: 6, alt: { kind: 'missile', dmg: 24, reload: 9, n: 2, gap: .3, v: 7, splash: .65 } },
  // waits low behind something tall, rises, lets a salvo of straight rockets go, sinks again (copter.js); the gun under its nose picks its own targets, also in the air (`perch`, `chin`)
  heli: { name: 'Attack helicopter', cost: 14, air: 1, crew: 1, copter: 1, size: 2.4, wide: .3, hit: .5, hp: 144, speed: 2.9, turn: 1.9, alt0: 1.4, range: [3.2, 10], roof: 'chin', perch: [.79, -.08, 0], guns: 1, gun: { kind: 'pods', dmg: 15.5, reload: 6.8, n: 8, gap: .12, v: 12, spread: .03, splash: .5 }, flares: 1 },
  // carries no weapon: small drones that come near it fall, large ones lose their enemy, homing missiles fly past (`jam`: how far). It stays among its own
  jammer: { name: 'Jammer', cost: 7, size: 1.12, wide: .33, hp: 64, speed: 1.25, turn: 1.5, mass: .9, arm: [1, 1.1, 1.25], slew: 1, range: [0, 3], noAA: 1, jam: 4.7, gun: { kind: 'none' } },
  // loads for a long time, then one slug that is at the other end at once and goes through everybody who stands in the line
  rail: { name: 'Railgun', cost: 15, size: 1.2, wide: .47, hp: 96, speed: .95, turn: 1.2, mass: 1.2, arm: [.85, 1.05, 1.3], slew: 1.1, range: [4.5, 14], hatch: [-.085, .45, .072], gun: { kind: 'rail', dmg: 175, reload: 6.6, charge: 1.6, through: .8 } },
  // the drone operator's one drone
  fpv: { name: 'FPV drone', cost: 0, air: 1, size: .34, wide: .9, hp: 2.6, speed: 4.4, turn: 7, alt0: 1.25, range: [0, 40], soft: 1, ram: 1, gun: { kind: 'ram', dmg: 165, splash: .7, area: 22 } },
};
addEquipment(TYPES);
export const FIRE = { r: .56, life: 7, dps: 17, tick: .25, most: 48, mist: .52 };      // mist: so long after the rocket the cloud catches fire, and only then it does harm; a burning patch of ground: who stands in it is hurt, whoever's side he is on
import { advance, obscured, lure, reveal } from './diversion.js';
export const PERKS = ['strike', 'orbital', 'barrage', 'shield'];
export const bonus = r => r > 5 ? .1 : .01 * r;            // what a rank adds to a unit, to its armour and to the harm it does; the sixth is the hero
/** the land: from how near undergrowth is seen through, how long a shot gives a place away, and what high ground is worth */
export const VEIL = 4.6, LOUD = 2.6, CREST = { range: .22, dmg: .25 }; const AIMED = new Set(['shell', 'round', 'missile', 'rocket', 'rail', 'beam', 'plasma']);
export const ORBIT = { r: .85, wait: 3, time: 1.1, dmg: 640 }, BARRAGE = { r: 2.3, n: 10, dmg: 40, splash: .95 }, SHIELD = { r: 2.5, back: 1.7, half: 1.0, high: 1.55, hp: 560, time: 18 };
const GROUND = ['centauro', 'segol', 'heavy', 'laser', 'rocket', 'flak'], AIR = ['hornet', 'manta'];
export const JET = { speed: 13, alt: 3.1, size: 2.5, hp: 70 };
// every ground vehicle carries a roof machine gun: it picks its own target in the air and wears it down, burst by burst.
// light: short bursts; heavy (big tanks, the robot): long fast ones, more and stronger rounds; weak: the self-propelled gun's
export const MG = { jet: 9, dmg: .62, man: 9, near: 2.6 }, MGS = {
  light: { range: 6.6, dmg: .62, jetDmg: 3.2, n: 7, gap: .085, reload: 1.7, v: 22, spread: .05, slew: 5.5 },
  heavy: { range: 6.9, dmg: .66, man: 9, jetDmg: 3.4, n: 15, gap: .055, reload: 2.7, v: 25, spread: .055, slew: 4.4, big: 1 },
  // the helicopter's: slow heavy rounds for the ground, and for all that flies long bursts of a rotary gun (`sky`: harm of a round to a drone, `plane`: to the attack plane)
  chin: { range: 6.6, dmg: .8, man: 9, jetDmg: 3, n: 9, gap: .07, reload: 2, v: 25, spread: .042, slew: 3.6, sky: { range: 7.6, dmg: 1, air: 1.5, plane: 1, n: 30, gap: .032, reload: 1.1, spread: .03 } },
  weak: { range: 5.2, dmg: .45, jetDmg: 2.2, n: 5, gap: .1, reload: 2.3, v: 20, spread: .065, slew: 4.5 },
};
export const JAM = { miss: .75, hold: .7 };                // so many of the homing missiles lose their target near a jammer; a large drone is blind for so long after it has left
/** weapons that fire in an arc over things and need no clear line */
const over = T => T.gun.kind === 'rocket' || !!T.rod, STEEP = [1, 1.35, 1.8, 2.5, 3.4];
// flares: a missile near the plane or the walking robot follows one of them this often; aps: the heavy tank shoots one rocket out of the air, and not every rocket is caught
export const FLARE = { near: 3.4, all: 5, fool: .7, n: 8, life: 1.7, wait: 1.6 }, APS = { r: 1.35, catch: .6, left: .15 };
const HURT = .52;                                         // one number for how long a fight lasts
const G = 2.6;                                            // gravity for shells and rockets: slow enough to read at this scale

export const TANKS = 6;                                   // tanks a side on a table with enough room; a small table gets fewer
// Two different random armies worth the same number of points; each side always has a laser tank.
export function armies(rand, count = TANKS, drones = 2) {
  const roll = () => {
    const a = count > 3 ? ['segol', 'laser', 'flak'] : ['segol', 'laser']; const cap = { heavy: 2, rocket: 2, flak: 2, laser: 3, segol: 4, centauro: 4 };
    while (a.length < count) { const t = GROUND[rand() * GROUND.length | 0]; if (a.filter(q => q === t).length < cap[t]) a.push(t); }
    for (let i = 0; i < drones; i++) a.push(AIR[rand() * 2 | 0]);
    return a;
  };
  const cost = a => a.reduce((s, t) => s + TYPES[t].cost, 0), key = a => [...a].sort().join();
  const want = Math.round(count * 9.7 + drones * 7); let A, B, k = 0;
  const ok = () => cost(B) === cost(A) && key(A) !== key(B);
  for (let j = 0; j < 60; j++) {                          // some small armies have no different one of the same worth: then both are drawn again
    k = 0; do A = roll(); while (Math.abs(cost(A) - want) > 3 && k++ < 400);
    k = 0; do B = roll(); while (!ok() && k++ < 120); if (ok()) break;
  }
  if (!ok()) B = [...A];
  return [A, B, cost(A), cost(B)];
}

/** three digits after the point are enough for a place on the table; no number: 0 */
export const short = v => Number.isFinite(v) ? Math.round(v * 1000) / 1000 + 0 : 0;
/** the numbers of units in runs: 4 5 6 9 -> [4, 3, 9, 1]; an army stands in one row, so a whole side is a few numbers */
export const together = ids => { const o = []; for (const i of [...ids].sort((a, b) => a - b)) { const n = o.length; if (n && o[n - 2] + o[n - 1] === i) o[n - 1]++; else o.push(i, 1); } return o; };
const apart = L => { const o = []; if (Array.isArray(L)) for (let k = 0; k + 1 < L.length && o.length < 900; k += 2) if (Number.isInteger(L[k]) && Number.isInteger(L[k + 1])) for (let i = 0; i < L[k + 1] && o.length < 900; i++) o.push(L[k] + i); return o; };
const SPOT = 1.25;      // so near a man who lies hidden is found
export class Battle {
  /** human: the side a person leads (0 or 1), 2 both, -1 none; the computer places the strikes of the others */
  constructor(field, { seed = 1, count = TANKS, drones = 2, viewer = null, human = 0, emit = () => { }, strikes = 2, perks = null, army = null, hp = [1, 1] } = {}) {
    this.solidCover = !!field.surface.domain || deskTank.has(field.surface.table);
    this.f = field; this.uid = this.qid = 0; this.rand = rng(seed); this.notify = emit; this.human = human; this.hands = [0, 1].map(t => human === 2 || human === t); this.t = 0; this.over = null;
    this.units = []; this.veh = []; this.men = []; this.shots = []; this.flares = []; this.jets = []; this.beams = []; this.queue = [];
    this.perks = [0, 1].map(t => perks ? { strike: 0, orbital: 0, barrage: 0, shield: 0, ...(Array.isArray(perks) ? perks[t] : perks) } : { strike: strikes }); this.nextPerk = [9 + this.rand() * 8, 9 + this.rand() * 8]; this.danger = []; this.fires = []; this._ft = 0; this.orbits = []; this.shields = [];
    this.crowd = new Float32Array(field.nx * field.nz); this.ways = [this.crowd, this.crowd]; this.paths = [null, null]; this._v = []; this._m = [];
    const [A, B] = army || armies(this.rand, count, drones); this.army = [A, B];
    const spots = field.spawns(field.surface.domain ? Math.max(A.length,B.length,2) : count, viewer);
    const order = t => TYPES[t].carrier ? 4 : TYPES[t].ship ? (TYPES[t].screen ? 0 : 1) : ({ heavy: 1, segol: 0, laser: 1, centauro: 0, flak: 2, rocket: 3, mech: 0, plasma: 1, pickup: 2, biker: 2, mlrs: 4, rail: 3, jammer: 4 }[EQUIPMENT[t]?.base || t] ?? 4);
    [A, B].forEach((arm, team) => {
      const other = spots[1 - team], me = spots[team], c = s => s.reduce((a, q) => [a[0] + q[0] / s.length, a[1] + q[1] / s.length], [0, 0]), [ox, oz] = c(other), [mx, mz] = c(me);
      const a0 = SM.atan2(oz - mz, ox - mx);
      // spots nearest to the enemy go to the strong ones
      const sp = [...me].sort((p, q) => SM.hypot(p[0] - ox, p[1] - oz) - SM.hypot(q[0] - ox, q[1] - oz));
      const gr = arm.filter(t => !TYPES[t].air).sort((p, q) => order(p) - order(q)), ar = arm.filter(t => TYPES[t].air);
      gr.forEach((t, i) => { const s = sp[i % sp.length] || [mx, mz], w = (i / sp.length | 0) * .3, R = this.girth(TYPES[t].wide * TYPES[t].size * .62), q = [s[0] + w, s[1] + w], o = field.berth(...q, R) ? q : field.nearBerth(...q, R, (x, z) => (x - (ox + mx) / 2) * SM.cos(a0) + (z - (oz + mz) / 2) * SM.sin(a0) < -1), far = !o, p = far ? field.nearestOpen(...q, R * .8, 4) || s : o; this.add(t, team, p[0], p[1], a0).pent = far; });      // pent: a narrow table, no open ground for such a wide one on his side: he stays where he is
      // A flat top stays behind its escorts, out of sight of the other side's radars.
      if (field.surface.domain==='sea') for (const u of this.veh) if (u.team===team && u.T.carrier) {
        const b=field.bounds, p=field.nearBerth((mx>ox?1:-1)*(b.maxx-5),u.z,this.girth(u.r));
        if (p && Math.abs(p[0])>Math.abs(u.x)) { u.x=p[0]; u.z=p[1]; }
      }
      const airfield=field.surface.domain==='air';
      const row=airfield ? 6 : Math.max(4,Math.min(8,Math.ceil(ar.length/3)));
      ar.forEach((t,i)=>{
        const r=i/row|0, n=Math.min(row,ar.length-r*row);
        const w=(i%row-(n-1)/2)*(airfield ? 11 : 1.4);
        const l=airfield ? (TYPES[t].awacs ? -16 : 3)-r*5.4-.27*Math.abs(w) : -1-r*1.3;
        const x=mx-w*SM.sin(a0)+l*SM.cos(a0), z=mz+w*SM.cos(a0)+l*SM.sin(a0);
        const b=field.bounds;
        const u=this.add(t,team,airfield?clamp(x,b.minx+1,b.maxx-1):x,airfield?clamp(z,b.minz+1,b.maxz-1):z,a0);
        if (airfield) u.lane=u.z;
      });
    });
    this.units.forEach(u => { u.hp *= hp[u.team]; u.max = u.hp; });
  }

  add(type, team, x, z, a) {
    const T = TYPES[type], r = this.rand;
    const u = { id: ++this.uid, type, T, team, x, z, y: T.air ? T.alt0 : this.f.ground(x, z), a, v: 0, w: 0, tur: 0, gp: 0, hp: T.hp, max: T.hp, r: T.wide * T.size * .62, len: T.walk ? .1 : T.size * .27, rad: T.walk ? .55 : T.size * .5,
      cool: 1 + r() * 2.5, cool2: 6 + r() * 6, think: r() * .5, tgt: null, path: null, pi: 0, goal: null, order: null, hold: 0, stuck: 0, alive: true, air: !!T.air, vx: 0, vz: 0, vy: 0, phase: r() * 6.28, side: r() < .5 ? -1 : 1,
      mg: { a, p: .25, tgt: null, look: r() * .3, cool: .6 + r() * 1.6, side: 1 }, pitch: 0, roll: 0, vp: 0, vr: 0, bob: 0, seen: 0, hurt: 0, kills: 0, xp: 0, rank: 0, pow: 1, ready: false, aps: T.aps || 0, flares: T.flares || 0, racks: T.racks ?? 1e9, flareT: -9 };
    if (T.fighter) { u.cool2 *= .42; u.reserve=1; stock(u); }
    if (T.mast) commission(u);
    if (T.awacs) u.cool=0;
    if (T.torpedo) u.tubeCD=0;
    if (type === 'biker') u.hold = 3 + r() * 10; if (T.jam) this.jamming = true; if (T.man) u.man = true; else if (!u.air) this.level(u, 1); this.units.push(u); (T.man ? this.men : this.veh).push(u); return u;
  }

  alive(team) { return this.units.filter(u => u.alive && u.team === team); }
  counts() { return [0, 1].map(t => { let g = 0, a = 0; for (const u of this.units) if (u.alive && u.team === t) u.air ? a++ : g++; return { ground: g, air: a }; }); }

  updateCover(rows) {
    const f = this.f;
    if (!f.setCover(rows)) return false;
    for (const u of this.units) {
      if (!u.alive || u.air) continue;
      u.goal = u.path = null; u.think = u.busy = u.pi = 0;
      if (u.man) {
        u.own = u.slot = u.hide = null;
        u.q.path = []; u.q.think = u.q.late = u.q.until = 0; u.q.st = 'wait';
      }
      // If a physical object was lowered onto a unit, move to its nearest
      // free edge. Other pieces keep their positions and their last orders.
      const p = f.idx(u.x,u.z);
      if (p < 0 || f.h[p] <= f.baseHeight[p]) continue;
      const r = u.man ? .16 : this.girth(u.r);
      const spot = f.nearestOpen(u.x,u.z,r) || f.nearBerth(u.x,u.z,r);
      if (spot) {
        [u.x,u.z] = spot; u.y = u.man ? f.foot(...spot) : f.ground(...spot);
        u.v = u.vx = u.vz = 0;
      }
    }
    this.emit('cover', { rows });
    return true;
  }

  // ---- orders from the player ----
  /** adv: on the way everybody stops and fights whoever comes into sight, then goes on */
  orderMove(ids, x, z, adv = false) {
    const L = this.units.filter(u => u.alive && ids.includes(u.id)); const n = L.length; if (!n) return false;
    const cx = L.reduce((s, u) => s + u.x, 0) / n, cz = L.reduce((s, u) => s + u.z, 0) / n, a = SM.atan2(z - cz, x - cx), cols = Math.ceil(Math.sqrt(n * 1.6));
    L.sort((p, q) => (SM.cos(a) * (q.x - p.x) + SM.sin(a) * (q.z - p.z)));
    L.forEach((u, i) => {
      const row = i / cols | 0, inRow = Math.min(cols, n - row * cols), s = (i % cols - (inRow - 1) / 2) * 1.15, d = -row * 1.35;
      const gx = x + SM.cos(a) * d - SM.sin(a) * s, gz = z + SM.sin(a) * d + SM.cos(a) * s;
      const dest = u.air ? null : this.f.nearestOpen(gx, gz, this.girth(u.r), 2);
      u.autonomous=false;u.sector=null;u.order = { kind: 'move', x: dest?.[0] ?? gx, z: dest?.[1] ?? gz, t: this.t }; if (adv) u.order.adv = 1; u.goal = null; u.path = null; u.think = i * .03; u.hold = 0;
    });
    return true;
  }
  orderAttack(ids, target) { for (const u of this.units) if (u.alive && ids.includes(u.id) && this.able(u, target)) { u.autonomous=false;u.sector=null;u.order = { kind: 'attack', target, t: this.t }; u.tgt = this.canHit(u, target) ? target : null; u.path = u.goal = null; u.think = 0; u.hold = 0; u.busy = 0; } }
  /** stay here and fire at whatever comes into reach, until told something else. Fighters patrol over the place, other aircraft only break off */
  /** back to their own judgement */
  orderFree(ids) { let n = 0; for (const u of this.units) if (u.alive && ids.includes(u.id)) { n++; u.autonomous=true;u.order = null; u.path = u.goal = null; u.hold = u.think = 0; } return n > 0; }
  orderHold(ids) { let n = 0; for (const u of this.units) if (u.alive && ids.includes(u.id)) { n++; u.autonomous=false;u.sector=null;u.order = u.T.radar ? { kind: 'hold', x: u.x, z: u.z, t: this.t } : u.air ? null : { kind: 'hold', t: this.t }; if (u.T.awacs) { u.station = { x: u.x, z: u.z }; u.orbit = 0; } u.path = u.goal = null; u.hold = this.t + 5; u.busy = 0; u.think = 0; } return n > 0; }
  /** can this unit do the enemy any harm: with its gun, or with the machine gun on the roof */
  able(u, e) { return this.canHit(u, e) && !(u.T.ram && e.air) || (!u.air || !!u.T.copter) && !u.T.noAA && !u.T.ram && (e.air || !!e.T.soft); }
  /** whom the player told it to attack, and nobody else until he is gone. A squad is one enemy: when its man falls, the nearest of the others */
  marked(u) {
    const o = u.order; if (o?.kind !== 'attack') return null; if (o.target.alive) return o.target; let b = null, bd = 1e9; for (const e of o.target.q?.crew || []) if (e.alive) { const d = SM.hypot(e.x - u.x, e.z - u.z); if (d < bd) { bd = d; b = e; } }
    if (b) o.target = b; else u.order = null; return b;
  }

  /** what a player tells his side, in the form in which it also goes from phone to phone: ['m', x, z, ids] go there; ['g', x, z, ids] advance there and fight on the way; ['h', ids] hold the place; ['f', ids] as you see fit; ['a', target, ids] attack it; ['p', kind, x, z, dx, dz] a strike.
      It may come from anybody: only known kinds, places on the table and his own units count */
  command(team,c) {
    if (!Array.isArray(c)) return false; const b = this.f.bounds, X = v => clamp(short(v), b.minx - 2, b.maxx + 2), Z = v => clamp(short(v), b.minz - 2, b.maxz + 2), own = L => { const S = new Set(apart(L)); return this.units.filter(u => u.alive && u.team === team && S.has(u.id)).map(u => u.id); };
    if (c[0] === 'tactic') return tactic(this,team,c[1],c[2],c[3]);
    if(c[0]==='route')return drawRoute(this,own(c[3]),c[1],c[2]);
    if(c[0]==='retreat')return retreat(this,own(c[1]));
    if (c[0] === 'cover') return team === 0 && this.updateCover(c[1]);
    if (c[0] === 'm' || c[0] === 'g') return this.orderMove(own(c[3]), X(c[1]), Z(c[2]), c[0] === 'g'); if (c[0] === 'h') return this.orderHold(own(c[1])); if (c[0] === 'f') return this.orderFree(own(c[1])); if (c[0] === 'p') return PERKS.includes(c[1]) && this.perk(team, c[1], X(c[2]), Z(c[3]), c[4] == null ? 1 : short(c[4]), c[5] == null ? 0 : short(c[5]));
    if (c[0] === 'a') { const e = this.units.find(e => e.alive && !e.screened && e.team !== team && e.id === c[1]); const ids=own(c[2]); if (!e || !ids.length)return false; this.orderAttack(ids,e); return true; } return false;
  }

  // ---- perks: a point (or a line) on the table ----
  /** kind: strike, orbital, barrage, shield; dx, dz: the line of the air strike */
  perk(team, kind, x, z, dx = 1, dz = 0) { const P = this.perks[team]; if (this.over || !PERKS.includes(kind) || !(P[kind] > 0)) return false;
    this[kind](team,x,z,dx,dz);
    P[kind]--; return true; }
  strike(team, x, z, dx, dz) {
    const l = SM.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const lead = 20; this.jets.push({ id: ++this.uid, team, x: x - dx * lead, z: z - dz * lead, y: JET.alt + 2.2, dx, dz, tx: x, tz: z, s: -lead, hp: JET.hp, fired: 0, bombs: 0, bank: 0, alive: true, size: JET.size });
    this.emit('jet', { team, jet: this.jets.at(-1), x, z });
  }
  /** a beacon that everybody near it sees; three seconds later the beam comes down on it */
  orbital(team, x, z) {
    const y = this.f.ground(x, z); this.danger.push({ x, z, r: ORBIT.r + .55, t: ORBIT.wait + .2 }); for (const u of this.units) if (SM.hypot(u.x - x, u.z - z) < ORBIT.r + 1.2) u.think = Math.min(u.think, .15 + this.rand() * .35); this.emit('beacon', { x, y, z, r: ORBIT.r, wait: ORBIT.wait, team });
    this.queue.push({ t: ORBIT.wait, f: () => { this.orbits.push({ x, y, z, t: ORBIT.time, team }); this.emit('orbital', { x, y, z, r: ORBIT.r, time: ORBIT.time, team }); } });
  }
  /** ten shells, one after another, anywhere in the circle */
  barrage(team, x, z) {
    this.emit('barrage', { x, y: this.f.ground(x, z), z, r: BARRAGE.r, team }); const by = { team, arty: 1 }, r = this.rand;
    for (let i = 0; i < BARRAGE.n; i++) this.queue.push({ t: 1 + i * .34 + r() * .22, f: () => { const a = r() * 6.283, q = Math.sqrt(r()) * BARRAGE.r, X = x + SM.cos(a) * q, Z = z + SM.sin(a) * q, H = 11, v = 15, lx = team ? .22 : -.22; this.shots.push({ id: ++this.uid, kind: 'arty', x: X - lx * H, y: H, z: Z - .12 * H, vx: lx * v, vy: -v, vz: .12 * v, g: 0, dmg: BARRAGE.dmg, splash: BARRAGE.splash, team, by, life: 3 }); } });
  }
  /** a bent wall of light in front of the point, facing the enemy: own fire goes out through it, theirs stops at it */
  shield(team, x, z) {
    let ex = 0, ez = 0, w = 0; for (const e of this.units) if (e.alive && e.team !== team && !e.air) { const d = SM.hypot(e.x - x, e.z - z), k = (e.man ? .2 : 1) / (1 + d * d * .05); ex += e.x * k; ez += e.z * k; w += k; } const a = w ? SM.atan2(ez / w - z, ex / w - x) : 0;
    const s = { id: ++this.uid, team, x, y: this.f.ground(x, z), z, a, cx: x - SM.cos(a) * (SHIELD.r - .55), cz: z - SM.sin(a) * (SHIELD.r - .55), t: 0, hp: SHIELD.hp, k: 1, alive: true }; this.shields.push(s); for (const u of this.units) if (u.alive && u.team === team && SM.hypot(u.x - x, u.z - z) < 5) u.think = Math.min(u.think, this.rand() * .4);
    // the enemy sees it at once: old ways may lead through it, old targets may be behind it
    this.fillCrowd(); for (const u of this.veh) if (u.alive && u.team !== team && !u.air) { u.think = Math.min(u.think, .15 + this.rand() * .5); u.busy = u.los = 0; if (!u.order) u.path = null; else if (u.goal && u.path) u.path = null, u.goal = null; } this.warned?.(team); this.emit('shield', { s });
  }
  /** an enemy wall of light in the way of a shot: nobody fires at it, he takes another target or goes round it */
  shut(team, x, y, z, e) { return this.shields.length > 0 && this.wall(team, x, y, z, e.x, this.mid(e), e.z) !== null; }
  /** the same between two places on the ground, for men */
  cut(team, ax, az, bx, bz) { return this.shields.length > 0 && this.wall(team, ax, this.f.ground(ax, az) + .25, az, bx, this.f.ground(bx, bz) + .2, bz) !== null; }
  /** from where the vehicle stands, or from another place; rockets are tested along their arc */
  warded(u, e, x = u.x, z = u.z) {
    if (!this.shields.length || u.air) return false; const g = x === u.x && z === u.z ? u.y : this.f.ground(x, z), y = g + this.eye(u) - u.y; if (u.T.rod) return !this.lobbed(u, e, x, z); if (u.T.gun.kind !== 'rocket') return this.shut(u.team, x, y, z, e);
    const dx = e.x - x, dz = e.z - z, T = this.arc(x, y, z, e.x, e.z, .75 + SM.hypot(dx, dz) * .1), vy = (this.rocketHeight(e.x,e.z) - y) / T + 2.6 * T; let X = x, Y = y, Z = z; for (let i = 1; i < 11; i++) { const t = i / 10 * T, a = x + dx * i / 10, b = y + vy * t - 2.6 * t * t, c = z + dz * i / 10; if (this.wall(u.team, X, Y, Z, a, b, c)) return true; X = a; Y = b; Z = c; } return false;
  }
  /** vehicles do not drive through it from the front: they are pushed along it */
  halt(u, x, z) {
    for (const s of this.shields) { if (s.team === u.team) continue; const c = u.T.walk ? .4 : u.T.size * .36, d = SM.hypot(u.x - s.cx, u.z - s.cz), D = SM.hypot(x - s.cx, z - s.cz); if (d < SHIELD.r || D > SHIELD.r + c || D >= d || Math.abs(wrap(SM.atan2(z - s.cz, x - s.cx) - s.a)) > SHIELD.half + .04) continue; const k = d / D; x = s.cx + (x - s.cx) * k; z = s.cz + (z - s.cz) * k; u.v *= .97; } return [x, z];
  }
  // where a line first runs into an enemy wall of light, 0..1, or null
  wall(team, x, y, z, X, Y, Z) {
    let best = null; for (const s of this.shields) {
      if (s.team === team) continue; const dx = X - x, dz = Z - z, fx = x - s.cx, fz = z - s.cz, A = dx * dx + dz * dz, B = fx * dx + fz * dz, C = fx * fx + fz * fz - SHIELD.r * SHIELD.r; if (C <= 0 || B >= 0 || A < 1e-9) continue; const D = B * B - A * C; if (D < 0) continue; const t = (-B - Math.sqrt(D)) / A; if (t < 0 || t > 1 || best && t > best.t) continue;
      const hy = y + (Y - y) * t; if (hy > s.y + SHIELD.high || Math.abs(wrap(SM.atan2(fz + dz * t, fx + dx * t) - s.a)) > SHIELD.half) continue; best = { t, s, x: x + dx * t, y: hy, z: z + dz * t };
    } return best;
  }
  /** men do not walk through the enemy's wall of light either (or they would throw their grenades from behind it): they run along it to its nearer end */
  bar(u, dt, run) {
    for (const s of this.shields) { if (s.team === u.team) continue; const x = u.x - s.cx, z = u.z - s.cz, d = SM.hypot(x, z); if (d < SHIELD.r) continue; const X = x + u.vx * dt, Z = z + u.vz * dt; if (SM.hypot(X, Z) > SHIELD.r + .07) continue; const q = wrap(SM.atan2(Z, X) - s.a); if (Math.abs(q) > SHIELD.half + .03) continue;
      const nx = x / d, nz = z / d, v = SM.hypot(u.vx, u.vz), vn = u.vx * nx + u.vz * nz; if (vn >= 0) continue; const vt = u.vz * nx - u.vx * nz, w = run ? (Math.abs(vt) > .2 ? Math.sign(vt) : Math.sign(q) || 1) * Math.max(Math.abs(vt), v * .8) : vt; u.vx = -nz * w; u.vz = nx * w; }
  }
  weaken(s, dmg, x, y, z, soft, kind) { s.hp -= dmg; this.emit('ward', { s, x, y, z, soft, dmg, kind }); }
  /** own wall near enough to go behind it: a free place there */
  shelter(u) {
    for (const s of this.shields) { if (s.team !== u.team || s.t > SHIELD.time * .7 || SM.hypot(u.x - s.x, u.z - s.z) > 4.6) continue; if (this.behind(u.x, u.z, s)) return { s, at: null };
      for (let k = 0; k < 14; k++) { const a = s.a + (this.rand() - .5) * 1.7, r = SHIELD.r * (.12 + .6 * this.rand()), x = s.cx + SM.cos(a) * r, z = s.cz + SM.sin(a) * r; if (!this.f.open(x, z, u.r) || this.veh.some(q => q !== u && q.alive && !q.air && SM.hypot((q.goal ? q.goal[0] : q.x) - x, (q.goal ? q.goal[1] : q.z) - z) < .95)) continue; return { s, at: [x, z] }; } } return null;
  }
  behind(x, z, s) { const dx = x - s.cx, dz = z - s.cz, d = SM.hypot(dx, dz); return d < SHIELD.r - .15 && (d < .7 || Math.abs(wrap(SM.atan2(dz, dx) - s.a)) < SHIELD.half * 1.05); }
  /** too near to a beacon: the way out */
  away(u) { for (const d of this.danger) { const dx = u.x - d.x, dz = u.z - d.z, l = SM.hypot(dx, dz); if (l < d.r + u.r) return [d, l < .05 ? [SM.cos(u.id), SM.sin(u.id)] : [dx / l, dz / l], l]; } return null; }
  /** a patch of ground burns; zone: the whole burning place of one salvo, everybody runs out of it */
  ignite(x, z, by, team, zone, life = FIRE.life) {
    const y = this.f.solid(x, z); if (y < -1e3) return; const L = this.fires; life *= .85 + this.rand() * .3; if (zone) { zone.r = Math.max(zone.r, SM.hypot(x - zone.x, z - zone.z) + FIRE.r); zone.t = Math.max(zone.t, life); if (!this.danger.includes(zone)) this.danger.push(zone); }
    for (const f of L) if (SM.hypot(f.x - x, f.z - z) < FIRE.r * .55) { f.t = Math.max(f.t, life); return; } if (L.length >= FIRE.most) L.shift().t = 0; const f = { id: ++this.uid, x, y: Math.max(0, y), z, t: life, T: life, by, team }; L.push(f); this.emit('ignite', { f });
  }
  burning(dt) {
    const L = this.fires; for (let i = L.length - 1; i >= 0; i--) if ((L[i].t -= dt) <= 0) L.splice(i, 1); if ((this._ft -= dt) > 0) return; this._ft += FIRE.tick;
    for (const e of this.units) { if (!e.alive || e.air) continue; const R = FIRE.r + (e.man ? .03 : e.T.size * .22); for (const f of L) { const dx = e.x - f.x, dz = e.z - f.z; if (dx * dx + dz * dz > R * R || Math.abs(e.y - f.y) > .5) continue; this.damage(e, FIRE.dps * FIRE.tick * Math.min(1, f.t), f.by, dx || .1, dz, 'fire'); break; } }
  }
  fields(dt) {
    if (this.fires.length) this.burning(dt);
    for (let i = this.danger.length - 1; i >= 0; i--) if ((this.danger[i].t -= dt) <= 0) this.danger.splice(i, 1);
    for (let i = this.orbits.length - 1; i >= 0; i--) { const o = this.orbits[i]; for (const e of this.units) { if (!e.alive) continue; const dx = e.x - o.x, dz = e.z - o.z, d = Math.max(0, SM.hypot(dx, dz) - (e.man || e.air ? .05 : e.T.size * .3)); if (d < ORBIT.r) this.damage(e, ORBIT.dmg / ORBIT.time * dt * (1 - .5 * d / ORBIT.r), null, dx || .1, dz, 'orbital'); } if ((o.t -= dt) <= 0) this.orbits.splice(i, 1); }
    for (let i = this.shields.length - 1; i >= 0; i--) { const s = this.shields[i]; s.t += dt; s.hp = Math.min(s.hp, SHIELD.hp * (1 - SM.pow(s.t / SHIELD.time, 1.7))); s.k = Math.max(0, s.hp / SHIELD.hp); if (s.hp <= 0) { s.alive = false; this.shields.splice(i, 1); this.emit('shieldoff', { s, broken: s.t < SHIELD.time * .97 }); } }
  }

  canHit(u, e) { const k = u.T.gun.kind; if (u.T.fighter) return !!e.air; if (k === 'none') return false; if (e.air) return (k === 'round' || k === 'beam' || k === 'missile') && !(e.T.soft && k !== 'round'); return true; }
  eye(u) { if (u.man) return u.y + u.high * .9; return u.y + (u.air ? 0 : u.T.ship ? .18 : u.T.walk ? u.T.high * .8 : .36 * u.T.size); }
  mid(u) { if (u.T?.ship) return u.y+(u.T.carrier ? .12 : .09); if (u.man) return u.y + u.high * (u.dug ? .86 : .55); return u.y + (u.air ? 0 : u.T.walk ? u.T.high * .55 : u.T.ram ? .17 : .2 * u.T.size); }
  sees(u, e) { return !this.veiled(u, e) && this.f.see(u.x, this.eye(u), u.z, e.x, this.mid(e) + .08, e.z); }
  // ---- what the land gives (custom terrain) ----
  /** undergrowth: who stands in it and has not fired just now is only made out from close by */
  veiled(u, e) { return obscured(this,u,e) || !!e.screened || !!this.f.terrain && !e.air && activeTactic(this,u.team)!=='scan' && this.t >= (e.loud || 0) && this.f.kind(e.x, e.z) === 2 && SM.hypot(e.x - u.x, e.z - u.z) > (u.air ? VEIL * 1.6 : VEIL); }
  /** 0 to 1: how far one stands above the other. A gun on a hill reaches farther and hits harder */
  crest(u, e) { return !this.f.terrain || u.air || e.air ? 0 : clamp((u.y - e.y - .3) / 1.3, 0, 1); }
  /** a long road over a large board takes its time; whoever advances and stops to fight does not lose it */
  late(u, most) {
    if (this.f.surface.domain) return this.t - u.order.t > this.f.nx * this.f.cell * 2.2;
    const o = u.order; o.far ??= SM.hypot(o.x - u.x, o.z - u.z);
    return this.t - o.t > Math.max(most, 2 * o.far / (u.T.speed || 1));
  }

  // ---- main step ----
  emit(event,data){
    recordFire(this,event,data?.u);
    this.notify(event,data);
  }
  step(dt) {
    this.t += dt; const { units } = this;
    if (this.driver) {
      if (!this.driver.alive || this.over) release(this);
      else controlStep(this,this.driver,dt,FLARE.wait);
    }
    for (let k = this.queue.length - 1; k >= 0; k--) { const q = this.queue[k]; if ((q.t -= dt) <= 0) { this.queue.splice(k, 1); q.f(); } }
    if (!this.over) {
      if (this.f.surface.domain==='air') sweep(this);
      else if (this.f.surface.domain==='sea') { seaSweep(this); defend(this,dt); }
      if ((this._cr = (this._cr || 0) - dt) <= 0) { this._cr = .5; this.fillCrowd(); }
      advance(this,dt); this.commander(); this.combs(dt);
    }
    maneuverStep(this,dt);
    this.fields(dt); if (this.jamming) this.jams(); this.soldiers?.(dt);
    for (const u of this.veh) if (u.alive) { if (!this.over && !u.hand && (u.think -= dt) <= 0) { u.think = (.35 + this.rand() * .25) * (this.wit(u.team) ? 1 : 2.4); this.brain(u); } u.air ? this.fly(u, dt) : this.drive(u, dt); }
    this.collide(dt);
    for (const u of this.veh) if (u.alive) { if (!u.air) this.level(u, 0, dt); if (u.T.ram || u.T.jam) continue;
      this.gunner(u, dt); if ((!u.air || u.T.copter) && !u.T.noAA) this.roofGun(u, dt); }
    if (this.flares.length) this.fall(dt); this.fly_shots(dt); this.fly_jets(dt);
    if (!this.over) {
      const g = [0, 1].map(t => units.some(u => u.alive && u.team === t && !u.T.awacs && !(u.T.jam && this.t > 3)));      // jammers alone hold nothing
      const winner=this.ops ? resolveOperation(this,g) : g[0]&&g[1] ? undefined : g[0]?0:g[1]?1:-1;
      if(winner!==undefined){this.over={winner,t:this.t};this.emit('over',this.over);}
    }
  }

  fillCrowd() {
    const { f, crowd } = this; crowd.fill(0);
    for (const u of this.veh) if (u.alive && !u.air && Math.abs(u.v) < .2) {
      const c = 3, i0 = Math.floor((u.x - f.x0) / f.cell), j0 = Math.floor((u.z - f.z0) / f.cell);
      for (let j = -c; j <= c; j++) for (let i = -c; i <= c; i++) { const a = i0 + i, b = j0 + j; if (a >= 0 && b >= 0 && a < f.nx && b < f.nz) crowd[b * f.nx + a] += 3.5; }
    }
    for (const w of this.fires) { const c = 2, i0 = Math.floor((w.x - f.x0) / f.cell), j0 = Math.floor((w.z - f.z0) / f.cell); for (let j = -c; j <= c; j++) for (let i = -c; i <= c; i++) { const a = i0 + i, b = j0 + j; if (a >= 0 && b >= 0 && a < f.nx && b < f.nz) crowd[b * f.nx + a] += 5; } }
    // the ground along the enemy's walls of light is as good as closed: ways lead round their ends. One map for vehicles, one for men
    for (let team = 0; team < 2; team++) {
      const L = this.shields.filter(s => s.team !== team); if (!L.length) { this.ways[team] = crowd; this.paths[team] = null; continue; }
      const V = this._v[team] ||= new Float32Array(crowd.length), M = this._m[team] ||= new Float32Array(crowd.length); V.set(crowd); M.fill(0); this.ways[team] = V; this.paths[team] = M;
      for (const s of L) { const R = SHIELD.r + .8, i0 = Math.max(0, Math.floor((s.cx - R - f.x0) / f.cell)), i1 = Math.min(f.nx - 1, Math.ceil((s.cx + R - f.x0) / f.cell)), j0 = Math.max(0, Math.floor((s.cz - R - f.z0) / f.cell)), j1 = Math.min(f.nz - 1, Math.ceil((s.cz + R - f.z0) / f.cell));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const p = j * f.nx + i, x = f.cx(p) - s.cx, z = f.cz(p) - s.cz, d = SM.hypot(x, z) - SHIELD.r, a = Math.abs(wrap(SM.atan2(z, x) - s.a)); if (d > -.2 && d < .55 && a < SHIELD.half + .2) V[p] += 400; if (Math.abs(d) < .17 && a < SHIELD.half + .05) M[p] += 400; } }
    }
  }

  /** how clever a side's computer is: 0 slow and careless, 1 as the player's own troops are, 2 a good commander. The only thing the difficulty changes */
  wit(team) { return this.ops?.wit[team] ?? 1; }

  // each side's commander: looks for the best use of the perks that are left
  commander() {
    for (let team = 0; team < 2; team++) {
      const P = this.perks[team]; if (this.hands[team] || this.t < this.nextPerk[team]) continue; this.nextPerk[team] = this.t + 1; if (!PERKS.some(k => P[k] > 0)) { this.nextPerk[team] = 1e9; continue; }
      const E = this.units.filter(u => u.alive && u.team !== team && !u.air && !u.T.ram && !u.hid), O = this.units.filter(u => u.alive && u.team === team && !u.air), w = u => (u.man ? .22 : u.T.cost / 10) * (this.shields.some(s => s.team === u.team && this.behind(u.x, u.z, s)) ? 1.5 : 1); if (!E.length) continue; const wait = this.t > 40 ? .75 : 1; let best = null;
      const near = (L, x, z, R) => { let s = 0; for (const q of L) if (SM.hypot(q.x - x, q.z - z) < R) s += w(q); return s; }, put = (kind, s, x, z, dx, dz) => { if (P[kind] > 0 && s > wait && (!best || s > best.s)) best = { kind, s, x, z, dx, dz }; };
      for (let n = 0; n < 9; n++) {
        const e = E[this.rand() * E.length | 0], x = e.x + (this.rand() - .5) * .8, z = e.z + (this.rand() - .5) * .8; put('barrage', near(E, x, z, BARRAGE.r * .85) / 1.7 - near(O, x, z, BARRAGE.r + .5) * 1.5, x, z); if (!e.man && Math.abs(e.v) < .3) put('orbital', e.T.cost / 11 - near(O, e.x, e.z, 1.6), e.x, e.z);
        if (P.strike > 0) { const a = this.rand() * 6.283, dx = SM.cos(a), dz = SM.sin(a); let s = 0; for (const q of this.units) { if (!q.alive || q.air || q.hid && q.team !== team) continue; const al = (q.x - e.x) * dx + (q.z - e.z) * dz, ac = Math.abs(-(q.x - e.x) * dz + (q.z - e.z) * dx); if (ac < .9 && Math.abs(al) < 3) s += w(q) * (q.team !== team ? 1 : -1.6); } put('strike', s / 2.2, e.x, e.z, dx, dz); }
      }
      if (P.shield > 0) { const H = O.filter(u => u.hurt > this.t - 2.5 || u.man && u.flinch > 0); for (let n = 0; n < 4 && H.length; n++) { const h = H[this.rand() * H.length | 0]; put('shield', near(O, h.x, h.z, 2) / 1.9 + H.length * .05, h.x, h.z); } }
      if (best) { this.perk(team, best.kind, best.x, best.z, best.dx, best.dz); this.nextPerk[team] = this.t + (9 + this.rand() * 9) * (this.wit(team) ? 1 : 2); }
    }
  }

  // ---- the jammer ----
  /** what flies into the circle of an enemy jammer: the small drone falls, the large one sees nothing any more, a homing missile loses its target (the short rocket of the soldiers is not steered) */
  jams() {
    for (const u of this.veh) {
      if (!u.T.jam || !u.alive || this.over) continue; const R = u.T.jam * (u.pulseUntil > this.t ? 1.45 : 1);
      for (const e of this.veh) if (e.alive && e.air && !e.T.plane && !e.T.crew && e.team !== u.team && SM.hypot(e.x - u.x, e.z - u.z) < R) { if (e.T.ram) { if (e.lost) continue; e.lost = u; this.emit('jammed', { u, e }); } else { if (!((e.blind || 0) > this.t)) this.emit('jammed', { u, e }); e.blind = this.t + JAM.hold; e.by = u; } }
      for (const s of this.shots) if (s.kind === 'missile' && s.team !== u.team && !s.met2 && !(s.low && !s.air) && SM.hypot(s.x - u.x, s.z - u.z) < R) { s.met2 = 1; if (this.rand() > JAM.miss) continue; const a = this.rand() * 6.283, r = 1.4 + this.rand() * 1.3, p = s.tgt; s.fooled = 0; s.tx = (p?.alive ? p.x : s.tx) + SM.cos(a) * r; s.tz = (p?.alive ? p.z : s.tz) + SM.sin(a) * r; s.ty = p?.air ? p.y + this.rand() * 2 : 0; s.tgt = { alive: false, air: p?.air }; this.emit('jammed', { u, s }); }
    }
  }
  /** it goes where most of its own are, a little behind them, out of sight, and away from the next jammer */
  escort(u, E) {
    if (u.order?.kind === 'hold') { u.path = null; return; }
    if (u.order?.kind === 'move') { if (!u.path && !u.goal) this.go(u, u.order.x, u.order.z); if (SM.hypot(u.order.x - u.x, u.order.z - u.z) < .7 || !u.path && u.goal || this.late(u, 25)) { u.hold = this.t + 9; u.order = null; u.path = null; u.goal = null; } return; }
    if (u.path && this.t < (u.busy || 0) || this.t < u.hold) return; const w = q => q.man ? .2 : q.T.jam ? 0 : q.T.cost / 10; let x = 0, z = 0, W = 0, ex = 0, ez = 0; for (const q of this.units) if (q.alive && q.team === u.team && !q.air && !q.T.ram && q !== u) { const k = w(q); x += q.x * k; z += q.z * k; W += k; } for (const e of E) { ex += e.x / E.length; ez += e.z / E.length; }
    const f = this.f, foe = E.filter(e => !e.air).sort((a, b) => SM.hypot(a.x - u.x, a.z - u.z) - SM.hypot(b.x - u.x, b.z - u.z)).slice(0, 6); if (W) { x /= W; z /= W; } else { x = u.x; z = u.z; } const l = SM.hypot(x - ex, z - ez) || 1, k = W ? 1.1 : 3; x += (x - ex) / l * k; z += (z - ez) / l * k;
    const seen = (X, Z) => { let n = 0; const y = f.ground(X, Z) + .3; for (const e of foe) if (SM.hypot(e.x - X, e.z - Z) < 11 && f.see(e.x, this.eye(e), e.z, X, y, Z)) n++; return n; }, others = this.veh.filter(q => q !== u && q.alive && q.T.jam && q.team === u.team); if (SM.hypot(x - u.x, z - u.z) < 1.5 && !seen(u.x, u.z) && !others.some(q => SM.hypot(q.x - u.x, q.z - u.z) < 2.5)) { u.path = null; return; }
    let best = null, bs = -1e9; for (let i = 0; i < 24; i++) { const a = this.rand() * 6.283, r = Math.sqrt(this.rand()) * 3, X = x + SM.cos(a) * r, Z = z + SM.sin(a) * r; if (!f.open(X, Z, .45)) continue; let s = -r * .8 - SM.hypot(X - u.x, Z - u.z) * .3 - seen(X, Z) * 1.7 + (f.coverDist[f.idx(X, Z)] < 1.5 ? 1 : 0); for (const q of others) { const g = q.goal || [q.x, q.z]; s -= Math.max(0, 4 - SM.hypot(g[0] - X, g[1] - Z)) * 1.5; } for (const q of this.veh) if (q !== u && q.alive && !q.air) { const d = SM.hypot((q.goal ? q.goal[0] : q.x) - X, (q.goal ? q.goal[1] : q.z) - Z); if (d < 1.4) s -= (1.4 - d) * 4; if (d < 3.4 && q.T.boom?.big && q.team === u.team) s -= (3.4 - d) * 3; } for (const d of this.danger) if (SM.hypot(X - d.x, Z - d.z) < d.r + .6) s -= 20; if (s > bs) { bs = s; best = [X, Z]; } }
    if (best && SM.hypot(best[0] - u.x, best[1] - u.z) > .8) this.go(u, best[0], best[1]); u.busy = this.t + 3;
  }

  // ---- the railgun ----
  /** who else stands on the line of a shot from u to a place, up to the end of its reach: [the worth of the enemies, is one of its own there] */
  inLine(u, x, z) {
    const dx = x - u.x, dz = z - u.z, l = SM.hypot(dx, dz) || 1, R = u.T.range[1] * 1.1; let s = 0, own = false; for (const e of this.units) { if (!e.alive || e === u || e.air) continue; const ox = e.x - u.x, oz = e.z - u.z, al = (ox * dx + oz * dz) / l, ac = Math.abs(ox * dz - oz * dx) / l; if (al < .3 || al > R || ac > (e.man ? .1 : e.T.size * .3)) continue; if (e.team !== u.team) s += e.man ? .3 : e.T.cost / 10; else if (!e.man && al < l + 1) own = true; } return [s, own];
  }
  charging(u, dt) {
    const c = u.charge, t = c.tgt; if ((c.t -= dt) > 0) return; const [, own] = this.inLine(u, u.x + SM.cos(u.a + u.tur), u.z + SM.sin(u.a + u.tur)); if (own && c.t > -1.2) return;      // one of its own has driven into the line: it waits a moment
    u.charge = null; const g = u.T.gun, a = u.a + u.tur, [x, y, z] = this.muzzle(u), d0 = t.alive ? SM.hypot(t.x - x, t.z - z) : 9, p = clamp(t.alive ? SM.atan2(this.mid(t) - y, d0) : u.gp, -.35, .5), dx = SM.cos(a) * SM.cos(p), dy = SM.sin(p), dz = SM.sin(a) * SM.cos(p); let end = u.T.range[1] * 1.5, n = null, ward = null;
    const h = this.f.hit(x, y, z, x + dx * end, y + dy * end, z + dz * end); if (h) { end *= h.t; n = h; } if (this.shields.length) { const w = this.wall(u.team, x, y, z, x + dx * end, y + dy * end, z + dz * end); if (w) { end *= w.t; n = null; ward = w.s; } }
    const L = []; for (const e of this.units) if (e.alive && e !== u && (e.team !== u.team || !e.man && !e.air)) { const k = this.ray(e, x, y, z, dx, dy, dz, end, e.man ? .05 : .03); if (k != null) L.push([k, e]); } L.sort((a, b) => a[0] - b[0] || a[1].id - b[1].id);
    this.emit('rail', { u, x, y, z, ex: x + dx * end, ey: y + dy * end, ez: z + dz * end, dx, dy, dz, n, ward, L: L.map(([k, e]) => ({ e, x: x + dx * k, y: y + dy * k, z: z + dz * k })) }); let q = 1; for (const [, e] of L) { this.damage(e, e.man ? 99 : g.dmg * q * (e.team === u.team ? .25 : 1), u, dx, dz, 'rail'); q *= e.man ? .97 : g.through; } if (ward) this.weaken(ward, g.dmg * 1.3 * q, x + dx * end, y + dy * end, z + dz * end, 0, 'rail');
    const kick = 3.4 / Math.sqrt(u.T.mass); u.vp += kick * SM.cos(u.tur); u.vr += kick * .6 * SM.sin(u.tur); u.vx -= SM.cos(a) * .5; u.vz -= SM.sin(a) * .5; u.recoil = 1;
  }

  // ---- tactics of one vehicle ----
  /** who lies hidden is seen only from this near; the longer a side has had to look for him, the better it looks */
  keen(team) { return SPOT + (this.combing?.[team] ? .55 : 0) + Math.max(0, (this.combT?.[team] || 0) - 25) * .1; }
  /** nobody of the enemy in sight, yet somebody is still there: the side looks for him all over the table. What it has walked past is written down */
  combs(dt) {
    if ((this.combL = (this.combL || 0) - dt) > 0) return; this.combL = .4; this.combT ||= [0, 0]; this.combing ||= [false, false];
    if (this.f.surface.domain && this.men) {
      // Remember only the place a sniper was last visible. Never read his
      // current position to steer a search while he is concealed.
      for (const u of this.men) if (u.alive && u.snipe && !u.hid) {
        u.lastSeen = {x:u.x, z:u.z, t:this.t};
      }
    }
    for (let t = 0; t < 2; t++) { let any = false, vis = false; for (const e of this.units) if (e.alive && e.team !== t) { any = true; if (!e.hid) { vis = true; break; } } if (!(this.combing[t] = any && !vis)) continue; this.combT[t] += .4; const S = this.map_(t), R0 = this.keen(t); for (const u of this.units) if (u.alive && u.team === t) { const R = R0 * (u.T.plane ? 1.7 : 1); for (let k = 0; k < S.A.length; k++) if (SM.hypot(S.x(k) - u.x, S.z(k) - u.z) < R) S.A[k] = this.t; } }
  }
  map_(team) { this.looked ||= [null, null]; if (this.looked[team]) return this.looked[team]; const b = this.f.bounds, K = 1.1, nx = Math.max(1, Math.floor((b.maxx - b.minx) / K)), nz = Math.max(1, Math.floor((b.maxz - b.minz) / K)), sx = (b.maxx - b.minx) / nx, sz = (b.maxz - b.minz) / nz; return this.looked[team] = { A: new Float32Array(nx * nz).fill(-60), C: new Float32Array(nx * nz).fill(-60), x: k => b.minx + (k % nx + .5) * sx, z: k => b.minz + ((k / nx | 0) + .5) * sz }; }
  /** the next place to look: long not seen, not far, and nobody else is on his way there */
  unseen(team, x, z, r) {
    const S = this.map_(team), f = this.f;
    // On a broad front, don't send the next platoon to the cell beside
    // the one another platoon has just claimed.
    const split = f.surface.domain && this.combing?.[team];
    if (split && this.men) {
      for (const u of this.men) {
        const trail = u.lastSeen;
        if (!u.alive || u.team === team || !u.hid || !trail || this.t - trail.t > 45) continue;
        u.lastSeen = null;
        const p = f.nearestOpen(trail.x, trail.z, r, 2);
        if (p) return p;
      }
    }
    let b = -1, bs = -1e9, at = null;
    for (let k = 0; k < S.A.length; k++) {
      const X = S.x(k), Z = S.z(k);
      const s = Math.min(split ? 120 : 60, this.t - S.A[k]) - SM.hypot(X - x, Z - z) * (split ? 1.25 : 2.2) - (this.t - S.C[k] < 6 ? 25 : 0);
      if (s <= bs) continue;
      const p = f.open(X, Z, r) ? [X, Z] : f.nearestOpen(X, Z, r, 1);
      if (p) { bs = s; b = k; at = p; }
    }
    if (b >= 0) {
      S.C[b] = this.t;
      if (split) for (let k = 0; k < S.C.length; k++) {
        if (SM.hypot(S.x(k) - at[0], S.z(k) - at[1]) < 5) S.C[k] = this.t;
      }
    }
    return at;
  }
  /** aircraft search as well: over one place after the other */
  scout(u) { u.tgt = null; if (u.order && !(u.order.auto && this.t - u.order.t > (u.T.plane ? 5 : 7))) return; const p = this.unseen(u.team, u.x, u.z, .05); if (p) { u.order = { kind: 'move', x: p[0], z: p[1], t: this.t, auto: 1 }; u.hold = 0; } }
  comb(u) {
    u.tgt = null; if (u.order?.kind === 'hold') { u.path = null; return; } if (u.order?.kind === 'move') { if (!u.path && !u.goal) this.go(u, u.order.x, u.order.z); if (SM.hypot(u.order.x - u.x, u.order.z - u.z) < .7 || !u.path && u.goal || this.late(u, 25)) { u.hold = this.t + 7; u.order = null; u.path = null; u.goal = null; } return; }
    if (u.path && this.t < (u.busy || 0) || this.t < u.hold) return; const p = this.unseen(u.team, u.x, u.z, Math.min(u.r + .06, .55)); if (p) this.go(u, p[0], p[1]); u.busy = this.t + 6;
  }
  /** 0 to 1: how long nobody has hurt anybody. A fight that has gone quiet is brought to an end: everybody goes for the enemy */
  get dull() { return clamp((this.t - Math.max(24, this.hurtT || 0) - 8) / 8, 0, 1); }
  /** until when it pays to hold back: a reserve that has just come starts the calm part anew */
  get fresh() { return this.ops ? Math.max(60, this.ops.arrived + 40) : 45; }
  brain(u) {
    if (u.T.radar) { vector(this,u); return; }
    if (u.T.mast) { command(this,u); return; }
    if (this.t < this.ops?.deploy && !u.order && !u.air) { u.path = u.goal = null; return; }
    const f = this.f, E = [], ot = this.marked(u); for (const e of this.units) if (e.alive && !e.screened && e.team !== u.team && (!e.hid || e === ot)) E.push(e);
    if (E.length && u.order?.auto) u.order = null; if (!E.length) { if (u.air) this.scout(u); else if (u.T.jam && !f.surface.domain) u.tgt = null; else this.comb(u); return; }
    if (u.T.ram) { this.hunt(u, E); return; }
    if (!u.air) { const d = this.away(u); if (d) { for (let k = 0; k < 9; k++) { const a = SM.atan2(d[1][1], d[1][0]) + (k & 1 ? 1 : -1) * (k + 1 >> 1) * .35, r = d[0].r + u.r + .9, x = d[0].x + SM.cos(a) * r, z = d[0].z + SM.sin(a) * r; if (this.f.open(x, z, u.r)) { this.go(u, x, z); break; } } u.hurry = this.t + 2; return; } }
    if (u.T.jam) { this.escort(u, E); return; } if (u.charge) { u.path = null; return; } if (u.T.copter && u.leg && u.leg !== 'low' && u.tgt?.alive && !this.marked(u)) return;
    const dull = this.dull, push = Math.max(dull, clamp((this.t - this.fresh) / 110, 0, 1));                       // nobody sits in cover for ever
    // target
    let best = null, bs = 1e9; const aim = ot && !ot.hid && this.canHit(u, ot);
    let threats = 0; const vis = new Map();
    for (const e of E) {
      const d = SM.hypot(e.x - u.x, e.z - u.z), v = d < 14 && this.sees(u, e), w = this.shields.length > 0 && (v || over(u.T)) && this.warded(u, e); vis.set(e, v && !w); if (v && d < 9 && !e.air) threats++;
      if (e.hid || !this.canHit(u, e)) continue;
      let s = d + (w ? 6 : v ? 0 : over(u.T) ? 1 : 7) - (1 - e.hp / e.max) * 1.8 - (e === u.tgt ? 1 : 0);
      if (u.type === 'flak' || u.T.aa) s += e.air ? -6 : u.T.aa ? 1 : 3; else if (e.air) s += u.T.plane ? 0 : u.air ? 1 : 11; if (u.T.plane) s -= e.man ? -2 : (e.T.cost || 0) * .2; if (e.T.soft) s += 5; if (u.T.hide) s += (e.man ? 1.5 : 0) + Math.abs(e.v || 0) * 1.6 + (d < u.T.range[0] * .7 ? 6 : 0) - (e === u.tgt ? 2 : 0) + this.crowdAt(u, e);
      if (u.air && (e.type === 'flak' || e.T.aa)) s += u.T.plane ? 0 : 2; if (u.T.gun.kind === 'rail') s += (e.man ? 3 : 0) - Math.min(3, this.inLine(u, e.x, e.z)[0]) * 1.6; if (this.jamming && u.air && !u.T.plane && !u.T.crew) for (const j of this.veh) if (j.T.jam && j.alive && j.team !== u.team && SM.hypot(j.x - e.x, j.z - e.z) < j.T.jam) s += j === e ? 1 : 3;
      if (u.T.gun.standoff) {
        // Give a long salvo a clear patch, away from friendly troops.
        s += (d < u.T.gun.standoff ? 12 : 0) + Math.abs(e.v || 0) + this.crowdAt(u, e);
      }
      if (s < bs) { bs = s; best = e; }
    }
    if (aim) best = ot;
    if (best && best !== u.tgt && !this.wit(u.team)) u.cool = Math.max(u.cool, 1.6);          // a slow crew takes its time over a new target
    u.tgt = best; u.seen = threats; if (!best) best = E[0]; const d = SM.hypot(best.x - u.x, best.z - u.z), see = vis.get(best), ward = !see && this.warded(u, best);
    if (u.air) return;
    // movement
    if (u.order?.kind === 'hold') { u.path = u.goal = null; return; }
    if (u.order?.adv && (see || over(u.T) && !ward) && d < u.T.range[1] * .96 && d > u.T.range[0] * .7 && this.canHit(u, best)) { u.path = u.goal = null; u.order.t = this.t; return; }
    if (u.order?.kind === 'move') {
      if (!u.path && !u.goal) this.go(u, u.order.x, u.order.z);
      if (SM.hypot(u.order.x - u.x, u.order.z - u.z) < .7 || (!u.path && u.goal) || this.late(u, 25)) { u.hold = this.t + 7; u.order = null; u.path = null; u.goal = null; }
      return;
    }
    // Unassigned vehicles defend locally until the player delegates pursuit.
    if(this.ops?.mission && this.ops.land && this.hands[u.team] && !u.order && !u.autonomous && !u.air &&
       d>Math.max(7,u.T.range[1]+2)){u.path=u.goal=null;return;}
    if (ot && !aim) { if (SM.hypot(ot.x - u.x, ot.z - u.z) < (ot.hid ? .8 : MGS[u.T.roof || 'light'].range * .7)) u.path = null; else if (!u.path || this.t > (u.busy || 0)) { this.go(u, ot.x, ot.z); u.busy = this.t + 1.5; } return; }      // only its roof gun reaches him: it follows him
    const sh = this.shields.length && !ot ? this.shelter(u) : null; if (sh) { if (sh.at) { if (!u.path || this.t > (u.busy || 0)) { this.go(u, sh.at[0], sh.at[1]); u.busy = this.t + 2.5; } } else if (!u.path) u.hold = this.t + 1; return; }
    // foot soldiers with grenades get near: back out, towards open table
    if (this.men?.length && !ot && this.t > (u.backed || 0)) { let n = 0; for (const e of this.men) if (e.alive && !e.hid && e.team !== u.team && SM.hypot(e.x - u.x, e.z - u.z) < 2.3) n++; if (n > 1) { const s = this.spot(u, best, E, false, 5); if (s) { this.go(u, s[0], s[1]); u.busy = this.t + 1.8; u.hurry = this.t + 1.8; u.backed = this.t + 1.2; return; } } }
    if (u.T.ship && !u.T.carrier && !ot && this.t<28 && d<u.T.lock*.82) {
      u.path=u.goal=null;
      return;
    }
    if (u.T.carrier && d < u.T.range[1]*.91) {
      if (d > 8) u.path = u.goal = null;
      else if (!u.path) {
        const a = SM.atan2(u.z-best.z,u.x-best.x);
        this.go(u,u.x+SM.cos(a)*4,u.z+SM.sin(a)*4);
      }
      return;
    }
    if (u.T.hide) { this.lurk(u, best, E, d, threats); return; }
    const near = u.T.range[0], far = best.air && u.T.aa && EQUIPMENT[u.type] ? u.T.up : u.T.range[1] * (1 + CREST.range * this.crest(u, best)), want = far * (1 - .35 * push), weak = u.hp / u.max < .38;
    const waiting = u.cool > .9 && u.T.gun.kind !== 'round';
    if (u.path && (this.t < (u.busy || 0) || !see && this.t < (u.round || 0))) return;      // round: on the way past the end of a wall of light
    if (dull === 1 && !ot && (!see || d < u.T.range[0])) { if (see) { const a = SM.atan2(u.z - best.z, u.x - best.x), r = u.T.range[0] * 1.3; this.go(u, best.x + SM.cos(a) * r, best.z + SM.sin(a) * r); } else { this.go(u, best.x, best.z); const e = u.path?.at(-1); if (!e || SM.hypot(e[0] - best.x, e[1] - best.z) > 1.2) this.f.sweep(); } u.busy = this.t + 1.5; return; }      // shut in by wrecks: he pushes his way through them
    if (this.t < u.hold && see) { u.path = null; return; }
    const hide = this.wit(u.team) && !ot && this.rand() > push * .9 && ((waiting && threats >= 2) || (weak && threats));
    if (hide) { const s = this.spot(u, best, E, true); if (s) { this.go(u, s[0], s[1]); u.busy = this.t + 2.2; return; } }
    const indirect = u.T.gun.kind === 'rocket';
    if ((see || indirect && !ward) && d < want && d > near * .8) {
      if (this.rand() < .22 && threats) { const s = this.spot(u, best, E, false, 2.6); if (s) { this.go(u, s[0], s[1]); u.busy = this.t + 1.6; } }
      else if (u.path && this.rand() < .6) u.path = null;
      return;
    }
    const s = this.spot(u, best, E, false);
    if (s) this.go(u, s[0], s[1]); else this.go(u, best.x, best.z);
    u.busy = this.t + 2.4; if (ward) u.round = this.t + 7;
  }

  /** a weapon that strikes a whole patch: not where its own men stand; the wide salvo goes where many of the enemy are together */
  crowdAt(u, e) {
    const g = u.T.gun, w = g.kind === 'salvo', R = w ? g.wide + .5 : 1.2; let own = 0, foe = 0; for (const q of this.units) if (q.alive && !q.air && Math.abs(q.x - e.x) < R && Math.abs(q.z - e.z) < R) q.team === u.team ? own++ : foe += q.man ? .3 : 1; return Math.min(w ? 4 : 2, own) * 3 - (w ? Math.min(4, foe) * 1.3 : 0);
  }
  /** how many of its own side stand round a place, the nearer the more: the flamethrower goes up in a great blast, so it keeps away from all of them */
  mates(u, x, z) { const R = u.T.boom.r + 1; let s = 0; for (const q of this.units) if (q !== u && q.alive && !q.air && q.team === u.team) { const g = q.man ? q.q?.path && q.q.goal : q.path && q.goal, w = Math.min(SM.hypot(q.x - x, q.z - z), g ? SM.hypot(g[0] - x, g[1] - z) : 99); if (w < R) s += (1 - w / R) * (q.man ? .35 : 1); } return s; }
  /** how many of its vehicles it would drive past on the way there */
  passes(u, x, z) { const X = x - u.x, Z = z - u.z, L = X * X + Z * Z || 1; let s = 0; for (const q of this.veh) if (q !== u && q.alive && !q.air && q.team === u.team) { const k = clamp(((q.x - u.x) * X + (q.z - u.z) * Z) / L, .12, 1), w = SM.hypot(u.x + X * k - q.x, u.z + Z * k - q.z); if (w < 3.2) s += 1 - w / 3.2; } return s; }
  /** the self-propelled gun: from a place nobody looks at, with something tall in front of it, over which it can just fire */
  lurk(u, t, E, d, seen) {
    if (this.t < (u.salvo || 0)) { u.path = null; return; }
    if (u.path && this.t < (u.busy || 0)) return; const [near, far] = u.T.range, reach = d < far * .97 && d > near * .75, free = reach && !!this.lobbed(u, t); if (this.t < (u.hold || 0) && free) { u.path = null; return; }      // where the player sent it, it stays a while
    const tight = u.T.boom?.big && u.cool > 1 && this.t - (u.moved ?? -9) > 2 && (u.path && u.goal ? this.mates(u, ...u.goal) > .45 : this.mates(u, u.x, u.z) > .22);
    if (u.T.boom?.big && u.path && !tight && u.cool > .5 && this.t - (u.moved ?? -9) < 9) return;      // on the way to a place of its own, and nobody has gone there meanwhile
    if (free && !tight && !(seen && this.t - (u.moved ?? -9) > 7) && !((u.fired || 0) > 3)) { if (u.path) u.path = null; return; }
    const s = this.lair(u, t, E); u.moved = this.t; u.fired = 0; if (s) { if (SM.hypot(s[0] - u.x, s[1] - u.z) > .5) this.go(u, s[0], s[1]); } else if (!reach) this.go(u, t.x, t.z); u.busy = this.t + 3.2;
  }
  lair(u, t, E) {
    const f = this.f, [near, far] = u.T.range, foe = E.filter(e => !e.air).sort((a, b) => SM.hypot(a.x - u.x, a.z - u.z) - SM.hypot(b.x - u.x, b.z - u.z)).slice(0, 7), mh = .24 * u.T.size, D = SM.hypot(t.x - u.x, t.z - u.z), wide = u.T.boom?.big, R = wide ? clamp(D * .8, 5, 9) : clamp(D * .6, 2.5, 6), on = D > far * .95 ? .4 : 0; let best = null, bs = -1e9;
    for (let k = 0; k < (wide ? 52 : 34); k++) {
      const a = this.rand() * 6.283, r = k ? Math.sqrt(this.rand()) * R + .3 : 0, x = u.x + SM.cos(a) * r + (t.x - u.x) * on, z = u.z + SM.sin(a) * r + (t.z - u.z) * on; if (!f.open(x, z, .45)) continue;
      const y = f.ground(x, z), d = SM.hypot(t.x - x, t.z - z), cd = f.coverDist[f.idx(x, z)]; let ex = 0, lo = 99; for (const e of foe) { const q = SM.hypot(e.x - x, e.z - z); lo = Math.min(lo, q); if (q < 12 && f.see(e.x, this.eye(e), e.z, x, y + mh, z)) ex++; }
      let s = -SM.hypot(x - u.x, z - u.z) * .3 - ex * 2.6 + (ex ? 0 : 3) + (cd < 1.5 ? 1.6 : 0) - Math.max(0, near * 1.1 - d) * 2.2 - Math.max(0, d - far * .93) * 2.2 + Math.min(lo, 12) * (wide ? .75 : .3); if (d < far && d > near * .75) s += this.lobbed(u, t, x, z) ? 5 : -4; if (wide) s -= this.mates(u, x, z) * 9 + this.passes(u, x, z) * 2.2;
      for (const q of this.veh) if (q !== u && q.alive && !q.air) { const w = SM.hypot((q.goal ? q.goal[0] : q.x) - x, (q.goal ? q.goal[1] : q.z) - z); if (w < 1.5) s -= (1.5 - w) * 4; if (w < 4 && !wide && q.T.boom?.big && q.team === u.team) s -= (4 - w) * 3; } for (const w of this.danger) if (SM.hypot(x - w.x, z - w.z) < w.r + .6) s -= 20; if (s > bs) { bs = s; best = [x, z]; }
    }
    return best;
  }
  /** the way of a shell from here to there: H high over the straight line, T seconds; when something stands in the way (or an enemy wall of light), higher and higher at the same T. { T, g, vy }, or null: there is no way */
  vault(team, x, y, z, X, Y, Z, H, T, steep) {
    const f = this.f, L = SM.hypot(X - x, Z - z), n = clamp(Math.ceil(L / .1), 12, 150), walls = this.shields.length; for (const k of steep) {
      const g = 8 * H * k / (T * T), vy = (Y - y) / T + .5 * g * T; let free = true, a = x, b = y, c = z; for (let i = 1; i < n && free; i++) { const q = i / n, s = q * T, X1 = x + (X - x) * q, Y1 = y + vy * s - .5 * g * s * s, Z1 = z + (Z - z) * q, low = Math.min(b, Y1); free = (low > f.peak + .1 || f.solid(X1, Z1) + .05 < low) && !(walls && this.wall(team, a, b, c, X1, Y1, Z1)); a = X1; b = Y1; c = Z1; } if (free) return { T, g, vy };
    } return null;
  }
  /** a place near the target for the next shell, with a free way to it: the scatter gets smaller when the wide ones are blocked */
  reach(team, x, y, z, at, W, H, T, steep) {
    const r = this.rand; for (let k = 0; k < 9; k++) { const w = W * (k < 5 ? 1 : k < 8 ? .4 : 0), [cx, cz] = at, X = cx + (r() + r() - 1) * w, Z = cz + (r() + r() - 1) * w, Y = Math.max(0, this.f.ground(X, Z)); if (k < 8 && this.f.solid(X, Z) > Y + .12) continue; const p = this.vault(team, x, y, z, X, Y, Z, H, T, steep); if (p) return { ...p, vx: (X - x) / T, vz: (Z - z) / T, X, Y, Z }; } return null;
  }
  /** the same for the self-propelled gun and the flamethrower, from where they stand or from another place */
  lobbed(u, e, x = u.x, z = u.z) {
    const g = u.T.gun, lob = g.kind === 'lob', [px, py, len] = u.T.rod, a = SM.atan2(e.z - z, e.x - x), l = px + len * (lob ? .26 : .62), d = SM.hypot(e.x - x, e.z - z) - l; if (d < 1) return null; const [H, T] = this.high(g, d); return this.vault(u.team, x + SM.cos(a) * l, this.f.ground(x, z) + py + len * (lob ? .96 : .78), z + SM.sin(a) * l, e.x, this.mid(e), e.z, H, T, STEEP);
  }
  /** how high and how long: a gun shell goes up almost straight and very high, the fire rockets fly a wide arc */
  high(g, d) { return g.kind === 'lob' ? [5 + d * .55, 1.15 + d * .04] : [.125 * g.up * d, Math.sqrt(g.up * d / g.g)]; }

  /** the biker and the small drone: the most valuable enemy, not the one a mate is already after */
  hunt(u, E) {
    const o = this.marked(u); if (o && !o.air) u.tgt = o; else if (!u.tgt?.alive || this.rand() < .15) { let b = null, bs = 1e9; for (const e of E) { if (e.air) continue; const d = SM.hypot(e.x - u.x, e.z - u.z), mates = this.veh.reduce((n, q) => n + (q !== u && q.alive && q.T.ram && q.tgt === e ? 1 : 0), 0), s = d * .55 - (e.man ? 0 : 3 + e.T.cost * .75) + mates * 6 - (e === u.tgt ? 2 : 0); if (s < bs) { bs = s; b = e; } } u.tgt = b; }
    if (u.air) return; u.think = .22; if (u.order?.kind === 'hold') { u.path = null; return; } if (u.order?.kind === 'move') { if (!u.path && !u.goal) this.go(u, u.order.x, u.order.z); if (SM.hypot(u.order.x - u.x, u.order.z - u.z) < .7 || this.late(u, 20)) { u.order = null; u.hold = this.t + 5; u.path = null; u.goal = null; } return; }
    const t = u.tgt; if (!t || this.t < u.hold) return; const d = SM.hypot(t.x - u.x, t.z - u.z), T = d / u.T.speed * .8, x = t.x + (t.man ? t.vx : SM.cos(t.a) * t.v) * T, z = t.z + (t.man ? t.vz : SM.sin(t.a) * t.v) * T; if (d < 3 && this.f.clear(u.x, u.z, t.x, t.z, .02, this.paths[u.team])) { u.path = [[x, z]]; u.pi = 0; } else if (!u.path || this.t > (u.busy || 0)) { this.go(u, x, z); u.busy = this.t + .9; }
  }
  /** close enough: he goes off */
  crash(u) {
    let t = null; for (const e of this.units) if (e.alive && e.team !== u.team && !e.air && !e.T.ram) { const d = SM.hypot(e.x - u.x, e.z - u.z), dy = u.air ? Math.abs(this.mid(e) - u.y) : 0; if (e.man ? e === u.tgt && d < .22 && dy < .3 : d < (e.T.walk ? .42 : e.T.size * .46 + .1) + (u.air ? 0 : .14) && dy < .42 * (e.T.walk ? 1.6 : 1)) { t = e; break; } }
    // a man who keeps jumping aside: after a few seconds right beside him he goes off all the same
    if (!t && !u.air && u.tgt?.man && u.tgt.alive) { if (SM.hypot(u.tgt.x - u.x, u.tgt.z - u.z) < 1) u.beside = (u.beside || 0) + 1 / 60; if (u.beside > 2.5 && SM.hypot(u.tgt.x - u.x, u.tgt.z - u.z) < .5) t = u.tgt; }
    if (t) this.burst(u, t); return !!t;
  }
  burst(u, t) { const g = u.T.gun, f = u.air && SM.hypot(u.vx, u.vz) > .5, dx = f ? u.vx : (t ? t.x : u.x + SM.cos(u.a)) - u.x, dz = f ? u.vz : (t ? t.z : u.z + SM.sin(u.a)) - u.z, y = u.air ? u.y : u.y + .15; u.alive = false; u.hp = 0; this.emit('ram', { u, t, x: u.x, y, z: u.z }); if (t) this.damage(t, g.dmg, u, dx, dz, 'ram'); this.splash(u.x, y, u.z, g.splash, g.area, u, u.team, t); }

  // look for a good place: with a clear shot (attack) or out of sight, close to something tall (cover)
  spot(u, tgt, E, cover, reach) {
    const f = this.f, [near, far] = u.T.range, push = clamp((this.t - this.fresh) / 110, 0, 1), D = SM.hypot(tgt.x - u.x, tgt.z - u.z); let best = null, bs = -1e9;
    const R = reach || (cover ? 5 : clamp(D * .8, 3, 9)), eh = .36 * u.T.size, mh = .24 * u.T.size, foe = E.filter(e => !e.air).sort((a, b) => SM.hypot(a.x - u.x, a.z - u.z) - SM.hypot(b.x - u.x, b.z - u.z)).slice(0, 5);
    const foot = (this.men || []).filter(e => e.alive && e.team !== u.team && SM.hypot(e.x - u.x, e.z - u.z) < R + 4);
    const W = cover || u.air || !this.shields.length ? null : this.wall(u.team, u.x, this.eye(u), u.z, tgt.x, this.mid(tgt), tgt.z)?.s;      // he hides behind a wall of light: places past both its ends too
    for (let k = 0; k < (W ? 44 : 26); k++) {
      const a = this.rand() * 6.283, r = Math.sqrt(this.rand()) * R + .4, toward = cover ? 0 : .35;
      let x = u.x + SM.cos(a) * r + (tgt.x - u.x) * toward, z = u.z + SM.sin(a) * r + (tgt.z - u.z) * toward;
      if (W && k > 11) { const b = W.a + (k & 1 ? 1 : -1) * (SHIELD.half + .15 + this.rand() * 1.4), q = SHIELD.r + .5 + this.rand() * Math.min(5, far * .6); x = W.cx + SM.cos(b) * q; z = W.cz + SM.sin(b) * q; }
      if (!f.open(x, z, .45)) continue;
      const y = f.ground(x, z), d = SM.hypot(tgt.x - x, tgt.z - z), p = f.idx(x, z); let s = -SM.hypot(x - u.x, z - u.z) * (cover ? .8 : .28);
      let ex = 0; for (const e of foe) if (SM.hypot(e.x - x, e.z - z) < 10 && f.see(e.x, this.eye(e), e.z, x, y + mh, z)) ex++;
      const cd = f.coverDist[p];
      if (cover) { s -= ex * 4; if (cd < 1.6) s += 2.5; if (!ex) s += 4; }
      else {
        const clear = f.see(x, y + eh, z, tgt.x, this.mid(tgt) + .08, tgt.z), ideal = (near + far * (1 - .4 * push)) / 2;
        s += (clear || u.T.gun.kind === 'rocket') && !this.warded(u, tgt, x, z) ? 5 : 0; s += -Math.abs(d - ideal) * .7 - ex * .7 * (1 - push); if (cd < 1.4) s += 1.6;
        const ta = SM.atan2(z - tgt.z, x - tgt.x); if (Math.abs(wrap(ta - tgt.a)) > 1.1) s += .9 * (u.T.speed > 1.3 ? 1.6 : 1);   // from the flank
      }
      for (const q of this.veh) if (q !== u && q.alive && !q.air) { const w = SM.hypot((q.goal ? q.goal[0] : q.x) - x, (q.goal ? q.goal[1] : q.z) - z); if (w < 1.5) s -= (1.5 - w) * 4; if (w < 3.4 && q.T.boom?.big && q.team === u.team) s -= (3.4 - w) * 3.4; }
      if (foot.length) { let w = 0; for (const e of foot) { const d = SM.hypot(e.x - x, e.z - z); if (d < 2.8) w += (2.8 - d); } s -= Math.min(8, w * .9); }
      if (s > bs) { bs = s; best = [x, z]; }
    }
    return best;
  }

  /** the room on every side that a machine needs on its way */
  girth(r) { return Math.max(.4, r + .12); }
  go(u, x, z) { const p = this.f.route(u.x, u.z, x, z, this.girth(u.r), this.ways[u.team]); u.goal = [x, z]; u.path = p && p.length ? p : null; u.pi = 0; u.stuck = 0; }

  // ---- driving ----
  drive(u, dt) {
    const f = this.f, T = u.T; let wantV = 0, wantW = 0;
    if (u.hand) {
      const h=u.hand;
      wantV=h.gas*T.speed*(h.gas<0 ? T.ship?.38:.62 : 1)*(u.hp<u.max*.3?.75:1);
      wantW=h.turn*T.turn*(T.ship ? .35+.65*Math.min(1,Math.abs(u.v)/T.speed) : 1);
    } else if (u.path) {
      let [x, z] = u.path[u.pi], dx = x - u.x, dz = z - u.z, d = SM.hypot(dx, dz); const last = u.pi === u.path.length - 1;
      if (d < (last ? .22 : .5)) { u.pi++; if (u.pi >= u.path.length) { u.path = null; } }
      else {
        let e = wrap(SM.atan2(dz, dx) - u.a), rev = Math.abs(e) > 1.9 && (d < 2.6 && last || u.order?.withdraw && !T.ship); if (rev) e = wrap(e + Math.PI);
        // keep off the neighbours
        let slow = 1; for (const q of this.veh) {
          if (q === u || !q.alive || q.air || q === u.tgt && T.ram) continue; const ox = q.x - u.x, oz = q.z - u.z, o = SM.hypot(ox, oz); if (o > 1.7 * T.size + .3) continue;
          const b = wrap(SM.atan2(oz, ox) - u.a - (rev ? Math.PI : 0)); if (Math.abs(b) < 1) { const k = 1 - o / (1.7 * T.size + .3); e -= Math.sign(b || u.side) * k * 1.5; if (o < 1.15 * T.size && Math.abs(b) < .5) slow = q.id > u.id ? .35 : .8; }
        }
        wantW = clamp(e * 3.2, -T.turn, T.turn); const al = Math.max(0, SM.cos(e)); wantV = T.speed * al * al * slow * (last && !T.ram ? clamp(d * 1.6, .25, 1) : 1) * (this.t < u.hurry ? 1.35 : 1) * (rev ? -.6 : 1) * (u.hp / u.max < .3 ? .75 : 1);
        if (Math.abs(u.v) < .08 && Math.abs(u.w) < .15) u.stuck += dt; else u.stuck = Math.max(0, u.stuck - dt * 2);
        if (u.stuck > 1.1) { u.stuck = 0; u.side = -u.side; if (u.goal) this.go(u, u.goal[0], u.goal[1]); if (this.rand() < .4) { u.path = null; u.busy = 0; } }
      }
    } else if (u.tgt) {                                                  // turn the thick front plate to the enemy
      const e = wrap(SM.atan2(u.tgt.z - u.z, u.tgt.x - u.x) - u.a); if (Math.abs(e) > (T.fix ? T.fix * .5 : .3)) wantW = clamp(e * 1.4, -T.turn * .5, T.turn * .5);
    }
    if (this.f.terrain) wantV *= PACE[this.f.kind(u.x, u.z)];
    const acc = 2.4 / Math.sqrt(T.mass); u.v += clamp(wantV - u.v, -acc * 1.8 * dt, acc * dt); u.w += clamp(wantW - u.w, -9 * dt, 9 * dt);
    u.acc = (u.v - (u.pv || 0)) / dt; u.pv = u.v;
    u.a = wrap(u.a + u.w * dt);
    if (u.hand) u.hand.yaw=wrap(u.hand.yaw+u.w*dt);
    // drag from shoves
    u.vx *= SM.exp(-5 * dt); u.vz *= SM.exp(-5 * dt);
    let nx = u.x + (SM.cos(u.a) * u.v + u.vx) * dt, nz = u.z + (SM.sin(u.a) * u.v + u.vz) * dt; if (this.shields.length) [nx, nz] = this.halt(u, nx, nz);
    this.place(u, nx, nz); if (T.ram) this.crash(u); if (T.walk) u.steps = (u.steps || 0) + Math.abs(u.v) * dt + Math.abs(u.w) * dt * .22;
  }
  place(u, x, z) {
    const f = this.f, c = u.r * .8; if (f.open(x, z, c)) { u.x = x; u.z = z; return true; }
    if (f.open(x, u.z, c)) { u.x = x; u.v *= .96; return true; } if (f.open(u.x, z, c)) { u.z = z; u.v *= .96; return true; }
    u.v *= .8; if (!f.open(u.x, u.z, c)) { const o = f.nearestOpen(u.x, u.z, c, 3); if (o) { const X = o[0] - u.x, Z = o[1] - u.z, k = Math.min(.15, .03 / (SM.hypot(X, Z) || 1)); u.x += X * k; u.z += Z * k; } } return false;
  }

  // body on springs: follows the ground under the tracks (a wall beside them is no ground), squats when it brakes, rocks when it fires
  level(u, snap, dt) {
    const f = this.f, c = SM.cos(u.a), s = SM.sin(u.a), l = u.T.size * .38, w = u.T.wide * u.T.size * .42;
    const y0 = f.ground(u.x, u.z), g = (a, b) => { const h = f.ground(u.x + c * a - s * b, u.z + s * a + c * b); return h - y0 > .45 ? y0 : h; }, fr = (g(l, w) + g(l, -w)) / 2, bk = (g(-l, w) + g(-l, -w)) / 2, rt = (g(l, w) + g(-l, w)) / 2, lt = (g(l, -w) + g(-l, -w)) / 2;
    const y = Math.max((fr + bk) / 2, y0), p = SM.atan2(fr - bk, 2 * l) + clamp((u.acc || 0) * .012, -.05, .05), r = SM.atan2(rt - lt, 2 * w);
    if (u.T.walk) { const g0 = f.ground(u.x, u.z); u.y = snap ? g0 : u.y + (g0 - u.y) * Math.min(1, dt * 9); u.pitch = u.roll = 0; return; }
    if (snap) { u.y = y; u.pitch = p; u.roll = r; return; }
    const k = 190, d = 15; u.vp += ((p - u.pitch) * k - u.vp * d) * dt; u.pitch += u.vp * dt; u.vr += ((r - u.roll) * k - u.vr * d) * dt; u.roll += u.vr * dt;
    u.vy += ((y - u.y) * 260 - u.vy * 24) * dt; u.y += u.vy * dt;
  }

  collide() {
    const L = this.veh, n = L.length;
    for (let i = 0; i < n; i++) {
      const p = L[i]; if (!p.alive || p.T.plane || p.T.soft && p.air) continue;
      for (let j = i + 1; j < n; j++) {
        const q = L[j]; if (!q.alive || p.air !== q.air || q.T.plane || q.T.soft && q.air || (p.T.ram || q.T.ram) && p.team !== q.team) continue; const D = SM.hypot(p.x - q.x, p.z - q.z); if (D > (p.rad + q.rad) * 1.25) continue;
        if (p.air) { const m = p.T.copter && q.T.copter ? 2.5 : p.T.copter || q.T.copter ? 1.7 : .8; if (D < m && D > 1e-3) { const k = (m - D) * 2.5; p.vx += (p.x - q.x) / D * k; p.vz += (p.z - q.z) / D * k; q.vx -= (p.x - q.x) / D * k; q.vz -= (p.z - q.z) / D * k; } continue; }
        for (const a of [-1, 1]) for (const b of [-1, 1]) {
          const px = p.x + SM.cos(p.a) * p.len * a, pz = p.z + SM.sin(p.a) * p.len * a, qx = q.x + SM.cos(q.a) * q.len * b, qz = q.z + SM.sin(q.a) * q.len * b;
          let dx = px - qx, dz = pz - qz, d = SM.hypot(dx, dz), r = p.r + q.r; if (d >= r || d < 1e-4) continue; dx /= d; dz /= d; const o = r - d, mp = p.T.mass, mq = q.T.mass, kp = mq / (mp + mq), kq = 1 - kp;
          const rv = (SM.cos(p.a) * p.v - SM.cos(q.a) * q.v) * dx + (SM.sin(p.a) * p.v - SM.sin(q.a) * q.v) * dz;
          this.place(p, p.x + dx * o * kp, p.z + dz * o * kp); this.place(q, q.x - dx * o * kq, q.z - dz * o * kq);
          const tp = (SM.cos(p.a) * dz - SM.sin(p.a) * dx) * a, tq = -(SM.cos(q.a) * dz - SM.sin(q.a) * dx) * b; p.a += tp * o * kp * 1.1; q.a += tq * o * kq * 1.1;   // the shove turns them
          if (rv < -.25) { const J = -rv * .7; p.vx += dx * J * kp; p.vz += dz * J * kp; q.vx -= dx * J * kq; q.vz -= dz * J * kq; p.v *= .55; q.v *= .8; p.vr += .8 * J * tp; q.vr += .8 * J * tq; if (rv < -.7 && this.t - (p.bt || -9) > .6) { p.bt = this.t; this.emit('bump', { x: (px + qx) / 2, y: p.y + .22, z: (pz + qz) / 2, power: -rv }); } }
        }
      }
    }
  }

  /** the small drone: up, across, round a vehicle to its back, where the armour is thinnest, and down onto it; without its operator it falls */
  dive(u, dt) {
    const T = u.T, t = u.tgt; u.age = (u.age || 0) + dt; if (u.lost) { u.vy -= 5 * dt; u.vx *= SM.exp(-dt * 1.2); u.vz *= SM.exp(-dt * 1.2); u.x += u.vx * dt; u.y += u.vy * dt; u.z += u.vz * dt; u.a = wrap(u.a + 9 * dt); u.roll += 5 * dt; if (u.y < Math.max(0, this.f.solid(u.x, u.z)) + .06) this.damage(u, 99, u.lost.alive ? u.lost : null, u.vx || .1, u.vz, 'round'); return; }      // no signal any more
    if (u.pilot && !u.pilot.alive || u.age > 13) { this.damage(u, 99, null, u.vx || 1, u.vz, 'round'); return; } let gx = u.x + SM.cos(u.a), gz = u.z + SM.sin(u.a), gy = T.alt0; if (t?.alive) { gx = t.x + (t.air ? 0 : t.man ? t.vx : SM.cos(t.a) * t.v) * .2; gz = t.z + (t.man ? t.vz : SM.sin(t.a) * t.v) * .2; const d = SM.hypot(gx - u.x, gz - u.z), b = t.man || t.T.walk ? 0 : wrap(SM.atan2(u.z - gz, u.x - gx) - t.a - Math.PI); if (u.rush !== t && (Math.abs(b) < .6 || u.age > 8.5 || t.man)) u.rush = t; if (u.rush === t) gy = d < 2.1 ? this.mid(t) + Math.max(0, d - .45) * .42 : T.alt0 + .25 * SM.sin(u.age * 3 + u.phase); else { gy = T.alt0 + .25 * SM.sin(u.age * 3 + u.phase); if (d < 4.2) { const a = t.a + Math.PI + b - Math.sign(b) * Math.min(Math.abs(b), .95), R = 2.1; gx += SM.cos(a) * R; gz += SM.sin(a) * R; } } }
    let floor = 0; const dx = gx - u.x, dz = gz - u.z, d = SM.hypot(dx, dz) || 1; if (d > 1) for (let k = 0; k < 6; k++) { const s = this.f.solid(u.x + dx / d * k * .2, u.z + dz / d * k * .2); if (s > floor) floor = s; } gy = Math.max(gy, floor > .2 ? floor + .4 : 0); const v = T.speed * clamp(u.age * 1.6, .25, 1) * (d < 2.1 && u.rush === t ? 1.25 : 1), k = Math.min(1, dt * 5), vy = clamp((gy - u.y) * (u.rush === t ? 9 : 5), -6, 3.5);
    u.vx += (dx / d * v + SM.sin(u.age * 5 + u.phase) * .35 - u.vx) * k; u.vz += (dz / d * v + SM.cos(u.age * 4.3 + u.phase) * .35 - u.vz) * k; u.vy += (vy - u.vy) * Math.min(1, dt * 9); u.x += u.vx * dt; u.y += u.vy * dt; u.z += u.vz * dt; const w = wrap(SM.atan2(u.vz, u.vx) - u.a); u.a = wrap(u.a + clamp(w * 9, -T.turn, T.turn) * dt); u.pitch += (-.5 - u.pitch) * Math.min(1, dt * 4); u.roll += (clamp(w * 1.2, -.6, .6) - u.roll) * Math.min(1, dt * 7); if (!this.crash(u) && u.y < Math.max(0, this.f.solid(u.x, u.z)) + .04) this.burst(u, null);
  }

  fly(u, dt) {
    if (u.T.plane) { fly(this, u, dt); return; } if (u.hand) { hover(this,u,dt); return; } if (u.T.copter) { copter(this, u, dt); return; } if (u.T.ram) { this.dive(u, dt); return; }
    const T = u.T, f = this.f, t = u.tgt; let gx = u.x, gz = u.z, face = u.a;
    if (u.order?.kind === 'move') { gx = u.order.x; gz = u.order.z; if (SM.hypot(gx - u.x, gz - u.z) < .8) u.order = null; face = SM.atan2(gz - u.z, gx - u.x); }
    else if (t && t.alive) {
      const d = SM.hypot(t.x - u.x, t.z - u.z), a = SM.atan2(u.z - t.z, u.x - t.x) + u.side * .55, R = (T.range[0] + T.range[1]) * .5; gx = t.x + SM.cos(a) * R; gz = t.z + SM.sin(a) * R; face = SM.atan2(t.z - u.z, t.x - u.x);
      if (u.hurt > this.t - 1.2 && this.rand() < dt * 1.5) u.side = -u.side;
    }
    // it keeps out of the circle of an enemy jammer; inside it, it only drifts out
    if (this.jamming) for (const j of this.veh) if (j.T.jam && j.alive && j.team !== u.team) { const R = j.T.jam + .55, near = (u.blind || 0) > this.t && u.by === j, X = near ? u.x : gx, Z = near ? u.z : gz, d = SM.hypot(X - j.x, Z - j.z); if (d < R) { const k = R / Math.max(d, .05); gx = j.x + (d < .05 ? 1 : X - j.x) * k; gz = j.z + (Z - j.z) * k; } }
    const b = f.bounds; gx = clamp(gx, b.minx - .6, b.maxx + .6); gz = clamp(gz, b.minz - .6, b.maxz + .6);
    let ax = (gx - u.x) * 1.6 - u.vx * 1.5, az = (gz - u.z) * 1.6 - u.vz * 1.5; const al = SM.hypot(ax, az), am = 4.2; if (al > am) { ax *= am / al; az *= am / al; }
    u.vx += ax * dt; u.vz += az * dt; const sp = SM.hypot(u.vx, u.vz); if (sp > T.speed) { u.vx *= T.speed / sp; u.vz *= T.speed / sp; }
    u.x += u.vx * dt; u.z += u.vz * dt; let floor = 0; for (let k = 0; k < 6; k++) { const s = f.solid(u.x + u.vx * k * .12, u.z + u.vz * k * .12); if (s > floor) floor = s; }
    u.phase += dt; const y = Math.max(T.alt0, floor + .9) + SM.sin(u.phase * 1.7) * .07 + SM.sin(u.phase * 2.9) * .03; u.vy += ((y - u.y) * 9 - u.vy * 5) * dt; u.y += u.vy * dt;
    u.w += clamp(clamp(wrap(face - u.a) * 3, -T.turn, T.turn) - u.w, -8 * dt, 8 * dt); u.a = wrap(u.a + u.w * dt);
    const c = SM.cos(u.a), s = SM.sin(u.a), fa = ax * c + az * s, sa = -ax * s + az * c; u.pitch += (-fa * .075 - u.pitch) * Math.min(1, dt * 6); u.roll += (sa * .085 - u.roll) * Math.min(1, dt * 6);
  }

  // ---- weapons ----
  muzzle(u, side = 0, k = 0, missile = false) {
    if (u.T.ship && missile) return [u.x+.25*u.T.size*SM.cos(u.a),u.y+.114,u.z+.25*u.T.size*SM.sin(u.a)];
    if (u.T.fighter) {
      const l=u.T.size*(missile?.07:.47);
      return [u.x+l*SM.cos(u.a)-side*SM.sin(u.a),u.y+(missile?-.08:l*SM.sin(u.gp)),u.z+l*SM.sin(u.a)+side*SM.cos(u.a)];
    }
    if (u.T.mount) {
      const [tx,gx,y] = u.T.mount, [x,h,z] = gunPort(u.type,k,missile);
      const a=u.a+u.tur, pitch=u.gp, l=gx+x*SM.cos(pitch)-h*SM.sin(pitch);
      return [u.x+tx*SM.cos(u.a)+l*SM.cos(a)-z*SM.sin(a),
        u.y+y+x*SM.sin(pitch)+h*SM.cos(pitch),
        u.z+tx*SM.sin(u.a)+l*SM.sin(a)+z*SM.cos(a)];
    }
    if (u.T.plane && !side) { const a = u.a + u.tur, l = .95 * SM.cos(u.gp); return [u.x + SM.cos(a) * l, u.y - .02 + SM.sin(u.gp) * .95, u.z + SM.sin(a) * l]; }
    if (u.T.rod) { const [px, py, len] = u.T.rod, b = u.a + u.tur, l = SM.cos(u.gp) * len; return [u.x + SM.cos(u.a) * px + SM.cos(b) * l, u.y + py + SM.sin(u.gp) * len, u.z + SM.sin(u.a) * px + SM.sin(b) * l]; }
    const a = u.a + u.tur, h = u.T.plane ? -.1 : u.air ? -.1 * u.T.size : u.T.walk ? u.T.high * .72 : .34 * u.T.size, l = u.air ? .42 * u.T.size : u.T.walk ? .3 : .62 * u.T.size;
    return [u.x + SM.cos(a) * l - SM.sin(a) * side, u.y + h + SM.sin(u.gp) * l, u.z + SM.sin(a) * l + SM.cos(a) * side];
  }
  gunner(u, dt) {
    const T = u.T, g = T.gun, reload=u.suppressed>this.t?dt/1.15:dt;
    u.cool -= reload; u.cool2 -= reload;
    if(u.order?.withdraw && !u.hand && !u.beam && !u.charge && !u.tgt?.air)return;
    if (T.torpedo) u.tubeCD-=dt;
    if (T.awacs) { scan(this,u); return; }
    if (u.hand) { manualGunner(this,u,dt,G); return; }
    if (T.fighter) { u.tur=0; u.gp=u.g; intercept(this,u,u.mark,dt); return; }
    if (T.copter) return; const t = (u.blind || 0) > this.t ? null : lure(this,u) || u.tgt;
    if (T.carrier) { launchWing(this,u,t); return; }
    if (T.ship) { strike(this,u,t,dt); salvos(this,u,t); }
    if (T.plane) {                                                          // the gun is the nose: flight.js says when it is on the target
      u.tur = 0; u.gp = u.g ?? 0; const m = u.mark; if (this.over || !m?.alive) return; if (u.aim && u.cool <= 0) this.shoot(u, g, m);
      if ((u.leg === 'dive' || u.leg === 'hunt') && u.aim && u.cool2 <= 0 && u.racks > 0) { u.cool2 = T.alt.reload * (.8 + this.rand() * .5); u.racks -= T.alt.n; for (let k = 0; k < T.alt.n; k++) this.queue.push({ t: k * T.alt.gap, f: () => u.alive && this.missile(u, T.alt, m, k % 2 ? .22 : -.22, k) }); } return;
    }
    if (u.beam) { this.beam(u, dt); } if (u.charge) this.charging(u, dt);
    let want = 0, wp = 0, ok = false;
    if (t && t.alive) {
      const d = SM.hypot(t.x - u.x, t.z - u.z), tl = g.v ? d / g.v : 0, vx = t.air || t.man ? t.vx : SM.cos(t.a) * t.v, vz = t.air || t.man ? t.vz : SM.sin(t.a) * t.v, lx = t.x + vx * tl, lz = t.z + vz * tl;
      want = wrap(SM.atan2(lz - u.z, lx - u.x) - u.a); wp = SM.atan2(this.mid(t) - this.eye(u) + (g.kind === 'shell' ? .5 * G * tl * tl : 0), d); if (g.kind === 'rocket') wp = .62; if (g.kind === 'missile' && !u.air) wp = t.air ? clamp(wp, .1, .6) : .12;
      const reach = t.air && T.up || T.range[1] * (1 + CREST.range * this.crest(u, t));
      ok = d < reach * (T.aa && g.kind === 'beam' ? 1 : 1.08) && (g.kind === 'rocket' || !obscured(this,u,t) && this.t < u.los || (u.losN = (u.losN || 0) - dt) <= 0 && (u.losN = .18, this.sees(u, t)) && (u.los = this.t + .3, true));
      if (T.rod) {                                                          // stands still, lays the barrel, fires
        if ((u.lay = (u.lay || 0) - dt) <= 0 || u.laid !== t) { u.lay = .45; u.laid = t; const p = u.fly = this.lobbed(u, t); u.rise = p ? Math.min(1.45, SM.atan2(p.vy, d / p.T)) : .9; } wp = u.path ? .1 : u.rise; ok = !!u.fly && !u.path && Math.abs(u.v) < .1 && d > T.range[0] * .7 && d < T.range[1] * 1.08 && Math.abs(u.gp - u.rise) < .05;
      } else if (g.kind === 'rocket' && d < (g.standoff || 2.2) || ok && !u.air && this.warded(u, t)) ok = false;
    }
    if (u.air) { const lim = .35; u.tur = clamp(wrap(want), -lim, lim); u.gp += (clamp(wp, -1.1, .4) - u.gp) * Math.min(1, dt * 6); }
    else { const e = wrap(want - u.tur), sl = T.slew * (u.suppressed>this.t?.8:ambush(this,u,t)?1/.7:1) * (u.beam ? t?.man ? 1.5 : .35 : u.charge ? u.charge.t < .3 ? .04 : .5 : 1), SL = g.kind === 'lob' ? 1.7 : 1.1; u.tur = wrap(u.tur + clamp(e * 7, -sl, sl) * dt); if (T.fix) u.tur = clamp(u.tur, -T.fix, T.fix); u.gp += clamp((clamp(wp, -.3, T.rod ? 1.45 : .62) - u.gp) * 5, -SL, SL) * dt; }
    if (this.over || !ok || Math.abs(wrap(want - u.tur)) > (u.air ? .3 : .05)) return;
    if (u.charge || g.kind === 'rail' && (Math.abs(u.v) > .25 || u.cool <= 0 && this.inLine(u, t.x, t.z)[1])) return;
    if(t.fake){if(u.cool<=0)this.shoot(u,g,t);return;}
    // Gun-launched missiles share the barrel and the reload with a shell.
    if (T.alt?.shared) {
      if (u.cool > 0) return;
      if (u.cool2 > 0 || t.man || SM.hypot(t.x - u.x, t.z - u.z) <= 2.5) this.shoot(u, g, t);
      else {
        u.cool = g.reload * (.85 + this.rand() * .35);
        u.cool2 = T.alt.reload;
        u.loud = this.t + LOUD;
        this.missile(u, T.alt, t, 0);
      }
      return;
    }
    if (u.cool <= 0 && !u.beam) this.shoot(u, g, t);
    if (!T.ship && T.alt && u.cool2 <= 0 && t && (!EQUIPMENT[u.type] || !t.man && !t.air) && SM.hypot(t.x - u.x, t.z - u.z) > 2.5) { u.cool2 = T.alt.reload * (.8 + this.rand() * .5); for (let k = 0; k < T.alt.n; k++) this.queue.push({ t: k * T.alt.gap, f: () => u.alive && this.missile(u, T.alt, EQUIPMENT[u.type] ? t : u.tgt || t, k % 2 ? .22 : -.22, k) }); }
  }
  // where the roof gun sits: the drawing puts the real spot into T.mg (from the middle of the turret ring)
  mount(u) { if (u.T.ship) return [u.x,u.y+.24,u.z]; const q = u.T.perch, m = u.T.mg || (q ? [0, q[1], 0, q[0], q[2]] : [0, .5, 0, 0, 0]), a = u.a, b = u.a + u.tur; return [u.x + SM.cos(a) * m[3] - SM.sin(a) * m[4] + SM.cos(b) * m[0] - SM.sin(b) * m[2], u.y + m[1], u.z + SM.sin(a) * m[3] + SM.cos(a) * m[4] + SM.sin(b) * m[0] + SM.cos(b) * m[2]]; }
  /** the robot has guns to spare: with nobody else to shoot at they rake a vehicle, a thin-skinned one rather than a tank */
  nearCar(u, R) { let b = null, bs = 1e9; for (const e of this.veh) if (e.alive && !e.air && e.team !== u.team) { const d = SM.hypot(e.x - u.x, e.z - u.z), s = d + e.max / 90 - (e === u.mg.tgt ? .8 : 0); if (d < R && s < bs && this.sees(u, e) && !this.shut(u.team, u.x, this.eye(u), u.z, e)) { bs = s; b = e; } } return b; }
  roofGun(u, dt) {
    const m = u.mg, W = MGS[u.T.roof || 'light']; m.cool -= dt; if ((m.look -= dt) <= 0) {
      m.look = .25 + this.rand() * .15; const ot = this.marked(u); let best = ot && (ot.air || ot.man || ot.T.soft || u.T.guns) && SM.hypot(ot.x - u.x, ot.z - u.z) < W.range && !obscured(this,u,ot) && this.f.see(u.x, this.eye(u) + .15, u.z, ot.x, this.mid(ot), ot.z) && !this.shut(u.team, u.x, this.eye(u) + .15, u.z, ot) ? ot : null, bs = best ? -1 : 1e9; for (const e of this.veh) if (e.alive && e.T.soft && e.team !== u.team) { const d = SM.hypot(e.x - u.x, e.z - u.z) + (e === m.tgt ? 0 : .5); if (d < W.range * .85 && d < bs && !obscured(this,u,e) && this.f.see(u.x, this.eye(u) + .15, u.z, e.x, this.mid(e), e.z) && !this.shut(u.team, u.x, this.eye(u) + .15, u.z, e)) { bs = d; best = e; } } if (best && m.tgt !== best) m.cool = Math.min(m.cool, .25 + this.rand() * .3); if (!best) for (const j of this.jets) if (j.alive && j.team !== u.team) { const d = SM.hypot(j.x - u.x, j.z - u.z); if (d < MG.jet && d < bs) { bs = d; best = j; } }
      if (!best) for (const e of this.units) if (e.alive && e.air && e.team !== u.team) { const d = SM.hypot(e.x - u.x, e.z - u.z) - (e === m.tgt ? 1 : 0); if (d < (W.sky?.range || W.range) && d < bs && !obscured(this,u,e) && this.f.see(u.x, u.y + .55 * u.T.size, u.z, e.x, e.y, e.z) && !this.shut(u.team, u.x, u.y + .55 * u.T.size, u.z, e)) { bs = d; best = e; } } if (!best) best = this.nearMan?.(u, 5.4) || null; if (!best && u.T.guns) best = this.nearCar(u, W.range); if (best?.bank != null && m.tgt !== best) m.cool = Math.min(m.cool, .1 + this.rand() * .35); m.tgt = best;
    }
    const t = m.tgt; let a = u.a + u.tur, p = .22, ok = false; if (t && t.alive && !this.over) {
      const [x, y, z] = this.mount(u), jet = t.bank != null && t.dx != null, car = !jet && !t.air && !t.man, vx = jet ? t.dx * (t.speed ?? JET.speed) : car ? SM.cos(t.a) * t.v : t.vx, vz = jet ? t.dz * (t.speed ?? JET.speed) : car ? SM.sin(t.a) * t.v : t.vz, ty = t.man || car ? this.mid(t) : t.y + (jet && t.carrier ? (t.vy || 0)*.18 : 0); let lx = t.x - x, lz = t.z - z; for (let k = 0; k < 4; k++) { const tl = SM.hypot(lx, ty - y, lz) / W.v; lx = t.x + vx * tl - x; lz = t.z + vz * tl - z; } const d = SM.hypot(lx, lz); a = SM.atan2(lz, lx); p = SM.atan2(ty - y, d); ok = true;
    }
    const e = wrap(a - m.a), sl = W.slew * (t ? 1 : .35); m.a = wrap(m.a + clamp(e * 9, -sl, sl) * dt); m.p += clamp((clamp(p, -.45, 1.25) - m.p) * 9, -4, 4) * dt;
    if (!ok || m.cool > 0 || Math.abs(wrap(a - m.a)) > .16) return; const plane = t.bank != null, car = !plane && !t.man && !t.air && !t.T.soft, Y = W.sky && !t.man && !car && !t.T?.soft ? W.sky : null; if (Y) { m.cool = Y.reload * (.8 + this.rand() * .4) + Y.n * Y.gap; this.emit('mgburst', { u, W, Y }); this.whirl(u, m, t, W, Y); return; } m.cool = (plane ? .45 : t.man && SM.hypot(t.x - u.x, t.z - u.z) < MG.near ? W.reload * .45 : car ? W.reload * 1.5 : W.reload) * (.75 + this.rand() * .6) + W.n * W.gap; this.emit('mgburst', { u, W });
    for (let k = 0; k < W.n; k++) this.queue.push({ t: k * W.gap, f: () => {
      if (!u.alive) return; const s = () => (this.rand() + this.rand() + this.rand() - 1.5) * 1.3 * W.spread, A = m.a + s(), P = m.p + s(), [x, y, z] = this.mount(u), c = SM.cos(P), l = .3; if (u.T.guns) m.side = -m.side; this.shots.push({ id: ++this.uid, kind: 'round', mg: W.big ? 2 : 1, jetDmg: W.jetDmg, man: W.man || MG.man * W.dmg / MG.dmg, x: x + SM.cos(A) * c * l, y: y + SM.sin(P) * l, z: z + SM.sin(A) * c * l, vx: SM.cos(A) * c * W.v, vy: SM.sin(P) * W.v, vz: SM.sin(A) * c * W.v, g: 0, dmg: W.dmg * (u.T.guns && !car ? 1.4 : 1), air: 1, splash: 0, team: u.team, by: u, life: .55 }); this.emit('mground', { u, a: A, p: P, side: m.side, W });
    } });
  }
  /** a long burst of the rotary gun at something that flies; the barrel follows it from round to round */
  whirl(u, m, t, W, Y) {
    for (let k = 0; k < Y.n; k++) this.queue.push({ t: k * Y.gap, f: () => {
      if (!u.alive) return; const s = () => (this.rand() + this.rand() + this.rand() - 1.5) * 1.3 * Y.spread, [x, y, z] = this.mount(u); let A = m.a, P = m.p;
      if (t.alive) { const jet = t.dx != null && t.bank != null, tl = SM.hypot(t.x - x, t.y - y, t.z - z) / W.v, X = t.x + (jet ? t.dx * JET.speed : t.vx || 0) * tl - x, Z = t.z + (jet ? t.dz * JET.speed : t.vz || 0) * tl - z; A += clamp(wrap(SM.atan2(Z, X) - A), -.12, .12); P += clamp(SM.atan2(t.y - y, SM.hypot(X, Z)) - P, -.12, .12); }
      A += s(); P += s(); const c = SM.cos(P), l = .3; this.shots.push({ id: ++this.uid, kind: 'round', mini: 1, x: x + SM.cos(A) * c * l, y: y + SM.sin(P) * l, z: z + SM.sin(A) * c * l, vx: SM.cos(A) * c * W.v, vy: SM.sin(P) * W.v, vz: SM.sin(A) * c * W.v, g: 0, dmg: Y.dmg, air: Y.air, plane: Y.plane, splash: 0, team: u.team, by: u, life: .55 }); this.emit('mground', { u, a: A, p: P, side: 1, W });
    } });
  }
  shoot(u, g, t) {
    if((g.kind==='shell'||g.kind==='round') && ambush(this,u,t)){
      g={...g,spread:(g.spread||0)*.8,dmg:g.dmg*1.1};
      u.nextAmbush=this.t+15;u.ambushAt=this.t;u.concealed=false;u.hiddenSince=null;
    }
    const r = this.rand; u.loud = this.t + LOUD; u.cool = g.reload * (.85 + r() * .35); const kick = (g.big ? 2.6 : 1.9) / Math.sqrt(u.T.mass || 1);
    const spread = () => (r() + r() + r() - 1.5) * 1.3 * (g.spread || 0) * (1 + Math.abs(u.v) * .5);
    if (g.kind === 'shell') {
      const a = u.a + u.tur + spread(), p = u.gp + spread() * .6, [x, y, z] = this.muzzle(u); this.shots.push({ id: ++this.uid, kind: 'shell', big: g.big, x, y, z, vx: SM.cos(a) * SM.cos(p) * g.v, vy: SM.sin(p) * g.v, vz: SM.sin(a) * SM.cos(p) * g.v, g: G, dmg: g.dmg, splash: g.splash, team: u.team, by: u, life: 3 });
      u.vp += kick * SM.cos(u.tur); u.vr += kick * .6 * SM.sin(u.tur); u.vx -= SM.cos(a) * .22 * kick; u.vz -= SM.sin(a) * .22 * kick; u.recoil = 1; this.emit('fire', { u, g, a, p });
    } else if (g.kind === 'round') {
      this.emit('burst', { u, g }); for (let k = 0; k < g.n; k++) this.queue.push({ t: (g.spin || 0) + k * g.gap, f: () => {
        if (!u.alive || g.nose && u.leg !== 'dive' && u.leg !== 'duel' && u.leg !== 'hunt') return; const side = g.hv ? 0 : (k % 2 ? 1 : -1) * (u.air ? .06 : .2) * u.T.size, [x, y, z] = this.muzzle(u, side, k); const q = t.fake?t:u.tgt; let a = u.a + u.tur + spread(), p = u.gp + spread(); if (q && !g.nose) p = SM.atan2(this.mid(q) - y, SM.hypot(q.x - x, q.z - z)) + spread();
        const m = g.mini || u.T.aa ? q?.air && q : (u.leg === 'hunt' || u.leg === 'duel') && u.mark; if (m?.alive) { const tl = SM.hypot(m.x - x, m.z - z) / g.v, X = m.x + (m.vx || 0) * tl - x, Z = m.z + (m.vz || 0) * tl - z; a += clamp(wrap(SM.atan2(Z, X) - a), -.09, .09); p += clamp(SM.atan2(this.mid(m) - y, SM.hypot(X, Z)) - p, -.09, .09); }   // in the air the gun follows its target a little
        this.shots.push({ id: ++this.uid, kind: 'round', x, y, z, vx: SM.cos(a) * SM.cos(p) * g.v, vy: SM.sin(p) * g.v, vz: SM.sin(a) * SM.cos(p) * g.v, g: 0, dmg: g.dmg, hv: g.hv, mini: g.mini, air: g.air || 1, plane: g.plane, splash: 0, team: u.team, by: u, life: .9 }); u.recoil = .5; this.emit('round', { u, g, a, p, side, k });
      } });
    } else if (g.kind === 'lob') {
      const fire=k=>{
        const [x, y, z] = this.muzzle(u), d0 = SM.hypot(t.x - x, t.z - z), [H, T] = this.high(g, d0), go = t.man ? 0 : (t.v || 0) * T * .75, p = this.reach(u.team, x, y, z, [t.x + (t.man ? t.vx * T * .5 : SM.cos(t.a) * go), t.z + (t.man ? t.vz * T * .5 : SM.sin(t.a) * go)], g.wide + d0 * .045, H, T, STEEP); if (!p) { u.cool = .5; u.laid = null; u.fired = 9; return; } u.fired = (u.fired || 0) + 1;      // no way from here: it looks for another place
        this.shots.push({ id: ++this.uid, kind: 'lob', big: 1, x, y, z, vx: p.vx, vy: p.vy, vz: p.vz, g: p.g, T, X: p.X, Y: p.Y, Z: p.Z, dmg: g.dmg, splash: g.splash, team: u.team, by: u, life: T + 1.5, age: 0 }); u.vp += kick; u.vx -= SM.cos(u.a) * .2; u.vz -= SM.sin(u.a) * .2; u.recoil = 1; this.emit('fire', { u, g, k, a: u.a + u.tur, p: u.gp });
      };
      fire(0);
      for(let k=1;k<g.n;k++) this.queue.push({t:k*g.gap,f:()=>{
        if(u.alive && t.alive && u.laid===t && !u.path && !this.over)fire(k);
      }});
    } else if (g.kind === 'salvo') {                                        // spread evenly over the patch, in no order; every rocket sets the ground on fire
      const T0 = u.fly?.T || 1.4, go = t.man ? 0 : (t.v || 0) * T0 * .7, cx = t.x + (t.man ? t.vx * T0 * .5 : SM.cos(t.a) * go), cz = t.z + (t.man ? t.vz * T0 * .5 : SM.sin(t.a) * go), ph = r() * 6.283, zone = { x: cx, z: cz, r: 0, t: 0 }; u.fired = 9; u.salvo = this.t + g.n * g.gap + .5;
      for (let k = 0; k < g.n; k++) this.queue.push({ t: k * g.gap, f: () => {
        if (!u.alive) return; const [x, y, z] = this.muzzle(u), q = (k * 7) % g.n, R = g.wide * Math.sqrt((q + .5) / g.n), b = ph + q * 2.39996, X = cx + SM.cos(b) * R + (r() - .5) * .3, Z = cz + SM.sin(b) * R + (r() - .5) * .3, Y = Math.max(0, this.f.ground(X, Z)), d = SM.hypot(X - x, Z - z), [H, T] = this.high(g, d), p = this.vault(u.team, x, y, z, X, Y, Z, H, T, STEEP) || this.vault(u.team, x, y, z, cx, Math.max(0, this.f.ground(cx, cz)), cz, H, T, STEEP), G0 = p?.g ?? g.g * 3.4;
        this.shots.push({ id: ++this.uid, kind: 'rocket', fire: zone, x, y, z, vx: (X - x) / T, vy: (Y - y) / T + .5 * G0 * T, vz: (Z - z) / T, g: G0, dmg: g.dmg, splash: g.splash, team: u.team, by: u, life: T + 1.5, age: 0 }); u.vp += .35; u.recoil = .5; this.emit('launch', { u, x, y, z, k, fire: 1 });
      } });
    } else if (g.kind === 'rocket') {
      for (let k = 0; k < g.n; k++) this.queue.push({ t: k * g.gap, f: () => {
        const q = !g.standoff && u.tgt?.alive ? u.tgt : t;
        if (!u.alive || (g.standoff && SM.hypot(q.x - u.x, q.z - u.z) < g.standoff)) return;
        const [x, y, z] = this.muzzle(u, ((k % 3) - 1) * .12, k), W = g.wide || 1.4, go = q.air || q.man ? 0 : q.v * (.75 + SM.hypot(q.x - x, q.z - z) * .1), sx = q.x + (r() - .5) * W + (q.vx || 0) + SM.cos(q.a) * go, sz = q.z + (r() - .5) * W + (g.standoff ? q.vz || 0 : 0) + SM.sin(q.a) * go, d = SM.hypot(sx - x, sz - z), T = this.arc(x, y, z, sx, sz, .75 + d * .1);   // a high arc over the mug
        this.shots.push({ id: ++this.uid, kind: 'rocket', x, y, z, vx: (sx - x) / T, vz: (sz - z) / T, vy: (this.rocketHeight(sx,sz) - y) / T + .5 * 5.2 * T, g: 5.2, dmg: g.dmg, splash: g.splash, team: u.team, by: u, life: 5 }); u.vp += .5; u.recoil = .6; this.emit('launch', { u, x, y, z, k });
      } });
    } else if (g.kind === 'missile') {
      for (let k = 0; k < g.n; k++) this.queue.push({ t: k * g.gap, f: () => {
        if (!u.alive || (u.type === 'gj11' && u.blind > this.t)) return;
        this.missile(u, g, u.tgt || t, k % 2 ? .3 : -.3, k);
      } });
    }
    else if (g.kind === 'plasma') {
      const [x, y, z] = this.muzzle(u), d0 = SM.hypot(t.x - x, t.z - z), T = d0 / g.v, k = Math.min(1, 2.2 / Math.max(T, .1)), X = t.x + (t.man ? t.vx : SM.cos(t.a) * t.v) * T * k, Z = t.z + (t.man ? t.vz : SM.sin(t.a) * t.v) * T * k, Y = this.mid(t) + .06, L = SM.hypot(X - x, Y - y, Z - z) || 1;
      this.shots.push({ id: ++this.uid, kind: 'plasma', x, y, z, vx: (X - x) / L * g.v, vy: (Y - y) / L * g.v, vz: (Z - z) / L * g.v, g: 0, dmg: g.dmg, splash: g.splash, area: g.area, team: u.team, by: u, life: L / g.v + .08, age: 0 }); u.vp += kick * .7 * SM.cos(u.tur); u.recoil = 1; this.emit('plasma', { u });
    }
    else if (g.kind === 'rail') { u.path = null; u.charge = { t: g.charge, T: g.charge, tgt: t }; this.emit('charge', { u, time: g.charge }); }
    else if (g.kind === 'pods') {                                           // now from the left, now from the right, straight ahead
      for (let k = 0; k < g.n; k++) this.queue.push({ t: k * g.gap, f: () => {
        if (!u.alive) return; const q = t.alive ? t : u.tgt?.alive ? u.tgt : t, side = (k % 2 ? 1 : -1) * .22 * u.T.size, c = SM.cos(u.a), s = SM.sin(u.a), x = u.x + c * .47 - s * side, y = u.y - .22, z = u.z + s * .47 + c * side, d0 = SM.hypot(q.x - x, q.z - z), T = d0 / g.v, X = q.x + (q.man ? q.vx : SM.cos(q.a) * (q.v || 0)) * T, Z = q.z + (q.man ? q.vz : SM.sin(q.a) * (q.v || 0)) * T, a = SM.atan2(Z - z, X - x) + spread(), p = SM.atan2(this.mid(q) - y, SM.hypot(X - x, Z - z)) + spread() * .5;
        this.shots.push({ id: ++this.uid, kind: 'rocket', pod: 1, x, y, z, vx: SM.cos(a) * SM.cos(p) * g.v, vy: SM.sin(p) * g.v, vz: SM.sin(a) * SM.cos(p) * g.v, g: 0, dmg: g.dmg, splash: g.splash, team: u.team, by: u, life: 2.2 }); this.emit('launch', { u, x, y, z, k, pod: 1, side });
      } });
    }
    else if (g.kind === 'beam') { u.beam = { t: g.time, T: g.time, tgt: t, B: null }; this.emit('beam', { u, time: g.time }); }
  }
  missile(u, g, t, side, k = 0) {
    if (!t) return; const [x, y, z] = this.muzzle(u, side * u.T.size * .6, k, true), a = u.a + u.tur + side * .5, cv = u.T.ship ? .025 : u.T.plane ? 1 : .5;
    this.shots.push({ id: ++this.uid, kind: 'missile', x, y, z, vx: SM.cos(a) * g.v * cv, vy: u.air ? -.2 : u.T.ship ? 5.1 : u.T.aa ? 1.2 : 2.2, vls:!!u.T.ship, vz: SM.sin(a) * g.v * cv, g: 0, v: g.v, name: g.name, air: g.air || 1, tgt: t, tx: t.x, tz: t.z, dmg: g.dmg, splash: g.splash, team: u.team, by: u, life: g.life || 4.5, age: 0, agile: g.agile || 1, hard: g.hard || 1, loose: g.grip || 1, grip: 1 }); this.emit('launch', { u, x, y, z, missile: 1, k, side });
  }
  /** the plane throws burning flares behind it, the walking robot all round from its shoulders: most of the missiles that come for it go after them */
  decoy(u, free = false) {
    if (u.T.mast) { chaff(this,u,free); return; }
    // The player sees a missile from afar and may answer it from afar.
    const own = !!u.T.fighter && !!u.hand; if (own) u.relief = this.t + 4;
    u.flares--; u.flareT = this.t; const c = SM.cos(u.a), s = SM.sin(u.a), L = [], W = u.T.walk; if (W) for (let i = 0; i < FLARE.n; i++) { const a = u.a + (i % 2 ? 1 : -1) * (.45 + (i >> 1) * .62), v = 2 + this.rand() * .5, f = { id: ++this.uid, flare: 1, u, alive: true, air: 1, T: {}, team: u.team, vx: SM.cos(a) * v, vy: 1.35 + this.rand() * .5, vz: SM.sin(a) * v, g: 3.4, t: FLARE.life * (.8 + this.rand() * .4), wait: (i >> 1) * .05 }; this.port(f); L.push(f); }
    else for (let i = 0; i < FLARE.n; i++) { const o = i % 2 ? 1 : -1, w = (.7 + i * .16) * o; L.push({ id: ++this.uid, flare: 1, u, alive: true, air: 1, T: {}, team: u.team, x: u.x - c * .35, y: u.y - .06, z: u.z - s * .35, vx: u.vx * .45 - s * w, vy: u.vy * .3 - .25 - .1 * (i >> 1), vz: u.vz * .45 + c * w, t: FLARE.life * (.8 + this.rand() * .4), wait: (i >> 1) * .09 }); }
    this.flares.push(...L); for (const m of this.shots) if (m.kind === 'missile' && m.tgt === u && SM.hypot(m.x - u.x, m.y - u.y, m.z - u.z) < (own ? 28 : FLARE.all) && this.rand() < (own ? .48 + .48 * (m.hard || 1) : FLARE.fool * (m.hard || 1))) { m.tgt = W ? L.reduce((a, b) => (b.vx - a.vx) * (m.x - u.x) + (b.vz - a.vz) * (m.z - u.z) + (this.rand() - .5) * 2 > 0 ? b : a) : L[this.rand() * 4 | 0]; m.fooled = 1; if (u.T.fighter) u.evadedUntil=this.t+1.35; m.life = Math.min(m.life, 1.6); } this.emit('flares', { u, L });
  }
  /** where a flare that is not lit yet sits: at the tail of the plane, on the shoulder of the robot */
  port(f) { const u = f.u; if (f.g) { const l = SM.hypot(f.vx, f.vz) || 1; f.x = u.x + f.vx / l * .24; f.z = u.z + f.vz / l * .24; f.y = u.y + u.T.high * .86; } else { f.x = u.x - SM.cos(u.a) * .35; f.y = u.y - .06; f.z = u.z - SM.sin(u.a) * .35; } }
  fall(dt) { for (let i = this.flares.length - 1; i >= 0; i--) { const f = this.flares[i]; if (f.wait > 0 && f.u.alive) { f.wait -= dt; this.port(f); continue; } f.wait = 0; f.t -= dt; const q = SM.exp(-dt * 1.3); f.vx *= q; f.vz *= q; f.vy -= (f.g || 1.5) * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; if (f.t <= 0 || f.y < (f.g ? this.f.ground(f.x, f.z) + .03 : .05)) { f.alive = false; this.flares.splice(i, 1); } } }
  /** the heavy tank's own defence: true when this rocket was shot down in front of it */
  guard(s) {
    for (const e of this.veh) { if (!(e.aps > 0) || !e.alive || e.team === s.team || s.met === e.id) continue; const dx = e.x - s.x, dy = this.mid(e) - s.y, dz = e.z - s.z; if (dx * dx + dy * dy + dz * dz > (e.T.ship ? 4.8**2 : APS.r * APS.r) || dx * s.vx + dy * s.vy + dz * s.vz <= 0) continue;
      s.met = e.id; if (this.rand() > (e.T.ship ? (e.T.screen ? .5 : .4) * (s.hard ? .5 + .5 * s.hard : 1) : APS.catch)) continue; e.aps--;
      if (e.T.ship) this.queue.push({t:e.T.screen?1.1:1.5,f:()=>{ if (e.alive) e.aps++; }});
      if (s.asm && this.naval) this.naval.stopped[e.team]++;
      this.emit('aps', { u: e, x: s.x, y: s.y, z: s.z }); if (!e.T.ship) this.damage(e, s.dmg * APS.left, s.by, dx, dz, 'splash'); return true; } return false;
  }
  beam(u, dt) {
    const b = u.beam, g = u.T.gun; b.t -= dt; if (b.t <= 0 || !u.alive) { u.beam = null; return; }
    if (u.T.aa && !b.tgt.alive) { u.beam = null; return; }
    if (!b.tgt.alive && b.tgt.man && b.t > .08) {                          // a man falls at once: the beam goes on to the next one beside him
      const h = u.a + u.tur; let n = null, nd = 1.1; for (const e of this.men) if (e.alive && !e.hid && e.team !== u.team) { const d = SM.hypot(e.x - u.x, e.z - u.z), w = Math.abs(wrap(SM.atan2(e.z - u.z, e.x - u.x) - h)) + Math.abs(d - SM.hypot(b.tgt.x - u.x, b.tgt.z - u.z)) * .08; if (d < u.T.range[1] && w < nd && this.sees(u, e) && !this.warded(u, e)) { nd = w; n = e; } } if (n) b.tgt = u.tgt = n;
    }
    const a = u.a + u.tur, t = b.tgt, d0 = t.alive ? SM.hypot(t.x - u.x, t.z - u.z) : 8, p = t.alive ? SM.atan2(this.mid(t) - this.eye(u), d0) : u.gp, [x, y, z] = this.muzzle(u);
    const range = t.air ? u.T.up : u.T.range[1] * (1 + CREST.range * this.crest(u, t));
    const L = u.T.aa ? Math.min(13, range / Math.max(.1, SM.cos(p))) : 13, dx = SM.cos(a) * SM.cos(p), dy = SM.sin(p), dz = SM.sin(a) * SM.cos(p);
    let end = L, hit = null, n = null, ward = null; const h = this.f.hit(x, y, z, x + dx * L, y + dy * L, z + dz * L); if (h) { end = h.t * L; n = h; } if (this.shields.length) { const w = this.wall(u.team, x, y, z, x + dx * end, y + dy * end, z + dz * end); if (w) { end = w.t * end; n = null; ward = w.s; } }
    for (const e of this.units) { if (!e.alive || e === u || e.team === u.team) continue; const k = this.ray(e, x, y, z, dx, dy, dz, end, e.man ? .06 : 0); if (k != null) { end = k; hit = e; n = null; ward = null; } }
    b.x = x; b.y = y; b.z = z; b.ex = x + dx * end; b.ey = y + dy * end; b.ez = z + dz * end; b.hit = hit; b.n = n; b.dx = dx; b.dz = dz;
    if (ward) this.weaken(ward, g.dps * dt, b.ex, b.ey, b.ez, 1); if (hit) this.damage(hit, g.dps * dt * (hit.air && g.air || 1), u, dx, dz, 'beam');
  }
  // distance along a ray to a vehicle's body (three spheres along the hull), or null
  ray(e, x, y, z, dx, dy, dz, max, fat = 0) {
    const r = e.man ? (e.high < .15 ? .052 : .072) + fat : e.T.ram ? e.air ? .13 : .15 : e.T.plane ? (e.T.awacs?.5:.36) : e.air ? e.T.hit || e.T.size * .3 : e.T.walk ? .34 : e.T.size * .27, cy = this.mid(e), c = SM.cos(e.a), s = SM.sin(e.a); let best = null;
    if (e.T.walk) { for (const k of [.22, .5, .8]) { const ox = e.x - x, oy = e.y + e.T.high * k - y, oz = e.z - z, b = ox * dx + oy * dy + oz * dz, q = ox * ox + oy * oy + oz * oz - b * b; if (q > r * r) continue; const t = b - Math.sqrt(r * r - q); if (t >= 0 && t < max && (best == null || t < best)) best = t; } return best; }
    // The plane moved before the projectile. A round starting this tick
    // inside its hit volume has already struck, even if its entry is behind it.
    if (e.T.radar && (e.x-x)**2+(cy-y)**2+(e.z-z)**2<=r*r) return 0;
    for (const k of e.air || e.man ? [0] : [-1, 0, 1]) { const ox = e.x + c * e.len * k * 1.15 - x, oy = cy - y, oz = e.z + s * e.len * k * 1.15 - z, b = ox * dx + oy * dy + oz * dz, q = ox * ox + oy * oy + oz * oz - b * b; if (q > r * r) continue; const t = b - Math.sqrt(r * r - q); if (t >= 0 && t < max && (best == null || t < best)) best = t; }
    return best;
  }

  damage(e, dmg, by, dx, dz, kind) {
    if (e.T?.dodge && kind === 'round' && this.rand() < e.T.dodge) return;                  // small and fast: most of a burst goes past the rider
    if (!e.alive) return; if (by?.hand && by.team !== e.team) by.hand.hitAt = this.t; if (by?.T && by.team !== e.team && this.f.terrain && (AIMED.has(kind))) dmg *= 1 + CREST.dmg * this.crest(by, e); if ((by?.pow || 1) !== 1 && by.team !== e.team) dmg *= by.pow; if (e.man) { this.hurtMan(e, dmg, by, dx, dz, kind); return; } if (e.spotted > this.t && by && by.team !== e.team) dmg *= 1.18; let k = 1; if (e.T?.arm) { const l = SM.hypot(dx, dz) || 1, f = -(dx * SM.cos(e.a) + dz * SM.sin(e.a)) / l; k = f > .6 ? e.T.arm[0] : f < -.6 ? e.T.arm[2] : e.T.arm[1]; if (kind === 'splash' || kind === 'ram' && !by?.air || kind === 'grenade' || kind === 'orbital' || kind === 'fire') k = 1; if (kind === 'rail') k = Math.max(k, .9); }
    if(e.T.arm && (kind==='shell'||kind==='round'||kind==='missile'||kind==='rail') && (dx||dz)){
      const f=-(dx*SM.cos(e.a)+dz*SM.sin(e.a))/SM.hypot(dx,dz);
      impact(this,e,by,dx,dz,f);
    }
    e.repairing=false;
    e.hp -= dmg * k * HURT; e.hurt = this.hurtT = this.t; if (kind !== 'beam' && kind !== 'round' && kind !== 'orbital' && kind !== 'fire') { const l = SM.hypot(dx, dz) || 1, j = (kind === 'rail' ? Math.min(dmg, 55) : dmg) / 45 / (e.T.mass || .6); e.vx += dx / l * j; e.vz += dz / l * j; e.vp = (e.vp || 0) - j * 2.2 * (dx * SM.cos(e.a) + dz * SM.sin(e.a)) / l; e.vr = (e.vr || 0) + j * 2.2 * (-dx * SM.sin(e.a) + dz * SM.cos(e.a)) / l; }
    if (e.hp <= 0) this.kill(e, by, dx, dz, dmg);
  }
  /** who gets it: the operator for his drone; what it was worth is experience */
  credit(by, e) { if (by?.kills == null || by.team === e.team) return; const u = by.pilot?.q ? by.pilot : by; u.kills++; u.xp += e.T.cost || 0; }
  kill(e, by, dx, dz, dmg) {
    e.alive = false; e.hp = 0; e.beam = e.charge = null; this.credit(by, e); const l = SM.hypot(dx, dz) || 1;
    this.emit('kill', { u: e, by, dx: dx / l, dz: dz / l, dmg });
    if (e.T.ram) { this.queue.push({ t: .03, f: () => this.splash(e.x, this.mid(e), e.z, e.air ? .45 : .8, e.air ? 8 : 20, null, e.team, e) }); return; }
    if (!e.air && !e.T.ship) { const b = e.T.boom; this.f.block(e.x, e.z, .5 * e.T.size); this.queue.push({ t: .05, f: () => this.splash(e.x, e.y + .1, e.z, b ? b.r : .95 * e.T.size, b ? b.dmg : 11, null, e.team, e, b?.big) }); if (b?.big) for (let i = 0; i < 6; i++) this.queue.push({ t: .25 + i * .07, f: () => { const a = i * 1.05 + this.rand(), q = .25 + this.rand() * .95; this.ignite(e.x + SM.cos(a) * q, e.z + SM.sin(a) * q, null, e.team, e.zone ||= { x: e.x, z: e.z, r: 0, t: 0 }, 6); } }); }
  }
  /** how long a rocket has to fly to come over everything between here and there: as low as it can */
  rocketHeight(x,z) { return this.f.surface.domain ? this.f.ground(x,z) : 0; }
  arc(x, y, z, X, Z, T) { const Y=this.rocketHeight(X,Z); for (const k of [1, 1.25, 1.55, 1.9]) { const t = T * k, vy = (Y - y) / t + 2.6 * t; let free = true; for (let i = 1; i < 14 && free; i++) { const q = i / 14, s = q * t; free = this.f.solid(x + (X - x) * q, z + (Z - z) * q) + .08 < y + vy * s - 2.6 * s * s; } if (free) return t; } return T; }
  splash(x, y, z, R, dmg, by, team, skip, even) {
    const W = this.shields.length && !by?.air && !by?.arty && by?.bombs == null;       // a blast on one side of an enemy wall of light does nothing on the other
    for (const e of this.units) {
      if (!e.alive || e === skip) continue;
      const dx = e.x - x, dz = e.z - z, mid = this.mid(e);
      const dist = e.man && !this.solidCover ? SM.hypot(dx, dz) : SM.hypot(dx, mid - y, dz);
      // A near miss can suppress infantry beyond the lethal radius. Only
      // trace cover inside that envelope, from just above the impact point.
      const d = e.man ? dist : Math.max(0, dist - (e.T.hit || e.T.size * .3));
      if (d >= (e.man && !even ? (R * .85 + .1) * 2.6 : R)) continue;
      if (W && this.wall(team, x, y, z, e.x, mid, e.z)) continue;
      if (this.solidCover && !this.f.see(x, y + .05, z, e.x, mid, e.z)) continue;
      if (e.man) {
        if (even) this.wave(e, x, z, R, d);
        else this.blast(e, x, z, R, dmg, by, team, d);
      } else this.damage(e, dmg * (1 - d / R) * (by && e.team === team ? .25 : 1), by, dx, dz, 'splash');
    }
  }

  fly_shots(dt) {
    const S = this.shots;
    for (let i = S.length - 1; i >= 0; i--) {
      const s = S[i]; s.life -= dt;
      if (s.kind==='torpedo') {
        s.age+=dt;
        if (s.life<=0 || this.f.solid(s.x+s.vx*dt,s.z+s.vz*dt)<0) { S.splice(i,1); continue; }
      }
      if (s.sam) { if (steerSam(this,s,dt)) S.splice(i,1); continue; }
      if (s.down) { S.splice(i,1); continue; }
      if (s.asm) {
        steerAsm(this,s,dt);
        if (s.tgt?.chaff && SM.hypot(s.tgt.x-s.x,s.tgt.z-s.z)<.6) { this.emit('impact',{x:s.x,y:s.y,z:s.z,n:[0,1,0],kind:'missile',on:'air'}); S.splice(i,1); continue; }
      } else if (s.kind === 'missile' && !s.lost) {
        s.age += dt; const p = s.tgt; if (p?.flares > 0 && !p.hand && p.alive && this.t - p.flareT > FLARE.wait && SM.hypot(p.x - s.x, p.y - s.y, p.z - s.z) < FLARE.near) this.decoy(p);
        if (s.fooled && s.tgt.alive && SM.hypot(s.tgt.x - s.x, s.tgt.y - s.y, s.tgt.z - s.z) < .22) { this.emit('impact', { x: s.x, y: s.y, z: s.z, n: [0, 1, 0], kind: 'missile', on: 'air' }); S.splice(i, 1); continue; } if (s.tgt && s.tgt.alive) { s.tx = s.tgt.x; s.tz = s.tgt.z; s.ty = this.mid(s.tgt); } const dx = s.tx - s.x, dz = s.tz - s.z, dh = SM.hypot(dx, dz), climb = s.vls ? Math.min(dh*.35,s.age<.85 ? 2.48 : .31) : !s.tgt?.air && dh > 1.6 ? Math.min(1.3, dh * .3) : 0, dy = (s.ty ?? 0) + climb - s.y, l = SM.hypot(dx, dy, dz) || 1, k = s.vls && s.age<.34 ? 0 : Math.min(1, dt * (2 + s.age * 5) * (s.by?.T?.fighter ? 1.5 * s.agile : 1)), v = Math.min(s.v, 1.6 + s.age * 9);
        const jet=s.by?.T?.fighter && s.tgt?.T?.fighter;
        // Full thrust wears the seeker's hold down, a hard turn much faster.
        // For a pilot at the stick a held hard turn is enough if begun in time.
        const bank=jet ? Math.min(1,Math.abs(s.tgt.roll)/.85) : 0;
        if (jet && l<34) s.grip-=dt*s.loose*(s.tgt.hand ? .52*bank*bank+(s.tgt.boosting ? .1+.4*bank : 0) : s.tgt.boosting ? .27+.62*bank : 0);
        if (jet && (s.grip<=0 || s.age>.45 && l>.36 && l<3.6 && dx*s.vx+dy*s.vy+dz*s.vz<0)) {
          // An overshoot is final. Keep flying the last heading for the
          // visible pass, with normal collisions, instead of flipping around.
          s.tgt.evadedUntil=this.t+1.35; s.tgt.relief=this.t+4;
          s.tgt=null; s.lost=true; s.life=Math.min(s.life,.85);
        } else {
          // Fast targets can outrun the final steering correction. Actual
          // speed matters, including after the player lets go of boost.
          const response=jet && l<4 ? Math.min(k,dt*Math.max(1.2,12*s.agile*(2-s.tgt.v/s.tgt.T.speed))) : k;
          s.vx+=(dx/l*v-s.vx)*response;
          s.vy+=(dy/l*v-s.vy)*response;
          s.vz+=(dz/l*v-s.vz)*response;
        }
      } else s.vy -= s.g * dt * (s.age === 0 ? .5 : 1);
      if (s.kind === 'plasma' || s.kind === 'lob' || s.kind === 'mortar' || s.kind === 'grenade' || s.fire) s.age += dt;
      if ((s.kind === 'missile' || s.kind === 'rocket') && this.guard(s)) { S.splice(i, 1); continue; }
      if (this.shields.length && !s.by?.air && !s.by?.arty && !s.jet && s.kind !== 'bomb') { const w = this.wall(s.team, s.x, s.y, s.z, s.x + s.vx * dt, s.y + s.vy * dt, s.z + s.vz * dt); if (w) { this.weaken(w.s, s.small ? s.dmg * .3 : s.dmg + (s.area || 0), w.x, w.y, w.z, s.kind === 'round', s.kind); S.splice(i, 1); continue; } }
      const L = SM.hypot(s.vx, s.vy, s.vz) * dt, dx = s.vx * dt / L, dy = s.vy * dt / L, dz = s.vz * dt / L; let end = L, hit = null;
      for (const e of this.near ? this.near(s.x, s.z, s.x + dx * L, s.z + dz * L) : this.units) { if (!e.alive || e === s.by || s.kind==='torpedo' && !e.T.ship || (e.team === s.team && s.kind !== 'shell')) continue; if (e.team === s.team && SM.hypot(e.x - s.by.x, e.z - s.by.z) < 1.2) continue; const k = this.ray(e, s.x, s.y, s.z, dx, dy, dz, end); if (k != null) { end = k; hit = e; } }
      let jet = null; if (s.kind === 'round') for (const j of this.jets) if (j.alive && j.team !== s.team && SM.hypot(j.x - s.x, j.y - s.y, j.z - s.z) < (j.carrier ? .31 : .9)) jet = j;
      const h = hit && !this.solidCover ? null : this.f.hit(s.x, s.y, s.z, s.x + dx * end, s.y + dy * end, s.z + dz * end);
      if(this.feints?.length)reveal(this,s,dx,dy,dz,h?SM.hypot(h.x-s.x,h.y-s.y,h.z-s.z):end);
      if (h) hit = null;
      if (jet) { jet.hp -= s.mg ? s.jetDmg : s.dmg * s.air; if (jet.hp <= 0) { jet.alive = false; jet.fall = 1; this.emit('jetdown', { jet }); } this.emit('impact', { x: s.x, y: s.y, z: s.z, n: [0, 1, 0], kind: 'round', on: 'unit' }); S.splice(i, 1); continue; }
      if (hit || h) {
        const x = hit ? s.x + dx * end : h.x, y = hit ? s.y + dy * end : h.y, z = hit ? s.z + dz * end : h.z;
        if (hit && s.kind === 'shell' && hit.T.arm) {                       // a glancing hit on thick front armour can bounce off
          const f = -(dx * SM.cos(hit.a) + dz * SM.sin(hit.a)); if (hit.T.arm[0] < .6 && f > .35 && f < .86 && this.rand() < .3) { this.emit('ricochet', { x, y, z, dx, dz, u: hit }); const a = SM.atan2(dz, dx) + (this.rand() < .5 ? -1 : 1) * (.7 + this.rand() * .5); Object.assign(s, { x, y, z, vx: SM.cos(a) * 9, vy: 2.5 + this.rand() * 2, vz: SM.sin(a) * 9, by: hit, life: 1.4, dmg: s.dmg * .3 }); continue; }
        }
        if (s.fire) {                                                       // the rocket only lets the mixture out: it hangs, is drawn together, and goes off
          const q = hit; this.queue.push({ t: FIRE.mist, f: () => { if (q) this.damage(q, s.dmg, s.by, dx, dz, s.kind); this.splash(x, y, z, s.splash * 1.25, s.dmg * .4, s.by, s.team, q); this.ignite(x, z, s.by, s.team, s.fire); } });
          this.emit('impact', { fire: true, x, y, z, n: hit ? [-dx, .3, -dz] : h.n, wall: h?.wall, kind: s.kind, on: hit ? 'unit' : 'table', u: hit, dx, dy, dz }); S.splice(i, 1); continue;
        }
        if (hit && s.name) { hit.struck = { name: s.name, t: this.t }; if (s.asm && this.naval) this.naval.hit[s.team]++; }
        if (hit) this.damage(hit, (s.mg && (hit.man || hit.T.soft) ? (hit.man ? s.man : 3.6 * s.dmg / MG.dmg) : hit.man && s.hv ? s.dmg * 3 : !hit.man && s.small ? s.dmg * (hit.T.soft ? 1 : hit.air ? .3 : .06) : s.dmg) * (hit.air && s.air ? hit.T.plane && s.plane || s.air : 1), s.by, dx, dz, s.kind);
        if (s.kind === 'plasma') { this.splash(x, y, z, s.splash, s.area, s.by, s.team, hit); this.emit('plasmaburst', { x, y, z, r: s.splash, team: s.team, u: hit }); S.splice(i, 1); continue; }
        if (s.splash) this.splash(x, y, z, s.splash * 1.25, s.dmg * (s.kind === 'missile' || s.kind === 'lob' || s.kind === 'mortar' ? .55 : .4), s.by, s.team, hit);
        this.emit('impact', { small: s.small, x, y, z, n: hit ? [-dx, .3, -dz] : h.n, wall: h?.wall, kind: s.kind, big: s.big, on: hit ? 'unit' : 'table', u: hit, dx, dy, dz }); S.splice(i, 1); continue;
      }
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (s.life <= 0 || s.y < -4) { if (s.kind === 'plasma') { this.splash(s.x, s.y, s.z, s.splash, s.area, s.by, s.team, null); this.emit('plasmaburst', { x: s.x, y: s.y, z: s.z, r: s.splash, team: s.team }); } if (s.kind === 'missile') this.emit('impact', { x: s.x, y: s.y, z: s.z, n: [0, 1, 0], kind: 'missile', on: 'air' }); S.splice(i, 1); }
    }
  }

  fly_jets(dt) {
    for (let i = this.jets.length - 1; i >= 0; i--) {
      const j = this.jets[i]; if (j.fall) { j.vy = (j.vy || 0) - 3.2 * dt; j.y += j.vy * dt; j.x += j.dx * (j.speed ?? JET.speed) * .8 * dt; j.z += j.dz * (j.speed ?? JET.speed) * .8 * dt; j.bank += dt * 5; const s = this.f.solid(j.x, j.z); if (j.y < Math.max(0, s) + .15 && s > -1e3) { this.emit('jetcrash', { jet: j, x: j.x, y: s, z: j.z }); this.splash(j.x, s, j.z, j.carrier ? .69 : 1.7, j.carrier ? 9 : 60, null, -1); this.jets.splice(i, 1); } else if (j.y < -5) this.jets.splice(i, 1); continue; }
      if (j.carrier) { if (flyWing(this,j,dt)) this.jets.splice(i,1); continue; }
      j.s += JET.speed * dt; j.x += j.dx * JET.speed * dt; j.z += j.dz * JET.speed * dt;
      const h = clamp(Math.abs(j.s) / 12, 0, 1); j.y = JET.alt + h * h * 2.6; j.pitch = j.s < 0 ? -.13 * h : .3 * h; j.bank += ((j.s > 1 ? .9 : 0) - j.bank) * Math.min(1, dt * 1.6);
      if (j.s > -9.5 && j.s < -3.5) { j.fired += dt * 26; while (j.fired >= 1) { j.fired--; const lead = 5.2 + (this.rand() - .5) * .9, off = (this.rand() - .5) * .55, x = j.x + j.dx * lead - j.dz * off, z = j.z + j.dz * lead + j.dx * off, y0 = j.y - .15, L = SM.hypot(x - j.x, y0, z - j.z), v = 26; this.shots.push({ id: ++this.uid, kind: 'round', jet: 1, x: j.x + j.dx * .9, y: y0, z: j.z + j.dz * .9, vx: (x - j.x) / L * v + j.dx * 4, vy: -y0 / L * v, vz: (z - j.z) / L * v + j.dz * 4, g: 0, dmg: 5.5, air: 1, splash: .3, team: j.team, by: j, life: 1.2 }); this.emit('jetgun', { jet: j }); } }
      if (j.s > -5.5 && j.bombs === 0 || j.s > -4.1 && j.bombs === 1) { const k = j.bombs++, off = k ? .5 : -.5, tx = j.tx + j.dx * (k ? .7 : -.7) - j.dz * off, tz = j.tz + j.dz * (k ? .7 : -.7) + j.dx * off, T = .62; this.shots.push({ id: ++this.uid, kind: 'bomb', x: j.x - j.dz * off * .5, y: j.y - .25, z: j.z + j.dx * off * .5, vx: (tx - j.x) / T, vz: (tz - j.z) / T, vy: -(j.y - .25) / T + .5 * G * T, g: G, dmg: 46, splash: 1.15, big: 1, team: j.team, by: j, life: 3 }); this.emit('drop', { jet: j }); }
      if (j.s > 30) this.jets.splice(i, 1);
    }
  }
}
