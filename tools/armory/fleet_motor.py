"""Seven-nation armoured silhouettes. +X is forward. Units are metres."""
from kit import *

# country, hull length, half beam, deck, running gear (negative = tyres),
# pivot, turret length, breadth, roof, barrel, role
PROFILES={
 'ztq15': ('cn',6.96,1.62,1.39,6,-.19,3.44,2.73,2.16,4.97,'tank'),
 'type10':('jp',7.12,1.61,1.36,5,.16,4.24,3.04,2.12,4.73,'tank'),
 'sprut': ('ru',7.04,1.56,1.29,7,-.17,2.64,2.55,2.01,5.56,'tank'),
 'type16':('jp',8.44,1.49,1.95,-4,-.81,3.81,2.71,2.76,4.66,'tank'),
 'bmp3':  ('ru',7.15,1.59,1.53,6,.09,2.27,2.19,2.13,3.75,'twin'),
 'type89':('jp',6.79,1.57,1.73,6,-.24,2.49,2.21,2.47,2.61,'ifv'),
 'puma':  ('de',7.49,1.8,1.86,6,-.29,2.21,1.98,2.55,2.97,'ifv'),
 'wiesel':('de',3.55,.919,1.21,3,-.62,1.19,1.11,1.67,1.69,'scout'),
 'm1126': ('us',6.96,1.39,2.16,-4,.29,.83,.75,2.54,1.22,'rws'),
 'plz05': ('cn',7.98,1.78,1.57,6,-1.15,4.33,3.04,2.99,6.84,'arty'),
 'type99':('jp',8.13,1.63,1.67,7,-1.21,4.68,3.02,3.21,6.94,'arty'),
 'm109a7':('us',6.98,1.64,1.66,7,-.81,4.42,2.97,3.05,5.05,'arty')
}


