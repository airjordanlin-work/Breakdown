// A small cheer for a clean attempt: 28 bits of paper in the brand colors fall once and are gone.
// Plain spans and CSS, nothing to load. Hidden when the phone asks for reduced motion.
const COLORS = ["#d7fa53", "#c8b9fa", "#191820", "#ffc2ab", "#7a5be0"];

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
