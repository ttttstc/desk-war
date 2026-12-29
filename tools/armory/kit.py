"""Modelling kit for the national vehicles. Everything is built in real metres
(+X forward, +Y up, +Z right side), then scaled to the size used on the table.

A vehicle is a list of components. A component is one closed shape with its
own material; repeated pieces (track links, wheels, bolts) are instances that
share one piece of the texture atlas.
"""
from math import atan2, cos, hypot, pi, radians, sin

import bpy  # noqa: F401  (makes bmesh available)
import bmesh
import numpy as np
from mathutils import Vector

UP = (0, 1, 0)


# ---------------------------------------------------------------- transforms
def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


def frame(origin, out=UP, ahead=(1, 0, 0)):
    """A 4x4 whose local Y points along `out` and whose local X leans to `ahead`."""
    y = unit(out)
    x = np.asarray(ahead, float) - np.dot(ahead, y) * y
    if np.linalg.norm(x) < 1e-6:
        x = np.cross((0, 0, 1), y)
    x = unit(x)
    m = np.eye(4)
    m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, y, np.cross(x, y), origin
    return m


def move(x=0, y=0, z=0):
    m = np.eye(4)
    m[:3, 3] = x, y, z
    return m


def turn(axis, deg):
    a = radians(deg)
    c, s = cos(a), sin(a)
    m = np.eye(4)
    i, j = {'x': (1, 2), 'y': (2, 0), 'z': (0, 1)}[axis]
    m[i, i], m[i, j], m[j, i], m[j, j] = c, -s, s, c
    return m


FLIP = np.diag([1., 1., -1., 1.])


def apply(m, v):
    return np.asarray(v, float) @ m[:3, :3].T + m[:3, 3]


# ------------------------------------------------------------------- shapes
# A shape is (vertices, faces); faces are any planar polygons, outside CCW.
def box(x, y, z, lx, ly, lz):
    """Centre and full lengths."""
    a, b, c = lx / 2, ly / 2, lz / 2
    v = [(x + i * a, y + j * b, z + k * c) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]
    return v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]


def span(x0, x1, y0, y1, z0, z1):
    return box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0)


def prism(pts, z0, z1):
    """A side view polygon (x, y) pulled out from z0 to z1."""
    a = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(pts, pts[1:] + pts[:1]))
    if a < 0:
        pts = pts[::-1]
    n = len(pts)
    v = [(x, y, z0) for x, y in pts] + [(x, y, z1) for x, y in pts]
    return v, [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + \
        [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]


def slab(pts, y0, y1):
    """A top view polygon (x, z) pulled up from y0 to y1."""
    v, f = prism([(x, z) for x, z in pts], y0, y1)
    return [(x, h, z) for x, z, h in v], [q[::-1] for q in f]


def loft(*loops):
    """Rings of points with equal counts, first and last are closed."""
    n = len(loops[0])
    v = [p for loop in loops for p in loop]
    f = [tuple(range(n - 1, -1, -1)), tuple(range((len(loops) - 1) * n, len(loops) * n))]
    for k in range(len(loops) - 1):
        f += [(k * n + i, k * n + (i + 1) % n, k * n + n + (i + 1) % n, k * n + n + i) for i in range(n)]
    return fix((v, f))


def fix(shape):
    """Make the faces of a closed shape look outwards."""
    v, f = np.asarray(shape[0], float), shape[1]
    c = v.mean(0)
    vol = 0
    for q in f:
        for i in range(1, len(q) - 1):
            vol += np.dot(v[q[0]] - c, np.cross(v[q[i]] - c, v[q[i + 1]] - c))
    return (shape[0], f if vol >= 0 else [q[::-1] for q in f])


def wedge(points):
    """The convex hull of some points: turrets, noses and cast shapes."""
    bm = bmesh.new()
    for p in points:
        bm.verts.new(p)
    r = bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.delete(bm, geom=[g for g in r['geom_interior'] + r['geom_unused'] if isinstance(g, bmesh.types.BMVert)], context='VERTS')
    bmesh.ops.dissolve_limit(bm, angle_limit=radians(1.2), verts=bm.verts, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.verts.index_update()
    s = [tuple(v.co) for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    return s


def both(points):
    """Points and their mirror images."""
    return list(points) + [(x, y, -z) for x, y, z in points]


def lathe(profile, n=16, a=(0, 0, 0), axis=(1, 0, 0), phase=0., ring=False):
    """(distance along the axis, radius) turned round an axis. ring: the profile closes on itself."""
    axis = unit(axis)
    s = unit(np.cross(axis, (0, 1, 0) if abs(axis[1]) < .9 else (1, 0, 0)))
    t = np.cross(axis, s)
    v, rings, f = [], [], []
    for d, r in profile:
        if r < 1e-6:
            rings.append([len(v)])
            v.append(np.asarray(a) + axis * d)
        else:
            rings.append(list(range(len(v), len(v) + n)))
            for i in range(n):
                q = 2 * pi * (i + phase) / n
                v.append(np.asarray(a) + axis * d + (s * cos(q) + t * sin(q)) * r)
    if len(rings[0]) > 1 and not ring:
        f.append(tuple(rings[0][::-1]))
    if len(rings[-1]) > 1 and not ring:
        f.append(tuple(rings[-1]))
    for p, q in zip(rings, rings[1:] + (rings[:1] if ring else [])):
        for i in range(n):
            j = (i + 1) % n
            if len(p) == 1:
                f.append((p[0], q[j], q[i])[::-1])
            elif len(q) == 1:
                f.append((p[i], p[j], q[0]))
            else:
                f.append((p[i], p[j], q[j], q[i]))
    return fix(([tuple(p) for p in v], f))


def cyl(p, q, r, n=12, r2=None):
    p, q = np.asarray(p, float), np.asarray(q, float)
    d = np.linalg.norm(q - p)
    return lathe([(0, r), (d, r if r2 is None else r2)], n, p, q - p)


def tube(p, q, r, inner, n=12, depth=None):
    """A pipe open at the far end."""
    p, q = np.asarray(p, float), np.asarray(q, float)
    d = np.linalg.norm(q - p)
    return lathe([(0, r), (d, r), (d, inner), (d - (depth or d * .6), inner)], n, p, q - p)


def rod(points, r, n=5):
    """A bent bar or a cable."""
    P = [np.asarray(p, float) for p in points]
    loops = []
    side = None
    for i, p in enumerate(P):
        d = unit(P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)])
        s = np.cross(d, (0, 1, 0) if abs(d[1]) < .95 else (1, 0, 0)) if side is None else side - np.dot(side, d) * d
        side = s = unit(s)
        t = np.cross(d, s)
        loops.append([tuple(p + r * (s * cos(2 * pi * k / n) + t * sin(2 * pi * k / n))) for k in range(n)])
    return loft(*loops)


def towards(q, face):
    """The corners in the order that makes the quad look to `face`."""
    q = [np.asarray(p, float) for p in q]
    if face is not None and np.dot(np.cross(q[2] - q[0], q[3] - q[1]), face) < 0:
        q = [q[1], q[0], q[3], q[2]]
    return q


def plate(q, t, face=None):
    """A quad given by its corners, thickened outwards by t."""
    q = towards(q, face)
    n = unit(np.cross(q[2] - q[0], q[3] - q[1]))
    return loft([tuple(p) for p in q], [tuple(p + n * t) for p in q])


def tiles(q, nu, nv, t, gap=.03, inset=0., face=None):
    """Blocks of reactive armour on a quad: a, b along u, then v."""
    a, b, c, d = towards(q, face)
    n = unit(np.cross(c - a, d - b))
    at = lambda u, v: a * (1 - u) * (1 - v) + b * u * (1 - v) + c * u * v + d * (1 - u) * v
    lu, lv = np.linalg.norm(b - a) / nu, np.linalg.norm(d - a) / nv
    gu, gv = gap / lu / 2, gap / lv / 2
    out = []
    for i in range(nu):
        for j in range(nv):
            u0, u1, v0, v1 = (i + gu) / nu, (i + 1 - gu) / nu, (j + gv) / nv, (j + 1 - gv) / nv
            k = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]
            m = sum(k) / 4
            out.append(loft([tuple(p) for p in k], [tuple(p + (m - p) * inset + n * t) for p in k]))
    return out


