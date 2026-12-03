import * as THREE from 'three';
import { centerAt, heightAt, groundAt, tangentAt, CHUNK_LENGTH } from './route.js';
import { isWanderRoute, BRIDGE } from './route-extension.js';
import { plantInstances, applyVegetationBreeze } from './vegetation.js';
import { addRiverField } from './extended-scenery.js';
import { paintSurface } from './painterly.js';
import { addTownEdgeScenery } from './town-edge.js';
import { wetlandWaterMesh, wetlandLevelAt } from './wetland-water.js';
import { addWetlandLife } from './wetland-life.js';
import { addRoadVistaScenery } from './road-vista.js';
import { addRiverChapterScenery } from './river-chapter-scenery.js';
import { storyPlanting } from './habitat-planting.js';

const material = (color, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.92, ...extra });
const wood = material('#9b8564'),
  reed = material('#889869'),
  seed = material('#aa9170'),
  stone = material('#c3bba2');
const lampMaterial = material('#ffe3a7', { emissive: '#ffd390', emissiveIntensity: 1.6 });
paintSurface(wood);
applyVegetationBreeze(reed, 0.55);
applyVegetationBreeze(seed, 0.55);
function box(parent, mat, x, y, z, w, h, d) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
function batch(group, geometry, mat, points) {
  if (!points.length) {
    geometry.dispose();
    return;
  }
  const mesh = new THREE.InstancedMesh(geometry, mat, points.length),
    dummy = new THREE.Object3D(),
    tint = new THREE.Color();
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    dummy.position.set(...p.pos);
    dummy.scale.set(...p.scale);
    dummy.rotation.set(...(p.rot ?? [0, 0, 0]));
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (p.color) mesh.setColorAt(i, tint.set(p.color));
  }
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}
function lamp(group, s, offset) {
  const x = centerAt(s) + offset,
    y = groundAt(x, s);
  box(group, wood, x, y + 1.7, -s, 0.11, 3.4, 0.11);
  box(group, wood, x - 0.25, y + 3.4, -s, 0.65, 0.09, 0.09);
  box(group, lampMaterial, x - 0.5, y + 3.25, -s, 0.26, 0.23, 0.26);
}
function river(group, index) {
  const pos = [],
    indices = [];
  for (let j = 0; j <= 16; j++) {
    const s = index * 64 + j * 4,
      y = wetlandLevelAt(s);
    for (const d of [13, 115]) pos.push(centerAt(s) + d, y, -s);
    if (j < 16) {
      const a = j * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  group.add(wetlandWaterMesh(pos, indices, 'Reed reflections'));
}
export function addStoryScenery(group, index) {
  const start = index * CHUNK_LENGTH;
  const { reeds, grass, flowers, trees } = storyPlanting(index, { town: !isWanderRoute() });
  if (start < 18950) river(group, index);
  addWetlandLife(group, index);
  addRoadVistaScenery(group, index);
  addRiverChapterScenery(group, index);
  grass.forEach((points, i) =>
    plantInstances(group, i ? 'Grass_Large_Extruded' : 'Grass_Small', points),
  );
  flowers.forEach((points, i) => plantInstances(group, `Flower_${i + 1}_Clump`, points));
  trees.forEach((points, i) =>
    plantInstances(group, i === 0 ? 'MeadowBroadleaf' : `BirchTree_${i + 1}`, points),
  );
  reeds.forEach((points, i) => {
    const stem = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.025, 0.5, 0.01),
        new THREE.Vector3(i ? 0.1 : -0.06, 1, 0.025),
      ]),
      5,
      0.014,
      4,
      false,
    );
    const head = new THREE.CapsuleGeometry(0.042, 0.12, 2, 5);
    head.translate(i ? 0.1 : -0.06, 1.01, 0.025);
    batch(group, stem, reed, points);
    batch(group, head, seed, points);
  });
  if (start > 13200 && start < 15360) addRiverField(group, index);
  group.userData.birdPerches = trees
    .flat()
    .slice(0, 2)
    .map((p) => [p.pos[0], p.pos[1] + p.scale[1] * 0.65, p.pos[2]]);
  addBridgeScenery(group, index);
  if (!isWanderRoute()) addTownEdgeScenery(group, index);
  // Houses now belong to the distant town edge; only the destination noodle
  // shop approaches the road, rather than repeating cottages beside the rider.
  if (start > 18500 && index % 2 === 0) lamp(group, start + 10, -3.7);
}
export function addBridgeScenery(group, index) {
  const start = index * CHUNK_LENGTH,
    end = start + CHUNK_LENGTH;
  if (start >= BRIDGE.end || end <= BRIDGE.start) return;
  // Global plank stations keep adjacent chunks from duplicating boards or posts.
  for (let i = 0; i < Math.ceil((BRIDGE.end - BRIDGE.start) / 0.85); i++) {
    const a = BRIDGE.start + i * 0.85,
      b = Math.min(a + 0.85, BRIDGE.end),
      s = (a + b) / 2;
    if (s < start || s >= end) continue;
    const frame = new THREE.Group();
    frame.position.set(centerAt(s), heightAt(s), -s);
    frame.rotation.y = -Math.atan(tangentAt(s));
    group.add(frame);
    box(frame, wood, 0, 0.025, 0, 4.5, 0.08, b - a - 0.025).name = 'Bridge plank';
    if (i % 5 === 2)
      for (const side of [-1, 1]) {
        box(frame, wood, side * 2.37, 0.57, 0, 0.12, 1.14, 0.12).name = 'Bridge railing post';
        const railLength = Math.min(4.25, 2 * (s - BRIDGE.start), 2 * (BRIDGE.end - s));
        box(frame, wood, side * 2.37, 0.93, 0, 0.09, 0.09, railLength).name = 'Bridge handrail';
      }
    if (i % 9 === 4) {
      box(frame, wood, 0, -0.15, 0, 4.95, 0.2, 0.24).name = 'Bridge crossbeam';
      for (const side of [-1, 1]) {
        const x = centerAt(s) + side * 1.72,
          y = groundAt(x, s) - heightAt(s),
          h = -0.12 - y;
        if (h > 0) box(frame, wood, side * 1.72, y + h / 2, 0, 0.23, h, 0.23).name = 'Bridge pier';
      }
    }
  }
  const a = Math.max(start, BRIDGE.start),
    b = Math.min(end, BRIDGE.end),
    positions = [],
    indices = [];
  const steps = Math.ceil((b - a) / 2);
  for (let i = 0; i <= steps; i++) {
    const s = a + ((b - a) * i) / steps;
    // Meet the existing wetland river at +13 m; terrain clips the opposite bank.
    for (const d of [-36, 13]) positions.push(centerAt(s) + d, heightAt(s) - BRIDGE.waterDrop, -s);
    if (i < steps) {
      const n = i * 2;
      indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  }
  group.add(wetlandWaterMesh(positions, indices, 'Bridge channel water'));
}
function makeSign(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const c = canvas.getContext('2d');
  c.fillStyle = '#e8d6ae';
  c.fillRect(0, 0, 512, 128);
  c.fillStyle = '#605741';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '48px serif';
  c.fillText(text, 256, 64);
  const map = new THREE.CanvasTexture(canvas);
  return new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), material('#ffffff', { map }));
}

