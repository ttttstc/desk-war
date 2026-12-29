import { WIDTH, DEPTH, dice } from './campaigns.js';
import { elevation } from './terrain.js';

// Pigments for the miniature terrain and the printed map share the same palette.
// ground, fields, track, water, woodland, canopy, stone, tile
const pigments={
  earth:'afa078 948a60 d3b98b 547e7c 3d5742 7f9352 c5b294 635852',
  green:'8a9b67 b4ab76 d3bf91 4c8384 344f39 758949 cdbb95 a25c42',
  sand:'d5ac70 ebcb8d f1d59b 558e8d 6f6c44 a2a164 ac875e 795537',
  ash:'95887b 7e746b b6a792 496f79 494f3c 797a4e 9a8679 614e47',
  wheat:'b5a060 d5b870 ddbe88 507779 3e5936 838f3f bca586 79634a',
  olive:'a8a577 c2b88d eacf9c 507f83 48533c 878e56 e2c59c a75836',
  jungle:'647f51 7d935b c5a46d 407678 243f35 5e863d ae9673 6e4b36',
  river:'969963 b8ad7c d6bd8e 497988 334d3f 78894a cab69c b05e40',
  snow:'d6dbd8 aabcb9 c5bdb1 74909a 294648 718a7d b59b80 e6e8e1',
  city:'a39986 847f70 c4b7a4 4a7279 3d5343 768459 b89b82 665146',
  island:'a19760 81854b c9b27e 428087 364e38 7c8b46 b5a78a 806245'
};
export function colors(palette){
  const [soil,field,road,water,tree,leaf,stone,tile]=pigments[palette].split(' ').map(h=>'#'+h);
  return {soil,field,road,water,tree,leaf,stone,tile};
}

