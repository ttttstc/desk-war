"""Backgrounds of the pages: the tables as they stand, with a battle on them. python poster.py NAME OUT W H SPP   (men.mjs and frames.py first)"""
import sys, os; from build import *; from sets import SETS; import units as U
W = os.environ['WORK_DIR']
# units: name, x, z, heading in degrees, turret, gun; men: pose, x, z, heading; fire: picture, x, y, z, size, light
SHOTS = {
    'lobby': dict(table='table', eye=(-.06, .072, .475), to=(.075, .054, .0), lens=30, stop=11, focus=.27, exposure=.05,
        units=[('ztz99a', .115, .255, 212, -14, .03, .0088), ('ztz100', .16, .133, 205, -14, .05), ('pgz09', -.045, .05, 200, 8, .55), ('phl191', .0, -.109, 200, 0, .45)],
        men=[('prone', -.012, .285, 205), ('kneel', -.02, .225, 195), ('run0', .245, .16, 205), ('run1', .20, .175, 200), ('ready', .055, .155, 190), ('aim', .075, .135, 200), ('tube', -.09, .20, 190)],
        fire=[('explosion_big_16', .115, .085, -.09, .24, 1.6), ('explosion_big_12', -.27, .07, -.16, .20, .8), ('explosion_a_9', .27, .03, .0, .09, .4)]),
    'maps': dict(table='workshop', eye=(.02, .085, .39), to=(.13, .055, .0), lens=28, stop=11, focus=.30, exposure=.1,
        units=[('leopard', .165, .165, 206, -16, .04), ('skyranger', .02, .11, 190, 10, .35), ('pzh2000', .33, -.02, 205, 0, .3)],
        men=[('prone', .034, .215, 195), ('kneel', .079, .192, 190), ('run0', .234, .131, 200), ('run1', .262, .105, 205), ('aim', -.05, .20, 185)],
        fire=[('explosion_big_16', .07, .07, -.14, .22, 1.2), ('explosion_a_9', .30, .035, .06, .10, .3)]),
    'campaigns': dict(table='kids', eye=(-.02, .10, .465), to=(.10, .041, .025), lens=28, stop=11, focus=.30, exposure=.0,
        units=[('challenger', -.024, .195, 206, -18, .04, .0095), ('leclerc', .25, .055, 202, 0, .05), ('stormer', -.188, .024, 195, 10, .2)],
        men=[('prone', .02, .275, 200, .0095), ('tube', -.083, .215, 185, .0095), ('run0', .12, .235, 200), ('run1', .155, .22, 205), ('kneel', -.055, .17, 190)],
        fire=[('explosion_big_16', .035, .075, -.12, .22, 1.2), ('explosion_a_9', .24, .035, -.03, .10, .3)]),
    'army': dict(table='kitchen', wall=(74, 92, 84), eye=(.16, .111, .43), to=(.22, .035, .035), lens=28, stop=11, focus=.24, exposure=.2,
        units=[('abrams', .242, .10, 212, -14, .04), ('himars', .34, .0, 200, 0, .3), ('bradley', .123, -.04, 195, 10, .05)],
        men=[('kneel', .145, .175, 190), ('run0', .25, .186, 200), ('run1', .205, .185, 205), ('ready', .12, .115, 185)],
        fire=[('explosion_big_16', .10, .08, -.16, .22, 1.2), ('explosion_a_9', .33, .035, .07, .10, .3)]),
    'squad': dict(table='shelves', eye=(.008, .092, .29), to=(.046, .028, -.095), lens=28, stop=11, focus=.24, exposure=.1,
        units=[('t90m', .093, -.052, 206, -14, .04, 0)],
        men=[('prone', .04, .052, 200, 0), ('kneel', .0, .03, 190, 0), ('run0', .075, .045, 200, 0), ('run1', .095, .066, 205, 0), ('aim', .045, .0, 190, 0), ('tube', -.072, .064, 185, 0), ('ready', -.005, -.052, 185, 0)],
        fire=[('explosion_big_16', .0, .135, -.27, .20, 1.0)]),
}
def fire(n, x, y, z, size, power, cam):
    m = bpy.data.materials.new('f_' + n); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear(); t = N.new('ShaderNodeTexImage'); t.image = picture(os.path.join(W, n + '.png')); e = N.new('ShaderNodeEmission'); g = N.new('ShaderNodeGamma'); g.inputs[1].default_value = 1.15; L.new(t.outputs[0], g.inputs[0]); L.new(g.outputs[0], e.inputs[0]); e.inputs[1].default_value = float(os.environ.get('FIRE', 3.2)); c = N.new('ShaderNodeBsdfTransparent'); x_ = N.new('ShaderNodeMixShader'); L.new(t.outputs[1], x_.inputs[0]); L.new(c.outputs[0], x_.inputs[1]); L.new(e.outputs[0], x_.inputs[2]); L.new(x_.outputs[0], N.new('ShaderNodeOutputMaterial').inputs[0])
    o = sheet('fire', size, size, m); at = Vector((x, -z, y)); o.matrix_world = Matrix.Translation(at) @ (cam - at).to_track_quat('Z', 'Y').to_matrix().to_4x4(); l = bpy.data.lights.new('fl', 'POINT'); l.energy = power; l.color = (1, .46, .16); l.shadow_soft_size = size * .2; q = bpy.data.objects.new('fl', l); q.location = at + (cam - at).normalized() * size * .25; bpy.context.scene.collection.objects.link(q)
