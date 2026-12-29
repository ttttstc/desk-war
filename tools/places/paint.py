"""Pictures for the things on the tables: porcelain painting, prints, covers, labels. Everything is drawn here."""
import glob, io, math, os, functools
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from fontTools.ttLib import TTFont

TYPE = os.environ.get('TYPE_DIR', '')          # unpacked npm packages, see README
OUT = os.environ.get('PAINT_DIR', '/tmp/paint'); os.makedirs(OUT, exist_ok=True)
FACES = {'fun': 'fun/**/SmileySans-Oblique/*.woff2', 'song': '*serif-sc/**/*chinese-simplified-900-normal-*.woff2', 'songl': '*serif-sc/**/*chinese-simplified-500-normal-*.woff2', 'brush': '*ma-shan-zheng/**/*chinese-simplified-*.woff2', 'kai': 'lxgw*/**/lxgwwenkai-regular*.woff2', 'wei': '*xiaowei/**/*chinese-simplified-*.woff2', 'hei': 'hei/**/noto-sans-sc-*-800-normal.woff2', 'num': 'num/**/*latin-600-normal.woff2'}
LATIN = {'song': '*serif-sc/**/*-latin-900-normal*.woff2', 'songl': '*serif-sc/**/*-latin-500-normal*.woff2'}

@functools.lru_cache(None)
def _map(face):
    m = {}
    for p in sorted(glob.glob(os.path.join(TYPE, FACES[face]), recursive=True)) + sorted(glob.glob(os.path.join(TYPE, LATIN.get(face, '-')), recursive=True)):
        for c in TTFont(p, lazy=True).getBestCmap(): m.setdefault(c, p)
    return m
@functools.lru_cache(None)
def _ttf(path):
    f = TTFont(path); f.flavor = None; b = io.BytesIO(); f.save(b); return b.getvalue()
@functools.lru_cache(4000)
def _font(path, size): return ImageFont.truetype(io.BytesIO(_ttf(path)), size)
def glyph(face, ch, size):
    p = _map(face).get(ord(ch)) or _map('hei').get(ord(ch)) or _map('songl').get(ord(ch)) or _map('num').get(ord(ch))
    if not p: raise SystemExit(f'no glyph {ch!r} in {face}')
    return _font(p, size)
def text(d, xy, s, face, size, fill, gap=0, vertical=False, anchor='m'):
    """anchor m: xy is the middle of the line; s: its start"""
    x, y = xy; adv = [size * 1.02 + gap if vertical else glyph(face, c, size).getlength(c) + gap for c in s]; total = sum(adv) - gap
    p = (y if vertical else x) - (total / 2 if anchor == 'm' else 0)
    for c, a in zip(s, adv):
        if c != ' ':
            f = glyph(face, c, size)
            d.text((x, p + size / 2) if vertical else (p + (a - gap) / 2, y), c, font=f, fill=fill, anchor='mm')
        p += a
def noise(w, h, scale, seed=0, oct=4):
    r = np.random.default_rng(seed); o = np.zeros((h, w), np.float32); a = 1; t = 0
    for i in range(oct):
        s = max(1, scale / 2**i); g = r.random((max(2, int(h / s) + 2), max(2, int(w / s) + 2))).astype(np.float32)
        o += a * np.asarray(Image.fromarray(g).resize((w, h), Image.BICUBIC)); t += a; a *= .5
    return o / t
def save(im, name):
    p = os.path.join(OUT, name + '.png'); (im if isinstance(im, Image.Image) else Image.fromarray(np.clip(im, 0, 255).astype(np.uint8))).save(p); return p
arr = lambda im: np.asarray(im).astype(np.float32)

