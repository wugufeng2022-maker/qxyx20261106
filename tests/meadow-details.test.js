import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { addMeadowDetails } from '../src/meadow-details.js';
import { centerAt, CHUNK_LENGTH, isDryLand } from '../src/route.js';
import { visibleGroundAt } from '../src/grass-tumble.js';
import { disposeChunk } from '../src/scenery.js';
import { regionalPlants } from '../src/regional-scenery.js';
import { scenicPlants } from '../src/scenic-rhythm.js';

test('草坡小景按绝对站点仅生成一次，三种组合错开且每块只增加三次绘制', () => {
  const sites = [];
  for (let index = 0; index <= 12; index++) {
    const group = new THREE.Group();
    addMeadowDetails(group, index);
    if (!group.userData.meadowDetails) {
      assert.equal(group.children.length, 0);
      continue;
    }
    assert.equal(group.children.length, 3);
    assert.equal(group.userData.ownedMaterials.length, 3);
    const before = group.children.slice();
    addMeadowDetails(group, index);
    assert.deepEqual(group.children, before);
    for (const site of group.userData.meadowDetails.sites) {
      assert.equal(Math.floor(site.at / CHUNK_LENGTH), index);
      sites.push(site);
    }
    disposeChunk(group);
  }
  assert.deepEqual(
    sites.map((site) => site.kind),
    ['stump', 'log', 'posts'],
  );
  assert.equal(new Set(sites.map((site) => site.at)).size, 3);
});

test('小景真实几何保持草地净空，木件和花茎落地，资源随分块释放', () => {
  const point = new THREE.Vector3(),
    matrix = new THREE.Matrix4(),
    up = new THREE.Vector3(0, 1, 0),
    down = new THREE.Vector3(0, -1, 0);
  const trees = [];
  for (let index = 8; index <= 11; index++)
    trees.push(...regionalPlants(index).trees, ...scenicPlants(index).trees);
  for (const index of [9, 10]) {
    const group = new THREE.Group();
    addMeadowDetails(group, index);
    group.updateMatrixWorld(true);
    for (const mesh of group.children) {
      const positions = mesh.geometry.attributes.position;
      for (let instance = 0; instance < (mesh.isInstancedMesh ? mesh.count : 1); instance++) {
        if (mesh.isInstancedMesh) mesh.getMatrixAt(instance, matrix);
        else matrix.identity();
        for (let i = 0; i < positions.count; i++) {
          point.fromBufferAttribute(positions, i).applyMatrix4(matrix);
          assert.ok(point.toArray().every(Number.isFinite));
          assert.ok(
            Math.abs(point.x - centerAt(-point.z)) > 5.5,
            'all timber and petals stay outside the rest strip',
          );
          assert.ok(isDryLand(point.x, -point.z));
        }
        if (mesh.name.includes('stems')) {
          point.setFromMatrixPosition(matrix);
          assert.ok(
            Math.abs(point.y - visibleGroundAt(point.x, -point.z)) < 0.025,
            'flower root follows visible terrain',
          );
        }
      }
    }
    const timber = group.getObjectByName('Grass slope weathered timber');
    for (const contact of group.userData.meadowDetails.contacts) {
      const ground = visibleGroundAt(contact.x, contact.s);
      const bottom = new THREE.Raycaster(
        new THREE.Vector3(contact.x, ground - 1, -contact.s),
        up,
      ).intersectObject(timber)[0];
      const top = new THREE.Raycaster(
        new THREE.Vector3(contact.x, ground + 2, -contact.s),
        down,
      ).intersectObject(timber)[0];
      assert.ok(bottom && top, `${contact.kind} has real solid geometry at its ground contact`);
      assert.ok(
        bottom.point.y < ground + 0.035,
        `${contact.kind} floats above grass by ${bottom.point.y - ground}`,
      );
      assert.ok(top.point.y > ground + 0.12, `${contact.kind} remains visible above grass`);
      for (const tree of trees)
        assert.ok(
          Math.hypot(contact.x - tree.pos[0], contact.s + tree.pos[2]) > contact.radius + 0.5,
          'timber does not overlap a tree trunk',
        );
    }
    const resources = [
        ...new Set([
          ...group.userData.ownedMaterials,
          ...group.children.map((mesh) => mesh.geometry),
        ]),
      ],
      disposed = new Set();
    resources.forEach((resource) =>
      resource.addEventListener('dispose', () => disposed.add(resource)),
    );
    disposeChunk(group);
    assert.equal(disposed.size, resources.length);
  }
});
