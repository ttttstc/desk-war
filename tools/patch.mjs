#!/usr/bin/env node
// tools/patch.mjs — 给 mirror/ 打最小离线补丁（幂等）：把两处 CDN 引用改成 9/vendor/ 下的本地副本
//  1) army.html 的 importmap: three → ./vendor/three.module.min.js
//  2) 9/js/ar.js 的 ENGINE 常量: 8th Wall engine-binary → ../vendor/xr.js（xr.js 会再按自身目录 import ./xr-slam.js）
// 被改文件的原版存到 original/ 便于对照；manifest.json 记录 patched 标记与改前/改后 sha256。
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIRROR = path.join(ROOT, 'mirror');
const ORIG = path.join(ROOT, 'original');
const sha = b => createHash('sha256').update(b).digest('hex');

export const PATCHES = [
  {
    file: 'army.html',
    from: '"three": "https://cdn.jsdelivr.net/npm/three@0.183.0/build/three.module.min.js"',
    to: '"three": "./vendor/three.module.min.js"',
    why: 'importmap 的 three 指向本地 9/vendor/three.module.min.js',
  },
  {
    file: '9/js/ar.js',
    from: "export const ENGINE = 'https://cdn.jsdelivr.net/npm/@8thwall/engine-binary@1.0.0/dist/xr.js';",
    to: "export const ENGINE = new URL('../vendor/xr.js', import.meta.url).href;",
    why: '8th Wall 引擎脚本指向本地 9/vendor/xr.js（同目录的 xr-slam.js 随之为本地）',
  },
];

const manifestPath = path.join(ROOT, 'manifest.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
let changed = 0;
for (const p of PATCHES) {
  const mf = path.join(MIRROR, p.file), of = path.join(ORIG, p.file === 'army.html' ? 'index.html' : p.file);
  let text = await readFile(mf, 'utf8');
  const entry = manifest.files.find(f => f.path === p.file);
  if (!entry) throw new Error(`manifest 缺少 ${p.file}，先运行 tools/mirror.mjs`);
  if (text.includes(p.from)) {                               // 未打补丁 → 先留原版
    await mkdir(path.dirname(of), { recursive: true });
    await writeFile(of, text);
    text = text.replace(p.from, p.to);
    await writeFile(mf, text);
    const buf = Buffer.from(text);
    entry.patched = true; entry.originalSha256 = entry.sha256; entry.sha256 = sha(buf); entry.bytes = buf.length; entry.patchWhy = p.why;
    changed++; console.log('已打补丁:', p.file, '—', p.why);
  } else if (text.includes(p.to)) {                            // 已打过
    if (!entry.patched) { entry.patched = true; entry.originalSha256 = entry.originalSha256 || entry.sha256; entry.sha256 = sha(Buffer.from(text)); entry.bytes = Buffer.byteLength(text); entry.patchWhy = p.why; changed++; }
    let hasOrig = true; try { await stat(of); } catch { hasOrig = false; }
    console.log(`已是补丁状态: ${p.file}（original/ 备份${hasOrig ? '存在' : '缺失'}）`);
  } else {
    throw new Error(`${p.file} 既不含原始片段也不含补丁片段，无法识别：${p.from.slice(0, 60)}…`);
  }
}
if (changed) await writeFile(manifestPath, JSON.stringify(manifest, null, 1));
console.log('patch 完成，变更文件数:', changed);
