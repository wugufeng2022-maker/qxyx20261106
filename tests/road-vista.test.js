import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { centerAt, heightAt, groundAt, tangentAt } from '../src/route.js';
import { terrain, ribbon, disposeChunk } from '../src/scenery.js';
import { registerMeadowPlants } from '../src/vegetation.js';
import { createRider } from '../src/rider.js';
import {
  ROAD_VISTA,
  roadVistaWeight,
  dressVistaRoad,
  roadVistaPlan,
  addRoadVistaScenery,
  roadVistaCamera,
  roadVistaFog,
  cloudVistaPose,
  createRoadVista,
} from '../src/road-vista.js';

test('旧铺装只改变指定路段的材质，原道路顶点、地形与水位不改动', () => {
  const mat = new THREE.MeshStandardMaterial({ color: '#c4b18b' });
  for (const index of [0, 10, 90, 200, 290, 312]) {
    const mesh = ribbon(index, 0, 4.3, mat, 0.015);
    assert.equal(mesh.material, mat);
    disposeChunk(mesh);
  }
  const mesh = ribbon(242, 0, 4.3, mat, 0.015),
    positions = mesh.geometry.attributes.position.array.slice();
  assert.ok(mesh.material.isMeshStandardMaterial);
  assert.notEqual(mesh.material, mat);
  assert.ok(mesh.material.bumpMap && mesh.geometry.attributes.uv);
  dressVistaRoad(mesh, 242);
  assert.deepEqual(mesh.geometry.attributes.position.array, positions);
  assert.equal(mesh.material.map.generateMipmaps, true);
  disposeChunk(mesh);
  mat.dispose();
});

test('云影远路的树丛石桩固定、不等高且在车道外，所有独有几何随分块释放', () => {
  registerMeadowPlants();
  let trees = 0,
    shrubs = 0,
    posts = 0;
  for (let index = 237; index <= 252; index++) {
    const plan = roadVistaPlan(index);
    assert.deepEqual(plan, roadVistaPlan(index));
    trees += plan.trees.length;
    shrubs += plan.shrubs.length;
    posts += plan.posts.length;
    for (const p of [...plan.trees, ...plan.shrubs]) {
      assert.ok(p.pos[0] - centerAt(-p.pos[2]) < -7);
      assert.equal(p.pos[1], groundAt(p.pos[0], -p.pos[2]));
    }
    for (const p of plan.posts) assert.ok(centerAt(p.s) - p.x > 5.7);
    const chunk = new THREE.Group();
    addRoadVistaScenery(chunk, index);
    const resources = new Set(),
      disposed = new Set();
    chunk.traverse((o) => {
      if (o.geometry && !o.geometry.userData.sharedVegetation) resources.add(o.geometry);
      if (o.customDepthMaterial) resources.add(o.customDepthMaterial);
    });
    for (const r of resources) r.addEventListener('dispose', () => disposed.add(r));
    disposeChunk(chunk);
    assert.equal(resources.size, disposed.size);
  }
  assert.ok(trees > 10 && shrubs > 50 && posts > 4);
  assert.deepEqual(roadVistaPlan(60), { trees: [], shrubs: [], posts: [] });
});

test('远路镜头沿站点缓慢变化，横竖屏三种停车位置都保留完整实际骑手', async () => {
  const data = fs.readFileSync(new URL('../assets/bicycle/meadow-bicycle.glb', import.meta.url));
  const bike = (
    await new GLTFLoader().parseAsync(
      data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
      '',
    )
  ).scene;
  const rider = createRider(bike);
  rider.update(0);
  const root = new THREE.Group();
  root.add(bike);
  let previous = null;
  for (let s = 15199; s <= 16161; s += 1) {
    const p = roadVistaCamera(s);
    if (previous)
      for (const k of ['height', 'back', 'side', 'ahead', 'pan', 'weight'])
        assert.ok(Math.abs(p[k] - previous[k]) < 0.08, `${k} must be continuous`);
    previous = p;
  }
  for (const s of [15310, 15520, 15750, 16020])
    for (const aspect of [16 / 9, 390 / 844, 360 / 800])
      for (const lane of [-1.55, 0, 1.55]) {
        const p = roadVistaCamera(s, aspect),
          forward = new THREE.Vector3(tangentAt(s), 0, -1).normalize(),
          right = new THREE.Vector3(-forward.z, 0, forward.x);
        root.position.set(centerAt(s), heightAt(s) + 0.025, -s).addScaledVector(right, lane);
        root.rotation.y = Math.atan2(-forward.z, forward.x);
        root.updateMatrixWorld(true);
        const camera = new THREE.PerspectiveCamera(48 + p.extraFov, aspect, 0.1, 2000);
        camera.position
          .copy(root.position)
          .addScaledVector(forward, -p.back)
          .addScaledVector(right, p.side);
        camera.position.y += p.height;
        camera.lookAt(
          new THREE.Vector3(
            centerAt(s + p.ahead),
            heightAt(s + p.ahead) + 0.95,
            -s - p.ahead,
          ).addScaledVector(right, p.pan),
        );
        camera.updateMatrixWorld(true);
        const b = new THREE.Box3().setFromObject(root);
        for (const x of [b.min.x, b.max.x])
          for (const y of [b.min.y, b.max.y])
            for (const z of [b.min.z, b.max.z]) {
              const point = new THREE.Vector3(x, y, z).project(camera);
              assert.ok(
                Math.abs(point.x) < 0.98 && Math.abs(point.y) < 0.98,
                `cyclist clipped at ${s}/${aspect}/${lane}: ${point.toArray()}`,
              );
            }
      }
});

