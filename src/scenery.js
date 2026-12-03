import { addStartCourtyard, courtyardExcludes } from './start-courtyard.js';
import { addOpeningScenery } from './opening-scenery.js';
import { CAT_HOME, CAT_YARD, catYardExcludes } from './village-cat-site.js';
import { addFlowerTunnel, tunnelExcludes } from './flower-tunnel.js';
import {
  addScenicRhythm,
  scenicProfile,
  scenicFlowerWeight,
  vergeSceneAt,
} from './scenic-rhythm.js';
import { inGrassZone, visibleGroundAt } from './grass-tumble.js';
import { addRegionalScenery } from './regional-scenery.js';
import { addMeadowDetails } from './meadow-details.js';
import * as THREE from 'three';
import { addExtendedScenery } from './extended-scenery.js';
import { addStoryScenery } from './story-scenery.js';
import { dressVistaRoad } from './road-vista.js';
import { dressRiverChapterRoad } from './river-chapter-scenery.js';
import { isWanderRoute, BRIDGE } from './route-extension.js';
import { LOOP_LENGTH } from './game-mode.js';
import { paintSurface } from './painterly.js';
import { inDuckCorridor } from './duck-event.js';
import { addWildlife } from './wildlife.js';
import { plantInstances } from './vegetation.js';
import {
  centerAt,
  heightAt,
  groundAt,
  CHUNK_LENGTH,
  rng,
  roadSurface,
  roadRelief,
  openingVista,
  climbGrove,
  summitVista,
  landscapeAt,
  LAKE,
  lakeOffsetAt,
  lakeViewOpening,
  isDryLand,
  pondViewingGap,
} from './route.js';
import {
  CLEAR_LAKE,
  CREEK_REACH,
  FOREST_RIDE,
  ROAD_HALF_WIDTH,
  forestGladeAt,
  forestGoldAt,
  forestRideWeight,
  roadHalfWidthAt,
  extendedWaterAt,
} from './route.js';

const inFootpath = (x, s) =>
  courtyardExcludes(x, s) ||
  catYardExcludes(x, s) ||
  (s > 1040 && s < 1216 && x - centerAt(s) > 2.2 && x - centerAt(s) < 5.6);
const mat = (color, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 1, ...extra });
const materials = {
  water: mat('#8fbfc0', { roughness: 0.3, metalness: 0.18 }),
  ground: mat('#9eae76', { vertexColors: true }),
  road: mat('#c4b18b', { vertexColors: true }),
  track: mat('#c7b590', { vertexColors: true }),
  bark: mat('#70684b'),
  leaf: mat('#ffffff', { flatShading: true }),
  grass: mat('#ffffff', { side: THREE.DoubleSide }),
  flower: mat('#ffffff'),
  fence: mat('#b4a480'),
  wall: mat('#e2d7b1'),
  roof: mat('#a37957'),
  window: mat('#5f796c'),
  petals: mat('#ffffff', { side: THREE.DoubleSide }),
  stem: mat('#69845a'),
  foundation: mat('#b4b098'),
  trim: mat('#f3e8cd'),
  meadow: mat('#ffffff', { vertexColors: true }),
  foliage: mat('#81965e', { side: THREE.DoubleSide }),
};
for (const name of ['ground', 'road', 'track', 'water', 'meadow', 'foliage'])
  paintSurface(materials[name], { terrain: name === 'ground' });
