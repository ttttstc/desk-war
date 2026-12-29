"""Puts a table together, lights it as the original was lit and writes what demo.js reads.
   python build.py KEY old | light | top | look OUT X Y Z TX TY TZ LENS W H SPP | bake | pack"""
import gzip, math, os, sys, time
import cv2, OpenEXR
import kit
from kit import *
import codec
from codec import R, load, comps
TMP = os.environ.get('WORK_DIR', '/tmp/places'); os.makedirs(TMP, exist_ok=True)
rd = lambda p: (lambda c: np.asarray(c['RGB'].pixels if 'RGB' in c else c['RGBA'].pixels, np.float32)[..., :3])(OpenEXR.File(p).channels())
f = lambda k, n: os.path.join(TMP, k + '_' + n)
enc = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - .055)
dec = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('N', 4)); s.view_settings.view_transform = 'Raw'
    i = s.render.image_settings; i.file_format = 'OPEN_EXR'; i.color_depth = '16'; i.exr_codec = 'ZIP'; s.cycles.max_bounces = 5; s.cycles.diffuse_bounces = 3; s.cycles.glossy_bounces = 3; s.cycles.use_adaptive_sampling = True; s.cycles.sample_clamp_indirect = 6; s.render.use_persistent_data = True; return s
class Place:
    def __init__(s, k):
        from collections import OrderedDict
        s.k = k; s.J, s.T, get = load(k); s.P, s.N, s.U, s.I = get('near'); s.far = get('far'); s.part = comps(s.P, s.I); s.cl = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'parts', k + '.npy')).astype(int)
        n = s.part.max() + 1; lo = np.full((n, 3), 9.); hi = np.full((n, 3), -9.)
        for a in range(3): np.minimum.at(lo, s.part, s.P[s.I[:, a]]); np.maximum.at(hi, s.part, s.P[s.I[:, a]])
        s.lo, s.hi = lo, hi
    def packing_room(self):
        """Stand the packing bench away from the wall. Its old shelving
        shadows are baked into the back wall, so reuse the opposite paint."""
        p, n, uv, faces = self.far
        spans = np.ptp(p[faces], axis=1)
        walls = faces[(spans[:, 0] > 4) & (spans[:, 1] > 2.5)]
        corners = np.unique(walls)
        rear, front = corners[n[corners, 2] > .99], corners[n[corners, 2] < -.99]
        assert len(rear) == len(front) == 4
        for i in rear:
            j = front[np.argmin(np.linalg.norm(p[front, :2] - p[i, :2], axis=1))]
            uv[i] = uv[j]
        p[:, 2] -= .96
    def drop(s, rule):
        c = np.zeros(s.part.max() + 1, int); c[s.part] = s.cl; q = np.array([bool(rule(c[i], s.lo[i], s.hi[i])) for i in range(len(c))]); return q[s.part]
    def mesh(s, name, q, mat, which=None):
        P, N, U, I = which or (s.P, s.N, s.U, s.I); F = I if q is None else I[q]; u, inv = np.unique(F, return_inverse=True); F = inv.reshape(-1, 3); m = bpy.data.meshes.new(name); V = np.stack([P[u, 0], -P[u, 2], P[u, 1]], 1)
        m.from_pydata(V.tolist(), [], F.tolist()); l = m.uv_layers.new(name='uv'); l.data.foreach_set('uv', U[u][F].astype(np.float32).ravel()); m.polygons.foreach_set('use_smooth', np.ones(len(m.polygons), bool)); m.normals_split_custom_set_from_vertices(np.stack([N[u, 0], -N[u, 2], N[u, 1]], 1).tolist()); m.materials.append(mat); o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o); return o
