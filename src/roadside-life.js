import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { centerAt, groundAt, isDryLand, landscapeAt, rng } from './route.js';
import { visibleGroundAt } from './grass-tumble.js';

// Keep the existing invitations and their approach clear. These animals never
// become an encounter, change riding input, or cross the road.
const QUIET_REACHES = [
  [850, 1250],
  [1280, 1770],
  [3470, 3700],
  [4140, 4460],
  [12750, 13100],
  [16900, 17450],
  [18700, 20480],
];
const smooth = (value) => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};
const maxGroups = 3;

function birdVariation(site, animal) {
  const phase = site.phase + animal * 2.399963;
  return {
    s: [0, 1.35, -0.85][animal % 3] + Math.sin(phase) * 0.24,
    d: 0.18 + (Math.cos(phase) + 1) * 0.31,
    heading: Math.sin(phase) * 0.65,
    pace: 0.94 + 0.08 * Math.sin(phase),
    scale: 0.89 + (0.1 * (Math.cos(phase * 0.8) + 1)) / 2,
  };
}

// Coasting quietly lets the player watch. A fast approach alarms animals earlier.
export function roadsideStartled(site, state) {
  const speed = Math.max(0, Math.min(9, Number(state.speed) || 0)),
    radius = 6.5 + speed * 2;
  const x = centerAt(state.distance) + (Number(state.lane) || 0),
    animalX = centerAt(site.s) + site.side * site.offset;
  return state.distance <= site.s + 12 && Math.hypot(state.distance - site.s, x - animalX) < radius;
}

function safeSite(site) {
  // Check the full footprint and the escape corridor, including the outer bird.
  for (let ds = -2; ds <= 29; ds += 2)
    for (const d of [site.offset - 0.35, site.offset + 1, site.offset + 2.6]) {
      const s = site.s + ds,
        x = centerAt(s) + site.side * d;
      if (!isDryLand(x, s)) return false;
      if (Math.abs(groundAt(x, s) - groundAt(centerAt(s) + site.side * site.offset, s)) > 0.9)
        return false;
    }
  return true;
}

export function roadsidePlan() {
  const random = rng(67219),
    sites = [];
  const candidates = [
    { s: 482, kind: 'birds', side: 1, count: 3 },
    { s: 622, kind: 'pheasant', side: -1, count: 1 },
  ];
  for (let s = 622 + 180 + random() * 120; s < 18700; s += 180 + random() * 120)
    candidates.push({ s });
  for (const candidate of candidates) {
    const s = candidate.s,
      landscape = landscapeAt(s);
    if (QUIET_REACHES.some(([a, b]) => s >= a - 30 && s <= b + 30)) continue;
    const open =
      (landscape.meadow || 0) +
      (landscape.wheat || 0) +
      (landscape.terraces || 0) +
      (landscape.orchard || 0);
    const kind = candidate.kind || (open > 0.35 && random() < 0.68 ? 'pheasant' : 'birds');
    const side = candidate.side || (random() < 0.5 ? -1 : 1);
    const site = {
      id: `roadside-${Math.round(s)}`,
      s,
      kind,
      side,
      count: candidate.count || (kind === 'pheasant' ? 1 : 2 + Number(random() > 0.55)),
      offset: candidate.s === 622 ? 4.6 : 4.6 + random() * 0.95,
      phase: random() * Math.PI * 2,
      alertDelay: 0.9 + random() * 0.65,
      pace: 0.85 + random() * 0.3,
      nightVisible: kind === 'pheasant' || random() > 0.65,
    };
    if (!safeSite(site)) {
      site.side *= -1;
      if (!safeSite(site)) continue;
    }
    sites.push(Object.freeze(site));
  }
  return Object.freeze(sites);
}

