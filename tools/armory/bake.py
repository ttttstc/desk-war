"""Offline baker of the national vehicles.

    python bake.py <id> [...]        (python with bpy, numpy, opencv, xatlas, Pillow)

Takes the metre-true shapes of fleet_*.py, rounds their edges, unwraps them,
bakes occlusion and rounded normals in Cycles (CPU), paints the coat in
object space, and writes the packed DWV1 mesh with its three pictures.
Set ARMORY_OUT to write somewhere else than mirror/9/models.
"""
import gzip
import json
import os
from pathlib import Path
import struct
import sys
import time

import bpy
import bmesh
import numpy as np
import xatlas

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import livery  # noqa: E402

DEST = Path(os.environ.get('ARMORY_OUT') or HERE.parents[1] / 'mirror' / '9' / 'models')
RES = 1024
SUPER = 2                       # painted at twice the size, then reduced
THREADS = int(os.environ.get('ARMORY_THREADS', 2))
FAST = bool(os.environ.get('ARMORY_FAST'))


# -------------------------------------------------------------------- mesh
def smooth(V, faces):
    """Corner normals: large faces keep theirs, bevels take over the ones of their neighbours."""
    fn, fa = [], []
    for q in faces:
        a = np.zeros(3)
        for i in range(1, len(q) - 1):
            a += np.cross(V[q[i]] - V[q[0]], V[q[i + 1]] - V[q[0]])
        w = np.linalg.norm(a)
        fn.append(a / w if w > 1e-14 else np.array((0, 1., 0)))
        fa.append(w)
    at = {}
    for i, q in enumerate(faces):
        for v in q:
            at.setdefault(v, []).append(i)
    fn, fa = np.array(fn), np.array(fa)
    out = []
    for i, q in enumerate(faces):
        row = []
        for v in q:
            k = np.array(at[v])
            k = k[fn[k] @ fn[i] > .62]
            n = (fn[k] * (fa[k] ** 2)[:, None]).sum(0)
            w = np.linalg.norm(n)
            row.append(n / w if w > 1e-20 else fn[i])
        out.append(row)
    return out


def build(comp):
    """Bevelled polygons, triangles and corner normals of one component."""
    v, f = comp['shape']
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in v]
    for q in f:
        try:
            bm.faces.new([vs[i] for i in q])
        except ValueError:
            pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    if comp['bevel'] > 0:
        bm.normal_update()
        edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .42]
        short = min((e.calc_length() for e in edges), default=0)
        w = min(comp['bevel'], short * .3 if short > .02 else comp['bevel'])
        if edges and w > .002:
            bmesh.ops.bevel(bm, geom=edges, offset=w, offset_type='OFFSET', segments=comp['seg'], profile=.5,
                            affect='EDGES', clamp_overlap=True)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-4)
    bm.verts.index_update()
    V = np.array([tuple(p.co) for p in bm.verts])
    F = [[p.index for p in q.verts] for q in bm.faces]
    N = smooth(V, F)
    lookup = {}
    for fi, q in enumerate(F):
        for c, i in enumerate(q):
            lookup[fi, i] = N[fi][c]
    tris, poly, normals = [], [], []
    bm.faces.index_update()
    for loop in bm.calc_loop_triangles():
        fi = loop[0].face.index
        k = [l.vert.index for l in loop]
        if np.linalg.norm(np.cross(V[k[1]] - V[k[0]], V[k[2]] - V[k[0]])) < 1e-9:
            continue
        tris.append(k)
        poly.append(fi)
        normals.append([lookup[fi, i] for i in k])
    bm.free()
    return V, F, np.array(tris), np.array(poly), np.array(normals)


def assemble(V):
    """All components as welded vertex tables, in table units and absolute places."""
    comps = []
    for c in V.comps:
        P, F, tris, poly, N = build(c)
        if not len(tris):
            continue
        places = c['more'] or [np.eye(4)]
        table = np.column_stack((P[tris].reshape(-1, 3), N.reshape(-1, 3))).round(5)
        u, inv = np.unique(table, axis=0, return_inverse=True)
        comps.append(dict(c, p=u[:, :3], n=u[:, 3:], tri=inv.reshape(-1, 3), poly=poly, polys=[P[q] for q in F],
                          places=places))
    return comps


