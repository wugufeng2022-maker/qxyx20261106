import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { centerAt, heightAt, groundAt, tangentAt, rng, CHUNK_LENGTH } from './route.js';
import { riverChapterAt, RIVER_CHAPTERS } from './river-chapters.js';
import { plantInstances } from './vegetation.js';
import { wetlandLevelAt } from './wetland-water.js';
import { paintSurface } from './painterly.js';

const material = (color, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.97, ...extra });
const materials = {
  stone: material('#999f8a'),
  wood: material('#978163'),
  wall: material('#d6cbb0'),
  dark: material('#65756c'),
  soil: material('#8f7963'),
  crop: material('#798a58'),
  leaves: material('#6e8568', { flatShading: true, vertexColors: true }),
  bark: material('#827a60'),
  boat: material('#6d9896'),
};
for (const key of ['stone', 'wood', 'wall', 'soil']) paintSurface(materials[key]);
const road = new THREE.MeshStandardMaterial({
  color: '#c4b18b',
  vertexColors: true,
  roughness: 0.98,
});
road.name = '河畔五段 · 碎石与旧石铺路';
const base = new THREE.Color('#c4b18b');
const palettes = ['#a5a38a', '#c8bea5', '#a8afaa', '#b4a18a', '#a4aca2'].map((c) => {
  const v = new THREE.Color(c);
  return new THREE.Vector3(v.r / base.r, v.g / base.g, v.b / base.b);
});
road.onBeforeCompile = (shader) => {
  palettes.forEach((value, i) => (shader.uniforms[`riverPalette${i}`] = { value }));
  shader.vertexShader = 'varying vec2 chapterUV;\n' + shader.vertexShader;
  shader.vertexShader = shader.vertexShader.replace(
    '#include <begin_vertex>',
    '#include <begin_vertex>\n chapterUV=uv;',
  );
  shader.fragmentShader =
    'varying vec2 chapterUV;\n' +
    palettes.map((_, i) => `uniform vec3 riverPalette${i};`).join('\n') +
    '\n' +
    shader.fragmentShader;
  const weights = RIVER_CHAPTERS.map(
    (c, i) =>
      `float w${i}=smoothstep(${c.start}.0,${c.start + c.fade}.0,s)*(1.0-smoothstep(${c.end - c.fade}.0,${c.end}.0,s));`,
  ).join('\n');
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <color_fragment>',
    `#include <color_fragment>
    float s=chapterUV.y+17000.0;${weights}
    vec3 tint=vec3(1.0);
    ${palettes.map((_, i) => `tint=mix(tint,riverPalette${i},w${i});`).join('\n')}
    float grain=fract(sin(dot(floor(chapterUV*65.0),vec2(12.9898,78.233)))*43758.5453);
    float row=floor(chapterUV.y/.72);
    vec2 block=vec2(chapterUV.x/.48+mod(row,2.0)*.5,chapterUV.y/.72);
    vec2 edge=min(fract(block),1.0-fract(block));
    float seam=1.0-smoothstep(.008,.045,min(edge.x,edge.y));
    float stoneTone=.97+.035*sin(floor(block.x)*14.23+row*5.17);
    float paving=clamp(w2+w3*.55,0.0,1.0);
    diffuseColor.rgb*=tint*(.96+.06*grain)*mix(1.0,stoneTone-seam*.12,paving);
  `,
  );
};
road.customProgramCacheKey = () => 'river-chapter-pavements-v1';
export function dressRiverChapterRoad(mesh, index) {
  const start = index * CHUNK_LENGTH;
  if (start + CHUNK_LENGTH <= 16180 || start >= 18120) return mesh;
  mesh.material = road;
  const positions = mesh.geometry.attributes.position,
    uv = [];
  for (let i = 0; i < positions.count; i++) {
    const s = -positions.getZ(i);
    uv.push(positions.getX(i) - centerAt(s), s - 17000);
  }
  mesh.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return mesh;
}

