// A projected sight for the pilot. Read the simulation, never feed canvas
// timing or the render camera back into the aircraft or weapons.
import { Vector3 } from 'three';
import { BOOST } from './flight.js';
import { acquireTime, visible } from './airspace.js';

const tau=Math.PI*2, degrees=180/Math.PI;
// One simulation length represents a kilometre of compressed combat airspace.
export const rangeText=d=>d<1?Math.round(d*1000)+' 米':d.toFixed(1)+' 公里';
const ink='#acffd1', amber='#ffdb81', alert='#ff875c';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export function flightHud(canvas) {
  const c=canvas.getContext('2d'), p=new Vector3();
  let scale=1;
  function line(x0,y0,x1,y1) {
    c.beginPath();c.moveTo(x0,y0);c.lineTo(x1,y1);c.stroke();
  }
  function text(label,x,y,size=12) {
    c.font='500 '+Math.round(size*scale)+'px "Desk Sans",serif';
    c.fillText(label,x,y);
  }
  function tape(x,y,value,title,accent) {
    const d=x<innerWidth/2?1:-1;
    c.save();c.translate(x,y);c.scale(scale,scale);
    c.strokeStyle=c.fillStyle=accent;
    c.font='500 10px "Desk Sans",serif';
    c.fillText(title,0,-16);
    c.font='24px "Desk Number",monospace';
    c.fillText(value.toFixed(1),0,3);
    line(-21,18,21,18);line(21*d,18,21*d,9);
    c.restore();
  }
  function draw(G,u,threat,heading) {
    const W=innerWidth,H=innerHeight,x=W/2,y=H/2, dpr=Math.min(devicePixelRatio,1.5);
    const w=Math.round(W*dpr),h=Math.round(H*dpr);
    if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h;}
    scale=clamp(H/485,.83,1.3);
    const B=G.battle, k=scale, spread=Math.min(W*.222,H*.49), pitch=u.g||0;
    c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);
    // Fixed glare shield and canopy frame. The pitch ladder below follows
    // the horizon independently of the airframe.
    c.save();c.shadowBlur=0;
    const rim=c.createLinearGradient(0,H*.81,0,H);
    rim.addColorStop(0,'#637376');rim.addColorStop(.12,'#243033');rim.addColorStop(.6,'#0d1b20');rim.addColorStop(1,'#060f13');
    for(const dir of [-1,1]){
      c.save();c.translate(x,0);c.scale(dir,1);
      c.beginPath();c.moveTo(x*.60,-3);c.bezierCurveTo(x*.88,H*.13,x*.88,H*.72,x*.99,H);
      c.lineWidth=10*k;c.strokeStyle='#0c191de0';c.stroke();
      c.lineWidth=1.4*k;c.strokeStyle='#82939196';c.stroke();c.restore();
    }
    c.beginPath();c.moveTo(0,H);c.lineTo(x*.51,H*.899);c.lineTo(x*.68,H*.876);
    c.lineTo(x*.76,H*.82);c.lineTo(x*1.24,H*.82);c.lineTo(x*1.32,H*.876);
    c.lineTo(x*1.49,H*.899);c.lineTo(W,H);c.closePath();c.fillStyle=rim;c.fill();
    c.strokeStyle='#68827e';c.lineWidth=1.5;c.stroke();
    for(let j=-4;j<=4;j++){
      c.fillStyle=Math.abs(j)<=(u.v/u.T.speed)*2.5?'#66d5b3':'#3a5353';
      c.fillRect(x+j*10*k-3*k,H*.846,6*k,2.8*k);
    }
    c.restore();
    c.textAlign='center';c.textBaseline='middle';c.lineWidth=1.35*k;
    c.shadowColor='#061912';c.shadowBlur=3.3;
    c.fillStyle=c.strokeStyle=ink;
    // One heading index and a short sliding ribbon. Bank is read from
    // the moving pitch ladder, not a second fixed dial over the target.
    c.save();c.translate(x,Math.max(23,H*.074));
    c.font=Math.round(18*k)+'px "Desk Number",monospace';
    c.fillText(String(heading).padStart(3,'0')+'°',0,0);
    for(let a=Math.ceil((heading-29)/5)*5;a<=heading+29;a+=5){
      const dx=(a-heading)*3.6*k;
      if(Math.abs(dx)<21*k)continue;
      c.globalAlpha=1-Math.abs(dx)/(125*k);
      line(dx,-2*k,dx,(a%10?2:6)*k);
    }
    c.restore();
    if(u.reserve<1 || u.boosting) {
      const bar=76*k,bottom=H-27*k;
      c.save();c.fillStyle=u.cooling?alert:u.boosting?amber:ink;
      text('加力   '+(BOOST.duration*u.reserve).toFixed(1)+' s',x,bottom-11*k,11);
      c.globalAlpha=.3;c.fillRect(x-bar/2,bottom,bar,2);
      c.globalAlpha=1;c.fillRect(x-bar/2,bottom,bar*u.reserve,2);c.restore();
    }
    // Project the pitch ladder with the optics of the active camera. The
    // fixed datum stays at the gun line during a roll or a zoom.
    c.save();c.translate(x,y);c.rotate(-(u.roll||0)*.74);
    const focal=G.cam.projectionMatrix.elements[5]*y;
    for(let a=-40;a<=40;a+=10) {
      const dy=Math.tan(pitch-a/degrees)*focal;
      if(Math.abs(dy)>H*.175 || (a===0 && Math.abs(dy)<8*k))continue;
      c.globalAlpha=a===0?.75:.57;
      c.setLineDash(a<0?[5*k,4*k]:[]);
      for(const d of [-1,1]){
        const end=d*(a?57:78)*k;
        line(d*38*k,dy,end,dy);line(end,dy,end,dy+Math.sign(a)*5*k);
        if(a)text(a,end+d*14*k,dy,11);
      }
    }
    c.restore();
    tape(x-spread,y,u.v,'空速',u.boosting?amber:ink);
    tape(x+spread,y,u.y,'高度',ink);

    // Mark radar contacts even when their models are beyond visual range.
    // A single chevron points to the nearest off-screen contact when searching.
    let bearing=null, nearest=Infinity, focus=null, range=Infinity;
    const target=u.hand.lock,chosen=u.hand.designated;
    for(const t of B.veh) {
      if(!t.alive || t.team===u.team || !visible(t,u.team))continue;
      if(chosen && t!==chosen)continue;
      p.set(t.x,t.y,t.z).project(G.cam);
      const d=Math.hypot(t.x-u.x,t.y-u.y,t.z-u.z);
      const px=x*(1+p.x),py=y*(1-p.y);
      if(p.z>1 || p.z< -1 || px<15 || px>W-15 || py<57 || py>H-25) {
        if((!target || t===target) && d<nearest){nearest=d;bearing=p.z>1?Math.atan2(t.z-u.z,t.x-u.x)-u.a:Math.atan2(p.x,p.y);}
        continue;
      }
      if(t===target)continue;
      if(!target && d<range){focus=t;range=d;}
      c.strokeStyle=amber;c.lineWidth=chosen?2.8:1.35;
      c.beginPath();
      c.moveTo(px-6*k,py);c.lineTo(px,py-6*k);c.lineTo(px+6*k,py);c.lineTo(px,py+6*k);c.closePath();c.stroke();
    }
    if(!focus && bearing!=null && !threat) {
      const dx=Math.sin(bearing),dy=-Math.cos(bearing);
      const ax=x+dx*W*.29,ay=y+dy*H*.28;
      c.save();c.translate(ax,ay);c.rotate(bearing);
      c.strokeStyle=c.fillStyle=amber;c.lineWidth=2*k;
      line(-7*k,6*k,0,0);line(0,0,7*k,6*k);
      c.rotate(-bearing);
      text(rangeText(nearest),-dx*34*k,dy>0?-15*k:16*k,12);
      c.restore();
    }
    c.save();c.translate(x,y);
    c.strokeStyle=c.fillStyle=ink;
    for(const d of [-1,1]){
      line(d*7*k,0,d*27*k,0);line(d*7*k,0,d*4*k,4*k);
    }
    c.beginPath();c.arc(0,0,2*k,0,tau);c.fill();
    if(u.tracking && u.tracking===target && u.acquired<acquireTime(target)) {
      const progress=Math.min(1,u.acquired/acquireTime(target));
      c.strokeStyle=amber;c.lineWidth=2*k;
      c.beginPath();c.arc(0,0,15*k,-Math.PI/2,tau*progress-Math.PI/2);c.stroke();
    }
    if(threat) {
      c.rotate(Math.atan2(threat.z-u.z,threat.x-u.x)-u.a);
      c.strokeStyle=alert;c.lineWidth=3.4*k;
      c.beginPath();c.arc(0,0,45*k,-1.89,-1.25);c.stroke();
      line(-5*k,-56*k,0,-49*k);line(0,-49*k,5*k,-56*k);
    }
    c.restore();
    return focus;
  }
  return draw;
}
