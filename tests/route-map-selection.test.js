import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Styles are bundled by Vite. The route selection and persisted note data are
// exercised here without a browser or a second DOM implementation.
const cssHook = registerHooks({
  load(url, context, nextLoad) {
    return url.endsWith('/route-map.css')
      ? { format: 'module', source: '', shortCircuit: true }
      : nextLoad(url, context);
  },
});
const { MAP_DESTINATIONS, nearestMapDistance, routePlaceName, parseNotes, notesExport } =
  await import('../src/route-map.js');
cssHook.deregister();
const { mapPoint, ITINERARY, regionAt } = await import('../src/itinerary.js');
const { routeMapLayout, pointOnMap, routeMoodAt } = await import('../src/route-map-layout.js');

test('手机纵向地图完整容纳全程，切换画幅仍能准确选回同一里程', () => {
  for (const portrait of [false, true]) {
    const { points, width, height } = routeMapLayout(portrait);
    for (const p of points) assert.ok(p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height);
    for (const at of [
      0,
      60,
      600,
      980,
      6100,
      12990,
      16975,
      19986,
      20000,
      ...ITINERARY.map((s) => (s.start + s.end) / 2),
    ]) {
      const point = pointOnMap(at, points);
      assert.ok(
        Math.abs(nearestMapDistance(point.x, point.y, points) - at) < 0.001,
        `${at}m at portrait=${portrait}`,
      );
      assert.ok(routeMoodAt(at).text.length > 8);
    }
    if (portrait)
      for (let i = 1; i < points.length; i++)
        assert.ok(points[i].y > points[i - 1].y, 'phone route reads straight down');
  }
});

test('正式地图允许任意位置选点，并准确保留600米草坡及沿途景点', () => {
  assert.ok(MAP_DESTINATIONS.some((place) => place.at === 600));
  assert.equal(routePlaceName(6100), '幽绿森林');
  assert.equal(routePlaceName(6900), '清湖岸边');
  assert.equal(routePlaceName(7000), regionAt(7000).name);
  for (const place of MAP_DESTINATIONS) {
    assert.equal(routePlaceName(place.at), place.name);
    const point = mapPoint(place.at);
    assert.ok(Math.abs(nearestMapDistance(point.x, point.y) - place.at) < 0.001, place.name);
  }
  for (const segment of ITINERARY) {
    const at = (segment.start + segment.end) / 2,
      point = mapPoint(at);
    assert.ok(Math.abs(nearestMapDistance(point.x, point.y) - at) < 0.001, segment.name);
  }
  for (const [x, y] of [
    [0, 0],
    [840, 610],
    [400, 210],
    [-500, 900],
    [1500, -100],
  ]) {
    const selected = nearestMapDistance(x, y);
    assert.ok(
      Number.isFinite(selected) && selected >= 0 && selected <= 20000,
      'background clicks select a nearby valid road',
    );
  }
});

test('正式地图继续读取已有路线备注，并原样保留文字和位置用于导出', () => {
  const note = { id: 'existing-route-note', at: 600, text: '这里留一片草地\n下次再来坐一会儿。' };
  assert.deepEqual(
    parseNotes(JSON.stringify([note, { id: 'invalid', at: 21000, text: 'outside' }])),
    [note],
  );
  assert.deepEqual(parseNotes('{broken'), []);
  const exported = JSON.parse(notesExport([note]));
  assert.equal(exported.notes[0].id, note.id);
  assert.equal(exported.notes[0].text, note.text);
  assert.equal(exported.notes[0].at, 600);
  assert.equal(exported.notes[0].km, '0.600');
  assert.equal(exported.notes[0].place, '开阔草坡');
});
