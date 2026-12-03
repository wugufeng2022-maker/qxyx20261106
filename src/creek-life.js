import * as THREE from 'three';
import { CHUNK_LENGTH, CREEK_REACH, centerAt, extendedWaterAt, groundAt, rng } from './route.js';

const flowTime = { value: 0 };
const weedMaterial = new THREE.MeshStandardMaterial({
  color: '#728c57',
  roughness: 0.86,
  side: THREE.DoubleSide,
});
weedMaterial.onBeforeCompile = (shader) => {
  shader.uniforms.creekLifeTime = flowTime;
  shader.vertexShader = 'uniform float creekLifeTime;\n' + shader.vertexShader;
  shader.vertexShader = shader.vertexShader.replace(
    '#include <begin_vertex>',
    `
    #include <begin_vertex>
    float phase=instanceMatrix[3].z*0.37+instanceMatrix[3].x*1.3;
    transformed.x+=pow(position.y,2.0)*(0.13+sin(creekLifeTime*1.35+phase+position.y*2.5)*0.12);
    transformed.z+=pow(position.y,2.0)*sin(creekLifeTime*0.93+phase)*0.09;
  `,
  );
};
weedMaterial.customProgramCacheKey = () => 'creek-submerged-ribbons-v1';

const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
const mod = (x, n) => ((x % n) + n) % n;

// Arithmetic hash is exactly representable in GLSL floats as well as JavaScript.
// Absolute cells avoid duplicated or missing stones at chunk boundaries.
export function creekStones(start, end) {
  const stones = [];
  for (let key = Math.floor(start / 24) - 1; key <= Math.floor(end / 24); key++) {
    const a = mod(key, 97),
      b = mod(key, 89);
    const seed = mod(a * a * 17 + a * 73 + 19, 97) / 97;
    const s = key * 24 + 5 + seed * 13;
    if (seed < 0.26 || s < start || s >= end) continue;
    stones.push({ s, u: 0.28 + (0.44 * mod(b * b * 29 + b * 37 + 11, 89)) / 89, seed });
  }
  return stones;
}

function waterPoint(s, u) {
  const w = extendedWaterAt(s);
  if (w?.kind !== 'river' || w.strength < 0.7) return null;
  const x = centerAt(s) + w.offset + (u * 2 - 1) * w.halfWidth;
  const bed = groundAt(x, s);
  return { x, bed, level: w.level, depth: w.level - bed };
}

// Seek-safe time functions: pausing or loading a neighbouring chunk never advances a timer.
export function fishPose(h, time, fish = 0) {
  const cycle = mod(time + h.phase, h.period),
    p = cycle / h.duration;
  const visible = p < 1;
  const s = h.at + h.direction * ((p - 0.5) * h.travel - fish * 0.75);
  const u = h.lane + Math.sin(p * 4.6 + h.phase) * 0.075 + fish * 0.065;
  return {
    s,
    u,
    visible,
    opacity: smooth(0, 1.8, cycle) * (1 - smooth(h.duration - 2, h.duration, cycle)),
  };
}

export function leafPose(leaf, time) {
  const progress = mod(time * leaf.speed + leaf.phase, leaf.end - leaf.start);
  const s = leaf.start + progress;
  return {
    s,
    u: leaf.lane + Math.sin(s * 0.21 + time * 0.13 + leaf.phase) * 0.055,
    opacity:
      smooth(0, 2, progress) *
      (1 - smooth(leaf.end - leaf.start - 2, leaf.end - leaf.start, progress)),
  };
}