// Null reaction time means feeding. Each site receives one reaction timestamp
// per visit, so waiting beside it never restarts the escape animation.
export function roadsidePose(site, elapsed, reactedAt = null, animal = 0) {
  const reacting = reactedAt !== null,
    age = reacting ? Math.max(0, elapsed - reactedAt) : 0;
  const flee = reacting ? Math.max(0, age - site.alertDelay - animal * 0.16) : 0;
  const birds = site.kind === 'birds';
  const variation = birds ? birdVariation(site, animal) : { s: 0, d: 0, heading: 0, pace: 1 };
  const duration = birds ? 8.5 : 10.5;
  const travel = birds
    ? Math.min(27, flee * 3.4 * variation.pace)
    : Math.min(25, (flee - 0.7 * (1 - Math.exp(-flee / 0.7))) * 3.2 * site.pace);
  const s = site.s + variation.s + travel;
  const outward = (birds ? 2 : 1.5) * smooth(flee / 5);
  const d = site.offset + variation.d + outward;
  const x = centerAt(s) + site.side * d;
  const lift = birds
    ? smooth(flee / 1.1) * (1.6 + Math.min(3.3, flee * 0.42))
    : 0.025 * Math.sin(flee * 18) ** 2 * smooth(flee);
  const ground = visibleGroundAt(x, s);
  const xAhead = centerAt(s + 0.2) + site.side * (d + 0.01 * smooth(flee));
  const peck =
    Math.max(0, Math.sin((reacting ? reactedAt : elapsed) * 1.4 + site.phase + animal)) ** 8 *
    (reacting ? 1 - smooth(age / 0.45) : 1);
  const restingHeading =
    Math.PI + site.side * (0.35 + Math.sin(site.phase) * 0.25) + variation.heading;
  const escapeHeading = Math.atan2(xAhead - x, -0.2);
  const turn = Math.atan2(
    Math.sin(escapeHeading - restingHeading),
    Math.cos(escapeHeading - restingHeading),
  );
  return {
    x,
    y: ground + 0.015 + lift,
    z: -s,
    s,
    d,
    visible: !reacting || flee < duration,
    opacity: 1 - smooth((flee - duration + 2) / 2),
    heading: restingHeading + turn * smooth(age / 0.8),
    stage: !reacting ? 'feeding' : flee <= 0 ? 'alert' : birds ? 'flying' : 'running',
    peck,
    stride: flee * 15 * site.pace,
    wingFold: birds ? 1.35 * (1 - smooth(flee / 0.38)) : 0,
    flap: birds ? Math.sin(flee * 24 + animal) * 0.95 * smooth(flee / 0.38) : 0,
  };
}

