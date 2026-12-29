"""Things of the working day after photographs of the real ones: their print is the photograph (packs.py), their shape has the measures of the thing."""
from brands import *
import json
jpg = lambda n: os.path.join(ART, n + '.jpg')
def twice(n, w=2048, h=1024, seam=60, times=2):
    """a photographed front, set twice round a round thing, the joins softened"""
    a = np.asarray(Image.open(jpg(n)).convert('RGB').resize((w // times + 2 * seam, h), Image.LANCZOS)).astype(np.float32); W = w // times; o = np.zeros((h, w, 3), np.float32); k = np.zeros((1, w, 1), np.float32); r = np.minimum(1, np.minimum(np.arange(W + 2 * seam) + 1, np.arange(W + 2 * seam)[::-1] + 1) / (2 * seam))[None, :, None]
    for x in range(0, W * times, W): ids = (np.arange(W + 2 * seam) + x - seam) % w; o[:, ids] += a * r; k[:, ids] += r
    return save(Image.fromarray(np.clip(o / k, 0, 255).astype(np.uint8)), 're_' + n)
def pouch(n, high, thick, rough=.3, power=(2.3, 3.0), relief=.0011, back=(200, 200, 200)):
    """a filled bag lying on its back. Outline and picture are those of the photograph; the folds in it lift the foil a little"""
    J = json.load(open(os.path.join(ART, n + '.json'))); im = Image.open(jpg(n)); m = surface('re_' + n, save(im.convert('RGB'), 're_' + n), rough, uneven=.08); l, r = np.array(J['l']), np.array(J['r']); ny = len(l) - 1; nx = 72; w = high * J['aspect']; g = np.asarray(im.convert('L').resize((nx + 1, ny + 1), Image.BOX)).astype(np.float32) / 255; import cv2
    g = g - cv2.GaussianBlur(g, (0, 0), 3.0); g = np.clip(cv2.GaussianBlur(g, (0, 0), .8), -.16, .16) / .16; bm = bmesh.new(); L = bm.loops.layers.uv.new('uv'); V = {}
    for s in (1, -1):
        for j in range(ny + 1):
            v = j / ny; e = abs(2 * v - 1); lift = max(0, 1 - (max(0, e - .02) / .90) ** power[1]) ** .62 if e < .92 else 0
            for i in range(nx + 1):
                u = i / nx; x = l[j] + (r[j] - l[j]) * u; c = abs(2 * u - 1); b = lift * max(0, 1 - c ** power[0]) ** .70; edge = i in (0, nx) or j in (0, ny); z = s * (thick / 2 * b + (relief * g[j, min(nx, int(round(x * nx)))] * (.25 + b) if s > 0 and not edge else 0)) + (.0002 * s if not edge else 0) + .0011 * math.sin(u * 9 + 1) * (e > .92)
                V[s, j, i] = V[1, j, i] if s < 0 and edge else bm.verts.new(((x - .5) * w, (.5 - v) * high, z)); V[s, j, i, 'uv'] = (x, 1 - v)
    for s in (1, -1):
        for j in range(ny):
            for i in range(nx):
                ids = ((j + 1, i), (j + 1, i + 1), (j, i + 1), (j, i)); ids = ids if s > 0 else ids[::-1]
                try: f = bm.faces.new([V[(s, *q)] for q in ids])
                except ValueError: continue
                for lo, q in zip(f.loops, ids): lo[L].uv = V[(s, *q, 'uv')]
    o = obj('re_' + n, bm, m, 180); z = min(v.co.z for v in o.data.vertices)
    for v in o.data.vertices: v.co.z = (v.co.z - z) * (1 if v.co.z > 0 else .55 if thick > .02 else 1)
    z = min(v.co.z for v in o.data.vertices)
    for v in o.data.vertices: v.co.z -= z
    return [o]
def crisps(k='lays'): return pouch(k, .205, .056, .26)
def latiao(): return pouch('weilong', .205, .020, .30, (3.2, 5))
def qinzui(): return pouch('qinzui', .19, .026, .34, (2.6, 4))
def noodle_bag(): return pouch('ksbag', .145, .040, .26, (4.2, 5.0), .0016)
def noodle_tub():
    """Master Kong, braised beef: the big tub"""
    r0, r1, h = .0505, .0735, .108; m = surface('re_kstub', twice('kstub', 2048, 640), .34, uneven=.06); t = surface('re_kslid', save(Image.open(jpg('kslid')), 're_kslid'), .28, uneven=.06); w = surface('ks_rim', (196, 30, 26), .32, uneven=.05); wh = surface('ks_foot', (236, 232, 226), .5)
    lid = lathe('kl', [(r1 + .0016, h + .0010), (r1 + .0016, h + .0022), (r1 * .97, h + .0034), (r1 * .55, h + .0040), (0, h + .0034)], t, 120, 'top'); skirt = lathe('ks_r', [(r1 - .0022, h - .0075), (r1 + .0004, h - .0070), (r1 + .0014, h - .0010), (r1 + .0018, h + .0012), (r1 + .0012, h + .0020)], w, 120, warp=lambda v: Vector((v.x, v.y, v.z + (.0011 * math.sin(math.atan2(v.y, v.x) * 31) + .0008 * math.sin(math.atan2(v.y, v.x) * 47 + 1)) * max(0, min(1, (h - .001 - v.z) / .006)))))
    return [lathe('kb', [(0, .005), (r0 - .005, .005), (r0 - .004, 0), (r0 - .001, 0), (r0, .002), (r0, .002)], wh, 96), lathe('ks', [(r0, .002), (r0, .002), (r1 - .002, h - .003), (r1 - .002, h - .003)], m, 120, (.002, h - .003)), skirt, lid]
def noodle_bowl():
    """Master Kong, mixed noodles: the wide bowl, its lid as photographed"""
    r0, r1, h = .055, .081, .078; c = surface('kw_b', (184, 24, 28), .3, uneven=.06); t = surface('re_ksbowl', save(Image.open(jpg('ksbowl')), 're_ksbowl'), .26, uneven=.06); return [lathe('kw', [(0, .004), (r0 - .004, .004), (r0 - .002, 0), (r0, .001), (r0 + .002, .006), (r1 - .004, h - .008), (r1 - .003, h - .004), (r1, h - .003), (r1 + .0015, h - .001), (r1 + .001, h)], c, 120), lathe('kw_l', [(r1 + .001, h), (r1 * .97, h + .0014), (r1 * .5, h + .0022), (0, h + .0016)], t, 120, 'top')]
def ring(R, h, rr=.0013):
    """the stay-on tab of a can and its score"""
    s = steel('can_top', (206, 208, 210), .3, .5); t = [tube('tab', [(.0092 * math.cos(a) * (1.35 if math.cos(a) > 0 else 1.0) , .0078 * math.sin(a), 0) for a in np.linspace(0, 2 * pi, 32, endpoint=False)], .0011, s, 8, 0, closed=True), prism('tabp', [(-.007, -.0055), (.002, -.0065), (.002, .0065), (-.007, .0055)], .0009, s, .0003, 1, (0, 0, -.0005)), lathe('rivet', [(.0027, 0), (.0025, .0014), (0, .0016)], s, 20), tube('score', [(-.0135 + .0105 * math.cos(a), .0085 * math.sin(a), -.0011) for a in np.linspace(0, 2 * pi, 36, endpoint=False)], .00035, s, 6, 0, closed=True)]; return place(t, .004, 0, .6, h)
def coke():
    """Coca-Cola, the slim can as photographed: its red, its Chinese script upright"""
    R, h = .0289, .1455; m = surface('re_coke', twice('coke', 2048, 1536), .2, .30, uneven=.05); s = steel('can_top', (206, 208, 210), .3, .5); n = steel('can_neck', (208, 208, 208), .28, .5); b = R - .0036
    return [lathe('cf', [(0, .007), (R - .010, .0035), (R - .0072, 0), (R - .0060, .0004), (R - .0016, .0070), (R, .0105)], n, 88), lathe('c', [(R, .0105), (R, .0105), (R, h - .0135), (R, h - .0135)], m, 96, (.0105, h - .0135)), lathe('cn', [(R, h - .0135), (R - .0004, h - .0115), (b + .0004, h - .0035), (b, h - .0028)], n, 88), lathe('ct', [(b, h - .0028), (b + .0015, h - .0024), (b + .0017, h - .0006), (b + .0006, h), (b - .0008, h - .0008), (b - .0018, h - .0056), (b - .0034, h - .0062), (b - .0050, h - .0046), (0, h - .0044)], s, 88)] + ring(R, h - .0036)
def nongfu():
    """Nongfu Spring, 550 ml: clear bottle, the water in it, its photographed label"""
    c = clear('nf', (226, 238, 242), .07); w = clear('nf_w', (206, 226, 232), .10); l = surface('re_nongfu', twice('nongfu', 2048, 760), .26, uneven=.04); cap = surface('nf_c', (206, 24, 34), .4); r = .0325; k = lambda n, e: lambda v: (lambda a: Vector((v.x * (1 + e * math.cos(n * a)), v.y * (1 + e * math.cos(n * a)), v.z)))(math.atan2(v.y, v.x)); z0, z1 = .068, .122
    rib = [(r - .0011 * (1 + math.cos(i * pi)), .020 + i * .0054) for i in range(8)]; low = lambda v: (lambda a, q: Vector((v.x * (1 - .05 * q * (1 + math.cos(5 * a)) / 2), v.y * (1 - .05 * q * (1 + math.cos(5 * a)) / 2), v.z)))(math.atan2(v.y, v.x), max(0, 1 - v.z / .016)); up = [(r, z1 + .001), (r - .0006, z1 + .004), (r + .0002, z1 + .010), (r - .0010, z1 + .024), (.0268, z1 + .042), (.0190, z1 + .058), (.0140, z1 + .068), (.0129, z1 + .073)]
    B = lathe('nf', [(0, .006), (.012, .005), (.020, .0005), (.025, 0), (r - .0016, .006), (r, .014)] + rib + [(r, z0 - .002), (r, z0)] , c, 80, warp=low); U = lathe('nf_u', up, c, 80, warp=k(10, .006)); W = lathe('nf_w', [(0, .0075), (.019, .0065), (r - .003, .012), (r - .0018, .02), (r - .0022, z1 + .012), (r - .0034, z1 + .022), (.0236, z1 + .044), (.0205, z1 + .049), (0, z1 + .049)], w, 64)
    return [B, W, U, lathe('nf_l', [(r + .0004, z0), (r + .0004, z0), (r + .0004, z1), (r + .0004, z1)], l, 96, (z0, z1)), lathe('nf_li', [(r - .0002, z0), (r - .0002, z0), (r - .0002, z1), (r - .0002, z1)], surface('nf_in', (222, 224, 226), .7), 72), lathe('nf_r', [(.0129, z1 + .071), (.0163, z1 + .0716), (.0163, z1 + .0736), (.0132, z1 + .0742)], c, 40), lathe('nf_c', [(.0143, z1 + .0745), (.0146, z1 + .0755), (.0146, z1 + .0755), (.0146, z1 + .0872), (.0136, z1 + .0888), (0, z1 + .089)], cap, 72, warp=k(36, .016)), lathe('nf_cr', [(.0146, z1 + .0722), (.0148, z1 + .0722), (.0148, z1 + .0742), (.0144, z1 + .0742)], cap, 48)]
def haitian():
    """Haday soy sauce, 500 ml glass"""
    g = surface('ht_g', (22, 8, 4), .05, uneven=.015); am = surface('ht_a', (96, 44, 10), .06, uneven=.015); l = surface('re_haitian', twice('haitian', 2048, 1060), .3); n = surface('re_haitian_n', twice('haitian_n', 1400, 420), .3); k = surface('ht_c', (18, 17, 18), .3, uneven=.05); r = .0305; z0, z1 = .026, .118
    return [lathe('ht', [(0, .004), (r - .008, .003), (r - .003, 0), (r - .0004, .003), (r, .008), (r, .008), (r, .130), (r, .131), (r - .001, .141)], g, 88), lathe('ht_u', [(r - .001, .141), (r - .004, .152), (.0205, .166), (.0162, .176), (.0156, .182), (.0152, .216), (.0152, .216)], am, 80), lathe('ht_l', [(r + .0004, z0), (r + .0004, z0), (r + .0004, z1), (r + .0004, z1)], l, 96, (z0, z1)), lathe('ht_n', [(.0160, .184), (.0160, .184), (.0157, .208), (.0157, .208)], n, 72, (.184, .208)), lathe('ht_c', [(.0158, .210), (.0176, .211), (.0180, .213), (.0180, .2145), (.0172, .216), (.0172, .219), (.0180, .220), (.0182, .238), (.0172, .2405), (0, .241)], k, 64)]
def adgai():
    """Wahaha AD calcium milk with its straw"""
    w = surface('ad_w', (244, 245, 243), .3, uneven=.04); l = surface('re_adgai', twice('adgai', 2048, 940), .28); f = surface('ad_f', (206, 208, 210), .3, .8, bump=(.0016, .0003)); st = surface('ad_s', (240, 240, 236), .3); r = .0232; z0, z1 = .026, .078
    return [lathe('ad', [(0, .004), (.012, .003), (.016, 0), (.0205, .004), (r, .013), (r, .022), (r - .0008, .0245), (r - .0008, .0795), (r + .0002, .082), (r + .0002, .094), (r - .001, .099), (.0135, .118), (.0128, .121), (.0132, .1225), (.0132, .1265)], w, 80), lathe('ad_l', [(r - .0002, z0), (r - .0002, z0), (r - .0002, z1), (r - .0002, z1)], l, 88, (z0, z1)), lathe('ad_f', [(.0146, .1215), (.0150, .1225), (.0142, .1275), (0, .128)], f, 48, warp=lambda v: Vector((v.x * (1 + .03 * math.sin(math.atan2(v.y, v.x) * 17)), v.y * (1 + .03 * math.sin(math.atan2(v.y, v.x) * 17)), v.z))), tube('ad_s', [(.003, .001, .126), (.006, .003, .152)], .0026, st, 16, 0)]
def ysr():
    """Yili sour milk drink: the 250 ml brick, straw stuck to its back"""
    f = surface('re_ysr', save(Image.open(jpg('ysr')), 're_ysr'), .28); a = np.asarray(Image.open(jpg('ysr')).convert('RGB').resize((9, 14), Image.BOX)).astype(int); s = surface('ys_s', (26, 146, 206), .3, uneven=.05); g = surface('ys_f', (214, 216, 218), .3, .6); return [box('ys', (.063, .040, .1005), s, .0008, 2, faces={'front': f, 'back': f}), box('ys_t', (.063, .012, .0009), s, .0003, 1, (0, .006, .1004)), lathe('ys_h', [(.0036, 0), (.0036, .0002), (0, .0002)], g, 24)][:2] + [place(lathe('ys_h', [(.0036, 0), (.0036, .0002), (0, .0002)], g, 24), .021, -.008, 0, .1006)]
def iced():
    """the clear cup: what is in it with the white mark, under a lid one sees through"""
    o = brands_iced(); c = clear('ic_lid', (236, 240, 240), .16)
    for x in o:
        if x.name.startswith('ic_l'): x.data.materials[0] = c
    r1, h = .0455, .132; f = surface('ic_top', (206, 170, 128), .5, bump=(.004, .0006), uneven=.05); o.append(lathe('ic_m', [(r1 - .002, h - .006), (0, h - .006)], f, 64)); return o
import brands as _b; brands_iced = _b.iced
kangshifu = lambda t=None: noodle_tub()
def can(n, R, h, high=1536, neck=(206, 206, 206), low=.0105, top=.0135, body=None):
    m = surface('re_' + n, twice(n, 2048, high), .2, .25, uneven=.05); s = steel('can_top', (206, 208, 210), .3, .5); k = steel('can_n' + n, neck, .28, .5) if body is None else surface('can_n' + n, body, .2, .3, uneven=.05); b = R - .0036
    return [lathe('cf', [(0, .007), (R - .010, .0035), (R - .0072, 0), (R - .0060, .0004), (R - .0016, low * .66), (R, low)], k, 88), lathe('c', [(R, low), (R, low), (R, h - top), (R, h - top)], m, 96, (low, h - top)), lathe('cn', [(R, h - top), (R - .0004, h - top + .002), (b + .0004, h - .0035), (b, h - .0028)], k, 88), lathe('ct', [(b, h - .0028), (b + .0015, h - .0024), (b + .0017, h - .0006), (b + .0006, h), (b - .0008, h - .0008), (b - .0018, h - .0056), (b - .0034, h - .0062), (b - .0050, h - .0046), (0, h - .0044)], s, 88)] + ring(R, h - .0036)
def genki(): return can('genki', .0289, .1455, body=(232, 228, 216))
def wanglaoji(): return can('wanglaoji', .0331, .1155, 1100, body=(190, 20, 24))
def wangzai(): return can('wangzai', .0331, .0915, 900, body=(196, 16, 20), top=.0120)
def brick(n, w, d, h, side, tilted=False):
    """a carton of milk: photographed front on both broad sides, its ears folded down"""
    f = surface('re_' + n, save(Image.open(jpg(n)), 're_' + n), .32, uneven=.06); s = surface('br_' + n, side, .34, uneven=.06); g = surface('br_h', (206, 208, 212), .3, .6); return [box('br', (w, d, h), s, .0009, 2, faces={'front': f, 'back': f}), box('br_t', (w * .98, .0012, .0060), s, .0003, 1, (0, 0, h - .0002)), place(lathe('br_h', [(.0036, 0), (.0036, .0002), (0, .0002)], g, 24), w * .3, -d * .28, 0, h + .0001)]
def telunsu(): return brick('telunsu', .050, .040, .1325, (222, 220, 212))
def mengniu(): return brick('mengniu', .063, .040, .1045, (238, 240, 238))
def oreo(): f = surface('re_oreo', save(Image.open(jpg('oreo')), 're_oreo'), .3); s = surface('or_s', (18, 86, 176), .3, uneven=.05); return [box('or', (.190, .162, .058), s, .0008, 2, faces={'top': f})]
def brickbag(n, w, h, t, **k):
    json.dump({'l': [0.] * 97, 'r': [1.] * 97, 'aspect': w / h}, open(os.path.join(ART, n + '.json'), 'w')); return pouch(n, h, t, **k)
def taiping(): return brickbag('taiping', .205, .137, .062, rough=.28, power=(7, 7), relief=.0008)
def snickers(): return brickbag('snickers', .140, .036, .019, rough=.26, power=(5, 3.4), relief=.0003)
def dove(): return brickbag('dove', .130, .040, .013, rough=.28, power=(6, 3.4), relief=.0003)
def laoganma():
    """Lao Gan Ma, black beans in chilli oil, 280 g"""
    g = surface('lg_g', (74, 18, 6), .07, speck=.5, uneven=.02, bump=(.004, .0002)); c = surface('lg_c', (178, 18, 24), .3, .2, uneven=.05); l = surface('re_laoganma', twice('laoganma', 2100, 760, 40, 3), .32); r = .0365; z0, z1 = .0195, .0735
    return [lathe('lg', [(0, .004), (r - .010, .003), (r - .004, 0), (r - .0006, .004), (r, .010), (r - .0002, .014), (r - .0012, .0175), (r - .0012, .0755), (r + .0002, .079), (r, .087), (r - .003, .094), (.0300, .0985), (.0296, .102)], g, 96), lathe('lg_l', [(r - .0008, z0), (r - .0008, z0), (r - .0008, z1), (r - .0008, z1)], l, 96, (z0, z1)), lathe('lg_c', [(.0306, .0985), (.0318, .0985), (.0324, .100), (.0324, .100), (.0324, .110), (.0312, .1125), (.0290, .1125), (.0282, .1118), (0, .1118)], c, 96)]
def vinegar():
    """Haday vinegar, the square bottle"""
    g = surface('vi_g', (16, 8, 6), .05, uneven=.015); c = surface('vi_c', (206, 150, 72), .35, uneven=.05); l = surface('re_vinegar', save(Image.open(jpg('vinegar')), 're_vinegar'), .32); r = .0265; sq = lambda v: (lambda a, q: Vector((v.x * q, v.y * q, v.z)))(0, 1 + (min(1.23, 1 / max(abs(math.cos(math.atan2(v.y, v.x))), abs(math.sin(math.atan2(v.y, v.x))))) - 1) * max(0, min(1, (.172 - v.z) / .022)))
    return [lathe('vi', [(0, .003), (r - .006, .002), (r - .002, 0), (r, .003), (r, .008), (r, .008), (r, .150), (r, .150), (r - .001, .160), (r - .007, .176), (.0150, .186), (.0138, .194), (.0136, .216)], g, 160, warp=sq), place(sheet('vi_l', .049, .124, l), 0, -r - .0004, 0, .079, Matrix.Rotation(pi / 2, 4, 'X')), place(sheet('vi_b', .049, .124, l), 0, r + .0004, pi, .079, Matrix.Rotation(pi / 2, 4, 'X')), lathe('vi_c', [(.0146, .208), (.0160, .209), (.0162, .211), (.0162, .211), (.0162, .234), (.0152, .2365), (0, .237)], c, 72)]
hengshun = vinegar


def spun(name, profile, mat, seg=56, uv=None):
    """Measured profile in mm, with hard changes in slope at the rolled seams."""
    p = [(r/1000, z/1000) for r, z in profile]
    return lathe(name, [v for point in p for v in (point, point)][1:-1], mat, seg, uv)


def wd40():
    """382 ml can. The red applicator is clipped to the side, not a nozzle."""
    print_ = surface('wd_wrap', twice('wd40', 768, 640, 9), .27, .23, coat=.24)
    head = steel('wd_brass', (197, 167, 101), .31, .72)
    cap = surface('wd_cap', (207, 19, 22), .31, coat=.12)
    straw = surface('wd_tube', (216, 22, 18), .24)
    parts = [
        spun('can', [(31, 2), (32.4, 3.6), (32.4, 153), (32, 155), (30.8, 156),
                     (30.5, 158)], print_, 72, (.0036, .154)),
        spun('foot', [(0, 3), (29, 3), (30, .3), (31, 0), (32, .2), (32.5, .9),
                      (32.5, 2.2), (32, 3), (31.2, 3.1)], steel('wd_steel')),
        spun('crimp', [(30, 157), (31.6, 157), (32, 158), (32, 160), (31.4, 161),
                       (25.2, 161.6), (24, 163), (23, 167.8), (21.7, 171.1),
                       (18, 175.7), (13, 178), (0, 178)], head, 72),
        spun('cap', [(15, 175), (17.6, 175), (17.9, 175.5), (17.9, 176.4),
                     (17.3, 177.1), (16.1, 201.4), (15.7, 202.5), (14.8, 202.9),
                     (13.8, 202.8), (13.6, 202.3), (0, 202.1)], cap, 64),
        tube('extension', [(-.0335, -.004, .004), (-.0335, -.004, .105)], .00112, straw, 10, 0)
    ]
    for z in (.023, .071):
        parts.append(tube('clip', [(-.0306, -.010, z), (-.0348, -.004, z),
                                   (-.032, .005, z)], .0011, head, 6, 3, flat=.55))
    place(parts[-3:], a=.49)
    return parts


def nanfu():
    """AA, 14.4 × 50.4 mm. Insulating ring, smaller positive terminal at the left."""
    ink = surface('aa_sleeve', twice('nanfu', 480, 800, 10), .29, .28)
    cell = steel('aa_terminal', (187, 190, 193), .31, .78)
    seal = surface('aa_ring', (17, 20, 24), .48)
    parts = [
        spun('sleeve', [(6.65, 1.4), (7.2, 1.9), (7.2, 49.8), (6.75, 50.3)], ink,
             40, (.0014, .0503)),
        spun('positive', [(0, 0), (2.3, 0), (2.55, .25), (2.65, 1.05), (5.6, 1.08),
                          (6.2, 1.55)], cell, 24),
        spun('separator', [(5.5, 1.1), (6.5, 1.06), (7.15, 1.6), (6.9, 2)], seal, 24),
        spun('negative', [(6.95, 49.95), (6.6, 50.4), (5.8, 50.4), (5.5, 50.2),
                          (4.4, 50.4), (0, 50.4)], cell, 24),
    ]
    return place(parts, -.0252, 0, 0, .0072, lay(pi/2, 'Y') @ lay(-pi/2-.23, 'Z'))


def courier(w, d, h, seed=1):
    """Folded single-wall carton. h includes both flaps and the sealing tape."""
    kraft = surface('cardstock', jpg('kraft'), .81, bump=(.0008, .00009), grain=.05)
    film = surface('card_film', jpg('kraft'), .23, coat=.28, uneven=.16)
    cut = surface('flute_cut', (112, 76, 42), .87)
    rnd = random.Random(seed)
    crease = rnd.uniform(-.0016, .0016)
    span = rnd.uniform(.045, .053)
    parts = [box('carton', (w, d, h-.0035), kraft, .0026, 3),
             box('underfold', (w-.0015, d-.002, .0021), cut, .0006, 1, (0, 0, h-.0036))]
    for side in (-1, 1):
        length = d/2 - side*crease - .001
        parts.append(box('flap', (w-.0009, length, .0032), kraft, .00085, 2,
                         (0, side*(d-length)/2, h-.0035)))
        # Individually folded ends. A large printed label would need a separate
        # licensed photograph, free of addresses, tracking codes and barcodes.
        run = min(h*.77, rnd.uniform(.067, .128))
        parts.append(place(sheet('tape_end', span, run, film), side*(w/2+.00012),
                           crease, side*pi/2, h-run/2-.001, lay(pi/2)))
    land = .5*w
    def fold(v):
        # Depressed joint under the tape, narrow crinkles along its two edges.
        a = abs(2*v.y/span)
        return (v.x, v.y, -.0007*math.exp(-720*a*a) + .00013*a**4*math.sin(450*v.x+seed))
    parts.append(sheet('tape', 2*land, span, film, (0, crease, h-.00008), 24, 6, fold))
    return parts


def packtape(col=(197, 143, 70)):
    glue = surface('bopp_%d' % col[0], col, .23, coat=.35)
    roll = surface('bopp_edge%d' % col[0], tuple(int(.64*x+86) for x in col), .46,
                   grain=.05, bump=(.0006, .00003))
    board = surface('bopp_kraft', jpg('kraft'), .84)
    parts = [spun('core', [(37.5, .3), (37.5, 0), (40, 0), (40, 46.5),
                           (37.5, 46.5), (37.5, .3)], board, 72),
             spun('roll', [(40, .25), (54, .25), (54.9, .8), (54.9, 45.6),
                           (54.2, 46.2), (40, 46.2)], roll, 80),
             spun('coat', [(54.85, .65), (55.1, 1), (55.1, 45.7), (54.85, 45.8)], glue, 80)]
    for r in (41, 44, 50, 53):
        parts.append(spun('layer', [(r+.15, 46.25), (r-.15, 46.25)], glue, 64))
    # The loose end curls away just enough to break the perfectly circular silhouette.
    parts.append(sheet('end', .022, .044, glue, (0, -.0552, .023),
                       7, 1, lambda v: (v.x, v.x**2*4-8*(v.x+.006)**2, v.y)))
    return parts


def shell(name, sections, mat, corners=5):
    """Horizontal rounded rectangles in mm: height, width, depth, radius, [x, y]."""
    bm = bmesh.new()
    last = None
    for z, w, d, r, *centre in sections:
        x, y = (centre + [0, 0])[:2]
        r = min(r, .499*w, .499*d)
        loop = []
        for q, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
            for i in range(corners + 1):
                a = (q + i/corners)*pi/2
                loop.append(bm.verts.new(((x + sx*(w/2-r) + r*math.cos(a))*.001,
                                          (y + sy*(d/2-r) + r*math.sin(a))*.001, z*.001)))
        if last is None:
            bm.faces.new(loop[::-1])
        else:
            for j in range(len(loop)):
                bm.faces.new([last[j-1], last[j], loop[j], loop[j-1]])
        last = loop
    bm.faces.new(loop)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    return obj(name, bm, mat, 44)


def deli_stapler():
    """No. 0305: a rubber thumb grip, a floating steel magazine and a low nose."""
    blue = surface('deli_blue', (43, 78, 151), .30, coat=.19)
    grip = surface('deli_grip', (29, 34, 44), .55, bump=(.00035, .00002))
    alloy = steel('deli_nickel', (194, 197, 202), .24, .83)
    shadow = steel('deli_black', (66, 71, 79), .28)
    def side(name, mat, sections):
        body = shell(name, [(x, h, w, r, -z) for x, z, h, w, r in sections], mat, 3)
        return place(body, tilt=lay(pi/2, 'Y'))
    foot = shell('rubber', [(0, 114, 29, 13), (1, 119, 31, 14),
                            (3, 120, 31, 14)], grip)
    base = side('base', blue, [(-62, 5, 4, 6, 2), (-59, 5.4, 7, 23, 3),
                              (-52, 5.5, 9, 32, 4), (-42, 5.6, 9, 33, 4),
                              (-17, 5, 7, 30, 2), (23, 4.7, 6.5, 26, 2),
                              (50, 6, 9, 29, 3), (58, 6, 7, 23, 3), (60, 6, 4, 11, 1)])
    lid = side('lever', blue, [(-62, 37, 6, 13, 2), (-59, 38, 14, 25, 5),
                              (-52, 38, 18, 32, 7), (-31, 37, 18, 33, 7),
                              (-8, 35.5, 16, 31, 7), (22, 33.5, 17, 27, 7),
                              (44, 30.8, 19, 29, 7), (54, 29, 17, 26, 7),
                              (60, 28, 10, 16, 5), (61, 28, 5, 9, 2)])
    pad = side('thumb_pad', grip, [(-62.4, 40.5, 5, 8, 2), (-59, 43, 9, 20, 4),
                                   (-53, 45.5, 10, 27, 4), (-42, 46, 11, 29, 5),
                                   (-22, 45, 8, 27, 4), (-7, 43, 5, 20, 2), (2, 42, 2, 5, 1)])
    parts = [foot, base, lid, pad,
             box('anvil', (.023, .020, .0016), alloy, .0006, 2, (-.0435, 0, .0096)),
             box('hinge', (.019, .018, .022), shadow, .002, 2, (.044, 0, .009)),
             place(box('magazine', (.104, .0158, .0072), alloy, .0008, 2),
                   -.004, 0, 0, .0217, lay(.061, 'Y')),
             box('punch', (.0032, .0178, .009), shadow, .0006, 1, (-.055, 0, .021))]
    for sg in (-1, 1):
        parts.append(box('die', (.0023, .0068, .00045), shadow, .0002, 1,
                         (-.050, sg*.0042, .0111)))
        parts.append(place(spun('pin', [(3.5, 0), (3.5, 2), (2.8, 2.6), (0, 2.6)], alloy, 16),
                           .046, sg*.0128, 0, .028, lay(-sg*pi/2)))
        parts.append(place(box('rail', (.10, .00065, .003), shadow, .00025, 1),
                           -.004, .008*sg, 0, .025, lay(.061, 'Y')))
    return parts


def flags():
    """76 mm memo pads, peeled at the right edge of the top sheet."""
    parts = []
    for i, shade in enumerate([(117, 208, 178), (245, 154, 182), (91, 181, 226), (255, 239, 144)]):
        fibre = surface('memo_%d' % i, shade, .84, bump=(.0004, .00005))
        side = edges('memo_edge%d' % i, shade)
        pad = box('pad', (.076, .076, .0095), side, .00023, 1, faces={'top': fibre})
        group = [pad]
        if i == 3:
            def curl(v):
                return (v.x, v.y, .00016 + 4.8*max(0, .65*v.x-.8*v.y-.022)**2)
            group.append(sheet('peel', .076, .076, fibre, (0, 0, .0095), 8, 8, curl))
        parts += place(group, 0, .0003*i, (0, -.018, -.026, .016)[i], i*.0095)
    return parts


def labbook():
    """Open 148 × 210 grid notebook. Both page numbers are in the original photograph."""
    paper = surface('gridpaper', jpg('gridpaper'), .85, bump=(.0006, .00004))
    card = surface('book_back', (41, 61, 78), .52)
    edge = edges('page_block', (239, 237, 213))
    parts = [box('binding', (.301, .215, .0016), card, .00066, 2)]
    for sg in (-1, 1):
        parts.append(box('block', (.1475, .210, .0075), edge, .0006, 2, (sg*.0744, 0, .0016)))
    def gutter(v):
        z = .00933 + .0025*math.exp(-((abs(v.x)-.014)/.012)**2)
        z += .0028*max(0, (abs(v.x)-.122)/.027)**2 * (.5 + 4*v.y)
        return (v.x, v.y, z)
    parts.append(sheet('pages', .298, .211, paper, (0, 0, 0), 44, 8, gutter))
    return parts + place(pen(), .079, -.010, -.36, .00938)


def folder_a4():
    """A4 presentation folder, polypropylene covers with welded pockets."""
    pp = surface('folder_pp', (34, 106, 178), .34, speck=.018)
    seams = surface('folder_seam', (26, 86, 152), .42)
    inserts = surface('inserts', (207, 225, 235), .52, grain=.035)
    parts = [box('back', (.231, .309, .0015), pp, .0006, 2),
             box('sleeves', (.220, .304, .0059), inserts, .00085, 2, (.003, 0, .00145)),
             box('front', (.231, .309, .0015), pp, .0006, 2, (0, 0, .0074)),
             box('fold', (.007, .309, .0089), pp, .0018, 3, (-.112, 0, 0))]
    for x in (-.107, -.1055, -.092):
        parts.append(box('weld', (.0006, .307, .00024), seams, .0001, 1, (x, 0, .00875)))
    return parts


def mouse():
    """M185 in three nested shells. Grey trim rises at the waist and dips at the heel."""
    dark = surface('mouse_pc', (38, 40, 44), .39, bump=(.00036, .000018), coat=.08)
    trim = surface('mouse_rim', (95, 103, 111), .29, coat=.14)
    soft = surface('mouse_grip', (42, 45, 49), .62)
    joint = surface('mouse_joint', (12, 13, 15), .64)
    # y, half-width, height of the ridge, height of the parting line.
    profile = [(-49, .06, 13, 11), (-48.6, 5.8, 16.8, 11.2), (-47, 12, 20, 12), (-42, 21, 27, 13),
               (-34, 26.7, 33, 15.5), (-23, 28, 37, 19), (-12, 27.6, 38.8, 23),
               (0, 26.6, 38, 25.5), (12, 26.4, 35.6, 25), (23, 27.1, 32.4, 22),
               (34, 27.2, 28.5, 18.7), (41, 25.1, 25.2, 17), (46, 19, 22.3, 16.8),
               (48, 9, 20.1, 16.8), (48.6, .06, 18.8, 16.9)]
    bm = bmesh.new()
    prev = None
    for y, r, z, seam in profile:
        rim = max(5, seam-5.5)
        lower = [(.73, 1.3), (.82, 2), (.94, rim*.78), (.974, rim-.6),
                 (.989, rim), (1., seam-1.8), (.99, seam-.42), (.96, seam), (.945, seam-.20)]
        arc = [(.927*math.cos(a), seam+.26+(z-seam-.26)*math.sin(a)**.71)
               for a in np.linspace(0, pi/2, 9)]
        half = lower + arc
        row = [bm.verts.new((r*x*.001, y*.001, h*.001)) for x, h in
               half + [(-x, h) for x, h in reversed(half[:-1])]]
        if prev:
            for i in range(len(row)):
                face = bm.faces.new([prev[i-1], row[i-1], row[i], prev[i]])
                j = min(i, len(row)-i)
                face.material_index = 1 if 4 <= j <= 7 else 2 if j in (8, 9) else 0 if j > 9 else 3
        else:
            bm.faces.new(row)
        prev = row
    bm.faces.new(prev[::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    o = obj('mouse', bm, dark, 58)
    for m in (trim, joint, soft):
        o.data.materials.append(m)
    parts = [o, box('foot', (.037, .079, .0017), joint, .0007, 1),
             place(spun('wheel', [(0, -3.3), (7, -3.3), (8.7, -2), (8.7, 2),
                                   (7, 3.3), (0, 3.3)], soft, 32), 0, .027, 0, .027, lay(pi/2, 'Y'))]
    for group in (profile[6:8], profile[9:]):
        parts.append(tube('split', [(0, y*.001, (h+.1)*.001) for y, _, h, _ in group],
                          .00046, joint, 6, 2))
    parts.append(place(box('socket', (.009, .023, .0026), joint, .0012, 3),
                       0, .0255, 0, .0292, lay(-.322)))
    return parts


def supor():
    """Top controls, steam valve behind the panel, push button in the apron."""
    ivory = surface('rice_abs', (241, 238, 228), .31, coat=.18)
    trim = surface('rice_trim', (181, 176, 163), .32, .36)
    seam = surface('rice_seam', (61, 57, 55), .53)
    glass = surface('rice_touch', (28, 27, 30), .15, coat=.40)
    parts = [shell('foot', [(0, 185, 216, 52), (8, 193, 225, 53)], seam),
             shell('cooker', [(7, 190, 219, 49), (11, 204, 237, 54),
                              (20, 213, 249, 59), (45, 219, 255, 61),
                              (149, 222, 258, 62), (152, 220, 256, 61)], ivory, 9),
             shell('seal', [(151, 218, 255, 61), (155, 219, 256, 61)], seam, 9),
             shell('lid', [(154, 220, 257, 61), (157, 222, 258, 62),
                           (182, 222, 258, 62), (191, 218, 254, 60),
                           (196, 211, 247, 60), (199, 196, 232, 58)], ivory, 9),
             place(shell('button', [(0, 49, 29, 7), (2, 50, 30, 7), (3, 47, 27, 6)], trim),
                   0, -.128, 0, .105, lay(pi/2)),
             place(shell('key', [(0, 46, 26, 6), (3, 45, 25, 6)], ivory),
                   0, -.130, 0, .105, lay(pi/2)),
             place(spun('valve', [(32, 199), (28, 201), (19, 202), (18, 200),
                                  (14, 200), (13, 204), (0, 204)], ivory, 56), 0, .071),
             place(spun('vent', [(17.8, 200.5), (14.1, 200.5)], seam, 48), 0, .071),
             place(spun('touch', [(67, 198.6), (66, 199.8), (0, 199.8)], glass, 96), 0, -.032)]
    # Controls are on the appliance itself. No printed product carton.
    im = Image.new('RGB', (720, 720), (28, 27, 30))
    d = ImageDraw.Draw(im)
    text(d, (360, 178), '0:26', 'num', 72, (253, 115, 39))
    for i, row in enumerate((('精煮', '快煮', '杂粮饭'), ('煮粥', '蒸煮', '煲汤'))):
        for j, label in enumerate(row):
            text(d, (182+178*j, 291+90*i), label, 'hei', 32, (223, 221, 218))
    for x, label in ((229, '保温'), (481, '开始')):
        d.rounded_rectangle((x-89, 475, x+89, 560), 40, outline=(213, 126, 72), width=5)
        text(d, (x, 518), label, 'hei', 31, (246, 241, 236))
    panel = surface('rice_panel', save(im, 'rice_panel'), .14, coat=.4)
    parts.append(place(spun('panel', [(65.8, 200), (0, 200)], panel, 96, 'top'), 0, -.032))
    mark = wordmark('SUPOR', (241, 238, 228), 370, 94, (86, 84, 78), 'num')
    parts.append(place(sheet('badge', .052, .013, surface('supor', save(mark, 'supor'), .31)),
                       0, -.1291, 0, .17, lay(pi/2)))
    return parts


def packing_post():
    """22 mm rear tube, matching the front legs of the original shelving desk."""
    enamel = surface('post_enamel', (39, 42, 43), .38, metal=.45)
    return [box('rear_tube', (.022, .022, 1.024), enamel, .0011, 2)]

def casio():
    """MJ-120Da. Moulded two-piece shell, inclined LCD, 35 individual keys."""
    plastic = surface('casio_body', (55, 55, 60), .44, speck=.025)
    seam = surface('casio_seam', (23, 23, 25), .55)
    black = surface('casio_black', (35, 34, 35), .37)
    red = surface('casio_clear', (197, 53, 91), .37)
    legends = surface('casio_print', jpg('casio'), .36)
    glass = surface('casio_lcd', (142, 140, 113), .22, coat=.38)
    solar = surface('casio_cell', (87, 60, 43), .21, .27)
    trim = surface('casio_trim', (197, 189, 156), .38, .25)

    def printed(name, size, mat, bevel, at, col, row, span=1):
        cap = box(name, size, mat, bevel, 2, at, faces={'top': legends})
        for loop in cap.data.uv_layers['uv'].data:
            u, v = loop.uv
            loop.uv = ((col + (.03 + .94*u)*span)/6, 1 - (row + .96 - .92*v)/7)
        return cap

    body = box('mj_upper', (.123, .140, .007), plastic, .0034, 4, (0, 0, .0055))
    # The LCD is inclined, but the underside and all the keys sit flat.
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces],
                           plane_co=(0, .020, 0), plane_no=(0, 1, 0))
    bm.to_mesh(body.data)
    bm.free()
    for v in body.data.vertices:
        v.co.z += max(0, v.co.y - .020) * .30 * min(1, (v.co.z-.0055)/.0035)
    parts = [box('mj_lower', (.122, .139, .0054), plastic, .0026, 3),
             box('mj_joint', (.120, .137, .002), seam, .0006, 1, (0, 0, .004)), body,
             box('mj_check', (.039, .012, .0006), trim, .00028, 2, (.038, .012, .0124))]
    lcd = [box('mj_bezel', (.111, .031, .0025), black, .0012, 3, (0, .017, -.001)),
           box('mj_screen', (.096, .025, .0014), glass, .00066, 2, (0, .017, .0014)),
           box('mj_solar', (.036, .012, .0013), seam, .0006, 2, (0, .041, 0)),
           printed('mj_brand', (.026, .0065, .0007), plastic, .00025, (-.039, .041, 0), 0, 6, 3),
           printed('mj_model', (.021, .005, .0007), plastic, .00025, (.039, .041, 0), 3, 6, 3)]
    for i in range(4):
        lcd.append(box('solar', (.0082, .010, .00052), solar, .0002, 1,
                       ((i-1.5)*.0084, .041, .0012)))
    parts.extend(place(lcd, 0, .020, 0, .01255, lay(math.atan(.30))))
    for row, y in enumerate((.012, .001, -.012, -.027, -.042, -.057)):
        for col in range(6):
            if row == 5 and col == 4:
                continue
            tall = row == 4 and col == 4
            d = .008 if row < 2 else .027 if tall else .012
            x = (col-2.5)*.019
            base = (x, y - .0075*tall, .01248)
            mat = red if col == 0 and row in (3, 4) else black
            parts.append(printed('key', (.0156, d, .0043), mat, .00108, base, col, row))
    return parts

def tomato():
    """A ripe tomato, with the stem recessed between five rounded shoulders."""
    skin = surface('tomato_skin', (191, 39, 22), .275, speck=.17, bump=(.0019, .00006))
    vine = surface('calyx', (56, 92, 24), .61, speck=.28)
    def lobes(v):
        a = math.atan2(v.y, v.x)
        r = 1 + .034 * math.cos(5*a) + .014 * math.sin(3*a)
        return Vector((v.x*r, v.y*r, v.z))
    parts = [lathe('tomato', [(0, .001), (.011, 0), (.024, .006), (.034, .019),
                            (.037, .034), (.033, .048), (.020, .060), (.012, .062),
                            (.005, .058), (0, .056)], skin, 40, warp=lobes, smooth=60, n=3),
             tube('stalk', [(0, 0, .056), (.001, 0, .064), (-.004, .003, .075)],
                  [.0036, .0024, .0017], vine, 9, 2)]
    for i in range(5):
        length = .026 + .004*math.sin(i*7)
        leaf = tube('sepal', [(0, 0, .059), (.009, .001, .063), (.017, .002, .063),
                              (length, -.001, .068+.008*math.sin(i*5))],
                    [.003, .0035, .0019, .00025], vine, 6, 2, flat=.28)
        parts.extend(place([leaf], a=1.257*i))
    return parts


def cucumber():
    """Mildly curved, narrow highlight along the ribs, blossom scar at the tip."""
    green = surface('cucumber_skin', (54, 105, 34), .36, speck=.27, grain=.62, bump=(.003, .00022))
    scar = surface('blossom_scar', (124, 106, 54), .55)
    def ribs(v):
        a = math.atan2(v.z-.021, v.y)
        r = 1 + .027*math.cos(a*10+v.x*6) + .014*math.sin(7*a+v.x*45)
        return Vector((v.x, v.y*r + .006*(v.x/.09)**2, .021+(v.z-.021)*r))
    body = tube('cucumber', [(-.093,0,.022), (-.090,0,.022), (-.084,0,.022),
                (-.064,0,.022), (-.02,0,.021), (.031,0,.021), (.07,0,.021),
                (.085,0,.021), (.09,0,.022), (.092,0,.023)],
                [.0025,.011,.017,.021,.0205,.0195,.018,.0125,.007,.002], green, 24, 3)
    for v in body.data.vertices:
        v.co = ribs(v.co)
    parts = [body, tube('scar', [(-.094,.006,.022), (-.092,.006,.022)], .0027, scar, 9, 0)]
    return place(parts, z=-min(v.co.z for v in body.data.vertices))


def carrot():
    """Washed carrot with trimmed greens, tapered shoulder and thin taproot."""
    peel = surface('carrot_skin', (219, 82, 16), .5, speck=.23, grain=.54, bump=(.002, .00017))
    core = surface('carrot_crown', (128, 142, 45), .64, speck=.37)
    body = tube('carrot', [(-.077,0,.020), (-.074,0,.020), (-.068,0,.020),
                 (-.052,.001,.020), (-.027,.002,.018), (.016,.003,.013),
                 (.051,.002,.008), (.068,0,.004), (.078,-.002,.002), (.092,-.001,.001)],
                [.007,.015,.019,.020,.0175,.012,.008,.004,.0014,.0005], peel, 22, 3)
    for v in body.data.vertices:
        v.co.x += .0004*math.sin(v.co.y*260 + v.co.z*210)
    # Fine transverse root scars, much less regular than rings on a lathe.
    nodes = peel.node_tree.nodes
    for node in nodes:
        if node.type == 'MAPPING':
            node.inputs['Scale'].default_value = (8, .82, .70)
    parts = [body]
    for j in (-1, 0, 1):
        parts.append(tube('top', [(-.074, j*.003, .020), (-.083, j*.0037, .021),
                     (-.095-.003*j, j*.006, .022+.003*j)], [.0027,.0022,.0019], core, 8, 2))
    return place(parts, z=-min(v.co.z for v in body.data.vertices))
