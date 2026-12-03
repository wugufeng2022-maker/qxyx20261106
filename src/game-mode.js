export const STORY_SISTER = 'STORY_SISTER',
  FREE_WANDER = 'FREE_WANDER';
export const LOOP_LENGTH = 20480; // 320 existing 64 m streaming chunks.
export const GameModeConfig = Object.freeze({
  [STORY_SISTER]: Object.freeze({
    id: STORY_SISTER,
    title: '去见妹妹',
    routeLength: 20000,
    loop: false,
    story: true,
    mileage: true,
    backpack: true,
    lighting: 'journey',
  }),
  [FREE_WANDER]: Object.freeze({
    id: FREE_WANDER,
    title: '出去散散心',
    routeLength: Infinity,
    loop: true,
    story: false,
    mileage: false,
    backpack: false,
    lighting: 'weather',
  }),
});
export const WEATHER = Object.freeze({
  breeze: Object.freeze({
    name: '微阴起风',
    note: '云走得很慢，风刚刚好',
    sky: '#bdc9c6',
    light: '#e4e1cf',
    ground: '#6c816f',
    ambient: 1.65,
    sun: 1.3,
    fog: 218,
    exposure: 0.93,
    night: 0,
  }),
  mist: Object.freeze({
    name: '雨后薄雾',
    note: '路面微湿，远处有一点亮',
    sky: '#c1d3d1',
    light: '#e2e7d8',
    ground: '#718b81',
    ambient: 1.7,
    sun: 0.85,
    fog: 132,
    exposure: 0.94,
    night: 0,
  }),
  blue: Object.freeze({
    name: '蓝调黄昏',
    note: '天还没黑，灯已经亮了',
    sky: '#777f9c',
    light: '#d8c3e0',
    ground: '#555b79',
    ambient: 1.05,
    sun: 0.75,
    fog: 204,
    exposure: 0.84,
    night: 0.48,
  }),
  night: Object.freeze({
    name: '静谧夜路',
    note: '一盏小灯，陪你慢慢走',
    sky: '#242f48',
    light: '#aebedf',
    ground: '#35465c',
    ambient: 0.62,
    sun: 0.34,
    fog: 185,
    exposure: 0.76,
    night: 1,
  }),
});
export const smooth01 = (t) => {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
};
export function createModeSession(mode = STORY_SISTER, weather = 'breeze') {
  return {
    config: GameModeConfig[mode] ?? GameModeConfig[STORY_SISTER],
    weather: WEATHER[weather] ? weather : 'breeze',
    activeSeconds: 0,
    ridingSeconds: 0,
    stoppedSeconds: 0,
    gaze: 0,
    gazeRequested: false,
    laps: 0,
  };
}
export function updateModeSession(session, state, dt) {
  if (!state.started || state.paused) return;
  session.activeSeconds += dt;
  if (state.speed > 0.25) session.ridingSeconds += dt;
  session.stoppedSeconds = state.speed < 0.035 ? session.stoppedSeconds + dt : 0;
  const gaze =
    session.config.loop &&
    !state.walking &&
    !state.tumbleLocked &&
    (session.stoppedSeconds >= 3.5 || (session.gazeRequested && state.speed < 0.035));
  session.gaze += (Number(gaze) - session.gaze) * (1 - Math.exp(-dt * 0.85));
}
export function clearingAmount(session) {
  return ['breeze', 'mist'].includes(session.weather)
    ? smooth01((session.ridingSeconds - 180) / 120)
    : 0;
}
export function rebaseWander(session, state) {
  if (!session.config.loop || state.distance < LOOP_LENGTH) return 0;
  const laps = Math.floor(state.distance / LOOP_LENGTH);
  state.distance -= laps * LOOP_LENGTH;
  session.laps += laps;
  return laps * LOOP_LENGTH;
}
export function homeMessage(seconds) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return `吹了 ${minutes} 分钟的风，回去喝口热水吧。`;
}
