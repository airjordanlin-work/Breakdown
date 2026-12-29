import { useEffect, useState } from "react";

// Freeze stability from the wearable IMUs.
// While holding: live hold time + stability bar.
// After: a result card for a few seconds.

const TIER_COLOR = {
  "rock solid": "#00c389",
  steady:       "#00c389",
  shaky:        "#ffd23f",
  unstable:     "#ff3d81",
};
const LIMB = { wrist: "arm", leg: "legs" };
const RESULT_MS = 3500;

export default function FreezeMeter({ live, result }) {
  const [shown, setShown] = useState(null);

  useEffect(() => {
    if (!result) return;
    setShown(result);
    const t = setTimeout(() => setShown(null), RESULT_MS);
    return () => clearTimeout(t);
  }, [result]);

  const data = live || shown;
  if (!data) return null;

  const color = TIER_COLOR[data.tier] || "#6b4fa0";
  const wobbly = data.tier === "shaky" || data.tier === "unstable";

  return (
    <div className="bubble freeze-meter">
      <small>{live ? "Holding freeze" : "Freeze"}</small>
      <div className="flash-title">{live ? `${data.duration_s.toFixed(1)}s` : data.tier}</div>
      <div className="flash-off">
        {live ? `Stability ${data.stability}` : `${data.duration_s.toFixed(1)}s · stability ${data.stability}`}
      </div>
      {!live && wobbly && data.shakiest && (
        <div className="flash-off">Shakiest: {LIMB[data.shakiest] || data.shakiest}</div>
      )}
      <div className="meter"><i style={{ width: `${data.stability}%`, background: color }} /></div>
    </div>
  );
}
