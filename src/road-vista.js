import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { centerAt, heightAt, groundAt, tangentAt, roadRelief, rng, CHUNK_LENGTH } from './route.js';
import { smooth01 } from './game-mode.js';
import { plantInstances } from './vegetation.js';
import { wetlandWaterMesh, wetlandLevelAt } from './wetland-water.js';

export const ROAD_VISTA = Object.freeze({ start: 15200, end: 16160, farEnd: 17216, entry: 15520 });
export const roadVistaWeight = (s) =>
  smooth01((s - ROAD_VISTA.start) / 100) * (1 - smooth01((s - ROAD_VISTA.end + 110) / 110));
const clock = { value: 0 },
  moisture = { value: 0 };
const brown = new THREE.Color('#c4b18b'),
  asphalt = new THREE.Color('#626e69');
const ratio = new THREE.Color().setRGB(
  asphalt.r / brown.r,
  asphalt.g / brown.g,
  asphalt.b / brown.b,
);

// A small, mipmapped original texture: aggregate, fine grain, and a few tiny
// dark inclusions. Its UVs stay in metres instead of stretching down the road.
function aggregateTexture() {
  const size = 128,
    data = new Uint8Array(size * size * 4),
    random = rng(28053);
  for (let i = 0; i < size * size; i++) {
    const grain = 0.79 + random() * 0.21,
      spot = random() < 0.025 ? 0.68 : 1,
      n = Math.round(255 * grain * spot);
    data.set([n, n, n, 255], i * 4);
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
const aggregate = aggregateTexture();
const roadMaterial = new THREE.MeshStandardMaterial({
  color: brown,
  vertexColors: true,
  map: aggregate,
  bumpMap: aggregate,
  bumpScale: 0.007,
  roughness: 0.94,
});
roadMaterial.name = '云影远路 · 细骨料旧铺装';
roadMaterial.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, {
    vistaClock: clock,
    vistaMoisture: moisture,
    vistaRoadRatio: { value: ratio },
  });
  shader.vertexShader = 'varying vec3 roadVistaWorld;\n' + shader.vertexShader;
  shader.vertexShader = shader.vertexShader.replace(
    '#include <begin_vertex>',
    '#include <begin_vertex>\n roadVistaWorld=(modelMatrix*vec4(position,1.0)).xyz;',
  );
  shader.fragmentShader =
    `uniform float vistaClock;uniform float vistaMoisture;uniform vec3 vistaRoadRatio;varying vec3 roadVistaWorld;
    float pavedPresence(float s){return smoothstep(${ROAD_VISTA.start}.0,${ROAD_VISTA.start + 75}.0,s)*(1.0-smoothstep(${ROAD_VISTA.end - 75}.0,${ROAD_VISTA.end}.0,s));}\n` +
    shader.fragmentShader;
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <color_fragment>',
    `#include <color_fragment>
    float pavement=pavedPresence(-roadVistaWorld.z);
    float worn=.95+.035*sin(roadVistaWorld.x*.83+sin(roadVistaWorld.z*.047))*cos(roadVistaWorld.z*.71);
    float cloudShade=.96+.04*sin(roadVistaWorld.x*.019+roadVistaWorld.z*.009-vistaClock*.026);
    diffuseColor.rgb*=mix(vec3(1.0),vistaRoadRatio*worn*cloudShade,pavement);
  `,
  );
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <roughnessmap_fragment>',
    '#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.91-vistaMoisture*.30,pavedPresence(-roadVistaWorld.z));',
  );
};
roadMaterial.customProgramCacheKey = () => 'manman-old-paved-vista-r187-v1';

export function dressVistaRoad(mesh, index, { far = false } = {}) {
  const start = index * CHUNK_LENGTH;
  if (!far && (start + CHUNK_LENGTH <= ROAD_VISTA.start || start >= ROAD_VISTA.end)) return mesh;
  mesh.material = roadMaterial;
  const p = mesh.geometry.attributes.position,
    uv = [];
  for (let i = 0; i < p.count; i++) uv.push(p.getX(i) * 0.5, (-p.getZ(i) - 16000) * 0.5);
  mesh.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return mesh;
}