// Plans are deterministic and use real terrain. There are deliberately no hard
// props in the ±5.5 m cycling/companion corridor, including the school's exit.
export function riverChapterPlan(index) {
  const start = index * CHUNK_LENGTH,
    random = rng(index * 619 + 812),
    trees = [],
    shrubs = [],
    pines = [],
    rocks = [];
  if (start + 64 <= 16180 || start >= 18120) return { trees, shrubs, pines, rocks };
  for (let i = 0; i < 18; i++) {
    const s = start + random() * 64,
      p = riverChapterAt(s),
      side = i % 3 === 0 ? 1 : -1;
    if (p.shade > 0.15 && random() < p.shade * 0.8) {
      const d = side * (7.0 + random() * 9),
        h = 7.5 + random() * 5,
        x = centerAt(s) + d;
      // The close canopy is lifted by the tree's natural long trunk.
      if (groundAt(x, s) > wetlandLevelAt(s) + 0.18)
        trees.push({
          pos: [x, groundAt(x, s), -s],
          scale: [h * (0.65 + random() * 0.22), h, h * (0.65 + random() * 0.22)],
          rot: [0, random() * 6.28, 0],
          color: random() < 0.3 ? '#b3be9c' : '#ced1ad',
        });
    }
    if (p.grove > 0.15 && random() < p.grove * 0.46) {
      const d = -(9.5 + random() * 30),
        h = 7.5 + random() * 7,
        x = centerAt(s) + d;
      pines.push({ s, d, h, width: 1.4 + random() * 1.2, turn: random() * 6.28 });
      if (i % 4 === 0)
        rocks.push({
          s: s + 1.2,
          d: d - 2.5,
          h: 0.45 + random() * 1.25,
          width: 1.2 + random() * 1.5,
          turn: random() * 6.28,
        });
      if (i % 5 === 0)
        trees.push({
          pos: [x - 9, groundAt(x - 9, s), -s],
          scale: [h * 0.48, h * 0.65, h * 0.48],
          rot: [0, random() * 6.28, 0],
          color: '#c2c5a3',
        });
    }
    if (p.shade * 0.4 + p.garden * 0.55 + p.grove * 0.3 > 0.25 && i % 3 === 0) {
      const d = -(7.1 + random() * 5),
        x = centerAt(s) + d,
        h = 0.45 + random() * 0.7;
      shrubs.push({
        pos: [x, groundAt(x, s), -s],
        scale: [h * 1.35, h, h],
        rot: [0, random() * 6.28, 0],
        color: '#c2c7a5',
      });
    }
  }
  return { trees, shrubs, pines, rocks };
}

