"""What stands on the desk of somebody who works in an office in China today. The prints of the cups and of the can of Red Bull are lifted off photographs (lift.py, art/CREDITS.md), the rest is drawn after the real thing."""
from props import *
ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'art')
art = lambda n: Image.open(os.path.join(ART, n))
def mark(im, n, box_, col, turn=0):
    """a mark (white on black) laid on im in one colour, inside box_ x0 y0 x1 y1"""
    m = art(n).convert('L')
    if turn: m = m.rotate(turn, expand=True)
    x0, y0, x1, y1 = box_; k = min((x1 - x0) / m.width, (y1 - y0) / m.height); m = m.resize((max(1, int(m.width * k)), max(1, int(m.height * k))), Image.LANCZOS); im.paste(col, (int((x0 + x1 - m.width) / 2), int((y0 + y1 - m.height) / 2)), m)
def fade(W, H, a, b): g = np.linspace(0, 1, H)[:, None, None]; return Image.fromarray(np.clip(np.ones((H, W, 3)) * (np.array(a) * (1 - g) + np.array(b) * g), 0, 255).astype(np.uint8))
def slant(im, xy, s, face, size, fill, k=.18, gap=0, edge=None, w=0):
    """leaning letters, with an outline if asked"""
    n = int(len(s) * (size + gap) * 1.1) + 80; h = int(size * 1.6); m = Image.new('L', (n, h), 0); text(ImageDraw.Draw(m), (n / 2, h / 2), s, face, size, 255, gap); m = m.transform((n, h), Image.AFFINE, (1, k, -k * h / 2, 0, 1, 0), Image.BICUBIC); at = (int(xy[0] - n / 2), int(xy[1] - h / 2))
    if edge: im.paste(edge, at, Image.fromarray(cv2_dilate(np.asarray(m), w)))
    im.paste(fill, at, m)
def cv2_dilate(a, w): import cv2; return cv2.dilate(a, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * w + 1,) * 2))
# ================================================================ drinks
NAVY, CREAM = (18, 38, 92), (246, 243, 236)
def luckin():
    """Luckin Coffee, the blue paper cup with the deer"""
    m = art('luckin.png').convert('L'); W, H = 2 * m.width, m.height; im = Image.new('RGB', (W, H), NAVY); d = ImageDraw.Draw(im); d.rectangle([0, 0, W, 92], fill=CREAM); d.rectangle([0, int(H * .905), W, H], fill=CREAM); [im.paste(CREAM, (x, 0), m) for x in (0, m.width)]; im = im.resize((2048, 1200), Image.LANCZOS)
    p = surface('lk', save(im, 'lk'), .52, uneven=.05); w = surface('lk_w', (246, 246, 244), .34, uneven=.05); b = surface('lk_b', (24, 60, 170), .3); r0, r1, h = .0295, .0432, .138
    wall = lathe('lk', [(0, .005), (r0 - .003, .005), (r0 - .0024, 0), (r0 - .0004, 0), (r0, .0016), (r0, .0016), (r1, h), (r1, h)], p, 96, (.001, h)); lid = lathe('lk_l', [(r1 - .001, h - .0035), (r1 + .0022, h - .004), (r1 + .0028, h - .003), (r1 + .0024, h + .0045), (r1 + .0008, h + .0055), (r1 - .0012, h + .007), (r1 - .0022, h + .0185), (r1 - .0034, h + .0205), (r1 - .006, h + .0206), (r1 - .0075, h + .0186), (0, h + .0182)], w, 96)
    tab = sheet('lk_t', .021, .0115, w, (0, 0, 0), 6, 4, lambda v: Vector((v.x * .9, v.y, .0009 + .10 * (v.x + .01) ** 2 * 10)), .0008); stick = [tube('lk_s', [(0, 0, -.004), (0, 0, .012)], .0022, b, 12, 0), ball('lk_sb', .0046, b, (0, 0, .015), (1, .55, 1.15))]; return [wall, lid, place(tab, 0, -r1 + .017, pi / 2, h + .0184)] + place(stick, .012, .024, .4, h + .0184)
def iced(fill=((214, 178, 134), (74, 38, 20)), side=1):
    """Luckin Coffee over ice, the clear cup with the white mark and a paper straw"""
    W, H = 2048, 1200; a = arr(fade(W, H, fill[0], fill[1])); sw = noise(W, H, 210, 4, 4) - .5; g = np.clip(np.linspace(-.35, 1.35, H)[:, None] + sw * 1.3, 0, 1); g = g * g * (3 - 2 * g); a = np.array(fill[0]) * (1 - g[..., None]) + np.array(fill[1]) * g[..., None]; im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im, 'RGBA'); r = random.Random(4)
    for _ in range(15): x, y, q, t = r.random() * W, r.uniform(.03, .40) * H, r.uniform(75, 130), r.random(); P = [(x + q * math.cos(t + k * pi / 2) * r.uniform(.85, 1.1), y + q * .82 * math.sin(t + k * pi / 2)) for k in range(4)]; d.polygon(P, fill=(246, 226, 196, 58)); d.line(P + P[:1], fill=(255, 244, 224, 100), width=7)
    [mark(im, 'iced.png', (x - 235, 340, x + 235, 960), (250, 250, 248)) for x in (512, 1536)]; p = surface('ic', save(im, 'ic'), .1, uneven=.03); c = surface('ic_c', (226, 228, 226), .08, uneven=.03); w = surface('ic_s', (246, 245, 240), .55); r0, r1, h = .0305, .0455, .132
    lid = lathe('ic_l', [(r1 - .001, h - .002), (r1 + .0024, h - .002), (r1 + .003, h - .001), (r1 + .003, h + .003), (r1 + .001, h + .0045), (r1 - .003, h + .0048), (r1 - .004, h + .0085), (r1 - .0055, h + .0095), (r1 - .008, h + .0088), (r1 - .012, h + .0066), (.006, h + .0066), (.004, h + .0072), (0, h + .0072)], c, 96)
    rib = lambda v: Vector((v.x, v.y, v.z)); return [lathe('ic', [(0, .003), (r0 - .004, .003), (r0 - .0024, 0), (r0 - .0004, .0004), (r0, .003), (r0 + .0016, .0165), (r0 + .0022, .0175), (r1 - .0012, h - .014), (r1, h - .013), (r1, h), (r1, h)], p, 96, (.0, h)), lid, tube('ic_t', [(.003, 0, h - .004), (.012, .006, h + .072)], .0042, w, 20, 0)]
