// Pure helpers for the replay player, kept apart from React so they can be checked
// with plain node (see scripts/check-replay.mjs).

// The two speeds a dancer can pick, slowest first. Labels are plain words for kids.
export const SPEEDS = [
  { label: "SLOW", value: 0.4 },
  { label: "PLAY", value: 1 },
];
export const DEFAULT_SPEED = 0.4;
// Two pose samples further apart than this (seconds) are not blended: the figure holds still instead.
export const MAX_BLEND_GAP_S = 0.5;
// How far (seconds) the measured moment may be from a picture and still be marked on it.
export const RING_WINDOW_S = 0.3;
// A tab that was in the background resumes where it paused instead of jumping to the end.
export const MAX_STEP_MS = 100;

// Seconds from the first to the last frame.
export function durationOf(frames) {
  return frames.length > 1 ? frames[frames.length - 1].t - frames[0].t : 0;
}

// Index of the frame to show at `pos` seconds into the clip: the last frame at or
// before it. Frames are in time order, so this is a binary search.
export function indexAt(frames, pos) {
  if (!frames.length) return -1;
  const t0 = frames[0].t;
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (frames[mid].t - t0 <= pos) lo = mid; else hi = mid - 1;
  }
  return lo;
}

// Move the playhead forward by dtMs of real time at the chosen speed.
// Returns the new position and whether the clip has reached its end.
export function advance(pos, dtMs, speed, duration) {
  const step = Math.min(Math.max(dtMs, 0), MAX_STEP_MS);
  const next = pos + (step / 1000) * speed;
  return next >= duration ? { pos: duration, done: true } : { pos: next, done: false };
}

// Index of the one picture nearest the moment the scorer measured the miss, or -1
// when there is no mistake or it is not within RING_WINDOW_S of any picture.
export function mistakeIndex(frames, fix) {
  if (!fix || fix.t == null || !frames.length) return -1;
  let best = 0;
  for (let i = 1; i < frames.length; i += 1) {
    if (Math.abs(frames[i].t - fix.t) < Math.abs(frames[best].t - fix.t)) best = i;
  }
  return Math.abs(frames[best].t - fix.t) <= RING_WINDOW_S ? best : -1;
}

// Seconds into the clip of that picture, or null.
export function mistakePos(frames, fix) {
  const i = mistakeIndex(frames, fix);
  return i < 0 ? null : frames[i].t - frames[0].t;
}

// The pose to draw `pos` seconds into the clip: the two samples around it, blended by time so slow
// motion looks smooth. Each sample is { t, lm, vis } (landmarks and their visibility).
// Returns { lm, vis } or null for an empty clip.
export function poseAt(frames, pos) {
  const i = indexAt(frames, pos);
  if (i < 0) return null;
  const a = frames[i];
  const b = frames[i + 1];
  if (!b || b.t - a.t > MAX_BLEND_GAP_S || b.lm.length !== a.lm.length) return { lm: a.lm, vis: a.vis };
  const k = Math.min(1, Math.max(0, (pos - (a.t - frames[0].t)) / (b.t - a.t)));
  return {
    lm: a.lm.map((p, n) => [p[0] + (b.lm[n][0] - p[0]) * k, p[1] + (b.lm[n][1] - p[1]) * k]),
    vis: a.vis.map((v, n) => v + ((b.vis[n] ?? v) - v) * k),
  };
}
