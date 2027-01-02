"""Offline DWV1 export for hero close-up models. Run Blender in background:
  blender -b --factory-startup -t 4 --python-exit-code 1 -P tools/armory/hero_export.py -- j20
  blender -b --factory-startup -t 4 --python-exit-code 1 -P tools/armory/hero_export.py -- nanchang
"""
from collections import defaultdict
import gzip
import hashlib
import json
import os
from pathlib import Path
import struct
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'mirror/9/models'
CACHE = Path(os.environ.get('ARMORY_SOURCES', Path.home() / '.cache/desk-war'))


def cwebp(src, dst, size=None, quality=90, sharp=False):
    cmd = [os.environ.get('CWEBP', 'cwebp'), '-quiet', '-q', str(quality), '-m', '6']
    if sharp:
        cmd.append('-sharp_yuv')
    if size:
        cmd += ['-resize', str(size), str(size)]
    cmd += [str(src), '-o', str(dst)]
    subprocess.run(cmd, check=True)


def source(key, folder):
    entry = json.loads((HERE / 'sources.json').read_text(encoding='utf8'))[key]
    path = CACHE / entry['manual']
    if hashlib.sha256(path.read_bytes()).hexdigest() != entry['sha256']:
        raise ValueError('Unexpected source for ' + key)
    if path.suffix != '.zip':
        return path
    member = entry.get('member', 'source/j20a_sketchfab.glb')
    dst = Path(folder) / 'source.glb'
    with ZipFile(path) as z:
        dst.write_bytes(z.read(member))
    return dst


def air_group(name):
    # Flight configuration. Leave the gear doors and weapons bays closed at rest.
    if name.startswith(('gear_', 'tank_', 'pylon_')):
        return None
    if name == 'canopy_glass':
        return 'glass'
    for prefix, group in [('canard', 'canard'), ('elevon', 'wing'), ('flaperon', 'wing'),
                          ('fin', 'fin'), ('bay_c', 'door'), ('nozzle', 'exhaust')]:
        if name.startswith(prefix):
            return group if group == 'exhaust' else group + name[-1]
    return 'hull'


def air_ratio(name):
    if name == 'J20_skin':
        return .355
    if name in ('canopy', 'cockpit_int', 'canopy_glass'):
        return .28
    if name.startswith('nozzle'):
        return .55
    return .68


def load_img_np(path, size=None):
    img = bpy.data.images.load(str(path), check_existing=False)
    img.colorspace_settings.name = 'Non-Color'
    if size and (img.size[0] != size or img.size[1] != size):
        img.scale(size, size)
    w, h = img.size
    buf = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(buf)
    bpy.data.images.remove(img)
    # Blender stores rows bottom-to-top; flip to top-down (matching flipY=false + uv.y=1-v)
    return buf.reshape(h, w, 4)[::-1].copy()


def save_img_np(arr_topdown, path):
    h, w = arr_topdown.shape[:2]
    rgba = np.ones((h, w, 4), dtype=np.float32)
    c = arr_topdown.shape[2] if arr_topdown.ndim == 3 else 1
    if c == 1:
        rgba[:, :, :3] = arr_topdown[:, :, None]
    else:
        rgba[:, :, :c] = arr_topdown
    rgba = np.clip(rgba[::-1], 0.0, 1.0)
    img = bpy.data.images.new('_out', width=w, height=h, alpha=(c == 4), float_buffer=False)
    img.colorspace_settings.name = 'Non-Color'
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = str(path)
    img.file_format = 'PNG'
    img.save()
    bpy.data.images.remove(img)


def box_blur_2d(a, r=1):
    """Fast separable box blur using numpy cumsum/roll (zero external deps)."""
    out = a.astype(np.float32)
    for _ in range(r):
        out = (
            out
            + np.roll(out, 1, axis=0) + np.roll(out, -1, axis=0)
            + np.roll(out, 1, axis=1) + np.roll(out, -1, axis=1)
        ) * 0.2
    return out