def blank(name): m = bpy.data.materials.new(name); m.use_nodes = True; m.node_tree.nodes.clear(); return m, m.node_tree.nodes, m.node_tree.links
def lit(name, p, hold, gloss=None, mirror=None):
    """a surface whose light is in its picture; leaves are cut out; what mirrors comes on top as in the game"""
    m, N, L = blank(name); t = N.new('ShaderNodeTexImage'); t.image = picture(p); e = N.new('ShaderNodeEmission'); e.inputs[1].default_value = hold; L.new(t.outputs[0], e.inputs[0]); out = N.new('ShaderNodeOutputMaterial'); s = e.outputs[0]
    if gloss:
        g = N.new('ShaderNodeTexImage'); g.image = picture(gloss, True); q = N.new('ShaderNodeSeparateColor'); L.new(g.outputs[0], q.inputs[0])
        if mirror:
            c = N.new('ShaderNodeTexImage'); c.image = picture(mirror); me = N.new('ShaderNodeMapRange'); me.inputs[1].default_value = .2; me.inputs[2].default_value = 1; L.new(q.outputs[2], me.inputs[0]); f0 = N.new('ShaderNodeMix'); f0.data_type = 'RGBA'; L.new(me.outputs[0], f0.inputs[0]); f0.inputs[6].default_value = (0, 0, 0, 1); L.new(c.outputs[0], f0.inputs[7]); p2 = N.new('ShaderNodeBsdfPrincipled'); L.new(f0.outputs[2], p2.inputs['Base Color']); L.new(me.outputs[0], p2.inputs['Metallic']); L.new(q.outputs[1], p2.inputs['Roughness']); a = N.new('ShaderNodeAddShader'); L.new(s, a.inputs[0]); L.new(p2.outputs[0], a.inputs[1]); s = a.outputs[0]
        c = N.new('ShaderNodeMath'); c.operation = 'LESS_THAN'; c.inputs[1].default_value = .1; L.new(q.outputs[2], c.inputs[0]); return m, N, L, s, c.outputs[0], out
    L.new(s, out.inputs[0]); return m
def baked(pl, leaf=False, mirror=False):
    d = R + pl.k + '/'; m, N, L, s, hole, out = lit('baked' + str(leaf), d + 'near.webp', pl.J['hold'], d + 'gloss.webp', d + 'metal.webp' if mirror else None)
    if leaf: tr = N.new('ShaderNodeBsdfTransparent'); x = N.new('ShaderNodeMixShader'); L.new(hole, x.inputs[0]); L.new(s, x.inputs[1]); L.new(tr.outputs[0], x.inputs[2]); s = x.outputs[0]
    L.new(s, out.inputs[0]); return m
def white(): m, N, L = blank('white'); d = N.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (1, 1, 1, 1); L.new(d.outputs[0], N.new('ShaderNodeOutputMaterial').inputs[0]); return m
def daylight(pl, room=True):
    s = bpy.context.scene; d = R + pl.k + '/'
    if room: p = pl.far[0][pl.far[3]]; under = (np.abs(p[..., 1]) < .003).all(1); pl.mesh('far', ~under, lit('far', d + 'far.webp', pl.J['hold']), pl.far)      # a floor of its own right under the boards would hand its old shadows on
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; N, L = w.node_tree.nodes, w.node_tree.links; b = N['Background']; t = N.new('ShaderNodeTexEnvironment'); t.image = picture(d + 'env.webp'); m = N.new('ShaderNodeMapping'); m.inputs['Scale'].default_value = (-1, 1, 1); L.new(N.new('ShaderNodeTexCoord').outputs['Generated'], m.inputs[0]); L.new(m.outputs[0], t.inputs[0]); L.new(t.outputs[0], b.inputs[0])
    l = bpy.data.lights.new('sun', 'SUN'); c = np.array(pl.J['sun']); l.energy = float(c.max() * pi); l.color = tuple(c / c.max()); l.angle = .02; o = bpy.data.objects.new('sun', l); s.collection.objects.link(o); q = pl.J['dir']; o.rotation_euler = Vector((q[0], -q[2], q[1])).to_track_quat('Z', 'Y').to_euler()
def shot(p, spp, clean=True): s = bpy.context.scene; s.cycles.samples = spp; s.cycles.use_denoising = clean; s.render.filepath = p; t = time.time(); bpy.ops.render.render(write_still=True); print('%s %.0fs' % (os.path.basename(p), time.time() - t), flush=True)
def above(set_, px):
    w, h = 2 * set_['half'][0], 2 * set_['half'][1]; c = bpy.data.cameras.new('top'); c.type = 'ORTHO'; c.ortho_scale = w; o = bpy.data.objects.new('top', c); o.location = (0, 0, set_.get('eye', 1.2)); s = bpy.context.scene; s.collection.objects.link(o); s.camera = o; s.render.resolution_x = px; s.render.resolution_y = round(px * h / w)
def props_of(pl, set_):
    for q in set_['add']():
        if not q:
            continue
        # Spline shoulders can overshoot the nominal zero. Move the whole
        # assembly, never individual pieces of the same prop.
        parts, x, z, yaw, *support = q
        base = min(v.co.z for o in flat(parts) for v in o.data.vertices)
        place(parts, x, -z, math.radians(yaw), (support[0] if support else 0) - base)

