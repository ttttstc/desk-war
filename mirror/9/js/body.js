// One soldier as a mesh: smooth limbs that bend at the joints, helmet, vest, pack, boots, and his weapons (the shader shows the one in his hands).
// A stand-in built from plain shapes; a generated model takes its place through the same six arrays and the same joints. Body heights: x forward, y up, z right.
const L = (a, b, k) => a + (b - a) * k;
export const JOINTS = {
  pel: [0, .53, 0], waist: [0, .60, 0], spine: [0, .69, 0], neck: [.006, .842, 0],
  shL: [0, .785, -.108], elL: [-.006, .668, -.212], wrL: [.018, .562, -.305], shR: [0, .785, .108], elR: [-.006, .668, .212], wrR: [.018, .562, .305],
  hipL: [0, .51, -.056], kneeL: [.012, .288, -.070], ankleL: [-.012, .072, -.080], hipR: [0, .51, .056], kneeR: [.012, .288, .070], ankleR: [-.012, .072, .080],
};
export const GRIPS = [{ right: [-.002, -.014, .004], left: [.135, .004, -.004], tip: [.315, .034, 0] }, { right: [.03, -.022, .004], left: [.125, -.022, -.004], tip: [.33, .045, 0] }, { right: [-.002, -.014, .004], left: [.135, .004, -.004], tip: [.505, .036, 0] }];
export const B = { pel: 0, belly: 1, chest: 2, head: 3, uaL: 4, faL: 5, haL: 6, uaR: 7, faR: 8, haR: 9, thL: 10, shL: 11, ftL: 12, thR: 13, shR: 14, ftR: 15, gun: 16 };
const hex = h => [16, 8, 0].map(s => { const c = (parseInt(h, 16) >> s & 255) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
// colours read off the picture of the soldier; the 4th number: how much of the side's colour the part takes
const C = { shirt: [...hex('b8a183'), .9], pants: [...hex('8a8470'), .8], vest: [...hex('75715a'), .5], strap: [...hex('5f5c4a'), .4], pack: [...hex('6d6a55'), .55], helmet: [...hex('a08c70'), .9], mask: [...hex('5c594c'), .2], glass: [...hex('15171a'), 0], boot: [...hex('a58a68'), .15], sole: [...hex('4d4032'), 0], glove: [...hex('575443'), .2], pad: [...hex('7d7a62'), .4], steel: [...hex('26272a'), 0], grip: [...hex('3a3a36'), 0], tube: [...hex('5b6045'), 0], sam: [...hex('474d36'), 0], mag: [...hex('303134'), 0], band: [1, 1, 1, 2] };

class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.b = []; this.i = []; }
  v(p, n, c, b, ao = 1) { const l = Math.hypot(...n) || 1; this.p.push(...p); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push(c[0] * ao, c[1] * ao, c[2] * ao, c[3]); this.b.push(...b); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  /** rings: [centre, half-width across a, half-width across b, colour, [bone, bone2, share of bone2, part], shade]; a, b: the two directions across */
  loft(R, k, a, b, { pow = 2, caps = [1, 1], turn = 0 } = {}) {
    const rows = R.map((r, q) => { const o = R[Math.max(0, q - 1)], u = R[Math.min(R.length - 1, q + 1)], row = [], A = r[6] || a, Bb = r[7] || b, ax = [A[1] * Bb[2] - A[2] * Bb[1], A[2] * Bb[0] - A[0] * Bb[2], A[0] * Bb[1] - A[1] * Bb[0]]; const len = Math.max(1e-4, Math.hypot(u[0][0] - o[0][0], u[0][1] - o[0][1], u[0][2] - o[0][2])), dir = Math.sign((u[0][0] - o[0][0]) * ax[0] + (u[0][1] - o[0][1]) * ax[1] + (u[0][2] - o[0][2]) * ax[2]) || 1;
      for (let i = 0; i < k; i++) { const t = (i + turn) / k * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = 2 / pow, x = Math.sign(c) * Math.abs(c) ** e, y = Math.sign(s) * Math.abs(s) ** e; const nx = Math.sign(c) * Math.abs(c) ** (2 - e) / r[1], ny = Math.sign(s) * Math.abs(s) ** (2 - e) / r[2], nl = Math.hypot(nx, ny) || 1, sl = -((u[1] + u[2]) - (o[1] + o[2])) / 2 / len * dir;
        row.push(this.v([0, 1, 2].map(q => r[0][q] + A[q] * x * r[1] + Bb[q] * y * r[2]), [0, 1, 2].map(q => (A[q] * nx + Bb[q] * ny) / nl + ax[q] * sl), r[3], r[4], r[5] ?? 1)); } return { row, dir, ax }; });
    for (let q = 0; q + 1 < rows.length; q++) for (let i = 0; i < k; i++) { const j = (i + 1) % k, a = rows[q].row, b = rows[q + 1].row; rows[q].dir > 0 ? (this.tri(a[i], a[j], b[j]), this.tri(a[i], b[j], b[i])) : (this.tri(a[i], b[j], a[j]), this.tri(a[i], b[i], b[j])); }
    for (const e of [0, 1]) if (caps[e]) { const r = R[e ? R.length - 1 : 0], w = rows[e ? rows.length - 1 : 0], s = (e ? 1 : -1) * w.dir, m = this.v(r[0].map((q, i) => q + w.ax[i] * s * (caps[e] === 1 ? Math.min(r[1], r[2]) * .35 : 0)), w.ax.map(q => q * s), r[3], r[4], r[5] ?? 1); for (let i = 0; i < k; i++) { const j = (i + 1) % k; s > 0 ? this.tri(w.row[i], w.row[j], m) : this.tri(w.row[j], w.row[i], m); } }
  }
  box(x, y, z, w, h, d, col, bone, ao = 1, tilt = 0) {
    const ct = Math.cos(tilt), st = Math.sin(tilt), P = (a, b, c) => { const X = a * w / 2, Y = b * h / 2; return [x + X * ct - Y * st, y + X * st + Y * ct, z + c * d / 2]; };
    for (const [n, q] of [[[1, 0, 0], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]]], [[-1, 0, 0], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]], [[0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]], [[0, -1, 0], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]], [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]], [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]]]) {
      const N = [n[0] * ct - n[1] * st, n[0] * st + n[1] * ct, n[2]], v = q.map(e => this.v(P(...e), N, col, bone, ao * (n[1] < 0 ? .7 : 1))); this.tri(v[0], v[1], v[2]); this.tri(v[0], v[2], v[3]); }
  }
}