def tin(name, im, rough=.22, R=.033, h=.122, metal=.3, neck=.0065, belt=None):
    """a drinks can with im round it"""
    m = surface('tin_' + name, save(im, 'tin_' + name), rough, metal, uneven=.05); s = steel('can_top', (206, 208, 210), .3, .5); b = R - neck; tab = [tube('tab', [(.009 * math.cos(a) * 1.35 - .002, .0078 * math.sin(a), 0) for a in np.linspace(0, 2 * pi, 28, endpoint=False)], .0011, s, 8, 0, closed=True), lathe('rivet', [(.0026, -.001), (.0024, .0009), (0, .0012)], s, 18), tube('tabbar', [(-.002, -.0075, 0), (-.002, .0075, 0)], .0011, s, 8, 0)]; place(tab, 0, 0, .4, h - .0022)
    side = [(R, .011), (R, .011)] + (belt or []) + [(R, h - .018), (R, h - .018)]; return [lathe('can_b', [(0, .006), (b - .006, .003), (b, 0), (b + .0014, .0006), (R - .0014, .0075)] + side, m, 88, (0, h - .012)), lathe('can_n', [(R, h - .018), (R - .0004, h - .0155), (b + .001, h - .004), (b, h - .0035)], m, 88, (0, h - .003)), lathe('can_t', [(b, h - .0035), (b + .0014, h - .003), (b + .0016, h - .001), (b + .0004, h), (b - .001, h - .001), (b - .002, h - .0045), (b - .004, h - .005), (0, h - .0042)], s, 72)] + tab
def coke(zero=False):
    """Coca-Cola, the 330 ml can as sold in China"""
    W, H = 2048, 1150; red = (206, 10, 26); base = (22, 20, 22) if zero else red; ink_ = red if zero else (252, 250, 248); im = Image.new('RGB', (W, H), base); d = ImageDraw.Draw(im)
    for x in (512, 1536):
        mark(im, 'coke.png', (x - 200, 50, x + 200, 1040), ink_, 90); q = Image.new('RGB', (900, 300), base); slant(q, (450, 130), '可口可乐', 'fun', 178, ink_, .05); 
        if zero: slant(q, (450, 262), '零度 无糖', 'hei', 60, (240, 240, 240), .1, 8)
        q = q.rotate(90, expand=True).resize((230, 690), Image.LANCZOS); im.paste(q, (x + 185, 210))
    text(d, (1024, 420), '净含量', 'hei', 34, ink_, 4); text(d, (1024, 480), '330 毫升', 'hei', 44, ink_, 2); [d.line([970, 560 + i * 26, 1080, 560 + i * 26], fill=ink_, width=6) for i in range(9)]; r = random.Random(2); x = 40; d.rectangle([20, 380, 190, 720], fill=(250, 250, 250))
    while x < 170: s = r.choice((3, 5, 8)); d.rectangle([x, 400, x + s, 690], fill=(10, 10, 10)); x += s + r.choice((4, 6, 9))
    return tin('coke%d' % zero, im)
def redbull():
    """Red Bull in the gold can of the Chinese market"""
    a, b = (art(n).convert('RGB').crop((40, 0, 1120, 1140)).resize((1024, 1000), Image.LANCZOS) for n in ('redbull_a.png', 'redbull_b.png')); W, H = 2048, 1310; im = Image.new('RGB', (W, H), (206, 172, 26)); im.paste(a, (0, 236)); im.paste(b, (1024, 236)); A = arr(im); e = 70
    for x in (0, 1024): # the seams
        k = np.linspace(0, 1, 2 * e)[None, :, None]; ids = np.arange(x - e, x + e) % W; l, r = A[:, [(x - e - 1) % W]], A[:, [(x + e) % W]]; A[:, ids] = l * (1 - k) + r * k
    m = surface('rb', save(A, 'rb'), .2, .35, uneven=.05); s = steel('can_top', (206, 208, 210), .3, .5); R, h = .0315, .092; b_ = R - .0035; wave = [(R - .0016 + .0012 * math.cos(i * pi), h - .0165 + i * .0026) for i in range(6)]
    return [lathe('rb_f', [(0, .004), (R - .004, .002), (R - .003, 0), (R - .0006, .0004), (R - .0002, .003), (R - .0016, .0045), (R - .0012, .006)], s, 72), lathe('rb', [(R - .0012, .006), (R, .0085), (R, .0085)] + [(R, h - .018)] + wave + [(R - .0024, h - .0022)], m, 96, (.006, h - .0022)), lathe('rb_t', [(R - .0024, h - .0022), (R - .001, h - .002), (R - .0008, h - .0004), (R - .002, h), (R - .0034, h - .0008), (R - .004, h - .004), (0, h - .0036)], s, 72)] + place([tube('tab', [(.009 * math.cos(a) * 1.35 - .002, .0078 * math.sin(a), 0) for a in np.linspace(0, 2 * pi, 28, endpoint=False)], .0011, s, 8, 0, closed=True), lathe('rivet', [(.0026, -.001), (.0024, .0009), (0, .0012)], s, 18)], 0, 0, 2.2, h - .0022)
def nongfu():
    """Nongfu Spring, red cap"""
    W, H = 2048, 620; red = (196, 22, 34); im = Image.new('RGB', (W, H), red); d = ImageDraw.Draw(im)
    for x in (512, 1536):
        d.rectangle([x - 512, 0, x + 512, 250], fill=(252, 252, 252)); d.polygon([(x - 150, 236), (x, 26), (x + 150, 236)], fill=(16, 96, 62)); d.polygon([(x, 26), (x - 48, 94), (x - 12, 120), (x + 8, 90), (x + 34, 112), (x + 50, 96)], fill=(250, 250, 250)); [d.line([x - 200 + k * 10, 236, x + 200 - k * 10, 236 + k * 12], fill=(60, 140, 190), width=7) for k in range(1)]; text(d, (x, 372), '农夫山泉', 'kai', 190, (255, 255, 255), 4); text(d, (x, 372), '农夫山泉', 'songl', 1, red); text(d, (x, 492), 'NONGFU SPRING', 'num', 62, (255, 255, 255), 8); text(d, (x, 572), '饮用天然水 550ml', 'hei', 40, (255, 236, 220), 2)
    x = 960; r = random.Random(1)
    while x < 1090: s = r.choice((3, 5, 8)); d.rectangle([x, 280, x + s, 560], fill=(255, 255, 255)); x += s + r.choice((4, 6, 9))
    b = surface('nf', (186, 206, 212), .05, uneven=.03, speck=.05); l = surface('nf_l', save(im, 'nf_l'), .3); c = surface('nf_c', (206, 24, 34), .4); r = .0325; rib = [(r - .0013 * (1 + math.cos(i * pi)), .022 + i * .0056) for i in range(11)]; k = lambda n, e: lambda v: (lambda a: Vector((v.x * (1 + e * math.cos(n * a)), v.y * (1 + e * math.cos(n * a)), v.z)))(math.atan2(v.y, v.x))
    return [lathe('nf', [(0, .004), (.016, .003), (.022, 0), (.028, .002), (r, .012)] + rib + [(r, .086), (r, .087), (r, .137), (r - .0015, .142), (r - .001, .150), (r - .0035, .160), (.0235, .180), (.0155, .196), (.0132, .203)], b, 72, warp=k(6, .006)), lathe('nf_l', [(r + .0005, .088), (r + .0005, .088), (r + .0005, .136), (r + .0005, .136)], l, 72, (.088, .136)), lathe('nf_r', [(.0132, .2), (.0165, .2005), (.0165, .2025), (.0135, .203)], b, 40), lathe('nf_c', [(.0146, .2035), (.0149, .2045), (.0149, .2045), (.0149, .2165), (.0139, .2182), (0, .2184)], c, 48, warp=k(30, .018))]
