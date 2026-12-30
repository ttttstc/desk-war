"""Pack the CC0 surface scans and views into local, seamless game maps."""
import argparse
from pathlib import Path
from urllib.request import Request, urlopen
import json
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / 'mirror/9/rooms'
OUT.mkdir(parents=True,exist_ok=True)
parser = argparse.ArgumentParser()
parser.add_argument('cache', type=Path)
cache = parser.parse_args().cache
cache.mkdir(exist_ok=True,parents=True)


def fetch(url):
    request = Request(url, headers={'User-Agent': 'DeskWar/1.0 (game asset preparation)'})
    with urlopen(request, timeout=75) as f:
        return f.read()


def photo(key,kind='Diffuse'):
    filename = cache / (key+'-'+kind+'.jpg')
    if not filename.exists():
        index = json.loads(fetch('https://api.polyhaven.com/files/'+key))
        asset = index['tonemapped'] if kind=='sky' else index[kind]['1k']['jpg']
        filename.write_bytes(fetch(asset['url']))
    return Image.open(filename).convert('RGB')


def pack(im,name,quality):
    im.save(OUT/(name+'.webp'),quality=quality,method=6)


# Store the low frequency albedo relative to a neutral tint. Object colours
# are supplied by the instance data. Keep the real grain within each finish.
for name,key,edge,gain,q in [
    ('parquet','herringbone_parquet',1024,1.19,81),
    ('walnut','american_walnut_veneer',640,1.84,83),
    ('travertine','marble_01',768,1.58,85),
    ('slate','granite_tile_04',640,1.22,80),
    ('plaster','white_plaster_02',512,1.68,82),
    ('weave','poly_wool_herringbone',512,1.23,90),
    ('hide','fabric_leather_01',512,1.32,87),
]:
    pic=photo(key).resize((edge,edge),Image.Resampling.LANCZOS)
    rgb=np.array(pic,dtype=np.float32)
    avg=rgb.mean(axis=(0,1))
    tiled=(rgb/avg-1)*gain*175+203
    pack(Image.fromarray(np.clip(tiled,0,255).astype(np.uint8)),name,q)

# A cylindrical outside view, cropped to the angular extent of the windows.
# Foreground mullions, parapet, glazing and curtains are real geometry.
for name,key,cut in [
    ('evening','sunset_jhbcentral',(.396,.242,.909,.698)),
    ('coast','illovo_beach_balcony',(.597,.229,.981,.728)),
]:
    im=photo(key,'sky')
    x0,y0,x1,y1=[round(v*im.size[i%2]) for i,v in enumerate(cut)]
    im=im.crop((x0,y0,x1,y1))
    pack(im.resize((1792,round(1792*im.height/im.width)),Image.Resampling.LANCZOS),name,84)

# A small frosted view. Blur is done once at fabrication time. No browser
# filter or cross-origin request is needed.
from PIL import ImageFilter
pic=photo('balcony','sky')
w,h=pic.size
garden=pic.crop((int(.014*w),int(.264*h),int(.381*w),int(.635*h)))
garden=garden.resize((576,300),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(3.35))
pack(garden,'garden',86)
