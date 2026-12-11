import { useEffect, useState } from "react";

// Caption sizes in px. The coach's spoken words always show as text (NFR-17);
// the dancer picks a size in the session menu.
export const CAPTION_SIZES = [24, 30, 38];

export default function CoachCue({ cue, size = CAPTION_SIZES[0] }) {
  const [visible, setVisible] = useState(false);
  const [displayed, setDisplayed] = useState("");

  useEffect(() => {
    if (!cue) return;
    setDisplayed(cue);
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 5000);
    // after the fade, remove it so a hidden caption never takes up room
    const t2 = setTimeout(() => setDisplayed(""), 5600);
    return () => { clearTimeout(t); clearTimeout(t2); };
  }, [cue]);

  if (!displayed) return null;

  return (
    <div className="bubble coach-cue" aria-live="polite" style={{ opacity: visible ? 1 : 0 }}>
      <small>Coach</small>
      <span style={{ fontSize: size }}>{displayed}</span>
    </div>
  );
}
