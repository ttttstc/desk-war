"""Offline import of the approved CC BY meshes. No viewer assets or runtime downloads."""
import hashlib
import json
import os
from pathlib import Path

import numpy as np

SOURCES = json.loads(Path(__file__).with_name('sources.json').read_text(encoding='utf8'))


def source_file(entry):
    return Path(os.environ.get('ARMORY_SOURCES', Path.home() / '.cache' / 'desk-war')) / (entry['id'] + '.glb')


def verified(entry, data):
    if hashlib.sha256(data).hexdigest() != entry['sha256']:
        raise ValueError('Unexpected asset ' + entry['id'])
    return data


def fetch():
    """Fetch only pinned, attributed originals from the Objaverse release."""
    import urllib.request
    for entry in SOURCES.values():
        if 'manual' in entry:  # Sketchfab originals used only by hero_export.py
            continue
        path = source_file(entry)
        if path.exists():
            verified(entry, path.read_bytes())
            continue
        path.parent.mkdir(parents=True, exist_ok=True)
        url = 'https://huggingface.co/datasets/allenai/objaverse/resolve/main/' + entry['path']
        with urllib.request.urlopen(url, timeout=120) as stream:
            path.write_bytes(verified(entry, stream.read()))
        print(path.name)


def meshes(key):
    import trimesh as tr
    import io
    entry = SOURCES[key]
    data = verified(entry, source_file(entry).read_bytes())
    scene = tr.load_scene(io.BytesIO(data), file_type='glb', process=False)
    a = np.radians(entry['heading'])
    c, s = np.cos(a), np.sin(a)
    frame = np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]])
    parts = []
    for name in scene.graph.nodes_geometry:
        transform, mesh = scene.graph[name]
        g = scene.geometry[mesh]
        if not isinstance(g, tr.Trimesh):
            continue
        v = tr.transform_points(g.vertices, transform) @ frame
        faces = g.faces if np.linalg.det(transform[:3, :3]) > 0 else g.faces[:, ::-1]
        parts.append((v, faces, name, g.visual))
    all_v = np.vstack([v for v, *_ in parts])
    origin = (all_v.max(0) + all_v.min(0)) * .5
    scale = 16 / np.ptp(all_v[:, 0])
    for i, (v, f, name, visual) in enumerate(sorted(parts, key=lambda m: -len(m[1]))):
        yield i, (v - origin) * scale, f, name, visual


def islands(v, f, keep):
    """Remove parked aircraft equipment by connected component before reduction."""
    import trimesh as tr
    vertices, inverse = np.unique(v.round(4), axis=0, return_inverse=True)
    idx = inverse.reshape(-1)[f]
    edges = np.concatenate([idx[:, :2], idx[:, 1:]])
    good = np.zeros(len(vertices), bool)
    for ids in tr.graph.connected_components(edges, min_len=3, nodes=np.arange(len(vertices))):
        points = vertices[ids]
        if keep(points.min(0), points.max(0)):
            good[ids] = True
    return f[good[idx[:, 0]]]


def orient(v, f):
    # Some mirrored kit parts have inward normals even though their neighbours
    # are correct. Test visibility on both sides instead of flipping the entire
    # aircraft or rendering two-sided materials in the game.
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromPolygons(v.tolist(), f.tolist(), all_triangles=True)
    a, b, c = v[f].transpose(1, 0, 2)
    n = np.cross(b-a, c-a)
    n /= np.maximum(1.e-12, np.linalg.norm(n, axis=1, keepdims=True))
    centres = (a+b+c)/3
    angles = np.arange(18) * 2.39996
    h = (np.arange(18)+.5)/9 - 1
    r = np.sqrt(1-h*h)
    directions = np.stack((r*np.cos(angles), h, r*np.sin(angles)), axis=1)
    for i, (p, normal) in enumerate(zip(centres, n)):
        front, back = 0, 0
        for d in directions:
            facing = normal @ d
            if abs(facing) <= .07:
                continue
            if tree.ray_cast((p+d*.0007).tolist(), d.tolist())[0] is None:
                if facing > 0:
                    front += 1
                else:
                    back += 1
        if back > front:
            f[i] = f[i, ::-1]
    return v, f


def reduced(tris, count, fix):
    import fast_simplification
    v, f = np.unique(tris.reshape(-1, 3).round(5), axis=0, return_inverse=True)
    f = f.reshape(-1, 3)
    if len(f) > count:
        v, f = fast_simplification.simplify(v, f.astype(np.int32), target_count=count, agg=5)
    return orient(v, f.copy()) if fix else (v, f)


class Projection:
    """Reproject the original albedo onto the new atlas, including UV seams."""
    def __init__(self):
        self.tris, self.uv, self.images, self.index = [], [], [], []

    def add(self, v, f, visual):
        if not len(f):
            return
        self.tris.append(v[f])
        mat = getattr(visual, 'material', None)
        image = getattr(mat, 'baseColorTexture', None)
        uv = getattr(visual, 'uv', None)
        active = image is not None and uv is not None
        if active:
            self.images.append(np.array(image.convert('RGB')))
        self.index.append(np.full(len(f), len(self.images) - 1 if active else -1))
        self.uv.append(uv[f] if active else np.zeros((len(f), 3, 2)))

    def build(self, vehicle, count, finish):
        triangles = np.concatenate(self.tris)
        vehicle.add(reduced(triangles, count, vehicle.opt.get('orient')), bevel=0)
        vehicle.opt['finish'] = lambda *args: self.paint(triangles, finish, *args)

    def paint(self, triangles, finish, col, rough, metal, painted, P, N, body):
        from mathutils.bvhtree import BVHTree
        tree = None
        if self.images:
            indices = np.concatenate(self.index)
            tex = np.concatenate(self.uv).astype(np.float32)
            tree = BVHTree.FromPolygons(triangles.reshape(-1, 3).tolist(),
                                       np.arange(len(triangles) * 3).reshape(-1, 3).tolist(), all_triangles=True)
        # Limit peak memory on 2x supersampled bakes.
        ids = np.flatnonzero(body)
        for start in range(0, len(ids), 65536):
            ids0 = ids[start:start + 65536]
            p = P[ids0]
            base = col[ids0]
            if tree:
                face = np.fromiter((tree.find_nearest(q)[2] for q in p), np.int32, len(p))
                a, b, c = triangles[face].transpose(1, 0, 2)
                x, y = b - a, c - a
                z = np.cross(x, y)
                z /= np.maximum(1.e-22, np.sum(z*z, axis=1))[:, None]
                u = np.sum(np.cross(p - a, y) * z, axis=1)
                v = np.sum(np.cross(x, p - a) * z, axis=1)
                uv = np.einsum('ij,ijk->ik', np.stack([1-u-v, u, v], axis=1), tex[face])
                for j in np.unique(indices[face]):
                    if j < 0:
                        continue
                    image = self.images[j]
                    k = indices[face] == j
                    iu, iv = np.floor((uv[k] % 1) * image.shape[1::-1]).astype(int).T
                    source = image[-1-iv, iu].astype(np.float32)
                    grey = source.mean(1, keepdims=True)
                    # Keep panel contrast. Neutralise the source's national markings
                    # before applying the receiving air force's scheme.
                    base[k] = base[k] * (.38 + grey * .00385) + .12 * (source - grey)
            r, m, w = rough[ids0], metal[ids0], painted[ids0]
            finish(p, N[ids0], base, r, m, w)
            col[ids0], rough[ids0], metal[ids0], painted[ids0] = base, r, m, w


if __name__ == '__main__':
    fetch()
