import {startOperation} from './operations.js';
import { infantry, crewRole } from './infantry.js';
// Soldiers in squads of five. The squad decides together: whom to fight, where to go, who runs while the others cover. Every man then acts for himself: his own place,
// his own target, his own rhythm of aiming, firing, ducking and reloading. When men fall the rest carry on, pick up the rocket tube, or join another squad.
import { targetInSight } from './control.js';
import * as SM from './same.js'; import { Battle, TYPES, SHIELD, bonus, short } from './battle.js';

const wrap = a => { a %= 6.283185307; return a > Math.PI ? a - 6.283185307 : a < -Math.PI ? a + 6.283185307 : a; }, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const LOFT = [1, 1.35, 1.8, 2.5];      // how much higher a mortar bomb may go when something is in its way
const GAIT = [1, 1.08, .92, .6];      // open ground, road, undergrowth, ford
export const MAN = { size: .34, hp: 9, speed: .84, squad: 5, range: 5.2, burst: { dmg: 3, n: 3, gap: .085, v: 21, spread: .05 }, rocket: { dmg: 56, splash: .3, v: 6.8, min: 1.2, max: 6.2, reload: 5.2 }, gren: { dmg: 74, splash: .42, range: 1.45, reload: 3, n: 2, take: .42, dash: 3.3, mates: 3, light: .55 }, crawl: .3, mortar: { dmg: 36, splash: 1.05, reload: 2.7, min: 1.9, max: 7.5, near: 2.5, high: [4.2, .45], time: [1.75, .05] }, sam: { dmg: 21, air: 3.6, splash: .4, reload: 5.6, max: 11.5, v: 9.5 }, snipe: { dmg: 60, reload: 5.4, aim: 1.3, max: 13, near: 2.6, v: 72, spread: .014 } };
TYPES.soldier = { name: 'Soldier', man: true, cost: 1, size: MAN.size, wide: .3, hp: MAN.hp, speed: MAN.speed, turn: 9, mass: .05, arm: [1, 1, 1], slew: 9, range: [1.4, MAN.range], gun: { kind: 'round' } };
const STAND = MAN.size, KNEEL = MAN.size * .74, DUCK = MAN.size * .56, FLAT = MAN.size * .2, LAY = MAN.size * .27, GC = .5;
const WEDGE = [[0, 0], [-.26, -.27], [-.26, .27], [-.52, -.5], [-.52, .5]];

import {obscured} from './diversion.js';
export class SquadBattle extends Battle {
  /** men: how many soldiers on each side; pilots: how many drone operators, mortars, sams, snipers: how many men with a mortar, with an anti-aircraft missile, with a long rifle besides (many of them stand in fours) */
  constructor(field, o) {
    const po = o.pilots || [0, 0], pl = [0, 1].map(t => (po[t] || 0) + (o.mortars?.[t] || 0) + (o.sams?.[t] || 0) + (o.snipers?.[t] || 0)), n = (o.men || [0, 0]).map(m => Math.ceil(m / MAN.squad)), v = o.army || [[], []], per = pl.map(k => clamp(Math.ceil(k / 4), 1, 4)), count = Math.max(...[0, 1].map(t => n[t] + v[t].length + Math.ceil(pl[t] / per[t]))); super(field, { ...o, army: v, count });
    const b = field.bounds; this.hx = b.minx - 1; this.hz = b.minz - 1; this.hw = Math.ceil((b.maxx - b.minx + 2) / GC); this.hd = Math.ceil((b.maxz - b.minz + 2) / GC); this.head = new Int32Array(this.hw * this.hd); this.next = new Int32Array(0); this.cand = [];
    this.squads = []; const spots = field.spawns(count, o.viewer), mid = s => s.reduce((a, q) => [a[0] + q[0] / s.length, a[1] + q[1] / s.length], [0, 0]);
    [0, 1].forEach(team => {
      const [ox, oz] = mid(spots[1 - team]), [mx, mz] = mid(spots[team]), a = SM.atan2(oz - mz, ox - mx), sp = [...spots[team]].sort((p, q) => SM.hypot(p[0] - ox, p[1] - oz) - SM.hypot(q[0] - ox, q[1] - oz)); let left = (o.men || [0, 0])[team];
      for (let i = 0; i < n[team]; i++) {
        const k = i + v[team].length, s = sp[k % sp.length], w = (k / sp.length | 0) * .45, q = { id: ++this.qid, team, men: [], x: s[0], z: s[1], st: 'wait', until: 0, think: .1 + this.rand() * .5, tgt: null, goal: null, path: null, phase: 0, swap: 0, hot: -9, order: null, late: this.rand() * 1.6 }; this.squads.push(q);
        for (let j = 0; j < MAN.squad && left > 0; j++, left--) { const [f, r] = WEDGE[j], x = s[0] + w + SM.cos(a) * f - SM.sin(a) * r, z = s[1] + w + SM.sin(a) * f + SM.cos(a) * r, p = field.open(x, z, .05) ? [x, z] : field.nearestOpen(x, z, .05, 2) || s; this.enlist(this.add('soldier', team, p[0], p[1], a), q, j); }
      }
      for (let i = 0; i < pl[team]; i++) { const g = i / per[team] | 0, m = i % per[team], s0 = sp[(sp.length - 1 - g % sp.length + sp.length) % sp.length], w = (g / sp.length | 0) * .3, x0 = s0[0] + (m & 1) * .3 + w, z0 = s0[1] + (m >> 1) * .3 - w, s = !m && !w || field.open(x0, z0, .05) ? [x0, z0] : field.nearestOpen(x0, z0, .05, 2) || s0, q = { id: ++this.qid, team, men: [], x: s[0], z: s[1], st: 'wait', until: 0, think: .1 + this.rand() * .5, tgt: null, goal: null, path: null, phase: 0, swap: 0, hot: -9, order: null, late: this.rand() * .8, solo: true }; this.squads.push(q); const u = this.add('soldier', team, s[0], s[1], a); this.enlist(u, q, 0); u.gren = 0; if (i < (po[team] || 0)) { u.pilot = true; u.drone = 2; u.gren = MAN.gren.n; } else if (i >= pl[team] - (o.snipers?.[team] || 0)) { u.snipe = true; u.load = 1 + this.rand() * 2; u.slook = this.rand() * .5; u.prey = null; } else if (i >= (po[team] || 0) + (o.mortars?.[team] || 0)) { u.sam = true; u.load = .8 + this.rand() * 2; } else Object.assign(u, { mort: true, mm: 'mortar', set: 0, mload: 1.2 + this.rand() * 1.6, mlook: this.rand() * .4, mt: null }); }
    });
    const A = mid(spots[0]), B = mid(spots[1]), l = SM.hypot(B[0] - A[0], B[1] - A[1]) || 1; this.half = { x: (A[0] + B[0]) / 2, z: (A[1] + B[1]) / 2, dx: (B[0] - A[0]) / l, dz: (B[1] - A[1]) / l };      // the middle of the table and the way to the enemy
    const assigned=[{},{}];
    for(const q of this.squads){
      const role=crewRole(q.men[0]), n=assigned[q.team][role] || 0;
      assigned[q.team][role]=n+1;
      q.slot=o.crews?.[q.team]?.[role]?.[n];
    }
    this.hash(); this.enroll(0, o.vets || []); this.enroll(1, o.foeVets || []);
    this.nations = o.nations || ['', ''];
    for (const u of this.units) {
      u.nation = this.nations[u.team] || infantry[u.q?.slot]?.country || '';
    }
    if(o.operations)startOperation(this,o.mission,o.difficulty);
    this.homes = [0, 1].map(t => this.pieces(t).map(u => u.man ? [u.q.x, u.q.z] : [u.x, u.z]));
  }
  /** the units of a side as the army screen counts them: a squad and an operator are one unit each */
  roster(team) { return [...this.veh.filter(u => u.team === team && u.type !== 'fpv').map(u => ({ k: u.type, L: [u] })), ...this.squads.filter(q => q.team === team && q.crew).map(q => ({ k: q.slot || crewRole(q.crew[0]), L: q.crew }))]; }
  /** veterans { id, k, r } take the places of ordinary units of their kind: a little more armour, a little more harm */
  enroll(team, V) {
    for (const q of this.squads) q.crew ||= [...q.men]; const R = V.length ? this.roster(team) : [];
    for (const v of V) { const p = R.find(p => p.k === v.k && !p.vet); if (!p) continue; p.vet = v; for (const u of p.L) { u.vet = v.id; u.rank = v.r; u.pow = 1 + bonus(v.r); u.hp *= u.pow; u.max = u.hp; } }
  }
  /** after the fight: what every unit has done and whether it is still there */
  report(team) { return this.roster(team).filter(p=>!p.L[0].replacement).map(p => ({ k: p.k, id: p.L[0].vet ?? null, alive: p.L.some(u => u.alive), n: p.L.reduce((s, u) => s + u.kills, 0), xp: p.L.reduce((s, u) => s + u.xp, 0) })); }

