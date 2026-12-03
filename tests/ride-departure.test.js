import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STORY_SISTER, FREE_WANDER } from '../src/game-mode.js';
import {
  departureStation,
  readDeparture,
  departureURL,
  storyAtDeparture,
} from '../src/ride-departure.js';
import { updateSisterStory } from '../src/sister-story.js';
import { previewURL } from '../src/dev-preview.js';

test('正式地图起点优先，开发预览和旧景点链接互不覆盖，0米也有效', () => {
  const options = { entryAt: 5280, development: true, previewAt: 600 };
  assert.equal(readDeparture('?ride=creek', options).at, 5280);
  assert.equal(readDeparture('?ride=creek&previewAt=600', options).at, 600);
  assert.equal(readDeparture('?startAt=0&previewAt=600', options).at, 0);
  assert.equal(readDeparture('?startAt=600', { development: false }).at, 600);
  assert.equal(readDeparture('?previewAt=600', { development: false }).at, 0);
  assert.equal(readDeparture('?startAt=bad', options).at, 5280);
  assert.equal(
    readDeparture('?previewAt=20470', { development: true, previewAt: 20470 }).at,
    20470,
  );
  const preview = new URL(
    previewURL('https://example.test/?startAt=600&mode=FREE_WANDER&weather=night', { at: 20470 }),
  );
  assert.equal(preview.searchParams.has('startAt'), false);
  assert.equal(preview.searchParams.has('mode'), false);
  assert.equal(readDeparture(preview.search, { development: true, previewAt: 20470 }).at, 20470);
});

test('地图入口限制里程和模式天气，非法或原型属性不能触发自动出发', () => {
  for (const value of [null, '', undefined, 'NaN', 'Infinity'])
    assert.equal(departureStation(value, 6), 6);
  assert.equal(departureStation(-20), 0);
  assert.equal(departureStation(20480), 20000);
  for (const mode of ['constructor', '__proto__', 'toString', 'bad'])
    assert.equal(readDeparture(`?startAt=600&mode=${mode}&weather=constructor`).autoStart, false);
  assert.deepEqual(readDeparture('?startAt=600&mode=FREE_WANDER&weather=night'), {
    at: 600,
    mode: FREE_WANDER,
    weather: 'night',
    autoStart: true,
  });
  assert.equal(readDeparture('?startAt=&mode=FREE_WANDER').autoStart, false);
});

test('重新出发链接保持模式天气，清掉开发状态与旧景点入口', () => {
  const url = departureURL(
    'https://example.test/game?ride=creek&previewAt=1000&previewPainting=1#route',
    { at: 600, mode: FREE_WANDER, weather: 'mist' },
  );
  const parsed = new URL(url);
  assert.equal(parsed.pathname, '/game');
  assert.equal(parsed.hash, '#route');
  assert.equal(parsed.searchParams.has('ride'), false);
  assert.equal(parsed.searchParams.has('previewAt'), false);
  assert.equal(parsed.searchParams.has('previewPainting'), false);
  assert.deepEqual(readDeparture(parsed.search), {
    at: 600,
    mode: FREE_WANDER,
    weather: 'mist',
    autoStart: true,
  });
});

test('从伴骑章节或面馆出发补齐当前道具，但散心不触发妹妹剧情', () => {
  for (const at of [0, 600, 16975, 17020])
    assert.equal(storyAtDeparture(at, STORY_SISTER).phase, 'distant');
  const story = storyAtDeparture(17820, STORY_SISTER);
  assert.equal(story.phase, 'together');
  assert.equal(story.s, 17819);
  assert.equal(story.bag, 'basket');
  assert.equal(story.bell, 'brass');
  assert.equal(story.time, 0);
  assert.equal(story.photoReady, false);
  assert.equal(storyAtDeparture(17820, FREE_WANDER).phase, 'distant');
  const ending = storyAtDeparture(20000, STORY_SISTER);
  updateSisterStory(
    ending,
    { started: true, paused: false, distance: 20000, speed: 0, lane: 0 },
    0.02,
    0,
  );
  assert.equal(ending.phase, 'arrival');
  assert.equal(ending.time, 0);
});
