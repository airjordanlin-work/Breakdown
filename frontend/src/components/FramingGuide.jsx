// Full-body framing guide shown until the whole dancer has been in frame for a
// moment (see framing.js). The dashed outline is where the body should fit.
export default function FramingGuide({ problem }) {
  return (
    <div className="framing-guide" role="status" aria-live="polite">
      <div className="framing-outline" aria-hidden="true">
        <svg viewBox="0 0 100 200" preserveAspectRatio="xMidYMid meet">
          <g fill="#ffd23f" fillOpacity="0.75">
            <circle cx="50" cy="26" r="13" />
            <path d="M30 50 Q50 44 70 50 L65 112 Q50 118 35 112 Z" />
            <g stroke="#ffd23f" strokeOpacity="0.75" strokeWidth="11" strokeLinecap="round" fill="none">
              <path d="M30 54 L16 96 M70 54 L84 96 M42 112 L38 178 M58 112 L62 178" />
            </g>
          </g>
        </svg>
      </div>
      <div className="bubble framing-text">
        <small>Get in frame</small>
        <div className="framing-problem">{problem || "Hold still"}</div>
      </div>
    </div>
  );
}
