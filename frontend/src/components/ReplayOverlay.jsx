import { useRef } from "react";
import { SPEEDS, mistakePos } from "../replayPlayback";
import { RING, useReplayPlayer } from "../hooks/useReplayPlayer";

// Lets the dancer watch their own attempt from the phone's memory: play or pause,
// drag to any moment, pick a speed, jump to the mistake (the coach says what to change), then TRY AGAIN.
// Nothing is uploaded.
export default function ReplayOverlay({ frames, fix, onClose, onTryAgain, onExplain }) {
  const canvasRef = useRef(null);
  const { pos, duration, playing, speed, setSpeed, error, seek, setPlaying, togglePlay } =
    useReplayPlayer(frames, fix, canvasRef);
  const mistakeAt = mistakePos(frames, fix);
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

      <div style={{ position: "relative", flex: 1, minHeight: 0, display: "flex" }}>
        <canvas ref={canvasRef} style={{ flex: 1, minHeight: 0, width: "100%", objectFit: "contain" }} />
        {error && (
          <div role="alert" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center",
            justifyContent: "center", textAlign: "center", padding: 16, color: "#ffc14c",
            fontFamily: "'Anton',sans-serif", letterSpacing: "0.05em" }}>
            {error}
          </div>
        )}
      </div>

      {fix && mistakeAt != null && (
        <div style={{ fontFamily: "'Anton',sans-serif", fontSize: 18, letterSpacing: "0.05em",
          color: RING, textAlign: "center" }}>
          {(fix.say || `${fix.fix} ${fix.joint}`).toUpperCase()}
        </div>
      )}

      <input type="range" aria-label="Move through your attempt" min={0} max={duration || 1} disabled={duration === 0}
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
          <button type="button" onClick={() => { setPlaying(false); seek(mistakeAt); onExplain?.(); }} style={btn(RING)}>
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
