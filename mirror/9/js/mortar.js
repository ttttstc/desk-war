// The mortars of the soldiers: a tube, its two legs with the plate, and the bomb in the hand; one instanced mesh each for everybody; and the anti-aircraft missile while it hangs on its man's back. On the way the tube hangs across the man's back.
import * as THREE from 'three';

const V3 = THREE.Vector3, Q = THREE.Quaternion, UP = 1.19, LEN = .5, AT = .08, ease = k => k * k * (3 - 2 * k), X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1);
/** all sizes in body heights; the tube starts at the origin and runs along x */
function shapes() {
  const rod = (a, b, r, r1 = r, k = 8) => { const A = new V3(...a), d = new V3(...b).sub(A), l = d.length(); return new THREE.CylinderGeometry(r1, r, l, k).translate(0, l / 2, 0).applyQuaternion(new Q().setFromUnitVectors(Y, d.normalize())).translate(...a); };
  const fuse = L => { const g = new THREE.BufferGeometry(), I = []; let n = 0; for (const q of L) n += q.attributes.position.count; for (const k of ['position', 'normal']) { const a = new Float32Array(n * 3); let o = 0; for (const q of L) { a.set(q.attributes[k].array, o); o += q.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(a, 3)); } let b = 0; for (const q of L) { for (const i of q.index.array) I.push(i + b); b += q.attributes.position.count; } g.setIndex(I); return g; };
  const c = Math.cos(UP), s = Math.sin(UP), h = [AT + c * LEN * .72, s * LEN * .72, 0];
  return [fuse([rod([0, 0, 0], [LEN, 0, 0], .03, .027, 12), rod([LEN - .03, 0, 0], [LEN, 0, 0], .033, .033, 12), rod([-.03, 0, 0], [.02, 0, 0], .02, .034), rod([LEN * .70, 0, 0], [LEN * .75, 0, 0], .037, .037, 10)]),
    fuse([rod(h, [h[0] + .13, .005, -.15], .010), rod(h, [h[0] + .13, .005, .15], .010), rod([h[0] + .07, h[1] * .46, -.08], [h[0] + .07, h[1] * .46, .08], .007, .007, 6), new THREE.CylinderGeometry(.08, .088, .018, 14).translate(AT - .01, .009, 0), rod([AT - .01, .01, 0], [AT, .035, 0], .03, .02)]),
    fuse([rod([-.05, 0, 0], [.02, 0, 0], .012, .024), rod([.02, 0, 0], [.055, 0, 0], .024, .006), rod([-.08, 0, 0], [-.05, 0, 0], .02, .012, 6)]),
    fuse([rod([0, 0, 0], [.75, 0, 0], .024, .024, 10), rod([0, 0, 0], [.03, 0, 0], .034, .034, 10), rod([.70, 0, 0], [.75, 0, 0], .033, .033, 10), rod([.42, -.036, 0], [.50, -.036, 0], .020, .020, 6)])];
}

