import { farmTrackClearance } from './field-ride.js';
import { courtyardExcludes } from './start-courtyard.js';
import { tunnelExcludes } from './flower-tunnel.js';
import { catYardExcludes } from './village-cat-site.js';
import { orchardPathExcludes } from './orchard-walk.js';
import {
  centerAt,
  CHUNK_LENGTH,
  rng,
  isDryLand,
  pondViewingGap,
  lakeViewOpening,
  summitVista,
  extendedLandscapeAt,
  extendedWaterAt,
} from './route.js';
import { inDuckCorridor } from './duck-event.js';
import { inGrassZone, visibleGroundAt } from './grass-tumble.js';
import { plantInstances } from './vegetation.js';

// Finite itinerary, in absolute metres. No modulo/chunk-driven scenic cycles.
// Region identity still comes from route.js; these are the small scenes within it.
export const SCENIC_BEATS = Object.freeze(
  [
    [0, 'cream verge', 'flowers'],
    [180, 'deep avenue', 'grove'],
    [365, 'left meadow drifts', 'flowers'],
    [585, 'open grass shoulder', 'open'],
    [790, 'willows before water', 'grove'],
    [1010, 'lake window', 'water'],
    [1235, 'rose verge', 'flowers'],
    [1450, 'village garden', 'shrub'],
    [1675, 'quiet orchard edge', 'open'],
    [1900, 'green gate', 'grove'],
    [2115, 'fern shoulder', 'shrub'],
    [2345, 'high opening', 'open'],
    [2555, 'crest flowers', 'flowers'],
    [2780, 'downhill grove', 'grove'],
    [2980, 'pond window', 'water'],
    [3210, 'low blossom drift', 'flowers'],
    [3425, 'orchard entrance', 'grove'],
    [3640, 'orchard aisle', 'open'],
    [3865, 'orchard rose hedge', 'shrub'],
    [4090, 'orchard white verge', 'flowers'],
    [4310, 'wheat horizon', 'open'],
    [4545, 'wheat green margin', 'shrub'],
    [4770, 'wheat flower hollow', 'flowers'],
    [4990, 'wheat open bend', 'open'],
    [5220, 'river alders', 'grove'],
    [5445, 'river window', 'water'],
    [5670, 'river low bank', 'shrub'],
    [5900, 'river flower bank', 'flowers'],
    [6125, 'valley gate', 'grove'],
    [6350, 'valley clearing', 'open'],
    [6565, 'valley broadleaf vault', 'grove'],
    [6790, 'valley fern edge', 'shrub'],
    [7020, 'valley light', 'flowers'],
    [7245, 'terrace grass horizon', 'open'],
    [7470, 'terrace rose sweep', 'flowers'],
    [7695, 'terrace low scrub', 'shrub'],
    [7920, 'terrace small copse', 'grove'],
    [8145, 'ridge sky', 'open'],
    [8380, 'ridge low blossom', 'flowers'],
    [8605, 'ridge scrub saddle', 'shrub'],
    [8830, 'ridge wide horizon', 'open'],
    [9050, 'ridge sheltered copse', 'grove'],
    [9270, 'bay window', 'water'],
    [9495, 'bay flowering bank', 'flowers'],
    [9720, 'bay shelter', 'grove'],
    [9940, 'quiet last water', 'water'],
    [10160, 'beyond the ride', 'open'],
  ].map(([s, name, type], i) =>
    Object.freeze({ s, name, type, side: i % 3 === 0 ? -1 : 1, flower: i % 5, phase: i * 1.731 }),
  ),
);
const PRESETS = {
  flowers: { trees: 0.32, shrubs: 0.3, flowers: 1, spread: 16 },
  grove: { trees: 1, shrubs: 0.38, flowers: 0.2, spread: 9 },
  open: { trees: 0.07, shrubs: 0.09, flowers: 0.09, spread: 22 },
  shrub: { trees: 0.16, shrubs: 1, flowers: 0.4, spread: 12 },
  water: { trees: 0.1, shrubs: 0.14, flowers: 0.18, spread: 8 },
};
const smooth = (t) => t * t * (3 - 2 * t);
export function scenicProfile(s) {
  let i = 0;
  while (i < SCENIC_BEATS.length - 2 && s >= SCENIC_BEATS[i + 1].s) i++;
  const a = SCENIC_BEATS[i],
    b = SCENIC_BEATS[i + 1],
    t = smooth(Math.max(0, Math.min(1, (s - a.s) / (b.s - a.s))));
  const out = {
    beat: i,
    name: a.name,
    flower: a.flower,
    nextFlower: b.flower,
    flowerMix: t,
    phase: a.phase * (1 - t) + b.phase * t,
  };
  for (const key of ['trees', 'shrubs', 'flowers', 'spread'])
    out[key] = PRESETS[a.type][key] * (1 - t) + PRESETS[b.type][key] * t;
  out.bias = a.side * (1 - t) + b.side * t;
  return out;
}
// Shared exclusion for new vegetation, with a radius for large crowns. The old
// encounter footprints stay open; the grass resting strip gets an extra margin.
export function scenicClear(x, s, radius = 0) {
  if (
    !farmTrackClearance(x, s, radius) ||
    courtyardExcludes(x, s, radius) ||
    catYardExcludes(x, s, radius) ||
    tunnelExcludes(x, s, radius) ||
    orchardPathExcludes(x, s, radius)
  )
    return false;
  const d = x - centerAt(s),
    margin = radius * 1.2;
  if (Math.abs(d) < 3.1 + margin || (inGrassZone(s) && Math.abs(d) < 5.5 + margin)) return false;
  for (const at of [s - radius, s, s + radius]) {
    if (inGrassZone(at) && Math.abs(x - centerAt(at)) < 5.5 + margin) return false;
    if (!isDryLand(x, at) || pondViewingGap(x, at) || inDuckCorridor(x, at, margin)) return false;
    const dx = x - centerAt(at);
    if (at > 1040 - radius && at < 1216 + radius && dx > 2.2 - radius && dx < 5.6 + radius)
      return false;
  }
  const w = extendedWaterAt(s);
  if (w && w.strength > 0.1 && d > 0 && d < w.offset + w.halfWidth + radius + 3) return false;
  return true;
}
export function scenicFlowerWeight(s, side, d) {
  const p = scenicProfile(s);
  // Broad slanted ribbons, scalloped islands, and gaps follow world coordinates.
  const ribbon = 8 + Math.sin(s * 0.017 + p.phase) * 4 + p.bias * side * 3;
  const wave = 0.5 + 0.5 * Math.sin(s * 0.049 + side * 2.1 + d * 0.29);
  return (
    p.flowers *
    Math.max(0.05, 1 - Math.abs(d - ribbon) / p.spread) *
    (0.22 + wave * 0.78) *
    (1 + side * p.bias * 0.45)
  );
}
// Set the foot against the actual triangulated terrain. A small sampled root
// footprint prevents an uphill root floating beside the centre contact point.
export function scenicPlantBase(x, s, radius = 0) {
  let y = visibleGroundAt(x, s);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    y = Math.min(y, visibleGroundAt(x + Math.cos(a) * radius, s + Math.sin(a) * radius));
  }
  return y - 0.025;
}
export function scenicPlants(index) {
  const random = rng(7831 + index * 19237),
    trees = [],
    shrubs = [],
    flowers = [];
  for (let i = 0; i < 150; i++) {
    const s = (index + random()) * CHUNK_LENGTH,
      p = scenicProfile(s),
      e = extendedLandscapeAt(s),
      side = i % 2 ? 1 : -1;
    const ridge = e.ridge || 0,
      wheat = e.wheat || 0;
    const shrub = i % 3 !== 0,
      h = shrub ? 0.55 + random() * 0.75 : (3.8 + random() * 2.8) * (1 - ridge * 0.48);
    const width = shrub ? h * 1.7 : h;
    const d = shrub ? 6.7 + random() * 18 : 10 + random() * 26,
      x = centerAt(s) + side * d;
    const density =
      (shrub ? p.shrubs * 0.4 : p.trees * 0.47) *
      (1 + side * p.bias * 0.55) *
      (1 - wheat * 0.75) *
      (1 - ridge * 0.55) *
      (1 - summitVista(s) * (shrub ? 0.24 : 0.91));
    if (
      random() > density ||
      !scenicClear(x, s, width * 0.57) ||
      (!shrub && lakeViewOpening(x, s, width * 0.57))
    )
      continue;
    (shrub ? shrubs : trees).push({
      pos: [x, scenicPlantBase(x, s, width * (shrub ? 0.28 : 0.045)), -s],
      scale: [width, h, width],
      rot: [0, random() * 6.28, 0],
      color: shrub
        ? ['#b1bd91', '#a9bc88', '#c3c79c'][i % 3]
        : ['#a8bf94', '#b8c99b', '#96b195'][i % 3],
    });
  }
  // Lower-budget flower islands supplement the sparse back-half regions, while
  // retaining the wheat/river/woodland setting and generous sky on the ridge.
  if (index * CHUNK_LENGTH >= 3250)
    for (let i = 0; i < 500; i++) {
      const s = (index + random()) * CHUNK_LENGTH,
        p = scenicProfile(s),
        side = i % 2 ? 1 : -1,
        d = 4.5 + random() * 19,
        x = centerAt(s) + side * d,
        e = extendedLandscapeAt(s);
      if (
        random() > scenicFlowerWeight(s, side, d) * (0.25 + e.terraces * 0.5 + e.bay * 0.2) ||
        !scenicClear(x, s, 0.4)
      )
        continue;
      const h = (0.26 + random() * 0.32) * (1 - e.ridge * 0.35);
      flowers.push({
        kind: random() < p.flowerMix ? p.nextFlower : p.flower,
        pos: [x, scenicPlantBase(x, s, h * 0.12), -s],
        scale: [h, h, h],
        rot: [0, random() * 6.28, 0],
        color: '#fff3df',
      });
    }
  return { trees, shrubs, flowers };
}
// Short, asymmetric verge scenes between the established landmarks. Each row has
// a different silhouette, palette and setback. Stations without a row already
// have a set piece such as the village arbor, duck pond, creek or forest glade.
const VERGE_SCENES = [
  [390, -1, 38, 7, 'cream'],
  [566, 1, 42, 9, 'silvery'],
  [824, -1, 35, 6, 'blue'],
  [1243, -1, 30, 7, 'rose'],
  [1718, 1, 42, 9, 'silvery'],
  [1948, 1, 31, 6, 'cream'],
  [2156, -1, 39, 8, 'fern'],
  [2374, 1, 42, 8, 'silvery'],
  [2710, -1, 50, 8, 'blue'],
  [3188, 1, 38, 7, 'cream'],
  [3409, -1, 46, 8, 'fern'],
  [3868, 1, 57, 8, 'rose'],
  [4078, -1, 48, 6, 'cream'],
  [4548, 1, 65, 6, 'silvery'],
  [4772, -1, 56, 6, 'blue'],
  [4992, 1, 61, 6, 'cream'],
  [5215, -1, 47, 7, 'fern'],
  [5672, -1, 55, 6, 'silvery'],
  [5898, -1, 49, 6, 'rose'],
  [6260, -1, 40, 6, 'fern'],
  [7468, -1, 66, 7, 'blue'],
  [7687, 1, 44, 7, 'silvery'],
  [7932, -1, 50, 8, 'fern'],
  [8369, 1, 66, 8, 'cream'],
  [8609, -1, 51, 6, 'silvery'],
  [9062, 1, 50, 8, 'fern'],
  [9286, -1, 60, 7, 'blue'],
  [9504, -1, 57, 7, 'rose'],
  [9734, -1, 42, 7, 'cream'],
  [9940, -1, 44, 8, 'silvery'],
];
const VERGE_PLANTS = {
  cream: {
    soil: [0.08, 0.055, 0.014],
    flower: 1,
    grass: '#bbc891',
    bloom: '#fff5cc',
    height: 0.45,
    cover: 0.62,
  },
  rose: {
    soil: [-0.045, 0.024, 0.047],
    flower: 3,
    grass: '#a6bd8d',
    bloom: '#f2b6c7',
    height: 0.55,
    cover: 0.74,
  },
  blue: {
    soil: [-0.14, 0.035, 0.14],
    flower: 4,
    grass: '#9ebca5',
    bloom: '#c5d5ff',
    height: 0.51,
    cover: 0.66,
  },
  silvery: { soil: [0.04, 0.068, 0.095], grass: '#c1c99c', height: 0.66, cover: 0.8 },
  fern: { soil: [-0.15, -0.045, -0.025], grass: '#8da976', height: 0.56, cover: 0.83 },
};
export function vergeSceneAt(s) {
  const site = VERGE_SCENES.find(([at, , length]) => Math.abs(s - at) < length);
  if (!site) return null;
  const [at, side, length, setback, kind] = site;
  const t = Math.abs(s - at) / length;
  return { side, setback, kind, strength: 1 - smooth(t), soil: VERGE_PLANTS[kind].soil };
}
export function scenicVerge(index) {
  const grass = [],
    flowers = [],
    start = index * CHUNK_LENGTH;
  if (
    !VERGE_SCENES.some(
      ([at, , length]) => at + length > start && at - length < start + CHUNK_LENGTH,
    )
  )
    return { grass, flowers };
  const random = rng(index * 2239 + 587);
  for (let i = 0; i < 120; i++) {
    const s = start + random() * CHUNK_LENGTH,
      site = vergeSceneAt(s);
    if (!site) continue;
    const style = VERGE_PLANTS[site.kind],
      side = i % 7 === 0 ? -site.side : site.side;
    const d =
      site.setback + (random() - 0.28) * (2.9 + site.strength * 4.7) + 1.05 * Math.sin(s * 0.13);
    const x = centerAt(s) + side * d;
    if (
      random() > site.strength * style.cover * (side === site.side ? 1 : 0.36) ||
      !scenicClear(x, s, 0.6)
    )
      continue;
    const bloom = style.flower !== undefined && random() > 0.34;
    const h = style.height * (0.65 + random() * 0.63);
    const weight = bloom ? h * 1.12 : h * 0.78;
    const p = {
      pos: [x, scenicPlantBase(x, s, 0.09), -s],
      scale: [weight, h, weight],
      rot: [0, random() * Math.PI * 2, 0],
      color: bloom ? style.bloom : style.grass,
    };
    if (bloom) flowers.push({ ...p, kind: style.flower });
    else grass.push(p);
  }
  return { grass, flowers };
}
export function addScenicRhythm(group, index) {
  const plants = scenicPlants(index),
    verge = scenicVerge(index);
  plants.flowers.push(...verge.flowers);
  plantInstances(group, 'Grass_Large_Extruded', verge.grass);
  plantInstances(group, 'MeadowBroadleaf', plants.trees);
  plantInstances(group, 'MeadowShrub', plants.shrubs);
  for (let i = 0; i < 5; i++)
    plantInstances(
      group,
      `Flower_${i + 1}_Clump`,
      plants.flowers.filter((p) => p.kind === i),
    );
  group.userData.scenicBeat = scenicProfile(index * CHUNK_LENGTH + 32).name;
}