# ================================================================ food
def kangshifu(t='红烧牛肉面'):
    """Master Kong instant noodles"""
    W, H = 2048, 700; col, hi = {'红烧牛肉面': ((176, 18, 24), (232, 92, 30)), '老坛酸菜牛肉面': ((92, 40, 120), (150, 190, 60)), '香辣牛肉面': ((206, 24, 18), (240, 60, 30))}[t]; im = fade(W, H, col, tuple(int(v * .72) for v in col)); d = ImageDraw.Draw(im); g = (248, 206, 92)
    for x in (512, 1536):
        d.ellipse([x - 40, 270, x + 480, 720], fill=hi); d.ellipse([x - 20, 290, x + 460, 700], fill=(250, 232, 190)); food(d, x + 215, 500, 190, 'noodle'); slant(im, (x - 300, 108), '康师傅', 'fun', 112, (255, 255, 255), .0, 2, (20, 40, 120), 9); slant(im, (x - 60, 235), t, 'fun', 176 if len(t) < 6 else 128, (255, 250, 232), .08, 0, (70, 4, 4), 11); text(d, (x - 290, 420), '就是这个味', 'kai', 74, g, 4); d.rounded_rectangle([x - 420, 500, x - 160, 566], 30, fill=g); text(d, (x - 290, 533), '面饼 85 克', 'hei', 40, (110, 10, 12))
    d.rectangle([0, 0, W, 30], fill=g); d.rectangle([0, 664, W, H], fill=g); m = surface('ks', save(im, 'ks'), .4); L_ = Image.new('RGB', (1000, 1000), (252, 246, 232)); q = ImageDraw.Draw(L_); q.ellipse([10, 10, 990, 990], fill=col); q.ellipse([40, 40, 960, 960], outline=g, width=12); q.ellipse([150, 390, 850, 940], fill=hi); q.ellipse([175, 415, 825, 915], fill=(250, 232, 190)); food(q, 500, 680, 250, 'noodle'); slant(L_, (500, 150), '康师傅', 'fun', 124, (255, 255, 255), 0, 2, (20, 40, 120), 10); slant(L_, (500, 305), t, 'fun', 158 if len(t) < 6 else 118, (255, 250, 232), .08, 0, (70, 4, 4), 12)
    top = surface('ks_t', save(L_, 'ks_t'), .34); w = surface('ks_w', (244, 242, 236), .5); r0, r1, h = .049, .073, .106; fk = surface('ks_f', (246, 246, 244), .3); o = [lathe('ks', [(0, .005), (r0 - .005, .005), (r0 - .004, 0), (r0 - .001, 0), (r0, .002), (r0, .002), (r1 - .002, h), (r1 - .002, h)], m, 96, (.002, h)), lathe('ks_r', [(r1 - .002, h - .001), (r1 + .0012, h + .0004), (r1 + .0012, h + .003), (r1 - .001, h + .0036), (r1 - .0012, h + .0036)], w, 96), lathe('ks_l', [(0, h + .0042), (r1 * .6, h + .0040), (r1 + .0006, h + .0036)][::-1], top, 96, 'top'), sheet('ks_tab', .024, .02, top, (0, -r1 - .006, h + .0032), 4, 4, lambda v: Vector((v.x, v.y, -.0012 - 6 * max(0, -v.y) ** 2 * 5)))]
    return o
def crisps(kind='原味'):
    """Lay's, as sold in China"""
    col, dark = {'原味': ((250, 200, 24), (222, 150, 8)), '黄瓜味': ((96, 178, 72), (36, 120, 52)), '番茄味': ((222, 44, 34), (150, 12, 16))}[kind]; W, H = 1100, 1500; im = fade(W, H, tuple(min(255, int(v * 1.08)) for v in col), dark); d = ImageDraw.Draw(im); d.ellipse([110, 700, 990, 1330], fill=tuple(int(v * .82) for v in col)); food(d, 550, 1030, 330, 'chips'); d.ellipse([240, 150, 860, 700], fill=(255, 226, 70)); d.ellipse([275, 180, 825, 670], fill=(252, 196, 20)); P = [(120, 330), (330, 300), (560, 322), (800, 300), (985, 330), (960, 560), (780, 535), (550, 556), (320, 535), (150, 566)]; d.polygon([(x + 8, y + 12) for x, y in P], fill=(150, 10, 14)); d.polygon(P, fill=(214, 20, 28)); slant(im, (550, 428), "乐事", 'fun', 232, (255, 255, 255), .1, 4); slant(im, (550, 612), "Lay's", 'num', 100, (214, 20, 28), .22); d.rounded_rectangle([330, 1310, 770, 1406], 46, fill=(255, 255, 255)); text(d, (550, 1358), kind + '薯片', 'hei', 66, dark if kind != '原味' else (190, 110, 0), 4); text(d, (930, 1420), '70 克', 'hei', 36, (255, 255, 255)); SNACKS['lays' + kind] = im; return packet('lays' + kind, im, .15, .205, .05)
def latiao():
    """Weilong, the clear packet with a lot of red"""
    W, H = 1100, 1500; im = fade(W, H, (226, 40, 24), (166, 12, 10)); d = ImageDraw.Draw(im); d.rectangle([0, 0, W, 440], fill=(250, 214, 60)); slant(im, (550, 190), '卫龙', 'fun', 260, (210, 20, 18), 0, 10, (255, 255, 255), 14); text(d, (550, 372), 'WEILONG', 'num', 74, (160, 10, 10), 24); food(d, 550, 940, 470, 'strip'); food(d, 520, 1000, 430, 'strip'); slant(im, (550, 580), '大面筋', 'fun', 214, (255, 248, 226), .08, 4, (110, 6, 6), 12); d.rectangle([0, 1320, W, 1420], fill=(250, 214, 60)); text(d, (550, 1370), '调味面制品 香辣味 106 克', 'hei', 52, (150, 10, 8), 2); return packet('weilong', im, .14, .19, .026)
def packet(name, im, w, d, h):
    """a filled bag with this picture: the shape is that of bag()"""
    import props; key = 'x_' + name; props.SNACKS[key] = ('', '', (30 + len(name) * 7 % 90, 90, 40), (0, 0, 0), 'none'); old = props.save; g = ImageDraw.Draw(im); [[g.line([0, y0 + k * 9, im.width, y0 + k * 9], fill=(255, 255, 255) if k % 2 else (190, 190, 190), width=3) for k in range(0, 9, 2)] for y0 in (6, im.height - 84)]
    props.save = lambda a, n: old(im, n)
    try: return props.bag(key, w, d, h)
    finally: props.save = old
