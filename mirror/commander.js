// The offline provider is a device profile, never a verified channel identity.
(() => {
  const key = 'dw.commander.1';
  const read = () => {
    try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
  };
  const today = () => new Date(Date.now()+28800000).toISOString().slice(0,10);
  const session = read().session;
  const active = () => !!session && read().session === session;
  const level = xp => Math.min(30, 1 + Math.floor(xp / 300));
  const tiers = [50,100,200,300];
  const budget = base => {
    const row = [[0,0,0,0],[0,1,3,4],[1,2,6,9],[1,3,9,13],[2,5,12,18],[2,6,14,21],[3,8,16,24]];
    return base + (active() ? row[Math.floor(level(read().xp)/5)][tiers.indexOf(base)] || 0 : 0);
  };
  function save(p) {
    try { localStorage.setItem(key, JSON.stringify(p)); return true; }
    catch { return false; }
  }
  function update(change) {
    const p=read();
    if (!session || p.session!==session || !change(p)) return false;
    return save(p);
  }
  function checkIn(p) {
    if (p.login===today()) return false;
    p.login=today(); p.points+=30; return true;
  }
  const signedIn=update(checkIn);
  const settled=new WeakSet();
  function finish(match,win,chapter='') {
    if (!match || settled.has(match)) return '';
    settled.add(match);
    let note;
    const ok=update(p=>{
      const day=today(), first=win && p.victory!==day, clear=win && chapter && !p.chapters.includes(chapter);
      const points=(win?20:5)+(first?30:0)+(clear?50:0), xp=win?60:25;
      if(first)p.victory=day;
      if(clear)p.chapters.push(chapter);
      p.points+=points;p.xp+=xp;
      note='经验 +'+xp+' · 战功 +'+points+(first?'（首胜）':'')+(clear?'（首通）':'');
      return true;
    });
    return ok ? note : active()?'档案保存失败':'';
  }
  function spend(cost,rescue=false) {
    return update(p=>{
      if(!Number.isInteger(cost)||cost<=0||p.points<cost || rescue && p.rescue===today())return false;
      p.points-=cost;
      if(rescue)p.rescue=today();
      return true;
    });
  }
  // Channel adapters must exchange a code on a trusted server. No simulated ad completion.
  // Platform login returns a one-use authorization code. Ad order settlement belongs on the server.
  // Supported channels: taptap, wechat, douyin, harmony.
  // Placements: battle_reinforcement, veteran_rescue, battle_profit_double.
  const platform=window.DeskPlatform ?? {
    login: async channel => null,
    available: placement => false,
    showRewarded: async (placement,orderId) => 'unavailable'
  };
  window.Commander={active,budget,finish,spend,platform,
    points:()=>active()?read().points:0,
    canRescue:()=>active() && read().rescue!==today(),
    scope:session?'local.':''
  };
  addEventListener('storage',e=>{
    if((!e.key || e.key===key) && read().session!==session && document.querySelector('#profile'))location.reload();
  });
  addEventListener('pageshow',e=>{
    if(e.persisted && (document.querySelector('#profile') || read().session!==session))location.reload();
  });
  addEventListener('DOMContentLoaded',()=>{
    const button=document.querySelector('#profile');
    if(!button)return;
    const p=read(), logged=active(), lv=level(p.xp||0);
    const message=document.querySelector('#profileNote');
    button.textContent=logged?'指挥官 Lv.'+lv+' · '+p.points+' 战功':'登录本机档案';
    message.textContent=logged ? (signedIn?'今日登录 +30 战功 · ':'')+(lv===30?'已满级':'经验 '+p.xp%300+' / 300') : '游客可直接开战，不累计战功与奖励';
    button.onclick=()=>{
      const d=document.querySelector('#profileDialog');
      d.querySelector('h2').textContent=logged?'指挥官 Lv.'+lv:'本机档案';
      d.querySelector('p').textContent=logged?
        '战功 '+p.points+' · 编队额度 '+tiers.map(budget).join(' / ')+'\n每日登录 +30，首胜额外 +30。胜利 +20，失利 +5，战役首次通关额外 +50。\n退出后进度保留在此浏览器。':
        '登录后开始累计经验和战功，每日登录获得 30 战功。\n本机共用一个档案，仅保存在此浏览器。清除网站数据会丢失进度。';
      const confirm=d.querySelector('#switchProfile');
      confirm.textContent=logged?'退出登录':'登录本机档案';
      confirm.onclick=()=>{
        const data=read();
        if(logged)delete data.session;
        else {
          if(!data.chapters)Object.assign(data,{points:0,xp:0,chapters:[]});
          data.session=Date.now().toString(36);
        }
        if(save(data))location.reload();
        else message.textContent='浏览器无法保存档案，请允许网站存储后重试';
        d.close();
      };
      d.showModal();
    };
  });
})();
