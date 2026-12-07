import { useEffect, useRef, useState } from "react";
import {
  SPEEDS, DEFAULT_SPEED, durationOf, indexAt, advance, mistakePos, showRing,
} from "../replayPlayback";

// Lets the dancer watch their own attempt from the phone's memory: play or pause,
// drag to any moment, pick a speed, jump to the mistake, then TRY AGAIN.
// The pictures are mirrored like the live view, and the backend's x is already
// in that mirrored picture. Nothing is uploaded.
export const RING = "#ff2d2d";

export default function ReplayOverlay({ frames, fix, onClose, onTryAgain }) {
  const canvasRef = useRef(null);
  const duration = durationOf(frames);
  const [pos, setPos] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(DEFAULT_SPEED);
  const posRef = useRef(0);
  const images = useRef([]);
  const mistakeAt = mistakePos(frames, fix);

  // Decode the pictures once per clip.
  useEffect(() => {
    images.current = frames.map((f) => {
      const img = new Image();
      img.src = `data:image/jpeg;base64,${f.b64}`;
      return img;
    });
    posRef.current = 0;
    setPos(0);
    setPlaying(true);
  }, [frames]);

  // Advance the playhead while playing.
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
  }, [playing, speed, duration]);

  // Draw the picture at the playhead.
  useEffect(() => {
    const i = indexAt(frames, pos);
    const img = images.current[i];
    const canvas = canvasRef.current;
    if (!img || !canvas) return;
    const paint = () => {
      if (!img.naturalWidth) return;
      if (canvas.width !== img.naturalWidth) { canvas.width = img.naturalWidth; canvas.height = img.naturalHeight; }
      const ctx = canvas.getContext("2d");
      ctx.save();
      ctx.scale(-1, 1);
      ctx.drawImage(img, -canvas.width, 0, canvas.width, canvas.height);
      ctx.restore();
      if (showRing(fix, frames[i])) {
        ctx.beginPath();
        ctx.arc(fix.x * canvas.width, fix.y * canvas.height, canvas.width * 0.07, 0, Math.PI * 2);
        ctx.lineWidth = Math.max(3, canvas.width * 0.012);
        ctx.strokeStyle = RING;
        ctx.stroke();
      }
    };
    if (img.complete) paint(); else img.onload = paint;
  }, [pos, frames, fix]);

  const seek = (p) => { posRef.current = p; setPos(p); };
  const togglePlay = () => {
    if (!playing && pos >= duration) seek(0);   // at the end, play starts over
    setPlaying((p) => !p);
  };
  const atEnd = pos >= duration && !playing;

  return (
    <div role="dialog" aria-label="Watch your attempt" style={{
      position: "absolute", inset: 0, zIndex: 6, background: "rgba(6,6,8,0.96)",
      display: "flex", flexDirection: "column", padding: 12, gap: 8,
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center",
        fontSize: 11, letterSpacing: "0.2em", color: "#ffc14c" }}>
        <span>WATCH YOURSELF</span>
        <button type="button" onClick={onClose} style={btn("#aaa")}>CLOSE</button>
      </div>

      <canvas ref={canvasRef} style={{ flex: 1, minHeight: 0, width: "100%", objectFit: "contain" }} />

      {fix && mistakeAt != null && (
        <div style={{ fontFamily: "'Anton',sans-serif", fontSize: 18, letterSpacing: "0.05em",
          color: RING, textAlign: "center" }}>
          {`${fix.fix} ${fix.joint}`.toUpperCase()}
        </div>
      )}

      <input type="range" aria-label="Move through your attempt" min={0} max={duration || 1}
        step={0.01} value={pos} onChange={(e) => { setPlaying(false); seek(Number(e.target.value)); }}
        style={{ width: "100%", height: 32 }} />

      <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
        <button type="button" onClick={togglePlay} style={{ ...btn("#4cff4c"), minWidth: 96 }}>
          {playing ? "PAUSE" : atEnd ? "PLAY AGAIN" : "PLAY"}
        </button>
        {SPEEDS.map((s) => (
          <button key={s.label} type="button" aria-pressed={speed === s.value}
            onClick={() => setSpeed(s.value)}
            style={{ ...btn(speed === s.value ? "#ffc14c" : "#777"),
              background: speed === s.value ? "rgba(255,193,76,0.15)" : "transparent" }}>
            {s.label}
          </button>
        ))}
        {mistakeAt != null && (
          <button type="button" onClick={() => { setPlaying(false); seek(mistakeAt); }} style={btn(RING)}>
            SHOW THE MISTAKE
          </button>
        )}
      </div>

      {onTryAgain && (
        <button type="button" onClick={onTryAgain}
          style={{ ...btn("#4cff4c"), fontSize: 16, padding: "12px 0", width: "100%" }}>
          TRY AGAIN
        </button>
      )}
    </div>
  );
}

const btn = (color) => ({
  background: "transparent", border: `1px solid ${color}`, color,
  padding: "10px 14px", fontFamily: "'Anton',sans-serif",
  fontSize: 12, letterSpacing: "0.15em", cursor: "pointer", minHeight: 44,
});