def main(k, what, *a):
    from sets import SETS
    q = SETS[k]; pl = Place(k); s = reset(); plane = np.isin(pl.cl, q['plane']); body = plane | np.isin(pl.cl, q['legs']); leaf = np.zeros(len(pl.I), bool); n = pl.J['near']; leaf[n['tris'] - n['leaf']:] = True; PX = q.get('px', 2480)
    if k == 'shelves' and what in ('newlight', 'look', 'bake', 'pack'):
        pl.packing_room()
    def things(keep): o = [pl.mesh('things', keep & ~body & ~leaf, baked(pl, False, what == 'look')), pl.mesh('leaves', keep & ~body & leaf, baked(pl, True))]; return o
    if what == 'old': pl.mesh('plane', plane, lit('b', R + k + '/near.webp', pl.J['hold'])); above(q, PX); s.world = bpy.data.worlds.new('w'); s.world.color = (0, 0, 0); shot(f(k, 'old.exr'), 1, False)
    if what in ('light', 'newlight'):
        pl.mesh('plane', plane, white()); o = [pl.mesh('legs', body & ~plane, baked(pl))]
        if what == 'light': o += things(np.ones(len(pl.I), bool))
        else: o += things(pl.drop(q['keep'])); b = set(bpy.data.objects); props_of(pl, q); o += [x for x in bpy.data.objects if x not in b]
        daylight(pl); o.append(bpy.data.objects['far']); [setattr(x, 'visible_camera', False) for x in o]; above(q, int(a[0]) if a else PX // 2); shot(f(k, what + '.exr'), int(a[1]) if len(a) > 1 else 32)
    if what == 'top': top(k, q)
    if what == 'pack': pack(k, q, pl)
    if what == 'bake': bake(k, q, pl, plane, body, leaf, things, *a)
    if what == 'look':
        import json
        keep = pl.drop(q['keep']); d = R + k + '/'; m = surface('topmap', f(k, 'albedo.png'), .5, uneven=0); o = pl.mesh('plane', plane, m); u = o.data.uv_layers['uv'].data; w, h = q['half']
        for l in o.data.loops: c = o.data.vertices[l.vertex_index].co; u[l.index].uv = ((c.x / w + 1) / 2, (c.y / h + 1) / 2)
        pl.mesh('legs', body & ~plane, baked(pl)); things(keep); props_of(pl, q); daylight(pl); out, x, y, z, tx, ty, tz, lens, W, H, spp = a; c = bpy.data.cameras.new('c'); c.lens = float(lens); c.clip_start = .01; o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o; e = Vector((float(x), -float(z), float(y))); t = Vector((float(tx), -float(tz), float(ty))); o.location = e; o.rotation_euler = (t - e).to_track_quat('-Z', 'Y').to_euler(); c.dof.use_dof = 'DOF' in os.environ; c.dof.focus_distance = (t - e).length; c.dof.aperture_fstop = float(os.environ.get('DOF', 4)); s.render.resolution_x, s.render.resolution_y = int(W), int(H); s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGB'; s.render.image_settings.color_depth = '8'; shot(out, int(spp))
def glass(k, see):
    """clear things go to the game as they are: places, normals and a tint for each corner"""
    P, N, C = [], [], []
    for o in see:
        m = o.data; m.calc_loop_triangles(); t = np.array([x.loops for x in m.loop_triangles]).ravel(); v = np.array([l.vertex_index for l in m.loops])[t]; co = np.array([x.co for x in m.vertices])[v]; cn = np.empty(len(m.loops) * 3, np.float32); m.corner_normals.foreach_get('vector', cn); P.append(co); N.append(cn.reshape(-1, 3)[t]); C.append(np.tile(np.array(m.materials[0]['tint']), (len(co), 1)))
    g = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1); np.savez(f(k, 'clear.npz'), P=g(np.concatenate(P)) if P else np.zeros((0, 3)), N=g(np.concatenate(N)) if P else np.zeros((0, 3)), C=np.concatenate(C) if P else np.zeros((0, 4)))
def balance_uv(mesh, uv):
    """Undo per-axis stretching by Smart Project before packing the islands.

    Estimate metres per UV unit from the two tangents of each triangle. Weight
    by physical area so the thousands of tiny rice grains cannot skew a panel.
    """
    pos = np.empty(len(mesh.vertices) * 3, np.float32)
    ids = np.empty(len(mesh.loops), np.int32)
    mesh.vertices.foreach_get('co', pos)
    mesh.loops.foreach_get('vertex_index', ids)
    p = pos.reshape(-1, 3)[ids].reshape(-1, 3, 3)
    p = p[:, 1:] - p[:, :1]
    tex = uv.reshape(-1, 3, 2)
    a = tex[:, 1:] - tex[:, :1]
    area = np.linalg.norm(np.cross(p[:, 0], p[:, 1]), axis=1)
    valid = (area > 1e-10) & (np.abs(np.linalg.det(a)) > 1e-12)
    tangents = np.linalg.solve(a[valid], p[valid])
    density = np.linalg.norm(tangents, axis=2)
    weights = area[valid]
    for axis in (0, 1):
        order = density[:, axis].argsort()
        mid = np.searchsorted(np.cumsum(weights[order]), .5 * weights.sum())
        uv[:, axis] *= density[order[mid], axis]


