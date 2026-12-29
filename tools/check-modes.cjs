// Run against the local server with Playwright and Chromium available.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
// node tools/check-modes.cjs [port] [image|video|tables]: without a part, all of them one after the other
const part = process.argv[3], files = { image: 'fight.webp', video: 'fight.mp4' };
const root = 'http://127.0.0.1:' + (process.argv[2] || 8787) + '/';

// Exercise actual pointer events. Crossing the angle seam must not spin
// backwards, drop the current selection or issue an accidental order.
async function cameraCheck(browser, root) {
  const page = await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
  const input = await page.context().newCDPSession(page);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { window.TW_TEST = { seed:144, auto:true, stepped:true, mode:'b' }; });
  await page.goto(root+'army.html?t=parcels');
  await page.waitForFunction(() => window.twReady);
  await page.click('#virtual');
  await page.waitForFunction(() => tw.state==='fight');
  await page.evaluate(async () => {
    await tw.ar.step(.9);
    tw.game.sel.add(tw.game.battle.units[0].id);
    window.ordersSeen=0;
    const order=tw.game.command.bind(tw.game);
    tw.game.command=(...args)=>{ordersSeen++;return order(...args)};
  });
  const view = (x=422,y=195) => page.evaluate(async ([x,y])=>{
    const a=tw.ar,o=a.orb;
    await a.step(.25);
    const ray=tw.game.ray(x/innerWidth,y/innerHeight);
    const {o:v,d}=ray;
    return {az:o.taz,d:o.td,anchor:[v.x-d.x*v.y/d.y,v.z-d.z*v.y/d.y],
      selected:[...tw.game.sel],orders:ordersSeen};
  },[x,y]);
  const touch = (type,angle=0,r=79,x=422,y=195) => input.send('Input.dispatchTouchEvent',{type,
    touchPoints:type==='touchEnd'?[]:[-1,1].map((s,i)=>({id:i+1,
      x:x+s*r*Math.cos(angle),y:y+s*r*Math.sin(angle)}))});
  const start=await view();
  await touch('touchStart',2.9);
  for(let i=1;i<=18;i++)await touch('touchMove',2.9+i*.05);
  await touch('touchEnd');
  const turned=await view();
  await touch('touchStart');
  for(let i=1;i<=9;i++)await touch('touchMove',0,79+i*4,422+i*4,195+i);
  await touch('touchEnd');
  const scaled=await view(458,204);
  for(let n=0;n<3;n++){
    await page.mouse.move(130,190);
    await page.mouse.down({button:'right'});
    await page.mouse.move(716,190,{steps:8});
    await page.mouse.up({button:'right'});
  }
  const orbited=await view();
  assert.deepEqual(errors,[]);
  assert(Math.abs(turned.az-start.az+.9)<.025 && Math.abs(turned.d-start.d)<.01, 'twist at constant span');
  assert(Math.abs(scaled.az-turned.az)<.025 && scaled.d<turned.d*.7, 'pinch without twisting');
  for(const v of [turned,scaled]) {
    assert(Math.hypot(...v.anchor.map((x,i)=>x-start.anchor[i]))<.025, 'table stays at the centroid');
  }
  assert(orbited.az-scaled.az>Math.PI*2, 'full rotation by mouse');
  assert.deepEqual(orbited.selected,start.selected);
  assert.equal(orbited.orders,0);
  console.log('横屏双指旋转、缩放平移、鼠标整圈环绕及保留选区通过');
  await page.close();
}

