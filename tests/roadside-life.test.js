import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  createRoadsideLife,
  roadsidePlan,
  roadsidePose,
  roadsideStartled,
} from '../src/roadside-life.js';
import { centerAt, isDryLand } from '../src/route.js';
import { visibleGroundAt } from '../src/grass-tumble.js';
import { terrain } from '../src/scenery.js';

const state = (distance) => ({ distance, lane: 0, speed: 4.6, started: true, paused: false });
const snapshot = (scene) => {
  const poses = [];
  scene.traverse((object) =>
    poses.push([
      object.name,
      object.visible,
      ...object.position.toArray(),
      ...object.rotation.toArray(),
    ]),
  );
  return poses;
};

test('slow observation keeps animals feeding while a fast approach alarms them, without changing rider controls', () => {
  const site = roadsidePlan()[1];
  const slow = { ...state(site.s - 10), speed: 0.3 },
    fast = { ...slow, speed: 7 };
  assert.equal(roadsideStartled(site, slow), false);
  assert.equal(roadsideStartled(site, fast), true);
  assert.equal(roadsideStartled(site, { ...slow, distance: site.s - 2, lane: -2 }), true);
  const watchScene = new THREE.Scene(),
    passingScene = new THREE.Scene();
  const watching = createRoadsideLife(watchScene),
    passing = createRoadsideLife(passingScene);
  const original = { ...slow };
  watching.update(slow, 0);
  passing.update(fast, 0);
  watching.update(slow, 30);
  passing.update(fast, 30);
  assert.equal(
    watching.stats().pheasants,
    1,
    'stopping to look does not start an invisible countdown',
  );
  assert.equal(passing.stats().pheasants, 0, 'fast approach leads to one escape');
  const target = watching.observationTarget(slow.distance);
  assert.ok(
    target && target.side === site.side && [target.x, target.y, target.z].every(Number.isFinite),
  );
  assert.equal(
    passing.observationTarget(fast.distance),
    null,
    'camera does not chase an alarmed animal',
  );
  assert.equal(
    watching.observationTarget(site.s + 2),
    null,
    'camera does not turn behind the bicycle',
  );
  assert.deepEqual(slow, original, 'wildlife never drives the player');
  watching.dispose();
  passing.dispose();
  assert.equal(watching.observationTarget(slow.distance), null);
});

test('songbirds feed in an irregular cluster with distinct headings rather than an evenly spaced queue', () => {
  for (const site of roadsidePlan().filter((s) => s.kind === 'birds' && s.count === 3)) {
    const poses = [0, 1, 2].map((i) => roadsidePose(site, 20, null, i));
    assert.equal(new Set(poses.map((p) => p.heading.toFixed(2))).size, 3);
    const area =
      (poses[1].s - poses[0].s) * (poses[2].d - poses[0].d) -
      (poses[2].s - poses[0].s) * (poses[1].d - poses[0].d);
    assert.ok(Math.abs(area) > 0.03, 'three birds should not form a straight line');
    for (let i = 0; i < 3; i++)
      for (let j = i + 1; j < 3; j++)
        assert.ok(
          Math.hypot(poses[i].x - poses[j].x, poses[i].z - poses[j].z) > 0.5,
          'resting silhouettes remain separate',
        );
  }
});

test('roadside sites are varied and deterministic, with the requested opening pair and quiet encounter reaches', () => {
  const plan = roadsidePlan();
  assert.deepEqual(roadsidePlan(), plan);
  assert.equal(plan[0].kind, 'birds');
  assert.ok(plan[0].s >= 470 && plan[0].s <= 490);
  assert.equal(plan[1].kind, 'pheasant');
  assert.ok(plan[1].s >= 610 && plan[1].s <= 635);
  assert.equal(new Set(plan.map((site) => site.id)).size, plan.length);
  assert.ok(plan.length > 35 && plan.length < 90);
  assert.ok(plan.some((site) => site.count === 2) && plan.some((site) => site.count === 3));
  assert.ok(plan.some((site) => site.side === -1) && plan.some((site) => site.side === 1));
  assert.ok(plan.filter((site) => site.kind === 'birds' && !site.nightVisible).length > 10);
  for (const site of plan)
    for (const [a, b] of [
      [850, 1250],
      [1280, 1770],
      [3470, 3700],
      [4140, 4460],
      [12750, 13100],
      [16900, 17450],
      [18700, 20480],
    ])
      assert.ok(site.s < a || site.s > b);
  const gaps = plan.slice(2).map((site, index) => site.s - plan[index + 1].s);
  assert.ok(gaps.filter((gap) => gap >= 180 && gap <= 300).length > gaps.length * 0.75);
  assert.ok(
    gaps.some((gap) => gap > 500),
    'existing encounters retain quiet approaches',
  );
  assert.ok(new Set(gaps.map((gap) => Math.round(gap))).size > 20);
});

