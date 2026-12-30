// The soldiers made visible: every man's body is posed anew each frame from what he does in the fight (squads.js), then the whole crowd is drawn at once (crowd.js).
import * as THREE from 'three';
import { buildBody } from './body.js';
import { Crowd } from './crowd.js';
import { Gore } from './gore.js';
import { Rig, POSES, FALLS, P, CYCLE, CRAWL, run, crawl, throwing, mix, fresh } from './pose.js';
import { MAN } from './squads.js';
import { Mortars } from './mortar.js';

const V3 = THREE.Vector3, rand = Math.random, clamp = (v, a, b) => v < a ? a : v > b ? b : v, S = MAN.size, ease = k => k * k * (3 - 2 * k), wrap = a => { a %= 6.283185307; return a > Math.PI ? a - 6.283185307 : a < -Math.PI ? a + 6.283185307 : a; };
const HOLD = [0, 1, 1, 2];      // how each weapon is held (GRIPS in body.js): rifle, tube, missile, long rifle
const Q0 = new THREE.Quaternion(), TEAR = new Set(['burst', 'rocket', 'missile', 'shell', 'bomb', 'arty', 'grenade']);      // the ends that leave no whole man

export class Troops {
  constructor(game, { bodies, map } = { bodies: [buildBody(1), buildBody(0)] }) { this.G = game; this.rig = new Rig(bodies[0].joints, bodies[0].grips); this.crowd = new Crowd(game.scene, bodies, 400, map); this.gore = new Gore(game, bodies[1] || bodies[0], map); this.men = new Map(); this.runs = fresh(); this.out = fresh(); this.n = 0; this.frame = 0; this.later = []; this.mortars = new Mortars(game.scene); }
  clear() { this.mortars.begin(); this.mortars.end(); this.gore.clear(); this.men.clear(); this.n = 0; this.later = []; this.crowd.begin(); this.crowd.end(); }
  add(u, delay) {
    // Each point buys at most one soldier. Keep the pose texture bounded
    // to two 200-point armies even after the second reserve arrives.
    let row;
    if(this.n>=this.crowd.max){
      for(const [id,m] of this.men)if(!m.u.alive){
        this.men.delete(id);row=m.row;break;
      }
    }
    if(row===undefined)row=this.n++;
    const t = .88 + rand() * .24, m = { u, row, base: Float32Array.from(POSES.ready), v: fresh(), k: 0, c: 0, f: rand(), rec: 0, delay, pop: 0, crouch: 0, pit: 0, ph: rand() * 6.28, big: .965 + rand() * .07, tone: [t, t * (.97 + rand() * .06), t * (.95 + rand() * .1), rand() * 9], dead: null, tip: new V3(), kind: u.tube ? 1 : u.snipe ? 3 : 0, still: false }; this.men.set(u.id, m); return m;
  }
  tip(u) { return this.men.get(u.id)?.tip; }