/** fine: 1 close up, 0 for big crowds */
export function buildBody(fine = 1) {
  const g = new Builder(), J = JOINTS, k = fine ? 8 : 5, kt = fine ? 10 : 6, X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], one = b => [b, b, 0, 0], two = (a, b, s) => [a, b, s, 0];
  const at = (a, b, t) => [0, 1, 2].map(i => L(a[i], b[i], t));
  // torso: jacket and belt
  g.loft([[[0, .468, 0], .050, .072, C.pants, one(0), .6], [[0, .505, 0], .064, .094, C.pants, one(0), .8], [[0, .555, 0], .062, .090, C.pants, one(0)], [[0, .572, 0], .066, .094, C.strap, one(0)], [[0, .592, 0], .066, .093, C.strap, two(0, 1, .35)], [[0, .612, 0], .062, .088, C.shirt, two(0, 1, .7), .75], [[0, .68, 0], .066, .094, C.shirt, two(1, 2, .6)], [[0, .765, 0], .066, .112, C.shirt, one(2)], [[.002, .805, 0], .056, .098, C.shirt, one(2)], [[.004, .832, 0], .040, .050, C.shirt, two(2, 3, .3), .8], [[.008, .858, 0], .034, .036, C.mask, two(2, 3, .7), .7]], kt, X, Z, { pow: 2.4, caps: [1, 0] });
  // vest with pouches, pack
  g.loft([[[.004, .625, 0], .078, .104, C.vest, two(1, 2, .55), .75], [[.004, .642, 0], .086, .110, C.vest, two(1, 2, .75)], [[.004, .74, 0], .086, .108, C.vest, one(2)], [[.004, .785, 0], .078, .086, C.vest, one(2)], [[.004, .800, 0], .062, .070, C.vest, one(2), .85]], kt, X, Z, { pow: 3.2, caps: [0, 0] });
  for (const z of fine ? [-.056, 0, .056] : [-.03, .03]) { g.box(.098, .662, z, .030, .056, fine ? .044 : .052, C.vest, two(1, 2, .8), .92); if (fine) g.box(.100, .697, z, .018, .02, .034, C.mag, two(1, 2, .8)); }
  for (const s of [-1, 1]) { g.box(.004, .655, s * .118, .062, .058, .030, C.vest, two(1, 2, .7), .9); if (fine) g.box(.0, .794, s * .062, .120, .016, .026, C.strap, one(2)); }
  g.loft([[[-.118, .628, 0], .030, .060, C.pack, one(2), .8], [[-.118, .642, 0], .042, .076, C.pack, one(2)], [[-.116, .765, 0], .040, .074, C.pack, one(2)], [[-.108, .790, 0], .026, .058, C.pack, one(2)]], fine ? 8 : 6, X, Z, { pow: 4, turn: .5 }); if (fine) { g.box(-.162, .685, 0, .024, .062, .094, C.pack, one(2), .92); g.loft([[[-.108, .806, -.085], .020, .020, C.strap, one(2)], [[-.108, .806, .085], .020, .020, C.strap, one(2)]], 6, X, Y); }
  // head: balaclava, glasses, helmet with a rim, band in the side's colour
  g.loft([[[.012, .846, 0], .040, .038, C.mask, one(3), .7], [[.020, .872, 0], .050, .043, C.mask, one(3)], [[.018, .905, 0], .052, .047, C.mask, one(3)], [[.012, .935, 0], .048, .046, C.mask, one(3), .7]], fine ? 8 : 6, X, Z, { caps: [0, 0] }); g.box(.062, .915, 0, .022, .024, .072, C.glass, one(3));
  g.loft([[[-.002, .902, 0], .064, .060, C.helmet, one(3), .55], [[.000, .910, 0], .072, .066, C.helmet, one(3), .9], [[-.001, .935, 0], .071, .065, C.helmet, one(3)], [[-.003, .966, 0], .061, .056, C.helmet, one(3)], [[-.005, .987, 0], .040, .037, C.helmet, one(3)], [[-.006, .996, 0], .016, .015, C.helmet, one(3)]], fine ? 10 : 7, X, Z, { caps: [0, 2] });
  g.loft([[[.001, .926, 0], .0735, .0675, C.band, one(3)], [[0, .941, 0], .0725, .0665, C.band, one(3)]], fine ? 10 : 7, X, Z, { caps: [0, 0] }); if (fine) { g.box(.066, .953, 0, .018, .026, .070, C.glass, one(3)); for (const s of [-1, 1]) g.box(.0, .905, s * .064, .040, .036, .016, C.strap, one(3)); }
  // limbs
  for (const s of [-1, 1]) {
    const R = s > 0, sh = R ? J.shR : J.shL, el = R ? J.elR : J.elL, wr = R ? J.wrR : J.wrL, ua = R ? B.uaR : B.uaL, d = [0, wr[1] - sh[1], wr[2] - sh[2]], dl = Math.hypot(...d), u = [0, -d[2] / dl, d[1] / dl];
    const arm = (t, a, b, col, w, ao) => [t < 1 ? at(sh, el, t) : at(el, wr, t - 1), a, b, col, w, ao];
    g.loft([arm(-.12, .036, .034, C.shirt, two(2, ua, .55), .85), arm(.12, .044, .040, C.shirt, two(2, ua, .85)), arm(.45, .038, .035, C.shirt, one(ua)), arm(.85, .032, .030, C.shirt, two(ua, ua + 1, .25)), arm(1.0, .032, .030, C.shirt, two(ua, ua + 1, .5)), arm(1.15, .032, .029, C.shirt, two(ua, ua + 1, .75)), arm(1.55, .030, .027, C.shirt, one(ua + 1)), arm(1.86, .026, .023, C.shirt, one(ua + 1)), arm(1.88, .023, .020, C.glove, one(ua + 1), .8), arm(2.02, .021, .019, C.glove, one(ua + 2)), arm(2.18, .026, .018, C.glove, one(ua + 2)), arm(2.38, .024, .016, C.glove, one(ua + 2)), arm(2.5, .014, .010, C.glove, one(ua + 2))].filter((_, i) => fine || ![2, 3, 5, 9, 11].includes(i)), fine ? 7 : 5, X, u, { caps: [1, 1] });
    const hip = R ? J.hipR : J.hipL, kn = R ? J.kneeR : J.kneeL, an = R ? J.ankleR : J.ankleL, th = R ? B.thR : B.thL, leg = (t, a, b, col, w, ao) => [t < 1 ? at(hip, kn, t) : at(kn, an, t - 1), a, b, col, w, ao];
    g.loft([leg(-.08, .052, .044, C.pants, two(0, th, .55), .75), leg(.12, .060, .052, C.pants, two(0, th, .85)), leg(.45, .054, .048, C.pants, one(th)), leg(.82, .044, .040, C.pants, two(th, th + 1, .2)), leg(1, .042, .038, C.pants, two(th, th + 1, .5)), leg(1.18, .042, .038, C.pants, two(th, th + 1, .8)), leg(1.45, .043, .039, C.pants, one(th + 1)), leg(1.72, .040, .038, C.pants, one(th + 1), .9), leg(1.76, .032, .030, C.boot, one(th + 1), .75), leg(1.96, .032, .030, C.boot, two(th + 1, th + 2, .6))].filter((_, i) => fine || ![2, 3, 5, 7].includes(i)), k, X, Z, { caps: [1, 0], pow: 2.3 });
    const f = an, ft = one(th + 2); g.loft([[[f[0] - .036, .040, f[2]], .026, .024, C.boot, ft, .8], [[f[0] - .026, .044, f[2]], .040, .030, C.boot, ft], [[f[0] + .02, .042, f[2]], .038, .031, C.boot, ft], [[f[0] + .07, .030, f[2]], .026, .033, C.boot, ft], [[f[0] + .105, .022, f[2]], .018, .026, C.boot, ft, .9]], fine ? 7 : 5, Y, Z, { pow: 2.8 }); g.box(f[0] + .032, .007, f[2], .142, .014, .062, C.sole, ft);
    if (fine) { g.loft([[[kn[0] + .034, kn[1] - .030, kn[2]], .012, .026, C.pad, two(th, th + 1, .75)], [[kn[0] + .040, kn[1], kn[2]], .016, .033, C.pad, two(th, th + 1, .5)], [[kn[0] + .034, kn[1] + .032, kn[2]], .012, .026, C.pad, two(th, th + 1, .25)]], 6, X, Z); const p = at(hip, kn, .42); g.box(p[0], p[1], p[2] + s * .046, .052, .066, .020, C.pants, one(th), .88); }
  }
  // rifle: held at the grip, the stock goes to the shoulder
  const w1 = [B.gun, B.gun, 0, 1], w2 = [B.gun, B.gun, 0, 2]; g.box(-.115, .018, 0, .075, .050, .018, C.steel, w1); g.box(-.065, .030, 0, .05, .018, .015, C.steel, w1); g.box(.015, .030, 0, .125, .044, .022, C.steel, w1); g.box(.128, .032, 0, .115, .034, .026, C.grip, w1); g.box(.245, .034, 0, .14, .011, .011, C.steel, w1); g.box(-.012, -.010, 0, .022, .050, .016, C.grip, w1, 1, -.25); g.box(.052, -.022, 0, .030, .078, .015, C.mag, w1, 1, .22); g.box(.02, .066, 0, .060, .024, .018, C.steel, w1);
  // Near LOD additions. Crowd selects kit parts after skinning, in both passes.
  if(fine) {
    const kit=(bone,part)=>[bone,bone,0,part];
    for(const side of [-1,1]){
      g.box(.003,.919,side*.064,.052,.043,.017,C.strap,kit(B.head,5));
      g.box(.004,.943,side*.065,.076,.009,.009,C.steel,kit(B.head,5));
      g.box(.081,.657,side*.05,.037,.073,.043,C.vest,kit(B.chest,6));
      g.box(.103,.675,side*.05,.009,.022,.044,C.strap,kit(B.chest,6));
      g.box(-.134,.697,side*.079,.048,.085,.025,C.pack,kit(B.chest,7));
    }
    g.box(.071,.949,0,.014,.03,.035,C.grip,kit(B.head,8));
    g.box(-.092,.765,.084,.033,.086,.033,C.grip,kit(B.chest,9));
    g.box(-.092,.843,.084,.004,.096,.004,C.steel,kit(B.chest,9));
    // Raised collars, load belts, shoulder webbing and helmet covers.
    for(const side of [-1,1]){
      g.box(-.014,.808,.062*side,.093,.045,.019,C.vest,kit(B.chest,15),.9,-.08);
      g.box(.001,.574,.101*side,.083,.062,.037,C.pack,kit(B.pel,16));
      g.box(.021,.759,.071*side,.126,.021,.029,C.strap,kit(B.chest,17),1,-.54);
      g.box(.016,.914,.065*side,.083,.027,.013,C.helmet,kit(B.head,18));
    }
    g.box(-.043,.811,0,.028,.067,.146,C.strap,kit(B.chest,15));
    g.box(-.139,.792,0,.077,.049,.175,C.pack,kit(B.chest,19));
    g.box(.096,.729,0,.035,.045,.084,C.strap,kit(B.chest,20));
    for(const side of [-1,1])g.box(.116,.729,.025*side,.007,.046,.011,C.pack,kit(B.chest,20));
    // Carry handle and supports over the receiver.
    g.box(.052,.091,0,.166,.017,.016,C.grip,kit(B.gun,10));
    for(const x of [-.018,.122])g.box(x,.069,0,.017,.046,.015,C.grip,kit(B.gun,10));
    g.box(.148,.002,0,.019,.058,.016,C.grip,kit(B.gun,11));
    g.box(.142,.055,0,.068,.02,.031,C.steel,kit(B.gun,12));
    g.box(.205,.045,0,.012,.048,.013,C.steel,kit(B.gun,13));
    g.box(-.092,.004,0,.118,.051,.028,C.vest,kit(B.gun,14));
  }
  // rocket tube on the shoulder
  g.loft([[[-.26, .045, 0], .040, .040, C.steel, w2, .6], [[-.22, .045, 0], .030, .030, C.tube, w2], [[.18, .045, 0], .029, .029, C.tube, w2], [[.185, .045, 0], .042, .042, C.tube, w2], [[.255, .045, 0], .044, .044, C.tube, w2], [[.33, .045, 0], .008, .008, C.steel, w2]], fine ? 9 : 6, Y, Z); g.box(.03, .002, 0, .022, .052, .018, C.grip, w2, 1, -.2); g.box(.125, .002, 0, .022, .046, .018, C.grip, w2); g.box(.05, .09, -.028, .06, .022, .018, C.steel, w2);
  // anti-aircraft missile on the shoulder: a long slim tube, the grip with the battery under it, the sight and the aerial frame at its side
  const w3 = [B.gun, B.gun, 0, 3]; g.loft([[[-.34, .045, 0], .034, .034, C.steel, w3, .6], [[-.325, .045, 0], .034, .034, C.sam, w3], [[-.31, .045, 0], .024, .024, C.sam, w3], [[.36, .045, 0], .024, .024, C.sam, w3], [[.365, .045, 0], .033, .033, C.sam, w3], [[.41, .045, 0], .033, .033, C.sam, w3], [[.412, .045, 0], .022, .022, C.glass, w3]], fine ? 9 : 6, Y, Z, { caps: [2, 2] });
  g.box(.035, .004, 0, .024, .056, .020, C.grip, w3, 1, -.2); g.box(.125, .004, 0, .085, .034, .026, C.sam, w3); g.box(.165, -.022, 0, .034, .040, .030, C.steel, w3); g.box(.075, .086, -.030, .09, .030, .012, C.steel, w3); if (fine) { g.box(.245, .092, .0, .010, .052, .090, C.steel, w3); g.box(-.10, .072, 0, .030, .010, .030, C.steel, w3); g.box(.20, .073, 0, .030, .010, .030, C.steel, w3); }
  // the sniper's rifle: a long barrel with its brake, the big sight, two short legs under the fore-end
  const w4 = [B.gun, B.gun, 0, 4]; g.box(-.12, .018, 0, .085, .052, .020, C.sam, w4); g.box(-.065, .030, 0, .05, .020, .016, C.steel, w4); g.box(.02, .030, 0, .135, .044, .024, C.sam, w4); g.box(.14, .030, 0, .14, .034, .026, C.sam, w4); g.box(.34, .036, 0, .28, .013, .013, C.steel, w4); g.box(.485, .036, 0, .034, .026, .022, C.steel, w4); g.box(-.012, -.010, 0, .022, .050, .016, C.grip, w4, 1, -.25); g.box(.05, -.008, 0, .040, .046, .018, C.mag, w4);
  g.loft([[[-.035, .080, 0], .017, .017, C.glass, w4, .8], [[-.03, .080, 0], .017, .017, C.steel, w4], [[.03, .080, 0], .012, .012, C.steel, w4], [[.07, .080, 0], .012, .012, C.steel, w4], [[.10, .080, 0], .020, .020, C.steel, w4], [[.135, .080, 0], .020, .020, C.steel, w4], [[.137, .080, 0], .016, .016, C.glass, w4]], fine ? 8 : 5, Y, Z); g.box(.02, .060, 0, .070, .016, .014, C.steel, w4); if (fine) for (const s of [-1, 1]) g.box(.225, -.012, s * .024, .010, .085, .008, C.steel, w4);
  return { position: Float32Array.from(g.p), normal: Float32Array.from(g.n), color: Float32Array.from(g.c), bone: Float32Array.from(g.b), index: Uint16Array.from(g.i), joints: JOINTS, grips: GRIPS };
}
