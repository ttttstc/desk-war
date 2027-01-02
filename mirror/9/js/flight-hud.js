// The pilot's display. The picture belongs to the sky and the aircraft: two
// small plates for speed and height, a diamond for each contact, a red box
// for the one that is locked. It reads the simulation and never feeds back.
import { Vector3 } from 'three';
import { airScale } from './arena.js';
import { seekTime, visible } from './airspace.js';
import { EQUIPMENT } from './arsenal.js';

const tau=Math.PI*2;
// The aircraft are miniatures inside a real room, and the numbers say so:
// lengths and speeds are those of the room, height counts from its floor.
export const lengthText=m=>m<1?Math.round(m*100)+' 厘米':m.toFixed(m<10?2:1)+' 米';
export const speedText=v=>v<1?[(v*100).toFixed(1),'厘米/秒']:[v.toFixed(2),'米/秒'];
const ink='#eafcff', cyan='#7fe9ff', amber='#ffd23c', red='#ff4636', friend='#8fd8ff';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export function flightHud(canvas) {
  const c=canvas.getContext('2d'), p=new Vector3();
  let k=1;
  const line=(x0,y0,x1,y1)=>{c.beginPath();c.moveTo(x0,y0);c.lineTo(x1,y1);c.stroke();};
  function text(label,x,y,size=12,align='left',weight=500) {
    c.font=weight+' '+Math.round(size*k)+'px "Desk Title","Desk Sans",sans-serif';c.textAlign=align;
    c.fillText(label,x,y);
  }
  function diamond(x,y,r) {
    c.beginPath();c.moveTo(x-r,y);c.lineTo(x,y-r);c.lineTo(x+r,y);c.lineTo(x,y+r);c.closePath();c.stroke();
  }
  /** a dark plate with a number; the arrow points to the middle of the picture */
  function plate(x,y,side,title,value,accent) {
    const w=104*k,h=19*k,left=side<0?x-w:x;
    c.shadowBlur=0;
    c.fillStyle='#0a1114a8';c.fillRect(left,y-h/2,w,h);
    c.fillStyle='#ffffff30';c.fillRect(left,y-h/2,w,1);c.fillRect(left,y+h/2-1,w,1);
    c.fillStyle=accent;
    c.beginPath();c.moveTo(x-side*5*k,y-5*k);c.lineTo(x-side*13*k,y);c.lineTo(x-side*5*k,y+5*k);c.fill();
    c.fillStyle=ink;
    text(value,side<0?left+8*k:left+w-8*k,y+.5,14,side<0?'left':'right',600);
    c.fillStyle='#c5dbe0';text(title,side<0?left+w-8*k:left+8*k,y+.5,11,side<0?'right':'left');
  }
  const frame=(x,y,r)=>{
    c.beginPath();
    for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      c.moveTo(x+a*r,y+b*r*.35);c.lineTo(x+a*r,y+b*r);c.lineTo(x+a*r*.35,y+b*r);
    }
    c.stroke();
  };
  /** A chain of gates along the break turn that puts the missile abeam. */
  let evading=null, evadeSide=0;
  function escape(B,u,s) {
    const d=Math.hypot(s.x-u.x,s.z-u.z);
    if(d>34)return;
    if(evading!==s) {
      evading=s;
      const rel=Math.atan2(Math.sin(Math.atan2(s.z-u.z,s.x-u.x)-u.a),Math.cos(Math.atan2(s.z-u.z,s.x-u.x)-u.a));
      evadeSide=(Math.abs(rel)<Math.PI/2?-1:1)*(Math.sign(rel)||1);
      // Not into the wall.
      const b=B.f.bounds,x=u.x+14*Math.cos(u.a+evadeSide*1.4),z=u.z+14*Math.sin(u.a+evadeSide*1.4);
      if(x<b.minx+4||x>b.maxx-4||z<b.minz+4||z>b.maxz-4)evadeSide*=-1;
      draw.side=evadeSide;
    }
    const W=innerWidth,H=innerHeight,cam=lens;
    let a=u.a,x=u.x,z=u.z,y=u.y;
    c.lineWidth=1.8*k;
    for(let i=0;i<34;i++) {
      a+=evadeSide*u.T.turn*.075;x+=Math.cos(a)*.42;z+=Math.sin(a)*.42;y+=Math.sin(u.g||0)*.42;
      if(i<6||i%6)continue;
      p.set(x,y,z);
      const far=p.distanceTo(eye);p.project(cam);
      if(p.z>1||far<1)continue;
      const X=W/2*(1+p.x),Y=H/2*(1-p.y),r=clamp(H*.62/far,7,46*k);
      c.strokeStyle=u.boosting?cyan:amber;c.globalAlpha=clamp(1.15-i*.026,.2,.95);
      c.beginPath();c.moveTo(X-r,Y+r*.62);c.lineTo(X,Y-r*.8);c.lineTo(X+r,Y+r*.62);c.closePath();c.stroke();
    }
    c.globalAlpha=1;
  }
  let lens=null;const eye=new Vector3();
  function draw(G,u,threat,nose) {
    const W=innerWidth,H=innerHeight,dpr=Math.min(devicePixelRatio,2);
    const w=Math.round(W*dpr),h=Math.round(H*dpr);
    if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h;}
    k=clamp(H/430,.88,1.35);
    const B=G.battle, cam=G.cam;lens=cam;eye.copy(cam.position);
    const room=airScale(G.surface.table,G.tank), rangeText=d=>lengthText(d*room.unit);
    const [pace,per]=speedText(u.v*room.unit);
    c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);
    c.textBaseline='middle';c.lineJoin='miter';

    if(nose){
      // Canopy bows and instrument hood frame the live aircraft nose.
      c.save();c.translate(W/2,H);
      const rim=c.createLinearGradient(0,-H*.16,0,0);
      rim.addColorStop(0,'#50616a');rim.addColorStop(.22,'#253039');rim.addColorStop(1,'#080e12');
      for(const sign of [-1,1]){
        c.save();c.scale(sign,1);
        c.beginPath();c.moveTo(W*.33,0);c.quadraticCurveTo(W*.5,-H*.77,W*.22,-H*1.04);
        for(const [width,color] of [[20,'#101820'],[13,'#384650'],[7,'#1c2932']]){
          c.lineWidth=width*k;c.strokeStyle=color;c.stroke();
        }
        c.restore();
      }
      c.fillStyle=rim;c.beginPath();c.moveTo(-W*.32,0);c.lineTo(-W*.16,-H*.115);
      c.lineTo(W*.16,-H*.115);c.lineTo(W*.32,0);c.fill();
      c.fillStyle='#95f6d2';text(EQUIPMENT[u.type]?.short||u.type,0,-H*.054,12,'center',700);
      c.restore();
    }
    // Two thin rails close the picture, as on a head-up combiner.
    c.lineWidth=1;c.strokeStyle='#e6fbff4d';
    for(const [y,d] of [[4.5,1],[H-4.5,-1]]){
      c.beginPath();c.moveTo(0,y);c.lineTo(W*.045,y);c.lineTo(W*.055,y+4*d);c.lineTo(W*.945,y+4*d);c.lineTo(W*.955,y);c.lineTo(W,y);c.stroke();
    }

    // Where the nose points. It leads the picture in a turn.
    const reach=14,cg=Math.cos(u.g||0);
    p.set(u.x+Math.cos(u.a)*cg*reach,u.y+Math.sin(u.g||0)*reach,u.z+Math.sin(u.a)*cg*reach).project(cam);
    const nx=clamp((1+p.x)*W/2,W*.2,W*.8),ny=clamp((1-p.y)*H/2,H*.16,H*.74);
    const spread=Math.min(W*.2,H*.5);
    plate(W/2-spread,H*.47,-1,per,pace,u.boosting?amber:cyan);
    plate(W/2+spread,H*.47,1,'高度 米',(room.base+u.y*room.unit).toFixed(2),cyan);
    c.shadowColor='#1b7f9acc';c.shadowBlur=5;
    p.set(0,0,0);
    if(u.hand.lock){p.set(u.hand.lock.x,u.hand.lock.y,u.hand.lock.z).project(cam);if(Math.hypot((1+p.x)*W/2-nx,(1-p.y)*H/2-ny)<34*k)c.globalAlpha=.35;}
    c.strokeStyle=cyan;c.lineWidth=1.6*k;
    c.beginPath();c.moveTo(nx-13*k,ny);c.lineTo(nx-5*k,ny);c.lineTo(nx,ny+4*k);c.lineTo(nx+5*k,ny);c.lineTo(nx+13*k,ny);c.stroke();c.globalAlpha=1;

    const target=u.hand.lock,chosen=u.hand.designated;
    const locked=!!target && u.tracking===target && u.acquired>=seekTime(u,target);
    let focus=null,range=Infinity,named=null,off=null,nearest=Infinity;
    for(const t of B.veh) {
      if(!t.alive || t===u || !t.air || !visible(t,u.team))continue;
      p.set(t.x,t.y+.05,t.z).project(cam);
      const x=W/2*(1+p.x),y=H/2*(1-p.y),d=Math.hypot(t.x-u.x,t.y-u.y,t.z-u.z);
      const out=p.z>1 || x<12 || x>W-12 || y<12 || y>H-12;
      if(t.team===u.team) {
        if(out || d>70)continue;
        c.strokeStyle=friend;c.lineWidth=1.4*k;c.globalAlpha=.8;
        c.beginPath();c.moveTo(x-5*k,y-15*k);c.lineTo(x,y-10*k);c.lineTo(x+5*k,y-15*k);c.stroke();c.globalAlpha=1;
        continue;
      }
      if(out) {
        if((target?t===target:d<nearest)){nearest=d;off={t,d,a:p.z>1?Math.atan2(-p.x,-Math.abs(p.y)):Math.atan2(p.x*W,p.y*H)};}
        continue;
      }
      const main=t===target || !target && t===chosen;
      if(!main && d<range){focus=t;range=d;}
      if(main){focus=t;range=-1;}
      const r=main?14*k:7*k;
      c.strokeStyle=c.fillStyle=main && locked?red:amber;c.lineWidth=(main?2:1.6)*k;
      diamond(x,y,main?7*k:r);
      if(main) {
        if(locked){c.strokeRect(x-r,y-r,2*r,2*r);}
        else {
          // The corners close in while the seeker is working.
          const q=u.tracking===t?clamp(u.acquired/seekTime(u,t),0,1):0;
          frame(x,y,r*(1.9-.9*q));
        }
      }
      if(main || t===focus)named={t,x,y,r,d,main};
    }
    // One name at a time. A cluster of contacts would write over itself.
    if(named) {
        const {t,x,y,r,d,main}=named, side=x>W*.6?-1:1,tx=x+side*(r+8*k);
        c.fillStyle=main && locked?'#ffd9d2':'#fff4cf';
        text(EQUIPMENT[t.type]?.short||'目标',tx,y-7*k,13,side>0?'left':'right',600);
        text(rangeText(d),tx,y+8*k,12,side>0?'left':'right');
    }
    if(off && (!focus || off.t===target)) {
      const ax=W/2+Math.sin(off.a)*W*.27,ay=H*.47-Math.cos(off.a)*H*.29;
      c.save();c.translate(ax,ay);c.fillStyle=off.t===target&&locked?red:amber;
      c.save();c.rotate(off.a);c.beginPath();c.moveTo(0,-9*k);c.lineTo(8*k,6*k);c.lineTo(0,2*k);c.lineTo(-8*k,6*k);c.fill();c.restore();
      text(rangeText(off.d),0,Math.cos(off.a)>.3?19*k:-17*k,12,'center');c.restore();
    }
    if(threat) {
      escape(B,u,threat);
      c.save();c.translate(W/2,H*.47);
      c.rotate(Math.atan2(threat.z-u.z,threat.x-u.x)-u.a);
      c.strokeStyle=red;c.lineWidth=4*k;
      // The arc shrinks as the seeker loses its hold.
      const hold=.08+.26*Math.max(0,threat.grip??1);
      c.beginPath();c.arc(0,0,H*.3,-Math.PI/2-hold,-Math.PI/2+hold);c.stroke();
      c.lineWidth=2*k;c.beginPath();c.moveTo(-7*k,-H*.3-14*k);c.lineTo(0,-H*.3-6*k);c.lineTo(7*k,-H*.3-14*k);c.stroke();
      c.restore();
    }
    return target||focus;
  }
  return draw;
}