def laoganma():
    """Lao Gan Ma: the red label; no portrait on it"""
    W, H = 1500, 420; im = Image.new('RGB', (W, H), (200, 22, 24)); d = ImageDraw.Draw(im)
    for x in (375, 1125): d.rectangle([x - 350, 24, x + 350, 396], outline=(250, 210, 90), width=6); d.ellipse([x - 120, 40, x + 120, 200], fill=(252, 236, 196)); text(d, (x, 120), '辣', 'fun', 118, (190, 16, 16)); text(d, (x - 232, 210), '老干妈', 'song', 104, (255, 244, 214), 6, True); text(d, (x + 60, 270), '风味豆豉', 'hei', 82, (255, 230, 120), 4); text(d, (x + 60, 350), '油制辣椒', 'hei', 60, (255, 255, 255), 6)
    o = jar('老干妈'); o[1].data.materials[0] = surface('lg_l', save(im, 'lg_l'), .34); o[2].data.materials[0] = surface('lg_c', (196, 20, 22), .3, .2); return o
def haitian(): return relabel(bottle('酱油', '金标生抽', (206, 28, 26)), '海天', '金标生抽', 'SOY SAUCE', (206, 24, 26), (252, 226, 140))
def hengshun(): return relabel(bottle('香醋', '三年陈酿', (150, 98, 30), (26, 12, 10), (214, 168, 60)), '恒顺', '镇江香醋', 'SINCE 1840', (236, 196, 60), (120, 20, 16))
def relabel(o, brand, t, en, col, fg):
    W, H = 1200, 700; im = Image.new('RGB', (W, H), col); d = ImageDraw.Draw(im)
    for x in (300, 900): d.ellipse([x - 170, 24, x + 170, 290], fill=fg); text(d, (x, 158), brand, 'fun', 150, col); text(d, (x, 400), t, 'song', 128, fg, 4); text(d, (x, 520), en, 'num', 50, fg, 6); d.rectangle([x - 240, 578, x + 240, 584], fill=fg); text(d, (x, 636), '净含量 500 毫升', 'hei', 44, fg, 2)
    o[1].data.materials[0] = surface('lb_' + brand, save(im, 'lb_' + brand), .34); return o
def telunsu():
    """a small carton of milk"""
    W, H = 560, 1300; im = Image.new('RGB', (W, H), (250, 250, 250)); d = ImageDraw.Draw(im); d.rectangle([0, 0, W, 300], fill=(28, 52, 128)); text(d, (W / 2, 130), '特仑苏', 'song', 128, (255, 255, 255), 8); text(d, (W / 2, 236), 'Deluxe', 'songl', 60, (206, 214, 236), 6); text(d, (W / 2, 420), '纯牛奶', 'hei', 96, (28, 52, 128), 8); d.ellipse([80, 620, 480, 1130], fill=(236, 240, 248)); P = [(280 + 150 * math.sin(t) ** 3 * (1 + .2 * math.cos(t)), 860 + 210 * math.cos(t)) for t in np.linspace(0, 6.28, 60)]; d.polygon(P, fill=(255, 255, 255), outline=(190, 204, 232)); d.rectangle([0, 1200, W, H], fill=(186, 158, 96)); text(d, (W / 2, 1250), '3.6g 优质乳蛋白 250ml', 'hei', 34, (255, 255, 255))
    f = surface('tl', save(im, 'tl'), .3); s = surface('tl_s', (244, 245, 247), .32); st = surface('tl_t', (250, 250, 250), .35); return [box('tl', (.053, .038, .135), s, .001, 2, faces={'front': f, 'back': f}), tube('tl_t', [(.012, -.0002, .1354), (.014, 0, .168), (.03, 0, .182)], .0022, st, 14, 3)]
# ================================================================ books
def poly(d, w, h, seed, cols, y0): r = random.Random(seed); [d.polygon([(x, y), (x + 200, y + r.uniform(-60, 60)), (x + r.uniform(0, 200), y + 200)], fill=r.choice(cols)) for x in range(-100, w, 110) for y in range(int(y0), h, 110)]
def refactoring(d, im, w, h):
    # a bridge in the mist over still water
    a = arr(im); y = np.linspace(0, 1, h)[:, None]; n = noise(w, h, 260, 3, 5); sky = np.array((214, 226, 230)) * (1 - y[..., None]) + np.array((150, 178, 186)) * y[..., None]; a = np.where(y[..., None] > .40, sky * (.86 + .3 * n[..., None]), a); im.paste(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))); d = ImageDraw.Draw(im, 'RGBA'); yb = int(h * .66)
    for k, c in ((.05, (112, 142, 146, 150)), (.10, (76, 108, 110, 190))): x = np.arange(0, w + 20, 20); q = noise(len(x), 1, 14, int(k * 100), 3)[0]; d.polygon([(0, yb)] + [(a_, yb - h * k - 120 * (b - .5) * 2) for a_, b in zip(x, q)] + [(w, yb)], fill=c)
    st = (92, 84, 74, 255); d.rectangle([0, yb - 96, w, yb - 62], fill=st); d.rectangle([0, yb - 108, w, yb - 98], fill=(130, 120, 104, 255))
    for i in range(4):
        x0 = -60 + i * 270; d.rectangle([x0, yb - 64, x0 + 60, yb + 34], fill=st); P = [(x0 + 60 + 105 - 105 * math.cos(t), yb + 10 - 74 * math.sin(t)) for t in np.linspace(0, pi, 30)]; d.polygon([(x0 + 60, yb - 64)] + P + [(x0 + 270, yb - 64)], fill=st); d.polygon([(px, 2 * yb + 44 - py) for px, py in P], fill=(206, 220, 222, 60))
    d.rectangle([0, yb + 34, w, h], fill=(96, 128, 136, 120)); [d.line([0, yb + 40 + i * 14, w, yb + 40 + i * 14], fill=(230, 240, 242, 20 + (i * 37) % 50), width=3) for i in range(30)]
    text(d, (w / 2, 210), '重构', 'song', 260, (24, 60, 84), 40); text(d, (w / 2, 392), '改善既有代码的设计', 'hei', 76, (24, 60, 84), 6); text(d, (w - 210, 470), '（第2版）', 'hei', 46, (206, 74, 30)); text(d, (w / 2, 60), 'Refactoring: Improving the Design of Existing Code', 'num', 33, (90, 110, 120)); text(d, (74, 520), '[美] 马丁·福勒 著   熊节 林从羽 译', 'hei', 34, (50, 64, 72), anchor='s'); text(d, (w / 2, h - 60), '人民邮电出版社', 'hei', 40, (250, 252, 252), 8)
