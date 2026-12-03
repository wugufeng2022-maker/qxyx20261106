import * as THREE from 'three';
import { WEATHER, clearingAmount, smooth01 } from './game-mode.js';
export function createModeAtmosphere(scene, vehicle, sky) {
  const target = new THREE.Object3D();
  target.position.set(18, -0.3, 0);
  vehicle.add(target);
  const lamp = new THREE.SpotLight('#ffe1a7', 0, 32, 0.5, 0.72, 1.2);
  lamp.position.set(0.52, 1.1, 0);
  lamp.target = target;
  vehicle.add(lamp);
  const photoFill = new THREE.PointLight('#ffe4be', 0, 12, 1.5);
  scene.add(photoFill);
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(3, 18, 12),
    new THREE.MeshBasicMaterial({ color: '#dbe3d3', fog: false }),
  );
  moon.position.set(-105, 66, -110);
  sky.group.add(moon);
  moon.visible = false;
  const skyColors = new Map();
  sky.group.traverse((o) => {
    if (o.material?.color) skyColors.set(o.material, o.material.color.clone());
  });
  const color = new THREE.Color();
  return {
    update(session, state, story, { sun, ambientLight, renderer }) {
      const wander = session.config.loop,
        s = state.distance,
        storyBlend = smooth01((s - 10000) / 2500);
      const evening = smooth01((s - 13200) / 5700),
        arrival =
          story.phase === 'arrival' || story.phase === 'photo' ? smooth01(story.time / 7) : 0;
      let night = 0;
      if (wander) {
        const w = WEATHER[session.weather],
          clear = clearingAmount(session);
        night = w.night;
        scene.background.set(w.sky).lerp(color.set('#e4d9c0'), clear * 0.3);
        scene.fog.color.copy(scene.background);
        scene.fog.near = session.weather === 'mist' ? 24 + clear * 15 : 55;
        scene.fog.far = w.fog + clear * 35;
        ambientLight.color.set(w.light);
        ambientLight.groundColor.set(w.ground);
        ambientLight.intensity = w.ambient + clear * 0.15;
        sun.color.set(w.light).lerp(color.set('#ffe0ac'), clear * 0.5);
        sun.intensity = w.sun + clear * 0.6;
        renderer.toneMappingExposure = w.exposure;
      } else if (storyBlend) {
        night = evening * 0.3 + arrival * 0.65;
        scene.background
          .lerp(color.set('#e9c6a0'), storyBlend * (1 - night) * 0.72)
          .lerp(color.set('#424965'), night);
        scene.fog.color.copy(scene.background);
        ambientLight.intensity = THREE.MathUtils.lerp(2.1, 1.2, evening) * (1 - arrival * 0.45);
        ambientLight.color.set('#fff2d4').lerp(color.set('#d7b8a5'), evening * 0.8);
        sun.color.set('#fff0ce').lerp(color.set('#ffbf7a'), evening);
        sun.intensity = 3 - evening * 1.1 - arrival * 1.4;
        sun.position.y -= evening * 27;
        renderer.toneMappingExposure = 0.98 - evening * 0.1 - arrival * 0.09;
      }
      scene.environmentIntensity = 0.38 - night * 0.3;
      for (const [m, original] of skyColors)
        m.color
          .copy(original)
          .lerp(
            color.set(wander ? WEATHER[session.weather].sky : '#d3b29e'),
            wander ? 0.35 : evening * 0.55,
          )
          .lerp(color.set('#4a5672'), night * 0.85);
      moon.visible = night > 0.65;
      lamp.intensity = night > 0 ? night * 16 : 0;
      photoFill.position.set(
        vehicle.position.x - 3,
        vehicle.position.y + 2.5,
        vehicle.position.z + 3,
      );
      photoFill.intensity =
        !wander && ['arrival', 'photo'].includes(story.phase)
          ? smooth01((story.time - 7) / 2) * 4
          : 0;
      return night;
    },
  };
}