def cull(comps, air):
    """Drop triangles nobody can see: those buried in other pieces of the same part.
    Parts move against each other, so they do not hide one another."""
    from mathutils.bvhtree import BVHTree
    k = np.arange(48) + .5
    y = 1 - k / 48 * (2 if air else 1.3)          # the camera is always above the table
    a = np.pi * (1 + 5 ** .5) * k
    dirs = np.column_stack((np.cos(a) * np.sqrt(1 - y * y), y, np.sin(a) * np.sqrt(1 - y * y)))
    r = np.random.default_rng(3).random((140, 2))
    r[r.sum(1) > 1] = 1 - r[r.sum(1) > 1]
    spots = np.vstack((((.34, .33, .33), (.8, .1, .1), (.1, .8, .1), (.1, .1, .8)), np.column_stack((1 - r.sum(1), r))))
    for part in {c['part'] for c in comps}:
        own = [c for c in comps if c['part'] == part]
        P, T, o = [], [], 0
        for c in own:
            for m in c['places']:
                P.append(c['p'] @ m[:3, :3].T + m[:3, 3])
                T.append(c['tri'] + o)
                o += len(c['p'])
        tree = BVHTree.FromPolygons(np.concatenate(P).tolist(), np.concatenate(T).tolist(), all_triangles=True)
        for c in own:
            seen = np.zeros(len(c['tri']), bool)
            some = c['places'] if len(c['places']) < 9 else c['places'][::max(1, len(c['places']) // 8)]
            for m in some:
                q = (c['p'] @ m[:3, :3].T + m[:3, 3])[c['tri']]
                n = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]) * np.sign(np.linalg.det(m[:3, :3]))
                big = np.linalg.norm(n, axis=1)
                n /= np.maximum(1e-12, big)[:, None]
                for i in np.flatnonzero(~seen):
                    for w in spots[:4 + min(140, int(big[i] * 60))]:
                        at = w @ q[i] + n[i] * .002
                        for d in dirs[dirs @ n[i] > .06]:
                            if tree.ray_cast(at.tolist(), d.tolist())[0] is None:
                                seen[i] = True
                                break
                        if seen[i]:
                            break
            c['tri'], c['poly'] = c['tri'][seen], c['poly'][seen]
    return [c for c in comps if len(c['tri'])]


def swatches(comps):
    """Bolts, wires and bars are thinner than a texel: they take a flat patch of their material."""
    big, small = [], []
    for c in comps:
        d = np.sort(np.ptp(c['p'][c['tri']].reshape(-1, 3), axis=0))
        tiny = c['mat'] not in ('team', 'lamp', 'red', 'amber') and (d[1] < .075 or d[2] < .13)
        (small if tiny else big).append(c)
    for i, mat in enumerate(sorted({c['mat'] for c in small})):
        o = np.array((i * 2., 60., 0.))
        v = o + .075 * np.array(((-1, 0, -1), (-1, 0, 1), (1, 0, 1), (1, 0, -1.)))
        big.append(dict(part=None, mat='body2' if mat == 'body' else mat, density=1., panel=0, ref=0, places=[np.eye(4)], swatch=mat, bevel=0,
                        p=v, n=np.tile((0, 1., 0), (4, 1)), tri=np.array(((0, 1, 2), (0, 2, 3))), poly=np.zeros(2, int), polys=[v]))
    return big, small


