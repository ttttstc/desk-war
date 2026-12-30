// Generate squad cards from the same pose, skin and gear used in battle.
// Run while tools/serve.mjs is serving mirror/.
const { chromium }=require('playwright');
const fs=require('node:fs'),path=require('node:path');
(async()=>{
  const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage(),errors=[];
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.route('**/9/portrait.html',route=>route.fulfill({contentType:'text/html',
      body:'<!doctype html><script type="importmap">{"imports":{"three":"./vendor/three.module.min.js"}}</script>'}));
    await page.goto('http://127.0.0.1:'+(process.env.DESK_PORT||8787)+'/9/portrait.html');
    const pictures=await page.evaluate(async()=>{
      const T=await import('three'),{Crowd,loadSoldier}=await import('./js/crowd.js');
      const {Rig,POSES}=await import('./js/pose.js'),{infantry}=await import('./js/infantry.js');
      const {Mortars}=await import('./js/mortar.js');
      const scene=new T.Scene(),cam=new T.OrthographicCamera(-.45,.45,.30,-.30,.01,9);
      const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
      renderer.setSize(960,640);
      const {bodies,map}=await loadSoldier('./models/',renderer),crowd=new Crowd(scene,bodies,1,map);
      const rig=new Rig(bodies[0].joints,bodies[0].grips);
      const key=new T.DirectionalLight(0xffedd8,3.75),rim=new T.DirectionalLight(0xc1deff,3.5);
      key.position.set(2,3,2);rim.position.set(-1,1,-2);
      scene.add(key,rim,new T.HemisphereLight(0xe4efff,0xe2bd95,2.14));
      const mortars=new Mortars(scene);
      const poses={
        squad:['ready',0,0,.75,.04,.97],
        operator:['pilot',-1,0,.48,.045,.93],
        sniper:['aim',3,2,.75,.17,.78],
        mortar:['mload',-1,0,.41,.11,.70],
        sam:['tube',2,1,.52,.02,.92]
      };
      const canvas=document.createElement('canvas');canvas.width=288;canvas.height=192;
      const ctx=canvas.getContext('2d'),images={};
      for(const {role,country} of Object.values(infantry)){
        const [pose,weapon,hold,y,x,zoom]=poses[role];
        cam.position.set(role==='sniper'?.96:2.32,y+.39,2.5);cam.lookAt(x,y,0);
        cam.zoom=zoom;cam.updateProjectionMatrix();
        crowd.begin();rig.solve(Float32Array.from(POSES[pose]),crowd.data,0,0,0,0,0,1,hold);
        crowd.put(true,0,weapon,0,[1,1,1,.27],country);crowd.end();
        mortars.begin();
        if(role==='mortar')mortars.put({u:{x:0,y:0,z:0,a:0,set:1,mode:'mload'},row:0},crowd.data,rig,1,{ground:()=>0},0);
        mortars.end();renderer.render(scene,cam);
        ctx.clearRect(0,0,288,192);ctx.drawImage(renderer.domElement,0,0,288,192);
        if(ctx.getImageData(0,0,288,192).data.filter((v,i)=>i%4===3 && v>100).length<3400)throw Error('Empty portrait '+country);
        images[country+(role==='squad'?'':'-'+role)]=canvas.toDataURL('image/webp',.84).split(',')[1];
      }
      return images;
    });
    if(errors.length)throw Error(errors.join('\n'));
    for(const [id,pic] of Object.entries(pictures))
      fs.writeFileSync(path.resolve(__dirname,'../../mirror/9/ui/armory/infantry-'+id+'.webp'),Buffer.from(pic,'base64'));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
