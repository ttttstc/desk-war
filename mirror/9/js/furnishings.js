// Cloth, leaf and upholstery geometry. Room coordinates are in game units.
import * as T from 'three';

const pi=Math.PI,cos=Math.cos,sin=Math.sin;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

// A parametric surface, with fixed tip positions across LOD and bake runs.
export function sheet(nx,ny,fn,flip=false) {
  const g=new T.PlaneGeometry(1,1,nx,ny), p=g.attributes.position;
  for(let i=0;i<p.count;i++)p.setXYZ(i,...fn((i%(nx+1))/nx,Math.floor(i/(nx+1))/ny));
  if (flip) for(let i=0;i<g.index.count;i+=3) {
    const a=g.index.getX(i);g.index.setX(i,g.index.getX(i+1));g.index.setX(i+1,a);
  }
  g.computeVertexNormals();
  return g;
}

// A sewn, sprung cushion with rolled edging and short tension creases near
// the corners. Unlike a bevelled block, the broad faces also catch light.
export function cushion(width,height,depth,round,pillow=false) {
  const nx=pillow?13:10,ny=pillow?13:7,nz=pillow?5:9;
  const g=new T.BoxGeometry(2,2,2,nx,ny,nz), p=g.attributes.position;
  const q=new T.Vector3(), norm=new T.Vector3(), axes=new T.Vector3(width/2,height/2,depth/2);
  const h=(x,t)=>Math.exp(-x*x*t);
  for(let i=0;i<p.count;i++) {
    const a=p.getX(i), b=p.getY(i), c=p.getZ(i);
    q.set(a,b,c).multiply(axes);
    norm.set(Math.sign(a)*Math.max(0,Math.abs(q.x)-width/2+round),
      Math.sign(b)*Math.max(0,Math.abs(q.y)-height/2+round),
      Math.sign(c)*Math.max(0,Math.abs(q.z)-depth/2+round));
    q.sub(norm).addScaledVector(norm.normalize(),round);
    if(pillow) {
      const seam=Math.pow(Math.abs(c),.55);
      const stretch=(1-a*a)*(1-b*b);
      const fold=.063*sin(14*a+4*b)*h(Math.abs(b)-.86,24)+.058*cos(15*b+3*a)*h(Math.abs(a)-.86,34);
      q.z=c*(.36+depth*.565*Math.pow(stretch,.58)+fold);
      q.x=width*.5*a*(1.-.08*seam-.064*(1.-b*b))+.099*sin(4*b+1.3);
      q.y=height*.5*b*(1.-.066*seam-.072*(1.-a*a))+.064*cos(4*a);
      q.z+=.202*a*b+.12*sin(5*a+2*b)*h(stretch,21);
    } else {
      const border=Math.max(Math.abs(a),Math.abs(c));
      q.y+=b*(1.-a*a)*(1.-c*c)*.178+.037*b*sin(a*20+c*2)*h(border-.85,31);
      q.z+=c*(1.-a*a)*(1.-b*b)*.185+.031*c*sin(a*23+b*2)*h(Math.abs(b)-.82,36);
      q.x+=a*(1.-c*c)*(1.-b*b)*.087;
    }
    p.setXYZ(i,q.x,q.y,q.z);
  }
  g.computeVertexNormals();
  return g;
}

