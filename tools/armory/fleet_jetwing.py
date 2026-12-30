"""Original small-scale airframes. Profile dimensions are artistic proportions."""
from kit import *
from fleet_air import body, wing, missile

# nation, table length, span/2, shoulder, trailing edge, tip sweep, tip chord,
# engine offset, vertical fin cant, canopy length, code
JETS = {
 'j35': ('cn',1.36,5.62,2.47,-3.56,-1.88,1.58,.73,.98,3.2,'35'),
 'j35a':('cn',1.34,5.14,2.33,-3.36,-1.94,1.42,.73,.98,3.2,'351'),
 'j36': ('cn',1.61,7.54,5.58,-7.67,-3.56,1.25,1.34,0,3.72,'36'),
 'j16': ('cn',1.49,5.48,1.74,-3.81,-2.21,1.36,1.14,.19,4.43,'16'),
 'j11b':('cn',1.48,5.43,1.77,-3.77,-2.18,1.4,1.14,.19,3.39,'11'),
 'j15t':('cn',1.51,5.81,1.95,-3.81,-2.23,1.43,1.14,.19,3.55,'15'),
 'f15e':('us',1.46,5.39,2.07,-3.6,-1.9,1.31,.78,.04,4.34,'15'),
 'f15j':('jp',1.45,5.38,2.08,-3.56,-1.9,1.29,.78,.04,3.32,'42'),
 'fa18e':('us',1.4,5.98,1.24,-3.09,-1.27,1.39,.74,.97,3.39,'18'),
 'f16c':('us',1.23,5.21,1.63,-3.25,-1.44,1.15,0,0,3.61,'16'),
 'f2a':('jp',1.29,5.66,1.97,-3.45,-1.34,1.54,0,0,3.52,'52')
}


