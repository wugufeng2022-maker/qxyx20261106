import { smooth01 } from './game-mode.js';

// World stations, shared by road geometry, steering limits and streamed scenery.
export const RIVER_CHAPTERS = Object.freeze(
  [
    { id: 'shade', name: '树影窄径', start: 16180, end: 16650, fade: 65 },
    { id: 'bay', name: '河湾小舟', start: 16630, end: 16930, fade: 55 },
    { id: 'school', name: '放学的小路', start: 16910, end: 17335, fade: 55 },
    { id: 'garden', name: '菜圃与矮墙', start: 17315, end: 17665, fade: 50 },
    { id: 'grove', name: '杉影缓坡', start: 17645, end: 18120, fade: 65 },
  ].map(Object.freeze),
);
export const chapterWeight = (s, c) =>
  smooth01((s - c.start) / c.fade) * (1 - smooth01((s - c.end + c.fade) / c.fade));
export function riverChapterAt(s) {
  const weights = Object.fromEntries(RIVER_CHAPTERS.map((c) => [c.id, chapterWeight(s, c)]));
  const chapter = RIVER_CHAPTERS.reduce(
    (best, c) => (weights[c.id] > (best ? weights[best.id] : 0.01) ? c : best),
    null,
  );
  return {
    ...weights,
    id: chapter?.id ?? null,
    name: chapter?.name ?? '',
    weight: chapter ? weights[chapter.id] : 0,
  };
}
export const riverRoadNarrowing = (s) => 0.6 * chapterWeight(s, RIVER_CHAPTERS[0]);
export const riverRoadWidening = (s) => 0.15 * chapterWeight(s, RIVER_CHAPTERS[1]);
export const riverBayCut = (s, d) =>
  0.85 *
  chapterWeight(s, RIVER_CHAPTERS[1]) *
  smooth01((d - 8) / 10) *
  (1 - smooth01((d - 75) / 20));
export function riverBayCamera(s, aspect = 16 / 9) {
  const portrait = aspect < 0.8;
  return {
    weight: smooth01((s - 16690) / 55) * (1 - smooth01((s - 16805) / 55)),
    back: portrait ? 22 : 13,
    height: portrait ? 7.8 : 6.1,
    side: -3,
    ahead: 12,
    pan: portrait ? 6.8 : 10,
  };
}
// The compact smooth bend joins the old centreline without a position, heading
// or curvature seam, and finishes before the sister's approach corridor.
export function riverBendOffset(s) {
  const t = (s - 16200) / 520;
  if (t <= 0 || t >= 1) return 0;
  return 8 * Math.sin(Math.PI * t) ** 4 * Math.sin(2 * Math.PI * t);
}
export function riverBendSlope(s) {
  const t = (s - 16200) / 520;
  if (t <= 0 || t >= 1) return 0;
  const a = Math.PI * t;
  return (
    (8 / 520) *
    (4 * Math.PI * Math.sin(a) ** 3 * Math.cos(a) * Math.sin(2 * a) +
      2 * Math.PI * Math.sin(a) ** 4 * Math.cos(2 * a))
  );
}
