// One local record per battlefield. Store only the selected frame and editable geometry.
window.Desk = (() => {
  const root = new URL('./', document.currentScript.src);
  const params = new URLSearchParams(location.search);
  const url = (page, options = {}) => {
    const u = new URL(page, root);
    for (const [key, value] of Object.entries(options)) if (value) u.searchParams.set(key, value);
    return u.href;
  };
  function transaction(mode, action) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('desk-war', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('fields', { keyPath: 'id', autoIncrement: true });
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result, tx = db.transaction('fields', mode);
        tx.onabort = () => reject(tx.error);
        const op = action(tx.objectStore('fields'));
        tx.oncomplete = () => resolve(op.result);
        db.close();
      };
    });
  }
  const load = id => transaction('readonly', s => s.get(Number(id)));
  const save = data => transaction('readwrite', s => s.put({ ...data, updated: Date.now() }));
  const list = () => transaction('readonly', s => s.getAll());
  const remove = id => transaction('readwrite', s => s.delete(id));

  const mobile = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  document.documentElement.classList.toggle('dw-mobile', mobile);
  async function fullscreen() {
    if (!mobile) return;
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.();
      await screen.orientation?.lock?.('landscape');
    } catch { /* Browser controls, including manual rotation, remain available. */ }
  }
  addEventListener('DOMContentLoaded', () => {
    if (!mobile || document.body.classList.contains('dw-lobby')) return;
    const cover = document.createElement('div');
    cover.id = 'dwRotate';
    cover.innerHTML = '<div><span aria-hidden="true">↻</span><strong>请横屏游玩</strong><p>将手机横过来，双手操控战场</p><button>尝试全屏</button></div>';
    document.body.append(cover);
    cover.querySelector('button').onclick = fullscreen;
    cover.querySelector('button').hidden = !document.fullscreenEnabled;
    document.addEventListener('click', event => {
      if (event.target.closest('#virtual,#play,#go,#original,#deploy,#begin,#record')) fullscreen();
    }, true);
  });
  return { params, url, load, list, save, remove, mobile };
})();