test('feeding, alert and escape remain on dry land outside the road, without teleporting at the reaction', () => {
  for (const site of roadsidePlan())
    for (let animal = 0; animal < site.count; animal++) {
      const before = roadsidePose(site, 50, null, animal),
        alert = roadsidePose(site, 50, 50, animal);
      for (const key of ['x', 'y', 'z', 'heading', 'peck']) assert.equal(before[key], alert[key]);
      assert.equal(before.stage, 'feeding');
      assert.equal(alert.stage, 'alert');
      let previous = alert;
      for (let time = 50.05; time < 64; time += 0.05) {
        const pose = roadsidePose(site, time, 50, animal);
        assert.ok([pose.x, pose.y, pose.z, pose.heading].every(Number.isFinite));
        assert.ok(site.side * (pose.x - centerAt(pose.s)) >= 4.59);
        assert.ok(pose.y >= visibleGroundAt(pose.x, pose.s));
        assert.ok(isDryLand(pose.x, pose.s));
        assert.ok(Math.hypot(pose.x - previous.x, pose.z - previous.z) < 0.25);
        assert.ok(pose.opacity >= 0 && pose.opacity <= 1);
        previous = pose;
      }
      assert.equal(previous.visible, false);
      assert.equal(previous.opacity, 0);
    }
});

test('feet follow the rendered terrain triangles and static plumage uses a small draw-call budget', () => {
  const terrainMeshes = new Map(),
    ray = new THREE.Raycaster(),
    down = new THREE.Vector3(0, -1, 0);
  for (const site of roadsidePlan())
    for (const age of [0, 1, 2, 4, 8, 11])
      for (let animal = 0; animal < site.count; animal++) {
        const pose = roadsidePose(site, 50 + age, 50, animal);
        if (pose.stage === 'flying') continue;
        const index = Math.floor(pose.s / 64);
        if (!terrainMeshes.has(index)) terrainMeshes.set(index, terrain(index));
        ray.set(new THREE.Vector3(pose.x, pose.y + 10, pose.z), down);
        const hit = ray.intersectObject(terrainMeshes.get(index))[0];
        assert.ok(hit, `missing ground beneath roadside animal at ${site.s}`);
        const clearance = pose.y - hit.point.y;
        assert.ok(
          clearance >= 0.008 && clearance <= 0.05,
          `floating or buried feet at ${site.s}: ${clearance}`,
        );
      }
  for (const mesh of terrainMeshes.values()) mesh.geometry.dispose();
  const scene = new THREE.Scene(),
    life = createRoadsideLife(scene);
  for (const [distance, budget] of [
    [600, 16],
    [460, 30],
  ]) {
    life.update(state(distance), 0);
    let draws = 0;
    scene.traverse((object) => {
      if (object.isMesh) draws++;
    });
    assert.ok(draws > 0 && draws <= budget, `${draws} roadside draw calls exceeded ${budget}`);
  }
  life.dispose();
});

test('actual animal geometry keeps at least 3.8m road clearance while feeding and escaping', () => {
  const scene = new THREE.Scene(),
    life = createRoadsideLife(scene),
    point = new THREE.Vector3();
  // Include the narrowest-offset pheasant and both sides, plus the opening flock.
  const plan = roadsidePlan(),
    samples = [plan[0], plan[1], ...plan.filter((site) => site.kind === 'pheasant').slice(1, 4)];
  for (const site of samples) {
    life.update(state(site.s - 20), 100);
    for (const elapsed of [100, 100.2, 101, 103, 105]) {
      life.update(state(elapsed === 100 ? site.s - 20 : site.s - 14), elapsed);
      scene.updateMatrixWorld(true);
      const group = scene.children.find((object) => object.userData.roadsideSite?.id === site.id);
      assert.ok(group);
      group.traverse((object) => {
        if (!object.isMesh) return;
        const position = object.geometry.attributes.position;
        for (let i = 0; i < position.count; i++) {
          point.fromBufferAttribute(position, i).applyMatrix4(object.matrixWorld);
          assert.ok(
            site.side * (point.x - centerAt(-point.z)) >= 3.8,
            `animal entered road verge at ${site.s}`,
          );
        }
      });
    }
  }
  life.dispose();
});