export function setRoadMoisture(amount) {
  for (const name of ['road', 'track']) {
    materials[name].roughness = 1 - 0.6 * amount;
    materials[name].metalness = 0.08 * amount;
  }
}
const cottageWalls = ['#e2d7b1', '#e8dfc6', '#d4d6bd', '#d9c9ae'].map((c) => mat(c));
const cottageRoofs = ['#a37957', '#8b8570', '#a68b72', '#92735f'].map((c) => mat(c));
export const VILLAGE_HOMES = [
  { s: 1300, side: 1, setback: 19, variant: 0 },
  { s: 1412, side: -1, setback: 24, variant: 1 },
  { s: CAT_YARD.houseAt, side: -1, setback: -CAT_YARD.houseLane, variant: 2, catYard: true },
  { s: 1636, side: -1, setback: 19, variant: 3 },
  { s: 1748, side: 1, setback: 24, variant: 0 },
];
const dummy = new THREE.Object3D();
const color = new THREE.Color();
function instances(group, geometry, material, points) {
  const mesh = new THREE.InstancedMesh(geometry, material, points.length);
  points.forEach((p, i) => {
    dummy.position.set(...p.pos);
    dummy.rotation.set(...(p.rot || [0, 0, 0]));
    dummy.scale.set(...p.scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (p.color) mesh.setColorAt(i, color.set(p.color));
  });
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}
export function terrain(index, { segments = 32 } = {}) {
  // Include exact road/verge columns so coarse terrain triangles never cover the road.
  const coarse = [
    -150, -125, -105, -90, -78, -66, -56, -48, -40, -34, -28, -23, -19, -16, -13, -10, -8, -6, -4,
    -3, -2.2, 0, 2.2, 3, 4, 6, 8, 10, 13, 16, 19, 23, 28, 34, 40, 48, 56, 66, 78, 90, 105, 125, 150,
  ];
  const shore = [CREEK_REACH, CLEAR_LAKE].find(
    (reach) => (index + 1) * CHUNK_LENGTH > reach.start && index * CHUNK_LENGTH < reach.end,
  );
  const shoreStart = shore && Math.floor(shore.start / CHUNK_LENGTH) * CHUNK_LENGTH;
  const shoreEnd = shore && Math.ceil(shore.end / CHUNK_LENGTH) * CHUNK_LENGTH;
  const columns = shore
    ? [
        ...new Set([
          ...coarse,
          ...Array.from({ length: 31 }, (_, i) => 3.5 + i * 0.5),
          20,
          21,
          22,
          24,
          25,
          26,
          27,
          29,
          30,
          31,
          32,
          33,
          ...(shore === CLEAR_LAKE ? Array.from({ length: 33 }, (_, i) => 35 + i * 2) : []),
        ]),
      ].sort((a, b) => a - b)
    : coarse;
  const anchors = columns.map((d) => coarse.findLast((c) => c <= d));
  const length = CHUNK_LENGTH,
    nx = columns.length - 1,
    nz = segments,
    positions = [],
    colors = [],
    indices = [];
  for (let j = 0; j <= nz; j++) {
    const s = index * length + (j / nz) * length;
    const water = extendedWaterAt(s);
    const forest = forestRideWeight(s);
    const gold = forest * forestGoldAt(s);
    const e = landscapeAt(s),
      green = e.uphill,
      profile = scenicProfile(s),
      verge = vergeSceneAt(s);
    const roadCenter = centerAt(s);
    // Collapse extra subdivisions onto the existing vertices at the outside chunk seams.
    const detail = shore ? Math.min(1, (s - shoreStart) / 16, (shoreEnd - s) / 16) : 1;
    for (let i = 0; i <= nx; i++) {
      const d = anchors[i] + (columns[i] - anchors[i]) * detail;
      const x = roadCenter + d;
      const ground = groundAt(x, s);
      positions.push(x, ground - 0.025, -s);
      const variation = 0.9 + 0.1 * Math.sin(x * 0.11 + s * 0.07) * Math.cos(s * 0.09 - x * 0.03);
      const field = 0.5 + 0.5 * Math.sin(x * 0.052 + s * 0.018);
      const offset = Math.abs(d);
      const accent =
        verge && Math.sign(d) === verge.side
          ? verge.strength *
            THREE.MathUtils.smoothstep(offset, 3, verge.setback) *
            (1 - THREE.MathUtils.smoothstep(offset, verge.setback + 1, verge.setback + 15))
          : 0;
      if (s > 3250) {
        const wheat = e.wheat * (1 - 0.88 * accent),
          valley = e.valley,
          bay = e.bay;
        const edge = Math.min(1, offset / 12),
          shade = (profile.trees * 0.045 - profile.flowers * 0.02) * edge;
        const bed = water && water.kind !== 'bay' && d > 3 && ground < water.level + 0.3;
        if (bed) {
          const wet = Math.min(
            1,
            Math.max(0, (water.level + 0.3 - ground) * (water.kind === 'river' ? 1.5 : 0.58)),
          );
          const mottling = 0.9 + 0.1 * Math.sin(s * 3.3 + x * 4.9);
          colors.push(
            variation * mottling * (1.05 - 0.32 * wet),
            variation * mottling * (0.91 - 0.32 * wet),
            variation * mottling * (0.78 - 0.26 * wet),
          );
        } else {
          const moss =
            forest * (0.78 + 0.22 * Math.sin(x * 0.7 + s * 0.39) * Math.cos(s * 0.5 - x * 0.21));
          const leafLitter = gold * edge * (0.07 + 0.07 * Math.sin(x * 0.47 + s * 0.51));
          colors.push(
            variation *
              (1.02 + wheat * 0.25 - valley * 0.17 + bay * 0.06 - shade - moss * 0.29 + leafLitter),
            variation *
              (1 - wheat * 0.04 - valley * 0.06 - shade * 0.5 - moss * 0.16 - leafLitter * 0.45),
            variation *
              (0.83 -
                wheat * 0.24 -
                valley * 0.03 +
                bay * 0.05 -
                shade * 0.8 -
                moss * 0.19 -
                leafLitter * 0.85),
          );
        }
        if (!bed && accent > 0)
          for (let c = 0; c < 3; c++) colors[colors.length - 3 + c] += accent * verge.soil[c];
        continue;
      }
      const slopeLight = openingVista(s) * Math.min(1, Math.abs(columns[i]) / 16);
      const crest = summitVista(s) * Math.min(1, Math.abs(columns[i]) / 13);
      colors.push(
        variation * (0.91 + field * 0.09) * (1 - green * 0.1 + slopeLight * 0.085 + crest * 0.075),
        variation,
        variation * (0.82 + field * 0.12) * (1 - green * 0.1 + slopeLight * 0.03 - crest * 0.025),
      );
      if (accent > 0)
        for (let c = 0; c < 3; c++) colors[colors.length - 3 + c] += accent * verge.soil[c];
    }
  }
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i,
        b = a + nx + 1;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, materials.ground);
}
export function ribbon(
  index,
  offset,
  width,
  material,
  lift,
  { steps = 128, across = offset === 0 ? 12 : 2 } = {},
) {
  const positions = [],
    indices = [],
    colors = [];
  for (let j = 0; j <= steps; j++) {
    const s = index * CHUNK_LENGTH + (j * CHUNK_LENGTH) / steps;
    const scale = roadHalfWidthAt(s) / ROAD_HALF_WIDTH;
    const forest = forestRideWeight(s) * (1 - 0.65 * forestGladeAt(s));
    for (let i = 0; i <= across; i++) {
      const lane = (offset + (i / across - 0.5) * width) * scale;
      const x = centerAt(s) + lane;
      positions.push(x, heightAt(s) + roadRelief(s, lane) + lift, -s);
      const rough = roadSurface(s, lane).roughness;
      const c = 1 - rough * 0.22 + 0.025 * Math.sin(s * 2.1 + lane * 7);
      colors.push(c * (1 - forest * 0.2), c * (0.98 - forest * 0.23), c * (0.93 - forest * 0.27));
      if (j < steps && i < across && !(s >= BRIDGE.start && s < BRIDGE.end)) {
        const a = j * (across + 1) + i,
          b = a + across + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = offset === 0 ? 'Dirt road' : 'Wheel track';
  mesh.receiveShadow = true;
  return dressRiverChapterRoad(dressVistaRoad(mesh, index), index);
}

function roadGravel(group, index) {
  const random = rng(index * 901 + 319),
    stones = [];
  for (let i = 0; i < 650; i++) {
    const s = index * CHUNK_LENGTH + random() * CHUNK_LENGTH,
      lane = (random() - 0.5) * (roadHalfWidthAt(s) * 2 - 0.2);
    if (s >= BRIDGE.start && s < BRIDGE.end) continue;
    const rough = roadSurface(s, lane).roughness;
    if (random() > Math.max(0, (rough - 0.28) * 1.4)) continue;
    const size = 0.018 + random() * 0.048;
    stones.push({
      pos: [centerAt(s) + lane, heightAt(s) + roadRelief(s, lane) + 0.023, -s],
      scale: [size, size * 0.32, size * 0.8],
      rot: [0, random() * 6.28, 0],
      color: ['#a4977c', '#c0b294', '#8f876e'][i % 3],
    });
  }
  instances(group, new THREE.IcosahedronGeometry(1, 0), materials.flower, stones);
}

function cottage(group, x, s, random, variant = 0, catYard = false) {
  const wall = cottageWalls[variant],
    roofMaterial = cottageRoofs[variant];
  const g = new THREE.Group();
  g.name = 'Distant cottage';
  g.position.set(x, groundAt(x, s) - 0.15, -s);
  g.rotation.y = random() * 0.5 - 0.25;
  const scale = 0.85 + random() * 0.35;
  g.scale.set(scale * (1 + variant * 0.04), scale * (1 - variant * 0.035), scale);
  if (catYard) {
    g.name = 'Cottage at the cat garden';
    g.rotation.y = Math.PI * 0.5;
    g.scale.set(1, 0.96, 1);
    // Anchor the road-facing doorstep to the visible slope at the front wall.
    g.position.y = visibleGroundAt(x + 2.5, s) - 0.04;
  }
  const foundation = new THREE.Mesh(new THREE.BoxGeometry(6, 1.4, 4.7), materials.foundation);
  foundation.position.y = -0.35;
  g.add(foundation);
  const house = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.3, 4.5), wall);
  house.position.y = 1.65;
  house.castShadow = true;
  house.receiveShadow = true;
  g.add(house);
  const roofGeometry = new THREE.BufferGeometry();
  roofGeometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [
        -3.25, 3.3, 2.65, 3.25, 3.3, 2.65, 3.25, 3.3, -2.65, -3.25, 3.3, -2.65, -3.25, 4.9, 0, 3.25,
        4.9, 0,
      ],
      3,
    ),
  );
  roofGeometry.setIndex([0, 1, 5, 0, 5, 4, 2, 3, 4, 2, 4, 5, 3, 0, 4, 1, 2, 5]);
  roofGeometry.computeVertexNormals();
  const roof = new THREE.Mesh(roofGeometry, roofMaterial);
  roof.castShadow = true;
  g.add(roof);
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.7, 0.6), wall);
  chimney.position.set(-1.5, 4.6, -0.7);
  g.add(chimney);
  for (const side of [-1, 1]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.22, 1.32, 0.1), materials.trim);
    frame.position.set(side * 1.55, 1.9, 2.27);
    g.add(frame);
    const window = new THREE.Mesh(new THREE.BoxGeometry(1, 1.1, 0.06), materials.window);
    window.position.set(side * 1.55, 1.9, 2.28);
    g.add(window);
    window.position.z = 2.34;
    for (const shutterSide of [-1, 1]) {
      const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.33, 1.12, 0.1), materials.window);
      shutter.position.set(side * 1.55 + shutterSide * 0.74, 1.9, 2.3);
      g.add(shutter);
    }
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.1, 0.04), materials.trim);
    cross.position.set(side * 1.55, 1.9, 2.38);
    g.add(cross);
    const crossbar = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 0.04), materials.trim);
    crossbar.position.set(side * 1.55, 1.9, 2.38);
    g.add(crossbar);
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2, 0.07), materials.bark);
  door.position.set(0, 1, 2.29);
  g.add(door);
  for (const side of [-1, 1])
    for (const z of [-1.1, 1.1]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.25, 1.05), materials.trim);
      frame.position.set(side * 2.93, 1.9, z);
      g.add(frame);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1, 0.8), materials.window);
      pane.position.set(side * 3, 1.9, z);
      g.add(pane);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1, 0.045), materials.trim);
      bar.position.set(side * 3.045, 1.9, z);
      g.add(bar);
    }
  const step = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.2, 0.8), materials.foundation);
  step.position.set(0, 0.1, 2.6);
  g.add(step);
  group.add(g);
}