async function check() {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
    const errors = [];
    page.setDefaultTimeout(30000);
    await page.addInitScript(() => { window.TW_TEST = { seed: 33 }; });
    const flip = async () => {
      await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForSelector('#dwRotate');
      await page.setViewportSize({ width: 844, height: 390 });
      await page.waitForSelector('#dwRotate', { state: 'hidden' });
    };
    page.on('pageerror', e => { errors.push(e.message); console.error(page.url(), e.stack); });
    const click = selector => page.locator(selector).click();
    for (const file of Object.entries(files).filter(([k]) => !part || part === k).map(f => f[1])) {
      await page.goto(root);
      await click('#library');
      await click('#enter .go');
      await page.waitForFunction(() => window.mapper && document.querySelector('#startup').hidden);
      const chooser = page.waitForEvent('filechooser');
      await click('#browse');
      await (await chooser).setFiles(path.join(__dirname, '../mirror/9/ui', file));
      await page.waitForFunction(() => window.mapper.debug().board);
      const scan = await page.evaluate(() => {
        const { frames, board } = window.mapper.debug();
        return { frames, walls: board.walls.length, spots: board.spots.length };
      });
      console.log(file, scan);
      assert.ok(file.endsWith('.webp') ? scan.frames === 1 : scan.frames > 1);
      assert.ok(scan.walls > 0 && scan.spots > 0);
      await click('#views [data-view="paths"]');
      await click('#deploy');                       // saves it and goes back to the battlefields
      await page.fill('#fieldName', file);
      await click('#confirmSave');
      await page.waitForURL('**/maps.html*');
      const field = page.locator('#list button').filter({ hasText: file });
      await field.click();
      await click('#enter a[href*="desk-battle/?map="]:not(.quiet)');
      await page.waitForFunction(() => window.mapper?.debug().board);
      assert.deepEqual(await page.evaluate(() => { const { walls, spots } = window.mapper.debug().board; return [walls.length, spots.length]; }), [scan.walls, scan.spots]);
      await click('#deploy');
      await click('#begin');
      await page.waitForFunction(() => window.game?.state().state === 'play');
      assert.deepEqual(await page.evaluate(() => [window.Board.walls.length, window.Board.spots.length]), [scan.walls, scan.spots]);
      await flip();
      await page.waitForFunction(() => window.game.state().state === 'pause');
      await page.goto(root + 'maps.html');
      await field.click();
      await click('#enter a[href*="army.html?map="]');
      await page.waitForFunction(() => window.twReady);
      await click('#virtual');
      await click('#wipe');
      await click('[data-k="segol"] .add');
      await click('[data-k="squad"] .add');
      await click('#go');
      await page.waitForFunction(() => window.tw.state === 'fight');
      const geom = await page.evaluate(async () => {
        // Exercise the actual field methods on a known cover, independently of sample content.
        const {photoSurface} = await import('./js/photo-field.js');
        const {Field} = await import('./js/field.js');
        const cover = {height:2,points:[[.4,.25],[.6,.25],[.6,.75],[.4,.75]]};
        const sample = {map:{bounds:[0,0,1,1],objects:[cover]}};
        const obstacle = new Field(photoSurface(sample),.072);
        const path = obstacle.route(-6,0,6,0,.5);
        if (!path?.some(([,z])=>Math.abs(z)>2.5) || Math.abs(path.at(-1)[0]-6)>.3 ||
            obstacle.see(-6,.5,0,6,.5,0) || !obstacle.hit(-6,.5,0,6,.5,0)) throw Error('障碍物未正确阻挡视线、弹道或路线');
        cover.floor = true;
        const flat = new Field(photoSurface(sample),.072);
        if (!flat.see(-6,.5,0,6,.5,0) || flat.hit(-6,.5,0,6,.5,0)) throw Error('设为地面后仍有阻挡');
        const {surface, game} = window.tw, F = game.field;
        const data = await Desk.load(Desk.params.get('map'));
        const [l,t,r,b] = data.map.bounds;
        // Check interior samples independently against the saved polygons, not just the visual mesh.
        const ctx = document.createElement('canvas').getContext('2d');
        const shapes = data.map.objects.filter(o => !o.floor).map(o => {
          const path = new Path2D();
          o.points.forEach(([x,y]) => path.lineTo(x*1280,y*720));
          path.closePath();
          return {path, height:o.height};
        });
        let mismatch = 0, raised = 0;
        for (let y=4; y<surface.nz; y+=5) for (let x=4; x<surface.nx; x+=5) {
          const px = (l+(x+.5)/surface.nx*(r-l))*1280, py = (t+(y+.5)/surface.nz*(b-t))*720;
          const expected = Math.max(0, ...shapes.filter(o => ctx.isPointInPath(o.path,px,py)).map(o => o.height));
          const actual = surface.height[y*surface.nx+x];
          if (Math.abs(actual - expected * 1.6/29.06) > .0001) mismatch++;
          if (actual > 0) raised++;
        }
        return {name:data.name, table:surface.table, raised, mismatch, walls:F.wall.filter(n=>n===1).length};
      });
      console.log('军团地形', geom);
      assert.equal(geom.name, file);
      assert.equal(geom.table, 'photo');
      assert.ok(geom.raised>0 && geom.walls>0 && geom.mismatch===0);
      await flip();
      await page.waitForSelector('#sheet.on');
      await page.goto(root);
      await page.waitForURL(root);
    }
    if (part && part !== 'tables') { assert.deepEqual(errors, []); console.log(part, '通过'); return; }
    // Preset tables still work independently of saved battlefields.
    await page.goto(root);
    await click('a[href="army.html"]');
    await page.waitForFunction(() => window.twReady);
    await click('#virtual');
    assert.equal(await page.locator('#shop .unit:not([data-country])').count(), 28);
    assert.equal(await page.locator('#shop .unit[data-country]').count(), 26);
    const intel = await page.evaluate(async () => {
      const {intel} = await import(new URL('js/muster.js',document.baseURI));
      const all = [...document.querySelectorAll('#shop .unit')];
      for (const el of all) {
        intel(el.dataset.k);
        for (const bar of document.querySelectorAll('#intel dd')) {
          if (!Number.isFinite(parseFloat(bar.style.getPropertyValue('--v')))) throw Error(el.dataset.k+' stats');
        }
      }
      intel('krasukha');
      return [document.querySelector('#intel .tag').textContent,document.querySelector('#intel dd:last-child').style.getPropertyValue('--v')];
    });
    assert.deepEqual(intel,['电子干扰','0.00']);
    await click('#leaveArmy');
    await click('.dw-back');
    await page.waitForURL(root);
    await click('a[href="army.html"]');
    await page.waitForFunction(() => window.twReady);
    await click('#virtual');
    await click('#wipe');
    await click('[data-k="squad"] .add');
    await click('#go');
    await page.waitForFunction(() => window.tw.state === 'fight');
    assert.deepEqual(errors, []);
    console.log('两种玩法均已开战，扫描地图恢复通过');
    await page.close();
    await cameraCheck(browser, root);
  } finally {
    await browser.close();
  }
}

check().catch(error => { console.error(error); process.exitCode = 1; });