def bake_j20_gbuffer(size=2048):
    """Bake 3D game-space position (X nose, Y up, Z right), normal, and AO onto UV space."""
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.use_denoising = False

    objs = [o for o in scene.objects if o.type == 'MESH'
            and air_group(o.name) not in (None, 'glass', 'exhaust')]
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]

    def run_bake(kind, samples, make_mat, out_size):
        scene.cycles.samples = samples
        scene.render.bake.margin = 16
        scene.render.bake.use_clear = True
        img = bpy.data.images.new(f'_bake_{kind}', width=out_size, height=out_size, alpha=False, float_buffer=True)
        img.colorspace_settings.name = 'Non-Color'
        mat = make_mat(img)
        saved = {}
        for o in objs:
            saved[o] = list(o.data.materials)
            o.data.materials.clear()
            o.data.materials.append(mat)
        try:
            bpy.ops.object.bake(type='AO' if kind == 'ao' else 'EMIT')
            buf = np.empty(out_size * out_size * 4, dtype=np.float32)
            img.pixels.foreach_get(buf)
            return buf.reshape(out_size, out_size, 4)[::-1, :, :3].copy()
        finally:
            for o, mats in saved.items():
                o.data.materials.clear()
                for m in mats:
                    o.data.materials.append(m)
            bpy.data.materials.remove(mat)
            bpy.data.images.remove(img)

    def pos_mat(img):
        mat = bpy.data.materials.new('_pos')
        mat.use_nodes = True
        nt = mat.node_tree
        nt.nodes.clear()
        out = nt.nodes.new('ShaderNodeOutputMaterial')
        em = nt.nodes.new('ShaderNodeEmission')
        geom = nt.nodes.new('ShaderNodeNewGeometry')
        sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        comb = nt.nodes.new('ShaderNodeCombineXYZ')
        nt.links.new(geom.outputs['Position'], sep.inputs['Vector'])
        for src_axis, dst_axis, scale, bias in [
            ('Y', 'X', 1.0 / (20.38 * 1.2), 0.5),
            ('Z', 'Y', 1.0 / (20.38 * 0.5), 0.5),
            ('X', 'Z', 1.0 / (20.38 * 1.0), 0.5),
        ]:
            m = nt.nodes.new('ShaderNodeMath')
            m.operation = 'MULTIPLY_ADD'
            m.inputs[1].default_value = scale
            m.inputs[2].default_value = bias
            nt.links.new(sep.outputs[src_axis], m.inputs[0])
            nt.links.new(m.outputs['Value'], comb.inputs[dst_axis])
        nt.links.new(comb.outputs['Vector'], em.inputs['Color'])
        nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = img
        nt.nodes.active = tex
        return mat

    def nrm_mat(img):
        mat = bpy.data.materials.new('_nrm')
        mat.use_nodes = True
        nt = mat.node_tree
        nt.nodes.clear()
        out = nt.nodes.new('ShaderNodeOutputMaterial')
        em = nt.nodes.new('ShaderNodeEmission')
        geom = nt.nodes.new('ShaderNodeNewGeometry')
        sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        comb = nt.nodes.new('ShaderNodeCombineXYZ')
        nt.links.new(geom.outputs['Normal'], sep.inputs['Vector'])
        for src_axis, dst_axis in [('Y', 'X'), ('Z', 'Y'), ('X', 'Z')]:
            m = nt.nodes.new('ShaderNodeMath')
            m.operation = 'MULTIPLY_ADD'
            m.inputs[1].default_value = 0.5
            m.inputs[2].default_value = 0.5
            nt.links.new(sep.outputs[src_axis], m.inputs[0])
            nt.links.new(m.outputs['Value'], comb.inputs[dst_axis])
        nt.links.new(comb.outputs['Vector'], em.inputs['Color'])
        nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = img
        nt.nodes.active = tex
        return mat

    def ao_mat(img):
        mat = bpy.data.materials.new('_ao')
        mat.use_nodes = True
        nt = mat.node_tree
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = img
        nt.nodes.active = tex
        return mat

    pos_enc = run_bake('pos', 1, pos_mat, size)
    nrm_enc = run_bake('nrm', 1, nrm_mat, size)
    ao_map = run_bake('ao', 12, ao_mat, 1024)[:, :, 0]
    pos = np.empty_like(pos_enc)
    pos[:, :, 0] = (pos_enc[:, :, 0] - 0.5) * 1.2
    pos[:, :, 1] = (pos_enc[:, :, 1] - 0.5) * 0.5
    pos[:, :, 2] = (pos_enc[:, :, 2] - 0.5) * 1.0
    nrm = nrm_enc * 2.0 - 1.0
    return pos, nrm, ao_map


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def sdf_box(px, py, cx, cy, hx, hy):
    qx = np.abs(px - cx) - hx
    qy = np.abs(py - cy) - hy
    return np.hypot(np.maximum(qx, 0.0), np.maximum(qy, 0.0)) + np.minimum(np.maximum(qx, qy), 0.0)


def sdf_band(val, lo, hi):
    """Negative inside [lo, hi], positive outside (distance to band)."""
    return np.maximum(lo - val, val - hi)


def plaaf_emblem_mask(u, v):
    """Crisp signed-distance PLAAF low-vis '八一' star-with-bars emblem in local coords."""
    R_out, R_in = 1.0, 0.382
    ang = np.linspace(0, 2 * np.pi, 11)[:-1]
    rad = np.where(np.arange(10) % 2 == 0, R_out, R_in)
    vx = np.cos(ang) * rad
    vy = np.sin(ang) * rad
    inside = np.zeros_like(u, dtype=bool)
    min_d2 = np.full_like(u, 1e9)
    for i in range(10):
        j = (i + 1) % 10
        x0, y0, x1, y1 = vx[i], vy[i], vx[j], vy[j]
        cond = ((y0 > v) != (y1 > v)) & (u < (x1 - x0) * (v - y0) / (y1 - y0 + 1e-12) + x0)
        inside ^= cond
        dx, dy = x1 - x0, y1 - y0
        t = np.clip(((u - x0) * dx + (v - y0) * dy) / (dx * dx + dy * dy + 1e-12), 0.0, 1.0)
        d2 = (u - (x0 + t * dx)) ** 2 + (v - (y0 + t * dy)) ** 2
        min_d2 = np.minimum(min_d2, d2)
    star_sdf = np.sqrt(min_d2) * np.where(inside, -1.0, 1.0)

    bar_l = sdf_box(u, v, 0.02, -1.42, 0.22, 0.72)
    bar_r = sdf_box(u, v, 0.02, 1.42, 0.22, 0.72)
    outer_sdf = np.minimum(star_sdf, np.minimum(bar_l, bar_r))

    star_ring = np.abs(star_sdf + 0.11) - 0.055
    bar_ring = np.minimum(np.abs(bar_l + 0.07) - 0.04, np.abs(bar_r + 0.07) - 0.04)
    s_ba1 = sdf_box((u + 0.03) * 0.85 - (v + 0.17) * 0.52, (u + 0.03) * 0.52 + (v + 0.17) * 0.85, 0.0, 0.0, 0.16, 0.035)
    s_ba2 = sdf_box((u + 0.03) * 0.85 + (v + 0.04) * 0.52, -(u + 0.03) * 0.52 + (v + 0.04) * 0.85, 0.0, 0.0, 0.16, 0.035)
    s_yi = sdf_box(u, v, -0.02, 0.18, 0.036, 0.13)
    chars_sdf = np.minimum(np.minimum(s_ba1, s_ba2), s_yi)

    fill = 1.0 - smoothstep(-0.04, 0.04, outer_sdf)
    accent = 1.0 - smoothstep(-0.03, 0.03, np.minimum(np.minimum(star_ring, bar_ring), chars_sdf))
    return fill, accent


