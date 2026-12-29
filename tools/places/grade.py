# finish: glow, embers, haze, grain, colour
import sys,numpy as np,cv2
src,dst,w=sys.argv[1],sys.argv[2],int(sys.argv[3]); im=cv2.imread(src).astype(np.float32)/255; H,W=im.shape[:2]; rng=np.random.default_rng(11); k=W/1920
lin=im**2.2
hot=np.clip(im.max(2)-.72,0,1)[...,None]*im*2.2
glow=sum(cv2.GaussianBlur(hot,(0,0),s*k)*g for s,g in ((10,.35),(40,.35),(130,.55)))
glow*=np.array([.35,.72,1.25]); out=1-(1-np.clip(im,0,1))*(1-np.clip(glow,0,.95))
sp=np.zeros((H,W,3),np.float32)
def spark(x,y,l,a,th,c):
    p=[(int((x+l*t*np.cos(a))*16),int((y+l*t*np.sin(a)+t*t*l*.12)*16)) for t in np.linspace(0,1,8)]
    cv2.polylines(sp,[np.array(p)],False,c,max(1,int(th)),cv2.LINE_AA,4)
for (cx,cy,n,R) in ((.93,.62,150,.62),(.03,.70,34,.2)):
    for _ in range(n):
        a=rng.uniform(-np.pi*1.02,.02); r=(rng.random()**.6)*R*W*.62; x=cx*W+r*np.cos(a); y=cy*H+r*np.sin(a)*.8; e=rng.uniform(.6,1.4); spark(x,y,rng.uniform(4,46)*k*(1-r/(R*W)),a+rng.normal(0,.12),rng.choice([1,1,2,2,3])*k*1.1,(.12*e,.5*e,1.3*e))
soft=cv2.GaussianBlur(sp,(0,0),2.2*k); wide=cv2.GaussianBlur(sp,(0,0),9*k)
out=1-(1-np.clip(out,0,1))*(1-np.clip(sp*.85+soft*.8+wide*1.3,0,1))
# large soft embers close to the lens
for _ in range(26):
    x,y=rng.uniform(.35,1)*W,rng.uniform(.05,.95)*H; r=rng.uniform(3,15)*k; d=np.zeros((H,W),np.float32); cv2.circle(d,(int(x),int(y)),int(r),1,-1,cv2.LINE_AA); d=cv2.GaussianBlur(d,(0,0),1.3*k+r*.12); out+=d[...,None]*np.array([.05,.24,.55])*rng.uniform(.15,.5)
yy,xx=np.mgrid[0:H,0:W].astype(np.float32); v=1-.42*np.clip(((xx/W-.56)/.72)**2+((yy/H-.52)/.72)**2,0,1)**1.4
out=np.clip(out,0,1)*v[...,None]
l=out.mean(2,keepdims=True); out=out+(np.array([.030,.030,.014])*(1-l)**3)           # teal shadows
out=np.clip(out,0,1); out=out*out*(3-2*out)*.35+out*.65
l=out@np.array([.114,.587,.299],np.float32); out=l[...,None]+(out-l[...,None])*1.12
g=cv2.GaussianBlur(rng.normal(0,1,(H,W)).astype(np.float32),(0,0),.7); out+=g[...,None]*.013
out=np.clip(out,0,1); o=cv2.resize((out*255).astype(np.uint8),(w,round(H*w/W)),interpolation=cv2.INTER_AREA); b=cv2.GaussianBlur(o,(0,0),1.1); o=cv2.addWeighted(o,1.35,b,-.35,0); cv2.imwrite(dst,o)