def patterns(d, im, w, h):
    # a flock that is its own ground
    d.rectangle([0, 0, w, h], fill=(22, 40, 96)); s = 132; up = [(0, 0), (66, -30), (132, 0), (104, 34), (66, 22), (28, 34)]
    for j in range(8):
        for i in range(-1, 8): x, y = i * s + (j % 2) * 66, 640 + j * 62; k = j / 7; d.polygon([(x + a, y + b) for a, b in up], fill=tuple(int(p * (1 - k) + q * k) for p, q in zip((240, 196, 70), (236, 240, 246)))); d.ellipse([x + 58, y - 4, x + 68, y + 6], fill=(22, 40, 96))
    d.rectangle([0, 0, w, 560], fill=(236, 238, 242)); d.rectangle([0, 552, w, 566], fill=(214, 60, 40)); text(d, (w / 2, 205), '设计模式', 'song', 186, (22, 40, 96), 14); text(d, (w / 2, 358), '可复用面向对象软件的基础', 'hei', 60, (22, 40, 96), 6); text(d, (w / 2, 66), 'Design Patterns: Elements of Reusable Object-Oriented Software', 'num', 27, (90, 96, 120)); text(d, (w / 2, 450), 'Erich Gamma  Richard Helm  Ralph Johnson  John Vlissides 著', 'hei', 28, (60, 66, 90)); text(d, (w / 2, 508), '李英军 马晓星 蔡敏 刘建中 等译', 'hei', 28, (60, 66, 90)); text(d, (w / 2, h - 56), '机械工业出版社', 'hei', 40, (236, 238, 242), 8)
def clean(d, im, w, h):
    n = noise(w, h, 300, 6, 5); y, x = np.mgrid[:h, :w]; g = np.exp(-(((x - w * .5) * .9 + (y - h * .62) * .35) / 330) ** 2 - (((y - h * .62) - (x - w * .5) * .22) / 60) ** 2) * (.6 + n); a = np.array((12, 14, 26)) + g[..., None] * np.array((250, 196, 150)) + (n[..., None] > .62) * np.array((10, 14, 40)); st = np.random.default_rng(3).random((h, w)) > .9988; a[st] = 235; im.paste(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))); d = ImageDraw.Draw(im); text(d, (w / 2, 220), '代码整洁之道', 'hei', 130, (255, 255, 255), 6); text(d, (w / 2, 350), 'Clean Code', 'num', 92, (246, 190, 60), 6); text(d, (w / 2, 450), '[美] Robert C. Martin 著   韩磊 译', 'hei', 36, (210, 214, 224)); text(d, (w / 2, h - 60), '人民邮电出版社', 'hei', 40, (230, 232, 240), 8)
def csapp(d, im, w, h):
    # the memory mountain
    d.rectangle([0, 0, w, h], fill=(20, 22, 26)); N = 15; H = lambda i, j: 60 + 300 * (1 / (1 + math.exp((i - 5) * 1.3)) * .55 + 1 / (1 + math.exp((i - 10) * 1.5)) * .45) * (.35 + .65 * math.exp(-j * .2)); P = lambda i, j, z: (w * .5 + (i - j) * 29, h * .86 + (i + j) * 12 - 180 - z)
    for s in range(2 * N - 1):
        for i in range(N):
            j = s - i
            if 0 <= j < N: z = [H(a, b) for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))]; k = min(1, sum(z) / 4 / 340); c = [(40, 60, 200), (30, 170, 200), (70, 200, 90), (244, 210, 50), (226, 50, 40)]; q = k * 3.99; a, b = c[int(q)], c[min(4, int(q) + 1)]; f = q - int(q); d.polygon([P(i, j, z[0]), P(i + 1, j, z[1]), P(i + 1, j + 1, z[2]), P(i, j + 1, z[3])], fill=tuple(int(u * (1 - f) + v * f) for u, v in zip(a, b)), outline=(16, 18, 22))
    text(d, (w / 2, 180), '深入理解', 'hei', 150, (255, 255, 255), 14); text(d, (w / 2, 330), '计算机系统', 'hei', 130, (255, 255, 255), 10); text(d, (w / 2, 430), '（原书第3版）', 'hei', 48, (240, 180, 60)); text(d, (w / 2, 500), "Computer Systems: A Programmer's Perspective", 'num', 34, (180, 186, 196)); text(d, (w / 2, 560), 'Randal E. Bryant  David R. O\'Hallaron 著', 'hei', 30, (180, 186, 196)); text(d, (w / 2, h - 60), '机械工业出版社', 'hei', 40, (230, 232, 236), 8)
def exam(d, im, w, h):
    d.rectangle([0, 0, w, h], fill=(112, 36, 128)); d.rectangle([0, h * .60, w, h], fill=(250, 206, 40)); text(d, (190, 250), '5', 'num', 420, (255, 230, 60)); text(d, (560, 250), '年高考', 'hei', 178, (255, 255, 255)); text(d, (190, 580), '3', 'num', 420, (255, 230, 60)); text(d, (560, 580), '年模拟', 'hei', 178, (255, 255, 255)); text(d, (w / 2, h * .72), '高中数学', 'hei', 160, (112, 36, 128), 16); text(d, (w / 2, h * .84), '必修 第一册', 'hei', 70, (112, 36, 128), 6); text(d, (w / 2, h - 60), '曲一线 科学备考', 'hei', 46, (112, 36, 128), 8)
def civil(d, im, w, h): d.rectangle([0, 0, w, h], fill=(198, 20, 30)); d.rectangle([60, 60, w - 60, h - 60], outline=(250, 220, 140), width=8); text(d, (w / 2, 260), '国家公务员录用考试', 'hei', 78, (255, 236, 180), 4); text(d, (w / 2, 480), '行测 5000 题', 'hei', 130, (255, 255, 255), 2); text(d, (w / 2, 640), '判断推理', 'song', 120, (255, 230, 120), 20); text(d, (w / 2, 900), '2027 版', 'num', 150, (255, 255, 255)); text(d, (w / 2, h - 130), '上岸必刷', 'fun', 90, (255, 230, 120), 20)
WORKS = {'refactoring': ('重构  改善既有代码的设计（第2版）', (238, 241, 241), (24, 60, 84), refactoring, 'hei'), 'patterns': ('设计模式  可复用面向对象软件的基础', (22, 40, 96), (246, 246, 248), patterns, 'song'), 'clean': ('代码整洁之道', (14, 16, 28), (250, 250, 250), clean, 'hei'), 'csapp': ('深入理解计算机系统（原书第3版）', (20, 22, 26), (250, 250, 250), csapp, 'hei'), 'exam': ('5年高考3年模拟  高中数学', (112, 36, 128), (255, 230, 60), exam, 'hei'), 'civil': ('行测 5000 题  判断推理', (198, 20, 30), (255, 240, 190), civil, 'hei')}
def work(key, w=.185, d=.235, h=.026):
    """a paperback that lies, its back to -x"""
    t, col, fg, fn, face = WORKS[key]; W, H = 900, 1260; im = Image.new('RGB', (W, H), col); fn(ImageDraw.Draw(im), im, W, H); c = surface('wk_' + key, save(worn(ink(im, 3, .04), 3, .3, .012, (214, 210, 204)), 'wk_' + key), .3, uneven=.08); sw = max(120, int(h * 5400)); s = Image.new('RGB', (sw, H), col); q = ImageDraw.Draw(s); z = min(sw * .62, 96); text(q, (sw / 2, H * .43), t.replace('  ', ' '), face, int(min(z, H * .74 / len(t))), fg, 2, True); q.rectangle([sw * .3, H * .91, sw * .7, H * .91 + sw * .3], outline=fg, width=4); sp = surface('wks_' + key, save(ink(s, 4, .06), 'wks_' + key), .3); e = edges('pages_w', (240, 239, 234)); b = surface('wkb_' + key, col, .35); t_ = .0005
    return [box('wk_p', (w - .001, d - .001, h - 2 * t_), e, .0004, 1, (.0004, 0, t_)), box('wk_f', (w, d, t_), c, .0002, 1, (0, 0, h - t_), crown=.0006), box('wk_r', (w, d, t_), b, .0002, 1), box('wk_s', (.0009, d, h), b, .0004, 1, (-w / 2, 0, 0), faces={'left': turned(sp)})]
