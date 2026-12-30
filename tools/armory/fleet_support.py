"""British MIV, German scout and Japanese wheeled artillery. Dimensions in metres."""
from kit import *  # noqa: F403
from fleet_de import boxer_module


def remote_station(V, x, y, size):
    """The whole head turns, only the gun cradle pitches. Independent of optics."""
    V.part('turret', (x, y, 0))
    m = move(x, y, 0) @ np.diag([size, size, size, 1])
    V.add(lathe([(0,.35),(.06,.35),(.08,.27),(.20,.21)], 22, axis=UP), at=m, bevel=0)
    V.add(box(0,.23,0,.48,.16,.48), at=m, bevel=.02, panel=.4)
    for s in (-1, 1):
        V.add(prism([(-.18,.23),(.21,.23),(.17,.54),(-.11,.55)], s*.211-.029,s*.211+.029), at=m, bevel=.012)
        V.add(cyl((.058,.46,s*.218),(.058,.46,s*.264),.07,12), 'body2', at=m,bevel=0)
    V.add(box(.04,.385,-.365,.42,.32,.216), at=m, bevel=.022)
    V.add(box(.256,.39,-.365,.035,.241,.19),'dark',at=m,bevel=.008)
    for h,r in [(.43,.067),(.323,.031)]:
        V.add(cyl((.265,h,-.36),(.289,h,-.36),r,14),'glass',at=m,bevel=0)
    V.part('gun',(x+.058*size,y+.46*size,0))
    machine_gun(V,m @ move(.058,.448,0),long=.95,r=.025)
    V.muzzle=(1.10*size,0,0)


def boxer():
    V=Vehicle('boxer','gb',.126,webp=dict(a=77,n=72,m=67))
    # Use our existing drive module and door. The troop carrier has a flat
    # dismount roof with four hatches instead of the radar turret.
    boxer_module(V)
    for s in (-1,1):
        for x in [-2.82,-1.68]:
            V.add(box(x,2.378,s*.63,.91,.081,.83), 'body2',bevel=.022)
            for dx in [-.3,.3]:
                V.add(box(x+dx,2.423,s*1.02,.16,.054,.1),'steel',bevel=.009)
            V.add(rod([(x-.095,2.407,s*.33),(x-.095,2.475,s*.33),(x+.095,2.475,s*.33),(x+.095,2.407,s*.33)],.016),'gun',bevel=0)
        V.add(rod([(-3.3,2.31,s*1.15),(-3.3,2.49,s*1.15),(-1.14,2.49,s*1.15),(-1.14,2.31,s*1.15)],.024),'body2',bevel=0)
        V.add(box(-.89,2.43,s*1.03,.34,.145,.25),bevel=.014)
        smoke(V,frame((-.91,2.49,s*1.04),UP,(.52,0,s)),rows=1,cols=3,up=37)
        # Folded mirror brackets on the sides of the driver's hatch.
        V.add(rod([(2.27,1.67,s*1.21),(2.20,1.95,s*1.57),(2.19,2.08,s*1.57)],.018),'gun',bevel=0)
        V.add(box(2.18,2.08,s*1.56,.077,.24,.19),'body2',bevel=.012)
        V.add(box(2.135,2.08,s*1.56,.018,.199,.15),'glass',bevel=0)
        V.mark('32',(-2.20,1.95,1.45*s),(0,.28,s),(-s,0,0),.24)
    hatch(V,.6,2.35,.67,.274,blocks=4)
    grille(V,-1.25,-.71,-.35,.35,2.36,7)
    remote_station(V,-.14,2.346,1.04)
    return V


