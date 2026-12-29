"""Offline PBR baker for our desk miniatures. Requires numpy, opencv-python,
Pillow, xatlas 0.0.11, and Node. Pass one or more vehicle identifiers.
"""
import base64
import gzip
import json
from pathlib import Path
import subprocess
import sys
import struct
import zlib

import cv2
import numpy as np
import xatlas
from PIL import Image

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'mirror' / '9' / 'models'
RES = 768


def data(raw):
    return np.frombuffer(base64.b64decode(raw), '<f4').reshape(-1, 3)


def delta(a):
    # Per component and modulo the native word width. The browser reconstructs
    # the column in place, so even the largest tank needs no temporary arrays.
    a = np.ascontiguousarray(a)
    a[1:] = a[1:] - a[:-1]
    return a.tobytes()


def packet(model, arrays):
    payload = bytearray()
    for key in ('hull','turret','gun'):
        p, n, uv, index = arrays[key]
        payload.extend(delta(p))
        payload.extend(n.tobytes())
        payload.extend(delta(uv))
        payload.extend(delta(index.ravel()))
    header = json.dumps(model,separators=(',',':')).encode()
    header += b' ' * (len(header) % 2)
    return b'DWV1'+struct.pack('<I',len(header))+header+payload


def area(a):
    return np.linalg.norm(np.cross(a[:, 1]-a[:, 0], a[:, 2]-a[:, 0]), axis=1)


def prepare(model):
    atlas = xatlas.Atlas()
    meshes = []
    for key, raw in model['parts'].items():
        p, n, c = (data(raw[k]) for k in ('p', 'n', 'c'))
        # Weld coincident vertices, keeping hard edges and painted seams.
        vertices = np.column_stack((p, n, c)).round(6)
        v, order = np.unique(vertices, axis=0, return_inverse=True)
        index = order.reshape(-1, 3).astype(np.uint32)
        index = index[area(v[index, :3]) > 1e-10]
        atlas.add_mesh(np.ascontiguousarray(v[:, :3]), index, np.ascontiguousarray(v[:, 3:6]))
        meshes.append((key, v))
    options = xatlas.PackOptions()
    options.padding = 2
    options.resolution = RES
    chart = xatlas.ChartOptions()
    chart.max_iterations = 1
    atlas.generate(chart, options)
    if atlas.atlas_count != 1:
        raise ValueError('Expected a single atlas')
    parts = {}
    for i, (key, v) in enumerate(meshes):
        remap, index, uv = atlas[i]
        verts = v[remap]
        parts[key] = (verts[:, :3], verts[:, 3:6], verts[:, 6:], uv, index)
    return parts


def rasterize(parts, pivots):
    # Every source face has one material. Coverage is rasterized with padding
    # near seams. A world-space G-buffer allows coating wear to cross UV seams.
    xyzn = np.zeros((RES, RES, 6), np.float32)
    tint = np.zeros((RES, RES, 3), np.float32)
    x, y = np.meshgrid(np.arange(RES, dtype=np.float32)+.5, np.arange(RES, dtype=np.float32)+.5)
    used = np.zeros((RES, RES), np.uint8)
    for name, (p, n, c, uv, index) in parts.items():
        puv = uv * RES
        pn = np.column_stack((p + np.asarray(pivots[name], dtype='f'), n))
        for a, b, d in index:
            ax, ay = puv[a]
            bx, by = puv[b] - puv[a]
            dx, dy = puv[d] - puv[a]
            det = bx * dy - by * dx
            if abs(det) < 1e-7:
                continue
            l = max(0, int(min(ax, ax+bx, ax+dx)))
            r = min(RES, int(max(ax, ax+bx, ax+dx))+1)
            t = max(0, int(min(ay, ay+by, ay+dy)))
            end = min(RES, int(max(ay, ay+by, ay+dy))+1)
            region = np.s_[t:end, l:r]
            i, j = x[region]-ax, y[region]-ay
            u, v = (i*dy-j*dx)/det, (j*bx-i*by)/det
            ok = (u >= -.0001) & (v >= -.0001) & (u+v <= 1.0001)
            if not ok.any():
                # Retain tiny bolts even when smaller than one atlas texel.
                xx, yy = min(RES-1,int(ax+(bx+dx)/3)), min(RES-1,int(ay+(by+dy)/3))
                if not used[yy,xx]:
                    xyzn[yy,xx] = pn[a]
                    tint[yy,xx] = c[a]
                    used[yy,xx] = 1
                continue
            xyzn[region][ok] = pn[a] + u[ok,None]*(pn[b]-pn[a]) + v[ok,None]*(pn[d]-pn[a])
            tint[region][ok] = c[a]
            used[region][ok] = 1
    return xyzn, tint, used


