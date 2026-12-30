"""Aircraft for the miniature air battles. Local coordinates run nose-up-starboard.
Dimensions are normalised for visibility; the sources in docs/domains.md describe silhouettes.
"""
from kit import *  # noqa: F403

# Country and length in battle units.
PROFILES = {
    'j15': ('cn', 1.51),
    'su33': ('ru', 1.51),
    'f35c': ('us', 1.31),
    'rafalem': ('fr', 1.37),
    'j20': ('cn', 1.49),
    'j10': ('cn', 1.25),
    'f22': ('us', 1.45),
    'f35': ('us', 1.31),
    'f35b': ('gb', 1.31),
    'su57': ('ru', 1.51),
    'su35': ('ru', 1.48),
    'typhoon': ('gb', 1.37),
    'ef2000': ('de', 1.37),
    'rafale': ('fr', 1.37),
    'mirage': ('fr', 1.24),
    'tornado': ('de', 1.36),
}


def body(stations, n=18):
    """x, height, vertical radius, centreline offset, half breadth, squareness."""
    def ring(x, y, h, z, w, p=1):
        def bend(a):
            return abs(a)**p * np.sign(a)
        return [(x, y + h*bend(sin(t)), z + w*bend(cos(t))) for t in np.arange(n)*2*pi/n]
    return loft(*(ring(*q) for q in stations))


def wing(V, root, tip, thickness, colour='body', single=False, hinge=.24):
    # Span stations are leading edge, trailing edge, y and z. Form an airfoil
    # with a sharp trailing edge and scribe the rudder, ailerons and slats.
    A,B = np.array(root),np.array(tip)
    up = unit((0,B[3]-A[3],A[2]-B[2]))
    def pt(u,v,t):
        x,a,y,z = A+(B-A)*v
        return np.array((a+(x-a)*u,y,z))+up*thickness*(1-.68*v)*t
    profile = [(0,0),(.28,.74),(.65,1),(.945,.52),(1,0),(.945,-.42),(.45,-.63),(.02,-.08)]
    add = V.add if single else V.sym
    add(loft(*[[pt(u,v,t) for u,t in profile] for v in [0,.48,1]]), colour, bevel=0, panel=.18)
    for sign in [1,-1]:
        for u,t in [(hinge,.70),(.945,.54)]:
            if sign==-1 and not single:
                continue
            p = [pt(u,v,t*sign) for v in [.085,.56,.96]]
            add(rod(p,.014,5),'gun',bevel=0)
    for v in [.56,.90]:
        add(rod([pt(0,v,0),pt(.28,v,.74),pt(.65,v,1),pt(.945,v,.52)],.012,5),'gun',bevel=0)
    add(loft(*[[pt(u,v,t*1.02) for u,t in profile] for v in [.957,1.006]]),'body2',bevel=0)
    return pt


def nozzle(V, r):
    z,add=0,V.add
    y=-.08
    add(lathe([(-7.86,r*.83),(-7.83,r),(-7.05,r*1.12),(-6.34,r*1.09),(-6.34,r*.84)],20, (0,y,z),ring=True),'heat',bevel=0)
    add(cyl((-7.59,y,z),(-7.53,y,z),r*.9,20),'dark',bevel=0)
    add(tube((-7.63,y,z),(-7.60,y,z),r*.65,r*.53,16),'team',bevel=0)
    for x in [-7.07,-6.65]:
        add(cyl((x,y,z),(x+.052,y,z),r*1.14,20),'steel',bevel=0)
    for i in range(16):
        a=i*pi/8
        def at(x,rad,da):
            return (x,y+rad*r*sin(a+da),z+rad*r*cos(a+da))
        q=[at(-7.91,1,-.174),at(-7.81,1,.174),at(-7.07,1.11,.18),at(-7.07,1.11,-.18)]
        add(plate(q,.028,(0,sin(a),cos(a))),'gun' if i%2 else 'heat',bevel=0)


def missile(V,x,y,z,long=2.9):
    V.sym(lathe([(-long*.49,.07),(-long*.46,.097),(long*.36,.097),(long*.5,.025)],10,(x,y,z)),'missile',bevel=0,share=True)
    for dx in [-.33,.18]:
        V.sym(cyl((x+dx*long,y,z),(x+dx*long+.07,y,z),.102),'amber',bevel=0,share=True)
    for i in range(4):
        fin=prism([(-long*.45,0),(-long*.45,.23),(-long*.37,.23),(-long*.25,0)],-.013,.013)
        V.sym(fin,'body2',at=move(x,y,z)@turn('x',i*90+45),bevel=0,share=True)


