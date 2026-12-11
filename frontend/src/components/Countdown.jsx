import { useEffect, useState } from "react";

// A few seconds after Start so the dancer can step back from the phone. Big numbers readable
// from across the room, spoken with the phone's own voice when it has one. Tap to skip.
export const COUNTDOWN_FROM = 5;

export default function Countdown({ onDone, from = COUNTDOWN_FROM, speak = true }) {
  const [n, setN] = useState(from);

  useEffect(() => {
    if (speak) {
      try {
        const synth = window.speechSynthesis;
        if (synth) {
          synth.cancel();
          const u = new SpeechSynthesisUtterance(n > 0 ? String(n) : "Go!");
          u.rate = 1.05;
          synth.speak(u);
        }
      } catch { /* no voice on this device: the numbers still show */ }
    }
    const t = setTimeout(() => (n > 0 ? setN(n - 1) : onDone()), n > 0 ? 1000 : 700);
    return () => clearTimeout(t);
  }, [n, onDone, speak]);

  return (
    <div className="countdown" role="dialog" aria-label="Get ready" onClick={onDone}>
      <div className="bubble yellow countdown-hint"><small>Get ready</small>Step back so the phone can see all of you</div>
      <div className="countdown-num" key={n} aria-live="assertive">{n > 0 ? n : "Go!"}</div>
      <div className="countdown-skip">Tap to skip</div>
    </div>
  );
}
