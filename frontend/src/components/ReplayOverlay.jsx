import { useRef } from "react";
import { SPEEDS, mistakePos } from "../replayPlayback";
import { useReplayPlayer } from "../hooks/useReplayPlayer";

const sentence = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

// Lets the dancer watch their own attempt from the phone's memory: play or pause, drag to any
// moment, pick a speed, tap "Fix this" to jump to the mistake (the coach says what to change),
// then try again. Nothing is uploaded.
const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
const SPEED_WORDS = { SLOW: "Slow", HALF: "Half", NORMAL: "Normal" };

export default function ReplayOverlay({ frames, fix, moveName, onClose, onTryAgain, onExplain }) {
  const canvasRef = useRef(null);
  const { pos, duration, playing, speed, setSpeed, error, seek, setPlaying, togglePlay } =
    useReplayPlayer(frames, fix, canvasRef);
  const mistakeAt = mistakePos(frames, fix);
  const atEnd = pos >= duration && !playing;
  const pct = duration ? Math.min(100, (pos / duration) * 100) : 0;
  const atMistake = mistakeAt != null && Math.abs(pos - mistakeAt) < 0.35;
  const showMistake = () => { setPlaying(false); seek(mistakeAt); onExplain?.(); };

  return (
    <div role="dialog" aria-label="Watch your attempt" className="replay">
      <header className="replay-head">
        <p className="replay-crumb">{moveName ? `${moveName} / Replay` : "Replay"}</p>
        <h2>Replay</h2>
        <span className={`replay-status ${playing ? "" : "paused"}`} role="status">
          {playing ? "▶  Playing" : "Ⅱ  Paused"}
        </span>
      </header>

      <div className="replay-stage">
        <canvas ref={canvasRef} />
        {error && <div role="alert" className="replay-error">{error}</div>}
        {fix && mistakeAt != null && (
          <button type="button" className={`replay-callout ${atMistake ? "on" : ""}`} onClick={showMistake}>
            Fix this
          </button>
        )}
        {fix && mistakeAt != null && (
          <div className="replay-tip">
            <small>Coach tip</small>
            <p>{sentence(fix.say || `${fix.fix} ${fix.joint}`)}</p>
          </div>
        )}
      </div>

      <div className="replay-scrub">
        <input type="range" className="replay-slider" aria-label="Move through your attempt" min={0}
          max={duration || 1} disabled={duration === 0} step={0.01} value={pos}
          style={{ "--pct": `${pct}%` }}
          onChange={(e) => { setPlaying(false); seek(Number(e.target.value)); }} />
        <div className="replay-times"><span>{clock(pos)}</span><span>{clock(duration)}</span></div>
      </div>

      <div className="replay-chips">
        <button type="button" className="chip" aria-pressed={!playing} onClick={togglePlay}
          aria-label={playing ? "Pause" : atEnd ? "Play again" : "Play"}>
          <span aria-hidden="true">{playing ? "Ⅱ" : "▶"}</span> {playing ? "Pause" : atEnd ? "Again" : "Play"}
        </button>
        {SPEEDS.map((s) => (
          <button key={s.label} type="button" className="chip" aria-pressed={speed === s.value} onClick={() => setSpeed(s.value)}>
            {SPEED_WORDS[s.label] || sentence(s.label.toLowerCase())}
          </button>
        ))}
      </div>

      <div className="replay-actions">
        {onTryAgain && <button type="button" className="btn" onClick={onTryAgain}>Try again <span aria-hidden="true">↻</span></button>}
        <button type="button" className="back-link" onClick={onClose}><span aria-hidden="true">‹</span> Back to result</button>
      </div>
    </div>
  );
}
