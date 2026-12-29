// Render the same packed PBR meshes used in the game. Requires tools/serve.mjs.
const {chromium}=require('playwright');
const path=require('node:path');
const fs=require('node:fs/promises');
const root='http://127.0.0.1:'+(process.env.DESK_PORT||8787)+'/';
const folder=path.resolve(__dirname,'../../mirror/9/ui/armory');

async function make(){
  const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:768,height:512}});
    page.on('pageerror',e=>console.error(e));
    page.on('console',m=>{if(m.type()==='error')console.error(m.text());});
    await page.route(root+'9/render-vehicle.html',route=>route.fulfill({contentType:'text/html',
      body:'<!doctype html><script type="importmap">{"imports":{"three":"./vendor/three.module.min.js"}}</script><body style="background:#192227;margin:0"></body>'}));
    await page.goto(root+'9/render-vehicle.html');
    const vehicles=await page.evaluate(async()=>{
      const T=await import('three');
      const {loadModels,buildVehicle,forget,ROOM}=await import('./js/models.js');
      const {EQUIPMENT}=await import('./js/arsenal.js');
      const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
      renderer.setSize(1152,768,false);renderer.domElement.style.width='768px';
      document.body.append(renderer.domElement);
      const white=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);
      white.needsUpdate=true; ROOM.uLit.value=white;ROOM.uLitBox.value.set(-1,-1,2,2);
      const reduced=document.createElement('canvas');
      reduced.width=384;reduced.height=256;
      const ctx=reduced.getContext('2d',{willReadFrequently:true});
      ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
      window.preview=async id=>{
        const lib=await loadModels('./models/',renderer,[id]);
        const v=buildVehicle(lib[id],0), root=v.root;
        const scene=new T.Scene();scene.add(root);
        scene.add(new T.HemisphereLight(0xe6f0ff,0x97765a,1.64));
        for(const [x,y,z,intensity,col] of [[1,3,1.6,2.8,0xfff2d9],[-2,2,-2,2,0xd3e9fc],[2,.5,1,.62,0xffd8a8]]){
          const lamp=new T.DirectionalLight(col,intensity);lamp.position.set(x,y,z);scene.add(lamp);
        }
        const camera=new T.OrthographicCamera(-1,1,1,-1,.01,20);
        camera.position.set(2.4,1.75,3.3);camera.lookAt(0,0,0);camera.updateMatrixWorld();
        root.updateMatrixWorld(true);
        const frame=new T.Box3(),pt=new T.Vector3();
        root.traverseVisible(o=>{
          if(!o.isMesh)return;
          const p=o.geometry.attributes.position;
          for(let i=0;i<p.count;i++){
            pt.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
            frame.expandByPoint(pt);
          }
        });
        const s=frame.getSize(pt),half=Math.max(s.x/(3*.91),s.y/(2*.88));
        const center=frame.getCenter(pt);
        camera.left=center.x-1.5*half;camera.right=center.x+1.5*half;
        camera.bottom=center.y-half;camera.top=center.y+half;camera.updateProjectionMatrix();
        renderer.render(scene,camera);ctx.clearRect(0,0,384,256);ctx.drawImage(renderer.domElement,0,0,384,256);
        const data=ctx.getImageData(0,0,384,256).data;
        let yellow=0,total=0;
        for(let i=0;i<data.length;i+=4)if(data[i+3]>127){
          total++;if(data[i]>data[i+1]&&data[i+1]>data[i+2]*1.1)yellow++;
        }
        if(total<5000 || (id in EQUIPMENT&&yellow/total<.37))throw Error(id+' missing body or sand livery');
        const url=reduced.toDataURL('image/webp',.94);
        v.mat.dispose();forget(lib,id);
        return url;
      };
      return Object.keys(EQUIPMENT);
    });
    const selected=process.argv.slice(2);
    await fs.mkdir(folder,{recursive:true});
    for(const id of selected.length?selected:vehicles){
      const url=await page.evaluate(n=>window.preview(n),id);
      if(process.env.DESK_PROOFS)await page.screenshot({path:path.join(process.env.DESK_PROOFS,'proof-'+id+'.png')});
      if(vehicles.includes(id))await fs.writeFile(path.join(folder,id+'.webp'),Buffer.from(url.split(',')[1],'base64'));
      console.log('✓',id);
    }
  }finally{await browser.close();}
}
make().catch(e=>{console.error(e);process.exitCode=1;});
