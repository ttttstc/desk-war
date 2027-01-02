// Run against the local server with Playwright and Chromium available.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
// node tools/check-modes.cjs [port] [image|video|tables|domains]: without a part, all of them one after the other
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
  // A plain left-button drag over open ground turns the view too, and selects nothing.
  await page.mouse.move(130,190);
  await page.mouse.down();
  await page.mouse.move(430,190,{steps:6});
  await page.mouse.up();
  const dragged=await view();
  assert(Math.abs(dragged.az-orbited.az)>.5, 'left drag turns the view');
  assert.deepEqual(dragged.selected,start.selected);
  assert.equal(dragged.orders,0);
  assert.deepEqual(errors,[]);
  assert(Math.abs(turned.az-start.az+.9)<.025 && Math.abs(turned.d-start.d)<.01, 'twist at constant span');
  assert(Math.abs(scaled.az-turned.az)<.025 && scaled.d<turned.d*.7, 'pinch without twisting');
  for(const v of [turned,scaled]) {
    assert(Math.hypot(...v.anchor.map((x,i)=>x-start.anchor[i]))<.025, 'table stays at the centroid');
  }
  assert(orbited.az-scaled.az>Math.PI*2, 'full rotation by mouse');
  assert.deepEqual(orbited.selected,start.selected);
  assert.equal(orbited.orders,0);
  console.log('横屏双指旋转、缩放平移、鼠标左右键环绕及保留选区通过');
  await page.close();
}