def bake(k, q, pl, plane, body, leaf, things, *a):
    """every new thing on one picture: its own colour, the light that falls on it, how it shines. The board of the table takes the lower part of the same picture"""
    N_, LO, spp = 4096, 2048, int(a[0]) if a else 64; w, h = q['half']; bw = q.get('board_px', 2480); bh = round(bw * h / w); room = 1 - (bh + 12) / N_; s = bpy.context.scene; old = set(bpy.data.objects); kit.LITE = .6; props_of(pl, q); bpy.context.view_layer.update(); new = [o for o in bpy.data.objects if o not in old]; [thin(o) for o in new]; see = [o for o in new if o.data.materials[0].name.startswith('clear_')]; new = [o for o in new if o not in see]; glass(k, see)
    for o in new:
        if not o.data.uv_layers: o.data.uv_layers.new(name='uv')
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in new]; bpy.context.view_layer.objects.active = new[0]; bpy.ops.object.convert(target='MESH'); bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = 'add'; me = o.data; b = me.uv_layers.new(name='bake'); me.uv_layers.active = b; b.active_render = False; me.uv_layers['uv'].active_render = True
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0, area_weight=.2, scale_to_bounds=False); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    n = len(me.loops); uv = np.empty(n * 2, np.float32); me.uv_layers['bake'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    balance_uv(me, uv)
    uv[:, 1] /= room; me.uv_layers['bake'].data.foreach_set('uv', uv.ravel()); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=False, scale=True, margin_method='FRACTION', margin=.0016, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')
    me.uv_layers['bake'].data.foreach_get('uv', uv.ravel()); u2 = np.empty(n * 2, np.float32); me.uv_layers['bake'].data.foreach_get('uv', u2); uv = u2.reshape(-1, 2); uv[:, 1] = uv[:, 1] * room + 1 - room; me.uv_layers['bake'].data.foreach_set('uv', uv.ravel()); print('tris', len(me.polygons), flush=True)
    tri = np.empty(len(me.polygons) * 3, np.int32); me.polygons.foreach_get('vertices', tri); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); cn = np.empty(n * 3, np.float32); me.corner_normals.foreach_get('vector', cn); co = co.reshape(-1, 3)[tri]; cn = cn.reshape(-1, 3); g = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1); np.savez(f(k, 'add.npz'), P=g(co), N=g(cn), U=uv)
    pl.mesh('legs', body & ~plane, baked(pl)); things(pl.drop(q['keep'])); m = surface('topmap', f(k, 'albedo.png'), .5, uneven=0); t = pl.mesh('plane', plane, m); u = t.data.uv_layers['uv'].data
    for l in t.data.loops: c = t.data.vertices[l.vertex_index].co; u[l.index].uv = ((c.x / w + 1) / 2, (c.y / h + 1) / 2)
    daylight(pl); [setattr(x, 'select', False) for x in ()]; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; mats = [x for x in me.materials if x]
    def run(name, px, kind, n_, **kw):
        i = bpy.data.images.new(name, px, px, alpha=False, float_buffer=True); i.colorspace_settings.name = 'Non-Color'
        for x in mats: nn = x.node_tree.nodes; t_ = nn.get('BAKE') or nn.new('ShaderNodeTexImage'); t_.name = 'BAKE'; t_.image = i; nn.active = t_
        s.cycles.samples = n_; t0 = time.time(); me.uv_layers.active = me.uv_layers['bake']; bpy.ops.object.bake(type=kind, margin=6, use_clear=True, **kw); v = np.empty(px * px * 4, np.float32); i.pixels.foreach_get(v); print(name, '%.0fs' % (time.time() - t0), flush=True); bpy.data.images.remove(i); return v.reshape(px, px, 4)[::-1, :, :3]
    metal = {x.name: x.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value for x in mats}; bs = [x.node_tree.nodes['Principled BSDF'] for x in mats]
    rough = run('rough', LO, 'ROUGHNESS', 4); [setattr(b_.inputs['Metallic'], 'default_value', 0) for b_ in bs]; alb = run('albedo', N_, 'DIFFUSE', 6, pass_filter={'COLOR'}); [setattr(b_.inputs['Metallic'], 'default_value', metal[x.name]) for b_, x in zip(bs, mats)]
    for b_, x in zip(bs, mats): e = x.node_tree.nodes.new('ShaderNodeEmission'); v = metal[x.name]; e.inputs[0].default_value = (v, v, v, 1); out = next(n_ for n_ in x.node_tree.nodes if n_.type == 'OUTPUT_MATERIAL'); x['back'] = 1; x.node_tree.links.new(e.outputs[0], out.inputs[0])
    met = run('metal', LO, 'EMIT', 1); wh = {}
    for b_, x in zip(bs, mats): out = next(n_ for n_ in x.node_tree.nodes if n_.type == 'OUTPUT_MATERIAL'); x.node_tree.links.new(b_.outputs[0], out.inputs[0])
    ao = run('ao', LO // 2, 'AO', 24); light = run('light', LO, 'DIFFUSE', spp, pass_filter={'DIRECT', 'INDIRECT'}); np.savez(f(k, 'maps.npz'), rough=rough[..., 0].astype(np.float16), alb=alb.astype(np.float16), met=met[..., 0].astype(np.float16), ao=ao[..., 0].astype(np.float16), light=light.astype(np.float16))
def top(k, q):
    """the board without the old shadows: picture / light; what lay under things is laid again from other parts of the same boards"""
    L, E = rd(f(k, 'old.exr')), rd(f(k, 'light.exr')); h, w = L.shape[:2]; E = cv2.resize(E, (w, h), interpolation=cv2.INTER_CUBIC); e = E.mean(2); lum = L.mean(2); A = L / np.maximum(E, .02); mm = w / (2000 * q['half'][0]); B = lambda a, r: cv2.GaussianBlur(a.astype(np.float32), (0, 0), r * mm); D = lambda m, r: cv2.dilate(m.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (max(1, int(2 * r * mm)) | 1,) * 2)) > 0
    on = D(~D(~(lum > 0), .1), .6) & (lum > 0) | (lum > 0); on = ~D(~(cv2.morphologyEx((lum > 0).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((9, 9))) > 0), .8); good = on & (e > np.percentile(e[on], 70)); mean = np.median(A[good], 0)
    c = np.stack([B(A[..., i] * on, 7) / np.maximum(B(on, 7), .05) / mean[i] for i in range(3)], -1); r = c.mean(2); t = np.abs(c / np.maximum(r, .01)[..., None] - 1).max(2); bad = on & ((r < q.get('dim', .72)) | (r > 1.45) | (e < .04) | (lum < .008) | (t > .16)); bad = D(cv2.morphologyEx(bad.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5))) > 0, 4)
    l = B(np.log(np.maximum(e, .02)), .4); g = cv2.magnitude(cv2.Sobel(l, cv2.CV_32F, 1, 0), cv2.Sobel(l, cv2.CV_32F, 0, 1)); edge = D(g > .55 / mm, 1.1); ok = on & ~bad
    m = ok & ~edge; sunny = e > .55 * np.percentile(e[on], 85); flat = np.zeros_like(A)
    for z in (sunny, ~sunny):
        u = m & z; fl = np.stack([B(A[..., i] * u, 24) / np.maximum(B(u, 24), 1e-3) for i in range(3)], -1); flat = np.where(z[..., None], fl, flat)
    mean = A[m].mean(0); A = np.where(ok[..., None], A * (mean / np.maximum(flat, .02)), 0); A = np.clip(A, 0, 4); out = np.zeros_like(A); rng = np.random.default_rng(3); X = lambda v: int(round((v / q['half'][0] + 1) / 2 * w)); Z = lambda v: int(round((v / q['half'][1] + 1) / 2 * h))
    for x0, x1, z0, z1, ax in q['boards']:
        x0, x1, z0, z1 = max(0, X(x0)), min(w, X(x1)), max(0, Z(z0)), min(h, Z(z1)); I = A[z0:z1, x0:x1]; V = m[z0:z1, x0:x1]
        if ax == 'z': I, V = I.transpose(1, 0, 2), V.T
        hh, ww = V.shape; pad = int(3 * mm); acc = np.zeros((hh, ww), np.float32); o = np.zeros((hh, ww, 3), np.float32)
        def lay(src, val, soft):
            nonlocal acc, o
            v = cv2.erode(val.astype(np.uint8), np.ones((2 * soft + 1,) * 2), borderType=cv2.BORDER_CONSTANT, borderValue=1).astype(np.float32); v = cv2.GaussianBlur(v, (0, 0), soft * .5); a = (v * (1 - acc)) * val; o += a[..., None] * src; acc += a
        lay(I, V, max(1, int(.5 * mm)))
        for n in range(160):
            left = acc < .985
            if left.mean() < 1e-4: break
            best = None
            for _ in range(24):
                dx = int(rng.integers(-ww + 1, ww)); dy = int(rng.integers(-hh // 2, hh // 2)) if ax == 'any' else 0; fl = bool(rng.integers(2))
                if abs(dx) + abs(dy) < 25 * mm: continue
                J = V[:, ::-1] if fl else V; W_ = np.zeros_like(V); W_[max(0, -dy):hh - max(0, dy), max(0, -dx):ww - max(0, dx)] = J[max(0, dy):hh - max(0, -dy), max(0, dx):ww - max(0, -dx)]; sc = (W_ & left).sum()
                if best is None or sc > best[0]: best = (sc, dx, dy, fl, W_)
            _, dx, dy, fl, W_ = best; J = I[:, ::-1] if fl else I; S_ = np.zeros_like(I); S_[max(0, -dy):hh - max(0, dy), max(0, -dx):ww - max(0, dx)] = J[max(0, dy):hh - max(0, -dy), max(0, dx):ww - max(0, -dx)]; lay(S_, W_, pad if n < 100 else 1)
        o = np.where(acc[..., None] > .02, o / np.maximum(acc, .02)[..., None], mean); out[z0:z1, x0:x1] = o.transpose(1, 0, 2) if ax == 'z' else o
    lift = max(1., float(np.percentile(out.mean(2), 95)) / .8); out = out / lift; np.save(f(k, 'lift.npy'), lift)
    img = (enc(out) * 255 + .5).astype(np.uint8); cv2.imwrite(f(k, 'albedo.png'), img[..., ::-1]); cv2.imwrite(f(k, 'albedo_raw.png'), (enc(np.clip(A * m[..., None], 0, 1)) * 255).astype(np.uint8)[..., ::-1]); print('left', float((acc < .5).mean()))
def smooth(light):
    """takes the noise out of the baked light (Open Image Denoise, the filter for light maps)"""
    import oidn
    a = np.ascontiguousarray(light.astype(np.float32)); r = np.zeros_like(a); h, w = a.shape[:2]; d = oidn.NewDevice(); oidn.CommitDevice(d); t = oidn.NewFilter(d, 'RTLightmap'); oidn.SetSharedFilterImage(t, 'color', a, oidn.FORMAT_FLOAT3, w, h); oidn.SetSharedFilterImage(t, 'output', r, oidn.FORMAT_FLOAT3, w, h); oidn.CommitFilter(t); oidn.ExecuteFilter(t); print('oidn', oidn.GetDeviceError(d)); oidn.ReleaseFilter(t); oidn.ReleaseDevice(d); return r
def pack(k, q, pl, name=None):
    """adds the new table to mirror/9/tables: its own mesh and pictures, everything else is read from the old one"""
    import json
    from PIL import Image
    name = q['name']; d = os.path.join(R, name); os.makedirs(d, exist_ok=True); J, T = pl.J, pl.T; n = J['near']; N_ = 4096; w, h = q['half']; bw = q.get('board_px', 2480); bh = round(bw * h / w); H = J['hold']; A = np.load(f(k, 'add.npz')); M = np.load(f(k, 'maps.npz')); up = lambda a, m=cv2.INTER_CUBIC: cv2.resize(a.astype(np.float32), (N_, N_), interpolation=m)
    plane = np.isin(pl.cl, q['plane']); fn = np.cross(pl.P[pl.I[:, 1]] - pl.P[pl.I[:, 0]], pl.P[pl.I[:, 2]] - pl.P[pl.I[:, 0]]); fn = np.abs(fn[:, 1]) / np.maximum(np.linalg.norm(fn, axis=1), 1e-12); ys = pl.P[pl.I][..., 1]; board = plane & (fn > .8) & (ys.min(1) > -.004) & (ys.max(1) < .004); inside = (np.abs(pl.P[pl.I][..., 0]).max(1) <= w + 1e-4) & (np.abs(pl.P[pl.I][..., 2]).max(1) <= h + 1e-4); keep = (pl.drop(q['keep']) | plane | np.isin(pl.cl, q['legs'])) & ~(board & inside); i = np.arange(len(pl.I)); hi = i < n['hi']; leaf = i >= n['tris'] - n['leaf']; way = (i >= n['tris'] - n['leaf'] - n['way']) & ~leaf; low = ~hi & ~way & ~leaf; order = [keep & hi, keep & low & ~hi, keep & way, keep & leaf]; assert (hi & way).sum() == 0 and (hi & leaf).sum() == 0; I0 = np.concatenate([pl.I[o] for o in order])
    # light over the board, then over the things
    light = smooth(M['light']); L = up(light) * np.clip(M['alb'].astype(np.float32), 0, 1); e = cv2.resize(rd(f(k, 'newlight.exr')), (bw, bh), interpolation=cv2.INTER_CUBIC); alb = cv2.resize(cv2.imread(f(k, 'albedo.png'))[..., ::-1], (bw, bh), interpolation=cv2.INTER_AREA) / 255.; L[N_ - bh:, :bw] = np.maximum(e, 0) * dec(alb) * float(np.load(f(k, 'lift.npy')))
    near = (enc(np.clip(L / H, 0, 1)) * 255 + .5).astype(np.uint8); G = 2048; g = np.zeros((G, G, 3), np.float32); g[..., 0] = np.clip(cv2.resize(M['ao'].astype(np.float32), (G, G)) * 1.1, 0, 1); g[..., 1] = M['rough']; g[..., 2] = .2 + .8 * M['met']; b0, b1 = int((N_ - bh) * G / N_), int(bw * G / N_) + 1; old = np.asarray(Image.open(os.path.join(R, k, 'gloss.webp')).convert('RGB'))
    lum = cv2.resize(alb.mean(2).astype(np.float32), (b1, G - b0)); g[b0:, :b1, 0] = 1; g[b0:, :b1, 1] = np.clip(q.get('board_rough', .5) + (.5 - lum) * .5, .2, .9); g[b0:, :b1, 2] = .2; gloss = (np.clip(g, 0, 1) * 255 + .5).astype(np.uint8); a = cv2.resize(M['alb'].astype(np.float32), (1024, 1024), interpolation=cv2.INTER_AREA); mm = cv2.resize(M['met'].astype(np.float32), (1024, 1024), interpolation=cv2.INTER_AREA)[..., None]; metal = (enc(np.clip(np.where(mm > .02, a, 0), 0, 1)) * 255 + .5).astype(np.uint8)
    for x, p, Q in ((near, 'near', 90), (cv2.resize(near, (2048, 2048), interpolation=cv2.INTER_AREA), 'near-s', 86), (gloss, 'gloss', 84), (metal, 'metal', 80)): Image.fromarray(x).save(os.path.join(d, p + '.webp'), quality=Q, method=6)
    # shapes
    tp = clipped(pl.P[pl.I[board]], w, h).reshape(-1, 3); tp[:, 1] += .0003 * (~inside[board]).any(); tn = np.tile([0., 1, 0], (len(tp), 1)); tu = np.stack([(tp[:, 0] / w + 1) / 2 * bw / N_, 1 - (N_ - bh + (tp[:, 2] / h + 1) / 2 * bh) / N_], 1); P, N, U = (np.concatenate(v) for v in ((tp, A['P']), (tn, A['N']), (tu, A['U']))); size = float(np.abs(P).max()) * 1.0001; qp = np.round(P / size * 32767).astype(np.int16); qn = np.round(N * 127).astype(np.int8); qu = np.round(np.clip(U, 0, 1) * 65535).astype(np.uint16); key = np.concatenate([qp.astype(np.int32), qn.astype(np.int32), qu.astype(np.int32)], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); F = inv.reshape(-1, 3); z = lambda a, t: np.concatenate([a, np.zeros((len(a), 1), t)], 1); area = np.linalg.norm(np.cross(P.reshape(-1, 3, 3)[:, 1] - P.reshape(-1, 3, 3)[:, 0], P.reshape(-1, 3, 3)[:, 2] - P.reshape(-1, 3, 3)[:, 0]), axis=1); F = F[area > 1e-10]
    c = np.load(f(k, 'clear.npz')); cp = np.round(c['P'] / size * 32767).clip(-32767, 32767).astype(np.int16); cq = np.concatenate([cp.astype(np.int32), np.round(c['N'] * 127).astype(np.int32), np.round(c['C'] * 255).astype(np.int32)], 1); _, cf, ci = np.unique(cq, axis=0, return_index=True, return_inverse=True)
    # how high everything stands
    # Build collision from the retained and new meshes only. The parent height
    # field can include e.g. books and a raised shelf above a now empty desk.
    nx, nz, cell = J['field']
    on = T['on']
    def surface_height(vertices, faces):
        return heights(vertices, faces, nx, nz, cell)
    h1 = surface_height(pl.P, np.concatenate([pl.I[keep & hi], pl.I[board]]))
    h1 = np.maximum(h1, surface_height(P, np.arange(len(P)).reshape(-1, 3)[area > 1e-10]))
    if len(c['P']):
        h1 = np.maximum(h1, surface_height(c['P'], np.arange(len(c['P'])).reshape(-1, 3)))
    hh = np.round(np.clip(h1, 0, 3.2) * 1e4).astype(np.int16)
    # Keep the existing position, normal and UV quantization. WebGL accepts
    # 16-bit index buffers whenever all referenced vertices fit.
    def indices(a):
        return a.astype('<u2' if a.max(initial=0) < 65535 else '<u4').ravel()

    parts = dict(neari=indices(I0), addp=z(qp[first], np.int16).ravel(),
                 addn=z(qn[first], np.int8).ravel(), addu=qu[first].ravel(), addi=indices(F),
                 clearp=z(cp[cf], np.int16).ravel(),
                 clearn=z(cq[cf, 3:6].astype(np.int8), np.int8).ravel(),
                 clearc=cq[cf, 6:].astype(np.uint8).ravel(), cleari=indices(ci),
                 h=hh.ravel(), on=on)
    if k == 'shelves':
        # Only the room positions and UVs differ from the original, not the
        # texture, indices or normals. demo.js reads these overrides first.
        p, _, uv, _ = pl.far
        assert np.abs(p).max() <= J['far']['size']
        parts['farp'] = z(np.round(p / J['far']['size'] * 32767).astype('<i2'), np.int16).ravel()
        parts['faru'] = np.round(uv * 65535).astype('<u2').ravel()
    out = bytearray()
    tab = {}
    for key, v in parts.items():
        out.extend(bytes(-len(out) % 4))
        tab[key] = [len(out), int(v.size), v.dtype.str]
        out.extend(v.tobytes())
    with open(os.path.join(d, 'shape.bin'), 'wb') as stream:
        stream.write(gzip.compress(out, compresslevel=9, mtime=0))
    c = [int(o.sum()) for o in order]; jj = {**J, 'base': k, 'compression': 'gzip', 'tab': tab, 'near': {**n, 'tris': sum(c), 'hi': c[0], 'way': c[2], 'leaf': c[3]}, 'add': {'size': size, 'n': len(first), 'tris': len(F), 'hi': len(F), 'leaf': 0, 'way': 0}, 'clear': {'n': int(len(cf))}}; jj.pop('far'); json.dump(jj, open(os.path.join(d, 'table.json'), 'w')); print(name, {x: os.path.getsize(os.path.join(d, x)) // 1024 for x in os.listdir(d)}); Image.fromarray(near[::4, ::4]).save(f(k, 'atlas.png'))
def clipped(A, w, h):
    """triangles cut off at the border of the new picture"""
    out = []
    for t in A:
        p = [np.array(v, float) for v in t]
        for a, lim, sg in ((0, w, 1), (0, w, -1), (2, h, 1), (2, h, -1)):
            q = []
            for u, v in zip(p, p[1:] + p[:1]):
                du, dv = lim - sg * u[a], lim - sg * v[a]
                if du >= 0: q.append(u)
                if (du >= 0) != (dv >= 0): q.append(u + (v - u) * du / (du - dv))
            p = q
            if not p: break
        out += [(p[0], p[i], p[i + 1]) for i in range(1, len(p) - 1)]
    return np.array(out)
def heights(P, F, nx, nz, cell):
    H = np.zeros((nz, nx)); A = P[F]; m = np.ceil(np.linalg.norm(np.ptp(A, axis=1), axis=1) / (cell * .6)).astype(int).clip(1, 600)
    for n in np.unique(m):
        i, j = np.meshgrid(np.arange(n + 1), np.arange(n + 1)); s = i + j <= n; b = np.stack([i[s], j[s], n - i[s] - j[s]], 1) / n
        for t in np.array_split(np.nonzero(m == n)[0], max(1, (m == n).sum() * len(b) // 2000000 + 1)):
            p = np.einsum('bk,tkc->tbc', b, A[t]).reshape(-1, 3); x = np.floor(p[:, 0] / cell + nx / 2).astype(int); y = np.floor(p[:, 2] / cell + nz / 2).astype(int); ok = (x >= 0) & (x < nx) & (y >= 0) & (y < nz); np.maximum.at(H, (y[ok], x[ok]), p[ok, 1])
    return H
if __name__ == '__main__': main(*sys.argv[1:])
