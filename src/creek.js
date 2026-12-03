import * as THREE from 'three';
import { CLEAR_LAKE, CREEK_REACH, CHUNK_LENGTH, centerAt, extendedWaterAt } from './route.js';
import { addCreekLife, updateCreekLife } from './creek-life.js';

const creekMaterial = new THREE.ShaderMaterial({
  fog: true,
  transparent: true,
  depthWrite: false,
  uniforms: {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    flowTime: { value: 0 },
    shallow: { value: new THREE.Color('#b1c9aa') },
    deep: { value: new THREE.Color('#447e70') },
    skyReflection: { value: new THREE.Color('#ccdfd0') },
    causticStrength: { value: 1 },
    glintStrength: { value: 1 },
    foamStrength: { value: 1 },
    moonStrength: { value: 0 },
    moonColor: { value: new THREE.Color('#b5c6da') },
  },
  vertexShader: `
    attribute float waterWidth;
    varying vec2 stream;
    varying float width;
    varying vec3 worldPosition;
    #include <fog_pars_vertex>
    void main() {
      stream = uv;
      width = waterWidth;
      worldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }
  `,
  fragmentShader: `
    uniform float flowTime;
    uniform vec3 shallow, deep, skyReflection;
    uniform float causticStrength, glintStrength, foamStrength, moonStrength;
    uniform vec3 moonColor;
    varying vec2 stream;
    varying float width;
    varying vec3 worldPosition;
    #include <fog_pars_fragment>
    void main() {
      float across = stream.x;
      float station = stream.y;
      float edge = min(across, 1.0 - across);
      float depth = smoothstep(0.04, 0.42, edge);
      // World stations keep the flow continuous across the streamed terrain chunks.
      float pool = 0.5 + 0.5 * sin(station * 0.063 + 1.7 * sin(station * 0.019));
      float riffle = smoothstep(0.38, 0.82, sin(station * 0.17 + sin(station * 0.041)));
      float downstream = station - flowTime * 0.58;
      float bends = sin(across * 12.0 + downstream * 0.34 + sin(station * 0.09) * 1.8);
      float current = downstream + bends * 0.28;
      float waveA = current * 5.4 + across * width * 2.3;
      float waveB = downstream * 3.1 - across * width * 3.7 + bends;
      float ripples = sin(waveA) * sin(waveB);
      float glints = smoothstep(0.66, 0.98, ripples) * (0.25 + riffle * 0.65);
      vec3 normal = normalize(vec3(cos(waveB) * 0.035, 1.0,
        cos(waveA) * (0.025 + riffle * 0.025)));
      vec3 towardEye = normalize(cameraPosition - worldPosition);
      float reflection = pow(1.0 - max(dot(normal, towardEye), 0.0), 4.0);
      vec3 water = mix(shallow, deep, depth);
      water = mix(water, skyReflection, reflection * 0.48 + glints * 0.19 * glintStrength);
      if (moonStrength > 0.0) {
        float moonGlint = pow(max(dot(normal, normalize(towardEye + normalize(vec3(-105.0, 66.0, -110.0)))), 0.0), 110.0);
        water += moonColor * moonGlint * moonStrength;
      }
      vec2 bedLight = vec2(across * width * 3.8, station * 2.8)
        + vec2(sin(waveB * 0.38), cos(waveA * 0.31)) * 0.65;
      float caustics = pow(max(0.0, 1.0 - abs(sin(bedLight.x) + sin(bedLight.y)) * 0.5), 9.0);
      water += vec3(0.16, 0.18, 0.11) * caustics * (1.0 - depth * 0.65) * (1.0 - reflection) * causticStrength;

      // One irregular rock site per 24 m cell; identical hash is used by creekStones().
      float cell = floor(station / 24.0);
      float foam = 0.0;
      for (int i = -1; i <= 1; i++) {
        float key = cell + float(i);
        float a = mod(key, 97.0), b = mod(key, 89.0);
        float seed = mod(a * a * 17.0 + a * 73.0 + 19.0, 97.0) / 97.0;
        float rockStation = key * 24.0 + 5.0 + seed * 13.0;
        float rockAcross = 0.28 + 0.44 * mod(b * b * 29.0 + b * 37.0 + 11.0, 89.0) / 89.0;
        float wakeDistance = station - rockStation;
        float wakeWidth = 0.055 + max(wakeDistance, 0.0) * 0.025;
        float wake = 1.0 - smoothstep(0.005, 0.026, abs(abs(across - rockAcross) - wakeWidth));
        wake *= smoothstep(-0.35, 0.2, wakeDistance) * (1.0 - smoothstep(0.65, 2.6, wakeDistance));
        foam += wake * step(0.26, seed) * (0.23 + 0.16 * sin(downstream * 8.0 + across * 55.0));
      }
      float bankLine = (1.0 - smoothstep(0.008, 0.045, abs(edge - 0.035))) * glints * 0.26;
      water = mix(water, skyReflection, (foam * 0.72 + bankLine) * foamStrength);
      float opacity = mix(0.20, 0.62 + pool * 0.07, max(depth, reflection * 0.47));
      gl_FragColor = vec4(water, max(opacity, foam * 0.78));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }
  `,
});

