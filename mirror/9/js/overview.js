// The overview is a screen overlay. The real simulation positions remain the
// hit targets, including when a pinch or a turn changes the viewing angle.


import {POSTS} from './operations.js';
import {glyph} from './glyphs.js';
import { seaRange, SIGHT } from './shipwar.js';
import {radarRange, lockRange, visible, lastSeen} from './airspace.js';

export function overviewHud({current,full,active}) {
  const layer=document.getElementById('tactics'), button=document.getElementById('overview');
  const health=document.getElementById('health');
  glyph(health,'health');
  let bars=true;
  health.onclick=()=>{bars=!bars;health.setAttribute('aria-pressed',String(bars));};
  let ctx, width, depth, extent=0, enabled=false;
  // Zoomed in, or over an air battle the hand has turned: the button leads back to the whole picture.
  const detail=()=>{const {game:G,ar:{orb}}=current();return G.field.surface.domain==='air' ? !!orb.held : orb.td < extent*.76;};
  function reset() {
    const {game,ar}=current();
    enabled=!!((game.field.surface.domain || game.battle.ops) && ar?.orb);
    layer.hidden=button.hidden=health.hidden=!enabled;
    glyph(button,'focus');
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
    o.held=true;o.tx=center('x');o.tz=center('z');o.td=extent*.36;o.tel=.98;o.speed=8;
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)
      Object.assign(o,{x:o.tx,z:o.tz,d:o.td,el:o.tel});
  }
  button.onclick=focus;
  // A clicked button must not keep the keyboard: the space bar belongs to the map.
  addEventListener('click',e=>{if(e.detail && active())e.target.closest?.('button')?.blur();});
  // A long roster is moved sideways with the wheel.
  const squads=document.getElementById('squads');
  squads.addEventListener('wheel',e=>{
    if(squads.scrollWidth<=squads.clientWidth || Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
    e.preventDefault();squads.scrollLeft+=e.deltaY;
  },{passive:false});
  addEventListener('keydown',e=>{
    if(enabled && active() && !e.repeat && e.code==='Space' && !e.target.matches('input,button,textarea,select')){
      e.preventDefault();focus();
    }
  });
  /** a green cross beside the bar of a unit under repair */
  function mend(c,g){
    if(!g.repair)return;
    c.fillStyle='#12261e';c.fillRect(g.left-12,g.row-4,11,11);c.fillStyle='#6dffab';
    c.fillRect(g.left-11,g.row,9,3);c.fillRect(g.left-8,g.row-3,3,9);
  }
  function write(text,x,y,color,size=12){
    ctx.font='bold '+(innerWidth<700?size-1:size)+'px "Desk Title","Desk Sans",sans-serif';
    ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.lineJoin='round';ctx.lineWidth=3;ctx.strokeStyle='#07131ad0';
    ctx.strokeText(text,x,y);ctx.fillStyle=color;ctx.fillText(text,x,y);
  }
  /** which arm a unit belongs to, for its symbol */
  function arm(u){
    const T=u.T,g=T.gun?.kind;
    if(u.man)return u.sam?'aa':u.mort?'guns':'foot';
    if(T.ship)return T.carrier?'deck':T.role==='screen'||T.screen?'escort':'ship';
    if(u.air)return 'wing';
    if(T.jam||T.radar)return 'radio';
    if(['lob','rocket','salvo','rail'].includes(g))return 'guns';
    if(T.aa||T.up)return 'aa';
    return g==='shell' || T.arm?.[0]<=.75 ? 'tank':'scout';      // the front plate lets through that share
  }
  /** the symbols of a staff map: a plate in the colour of the side with the sign of the arm */
  function symbol(c,{x,v,kind,own,color}){
    const w=19,h=13,l=x-w/2,t=v-h-3;
    c.save();c.lineJoin=c.lineCap='round';
    c.beginPath();c.rect(l,t,w,h);c.moveTo(x-3,t+h);c.lineTo(x,t+h+4);c.lineTo(x+3,t+h);
    c.lineWidth=3;c.strokeStyle='#08121acc';c.stroke();
    c.fillStyle=own?'#1668ab':'#b2321c';c.fill();c.lineWidth=1.2;c.strokeStyle=color;c.strokeRect(l,t,w,h);
    c.strokeStyle=c.fillStyle='#fff';c.lineWidth=1.4;c.beginPath();
    const m=t+h/2;
    switch(kind){
      case 'tank':c.ellipse(x,m,5.6,3.1,0,0,Math.PI*2);break;
      case 'scout':c.ellipse(x,m,5.6,3.1,0,0,Math.PI*2);c.moveTo(l+3,t+h-2.5);c.lineTo(l+w-3,t+2.5);break;
      case 'foot':c.moveTo(l+3,t+2.5);c.lineTo(l+w-3,t+h-2.5);c.moveTo(l+w-3,t+2.5);c.lineTo(l+3,t+h-2.5);break;
      case 'guns':c.arc(x,m,2.5,0,Math.PI*2);c.fill();break;
      case 'aa':c.arc(x,t+h-2,6,Math.PI,0);c.moveTo(x,t+h-2);c.lineTo(x,t+3);break;
      case 'wing':c.moveTo(x-6,m-3);c.lineTo(x+6,m+3);c.lineTo(x+6,m-3);c.lineTo(x-6,m+3);c.closePath();break;
      case 'radio':c.moveTo(x-6,m+2);c.lineTo(x-1,m-2);c.lineTo(x+1,m+2);c.lineTo(x+6,m-2);break;
      case 'deck':c.moveTo(x-7,m);c.lineTo(x+7,m);c.moveTo(x-7,m);c.lineTo(x-5,m+3);c.lineTo(x+5,m+3);c.lineTo(x+7,m);c.moveTo(x+1,m);c.lineTo(x+1,m-3);c.lineTo(x+4,m-3);c.lineTo(x+4,m);break;
      case 'ship':c.moveTo(x-7,m);c.lineTo(x+7,m);c.lineTo(x+4,m+3);c.lineTo(x-5,m+3);c.closePath();c.moveTo(x-3,m);c.lineTo(x-3,m-2);c.lineTo(x+2,m-2);c.lineTo(x+2,m);c.moveTo(x-1,m-2);c.lineTo(x-1,m-4);break;
      default:c.moveTo(x-6,m);c.lineTo(x+6,m);c.lineTo(x+3.5,m+3);c.lineTo(x-4.5,m+3);c.closePath();c.moveTo(x-1,m);c.lineTo(x-1,m-3);
    }
    c.stroke();c.restore();
  }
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
    if(button.textContent!==caption){button.textContent=caption;glyph(button,detail()?'map':'focus');}
    const op=G.battle.ops;
    if(op){
      c.save();
      const project=(x,z,y)=>G.screen({x,z,y,air:true},W,H);
      // a shield over what is guarded, a cross-hair over what is hunted
      function badge([x,y],own,live){
        c.lineWidth=2;c.strokeStyle=own?'#8fd8ff':'#ffb27a';c.setLineDash(live?[]:[3,3]);c.beginPath();
        if(own){c.moveTo(x-8,y-9);c.lineTo(x+8,y-9);c.lineTo(x+8,y);c.quadraticCurveTo(x+7,y+7,x,y+10);c.quadraticCurveTo(x-7,y+7,x-8,y);c.closePath();}
        else{c.arc(x,y,7,0,Math.PI*2);for(const [i,j] of [[0,-1],[1,0],[0,1],[-1,0]]){c.moveTo(x+i*4,y+j*4);c.lineTo(x+i*11,y+j*11);}}
        c.stroke();c.setLineDash([]);
      }
      op.zones.forEach((z,i)=>{
        if(op.mission && op.goal!==z)return;
        const objective=z===op.goal;
        const col=objective?'#ffe376':z.owner<0?'#f6f0d3':z.owner===G.me?'#75d6ff':'#ff8f72';
        const height=G.field.surface.domain==='air'?7:Math.max(0,G.field.ground(z.x,z.z))+.05;
        const p=project(z.x,z.z,height);
        if(!p)return;
        if(op.mission){c.beginPath();
        for(let j=0;j<=36;j++){
          const a=Math.PI*j/18,q=project(z.x+z.r*Math.cos(a),z.z+z.r*Math.sin(a),height);
          if(q)c.lineTo(...q);
        }
        c.fillStyle=col+(objective?'30':'10');c.fill();c.strokeStyle=col;
        c.lineWidth=objective?2:1;c.setLineDash(objective?[]:[6,5]);c.stroke();}
        if(!op.mission){
          // A seal on top of the pole. Its rim fills as the flag is hoisted.
          const top=G.flags.top(z),q=top && G.screen(top,W,H) || [p[0],p[1]-30];
          // Under the score at the top of the screen it slides down its pole.
          const r=12.5,roof=W>=1700&&H>=900?120:100;let [x,y]=q;
          if(y<roof && Math.abs(x+(p[0]-x)*.5-W/2)<Math.min(220,W*.28)){const k=p[1]>roof?(roof-y)/(p[1]-y):1;x+=(p[0]-x)*k;y=roof;}
          if(x<-r || y<-r || x>W+r || y>H+r)return;
          const tint=z.contested?'#ffd84d':col,share=Math.abs(z.progress);
          c.save();c.beginPath();c.arc(x,y,r,0,Math.PI*2);
          c.fillStyle=z.owner<0||z.contested?'#0b1418e6':z.owner===G.me?'#12609fe8':'#a52c17e8';c.fill();
          c.lineWidth=3;c.strokeStyle='#0b1418b0';c.stroke();
          c.lineWidth=2;c.strokeStyle=tint+(share>0&&share<1?'50':'');c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke();
          if(share>0&&share<1){c.lineWidth=3;c.strokeStyle=(z.progress>0)===(G.me===0)?'#75d6ff':'#ff8f72';c.beginPath();c.arc(x,y,r,-Math.PI/2,-Math.PI/2+2*Math.PI*share);c.stroke();}
          c.font='bold 15px "Desk Title",sans-serif';c.textAlign='center';c.textBaseline='middle';
          c.fillStyle=z.contested?'#ffd84d':'#fff';c.fillText(POSTS[i],x-.5,y+1);c.restore();
        }
      });
      if(op.mark?.alive){
        const m=op.mark, live=m.team===G.me || visible(m,G.me);
        const at=live?m:lastSeen(G.battle,m), p=at && G.screen({...m,x:at.x,z:at.z},W,H);
        if(p)badge([p[0],p[1]-26],m.team===G.me,live);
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
      const u=picked,T=u.T;
      const ring=(r,color,dash,text)=>{
        c.save();c.beginPath();
        let first=true,tip=null;
        for(let k=0;k<=80;k++){
          const a=k*Math.PI/40;
          const p=G.screen({x:u.x+r*Math.cos(a),z:u.z+r*Math.sin(a),air:true,y:u.y},W,H);
          if(!p){first=true;continue;}
          if(first)c.moveTo(...p);else c.lineTo(...p);
          first=false;
          if(p[0]>70 && p[0]<W-70 && p[1]>96 && p[1]<H-96 && (!tip || p[1]<tip[1]))tip=p;
        }
        c.lineWidth=1.4;c.strokeStyle=color;c.setLineDash(dash);c.stroke();c.restore();
        if(text && tip)write(text,tip[0],tip[1]-5,color);
      };
      if(T.ship){
        // Over the horizon: what the ship can reach, what it can stop, what an eye can see.
        if(T.arms)ring(seaRange(u),'#91e4ff',[7,5],T.arms[u.pick].name+' 射程');
        else if(T.carrier)ring(T.range[1],'#91e4ff',[7,5],'舰载机作战半径');
        if(T.sams?.length)ring(T.sams[0].reach,'#a7f3c4',[3,5],T.sams[0].name+' 防空圈');
        ring(SIGHT,'#f6f0d3a0',[1,5],'目视距离');
      }else ring(T.awacs?radarRange(u,G.battle.t):T.fighter?lockRange(u,u.tgt):T.lock||T.range[1],'#91e4ffff',[6,5],'');
    }
    const packs=new Map();
    for(const shot of G.battle.shots){
      if(shot.kind!=='missile' && shot.kind!=='torpedo') continue;
      const p=G.screen({...shot,air:true},W,H);
      if(!p) continue;
      const [x,y]=p;
      // One name for a whole salvo. An interceptor is named as it leaves its cell.
      if(shot.name && (!shot.sam || shot.age<1.7) && !shot.fooled){
        const key=shot.team+shot.name+(shot.sam?'<'+shot.by.id:'>'+(shot.tgt?.id??''));
        const g=packs.get(key)||{x:0,y:0,n:0,sam:shot.sam,name:shot.name,own:shot.team===G.me};
        g.x+=x;g.y+=y;g.n++;packs.set(key,g);
      }
      if(!wide) continue;
      const trace=shot.asm?.5:.36;
      const prev=G.screen({x:shot.x-shot.vx*trace,y:shot.y-shot.vy*trace,z:shot.z-shot.vz*trace,air:true},W,H);
      const water=shot.kind==='torpedo';
      c.strokeStyle=water?'#c4ffff':shot.team===G.me?'#89dfff':'#ff8d67';
      const tint=c.strokeStyle;
      if(prev)for(const [girth,color] of shot.asm?[[4,'#07131a90'],[2,tint]]:[[water?2.5:1.45,tint]]){
        c.lineWidth=girth;c.strokeStyle=color;c.beginPath();c.moveTo(...prev);c.lineTo(x,y);c.stroke();
      }
      c.fillStyle=water?'#b6fcff':'#fff4b3';c.beginPath();c.arc(x,y,2.1,0,Math.PI*2);c.fill();
    }
    // The stroke is screen-local. Confirmed paths use projected world positions.
    function path(points){
      if(points.length<2 || points.some(p=>!p))return;
      c.save();c.beginPath();c.lineWidth=2;c.strokeStyle='#b8f2ff';c.setLineDash([6,4]);
      c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);c.stroke();c.restore();
    }
    if(G.stroke)path(G.stroke);
    else{
      const leader=units.find(u=>u.alive && G.sel.has(u.id) && (u.q||u).order?.route);
      if(leader){
        const o=(leader.q||leader).order;
        path([G.screen(leader,W,H),...[[o.x,o.z],...o.route.rest].map(([x,z])=>
          G.screen({x,z,y:leader.air?leader.y:G.field.ground(x,z),air:true},W,H))]);
      }
    }
    for(const p of G.battle.feints||[]){
      if(!p.alive || p.start>G.battle.t)continue;
      const at=G.screen(p,W,H);if(!at)continue;
      c.save();c.strokeStyle=p.team===G.me?'#90f8ed':'#ff6048';
      if(p.team===G.me)c.setLineDash([3,2]);
      c.beginPath();c.ellipse(...at,9,7,0,0,2*Math.PI);c.stroke();c.restore();
    }
    let tag;
    const gauges=[],plates=[];
    for(const u of units){
      if(!u.alive || u.man && squads.has(u.q) || u.team!==G.me && u.hid)continue;
      const at=G.screen(u,W,H);if(!at)continue;
      const [x,y]=at;
      if(x<0 || y<0 || x>W || y>H)continue;
      if(u.man)squads.add(u.q);
      const inspected=G.inspected?.unit;
      const explicit=inspected===u || u.man && inspected?.alive && inspected.q===u.q;
      const selected=G.sel.has(u.id),target=marked.has(u.id)||explicit;
      const size=G.tank*H/(ar.orb.d*.81);
      const top=Math.max(3,y-Math.min(42,Math.max(20,size*.56+10)));
      if(bars && !u.faint){
        // One bar per squad, including losses, even when the leader changes.
        let hp=u.hp,max=u.max;
        if(u.man){
          hp=max=0;
          for(const m of u.q.crew){max+=m.max;if(m.alive)hp+=Math.max(0,m.hp);}
        }
        gauges.push({u,x,y,top,repair:u.repairing,fraction:Math.max(0,Math.min(1,hp/max)),own:u.team===G.me});
      }
      if(explicit && !u.faint){
        tag={x,y,top};
        if(u.T.arm && !u.air){
          const front=G.screen({x:u.x+Math.cos(u.a),z:u.z+Math.sin(u.a),y:u.y+.2,air:true},W,H);
          if(front){
            c.save();c.translate(x,y);c.rotate(Math.atan2(front[1]-y,front[0]-x));
            c.lineWidth=3;
            for(const [a,b,col] of [[-.93,.93,'#c9d5dc'],[.93,2.21,'#ffbe67'],[2.21,4.07,'#ff6e58'],[4.07,5.35,'#ffbe67']]){
              c.strokeStyle=col;c.beginPath();c.arc(0,0,17,a+.04,b-.04);c.stroke();
            }
            c.beginPath();c.moveTo(20,-4);c.lineTo(25,0);c.lineTo(20,4);c.strokeStyle='#fff';c.stroke();c.restore();
          }
        }
      }
      const time=G.battle.t;
      const hint=u.faint?'':u.suppressed>time?'压制':time-u.ambushAt<1.2?'伏击':time-u.hitAt<1?u.hitSide:
        u.team===G.me && u.concealed?'伏击就绪':u.team===G.me && u.order?.withdraw?'撤退':'';
      if(hint){
        c.save();c.font='bold 12px "Desk Title",sans-serif';c.textAlign='center';c.strokeStyle='#131616';c.lineWidth=3;
        c.fillStyle=hint==='背击'?'#ff8066':'#ffdc86';c.strokeText(hint,x,y+25);c.fillText(hint,x,y+25);c.restore();
      }
      const color=target?'#d8ff3a':selected?'#ffffff':u.team===G.me?'#4cc3ff':'#ff6048';
      if((scanning || u.spotted>G.battle.t) && u.team!==G.me && !u.faint){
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
        continue;
      }
      if(wide && !small && !u.T.radar){
        // Far out the model is a speck: a map symbol says what it is.
        plates.push({u,x,y,v:y-Math.max(8,size*.5)-2,kind:arm(u),own:u.team===G.me,color});
      }
    }
    for(const p of plates.sort((a,b)=>a.y-b.y))symbol(c,p);
    // Names stay clear of each other and of the symbols.
    const taken=plates.map(p=>({x:p.x,y:p.v-4,w:13}));
    for(const g of [...packs.values()].sort((a,b)=>(a.sam||0)-(b.sam||0)||b.n-a.n).slice(0,W<700?5:9)){
      const x=g.x/g.n,text=g.name+(g.n>1?' ×'+g.n:''),w=text.length*(W<700?4:4.6)+5;
      const y=[-9,20,-24,34].map(d=>g.y/g.n+d).find(y=>!taken.some(t=>Math.abs(t.x-x)<t.w+w && Math.abs(t.y-y)<15));
      if(y===undefined)continue;
      taken.push({x,y,w});write(text,x,y,g.sam?(g.own?'#a7f3c4':'#ffd0a0'):g.own?'#8fe0ff':'#ff9a80',g.sam?12:13);
    }
    const plated=new Map(plates.map(p=>[p.u,p]));
    // In a tight column, bars above the hull would cover the next vehicle.
    const barWidth=small?16:22;
    gauges.sort((a,b)=>a.y-b.y);
    for(const g of gauges){
      const plate=plated.get(g.u);
      if(plate){
        // The strength is the upper edge of the symbol.
        const l=Math.round(plate.x-10),t=Math.round(plate.v-20);
        g.left=l;g.row=t;
        c.fillStyle='#081219eb';c.fillRect(l-1,t-1,22,5);
        c.fillStyle=g.fraction<.35?'#ffd84d':g.own?'#7fdcff':'#ff8a76';c.fillRect(l,t,Math.round(20*g.fraction),3);
        mend(c,g);
        continue;
      }
      const side=gauges.some(p=>p!==g && Math.abs(p.x-g.x)<20 && Math.abs(p.y-g.y)<28);
      const x=side ? g.x+(g.x<W/2?1:-1)*(15+barWidth/2) : g.x;
      const left=Math.round(Math.max(2,Math.min(W-barWidth-2,x-barWidth/2)));
      let top=Math.round(side?g.y-2:g.top);
      for(const p of gauges){
        if(p===g)break;
        if(Math.abs(p.left-left)<barWidth+2 && Math.abs(p.row-top)<6)top=p.row+6;
      }
      g.left=left;g.row=top;
      c.fillStyle='#081219eb';c.fillRect(left-1,top-1,barWidth+2,5);
      c.fillStyle=g.own?'#51ccff':'#ff6454';
      c.fillRect(left,top,Math.round(barWidth*g.fraction),3);
      mend(c,g);
      if(tag && Math.abs(g.x-tag.x)<60 && Math.abs(g.y-tag.y)<42)tag.top=Math.min(tag.top,g.top);
    }
    if(tag){
      c.save();c.font='bold 13px "Desk Title",sans-serif';c.textAlign='center';
      const text=G.inspected.label,w=c.measureText(text).width+14;
      const x=Math.max(w/2+4,Math.min(W-w/2-4,tag.x));
      const y=tag.top<80?tag.y+18:tag.top-26;
      c.fillStyle='#190f0ff2';c.fillRect(x-w/2,y,w,22);
      c.fillStyle='#ffb8a9';c.fillText(text,x,y+16);c.restore();
    }else G.inspected=null;
  }
  return {reset,draw,look};
}
