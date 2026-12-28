// The body of one soldier, worked out by hand every frame: no recorded clips. A pose is a short list of numbers (where the hips, the feet and the rifle are, how the
// chest and the head turn); poses are mixed by mixing the numbers, and the knees and elbows follow from them. Everything is in body heights: x forward, y up, z right.
// Every bone ends as three rows of a matrix (rest -> world) in one float picture that the vertex shader reads.

export const BONES = 17;                                  // pelvis belly chest head | arm fore hand (left, right) | thigh shin foot (left, right) | weapon
export const P = { px: 0, py: 1, pz: 2, pYaw: 3, pPit: 4, pRol: 5, cYaw: 6, cPit: 7, cRol: 8, hYaw: 9, hPit: 10, hRol: 11, lx: 12, ly: 13, lz: 14, lPit: 15, lYaw: 16, lOut: 17, rx: 18, ry: 19, rz: 20, rPit: 21, rYaw: 22, rOut: 23, gx: 24, gy: 25, gz: 26, gYaw: 27, gPit: 28, gRol: 29, onL: 30, onR: 31, ax: 32, ay: 33, az: 34, bx: 35, by: 36, bz: 37, eL: 38, eR: 39 }, N = 40;
const mk = o => { const v = new Float32Array(N); v[P.onL] = v[P.onR] = 1; v[P.ax] = .05; v[P.ay] = -.3; v[P.az] = -.2; v[P.bx] = .05; v[P.by] = -.3; v[P.bz] = .2; for (const k in o) v[P[k]] = o[k]; return v; };
const A = .072;                                           // ankle above the sole