def fennek():
    V=Vehicle('fennek','de',.146,webp=dict(a=78,n=72,m=68))
    xs=(-1.57,1.67)
    tyre_wheels(V,xs,.544,.396,1.027,n=28,lugs=23)
    underbody(V,-2.44,2.4,.49,.48,.24,xs,.55,.98)
    monocoque(V,[(-2.80,.72,1.08,1.36,.73,1.12,1.07),(-2.52,.46,1.12,1.46,.79,1.22,1.13),
        (.86,.46,1.12,1.51,.81,1.22,1.12),(1.86,.54,1.06,1.31,.82,1.17,.99),
        (2.67,.79,.98,1.11,.62,1.02,.89)],bevel=.033,panel=.7)
    monocoque(V,[(-2.16,1.37,1.45,1.62,1.06,1.04,.92),
        (-1.24,1.39,1.58,1.81,1.15,1.05,.85),(.69,1.4,1.6,1.81,1.15,1.06,.85),
        (1.59,1.29,1.41,1.45,1,.98,.94)],bevel=.024,panel=.58)
    for x in xs:
        fender(V,x,.552,.601,.97,1.26,18,162,n=8)
    for s in (-1,1):
        window(V,[(1.566,1.476,.021*s),(1.566,1.476,.85*s),(.78,1.795,.727*s),(.78,1.795,.021*s)],(1,.6,0),glass_in=.108)
        window(V,[(1.39,1.51,s*.996),(.19,1.46,s*1.145),(.18,1.78,s*.901),(.68,1.799,s*.87)],(.24,.53,s))
        door(V,[(-.872,.74,s*1.135),(.83,.74,s*1.135),(.79,1.366,s*1.179),(-.872,1.366,s*1.179)],(0,0,s))
        V.add(rod([(-.89,.65,s*1.17),(-.84,.508,s*1.29),(.85,.508,s*1.29),(.9,.65,s*1.17)],.027),'gun',bevel=0)
        V.add(rod([(1.58,1.38,s*.92),(1.58,1.64,s*1.28),(1.48,1.71,s*1.28)],.017),'gun',bevel=0)
        V.add(box(1.47,1.71,s*1.28,.072,.21,.156),'body2',bevel=.011)
        lamp(V,2.55,1.135,s*.82,.088)
        hook(V,2.674,.92,s*.46)
        V.add(box(-2.81,1.141,s*.886,.047,.102,.21),'red',bevel=.01)
        antenna(V,-1.65,1.74,s*.714,1.09,.26)
        stripe(V,(-.86,1.14,s*1.247),(-.32,1.14,s*1.247),.043,(0,0,s))
        V.mark('26',(.31,1.02,s*1.236),(0,0,s),(-s,0,0),.183)
    hatch(V,-.39,1.81,.49,.244,blocks=4)
    hatch(V,-.39,1.81,-.49,.244,blocks=4)
    grille(V,-2.68,-2.18,-.77,.77,1.47,11)
    # Folding mast and binocular head above the aft observation position.
    V.add(box(-1.18,1.86,0,.59,.18,.57),bevel=.03)
    for z in (-.126,.126):
        V.add(rod([(-1.32,1.85,z),(-1.02,2.21,z),(-1.4,2.62,z)],.065,8),'body2',bevel=0)
    V.add(box(-1.37,2.66,0,.39,.32,.68),bevel=.027)
    for z,r in [(-.158,.111),(.069,.08),(.229,.05)]:
        V.add(cyl((-1.2,2.668,z),(-1.122,2.668,z),r,18),'gun',bevel=0)
        V.add(cyl((-1.125,2.668,z),(-1.116,2.668,z),r*.85,16),'glass',bevel=0)
    smoke(V,frame((-2.19,1.57,0),UP,(-1,0,0)),rows=1,cols=6)
    # Vent lids, protective headlight hoops and latches at the back.
    for side in (-1,1):
        stowbox(V,-2.58,-1.95,1.462,1.667,*sorted([.61*side,.975*side]),out=side)
        for x in (-.64,-.14,.36):
            V.add(cyl((x,1.258,side*1.199),(x,1.258,side*1.256),.025,8),'steel',bevel=0)
        for x in xs:
            for dz in [-.02,.02]:
                V.add(rod([(x-.64,.796,side*(1.239+dz)),(x-.46,1.063,side*(1.239+dz)),
                    (x-.21,1.173,side*(1.239+dz)),(x+.28,1.173,side*(1.239+dz)),
                    (x+.54,1.017,side*(1.239+dz)),(x+.64,.856,side*(1.239+dz))],.014,7),'body2',bevel=0)
        V.add(rod([(2.52,1.066,side*.66),(2.566,1.214,side*.717),(2.58,1.228,side*.93),(2.519,1.051,side*.998)],.021,8),'gun',bevel=0)
        hook(V,-2.794,.899,side*.68,-1)
        V.add(cyl((-1.42,2.578,.344*side),(-1.42,2.578,.392*side),.096,16),'body2',bevel=.009)
    for i in range(4):
        V.add(cyl((-1.12,1.82,-.37+i*.19),(-1.12,1.948,-.37+i*.19),.031,10),'steel',bevel=0)
    remote_station(V,.336,1.814,.80)
    return V