# ---- blue and white ----
class Brush:
    """strokes of cobalt: how much pigment lies where"""
    def __init__(s, w, h, q=2): s.w, s.h, s.q = w, h, q; s.a = np.zeros((h * q, w * q), np.float32)
    def _add(s, poly, k, soft=0):
        q = s.q; P = np.array(poly) * q; x0, y0 = np.floor(P.min(0)).astype(int) - 3; x1, y1 = np.ceil(P.max(0)).astype(int) + 3
        im = Image.new('L', (x1 - x0, y1 - y0)); ImageDraw.Draw(im).polygon([(x - x0, y - y0) for x, y in P], fill=255)
        if soft: im = im.filter(ImageFilter.GaussianBlur(soft * q))
        m = np.asarray(im).astype(np.float32) / 255 * k; H, W = s.a.shape; ya, yb = max(0, y0), min(H, y1)
        if yb <= ya: return
        xs = np.arange(x0, x1) % W; s.a[ya:yb, xs] = np.maximum(s.a[ya:yb, xs], 0) + m[ya - y0:yb - y0] * (1 - s.a[ya:yb, xs] * .55)
    def wash(s, poly, k=.32): s._add(poly, k, .8)
    def clear(s, x, y, r):
        q = s.q; H, W = s.a.shape; yy = np.arange(max(0, int((y - r) * q)), min(H, int((y + r) * q))); xx = np.arange(int((x - r) * q), int((x + r) * q)); d = np.hypot(xx[None] / q - x, yy[:, None] / q - y) / r; s.a[yy[:, None], xx[None] % W] *= np.clip((d - .86) * 7, 0, 1)
    def line(s, pts, w, k=.8, taper=True):
        P = np.array(pts, float); 
        if len(P) < 2: return
        d = np.gradient(P, axis=0); n = np.stack([-d[:, 1], d[:, 0]], 1) / np.maximum(np.linalg.norm(d, axis=1), 1e-6)[:, None]; t = np.linspace(0, 1, len(P)); ww = w * (.35 + .65 * np.sin(math.pi * np.clip(t * .9 + .08, 0, 1)) ** .6 if taper else np.ones(len(P)))
        s._add(np.r_[P + n * ww[:, None] / 2, (P - n * ww[:, None] / 2)[::-1]], k)
    def done(s, seed=1, ground=(243, 245, 243)):
        q = s.q; a = np.asarray(Image.fromarray(np.clip(s.a, 0, 1.25)).resize((s.w, s.h), Image.LANCZOS)); n = noise(s.w, s.h, 26, seed); m = noise(s.w, s.h, 6, seed + 1, 2)
        a = np.clip(a * (.72 + .55 * n + .2 * (m - .5)), 0, 1.1); a = np.maximum(a, .13 * cv2.GaussianBlur(a, (0, 0), 4))
        k = np.array([[*ground], [140, 164, 208], [52, 84, 158], [20, 34, 92]], np.float32); x = np.clip(a, 0, 1) * 3; i = np.minimum(x.astype(int), 2); f = (x - i)[..., None]; return k[i] * (1 - f) + k[i + 1] * f
def arc(cx, cy, r, a, b, n=24, ry=None): t = np.linspace(a, b, n); return np.stack([cx + r * np.cos(t), cy + (ry or r) * np.sin(t)], 1)
def spiral(x, y, r, a, turn, n=40): t = np.linspace(0, 1, n); q = a + turn * t; k = r * (1 - t * .86); c = np.array([x, y]) ; c0 = c - r * np.array([math.cos(a), math.sin(a)]); return np.stack([c0[0] + k * np.cos(q), c0[1] + k * np.sin(q)], 1)
def petal(x, y, a, l, w, n=16):
    t = np.linspace(0, 1, n); s = np.sin(math.pi * np.clip(t, 0, 1) ** 1.35) ** .72 * w / 2; L = np.stack([t * l, s], 1); R = np.stack([t * l, -s], 1)[::-1]; P = np.r_[L, R]; c, d = math.cos(a), math.sin(a); return P @ np.array([[c, d], [-d, c]]) + [x, y]
