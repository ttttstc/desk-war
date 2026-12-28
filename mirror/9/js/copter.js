// How the attack helicopter fights. It waits low behind something tall, where nobody sees it, rises just far enough to look over it, lets its rockets go, sinks again and looks for
// another place. `low` (goes to its place and waits until it is loaded) - `up` - `fire` - `down` - and `low` again. On a bare table it keeps far away and never stands still for long.
import * as SM from './same.js';
const wrap = a => { a %= 6.283185307; return a > Math.PI ? a - 6.283185307 : a < -Math.PI ? a + 6.283185307 : a; }, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const HOVER = { low: .9, acc: 3.4, climb: 1.7, sink: 1.35, wide: .75, safe: 7.4 };

/** the highest thing under the rotor and a little ahead of it */
function under(f, x, z, vx = 0, vz = 0) { let h = 0; for (let k = 0; k < 5; k++) for (const [a, b] of [[0, 0], [.8, 0], [-.8, 0], [0, .8], [0, -.8]]) { const s = f.solid(x + vx * k * .22 + a, z + vz * k * .22 + b); if (s > h) h = s; } return h; }
/** a place to wait for the next salvo: hidden while it hangs low, with a free line to the target once it rises. { x, z, h: how high it must rise, bare: somebody sees it there } */
function nest(B, u, t) {
  const f = B.f, b = f.bounds, [near, far] = u.T.range, D = SM.hypot(t.x - u.x, t.z - u.z), foe = B.units.filter(e => e.alive && e.team !== u.team && !e.air).sort((p, q) => SM.hypot(p.x - t.x, p.z - t.z) - SM.hypot(q.x - t.x, q.z - t.z)).slice(0, 7), guns = B.units.filter(e => e.alive && e.team !== u.team && (e.type === 'flak' || e.T.aa || e.sam)), on = D > far * .9 ? .4 : D < near * 1.4 ? -.4 : 0; let best = null, bs = -1e9;
  for (let k = 0; k < 26; k++) {
    const a = B.rand() * 6.283, r = .8 + Math.sqrt(B.rand()) * 5.2, x = clamp(u.x + SM.cos(a) * r + (t.x - u.x) * on, b.minx - .3, b.maxx + .3), z = clamp(u.z + SM.sin(a) * r + (t.z - u.z) * on, b.minz - .3, b.maxz + .3), g = under(f, x, z); if (g > .6) continue;
    const y0 = g + HOVER.low, d = SM.hypot(t.x - x, t.z - z); let ex = 0, h = 0, lo = 99; for (const e of foe) { const q = SM.hypot(e.x - x, e.z - z); lo = Math.min(lo, q); if (q < 14 && f.see(e.x, B.eye(e), e.z, x, y0, z)) ex++; } for (const y of [.12, .6, 1.2, 1.9, 2.7, 3.6]) if (f.see(x, y0 + y, z, t.x, B.mid(t) + .08, t.z)) { h = y; break; }
    let s = -SM.hypot(x - u.x, z - u.z) * .28 - Math.abs(clamp(d, near * 1.5, far * .85) - d) * 1.4 - ex * 1.1 + (ex ? 0 : 3.4) + (h ? 4 - h * .55 : -5) + Math.min(lo, 9) * .3; for (const e of guns) s -= Math.max(0, HOVER.safe - SM.hypot(e.x - x, e.z - z)) * .7; for (const q of B.veh) if (q !== u && q.alive && q.T.copter && q.nest) s -= Math.max(0, 3 - SM.hypot(q.nest.x - x, q.nest.z - z)) * 3; for (const w of B.danger) if (SM.hypot(x - w.x, z - w.z) < w.r + .6) s -= 8; if (s > bs) { bs = s; best = { x, z, h, bare: ex > 0 }; }
  } return best || { x: u.x, z: u.z, h: 1.2, bare: true };
}

