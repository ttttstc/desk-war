import gzip, json,numpy as np,sys
from PIL import Image
import os
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','mirror','9','tables','')
def load(k):
    d=R+k+'/'; J=json.load(open(d+'table.json')); b=open(d+'shape.bin','rb').read()
    if J.get('compression') == 'gzip': b=gzip.decompress(b)
    T={n:np.frombuffer(b,t,count=c,offset=o) for n,(o,c,t) in J['tab'].items()}
    def mesh(q):
        P=T[q+'p'].reshape(-1,4)[:,:3]/32767*J[q]['size']; N=T[q+'n'].reshape(-1,4)[:,:3]/127.; U=T[q+'u'].reshape(-1,2)/65535.; return P,N,U,T[q+'i'].reshape(-1,3).astype(int)
    return J,T,mesh
def comps(P,I):
    # weld by position then union
    key=np.round(P*20000).astype(np.int64); _,w=np.unique(key,axis=0,return_inverse=True); w=w.ravel(); F=w[I]
    import scipy.sparse as sp, scipy.sparse.csgraph as g
    n=w.max()+1; A=sp.coo_matrix((np.ones(len(F)*2),(np.r_[F[:,0],F[:,1]],np.r_[F[:,1],F[:,2]])),shape=(n,n)); c,l=g.connected_components(A,directed=False); return l[F[:,0]]
