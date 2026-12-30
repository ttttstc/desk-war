// Two locations at two scales. The overhead patrol uses a static floor pass,
// while ships see the dynamic water and have matching nav-grid obstacles.
import * as T from 'three';

export function exterior({id,A,wall,at,mesh,box,cyl,ball,disc,bend,potted,rand,wet,floating}) {
  const pi=Math.PI, steel=0xd9dcd9, blue=0x0c6191, white=0xf8f6df, iron=0x27383f;
  const y=wet?0:-13;
  const pool=id==='pool'||id==='poolair';
  const sceneWall=(sign,z,draw)=>wall(0,sign,z,sign<0?0:pi,draw);
  function leaf(w,d,h,color) {
    const p=[],indices=[];
    for(let i=0;i<=16;i++){
      const a=i/16,x=w*(a-.52),f=Math.sin(pi*a),z=d*.5*f**.89;
      const q=h*(.17+a**4*.62-.31*f);
      p.push(x,q+f*h*.42,-z,x,q,0,x,q+f*h*.53,z);
      if(!i)continue;
      for(const j of [3*i-3,3*i-2])indices.push(j,j+1,j+3,j+1,j+4,j+3);
      if(i%3===0)for(const s of [-1,1])bend([[x-.12*w,q+.06,0],[x,q+.04+h*f*.39,s*z*.89]],.012,0xb38335,'satin',4);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(indices);g.computeVertexNormals();
    mesh(g,0,.07,0,color,'leaf');
    bend([[-w*.62,h*.34,0],[-w*.32,.038,0],[0,.018,0],[w*.31,h*.32,0],[w*.48,h*.93,0]],.028,0x95572a,'satin',5);
  }
  function ring(r) {
    disc(0,r*.21,0,r*.73,r*.27,0xe3481d,'gloss',40);
    for(let i=0;i<4;i++)mesh(new T.TorusGeometry(r*.73,r*.276,9,6,.48),0,r*.21,0,white,'gloss',pi*i/2,0,pi/2);
  }
  for(const args of A.floats) {
    const [type,x,,w,d,h]=args;
    floating(...args,({
      board:()=>{
        box(0,.12,0,w,h*1.17,d,x>0?0x10adbd:0xf8a718,.26,'sponge');
        for(const s of [-1,1])box(-w*.36,.404,d*.215*s,.25,.025,.7,0x084957,.01);
      },
      ring:()=>ring(w*.5),
      ball:()=>{
        for(let i=0;i<8;i++)mesh(new T.SphereGeometry(w*.5,6,15,i*pi/4,pi/4),0,.84,0,[white,blue,white,0xffc526,white,0xdd4424,white,blue][i],'gloss',0,.88);
      },
      leaf:()=>leaf(w,d,h,x>0?0xc06c18:0xbfa334)
    })[type]);
  }
  if(pool) {
    const deck=y+.46;
    box(0,deck-3,0,250,1,250,0x827b6b,0,'tileFloor');
    // Continuous overflow grilles, coping, starting blocks and inset ladders.
    for(const s of [-1,1]) {
      box(0,deck-1.54,s*36,140,3.08,40,0xd8ded6,0,'tileFloor');
      box(s*50,deck-1.54,0,38,3.08,32,0xd8ded6,0,'tileFloor');
      box(0,deck+.011,s*17.6,64,.04,.84,0x415758);
      for(let i=-135;i<=135;i++)box(i*.235,deck+.06,s*17.6,.16,.08,.89,white);
      for(let i=-15;i<=15;i++)box(i*2,deck,s*16.5,1.975,.24,1.02,white,.045,'tile');
      for(let j=-2;j<=2;j++){
        const z=j*6.4;
        box(s*32,deck+.06,z,2.6,.16,2.54,steel,.06,'metal');
        box(s*32,deck+.85,z,1.45,1.6,1.3,white,.1,'tile');
        box(s*31.65,deck+1.7,z,2.48,.28,2.36,blue,.11).rotation.z=s*.09;
        box(s*32.69,deck+1.98,z,.37,.31,2.3,white,.07);
        bend([[s*31.3,deck+1.48,z-.71],[s*30.79,deck+.91,z-.71],[s*30.79,deck+.91,z+.71],[s*31.3,deck+1.48,z+.71]],.064,steel);
      }
      for(const x of [-22,22])for(const t of [-1,1]){
        const u=x+t*.81;
        bend([[u,y-1,s*15.66],[u,deck+1.9,s*15.66],[u,deck+2.46,s*16.24],[u,deck+2.41,s*16.97],[u,deck+1.91,s*17.33],[u,deck,s*17.33]],.109,steel);
        cyl(u,deck+.12,s*17.33,.24,.21,steel,'metal');
      }
      for(let i=-61;i<=61;i++)cyl(i*.5,y+.048,s*15.1,.213,.48,Math.abs(i)>48?0xf05128:i%4===0?white:blue,'gloss',.22,9).rotation.z=pi/2;
      sceneWall(s,24,()=>{
        box(0,deck+1,0,99,2,.54,blue,0,'glazetile');
        mesh(new T.PlaneGeometry(100,19),0,deck+11,-.46,new T.Color(1.7,1.78,1.92),'view');
        for(let x=-48;x<=48;x+=6){
          box(x,deck+11,0,.23,19,.4,iron);
          if(x%12===0)box(x,deck+10,.57,.78,21,1.2,0xb88151,.045,'oak');
        }
        for(const h of [2,12,20])box(0,deck+h,0,99,.26,.4,iron);
        for(const x of [-17,11,29]){
          at(x,deck+3.65,1,0,g=>{g.rotation.x=pi/2;ring(1.55);});
          for(let i=0;i<4;i++)box(x,deck+1.09,2.26+i*.36,8,.16,.31,0xb57842,.04,'oak');
          for(const t of [-1,1])box(x+t*3,deck+.51,2.8,.21,1.03,1.4,iron);
        }
      });
      wall(s,0,40,s>0?-pi/2:pi/2,()=>{
        box(0,deck+10,0,48,22,.72,0xcdd6d0,0,'plaster');
        box(0,deck+1.5,.4,48,3,.21,blue);
        for(let i=-7;i<=7;i++)box(i*3,deck+11,.53,.32,15,.67,0xc38b55,0,'oak');
        for(let i=-4;i<=4;i++)box(i*3.4,deck+5.1,.7,3.17,4.2,.34,iron,.1);
      });
    }
    const roof=deck+20.54;
    wall(0,0,roof,0,()=>{
      for(let i=-3;i<=3;i++) {
        box(i*12,roof,0,.8,1.6,49,0xb78151,0,'oak');
        for(const t of [-1,1])box(i*12,roof-.87,t*10,.28,.23,13,new T.Color(4,4,3.6),0,'light');
      }
      for(let i=-4;i<=4;i++) box(0,roof+1,i*6,84,.56,.27,white);
    });
    if(!wet){
      box(0,y-.13,0,62,.24,32,0x54d2e3,0,'waterTile');
      for(let i=-2;i<=2;i++) {
        box(0,y,i*6.4,57,.02,.46,0x0b5577);
        for(const s of [-1,1])box(s*28.5,y,i*6.4,.46,.023,2.52,0x0b5577);
        if(i<2) for(let j=-51;j<=51;j++)cyl(j*.6,y+.045,i*6.4+3.2,.132,.58,Math.abs(j)>42?0xf66939:j%6?0xfad854:blue,'gloss',.14,8).rotation.z=pi/2;
      }
    }
  } else {
    const road=y-.29;
    box(0,road-1,0,208,2,131,0x484849,0,'asphalt');
    for(let i=-6;i<=6;i++)if(wet||i!==-1)box(i*13,road+.015,wet?18:0,7.4,.025,.59,0xffe5b3,0,'glazetile');
    for(const s of [-1,1]) {
      const edge=wet?(s<0?16:29):21;
      for(let i=-15;i<=15;i++) {
        box(i*5,road+.54,s*(edge+.7),4.96,1.12,1.52,0xbebbb2,.09,'stone');
        box(i*5,road+.59,s*(edge+7),4.94,1,11.1,0xc4b7a7,0,'tileFloor');
      }
      box(0,road+.022,s*(edge-1.51),144,.036,.33,0xe8a934);
      for(const x of [-20,18]){
        box(x,road+.01,s*(edge-1.25),6,.058,2.26,iron);
        for(let i=-9;i<=9;i++)box(x+i*.30,road+.087,s*(edge-1.25),.115,.11,2.25,0x677477,0,'metal');
        box(x,road+.08,s*(edge-1.25),6,.113,.08,iron);
      }
      for(let i=0;i<18;i++)at((rand()-.5)*59,road+.2,s*(edge-rand()*1.84),rand()*pi,()=>leaf(1.38+rand(),1.14,.27,i%2?0xb64b11:0xe3bb5a));
      sceneWall(s,edge+8,()=>{
        mesh(new T.PlaneGeometry(240,81),0,road+20,-52,new T.Color(1.53,1.44,1.34),'view');
        for(let j=-3;j<=3;j++){
          const x=j*18+2,h=24+rand()*28,z=-5-rand()*6;
          const hue=[0xcdbaa4,0xd6d3cc,0x808985,0xb48969][(j+3)%4];
          box(x,road+h/2,z-5,17.74,h,10,hue,0,'plaster');
          for(let y0=3;y0<h-2.5;y0+=6) {
            box(x,road+y0+2.63,z,17.8,.3,1.5,hue,0,'stone');
            for(let i=-2;i<=2;i++) {
              box(x+i*3.37,road+y0,z+.08,2.97,4.27,.26,rand()>.8?0xd2b17b:0x748fa1,0,'glass');
              box(x+i*3.37,road+y0+.62,z+.23,2.97,.13,.08,iron);
            }
          }
          box(x,road+6,z+1.5,17.8,.38,3.38,j%2?0xb25032:0x06584f);
          if(j%2) {
            cyl(x,road+9,4,.162,16,iron,'metal');
            cyl(x,road+2,4,.36,2.37,iron);
            bend([[x,road+17,4],[x,road+17.8,4.1],[x,road+18.4,5],[x,road+18.4,8]],.144,iron);
            box(x,road+18.25,8,1.15,.33,2.32,iron,.11);
            box(x,road+18.06,8,.91,.08,2,new T.Color(4.2,2.7,1.5),0,'light');
          }else potted(x,road+1.1,3,2.88,1.47,'fern');
        }
        for(let i=-6;i<=6;i++){
          const x=i*4.7;
          cyl(x,road+2.65,5,.123,3.1,0x303937,'metal');
          for(const h of [2,4])cyl(x+2.35,road+h,5,.089,4.7,steel,'metal').rotation.z=pi/2;
        }
      });
    }
    for(const s of [-1,1])wall(s,0,68,s>0?-pi/2:pi/2,()=>{
      mesh(new T.PlaneGeometry(140,70),0,road+16,-8,new T.Color(1.79,1.62,1.43),'view');
    });
    if(!wet) {
      for(let i=-6;i<=6;i++)box(-17,road+.045,2.52*i,8,.058,1.33,0xece9d8,0,'satin');
      for(const x of [-28,31])for(const s of [-1,1])for(let i=0;i<8;i++)ball(x+Math.sin(i*4)*4.1,road+.012,s*(17+.6*Math.sin(i*7+x)),1.9+rand()*1.81,.021,.4+rand()*1.43,0x667988,'glass',16);
    }
    for(let i=0;i<380;i++) {
      const x=(rand()-.5)*80,z=(rand()-.5)*42;
      if(wet&&Math.abs(z)<14&&Math.abs(x)<25)continue;
      const r=rand()**2*.16+.028;
      ball(x,road+.021,z,r,r*.51,r*.92,i%2?0x30383b:0x898074,'satin',6);
    }
  }
}
