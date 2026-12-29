"""Shapes and surfaces for the things on the tables (Blender as a module). Metres, z up, a thing stands on z = 0 at the origin."""
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import paint
pi = math.pi

# ---------------------------------------------------------------- surfaces
def picture(p, data=False):
    i = bpy.data.images.load(p, check_existing=True); i.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; return i
def srgb(c): return tuple(((v / 255) / 12.92 if v / 255 <= .04045 else ((v / 255 + .055) / 1.055) ** 2.4) for v in c)
_m = {}
def surface(name, color, rough=.5, metal=0., speck=0., grime=0., grain=0., bump=None, uneven=.12, scale=1., rust=0., coat=0.):
    """color: 0-255 triple or a picture on 'uv'. speck: fine tone noise; grime: large dirt in the hollows; grain: brushed streaks; bump: (size, height) of the noise in metres or (picture, height)"""
    key = (name,)
    if key in _m and _m[key].name in bpy.data.materials: return _m[key]
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; N, L = t.nodes, t.links; b = N['Principled BSDF']; b.inputs['IOR'].default_value = 1.5
    co = N.new('ShaderNodeTexCoord').outputs['Object']
    def nz(size, detail=4, stretch=None):
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1 / size; n.inputs['Detail'].default_value = detail
        if stretch: k = N.new('ShaderNodeMapping'); k.inputs['Scale'].default_value = stretch; L.new(co, k.inputs[0]); L.new(k.outputs[0], n.inputs['Vector'])
        else: L.new(co, n.inputs['Vector'])
        return n.outputs[0]
    def ramp(src, a, b_, lo=0., hi=1.):
        r = N.new('ShaderNodeMapRange'); r.inputs[1].default_value, r.inputs[2].default_value, r.inputs[3].default_value, r.inputs[4].default_value = a, b_, lo, hi; L.new(src, r.inputs[0]); return r.outputs[0]
    def mix(f, a, c, mode='MIX'):
        x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = mode; x.clamp_result = False
        if isinstance(f, float): x.inputs[0].default_value = f
        else: L.new(f, x.inputs[0])
        for s, v in ((6, a), (7, c)):
            if isinstance(v, tuple): x.inputs[s].default_value = (*v, 1)
            else: L.new(v, x.inputs[s])
        return x.outputs[2]
    if isinstance(color, str): i = N.new('ShaderNodeTexImage'); i.image = picture(color); i.interpolation = 'Cubic'; u = N.new('ShaderNodeUVMap'); u.uv_map = 'uv'; L.new(u.outputs[0], i.inputs[0]); c = i.outputs[0]
    else: c = srgb(color)
    if speck: q = ramp(nz(.0035 * scale, 6), .25, .75, 1 - speck, 1 + speck); g = N.new('ShaderNodeCombineColor'); [L.new(q, g.inputs[k]) for k in range(3)]; c = mix(1., c, g.outputs[0], 'MULTIPLY')
    if grain: q = ramp(nz(.02 * scale, 5, (.08, 1, 1)), .2, .8, 1 - grain, 1 + grain); g = N.new('ShaderNodeCombineColor'); [L.new(q, g.inputs[k]) for k in range(3)]; c = mix(1., c, g.outputs[0], 'MULTIPLY')
    if grime:
        ao = N.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .012 * scale; ao.samples = 8; q = N.new('ShaderNodeMath'); q.operation = 'MULTIPLY'; L.new(ramp(ao.outputs[1], .95, .35, 0, 1), q.inputs[0]); L.new(ramp(nz(.02 * scale, 5), .3, .6, .35, 1), q.inputs[1]); q2 = N.new('ShaderNodeMath'); q2.operation = 'MULTIPLY'; q2.inputs[1].default_value = grime; L.new(q.outputs[0], q2.inputs[0]); c = mix(q2.outputs[0], c, srgb((62, 50, 38)))
    if rust:
        g = N.new('ShaderNodeNewGeometry'); q = N.new('ShaderNodeMath'); q.operation = 'MULTIPLY'; L.new(ramp(g.outputs['Pointiness'], .53, .6), q.inputs[0]); L.new(ramp(nz(.006 * scale, 5), .5, .58), q.inputs[1]); q2 = N.new('ShaderNodeMath'); q2.operation = 'MULTIPLY'; q2.inputs[1].default_value = rust; L.new(q.outputs[0], q2.inputs[0]); c = mix(q2.outputs[0], c, srgb((74, 44, 26)))
    if isinstance(c, tuple): b.inputs['Base Color'].default_value = (*c, 1)
    else: L.new(c, b.inputs['Base Color'])
    b.inputs['Metallic'].default_value = metal
    if uneven: L.new(ramp(nz(.012 * scale, 6), .25, .75, max(.03, rough - uneven), min(1, rough + uneven)), b.inputs['Roughness'])
    else: b.inputs['Roughness'].default_value = rough
    if bump:
        k = N.new('ShaderNodeBump'); k.inputs['Distance'].default_value = bump[1]; k.inputs['Strength'].default_value = 1
        if isinstance(bump[0], str): i = N.new('ShaderNodeTexImage'); i.image = picture(bump[0], True); u = N.new('ShaderNodeUVMap'); u.uv_map = 'uv'; L.new(u.outputs[0], i.inputs[0]); L.new(i.outputs[0], k.inputs['Height'])
        else: L.new(nz(bump[0], 4), k.inputs['Height'])
        L.new(k.outputs[0], b.inputs['Normal'])
    m['metal'] = metal; _m[key] = m; return m