def unwrap(comps):
    """One atlas for the first copy of every component; the search ends at the densest fit."""
    self_charts = [0]

    def run(tpu):
        A = xatlas.Atlas()
        for c in comps:
            k = c['density']
            A.add_mesh((c['p'] * k).astype('f4'), c['tri'].astype('u4'), c['n'].astype('f4'))
        o = xatlas.ChartOptions()
        o.max_cost = 8.
        o.normal_deviation_weight = .6
        o.normal_seam_weight = 1.
        o.max_iterations = 1 if FAST else 2
        p = xatlas.PackOptions()
        p.padding, p.resolution, p.texels_per_unit = 3, RES, tpu
        p.bruteForce = False
        A.generate(o, p)
        self_charts[0] = A.chart_count
        return A
    lo, hi, best = 20., 400., None
    for _ in range(5 if FAST else 8):
        m = (lo * hi) ** .5
        A = run(m)
        if A.atlas_count == 1 and max(A.width, A.height) <= RES:
            lo, best = m, A
        else:
            hi = m
    if best is None:
        raise ValueError('does not fit the atlas')
    for i, c in enumerate(comps):
        remap, tri, uv = best[i]
        tri = tri.reshape(-1, 3)
        c['rp'], c['rn'], c['ruv'], c['rtri'] = c['p'][remap], c['n'][remap], uv * [best.width, best.height] / RES, tri
        # xatlas keeps the order of the triangles
        if len(tri) != len(c['poly']) or not (remap[tri] == c['tri']).all():
            raise ValueError('triangle order')
    print('   charts', self_charts[0], 'atlas', best.width, best.height)
    return lo


def raster(tri_uv, size):
    """The triangle under every texel, with its place inside it."""
    ids = np.full((size, size), -1, np.int32)
    bary = np.zeros((size, size, 2), np.float32)
    x, y = np.meshgrid(np.arange(size) + .5, np.arange(size) + .5)
    for t, q in enumerate(tri_uv * size):
        ax, ay = q[0]
        bx, by = q[1] - q[0]
        dx, dy = q[2] - q[0]
        det = bx * dy - by * dx
        l, r = max(0, int(q[:, 0].min())), min(size, int(q[:, 0].max()) + 1)
        s, e = max(0, int(q[:, 1].min())), min(size, int(q[:, 1].max()) + 1)
        if abs(det) < 1e-9:
            continue
        R = np.s_[s:e, l:r]
        i, j = x[R] - ax, y[R] - ay
        u, v = (i * dy - j * dx) / det, (j * bx - i * by) / det
        ok = (u >= -.02) & (v >= -.02) & (u + v <= 1.02)
        inside = (u >= 0) & (v >= 0) & (u + v <= 1)
        ok &= inside | (ids[R] < 0)
        ids[R][ok] = t
        bary[R][ok] = np.stack((u, v), -1)[ok]
    return ids, np.clip(bary, 0, 1)