def merge(*shapes):
    v, f = [], []
    for s in shapes:
        o = len(v)
        v += list(s[0])
        f += [tuple(i + o for i in q) for q in s[1]]
    return v, f


def put(shape, m):
    v = apply(m, shape[0])
    f = shape[1]
    if np.linalg.det(m[:3, :3]) < 0:
        f = [q[::-1] for q in f]
    return [tuple(p) for p in v], f


# ----------------------------------------------------------------- vehicle
class Vehicle:
    """scale: table units for one metre."""

    def __init__(self, name, nation, scale, **k):
        self.name, self.nation, self.scale = name, nation, scale
        self.comps, self.pivots = [], {'hull': np.zeros(3)}
        self.now, self.m = 'hull', np.eye(4)
        self.marks, self.muzzle, self.opt = [], None, k

    def part(self, name, pivot=None):
        self.now = name
        if pivot is not None:
            self.pivots[name] = np.asarray(pivot, float)

    def add(self, shape, mat='body', bevel=.018, density=1., panel=0., at=None, more=None, ref=0, seg=1):
        """more: further places (4x4) of the same piece. panel: chance of scribed lines."""
        if at is not None:
            shape = put(shape, at)
        self.comps.append(dict(part=self.now, shape=shape, mat=mat, bevel=bevel, density=density,
                               panel=panel, more=more, ref=ref, seg=seg))

    def sym(self, shape, mat='body', share=False, **k):
        """The piece and its mirror image on the other side."""
        if share:
            self.add(shape, mat, more=[np.eye(4), FLIP], **k)
        else:
            self.add(shape, mat, **k)
            self.add(put(shape, FLIP), mat, **k)

    def many(self, shape, places, mat='body', **k):
        self.add(shape, mat, more=list(places), **k)

    def mark(self, text, origin, out, ahead, height, color='white', part=None, both=False):
        """Lettering sprayed on: centre, direction it faces, direction of reading."""
        self.marks.append((text, origin, out, ahead, height, color, part or self.now))
        if both:
            o, n, a = (np.asarray(q, float) * (1, 1, -1) for q in (origin, out, ahead))
            self.marks.append((text, o, n, -a, height, color, part or self.now))


# ------------------------------------------------------------ running gear
def tub(V, side, half, mat='under', **k):
    """The lower hull between the tracks."""
    V.add(prism(side, -half, half), mat, bevel=.03, density=.6, **k)


def belt(circles, sag=0., top=()):
    """The line of a track round circles (x, y, r), given CCW seen from the right side.
    top: indices after which the run hangs through by `sag`."""
    n, segs = len(circles), []
    for i in range(n):
        (x0, y0, r0), (x1, y1, r1) = circles[i], circles[(i + 1) % n]
        d, a = hypot(x1 - x0, y1 - y0), atan2(y1 - y0, x1 - x0)
        b = a - pi / 2 + (np.arcsin((r0 - r1) / d) if abs(r0 - r1) < d else 0)
        segs.append(((x0 + r0 * cos(b), y0 + r0 * sin(b)), (x1 + r1 * cos(b), y1 + r1 * sin(b)), b))
    P = []
    for i in range(n):
        p, q, b = segs[i]
        k = 10
        for j in range(k):
            t = j / k
            h = sag * 4 * t * (1 - t) if i in top else 0
            P.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - h))
        P.append(q)
        nb = segs[(i + 1) % n][2]
        w = (nb - b + pi) % (2 * pi) - pi
        x, y, r = circles[(i + 1) % n]
        if w > .05:
            m = max(2, int(w / .16))
            P += [(x + r * cos(b + w * j / m), y + r * sin(b + w * j / m)) for j in range(1, m)]
    return np.array(P)


def along(P, pitch):
    """Equal steps on a closed line: (x, y, direction)."""
    Q = np.vstack((P, P[:1]))
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(Q, axis=0).T))]
    n = max(8, round(s[-1] / pitch))
    t = np.arange(n) * s[-1] / n
    at = lambda u: np.column_stack([np.interp(u % s[-1], s, Q[:, k]) for k in (0, 1)])
    a, b = at(t), at(t + s[-1] / n)
    d = b - a
    return [(*((p + q) / 2), atan2(e[1], e[0])) for p, q, e in zip(a, b, d)], s[-1] / n