def air_textures(glb_path, tmpdir):
    """Author operational PLAAF J-20A two-tone low-vis stealth paint + crisp normal + aligned ORM."""
    raw = glb_path.read_bytes()
    length = struct.unpack_from('<I', raw, 12)[0]
    data = json.loads(raw[20:20 + length])
    extracted = {}
    # Extract ALL 3 textures directly from the GLB so j20_color, j20_normal, and j20_orm share 100% identical UV orientation!
    for key in ('j20_color', 'j20_normal', 'j20_orm'):
        image = next(item for item in data['images'] if item['name'] == key)
        view = data['bufferViews'][image['bufferView']]
        offset = 28 + length + view.get('byteOffset', 0)
        png = Path(tmpdir) / (key + '.png')
        png.write_bytes(raw[offset:offset + view['byteLength']])
        extracted[key] = png

    # 1. Bake 3D position, normal, and ambient occlusion in Blender
    SIZE = 2048
    pos, nrm, ao1k = bake_j20_gbuffer(SIZE)

    # Load source textures (all guaranteed same top-down orientation!)
    col = load_img_np(extracted['j20_color'], SIZE)[:, :, :3]
    src_nrm = load_img_np(extracted['j20_normal'], SIZE)[:, :, :3]
    orm2k = load_img_np(extracted['j20_orm'], SIZE)[:, :, :3]
    orm1k = load_img_np(extracted['j20_orm'], 1024)[:, :, :3]
    rough2k, metal2k = orm2k[:, :, 1], orm2k[:, :, 2]
    rough1k, metal1k = orm1k[:, :, 1], orm1k[:, :, 2]

    # 2. Completely erase prototype '2059' markings on nose sides (exact top-down UV coordinates verified!)
    # Left nose '2059': u=[0.158..0.178], v=[0.146..0.156]
    # Right nose '2059': u=[0.599..0.619], v=[0.201..0.211]
    for u0, u1, v0, v1 in [(0.148, 0.188, 0.136, 0.168), (0.590, 0.630, 0.190, 0.222)]:
        x0, x1 = int(u0 * SIZE), int(u1 * SIZE)
        y0, y1 = int(v0 * SIZE), int(v1 * SIZE)
        sh = y1 - y0
        # Copy clean primer strip directly above each serial box (same panel, zero trace!)
        col[y0:y1, x0:x1] = col[y0 - sh:y0, x0:x1]
        rough2k[y0:y1, x0:x1] = rough2k[y0 - sh:y0, x0:x1]
        metal2k[y0:y1, x0:x1] = metal2k[y0 - sh:y0, x0:x1]
        # Same on 1K ORM
        x0s, x1s, y0s, y1s = x0 // 2, x1 // 2, y0 // 2, y1 // 2
        shs = y1s - y0s
        rough1k[y0s:y1s, x0s:x1s] = rough1k[y0s - shs:y0s, x0s:x1s]
        metal1k[y0s:y1s, x0s:x1s] = metal1k[y0s - shs:y0s, x0s:x1s]

    r, g, b = col[:, :, 0], col[:, :, 1], col[:, :, 2]
    luma = 0.299 * r + 0.587 * g + 0.114 * b

    # 3D coordinates for crisp, anti-aliased, seam-free operational J-20A stealth paint
    px, py, pz = pos[:, :, 0], pos[:, :, 1], pos[:, :, 2]
    ny = nrm[:, :, 1]
    az = np.abs(pz)
    valid = (np.abs(nrm).sum(axis=2) > 0.1)

    # Identify exterior paintable skin vs genuinely dark mechanical parts (intakes, bay interior, cockpit tub, EOTS, vents)
    # Note: prototype vertical tails had light-grey/checkered camo (NOT yellow), so classifying by exterior geometry + brightness
    # cleanly repaints both yellow primer AND prototype grey tail camo into unified operational PLAAF J-20A paint!
    is_yellow = smoothstep(0.03, 0.14, np.minimum(r - b, g - b))
    is_proto_grey_skin = smoothstep(0.24, 0.42, luma) * (1.0 - smoothstep(0.35, 0.65, metal2k))
    is_cockpit_interior = (px > 0.18) & (px < 0.34) & (py > 0.022) & (az < 0.036) & (luma < 0.32)
    is_bay_interior = (py < -0.015) & (px > -0.12) & (px < 0.14) & (az < 0.095) & (ny > -0.35)
    is_eots_housing = (px > 0.34) & (px < 0.40) & (py < -0.012) & (az < 0.022) & (luma < 0.28)
    paint_mask = np.clip(np.maximum(is_yellow, is_proto_grey_skin * 0.96), 0.0, 1.0)
    paint_mask = np.where(is_cockpit_interior | is_bay_interior | is_eots_housing, 0.0, paint_mask) * valid

    # Operational PLAAF J-20A two-tone tactical stealth splinter pattern (smooth anti-aliased SDFs — ZERO stair-stepping!)
    base_light = np.array([0.465, 0.502, 0.542], dtype=np.float32)   # sRGB ~#77808a cool silver-slate
    base_dark  = np.array([0.295, 0.330, 0.368], dtype=np.float32)   # sRGB ~#4b545e stealth graphite splinter
    ram_edge   = np.array([0.222, 0.252, 0.285], dtype=np.float32)   # sRGB ~#394049 dark RAM leading edge
    radome_col = np.array([0.342, 0.375, 0.412], dtype=np.float32)   # sRGB ~#576069 dielectric radome grey

    # Smooth signed-distance splinter polygons (AA width = 0.0022 in length-1 space ≈ 4.5cm real soft-edge mask)
    d1 = np.maximum.reduce([sdf_band(px + 0.72 * az, -0.055, 0.135), sdf_band(az, 0.028, 0.245)])
    d2 = np.maximum.reduce([sdf_band(px - 0.55 * az, -0.335, -0.175), az - 0.265])
    d3 = np.maximum.reduce([sdf_band(px + 1.15 * az, 0.155, 0.325), px - 0.285, 0.048 - az])
    d4 = np.maximum.reduce([sdf_band(px, -0.455, -0.268), 0.112 - az, (px + 0.65 * az) - (-0.168)])
    d5 = np.maximum.reduce([0.042 - py, (px + 0.90 * py) - (-0.312), 0.088 - az])
    splinter_sdf = np.minimum.reduce([d1, d2, d3, d4, d5])
    splinter_mask = (1.0 - smoothstep(-0.0024, 0.0024, splinter_sdf)) * valid

    # RAM sawtooth leading/trailing edges & chine borders (smooth AA!)
    wing_le   = (1.0 - smoothstep(0.007, 0.012, np.abs(px + 1.24 * az - 0.228))) * smoothstep(0.105, 0.118, az) * smoothstep(0.07, 0.05, px)
    canard_le = (1.0 - smoothstep(0.005, 0.009, np.abs(px + 1.18 * az - 0.305))) * smoothstep(0.090, 0.102, az) * smoothstep(0.035, 0.050, px) * smoothstep(0.19, 0.17, px)
    wing_tip  = smoothstep(0.286, 0.294, az) * smoothstep(-0.17, -0.19, px)
    fin_top   = smoothstep(0.111, 0.116, py) * smoothstep(0.088, 0.098, az)
    nose_cone = smoothstep(0.388, 0.394, px)
    ram_band  = np.clip(wing_le + canard_le + wing_tip + fin_top, 0.0, 1.0) * valid

    # High-pass panel-line / rivet detail extracted from source texture (immune to broad primer color shifts!)
    luma_smooth = box_blur_2d(luma, r=6)
    src_hp = np.clip(luma - luma_smooth, -0.22, 0.12)

    # Authentic J-20A aerospace structural panel seams (clean straight frames/spars + selective stealth sawtooth!)
    # Mask seams off dielectric radome, nozzle, and interior cavities
    skin_seam_zone = valid * (1.0 - nose_cone) * paint_mask
    # 1) Realistic fuselage station bulkheads & wing chordwise/spanwise straight panel seams (sparse, crisp!)
    station_xs = [-0.36, -0.27, -0.17, -0.06, 0.04, 0.15, 0.25, 0.33]
    seam_x = np.zeros_like(px)
    for sx in station_xs:
        seam_x = np.maximum(seam_x, 1.0 - smoothstep(0.0008, 0.0020, np.abs(px - sx)))
    # Longitudinal stringers / chine & engine bay spine seams (straight aerospace lines!)
    stringer_zs = [0.024, 0.062, 0.105, 0.165, 0.225]
    seam_z = np.zeros_like(az)
    for sz in stringer_zs:
        seam_z = np.maximum(seam_z, 1.0 - smoothstep(0.0008, 0.0020, np.abs(az - sz)))
    # Wing swept spar seams aligned with main delta wing sweep (~48 deg)
    wing_zone = smoothstep(0.105, 0.125, az) * smoothstep(0.05, -0.02, px)
    spar1 = (1.0 - smoothstep(0.0009, 0.0022, np.abs(px + 0.85 * az - 0.04))) * wing_zone
    spar2 = (1.0 - smoothstep(0.0009, 0.0022, np.abs(px + 0.42 * az + 0.16))) * wing_zone
    # 2) Signature J-20A sawtooth stealth radome collar (x ≈ 0.388) + 2 dorsal avionics sawtooth access hatches!
    radome_saw = np.abs(np.mod(np.arctan2(py, pz) / (2 * np.pi) * 14.0, 1.0) - 0.5) * 0.016
    radome_seam = (1.0 - smoothstep(0.0012, 0.0030, np.abs(px - (0.388 + radome_saw)))) * valid
    # Dorsal engine/avionics stealth sawtooth hatch borders (diamond-angled edges, authentic stealth maintenance doors!)
    h1 = np.abs(sdf_box(px, az, -0.115, 0.042, 0.052, 0.018))
    h2 = np.abs(sdf_box(px, az,  0.095, 0.036, 0.045, 0.015))
    hatches = (1.0 - smoothstep(0.0008, 0.0020, np.minimum(h1, h2))) * smoothstep(0.35, 0.65, ny) * skin_seam_zone

    seam_field = np.clip(np.maximum.reduce([seam_x * 0.65, seam_z * 0.65, spar1 * 0.75, spar2 * 0.75, hatches * 0.90, radome_seam]) * skin_seam_zone, 0.0, 1.0)
    # Subtle lighter RAM radar-absorbent seal tape beside major structural seams & radome collar
    tape_x = np.zeros_like(px)
    for sx in (-0.27, -0.06, 0.15, 0.33):
        tape_x = np.maximum(tape_x, 1.0 - smoothstep(0.0022, 0.0055, np.abs(px - sx)))
    radome_tape = (1.0 - smoothstep(0.0030, 0.0075, np.abs(px - (0.388 + radome_saw)))) * (1.0 - radome_seam) * valid
    ram_tape = np.clip(np.maximum(tape_x * 0.38, radome_tape * 0.55) * (1.0 - seam_field) * skin_seam_zone, 0.0, 1.0)
    # Subtle flush countersunk fasteners right alongside primary fuselage stations (visible at 200% zoom!)
    riv_row = np.zeros_like(px)
    for sx in (-0.27, -0.17, -0.06, 0.04, 0.15):
        riv_row = np.maximum(riv_row, 1.0 - smoothstep(0.0006, 0.0014, np.abs(np.abs(px - sx) - 0.0045)))
    riv_dot = 1.0 - smoothstep(0.18, 0.36, np.abs(np.mod(az * 135.0, 1.0) - 0.5))
    rivets = (riv_row * riv_dot * skin_seam_zone * 0.45)

    # Per-panel subtle tonal richness from aligned roughness map + station panel variation
    sec_x = np.digitize(px, station_xs)
    sec_z = np.digitize(az, stringer_zs)
    cell_var = (np.mod(np.sin((sec_x * 37.0 + sec_z * 19.0) * 12.9898) * 43758.5453, 1.0) - 0.5) * 0.048 * skin_seam_zone
    panel_var = 1.0 + (rough2k - 0.52) * 0.24 + cell_var

    # Subtle ventral countershading (kept bright enough that belly bays & EOTS read crisply!)
    ventral = smoothstep(0.15, -0.40, ny) * valid
    belly_darken = 1.0 - 0.08 * ventral

    # Compose operational stealth coat
    coat = base_light[None, None, :] * (1.0 - splinter_mask[:, :, None]) + base_dark[None, None, :] * splinter_mask[:, :, None]
    coat = coat * (1.0 - ram_band[:, :, None]) + ram_edge[None, None, :] * ram_band[:, :, None]
    coat = coat * (1.0 - nose_cone[:, :, None]) + radome_col[None, None, :] * nose_cone[:, :, None]
    pitot = smoothstep(0.478, 0.484, px) * valid
    coat = coat * (1.0 - pitot[:, :, None]) + np.array([0.16, 0.18, 0.20])[None, None, :] * pitot[:, :, None]

    # Modulate with source high-pass detail + RAM tape contrast + clean straight seams & fasteners
    coat *= panel_var[:, :, None] * belly_darken[:, :, None]
    coat *= (1.0 + src_hp * 1.45 + ram_tape * 0.07 - seam_field * 0.20 - rivets * 0.09)[:, :, None]

    # Subtle airflow weathering streaks aft of panel seams & near engine nacelles
    streak_n = 0.5 + 0.5 * np.sin(pz * 310.0 + np.sin(px * 44.0) * 1.3) * np.cos(pz * 640.0 + px * 12.0)
    aft_soot = smoothstep(-0.26, -0.44, px) * (1.0 - smoothstep(0.055, 0.115, az)) * valid
    coat *= (1.0 - (0.038 * streak_n * valid + 0.16 * aft_soot))[:, :, None]

    # Non-painted authored mechanical parts (intakes, bay interior, cockpit tub, EOTS): crisp military gunmetal
    non_paint = col * 0.32 + (luma[:, :, None] * np.array([0.88, 0.95, 1.04])[None, None, :]) * 0.68
    non_paint = np.where(is_bay_interior[:, :, None], non_paint * 0.72 + 0.045, non_paint)

    final_col = non_paint * (1.0 - paint_mask[:, :, None]) + coat * paint_mask[:, :, None]

    # EXACT nozzle UV box verified from Blender (u=[0.041..0.181], v_topdown=[0.241..0.380])!
    n_u0, n_u1 = int(0.036 * SIZE), int(0.186 * SIZE)
    n_v0, n_v1 = int(0.236 * SIZE), int(0.386 * SIZE)
    nz_luma = luma[n_v0:n_v1, n_u0:n_u1]
    nz_col = np.stack([nz_luma * 0.42 + 0.06, nz_luma * 0.40 + 0.06, nz_luma * 0.44 + 0.07], axis=-1)
    final_col[n_v0:n_v1, n_u0:n_u1] = np.clip(nz_col, 0.05, 0.62)

    # --- Project crisp 3D low-vis PLAAF '八一' roundels (ZERO UV distortion!) ---
    emblem_fill_col = np.array([0.225, 0.255, 0.290], dtype=np.float32)
    emblem_edge_col = np.array([0.158, 0.184, 0.212], dtype=np.float32)

    for side in (-1.0, 1.0):
        # Upper & lower main wings (star pointing forward +X!)
        for cond in [
            valid & (ny > 0.55) & (px > -0.34) & (px < -0.10) & (pz * side > 0.13) & (pz * side < 0.29),
            valid & (ny < -0.55) & (px > -0.34) & (px < -0.10) & (pz * side > 0.13) & (pz * side < 0.29),
        ]:
            if np.any(cond):
                eu = (px[cond] - (-0.222)) / 0.022
                ev = (pz[cond] - side * 0.212) / 0.022
                fill, acc = plaaf_emblem_mask(eu, ev)
                m_col = emblem_fill_col * (1.0 - acc[:, None]) + emblem_edge_col * acc[:, None]
                a = np.clip(fill * 0.72 + acc * 0.24, 0.0, 0.88)[:, None]
                final_col[cond] = final_col[cond] * (1.0 - a) + m_col * a
        # Outer vertical fins (star pointing up!)
        fin_out = valid & (nrm[:, :, 2] * side > 0.45) & (py > 0.050) & (py < 0.115) & (px > -0.47) & (px < -0.35) & (pz * side > 0.095)
        if np.any(fin_out):
            eu = (py[fin_out] - 0.080) / 0.0115
            ev = (px[fin_out] - (-0.415)) / 0.0115
            fill, acc = plaaf_emblem_mask(eu, ev)
            m_col = emblem_fill_col * (1.0 - acc[:, None]) + emblem_edge_col * acc[:, None]
            a = np.clip(fill * 0.68 + acc * 0.22, 0.0, 0.84)[:, None]
            final_col[fin_out] = final_col[fin_out] * (1.0 - a) + m_col * a
        # Subtle low-vis rescue/ejection triangle on forward cockpit flanks
        cockpit_side = valid & (nrm[:, :, 2] * side > 0.45) & (px > 0.24) & (px < 0.30) & (py > 0.012) & (py < 0.036) & (pz * side > 0.025)
        if np.any(cockpit_side):
            tx = (px[cockpit_side] - 0.272) / 0.0085
            ty = (py[cockpit_side] - 0.024) / 0.0085
            tri = (ty > -0.45) & (ty < 0.55 - np.abs(tx) * 1.15)
            tri_in = (ty > -0.30) & (ty < 0.36 - np.abs(tx) * 1.15)
            border = (tri & ~tri_in).astype(np.float32)[:, None]
            inner = tri_in.astype(np.float32)[:, None]
            warn_col = np.array([0.40, 0.28, 0.22], dtype=np.float32)
            final_col[cockpit_side] = final_col[cockpit_side] * (1.0 - border * 0.68 - inner * 0.22) + warn_col * (border * 0.68 + inner * 0.22)

    # Subtle AO grounding in albedo (~22%), full AO in ORM.r
    ao_2k = np.repeat(np.repeat(ao1k, 2, axis=0), 2, axis=1)
    final_col = np.clip(final_col * (0.78 + 0.22 * np.clip(ao_2k, 0.0, 1.0))[:, :, None], 0.018, 0.96)

    albedo_png = Path(tmpdir) / 'j20_hero_a.png'
    save_img_np(final_col, albedo_png)
    cwebp(albedo_png, OUT / 'j20_hero_a.webp', size=2048, quality=89, sharp=True)

    # 3. AAA Enhanced Tangent Normal Map: amplify source normal + combine high-pass panel lines + 3D sawtooth grooves & rivets!
    nx = (src_nrm[:, :, 0] * 2.0 - 1.0) * 2.2
    ny_n = (src_nrm[:, :, 1] * 2.0 - 1.0) * 2.2
    nz = np.maximum(0.15, src_nrm[:, :, 2] * 2.0 - 1.0)
    # Build combined surface height field in UV space (recessed seams, fasteners, source albedo panel lines)
    height = (src_hp * 0.55 - seam_field * 0.65 - rivets * 0.30 + ram_tape * 0.14).astype(np.float32)
    # Mask out UV island boundaries so gradients don't spike at chart edges
    valid_inner = valid & np.roll(valid, 1, 0) & np.roll(valid, -1, 0) & np.roll(valid, 1, 1) & np.roll(valid, -1, 1)
    dh_dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * 0.5 * valid_inner
    dh_dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * 0.5 * valid_inner
    # Add subtle micro-bevel slope to tangent normal (OpenGL/Three.js +Y up -> invert dy!)
    nx = nx - dh_dx * 2.4
    ny_n = ny_n + dh_dy * 2.4
    nlen = np.sqrt(nx * nx + ny_n * ny_n + nz * nz) + 1e-8
    enh_nrm = np.stack([nx / nlen * 0.5 + 0.5, ny_n / nlen * 0.5 + 0.5, nz / nlen * 0.5 + 0.5], axis=-1)
    nrm_png = Path(tmpdir) / 'j20_hero_n.png'
    save_img_np(enh_nrm, nrm_png)
    cwebp(nrm_png, OUT / 'j20_hero_n.webp', size=2048, quality=86, sharp=False)

    # 4. Aligned 1024² ORM map: R = baked AO, G = aligned per-panel roughness + RAM tape contrast, B = aligned metalness
    seam_1k = seam_field[::2, ::2]
    tape_1k = ram_tape[::2, ::2]
    pos1k = pos[::2, ::2]
    radome1k = smoothstep(0.388, 0.396, pos1k[:, :, 0])
    r_orm = np.clip((0.30 + 0.70 * ao1k) * (1.0 - seam_1k * 0.35), 0.12, 1.0)
    g_orm = np.clip(0.34 + (rough1k - 0.38) * 0.68 + tape_1k * 0.12 + seam_1k * 0.22, 0.24, 0.86)
    b_orm = np.clip(np.maximum(metal1k * 0.88, 0.28 * (1.0 - radome1k) * (1.0 - tape_1k * 0.5)), 0.05, 0.88)
    # Exact nozzle UV block in 1K (v_topdown=[0.236..0.386], u=[0.036..0.186])
    b_orm[int(0.236 * 1024):int(0.386 * 1024), int(0.036 * 1024):int(0.186 * 1024)] = 0.78
    g_orm[int(0.236 * 1024):int(0.386 * 1024), int(0.036 * 1024):int(0.186 * 1024)] = 0.34

    orm = np.stack([r_orm, g_orm, b_orm], axis=-1)
    orm_png = Path(tmpdir) / 'j20_hero_m.png'
    save_img_np(orm, orm_png)
    cwebp(orm_png, OUT / 'j20_hero_m.webp', size=1024, quality=88, sharp=False)


