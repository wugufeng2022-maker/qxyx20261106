import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createSisterStory, updateSisterStory } from '../src/sister-story.js';
import { createSisterRider, brotherGesture } from '../src/sister-rider.js';
import { createRider } from '../src/rider.js';
import { arrivalCameraPose } from '../src/story-camera.js';
import { BRIDGE } from '../src/route-extension.js';
import {
  centerAt,
  heightAt,
  groundAt,
  tangentAt,
  slopeAt,
  roadRelief,
  CHUNK_LENGTH,
} from '../src/route.js';
import { addBridgeScenery } from '../src/story-scenery.js';
import { terrain, ribbon, disposeChunk } from '../src/scenery.js';

async function bicycle() {
  const data = fs.readFileSync(new URL('../assets/bicycle/meadow-bicycle.glb', import.meta.url));
  return (
    await new GLTFLoader().parseAsync(
      data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
      '',
    )
  ).scene;
}

test('实际妹妹模型从靠近、交接到伴骑位置连续，两侧停车及暂停都不跳位', async () => {
  const source = await bicycle(),
    dt = 0.05;
  for (const lane of [-1.4, 0, 1.4]) {
    const actor = createSisterRider(new THREE.Scene(), source),
      story = createSisterStory();
    const state = { started: true, paused: false, distance: 16976, speed: 0, lane };
    const phases = new Set();
    let time = 0,
      previous;
    for (let frame = 0; frame < 1400; frame++) {
      if (story.phase === 'together') {
        state.speed = 5;
        state.distance += state.speed * dt;
      }
      updateSisterStory(story, state, dt, (time += dt));
      actor.update(story, state, time, dt);
      phases.add(story.phase);
      if (previous)
        assert.ok(
          actor.root.position.distanceTo(previous) < 0.8,
          `${lane}: ${story.phase} frame ${frame}`,
        );
      previous = actor.root.position.clone();
      if (phases.has('together') && frame > 1000) break;
    }
    assert.ok(phases.has('exchange') && phases.has('together'));
    state.paused = true;
    const position = actor.root.position.clone(),
      rotation = actor.root.quaternion.clone();
    updateSisterStory(story, state, 1, time);
    actor.update(story, state, time, 1);
    assert.deepEqual(actor.root.position.toArray(), position.toArray());
    assert.ok(actor.root.quaternion.equals(rotation));
  }
});

test('实际妹妹模型到终点后平滑归位，合照前不瞬移', async () => {
  const actor = createSisterRider(new THREE.Scene(), await bicycle()),
    story = createSisterStory();
  Object.assign(story, { phase: 'together', s: 19997, lane: -1.65, bag: 'basket', bell: 'brass' });
  const state = { started: true, paused: false, distance: 20000, speed: 0, lane: 0 },
    dt = 0.05;
  actor.update(story, state, 0, dt);
  let previous = actor.root.position.clone();
  for (let frame = 0; frame < 240; frame++) {
    updateSisterStory(story, state, dt, frame * dt);
    actor.update(story, state, frame * dt, dt);
    assert.ok(actor.root.position.distanceTo(previous) < 0.6, `arrival frame ${frame}`);
    previous.copy(actor.root.position);
  }
  assert.equal(story.phase, 'photo');
  assert.ok(Math.abs(story.lane - 1.15) < 0.01);
});

