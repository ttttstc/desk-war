// What a rocket leaves of a man: head, trunk, arms, legs and his weapon, cut out of the same body, each flying on its own and lying on the table until the fight is over.
import * as THREE from 'three';
import { Crowd } from './crowd.js';
import { BONES } from './pose.js';

const V3 = THREE.Vector3, rand = Math.random;
const PARTS = [['trunk', [0, 1, 2]], ['head', [3]], ['armL', [4, 5, 6]], ['armR', [7, 8, 9]], ['legL', [10, 11, 12]], ['legR', [13, 14, 15]], ['gun', [16]]], ROWS = 280;

/** the triangles of one part, closed with flesh where it was cut */
function cut(b, bones) {
  const n = b.position.length / 3, own = new Uint8Array(n), has = new Set(bones); for (let i = 0; i < n; i++) own[i] = has.has(b.bone[i * 4 + 2] < .5 ? b.bone[i * 4] : b.bone[i * 4 + 1]) ? 1 : 0;
  const key = i => Math.round(b.position[i * 3] * 4096) + '_' + Math.round(b.position[i * 3 + 1] * 4096) + '_' + Math.round(b.position[i * 3 + 2] * 4096), at = new Map(), id = new Int32Array(n); for (let i = 0; i < n; i++) { const k = key(i); if (!at.has(k)) at.set(k, at.size); id[i] = at.get(k); }
  const T = [], I = b.index; for (let i = 0; i < I.length; i += 3) if (own[I[i]] + own[I[i + 1]] + own[I[i + 2]] > 1) T.push(i);
  const all = new Map(), edge = (a, c) => { const p = id[a], q = id[c]; return p < q ? p * 65536 + q : q * 65536 + p; }; for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const e = edge(I[i + k], I[i + (k + 1) % 3]); all.set(e, (all.get(e) || 0) + 1); }
  const mine = new Map(); for (const i of T) for (let k = 0; k < 3; k++) { const e = edge(I[i + k], I[i + (k + 1) % 3]), m = mine.get(e); m ? m.n++ : mine.set(e, { n: 1, a: I[i + k], c: I[i + (k + 1) % 3] }); }
  const rim = bones[0] === 16 ? [] : [...mine].filter(([e, m]) => m.n === 1 && all.get(e) > 1).map(([, m]) => m);
  // the open edges that hang together make one wound: a fan to its middle
  const up = new Map(), root = x => { while (up.get(x) !== undefined && up.get(x) !== x) x = up.get(x); return x; }; for (const m of rim) { const p = root(id[m.a]), q = root(id[m.c]); up.set(p, p); up.set(q, p); } const wounds = new Map(); for (const m of rim) { const r = root(id[m.a]); (wounds.get(r) || wounds.set(r, []).get(r)).push(m); }
  const used = new Map(), src = [], ix = []; for (const i of T) for (let k = 0; k < 3; k++) { const v = I[i + k]; if (!used.has(v)) { used.set(v, src.length); src.push(v); } ix.push(used.get(v)); } let c = src.length, extra = 0; for (const w of wounds.values()) extra += w.length * 3;
  const N = c + extra, o = { position: new Float32Array(N * 3), normal: new Float32Array(N * 3), uv: b.uv ? new Float32Array(N * 2).fill(-1) : null, color: new Float32Array(N * 4), bone: new Float32Array(N * 4) };
  src.forEach((v, i) => { for (let k = 0; k < 3; k++) { o.position[i * 3 + k] = b.position[v * 3 + k]; o.normal[i * 3 + k] = b.normal[v * 3 + k]; } if (b.uv) { o.uv[i * 2] = b.uv[v * 2]; o.uv[i * 2 + 1] = b.uv[v * 2 + 1]; } for (let k = 0; k < 4; k++) { o.color[i * 4 + k] = b.color[v * 4 + k]; o.bone[i * 4 + k] = b.bone[v * 4 + k]; } const q = i * 4; if (!has.has(o.bone[q])) o.bone[q] = has.has(o.bone[q + 1]) ? o.bone[q + 1] : bones[0]; if (!has.has(o.bone[q + 1])) o.bone[q + 1] = o.bone[q]; });
  const box = new THREE.Box3(), p = new V3(); for (let i = 0; i < c; i++) box.expandByPoint(p.fromArray(o.position, i * 3)); const mid = box.getCenter(new V3());
  for (const w of wounds.values()) {
    const m = new V3(), t = new V3(); for (const e of w) m.add(t.fromArray(b.position, e.a * 3)); m.divideScalar(w.length); const out = m.clone().sub(mid).normalize(), tip = m.clone().addScaledVector(out, .012); let B = bones[0], bd = 9; for (const e of w) { const k = o.bone[used.get(e.a) * 4]; if (k !== undefined) { B = k; break; } }
    for (const e of w) { [e.c, e.a, -1].forEach((v, k) => { const j = c + k; if (v < 0) tip.toArray(o.position, j * 3); else for (let q = 0; q < 3; q++) o.position[j * 3 + q] = b.position[v * 3 + q]; out.toArray(o.normal, j * 3); o.color.set(v < 0 ? [.30, .030, .022, 0] : [.16, .012, .010, 0], j * 4); o.bone.set([v < 0 ? B : o.bone[used.get(v) * 4], v < 0 ? B : o.bone[used.get(v) * 4 + 1], 0, 0], j * 4); ix.push(j); }); c += 3; }
  }
  o.index = new Uint16Array(ix); o.center = mid; o.half = box.getSize(new V3()).multiplyScalar(.5); o.root = bones[0]; return o;
}

