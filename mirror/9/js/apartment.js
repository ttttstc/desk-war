import * as T from 'three';
import {sheet,drape} from './furnishings.js';

// Open the room along the viewer's side, retaining parallax inside and
// behind the windows. In first person all four walls meet the ceiling.
export function apartment({outside,floor,width,depth,back,wall,at,mesh,box,ball,cyl,disc,bend,potted,shadow,rand}) {
  const pi=Math.PI,ivory=0xede5d9,ink=0x373735,brass=0xbc8d59;
  const sideEdge=width*.5+6,front=depth*.5+6;

  wall(0,-1,78,0,()=>{
    // Two high-resolution photographic horizon strips wrap around an arc,
    // beyond the physical window, its glass, ledges and railing.
    const range=outside?2.52:3.01;
    const view=sheet(40,1,(u,v)=>{
      const a=(u-.5)*range;
      return [Math.sin(a)*84,(.523-v)*109,78-Math.cos(a)*84];
    });
    const level=outside?1.41:1.85;
    mesh(view,0,0,0,new T.Color(level,level*.984,level*.917),'view');
    box(0,-39.84,33,195,.14,84,0x797c6a,0,'plaster');
    // Neighbouring slab edges below the useful view. Backs of parapets
    // occlude the bottom seam when diving towards the window.
    for(let i=-2;i<=2;i++) {
      const x=i*28+2,h=floor-12-rand()*10;
      box(x,h-9,29,26.9,18,22,0x948e7c,0,'plaster');
      box(x,h+.65,39.6,27,1.27,.43,0xa09d92);
      box(x-5.5,h+2.6,25.6,10,5.2,8.6,0x9aa198);
      for(let k=0;k<5;k++)box(x+6,h+.39,23+k*2.43,6.7,.46,2.21,0x455459);
    }
  });
  wall(0,-1,-back,0,()=>{
    const c=outside?0x343f3f:0x514a43;
    if(outside) {
      box(0,floor+.91,0,75,1.79,1.17,ivory,.09,'plaster');
      for(const y of [floor+1.76,floor+2.33,-1.16]){
        box(0,y,0,74,.22,.42,c,.063,'metal');
      }
      box(0,-.872,0,74,.445,.822,0x62584e,.121,'walnut');
      for(let i=-20;i<=20;i++) {
        const wide=i%5===0;
        box(i*1.72,floor+6.85,0,wide?.362:.133,10.09,wide?.51:.17,c);
        if(wide)box(i*1.72,floor+2.05,0,.658,.53,.81,0x514d42,.043,'metal');
      }
      for(let i=-3;i<=3;i++)box(i*9.5,15.5,2,.245,1.28,5.68,c,0,'walnut');
    }else{
      // Deep reveals, sliding window frames, threshold and latch.
      box(0,floor+.916,0,71,1.82,1.21,ivory,0,'plaster');
      box(0,floor+2.04,0,71,.47,2.14,0xb19576,.103,'walnut');
      for(let i=-3;i<=3;i++){
        const x=i*9.6+.6;
        box(x,2,0,.406,26.7,.86,c,.075,'metal');
        box(x+.31,2,-.266,.102,26.8,.48,ink);
        box(x-.296,2,-.192,.106,26.81,.5,0x998e7c);
        if(i===-1||i===1)box(x+.21,-1.2,.619,.286,2.15,.364,0x786757,.119,'metal');
      }
      for(const y of [floor+2.37,7.79,14.78])box(0,y,0,70,.55,.99,c,.041,'metal');
      for(const side of [-1,1]){
        box(31.2*side,1.22,1.08,5,29.8,1.01,ivory,0,'plaster');
        drape(mesh,bend,25.06*side,14.91,1.81,11.9,27.68,side,0xf4ead3);
        drape(mesh,bend,29.45*side,15.07,2.99,7.63,27.91,side,0x847869);
      }
    }
  });
  wall(0,0,15.64,0,()=>{
    box(0,15.92,0,76,.44,46,outside?0xd2c0a5:0xe4dccc,0,'plaster');
    for(const s of [-1,1]){
      box(s*27.52,15.208,0,11.25,1.24,45,ivory,0,'plaster');
      for(const z of [-14,0,14]){
        cyl(s*24.64,14.51,z,.782,.17,0x635543,'metal');
        cyl(s*24.64,14.407,z,.69,.043,new T.Color(1.06,.881,.68),'light');
      }
    }
    if(!outside) {
      box(0,15.134,2,.31,.265,29,ink,.125);
      for(const z of [-10,-3,5,10]){
        cyl(0,14.917,z,.15,.59,ink,'metal');
        cyl(0,14.268,z,.457,1.27,ink,'metal');
        cyl(0,13.609,z,.384,.08,new T.Color(1.1,.794,.458),'light');
      }
    }
  });
  for(const s of [-1,1])wall(s,0,sideEdge,s*pi/2,()=>{
    box(0,1,0,46.6,30,.71,outside?0xb9ab93:0xe4dfd7,0,'plaster');
    box(0,floor+.61,-.47,46.7,1.21,.43,0xa28c73,0,'walnut');
    if(!outside && s===1) {
      // Recessed panel, television, sound bar, fluted walnut cabinet.
      for(let i=0;i<36;i++)box(-14.6+i*.838,1,-.514,.741,28.4,.47,i%2?0x815638:0x765033,.049,'walnut');
      box(0,-.51,-.88,20.12,11.48,.56,0x1e1e1f,.154);
      box(0,-.51,-1.215,19.81,11.12,.137,0x20272e,.05,'glass');
      box(0,floor+2.35,-2.46,27.47,3.49,4.89,0x775335,.11,'oak');
      box(0,floor+4.28,-2.49,27.74,.38,5,0xd5cdba,.079,'quartz');
      for(let k=-1;k<2;k++){
        box(k*9.06,floor+2.3,-4.96,8.95,3.08,.21,0xc4b9a4,.052);
        box(k*9.06,floor+3.2,-5.13,2.68,.156,.133,brass,.05,'brass');
      }
      box(0,floor+4.888,-3.039,13.58,.817,1.21,0x302f31,.25,'linen');
      potted(10.61,floor+4.47,-2.64,1.196,.79,'fern');
    } else if(!outside){
      // Small shelf, ceramics and a circular mirror set between wall panels.
      box(0,-5.86,-2.12,22,.47,3.69,0x846248,.085,'walnut');
      for(const [r,z,m,c] of [[6.39,-.64,'brass',brass],[6.204,-.93,'mirror',0x536764]]){
        const t=cyl(2,1.64,z,r,.344,c,m,r,60); t.rotation.x=pi/2;
      }
      potted(-7.34,-5.621,-2.46,1.394,.88,'fern');
      for(const [x,r,h] of [[7,1.27,3.71],[9,.916,2.9]]){
        ball(x,-5.24+h*.241,-2.37,r,h*.416,r,0xd5c4a9,'gloss');
        cyl(x,-5.67+h*.74,-2.37,r*.31,h*.467,0xc8b79b,'gloss',r*.61);
        cyl(x,-5.668+h*.98,-2.37,r*.224,.06,0x554736);
      }
    } else {
      for(let i=-3;i<=3;i++)box(i*1.33,.76,-.584,.76,27.51,.64,0x8d603e,.079,'walnut');
      for(let i=0;i<3;i++){
        box(0,-7.4+i*6.7,-2.2,10,.39,3.11,0xa47750,.07,'oak');
        potted(i%2?2.54:-2.54,-7.199+i*6.7,-2.2,1.13,.877,i===1?'bloom':'fern');
      }
    }
  });
  wall(0,1,front,0,()=>{
    if(outside){
      box(0,1,1,78,30,.51,0x312d27);
      for(let i=-3;i<=3;i++){
        box(i*10.303,1,.351,10.14,28,.29,0xb9cfd2,0,'glass');
        box(i*10.303+5.027,1,0,.357,28.61,.483,0x303637,.037,'metal');
        box(i*10.303+4.72,-2.7,-.346,.2,2.94,.337,0x413932,.062,'metal');
      }
      for(const y of [-12.78,7.095,14.28]) box(0,y,0,75,.317,.684,0x353631);
    }else{
      // Open shelving, a doorway and a warm kitchen beyond the sitting area.
      box(10.5,1,.26,47,30,.57,0xe5dccb,0,'plaster');
      box(-30,1,.26,10,30,.57,0xd8cfc0,0,'plaster');
      box(-19,12,0,12,7,.56,ivory);
      box(-19,floor-1.02,.8,16,2.02,3,0x9c8263);
      for(const i of [-1,1])box(-19+6.31*i,-2,1,.62,23,2.5,0x796049,0,'walnut');
      box(-19,-1,1.8,16,29,1.27,0x584b3c,0,'plaster');
      for(const x of [-24.86,-13.11])box(x,-1.92,.06,.43,22.91,1.36,0x825c42,0,'walnut');
      box(10,1,-.36,28,28,.63,0x694631,0,'walnut');
      for(let i=0;i<5;i++){
        const y=floor+2.9+i*5.587;
        box(10,y,-2.398,28,.39,3.54,0x987452,.06,'walnut');
        for(let j=0;j<5;j++)box(-3.81+j*6.94,y+2.83,-2.247,.27,5.48,3.26,0x866142,0,'walnut');
        for(let j=0;j<4;j++){
          if((i+j*2)%3===1)continue;
          for(let n=0;n<6;n++) {
            const h=2.747+rand()*1.388;
            box(-3.139+j*6.94+n*.676,y+.209+h/2,-2.325,.568,h,2.338,[0x917352,0xc7b89d,0x39504b,0x594b48,0xcaa878][Math.floor(rand()*5)]);
          }
        }
      }
    }
  });
  // Reading light beside the sofa. Keep the shade outside the flight area.
  if(!outside){
    const x=-30.68,z=-3.24;
    shadow(x,floor,z,6);
    cyl(x,floor+.231,z,2.09,.451,0x28251f,'metal');
    cyl(x,-4.27,z,.115,17.39,brass,'brass');
    cyl(x,4.96,z,.358,1.63,0x2a241d,'metal');
    const shade=new T.CylinderGeometry(2.01,3.24,4.378,48,2,true);
    mesh(shade,x,4.57,z,0xe4caa2,'textile');
    disc(x,2.39,z,3.231,.049,brass,'brass');
    disc(x,6.74,z,2.016,.048,brass,'brass');
    ball(x,4.9,z,.627,.884,.627,new T.Color(2.108,1.424,.773),'light');
  }
}
