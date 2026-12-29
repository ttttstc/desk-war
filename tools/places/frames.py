# decode a frame of the game's explosion sheets to straight linear rgb + alpha
import sys,json,numpy as np
from PIL import Image
import os; F=os.path.dirname(os.path.abspath(__file__))+'/../../mirror/9/fx/'; defs=json.load(open(F+'fx.json'))
def film(c): c=c*.92; return np.clip((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0,1)
for a in sys.argv[1:]:
    s,i=a.split(':'); i=int(i); d=defs[s]; im=Image.open(F+d['file']).convert('RGBA'); w=im.width//d['cols']; h=im.height//d['rows']; c=im.crop((i%d['cols']*w,i//d['cols']*h,(i%d['cols']+1)*w,(i//d['cols']+1)*h)).resize((w*4,h*4),Image.BICUBIC); x=np.asarray(c).astype(np.float32)/255
    al=x[...,3]; E=x[...,2]**2*d.get('emax',2.6)*d.get('gain',3.2)*al
    lit=np.array(d.get('tint',[.1,.1,.1]))*(x[...,0:1]*np.array([2.0,1.5,1.1])*2.4+x[...,1:2]*np.array(d.get('ambient',[.44,.5,.55]))*1.5)
    t=np.clip(E/7,0,1)[...,None]; fire=(t**.9)*(np.array([1,.20,.02])*(1-t)**1.2+np.array([1,.52,.14])*(1-(1-t)**1.2))
    rgb=np.clip(lit/9*.5+fire,0,1)
    Image.fromarray((np.dstack([rgb**(1/2.2),al])*255).astype(np.uint8)).save(os.path.join(os.environ['WORK_DIR'], f'{s}_{i}.png'))
