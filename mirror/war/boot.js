// Only the three standalone pages include this file. Start their network work
// after the worker can see it, including a direct visit from a bookmark.
(() => {
  const boot = new URL(document.currentScript.src);
  const script = new URL('sw.js', boot);
  script.search = boot.search;
  async function control() {
    const sw = navigator.serviceWorker;
    if (!sw || sw.controller?.scriptURL === script.href) return;
    await sw.register(script, {updateViaCache: 'none'});
    await new Promise(resolve => {
      const done = () => {
        clearTimeout(timer);
        sw.removeEventListener('controllerchange', done);
        resolve();
      };
      const timer = setTimeout(done, 1500);
      sw.addEventListener('controllerchange', done);
      if (sw.controller?.scriptURL === script.href) done();
    });
  }
  const ready = Promise.race([
    control().catch(() => {}), new Promise(resolve => setTimeout(resolve, 1500))
  ]);
  const request = window.fetch.bind(window);
  // The games capture fetch during module initialization and some also wrap it.
  window.fetch = (...args) => ready.then(() => request(...args));

  async function read(url) {
    const r = await window.fetch(url);
    if (!r.ok) throw new Error(url + ' HTTP ' + r.status);
    return r;
  }

  // Decode one compressed ES module, even on a static host without gzip headers.
  // All three engines already require DecompressionStream for their own assets.
  async function run(path) {
    const response = await read(path);
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    const js = await new Response(stream, {headers: {'Content-Type': 'text/javascript'}}).blob();
    const url = URL.createObjectURL(js);
    try { await import(url); } finally { URL.revokeObjectURL(url); }
  }
  const inflate = r => new Response(r.body.pipeThrough(new DecompressionStream('deflate')));
  async function decode(response, [, , mesh, layout]) {
    if (!mesh) return inflate(response);
    const [skin, geometry] = await Promise.all([
      inflate(response).arrayBuffer(),
      read('a/' + mesh).then(r => inflate(r).arrayBuffer())
    ]);
    const data = new Uint8Array(skin), shared = new Uint8Array(geometry);
    const out = new Uint8Array(data.length + shared.length);
    let at = 0, used = 0;
    for (const [offset, length] of layout) {
      out.set(data.subarray(at - used, offset - used), at);
      out.set(shared.subarray(used, used + length), offset);
      at = offset + length;
      used += length;
    }
    out.set(data.subarray(at - used), at);
    return new Response(out);
  }

  function lighting(bytes) {
    const n = bytes.length/12;
    const words = new Uint32Array(n*4);
    for (let c = 0; c < 3; c++) {
      const offset = c*4*n;
      let last = 0;
      for (let i = 0; i < n; i++) {
        const j = offset+i;
        last = (last + (bytes[j] | bytes[j+n]<<8 | bytes[j+2*n]<<16 | bytes[j+3*n]<<24)) >>> 0;
        words[i*4+c] = last;
        if (!c) words[i*4+3] = 0x3f800000;
      }
    }
    return new Float32Array(words.buffer);
  }
  window.WarAssets = {run,decode,lighting};
})();
