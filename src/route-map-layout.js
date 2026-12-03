import { ITINERARY, MAP_POINTS, clampDistance } from './itinerary.js';
import { riverChapterAt } from './river-chapters.js';

const portraitPoints = Object.freeze(
  MAP_POINTS.map((_, i) => Object.freeze({ x: 42 + Math.sin(i * 0.72) * 5, y: 40 + i * 68 })),
);
export function routeMapLayout(portrait = false) {
  return portrait
    ? { points: portraitPoints, width: 300, height: ITINERARY.length * 68 + 80 }
    : { points: MAP_POINTS, width: 840, height: 610 };
}
export function pointOnMap(at, points = MAP_POINTS) {
  at = clampDistance(at);
  const found = ITINERARY.findIndex((segment) => at < segment.end),
    i = found < 0 ? ITINERARY.length - 1 : found;
  const segment = ITINERARY[i],
    a = points[i],
    b = points[i + 1],
    t = (at - segment.start) / (segment.end - segment.start);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}
export function nearestMapDistance(x, y, points = MAP_POINTS) {
  let nearest = 0,
    best = Infinity;
  ITINERARY.forEach((segment, i) => {
    const a = points[i],
      b = points[i + 1],
      dx = b.x - a.x,
      dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
    const distance = (x - a.x - t * dx) ** 2 + (y - a.y - t * dy) ** 2;
    if (distance < best) {
      best = distance;
      nearest = segment.start + t * (segment.end - segment.start);
    }
  });
  return clampDistance(nearest);
}
const moods = [
  [85, '#a69777', '从小院的树影里，慢慢上路。'],
  [290, '#81927b', '白桦把光分成一小片、一小片。'],
  [790, '#99a276', '放慢一点，看看草边的动静。'],
  [1270, '#86a6a0', '湖边有鸭子，也有可以停留的下午。'],
  [1850, '#b59c7f', '穿过村口，花和藤叶都在身旁。'],
  [3250, '#8f9b76', '骑上山坡，再让风陪你滑下去。'],
  [4200, '#9ba17c', '果树之间，留一段不赶路的时间。'],
  [5150, '#b3a16d', '麦浪起伏，路上也许有人和你同骑。'],
  [6000, '#83a6a0', '沿着溪水走，留意水下和叶间。'],
  [6740, '#7f9481', '林子把声音放轻了。'],
  [7230, '#8ba7a5', '在清湖边，换一个看风景的角度。'],
  [9150, '#9ca181', '山脊打开，远处的风景慢慢出现。'],
  [10000, '#b2a180', '湖湾接住一片渐暖的天光。'],
  [13035, '#9ca68b', '芦苇深处，一座木桥跨过水面。'],
  [17000, '#a4a481', '田野很长，河岸的风一直在。'],
  [18750, '#b4a080', '夕光里的路，适合并肩慢慢骑。'],
  [Infinity, '#b49378', '再往前，是小镇和面馆的灯。'],
];
export function routeMoodAt(at) {
  const p = riverChapterAt(clampDistance(at));
  const chapterMoods = {
    shade: ['#7f927c', '路收窄，树影盖过碎石小径。'],
    bay: ['#8ba7a3', '树荫散开，一只旧木舟系在河湾。'],
    school: ['#aaa88e', '校门的小路接到河边，放学的人慢慢出来。'],
    garden: ['#a99a7e', '矮墙后是青菜和豆架，路面换成了旧石铺。'],
    grove: ['#81938b', '杉树间有露出的岩石，小路缓缓向上。'],
  };
  if (p.weight > 0.35) {
    const [color, text] = chapterMoods[p.id];
    return { color, text };
  }
  const [, color, text] = moods.find(([end]) => clampDistance(at) < end);
  return { color, text };
}
