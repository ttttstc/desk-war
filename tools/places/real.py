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
