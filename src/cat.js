import * as THREE from 'three';
// Original domestic tabby. Dimensions match the bicycle's actual 0.50 x 0.20 m rack.
export const CAT_SEAT = { center: [-0.675, 0.842, 0], halfSize: [0.177, 0.112] };
// Smooth bounded gestures with actual still intervals, independent of frame rate.
const ease = (t) => {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
};
function gesture(t, start, rise, hold, fall) {
  return ease((t - start) / rise) * (1 - ease((t - start - rise - hold) / fall));
}
export function createCat(parent, { carrier = false } = {}) {
  const root = new THREE.Group();
  root.name = carrier ? 'Padded rear cat seat' : 'Village cat resting place';
  parent.add(root);
  const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.95 });
  const ginger = mat('#ca9a67'),
    cream = mat('#eee0c4'),
    pink = mat('#bd8b81'),
    stripe = mat('#a77650'),
    eye = mat('#6c805e'),
    dark = mat('#444637'),
    cloth = mat('#b8c7ac'),
    wood = mat('#a79b79');
  const sphere = new THREE.SphereGeometry(1, 16, 12);
  function oval(name, pos, scale, material, group = root) {
    const o = new THREE.Mesh(sphere, material);
    o.name = name;
    o.position.set(...pos);
    o.scale.set(...scale);
    o.castShadow = true;
    o.receiveShadow = true;
    group.add(o);
    return o;
  }
  if (carrier) {
    root.position.set(...CAT_SEAT.center);
    const cushion = oval('Rear seat linen pad', [0, 0.022, 0], [0.173, 0.025, 0.104], cloth);
    function rail(pos, size) {
      const o = new THREE.Mesh(new THREE.BoxGeometry(...size), wood);
      o.position.set(...pos);
      o.castShadow = true;
      root.add(o);
    }
    for (const side of [-1, 1]) rail([0, 0.066, side * 0.109], [0.36, 0.033, 0.012]);
    rail([-0.177, 0.066, 0], [0.012, 0.033, 0.23]);
    // Front stop stays behind the rider's pedaling envelope; a soft, low carrier rim.
    rail([0.177, 0.066, 0], [0.012, 0.033, 0.23]);
    cushion.name = 'Rear cat cushion on actual rack';
  }
  const cat = new THREE.Group();
  cat.name = 'Sitting home tabby';
  cat.position.y = carrier ? 0.041 : 0;
  root.add(cat);
  // Face gently backwards, toward the following camera; never sit on the saddle.
  oval('Cat seated haunches', [0.03, 0.091, 0], [0.103, 0.093, 0.074], ginger, cat);
  const chest = oval('Cream cat bib', [-0.037, 0.122, 0], [0.059, 0.069, 0.064], cream, cat);
  for (const side of [-1, 1]) {
    oval('Cat tucked hind paw', [0.061, 0.027, side * 0.055], [0.054, 0.027, 0.027], ginger, cat);
    oval('Cat front paw', [-0.072, 0.02, side * 0.035], [0.038, 0.02, 0.023], cream, cat);
  }
  const head = new THREE.Group();
  head.position.set(-0.068, 0.213, 0);
  cat.add(head);
  oval('Tabby round face', [0, 0, 0], [0.08, 0.073, 0.069], ginger, head);
  // Thin curved colour patches follow the head ellipsoid instead of floating beads.
  function facePatch(name, y, z, ry, rz, material, group = head, lift = 0.0005) {
    const vertices = [],
      indices = [],
      segments = 24;
    const point = (py, pz) => [
      -0.08 * Math.sqrt(Math.max(0.001, 1 - (py / 0.073) ** 2 - (pz / 0.069) ** 2)) - lift,
      py - y,
      pz - z,
    ];
    vertices.push(...point(y, z));
    for (let i = 0; i <= segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      vertices.push(...point(y + ry * Math.sin(angle), z + rz * Math.cos(angle)));
      if (i < segments) indices.push(0, i + 1, i + 2);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const patch = new THREE.Mesh(geometry, material);
    patch.name = name;
    patch.position.set(0, y, z);
    group.add(patch);
    return patch;
  }
  oval('Cat soft muzzle', [-0.063, -0.025, 0], [0.024, 0.022, 0.043], cream, head);
  const ears = [],
    eyes = [];
  for (const side of [-1, 1]) {
    const earRoot = new THREE.Group();
    earRoot.name = 'Cat ear root';
    earRoot.position.set(0.008, 0.054, side * 0.046);
    head.add(earRoot);
    ears.push(earRoot);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.075, 3), ginger);
    ear.name = 'Triangular cat ear';
    ear.position.set(0, 0.024, 0);
    ear.rotation.x = side * 0.17;
    ear.rotation.z = 0.1;
    earRoot.add(ear);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.048, 3), pink);
    inner.position.set(-0.012, 0.026, 0);
    inner.rotation.copy(ear.rotation);
    earRoot.add(inner);
    const eyeRoot = new THREE.Group();
    eyeRoot.name = 'Cat blinking eye';
    eyeRoot.position.set(0, 0.012, side * 0.034);
    head.add(eyeRoot);
    eyes.push(eyeRoot);
    for (const [name, y, z, ry, rz, material, lift] of [
      ['Cat almond eye', 0.012, side * 0.034, 0.01, 0.014, eye, 0.0006],
      ['Cat vertical pupil', 0.012, side * 0.034, 0.008, 0.0035, dark, 0.001],
      ['Cat eye glint', 0.016, side * 0.032, 0.002, 0.002, cream, 0.0014],
    ]) {
      const patch = facePatch(name, y, z, ry, rz, material, eyeRoot, lift);
      patch.position.y -= eyeRoot.position.y;
      patch.position.z -= eyeRoot.position.z;
      patch.userData.faceLift = lift;
      // Keep the tiny animated patch conservatively visible throughout a blink.
      patch.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.12);
    }
    facePatch('Tabby cheek stripe', -0.003, side * 0.06, 0.004, 0.005, stripe);
  }
  oval('Cat rose nose', [-0.082, -0.012, 0], [0.01, 0.007, 0.011], pink, head);
  for (const z of [-0.022, 0, 0.022])
    facePatch('Tabby forehead marking', 0.049, z, 0.012, 0.0035, stripe);
  // A tucked tail with a fixed root. Only its outer tip uncurls slightly.
  const tailPoints = [
    [0.103, 0.06, -0.039],
    [0.132, 0.033, -0.068],
    [0.082, 0.021, -0.077],
    [0.015, 0.023, -0.077],
    [-0.02, 0.039, -0.07],
  ].map((p) => new THREE.Vector3(...p));
  const tailCurve = new THREE.CatmullRomCurve3(tailPoints);
  const tailGeometry = new THREE.TubeGeometry(tailCurve, 28, 0.014, 8, false);
  const tail = new THREE.Mesh(tailGeometry, ginger);
  tail.name = 'Curled tail inside carrier';
  tail.castShadow = true;
  cat.add(tail);
  // Cache the rest mesh: a smooth tip displacement preserves shared tube rings and normals.
  const rest = tailGeometry.attributes.position.array.slice();
  const weights = Float32Array.from({ length: 29 }, (_, ring) => ease((ring / 28 - 0.42) / 0.58));
  // Conservative fixed bounds cover the complete tip range [-.55, 1], including returns.
  tailGeometry.computeBoundingBox();
  tailGeometry.boundingBox.min.y -= 0.014 * 0.55;
  tailGeometry.boundingBox.max.y += 0.014;
  tailGeometry.boundingBox.min.z -= 0.007 * 0.55;
  tailGeometry.boundingBox.max.z += 0.007;
  tailGeometry.boundingSphere = new THREE.Sphere();
  tailGeometry.boundingBox.getBoundingSphere(tailGeometry.boundingSphere);
  let lastTip = 0;
  let lastBlink = 0;
  let lastTime;
  function update(time, speed = 0) {
    // Paused game calls with the same elapsed time: freeze even if speed changes externally.
    if (time === lastTime) return;
    lastTime = time;
    const t = ((time % 43) + 43) % 43;
    const left = gesture(t, 3.2, 1.3, 2.8, 1.7),
      right = gesture(t, 16.5, 1.7, 3.6, 1.5),
      peek = gesture(t, 33.2, 1.2, 1.5, 1.6);
    head.rotation.y = 0.33 * left - 0.38 * right + 0.2 * peek;
    head.rotation.z = -0.025 * left + 0.02 * right - 0.035 * peek;
    head.rotation.x = 0.018 * left - 0.025 * right;
    // Ground contacts stay fixed; breath is confined to the soft chest.
    chest.scale.y = 0.069 * (1 + Math.sin(time * 1.45) * 0.012);
    const earTime = ((time % 29) + 29) % 29;
    ears[0].rotation.y =
      0.23 * gesture(earTime, 7.1, 0.15, 0.08, 0.42) -
      0.13 * gesture(earTime, 22.0, 0.24, 0.2, 0.5);
    ears[0].rotation.x = -0.08 * left;
    ears[1].rotation.y =
      -0.26 * gesture(earTime, 11.5, 0.18, 0.1, 0.48) +
      0.12 * gesture(earTime, 22.4, 0.2, 0.1, 0.5);
    ears[1].rotation.x = 0.06 * right;
    // A little airstream response while riding; the ears stay rooted to the head.
    const wind = THREE.MathUtils.clamp(speed / 7, 0, 1);
    for (let i = 0; i < ears.length; i++)
      ears[i].rotation.z = 0.045 * wind + Math.sin(time * 2.3 + i * 0.8) * 0.018 * wind;
    const blinkTime = ((time % 17.3) + 17.3) % 17.3;
    const blink = Math.max(
      gesture(blinkTime, 5.2, 0.16, 0.06, 0.23),
      gesture(blinkTime, 12.7, 0.25, 0.08, 0.32),
    );
    if (blink !== lastBlink) {
      lastBlink = blink;
      const squint = 1 - 0.94 * blink;
      for (const eyeRoot of eyes) {
        eyeRoot.scale.y = squint;
        for (const patch of eyeRoot.children) {
          const positions = patch.geometry.attributes.position;
          for (let i = 0; i < positions.count; i++) {
            const y = eyeRoot.position.y + (patch.position.y + positions.getY(i)) * squint;
            const z = eyeRoot.position.z + patch.position.z + positions.getZ(i);
            positions.setX(
              i,
              -0.08 * Math.sqrt(Math.max(0.001, 1 - (y / 0.073) ** 2 - (z / 0.069) ** 2)) -
                patch.userData.faceLift,
            );
          }
          positions.needsUpdate = true;
          patch.geometry.computeVertexNormals();
        }
      }
    }
    const tailTime = ((time % 31) + 31) % 31;
    const tip =
      gesture(tailTime, 8.6, 1.8, 1.2, 2.6) - 0.55 * gesture(tailTime, 23.1, 1.4, 0.6, 2.0);
    if (tip !== lastTip) {
      lastTip = tip;
      const positions = tailGeometry.attributes.position;
      for (let ring = 0; ring <= 28; ring++) {
        const influence = weights[ring];
        for (let side = 0; side <= 8; side++) {
          const i = (ring * 9 + side) * 3;
          positions.array[i] = rest[i];
          positions.array[i + 1] = rest[i + 1] + 0.014 * tip * influence;
          positions.array[i + 2] = rest[i + 2] + 0.007 * tip * influence;
        }
      }
      positions.needsUpdate = true;
      tailGeometry.computeVertexNormals();
    }
    // Cushion, paws and haunches do not sway through the rim or saddle.
  }
  update(0);
  return { root, cat, head, update };
}
