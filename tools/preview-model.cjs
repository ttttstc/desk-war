#!/usr/bin/env node
// tools/preview-model.cjs — 单模型预览：不开整局，几秒出一张截图，给建模和材质调整用。
// 先起 node tools/serve.mjs 8787，再：
//   node tools/preview-model.cjs <型号> <输出.png> [--eye x,y,z] [--at x,y,z] [--fov 50] [--thrust 0..1] [--size 960x540] [--proto]
// 坐标以机体/舰体长度为 1：x 朝机头，y 朝上，z 朝右。--proto 用 docs/handoff/prototype 里的高模原型代替现有模型（目前只有 j20）。
const fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const [id, out, ...rest] = process.argv.slice(2);
const opt = (k, d) => { const i = rest.indexOf('--' + k); return i < 0 ? d : rest[i + 1]; };
if (!id || !out || !/^[a-z0-9]+$/.test(id)) { console.error('用法：node tools/preview-model.cjs <型号> <输出.png> [选项]'); process.exit(2); }
const nums = s => s.split(',').map(Number), [w, h] = opt('size', '960x540').split('x').map(Number);
const o = { id, w, h, eye: nums(opt('eye', '-1.1,.3,0')), at: nums(opt('at', '.5,-.02,0')), fov: +opt('fov', 50), thrust: +opt('thrust', .3), proto: rest.includes('--proto') };
const PROTO = path.join(__dirname, '../docs/handoff/prototype'), HOST = process.env.HOST || 'http://127.0.0.1:8787';

const page = `<body style="margin:0"><canvas id="c"></canvas><script type="importmap">{"imports":{"three":"./vendor/three.module.min.js"}}</script><script type="module">
import * as T from 'three';
import { loadModels, buildVehicle } from './js/models.js';
import { Flames } from './js/jetfire.js';
import { FLEET } from './js/fleet.js';
const o = ${JSON.stringify(o)}, r = new T.WebGLRenderer({ canvas: document.querySelector('#c'), antialias: true });
r.setSize(o.w, o.h); r.toneMapping = T.NeutralToneMapping; r.shadowMap.enabled = true;
const s = new T.Scene(), e = new T.Scene(); s.background = new T.Color('#7c93a8');
e.add(new T.Mesh(new T.SphereGeometry(5, 32, 16), new T.ShaderMaterial({ side: T.BackSide,
  vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'varying vec3 p; void main(){ vec3 d = normalize(p), c = mix(vec3(.28,.25,.22), mix(vec3(.9,.92,.95), vec3(.25,.45,.8), smoothstep(0.,.8,d.y)), smoothstep(-.08,.05,d.y)); c += vec3(9.,8.,6.) * smoothstep(.96,.99,dot(d, normalize(vec3(-.5,.75,-.4)))); gl_FragColor = vec4(c, 1.); }' })));
s.environment = new T.PMREMGenerator(r).fromScene(e).texture;
const sun = new T.DirectionalLight('#fff3e0', 2.4); sun.position.set(-3, 4.5, -2.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); sun.shadow.normalBias = .012; s.add(sun);
const Z = FLEET[o.id].stats.size; let n = { x: -.475, y: .004, z: .047, r: .027 };
if (o.proto) { const A = (await import('./proto/airframe.js')).airframe(o.id, Z); if (!A) throw new Error('没有原型：' + o.id); s.add(A.group); n = A.nozzles; }
else { const lib = await loadModels('./models/', r, [o.id]), v = buildVehicle(lib[o.id], 0); v.u.uLow.value = -9; s.add(v.root); }
if (FLEET[o.id].domain === 'air' && o.thrust > 0) { const f = new Flames(s); f.begin(.3); for (const k of [-1, 1]) f.put(new T.Vector3(n.x * Z, n.y * Z, k * n.z * Z), new T.Vector3(-1, 0, 0), Z * n.r, Z * (.1 + .42 * o.thrust), o.thrust, k); f.end(); }
const cam = new T.PerspectiveCamera(o.fov, o.w / o.h, .02, 60); cam.position.set(...o.eye).multiplyScalar(Z); cam.lookAt(new T.Vector3(...o.at).multiplyScalar(Z));
r.render(s, cam); window.done = r.info.render.triangles;
</script>`;

(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const p = await b.newPage({ viewport: { width: w, height: h } }); let failed = '';
    p.on('pageerror', e => { failed = e.message; });
    await p.route('**/9/__preview.html', r => r.fulfill({ contentType: 'text/html', body: page }));
    await p.route('**/9/proto/*.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(PROTO, path.basename(new URL(r.request().url()).pathname))) }));
    await p.goto(HOST + '/9/__preview.html');
    await p.waitForFunction('window.done', null, { timeout: 60000 }).catch(e => { throw new Error(failed || e.message); });
    await p.screenshot({ path: out }); console.log(out, '三角面（含阴影）', await p.evaluate('done'));
  } finally { await b.close(); }
})().catch(e => { console.error(e.message); process.exit(1); });
