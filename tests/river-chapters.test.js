import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  RIVER_CHAPTERS,
  riverChapterAt,
  riverBendOffset,
  riverBendSlope,
  riverBayCamera,
} from '../src/river-chapters.js';
import {
  centerAt,
  tangentAt,
  heightAt,
  groundAt,
  roadHalfWidthAt,
  updateRide,
} from '../src/route.js';
import { ribbon, disposeChunk } from '../src/scenery.js';
import { registerMeadowPlants } from '../src/vegetation.js';
import { createRider } from '../src/rider.js';
import { wetlandLevelAt } from '../src/wetland-water.js';
import {
  RIVER_BOAT,
  riverChapterPlan,
  addRiverChapterScenery,
  updateRiverChapterScenery,
} from '../src/river-chapter-scenery.js';

test('16–18公里有五段稳定风景，真实路宽变化而相遇和伴骑保留宽路', () => {
  const stations = [16420, 16760, 17044, 17520, 17880];
  assert.deepEqual(
    stations.map((s) => riverChapterAt(s).id),
    RIVER_CHAPTERS.map((c) => c.id),
  );
  assert.ok(Math.abs(roadHalfWidthAt(16420) * 2 - 3.1) < 1e-10);
  assert.ok(Math.abs(roadHalfWidthAt(16760) * 2 - 4.6) < 1e-10);
  for (let s = 16930; s <= 20000; s += 5) assert.equal(roadHalfWidthAt(s), 2.15);
  for (const s of [0, 9999, 14000, 18200, 20000]) assert.equal(riverChapterAt(s).weight, 0);
  const mesh = ribbon(Math.floor(16420 / 64), 0, 4.3, new THREE.MeshStandardMaterial(), 0.015);
  const p = mesh.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const s = -p.getZ(i),
      d = Math.abs(p.getX(i) - centerAt(s));
    assert.ok(d <= roadHalfWidthAt(s) + 0.00002);
  }
  const shader = {
    uniforms: {},
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader,
  };
  mesh.material.onBeforeCompile(shader);
  assert.match(shader.vertexShader, /chapterUV=uv/);
  assert.match(shader.fragmentShader, /riverPalette4/);
  disposeChunk(mesh);
});

test('缓弯位置、切线和边界连续，窄路转向平滑回收且保留足够车身余量', () => {
  for (const s of [16200, 16720]) {
    assert.equal(riverBendOffset(s), 0);
    assert.equal(riverBendSlope(s), 0);
    assert.ok(Math.abs(centerAt(s - 0.001) - centerAt(s + 0.001)) < 0.002);
    assert.ok(Math.abs(tangentAt(s - 0.001) - tangentAt(s + 0.001)) < 0.00001);
  }
  for (let s = 16180; s <= 16730; s += 1) {
    assert.ok(Math.abs(riverBendSlope(s)) < 0.12);
    const numerical = (centerAt(s + 0.01) - centerAt(s - 0.01)) / 0.02;
    assert.ok(Math.abs(numerical - tangentAt(s)) < 1e-7);
  }
  const state = {
    started: true,
    paused: false,
    auto: true,
    speed: 5,
    distance: 16170,
    lane: 1.55,
    turn: 0,
    routeLength: 20000,
    rideMode: 'leisure',
  };
  let seenNarrow = false;
  for (let i = 0; i < 7500; i++) {
    const oldLane = state.lane;
    updateRide(state, new Set(['d']), 1 / 60);
    assert.ok(Math.abs(state.lane - oldLane) <= 1.8 / 60 + 1e-10, 'no lateral snap');
    assert.ok(
      state.lane + 0.47 < roadHalfWidthAt(state.distance) + 0.002,
      'bicycle stays on the narrow path',
    );
    if (state.distance > 16300 && state.distance < 16500) {
      seenNarrow = true;
      assert.ok(state.lane < 0.951);
    }
  }
  assert.ok(seenNarrow);
});