test('木桥真实几何：桥面、水面、河床分层，两侧水道贯通且土路不穿桥', () => {
  const material = new THREE.MeshBasicMaterial(),
    down = new THREE.Vector3(0, -1, 0);
  const hit = (mesh, s, d = 0) => {
    mesh.updateMatrixWorld(true);
    return new THREE.Raycaster(
      new THREE.Vector3(centerAt(s) + d, heightAt(s) + 5, -s),
      down,
    ).intersectObject(mesh, true);
  };
  for (const index of [
    Math.floor(BRIDGE.start / CHUNK_LENGTH),
    Math.floor(BRIDGE.end / CHUNK_LENGTH),
  ]) {
    const group = new THREE.Group();
    addBridgeScenery(group, index);
    group.updateMatrixWorld(true);
    const ground = terrain(index),
      roads = [
        ribbon(index, 0, 4.3, material, 0.015),
        ribbon(index, -0.71, 0.46, material, 0.018),
        ribbon(index, 0.71, 0.46, material, 0.018),
      ];
    const a = Math.max(BRIDGE.start + 10, index * CHUNK_LENGTH + 1),
      b = Math.min(BRIDGE.end - 10, (index + 1) * CHUNK_LENGTH - 1);
    // Cast through a board centre, rather than an intentional drainage gap.
    const s = BRIDGE.start + (Math.floor(((a + b) / 2 - BRIDGE.start) / 0.85) + 0.5) * 0.85,
      water = group.getObjectByName('Bridge channel water');
    const deckHits = hit(group, s).filter((h) => h.object.name === 'Bridge plank');
    assert.ok(deckHits.length);
    const waterHeight = hit(water, s)[0].point.y;
    assert.ok(deckHits[0].point.y - waterHeight > 0.8);
    for (const d of [-12, 0, 12]) {
      assert.ok(
        hit(water, s, d)[0].point.y - hit(ground, s, d)[0].point.y > 0.7,
        `water clearance ${index} ${d}`,
      );
      assert.ok(groundAt(centerAt(s) + d, s) < waterHeight - 0.7);
    }
    for (const road of roads) {
      assert.equal(hit(road, s).length, 0);
      road.geometry.dispose();
    }
    const piers = [];
    group.traverse((o) => {
      if (o.name === 'Bridge pier') piers.push(o);
    });
    assert.ok(piers.length > 0 && piers.every((p) => p.castShadow));
    assert.equal(water.receiveShadow, true);
    const outside = index * CHUNK_LENGTH < BRIDGE.start ? BRIDGE.start - 2 : BRIDGE.end + 2;
    const road = ribbon(index, 0, 4.3, material, 0.015);
    assert.ok(hit(road, outside).length);
    road.geometry.dispose();
    ground.geometry.dispose();
    disposeChunk(group);
  }
  material.dispose();
});