  // ---- events ----
  shot({ u, a, p, first, snipe }) {
    const m = this.men.get(u.id), F = this.G.fx; if (!m) return; m.rec = snipe ? 2.4 : 1; const d = this.G.dir(a, p); if (snipe) { const t = m.tip; F.sheet('muzzle', { pos: t, dir: d, size: .42, rate: 2.4 }); F.light(t.x, t.y, t.z, 1, .7, .36, .7, .07, 1.5); for (let i = 0; i < 4; i++) F.puffs.put(t.x, t.y, t.z, d.x * (.5 + rand()) + (rand() - .5) * .3, .1, d.z * (.5 + rand()) + (rand() - .5) * .3, .7 + rand() * .4, .78, .77, .75, .26, .02, .13, .08); if (u.lie) F.dust(t.x, u.y, t.z, 3, { speed: .7, s0: .02, s1: .12, alpha: .2 }); this.G.snd('cannon', t, { v: .34, rate: 2.05 + rand() * .15 }); return; } F.sheet('muzzle', { pos: m.tip, dir: d, size: .2, rate: 3.2 }); if (rand() < .3) F.light(m.tip.x, m.tip.y, m.tip.z, 1, .66, .3, .3, .05, .9); if (first) this.G.snd('mgman', m.tip, { v: .26, rate: .92 + rand() * .22 });
  }
  launch({ u, a, p, sam }) {
    const m = this.men.get(u.id), F = this.G.fx, t = m.tip, c = Math.cos(a), s = Math.sin(a); m.rec = 1; F.sheet('muzzle', { pos: t, dir: this.G.dir(a, p), size: .5, rate: 1.6 }); F.light(t.x, t.y, t.z, 1, .62, .28, .9, .12, 1.7);
    for (let i = 0; i < 7; i++) F.puffs.put(t.x - c * .22, t.y, t.z - s * .22, -c * (.7 + rand() * 1.8), .12 + rand() * .22, -s * (.7 + rand() * 1.8), .8 + rand() * .6, .74, .72, .7, .34, .03, .22, .12); if (sam) for (let i = 0; i < 9; i++) F.puffs.put(t.x - c * .3, t.y - .02, t.z - s * .3, -c * (1.2 + rand() * 2.4) + (rand() - .5) * .5, .1 + rand() * .3, -s * (1.2 + rand() * 2.4) + (rand() - .5) * .5, 1.1 + rand() * .8, .80, .79, .77, .36, .04, .34, .14); this.G.snd('missile', t, { v: sam ? .5 : .35, rate: (sam ? 1.02 : 1.25) + rand() * .2 });
  }
  /** a bomb leaves the tube */
  mortar({ u }) {
    const m = this.men.get(u.id), F = this.G.fx; if (!m?.mo) return; m.kick = 1; const t = m.mo.tip, d = m.mo.dir; F.sheet('muzzle', { pos: t, dir: d, size: .34, rate: 2 }); F.light(t.x, t.y, t.z, 1, .66, .3, .7, .10, 1.4); for (let i = 0; i < 6; i++) F.puffs.put(t.x, t.y, t.z, d.x * (.4 + rand()) + (rand() - .5) * .3, .5 + rand() * .7, d.z * (.4 + rand()) + (rand() - .5) * .3, .9 + rand() * .6, .78, .77, .75, .3, .03, .2, .1); F.dust(u.x + Math.cos(u.a) * .05, u.y, u.z + Math.sin(u.a) * .05, 3, { speed: .5, s0: .03, s1: .14, alpha: .22 }); this.G.snd('cannon', t, { v: .34, rate: 1.5 + rand() * .2 });
  }
  // a bullet: a little dark red, no more than that
  hit({ u, dx, dz }) { const F = this.G.fx, y = u.y + u.high * .7, l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; F.puffs.put(u.x + dx * .04, y, u.z + dz * .04, dx * .8, .12, dz * .8, .26, .26, .022, .018, .5, .012, .06, 0); F.clods(u.x + dx * .03, y, u.z + dz * .03, 3, { speed: .9, col: [.20, .012, .010], size: .009, life: .6 }); if (rand() < .3) this.G.world.stain(u.x + dx * (.1 + rand() * .16), u.z + dz * (.1 + rand() * .16), .03 + rand() * .03, .6); }
  pick({ u, body }) { this.gore.taken(body); const m = this.men.get(u.id), b = this.men.get(body.id); if (m) m.kind = 1; if (b) { b.kind = -1; b.still = false; } }
  down({ u, dx, dz, kind }) {
    const m = this.men.get(u.id); if (!m) return;
    if (m.pop > .5 && TEAR.has(kind)) { this.gore.tear(this.crowd.data, m.row, u, m.tone, S * m.big, dx, dz, m.kind, kind === 'burst' ? 1 : 1.15); m.gone = m.still = true; m.dead = { t: 0 }; return; }
    if (kind === 'orbital') { const F = this.G.fx; m.gone = m.still = true; m.dead = { t: 0 }; for (let i = 0; i < 4; i++) F.puffs.put(u.x, u.y + .1 * i, u.z, (rand() - .5) * .5, .7, (rand() - .5) * .5, 1.2, .06, .055, .05, .5, .04, .22, .3); return; }
    if (kind === 'fire') { const F = this.G.fx; for (let i = 0; i < 3; i++) m.tone[i] *= .3; for (let i = 0; i < 4; i++) F.puffs.put(u.x, u.y + .05 + .07 * i, u.z, (rand() - .5) * .3, .5, (rand() - .5) * .3, 1.3 + rand() * .5, .07, .065, .06, .5, .04, .24, .35); F.sparks(u.x, u.y + .15, u.z, 6, { speed: .8, life: .8, grav: -.5, size: .011 }); }
    if (kind !== 'fall' && kind !== 'fire') this.later.push({ t: .9, m, r: .07 + rand() * .06 }); const F = this.G.fx, along = dx * Math.cos(u.a) + dz * Math.sin(u.a), blast = kind === 'blast' || TEAR.has(kind); let name = along > .25 ? 'front' : along < -.45 ? (rand() < .7 ? 'back' : 'front') : 'side'; if (blast) name = along > 0 ? 'front' : 'back';
    const d = m.dead = { t: 0, keys: FALLS[name], from: Float32Array.from(m.v), x: u.x, z: u.z, y: u.y, a: u.a, vx: u.vx * .7, vz: u.vz * .7, vy: 0, ax: 0, az: 0, w: 0, r: 0, lie: name === 'front' ? [Math.cos(u.a), Math.sin(u.a)] : name === 'back' ? [-Math.cos(u.a), -Math.sin(u.a)] : [Math.cos(u.a) * .4, Math.sin(u.a) * .4], air: false, rate: .85 + rand() * .35 }; m.still = false;
    if (blast) { const h = 1.9 + rand() * 1.3, v = .7 + rand() * 1.2; d.vx = dx * v + (rand() - .5) * .5; d.vz = dz * v + (rand() - .5) * .5; d.vy = h; d.air = true; d.ax = dz; d.az = -dx; const T = 2 * h / 7; d.r = rand() < .55 ? 6.283185 : 0; d.w = d.r / T; d.rate = .8 / T; F.dust(u.x, u.y, u.z, 4, { speed: .8, s0: .04, s1: .2, alpha: .3 }); }
    else { d.vx += dx * .35; d.vz += dz * .35; F.puffs.put(u.x, u.y + S * .6, u.z, dx * .5, .1, dz * .5, .4, .5, .46, .4, .35, .02, .10, .05); }
  }

