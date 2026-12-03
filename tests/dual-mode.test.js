import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as route from '../src/route.js';
import { setRouteMode, BRIDGE } from '../src/route-extension.js';
import {
  STORY_SISTER,
  FREE_WANDER,
  LOOP_LENGTH,
  createModeSession,
  updateModeSession,
  clearingAmount,
  rebaseWander,
  homeMessage,
} from '../src/game-mode.js';
import { createSisterStory, updateSisterStory, storyIsHolding } from '../src/sister-story.js';
import { createFieldRide, updateFieldRide } from '../src/field-ride.js';
import { createPassingRide, updatePassingRide } from '../src/passing-riders.js';
const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/v22-route.json', import.meta.url)));
const ride = (distance = 0) => ({
  started: true,
  paused: false,
  auto: true,
  speed: 0,
  distance,
  lane: 0,
  turn: 0,
  rideMode: 'leisure',
});
afterEach(() => setRouteMode(STORY_SISTER));
test('第22版：0–10公里的中心线、高程、坡度、路边地形与路面逐值不变', () => {
  for (const p of fixture.terrain) {
    assert.equal(route.centerAt(p.s), p.center);
    assert.equal(route.heightAt(p.s), p.height);
    assert.equal(route.slopeAt(p.s) + 0, p.slope);
    assert.equal(route.tangentAt(p.s), p.tangent);
    assert.deepEqual(
      [-32, -5, 0, 5, 32].map((d) => route.groundAt(route.centerAt(p.s) + d, p.s)),
      p.ground,
    );
    assert.deepEqual(route.roadSurface(p.s, 0.9), p.surface);
  }
});
test('第22版：加速、刹车、转弯1800帧的控制器轨迹不变', () => {
  const state = ride(4120);
  delete state.paused;
  let sample = 0;
  for (let i = 0; i < 1800; i++) {
    route.updateRide(
      state,
      new Set(i < 500 ? [] : i < 800 ? ['w'] : i < 1200 ? ['s'] : ['d']),
      1 / 60,
    );
    if (i % 60 === 0) assert.deepEqual(state, fixture.physics[sample++]);
  }
});
test('既有10公里默认终点保留，剧情可穿过10公里并停在20公里，散心无终点', () => {
  for (const [end, at, shouldStop] of [
    [undefined, 9999, true],
    [20000, 9999, false],
    [20000, 19999, true],
    [Infinity, 19999, false],
  ]) {
    const s = ride(at);
    s.routeLength = end;
    s.speed = 5;
    for (let i = 0; i < 600; i++) route.updateRide(s, new Set(), 0.05);
    if (shouldStop) {
      assert.equal(s.distance, end ?? 10000);
      assert.equal(s.speed, 0);
    } else assert.ok(s.distance > at + 10);
  }
});
test('新路段接头与散心循环接缝连续，有限且无突坡', () => {
  for (const mode of [STORY_SISTER, FREE_WANDER]) {
    setRouteMode(mode);
    for (let s = 10000; s <= 20480; s += 5) {
      assert.ok(Number.isFinite(route.heightAt(s)));
      assert.ok(Math.abs(route.slopeAt(s)) < 0.08);
    }
    const at = mode === FREE_WANDER ? LOOP_LENGTH : 10000;
    for (const d of [-32, -8, 0, 8, 32])
      assert.ok(
        Math.abs(
          route.groundAt(route.centerAt(at - 0.001) + d, at - 0.001) -
            route.groundAt(route.centerAt(at + 0.001) + d, at + 0.001),
        ) < 0.01,
        `terrain seam ${mode} ${d}`,
      );
    assert.ok(Math.abs(route.heightAt(at - 0.001) - route.heightAt(at + 0.001)) < 0.0001);
    assert.ok(Math.abs(route.tangentAt(at - 0.01) - route.tangentAt(at + 0.01)) < 0.001);
  }
});
test('循环回零只改世界站点，不丢失骑行时间、速度和转向', () => {
  const session = createModeSession(FREE_WANDER);
  session.activeSeconds = 428;
  const s = ride(LOOP_LENGTH + 0.2);
  s.speed = 5;
  s.lane = 0.7;
  assert.equal(rebaseWander(session, s), LOOP_LENGTH);
  assert.ok(Math.abs(s.distance - 0.2) < 1e-8);
  assert.equal(s.speed, 5);
  assert.equal(s.lane, 0.7);
  assert.equal(session.laps, 1);
  assert.equal(session.activeSeconds, 428);
});
test('发呆需刹停3.5秒，暂停不计时，重新蹬踏平滑退出', () => {
  const session = createModeSession(FREE_WANDER),
    s = ride();
  for (let i = 0; i < 34; i++) updateModeSession(session, s, 0.1);
  assert.equal(session.gaze, 0);
  s.paused = true;
  updateModeSession(session, s, 100);
  assert.equal(session.gaze, 0);
  s.paused = false;
  for (let i = 0; i < 50; i++) updateModeSession(session, s, 0.1);
  assert.ok(session.gaze > 0.96);
  s.speed = 2;
  for (let i = 0; i < 80; i++) updateModeSession(session, s, 0.1);
  assert.ok(session.gaze < 0.003);
});
test('云开由骑行而非挂机触发，3–5分钟渐变，夜色保持稳定', () => {
  const a = createModeSession(FREE_WANDER, 'mist'),
    s = ride();
  updateModeSession(a, s, 400);
  assert.equal(clearingAmount(a), 0);
  s.speed = 4;
  updateModeSession(a, s, 180);
  assert.equal(clearingAmount(a), 0);
  updateModeSession(a, s, 60);
  assert.equal(clearingAmount(a), 0.5);
  updateModeSession(a, s, 60);
  assert.equal(clearingAmount(a), 1);
  a.weather = 'night';
  assert.equal(clearingAmount(a), 0);
  assert.equal(homeMessage(720), '吹了 12 分钟的风，回去喝口热水吧。');
});
test('木桥护包不锁玩家，木板声按实际滚动触发，罐子只响一次', () => {
  const story = createSisterStory(),
    s = ride(BRIDGE.start + 2);
  s.speed = 4;
  let jars = 0;
  for (let i = 0; i < 100; i++) {
    s.distance += 0.04;
    updateSisterStory(story, s, 0.01, i * 0.01);
    jars += story.cues.filter((x) => x === 'jar').length;
    assert.equal(storyIsHolding(story), false);
  }
  assert.equal(jars, 1);
  assert.ok(story.guard > 0.5);
  s.speed = 0;
  updateSisterStory(story, s, 1, 2);
  assert.deepEqual(story.cues, []);
});
test('玩家不停可继续骑；主动减速后一次换铃，道具按顺序转移', () => {
  const story = createSisterStory(),
    s = ride(16975);
  s.speed = 8;
  for (let i = 0; i < 1200; i++) {
    s.distance += s.speed * 0.02;
    updateSisterStory(story, s, 0.02, i * 0.02);
  }
  assert.equal(story.phase, 'approaching');
  s.speed = 0;
  let brass = 0;
  for (let i = 0; i < 3000 && story.phase !== 'together'; i++) {
    updateSisterStory(story, s, 0.02, 24 + i * 0.02);
    brass += story.cues.filter((x) => x === 'brass').length;
  }
  assert.equal(story.phase, 'together');
  assert.equal(story.bag, 'basket');
  assert.equal(story.bell, 'brass');
  assert.equal(brass, 2);
});
test('玩家在妹妹前方停下时，她也能靠近，不会卡在等待状态', () => {
  const story = createSisterStory(),
    s = ride(16976);
  for (let i = 0; i < 1600 && story.phase !== 'together'; i++)
    updateSisterStory(story, s, 0.025, i * 0.025);
  assert.equal(story.phase, 'together');
});
test('伴骑加速提醒但不瞬移，最高玩家速度仍不会甩丢妹妹', () => {
  const story = createSisterStory(),
    s = ride(17800);
  Object.assign(story, { phase: 'together', s: 17798, bag: 'basket', bell: 'brass' });
  s.speed = 42 / 3.6;
  let bells = 0;
  for (let i = 0; i < 2000; i++) {
    s.distance += s.speed * 0.02;
    const previous = story.s;
    updateSisterStory(story, s, 0.02, i * 0.02);
    assert.ok(story.s - previous <= 15 * 0.02 + 1e-8);
    bells += story.cues.filter((x) => x === 'doubleBell').length;
  }
  assert.ok(s.distance - story.s < 12);
  assert.ok(bells > 0);
});
test('终点吃面、倒计时、歪车、快门依次触发，暂停冻结事件时间', () => {
  const story = createSisterStory(),
    s = ride(20000);
  Object.assign(story, { phase: 'together', s: 19999, bag: 'basket', bell: 'brass' });
  updateSisterStory(story, s, 0.05, 1);
  assert.equal(story.phase, 'arrival');
  s.paused = true;
  updateSisterStory(story, s, 30, 31);
  assert.equal(story.time, 0);
  s.paused = false;
  const cues = [];
  for (let i = 0; i < 240; i++) {
    updateSisterStory(story, s, 0.05, 31 + i * 0.05);
    cues.push(...story.cues);
  }
  assert.equal(story.phase, 'photo');
  assert.equal(story.photoReady, true);
  assert.deepEqual(
    cues.filter((c) => ['count', 'tip', 'shutter'].includes(c)),
    ['count', 'count', 'count', 'tip', 'shutter'],
  );
});
test('第22版普通快骑手依旧沿路远去，麦田同行入口仍触发', () => {
  const passing = createPassingRide(),
    s = ride(1970);
  s.speed = 5;
  for (let i = 0; i < 1000; i++) {
    s.distance += s.speed * 0.05;
    updatePassingRide(passing, { ...s, dt: 0.05 });
  }
  assert.equal(passing.status, 'done');
  const field = createFieldRide();
  updateFieldRide(field, { ...ride(4235), dt: 0.05 });
  assert.equal(field.status, 'riding');
});