def flower(b, x, y, r):
    b.clear(x, y, r)
    for n, l, w, k in ((10, 1.0, .5, .2), (8, .7, .42, .24), (6, .42, .32, .3)):
        b.clear(x, y, r * l * .74)
        for i in range(n):
            a = 2 * math.pi * (i + (n % 4 == 0) * .5) / n; p = petal(x, y, a, r * l, r * w); q = petal(x + math.cos(a) * r * l * .55, y + math.sin(a) * r * l * .55, a, r * l * .4, r * w * .6)
            b.wash(p, k * .5); b.wash(q, k); b.line(np.r_[p, p[:1]], max(1.1, r * .04), .72, False); b.line(np.linspace((x + math.cos(a) * r * l * .4, y + math.sin(a) * r * l * .4), (x + math.cos(a) * r * l * .86, y + math.sin(a) * r * l * .86), 5), max(.7, r * .022), .5)
    b.clear(x, y, r * .2); b.wash(arc(x, y, r * .15, 0, 6.29), .6); b.line(arc(x, y, r * .19, 0, 6.29), max(1, r * .035), .8, False)
def leaf(b, x, y, a, l):
    p = petal(x, y, a, l, l * .42); b.wash(p, .45); b.line(np.r_[p, p[:1]], max(1, l * .05), .8, False); e = np.array([x, y]) + l * .9 * np.array([math.cos(a), math.sin(a)]); b.line(np.linspace([x, y], e, 10), max(.8, l * .05), .9)
    for t in (.3, .5, .7):
        for s in (-1, 1): m = np.array([x, y]) + l * t * np.array([math.cos(a), math.sin(a)]); b.line(np.linspace(m, m + l * .2 * np.array([math.cos(a + s * .8), math.sin(a + s * .8)]), 6), max(.7, l * .03), .7)
def scroll(b, y0, y1, n, seed=3):
    """lotus on a winding stem: the stem goes round each flower, leaves and tendrils fill the rest"""
    W = b.w; m, H = (y0 + y1) / 2, y1 - y0; A = H * .36; step = W / n / 2; x = np.linspace(0, W, n * 80); f = lambda x: m + A * np.sin(math.pi * x / step) * (.55 + .45 * np.abs(np.sin(math.pi * x / step)))
    b.line(np.stack([x, f(x)], 1), H * .024, .85, False)
    for i in range(2 * n):
        s = 1 if i % 2 == 0 else -1; cx = (i + .5) * step; cy = m - s * H * .1
        for q in (-1, 1):
            jx = cx + q * step * .5; jy = f(np.array([jx]))[0]
            leaf(b, jx, jy, math.pi / 2 * -s * .9 + q * .75 + (0 if s > 0 else 0), H * .2); b.line(spiral(jx + q * step * .02, jy + s * H * .2, H * .12, -s * 1.57, q * s * 5.2), H * .02, .75)
        for q in (-1, 0, 1): leaf(b, cx + q * step * .1, m + s * A * .98, s * 1.57 - q * .85 * s, H * .15)
        b.line(spiral(cx - step * .27, m - s * H * .42, H * .08, 0, 5), H * .016, .65); b.line(spiral(cx + step * .27, m - s * H * .42, H * .08, 3.14, -5), H * .016, .65)
        flower(b, cx, cy, min(H * .28, step * .36))
def key(b, y0, y1):
    """meander"""
    h = y1 - y0; n = round(b.w / (h * 1.1)); s = b.w / n
    for i in range(n):
        x = i * s; P = [(0, 1), (0, 0), (.82, 0), (.82, .72), (.3, .72), (.3, .36), (.55, .36)]
        for a, c in zip(P, P[1:]): b.line(np.linspace((x + a[0] * s + s * .08, y0 + a[1] * h), (x + c[0] * s + s * .08, y0 + c[1] * h), 5), h * .11, .8, False)
def lappets(b, y0, y1, n, up=False):
    """standing leaves / ruyi heads"""
    s = b.w / n; h = y1 - y0
    for i in range(n):
        x = (i + .5) * s; t = np.linspace(-1, 1, 21)
        for k, d in ((.47, .9), (.36, .55), (.22, .8)):
            prof = np.stack([x + t * s * k, (y1 if up else y0) + (-1 if up else 1) * h * (k / .47) * (1 - np.abs(t) ** 2.4)], 1); b.line(prof, max(1.1, h * .03), d, False)
            if k == .36: b.wash(prof, .3)
