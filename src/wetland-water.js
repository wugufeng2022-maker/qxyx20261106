import * as THREE from 'three';
import { groundAt, heightAt, centerAt } from './route.js';
import { smooth01 } from './game-mode.js';

export const WATER_BAY = Object.freeze({ s: 14360, offset: 23 });
export const wetlandLevelAt = (s) =>
  THREE.MathUtils.lerp(-1.5, heightAt(s) - 0.9, smooth01((s - 10000) / 600));
// Positive world z is downstream (decreasing route station). All drifting
// details and shader layers use this same, very gentle current.
export const WETLAND_CURRENT = Object.freeze({ x: 0.035, z: 0.22 });
export const wetlandFlowAt = (time) => ({
  x: time * WETLAND_CURRENT.x,
  z: time * WETLAND_CURRENT.z,
});
export const waterBayWeight = (s) =>
  smooth01((s - WATER_BAY.s + 68) / 38) * (1 - smooth01((s - WATER_BAY.s - 18) / 42));

const waterGLSL = `uniform float wetlandTime;uniform float wetlandDay;
  float wetlandBay(vec2 p){
    vec2 q=(p-vec2(${centerAt(WATER_BAY.s) + WATER_BAY.offset},${-WATER_BAY.s}))/vec2(19.0,27.0);
    return 1.0-smoothstep(.3,1.0,dot(q,q));
  }
  vec2 wetlandDrift(vec2 p){return p+vec2(0.0,14000.0)-vec2(${WETLAND_CURRENT.x},${WETLAND_CURRENT.z})*wetlandTime;}
  vec2 wetlandWaves(vec2 p){
    vec2 q=wetlandDrift(p);
    return vec2(sin(q.x*.83+q.y*.32)+sin(q.x*1.71-q.y*.63+wetlandTime*.17)*.36,
      cos(q.y*.71-q.x*.24)+cos(q.y*1.43+q.x*.57-wetlandTime*.13)*.32);
  }
  vec2 wetlandHash(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}
  float wetlandCaustic(vec2 p){
    vec2 q=wetlandDrift(p)*1.7;
    q+=wetlandWaves(p)*.18;
    vec2 cell=floor(q),f=fract(q);float first=8.0,second=8.0;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec2 g=vec2(float(x),float(y)),h=wetlandHash(cell+g);
      vec2 point=g+.5+.32*sin(h*6.283+wetlandTime*.47)-f;
      float d=dot(point,point);
      if(d<first){second=first;first=d;}else{second=min(second,d);}
    }
    float edge=second-first;
    float aa=max(fwidth(edge),.008);
    return 1.0-smoothstep(.018-aa,.055+aa,edge);
  }
`;

// r187 physical shading retains real bridge shadows and scene lighting. The
// transparent surface uses no offscreen transmission pass on mobile devices.
const material = new THREE.MeshPhysicalMaterial({
  color: '#ffffff',
  roughness: 0.2,
  metalness: 0,
  ior: 1.333,
  clearcoat: 0.55,
  clearcoatRoughness: 0.13,
  transparent: true,
  opacity: 0.65,
  depthWrite: false,
  envMapIntensity: 0.4,
});
material.name = 'Clear blue wetland water';
const uniforms = {
  wetlandTime: { value: 0 },
  wetlandShallow: { value: new THREE.Color('#62bce1') },
  wetlandDeep: { value: new THREE.Color('#1b6fa6') },
  wetlandDay: { value: 1 },
};
material.userData.wetlandUniforms = uniforms;
material.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader =
    'attribute float waterDepth; varying float wetlandDepth; varying vec3 wetlandWorld;\n' +
    shader.vertexShader;
  shader.vertexShader = shader.vertexShader.replace(
    '#include <begin_vertex>',
    `#include <begin_vertex>
    wetlandDepth=waterDepth;wetlandWorld=(modelMatrix*vec4(position,1.0)).xyz;`,
  );
  shader.fragmentShader =
    waterGLSL +
    `
    uniform vec3 wetlandShallow;uniform vec3 wetlandDeep;
    varying float wetlandDepth;varying vec3 wetlandWorld;
    \n` +
    shader.fragmentShader;
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <color_fragment>',
    `#include <color_fragment>
    vec2 wp=wetlandWorld.xz;
    float depthTone=smoothstep(.06,2.5,max(0.0,wetlandDepth));
    vec2 wv=wetlandWaves(wp);
    float bay=wetlandBay(wp);
    float glint=pow(max(0.0,1.0-abs(wv.x+wv.y)*.5),18.0);
    vec3 waterTint=mix(wetlandShallow,wetlandDeep,depthTone);
    waterTint=mix(waterTint,waterTint*vec3(.86,1.07,1.0),bay*.5);
    diffuseColor.rgb=waterTint*(.97+glint*.12*wetlandDay);
    diffuseColor.a=mix(.30,.69,depthTone)*(1.0-bay*.28);
  `,
  );
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <normal_fragment_begin>',
    `#include <normal_fragment_begin>
    vec2 ripple=wetlandWaves(wetlandWorld.xz);
    normal=normalize(normal+(viewMatrix*vec4(ripple.x*.055,0.0,ripple.y*.045,0.0)).xyz);
  `,
  );
};
material.customProgramCacheKey = () => 'clear-blue-wetland-r187-flow-v2';