export const POSES = {
  // rifle at the shoulder, left foot forward
  aim: mk({ px: -.01, py: -.045, pYaw: .55, pPit: .04, cYaw: .42, cPit: .13, hYaw: .04, hPit: .06, hRol: .16, lx: .115, ly: A, lz: -.075, lYaw: -.05, lOut: -.15, rx: -.135, ry: A + .01, rz: .075, rYaw: .75, rPit: .1, rOut: .5, gx: .125, gy: .135, gz: .055, eL: .25, eR: .85 }),
  // one knee on the ground
  kneel: mk({ px: -.03, py: -.235, pYaw: .45, pPit: .08, cYaw: .36, cPit: .16, hYaw: .04, hPit: .06, hRol: .16, lx: .165, ly: A, lz: -.075, lYaw: -.05, lOut: -.12, rx: -.225, ry: .085, rz: .075, rPit: 1.05, rYaw: .1, rOut: .35, gx: .13, gy: .13, gz: .055, eL: .1, eR: .7 }),
  // small behind cover: head down, rifle held close
  duck: mk({ px: -.05, py: -.275, pYaw: .25, pPit: .42, cYaw: .15, cPit: .74, hYaw: 0, hPit: .42, lx: .12, ly: A, lz: -.08, lOut: -.3, rx: -.21, ry: .085, rz: .07, rPit: 1.05, rOut: .3, gx: .115, gy: .02, gz: .05, gYaw: -.75, gPit: .9, eL: .2, eR: .4 }),
  // upright, rifle low, looking round
  ready: mk({ py: -.012, pYaw: .1, cYaw: .05, cPit: .06, lx: .03, ly: A, lz: -.085, lYaw: -.15, rx: -.03, ry: A, rz: .085, rYaw: .2, gx: .115, gy: .005, gz: .055, gYaw: -.85, gPit: -.5, eL: .3, eR: .5 }),
  // tube on the right shoulder
  tube: mk({ px: -.03, py: -.235, pYaw: .25, pPit: .02, cYaw: .12, cPit: .04, hYaw: .02, hPit: .03, hRol: .12, lx: .165, ly: A, lz: -.075, lOut: -.12, rx: -.225, ry: .085, rz: .085, rPit: 1.05, rOut: .35, gx: .105, gy: .155, gz: .085, eL: .15, eR: .6 }),
  // flat on the belly, hands over the head
  flat: mk({ px: -.02, py: -.425, pPit: 1.5, cPit: 1.42, hPit: 1.0, lx: -.44, ly: .055, lz: -.09, lPit: 1.45, lYaw: -.4, rx: -.42, ry: .055, rz: .11, rPit: 1.45, rYaw: .4, rOut: .4, gx: .16, gy: -.035, gz: .17, gYaw: .25, onL: 0, onR: 0, ax: .26, ay: -.03, az: -.05, bx: .25, by: -.03, bz: .07, eL: 1.2, eR: 1.2 }),
  // flat, the rifle in front of him on both elbows, looking along it
  prone: mk({ px: -.05, py: -.425, pPit: 1.5, cPit: 1.2, hPit: .12, lx: -.47, ly: .055, lz: -.13, lPit: 1.45, lYaw: -.5, lOut: -.3, rx: -.45, ry: .055, rz: .17, rPit: 1.45, rYaw: .5, rOut: .5, gx: .335, gy: .075, gz: .05, eL: .55, eR: .9 }),
  // one knee down, both hands on the controls before his chest, the rifle on his back
  pilot: mk({ px: -.03, py: -.235, pYaw: .1, pPit: .1, cYaw: .02, cPit: .16, hPit: .34, lx: .165, ly: A, lz: -.075, lYaw: -.05, lOut: -.12, rx: -.225, ry: .085, rz: .075, rPit: 1.05, rYaw: .1, rOut: .35, onL: 0, onR: 0, ax: .175, ay: .035, az: -.055, bx: .175, by: .035, bz: .055, eL: .6, eR: .6, gx: -.105, gy: .03, gz: .02, gPit: 1.25, gYaw: .1 }),
  // the man with the mortar, the rifle on his back: a hand on the tube; a bomb held over the muzzle; bent down, hands at the ears, while it fires
  mortar: mk({ px: -.05, py: -.235, pYaw: .1, pPit: .12, cYaw: .02, cPit: .22, hPit: .1, lx: .12, ly: A, lz: -.12, lYaw: -.2, lOut: -.3, rx: -.225, ry: .085, rz: .09, rPit: 1.05, rYaw: .1, rOut: .4, onL: 0, onR: 0, ax: .17, ay: -.15, az: -.045, bx: .14, by: -.13, bz: .085, eL: .6, eR: .6, gx: -.105, gy: .03, gz: .02, gPit: 1.25, gYaw: .1 }),
  mload: mk({ px: -.04, py: -.225, pYaw: .1, pPit: .16, cYaw: -.16, cPit: .32, hPit: .06, lx: .12, ly: A, lz: -.12, lYaw: -.2, lOut: -.3, rx: -.225, ry: .085, rz: .09, rPit: 1.05, rYaw: .1, rOut: .4, onL: 0, onR: 0, ax: .17, ay: -.15, az: -.045, bx: .27, by: .115, bz: .03, eL: .6, eR: .8, gx: -.105, gy: .03, gz: .02, gPit: 1.25, gYaw: .1 }),
  mdown: mk({ px: -.10, py: -.265, pYaw: .1, pPit: .3, cYaw: .1, cPit: .62, hYaw: .25, hPit: .62, lx: .10, ly: A, lz: -.12, lYaw: -.2, lOut: -.3, rx: -.25, ry: .085, rz: .09, rPit: 1.05, rYaw: .1, rOut: .4, onL: 0, onR: 0, ax: .12, ay: .17, az: -.095, bx: .12, by: .17, bz: .095, eL: 1, eR: 1, gx: -.105, gy: .03, gz: .02, gPit: 1.25, gYaw: .1 }),
  pick: mk({ px: -.04, py: -.2, pPit: .6, cPit: 1.05, hPit: .6, lx: .13, ly: A, lz: -.08, rx: -.18, ry: .085, rz: .08, rPit: .9, rOut: .3, onL: 0, onR: 1, ax: .2, ay: -.24, az: -.02, gx: .1, gy: -.1, gz: .08, gYaw: -.5, gPit: -.2 }),
};
// the ways to fall: [seconds, pose] after the pose of that moment
const D = {
  back: [[.20, { px: -.06, py: -.09, pPit: -.28, cPit: -.5, hPit: -.75, lx: .10, ly: A, lz: -.09, rx: .02, ry: A, rz: .1, gx: .13, gy: .06, gz: .09, gYaw: -.5, gPit: .6, onL: 0, ax: .16, ay: .05, az: -.22 }],
    [.56, { px: -.20, py: -.33, pPit: -1.05, cPit: -1.15, hPit: -.9, lx: .19, ly: A + .02, lz: -.1, lPit: -.3, lOut: -.4, rx: .16, ry: A, rz: .12, rOut: .4, onL: 0, onR: 0, ax: -.05, ay: .12, az: -.3, bx: 0, by: .13, bz: .3, gx: .1, gy: -.02, gz: .28, gYaw: .7, gRol: 1 }],
    [.74, { px: -.24, py: -.42, pPit: -1.5, cPit: -1.42, hPit: -1.2, lx: .19, ly: .06, lz: -.11, lPit: -1.0, lYaw: -.5, lOut: -.5, rx: .04, ry: A, rz: .1, rPit: -.2, rOut: .55, onL: 0, onR: 0, ax: -.10, ay: -.075, az: -.32, bx: .02, by: -.085, bz: .33, gx: .12, gy: -.10, gz: .30, gYaw: 1.0, gRol: 1.45 }]],
  front: [[.24, { px: .02, py: -.18, pPit: .25, cPit: .55, cRol: .1, hPit: .8, lx: .08, ly: A, lz: -.08, rx: -.18, ry: .1, rz: .08, rPit: .9, gx: .12, gy: -.06, gz: .05, gYaw: -.7, gPit: -.7 }],
    [.52, { px: .07, py: -.30, pPit: .7, cPit: 1.15, hPit: 1.0, lx: -.17, ly: .085, lz: -.08, lPit: 1.1, rx: -.24, ry: .08, rz: .09, rPit: 1.2, onL: 0, onR: 0, ax: .24, ay: -.05, az: -.12, bx: .15, by: -.12, bz: .18, gx: .2, gy: -.17, gz: .1, gYaw: -.6, gRol: 1 }],
    [.78, { px: .10, py: -.425, pPit: 1.5, cPit: 1.5, hPit: 1.35, hYaw: .5, lx: -.32, ly: .055, lz: -.11, lPit: 1.45, lYaw: -.5, rx: -.22, ry: .055, rz: .17, rPit: 1.45, rYaw: .5, rOut: .9, onL: 0, onR: 0, ax: .18, ay: -.045, az: -.21, bx: -.1, by: -.05, bz: .26, gx: .3, gy: -.05, gz: .12, gYaw: -.9, gRol: 1.45, eL: 1.2, eR: 1.2 }]],
  side: [[.22, { px: 0, py: -.12, pRol: .2, cRol: .5, cPit: .2, hRol: .6, lx: .09, ly: A, lz: -.06, rx: -.07, ry: A, rz: .09, gx: .1, gy: .02, gz: .1, gPit: -.7 }],
    [.52, { px: .01, py: -.32, pz: .13, pRol: 1.0, cRol: 1.15, cPit: .3, hRol: .9, hPit: .4, lx: .1, ly: .085, lz: -.02, rx: -.05, ry: .06, rz: .02, onL: 0, onR: 0, ax: .2, ay: .02, az: -.05, bx: .18, by: -.04, bz: .16, gx: .22, gy: -.12, gz: .16, gYaw: -.3, gRol: 1 }],
    [.74, { px: .02, py: -.415, pz: .2, pRol: 1.42, cRol: 1.38, cPit: .28, hRol: 1.25, hPit: .5, lx: .19, ly: .12, lz: .00, lPit: .5, rx: .06, ry: .05, rz: -.09, rPit: .3, onL: 0, onR: 0, ax: .24, ay: -.03, az: .06, bx: .22, by: -.055, bz: .2, gx: .33, gy: -.075, gz: .1, gYaw: .5, gRol: 1.45 }]],
};
export const FALLS = Object.fromEntries(Object.entries(D).map(([k, L]) => [k, L.map(([t, o]) => [t, mk(o)])]));
export const FALL_NAMES = Object.keys(FALLS);

