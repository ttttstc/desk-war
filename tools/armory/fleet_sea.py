"""Surface ships. Local +X is the bow, +Y the waterline normal.
Lengths and deck fittings are compressed for a tabletop silhouette.
"""
from kit import *  # noqa: F403

# Nation, side number, heavy, beam, bridge front, foremast type and height,
# after funnel count, hangar front and deck colour.
SHIPS = {
    'kunming': ('cn','172',1,1.02,2.68,'frame',4.03,2,-2.53,'deck'),
    'maya': ('jp','179',1,1.13,2.96,'tripod',4.36,2,-3.26,'gun'),
    'mogami': ('jp','1',0,1.11,3.23,'integrated',3.76,1,-1.66,'deck'),
    'nanchang': ('cn','101',1,1.06,2.64,'integrated',3.62,2,-2.56,'deck'),
    'yueyang': ('cn','529',0,1.03,3.16,'frame',3.87,1,-2.33,'deck'),
    'burke': ('us','51',1,1.18,2.91,'tripod',4.08,2,-3.58,'gun'),
    'freedom': ('us','29',0,1.27,3.68,'pole',3.83,2,-.69,'deck'),
    'gorshkov': ('ru','417',1,1.06,2.16,'integrated',4.12,1,-2.64,'deck'),
    'ster': ('ru','530',0,1.14,3.23,'dome',4.47,1,-1.45,'deck'),
    'daring': ('gb','D32',1,1.04,2.74,'globe',4.40,2,-2.20,'deck'),
    'duke': ('gb','F234',0,1.10,2.83,'frame',3.88,1,-2.60,'deck'),
    'horizon': ('fr','D620',1,1.04,2.74,'dome',4.1,2,-3.06,'deck'),
    'lafayette': ('fr','F710',0,1.08,3.13,'pyramid',4.14,1,-2.50,'deck'),
    'sachsen': ('de','F219',1,1.11,2.76,'panel',3.57,2,-2.71,'deck'),
    'braunschweig': ('de','F260',0,1.14,3.31,'panel',3.83,2,-2.81,'deck')
}


def dome(V,x,y,z,r,mat='white'):
    V.add(lathe([(-r*.62,.78*r),(0,r),(.47*r,.89*r),(.82*r,.62*r),(r,0)],12,(x,y,z),UP),mat,bevel=0)


def taper(V,a,b,y,t,w,narrow=.12,mat='body',shift=0):
    def loop(x0,x1,h,z):
        d=min(.14,z*.28,(x1-x0)*.22)
        return [(x,h,k) for x,k in [(x0,-z+d),(x0+d,-z),(x1-d,-z),(x1,-z+d),(x1,z-d),(x1-d,z),(x0+d,z),(x0,z-d)]]
    V.add(loft(loop(a,b,y,w),loop(a+shift+narrow*.42,b+shift-narrow*.42,t,w-narrow)),mat,bevel=.009,panel=.17)


def mast(V,x,y,h,kind,w=.49):
    # Low observable towers, lattice masts and rotating planar radars.
    V.add(cyl((x,y,0),(x,h+.46,0),.041,8,.019),'gun',bevel=0)
    if kind in ('frame','pole','tripod'):
        for z in [-1,1]:
            for dx in [-1,1]:
                V.add(cyl((x+dx*w*.76,y,z*w*.84),(x+.03*dx,h-.09,.035*z),.037,6,.024),'body2',bevel=0)
            for i in range(3):
                a=(h-y-.2)/4
                V.add(cyl((x-w*.62*(1-i*.22),y+i*a,z*w*.81*(1-i*.22)),(x+w*.58*(.8-i*.22),y+(i+1)*a,z*w*.81*(.8-i*.22)),.023,6),'body2',bevel=0)
        if kind!='pole':
            V.add(box(x,h-.21,0,.18,.31,1.02),'gun',at=move(x,0,0)@turn('y',23)@move(-x,0,0),bevel=.024)
    else:
        taper(V,x-w,x+w,y,h-.1,w,w*.61)
        if kind in ('dome','globe'):
            dome(V,x,h+.04,0,.41 if kind=='globe' else .31,'radome')
        if kind in ('panel','integrated'):
            for i in range(4):
                M=move(x,h-.53,0)@turn('y',i*90)@turn('z',9)
                V.add(box(w*.61,0,0,.04,.39,w*.85),'deck',at=M)
                V.add(box(w*.64,0,0,.043,.33,w*.72),'steel',at=M)
    for i in range(2):
        y0=h-.84+.45*i
        V.add(box(x,y0,0,.23,.05,1.67-i*.42),'body2',bevel=.008)
        for z in [1,-1]:
            V.add(cyl((x,y0,z*(.79-i*.21)),(x,y0+.34,z*(.79-i*.21)),.018,6),'gun',bevel=0)
            V.add(rod([(x,y0-.25,z*.18),(x,y0,z*(.72-i*.21))],.021,5),'body2',bevel=0)
    V.add(box(x,h+.15,0,.09,.045,.55),'white',bevel=.008)


