import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { centerAt, groundAt, CHUNK_LENGTH } from '../src/route.js';
import {
  wetlandPlantPlan,
  waterBayPlan,
  wetlandLeafPose,
  addWetlandLife,
  updateWetlandLife,
} from '../src/wetland-life.js';
import {
  wetlandLevelAt,
  WATER_BAY,
  wetlandFlowAt,
  waterBayWeight,
  wetlandWaterMesh,
  updateWetlandWater,
} from '../src/wetland-water.js';
import { registerMeadowPlants } from '../src/vegetation.js';
import { disposeChunk } from '../src/scenery.js';

test('后半程水草扎根于真实浅水，远岸成簇且不逐块重复，原路线不增加植物', () => {
  assert.deepEqual(wetlandPlantPlan(90), []);
  assert.deepEqual(wetlandPlantPlan(300), []);
  let total = 0,
    submerged = 0,
    emerged = 0;
  const counts = [];
  for (let index = 160; index < 296; index++) {
    const plants = wetlandPlantPlan(index);
    assert.deepEqual(plants, wetlandPlantPlan(index));
    counts.push(plants.length);
    total += plants.length;
    assert.ok(plants.length < 70, 'bounded instance count');
    for (const p of plants) {
      assert.ok(p.s >= index * 64 && p.s < (index + 1) * 64);
      assert.ok(Math.abs(p.bed - groundAt(p.x, p.s)) < 1e-9);
      assert.ok(p.depth > 0.09 && p.depth < 1.36);
      if (Math.abs(p.s - WATER_BAY.s) > 17)
        assert.ok(p.x - centerAt(p.s) > 84, 'far shore stays beyond the open centre');
      if (p.emerged) {
        emerged++;
        assert.ok(p.height > p.depth + 0.4);
      } else {
        submerged++;
        assert.ok(p.height < p.depth - 0.05);
      }
    }
  }
  assert.ok(total > 800 && emerged > 300 && submerged > 150);
  assert.ok(new Set(counts).size > 15, 'different cluster densities');
});

test('树荫浅湾只有一处，石头轮廓远离车道，树根与真实地面一致', () => {
  let rocks = 0,
    trees = 0;
  for (let i = 156; i < 298; i++) {
    const plan = waterBayPlan(i);
    assert.deepEqual(plan, waterBayPlan(i));
    rocks += plan.rocks.length;
    trees += plan.trees.length;
    for (const p of plan.rocks) {
      assert.ok(p.x - centerAt(p.s) - p.radius * 1.2 > 10);
      assert.ok(Math.abs(p.s - WATER_BAY.s) < 26);
      assert.equal(p.bed, groundAt(p.x, p.s));
    }
    for (const p of plan.trees) assert.equal(p.pos[1], groundAt(p.pos[0], -p.pos[2]));
  }
  assert.equal(rocks, 32);
  assert.equal(trees, 4);
  assert.equal(waterBayWeight(600), 0);
  assert.equal(waterBayWeight(17000), 0);
  assert.equal(waterBayWeight(WATER_BAY.s), 1);
});

test('漂叶跟随同一缓慢水流，暂停、任意时间跳转与浅滩隐藏都稳定', () => {
  const leaf = { start: 14304, end: 14362, phase: 10, offset: 19, angle: 0.7 };
  const a = wetlandLeafPose(leaf, 20),
    b = wetlandLeafPose(leaf, 21);
  assert.ok(a.s > b.s);
  assert.ok(Math.abs(a.s - b.s - 0.22) < 1e-8);
  assert.deepEqual(wetlandLeafPose(leaf, 20), a);
  const flow = wetlandFlowAt(1);
  assert.deepEqual(flow, { x: 0.035, z: 0.22 });
  for (const time of [0, 20, 234, 1e4]) {
    const p = wetlandLeafPose(leaf, time);
    assert.ok(p.s >= leaf.start && p.s <= leaf.end);
    assert.equal(p.y, wetlandLevelAt(p.s) + 0.025);
    assert.ok(p.opacity >= 0 && p.opacity <= 1);
  }
  assert.equal(
    wetlandLeafPose({ ...leaf, offset: 4 }, 20).visible,
    false,
    'no floating over the dry road shoulder',
  );
});

test('浅湾和水草合批几何有限，离开分块释放独有资源，暂停冻结漂叶和水草时钟', () => {
  registerMeadowPlants();
  for (const index of [
    187,
    Math.floor(WATER_BAY.s / CHUNK_LENGTH),
    Math.floor(WATER_BAY.s / CHUNK_LENGTH) + 1,
  ]) {
    const group = new THREE.Group();
    addWetlandLife(group, index);
    const geometries = new Set(),
      materials = new Set(group.userData.ownedMaterials),
      disposed = new Set();
    let vertices = 0,
      weed;
    group.traverse((o) => {
      if (!o.geometry || o.geometry.userData.sharedVegetation) return;
      geometries.add(o.geometry);
      vertices += o.geometry.attributes.position.count;
      for (const n of o.geometry.attributes.position.array) assert.ok(Number.isFinite(n));
      if (o.isInstancedMesh) weed = o;
    });
    assert.ok(vertices < 9000, 'small merged rock and ribbon geometry budget');
    updateWetlandLife([group], 22);
    const p = group.userData.wetlandLeaf?.root.position.clone();
    updateWetlandLife([group], 22);
    if (p) assert.deepEqual(group.userData.wetlandLeaf.root.position.toArray(), p.toArray());
    if (weed) {
      const shader = { uniforms: {}, vertexShader: '#include <begin_vertex>' };
      weed.material.onBeforeCompile(shader);
      assert.equal(shader.uniforms.wetlandLifeTime.value, 22);
    }
    for (const r of [...geometries, ...materials])
      r.addEventListener('dispose', () => disposed.add(r));
    disposeChunk(group);
    assert.equal(disposed.size, geometries.size + materials.size);
  }
});

test('河床光纹与水面共享时间和昼夜，所有既有后半程水面采用统一水位', () => {
  const stations = [];
  for (const s of [14340, 14344])
    for (const d of [13, 115]) stations.push(centerAt(s) + d, wetlandLevelAt(s), -s);
  const water = wetlandWaterMesh(stations, [], 'Water test'),
    bed = water.children[0];
  const u = water.material.userData.wetlandUniforms;
  assert.equal(bed.material.userData.wetlandUniforms, u);
  updateWetlandWater(48, { darkness: 0 });
  assert.equal(u.wetlandDay.value, 1);
  updateWetlandWater(48, { darkness: 0, sunIntensity: 0.3 });
  assert.ok(u.wetlandDay.value < 0.11, 'overcast light suppresses the direct-sun caustics');
  updateWetlandWater(48, { darkness: 1 });
  assert.equal(u.wetlandDay.value, 0);
  assert.equal(u.wetlandTime.value, 48);
  disposeChunk(water);
});