  // ---- every frame ----
  update(dt) {
    const G = this.G, C = this.crowd, R = this.rig, o = this.out, cam = G.cam.position, px = G.cam.projectionMatrix.elements[5] * (G.world.u.uRes.value.y || 900) * .5; this.frame++; C.begin(); const M = this.mortars; M.begin(); if (!this.men.size) { M.end(); return; } this.gore.update(); for (let i = this.later.length - 1; i >= 0; i--) { const l = this.later[i]; if ((l.t -= dt) > 0) continue; this.later.splice(i, 1); const e = l.m.dead; if (e?.lie && !l.m.gone) G.world.stain(e.x + e.lie[0] * S * .55, e.z + e.lie[1] * S * .55, l.r, .75); } let near = 36; const time = G.time, me = G.battle?.human ?? 0;
    for (const m of this.men.values()) {
      const u = m.u; if (u.hand && u.alive) {
        m.tip.set(u.x + .21 * Math.cos(u.hand.yaw), G.battle.eye(u) - .035 + .21 * Math.sin(u.hand.pitch), u.z + .21 * Math.sin(u.hand.yaw));
        continue;
      } m.delay -= dt; if (m.delay > 0) continue; const w = m.dead || u, d = Math.hypot(w.x - cam.x, w.y - cam.y, w.z - cam.z), tall = S * px / d, fine = tall > 96 && !m.dead && near-- > 0; if (m.dead) { if (m.mo) M.left(m); if (m.gone) continue; if (!m.still) this.fall(m, dt); if (m.gone) continue; const e = m.dead; C.put(fine, m.row, m.kind, G.look(u.team), m.tone, u.nation); G.marks.put(e.x, e.g ?? e.y, e.z, Q0, -.17, -.13, .34 * (e.air ? .4 : 1), 0, null, 0); continue; }
      m.pop = Math.min(1, m.pop + dt * 3.6); const size = S * m.big * (m.pop < 1 ? 1 + 1.9 * (m.pop - 1) ** 3 + .9 * (m.pop - 1) ** 2 : 1), sam = u.mode === 'sam', mode = u.mode === 'dead' ? 'ready' : sam ? 'tube' : u.mode, low = mode === 'crawl' || mode === 'prone' || mode === 'flat', going = !low && (mode === 'run' || u.v > .22);
      const T = POSES[going ? 'ready' : mode === 'crawl' ? 'prone' : mode] || POSES.ready, q = 1 - Math.exp(-dt * (mode === 'flat' ? 13 : low ? 7.5 : 9.5)), b = m.base; for (let i = 0; i < b.length; i++) b[i] += (T[i] - b[i]) * q; m.c += ((mode === 'crawl' ? 1 : 0) - m.c) * (1 - Math.exp(-dt * 6)); m.k += (clamp(u.v / .4, 0, 1) * (low ? 0 : 1) - m.k) * (1 - Math.exp(-dt * 11));
      m.crouch += ((G.battle.t - u.q.hot < 2 ? .75 : .12) - m.crouch) * Math.min(1, dt * 4); m.f = (m.f + u.v * dt / (S * (m.c > .5 ? CRAWL : CYCLE))) % 1;
      if (m.k > .01) { run(this.runs, m.f, clamp(u.v / MAN.speed - .4, 0, 1), m.crouch); mix(o, b, this.runs, ease(m.k)); } else o.set(b); if (m.c > .02) { crawl(this.runs, m.f); mix(o, o, this.runs, ease(m.c)); } if (u.th) { if (!m.th) m.th = Float32Array.from(o); throwing(o, m.th, u.th.t); } else if (m.th) { m.base.set(POSES.ready); m.th = null; }
      // aiming up or down, the kick of the rifle, breath, a hit that shakes him
      const armed = mode === 'aim' || mode === 'kneel' || mode === 'tube' || mode === 'prone', e = mode === 'tube' ? u.arm : u.prey || u.foe; let pit = 0; if (armed && e?.alive) pit = clamp(Math.atan2(G.battle.mid(e) - u.y - u.high * .84, Math.hypot(e.x - u.x, e.z - u.z)), -.6, .9); m.pit += (pit - m.pit) * Math.min(1, dt * 9); m.rec *= Math.exp(-dt * 17); const br = Math.sin(time * 1.9 + m.ph) * (1 - m.k);
      o[P.gPit] += m.pit + m.rec * .07; o[P.cPit] -= m.pit * .45 + m.rec * .05 - u.flinch * .22; o[P.hPit] -= m.pit * .4; o[P.gx] -= m.rec * .022; o[P.gy] += br * .005; o[P.cPit] += br * .012; o[P.py] += Math.sin(m.ph) * .008 * (1 - m.k); if (!going && mode === 'ready') { o[P.hYaw] += Math.sin(time * .7 + m.ph * 3) * .5; o[P.cYaw] += Math.sin(time * .7 + m.ph * 3 - .4) * .12; }
      const lean = clamp(wrap(u.a - (m.la ?? u.a)) / Math.max(dt, 1e-3) * .05, -.22, .22); m.la = u.a; m.ln = (m.ln || 0) + (lean - (m.ln || 0)) * Math.min(1, dt * 8); o[P.pRol] += m.ln * m.k; o[P.cRol] += m.ln * m.k;
      m.v.set(o); const t = R.solve(o, C.data, m.row, u.x, u.y, u.z, u.a, size, HOLD[m.kind] || 0); m.tip.set(t[0], t[1], t[2]); if (u.mort) { m.kick = (m.kick || 0) * Math.exp(-dt * 9); M.put(m, C.data, R, size, G.field, dt); } m.kind = m.kind < 0 ? m.kind : u.tube ? 1 : sam ? 2 : u.snipe ? 3 : 0; if (u.sam && !sam) M.sling(m, C.data, R, size); C.put(fine, m.row, m.kind, G.look(u.team), m.tone, u.nation);
      const on = G.sel.has(u.id), veil = !u.hid ? 1 : u.team !== G.me && G.battle.human !== -1 ? 0 : .45; m.veil = (m.veil ?? 1) + (veil - (m.veil ?? 1)) * Math.min(1, dt * 4);      // who lies hidden is not given away by his ring; one's own man only gets a paler one
      G.marks.put(u.x, u.y, u.z, Q0, low ? .13 : .062, low ? .1 : .052, .72 * m.pop, on ? .15 : .11, G.ring[u.team], (on ? 1 : .6 * m.veil) * m.pop);
    }
    C.end(); M.end();
  }
  fall(m, dt) {
    const d = m.dead, u = m.u, f = this.G.field, o = this.out; d.t += dt * d.rate; const L = d.keys; let i = 0; while (i < L.length && d.t > L[i][0]) i++; if (i >= L.length) o.set(L[L.length - 1][1]); else { const t0 = i ? L[i - 1][0] : 0, a = i ? L[i - 1][1] : d.from, k = clamp((d.t - t0) / (L[i][0] - t0), 0, 1); mix(o, a, L[i][1], i === L.length - 1 ? k * k * .4 + k * .6 : k); }
    let nx = d.x + d.vx * dt, nz = d.z + d.vz * dt; let h = d.off ? -Infinity : f.floor(nx, nz); if (!d.off && d.t > .45 && d.y > -.1 && !d.air) { const X = d.x + d.lie[0] * S * .5, Z = d.z + d.lie[1] * S * .5; if (f.solid(X, Z) === -Infinity) { d.off = true; h = -Infinity; d.vx = d.lie[0] * .7; d.vz = d.lie[1] * .7; d.vy = .1; d.ang = 0; d.ax = d.lie[1]; d.az = -d.lie[0]; d.r = 9; d.w = 3.2 + rand() * 2; } }   // more of him over the edge than on the table: he slides off
    if (h > (d.y0 ??= d.y) + .17) { d.vx *= -.2; d.vz *= -.2; nx = d.x; nz = d.z; h = f.floor(nx, nz); } d.x = nx; d.z = nz; const g = h === -Infinity ? -9 : Math.max(0, Math.min(h, d.y0 + .17)); d.g = Math.max(-9, g);
    if (d.air || d.y > g + .02) { d.vy -= 7 * dt; d.y += d.vy * dt; d.ang = Math.min(d.r, (d.ang || 0) + d.w * dt); if (d.y <= g) { d.y = g; if (d.air) this.G.fx.dust(d.x, g, d.z, 3, { speed: .5, s0: .03, s1: .16, alpha: .26, life: .9 }); d.air = false; d.vy = 0; d.ang = 0; d.r = 0; d.vx *= .35; d.vz *= .35; } } else { const k = Math.exp(-dt * 5); d.vx *= k; d.vz *= k; d.y = g; }
    if (d.y < -5) { m.gone = m.still = true; return; } this.rig.solve(o, this.crowd.data, m.row, d.x, d.y + .004, d.z, d.a, S * m.big, HOLD[m.kind] || 0, d.ang ? [d.ax, d.az, d.ang] : null); if (d.t > 1.2 && !d.air && Math.abs(d.vx) + Math.abs(d.vz) < .02) m.still = true;
  }
}
