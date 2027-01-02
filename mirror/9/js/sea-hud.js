// The plot over the picture of a ship at sea: contacts, bearings that are
// only heard, missiles on their way in and out. Thin lines, nothing solid.
import { Vector3 } from 'three';
import { EQUIPMENT } from './arsenal.js';
import { visible } from './airspace.js';
import { plotted, seaRange } from './shipwar.js';
import { airScale } from './arena.js';
import { lengthText } from './flight-hud.js';

const CY='#9ff0ff',RED='#ff7d68',GOLD='#ffd76a',GREEN='#a7f3c4';
export function seaHud(canvas) {
  const c=canvas.getContext('2d'),v=new Vector3();
  let W=0,H=0,D=1;
  const at=(cam,x,y,z)=>{
    v.set(x,y,z).project(cam);
    return v.z>1||v.z<-1?null:[(.5+.5*v.x)*W,(.5-.5*v.y)*H];
  };
  const text=(s,x,y,color,size=12,align='center')=>{
    c.font='600 '+size+'px "Desk Title","Desk Sans",sans-serif';c.textAlign=align;
    c.lineWidth=3;c.strokeStyle='#04131acc';c.strokeText(s,x,y);c.fillStyle=color;c.fillText(s,x,y);
  };
  return function draw(G,u) {
    const B=G.battle,cam=G.cam,d=Math.min(2,devicePixelRatio||1);
    if(W!==innerWidth||H!==innerHeight||D!==d){W=innerWidth;H=innerHeight;D=d;canvas.width=W*D;canvas.height=H*D;}
    c.setTransform(D,0,0,D,0,0);c.clearRect(0,0,W,H);
    const unit=airScale(G.surface.table,G.tank).unit, lock=u.hand.lock, range=u.T.carrier?u.T.range[1]:seaRange(u);
    // Bearing tape: which way the hull points, against the direction of view.
    const yaw=u.hand.yaw,mid=W/2,y0=H-22,span=Math.min(120,W*.15);
    c.strokeStyle=CY;c.lineWidth=1.3;c.globalAlpha=.75;c.beginPath();
    for(let k=-7;k<=7;k++) {
      const step=Math.PI/18,first=Math.ceil(yaw/step)*step+k*step,x=mid+(first-yaw)/(Math.PI/2.6)*span;
      if(Math.abs(x-mid)>span)continue;
      const major=Math.round(first/step)%3===0;
      c.moveTo(x,y0);c.lineTo(x,y0-(major?8:4));
    }
    c.moveTo(mid,y0+3);c.lineTo(mid-4,y0+9);c.lineTo(mid+4,y0+9);c.closePath();c.stroke();
    const hull=Math.atan2(Math.sin(u.a-yaw),Math.cos(u.a-yaw))/(Math.PI/2.6)*span;
    c.globalAlpha=1;c.fillStyle=GOLD;c.fillRect(mid+Math.max(-span,Math.min(span,hull))-1.5,y0-13,3,13);
    const stores=u.T.carrier
      ? '在空 '+B.jets.filter(j=>j.carrier===u&&j.alive).length+'/'+u.T.deck+' · 空射弹 '+u.wingAmmo
      : '防空弹 '+u.samLoad+(u.T.torpedo?' · 鱼雷 '+u.tubes+(u.tubes&&u.tubeCD>0?' ('+Math.ceil(u.tubeCD)+'s)':''):'');
    text(stores,mid,H-62,CY,12);
    // Contacts.
    for(const t of B.veh) {
      if(!t.alive||t===u||!t.T.ship||t.hid)continue;
      const foe=t.team!==u.team;
      if(foe&&!visible(t,u.team))continue;
      const p=at(cam,t.x,t.y+.1,t.z), far=Math.hypot(t.x-u.x,t.z-u.z);
      if(!p)continue;
      const [x,y]=p;
      if(x<8||x>W-8||y<0||y>H)continue;
      if(!foe) {
        c.strokeStyle=CY;c.globalAlpha=.7;c.lineWidth=1.3;c.beginPath();c.moveTo(x-5,y-16);c.lineTo(x,y-11);c.lineTo(x+5,y-16);c.stroke();c.globalAlpha=1;
        continue;
      }
      const open=plotted(t),main=t===lock;
      if(!open) {
        // Only its radar is heard: a direction, no range.
        c.strokeStyle=GOLD;c.setLineDash([3,4]);c.lineWidth=1.4;
        c.beginPath();c.moveTo(x,y-42);c.lineTo(x,y+14);c.stroke();c.setLineDash([]);
        text('电磁信号',x,y-47,GOLD,11);
        continue;
      }
      const s=Math.max(11,Math.min(44,t.T.size*cam.projectionMatrix.elements[5]*H*.3/far));
      const ok=far<=range;
      c.strokeStyle=main?(ok?RED:GOLD):RED;c.lineWidth=main?2:1.2;c.globalAlpha=main?1:.72;c.beginPath();
      for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
        const a=x+i*s,b=y+j*s*.62;c.moveTo(a-i*s*.42,b);c.lineTo(a,b);c.lineTo(a,b-j*s*.3);
      }
      c.stroke();
      if(main) {
        text((EQUIPMENT[t.type]?.short||'')+'  '+Math.ceil(100*t.hp/t.max)+'%',x,y-s*.62-20,'#fff1da',13);
        text(lengthText(far*unit)+(ok?'':' · 射程外'),x,y-s*.62-6,ok?CY:GOLD,12);
      }
      c.globalAlpha=1;
    }
    // Missiles. Those that come for this ship are pointed out even off the picture.
    let mine=0,soon=1e9;
    const first=B.shots.filter(s=>s.asm&&s.tgt===u&&s.team!==u.team).sort((a,b)=>Math.hypot(a.x-u.x,a.z-u.z)-Math.hypot(b.x-u.x,b.z-u.z))[0];
    for(const s of B.shots) {
      if(!s.asm&&s.kind!=='torpedo')continue;
      const p=at(cam,s.x,s.y,s.z);
      if(s.team===u.team) {
        if(s.by===u&&s.tgt){mine++;soon=Math.min(soon,Math.hypot(s.x-s.tgt.x,s.z-s.tgt.z)/(s.v||4));}
        if(p&&Math.hypot(s.x-u.x,s.z-u.z)>3){c.strokeStyle=GREEN;c.lineWidth=1.3;c.strokeRect(p[0]-3,p[1]-3,6,6);}
        continue;
      }
      const near=Math.hypot(s.x-u.x,s.z-u.z),me=s.tgt===u;
      let x=p?.[0],y=p?.[1];
      if(!p||x<30||x>W-30||y<40||y>H-40) {
        if(!me)continue;
        const a=Math.atan2(s.z-u.z,s.x-u.x)-yaw, r=Math.min(W*.3,H*.4);
        x=W/2+Math.sin(a)*r*1.35;y=H/2-Math.cos(a)*r*.62;
        c.save();c.translate(x,y);c.rotate(a);c.fillStyle=RED;c.beginPath();c.moveTo(0,-9);c.lineTo(6,5);c.lineTo(-6,5);c.fill();c.restore();
        continue;
      }
      c.strokeStyle=RED;c.lineWidth=me?1.9:1.1;c.globalAlpha=me?1:.6;
      c.beginPath();c.moveTo(x,y-8);c.lineTo(x+8,y);c.lineTo(x,y+8);c.lineTo(x-8,y);c.closePath();c.stroke();
      if(s===first)text(lengthText(near*unit),x,y-12,'#ffd9cf',11);
      c.globalAlpha=1;
    }
    if(mine)text(mine+' 枚飞行中 · '+Math.max(1,Math.round(soon))+' 秒命中',W/2,H-44,GREEN,12);
    return lock;
  };
}