export function roadVistaPlan(index) {
  const start = index * CHUNK_LENGTH,
    random = rng(index * 361 + 77),
    trees = [],
    shrubs = [],
    posts = [];
  if (start + 64 <= ROAD_VISTA.start || start >= ROAD_VISTA.end) return { trees, shrubs, posts };
  for (let i = 0; i < 9; i++) {
    const s = start + random() * 64;
    if (roadVistaWeight(s) < 0.2) continue;
    const offset = -(12 + random() * 27),
      x = centerAt(s) + offset,
      h = 4.8 + random() * 5;
    if (i < 3 && index % 3 !== 0)
      trees.push({
        pos: [x, groundAt(x, s), -s],
        scale: [h * 0.88, h, h * 0.9],
        rot: [0, random() * 6.28, 0],
        color: '#bbc8a6',
      });
    else {
      const d = -(7.2 + random() * 11),
        sx = centerAt(s) + d,
        sh = 0.7 + random() * 0.85;
      shrubs.push({
        pos: [sx, groundAt(sx, s), -s],
        scale: [sh * 1.4, sh, sh],
        rot: [0, random() * 6.28, 0],
        color: '#bec8a5',
      });
    }
  }
  if (index % 2 === 0) {
    const s = start + 13 + random() * 32;
    posts.push({
      s,
      x: centerAt(s) - 5.8,
      y: groundAt(centerAt(s) - 5.8, s),
      h: 0.55 + random() * 0.22,
    });
  }
  return { trees, shrubs, posts };
}
function markingGeometry(index, { step = 1 } = {}) {
  const positions = [],
    colors = [],
    indices = [];
  const a = Math.max(index * 64, ROAD_VISTA.start + 82),
    b = Math.min((index + 1) * 64, ROAD_VISTA.end - 82);
  for (let s = a; s < b; s += step) {
    for (const lane of [-1.72, 0, 1.72]) {
      if (lane === 0 && Math.floor(s / 3) % 5 !== 0) continue;
      const fade = roadVistaWeight(s) * (0.62 + 0.2 * Math.sin(s * 0.37 + lane)),
        w = lane === 0 ? 0.065 : 0.045;
      const n = positions.length / 3;
      for (const at of [s, Math.min(s + step, b)])
        for (const side of [-1, 1]) {
          const offset = lane + side * w * 0.5;
          positions.push(
            centerAt(at) + offset,
            heightAt(at) + roadRelief(at, offset) + 0.0205,
            -at,
          );
          colors.push(fade, fade, fade * 0.94);
        }
      indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
const paint = new THREE.MeshStandardMaterial({
  color: '#c4c6b5',
  vertexColors: true,
  roughness: 1,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
});
const postMaterial = new THREE.MeshStandardMaterial({ color: '#aeb39b', roughness: 1 });
export function addRoadVistaScenery(group, index) {
  const plan = roadVistaPlan(index);
  if (!plan.trees.length && !plan.shrubs.length && !plan.posts.length) return;
  plantInstances(group, 'MeadowBroadleaf', plan.trees);
  plantInstances(group, 'MeadowShrub', plan.shrubs);
  const g = markingGeometry(index);
  if (g.index.count) {
    const m = new THREE.Mesh(g, paint);
    m.name = '旧铺装路的淡色边线';
    m.receiveShadow = true;
    group.add(m);
  } else g.dispose();
  for (const p of plan.posts) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, p.h, 0.22), postMaterial);
    m.position.set(p.x, p.y + p.h / 2, -p.s);
    m.rotation.y = -Math.atan(tangentAt(p.s));
    m.castShadow = true;
    m.receiveShadow = true;
    m.name = '路外旧石桩';
    group.add(m);
  }
}

