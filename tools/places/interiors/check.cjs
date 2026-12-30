// Run against tools/serve.mjs. Inspect real render passes, including a GPU
// readback at the impact point, without adding runtime debug controls.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const b=await chromium.launch(process.env.DESK_GPU ?
    {channel:'chromium',args:['--enable-gpu','--use-angle=d3d11','--disable-software-rasterizer','--ignore-gpu-blocklist']} :
    {args:['--enable-unsafe-swiftshader']});
  try{
    const p=await b.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:2});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error'||m.text().includes('room light geometry mismatch'))errors.push(m.text());});
    await p.addInitScript(()=>window.TW_TEST={stepped:true});
    await p.goto('http://127.0.0.1:'+(process.env.PORT||8787)+'/army.html?t=tub');
    await p.waitForFunction(()=>window.twReady);
    const log=await p.evaluate(async()=>{
      const {createCustomDemo}=await import('./js/demo.js');
      const r=tw.renderer,gl=r.getContext(),draw=r.render.bind(r);
      const gpu=gl.getExtension('WEBGL_debug_renderer_info');
      const rows=[],frames=36;
      for(const table of ['tub','sink','living','balcony','pool','puddle','poolair','avenue','sink']){
        const api=await createCustomDemo({renderer:r,base:TW_BASE,table});
        let plates=0,moving=0,drops=0,depth=0;
        r.render=(scene,cam)=>{
          draw(scene,cam);
          if(scene.userData.drawRoom)scene.background?plates++:moving++;
          if(scene.geometry?.attributes.drop && scene.geometry.instanceCount>=5 && !drops){
            drops=scene.geometry.instanceCount;
            const rt=r.getRenderTarget(),px=new Uint16Array(4);
            r.readRenderTargetPixels(rt,rt.width>>1,rt.height>>1,1,1,px);
            depth=tw.THREE.DataUtils.fromHalfFloat(px[0]);
          }
        };
        api.resize(1688,780);
        await api.start({stepped:true});
        const {water}=await api.finishScan();
        Object.assign(api.orb,{taz:1.54,tel:.48,td:1.44,speed:100});
        await api.step(.25);await api.step(.25);
        plates=moving=0;
        water?.impact(0,0,1);
        water?.wake({x:6,z:1,v:1,a:.2,T:{speed:1,size:2}});
        for(let i=0;i<frames;i++)await api.step(1/60);
        const row={table,plates,moving,depth,drops};
        plates=0; api.turn(.131,.032);await api.step(.12);row.orbit=plates;
        plates=0; api.resize(960,540);await api.step(.1);row.resized=plates;
        r.render=draw;
        api.stop();api.envT.dispose();
        rows.push({...row,error:gl.getError(),...r.info.memory});
      }
      return {rows,frames,gpu:gpu?gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL):'unknown'};
    });
    console.log(log.gpu);console.table(log.rows);
    assert.deepEqual(errors,[]);
    const first=log.rows[0];
    for(const row of log.rows){
      const wet=['tub','sink','puddle','pool'].includes(row.table);
      assert.equal(row.error,0);
      assert.equal(row.plates,0);
      assert.equal(row.moving,wet?log.frames:0);
      assert.ok(row.orbit>0&&row.resized>0);
      if(wet)assert.ok(row.drops>=5&&row.depth<-.05);
      assert.equal(row.textures,first.textures);
      assert.equal(row.geometries,first.geometries);
    }
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