const lakeMaterial = new THREE.ShaderMaterial({
  fog: true,
  transparent: true,
  depthWrite: false,
  uniforms: {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    flowTime: { value: 0 },
    shallow: { value: new THREE.Color('#a1ded1') },
    deep: { value: new THREE.Color('#367e85') },
    sky: { value: new THREE.Color('#cededf') },
    sunlight: { value: new THREE.Color('#fff2c9') },
    causticStrength: { value: 1 },
    sparkleStrength: { value: 1 },
    lightDirection: { value: new THREE.Vector3(-0.55, 0.81, -0.42).normalize() },
  },
  vertexShader: `
    attribute float waterWidth;
    varying vec3 lakeCoord;
    varying vec3 worldPosition;
    #include <fog_pars_vertex>
    void main() {
      lakeCoord = vec3(uv, waterWidth);
      worldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }
  `,
  fragmentShader: `
    uniform float flowTime;
    uniform vec3 shallow, deep, sky, sunlight;
    uniform float causticStrength, sparkleStrength;
    uniform vec3 lightDirection;
    varying vec3 lakeCoord;
    varying vec3 worldPosition;
    #include <fog_pars_fragment>
    void main() {
      vec2 p = vec2(worldPosition.x, lakeCoord.y);
      float shore = max(0.0, min(lakeCoord.x, 1.0 - lakeCoord.x) * lakeCoord.z);
      float depth = smoothstep(1.3, 19.0, shore);
      float waveA = p.x * 2.1 + p.y * 1.35 + flowTime * 1.2 + 1.1 * sin(p.x * 0.43 + p.y * 0.15);
      float waveB = -p.x * 1.1 + p.y * 2.7 - flowTime * 0.85 + 0.9 * sin(p.x * 0.28 - p.y * 0.22);
      vec3 normal = normalize(vec3(0.043 * cos(waveA) - 0.025 * cos(waveB), 1.0,
        0.035 * cos(waveA) + 0.035 * cos(waveB)));
      vec3 eye = normalize(cameraPosition - worldPosition);
      float fresnel = pow(1.0 - clamp(dot(normal, eye), 0.0, 1.0), 4.5);
      vec3 skyTint = mix(sky, sunlight, 0.08 + 0.065 * sin(p.y * 0.13 + p.x * 0.17));
      float sparkle = pow(max(dot(normal, normalize(eye + lightDirection)), 0.0), 90.0);
      vec2 lightPattern = p * 2.6 + vec2(sin(waveB), sin(waveA)) * 0.90;
      float caustics = pow(1.0 - abs(sin(lightPattern.x) + sin(lightPattern.y)) * 0.5, 7.0);
      float edgeLight = caustics * smoothstep(0.8, 2.8, shore) * (1.0 - smoothstep(4.0, 13.0, shore)) * causticStrength;
      vec3 tint = mix(shallow, deep, depth);
      tint = mix(tint, skyTint, fresnel * 0.57);
      tint += sunlight * (edgeLight * 0.26 + sparkle * 0.42 * sparkleStrength);
      float opacity = clamp(0.16 + depth * 0.73 + fresnel * 0.48 + edgeLight * 0.25, 0.0, 0.96);
      gl_FragColor = vec4(tint, opacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }
  `,
});

