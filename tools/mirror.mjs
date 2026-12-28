#!/usr/bin/env node
// tools/mirror.mjs — 下载 Table Wars（线上 v9 部署）的全部静态资源到 mirror/，并生成 manifest.json
// 用法：node tools/mirror.mjs            （需要走系统代理时：NODE_USE_ENV_PROXY=1 node tools/mirror.mjs）
// 说明：站点按版本目录存放（.../table-wars/9/...），线上 WordPress 页 iframe 指向 index.html?v=9。
//       注意 query 必须带 v=9：不带 query 或 ?v=4 时 CDN 仍返回 12-25 的旧版 v4 页面。
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIRROR = path.join(ROOT, 'mirror');
const SITE = 'https://dl.greenlightdash.pro/forge/live/table-wars/';
const VER = '9/';
const ENTRY = 'index.html?v=9';                       // 唯一入口：线上 WP 页 iframe 的 src
const VENDOR = '9/vendor/';                           // 离线化后放 CDN 依赖的位置
const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.183.0/build/three.module.min.js';
const XR_BASE = 'https://cdn.jsdelivr.net/npm/@8thwall/engine-binary@1.0.0/dist/';
const CONCURRENCY = 6;

const items = new Map();   // dest(rel, posix) -> { url, optional?, why? }
const add = (dest, url, opt = {}) => { if (!items.has(dest)) items.set(dest, { url, ...opt }); };
const site = rel => SITE + rel;

// 增量：manifest.json 已有且磁盘文件 sha256 对得上（含已打补丁状态）的条目不再重下
let prev = new Map();
try { prev = new Map(JSON.parse(await readFile(path.join(ROOT, 'manifest.json'), 'utf8')).files.map(f => [f.path, f])); } catch { }
const upToDate = async (dest, url) => { const e = prev.get(dest); if (!e || e.url !== url) return false; try { const b = await readFile(path.join(MIRROR, dest)); return b.length === e.bytes && sha256(b) === e.sha256; } catch { return false; } };

// ---------- 1. 入口页 + JS 模块图 ----------
async function fetchBuf(url) {
  let lastErr;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(120000) });
      if (r.status === 404) return { status: 404 };
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return { status: r.status, buf: Buffer.from(await r.arrayBuffer()) };
    } catch (e) { lastErr = e; await new Promise(r => setTimeout(r, 800 * (i + 1))); }
  }
  throw lastErr;
}
const sha256 = b => createHash('sha256').update(b).digest('hex');

