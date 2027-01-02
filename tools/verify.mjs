#!/usr/bin/env node
// tools/verify.mjs — 校验 mirror/ 与 manifest.json 一致（sha256 + 字节数 + 无多余文件），并做离线引用审计
import { readFile, readdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIRROR = path.join(ROOT, 'mirror');
const manifest = JSON.parse(await readFile(path.join(ROOT, 'manifest.json'), 'utf8'));
const sha = b => createHash('sha256').update(b).digest('hex');

let bad = 0, ok = 0, bytes = 0;
const listed = new Set(manifest.files.map(f => f.path));
for (const f of manifest.files) {
  const p = path.join(MIRROR, f.path);
  try {
    const buf = await readFile(p);
    bytes += buf.length;
    if (buf.length !== f.bytes || sha(buf) !== f.sha256) { bad++; console.log('MISMATCH', f.path, buf.length, f.bytes); } else ok++;
  } catch (e) { bad++; console.log('MISSING ', f.path); }
}
// 目录里多出来的文件
const walk = async d => { const out = []; for (const e of await readdir(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) out.push(...await walk(p)); else out.push(path.relative(MIRROR, p).split(path.sep).join('/')); } return out; };
const actual = await walk(MIRROR);
const extra = actual.filter(p => !listed.has(p));
if (extra.length) { console.log('EXTRA (不在 manifest):', extra.length, extra.slice(0, 20)); bad += extra.length; }
console.log(`文件校验: ${ok}/${manifest.files.length} 通过，${(bytes / 1048576).toFixed(2)} MB，异常 ${bad}，缺失登记 ${manifest.absent.length} 条`);

// 离线引用审计
const audit = [];
const read = p => readFile(path.join(MIRROR, p), 'utf8');
const launcher = await read('index.html');
const idx = await read('army.html');
const desk = await read('desk-battle/index.html');
audit.push(['双玩法入口与返回链接', launcher.includes('href="army.html"') && launcher.includes('href="desk-battle/"') && [idx, desk].every(page => page.includes('href="../"'))]);
const warRoutes = ['polar/', 'gunship/?ac130', 'gunship/?campaign=convoy', 'sniper/', 'submarine/?campaign'];
audit.push(['大厅直达五种作战模式', warRoutes.every(route =>
  launcher.includes('href="war/' + route + '"') && listed.has('war/' + route.split('?')[0] + 'index.html'))]);
audit.push(['作战模式资源及返回大厅', (await read('war/index.html')).includes("location.replace('../')") &&
  ['boot.js', 'sw.js', 'joint.js'].every(file => listed.has('war/' + file))]);
audit.push(['小队图片和视频导入', desk.includes('accept="image/*,video/*') && desk.includes('DeskVision.analyze(inputs')]);
const library = await read('maps.html');
audit.push(['两种玩法共用战场库', [idx, desk, launcher].every(html => html.includes('maps.html') && html.includes('desk.js') && html.includes('desk.css')) && library.includes('Desk.list()') && desk.includes('Desk.save(') && (await read('9/js/main.js')).includes('Desk.load(')]);
const imp = idx.match(/"three":\s*"([^"]+)"/);
audit.push(['importmap three → ' + imp?.[1], !!imp && !/^https?:/.test(imp[1]) && await stat(path.join(MIRROR, '9', imp[1])).then(() => true, () => false)]);
const ar = await read('9/js/ar.js');
audit.push(['ar.js ENGINE → 本地 vendor/xr.js', ar.includes("new URL('../vendor/xr.js', import.meta.url).href")]);
for (const f of ['xr.js', 'xr-slam.js', 'three.module.min.js']) audit.push(['9/vendor/' + f + ' 存在', await stat(path.join(MIRROR, '9/vendor', f)).then(() => true, () => false)]);
// 游戏自身文件里不应再有任何 CDN 引用；vendor/ 是 8th Wall 官方原样二进制，里面残留的只是本游戏用不到的可选能力
// （draco 解码 worker、WebXR 手柄手模、旧版 GLTFLoader），仅作提示不算失败。
const residual = [], vendorHints = new Set();
for (const p of actual) {
  if (!/\.(html|js|json|css)$/.test(p)) continue;
  const t = await read(p);
  for (const m of t.matchAll(/https?:\/\/[^\s'"`)<>]+/g)) {
    const u = m[0];
    if (!/cdn\.jsdelivr\.net|cdn\.8thwall\.com|rawgit/.test(u)) continue;
    if (p.startsWith('9/vendor/')) vendorHints.add(u.replace(/\$\{[^}]+\}/g, '${…}')); else residual.push(p + ': ' + u);
  }
}
audit.push(['游戏自身文件无 CDN 残留引用', residual.length === 0]);
if (residual.length) console.log('CDN 残留:', residual.slice(0, 10));
if (vendorHints.size) console.log('提示：vendor 内 8th Wall 官方代码里的可选外部地址（本游戏不调用）:', [...vendorHints].join('  |  '));
for (const [k, v] of audit) { console.log((v ? 'OK   ' : 'FAIL ') + k); if (!v) bad++; }
// 记录在案的缺失（预期 404）
if (manifest.absent.length) console.log('登记缺失（原站即 404）:', manifest.absent.map(a => a.path).join(', '));
console.log(bad ? `校验失败：${bad} 项异常` : '校验全部通过 ✔');
process.exit(bad ? 1 : 0);
