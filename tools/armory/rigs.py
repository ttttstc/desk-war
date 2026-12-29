"""Write the pivots, muzzles and firing ports of the modelled vehicles into arsenal.js.
Usage: python rigs.py   (no baking; the check tool compares the result with the packed models)"""
import re
from pathlib import Path

import livery

FILE = Path(__file__).resolve().parents[2] / 'mirror/9/js/arsenal.js'


def num(v):
    return format(round(float(v), 5), 'g') if abs(v) > 5e-6 else '0'


def row(v):
    return '[' + ','.join(num(q) for q in v) + ']'


text = FILE.read_text()
ports, missiles = [], []
for name in re.findall(r'^  (\w+): \{$', text, re.M):
    V = livery.vehicle(name)
    if V.muzzle is None:
        continue
    t, g = V.pivots['turret'] * V.scale, V.pivots['gun'] * V.scale
    t, g, m = t.round(5), g.round(5), [round(q * V.scale, 5) for q in V.muzzle]
    text, n = re.subn(r'(^  ' + name + r': \{\n    mount:)\[[^\]]*\]', lambda q: q[1] + row((t[0], g[0] - t[0], g[1], m[0])), text, flags=re.M)
    if n != 1:
        raise SystemExit(name + ': no mount in arsenal.js')
    if getattr(V, 'port', None):
        ports.append(f'  {name}:[' + ', '.join(row([q * V.scale for q in p]) for p in V.port) + ']')
    if getattr(V, 'missile', None):
        missiles.append(f'  {name}:[' + row([q * V.scale for q in V.missile]) + ']')
for key, rows in (('PORTS', ports), ('MISSILE_PORTS', missiles)):
    text = re.sub(r'const ' + key + r' = \{\n.*?\};', lambda q: f'const {key} = {{\n' + ',\n'.join(rows) + '\n};', text, count=1, flags=re.S)
FILE.write_text(text)
print(len(ports), 'multi port rigs,', len(missiles), 'missile racks')