def clear(name, tint=(236, 244, 246), a=.10):
    """thin clear plastic. It is not baked: demo.js draws it over the rest, a: how much it hides where one looks straight through"""
    key = ('clear', name)
    if key in _m and _m[key].name in bpy.data.materials: return _m[key]
    m = bpy.data.materials.new('clear_' + name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear(); t = N.new('ShaderNodeBsdfTransparent'); g = N.new('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value = .04; d = N.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (*srgb(tint), 1); f = N.new('ShaderNodeLayerWeight'); f.inputs[0].default_value = .28; x = N.new('ShaderNodeMixShader'); x.inputs[0].default_value = a; y = N.new('ShaderNodeMixShader'); L.new(t.outputs[0], x.inputs[1]); L.new(d.outputs[0], x.inputs[2]); L.new(f.outputs[0], y.inputs[0]); L.new(x.outputs[0], y.inputs[1]); L.new(g.outputs[0], y.inputs[2]); L.new(y.outputs[0], N.new('ShaderNodeOutputMaterial').inputs[0]); m['tint'] = [v / 255 for v in tint] + [a]; m['metal'] = 0.; _m[key] = m; return m
# ---------------------------------------------------------------- shapes
def obj(name, bm=None, mat=None, smooth=35):
    m = bpy.data.meshes.new(name)
    if bm: bm.to_mesh(m); bm.free()
    o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o)
    if mat: m.materials.append(mat)
    if smooth: shade(o, smooth)
    return o
def shade(o, angle=35):
    me = o.data
    for p in me.polygons: p.use_smooth = True
    if angle < 180:
        bm = bmesh.new(); bm.from_mesh(me)
        for e in bm.edges: e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle))
        bm.to_mesh(me); bm.free()
    return o
def curve(pts, n=8):
    """a smooth line through points; a point written twice is a corner"""
    P = [np.array(p, float) for p in pts]; out = []; seg = []
    runs = [[P[0]]]
    for a, b in zip(P, P[1:]):
        if np.allclose(a, b): runs.append([b])
        else: runs[-1].append(b)
    for r in runs:
        if len(r) < 3: out += r if not out or not np.allclose(out[-1], r[0]) else r[1:]; continue
        q = [2 * r[0] - r[1]] + r + [2 * r[-1] - r[-2]]; s = []
        for i in range(1, len(q) - 2):
            a, b, c, d = q[i - 1:i + 3]
            for t in np.arange(n) / n: s.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        s.append(r[-1]); out += s if not out or not np.allclose(out[-1], s[0]) else s[1:]
    return np.array(out)