def link(pitch, w, style):
    """One link, outside is -Y; it lies along +X."""
    p = pitch
    if style == 'pad':          # double pin with rubber blocks
        body = [(box(0, .012, 0, p * .62, .045, w), 'track'),
                (box(0, -.028, w * .25, p * .66, .055, w * .43), 'rubber'), (box(0, -.028, -w * .25, p * .66, .055, w * .43), 'rubber'),
                (box(p * .5, .01, 0, p * .26, .06, w * 1.03), 'track')]
    elif style == 'ru':         # cast single pin link with spuds
        body = [(box(0, .008, 0, p * .74, .05, w), 'track'), (box(p * .48, .0, 0, p * .22, .075, w * .97), 'track'),
                (box(-p * .08, -.03, w * .3, p * .18, .05, w * .3), 'track'), (box(-p * .08, -.03, -w * .3, p * .18, .05, w * .3), 'track')]
    else:                       # light vehicles
        body = [(box(0, .008, 0, p * .72, .04, w), 'track'), (box(0, -.02, 0, p * .42, .045, w * .86), 'rubber'),
                (box(p * .5, .008, 0, p * .22, .05, w * .92), 'track')]
    horn = wedge([(-p * .2, .03, -.035), (p * .2, .03, -.035), (-p * .2, .03, .035), (p * .2, .03, .035), (-p * .1, .125, 0), (p * .1, .125, 0)])
    return body + [(horn, 'track')]


def tracks(V, z, w, circles, top=(), sag=.05, pitch=.2, style='pad', grow=.05):
    line = belt([(x, y, r + grow) for x, y, r in circles], sag, top)
    places, p = along(line, pitch)
    right = [move(x, y, z) @ turn('z', np.degrees(a)) for x, y, a in places]
    ref = max(range(len(places)), key=lambda i: places[i][0])
    for shape, mat in link(p, w, style):
        V.many(shape, right + [FLIP @ m for m in right], mat, bevel=0, density=.8, ref=ref)


def ring_of(n, r, deg=0):
    return [turn('z', deg + 360 * i / n) @ move(0, r, 0) for i in range(n)]


def road_wheel(V, xs, y, z, r, w, style='disc', n=20, gap=.1, mat='wheel'):
    """Two rubber tyred discs with the guide horns between them. z: middle of the track."""
    half = (w - gap) / 2
    places = [move(x, y, z) for x in xs]
    places += [FLIP @ m for m in places]
    ref = min(1, len(xs) - 1)
    add = lambda s, m, b=0, d=1.: V.many(s, places, m, bevel=b, density=d, ref=ref)
    a, b = gap / 2, gap / 2 + half
    t = .86                      # where the rubber starts
    add(lathe([(a, r * .9), (a, r), (b - .02, r), (b, r * .975), (b, r * t), (b - .05, r * t)], n, axis=(0, 0, 1), ring=True), 'rubber')
    add(lathe([(-b, r * .8), (-b, r), (-a, r)], n, axis=(0, 0, 1)), 'rubber', d=.5)
    if style == 'disc':          # dished disc with a big hub
        prof = [(b - .055, r * t), (b - .02, r * .83), (b - .035, r * .74), (b - .085, r * .6), (b - .085, r * .4), (b - .01, r * .31), (b + .012, r * .27), (b + .018, r * .12), (b + .018, 0)]
    elif style == 'deep':        # deep dish, Leopard type
        prof = [(b - .05, r * t), (b - .015, r * .83), (b - .02, r * .72), (b - .14, r * .55), (b - .14, r * .36), (b - .02, r * .33), (b + .03, r * .28), (b + .04, r * .1), (b + .04, 0)]
    elif style == 'spoke':       # cast wheel with ribs, Russian and Chinese type
        prof = [(b - .055, r * t), (b - .02, r * .83), (b - .04, r * .72), (b - .06, r * .42), (b + .0, r * .36), (b + .035, r * .3), (b + .045, r * .14), (b + .045, 0)]
    else:                        # flat
        prof = [(b - .04, r * t), (b - .02, r * .82), (b - .05, r * .7), (b - .06, r * .45), (b - .02, r * .4), (b + .02, r * .2), (b + .02, 0)]
    add(lathe(prof, n, axis=(0, 0, 1)), mat)
    m = {'spoke': 8, 'disc': 10, 'deep': 10, 'flat': 6}[style]
    if style == 'spoke':
        for q in ring_of(m, r * .57, 11):
            add(put(box(0, 0, b - .035, .045, r * .32, .035), q), mat)
    h = {'disc': (.5, -.07), 'deep': (.45, -.125), 'spoke': (.22, .05), 'flat': (.31, .0)}[style]
    for q in ring_of(m, r * h[0]):
        add(put(cyl((0, 0, b + h[1] - .01), (0, 0, b + h[1] + .022), .022, 5), q), mat, d=.4)


def sprocket(V, x, y, z, r, w, teeth=12, n=20, mat='wheel'):
    pl = [move(x, y, z), FLIP @ move(x, y, z)]
    add = lambda s, m, b=0: V.many(s, pl, m, bevel=b)
    b = w / 2 + .01
    add(lathe([(b - .16, r * .5), (b - .09, r * .92), (b - .03, r * .92), (b - .03, r * .74), (b - .07, r * .66), (b - .07, r * .45), (b, r * .4), (b + .04, r * .3), (b + .05, 0)], n, axis=(0, 0, 1)), mat)
    add(lathe([(-b, 0), (-b, r * .9), (-b + .06, r * .9), (-b + .1, r * .4)], n, axis=(0, 0, 1)), mat)
    for k in range(teeth):
        q = turn('z', 360 * k / teeth)
        add(put(wedge([(s * .05, r * .88, c) for s in (-1, 1) for c in (b - .085, b - .035)] + [(s * .02, r * 1.09, c) for s in (-1, 1) for c in (b - .085, b - .035)]), q), 'track')
    for q in ring_of(8, r * .55):
        add(put(cyl((0, 0, b - .08), (0, 0, b - .045), .025, 5), q), mat)


def idler(V, x, y, z, r, w, style='disc', n=20):
    road_wheel(V, [x], y, z, r, w, style, n)


def rollers(V, xs, y, z, r=.11, w=.4):
    pl = [move(x, y, z) for x in xs]
    V.many(lathe([(-w / 2, 0), (-w / 2, r), (w / 2, r), (w / 2 + .01, r * .5), (w / 2 + .01, 0)], 10, axis=(0, 0, 1)), pl + [FLIP @ m for m in pl], 'track', bevel=0, density=.5)


