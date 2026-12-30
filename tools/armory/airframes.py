"""Flying configuration and country finishes for the imported airframes."""
import numpy as np

from fleet_import import Projection, islands, meshes
from kit import Vehicle, cyl, loft

# Mesh, vertical centre, canopy envelope (x, y, half-length, half-width),
# position of the upper wing insignia, exhaust and nose stations.
FRAMES = {
    'j20': ('860942b0', -.14, (4.49, .45, 1.41, .4), (-3.31, 3.21), -6.27, 6.36),
    'f22': ('1dec1597', -.52, (3.56, .85, 1.68, .54), (-1.72, 3.92), -5.39, 5.79),
    'f35': ('ce27aef8', -.63, (4.68, .59, 1.57, .66), (-1.93, 3.64), -5.41, 6.21),
    'typhoon': ('01d9a26a', -1.23, (3.80, .69, 1.83, .5), (-3.52, 3.62), -6.23, 5.98),
    'su57': ('f2364eca', -.54, (4.59, .51, 1.14, .47), (-2.58, 4.04), -5.99, 6.18),
    'ef2000': ('780348ee', -1., (3.82, .59, 1.78, .46), (-3.64, 3.97), -6.49, 6.07),
    'mirage': ('3efefc5b', -1.29, (3.18, .76, 1.57, .44), (-3.92, 3.42), -7.13, 4.93),
    'rafale': ('225c7fba', -.82, (3.45, .69, 2.03, .45), (-3.43, 3.75), -6.39, 5.65),
    'tornado': ('9fd925da', -1.04, (3.65, .62, 1.96, .56), (-2.75, 4.32), -6.1, 5.61),
    'su35': ('e278943c', -.49, (3.63, .51, 1.27, .43), (-3.02, 3.89), -5.76, 5.65),
}
VARIANTS = dict(f35b='f35', f35c='f35', rafalem='rafale', j15='su35', su33='su35')


def markings(nation, x, z, up, col):
    a, b = abs(x), abs(z)
    disk = np.hypot(a, b)
    if nation in ('gb', 'fr'):
        for i, c in enumerate([(46, 66, 86), (204, 204, 196), (151, 51, 45)][::1 if nation == 'gb' else -1]):
            col[up & (disk < .351 - i * .105)] = c
    elif nation == 'de':
        for offset, c in [(.04, (180, 187, 185)), (0, (42, 49, 56))]:
            col[up & (np.maximum(a, b) < .315 + offset) & (np.minimum(a, b) < .065 + .22 * disk + offset)] = c
    else:
        angle = (np.arctan2(z, x) % (np.pi * .4)) - .2 * np.pi
        star = disk * np.cos(abs(angle) + np.pi * .2) < .115
        red = (158, 48, 39)
        if nation == 'us':
            col[up & ((disk < .29) | ((a < .11) & (b < .57)))] = (68, 77, 84)
            col[up & ((star & (disk < .27)) | ((a < .066) & (b < .51) & (b > .27)))] = (169, 177, 179)
        else:
            col[up & (star & (disk < .36))] = red
            if nation == 'cn':
                col[up & (a < .089) & (b < .54)] = red


def finish(V, frame, p, n, col, rough, metal, painted):
    key, _, (cx, cy, rx, rz), (wx, wz), nozzle, nose = frame
    x, y, z = p.T
    b = np.abs(z)
    up = n[:, 1] > .67
    # Recessed skin joints and inspection panels. Paint in model coordinates,
    # so that the insignia cannot hover above the wing during a bank.
    col[x > nose] *= [.82, .84, .85]
    col[np.abs(x - nose) < .024] *= .54
    engine = (x < nozzle) & (b < (.89 if key in ('ce27aef8', '3efefc5b') else 1.78)) & (y < .55)
    col[engine] = (64, 63, 63)
    col[engine & (np.cos(x*42) > .8)] *= 1.52
    col[engine & (n[:, 0] < -.77)] = (33, 32, 33)
    rough[engine], metal[engine] = .42, .68
    wing = (b > 1.86) & up
    joint = (np.abs((x + b*.72) % 1.84 - .92) < .016) | (np.abs((b - 1.4) % 2.22 - 1.11) < .013)
    col[wing & joint] *= .68
    col[(b < 1.9) & (x < .63) & (np.abs(x % 1.46 - .77) < .019)] *= .7
    markings(V.nation, x-wx, b-wz, wing, col)
    if V.name == 'f35c':
        col[wing & (np.abs(b-4.48) < .037)] *= .41
    if V.name == 'f35b':
        # Closed lift-fan doors behind the seat.
        edge = np.maximum(np.abs(x - 1.96) / .92, b / .79)
        col[up & (edge < 1)] *= 1.17
        col[up & (np.abs(edge - 1) < .053)] *= .52
    if V.name in ('j15', 'su33'):
        col[wing & (np.abs(b - 3.17) < .039)] *= .39
    # Framed, tinted windscreen, with a distinct front pane.
    inside = ((x-cx)/rx)**2 + (b/rz)**2
    glass = (inside < 1) & (y > cy-.18) & (n[:, 1] > -.06)
    col[glass] = (47, 67, 77) if V.name not in ('j20', 'f22') else (79, 63, 47)
    col[glass & (x > cx+rx*.5)] *= 1.31
    col[glass & ((inside > .92) | (np.abs(x-cx-rx*.50) < .043))] = (32, 36, 38)
    rough[glass], metal[glass], painted[glass] = .12, .38, 0