def type19():
    V=Vehicle('type19','jp',.100,webp=dict(a=77,n=72,m=66))
    # Four axle truck, forward cab, equipment lockers and open rear platform.
    xs=(-3.71,-2.18,2.08,3.85)
    tyre_wheels(V,xs,.628,.47,1.09,n=26,lugs=22)
    underbody(V,-4.9,5.02,.866,.54,.28,xs,.63,1.04)
    V.add(box(0,1.244,0,9.87,.249,2.25),'under',panel=.4)
    cab(V,2.91,5.02,1.275,1.336,2.17,2.932,rake=.235,tuck=.102,split=2)
    bumper(V,5.015,1.046,1.292)
    hatch(V,3.57,2.934,-.613,.28,blocks=0)
    V.add(box(2.28,1.945,0,1.18,1.166,2.32),'body2',panel=.95)
    grille(V,1.93,2.72,-.76,.76,2.53,10)
    for s in (-1,1):
        for x in xs:
            V.add(box(x,1.31,s*1.102,1.538,.097,.50),'under',bevel=.013)
        for x in [3.12,4.736,-4.444]:
            V.add(box(x,.92,s*1.124,.06,.78,.47),'rubber',bevel=.008)
        for x in [1.088,.00,-1.04]:
            stowbox(V,x-.504,x+.504,1.35,2.059,*sorted([s*.66,s*1.238]),out=s)
        stowbox(V,-1.04,1.16,.693,1.18,*sorted([s*.642,s*1.207]),out=s)
        V.add(box(-3.16,1.46,s*1.107,3.74,.134,.493),panel=.65)
        for x in [-4.69,-3.84,-2.81]:
            V.add(rod([(x,1.52,s*1.29),(x,1.74,s*1.35),(x+.48,1.74,s*1.35),(x+.48,1.51,s*1.29)],.022),'body2',bevel=0)
        V.add(cyl((-3.96,1.18,s*.738),(-5.02,.704,s*.876),.107,12),'under',bevel=0)
        V.add(cyl((-4.189,1.263,s*.733),(-5.015,1.63,s*.88),.075,10),'steel',bevel=0)
        jack(V,-1.636,1.34,s*1.26,.76)
        V.add(box(-4.88,1.42,s*1.065,.174,.135,.243),'red',bevel=.01)
        antenna(V,2.123,2.485,s*1.061,1.046,.09)
        stripe(V,(.62,1.744,s*1.26),(1.52,1.744,s*1.26),.061,(0,0,s))
    # Stowed rear spade and twin travel supports, no enclosed turret.
    V.add(prism([(-5.26,.36),(-5.12,.35),(-4.957,1.812),(-5.111,1.8)],-1.22,1.22),bevel=.034,panel=.8)
    for z in (-1.10,-.65,0,.65,1.10):
        V.add(prism([(-5.26,.402),(-4.89,1.298),(-5.041,1.75)],z-.04,z+.04),'body2',bevel=.016)
    V.add(box(.16,1.82,0,2.95,.65,1.288),panel=.84)
    V.part('turret',(-3.338,1.463,0))
    V.add(lathe([(0,.94),(.146,.94),(.218,.821),(.245,.76)],24,(-3.338,1.416,0),UP),bevel=0)
    for s in (-1,1):
        V.add(prism([(-4.08,1.604),(-2.43,1.604),(-2.756,3.224),(-3.227,3.478),(-3.690,2.87)],*sorted([s*.426,s*.642])),bevel=.046,panel=.8)
        V.add(cyl((-3.14,3.234,s*.401),(-3.14,3.234,s*.741),.213,18),'body2',bevel=.013)
        V.add(cyl((-2.684,1.788,s*.686),(-3.122,3.172,s*.692),.079,10),'steel',bevel=0)
    V.part('gun',(-3.14,3.234,0))
    V.add(box(-3.469,3.209,0,1.922,.608,.768),bevel=.062,panel=.85)
    V.add(box(-4.40,3.253,0,.38,.438,.533),'gun',bevel=.025)
    for s in (-1,1):
        V.add(cyl((-3.87,3.476,s*.262),(-1.168,3.476,s*.262),.117,16),'body2',bevel=.01)
        V.add(cyl((-3.1,2.99,s*.211),(-.608,2.99,s*.211),.074,12),'gun',bevel=0)
    end=barrel(V,(-2.80,3.234,0),7.747,.176,sleeves=(.18,.245,.48,.87),n=20,brake='double')
    V.muzzle=(end+3.14,0,0)
    return V


FLEET=dict(boxer=boxer,fennek=fennek,type19=type19)