def tyre_wheels(V, xs, r, w, z, style='mil', n=26, lugs=22, mat='wheel', dual=()):
    """Big cross country tyres; z: middle of the tyre."""
    pl = [move(x, r, z) for x in xs]
    pl += [FLIP @ m for m in pl]
    ref = min(1, len(xs) - 1)
    add = lambda s, m, d=1.: V.many(s, pl, m, bevel=0, density=d, ref=ref)
    h, q = w / 2, r * .58
    add(lathe([(-h * .7, q), (-h * .96, r * .72), (-h, r * .84), (-h * .86, r * .955), (h * .86, r * .955), (h, r * .84), (h * .96, r * .72), (h * .74, q), (h * .5, q)], n, axis=(0, 0, 1), ring=True), 'rubber')
    lug = merge(*[wedge([(-.035 * r, r * .93, s * h * .02), (.045 * r, r * .93, s * h * .02), (-.10 * r, r * .84, s * h * 1.0), (-.03 * r, r * .84, s * h * 1.0),
                         (-.035 * r, r * 1.0, s * h * .02), (.045 * r, r * 1.0, s * h * .02), (-.085 * r, r * .985, s * h * .88), (-.015 * r, r * .985, s * h * .88)]) for s in (1,)])
    pp = [m @ turn('z', 360 * i / lugs) for m in pl for i in range(lugs)]
    pp += [m @ turn('z', 360 * (i + .5) / lugs) @ FLIP for m in pl for i in range(lugs)]
    V.many(lug, pp, 'rubber', bevel=0, density=.7, ref=3)
    if style == 'mil':
        prof = [(h * .52, q), (h * .78, q * .99), (h * .74, q * .88), (h * .42, q * .8), (h * .38, q * .55), (h * .74, q * .47), (h * .92, q * .38), (h * .96, q * .2), (h * .96, 0)]
    else:
        prof = [(h * .52, q), (h * .78, q * .99), (h * .7, q * .86), (h * .5, q * .7), (h * .6, q * .4), (h * .85, q * .34), (h * .9, 0)]
    add(lathe(prof, 20, axis=(0, 0, 1)), mat)
    for k in ring_of(10, q * .68):
        add(put(cyl((0, 0, h * .38), (0, 0, h * .56), .024, 5), k), mat, .4)
    add(lathe([(-h * .9, 0), (-h * .72, q * .9), (-h * .6, q)], 14, axis=(0, 0, 1)), 'under', .4)


# ----------------------------------------------------------------- fittings
def bolts(V, points, out=UP, r=.018, h=.014, mat='body'):
    V.many(cyl((0, 0, 0), (0, h, 0), r, 5), [frame(p, out) for p in points], mat, bevel=0, density=.4)


def hatch(V, x, y, z, r=.3, blocks=6, turned=0, lid=1, out=UP, split=False):
    """A round hatch with a coaming, a domed lid, hinge, handle and vision blocks."""
    m = frame((x, y, z), out) @ turn('y', turned)
    V.add(lathe([(0, r * 1.17), (.035, r * 1.15), (.045, r * 1.02), (.0, r * 1.0)], 20, axis=UP, ring=True), at=m, bevel=0)
    V.add(lathe([(.02, r * .98), (.06, r * .95), (.085, r * .7), (.092, 0)], 20, axis=UP), at=m, bevel=0)
    if lid:
        V.add(box(-r * .95, .06, 0, r * .5, .05, r * .55), at=m, bevel=.01)
        V.add(rod([(r * .3, .085, -r * .2), (r * .3, .125, -r * .2), (r * .3, .125, r * .2), (r * .3, .085, r * .2)], .012, 4), 'gun', at=m, bevel=0)
    for i in range(blocks):
        a = turn('y', (i - (blocks - 1) / 2) * (270 / max(blocks, 6)))
        periscope(V, m @ a @ move(r * 1.2, .03, 0))


def periscope(V, m, w=.17):
    V.add(wedge([(-.05, 0, -w / 2), (.06, 0, -w / 2), (-.05, 0, w / 2), (.06, 0, w / 2), (-.05, .085, -w / 2), (.035, .085, -w / 2), (-.05, .085, w / 2), (.035, .085, w / 2)]), at=m, bevel=.008)
    V.add(plate([(.052, .022, w * .38), (.052, .022, -w * .38), (.036, .072, -w * .38), (.036, .072, w * .38)], .008), 'glass', at=m, bevel=0)


def grille(V, x0, x1, z0, z1, y, n=8, along='x', frame_w=.05, h=.035):
    """Louvres on a deck."""
    V.add(span(x0 - frame_w, x1 + frame_w, y - .02, y + h * .55, z0 - frame_w, z1 + frame_w), bevel=.01)
    V.add(span(x0, x1, y, y + h * .55 + .004, z0, z1), 'dark', bevel=0)
    if along == 'x':
        d = (z1 - z0) / n
        for i in range(n):
            z = z0 + d * (i + .5)
            V.add(put(box(0, 0, 0, x1 - x0, .012, d * .62), move((x0 + x1) / 2, y + h * .8, z) @ turn('x', 32)), bevel=0, density=.8)
    else:
        d = (x1 - x0) / n
        for i in range(n):
            x = x0 + d * (i + .5)
            V.add(put(box(0, 0, 0, d * .62, .012, z1 - z0), move(x, y + h * .8, (z0 + z1) / 2) @ turn('z', -32)), bevel=0, density=.8)


def vent(V, m, lx, ly, n=6):
    """Louvres on a wall: local X along, Y out, Z up/down."""
    V.add(box(0, .01, 0, lx + .08, .03, ly + .08), at=m, bevel=.01)
    V.add(box(0, .024, 0, lx, .008, ly), 'dark', at=m, bevel=0)
    for i in range(n):
        V.add(box(0, 0, 0, lx, .012, ly / n * .7), at=m @ move(0, .035, -ly / 2 + ly / n * (i + .5)) @ turn('x', 30), bevel=0, density=.7)


def fan(V, x, y, z, r, blades=9):
    V.add(lathe([(0, r * 1.12), (.05, r * 1.1), (.05, r), (.0, r * .98)], 22, (x, y, z), UP, ring=True), bevel=0)
    V.add(lathe([(0, r), (.012, 0)], 22, (x, y, z), UP), 'dark', bevel=0)
    for i in range(blades):
        V.add(put(box(r * .55, .026, 0, r * .8, .01, r * .2), move(x, y, z) @ turn('y', 360 * i / blades) @ turn('x', 28)), 'gun', bevel=0, density=.5)
    V.add(cyl((x, y, z), (x, y + .045, z), r * .22, 10), bevel=0)
    for d in (0, 90):
        V.add(put(box(0, .052, 0, 2 * r, .012, .018), move(x, y, z) @ turn('y', d)), bevel=0, density=.5)