test('合照按真实终点姿态取景：靠两边停车、三种镜头与窄竖屏都留有边距', async () => {
  const source = await bicycle(),
    station = 20000,
    x = centerAt(station),
    y = heightAt(station);
  const right = new THREE.Vector3(1, 0, tangentAt(station)).normalize();
  for (const lane of [-1.55, 0, 1.55]) {
    const scene = new THREE.Scene(),
      bike = source.clone(true),
      sister = createSisterRider(scene, bike);
    const vehicle = new THREE.Group();
    scene.add(vehicle);
    vehicle.add(bike);
    const rider = createRider(bike);
    const front = roadRelief(station + 0.52, lane),
      rear = roadRelief(station - 0.52, lane);
    vehicle.position.set(
      x + right.x * lane,
      y + 0.025 + (front + rear) / 2,
      -station + right.z * lane,
    );
    // The final photograph faces the shop, rather than the road-heading pose.
    vehicle.rotation.y = 3.9;
    const story = {
      ...createSisterStory(),
      phase: 'photo',
      time: 11.3,
      s: station,
      lane: 1.15,
      bag: 'basket',
      bell: 'brass',
    };
    const state = { started: true, paused: false, distance: station, speed: 0, lane };
    bike.rotation.set(-0.07, 0, Math.atan(slopeAt(station) + (front - rear) / 1.04));
    rider.update(0, 0, 11.3, 0, 1, 0, 0, 0, brotherGesture(story, 0));
    sister.update(story, state, 11.3, 10);
    const subjects = [vehicle, sister.root];
    scene.updateMatrixWorld(true);
    const points = [];
    for (const root of subjects)
      root.traverseVisible((o) => {
        if (!o.isMesh) return;
        o.geometry.computeBoundingBox();
        const { min, max } = o.geometry.boundingBox;
        for (const px of [min.x, max.x])
          for (const py of [min.y, max.y])
            for (const pz of [min.z, max.z])
              points.push(new THREE.Vector3(px, py, pz).applyMatrix4(o.matrixWorld));
      });
    for (const aspect of [16 / 9, 390 / 659, 0.56, 0.46])
      for (const fov of [48, 58]) {
        const camera = new THREE.PerspectiveCamera(fov, aspect, 0.1, 1100),
          shot = arrivalCameraPose(x, y, station, aspect, { fov, subjects, refreshBounds: true });
        camera.position.copy(shot.position);
        camera.lookAt(shot.target);
        camera.updateMatrixWorld(true);
        for (const p of points) {
          const screen = p.clone().project(camera);
          assert.ok(
            Math.abs(screen.x) <= 0.901 &&
              Math.abs(screen.y) <= 0.901 &&
              screen.z > 0 &&
              screen.z < 1,
            `lane ${lane}, aspect ${aspect}, lens ${fov}: ${screen.toArray()}`,
          );
        }
        const distance = shot.position.distanceTo(shot.target);
        assert.ok(distance < 14, 'portrait must remain a photograph, not a distant landscape');
        if (aspect > 1)
          assert.ok(distance < 6.4, 'keep the established close landscape composition');
        if (aspect < 0.6 && lane === -1.55)
          assert.ok(
            points.some((p) => Math.abs(p.clone().project(camera).x) > 0.85),
            'fit the frame rather than retreating too far',
          );
      }
    const before = arrivalCameraPose(x, y, station, 0.56, { subjects });
    for (const root of subjects) root.visible = false;
    const eating = arrivalCameraPose(x, y, station, 0.56, { subjects });
    assert.deepEqual(
      eating.position.toArray(),
      before.position.toArray(),
      'temporary eating visibility must not move the camera',
    );
    assert.deepEqual(eating.target.toArray(), before.target.toArray());
  }
});

test('合照快门刷新变形手臂的边界，隐藏道具不扩大取景', () => {
  const root = new THREE.Group(),
    geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 0, 2, 0], 3).setUsage(
      THREE.DynamicDrawUsage,
    ),
  );
  root.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()));
  const hidden = new THREE.Mesh(
    new THREE.BoxGeometry(100, 100, 100),
    new THREE.MeshBasicMaterial(),
  );
  hidden.visible = false;
  root.add(hidden);
  const options = { fov: 58, subjects: [root] },
    initial = arrivalCameraPose(0, 0, 0, 0.46, options);
  geometry.attributes.position.setX(1, 4);
  geometry.attributes.position.needsUpdate = true;
  const cached = arrivalCameraPose(0, 0, 0, 0.46, options);
  assert.deepEqual(
    cached.position.toArray(),
    initial.position.toArray(),
    'ordinary frames reuse geometry bounds',
  );
  const refreshed = arrivalCameraPose(0, 0, 0, 0.46, { ...options, refreshBounds: true });
  const camera = new THREE.PerspectiveCamera(58, 0.46, 0.1, 1100);
  camera.position.copy(refreshed.position);
  camera.lookAt(refreshed.target);
  camera.updateMatrixWorld(true);
  const edge = new THREE.Vector3(4, 0, 0).project(camera);
  assert.ok(Math.abs(edge.x) <= 0.901 && Math.abs(edge.y) <= 0.901);
  assert.ok(
    refreshed.position.distanceTo(refreshed.target) < 15,
    'hidden prop must not dominate bounds',
  );
  for (const vector of [refreshed.position, refreshed.target])
    assert.ok(vector.toArray().every(Number.isFinite));
  geometry.dispose();
  hidden.geometry.dispose();
});
