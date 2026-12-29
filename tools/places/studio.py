"""All the things on one plain table: python studio.py OUT name[,name...] [columns W H SPP]"""
import sys; from build import *; import real as T
out, names, cols, W, H, spp = sys.argv[1], sys.argv[2].split(';'), int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]), int(sys.argv[6]); s = reset(); pl = Place('table'); g = .27; rows = (len(names) + cols - 1) // cols
for i, n in enumerate(names):
    try: place(eval('T.' + n), (i % cols - (cols - 1) / 2) * g, -(i // cols - (rows - 1) / 2) * g, math.radians(-14))
    except Exception as e: print('BAD', n, repr(e)[:200])
sheet('floor', 6, 6, surface('floor', (150, 128, 104), .6)); daylight(pl, False); s.view_settings.exposure = .8; c = bpy.data.cameras.new('c'); c.lens = 58; o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o; k = max(cols * g * 1.0, rows * g * 1.35); e = Vector((0, -k * .82, k * .74)); o.location = e; o.rotation_euler = (Vector((0, 0, .03)) - e).to_track_quat('-Z', 'Y').to_euler(); s.render.resolution_x, s.render.resolution_y = W, H; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; i = s.render.image_settings; i.file_format = 'PNG'; i.color_mode = 'RGB'; i.color_depth = '8'; shot(out, spp)