export function roadVistaCamera(s, aspect = 16 / 9) {
  const phase = smooth01((s - 15430) / 650),
    reveal = smooth01((s - 15300) / 220) * (1 - smooth01((s - 15860) / 180));
  return {
    weight: roadVistaWeight(s),
    back: 8.5 + (aspect < 0.8 ? 1.6 : 0) + 0.8 * (1 - reveal),
    height: 2.7 + 0.65 * (1 - reveal),
    side: (aspect < 0.8 ? 0.9 : 2.0) + Math.sin(phase * Math.PI) * (aspect < 0.8 ? 0.4 : 1.4),
    ahead: 17 + reveal * 8,
    pan: Math.sin(phase * Math.PI) * (aspect < 0.8 ? 0.3 : 1.3),
    extraFov: aspect < 0.8 ? 5 : 0,
  };
}
export function roadVistaFog(
  { near, far },
  s,
  { weather = 'breeze', wander = false, darkness = 0 } = {},
) {
  const weight = roadVistaWeight(s),
    haze = weather === 'mist' && wander;
  const distant = haze ? 310 : THREE.MathUtils.lerp(1160, 420, darkness);
  return {
    near: THREE.MathUtils.lerp(near, haze ? 46 : 95, weight),
    far: THREE.MathUtils.lerp(far, distant, weight),
  };
}

// A clipped, coarse continuation of the SAME route. Detailed chunks still
// own all collisions, vegetation and interactions. The distant scenery uses
// only a few merged meshes and is released when leaving this one reach.
function clippedMaterial(source, near, owned) {
  const m = source.clone(),
    compile = source.onBeforeCompile,
    key = source.customProgramCacheKey();
  m.onBeforeCompile = (shader) => {
    compile.call(m, shader);
    shader.uniforms.vistaNear = near;
    shader.vertexShader = 'varying float farVistaStation;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n farVistaStation=-(modelMatrix*vec4(position,1.0)).z;',
    );
    shader.fragmentShader =
      'uniform float vistaNear;varying float farVistaStation;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      '#include <clipping_planes_fragment>\n if(farVistaStation < vistaNear) discard;',
    );
  };
  m.customProgramCacheKey = () => `${key}-far-vista-clip-v1`;
  owned.push(m);
  return m;
}
function cloudTexture() {
  const w = 256,
    h = 128,
    data = new Uint8Array(w * h * 4),
    lobes = [
      [-0.65, 0.02, 0.27],
      [-0.34, -0.15, 0.4],
      [0.02, -0.22, 0.48],
      [0.38, -0.1, 0.38],
      [0.67, 0.06, 0.23],
    ];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const px = (x / w) * 2 - 1,
        py = (1 - (y / h) * 2) * 0.65;
      let field = 0;
      for (const [cx, cy, r] of lobes)
        field += Math.exp((-((px - cx) ** 2 + (py - cy) ** 2 * 1.4) / (r * r)) * 2.6);
      field *= 0.91 + 0.09 * Math.sin(px * 27 + py * 8) * Math.cos(py * 18 - px * 4);
      const alpha = smooth01((field - 0.12) / 0.55),
        shade = THREE.MathUtils.clamp(0.88 - py * 0.24, 0.68, 1),
        k = (y * w + x) * 4;
      data.set(
        [
          Math.round(255 * shade),
          Math.round(255 * shade),
          Math.round(255 * shade),
          Math.round(alpha * 255),
        ],
        k,
      );
    }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
export const cloudVistaPose = (cloud, time) => ({
  x: cloud.x + Math.sin(time * 0.006 + cloud.phase) * 28,
  y: cloud.y,
  z: cloud.z + Math.sin(time * 0.004 + cloud.phase) * 44,
});
export const vistaHillRise = (d, s) =>
  smooth01((s - 15140) / 180) *
  (1 - smooth01((s - 16000) / 180)) *
  smooth01((-d - 42) / 110) *
  (35 + 14 * Math.sin(s * 0.004) + 7 * Math.sin(s * 0.013)) *
  (0.8 + 0.2 * Math.sin(d * 0.012 + s * 0.005));