const flowerNames = [
  'Flower_1_Clump',
  'Flower_2_Clump',
  'Flower_3_Clump',
  'Flower_4_Clump',
  'Flower_5_Clump',
];
function villageGardens(group, index) {
  const random = rng(index * 518 + 879),
    flowers = [],
    stones = [];
  const owns = (s) => Math.floor(s / CHUNK_LENGTH) === index;
  for (let i = 0; i < 100; i++) {
    const at = 1209 + random() * 82,
      lane = -4.1 - random() * 4.2;
    if (!owns(at) || Math.sin(at * 0.27 + lane * 0.5) > 0.43) continue;
    const x = centerAt(at) + lane,
      h = 0.23 + random() * 0.23;
    flowers.push({
      pos: [x, visibleGroundAt(x, at), -at],
      scale: [h, h, h],
      rot: [0, random() * 6.28, 0],
      color: '#f6eed4',
    });
  }
  for (let i = 0; i < 10; i++) {
    const at = CAT_HOME + 5.5 + i * 0.25,
      lane = -8.5 - i * 0.56;
    if (!owns(at)) continue;
    const x = centerAt(at) + lane;
    stones.push({
      pos: [x, visibleGroundAt(x, at) + 0.08, -at],
      scale: [0.24 + random() * 0.12, 0.22, 0.22],
      rot: [0, random() * 6.28, 0],
    });
  }
  for (let i = 0; i < 30; i++) {
    const at = CAT_HOME - 6 + random() * 3.9,
      lane = -3.8 - random() * 3;
    if (!owns(at)) continue;
    const x = centerAt(at) + lane,
      h = 0.18 + random() * 0.2;
    flowers.push({
      pos: [x, visibleGroundAt(x, at), -at],
      scale: [h, h, h],
      rot: [0, random() * 6.28, 0],
      color: '#eef2cd',
    });
  }
  plantInstances(group, 'Flower_4_Clump', flowers);
  if (stones.length)
    instances(group, new THREE.IcosahedronGeometry(1, 0), materials.foundation, stones);
  if (!owns(CAT_HOME)) return;
  const positions = [],
    indices = [];
  for (let i = 0; i <= 16; i++) {
    const t = -0.12 + (1.12 * i) / 16,
      at = CAT_HOME + CAT_YARD.doorstep * (1 - t),
      lane = CAT_YARD.startLane + (CAT_YARD.greetingLane - CAT_YARD.startLane) * t;
    for (const side of [-1, 1]) {
      const x = centerAt(at) + lane + side * (0.36 + 0.09 * Math.sin(t * Math.PI));
      positions.push(x, visibleGroundAt(x, at) + 0.012, -at);
    }
    if (i < 16) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const path = new THREE.Mesh(geometry, materials.foundation);
  path.name = 'Cat garden path';
  path.receiveShadow = true;
  group.add(path);
}
function flowerFields(group, index) {
  const random = rng(index * 9409 + 36431),
    beds = flowerNames.map(() => []);
  // Irregular drifts: overlapping patches with grass gaps instead of a grid.
  for (let side of [-1, 1]) {
    for (let i = 0; i < 1350; i++) {
      const s = (index + random()) * CHUNK_LENGTH,
        lateral = 4 + random() * 19;
      if (random() > scenicFlowerWeight(s, side, lateral) * landscapeAt(s).flowerDensity) continue;
      const x = centerAt(s) + side * lateral,
        y = groundAt(x, s);
      if (
        tunnelExcludes(x, s, 0.6) ||
        pondViewingGap(x, s) ||
        !isDryLand(x, s) ||
        inDuckCorridor(x, s) ||
        inFootpath(x, s) ||
        (inGrassZone(s) && Math.abs(x - centerAt(s)) < 5.5)
      )
        continue;
      const h = 0.3 + random() * 0.42,
        wide = h * (0.82 + random() * 0.32),
        p = scenicProfile(s);
      const variety = random() < p.flowerMix ? p.nextFlower : p.flower;
      beds[variety].push({
        pos: [x, y - 0.012, -s],
        scale: [wide, h, wide],
        rot: [0, random() * Math.PI * 2, 0],
        color: '#fff4e8',
      });
    }
    // A few individual clumps make the transition into the verge less abrupt.
    for (let i = 0; i < 24; i++) {
      const s = index * CHUNK_LENGTH + random() * CHUNK_LENGTH,
        x = centerAt(s) + side * (2.8 + random() * 2.5),
        h = 0.22 + random() * 0.2;
      if (
        tunnelExcludes(x, s, 0.6) ||
        pondViewingGap(x, s) ||
        !isDryLand(x, s) ||
        inDuckCorridor(x, s) ||
        inFootpath(x, s) ||
        (inGrassZone(s) && Math.abs(x - centerAt(s)) < 5.5)
      )
        continue;
      beds[i % flowerNames.length].push({
        pos: [x, groundAt(x, s), -s],
        scale: [h, h, h],
        rot: [0, random() * 6.28, 0],
      });
    }
  }
  beds.forEach((points, i) => plantInstances(group, flowerNames[i], points));
  group.userData.flowerVisits = beds
    .flat()
    .filter((p) => Math.abs(p.pos[0] - centerAt(-p.pos[2])) < 6.5)
    .map((p) => [p.pos[0], p.pos[1] + p.scale[1] * 0.9, p.pos[2]]);
}

// Irregular, layered green shoulders on the ascent; the crest opens onto meadow.
function hillGroves(group, index) {
  const random = rng(index * 6287 + 8851),
    trees = Array.from({ length: 5 }, () => []),
    broadleaf = [];
  for (let i = 0; i < 62; i++) {
    const s = (index + random()) * CHUNK_LENGTH,
      green = climbGrove(s);
    const side = i % 2 ? 1 : -1;
    const pocket = 0.64 + 0.32 * Math.sin(s * 0.038 + side * 1.7) ** 2;
    if (random() > green * pocket * 0.85) continue;
    const x = centerAt(s) + side * (7.5 + random() ** 1.3 * 19),
      h = 7 + random() * 5;
    const point = {
      pos: [x, visibleGroundAt(x, s) - 0.09, -s],
      scale: [h * 1.11, h, h * 1.11],
      rot: [0, random() * 6.28, side * 0.014],
      color: ['#8ec09a', '#a8cba5', '#79b48b'][i % 3],
    };
    if (i % 3 === 0) broadleaf.push(point);
    else trees[i % 5].push(point);
  }
  trees.forEach((points, i) => plantInstances(group, `BirchTree_${i + 1}`, points));
  plantInstances(group, 'MeadowBroadleaf', broadleaf);
}

function distantGroves(group, index) {
  const random = rng(index * 5107 + 9301),
    distant = new THREE.Group();
  distant.name = 'Distant hillside groves';
  const trees = Array.from({ length: 5 }, () => []);
  for (let grove = 0; grove < 6; grove++) {
    const middle = index * CHUNK_LENGTH + random() * CHUNK_LENGTH;
    const side = grove % 2 ? 1 : -1,
      setback = 62 + random() * 60;
    for (let j = 0; j < 4; j++) {
      const s = Math.max(
        index * CHUNK_LENGTH + 0.1,
        Math.min((index + 1) * CHUNK_LENGTH - 0.1, middle + (random() - 0.5) * 16),
      );
      const x = centerAt(s) + side * (setback + (random() - 0.5) * 15),
        h = 5 + random() * 4;
      const presence =
        (1 - openingVista(s) * (side > 0 ? 0.76 : 0.34)) * (1 - summitVista(s) * 0.5);
      if (
        !isDryLand(x, s) ||
        inDuckCorridor(x, s) ||
        inFootpath(x, s) ||
        random() > (0.25 + scenicProfile(s).trees * 0.75) * presence
      )
        continue;
      trees[(grove + j) % 5].push({
        pos: [x, groundAt(x, s) - 0.06, -s],
        scale: [h * 1.1, h, h * 1.1],
        rot: [0, random() * 6.28, 0],
        color: ['#a4bca7', '#bccbb0', '#afc3ac'][grove % 3],
      });
    }
  }
  trees.forEach((points, i) => plantInstances(distant, `BirchTree_${i + 1}`, points));
  distant.traverse((object) => {
    object.castShadow = false;
  });
  group.add(distant);
}

function lakeShore(group, index) {
  const start = Math.max(index * CHUNK_LENGTH, LAKE.s - LAKE.rz);
  const end = Math.min((index + 1) * CHUNK_LENGTH, LAKE.s + LAKE.rz);
  if (end <= start) return;
  // Every streamed strip uses the same absolute ellipse and water level.
  const positions = [],
    indices = [],
    steps = Math.ceil((end - start) / 2);
  for (let j = 0; j <= steps; j++) {
    const s = start + ((end - start) * j) / steps;
    const half = LAKE.rx * Math.sqrt(Math.max(0, 1 - ((s - LAKE.s) / LAKE.rz) ** 2));
    const middle = centerAt(s) + lakeOffsetAt(s);
    positions.push(middle - half, LAKE.level, -s, middle + half, LAKE.level, -s);
    if (j < steps) {
      const a = j * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const water = new THREE.Mesh(geometry, materials.water);
  water.name = 'Quiet lake';
  group.add(water);
  const reeds = [],
    rocks = [],
    random = rng(index * 911 + 34);
  for (let i = 0; i < 720; i++) {
    const angle = (i / 720) * Math.PI * 2;
    const s = LAKE.s + Math.sin(angle) * LAKE.rz * 0.99;
    if (s < start || s >= end) continue;
    const x = centerAt(s) + lakeOffsetAt(s) + Math.cos(angle) * LAKE.rx * 0.99,
      y = visibleGroundAt(x, s);
    if (y < LAKE.level || random() > 0.65 || inDuckCorridor(x, s) || inFootpath(x, s)) continue;
    const h = (lakeViewOpening(x, s) ? 0.32 : 0.5) + random() * 0.6;
    reeds.push({
      pos: [x, y, -s],
      scale: [h * 0.65, h, h * 0.65],
      rot: [0, random() * 6.28, 0],
      color: '#a3af7a',
    });
    if (i % 5 === 0)
      rocks.push({ pos: [x, y - 0.1, -s], scale: [0.5, 0.32, 0.4], rot: [0, random() * 6, 0] });
  }
  plantInstances(group, 'Grass_Large_Extruded', reeds);
  instances(group, new THREE.IcosahedronGeometry(1, 1), materials.foundation, rocks);
}

export function createChunk(index, loopSource = false) {
  if (isWanderRoute() && !loopSource && index >= 315 && index < 320) {
    const chunk = createChunk(index - 320, true);
    chunk.position.z -= LOOP_LENGTH;
    chunk.userData.birdPerches = (chunk.userData.birdPerches || []).map(([x, y, z]) => [
      x,
      y,
      z - LOOP_LENGTH,
    ]);
    return chunk;
  }
  if (isWanderRoute() && !loopSource && (index < 0 || index >= LOOP_LENGTH / CHUNK_LENGTH)) {
    const wrapped = ((index % 320) + 320) % 320,
      chunk = createChunk(wrapped),
      shift = (index - wrapped) * CHUNK_LENGTH;
    chunk.position.z -= shift;
    chunk.userData.birdPerches = (chunk.userData.birdPerches || []).map(([x, y, z]) => [
      x,
      y,
      z - shift,
    ]);
    return chunk;
  }
  const group = new THREE.Group();
  group.name = `Meadow_${index}`;
  const random = rng(index * 7177 + 51839);
  const groundMesh = terrain(index);
  groundMesh.name = 'Terrain';
  groundMesh.receiveShadow =
    (index * CHUNK_LENGTH < FOREST_RIDE.end && (index + 1) * CHUNK_LENGTH > FOREST_RIDE.start) ||
    (index * CHUNK_LENGTH < BRIDGE.end && (index + 1) * CHUNK_LENGTH > BRIDGE.start);
  group.add(groundMesh, ribbon(index, 0, 4.3, materials.road, 0.015));
  group.add(
    ribbon(index, -0.71, 0.46, materials.track, 0.018),
    ribbon(index, 0.71, 0.46, materials.track, 0.018),
  );
  roadGravel(group, index);
  if (index * CHUNK_LENGTH >= 10000) {
    addStoryScenery(group, index);
    addWildlife(group, index);
    return group;
  }
  addStartCourtyard(group, index);
  addRegionalScenery(group, index);
  addScenicRhythm(group, index);
  addMeadowDetails(group, index);
  addFlowerTunnel(group, index);
  if (index * CHUNK_LENGTH >= 3250) {
    addExtendedScenery(group, index, groundMesh);
    addWildlife(group, index);
    return group;
  }
  const posts = [],
    rails = [],
    stones = [];
  const trees = Array.from({ length: 5 }, () => []);
  for (let grove = 0; grove < 8; grove++) {
    const mid = index * CHUNK_LENGTH + random() * CHUNK_LENGTH,
      side = grove % 2 ? 1 : -1;
    const setback = 16 + random() * 32;
    for (let j = 0; j < 5; j++) {
      const s = Math.max(
        index * CHUNK_LENGTH + 0.5,
        Math.min((index + 1) * CHUNK_LENGTH - 0.5, mid + (random() - 0.5) * 17),
      );
      const x = centerAt(s) + side * (setback + (random() - 0.5) * 12),
        h = 6.5 + random() * 5.5;
      const presence =
        (1 - openingVista(s) * (side > 0 ? 0.88 : 0.44)) * (1 - summitVista(s) * 0.93);
      if (
        courtyardExcludes(x, s, h * 0.7) ||
        tunnelExcludes(x, s, h * 0.65) ||
        random() > landscapeAt(s).treeDensity * (0.2 + 0.8 * scenicProfile(s).trees) * presence ||
        !isDryLand(x, s) ||
        inDuckCorridor(x, s, 10) ||
        inFootpath(x, s)
      )
        continue;
      if (lakeViewOpening(x, s, h * 0.65) || pondViewingGap(x, s)) continue;
      const variety = (grove + j) % 5;
      trees[variety].push({
        pos: [x, groundAt(x, s) - 0.04, -s],
        scale: [h * (1.0 + random() * 0.2), h, h * (1.0 + random() * 0.2)],
        rot: [0, random() * Math.PI * 2, 0],
        color: ['#e4e8c5', '#cbdcae', '#f1edcc'][j % 3],
      });
      if (j === 0 && grove < 3) {
        const youngX = x - side * 2.3,
          youngH = 2.8 + random() * 1.5;
        if (
          !courtyardExcludes(youngX, s + 2, youngH * 0.7) &&
          !tunnelExcludes(youngX, s + 2, youngH * 0.65) &&
          !lakeViewOpening(youngX, s + 2, youngH * 0.65) &&
          isDryLand(youngX, s + 2)
        )
          trees[(variety + 2) % 5].push({
            pos: [youngX, groundAt(youngX, s + 2) - 0.03, -s - 2],
            scale: [youngH, youngH, youngH],
            rot: [0, random() * 6.28, 0],
            color: '#c5d7ab',
          });
      }
    }
  }
  trees.forEach((points, i) => plantInstances(group, `BirchTree_${i + 1}`, points));
  group.userData.wildlifeTrees ??= [];
  trees.forEach((points, i) =>
    points.forEach((point) =>
      group.userData.wildlifeTrees.push({ name: `BirchTree_${i + 1}`, point }),
    ),
  );
  group.userData.birdPerches ??= [];
  trees.forEach((points) => {
    const nearRoad = [...points]
      .sort(
        (a, b) =>
          Math.abs(a.pos[0] - centerAt(-a.pos[2])) - Math.abs(b.pos[0] - centerAt(-b.pos[2])),
      )
      .slice(0, 2);
    nearRoad.forEach((tree) =>
      group.userData.birdPerches.push([
        tree.pos[0],
        tree.pos[1] + tree.scale[1] * 0.55,
        tree.pos[2],
      ]),
    );
  });
  const grasses = [[], []];
  // Layer short roadside tufts and taller, scattered meadow grasses.
  for (let i = 0; i < 1050; i++) {
    const s = index * CHUNK_LENGTH + random() * CHUNK_LENGTH,
      side = random() > 0.5 ? 1 : -1;
    const lateral = 2.45 + random() ** 1.8 * 28;
    const patch =
      0.5 + 0.5 * Math.sin(s * 0.7 + lateral * 0.8) * Math.cos(lateral * 0.55 - s * 0.18);
    if (random() > 0.45 + patch * 0.5) continue;
    const x = centerAt(s) + side * lateral,
      h = (lateral < 4 ? 0.13 : 0.2) + random() * 0.26;
    if (!isDryLand(x, s) || inDuckCorridor(x, s) || inFootpath(x, s)) continue;
    // Keep low cover but leave the reserved resting shoulder readable.
    const restingStrip = inGrassZone(s) && lateral < 5.5;
    const variety = restingStrip ? 0 : random() < 0.83 ? 0 : 1;
    grasses[variety].push({
      pos: [x, groundAt(x, s) - 0.018, -s],
      scale: restingStrip ? [h, 0.07, h] : [h, h, h],
      rot: [0, random() * 6.28, 0],
      color: ['#c5d49b', '#d9dfb2', '#a9c085'][i % 3],
    });
  }
  plantInstances(group, 'Grass_Small', grasses[0]);
  plantInstances(group, 'Grass_Large_Extruded', grasses[1]);
  flowerFields(group, index);
  addOpeningScenery(group, index);
  hillGroves(group, index);
  distantGroves(group, index);
  // Fence sections are deliberately intermittent so the countryside stays open.
  if (index % 3 !== 2 && landscapeAt(index * CHUNK_LENGTH + 32).village > 0.25) {
    const side = index % 2 ? -1 : 1;
    for (let i = 0; i < 16; i++) {
      const s = index * CHUNK_LENGTH + i * 2.7 + 7;
      if ((s >= 1274 && s <= 1405) || (side < 0 && Math.abs(s - CAT_HOME) < 24)) continue;
      const x = centerAt(s) + side * 4.8,
        y = groundAt(x, s);
      posts.push({
        pos: [x, y + 0.46, -s],
        scale: [0.12, 0.92, 0.13],
        rot: [0, 0, (random() - 0.5) * 0.09],
      });
      if (i < 15)
        for (const level of [0.33, 0.72]) {
          const nextX = centerAt(s + 2.7) + side * 4.8;
          rails.push({
            pos: [(x + nextX) / 2, y + level, -s - 1.35],
            scale: [0.075, 0.075, 2.77],
            rot: [0, -Math.atan2(nextX - x, 2.7), 0],
          });
        }
    }
    instances(group, new THREE.BoxGeometry(1, 1, 1), materials.fence, posts).castShadow = true;
    instances(group, new THREE.BoxGeometry(1, 1, 1), materials.fence, rails);
  }
  for (let i = 0; i < 14; i++) {
    const s = index * CHUNK_LENGTH + random() * CHUNK_LENGTH;
    const x = centerAt(s) + (random() > 0.5 ? 1 : -1) * (3.2 + random() * 8);
    if (
      !isDryLand(x, s) ||
      inDuckCorridor(x, s) ||
      inFootpath(x, s) ||
      (inGrassZone(s) && Math.abs(x - centerAt(s)) < 6)
    )
      continue;
    stones.push({
      pos: [x, groundAt(x, s), -s],
      scale: [0.14 + random() * 0.25, 0.12 + random() * 0.17, 0.13 + random() * 0.2],
      rot: [random(), random(), random()],
    });
  }
  instances(group, new THREE.IcosahedronGeometry(1, 0), materials.fence, stones);
  for (const home of VILLAGE_HOMES)
    if (Math.floor(home.s / CHUNK_LENGTH) === index)
      cottage(
        group,
        centerAt(home.s) + home.side * home.setback,
        home.s,
        random,
        home.variant,
        home.catYard,
      );
  if (index * CHUNK_LENGTH <= CAT_HOME + 15 && (index + 1) * CHUNK_LENGTH >= 1209)
    villageGardens(group, index);
  lakeShore(group, index);
  addWildlife(group, index);
  return group;
}

export function disposeChunk(group) {
  for (const material of group.userData.ownedMaterials || []) {
    material.map?.dispose();
    material.dispose();
  }
  group.traverse((obj) => {
    if (
      obj.geometry &&
      !obj.geometry.userData.sharedVegetation &&
      !obj.geometry.userData.sharedWildlife
    )
      obj.geometry.dispose();
    if (obj.isInstancedMesh) {
      obj.customDepthMaterial?.dispose();
      obj.dispose();
    }
  });
}

export function makeSky(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const random = rng(24),
    clouds = [];
  for (let i = 0; i < 28; i++) {
    const x = (random() - 0.5) * 420,
      z = (random() - 0.5) * 420,
      y = 38 + random() * 27;
    for (let j = 0; j < 4; j++)
      clouds.push({
        pos: [x + j * 4, y + Math.sin(j) * 2, z],
        scale: [6 + random() * 4, 2 + random() * 1.5, 4 + random() * 2],
      });
  }
  const cloud = instances(
    group,
    new THREE.IcosahedronGeometry(1, 2),
    new THREE.MeshBasicMaterial({ color: '#faf5db', fog: false }),
    clouds,
  );
  const highWisps = [];
  for (let i = 0; i < 12; i++) {
    const side = i % 2 ? 1 : -1,
      x = side * (35 + random() * 110),
      z = -40 - random() * 190;
    for (let j = 0; j < 3; j++)
      highWisps.push({
        pos: [x + j * 6, 36 + random() * 9, z + j * 2],
        scale: [13 + random() * 9, 1.7 + random() * 1.2, 5 + random() * 5],
      });
  }
  const ridgeClouds = instances(
    group,
    new THREE.IcosahedronGeometry(1, 2),
    new THREE.MeshBasicMaterial({
      color: '#f3f1df',
      fog: false,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
    highWisps,
  );
  ridgeClouds.name = 'Layered high ridge cloud ribbons';
  // Broad low silhouettes leave sky above the route; distant bands lose contrast.
  const layers = [
    { radius: 720, base: -14, height: 68, width: 175, colors: ['#cfddd7', '#c9d9d5'] },
    { radius: 510, base: -16, height: 54, width: 135, colors: ['#bdcfc5', '#c5d5c9'] },
    { radius: 335, base: -18, height: 40, width: 105, colors: ['#aebf9e', '#b8c8a8'] },
  ];
  layers.forEach((layer, level) => {
    const hills = [];
    for (let i = 0; i < 22; i++) {
      const t = (i / 22) * Math.PI * 2;
      hills.push({
        pos: [Math.sin(t) * layer.radius, layer.base, Math.cos(t) * layer.radius],
        scale: [
          layer.width + random() * 45,
          layer.height * (0.65 + random() * 0.45),
          85 + random() * 45,
        ],
        rot: [0, -t + random() * 0.25, 0],
        color: layer.colors[i % 2],
      });
    }
    const ridge = instances(
      group,
      new THREE.IcosahedronGeometry(1, 4),
      new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }),
      hills,
    );
    ridge.name = ['Hazy far horizon', 'Soft blue-green ridges', 'Low open hills'][level];
  });
  return { group, cloud, ridgeClouds };
}

export function setPaintingScenery(amount) {
  materials.water.color.set('#8fbfc0').lerp(new THREE.Color('#759fac'), amount);
  materials.ground.color.set('#9eae76').lerp(new THREE.Color('#a8b985'), amount * 0.7);
}
