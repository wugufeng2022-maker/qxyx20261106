import { FREE_WANDER, LOOP_LENGTH, smooth01 } from './game-mode.js';
import { riverBayCut } from './river-chapters.js';
let mode = 'STORY_SISTER';
export function setRouteMode(value) {
  mode = value;
}
export function isWanderRoute() {
  return mode === FREE_WANDER;
}
export function routeStation(s) {
  return isWanderRoute() && s >= LOOP_LENGTH ? s % LOOP_LENGTH : s;
}
export function loopBlend(s) {
  return isWanderRoute() ? smooth01((s - 19000) / 1160) : 0;
}
export const BRIDGE = Object.freeze({ start: 12975, end: 13035, waterDrop: 0.9, bedDrop: 2.2 });
export function bridgeWeight(s) {
  return smooth01((s - BRIDGE.start) / 3) * (1 - smooth01((s - BRIDGE.end + 3) / 3));
}
export function bridgeChannelWeight(s) {
  return smooth01((s - BRIDGE.start) / 8) * (1 - smooth01((s - BRIDGE.end + 8) / 8));
}
const points = [
  [10000, 0],
  [11000, 0.7],
  [12000, 1.5],
  [12975, 2.3],
  [13035, 2.3],
  [14200, 2],
  [15500, 3.7],
  [17000, 2.8],
  [17700, 2.8],
  [18000, 8.4],
  [18400, 3.5],
  [18800, 3.5],
  [19200, 8],
  [19600, 4],
  [20000, 3],
];
export function storyHeight(s, datum) {
  for (let i = 1; i < points.length; i++) {
    const [a, ha] = points[i - 1],
      [b, hb] = points[i];
    if (s <= b) {
      const t = Math.max(0, (s - a) / (b - a)),
        q = t * t * t * (10 + t * (-15 + 6 * t));
      return {
        height: datum + ha + (hb - ha) * q,
        slope: ((hb - ha) * 30 * t * t * (1 - t) * (1 - t)) / (b - a),
      };
    }
  }
  return { height: datum + 3, slope: 0 };
}
export function storyLandscape(s) {
  const wet = 1 - smooth01((s - 13200) / 800),
    field = smooth01((s - 13200) / 800) * (1 - smooth01((s - 15400) / 800));
  return {
    forest: 0,
    meadow: field,
    lake: 0,
    village: 0,
    flowers: 0,
    uphill: 0,
    downhill: 0,
    orchard: 0,
    wheat: field * 0.4,
    river: 1 - wet,
    valley: 0,
    terraces: 0,
    ridge: 0,
    bay: wet * 0.6,
    treeDensity: 0.14 + field * 0.05,
    flowerDensity: 0.08,
    label:
      s < 12850
        ? '芦苇湿地'
        : s < 13100
          ? '风过木桥'
          : s < 15100
            ? '河畔田野'
            : !isWanderRoute() && s >= 16550 && s < 17230
              ? '放学后的河畔'
              : s < 18750
                ? '夕照河堤'
                : isWanderRoute()
                  ? '灯下花野'
                  : s < 19850
                    ? '学校旁的小镇'
                    : '小镇面馆',
  };
}
export function storyGround(x, s, center, height) {
  const d = x - center,
    v = Math.abs(d),
    r = smooth01((v - 3) / 14),
    wet = 1 - smooth01((s - 13200) / 800);
  const bank = height + r * (Math.sin(s * 0.006 + d * 0.06) * 0.8 + 0.8);
  const channel = smooth01((d - 5) / 10) * (1 - smooth01((d - 95) / 30));
  const marsh = smooth01((v - 7) / 12) * (1 - smooth01((v - 105) / 30));
  const ground = bank - (2.3 + wet * 0.5) * Math.max(channel, marsh * wet) - riverBayCut(s, d);
  // The ride surface stays at heightAt(); only the ground beneath the bridge is lowered.
  const cut = bridgeChannelWeight(s) * (1 - smooth01((v - 24) / 12));
  return ground + (Math.min(ground, height - BRIDGE.bedDrop) - ground) * cut;
}
