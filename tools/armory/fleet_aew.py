"""Early warning miniatures. Original geometry, references in docs/domains.md."""
from kit import *  # noqa: F403
from fleet_air import body, wing

NATIONS = dict(e767='jp', kj500='cn', e3='us', a50='ru', e7='gb', e3f='fr', e3a='de')


def engine(V, x, y, z, r, prop):
    # Separate intake lip, dark fan face, spinner and hot core. The older
    # Sentry engines have long narrow nacelles, unlike the French CFM56s.
    if prop:
        V.sym(lathe([(-1.54, .19), (-.35, .39), (.58, .37), (.8, .25)], 14,
                    (x, y, z)), share=True, bevel=0)
        V.sym(cyl((x+.78, y, z), (x+1.27, y, z), .225, 12, .035), 'steel', bevel=0)
        blade = prism([(-.032, .16), (-.066, 1.02), (.005, 1.15), (.066, .96), (.031, .17)], -.076, .076)
        for i in range(6):
            V.sym(put(blade, move(x+.94, y, z) @ turn('x', i*60+12)), 'tile',
                  share=True, bevel=0)
        return
    V.sym(lathe([(-1.08, r*.66), (-.37, r), (.58, r), (.78, r*.94),
                 (.78, r*.84), (.58, r*.8)], 16, (x, y, z)), 'body2', share=True, bevel=0)
    V.sym(cyl((x+.58, y, z), (x+.62, y, z), r*.82, 16), 'dark', share=True, bevel=0)
    V.sym(cyl((x+.61, y, z), (x+.76, y, z), r*.26, 10, .02), 'steel', share=True, bevel=0)
    V.sym(cyl((x-1.31, y, z), (x-.95, y, z), r*.5, 14, r*.66), 'gun', share=True, bevel=0)
    V.sym(cyl((x-1.34, y, z), (x-1.31, y, z), r*.44, 14), 'dark', share=True, bevel=0)