const TAU=Math.PI*2;
export function paint(plan,scale=48, flat=true){
  const canvas=document.createElement('canvas');
  canvas.width=WIDTH*scale;canvas.height=DEPTH*scale;
  const g=canvas.getContext('2d'), c=colors(plan.palette),rand=dice(467+plan.index);
  const scar=['city','ash'].includes(plan.palette),sand=plan.palette==='sand',snow=plan.palette==='snow';
  g.scale(scale,scale);g.lineCap='round';g.lineJoin='round';
  function path(points){
    g.beginPath();for(const [x,z] of points)g.lineTo(x,z);
  }
  function line(points,width,color,dash=[]){
    path(points);g.strokeStyle=color;g.lineWidth=width;g.setLineDash(dash);g.stroke();g.setLineDash([]);
  }
  function dot(x,z,w,d,color,a=0){
    g.fillStyle=color;g.beginPath();g.ellipse(x,z,w,d,a,0,TAU);g.fill();
  }
  function box(x,z,w,d,color){
    g.fillStyle=color;g.fillRect(x-w*.5,z-d*.5,w,d);
  }
  box(13,7,26,14,c.soil);
  const parcels=['green','wheat','river','earth','olive','snow'].includes(plan.palette);
  if(parcels){
    g.save();g.translate(13,7);g.rotate(plan.id==='normandy'?0:rand()*.34-.17);
    for(let x=-17;x<17;){
      const w=1.25+rand()*3.9;
      for(let z=-11;z<12;){
        const d=1+rand()*3;
        box(x+w/2,z+d/2,w-.045,d-.045,[c.field+'88',c.field+'47','#edd2973a','#543a1e15','#34412d22'][rand()*5|0]);
        if(rand()<.63){
          for(let a=.07;a<d;a+=.116)line([[x+.06,z+a],[x+w-.06,z+a]],.033,'#34280b17');
        }
        z+=d;
      }
      x+=w;
    }
    g.restore();
  }
  for(let i=0;i<940;i++){
    const x=rand()*WIDTH,z=rand()*DEPTH,r=rand()**2*1.5+.06;
    dot(x,z,r,r*(sand?.12:.53),i%2?'#2b21120c':'#fbdfae14',sand?-.17:rand()*TAU);
  }
  // Relief: light from the north-west, warm bare tops, cool shaded flanks and the shadow a height
  // throws on the ground behind it. Drawn coarsely and stretched, so that it stays soft.
  if(plan.hills.length){
    const res=scale<12?6:12,w=WIDTH*res,h=DEPTH*res,sheet=document.createElement('canvas');
    sheet.width=w;sheet.height=h;
    const s=sheet.getContext('2d'),im=s.createImageData(w,h),px=im.data;
    const Y=new Float32Array((w+2)*(h+2)),W2=w+2;
    for(let b=0;b<h+2;b++)for(let a=0;a<W2;a++)Y[b*W2+a]=elevation(plan,(a-.5)/res,(b-.5)/res);
    for(let b=0,p=0;b<h;b++)for(let a=0;a<w;a++,p+=4){
      const q=(b+1)*W2+a+1,y=Y[q],gx=(Y[q+1]-Y[q-1])*res/2,gz=(Y[q+W2]-Y[q-W2])*res/2;
      let shade=(gx*.74+gz*.56)*.62;                       // > 0: turned to the light
      let cast=0;
      for(let n=1;n<14;n++){
        const u=a+1-n*res*.14,v=b+1-n*res*.1;if(u<0||v<0)break;
        cast=Math.max(cast,Y[(v|0)*W2+(u|0)]-y-n*.115);
      }
      shade-=Math.min(.34,cast*.9);
      if(!y&&shade>-.01)continue;
      const top=Math.min(1,Math.max(0,(y-.7)/1.1)),light=shade>0;
      const k=Math.min(.62,Math.abs(shade)*(light?.78:1.05));
      px[p]=light?255:18;px[p+1]=light?236:25;px[p+2]=light?188:34;
      px[p+3]=255*Math.min(.7,k+(light?top*.13:0));
    }
    s.putImageData(im,0,0);
    g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
    g.drawImage(sheet,0,0,WIDTH,DEPTH);
    // March level crossings. A shared isoline runs continuously over joined hills.
    const stepX=.105,cols=Math.ceil(WIDTH/stepX)+1;
    let prev=new Float32Array(cols),row=new Float32Array(cols);
    const sample=(a,z)=>{for(let i=0;i<cols;i++)a[i]=elevation(plan,i*stepX,z);};
    sample(prev,0);g.beginPath();
    for(let z=stepX;z<DEPTH+stepX;z+=stepX){
      sample(row,z);
      for(let i=1;i<cols;i++){
        const a=prev[i-1],b=prev[i],d=row[i-1],e=row[i],top=Math.max(a,b,d,e);
        if(top<.15)continue;
        for(let h=Math.floor(Math.min(a,b,d,e)/.15+1)*.15;h<=top;h+=.15){
          let n=0;
          const point=(u,v)=>{const x=(i-1+u)*stepX,y=z+(v-1)*stepX;if(n++%2)g.lineTo(x,y);else g.moveTo(x,y);};
          if((a<h)!==(b<h))point((h-a)/(b-a),0);
          if((b<h)!==(e<h))point(1,(h-b)/(e-b));
          if((d<h)!==(e<h))point((h-d)/(e-d),1);
          if((a<h)!==(d<h))point(0,(h-a)/(d-a));
        }
      }
      [prev,row]=[row,prev];
    }
    g.lineWidth=.022;g.strokeStyle=flat?'#4d351d70':'#45381b42';g.stroke();
  }
  for(const {kind,points,width:w} of plan.ways){
    if(kind==='court'){
      const [[x,z],[,v]]=points,mid=(z+v)/2;
      box(x,mid,w,z-v,'#ac7354');g.strokeStyle='#e0c7a1';g.lineWidth=.045;
      g.strokeRect(x-w*.47,v+.08,w*.94,z-v-.16);
      line([[x,v],[x,z]],.06,'#513421');line([[x-.95,mid],[x+.95,mid]],.03,'#f2e1bb');
    }else if(kind==='strip'){
      g.lineCap='butt';line(points,w+.16,'#2f2a2455');line(points,w,'#8a8479');line(points,w*.9,'#989184');
      line(points,w*.88,'#6f695f26',[.05,.3]);line(points,.045,'#efe7d2a0',[.36,.3]);g.lineCap='round';
    }else if(kind==='rail'){
      line(points,w+.12,'#41301f4c');
      g.lineCap='butt';
      line(points,w+.04,'#503a28',[.063,.103]);
      line(points,w*.63,'#48382e');line(points,w*.48,'#aa9b78');
      line(points,w*.42,'#786957');line(points,w*.35,'#806c5e',[.067,.099]);
      g.lineCap='round';
    }else{
      line(points,w+.19,'#44341d40');line(points,w+.035,c.road);
      line(points,w*.7,'#82563845');line(points,w*.48,c.road);
      line(points,.034,'#ffedbe6e',[.4,.41]);
    }
  }
  for(const {points,width:w} of plan.rivers){
    line(points,w+.31,'#65552c4f');line(points,w+.19,'#433b2d7a'); line(points,w+.08,'#d5c597');
    line(points,w,c.water);line(points,w*.87,'#183f502c');line(points,w*.58,'#133b4d1f');
    g.save();g.lineWidth=w;g.strokeStyle='#c5edf216';g.setLineDash([.016,.16]);path(points);g.stroke();g.restore();
    for(let i=1;i<points.length;i++){
      const [ax,az]=points[i-1],[bx,bz]=points[i],dx=bx-ax,dz=bz-az,l=Math.hypot(dx,dz);
      for(const side of [-1,1])for(let n=0;n<l*7;n++){
        const t=rand(),q=(w*.5+.035+rand()*.055)*side/l;
        const x=ax+dx*t-dz*q,z=az+dz*t+dx*q;
        dot(x,z,.12+rand()*.16,.03+rand()*.07,n%2?'#5c623357':'#77613850',Math.atan2(dz,dx));
        dot(x,z,.055,.043,n%3?'#d9c48b85':'#3d473fc4');
      }
      for(let n=0;n<w*l*8;n++){
        const t=rand(),q=(rand()-.5)*w*.96/l,x=ax+dx*t-dz*q,z=az+dz*t+dx*q;
        line([[x,z],[x+.04+rand()*.26,z-.016]],.015+rand()*.018,'#e5f6e74f');
      }
    }
  }
  for(const {x,z,w,d} of plan.fords){
    // Shallows: the bed shows through, stones, tracks down to both banks.
    g.save();g.translate(x,z);
    const along=w>d,l=Math.max(w,d),b=Math.min(w,d);if(!along)g.rotate(Math.PI/2);
    for(let i=0;i<26;i++)dot((rand()-.5)*l*.92,(rand()-.5)*b*.86,.2+rand()*.34,.1+rand()*.16,snow?'#e4edf02e':'#d9c69434',rand()-.5);
    for(let i=0;i<l*b*17;i++){
      const u=(rand()-.5)*l*.94,v=(rand()-.5)*b*.9,r=.03+rand()*.062;
      dot(u+.03,v+.035,r,r*.8,'#1a2f3570');dot(u,v,r,r*.78,i%3?c.stone:'#8b8a7c');
    }
    line([[-l*.5,-b*.16],[l*.5,-b*.16]],.055,'#4b3b2650',[.16,.11]);
    line([[-l*.5,b*.16],[l*.5,b*.16]],.055,'#4b3b2650',[.16,.11]);
    g.restore();
  }
  for(const {x,z,w,d} of plan.brush){
    // Undergrowth, seen on both the printed map and the ground under the 3D tufts.
    const dry=sand||plan.palette==='wheat'||scar;
    dot(x,z,w*.5,d*.5,(dry?'#6d6a35':c.tree)+'66');dot(x,z,w*.42,d*.41,(dry?'#7f7a3c':c.leaf)+'55');
    for(let i=0;i<w*d*24;i++){
      const a=rand()*TAU,r=Math.sqrt(rand())*.49,u=x+Math.cos(a)*r*w,v=z+Math.sin(a)*r*d,l=.07+rand()*.1;
      line([[u,v],[u+(rand()-.5)*.09,v-l]],.026,[c.tree,c.leaf,dry?'#c8b568':'#a9b56a',snow?'#eef2ef':'#4d5c34'][rand()*4|0]+'d8');
    }
  }
  for(const {x,z,w,d} of plan.bridges){
    g.save();g.translate(x,z);if(d>w)g.rotate(Math.PI/2);
    const l=Math.max(w,d),b=Math.min(w,d);
    box(.09,.15,l,b,'#11191375');box(0,0,l,b,'#493e2d');box(0,0,l,b-.15,'#b2946b');
    if(plan.id==='arnhem'){
      box(0,0,l,b-.17,'#877d6b');
      for(const sign of [-1,1])line([[-l/2,sign*(b/2-.125)],[l/2,sign*(b/2-.125)]],.09,'#b6a285');
      if(z<5){
        g.lineCap='butt';
        line([[-l/2,0],[l/2,0]],.73,'#423229',[.09,.081]);g.lineCap='round';
        for(const s of [-1,1])line([[-l/2,s*.18],[l/2,s*.18]],.061,'#c5b295');
      }else {
        for(const s of [-1,1])line([[-l/2,s*.38],[l/2,s*.38]],.12,'#40332728');
        line([[-l/2,0],[l/2,0]],.052,'#fae7ab',[.23,.19]);
      }
    }else{
      for(let a=-l/2;a<l/2;a+=.14)line([[a,-b*.44],[a,b*.44]],.02,'#59443277');
      line([[-l*.5,0],[l*.5,0]],.045,'#f5df9b',[.2,.25]);
    }
    g.restore();
  }
  for(const p of plan.cuts){
    const q=1/plan.zoom;
    line(p,.68*q,'#40281350');line(p,.55*q,'#c2a16c');line(p,.43*q,'#513a26');
    line(p,.39*q,'#231d16aa',[.08,.14]);line(p,.24*q,'#302519');
  }
  for(const {kind,x,z,w,d,h} of plan.blocks){
    const forest=kind==='wood'||kind==='hedge', rock=kind==='rock', rubble=kind==='ruin';
    const x0=x-w/2,z0=z-d/2;
    if(!flat && (forest||rock)){
      for(let i=0;i<Math.max(3,w*d*6);i++){
        const a=x0+w*rand(),b=z0+d*rand();
        dot(a+h*.22,b+h*.17,.45,.31,'#13201239',.64);
      }
    }else{
      box(x+.34*h,z+.28*h,w+.09,d+.08,'#271b1355');
      box(x+.16*h,z+.14*h,w+.13,d+.15,'#181b1154');
    }
    if(forest||rock||rubble){
      if(flat||rubble)box(x,z,w,d,forest?c.tree:rock?'#806e55':'#685547');
      for(let i=0;i<w*d*(flat?13:7);i++){
        const u=x0+w*rand(),v=z0+d*rand(),r=.085+.18*rand();
        const clr=forest ? [c.tree,c.leaf,snow?'#cdd5ce':'#81934e','#38523a'] : [c.stone,c.tile,'#937d68','#76604f'];
        if(!forest){box(u,v,r*.86,r*1.28,clr[rand()*4|0]);continue;}
        dot(u+.071,v+.12,r,r*.85,'#1b241da4');
        dot(u,v,r,r*.9,clr[rand()*4|0]);dot(u-.045,v-.06,r*.64,r*.48,'#fbefb234');
      }
      if(!rubble)continue;
    }
    if(!flat)continue;
    box(x,z,w,d,'#433525');box(x,z-.04,w-.08,d-.08,c.stone);
    if(rubble){
      box(x,z,w-.26,d-.26,'#6f5f51');box(x+w*.44,z+.1,.26,.37,c.soil);
      for(let i=0;i<20;i++)box(x0+w*rand(),z0+d*rand(),.11,.14,c.stone);
    }else if(['wall','bunker'].includes(kind)){
      box(x,z,w-.15,d-.15,'#786d59');box(x,z,d>w?w*.7:w*.5,.1,'#362d22');
    }else{
      box(x,z-.05,w-.1,d-.1,c.tile);box(x,z+d*.22,w-.11,d*.46,'#281f1966');
      line([[x0,z],[x0+w,z]],.054,'#ebd7aa9a');
      if(kind==='factory'){
        for(let i=.2;i<w;i+=.47)box(x0+i,z,.13,d*.75,'#ccbda070');
        dot(x0+.24,z0+.25,.2,.2,'#3e322b');
      }
      if(kind==='hall'||kind==='abbey')box(x,z,w*.42,d*.55,c.stone);
    }
  }
  const flecks=scale<12?2200:flat?9600:23200;
  for(let i=0;i<flecks;i++){
    const x=rand()*WIDTH,z=rand()*DEPTH,k=rand()**3*(flat?.076:.045)+.01;
    box(x,z,k*1.5,k,i%2?'#30241422':'#ffe8bb41');
  }
  if(scar||sand)for(let i=0;i<(scar?100:42);i++){
    const x=rand()*WIDTH,z=rand()*DEPTH,r=.04+rand()**2*.21;
    if(plan.id==='berlin' && Math.abs(x-7.6)<1.3 || plan.id==='stalingrad'&&z>11.6 || sand&&z<1.4)continue;
    dot(x,z,r,r*.9,'#32231555');dot(x-.04,z-.03,r*.8,r*.7,'#201e1442');
    dot(x+.04,z+r*.6,r*.48,.022,'#f5ce8a8e');
  }
  if(flat){
    // Survey grid at 2 unit intervals, only on the paper / squad views.
    for(let x=1;x<26;x+=2)line([[x,0],[x,14]],.017,'#201a1333');
    for(let z=1;z<14;z+=2)line([[0,z],[26,z]],.017,'#201a1333');
    for(let x=1;x<26;x+=2)for(let z=1;z<14;z+=2){
      line([[x-.085,z],[x+.085,z]],.023,'#fff1bf88');
      line([[x,z-.085],[x,z+.085]],.023,'#fff1bf88');
    }
  }
  return canvas;
}