const T2 = Math.PI * 2, ss = (a, b, x) => { x = x < a ? 0 : x > b ? 1 : (x - a) / (b - a); return x * x * (3 - 2 * x); };
export const STROKE = .47, STANCE = .34;                  // how far a foot carries the body, and for which share of the cycle
/** body heights covered in one whole cycle: turns speed into steps, so that the feet do not slide */
export const CYCLE = STROKE / STANCE;
function foot(v, k, f, crouch, side) {                    // k = where this leg's numbers start, f = 0 at touch-down
  let x, y, pit; const h = STROKE / 2;
  if (f < STANCE) { const s = f / STANCE; x = h - STROKE * s; const lift = ss(.55, 1, s); y = A + .045 * lift; pit = -.12 * (1 - ss(0, .2, s)) + .75 * lift; }
  else { const s = (f - STANCE) / (1 - STANCE), e = s * s * (3 - 2 * s); x = -h + STROKE * (e * 1.0 + .10 * Math.sin(Math.PI * s)); y = A + .045 * (1 - s) + (.25 - .1 * crouch) * Math.sin(Math.PI * Math.min(1, s * 1.08)) ** 1.1 * (1 - .45 * s); pit = .75 + .55 * Math.sin(Math.PI * s) - .87 * ss(.25, .95, s); }
  v[k] = x; v[k + 1] = y; v[k + 2] = side * .045; v[k + 3] = pit; v[k + 4] = side * .06; v[k + 5] = side * .06;
}
/** running: f = place in the cycle 0..1, fast 0..1, crouch 0..1 (bent low under fire) */
export function run(v, f, fast, crouch) {
  foot(v, P.lx, f, crouch, -1); foot(v, P.rx, (f + .5) % 1, crouch, 1); const c = Math.cos(T2 * f), b = Math.cos(2 * T2 * (f - .42));
  v[P.px] = -.01; v[P.py] = -.042 - .06 * crouch + .021 * b; v[P.pz] = -.012 * Math.cos(T2 * (f - .17)); v[P.pYaw] = .17 * c; v[P.pPit] = .12 + .08 * fast + .1 * crouch; v[P.pRol] = .05 * Math.cos(T2 * (f - .17));
  v[P.cYaw] = .06 - .16 * c; v[P.cPit] = .22 + .16 * fast + .24 * crouch; v[P.cRol] = -.04 * Math.cos(T2 * (f - .17)); v[P.hYaw] = 0; v[P.hPit] = .06 + .05 * crouch; v[P.hRol] = 0;
  v[P.gx] = .118 + .008 * b; v[P.gy] = .0 + .012 * Math.cos(2 * T2 * (f - .36)); v[P.gz] = .055 - .02 * c; v[P.gYaw] = -.82 + .07 * c; v[P.gPit] = -.36 + .05 * b; v[P.gRol] = .25; v[P.onL] = v[P.onR] = 1; v[P.eL] = .3; v[P.eR] = .55; v[P.ax] = .05; v[P.ay] = -.3; v[P.az] = -.2; v[P.bx] = .05; v[P.by] = -.3; v[P.bz] = .2; return v;
}
/** body heights covered in one cycle of crawling */
export const CRAWL = .62;
/** crawling: elbows and knees by turns, the rifle carried across the forearm */
export function crawl(v, f) {
  const c = Math.cos(T2 * f), s = Math.sin(T2 * f), leg = (k, q, side) => { const p = .5 + .5 * Math.cos(T2 * q); v[k] = -.43 + .20 * p; v[k + 1] = .055 + .02 * p; v[k + 2] = side * (.12 + .12 * p); v[k + 3] = 1.4; v[k + 4] = side * (.45 + .4 * p); v[k + 5] = side * (.5 + .9 * p); };
  v[P.px] = -.03; v[P.py] = -.415 + .012 * Math.abs(s); v[P.pz] = .015 * s; v[P.pYaw] = .13 * c; v[P.pPit] = 1.46; v[P.pRol] = .10 * c; v[P.cYaw] = -.16 * c; v[P.cPit] = 1.28; v[P.cRol] = -.12 * c; v[P.hYaw] = .08 * s; v[P.hPit] = .38; v[P.hRol] = 0; leg(P.lx, f, -1); leg(P.rx, f + .5, 1);
  v[P.onL] = 0; v[P.onR] = 1; v[P.ax] = .27 - .10 * c; v[P.ay] = -.035 + .03 * Math.max(0, s); v[P.az] = -.13; v[P.gx] = .25 + .09 * c; v[P.gy] = -.005 + .03 * Math.max(0, -s); v[P.gz] = .10; v[P.gYaw] = -.75; v[P.gPit] = .04; v[P.gRol] = .3; v[P.eL] = 1.0; v[P.eR] = 1.0; v[P.bx] = .2; v[P.by] = -.03; v[P.bz] = .14; return v;
}
// a grenade thrown overarm: [seconds, pose]; it leaves the hand at .42
const TH = [[.24, { px: -.05, py: -.05, pYaw: .75, pPit: -.08, cYaw: 1.0, cPit: -.16, cRol: .22, hYaw: .1, hPit: -.05, lx: .20, ly: A + .02, lz: -.08, rx: -.17, ry: A + .01, rz: .09, rYaw: .7, rPit: .15, rOut: .5, onL: 1, onR: 0, bx: -.22, by: .24, bz: .24, gx: .13, gy: .03, gz: -.10, gYaw: -.5, gPit: -.4, eL: .3, eR: .9 }],
  [.42, { px: .04, py: -.05, pYaw: .1, pPit: .14, cYaw: -.22, cPit: .30, cRol: -.10, hYaw: 0, hPit: .02, lx: .21, ly: A, lz: -.08, rx: -.20, ry: A + .035, rz: .08, rYaw: .4, rPit: .55, onL: 1, onR: 0, bx: .22, by: .40, bz: .10, gx: .06, gy: .0, gz: -.10, gYaw: -.6, gPit: -.6, eL: .3, eR: .7 }],
  [.60, { px: .07, py: -.08, pYaw: -.1, pPit: .24, cYaw: -.5, cPit: .55, cRol: -.12, hPit: .1, lx: .21, ly: A, lz: -.08, rx: -.18, ry: A + .05, rz: .08, rYaw: .3, rPit: .8, onL: 1, onR: 0, bx: .22, by: -.02, bz: -.06, gx: .05, gy: -.02, gz: -.10, gYaw: -.6, gPit: -.7, eL: .3, eR: .6 }]].map(([t, o]) => [t, mk(o)]);
