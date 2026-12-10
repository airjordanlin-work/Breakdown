// Pure helpers for the replay player, kept apart from React so they can be checked
// with plain node (see scripts/check-replay.mjs).

// The speeds a dancer can pick, slowest first. Labels are plain words for kids.
export const SPEEDS = [
  { label: "SLOW", value: 0.25 },
  { label: "HALF", value: 0.5 },
  { label: "NORMAL", value: 1 },
];
export const DEFAULT_SPEED = 0.5;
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
