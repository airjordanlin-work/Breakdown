// Pure helpers for the replay player, kept apart from React so they can be checked
// with plain node (see scripts/check-replay.mjs).

// The speeds a dancer can pick, slowest first. Labels are plain words for kids.
export const SPEEDS = [
  { label: "SLOW", value: 0.25 },
  { label: "HALF", value: 0.5 },
  { label: "NORMAL", value: 1 },
];
export const DEFAULT_SPEED = 0.5;
export const RING_WINDOW_S = 0.3;

// Seconds from the first to the last frame.
export function durationOf(frames) {
  return frames.length > 1 ? frames[frames.length - 1].t - frames[0].t : 0;
}

// Index of the frame to show at `pos` seconds into the clip (the last frame at or before it).
export function indexAt(frames, pos) {
  if (!frames.length) return -1;
  const t0 = frames[0].t;
  let i = 0;
  while (i + 1 < frames.length && frames[i + 1].t - t0 <= pos) i += 1;
  return i;
}

// Move the playhead forward by dtMs of real time at the chosen speed.
// Returns the new position and whether the clip has reached its end.
export function advance(pos, dtMs, speed, duration) {
  const next = pos + (dtMs / 1000) * speed;
  return next >= duration ? { pos: duration, done: true } : { pos: next, done: false };
}

// Seconds into the clip where the mistake is, or null when there is no mistake or it is not in the clip.
export function mistakePos(frames, fix) {
  if (!fix || fix.t == null || !frames.length) return null;
  const pos = fix.t - frames[0].t;
  return pos >= 0 && pos <= durationOf(frames) + RING_WINDOW_S ? Math.min(pos, durationOf(frames)) : null;
}

// Circle the joint only on frames close to the moment the scorer measured the miss.
export function showRing(fix, frame) {
  return Boolean(fix && fix.t != null && frame && Math.abs(frame.t - fix.t) <= RING_WINDOW_S);
}
