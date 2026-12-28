// Draws the replay: a glowing skeleton on the dark stage, from pose landmarks only.
// Landmark numbers follow MediaPipe: 0 nose, 11/12 shoulders, 13/14 elbows, 15/16 wrists,
// 23/24 hips, 25/26 knees, 27/28 ankles. x and y are 0 to 1 over the (mirrored) camera view.

const BONES = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28],
];
export const BONE = "#d7fa53";   // lime, the app's accent
export const RING = "#ffc2ab";   // coral "fix this" color
const MIN_VIS = 0.3;
const MARGIN = 0.14;             // share of the stage kept empty around the dancer

// A fixed window over the whole clip, so the figure keeps its size and the dancer's travel is visible.
// `aspect` is the camera picture's width over height, so a pose is not stretched.
// Returns { map(x, y) -> [px, py], unit } for a canvas of W by H pixels.
export function fitView(frames, aspect, W, H) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const f of frames) {
    for (let i = 0; i < f.lm.length; i += 1) {
      if ((f.vis[i] ?? 1) < MIN_VIS) continue;
      const x = f.lm[i][0] * aspect, y = f.lm[i][1];
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (!Number.isFinite(x0)) { x0 = 0; y0 = 0; x1 = aspect; y1 = 1; }
  const w = Math.max(x1 - x0, 0.2), h = Math.max(y1 - y0, 0.2);
  const s = Math.min((W * (1 - 2 * MARGIN)) / w, (H * (1 - 2 * MARGIN)) / h);
  const ox = (W - w * s) / 2 - x0 * s, oy = (H - h * s) / 2 - y0 * s;
  return { map: (x, y) => [x * aspect * s + ox, y * s + oy], unit: s };
}

function strokeBones(ctx, pts, vis, width) {
  ctx.beginPath();
  for (const [a, b] of BONES) {
    if (!pts[a] || !pts[b] || (vis[a] ?? 1) < MIN_VIS || (vis[b] ?? 1) < MIN_VIS) continue;
    ctx.moveTo(pts[a][0], pts[a][1]);
    ctx.lineTo(pts[b][0], pts[b][1]);
  }
  ctx.lineWidth = width;
  ctx.stroke();
}

// Draws one pose: a wide soft halo, then a bright core, round joints and a head.
export function drawGlowSkeleton(ctx, pose, view) {
  const pts = pose.lm.map((p) => view.map(p[0], p[1]));
  const vis = pose.vis;
  const core = Math.max(4, view.unit * 0.012);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = BONE;
  ctx.shadowColor = BONE;
  ctx.shadowBlur = core * 5;
  ctx.globalAlpha = 0.45;
  strokeBones(ctx, pts, vis, core * 2.6);
  ctx.globalAlpha = 1;
  ctx.shadowBlur = core * 2;
  strokeBones(ctx, pts, vis, core);
  ctx.fillStyle = "#f9f6ee";
  ctx.shadowBlur = core * 3;
  for (const i of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    if (!pts[i] || (vis[i] ?? 1) < MIN_VIS) continue;
    ctx.beginPath(); ctx.arc(pts[i][0], pts[i][1], core * 1.1, 0, Math.PI * 2); ctx.fill();
  }
  if (pts[0] && pts[11] && pts[12] && (vis[0] ?? 1) >= MIN_VIS) {   // head, sized from the shoulders
    const sh = Math.hypot(pts[11][0] - pts[12][0], pts[11][1] - pts[12][1]);
    ctx.lineWidth = core;
    ctx.beginPath(); ctx.arc(pts[0][0], pts[0][1], Math.max(sh * 0.32, core * 2.5), 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

// The "fix this" ring on a dark outline, at a spot given as 0 to 1 over the camera view.
export function drawRing(ctx, spot, view) {
  const [x, y] = view.map(spot.x, spot.y);
  const r = Math.max(view.unit * 0.09, 14);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(4, r * 0.18) + 5;
  ctx.strokeStyle = "rgba(22, 21, 29, 0.75)";
  ctx.stroke();
  ctx.lineWidth -= 5;
  ctx.strokeStyle = RING;
  ctx.stroke();
  ctx.restore();
}
