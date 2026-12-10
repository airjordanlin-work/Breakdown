import { useRef, useEffect } from "react";
if (typeof CanvasRenderingContext2D !== "undefined" && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    r = Math.min(r || 0, w / 2, h / 2);
    this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath();
  };
}

const CONNECTIONS = [
  [11,12],[11,13],[13,15],[12,14],[14,16],
  [11,23],[12,24],[23,24],
  [23,25],[25,27],[24,26],[26,28],
];

// Light screen (the phone): cream page, ink bones with a yellow core. The second screen
// (mirror, on a dark page) passes `dark` and gets a light skeleton instead.
const OK = "#00c389", MID = "#ffd23f", BAD = "#ff3d81", PINK = "#ff3d81", INK = "#2b1055", CREAM = "#fff4d6";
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

// The mannequin: tapered limbs, hands, feet, a torso with a waist and a friendly head, in brand
// colors with a soft ink outline. Small joint dots (green, yellow or pink by how well the joint was
// seen) stay on top so the pose is still easy to judge. Thickness follows the shoulder width.
function capsule(ctx, a, b, r1, r2) {   // a limb that tapers from radius r1 at a to r2 at b
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  ctx.beginPath();
  ctx.moveTo(a[0] + nx * r1, a[1] + ny * r1); ctx.lineTo(b[0] + nx * r2, b[1] + ny * r2);
  ctx.arc(b[0], b[1], r2, Math.atan2(ny, nx), Math.atan2(-ny, -nx), true);
  ctx.lineTo(a[0] - nx * r1, a[1] - ny * r1);
  ctx.arc(a[0], a[1], r1, Math.atan2(-ny, -nx), Math.atan2(ny, nx), true);
  ctx.closePath();
}