  // ---- before the fight: the player puts his units where he wants them ----
  /** how far a place lies inside the half of a team */
  inside(x, z, team) { const h = this.half; return ((x - h.x) * h.dx + (z - h.z) * h.dz) * (team ? 1 : -1); }
  stands(u, x, z) { return this.f.open(x, z, Math.min(u.r + .06, .55)) && (u.pent || this.f.berth(x, z, this.girth(u.r))); }
  room(u, x, z) {
    const f = this.f, q = u.man ? u.q : null, size = u.T.size; if (this.inside(x, z, u.team) < (u.air ? .3 : .45)) return false; if (u.air) return f.solid(x, z) > -1e3; if (q ? !f.open(x, z, .1) : !this.stands(u, x, z)) return false;
    for (const v of this.veh) if (v !== u && v.team === u.team && !v.air && SM.hypot(v.x - x, v.z - z) < v.T.size * .5 + (q ? q.solo ? .16 : .42 : size * .5) + .04) return false;
    for (const s of this.squads) if (s !== q && s.team === u.team && SM.hypot(s.x - x, s.z - z) < (s.solo ? .2 : .42) + (q ? q.solo ? .1 : .3 : size * .5)) return false; return true;
  }
  /** set a unit down (a soldier brings his whole squad) as near to that place as there is room; true if it moved */
  put(u, x, z) {
    const h = this.half, k = this.inside(x, z, u.team) - .5; if (k < 0) { const g = u.team ? -1 : 1; x += h.dx * k * g; z += h.dz * k * g; } let at = this.room(u, x, z) ? [x, z] : null;
    for (let r = .15; r < 1.9 && !at; r += .15) { let bd = 1e9; for (let i = 0, n = 10 + r * 14 | 0; i < n; i++) { const a = i / n * 6.2832, X = x + SM.cos(a) * r, Z = z + SM.sin(a) * r, d = SM.hypot(X - u.x, Z - u.z); if (d < bd && this.room(u, X, Z)) { bd = d; at = [X, Z]; } } }
    if (!at) return false; this.setDown(u, at[0], at[1]); return true;
  }
  setDown(u, x, z) {
    if (!u.man) { u.x = x; u.z = z; if (u.air) { let top = 0; for (let i = 0; i < 9; i++) top = Math.max(top, this.f.solid(x + (i % 3 - 1) * .5, z + ((i / 3 | 0) - 1) * .5)); u.y = Math.max(u.T.alt0, top + .9); } else this.level(u, 1); return; }
    const q = u.q, a = u.a; q.x = x; q.z = z; for (const m of q.men) { const [f, r] = WEDGE[m.j], X = x + SM.cos(a) * f - SM.sin(a) * r, Z = z + SM.sin(a) * f + SM.cos(a) * r, p = this.f.open(X, Z, .05) ? [X, Z] : this.f.nearestOpen(X, Z, .05, 2) || [x, z]; m.x = m.sx = p[0]; m.z = m.sz = p[1]; m.y = this.f.ground(p[0], p[1]); }
  }
  /** the places a player has chosen, one for each of his pieces; the same on both phones, so everything is set down anew. An impossible place: where the computer had put it */
  lay(team, list) {
    const L = this.pieces(team); if (!Array.isArray(list) || list.length !== L.length) return; list.forEach((q, i) => { const u = L[i], x = short(q?.[0]), z = short(q?.[1]), ok = this.inside(x, z, team) > .25 && (u.air || u.man ? this.f.solid(x, z) > -1e3 : this.stands(u, x, z)); this.setDown(u, ...(ok ? [x, z] : this.homes[team][i])); });
  }
  /** what one side can pick up: vehicles, and one man for every squad */
  pieces(team) { return [...this.veh.filter(u => u.team === team), ...this.squads.filter(q => q.team === team && q.men.length).map(q => q.men[0])]; }
  enlist(u, q, j) {
    const r = this.rand; Object.assign(u, { q, j, y: this.f.foot(u.x, u.z), high: STAND, mode: 'ready', pace: .92 + r() * .16, lane: (j % 2 ? 1 : -1) * (j ? .12 + r() * .16 : 0), tall: r() < .3, nerve: r(), slot: null, hide: null, pi: 0, wait: r() * .4, look: r() * .4, foe: null, act: 0, bursts: 1 + r() * 3 | 0, up: true, cool: .5 + r() * 1.5, flat: 0, tube: j === 3, load: 2 + r() * 3, task: null, own: null, sx: u.x, sz: u.z, st: 0, flinch: 0, fast: 0, id2: u.id, low: 0, layOk: false, gren: MAN.gren.n, gload: .5 + r() * 1.5, th: null }); q.men.push(u);
  }

