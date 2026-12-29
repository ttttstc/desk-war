"""Real packaging off photographs of the real thing (Open Food Facts, see art/CREDITS.md): python packs.py DIR, where DIR/full holds the photographs as CODE_N.png and DIR/mask_*.png what is bag in them. Writes art/"""
import sys, os, json, numpy as np, cv2
from PIL import Image
D = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'art'); src = lambda n: cv2.imread(os.path.join(D, 'full', n + '.png')).astype(np.float32)
sys.argv[1] = os.environ.get('CUPS', D); from lift import unroll
sharp = lambda a, k=.6: a + (a - cv2.GaussianBlur(a, (0, 0), 1.6)) * k
def wr(n, a, q=93): cv2.imwrite(os.path.join(OUT, n + '.jpg'), np.clip(a, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, q]); print(n, a.shape)
def even(a, k=.6, r=90, to=None):
    """takes out part of the light of the photograph: slow changes of brightness across the thing"""
    l = cv2.GaussianBlur(a.max(2), (0, 0), r, borderType=cv2.BORDER_REPLICATE); m = to or float(l.mean()); return a * ((m / np.maximum(l, 8)) ** k)[..., None]
def across(a, k=.9, r=40):
    """the same for a round thing: only from side to side, from its brightest letters and grounds"""
    l = cv2.GaussianBlur(np.percentile(a.max(2), 80, axis=0).astype(np.float32)[None], (0, 0), r, borderType=cv2.BORDER_REPLICATE)[0]; return a * ((l.max() / np.maximum(l, 8)) ** k)[None, :, None]
# ---- bags: their outline is that of the photograph
for n, c, g in (('lays', '6924743915060_1', 1.0), ('laysg', '6924743919259_1', 1.12), ('weilong', '6935284412918_1', 1.12), ('qinzui', '6935284400793_1', 1.12), ('ksbag', '6920152460061_1', 1.22)):
    a = src(c); H, W = a.shape[:2]; m = cv2.resize(cv2.imread(os.path.join(D, 'mask_' + n + '.png'), 0), (W, H), interpolation=cv2.INTER_LINEAR); m = cv2.GaussianBlur(m, (0, 0), H / 400) > 128; ys = np.nonzero(m.sum(1) > W * .25)[0]; y0, y1 = ys[0], ys[-1]; N = 96; E = []
    for y in np.linspace(y0 + 2, y1 - 2, N + 1): xs = np.nonzero(m[int(y)])[0]; E.append((xs[0], xs[-1]))
    E = np.array(E, float); E = np.stack([cv2.GaussianBlur(np.pad(E[:, i], 6, mode='edge')[None].astype(np.float32), (0, 0), 1.3)[0][6:-6] for i in (0, 1)], 1); x0, x1 = int(max(0, E[:, 0].min() - 6)), int(min(W, E[:, 1].max() + 6)); k = 1500 / (y1 - y0); q = a[y0:y1, x0:x1]; mm = m[y0:y1, x0:x1]
    f = cv2.erode(mm.astype(np.uint8), np.ones((5, 5))); d, lab = cv2.distanceTransformWithLabels(1 - f, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); yy, xx = np.nonzero(f); near = np.zeros(lab.max() + 1, int); near[lab[yy, xx]] = np.arange(len(yy)); q = np.where(f[..., None] > 0, q, q[yy, xx][near[lab]]); q = cv2.resize(q, None, fx=min(k, 1.6), fy=min(k, 1.6), interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC); wr(n, sharp(even(q, .35)) * g); json.dump({'l': ((E[:, 0] - x0) / (x1 - x0)).round(4).tolist(), 'r': ((E[:, 1] - x0) / (x1 - x0)).round(4).tolist(), 'aspect': (x1 - x0) / (y1 - y0)}, open(os.path.join(OUT, n + '.json'), 'w'))
