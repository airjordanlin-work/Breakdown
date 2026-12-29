// Hold to talk to the coach (push-to-talk). Press and hold, speak, let go.
// The pointer is captured, so letting go anywhere sends the clip. Only the
// browser cancelling the touch (pointercancel, e.g. a system gesture) drops it.
// What the coach heard and any microphone note are shown by the session screen.
const LABELS = {
  idle: "Hold to talk",
  listening: "Listening",
  transcribing: "Hearing you",
  thinking: "Thinking",
  speaking: "Coach",
};

export default function TalkButton({ state = "idle", holding, disabled, onStart, onEnd, onCancel }) {
  const busy = state !== "idle" && !holding;
  const down = (e) => {
    if (disabled || busy) return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not supported */ }
    onStart();
  };
  const up = (e) => { e.preventDefault(); if (holding) onEnd(); };
  const cancel = () => { if (holding) onCancel(); };
  return (
    <button
      type="button"
      className={`talk-btn ${holding ? "on" : ""} ${busy ? "busy" : ""}`}
      aria-label="Hold to talk to the coach"
      aria-pressed={!!holding}
      disabled={disabled}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
        <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
        <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
      </svg>
      <span>{holding ? LABELS.listening : LABELS[state] || LABELS.idle}</span>
    </button>
  );
}