export const RIVER_BOAT = Object.freeze({ s: 16780, d: 17 });
export function riverBoatPose(time) {
  return {
    y: wetlandLevelAt(RIVER_BOAT.s) + 0.075 + Math.sin(time * 0.76) * 0.022,
    roll: Math.sin(time * 0.57) * 0.012,
  };
}
function piece(buckets, key, g, matrix) {
  if (matrix) g.applyMatrix4(matrix);
  if (g.index) {
    const flat = g.toNonIndexed();
    g.dispose();
    g = flat;
  }
  g.deleteAttribute('uv');
  if (key === 'leaves') {
    const p = g.attributes.position,
      colors = [];
    for (let i = 0; i < p.count; i++) {
      const face = Math.floor(i / 3) * 3,
        tone = 0.89 + 0.19 * (0.5 + 0.5 * Math.sin(p.getX(face) * 2.3 + p.getZ(face) * 0.7));
      colors.push(tone, tone * (0.98 + 0.02 * Math.sin(p.getY(face))), tone * 0.97);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  }
  (buckets[key] ??= []).push(g);
}
function builder(buckets) {
  return (key, x, y, z, w, h, d, rotation = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.rotateY(rotation);
    g.translate(x, y, z);
    piece(buckets, key, g);
  };
}
function groundBox(box, key, s, d, w, h, length, raise = 0) {
  const x = centerAt(s) + d;
  box(key, x, groundAt(x, s) + h / 2 + raise, -s, w, h, length, -Math.atan(tangentAt(s)));
}
function finish(parent, buckets, prefix) {
  for (const [key, geometries] of Object.entries(buckets)) {
    const geometry = mergeGeometries(geometries);
    geometries.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(geometry, materials[key]);
    mesh.name = `${prefix} · ${key}`;
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    parent.add(mesh);
  }
}
function wall(box, start, end, d, key = 'stone', height = 0.58) {
  // Short, broken masonry follows the centreline; gaps are intentional.
  for (let s = start + 1; s < end; s += 2.2) {
    if (Math.floor(s / 14) % 5 === 0) continue;
    groundBox(box, key, s, d, 0.42, height * (0.94 + 0.06 * Math.sin(s)), 1.94);
    groundBox(box, 'stone', s, d, 0.54, 0.09, 2.0, height);
  }
}
function bench(box, s, d) {
  groundBox(box, 'wood', s, d, 0.58, 0.09, 2.3, 0.46);
  for (const dz of [-0.8, 0.8]) groundBox(box, 'dark', s + dz, d, 0.44, 0.46, 0.11);
  groundBox(box, 'wood', s, d - 0.27, 0.07, 0.38, 2.3, 0.68);
}
function addBoat(parent) {
  const root = new THREE.Group();
  root.name = '系在河湾的旧木舟';
  root.position.set(centerAt(RIVER_BOAT.s) + RIVER_BOAT.d, 0, -RIVER_BOAT.s);
  root.rotation.y = -0.38;
  parent.add(root);
  const buckets = {},
    box = builder(buckets),
    rings = [
      [-2.5, 0.04],
      [-1.8, 0.58],
      [1.4, 0.64],
      [2.5, 0.15],
    ],
    positions = [],
    indices = [];
  for (const [z, w] of rings)
    for (const [x, y] of [
      [-w, 0.18],
      [-w * 0.73, -0.23],
      [w * 0.73, -0.23],
      [w, 0.18],
    ])
      positions.push(x, y, z);
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 3; i++) {
      const a = j * 4 + i;
      indices.push(a, a + 1, a + 4, a + 1, a + 5, a + 4);
    }
  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  hull.setIndex(indices);
  hull.computeVertexNormals();
  // Separate inner faces avoid making every other scene material double-sided.
  const inside = hull.clone();
  inside.setIndex(
    indices.flatMap((_, i) => (i % 3 === 0 ? [indices[i], indices[i + 2], indices[i + 1]] : [])),
  );
  inside.computeVertexNormals();
  piece(buckets, 'boat', hull);
  piece(buckets, 'wood', inside);
  for (const z of [-1.1, 0.7]) box('wood', 0, 0.12, z, 1.03, 0.09, 0.25);
  box('wood', 0.06, 0.22, -0.15, 0.07, 0.055, 3.45, 0.16);
  box('wood', 0.33, 0.22, 1.38, 0.31, 0.045, 0.6, 0.16);
  finish(root, buckets, '木舟');
  const at = RIVER_BOAT.s + 3.6,
    d = 13.8,
    x = centerAt(at) + d,
    y = groundAt(x, at);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.9, 7), materials.wood);
  post.position.set(x, y + 0.38, -at);
  post.name = '路外系舟桩';
  parent.add(post);
  post.castShadow = true;
  const rope = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(x, y + 0.63, -at),
        new THREE.Vector3((x + root.position.x) / 2, wetlandLevelAt(at) + 0.23, -at + 1),
        new THREE.Vector3(
          root.position.x - 0.7,
          wetlandLevelAt(RIVER_BOAT.s) + 0.24,
          root.position.z - 1.5,
        ),
      ]),
      14,
      0.018,
      4,
      false,
    ),
    materials.wood,
  );
  rope.name = '松垂的系舟绳';
  parent.add(rope);
  parent.userData.riverBoat = root;
}
export function addRiverChapterScenery(parent, index) {
  const start = index * CHUNK_LENGTH,
    end = start + CHUNK_LENGTH;
  if (end <= 16180 || start >= 18120) return;
  const group = new THREE.Group();
  group.name = '河畔五段风景';
  parent.add(group);
  const plan = riverChapterPlan(index),
    buckets = {},
    box = builder(buckets);
  plantInstances(group, 'AvenueBroadleaf', plan.trees);
  plantInstances(group, 'MeadowShrub', plan.shrubs);
  // Four tapered crowns share one merged conifer geometry per streamed block.
  for (const p of plan.pines) {
    const x = centerAt(p.s) + p.d,
      y = groundAt(x, p.s);
    const trunk = new THREE.CylinderGeometry(0.065, 0.13, p.h * 0.74, 6);
    trunk.translate(x, y + p.h * 0.37, -p.s);
    piece(buckets, 'bark', trunk);
    for (let j = 0; j < 4; j++) {
      const g = new THREE.ConeGeometry(p.width * (1 - j * 0.16), p.h * (0.43 - j * 0.025), 7);
      g.rotateY(p.turn + j * 0.7);
      g.translate(
        x + Math.sin(p.turn) * j * 0.075,
        y + p.h * (0.48 + j * 0.14),
        -p.s + Math.cos(p.turn) * j * 0.075,
      );
      piece(buckets, 'leaves', g);
    }
  }
  for (const p of plan.rocks) {
    const g = new THREE.IcosahedronGeometry(1, 1);
    g.scale(p.width, p.h, p.width * 0.71);
    g.rotateY(p.turn);
    g.translate(centerAt(p.s) + p.d, groundAt(centerAt(p.s) + p.d, p.s) + p.h * 0.24, -p.s);
    piece(buckets, 'stone', g);
  }
  const segment = (a, b, d, key, h) => {
    if (end > a && start < b) wall(box, Math.max(start, a), Math.min(end, b), d, key, h);
  };
  segment(16230, 16570, -6.5, 'stone', 0.48);
  // Leave the existing diagonal campus footpath's crossing open.
  segment(16975, 16999, -7.6, 'wall', 0.78);
  segment(17012, 17280, -7.6, 'wall', 0.78);
  segment(17370, 17610, -6.8, 'stone', 0.62);
  if (start <= 16776 && end > 16776) bench(box, 16776, 7.0);
  if (start <= RIVER_BOAT.s && end > RIVER_BOAT.s) addBoat(group);
  if (start <= 17044 && end > 17044) {
    bench(box, 17044, -10.3);
    // A small timber cycle shelter at the existing campus path, not a second school.
    groundBox(box, 'dark', 17042, -13.2, 4.3, 0.13, 5.2, 2.5);
    for (const ds of [-2.0, 2.0])
      for (const dd of [-1.8, 1.8]) groundBox(box, 'wood', 17042 + ds, -13.2 + dd, 0.1, 2.5, 0.1);
    for (let i = 0; i < 4; i++) {
      const at = 17041 + i * 0.7,
        x = centerAt(at) - 12.9,
        y = groundAt(x, at);
      const g = new THREE.TorusGeometry(0.35, 0.028, 5, 12, Math.PI);
      g.rotateY(Math.PI / 2);
      g.translate(x, y + 0.18, -at);
      piece(buckets, 'dark', g);
    }
  }
  if (end > 17370 && start < 17615) {
    // Short individual plots: earth strips, low leafy crops, taller bean stakes.
    for (
      let station = Math.ceil(Math.max(start, 17370) / 22) * 22;
      station < Math.min(end, 17615);
      station += 22
    ) {
      const d = -(11 + 2 * Math.sin(station * 0.08));
      groundBox(box, 'soil', station, d, 5.8, 0.035, 12);
      for (let row = 0; row < 4; row++)
        for (let n = 0; n < 6; n++) {
          const at = station - 4.5 + n * 1.7,
            offset = d - 2.15 + row * 1.4,
            x = centerAt(at) + offset,
            h = 0.2 + 0.16 * (0.5 + 0.5 * Math.sin(at * 2 + row));
          const g = new THREE.IcosahedronGeometry(1, 0);
          g.scale(0.38, h, 0.43);
          g.rotateY(at + row);
          g.translate(x, groundAt(x, at) + h * 0.64, -at);
          piece(buckets, 'crop', g);
        }
      if (Math.floor(station / 22) % 3 === 0)
        for (let n = 0; n < 4; n++) {
          const at = station - 3 + n * 2;
          groundBox(box, 'wood', at, d - 4, 0.055, 1.9, 0.055);
          const g = new THREE.IcosahedronGeometry(1, 0);
          g.scale(0.27, 0.58, 0.3);
          g.translate(centerAt(at) + d - 4, groundAt(centerAt(at) + d - 4, at) + 1.1, -at);
          piece(buckets, 'crop', g);
        }
    }
  }
  finish(group, buckets, '河畔近景');
}
export function updateRiverChapterScenery(chunks, time) {
  for (const chunk of chunks)
    for (const group of chunk.children) {
      const boat = group.userData.riverBoat;
      if (!boat) continue;
      const pose = riverBoatPose(time);
      boat.position.y = pose.y;
      boat.rotation.z = pose.roll;
    }
}
