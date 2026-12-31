"""Paint for the national vehicles: camouflage in object space, wear, dust,
panel lines and lettering, on a texture that the unwrapped mesh shares."""
import os
import zlib

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

# material: colour (sRGB 0-255), roughness, metalness, painted
MATERIALS = {
    'iridium': ((51, 46, 44), .13, .23, 0), 'deck': ((90, 94, 96), .78, .1, 1),
    'body': (None, .67, .06, 1), 'body2': (None, .69, .06, 1), 'wheel': (None, .72, .06, 1), 'under': (None, .82, .05, 1),
    'gun': ((74, 74, 70), .52, .52, 0), 'track': ((98, 88, 76), .62, .5, 0), 'steel': ((128, 124, 116), .46, .75, 0),
    'rubber': ((58, 55, 51), .88, .0, 0), 'dark': ((26, 26, 26), .85, .1, 0), 'glass': ((38, 56, 62), .16, .25, 0), 'amber': ((116, 72, 40), .2, .3, 0),
    'lamp': ((196, 200, 196), .22, .2, 0), 'canvas': ((112, 105, 78), .93, .0, 0), 'canvas2': ((84, 90, 68), .93, .0, 0), 'strap': ((62, 56, 44), .9, .0, 0),
    'wood': ((140, 112, 78), .8, .0, 0), 'cable': ((88, 82, 74), .55, .55, 0), 'team': ((60, 80, 92), .5, .1, 0), 'red': ((132, 44, 36), .4, .1, 0),
    'white': ((190, 190, 182), .6, .05, 1), 'radome': ((150, 150, 134), .74, .02, 1), 'missile': ((128, 128, 114), .6, .1, 1), 'nose': ((60, 62, 56), .6, .1, 0),
    'tile': ((52, 54, 54), .5, .1, 0), 'heat': ((104, 84, 70), .5, .55, 0),
}
# base coat, second coat (plain parts), wheels, dust
NATIONS = {
    'jp': dict(plain=(121,126,94), wheel=(108,114,87), dust=(148,139,107)),
    'cn': dict(plain=(140, 141, 104), wheel=(134, 135, 100), dust=(158, 142, 110)),
    'us': dict(plain=(188, 169, 133), wheel=(176, 157, 123), dust=(178, 160, 126)),
    'ru': dict(plain=(118, 124, 91), wheel=(116, 121, 90), dust=(152, 136, 106)),
    'gb': dict(plain=(117, 124, 90), wheel=(114, 120, 88), dust=(146, 134, 106)),
    'fr': dict(plain=(121, 127, 93), wheel=(118, 123, 92), dust=(156, 140, 110)),
    'de': dict(plain=(111, 121, 91), wheel=(108, 117, 88), dust=(146, 134, 106)),
}
_modules = ['fleet_cn', 'fleet_us', 'fleet_ru', 'fleet_gb', 'fleet_fr', 'fleet_de', 'fleet_air', 'fleet_sea', 'fleet_aew', 'fleet_jetwing', 'fleet_rotor', 'fleet_motor', 'fleet_support']


def vehicle(name):
    import importlib
    for m in _modules:
        try:
            q = importlib.import_module(m)
        except ModuleNotFoundError as e:
            if e.name != m:
                raise
            continue
        if name in q.FLEET:
            return q.FLEET[name]()
    raise KeyError(name)


# ------------------------------------------------------------------- noise
_grid = np.random.default_rng(11).random((64, 64, 64)).astype(np.float32)


def noise(P, size, seed=0):
    """Smooth value noise 0..1, one cell = `size` metres."""
    q = P / size + np.array((seed * 7.31, seed * 3.77, seed * 5.13), np.float32) + 1000
    i = np.floor(q).astype(np.int32)
    f = (q - i).astype(np.float32)
    f = f * f * (3 - 2 * f)
    out = np.zeros(len(P), np.float32)
    i &= 63
    j = (i + 1) & 63
    for a in (0, 1):
        x = (j if a else i)[:, 0]
        wx = f[:, 0] if a else 1 - f[:, 0]
        for b in (0, 1):
            y = (j if b else i)[:, 1]
            wy = wx * (f[:, 1] if b else 1 - f[:, 1])
            out += wy * ((1 - f[:, 2]) * _grid[x, y, i[:, 2]] + f[:, 2] * _grid[x, y, j[:, 2]])
    return out


