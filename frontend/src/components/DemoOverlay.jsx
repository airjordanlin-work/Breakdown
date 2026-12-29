import { useEffect } from "react";
import MovePreview from "./MovePreview";
import "../styles/move-library.css";

// Slow demo of the practiced move, shown over the session view when the
// dancer taps SHOW ME. The camera keeps running underneath; the coach stays
// quiet until the demo has played `loops` times, then the overlay closes.
export default function DemoOverlay({ demo, onClose }) {
  useEffect(() => {
    if (!demo) return;
    const ms = (demo.seconds || 3) / demo.speed * demo.loops * 1000;
    const t = setTimeout(onClose, ms);
    return () => clearTimeout(t);
  }, [demo, onClose]);

  if (!demo) return null;
  return (
    <div role="dialog" aria-label={`Demo of ${demo.move_name}`} className="demo">
      <div className="demo-top">
        <span className="pill yellow">Demo · {demo.move_name}</span>
        <button type="button" className="pill" onClick={onClose}>Close</button>
      </div>
      {demo.focus && <div className="bubble demo-focus"><small>Look here</small>Watch the {demo.focus}</div>}
      <div className="library demo-stage">
        <MovePreview moveId={demo.move_id} title={demo.move_name}
          highlight={demo.highlight} initialSpeed={demo.speed} compact />
      </div>
      <button type="button" className="btn" onClick={onClose}>My turn!</button>
    </div>
  );
}