def turned(m):
    """the back of a lying book: its title runs along it"""
    n = m.name + '_t'
    if n in bpy.data.materials: return bpy.data.materials[n]
    q = m.copy(); q.name = n
    for x in q.node_tree.nodes:
        if x.type == 'TEX_IMAGE' and 'paint' in (x.image.filepath or '') or x.type == 'TEX_IMAGE' and x.image and 'wks' in x.image.name:
            L = q.node_tree.links; mp = q.node_tree.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, 0, -pi / 2); mp.inputs['Location'].default_value = (0, 1, 0); src = x.inputs[0].links[0].from_socket if x.inputs[0].links else None
            if src is None: src = q.node_tree.nodes.new('ShaderNodeUVMap').outputs[0]
            L.new(src, mp.inputs[0]); L.new(mp.outputs[0], x.inputs[0])
    return q
def works(list_, seed=5):
    r = random.Random(seed); o = []; z = 0
    for k, w, d, h in list_: o += place(work(k, w, d, h), r.uniform(-.007, .007), r.uniform(-.007, .007), r.uniform(-.12, .12), z); z += h + .0006
    return o
# ================================================================ the working day
def cable(pts, plug=True, col=(246, 246, 245)):
    """a white lead lying on the table along pts (x, y); a plug at its end"""
    m = surface('cb', col, .42, uneven=.04); s = steel('cb_s', (200, 200, 202), .25); P = [(x, y, .0019) for x, y in pts]; o = [tube('cb', P, .0017, m, 12, 10)]; a, b = pts[-2], pts[-1]
    if plug: t = math.atan2(b[1] - a[1], b[0] - a[0]); o += place([box('cb_h', (.0205, .0105, .0062), m, .0022, 4, (.0095, 0, -.0011)), box('cb_p', (.0068, .0083, .0026), s, .0011, 3, (.0232, 0, .0008)), tube('cb_n', [(-.009, 0, .0019), (.0005, 0, .0019)], [.0019, .0029], m, 14, 0)], b[0], b[1], t)
    return o
def charger():
    """a small white charging block, 65 W"""
    im = Image.new('RGB', (600, 600), (247, 247, 246)); d = ImageDraw.Draw(im); text(d, (300, 260), '65W', 'num', 170, (176, 178, 180)); text(d, (300, 400), 'GaN', 'num', 80, (190, 192, 194), 8); m = surface('cg', (247, 247, 246), .3, uneven=.04); f = surface('cg_f', save(im, 'cg_f'), .3); k = surface('cg_k', (40, 42, 44), .5); s = steel(); return [box('cg', (.041, .052, .03), m, .0052, 6, faces={'top': f}), box('cg_u', (.0088, .001, .0032), k, .0011, 2, (0, -.026, .0135))] + [box('cg_p', (.0015, .016, .0064), s, .0004, 1, (q * .0064, .0335, .0118)) for q in (1, -1)]
def notebook():
    """a wire-bound notebook, open at today's list, with a gel pen"""
    W, H = 1040, 1460; a = paper(W, H, (250, 249, 243), 4, 4, 2); im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im); [d.line([50, y, W - 40, y], fill=(186, 204, 220), width=3) for y in range(250, H - 40, 88)]; b = (34, 44, 92); text(d, (90, 170), '周一', 'kai', 118, b, 4, anchor='s'); text(d, (640, 176), '12/29', 'num', 66, (150, 158, 168), 4, anchor='s')
    for i, (t, ok) in enumerate((('9:30 站会', 1), ('改需求（第 7 版）', 1), ('回老板邮件', 1), ('修线上 bug', 0), ('写周报！！', 0), ('取快递 8-3-2016', 0), ('下班打一局', 0))):
        y = 305 + i * 88 * 1.0 + 0; y = 250 + (i + 1) * 88 - 30; d.rectangle([92, y - 26, 140, y + 22], outline=b, width=5)
        if ok: d.line([98, y - 4, 114, y + 16, 150, y - 38], fill=(206, 44, 36), width=9)
        text(d, (176, y), t, 'kai', 70, b if t[0] != '下' else (206, 44, 36), 2, anchor='s')
        if ok: d.line([170, y + 2, 176 + len(t) * 62, y - 4], fill=(70, 78, 110), width=4)
    d.arc([500, 1010, 900, 1330], 20, 340, fill=b, width=6); text(d, (700, 1170), '别慌', 'kai', 110, b, 6); g = surface('nb_p', save(im, 'nb_p'), .9); e = edges('pages_w', (240, 239, 234)); c = surface('nb_c', (30, 32, 36), .6, bump=(.001, .00006)); s = steel('nb_s', (60, 62, 66), .35); w, h = .148, .21
    o = [box('nb_c', (w + .004, h + .004, .0014), c, .0005, 1), box('nb_b', (w, h, .0072), e, .0005, 1, (0, 0, .0014)), sheet('nb_t', w, h, g, (0, 0, .0087), 14, 14, lambda v: Vector((v.x, v.y, .0002 + 5 * max(0, v.x - .03 - .2 * max(0, v.y + .05)) ** 2 * .6)))]; o += [tube('nb_w', [(-w / 2 + .0045 + .0062 * math.cos(t), y, .0052 + .0068 * math.sin(t)) for t in np.linspace(-.6, 3.9, 11)], .00055, s, 6, 1) for y in np.linspace(-h / 2 + .012, h / 2 - .012, 24)]; return o + [place(pen(), .034, -.05, -.62, .0102)]
