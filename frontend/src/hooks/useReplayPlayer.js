import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_SPEED, advance, durationOf, indexAt, mistakeIndex } from "../replayPlayback";

export const RING = "#ffc2ab";   // the coral "fix this" color, on a dark outline so it shows on any picture

// Draws one picture, mirrored like the live view (the backend's x is already in
// that mirrored picture), with the ring on it when asked. Throws a short,
// specific message when the picture cannot be shown.
function paint(canvas, img, ring) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This phone could not set up the replay screen.");
  if (canvas.width !== img.naturalWidth) { canvas.width = img.naturalWidth; canvas.height = img.naturalHeight; }
  ctx.save();
  ctx.scale(-1, 1);
  ctx.drawImage(img, -canvas.width, 0, canvas.width, canvas.height);
  ctx.restore();
  if (ring) {
    ctx.beginPath();
    ctx.arc(ring.x * canvas.width, ring.y * canvas.height, canvas.width * 0.07, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(3, canvas.width * 0.012);
    ctx.save();
    ctx.lineWidth += 5;
    ctx.strokeStyle = "rgba(22, 21, 29, 0.75)";
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = RING;
    ctx.stroke();
  }
}

// Playback state for the replay. Pictures stay as small JPEG strings and only the
// one on screen is decoded, then released, so a long clip never fills the phone's memory.
export function useReplayPlayer(frames, fix, canvasRef) {
  const duration = durationOf(frames);
  const ringAt = mistakeIndex(frames, fix);
  const [pos, setPos] = useState(0);        // what the slider and the picture follow
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(DEFAULT_SPEED);
  const [error, setError] = useState(null);
  // The animation loop needs the latest exact position without restarting every frame,
  // so it keeps it here and only publishes to `pos` when the picture changes.
  const posRef = useRef(0);

  const seek = useCallback((p) => { posRef.current = p; setPos(p); }, []);

  useEffect(() => { seek(0); setPlaying(true); setError(null); }, [frames, seek]);

  useEffect(() => {
    if (!playing) return undefined;
    let raf = 0;
    let last = performance.now();
    const tick = (now) => {
      const before = indexAt(frames, posRef.current);
      const step = advance(posRef.current, now - last, speed, duration);
      last = now;
      posRef.current = step.pos;
      if (step.done || indexAt(frames, step.pos) !== before) setPos(step.pos);
      if (step.done) { setPlaying(false); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, duration, frames]);

  const index = indexAt(frames, pos);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (index < 0 || !canvas) return undefined;
    const img = new Image();
    img.onload = () => {
      try {
        paint(canvas, img, index === ringAt ? fix : null);
        setError(null);
      } catch (e) {
        setError(e.message);
      }
    };
    img.onerror = () => setError("Could not show this picture.");
    img.src = `data:image/jpeg;base64,${frames[index].b64}`;
    return () => { img.onload = null; img.onerror = null; img.src = ""; };   // free the decoded picture
  }, [index, frames, fix, ringAt, canvasRef]);

  const togglePlay = () => {
    if (!playing && pos >= duration) seek(0);   // at the end, play starts over
    setPlaying((p) => !p);
  };

  return { pos, duration, playing, speed, setSpeed, error, seek, setPlaying, togglePlay };
}