def smoke(V, m, rows=2, cols=3, r=.042, long=.24, pitch=.115, fan_deg=0., up=35):
    """Grenade launchers; local X is the firing direction before `up`, Y up, Z across."""
    V.add(box(-.02, .02, 0, .07, rows * pitch, cols * pitch), at=m, bevel=.01)
    for i in range(rows):
        for j in range(cols):
            q = m @ move(0, (i - (rows - 1) / 2) * pitch, (j - (cols - 1) / 2) * pitch) @ turn('y', -(j - (cols - 1) / 2) * fan_deg) @ turn('z', up)
            V.add(lathe([(0, r), (long, r), (long, r * .78), (long - .05, r * .76)], 10, axis=(1, 0, 0)), at=q, bevel=0, density=.8)
            V.add(cyl((long - .06, 0, 0), (long - .015, 0, 0), r * .74, 8), 'rubber', at=q, bevel=0, density=.4)


def antenna(V, x, y, z, h=1.6, lean=0., thick=1.):
    V.add(lathe([(0, .05), (.05, .05), (.06, .032), (.18, .026), (.2, .02)], 8, (x, y, z), UP), 'gun', bevel=0, density=.5)
    q = (x - lean * h, y + h, z)
    V.add(cyl((x, y + .18, z), q, .016 * thick, 4, .009 * thick), 'gun', bevel=0, density=.4)


def lamp(V, x, y, z, r=.075, ahead=(1, 0, 0), guard=True, mat='body'):
    m = frame((x, y, z), ahead, UP)
    V.add(lathe([(-.12, r * .5), (-.06, r), (.04, r * 1.05), (.04, r * .9), (.015, r * .88)], 12, axis=UP), mat, at=m, bevel=0)
    V.add(lathe([(.012, r * .88), (.03, r * .55), (.036, 0)], 12, axis=UP), 'lamp', at=m, bevel=0)
    if guard:
        a = unit(ahead)
        s = unit(np.cross(a, UP))
        p = np.array((x, y, z), float)
        for d in (-1, 1):
            V.add(rod([p + s * d * r * 1.7 - (0, r * 1.5, 0) - a * .05, p + s * d * r * 1.7 + (0, r * 1.2, 0) + a * .09, p + s * d * r * .6 + (0, r * 1.7, 0) + a * .1], .012, 4), bevel=0, density=.5)


def hook(V, x, y, z, ahead=1, w=.09):
    V.add(box(x, y, z, .06, .2, .2), bevel=.012)
    V.add(rod([(x, y + .07, z), (x + ahead * .11, y + .07, z), (x + ahead * .15, y, z), (x + ahead * .11, y - .07, z), (x, y - .07, z)], .026, 6), 'gun', bevel=0)


def cable(V, pts, r=.022, mat='cable'):
    V.add(rod(pts, r, 6), mat, bevel=0, density=.8)
    for p, q in ((pts[0], pts[1]), (pts[-1], pts[-2])):
        d = unit(np.subtract(q, p))
        V.add(cyl(p, np.add(p, d * .16), r * 1.6, 7), 'gun', bevel=0, density=.6)


def tools(V, x, y, z, ahead=(1, 0, 0), out=UP):
    """A shovel, a pick handle and a crowbar in their clips."""
    m = frame((x, y, z), out, ahead)
    V.add(cyl((-.5, .035, 0), (.3, .035, 0), .018, 6), 'wood', at=m, bevel=0)
    V.add(slab([(.28, -.05), (.36, -.1), (.56, -.09), (.62, 0), (.56, .09), (.36, .1), (.28, .05)], .025, .05), 'gun', at=m, bevel=.006)
    V.add(cyl((-.45, .03, .17), (.6, .03, .17), .014, 5), 'gun', at=m, bevel=0)
    V.add(cyl((-.4, .035, -.16), (.42, .035, -.16), .019, 6), 'wood', at=m, bevel=0)
    for q in (-.3, .2):
        V.add(box(q, .03, 0, .035, .05, .46), at=m, bevel=0, density=.5)


def stowbox(V, x0, x1, y0, y1, z0, z1, lid=True, latches=2, out=1):
    V.add(span(x0, x1, y0, y1, z0, z1), bevel=.02)
    if lid:
        V.add(span(x0 - .012, x1 + .012, y1 - .06, y1 + .012, z0 - .012, z1 + .012), bevel=.012)
    zz = z1 if out > 0 else z0
    for i in range(latches):
        x = x0 + (x1 - x0) * (i + .5) / latches
        V.add(box(x, y1 - .07, zz + out * .015, .05, .09, .03), 'gun', bevel=0, density=.5)


def bundle(V, p, q, r=.13, mat='canvas', straps=2, n=10):
    """A rolled tarpaulin."""
    p, q = np.asarray(p, float), np.asarray(q, float)
    d = np.linalg.norm(q - p)
    k = lambda i: r * (1 + .05 * sin(i * 2.7) + .04 * cos(i * 5.1))
    V.add(lathe([(0, r * .3), (.015, r * .8)] + [(d * (i + .5) / 6, k(i)) for i in range(6)] + [(d - .015, r * .8), (d, r * .3)], n, p, q - p), mat, bevel=0)
    for i in range(straps):
        a = p + (q - p) * (i + .7) / (straps + .4)
        V.add(cyl(a, a + unit(q - p) * .05, r * 1.09, n), 'strap', bevel=0, density=.6)


def jerrycan(V, x, y, z, turned=0, mat='body2'):
    m = move(x, y, z) @ turn('y', turned)
    V.add(prism([(-.17, 0), (.17, 0), (.17, .38), (.1, .45), (-.17, .45)], -.08, .08), mat, at=m, bevel=.022)
    V.add(box(-.03, .475, 0, .2, .03, .05), mat, at=m, bevel=.008, density=.6)