function makeGroup(site) {
  const root = new THREE.Group();
  root.name = site.kind === 'pheasant' ? 'Roadside pheasant' : 'Roadside rising songbirds';
  root.userData.roadsideSite = site;
  const sphere = new THREE.SphereGeometry(1, 12, 8),
    cone = new THREE.ConeGeometry(1, 1, 8),
    cylinder = new THREE.CylinderGeometry(1, 1, 1, 7);
  const colors =
    site.kind === 'pheasant'
      ? {
          body: '#97532e',
          wing: '#b88148',
          dark: '#493e2c',
          head: '#285247',
          red: '#b64232',
          collar: '#e3d9b5',
          tail: '#a78856',
          beak: '#c5aa70',
          feet: '#887d5b',
        }
      : {
          body: '#97816a',
          wing: '#7e705e',
          dark: '#343d35',
          head: '#716756',
          red: '#8c8873',
          collar: '#dbccb0',
          tail: '#777764',
          beak: '#b7a268',
          feet: '#7c7967',
        };
  const materials = Object.fromEntries(
    Object.entries(colors).map(([key, color]) => [
      key,
      new THREE.MeshStandardMaterial({ color, roughness: 0.9 }),
    ]),
  );
  root.userData.ownedGeometries = [sphere, cone, cylinder];
  root.userData.ownedMaterials = Object.values(materials);
  function mesh(parent, geometry, material, position, scale) {
    const object = new THREE.Mesh(geometry, materials[material]);
    object.position.set(...position);
    object.scale.set(...scale);
    object.castShadow = true;
    parent.add(object);
    return object;
  }
  function mergeStaticChildren(parent, movingMeshes) {
    const batches = new Map();
    for (const child of parent.children) {
      if (!child.isMesh || movingMeshes.has(child)) continue;
      if (!batches.has(child.material)) batches.set(child.material, []);
      batches.get(child.material).push(child);
    }
    for (const [material, children] of batches) {
      if (children.length < 2) continue;
      const pieces = children.map((child) => {
        child.updateMatrix();
        return child.geometry.clone().applyMatrix4(child.matrix);
      });
      const geometry = mergeGeometries(pieces, false);
      for (const piece of pieces) piece.dispose();
      if (!geometry) continue;
      root.userData.ownedGeometries.push(geometry);
      const merged = new THREE.Mesh(geometry, material);
      merged.castShadow = true;
      merged.name = 'Merged roadside plumage';
      parent.add(merged);
      for (const child of children) parent.remove(child);
    }
  }
  const actors = [];
  for (let i = 0; i < site.count; i++) {
    const body = new THREE.Group();
    root.add(body);
    if (site.kind === 'birds') body.scale.setScalar(birdVariation(site, i).scale);
    const head = new THREE.Group(),
      legs = [],
      wings = [];
    body.add(head);
    if (site.kind === 'pheasant') {
      mesh(body, sphere, 'body', [0, 0.37, 0], [0.19, 0.22, 0.34]);
      head.position.set(0, 0.42, 0.23);
      mesh(head, sphere, 'head', [0, 0.13, 0.01], [0.075, 0.17, 0.085]);
      mesh(head, sphere, 'head', [0, 0.29, 0.035], [0.105, 0.105, 0.115]);
      mesh(head, cylinder, 'collar', [0, 0.09, 0.012], [0.08, 0.032, 0.087]);
      const beak = mesh(head, cone, 'beak', [0, 0.27, 0.17], [0.042, 0.12, 0.035]);
      beak.rotation.x = Math.PI / 2;
      for (const side of [-1, 1]) {
        mesh(head, sphere, 'red', [side * 0.091, 0.29, 0.065], [0.024, 0.064, 0.065]);
        mesh(head, sphere, 'dark', [side * 0.109, 0.31, 0.08], [0.012, 0.014, 0.014]);
        wings.push(mesh(body, sphere, 'wing', [side * 0.16, 0.38, -0.04], [0.065, 0.14, 0.26]));
        for (let bar = 0; bar < 4; bar++)
          mesh(
            body,
            sphere,
            'dark',
            [side * 0.207, 0.4 - bar * 0.026, -0.15 + bar * 0.06],
            [0.009, 0.01, 0.08],
          ).rotation.x = -0.55;
        const leg = new THREE.Group();
        leg.position.set(side * 0.075, 0.22, 0.03);
        body.add(leg);
        mesh(leg, cylinder, 'feet', [0, -0.1, 0], [0.014, 0.2, 0.014]);
        mesh(leg, sphere, 'feet', [0, -0.2, 0.025], [0.025, 0.012, 0.07]);
        legs.push(leg);
      }
      for (const side of [-1, 0, 1]) {
        const feather = mesh(
          body,
          sphere,
          'tail',
          [side * 0.036, 0.43, -0.66],
          [0.034, 0.022, 0.52],
        );
        feather.rotation.x = -0.16;
        feather.rotation.y = side * 0.055;
        for (let bar = 0; bar < 6; bar++)
          mesh(
            body,
            sphere,
            'dark',
            [side * 0.036, 0.45 + bar * 0.013, -0.36 - bar * 0.12],
            [0.038, 0.009, 0.015],
          );
      }
    } else {
      mesh(body, sphere, 'body', [0, 0.14, 0], [0.1, 0.13, 0.18]);
      mesh(body, sphere, 'collar', [0, 0.15, 0.07], [0.082, 0.1, 0.12]);
      head.position.set(0, 0.27, 0.1);
      mesh(head, sphere, 'head', [0, 0, 0], [0.077, 0.078, 0.082]);
      const beak = mesh(head, cone, 'beak', [0, -0.005, 0.1], [0.02, 0.07, 0.022]);
      beak.rotation.x = Math.PI / 2;
      mesh(body, sphere, 'tail', [0, 0.13, -0.22], [0.055, 0.025, 0.14]).rotation.x = -0.2;
      for (const side of [-1, 1]) {
        mesh(head, sphere, 'dark', [side * 0.065, 0.017, 0.039], [0.011, 0.011, 0.011]);
        mesh(body, sphere, 'feet', [side * 0.036, 0.012, 0.025], [0.014, 0.018, 0.045]);
        const wing = new THREE.Group();
        wing.name = `Roadside songbird wing ${side}`;
        wing.position.set(side * 0.08, 0.18, -0.03);
        body.add(wing);
        mesh(wing, sphere, 'wing', [side * 0.12, 0, -0.035], [0.17, 0.025, 0.13]);
        wings.push(wing);
      }
    }
    // Merge only static siblings of the same material. The head/leg parents and
    // the wing pivots remain independent, so animation does not need extra rigs.
    const movingMeshes = new Set(wings.filter((wing) => wing.isMesh));
    for (const parent of [body, head, ...legs]) mergeStaticChildren(parent, movingMeshes);
    actors.push({ body, head, legs, wings });
  }
  return { root, actors, site, reactedAt: null };
}

