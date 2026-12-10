import { useRef } from "react";
import { SPEEDS, mistakePos } from "../replayPlayback";
import { useReplayPlayer } from "../hooks/useReplayPlayer";

const sentence = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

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
    <div role="dialog" aria-label="Watch your attempt" className="replay">
      <div className="replay-top">
        <span className="pill yellow">Watch yourself</span>
        <button type="button" className="pill" onClick={onClose}>Close</button>
      </div>

      <div className="replay-stage">
        <canvas ref={canvasRef} />
        {error && <div role="alert" className="bubble yellow replay-error">{error}</div>}
      </div>

      {fix && mistakeAt != null && (
        <div className="bubble replay-fix"><small>Fix this</small>{sentence(fix.say || `${fix.fix} ${fix.joint}`)}</div>
      )}

      <input type="range" className="replay-slider" aria-label="Move through your attempt" min={0}
        max={duration || 1} disabled={duration === 0} step={0.01} value={pos}
        onChange={(e) => { setPlaying(false); seek(Number(e.target.value)); }} />

      <div className="replay-controls">
        <button type="button" className="play-btn" onClick={togglePlay}
          aria-label={playing ? "Pause" : atEnd ? "Play again" : "Play"}>
          {playing
            ? <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="4" width="5" height="16" rx="1.5" /><rect x="14" y="4" width="5" height="16" rx="1.5" /></svg>
            : <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" /></svg>}
        </button>
        <span className="picker">
          {SPEEDS.map((s) => (
            <button key={s.label} type="button" aria-pressed={speed === s.value} onClick={() => setSpeed(s.value)}>
              {sentence(s.label.toLowerCase())}
            </button>
          ))}
        </span>
      </div>
      {mistakeAt != null && (
        <button type="button" className="btn small sec" onClick={() => { setPlaying(false); seek(mistakeAt); onExplain?.(); }}>
          Show the mistake
        </button>
      )}

      {onTryAgain && <button type="button" className="btn" onClick={onTryAgain}>Try again!</button>}
    </div>
  );
}