def shoot(name, out, w, h, spp):
    P = SHOTS[name]; k = P['table']; q = SETS.get(k); pl = Place(k); s = reset(); leaf = np.zeros(len(pl.I), bool); n_ = pl.J['near']; leaf[n_['tris'] - n_['leaf']:] = True
    if k == 'shelves' and not P.get('old'): pl.packing_room()
    if P.get('old'): pl.mesh('things', ~leaf, baked(pl)); pl.mesh('leaves', leaf, baked(pl, True))
    else:
        plane = np.isin(pl.cl, q['plane']); body = plane | np.isin(pl.cl, q['legs']); keep = pl.drop(q['keep']); m = surface('topmap', f(k, 'albedo.png'), .5, uneven=0); o = pl.mesh('plane', plane, m); u = o.data.uv_layers['uv'].data; a, b = q['half']
        for l in o.data.loops: c = o.data.vertices[l.vertex_index].co; u[l.index].uv = ((c.x / a + 1) / 2, (c.y / b + 1) / 2)
        pl.mesh('legs', body & ~plane, baked(pl)); pl.mesh('things', keep & ~body & ~leaf, baked(pl)); pl.mesh('leaves', keep & ~body & leaf, baked(pl, True)); props_of(pl, q)
    if P.get('wall'): w_ = sheet('wall', 6, 3, surface('wall', P['wall'], .8, speck=.05, grime=.1)); w_.matrix_world = Matrix.Translation((0, .47, 1)) @ Matrix.Rotation(pi / 2, 4, 'X')
    daylight(pl, not P.get('wall')); v = lambda p: Vector((p[0], -p[2], p[1])); e, t = v(P['eye']), v(P['to'])
    for n, x, z, a, tu, gu, *up in P['units']: U.put(n, x, -z, math.radians(a), up[0] if up else 0, math.radians(tu), gu, tint=P.get('tint', (1, 1, 1)), k=P.get('k', .1))
    for p, x, z, a, *up in P['men']: U.man(p, x, -z, math.radians(a), z=up[0] if up else 0, size=P.get('k', .1) * .36)
    for g in P['fire']: fire(*g, e)
    c = bpy.data.cameras.new('c'); c.lens = P['lens']; c.clip_start = .005; o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o; o.location = e; o.rotation_euler = (t - e).to_track_quat('-Z', 'Y').to_euler(); c.dof.use_dof = True; c.dof.focus_distance = P['focus']; c.dof.aperture_fstop = P['stop']; s.render.resolution_x, s.render.resolution_y = w, h; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = P.get('exposure', .2); i = s.render.image_settings; i.file_format = 'PNG'; i.color_mode = 'RGB'; i.color_depth = '8'; shot(out, spp)
if __name__ == '__main__': a = sys.argv[1:]; shoot(a[0], a[1], *map(int, a[2:5]))
