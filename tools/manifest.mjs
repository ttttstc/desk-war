#!/usr/bin/env node
// tools/manifest.mjs — 让 manifest.json 与 mirror/ 一致：更新大小和 sha256，登记新增文件（local），移除已删除文件。
// 首次改动源站原文件时保留 originalSha256 并标记 patched；改动说明用 --why "说明" 写入本次首次改动的文件。
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), MIRROR = path.join(ROOT, 'mirror');
const file = path.join(ROOT, 'manifest.json'), manifest = JSON.parse(await readFile(file, 'utf8'));
const at = process.argv.indexOf('--why'), why = at > 0 ? process.argv[at + 1] : '界面重构、地形战术与桌面场景';
const known = new Map(manifest.files.map(f => [f.path, f])), files = [], n = { added: 0, changed: 0, removed: 0 };
for (const e of await readdir(MIRROR, { withFileTypes: true, recursive: true })) {
  if (!e.isFile()) continue;
  const full = path.join(e.parentPath, e.name), p = path.relative(MIRROR, full).split(path.sep).join('/'), buf = await readFile(full);
  const sha256 = createHash('sha256').update(buf).digest('hex'), old = known.get(p); known.delete(p);
  if (!old) { files.push({ path: p, bytes: buf.length, sha256, local: true }); n.added++; continue; }
  if (old.sha256 !== sha256) {
    n.changed++;
    if (!old.local && !old.patched) Object.assign(old, { patched: true, originalSha256: old.sha256, patchWhy: why });
    old.bytes = buf.length; old.sha256 = sha256;
  }
  files.push(old);
}
n.removed = known.size;
files.sort((a, b) => a.path.localeCompare(b.path));
manifest.files = files; manifest.totals = { files: files.length, bytes: files.reduce((s, f) => s + f.bytes, 0) };
await writeFile(file, JSON.stringify(manifest, null, 1));
console.log(`${files.length} 个文件，${(manifest.totals.bytes / 1048576).toFixed(2)} MiB；新增 ${n.added}，更新 ${n.changed}，移除 ${n.removed}`, [...known.keys()].join(' '));
