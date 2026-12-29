// Outside the playable area: oiled walnut, brass inlay and an engraved
// compass. Generated only once per board. No texture transfers or font images.
import {dice, WIDTH, DEPTH} from './campaigns.js';

export function tableTop(plan) {
  const c=document.createElement('canvas'), g=c.getContext('2d'), random=dice(341);
  const size=40,w=48,h=30;
  c.width=w*size;c.height=h*size;
  const grain=g.createImageData(c.width,c.height),pixels=grain.data;
  const ripple=Array.from({length:c.height+1},()=>random());
  for(let z=0,i=0;z<c.height;z++)for(let x=0;x<c.width;x++,i+=4){
    const t=z+.94*Math.sin(.024*x+.07*z)+2.8*Math.sin(.009*x+.037*z)+.0007*x;
    const p=Math.max(0,Math.min(c.height-1,t|0)),v=t-Math.floor(t);
    const line=ripple[p]*(1-v)+ripple[p+1]*v;
    const k=1+Math.sin(.17*t)*.031+Math.sin(.029*t)*.029+Math.sin(.41*t)*.038
      +(line-.5)*.203+(random()-.5)*.058;
    const d=Math.hypot((x/c.width-.48)*1.18,(z/c.height-.46)*1.25);
    const shade=k*Math.max(.25,1.28-d*1.5);
    pixels[i]=65*shade+8;pixels[i+1]=45*shade+10;pixels[i+2]=31*shade+10;pixels[i+3]=255;
  }
  g.putImageData(grain,0,0);
  g.translate(c.width/2,c.height/2);
  g.scale(size,size);
  // A broad cast shadow rolls off into the grain.
  for(let j=0;j<=35;j++){
    g.fillStyle='#100d0b0c';
    const a=j*.041;
    g.fillRect(-WIDTH/2+.04-a,-DEPTH/2-.095-a,WIDTH+.45+2*a,DEPTH+.62+2*a);
  }
  g.strokeStyle='#d2b57570';
  for(const b of [.87,.95]){
    g.lineWidth=b<.9?.04:.022;
    g.strokeRect(-WIDTH/2-b,-DEPTH/2-b,WIDTH+2*b,DEPTH+2*b);
  }
  g.fillStyle='#dec589bb';g.lineWidth=.03;g.textAlign='center';g.textBaseline='middle';
  g.font='bold .32px Georgia,serif';
  for(const side of [-1,1]){
    for(let i=0;i<7;i++)g.fillText(String.fromCharCode(65+i),(i-3)*WIDTH/7,side*7.61);
    for(let i=1;i<=5;i++)g.fillText('0'+i,side*13.64,(i-3)*DEPTH/5);
  }
  // The compass remains on the table as the camera rotates.
  g.save();g.translate(-15.65,-4.5);g.rotate(-.065);g.lineWidth=.036;
  for(const radius of [.68,1.18,1.28]){
    g.beginPath();g.arc(0,0,radius,0,2*Math.PI);g.stroke();
  }
  for(let j=0;j<32;j++){
    g.beginPath();g.moveTo(0,1.18);g.lineTo(0,j%4===0?.94:1.1);g.stroke();g.rotate(Math.PI/16);
  }
  for(let j=0;j<8;j++){
    const r=j%2?.84:1.44;
    g.beginPath();g.moveTo(0,0);g.lineTo(-.15,-.16);g.lineTo(0,-r);
    g.fill();g.lineTo(.15,-.16);g.closePath();g.stroke();g.rotate(Math.PI/4);
  }
  g.fillText('N',0,-1.66);g.restore();
  // Mark the board on the right, away from the deployment areas.
  g.save();g.translate(15.25,0);g.rotate(Math.PI/2);
  g.font='bold .55px "Desk Sans",sans-serif';
  g.fillStyle='#dfc28da6';g.fillText(plan.title+'  ·  '+plan.year,0,0);
  g.restore();
  return {canvas:c,w,h};
}