def vls(V,x,y,rows,cols,step=.17):
    V.add(box(x,y,0,rows*step+.08,.04,cols*step+.08),'gun',bevel=.013)
    places=[move(x+step*(i-(rows-1)/2),y+.029,step*(j-(cols-1)/2)) for i in range(rows) for j in range(cols)]
    V.many(box(0,0,0,step*.86,.032,step*.86),places,'body2',bevel=.008)
    V.many(box(.034,.018,.038,.024,.014,.034),places,'steel',bevel=0)


def rail(V,x0,x1,z,h,n):
    for k in [.079,.16]:
        V.sym(cyl((x0,h+k,z),(x1,h+k,z),.011,5),'body2',bevel=0,share=True)
    V.many(cyl((0,0,0),(0,.17,0),.014,5),[move(x,h,s*z) for x in np.linspace(x0,x1,n) for s in (-1,1)],'body2',bevel=0)


def pad(V,x,y,w):
    for r in [.56,.61]:
        V.add(tube((x,y,0),(x,y+.012,0),r,r-.024,36),'white',bevel=0)
    V.sym(box(x,y+.008,.122,.442,.012,.052),'white',bevel=0)
    V.add(box(x,y+.008,0,.068,.012,.28),'white',bevel=0)
    V.sym(box(x,y+.008,.69*w,1.97,.012,.038),'white',bevel=0)
    V.sym(box(x-.8,y+.008,.34,.033,.012,.68),'white',bevel=0)


def gun(V,heavy):
    V.add(cyl((5.25,.77,0),(5.25,.89,0),.381,20),'deck',bevel=.012)
    V.part('turret',(5.25,.88,0))
    taper(V,4.924,5.58,.88,1.27,.32,.092,shift=-.054)
    V.add(box(5.533,1.1,0,.09,.225,.154),'dark')
    V.sym(box(5.19,1.08,.295,.291,.122,.026),'body2',at=move(0,1.08,.295)@turn('x',-14)@move(0,-1.08,-.295))
    V.part('gun',(5.5,1.1,0))
    V.muzzle=(1.02,0,0)
    V.add(lathe([(0,.078),(.154,.078),(.25,.052),(.82,.041),(.86,.047),(.911,.047),(.932,.035),(1.02,.033)],12,(5.5,1.1,0)),'gun',bevel=0)
    V.add(cyl((5.56,1.1,0),(5.98 if heavy else 5.83,1.1,0),.064,12,.054),'body2',bevel=0)


