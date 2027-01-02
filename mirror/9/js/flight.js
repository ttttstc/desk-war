// How the attack plane flies. It goes where its nose points, it turns only because it is banked, and roll and pitch start and stop softly.
// One pass: `in` (level, lines up from far away) - `dive` (nose down onto the target, the gun speaks) - `pull` (softly out of the dive, wings level) -
// `out` (climbs away, then banks round to the side that gives the better next pass) - and `in` again. Against another plane: `duel`.
// Against a drone, which hovers inside the circle the plane needs to turn: `hunt` (straight at it, level, the gun speaks) - `away` (past it and on, for room to turn) - `hunt`.
import * as SM from './same.js';
import { patrol } from './airspace.js';
const wrap = a => { a %= 6.283185307; return a > Math.PI ? a - 6.283185307 : a < -Math.PI ? a + 6.283185307 : a; }, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const FLY = { turn: 1.16, k: .74, roll: [1.6, 3.8], pitch: [.8, 2.6], start: 10, fire: 7.6, low: .5, up: .42, line: 9.6 };
// Time remaining belongs to the airframe. Switching seats must not refuel it.
export const BOOST = { duration:4, recovery:12, restart:.25 };
const pilotRoll=[3.2,11], pilotPitch=[1.15,5.2];
function power(u,dt) {
  const h=u.hand;
  const on=h?.boost && !u.inward && !u.cooling && h.gas>-.42 && u.reserve>0;
  u.boosting=!!on;
  u.reserve=clamp(u.reserve+(on ? -dt/BOOST.duration : dt/BOOST.recovery),0,1);
  if (!u.reserve) u.cooling=true;
  if (u.cooling && u.reserve>=BOOST.restart && !h?.boost) u.cooling=false;
}

const W = FLY.turn, bankFor = w => SM.atan(w / FLY.k);
// the rate that brings a value home without a jolt: it grows and dies at a limited pace
const soft = (left, rate, [top, pace], dt) => { const want = Math.sign(left) * Math.min(top, Math.sqrt(1.1 * pace * Math.abs(left)), Math.abs(left) * 4.5); return rate + clamp(want - rate, -pace * dt, pace * dt); };

/** is the air free on a pass over (x, z) in the direction a: down the line, through the lowest point, up again */
function free(f, x, z, y, a, slope) { const c = SM.cos(a), s = SM.sin(a); for (let d = .8; d < 5; d += .35) if (f.solid(x - c * d, z - s * d) + .3 > y + d * slope) return false; for (let d = -.8; d < 6; d += .35) if (f.solid(x + c * d, z + s * d) + .3 > y + FLY.low + Math.max(0, d) * .36) return false; return true; }

/** would a pull-up begun now touch anything? The same soft pull as in the flight, flown ahead of time */
function stuck(f, u) { let x = u.x, y = u.y, z = u.z, g = u.g, r = u.gr, v = u.v, a = u.a, w = u.w; for (let k = 0; k < 28; k++) { a += w * .08; w *= .8; const c = SM.cos(a), s = SM.sin(a); r = soft(FLY.up - g, r, FLY.pitch, .08); g += r * .08; v += (4 - 1.5 * SM.sin(g) - v) * .088; const q = SM.cos(g) * v * .08; x += c * q; z += s * q; y += SM.sin(g) * v * .08; if (f.solid(x, z) + FLY.low > y) return true; } return false; }
/** the highest thing in the whole fan in front of the wings: the turn may still go either way */
function fan(f, u) { let h = 0; for (let i = -2; i <= 2; i++) { const a = u.a + i * .42 + u.w * .5, c = SM.cos(a), s = SM.sin(a); for (let d = .3; d < 8; d += .55) h = Math.max(h, f.solid(u.x + c * d, u.z + s * d)); } return h; }

/** how far from its target the plane must be, in line with it, to put the nose down softly and still have a line to fire along */
const need = (B, u, t, y = u.y) => 2.2 + (y - B.mid(t)) / .52;