def delta(a):
    a = a.copy()
    a[1:] = a[1:] - a[:-1]
    return a.tobytes()


def packet(name, groups, meta_extra=None):
    parts, payload = {}, []
    for key, rows in groups.items():
        data = np.concatenate(rows)
        center = (data[:, :3].min(0) + data[:, :3].max(0)) * .5
        ext = float(np.max(abs(data[:, :3] - center)))
        if ext < 1e-9:
            ext = 1.0
        xyz = np.rint((data[:, :3] - center) * (32767 / ext)).astype('<i2')
        normal = np.rint(data[:, 3:6] * 127).clip(-127, 127).astype('i1')
        uv = np.rint(np.clip(data[:, 6:8], 0, 1) * 65535).astype('<u2')
        raw = np.column_stack((xyz, normal, uv))
        _, first, inverse = np.unique(raw, axis=0, return_index=True, return_inverse=True)
        # Preserve original mesh traversal order so vertex & index deltas stay tiny for gzip!
        order = np.argsort(first)
        take = first[order]
        if len(take) > 65535:
            raise ValueError(f'{key} has {len(take)} vertices (max 65535)')
        remap = np.empty_like(order)
        remap[order] = np.arange(len(order))
        indices = remap[inverse.ravel()].astype('<u2')
        parts[key] = dict(n=len(take), tris=len(indices) // 3, ext=ext, center=center.tolist())
        payload += [delta(xyz[take]), np.pad(normal[take], ((0, 0), (0, 1))).tobytes(),
                    delta(uv[take]), delta(indices)]
        print(f'  {key:14s}: {len(take):5d} verts, {len(indices)//3:5d} tris')
    meta_obj = dict(parts=parts)
    if meta_extra:
        meta_obj.update(meta_extra)
    meta = json.dumps(meta_obj, separators=(',', ':')).encode()
    meta += b' ' * (-len(meta) % 4)
    stream = b'DWV1' + struct.pack('<I', len(meta)) + meta + b''.join(payload)
    out = OUT / (name + '_hero.bin')
    out.write_bytes(gzip.compress(stream, compresslevel=9, mtime=0))
    print(f'==> {out.name}: {sum(v["tris"] for v in parts.values())} tris, {out.stat().st_size} bytes ({out.stat().st_size/1024:.1f} KiB)')


def collect_j20():
    groups = defaultdict(list)
    objects = [o for o in bpy.context.scene.objects if o.type == 'MESH' and air_group(o.name)]
    for obj in objects:
        ratio = air_ratio(obj.name)
        if ratio < 1 and len(obj.data.polygons) > 8:
            mod = obj.modifiers.new('Conserve outline', 'DECIMATE')
            mod.ratio = ratio
            mod.use_collapse_triangulate = True
            mod.delimit = {'UV', 'SEAM'}
    graph = bpy.context.evaluated_depsgraph_get()
    for original in objects:
        obj = original.evaluated_get(graph)
        mesh = obj.data
        mesh.calc_loop_triangles()
        if not mesh.loop_triangles:
            continue
        matrix = np.asarray(obj.matrix_world)[[1, 2, 0]]
        pos = np.empty(len(mesh.vertices) * 3, 'f')
        mesh.vertices.foreach_get('co', pos)
        pos = pos.reshape(-1, 3) @ matrix[:, :3].T + matrix[:, 3]
        loops = np.empty(len(mesh.loops), 'i')
        mesh.loops.foreach_get('vertex_index', loops)
        normals = np.empty(len(loops) * 3, 'f')
        mesh.corner_normals.foreach_get('vector', normals)
        normals = normals.reshape(-1, 3) @ np.linalg.inv(matrix[:, :3])
        normals /= np.maximum(np.linalg.norm(normals, axis=1)[:, None], 1e-12)
        ids = np.empty(len(mesh.loop_triangles) * 3, 'i')
        mesh.loop_triangles.foreach_get('loops', ids)
        if np.linalg.det(matrix[:, :3]) < 0:
            ids = ids.reshape(-1, 3)[:, ::-1].ravel()
        uv = np.empty(len(loops) * 2, 'f')
        mesh.uv_layers.active.data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2)
        uv[:, 1] = 1 - uv[:, 1]
        data = np.column_stack((pos[loops] / 20.38, normals, uv))
        groups[air_group(original.name)].append(data[ids])
    return groups