def frigate(name):
    country,num,heavy,w,b,kind,h,stacks,aft,deck=SHIPS[name]
    V=Vehicle(name,country,.1 if heavy else .085,style='naval',plain=(158,162,158))
    # The open stern has a marked helicopter landing pad. The hull sits at water level.
    widths=[(-7.94,.77),(-6.8,.86),(-4.6,.967),(-2,1),(2,1),(3.91,.89),(5.62,.68),(6.95,.35),(7.94,.012)]
    def hull(x,b):
        z=w*b
        return [(x-(max(x-5,0)*.185 if y<.3 else 0),y,k*z) for y,k in [(0,-.80),(.22,-.96),(.54,-1),(.75,-.96),(.75,.96),(.54,1),(.22,.96),(0,.80)]]
    V.add(loft(*(hull(x,b) for x,b in widths)),panel=.13,bevel=.019)
    pts=[(x,z*w*.96) for x,z in widths]+[(x,-z*w*.96) for x,z in widths[::-1]]
    V.add(slab(pts,.738,.779),deck,bevel=.012)
    V.sym(rod([(x,.056,z*w*.846) for x,z in widths[:-1]],.044,7),'tile',bevel=0)
    V.sym(rod([(x,.752,z*w*.935) for x,z in widths],.028,6),'body2',bevel=0)
    V.mark(num,(4.38,.49,w*.83),(.15,0,1),(1,0,0),.306,both=True)
    for x,z in [(6.81,.194),(6.4,.315),(5.77,.51),(-7.57,.75),(-5.6,.81)]:
        V.sym(cyl((x,.78,z),(x,.881,z),.056,8),'gun',bevel=0,share=True)
        V.sym(cyl((x,.87,z),(x,.901,z),.068,8),'body2',bevel=0,share=True)
    rail(V,-4.53,3.51,.925*w,.78,25)
    rail(V,-7.85,-4.57,.743*w,.78,12)
    for i in range(3):
        V.sym(cyl((5.58+i*.267,.57,.68*w-i*.054),(5.58+i*.267,.57,.713*w-i*.06),.048,8),'dark',bevel=0)
    V.add(rod([(7.63,.76,0),(7.63,1.17,0)],.024),'steel',bevel=0)
    # Missile deck, bridge, angled face panels and glazing.
    vls(V,4.05,.80,7 if heavy else 4,6 if heavy else 4)
    base=1.95 if name=='freedom' else 1.82 if heavy else 1.74
    bridge_width=w*(.84 if kind in ('globe','integrated','panel') else .75)
    taper(V,min(-.37,aft+.6),b,.765,base,bridge_width+.12,.23,shift=-.14)
    taper(V,b-1.55,b-.19,base-.086,base+.16,bridge_width,-.075)
    taper(V,b-1.58,b-.12,base+.153,base+.21,bridge_width+.087,.012,'body2')
    V.many(box(.0,0,0,.042,.145,.107),[move(b-.169,base+.054,z)@turn('z',-8) for z in np.linspace(-bridge_width+.162,bridge_width-.162,10)],'glass',bevel=.01)
    for i in range(4):
        V.sym(box(b-.41-i*.19,base+.06,bridge_width+.041,.146,.134,.039),'glass',bevel=.006,share=True)
    for i in range(6):
        V.sym(box(b-.75-i*.32,1.04,w*.879,.149,.094,.031),'glass',bevel=.009,share=True)
    if heavy:
        for i in [-1,1]:
            V.sym(box(.0,0,0,.561,.432,.056),'radome',at=move(b-1.34+i*.64,1.438,bridge_width+.019)@turn('x',-12),bevel=.04)
    V.sym(box(b-1.5,base+.02,.80*w,.5,.057,.37),'body2')
    V.sym(cyl((b-1.42,base+.05,.87*w),(b-1.42,base+.27,.87*w),.042,8),'steel',bevel=0)
    V.sym(rod([(b-1.63,base+.25,.79*w),(b-1.63,base+.62,.79*w)],.012,5),'gun',bevel=0)
    mx=b-1.42
    mast(V,mx,base+.052,h,kind,.46 if name!='daring' else .54)
    for sign in [-1,1]:
        dome(V,mx-.71,base+.177,sign*.51,.151)
    if name in ('horizon','duke','sachsen','braunschweig','daring','ster','lafayette'):
        mast(V,-2.78,1.527,3.02 if heavy else 2.59,'panel' if name=='braunschweig' else 'pole',.26)
        if heavy:
            V.add(box(-2.75,2.83,0,.21,.41,1.26),'dark',bevel=.036)
    # Exhaust stacks, slatted intakes and deck machinery amidships.
    for j in range(stacks):
        x=-.24-j*1.478
        t=(2.5 if name in ('burke','duke','horizon') else 2.13)-.094*j
        taper(V,x-.52,x+.522,.79,t-.18,.61,.174,shift=-.16)
        taper(V,x-.68,x+.36,t-.215,t,.441,.064,'gun',-.049)
        for k in range(6):
            V.sym(box(x-.11,1.49+k*.076,.53-.011*k,.72,.043,.054),'tile',bevel=.009,share=True)
        for i in [-1,1]:
            V.add(cyl((x-.214,t-.076,i*.207),(x-.226,t+.064,i*.207),.158,12),'dark',bevel=0)
    # RIBs in the recess below the davits.
    for x in [-1.39,-.66]:
        V.sym(rod([(x,.77,.61),(x,1.27,.66),(x,1.29,.913)],.027,6),'body2',bevel=0,share=True)
    V.sym(lathe([(-.55,.069),(-.5,.12),(.27,.13),(.54,.044)],10,(-1,.976,.753*w)),'rubber',bevel=0,share=True)
    V.sym(box(-1.16,1.11,.76*w,.18,.13,.116),'body2')
    if name=='burke':
        vls(V,-2.835,.831,7,6)
        taper(V,-4.46,-3.5,.774,1.12,.55)
    else:
        taper(V,-4.8,aft,.77,1.69,.84*w,.143)
        V.add(box(-4.8,1.19,0,.044,.749,1.04),'gun')
        V.many(box(0,0,0,.04,.057,.944),[move(-4.83,.88+.081*j,0) for j in range(9)],'steel',bevel=0)
        V.add(box(-4.62,1.73,0,.5,.07,1.35),'body2')
    y=1.15 if name=='burke' else 1.75
    V.add(cyl((-4.1,y-.142,0),(-4.1,y+.17,0),.19,14),'body2',bevel=.01)
    V.add(box(-4.118,y+.205,0,.336,.22,.286),'gun')
    dome(V,-4.067,y+.36,0,.143)
    V.add(cyl((-4.19,y+.22,0),(-4.69,y+.24,0),.037,9),'gun',bevel=0)
    for i in [-1,1]:
        dome(V,-3.55,y+.038,i*.407,.162)
    for i in range(4):
        V.sym(cyl((-.94,i*.066+1.348,.26),(-1.10,i*.066+1.60,.82),.064,8),'body2',bevel=0,share=True)
    # Davit covers and rafts are placed outside the sloping bulkhead.
    for i in range(3):
        x=-4.29+.42*i
        V.sym(lathe([(-.175,.06),(-.135,.104),(.135,.104),(.175,.06)],9,
                    (x,1.07 if name!='burke' else .91,w*.88)),'radome',bevel=0,share=True)
        for a in [-.109,.109]:
            V.sym(cyl((x+a-.011,1.07 if name!='burke' else .91,w*.88),
                      (x+a+.011,1.07 if name!='burke' else .91,w*.88),.111,9),'deck',bevel=0,share=True)
    rail(V,b-1.52,b-.21,bridge_width+.018,base+.20,7)
    for x,z in [(6.93,.25),(6.39,.39),(5.77,.53),(-7.2,.69),(-5.13,.77)]:
        V.sym(cyl((x,.783,z),(x,.805,z),.078,9),'gun',bevel=0,share=True)
    for i in range(6):
        V.sym(box(b-.51,1.0+i*.113,bridge_width+.054-.022*i,.18,.016,.054),
              'steel',bevel=0,share=True)
    V.sym(rod([(3.51,.903,w*.922),(4.67,.903,w*.739),(5.65,.903,w*.623),
               (6.93,.903,w*.318),(7.80,.903,w*.038)],.012,5),'body2',bevel=0,share=True)
    for x,z in [(3.6,.90),(4.15,.822),(4.67,.739),(5.16,.681),(5.65,.623),(6.29,.47),(6.93,.318),(7.36,.179)]:
        V.sym(cyl((x,.766,z*w),(x,.912,z*w),.013,5),'body2',bevel=0,share=True)
    V.sym(cyl((b-.642,base+.209,.45),(b-.642,base+.406,.45),.081,12),'deck',bevel=0)
    for s in (-1,1):
        dome(V,b-.642,base+.415,s*.45,.113)
    pad(V,-6.286,.781,w)
    gun(V,heavy)
    return V