def badge():
    """the pass everybody hangs round the neck, with its strap"""
    W, H = 640, 960; im = fade(W, H, (250, 251, 252), (236, 240, 244)); d = ImageDraw.Draw(im); d.rectangle([0, 0, W, 210], fill=(22, 92, 230)); text(d, (W / 2, 92), '工作证', 'hei', 96, (255, 255, 255), 16); text(d, (W / 2, 172), 'STAFF PASS', 'num', 36, (200, 220, 255), 10); d.rounded_rectangle([190, 260, 450, 590], 14, fill=(150, 190, 232)); d.ellipse([260, 310, 380, 450], fill=(246, 214, 186)); d.pieslice([254, 292, 386, 430], 180, 360, fill=(36, 32, 34)); d.pieslice([214, 450, 426, 720], 180, 360, fill=(48, 54, 68)); d.rectangle([190, 590, 450, 730], fill=(243, 246, 249)); text(d, (W / 2, 670), '打工人', 'hei', 90, (30, 34, 40), 12); text(d, (W / 2, 760), '桌面作战部', 'hei', 48, (90, 98, 110), 4); text(d, (W / 2, 860), 'NO. 00996', 'num', 56, (22, 92, 230), 6)
    f = surface('bg', save(im, 'bg'), .12, uneven=.03); c = surface('bg_c', (226, 232, 236), .1); b = surface('bg_b', save(cloth(256, 256, (22, 92, 230), 2, 3), 'bg_b'), .8); s = steel(); o = [box('bg_c', (.062, .094, .0034), c, .0012, 2), sheet('bg_f', .056, .084, f, (0, -.002, .0036))]; P = [(0, .062), (-.012, .085), (-.055, .115), (-.085, .085), (-.06, .045), (-.075, -.01), (-.055, -.05)]; Q = [(0, .062), (.010, .09), (-.02, .13), (-.075, .135), (-.105, .10), (-.098, .04), (-.105, -.02), (-.055, -.05)]
    o += [tube('bg_s', [(x, y, .0014 + k * .0012) for x, y in L], .00075, b, 10, 10, 6.6) for k, L in enumerate((P, Q))]; o += [tube('bg_h', [(.004 * math.cos(a), .052 + .008 * math.sin(a), .0042) for a in np.linspace(0, 2 * pi, 20, endpoint=False)], .0009, s, 8, 0, closed=True), box('bg_k', (.009, .012, .0036), s, .001, 2, (0, .062, .001))]; return o
def deli_stapler(): return named(stapler(), 'st_body', None) + [place(sheet('dl', .03, .0088, surface('dl', save(wordmark('deli 得力', (150, 26, 24), 380, 110), 'dl'), .3)), .005, -.0098, 0, .0262, lay(1.35, 'X'))]
def named(o, *_): return o
def wordmark(t, bg, W, H, fg=(250, 250, 250), face='hei'): im = Image.new('RGB', (W * 3, H * 3), bg); d = ImageDraw.Draw(im); text(d, (W * 1.5, H * 1.5), t, face, int(min(H * 2.2, W * 2.7 / max(1, sum(.58 if ord(c) < 128 else 1.02 for c in t)))), fg, 4); return im
def deli_calculator():
    o = calculator(); m = wordmark('deli 得力', (24, 26, 28), 330, 100, (236, 238, 240)); return o + [sheet('dc', .031, .0094, surface('dc', save(m, 'dc'), .15), (-.028, .06, .0216))]
def logi(): return mouse() + [place(sheet('lo', .016, .0066, surface('lo', save(wordmark('logi', (36, 37, 40), 240, 100, (170, 174, 178), 'num'), 'lo'), .45), (0, 0, 0)), 0, -.026, pi, .0372, lay(-.32, 'X'))] if False else mouse()
def zhihu_tissue():
    """a soft pack of paper tissues, orange as on the shelf"""
    W, H = 1400, 860; y, x = np.mgrid[:H, :W]; n = noise(W, H, 300, 5, 5); f = .5 + .5 * np.sin((y + 90 * n * 3 + 26 * np.sin(x / 210)) / 17); a = np.array((222, 56, 20)) * (1 - f[..., None] * .5) + np.array((250, 118, 30)) * f[..., None] * .5; im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im); d.ellipse([620, 150, 780, 290], fill=(26, 20, 20)); text(d, (700, 220), '植护', 'fun', 74, (250, 220, 200)); text(d, (700, 400), 'CHEERFUL', 'num', 150, (26, 18, 18), 12); text(d, (700, 530), '原木抽纸 三层 300 张', 'hei', 52, (40, 22, 18), 4)
    p = surface('zh', save(im, 'zh'), .26, uneven=.1); w = surface('ti_paper', (250, 250, 248), .95, bump=(.0011, .0001)); s = box('zh', (.175, .118, .062), p, .012, 6, crown=.006); r = np.random.default_rng(2)
    for v in s.data.vertices: q = v.co; q.x += .0022 * math.sin(q.y * 90 + q.z * 60); q.y += .002 * math.sin(q.x * 80 + 1); q.z += (.0012 * math.sin(q.x * 120 + q.y * 70)) * (q.z > .01)
    t = [o for o in tissues() if o.name.startswith('ti_leaf')]; [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.name.startswith(('ti_box', 'ti_slot')) and not o.users_scene == ()]; return [s] + [place(t, 0, 0, 0, -.008)]
# ================================================================ parcels, cleaning, tools
COURIER = {'sf': ('顺丰速运', 'SF EXPRESS', (28, 28, 30), (230, 30, 38)), 'jd': ('京东物流', 'JD LOGISTICS', (226, 30, 36), (255, 255, 255)), 'cn': ('菜鸟速递', 'CAINIAO', (22, 110, 232), (255, 255, 255)), 'zt': ('中通快递', 'ZTO EXPRESS', (30, 84, 170), (255, 255, 255))}
def courier(w, d, h, seed, by='sf', marks=('易碎品', '小心轻放')):
    """a carton as this courier leaves it: its tape and its label"""
    import props; n, en, col, fg = COURIER[by]; o = parcel(w, d, h, seed, marks, False); K = 5200; W, T = int(w * K), int(.045 * K); im = Image.new('RGB', (W, T), col); q = ImageDraw.Draw(im); [(text(q, (x, T * .42), n, 'hei', int(T * .42), fg, 4), text(q, (x, T * .78), en, 'num', int(T * .2), fg, 4)) for x in range(int(T * 1.6), W + T, int(T * 3.6))]; m = surface(f'ct{by}{seed}', save(im, f'ct{by}{seed}'), .22, uneven=.08); o.append(sheet('ct', w + .0002, .045, m, (0, 0, h + .0026), 8, 1)); o += [sheet('ct_e', .045, h * .32, surface('ct_c' + by, col, .24, uneven=.08), (0, 0, 0))]; place(o[-1], w / 2 + .0008, 0, pi / 2, h * .84, lay(pi / 2, 'X'))
    lw, lh = 760, 1000; l = Image.new('RGB', (lw, lh), (250, 250, 248)); g = ImageDraw.Draw(l); r = random.Random(seed); g.rectangle([0, 0, lw, 130], fill=(250, 250, 248)); text(g, (30, 66), n, 'hei', 76, (16, 16, 16), 2, anchor='s'); text(g, (lw - 130, 66), '标快', 'hei', 70, (16, 16, 16)); x = 60
    while x < lw - 60: s = r.choice((4, 6, 9, 13)); g.rectangle([x, 150, x + s, 300], fill=(12, 12, 12)); x += s + r.choice((5, 7, 11))
    text(g, (lw / 2, 332), '%s %04d %04d %04d' % (by.upper(), r.randrange(9999), r.randrange(9999), r.randrange(9999)), 'num', 42, (16, 16, 16), 4); [g.line([20, y, lw - 20, y], fill=(16, 16, 16), width=4) for y in (366, 520, 700, 820)]; text(g, (lw / 2, 442), '755A - %02d - 0%d' % (r.randrange(10, 99), r.randrange(10, 99)), 'num', 108, (10, 10, 10), 4); text(g, (40, 580), '收  打工人  138****6666', 'hei', 44, (16, 16, 16), anchor='s'); text(g, (40, 650), '科技园 桌面大厦 9 层', 'hei', 40, (16, 16, 16), anchor='s'); text(g, (40, 760), '寄  仓库发货', 'hei', 38, (90, 90, 90), anchor='s'); [g.rectangle([560 + i * 16, 836 + j * 14, 575 + i * 16, 849 + j * 14], fill=(12, 12, 12)) for i in range(10) for j in range(10) if r.random() < .52]; text(g, (270, 905), '桌战 1 件', 'hei', 70, (16, 16, 16), 4)
    k = min(1, (d * .5 - .026) / .092, (h - .012) / .1 if d < .1 else 9) if d < .24 else 1; o.append(sheet('cl', .076 * k * 1.25, .1 * k, surface(f'cl{seed}', save(l, f'cl{seed}'), .45), (0, 0, 0), 4, 4)); place(o[-1], -w * .5 + .062 * k + .012, -d / 2 + .056 * k, -.03, h + .0029); return o