def fbm(P, size, seed=0, octaves=3):
    out, w = 0, 0
    for k in range(octaves):
        out = out + noise(P, size / 2 ** k, seed + k * 3) * .5 ** k
        w += .5 ** k
    return out / w


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# -------------------------------------------------------------- camouflage
def facing(P, N):
    """Two flat coordinates on the wall a point belongs to, for hard edged patterns."""
    a = np.abs(N)
    k = np.where((a[:, 1] > .62), 1, np.where(a[:, 0] > a[:, 2], 0, 2))
    u = np.where(k == 0, P[:, 2], P[:, 0])
    v = np.where(k == 1, P[:, 2], P[:, 1])
    return u, v, k


def layer(col, mask, c):
    return col + mask[:, None] * (np.asarray(c, np.float32) - col)


def digital(P, N, seed, colors, cell=.12):
    """Square blocks: small and large ones, a third of the scale apart."""
    u, v, k = facing(P, N)
    def block(s):
        return np.column_stack(((np.floor(u / s) + .5) * s, (np.floor(v / s) + .5) * s, k * 7.7)).astype(np.float32)
    fine, wide = block(cell), block(cell * 2)
    stretch = np.array((.62, 1., 1.), np.float32)
    col = np.tile(np.asarray(colors[0], np.float32), (len(P), 1))
    for i, (c, cut) in enumerate(zip(colors[1:], (.53, .575, .635))):
        f = noise(wide * stretch, .95, seed + i * 5) * .62 + noise(fine * stretch, .42, seed + i * 5 + 1) * .26 + noise(fine, .13, seed + i * 5 + 2) * .12
        col = layer(col, (f > cut).astype(np.float32), c)
    return col


def blobs(P, seed, base, coats, soft=.012):
    """Sprayed areas with narrow soft edges: (colour, threshold, size, stretch)."""
    col = np.tile(np.asarray(base, np.float32), (len(P), 1))
    for i, (c, cut, size, stretch) in enumerate(coats):
        q = P * np.asarray(stretch, np.float32)
        w = q + (np.column_stack([noise(P, .5, seed + i * 9 + j) for j in range(3)]) - .5) * .35
        f = noise(w, size, seed + i * 9 + 4) * .8 + noise(w, size * .45, seed + i * 9 + 5) * .2
        col = layer(col, ss(cut - soft, cut + soft, f), c)
    return col


def coat(nation, P, N, seed, style=None):
    s = style or nation
    if s == 'cn':
        return digital(P, N, seed, [(163, 162, 120), (116, 125, 88), (136, 119, 84), (82, 86, 69)])
    if s in ('naval', 'jet'):
        if s == 'naval':
            base = (144, 151, 151)
            return blobs(P, seed, base, [((128, 138, 141), .59, 3, (1, 2, 1))], .07)
        if nation == 'ru':
            return digital(P, N, seed, [(106, 123, 132), (145, 153, 152), (86, 101, 116), (133, 144, 151)], cell=.36)
        base = dict(cn=(96, 104, 107), us=(109, 114, 115), de=(132, 140, 145),
                    jp=(112,127,139), gb=(127, 132, 136), fr=(115, 129, 139))[nation]
        return blobs(P, seed, base, [(tuple(x - 19 for x in base), .52, 1.8, (1, 1, 1))], .032)
    if s == 'cn-air':
        return blobs(P, seed, (88, 94, 98), [((76, 82, 87), .54, 1.8, (1, 1, 1))], .1)
    if s == 'us':
        return blobs(P, seed, (188, 167, 130), [((174, 153, 118), .54, 1.5, (1, 1.4, 1))], .1)
    if s == 'us-green':
        return blobs(P, seed, (118, 125, 93), [((134, 112, 83), .56, 1.5, (.8, 1, 1)), ((70, 71, 62), .665, 1.2, (.8, 1, 1))])
    if s == 'ru':
        return blobs(P, seed, (115, 122, 88), [((164, 149, 113), .575, 1.15, (.75, 1.1, 1)), ((70, 72, 62), .655, 1.0, (.8, 1.2, 1))])
    if s == 'ru-green':
        return blobs(P, seed, (120, 126, 94), [((108, 115, 84), .55, 1.6, (1, 1, 1))], .1)
    if s == 'jp':
        return blobs(P, seed, (106,120,86), [((130,110,83), .517, 1.2, (.7,1.2,1)), ((81,85,62),.67,1.1,(1,1,1))])
    if s == 'gb':
        return blobs(P, seed, (122, 128, 95), [((86, 87, 77), .59, 1.15, (.6, 1.3, 1))])
    if s == 'fr':
        return blobs(P, seed, (124, 130, 96), [((144, 122, 91), .56, 1.15, (.7, 1.2, 1)), ((74, 73, 66), .645, .95, (.6, 1.3, 1))])
    if s == 'de':
        return blobs(P, seed, (112, 121, 92), [((124, 102, 78), .57, 1.1, (.85, 1, 1)), ((77, 78, 71), .625, .95, (.9, 1, 1))])
    raise KeyError(s)


