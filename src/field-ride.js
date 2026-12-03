// Stations are metres along the wheat road. The farm track and its rider share one centreline.
import { centerAt } from './route.js';

// At this range the scene's 220 m fog has already swallowed the bike,
// including when the follow camera looks diagonally across a road bend.
export const RIDER_RUNOUT = 266;
export const FIELD_RIDE = Object.freeze({ entry: 4216, start: 4234, fork: 4324, barn: 4367 });
const smooth = (lo, hi, value) => {
  const t = Math.max(0, Math.min(1, (value - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};
export function runoutLane(s, mergeAt, shoulder, lane) {
  return mergeAt === null
    ? shoulder
    : shoulder + (lane - shoulder) * smooth(mergeAt, mergeAt + 26, s);
}
export function fieldLane(s, index, mergeAt = null) {
  if (index === 0) return runoutLane(s, mergeAt, -2.68, -0.7);
  return 2.68 + 8.8 * smooth(FIELD_RIDE.fork, FIELD_RIDE.barn, s);
}
export function farmTrackClearance(x, s, radius = 0) {
  if (s < FIELD_RIDE.entry - 10 - radius || s > FIELD_RIDE.barn + 7 + radius) return true;
  const d = x - centerAt(s);
  // Includes the two shoulders, open-sided shelter and its approach.
  return (
    Math.abs(d + 2.68) > 1.25 + radius &&
    Math.abs(d - fieldLane(s, 1)) > (s > FIELD_RIDE.barn - 5 - radius ? 4.4 : 1.65) + radius
  );
}
export function createFieldRide() {
  return { status: 'unseen', stations: [], speeds: [], mergeAt: null, leaderGone: false };
}
export function updateFieldRide(event, { started, paused, distance, speed, dt }) {
  if (!started || paused || event.status === 'done') return;
  if (event.status === 'unseen') {
    if (distance < FIELD_RIDE.start) return;
    if (distance > FIELD_RIDE.start + 18) {
      event.status = 'done';
      return;
    }
    event.status = 'riding';
    event.stations = [distance - 17, distance - 25];
    event.speeds = [Math.max(8, speed + 2), Math.max(7, speed + 1.8)];
  }
  for (let i = 0; i < 2; i++) {
    const s = event.stations[i];
    if (i === 0 && event.leaderGone) continue;
    // First settle on either side; the farm-bound rider moves up before turning off.
    const gap = i === 0 ? 7 : -2 + 13 * smooth(4281, 4306, s);
    let target = Math.max(4.1, Math.min(15.2, speed + (distance + gap - s) * 0.42));
    if (i === 0 && s >= 4275) target = 14.8;
    if (i === 1 && s >= FIELD_RIDE.fork)
      target = Math.min(5.8, Math.sqrt(2 * (FIELD_RIDE.barn - s)));
    const v = event.speeds[i];
    event.speeds[i] = v + Math.max(-2.4 * dt, Math.min(1.55 * dt, target - v));
    event.stations[i] += event.speeds[i] * dt;
    if (i === 1 && event.stations[i] >= FIELD_RIDE.barn) {
      event.stations[i] = FIELD_RIDE.barn;
      event.speeds[i] = 0;
    }
  }
  if (
    event.mergeAt === null &&
    event.stations[0] >= FIELD_RIDE.fork + 4 &&
    event.stations[0] - distance >= 16
  ) {
    event.mergeAt = event.stations[0];
  }
  if (event.stations[0] - distance > RIDER_RUNOUT) event.leaderGone = true;
  if (event.leaderGone && distance > FIELD_RIDE.barn + 42 && event.stations[1] === FIELD_RIDE.barn)
    event.status = 'done';
}
