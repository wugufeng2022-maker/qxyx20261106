import * as THREE from 'three';
import { centerAt, heightAt, roadHalfWidthAt, roadRelief, slopeAt, tangentAt } from './route.js';
import { visibleGroundAt } from './grass-tumble.js';
import { FIELD_RIDE, RIDER_RUNOUT, fieldLane, runoutLane } from './field-ride.js';
import { createRider } from './rider.js';

export const PASSING_START = 1968;
const passingSpeed = 12.9;
export function createPassingRide() {
  return { status: 'unseen', side: -1, stations: [], mergeAt: [null, null] };
}
export function updatePassingRide(event, { started, paused, distance, lane, dt }) {
  if (!started || paused) return;
  if (event.status === 'unseen' && distance >= PASSING_START) {
    if (distance > 2025) {
      event.status = 'done';
      return;
    }
    event.status = 'passing';
    event.side = lane < -0.65 ? 1 : -1;
    event.stations = [distance - 22, distance - 37];
  }
  if (event.status !== 'passing') return;
  event.stations = event.stations.map((s) => s + passingSpeed * dt);
  for (let i = 0; i < 2; i++) {
    if (event.mergeAt[i] === null && event.stations[i] - distance >= 16)
      event.mergeAt[i] = event.stations[i];
  }
  if (event.stations[(event.count ?? 2) - 1] > distance + RIDER_RUNOUT) event.status = 'done';
}

export function passingLane(event, i, s = event.stations[i]) {
  return runoutLane(
    s,
    event.mergeAt[i],
    event.side * (2.65 + i * 0.12),
    event.side * (0.68 + i * 0.1),
  );
}

export function passingViewWeight(event, distance) {
  if (event.status !== 'passing') return 0;
  const near = THREE.MathUtils.smoothstep(event.stations[0] - distance, -16, -5);
  const ahead = THREE.MathUtils.smoothstep(
    event.stations[(event.count ?? 2) - 1] - distance,
    24,
    48,
  );
  return near * (1 - ahead);
}

export function createPassingRiders(scene, sourceBike) {
  const group = new THREE.Group();
  group.name = 'Two passing cyclists';
  group.visible = false;
  scene.add(group);
  const riders = ['#347376', '#894773'].map((color, i) => {
    const bike = sourceBike.clone(true);
    bike.getObjectByName('Steering__Honey_wicker')?.removeFromParent();
    group.add(bike);
    const rig = createRider(bike, { style: i ? 'touring' : 'sprinter' });
    bike.getObjectByName('Soft terracotta T-shirt').material.color.set(color);
    bike.getObjectByName('Trouser seat').material.color.set(i ? '#445668' : '#627777');
    bike.getObjectByName('Simple daypack').visible = false;
    for (const name of ['Shoulder strap', 'Strap adjuster']) {
      for (const mesh of bike.getObjectsByProperty('name', name)) mesh.visible = false;
    }
    const wheels = ['Wheel_Rear', 'Wheel_Front'].map((name) => bike.getObjectByName(name));
    const crank = bike.getObjectByName('Crank'),
      pedals = ['Pedal_Left', 'Pedal_Right'].map((name) => bike.getObjectByName(name));
    const materials = new Map();
    bike.traverse((mesh) => {
      if (!mesh.isMesh) return;
      if (!materials.has(mesh.material)) materials.set(mesh.material, mesh.material.clone());
      mesh.material = materials.get(mesh.material);
      if (mesh.material.name === 'Enamel · sage green')
        mesh.material.color.set(i ? '#aa493b' : '#3f7287');
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    });
    let lastEvent,
      lastStation,
      phase = i * 1.7;
    return {
      update(event, distance, time, field) {
        const s = event.stations[i],
          gap = s - distance;
        bike.visible = gap > -62 && gap < RIDER_RUNOUT && !(field && i === 0 && event.leaderGone);
        const traveled = lastEvent === event ? Math.max(0, s - lastStation) : 0;
        lastStation = s;
        lastEvent = event;
        if (!bike.visible) return;
        const laneAt = (at) =>
          field ? fieldLane(at, i, event.mergeAt) : passingLane(event, i, at);
        const lane = laneAt(s),
          x = centerAt(s) + lane;
        const branch = field && i === 1 && s >= FIELD_RIDE.fork;
        const roadEdge = roadHalfWidthAt(s);
        const roadBlend =
          1 - THREE.MathUtils.smoothstep(Math.abs(lane), roadEdge - 0.12, roadEdge + 0.22);
        const terrain = visibleGroundAt(x, s) + 0.002;
        const y =
          roadBlend > 0
            ? THREE.MathUtils.lerp(terrain, heightAt(s) + roadRelief(s, lane) + 0.02, roadBlend)
            : terrain;
        bike.position.set(x, y, -s);
        const dx = tangentAt(s) + laneAt(s + 0.5) - laneAt(s - 0.5);
        const grade = branch
          ? visibleGroundAt(x + dx * 0.5, s + 0.5) - visibleGroundAt(x - dx * 0.5, s - 0.5)
          : slopeAt(s);
        bike.rotation.set(0, Math.atan2(1, dx), Math.atan(grade / Math.hypot(1, dx)), 'YXZ');
        const wheel = -(s - PASSING_START) / 0.365;
        const coast = branch
          ? THREE.MathUtils.smoothstep(s, FIELD_RIDE.fork - 1, FIELD_RIDE.fork + 13)
          : 0;
        phase -= (traveled / 0.365) * (i ? 0.38 : 0.3) * (1 - coast);
        for (const node of wheels) node.rotation.z = wheel;
        crank.rotation.z = phase;
        for (const pedal of pedals) pedal.rotation.z = -phase;
        const dismount = branch
          ? THREE.MathUtils.smoothstep(s, FIELD_RIDE.barn - 2, FIELD_RIDE.barn)
          : 0;
        const glance =
          field && i
            ? THREE.MathUtils.smoothstep(s, FIELD_RIDE.fork - 17, FIELD_RIDE.fork - 3) *
              (1 - THREE.MathUtils.smoothstep(s, FIELD_RIDE.fork + 4, FIELD_RIDE.fork + 20))
            : 0;
        rig.update(phase, 0, time, field ? event.speeds[i] : passingSpeed, dismount, 0, 0, glance);
      },
    };
  });
  return {
    update(passing, distance, time, fieldRide) {
      const field = fieldRide.status === 'riding';
      const event = field ? fieldRide : passing;
      group.visible = field || event.status === 'passing';
      if (group.visible) for (const rider of riders) rider.update(event, distance, time, field);
    },
  };
}