async function domains(browser) {
  const p = await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{ if (r.status() >= 400) errors.push(r.status()+' '+r.url()); });
  p.on('console',m=>{ if(m.type()==='error' && /shader|WebGL|TypeError|ReferenceError/.test(m.text()))errors.push(m.text().slice(0,260)); });
  const dev = await p.context().newCDPSession(p);
  const finger = (type,...touchPoints) => dev.send('Input.dispatchTouchEvent',{type,touchPoints});
  const shot = async selector=>{
    const b=await p.locator(selector).boundingBox();
    assert(b && b.x>=0 && b.y>=0 && b.x+b.width<=845 && b.y+b.height<=391,selector+' '+JSON.stringify(b));
    return {x:b.x+b.width/2, y:b.y+b.height/2};
  };
  for (const [id,domain,nation] of [['living','air','cn'],['tub','sea','us'],['office','land','cn']].filter(([id])=>!process.argv[4]||id===process.argv[4])) {
    await p.goto(root+'army.html?t='+id);
    await p.waitForFunction(()=>window.tw?.state==='home');
    await p.waitForTimeout(350);
    const first=await p.evaluate(()=>performance.getEntriesByType('resource').map(e=>[e.name,e.encodedBodySize]));
    assert(!first.some(([url])=>/\/9\/(?:models\/|fx\/|tables\/|vendor\/xr)/.test(url)),id+' loaded battle assets in the lobby');
    if (id === 'office') {
      // Cancel while texture requests are pending, then start again. The old
      // room must not dispose the render target used by the second launch.
      await p.tap('#virtual');
      await p.tap('#leaveArmy');
      await p.waitForFunction(()=>tw.state==='home');
    }
    await p.tap('#virtual'); await p.selectOption('#national',nation);
    // The software renderer is slow: a small fleet is enough for the controls.
    if(domain==='sea')await p.tap('#budgets [data-b="50"]');
    assert.equal(await p.evaluate(()=>tw.muster.nation),nation);
    assert.equal(await p.evaluate(()=>tw.muster.domain),domain);
    assert(await p.evaluate(()=>tw.muster.worth>0 && tw.muster.worth<=tw.muster.budget));
    await p.tap('#armySide [data-side="1"]');
    await p.selectOption('#national', nation==='us'?'cn':'us');
    await p.tap('#armySide [data-side="0"]');
    await p.tap('#go');
    await p.waitForFunction(()=>window.tw?.state==='fight');
    assert.deepEqual(await p.evaluate(()=>tw.game.battle.nations),[nation,nation==='us'?'cn':'us']);
    let bearing;
    if(domain==='air'){
      const yaw=()=>p.evaluate(()=>tw.ar.orb.taz);
      const drag=async()=>{
        // From open sky: a touch on an aircraft of one's own draws its route.
        const y=await p.evaluate(()=>{
          const G=tw.game,at=G.battle.units.filter(u=>u.alive).map(u=>G.screen(u,innerWidth,innerHeight)).filter(Boolean);
          const room=y=>Math.min(999,...at.map(([a,b])=>Math.hypot(a-216,b-y)));
          return [176,150,200,225,125,250].sort((a,b)=>Math.min(70,room(b))-Math.min(70,room(a)))[0];
        });
        await finger('touchStart',{id:1,x:216,y});
        for(let i=1;i<=6;i++)await finger('touchMove',{id:1,x:216+i*52,y});
        await finger('touchEnd');
      };
      await p.waitForSelector('#takeControl');
      const start=await yaw();
      await drag();
      bearing=await yaw();
      assert(Math.abs(bearing-start)>.65,'air swipe should orbit');
      await p.tap('#orbit');
      assert.equal(await p.getAttribute('#orbit','aria-pressed'),'true');
      await drag();
      assert.equal(await yaw(),bearing,'box select should not orbit');
      await p.tap('#orbit');
      assert.equal(await p.getAttribute('#orbit','aria-pressed'),'false');
      await p.tap('#squads [data-kind="j20"], #squads [data-kind="j10"], #squads [data-kind="j35a"], #squads [data-kind="j36"], #squads [data-kind="j11b"], #squads [data-kind="j16"]');
    }
    // The armies roll in first; a software renderer takes its time over it.
    await p.waitForSelector('#takeControl',{timeout:80000});
    await p.tap('#takeControl');
    await p.waitForFunction(()=>!!tw.game.battle.driver && !!tw.ar.firstPerson);
    const get = ()=>p.evaluate(()=>{
      const u=tw.game.battle.driver;
      return {id:u.id,type:u.type,x:u.x,z:u.z,gas:u.hand.gas,fire:u.hand.fire,nation:u.nation};
    });
    const u=await get();
    assert.equal(u.nation,nation);
    const a=await shot('#stick'), b=await shot('#trigger');
    await finger('touchStart',{id:1,...a});
    await finger('touchMove',{id:1,x:a.x,y:a.y-33});
    await finger('touchStart',{id:1,x:a.x,y:a.y-33},{id:2,...b});
    await p.waitForFunction(()=>{ const h=tw.game.battle.driver?.hand; return (tw.game.battle.driver?.T.fighter?h?.climb:h?.gas)>.3 && (h.fire||h.alt); });
    await p.waitForFunction(([x,z])=>{const u=tw.game.battle.driver;return u&&Math.hypot(u.x-x,u.z-z)>.015;},[u.x,u.z]);
    await finger('touchEnd');
    await p.waitForFunction(()=>!tw.game.battle.driver?.hand.fire && !tw.game.battle.driver?.hand.alt);
    if(domain==='sea'){
      // A picked ship: radar on and off, decoys, the missile arrows, the view.
      await p.waitForSelector('#flightHud');
      for(const id of ['#emcon','#counter','#trigger','#ordnance','#cycleTrack','#radar'])await shot(id);
      const lit=await p.evaluate(()=>!!tw.game.battle.driver.emit);
      const press=async id=>{const at=await shot(id);await finger('touchStart',{id:1,...at});await finger('touchEnd');};
      await press('#emcon');
      await p.waitForFunction(on=>!!tw.game.battle.driver.emit!==on&&(document.querySelector('#emcon').getAttribute('aria-pressed')==='true')!==on,lit);
      const flares=await p.evaluate(()=>tw.game.battle.driver.flares);
      await press('#counter');
      await p.waitForFunction(n=>tw.game.battle.driver.flares<n,flares);
    }
    if(domain==='air'){
      const lever=await p.locator('#throttle').boundingBox(), at=k=>({x:lever.x+lever.width/2,y:lever.y+lever.height*k});
      await p.waitForSelector('#flightHud');
      // Every type names its own missiles, and the arrows step through them.
      const arm=()=>p.evaluate(()=>{const u=tw.game.battle.driver;return [u.pick,u.T.arms.length,u.T.arms[u.pick].name,document.querySelector('#arsenal b').textContent];});
      const first=await arm();
      await p.tap('#arsenal [data-trigger=next]');
      if(first[1]>1)await p.waitForFunction(()=>tw.game.battle.driver.pick===1);
      await p.waitForFunction(()=>{const u=tw.game.battle.driver;return document.querySelector('#arsenal b').textContent===u.T.arms[u.pick].name;});
      await p.tap('#arsenal [data-trigger=prev]');
      await p.waitForFunction(()=>tw.game.battle.driver.pick===0);
      assert.equal(await p.evaluate(()=>tw.game.battle.driver.T.gun.kind),'none');
      await finger('touchStart',{id:1,...a});
      await finger('touchMove',{id:1,x:a.x+32,y:a.y});
      await finger('touchStart',{id:1,x:a.x+32,y:a.y},{id:2,...at(.08)});
      await p.waitForFunction(()=>{
        const u=tw.game.battle.driver;
        return u.boosting && u.hand.turn>.4 && u.v>u.T.speed*1.35 && u.reserve<1 && u.roll>.05;
      });
      await finger('touchEnd');
      // The lever stays up without a thumb on it; the brake springs back.
      assert(await p.evaluate(()=>tw.game.battle.driver.hand.boost||tw.game.battle.driver.cooling));
      await finger('touchStart',{id:1,...at(.95)});
      await p.waitForFunction(()=>{const u=tw.game.battle.driver;return !u.boosting && u.hand.gas<0 && u.v<u.T.speed;});
      await finger('touchEnd');
      await p.waitForFunction(()=>{const u=tw.game.battle.driver;return u.hand.gas===0 && !u.cooling;});
      // Tilt: a phone leaning back is neutral, its right side down banks right,
      // its upper edge brought nearer climbs. The angles follow the screen.
      await p.tap('#gyro');
      await p.waitForFunction(()=>document.querySelector('#gyro').getAttribute('aria-pressed')==='true');
      const lean=(back,side)=>p.evaluate(([back,side])=>{
        const t=(screen.orientation?.angle||0)*Math.PI/180,b=back*Math.PI/180,r=side*Math.PI/180;
        const x=-Math.sin(r),y=Math.cos(r)*Math.cos(b),z=Math.cos(r)*Math.sin(b);
        const X=Math.cos(t)*x+Math.sin(t)*y,Y=-Math.sin(t)*x+Math.cos(t)*y;
        const beta=Math.asin(Y),gamma=Math.atan2(-X,z);
        // A phone reports without pause. A single burst would go stale on a slow renderer.
        const report=()=>{for(let i=0;i<16;i++)window.dispatchEvent(new DeviceOrientationEvent('deviceorientation',{alpha:0,beta:beta*180/Math.PI,gamma:gamma*180/Math.PI}));};
        clearInterval(window.leaning);report();window.leaning=setInterval(report,60);
      },[back,side]);
      await lean(50,0);
      await lean(50,25);
      await p.waitForFunction(()=>tw.game.battle.driver.hand.turn>.4);
      await lean(50,-25);
      await p.waitForFunction(()=>tw.game.battle.driver.hand.turn<-.4);
      await lean(31,0);
      await p.waitForFunction(()=>{const h=tw.game.battle.driver.hand;return h.climb>.3 && Math.abs(h.turn)<.1;});
      await p.tap('#gyro');
      await p.evaluate(()=>clearInterval(window.leaning));
      await p.waitForFunction(()=>tw.game.battle.driver.hand.climb===0);
      await p.keyboard.down('Shift');
      await p.waitForFunction(()=>tw.game.battle.driver.boosting);
      await p.keyboard.up('Shift');
      await p.keyboard.down('KeyZ');
      await p.waitForFunction(()=>tw.game.cam.projectionMatrix.elements[5]>2.8);
      await p.keyboard.up('KeyZ');
      await p.waitForFunction(()=>tw.game.cam.projectionMatrix.elements[5]<2.2);
    }else assert(await p.locator('#flightPower').isHidden());
    await p.tap('#nextUnit');
    await p.waitForFunction(id=>tw.game.battle.driver?.id!==id,u.id);
    await p.tap('#giveBack');
    await p.waitForFunction(()=>!tw.game.battle.driver && !tw.ar.firstPerson);
    if(domain==='air')assert.equal(await p.evaluate(()=>tw.ar.orb.taz),bearing,'restore air view');
    assert(await p.locator('#flightHud').isHidden());
    await p.tap('#pause');
    await p.waitForSelector('#sheet.on');
    await p.tap('#leave');
    await p.waitForFunction(()=>tw.state==='home');
    assert.deepEqual(errors,[]);
    console.log(id, Math.round(first.reduce((n,[,size])=>n+size,0)/1024)+' KiB',u.type,'国战、双指移动开火、切换、交还和退出通过');
  }
  await p.close();
}

