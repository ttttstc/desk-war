// Shop pictures: the packed meshes of the game, under one studio light, at one scale.
// Usage: node tools/serve.mjs (in another shell), then node tools/armory/previews.cjs [ids]
// DESK_PORT: port of the server. DESK_MODELS: take the models from another folder. DESK_PROOFS: folder for large pictures.
let chromium;
try{({chromium}=require('playwright'));}catch{({chromium}=require('/opt/node-tools/node_modules/playwright'));}
const path=require('node:path');
const fs=require('node:fs');
const root='http://127.0.0.1:'+(process.env.DESK_PORT||8787)+'/';
const folder=path.resolve(__dirname,'../../mirror/9/ui/armory');

// Share of the lit paint that has to look like the nation's coat: [least, most].
// A sand vehicle fails as British, a plain green one as French, a grey one as anything on the ground.
const LIVERY={
  // Rotor disks, cockpit glass and exhausts cover much of a gunship's projected area.
  z10:{green:[.12,.40],sand:[.15,.45]},ka52:{green:[.1,.54],sand:[.05,.46]},
  tigerhad:{green:[.08,.56],sand:[.04,.46]},tigeruht:{green:[.08,.56],brown:[.012,.29]},
  ah1s:{green:[.07,.52],brown:[.01,.35]},
  jp:{green:[.12,.77],brown:[.015,.46]},
  air:{grey:[.60,1]}, sea:{grey:[.53,1]},
  cn:{green:[.25,.6],sand:[.13,.5]}, us:{sand:[.4,1],green:[0,.06]}, ru:{green:[.22,.6],sand:[.12,.5]},
  gb:{green:[.13,.7],sand:[0,.22]}, fr:{green:[.15,.5],brown:[.03,.4],sand:[.15,.5]}, de:{green:[.14,.5],brown:[.04,.3]},
  // painted differently from the rest of their army
  gj11:{grey:[.7,1],green:[0,.05]}, mshorad:{green:[.12,.4],brown:[.03,.3]}, krasukha:{green:[.35,.8],brown:[0,.06]}
};