export function createNoodleShop(scene) {
  const group = new THREE.Group();
  group.name = '小镇面馆 · 两只空碗';
  scene.add(group);
  group.position.set(centerAt(20000) + 6.4, heightAt(20000), -20001.5);
  group.visible = false;
  const wall = material('#dfcfad'),
    roof = material('#796a58'),
    trim = material('#5e6758'),
    glass = material('#eabe75', { emissive: '#d58d38', emissiveIntensity: 0.8 }),
    bowl = material('#e8e1ca');
  box(group, stone, 0, -0.06, 0, 9, 0.15, 9);
  box(group, wall, 1.4, 1.8, 0, 4.4, 3.6, 6.4);
  for (const side of [-1, 1])
    box(group, roof, 1.3 + side * 1.43, 3.8, 0, 2.95, 0.18, 7.1).rotation.z = -side * 0.25;
  for (const z of [-1.8, 1.8]) {
    box(group, trim, -0.86, 1.7, z, 0.15, 2.1, 2.1);
    box(group, glass, -0.95, 1.7, z, 0.04, 1.85, 1.86);
    box(group, trim, -0.98, 1.7, z, 0.08, 0.06, 1.9);
    box(group, trim, -0.98, 1.7, z, 0.08, 1.9, 0.06);
  }
  box(group, trim, -0.86, 1.2, 0, 0.12, 2.4, 1.1);
  box(group, wood, -1.1, 2.6, 0, 0.18, 0.08, 5.4);
  for (let i = 0; i < 7; i++)
    box(
      group,
      material(i % 2 ? '#858c74' : '#e2d2af'),
      -1.17,
      2.26,
      (i - 3) * 0.36,
      0.03,
      0.6,
      0.34,
    );
  const sign = makeSign('慢慢 · 热汤面');
  sign.position.set(-0.99, 3.13, 0);
  sign.rotation.y = -Math.PI / 2;
  group.add(sign);
  const table = new THREE.Group();
  table.name = '户外折叠桌 · 手机';
  table.position.set(-2.7, 0, -1.7);
  group.add(table);
  box(table, wood, 0, 0.73, 0, 1.05, 0.07, 0.72);
  for (const x of [-0.35, 0.35]) {
    const leg = box(table, trim, x, 0.36, 0, 0.05, 0.77, 0.055);
    leg.rotation.x = x > 0 ? 0.48 : -0.48;
  }
  const bowls = [];
  for (const z of [-0.18, 0.18]) {
    const b = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.04, 0),
          new THREE.Vector2(0.09, 0.025),
          new THREE.Vector2(0.135, 0.1),
          new THREE.Vector2(0.13, 0.115),
          new THREE.Vector2(0.11, 0.095),
          new THREE.Vector2(0.06, 0.035),
        ],
        24,
      ),
      bowl,
    );
    b.position.set(0.1, 0.77, z);
    table.add(b);
    bowls.push(b);
    box(table, wood, 0.32, 0.79, z, 0.22, 0.012, 0.012);
  }
  const phone = box(table, trim, -0.25, 0.91, 0.02, 0.018, 0.25, 0.13);
  phone.rotation.z = 0.12;
  phone.name = 'Self timer phone';
  const light = new THREE.PointLight('#ffd29c', 0, 18, 1.7);
  light.position.set(-2.6, 2.8, 0);
  group.add(light);
  const diners = new THREE.Group();
  group.add(diners);
  for (const z of [-2.15, -1.45]) {
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), material('#a78d70'));
    head.position.set(-1.01, 1.65, z);
    diners.add(head);
    box(diners, trim, -1, 1.31, z, 0.05, 0.44, 0.27);
  }
  const steamMaterial = new THREE.MeshBasicMaterial({
    color: '#f7e5c5',
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
  });
  const steam = Array.from({ length: 6 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), steamMaterial);
    m.scale.set(1, 2, 0.6);
    m.position.set(-1.13, 1.3, -1.8);
    group.add(m);
    return m;
  });
  return {
    group,
    update(active, dark, time, eating, inside = false) {
      group.visible = active;
      diners.visible = inside;
      light.intensity = dark * 8;
      glass.emissiveIntensity = 0.25 + dark;
      bowls.forEach((b) => (b.visible = eating));
      steam.forEach((m, i) => {
        m.position.y = 1.0 + ((time * 0.18 + i * 0.23) % 1.6);
        m.position.z = -1.8 + Math.sin(time + i) * 0.15;
      });
    },
  };
}
