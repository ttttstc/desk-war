"""Diffuse sky visibility and contact falloff for static room geometry."""
import base64
import gzip
import json
from pathlib import Path
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from embreex.mesh_construction import TriangleMesh
from embreex.rtcore_scene import EmbreeScene

work,room=sys.argv[1:]
out=Path(__file__).resolve().parents[3]/'mirror/9/rooms'
def unpack(text,dtype='f'):
    return np.frombuffer(base64.b64decode(text),dtype=dtype).reshape(-1,3)

pos,normal,faces=[],[],[]
base=0
for name,p,n,t in json.loads((Path(work)/(room+'.json')).read_text()):
    p=unpack(p)
    pos.append(p)
    normal.append(unpack(n))
    faces.append(unpack(t,'i')+base)
    base+=len(p)
xyz=np.vstack(pos)
N=np.vstack(normal)
scene=EmbreeScene()
model=TriangleMesh(scene,xyz,np.vstack(faces))

def irradiance(p,n,rays,flat=False):
    # A cosine-weighted spiral on each receiver. Bias along the normal to
    # avoid counting the surface itself. Two radii retain soft contact seams.
    result=np.zeros(len(p),'f')
    p=p+n*.028
    u=np.cross(n,np.array([.17,.004,1.],'f'))
    u/=np.maximum(1e-8,np.linalg.norm(u,axis=1,keepdims=True))
    v=np.cross(n,u)
    if flat:
        # Jitter the receiver sample azimuth to suppress regular banding.
        phi=np.random.default_rng(282).uniform(0,6.283185,len(p)).astype('f')[:,None]
        c,s=np.cos(phi),np.sin(phi)
        u,v=c*u-s*v,s*u+c*v
    for i in range(rays):
        r=(i+.5)/rays
        a=i*2.39996323
        d=np.sqrt(r)*np.cos(a)*u+np.sqrt(r)*np.sin(a)*v+np.sqrt(1-r)*n
        dist=scene.run(p,d.astype('f'),query='DISTANCE')
        result+=.65*np.exp(-dist*1.32)+.35*np.exp(-dist*.147)
    return np.clip(1.-result*(1.22/rays),.065,1.)

light=irradiance(xyz,N,64)
# Large receivers are sampled per texel below, not at the corners of a face.
out.joinpath(room+'.bin').write_bytes(gzip.compress((light*255+.5).astype('u1').tobytes(),compresslevel=9,mtime=0))

size=(704,456)
xx,zz=np.meshgrid(np.linspace(-38,38,size[0]),np.linspace(-25,25,size[1]))
height={'living':-13.241,'balcony':-13.241,'tub':1.87,'puddle':-.288,'pool':.463,'poolair':-12.537,'avenue':-13.288,'sink':1.652}[room]
y=np.full_like(xx,height)
if room=='living':
    # Rug and raised woven border above the floor.
    y[(abs(xx)<20.84)&(abs(zz-.41)<12.79)]=-12.99
p=np.column_stack([xx.ravel(),y.ravel(),zz.ravel()]).astype('f')
n=np.zeros_like(p)
n[:,1]=1
m=irradiance(p,n,80,True).reshape(*xx.shape)
a=gaussian_filter(m,.93)
im=Image.fromarray(np.round(a*255).astype('u1'))
im.save(out/(room+'-light.webp'),method=6,quality=95)
print(room,len(xyz),'vertices',len(np.vstack(faces)),'triangles',round((out/(room+'.bin')).stat().st_size/1024),'KiB')