export function copter(B, u, dt) {
  const T = u.T, f = B.f, g = T.gun; let t = u.tgt?.alive ? u.tgt : null; if (!u.leg) { u.leg = 'low'; u.since = 0; u.dy = 0; } u.since += dt; const go = l => { u.leg = l; u.since = 0; }; let gx = u.x, gz = u.z, face = u.a, high = 0, aim = false;
  if (u.order?.kind === 'move') { gx = u.order.x; gz = u.order.z; u.nest = null; if (SM.hypot(gx - u.x, gz - u.z) < .8) { u.order = null; u.hold = B.t + 5; } go('low'); }
  else if (t && !B.over) {
    const N = u.nest; if (u.leg === 'low' && B.t > (u.hold || 0)) { const lost = N && N.t !== t, hit = u.hurt > B.t - .6; if (!N || lost && u.since > 1 || hit && B.t > N.s + 1.6 || N.n > (N.bare ? 0 : 1) || B.t > N.s + 9) u.nest = Object.assign(nest(B, u, t), { t, s: B.t, n: 0 }); }
    const M = u.nest, d = SM.hypot(t.x - u.x, t.z - u.z); if (M) { gx = M.x; gz = M.z; } else { gx = u.x; gz = u.z; } face = SM.atan2(t.z - u.z, t.x - u.x); const there = SM.hypot(gx - u.x, gz - u.z) < .5; if (!there && SM.hypot(gx - u.x, gz - u.z) > 2.6) face = SM.atan2(gz - u.z, gx - u.x);
    if (u.leg === 'low' && there && u.cool <= .4 && u.since > .5) go('up');
    if (u.leg === 'up' || u.leg === 'fire') {
      high = (M?.h || .12) + .16; const see = d < T.range[1] * 1.1 && f.see(u.x, u.y - .1, u.z, t.x, B.mid(t) + .08, t.z); if (see) u.sure = B.t; aim = B.t - (u.sure ?? -9) < .5; const off = Math.abs(wrap(SM.atan2(t.z - u.z, t.x - u.x) - u.a));
      if (u.leg === 'up' && aim && off < .06 && u.cool <= 0) { B.shoot(u, g, t); go('fire'); if (M) M.n++; } else if (u.leg === 'up' && u.since > 3.6) { go('down'); u.nest = null; } if (u.leg === 'fire' && u.since > g.n * g.gap + .25) go('down');
    }
    if (u.leg === 'down' && u.since > .7) go('low');
  }
  else if (!B.over) {      // nothing left on the table for the rockets: the gun under the nose against what flies
    let e = B.marked(u), bd = 1e9; if (!e?.air) { e = null; for (const q of B.veh) if (q.alive && q.air && q.team !== u.team && !q.T.ram) { const d = SM.hypot(q.x - u.x, q.z - u.z) + (q.T.plane ? 4 : 0); if (d < bd) { bd = d; e = q; } } } u.leg = 'low'; u.nest = null;
    if (e) { const d = SM.hypot(e.x - u.x, e.z - u.z) || 1, k = 4.3 / d, a = .5 * (u.id & 1 ? 1 : -1), dx = (u.x - e.x) * k, dz = (u.z - e.z) * k; face = SM.atan2(e.z - u.z, e.x - u.x); if (!e.T.plane) { gx = e.x + dx * SM.cos(a) - dz * SM.sin(a); gz = e.z + dx * SM.sin(a) + dz * SM.cos(a); high = Math.max(0, e.y - HOVER.low); } }
  }
  const b = f.bounds; gx = clamp(gx, b.minx - .6, b.maxx + .6); gz = clamp(gz, b.minz - .6, b.maxz + .6); let ax = (gx - u.x) * 1.7 - u.vx * 1.9, az = (gz - u.z) * 1.7 - u.vz * 1.9; const al = SM.hypot(ax, az), am = HOVER.acc; if (al > am) { ax *= am / al; az *= am / al; }
  u.vx += ax * dt; u.vz += az * dt; const sp = SM.hypot(u.vx, u.vz), top = T.speed * (u.hp / u.max < .3 ? .75 : 1); if (sp > top) { u.vx *= top / sp; u.vz *= top / sp; } u.x += u.vx * dt; u.z += u.vz * dt;
  // up and down softly; whatever stands in the way it goes over in time
  u.phase += dt; const floor = under(f, u.x, u.z, u.vx, u.vz), y = Math.max(floor + HOVER.low, high + under(f, gx, gz) + HOVER.low) + SM.sin(u.phase * 1.6) * .03, wy = clamp((y - u.y) * 2.4, -HOVER.sink, HOVER.climb * (floor + .3 > u.y ? 2 : 1)); u.vy += clamp(wy - u.vy, -5 * dt, 7 * dt); u.y = Math.max(u.y + u.vy * dt, Math.max(0, f.solid(u.x, u.z)) + .5);
  u.w += clamp(clamp(wrap(face - u.a) * 3.2, -T.turn, T.turn) - u.w, -6 * dt, 6 * dt); u.a = wrap(u.a + u.w * dt); const c = SM.cos(u.a), s = SM.sin(u.a), fa = ax * c + az * s, sa = -ax * s + az * c, want = aim && t ? clamp(SM.atan2(B.mid(t) - u.y, SM.hypot(t.x - u.x, t.z - u.z)), -.55, .2) : clamp(-fa * .085 - (u.vx * c + u.vz * s) * .035, -.4, .3);
  u.pitch += (want - u.pitch) * Math.min(1, dt * 4.5); u.roll += (clamp(sa * .1 + u.w * .08, -.45, .45) - u.roll) * Math.min(1, dt * 4.5); u.tur = 0; u.gp = u.pitch;
}