def armor(name):
    nat,L,w,deck,n,x,l,b,roof,gun,role=PROFILES[name]
    tank=role=='tank'
    arty=role=='arty'
    small=name=='wiesel'
    V=Vehicle(name,nat,(.69 if small else .98 if tank else .92)/L,webp=dict(a=80,n=71,m=68))
    a=L/2
    if n>0:
        r=.286 if small else min(.39,(L-2.1)/n*.46)
        z=w-.31 if not small else .72
        wide=.36 if small else .53
        y=r+.096
        xs=np.linspace(-a+.96 if not small else -1.09,a-.96 if not small else .66,n)
        e=a-(.23 if small else .39)
        rr=.204 if small else .295
        tub(V,[(-a,.8),(-a+.24,.41),(a-.41,.38),(a,.87),(a-.41,deck-.09),(-a,deck-.09)],z-.19)
        tracks(V,z,wide,[(xs[0],y,r),(xs[-1],y,r),(e,.697,rr),(.43*e,1,.083),(-.46*e,1,.083),(-e,.68,rr)],top=(3,4),pitch=.17 if small else .222)
        road_wheel(V,xs,y,z,r,wide*.81,'spoke' if name in ('ztq15','type10','type89') else 'disc')
        sprocket(V,-e,.68,z,rr,wide*.86)
        idler(V,e,.697,z,rr,wide*.81)
        if name in ('puma','ztq15','type10','type89'):
            for i in range(n):
                X=(i+.5)*L/n-a
                V.sym(box(X,1.15,w-.032,L/n-.032,.613,.108),panel=.58)
                V.sym(box(X,1.38,w+.029,L/n-.09,.089,.063),'body2')
    else:
        xs=[-.366*L,-.139*L,.136*L,.366*L]
        tyre_wheels(V,xs,.57,.424,w-.233,n=28,lugs=24)
        underbody(V,-a+.23,a-.33,.731,axles=xs,track=w-.23)
        for s in [-1,1]:
            for X in xs:
                fender(V,X,.58,.63,s*(w-.44),s*w)
    # The slope breaks at the driver's hatch. Raised sponsons clear the wheels.
    mid=min(deck-.088,1.24 if n<0 else 1.12)
    V.add(prism([(-a,.871),(a-.5,.803),(a,mid),(a-1.35,deck),(-a+.18,deck),(-a,deck-.18)],-.76*w,.76*w),panel=.78,bevel=.041)
    V.sym(prism([(-a,mid),(a,mid),(a-1.36,deck),(-a+.18,deck)],.736*w,w),panel=.58)
    for s in [-1,1]:
        lamp(V,a-.139,mid+.091,s*w*.86,.067)
        hook(V,a-.109,mid-.058,s*w*.67)
        if not small:
            tools(V,-a+.32,deck,w*s*.884)
    hatch(V,a-(1.54 if not small else 1.03),deck,-.57*w,.279 if not small else .198)
    end=a-1.39 if arty or role=='ifv' else -a+1.36
    grille(V,end-1.16,end,.12,w*.76,deck+.009,11)
    if not small:
        for side in [-1,1]:
            V.add(box(-a+.39,deck+.066,side*w*.78,.57,.135,.39),'body2',panel=.6)
        V.add(box(-a-.026,1.154,0,.07,.59,1.31),'body2')
        V.add(box(-a-.079,1.154,0,.06,.44,1.18),'body')
        bolts(V,[(-a-.09,1.32,i*.18) for i in range(-3,4)],(-1,0,0))
    if name=='m1126':
        for i in range(5):
            V.sym(box(-2.79+i*.904,1.737,1.336,.88,.79,.155),panel=.5)
        for X in [-2.36,-1.36]:
            hatch(V,X,deck,0,.37,split=True)
    V.part('turret',(x,deck,0))
    V.add(cyl((x,deck-.04,0),(x,deck+.19,0),b*.379,24),'gun')
    back=x-l*.57
    front=x+l*.43
    y=roof-(.52 if arty else .26 if tank else .19)
    if name in ('sprut','bmp3'):
        V.add(lathe([(0,b*.46),(.219,b*.5),(roof-deck-.07,b*.365)],26,(x,deck+.07,0),UP),panel=.73)
    else:
        cut=.14 if arty else .31
        V.add(slab([(back,-b*.391),(back+.235,-b*.49),(x+l*.133,-b*.49),(front,-b*cut),(front,b*cut),(x+l*.133,b*.49),(back+.235,b*.49),(back,b*.391)],deck+.094,roof),bevel=.053,panel=.58)
        if tank:
            for j in range(3):
                zz=.32+j*.36
                dx=front+.106-j*.223
                V.sym(prism([(x,deck+.19),(dx-.12,deck+.138),(dx+.26,y),(dx-.04,roof+.032),(x,roof)],zz,zz+.347),panel=.32)
            basket(V,back-.47,back,deck+.164,roof-.09,-.96,.96)
        elif arty:
            V.add(box(back-.04,y,0,.112,.927,1.161),'body2',panel=.43)
            for j in range(3):
                V.sym(box(back+.53+j*.967,roof-.566,b*.5,.891,.684,.138),'body2',panel=.56)
                V.sym(box(back+.52+j*.967,roof-.314,b*.53,.84,.033,.065),'gun')
            for j in range(4):
                V.add(box(back-.178,deck+.205+j*.27,.996,.134,.042,.426),'steel')
            for j in range(2):
                V.add(cyl((front-.32,y+.213,j*.23),(front+.54,y+.213,j*.23),.095,12),'under')
        elif role=='ifv':
            V.sym(box(x-.21,y,b*.53,1.47,.486,.47),panel=.25)
            for zz in [-.115,.115]:
                V.sym(cyl((x+.49,y,b*.53+zz),(x+.579,y,b*.53+zz),.097,14),'dark')
    if b>1.25:
        hatch(V,x-.478,roof,.542,.288,split=arty)
        pano(V,x+.08,roof,-.53,.153,.426,box_head=name in ('puma','type10'))
        sight(V,x+.52,roof,.31,.341,.217,.38)
        if arty or name in ('type10','ztq15'):
            rws(V,x-.514,roof,-.184,.76)
        for s in [-1,1]:
            antenna(V,back+.37,roof,s*b*.319,1.25,.067)
            smoke(V,move(x+.39,roof-.106,s*b*.47)@turn('y',-s*41),1,4)
        V.mark('0'+str(abs(n))+'2',(x,roof-.28,b*.495),(0,0,1),(1,0,0),.23,both=True)
    else:
        sight(V,x,roof,.11,.32,.272,.32)
        antenna(V,x-.39,deck,-.572,.98)
    V.part('gun',(front-.124,y,0))
    V.add(box(front-.052,y,0,.515,.399 if not arty else .62,.469 if not arty else .661),'body2',bevel=.047)
    long=barrel(V,(front+.083,y,0),gun,.147 if arty else .112 if tank else .079 if role=='twin' else .052,
                evac=(.38,.53,.183 if arty else .143) if tank or arty else None,sleeves=(.22,.76),
                brake='double' if arty else 'collar' if tank else None)
    V.muzzle=(long-front+.124,0,0)
    if role=='twin':
        barrel(V,(front,y,.263),2.388,.052)
    return V


