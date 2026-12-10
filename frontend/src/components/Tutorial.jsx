import { useState } from "react";

const KEY = "breakdown_tutorial_done";

// True once the dancer has finished or skipped the first-launch tutorial on this phone.
export function tutorialSeen() {
  try { return localStorage.getItem(KEY) === "1"; } catch { return true; }
}
function markSeen() {
  try { localStorage.setItem(KEY, "1"); } catch { /* private mode: it shows again next time */ }
}

// Three hand-drawn pictures, in the brand colors.
const INK = "#2b1055", PINK = "#ff3d81", YEL = "#ffd23f";
const art = {
  phone: (
    <svg viewBox="0 0 200 160" aria-hidden="true">
      <line x1="10" y1="140" x2="190" y2="140" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      <g transform="rotate(-12 100 100)">
        <rect x="70" y="30" width="62" height="110" rx="12" fill="#fff" stroke={INK} strokeWidth="6" />
        <circle cx="101" cy="52" r="7" fill={PINK} stroke={INK} strokeWidth="3" />
        <rect x="80" y="70" width="42" height="56" rx="6" fill={YEL} />
      </g>
      <path d="M150 60 q16 -4 26 8 M156 80 q20 -2 28 14" fill="none" stroke={PINK} strokeWidth="5" strokeLinecap="round" />
    </svg>
  ),
  back: (
    <svg viewBox="0 0 200 160" aria-hidden="true">
      <line x1="10" y1="140" x2="190" y2="140" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      <rect x="14" y="96" width="26" height="44" rx="6" fill="#fff" stroke={INK} strokeWidth="5" />
      <circle cx="150" cy="58" r="14" fill={INK} />
      <path d="M150 72 V112 M150 84 L130 104 M150 84 L170 104 M150 112 L136 140 M150 112 L164 140" fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M62 110 H112 M100 98 L114 110 L100 122" fill="none" stroke={PINK} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  move: (
    <svg viewBox="0 0 200 160" aria-hidden="true">
      <line x1="10" y1="140" x2="190" y2="140" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      <circle cx="100" cy="46" r="14" fill={INK} />
      <path d="M100 60 L96 100 M98 74 L66 60 M98 74 L132 86 M96 100 L76 140 M96 100 L122 126" fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M40 40 l8 8 M48 40 l-8 8 M156 36 l10 10 M166 36 l-10 10 M150 110 q14 -6 22 4" fill="none" stroke={PINK} strokeWidth="5" strokeLinecap="round" />
    </svg>
  ),
};

const STEPS = [
  { art: art.phone, title: "Prop up your phone", text: "Lean it on something, low on the floor, camera facing you." },
  { art: art.back, title: "Step back", text: "Stand 2 to 3 meters away so the phone can see all of you." },
  { art: art.move, title: "Move!", text: "Do the move. Hold the mic button any time to talk to your coach." },
];

// First launch only: three short steps, skippable at any point.
export default function Tutorial({ onDone }) {
  const [i, setI] = useState(0);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;
  const finish = () => { markSeen(); onDone(); };
  return (
    <div className="tutorial" role="dialog" aria-label="How it works">
      <button type="button" className="pill tutorial-skip" onClick={finish}>Skip</button>
      <div className="tutorial-body" key={i}>
        <div className="tutorial-art">{step.art}</div>
        <div className="tutorial-count">Step {i + 1} of {STEPS.length}</div>
        <h2>{step.title}</h2>
        <p>{step.text}</p>
        <div className="tutorial-dots" aria-hidden="true">
          {STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}
        </div>
      </div>
      <button type="button" className="btn" onClick={() => (last ? finish() : setI(i + 1))}>
        {last ? "Let's go!" : "Next"}
      </button>
    </div>
  );
}
