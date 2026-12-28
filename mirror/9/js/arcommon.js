// Shared by ar.js (8th Wall) and replay.js (recorded takes): crop, projection, table ray, light meter, small maths.
// Conventions: world right-handed, y up; camera looks down -z; matrices column-major; quaternions [x,y,z,w].

export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};

export function quatMul(a, b) {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
}
export function quatRotate(q, v) {
  const [x, y, z, w] = q, [a, b, c] = v;
  const tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a);
  return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx];
}
export const quatConj = (q) => [-q[0], -q[1], -q[2], q[3]];
/** the shortest turn that takes unit vector a to unit vector b */
export function quatFromTo(a, b) {
  const d = V.dot(a, b);
  if (d < -0.99999) { const ax = Math.abs(a[0]) < .9 ? V.norm(V.cross(a, [1, 0, 0])) : V.norm(V.cross(a, [0, 1, 0])); return [...ax, 0]; }
  const c = V.cross(a, b), q = [c[0], c[1], c[2], 1 + d], l = Math.hypot(...q);
  return q.map((v) => v / l);
}
export function quatFromMat4(m) {
  const m00 = m[0], m10 = m[1], m20 = m[2], m01 = m[4], m11 = m[5], m21 = m[6], m02 = m[8], m12 = m[9], m22 = m[10], t = m00 + m11 + m22;
  let q;
  if (t > 0) { const s = .5 / Math.sqrt(t + 1); q = [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, .25 / s]; }
  else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); q = [.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); q = [(m01 + m10) / s, .25 * s, (m12 + m21) / s, (m02 - m20) / s]; }
  else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); q = [(m02 + m20) / s, (m12 + m21) / s, .25 * s, (m10 - m01) / s]; }
  const l = Math.hypot(...q);
  return q.map((v) => v / l);
}
export function mat4FromPose(p, q, s = 1) {
  const [x, y, z, w] = q;
  return [(1 - 2 * (y * y + z * z)) * s, 2 * (x * y + z * w) * s, 2 * (x * z - y * w) * s, 0,
    2 * (x * y - z * w) * s, (1 - 2 * (x * x + z * z)) * s, 2 * (y * z + x * w) * s, 0,
    2 * (x * z + y * w) * s, 2 * (y * z - x * w) * s, (1 - 2 * (x * x + y * y)) * s, 0, p[0], p[1], p[2], 1];
}
export function mat4Mul(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}

/** The part of a w x h picture a canvas shows when the picture covers it (centred): { x, y, w, h } in picture pixels, y from the top. */
export function coverCrop(w, h, cw, ch) {
  const s = Math.max(cw / w, ch / h), vw = cw / s, vh = ch / s;
  return { x: (w - vw) / 2, y: (h - vh) / 2, w: vw, h: vh };
}
/** Projection (column-major) of a lens K = [fx,fy,cx,cy] in picture pixels, for the drawn crop. */
export function projectionFor(K, crop, near = .01, far = 100, out = new Float32Array(16)) {
  out.fill(0);
  out[0] = 2 * K[0] / crop.w; out[5] = 2 * K[1] / crop.h;
  out[8] = 1 - 2 * (K[2] - crop.x) / crop.w; out[9] = 2 * (K[3] - crop.y) / crop.h - 1;
  out[10] = -(far + near) / (far - near); out[11] = -1; out[14] = -2 * far * near / (far - near);
  return out;
}
/** mat3 (column-major) canvas uv (0..1, y UP as gl_Position*.5+.5) -> texture uv. topFirst: the texture's first row is the picture's top row. */
export function uvFor(crop, w, h, topFirst, out = new Float32Array(9)) {
  const sx = crop.w / w, sy = crop.h / h, ox = crop.x / w, top = crop.y / h;
  out.fill(0); out[8] = 1; out[0] = sx; out[6] = ox;
  if (topFirst) { out[4] = -sy; out[7] = top + sy; } else { out[4] = sy; out[7] = 1 - top - sy; }
  return out;
}

/** Ray of a canvas point (x01 right, y01 DOWN, as a touch) to the plane y = 0; null when it points past the horizon. */
export function rayToTable(f, x01, y01) {
  const P = f.projection, nx = x01 * 2 - 1, ny = 1 - y01 * 2;
  const d = quatRotate(f.quaternion, [(nx + P[8]) / P[0], (ny + P[9]) / P[5], -1]);
  if (d[1] > -1e-4) return null;
  const t = -f.position[1] / d[1];
  return t > 0 ? [f.position[0] + d[0] * t, 0, f.position[2] + d[2] * t] : null;
}

/** Mean light of the picture, smoothed: { intensity 0..1 (linear luminance), r, g, b (its colour: linear, luminance 1), w: [r, g, b] the colour of the lamp itself } */
export class LightMeter {
  constructor() {
    this.c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(16, 16) : Object.assign(document.createElement('canvas'), { width: 16, height: 16 });
    this.x = this.c.getContext('2d', { willReadFrequently: true });
    this.value = { intensity: .25, r: 1, g: 1, b: 1, w: [1, 1, 1] }; this.n = 0;
  }
  /** source: video, canvas or ImageBitmap */
  measure(source) {
    try { this.x.drawImage(source, 0, 0, 16, 16); this.pixels(this.x.getImageData(0, 0, 16, 16).data); } catch { /* the picture is not ready */ }
    return this.value;
  }
  pixels(d) {
    let r = 0, g = 0, b = 0; const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) { r += (d[i] / 255) ** 2.2; g += (d[i + 1] / 255) ** 2.2; b += (d[i + 2] / 255) ** 2.2; }
    r /= n; g /= n; b /= n;
    // a brown floor is no brown lamp: the brightest places say more about the light than the mean does
    const W = [0, 1, 2].map((c) => { let s = 0; for (let i = c; i < d.length; i += 4) s += (d[i] / 255) ** 11; return (s / n) ** .2 + 1e-4; }), wl = .2126 * W[0] + .7152 * W[1] + .0722 * W[2];
    const L = Math.max(1e-4, .2126 * r + .7152 * g + .0722 * b), k = this.n++ ? .15 : 1, v = this.value;
    v.intensity += (L - v.intensity) * k; v.r += (r / L - v.r) * k; v.g += (g / L - v.g) * k; v.b += (b / L - v.b) * k; W.forEach((q, c) => { v.w[c] += (q / wl - v.w[c]) * k; });
    return v;
  }
}

/** Surface JSON (base64 arrays) -> Surface; moves it into the locked world when `lock` (column-major 4x4) is given. */
export function surfaceFromJson(j, lock = null) {
  const b = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  return { ...j, toWorld: lock ? mat4Mul(lock, j.toWorld) : j.toWorld.slice(), height: new Float32Array(b(j.height).buffer), mask: b(j.mask), confidence: new Float32Array(b(j.confidence).buffer) };
}
export function surfaceToJson(s) {
  const b = (a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(t); };
  return { ...s, toWorld: [...s.toWorld], height: b(s.height), mask: b(s.mask), confidence: b(s.confidence) };
}

export class ArError extends Error { constructor(code, message, cause) { super(message || code); this.name = 'ArError'; this.code = code; if (cause) this.cause = cause; } }
