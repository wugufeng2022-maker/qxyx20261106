import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { centerAt, groundAt, heightAt } from '../src/route.js';
import { wetlandWaterMesh, updateWetlandWater } from '../src/wetland-water.js';
import { storyPlanting, riverFieldPlanting, habitatNoise } from '../src/habitat-planting.js';
import { disposeChunk } from '../src/scenery.js';

function waterAt(a, b) {
  const p = [];
  for (const s of [a, b]) for (const d of [-36, 13]) p.push(centerAt(s) + d, heightAt(s) - 0.9, -s);
  return wetlandWaterMesh(p, [0, 1, 2, 1, 3, 2], 'Test bridge water');
}
test('木桥水面采样真实河心深度，水位与分块接缝连续，河床保持在水下', () => {
  const a = waterAt(12988, 13000),
    b = waterAt(13000, 13012),
    geometry = a.geometry,
    depth = geometry.attributes.waterDepth.array;
  assert.ok(geometry.attributes.position.count > 16, 'cross-section samples the channel interior');
  assert.ok(
    Math.max(...depth) > 1.2 && Math.max(...depth) - Math.min(...depth) > 0.3,
    'river centre differs from its shallow margins',
  );
  const seam = (mesh) => {
    const p = mesh.geometry.attributes.position,
      result = [];
    for (let i = 0; i < p.count; i++)
      if (p.getZ(i) === -13000)
        result.push([p.getX(i), p.getY(i), mesh.geometry.attributes.waterDepth.getX(i)]);
    return result;
  };
  assert.deepEqual(seam(a), seam(b));
  const p = geometry.attributes.position,
    bed = a.children[0].geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    assert.ok(Math.abs(bed.getY(i) - groundAt(p.getX(i), -p.getZ(i)) - 0.018) < 0.00001);
    if (depth[i] > 0.04) assert.ok(bed.getY(i) < p.getY(i));
  }
  assert.equal(a.receiveShadow, true);
  assert.equal(a.material.isMeshPhysicalMaterial, true);
  assert.equal(a.material.ior, 1.333);
  const resources = [a.geometry, a.children[0].geometry, b.geometry, b.children[0].geometry],
    disposed = new Set();
  for (const resource of resources)
    resource.addEventListener('dispose', () => disposed.add(resource));
  disposeChunk(a);
  disposeChunk(b);
  assert.equal(disposed.size, 4);
});

test('清水颜色随昼夜变化，重复暂停时间不推进波纹，新分块共享同一水面时间', () => {
  const water = waterAt(12988, 13000),
    u = water.material.userData.wetlandUniforms;
  updateWetlandWater(12, { darkness: 0 });
  const day = u.wetlandDeep.value.clone();
  assert.ok(day.b > day.g && day.g > day.r, 'clear blue daylight');
  const brightness = (c) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
  updateWetlandWater(12, { darkness: 1 });
  assert.equal(u.wetlandTime.value, 12);
  assert.ok(brightness(u.wetlandDeep.value) < brightness(day) * 0.4);
  updateWetlandWater(12, { darkness: 0 });
  assert.ok(u.wetlandDeep.value.equals(day));
  const fresh = waterAt(13000, 13012);
  assert.equal(fresh.material.userData.wetlandUniforms.wetlandTime.value, 12);
  disposeChunk(water);
  disposeChunk(fresh);
});

test('桥后植物是稳定且有空隙的多种群落，成熟树幼树与田间新苗都有差别', () => {
  const heights = [],
    occupied = [],
    species = [0, 0, 0],
    flowerKinds = [0, 0, 0];
  let young = 0,
    fieldCount = 0;
  for (let index = 204; index < 245; index++) {
    const plan = storyPlanting(index);
    assert.deepEqual(plan, storyPlanting(index));
    assert.ok(plan.grass[0].length + plan.grass[1].length < 1050);
    for (const [kind, points] of plan.trees.entries()) {
      species[kind] += points.length;
      for (const point of points) {
        heights.push(point.scale[1]);
        assert.ok(Math.abs(point.pos[0] - centerAt(-point.pos[2])) > 7);
      }
    }
    for (const [kind, points] of plan.flowers.entries()) flowerKinds[kind] += points.length;
    occupied.push(plan.grass[0].length + plan.grass[1].length);
    for (const points of [...plan.grass, ...plan.flowers, ...plan.reeds])
      for (const point of points) {
        assert.ok(Math.abs(point.pos[0] - centerAt(-point.pos[2])) > 3.1);
        assert.ok(Math.abs(point.pos[1] - groundAt(point.pos[0], -point.pos[2])) < 1e-8);
      }
    const field = riverFieldPlanting(index);
    assert.deepEqual(field, riverFieldPlanting(index));
    young += field.young.length;
    fieldCount += field.near.length + field.far.length;
  }
  assert.ok(species.every((n) => n > 3) && flowerKinds.every((n) => n > 5));
  assert.ok(
    Math.min(...heights) < 3 && Math.max(...heights) > 6,
    'juvenile and mature silhouettes',
  );
  assert.ok(Math.max(...occupied) - Math.min(...occupied) > 100, 'groups and open intervals');
  assert.ok(young > 30 && fieldCount > 100);
  assert.ok(
    Math.abs(habitatNoise(5, 7) - habitatNoise(5.00001, 7.00001)) < 0.001,
    'continuous vegetation patches',
  );
  assert.equal(
    storyPlanting(280, { town: true }).trees.flat().length,
    0,
    'preserve the town scenery',
  );
});
