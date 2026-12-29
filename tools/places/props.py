"""The things themselves. Every function gives a list of objects that stands on z = 0."""
from kit import *
from paint import *
from PIL import Image, ImageDraw
import random

WHITE = (243, 245, 243)
def glaze(name, pic=WHITE, rough=.16): return surface(name, pic, rough, uneven=.05)
def steel(name='steel', c=(176, 178, 180), rough=.3, metal=.6): return surface(name, c, rough, metal, speck=.04, uneven=.1)
def plain(w, h, col, seed=0, grain=6): return Image.fromarray(np.clip(paper(w, h, col, seed, grain), 0, 255).astype(np.uint8))

# ================================================================ the writing desk
def flask(color=(28, 58, 92), words='桌战'):
    """a steel thermos cup"""
    im = Image.new('RGB', (1536, 1024), color); a = arr(im) * (.94 + .12 * noise(1536, 1024, 3, 2, 2)[..., None]); im = Image.fromarray(a.astype(np.uint8)); d = ImageDraw.Draw(im)
    for x in (384, 1152): text(d, (x, 640), words, 'fun', 130, (226, 232, 236)); text(d, (x, 740), '真空保温 500 毫升', 'hei', 30, (170, 186, 200), 2)
    s = steel('flask_steel', (196, 197, 198), .22); p = surface('flask_body', save(im, 'flask_body'), .42, bump=(.0006, .00004), uneven=.08); r = .0335
    return [lathe('fl_foot', [(0, .0015), (r - .003, .0015), (r - .003, 0), (r - .001, 0), (r - .0002, .0012), (r - .0002, .012), (r - .0002, .012)], s, 72), lathe('fl_body', [(r, .012), (r, .012), (r, .012), (r, .164), (r, .164), (r - .0012, .172), (r - .004, .178), (r - .004, .178)], p, 72, (.012, .178)),
            lathe('fl_neck', [(r - .004, .178), (r - .004, .178), (r - .0036, .1812), (r - .0036, .1812), (r - .0016, .182), (r - .0016, .182)], s, 72),
            lathe('fl_cap', [(r - .0016, .182), (r - .0008, .183), (r - .0008, .183), (r - .001, .216), (r - .001, .216), (r - .0026, .2186), (r - .006, .2196), (r - .006, .2196), (r - .0068, .2188), (r - .0068, .2188), (0, .2188)], s, 72)]
# ---- books
BOOKS = {
    'desk': ('桌面收纳', '小空间整理术', (52, 74, 108), 'flat'), 'plan': ('项目管理', '从计划到落地', (232, 112, 44), 'flat'), 'code': ('算法入门', '图解版', (28, 122, 116), 'flat'), 'math': ('高等数学', '上册', (44, 86, 158), 'flat'), 'cook': ('家常菜', '一日三餐', (214, 72, 52), 'flat'), 'trip': ('自驾中国', '路线图册', (238, 190, 64), 'flat'), 'photo': ('手机摄影', '构图与光线', (238, 236, 230), 'flat'),
}
def cover(key, w=900, h=1260):
    t, who, col, kind = BOOKS[key]; gold = (208, 170, 96); seed = sum(map(ord, key))
    if kind in ('cloth', 'gold', 'thread'): base = cloth(w, h, col, seed, 4 if kind != 'gold' else 3)
    else: base = paper(w, h, col, seed, 5, 1)
    im = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    if kind == 'thread':
        q = plain(210, 760, (222, 210, 180), seed, 8); g = ImageDraw.Draw(q); g.rectangle([12, 12, 197, 747], outline=(30, 28, 26), width=5); g.rectangle([22, 22, 187, 737], outline=(30, 28, 26), width=2); text(g, (105, 350), t, 'brush' if len(t) > 3 else 'wei', 148, (24, 22, 20), 10, True); im.paste(q, (70, 70))
    elif kind == 'cloth': d.rectangle([80, 80, w - 80, h - 80], outline=gold, width=5); d.rectangle([98, 98, w - 98, h - 98], outline=gold, width=2); text(d, (w / 2, h * .42), t, 'wei', 210, gold, 18, True)
    elif kind == 'gold': text(d, (w / 2, h * .25), t, 'song', 170, gold, 16); text(d, (w / 2, h * .40), who, 'song', 64, gold, 12); d.ellipse([w / 2 - 120, h * .62, w / 2 + 120, h * .62 + 240], outline=gold, width=6); d.polygon(star(w / 2, h * .62 + 122, 74), fill=gold); [d.line([90, y, w - 90, y], fill=gold, width=4) for y in (90, h - 90)]
    elif kind == 'flat':  # a present-day trade cover: one colour, one block, a large title
        dark = sum(col) > 520; f = (30, 32, 34) if dark else (250, 250, 246); r = random.Random(seed); c2 = tuple(int(v * .72) if not dark else int(v * .88) for v in col); c3 = [(250, 204, 60), (238, 92, 60), (52, 190, 170), (240, 240, 236)][seed % 4]
        for i in range(6): x, y, q = r.random() * w, h * (.55 + .4 * r.random()), 120 + r.random() * 230; (d.ellipse if (seed + i) % 2 else d.rectangle)([x - q, y - q, x + q, y + q], fill=[c2, c3, c2, f][i % 4])
        d.rectangle([0, 0, w, h * .46], fill=col); text(d, (70, 190), t, 'hei', int(min(200, 760 / len(t))), f, 4, anchor='s'); text(d, (74, 350), who, 'hei', 56, f, 6, anchor='s'); d.rectangle([74, 440, 234, 454], fill=c3); text(d, (w - 250, h - 70), '桌战出版社', 'songl', 40, (250, 250, 246) if not dark else f, 2)
    else:
        dark = sum(col) > 380; f = (36, 32, 30) if dark else (232, 226, 208); r = random.Random(seed)
        for i in range(5): # hills in ink
            y0 = h * (.62 + i * .075); x = np.arange(0, w + 20, 20); y = y0 + 90 * (noise(len(x), 1, 14, seed + i, 3)[0] - .5) * 2.6 - 60 * np.exp(-((x - r.random() * w) / 160) ** 2); k = .16 + i * .13; c = tuple(int(col[j] * (1 - k) + (20, 34, 40)[j] * k if dark else col[j] * (1 - k) + (170, 196, 176)[j] * k * .5) for j in range(3)); d.polygon([(0, h)] + list(zip(x, y)) + [(w + 20, h)], fill=c)
        d.ellipse([w * .62, h * .4, w * .62 + 150, h * .4 + 150], fill=(196, 48, 32)); text(d, (w * .24, h * .34), t, 'brush', 220, f, 6, True); text(d, (w * .50, h * .16), who, 'songl', 54, f, 6)
    a = ink(im, seed, .1); return save(worn(a, seed, .5, .022, (206, 196, 176) if kind != 'thread' else (120, 124, 130)), 'cover_' + key)
def spine(key, w, h=1260):
    t, who, col, kind = BOOKS[key]; seed = sum(map(ord, key)); gold = (208, 170, 96); im = Image.fromarray(np.clip(cloth(w, h, col, seed) if kind not in ('modern', 'flat') else paper(w, h, col, seed, 5, 1), 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im); f = gold if kind in ('cloth', 'gold') else (30, 32, 34) if sum(col) > (520 if kind == 'flat' else 380) else (244, 242, 232); z = int(min(w * .74, 150))
    text(d, (w / 2, h * .36), t, {'gold': 'song', 'cloth': 'wei', 'flat': 'hei'}.get(kind, 'brush'), z, f, 8, True); d.rectangle([w * .3, h * .82, w * .7, h * .82 + w * .4], outline=f, width=4)
    if kind == 'gold': [d.line([0, y, w, y], fill=gold, width=6) for y in (70, 90, h - 90, h - 70)]
    return save(worn(ink(im, seed, .1), seed, .5, .05), 'spine_' + key)
def edges(name='pages', col=(226, 214, 186)):
    h, w = 256, 1024; a = np.ones((h, w, 3), np.float32) * col; r = np.random.default_rng(4); a *= (1 - .17 * r.random((h, 1, 1)) ** 2 - .05 * r.random((h, w, 1))) * (.92 + .16 * noise(w, h, 120, 3)[..., None]); return surface(name, save(a, name), .9, uneven=0)
def book(key, w=.145, d=.205, h=.028, page=(236, 230, 212)):
    """lies on its back, its spine to -x"""
    kind = BOOKS[key][3]; c = surface('c_' + key, cover(key), .62 if kind not in ('modern', 'flat') else .36, bump=(.0009, .00005) if kind not in ('modern', 'flat') else None); e = edges('pages_%d' % page[2], page); board = surface('b_' + key, BOOKS[key][2], .6, speck=.1)
    if kind == 'thread':
        o = [box('leaves', (w - .0006, d - .0006, h - .0012), e, .0006, 1, (0, 0, .0006)), box('front', (w, d, .0009), c, .0003, 1, (0, 0, h - .0009), crown=.0008), box('rear', (w, d, .0009), board, .0003, 1)]
        th = surface('thread', (228, 222, 204), .8); x0 = -w / 2 + .012; ys = np.linspace(-d / 2 + .012, d / 2 - .012, 6)
        o += [tube('sew', [(x0, -d / 2, h + .0008), (x0, d / 2, h + .0008)], .00055, th, 6, 0)] + [tube('sew', [(x0, y, h + .0008), (x0, y, h + .0008), (-w / 2 - .0005, y, h + .0004), (-w / 2 - .0005, y, h + .0004), (-w / 2 - .0005, y, 0)], .00055, th, 6, 0) for y in ys]; return o
    s = surface('s_' + key, spine(key, max(160, int(h * 6100))), .62 if kind not in ('modern', 'flat') else .36); t = .0028 if kind not in ('modern', 'flat') else .0007; g = .0032 if kind not in ('modern', 'flat') else .0002
    o = [box('leaves', (w - g - t, d - 2 * g, h - 2 * t), e, .0008, 1, (-g / 2 + t / 2, 0, t)), box('front', (w, d, t), c, t * .4, 2, (0, 0, h - t), crown=.0004), box('rear', (w, d, t), board, t * .4, 2)]
    k = 9; bm = bmesh.new(); L = bm.loops.layers.uv.new('uv'); rows = []  # the back: a shallow arch, its title runs from the head
    for i in range(k + 1):
        q = -1 + 2 * i / k; x = -w / 2 - (.0042 if kind not in ('modern', 'flat') else .0008) * (1 - q * q); rows.append([bm.verts.new((x, y, h / 2 + q * h / 2)) for y in (-d / 2, d / 2)])
    for i in range(k):
        f = bm.faces.new((rows[i][0], rows[i + 1][0], rows[i + 1][1], rows[i][1]))
        for l, u in zip(f.loops, ((i / k, 0), ((i + 1) / k, 0), ((i + 1) / k, 1), (i / k, 1))): l[L].uv = u
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=.0012); return o + [obj('spine', bm, s, 50)]
def pile(keys, sizes, seed=2):
    r = random.Random(seed); o = []; z = 0
    for i, (k, s) in enumerate(zip(keys, sizes)): o.append(place(book(k, *s), r.uniform(-.006, .006), r.uniform(-.006, .006), r.uniform(-.13, .13), z)); z += s[2] + .0004
    return o, z