FLEET={k:(lambda n=k:armor(n)) for k in PROFILES}

def truck(name):
    # Japan's Type 03 and French MAMBA carry round canisters; the US
    # launcher has rectangular cells on an articulated semi-trailer.
    nat,L,axes,count={'mamba':('fr',10.3,4,8),'patriot':('us',13.5,5,4),
                      'type03':('jp',10.7,4,6),'archer':('gb',12.3,3,0)}[name]
    V=Vehicle(name,nat,1.12/L,webp=dict(a=78,n=71,m=68))
    a=L/2
    xs=[-a+1.23,-a+2.77,a-1.74] if axes==3 else [-a+1.36,-a+2.81,a-3.36,a-1.27]
    if axes==5:
        xs.insert(2,.63)
    tyre_wheels(V,xs,.62,.467,1.136,'mil',lugs=20)
    underbody(V,-a+.17,a-.15,.862,.55,.32,xs,.61,1.06)
    for X in xs:
        V.sym(box(X,1.328,1.151,1.53,.082,.512),'under')
    cab(V,a-2.41,a-.15,1.301,1.33,2.21,2.98,rake=.35,tuck=.16,split=2)
    bumper(V,a-.114,1.019,1.337)
    V.add(box(-1.196,1.229,0,L-2.49,.366,2.161),'body2',panel=.3)
    for s in [-1,1]:
        for X in [-a+.64,.4]:
            jack(V,X,1.18,s*1.324,.79)
        stowbox(V,-.62,.8,.73,1.39,s*.793,s*1.225)
        V.add(box(a-3.07,1.984,s*.98,.84,1.227,.619),panel=.5)
        antenna(V,a-3.19,2.556,s*1.05,.99)
    grille(V,a-3.66,a-2.55,-.72,.72,2.593,11)
    V.add(box(a-3.04,1.99,0,1.244,1.189,1.523),'under',panel=.55)
    V.mark('08',(a-1.75,1.814,1.304),(0,0,1),(1,0,0),.25,both=True)
    pivot=-a+1.38
    V.part('turret',(pivot,1.434,0))
    V.add(cyl((pivot,1.37,0),(pivot,1.761,0),.853,20),'gun')
    V.sym(prism([(pivot-.667,1.653),(pivot+.856,1.653),(pivot+.28,2.385),(pivot-.169,2.456)],.85,1.044),'body2')
    if not count:
        V.add(box(pivot,2.374,0,2.66,1.468,2.21),panel=.45)
        for i in range(5):
            V.sym(box(pivot-1.01+i*.494,2.486,1.117,.47,.969,.069),'body2',panel=.41)
        V.part('gun',(pivot+.71,2.637,0))
        V.add(box(pivot+.794,2.615,0,1.373,.572,.588))
        end=barrel(V,(pivot+1.143,2.637,0),6.48,.139,evac=(.311,.47,.182),sleeves=(.22,.688),brake='double')
        V.muzzle=(end-pivot-.71,0,0)
    else:
        y=2.28
        V.part('gun',(pivot,y,0))
        long=5.44 if axes==5 else 4.24
        V.add(box(pivot+long*.41,y-.744,0,long+.27,.213,2.33),panel=.53)
        V.port=[]
        for j in range(count):
            cols=count//2
            h=y+(.32 if j<cols else -.32)
            z=(j%cols-(cols-1)*.5)*2.27/cols
            if axes==5:
                launch_pod(V,pivot-.78,pivot+long,h,z,.569,1.041,1,1,.247,5)
            else:
                r=.251 if count==8 else .306
                V.add(cyl((pivot-.78,h,z),(pivot+long,h,z),r,16),panel=.16)
                for X in [-.76,.396,1.85,3.486,long]:
                    V.add(cyl((pivot+X-.063,h,z),(pivot+X+.062,h,z),r+.022,16),'body2')
                V.add(cyl((pivot+long+.063,h,z),(pivot+long+.084,h,z),r-.028,16),'gun')
            V.port.append((long+.08,h-y,z))
        for X in [.09,1.98,3.795]:
            V.sym(box(pivot+X,y,1.194,.131,1.47,.067),'body2')
            V.add(box(pivot+X,y+.689,0,.139,.079,2.411),'body2')
        V.muzzle=(long+.08,0,0)
    return V


FLEET.update({k:(lambda n=k:truck(n)) for k in ('type03','patriot','archer','mamba')})