# --- Type 055 (nanchang) export ---
SEA_MAT_ID = {
    '*38': 0, 'Material': 0,
    '*1': 1, '*1.001': 1, '[Chris_Shirt]': 1,
    '<Redwood>': 2,
    '*2': 3,
    '<Charcoal>1': 4, '<Charcoal>': 4, '[Color_009]': 4,
    '*7': 5,
    '*37': 6,
    '<Gray6>': 7, '*8': 7,
    '*43': 8, '*3': 8, '*4': 8, '*5': 8,
    '[Fencing_Diamond_Mesh]': 9,
}

SEA_SKIP_PREFIX = (
    'C-Component#29', 'C-Component#31', 'C-Component#32', 'C-Component#33',  # 112 VLS cells -> articulated InstancedMesh!
    'Mesh_95', 'Mesh_939', 'Mesh_296', 'Mesh_298', 'Mesh_424', 'Mesh_430',
    'Mesh_432', 'Mesh_445', 'Mesh_557', 'Mesh_566', 'Mesh_1358', 'Mesh_1399',
)

SEA_TURRET_NAMES = {'G-Object.155'}
SEA_GUN_NAMES = {'G-Object.154'}
SEA_CIWS_NAMES = {
    'G-Object.144', '_G-Object.145 (Loose Mesh)', 'G-Object.146', 'G-Object.147',
    'G-Object.148', 'G-Object.149', 'G-Object.150', 'G-Object.151', 'G-Object.152',
}
SEA_HQ10_NAMES = {'G-Object.002', 'G-Object.003'}
SEA_RADAR_NAMES = {'G-Object.182', 'C-capa_antena_radar#1', 'C-capa_antena_radar#1.001', 'C-corpo_radar#1'}