function bladeGeometry() {
  const positions = [],
    uv = [],
    indices = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6,
      width = 0.072 * Math.sin(Math.PI * (t * 0.94 + 0.04));
    for (const side of [-1, 1]) {
      positions.push(side * width + t * t * 0.23, t, Math.sin(t * 2.8) * 0.09);
      uv.push((side + 1) / 2, t);
    }
    if (i < 6) {
      const n = i * 2;
      indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function addWeeds(group, start, end, random) {
  const plants = [],
    dummy = new THREE.Object3D(),
    color = new THREE.Color();
  for (let patch = 0; patch < 7; patch++) {
    const at = start + 4 + random() * Math.max(0, end - start - 8);
    if (Math.sin(at * 0.083) + Math.sin(at * 0.031) < -0.25) continue;
    const lane = random() < 0.65 ? 0.18 + random() * 0.13 : 0.67 + random() * 0.12;
    const count = 3 + Math.floor(random() * 5);
    for (let j = 0; j < count; j++) {
      const s = at + (random() - 0.5) * 2.2,
        u = lane + (random() - 0.5) * 0.1,
        p = waterPoint(s, u);
      if (!p || p.depth < 0.25) continue;
      const height = Math.min(0.28 + random() * 0.43, p.depth - 0.11);
      for (let blade = 0; blade < 3; blade++)
        plants.push({
          x: p.x + (random() - 0.5) * 0.13,
          s,
          y: p.bed - 0.025,
          height: height * (0.7 + random() * 0.3),
          rotation: random() * Math.PI * 2,
          tint: random(),
        });
    }
  }
  if (!plants.length) return;
  const mesh = new THREE.InstancedMesh(bladeGeometry(), weedMaterial, plants.length);
  mesh.name = 'Submerged waterweed patches';
  for (const [i, p] of plants.entries()) {
    dummy.position.set(p.x, p.y, -p.s);
    dummy.scale.set(0.65 + p.tint, p.height, 0.7 + p.tint * 0.5);
    dummy.rotation.set(0, p.rotation, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, color.setHSL(0.23 + p.tint * 0.035, 0.25, 0.43 + p.tint * 0.12));
  }
  // Allow for the vertex shader's small tip displacement.
  mesh.computeBoundingSphere();
  mesh.boundingSphere.radius += 0.3;
  group.add(mesh);
}

function triangle(points) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.computeVertexNormals();
  return g;
}

function makeFish(group, random) {
  const root = new THREE.Group();
  root.name = 'Small creek fish';
  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: random() < 0.5 ? '#6c8175' : '#9d9b76',
    roughness: 0.55,
    metalness: 0.12,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const finMaterial = new THREE.MeshStandardMaterial({
    color: '#89927c',
    roughness: 0.8,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  group.userData.ownedMaterials.push(bodyMaterial, finMaterial);
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), bodyMaterial);
  body.scale.set(0.082, 0.064, 0.25);
  root.add(body);
  const tail = new THREE.Group();
  tail.position.z = 0.2;
  root.add(tail);
  tail.add(new THREE.Mesh(triangle([0, 0, 0, -0.13, 0.015, 0.19, 0.13, 0.015, 0.19]), finMaterial));
  for (const side of [-1, 1]) {
    root.add(
      new THREE.Mesh(
        triangle([side * 0.05, 0, -0.06, side * 0.19, -0.015, 0.055, side * 0.045, 0, 0.09]),
        finMaterial,
      ),
    );
  }
  const dorsal = new THREE.Mesh(
    triangle([0, 0.035, -0.08, 0, 0.135, 0.045, 0, 0.035, 0.14]),
    finMaterial,
  );
  root.add(dorsal);
  const scale = 0.8 + random() * 0.45;
  root.scale.setScalar(scale);
  group.add(root);
  return { root, tail, body, bodyMaterial, finMaterial };
}

function makeLeaf(group, random, start, end) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.23);
  shape.bezierCurveTo(-0.19, -0.07, -0.15, 0.15, 0, 0.26);
  shape.bezierCurveTo(0.15, 0.12, 0.13, -0.08, 0, -0.23);
  const geometry = new THREE.ShapeGeometry(shape, 4);
  geometry.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color: ['#b9a566', '#819666', '#bd9a63', '#a4ad77'][Math.floor(random() * 4)],
    roughness: 0.9,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
  group.userData.ownedMaterials.push(mat);
  const root = new THREE.Mesh(geometry, mat);
  root.name = 'Leaf drifting with creek current';
  root.renderOrder = 2;
  root.scale.set(0.6 + random() * 0.65, 1, 0.75 + random() * 0.6);
  group.add(root);
  // A narrow raised midrib helps the leaf read as a leaf from the riding camera.
  const vein = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.009, 0.34), mat);
  vein.position.y = 0.008;
  vein.renderOrder = 2;
  root.add(vein);
  return {
    root,
    mat,
    start,
    end,
    lane: 0.22 + random() * 0.55,
    speed: 0.18 + random() * 0.24,
    phase: random() * (end - start),
    angle: random() * 6.28,
    spin: (random() - 0.5) * 0.12,
  };
}

