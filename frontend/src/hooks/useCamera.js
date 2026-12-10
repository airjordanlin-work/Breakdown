import { useRef, useEffect, useCallback, useState } from "react";

// MediaPipe doesn't need full resolution. Downscaling makes each frame smaller
// to encode, send, and decode, and makes pose estimation faster.
const DEFAULT_MAX_WIDTH = 480;

// Replay pictures are taken on the phone at their own steady rate, apart from the
// pose frames, which wait for the backend and so slow down on a slow connection.
export const REPLAY_FPS = 15;
const REPLAY_MAX_WIDTH = 320;
const REPLAY_QUALITY = 0.6;

export function useCamera(onFrame, { fps = 30, maxWidth = DEFAULT_MAX_WIDTH, canSend, onReplayFrame } = {}) {
  const videoRef    = useRef(null);
  const canvasRef   = useRef(null);
  const intervalRef = useRef(null);
  const replayTimerRef = useRef(null);
  const replayCanvasRef = useRef(null);
  const onReplayRef = useRef(onReplayFrame);
  useEffect(() => { onReplayRef.current = onReplayFrame; }, [onReplayFrame]);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("CAMERA NEEDS HTTPS");
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 } } })
      .then((stream) => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      })
      .catch(() => setError("ALLOW CAMERA ACCESS"));
    return () => {
      clearInterval(intervalRef.current);
      clearInterval(replayTimerRef.current);
      if (videoRef.current?.srcObject)
        videoRef.current.srcObject.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const startCapture = useCallback(() => {
    clearInterval(intervalRef.current);
    clearInterval(replayTimerRef.current);
    replayTimerRef.current = setInterval(() => {
      const video = videoRef.current;
      if (!onReplayRef.current || !video || !video.videoWidth) return;
      if (!replayCanvasRef.current) replayCanvasRef.current = document.createElement("canvas");
      const canvas = replayCanvasRef.current;
      const scale = Math.min(1, REPLAY_MAX_WIDTH / video.videoWidth);
      const w = Math.round(video.videoWidth * scale);
      const h = Math.round(video.videoHeight * scale);
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      canvas.getContext("2d").drawImage(video, 0, 0, w, h);
      // Same clock as the pose frames (seconds), so a missed moment lines up.
      onReplayRef.current(canvas.toDataURL("image/jpeg", REPLAY_QUALITY).split(",")[1], Date.now() / 1000);
    }, 1000 / REPLAY_FPS);
    intervalRef.current = setInterval(() => {
      // Backpressure: if the backend is still working on the last frame,
      // skip this tick entirely instead of queueing a stale frame.
      if (canSend && !canSend()) return;

      const video  = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || !video.videoWidth) return;

      const scale = Math.min(1, maxWidth / video.videoWidth);
      const w = Math.round(video.videoWidth * scale);
      const h = Math.round(video.videoHeight * scale);
      if (canvas.width !== w)  canvas.width  = w;
      if (canvas.height !== h) canvas.height = h;

      canvas.getContext("2d").drawImage(video, 0, 0, w, h);
      onFrame(canvas.toDataURL("image/jpeg", 0.7).split(",")[1]);
    }, 1000 / fps);
  }, [onFrame, fps, maxWidth, canSend]);

  const stopCapture = useCallback(() => {
    clearInterval(intervalRef.current);
    clearInterval(replayTimerRef.current);
  }, []);
  return { videoRef, canvasRef, startCapture, stopCapture, error };
}