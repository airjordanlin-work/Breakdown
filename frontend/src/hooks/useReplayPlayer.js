import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_SPEED, advance, durationOf, mistakePos, poseAt } from "../replayPlayback";
import { drawGlowSkeleton, drawRing, fitView } from "../render/replayFigure";

// How long (seconds) the ring stays around the mistake moment, each side. It marks a moment, not one frame.
const RING_HOLD_S = 0.2;
const CANVAS_W = 540;   // drawing size; CSS scales it to the stage

// Playback state for the replay. The clip is body positions only (no camera pictures), kept in memory,
// so a long clip is tiny and nothing that shows the dancer's face or room is stored.
export function useReplayPlayer(frames, fix, aspect, canvasRef) {
  const duration = durationOf(frames);
  const ringAt = mistakePos(frames, fix);
  const [pos, setPos] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(DEFAULT_SPEED);
  const [error, setError] = useState(null);
  // The animation loop needs the latest exact position without restarting every frame.
  const posRef = useRef(0);

  const seek = useCallback((p) => { posRef.current = p; setPos(p); }, []);

  useEffect(() => { seek(0); setPlaying(true); setError(null); }, [frames, seek]);

  useEffect(() => {
    if (!playing) return undefined;
    let raf = 0;
    let last = performance.now();
    const tick = (now) => {
      const step = advance(posRef.current, now - last, speed, duration);
      last = now;
      posRef.current = step.pos;
      setPos(step.pos);
      if (step.done) { setPlaying(false); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, duration, frames]);

  // Canvas shape follows the camera picture so the figure keeps its proportions.
  const size = useMemo(() => ({ w: CANVAS_W, h: Math.round(CANVAS_W / (aspect || 0.75)) }), [aspect]);
  const view = useMemo(() => fitView(frames, aspect || 0.75, size.w, size.h), [frames, aspect, size]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("This phone could not set up the replay screen.");
      if (canvas.width !== size.w || canvas.height !== size.h) { canvas.width = size.w; canvas.height = size.h; }
      ctx.clearRect(0, 0, size.w, size.h);
      const pose = poseAt(frames, pos);
      if (!pose) throw new Error("No body positions were recorded for this attempt.");
      drawGlowSkeleton(ctx, pose, view);
      if (fix && ringAt != null && Math.abs(pos - ringAt) <= RING_HOLD_S) drawRing(ctx, fix, view);
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, [pos, frames, fix, ringAt, view, size, canvasRef]);

  const togglePlay = () => {
    if (!playing && pos >= duration) seek(0);   // at the end, play starts over
    setPlaying((p) => !p);
  };

  return { pos, duration, playing, speed, setSpeed, error, seek, setPlaying, togglePlay };
}
