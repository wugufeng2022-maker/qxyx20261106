import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { centerAt, CHUNK_LENGTH, rng } from './route.js';
import { visibleGroundAt } from './grass-tumble.js';
import { applyVegetationBreeze } from './vegetation.js';

// Small, fixed landmarks between the old birches and the next lake view.
// The full silhouettes stay outside the grass-rest strip, including flowers.
const SITES = Object.freeze([
  { at: 594, lane: -7.2, kind: 'stump', flowers: 15, seed: 5941 },
  { at: 617, lane: 7.6, kind: 'log', flowers: 11, seed: 6173 },
  { at: 646, lane: -7.1, kind: 'posts', flowers: 12, seed: 6467 },
]);
const up = new THREE.Vector3(0, 1, 0);
function colour(geometry, hex) {
  const color = new THREE.Color(hex),
    values = [];
  for (let i = 0; i < geometry.attributes.position.count; i++)
    values.push(color.r, color.g, color.b);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(values, 3));
  return geometry;
}
function join(parts) {
  const triangles = parts.map((part) => (part.index ? part.toNonIndexed() : part));
  const geometry = mergeGeometries(triangles, false);
  for (const part of new Set([...parts, ...triangles])) part.dispose();
  return geometry;
}
function lowFoot(x, s, radius) {
  let y = visibleGroundAt(x, s);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    y = Math.min(y, visibleGroundAt(x + Math.cos(a) * radius, s + Math.sin(a) * radius));
  }
  return y - 0.025;
}
function timber(a, b, radius, bark = '#99866c', taper = 0.9) {
  const direction = b.clone().sub(a),
    geometry = new THREE.CylinderGeometry(radius * taper, radius, direction.length(), 9, 1);
  const positions = geometry.attributes.position,
    normals = geometry.attributes.normal,
    colors = [];
  const brown = new THREE.Color(bark),
    cut = new THREE.Color('#c4ad84');
  for (let i = 0; i < positions.count; i++) {
    const n = normals.getY(i),
      c = (Math.abs(n) > 0.8 ? cut : brown).clone();
    const angle = Math.atan2(positions.getZ(i), positions.getX(i));
    c.multiplyScalar(0.92 + 0.1 * Math.sin(angle * 3 + 0.6) ** 2);
    colors.push(c.r, c.g, c.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, direction.normalize()));
  geometry.translate(...a.clone().add(b).multiplyScalar(0.5).toArray());
  return geometry;
}
function flowersGeometry() {
  const stem = new THREE.CylinderGeometry(0.02, 0.027, 0.96, 5);
  stem.translate(0, 0.48, 0);
  const leaves = [stem];
  for (const [side, y] of [
    [-1, 0.32],
    [1, 0.62],
  ]) {
    const leaf = new THREE.IcosahedronGeometry(1, 0);
    leaf.scale(0.16, 0.035, 0.065);
    leaf.rotateZ(side * 0.42);
    leaf.translate(side * 0.1, y, 0);
    leaves.push(leaf);
  }
  const petals = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2,
      petal = colour(new THREE.IcosahedronGeometry(1, 0), '#f5f1d9');
    petal.scale(0.15, 0.035, 0.09);
    petal.rotateY(-a);
    petal.translate(Math.cos(a) * 0.11, 1, Math.sin(a) * 0.11);
    petals.push(petal);
  }
  const centre = colour(new THREE.IcosahedronGeometry(1, 0), '#b89f57');
  centre.scale(0.068, 0.048, 0.068);
  centre.translate(0, 1.018, 0);
  petals.push(centre);
  return { stems: join(leaves), blooms: join(petals) };
}