def aircraft(name):
    prop, il, wedge = name=='kj500', name=='a50', name=='e7'
    high = prop or il
    V = Vehicle(name, NATIONS[name], .079 if high else .083, air=1, style='naval', webp=dict(a=77,n=69,m=71), plain=(146,153,155))
    r = 1.15 if high else 1.02 if wedge or name=="e767" else .86
    # Upswept cargo ramp on the transports, long tapered rear cone on 707s.
    V.add(body([(-9.94,.68,.107,0,.11), (-8.2,.57,.34,0,.38),
                (-5.85,.32 if high else .19,r*.73,0,r*.77),
                (-4,0,r,0,r), (4.91,0,r,0,r), (6.9,0,r*.99,0,r*.98),
                (7.8,-.03,r*.92,0,r*.91), (8.49,-.13,r*.72,0,r*.76),
                (9.17,-.235,r*.5,0,r*.57), (9.78,-.26,r*.258,0,r*.29),
                (9.99,-.26,.065,0,.063)], 20), bevel=0, panel=.3)
    # Glazing wraps around the cockpit with a central divider and side panes.
    for x1,x2,z1,z2 in [(8.78,8.49,.035,.37),(8.42,8.05,.42,.66),(7.98,7.62,.68,.794)]:
        def p(x,z,h):
            return (x+h*.59, r*(.29-h*.45), r*z)
        V.sym(plate([p(x1,z1,-.46),p(x2,z2,-.46),p(x2,z2,.29),p(x1,z1,.29)],.065,(1,1,1)),
              'glass', bevel=0)
    if high:
        V.sym(body([(-4.85,-.56,.1,.88,.075),(-3.7,-.49,.44,1,.32),
                    (.5,-.49,.39,1,.28),(1.77,-.48,.09,.88,.1)],12), 'body2', bevel=0)
    else:
        V.add(body([(-3,-.52,.19,0,.55),(-1.2,-.64,.41,0,1.25),
                    (1.58,-.68,.4,0,1.15),(3,-.65,.14,0,.57)],12),'body2',bevel=0)
    # Build engine mounts from wing stations to keep pylons attached on
    # the straight Y-9, high swept Il-76 and low swept passenger airframes.
    root = (3.28 if not prop else 2.58,-1.76,.84 if high else -.48,.57)
    tip = ((.58 if prop else -1.95 if high else -2.87),-1 if prop else -3.86,
           .62 if high else .28,10.53 if high else 9.74 if wedge or name=="e767" else 9.12)
    top=wing(V,root,tip,.316)
    for v in ([.35] if wedge or name=="e767" else [.26,.63]):
        x,y,z=top(.86,v,0)
        radius=.62 if name=="e767" else .56 if wedge or il else .474 if name=='e3f' else .36
        x+=.43
        drop=.21 if prop else 1.0 if il else .79
        V.sym(prism([(x-1.47,y+.066),(x-.18,y+.1),(x+.25,y-drop+.18),(x-.86,y-drop+.07)],
                    z-.08,z+.08),'body2',share=True,bevel=.025)
        engine(V,x,y-drop,z,radius,prop)
    for v in (.28,.48,.67,.84):
        x,y,z=top(.12,v,-.42)
        V.sym(lathe([(-.54,.018),(-.19,.087),(.38,.085),(.67,.04)],8,(x,y,z)), 'body2', bevel=0)
    # Il-76 T-tail, twin auxiliary plates on the Y-9, conventional jet tails.
    h=4.6 if il else 4.08
    wing(V,(-5.29,-9.36,.37,0),(-8.25,-9.95,h,0),.166,single=True)
    y=h-.19 if il else .58
    wing(V,(-6.54,-9.5,y,.04),(-8.57,-9.76,y+.32,4.03 if high else 3.35),.133)
    if prop:
        V.sym(prism([(-8.89,.05),(-9.51,.12),(-9.21,2.13),(-8.63,2.1),(-8.13,.8)],
                    3.17,3.25),'body2',bevel=.025)
        V.sym(prism([(-4.96,-.3),(-6.69,-1.38),(-7.52,-1.32),(-7.27,.32)],
                    .47,.55),'body2',bevel=.024)
        V.sym(box(-1.6,.07,1.122,4.23,.56,.15),'radome',bevel=.065)
    if wedge:
        # MESA dorsal fin and the long horizontal top hat.
        V.add(prism([(-4.71,.72),(-4.7,2.29),(-.18,2.29),(.74,.82)],-.19,.19),'body2',bevel=.045)
        V.add(box(-1.98,2.39,0,5.81,.274,1.07),'body',bevel=.092)
        V.sym(box(-2.25,1.81,.201,3.86,.54,.056),'radome',bevel=.02)
        V.sym(prism([(-4.8,-.41),(-6.83,-1.42),(-7.47,-1.37),(-7.41,.15)],.51,.61),'body2')
    else:
        x=-1.38 if prop else -2.24
        height=2.55 if high else 2.25
        rad=2.46 if high else 2.09
        V.sym(prism([(x-1.52,.61),(x-.91,height),(x+.21,height),(x+1.37,.58)],
                    .39,.55),'body2',bevel=.042)
        V.add(lathe([(-.296,.18),(-.257,rad*.68),(-.119,rad*.988),(.041,rad),
                     (.21,rad*.76),(.342,rad*.31),(.35,0)],40,(x,height,0),(0,1,0)),
              'body2' if high else 'tile',bevel=0)
        if not high:
            V.add(box(x,height+.355,0,1.42,.022,.41),'white',bevel=0)
            for k in [-1,1]:
                V.add(plate([(x+k*.71,height+.35,-.21),(x+k*rad*.987,height+.073,-.21),
                             (x+k*rad*.987,height+.073,.21),(x+k*.71,height+.35,.21)],
                            .032,(0,1,0)),'white',bevel=0)
        elif prop:
            V.add(cyl((x,height+.33,0),(x,height+.49,0),.55,24,.27),'body2',bevel=0)
            for k in range(3):
                V.add(put(box(.0,.0,1.62,.051,.044,1.31),move(x,height+.233,0) @ turn('y',120*k) @ turn('x',6)),'gun',bevel=0)
    for x in [4.16,5.63,6.1]:
        V.add(prism([(x,r-.04),(x-.35,r+.298),(x-.19,r+.278),(x+.23,r-.025)],-.032,.032),
              'body2',bevel=0)
    V.add(cyl((4.4,r-.05,0),(4.4,r+.085,0),.083,9),'red',bevel=0)
    V.mark(dict(e767='502',kj500='500',a50='50',e3='USAF',e3a='NATO',e3f='36',e7='08')[name],
           (-8.14,2.79,.097),(0,0,1),(1,0,0),.395,both=True)
    return V


FLEET={name:(lambda k=name: aircraft(k)) for name in NATIONS}