FLEET = {name: (lambda k=name: frigate(k)) for name in SHIPS}

# The hulls share a waterline, not a flight deck. Ramp profiles are separate
# from the angled landing strip, so the British straight deck can take two islands.
CARRIERS={
    'shandong':('cn','17',1.96,[-.9],True,0),
    'lincoln':('us','72',1.94,[-2.04],False,4),
    'kaga':('jp','184',1.63,[.94],False,0),
    'fujian':('cn','18',1.84,[-1.82],False,3),
    'ford':('us','78',1.91,[-3.53],False,4),
    'kuznetsov':('ru','063',1.91,[-.73],True,0),
    'queen':('gb','R08',2.09,[-2.05,2.36],True,0),
    'gaulle':('fr','R91',1.99,[2.53],False,2)
}


def island(V,x,z,kind):
    # Starboard offset, never on the flying-off lane.
    L={'fujian':1.14, 'ford':.86, 'queen':.91, 'kuznetsov':1.74, 'gaulle':1.37}[kind]
    h=2.25 if kind=='queen' else 2.17
    def block(x0,x1,b,t,r,mat='body'):
        V.add(box((x0+x1)*.5,(b+t)*.5,z,x1-x0,t-b,r*2),mat,bevel=.04)
    block(x-L,x+L,1.12,1.92,.308)
    block(x-L*.85,x+L*.61,1.92,h,.257,'body2')
    for b,t,x0,x1 in [(1.75,1.96,x-L*.88,x+L*1.08),(2.05,h,x-.34,x+L*.71)]:
        block(x0-.065,x1+.045,b-.036,b+.019,.398,'deck')
        block(x0-.036,x1+.056,t-.023,t+.042,.396,'body2')
        block(x0,x1,b,t,.361,'glass')
        for s in [-1,1]:
            V.many(box(0,0,0,.027,t-b,.038),[move(i,(b+t)/2,z+.352*s) for i in np.linspace(x0,x1,10)],'body2',bevel=0)
        V.many(box(0,0,0,.036,t-b,.027),[move(x1,(b+t)/2,z+i) for i in np.linspace(-.33,.33,6)],'body2',bevel=0)
    # On the newer ships the arrays are in sloped panels, not a lattice.
    if kind in ('ford','fujian'):
        a=len(V.comps)
        if kind=='fujian':
            taper(V,x-.89,x+.41,2.09,2.76,.35,.13,shift=.055)
            taper(V,x-.64,x+.21,2.74,3.08,.22,.112)
            V.add(box(x-.19,3.105,0,.56,.086,.29),'gun')
            for xx in [x-.397,x-.206,x-.015]:
                V.add(cyl((xx,3.11,0),(xx,3.22,0),.062,8),'steel')
            V.add(cyl((x+.125,2.89,0),(x+.125,3.54,0),.033,8),'steel')
            V.add(box(x+.125,3.37,0,.074,.052,.565),'white')
        else:
            taper(V,x-.61,x+.32,2.07,2.62,.31,.039)
            taper(V,x-.54,x+.14,2.59,2.97,.26,.085)
            V.add(cyl((x-.21,2.87,0),(x-.21,3.48,0),.064,7),'body2')
            for j in range(3):
                V.add(box(x-.21,3.04+j*.13,0,.085,.032,.75-j*.13),'gun',bevel=.005)
        for c in V.comps[a:]:
            c['shape']=put(c['shape'],move(0,0,z))
        for sign in (-1,1):
            for xx in ([-.52,.033] if kind=='fujian' else [-.171]):
                mat=move(x+xx,2.424,z+sign*.297)@turn('x',-sign*10)
                V.add(box(0,0,0,.38,.313,.027),'steel',at=mat,bevel=.008)
                V.add(box(0,0,.015*sign,.333,.264,.032),'radome',at=mat,bevel=.009)
            dome(V,x+L*.77,2.304,z+.178*sign,.095)
    else:
        a=len(V.comps)
        mast(V,x-.27,h-.08,3.72 if kind=='gaulle' else 3.37,'frame' if kind in ('kuznetsov','gaulle') else 'panel',.317)
        for c in V.comps[a:]:
            c['shape']=put(c['shape'],move(0,0,z))
        for i in [-1,1]:
            dome(V,x+.316,h+.138,z+i*.194,.129)
    for i in [-1,1]:
        V.add(cyl((x-L*.95,1.97,z+i*.198),(x-L*.95,2.66,z+i*.198),.019,6),'gun',bevel=0)
    if kind=='kuznetsov' or kind=='queen' and x<0:
        block(x+.43,x+.814,h-.12,h+.31,.235)
        block(x+.415,x+.826,h+.30,h+.4,.252,'gun')
    if kind=='gaulle':
        dome(V,x-.81,2.29,z,.27,'white')
        block(x-.93,x-.56,2.44,2.85,.129)
        block(x-.88,x-.79,2.82,3.28,.48,'gun')
    elif kind=='kuznetsov':
        block(x-1.25,x-.87,2.10,2.78,.21)
        block(x-1.19,x-1.04,2.71,3.15,.44,'deck')
        dome(V,x+.89,2.53,z,.177)
        block(x+.91,x+1.63,1.81,2.07,.38,'glass')
        block(x+.86,x+1.71,2.06,2.142,.42)
        for i in range(3):
            dome(V,x-1.52+i*.32,2.156,z-.279,.113)
    elif kind=='ford':
        for side in (-1,1):
            block(x-.77,x-.581,2.12,2.52,.163)
            dome(V,x-.676,2.557,z+.118*side,.102)
    elif kind=='queen' and x>0:
        dome(V,x-.28,3.33,z,.32,'radome')