def imported(name, nat, size):
    base = VARIANTS.get(name, name)
    frame = FRAMES[base]
    key, offset, *_ = frame
    V = Vehicle(name, nat, size/16, air=1, style='jet', orient=base in ('j20','f22','su35'))
    from fleet_air import wing
    source = Projection()
    for i, v, f, label, visual in meshes(key):
        lo, hi = v.min(0), v.max(0)
        if base == 'j20':
            f = islands(v, f, lambda l, h: (l[1] > -1 and h[0] < 7) or h[0]-l[0] > 10)
            v[:, 0] = (v[:, 0] + .515) * (16/14.97)
        elif base == 'f22':
            f = islands(v, f, lambda l, h: l[1] > -1.44 or h[0]-l[0] > 10)
            # This export has overlapping and incomplete mirrored wing panels.
            # Re-loft the outer panels to its measured leading/trailing edges.
            x, y, z = v[f].mean(axis=1).T
            f = f[~((np.abs(z) > 1.83) & (x > -4.55) & (y < -.23) & (y > -.76))]
        elif base == 'f35':
            if name == 'f35c':
                v[:, 2] += np.sign(v[:, 2])*np.maximum(0, np.abs(v[:, 2])-3.85)*.89
        elif base == 'rafale':
            if lo[1] < -1.61 or (hi[1] < -1.17 and abs(lo[2]) < 1.69) or i in (20, 33):
                continue
        elif base == 'su35':
            if lo[1] < -1.58 and abs(lo[2]) < 2.0:
                continue
            if (hi[1] > .9 and lo[0] > -.92) or (lo[1] > .41 and hi[0] < 1.25 and lo[0] > -.71):
                continue
            if 2.54 < lo[0] and hi[0] <= 5.21 and lo[1] > .13:
                continue
            if name == 'su35' and 0 < lo[0] < 2 and hi[0] < 2.1 and abs(lo[2]+hi[2]) > 2.6:
                continue
            if name in ('j15', 'su33'):
                v[:, 2] *= 1.067
                v[:, 0] = np.maximum(v[:, 0], -7.26)
        v[:, 1] -= offset
        source.add(v, f, visual)
    source.build(V, 9100 if base == 'su35' else 9400, lambda *args: finish(V, frame, *args))
    if base == 'f22':
        wing(V, (.82,-4.56,.016,1.59), (-2.94,-3.84,-.098,5.89), .139)
    if base in ('su35','f22','mirage','tornado'):
        # Restore the sealed canopy lost to transparent or double-sided glass.
        cx, y, rx, rz = {'su35':(3.86,.623,1.39,.348), 'f22':(3.82,.754,1.69,.48),
                          'mirage':(3.13,.655,1.54,.404), 'tornado':(3.42,.655,2.02,.488)}[base]
        def rim(t):
            a = np.linspace(0, np.pi*2, 16, endpoint=False)
            k = np.sqrt(max(.002, 1 - t*t))
            return [(cx+t*rx, y - .125*t + rz*k*np.sin(i)*1.42, rz*k*np.cos(i)) for i in a]
        V.add(loft(*[rim(t) for t in np.linspace(-1,1,19)]), 'iridium' if base == 'f22' else 'glass', bevel=0)
        for t in ([.51, .03] if base == 'tornado' else [.47]):
            V.add(loft(rim(t-.025),rim(t+.025)), 'gun', bevel=0)
    if name in ('j15', 'su33', 'rafalem'):
        V.add(cyl((-5.3,-.32,0),(-7.2,-.48,0),.044,8), 'steel', bevel=0)
        V.add(cyl((-7.2,-.48,0),(-7.09,-.58,0),.05,8), 'gun', bevel=0)
        V.mark('15' if name=='j15' else '88' if name=='su33' else '41',
               (4.6,.04,.426),(0,0,1),(1,0,0),.23,'white',both=True)
    return V
