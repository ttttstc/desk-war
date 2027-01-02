// The aircraft a player flies, built at full detail: lofted skins with their
// own painted plates, intakes, nozzles with petals, a tinted canopy with a
// pilot under it. Metres, x to the nose, y up, z to the right wing.
import * as T from 'three';
import { loft, limb, slab, turned, Kit, surface } from './kit.js';

const V=(x,y,z)=>new T.Vector3(x,y,z), mix=(a,b,t)=>a+(b-a)*t, smooth=t=>t*t*(3-2*t);
/** values between the stations of a table; each row starts with its x, from the nose backwards */
function along(L,x) {
  let i=0;while(i<L.length-2 && x<L[i+1][0])i++;
  const a=L[i],b=L[i+1],p=L[i-1]||a,q=L[i+2]||b,t=Math.max(0,Math.min(1,(a[0]-x)/(a[0]-b[0])));
  return a.slice(1).map((v,k)=>{
    const h=a[0]-b[0],m0=(b[k+1]-p[k+1])/((p[0]-b[0])||1)*h,m1=(q[k+1]-v)/((a[0]-q[0])||1)*h;
    return (2*t**3-3*t*t+1)*v+(t**3-2*t*t+t)*m0+(-2*t**3+3*t*t)*b[k+1]+(t**3-t*t)*m1;
  });
}
const steps=(a,b,n)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n));

/** both halves of a body. Each station: x, top, chine height, chine width, bottom, flat width of the bottom, fullness above, fullness below */
function body(k,mat,L,x0,x1,n) {
  const up=[],low=[];
  for(const x of steps(x0,x1,n)) {
    const [yt,yc,w,yb,wb,eu,el]=along(L,x),a=[],b=[];
    for(let i=-16;i<=16;i++) {
      const t=i/16,s=Math.abs(t),q=s*Math.PI/2;
      a.push([x,yc+(yt-yc)*Math.pow(Math.max(0,Math.cos(q)),2/eu),Math.sign(t)*w*Math.pow(Math.sin(q),2/eu)]);
      const flat=Math.min(1,s/.4),side=Math.max(0,(s-.4)/.6);
      b.push([x,mix(yb,yc,Math.pow(side,el)),Math.sign(t)*(flat*wb+(w-wb)*Math.pow(side,1/el))]);
    }
    up.push(a);low.push(b);
  }
  k.add(mat,loft(up,true));k.add(mat,loft(low));
}
/** a wing, canard or fin between two chords. root, tip: leading and trailing x, thickness; span: a vector; both sides closed */
function fin(k,mat,at,root,tip,span,n=8,sharp=.5) {
  const up=V(0,0,0).crossVectors(V(1,0,0),V(...span)).normalize().multiplyScalar(span[2]<0?-1:1),A=[],B=[];
  if(!span[2])up.set(0,0,1);
  for(const s of steps(0,1,n)) {
    const le=mix(root[0],tip[0],s),te=mix(root[1],tip[1],s),h=mix(root[2],tip[2],s),a=[],b=[];
    for(let i=0;i<=18;i++) {
      const c=i/18,x=mix(le,te,c*c*(.35)+c*.65),f=Math.pow(4*c*(1-c),.72)*(1-.25*c)*h/2;
      const p=V(x,at[1]+span[1]*s,at[2]+span[2]*s);
      a.push(p.clone().addScaledVector(up,f).toArray());b.push(p.clone().addScaledVector(up,-f).toArray());
    }
    A.push(a);B.push(b);
  }
  const flip=up.dot(V(0,1,0.01))>0===(span[2]>0);
  k.add(mat,loft(A,!flip));k.add(mat,loft(B,flip));
  const e=A[n].map((p,i)=>[p,B[n][i]]);k.add(mat,loft([e.map(q=>q[0]),e.map(q=>q[1])]));
}