LITE = 1.      # less than 1: fewer faces, for what goes to the game
def lathe(name, prof, mat, seg=72, uv=None, warp=None, smooth=40, n=6):
    """prof: (radius, height) from the axis below, outside, to the axis above. uv: (h0, h1): the wrap picture lies between these heights (h1 above), or 'top': the picture is seen from above, its half width = the largest radius"""
    seg = max(16, int(seg * LITE / 2) * 2) if seg > 24 else seg; n = max(2, round(n * LITE))
    P = curve(prof, n); bm = bmesh.new(); L = bm.loops.layers.uv.new('uv'); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; R = P[:, 0].max(); rings = []
    for r, z in P: rings.append([bm.verts.new((0, 0, z))] if r < 1e-5 else [bm.verts.new((r * math.cos(2 * pi * i / seg), r * math.sin(2 * pi * i / seg), z)) for i in range(seg)])
    def at(k, i, r, z):
        if uv == 'top': a = 2 * pi * i / seg; return (.5 + r / R / 2 * math.cos(a), .5 + r / R / 2 * math.sin(a))
        if uv: return (i / seg, (z - uv[0]) / (uv[1] - uv[0]))
        return (i / seg, d[k] / d[-1])
    for k in range(len(P) - 1):
        A, B = rings[k], rings[k + 1]
        for i in range(seg):
            j = (i + 1) % seg; q = [(A[i % len(A)], k, i), (A[j % len(A)], k, i + 1), (B[j % len(B)], k + 1, i + 1), (B[i % len(B)], k + 1, i)]
            if len(A) == 1: q.pop(1)
            if len(B) == 1: q.pop(-1)
            if len({v for v, *_ in q}) < 3: continue
            try: f = bm.faces.new([v for v, *_ in q])
            except ValueError: continue
            for l, (v, kk, ii) in zip(f.loops, q): l[L].uv = at(kk, ii, *P[kk])
    if warp:
        for v in bm.verts: v.co = warp(v.co)
    return obj(name, bm, mat, smooth)
def box(name, size, mat, bevel=.002, seg=3, at=(0, 0, 0), faces=None, crown=0):
    """at: middle of the bottom. Pictures: 'uv' lies over each side as seen from outside; faces: {'top'|'front'|'back'|'left'|'right'|'bottom': material}"""
    w, d, h = size; bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector((v.co.x * w, v.co.y * d, v.co.z * h))
    names = {}; mats = [mat]; 
    for f in bm.faces:
        n = f.normal; k = 'top' if n.z > .5 else 'bottom' if n.z < -.5 else 'front' if n.y < -.5 else 'back' if n.y > .5 else 'right' if n.x > .5 else 'left'
        if faces and k in faces:
            if faces[k] not in mats: mats.append(faces[k])
            f.material_index = mats.index(faces[k])
    if bevel: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(size) * .49), segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
    bm.normal_update(); L = bm.loops.layers.uv.new('uv')
    for f in bm.faces:
        n = f.normal; a = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            x, y, z = l.vert.co.x / w + .5, l.vert.co.y / d + .5, l.vert.co.z / h + .5; l[L].uv = (x, y) if a == 2 else ((x if n.y < 0 else 1 - x), z) if a == 1 else ((y if n.x > 0 else 1 - y), z)
    for v in bm.verts:
        if crown and v.co.z > 0: v.co.z += crown * (1 - (2 * v.co.x / w) ** 2) * (1 - (2 * v.co.y / d) ** 2)
        v.co += Vector((at[0], at[1], at[2] + h / 2))
    o = obj(name, bm, None, 30)
    for m in mats: o.data.materials.append(m)
    return o
