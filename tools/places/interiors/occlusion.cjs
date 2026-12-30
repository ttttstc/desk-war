// Sample the exact Three.js meshes used by the game. The only exported data
// kept on the site are single-channel vertex and receiver irradiance caches.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const dir=process.env.ROOM_WORK;
if(!dir)throw Error('Set ROOM_WORK to a scratch directory outside mirror/');
fs.mkdirSync(dir,{recursive:true});
(async()=>{
  const b=await chromium.launch({channel:'chromium'});
  try{
    const p=await b.newPage({hasTouch:true,isMobile:true});
    await p.goto('http://127.0.0.1:'+(process.env.PORT||8787)+'/army.html?t=living');
    for(const id of process.argv.slice(2)){
      const result=await p.evaluate(async id=>{
        const {roomScene,receivers}=await import('./js/rooms.js');
        const {root,moving}=await roomScene(id,true);
        const enc=buf=>{
          const bytes=new Uint8Array(buf.buffer);let s='';
          for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));
          return btoa(s);
        };
        root.scale.setScalar(1);root.updateWorldMatrix(true,true);
        return receivers(root,moving).map(o=>{
          const g=o.geometry.clone().applyMatrix4(o.matrixWorld);
          return [o.name,enc(g.attributes.position.array),enc(g.attributes.normal.array),enc(Uint32Array.from(g.index.array))];
        });
      }, id);
      fs.writeFileSync(path.join(dir,id+'.json'),JSON.stringify(result));
      const r=spawnSync(process.env.PYTHON||'python',[path.join(__dirname,'occlusion.py'),dir,id],{stdio:'inherit'});
      if(r.status!==0)throw Error('bake '+id+' failed');
    }
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