// ---------- the paint ----------
const LONG=21.8, PX=3072, M=PX/LONG;                         // pixels in a metre
const SHEETS={top:[0,0,7.2],under:[0,7.2,7.2],side:[2.3,14.4,6]};   // offset across, first row in metres, width in metres
const TALL=20.5;
function paint(draw) {
  const c=document.createElement('canvas');c.width=PX;c.height=Math.round(TALL*M);const x=c.getContext('2d');
  let s=991;const r=()=>(s=(s*16807)%2147483647)/2147483647;
  for(const [name,[off,row,wide]] of Object.entries(SHEETS)) {
    x.save();x.beginPath();x.rect(0,row*M,PX,wide*M);x.clip();
    x.translate(LONG/2*M,(row+off)*M);x.scale(M,M);          // now: x to the nose, y across
    draw(x,name,r);x.restore();
  }
  // Grain: nothing painted is perfectly even.
  const d=x.getImageData(0,0,c.width,c.height),p=d.data;
  for(let i=0;i<p.length;i+=4){const q=(r()-.5)*7;p[i]+=q;p[i+1]+=q;p[i+2]+=q;}
  x.putImageData(d,0,0);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;t.flipY=false;return t;
}
/** each triangle takes its colour from the view it faces: from above, from below or from the side */
function project(g) {
  const s=g.toNonIndexed(),p=s.attributes.position,n=s.attributes.normal,u=new Float32Array(p.count*2),a=V(),b=V(),c=V(),f=V();
  for(let i=0;i<p.count;i+=3) {
    a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1).sub(a);c.fromBufferAttribute(p,i+2).sub(a);f.crossVectors(b,c).normalize();
    a.set(0,0,0);for(let k=0;k<3;k++){b.fromBufferAttribute(n,i+k);a.add(b);}if(f.dot(a)<0)f.negate();
    const [off,row]=SHEETS[Math.abs(f.y)<.48?'side':f.y>0?'top':'under'],side=Math.abs(f.y)<.48;
    for(let k=i;k<i+3;k++){u[k*2]=(p.getX(k)+LONG/2)/LONG;u[k*2+1]=(row+off+(side?p.getY(k):Math.abs(p.getZ(k))))/TALL;}
  }
  s.setAttribute('uv',new T.BufferAttribute(u,2));g.dispose();return s;
}

const line=(c,pts,w=.012,ink='#2b333a',a=.75,close=false)=>{
  // A seam: the dark gap, and light caught by the far edge.
  c.lineJoin='miter';c.lineCap='butt';
  const path=(o)=>{c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x-o,y-o):c.moveTo(x-o,y-o));if(close)c.closePath();};
  c.globalAlpha=a*.4;c.strokeStyle='#c3ced6';c.lineWidth=w*.8;path(w*.8);c.stroke();
  c.globalAlpha=a;c.strokeStyle=ink;c.lineWidth=w;path(0);c.stroke();c.globalAlpha=1;
};
/** a seam with teeth, as on the doors of a stealth aircraft */
function teeth(c,[x0,y0],[x1,y1],n,h) {
  const L=[],dx=(x1-x0)/n,dy=(y1-y0)/n,l=Math.hypot(dx,dy),nx=-dy/l*h,ny=dx/l*h;
  for(let i=0;i<n;i++)L.push([x0+dx*i,y0+dy*i],[x0+dx*(i+.5)+nx,y0+dy*(i+.5)+ny]);
  L.push([x1,y1]);return L;
}
const shape=(c,pts,fill,a=1)=>{c.globalAlpha=a;c.fillStyle=fill;c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();c.globalAlpha=1;};
function rivets(c,a,b,gap=.075) {
  const d=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.round(d/gap));c.fillStyle='#39424a';c.globalAlpha=.4;
  for(let i=0;i<=n;i++){c.beginPath();c.arc(mix(a[0],b[0],i/n),mix(a[1],b[1],i/n),.0085,0,7);c.fill();}c.globalAlpha=1;
}
/** soft clouds of wear, drawn out along the air flow */
function wear(c,r,wide,low) {
  for(let i=0;i<260;i++) {
    const x=mix(-10.8,10.8,r()),y=mix(low,wide,r()),l=.25+r()*1.5,w=.03+r()*.14,dark=r()<.6;
    const g=c.createLinearGradient(x,0,x-l,0),k=dark?'38,44,50':'176,188,196';
    g.addColorStop(0,`rgba(${k},0)`);g.addColorStop(.12,`rgba(${k},${.05+r()*.09})`);g.addColorStop(1,`rgba(${k},0)`);
    c.fillStyle=g;c.fillRect(x-l,y-w/2,l,w);
  }
}