/** after a pass: whom to take next, how long to fly on and to which side to turn, so that the next line is long, free and near the table */
function plan(B, u) {
  const f = B.f, b = f.bounds, o = u.order?.kind === 'attack' && u.order.target.alive ? u.order.target : null; let L = o ? [o] : B.veh.filter(e => e.alive && e.team !== u.team && !e.T.soft && !e.T.plane && !e.T.ram); if (!L.length) L = B.units.filter(e => e.alive && e.team !== u.team && !e.T.plane && !e.T.soft); if (L.length > 9) L = Array.from({ length: 9 }, () => L[B.rand() * L.length | 0]);
  let best = [u.side, .8, null], bs = 1e9; for (const t of L) for (const side of [-1, 1]) for (const on of [.1, .7, 1.3, 1.9, 2.6, 3.4, 4.3]) {
    let x = u.x, z = u.z, a = u.a, w = u.w, s = 0, far = 0, e = 0, d = 0; for (; s < 12; s += .12) { e = wrap(SM.atan2(t.z - z, t.x - x) - a); d = SM.hypot(t.x - x, t.z - z); const home = s > on + .8 && Math.abs(e) < .9; if (home && Math.abs(e) < .14 && Math.abs(w) < .35) break; w += clamp((s < on ? 0 : home ? clamp(e * 1.7, -W, W) : side * W) - w, -.156, .156); a += w * .12; x += SM.cos(a) * u.v * .12; z += SM.sin(a) * u.v * .12; far = Math.max(far, b.minx - x, x - b.maxx, b.minz - z, z - b.maxz); }
    const c = s + (s >= 12 ? 14 : 0) + Math.max(0, need(B, u, t, Math.max(u.y, u.T.alt0)) + 1.3 - d) * 9 + Math.max(0, FLY.line - d) * 1.2 + Math.max(0, far - 5) * 1.5 + (free(f, t.x, t.z, B.mid(t), SM.atan2(t.z - z, t.x - x), .38) ? 0 : 6) + B.rand() * .5 - (t.man ? 0 : t.T.cost * .16) - (1 - t.hp / t.max) * 1.5; if (c < bs) { bs = c; best = [side, on, t]; }
  } return best;
}
const edge = (B, u) => u.edge ??= B.rand();      // two planes in the same state: chance says whose turn is a little tighter
const next = (B, u) => { const [s, o, t] = plan(B, u); u.side = s; u.on = o; if (t) u.mark = t; u.leg = 'out'; u.since = 0; };