export function throwing(v, from, t) { let i = 0; while (i < TH.length && t > TH[i][0]) i++; if (i >= TH.length) { const k = Math.min(1, (t - .60) / .28); return mix(v, TH[2][1], POSES.ready, k * k * (3 - 2 * k)); } const t0 = i ? TH[i - 1][0] : 0, k = (t - t0) / (TH[i][0] - t0); return mix(v, i ? TH[i - 1][1] : from, TH[i][1], i === 1 ? k * k : k * k * (3 - 2 * k)); }
export const mix = (o, a, b, k) => { for (let i = 0; i < N; i++) o[i] = a[i] + (b[i] - a[i]) * k; return o; };
export const copy = (o, a) => { o.set(a); return o; };
export const fresh = () => new Float32Array(N);

// ---- from the numbers to the bones ----
const F = n => new Float32Array(n), Fp = F(9), Fb = F(9), Fc = F(9), Fh = F(9), Ff = F(9), Fg = F(9), B0 = F(9), B1 = F(9);
function frame(o, yaw, pit, rol) {                        // columns: forward, up, right
  const cp = Math.cos(pit), sp = Math.sin(pit), cr = Math.cos(rol), sr = Math.sin(rol), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const ux = sp * cr, uy = cp * cr, uz = sr, rx = -sp * sr, ry = -cp * sr, rz = cr;
  o[0] = cp * cy; o[1] = -sp; o[2] = cp * sy; o[3] = ux * cy - uz * sy; o[4] = uy; o[5] = ux * sy + uz * cy; o[6] = rx * cy - rz * sy; o[7] = ry; o[8] = rx * sy + rz * cy;
}
export class Rig {
  /** J: the joints of the model in its rest pose, grips: where the hands hold each weapon ([fore-end x, y, z]) */
  constructor(J, grips) {
    this.J = J; this.grips = grips; const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); this.legs = [d(J.hipL, J.kneeL), d(J.kneeL, J.ankleL)]; this.arms = [d(J.shL, J.elL), d(J.elL, J.wrL)];
    const basis = (a, b, pole) => { const D = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...D); for (let i = 0; i < 3; i++) D[i] /= l; const h = cross(D, pole), m = Math.hypot(...h); for (let i = 0; i < 3; i++) h[i] /= m; const t = cross(D, h); return Float32Array.from([...D, ...h, ...t]); };
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], X = [1, 0, 0], Xb = [-1, 0, 0];
    this.rest = { thL: basis(J.hipL, J.kneeL, X), shL: basis(J.kneeL, J.ankleL, X), thR: basis(J.hipR, J.kneeR, X), shR: basis(J.kneeR, J.ankleR, X), uaL: basis(J.shL, J.elL, Xb), faL: basis(J.elL, J.wrL, Xb), uaR: basis(J.shR, J.elR, Xb), faR: basis(J.elR, J.wrR, Xb) };
    this.low = 0; this.tip = [0, 0, 0]; this.W = F(12);
  }
  // x' = S (R (x - j0) + j) + T, S R = the body's own frame W (columns scaled) and place
  put(out, o, bone, R, j0, x, y, z) {
    const W = this.W, i = o + bone * 12;
    for (let r = 0; r < 3; r++) {
      const a = W[r], b = W[3 + r], c = W[6 + r], m0 = a * R[0] + b * R[1] + c * R[2], m1 = a * R[3] + b * R[4] + c * R[5], m2 = a * R[6] + b * R[7] + c * R[8];
      out[i + r * 4] = m0; out[i + r * 4 + 1] = m1; out[i + r * 4 + 2] = m2; out[i + r * 4 + 3] = a * x + b * y + c * z + W[9 + r] - m0 * j0[0] - m1 * j0[1] - m2 * j0[2];
    }
  }
  bone(out, o, b, rest, dx, dy, dz, hx, hy, hz, j0, x, y, z) {   // the rest basis turned onto (d, h, d x h)
    const tx = dy * hz - dz * hy, ty = dz * hx - dx * hz, tz = dx * hy - dy * hx, r = rest, R = B0;
    for (let c = 0; c < 3; c++) { const p = r[c], q = r[3 + c], s = r[6 + c]; R[c * 3] = dx * p + hx * q + tx * s; R[c * 3 + 1] = dy * p + hy * q + ty * s; R[c * 3 + 2] = dz * p + hz * q + tz * s; }
    this.put(out, o, b, R, j0, x, y, z); return R;
  }
  // two bones from a to t, bending towards the pole
  limb(out, o, b, r1, r2, j1, j2, L, ax, ay, az, tx, ty, tz, px, py, pz, hand, j3) {
    let dx = tx - ax, dy = ty - ay, dz = tz - az, d = Math.hypot(dx, dy, dz) || 1e-6; dx /= d; dy /= d; dz /= d; const l1 = L[0], l2 = L[1]; d = Math.min(d, (l1 + l2) * .999); d = Math.max(d, Math.abs(l1 - l2) * 1.02 + .02);
    let hx = dy * pz - dz * py, hy = dz * px - dx * pz, hz = dx * py - dy * px, h = Math.hypot(hx, hy, hz); if (h < 1e-4) { hx = 0; hy = 0; hz = 1; h = 1; } hx /= h; hy /= h; hz /= h;
    const nx = hy * dz - hz * dy, ny = hz * dx - hx * dz, nz = hx * dy - hy * dx, c = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))), s = Math.sqrt(1 - c * c);   // n: where the knee goes
    const kx = ax + (dx * c + nx * s) * l1, ky = ay + (dy * c + ny * s) * l1, kz = az + (dz * c + nz * s) * l1, ex = ax + dx * d, ey = ay + dy * d, ez = az + dz * d;
    this.bone(out, o, b, r1, (kx - ax) / l1, (ky - ay) / l1, (kz - az) / l1, hx, hy, hz, j1, ax, ay, az); const R = this.bone(out, o, b + 1, r2, (ex - kx) / l2, (ey - ky) / l2, (ez - kz) / l2, hx, hy, hz, j2, kx, ky, kz);
    if (hand) this.put(out, o, b + 2, R, j3, ex, ey, ez); return [ex, ey, ez];
  }
  /** root: x y z of the ground under the body, heading a (forward = cos a, sin a), size, optional tumble = [axis x, axis z, angle] about the hips */
  solve(v, out, row, x, y, z, a, size, kind = 0, tum = null) {
    const J = this.J, o = row * BONES * 12, W = this.W, c = Math.cos(a) * size, s = Math.sin(a) * size;
    W[0] = c; W[1] = 0; W[2] = s; W[3] = 0; W[4] = size; W[5] = 0; W[6] = -s; W[7] = 0; W[8] = c; W[9] = x; W[10] = y; W[11] = z;
    if (tum && tum[2]) { const ca = Math.cos(tum[2]), sa = Math.sin(tum[2]), X = tum[0], Z = tum[1], hy = (J.pel[1] + v[P.py]) * size; const rot = (i) => { const p = W[i], q = W[i + 1], r = W[i + 2], d = (p * X + r * Z) * (1 - ca); W[i] = p * ca - Z * q * sa + X * d; W[i + 1] = q * ca + (Z * p - X * r) * sa; W[i + 2] = r * ca + X * q * sa + Z * d; }; rot(0); rot(3); rot(6); W[9] = x - W[3] / size * hy; W[10] = y + hy - W[4] / size * hy; W[11] = z - W[5] / size * hy; }
    frame(Fp, v[3], v[4], v[5]); frame(Fc, v[6], v[7], v[8]); frame(Fh, v[9], v[10], v[11]);
    // belly = half way between hips and chest
    for (let i = 0; i < 9; i++) Fb[i] = Fp[i] + Fc[i]; let l = Math.hypot(Fb[3], Fb[4], Fb[5]) || 1; Fb[3] /= l; Fb[4] /= l; Fb[5] /= l; let d = Fb[0] * Fb[3] + Fb[1] * Fb[4] + Fb[2] * Fb[5]; Fb[0] -= d * Fb[3]; Fb[1] -= d * Fb[4]; Fb[2] -= d * Fb[5]; l = Math.hypot(Fb[0], Fb[1], Fb[2]) || 1; Fb[0] /= l; Fb[1] /= l; Fb[2] /= l; Fb[6] = Fb[1] * Fb[5] - Fb[2] * Fb[4]; Fb[7] = Fb[2] * Fb[3] - Fb[0] * Fb[5]; Fb[8] = Fb[0] * Fb[4] - Fb[1] * Fb[3];
    const at = (R, j, k, x, y, z) => { const a = j[0] - k[0], b = j[1] - k[1], c = j[2] - k[2]; return [x + R[0] * a + R[3] * b + R[6] * c, y + R[1] * a + R[4] * b + R[7] * c, z + R[2] * a + R[5] * b + R[8] * c]; };
    const px = J.pel[0] + v[0], py = J.pel[1] + v[1], pz = J.pel[2] + v[2]; this.put(out, o, 0, Fp, J.pel, px, py, pz);
    const w = at(Fp, J.waist, J.pel, px, py, pz); this.put(out, o, 1, Fb, J.waist, ...w); const q = at(Fb, J.spine, J.waist, ...w); this.put(out, o, 2, Fc, J.spine, ...q); const n = at(Fc, J.neck, J.spine, ...q); this.put(out, o, 3, Fh, J.neck, ...n);
    // legs: the knee looks where the hips look, turned out a little
    const R = this.rest, leg = (b, hip, knee, ank, r1, r2, k) => { const h = at(Fp, hip, J.pel, px, py, pz), O = v[k + 5], ux = Fp[0] + Fp[6] * O, uy = Fp[1] + Fp[7] * O, uz = Fp[2] + Fp[8] * O, e = this.limb(out, o, b, r1, r2, hip, knee, this.legs, h[0], h[1], h[2], v[k], v[k + 1], v[k + 2] + (b < 13 ? J.ankleL[2] * .55 : J.ankleR[2] * .55), ux, uy, uz); frame(Ff, v[k + 4] + v[3] * .5, v[k + 3], 0); this.put(out, o, b + 2, Ff, ank, ...e); };
    leg(10, J.hipL, J.kneeL, J.ankleL, R.thL, R.shL, P.lx); leg(13, J.hipR, J.kneeR, J.ankleR, R.thR, R.shR, P.rx);
    // weapon, then the arms that hold it
    frame(Fg, v[27], -v[28], v[29]); const gx = q[0] + v[24], gy = q[1] + v[25], gz = q[2] + v[26]; this.put(out, o, 16, Fg, [0, 0, 0], gx, gy, gz); const G = this.grips[kind], g = (p) => [gx + Fg[0] * p[0] + Fg[3] * p[1] + Fg[6] * p[2], gy + Fg[1] * p[0] + Fg[4] * p[1] + Fg[7] * p[2], gz + Fg[2] * p[0] + Fg[5] * p[1] + Fg[8] * p[2]];
    const arm = (b, sh, el, wr, r1, r2, on, hold, k, side, E) => { const s = at(Fc, sh, J.spine, ...q), t = g(hold), X = q[0] + v[k], Y = q[1] + v[k + 1], Z = q[2] + v[k + 2]; const up = E, pxx = Fc[6] * side * up - Fc[3] * .8 - Fc[0] * .25, pyy = Fc[7] * side * up - Fc[4] * .8 - Fc[1] * .25, pzz = Fc[8] * side * up - Fc[5] * .8 - Fc[2] * .25; this.limb(out, o, b, r1, r2, sh, el, this.arms, s[0], s[1], s[2], X + (t[0] - X) * on, Y + (t[1] - Y) * on, Z + (t[2] - Z) * on, pxx, pyy, pzz, true, wr); };
    arm(4, J.shL, J.elL, J.wrL, R.uaL, R.faL, v[P.onL], G.left, P.ax, -1, v[P.eL]); arm(7, J.shR, J.elR, J.wrR, R.uaR, R.faR, v[P.onR], G.right, P.bx, 1, v[P.eR]);
    const m = g(G.tip); for (let r = 0; r < 3; r++) this.tip[r] = W[r] * m[0] + W[3 + r] * m[1] + W[6 + r] * m[2] + W[9 + r]; return this.tip;
  }
}