def carrier(name):
    country,num,w,islands,ramp,cat=CARRIERS[name]
    V=Vehicle(name,country,.13,style='naval',plain=(161,165,163))
    uk=name in ('queen','kaga')
    width=w*.66
    def section(x,p):
        return [(x-(max(x-4.3,0)*.29 if y<.66 else 0),y,z*width*p)
                for y,z in [(0,-.75),(.23,-.93),(.884,-1),(1.103,-1.08),(1.103,1.08),(.884,1),(.23,.93),(0,.75)]]
    V.add(loft(*[section(x,p) for x,p in [(-7.9,.86),(-6,.97),(-2,1),(2,1),(4,.91),(5.45,.72),(7.78,.09)]]),panel=.32,bevel=.035)
    plan=[(-7.99,-w*.712),(-6.62,-w),(-2.47,-w),(-1.09,-w*1.134),(2.59,-w*1.134),
          (4.09,-w*.68),(7.54,-w*.63),(7.96,-w*.48),(7.96,w*.38),(7.52,w*.586),
          (5.17,w*.64),(3.36,w),(-4.85,w),(-6.15,w*.839),(-7.92,w*.64)]
    if name=='gaulle':
        plan=[(-7.94,-w*.82),(-6.02,-w),(-2.47,-w),(1.65,-w*1.24),(3.74,-w*1.24),
              (5.79,-w*.62),(7.98,-w*.59),(7.98,w*.54),(5.1,w*.59),(4.17,w*.94),
              (2.11,w*1.025),(-5.18,w*1.025),(-7.94,w*.71)]
    if name=='ford':
        plan=[(-7.94,-w*.75),(-5.31,-w),(-2.08,-w),(-1.28,-w*1.18),(2.9,-w*1.18),
              (4.51,-w*.61),(7.12,-w*.61),(7.86,-w*.41),(7.86,w*.405),(7.07,w*.59),
              (4.58,w*.61),(3.15,w),(-6.2,w),(-7.94,w*.72)]
    if name in ('kuznetsov','shandong'):
        plan=[(-7.98,-w*.71),(-6.1,-w*.91),(-2.4,-w*.92),(1.89,-w*1.19),(3.37,-w*1.19),
              (4.85,-w*.72),(7.94,-w*.58),(7.94,w*.58),(5.33,w*.62),(3.36,w),
              (-4.39,w),(-6.16,w*.82),(-7.91,w*.63)]
    if uk:
        plan=[(-7.94,-w*.82),(-7.23,-w),(5.86,-w),(7.87,-w*.54),(7.87,w*.46),
              (6.6,w*.61),(4.9,w),(-6.97,w),(-7.94,w*.85)]
    if name=='kaga':
        plan=[(-7.96,-w*.85),(-6.9,-w),(6.57,-w),(7.91,-w*.82),(7.91,w*.82),(6.56,w),(-6.92,w),(-7.96,w*.86)]
        for x in (-6.4,-3.65,-.9,1.85,4.6):
            V.add(box(x,1.182,-.21,.054,.019,1.45),'white',bevel=0)
    V.add(slab(plan,1.01,1.129),'body2',bevel=.013)
    V.add(slab(plan,1.124,1.16),'deck',bevel=.009)
    V.add(rod([(x,1.165,z*.971) for x,z in plan+[plan[0]]],.018,5),'white',bevel=0)
    # Painted runway edges, touchdown lines, jet blast deflectors, lift pads.
    for i in [-1,1]:
        V.add(rod([(-7.7,1.176,i*.62+.10),(3.59,1.176,i*.62-(.11 if uk else .97))],.025,5),'white',bevel=0)
    for j in range(21):
        x=-7.66+j*.53
        V.add(box(x,1.172,.10-j*(.010 if uk else .051),.327,.015,.052),'amber',bevel=0)
    for x in ([] if uk else np.linspace(-6.5,-4.8,4)):
        V.add(box(x,1.194,0,.024,.022,1.16),'cable',bevel=0)
    for i in ([0,2] if name=='gaulle' else range(cat)):
        M=move(5.25,1.177,.531-i*.98) if i<2 else move(.19,1.178,-1.13-(i-2)*.602)@turn('y',6)
        V.add(box(0,0,0,4.63,.018,.087),'gun',at=M,bevel=0)
        V.add(box(0,.011,0,4.56,.014,.023),'white',at=M,bevel=0)
        V.add(box(-2.48,0,0,.241,.018,.57),'steel',at=M,bevel=.018)
        V.add(box(-2.478,.014,0,.215,.012,.53),'deck',at=M,bevel=0)
    if ramp:
        z0,z1=(-1.03,.26) if uk else (-1.068,1.03)
        xs=np.linspace(4.53,7.935,12)
        def height(x):
            return 1.175+.356*((x-4.53)/3.405)**2
        V.add(prism([(4.53,1.1),(7.935,1.1)]+[(x,height(x)) for x in xs[::-1]],z0,z1),'deck',bevel=.012)
        for z in [z0+.087,(z0+z1)/2,z1-.087]:
            V.add(rod([(x,height(x)+.01,z) for x in xs],.024,5),'white',bevel=0)
    if name=='kuznetsov':
        vls(V,3.54,1.18,4,6,.215)
        V.mark(num,(1.33,1.18,.85),UP,(0,0,1),.50,'white')
    else:
        V.mark(num,(6.3,1.184,.65 if uk else 0),UP,(0,0,1),.671,'white')
    for x in islands:
        island(V,x,w*.764,{'kaga':'gaulle','lincoln':'gaulle','shandong':'fujian'}.get(name,name))
        if name in ('shandong','lincoln','kaga'):
            mast(V,x-.86,1.73,3.29,'frame' if name=='lincoln' else 'panel',.24)
            for i in range(3):
                dome(V,x-.39+i*.36,2.34,w*.863,.123)
            V.mark(num,(x,1.95,w*.764-.31),(0,0,-1),(-1,0,0),.21)
    lifts={'kaga':[(-3.14,1.26),(4.27,.67)],'lincoln':[(-5.02,1.42),(-3.84,-1.56),(.64,1.48),(2.49,1.48)],'shandong':[(-3.24,1.42),(2.49,1.38)],'ford':[(.45,1.48),(2.51,1.48),(-4.0,-1.56)],
           'fujian':[(-4.61,1.34),(1.07,1.34)],
           'queen':[(-4.31,1.56),(.0,1.56)],
           'gaulle':[(-4.30,1.46),(-.26,1.46)],
           'kuznetsov':[(-3.26,1.41),(2.38,1.41)]}
    for x,z in lifts[name]:
        V.add(box(x,1.129,z,1.22,.096,.87),'gun',bevel=.02)
        V.add(box(x,1.174,z,1.16,.016,.826),'deck',bevel=.008)
    # Starboard and port galleries, ribs, side doors, rescue boats, deck lights.
    for sign in (-1,1):
        for i in range(16):
            x=-6.37+i*.76
            z=sign*(w*(.82 if x>3.3 or x< -5 else .985))
            if x>4.4:
                z*=.74
            V.add(box(x,.936,z*.968,.76,.213,.204),'body2')
            V.add(box(x,.957,z,.51,.094,.053),'gun',bevel=.009)
            V.add(prism([(x-.22,.617),(x-.22,.971),(x+.147,.971)],-.036,.036),'body2',at=move(0,0,z*.958))
            V.add(cyl((x,.943,z),(x,1.128,z),.021,6),'white',bevel=0)
        for i in [-1,1]:
            z=sign*(w*.962)
            x=i*3.124
            V.add(box(x,.889,z,.866,.207,.872),'body')
            V.add(cyl((x,.966,z),(x,1.294,z),.158,12),'body2')
            dome(V,x,1.36,z,.144)
            V.add(cyl((x,1.23,z),(x+.263*i,1.29,z+.314*sign),.034,8),'gun',bevel=0)
        for i in range(8):
            x=-2.44+.562*i
            z=sign*(w*.916)
            V.add(lathe([(-.227,.06),(-.179,.097),(.179,.097),(.227,.06)],10,(x,.71,z)),'radome',bevel=0)
            for a in [-.118,.118]:
                V.add(cyl((x+a,.71,z),(x+a+.027,.71,z),.104,9),'steel',bevel=0)
    # Folded deck aircraft on the starboard parking strip, out of the landing lane.
    parking={'kaga':[(-6,1.03),(-5.16,1.04),(-2.01,1.06)],'lincoln':[(-6.32,1.09),(-5.71,1.18),(-3.44,1.22),(-.37,1.21),(1.53,1.17),(3.71,1.02)],'shandong':[(-5.84,1.09),(-5.14,1.2),(-4.43,1.21),(.64,1.31),(1.35,1.31)],'ford': [(-6.45,1.09),(-5.79,1.19),(-5.13,1.17),(-1.96,1.25),(-1.31,1.27),(-.67,1.27),(3.57,1.09)],
             'fujian': [(-6.19,1.03),(-5.49,1.11),(-3.53,1.23),(.096,1.21),(2.15,1.19),(2.84,1.15)],
             'queen': [(-6.37,1.32),(-5.61,1.32),(-3.46,1.29),(3.81,1.26),(4.58,1.22)],
             'gaulle': [(-6.18,1.21),(-5.39,1.24),(-3.41,1.31),(-2.68,1.31),(-1.95,1.31)],
             'kuznetsov': [(-6.1,1.003),(-5.42,1.12),(-4.67,1.19),(1.606,1.218)]}
    for x,z in parking[name]:
        M=move(x,1.217,z)@turn('y',69)
        V.add(lathe([(-.379,.049),(-.203,.081),(.14,.071),(.395,.01)],8),'body2',at=M,bevel=0)
        V.add(slab([(.127,0),(-.125,.238),(-.222,.236),(-.176,0),(-.222,-.236),(-.125,-.238)],.018,.052),'body2',at=M,bevel=0)
        V.add(lathe([(.006,.012),(.125,.04),(.228,.008)],8,(0,.061,0)),'glass',at=M,bevel=0)
        for z0 in ([0] if name=='gaulle' else [-.06,.06]):
            V.add(prism([(-.364,0),(-.364,.178),(-.27,.175),(-.12,0)],z0-.01,z0+.01),'body2',at=M,bevel=0)
    return V


FLEET.update({name:(lambda k=name: carrier(k)) for name in CARRIERS})
