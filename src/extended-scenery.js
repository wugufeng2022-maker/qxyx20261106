import { FIELD_RIDE, fieldLane, farmTrackClearance } from './field-ride.js';
import { scenicProfile, scenicFlowerWeight, vergeSceneAt } from './scenic-rhythm.js';
import { inGrassZone, visibleGroundAt } from './grass-tumble.js';
import * as THREE from 'three';
import {
  EXTENDED_REGIONS,
  regionWeight,
  CLEAR_LAKE,
  FOREST_RIDE,
  centerAt,
  forestGladeAt,
  forestGoldAt,
  forestRideWeight,
  groundAt,
  heightAt,
  extendedLandscapeAt,
  extendedWaterAt,
  CHUNK_LENGTH,
  ROAD_HALF_WIDTH,
  rng,
} from './route.js';
import { applyVegetationBreeze, plantInstances } from './vegetation.js';
import { paintSurface } from './painterly.js';
import { WALKER, walkerLane, smooth, orchardPathExcludes } from './orchard-walk.js';
import { addCreekWater, addClearLakeWater } from './creek.js';
import { creekStones } from './creek-life.js';
import { riverFieldPlanting } from './habitat-planting.js';

// Original low-poly field props; vegetation uses the existing licensed CC0 library.
const material = (color, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 1, ...extra });
const bark = material('#82704e'),
  leaves = material('#ffffff', { flatShading: true }),
  fruit = material('#ffffff');
const wood = material('#b29a72'),
  stone = material('#a3a896'),
  crop = material('#ffffff', { side: THREE.DoubleSide });
const waterMaterial = material('#9fbfc0', { roughness: 0.35, metalness: 0.12 });
paintSurface(waterMaterial);
const transform = new THREE.Object3D(),
  tint = new THREE.Color();
function batch(group, name, geometry, mat, points) {
  if (!points.length) {
    geometry.dispose();
    return;
  }
  const mesh = new THREE.InstancedMesh(geometry, mat, points.length);
  mesh.name = name;
  points.forEach((p, i) => {
    transform.position.set(...p.pos);
    transform.scale.set(...p.scale);
    transform.rotation.set(...(p.rot || [0, 0, 0]));
    transform.updateMatrix();
    mesh.setMatrixAt(i, transform.matrix);
    if (p.color) mesh.setColorAt(i, tint.set(p.color));
  });
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}
const point = (x, s, w, h = w, color) => ({
  pos: [x, groundAt(x, s), -s],
  scale: [w, h, w],
  color,
});
function orchard(group, index) {
  const trunks = [],
    crowns = [],
    fruits = [],
    random = rng(index * 313 + 19),
    start = index * CHUNK_LENGTH;
  // Globally aligned rows are intentional cultivation, broken by broad grassy aisles.
  for (let s = Math.ceil(start / 12) * 12; s < start + CHUNK_LENGTH; s += 12)
    for (const side of [-1, 1])
      for (let row = 0; row < 4; row++) {
        const at = s + (row % 2) * 2;
        if (at >= start + CHUNK_LENGTH) continue;
        const p = scenicProfile(at),
          w =
            extendedLandscapeAt(at).orchard *
            (at < 3696 ? 0.72 + p.trees * 0.19 : 0.25 + p.trees * 0.75);
        if (random() > w) continue;
        const rowSetback = (1 - smooth(3264, 3405, at)) * (8 + Math.sin(s * 0.092 + row) * 4);
        const x = centerAt(at) + side * (9 + row * 11 + rowSetback),
          y = visibleGroundAt(x, at),
          h = 3.1 + random() * 0.8;
        trunks.push({ pos: [x, y + h * 0.37, -at], scale: [0.2, h * 0.74, 0.2] });
        for (let n = 0; n < 3; n++)
          crowns.push({
            pos: [x + (n - 1) * 0.95, y + h - 0.1 + (n === 1 ? 0.4 : 0), -at + (n % 2) * 0.35],
            scale: [1.65, 1.35, 1.65],
            color: ['#8ca76b', '#a9b975', '#9bb179'][row % 3],
          });
        for (let n = 0; n < 7; n++) {
          const a = n * 2.4 + random();
          fruits.push({
            pos: [x + Math.cos(a) * 1.7, y + h - 0.35 + random() * 0.75, -at + Math.sin(a) * 1.45],
            scale: [0.14, 0.16, 0.14],
            color: n % 2 ? '#d3a25e' : '#ba7962',
          });
        }
      }
  if (start <= WALKER.end && start + CHUNK_LENGTH > WALKER.end) {
    const s = WALKER.end - 0.4,
      x = centerAt(s) - 7.25,
      y = visibleGroundAt(x, s);
    trunks.push({ pos: [x, y + 1.22, -s], scale: [0.25, 2.55, 0.25] });
    for (const [dx, dy, dz] of [
      [-0.92, 0, 0.2],
      [0.21, 0.44, -0.35],
      [1.08, 0, 0.12],
    ]) {
      crowns.push({
        pos: [x + dx, y + 3.25 + dy, -s + dz],
        scale: [1.68, 1.33, 1.56],
        color: '#9eb57b',
      });
    }
  }
  batch(group, 'Low fruit tree trunks', new THREE.CylinderGeometry(1, 1.3, 1, 5), bark, trunks);
  const crown = batch(
    group,
    'Rounded orchard crowns',
    new THREE.IcosahedronGeometry(1, 1),
    leaves,
    crowns,
  );
  if (crown) crown.castShadow = true;
  batch(group, 'Small orchard fruit', new THREE.IcosahedronGeometry(1, 0), fruit, fruits);
  // One fixed collection shelter, not a repeated roadside reward prop.
  if (start <= 3810 && start + CHUNK_LENGTH > 3810) {
    const s = 3810,
      x = centerAt(s) - 8,
      y = groundAt(x, s),
      props = [];
    for (let i = 0; i < 3; i++)
      props.push({ pos: [x + i * 0.8, y + 0.3, -s], scale: [0.65, 0.6, 0.6] });
    batch(group, 'Orchard harvest crates', new THREE.BoxGeometry(1, 1, 1), wood, props);
  }
}
const gardenPath = material('#c5b695'),
  shedRoof = material('#8c8269'),
  shedDoor = material('#888e69');