// ---------- J-20 ----------
const WING={le:[1.15,-4.25],te:[-6.25,-5.55],z:[1.85,6.5]};
function j20Paint(c,view,r) {
  const base='#77838c',dark='#5d6973',edge='#8a959c',heat='#57534e';
  c.fillStyle=base;c.fillRect(-11,-3,22,11);
  const wing=s=>{const t=(s-WING.z[0])/(WING.z[1]-WING.z[0]);return [mix(...WING.le,t),mix(...WING.te,t)];};
  if(view!=='side') {
    // Two greys in hard-edged fields, and the lighter band of absorbing material round every edge.
    for(const P of [
      [[9.2,0],[7.9,.9],[5.6,1.2],[4.9,.5],[6.1,0]],[[3.1,0],[2.2,1.9],[-.6,2.5],[-1.8,1.2],[-.3,0]],
      [[-.9,2.6],[-2.2,4.3],[-4.9,4.9],[-5.2,3.6],[-3.1,2.5]],[[-3.1,0],[-3.9,1.5],[-6.6,1.9],[-7.5,.8],[-6.1,0]],
      [[-3.9,5.2],[-4.1,6.6],[-5.7,6.6],[-5.3,5.4]]
    ])shape(c,P,dark,.82);
    const [a0,b0]=wing(1.85),[a1,b1]=wing(6.5);
    shape(c,[[a0+.35,1.75],[a1+.12,6.6],[a1-.22,6.6],[a0-.32,1.75]],edge,.9);
    shape(c,[[b0+.22,1.9],[b1+.16,6.6],[b1-.2,6.6],[b0-.2,1.9]],edge,.8);
    shape(c,[[a1+.1,6.28],[a1+.1,6.7],[b1-.2,6.7],[b1-.2,6.28]],edge,.9);
    // Canards.
    shape(c,[[3.95,1.7],[1.75,4.3],[1.45,4.3],[3.4,1.7]],edge,.9);
    // The metal round the engines has been hot.
    const g=c.createLinearGradient(-6.3,0,-9.6,0);g.addColorStop(0,'rgba(87,83,78,0)');g.addColorStop(.55,'rgba(84,79,74,.72)');g.addColorStop(1,'rgba(58,52,48,.95)');
    c.fillStyle=g;c.fillRect(-10,0,3.7,2.05);
    wear(c,r,6.6,0);
    // Radome.
    line(c,teeth(c,[8.35,0],[8.35,.8],4,.1),.016);
    // Frames across the body, stringers along it.
    for(const [x,w] of [[3.35,1.3],[2.1,1.8],[.9,1.85],[-.5,1.85],[-1.9,1.85],[-3.3,1.85],[-4.7,1.82],[-6.1,1.78],[-7.2,1.72]]){line(c,[[x,0],[x,w]],.011);rivets(c,[x-.05,.06],[x-.05,w-.05]);}
    for(const [y,a,b] of [[.62,3.35,-6.1],[1.2,2.1,-7.2],[1.84,1.1,-6.2]]){line(c,[[a,y],[b,y]],.011);rivets(c,[a,y+.05],[b,y+.05],.09);}
    // Doors with teeth.
    const door=(x0,x1,y0,y1,n=3,h=.11)=>line(c,[...teeth(c,[x0,y0],[x0,y1],n,-h),...teeth(c,[x1,y1],[x1,y0],n,-h)],.016,'#232a30',.9,true);
    if(view==='top') {
      door(1.75,.95,.72,1.1,1);door(-.75,-1.6,.14,.52,1);door(-.75,-1.6,.72,1.1,1);door(-3.6,-4.4,.18,.55,1);door(-3.6,-4.4,.7,1.1,1);door(-5,-5.9,.3,1.05,2,.08);
      // Refuelling port, and grilles over the auxiliary power unit.
      for(let i=0;i<7;i++)line(c,[[-2.5-i*.07,.2],[-2.5-i*.07,.5]],.02,'#1b2126',.9);
    } else {
      door(2.6,-2.1,.03,.78,4);door(-2.5,-4.4,1.05,1.6,3);door(6.2,4.1,.02,.34,2,.08);
      line(c,[[2.6,.03],[-2.1,.03]],.02,'#1d2429',.95);
      for(let i=0;i<5;i++)door(-5-i*.55,-5.4-i*.55,.25,.85,1,.05);
    }
    // The wing: spars, ribs, flaperon and slat.
    const at=(t,c0)=>{const z=mix(1.85,6.5,t),[a,b]=wing(z);return [mix(a,b,c0),z];};
    for(const q of [.16,.36,.58,.78])line(c,[at(0,q),at(.98,q)],q===.16||q===.78?.018:.011,'#262e35',q===.16||q===.78?.95:.7);
    for(const t of [.16,.34,.52,.7,.86]){line(c,[at(t,.16),at(t,.78)],.011);rivets(c,at(t+.011,.18),at(t+.011,.76),.09);}
    for(const t of [.05,.48,.9])line(c,[at(t,.78),at(t,1)],.018,'#20272d',.95);
    for(const q of [.17,.37,.59,.79])rivets(c,at(.02,q),at(.97,q),.09);
    line(c,teeth(c,at(.06,.3),at(.4,.3),3,.09),.012);
    // Canard: pivot and its own frame.
    line(c,[[3.3,2.1],[1.5,4.1],[1.15,4.1],[1.75,2.1]],.013,'#2b333a',.7,true);
    c.strokeStyle='#2b333a';c.lineWidth=.016;c.beginPath();c.arc(2.35,1.95,.17,0,7);c.stroke();
    // Small print: no-step lines, stencils.
    c.fillStyle='#aab4ba';c.globalAlpha=.55;
    for(let i=0;i<46;i++){const t=r(),z=mix(.2,6.2,t),[a,b]=z>1.9?wing(z):[7.5,-7];const x=mix(a-.4,b+.4,r());c.fillRect(x,z,.05+r()*.13,.022);if(r()<.4)c.fillRect(x,z+.035,.05+r()*.07,.014);}
    c.globalAlpha=1;
  } else {
    for(const P of [[[9.5,-.5],[8.4,.9],[6,.9],[6.6,-.8]],[[1.8,-1.2],[2.9,.4],[-.3,.9],[-1,-1.2]],[[-6.3,.5],[-7.1,2.1],[-8.9,3],[-9.4,1.2],[-8.6,.5]]])shape(c,P,dark,.8);
    wear(c,r,3.4,-2);
    const g=c.createLinearGradient(-6.5,0,-9.6,0);g.addColorStop(0,'rgba(84,79,74,0)');g.addColorStop(1,'rgba(62,56,51,.9)');c.fillStyle=g;c.fillRect(-10,-1.2,3.6,1.75);
    line(c,teeth(c,[8.35,-.7],[8.35,.5],4,.1),.016);
    for(const x of [6.9,5.4,2.1,.9,-.5,-1.9,-3.3,-4.7,-6.1,-7.2]){line(c,[[x,-1.3],[x,.6]],.011);rivets(c,[x-.05,-1.2],[x-.05,.5]);}
    line(c,[[7.4,-.32],[4.2,-.36]],.011);line(c,[[3.4,-.25],[-7.4,-.2]],.011);rivets(c,[3.4,-.3],[-7.4,-.25],.09);
    line(c,[...teeth(c,[1.9,-.75],[1.9,-.35],1,-.1),...teeth(c,[-1.2,-.35],[-1.2,-.75],1,-.1)],.016,'#232a30',.9,true);
    // The fin.
    shape(c,[[-5.1,.5],[-7.4,2.9],[-7.75,2.9],[-5.5,.5]],edge,.9);shape(c,[[-8.5,.5],[-9.15,2.9],[-9.5,2.9],[-8.9,.5]],edge,.85);
    line(c,[[-6.2,.72],[-7.95,2.72],[-9,2.72],[-8.35,.72]],.014,'#2b333a',.8,true);line(c,[[-6.9,1.5],[-8.6,1.5]],.011);rivets(c,[-6.9,1.55],[-8.6,1.55]);
    line(c,[[-7.2,.72],[-8.3,2.72]],.011);
    for(const [x,y] of [[7.2,-.15],[4.9,-.5],[-3.7,.2],[-5.3,-.6]]){c.strokeStyle='#2b333a';c.globalAlpha=.8;c.lineWidth=.014;c.strokeRect(x,y,.34,.24);c.globalAlpha=1;}
    c.fillStyle='#aab4ba';c.globalAlpha=.5;for(let i=0;i<26;i++)c.fillRect(mix(-7,8,r()),mix(-.7,.4,r()),.05+r()*.12,.022);c.globalAlpha=1;
  }
}
/** star and bars in one quiet grey, or the number on the tail */
function mark(text) {
  const c=document.createElement('canvas');c.width=text?256:384;c.height=128;const x=c.getContext('2d');x.fillStyle=x.strokeStyle='#4a555d';
  if(text){x.font='800 104px "Desk Number","Desk Title",sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(text,128,70);}
  else {
    x.lineWidth=7;x.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,q=i%2?23:58;x.lineTo(192+Math.cos(a)*q,68+Math.sin(a)*q);}x.closePath();x.stroke();
    for(const s of [-1,1])for(const y of [52,72])x.fillRect(s<0?20:248,y,116,10);
  }
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;
}