// Shader water does not receive Three's scene lights. Keep its original daylight
// palette, but drive its tint and reflected energy from the same atmosphere.
const daylight = {
  creek: {
    shallow: new THREE.Color('#b1c9aa'),
    deep: new THREE.Color('#447e70'),
    skyReflection: new THREE.Color('#ccdfd0'),
  },
  lake: {
    shallow: new THREE.Color('#a1ded1'),
    deep: new THREE.Color('#367e85'),
    sky: new THREE.Color('#cededf'),
    sunlight: new THREE.Color('#fff2c9'),
  },
};
const moonlight = {
  creek: {
    shallow: new THREE.Color('#273f4b'),
    deep: new THREE.Color('#102936'),
    skyReflection: new THREE.Color('#536885'),
  },
  lake: {
    shallow: new THREE.Color('#264955'),
    deep: new THREE.Color('#102b3d'),
    sky: new THREE.Color('#536885'),
    sunlight: new THREE.Color('#b5c6da'),
  },
};
const sunDirection = new THREE.Vector3(-0.55, 0.81, -0.42).normalize();
const moonDirection = new THREE.Vector3(-105, 66, -110).normalize();
const reflectedSky = new THREE.Color();
const waterPalettes = [
  [creekMaterial, daylight.creek, moonlight.creek],
  [lakeMaterial, daylight.lake, moonlight.lake],
].map(([material, day, night]) => ({
  material,
  colors: Object.keys(day).map((key) => ({
    key,
    tint: material.uniforms[key].value,
    day: day[key],
    night: night[key],
  })),
}));

export function setWatersideLighting({
  darkness = 0,
  skyColor = null,
  sunIntensity = 3,
  weather = false,
} = {}) {
  const night = THREE.MathUtils.clamp(darkness, 0, 1);
  // Blue hour already has little direct sun; reduce warm color early in dusk.
  const dusk = 1 - (1 - night) ** 2;
  const clouds = weather ? THREE.MathUtils.clamp(1 - sunIntensity / 3, 0, 1) * (1 - dusk) : 0;
  if (skyColor) reflectedSky.copy(skyColor);
  for (const { material, colors } of waterPalettes) {
    for (const { key, tint, day, night: nightColor } of colors) {
      tint.copy(day).lerp(nightColor, dusk);
      if (skyColor && key !== 'sunlight') tint.lerp(reflectedSky, clouds * 0.16 + dusk * 0.12);
      tint.multiplyScalar(1 - clouds * 0.16);
    }
    material.uniforms.causticStrength.value = (1 - dusk) ** 2 * (1 - clouds * 0.85);
  }
  creekMaterial.uniforms.glintStrength.value = (1 - dusk) * (1 - clouds * 0.65);
  creekMaterial.uniforms.foamStrength.value = 1 - dusk * 0.72;
  creekMaterial.uniforms.moonStrength.value = THREE.MathUtils.smoothstep(night, 0.55, 1) * 0.055;
  lakeMaterial.uniforms.sparkleStrength.value = (1 - dusk) * (1 - clouds * 0.65) + dusk * 0.08;
  lakeMaterial.uniforms.lightDirection.value
    .copy(sunDirection)
    .lerp(moonDirection, dusk)
    .normalize();
}

export function updateWaterside(time, chunks = []) {
  creekMaterial.uniforms.flowTime.value = time;
  lakeMaterial.uniforms.flowTime.value = time;
  updateCreekLife(chunks, time);
}

function addWaterRibbon(group, index, reach, material, name) {
  const start = Math.max(index * CHUNK_LENGTH, reach.start);
  const end = Math.min((index + 1) * CHUNK_LENGTH, reach.end);
  if (start >= end) return;

  const positions = [],
    uv = [],
    widths = [],
    indices = [];
  for (let s = start; s <= end; s++) {
    const sample = Math.max(reach.start + 0.001, Math.min(reach.end - 0.001, s));
    const { offset, halfWidth, level } = extendedWaterAt(sample);
    for (const edge of [-1, 1]) {
      // Extend under the rising bank so the terrain defines the waterline.
      const padding = 1.15;
      positions.push(centerAt(s) + offset + edge * (halfWidth + padding), level, -s);
      uv.push(0.5 + edge * (0.5 + padding / (2 * halfWidth)), s);
      widths.push(halfWidth * 2);
    }
    if (s < end) {
      const a = (s - start) * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('waterWidth', new THREE.Float32BufferAttribute(widths, 1));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.renderOrder = 1;
  group.add(mesh);
}

export function addCreekWater(group, index) {
  addWaterRibbon(group, index, CREEK_REACH, creekMaterial, 'Creek current and shallows');
  addCreekLife(group, index);
}

export function addClearLakeWater(group, index) {
  addWaterRibbon(group, index, CLEAR_LAKE, lakeMaterial, 'Clear lake and sunlit shallows');
}