export function createRoadVista(scene, { makeTerrain, makeRoad, legacyCloud }) {
  const near = { value: Infinity },
    owned = [],
    clouds = [];
  let group = null,
    texture = null,
    activeRange = null;
  const legacyFade = { value: 0 };
  if (legacyCloud) {
    const m = legacyCloud.material,
      compile = m.onBeforeCompile,
      key = m.customProgramCacheKey();
    m.onBeforeCompile = (shader) => {
      compile.call(m, shader);
      shader.uniforms.vistaCloudFade = legacyFade;
      shader.fragmentShader = 'uniform float vistaCloudFade;\n' + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if(vistaCloudFade>0.0){float grain=fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453);if(grain<vistaCloudFade)discard;}`,
      );
    };
    m.customProgramCacheKey = () => `${key}-local-vista-cloud-fade`;
    m.needsUpdate = true;
  }
  function release() {
    if (!group) return;
    scene.remove(group);
    group.traverse((o) => {
      if (o.geometry && !o.isSprite && !o.geometry.userData.sharedVegetation) o.geometry.dispose();
      if (o.isInstancedMesh) {
        o.customDepthMaterial?.dispose();
        o.dispose();
      }
    });
    owned.splice(0).forEach((m) => m.dispose());
    texture?.dispose();
    texture = null;
    clouds.length = 0;
    group = null;
    activeRange = null;
  }
  function build() {
    group = new THREE.Group();
    group.name = '云影远路 · 固定世界远景';
    scene.add(group);
    const terrainParts = [],
      roadParts = [],
      markParts = [],
      first = Math.floor(ROAD_VISTA.start / 64),
      last = Math.ceil(ROAD_VISTA.farEnd / 64);
    let soil;
    for (let i = first; i < last; i++) {
      const t = makeTerrain(i);
      terrainParts.push(t.geometry);
      soil = t.material;
      const r = dressVistaRoad(makeRoad(i, roadMaterial), i, { far: true });
      roadParts.push(r.geometry);
      const marking = markingGeometry(i, { step: 4 });
      if (marking.index.count) markParts.push(marking);
      else marking.dispose();
    }
    for (const [parts, source, name] of [
      [terrainParts, soil, '远处河岸'],
      [roadParts, roadMaterial, '延伸到远方的道路'],
    ]) {
      const m = new THREE.Mesh(mergeGeometries(parts), clippedMaterial(source, near, owned));
      parts.forEach((g) => g.dispose());
      m.name = name;
      group.add(m);
    }
    if (markParts.length) {
      const mesh = new THREE.Mesh(mergeGeometries(markParts), clippedMaterial(paint, near, owned));
      markParts.forEach((g) => g.dispose());
      mesh.name = '远处的淡色道路边线';
      group.add(mesh);
    }
    const stations = [];
    for (let s = first * 64; s <= last * 64; s += 8)
      for (const d of [13, 115]) stations.push(centerAt(s) + d, wetlandLevelAt(s), -s);
    const water = wetlandWaterMesh(stations, [], '远处河流');
    water.material = clippedMaterial(water.material, near, owned);
    for (const bed of water.children) bed.material = clippedMaterial(bed.material, near, owned);
    group.add(water);
    // A grounded ridge on the dry side; its near skirt joins the real terrain.
    const p = [],
      c = [],
      ix = [],
      columns = [-420, -350, -300, -260, -220, -190, -160, -135, -110, -90, -72, -58, -49, -42],
      rows = 96,
      base = 15100,
      span = 2300,
      tint = new THREE.Color();
    for (let j = 0; j <= rows; j++)
      for (let k = 0; k < columns.length; k++) {
        const s = base + (span * j) / rows,
          d = columns[k],
          x = centerAt(s) + d;
        const h = groundAt(x, s) + vistaHillRise(d, s);
        p.push(x, h, -s);
        tint.set('#829a76').lerp(new THREE.Color('#9bab93'), Math.min(1, (-d - 42) / 350));
        tint.multiplyScalar(0.94 + 0.06 * Math.sin(s * 0.024 + d * 0.03));
        c.push(tint.r, tint.g, tint.b);
        if (j < rows && k < columns.length - 1) {
          const a = j * columns.length + k,
            b = a + columns.length;
          ix.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
    const ridgeGeo = new THREE.BufferGeometry();
    ridgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    ridgeGeo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    ridgeGeo.setIndex(ix);
    ridgeGeo.computeVertexNormals();
    const ridgeMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    owned.push(ridgeMaterial);
    const ridge = new THREE.Mesh(ridgeGeo, ridgeMaterial);
    ridge.name = '左岸层叠缓山';
    group.add(ridge);
    ridge.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(),
      down = new THREE.Vector3(0, -1, 0);
    function distantGround(x, s) {
      ray.set(new THREE.Vector3(x, 300, -s), down);
      return ray.intersectObject(ridge, false)[0]?.point.y ?? groundAt(x, s);
    }
    // Distant tree masses stay fixed in the world, with gaps and varied scales.
    const random = rng(7743),
      trees = [];
    for (let i = 0; i < 90; i++) {
      const s = i < 72 ? 15280 + random() * 780 : 16410 + random() * 260,
        d = -(56 + random() * 96),
        x = centerAt(s) + d,
        h = 4.5 + random() * 7;
      trees.push({
        pos: [x, distantGround(x, s), -s],
        scale: [h, h, h],
        rot: [0, random() * 6.28, 0],
        color: '#bdcbb0',
      });
    }
    plantInstances(group, 'MeadowBroadleaf', trees);
    const walls = [],
      roofs = [];
    for (let i = 0; i < 5; i++) {
      const s = 16520 + i * 34,
        d = -80 - (i % 3) * 22,
        x = centerAt(s) + d,
        y = distantGround(x, s),
        w = 6 + (i % 2) * 2,
        h = 4 + (i % 3) * 0.8;
      const wall = new THREE.BoxGeometry(w, h, 5.4);
      wall.translate(x, y + h / 2, -s);
      walls.push(wall);
      for (const side of [-1, 1]) {
        const roof = new THREE.BoxGeometry(w + 0.9, 0.18, 3.25);
        roof.rotateX(side * 0.42);
        roof.translate(x, y + h + 0.58, -s + side * 1.45);
        roofs.push(roof);
      }
    }
    for (const [parts, color, name] of [
      [walls, '#c4c9b3', '远处山坡上的小镇屋墙'],
      [roofs, '#7b8982', '树后隐约的远处屋顶'],
    ]) {
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 1 }),
        mesh = new THREE.Mesh(mergeGeometries(parts), mat);
      parts.forEach((g) => g.dispose());
      owned.push(mat);
      mesh.name = name;
      group.add(mesh);
    }
    texture = cloudTexture();
    const cloudMat = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      fog: false,
      color: '#f7ead7',
      opacity: 0.78,
    });
    owned.push(cloudMat);
    for (let i = 0; i < 9; i++) {
      const s = 15400 + random() * 1600,
        x = centerAt(s) + (random() - 0.55) * 670,
        y = heightAt(s) + 65 + random() * 75;
      const root = new THREE.Sprite(cloudMat);
      root.name = '缓慢移动的层云';
      root.scale.set(150 + random() * 140, 78 + random() * 62, 1);
      group.add(root);
      clouds.push({ root, x, y, z: -s, phase: random() * 6.28 });
    }
    activeRange = { start: first * 64, end: last * 64 };
  }
  return {
    update(state, time, { weather = 'breeze', wander = false, darkness = 0 } = {}) {
      clock.value = time;
      moisture.value = weather === 'mist' && wander ? 1 : 0;
      const weight = roadVistaWeight(state.distance);
      legacyFade.value = weight;
      if (weight <= 0) {
        release();
        return { active: false, meshes: 0 };
      }
      if (!group) build();
      near.value = (Math.floor(state.distance / 64) + 5) * 64 - 2;
      for (const cloud of clouds) {
        const p = cloudVistaPose(cloud, time);
        cloud.root.position.set(p.x, p.y, p.z);
      }
      const mat = clouds[0]?.root.material;
      if (mat) {
        mat.color.set('#f6eee0').lerp(new THREE.Color('#7787a0'), darkness);
        mat.opacity = (0.78 - darkness * 0.48) * weight;
      }
      return { active: true, meshes: group.children.length, range: activeRange };
    },
    dispose() {
      legacyFade.value = 0;
      release();
    },
  };
}
