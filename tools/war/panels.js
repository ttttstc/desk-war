// Embedded into the AC-130 module. All positions are in CSS pixels.
function surface(parent) {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  parent.prepend(canvas);
  const ctx = canvas.getContext('2d', {alpha:false});
  return () => {
    const dpr = Math.min(devicePixelRatio, 1.5);
    const w = Math.round(innerWidth*dpr), h = Math.round(innerHeight*dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    return ctx;
  };
}

function grid(ctx, color) {
  const w = innerWidth, h = innerHeight;
  const bg = ctx.createRadialGradient(w*.46,h*.43,0,w*.46,h*.43,Math.max(w,h)*.62);
  bg.addColorStop(0,color);
  bg.addColorStop(1,'#070e13');
  ctx.fillStyle = bg;
  ctx.fillRect(0,0,w,h);
  ctx.strokeStyle = '#91b9c11c';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for(let x=.5;x<w;x+=36){ctx.moveTo(x,0);ctx.lineTo(x,h)}
  for(let y=.5;y<h;y+=36){ctx.moveTo(0,y);ctx.lineTo(w,y)}
  ctx.stroke();
}

function hangar() {
  const stations = {'25 mm':-131,'40 mm':28,'105 mm':112};
  let get, frame=0, flash=0, sel, hot, scale=1, dx=0, dy=0;
  const api = {
    ready:true, load:async()=>true, from:false,
    show(){this.paint()},
    start(){
      if(!get)get=surface(document.querySelector('#shop .view'));
      this.paint();
      this.stop();
      const watch=()=>{
        if(!document.querySelector('#shop').classList.contains('on'))return;
        frame=requestAnimationFrame(watch);
        this.each?.();
        if(flash && performance.now()>flash){flash=0;this.paint()}
      };
      frame=requestAnimationFrame(watch);
    },
    stop(){cancelAnimationFrame(frame);frame=0},
    free(){this.stop()},
    dim(){this.stop()},
    go(part){sel=part==='home'?null:part;dx=dy=0;scale=sel?1.65:1;this.paint()},
    blink(){flash=performance.now()+420;this.paint()},
    mark(part){hot=part;this.paint()},
    fit(){
      const a=this.area?.(sel||'home')||{x:0,y:0,w:innerWidth,h:innerHeight};
      const k=Math.max(.18,Math.min(a.w/640,a.h/584))*scale;
      return [a.x+a.w*.49+dx-(sel?stations[sel]*k:0),a.y+a.h*(sel ? .49 : .445)+dy,k];
    },
    at(part){const [x,y,k]=this.fit();return {x:x+k*stations[part],y:y+62*k}},
    under(x,y){return Object.keys(stations).find(p=>Math.hypot(this.at(p).x-x,this.at(p).y-y)<34)||null},
    drag(x,y){dx=Math.max(-innerWidth*.22,Math.min(innerWidth*.22,dx+x));
              dy=Math.max(-innerHeight*.16,Math.min(innerHeight*.16,dy+y));this.paint()},
    zoom(f,x,y,m=0,n=0){scale=Math.min(2.25,Math.max(.72,scale*f));this.drag(m,n)},
    let(){this.paint()},
    paint(){
      if(!get)return;
      const c=get(),[x,y,k]=this.fit();
      grid(c,'#213843');
      c.save();
      if(sel){
        const a=this.area(sel);
        c.beginPath();c.rect(0,0,a.x+a.w-12,a.y+a.h-12);c.clip();
      }
      c.translate(x,y);c.scale(k,k);
      c.strokeStyle='#b8dee8';c.lineWidth=1.2/k;
      const part=(d,fill='#36515e')=>{const p=new Path2D(d);c.fillStyle=fill;c.fill(p);c.stroke(p)};
      for(let side of [1,-1]){
        c.save();c.scale(1,side);
        part('M-103 19 L-83 241 Q-82 254 -72 254 H-21 L22 117 L29 22Z');
        part('M154 20 L188 106 L225 105 L212 14Z');
        c.strokeStyle='#85afbf';
        for(let l=60;l<239;l+=23)c.strokeRect(-80,l,60,2);
        for(let z of [80,158]){
          c.save();c.translate(-62,z);
          part('M-71 -15H27L65 -5V5L27 15H-71Z','#516d79');
          c.fillStyle='#c9dce0';c.fillRect(-76,-31,3,62);
          c.fillRect(-84,-5,12,10);c.strokeRect(-60,-10,39,20);c.restore();
        }
        c.restore();
      }
      part('M-247 0Q-241 -33 -184 -34H110L225 -12Q248 0 225 12L110 34H-184Q-241 33 -247 0Z','#536f7c');
      part('M-216 -11L-196 -24L-185 -19V19L-196 24L-216 11Z','#132b36');
      part('M102 0L224 -6L239 0L224 6Z','#8ca8b1');
      c.strokeStyle='#b3d0da99';
      for(let i=-170;i<=120;i+=20)c.strokeRect(i,-27,16,54);
      c.setLineDash([8,5]);c.beginPath();c.moveTo(-274,0);c.lineTo(274,0);c.stroke();c.setLineDash([]);
      for(const [id,u] of Object.entries(stations)){
        const active=sel===id||hot===id;
        c.strokeStyle=active?'#fff1b0':'#60e8d1';
        c.fillStyle=flash&&active?'#fff':'#14292f';
        c.fillRect(u-8,20,16,44);c.strokeRect(u-8,20,16,44);
        c.lineWidth=(active?2.4:1.5)/k;
        c.beginPath();c.arc(u,62,14/k,0,Math.PI*2);c.stroke();
        c.fillStyle=c.strokeStyle;c.fillRect(u-3/k,62-3/k,6/k,6/k);
      }
      c.restore();this.moved?.();
    }
  };
  addEventListener('resize',()=>{if(frame)api.paint()});
  return api;
}

function briefing(id, done) {
  const node=document.querySelector('#story');
  const get=surface(node), canvas=node.firstElementChild;
  const [num,name,task,detail]={
    rotors:['02','油田上空','掩护车队，拦截直升机','补给站已清空。运载导弹的车辆已经离开。'],
    blackout:['03','铁路封锁','追踪列车，阻止运输','目标已转移至铁路，沿线搜索货运列车。'],
    whiteout:['04','风雪追踪','找到并拦截运输车','货物已在终点站卸下，车队正向雪山转移。']
  }[id];
  const route=new Path2D('M-60 273L116 265L201 211L328 212L408 136L580 136L672 68L850 64');
  let request, previous=0, elapsed=0;
  const draw=time=>{
    request=requestAnimationFrame(draw);
    if(document.hidden||time-previous<48)return;
    elapsed+=Math.min(time-previous,90);previous=time;
    if(elapsed>6800)return done();
    const c=get(),w=innerWidth,h=innerHeight,k=Math.max(w/800,h/360);
    grid(c,id==='whiteout'?'#3d5158':'#243633');
    c.save();c.translate(w*.5,h*.5);c.scale(k,k);c.translate(-430-elapsed*.01,-170);
    c.lineWidth=.8;c.strokeStyle='#b1d3b32a';
    for(let j=0;j<45;j++){
      c.beginPath();
      for(let x=-50;x<1000;x+=6)c.lineTo(x,j*11-60+35*Math.sin(x*.015+j*.17)+8*Math.sin(x*.04-j*.2));
      c.stroke();
    }
    c.strokeStyle='#a0aba6';c.lineWidth=4;c.stroke(route);
    c.strokeStyle='#364746';c.lineWidth=2;c.stroke(route);
    c.fillStyle='#899c93';
    for(let j=0;j<18;j++)c.fillRect(472+(j%6)*17,73+(j/6|0)*16,11,j%2?12:7);
    c.setLineDash([8,5]);c.lineDashOffset=-elapsed/45;c.strokeStyle='#f8dc88';c.stroke(route);c.setLineDash([]);
    const x=444+Math.min(124,elapsed/48);
    c.translate(x,136);c.fillStyle='#fff0c0';
    for(let j=0;j<3;j++)c.fillRect(-j*13,-3,9,6);
    c.lineWidth=1.4;c.beginPath();c.arc(0,0,25+2*Math.sin(elapsed/260),0,Math.PI*2);c.stroke();
    for(let j=0;j<4;j++){c.fillRect(18,-.6,19,1.2);c.rotate(Math.PI/2)}
    c.restore();
    const fade=c.createLinearGradient(0,h*.39,0,h);fade.addColorStop(0,'#050b1000');fade.addColorStop(1,'#03080cef');
    c.fillStyle=fade;c.fillRect(0,0,w,h);
    const left=Math.max(22,w*.06);
    c.fillStyle='#c1ddcf';c.font='bold 15px system-ui';c.fillText('AC-130   /   '+num+'     '+name,left,45);
    c.fillStyle='#fff';c.font='bold '+Math.min(42,h*.077,w*.068)+'px system-ui';c.fillText(task,left,h*.73,w-left*2);
    c.font='15px system-ui';c.fillText(detail,left,h*.84,w-2*left);
    c.fillStyle='#73cbb0';c.fillRect(left,h*.91,(w-2*left)*elapsed/6800,2);
  };
  request=requestAnimationFrame(draw);
  return ()=>{cancelAnimationFrame(request);canvas.remove()};
}
