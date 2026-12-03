import { centerAt, groundAt, heightAt, rng, CHUNK_LENGTH } from './route.js';

const hash = (x, y) => {
  const a = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return a - Math.floor(a);
};
const smooth = (t) => t * t * (3 - 2 * t);
export function habitatNoise(x, y) {
  const a = Math.floor(x),
    b = Math.floor(y),
    u = smooth(x - a),
    v = smooth(y - b);
  const lower = hash(a, b) * (1 - u) + hash(a + 1, b) * u,
    upper = hash(a, b + 1) * (1 - u) + hash(a + 1, b + 1) * u;
  return lower * (1 - v) + upper * v;
}
export function storyPlanting(index, { town = false } = {}) {
  const start = index * CHUNK_LENGTH,
    random = rng(index * 731 + 42),
    grass = [[], []],
    flowers = [[], [], []],
    trees = [[], [], []],
    reeds = [[], []];
  for (let i = 0; i < 1050; i++) {
    const s = start + random() * CHUNK_LENGTH,
      side = random() < 0.57 ? 1 : -1,
      d = side * (3.15 + random() ** 1.25 * 29),
      x = centerAt(s) + d,
      y = groundAt(x, s);
    if (y < heightAt(s) - 0.75) continue;
    const mass = habitatNoise(s / 27, d / 11),
      detail = habitatNoise(s / 7 + 15, d / 4);
    if (random() > 0.18 + mass * 0.7 + detail * 0.1) continue;
    const tall = mass > 0.48 && Math.abs(d) > 5.5 && random() < 0.24,
      h = (tall ? 0.32 : 0.13) + mass * 0.2 + random() * (tall ? 0.24 : 0.1);
    const width = h * (0.8 + random() * 0.43),
      color = ['#bdca99', '#a5b88d', '#c8cc9d'][Math.floor(mass * 2.99)];
    const p = {
      pos: [x, y, -s],
      scale: [width, h, width * (0.82 + random() * 0.3)],
      rot: [(random() - 0.5) * 0.08, random() * 6.28, (random() - 0.5) * 0.1],
      color,
    };
    grass[tall ? 1 : 0].push(p);
    if (detail > 0.58 && i % 13 === 0 && Math.abs(d) < 20) {
      const f = 0.19 + mass * 0.17 + random() * 0.13;
      flowers[Math.floor(random() * 3)].push({ ...p, scale: [f * 0.85, f, f], color: '#efeddb' });
    }
    if (s < 13600 && Math.abs(d) > 7 && mass > 0.45 && i % 3 === 0) {
      const rh = 0.68 + mass * 0.5 + random() * 0.3;
      reeds[i % 2].push({
        pos: [x, y, -s],
        scale: [0.8 + random() * 0.45, rh, 0.8 + random() * 0.4],
        rot: [0, random() * 6.28, (random() - 0.5) * 0.11],
        color: mass > 0.62 ? '#b0b891' : '#909e77',
      });
    }
  }
  // Groves are aligned in world space across chunk seams. Some cells remain
  // open, and juveniles belong to a group rather than a uniform mini-tree lawn.
  for (
    let cell = Math.floor((start - 24) / 96);
    cell <= Math.floor((start + CHUNK_LENGTH + 24) / 96);
    cell++
  ) {
    const r = rng(cell * 919 + 291);
    if (r() < 0.22) continue;
    const mid = cell * 96 + 25 + r() * 46,
      setback = 13 + r() * 28,
      count = 3 + Math.floor(r() * 4);
    for (let i = 0; i < count; i++) {
      const s = mid + (r() - 0.5) * 35;
      if (s < start || s >= start + CHUNK_LENGTH || (town && s > 16100)) continue;
      const d = -(setback + (r() - 0.5) * 11),
        x = centerAt(s) + d,
        y = groundAt(x, s);
      if (y < heightAt(s) - (s > 13100 ? 1.65 : 0.65)) continue;
      const young = i === count - 1,
        moist = y < heightAt(s) - 0.65,
        h = young ? 1.8 + r() * 1.5 : moist ? 2.8 + r() * 2.3 : 3.8 + r() * 3.8;
      trees[moist ? 0 : i % 3].push({
        pos: [x, y, -s],
        scale: [h * (0.68 + r() * 0.2), h, h * (0.65 + r() * 0.27)],
        rot: [0, r() * 6.28, (r() - 0.5) * 0.035],
        color: young ? '#b9c8a3' : '#cad4b3',
      });
    }
  }
  return { grass, flowers, trees, reeds };
}

export function riverFieldPlanting(index) {
  const random = rng(index * 617 + 57),
    near = [],
    far = [],
    young = [];
  for (let i = 0; i < 2000; i++) {
    const s = (index + random()) * CHUNK_LENGTH,
      d = 16 + random() * 42,
      mass = habitatNoise(s / 37, d / 15),
      fine = habitatNoise(s / 8 + 7, d / 5);
    if (mass < 0.28 || random() > 0.22 + mass * 0.66 || Math.sin(s * 0.016 + d * 0.053) > 0.84)
      continue;
    const x = centerAt(s) - d,
      h = 0.47 + mass * 0.25 + (random() - 0.5) * 0.14,
      w = 0.7 + random() * 0.37;
    const point = {
      pos: [x, groundAt(x, s), -s],
      scale: [w, h, w * (0.86 + random() * 0.2)],
      rot: [(random() - 0.5) * 0.07, 0.3 + (random() - 0.5) * 0.7, (random() - 0.5) * 0.09],
      color: mass > 0.64 ? '#c2c394' : fine > 0.53 ? '#a6b38a' : '#b7bc89',
    };
    if (fine < 0.35) {
      point.scale = [h * 0.75, h * 0.78, h * 0.85];
      point.color = '#b0be8d';
      young.push(point);
    } else (d < 30 ? near : far).push(point);
  }
  return { near, far, young };
}
