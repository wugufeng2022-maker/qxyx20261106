import { STORY_SISTER, FREE_WANDER, WEATHER } from './game-mode.js';
import { createSisterStory } from './sister-story.js';

export function departureStation(value, fallback = 0) {
  if (value === null || value === undefined || String(value).trim() === '') return fallback;
  const at = Number(value);
  return Number.isFinite(at)
    ? Math.round(Math.max(0, Math.min(20000, at)) * 1000) / 1000
    : fallback;
}

// Map departure is part of the game, independently of development-only previews.
export function readDeparture(search, { entryAt = 0, development = false, previewAt = 0 } = {}) {
  const params = new URLSearchParams(search);
  const fallback =
    development && params.has('previewAt') && Number.isFinite(previewAt)
      ? Math.max(0, Math.min(20479, previewAt))
      : departureStation(entryAt);
  const at = departureStation(params.get('startAt'), fallback);
  const requestedMode = params.get('mode'),
    requestedWeather = params.get('weather');
  const mode = [STORY_SISTER, FREE_WANDER].includes(requestedMode) ? requestedMode : null;
  const weather = Object.hasOwn(WEATHER, requestedWeather) ? requestedWeather : 'breeze';
  const validAt = params.has('startAt') && departureStation(params.get('startAt'), null) !== null;
  return { at, mode, weather, autoStart: validAt && mode !== null };
}

export function departureURL(href, { at, mode, weather = 'breeze' }) {
  const url = new URL(href);
  for (const key of [...url.searchParams.keys()])
    if (key.startsWith('preview') || ['ride', 'startAt', 'mode', 'weather'].includes(key))
      url.searchParams.delete(key);
  url.searchParams.set('startAt', String(departureStation(at)));
  url.searchParams.set('mode', mode === FREE_WANDER ? FREE_WANDER : STORY_SISTER);
  url.searchParams.set('weather', Object.hasOwn(WEATHER, weather) ? weather : 'breeze');
  return url.href;
}

export function storyAtDeparture(at, mode) {
  const story = createSisterStory();
  // Starting after the meeting opens the companion chapter without awarding
  // memories for events the player has not experienced.
  if (mode === STORY_SISTER && at > 17020)
    Object.assign(story, {
      phase: 'together',
      s: at - 1,
      lane: -1.45,
      bag: 'basket',
      bell: 'brass',
    });
  return story;
}