def prism(name, outline, h, mat, bevel=.001, seg=2, at=(0, 0, 0), top=None):
    """an outline in x, y pulled up; its top shows the picture over its bounding box"""
    P = np.array(outline, float); lo, hi = P.min(0), P.max(0); bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x, y, 0)) for x, y in P]); f.normal_update()
    if f.normal.z > 0: f.normal_flip()
    e = bmesh.ops.extrude_face_region(bm, geom=[f]); [setattr(v.co, 'z', h) for v in e['geom'] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel: bmesh.ops.bevel(bm, geom=[q for q in bm.edges if len(q.link_faces) == 2 and q.calc_face_angle(0) > .9 and abs(q.verts[0].co.z - q.verts[1].co.z) < h * .5], offset=bevel, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
    L = bm.loops.layers.uv.new('uv'); bm.normal_update()
    for g in bm.faces:
        for l in g.loops: l[L].uv = ((l.vert.co.x - lo[0]) / (hi[0] - lo[0]), (l.vert.co.y - lo[1]) / (hi[1] - lo[1]))
        if top and g.normal.z > .9: g.material_index = 1
    for v in bm.verts: v.co += Vector(at)
    bmesh.ops.triangulate(bm, faces=[g for g in bm.faces if len(g.verts) > 4]); o = obj(name, bm, mat, 30)
    if top: o.data.materials.append(top)
    return o
def tube(name, pts, r, mat, seg=12, n=8, flat=1., closed=False, caps=True, up=(0, 0, 1)):
    """a rod along a line; r may be a list along it; flat squeezes it"""
    P = curve(pts, n) if n else np.array(pts, float); P = P[np.r_[True, np.linalg.norm(np.diff(P, axis=0), axis=1) > 1e-7]]; k = len(P); rr = np.interp(np.linspace(0, 1, k), np.linspace(0, 1, len(r)), r) if hasattr(r, '__len__') else np.full(k, r); T = np.gradient(P, axis=0); 
    if closed: T = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    T /= np.linalg.norm(T, axis=1)[:, None]; u = np.array(up, float); u = u - T[0] * (u @ T[0]); u = u / np.linalg.norm(u) if np.linalg.norm(u) > .05 else np.linalg.svd(T[:1])[2][-1]; bm = bmesh.new(); L = bm.loops.layers.uv.new('uv'); rings = []
    for p, t, q in zip(P, T, rr): u = u - t * (u @ t); u /= np.linalg.norm(u); v = np.cross(t, u); rings.append([bm.verts.new(p + q * (math.cos(a) * u * flat + math.sin(a) * v)) for a in np.arange(seg) * 2 * pi / seg])
    m = k if closed else k - 1
    for i in range(m):
        A, B = rings[i], rings[(i + 1) % k]
        for j in range(seg):
            f = bm.faces.new((A[j], A[(j + 1) % seg], B[(j + 1) % seg], B[j]))
            for l, q in zip(f.loops, ((j, i), (j + 1, i), (j + 1, i + 1), (j, i + 1))): l[L].uv = (q[0] / seg, q[1] / m)
    if caps and not closed: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return obj(name, bm, mat, 50)
def ball(name, r, mat, at=(0, 0, 0), scale=(1, 1, 1), sub=4, shape=None):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=8 * sub, v_segments=4 * sub, radius=r, calc_uvs=True); L = bm.loops.layers.uv.active; L.name if L else 0
    for v in bm.verts:
        if shape: v.co = shape(v.co)
        v.co = Vector((v.co.x * scale[0] + at[0], v.co.y * scale[1] + at[1], v.co.z * scale[2] + at[2]))
    o = obj(name, bm, mat, 180)
    if o.data.uv_layers: o.data.uv_layers[0].name = 'uv'
    return o
def sheet(name, w, d, mat, at=(0, 0, 0), nx=1, ny=1, shape=None, thick=0):
    bm = bmesh.new(); L = bm.loops.layers.uv.new('uv'); V = [[bm.verts.new((w * (i / nx - .5) , d * (j / ny - .5), 0)) for i in range(nx + 1)] for j in range(ny + 1)]
    for j in range(ny):
        for i in range(nx):
            f = bm.faces.new((V[j][i], V[j][i + 1], V[j + 1][i + 1], V[j + 1][i]))
            for l, q in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))): l[L].uv = (q[0] / nx, q[1] / ny)
    for v in bm.verts:
        if shape: v.co = shape(v.co)
        v.co += Vector(at)
    if thick: bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=thick)
    return obj(name, bm, mat, 40)
def thin(o):
    """as many faces as a phone needs to see for a thing of this size"""
    t = sum(len(p.vertices) - 2 for p in o.data.polygons); most = 700 + 13000 * o.dimensions.length
    if t <= most or o.get('round'): return
    m = o.modifiers.new('thin', 'DECIMATE'); m.ratio = most / t; m.use_collapse_triangulate = True; bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.modifier_apply(modifier='thin')
def place(parts, x=0, y=0, a=0, z=0, tilt=None, scale=1):
    """puts a thing (a list of objects, nested or not) where it belongs"""
    M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(a, 4, 'Z') @ (tilt or Matrix()) @ Matrix.Scale(scale, 4)
    for o in flat(parts): o.data.transform(M @ o.matrix_world); o.matrix_world = Matrix(); o.data.update()
    return parts
def flat(q): return [q] if isinstance(q, bpy.types.Object) else [o for p in q for o in flat(p)]
def lay(a, axis='X'): return Matrix.Rotation(a, 4, axis)