export function fly(B, u, dt) {
  const T = u.T, f = B.f, b = f.bounds; if (!u.leg) { u.leg = 'in'; u.v = T.speed; u.g = 0; u.gr = u.rr = u.kx = u.ky = u.kz = 0; u.px = u.vx = SM.cos(u.a) * u.v; u.pz = u.vz = SM.sin(u.a) * u.v; u.py = u.vy = 0; u.since = 0; }
  u.since += dt; const go = l => { u.leg = l; u.since = 0; };
  // whom: chosen while flying in, kept until the pass is over
  const q0 = u.tgt?.alive ? u.tgt : null; if (!u.mark?.alive || u.mark.hid && u.leg !== 'dive') u.mark = q0; else if (u.leg !== 'dive' && q0 && q0 !== u.mark && (q0.T.plane || u.mark.T.plane || u.order?.kind === 'attack' && u.order.target === q0)) u.mark = q0; const t = u.mark, o = u.order?.kind === 'move' ? u.order : null; if (o && !T.radar && B.t - o.t > 12) u.order = null;
  const other = t && t.T.plane, lead = t ? SM.hypot(t.x - u.x, t.z - u.z) / T.gun.v : 0, tv = t && !t.air && !t.man ? [SM.cos(t.a) * t.v, SM.sin(t.a) * t.v] : t ? [t.vx, t.vz] : [0, 0];
  const gx = o ? o.x : t ? t.x + tv[0] * lead : (b.minx + b.maxx) / 2, gz = o ? o.z : t ? t.z + tv[1] * lead : (b.minz + b.maxz) / 2, d = SM.hypot(gx - u.x, gz - u.z), e = wrap(SM.atan2(gz - u.z, gx - u.x) - u.a), down = t ? SM.atan2(u.y - .02 - B.mid(t), d) : 0;
  let w = 0, g = null, turn = T.radar ? T.turn : W; u.aim = false;
  if (T.fighter) power(u,dt);
  const piloted=T.fighter && u.hand;
  if (u.hand) {
    const h=u.hand;
    u.leg=piloted?'pilot':'duel';
    // Energy trades against turn rate. Air braking tightens the bank and
    // high speed widens the turn, so a boost is not a free evasion button.
    // The player's own hand gets a livelier airframe than the computer's.
    if (piloted) turn*=1.32*clamp(1-.35*(u.v/T.speed-1)-Math.min(0,h.gas)*.32,.63,1.55);
    w=clamp(h.turn+h.steer,-1,1)*turn;
    if (piloted) {
      // Keep the last selected pitch after releasing the controls. Small
      // taps trim the path, holding the control continues the manoeuvre.
      h.pitch=clamp(h.pitch+h.climb*dt*.91,-.79,.79);
      if (h.level || u.inward) h.pitch=0;
      u.a=wrap(u.a+(h.yawTrim||0)*dt*.46);
    }
    g=piloted?h.pitch:clamp(h.pitch+h.climb*.46,-.59,.59);
    const ceiling=T.fighter?56:T.radar?24:5.9;
    if (piloted) {
      const room=Math.max(1.3,u.v*.72);
      g=clamp(g,(1-u.y)/room,(ceiling-u.y)/room);
      h.pitch=g;
    } else if (u.y>ceiling) g=Math.min(g,(ceiling-u.y)*.6);
  } else if (T.radar) w=patrol(B,u);
  else if (o || !t) { if (u.leg === 'dive') go('pull'); else if (u.leg !== 'pull') { if (u.leg !== 'round') go('round'); w = d < 4 ? u.side * W * .8 : clamp(e * 1.6, -W, W); } }     // no target: a wide circle over the place
  else if (u.leg === 'round') go('in');
  if (!T.radar && !u.hand && t && !o) {
    if (other && u.leg === 'away') { w = 0; if (d > u.room || u.since > 2.4) go('duel'); }
    else if (other && u.leg !== 'dive' && u.leg !== 'pull') {
      if (u.leg !== 'duel' && u.leg !== 'veer') go('duel'); if (u.leg === 'veer') { w = u.side * W * .9; g = .22 * u.side; if (u.since > 1.3) go('duel'); }
      else if (u.since > 5 + (u.id % 3) * 1.7 && Math.abs(e) > .5) { u.room = 5 + B.rand() * 3; go('away'); }        // round and round after each other: one of them breaks out for room and comes back head on
      else if (d < 1.7) { u.side = e > 0 ? -1 : 1; go('veer'); } else { if ((u.hp - t.hp || edge(B, u) - edge(B, t)) > 0) turn *= 1.15 + .5 * B.dull; w = clamp(e * 1.9, -turn, turn); if (d < 7) g = clamp(-down, -.4, .4); u.aim = d < T.range[1] && Math.abs(e) < .12 && Math.abs(u.g + down) < .13; }
    } else if (t.air && !other) {
      if (u.leg !== 'hunt' && u.leg !== 'away' && u.leg !== 'pull') go(u.leg === 'dive' ? 'pull' : 'hunt');
      if (u.leg === 'away') { w = 0; if (d > u.room || u.since > 2.6) { if (q0 && !q0.air) u.mark = q0; go('hunt'); } }
      else if (u.leg === 'hunt') {
        turn *= 1.5; w = clamp(e * 2.4, -turn, turn); if (Math.abs(e) < .7) g = clamp(-down, -.5, .5);
        u.aim = d < FLY.fire && d > 1.4 && Math.abs(e) < .13 && Math.abs(u.g + down) < .14; if (d < 1.7 || u.since > 3.2 && d < 3.6 && Math.abs(e) > .8 || u.since > 9) { u.room = 4.6 + B.rand() * 3; go('away'); }
      }
    } else if (u.leg === 'duel' || u.leg === 'veer' || u.leg === 'hunt' || u.leg === 'away') go('in');
    if (u.leg === 'in') {
      w = clamp(e * 1.8, -W, W); if (d < need(B, u, t) || d < 7 && Math.abs(e) > .5) next(B, u); else if (d < FLY.start && Math.abs(e) < .16 && Math.abs(u.roll) < .45) { if ((u.tries || 0) < 2 && !free(f, t.x, t.z, B.mid(t), u.a, .36)) { u.tries = (u.tries || 0) + 1; next(B, u); } else { u.tries = 0; u.prey = t; go('dive'); } }
    }
    else if (u.leg === 'dive') {
      // straight down the line; out of it early enough for the soft pull-up to pass over everything
      w = clamp(e * 2.6, -.55, .55); g = -clamp(down, -.35, .62);
      u.aim = d < FLY.fire && Math.abs(e) < .08 && Math.abs(u.g + down) < .08; if (d < 1.9 || u.prey !== t || Math.abs(e) > .6 || stuck(f, u)) go('pull');
    }
  }
  if (u.leg === 'pull') { g = FLY.up; w = 0; if (u.g > .1 || u.since > 1.6) { if (t) next(B, u); else { u.on = .5; go('out'); } } }
  if (u.leg === 'out') { w = u.since < u.on ? 0 : u.side * W; if (!t || u.since > u.on + .8 && Math.abs(e) < .45 || u.since > 12) go(t ? 'in' : 'round'); }
  if (T.radar || u.hand) {
    // Look ahead through a banked turn. Commit to the turn until pointed
    // inwards so a fast target cannot drag its pursuer outside the room.
    const look=piloted?Math.max(5.8,1.8*u.v+1.4):5.8, x=u.x+SM.cos(u.a)*look, z=u.z+SM.sin(u.a)*look;
    if (x<b.minx+1.1 || x>b.maxx-1.1 || z<b.minz+1.1 || z>b.maxz-1.1) u.inward=true;
    if (u.inward) {
      const diff=wrap(SM.atan2(-u.z,-u.x)-u.a);
      w=clamp(diff*2,-T.turn,T.turn);
      if (Math.abs(diff)<.46) u.inward=false;
      u.aim=false;g=clamp((T.alt0-u.y)*.47,-.3,.33);
    }
  }
  // height: over everything on the way; a climb and a descent are always gentle
  if (g == null || u.leg !== 'dive' && u.leg !== 'pull') { const roof = T.radar ? 0 : fan(f, u), y = Math.max(T.alt0, roof + .8); if (g == null) g = clamp((y - u.y) * .45, -.26, FLY.up); g = Math.max(g, clamp((roof + .8 - u.y) * .9, -.4, .46)); }
  // bank and pitch, then the way: the speed grows downhill and is paid for uphill
  const bank = bankFor(w); u.bank = (u.bank ?? 0) + (bank - (u.bank ?? 0)) * Math.min(1, dt * (piloted?7.5:7)); u.rr = soft(u.bank - u.roll, u.rr, piloted?pilotRoll:FLY.roll, dt); u.roll += u.rr * dt; u.w = SM.tan(clamp(u.roll, -1.2, 1.2)) * FLY.k; u.a = wrap(u.a + u.w * dt);
  u.gr = soft(g - u.g, u.gr, piloted?pilotPitch:FLY.pitch, dt); u.g += u.gr * dt;
  if (piloted) {
    const throttle=u.boosting ? 2.16 : 1+piloted.gas*.37;
    const want=Math.max(T.speed*.53,T.speed*throttle-1.2*SM.sin(u.g)-.16*Math.abs(u.w));
    u.v+=(want-u.v)*Math.min(1,dt*(u.boosting?2.9:piloted.gas<-.42?3.5:1.55));
  } else u.v += (T.speed * (u.hand ? 1 + u.hand.gas*.24 : 1) - 1.5 * SM.sin(u.g) - u.v) * Math.min(1, dt * 1.1);
  // a blast pushes it aside for a moment and rocks the wings
  const hx = u.vx - u.px, hy = u.vy - u.py, hz = u.vz - u.pz; if (hx || hy || hz) { u.kx += hx; u.ky += hy; u.kz += hz; u.rr += clamp((-hx * SM.sin(u.a) + hz * SM.cos(u.a)) * .5, -.8, .8); } const q = SM.exp(-2.4 * dt); u.kx *= q; u.ky *= q; u.kz *= q;
  const c = SM.cos(u.g) * u.v; u.px = u.vx = SM.cos(u.a) * c + u.kx; u.pz = u.vz = SM.sin(u.a) * c + u.kz; u.py = u.vy = SM.sin(u.g) * u.v + u.ky; u.x += u.vx * dt; u.y += u.vy * dt; u.z += u.vz * dt;
  if (T.radar || u.hand) {
    u.x=clamp(u.x,b.minx+.49,b.maxx-.49); u.z=clamp(u.z,b.minz+.49,b.maxz-.49);
  }
  u.aoa = (u.aoa || 0) + (.09 * u.gr - (u.aoa || 0)) * Math.min(1, dt * 5); u.pitch = u.g + u.aoa;                              // the nose leads the way a little when it pulls
}
