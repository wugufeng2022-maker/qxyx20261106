import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createRider } from '../src/rider.js';
import { createSisterRider } from '../src/sister-rider.js';
import { createSisterStory } from '../src/sister-story.js';
import { SCHOOL, townEdgePlan, addTownEdgeScenery, townEdgeWeight } from '../src/town-edge.js';
import { disposeChunk } from '../src/scenery.js';
import { registerMeadowPlants } from '../src/vegetation.js';

test('妹妹去掉生日帽，双辫与小号单车保持完整骨架，稳骑动作和暂停可用', async () => {
  const data = fs.readFileSync(new URL('../assets/bicycle/meadow-bicycle.glb', import.meta.url));
  const source = (
    await new GLTFLoader().parseAsync(
      data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
      '',
    )
  ).scene;
  const actor = createSisterRider(new THREE.Scene(), source),
    brotherBike = source.clone(true),
    brother = createRider(brotherBike);
  const story = {
      ...createSisterStory(),
      phase: 'together',
      s: 17820,
      lane: -1.45,
      speed: 5,
      bag: 'basket',
    },
    state = { started: true, paused: false, distance: 17820, lane: 0, speed: 5 };
  assert.equal(actor.bike.scale.x / source.scale.x, 0.9);
  assert.ok(
    actor.bike.getObjectByName('妹妹的麻花辫 -1') && actor.bike.getObjectByName('妹妹的麻花辫 1'),
  );
  assert.equal(actor.bike.getObjectByName('Tied low ponytail'), undefined);
  assert.equal(actor.crown, undefined);
  actor.root.traverse((object) => assert.doesNotMatch(object.name, /生日|花冠|纸花点/));
  brother.update(0);
  actor.update(story, state, 0, 0.016);
  assert.ok(actor.root.rotation.y > 1, 'initial map departure faces along the road immediately');
  const headY =
    actor.bike.getObjectByName('Young face and short hair').getWorldPosition(new THREE.Vector3())
      .y - actor.root.position.y;
  assert.ok(
    headY <
      brotherBike.getObjectByName('Young face and short hair').getWorldPosition(new THREE.Vector3())
        .y *
        0.96,
  );
  for (let frame = 0; frame < 180; frame++) {
    actor.update(story, state, frame / 30, 1 / 30);
    assert.ok(Math.abs(actor.bike.rotation.x) < 0.011, 'calm bicycle roll');
    actor.bike.traverse((object) => {
      if (!object.geometry) return;
      for (const n of object.geometry.attributes.position.array) assert.ok(Number.isFinite(n));
    });
  }
  const before = actor.root.position.clone();
  state.paused = true;
  actor.update(story, state, 179 / 30, 1);
  assert.deepEqual(actor.root.position.toArray(), before.toArray());
});

test('河畔中学只出现一次，小镇树群有固定位置且远离骑行空间', () => {
  let schools = 0,
    houses = 0,
    trees = 0;
  for (let i = 250; i < 315; i++) {
    const plan = townEdgePlan(i);
    assert.deepEqual(plan, townEdgePlan(i));
    schools += Number(plan.school);
    houses += plan.houses.length;
    trees += plan.trees.length;
    for (const house of plan.houses) assert.ok(Math.abs(house.offset) - house.width / 2 > 40);
    for (const tree of plan.trees) assert.ok(Math.abs(tree.offset) > 18 && tree.height >= 5.5);
  }
  assert.equal(schools, 1);
  assert.ok(houses > 40 && trees > 150);
  assert.equal(townEdgeWeight(10000), 0);
  assert.equal(townEdgeWeight(0), 0);
  assert.equal(townEdgeWeight(17820), 1);
});

test('学校与小镇真实几何可合批构建、屋顶朝外，分块释放全部独有资源', () => {
  registerMeadowPlants();
  for (const index of [Math.floor(SCHOOL.s / 64), 280, 296, 312]) {
    const chunk = new THREE.Group();
    addTownEdgeScenery(chunk, index);
    chunk.updateMatrixWorld(true);
    const geometrySet = new Set(),
      materials = new Set(chunk.userData.ownedMaterials),
      disposed = new Set();
    let meshes = 0,
      roof;
    chunk.traverse((object) => {
      if (!object.isMesh) return;
      assert.ok(object.geometry);
      if (object.geometry.userData.sharedVegetation) return;
      meshes++;
      geometrySet.add(object.geometry);
      if (object.name.endsWith('roof')) roof = object;
      for (const p of object.geometry.attributes.position.array) assert.ok(Number.isFinite(p));
    });
    assert.ok(meshes > 0 && meshes <= 7, 'architecture batched by material');
    assert.ok(
      roof.geometry.attributes.normal.array.some((n, i) => i % 3 === 1 && n > 0.1),
      'roof has upward facing surfaces',
    );
    for (const resource of [...geometrySet, ...materials])
      resource.addEventListener('dispose', () => disposed.add(resource));
    disposeChunk(chunk);
    assert.equal(disposed.size, geometrySet.size + materials.size);
  }
});