# --------------------------------------------------------------- lettering
FONT = os.environ.get('ARMORY_FONT', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf')
INK = {'white': (196, 194, 184), 'black': (48, 48, 45), 'yellow': (184, 152, 72), 'red': (140, 52, 42)}


def letters(col, V, P, N, part):
    done = np.zeros(len(P), np.float32)
    for text, o, out, ahead, h, color, where in V.marks:
        out = np.asarray(out, float) / np.linalg.norm(out)
        u = np.asarray(ahead, float)
        u = u - out * (u @ out)
        u /= np.linalg.norm(u)
        v = np.cross(out, u)
        d = P - np.asarray(o, float)
        near = (np.abs(d @ out) < .16) & (N @ out > .8) & (part == where)
        im = Image.new('L', (900, 128), 0)
        g = ImageDraw.Draw(im)
        if text == '#bars':
            for i in range(4):
                g.rectangle((20 + i * 52, 14, 48 + i * 52, 114), fill=255)
            w = 230
        elif text == '#chevron':
            g.line([(20, 110), (70, 20), (120, 110)], fill=255, width=22)
            w = 140
        else:
            f = ImageFont.truetype(FONT, 118)
            w = g.textlength(text, font=f)
            g.text((0, -10), text, font=f, fill=255)
        a = np.asarray(im, np.float32) / 255
        px, py = (d @ u) / h * 100 + w / 2, 64 - (d @ v) / h * 100
        ok = near & (px >= 0) & (px < 899) & (py >= 0) & (py < 127)
        m = np.zeros(len(P), np.float32)
        m[ok] = a[py[ok].astype(int), px[ok].astype(int)] * (noise(P[ok], .05, 91) > .24)
        col = layer(col, m * .88, INK[color])
        done = np.maximum(done, m)
    return col, done


# ------------------------------------------------------------- panel lines
def polygons(comps, G, tri, P, rng):
    """Shade per flat face: its own tone, and on large plates a seam and fasteners near the border."""
    comp, poly = G['comp'][tri], G['poly'][tri]
    key = comp.astype(np.int64) * 100000 + poly
    order = np.argsort(key, kind='stable')
    keys, start = np.unique(key[order], return_index=True)
    end = np.r_[start[1:], len(order)]
    tone, seam, bolt = (np.zeros(len(P), np.float32) for _ in range(3))
    for k, s, e in zip(keys, start, end):
        c = comps[k // 100000]
        at = order[s:e]
        if len(at) < 60:
            continue
        tone[at] = rng.normal(0, .02)
        if not c['panel']:
            continue
        m = c['places'][c['ref']]
        q = c['polys'][k % 100000] @ m[:3, :3].T + m[:3, 3]
        n = np.cross(q[2] - q[0], q[-1] - q[0])
        if len(q) < 3 or np.linalg.norm(n) < 1e-8:
            continue
        n /= np.linalg.norm(n)
        a = np.roll(q, -1, 0) - q
        L = np.linalg.norm(a, axis=1)
        if L.max() < .5:
            continue
        x = P[at]
        t = np.clip(((x[:, None] - q[None]) * a[None]).sum(-1) / (L ** 2 + 1e-12), 0, 1)
        d = np.linalg.norm(x[:, None] - q[None] - t[..., None] * a[None], axis=-1)
        near = d.argmin(1)
        dist = d.min(1)
        if dist.max() < .13:
            continue
        if rng.random() < c['panel']:
            line = np.exp(-((dist - .055) / .009) ** 2)
            seam[at] = np.maximum(seam[at], line)
            along = t[np.arange(len(x)), near] * L[near]
            f = np.abs((along / .17) % 1 - .5) * .17
            bolt[at] = np.maximum(bolt[at], np.exp(-(((dist - .088) / .014) ** 2 + (f / .014) ** 2)))
        # one or two cuts across the long side
        i = L.argmax()
        u = a[i] / L[i]
        s_ = (x - q[i]) @ u
        r0, r1 = ((q - q[i]) @ u).min(), ((q - q[i]) @ u).max()
        for j in range(int((r1 - r0) / 1.15)):
            w = r0 + (r1 - r0) * (j + 1 + rng.uniform(-.22, .22)) / (int((r1 - r0) / 1.15) + 1)
            seam[at] = np.maximum(seam[at], np.exp(-((s_ - w) / .008) ** 2) * (dist > .055))
    return tone, seam, bolt


# ------------------------------------------------------------------- paint
def paint(V, comps, G, shade, bevel, tpu, DEST, RES, SUPER):
    ids, bary = G['ids'], G['bary']
    used = ids >= 0
    tri = ids[used]
    b = bary[used]
    w = np.column_stack((1 - b.sum(1), b)).astype(np.float32)
    P = np.einsum('ij,ijk->ik', w, G['p'][tri].astype(np.float32))
    N = np.einsum('ij,ijk->ik', w, G['n'][tri].astype(np.float32))
    N /= np.maximum(1e-6, np.linalg.norm(N, axis=1))[:, None]
    seed = zlib.crc32(V.name.encode()) % 997
    rng = np.random.default_rng(seed)
    up = lambda a: cv2.resize(fill(a), None, fx=SUPER, fy=SUPER, interpolation=cv2.INTER_LINEAR)[used]

    def fill(a):
        have = (np.abs(a).sum(-1) > 1e-5).astype(np.uint8)
        _, lab = cv2.distanceTransformWithLabels(1 - have, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        return a[have > 0][lab - 1]
    ao = up(shade)
    Nb = up(bevel)
    Nb /= np.maximum(1e-6, np.linalg.norm(Nb, axis=1))[:, None]
    near, mid, far = ao.T
    names = np.array([c['mat'] for c in comps])
    part = np.array([c['part'] for c in comps])[G['comp'][tri]]
    mats = sorted(set(names))
    mi = np.array([mats.index(n) for n in names])[G['comp'][tri]]
    theme = NATIONS[V.nation]
    plain = V.opt.get('plain') or theme['plain']
    col = np.zeros((len(P), 3), np.float32)
    rough, metal, painted = (np.zeros(len(P), np.float32) for _ in range(3))
    is_ = lambda *k: np.isin(mi, [mats.index(n) for n in k if n in mats])
    for i, m in enumerate(mats):
        c, r, mm, p = MATERIALS[m]
        k = mi == i
        if m == 'body':
            q = coat(V.nation, P[k], N[k], V.opt.get('seed', seed), V.opt.get('style'))
        else:
            q = {'body2': plain, 'wheel': V.opt.get('wheel') or theme['wheel'], 'under': tuple(v * .8 for v in plain)}.get(m, c)
        col[k], rough[k], metal[k], painted[k] = q, r, mm, p
    if 'finish' in V.opt:
        V.opt['finish'](col, rough, metal, painted, P, N, is_('body'))
    col, ink = letters(col, V, P, N, part)
    tone, seam, bolt = polygons(comps, G, tri, P, rng)
    seam, bolt = seam * painted, bolt * painted
    grain = rng.standard_normal(len(P)).astype(np.float32)
    fine, midn, big = fbm(P, .09, 21, 2), fbm(P, .32, 31, 3), fbm(P, 1.3, 41, 3)
    # sun-bleached decks, uneven spray, tone of the single plates
    top = np.clip(N[:, 1], 0, 1)
    grey = col.mean(1, keepdims=True)
    col = col + (grey - col) * (.10 * top * painted)[:, None]
    col *= (1 + tone * 1.3 * painted + (big - .5) * .16 + (midn - .5) * .16 * (painted * .6 + .4) + (fine - .5) * .12 + grain * .012 + top * .07 * painted)[:, None]
    # rain washes the dirt down the walls
    wall = 1 - np.abs(N[:, 1])
    streak = noise(P * np.array((1, .09, 1), np.float32), .055, 51) * .6 + noise(P * np.array((1, .05, 1), np.float32), .13, 52) * .4
    col *= (1 - .26 * wall * ss(.52, .8, streak) * painted * ss(.2, .6, midn))[:, None]
    # dirt that stays in corners
    grime = np.clip(1 - near, 0, 1) * .75 + np.clip(1 - mid, 0, 1) * .55
    grime = np.clip(grime * (.65 + .8 * midn), 0, 1)
    col = layer(col, np.clip(grime * .62, 0, .8) * np.where(is_('team', 'glass', 'lamp'), .3, 1), (54, 46, 36))
    # edges: paint rubbed bright, then gone
    round_ = 1 - np.einsum('ij,ij->i', N, Nb)
    # bevels carry the averaged normal, so the change of the baked normal over the surface tells more
    sharp = np.clip(round_ * 7, 0, 1)
    edge = np.clip(edge_of(G, used, tri, N, Nb, P, tpu) + sharp * .6, 0, 1) * ss(.45, .85, near)
    rub = edge * ss(.34, .62, fine * .45 + midn * .55)
    col = layer(col, rub * .55 * painted, col + (240 - col) * .42)
    chip = edge * ss(.56, .63, fine * .6 + midn * .4 + grain * .02) * painted
    nick = ss(.80, .84, noise(P, .045, 61) * .75 + big * .25 + edge * .06) * painted * .75
    chip = np.clip(chip * .8 + nick, 0, 1)
    col = layer(col, chip * .8, (76, 70, 62))
    bare = edge * ss(.4, .6, fine) * is_('track', 'gun', 'steel', 'cable')
    col = layer(col, bare * .5, (158, 152, 142))
    # seams, bolts
    col *= (1 - .52 * seam)[:, None]
    col *= (1 + .12 * bolt)[:, None]
    # dust: thick near the ground, thin on the decks
    ground = 0 if V.opt.get('air') else 1
    low = np.exp(-np.clip(P[:, 1], 0, 9) / V.opt.get('mud', .42)) * ground
    d = low * (.35 + .75 * midn) + .17 * top * ss(.42, .7, midn) * ground + .22 * ground * low ** .5 * np.clip(1 - mid, 0, 1)
    d *= np.where(is_('rubber', 'track'), .82, 1) * np.where(is_('glass', 'team', 'lamp'), .25, 1)
    d = np.clip(d, 0, .72)
    col = layer(col, d, np.asarray(theme['dust'], np.float32) * .86)
    # occlusion, as on the other vehicles of the game: baked softly into the coat
    occ = np.clip(near, 0, 1) ** .6 * np.clip(mid, 0, 1) ** .6 * np.clip(.35 + .65 * far, 0, 1) ** .5
    occ = np.where(np.array([bool(c.get('swatch')) for c in comps])[G['comp'][tri]], .72, occ)
    occ = np.where(is_('team', 'lamp'), 1, occ)
    col *= (.34 + .74 * occ)[:, None]
    tex = {}
    keep = np.zeros((*used.shape, 3), np.float32)
    keep[used] = np.clip(col, 0, 255)
    tex['a'] = keep
    m = np.zeros_like(keep)
    r = rough + (midn - .5) * .16 + (fine - .5) * .12 + grain * .012 + seam * .08 + grime * .10 + d * .16 - rub * .10 * painted - chip * .14
    r = np.where(is_('glass', 'lamp', 'amber'), rough + d * .3, r)
    me = metal * (1 - d * .8) + chip * .5 + bare * .25
    m[used] = np.column_stack((is_('team') * .47, np.clip(r, .06, 1), np.clip(me, 0, 1))) * 255
    tex['m'] = m
    # relief: rounded normals of the bake plus the painted seams, bolts and cast texture
    h = np.zeros(used.shape, np.float32)
    cast = is_('track', 'canvas', 'canvas2', 'rubber') * 1.5 + painted * .55 + is_('gun') * .5
    h[used] = -seam * .9 + bolt * .9 - chip * .30 - nick * .15 + (fine - .5) * .9 * cast + grain * .055 * cast + (midn - .5) * .8 * is_('canvas', 'canvas2')
    _, lab = cv2.distanceTransformWithLabels((~used).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    flat = h[used][lab - 1]
    dx = cv2.Sobel(flat, cv2.CV_32F, 1, 0, ksize=3)[used] * .125 * SUPER
    dy = cv2.Sobel(flat, cv2.CV_32F, 0, 1, ksize=3)[used] * .125 * SUPER
    T, B = axes(G)
    T, B = T[tri], B[tri]
    T = T - N * np.einsum('ij,ij->i', N, T)[:, None]
    B = B - N * np.einsum('ij,ij->i', N, B)[:, None]
    k = .9
    nx = np.einsum('ij,ij->i', Nb, T) * k - dx * .55
    ny = np.einsum('ij,ij->i', Nb, B) * k - dy * .55
    q = np.column_stack((nx, ny, np.sqrt(np.clip(1 - nx * nx - ny * ny, .09, 1))))
    n = np.zeros_like(keep)
    n[used] = q
    tex['n'] = n
    cover = cv2.resize(used.astype(np.float32), (RES, RES), interpolation=cv2.INTER_AREA)
    for suffix, a in tex.items():
        a = cv2.resize(a, (RES, RES), interpolation=cv2.INTER_AREA) / np.maximum(cover, 1e-4)[..., None]
        have = (cover > .2).astype(np.uint8)
        dist, lab = cv2.distanceTransformWithLabels(1 - have, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        a = a[have > 0][lab - 1]
        if suffix == 'n':
            a = a / np.maximum(1e-5, np.linalg.norm(a, axis=-1))[..., None]
            a = a * 127.5 + 127.5
            a[dist > 6] = (128, 128, 255)
        else:
            mean = a[have > 0].mean(0)
            a[dist > 6] = mean if suffix == 'a' else (0, 170, 20)
        if suffix == 'm':
            a = cv2.resize(a, (RES // 2, RES // 2), interpolation=cv2.INTER_AREA)
        Image.fromarray(np.rint(np.clip(a, 0, 255)).astype(np.uint8)).save(DEST / f'{V.name}_{suffix}.webp', quality=V.opt.get('webp', {'a': 84, 'n': 78, 'm': 74})[suffix], method=6)
    a = keep[used]
    print('   coat', a[painted > 0].mean(0).round(), 'fill %.2f' % used.mean())


def axes(G):
    """Directions in which u and v grow, per triangle."""
    p, uv = G['p'], G['uv']
    e1, e2 = p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]
    a, b = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    n = np.cross(e1, e2)
    n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]
    c1, c2 = np.cross(e2, n), np.cross(n, e1)
    # dual basis: gradient of a function with values f1, f2 on the edges is (f1*c1 + f2*c2) / area
    T, B = c1 * a[:, :1] + c2 * b[:, :1], c1 * a[:, 1:] + c2 * b[:, 1:]
    T /= np.maximum(1e-12, np.linalg.norm(T, axis=1))[:, None]
    B /= np.maximum(1e-12, np.linalg.norm(B, axis=1))[:, None]
    return T.astype(np.float32), B.astype(np.float32)


def edge_of(G, used, tri, N, Nb, P, tpu):
    """Bevelled edges: where the interpolated normal leaves the true plane of its triangle."""
    p = G['p']
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]
    bend = 1 - np.einsum('ij,ij->i', N, n[tri].astype(np.float32))
    small = np.zeros(used.shape, np.float32)
    small[used] = np.clip(bend * 12, 0, 1)
    wide = cv2.GaussianBlur(small, (0, 0), 1.6)
    return np.clip(np.maximum(small, wide * 1.6)[used], 0, 1)