const BODY=[ // x, top, chine y, chine half width, bottom, flat half width, fullness above, below
  [10.62,-.13,-.15,.012,-.17,.004,2,1.1],[10.2,.0,-.15,.2,-.27,.04,2,1.15],[9.4,.16,-.15,.43,-.41,.1,2,1.2],[8.4,.3,-.14,.64,-.53,.18,2,1.25],
  [7.2,.42,-.1,.82,-.64,.26,2.05,1.3],[6,.5,-.04,.95,-.73,.34,2.1,1.35],[4.9,.58,.04,1.05,-.8,.42,2.1,1.4],[4,.74,.14,1.16,-.86,.5,2.1,1.5],
  [3,.88,.23,1.5,-.93,.72,2.15,1.8],[1.8,.9,.24,1.86,-.98,.9,2.2,2.1],[0,.86,.18,1.98,-1,.98,2.3,2.3],[-2,.8,.12,1.98,-.98,1,2.4,2.3],[-4,.72,.08,1.92,-.92,1,2.5,2.2],
  [-6,.62,.04,1.84,-.8,1,2.6,2.1],[-7.4,.53,0,1.74,-.66,1,2.7,2],[-8.5,.44,-.02,1.62,-.52,1,2.8,1.9]
];
const GLASS=[[7.95,.3,.05],[7.5,.58,.3],[6.9,.86,.43],[6.2,1.07,.5],[5.5,1.15,.52],[4.8,1.1,.49],[4.1,.95,.38],[3.55,.84,.2],[3.25,.8,.02]];