function orchardWalkway(group, index) {
  const chunkStart = index * CHUNK_LENGTH,
    chunkEnd = chunkStart + CHUNK_LENGTH;
  const begin = Math.max(chunkStart, WALKER.start - 20),
    end = Math.min(chunkEnd, WALKER.end);
  if (begin < end) {
    const positions = [],
      indices = [];
    for (let s = begin; s <= end; s++) {
      const width = 0.4 * smooth(WALKER.start - 20, WALKER.start - 12, s);
      for (const side of [-1, 1]) {
        const x = centerAt(s) + walkerLane(s) + side * width;
        positions.push(x, visibleGroundAt(x, s) + 0.012, -s);
      }
      if (s < end) {
        const a = (s - begin) * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const path = new THREE.Mesh(geometry, gardenPath);
    path.name = 'Orchard walking path';
    path.receiveShadow = true;
    group.add(path);
  }
  const s = 3444;
  if (s < chunkStart || s >= chunkEnd) return;
  const x = centerAt(s) + 13,
    y = visibleGroundAt(x, s);
  const shed = new THREE.Group();
  shed.name = 'Orchard tool shed';
  shed.position.set(x, y, -s);
  shed.rotation.y = -0.38;
  group.add(shed);
  function box(w, h, d, x, y, z, mat) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    shed.add(mesh);
    return mesh;
  }
  box(3.45, 0.45, 2.75, 0, 0.025, 0, stone);
  box(3.3, 2, 2.6, 0, 1.18, 0, wood);
  box(0.91, 1.67, 0.07, -0.58, 1.05, 1.315, shedDoor);
  box(0.74, 0.58, 0.08, 0.67, 1.37, 1.32, stone);
  for (const z of [-0.72, 0.72])
    box(3.7, 0.12, 1.58, 0, 2.34, z, shedRoof).rotation.x = z > 0 ? 0.24 : -0.24;
}
function wheatGeometry(distant = false) {
  const positions = [],
    indices = [];
  const vertex = (x, y, z) => {
    positions.push(x, y, z);
    return positions.length / 3 - 1;
  };
  // Three slightly splayed stalks per tuft, with rounded, short segmented ears.
  // A four-sided cross section gives body from every angle without flat arrow cards.
  for (const [dx, dz, dy] of [
    [-0.18, 0.03, 0],
    [0.16, 0.12, -0.08],
    [0.02, -0.18, 0.04],
  ]) {
    if (distant) {
      // A crossed silhouette is enough for each slender ear across the field.
      for (const [x, z] of [
        [0.068, 0],
        [0, 0.068],
      ]) {
        const n = positions.length / 3;
        vertex(dx, 0, dz);
        vertex(dx + 0.05 - x, 0.78 + dy, dz - z);
        vertex(dx + 0.05, 0.98 + dy, dz);
        vertex(dx + 0.05 + x, 0.8 + dy, dz + z);
        indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
      }
      continue;
    }
    for (const angle of [0, Math.PI / 2]) {
      const a = Math.cos(angle) * 0.012,
        b = Math.sin(angle) * 0.012;
      const n = positions.length / 3;
      vertex(dx - a, 0, dz - b);
      vertex(dx + a, 0, dz + b);
      vertex(dx + 0.05 + a, 0.77 + dy, dz + b);
      vertex(dx + 0.05 - a, 0.77 + dy, dz - b);
      indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    const n = positions.length / 3;
    for (const [y, r] of [
      [0.68, 0.025],
      [0.82, 0.075],
      [0.98, 0.018],
    ])
      for (let j = 0; j < 4; j++) {
        const angle = (j * Math.PI) / 2;
        vertex(dx + 0.05 + Math.cos(angle) * r, y + dy, dz + Math.sin(angle) * r * 0.8);
      }
    for (let ring = 0; ring < 2; ring++)
      for (let j = 0; j < 4; j++) {
        const a = n + ring * 4 + j,
          b = n + ring * 4 + ((j + 1) % 4);
        indices.push(a, b, a + 4, b, b + 4, a + 4);
      }
    indices.push(n, n + 2, n + 1, n, n + 3, n + 2, n + 8, n + 9, n + 10, n + 8, n + 10, n + 11);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
const wheatMaterial = material('#ffffff', { side: THREE.DoubleSide });
applyVegetationBreeze(wheatMaterial, 0.26);
const wheatRegion = EXTENDED_REGIONS.find((region) => region.key === 'wheat');
// The new river fields reuse the same seed-head geometry and wind shader.
export function addRiverField(group, index) {
  const { near, far, young } = riverFieldPlanting(index);
  batch(group, 'River grain near', wheatGeometry(), wheatMaterial, near);
  batch(group, 'River grain distance', wheatGeometry(true), wheatMaterial, far);
  plantInstances(group, 'Grass_Large_Extruded', young);
}
function fields(group, index) {
  const start = index * CHUNK_LENGTH;
  if (start + CHUNK_LENGTH <= wheatRegion.start - 90 || start >= wheatRegion.end + 90) return;
  const random = rng(index * 617 + 57),
    wheat = [],
    distantWheat = [],
    bales = [];
  for (let i = 0; i < 6500; i++) {
    const s = (index + random()) * CHUNK_LENGTH;
    if (random() > regionWeight(s, wheatRegion)) continue;
    const side = i % 2 ? 1 : -1,
      d = 6 + random() * 64;
    // Plant strips leave visible winding green drainage gaps between fields.
    if (Math.sin(s * 0.014 + d * 0.035) > 0.93 || (d > 48 && side === -1)) continue;
    const x = centerAt(s) + side * d,
      h = 0.72 + 0.12 * Math.sin(s * 0.07 + d * 0.13) + random() * 0.18;
    if (!farmTrackClearance(x, s, 0.4)) continue;
    const verge = vergeSceneAt(s);
    // A margin of grass or flowers reads as its own scene between the wheat blocks.
    if (verge?.side === side && d < 6 + verge.strength * (11 + 2 * Math.sin(s * 0.086))) continue;
    const patch = d > 24 ? distantWheat : wheat;
    patch.push({
      ...point(x, s, 1.0 + random() * 0.25, h, ['#c6b47a', '#d5c28a', '#bda870'][i % 3]),
      rot: [0, random() * Math.PI, 0],
    });
  }
  batch(group, 'Golden wheat fields', wheatGeometry(), wheatMaterial, wheat);
  batch(group, 'Distant wheat ears', wheatGeometry(true), wheatMaterial, distantWheat);
  for (const [s, side, d] of [
    [4450, -1, 16],
    [4585, 1, 25],
    [4850, -1, 21],
    [5020, 1, 34],
  ])
    if (Math.floor(s / CHUNK_LENGTH) === index) {
      const x = centerAt(s) + side * d,
        y = groundAt(x, s);
      bales.push({ pos: [x, y + 0.85, -s], scale: [0.85, 1.8, 0.85], rot: [0, 0, Math.PI / 2] });
    }
  batch(group, 'Gathered hay rolls', new THREE.CylinderGeometry(1, 1, 1, 12), wood, bales);
}
const farmSoil = material('#bcb08a', { vertexColors: true });
function farmTurnoff(group, index) {
  const start = index * CHUNK_LENGTH,
    end = start + CHUNK_LENGTH;
  if (end <= FIELD_RIDE.entry - 10 || start >= FIELD_RIDE.barn + 5) return;
  for (const side of [0, 1]) {
    const from = Math.max(start, FIELD_RIDE.entry - 10),
      last = side ? FIELD_RIDE.barn + 5 : FIELD_RIDE.fork + 8;
    const to = Math.min(end, last),
      positions = [],
      colors = [],
      indices = [];
    if (from >= to) continue;
    for (let s = from; s <= to; s++) {
      const width =
        (side ? 1.15 : 0.95) *
        smooth(FIELD_RIDE.entry - 10, FIELD_RIDE.entry + 3, s) *
        (side ? 1 : 1 - smooth(last - 16, last, s));
      const lane = fieldLane(s, side);
      for (const across of [-1, -0.58, 0, 0.58, 1]) {
        const x = centerAt(s) + lane + across * width * (1 + 0.065 * Math.sin(s * 0.53));
        const worn =
          Math.abs(across) === 0.58 ? 0.99 : 0.89 + 0.035 * Math.sin(s * 0.38 + across * 2);
        colors.push(worn, worn, Math.abs(across) === 0.58 ? worn : worn * 0.91);
        positions.push(x, visibleGroundAt(x, s) + 0.026, -s);
      }
      if (s < to)
        for (let col = 0; col < 4; col++) {
          const a = (s - from) * 5 + col;
          indices.push(a, a + 1, a + 5, a + 1, a + 6, a + 5);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const path = new THREE.Mesh(g, farmSoil);
    path.name = 'Farm wheel track';
    path.receiveShadow = true;
    group.add(path);
  }
  const s = FIELD_RIDE.barn;
  if (start > s || end <= s) return;
  const x = centerAt(s) + fieldLane(s, 1),
    y = visibleGroundAt(x, s);
  const posts = [],
    hay = [],
    roof = [];
  for (const dx of [-2.35, 2.35])
    for (const ds of [-2.5, 2.5]) {
      const foot = visibleGroundAt(x + dx, s + ds) - 0.12;
      posts.push({
        pos: [x + dx, (foot + y + 2.95) / 2, -s - ds],
        scale: [0.14, y + 2.95 - foot, 0.14],
      });
    }
  for (const side of [-1, 1])
    roof.push({
      pos: [x + side * 1.29, y + 3.04, -s],
      scale: [2.7, 0.15, 5.8],
      rot: [0, 0, -side * 0.21],
    });
  for (const [dx, ds] of [
    [1.45, 0.8],
    [1.45, -0.7],
    [-1.38, 1.5],
  ]) {
    hay.push({
      pos: [x + dx, visibleGroundAt(x + dx, s + ds) + 0.53, -s - ds],
      scale: [0.57, 1.08, 0.57],
      rot: [0, 0, Math.PI / 2],
      color: '#d2b87b',
    });
  }
  batch(group, 'Hay shelter posts', new THREE.BoxGeometry(1, 1, 1), wood, posts);
  batch(group, 'Hay shelter roof', new THREE.BoxGeometry(1, 1, 1), shedRoof, roof).castShadow =
    true;
  batch(group, 'Fresh hay under cover', new THREE.CylinderGeometry(1, 1, 1, 12), crop, hay);
}
function sideWater(group, index) {
  if ((index + 1) * CHUNK_LENGTH <= 9150) return;
  const positions = [],
    indices = [],
    reeds = [],
    stones = [],
    random = rng(index * 727 + 81);
  for (let j = 0; j <= 32; j++) {
    const s = index * CHUNK_LENGTH + j * 2,
      w = extendedWaterAt(s);
    const offset = w?.offset || 32,
      half = w?.halfWidth || 0,
      level = w?.level || -1.8;
    positions.push(centerAt(s) + offset - half, level, -s, centerAt(s) + offset + half, level, -s);
    // In the ecotone the ground itself occludes the water until a continuous bank forms.
    if (j < 32 && w) {
      const n = j * 2;
      indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  }
  if (indices.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, waterMaterial);
    mesh.name = 'Continuous side water';
    group.add(mesh);
  }
  for (let i = 0; i < 500; i++) {
    const s = (index + random()) * CHUNK_LENGTH,
      w = extendedWaterAt(s);
    if (!w || w.strength < 0.45) continue;
    const side = i % 6 === 0 ? 1 : -1,
      x = centerAt(s) + w.offset + side * (w.halfWidth + random() * 4 - 1),
      y = groundAt(x, s);
    if (y < w.level - 0.1) continue;
    const h = 0.55 + random() * 0.7;
    reeds.push({
      ...point(x, s, h * 0.52, h, ['#a6b47f', '#b8ba87', '#879d70'][i % 3]),
      rot: [0, random() * 6.28, 0],
    });
    if (i % 23 === 0)
      stones.push({ pos: [x, y - 0.12, -s], scale: [0.7, 0.45, 0.55], rot: [0, random() * 6, 0] });
  }
  plantInstances(group, 'Grass_Large_Extruded', reeds);
  batch(group, 'Worn river bank rocks', new THREE.IcosahedronGeometry(1, 1), stone, stones);
}
function creekBank(group, index) {
  const start = index * CHUNK_LENGTH,
    end = start + CHUNK_LENGTH;
  if (extendedWaterAt(start)?.kind !== 'river' && extendedWaterAt(end)?.kind !== 'river') return;
  addCreekWater(group, index);
  const rocks = [],
    boulders = [],
    shingle = [],
    grasses = [],
    blooms = [],
    trees = [],
    alders = [],
    random = rng(index * 1439 + 791);
  const rockColors = ['#969582', '#b4ac98', '#797d6f', '#a2987e', '#87958b', '#c0b7a1'];
  for (const { s, u, seed } of creekStones(start, end)) {
    const w = extendedWaterAt(s);
    if (!w || w.strength < 0.75) continue;
    const x = centerAt(s) + w.offset + (u * 2 - 1) * w.halfWidth;
    const bed = groundAt(x, s),
      depth = Math.max(0, w.level - bed);
    const h = depth * 0.52 + 0.14 + seed * 0.16;
    boulders.push({
      pos: [x, bed + h * 0.86, -s],
      scale: [0.38 + seed * 0.55, h, 0.43 + random() * 0.69],
      rot: [(random() - 0.5) * 0.25, random() * 6.28, (random() - 0.5) * 0.3],
      color: rockColors[Math.floor(random() * rockColors.length)],
    });
    if (seed > 0.62) {
      const smallX = x + 0.6,
        smallS = s + 0.9,
        y = groundAt(smallX, smallS);
      rocks.push({
        pos: [smallX, y + 0.14, -smallS],
        scale: [0.3, 0.25, 0.46],
        rot: [0.1, seed * 6, -0.2],
        color: rockColors[2],
      });
    }
  }
  for (let i = 0; i < 255; i++) {
    const s = start + random() * CHUNK_LENGTH,
      w = extendedWaterAt(s);
    if (!w || w.strength < 0.45) continue;
    const side = i % 3 === 0 ? 1 : -1,
      bank = centerAt(s) + w.offset + side * w.halfWidth;
    const x = bank + side * (random() * 2.4 - 0.62),
      y = groundAt(x, s);
    const cover = 0.58 + 0.38 * Math.sin(s * 0.24 + Math.sin(s * 0.071) * 1.7);
    if (y > w.level + 0.045 && random() < cover) {
      const h = 0.17 + random() * (side < 0 ? 0.24 : 0.61);
      grasses.push({
        ...point(x, s, 0.44 + h * 0.15, h, side < 0 ? '#b4c793' : '#a0b686'),
        rot: [0, random() * 6.28, 0],
      });
      if (i % 7 === 0 && side < 0) blooms.push(point(x, s, 0.32, 0.4, '#f3e6bc'));
    }
    if (i % 4 !== 0 || Math.sin(s * 0.59 + side * 2.8) < -0.34) continue;
    const pebbleX = bank - side * (random() * 0.95 + 0.08),
      pebbleY = groundAt(pebbleX, s),
      radius = 0.09 + random() * 0.23;
    (i % 3 === 0 ? shingle : rocks).push({
      pos: [pebbleX, pebbleY + 0.02, -s],
      scale: [
        radius * (0.8 + random() * 0.7),
        radius * (0.27 + random() * 0.42),
        radius * (0.7 + random() * 0.6),
      ],
      rot: [random() * 0.24, random() * 6.28, random() * 0.2],
      color: rockColors[Math.floor(random() * rockColors.length)],
    });
  }
  // Scattered gravel bars alternate with open sandy beds, rather than one repeated stone row.
  for (let i = 0; i < 100; i++) {
    const s = start + random() * CHUNK_LENGTH,
      w = extendedWaterAt(s);
    if (
      w?.kind !== 'river' ||
      w.strength < 0.72 ||
      Math.sin(s * 0.19) + 0.6 * Math.sin(s * 0.067) < 0.05
    )
      continue;
    const u = 0.12 + random() * 0.76,
      x = centerAt(s) + w.offset + (u * 2 - 1) * w.halfWidth,
      y = groundAt(x, s);
    const r = 0.04 + random() ** 2 * 0.17;
    shingle.push({
      pos: [x, y + r * 0.18, -s],
      scale: [r, r * (0.25 + random() * 0.26), r * (0.65 + random() * 0.55)],
      rot: [random() * 0.2, random() * 6.28, 0],
      color: rockColors[Math.floor(random() * rockColors.length)],
    });
  }
  for (let s = Math.ceil(start / 7) * 7; s < end; s += 7) {
    const w = extendedWaterAt(s);
    if (!w || w.strength < 0.24) continue;
    const grove = Math.sin(s * 0.073) + 0.55 * Math.sin(s * 0.17);
    const x = centerAt(s) + w.offset + w.halfWidth + 1.7 + random() * 3.1;
    if (grove > -0.25) {
      const h = 3.5 + random() * 2.8;
      const tree = {
        ...point(x, s, h * 0.87, h, ['#829b6a', '#a5b582', '#8ca97a'][Math.floor(random() * 3)]),
        rot: [0, random() * 6.28, 0],
      };
      (grove > 0.4 ? trees : alders).push(tree);
    }
    if (grove > 0.7) {
      const h = 3.2 + random() * 2.3,
        x = centerAt(s) - 5.7 - random() * 2.2;
      trees.push({ ...point(x, s, h * 0.87, h, '#a6b884'), rot: [0, random() * 6.28, 0] });
    }
  }
  const boulderGeometry = new THREE.IcosahedronGeometry(1, 1),
    vertices = boulderGeometry.attributes.position;
  // Deform by position, preserving coincident vertices so there are no cracks in the silhouette.
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      y = vertices.getY(i),
      z = vertices.getZ(i);
    const weathering =
      1 + 0.13 * Math.sin(x * 5.4 + y * 3.3 + z * 4.8) + 0.06 * Math.sin(z * 9 - x * 3);
    vertices.setXYZ(i, x * weathering, y * weathering, z * weathering);
  }
  boulderGeometry.computeVertexNormals();
  batch(group, 'Weathered creek boulders', boulderGeometry, stone, boulders);
  batch(group, 'Rounded creek cobbles', new THREE.IcosahedronGeometry(1, 1), stone, rocks);
  batch(
    group,
    'Flat creek shingle and submerged gravel',
    new THREE.DodecahedronGeometry(1, 0),
    stone,
    shingle,
  );
  plantInstances(group, 'Grass_Large_Extruded', grasses);
  plantInstances(group, 'Flower_2_Clump', blooms);
  plantInstances(group, 'MeadowBroadleaf', trees);
  plantInstances(group, 'BirchTree_3', alders);
}
function clearLakeBank(group, index, groundMesh) {
  const start = index * CHUNK_LENGTH,
    end = start + CHUNK_LENGTH;
  if (start >= CLEAR_LAKE.end || end <= CLEAR_LAKE.start) return;
  addClearLakeWater(group, index);
  const random = rng(index * 1789 + 63),
    pebbles = [],
    reeds = [],
    trees = [];
  const tints = ['#e1d1a8', '#a7a78c', '#ccbaa0', '#9aa89a'];
  for (let i = 0; i < 180; i++) {
    const s = start + random() * CHUNK_LENGTH,
      w = extendedWaterAt(s);
    if (w?.kind !== 'clearLake' || w.strength < 0.56) continue;
    const near = centerAt(s) + w.offset - w.halfWidth;
    const x = near + 0.6 + random() ** 1.5 * 7.8,
      y = groundAt(x, s);
    const r = 0.09 + random() * 0.31;
    pebbles.push({
      pos: [x, y + 0.035, -s],
      scale: [r, r * 0.54, r * 0.84],
      rot: [0, random() * Math.PI, 0.1],
      color: tints[i % 4],
    });
    if (i % 6 === 0 && Math.sin(s * 0.17) + 0.42 * Math.sin(s * 0.41) > 0.3) {
      const edge = near - random() * 0.65;
      reeds.push({
        ...point(edge, s, 0.5, 0.18 + random() * 0.3, '#96b084'),
        rot: [0, random() * 6.28, 0],
      });
    }
  }
  const groundRay = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  for (let s = Math.ceil(start / 9) * 9; s < end; s += 9) {
    const w = extendedWaterAt(s);
    if (w?.kind !== 'clearLake' || w.strength < 0.35 || Math.sin(s * 0.092) < -0.42) continue;
    const x = centerAt(s) + w.offset + w.halfWidth + 5 + random() * 13;
    const h = 4.8 + random() * 5;
    groundRay.ray.origin.set(x, heightAt(s) + 70, -s);
    const hit = groundRay.intersectObject(groundMesh, false)[0];
    if (!hit) continue;
    trees.push({
      pos: [x, hit.point.y - 0.14, -s],
      scale: [h * 0.78, h, h * 0.78],
      color: '#91aa8d',
      rot: [0, random() * 6.28, 0],
    });
  }
  batch(
    group,
    'Pale pebbles in clear shallows',
    new THREE.IcosahedronGeometry(1, 1),
    stone,
    pebbles,
  );
  plantInstances(group, 'Grass_Large_Extruded', reeds);
  plantInstances(group, 'MeadowBroadleaf', trees);
}

const forestWood = material('#a18c6d'),
  needles = material('#a6b78b', { flatShading: true, vertexColors: true });
const autumnLeaves = material('#ffffff', { flatShading: true });
const fernMaterial = material('#8aa760', { side: THREE.DoubleSide });
applyVegetationBreeze(fernMaterial, 0.3);

function pineBoughGeometry() {
  const positions = [],
    colors = [],
    indices = [];
  const sides = 13,
    rings = [
      [-0.48, 0.61],
      [-0.32, 1],
      [0.03, 0.72],
      [0.33, 0.36],
      [0.5, 0.065],
    ];
  for (const [ring, [height, radius]] of rings.entries()) {
    for (let i = 0; i < sides; i++) {
      const a = (i * 2 * Math.PI) / sides + ring * 0.15;
      const ragged = 0.84 + 0.14 * Math.sin(i * 2.43 + ring * 0.76) + 0.09 * Math.cos(i * 4.12);
      positions.push(
        Math.cos(a) * radius * ragged,
        height + Math.sin(i * 1.95 + ring * 0.7) * radius * 0.09,
        Math.sin(a) * radius * ragged,
      );
      const shade = 0.72 + 0.053 * ring + 0.06 * Math.sin(i * 2.21 + ring * 0.76);
      colors.push(shade * 0.96, shade, shade * 0.94);
      if (ring < rings.length - 1) {
        const lower = ring * sides + i,
          next = ring * sides + ((i + 1) % sides);
        indices.push(lower, lower + sides, next, next, lower + sides, next + sides);
      }
    }
  }
  for (let i = 1; i < sides - 1; i++) {
    indices.push(0, i, i + 1);
    const top = (rings.length - 1) * sides;
    indices.push(top, top + i + 1, top + i);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function fernGeometry() {
  const positions = [];
  for (let frond = 0; frond < 7; frond++) {
    const angle = frond * 2.399,
      dx = Math.cos(angle),
      dz = Math.sin(angle);
    const reach = 0.55 + 0.32 * Math.sin(frond * 2.17) ** 2;
    let previousRadius = 0,
      previousHeight = 0;
    for (let i = 1; i <= 8; i++) {
      const t = i / 9,
        r = reach * t,
        y = 0.72 * Math.sin(t * 2.15);
      const length = reach * (0.29 * Math.sin(t * Math.PI) + 0.045);
      positions.push(
        dx * previousRadius,
        previousHeight,
        dz * previousRadius,
        dx * r - dz * 0.014,
        y,
        dz * r + dx * 0.014,
        dx * r + dz * 0.014,
        y,
        dz * r - dx * 0.014,
      );
      for (const side of [-1, 1]) {
        positions.push(
          dx * r,
          y,
          dz * r,
          dx * (r + 0.075) - side * dz * length,
          y + 0.06,
          dz * (r + 0.075) + side * dx * length,
          dx * (r + 0.082),
          y + 0.036,
          dz * (r + 0.082),
        );
      }
      previousRadius = r;
      previousHeight = y;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function forestRide(group, index, groundMesh) {
  const start = index * CHUNK_LENGTH,
    end = start + CHUNK_LENGTH;
  if (end <= FOREST_RIDE.start || start >= FOREST_RIDE.end) return;
  const random = rng(index * 1927 + 41),
    trunks = [],
    crowns = [],
    goldCrowns = [],
    ferns = [],
    moss = [];
  const greens = ['#557849', '#72945d', '#526f46', '#718553'];
  const golds = ['#a6914d', '#c79750', '#bc8244', '#d4aa62', '#9da052'];
  const woods = ['#77614b', '#90775d', '#695a47'];
  const groundRay = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  for (const side of [-1, 1])
    for (const near of [true, false])
      for (let slot = Math.floor(start / 6) - 1; slot < Math.ceil(end / 6); slot++) {
        // Global slots keep adjacent trunks apart even when two chunks load independently.
        const treeRandom = rng(slot * 1877 + (side > 0 ? 631 : 19) + (near ? 101 : 1631));
        const s = slot * 6 + (near ? 0 : 2.8) + treeRandom() * 2.75;
        if (s < start || s >= end) continue;
        const density = forestRideWeight(s) * (1 - 0.68 * forestGladeAt(s));
        const d = near ? 5.45 + treeRandom() * 4.5 : 12 + treeRandom() * 27;
        const x = centerAt(s) + side * d;
        const water = extendedWaterAt(s);
        if (
          treeRandom() > density * (near ? 0.94 : 0.72) ||
          (water && groundAt(x, s) <= water.level + 0.5)
        )
          continue;
        if (water?.kind === 'river' && side > 0 && d < water.offset + water.halfWidth + 2.2)
          continue;
        groundRay.ray.origin.set(x, heightAt(s) + 70, -s);
        const ground = groundRay.intersectObject(groundMesh, false)[0];
        if (!ground) continue;
        const y = ground.point.y - 0.16,
          h = 9.0 + treeRandom() * 8.8,
          r = 0.24 + treeRandom() * 0.29;
        const rootDepth = 0.28;
        const turn = treeRandom() * Math.PI * 2,
          crownWidth = 1.7 + treeRandom() * 1.8;
        const golden = treeRandom() < forestGoldAt(s) * 0.92;
        const trunkHeight = h * (golden ? 0.76 : 0.94);
        trunks.push({
          pos: [x, y + (trunkHeight - rootDepth) * 0.5, -s],
          scale: [r, trunkHeight + rootDepth, r],
          rot: [0, turn, 0],
          color: woods[slot % woods.length],
        });
        if (golden) {
          for (let lobe = 0; lobe < 7; lobe++) {
            const angle = turn + lobe * 2.399;
            const reach = lobe === 0 ? 0 : crownWidth * (0.32 + treeRandom() * 0.22);
            const spread = crownWidth * (0.44 + treeRandom() * 0.24);
            goldCrowns.push({
              pos: [
                x + Math.cos(angle) * reach,
                y + h * (lobe === 0 ? 0.85 : 0.68 + treeRandom() * 0.14),
                -s + Math.sin(angle) * reach,
              ],
              scale: [
                spread,
                h * (0.13 + treeRandom() * 0.075),
                spread * (0.76 + treeRandom() * 0.24),
              ],
              rot: [0.16, angle, 0.12],
              color: golds[(slot + lobe) % golds.length],
            });
          }
          continue;
        }
        const layers = slot % 3 === 0 ? 3 : 4;
        for (let tier = 0; tier < layers; tier++) {
          const upper = tier / (layers - 1),
            spread = crownWidth * (1 - upper * 0.54),
            lean = 0.2 + treeRandom() * 0.52;
          crowns.push({
            pos: [
              x + Math.cos(turn + tier) * lean,
              y + h * (0.57 + upper * 0.37),
              -s + Math.sin(turn + tier) * lean,
            ],
            scale: [spread, h * (0.29 - tier * 0.018), spread * (0.84 + treeRandom() * 0.28)],
            rot: [0, turn + tier * 0.72, 0],
            color: greens[(slot + tier) % greens.length],
          });
        }
      }
  for (let i = 0; i < 230; i++) {
    const s = start + random() * CHUNK_LENGTH,
      shade = forestRideWeight(s),
      side = i % 2 ? -1 : 1;
    const d = 2.8 + random() ** 1.5 * 14;
    if (random() > shade * (0.67 + 0.25 * Math.sin(s * 0.35 + d * 0.9))) continue;
    const x = centerAt(s) + side * d,
      h = 0.2 + random() * 0.42;
    const water = extendedWaterAt(s),
      y = visibleGroundAt(x, s);
    if (water && y < water.level + 0.24) continue;
    ferns.push({
      pos: [x, y - 0.045, -s],
      scale: [h * 1.4, h, h * 1.4],
      rot: [0, random() * Math.PI * 2, 0],
      color: ['#6f9a62', '#84a16e', '#679263', '#a3b478'][i % 4],
    });
    if (i % 14 === 0 && d > 4.2) {
      const size = 0.2 + random() * 0.42;
      moss.push({
        pos: [x, y + 0.04, -s],
        scale: [size, size * 0.5, size * 0.87],
        rot: [0, random() * Math.PI, 0],
        color: '#a1ab86',
      });
    }
  }
  const woodMesh = batch(
    group,
    'Forest trunks',
    new THREE.CylinderGeometry(0.53, 1, 1, 9),
    forestWood,
    trunks,
  );
  const crownsMesh = batch(group, 'Layered pine crowns', pineBoughGeometry(), needles, crowns);
  const goldMesh = batch(
    group,
    'Sunlit golden crowns',
    new THREE.IcosahedronGeometry(1, 1),
    autumnLeaves,
    goldCrowns,
  );
  if (woodMesh) woodMesh.castShadow = true;
  if (crownsMesh) crownsMesh.castShadow = true;
  if (goldMesh) goldMesh.castShadow = true;
  batch(group, 'Ferns under the pines', fernGeometry(), fernMaterial, ferns);
  batch(group, 'Moss on forest stones', new THREE.IcosahedronGeometry(1, 1), stone, moss);
}

function groves(group, index) {
  const random = rng(index * 1277 + 67),
    trees = Array.from({ length: 5 }, () => []),
    grass = [[], []],
    flowers = [[], [], []];
  for (let i = 0; i < 125; i++) {
    const s = (index + random()) * CHUNK_LENGTH,
      e = extendedLandscapeAt(s);
    // Forest encloses the road; upland meadows leave wide views and a low skyline.
    const density =
      e.valley * 0.94 +
      e.river * 0.16 +
      e.terraces * 0.13 +
      e.ridge * 0.012 +
      e.bay * 0.1 +
      e.wheat * 0.035;
    if (random() > density * (0.14 + scenicProfile(s).trees * 0.86)) continue;
    const side = i % 2 ? 1 : -1,
      d = 7 + random() ** 0.7 * 70,
      x = centerAt(s) + side * d,
      w = extendedWaterAt(s);
    if (w && groundAt(x, s) < w.level + 0.25) continue;
    if (w && w.kind !== 'bay' && side > 0 && d < w.offset + w.halfWidth + 4) continue;
    const h = e.valley > 0.5 ? 10 + random() * 8 : 3 + random() * 3.4;
    if (!farmTrackClearance(x, s, h * 0.65)) continue;
    trees[i % 5].push({
      ...point(
        x,
        s,
        h * (e.valley > 0.5 ? 0.67 : 1.12),
        h,
        e.valley > 0.5 ? ['#84a78f', '#73977b', '#9bb89b'][i % 3] : '#b3c69a',
      ),
      rot: [0, random() * 6.28, 0],
    });
  }
  trees.forEach((p, i) => plantInstances(group, `BirchTree_${i + 1}`, p));
  for (let i = 0; i < 760; i++) {
    const s = (index + random()) * CHUNK_LENGTH,
      e = extendedLandscapeAt(s),
      side = i % 2 ? 1 : -1,
      d = 2.7 + random() ** 1.3 * 40,
      x = centerAt(s) + side * d,
      w = extendedWaterAt(s);
    if (w && groundAt(x, s) < w.level + 0.18) continue;
    if (orchardPathExcludes(x, s, -0.73) || !farmTrackClearance(x, s, 0.15)) continue;
    // Sparse ridge grass and carpet-like valley understory have different silhouettes.
    if (random() > 0.75 - e.wheat * 0.4 - e.ridge * 0.4) continue;
    const restingStrip = inGrassZone(s) && d < 5.5;
    const h = restingStrip ? 0.07 : 0.15 + random() * (e.valley > 0.5 ? 0.38 : 0.22);
    if (
      !restingStrip &&
      i % 4 === 0 &&
      random() < e.flowerDensity * 3 * scenicFlowerWeight(s, side, d) &&
      d < 18
    ) {
      const f = 0.25 + random() * 0.27;
      flowers[i % 3].push({ ...point(x, s, f, f), rot: [0, random() * 6.28, 0] });
    }
    grass[!restingStrip && i % 8 === 0 ? 1 : 0].push({
      ...point(x, s, h, h, e.wheat > 0.5 ? '#c3c18c' : e.valley > 0.5 ? '#8daf8a' : '#bdd09d'),
      rot: [0, random() * 6.28, 0],
    });
  }
  plantInstances(group, 'Grass_Small', grass[0]);
  plantInstances(group, 'Grass_Large_Extruded', grass[1]);
  flowers.forEach((p, i) => plantInstances(group, `Flower_${i + 1}_Clump`, p));
  batch(
    group,
    'Valley and ridge weathered stones',
    new THREE.IcosahedronGeometry(1, 1),
    stone,
    landscapeStones(index),
  );
}

// Rocks have their own placement budget. Grass can approach the verge; rock
// bounds must clear the entire road, plus comfort space and the local road bend.
export function landscapeStones(index) {
  const random = rng(index * 3469 + 9127),
    rocks = [];
  for (let i = 0; i < 18; i++) {
    const s = (index + random()) * CHUNK_LENGTH,
      e = extendedLandscapeAt(s);
    if (random() > Math.min(1, e.valley + e.ridge)) continue;
    const side = i % 2 ? 1 : -1,
      radius = 0.5 + random() * 1.8,
      h = 0.4 + random() * 1.3;
    // |centerAt'(s)| <= .183; .20*radius covers longitudinal curvature.
    const minimum = ROAD_HALF_WIDTH + 0.8 + radius * 1.2 + forestRideWeight(s) * 2.8;
    const d = minimum + random() ** 1.3 * 34,
      x = centerAt(s) + side * d;
    rocks.push({ ...point(x, s, radius, h), rot: [0, random() * 6.28, 0] });
  }
  return rocks;
}
function terraces(group, index) {
  const positions = [],
    colors = [],
    indices = [];
  // Thin continuous contour bands on the hillsides, never crossing the cycling road.
  for (const side of [-1, 1])
    for (const d of [15, 29, 45, 64, 86])
      for (let j = 0; j <= 32; j++) {
        const s = index * CHUNK_LENGTH + j * 2,
          e = extendedLandscapeAt(s),
          r = positions.length / 3;
        for (const edge of [-0.65, 0.65]) {
          const x = centerAt(s) + side * (d + Math.sin(s * 0.002) * 3 + edge);
          positions.push(x, groundAt(x, s) + 0.035, -s);
          colors.push(0.76, 0.8, 0.56);
        }
        if (j < 32 && e.terraces > 0.02) indices.push(r, r + 1, r + 2, r + 1, r + 3, r + 2);
      }
  if (!indices.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, terraceMaterial);
  mesh.name = 'Grass hillside contour paths';
  group.add(mesh);
}
const terraceMaterial = material('#c7c997', { vertexColors: true });
function landmarks(group, index) {
  const props = [],
    stones = [];
  // Fixed ridge cairn, then a single lakeside bench: each gives the reach a destination.
  if (Math.floor(8680 / CHUNK_LENGTH) === index) {
    const s = 8680,
      x = centerAt(s) - 7,
      y = groundAt(x, s);
    for (let i = 0; i < 4; i++)
      stones.push({
        pos: [x, y + 0.2 + i * 0.35, -s],
        scale: [0.7 - i * 0.11, 0.24, 0.6 - i * 0.09],
      });
  }
  if (Math.floor(9770 / CHUNK_LENGTH) === index) {
    const s = 9770,
      x = centerAt(s) + 6.3,
      y = groundAt(x, s);
    // Bench faces the lake (+x); four feet are independently seated in the terrain.
    props.push(
      { pos: [x, y + 0.55, -s], scale: [0.65, 0.12, 2.3] },
      { pos: [x - 0.28, y + 0.99, -s], scale: [0.12, 0.65, 2.3] },
    );
    for (const dx of [-0.22, 0.22])
      for (const ds of [-0.85, 0.85]) {
        const foot = groundAt(x + dx, s + ds);
        props.push({
          pos: [x + dx, (foot + y + 0.49) / 2, -s - ds],
          scale: [0.11, y + 0.49 - foot, 0.11],
        });
      }
  }
  batch(group, 'Lakeside rest bench', new THREE.BoxGeometry(1, 1, 1), wood, props);
  batch(group, 'Mountain ridge cairn', new THREE.IcosahedronGeometry(1, 1), stone, stones);
}
export function addExtendedScenery(group, index, groundMesh) {
  group.name = `Countryside_${index}`;
  group.userData.landscape = extendedLandscapeAt(index * CHUNK_LENGTH + 32).label;
  orchard(group, index);
  orchardWalkway(group, index);
  fields(group, index);
  farmTurnoff(group, index);
  sideWater(group, index);
  creekBank(group, index);
  clearLakeBank(group, index, groundMesh);
  forestRide(group, index, groundMesh);
  groves(group, index);
  terraces(group, index);
  landmarks(group, index);
}
