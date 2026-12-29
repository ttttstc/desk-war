"""Cuts the bags out of their photographs: python cut.py DIR   (after photos.py used DIR). Writes DIR/mask_*.png, and DIR/masks.jpg to look at.
B: name: (photograph, size of the small picture the outline was read from, rough outline in it)"""
import cv2, sys, numpy as np
D=sys.argv[1]
B={'lays':('6924743915060_1',(276,368),[(0,28),(248,12),(240,170),(262,300),(270,356),(262,367),(30,367),(28,250),(12,120)]),
'laysg':('6924743919259_1',(276,355),[(14,6),(262,24),(250,200),(232,345),(18,348),(30,180)]),
'weilong':('6935284412918_1',(261,384),[(50,0),(215,2),(240,120),(252,384),(12,384),(35,180)]),
'qinzui':('6935284400793_1',(276,368),[(28,12),(205,20),(210,190),(242,367),(6,367),(30,200)]),
'ksbag':('6920152460061_1',(276,299),[(15,40),(240,16),(272,110),(274,240),(30,250),(14,150)])}
out=[]
for n,(f,(tw,th),P) in B.items():
    im=cv2.imread(D+'/full/'+f+'.png'); H,W=im.shape[:2]; k=600/max(H,W); s=cv2.resize(im,None,fx=k,fy=k,interpolation=cv2.INTER_AREA); h,w=s.shape[:2]; p=np.array([(x*w/tw,y*h/th) for x,y in P],np.int32)
    m=np.zeros((h,w),np.uint8); cv2.fillPoly(m,[p],1); d=cv2.dilate(m,np.ones((25,25))); e=cv2.erode(m,np.ones((45,45))); g=np.full((h,w),cv2.GC_BGD,np.uint8); g[d>0]=cv2.GC_PR_BGD; g[m>0]=cv2.GC_PR_FGD; g[e>0]=cv2.GC_FGD
    cv2.grabCut(s,g,None,np.zeros((1,65)),np.zeros((1,65)),6,cv2.GC_INIT_WITH_MASK); q=((g==1)|(g==3)).astype(np.uint8); q=cv2.morphologyEx(q,cv2.MORPH_OPEN,np.ones((9,9))); q=cv2.morphologyEx(q,cv2.MORPH_CLOSE,np.ones((15,15))); c=max(cv2.findContours(q,0,cv2.CHAIN_APPROX_NONE)[0],key=cv2.contourArea); q[:]=0; cv2.drawContours(q,[c],-1,1,-1); cv2.imwrite(D+'/mask_'+n+'.png',q*255)
    v=s.copy(); v[q==0]=v[q==0]//4+np.array([120,0,120],np.uint8); out.append(cv2.resize(v,(int(w*480/h),480)))
cv2.imwrite(D+'/masks.jpg',np.hstack(out))