def aircraft(name):
    nat,size = PROFILES[name]
    if name != 'j10':
        from airframes import imported
        return imported(name,nat,size)
    V=Vehicle(name,nat,size/16,air=1,style='jet',plain=(151,155,151))

    # Narrow spine behind the canopy, a single round engine, and a drooped radome.
    V.add(body([(-6.84,-.08,.71,0,.725),(-5.28,-.04,.79,0,.794),
                (-3.35,.02,.836,0,.94),(-.8,.034,.863,0,.926),
                (1.45,.137,.716,0,.77),(3.46,.137,.663,0,.66),
                (4.91,.063,.614,0,.625),(5.55,-.038,.537,0,.56)],24),bevel=0,panel=.33)
    V.add(body([(5.54,-.038,.54,0,.568),(6.3,-.074,.46,0,.485),
                (7.1,-.147,.306,0,.321),(7.86,-.208,.021,0,.023)],24),'nose',bevel=0)
    V.add(cyl((7.79,-.202,0),(8.14,-.229,0),.018,7),'steel',bevel=0)
    nozzle(V,.661)
    V.add(body([(-5.28,.692,.097,0,.111),(-1.76,.784,.219,0,.274),
                (1.44,.828,.241,0,.413),(2.97,.827,.294,0,.434)]),bevel=0)
    arch=[(1.91,.77,.204,.331),(2.67,.903,.391,.435),(3.48,.94,.475,.47),
          (4.246,.915,.451,.439),(4.98,.785,.29,.332),(5.37,.554,.067,.122)]
    V.add(body([(x,b,h,0,w) for x,b,h,w in arch],24),'glass',bevel=0)
    for x,b,h,w in (arch[1],arch[3]):
        V.add(rod([(x,b+h*sin(t),w*cos(t)) for t in np.linspace(-.42,pi+.42,18)],.037,7),'body2',bevel=0)
    V.sym(rod([(x,b-h*.2,w*.974) for x,b,h,w in arch],.035,6),'dark',bevel=0)

    # Swept lip with a rounded centre bump, below the cockpit on the centreline.
    def mouth(x,d):
        return [(x+y*.47,-.697+y*d,z*d) for y,z in [
            (.24,0),(.345,.48),(.263,.723),(-.25,.701),(-.414,.574),
            (-.437,0),(-.414,-.574),(-.25,-.701),(.263,-.723),(.345,-.48)]]
    V.add(loft(mouth(-2.7,.42),mouth(.78,1.07),mouth(3.32,1.02),mouth(3.48,1.0)),panel=.27)
    V.add(loft(mouth(3.481,.895),mouth(3.50,.895)),'dark',bevel=0)
    V.add(body([(2.75,-.38,.31,0,.43),(3.44,-.382,.206,0,.412),(3.9,-.364,.119,0,.321)]),bevel=0)
    top=wing(V,(2.04,-5.27,.09,.59),(-3.54,-4.91,-.054,4.78),.178)
    wing(V,(3.302,1.031,.367,.633),(1.574,.873,.429,2.51),.094,'body2')
    wing(V,(-2.12,-7.13,.586,0),(-5.76,-7.23,3.48,0),.141,single=True)
    V.add(prism([(-7.42,.66),(-7.21,1.06),(-5.66,1.19),(-4.12,.59)],-.157,.157),'body2')
    V.sym(prism([(-6.38,-.438),(-6.56,-1.41),(-5.982,-1.32),(-4.743,-.396)],.481,.563),'body2')
    V.mark('10',(-5.75,2.336,.079),(0,0,1),(1,0,0),.494,both=True)
    for i in range(6):
        V.sym(box(-1.31+i*.117,.804,.434,.051,.036,.147),'gun',bevel=0)
    V.add(prism([(-1.7,.95),(-1.41,.949),(-1.66,1.242),(-1.773,1.24)],-.022,.022),'body2',bevel=0)
    for u in [.51,.811]:
        x,y,z=top(.56,u,-.56)
        V.sym(prism([(x-.56,y+.03),(x-.41,y-.294),(x+.43,y-.294),(x+.78,y+.05)],z-.047,z+.047),'body2')
        missile(V,x,y-.353,z,2.93 if u<.6 else 2.49)
    V.sym(box(-4.26,-.062,4.779,1.919,.115,.12),'body2')
    V.sym(box(-4.894,-.002,4.741,.24,.039,.094),'red',bevel=0)
    for sign in [-1,1]:
        x,y,z=top(.59,.611,.56)
        z*=sign
        V.add(box(x,y+.019,z,.163,.026,1.092),'red',bevel=0)
        def star(r):
            return [(x+cos(a*pi/5)*(r if a%2==0 else .465*r),z+sin(a*pi/5)*(r if a%2==0 else .465*r)) for a in range(10)]
        V.add(slab(star(.371),y+.026,y+.044),'amber',bevel=0)
        V.add(slab(star(.311),y+.044,y+.061),'red',bevel=0)
    return V


FLEET = {name: (lambda k=name: aircraft(k)) for name in PROFILES}