def basket(V, x0, x1, y0, y1, z0, z1, nx=3, ny=2, r=.014, floor=True, open_front=True):
    """An open stowage rack of bent bars."""
    for i in range(ny + 1):
        y = y0 + (y1 - y0) * i / ny
        P = [(x1, y, z0), (x0, y, z0), (x0, y, z1), (x1, y, z1)]
        V.add(rod(P, r, 4), bevel=0, density=.5)
    n = max(2, int((z1 - z0) / .38))
    for i in range(n + 1):
        z = z0 + (z1 - z0) * i / n
        V.add(rod([(x0, y1, z), (x0, y0, z), (x1, y0, z)], r * .9, 4), bevel=0, density=.5)
    for i in range(1, nx):
        x = x0 + (x1 - x0) * i / nx
        for z in (z0, z1):
            V.add(cyl((x, y0, z), (x, y1, z), r * .9, 4), bevel=0, density=.5)
    if floor:
        V.add(span(x0, x1, y0 - .01, y0 + .012, z0, z1), 'gun', bevel=0, density=.6)


def slats(V, a, b, y0, y1, out, n=6, posts=None, off=.22, r=.013):
    """Bar armour hung in front of the wall from a to b (x, z)."""
    a, b, o = np.asarray(a, float), np.asarray(b, float), np.asarray(out, float) * off
    L = np.linalg.norm(b - a)
    P = lambda p, y, k=1.: (p[0] + o[0] * k, y, p[1] + o[1] * k)
    for i in range(n):
        y = y0 + (y1 - y0) * i / (n - 1)
        d = unit((b[0] - a[0], 0, b[1] - a[1]))
        m = frame(P((a + b) / 2, y), (0, 1, 0), d)
        V.add(box(0, 0, 0, L, r * 1.1, r * 3.4), at=m, bevel=0, density=.6)
    k = posts or max(2, int(L / .45) + 1)
    for i in range(k):
        q = a + (b - a) * (i + .02 * (k - 1) / 1) / (k - 1 + .04 * (k - 1)) if k > 1 else a
        V.add(cyl(P(q, y0 - .02), P(q, y1 + .02), r * 1.2, 4), bevel=0, density=.5)
        if i % 2 == 0:
            V.add(cyl(P(q, y0 + .1, 0), P(q, y0 + .1), r * 1.2, 4), bevel=0, density=.5)


def machine_gun(V, m, long=1.2, r=.022, box_side=1, style='50'):
    """Local X forward, origin at the trunnion."""
    V.add(box(-.12, 0, 0, .52, .13, .095), 'gun', at=m, bevel=.01)
    V.add(cyl((.13, .012, 0), (.13 + long * .28, .012, 0), r * 1.75, 8), 'gun', at=m, bevel=0)
    V.add(cyl((.13, .012, 0), (.13 + long, .012, 0), r, 7), 'gun', at=m, bevel=0)
    V.add(cyl((.05 + long, .012, 0), (.15 + long, .012, 0), r * 1.6, 7), 'gun', at=m, bevel=0)
    V.add(box(-.02, -.02, box_side * .15, .3, .2, .16), 'body2', at=m, bevel=.012)
    V.add(box(-.44, .0, 0, .12, .05, .12), 'gun', at=m, bevel=.01)


def rws(V, x, y, z, s=1., missile=False, look=1):
    """A remote weapon station with its sensor pod."""
    m = move(x, y, z) @ np.diag([s, s, s, 1])
    V.add(lathe([(0, .24), (.06, .24), (.075, .19), (.16, .17)], 16, axis=UP), at=m, bevel=0)
    V.add(box(-.03, .22, 0, .3, .13, .34), at=m, bevel=.02)
    for k in (-1, 1):
        V.add(prism([(-.13, .2), (.12, .2), (.09, .46), (-.07, .46)], k * .17 - .02, k * .17 + .02), at=m, bevel=.01)
    machine_gun(V, m @ move(.06, .42, 0), .95, box_side=-look)
    V.add(box(.05, .47, look * .34, .3, .26, .22), at=m, bevel=.02)
    V.add(cyl((.19, .5, look * .30), (.215, .5, look * .30), .065, 10), 'glass', at=m, bevel=0)
    V.add(cyl((.19, .42, look * .39), (.215, .42, look * .39), .04, 8), 'glass', at=m, bevel=0)


def sight(V, x, y, z, w=.42, h=.34, l=.5, glass=.62, doors=True, back=0., turned=0):
    """An armoured box with a window: the gunner's main sight."""
    m = move(x, y, z) @ turn('y', turned)
    V.add(prism([(-l / 2, 0), (l / 2, 0), (l / 2, h * .92), (l / 2 - .07, h), (-l / 2 + back, h)], -w / 2, w / 2), at=m, bevel=.018)
    V.add(box(l / 2 + .002, h * .5, 0, .02, h * .68, w * .8), 'dark', at=m, bevel=0)
    V.add(box(l / 2 + .008, h * .5, 0, .02, h * .56, w * glass), 'glass', at=m, bevel=0)
    if doors:
        for k in (-1, 1):
            V.add(box(l / 2 + .05, h * .5, k * w * .47, .13, h * .7, .018), at=m, bevel=0, density=.7)


def pano(V, x, y, z, r=.2, h=.5, box_head=False, turned=0, eyes=2):
    """The commander's panoramic sight."""
    m = move(x, y, z) @ turn('y', turned)
    V.add(lathe([(0, r * 1.15), (h * .16, r * 1.12), (h * .2, r * .8), (h * .32, r * .8)], 16, axis=UP), at=m, bevel=0)
    if box_head:
        V.add(box(0, h * .66, 0, r * 1.7, h * .66, r * 1.7), at=m, bevel=.025)
        f = r * .85
    else:
        V.add(lathe([(h * .32, r * .7), (h * .36, r), (h * .92, r), (h, r * .82), (h, 0)], 18, axis=UP), at=m, bevel=0)
        V.add(box(r * .75, h * .66, 0, r * .6, h * .46, r * 1.35), at=m, bevel=.015)
        f = r * 1.05
    V.add(box(f + .004, h * .7, 0, .016, h * .32, r * 1.05), 'glass', at=m, bevel=0)
    if eyes > 1:
        V.add(cyl((f, h * .44, -r * .35), (f + .02, h * .44, -r * .35), r * .16, 8), 'glass', at=m, bevel=0)