function drawSkeleton(ctx, W, H, landmarks, visibility, dark) {
  if (!landmarks || landmarks.length === 0) return;
  const P = (i) => [landmarks[i][0] * W, landmarks[i][1] * H];
  const has = (...ids) => ids.every((i) => i < landmarks.length);
  const vis = (i) => visibility[i] || 0;
  const alpha = (...ids) => Math.min(...ids.map((i) => LINE_ALPHA(vis(i), vis(i))));
  const outline = dark ? "#060608" : INK;
  const limbFill = dark ? "#ffffff" : PINK;
  const torsoFill = dark ? "#d8d8d8" : MID;
  const shoulder = has(11, 12) ? Math.hypot(P(11)[0] - P(12)[0], P(11)[1] - P(12)[1]) : W * 0.2;
  const u = Math.min(Math.max(shoulder * 0.19, 7), 26);   // base radius of a limb
  const edge = 3.5;
  ctx.lineJoin = "round"; ctx.lineCap = "round";

  // draw one shape twice: a slightly bigger ink one under, the colored one on top
  const shape = (build, fill, a) => {
    ctx.globalAlpha = a;
    build(edge); ctx.fillStyle = outline; ctx.fill();
    build(0); ctx.fillStyle = fill; ctx.fill();
  };
  const limb = (i, j, r1, r2, fill = limbFill) => {
    if (!has(i, j)) return;
    shape((e) => capsule(ctx, P(i), P(j), r1 + e, r2 + e), fill, alpha(i, j));
  };

  // floor shadow under the feet: grounds the figure
  if (!dark && has(27, 28)) {
    const fy = Math.max(P(27)[1], P(28)[1]) + u * 0.8, fx = (P(27)[0] + P(28)[0]) / 2;
    const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, shoulder * 1.4);
    g.addColorStop(0, "rgba(43,16,85,0.18)"); g.addColorStop(1, "rgba(43,16,85,0)");
    ctx.save(); ctx.translate(0, fy); ctx.scale(1, 0.18); ctx.translate(0, -fy);
    ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(fx - shoulder * 1.5, fy - shoulder * 1.5, shoulder * 3, shoulder * 3); ctx.restore();
  }

  // legs (thigh, shin, foot), then arms (upper arm, forearm, hand), torso over the tops, head last
  for (const [hip, knee, ankle, toe] of [[23, 25, 27, 31], [24, 26, 28, 32]]) {
    limb(hip, knee, u * 1.15, u * 0.9);
    limb(knee, ankle, u * 0.9, u * 0.62);
    if (has(ankle, toe)) limb(ankle, toe, u * 0.62, u * 0.5, outline === INK ? INK : "#fff");   // foot
  }
  for (const [sh, el, wr] of [[11, 13, 15], [12, 14, 16]]) {
    limb(sh, el, u * 0.95, u * 0.75);
    limb(el, wr, u * 0.75, u * 0.55);
    if (has(wr)) shape((e) => { ctx.beginPath(); ctx.arc(P(wr)[0], P(wr)[1], u * 0.62 + e, 0, Math.PI * 2); }, "#fff", alpha(wr));   // hand
  }
  if (has(11, 12, 23, 24)) {   // a shaped torso: rounded shoulders, a waist, a flare to the hips
    const [ls, rs, rh, lh] = [11, 12, 24, 23].map(P);
    const mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    const cx = (ls[0] + rs[0] + lh[0] + rh[0]) / 4;
    const waist = (p, q) => { const m = mix(p, q, 0.55); return [m[0] + (cx - m[0]) * 0.2, m[1]]; };
    const wl = waist(ls, lh), wr = waist(rs, rh);
    const lift = u * 0.5;
    const body = () => {
      ctx.beginPath(); ctx.moveTo(...ls);
      const top = mix(ls, rs, 0.5);
      ctx.quadraticCurveTo(top[0], top[1] - lift, rs[0], rs[1]);          // shoulder line, a little arched
      ctx.quadraticCurveTo(...mix(rs, wr, 0.5).map((v, i) => v + (i ? 0 : u * 0.35 * Math.sign(rs[0] - cx))), ...wr);
      ctx.quadraticCurveTo(...mix(wr, rh, 0.5).map((v, i) => v + (i ? 0 : u * 0.3 * Math.sign(rs[0] - cx))), ...rh);
      const bot = mix(lh, rh, 0.5);
      ctx.quadraticCurveTo(bot[0], bot[1] + lift * 0.8, lh[0], lh[1]);     // hips, rounded underneath
      ctx.quadraticCurveTo(...mix(lh, wl, 0.5).map((v, i) => v + (i ? 0 : u * 0.3 * Math.sign(ls[0] - cx))), ...wl);
      ctx.quadraticCurveTo(...mix(wl, ls, 0.5).map((v, i) => v + (i ? 0 : u * 0.35 * Math.sign(ls[0] - cx))), ...ls);
      ctx.closePath();
    };
    ctx.globalAlpha = alpha(11, 12, 23, 24);
    body(); ctx.lineWidth = u * 1.1 + edge * 2; ctx.strokeStyle = outline; ctx.stroke();
    body(); ctx.lineWidth = u * 1.1; ctx.strokeStyle = torsoFill; ctx.stroke();
    body(); ctx.fillStyle = torsoFill; ctx.fill();
  }
  if (has(0) && vis(0) > 0.3) {
    let [hx, hy] = P(0);
    const r = Math.max(u * 1.45, 14);
    if (has(11, 12)) {   // neck: the head sits close to the shoulders, whatever the nose data says
      const nx = (P(11)[0] + P(12)[0]) / 2, ny = (P(11)[1] + P(12)[1]) / 2;
      const ddx = hx - nx, ddy = hy - ny, dd = Math.hypot(ddx, ddy) || 1;
      const reach = Math.min(Math.max(dd, r * 1.35), r * 1.75);
      hx = nx + (ddx / dd) * reach; hy = ny + (ddy / dd) * reach;
      ctx.globalAlpha = 1; shape((e) => capsule(ctx, [nx, ny], [hx, hy], u * 0.55 + e, u * 0.5 + e), limbFill, 1);
    }
    ctx.globalAlpha = 1;
    shape((e) => { ctx.beginPath(); ctx.arc(hx, hy, r + e, 0, Math.PI * 2); }, "#fff", 1);
    ctx.save();   // eyes and a smile, turned with the head so a flipped pose still reads
    const tilt = has(11, 12) ? Math.atan2(hy - (P(11)[1] + P(12)[1]) / 2, hx - (P(11)[0] + P(12)[0]) / 2) + Math.PI / 2 : 0;
    ctx.translate(hx, hy); ctx.rotate(tilt);
    ctx.fillStyle = INK; ctx.strokeStyle = INK; ctx.lineCap = "round";
    for (const dx of [-0.34, 0.34]) { ctx.beginPath(); ctx.arc(r * dx, -r * 0.12, Math.max(r * 0.12, 2), 0, Math.PI * 2); ctx.fill(); }
    ctx.lineWidth = Math.max(r * 0.1, 2); ctx.beginPath(); ctx.arc(0, r * 0.05, r * 0.46, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  for (const i of new Set(CONNECTIONS.flat())) {   // joint dots, small and quiet
    if (i >= landmarks.length || [11, 12, 23, 24].includes(i)) continue;
    const [x, y] = P(i);
    ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.fillStyle = outline; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fillStyle = JOINT_COLOR(vis(i)); ctx.fill();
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

// stage: { top, bottom } in px. When given (the phone), the figure is drawn inside a white stage card
// between the top bar and the bottom buttons, so nothing covers its legs, with the move name as a big
// graffiti tag behind it. Without it (the second screen) the figure fills the canvas as before.
function drawStage(ctx, W, H, top, bottom, title) {
  const x = 16, y = top, w = W - 32, h = H - top - bottom, r = 28;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = "rgba(255,255,255,0.62)"; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
  ctx.restore();
  if (title) {
    // small tag on the bottom edge of the card, clear of the figure
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.clip();
    const size = 20;
    ctx.font = `800 ${size}px Baloo, Fredoka, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const label = title.toUpperCase(), tw = Math.min(ctx.measureText(label).width + 28, w - 24);
    ctx.beginPath(); ctx.roundRect(x + w / 2 - tw / 2, y + h - 38, tw, 28, 14);
    ctx.fillStyle = "rgba(255,210,63,0.9)"; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = INK; ctx.fillText(label, x + w / 2, y + h - 24, tw - 16);
    ctx.restore();
  }
}

export default function SkeletonCanvas({
  landmarks, visibility, ghostBones, ghostAnchor,
  aligned, mirror=false, clear=false, dark=false, stage=null, title="",
}) {
  const canvasRef    = useRef(null);
  const containerRef = useRef(null);
  const insetRef     = useRef(stage ? stage.top : 0);   // eases toward stage.top when a caption comes and goes
  const drawRef      = useRef(null);
  const camRef       = useRef({ k: 1, cx: 0.5, cy: 0.55 });   // gentle auto-zoom so the body fills the card

  drawRef.current = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (clear) ctx.clearRect(0, 0, W, H);   // a camera picture sits underneath
    else drawBackground(ctx, W, H, dark);

    ctx.save();
    let fw = W, fh = H;
    if (stage) {
      const top = insetRef.current, bottom = stage.bottom;
      drawStage(ctx, W, H, top, bottom, title);
      const sw = W - 32, sh = H - top - bottom, k0 = Math.min(sw / W, sh / H);
      // fit the visible body (head to toes) into ~88% of the card, easing slowly so it never jitters
      const cam = camRef.current;
      if (landmarks && landmarks.length > 32) {
        const ids = [0, 11, 12, 15, 16, 23, 24, 25, 26, 27, 28, 31, 32];
        const vis = ids.filter((i) => (visibility?.[i] ?? 1) > 0.3);
        if (vis.length > 6) {
          const ys = vis.map((i) => landmarks[i][1]), xs = vis.map((i) => landmarks[i][0]);
          const y0 = Math.min(...ys), y1 = Math.max(...ys), x0 = Math.min(...xs), x1 = Math.max(...xs);
          const bh = Math.max(y1 - y0 + 0.08, 0.2), bw = Math.max(x1 - x0 + 0.08, 0.2);
          const want = Math.max(1, Math.min(1.55, (0.86 * sh) / (bh * H * k0), (0.92 * sw) / (bw * W * k0)));
          cam.k += (want - cam.k) * 0.06;
          cam.cx += ((x0 + x1) / 2 - cam.cx) * 0.06;
          cam.cy += ((y0 + y1) / 2 - cam.cy) * 0.06;
        }
      }
      const k = k0 * cam.k;
      ctx.beginPath(); ctx.roundRect(16, top, sw, sh, 28); ctx.clip();
      ctx.translate(16 + sw / 2 - cam.cx * W * k, top + sh / 2 - cam.cy * H * k - 16); ctx.scale(k, k);
    }
    if (landmarks && landmarks.length > 0) {
      // Mirror view (second screen): flip the body but never the text.
      ctx.save();
      if (mirror) { ctx.translate(fw, 0); ctx.scale(-1, 1); }
      drawGhost(ctx, fw, fh, ghostBones, ghostAnchor, aligned);
      drawSkeleton(ctx, fw, fh, landmarks, visibility || [], dark);
      ctx.restore();
    }
    ctx.restore();
  };

  // keep the canvas sharp on retina screens and redraw when the box changes size
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const ro = new ResizeObserver(() => drawRef.current?.());
    ro.observe(container);
    return () => ro.disconnect();
  }, []);

  useEffect(() => { drawRef.current?.(); },
    [landmarks, visibility, ghostBones, ghostAnchor, aligned, mirror, clear, dark, stage?.bottom, title]);

  // ease the stage top when a caption appears or goes away (instant for reduced motion)
  useEffect(() => {
    if (!stage) return;
    const target = stage.top;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let raf;
    const step = () => {
      const d = target - insetRef.current;
      if (reduce || Math.abs(d) < 0.5) { insetRef.current = target; drawRef.current?.(); return; }
      insetRef.current += d * 0.28; drawRef.current?.();
      raf = requestAnimationFrame(step);
    };
    step();
    return () => cancelAnimationFrame(raf);
  }, [stage?.top]);   // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={containerRef} style={{ width:"100%", height:"100%", position:"relative" }}>
      <canvas
        ref={canvasRef}
        style={{ display:"block", width:"100%", height:"100%" }}
      />
    </div>
  );
}
