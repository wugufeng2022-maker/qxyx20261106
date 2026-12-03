import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { centerAt, groundAt, rng, CHUNK_LENGTH } from './route.js';
import { plantInstances } from './vegetation.js';
import {
  wetlandLevelAt,
  WATER_BAY,
  WETLAND_CURRENT,
  applyWetlandCaustics,
} from './wetland-water.js';

const lifeTime = { value: 0 };
const weeds = new THREE.MeshStandardMaterial({
  color: '#76956b',
  roughness: 0.85,
  side: THREE.DoubleSide,
});
weeds.onBeforeCompile = (shader) => {
  shader.uniforms.wetlandLifeTime = lifeTime;
  shader.vertexShader = 'uniform float wetlandLifeTime;\n' + shader.vertexShader;
  shader.vertexShader = shader.vertexShader.replace(
    '#include <begin_vertex>',
    `#include <begin_vertex>
    float phase=instanceMatrix[3].x*.61+instanceMatrix[3].z*.17;
    transformed.x+=position.y*position.y*(.09+sin(phase+wetlandLifeTime*.64+position.y*2.0)*.10);
    transformed.z+=position.y*position.y*(.12+sin(phase+wetlandLifeTime*.49)*.06);
  `,
  );
};
weeds.customProgramCacheKey = () => 'wetland-current-watergrass-v1';
const mod = (x, n) => ((x % n) + n) % n;

// Far-bank clusters use absolute cells, with open intervals between them.
// Roots are accepted only where the existing river really covers the ground.
export function wetlandPlantPlan(index) {
  const start = index * CHUNK_LENGTH,
    end = start + CHUNK_LENGTH,
    plants = [];
  if (start < 10240 || start >= 18950) return plants;
  for (let cell = Math.floor((start - 8) / 27); cell <= Math.floor((end + 8) / 27); cell++) {
    const random = rng(cell * 179 + 413);
    if (random() < 0.27) continue;
    const mid = cell * 27 + 8 + random() * 10,
      bank = 88 + random() * 21,
      count = 5 + Math.floor(random() * 8);
    for (let i = 0; i < count; i++) {
      const s = mid + (random() - 0.5) * 12;
      if (s < start || s >= end) continue;
      const offset = bank + (random() - 0.5) * 6,
        x = centerAt(s) + offset,
        bed = groundAt(x, s),
        depth = wetlandLevelAt(s) - bed;
      if (depth < 0.1 || depth > 1.35) continue;
      const emerged = random() < 0.62,
        height = emerged
          ? depth + 0.45 + random() * 0.65
          : Math.min(depth - 0.06, 0.32 + random() * 0.55);
      plants.push({
        s,
        x,
        bed,
        depth,
        height,
        emerged,
        rotation: random() * Math.PI * 2,
        width: 0.8 + random() * 0.8,
        tint: random(),
      });
    }
  }
  // A few close, submerged tufts help reveal the clear water at the scenic bay.
  const random = rng(14731);
  for (let i = 0; i < 18; i++) {
    const s = WATER_BAY.s - 15 + random() * 31,
      offset = 17 + random() * 15;
    if (s < start || s >= end) continue;
    const x = centerAt(s) + offset,
      bed = groundAt(x, s),
      depth = wetlandLevelAt(s) - bed;
    if (depth > 0.25)
      plants.push({
        s,
        x,
        bed,
        depth,
        height: Math.min(depth - 0.1, 0.25 + random() * 0.28),
        emerged: false,
        rotation: random() * 6.28,
        width: 0.7 + random() * 0.6,
        tint: random(),
      });
  }
  return plants;
}