def ambient(P, N):
    # Sample mip levels of the occupied volume along the normal. Closely
    # spaced plates, vents, and the running gear pick up contact shadows.
    scale = 155
    v = (P-P.min(axis=0))*scale+12
    size = (v.max(axis=0)+15).astype(int)
    occ = np.zeros(tuple(size), np.float32)
    occ[tuple(v.astype(int).T)] = 1
    ao = np.zeros(len(P), np.float32)
    for r, strength in [(2, .44), (5, .42), (10, .35)]:
        blur = occ
        for axis in range(3):
            a = np.moveaxis(blur,axis,0)
            prefix = np.cumsum(np.pad(a,((r+1,r),(0,0),(0,0))),axis=0)
            blur = np.moveaxis((prefix[2*r+1:]-prefix[:-2*r-1])/(2*r+1),0,axis)
        sample = (v+N*(r+.7)).astype(int)
        ao += strength * np.clip(blur[tuple(sample.T)]*(r*1.55),0,1)
    return np.clip(1.01-ao, .52, 1)


def paint(model, parts, name):
    xyzn, col, used = rasterize(parts, model['pivots'])
    valid = used.astype(bool)
    V = xyzn[valid]
    P, N = V[:,:3], V[:,3:]
    N /= np.maximum(.001, np.linalg.norm(N,axis=1)[:,None])
    srgb = np.clip(1.055*col[valid]**(1/2.4)-.055,0,1)
    x, y, z = P.T
    r, g, b = srgb.T
    rng = np.random.default_rng(zlib.crc32(name.encode()))
    dirt = np.sin(x*31+np.cos(z*52))*np.sin(z*22-y*15)+np.cos(x*82+z*30)*.55
    grit = rng.standard_normal(len(x)).astype(np.float32)
    coat = (r > .37) & (r > g*1.04) & (g > b*1.15)
    lamp = (b>r*1.23) & (b>.67)
    metal = (np.max(srgb,axis=1)-np.min(srgb,axis=1)<.13) & (r>.19)
    ao = ambient(P, N)
    # Faded desert yellow on armour, lighter dusty residue on the running gear.
    dry = np.array([.81,.758,.617])
    # Mute orange pigments in the modelling palette to match the pale
    # ochre of the original main tank under neutral and warm table lights.
    srgb[coat] = srgb[coat]*.32 + dry*.68
    srgb[coat] *= [.946,1.005,1.055]
    rubber = (r<.32) & (g<.32) & (b<.32)
    dust = (.12+.22*np.clip(1-y*4,0,1)) * rubber
    srgb += (dry-srgb) * dust[:,None]
    edge = cv2.distanceTransform(used,cv2.DIST_L2,5)[valid]
    rim = np.clip((3.7-edge)/2.6,0,1)
    # Scribed outlines, fasteners and chipped paint on the edges of panels.
    grooves = np.zeros((RES,RES),np.uint8)
    count, regions, stats, _ = cv2.connectedComponentsWithStats(used)
    for j in range(1,count):
        u,v,w,h,area = stats[j]
        if min(w,h)<17 or area<550 or area/(w*h)<.76:
            continue
        k = 3 if min(w,h)<40 else 5
        srt = min(w,h)
        t = int(rng.integers(93,157))
        cv2.rectangle(grooves,(u+k,v+k),(u+w-k-1,v+h-k-1),t,1)
        for ox in [u+k+2,u+w-k-3]:
            for oy in [v+k+2,v+h-k-3]:
                cv2.circle(grooves,(ox,oy),1,149,1)
        if srt>=42 and (w>78 or h>78):
            if w>h:
                cv2.line(grooves,(u+w//3,v+k),(u+w//3,v+h-k-1),t,1)
            else:
                cv2.line(grooves,(u+k,v+h//3),(u+w-k-1,v+h//3),t,1)
        if srt>38 and rng.random()<.43:
            for i in range(5):
                a = v+9+i*3
                cv2.line(grooves,(u+10,a),(u+min(w//2,32),a),115,1)
    groove = grooves[valid]/255 * coat
    # Dull, hairline scratches. Seeded per vehicle and confined to painted parts.
    scars = np.zeros_like(used)
    for i in range(1770):
        u,v = rng.integers(RES,size=2)
        cv2.line(scars,(u,v),(u+int(rng.integers(-14,15)),v+int(rng.integers(-7,8))),int(rng.integers(50,152)),1,cv2.LINE_AA)
    scratches = scars[valid]/255 * coat
    # Mottling and dust collect near seams, leaving broad painted areas
    # relatively clear. Low-frequency wear survives mip filtering.
    patches = cv2.resize(rng.standard_normal((116,116)).astype(np.float32),
                         (RES,RES),interpolation=cv2.INTER_CUBIC)[valid]
    chips = np.clip((patches+dirt*.5+grit*.22+.73*rim-1.54)*1.5,0,1)*coat
    fade = (1.045 + .031*dirt + .021*grit + patches*.018 - groove*.82 - scratches*.78) * (.16+.84*ao) * (.92+.08*np.clip(y*5,0,1))
    base = srgb * fade[:,None]
    base += (.056*rim*coat)[:,None]
    # Small exposed edges and travel dust near the tracks.
    wear = np.clip(chips*.72 + (grit + dirt*.4 + rim*1.14 - 1.74)*.45,0,1) * coat
    base = base + wear[:,None]*(np.array([.44,.437,.411])-base)
    base[lamp] = (.18,.25,.26)
    m = np.zeros_like(srgb)
    m[:,0] = lamp*.45
    m[:,1] = np.where(metal,.52,np.where(coat,.66,.85)) + grit*.019 + dirt*.024 + patches*.038 - scratches*.28
    m[:,2] = np.where(metal,.79,np.where(coat,.36,.12)) + wear*.49
    # Tangent-space normal and roughness. Do not bake sunlight into the atlas.
    relief = np.zeros((RES,RES), np.float32)
    relief[valid] = grit*.016 + dirt*.02 + patches*.032 - wear*.20 - groove*.8 - scratches*.29 + np.clip(edge/3.2,0,1)*.49
    dx = cv2.Sobel(relief,cv2.CV_32F,1,0)[valid]*.43
    dy = cv2.Sobel(relief,cv2.CV_32F,0,1)[valid]*.43
    normal = np.column_stack((.5-dx,.5-dy,1-dx*dx-dy*dy))
    # Nearest island dilation reduces edge bleed in the mip chain.
    dist, labels = cv2.distanceTransformWithLabels(1-used,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
    for suffix, values, clear, quality in [('a',base,[124,110,80],89),
                                             ('m',m,[0,173,82],77),
                                             ('n',normal,[128,128,255],77)]:
        tex = np.rint(np.clip(values,0,1)*255).astype(np.uint8)[labels-1]
        tex[dist>5] = clear
        if suffix!='a':
            tex = cv2.resize(tex,(512,512),interpolation=cv2.INTER_AREA)
        Image.fromarray(tex).save(DEST/(name+'_'+suffix+'.webp'),quality=quality,method=5)


def bake(name):
    model = json.loads(subprocess.check_output(['node',str(HERE/'geometry.mjs'),name],text=True))
    parts = prepare(model)
    paint(model,parts,name)
    result = {'pivots':model['pivots'],'meta':{'armory':True,'muzzle':model['muzzle']},
              'emissive':True,'parts':{}}
    bounds=[]
    arrays={}
    for key,(p,n,c,uv,index) in parts.items():
        ext = float(np.abs(p).max())
        normal = np.column_stack((n,np.zeros(len(n))))
        if len(p)>65535:
            raise ValueError(name+' needs a smaller part for 16-bit indices')
        bounds.append(p+model['pivots'][key])
        result['parts'][key] = dict(ext=ext,n=len(p),tris=len(index))
        arrays[key] = (np.rint(p/ext*32767).astype('<i2'),
                       np.rint(normal*127).astype('i1'),
                       np.rint(np.clip(uv,0,1)*65535).astype('<u2'),
                       index.astype('<u2'))
    result['size'] = np.ptp(np.concatenate(bounds), axis=0).round(5).tolist()
    raw = packet(result,arrays)
    packed = gzip.compress(raw,compresslevel=9,mtime=0)
    (DEST/(name+'.bin')).write_bytes(packed)
    sizes=[len(packed)]+[(DEST/(name+'_'+c+'.webp')).stat().st_size for c in 'anm']
    print(name, sum(len(p[-1]) for p in parts.values()),'triangles',sizes,'=',round(sum(sizes)/1024),'KiB',flush=True)


if __name__ == '__main__':
    for vehicle in sys.argv[1:]:
        bake(vehicle)