const src = new Map();                                 // dest -> text（供后续解析）
{
  const url = site(ENTRY);
  const r = await upToDate('army.html', url) ? { status: 200, buf: await readFile(path.join(MIRROR, 'army.html')) } : await fetchBuf(url);
  if (r.status !== 200) throw new Error('entry ' + r.status);
  const html = r.buf.toString('utf8');
  if (!html.includes('<base href="9/">')) throw new Error('线上入口不再是 v9 部署，脚本需更新');
  src.set('army.html', html);
  items.set('army.html', { url: site(ENTRY), buf: r.buf });
}
const importRe = /(?:from\s*|import\s*\(\s*|import\s+)['"]((?:\.\/|\.\.\/)[^'"]+\.js)['"]|new\s+(?:Shared)?Worker\(\s*new\s+URL\(\s*['"]([^'"]+)['"]/g;
const crawl = async rel => {
  if (src.has(rel) || prev.get(rel)?.local) return;
  const url = site(rel);
  const r = await upToDate(rel, url) ? { status: 200, buf: await readFile(path.join(MIRROR, rel)) } : await fetchBuf(url);
  if (r.status !== 200) { console.log('  [404] 模块缺失，跳过：' + rel); return; }
  const txt = r.buf.toString('utf8');
  src.set(rel, txt); items.set(rel, { url: site(rel), buf: r.buf });
  const base = 'https://x/' + rel;
  let m; importRe.lastIndex = 0;
  while ((m = importRe.exec(txt))) {
    const t = m[1] || m[2];
    const abs = new URL(t, base);
    if (abs.host !== 'x') { console.log('  [外部引用]', rel, '->', t); continue; }
    const dep = abs.pathname.slice(1);
    if (!src.has(dep)) await crawl(dep);
  }
};
await crawl(VER + 'js/main.js');

// ---------- 2. 从源码/清单推导其余资源 ----------
const battle = src.get(VER + 'js/battle.js') || '';
const typesBlock = (battle.match(/export const TYPES = \{([\s\S]*?)\n\};/) || [, ''])[1];
const types = [...typesBlock.matchAll(/^  ([a-z0-9_]+):\s*\{/gm)].map(m => m[1]);
const modelNames = [...new Set([...types, 'jet', 'soldier'])].filter(n => n !== 'squad');   // squad/operator/... 是步兵，不是模型名
for (const n of modelNames) {
  add(`${VER}models/${n}.json`, site(`${VER}models/${n}.json`), { optional: n === 'fpv' });
  const texs = n === 'soldier' ? ['_a'] : ['_a', '_n', '_m'];
  for (const t of texs) add(`${VER}models/${n}${t}.webp`, site(`${VER}models/${n}${t}.webp`), { optional: n === 'fpv' });
}

const tableJs = src.get(VER + 'js/table.js') || '';
const tables = JSON.parse((tableJs.match(/TABLES = (\[[^\]]*\])/) || [, '[]'])[1].replace(/'/g, '"'));
for (const t of tables) for (const f of ['table.json', 'shape.bin', 'near.webp', 'near-s.webp', 'gloss.webp', 'metal.webp', 'far.webp', 'env.webp', 'grain.webp'])
  add(`${VER}tables/${t}/${f}`, site(`${VER}tables/${t}/${f}`));

const audioJs = src.get(VER + 'js/audio.js') || '';
for (const n of JSON.parse((audioJs.match(/const FILES = (\[[^\]]*\])/) || [, '[]'])[1].replace(/'/g, '"')))
  add(`${VER}snd/${n}.mp3`, site(`${VER}snd/${n}.mp3`));

for (const f of ['depth.json', 'depth-0.bin', 'depth-1.bin']) add(`${VER}lib/${f}`, site(`${VER}lib/${f}`));

{ // fx.json 的贴图清单
  const r = await fetchBuf(site(`${VER}fx/fx.json`));
  if (r.status !== 200) throw new Error('fx.json ' + r.status);
  src.set(`${VER}fx/fx.json`, r.buf.toString('utf8')); items.set(`${VER}fx/fx.json`, { url: site(`${VER}fx/fx.json`), buf: r.buf });
  const fx = JSON.parse(r.buf.toString('utf8'));
  for (const d of Object.values(fx)) {
    if (d?.file) add(`${VER}fx/${d.file}`, site(`${VER}fx/${d.file}`));
    if (d?.mv?.file) add(`${VER}fx/${d.mv.file}`, site(`${VER}fx/${d.mv.file}`));
  }
}

{ // ui/ 下被 代码 或 index.html 引用的图片/视频
  const uiRe = /ui\/[a-z0-9._-]+\.(?:webp|png|jpe?g|svg|mp4|webm)/gi;
  const found = new Set();
  for (const t of [src.get('army.html'), ...src.values()]) for (const m of (t || '').matchAll(uiRe)) found.add(m[0]);
  for (const f of found) add(`${VER}${f}`, site(`${VER}${f}`));
}

// CDN 依赖 → 9/vendor/
add(VENDOR + 'three.module.min.js', THREE_URL, { vendor: true });
add(VENDOR + 'three.core.min.js', THREE_URL.replace('three.module.min.js', 'three.core.min.js'), { vendor: true });   // three.module.min.js 内部 import "./three.core.min.js"
add(VENDOR + 'xr.js', XR_BASE + 'xr.js', { vendor: true });
add(VENDOR + 'xr-slam.js', XR_BASE + 'xr-slam.js', { vendor: true });   // xr.js 运行时按自身目录 import "./xr-slam.js"

// ---------- 3. 并发下载 ----------
const queue = [...items.entries()].filter(([, v]) => !v.buf);
const manifest = { source: SITE, entry: ENTRY, version: 'v9', mirroredAt: new Date().toISOString(), files: [], absent: [] };
let done = 0, bytes = 0;
const persist = async (dest, buf, url) => {
  const out = path.join(MIRROR, dest);
  await mkdir(path.dirname(out), { recursive: true });
  await writeFile(out, buf);
  const rel = dest.split(path.sep).join('/'), h = sha256(buf), pe = prev.get(rel);
  manifest.files.push(pe && pe.url === url && pe.sha256 === h ? pe : { path: rel, url, bytes: buf.length, sha256: h });
  bytes += buf.length;
};
for (const [dest, v] of items) if (v.buf) await persist(dest, v.buf, v.url);
console.log(`源码/清单阶段：${manifest.files.length} 个文件，${(bytes / 1048576).toFixed(2)} MB`);
async function worker() {
  while (queue.length) {
    const [dest, v] = queue.shift();
    if (await upToDate(dest, v.url)) { const e = prev.get(dest); manifest.files.push(e); bytes += e.bytes; done++; continue; }   // 已有且一致：直接沿用旧条目（含 patched 标记）
    const r = await fetchBuf(v.url).catch(e => ({ error: e }));
    done++;
    if (r.error) { manifest.absent.push({ path: dest, url: v.url, error: String(r.error?.message || r.error), optional: !!v.optional }); console.log(`[FAIL ${done}] ${dest} ${r.error?.message || r.error}`); continue; }
    if (r.status === 404) { manifest.absent.push({ path: dest, url: v.url, status: 404, optional: !!v.optional }); console.log(`[404  ${done}] ${dest}${v.optional ? ' (预期缺失)' : '  <-- 非预期！'}`); continue; }
    await persist(dest, r.buf, v.url);
    if (done % 10 === 0 || r.buf.length > 2e6) console.log(`[${done}/${queue.length + done}] ${dest} ${(r.buf.length / 1048576).toFixed(2)} MB`);
  }
}
const t0 = Date.now();
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
// Keep local modules and the shared map library outside the upstream download graph.
for (const [rel, entry] of prev) {
  if (!entry.local) continue;
  if (!await upToDate(rel, entry.url)) throw new Error('请检查本地玩法文件及清单：' + rel);
  manifest.files.push(entry);
  bytes += entry.bytes;
}
manifest.files.sort((a, b) => a.path.localeCompare(b.path));
manifest.totals = { files: manifest.files.length, bytes };
await writeFile(path.join(ROOT, 'manifest.json'), JSON.stringify(manifest, null, 1));
console.log(`完成：${manifest.files.length} 个文件，${(bytes / 1048576).toFixed(2)} MB，缺失 ${manifest.absent.length} 条，用时 ${((Date.now() - t0) / 1000).toFixed(0)}s`);
console.log('缺失清单：', manifest.absent.map(a => a.path + (a.optional ? '(opt)' : '')).join(', '));
