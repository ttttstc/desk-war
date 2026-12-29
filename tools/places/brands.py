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
def wordmark(t, bg, W, H, fg=(250, 250, 250), face='hei'): im = Image.new('RGB', (W * 3, H * 3), bg); d = ImageDraw.Draw(im); text(d, (W * 1.5, H * 1.5), t, face, int(min(H * 2.2, W * 2.7 / max(1, sum(.58 if ord(c) < 128 else 1.02 for c in t)))), fg, 4); return im
