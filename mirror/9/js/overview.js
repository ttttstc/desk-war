// The overview is a screen overlay. The real simulation positions remain the
// hit targets, including when a pinch or a turn changes the viewing angle.


import {POSTS} from './operations.js';
import { seaRange } from './shipwar.js';
import {radarRange, lockRange, visible, lastSeen} from './airspace.js';

export function overviewHud({current,full,active}) {
  const layer=document.getElementById('tactics'), button=document.getElementById('overview');
  let ctx, width, depth, extent=0, enabled=false;
  const detail=()=>current().ar.orb.td < extent*.76;
  function reset() {
    const {game,ar}=current();
    enabled=!!((game.field.surface.domain || game.battle.ops) && ar?.orb);
    layer.hidden=button.hidden=!enabled;
    if(!enabled)return;
    ctx ||= layer.getContext('2d');
    ({width,depth}=game.field.surface);
    width ||= game.field.surface.nx*game.field.surface.cell;
    depth ||= game.field.surface.nz*game.field.surface.cell;
    extent=Math.max(width*innerHeight/innerWidth,depth)*1.35;
  }
  function focus() {
    if(!active() || !enabled)return;
    if(detail()){full();return;}
    const {game:G}=current();
    const troops=G.battle.units.filter(u=>u.alive && u.team===G.me && (!G.sel.size || G.sel.has(u.id)));
    look(troops);
  }
  /** bring some units to the middle of the picture */
  function look(troops) {
    const {game:G,ar}=current();
    if(!active() || !ar?.orb || !troops.length)return;
    if(!enabled)extent=ar.orb.d;
    const o=ar.orb;
    const center=axis=>G.tank*troops.reduce((sum,u)=>sum+u[axis],0)/troops.length;
    o.tx=center('x');o.tz=center('z');o.td=extent*.36;o.tel=.98;o.speed=8;
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)
      Object.assign(o,{x:o.tx,z:o.tz,d:o.td,el:o.tel});
  }
  button.onclick=focus;
  addEventListener('keydown',e=>{
    if(enabled && active() && !e.repeat && e.code==='Space' && !e.target.matches('input,button,textarea,select')){
      e.preventDefault();focus();
    }
  });
  function draw(W,H){
    if(!enabled)return;
    const {game:G,ar}=current(), c=ctx;
    const dpr=Math.min(devicePixelRatio,1.5),w=Math.round(W*dpr),h=Math.round(H*dpr);
    if(layer.width!==w || layer.height!==h){
      layer.width=w;layer.height=h;
      extent=Math.max(width*H/W,depth)*1.35;
    }
    c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);
    const caption=detail()?'全图':'聚焦';
    if(button.textContent!==caption)button.textContent=caption;
    const op=G.battle.ops;
    if(op){
      c.save();
      const project=(x,z,y)=>G.screen({x,z,y,air:true},W,H);
      function label(p,t,color){
        if(!p)return;
        const [x,y]=p;
        c.font='bold 13px serif';c.textAlign='center';c.textBaseline='middle';
        const w=c.measureText(t).width+10;
        c.fillStyle='#0a1c1dd9';c.fillRect(x-w/2,y-11,w,21);
        c.fillStyle=color;c.fillText(t,x,y);
      }
      op.zones.forEach((z,i)=>{
        if(op.mission && op.goal!==z)return;
        const objective=z===op.goal;
        const col=objective?'#ffe376':z.owner<0?'#f6f0d3':z.owner===G.me?'#75d6ff':'#ff8f72';
        const height=G.field.surface.domain==='air'?7:Math.max(0,G.field.ground(z.x,z.z))+.05;
        const p=project(z.x,z.z,height);
        if(!p)return;
        c.beginPath();
        for(let j=0;j<=36;j++){
          const a=Math.PI*j/18,q=project(z.x+z.r*Math.cos(a),z.z+z.r*Math.sin(a),height);
          if(q)c.lineTo(...q);
        }
        c.fillStyle=col+(objective?'30':'10');c.fill();c.strokeStyle=col;
        c.lineWidth=objective?2:1;c.setLineDash(objective?[]:[6,5]);c.stroke();
        label(p,op.mission?'ABC'[i]+(objective?'  目标':''):POSTS[i].name+' · '+POSTS[i].tip,col);
        if(z.progress){c.fillStyle=(z.progress>0)===(G.me===0)?'#75d6ff':'#ff8f72';c.fillRect(p[0]-10,p[1]+10,20*Math.abs(z.progress),2);}
      });
      if(op.mark?.alive){
        const m=op.mark, live=m.team===G.me || visible(m,G.me);
        const at=live?m:lastSeen(G.battle,m), p=at && G.screen({...m,x:at.x,z:at.z},W,H);
        if(p)label([p[0],p[1]-26],m.team!==G.me?live?'拦截':'最后发现':'保护','#ffe376');
      }
      c.restore();
    }
    const distance=ar.orb.d/extent, units=G.battle.units, squads=new Set();
    const wide=distance>.68;
    // Keep only one symbol for each infantry squad. Very large armies use
    // smaller marks so that the terrain and membership stay legible.
    const scanning=op?.effects[G.me].id==='scan' && op.effects[G.me].until>G.battle.t;
    const small=G.battle.veh.length>32, marked=new Set();
    for(const u of units)if(u.alive && G.sel.has(u.id) && u.order?.target?.alive)marked.add(u.order.target.id);
    // The tiny model remains selectable at full zoom. Show the first
    // selected sensor / weapon footprint in the actual, rotatable camera.
    const picked=units.find(u=>u.alive && G.sel.has(u.id) && (u.T.radar || u.T.ship));
    if (picked) {
      const u=picked,r=u.T.awacs?radarRange(u,G.battle.t):u.T.fighter?lockRange(u,u.tgt):u.T.arms&&u.T.ship?seaRange(u):u.T.lock||u.T.range[1];
      c.save();c.beginPath();
      let first=true;
      for(let k=0;k<=80;k++){
        const a=k*Math.PI/40;
        const p=G.screen({x:u.x+r*Math.cos(a),z:u.z+r*Math.sin(a),air:true,y:u.y},W,H);
        if(!p){first=true;continue;}
        if(first)c.moveTo(...p);else c.lineTo(...p);
        first=false;
      }
      c.lineWidth=1.4;c.strokeStyle='#91e4ffff';c.setLineDash([6,5]);c.stroke();c.restore();
    }
    for(const shot of G.battle.shots){
      if(shot.kind!=='missile' && shot.kind!=='torpedo') continue;
      const p=G.screen({...shot,air:true},W,H);
      if(!p || !wide) continue;
      const [x,y]=p;
      const prev=G.screen({x:shot.x-shot.vx*.36,y:shot.y-shot.vy*.36,z:shot.z-shot.vz*.36,air:true},W,H);
      const water=shot.kind==='torpedo';
      c.strokeStyle=water?'#c4ffff':shot.team===G.me?'#89dfff':'#ff8d67';
      c.lineWidth=water?2.5:1.45;
      if(prev){c.beginPath();c.moveTo(...prev);c.lineTo(x,y);c.stroke();}
      c.fillStyle=water?'#b6fcff':'#fff4b3';c.beginPath();c.arc(x,y,2.1,0,Math.PI*2);c.fill();
    }
    for(const u of units){
      if(!u.alive || u.man && squads.has(u.q))continue;
      const at=G.screen(u,W,H);if(!at)continue;
      const [x,y]=at;
      if(x<0 || y<0 || x>W || y>H)continue;
      if(u.man)squads.add(u.q);
      const selected=G.sel.has(u.id),target=marked.has(u.id);
      if(scanning && u.team!==G.me){
        c.fillStyle='#071413c9';c.fillRect(x-13,y-26,26,4);c.fillStyle='#ffc969';c.fillRect(x-13,y-26,26*u.hp/u.max,4);
      }
      const size=G.tank*H/(ar.orb.d*.81);
      const color=target?'#d8ff3a':selected?'#ffffff':u.team===G.me?'#4cc3ff':'#ff6048';
      if(u.spotted>G.battle.t && u.team!==G.me){
        c.save();c.strokeStyle='#ffd25a';c.lineWidth=2;c.beginPath();
        for(const s of [-1,1]){c.moveTo(x+s*8,y-19);c.lineTo(x,y-11);}
        c.stroke();c.restore();
      }
      if(wide || selected || target || u.T.radar || op?.mark===u){
        const r=Math.min(33,Math.max(small?6:9,size*(u.man?.38:.55)));
        c.lineWidth=selected||target?2.3:1.45;c.strokeStyle=color;
        c.shadowColor='#111a20';c.shadowBlur=2;
        c.beginPath();
        if(target){
          for(let i=0;i<4;i++){const a=Math.PI*i/2;c.moveTo(x+r*Math.cos(a-.56),y+r*Math.sin(a-.56));c.arc(x,y,r,a-.56,a+.56);}
        }else if(u.T.awacs) {
          c.arc(x,y,r+2,0,Math.PI*2);
          c.moveTo(x-r-4,y);c.lineTo(x+r+4,y);
          c.moveTo(x,y-r-4);c.lineTo(x,y+r+4);
        }else if(u.T.fighter){
          const point=G.screen({x:u.x+Math.cos(u.a),z:u.z+Math.sin(u.a),y:u.y,air:true},W,H);
          const a=point ? Math.atan2(point[1]-y,point[0]-x) : 0;
          for(const da of [-2.38,0,2.38])c.lineTo(x+r*Math.cos(a+da),y+r*Math.sin(a+da));
        }else c.ellipse(x,y,r,r*.83,0,0,Math.PI*2);
        c.stroke();c.shadowBlur=0;
      }
      if(u.faint && u.team!==G.me){
        // Heard, not seen: its radar gives a rough bearing only.
        c.setLineDash([3,4]);c.lineWidth=1.6;c.strokeStyle='#ffd76a';c.beginPath();c.arc(x,y,17,0,Math.PI*2);c.stroke();c.setLineDash([]);
        c.font='bold 12px "Desk Sans",sans-serif';c.textAlign='center';c.lineWidth=3;c.strokeStyle='#17232c';
        c.strokeText('电磁信号',x,y-22);c.fillStyle='#ffd76a';c.fillText('电磁信号',x,y-22);
        continue;
      }
      if(u.T.radar && (u.T.awacs || selected || target)){
        const label=u.T.awacs?(u.scanUntil>G.battle.t?'增强扫描':'预警机'):u.leg==='extend'?'脱离':u.tracking?(u.tracking.linked?'预警引导':'雷达锁定'):'搜索';
        c.font='bold 12px serif';c.textAlign='center';c.lineWidth=3;
        c.strokeStyle='#17232c';c.strokeText(label,x,y-16);c.fillStyle=color;c.fillText(label,x,y-16);
      }
      if(wide && !small && !u.T.radar){
        const v=y-Math.max(8,size*.5)-1;
        c.beginPath();c.moveTo(x,v+3);c.lineTo(x-4,v-3);c.lineTo(x+4,v-3);c.closePath();
        c.lineWidth=1.5;c.strokeStyle='#12222a';c.stroke();c.fillStyle=color;c.fill();
      }
    }
  }
  return {reset,draw,look};
}
