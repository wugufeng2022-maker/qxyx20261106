import * as THREE from 'three';
import handAsset from '../assets/rider/hand-mesh.js';

// Bicycle space: +X forward, +Y up, Z across the bike.
export function createRider(bicycle, { style = 'leisure' } = {}) {
  const junior = style === 'sister';
  const rider = new THREE.Group();
  rider.name = 'Rider';
  bicycle.add(rider);
  const material = (color, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });
  const m = {
    shirt: material('#bc8c70'),
    hem: material('#d4a68b'),
    pants: material('#c9c5ac'),
    pantSeam: material('#aca98f'),
    skin: material('#dcb18b'),
    blush: material('#cf9c86'),
    eye: material('#413c32'),
    hair: material('#59483e'),
    hairLight: material('#715746'),
    shoe: material('#e7e3ce'),
    sole: material('#cfccba'),
    lace: material('#faf5e4'),
    bag: material('#7c8865'),
    bagEdge: material('#697653'),
    bagLight: material('#919a76'),
    hardware: material('#bdb69a', 0.55),
  };
  const v = (x, y, z) => new THREE.Vector3(x, y, z),
    up = v(0, 1, 0);
  const sphereGeometry = new THREE.SphereGeometry(1, 16, 10),
    cylinderGeometry = new THREE.CylinderGeometry(0.85, 1, 1, 10);
  function mesh(name, geometry, mat, parent = rider) {
    const o = new THREE.Mesh(geometry, mat);
    o.name = name;
    o.castShadow = true;
    parent.add(o);
    return o;
  }
  function oval(name, pos, scale, mat, parent = rider) {
    const o = mesh(name, sphereGeometry, mat, parent);
    o.position.set(...pos);
    o.scale.set(...scale);
    return o;
  }
  function place(o, a, b, r) {
    o.position.copy(a).add(b).multiplyScalar(0.5);
    o.scale.set(r, a.distanceTo(b), r);
    o.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
  }
  function rod(name, a, b, r, mat, parent = rider) {
    const o = mesh(name, cylinderGeometry, mat, parent);
    place(o, a, b, r);
    return o;
  }
  // Bend towards a preferred elbow/knee position while keeping both limb lengths.
  function jointBetween(start, end, l1, l2, pole) {
    const direction = end.clone().sub(start),
      distance = direction.length();
    direction.divideScalar(distance);
    const along = (l1 * l1 - l2 * l2 + distance * distance) / (2 * distance);
    const bend = pole.clone().sub(start);
    bend.addScaledVector(direction, -bend.dot(direction)).normalize();
    return start
      .clone()
      .addScaledVector(direction, along)
      .addScaledVector(bend, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
  }
  function line(name, points, r, mat, parent = rider) {
    return mesh(
      name,
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(points.map((p) => v(...p))),
        12,
        r,
        5,
        false,
      ),
      mat,
      parent,
    );
  }
  function pouch(name, pos, size, r, mat, parent = rider) {
    const shape = new THREE.Shape(),
      w = size[0] / 2,
      h = size[1] / 2;
    shape.moveTo(-w + r, -h);
    shape.lineTo(w - r, -h);
    shape.quadraticCurveTo(w, -h, w, -h + r);
    shape.lineTo(w, h - r);
    shape.quadraticCurveTo(w, h, w - r, h);
    shape.lineTo(-w + r, h);
    shape.quadraticCurveTo(-w, h, -w, h - r);
    shape.lineTo(-w, -h + r);
    shape.quadraticCurveTo(-w, -h, -w + r, -h);
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: size[2],
      steps: 1,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: 2,
      curveSegments: 4,
    });
    g.translate(0, 0, -size[2] / 2);
    const o = mesh(name, g, mat, parent);
    o.position.set(...pos);
    return o;
  }
  const hip = v(-0.29, 1.13, 0),
    shoulder = v(-0.095, 1.49, 0);
  const seat = oval('Trouser seat', [-0.285, 1.125, 0], [0.13, 0.085, 0.14], m.pants);
  const body = new THREE.Group();
  body.name = 'Relaxed upper body';
  rider.add(body);
  const rings = [
      [-0.285, 1.15, 0.107, 0.133],
      [-0.24, 1.22, 0.12, 0.145],
      [-0.18, 1.35, 0.115, 0.16],
      [-0.11, 1.47, 0.1, 0.165],
      [-0.075, 1.53, 0.064, 0.075],
    ],
    positions = [],
    indices = [];
  rings.forEach(([x, y, rx, rz]) => {
    for (let i = 0; i < 16; i++) {
      const t = (i / 16) * Math.PI * 2;
      positions.push(x + rx * Math.cos(t), y, rz * Math.sin(t));
    }
  });
  for (let j = 0; j < rings.length - 1; j++)
    for (let i = 0; i < 16; i++) {
      const a = j * 16 + i,
        b = j * 16 + ((i + 1) % 16);
      indices.push(a, a + 16, b, b, a + 16, b + 16);
    }
  const shirtGeometry = new THREE.BufferGeometry();
  shirtGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shirtGeometry.setIndex(indices);
  shirtGeometry.computeVertexNormals();
  mesh('Soft terracotta T-shirt', shirtGeometry, m.shirt, body);
  for (const [name, x, y, rx, rz] of [
    ['Shirt hem', -0.28, 1.165, 0.111, 0.137],
    ['Crew neck', -0.075, 1.531, 0.067, 0.078],
  ])
    line(
      name,
      Array.from({ length: 25 }, (_, i) => [
        x + rx * Math.cos((i / 24) * Math.PI * 2),
        y,
        rz * Math.sin((i / 24) * Math.PI * 2),
      ]),
      0.007,
      m.hem,
      body,
    );
  const pocket = pouch(
    'Shirt patch pocket',
    [-0.023, 1.375, -0.075],
    [0.073, 0.075, 0.006],
    0.011,
    m.hem,
    body,
  );
  pocket.rotation.y = Math.PI / 2;
  pocket.rotation.z = -0.35;
  rod('Neck', v(-0.065, 1.5, 0), v(-0.022, 1.605, 0), 0.045, m.skin, body);
  const head = new THREE.Group();
  head.name = 'Young face and short hair';
  head.position.set(0.005, 1.675, 0);
  head.rotation.z = -0.04;
  body.add(head);
  oval('Face', [0, 0, 0], [0.1, 0.122, 0.092], m.skin, head);
  oval('Jaw', [0.014, -0.051, 0], [0.069, 0.054, 0.072], m.skin, head);
  oval('Nose', [0.097, 0.001, 0], [0.016, 0.02, 0.016], m.skin, head);
  for (const s of [-1, 1]) {
    oval('Ear', [-0.012, -0.007, s * 0.086], [0.023, 0.033, 0.013], m.skin, head);
    oval('Ear inner', [-0.004, -0.009, s * 0.097], [0.011, 0.016, 0.003], m.blush, head);
    oval('Eye', [0.084, 0.025, s * 0.043], [0.007, 0.009, 0.006], m.eye, head);
    oval('Eye glint', [0.089, 0.028, s * 0.044], [0.002, 0.0025, 0.002], m.lace, head);
    line(
      'Eyebrow',
      [
        [0.081, 0.047, s * 0.027],
        [0.082, 0.049, s * 0.044],
        [0.072, 0.047, s * 0.059],
      ],
      0.0026,
      m.hair,
      head,
    );
    oval('Cheek', [0.075, -0.024, s * 0.056], [0.006, 0.011, 0.014], m.blush, head);
    line(
      'Soft smile',
      [
        [0.083, -0.044, s * 0.006],
        [0.082, -0.046, s * 0.021],
        [0.077, -0.041, s * 0.03],
      ],
      0.0016,
      m.blush,
      head,
    );
  }
  // Short, softly tousled hair. The character has no headwear.
  oval('Hair back', [-0.047, 0.024, 0], [0.07, 0.104, 0.09], m.hair, head);
  const locks = [
    [-0.039, 0.099, 0, 0.08, 0.037, 0.09],
    [0.013, 0.104, -0.032, 0.072, 0.035, 0.06],
    [0.051, 0.087, 0.022, 0.055, 0.037, 0.062],
    [0.07, 0.062, -0.035, 0.035, 0.047, 0.036],
    [-0.049, 0.057, -0.065, 0.043, 0.057, 0.036],
    [-0.049, 0.057, 0.065, 0.043, 0.057, 0.036],
    [0.014, 0.106, 0.04, 0.064, 0.033, 0.054],
    [0.073, 0.046, 0.041, 0.025, 0.044, 0.035],
  ];
  locks.forEach(([x, y, z, sx, sy, sz], i) => {
    const o = oval(
      'Hair lock ' + i,
      [x, y, z],
      [sx, sy, sz],
      i === 1 || i === 6 ? m.hairLight : m.hair,
      head,
    );
    o.rotation.z = -0.2 + i * 0.09;
  });
  for (const s of [-1, 1])
    oval('Hair at temple', [-0.022, 0.024, s * 0.081], [0.017, 0.02, 0.012], m.hair, head);
  const bag = new THREE.Group();
  bag.name = 'Simple daypack';
  bag.position.set(-0.365, 1.365, 0);
  bag.rotation.z = -0.36;
  body.add(bag);
  pouch('Daypack main pouch', [0, 0, 0], [0.235, 0.285, 0.105], 0.055, m.bag, bag).rotation.y =
    Math.PI / 2;
  pouch(
    'Daypack front pocket',
    [-0.065, -0.065, 0],
    [0.18, 0.105, 0.033],
    0.025,
    m.bagLight,
    bag,
  ).rotation.y = Math.PI / 2;
  line(
    'Pocket zipper',
    [
      [-0.086, -0.025, -0.075],
      [-0.088, -0.019, 0],
      [-0.086, -0.025, 0.075],
    ],
    0.003,
    m.bagEdge,
    bag,
  );
  rod('Zipper pull', v(-0.09, -0.025, 0.045), v(-0.091, -0.047, 0.043), 0.003, m.hardware, bag);
  line(
    'Carry loop',
    [
      [0, 0.135, -0.035],
      [-0.015, 0.17, -0.028],
      [-0.015, 0.17, 0.028],
      [0, 0.135, 0.035],
    ],
    0.007,
    m.bagEdge,
    bag,
  );
  for (const s of [-1, 1]) {
    line(
      'Shoulder strap',
      [
        [-0.345, 1.485, s * 0.085],
        [-0.12, 1.52, s * 0.125],
        [-0.075, 1.4, s * 0.143],
        [-0.23, 1.235, s * 0.135],
        [-0.35, 1.25, s * 0.08],
      ],
      0.012,
      m.bagEdge,
      body,
    );
    pouch(
      'Strap adjuster',
      [-0.15, 1.32, s * 0.15],
      [0.023, 0.027, 0.009],
      0.004,
      m.hardware,
      body,
    ).rotation.y = Math.PI / 2;
  }
  // CC0 WRAD hands posed and softened in Blender, with one continuous skin surface.
  // Only the proximal forearm deforms; the hand and all five fingers stay on
  // the grip. There are no separate thumb, finger or wrist intersection meshes.
  const arms = [-1, 1].map((side) => {
    const sh = shoulder.clone().add(v(0, 0, side * 0.143)),
      elbow = v(0.06, 1.26, side * 0.19);
    const gripAxis = v(-side * 0.06, -side * 0.024, 0.055).normalize();
    const top = up.clone().addScaledVector(gripAxis, -up.dot(gripAxis)).normalize();
    const across = top.clone().cross(gripAxis).normalize();
    const orientation = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(across, top, gripAxis),
    );
    const handRoot = new THREE.Group();
    handRoot.name = `Hand around grip ${side}`;
    body.add(handRoot);
    const rest = new Float32Array(handAsset.positions);
    for (let i = 2; i < rest.length; i += 3) rest[i] *= side;
    const indices = handAsset.indices.slice();
    if (side < 0)
      for (let i = 0; i < indices.length; i += 3)
        [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(rest.slice(), 3).setUsage(THREE.DynamicDrawUsage),
    );
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const skin = mesh('Continuous hand and forearm', geometry, m.skin, handRoot);
    skin.frustumCulled = false;
    const weights = new Float32Array(rest.length / 3);
    for (let i = 0; i < weights.length; i++) {
      const t = THREE.MathUtils.clamp((-rest[i * 3] - 0.1) / (-handAsset.elbow[0] - 0.1), 0, 1);
      // Ease only near the wrist; a broad smoothstep would bow the forearm.
      weights[i] = (1.12 * t * t) / (t + 0.12);
    }
    return {
      side,
      sh,
      handRoot,
      orientation,
      skin,
      rest,
      weights,
      restElbow: v(handAsset.elbow[0], handAsset.elbow[1], side * handAsset.elbow[2]),
      sleeve: rod('Short sleeve', sh, elbow, 0.058, m.shirt, body),
      cuff: rod('Sleeve edge', sh, elbow, 0.059, m.hem, body),
      upper: rod('Upper arm', sh, elbow, 0.033, m.skin, body),
      joint: oval('Elbow', elbow.toArray(), [0.021, 0.024, 0.021], m.skin, body),
    };
  });
  const legs = [-1, 1].map((side) => {
    const upper = rod('Trouser thigh', hip, v(0, 0.8, side * 0.12), 0.068, m.pants),
      lower = rod(
        'Tapered trouser leg',
        v(0, 0.8, side * 0.12),
        v(0, 0.5, side * 0.16),
        0.047,
        m.pants,
      ),
      cuff = rod(
        'Trouser cuff',
        v(0, 0.5, side * 0.16),
        v(0, 0.53, side * 0.16),
        0.044,
        m.pantSeam,
      );
    const shoe = new THREE.Group();
    shoe.name = `Canvas sneaker ${side}`;
    rider.add(shoe);
    oval('Sneaker upper', [0.024, 0.012, 0], [0.105, 0.044, 0.048], m.shoe, shoe);
    oval('Rubber sole', [0.026, -0.019, 0], [0.107, 0.015, 0.05], m.sole, shoe);
    oval('Toe cap', [0.092, 0.002, 0], [0.043, 0.029, 0.047], m.lace, shoe);
    for (let j = 0; j < 3; j++)
      rod(
        'Sneaker laces',
        v(0.005 + j * 0.019, 0.047, -0.026),
        v(0.012 + j * 0.019, 0.047, 0.026),
        0.0025,
        m.lace,
        shoe,
      );
    const kneeCover = oval('Soft trouser knee', [0, 0.8, 0], [0.053, 0.058, 0.052], m.pants);
    return { side, upper, lower, cuff, shoe, kneeCover };
  });
  const steeringPivot = v(0.405, 0.91, 0),
    yAxis = v(0, 1, 0);
  const inverseBody = new THREE.Matrix4(),
    euler = new THREE.Euler(),
    soleContact = v(-0.015, -0.034, 0),
    zAxis = v(0, 0, 1);
  const firstPersonParts = new Set(arms.map((a) => a.skin));
  const sprint = style === 'sprinter',
    touring = style === 'touring' || junior;
  let tail;
  const braids = [];
  if (touring) {
    m.shirt.color.set('#894773');
    m.hem.color.set('#cb97ac');
    m.pants.color.set('#445668');
    m.pantSeam.color.set('#546473');
    m.hair.color.set('#493432');
    m.hairLight.color.set('#65453d');
    if (junior) {
      m.shirt.color.set('#b6c4cf');
      m.hem.color.set('#e4dcc9');
      m.pants.color.set('#84999c');
      m.pantSeam.color.set('#72888d');
      m.hair.color.set('#453930');
      m.hairLight.color.set('#675044');
      head.scale.setScalar(1.04);
      for (const side of [-1, 1]) {
        const braid = new THREE.Group();
        braid.name = `妹妹的麻花辫 ${side}`;
        braid.position.set(-0.061, -0.015, side * 0.079);
        head.add(braid);
        braids.push(braid);
        oval(
          'Soft hair over ear',
          [-0.018, 0.018, side * 0.006],
          [0.033, 0.055, 0.032],
          m.hair,
          braid,
        );
        for (let i = 0; i < 5; i++) {
          const width = 0.023 - i * 0.002;
          oval(
            'Braided hair lobe',
            [i % 2 ? 0.006 : -0.007, -0.042 - i * 0.034, side * (0.012 + i * 0.004)],
            [width, 0.026, width * 0.92],
            i % 2 ? m.hair : m.hairLight,
            braid,
          ).rotation.x = side * (i % 2 ? 0.24 : -0.24);
        }
        oval('Braid ribbon knot', [0, -0.202, side * 0.03], [0.016, 0.012, 0.017], m.hem, braid);
        for (const wing of [-1, 1])
          oval(
            'Small ribbon bow',
            [wing * 0.017, -0.199, side * 0.03],
            [0.02, 0.011, 0.014],
            m.hem,
            braid,
          ).rotation.z = wing * 0.35;
        oval('Braid tip', [0.002, -0.226, side * 0.032], [0.013, 0.025, 0.014], m.hair, braid);
      }
    } else {
      tail = new THREE.Group();
      tail.position.set(-0.102, 0.005, 0);
      head.add(tail);
      oval(
        'Tied low ponytail',
        [-0.033, -0.064, 0],
        [0.047, 0.09, 0.047],
        m.hair,
        tail,
      ).rotation.z = -0.32;
      oval('Hair ribbon', [-0.008, -0.003, 0], [0.03, 0.02, 0.039], m.hem, tail);
    }
  }
  const riderMeshes = [];
  rider.traverse((o) => {
    if (o.isMesh) riderMeshes.push(o);
  });
  let firstPerson = false,
    backpackEnabled = true;
  function showPack() {
    bag.visible = backpackEnabled;
    for (const name of ['Shoulder strap', 'Strap adjuster'])
      for (const mesh of rider.getObjectsByProperty('name', name))
        mesh.visible = backpackEnabled && !firstPerson;
  }
  return {
    root: rider,
    setBackpack(enabled) {
      backpackEnabled = enabled;
      showPack();
    },
    setFirstPerson(enabled) {
      if (enabled === firstPerson) return;
      firstPerson = enabled;
      // Retain the animated forearms and grip; keep head, torso and pack out of the lens.
      for (const mesh of riderMeshes) mesh.visible = !enabled || firstPersonParts.has(mesh);
      showPack();
    },
    update(
      angle,
      steerAngle = 0,
      time = 0,
      speed = 0,
      walk = 0,
      walkPhase = 0,
      fall = 0,
      turnLook = 0,
      gesture = {},
    ) {
      const gaze = gesture.gaze || 0,
        crouch = gesture.crouch || 0,
        standing = gesture.stand || 0;
      const poseLift = -0.26 * gaze - 0.31 * crouch + 0.12 * standing;
      const pace = THREE.MathUtils.smoothstep(speed, 0, 4);
      const seated = (1 - walk) * (1 - fall);
      const effort = sprint ? THREE.MathUtils.smoothstep(speed, 5, 13) * seated : 0;
      // At the bottom of the stroke the leg needs its full reach. Lift the hips
      // between bottom strokes, when both knees still have bend to spare.
      const hipLift = effort * 0.04 * Math.sin(angle - 0.375) ** 2;
      const hipForward = 0.024 * effort;
      const lean = seated * (sprint ? -0.39 - 0.17 * effort : junior ? 0.105 : touring ? 0.235 : 0);
      const breath = Math.sin(time * 1.7) * 0.0015;
      const hipBob = Math.sin(angle * 2) * 0.002 * pace * (junior ? 0.5 : 1);
      const pitch = Math.sin(angle * 2 + 0.3) * 0.013 * pace * (junior ? 0.35 : 1);
      const sway = Math.sin(angle) * (0.005 + 0.024 * effort) * pace;
      // Rotate around the seated hips so the upper body can move without sliding off the saddle.
      body.quaternion.setFromEuler(
        euler.set(
          Math.sin(angle) * (0.008 + 0.042 * effort) * pace * (1 - walk) * (junior ? 0.4 : 1),
          0,
          lean + pitch * seated + 0.48 * Math.max(walk, fall),
        ),
      );
      body.position.copy(hip).sub(hip.clone().applyQuaternion(body.quaternion));
      body.position.add(
        v(hipForward, hipLift + breath + hipBob + (1 - Math.cos(angle * 2)) * 0.003 * pace, sway),
      );
      body.position.add(v(0.2 * walk, -0.24 * walk, -0.48 * walk));
      body.position.y += poseLift;
      body.updateMatrix();
      inverseBody.copy(body.matrix).invert();
      seat.position.set(
        -0.285 + hipForward + 0.2 * walk,
        1.125 + hipLift + hipBob - 0.24 * walk,
        sway * 0.2 + -0.48 * walk,
      );
      seat.position.y += poseLift;
      head.rotation.z = -0.04 - lean * 0.55 - pitch * 0.45 + fall * 0.08 * Math.sin(time * 3.5);
      // Small shoulder breaths and the existing soft smile carry the laugh.
      body.position.y += fall * Math.sin(time * 5) * 0.006;
      head.rotation.y = Math.sin(time * 0.4) * 0.012 * pace - (touring ? 0.43 * turnLook : 0);
      head.rotation.y -= gaze * 0.48 + (gesture.look || 0) * 0.45;
      head.rotation.z += (gesture.laugh || 0) * (0.12 + 0.025 * Math.sin(time * 7));
      if (tail) tail.rotation.z = Math.sin(angle * 0.5) * 0.06 * pace + 0.07 * turnLook;
      for (let i = 0; i < braids.length; i++)
        braids[i].rotation.x = Math.sin(angle * 0.5 + i * 0.7) * 0.022 * pace;
      bag.rotation.z = -0.36 + Math.sin(angle * 2 - 0.4) * 0.008 * pace;
      bag.rotation.x = Math.sin(angle - 0.35) * 0.008 * pace;
      for (const a of arms) {
        const grip = v(0.3, 1.115, a.side * 0.263)
          .sub(steeringPivot)
          .applyAxisAngle(yAxis, steerAngle)
          .add(steeringPivot);
        const handOrientation = new THREE.Quaternion()
          .setFromAxisAngle(yAxis, steerAngle)
          .multiply(a.orientation);
        // Walking puts the body at Z=-.48: +Z is the inner arm, -Z the free arm.
        // Hold the near (-Z) grip rather than reaching across the whole bicycle.
        if (a.side > 0 && walk > 0) {
          const nearGrip = v(0.3, 1.115, -0.263)
            .sub(steeringPivot)
            .applyAxisAngle(yAxis, steerAngle)
            .add(steeringPivot);
          grip.lerp(nearGrip, walk);
        } else if (walk > 0) {
          const stride = THREE.MathUtils.smoothstep(speed, 0, 0.35);
          // The same-side foot is leg +1 (legs use the opposite Z sign).
          // Its forward stance starts at phase zero, so this arm starts behind.
          const swing = -Math.cos(walkPhase) * 0.045 * stride;
          grip.lerp(v(-0.14 + swing, 0.62, -0.7), walk);
          // Keep the approved hand mesh, but let the forearm hang vertically:
          // its grip curl now faces the thigh instead of pointing at an absent bar.
          const hanging = a.orientation.clone();
          const forearm = a.restElbow.clone().applyQuaternion(hanging).normalize();
          hanging.premultiply(
            new THREE.Quaternion().setFromUnitVectors(forearm, v(-0.13, 1, 0).normalize()),
          );
          handOrientation.slerp(hanging, walk);
        }
        if (fall > 0) {
          // Release both grips with the same approved hand mesh; hands rest by
          // the hips instead of stretching from the ground to the handlebar.
          grip.lerp(v(-0.2, 0.97, a.side * 0.29), fall);
        }
        if (gesture.guard && a.side < 0) grip.lerp(v(-0.4, 1.31, -0.12), gesture.guard);
        const giveSide = gesture.giveSide ?? -1;
        if (gesture.give && a.side === giveSide)
          grip.lerp(v(0.12, 1.0, giveSide * 0.69), gesture.give);
        if (crouch) grip.lerp(v(0.34, 0.91, giveSide * 0.38), crouch);
        if (gesture.steady) grip.lerp(v(0.38, 1.08, a.side * 0.3), gesture.steady);
        if (gesture.protectBag && a.side > 0) grip.lerp(v(0.57, 1.04, -0.08), gesture.protectBag);
        const hand = grip.clone().applyMatrix4(inverseBody);
        const wrist = grip
          .clone()
          .add(
            v(handAsset.wrist[0], handAsset.wrist[1], a.side * handAsset.wrist[2]).applyQuaternion(
              handOrientation,
            ),
          )
          .applyMatrix4(inverseBody);
        const pole = v(
          0.02,
          1.2 - (sprint ? 0.075 : 0) * seated,
          a.side * (0.205 + (sprint ? 0.045 : 0) * seated + 0.003 * Math.sin(angle) * pace),
        );
        if (walk > 0) pole.lerp(v(-0.36, 1.18, a.side * 0.2), walk);
        if (a.side < 0 && walk > 0) pole.lerp(v(-0.14, 1.0, -0.72).applyMatrix4(inverseBody), walk);
        const elbow = jointBetween(a.sh, wrist, 0.31, 0.32, pole),
          sleeveEnd = a.sh.clone().lerp(elbow, 0.63),
          cuffStart = a.sh.clone().lerp(elbow, 0.6);
        if (a.side < 0 && walk > 0) {
          // Solve the wrist and elbow first, then rotate the hanging hand around
          // that fixed wrist. Matching the original forearm axis avoids a kink
          // where the undeformed wrist joins the deforming forearm.
          const restWrist = v(...handAsset.wrist);
          restWrist.z *= a.side;
          const originalAxis = a.restElbow
            .clone()
            .sub(restWrist)
            .applyQuaternion(handOrientation)
            .normalize();
          const solvedAxis = elbow.clone().sub(wrist).transformDirection(body.matrix);
          const correction = new THREE.Quaternion().setFromUnitVectors(originalAxis, solvedAxis);
          correction.slerp(new THREE.Quaternion(), 1 - walk);
          handOrientation.premultiply(correction);
          hand
            .copy(wrist)
            .sub(
              restWrist.applyQuaternion(body.quaternion.clone().invert().multiply(handOrientation)),
            );
        }
        place(a.upper, a.sh, elbow, 0.033);
        place(a.sleeve, a.sh, sleeveEnd, 0.058);
        place(a.cuff, cuffStart, sleeveEnd, 0.059);
        // In the close lens, continue the forearms below the frame rather than
        // exposing elbow caps or clipping the shoulder sleeves into the camera.
        const armStart = firstPerson
          ? v(-0.3, 1.0, a.side * 0.26 - 0.48 * walk).applyMatrix4(inverseBody)
          : elbow;
        a.joint.position.copy(elbow);
        a.handRoot.position.copy(hand);
        a.handRoot.quaternion.copy(body.quaternion).invert().multiply(handOrientation);
        const localEnd = armStart
          .clone()
          .sub(hand)
          .applyQuaternion(a.handRoot.quaternion.clone().invert());
        const delta = localEnd.sub(a.restElbow),
          attribute = a.skin.geometry.attributes.position;
        for (let i = 0; i < a.weights.length; i++) {
          const offset = i * 3,
            w = a.weights[i];
          attribute.setXYZ(
            i,
            a.rest[offset] + delta.x * w,
            a.rest[offset + 1] + delta.y * w,
            a.rest[offset + 2] + delta.z * w,
          );
        }
        attribute.needsUpdate = true;
        a.skin.geometry.computeVertexNormals();
      }
      for (const { side, upper, lower, cuff, shoe, kneeCover } of legs) {
        const px = side * 0.055,
          py = side * 0.14;
        const pedal = v(
          -0.1 + px * Math.cos(angle) - py * Math.sin(angle),
          0.385 + px * Math.sin(angle) + py * Math.cos(angle),
          -side * 0.16,
        );
        if (fall > 0) pedal.lerp(v(-0.25, 0.28, -side * 0.15), fall);
        if (gaze) pedal.lerp(v(-0.19, 0.015, -side * 0.25), gaze);
        if (walk > 0) {
          const cycle = (((walkPhase / (Math.PI * 2) + (side === 1 ? 0 : 0.5)) % 1) + 1) % 1;
          const swing = Math.max(0, (cycle - 0.5) * 2);
          const x =
            cycle < 0.5 ? 0.155 - 0.62 * cycle : -0.155 + 0.31 * (swing * swing * (3 - 2 * swing));
          const stride = THREE.MathUtils.smoothstep(speed, 0, 0.35);
          const ground = v(
            -0.09 + x * stride,
            -0.01 + Math.sin(swing * Math.PI) * 0.09 * stride,
            -0.48 - side * 0.12,
          );
          pedal.lerp(ground, walk);
        }
        const anklePitch =
          (1 - walk) * Math.sin(angle + (side === 1 ? 0 : Math.PI) + 0.4) * 0.075 * pace;
        shoe.rotation.z = anklePitch;
        shoe.position.copy(pedal).sub(soleContact.clone().applyAxisAngle(zAxis, anklePitch));
        const foot = v(-0.03, 0.04, 0).applyAxisAngle(zAxis, anklePitch).add(shoe.position);
        const start = hip
          .clone()
          .add(
            v(
              hipForward + 0.2 * walk,
              hipLift + hipBob - 0.24 * walk,
              -side * 0.1 + sway * 0.2 + -0.48 * walk,
            ),
          );
        start.y += poseLift;
        const pole = v(0.24, 0.77, -side * (0.15 + 0.008 * Math.sin(angle) * pace));
        const knee = jointBetween(start, foot, 0.425, 0.435, pole);
        place(upper, start, knee, 0.065);
        place(lower, knee, foot, 0.044);
        kneeCover.position.copy(knee);
        place(cuff, foot.clone().lerp(knee, 0.035), foot.clone().lerp(knee, 0.115), 0.043);
      }
    },
  };
}
