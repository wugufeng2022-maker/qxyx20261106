import { bridgeWeight } from './route-extension.js';
export function createSisterStory() {
  return {
    phase: 'distant',
    time: 0,
    s: 16998,
    speed: 0,
    lane: -2.85,
    side: -1,
    bag: 'backpack',
    bell: 'old',
    guard: 0,
    bridgeSeen: false,
    lastPlank: -1,
    lastBell: -30,
    called: false,
    cues: [],
    photoReady: false,
  };
}
export function storyIsHolding(story) {
  return ['exchange', 'arrival', 'photo'].includes(story.phase);
}
const besideLane = (state, side) => Math.max(-1.65, Math.min(1.65, state.lane + side * 1.45));
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const moveToward = (value, target, step) => value + clamp(target - value, -step, step);
function rideBeside(story, state, dt) {
  const gap = state.distance - story.s;
  const lateral = clamp(
    (state.lane - (story.playerLane ?? state.lane)) / Math.max(dt, 0.001),
    -1.8,
    1.8,
  );
  story.playerLane = state.lane;
  story.side ??= -1;
  const aheadLane = clamp(state.lane + lateral * 0.65, -1.55, 1.55);
  const desiredSide = aheadLane < -0.55 ? 1 : aheadLane > 0.55 ? -1 : story.side;
  if (!story.crossingSide) {
    story.switchingSide = desiredSide !== story.side ? desiredSide : 0;
    // Wait behind the rear wheel before crossing. Braking distance also
    // matters when the player slows while she is catching up.
    const brakingRoom = Math.max(0, (story.speed ** 2 - state.speed ** 2) / 12);
    if (story.switchingSide && gap > 3.6 + brakingRoom) {
      story.crossingSide = true;
      story.side = story.switchingSide;
    }
  }
  const yielding = !!story.switchingSide;
  const lateralGap = story.side * (story.lane - state.lane);
  let laneTarget = besideLane({ lane: aheadLane }, story.side);
  if (!story.crossingSide && Math.abs(gap) < 3.6) {
    // The paved lane is too narrow to keep clamping a yielding bicycle to
    // ±1.65 m. The story route has a flat shoulder through ±3 m.
    laneTarget = story.side * Math.max(story.side * laneTarget, story.side * state.lane + 1.1);
  }
  laneTarget = clamp(laneTarget, -2.65, 2.65);
  let laneVelocity = (laneTarget - story.lane) * 2.8;
  if (!story.crossingSide && Math.abs(gap) < 3.6 && lateralGap < 1.45) laneVelocity += lateral;
  story.lane += clamp(laneVelocity, -2.4, 2.4) * dt;
  if (
    story.crossingSide &&
    story.side * (story.lane - state.lane) > 1.1 &&
    Math.abs(story.lane - laneTarget) < 0.15
  ) {
    story.crossingSide = false;
    story.switchingSide = 0;
  }

  // A following bicycle brakes at least as promptly as the player. Keep
  // room for a sudden stop throughout a lane crossing, then draw alongside.
  const targetGap = yielding ? 4.8 : 0;
  let target =
    state.speed < 0.1
      ? 0
      : clamp(Math.min(4.75, state.speed * 0.96) + (gap - targetGap) * 0.85, 0, 15);
  const crossing = story.crossingSide || Math.abs(story.lane - state.lane) < 1.1;
  if (crossing && gap > 0)
    target = Math.min(target, Math.sqrt(state.speed ** 2 + 12 * Math.max(0, gap - 3.2)));
  const previousSpeed = story.speed;
  const rate = target < story.speed ? 6 : 3.5;
  const smooth = story.speed + (target - story.speed) * (1 - Math.exp(-dt * 2));
  story.speed = moveToward(story.speed, smooth, rate * dt);
  if (crossing && gap > 0) {
    const safeSpeed = Math.sqrt(state.speed ** 2 + 12 * Math.max(0, gap - 3.2));
    story.speed = Math.min(story.speed, Math.max(previousSpeed - 6 * dt, safeSpeed));
  }
  story.s += story.speed * dt;
}
function settleStation(story, target, dt) {
  const step = Math.max(-15 * dt, Math.min(15 * dt, (target - story.s) * (1 - Math.exp(-dt * 2))));
  story.s += step;
  story.speed = step / Math.max(dt, 0.001);
}
function parkBeside(story, state, target, dt) {
  settleStation(story, target, dt);
  story.lane += (besideLane(state, story.side) - story.lane) * (1 - Math.exp(-dt * 2));
}
export function updateSisterStory(story, state, dt, seconds) {
  story.cues = [];
  if (!state.started || state.paused) return story;
  const bridge = bridgeWeight(state.distance);
  story.guard += (bridge - story.guard) * (1 - Math.exp(-dt * 3));
  if (bridge && state.speed > 0.2) {
    const plank = Math.floor(state.distance / 0.85);
    if (plank !== story.lastPlank) {
      story.lastPlank = plank;
      story.cues.push('wood');
    }
    if (!story.bridgeSeen) {
      story.bridgeSeen = true;
      story.cues.push('jar');
    }
  }
  if (story.phase === 'distant' && state.distance > 16920) story.phase = 'waiting';
  if (story.phase === 'waiting' && state.distance > 16973) {
    story.phase = 'approaching';
    story.side = state.lane < -0.8 ? 1 : -1;
    story.cues.push('oldBell', 'chain');
    story.time = 0;
  }
  if (story.phase === 'approaching') {
    const gap = state.distance - story.s;
    const target =
      gap < -1 && state.speed < 1.25
        ? -Math.min(2.3, Math.abs(gap) * 0.5)
        : Math.max(0, Math.min(15, state.speed + gap * 0.9));
    story.speed += (target - story.speed) * (1 - Math.exp(-dt * 2));
    story.s += story.speed * dt;
    story.lane += (besideLane(state, story.side) - story.lane) * (1 - Math.exp(-dt * 0.6));
    if (seconds - story.lastBell > 6) {
      story.cues.push('oldBell');
      story.lastBell = seconds;
    }
    if (Math.abs(state.distance - story.s) < 1.8 && state.speed < 1.25) {
      story.phase = 'exchange';
      story.time = 0;
      story.stopAt = state.distance;
      story.cues.push('chain');
    }
  } else if (story.phase === 'exchange') {
    story.time += dt;
    parkBeside(story, state, story.stopAt + 0.25, dt);
    if (story.time >= 3) story.bag = 'handoff';
    if (story.time >= 7 && story.bell === 'old') {
      story.bell = 'brass';
      story.cues.push('brass');
    }
    if (story.time >= 9) story.bag = 'basket';
    if (story.time >= 12) {
      story.phase = 'together';
      story.time = 0;
      story.cues.push('brass');
    }
  } else if (story.phase === 'together') {
    const gap = state.distance - story.s;
    rideBeside(story, state, dt);
    if (gap > 5 && seconds - story.lastBell > 12) {
      story.cues.push('doubleBell');
      story.lastBell = seconds;
    } else if (Math.abs(gap) < 2.7 && state.speed > 1 && seconds - story.lastBell > 34) {
      story.cues.push('softBell');
      story.lastBell = seconds;
    }
    if (state.distance >= 19999.98 && state.speed < 0.1) {
      story.phase = 'arrival';
      story.time = 0;
      story.cues.push('chain');
    }
  } else if (story.phase === 'arrival') {
    const before = story.time;
    story.time += dt;
    settleStation(story, 20000, dt);
    story.lane += (1.15 - story.lane) * (1 - Math.exp(-dt * 2));
    for (const t of [8, 9, 10]) if (before < t && story.time >= t) story.cues.push('count');
    if (before < 10.4 && story.time >= 10.4) story.cues.push('tip', 'laugh');
    if (story.time >= 11.3) {
      story.phase = 'photo';
      story.photoReady = true;
      story.cues.push('shutter');
    }
  }
  return story;
}
