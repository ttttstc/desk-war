"""Photographs of packages from Open Food Facts (CC BY-SA 3.0), which stand on S3.
   python photos.py list 692015            the barcodes known there that begin with these figures
   python photos.py sheet OUT.jpg CODE...  their first two photographs, small, side by side
   python photos.py get DIR CODE_N...      the full photographs as DIR/full/CODE_N.png, as packs.py reads them
   python photos.py used DIR               all that packs.py uses"""
import io, os, re, sys, urllib.request, urllib.parse, concurrent.futures as cf
from PIL import Image, ImageDraw, ImageOps
HOST = 'https://openfoodfacts-images.s3.eu-west-3.amazonaws.com/'
def load(u): return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'texture-reference-search/1.0'}), timeout=30).read()
def folder(c): return 'data/%s/%s/%s/%s/' % (c[:3], c[3:6], c[6:9], c[9:])
def known(start):
    """keys below a run of leading figures"""
    p = 'data/' + '/'.join(start[i:i + 3] for i in range(0, min(9, len(start)), 3)) + ('/' + start[9:] if len(start) > 9 else ''); out, t = set(), ''
    while True:
        x = load(HOST + '?list-type=2&max-keys=1000&prefix=' + urllib.parse.quote(p) + (('&continuation-token=' + urllib.parse.quote(t, safe='')) if t else '')).decode(); out |= {m.replace('/', '') for m in re.findall(r'<Key>data/([\d/]+)/\d+\.jpg</Key>', x)}; m = re.search(r'<NextContinuationToken>(.*?)<', x)
        if not m: return sorted(out)
        t = m[1]
def photo(c, n, small=False):
    try: return ImageOps.exif_transpose(Image.open(io.BytesIO(load(HOST + folder(c) + '%s%s.jpg' % (n, '.400' if small else ''))))).convert('RGB')
    except Exception as e: print(c, n, e); return None
def sheet(out, codes):
    L = [(c, n) for c in codes for n in (1, 2)]
    with cf.ThreadPoolExecutor(6) as ex: P = list(ex.map(lambda q: photo(*q, True), L))
    W = Image.new('RGB', (10 * 190, (len(L) + 9) // 10 * 205), (30, 30, 30)); d = ImageDraw.Draw(W)
    for i, (q, m) in enumerate(zip(L, P)):
        if m: m.thumbnail((186, 186)); W.paste(m, (i % 10 * 190, i // 10 * 205 + 14))
        d.text((i % 10 * 190, i // 10 * 205), '%s_%s' % q, fill=(255, 255, 0))
    W.save(out, quality=88)
def get(d, names):
    os.makedirs(os.path.join(d, 'full'), exist_ok=True)
    def one(q):
        p = os.path.join(d, 'full', q + '.png')
        if not os.path.exists(p):
            m = photo(*q.split('_'))
            if m: m.save(p)
        return q, os.path.exists(p)
    with cf.ThreadPoolExecutor(4) as ex: [print(*r) for r in ex.map(one, names)]
if __name__ == '__main__':
    a = sys.argv[1:]
    if a[0] == 'list': print('\n'.join(known(a[1])))
    if a[0] == 'sheet': sheet(a[1], a[2:])
    if a[0] == 'get': get(a[1], a[2:])
    if a[0] == 'used': get(a[1], sorted(set(re.findall(r"'(69\d{11}_\d)'", open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'packs.py')).read()))))
