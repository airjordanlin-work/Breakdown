import { useRef, useEffect } from "react";

const CONNECTIONS = [
  [11,12],[11,13],[13,15],[12,14],[14,16],
  [11,23],[12,24],[23,24],
  [23,25],[25,27],[24,26],[26,28],
];

// Light screen (the phone): cream page, ink bones with a yellow core. The second screen
// (mirror, on a dark page) passes `dark` and gets a light skeleton instead.
const OK = "#00c389", MID = "#ffd23f", BAD = "#ff3d81", INK = "#2b1055", CREAM = "#fff4d6";
const JOINT_COLOR = (v) => v >= 0.7 ? OK : v >= 0.4 ? MID : BAD;
const LINE_ALPHA = (va, vb) => {
  const avg = (va + vb) / 2;
  return avg >= 0.7 ? 1 : avg >= 0.4 ? 0.5 : 0.15;
};

function drawBackground(ctx, W, H, dark) {
  ctx.fillStyle = dark ? "#060608" : CREAM;
  ctx.fillRect(0, 0, W, H);
  if (dark) return;
  // two soft paint blobs, like the other screens
  for (const [x, y, r, c] of [[W * 0.95, H * 0.08, W * 0.5, "255,210,63"], [W * 0.02, H * 0.72, W * 0.42, "255,179,207"]]) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${c},0.9)`); g.addColorStop(0.7, `rgba(${c},0.55)`); g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
}

function drawSkeleton(ctx, W, H, landmarks, visibility, dark) {
  if (!landmarks || landmarks.length === 0) return;
  ctx.lineCap = "round";
  const bones = CONNECTIONS.filter(([a, b]) => a < landmarks.length && b < landmarks.length);
  const seg = (a, b) => { ctx.beginPath(); ctx.moveTo(landmarks[a][0] * W, landmarks[a][1] * H); ctx.lineTo(landmarks[b][0] * W, landmarks[b][1] * H); ctx.stroke(); };
  for (const [a, b] of bones) {          // outline first, then the colored core
    ctx.globalAlpha = LINE_ALPHA(visibility[a] || 0, visibility[b] || 0);
    ctx.strokeStyle = dark ? "#060608" : INK; ctx.lineWidth = 11; seg(a, b);
    ctx.strokeStyle = dark ? "#fff" : MID; ctx.lineWidth = 5; seg(a, b);
  }
  ctx.globalAlpha = 1;
  const mapped = new Set(CONNECTIONS.flat());
  for (const i of mapped) {
    if (i >= landmarks.length) continue;
    const x = landmarks[i][0] * W, y = landmarks[i][1] * H;
    ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fillStyle = dark ? "#060608" : INK; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fillStyle = JOINT_COLOR(visibility[i] || 0); ctx.fill();
  }
}

function drawGhost(ctx, W, H, ghostBones, anchor, aligned) {
  if (!ghostBones || ghostBones.length === 0 || !anchor) return;
  const { hip_cx, hip_cy, scale } = anchor;
  if (!scale || scale <= 0) return;

  const toPixel = (bx, by) => [
    hip_cx * W + bx * scale * W,
    hip_cy * H + by * scale * W,
  ];

  const color = aligned ? "rgba(0,195,137," : "rgba(255,61,129,";
  const alpha = aligned ? 0.9 : 0.75;

  for (const [x1,y1,x2,y2] of ghostBones) {
    const [px1,py1] = toPixel(x1,y1);
    const [px2,py2] = toPixel(x2,y2);
    if (!aligned) ctx.setLineDash([8,5]);
    ctx.beginPath(); ctx.moveTo(px1,py1); ctx.lineTo(px2,py2);
    ctx.strokeStyle = `${color}${alpha})`; ctx.lineWidth = 4; ctx.stroke();
    ctx.setLineDash([]);
  }

  const seen = new Set();
  for (const [x1,y1,x2,y2] of ghostBones) {
    for (const [bx,by] of [[x1,y1],[x2,y2]]) {
      const k = `${bx},${by}`;
      if (seen.has(k)) continue; seen.add(k);
      const [px,py] = toPixel(bx,by);
      ctx.beginPath(); ctx.arc(px,py,7,0,Math.PI*2);
      ctx.fillStyle="rgba(43,16,85,0.55)"; ctx.fill();
      ctx.beginPath(); ctx.arc(px,py,4,0,Math.PI*2);
      ctx.fillStyle=`${color}0.75)`; ctx.fill();
    }
  }

  // head
  const [hx,hy] = toPixel(0,-1.90);
  const hr = Math.max(scale * W * 0.10, 10);
  ctx.beginPath(); ctx.arc(hx,hy,hr,0,Math.PI*2);
  if (aligned) { ctx.fillStyle=`${color}0.35)`; ctx.fill(); }
  ctx.strokeStyle=`${color}${alpha})`; ctx.lineWidth=2; ctx.stroke();
}

export default function SkeletonCanvas({
  landmarks, visibility, ghostBones, ghostAnchor,
  aligned, mirror=false, clear=false, dark=false,
}) {
  const canvasRef    = useRef(null);
  const containerRef = useRef(null);

  // resize canvas to match container
  useEffect(() => {
    const canvas    = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ro = new ResizeObserver(() => {
      canvas.width  = container.clientWidth;
      canvas.height = container.clientHeight;
    });
    ro.observe(container);
    canvas.width  = container.clientWidth;
    canvas.height = container.clientHeight;
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const W = canvas.width, H = canvas.height;
    if (!W || !H) return;

    if (clear) {
      ctx.clearRect(0,0,W,H);   // a camera picture sits underneath
    } else {
      drawBackground(ctx, W, H, dark);
    }

    const hasBody = landmarks && landmarks.length > 0;
    if (hasBody) {
      // Mirror view (second screen): flip the body but never the text.
      ctx.save();
      if (mirror) { ctx.translate(W, 0); ctx.scale(-1, 1); }
      drawGhost(ctx, W, H, ghostBones, ghostAnchor, aligned);
      drawSkeleton(ctx, W, H, landmarks, visibility||[], dark);
      ctx.restore();
    }

  }, [landmarks, visibility, ghostBones, ghostAnchor, aligned, mirror, clear, dark]);

  return (
    <div ref={containerRef} style={{ width:"100%", height:"100%", position:"relative" }}>
      <canvas
        ref={canvasRef}
        style={{ display:"block", width:"100%", height:"100%" }}
      />
    </div>
  );
}