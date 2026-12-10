import { useEffect } from "react";
const TC = { Perfect: "#00c389", Close: "#ffd23f", Miss: "#ff3d81" };
const TIER_WORDS = { Perfect: "On point", Close: "Close", Miss: "Work on it" };
export default function KeyframeFlash({ result, onDone }) {
  useEffect(() => { const t = setTimeout(onDone, 2500); return () => clearTimeout(t); }, [result, onDone]);
  if (!result) return null;
  return (
    <div className="bubble keyframe-flash">
      <small>Rep</small>
      <div className="flash-title">{result.clean ? "Clean rep!" : "Keep working"}</div>
      {result.results.map((r, i) => (
        <div key={i} className="flash-line">
          <span>{r.joint}</span>
          <span style={{ color: r.tier === "Close" ? "#8a6a00" : TC[r.tier] }}>{TIER_WORDS[r.tier] ?? r.tier} · {r.diff}°</span>
        </div>
      ))}
    </div>
  );
}
