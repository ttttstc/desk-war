"""Lifts printed designs off photographs of round things: python lift.py PHOTO_DIR. Writes art/*.png (what each came from: art/CREDITS.md)"""
import sys, os, math, numpy as np, cv2
D = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'art')
rd = lambda n: cv2.imdecode(np.fromfile(os.path.join(D, n), np.uint8), 1).astype(np.float32); wr = lambda n, a: cv2.imwrite(os.path.join(OUT, n), np.clip(a, 0, 255).astype(np.uint8))
def unroll(im, L0, R0, L1, R1, s0, s1, w, h, span=84):
    """the side of a cup between its edges L0-L1 and R0-R1; s0, s1: how far the front lies below the line between them; span: degrees to each side"""
    v = np.linspace(0, 1, h)[:, None]; a = np.radians(np.linspace(-span, span, w))[None]; p = lambda A, B, k: A[k] + (B[k] - A[k]) * v; l = [p(L0, L1, k) for k in (0, 1)]; r = [p(R0, R1, k) for k in (0, 1)]; dx, dy = r[0] - l[0], r[1] - l[1]; n = np.hypot(dx, dy); s = s0 + (s1 - s0) * v
    X = (l[0] + r[0]) / 2 + np.sin(a) * dx / 2 - np.cos(a) * s * dy / n; Y = (l[1] + r[1]) / 2 + np.sin(a) * dy / 2 + np.cos(a) * s * dx / n; return cv2.remap(im, X.astype(np.float32), Y.astype(np.float32), cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE)
def crisp(a, soft=.12): a = cv2.GaussianBlur(a, (0, 0), 1.6); return np.clip((a - .5) / soft + .5, 0, 1)
soft = lambda a, k=.10: np.clip((cv2.GaussianBlur(a, (0, 0), 1.7) - .5) / k + .5, 0, 1)
rb = lambda c: (cv2.GaussianBlur(c[..., 2], (0, 0), 1) + 4) / (cv2.GaussianBlur(c[..., 0], (0, 0), 1) + 10)
def main():
    # the blue paper cup: two colours, so the light of the photograph goes and only the print stays
    c = unroll(rd("t_Luckin_Coffee's_Classic_Little_Blue_Cup.jpg"), (75, 245), (610, 245), (166, 1005), (510, 1000), 27, 86, 1400, 1650); g = c.mean(2); lvl = lambda p: cv2.GaussianBlur(np.percentile(g[90:], p, axis=0).astype(np.float32)[None], (0, 0), 25); lo, hi = lvl(12), lvl(96); m = soft((g - lo) / (hi - lo), .2); m[:92] = 1; wr('luckin.png', m * 255); word = m[300:520, 340:1160]
    # the iced cup: its white mark
    c = unroll(rd('t_Luckin_coffee_products.jpg'), (410, 140), (795, 35), (672, 500), (889, 420), 66, 44, 1200, 1300); m = soft((1 / rb(c) - .45) * 1.05)[170:1010, 330:1010]; h, w = m.shape; m = cv2.warpAffine(m, np.float32([[1, 0, 0], [.17, 1, -.17 * w / 2]]), (w, h))[:690]; t = cv2.resize(word, (600, 161), interpolation=cv2.INTER_AREA); m = np.vstack([m, np.zeros((190, w), np.float32)]); m[705:866, 40:640] = t; wr('iced.png', m * 255)
    # the can of Red Bull: its print on an even gold
    b = rd('t_Chinese_Red_Bull_Functional_Drink.jpg')
    for n, q in (('redbull_a', ((293, 178), (519, 178), (293, 500), (521, 496), -12, 17)), ('redbull_b', ((520, 180), (762, 172), (521, 505), (765, 505), -14, 20))):
        c = unroll(b, *q, 1300, 1450, 80)[205:1345, 60:1240]; f = cv2.GaussianBlur(c, (0, 0), 1); B, G, R = f[..., 0], f[..., 1], f[..., 2]; gold = cv2.erode(((G > R * .62) & (R > B * 2.2) & (R > 34)).astype(np.uint8), np.ones((7, 7))).astype(np.float32); lum = cv2.GaussianBlur(f.max(2) * gold, (0, 0), 30) / np.maximum(cv2.GaussianBlur(gold, (0, 0), 30), .004); lum[960:1120] = lum[930:931]; wr(n + '.png', c * (205 / np.clip(lum, 45, 400))[..., None])
if __name__ == '__main__': main()
