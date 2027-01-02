// A browser leaves full screen whenever the page is replaced. So the address the player opens becomes a
// frame that stays, and every page of the game is loaded inside it: full screen survives each loading.
// Without full screen support (an iPhone), or under an automated check, pages stand alone as before.
(() => {
  const outer = (() => { try { return parent !== window && parent.DeskShell ? parent : null; } catch { return null; } })();
  const able = d => !!(d.fullscreenEnabled || d.webkitFullscreenEnabled);
  if (!outer && parent === window && able(document) && (!navigator.webdriver || window.DW_SHELL)) return become();

  const host = (outer || window).document, root = host.documentElement;
  const on = () => !!(host.fullscreenElement || host.webkitFullscreenElement);
  const state = outer ? outer.DeskShell : {};
  window.Full = {
    can: able(host), on,
    /** false when the player has left full screen on purpose: nothing but the button goes back to it */
    get welcome() { return !state.declined; },
    async enter() { state.declined = false; if (!on()) await (root.requestFullscreen ? root.requestFullscreen({ navigationUI: 'hide' }) : root.webkitRequestFullscreen()); },
    async exit() { state.declined = true; if (on()) await (host.exitFullscreen || host.webkitExitFullscreen).call(host); },
    toggle() { return on() ? this.exit() : this.enter(); },
    landscape() { return (outer || window).screen.orientation?.lock?.('landscape'); },
    /** calls back now and after every change, for as long as this page lives */
    watch(f) {
      const names = ['fullscreenchange', 'webkitfullscreenchange'];
      for (const n of names) host.addEventListener(n, f);
      addEventListener('pagehide', () => { for (const n of names) host.removeEventListener(n, f); });
      f();
    }
  };
  const ICON = out => '<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" style="display:block;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round"><path d="' +
    (out ? 'M2 6.5h4.5V2M16 6.5h-4.5V2M2 11.5h4.5V16M16 11.5h-4.5V16' : 'M6.5 2H2v4.5M11.5 2H16v4.5M6.5 16H2v-4.5M11.5 16H16v-4.5') + '"/></svg>';
  // Every [data-full] button is a full-screen switch: an icon at the right of the top edge.
  addEventListener('DOMContentLoaded', () => {
    if (Full.can && window.WarAssets) warSwitch();
    const L = [...document.querySelectorAll('[data-full]')];
    for (const b of L) { b.hidden = !Full.can; b.addEventListener('click', () => Full.toggle().catch(() => {})); }
    if (Full.can && L.length) Full.watch(() => { for (const b of L) { const name = on() ? '退出全屏' : '全屏'; b.innerHTML = ICON(on()); b.title = name; b.setAttribute('aria-label', name); } });
    outer?.DeskShell.sync(window, true);
  });
  /** the special operations draw their own menus: the switch takes their top right corner, and is gone during the action */
  function warSwitch() {
    const b = document.createElement('button');
    b.dataset.full = ''; b.hidden = true;
    b.style.cssText = 'position:fixed;right:calc(14px + env(safe-area-inset-right));top:calc(12px + env(safe-area-inset-top));z-index:99;width:40px;height:40px;padding:0;place-items:center;border:0;border-radius:4px;background:#0009;color:#fff;cursor:pointer';
    for (const n of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend']) b.addEventListener(n, e => e.stopPropagation());
    document.body.append(b);
    const look = { opacityProperty: true, visibilityProperty: true };
    setInterval(() => {
      const menu = [...document.querySelectorAll('[data-a=home]')].some(e => e.checkVisibility ? e.checkVisibility(look) : e.offsetParent);
      b.style.display = menu ? 'grid' : 'none';
      // What the menu itself keeps in that corner (the keys, a link) moves over.
      if (menu) for (const e of document.querySelectorAll('.keys:not([data-over]),.tell:not([data-over])')) {
        const box = e.getBoundingClientRect();
        if (box.width && box.left > innerWidth / 2 && box.top < 60) { e.dataset.over = ''; e.style.translate = '-48px 0'; }
      }
    }, 300);
  }
  if (!outer) return;
  outer.DeskShell.sync(window);
  const put = history.replaceState;
  history.replaceState = function (...a) { put.apply(this, a); outer.DeskShell.sync(window); };

  function become() {
    window.stop();
    document.documentElement.innerHTML = '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#0b110f"><link rel="icon" href="data:,"><style>html,body{margin:0;height:100%;overflow:hidden;background:#0b110f}iframe{position:fixed;inset:0;width:100%;height:100%;border:0}</style></head><body></body>';
    const frame = document.createElement('iframe');
    // After a reload the browser no longer knows the pages this frame had been through, and its Back does
    // nothing. The shell keeps them itself and, from the first touch, stands one step ahead to catch a Back.
    const KEY = 'dw-trail', keep = t => { try { sessionStorage.setItem(KEY, JSON.stringify(t.slice(-20))); } catch {} };
    let trail = [], again = performance.getEntriesByType('navigation')[0]?.type === 'reload', guard = false;
    if (again) try { trail = JSON.parse(sessionStorage.getItem(KEY)) || []; } catch {}
    const stand = () => { if (again && !guard && trail.length > 1) { guard = true; history.pushState(null, '', location.href); } };
    addEventListener('popstate', () => {
      if (!guard) return;
      guard = false; trail.pop(); keep(trail);
      if (trail.length) frame.contentWindow.location.replace(trail.at(-1));
    });
    frame.allow = 'fullscreen; camera; microphone; gyroscope; accelerometer; magnetometer; autoplay; gamepad; screen-wake-lock; clipboard-read; clipboard-write; web-share; xr-spatial-tracking';
    window.DeskShell = {
      declined: false,
      /** the page in the frame tells its address, and when its head is complete its title and viewport */
      sync(w, whole) {
        if (w.parent !== window) return;
        if (w.location.href !== location.href) history.replaceState(null, '', w.location.href);
        if (!whole) {
          const to = w.location.href;
          if (trail.at(-2) === to) trail.pop(); else if (trail.at(-1) !== to) trail.push(to);
          keep(trail);
          for (const n of ['pointerdown', 'keydown']) w.addEventListener(n, stand, { capture: true, once: true });
          return;
        }
        document.title = w.document.title;
        const v = w.document.querySelector('meta[name=viewport]')?.content;
        if (v) document.querySelector('meta[name=viewport]').content = v.replace(/,?\s*viewport-fit=cover/, '');
        w.focus();
      }
    };
    for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => { if (!document.fullscreenElement && !document.webkitFullscreenElement) DeskShell.declined = true; });
    frame.src = location.href;
    document.body.append(frame);
    addEventListener('focus', () => frame.contentWindow?.focus());
  }
})();
