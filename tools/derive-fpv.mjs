#!/usr/bin/env node
// tools/derive-fpv.mjs — 补齐源站缺失的 4 个 FPV 资源：9/models/fpv.json + fpv_{a,n,m}.webp（幂等）
//
// 背景：TYPES 里有 fpv（FPV drone），但源站 9/models/fpv.* 是 404（v1–v12 各版本都没有这个文件）——
// 源站本来就不给 FPV 无人机单独建模，而是在 game.js 里拿 hornet 无人机整体缩放来画：
//   u.type === 'fpv' ? this.mini ||= { ...this.lib.hornet, k: TYPES.fpv.size / TYPES.hornet.size } : ...
//   buildVehicle(): if (M.k) body.scale.setScalar(M.k)
// 所以按源站自己的同一条规则从 hornet 派生：
//   - fpv_{a,n,m}.webp：与 hornet_{a,n,m}.webp 逐字节相同（直接复制）
//   - fpv.json：几何数据（p / nr / uv / i …）原样，只把 size、pivots、各部件 ext 统一乘以
//     k = TYPES.fpv.size / TYPES.hornet.size（loadModels 不读 k，所以比例预先乘进元数据；
//     单独加载 fpv.json 得到的就是 TYPES.fpv.size 大小的无人机）
// manifest.json：4 条从 absent 移入 files，带 derived / derivedFrom / derivedK 标记，totals 重算。
import { readFile, writeFile, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIRROR = path.join(ROOT, 'mirror');
const MODELS = path.join(MIRROR, '9', 'models');
const sha = b => createHash('sha256').update(b).digest('hex');
const OUT = ['9/models/fpv.json', '9/models/fpv_a.webp', '9/models/fpv_m.webp', '9/models/fpv_n.webp'];

// 1) 从源站代码里取两个尺寸（battle.js 的 TYPES）
const battle = await readFile(path.join(MIRROR, '9', 'js', 'battle.js'), 'utf8');
const sizeOf = name => {
  const m = battle.match(new RegExp(`^\\s+${name}: \\{[^\\n]*?\\bsize:\\s*([0-9.]+)`, 'm'));
  if (!m) throw new Error(`TYPES.${name} 里找不到 size`);
  return +m[1];
};
const k = sizeOf('fpv') / sizeOf('hornet');
const r9 = x => Math.round(x * k * 1e9) / 1e9;                 // 乘 k 后保留 9 位小数，去掉浮点尾巴

// 2) fpv.json = hornet.json 缩放元数据（几何原样）
const H = JSON.parse(await readFile(path.join(MODELS, 'hornet.json'), 'utf8'));
const fpv = {
  ...H,
  size: H.size.map(r9),
  pivots: Object.fromEntries(Object.entries(H.pivots).map(([n, p]) => [n, p.map(r9)])),
  parts: Object.fromEntries(Object.entries(H.parts).map(([n, p]) => [n, { ...p, ext: r9(p.ext) }])),
};
await writeFile(path.join(MODELS, 'fpv.json'), JSON.stringify(fpv));
for (const s of ['_a', '_n', '_m']) await copyFile(path.join(MODELS, `hornet${s}.webp`), path.join(MODELS, `fpv${s}.webp`));

// 3) manifest：absent → files（derived 标记）
const manifestPath = path.join(ROOT, 'manifest.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
manifest.files = manifest.files.filter(f => !OUT.includes(f.path));
manifest.absent = manifest.absent.filter(a => !OUT.includes(a.path));
for (const p of OUT) {
  const buf = await readFile(path.join(MIRROR, p));
  const fromHornet = p.endsWith('.json') ? '9/models/hornet.json' : '9/models/hornet' + p.slice('9/models/fpv'.length);
  manifest.files.push({
    path: p, url: manifest.source + p, bytes: buf.length, sha256: sha(buf),
    derived: true, derivedFrom: fromHornet, derivedK: p.endsWith('.json') ? k : undefined,
    derivedWhy: p.endsWith('.json')
      ? '源站 404：按源站 game.js 的 fpv 画法（hornet 整体乘 k = TYPES.fpv.size / TYPES.hornet.size）派生；几何同 hornet.json，size/pivots/ext 已乘 k'
      : '源站 404：与 hornet' + p.slice('9/models/fpv'.length) + ' 逐字节相同（FPV 无人机沿用 hornet 贴图）',
  });
}
manifest.files.sort((a, b) => a.path.localeCompare(b.path));
manifest.totals = { files: manifest.files.length, bytes: manifest.files.reduce((s, f) => s + f.bytes, 0) };
await writeFile(manifestPath, JSON.stringify(manifest, null, 1).replace(/\n/g, '\r\n'));

const jb = (await readFile(path.join(MODELS, 'fpv.json'))).length;
console.log(`k = ${sizeOf('fpv')} / ${sizeOf('hornet')} = ${k}`);
console.log(`fpv.json  ${jb} B  size=${JSON.stringify(fpv.size)}  pivots=${JSON.stringify(fpv.pivots)}`);
console.log(`fpv_a/fpv_n/fpv_m.webp = hornet 同名贴图`);
console.log(`manifest: files=${manifest.totals.files} bytes=${manifest.totals.bytes} absent=${manifest.absent.length}`);