export function j20() {
  const k=new Kit();
  body(k,'skin',BODY,10.62,-8.5,110);
  for(const s of [-1,1]) {
    // Intake trunk: a raked lip, then a box that melts into the body.
    const ring=(x,g)=>{const q=(y,z,lean)=>[x+lean*(1-g),y,s*z];return [q(.3,1.12,.34),q(.34,1.5,.3),q(.26,mix(1.84,1.9,g),.2),q(-.2,mix(1.8,1.9,g),-.02),q(-.66,mix(1.62,1.7,g),-.3),q(-.9,1.42,-.42),q(-.98,1.1,-.46),q(-.94,.8,-.42)];};
    const fine=L=>{const o=[];for(let i=0;i<L.length-1;i++)for(let j=0;j<4;j++)o.push(L[i].map((v,n)=>mix(v,L[i+1][n],j/4)));o.push(L[L.length-1]);return o;};
    const rows=[0,.12,.3,.55,.8,1].map(g=>fine(ring(mix(4.15,1.7,g),g)));
    k.add('skin',loft(rows,s>0));
    // The lip has a thickness, the duct behind it goes dark.
    const shrink=(L,t,dx)=>{const cy=L.reduce((a,p)=>a+p[1],0)/L.length,cz=L.reduce((a,p)=>a+p[2],0)/L.length;return L.map(([x,y,z])=>[x-dx,y+(cy-y)*t,z+(cz-z)*t]);};
    k.add('edge',loft([rows[0],shrink(rows[0],.05,-.03),shrink(rows[0],.1,.02)],s<0));
    k.add('dark',loft([shrink(rows[0],.1,.02),shrink(rows[0],.14,.6),shrink(rows[0],.5,1.7)],s<0));
    k.add('dark',slab(.02,1.2,.9),[2.5,-.32,s*1.35]);
    // The bump that turns the slow air away from the duct.
    k.add('skin',new T.SphereGeometry(1,20,14),[3.75,-.28,s*1.0],[0,0,0],1,[.75,.46,.2]);
    fin(k,'skin',[0,.1,s*1.8],[WING.le[0],WING.te[0],.3],[WING.le[1],WING.te[1],.06],[0,-.22,s*4.7],14);
    // The strake that leads from the intake to the wing.
    fin(k,'skin',[0,.2,s*1.72],[2.9,-.4,.16],[1.1,-.6,.1],[0,-.07,s*.36],3);
    fin(k,'skin',[0,.3,s*1.62],[3.95,1.35,.2],[1.68,1.02,.04],[0,.34,s*2.72],10);
    fin(k,'skin',[0,.42,s*1.5],[-5.05,-8.6,.24],[-7.45,-9.25,.05],[0,2.5,s*1.12],10);
    fin(k,'skin',[0,-.5,s*1.45],[-6.5,-8.9,.14],[-7.7,-9,.04],[0,-1.15,s*.42],4);
    // Shelves beside the engines, closed by a slant.
    fin(k,'skin',[0,.05,s*1.3],[-6.4,-9.35,.5],[-6.6,-9.05,.2],[0,0,s*.5],3);
    nozzle(k,s*.72);
    // Lamps: the wing tips, strips that glow for the formation.
    k.add(s>0?'green':'red',new T.SphereGeometry(.05,10,8),[-4.25,-.1,s*6.42],[0,0,0],1,[2.4,.7,.8]);
    k.add('strip',slab(.9,.055,.012,.004),[7.35,.16,s*.80],[s*-.72,s*.12,0]);k.add('strip',slab(.7,.05,.012,.004),[-8.35,2.1,s*2.28],[s*.42,0,-.5]);
    for(const [x,y,z,a] of [[7.9,-.2,.69,.3],[3.3,.62,1.28,-.5]])k.add('lens',new T.CylinderGeometry(.1,.1,.03,6).rotateX(Math.PI/2),[x,y,s*z],[s*a,0,0]);
  }
  // Under the nose: the faceted window of the infrared sight.
  k.add('skin',turned([[.27,0],[.25,.1],[.16,.2]],8),[7.7,-.53,0],[Math.PI/2,0,.3]);k.add('lens',turned([[0,.27],[.11,.24],[.165,.18]],8),[7.7,-.53,0],[Math.PI/2,0,.3]);
  // Blades of the radios, a beacon on the spine.
  for(const [x,y] of [[2.4,.9],[-3.1,.77]])fin(k,'skin',[0,y-.03,0],[x,x-.36,.03],[x-.2,x-.38,.02],[0,.2,0],2);
  k.add('red',new T.SphereGeometry(.06,10,8),[-1.2,.85,0],[0,0,0],1,[1.6,.8,.8]);
  // Spine between the engines.
  k.add('hot',loft(steps(-8.1,-9.55,6).map((x,i)=>steps(-1,1,8).map(t=>[x,mix(.3,.06,i/6)*(1-t*t*.6)+.02,t*mix(.24,.05,i/6)])),true));
  cockpit(k);
  const glass=[];for(const x of steps(GLASS[0][0],GLASS[GLASS.length-1][0],40)){const [h,w]=along(GLASS,x),y0=along(BODY,x)[0]-.07;glass.push(steps(0,Math.PI,24).map(a=>[x,y0+(h-y0)*Math.pow(Math.sin(a),.86),-Math.cos(a)*w]));}
  k.add('glass',loft(glass));
  // The frame round the glass, with its teeth.
  const hem=s=>steps(7.95,3.3,46).map((x,i)=>{const [h,w]=along(GLASS,x),y=along(BODY,x)[0];return [[x,y-.05+.03,s*(w*.985)],[x,y+.035,s*(w+.012)],[x,y+.03,s*(w+.055)],[x,y-.03,s*(w+.1+(i%2)*.02)]];});
  k.add('skin',loft(hem(1),true));k.add('skin',loft(hem(-1)));
  return k;
}
function nozzle(k,z) {
  const n=15,x0=-8.35;
  k.add('hot',turned([[.6,0],[.62,.35],[.6,.72]],48),[x0,-.03,z],[0,-Math.PI/2,0]);
  // Petals, each with its own fold and a tooth at the end.
  for(let i=0;i<n;i++) {
    const a=i/n*Math.PI*2,h=Math.PI/n*.965,P=(r,q,x)=>[x0-x,-.03+Math.cos(a+q)*r,z+Math.sin(a+q)*r],R=[];
    for(const [r,x,w] of [[.6,.7,1],[.585,1.0,1],[.53,1.32,1],[.475,1.55,.96],[.452,1.68,.5],[.445,1.76,.02]])R.push([-1,-.5,0,.5,1].map(t=>P(r+(t===0?.006:Math.abs(t)===1?-.006:0),t*h*w,x)));
    k.add('petal',loft(R,false),[0,0,0],[0,0,0],i%2?1:.86);
    const In=R.map(row=>row.map(([x,y,w])=>[x,-.03+(y+.03)*.965,z+(w-z)*.965]));k.add('inner',loft(In,true));
  }
  k.add('inner',turned([[.57,.05],[.57,.72],[.545,1],[.5,1.3]],32).scale(1,1,1),[x0,-.03,z],[0,-Math.PI/2,0]);
  // Deep inside: the flame holder and the last row of the turbine.
  k.add('ember',new T.TorusGeometry(.33,.035,8,36),[x0-.12,-.03,z],[0,Math.PI/2,0]);k.add('ember',new T.TorusGeometry(.15,.03,8,24),[x0-.12,-.03,z],[0,Math.PI/2,0]);
  for(let i=0;i<12;i++)k.add('ember',slab(.03,.24,.05,.004),[x0-.1,-.03+Math.cos(i*Math.PI/6)*.24,z+Math.sin(i*Math.PI/6)*.24],[i*Math.PI/6,0,0]);
  k.add('glow',new T.CircleGeometry(.56,32),[x0-.03,-.03,z],[0,-Math.PI/2,0]);
}
function cockpit(k) {
  // Seat, pilot and instrument hood: what one sees through the glass.
  k.add('dark',slab(3.6,.06,.84,.01),[5.7,.44,0]);
  k.add('black',slab(.5,.16,.74,.05),[6.75,.66,0],[0,0,-.16]);k.add('lens',slab(.02,.2,.3,.004),[6.62,.83,0],[0,0,.5]);
  k.add('black',slab(.2,.78,.5,.05),[4.9,.72,0],[0,0,.24]);k.add('black',slab(.16,.24,.36,.05),[4.78,1.0,0],[0,0,.18]);
  k.add('cloth',limb([5.1,.5,0],[5.02,.8,0],.19,.2));
  for(const s of [-1,1]){k.add('cloth',limb([5.03,.84,s*.2],[5.28,.64,s*.27],.072,.06));k.add('cloth',limb([5.28,.64,s*.27],[5.56,.62,s*.25],.055,.045));k.add('black',new T.SphereGeometry(.05,10,8),[5.6,.63,s*.25]);}
  k.add('white',new T.SphereGeometry(.145,24,18),[5.1,1.0,0],[0,0,0],1,[1.06,1,.94]);k.add('lens',new T.SphereGeometry(.14,24,12,-.95,1.9,.9,.95),[5.117,1.005,0],[0,Math.PI/2+.0,0]);
  k.add('black',limb([5.19,.93,0],[5.25,.86,0],.05,.04));
}

