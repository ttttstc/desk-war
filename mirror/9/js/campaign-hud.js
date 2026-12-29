// The overview is a screen overlay. The real simulation positions remain the
// hit targets, including when a pinch or a turn changes the viewing angle.
import { WIDTH, DEPTH, SCALE } from './campaigns.js';

export function campaignHud({current,full,active}) {
  const layer=document.getElementById('tactics'), button=document.getElementById('overview');
  let ctx, labels, extent=0, enabled=false;
  const detail=()=>current().ar.orb.td < extent*.76;
  function reset() {
    const {game,ar}=current();
    enabled=!!(game.field.surface.campaign && ar?.orb);
    layer.hidden=button.hidden=!enabled;
    if(!enabled)return;
    ctx ||= layer.getContext('2d');
    labels=game.field.surface.labels;
    extent=Math.max(WIDTH*innerHeight/innerWidth,DEPTH)*SCALE*1.35;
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
      extent=Math.max(WIDTH*H/W,DEPTH)*SCALE*1.35;
    }
    c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);
    const caption=detail()?'全图':'聚焦';
    if(button.textContent!==caption)button.textContent=caption;
    const distance=ar.orb.d/extent, units=G.battle.units, squads=new Set();
    const wide=distance>.68;
    if(wide){
      c.font='700 '+(W>1050?14:11)+'px "Desk Sans",sans-serif';
      c.textAlign='center';c.textBaseline='middle';
      for(const [x,z,name] of labels){
        const point=G.screen({x:(x-WIDTH/2)*SCALE/G.tank,z:(z-DEPTH/2)*SCALE/G.tank,y:.12},W,H);
        if(!point)continue;
        const [u,v]=point,len=c.measureText(name).width+14;
        c.fillStyle='rgba(11,17,15,.78)'; c.beginPath();c.rect(u-len/2,v-9,len,18);c.fill();
        c.fillStyle='#eef1e6';c.fillText(name,u,v+.5);
      }
    }
    // Keep only one symbol for each infantry squad. Very large armies use
    // smaller marks so that the terrain and membership stay legible.
    const small=G.battle.veh.length>32, marked=new Set();
    for(const u of units)if(u.alive && G.sel.has(u.id) && u.order?.target?.alive)marked.add(u.order.target.id);
    for(const u of units){
      if(!u.alive || u.man && squads.has(u.q))continue;
      const at=G.screen(u,W,H);if(!at)continue;
      const [x,y]=at;
      if(x<0 || y<0 || x>W || y>H)continue;
      if(u.man)squads.add(u.q);
      const selected=G.sel.has(u.id),target=marked.has(u.id);
      const size=G.tank*H/(ar.orb.d*.81);
      const color=target?'#d8ff3a':selected?'#ffffff':u.team===G.me?'#4cc3ff':'#ff6048';
      if(wide || selected || target){
        const r=Math.min(33,Math.max(small?6:9,size*(u.man?.38:.55)));
        c.lineWidth=selected||target?2.3:1.45;c.strokeStyle=color;
        c.shadowColor='#111a20';c.shadowBlur=2;
        c.beginPath();
        if(target){
          for(let i=0;i<4;i++){const a=Math.PI*i/2;c.moveTo(x+r*Math.cos(a-.56),y+r*Math.sin(a-.56));c.arc(x,y,r,a-.56,a+.56);}
        }else c.ellipse(x,y,r,r*.83,0,0,Math.PI*2);
        c.stroke();c.shadowBlur=0;
      }
      if(wide && !small){
        const v=y-Math.max(8,size*.5)-1;
        c.beginPath();c.moveTo(x,v+3);c.lineTo(x-4,v-3);c.lineTo(x+4,v-3);c.closePath();
        c.lineWidth=1.5;c.strokeStyle='#12222a';c.stroke();c.fillStyle=color;c.fill();
      }
    }
  }
  return {reset,draw,look};
}
