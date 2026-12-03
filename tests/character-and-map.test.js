import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createSisterRider, brotherGesture } from '../src/sister-rider.js';
import { createRider } from '../src/rider.js';
import { createSisterStory } from '../src/sister-story.js';
import { ITINERARY, MAP_POINTS, mapPoint, clampDistance, regionAt } from '../src/itinerary.js';
async function bicycle() {
  const b = fs.readFileSync(new URL('../assets/bicycle/meadow-bicycle.glb', import.meta.url));
  return (
    await new Promise((resolve, reject) =>
      new GLTFLoader().parse(
        b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
        '',
        resolve,
        reject,
      ),
    )
  ).scene;
}
test('实际自行车资源：妹妹的汽水、袋子和铃固定在车上，原车材质不被改色', async () => {
  const source = await bicycle(),
    before = source.getObjectByName('Steering__Honey_wicker').quaternion.clone();
  const sister = createSisterRider(new THREE.Scene(), source);
  sister.root.updateMatrixWorld(true);
  const basket = sister.bike
    .getObjectByName('Steering__Honey_wicker')
    .getWorldPosition(new THREE.Vector3());
  const bottle = sister.bike.getObjectByName('冰汽水').getWorldPosition(new THREE.Vector3());
  assert.ok(basket.distanceTo(bottle) < 0.35);
  assert.ok(bottle.y < 1.2);
  assert.ok(
    sister.bike.getObjectByName('旧铃与黄铜新铃').getWorldPosition(new THREE.Vector3()).y < 1.25,
  );
  assert.ok(source.getObjectByName('Steering__Honey_wicker').quaternion.equals(before));
  assert.notEqual(
    source.getObjectByName('Steering__Honey_wicker').material,
    sister.bike.getObjectByName('Steering__Honey_wicker').material,
  );
});
test('复用动作骨架：护包、蹲下、发呆、摇车、扶车不会生成无效顶点；背包可跨视角关闭', async () => {
  const bike = await bicycle(),
    rig = createRider(bike);
  for (const gesture of [
    { guard: 1 },
    { crouch: 1 },
    { gaze: 1 },
    { stand: 1 },
    { steady: 1, protectBag: 1 },
  ]) {
    rig.update(
      0.5,
      0,
      1,
      gesture.stand ? 3 : 0,
      gesture.crouch || gesture.steady ? 1 : 0,
      0,
      0,
      0,
      gesture,
    );
    rig.root.traverse((o) => {
      if (o.geometry?.attributes.position)
        assert.ok([...o.geometry.attributes.position.array].every(Number.isFinite), o.name);
    });
  }
  rig.setBackpack(false);
  rig.setFirstPerson(true);
  rig.setFirstPerson(false);
  assert.equal(bike.getObjectByName('Simple daypack').visible, false);
  assert.ok(bike.getObjectsByProperty('name', 'Shoulder strap').every((x) => !x.visible));
  const story = createSisterStory();
  Object.assign(story, { phase: 'exchange', time: 5.5 });
  assert.ok(brotherGesture(story, 0).crouch > 0.9);
});
test('20公里地图保留旧路段并覆盖新事件，终点坐标不越界', () => {
  assert.equal(ITINERARY[13].end, 10000);
  assert.equal(ITINERARY.at(-1).end, 20000);
  assert.equal(MAP_POINTS.length, ITINERARY.length + 1);
  assert.equal(clampDistance(20500), 20000);
  assert.equal(regionAt(20000).name, '小镇面馆');
  assert.deepEqual(mapPoint(20000), MAP_POINTS.at(-1));
  for (let s = 0; s <= 20000; s += 23) {
    const p = mapPoint(s);
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
  }
});