// ---------- put together ----------
const ready={};
/** the detailed aircraft for a type in hand, or null when there is none yet */
export function airframe(type,size) {
  if(type!=='j20')return null;
  const A=ready[type]??=make(type);
  const g=A.group;g.scale.setScalar(size/21.2);
  return A;
}
function make() {
  const std=o=>new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,...o});
  const glow=(color,k)=>std({color:'#050505',emissive:color,emissiveIntensity:k,roughness:.5});
  const mats={
    skin:std({map:paint(j20Paint),roughness:.46,metalness:.22,envMapIntensity:1.05}),
    edge:std({color:'#7d888f',roughness:.45,metalness:.25}),dark:std({color:'#0b0d0f',roughness:.9}),black:std({color:'#14171a',roughness:.7}),
    hot:std({color:'#6a625b',roughness:.42,metalness:.75}),petal:std({color:'#756c63',roughness:.38,metalness:.85}),inner:std({color:'#2a2320',roughness:.7,metalness:.4}),
    ember:glow('#ff7a2c',.7),glow:glow('#ff5a1c',.25),
    lens:std({color:'#1d1512',roughness:.08,metalness:.6}),white:std({color:'#d5d8d6',roughness:.35}),
    cloth:surface('cloth',{color:'#4d5546',roughness:1,side:T.DoubleSide},.8),
    strip:glow('#9dffb0',.5),red:glow('#ff2a18',2.4),green:glow('#22ff66',2.2),
    glass:new T.MeshPhysicalMaterial({color:'#8a5a1c',vertexColors:true,metalness:.35,roughness:.045,transparent:true,opacity:.46,side:T.DoubleSide,envMapIntensity:1.9,depthWrite:false,specularIntensity:1})
  };
  const k=j20(),sets=k.sets;
  for(const e of sets.skin)e.g=project(e.g.applyMatrix4(e.m)),e.m=new T.Matrix4(),e.g.userData.mapped=true;
  const group=k.build(mats,{tile:{cloth:9}});
  // Insignia, a hair above the skin.
  const star=new T.MeshStandardMaterial({map:mark(),transparent:true,roughness:.55,polygonOffset:true,polygonOffsetFactor:-2,depthWrite:false}),number=star.clone();number.map=mark('20');
  const decal=(m,w,h,at,turn)=>{const e=new T.Mesh(new T.PlaneGeometry(w,h),m);e.position.set(...at);e.rotation.set(...turn);e.receiveShadow=true;group.add(e);};
  for(const s of [-1,1]) {
    const q=new T.Object3D();void q;
    decal(star,1.5,.5,[-3.9,.075,s*4.55],[-Math.PI/2-s*.047,0,-Math.PI/2]);
  }
  group.rotation.order='YXZ';
  return {group,mats,nozzles:{x:-9.95/21.2,y:-.03/21.2,z:.72/21.2,r:.44/21.2},size:21.2};
}