export function plants({cyl,disc,box,mesh,ball,bend,shadow,rand}){
  // Curved leaves with a keel, a twist, and a taper to the tip. The narrow
  // stems branch at different heights rather than radiating from one point.
  return (x,y,z,r,high=1,kind='ficus')=>{
    const tall=kind==='palm', herby=kind==='fern', blooms=kind==='bloom';
    const c=tall?0xac734e:herby?0x63716a:blooms?0xc48b63:0xb8af9c;
    shadow(x,y,z,3.6*r);
    cyl(x,y+r*.637,z,r,r*1.26,c,'satin',r*.735,24);
    disc(x,y+1.26*r,z,r-.014,r*.049,c,'gloss',16);
    disc(x,y+.053*r,z,r*.69,r*.062,c,'gloss',12);
    cyl(x,y+1.252*r,z,r*.951,.041,0x362719,'oak',r*.88);
    for(let j=0;j<6;j++){
      const a=j*2.4,b=r*(.22+.62*rand());
      ball(x+cos(a)*b,y+1.26*r,z+sin(a)*b,.105*r,.061*r,r*.07,rand()<.32?0x958372:0x594431,'satin',6);
    }
    const base=y+1.25*r;
    const leaves=tall?13:herby?24:blooms?17:15;
    for(let j=0;j<leaves;j++){
      const a=2.4*j+.27*rand(), X=cos(a),Z=sin(a), k=j/leaves;
      const reach=r*(.18+.33*rand()+k*.85);
      const lift=r*(.61+rand()*.4+1.54*(1.-k))*high*(tall?1.36:1);
      const x0=x+X*reach*.52,z0=z+Z*reach*.52,y0=base+lift*.73;
      const size=r*(.73+rand()*.52),side=size*(tall?.258:herby?.122:.304);
      const tipX=(.53+k*.95)*size,tipY=(1.26-k*1.79)*size*high;
      const twist=rand()*.94-.56;
      const green=(tall?[0x174e2e,0x365e35,0x467740,0x315332]:herby?
        [0x405f35,0x6c8939,0x688a41,0xa1a952]:[0x416737,0x305932,0x567441,0x244530])[j%4];
      const branch=(u,v)=>{
        const t=v, f=u*2.-1., w=side*f*Math.pow(Math.max(0,sin(pi*t)),.77);
        const d=tipX*t+.16*size*sin(pi*t), bend=.43*size*sin(pi*t);
        const height=tipY*t+bend+Math.abs(w)*.31+twist*w*(2*t-1);
        return [x0+X*d-Z*w,y0+height,z0+Z*d+X*w];
      };
      mesh(sheet(2,6,branch),0,0,0,green,'leaf');
      const stem=[[x+X*.11*r,base,z+Z*.11*r],[x+X*reach*.24,base+lift*.51,z+Z*reach*.24],branch(.5,0)];
      if(tall)stem.push(branch(.5,.21),branch(.5,.46),branch(.5,.72));
      const q=new T.CatmullRomCurve3(stem.map(p=>new T.Vector3(...p)));
      mesh(new T.TubeGeometry(q,tall?6:3,r*(herby?.011:.014),3,false),0,0,0,0x677539,'satin');
    }
    if(blooms)for(let j=0;j<5;j++){
      const a=j*2.4,xx=x+cos(a)*r*.79,zz=z+sin(a)*r*.79,yy=base+r*(1.31+.72*rand());
      bend([[x,base,z],[(x+xx)/2,yy-r*.52,(z+zz)/2],[xx,yy,zz]],r*.029,0x536838,'leaf',4);
      for(let i=0;i<6;i++){
        const angle=i*pi/3;
        const p=ball(xx+.145*r*cos(angle),yy,zz+.145*r*sin(angle),.197*r,.07*r,.123*r,j%2?0xda7668:0xebac8b,'satin',6);
        p.rotation.set(0,-angle,.35,'YXZ');
      }
      ball(xx,yy+.06*r,zz,.108*r,.081*r,.108*r,0xffbc57,'satin',6);
    }
  };
}

// A continuous linen panel with deeper folds at the header and an
// irregular weighted lower edge. Hem and header use the same profile.
export function drape(mesh,bend,x,y,z,width,height,side,color) {
  function point(u,v){
    const phase=u*14*pi+sin(u*16)*.44+.23*sin(v*3.8+u*18);
    return [x+side*((u-.5)*width*(1.+v*.066)+.32*cos(v*4.1)),
      y-v*(height+.153*cos(phase)+.066*sin(u*30)),
      z+sin(phase)*(.48+.117*v)+.13*cos(phase*2)+.26*sin(v*5+u*7)];
  }
  mesh(sheet(75,9,point),0,0,0,color,'textile');
  for(const t of [.969,.995]) {
    const rail=Array.from({length:100},(_,i)=>point(i/99,t));
    const curve=new T.CatmullRomCurve3(rail.map(q=>new T.Vector3(...q)));
    mesh(new T.TubeGeometry(curve,63,.032,3,false),0,0,0,color,'linen');
  }
}
