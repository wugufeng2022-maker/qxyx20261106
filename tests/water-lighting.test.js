import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  addCreekWater,
  addClearLakeWater,
  setWatersideLighting,
  updateWaterside,
} from '../src/creek.js';
import { WEATHER } from '../src/game-mode.js';

function waterMaterials() {
  const creek = new THREE.Group(),
    lake = new THREE.Group();
  addCreekWater(creek, 86);
  addClearLakeWater(lake, 108);
  const materials = [
    creek.getObjectByName('Creek current and shallows').material,
    lake.getObjectByName('Clear lake and sunlit shallows').material,
  ];
  for (const group of [creek, lake]) {
    group.traverse((object) => object.geometry?.dispose());
    for (const material of group.userData.ownedMaterials || []) material.dispose();
  }
  return materials;
}
const luminance = (color) => color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722;
const weatherLighting = (name) => ({
  darkness: WEATHER[name].night,
  skyColor: new THREE.Color(WEATHER[name].sky),
  sunIntensity: WEATHER[name].sun,
  weather: true,
});
const snapshot = (materials) =>
  materials.map((material) =>
    Object.fromEntries(
      Object.entries(material.uniforms)
        .filter(([key]) => !['fogColor', 'fogNear', 'fogFar'].includes(key))
        .map(([key, { value }]) => [key, value?.toArray ? value.toArray() : value]),
    ),
  );

test('weather can return to the exact original daylight water palette without rebuilding or advancing time', () => {
  const materials = waterMaterials();
  setWatersideLighting();
  updateWaterside(42.5);
  const original = snapshot(materials),
    colorObjects = materials.map((material) => material.uniforms.shallow.value);
  const expected = [
    { shallow: '#b1c9aa', deep: '#447e70', skyReflection: '#ccdfd0' },
    { shallow: '#a1ded1', deep: '#367e85', sky: '#cededf', sunlight: '#fff2c9' },
  ];
  for (const [index, palette] of expected.entries())
    for (const [key, hex] of Object.entries(palette)) {
      assert.deepEqual(
        materials[index].uniforms[key].value.toArray(),
        new THREE.Color(hex).toArray(),
      );
    }
  setWatersideLighting(weatherLighting('night'));
  setWatersideLighting();
  assert.deepEqual(snapshot(materials), original);
  materials.forEach((material, index) =>
    assert.equal(material.uniforms.shallow.value, colorObjects[index]),
  );
});

test('blue hour and night water darken with the real weather presets and reserve only a small moon reflection', () => {
  const materials = waterMaterials();
  setWatersideLighting();
  const day = materials.map((material) => luminance(material.uniforms.shallow.value));
  setWatersideLighting(weatherLighting('blue'));
  const blue = materials.map((material) => luminance(material.uniforms.shallow.value));
  setWatersideLighting(weatherLighting('night'));
  materials.forEach((material, index) => {
    const brightness = luminance(material.uniforms.shallow.value);
    assert.ok(
      brightness > 0 && brightness < day[index] * 0.18,
      'night water must not retain daytime brightness',
    );
    assert.ok(
      blue[index] > brightness && blue[index] < day[index] * 0.45,
      'blue hour stays between day and night',
    );
    assert.equal(material.uniforms.causticStrength.value, 0, 'night does not cast sunlit caustics');
    assert.ok(
      material.uniforms.deep.value.b > material.uniforms.deep.value.r,
      'night water keeps a cool tint',
    );
  });
  assert.equal(materials[0].uniforms.glintStrength.value, 0);
  assert.ok(
    materials[0].uniforms.moonStrength.value > 0 && materials[0].uniforms.moonStrength.value < 0.07,
  );
  assert.ok(
    materials[1].uniforms.sparkleStrength.value > 0 &&
      materials[1].uniforms.sparkleStrength.value <= 0.1,
  );
});

test('mist suppresses direct-sun effects, clearing restores them, and paused or newly streamed water matches', () => {
  const materials = waterMaterials(),
    mist = weatherLighting('mist');
  setWatersideLighting(mist);
  updateWaterside(11.75);
  const frozen = snapshot(materials),
    mistCaustics = materials[0].uniforms.causticStrength.value;
  for (let frame = 0; frame < 120; frame++) {
    setWatersideLighting(mist);
    updateWaterside(11.75);
  }
  assert.deepEqual(snapshot(materials), frozen);
  assert.deepEqual(
    snapshot(waterMaterials()),
    frozen,
    'streamed chunks share the current lighting immediately',
  );
  setWatersideLighting({ ...mist, sunIntensity: mist.sunIntensity + 0.6 });
  assert.ok(materials[0].uniforms.causticStrength.value > mistCaustics);
  assert.ok(materials[0].uniforms.causticStrength.value < 1);
  assert.ok(materials[1].uniforms.sparkleStrength.value < 1);
  setWatersideLighting();
});
