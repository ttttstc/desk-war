import * as THREE from 'three';
import { Field } from './field.js';
import { shapeOf } from './shape.js';

// The editor stores coordinates relative to the selected frame. Map the playable
// rectangle onto the same 29.06 by 13.57 board used by the squad simulator.
export function photoSurface(record) {
  const { bounds: [l, t, r, b], objects } = record.map;
  const nx = 320, nz = 150, cell = .005;
  const height = new Float32Array(nx * nz);
  for (const o of objects) {
    if (o.floor || o.points.length < 3) continue;
    const polygon = o.points.map(([x, y]) => [(x - l) * nx / (r - l), (y - t) * nz / (b - t)]);
    // Even-odd scan lines clip polygons to the board. Overlaps keep the taller cover.
    for (let z = 0; z < nz; z++) {
      const y = z + .5, xs = [];
      for (let i = 0; i < polygon.length; i++) {
        const [x0, y0] = polygon[i], [x1, y1] = polygon[(i + 1) % polygon.length];
        if ((y0 > y) !== (y1 > y)) xs.push(x0 + (x1 - x0) * (y - y0) / (y1 - y0));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i < xs.length; i += 2) {
        for (let x = Math.max(0, Math.ceil(xs[i] - .5)); x < nx && x + .5 < xs[i + 1]; x++) {
          const k = z * nx + x;
          height[k] = Math.max(height[k], o.height * nx * cell / 29.06);
        }
      }
    }
  }
  return {
    nx, nz, cell, table: 'photo', height, mask: new Uint8Array(nx * nz).fill(1),
    origin: [(1 - nx) * cell / 2, (1 - nz) * cell / 2],
    confidence: new Float32Array(nx * nz).fill(1), unitsPerMetre: 1,
    toWorld: new THREE.Matrix4().toArray(),
    light: { dir: [.48, .84, .25], key: .48, sun: [1.64, 1.38, 1.09], sky: [.34, .36, .40] }
  };
}

export async function photoScene(record) {
  const surface = photoSurface(record);
  const scene = new THREE.Scene(), scale = .072;
  const map = await new THREE.TextureLoader().loadAsync(record.photo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const { P, N, I } = shapeOf(surface, scale, new Field(surface, scale));
  const width = surface.nx * surface.cell, depth = surface.nz * surface.cell;
  const [l, t, r, b] = record.map.bounds;
  const uv = new Float32Array(P.length / 3 * 2), colors = new Float32Array(P.length);
  for (let i = 0; i < P.length / 3; i++) {
    const k = 3 * i;
    uv[i * 2] = l + (P[k] * scale / width + .5) * (r - l);
    uv[i * 2 + 1] = 1 - t - (P[k + 2] * scale / depth + .5) * (b - t);
    const light = .56 + .44 * Math.max(0, N[k + 1]) + .13 * N[k] + .07 * N[k + 2];
    colors.fill(light, k, k + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(I, 1));
  const model = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, vertexColors: true, side: THREE.DoubleSide }));
  model.scale.setScalar(scale);
  scene.add(model);
  // Keep the edges of the photograph visible beyond the playable rectangle.
  const border = new THREE.Mesh(new THREE.PlaneGeometry(width / (r - l), depth / (b - t)),
    new THREE.MeshBasicMaterial({ map, color: 0x989b9c }));
  border.rotation.x = -Math.PI / 2;
  border.position.set((.5 - (l + r) / 2) * width / (r - l), -.001, (.5 - (t + b) / 2) * depth / (b - t));
  scene.add(border);
  scene.background = new THREE.Color(0x151b20);
  return { surface, scene, dispose() {
    for (const mesh of [model, border]) { mesh.material.dispose(); mesh.geometry.dispose(); }
    map.dispose();
  } };
}
