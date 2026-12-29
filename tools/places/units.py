"""The game's own vehicles and soldiers as Blender objects, for the pictures of poster.py. 1 unit of the game's models is 10 cm of the table."""
import bpy, json, gzip, struct, base64, os, numpy as np
from mathutils import Vector
M = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'mirror', '9', 'models', ''); MEN = os.path.join(os.environ['WORK_DIR'], 'men.json')
def img(p,data=False):
    i=bpy.data.images.load(p,check_existing=True); i.colorspace_settings.name='Non-Color' if data else 'sRGB'; return i
def mat(name): 
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree; return m,n,n.nodes['Principled BSDF']
def simple(name,c,r=.5,metal=0,emit=0,coat=0,trans=0):
    m,n,b=mat(name); b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=r; b.inputs['Metallic'].default_value=metal; b.inputs['Coat Weight'].default_value=coat; b.inputs['Transmission Weight'].default_value=trans
    if emit: b.inputs['Emission Color'].default_value=(*c,1); b.inputs['Emission Strength'].default_value=emit
    return m
def load(name):
    if os.path.exists(M+name+'.json'):
        D=json.load(open(M+name+'.json')); P={}
        for k,p in D['parts'].items():
            f=lambda s,t: np.frombuffer(base64.b64decode(p[s]),t)
            P[k]=(f('p','<i2').reshape(-1,3).astype(float)/32767*1, f('nr','i1').reshape(-1,4)[:,:3]/127., f('uv','<u2').reshape(-1,2)/65535., f('i','<u4' if p.get('wide') else '<u2').reshape(-1,3),p['ext'])
        return D,P
    B=gzip.open(M+name+'.bin').read(); L=struct.unpack('<I',B[4:8])[0]; D=json.loads(B[8:8+L]); o=8+L; P={}
    for k in ['hull','turret','gun']:
        if k not in D['parts']: continue
        p=D['parts'][k]
        def take(t,c,s):
            nonlocal o
            a=np.frombuffer(B,t,c,o); o+=a.nbytes
            return np.cumsum(a.reshape(-1,s),0,dtype=a.dtype) if s else a
        v=take('<i2',p['n']*3,3); nr=take('i1',p['n']*4,0).reshape(-1,4); uv=take('<u2',p['n']*2,2); i=take('<u2',p['tris']*3,1).reshape(-1,3)
        P[k]=(v/32767.,nr[:,:3]/127.,uv/65535.,i,p['ext'])
    return D,P
cache={}
def vmat(name,D,tint):
    m,n,b=mat(name+str(tint)); T=lambda s,d: (lambda t:(setattr(t,'image',img(M+name+s+'.webp',d)),t)[1])(n.nodes.new('ShaderNodeTexImage'))
    a=T('_a',False); mix=n.nodes.new('ShaderNodeVectorMath'); mix.operation='MULTIPLY'; mix.inputs[1].default_value=tint
    n.links.new(a.outputs[0],mix.inputs[0]); n.links.new(mix.outputs[0],b.inputs['Base Color'])
    r=T('_m',True); sp=n.nodes.new('ShaderNodeSeparateColor'); n.links.new(r.outputs[0],sp.inputs[0]); n.links.new(sp.outputs[1],b.inputs['Roughness']); n.links.new(sp.outputs[2],b.inputs['Metallic'])
    nm=T('_n',True)
    if D.get('meta',{}).get('objN'):
        # object space (x, y up, z) of the game turned into this file's axes
        s=n.nodes.new('ShaderNodeSeparateColor'); c=n.nodes.new('ShaderNodeCombineXYZ'); n.links.new(nm.outputs[0],s.inputs[0])
        def rng(o,neg=False):
            q=n.nodes.new('ShaderNodeMapRange'); q.inputs['To Min'].default_value=1 if neg else -1; q.inputs['To Max'].default_value=-1 if neg else 1; n.links.new(o,q.inputs[0]); return q.outputs[0]
        n.links.new(rng(s.outputs[0]),c.inputs[0]); n.links.new(rng(s.outputs[2],True),c.inputs[1]); n.links.new(rng(s.outputs[1]),c.inputs[2])
        t=n.nodes.new('ShaderNodeVectorTransform'); t.vector_type='NORMAL'; t.convert_from='OBJECT'; t.convert_to='WORLD'; n.links.new(c.outputs[0],t.inputs[0]); nn=n.nodes.new('ShaderNodeVectorMath'); nn.operation='NORMALIZE'; n.links.new(t.outputs[0],nn.inputs[0]); n.links.new(nn.outputs[0],b.inputs['Normal'])
    else:
        q=n.nodes.new('ShaderNodeNormalMap'); n.links.new(nm.outputs[0],q.inputs['Color']); n.links.new(q.outputs[0],b.inputs['Normal'])
    return m