# ---- office
def calculator():
    w, d, h = .098, .152, .02; k = [('GT', 1), ('记', 1), ('退', 1), ('%', 1), ('÷', 1), ('7', 0), ('8', 0), ('9', 0), ('√', 1), ('×', 1), ('4', 0), ('5', 0), ('6', 0), ('±', 1), ('−', 1), ('1', 0), ('2', 0), ('3', 0), ('C', 2), ('+', 1), ('0', 0), ('00', 0), ('.', 0), ('AC', 2), ('=', 1)]
    body = surface('ca_body', (52, 56, 60), .42, bump=(.0005, .00004), speck=.05); plate = Image.new('RGB', (980, 520), (24, 26, 28)); q = ImageDraw.Draw(plate)
    a = np.tile(np.linspace(166, 184, 260)[:, None, None], (1, 860, 1)) * np.array([.92, 1.0, .84]); plate.paste(Image.fromarray(a.astype(np.uint8)), (60, 210)); seg = {'1': 'bc', '9': 'abcdfg', '4': 'bcfg', '7': 'abc', '2': 'abged', '5': 'afgcd', '8': 'abcdefg', '6': 'afgedc', '0': 'abcdef'}
    for i, c in enumerate('19451'):
        x, y, u = 520 + i * 78, 262, 46; P = dict(a=(x, y, x + u, y), b=(x + u, y, x + u, y + 76), c=(x + u, y + 76, x + u, y + 152), d=(x, y + 152, x + u, y + 152), e=(x, y + 76, x, y + 152), f=(x, y, x, y + 76), g=(x, y + 76, x + u, y + 76))
        for s in seg[c]: q.line([p + (0 if j % 2 else -(p == 0)) for j, p in enumerate(P[s])], fill=(28, 34, 30), width=11)
    text(q, (190, 100), '桌战办公', 'hei', 66, (214, 218, 220)); [q.rectangle([560 + i * 92, 56, 644 + i * 92, 146], fill=(52, 30, 28), outline=(90, 60, 50), width=3) for i in range(4)]
    o = [box('ca', (w, d, h), body, .005, 5, crown=.0008), box('ca_plate', (w - .01, .0505, .0012), surface('ca_plate', save(plate, 'ca_plate'), .1, uneven=.02), .0005, 1, (0, d / 2 - .031, h + .0001))]
    for i, (c, t) in enumerate(k):
        im = Image.new('RGB', (160, 128), [(222, 222, 216), (92, 98, 104), (206, 74, 40)][t]); text(ImageDraw.Draw(im), (80, 62), c, 'hei', 74 if len(c) == 1 else 54, (30, 32, 34) if t == 0 else (240, 240, 236)); m = surface(f'ca_k{i}', save(im, f'ca_k{i}'), .45)
        o.append(box('key', (.0152, .0136, .0052), m, .0012, 2, (-w / 2 + .0155 + (i % 5) * .0168, d / 2 - .071 - (i // 5) * .0166, h - .0004), crown=-.0005))
    return o
def stapler():
    body = surface('st_body', (150, 26, 24), .3, uneven=.08, rust=.5); black = surface('st_black', (28, 29, 31), .55, bump=(.0008, .0001)); s = steel()
    prof = lambda x: .0075 + .0065 * math.sin(max(0, min(1, (x + .066) / .12)) * pi) ** .7
    base = prism('st_base', [(-.07, -.015), (.052, -.0165), (.066, -.013), (.0705, 0), (.066, .013), (.052, .0165), (-.07, .015), (-.074, 0)], .006, black, .0022, 3); chan = box('st_chan', (.128, .0125, .0085), s, .0008, 1, (.002, 0, .0135)); place(chan, 0, 0, 0, 0, lay(-.0, 'Y'))
    bm = bmesh.new(); L = bm.loops.layers.uv.new('uv'); k, m = 28, 12; R = []
    for i in range(k + 1):
        x = -.071 + .14 * i / k; e = 1 - max(0, abs(i / k * 2 - 1) - .86) / .14 * .45; w = .0104 * e; h = prof(x) * e; R.append([bm.verts.new((x, w * math.copysign(abs(math.cos(a)) ** .5, math.cos(a)), .0215 + .003 * (i / k) + max(0, h * math.copysign(abs(math.sin(a)) ** .62, math.sin(a))))) for a in np.linspace(0, pi, m)])
    for a, b in zip(R, R[1:]): [bm.faces.new((a[j], b[j], b[j + 1], a[j + 1])) for j in range(m - 1)]; bm.faces.new((a[0], a[-1], b[-1], b[0]))
    bm.faces.new(R[0]); bm.faces.new(R[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return [base, chan, obj('st_top', bm, body, 50), box('st_hinge', (.02, .0215, .023), black, .004, 3, (-.062, 0, .003)), box('st_anvil', (.013, .011, .0008), s, .0003, 1, (.056, 0, .006)), tube('st_pin', [(-.062, -.0122, .019), (-.062, .0122, .019)], .0022, s, 14, 0)]

def mouse(col=(34, 35, 38)):
    m = surface('mo%d' % col[0], col, .46, bump=(.0004, .00002)); g = surface('mo_wheel', (62, 64, 68), .7); w, d, h = .031, .054, .036
    def body(v):
        q = (abs(v.x) ** 2.7 + abs(v.y) ** 2.7 + abs(v.z) ** 2.7) ** (-1 / 2.7); x, y, z = v.x * q, v.y * q, v.z * q; return Vector((x * w * (1 - .10 * math.cos(y * 2.6)), y * d, max(-.06, z) * h * (.60 + .40 * math.cos(y * 1.15 + .28)) + .0032))
    b = ball('mouse', 1, m, (0, 0, 0), (1, 1, 1), 7, body)
    return [b, place(lathe('wheel', [(0, -.0035), (.0095, -.0035), (.0108, -.0024), (.0108, .0024), (.0095, .0035), (0, .0035)], g, 40), 0, .031, 0, .0262, lay(pi / 2, 'Y')), lathe('mo_foot', [(0, 0), (.024, 0), (.024, .003)], surface('mo_foot', (12, 12, 13), .7), 32, warp=lambda v: Vector((v.x, v.y * 1.6, v.z)))]
def notes():
    """a block of sticky notes, the last one curling, and a gel pen"""
    im = Image.new('RGB', (700, 700), (252, 222, 84)); d = ImageDraw.Draw(im); [text(d, (70, 130 + i * 130), t, 'kai', 82, (38, 44, 70), 3, anchor='s') for i, t in enumerate(['周五开战！', '下午三点集合', '带上零食', '桌子收拾好'])]; a = arr(im) * (.97 + .05 * noise(700, 700, 200, 3)[..., None])
    top = surface('no_top', save(a, 'no_top'), .85); e = surface('no_edge', (240, 206, 74), .9, speck=.08); w = .076
    curl = lambda v: Vector((v.x, v.y - max(0, -v.y) ** 2 * .3, .0004 + 9 * max(0, -v.y + .004) ** 2)); o = [box('no_pad', (w, w, .0125), e, .0002, 1), sheet('no_leaf', w, w, top, (0, 0, .0126), 2, 14, curl)]
    return o + [place(pen(), .062, -.01, .12)]
def pen(col=(24, 26, 30), ink_=(30, 34, 40)):
    b = surface('pe%d' % col[2], col, .3, uneven=.04); s = steel(); g = surface('pe_grip', (44, 46, 50), .8, bump=(.0009, .0002)); r = .0049; o = [lathe('pe_tip', [(0, -.071), (.0005, -.071), (.0011, -.067), (.0022, -.064), (.0022, -.064), (.0036, -.055), (.0044, -.05), (.0044, -.05)], s, 24), lathe('pe_grip', [(.0044, -.05), (.0048, -.049), (.0048, -.049), (.0049, -.02), (.0049, -.02)], g, 28), lathe('pe_body', [(r, -.02), (r, -.02), (r, .056), (r, .056), (.0043, .058), (.0043, .058), (.004, .06), (0, .06)], b, 28), lathe('pe_push', [(.0026, .06), (.0026, .06), (.0026, .069), (.0018, .0702), (0, .0702)], s, 20), box('pe_clip', (.0036, .0016, .042), s, .0006, 2, (0, -.0062, .015)), box('pe_clip2', (.0036, .004, .003), s, .0006, 1, (0, -.0045, .054))]
    return place(o, 0, 0, 0, r, lay(-pi / 2, 'X') @ Matrix.Rotation(.8, 4, 'Z'))
def folder(col=(38, 104, 176), title='第三季度 作战计划'):
    """a clip file with papers in it"""
    w, d = .232, .312; p = surface('fo%d' % col[0], col, .36, bump=(.0012, .00005), uneven=.08); im = Image.new('RGB', (900, 420), (250, 250, 247)); q = ImageDraw.Draw(im); q.rectangle([14, 14, 885, 405], outline=(40, 80, 140), width=6); text(q, (450, 130), '桌战办公', 'hei', 60, (40, 80, 140), 10); text(q, (450, 270), title, 'kai', 92, (28, 32, 48), 4); lab = surface('fo_lab', save(im, 'fo_lab%d' % col[0]), .7)
    pg = edges('pages_w', (240, 239, 234)); bend = lambda k: lambda v: Vector((v.x, v.y, v.z + k * max(0, (v.x + v.y * .3) / w) ** 2))
    return [box('fo_rear', (w, d, .0012), p, .0004, 1), box('fo_paper', (w - .016, d - .012, .0085), pg, .0006, 1, (.002, 0, .0014)), sheet('fo_front', w, d, p, (0, 0, .0104), 16, 6, bend(.016), .0009), tube('fo_spine', [(-w / 2, -d / 2, .0058), (-w / 2, d / 2, .0058)], .0052, p, 14, 0), sheet('fo_label', .10, .046, lab, (-.03, .06, .0107), 8, 3, None)]
def tape():
    """a dispenser with a roll of clear tape"""
    b = surface('ta_body', (48, 52, 58), .5, bump=(.0005, .00004)); r = surface('ta_roll', (206, 196, 160), .14, uneven=.04); c = surface('ta_core', (222, 220, 212), .6); s = steel(); L = [(-.058, 0), (.066, 0), (.07, .004), (.07, .03), (.064, .033), (.052, .026), (.036, .02), (.018, .022), (.008, .03), (-.006, .05), (-.022, .056), (-.044, .05), (-.058, .034), (-.062, .012)]
    side = [place(prism('ta_side', L, .006, b, .0018, 2), 0, y, 0, 0, lay(pi / 2, 'X')) for y in (.014, -.008)]; base = box('ta_base', (.126, .024, .02), b, .004, 3, (.003, 0, 0)); roll = lathe('ta_rl', [(.017, -.0075), (.017, -.0075), (.03, -.0075), (.03, -.0075), (.03, .0075), (.03, .0075), (.017, .0075), (.017, .0075), (.017, -.0075)], r, 64); core = lathe('ta_cr', [(.012, -.0078), (.012, -.0078), (.0172, -.0078), (.0172, -.0078), (.0172, .0078), (.0172, .0078), (.012, .0078), (.012, .0078), (.012, -.0078)], c, 48)
    place([roll, core], -.024, 0, 0, .037, lay(pi / 2, 'X')); teeth = box('ta_teeth', (.0014, .019, .006), s, .0002, 1, (.0685, 0, .0305)); strip = sheet('ta_strip', .083, .0145, r, (0, 0, 0), 4, 1); place(strip, .027, 0, 0, .0485, lay(.40, 'Y')); return side + [base, roll, core, teeth, strip]
def tissues():
    """a box of paper tissues"""
    im = Image.new('RGB', (1200, 640), (232, 240, 238)); d = ImageDraw.Draw(im); r = random.Random(5)
    for i in range(46): x, y, q = r.random() * 1200, r.random() * 640, 26 + r.random() * 90; c = [(198, 222, 214), (152, 200, 188), (250, 214, 196), (244, 246, 240)][i % 4]; d.ellipse([x - q, y - q, x + q, y + q], fill=c)
    side = surface('ti_side', save(im, 'ti_side0'), .55); d.rounded_rectangle([330, 210, 870, 430], 40, fill=(250, 251, 248)); text(d, (600, 290), '柔和抽纸', 'hei', 92, (44, 92, 84), 8); text(d, (600, 380), '三层加厚 120 抽', 'hei', 40, (90, 130, 122), 4); front = surface('ti_front', save(im, 'ti_front'), .55); w, d_, h = .19, .115, .072; hole = surface('ti_hole', (30, 34, 34), .9); paper_ = surface('ti_paper', (250, 250, 248), .95, bump=(.0011, .0001))
    n = 40; bm = bmesh.new(); L = bm.loops.layers.uv.new('uv'); R = []
    for i in range(n + 1):
        u = i / n * 2 - 1; row = []
        for j in range(13): v = j / 12; f = 1 - .55 * v ** 2; y = (.007 + .02 * v) * math.sin(u * 5.2 + v * 1.4) * (1 - .3 * abs(u)); row.append(bm.verts.new((u * .052 * f * (1 + .22 * v) + .005 * math.sin(v * 5), y, h - .006 + v * (.05 + .013 * math.sin(u * 3.1 + .6)))))
        R.append(row)
    for a, b in zip(R, R[1:]): [bm.faces.new((a[j], b[j], b[j + 1], a[j + 1])) for j in range(12)]
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=.0005); slot = prism('ti_slot', [(.06 * math.cos(a) * (1 if abs(math.cos(a)) < .3 else 1), .016 * math.sin(a)) for a in np.linspace(0, 2 * pi, 40, endpoint=False)], .0004, hole, 0, 1, (0, 0, h))
    return [box('ti_box', (w, d_, h), side, .0014, 2, faces={'front': front, 'back': front}), slot, obj('ti_leaf', bm, paper_, 70)]
def buds():
    """earphones in their charging case"""
    w = surface('bu', (238, 239, 240), .2, uneven=.04); d = surface('bu_l', (40, 220, 110), .5); f = lambda e: lambda v: Vector((math.copysign(abs(v.x) ** e, v.x) * .031, math.copysign(abs(v.y) ** e, v.y) * .0235, math.copysign(abs(v.z) ** (e + .1), v.z) * .0106 + .0106)); return [ball('bu_c', 1, w, (0, 0, 0), (1, 1, 1), 6, f(.62)), tube('bu_s', [(math.copysign(abs(math.cos(a)) ** .62, math.cos(a)) * .0312, .0075 , math.copysign(abs(math.sin(a)) ** .72, math.sin(a)) * .0099 + .0106) for a in np.linspace(0, 2 * pi, 60, endpoint=False)], .00028, surface('bu_g', (120, 122, 126), .6), 6, 0, closed=True), ball('bu_led', .0009, d, (0, -.0224, .0125), sub=2)]
def powerbank():
    im = Image.new('RGB', (700, 1400), (236, 238, 238)); d = ImageDraw.Draw(im); text(d, (350, 1180), '20000mAh', 'hei', 58, (120, 126, 130), 4); text(d, (350, 1270), '22.5W', 'hei', 72, (60, 66, 70), 4); [d.ellipse([250 + i * 56, 96, 272 + i * 56, 118], fill=(60, 190, 240) if i < 3 else (190, 196, 200)) for i in range(4)]; m = surface('pb', save(im, 'pb'), .4, bump=(.0005, .00002)); s = surface('pb_s', (232, 234, 234), .38); k = surface('pb_k', (20, 21, 23), .5)
    return [box('pb', (.07, .146, .0205), s, .006, 5, faces={'top': m}), box('pb_p', (.0135, .001, .0062), k, .0003, 1, (-.012, .0728, .0071)), box('pb_c', (.0092, .001, .0034), k, .0012, 2, (.012, .0728, .0085))]
# ================================================================ things to eat and drink
def food(d, x, y, r, kind):
    """a small picture of what is inside"""
    if kind == 'chips':
        rr = random.Random(3)
        for i in range(9):
            a = rr.random() * 6.28; q = r * .62 * math.sqrt(rr.random()); cx, cy, s = x + q * math.cos(a) * 1.3, y + q * math.sin(a) * .8, r * (.34 + .1 * rr.random()); P = [(cx + s * math.cos(t) * (1 + .1 * math.sin(3 * t + i)), cy + s * .72 * math.sin(t) * (1 + .12 * math.cos(2 * t + i))) for t in np.linspace(0, 6.28, 40)]
            d.polygon([(u + 5, v + 7) for u, v in P], fill=(120, 60, 8)); d.polygon(P, fill=(246, 196, 72)); [d.arc([cx - s * .8 + k * 14, cy - s * .5, cx + s * .5 + k * 14, cy + s * .5], 200, 320, fill=(226, 160, 44), width=5) for k in range(-1, 3)]; [d.ellipse([cx + rr.uniform(-.6, .6) * s, cy + rr.uniform(-.4, .4) * s, cx + rr.uniform(-.6, .6) * s + 5, cy + rr.uniform(-.4, .4) * s + 5], fill=(190, 70, 24)) if False else None for _ in range(1)]
    if kind == 'noodle':
        d.ellipse([x - r * 1.3, y - r * .62, x + r * 1.3, y + r * .7], fill=(250, 246, 236)); d.ellipse([x - r * 1.2, y - r * .56, x + r * 1.2, y + r * .56], fill=(176, 62, 22)); rr = random.Random(2)
        for i in range(34): a, b_ = rr.uniform(-1, 1) * r * .95, rr.uniform(-.4, .4) * r; w = rr.uniform(.2, .5) * r; h = rr.uniform(.08, .2) * r; s = rr.randrange(0, 180); [d.arc([x + a - w, y + b_ * .8 - h, x + a + w, y + b_ * .8 + h], s, s + 170, fill=c, width=q) for c, q in (((214, 150, 60), 17), ((250, 208, 116), 11))]
        for a, b_ in ((-.55, -.12), (-.2, .16), (.12, -.2)): P = [(x + a * r + .24 * r * math.cos(t), y + b_ * r + .13 * r * math.sin(t) * (1.2 + .2 * math.cos(3 * t))) for t in np.linspace(0, 6.28, 24)]; d.polygon(P, fill=(122, 58, 34)); d.line(P[2:9], fill=(196, 120, 86), width=6)
        for i in range(16): a, b_ = rr.uniform(-.9, .9), rr.uniform(-.34, .34); d.ellipse([x + a * r - 9, y + b_ * r - 7, x + a * r + 9, y + b_ * r + 7], outline=(84, 158, 52), width=5)
        d.ellipse([x + .42 * r, y - .22 * r, x + .92 * r, y + .16 * r], fill=(252, 250, 240)); d.ellipse([x + .56 * r, y - .13 * r, x + .8 * r, y + .07 * r], fill=(248, 172, 44))
    if kind == 'strip':
        rr = random.Random(9)
        for i in range(15): a = rr.uniform(-.7, .7); cx, cy = x + rr.uniform(-.6, .6) * r, y + rr.uniform(-.4, .4) * r; dx, dy = math.cos(a) * r * .66, math.sin(a) * r * .5; [d.line([cx - dx, cy - dy + o, cx + dx, cy + dy + o], fill=c, width=q) for c, q, o in (((110, 16, 6), 40, 5), ((206, 52, 18), 32, 0), ((244, 130, 60), 8, -8))]
    if kind == 'seed':
        rr = random.Random(4)
        for i in range(42): a = rr.random() * 3.14; cx, cy = x + rr.uniform(-1, 1) * r, y + rr.uniform(-.5, .5) * r; P = petal(cx, cy, a, r * .34, r * .15); d.polygon([tuple(p) for p in P], fill=(44, 38, 34)); d.line([(cx + math.cos(a) * r * k, cy + math.sin(a) * r * k) for k in (.04, .3)], fill=(236, 230, 218), width=6)
SNACKS = {'chips': ('薯片', '番茄味', (206, 34, 30), (250, 206, 60), 'chips'), 'cucumber': ('薯片', '黄瓜味', (46, 146, 74), (226, 240, 120), 'chips'), 'strip': ('辣条', '麻辣劲道', (228, 132, 24), (178, 22, 16), 'strip'), 'seed': ('瓜子', '五香原味', (122, 66, 36), (246, 214, 140), 'seed')}
def bag(kind='chips', w=.15, d=.215, h=.05):
    """a sealed bag of snacks, lying on its back"""
    t, sub, col, hi, pic = SNACKS[kind]; W, H = 1000, 1430; g = np.linspace(0, 1, H)[:, None, None]; im = Image.fromarray(np.clip(np.ones((H, W, 3)) * np.array(col) * (1.12 - .34 * g), 0, 255).astype(np.uint8)); q = ImageDraw.Draw(im)
    q.polygon([(0, 560), (W, 380), (W, 560), (0, 760)], fill=hi); q.ellipse([90, 560, 910, 1230], fill=tuple(int(c * .72) for c in col)); food(q, W / 2, 900, 300, pic); [text(q, (W / 2 + o, 300 + o), t, 'fun', 330, c) for o, c in ((9, tuple(int(v * .45) for v in col)), (0, (255, 255, 250)))]; text(q, (W / 2, 560 if False else 508), sub, 'fun', 96, (250, 250, 244) if sum(hi) < 300 else tuple(int(c * .6) for c in col)); text(q, (W / 2, 1262), '桌战零食　净含量 70 克', 'hei', 44, (250, 248, 240), 2)
    for y0 in (0, H - 74): [q.line([0, y0 + k * 9, W, y0 + k * 9], fill=tuple(int(c * (1.15 if k % 2 else .8)) for c in col), width=5) for k in range(9)]
    front = surface('bag_' + kind, save(im, 'bag_' + kind), .24, .0, uneven=.1); nx, ny = 56, 80; r = np.random.default_rng(len(kind) + col[1]); ph = r.random(12) * 6.28; cr = noise(nx + 1, ny + 1, 13, col[1], 3) - .5
    def side(s):
        G = np.zeros((ny + 1, nx + 1, 3))
        for j in range(ny + 1):
            for i in range(nx + 1):
                u, v = 2 * i / nx - 1, 2 * j / ny - 1; end = max(0, (abs(v) - .90) / .10); b = max(0, 1 - abs(u) ** 2.3) ** .72 * max(0, 1 - (abs(v) / .91) ** 3.2) ** .62; f = (1 - abs(v)) ** .5; pull = sum(math.sin(u * (7 + 4 * k) + ph[k + (6 if v > 0 else 0)]) for k in range(4)) / 4 * math.exp(-((abs(v) - .82) / .17) ** 2); fold = .5 - abs(cr[j, i]) * 4
                z = b * h / 2 * (1 + .10 * fold) + .0036 * pull * (1 - end) * (.3 + b) + (.0009 * math.sin(u * 44) if end else 0) * 0; G[j, i] = (u * w / 2 * (1 - .10 * b * (1 - .3 * abs(v))), v * d / 2 * (1 - .012 * math.cos(u * 3)), max(.0003, s * z + h * .43 if s > 0 else h * .43 - z * .92 - .0004))
        return G
    bm = bmesh.new(); L = bm.loops.layers.uv.new('uv')
    for s in (1, -1):
        G = side(s); V = [[bm.verts.new(G[j, i]) for i in range(nx + 1)] for j in range(ny + 1)]
        for j in range(ny):
            for i in range(nx):
                ids = ((j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)); fc = bm.faces.new([V[a][b] for a, b in (ids if s > 0 else ids[::-1])])
                for l, (a, b) in zip(fc.loops, ids if s > 0 else ids[::-1]): l[L].uv = (b / nx, a / ny)
    o = obj('bag', bm, front, 180); low = min(v.co.z for v in o.data.vertices)
    for v in o.data.vertices: v.co.z -= low
    return [o]
def can(name='气泡水', sub='白桃味 零糖', col=(244, 152, 160), dark=(196, 60, 84), sleek=True):
    W, H = 1600, 1000; g = np.linspace(0, 1, H)[:, None, None]; im = Image.fromarray(np.clip(np.ones((H, W, 3)) * (np.array(col) * (1 - g) + np.array((250, 246, 240)) * g), 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im); r = random.Random(7)
    for i in range(70): x, y, q = r.random() * W, H * (.25 + .75 * r.random()), 5 + r.random() ** 2 * 34; d.ellipse([x - q, y - q, x + q, y + q], outline=dark if i % 3 == 0 else (255, 255, 255), width=5)
    for x in (400, 1200): d.ellipse([x - 215, 180, x + 215, 610], fill=(255, 252, 248)); text(d, (x, 350), name, 'fun', 170, dark); text(d, (x, 495), sub, 'hei', 48, dark, 3); text(d, (x, 850), '桌战汽水 330 毫升', 'hei', 40, dark, 2)
    m = surface('can_' + name, save(im, 'can_' + name), .26, .35, uneven=.05); s = steel('can_top', (196, 198, 200), .26); R, h = (.0285, .146) if sleek else (.033, .122); b = R - .0065
    tab = [tube('tab', [(.009 * math.cos(a) * 1.35 - .002, .0078 * math.sin(a), 0) for a in np.linspace(0, 2 * pi, 28, endpoint=False)], .0011, s, 8, 0, closed=True), lathe('rivet', [(.0026, -.001), (.0024, .0009), (0, .0012)], s, 18)]; place(tab, 0, 0, .4, h - .0022)
    return [lathe('can_b', [(0, .006), (b - .006, .003), (b, 0), (b + .0014, .0006), (R - .0014, .0075), (R, .011), (R, .011), (R, h - .018), (R, h - .018)], m, 72, (.0, h - .012)), lathe('can_n', [(R, h - .018), (R - .0004, h - .0155), (b + .001, h - .004), (b + .0006, h - .003)], m, 72, (0, h - .002)), lathe('can_t', [(b + .0006, h - .003), (b + .0017, h - .0015), (b + .0012, h), (b, h - .0004), (b - .0012, h - .0036), (b - .003, h - .0036), (b - .0036, h - .0026), (0, h - .0026)], s, 72)] + tab
def noodles(col=(196, 30, 26), t='红烧牛肉面'):
    """a tub of instant noodles, its lid held down with a fork"""
    W, H = 2048, 700; im = Image.new('RGB', (W, H), col); d = ImageDraw.Draw(im); d.rectangle([0, 0, W, 60], fill=(250, 206, 70)); d.rectangle([0, 640, W, H], fill=(250, 206, 70))
    for x in (512, 1536): d.polygon([(x - 470, 430), (x + 470, 330), (x + 470, 640), (x - 470, 640)], fill=(236, 92, 32)); food(d, x + 150, 480, 220, 'noodle'); [text(d, (x - 90 + o, 200 + o), t, 'fun', 190, c) for o, c in ((7, (90, 8, 6)), (0, (255, 250, 236)))]; text(d, (x - 270, 520), '大桶加量', 'fun', 92, (255, 226, 120))
    m = surface('nd_side' + t, save(im, 'nd_side' + t), .42); L_ = Image.new('RGB', (900, 900), (250, 240, 214)); q = ImageDraw.Draw(L_); q.ellipse([10, 10, 890, 890], fill=col); q.ellipse([70, 70, 830, 830], fill=(250, 214, 96)); food(q, 450, 560, 270, 'noodle'); text(q, (450, 250), t, 'fun', 150, (150, 16, 12)); lid = surface('nd_lid', save(L_, 'nd_lid'), .3, bump=(.007, .0004)); w = surface('nd_w', (240, 238, 230), .5); f = surface('nd_fork', (244, 244, 240), .35); r0, r1, h = .05, .071, .098
    o = [lathe('nd_b', [(0, .005), (r0 - .005, .005), (r0 - .004, 0), (r0 - .001, 0), (r0, .002), (r0, .002), (r1 - .002, h), (r1 - .002, h)], m, 88, (.002, h)), lathe('nd_r', [(r1 - .002, h - .001), (r1 + .0012, h + .0004), (r1 + .0012, h + .003), (r1 - .001, h + .0042), (r1 - .003, h + .0036)], w, 88), lathe('nd_l', [(r1 - .0005, h + .0036), (r1 + .0002, h + .0043), (r1 - .004, h + .0046), (.03, h + .0040), (0, h + .0044)], lid, 88, 'top')]
    fork = [prism('fk', [(-.0035, -.05), (.0035, -.05), (.0045, .02), (.011, .032), (.0115, .064), (.0085, .064), (.0078, .044), (.0052, .044), (.0046, .064), (.0016, .064), (.0012, .044), (-.0012, .044), (-.0016, .064), (-.0046, .064), (-.0052, .044), (-.0078, .044), (-.0085, .064), (-.0115, .064), (-.011, .032), (-.0045, .02)], .0016, f, .0005, 1)]; place(fork, .012, -.004, .7, h + .0046); return o + fork
def milktea():
    """a sealed cup of milk tea with pearls and a wide straw"""
    W, H = 1600, 1100; g = np.linspace(0, 1, H)[:, None, None]; a = np.ones((H, W, 3)) * (np.array((214, 172, 126)) * (1 - g) + np.array((186, 134, 88)) * g); a = a * (.95 + .1 * noise(W, H, 300, 5)[..., None]); im = Image.fromarray(a.astype(np.uint8)); d = ImageDraw.Draw(im); r = random.Random(11)
    P = sorted(((r.random() * W, H - 26 - abs(r.gauss(0, .12)) * H) for _ in range(420)), key=lambda p: p[1])
    for x, y in P: q = 31 + r.random() * 6; [(d.ellipse([x + o - q, y - q, x + o + q, y + q], fill=(40, 22, 16)), d.ellipse([x + o - q * .45, y - q * .55, x + o - q * .05, y - q * .2], fill=(120, 84, 64))) for o in (-W, 0, W)]
    im = im.filter(ImageFilter.GaussianBlur(1.6)); d = ImageDraw.Draw(im); d.rectangle([0, 0, W, 34], fill=(240, 232, 220))
    for x in (400, 1200): d.ellipse([x - 190, 250, x + 190, 630], fill=(250, 248, 242)); d.ellipse([x - 172, 268, x + 172, 612], outline=(30, 92, 78), width=7); text(d, (x, 405), '一桌', 'fun', 170, (30, 92, 78)); text(d, (x, 530), '珍珠奶茶', 'hei', 50, (30, 92, 78), 4)
    m = surface('mt_side', save(im, 'mt_side'), .12, uneven=.03); L_ = Image.new('RGB', (800, 800), (244, 240, 230)); q = ImageDraw.Draw(L_); [text(q, (x, y), '一桌茶饮', 'fun', 64, (30, 92, 78) if (x + y) % 3 else (214, 110, 60)) for y in range(60, 800, 110) for x in range(130 + (y // 110 % 2) * 120, 860, 270)]; lid = surface('mt_lid', save(L_, 'mt_lid'), .16, bump=(.004, .0003)); s = surface('mt_straw', (24, 84, 72), .3, uneven=.04); r0, r1, h = .029, .0445, .128
    return [lathe('mt_b', [(0, .003), (r0 - .004, .003), (r0 - .002, 0), (r0, .001), (r0 + .0006, .004), (r0 + .0006, .004), (r1 - .0016, h - .004), (r1 - .0016, h - .004)], m, 88, (.002, h - .002)), lathe('mt_r', [(r1 - .0016, h - .005), (r1 + .001, h - .0036), (r1 + .0014, h - .001), (r1, h), (r1 - .001, h)], surface('mt_w', (236, 234, 228), .2), 88), lathe('mt_l', [(r1, h), (r1 - .001, h + .0008), (r1 - .004, h + .0002), (.02, h - .0004), (0, h - .0002)], lid, 88, 'top'), tube('mt_s', [(.008, .004, h - .012), (.018, .009, h + .072)], .0058, s, 22, 0, caps=True)]
def orange(r=.026, leaf=True, seed=1):
    """a small mandarin"""
    n = noise(8, 8, 3, seed)[0, 0]; m = surface('or_skin', (244, 126, 20), .38, bump=(.0015, .00035), speck=.07, uneven=.08); g = surface('or_g', (92, 112, 48), .7); l = surface('or_leaf', (44, 92, 34), .42, speck=.14)
    o = [ball('or', 1, m, (0, 0, 0), (1, 1, 1), 6, lambda v: Vector((v.x * r * 1.06 * (1 + .012 * math.sin(math.atan2(v.y, v.x) * 7 + seed)), v.y * r * 1.06, (v.z * .8 - .16 * math.exp(-((v.x ** 2 + v.y ** 2) * 26)) * (1 if v.z > 0 else -.8) ) * r + r * .8))), lathe('or_c', [(.0034, r * 1.43), (.0036, r * 1.455), (.0018, r * 1.47), (.0014, r * 1.52), (0, r * 1.525)], g, 10)]
    if leaf: o.append(sheet('or_l', .034, .015, l, (0, 0, 0), 12, 6, lambda v: Vector((v.x + .017, v.y * max(.03, max(0, math.sin(pi * (v.x / .034 + .5))) ** .8), .004 * math.sin(3 * (v.x / .034 + .5)) + abs(v.y) * .35)), .0004)); place(o[-1], .001, 0, seed, r * 1.47)
    return o

# ================================================================ the student's desk
def cube():
    """a twisty cube, one layer on its way"""
    cols = {'top': (246, 246, 242), 'front': (18, 150, 74), 'right': (204, 28, 34), 'left': (244, 110, 22), 'back': (20, 76, 178), 'bottom': (250, 210, 30)}; k = surface('cu_k', (16, 16, 18), .35, uneven=.05); m = {n: surface('cu_' + n, c, .26, uneven=.05) for n, c in cols.items()}; r = random.Random(8); names = list(cols); o = []; s = .0188
    for z in range(3):
        L = []
        for x in range(3):
            for y in range(3):
                L.append(box('cu', (s, s, s), k, .0016, 2, ((x - 1) * .0191, (y - 1) * .0191, z * .0191)))
                for n, c, rot in (('top', z == 2, None), ('front', y == 0, (pi / 2, 'X')), ('back', y == 2, (-pi / 2, 'X')), ('right', x == 2, (pi / 2, 'Y')), ('left', x == 0, (-pi / 2, 'Y'))):
                    if not c: continue
                    q = n if r.random() < .45 else r.choice(names); st = box('cu_s', (.0162, .0162, .0007), m[q], .0003, 1); d = {'top': (0, 0, s), 'front': (0, -s / 2, s / 2), 'back': (0, s / 2, s / 2), 'right': (s / 2, 0, s / 2), 'left': (-s / 2, 0, s / 2)}[n]; place(st, (x - 1) * .0191 + d[0], (y - 1) * .0191 + d[1], 0, z * .0191 + d[2] - .0002 * (n == 'top'), lay(*rot) if rot else None); L.append(st)
        place(L, 0, 0, .42 if z == 2 else 0); o += L
    return o
def paddle(col=(196, 28, 28)):
    """a table tennis bat and its ball"""
    rub = surface('pa_r%d' % col[0], col, .55, bump=(.0011, .00006), uneven=.06); w = surface('pa_w', (206, 164, 108), .5, grain=.22); n = surface('pa_n', (30, 30, 32), .6); a = np.linspace(-1.18, pi + 1.18, 46); R = .076; P = [(R * math.cos(t), R * 1.03 * math.sin(t) + .03) for t in a]; blade = P + [(-.0145, -.062), (.0145, -.062)]; rr = [p for p in P if p[1] > -.030]
    o = [prism('pa_b', blade, .0062, w, .0006, 1, (0, 0, .002)), prism('pa_t', rr, .002, rub, .0004, 1, (0, 0, .0082)), prism('pa_u', rr, .002, n, .0004, 1, (0, 0, 0)), prism('pa_h', [(-.0135, -.062), (.0135, -.062), (.0125, -.10), (.0165, -.158), (.0, -.162), (-.0165, -.158), (-.0125, -.10)], .0225, w, .006, 4, (0, 0, .0)), sheet('pa_l', .015, .024, surface('pa_lab', (240, 200, 60), .4), (0, -.112, .0227))]
    return o
def pingball(col=(250, 250, 246)): return [ball('pi', .02, surface('pi%d' % col[2], col, .42, uneven=.05), (0, 0, .02), sub=5)]
BRICK = [(214, 38, 34), (24, 96, 188), (250, 200, 30), (34, 150, 78), (244, 244, 240)]
def brick(nx=4, ny=2, col=0, h=.0192, u=.016):
    m = surface('br%d' % col, BRICK[col], .22, uneven=.04); return [box('br', (nx * u - .0003, ny * u - .0003, h), m, .0007, 2)] + [place(lathe('stud', [(.0048, 0), (.0048, 0), (.0048, .003), (.0043, .0034), (0, .0034)], m, 18), (i - (nx - 1) / 2) * u, (j - (ny - 1) / 2) * u, 0, h) for i in range(nx) for j in range(ny)]
def bricks():
    """a small wall somebody began to build"""
    r = random.Random(3); o = []; u = .016
    for z in range(5):
        x = -5 + (z % 2)
        while x < 5 - (z % 2) and not (z > 2 and x > 1): o.append(place(brick(4 if x + 4 <= 5 else 2, 2, r.randrange(5)), (x + (2 if x + 4 <= 5 else 1)) * u, 0, 0, z * .0192)); x += 4 if x + 4 <= 5 else 2
    return o + [place(brick(4, 2, 2), .055, -.05, .7), place(brick(2, 2, 1), -.03, -.052, 1.9)]
def workbook(t='语文', sub='三年级 下册', col=(86, 164, 214), c2=(250, 206, 84), w=.184, d=.26, h=.009):
    W, H = 920, 1300; im = Image.new('RGB', (W, H), col); q = ImageDraw.Draw(im); r = random.Random(ord(t[0])); q.rectangle([0, H * .62, W, H], fill=(118, 190, 96)); q.ellipse([-200, H * .52, 560, H * .95], fill=(146, 206, 108)); q.ellipse([400, H * .56, 1200, H * 1.05], fill=(96, 172, 88)); q.ellipse([640, 440, 800, 600], fill=c2)
    for x, y in ((150, 560), (450, 470), (330, 700)): [q.ellipse([x + a - 60, y + b - 44, x + a + 60, y + b + 44], fill=(250, 252, 252)) for a, b in ((0, 0), (64, 14), (-60, 16), (18, -30))]
    for x, s in ((230, 130), (720, 170)): q.rectangle([x - s * .1, 980 - s * .3, x + s * .1, 980 + s * .6], fill=(124, 84, 52)); [q.ellipse([x + a * s - s * .5, 900 + b * s - s * .5, x + a * s + s * .5, 900 + b * s + s * .5], fill=(52, 134, 74)) for a, b in ((0, 0), (-.4, .3), (.4, .3), (0, -.45))]
    text(q, (W / 2, 210), t, 'song', 230, (255, 255, 252), 60); text(q, (W / 2, 390), sub, 'hei', 60, (255, 255, 252), 10); text(q, (W / 2, H - 70), '桌战教育出版社', 'songl', 42, (250, 252, 246), 4); c = surface('wb_' + t, save(ink(im, 2, .05), 'wb_' + t), .34, bump=(.03, .0003)); e = edges('pages_w', (240, 239, 234))
    return [box('wb_p', (w - .001, d - .001, h - .0008), e, .0004, 1, (0, 0, .0004)), box('wb_c', (w, d, .0006), c, .0002, 1, (0, 0, h - .0006), crown=.0006), box('wb_r', (w, d, .0006), surface('wb_r', (240, 240, 236), .4), .0002, 1), box('wb_s', (.0008, d, h), surface('wb_s' + t, col, .4), .0003, 1, (-w / 2 - .0002, 0, 0))]
# ================================================================ the shelf
SPINES = ['桌面收纳', '项目管理', '算法入门', '高等数学', '家常菜谱', '自驾中国', '手机摄影', '人工智能', '产品设计', '城市漫步', '猫的一百种睡姿', '经济学常识', '深度学习', '线性代数', '日语入门', '健身计划', '星空观测', '咖啡手册', '投资笔记', '历史的细节', '电路基础', '家庭急救', '极简主义', '围棋教程', '露营指南', '动物图鉴', '写作课', '新能源汽车', '无人机航拍', '数据结构']
def upright(n, w, d, h, seed, z=0):
    """one book that stands, its back to the front"""
    r = random.Random(seed); t = SPINES[n % len(SPINES)]; col = [(232, 112, 44), (28, 122, 116), (44, 86, 158), (214, 72, 52), (238, 190, 64), (238, 236, 230), (40, 44, 52), (118, 72, 142), (104, 158, 80), (196, 214, 222), (178, 38, 46), (22, 58, 92)][(n * 7 + seed) % 12]; dark = sum(col) > 520; f = (30, 32, 34) if dark else (250, 250, 246); W, H = max(60, int(w * 5200)), int(h * 5200); im = Image.new('RGB', (W, H), col); q = ImageDraw.Draw(im); a = [(250, 204, 60), (238, 92, 60), (52, 190, 170), (240, 240, 236)][(n + seed) % 4]
    if n % 3 == 0: q.rectangle([0, 0, W, H * .13], fill=a)
    if n % 4 == 1: q.rectangle([0, H * .74, W, H * .78], fill=a)
    z_ = int(min(W * .62, H * .62 / len(t))); text(q, (W / 2, H * .44), t, ['hei', 'song', 'fun', 'hei'][n % 4], z_, f, 2, True); q.ellipse([W / 2 - W * .16, H * .9 - W * .16, W / 2 + W * .16, H * .9 + W * .16], fill=a)
    m = surface(f'up{n}_{seed}', save(ink(im, n, .06), f'up{n}_{seed}'), .36 + .2 * (n % 2), uneven=.06); c = surface(f'upc{n}_{seed}', col, .4); e = edges('pages_%d' % ((214, 236)[n % 2]), ((236, 230, 212), (226, 214, 186))[n % 2]); t_ = .0011
    return [box('up_p', (w - 2 * t_, d - .004, h - .006), e, .0004, 1, (0, .002, .003)), box('up_a', (t_, d, h), c, .0004, 1, (-w / 2 + t_ / 2, 0, 0)), box('up_b', (t_, d, h), c, .0004, 1, (w / 2 - t_ / 2, 0, 0)), box('up_s', (w, .0016, h), m, .0006, 2, (0, -d / 2, 0))]
def row(length, seed=1, hmin=.17, hmax=.235, d=.15, lean=True):
    r = random.Random(seed); o = []; x = 0; n = seed * 5
    while True:
        w = r.uniform(.014, .036)
        if x + w > length: break
        o.append(place(upright(n, w, d + r.uniform(-.012, .012), r.uniform(hmin, hmax), seed), x + w / 2, r.uniform(-.004, .006))); x += w + .0006; n += 1
    return place(o, -length / 2, 0)
def speaker(col=(222, 92, 58)):
    """a small wireless loudspeaker"""
    c = surface('sp_c%d' % col[1], save(cloth(1024, 512, col, 3, 4), 'sp_c%d' % col[1]), .92, bump=(.0009, .00025), uneven=0); k = surface('sp_k', (30, 31, 34), .55, bump=(.0007, .00008)); s = surface('sp_l', (240, 240, 238), .35); r, w = .037, .182; b = place(lathe('sp_b', [(r, -w / 2 + .008), (r, -w / 2 + .008), (r, w / 2 - .008), (r, w / 2 - .008)], c, 64), 0, 0, 0, r, lay(pi / 2, 'Y')); o = [b]
    for q in (1, -1): o.append(place(lathe('sp_e', [(r, -.009), (r + .0008, -.008), (r + .001, 0), (r - .002, .004), (r - .004, .0042), (r - .004, .0042), (r - .006, .0012), (.012, .0002), (0, .0022)], k, 64), q * (w / 2), 0, 0, r, lay(q * pi / 2, 'Y')))
    o.append(box('sp_t', (.07, .015, .003), k, .0014, 3, (0, 0, 2 * r - .0016))); o += [box('sp_i', (.0065, .0065 if i != 1 else .0014, .0004), s, .0002, 1, ((i - 1) * .021, 0, 2 * r + .0013)) for i in range(3)] + [box('sp_f', (.12, .03, .004), k, .0015, 2)]; return o
def figure(col=(94, 190, 206), hat=(250, 210, 70)):
    """a collectable vinyl figure on its base"""
    b = surface('fi%d' % col[0], col, .3, uneven=.05); s = surface('fi_s', (248, 222, 200), .38); k = surface('fi_k', (24, 22, 26), .12); h = surface('fi_h%d' % hat[0], hat, .32); w = surface('fi_w', (246, 246, 244), .3); p = surface('fi_p', (244, 150, 150), .5)
    o = [lathe('fi_b', [(0, 0), (.025, 0), (.026, .001), (.026, .005), (.025, .006), (0, .006)], w, 48), ball('fi_t', .0165, b, (0, 0, .026), (1, .86, 1.12)), ball('fi_h', .0265, s, (0, 0, .061), (1.06, .96, .94), 6), ball('fi_c', .0276, h, (0, .0022, .0635), (1.05, .97, .95), 6, lambda v: Vector((v.x, max(v.y, -.010 - .012 * max(0, v.z / .0276)) if v.z < .016 else v.y, max(v.z, -.012))))]
    for q in (1, -1): o += [ball('fi_f', .0092, h, (q * .0085, -.003, .0105), (1, 1.35, .62)), ball('fi_a', .0066, b, (q * .0185, -.004, .031), (.8, .9, 1.7)), ball('fi_e', .0037, k, (q * .0095, -.0235, .0585), (.8, .5, 1.25)), ball('fi_g', .0009, w, (q * .0095 - .001, -.0254, .0605)), ball('fi_p', .0034, p, (q * .0165, -.0208, .0512), (1, .3, .6)), ball('fi_r', .0105, h, (q * .0185, .003, .0875), (1, .55, 1))]
    return o
def fan():
    """a little desk fan"""
    w = surface('fa_w', (238, 242, 240), .32, uneven=.05); g = surface('fa_g', (120, 192, 178), .3, uneven=.05); o = [lathe('fa_b', [(0, 0), (.042, 0), (.044, .002), (.043, .008), (.034, .015), (.012, .019), (.0085, .026), (.0078, .06), (.0078, .06)], w, 56)]; H = []; R = .058
    for z in (-.013, .013):
        for r in np.linspace(.013, R, 7): zz = z * (1 - (r / R) ** 3 * .82); H.append(tube('fa_r', [(r * math.cos(a), r * math.sin(a), zz) for a in np.linspace(0, 2 * pi, 60, endpoint=False)], .00075 if r < R - .001 else .0017, w, 6, 0, closed=True))
        H += [tube('fa_s', [(r * math.cos(a), r * math.sin(a), z * (1 - (r / R) ** 3 * .82)) for r in np.linspace(.012, R, 8)], .0007, w, 6, 0) for a in np.arange(16) * pi / 8]
    H.append(lathe('fa_c', [(0, .0148), (.011, .0142), (.013, .012), (.013, .01)], g, 40)); H.append(lathe('fa_m', [(.013, -.012), (.015, -.014), (.015, -.03), (.011, -.036), (0, -.037)], w, 40))
    for i in range(5): H.append(place(sheet('fa_v', .04, .032, g, (0, 0, 0), 8, 6, lambda v: Vector((v.x + .029, v.y * (.6 + .5 * math.sin(max(0, min(1, (v.x + .02) / .04)) * pi * .8)), .22 * v.y + .004 * math.sin(v.x * 60))), .0008), 0, 0, i * 2 * pi / 5, 0))
    return o + [place(H, 0, -.006, 0, .112, lay(pi / 2 - .16, 'X'))]
def mug(col=(238, 236, 228), t='摸鱼', dark=(34, 74, 92), r=.0405, h=.092):
    im = Image.new('RGB', (1600, 580), col); d = ImageDraw.Draw(im); [text(d, (x, 260), t, 'fun', 230, dark) for x in (400, 1200)]; [d.line([(x + k * 9, 420 + 11 * math.sin(k / 1.8)) for k in range(-14, 15)], fill=dark, width=9) for x in (400, 1200)]
    m = surface('mg' + t, save(im, 'mg' + t), .2, uneven=.04); w = surface('mg_i', col, .2, uneven=.04); c = surface('mg_c', (60, 32, 16), .08, uneven=0)
    return [lathe('mg', [(0, .002), (r - .007, .002), (r - .006, 0), (r - .003, .0008), (r, .006), (r, .006), (r, h - .002), (r - .0008, h), (r - .0022, h), (r - .0032, h - .0025), (r - .0034, .012), (r - .010, .006), (0, .006)], m, 72, (.003, h)), lathe('mg_k', [(0, h * .8), (r - .0032, h * .8)], c, 64), tube('mg_h', [(r - .002, 0, h * .80), (r + .010, 0, h * .84), (r + .0235, 0, h * .74), (r + .0255, 0, h * .5), (r + .019, 0, h * .28), (r + .006, 0, h * .2), (r - .002, 0, h * .22)], [.0052, .005, .0047, .0047, .0047, .005, .0054], w, 14, 8, 1.25, up=(0, 1, 0))]
# ================================================================ parcels
def parcel(w=.26, d=.18, h=.14, seed=1, marks=('易碎品', '小心轻放'), label=True):
    """a carton as the courier leaves it"""
    r = random.Random(seed); K = 3600; col = (188, 144, 96)
    def face(a, b, kind):
        W, H = int(a * K), int(b * K); q = paper(W, H, col, seed * 7 + len(kind), 9, 2); y, x = np.mgrid[:H, :W]; q *= (1 + .018 * np.sin((y if kind == 'top' else x) * 2 * pi / 24))[..., None]; q *= (1 - .1 * np.clip(1 - np.minimum(np.minimum(x, W - x), np.minimum(y, H - y)) / 16, 0, 1) * noise(W, H, 40, seed))[..., None]; im = Image.fromarray(np.clip(q, 0, 255).astype(np.uint8)); g = ImageDraw.Draw(im)
        if kind == 'top':
            g.line([0, H / 2, W, H / 2], fill=(96, 66, 40), width=4); t = int(H * .19); o = Image.new('RGB', (W, t), (214, 184, 132)); og = ImageDraw.Draw(o); [text(og, (xx, t / 2), '桌战速运', 'fun', int(t * .5), (190, 60, 34)) for xx in range(int(t * 1.4), W, int(t * 3))]; im.paste(Image.blend(im.crop((0, H // 2 - t // 2, W, H // 2 - t // 2 + t)), o, .72), (0, H // 2 - t // 2))
            if label:
                lw, lh = int(.1 * K), int(.074 * K); l = Image.new('RGB', (lw, lh), (248, 248, 244)); lg = ImageDraw.Draw(l); lg.rectangle([3, 3, lw - 4, lh - 4], outline=(30, 30, 30), width=3); xx = 20
                while xx < lw - 24: s = r.choice((2, 3, 5, 7)); lg.rectangle([xx, 14, xx + s, 70], fill=(16, 16, 16)); xx += s + r.choice((3, 4, 6))
                text(lg, (lw / 2, 90), 'ZZ 2026 1229 0068', 'num', 26, (20, 20, 20), 2); lg.line([3, 108, lw - 4, 108], fill=(30, 30, 30), width=3); text(lg, (18, 140), '收 桌面前线指挥部', 'hei', 28, (20, 20, 20), anchor='s'); text(lg, (18, 180), '寄 桌战仓库 03 号', 'songl', 24, (20, 20, 20), anchor='s'); text(lg, (lw - 64, 222), '已验视', 'hei', 28, (190, 40, 34)); im.paste(l.rotate(r.uniform(-4, 4), expand=False, fillcolor=(248, 248, 244)), (int(W * .60) - lw // 2, int(H * .77) - lh // 2 if H * .77 + lh / 2 < H else H - lh - 6))
        else:
            z = int(min(W, H) * .2); text(g, (W * .34, H * .36), marks[0], 'hei', z, (70, 44, 26)); text(g, (W * .34, H * .62), marks[1], 'hei', int(z * .62), (70, 44, 26)); x0, y0, s = W * .8, H * .5, min(W, H) * .26; g.rectangle([x0 - s * .7, y0 - s, x0 + s * .7, y0 + s], outline=(70, 44, 26), width=6); [g.polygon([(x0 + k * s * .32, y0 - s * .72), (x0 + k * s * .32 - s * .2, y0 - s * .3), (x0 + k * s * .32 + s * .2, y0 - s * .3)], fill=(70, 44, 26)) or g.rectangle([x0 + k * s * .32 - s * .06, y0 - s * .32, x0 + k * s * .32 + s * .06, y0 + s * .55], fill=(70, 44, 26)) for k in (-1, 1)]; g.rectangle([x0 - s * .5, y0 + s * .68, x0 + s * .5, y0 + s * .78], fill=(70, 44, 26))
        return surface(f'pc{seed}_{kind}', save(im, f'pc{seed}_{kind}'), .86, uneven=.05)
    b = box('pc', (w, d, h), face(w, d, 'top'), .0022, 2, faces={'front': face(w, h, 'front'), 'back': face(w, h, 'front'), 'left': face(d, h, 'side'), 'right': face(d, h, 'side')}, crown=.0022)
    t = surface('pc_tape', (206, 172, 116), .24, uneven=.06); return [b] + [box('pc_t', (.0006, d * .19, h * .3), t, .0002, 1, (q * (w / 2 + .0001), 0, h * .7 - .001)) for q in (1, -1)]
def packtape(col=(206, 160, 88)):
    t = surface('pt%d' % col[0], col, .16, uneven=.05); c = surface('pt_c', (190, 150, 104), .85); return [lathe('pt', [(.0395, 0), (.0395, 0), (.054, .0002), (.0552, .001), (.0552, .001), (.0552, .046), (.0552, .046), (.054, .0468), (.0395, .047), (.0395, .047), (.0395, 0)], t, 88), lathe('pt_r', [(.0378, 0), (.0378, 0), (.0396, 0), (.0396, 0), (.0396, .047), (.0396, .047), (.0378, .047), (.0378, .047), (.0378, 0)], c, 72)]
def detergent(col=(30, 92, 190), cap=(250, 130, 30)):
    """laundry liquid in a jug"""
    W, H = 900, 1000; im = Image.new('RGB', (W, H), (246, 248, 250)); d = ImageDraw.Draw(im); [d.ellipse([W / 2 + a - q, 560 + b - q, W / 2 + a + q, 560 + b + q], fill=c) for a, b, q, c in ((0, 40, 380, (120, 200, 240)), (-180, 170, 220, (60, 150, 220)), (210, 190, 190, (180, 226, 250)), (30, -120, 120, (235, 248, 255)))]; text(d, (W / 2, 190), '净护', 'fun', 270, col); text(d, (W / 2, 560), '洗衣液', 'fun', 250, (255, 255, 255)); text(d, (W / 2, 760), '薰衣草香 2 千克', 'hei', 62, (20, 60, 130)); text(d, (W / 2, 910), '桌战日化', 'hei', 52, col, 8)
    b = surface('de%d' % col[2], col, .34, uneven=.05); l = surface('de_l', save(im, 'de_l'), .3); c = surface('de_c', cap, .3); w, dd, h = .15, .078, .205; bm = bmesh.new(); L = bm.loops.layers.uv.new('uv'); n = 56; R = []
    for z, sx, sy, ox in ((0, .9, .86, 0), (.004, .97, .95, 0), (.012, 1, 1, 0), (.06, 1, 1, 0), (.12, .985, .98, 0), (.155, .9, .92, -.001), (.178, .68, .8, -.008), (.194, .44, .62, -.018), (.202, .32, .5, -.022), (.212, .30, .47, -.022)):
        R.append([bm.verts.new((ox + math.copysign(abs(math.cos(a)) ** .62, math.cos(a)) * w / 2 * sx, math.copysign(abs(math.sin(a)) ** .62, math.sin(a)) * dd / 2 * sy, z)) for a in np.arange(n) * 2 * pi / n])
    for p, q in zip(R, R[1:]): [bm.faces.new((p[i], p[(i + 1) % n], q[(i + 1) % n], q[i])) for i in range(n)]
    bm.faces.new(R[0][::-1]); bm.faces.new(R[-1]); o = [obj('de', bm, b, 40)]
    lab = lambda s: lambda v: Vector((v.x * .98, s * (dd / 2 + .0006 - .004 * abs(v.x / .055) ** 4), v.y + .083)); o += [sheet('de_l', .11, .122, l, (0, 0, 0), 12, 2, lab(-1))]
    o += [place(lathe('de_c', [(.0195, 0), (.0205, .001), (.0205, .001), (.0205, .026), (.0195, .0275), (0, .028)], c, 36, warp=lambda v: Vector((v.x * (1 + .018 * math.cos(18 * math.atan2(v.y, v.x))), v.y * (1 + .018 * math.cos(18 * math.atan2(v.y, v.x))), v.z))), -.022, 0, 0, .209), tube('de_h', [(.008, 0, .178), (.03, 0, .196), (.056, 0, .186), (.070, 0, .15), (.071, 0, .11)], [.011, .0115, .0115, .011, .011], b, 18, 8, .8, up=(0, 1, 0))]; return o
def water(col=(206, 40, 44), n=1):
    """still water; the bottle is drawn full, with its light"""
    W, H = 1400, 420; im = Image.new('RGB', (W, H), (250, 250, 250)); d = ImageDraw.Draw(im); d.rectangle([0, 0, W, H * .3], fill=col); [(d.polygon([(x - 300, H), (x - 80, H * .46), (x + 20, H * .7), (x + 120, H * .4), (x + 330, H)], fill=(120, 176, 214)), d.polygon([(x - 128, H * .58), (x - 80, H * .46), (x - 40, H * .56)], fill=(255, 255, 255)), text(d, (x, H * .15), '山间泉水', 'fun', 104, (255, 255, 255), 14)) for x in (350, 1050)]; l = surface('wa_l%d' % col[1], save(im, 'wa_l%d' % col[1]), .3); b = surface('wa', (176, 200, 208), .05, uneven=.02, speck=.03); c = surface('wa_c%d' % col[1], col, .4); r = .0315
    rib = [(r - .0012 * (1 + math.cos(i * pi)) , .030 + i * .0062) for i in range(9)]; return [lathe('wa', [(0, .004), (.017, .003), (.022, 0), (.028, .002), (r, .012)] + rib + [(r, .09), (r, .092), (r, .135), (r - .002, .145), (r - .003, .15), (r - .004, .156), (.022, .182), (.0145, .196), (.0132, .202)], b, 64), lathe('wa_l', [(r + .0004, .092), (r + .0004, .092), (r + .0004, .135), (r + .0004, .135)], l, 64, (.092, .135)), lathe('wa_c', [(.0145, .199), (.0148, .2), (.0148, .2), (.0148, .212), (.0138, .214), (0, .2142)], c, 40, warp=lambda v: Vector((v.x * (1 + .02 * math.cos(24 * math.atan2(v.y, v.x))), v.y * (1 + .02 * math.cos(24 * math.atan2(v.y, v.x))), v.z)))]
def spray(t='除锈剂', col=(24, 70, 160), cap=(212, 36, 30)):
    W, H = 1300, 900; im = Image.new('RGB', (W, H), col); d = ImageDraw.Draw(im); [(d.polygon([(x - 325, 300), (x + 325, 190), (x + 325, 560), (x - 325, 670)], fill=(250, 212, 40)), text(d, (x, 430), t, 'fun', 215, cap), text(d, (x, 120), '桌战工业', 'hei', 66, (250, 250, 250), 8), text(d, (x, 760), '防锈 润滑 450 毫升', 'hei', 44, (250, 250, 250), 2)) for x in (325, 975)]
    m = surface('sy' + t, save(im, 'sy' + t), .24, .3, uneven=.05); s = steel(); c = surface('sy_c%d' % cap[0], cap, .32); r = .0325; return [lathe('sy_b', [(r - .003, .001), (r, 0), (r + .001, .002), (r, .005), (r, .005)], s, 64), lathe('sy', [(r, .005), (r, .005), (r, .148), (r, .148)], m, 64, (.005, .148)), lathe('sy_t', [(r, .148), (r + .001, .149), (r + .0008, .152), (r - .003, .154), (r - .009, .162), (r - .013, .166)], s, 64), lathe('sy_c', [(r - .008, .154), (r - .0076, .155), (r - .0076, .155), (r - .009, .19), (r - .011, .1925), (0, .193)], c, 56)]
def battery(col=(34, 34, 36), band=(222, 148, 44)):
    W, H = 600, 700; im = Image.new('RGB', (W, H), col); d = ImageDraw.Draw(im); d.rectangle([0, 0, W, 210], fill=band); [(text(d, (x, 430), '五号', 'fun', 130, (244, 244, 240)), text(d, (x, 560), '碱性电池', 'hei', 48, (244, 244, 240)), text(d, (x, 105), '桌战', 'fun', 110, col)) for x in (150, 450)]; m = surface('ba%d' % col[0], save(im, 'ba%d' % col[0]), .28, .35, uneven=.05); s = steel(); o = [lathe('ba', [(.0062, 0), (.0068, .0004), (.0071, .001), (.0071, .001), (.0071, .0482), (.0071, .0482), (.0066, .049)], m, 32, (0, .049)), lathe('ba_t', [(.0066, .049), (.0055, .0488), (.0028, .0488), (.0028, .0488), (.0027, .0502), (0, .0504)], s, 24), lathe('ba_u', [(0, .0002), (.0062, 0)][::-1], s, 24)]; return place(o, 0, 0, 0, .0071, lay(pi / 2, 'X') @ Matrix.Translation((0, 0, -.025)))
# ================================================================ the kitchen
def cooker():
    """an electric rice cooker"""
    w = surface('co_w', (240, 240, 236), .24, uneven=.05); s = steel('co_s', (190, 192, 194), .28); k = surface('co_k', (22, 24, 27), .1, uneven=.02); P = Image.new('RGB', (900, 460), (20, 22, 25)); d = ImageDraw.Draw(P); d.rounded_rectangle([300, 40, 600, 230], 18, fill=(12, 40, 48)); text(d, (450, 135), '18:30', 'num', 150, (120, 236, 232), 4); [(text(d, (x, y), t, 'hei', 44, (236, 238, 238)), d.rounded_rectangle([x - 96, y - 44, x + 96, y + 44], 16, outline=(110, 118, 124), width=4)) for t, x, y in (('煮饭', 150, 90), ('煮粥', 150, 210), ('保温', 750, 90), ('预约', 750, 210))]; d.ellipse([394, 270, 506, 382], fill=(222, 92, 36)); text(d, (450, 326), '开始', 'hei', 40, (255, 255, 255)); text(d, (450, 425), '桌战电器', 'hei', 38, (170, 176, 180), 8); pm = surface('co_p', save(P, 'co_p'), .1, uneven=.02); r = .112
    sq = lambda e=.8: lambda v: (lambda a, q: Vector((math.copysign(abs(math.cos(a)) ** e, math.cos(a)) * q, math.copysign(abs(math.sin(a)) ** e, math.sin(a)) * q, v.z)))(math.atan2(v.y, v.x), math.hypot(v.x, v.y)); o = [lathe('co_b', [(0, .003), (r - .02, .003), (r - .016, 0), (r - .008, .002), (r - .002, .014), (r, .035), (r, .12), (r - .002, .132), (r - .002, .132)], w, 88, warp=sq()), lathe('co_r', [(r - .002, .132), (r + .0006, .133), (r + .0006, .1385), (r - .002, .1395)], s, 88, warp=sq()), lathe('co_l', [(r - .002, .1395), (r - .001, .142), (r - .003, .156), (r - .02, .176), (r - .05, .186), (0, .189)], w, 88, warp=sq()), lathe('co_v', [(.016, .184), (.0165, .1905), (.0145, .1925), (.004, .193), (0, .1915)], k, 40)]; place(o[-1], 0, .05); face = lambda v: Vector((v.x, -(r - .0055 + .0062 * math.cos(v.x * 14)) - .0008 , v.y + .078)); o.append(sheet('co_p', .125, .066, pm, (0, 0, 0), 16, 1, face, .0016)); o.append(tube('co_h', [(-r + .008, .012, .128), (-r - .014, .012, .15), (-r + .012, .012, .197), (0, .012, .206), (r - .012, .012, .197), (r + .014, .012, .15), (r - .008, .012, .128)], .006, w, 14, 8, 1.7)); o.append(box('co_u', (.036, .016, .009), k, .003, 3, (0, -r + .013, .14))); return o
def bun(r=.029, seed=0):
    m = surface('bun', (246, 240, 226), .62, bump=(.0022, .00016), speck=.02, uneven=.05)
    def f(v):
        a = math.atan2(v.y, v.x); q = math.hypot(v.x, v.y); up = max(0, v.z); t = max(0, min(1, (v.z - .18) / .8)); tw = a + t * 1.1; pl = 1 + .085 * t ** .8 * math.sin(16 * tw + seed) * (1 - max(0, v.z - .93) * 8); top = .1 * math.exp(-((q - .10) / .10) ** 2) - .20 * math.exp(-(q / .085) ** 2) if v.z > 0 else 0; return Vector((v.x * pl * r, v.y * pl * r, (max(v.z, -.42) * .72 + top) * r + .3 * r))
    return [ball('bun', 1, m, (0, 0, 0), (1, 1, 1), 11, f)]
def steamer(tiers=2, r=.098):
    """bamboo steamer, the top tier open and full"""
    im = arr(Image.new('RGB', (2400, 300), (206, 164, 104))); n = noise(2400, 1, 26, 3, 4)[0]; y, x = np.mgrid[:300, :2400]; im *= (.86 + .26 * noise(300, 300, 4, 5, 3).mean(1)[:, None] + .16 * (n[None] - .5))[..., None]; im *= (1 - .22 * (np.abs((x + 40 * (y > 150)) % 600 - 300) > 292))[..., None]; b = surface('bs', save(im, 'bs'), .52, bump=(.0014, .0001)); s = surface('bs_s', (186, 142, 84), .6, grain=.2); c = surface('bs_c', (232, 226, 212), .9, bump=(.0012, .0002)); o = []; h = .048
    for t in range(tiers):
        z = t * (h + .001); o += [lathe('bs_o', [(r - .0045, z), (r, z), (r, z), (r, z + h), (r, z + h), (r - .0045, z + h), (r - .0045, z + h), (r - .0045, z)], b, 96, (z, z + h)), lathe('bs_b', [(r, z + .001), (r + .0032, z + .0015), (r + .0032, z + .0015), (r + .0032, z + .015), (r, z + .0155)], b, 96, (z - .006, z + .022)), lathe('bs_i', [(r - .0045, z + h - .007), (r - .008, z + h - .007), (r - .008, z + h - .007), (r - .008, z + .012)], s, 72)] + [box('bs_p', (.006, .0014, .02), s, .0004, 1, ((r + .0035) * math.cos(a), (r + .0035) * math.sin(a), z)) for a in ()]
    z = (tiers - 1) * (h + .001) + .02; o.append(lathe('bs_c', [(0, z), (r - .008, z)], c, 72)); o += [place(bun(.030, i), .053 * math.cos(i * 2 * pi / 5 + .3), .053 * math.sin(i * 2 * pi / 5 + .3), i * 1.3, z) for i in range(5)] + [place(bun(.027, 9), 0, 0, 0, z)]; return o
def bottle(t='酱油', sub='特级生抽', col=(196, 30, 26), glass=(38, 16, 10), cap=(206, 32, 28)):
    W, H = 1200, 700; im = Image.new('RGB', (W, H), (250, 242, 220)); d = ImageDraw.Draw(im); d.rectangle([0, 0, W, 130], fill=col); d.rectangle([0, 610, W, H], fill=col); [(text(d, (x, 330), t, 'fun', 290, col), text(d, (x, 540), sub, 'hei', 74, (60, 40, 30), 6), text(d, (x, 65), '桌战厨房', 'hei', 64, (255, 244, 220), 10)) for x in (300, 900)]; l = surface('bo_' + t, save(im, 'bo_' + t), .36); g = surface('bo_g%d' % glass[0], glass, .06, uneven=.015); c = surface('bo_c%d' % cap[0], cap, .3); r = .0315
    return [lathe('bo', [(0, .003), (r - .008, .002), (r - .004, 0), (r - .0006, .003), (r, .008), (r, .008), (r, .118), (r, .12), (r - .001, .132), (r - .006, .148), (.0145, .172), (.0128, .186), (.0125, .204), (.0125, .204)], g, 72), lathe('bo_l', [(r + .0004, .03), (r + .0004, .03), (r + .0004, .102), (r + .0004, .102)], l, 72, (.03, .102)), lathe('bo_c', [(.0135, .2), (.0148, .201), (.0148, .201), (.0148, .222), (.0136, .2242), (0, .2246)], c, 40, warp=lambda v: Vector((v.x * (1 + .016 * math.cos(26 * math.atan2(v.y, v.x))), v.y * (1 + .016 * math.cos(26 * math.atan2(v.y, v.x))), v.z)))]
def jar(t='香辣酱'):
    W, H = 1300, 380; im = Image.new('RGB', (W, H), (206, 30, 24)); d = ImageDraw.Draw(im); [(d.ellipse([x - 270, 20, x + 270, 360], fill=(252, 236, 190)), text(d, (x, 180), t, 'fun', 170, (178, 22, 16)), text(d, (x, 300), '下饭拌面', 'hei', 46, (90, 40, 20))) for x in (325, 975)]; l = surface('ja_l' + t, save(im, 'ja_l' + t), .34); n = noise(1024, 512, 14, 6, 4); s = np.array((132, 22, 10)) * (.55 + 1.0 * n[..., None]); s[noise(1024, 512, 7, 8, 2) > .66] = (226, 176, 84); g = surface('ja_g', save(s, 'ja_g'), .06, uneven=.01); c = surface('ja_c', (212, 172, 74), .24, 1., speck=.05); r = .0345
    return [lathe('ja', [(0, .003), (r - .007, .002), (r - .004, 0), (r, .006), (r, .01), (r, .07), (r - .002, .08), (r - .007, .087), (r - .007, .087)], g, 72), lathe('ja_l', [(r + .0004, .016), (r + .0004, .016), (r + .0004, .066), (r + .0004, .066)], l, 72, (.016, .066)), lathe('ja_c', [(r - .006, .085), (r - .003, .086), (r - .003, .086), (r - .003, .099), (r - .0045, .101), (0, .1004)], c, 64, warp=lambda v: Vector((v.x * (1 + .008 * math.cos(40 * math.atan2(v.y, v.x))), v.y * (1 + .008 * math.cos(40 * math.atan2(v.y, v.x))), v.z)))]
def ricebowl(col=(52, 104, 140)):
    """Rice bowl with chopsticks resting alongside it."""
    o_ = surface('rb%d' % col[0], col, .22, speck=.07, uneven=.05); i_ = surface('rb_i', (236, 232, 220), .2, uneven=.04); g = surface('rice', (250, 248, 240), .5, uneven=.05); w = surface('cs', (92, 48, 30), .32, grain=.14); t = steel('cs_t', (206, 206, 204), .24); r, h = .058, .058
    o = [lathe('rb', [(0, .004), (.022, .004), (.022, 0), (.0252, 0), (.0252, 0), (.0262, .006), (.036, .012), (.049, .029), (r - .001, h - .002), (r, h), (r, h)], o_, 88), lathe('rb_in', [(r, h), (r - .0014, h + .0006), (r - .003, h - .001), (.047, .031), (.03, .012), (0, .008)], i_, 88), ball('rice', 1, g, (0, 0, .044), (.0505, .0505, .024), 6)]; rr = random.Random(2)
    bm = bmesh.new()
    for _ in range(420):
        a, q = rr.random() * 6.283, math.sqrt(rr.random()) * .95; z = .044 + .024 * math.sqrt(1 - q * q); M = Matrix.Translation((.0505 * q * math.cos(a), .0505 * q * math.sin(a), z)) @ Matrix.Rotation(rr.random() * 6.28, 4, 'Z') @ Matrix.Rotation(rr.uniform(-.5, .5) + q * .5, 4, 'Y') @ Matrix.Diagonal((.0036, .00135, .00125, 1)); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1, matrix=M)
    o.append(obj('grains', bm, g, 180))
    for k in (0, 1): c = [box('cs', (.0068, .15, .0068), w, .0009, 2, (0, .042, 0)), tube('cs2', [(0, -.033, .0034), (0, -.118, .0034)], [.0034, .0018], w, 12, 0), box('cs3', (.0071, .016, .0071), t, .0006, 1, (0, .117, -.0001))]; o.append(place(c, .081 + k * .011, -.008, -.04 - k * .009, .0001))
    return o
def milk(t='纯牛奶', col=(36, 108, 196)):
    W, H = 640, 1280; im = Image.new('RGB', (W, H), (250, 251, 252)); d = ImageDraw.Draw(im); d.polygon([(0, 760), (180, 700), (340, 790), (480, 720), (W, 800), (W, H), (0, H)], fill=col); d.polygon([(0, 860), (200, 800), (380, 880), (W, 820), (W, H), (0, H)], fill=(128, 190, 92)); text(d, (W / 2, 200), '桌战牧场', 'hei', 64, col, 10); text(d, (W / 2, 430), t, 'fun', 200, col); text(d, (W / 2, 1160), '每一百毫升含蛋白质 3.6 克', 'hei', 34, (250, 250, 250)); d.ellipse([W / 2 - 110, 890, W / 2 + 110, 1090], fill=(255, 255, 255)); text(d, (W / 2, 990), '1 升', 'num', 110, col); f = surface('mk_f', save(im, 'mk_f'), .32); w, h = .07, .165; p = surface('mk_w', (248, 249, 250), .32); c = surface('mk_c', col, .3)
    bm = bmesh.new(); L = bm.loops.layers.uv.new('uv'); a = w / 2; V = [bm.verts.new(q) for q in ((-a, -a, h), (a, -a, h), (a, a, h), (-a, a, h), (-a, 0, h + .032), (a, 0, h + .032), (-a, 0, h + .046), (a, 0, h + .046))]
    for ids, uv in (((0, 1, 5, 4), ((0, .9), (1, .9), (1, 1), (0, 1))), ((2, 3, 4, 5), ((0, .9), (1, .9), (1, 1), (0, 1))), ((4, 5, 7, 6), ((0, .97), (1, .97), (1, 1), (0, 1))), ((3, 0, 4), ((0, .95), (1, .95), (.5, 1))), ((1, 2, 5), ((0, .95), (1, .95), (.5, 1)))):
        q = bm.faces.new([V[i] for i in ids]); [setattr(l[L], 'uv', u) for l, u in zip(q.loops, uv)]
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=.0012); gable = obj('mk_g', bm, p, 20); cp = place(lathe('mk_c', [(.0125, 0), (.0135, .001), (.0135, .009), (.0125, .010), (0, .0102)], c, 36), 0, -a * .5, 0, h + .015, lay(math.atan2(.032, a), 'X')); return [box('mk', (w, w, h), f, .0014, 2), gable, cp]
def board():
    """a round chopping board and a kitchen knife"""
    n = 900; y, x = np.mgrid[:n, :n]; q = np.hypot(x - 430, y - 470) + 16 * noise(n, n, 200, 4, 4) * 6; g = .86 + .13 * np.sin(q / 5.2) ** 3 + .1 * noise(n, n, 8, 2, 3); a = np.array((206, 160, 106)) * g[..., None]; im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im); r = random.Random(4); [d.line([x0, y0, x0 + r.uniform(60, 260), y0 + r.uniform(-50, 50)], fill=(176, 130, 80), width=1) for x0, y0 in ((r.uniform(150, 600), r.uniform(150, 740)) for _ in range(70))]; t = surface('bd_t', save(im, 'bd_t'), .6, uneven=.08); s = steel('kn', (192, 194, 196), .2); h = surface('kn_h', (34, 34, 36), .5, bump=(.0009, .00006)); rv = steel('kn_r')
    b = lathe('bd', [(0, 0), (.13, 0), (.1345, .003), (.135, .008), (.135, .024), (.133, .028), (.128, .0295), (0, .0295)], t, 96, 'top'); blade = prism('kn_b', [(-.09, -.043), (.082, -.045), (.092, -.04), (.093, .034), (-.09, .037)], .0022, s, .0004, 1); hd = box('kn_h', (.115, .025, .016), h, .006, 4, (-.146, .022, -.007)); return [b] + place([blade, hd] + [place(lathe('kn_r', [(.0032, 0), (.003, .0008), (0, .001)], rv, 16), -.115 - i * .031, .022, 0, .0088) for i in range(3)], .02, -.012, .5, .03318, lay(.039, 'Y'))
def garlic(seed=0):
    m = surface('ga', (240, 232, 222), .5, speck=.05, uneven=.08); s = surface('ga_s', (206, 188, 156), .8)
    f = lambda v: (lambda a, q: Vector((v.x * .026 * (1 + .07 * math.cos(9 * a + seed) * (1 - abs(v.z)) ** .4), v.y * .026 * (1 + .07 * math.cos(9 * a + seed) * (1 - abs(v.z)) ** .4), (v.z * .74 + (.42 * math.exp(-(q / .2) ** 2) if v.z > 0 else .1)) * .026 + .0185)))(math.atan2(v.y, v.x), math.hypot(v.x, v.y)); return [ball('ga', 1, m, (0, 0, 0), (1, 1, 1), 7, f), tube('ga_s', [(0, 0, .044), (.001, .001, .052), (.004, .002, .062)], [.0052, .0036, .0042], s, 10, 5)]
def chili(seed=0, col=(196, 18, 14)):
    m = surface('ch', col, .16, uneven=.05); g = surface('ch_g', (68, 112, 40), .5); r = random.Random(seed); b = r.uniform(.5, .9); P = [(0, 0, .0068), (.02, .002, .0072), (.045, .008 * b, .0066), (.07, .021 * b, .005), (.088, .036 * b, .0032)]; return [tube('ch', P, [.0056, .0075, .0068, .0046, .0008], m, 16, 8), tube('ch_g', [(-.018, -.004, .011), (-.009, -.001, .009), (0, 0, .0068), (.003, 0, .0069)], [.0016, .0018, .0046, .0066], g, 12, 6)]
def takeout():
    """a paper box of takeaway with its seal"""
    k = surface('to_k', save(paper(600, 600, (206, 170, 122), 5, 8, 3), 'to_k'), .8); W = Image.new('RGB', (900, 900), (206, 170, 122)); W = Image.fromarray(np.clip(paper(900, 900, (206, 170, 122), 6, 8, 3), 0, 255).astype(np.uint8)); d = ImageDraw.Draw(W); d.ellipse([230, 230, 670, 670], fill=(196, 44, 32)); text(d, (450, 400), '好好', 'fun', 170, (255, 246, 230)); text(d, (450, 540), '吃饭', 'fun', 130, (255, 246, 230)); t = surface('to_t', save(W, 'to_t'), .8); w, h = .15, .062; b = box('to', (w, w * .8, h), k, .003, 2)
    for v in b.data.vertices: q = .86 + .14 * v.co.z / h; v.co.x *= q; v.co.y *= q
    return [b, box('to_l', (w + .003, w * .8 + .003, .009), t, .0022, 2, (0, 0, h - .004), crown=.002)]