test('feeding songbirds tuck their wings behind the body and unfold continuously without striking the ground', () => {
  const site = roadsidePlan()[0],
    scene = new THREE.Scene(),
    life = createRoadsideLife(scene);
  const vertex = new THREE.Vector3(),
    local = new THREE.Vector3();
  life.update(state(site.s - 20), 50);
  const wings = [];
  scene.traverse((object) => {
    if (object.name.startsWith('Roadside songbird wing ')) wings.push(object);
  });
  assert.equal(wings.length, 6);
  scene.updateMatrixWorld(true);
  for (const wing of wings) {
    wing.updateMatrix();
    const mesh = wing.children[0],
      positions = mesh.geometry.attributes.position;
    mesh.updateMatrix();
    let minY = Infinity,
      maxY = -Infinity,
      centerZ = 0;
    for (let i = 0; i < positions.count; i++) {
      local.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrix).applyMatrix4(wing.matrix);
      minY = Math.min(minY, local.y);
      maxY = Math.max(maxY, local.y);
      centerZ += local.z;
    }
    assert.ok(minY > 0.14 && maxY < 0.22, 'folded feathers remain beside the body, below the head');
    assert.ok(centerZ / positions.count < -0.1, 'folded feathers point toward the tail');
  }
  life.update(state(site.s - 14), 51);
  let previous = wings.map((wing) => wing.quaternion.clone());
  for (let t = 51; t <= 51 + site.alertDelay + 1.3; t += 0.01) {
    life.update(state(site.s - 14), t);
    scene.updateMatrixWorld(true);
    wings.forEach((wing, index) => {
      assert.ok(
        wing.quaternion.angleTo(previous[index]) < 0.27,
        'wing pose must not snap when taking off',
      );
      previous[index].copy(wing.quaternion);
      const mesh = wing.children[0],
        positions = mesh.geometry.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        vertex.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
        assert.ok(
          vertex.y > visibleGroundAt(vertex.x, -vertex.z) + 0.04,
          'a wing must not sweep through the ground',
        );
      }
    });
  }
  life.dispose();
});

test('pause freezes the scene, lingering does not respawn a departed animal, and night has fewer flocks', () => {
  const scene = new THREE.Scene(),
    life = createRoadsideLife(scene),
    rider = state(600);
  assert.equal(life.update(rider, 20).pheasants, 1);
  rider.distance = 609;
  life.update(rider, 22);
  const frozen = snapshot(scene);
  rider.paused = true;
  life.update(rider, 80);
  assert.deepEqual(snapshot(scene), frozen);
  rider.paused = false;
  life.update(rider, 40);
  assert.equal(life.stats().animals, 0);
  life.update(rider, 200);
  assert.equal(life.stats().animals, 0);
  life.dispose();
  const dayScene = new THREE.Scene(),
    nightScene = new THREE.Scene();
  const day = createRoadsideLife(dayScene),
    night = createRoadsideLife(nightScene);
  assert.equal(day.update(state(460), 0).birds, 3);
  assert.equal(night.update(state(460), 0, { night: 1 }).birds, 0);
  day.dispose();
  night.dispose();
});

test('streaming, map seeks and new laps release owned resources and keep no more than three groups', () => {
  const scene = new THREE.Scene(),
    life = createRoadsideLife(scene);
  let registered = 0,
    released = 0;
  const tracked = new Set();
  const watch = () => {
    for (const group of scene.children)
      for (const resource of [
        ...group.userData.ownedGeometries,
        ...group.userData.ownedMaterials,
      ]) {
        if (tracked.has(resource)) continue;
        tracked.add(resource);
        registered++;
        resource.addEventListener('dispose', () => released++);
      }
  };
  for (let distance = 400; distance < 20000; distance += 60) {
    const result = life.update(state(distance), distance / 4.6);
    watch();
    assert.ok(result.groups <= 3);
    assert.ok(result.animals <= 9);
    assert.equal(scene.children.length, result.groups);
  }
  life.update(state(600), 5000);
  watch();
  assert.equal(life.stats().pheasants, 1, 'map seek prepares a fresh nearby scene');
  life.update(state(609), 5002);
  life.update(state(609), 5030);
  assert.equal(life.stats().animals, 0);
  life.update(state(600), 5031, { lap: 1 });
  watch();
  assert.equal(life.stats().pheasants, 1, 'a new circuit has one fresh sighting');
  life.dispose();
  assert.equal(scene.children.length, 0);
  assert.equal(released, registered, 'every streamed geometry and material is released once');
  assert.equal(life.update(state(600), 6000).groups, 0);
});
