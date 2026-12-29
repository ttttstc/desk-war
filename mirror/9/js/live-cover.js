// Compare real camera frames in table coordinates. The camera image is never
// sent to another player. Only stable footprints in navigation cells leave here.
import { poseOf } from './lock.js';

const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const DELAY=240, LIMIT=24;

export class LiveCover {
  constructor(surface,tank,map){
    this.surface=surface;
    const cell=this.cell=tank*.2;
    const {nx,nz,cell:s,origin,height,mask,toWorld:M}=surface;
    this.cols=Math.ceil(nx*s/cell);this.rows=Math.ceil(nz*s/cell);
    // Limit the cost on very large scans, retaining alignment to the nav grid.
    const step=this.step=Math.max(1,Math.ceil(Math.max(this.cols,this.rows)/112));
    const w=this.w=Math.ceil(this.cols/step),h=this.h=Math.ceil(this.rows/step),n=w*h;
    this.xyz=new Float32Array(3*n);
    this.good=new Uint8Array(n);
    this.confidence=new Int8Array(n);
    this.active=new Uint8Array(n);
    this.ref=new Float32Array(n).fill(-1);this.learn=new Uint8Array(n);
    this.val=new Int16Array(n);this.delta=new Uint8Array(n);
    this.hist=new Int32Array(511);
    this.last=-Infinity;this.sent='[]';
    for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++){
      const ox=(i+.5)*step*cell,oz=(j+.5)*step*cell;
      const a=Math.floor(ox/s),b=Math.floor(oz/s),p=b*nx+a;
      if(a<1||b<1||a>=nx-1||b>=nz-1||!mask[p]||height[p]>tank*.14)continue;
      // Avoid the jagged silhouettes of permanent obstacles.
      if([p-1,p+1,p-nx,p+nx].some(t=>!mask[t]||height[t]>tank*.24))continue;
      const x=origin[0]+ox-s*.5,z=origin[1]+oz-s*.5;
      for(let u=0;u<3;u++)this.xyz[3*k+u]=M[u]*x+M[4+u]*height[p]+M[8+u]*z+M[12+u];
      this.good[k]=1;
    }
    // Use multiple views from the completed scan, excluding samples with
    // inconsistent projections. Unseen areas will be learnt as they enter view.
    if(map?.pictures?.length){
      const refs=[],len=map.pictures.length, count=Math.min(5,len);
      for(let i=0;i<count;i++){
        const t=len-1-Math.round(i*(len-1)/Math.max(1,count-1)),v=map.views[t];
        this.project(poseOf(v.p,v.q),map.K,map.pictures[t]);
        refs.push(this.val.slice());
      }
      const values=[];
      for(let p=0;p<n;p++){
        values.length=0;
        for(const f of refs)if(f[p]>=0)values.push(f[p]);
        if(values.length<2)continue;
        values.sort((a,b)=>a-b);
        const mid=values[values.length>>1];
        if(values.filter(x=>Math.abs(x-mid)<26).length>=2){this.ref[p]=mid;this.learn[p]=3;}
      }
    }
  }
  project(C,K,{g,w,h}){
    const R=C.R,X=this.xyz,V=this.val;
    for(let i=0;i<V.length;i++){
      V[i]=-1;
      if(!this.good[i])continue;
      const x=X[i*3]-C.p[0],y=X[i*3+1]-C.p[1],z=X[i*3+2]-C.p[2];
      const d=-(R[2]*x+R[5]*y+R[8]*z);
      if(d<1e-3||-y/d<.22)continue;
      const a=Math.round(K[0]*(R[0]*x+R[3]*y+R[6]*z)/d+K[2]);
      const b=Math.round(K[3]-K[1]*(R[1]*x+R[4]*y+R[7]*z)/d);
      if(a<3||a>=w-3||b<3||b>=h-3)continue;
      const p=b*w+a;
      V[i]=(g[p]*4+g[p-2]+g[p+2]+g[p-2*w]+g[p+2*w]+4)>>3;
    }
  }
  observe(pic,tracking,time,send){
    if(time-this.last<DELAY||tracking.on<12||tracking.px>3.1)return;
    this.last=time;
    this.project(tracking.C,pic.K,pic.L[0]);
    const packet=this.compare();
    if(packet===null)return;
    const key=JSON.stringify(packet);
    // An identical packet is retried if a peer was still catching up.
    if(key!==this.sent && !(time-this.lastChange<920) && send(packet)){
      this.sent=key;this.lastChange=time;
    }
  }
  compare(){
    const {val,ref,hist,learn,delta,confidence,active,w,h}=this;
    let count=0;
    hist.fill(0);delta.fill(0);
    for(let p=0;p<val.length;p++)if(val[p]>=0&&learn[p]>=3){
      hist[clamp(Math.round(val[p]-ref[p]),-255,255)+255]++;count++;
    }
    let offset=0;
    if(count>0){
      let left=Math.ceil(count/2),i=0;
      for(;i<511&&left>hist[i];i++)left-=hist[i];
      offset=i-255;
      if(Math.abs(offset)>68)return null;
    }
    let changed=0;
    for(let p=0;p<val.length;p++){
      if(val[p]<0)continue;
      const value=val[p]-offset;
      if(learn[p]<3){
        if(learn[p]&&Math.abs(ref[p]-value)>24)learn[p]=0;
        ref[p]=learn[p]?(ref[p]*learn[p]+value)/(learn[p]+1):value;learn[p]++;
      }else if(Math.abs(value-ref[p])>(active[p]?25:37)){
        delta[p]=1;changed++;
      }
    }
    // Reject global lighting changes, loss of tracking and a hand over the lens.
    if(count<80||changed>count*.27)return null;
    for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){
      const p=j*w+i;
      if(val[p]<0||learn[p]<3)continue;
      let neighbors=0;
      for(let y=-w;y<=w;y+=w)neighbors+=delta[p+y-1]+delta[p+y]+delta[p+y+1];
      const solid=delta[p]&&neighbors>=4||neighbors>=7;
      confidence[p]=clamp(confidence[p]+(solid?1:-1),0,4);
      if(confidence[p]>=3)active[p]=1;
      else if(!confidence[p])active[p]=0;
    }
    return this.footprints();
  }
  footprints(){
    const {active,w,step,cols,rows}=this, seen=new Uint8Array(active.length),rects=[];
    for(let start=0;start<active.length;start++){
      if(!active[start]||seen[start])continue;
      const queue=[start];seen[start]=1;
      let a=w,b=this.h,c=0,d=0;
      for(let i=0;i<queue.length;i++){
        const p=queue[i],x=p%w,y=(p-x)/w;
        a=Math.min(a,x);c=Math.max(c,x);b=Math.min(b,y);d=Math.max(d,y);
        for(const k of [p-1,p+1,p-w,p+w])if(active[k]&&!seen[k]){seen[k]=1;queue.push(k);}
      }
      if(queue.length<9||c===a||b===d||queue.length>(w*this.h*.2))continue;
      // A single view gives an approximate height. Use a conservative bound
      // from the smaller dimension and slice non-rectangular footprints.
      const height=clamp(Math.round(Math.min(c-a+1,d-b+1)*step*9),48,155);
      const band=Math.max(1,Math.ceil((d-b+1)/4));
      let last;
      for(let y=b;y<=d;y+=band){
        const bottom=Math.min(d+1,y+band);
        let left=c,right=a;
        for(const p of queue){
          const j=(p/w)|0;if(j<y||j>=bottom)continue;
          const i=p%w;left=Math.min(left,i);right=Math.max(right,i);
        }
        const x=left*step, x1=Math.min(cols,(right+1)*step), z1=Math.min(rows,bottom*step);
        if(last&&last[0]===x&&last[2]===x1)last[3]=z1;
        else {last=[x,y*step,x1,z1,height];rects.push(last);}
        if(rects.length===LIMIT)return rects;
      }
    }
    return rects;
  }
}