export class Gore {
  constructor(game, body, map) { this.G = game; this.src = body; this.map = map; this.L = []; this.next = 0; }
  make() { this.bodies = PARTS.map(([, b]) => cut(this.src, b)); this.crowd = new Crowd(this.G.scene, this.bodies, ROWS, this.map, true); }
  clear() { this.L = []; this.next = 0; if (this.crowd) { this.crowd.begin(); this.crowd.end(false); } }
  /** row: the man's bones as they are now, [dx, dz]: where the blast pushes him; whole: how much stays together (0..1) */
  tear(data, row, u, tone, size, dx, dz, kind, power = 1) {
    if (!this.crowd) this.make(); const F = this.G.fx, W = this.G.world, field = this.G.field, o = row * BONES * 12, bone = (b) => { const m = new THREE.Matrix4(), i = o + b * 12, d = data; m.set(d[i], d[i + 1], d[i + 2], d[i + 3], d[i + 4], d[i + 5], d[i + 6], d[i + 7], d[i + 8], d[i + 9], d[i + 10], d[i + 11], 0, 0, 0, 1); return m; };
    const mid = new V3(0, .5, 0).applyMatrix4(bone(0)), ground = Math.max(0, field.solid(u.x, u.z)), made = {}; W.stain(u.x, u.z, .13 + rand() * .05, .8); for (let i = 0; i < 2; i++) { const a = rand() * 6.283, d = .1 + rand() * .3; W.stain(u.x + Math.cos(a) * d + dx * .14, u.z + Math.sin(a) * d + dz * .14, .045 + rand() * .06, .7); }
    for (let i = 0; i < 4; i++) F.puffs.put(mid.x, mid.y, mid.z, (rand() - .5) * .9 + dx * .5, .3 + rand() * .4, (rand() - .5) * .9 + dz * .5, .32 + rand() * .2, .30, .025, .02, .5, .03, .15, 0); F.clods(mid.x, mid.y, mid.z, 16, { speed: 1.9, col: [.22, .012, .010], size: .012, life: 1.1, up: 1.5 });
    const with_ = rand() < .45 ? 1 : 0;                              // sometimes the head stays on the trunk
    PARTS.forEach(([name], i) => {
      if (name === 'gun' && kind < 0) return; const B = this.bodies[i], R0 = bone(B.root), c0 = B.center.clone().applyMatrix4(R0), q0 = new THREE.Quaternion(), p = new V3(), s = new V3(); R0.decompose(p, q0, s); const n = this.next++ % ROWS, was = this.L.findIndex(g => g.row === n); if (was >= 0) { this.G.rigid.L = this.G.rigid.L.filter(b => b !== this.L[was].b); this.L.splice(was, 1); }
      const obj = new THREE.Object3D(); obj.position.copy(c0); obj.quaternion.copy(q0); const g = { row: n, part: i, kind: Math.max(0, kind), team: this.G.look(u.team), tone, obj, bones: PARTS[i][1].map(b => [b, bone(b)]), inv: new THREE.Matrix4().makeRotationFromQuaternion(q0).setPosition(c0).invert(), live: true, gun: name === 'gun', u, wet: 0 };
      if (name === 'head' && with_) { g.ride = made.trunk; g.live = true; } else {
        const out = c0.clone().sub(mid).setY(0).multiplyScalar(4 / size * .34), k = name === 'trunk' ? .55 : 1, v = new V3(dx * (.7 + rand() * .9) * k + out.x + (rand() - .5) * 1.3 * k, (1.3 + rand() * 1.5) * (name === 'trunk' ? .7 : 1), dz * (.7 + rand() * .9) * k + out.z + (rand() - .5) * 1.3 * k).multiplyScalar(power), half = B.half.clone().multiplyScalar(size * .8);
        g.b = this.G.rigid.add(obj, half, v, new V3((rand() - .5) * 13, (rand() - .5) * 9, (rand() - .5) * 13).multiplyScalar(k), { soft: 1, e: .1, onHit: (b, w, x, y, z) => { if (!g.gun && g.wet++ < 1) W.stain(x, z, .025 + rand() * .035, .7); } });
      } made[name] = g; this.L.push(g);
    }); this.dirty = true;
  }
  /** somebody has picked up the weapon that lay here */
  taken(u) { const g = this.L.find(g => g.gun && g.u === u); if (g) { g.off = true; this.dirty = true; } }
  update() {
    const C = this.crowd; if (!C || !this.L.length) return; const M = this._m ||= new THREE.Matrix4(), T = this._t ||= new THREE.Matrix4(), one = this._o ||= new V3(1, 1, 1); let moved = this.dirty; this.dirty = false; C.begin();
    for (const g of this.L) { if (g.off) continue; const a = g.ride || g, p = a.obj.position; if (p.y < -6) continue; if (g.live) { moved = true; M.compose(p, a.obj.quaternion, one).multiply(a.inv); const o = g.row * BONES * 12; for (const [b, m] of g.bones) { const e = T.multiplyMatrices(M, m).elements, i = o + b * 12, d = C.data; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) d[i + r * 4 + c] = e[c * 4 + r]; } if (a.b && a.b.rest > 1.1) g.live = false; } C.put(g.part, g.row, g.kind, g.team, g.tone); if (g.part === 0 || g.part > 3) this.G.marks.put(p.x, Math.max(0, Math.min(p.y, this.G.fx.floor(p.x, p.z))), p.z, this._q ||= new THREE.Quaternion(), -.09, -.07, .3, 0, null, 0); }
    C.end(moved);
  }
}
