"""Separate attack helicopter cabins, main and tail rotor assemblies."""
from kit import *
from fleet_air import body,wing,missile

# Blade count, disc radius, nose width, boom, wing reach
CONFIG={'z10':('cn',5,6.61,.69,7.77,2.21),'ka52':('ru',3,6.78,1.22,7.05,3.34),
        'ah1s':('jp',2,6.65,.58,7.88,1.92),'tigerhad':('fr',4,6.41,.64,7.72,2.36),
        'tigeruht':('de',4,6.41,.64,7.72,2.36)}


def aircraft(k):
    nat,n,R,w,L,span=CONFIG[k]
    coax=k=='ka52'
    cobra=k=='ah1s'
    mast=k=='tigeruht'
    V=Vehicle(k,nat,.089,air=1,webp=dict(a=80,n=71,m=68))
    V.add(body([(-4.15,.15,.41,0,.35),(-2.46,0,.82,0,.72),(-.4,.06,1.02,0,.844),
                (1.53,-.045,.88,0,w),(3.18,-.233,.67,0,w*.97),
                (4.41,-.34,.51,0,w*.84),(5.17,-.35,.28,0,w*.45),(5.48,-.37,.12,0,.129)],16),panel=.52)
    V.add(body([(-L,1,.18,0,.128),(-5.7,.44,.26,0,.256),(-3.6,.15,.451,0,.437),(-2.53,.078,.482,0,.49)],12),panel=.5)
    V.add(prism([(-L-.36,.71),(-L+.23,.44),(-L+1.19,1.49),(-L+.82,2.29),(-L+.19,2.47)],-.093,.093),panel=.3)
    wing(V,(-L+1.79,-L+.55,.89,.01),(-L+1.35,-L+.57,.91,1.68),.095)
    if coax:
        V.sym(prism([(-L+.21,.21),(-L+1.07,.32),(-L+1.26,1.77),(-L+.74,1.82)],1.43,1.56))
    for a,b,y in ([(.51,4.16,1.1)] if coax else [(.47,2.22,1.33),(2.11,4.25,.78)]):
        stations=[(a,.46,.29,0,w*.82,.67),(a+.43,.43,y-.43,0,w*.94,.57),
                  (b-.69,.32,y-.36,0,w*.90,.62),(b,-.02,.19,0,w*.69,.74)]
        V.add(body(stations,12),'glass',bevel=0)
        for x,h,r,_,z,p in stations[1:3]:
            V.add(rod([(x,h,z),(x,h+r*.9,z*.79),(x,h+r,0),(x,h+r*.9,-z*.79),(x,h,-z)],.049,6),'body2')
        V.sym(rod([(x,h,z) for x,h,r,_,z,p in stations],.045,6),'body2')
        V.add(rod([(x,h+r,0) for x,h,r,_,z,p in stations],.035,6),'gun')
    if not cobra:
        V.sym(body([(-3.19,.63,.246,.85,.29),(-1.63,.714,.48,.864,.45),(.153,.688,.362,.823,.49),(.47,.615,.319,.849,.347)],14),panel=.37)
        V.sym(cyl((.477,.627,.849),(.523,.627,.849),.29,14),'dark')
        V.sym(tube((-2.47,.731,.88),(-3.37,.839,1.03),.257,.206,14),'heat')
    else:
        V.add(tube((-1.6,.71,0),(-3.11,.78,0),.471,.353,16),'heat')
    wing(V,(1.21,-.71,.006,.44),(.45,-.49,-.29,span),.112)
    for z in (span*.69,span):
        V.sym(box(.005,-.408,z,.954,.422,.159))
        if z==span:
            missile(V,.092,-.729,z,1.72)
        else:
            V.sym(cyl((-.797,-.64,z),(.979,-.64,z),.258,16),'under')
            for a in np.arange(6)*pi/3:
                V.sym(cyl((.966,-.64+.151*cos(a),z+.151*sin(a)),(1.014,-.64+.151*cos(a),z+.151*sin(a)),.054,7),'dark')
    if cobra:
        for x in [-1.238,1.52]:
            V.sym(cyl((x,-.57,.41),(x,-1.57,1.03),.065,9),'steel')
        V.sym(rod([(-2.63,-1.52,1.03),(2.27,-1.52,1.03),(2.88,-1.38,1.03)],.077,8),'gun')
    else:
        for x,z in [(-1.01 if coax else .68,1.26),(3.45 if coax else -5.59,.157)]:
            V.sym(cyl((x+.36,-.51 if x>0 else .35,.35),(x,-1.22,z),.068,9),'steel')
            V.sym(cyl((x,-1.24,z-.107),(x,-1.24,z+.1),.307,16),'rubber')
            V.sym(cyl((x,-1.24,z+.1),(x,-1.24,z+.124),.164,12),'wheel')
    ox,oy=(0,2.45) if mast else (4.7,-.754)
    V.add(body([(ox-.39,oy,.164,0,.17),(ox-.126,oy,.37,0,.361),(ox+.15,oy,.342,0,.35),(ox+.34,oy,.24,0,.229)]),'body2')
    V.add(cyl((ox+.32,oy,0),(ox+.392,oy,0),.192,14),'glass')
    if not mast:
        x,z=(1.2,1.155) if coax else (3.56,0)
        V.add(box(x,-.914,z,.67,.45,.397),'under')
        V.add(cyl((x,-1.11,z),(x+1.89,-1.121,z),.062,8),'gun')
    V.add(cyl((0,.689,0),(0,2.48 if mast or coax else 1.84,0),.129,12),'steel')
    for j in range(2 if coax else 1):
        h=1.774+.665*j
        V.part('rot'+str(j),(0,h,0))
        V.add(cyl((0,h-.22,0),(0,h+.182,0),.311,14),'gun')
        for i in range(n):
            M=turn('y',(i+j*.5)*360/n)
            V.add(cyl((0,h,0),(.91,h,0),.089,9),'steel',at=M)
            V.add(slab([(.67,-.14),(R-.56,-.19),(R,.062),(R,.294),(.67,.16)],h-.026,h+.028),'gun',at=M,bevel=0)
            V.add(box(R-.165,h+.029,.129,.204,.028,.235),'amber',at=M,bevel=0)
    if not coax:
        V.part('fan0',(-L+.29,1.47,.214))
        for i in range(2 if cobra else 4):
            V.add(box(.662,0,0,1.34,.184,.048),'gun',at=move(-L+.29,1.47,.214)@turn('z',i*(180 if cobra else 90)))
    return V


FLEET={k:(lambda n=k:aircraft(n)) for k in CONFIG}