export function addCreekLife(group, index) {
  const start = Math.max(index * CHUNK_LENGTH, CREEK_REACH.start + 36),
    end = Math.min((index + 1) * CHUNK_LENGTH, CREEK_REACH.end - 55);
  if (end - start < 12) return;
  const random = rng(index * 2081 + 731),
    life = { fish: [], leaves: [] };
  group.userData.ownedMaterials ??= [];
  group.userData.creekLife = life;
  addWeeds(group, start, end, random);
  // Some reaches stay empty. A sighting is one fish or a loose pair, never a school.
  if (random() < 0.64) {
    const h = {
      at: (start + end) / 2,
      travel: Math.min(19, end - start - 6),
      lane: 0.39 + random() * 0.14,
      direction: random() < 0.38 ? -1 : 1,
      period: 34 + random() * 23,
      duration: 18 + random() * 8,
      phase: random() * 50,
    };
    const count = random() < 0.48 ? 2 : 1;
    for (let i = 0; i < count; i++)
      life.fish.push({ ...makeFish(group, random), habitat: h, index: i });
  }
  const count = random() < 0.25 ? 0 : 1 + Math.floor(random() * 2);
  for (let i = 0; i < count; i++) life.leaves.push(makeLeaf(group, random, start + 1, end - 1));
}

export function updateCreekLife(chunks, time) {
  flowTime.value = time;
  for (const chunk of chunks) {
    const life = chunk.userData.creekLife;
    if (!life) continue;
    for (const fish of life.fish) {
      const pose = fishPose(fish.habitat, time, fish.index),
        p = pose.visible && waterPoint(pose.s, pose.u);
      fish.root.visible = !!p && p.depth > 0.25;
      if (!fish.root.visible) continue;
      const next = fishPose(fish.habitat, time + 0.08, fish.index),
        q = waterPoint(next.s, next.u);
      const y = Math.max(p.bed + 0.14, p.level - 0.25 - 0.07 * Math.sin(time * 0.9 + fish.index));
      fish.root.position.set(p.x, Math.min(p.level - 0.12, y), -pose.s);
      if (q) fish.root.rotation.y = Math.atan2(-(q.x - p.x), next.s - pose.s);
      fish.tail.rotation.y = Math.sin(time * 8.4 + fish.index * 1.7 + fish.habitat.phase) * 0.52;
      fish.body.rotation.y = Math.sin(time * 8.4 + fish.index * 1.7) * 0.045;
      fish.bodyMaterial.opacity = pose.opacity * 0.92;
      fish.finMaterial.opacity = pose.opacity * 0.74;
    }
    for (const leaf of life.leaves) {
      const pose = leafPose(leaf, time),
        p = waterPoint(pose.s, pose.u);
      leaf.root.visible = !!p && p.depth > 0.07;
      if (!leaf.root.visible) continue;
      leaf.root.position.set(
        p.x,
        p.level + 0.022 + Math.sin(time * 1.8 + leaf.phase) * 0.005,
        -pose.s,
      );
      leaf.root.rotation.set(
        Math.sin(time * 1.2 + leaf.phase) * 0.035,
        leaf.angle + time * leaf.spin,
        Math.cos(time + leaf.phase) * 0.035,
      );
      leaf.mat.opacity = pose.opacity * 0.94;
    }
  }
}
