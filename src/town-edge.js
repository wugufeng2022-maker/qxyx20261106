import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { centerAt, groundAt, rng, CHUNK_LENGTH } from './route.js';
import { plantInstances } from './vegetation.js';
import { smooth01 } from './game-mode.js';

// Quiet inhabited countryside: buildings stay behind tree belts, on the dry
// bank. Stations are fixed in the world so the town never follows the camera.
export const SCHOOL = Object.freeze({ s: 17068, offset: -58, width: 30, depth: 10, height: 7.2 });
export const townEdgeWeight = (s) =>
  smooth01((s - 16050) / 500) * (1 - smooth01((s - 20030) / 400));
export function townEdgePlan(index) {
  const start = index * CHUNK_LENGTH,
    random = rng(index * 1399 + 127),
    houses = [],
    trees = [];
  if (start < 16100 || start > 20050) return { houses, trees, school: false };
  const occupiedSchool = Math.abs(start - SCHOOL.s) < 85;
  if (index % 2 === 0 && !occupiedSchool && (start < 16200 || start > 16650)) {
    const count = index % 6 === 0 ? 3 : 2;
    for (let i = 0; i < count; i++)
      houses.push({
        s: start + 10 + random() * 42,
        offset: -(54 + i * 27 + random() * 10),
        width: 7 + random() * 5,
        depth: 6 + random() * 4,
        height: 3.3 + random() * 3.2,
        variant: Math.floor(random() * 3),
      });
  }
  if (index % 4 === 0)
    houses.push({ s: start + 35, offset: 138, width: 7, depth: 7, height: 5, variant: 1 });
  // Broken groups rather than an avenue or an evenly repeated hedge.
  const groves =
    index % 3 === 0
      ? [
          [-26, 5],
          [-108, 6],
        ]
      : [
          [-38, 4],
          [-87, 3],
        ];
  for (const [offset, count] of groves)
    for (let i = 0; i < count; i++) {
      const s = start + 5 + random() * 54,
        d = offset + (random() - 0.5) * 14;
      if (Math.abs(s - SCHOOL.s) < 44 && Math.abs(d - SCHOOL.offset) < 23) continue;
      trees.push({ s, offset: d, height: 5.5 + random() * 4.5 });
    }
  if (index % 3 === 0)
    for (let i = 0; i < 4; i++)
      trees.push({
        s: start + 12 + i * 11,
        offset: 132 + random() * 8,
        height: 5.5 + random() * 2.8,
      });
  return { houses, trees, school: SCHOOL.s >= start && SCHOOL.s < start + CHUNK_LENGTH };
}