export function addMeadowDetails(group, index) {
  const sites = SITES.filter((site) => Math.floor(site.at / CHUNK_LENGTH) === index);
  if (!sites.length || group.userData.meadowDetails) return;
  const wood = [],
    flowers = [],
    contacts = [],
    cache = new Map();
  for (const site of sites) {
    const x = centerAt(site.at) + site.lane,
      s = site.at,
      random = rng(site.seed);
    if (site.kind === 'stump') {
      const y = lowFoot(x, s, 0.35),
        base = new THREE.Vector3(x, y, -s),
        top = new THREE.Vector3(x - 0.035, y + 0.44, -s + 0.025);
      wood.push(timber(base, top, 0.34, '#8e8067', 0.84));
      // Two subdued growth rings and a broken branch give this stump an age.
      for (const radius of [0.12, 0.23]) {
        const normal = top.clone().sub(base).normalize(),
          ring = colour(new THREE.TorusGeometry(radius, 0.006, 4, 18), '#9e8868');
        ring.applyQuaternion(
          new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal),
        );
        ring.translate(...top.clone().addScaledVector(normal, 0.003).toArray());
        wood.push(ring);
      }
      wood.push(
        timber(
          new THREE.Vector3(x + 0.21, y + 0.16, -s),
          new THREE.Vector3(x + 0.43, y + 0.25, -s - 0.07),
          0.07,
          '#8e8067',
          0.55,
        ),
      );
      contacts.push({ x, s, y, radius: 0.34, kind: site.kind });
    } else if (site.kind === 'log') {
      const a = new THREE.Vector3(x - 0.7, 0, -s + 0.39),
        b = new THREE.Vector3(x + 0.7, 0, -s - 0.39),
        radius = 0.19;
      a.y = lowFoot(a.x, -a.z, radius) + radius;
      b.y = lowFoot(b.x, -b.z, radius) + radius;
      // Sink the contact line into the sampled mesh even where the grass slope
      // bends slightly beneath the middle of the rigid fallen trunk.
      let sink = 0;
      for (let i = 0; i <= 8; i++) {
        const p = a.clone().lerp(b, i / 8);
        sink = Math.min(sink, visibleGroundAt(p.x, -p.z, cache) - (p.y - radius) - 0.018);
      }
      a.y += sink;
      b.y += sink;
      wood.push(timber(a, b, radius, '#a19379', 0.87));
      const mid = a.clone().lerp(b, 0.34);
      wood.push(
        timber(mid, mid.clone().add(new THREE.Vector3(-0.09, 0.24, 0.13)), 0.045, '#93816a', 0.45),
      );
      for (const t of [0.08, 0.5, 0.92]) {
        const p = a.clone().lerp(b, t);
        contacts.push({ x: p.x, s: -p.z, y: p.y - radius, radius, kind: site.kind });
      }
    } else {
      for (const [offset, height, lean] of [
        [-0.87, 0.54, -0.035],
        [0, 0.71, 0.028],
        [0.95, 0.43, -0.05],
      ]) {
        const at = s + offset,
          px = centerAt(at) + site.lane + offset * 0.12,
          y = lowFoot(px, at, 0.095);
        wood.push(
          timber(
            new THREE.Vector3(px, y, -at),
            new THREE.Vector3(px + lean, y + height, -at + 0.035),
            0.075,
            '#9c947c',
            0.78,
          ),
        );
        contacts.push({ x: px, s: at, y, radius: 0.075, kind: site.kind });
      }
    }
    for (let i = 0; i < site.flowers; i++) {
      // Unequal clusters sit beside the timber, rather than in a decorative ring.
      const side = i % 3 === 0 ? -1 : 1,
        at = s + side * (0.65 + random() * 0.85),
        d = site.lane + (random() - 0.5) * 1.25;
      const px = centerAt(at) + d,
        h = 0.24 + random() * 0.25,
        base = visibleGroundAt(px, at, cache) - 0.012;
      flowers.push({
        x: px,
        y: base,
        s: at,
        height: h,
        angle: random() * Math.PI * 2,
        color: site.kind === 'log' ? '#eee1b0' : site.kind === 'posts' ? '#d0c9d7' : '#e8dec0',
      });
    }
  }
  const timberMaterial = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 1,
  });
  const stemMaterial = new THREE.MeshStandardMaterial({ color: '#7e9465', roughness: 0.96 });
  const bloomMaterial = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.92,
  });
  applyVegetationBreeze(stemMaterial, 0.12);
  applyVegetationBreeze(bloomMaterial, 0.12);
  (group.userData.ownedMaterials ??= []).push(timberMaterial, stemMaterial, bloomMaterial);
  const timberMesh = new THREE.Mesh(join(wood), timberMaterial);
  timberMesh.name = 'Grass slope weathered timber';
  timberMesh.castShadow = true;
  timberMesh.receiveShadow = true;
  group.add(timberMesh);
  const geometry = flowersGeometry(),
    stems = new THREE.InstancedMesh(geometry.stems, stemMaterial, flowers.length),
    blooms = new THREE.InstancedMesh(geometry.blooms, bloomMaterial, flowers.length);
  stems.name = 'Grass slope small wildflower stems';
  blooms.name = 'Grass slope scattered wildflowers';
  const transform = new THREE.Object3D(),
    tint = new THREE.Color();
  flowers.forEach((flower, i) => {
    transform.position.set(flower.x, flower.y, -flower.s);
    transform.rotation.set(0, flower.angle, 0);
    transform.scale.setScalar(flower.height);
    transform.updateMatrix();
    stems.setMatrixAt(i, transform.matrix);
    blooms.setMatrixAt(i, transform.matrix);
    blooms.setColorAt(i, tint.set(flower.color));
  });
  stems.receiveShadow = true;
  blooms.receiveShadow = true;
  group.add(stems, blooms);
  group.userData.meadowDetails = {
    sites: sites.map(({ at, kind }) => ({ at, kind })),
    contacts,
    flowers: flowers.length,
  };
}