def barrel(V, start, long, r, evac=None, sleeves=(), brake=None, n=18, taper=.85, muzzle_r=None, mat='body2', bore=.62):
    """A cannon along +X. evac: (from, to, r) as shares of the length; sleeves: places of the clamps."""
    x, y, z = start
    e = r * taper
    P = [(0, r), (long * .45, r * .97), (long * .46, e * 1.04), (long, e)]
    V.add(lathe([*P[:-1], (long, e), (long, e * bore), (long - .22, e * bore)], n, start), mat, bevel=0)
    V.add(cyl((x + long - .2, y, z), (x + long - .17, y, z), e * bore, n), 'dark', bevel=0)
    if evac:
        a, b, q = evac
        d = (b - a) * long
        V.add(lathe([(a * long, r), (a * long + d * .12, q), (b * long - d * .12, q), (b * long, r)], n, start), mat, bevel=0)
    for s in sleeves:
        V.add(lathe([(s * long - .03, r * .98), (s * long - .022, r * 1.13), (s * long + .022, r * 1.13), (s * long + .03, r * .98)], n, start), mat, bevel=0, density=.8)
    if brake == 'double':        # two baffles
        V.add(lathe([(long - .06, e), (long, e * 1.65), (long + .1, e * 1.7), (long + .13, e * 1.05), (long + .2, e * 1.05), (long + .26, e * 1.65), (long + .4, e * 1.62), (long + .44, e * 1.2), (long + .44, e * .8), (long + .3, e * .75)], n, start), 'gun', bevel=0)
        for k in (-1, 1):
            V.add(box(x + long + .17, y, z + k * e * 1.2, .16, e * 1.3, e * .3), 'dark', bevel=0, density=.5)
        return x + long + .44
    if brake == 'slot':          # a long multi slot brake
        L = .8
        V.add(lathe([(long - .05, e), (long, e * 1.32), (long + L - .04, e * 1.32), (long + L, e * 1.15), (long + L, e * .8), (long + L - .2, e * .75)], n, start), 'gun', bevel=0)
        for i in range(6):
            for k in (-1, 1):
                V.add(box(x + long + .1 + i * .11, y, z + k * e * 1.22, .045, e * 1.5, e * .3), 'dark', bevel=0, density=.4)
        return x + long + L
    if brake == 'collar':        # muzzle reference collar
        V.add(lathe([(long - .12, e), (long - .1, e * 1.2), (long - .01, e * 1.2), (long, e)], n, start), mat, bevel=0)
        V.add(box(x + long - .06, y + e * 1.25, z, .1, .05, .06), 'gun', bevel=0, density=.5)
    return x + long


def window(V, corners, face, t=.03, glass_in=.16, mat='body'):
    """A pane in a raised frame; corners outside CCW."""
    q = towards(corners, face)
    c = sum(q) / 4
    n = unit(np.cross(q[2] - q[0], q[3] - q[1]))
    V.add(plate(q, t), mat, bevel=.012)
    i = [p + (c - p) * glass_in + n * t for p in q]
    V.add(plate(i, .006), 'glass', bevel=0)


def door(V, corners, face, t=.025, handle=1):
    q = towards(corners, face)
    V.add(plate(q, t), bevel=.012)
    n = unit(np.cross(q[2] - q[0], q[3] - q[1]))
    u = unit(q[1] - q[0])
    h = (q[0] if handle > 0 else q[1]) + (q[3] - q[0]) * .55 + u * .14 * handle + n * (t + .015)
    V.add(put(box(0, 0, 0, .16, .025, .035), frame(h, n, u)), 'gun', bevel=0, density=.5)


def skirt(V, xs, y0, y1, z, t=.05, side=1, cut=0., bevel=.014, mat='body', **k):
    """Side plates between the x positions; lower edge may rise at both ends."""
    for i, (a, b) in enumerate(zip(xs, xs[1:])):
        ya = y0 + (cut if i == 0 else 0)
        yb = y0 + (cut if i == len(xs) - 2 else 0)
        V.add(prism([(a + .012, ya), (b - .012, yb), (b - .012, y1), (a + .012, y1)], z, z + t), mat, bevel=bevel, **k)
        V.add(prism([(a + .012, ya), (b - .012, yb), (b - .012, y1), (a + .012, y1)], -z - t, -z), mat, bevel=bevel, **k)
        for d in (.12, .88):
            x = a + (b - a) * d
            bolts(V, [(x, y1 - .07, z + t), (x, y1 - .07, -z - t)][:1], (0, 0, 1))
            bolts(V, [(x, y1 - .07, -z - t)], (0, 0, -1))


def stripe(V, p, q, h, out, t=.006):
    """The small light in the colour of the side."""
    p, q = np.asarray(p, float), np.asarray(q, float)
    d = q - p
    m = frame((p + q) / 2, out, d)
    L = np.linalg.norm(d)
    V.add(box(0, t / 2, 0, L + .05, t, h + .05), 'gun', at=m, bevel=0, density=.6)
    V.add(box(0, t, 0, L, t, h), 'team', at=m, bevel=0)


# --------------------------------------------------------- wheeled vehicles
def monocoque(V, stations, mat='body', **k):
    """Armoured body from cross sections (x, y0, ym, y1, half width at y0, ym, y1)."""
    V.add(loft(*[[(x, a, -p), (x, a, p), (x, b, q), (x, c, r), (x, c, -r), (x, b, -q)] for x, a, b, c, p, q, r in stations]), mat, **k)


def fender(V, x, y, r, z0, z1, a0=20, a1=160, t=.035, n=6, mat='body'):
    """A mudguard over a wheel, on both sides."""
    A = [radians(a0 + (a1 - a0) * i / n) for i in range(n + 1)]
    # pieces, because the section is not convex
    for i in range(n):
        a, b = A[i], A[i + 1]
        q = [(x + R * cos(c), y + R * sin(c)) for R, c in ((r, a), (r + t, a), (r + t, b), (r, b))]
        V.sym(prism(q, z0, z1), mat, bevel=0, density=.8)


def underbody(V, x0, x1, y, w=.42, h=.26, axles=(), r=.5, track=1.0):
    """Ladder frame, axles, springs."""
    V.sym(span(x0, x1, y, y + h, w - .05, w + .05), 'under', bevel=.012, density=.7)
    for i in range(int((x1 - x0) / 1.3) + 1):
        x = x0 + .1 + i * (x1 - x0 - .2) / int((x1 - x0) / 1.3)
        V.add(span(x - .05, x + .05, y + .04, y + h - .04, -w, w), 'under', bevel=0, density=.5)
    for x in axles:
        V.add(cyl((x, r, -track), (x, r, track), .09, 8), 'under', bevel=0, density=.5)
        V.add(lathe([(-.2, .05), (-.1, .2), (.1, .2), (.2, .05)], 10, (x, r, 0), (0, 0, 1)), 'under', bevel=0, density=.5)
        V.sym(rod([(x - .5, y + .08, w + .1), (x, r + .1, w + .1), (x + .5, y + .08, w + .1)], .045, 5), 'gun', bevel=0, density=.5)