export function addTownEdgeScenery(parent, index) {
  const plan = townEdgePlan(index);
  if (!plan.trees.length && !plan.houses.length && !plan.school) return;
  const group = new THREE.Group();
  group.name = '树影后的小镇与校园';
  parent.add(group);
  const materials = {
    wall: new THREE.MeshStandardMaterial({ color: '#d1c9b4', roughness: 1 }),
    coolWall: new THREE.MeshStandardMaterial({ color: '#bbc4b5', roughness: 1 }),
    roof: new THREE.MeshStandardMaterial({ color: '#917f70', roughness: 1 }),
    trim: new THREE.MeshStandardMaterial({ color: '#e0d7bd', roughness: 1 }),
    glass: new THREE.MeshStandardMaterial({ color: '#728c88', roughness: 0.72 }),
    path: new THREE.MeshStandardMaterial({ color: '#b5b39a', roughness: 1 }),
    metal: new THREE.MeshStandardMaterial({ color: '#718778', roughness: 1 }),
  };
  (parent.userData.ownedMaterials ??= []).push(...Object.values(materials));
  const pieces = new Map();
  function piece(kind, geo, x, y, z, rotation = 0) {
    if (geo.index) {
      const original = geo;
      geo = geo.toNonIndexed();
      original.dispose();
    }
    geo.deleteAttribute('uv');
    geo.rotateY(rotation);
    geo.translate(x, y, z);
    if (!pieces.has(kind)) pieces.set(kind, []);
    pieces.get(kind).push(geo);
  }
  function box(kind, x, y, z, w, h, d, rotation = 0) {
    piece(kind, new THREE.BoxGeometry(w, h, d), x, y, z, rotation);
  }
  function roof(x, y, z, w, d, h) {
    const geometry = new THREE.BufferGeometry();
    const a = [-w / 2, 0, -d / 2],
      b = [w / 2, 0, -d / 2],
      c = [w / 2, 0, d / 2],
      d0 = [-w / 2, 0, d / 2],
      e = [0, h, -d / 2],
      f = [0, h, d / 2];
    const triangles = [a, e, d0, d0, e, f, b, c, e, c, f, e, a, b, e, d0, f, c];
    const vertices = [];
    for (let i = 0; i < triangles.length; i += 3)
      vertices.push(...triangles[i], ...triangles[i + 2], ...triangles[i + 1]);
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.computeVertexNormals();
    piece('roof', geometry, x, y, z);
  }
  for (const home of plan.houses) {
    const { s, offset, width: w, depth: d, height: h, variant } = home,
      x = centerAt(s) + offset,
      y = groundAt(x, s);
    box('path', x, y + 0.1, -s, w + 1, 0.22, d + 1);
    box(variant === 1 ? 'coolWall' : 'wall', x, y + h / 2, -s, w, h, d);
    roof(x, y + h, -s, w + 1.0, d + 1.3, 1.6);
    // Restrained repeated window rhythm reads as a village, without neon dots.
    for (let floor = 0; floor < Math.floor(h / 2.7); floor++)
      for (const dx of [-w * 0.27, w * 0.27]) {
        box('trim', x + dx, y + 1.4 + floor * 2.7, -s + d / 2 + 0.035, 1.3, 1.6, 0.1);
        box('glass', x + dx, y + 1.4 + floor * 2.7, -s + d / 2 + 0.095, 1.03, 1.28, 0.05);
      }
    box('glass', x + w / 2 + 0.04, y + 1.5, -s, 0.07, 1.4, 1.2);
    if (variant === 0) box('roof', x - w * 0.2, y + h + 1, -s - 0.9, 0.7, 2.2, 0.8);
  }
  if (plan.school) {
    const { s, offset, width: w, depth: d, height: h } = SCHOOL,
      x = centerAt(s) + offset,
      y = groundAt(x, s);
    group.userData.schoolOrigin = [x, y, -s];
    box('path', x, y + 0.04, -s + 16, 40, 0.16, 45);
    box('wall', x, y + h / 2, -s, w, h, d);
    roof(x, y + h, -s, w + 1.3, d + 1.4, 1.8);
    box('trim', x, y + 3.5, -s + d / 2 + 0.08, w + 0.15, 0.22, 0.2);
    for (const level of [1.75, 5.15])
      for (let i = -5; i <= 5; i++) {
        box('trim', x + i * 2.5, y + level, -s + d / 2 + 0.09, 1.72, 2.0, 0.12);
        box('glass', x + i * 2.5, y + level, -s + d / 2 + 0.17, 1.42, 1.67, 0.07);
      }
    box('coolWall', x + 21, y + 1.6, -s + 3, 8, 3.2, 10);
    roof(x + 21, y + 3.2, -s + 3, 9, 11, 1.1);
    // Open gate and a short boundary wall leave the schoolyard legible.
    for (const side of [-1, 1]) {
      box('wall', x + side * 5, y + 1.6, -s + 35, 0.8, 3.2, 0.8);
      box('wall', x + side * 14, y + 0.55, -s + 35, 16, 1.1, 0.45);
      box('metal', x + side * 14, y + 1.3, -s + 35, 16, 0.09, 0.12);
      for (let i = 0; i < 9; i++)
        box('metal', x + side * (6 + i * 2), y + 1.05, -s + 35, 0.07, 1.1, 0.09);
      const poleX = x + side * 10;
      box('metal', poleX, y + 1.8, -s + 19, 0.12, 3.6, 0.12);
      box('trim', poleX, y + 3.45, -s + 19, 2, 0.95, 0.12);
      box('metal', poleX, y + 3.35, -s + 18.91, 0.8, 0.55, 0.04);
    }
    box('coolWall', x, y + 3.15, -s + 35, 10.7, 0.58, 0.65);
    // The school has a way out to the riverside path. Project the narrow
    // footpath onto existing ground instead of changing the ride surface.
    const pathPositions = [],
      pathIndices = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18,
        at = s - 71 + t * 36,
        offset = -3 + (SCHOOL.offset + 3) * smooth01(t),
        px = centerAt(at) + offset;
      for (const edge of [-1, 1]) {
        const pathX = px + edge * 0.85;
        pathPositions.push(pathX, groundAt(pathX, at) + 0.035, -at);
      }
      if (i < 18) {
        const n = i * 2;
        pathIndices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
      }
    }
    const pathGeometry = new THREE.BufferGeometry();
    pathGeometry.setAttribute('position', new THREE.Float32BufferAttribute(pathPositions, 3));
    pathGeometry.setIndex(pathIndices);
    pathGeometry.computeVertexNormals();
    piece('path', pathGeometry, 0, 0, 0);
    // A single discreet sign, rather than labelling ordinary houses as schools.
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 96;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#dcd9bf';
      ctx.fillRect(0, 0, 512, 96);
      ctx.fillStyle = '#506b63';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '48px serif';
      ctx.fillText('河畔中学', 256, 50);
      const map = new THREE.CanvasTexture(canvas),
        material = new THREE.MeshStandardMaterial({ map, roughness: 1 });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.2), material);
      sign.name = '河畔中学校牌';
      sign.position.set(x, y + 4, -s + 35.36);
      group.add(sign);
      parent.userData.ownedMaterials.push(material);
    }
  }
  // Merge static architecture by material: a handful of draw calls per chunk.
  for (const [kind, geometries] of pieces) {
    const geometry = mergeGeometries(geometries);
    for (const part of geometries) part.dispose();
    const mesh = new THREE.Mesh(geometry, materials[kind]);
    mesh.name = plan.school ? `School ${kind}` : `Distant town ${kind}`;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  const treePoints = plan.trees.map(({ s, offset, height }) => {
    const x = centerAt(s) + offset;
    return { pos: [x, groundAt(x, s), -s], scale: [height, height, height], rot: [0, s * 0.7, 0] };
  });
  plantInstances(group, 'MeadowBroadleaf', treePoints);
}