async function check() {
  const browser = await chromium.launch(process.env.DESK_GPU ?
    {channel:'chromium',args:['--enable-gpu','--use-angle=d3d11','--disable-software-rasterizer','--ignore-gpu-blocklist']} :
    {args:['--enable-unsafe-swiftshader']});
  try {
    if (!part || part === 'domains') { await domains(browser); if (part) return; }
    const page = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
    const errors = [];
    page.setDefaultTimeout(30000);
    await page.addInitScript(() => { window.TW_TEST = { seed: 33 }; });
    const flip = async paused => {
      await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForSelector('#dwRotate');
      // Let the orientation listener run before switching back to landscape.
      await paused();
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
      await flip(() => page.waitForFunction(() => window.game.state().state === 'pause'));
      assert(!await page.isVisible('#changeMap'));
      if (file === files.image) {
        await click('#begin');
        await page.waitForFunction(() => window.game.state().state === 'play');
        await page.evaluate(() => {
          const m = window.game.match;
          m.wins[0] = 1;
          m.update([m.target,0],1);
        });
        await click('#changeMap');
        await page.waitForURL(/maps\.html\?target=squad/);
      }
      await page.goto(root + 'maps.html');
      await field.click();
      await click('#enter a[href*="army.html?map="]');
      await page.waitForFunction(() => window.twReady);
      await click('#virtual');
      await click('#wipe');
      await click('[data-k="ztz99a"] .add');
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
      await flip(() => page.waitForSelector('#sheet.on'));
      await page.goto(root);
      await page.waitForURL(root);
    }
    if (part && part !== 'tables') { assert.deepEqual(errors, []); console.log(part, '通过'); return; }
    // Preset tables still work independently of saved battlefields.
    await page.goto(root);
    await click('a[href="army.html"]');
    await page.waitForFunction(() => window.twReady);
    await click('#virtual');
    assert.equal(await page.locator('#shop .unit:not([data-country])').count(), 4);
    assert.equal(await page.locator('#shop .unit[data-country]').count(), 92);
    assert.equal(await page.locator('[data-c="common"],[data-group="common"]').count(),0);
    for(const nation of ['cn','us','ru','gb','fr','de','jp']){
      const squad=nation==='cn'?'squad':'squad_'+nation;
      assert.equal(await page.locator('#shop [data-group="'+nation+'"] [data-k="'+squad+'"]').count(),1);
    }
    for(const id of ['segol','centauro','biker','jammer','mlrs','pickup','flak','sau','rocket'])assert.equal(await page.locator('#shop [data-k="'+id+'"]').count(),0);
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
    const role = value => page.selectOption('#roleFilter', value);
    const visible = () => page.locator('#shop .cards [data-k]:visible').evaluateAll(list => list.map(e => e.dataset.k));
    const stats = await page.locator('#shop .cards .ratings').evaluateAll(list => Object.fromEntries(
      list.map(e => [e.closest('[data-k]').dataset.k, [...e.querySelectorAll('strong')].map(v => v.textContent)])));
    assert.equal(Object.keys(stats).length,92);
    assert(Object.values(stats).flat().every(v => v==='—' || Number(v)>0));
    assert.deepEqual(stats.mshorad,['53','95']);
    assert.deepEqual(stats.squad_jp,stats.squad);
    assert.deepEqual(stats.sam,['9','76']);
    await click('#wipe');
    assert(await page.isDisabled('#saveBuild'));
    await role('aa');
    assert((await visible()).includes('gepard'));
    await click('#country [data-c="us"]');
    assert.deepEqual(await visible(),['mshorad','patriot','sam_us']);
    await click('[data-k="mshorad"] .add');
    await role('jam');
    assert(await page.isVisible('#noMatches'));
    await click('#noMatches button');
    await role('jam');
    assert.deepEqual(await visible(),['krasukha']);
    await role('cover');
    assert((await visible()).includes('heavy'));
    await role('flight');
    assert((await visible()).includes('gj11'));
    await role('guns');
    assert((await visible()).includes('phl191'));
    await role('ground');
    await click('[data-k="squad"] .add');
    await click('#saveBuild');
    await page.fill('#name','防空小队');
    await click('#namer button');
    assert.equal(await page.textContent('#builds .pick span'),'防空小队');
    await click('#wipe');
    await click('[data-k="heavy"] .add');
    await page.reload();
    await page.waitForFunction(() => window.twReady);
    await click('#virtual');
    await click('#builds .pick');
    assert.deepEqual(await page.evaluate(() => tw.muster.army),{mshorad:1,squad:1});
    await click('#armySide [data-side="1"]');
    assert(!await page.isVisible('#saveBuild'));
    await click('#armySide [data-side="0"]');
    await click('#go');
    await page.waitForFunction(() => tw.state==='fight');
    // Enter the real settlement handler without waiting for combat to finish.
    await page.evaluate(() => tw.game.onEvent('over',{winner:0}));
    await click('#changeMap');
    await page.waitForURL(/maps\.html\?target=army/);
    await click('#tabs [data-tab="preset"]');
    await click('#list [data-id="cook"]');
    await click('#enter .go');
    await page.waitForFunction(() => window.twReady);
    await click('#virtual');
    assert.deepEqual(await page.evaluate(() => tw.muster.army),{mshorad:1,squad:1});
    await click('#go');
    await page.waitForFunction(() => tw.state==='fight');
    assert.equal(await page.evaluate(() => tw.surface.table),'cook');
    console.log('对地对空战力、用途与国别筛选、刷新后载入搭配、结算换图再战通过');
    assert.deepEqual(errors, []);
    console.log('两种玩法均已开战，扫描地图恢复通过');
    await page.close();
    await cameraCheck(browser, root);
  } finally {
    await browser.close();
  }
}

check().catch(error => { console.error(error); process.exitCode = 1; });
