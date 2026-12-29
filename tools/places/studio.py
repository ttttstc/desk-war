"""Isolated review render. python studio.py out.png 'coke();genki()' 2 1200 700 32"""
import ast
import math
import sys

from build import Place, Vector, bpy, daylight, place, reset, sheet, shot, surface
import real as T


def item(expr):
    call = ast.parse(expr, mode='eval').body
    if not isinstance(call, ast.Call) or not isinstance(call.func, ast.Name) or call.func.id.startswith('_'):
        raise ValueError('Expected a prop function with literal dimensions')
    return getattr(T, call.func.id)(*[ast.literal_eval(arg) for arg in call.args],
                                    **{n.arg: ast.literal_eval(n.value) for n in call.keywords})


def render(out, expressions, cols, width, height, spp):
    s = reset()
    names = expressions.split(';')
    rows = math.ceil(len(names) / cols)
    for i, name in enumerate(names):
        parts = item(name)
        place(parts, (i % cols - (cols - 1) / 2) * .36,
              -(i // cols - (rows - 1) / 2) * .36, math.radians(-14))
    bpy.context.view_layer.update()
    corners = [o.matrix_world @ Vector(q) for o in s.objects if o.type == 'MESH' for q in o.bound_box]
    lo, hi = (Vector(fn(p[i] for p in corners) for i in range(3)) for fn in (min, max))
    print('bounds mm', [round(x * 1000, 2) for x in hi-lo], 'base', round(lo.z*1000, 2))
    sheet('floor', 6, 6, surface('floor', (168, 155, 140), .68))
    daylight(Place('table'), False)
    s.view_settings.exposure = .72
    center = (lo + hi) * .5
    c = bpy.data.cameras.new('preview')
    c.lens = 62
    c.clip_start = .002
    o = bpy.data.objects.new('preview', c)
    s.collection.objects.link(o)
    s.camera = o
    s.render.resolution_x, s.render.resolution_y = width, height
    # Fit the projected corners, including tall bottles and off-centre handles.
    forward = Vector((.16, -1, .65)).normalized()
    rotation = (-forward).to_track_quat('-Z', 'Y')
    o.rotation_euler = rotation.to_euler()
    scale = 2 * c.lens / c.sensor_width * 1.1
    points = [rotation.inverted() @ (p-center) for p in corners]
    distance = max(p.z + scale * max(abs(p.x), abs(p.y)*width/height) for p in points)
    o.location = center + forward * distance
    key = bpy.data.lights.new('softbox', 'AREA')
    key.shape = 'DISK'
    key.size = .65
    key.energy = 5
    fill = bpy.data.objects.new('softbox', key)
    s.collection.objects.link(fill)
    fill.location = center + Vector((.39, -.52, .45))
    fill.rotation_euler = (center-fill.location).to_track_quat('-Z', 'Y').to_euler()
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    i = s.render.image_settings
    i.file_format, i.color_mode, i.color_depth = 'PNG', 'RGB', '8'
    shot(out, spp)


if __name__ == '__main__':
    render(sys.argv[1], sys.argv[2], *map(int, sys.argv[3:7]))
