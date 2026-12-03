import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  addCreekLife,
  updateCreekLife,
  creekStones,
  fishPose,
  leafPose,
} from '../src/creek-life.js';
import { centerAt, extendedWaterAt, groundAt } from '../src/route.js';
import { disposeChunk } from '../src/scenery.js';

function reach(index) {
  const group = new THREE.Group();
  addCreekLife(group, index);
  return group;
}

test('fish stay below the surface, leaves stay afloat, and the per-chunk population is bounded', () => {
  let fishSeen = 0,
    leavesSeen = 0,
    emptyReaches = 0;
  for (let index = 81; index <= 101; index++) {
    const group = reach(index),
      life = group.userData.creekLife;
    if (!life) continue;
    assert.ok(life.fish.length <= 2 && life.leaves.length <= 2);
    for (const mesh of group.children.filter((o) => o.isInstancedMesh)) {
      assert.ok(mesh.count <= 160);
      const matrix = new THREE.Matrix4(),
        position = new THREE.Vector3(),
        scale = new THREE.Vector3(),
        rotation = new THREE.Quaternion();
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        matrix.decompose(position, rotation, scale);
        assert.ok(position.y + scale.y < extendedWaterAt(-position.z).level - 0.07);
      }
    }
    if (!life.fish.length) emptyReaches++;
    for (let time = 0; time < 160; time += 0.5) {
      updateCreekLife([group], time);
      for (const fish of life.fish) {
        if (!fish.root.visible) continue;
        fishSeen++;
        const { x, y, z } = fish.root.position,
          s = -z,
          w = extendedWaterAt(s);
        assert.ok(s >= index * 64 && s < (index + 1) * 64);
        assert.ok(y < w.level - 0.09 && y > groundAt(x, s) + 0.08);
        assert.ok(Number.isFinite(fish.root.rotation.y));
      }
      for (const leaf of life.leaves) {
        if (!leaf.root.visible) continue;
        leavesSeen++;
        const { x, y, z } = leaf.root.position,
          w = extendedWaterAt(-z);
        assert.ok(y > w.level + 0.01 && y < w.level + 0.04);
        assert.ok(
          x > centerAt(-z) + w.offset - w.halfWidth && x < centerAt(-z) + w.offset + w.halfWidth,
        );
        assert.ok(leaf.mat.opacity >= 0 && leaf.mat.opacity <= 1);
      }
    }
    disposeChunk(group);
  }
  assert.ok(fishSeen > 0 && leavesSeen > 0 && emptyReaches > 0);
});

test('pausing and recreating a streamed reach preserve the same positions and sighting times', () => {
  const a = reach(86),
    b = reach(86);
  updateCreekLife([a], 82.75);
  updateCreekLife([b], 82.75);
  const pose = (g) =>
    g.userData.creekLife.fish.map((f) => [
      f.root.visible,
      ...f.root.position.toArray(),
      f.tail.rotation.y,
    ]);
  assert.deepEqual(pose(a), pose(b));
  const frozen = pose(a);
  updateCreekLife([a], 82.75);
  assert.deepEqual(pose(a), frozen);
  const h = a.userData.creekLife.fish[0].habitat;
  assert.equal(fishPose(h, h.duration + 1 - h.phase).visible, false);
  disposeChunk(a);
  disposeChunk(b);
});

test('stone sites match across chunk boundaries and have irregular spacing', () => {
  const whole = creekStones(5248, 6144);
  const streamed = Array.from({ length: 14 }, (_, i) =>
    creekStones(5248 + i * 64, 5248 + (i + 1) * 64),
  ).flat();
  assert.deepEqual(streamed, whole);
  assert.equal(new Set(whole.map((r) => r.s)).size, whole.length);
  assert.ok(new Set(whole.slice(1).map((r, i) => Math.round((r.s - whole[i].s) * 100))).size > 5);
});

test('drift wraps out of sight and chunk removal disposes every owned fish and leaf material', () => {
  const group = reach(88),
    life = group.userData.creekLife;
  const leaf = life.leaves[0],
    wrap = (leaf.end - leaf.start - leaf.phase) / leaf.speed;
  assert.ok(leafPose(leaf, wrap - 0.001).opacity < 0.001);
  assert.ok(leafPose(leaf, wrap + 0.001).opacity < 0.001);
  let disposed = 0;
  for (const material of group.userData.ownedMaterials)
    material.addEventListener('dispose', () => disposed++);
  disposeChunk(group);
  assert.equal(disposed, group.userData.ownedMaterials.length);
});