def sea_group(name):
    if name.startswith(SEA_SKIP_PREFIX):
        return None
    if name in SEA_TURRET_NAMES:
        return 'turret'
    if name in SEA_GUN_NAMES:
        return 'gun'
    if name in SEA_CIWS_NAMES:
        return 'ciws'
    if name in SEA_HQ10_NAMES:
        return 'hq10'
    if name in SEA_RADAR_NAMES:
        return 'radar'
    return 'hull'


def bake_055_vertex_ao(objs):
    """Bake real Cycles hemisphere Ambient Occlusion directly into each mesh's corner color attribute!
    Costs 0 bytes of extra texture download and 0 VRAM — packed into uv.y."""
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 16
    scene.cycles.use_denoising = False
    scene.render.bake.target = 'VERTEX_COLORS'
    # Disable any hidden/skipped meshes from casting false shadows (keep VLS blocks hidden since ours sit flush)
    for o in scene.objects:
        if o.type == 'MESH' and o not in objs:
            o.hide_render = True
            o.hide_viewport = True

    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        mesh = o.data
        if '_ao' not in mesh.color_attributes:
            mesh.color_attributes.new('_ao', 'BYTE_COLOR', 'CORNER')
        mesh.color_attributes.active_color = mesh.color_attributes['_ao']
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.bake(type='AO')