async function make(){
  const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:960,height:640}});
    page.on('pageerror',e=>console.error(e));
    page.on('console',m=>{if(m.type()==='error')console.error(m.text());});
    await page.route(root+'9/render-vehicle.html',route=>route.fulfill({contentType:'text/html',
      body:'<!doctype html><script type="importmap">{"imports":{"three":"./vendor/three.module.min.js"}}</script><body></body>'}));
    if(process.env.DESK_MODELS)await page.route(root+'9/models/**',route=>{
      const file=path.join(process.env.DESK_MODELS,path.basename(new URL(route.request().url()).pathname));
      if(!fs.existsSync(file))return route.continue();
      return route.fulfill({body:fs.readFileSync(file),contentType:file.endsWith('webp')?'image/webp':'application/octet-stream'});
    });
    await page.goto(root+'9/render-vehicle.html');
    const vehicles=await page.evaluate(async()=>{
      const T=await import('three');
      const {loadModels,buildVehicle,forget,ROOM}=await import('./js/models.js');
      const {EQUIPMENT}=await import('./js/arsenal.js');
      const {WINGS}=await import('./js/fleet.js');
      const W=480,H=320,K=3;
      const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
      renderer.setSize(W*K,H*K,false);
      renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
      renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
      const white=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);
      white.needsUpdate=true;ROOM.uLit.value=white;ROOM.uLitBox.value.set(-9,-9,18,18);
      // reflections: a dim hall, a wide cool panel overhead, a low warm one behind
      const hall=new T.Scene();
      hall.add(new T.Mesh(new T.SphereGeometry(20,48,24),new T.ShaderMaterial({side:T.BackSide,
        vertexShader:'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:`varying vec3 p;void main(){
          vec3 c=mix(vec3(.13,.12,.11),vec3(.30,.36,.44),smoothstep(-.25,.6,p.y));
          c+=vec3(2.3,2.75,3.2)*smoothstep(.90,.97,dot(p,normalize(vec3(.35,.85,.55))));
          c+=vec3(2.4,1.5,.85)*smoothstep(.92,.98,dot(p,normalize(vec3(-.8,.12,-.6))));
          gl_FragColor=vec4(c,1.);}`})));
      const environment=new T.PMREMGenerator(renderer).fromScene(hall,.03).texture;
      const small=document.createElement('canvas');small.width=W;small.height=H;
      const ctx=small.getContext('2d',{willReadFrequently:true});
      ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
      const large=document.createElement('canvas');large.width=W*2;large.height=H*2;
      window.preview=async(id,want)=>{
        const lib=await loadModels('./models/',renderer,[id]);
        const v=buildVehicle(lib[id],0),air=!lib[id].parts.turret && EQUIPMENT[id]?.domain!=='sea';
        const scene=new T.Scene();scene.environment=environment;scene.environmentIntensity=.8;
        scene.add(v.root);
        if(air)v.root.rotation.set(.34,0,.10);
        else if(v.turret&&!lib[id].parts.gun)v.turret.rotation.y=-.35;
        else if(v.turret)v.turret.rotation.y=-.10;
        const key=new T.DirectionalLight(0xe2edff,3.4);key.position.set(1.6,3.1,2.4);key.castShadow=true;
        key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-1.3,right:1.3,top:1.3,bottom:-1.3,near:.1,far:9});
        key.shadow.bias=-.0005;key.shadow.normalBias=.006;key.shadow.radius=5;scene.add(key);
        const rim=new T.DirectionalLight(0xffb478,3.4);rim.position.set(-3,.42,-1.7);scene.add(rim);
        if(!air){
          const floor=new T.Mesh(new T.PlaneGeometry(6,6).rotateX(-Math.PI/2),new T.ShadowMaterial({opacity:.5}));
          floor.receiveShadow=true;scene.add(floor);
          // the dark strip right under the hull
          const soft=document.createElement('canvas');soft.width=soft.height=128;const s=soft.getContext('2d');
          const g=s.createRadialGradient(64,64,6,64,64,64);g.addColorStop(0,'rgba(0,0,0,.85)');g.addColorStop(.6,'rgba(0,0,0,.45)');g.addColorStop(1,'rgba(0,0,0,0)');
          s.fillStyle=g;s.fillRect(0,0,128,128);
          const hull=new T.Box3().setFromBufferAttribute(lib[id].parts.hull.g.attributes.position),e=lib[id].parts.hull.ext;
          const spot=new T.Mesh(new T.PlaneGeometry((hull.max.x-hull.min.x)*e*1.16,(hull.max.z-hull.min.z)*e*1.3).rotateX(-Math.PI/2),
            new T.MeshBasicMaterial({map:new T.CanvasTexture(soft),transparent:true,depthWrite:false,toneMapped:false}));
          spot.position.set((hull.max.x+hull.min.x)*e/2,.002,0);scene.add(spot);
        }
        // low three-quarter view from ahead; the same distance for everybody, a step back for the longest
        const camera=new T.PerspectiveCamera(20,W/H,.05,30);
        const view=new T.Vector3(...(air?[2.4,1.25,1.7]:[2.3,.76,2.3])).normalize();
        const box=new T.Box3().setFromObject(v.root),center=box.getCenter(new T.Vector3());
        let far=EQUIPMENT[id]?.base==='heli'?2.03:air?2.6:2.7;
        const corner=new T.Vector3(),fit=()=>{
          camera.position.copy(center).addScaledVector(view,far);camera.lookAt(center);camera.updateMatrixWorld();camera.updateProjectionMatrix();
          let l=9,r=-9,b=9,t=-9;v.root.updateMatrixWorld(true);
          v.root.traverseVisible(o=>{if(!o.isMesh)return;const p=o.geometry.attributes.position;
            for(let i=0;i<p.count;i+=3){corner.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld).project(camera);
              l=Math.min(l,corner.x);r=Math.max(r,corner.x);b=Math.min(b,corner.y);t=Math.max(t,corner.y);}});
          return [l,r,b,t];};
        let q=fit();
        for(let i=0;i<6&&Math.max((q[1]-q[0])/1.90,(q[3]-q[2])/1.84)>1;i++){far*=1.04;q=fit();}
        // middle of the picture; the wheels stand on one line
        const low=air?-(q[3]-q[2])/2:Math.min(-.70,.92-(q[3]-q[2]));
        const sx=-(q[0]+q[1])/2,sy=low-q[2];
        camera.setViewOffset(W*K,H*K,-sx*W*K/2,sy*H*K/2,W*K,H*K);
        renderer.render(scene,camera);
        large.getContext('2d').clearRect(0,0,W*2,H*2);large.getContext('2d').drawImage(renderer.domElement,0,0,W*2,H*2);
        ctx.clearRect(0,0,W,H);ctx.drawImage(renderer.domElement,0,0,W,H);
        const data=ctx.getImageData(0,0,W,H).data,share={green:0,sand:0,brown:0,grey:0};
        let paint=0;
        for(let i=0;i<data.length;i+=4){
          const [R,G,B]=[data[i],data[i+1],data[i+2]],top=Math.max(R,G,B);
          if(data[i+3]<200||top<52)continue;
          paint++;
          const flat=(top-Math.min(R,G,B))/top;
          if(flat<.13||(B>=G&&G>=R&&flat<.35))share.grey++;       // neutral, or grey in the cool light
          else if(G>=R*.985&&G>B)share.green++;
          else if(R>B*1.25&&R>G*1.16)share.brown++;
          else if(R>G&&G>B)share.sand++;
        }
        for(const k in share)share[k]=+(share[k]/paint).toFixed(3);
        if(paint<9000)throw Error(id+' missing body '+paint);
        const url=small.toDataURL('image/webp',.86),proof=large.toDataURL('image/png');
        v.mat.dispose();forget(lib,id);
        for(const [k,[least,most]] of Object.entries(want))if(share[k]<least||share[k]>most)throw Error(id+' livery '+k+' '+JSON.stringify(share));
        return {url,proof,share,far};
      };
      return Object.entries(EQUIPMENT).map(([id,e])=>[id,e.domain || e.country]).concat([...WINGS].filter(id=>!EQUIPMENT[id]).map(id=>[id,'air']));
    });
    const selected=process.argv.slice(2);
    fs.mkdirSync(folder,{recursive:true});
    for(const [id,country] of vehicles){
      if(selected.length&&!selected.includes(id))continue;
      const {url,proof,share,far}=await page.evaluate(([n,w])=>window.preview(n,w),[id,LIVERY[id]||LIVERY[country]]);
      const bytes=t=>Buffer.from(t.split(',')[1],'base64');
      if(process.env.DESK_PROOFS)fs.writeFileSync(path.join(process.env.DESK_PROOFS,id+'.png'),bytes(proof));
      fs.writeFileSync(path.join(process.env.DESK_THUMBS||folder,id+'.webp'),bytes(url));
      console.log('✓',id,(bytes(url).length/1024).toFixed(1)+' KiB',JSON.stringify(share),far.toFixed(2));
    }
  }finally{await browser.close();}
}
make().catch(e=>{console.error(e);process.exitCode=1;});