export class Mortars {
  constructor(scene, max = 110) {
    const mat = new THREE.MeshStandardMaterial({ color: '#3b3f35', roughness: .5, metalness: .6 }); this.max = max; this.n = [0, 0, 0, 0]; this.L = shapes().map(g => { const m = new THREE.InstancedMesh(g, mat, max); m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; scene.add(m); return m; });
    this.m = new THREE.Matrix4(); this.a = new Q(); this.b = new Q(); this.c = new Q(); this.p = new V3(); this.q = new V3(); this.s = new V3(); this.r = [new V3(), new V3(), new V3()];
  }
  begin() { this.n.fill(0); }
  end() { this.L.forEach((m, i) => { m.count = this.n[i]; m.visible = m.count > 0; if (m.count) m.instanceMatrix.needsUpdate = true; }); }
  one(i, p, q, s) { if (this.n[i] < this.max) this.L[i].setMatrixAt(this.n[i]++, this.m.compose(p, q, s)); }
  /** the missile tube across his back, while the rifle is in his hands */
  sling(m, data, rig, size) {
    const o = (m.row * 17 + 2) * 12, J = rig.J.spine, W = (x, y, z, v) => v.set(data[o] * x + data[o + 1] * y + data[o + 2] * z + data[o + 3], data[o + 4] * x + data[o + 5] * y + data[o + 6] * z + data[o + 7], data[o + 8] * x + data[o + 9] * y + data[o + 10] * z + data[o + 11]), A = W(J[0] - .185, J[1] - .24, -.17, this.r[0]), B = W(J[0] - .185, J[1] + .34, .20, this.r[1]).sub(A).normalize();
    this.a.setFromUnitVectors(X, B); this.one(3, A, this.a, this.s.set(size, size, size));
  }
  /** m: the man as troops.js keeps him; data: the bones of the crowd; his chest carries the tube until it stands before him */
  put(m, data, rig, size, field, dt) {
    const u = m.u, o = (m.row * 17 + 2) * 12, J = rig.J.spine, k = ease(u.set), S = this.s.set(size, size, size), W = (x, y, z, v) => v.set(data[o] * x + data[o + 1] * y + data[o + 2] * z + data[o + 3], data[o + 4] * x + data[o + 5] * y + data[o + 6] * z + data[o + 7], data[o + 8] * x + data[o + 9] * y + data[o + 10] * z + data[o + 11]), t = m.mo ||= { tip: new V3(), dir: new V3(), at: new V3(), q: new Q(), p: new V3(), size: 1, set: 0 };
    const A = W(J[0] - .115, J[1] - .15, -.13, this.r[0]), B = W(J[0] - .115, J[1] + .30, .17, this.r[1]).sub(A).normalize(); this.a.setFromUnitVectors(X, B);
    const c = Math.cos(u.a), s = Math.sin(u.a), gx = u.x + c * AT * size, gz = u.z + s * AT * size, gy = Math.max(u.y - .06, Math.min(u.y + .06, field.ground(gx, gz))); this.c.setFromAxisAngle(Y, -u.a); this.b.copy(this.c).multiply(this.q0 ||= new Q().setFromAxisAngle(Z, UP));
    this.p.copy(A).lerp(this.q.set(gx, gy + .02 * size, gz), k); this.p.y += Math.sin(Math.PI * k) * .18 * size; this.a.slerp(this.b, k); t.dir.set(1, 0, 0).applyQuaternion(this.a); this.p.addScaledVector(t.dir, -.03 * size * (m.kick || 0)); t.tip.copy(this.p).addScaledVector(t.dir, LEN * size); this.one(0, this.p, this.a, S);
    if (u.set > .55) { const g = ease(Math.min(1, (u.set - .55) / .45)); this.q.set(u.x, gy, u.z); this.one(1, this.q, this.c, S.setScalar(size * (.4 + .6 * g))); S.setScalar(size); }
    if (u.mode === 'mload') { this.p.copy(t.tip).addScaledVector(t.dir, .07 * size); this.c.setFromUnitVectors(X, t.dir); this.one(2, this.p, this.c, S); }
    t.at.set(u.x, gy, u.z); t.a = u.a; t.q.copy(this.a); t.p.copy(this.p); t.size = size; t.set = u.set;
  }
  /** the man is dead: a mortar that stood goes on standing, one on his back lies on the ground */
  left(m) { const t = m.mo, S = this.s.setScalar(t.size); this.c.setFromAxisAngle(Y, -t.a); if (t.set > .9) { this.b.copy(this.c).multiply(this.q0); this.one(0, this.p.set(t.at.x + Math.cos(t.a) * AT * t.size, t.at.y + .02 * t.size, t.at.z + Math.sin(t.a) * AT * t.size), this.b, S); this.one(1, t.at, this.c, S); } else if (!m.gone) this.one(0, this.p.set(t.at.x, t.at.y + .03 * t.size, t.at.z), this.c, S); }
}
