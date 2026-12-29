import { useEffect, useRef } from "react";
import { CAPTION_SIZES } from "./CoachCue";

const SIZE_LABELS = ["S", "M", "L"];

function Row({ label, on, onClick, disabled, aria }) {
  return (
    <button type="button" className="menu-row" onClick={onClick} disabled={disabled}
      aria-pressed={on} aria-label={aria}>
      <span>{label}</span>
      <span className="sw" aria-hidden="true" />
    </button>
  );
}

// The one menu for the settings nobody needs mid-move: typing to the coach,
// spoken cues while dancing, caption size and the debug view.
export default function SessionMenu({
  open, onClose, wsReady, typeMode, onToggleType, liveCues, onToggleLiveCues,
  capSize, onCaptionSize, debug, onToggleDebug,
}) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    ref.current?.querySelector("button")?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      <div className="menu-backdrop" onClick={onClose} aria-hidden="true" />
      <div className="menu-sheet" role="dialog" aria-label="Settings" ref={ref}>
        <Row label="Type to coach" on={typeMode} onClick={onToggleType} />
        <Row label="Live cues" on={liveCues} onClick={onToggleLiveCues} disabled={!wsReady}
          aria="Spoken cues while you dance" />
        <div className="menu-row menu-size" role="group" aria-label="Caption text size">
          <span>Text size</span>
          <span className="picker">
            {CAPTION_SIZES.map((_, i) => (
              <button key={i} type="button" aria-pressed={capSize === i} onClick={() => onCaptionSize(i)}
                aria-label={`Caption size ${SIZE_LABELS[i]}`}>
                {SIZE_LABELS[i]}
              </button>
            ))}
          </span>
        </div>
        <Row label="Debug info" on={debug} onClick={onToggleDebug} />
      </div>
    </>
  );
}
