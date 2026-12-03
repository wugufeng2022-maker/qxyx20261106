import * as THREE from 'three';
export const RABBIT_BASKET = { center: [0.315, -0.015, 0], halfSize: [0.13, 0.11], floor: 0.8702 };
const ease = (t) => {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
};
const gesture = (t, start, rise, hold, fall) =>
  ease((t - start) / rise) * (1 - ease((t - start - rise - hold) / fall));
// Original procedural home rabbit; no imported or generated third-party assets.
export function createRabbit(parent, { basket = false } = {}) {
  const root = new THREE.Group();
  root.name = basket ? 'Rabbit basket cushion' : 'Home rabbit resting place';
  parent.add(root);
  const fur = new THREE.MeshStandardMaterial({ color: '#e9dcc6', roughness: 1 }),
    cream = new THREE.MeshStandardMaterial({ color: '#f5ebd7', roughness: 1 }),
    pink = new THREE.MeshStandardMaterial({ color: '#d1aca1', roughness: 1 }),
    eye = new THREE.MeshStandardMaterial({ color: '#514b43', roughness: 0.8 }),
    cloth = new THREE.MeshStandardMaterial({ color: '#aebbb0', roughness: 1 });
  function oval(name, pos, scale, material, group) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), material);
    m.name = name;
    m.position.set(...pos);
    m.scale.set(...scale);
    m.castShadow = true;
    group.add(m);
    return m;
  }
  const cushion = oval('Sage linen cushion', [0, 0.014, 0], [0.132, 0.025, 0.108], cloth, root);
  const bunny = new THREE.Group();
  bunny.name = 'Domestic rabbit';
  bunny.scale.setScalar(1);
  bunny.position.y = 0.02;
  root.add(bunny);
  if (basket) bunny.rotation.y = Math.PI;
  oval('Soft rabbit body', [-0.015, 0.103, 0], [0.094, 0.091, 0.08], fur, bunny);
  oval('Rabbit chest', [0.058, 0.126, 0], [0.059, 0.066, 0.061], cream, bunny);
  const head = new THREE.Group();
  head.position.set(0.045, 0.228, 0);
  bunny.add(head);
  oval('Round rabbit head', [0, 0, 0], [0.065, 0.064, 0.06], fur, head);
  oval('Velvet muzzle', [0.043, -0.023, 0], [0.025, 0.024, 0.035], cream, head);
  oval('Small nose', [0.07, -0.01, 0], [0.007, 0.006, 0.009], pink, head);
  const eyes = [],
    ears = [];
  for (const side of [-1, 1]) {
    const pupil = oval(
      'Rabbit eye',
      [0.052, 0.014, side * 0.037],
      [0.009, 0.012, 0.008],
      eye,
      head,
    );
    const glint = oval(
      'Eye glint',
      [0.059, 0.018, side * 0.04],
      [0.0025, 0.003, 0.0025],
      cream,
      head,
    );
    eyes.push({ pupil, glint });
    const ear = oval(
      'Soft upright ear',
      [-0.012, 0.085, side * 0.028],
      [0.018, 0.064, 0.022],
      fur,
      head,
    );
    ear.rotation.x = side * 0.18;
    ear.rotation.z = 0.1;
    const inner = oval(
      'Blush ear lining',
      [-0.001, 0.087, side * 0.029],
      [0.006, 0.046, 0.012],
      pink,
      head,
    );
    inner.rotation.x = side * 0.18;
    ears.push({ ear, inner, side });
    oval('Resting hind paw', [-0.05, 0.043, side * 0.059], [0.045, 0.025, 0.029], cream, bunny);
    oval('Resting front paw', [0.064, 0.042, side * 0.033], [0.032, 0.02, 0.021], cream, bunny);
  }
  oval('Cotton tail', [-0.101, 0.115, 0], [0.023, 0.026, 0.023], cream, bunny);
  if (basket) root.position.set(...RABBIT_BASKET.center);
  let lastTime;
  return {
    root,
    bunny,
    cushion,
    head,
    update(time, speed = 0) {
      if (time === lastTime) return;
      lastTime = time;
      const t = ((time % 19) + 19) % 19,
        look = gesture(t, 2.2, 0.9, 1.8, 1.2) - gesture(t, 11, 0.9, 2, 1.1);
      head.rotation.z = Math.sin(time * 1.2) * 0.012;
      head.rotation.y = 0.18 * look;
      const bt = ((time % 11.7) + 11.7) % 11.7,
        blink = Math.max(gesture(bt, 2.1, 0.12, 0.04, 0.2), gesture(bt, 7.8, 0.15, 0.04, 0.22));
      for (const { pupil, glint } of eyes) {
        pupil.scale.y = 0.012 * (1 - 0.94 * blink);
        glint.visible = blink < 0.45;
      }
      const wind = THREE.MathUtils.clamp(speed / 7, 0, 1);
      for (const { ear, inner, side } of ears) {
        const twitch = 0.065 * gesture(t, side < 0 ? 5.1 : 5.6, 0.12, 0.06, 0.4);
        const bend = 0.1 * wind + Math.sin(time * 2.7 + side * 0.7) * 0.025 * wind + twitch;
        ear.rotation.x = side * (0.18 + bend);
        inner.rotation.x = ear.rotation.x;
        ear.rotation.z = 0.1 + 0.055 * wind + Math.sin(time * 2.1) * 0.012 * wind;
        inner.rotation.z = ear.rotation.z;
      }
      bunny.scale.y = 1 + Math.sin(time * 1.9) * 0.012;
      root.rotation.x = Math.sin(time * 2.5) * 0.006 * Math.min(speed / 5, 1);
    },
  };
}