def waves(b, y0, y1, n):
    s = b.w / n; h = (y1 - y0) / 2
    for r in range(3):
        for i in range(n + 1):
            for k in (.5, .36, .2): b.line(arc((i + r % 2 * .5) * s, y0 + (r + 1) * h * .8, s * k, math.pi, 2 * math.pi, 14), max(1, h * .07), .6, False)
def rule(b, *ys):
    for y, w in ys: b.line(np.stack([np.linspace(-2, b.w + 2, 60), np.full(60, y) + np.sin(np.linspace(0, 18.85, 60)) * .5], 1), w, .85, False)
def wrap(name, w, h, bands, seed=1):
    b = Brush(w, h)
    for q in bands: dict(scroll=scroll, key=key, lappets=lappets, waves=waves, rule=rule)[q[0]](b, *q[1:])
    return save(b.done(seed), name)
def medallion(name, n=1024, seed=5):
    """the round inside of a saucer or lid, seen from above"""
    b = Brush(n, n); c = n / 2
    for r, w in ((.485, 6), (.455, 3), (.33, 3), (.30, 5), (.17, 4)): b.line(arc(c, c, r * n, 0, 6.29, 160), w, .85, False)
    flower(b, c, c, n * .13)
    for i in range(8):
        a = i * math.pi / 4; x, y = c + .39 * n * math.cos(a), c + .39 * n * math.sin(a); flower(b, x, y, n * .045)
        for s in (-1, 1): leaf(b, c + .39 * n * math.cos(a + s * .16), c + .39 * n * math.sin(a + s * .16), a + s * 1.57, n * .06)
        a += .39
    for i in range(24): a = i * math.pi / 12; b.line(spiral(c + .235 * n * math.cos(a), c + .235 * n * math.sin(a), n * .02, a, 5), 3, .6)
    return save(b.done(seed), name)

# ---- paper, cloth, print ----
def paper(w, h, col, seed=0, grain=7, fibre=3):
    a = np.ones((h, w, 3), np.float32) * col; a += (noise(w, h, 90, seed)[..., None] - .5) * grain * 2 + (noise(w, h, 3, seed + 1, 2)[..., None] - .5) * grain; r = np.random.default_rng(seed); im = Image.new('L', (w, h), 128); d = ImageDraw.Draw(im)
    for _ in range(int(w * h / 900)):
        x, y, t, l = r.random() * w, r.random() * h, r.random() * 6.28, 4 + r.random() * 14; d.line([x, y, x + l * math.cos(t), y + l * math.sin(t)], fill=int(128 + r.normal() * 40))
    return a + (arr(im)[..., None] - 128) / 128 * fibre * 3
def cloth(w, h, col, seed=0, thread=3):
    y, x = np.mgrid[:h, :w]; t = thread; over = ((x // t + y // t) % 2); s = np.where(over, np.abs((x % t) / (t - 1) - .5), np.abs((y % t) / (t - 1) - .5)); a = np.ones((h, w, 3), np.float32) * col
    return a * (1.08 - .3 * s[..., None]) * (.9 + .2 * noise(w, h, 5, seed, 3)[..., None])
def worn(a, seed=0, k=.35, edge=.03, to=(214, 204, 184)):
    """rubbed corners and edges"""
    h, w = a.shape[:2]; y, x = np.mgrid[:h, :w]; e = np.minimum(np.minimum(x, w - 1 - x), np.minimum(y, h - 1 - y)) / (min(w, h) * edge); m = np.clip(1.2 - e + (noise(w, h, 24, seed) - .5) * 2.2, 0, 1) * k; return a * (1 - m[..., None]) + np.array(to) * m[..., None]
def ink(im, seed=0, k=.14):
    """a print is never quite even"""
    a = arr(im); return a * (1 - k * .5 + k * noise(a.shape[1], a.shape[0], 5, seed, 3)[..., None])
def star(x, y, r, a0=-math.pi / 2): return [(x + (r if i % 2 == 0 else r * .382) * math.cos(a0 + i * math.pi / 5), y + (r if i % 2 == 0 else r * .382) * math.sin(a0 + i * math.pi / 5)) for i in range(10)]