  // ---- who is near ----
  hash() {
    const M = this.men, H = this.head.fill(-1); if (this.next.length < M.length) this.next = new Int32Array(M.length);
    for (let i = 0; i < M.length; i++) { const u = M[i]; if (!u.alive) continue; const c = this.cell(u.x, u.z); this.next[i] = H[c]; H[c] = i; }
  }
  cell(x, z) { return clamp((z - this.hz) / GC | 0, 0, this.hd - 1) * this.hw + clamp((x - this.hx) / GC | 0, 0, this.hw - 1); }
  /** all vehicles, and the soldiers beside the way from a to b */
  near(ax, az, bx, bz, r = .16) {
    const L = this.cand; L.length = 0; for (const v of this.veh) L.push(v); const { hx, hz, hw, hd, head, next, men } = this;
    const i0 = clamp((Math.min(ax, bx) - r - hx) / GC | 0, 0, hw - 1), i1 = clamp((Math.max(ax, bx) + r - hx) / GC | 0, 0, hw - 1), j0 = clamp((Math.min(az, bz) - r - hz) / GC | 0, 0, hd - 1), j1 = clamp((Math.max(az, bz) + r - hz) / GC | 0, 0, hd - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (let k = head[j * hw + i]; k >= 0; k = next[k]) L.push(men[k]); return L;
  }
  nearMan(u, R) { const b = [null, null, null], D = [R, R, R]; for (const e of this.men) if (e.alive && !e.hid && e.team !== u.team) { const d = SM.hypot(e.x - u.x, e.z - u.z) - (e === u.mg.tgt ? .8 : 0); if (d < D[2]) { let k = 2; while (k && D[k - 1] > d) { D[k] = D[k - 1]; b[k] = b[k - 1]; k--; } D[k] = d; b[k] = e; } } for (const e of b) if (e && !obscured(this,u,e) && this.f.see(u.x, u.y + .55 * u.T.size, u.z, e.x, this.mid(e), e.z) && !this.shut(u.team, u.x, u.y + .55 * u.T.size, u.z, e)) return e; return null; }
  /** a wall of light has gone up: the enemy's squads think again */
  warned(team) { for (const q of this.squads) if (q.team !== team && !q.gone && !q.order) { q.st = 'wait'; q.re = 0; q.think = Math.min(q.think, .1 + this.rand() * .5); } }

  // ---- one step of all soldiers ----
  soldiers(dt) {
    if (!this.men.length) return; this.hash(); this.routes = 0; if (!this.over) for (const q of this.squads) { if (q.gone) continue; if ((q.swap -= dt) <= 0) { q.swap = 1.3 + this.rand() * 1.1; q.phase ^= 1; } if ((q.think -= dt) <= 0) { q.think = (.4 + this.rand() * .35) * (this.wit(q.team) ? 1 : 2.4); this.lead(q); } }
    for (const u of this.men) if (u.alive) this.man(u, dt);
  }

  // ---- the squad ----
  lead(q) {
    const L = q.men = q.men.filter(u => u.alive); if (!L.length) { q.gone = true; return; } let x = 0, z = 0; for (const u of L) { x += u.x; z += u.z; } q.x = x / L.length; q.z = z / L.length; const push = this.push = Math.max(this.dull, clamp((this.t - this.fresh) / 100, 0, 1));
    if (this.t < q.late) return;
    // two left: they run over to the nearest squad with room
    if (q.solo && !L[0].mort && !L[0].drone && !L[0].flying?.alive && !(L[0].sam && this.planes(q.team)) && !(L[0].snipe && (this.hunted(q.team) || this.last(q.team)))) { q.solo = false; L[0].snipe = L[0].prey = null; } if (L.length <= 2 && !q.order && !q.solo) { let b = null, bd = 9; for (const s of this.squads) if (s !== q && !s.gone && !s.solo && s.team === q.team && s.men.length && s.men.filter(u => u.alive).length + L.length <= MAN.squad) { const d = SM.hypot(s.x - q.x, s.z - q.z); if (d < bd) { bd = d; b = s; } } if (b) { for (const u of L) { u.q = b; b.men.push(u); u.slot = null; u.hide = null; u.own = null; u.pi = 0; u.tube &&= !b.men.some(m => m !== u && m.alive && m.tube); } this.places(b); q.men = []; q.gone = true; return; } }
    // whom to fight: near ones first, and not all squads the same one
    if (q.hunt && !(q.hunt.men ? q.hunt.crew : [q.hunt]).some(u => u.alive)) { q.hunt = null; q.re = 0; } if (q.hunt?.gone) q.hunt = q.hunt.crew.find(u => u.alive).q; if (q.hunt && q.tgt !== q.hunt) q.tgt = q.hunt; const T = q.tgt, dead = !T || (T.man === undefined && T.men ? T.gone || !T.men.some(u => u.alive && (!u.hid || q.hunt)) : !T.alive); if (!q.hunt && (dead || this.t > (q.re || 0))) {
      q.re = this.t + 4 + this.rand() * 3; let b = null, bs = 1e9; const busy = e => this.squads.reduce((s, o) => s + (o !== q && !o.gone && o.team === q.team && o.tgt === e ? 1 : 0), 0);
      const men = L[0].snipe; if (!men) for (const e of this.veh) if (e.alive && !e.air && e.team !== q.team) { const s = SM.hypot(e.x - q.x, e.z - q.z) + busy(e) * .8 + (this.cut(q.team, q.x, q.z, e.x, e.z) ? 3 : 0) - (e === T ? 1.5 : 0) - (1 - e.hp / e.max) * 2; if (s < bs) { bs = s; b = e; } }
      for (const e of this.squads) if (!e.gone && e.team !== q.team && e.men.length && !e.men.every(u => u.hid || !u.alive)) { const s = SM.hypot(e.x - q.x, e.z - q.z) + busy(e) * 1.1 + (this.cut(q.team, q.x, q.z, e.x, e.z) ? 3 : 0) - (e === T ? 1.2 : 0) - (men && e.solo ? 4 : 0); if (s < bs) { bs = s; b = e; } }
      if (!b) for (const e of this.veh) if (e.alive && e.team !== q.team) b = e; if (b !== T) q.tgt = b;
      // one squad in three goes right up to the tank with grenades, once others keep it busy
      q.storm = !!b && !b.men && !b.air && !b.T.ram && !q.solo && busy(b) > 0 && L.some(u => u.gren > 0) && this.rand() < .24 + .4 * push;
    }
    if (q.hunt) q.storm = !q.hunt.men && !q.hunt.air && L.some(u => u.gren > 0); if (!q.tgt && !q.order) { this.sweep(q, L); return; } const see = L.filter(u => this.t - (u.saw ?? -9) < 1.6).length; if (see) q.hot = this.t;
    // on the advance: down where they are as long as somebody is in sight, then on
    if (q.order?.adv && q.order.set) { if (see && q.tgt) { if (!q.order.fight) { q.order.fight = 1; this.post(q, [q.x, q.z]); } q.until = this.t + 3; } else if (q.order.fight && this.t > q.until) { q.order.fight = 0; q.order.set = false; } if (q.order.fight && q.st !== 'move') return; }
    if (q.order?.stay && q.st === 'post') { q.until = this.t + 9; return; }
    if (q.order) { if (!q.order.set) { if (!this.turn(q)) return; q.order.set = true; this.post(q, [q.order.x, q.order.z]); } if (q.st === 'post' && this.t > q.until + 6) q.order = null; if (q.st !== 'move') return; }
    if (q.st === 'move' && L[0].mort && !q.order && this.f.manCover[this.f.idx(q.x, q.z)] < .7) { const e = this.aimAt(q); if (e && this.throwable(q.team, q.x, q.z, e) && !this.units.some(v => v.alive && !v.air && v.team !== q.team && SM.hypot(v.x - q.x, v.z - q.z) < 10 && this.f.see(v.x, this.eye(v), v.z, q.x, this.f.ground(q.x, q.z) + KNEEL, q.z))) q.until = 0; }
    if (q.st === 'move' && q.solo && L[0].snipe && !q.order && !q.hunt && this.t > (q.free || 0) && this.liesHere(q, L[0])) { q.st = 'post'; q.until = this.t + 13 + this.rand() * 9; q.blind = 0; q.path = []; L[0].slot = [L[0].x, L[0].z]; L[0].hide = null; return; }
    if (q.st === 'move') { const in_ = L.filter(u => u.slot && SM.hypot(u.x - u.slot[0], u.z - u.slot[1]) < .3).length; if (in_ >= Math.ceil(L.length * .7) || this.t > q.until) { q.st = 'post'; q.until = this.t + (L[0].mort || L[0].snipe ? 13 + this.rand() * 9 : (5 + this.rand() * 6) * (1 - .6 * push)); q.blind = 0; } return; }
    const tank = this.veh.some(v => v.alive && !v.air && v.team !== q.team && SM.hypot(v.x - q.x, v.z - q.z) < (L[0].hid ? 1.3 : 2.1)) && !L.some(u => u.gren > 0); if (q.hunt ? !this.inReach(q, L) : !see) q.blind = (q.blind || 0) + 1; else q.blind = 0;
    if (L[0].hid && !q.hop && !tank && !q.hunt && !this.hunted(q.team)) return;      // nobody his rifle is any good against: he stays hidden
    if ((L[0].mort || L[0].snipe) && q.st === 'post' && !tank && this.t < q.until && (L[0].mt || L[0].prey || q.blind < (L[0].snipe ? 9 : 2))) return;      // the man with the mortar has somebody in reach: he stays where he is; nobody: he goes nearer
    if (q.st === 'wait' || this.t > q.until || q.blind > 2 || tank) { if (!this.turn(q)) return; this.post(q, this.choose(q, tank)); }
  }
  /** the enemy the player has chosen: does one of them see him from where he can hit him? */
  inReach(q, L) { const e = this.aimAt(q), y = this.mid(e) + .04; return L.some(u => u.mt || u.prey || SM.hypot(e.x - u.x, e.z - u.z) < (u.snipe ? MAN.snipe.max : MAN.range) && this.f.see(u.x, u.y + STAND * .9, u.z, e.x, y, e.z)); }
  /** not right beside the own flamethrower: when it is hit, everything round it dies */
  beside(team, x, z) { let s = 0; for (const v of this.veh) if (v.alive && v.team === team && v.T.boom?.big) { const g = v.path && v.goal || [v.x, v.z]; s += Math.max(0, 3.4 - SM.hypot(g[0] - x, g[1] - z)) * 1.7; } return s; }
  /** a hiding place for the drone operator and the man with the mortar: out of everybody's sight, at middle distance */
  hideout(q) {
    const mo = q.men[0]?.mort, at = mo && q.tgt ? this.aimAt(q) : null, lo = 4.2, hi = mo ? 6.4 : 6.5, f = this.f, E = this.units.filter(e => e.alive && e.team !== q.team && !e.air); let best = null, bs = -1e9; for (let k = 0; k < 30; k++) {
      const a = this.rand() * 6.283, r = Math.sqrt(this.rand()) * 4, x = q.x + SM.cos(a) * r, z = q.z + SM.sin(a) * r; if (!f.open(x, z, .1)) continue; const y = f.foot(x, z); let near = 99, seen = 0; if (q.hunt && at) near = SM.hypot(at.x - x, at.z - z); for (const e of E) { const d = SM.hypot(e.x - x, e.z - z); if (d < near) near = d; if (d < 9 && seen < 4 && f.see(e.x, this.eye(e), e.z, x, y + KNEEL, z)) seen++; }
      const c = f.manCover[f.idx(x, z)], s = -Math.abs(clamp(near, lo, hi) - near) * 1.6 - seen * (mo ? 2.4 : 1.8) + (c < .6 ? 2 : 0) - r * .25 + (at ? this.throwable(q.team, x, z, at) ? 4 : -3 - Math.max(0, SM.hypot(at.x - x, at.z - z) - 6.5) * 1.6 : 0) - this.beside(q.team, x, z); if (s > bs) { bs = s; best = [x, z]; } } return best || [q.x, q.z];
  }
  // ---- the sniper ----
  hunted(team) { return this.men.some(e => e.alive && e.team !== team); }
  /** only snipers are left on this side */
  last(team) { return !this.units.some(v => v.alive && v.team === team && !v.snipe && !v.T.jam && !v.T.ram); }
  /** on his way: the enemy is near enough or already in his sight, so he lies down here instead of running into their arms */
  liesHere(q, u) { let d = 99, m = null; for (const e of this.units) if (e.alive && !e.air && !e.hid && e.team !== q.team) { const w = SM.hypot(e.x - u.x, e.z - u.z); if (w < d) { d = w; m = e; } } if (d > 11 || d < 3.2) return false; return d < 7.5 || this.f.see(u.x, u.y + LAY * .9, u.z, m.x, this.mid(m) + .02, m.z); }
  /** he lies still under his net: after a moment nobody sees him any more, unless somebody comes very near. A shot gives him away for a while, and he runs to another place */
  veil(u, dt) {
    const q = u.q; u.lain = !this.over && u.v < .07 && u.flat <= 0 && !u.th && (u.mode === 'prone' || u.mode === 'kneel') ? (u.lain || 0) + dt : 0;
    if ((u.vlook = (u.vlook || 0) - dt) <= 0) { u.vlook = .2; const R = this.keen(1 - u.team); for (const e of this.units) if (e.alive && (!e.air || this.combing?.[e.team]) && e.team !== u.team && SM.hypot(e.x - u.x, e.z - u.z) < R * (e.T.plane ? 1.7 : 1)) { if (u.hid) { q.hop = 1; q.until = 0; q.think = 0; u.low = 0; } u.shown = this.t + 2.5; break; } }
    u.hid = u.lain > .7 && this.t > (u.shown || 0);
  }
  /** nobody in sight, but somebody must be there: they search the table, piece by piece. A sniper lies down for a while at every place */
  sweep(q, L) {
    if (q.st === 'move') { const in_ = L.filter(u => u.slot && SM.hypot(u.x - u.slot[0], u.z - u.slot[1]) < .3).length; if (in_ < Math.ceil(L.length * .6) && this.t < q.until) return; q.st = 'post'; q.until = this.t + (L[0].snipe ? 4 + this.rand() * 3 : .4 + this.rand() * .6); return; }
    if (this.t < q.until && q.st === 'post' || !this.turn(q)) return; const p = this.unseen(q.team, q.x, q.z, .15); if (p) this.post(q, p);
  }
  /** a place far from the enemy with a long free line to the men he is after, best of all lying down; few of the others see it */
  perch(q) {
    const hop = q.hop, at = this.aimAt(q), f = this.f, E = this.units.filter(e => e.alive && e.team !== q.team && !e.air && !e.hid), D = SM.hypot(at.x - q.x, at.z - q.z), lean = D > 11 ? (D - 9.5) / D : D < 6 ? -.35 : 0; let best = null, bs = -1e9; for (let k = 0; k < 34; k++) {
      const a = this.rand() * 6.283, r = Math.sqrt(this.rand()) * 4.4, x = q.x + (at.x - q.x) * lean + SM.cos(a) * r, z = q.z + (at.z - q.z) * lean + SM.sin(a) * r; if (!f.open(x, z, .1) || hop && SM.hypot(x - q.x, z - q.z) < 1.5) continue; const y = f.foot(x, z), d = SM.hypot(at.x - x, at.z - z), Y = this.mid(at) + .03; let near = 99, seen = 0; for (const e of E) { const w = SM.hypot(e.x - x, e.z - z); if (w < near) near = w; if (w < 9 && seen < 4 && f.see(e.x, this.eye(e), e.z, x, y + LAY, z)) seen++; }
      const c = f.manCover[f.idx(x, z)], s = -Math.abs(clamp(d, 7, 10.5) - d) * .8 - Math.max(0, 5.5 - near) * 1.5 - seen * (hop ? 1.5 : .9) - r * .2 + (c < .6 ? 1.4 : 0) + (d < MAN.snipe.max ? f.see(x, y + LAY * .9, z, at.x, Y, at.z) ? 5.5 : f.see(x, y + KNEEL * .88, z, at.x, Y, at.z) ? 4 : 0 : 0) - this.beside(q.team, x, z); if (s > bs) { bs = s; best = [x, z]; } } return best || [q.x, q.z];
  }
  /** he waits lying or kneeling, takes aim for a while and fires one round; the men with the special weapons first. Somebody comes near: he fights like the others. False: nobody in sight */
  sniper(u, dt) {
    const M = MAN.snipe, r = this.rand, f = this.f, e = u.foe; if (e?.alive && this.t - u.saw < .8 && SM.hypot(e.x - u.x, e.z - u.z) < (u.hid ? 1.2 : M.near)) { u.prey = null; return false; }
    if (!u.hand && ((u.slook -= dt) <= 0 || u.prey && !u.prey.alive)) {
      u.slook = .45 + r() * .3; const L = [], H = u.q.hunt?.men ? u.q.hunt : null; for (const m of H ? H.men : this.men) { if (!m.alive || m.team === u.team || m.hid) continue; const d = SM.hypot(m.x - u.x, m.z - u.z); if (d < M.max && d > .8) L.push([d * .3 - (m.mort || m.sam || m.pilot || m.snipe ? 6 : m.tube ? 2 : 0) + (m.v || 0) * 1.5 + (m.flat > 0 ? 1 : 0) - (m === u.prey ? 2.5 : 0) + m.id * 1e-4, m]); } L.sort((a, b) => a[0] - b[0]); const was = u.prey; u.prey = null;
      for (let i = 0; i < L.length && i < 7; i++) { const m = L[i][1], y = this.mid(m) + .02; if (this.shut(u.team, u.x, u.y + KNEEL * .88, u.z, m)) continue; const lie = f.see(u.x, u.y + LAY * .9, u.z, m.x, y, m.z); if (!lie && !f.see(u.x, u.y + KNEEL * .88, u.z, m.x, y, m.z)) continue; u.prey = m; u.lie = lie; break; } if (u.prey !== was) u.sure = 0;
    }
    if(u.prey && obscured(this,u,u.prey))u.prey=null;
    const t = u.prey; if (!t) { u.lie = true; return !(e?.alive && this.t - u.saw < .8 && !u.hid && this.t < (u.shown || 0)); } const d = SM.hypot(t.x - u.x, t.z - u.z), T = d / M.v; u.face = SM.atan2(t.z + t.vz * T - u.z, t.x + t.vx * T - u.x); const off = Math.abs(wrap(u.face - u.a)); u.sure = off < .05 ? (u.sure || 0) + dt : Math.max(0, (u.sure || 0) - dt); if (u.load > 0 || u.sure < M.aim * (.8 + .5 * u.nerve) || Math.abs(u.high - (u.lie ? LAY : KNEEL)) > .03) return true;
    const s = () => (r() + r() + r() - 1.5) * 1.3 * M.spread, h = u.high * .84, a = u.face + s(), p = SM.atan2(this.mid(t) - u.y - h, d) + s(), l = MAN.size * .8; u.load = M.reload * (.85 + r() * .35); u.sure = 0; u.shown = this.t + 3; u.low = 0; u.q.hop = 1; u.q.until = 0; u.q.think = .22; const S = this.map_(1 - u.team); for (let k = 0; k < S.A.length; k++) if (SM.hypot(S.x(k) - u.x, S.z(k) - u.z) < 2.6) S.A[k] = this.t - 45; this.shots.push({ id: 0, kind: 'round', small: 1, snipe: 1, x: u.x + SM.cos(a) * l, y: u.y + h, z: u.z + SM.sin(a) * l, vx: SM.cos(a) * SM.cos(p) * M.v, vy: SM.sin(p) * M.v, vz: SM.sin(a) * SM.cos(p) * M.v, g: 0, dmg: M.dmg, air: 1, splash: 0, team: u.team, by: u, life: .24 }); this.emit('mshot', { u, a, p, first: 1, snipe: 1 }); return true;
  }
  // ---- the mortar ----
  /** the way of a bomb from a place to a target: very high, over whatever stands between; null: out of reach or no way */
  throwable(team, x, z, e) { const M = MAN.mortar, d = SM.hypot(e.x - x, e.z - z); if (d < M.min || d > M.max) return null; return this.vault(team, x, this.f.ground(x, z) + .2, z, e.x, this.mid(e), e.z, M.high[0] + d * M.high[1], M.time[0] + d * M.time[1], LOFT); }
  /** he kneels behind his cover, sets the tube up and drops bomb after bomb into it; somebody comes near: he takes the rifle. False: nothing to do with the mortar */
  mortar(u, dt) {
    const M = MAN.mortar, r = this.rand, e = u.foe; if (!u.hand && (u.q.st !== 'post' || e?.alive && this.t - u.saw < .8 && SM.hypot(e.x - u.x, e.z - u.z) < M.near)) { u.mt = null; return false; }
    if (!u.hand && ((u.mlook -= dt) <= 0 || u.mt && !u.mt.alive)) {
      u.mlook = .7 + r() * .4; let b = null, bs = 1e9; const H = u.q.hunt && !u.q.hunt.air ? u.q.hunt : null; for (const e of H ? H.men || [H] : this.units) { if (!e.alive || e.air || e.hid || e.team === u.team || e.T.ram && !H) continue; const d = SM.hypot(e.x - u.x, e.z - u.z); if (d < M.min || d > M.max) continue; const s = d * .35 + Math.abs(e.v || 0) * 2.2 + (e.man ? 1.4 : 0) - (e === u.mt ? 2 : 0) - (e === u.q.tgt || e.q && e.q === u.q.tgt ? 1.5 : 0) + r() * 1.5; if (s < bs && this.throwable(u.team, u.x, u.z, e)) { bs = s; b = e; } } u.mt = b;
    }
    const t = u.mt; if (!t) return false; u.face = SM.atan2(t.z - u.z, t.x - u.x); u.set = Math.min(1, u.set + dt / .8); if (u.set < 1 || Math.abs(wrap(u.face - u.a)) > .2) return true; u.mload -= dt; u.mm = u.mload > M.reload - .75 ? 'mdown' : u.mload < .55 ? 'mload' : 'mortar'; if (u.mload > 0) return true;
    const a = u.a, x = u.x + SM.cos(a) * .1, y = u.y + .18, z = u.z + SM.sin(a) * .1, d = SM.hypot(t.x - u.x, t.z - u.z), T = M.time[0] + d * M.time[1], k = T * .55, p = d < M.max * 1.1 && this.reach(u.team, x, y, z, [t.x + (t.man ? t.vx : SM.cos(t.a) * t.v) * k, t.z + (t.man ? t.vz : SM.sin(t.a) * t.v) * k], .3 + d * .07, M.high[0] + d * M.high[1], T, LOFT); if (!p) { u.mt = null; u.mload = .4; return true; } u.mload = M.reload * (.9 + r() * .3); u.mm = 'mdown';
    this.shots.push({ id: 0, kind: 'mortar', x, y, z, vx: p.vx, vy: p.vy, vz: p.vz, g: p.g, T, X: p.X, Y: p.Y, Z: p.Z, dmg: M.dmg, splash: M.splash, team: u.team, by: u, life: T + 1.5, age: 0 }); this.emit('mortar', { u, a }); return true;
  }
  // ---- the man with the anti-aircraft missile ----
  planes(team) { return this.veh.some(e => e.alive && e.air && !e.T.soft && e.team !== team); }
  /** an aircraft he can see: the near ones first, not one that already has enough missiles after it */
  sky(u) {
    const M = MAN.sam; if (this.over || u.load > 1.4) return null; if (u.arm?.alive && u.arm.air && this.t < u.armT && !(u.q.hunt?.air && u.arm !== u.q.hunt)) return u.arm; if (this.t < (u.armL || 0)) return null; u.armL = this.t + .3; let b = null, bs = 1e9; const H = u.q.hunt?.air && !u.q.hunt.T.soft ? [u.q.hunt] : null;
    for (const e of H || this.veh) if (e.alive && e.air && !e.T.soft && e.team !== u.team) { const d = SM.hypot(e.x - u.x, e.z - u.z); if (d > M.max || d < .8) continue; let on = 0; for (const s of this.shots) if (s.kind === 'missile' && s.tgt === e && s.team === u.team) on += s.dmg * (s.air || 1) * .52; const s = d + (on >= e.hp ? 20 : on ? 2 : 0) - (e.T.cost || 0) * .15; if (s < bs && this.f.see(u.x, u.y + STAND, u.z, e.x, e.y, e.z)) { bs = s; b = e; } } u.arm = b; if (b) { u.armT = this.t + 2.2; u.ready_ = 0; } return b;
  }
  /** he takes the tube on his shoulder, waits for the tone, lets the missile go */
  loose(u, t, dt) {
    const M = MAN.sam; u.face = SM.atan2(t.z + t.vz * .3 - u.z, t.x + t.vx * .3 - u.x); if (Math.abs(wrap(u.face - u.a)) < .3) u.ready_ = (u.ready_ || 0) + dt; if (u.ready_ < .8 || u.load > 0) return; const a = u.a, y = u.y + u.high * 1.05, p = clamp(SM.atan2(t.y - y, SM.hypot(t.x - u.x, t.z - u.z)) + .12, .1, 1.1); u.load = M.reload * (.85 + this.rand() * .35); u.ready_ = 0; u.arm = null;
    this.shots.push({ id: 0, kind: 'missile', low: 1, x: u.x + SM.cos(a) * .1, y, z: u.z + SM.sin(a) * .1, vx: SM.cos(a) * SM.cos(p) * 3.4, vy: SM.sin(p) * 3.4, vz: SM.sin(a) * SM.cos(p) * 3.4, g: 0, v: M.v, air: M.air, tgt: t, tx: t.x, tz: t.z, dmg: M.dmg, splash: M.splash, team: u.team, by: u, life: 3.6, age: 0 }); this.emit('mlaunch', { u, a, p, sam: 1 });
  }
  /** has this man's own weapon anything to do with the enemy the player has chosen? If not he goes there with the rifle */
  special(q) { const u = q.men[0], air = !!q.hunt.air; return !!u && (u.sam ? air : u.snipe ? !!q.hunt.men : !air && (u.mort || !!u.drone || !!u.flying?.alive)); }
  able(u, e) { if (!u.man) return super.able(u, e); return !!(e.man || e.air || e.T.soft || u.tube || u.gren > 0 || u.mort || u.drone || u.flying?.alive || u.q.men.some(m => m.alive && (m.tube || m.gren > 0))); }
  turn(q) { if (this.routes >= 1) { q.think = .03 + this.rand() * .06; return false; } this.routes++; return true; }
  aimAt(q) { const e = q.tgt; if (!e.men) return e; let b = null, bd = 1e9; for (const u of e.men) if (u.alive) { const d = SM.hypot(u.x - q.x, u.z - q.z); if (d < bd) { bd = d; b = u; } } return b || { x: e.x, z: e.z, y: 0, high: STAND, man: true }; }

  /** a good place for the squad: the enemy in sight, something to hide behind, off the tank's front, not where friends already are */
  choose(q, back) {
    const sn = q.men[0].snipe, dull = this.dull === 1 && !(sn && this.last(q.team)); if (q.solo && !dull && !(q.hunt && !this.special(q))) return sn && q.tgt.men ? this.perch(q) : this.hideout(q);
    const f = this.f, e = this.aimAt(q), D = SM.hypot(e.x - q.x, e.z - q.z), ideal = q.storm || dull ? .95 : (e.man ? 3.2 : 3.1) * (1 - .4 * this.push), R = clamp(D * .7, 1.6, 4.4), lean = back ? -.6 : D > ideal ? clamp((D - ideal) / D, 0, .6) : 0, foe = this.veh.filter(v => v.alive && !v.air && v.team !== q.team); let best = null, bs = -1e9;
    const W = this.shields.length ? this.wall(q.team, q.x, .3, q.z, e.x, .3, e.z)?.s : null; for (let k = 0; k < (W ? 40 : 26); k++) {
      const a = this.rand() * 6.283, r = Math.sqrt(this.rand()) * R; let x = q.x + (e.x - q.x) * lean + SM.cos(a) * r, z = q.z + (e.z - q.z) * lean + SM.sin(a) * r; if (W && k > 11) { const b = W.a + (k & 1 ? 1 : -1) * (SHIELD.half + .15 + this.rand() * 1.3), l = SHIELD.r + .2 + this.rand() * 2.2; x = W.cx + SM.cos(b) * l; z = W.cz + SM.sin(b) * l; } let pit = false; if (f.dug && k > 13) { const p = f.dug[this.rand() * f.dug.length | 0]; if (SM.hypot(p[0] - q.x - (e.x - q.x) * lean, p[1] - q.z - (e.z - q.z) * lean) < R + 1.6) { x = p[0]; z = p[1]; pit = true; } } if (!f.open(x, z, .15)) continue; const y = f.foot(x, z), d = SM.hypot(e.x - x, e.z - z); let s = -Math.abs(d - ideal) * .8 - SM.hypot(x - q.x, z - q.z) * .22;
      if (d < 7.5 && f.see(x, y + STAND * .9, z, e.x, this.mid(e) + .03, e.z) && !this.cut(q.team, x, z, e.x, e.z)) s += d < MAN.range ? 5 : 1.5; const c = f.manCover[f.idx(x, z)]; if (pit) s += 4.2; else if (c < .7) s += 2.4; else if (c < 1.3) s += 1;
      for (const v of foe) { const w = SM.hypot(v.x - x, v.z - z); if (w < 1.6 && !(q.storm && v === q.tgt)) s -= (1.6 - w) * 5; if (w < 7) { const t = Math.abs(wrap(SM.atan2(z - v.z, x - v.x) - v.a - v.tur)); if (t < .7) s -= 1.4 * (1 - t / .7); } }
      for (const w of this.shields) if (w.team === q.team && this.behind(x, z, w)) s += 6; for (const w of this.danger) if (SM.hypot(x - w.x, z - w.z) < w.r + .5) s -= 20; s -= this.beside(q.team, x, z);
      for (const o of this.squads) if (o !== q && !o.gone && o.team === q.team) { const g = o.goal || [o.x, o.z], w = SM.hypot(g[0] - x, g[1] - z); if (w < 1.9) s -= (1.9 - w) * 3.6; } if (s > bs) { bs = s; best = [x, z]; }
    }
    return best || [q.x + (e.x - q.x) * .3, q.z + (e.z - q.z) * .3];
  }
  post(q, g) {
    const f = this.f, o = f.nearestOpen(g[0], g[1], .12, 4) || [q.x, q.z]; q.goal = o; const L = q.men, m = L.reduce((b, u) => !b || SM.hypot(u.x - q.x, u.z - q.z) < SM.hypot(b.x - q.x, b.z - q.z) ? u : b, null); q.path = f.route(m.x, m.z, o[0], o[1], .16, this.paths[q.team]) || []; q.st = 'move'; const far = SM.hypot(o[0] - q.x, o[1] - q.z); q.until = this.t + 4 + far * 2.2;
    this.places(q); const hop = q.hop; q.hop = 0; q.haste = hop; q.free = this.t + (hop ? 2.4 : 0); for (const u of L) { u.pi = 0; u.own = null; u.st = 0; u.wait = hop ? 0 : this.rand() * .5; }
    // the last stretch over open table, in sight of the enemy: on their bellies
    if (this.t - q.hot < 3 && far < 2.8 && !q.solo && this.rand() < .5) for (const u of L) if (this.rand() < .8) u.low = Math.max(u.low, this.t + 2 + this.rand() * 3);
  }
  /** everybody's own place round the squad's goal; where there is something to hide behind, also a spot out of sight one step away */
  places(q) {
    const f = this.f, [gx, gz] = q.goal || [q.x, q.z], e = q.tgt ? this.aimAt(q) : null, P = []; for (let k = 0; k < 34; k++) {
      const a = k * 2.39996 + q.id, r = .14 + .72 * Math.sqrt(k / 34), x = gx + SM.cos(a) * r, z = gz + SM.sin(a) * r; if (!f.open(x, z, .05)) continue; const y = f.foot(x, z), c = f.manCover[f.idx(x, z)]; let s = -r * 1.2 + (c < .35 ? 1.6 : c < .7 ? .7 : 0) + this.rand() * .5, h = null; if (e) { if (f.see(x, y + KNEEL * .9, z, e.x, this.mid(e) + .02, e.z) && !this.cut(q.team, x, z, e.x, e.z)) s += 3; if (c < .8) for (let i = 0; i < 8 && !h; i++) { const b = i * .785, X = x + SM.cos(b) * .3, Z = z + SM.sin(b) * .3; if (f.open(X, Z, .04) && !f.see(X, f.foot(X, Z) + KNEEL, Z, e.x, this.eye(e), e.z)) h = [X, Z]; } if (h) s += 1.4; } P.push([s, x, z, h]);
    }
    // in a trench: up to shoot over its rim, down again on the same spot
    if (f.dug) for (const [x, z] of f.dug) { const r = SM.hypot(x - gx, z - gz); if (r < 1.25 && f.open(x, z, .05)) P.push([2.6 - r * .5 + this.rand() * .5 + (e && f.see(x, f.foot(x, z) + STAND * .9, z, e.x, this.mid(e) + .02, e.z) && !this.cut(q.team, x, z, e.x, e.z) ? 3 : 0), x, z, [x, z]]); }
    P.sort((a, b) => b[0] - a[0]); const S = []; for (const p of P) if (S.length < q.men.length && S.every(s => SM.hypot(s[1] - p[1], s[2] - p[2]) > .27)) S.push(p); for (const p of P) if (S.length < q.men.length && !S.includes(p)) S.push(p);
    for (const u of q.men) { if (!u.alive) continue; let b = -1, bd = 1e9; S.forEach((s, i) => { const d = SM.hypot(s[1] - u.x, s[2] - u.z); if (d < bd) { bd = d; b = i; } }); if (b < 0) { u.slot = [gx + (this.rand() - .5) * .8, gz + (this.rand() - .5) * .8]; u.hide = null; continue; } const s = S.splice(b, 1)[0]; u.slot = [s[1], s[2]]; u.hide = s[3]; }
  }

  // ---- one man ----
  man(u, dt) {
    if (u.snipe) this.veil(u, dt); else u.hid = false; const q = u.q, f = this.f, r = this.rand; u.cool -= dt; u.load -= dt; u.act -= dt; u.flinch = Math.max(0, u.flinch - dt * 4); let gx = u.x, gz = u.z, go = false, fast = 1, mode = 'ready', high = STAND;
    if (u.th) { this.throwing(u, dt); return; }
    if (u.flat > 0) { u.flat -= u.hand ? dt * 1.7 : dt; if (u.hand) u.hand.reason = '被气浪掀倒'; u.mode = 'flat'; this.walk(u, 0, 0, dt); u.high += (FLAT - u.high) * Math.min(1, dt * 8); return; }
    if (u.hand) return this.directMan(u,dt);
    if ((u.look -= dt) <= 0) { u.look = .3 + r() * .25; this.scan(u); } const e = u.foe && u.foe.alive ? u.foe : null, sees = e && this.t - u.saw < .8, over = this.over;
    u.gload -= dt; const low = this.t < u.low, warn = this.danger.length ? this.away(u) : null;
    // a tank rolls up: out of its way
    let flee = null; if (!u.dug) for (const v of this.veh) if (v.alive && !v.air) { const d = SM.hypot(v.x - u.x, v.z - u.z); if (d < .95 * v.T.size && Math.abs(v.v) > .12) flee = v; }
    if (over) { mode = 'ready'; }
    else if (warn) { gx = u.x + warn[1][0]; gz = u.z + warn[1][1]; if (!f.open(gx, gz, .05)) { const a = SM.atan2(warn[1][1], warn[1][0]) + (u.j & 1 ? 1 : -1) * .9; gx = u.x + SM.cos(a); gz = u.z + SM.sin(a); } go = true; fast = 1.4; }
    else if (flee) { const a = SM.atan2(u.z - flee.z, u.x - flee.x), s = Math.sign(wrap(a - flee.a)) || 1, b = flee.a + s * 1.35; gx = u.x + SM.cos(b); gz = u.z + SM.sin(b); go = true; fast = 1.35; }
    else if (this.grenade(u)) { return; }
    else if (this.dash(u)) { const t = u.run.e, a = SM.atan2(u.z - t.z, u.x - t.x) + (u.j % 2 ? .35 : -.35); gx = t.x + SM.cos(a) * .9; gz = t.z + SM.sin(a) * .9; go = true; fast = 1.35; }
    else if (u.task) { const t = u.task; if (t.done || this.t > t.t) u.task = null; else if (SM.hypot(t.x - u.x, t.z - u.z) > .13) { gx = t.x; gz = t.z; go = true; fast = 1.2; } else { mode = 'pick'; high = DUCK; t.k = (t.k || 0) + dt; if (t.k > .7) { t.done = true; u.tube = true; u.load = 1 + r(); this.emit('mpick', { u, body: t.body }); } } }
    else {
      const hot = this.t - q.hot < 2.2, turn = q.st === 'move' && hot && (u.j & 1) !== q.phase && q.men.length > 1 && sees;      // half of them cover, half of them run
      if (q.st === 'move' && !turn && (u.wait -= dt) <= 0) { if (q.haste) fast = 1.4;
        const W = u.own || q.path, w = W && u.pi < W.length ? W[u.pi] : null; if (w) { const v = W[u.pi + 1] || u.slot || w, dx = v[0] - w[0], dz = v[1] - w[1], l = SM.hypot(dx, dz) || 1; gx = w[0] - dz / l * u.lane; gz = w[1] + dx / l * u.lane; if (!f.open(gx, gz, .06)) { gx = w[0]; gz = w[1]; } go = true; if (SM.hypot(gx - u.x, gz - u.z) < .32) u.pi++; }
        else if (u.slot && SM.hypot(u.slot[0] - u.x, u.slot[1] - u.z) > .09) { gx = u.slot[0]; gz = u.slot[1]; go = true; }
      } else if (q.st === 'post' && u.slot) {
        // up: shoot from the open spot; down: one step back behind the cover, reload
        if (u.act <= 0 && !u.up) { u.up = true; u.act = 0; u.bursts = 1 + r() * 3 | 0; } const p = !u.up && u.hide ? u.hide : u.slot; if (SM.hypot(p[0] - u.x, p[1] - u.z) > (u.hide ? .07 : .12)) { gx = p[0]; gz = p[1]; go = true; fast = .8; }
      }
      if (go && u.prey) u.prey = null;
      if (!go) {
        const t = u.tube ? this.armour(u) : null, s = u.sam ? this.sky(u) : null;
        if (s) { mode = 'sam'; high = STAND * .93; u.aimT = 0; this.loose(u, s, dt); }
        else if (u.sam && u.load > MAN.sam.reload * .85 - .7) { mode = 'sam'; high = STAND * .93; }
        else if (u.pilot && (u.drone || u.flying?.alive) && this.steer(u, dt)) { mode = 'pilot'; high = KNEEL; }
        else if (u.mort && this.mortar(u, dt)) { mode = u.mm; high = mode === 'mdown' ? DUCK : KNEEL; u.aimT = 0; }
        else if (u.snipe && this.sniper(u, dt)) { mode = u.lie ? 'prone' : 'kneel'; high = u.lie ? LAY : KNEEL; u.aimT = 0; }
        else if (t) { mode = 'tube'; high = KNEEL; this.launch(u, t, dt); }
        else if (!u.up) { mode = u.hide ? 'duck' : 'prone'; high = u.hide ? DUCK : LAY; u.aimT = 0; if (!u.hide) u.low = Math.max(u.low, this.t + .5); }
        else if (sees && this.plate(e) && SM.hypot(e.x - u.x, e.z - u.z) < 3 + e.T.size * .4) { u.aimT = 0; mode = 'duck'; high = DUCK; u.face = SM.atan2(e.z - u.z, e.x - u.x); }      // a rifle does nothing to a tank: near one he keeps low until it is his turn with the grenade
        else if (sees && low && u.layOk) { mode = 'prone'; high = LAY; this.fire(u, e, dt); }
        else if (sees) { mode = u.tall && u.kneelOk || !u.tall && !u.kneelOk ? 'aim' : u.kneelOk ? 'kneel' : 'aim'; high = mode === 'aim' ? STAND : KNEEL; this.fire(u, e, dt); }
        else { u.aimT = 0; mode = hot ? (u.nerve < .5 ? 'kneel' : 'duck') : u.nerve < .35 ? 'kneel' : 'ready'; high = mode === 'ready' ? STAND : KNEEL; if (mode !== 'ready' && q.tgt) u.face = SM.atan2(q.tgt.z - u.z, q.tgt.x - u.x); else if (r() < dt * .5) u.face = u.a + (r() - .5) * 1.6; }
      } else u.aimT = 0;
    }
    if (u.dug && u.under > this.t) { go = false; mode = 'duck'; high = DUCK; }          // a tank rolls over the trench: heads down
    // under fire in the open he goes down and crawls: slower, but far harder to hit
    if (go && low && !flee && !warn && !u.task && !u.run && !(u.slot && f.manCover[f.idx(u.x, u.z)] < .3)) { mode = 'crawl'; high = LAY; const dx = gx - u.x, dz = gz - u.z, l = SM.hypot(dx, dz) || 1, v = MAN.crawl * u.pace * Math.min(1, .35 + l * 3); this.walk(u, dx / l * v, dz / l * v, dt); this.jam(u, dt); }
    else if (go) { mode = 'run'; high = STAND * .86; const dx = gx - u.x, dz = gz - u.z, l = SM.hypot(dx, dz) || 1, v = MAN.speed * u.pace * fast * Math.min(1, .35 + l * 3); this.walk(u, dx / l * v, dz / l * v, dt); this.jam(u, dt); }
    else { this.walk(u, 0, 0, dt); if (u.face != null) u.a = wrap(u.a + clamp(wrap(u.face - u.a) * 9, -8, 8) * dt); }
    if (u.mort && mode[0] !== 'm') u.set = Math.max(0, u.set - dt * 2.2); u.mode = mode; u.high += (high - u.high) * Math.min(1, dt * 7);
  }
  /** moves him: speeds up and turns like a body, keeps off his mates, walks along walls and round vehicles */
  directMan(u,dt) {
    const h=u.hand, a=h.yaw, c=SM.cos(a), s=SM.sin(a);
    // A tap is enough: the man brings the weapon up, fires once and lowers it.
    // Holding the button goes on firing.
    if(h.fire) u.trigger=this.t+1.1+Math.max(0,Math.min(1.6,u.cool));
    if(h.alt) u.special=this.t+(u.mort||u.snipe?3.2:2);
    const fire=this.t<u.trigger, alt=!fire && this.t<u.special || h.alt;
    const aim=alt && (u.mort || u.tube || u.sam || u.snipe);
    const speed=MAN.speed*(aim?.23:fire?.6:1)/Math.max(1,SM.hypot(h.gas,h.turn));
    this.walk(u,speed*(h.gas*c-h.turn*s),speed*(h.gas*s+h.turn*c),dt);
    u.a=u.face=a; u.hid=false; u.gload-=dt;
    u.high+=((aim?KNEEL:STAND)-u.high)*Math.min(1,dt*10);
    u.mode=fire?'ready':u.v>.13?'run':'ready';
    const t=targetInSight(this,u), d=t?SM.hypot(t.x-u.x,t.z-u.z):Infinity;
    u.foe=null;
    if(!alt) {
      u.set=u.ready_=u.sure=0;
      if(fire) {
        const cool=u.cool;
        this.fire(u,d<=MAN.range?t:null,dt);
        if(u.cool>cool) { if(!h.fire) u.trigger=0; }
        else if(u.cool<=0) h.reason='举枪瞄准';
      }
      else u.aimT=0;
      return;
    }
    const {load,mload,drone}=u;
    this.heavy(u,t,d,aim,dt);
    if(!h.alt && (u.th || u.drone!==drone || u.load>load || u.mload>mload)) u.special=0;
  }
  heavy(u,t,d,aim,dt) {
    const h=u.hand;
    if (u.pilot) {
      if (!u.drone || u.flying?.alive) {h.reason=u.drone?'无人机在空中':'已用尽';return;}
      this.steer(u,dt);
      if (u.flying && t && !t.air) u.flying.order={kind:'attack',target:t,t:this.t};
      return;
    }
    if (!t) { h.reason='对准目标'; return; }
    if (aim && u.load<=0) h.reason=u.snipe?'屏息瞄准':u.mort?'架设迫击炮':'举筒瞄准';
    if (u.sam && t.air && d<=MAN.sam.max) this.loose(u,t,dt);
    else if (u.tube && !t.air && d>MAN.rocket.min && d<MAN.rocket.max) this.launch(u,t,dt);
    else if (u.mort && !t.air && d>=MAN.mortar.min && d<=MAN.mortar.max) {u.mt=t; this.mortar(u,dt);}
    else if (u.snipe && t.man && d<=MAN.snipe.max) {u.prey=t; u.lie=false; this.sniper(u,dt);}
    else if (!aim && !t.air && u.gren>0 && u.gload<=0 && d<MAN.gren.range+t.rad) {
      u.th={t:0,e:t,out:false}; u.mode='throw';
    } else h.reason='目标或距离不符';
  }
  walk(u, wx, wz, dt) {
    if (this.f.terrain && (wx || wz)) { const k = GAIT[this.f.kind(u.x, u.z)]; wx *= k; wz *= k; }
    const f = this.f; let px = 0, pz = 0; const i0 = clamp((u.x - .2 - this.hx) / GC | 0, 0, this.hw - 1), i1 = clamp((u.x + .2 - this.hx) / GC | 0, 0, this.hw - 1), j0 = clamp((u.z - .2 - this.hz) / GC | 0, 0, this.hd - 1), j1 = clamp((u.z + .2 - this.hz) / GC | 0, 0, this.hd - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (let k = this.head[j * this.hw + i]; k >= 0; k = this.next[k]) { const o = this.men[k]; if (o === u || !o.alive) continue; const dx = u.x - o.x, dz = u.z - o.z, d = SM.hypot(dx, dz); if (d < .2) { const p = (.2 - d) * 5, a = d > 1e-3 ? 0 : u.id; px += (d > 1e-3 ? dx / d : SM.cos(a)) * p; pz += (d > 1e-3 ? dz / d : SM.sin(a)) * p; } }
    const run = wx || wz, k = Math.min(1, dt * (run ? 8 : 12)); u.vx += (wx + (run ? px : px * .5) - u.vx) * k; u.vz += (wz + (run ? pz : pz * .5) - u.vz) * k;
    for (const v of this.veh) { if (!v.alive || v.air) continue; const dx = u.x - v.x, dz = u.z - v.z; if (Math.abs(dx) > 1.2 || Math.abs(dz) > 1.2) continue; const c = SM.cos(v.a), s = SM.sin(v.a), al = dx * c + dz * s, ac = -dx * s + dz * c, lx = v.T.size * .5 + .09, lz = v.T.wide * v.T.size * .5 + .09; if (Math.abs(al) < lx && Math.abs(ac) < lz) { if (u.dug) { u.under = this.t + .35; continue; } const ox = lx - Math.abs(al), oz = lz - Math.abs(ac); if (Math.min(ox, oz) > .14 && Math.abs(v.v) > .35 && v.team !== u.team) { this.hurtMan(u, 99, v, c * v.v, s * v.v, 'crush'); return; } const m = oz < ox ? [-s * Math.sign(ac), c * Math.sign(ac), oz] : [c * Math.sign(al), s * Math.sign(al), ox]; const X = u.x + m[0] * m[2], Z = u.z + m[1] * m[2]; if (f.open(X, Z, .02)) { u.x = X; u.z = Z; } } }
    if (this.shields.length) this.bar(u, dt, run); const nx = u.x + u.vx * dt, nz = u.z + u.vz * dt; if (f.open(nx, nz, .02)) { u.x = nx; u.z = nz; } else if (f.open(nx, u.z, .02)) { u.x = nx; u.vz *= .5; } else if (f.open(u.x, nz, .02)) { u.z = nz; u.vx *= .5; } else { u.vx *= .5; u.vz *= .5; if (!f.open(u.x, u.z, .02)) { const o = f.nearestOpen(u.x, u.z, .05, 2); if (o) { const l = SM.hypot(o[0] - u.x, o[1] - u.z) || 1, d = Math.min(l, MAN.speed * dt); u.x += (o[0] - u.x) / l * d; u.z += (o[1] - u.z) / l * d; } } }
    u.v = SM.hypot(u.vx, u.vz); if (run && u.v > .1) { u.a = wrap(u.a + clamp(wrap(SM.atan2(u.vz, u.vx) - u.a) * 10, -10, 10) * dt); u.face = null; } u.y += (f.foot(u.x, u.z) - u.y) * Math.min(1, dt * 14); u.dug = f.dug ? f.inPit(u.x, u.z) > .5 : false;
  }
  // no headway for a while: he finds his own way
  jam(u, dt) { if ((u.st += dt) < .9) return; const d = SM.hypot(u.x - u.sx, u.z - u.sz); u.st = 0; u.sx = u.x; u.sz = u.z; if (d < (u.mode === 'crawl' ? .07 : .16) && u.slot && this.routes < 2) { this.routes++; u.own = this.f.route(u.x, u.z, u.slot[0], u.slot[1], .1, this.paths[u.team]) || []; u.pi = 0; } }

  /** looks round: the nearest few enemies, the first one in sight */
  scan(u) {
    const B = this._b ||= [null, null, null, null], D = this._d ||= [0, 0, 0, 0]; for (let k = 0; k < 4; k++) { B[k] = null; D[k] = MAN.range + 1; }
    const W = this.shields.length > 0, H = u.q.hunt, put = (e, d) => { if (H && (e === H || e.q === H) && !this.plate(e)) d -= 5; if (d >= D[3] || this.veiled(u, e) || W && this.shut(u.team, u.x, u.y + STAND * .8, u.z, e)) return; let k = 3; while (k && D[k - 1] > d) { D[k] = D[k - 1]; B[k] = B[k - 1]; k--; } D[k] = d; B[k] = e; };
    for (const e of this.men) if (e.alive && !e.hid && e.team !== u.team) { const dx = e.x - u.x, dz = e.z - u.z; if (Math.abs(dx) < 6 && Math.abs(dz) < 6) put(e, SM.hypot(dx, dz) + ((e.id * 7 + u.id * 13) % 10) * .12 - (e === u.foe ? .7 : 0) + (e.flat > 0 ? .8 : 0)); } for (const e of this.veh) if (e.alive && e.team !== u.team) put(e, SM.hypot(e.x - u.x, e.z - u.z) + (e.T.ram ? -2.5 : e.air ? (u.id % 3 ? -1.2 : .4) : 1.6));
    const f = this.f, lo = u.y + KNEEL * .88, hi = u.y + STAND * .9; for (let k = 0; k < 4; k++) { const e = B[k]; if (!e) break; const y = this.mid(e) + (e.man ? .02 : .06); u.layOk = this.t < u.low && f.see(u.x, u.y + LAY * .9, u.z, e.x, y, e.z); if (f.see(u.x, lo, u.z, e.x, y, e.z)) { u.foe = e; u.saw = this.t; u.kneelOk = true; return; } if (f.see(u.x, hi, u.z, e.x, y, e.z)) { u.foe = e; u.saw = this.t; u.kneelOk = false; return; } } u.foe = null;
  }
  fire(u, e, dt) {
    if (e && (obscured(this,u,e) || this.shut(u.team, u.x, u.y + u.high * .84, u.z, e))) { u.foe = null; u.look = 0; return; } u.face = !e ? u.a : SM.atan2(e.z + (e.vz || 0) * .1 - u.z, e.x + (e.vx || 0) * .1 - u.x); const off = Math.abs(wrap(u.face - u.a)); u.aimT = off < .2 ? (u.aimT || 0) + dt : 0; if (u.aimT < .22 + .2 * u.nerve || u.cool > 0) return; u.loud = this.t + 1.6; const r = this.rand, g = MAN.burst, n = 2 + r() * 3 | 0; u.cool = .55 + r() * .8 + n * g.gap;
    for (let k = 0; k < n; k++) this.queue.push({ t: k * g.gap, f: () => { if (!u.alive || u.flat > 0 || u.th || u.mode === 'run' || u.mode === 'crawl') return; const s = () => (r() + r() + r() - 1.5) * 1.3 * g.spread * (1 + k * .15), t = u.foe?.alive ? u.foe : e, h = u.high * .84, a = (t ? SM.atan2(t.z + (t.vz || 0) * .12 - u.z, t.x + (t.vx || 0) * .12 - u.x) : u.a) + s(), d = t && SM.hypot(t.x - u.x, t.z - u.z), p = (t ? SM.atan2(this.mid(t) - u.y - h, d) : u.hand?.pitch || 0) + s() * .7, l = MAN.size * .45; this.shots.push({ id: 0, kind: 'round', small: 1, x: u.x + SM.cos(a) * l, y: u.y + h, z: u.z + SM.sin(a) * l, vx: SM.cos(a) * SM.cos(p) * g.v, vy: SM.sin(p) * g.v, vz: SM.sin(a) * SM.cos(p) * g.v, g: 0, dmg: g.dmg, air: 1, splash: 0, team: u.team, by: u, life: .4 }); this.emit('mshot', { u, a, p, first: !k }); } });
    if (u.snipe) u.shown = this.t + 2; if (--u.bursts <= 0 && u.q.st === 'post') { this.queue.push({ t: n * g.gap + .15, f: () => { if (u.alive) { u.up = false; u.act = 1 + r() * 1.3; } } }); u.bursts = 9; }
  }
  /** thick armour: rifles are no use against it */
  plate(e) { return !e.man && !e.air && !e.T.soft && e.T.hp >= 80; }
  /** a tank a short run away: a few men at a time leave their cover, run up to it, throw, and go back */
  dash(u) {
    const G = MAN.gren, q = u.q; if (u.run) { const e = u.run.e; if (e.alive && u.gren > 0 && this.t < u.run.t && !this.cut(u.team, u.x, u.z, e.x, e.z)) return true; u.run = null; u.gl2 = this.t + 1.5; return false; }
    if (u.gren <= 0 || u.pilot && (u.drone || u.flying?.alive) || u.gload > .4 || u.tube && u.load < 1.5 || this.t < (u.gl2 || 0) || q.order && q.st === 'move') return false; u.gl2 = this.t + .35 + this.rand() * .4; let b = null, bd = G.dash;
    for (const e of q.hunt && !q.hunt.men && !q.hunt.air ? [q.hunt] : this.veh) if (e.alive && !e.air && !e.T.ram && e.team !== u.team) { const d = SM.hypot(e.x - u.x, e.z - u.z) - e.T.size * .4; if (d < bd) { bd = d; b = e; } } if (!b || this.cut(u.team, u.x, u.z, b.x, b.z)) return false;
    let n = 0; for (const m of this.men) if (m.alive && m.run?.e === b) n++; if (n >= (q.hunt ? 5 : G.mates) || this.rand() > .75) return false; const k = 1 - .9 / SM.hypot(b.x - u.x, b.z - u.z); if (!this.f.clear(u.x, u.z, u.x + (b.x - u.x) * k, u.z + (b.z - u.z) * k, .05)) return false;
    u.run = { e: b, t: this.t + 4.5 }; u.low = 0; return true;
  }
  /** a tank within a throw: the grenade does more to it than the rocket */
  grenade(u) {
    const G = MAN.gren; if (u.gren <= 0 || u.gload > 0 || u.flat > 0 || (u.gl = (u.gl || 0) - 1) > 0) return false; u.gl = 8; let b = null, bd = 99; for (const e of this.veh) if (e.alive && !e.air && !e.T.ram && e.team !== u.team) { const d = SM.hypot(e.x - u.x, e.z - u.z) - e.T.size * .4 - (e === u.q.hunt ? 9 : 0); if ((e === u.q.hunt ? d + 9 : d) < G.range && d < bd && !this.shut(u.team, u.x, u.y + STAND, u.z, e)) { bd = d; b = e; } }
    if (!b) return false; u.run = null; u.th = { t: 0, e: b, out: false }; u.mode = 'throw'; return true;
  }
  throwing(u, dt) {
    const h = u.th, G = MAN.gren, e = h.e; h.t += dt; u.mode = 'throw'; u.face = SM.atan2(e.z - u.z, e.x - u.x); u.a = wrap(u.a + clamp(wrap(u.face - u.a) * 12, -10, 10) * dt); this.walk(u, 0, 0, dt); u.high += (STAND - u.high) * Math.min(1, dt * 8);
    if (h.at == null && h.t > G.take - .15) h.at = [this.t, e.v || 0, e.a];          // he watches how it moves, and throws to where it will be
    if (!h.out && h.t > G.take) { h.out = true; u.gren--; u.gload = G.reload * (.8 + this.rand() * .6); const r = this.rand, y = u.y + STAND * 1.05, d = SM.hypot(e.x - u.x, e.z - u.z), T = .3 + d * .15, n = Math.max(.05, this.t - h.at[0]), v = e.v || 0, m = e.T.speed * 1.15, v1 = clamp(v + clamp((v - h.at[1]) / n, -2.5, 2.5) * T * .6, -m, m), w = clamp(wrap(e.a - h.at[2]) / n, -2, 2), A = e.a + w * T * .5, l = (v + v1) / 2 * T, X = e.x + SM.cos(A) * l + (r() - .5) * .12, Z = e.z + SM.sin(A) * l + (r() - .5) * .12, g = 5; this.shots.push({ id: 0, kind: 'grenade', x: u.x, y, z: u.z, vx: (X - u.x) / T, vy: (this.mid(e) + .05 - y) / T + .5 * g * T, vz: (Z - u.z) / T, g, dmg: G.dmg * (u.pilot ? G.light : 1), splash: G.splash, team: u.team, by: u, life: 3, age: 0 }); this.emit('mthrow', { u }); }
    if (h.t > .85) { u.th = null; if (this.rand() < .6) { u.low = this.t + 1.5 + this.rand() * 2; } }
  }
  /** the operator: takes a moment, then his drone goes up; he stays bent over the screen until it is gone. Some seconds later the second one, smaller and with half the charge */
  steer(u, dt) {
    if (u.flying?.alive || !u.drone) return true; if (!this.units.some(e => e.alive && e.team !== u.team && !e.air && !e.hid)) return false; if (!u.hand && u.q.st === 'move') { u.up_ = Math.min(u.up_ || 0, 0); return false; } u.up_ = (u.up_ || 0) + dt; if (u.up_ < 1.5) return true;
    u.drone--; u.up_ = -3.2; const d = this.add('fpv', u.team, u.x + SM.cos(u.a) * .18, u.z + SM.sin(u.a) * .18, u.a); d.pow = u.pow; if (!u.drone) { d.nano = 1; d.pow *= .5; d.hp = d.max *= .7; } d.y = u.y + .12; d.pilot = u; d.vy = 1.5; d.think = 0; if (u.q.hunt && !u.q.hunt.air) d.order = { kind: 'attack', target: u.q.hunt.men ? this.aimAt(u.q) : u.q.hunt, t: this.t }; u.flying = d; this.emit('spawn', { u: d }); return true;
  }
  /** the man with the tube looks for a tank */
  armour(u) { if (u.load > .9 || this.over) return null; const R = MAN.rocket, H = u.q.hunt && !u.q.hunt.men && !u.q.hunt.air ? u.q.hunt : null; if (u.arm?.alive && this.t < u.armT && (!H || u.arm === H)) return u.arm; if (this.t < (u.armL || 0)) return null; u.armL = this.t + .25; let b = null, bd = R.max; for (const e of H ? [H] : this.veh) if (e.alive && !e.air && e.team !== u.team) { const d = SM.hypot(e.x - u.x, e.z - u.z); if (d < bd && d > R.min && this.f.see(u.x, u.y + KNEEL * .95, u.z, e.x, this.mid(e) + .06, e.z) && !this.shut(u.team, u.x, u.y + KNEEL, u.z, e)) { bd = d; b = e; } } if (b) { u.arm = b; u.armT = this.t + 1.6; u.ready_ = 0; } return b; }
  launch(u, t, dt) {
    if (obscured(this,u,t) || this.shut(u.team, u.x, u.y + KNEEL, u.z, t)) { u.arm = null; return; } u.face = SM.atan2(t.z - u.z, t.x - u.x); if (Math.abs(wrap(u.face - u.a)) < .12) u.ready_ = (u.ready_ || 0) + dt; if (u.ready_ < .75 || u.load > 0) return; const g = MAN.rocket, a = u.a, y = u.y + u.high * 1.05, d = SM.hypot(t.x - u.x, t.z - u.z), p = SM.atan2(this.mid(t) - y, d) + .05; u.load = g.reload * (.8 + this.rand() * .5); u.ready_ = 0; u.arm = null; u.up = false; u.act = 1.2 + this.rand();
    this.shots.push({ id: 0, kind: 'missile', low: 1, x: u.x + SM.cos(a) * .12, y, z: u.z + SM.sin(a) * .12, vx: SM.cos(a) * SM.cos(p) * 3, vy: SM.sin(p) * 3, vz: SM.sin(a) * SM.cos(p) * 3, g: 0, v: g.v, tgt: t, tx: t.x + (this.rand() - .5) * .5, tz: t.z + (this.rand() - .5) * .5, dmg: g.dmg, splash: g.splash, team: u.team, by: u, life: 3, age: 0 }); this.emit('mlaunch', { u, a, p });
  }

  // ---- getting hurt ----
  hurtMan(u, dmg, by, dx, dz, kind) {
    if (!u.alive) return; if (by?.hand) by.hand.hitAt = this.t; const down = u.high < STAND * .45; if (kind === 'fire') dmg *= .55; else if (down && kind !== 'crush' && kind !== 'orbital') dmg *= .42; u.hp -= kind === 'round' ? dmg * .52 : dmg; this.hurtT = this.t; u.flinch = 1; if (kind === 'round') this.emit('mhit', { u, dx, dz }); if (u.hp > 0) { if (kind === 'round' && this.rand() < .6) u.low = Math.max(u.low, this.t + 2 + this.rand() * 3); if (kind === 'round' && this.rand() < .25 && u.up) { u.up = false; u.act = .6 + this.rand() * .8; } return; }
    u.alive = false; u.hp = 0; u.mode = 'dead'; this.credit(by, u); const l = SM.hypot(dx, dz) || 1; this.emit('mkill', { u, dx: dx / l, dz: dz / l, kind, dmg }); if (kind !== 'crush') for (const m of u.q.men) if (m.alive && m !== u && this.rand() < .4) m.low = Math.max(m.low, this.t + 1.5 + this.rand() * 3);
    if (u.tube && kind !== 'orbital') { let b = null, bd = 3; for (const m of u.q.men) if (m.alive && !m.tube && !m.task) { const d = SM.hypot(m.x - u.x, m.z - u.z); if (d < bd) { bd = d; b = m; } } if (b && this.veh.some(v => v.alive && v.team !== u.team)) b.task = { x: u.x, z: u.z, t: this.t + 5, body: u }; }
  }
  /** an explosion: near it a man is thrown, a little farther off he throws himself down */
  blast(u, x, z, R, dmg, by, team, d) { if ((by?.pow || 1) !== 1 && by.team !== u.team) dmg *= by.pow; if (u.dug && this.f.inPit(x, z) < .5) { R *= .75; dmg *= .45; } const dx = u.x - x, dz = u.z - z, K = R * .85 + .1; if (d < K && !(by && u.team === team && by.man)) { const k = 1 - d / K; if (dmg * 1.6 * k * (u.flat > 0 || u.high < STAND * .45 ? .45 : 1) > u.hp * .55) this.hurtMan(u, 99, by, dx || .1, dz, k > .45 ? 'burst' : 'blast'); else this.hurtMan(u, dmg * k * .9, by, dx, dz, 'splash'); } if (u.alive && d < K * 2.6 && u.flat <= 0 && this.rand() < .85 - .3 * d / K) { u.flat = .7 + this.rand() * 1.1; u.low = Math.max(u.low, this.t + u.flat + 1.5 + this.rand() * 2.5); } }

  /** the great blast of the flamethrower: beside it he is torn away, farther off he is hurt evenly less and thrown down */
  wave(u, x, z, R, d) { const dx = u.x - x, dz = u.z - z, k = 1 - d / R; if (k <= 0) return; if (k > .66) this.hurtMan(u, 99, null, dx || .1, dz, k > .8 ? 'burst' : 'blast'); else this.hurtMan(u, MAN.hp * 1.35 * k, null, dx, dz, 'splash'); if (u.alive) { u.flat = .8 + this.rand(); u.low = Math.max(u.low, this.t + u.flat + 1.5 + this.rand() * 2); } }

  // ---- orders ----
  squadsOf(ids) { const S = new Set(); for (const u of this.men) if (u.alive && ids.includes(u.id)) S.add(u.q); return [...S]; }
  orderMove(ids, x, z, adv = false) {
    const S = this.squadsOf(ids), n = S.length; if (n) { const cx = S.reduce((s, q) => s + q.x, 0) / n, cz = S.reduce((s, q) => s + q.z, 0) / n, a = SM.atan2(z - cz, x - cx), cols = Math.ceil(Math.sqrt(n * 1.8)); S.sort((p, q) => (-SM.sin(a) * (p.x - q.x) + SM.cos(a) * (p.z - q.z))).forEach((q, i) => { const row = i / cols | 0, m = Math.min(cols, n - row * cols), s = (i % cols - (m - 1) / 2) * 1.05, d = -row * 1.1; q.hunt = null; q.order = { x: x + SM.cos(a) * d - SM.sin(a) * s, z: z + SM.sin(a) * d + SM.cos(a) * s, adv }; q.think = i * .03; q.late = 0; q.st = 'wait'; }); }
    return super.orderMove(ids.filter(i => !this.men.some(u => u.id === i)), x, z, adv) || n > 0;
  }
  orderFree(ids) {
    const S = this.squadsOf(ids); for (const q of S) { q.hunt = q.order = null; q.late = q.until = 0; q.think = 0; }
    return super.orderFree(ids.filter(i => !this.men.some(u => u.id === i))) || S.length > 0;
  }
  orderHold(ids) {
    const S = this.squadsOf(ids); for (const q of S) { q.hunt = null; q.order = { x: q.x, z: q.z, stay: 1 }; q.late = 0; q.st = 'wait'; q.think = 0; }
    return super.orderHold(ids.filter(i => !this.men.some(u => u.id === i))) || S.length > 0;
  }
  /** the squad goes for this one enemy (a man stands for his squad) until nobody is left of him or it is told something else */
  orderAttack(ids, t) {
    for (const q of this.squadsOf(ids)) { const L = q.men.filter(u => u.alive); if (!L.some(u => this.able(u, t))) continue; q.hunt = q.tgt = t.man ? t.q : t; q.order = null; q.late = 0; q.until = 0; q.st = 'wait'; q.think = 0; for (const u of L) { u.look = 0; u.arm = u.mt = null; u.mlook = 0; const d = u.flying; if (d?.alive && !t.air) { d.order = { kind: 'attack', target: t, t: this.t }; d.think = 0; } } }
    super.orderAttack(ids.filter(i => !this.men.some(u => u.id === i)), t);
  }
}