function disposeGroup(group) {
  group.root.removeFromParent();
  for (const geometry of group.root.userData.ownedGeometries) geometry.dispose();
  for (const material of group.root.userData.ownedMaterials) material.dispose();
}

export function createRoadsideLife(scene) {
  const groups = new Map(),
    visited = new Set();
  let plan = [],
    previousDistance = null,
    previousLap = null,
    disposed = false;
  const counts = { groups: 0, animals: 0, pheasants: 0, birds: 0 };
  function clear() {
    for (const group of groups.values()) disposeGroup(group);
    groups.clear();
    visited.clear();
  }
  function stats() {
    return { ...counts };
  }
  return {
    stats,
    observationTarget(distance) {
      let nearest = null,
        best = Infinity;
      for (const group of groups.values()) {
        const gap = group.site.s - distance;
        if (group.reactedAt !== null || gap < 0 || gap > 24 || gap >= best) continue;
        const body = group.actors[0].body;
        if (!body.visible) continue;
        best = gap;
        nearest = {
          x: body.position.x,
          y: body.position.y + 0.4,
          z: body.position.z,
          side: group.site.side,
        };
      }
      return nearest;
    },
    update(state, elapsed, { night = 0, lap = 0 } = {}) {
      if (disposed || !state.started || state.paused) return stats();
      const seek =
        previousDistance !== null &&
        (state.distance < previousDistance - 10 ||
          Math.abs(state.distance - previousDistance) > 85);
      if (!plan.length || previousLap !== lap || seek) {
        clear();
        plan = roadsidePlan();
      }
      previousDistance = state.distance;
      previousLap = lap;
      for (const [id, group] of groups)
        if (group.site.s < state.distance - 65 || group.site.s > state.distance + 145) {
          disposeGroup(group);
          groups.delete(id);
        }
      for (const site of plan) {
        if (groups.size >= maxGroups) break;
        if (
          groups.has(site.id) ||
          visited.has(site.id) ||
          site.s < state.distance - 30 ||
          site.s > state.distance + 125 ||
          (night > 0.65 && !site.nightVisible)
        )
          continue;
        const group = makeGroup(site);
        groups.set(site.id, group);
        scene.add(group.root);
      }
      counts.groups = groups.size;
      counts.animals = 0;
      counts.pheasants = 0;
      counts.birds = 0;
      for (const group of groups.values()) {
        const { site } = group;
        let opacity = 1;
        // Start with a short readable feeding beat even when previewing at 600 m.
        if (group.reactedAt === null && roadsideStartled(site, state)) {
          group.reactedAt = elapsed;
          visited.add(site.id);
        }
        for (let i = 0; i < group.actors.length; i++) {
          const actor = group.actors[i],
            pose = roadsidePose(site, elapsed, group.reactedAt, i);
          opacity = Math.min(opacity, pose.opacity);
          actor.body.visible = pose.visible;
          actor.body.position.set(pose.x, pose.y, pose.z);
          actor.body.rotation.y = pose.heading;
          actor.head.rotation.x = pose.peck * (site.kind === 'pheasant' ? 1.7 : 0.85);
          actor.head.rotation.y =
            pose.stage === 'alert' ? site.side * 0.3 : Math.sin(elapsed * 0.6 + site.phase) * 0.12;
          actor.legs.forEach((leg, j) => {
            leg.rotation.x =
              pose.stage === 'running' ? Math.sin(pose.stride + j * Math.PI) * 0.65 : 0;
          });
          actor.wings.forEach((wing, j) => {
            const side = j ? 1 : -1;
            // At rest the feathers fold toward the tail in the horizontal plane.
            // They open gradually before the first full downstroke, above ground.
            wing.rotation.y = site.kind === 'birds' ? side * pose.wingFold : 0;
            wing.rotation.z = site.kind === 'birds' ? side * pose.flap : 0;
          });
          if (pose.visible) {
            counts.animals++;
            counts[site.kind === 'birds' ? 'birds' : 'pheasants']++;
          }
        }
        if (opacity < 1)
          for (const material of group.root.userData.ownedMaterials) {
            if (!material.transparent) {
              material.transparent = true;
              material.needsUpdate = true;
            }
            material.opacity = opacity;
          }
      }
      return stats();
    },
    dispose() {
      clear();
      disposed = true;
      for (const key of Object.keys(counts)) counts[key] = 0;
    },
  };
}
