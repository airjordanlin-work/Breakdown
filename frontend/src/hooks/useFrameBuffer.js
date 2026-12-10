import { useRef, useCallback } from "react";

// The pictures the phone took for the replay (its own steady 15 per second), kept in this tab's memory
// for a few seconds so the last attempt can be replayed. Nothing here is
// uploaded or stored: it is cleared as it ages out and when the page closes.
// A frame is { t, b64 } where t is its capture time in seconds, the same
// number the backend reports for a missed moment.
export const KEEP_SECONDS = 30;
export const MAX_FRAMES = 480;   // 30 s at the 15 per second the replay is taken at
// The replay shows the tail of this buffer. Keep it shorter than KEEP_SECONDS.
export const REPLAY_SPAN_S = 12;
// When the result names a mistake, the replay starts this long before it, so a mistake
// early in a long attempt (a slow link makes attempts last longer) is still in the clip.
export const REPLAY_LEAD_S = 2;

// Frames of the buffer with t in [from, to], oldest first.
export function framesBetween(frames, from, to) {
  return frames.filter((f) => f.t >= from && f.t <= to);
}

// The last `span` seconds of the buffer, oldest first.
export function tailFrames(frames, span) {
  const end = frames.length ? frames[frames.length - 1].t : 0;
  return frames.filter((f) => f.t >= end - span);
}

export function useFrameBuffer() {
  const frames = useRef([]);

  const add = useCallback((b64, t) => {
    const list = frames.current;
    list.push({ t, b64 });
    while (list.length > MAX_FRAMES || (list.length && list[0].t < t - KEEP_SECONDS)) list.shift();
  }, []);

  const between = useCallback((from, to) => framesBetween(frames.current, from, to), []);
  const recent = useCallback((span = REPLAY_SPAN_S) => tailFrames(frames.current, span), []);
  const since = useCallback((from) => framesBetween(frames.current, from, Infinity), []);
  const clear = useCallback(() => { frames.current = []; }, []);

  return { add, between, recent, since, clear };
}