test('树林、菜圃、石墙分布不同，真实几何让出骑行空间，全部独有资源随块释放', () => {
  registerMeadowPlants();
  let trees = 0,
    pines = 0;
  const shapes = new Set();
  for (let index = 252; index <= 283; index++) {
    const plan = riverChapterPlan(index);
    assert.deepEqual(plan, riverChapterPlan(index));
    trees += plan.trees.length;
    pines += plan.pines.length;
    for (const p of [...plan.trees, ...plan.shrubs]) {
      assert.equal(p.pos[1], groundAt(p.pos[0], -p.pos[2]));
      assert.ok(Math.abs(p.pos[0] - centerAt(-p.pos[2])) >= 7);
      shapes.add(p.scale[1].toFixed(2));
    }
    const chunk = new THREE.Group();
    addRiverChapterScenery(chunk, index);
    updateRiverChapterScenery([chunk], 0);
    chunk.updateMatrixWorld(true);
    if (index === 265) {
      const s = 17004,
        x = centerAt(s) - 7.6,
        ray = new THREE.Raycaster(
          new THREE.Vector3(x, heightAt(s) + 2.5, -s),
          new THREE.Vector3(0, -1, 0),
          0,
          2.9,
        );
      assert.equal(
        ray.intersectObject(chunk, true).length,
        0,
        'school footpath crosses an opening in the wall',
      );
    }
    const resources = new Set(),
      disposed = new Set();
    let vertices = 0,
      draws = 0;
    const v = new THREE.Vector3();
    chunk.traverse((o) => {
      if (o.customDepthMaterial) resources.add(o.customDepthMaterial);
      if (!o.isMesh || o.geometry.userData.sharedVegetation) return;
      draws++;
      resources.add(o.geometry);
      vertices += o.geometry.attributes.position.count;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
        assert.ok([v.x, v.y, v.z].every(Number.isFinite));
        const s = -v.z;
        if (v.y < heightAt(s) + 2.4)
          assert.ok(
            Math.abs(v.x - centerAt(s)) > 5.5,
            'low hard scenery leaves companion shoulders clear',
          );
      }
    });
    assert.ok(
      draws <= 9 && vertices < 22000,
      `bounded chunk budget ${index}: ${draws}/${vertices}`,
    );
    for (const r of resources) r.addEventListener('dispose', () => disposed.add(r));
    disposeChunk(chunk);
    assert.equal(resources.size, disposed.size);
  }
  assert.ok(trees > 45 && pines > 35 && shapes.size > 35);
});

test('小舟在真实近岸水中，靠岸变形避开道路，暂停与重新定位不积累动画误差', () => {
  registerMeadowPlants();
  const chunk = new THREE.Group();
  addRiverChapterScenery(chunk, Math.floor(RIVER_BOAT.s / 64));
  const group = chunk.getObjectByName('河畔五段风景'),
    boat = group.userData.riverBoat;
  for (const ds of [-3, 0, 3])
    for (const d of [-1, 0, 1])
      assert.ok(
        wetlandLevelAt(RIVER_BOAT.s + ds) -
          groundAt(centerAt(RIVER_BOAT.s) + RIVER_BOAT.d + d, RIVER_BOAT.s + ds) >
          0.45,
      );
  for (let s = 16630; s < 16940; s += 5)
    for (const lane of [-3, -2, 0, 2, 3])
      assert.equal(groundAt(centerAt(s) + lane, s), heightAt(s));
  updateRiverChapterScenery([chunk], 28);
  const first = { y: boat.position.y, roll: boat.rotation.z };
  updateRiverChapterScenery([chunk], 28);
  assert.deepEqual({ y: boat.position.y, roll: boat.rotation.z }, first);
  updateRiverChapterScenery([chunk], 400);
  updateRiverChapterScenery([chunk], 28);
  assert.deepEqual({ y: boat.position.y, roll: boat.rotation.z }, first);
  assert.ok(Math.abs(first.y - wetlandLevelAt(RIVER_BOAT.s)) < 0.1);
  disposeChunk(chunk);
});

test('河湾运镜连续，横竖屏实际骑手和小舟均处于画面内', async () => {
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
  let previous = 0;
  for (let s = 16689; s < 16862; s++) {
    const p = riverBayCamera(s);
    assert.ok(Math.abs(p.weight - previous) < 0.028);
    previous = p.weight;
  }
  for (const aspect of [16 / 9, 390 / 844])
    for (const lane of [-1.55, 0, 1.55]) {
      const s = 16760,
        p = riverBayCamera(s, aspect),
        forward = new THREE.Vector3(tangentAt(s), 0, -1).normalize(),
        right = new THREE.Vector3(-forward.z, 0, forward.x);
      root.position.set(centerAt(s), heightAt(s) + 0.025, -s).addScaledVector(right, lane);
      root.rotation.y = Math.atan2(-forward.z, forward.x);
      root.updateMatrixWorld(true);
      const camera = new THREE.PerspectiveCamera(48, aspect, 0.1, 2000);
      camera.position
        .copy(root.position)
        .addScaledVector(forward, -p.back)
        .addScaledVector(right, p.side);
      camera.position.y += p.height;
      const look = root.position
        .clone()
        .addScaledVector(forward, p.ahead)
        .addScaledVector(right, p.pan);
      look.y += 0.3;
      camera.lookAt(look);
      camera.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(root);
      for (const x of [b.min.x, b.max.x])
        for (const y of [b.min.y, b.max.y])
          for (const z of [b.min.z, b.max.z]) {
            const point = new THREE.Vector3(x, y, z).project(camera);
            assert.ok(
              Math.abs(point.x) < 0.98 && Math.abs(point.y) < 0.98,
              `rider clipped ${aspect}/${lane}: ${point.toArray()}`,
            );
          }
      const boatPoint = new THREE.Vector3(
        centerAt(RIVER_BOAT.s) + RIVER_BOAT.d,
        wetlandLevelAt(RIVER_BOAT.s),
        -RIVER_BOAT.s,
      ).project(camera);
      assert.ok(
        Math.abs(boatPoint.x) < 0.93 && Math.abs(boatPoint.y) < 0.9,
        `boat invisible ${aspect}/${lane}: ${boatPoint.toArray()}`,
      );
    }
});