test('远景只在指定路段启用，薄雾与夜晚保留能见度层次，云的暂停与跳转稳定', () => {
  const original = { near: 55, far: 220 };
  assert.deepEqual(roadVistaFog(original, 600), original);
  assert.equal(roadVistaWeight(17000), 0);
  const day = roadVistaFog(original, 15520),
    mist = roadVistaFog(original, 15520, { weather: 'mist', wander: true }),
    night = roadVistaFog(original, 15520, { darkness: 1 });
  assert.ok(day.far > 1000 && mist.far < day.far * 0.4 && night.far < day.far * 0.5);
  assert.ok(mist.far > mist.near * 3);
  const cloud = { x: 200, y: 80, z: -16000, phase: 1 };
  assert.deepEqual(cloudVistaPose(cloud, 15), cloudVistaPose(cloud, 15));
  assert.notDeepEqual(cloudVistaPose(cloud, 15), cloudVistaPose(cloud, 40));
  for (const t of [0, 10, 1e5]) {
    const p = cloudVistaPose(cloud, t);
    assert.ok(Math.abs(p.x - cloud.x) <= 28 && Math.abs(p.z - cloud.z) <= 44);
  }
});

test('固定世界远景使用粗细两级资源，离开或跳转释放全部独有材质、纹理和几何', () => {
  registerMeadowPlants();
  const scene = new THREE.Scene(),
    legacyCloud = { material: new THREE.MeshBasicMaterial() },
    vista = createRoadVista(scene, {
      makeTerrain: (i) => terrain(i, { segments: 8 }),
      makeRoad: (i, m) => ribbon(i, 0, 4.3, m, 0.006, { steps: 16, across: 4 }),
      legacyCloud,
    });
  const shader = { uniforms: {}, fragmentShader: '#include <clipping_planes_fragment>' };
  legacyCloud.material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.vistaCloudFade.value, 0);
  assert.equal(legacyCloud.material.transparent, false);
  assert.equal(vista.update({ distance: 600 }, 0).active, false);
  assert.equal(scene.children.length, 0);
  const state = vista.update({ distance: 15520 }, 20);
  assert.equal(state.active, true);
  assert.ok(state.meshes < 20);
  assert.equal(shader.uniforms.vistaCloudFade.value, 1);
  const group = scene.children[0],
    resources = new Set(),
    disposed = new Set();
  let vertices = 0;
  group.traverse((o) => {
    if (o.geometry && !o.isSprite && !o.geometry.userData.sharedVegetation) {
      resources.add(o.geometry);
      vertices += o.geometry.attributes.position.count;
      for (const n of o.geometry.attributes.position.array) assert.ok(Number.isFinite(n));
    }
    if (o.isMesh || o.isSprite) {
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) resources.add(m);
    }
    if (o.isSprite) resources.add(o.material.map);
    if (o.customDepthMaterial) resources.add(o.customDepthMaterial);
  });
  // Vegetation materials and geometry are shared library assets.
  group.traverse((o) => {
    if (o.geometry?.userData.sharedVegetation)
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) resources.delete(m);
  });
  assert.ok(vertices < 40000, 'distant geometry stays coarse');
  const ridge = group.getObjectByName('左岸层叠缓山');
  assert.ok(ridge.geometry.attributes.normal.array.some((n, i) => i % 3 === 1 && n > 0.8));
  const before = group.children.filter((o) => o.isSprite).map((o) => o.position.toArray());
  vista.update({ distance: 15520 }, 20);
  assert.deepEqual(
    group.children.filter((o) => o.isSprite).map((o) => o.position.toArray()),
    before,
  );
  for (const r of resources) r.addEventListener('dispose', () => disposed.add(r));
  vista.update({ distance: 17000 }, 21);
  assert.equal(scene.children.length, 0);
  assert.equal(disposed.size, resources.size);
  assert.equal(
    shader.uniforms.vistaCloudFade.value,
    0,
    'old route cloud appearance is restored outside the reach',
  );
  vista.update({ distance: 15520 }, 21);
  assert.equal(scene.children.length, 1);
  vista.dispose();
  assert.equal(scene.children.length, 0);
});