# ------------------------------------------------------------------ cycles
def scene_mesh(name, p, tri, n=None, uv=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(p.tolist(), [], tri.tolist())
    if uv is not None:
        me.uv_layers.new(name='u').data.foreach_set('uv', uv.astype('f4').ravel())
    if n is not None:
        me.polygons.foreach_set('use_smooth', np.ones(len(tri), bool))
        me.normals_split_custom_set(n.reshape(-1, 3).tolist())
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def cycles(comps, small, ground):
    """Occlusion near and far, rounded normals. In metres; both turned to Blender's axes by nothing at all."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    S = bpy.context.scene
    S.render.engine = 'CYCLES'
    S.cycles.device = 'CPU'
    S.render.threads_mode = 'FIXED'
    S.render.threads = THREADS
    S.cycles.use_denoising = False
    S.render.bake.margin = 0
    S.render.bake.use_clear = True
    P, T, N, U = [], [], [], []
    o = 0
    for c in comps:
        m = c['places'][c['ref']]
        p = c['rp'] @ m[:3, :3].T + m[:3, 3]
        n = c['rn'] @ m[:3, :3].T
        t = c['rtri']
        uv = c['ruv'][t]
        if np.linalg.det(m[:3, :3]) < 0:
            t, uv = t[:, ::-1], uv[:, ::-1]
        P.append(p), T.append(t + o), N.append(n[t]), U.append(uv)
        o += len(p)
    uv = np.concatenate(U).reshape(-1, 2) * [1, -1] + [0, 1]
    target = scene_mesh('target', np.concatenate(P), np.concatenate(T), np.concatenate(N), uv)
    # the other copies only cast their shade
    P, T, o = [], [], 0
    for c in comps + small:
        for k, m in enumerate(c['places']):
            if k == c['ref'] and 'swatch' not in c and any(c is q for q in comps):
                continue
            P.append(c['rp'] @ m[:3, :3].T + m[:3, 3])
            T.append(c['rtri'] + o)
            o += len(c['rp'])
    if P:
        scene_mesh('others', np.concatenate(P), np.concatenate(T))
    if ground:
        g = 30.
        scene_mesh('ground', np.array([(-g, 0, -g), (g, 0, -g), (g, 0, g), (-g, 0, g)]), np.array([(0, 1, 2), (0, 2, 3)]))
    mat = bpy.data.materials.new('bake')
    mat.use_nodes = True
    L = mat.node_tree
    L.nodes.clear()
    end, emit = L.nodes.new('ShaderNodeOutputMaterial'), L.nodes.new('ShaderNodeEmission')
    L.links.new(emit.outputs[0], end.inputs[0])
    target.data.materials.append(mat)
    pic = L.nodes.new('ShaderNodeTexImage')
    L.nodes.active = pic
    bpy.context.view_layer.objects.active = target
    target.select_set(True)

    def shoot(name, socket, samples, color):
        im = bpy.data.images.new(name, RES, RES, float_buffer=True, is_data=True)
        pic.image = im
        S.cycles.samples = samples if not FAST else max(4, samples // 4)
        L.links.new(socket, emit.inputs[0])
        bpy.ops.object.bake(type='EMIT', use_clear=True, margin=0)
        a = np.empty(RES * RES * 4, 'f4')
        im.pixels.foreach_get(a)
        return a.reshape(RES, RES, 4)[::-1, :, :3].copy()

    def ao(dist):
        n = L.nodes.new('ShaderNodeAmbientOcclusion')
        n.inputs['Distance'].default_value = dist
        n.samples = 8
        n.only_local = False
        return n.outputs['AO']
    join = L.nodes.new('ShaderNodeCombineColor')
    for k, d in enumerate((.12, .45, 1.8)):
        L.links.new(ao(d), join.inputs[k])
    shade = shoot('ao', join.outputs[0], 24, True)
    b = L.nodes.new('ShaderNodeBevel')
    b.samples = 8
    b.inputs['Radius'].default_value = .035
    half = L.nodes.new('ShaderNodeVectorMath')
    half.operation = 'MULTIPLY_ADD'
    half.inputs[1].default_value = (.5, .5, .5)
    half.inputs[2].default_value = (.5, .5, .5)
    L.links.new(b.outputs[0], half.inputs[0])
    return shade, shoot('bevel', half.outputs[0], 16, False) * 2 - 1


# -------------------------------------------------------------------- pack
def delta(a):
    a = np.ascontiguousarray(a).copy()
    a[1:] = a[1:] - a[:-1]
    return a.tobytes()


def packet(model, arrays):
    data = bytearray()
    for p, n, uv, index in arrays:
        data += delta(p) + n.tobytes() + delta(uv) + delta(index.ravel())
        # the reader walks the parts in the order of the header
    head = json.dumps(model, separators=(',', ':')).encode()
    head += b' ' * (len(head) % 2)
    return b'DWV1' + struct.pack('<I', len(head)) + head + data


def bake(name):
    t0 = time.time()
    V = livery.vehicle(name)
    comps, small = swatches(cull(assemble(V), V.opt.get('air')))
    tpu = unwrap(comps)
    for c in small:
        s = next(q for q in comps if q.get('swatch') == c['mat'])
        seen, tri = np.unique(c['tri'], return_inverse=True)
        c.update(rp=c['p'][seen], rn=c['n'][seen], rtri=tri.reshape(-1, 3), ruv=np.tile(s['ruv'].mean(0), (len(seen), 1)))
    t1 = time.time()
    # one table of all unique triangles, at the place of the reference copy
    tables = {k: [] for k in ('uv', 'p', 'n', 'comp', 'poly', 'flip')}
    for i, c in enumerate(comps):
        m = c['places'][c['ref']]
        t = c['rtri']
        tables['uv'].append(c['ruv'][t])
        tables['p'].append((c['rp'] @ m[:3, :3].T + m[:3, 3])[t])
        tables['n'].append((c['rn'] @ m[:3, :3].T)[t])
        tables['comp'].append(np.full(len(t), i))
        tables['poly'].append(c['poly'])
    G = {k: np.concatenate(v) for k, v in tables.items() if v}
    G['ids'], G['bary'] = raster(G['uv'], RES * SUPER)
    shade, bevel = cycles(comps, small, not V.opt.get('air'))
    t2 = time.time()
    livery.paint(V, comps, G, shade, bevel, tpu * V.scale, DEST, RES, SUPER)
    # the mesh: every copy of every component
    parts, bounds = {}, []
    comps = [c for c in comps if c['part']] + small
    order = [k for k in ('hull', 'turret', 'gun') if any(c['part'] == k for c in comps)]
    order += sorted({c['part'] for c in comps} - set(order))
    for k in order:
        P, N, U, T, o = [], [], [], [], 0
        for c in comps:
            if c['part'] != k:
                continue
            first = np.unique(c['rtri'], return_index=True)
            seq = first[0][np.argsort(first[1])]
            back = np.empty(len(c['rp']), int)
            back[seq] = np.arange(len(seq))
            for m in c['places']:
                P.append((c['rp'][seq] @ m[:3, :3].T + m[:3, 3] - V.pivots[k]) * V.scale)
                N.append(c['rn'][seq] @ m[:3, :3].T)
                U.append(c['ruv'][seq])
                t = back[c['rtri']]
                T.append((t[:, ::-1] if np.linalg.det(m[:3, :3]) < 0 else t) + o)
                o += len(seq)
        parts[k] = [np.concatenate(a) for a in (P, N, U, T)]
        bounds.append(parts[k][0] + V.pivots[k] * V.scale)
    model = {'pivots': {k: (V.pivots[k] * V.scale).round(5).tolist() for k in order}, 'meta': {'armory': True}, 'emissive': True, 'parts': {}}
    if V.muzzle is not None:
        model['meta']['muzzle'] = (np.asarray(V.muzzle) * V.scale).round(5).tolist()
    arrays = []
    for k, (p, n, uv, tri) in parts.items():
        if len(p) > 65535:
            raise ValueError(name + ' ' + k + ' has too many points: ' + str(len(p)))
        ext = float(np.abs(p).max())
        n = n / np.linalg.norm(n, axis=1)[:, None]
        model['parts'][k] = dict(ext=ext, n=len(p), tris=len(tri))
        arrays.append((np.rint(p / ext * 32767).astype('<i2'), np.rint(np.column_stack((n, np.zeros(len(n)))) * 127).astype('i1'),
                       np.rint(np.clip(uv, 0, 1) * 65535).astype('<u2'), tri.astype('<u2')))
    model['size'] = np.ptp(np.concatenate(bounds), axis=0).round(5).tolist()
    packed = gzip.compress(packet(model, arrays), compresslevel=9, mtime=0)
    DEST.mkdir(parents=True, exist_ok=True)
    (DEST / (name + '.bin')).write_bytes(packed)
    sizes = [len(packed)] + [(DEST / f'{name}_{c}.webp').stat().st_size for c in 'anm']
    tri = {k: q['tris'] for k, q in model['parts'].items()}
    print(name, sum(tri.values()), 'triangles', tri, sum(q['n'] for q in model['parts'].values()), 'points', [round(s / 1024) for s in sizes], '=', round(sum(sizes) / 1024), 'KiB',
          'size', model['size'], 'pivots', model['pivots'], 'muzzle', model['meta'].get('muzzle'), f'tpu {tpu * RES / RES:.0f}/m',
          f'{t1 - t0:.0f}+{t2 - t1:.0f}+{time.time() - t2:.0f}s', flush=True)


if __name__ == '__main__':
    for vehicle in sys.argv[1:]:
        bake(vehicle)