def bluemoon():
    """Blue Moon laundry liquid"""
    W, H = 900, 1000; im = fade(W, H, (24, 92, 206), (12, 48, 140)); d = ImageDraw.Draw(im); d.ellipse([250, 60, 650, 460], fill=(250, 252, 255)); d.ellipse([330, 30, 700, 400], fill=(26, 90, 204)); text(d, (450, 560), '蓝月亮', 'hei', 210, (255, 255, 255), 10); text(d, (450, 720), '深层洁净洗衣液', 'hei', 82, (255, 240, 120), 4); text(d, (450, 850), '薰衣草香 3kg', 'hei', 64, (226, 238, 255), 4); o = detergent((24, 84, 200), (244, 246, 250))
    for x in o:
        if x.name.startswith('de_l'): x.data.materials[0] = surface('bm_l', save(im, 'bm_l'), .3)
    return o
def wd40():
    """WD-40"""
    W, H = 1300, 900; im = Image.new('RGB', (W, H), (18, 58, 150)); d = ImageDraw.Draw(im)
    for x in (325, 975): d.polygon([(x, 90), (x + 290, 390), (x, 690), (x - 290, 390)], fill=(252, 212, 30)); d.rounded_rectangle([x - 260, 290, x + 260, 490], 20, fill=(252, 212, 30)); text(d, (x, 390), 'WD-40', 'num', 176, (18, 58, 150), 2); text(d, (x, 770), '除湿防锈润滑剂', 'hei', 66, (255, 255, 255), 4)
    o = spray(); o[1].data.materials[0] = surface('wd', save(im, 'wd'), .24, .3); return o
def nanfu():
    W, H = 600, 700; im = Image.new('RGB', (W, H), (24, 24, 26)); d = ImageDraw.Draw(im); d.rectangle([0, 0, W, 120], fill=(206, 160, 60)); d.rectangle([0, 150, W, 172], fill=(214, 24, 30)); [(text(d, (x, 330), '南孚', 'fun', 140, (250, 250, 250)), text(d, (x, 450), '聚能环 4 代', 'hei', 46, (236, 190, 90)), text(d, (x, 60), '5号', 'hei', 70, (24, 24, 26))) for x in (150, 450)]; o = battery(); o[0].data.materials[0] = surface('nf5', save(im, 'nf5'), .26, .35); return o
def supor():
    im = Image.new('RGB', (900, 460), (20, 22, 25)); d = ImageDraw.Draw(im); d.rounded_rectangle([300, 40, 600, 230], 18, fill=(12, 40, 48)); text(d, (450, 135), '18:30', 'num', 150, (120, 236, 232), 4); [(text(d, (x, y), t, 'hei', 44, (236, 238, 238)), d.rounded_rectangle([x - 96, y - 44, x + 96, y + 44], 16, outline=(110, 118, 124), width=4)) for t, x, y in (('煮饭', 150, 90), ('煮粥', 150, 210), ('保温', 750, 90), ('预约', 750, 210))]; d.ellipse([394, 270, 506, 382], fill=(222, 92, 36)); text(d, (450, 326), '开始', 'hei', 40, (255, 255, 255)); text(d, (450, 425), 'SUPOR 苏泊尔', 'hei', 40, (214, 218, 222), 4); o = cooker()
    for x in o:
        if x.name.startswith('co_p'): x.data.materials[0] = surface('sp_p', save(im, 'sp_p'), .1, uneven=.02)
    return o
def meituan():
    """a takeaway bag of paper, tied with its slip"""
    W, H = 900, 1100; im = Image.new('RGB', (W, H), (255, 209, 0)); d = ImageDraw.Draw(im); mark(im, 'meituan.png', (300, 300, 600, 520), (20, 20, 20)); text(d, (450, 640), '美团外卖', 'hei', 150, (20, 20, 20), 6); text(d, (450, 760), '美好生活小帮手', 'hei', 62, (20, 20, 20), 8); f = surface('mt', save(im, 'mt'), .62, bump=(.012, .0006), uneven=.08); s = surface('mt_s', (250, 204, 0), .62, bump=(.012, .0006), uneven=.08); w, dp, h = .20, .115, .215; b = box('mt', (w, dp, h), s, .003, 2, faces={'front': f, 'back': f})
    r = np.random.default_rng(3)
    bm = bmesh.new(); bm.from_mesh(b.data); bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=9, use_grid_fill=True); bm.to_mesh(b.data); bm.free()
    for v in b.data.vertices: q = v.co; k = q.z / h; q.y *= 1 - .80 * max(0, k - .45) ** 1.3 / .55 ** 1.3; q.x *= 1 - .06 * k; q.y += .006 * math.sin(q.x * 46 + q.z * 30) * k; q.x += .004 * math.sin(q.z * 60 + q.y * 40) * k
    slip = Image.new('RGB', (420, 760), (252, 252, 250)); g = ImageDraw.Draw(slip); text(g, (210, 70), '#18 美团外卖', 'hei', 54, (10, 10, 10)); [text(g, (24, 150 + i * 62), t, 'hei', 36, (30, 30, 30), anchor='s') for i, t in enumerate(('黄焖鸡米饭 ×1', '加卤蛋 ×1', '冰可乐 ×1', '餐具 1 份', '备注 多加饭', '不要香菜', '--------------', '实付 26.8 元'))]; sl = sheet('mt_l', .044, .08, surface('mt_l', save(slip, 'mt_l'), .7), (0, 0, 0), 2, 4, lambda v: Vector((v.x, v.y, .002 * math.sin(v.y * 60))), .0002); place(sl, .045, -.026, .06, .165, lay(1.33, 'X')); st = steel(); return [b, sl, box('mt_c', (.014, .010, .003), st, .0008, 1, (.045, -.006, h - .001))]