def mesh(name,P,UV,I,N=None):
    me=bpy.data.meshes.new(name); me.from_pydata(P.tolist(),[],I.tolist()); u=me.uv_layers.new(); idx=np.empty(len(me.loops),int); me.loops.foreach_get('vertex_index',idx); uv=UV[idx].copy(); uv[:,1]=1-uv[:,1]; u.data.foreach_set('uv',uv.ravel()); me.polygons.foreach_set('use_smooth',np.ones(len(me.polygons),bool))
    if N is not None: me.normals_split_custom_set_from_vertices(N.tolist())
    return me
ax=lambda v: np.stack([v[:,0],-v[:,2],v[:,1]],1)
def put(name,x,y,a,z=0,turret=0,gun=0,tint=(1,1,1),tilt=(0,0),k=1):
    if (name,tint) not in cache:
        D,P=load(name); m=vmat(name,D,tint); parts={}
        for key,(v,nr,uv,i,ext) in P.items():
            me=mesh(name+key,ax(v*ext),uv,i,ax(nr)); me.materials.append(m); parts[key]=me
        lo=min((ax(v*e)[:,2]+D['pivots'].get(q,[0,0,0])[1]).min() for q,(v,_,_,_,e) in P.items()); cache[name,tint]=(D,parts,lo)
    D,parts,lo=cache[name,tint]; root=bpy.data.objects.new(name,None); bpy.context.scene.collection.objects.link(root); root.location=(x,y,z-lo*k); root.rotation_euler=(tilt[0],tilt[1],a); root.scale=(k,k,k)
    objs={}
    for key,me in parts.items():
        o=bpy.data.objects.new(name+key,me); bpy.context.scene.collection.objects.link(o); objs[key]=o
    pv=lambda q: Vector((lambda p:(p[0],-p[2],p[1]))(D['pivots'].get(q,[0,0,0])))
    for key,o in objs.items():
        if key=='gun' and 'turret' in objs: o.parent=objs['turret']; o.location=pv('gun')-pv('turret'); o.rotation_euler=(0,-gun,0)
        else: o.parent=root; o.location=pv(key)
        if key=='turret': o.rotation_euler=(0,0,turret)
    return root,objs
# ---- men
MD=json.load(open(MEN)); muv=np.array(MD['uv']); mcol=np.array(MD['col']); men={}
def manmat(tint):
    m,n,b=mat('man'+str(tint)); b.inputs['Roughness'].default_value=.8; t=n.nodes.new('ShaderNodeTexImage'); t.image=img(M+'soldier_a.webp'); at=n.nodes.new('ShaderNodeAttribute'); at.attribute_name='paint'; at2=n.nodes.new('ShaderNodeAttribute'); at2.attribute_name='pic'
    mu=n.nodes.new('ShaderNodeVectorMath'); mu.operation='MULTIPLY'; mu.inputs[1].default_value=tint; n.links.new(t.outputs[0],mu.inputs[0]); mx=n.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; n.links.new(at2.outputs['Fac'],mx.inputs[0]); n.links.new(at.outputs[0],mx.inputs[6]); n.links.new(mu.outputs[0],mx.inputs[7]); n.links.new(mx.outputs[2],b.inputs['Base Color']); return m
def man(pose,x,y,a,tint=(1.15,1.1,.9),z=0,size=.36):
    if (pose,tint) not in men:
        q=MD['poses'][pose]; me=mesh('man',ax(np.array(q['p'])),np.maximum(muv,0),np.array(q['i']).reshape(-1,3)); c=me.color_attributes.new('paint','FLOAT_COLOR','POINT'); cc=mcol.copy(); cc[:,3]=1; cc[:,:3]=np.minimum(cc[:,:3],1)**1.0; c.data.foreach_set('color',cc.ravel()); p=me.attributes.new('pic','FLOAT','POINT'); p.data.foreach_set('value',(muv[:,0]>-.5).astype(np.float32)); me.materials.append(manmat(tint)); men[pose,tint]=me
    o=bpy.data.objects.new('man',men[pose,tint]); bpy.context.scene.collection.objects.link(o); o.location=(x,y,z); o.rotation_euler=(0,0,a); o.scale=(size,)*3; return o