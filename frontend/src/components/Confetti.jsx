// A small cheer for a clean attempt: 28 bits of paper in the brand colors fall once and are gone.
// Plain spans and CSS, nothing to load. Hidden when the phone asks for reduced motion.
const COLORS = ["#ff3d81", "#ffd23f", "#2b1055", "#00c389", "#ffffff"];

export default function Confetti() {
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 28 }, (_, i) => (
        <i key={i} style={{
          left: `${(i * 37) % 100}%`,
          background: COLORS[i % COLORS.length],
          animationDelay: `${(i % 7) * 0.07}s`,
          animationDuration: `${1.5 + (i % 5) * 0.2}s`,
          transform: `rotate(${i * 47}deg)`,
          width: 8 + (i % 3) * 4, height: 12 + (i % 4) * 3,
          borderRadius: i % 3 === 0 ? "50%" : 2,
        }} />
      ))}
    </div>
  );
}