def collect_nanchang():
    """Clean SB-129 Type 055: apply crisp stealth EdgeSplit, bake real Cycles AO into uv.y,
    normalize bow=+X, waterline y=0, starboard=+Z, length=1.0."""
    L = 132.006
    X_MID, Y_MID, Z_WL = 0.365, 50.599, 6.270
    R = np.array([[0.0, -1.0, 0.0],
                  [0.0,  0.0, 1.0],
                  [-1.0, 0.0, 0.0]], dtype=np.float64)
    offset = np.array([Y_MID, -Z_WL, X_MID], dtype=np.float64)

    vls_fwd, vls_aft = [], []
    keep_objs = []

    for obj in bpy.context.scene.objects:
        if obj.type != 'MESH':
            continue
        if obj.name.startswith('C-Component#29'):
            m = obj.data
            mw = np.asarray(obj.matrix_world)
            co = np.empty(len(m.vertices) * 3, 'f')
            m.vertices.foreach_get('co', co)
            pts = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
            c = pts.mean(0)
            gx = -(c[1] - Y_MID) / L
            gy = (c[2] - Z_WL) / L
            gz = -(c[0] - X_MID) / L
            (vls_fwd if c[1] < 40 else vls_aft).append([round(float(gx), 5), round(float(gy), 5), round(float(gz), 5)])
            continue

        grp = sea_group(obj.name)
        if not grp:
            continue
        # Skip stray artifacts far outside hull envelope
        mw = np.asarray(obj.matrix_world, dtype=np.float64)
        co = np.empty(len(obj.data.vertices) * 3, 'f')
        obj.data.vertices.foreach_get('co', co)
        if len(co) == 0:
            continue
        pts_b = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
        if pts_b[:, 0].max() > 9.2 or pts_b[:, 0].min() < -9.2:
            continue
        keep_objs.append(obj)

    # 1. Apply EdgeSplit (34 deg) so faceted stealth armor, 130mm turret, & mast stay razor-sharp!
    for obj in keep_objs:
        if obj.data.users > 1:
            obj.data = obj.data.copy()
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        mod = obj.modifiers.new('StealthSharp', 'EDGE_SPLIT')
        mod.split_angle = np.deg2rad(34.0)
        mod.use_edge_angle = True
        bpy.ops.object.modifier_apply(modifier=mod.name)

    # 2. Bake real Cycles hemisphere Ambient Occlusion across the whole assembled warship!
    bake_055_vertex_ao(keep_objs)

    groups = defaultdict(list)
    for obj in keep_objs:
        grp = sea_group(obj.name)
        mesh = obj.data
        mesh.calc_loop_triangles()
        if not mesh.loop_triangles:
            continue
        mw = np.asarray(obj.matrix_world, dtype=np.float64)
        co = np.empty(len(mesh.vertices) * 3, 'f')
        mesh.vertices.foreach_get('co', co)
        pts_b = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
        pts_g = (pts_b @ R.T + offset) / L

        loops = np.empty(len(mesh.loops), 'i')
        mesh.loops.foreach_get('vertex_index', loops)
        normals_b = np.empty(len(mesh.loops) * 3, 'f')
        mesh.corner_normals.foreach_get('vector', normals_b)
        rot_mw = np.linalg.inv(mw[:3, :3]).T
        normals_g = (normals_b.reshape(-1, 3) @ rot_mw.T) @ R.T
        normals_g /= np.maximum(np.linalg.norm(normals_g, axis=1)[:, None], 1e-12)

        # Read real Cycles baked AO per loop corner!
        ao_loops = np.ones(len(mesh.loops), dtype=np.float32)
        if '_ao' in mesh.color_attributes:
            ca = mesh.color_attributes['_ao']
            col_buf = np.empty(len(mesh.loops) * 4, dtype=np.float32)
            ca.data.foreach_get('color', col_buf)
            ao_loops = col_buf.reshape(-1, 4)[:, 0]

        n_tris = len(mesh.loop_triangles)
        ids = np.empty(n_tris * 3, 'i')
        mesh.loop_triangles.foreach_get('loops', ids)
        if np.linalg.det(mw[:3, :3]) < 0:
            ids = ids.reshape(-1, 3)[:, ::-1].ravel()

        mat_idx = np.empty(n_tris, 'i')
        mesh.loop_triangles.foreach_get('material_index', mat_idx)
        slot_ids = np.array([
            SEA_MAT_ID.get(s.material.name if s.material else '', 0)
            for s in obj.material_slots
        ] or [0], dtype=np.int32)
        tri_mat = slot_ids[np.clip(mat_idx, 0, len(slot_ids) - 1)]

        tri_pos = pts_g[loops[ids]].reshape(n_tris, 3, 3)
        tri_nrm = normals_g[ids].reshape(n_tris, 3, 3)
        tri_ao  = ao_loops[ids].reshape(n_tris, 3)
        e1 = tri_pos[:, 1] - tri_pos[:, 0]
        e2 = tri_pos[:, 2] - tri_pos[:, 0]
        area = np.linalg.norm(np.cross(e1, e2), axis=1)
        keep = area > 1e-11
        if not np.any(keep):
            continue
        tri_pos = tri_pos[keep]
        tri_nrm = tri_nrm[keep]
        tri_ao  = tri_ao[keep]
        tri_mat = tri_mat[keep]
        n_keep = len(tri_pos)

        centers = tri_pos.mean(axis=1)
        # Promote built-in conformal bow '101' white letters (*37 at bow) to material ID 10 (crisp PLAN stencil white)
        is_bow_101 = (tri_mat == 6) & (centers[:, 0] > 0.37) & (centers[:, 0] < 0.43) & (centers[:, 1] < 0.036)
        tri_mat = np.where(is_bow_101, 10, tri_mat)

        # Separate bridge front/side armored windows (*7 at bridge height) into 'bridge_glass'
        if grp == 'hull':
            is_bridge_win = (tri_mat == 5) & (centers[:, 0] > 0.105) & (centers[:, 0] < 0.140) & (centers[:, 1] > 0.088) & (centers[:, 1] < 0.102)
        else:
            is_bridge_win = np.zeros(n_keep, dtype=bool)

        for target_grp, mask in [(grp, ~is_bridge_win), ('bridge_glass', is_bridge_win)]:
            if not np.any(mask):
                continue
            p_sub = tri_pos[mask].reshape(-1, 3)
            n_sub = tri_nrm[mask].reshape(-1, 3)
            ao_sub = np.clip(tri_ao[mask].reshape(-1), 0.0, 1.0)
            m_sub = np.repeat(tri_mat[mask], 3)
            uv_x = (m_sub.astype(np.float64) + 0.5) / 16.0
            uv = np.column_stack((uv_x, ao_sub))
            groups[target_grp].append(np.column_stack((p_sub, n_sub, uv)))

    vls_fwd.sort(key=lambda c: (-round(c[0], 3), round(c[2], 3)))
    vls_aft.sort(key=lambda c: (-round(c[0], 3), round(c[2], 3)))
    meta_extra = {
        'vls': {'fwd': vls_fwd, 'aft': vls_aft},
        'pivots': {
            'turret': [round(-(8.55 - Y_MID) / L, 5), round((12.72 - Z_WL) / L, 5), round(-(0.26 - X_MID) / L, 5)],
            'gun':    [round(-(7.65 - Y_MID) / L, 5), round((14.33 - Z_WL) / L, 5), round(-(0.26 - X_MID) / L, 5)],
            'ciws':   [round(-(27.30 - Y_MID) / L, 5), round((14.58 - Z_WL) / L, 5), round(-(0.31 - X_MID) / L, 5)],
            'hq10':   [round(-(94.90 - Y_MID) / L, 5), round((14.90 - Z_WL) / L, 5), round(-(0.52 - X_MID) / L, 5)],
            'radar':  [round(-(35.35 - Y_MID) / L, 5), round((21.15 - Z_WL) / L, 5), round(-(2.32 - X_MID) / L, 5)],
        },
    }
    print(f'  055 VLS cells extracted: fwd={len(vls_fwd)}, aft={len(vls_aft)}')
    return groups, meta_extra


def main(name):
    if name not in ('j20', 'nanchang'):
        raise ValueError(name)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with TemporaryDirectory() as tmp:
        path = source(name + '_hero', tmp)
        bpy.ops.import_scene.gltf(filepath=str(path), merge_vertices=(name == 'j20'))
        if name == 'j20':
            air_textures(path, tmp)
            packet(name, collect_j20())
        else:
            groups, meta_extra = collect_nanchang()
            packet(name, groups, meta_extra)


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--') + 1])