function bladeGeometry() {
  const pos = [],
    index = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6,
      w = 0.075 * Math.sin(Math.PI * (0.03 + t * 0.96));
    for (const side of [-1, 1]) pos.push(side * w + t * t * 0.18, t, Math.sin(t * 2.7) * 0.08);
    if (i < 6) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function addPlants(group, index) {
  const plan = wetlandPlantPlan(index);
  if (!plan.length) return;
  const mesh = new THREE.InstancedMesh(bladeGeometry(), weeds, plan.length * 3),
    dummy = new THREE.Object3D(),
    tint = new THREE.Color();
  mesh.name = '远岸水草与浅湾沉水草';
  mesh.receiveShadow = true;
  plan.forEach((p, i) => {
    for (let j = 0; j < 3; j++) {
      dummy.position.set(p.x + (j - 1) * 0.1, p.bed - 0.018, -p.s + (j % 2) * 0.07);
      dummy.scale.set(p.width, p.height * (1 - j * 0.1), p.width);
      dummy.rotation.set(0, p.rotation + j * 2.1, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i * 3 + j, dummy.matrix);
      mesh.setColorAt(i * 3 + j, tint.setHSL(0.24 + p.tint * 0.035, 0.19, 0.38 + p.tint * 0.11));
    }
  });
  mesh.computeBoundingSphere();
  mesh.boundingSphere.radius += 0.5;
  group.add(mesh);
}

// The same seek-safe downstream motion as the water shader; fade out before
// wrapping, and hide on any exposed shoal rather than drifting over dry land.
export function wetlandLeafPose(leaf, time) {
  const span = leaf.end - leaf.start,
    progress = mod(leaf.phase + time * WETLAND_CURRENT.z, span);
  const s = leaf.end - progress,
    offset =
      leaf.offset +
      ((progress - span * 0.5) * WETLAND_CURRENT.x) / WETLAND_CURRENT.z +
      Math.sin(time * 0.13 + leaf.phase) * 0.4;
  const x = centerAt(s) + offset,
    level = wetlandLevelAt(s),
    depth = level - groundAt(x, s);
  return {
    s,
    x,
    y: level + 0.025,
    visible: depth > 0.12,
    opacity:
      THREE.MathUtils.smoothstep(progress, 0, 2) *
      (1 - THREE.MathUtils.smoothstep(progress, span - 2, span)),
    angle: leaf.angle + time * 0.025,
  };
}

function addLeaf(group, index) {
  if (index % 3 !== 1) return null;
  const random = rng(index * 131 + 37),
    shape = new THREE.Shape();
  shape.moveTo(0, -0.17);
  shape.bezierCurveTo(-0.11, -0.08, -0.13, 0.09, 0, 0.21);
  shape.bezierCurveTo(0.13, 0.09, 0.11, -0.08, 0, -0.17);
  const geometry = new THREE.ShapeGeometry(shape, 4);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshStandardMaterial({
    color: random() < 0.5 ? '#a8ad72' : '#b9a571',
    roughness: 0.9,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
  (group.userData.ownedMaterials ??= []).push(material);
  const root = new THREE.Mesh(geometry, material);
  root.name = '顺水缓行的落叶';
  root.renderOrder = 3;
  group.add(root);
  return {
    root,
    material,
    start: index * CHUNK_LENGTH + 3,
    end: (index + 1) * CHUNK_LENGTH - 3,
    phase: random() * 58,
    offset: 16 + random() * 20,
    angle: random() * 6.28,
  };
}

export function waterBayPlan(index) {
  const start = index * CHUNK_LENGTH,
    end = start + CHUNK_LENGTH,
    random = rng(48329),
    rocks = [],
    trees = [];
  // Two broken shore ledges frame an open centre; no cliff blocks the road.
  for (let i = 0; i < 32; i++) {
    const s = WATER_BAY.s + (i % 3 === 0 ? -17 : 16) + (random() - 0.5) * 15,
      offset = i < 10 ? 13.5 + random() * 3 : 30 + random() * 8;
    const x = centerAt(s) + offset,
      bed = groundAt(x, s),
      depth = wetlandLevelAt(s) - bed;
    const ledge = i >= 24;
    const radius = ledge ? 1.15 + random() * 1.05 : 0.45 + random() * (i < 10 ? 0.65 : 1.2),
      height = ledge ? 1.15 + random() * 1.15 : 0.25 + random() * 0.72;
    if (s < start || s >= end) continue;
    rocks.push({ s, x, bed, radius, height, rotation: random() * 6.28, seed: random(), depth });
  }
  for (const [ds, offset, h] of [
    [-13, 10.5, 7.6],
    [20, 11.4, 5.8],
    [-21, 44, 9.2],
    [15, 43, 8.2],
  ]) {
    const s = WATER_BAY.s + ds;
    if (s < start || s >= end) continue;
    trees.push({
      pos: [centerAt(s) + offset, groundAt(centerAt(s) + offset, s), -s],
      scale: [h * 0.88, h, h * 0.94],
      rot: [0, ds, 0],
      color: '#b6c8a1',
    });
  }
  return { rocks, trees };
}

function addBay(group, index) {
  const { rocks, trees } = waterBayPlan(index);
  if (!rocks.length && !trees.length) return;
  const parts = [],
    tint = new THREE.Color();
  for (const p of rocks) {
    const g = new THREE.IcosahedronGeometry(1, 1),
      position = g.attributes.position,
      colors = [],
      depths = [];
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i),
        crag = 1 + 0.1 * Math.sin(x * 8 + z * 5 + p.seed * 9) * Math.cos(y * 6 - z * 3);
      position.setXYZ(
        i,
        x * p.radius * crag,
        y * p.height,
        z * p.radius * (0.75 + p.seed * 0.3) * crag,
      );
    }
    g.rotateY(p.rotation);
    g.translate(p.x, p.bed + p.height * 0.58, -p.s);
    g.computeVertexNormals();
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i),
        depth = wetlandLevelAt(-z) - y;
      tint.set(depth > 0.02 ? '#819e95' : y > p.bed + p.height * 0.9 ? '#a6b095' : '#8e9a83');
      tint.multiplyScalar(0.92 + 0.08 * Math.sin(x * 3.8 + z * 2.9));
      colors.push(tint.r, tint.g, tint.b);
      depths.push(depth);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setAttribute('waterDepth', new THREE.Float32BufferAttribute(depths, 1));
    parts.push(g);
  }
  if (parts.length) {
    const geometry = mergeGeometries(parts);
    parts.forEach((g) => g.dispose());
    const material = applyWetlandCaustics(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 }),
    );
    (group.userData.ownedMaterials ??= []).push(material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = '树荫浅湾 · 水下与岸边的石头';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  plantInstances(group, 'MeadowBroadleaf', trees);
}

export function addWetlandLife(group, index) {
  const start = index * CHUNK_LENGTH;
  if (start < 10240 || start >= 18950) return;
  addPlants(group, index);
  addBay(group, index);
  const leaf = addLeaf(group, index);
  if (leaf) group.userData.wetlandLeaf = leaf;
}
export function updateWetlandLife(chunks, time) {
  lifeTime.value = time;
  for (const group of chunks) {
    const leaf = group.userData.wetlandLeaf;
    if (!leaf) continue;
    const pose = wetlandLeafPose(leaf, time);
    leaf.root.visible = pose.visible && pose.opacity > 0.005;
    leaf.root.position.set(pose.x, pose.y, -pose.s);
    leaf.root.rotation.y = pose.angle;
    leaf.material.opacity = pose.opacity;
  }
}