# ---- round things. s: size of a step of the grid the corners were read from, o: where it begins
P = lambda s, o, *q: [(x * s + o[0], y * s + o[1]) for x, y in q]
t = unroll(src('6920152400777_1'), *P(1.2, (0, 240), (100, 268), (692, 252), (170, 612), (603, 606)), 75 * 1.2, 97 * 1.2, 1500, 980, 80); wr('kstub', sharp(across(t, .7) * 1.45))
a = src('6920152400777_1'); th = np.linspace(0, 2 * np.pi, 9)[:-1]; e = lambda t: ((393 + 362 * np.cos(t)) * 1.2, (118 + (92 if np.sin(t) > 0 else 88) * np.sin(t) + 6 * np.cos(t)) * 1.2 + 240)
s0 = np.float32([e(0), e(np.pi / 2), e(np.pi), e(-np.pi / 2)]); n = 900; M = cv2.getPerspectiveTransform(s0, np.float32([(n, n / 2), (n / 2, n), (0, n / 2), (n / 2, 0)])); wr('kslid', sharp(even(cv2.warpPerspective(a, M, (n, n), flags=cv2.INTER_CUBIC), .5), 1.0) * 1.5)
a = src('6920152484012_1'); k = 3.39; n = 1100; r = 376 * k; cx, cy = 380 * k, 398 * k; wr('ksbowl', even(cv2.warpAffine(a, np.float32([[n / 2 / r, 0, n / 2 - cx * n / 2 / r], [0, n / 2 / r, n / 2 - cy * n / 2 / r]]), (n, n), flags=cv2.INTER_AREA), .3) * 1.12)
t = unroll(src('6928804026993_1'), *P(1.2767, (0, 0), (3, 105), (345, 105), (26, 848), (318, 848)), -8 * 1.2767, 27 * 1.2767, 1000, 1500, 80); wr('coke', sharp(across(t, .8), 1.0) * 1.28)
t = unroll(src('6902083880804_1'), *P(1.0633, (0, 239), (54, 262), (350, 250), (68, 700), (344, 690)), 20, 42, 1000, 900, 80); wr('adgai', sharp(across(t, .6), .8) * 1.06)
t = unroll(src('6921168509256_1'), *P(1.5844, (232, 777), (118, 90), (601, 80), (166, 782), (621, 752)), -17 * 1.5844, 58 * 1.5844, 1400, 1080, 82); wr('nongfu', sharp(across(t, .8)) * 1.18)
t = unroll(src('6902265210504_1'), *P(4.2522, (780, 0), (48, 433), (258, 431), (78, 774), (242, 772)), 8 * 4.25, 40 * 4.25, 1100, 1150, 80); wr('haitian', across(t, .7) * 1.12)
t = unroll(src('6902265210504_1'), *P(4.2522, (780, 0), (93, 170), (197, 170), (90, 262), (200, 262)), 3 * 4.25, 12 * 4.25, 700, 420, 80); wr('haitian_n', across(t, .6) * 1.12)
M = cv2.getPerspectiveTransform(np.float32(P(4.2533, (312, 332), (90, 88), (526, 59), (551, 801), (122, 803))), np.float32([(0, 0), (900, 0), (900, 1400), (0, 1400)])); wr('ysr', even(cv2.warpPerspective(src('6907992100043_1'), M, (900, 1400), flags=cv2.INTER_AREA), .5) * 1.25)
def flat(c, s, n, w, h, *q): return cv2.warpPerspective(src(c), cv2.getPerspectiveTransform(np.float32(P(s, (0, 0), *q)), np.float32([(0, 0), (w, 0), (w, h), (0, h)])), (w, h), flags=cv2.INTER_AREA if s > 2 else cv2.INTER_CUBIC)
wr('telunsu', even(flat('6923644232665_1', 2.329, 0, 760, 1600, (22, 21), (289, 18), (253, 577), (54, 570)), .75) * 1.3); wr('mengniu', even(flat('6923644223458_1', 6.5032, 0, 900, 1480, (77, 19), (433, 17), (414, 592), (82, 592)), .5) * 1.18)
wr('oreo', even(flat('6901668005830_1', 1.9355, 0, 1360, 1160, (6, 5), (712, 5), (710, 610), (6, 612)), .3) * 1.15); wr('taiping', even(flat('6901668200655_1', 3.3661, 0, 1500, 1000, (26, 14), (934, 6), (934, 558), (58, 608)), .3) * 1.15)
wr('snickers', even(flat('6914973613478_1', .5581, 0, 1300, 330, (258, 92), (1905, 56), (1905, 545), (165, 606)), .4) * 1.05); wr('dove', even(flat('6914973600164_1', .5419, 0, 1300, 400, (200, 34), (1950, 54), (1950, 592), (210, 594)), .4) * 1.05)
wr('vinegar', even(flat('6902265455912_1', 6.1323, 0, 620, 1560, (30, 172), (183, 172), (182, 561), (33, 557)), .5) * 1.15)
wr('genki', sharp(across(unroll(src('6970399920590_1'), *P(1.9113, (0, 0), (33, 104), (309, 104), (53, 568), (247, 568)), 28 * 1.91, 40 * 1.91, 1000, 1500, 80), .8)) * 1.16)
wr('wanglaoji', sharp(across(unroll(src('6956367311355_1'), *P(1.7452, (0, 0), (76, 112), (386, 110), (74, 550), (387, 550)), -10 * 1.75, 25 * 1.75, 1000, 1400, 80), .7)) * 1.12)
wr('wangzai', across(unroll(src('6920584471017_1'), *P(5.2645, (0, 0), (61, 112), (394, 112), (61, 530), (394, 530)), 8 * 5.26, 32 * 5.26, 1100, 1300, 80), .5) * 1.1)
wr('laoganma', across(unroll(src('6921804701525_1'), *P(5.95, (0, 0), (3, 24), (514, 24), (8, 530), (506, 536)), 0, 45 * 5.95, 1200, 1050, 72), .5) * 1.05)