// Light patterns belong on the bed and submerged stones, rather than being
// painted only onto the top of the water. Standard lighting and real shadows
// still shade them, and the effect disappears at night and above the surface.
export function applyWetlandCaustics(target, { bed = false } = {}) {
  target.userData.wetlandUniforms = uniforms;
  target.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      'attribute float waterDepth;varying float causticDepth;varying vec3 causticWorld;\n' +
      shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      causticDepth=waterDepth;causticWorld=(modelMatrix*vec4(position,1.0)).xyz;`,
    );
    shader.fragmentShader =
      waterGLSL + 'varying float causticDepth;varying vec3 causticWorld;\n' + shader.fragmentShader;
    if (bed)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\n if(causticDepth<.04)discard;',
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      float submerged=smoothstep(.02,.12,causticDepth)*(1.0-smoothstep(1.2,3.5,causticDepth));
      if(submerged*wetlandDay>.002){
        float lightWeb=wetlandCaustic(causticWorld.xz);
        float bay=wetlandBay(causticWorld.xz);
        diffuseColor.rgb*=1.0+(lightWeb-.10)*(.035+bay*.62)*submerged*wetlandDay;
      }
    `,
    );
  };
  target.customProgramCacheKey = () => `wetland-submerged-caustics-v2-${bed}`;
  return target;
}

const bedMaterial = new THREE.MeshStandardMaterial({
  color: '#ffffff',
  vertexColors: true,
  roughness: 1,
});
bedMaterial.name = 'Visible mineral wetland bed';
applyWetlandCaustics(bedMaterial, { bed: true });
export function wetlandWaterMesh(stations, _indices, name) {
  // Sampling only the two banks would interpolate their zero depth across the
  // entire channel. Sample the actual bed through each cross-section instead.
  const columns = Math.ceil(Math.abs(stations[3] - stations[0]) / 3),
    rows = stations.length / 6;
  const positions = [],
    indices = [],
    depth = [],
    bedPositions = [],
    colors = [],
    tint = new THREE.Color();
  for (let row = 0; row < rows; row++)
    for (let j = 0; j <= columns; j++) {
      const k = row * 6,
        t = j / columns,
        x = THREE.MathUtils.lerp(stations[k], stations[k + 3], t),
        y = stations[k + 1],
        z = stations[k + 2],
        floor = groundAt(x, -z),
        d = Math.max(0, y - floor);
      positions.push(x, y, z);
      depth.push(d);
      bedPositions.push(x, floor + 0.018, z);
      tint.set('#7d9d98').lerp(new THREE.Color('#507f8b'), THREE.MathUtils.smoothstep(d, 0, 2.6));
      tint.multiplyScalar(0.94 + 0.06 * Math.sin(x * 0.73 + z * 0.37) * Math.cos(z * 0.51));
      colors.push(tint.r, tint.g, tint.b);
      if (row < rows - 1 && j < columns) {
        const a = row * (columns + 1) + j,
          b = a + columns + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('waterDepth', new THREE.Float32BufferAttribute(depth, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  mesh.renderOrder = 2;
  const bedGeometry = new THREE.BufferGeometry();
  bedGeometry.setAttribute('position', new THREE.Float32BufferAttribute(bedPositions, 3));
  bedGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  bedGeometry.setAttribute('waterDepth', new THREE.Float32BufferAttribute(depth, 1));
  bedGeometry.setIndex(indices);
  bedGeometry.computeVertexNormals();
  const bed = new THREE.Mesh(bedGeometry, bedMaterial);
  bed.name = 'Visible wetland riverbed';
  bed.receiveShadow = true;
  mesh.add(bed);
  return mesh;
}

const dayShallow = new THREE.Color('#62bce1'),
  dayDeep = new THREE.Color('#1b6fa6');
const nightShallow = new THREE.Color('#274b64'),
  nightDeep = new THREE.Color('#12324b');
export function updateWetlandWater(time, { darkness = 0, sunIntensity = 3 } = {}) {
  const night = THREE.MathUtils.clamp(darkness, 0, 1),
    dusk = 1 - (1 - night) ** 2;
  uniforms.wetlandTime.value = time;
  uniforms.wetlandDay.value = (1 - dusk) * THREE.MathUtils.clamp(sunIntensity / 3, 0, 1);
  uniforms.wetlandShallow.value.copy(dayShallow).lerp(nightShallow, dusk);
  uniforms.wetlandDeep.value.copy(dayDeep).lerp(nightDeep, dusk);
}