def cab(V, x0, x1, w, y0, belt_, y1, rake=.25, tuck=.08, back=0., doors=((.12, .62),), face='truck', split=2, mat='body', panel=.6, side_glass=True):
    """A flat fronted cab. x0 rear wall, x1 nose, w half width, belt_: lower edge of the windows,
    rake: how far the screen leans back, tuck: how far the walls lean in above the belt."""
    L = x1 - x0
    nose = x1 - .06
    loops = []
    for z in (-1, 1):
        loops.append([(x0, y0, z * w), (nose, y0, z * w), (x1, belt_, z * w), (x0, belt_, z * w)])
    V.add(loft(*[[(x, y, z) for x, y, z in q] for q in loops]), mat, bevel=.03, panel=panel)
    top = [(x0 + back, y1, w - tuck), (x1 - rake, y1, w - tuck)]
    V.add(wedge(both([(x0, belt_, w), (x1, belt_, w), *top])), mat, bevel=.03, panel=panel)
    # screens
    f = lambda s, t: (x1 - rake * t + .0, belt_ + (y1 - belt_) * t, (w - tuck * t) * s)
    for i in range(split):
        a, b = -1 + 2 * i / split + .06, -1 + 2 * (i + 1) / split - .06
        window(V, [f(a, .1), f(b, .1), f(b, .86), f(a, .86)], (1, .3, 0), .03, .1, mat)
        V.add(cyl(np.add(f(a + .12, .1), (.04, 0, 0)), np.add(f(b - .2, .6), (.045, 0, 0)), .012, 4), 'gun', bevel=0)
    for s in (1, -1):
        g = lambda x, t: (x0 + L * x - (rake * t * x if x > .8 else 0) + (back * t if x < .1 else 0), belt_ + (y1 - belt_) * t, s * (w - tuck * t))
        for a, b in doors:
            door(V, [(x0 + L * a, y0 + .08, s * w), (x0 + L * b, y0 + .08, s * w), (x0 + L * b, belt_ - .02, s * w), (x0 + L * a, belt_ - .02, s * w)], (0, 0, s), handle=-s if s > 0 else 1)
            if side_glass:
                window(V, [g(a, .06), g(b, .06), g(b, .86), g(a, .86)], (0, .2, s), .025, .12, mat)
        # mirror, step, lamps
        V.add(rod([(x1 - .2, belt_ + .05, s * w), (x1 + .02, belt_ + .12, s * (w + .24)), (x1 + .02, belt_ + .55, s * (w + .24)), (x1 - .28, belt_ + .62, s * (w - .04))], .014, 4), 'gun', bevel=0)
        V.add(box(x1 + .03, belt_ + .32, s * (w + .24), .05, .4, .2), 'gun', bevel=.012)
        V.add(box(x0 + L * .4, y0 - .12, s * (w - .08), .5, .04, .22), 'gun', bevel=0)
        V.add(box(x0 + L * .4, y0 - .34, s * (w - .08), .42, .04, .2), 'gun', bevel=0)


def bumper(V, x, y, w, h=.3, d=.22, lamps=.72, mat='body'):
    V.add(wedge(both([(x - d, y, w), (x, y + .04, w - .12), (x - d, y + h, w), (x, y + h - .03, w - .12)])), mat, bevel=.025)
    for s in (1, -1):
        V.add(box(x + .01, y + h * .52, s * (w * lamps), .04, h * .62, .34), 'gun', bevel=.01)
        V.add(cyl((x + .03, y + h * .55, s * (w * lamps + .07)), (x + .045, y + h * .55, s * (w * lamps + .07)), .075, 10), 'lamp', bevel=0)
        V.add(cyl((x + .03, y + h * .55, s * (w * lamps - .1)), (x + .045, y + h * .55, s * (w * lamps - .1)), .05, 8), 'lamp', bevel=0)
        hook(V, x + .01, y + .1, s * w * .35, 1)


def jack(V, x, y, z, h=.55):
    """An outrigger, folded up, on both sides."""
    V.sym(span(x - .11, x + .11, y - .1, y + h, z - .1, z + .1), bevel=.018)
    V.sym(cyl((x, y - .22, z), (x, y - .1, z), .07, 8), 'steel', bevel=0)
    V.sym(cyl((x, y - .27, z), (x, y - .22, z), .19, 12), 'gun', bevel=0)


def tank(V, x0, x1, y, z, r=.3, flat=True):
    """A fuel tank under the frame."""
    if flat:
        V.sym(span(x0, x1, y - r, y + r, z - r * .8, z + r * .8), bevel=.05)
    else:
        V.sym(cyl((x0, y, z), (x1, y, z), r, 14), bevel=0)
    for x in (x0 + (x1 - x0) * .25, x0 + (x1 - x0) * .75):
        V.sym(span(x - .025, x + .025, y - r - .012, y + r + .012, z - r * .82, z + r * .82), 'gun', bevel=0)


def launch_pod(V, x0, x1, y, z, h, w, rows, cols, r, ribs=4, mat='body', caps='missile', open_=False):
    """A box of launch tubes looking forward."""
    V.add(span(x0, x1, y - h / 2, y + h / 2, z - w / 2, z + w / 2), mat, bevel=.03, panel=.6)
    for i in range(ribs):
        x = x0 + (x1 - x0) * (i + .5) / ribs
        V.add(span(x - .045, x + .045, y - h / 2 - .035, y + h / 2 + .035, z - w / 2 - .035, z + w / 2 + .035), mat, bevel=.014)
    V.add(span(x1 - .1, x1 + .03, y - h / 2 - .03, y + h / 2 + .03, z - w / 2 - .03, z + w / 2 + .03), mat, bevel=.018)
    V.add(span(x1 + .03, x1 + .034, y - h / 2 + .03, y + h / 2 - .03, z - w / 2 + .03, z + w / 2 - .03), 'gun', bevel=0)
    for j in range(rows):
        for i in range(cols):
            p = (y + h * ((j + .5) / rows - .5) * .92, z + w * ((i + .5) / cols - .5) * .94)
            V.add(lathe([(-.02, r), (.06, r), (.06, r * .86), (.0, r * .84)], 14, (x1 + .035, *p)), mat, bevel=0)
            V.add(lathe([(0, r * .84), (.02, r * .5), (.025, 0)], 12, (x1 + .04, *p)), caps, bevel=0)