def jet(name):
    nat,size,span,lead,trail,tip,chord,gap,cant,canopy,code=JETS[name]
    V=Vehicle(name,nat,size/16,air=1,style='jet',plain=(144,149,149),webp=dict(a=80,n=73,m=71))
    delta=name=='j36'
    su=name in ('j16','j11b','j15t')
    eagle=name.startswith('f15')
    stealth=name.startswith('j35') or delta
    carrier=name in ('j15t','fa18e','j35')
    waist=2.25 if delta else 1.57 if stealth or eagle else 1.31 if gap else .82
    nose=1.21 if delta else .69 if su else .74
    end=-7.85 if su else -7.16
    V.add(body([(end,.12,.19,0,.18),(-6,.08,.52,0,.81 if su else waist*.86),
                (-4,.04,.77,0,waist),(-1,.1,.86,0,waist),(1.78,.11,.83,0,waist*.89),
                (3.36,.09,.75,0,nose*1.18),(5.17,.04,.68,0,nose),(5.93,-.02,.58,0,.88*nose)],24),bevel=0,panel=.41)
    V.add(body([(5.92,-.02,.58,0,.88*nose),(6.53,-.08,.48,0,.76*nose),
                (7.45,-.167,.238,0,.41*nose),(8,-.239,.024,0,.033)],24),'body2' if stealth else 'nose',bevel=0)
    start=5.48-canopy
    arch=[(start+canopy*t,.7+y,r,nose*w) for t,y,r,w in
          [(0,.03,.16,.32),(.16,.169,.331,.613),(.47,.241,.46,.698),(.77,.204,.383,.622),(.94,.077,.22,.414),(1,-.13,.104,.12)]]
    V.add(body([(x,y,r,0,w) for x,y,r,w in arch],22),'glass',bevel=0)
    for x,y,r,w in (arch[1:4] if canopy>4 else [arch[1],arch[3]]):
        V.add(rod([(x,y+r*sin(t),w*cos(t)) for t in np.linspace(-.31,3.45,15)],.03,6),'body2',bevel=0)
    V.sym(rod([(x,y-r*.25,w*.94) for x,y,r,w in arch],.038,6),'gun',bevel=0)
    V.add(body([(-5.83,.52,.11,0,.14),(-2,.78,.31,0,.474),(start+.38,.793,.25,0,.47)]),panel=.2)
    # Separate ducts and exhausts. Keep the underbody tunnel open on Flankers.
    for z in ([-gap,0,gap] if delta else [-gap,gap] if gap else [0]):
        r=.77 if not gap else .61 if delta else .646
        y=.43 if delta and z==0 else -.54 if not gap or su else -.195
        aft=-6.61 if su else -7.48
        mouth=3.16 if not gap else 2.92 if eagle else 2.35 if stealth else 1.61 if su else 1.08
        V.add(body([(aft+.57,-.06,r*.88,z,r*.93),(-4.5,-.07,r*1.08,z,r*1.098),
                    (-1,y*.75,r*1.1,z,r*1.09,.68),(mouth,y,r,z*1.29,r*.94,.63)],16),bevel=0,panel=.33)
        V.add(body([(mouth,y,.89*r,z*1.29,.834*r,.64),(mouth+.038,y,.86*r,z*1.29,.81*r,.64)],16),'dark',bevel=0)
        V.add(lathe([(-.05,r*.85),(.35,r),(.79,r*.97),(.81,r*.83),(.04,r*.72)],20,(aft,-.06,z)),'heat',bevel=0)
        V.add(cyl((aft+.033,-.06,z),(aft+.088,-.06,z),r*.739,18),'dark',bevel=0)
        for i in range(14):
            a=2*pi*i/14
            V.add(cyl((aft,-.06+r*.86*cos(a),z+r*.86*sin(a)),(aft+.44,-.06+r*cos(a),z+r*sin(a)),.022,5),'steel',bevel=0)
    if not delta:
        wing(V,(4.15 if not eagle else 2.82,-1.4,.24,.57),(lead,-1.82,.199,2.21 if not eagle else 1.81),.149)
    top=wing(V,(lead,trail,.14 if not eagle else .48,.73),(tip,tip-chord,.089,span),.21)
    if delta:
        wing(V,(2.88,-7.41,.105,1.06),(-1.01,-5.47,.1,5.04),.245,'body2')
        V.add(body([(-3.4,.88,.19,0,.53),(-.8,.943,.393,0,.747),(.5,1.07,.29,0,.694)]),'body2')
        V.add(box(.505,1.081,0,.065,.394,1.05),'dark')
    else:
        z0=1.37 if su else 1.47 if eagle else 1.04 if gap else 0
        wing(V,(-2.51,-7.44,.47,z0),(-5.13,-6.98,3.22 if gap else 3.91,z0+cant),.136,single=not gap)
        wing(V,(-3.45,-7.81,-.021,.57),(-6.138,-7.327,-.088,3.46 if gap else 2.97),.121,'body2')
        if su or not gap:
            V.sym(prism([(-6.96,-.3),(-6.73,-1.14),(-6.32,-1.07),(-5,-.3)],.6+gap*.75,.686+gap*.75),'body2')
        if name=='j15t':
            wing(V,(3.29,1.38,.31,.81),(2.26,1.27,.41,2.43),.09)
        if not stealth:
            for v in (.58,.985):
                x,y,z=top(.58,v,-.72)
                V.sym(box(x,y-.115,z,1.38,.256,.112),'body2')
                missile(V,x,y-.31,z,2.59)
        if name=='f15e':
            V.sym(body([(-4,-.2,.18,1.32,.24),(-1.11,-.29,.63,1.33,.74),(2.61,-.24,.144,1.41,.28)]),'body2')
        if carrier:
            V.add(cyl((-5.05,-.54,0),(-7.73,-.819,0),.055,8),'gun')
            V.sym(rod([top(u,.688,.91) for u in (.05,.28,.75,.96)],.027,6),'steel')
    for x in np.linspace(-2.75,-1.29,7):
        V.sym(box(x,.827,.487,.063,.047,.28),'gun',bevel=0)
    V.mark(code,(4.56,.1,nose),(0,0,1),(1,0,0),.34,both=True)
    return V


FLEET={k:(lambda n=k:jet(n)) for k in JETS}
