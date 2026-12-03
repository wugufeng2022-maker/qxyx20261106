import test from 'node:test';
import assert from 'node:assert/strict';
import { createSisterStory, updateSisterStory } from '../src/sister-story.js';
import { updateRide, centerAt, tangentAt, heightAt, groundAt, rng } from '../src/route.js';

function separation(story, state) {
  const tangent = tangentAt(state.distance),
    length = Math.hypot(1, tangent),
    rx = 1 / length,
    rz = tangent / length;
  const dx = centerAt(story.s) + story.lane - centerAt(state.distance) - rx * state.lane;
  const dz = state.distance - story.s - rz * state.lane;
  return { across: Math.abs(dx * rx + dz * rz), along: Math.abs(dx * rz - dz * rx) };
}
function rideSequence({ lane = 0, side = -1, speed = 5.5, dt = 1 / 60, segments }) {
  const state = {
    started: true,
    paused: false,
    auto: true,
    distance: 17820,
    lane,
    turn: 0,
    speed,
    routeLength: 20000,
    rideMode: 'leisure',
  };
  const story = {
    ...createSisterStory(),
    phase: 'together',
    s: state.distance,
    lane: lane + side * 1.45,
    speed,
    side,
    bag: 'basket',
    bell: 'brass',
  };
  let time = 0,
    minAcross = Infinity,
    minAlong = Infinity,
    switches = 0,
    previousSide = side;
  for (const [seconds, keys] of segments)
    for (let frame = 0; frame < seconds / dt; frame++) {
      const input = new Set(keys),
        previous = { s: story.s, lane: story.lane, speed: story.speed };
      updateRide(state, input, dt);
      const playerBefore = { ...state };
      updateSisterStory(story, state, dt, (time += dt));
      assert.deepEqual(state, playerBefore, 'avoidance must not limit or move the player');
      const { across, along } = separation(story, state);
      minAcross = Math.min(minAcross, across);
      minAlong = Math.min(minAlong, along);
      // Two bicycle footprints need clearance either across their handlebars or
      // beyond both wheels. World-space offsets include bends in the road.
      assert.ok(
        across > 0.85 || along > 2.25,
        `overlap at ${time.toFixed(2)} s: across=${across.toFixed(3)}, along=${along.toFixed(3)}, ${JSON.stringify({ state, story })}`,
      );
      assert.ok(
        Math.abs(story.lane - previous.lane) <= 2.4 * dt + 1e-9,
        'bounded lateral movement',
      );
      assert.ok(
        story.s >= previous.s && story.s - previous.s <= 15 * dt + 1e-8,
        'bounded forward movement',
      );
      assert.ok(story.speed - previous.speed <= 3.5 * dt + 1e-9, 'bounded acceleration');
      assert.ok(previous.speed - story.speed <= 6 * dt + 1e-9, 'bounded braking');
      assert.ok(Math.abs(story.lane) <= 2.85, 'stay on the flat shoulder');
      assert.ok(
        Math.abs(groundAt(centerAt(story.s) + story.lane, story.s) - heightAt(story.s)) < 0.001,
        'yielding bicycle stays on the ground',
      );
      if (story.side !== previousSide) {
        switches++;
        previousSide = story.side;
      }
    }
  return { state, story, minAcross, minAlong, switches };
}

test('伴骑连续左右转、临时反向时提前让行，换边始终绕过车轮', () => {
  for (const side of [-1, 1])
    for (const dt of [1 / 60, 0.05]) {
      const toward = side < 0 ? 'a' : 'd',
        away = side < 0 ? 'd' : 'a';
      const result = rideSequence({
        side,
        dt,
        segments: [
          [5, []],
          [2, [toward]],
          [3, []],
          [0.4, [away]],
          [0.25, [toward]],
          [3, [away]],
          [4, []],
          [2, [toward]],
          [8, []],
          [3, [away]],
          [8, []],
        ],
      });
      assert.ok(result.switches >= 2, 'exercise both crossing directions');
      assert.ok(result.state.distance - result.story.s < 12, 'companion remains nearby');
    }
});

test('伴骑换边期间急刹、低速重新起步保持车距，暂停冻结避让', () => {
  for (const side of [-1, 1])
    for (const speed of [0.8, 5.5, 10]) {
      const toward = side < 0 ? 'a' : 'd',
        away = side < 0 ? 'd' : 'a';
      const { state, story } = rideSequence({
        side,
        speed,
        segments: [
          [3, []],
          [0.7, [toward]],
          [3, [toward, 's']],
          [2, ['s']],
          [2, [away, 'w']],
          [0.4, [toward, 'w']],
          [4, [away, 's']],
          [4, ['w']],
          [6, []],
        ],
      });
      state.paused = true;
      const before = { ...story, cues: [] };
      updateSisterStory(story, state, 2, 100);
      assert.deepEqual(story, before);
    }
});

test('伴骑在固定种子的快速操作回放中保持自行车净空和运动连续性', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const random = rng(seed),
      segments = [[4, []]];
    for (let i = 0; i < 80; i++) {
      const steer = random(),
        pace = random(),
        keys = [];
      if (steer < 0.42) keys.push('a');
      else if (steer > 0.58) keys.push('d');
      if (pace < 0.3) keys.push('s');
      else if (pace > 0.55) keys.push('w');
      segments.push([0.15 + random() * 1.4, keys]);
    }
    rideSequence({ side: seed % 2 ? 1 : -1, speed: seed % 3 === 0 ? 10 : 5.5, dt: 0.05, segments });
  }
});
