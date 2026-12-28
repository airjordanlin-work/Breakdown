import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useWebSocket } from "../hooks/useWebSocket";
import { useCamera }    from "../hooks/useCamera";
import { useCoachAudio } from "../hooks/useCoachAudio";
import { apiFetch }           from "../api";
import KeyframeFlash    from "../components/KeyframeFlash";
import SkeletonCanvas   from "../components/SkeletonCanvas";
import CoachCue, { CAPTION_SIZES } from "../components/CoachCue";
import FramingGuide     from "../components/FramingGuide";
import { INITIAL_FRAMING, nextFraming } from "../framing";
import "../styles/session.css";
import FreezeMeter      from "../components/FreezeMeter";
import DemoOverlay      from "../components/DemoOverlay";
import ResultCard       from "../components/ResultCard";
import ReplayOverlay    from "../components/ReplayOverlay";
import { useFrameBuffer } from "../hooks/useFrameBuffer";
import { useMicCapture, MAX_HOLD_MS } from "../hooks/useMicCapture";
import TalkButton       from "../components/TalkButton";
import ChatBox          from "../components/ChatBox";
import Wordmark          from "../components/Wordmark";
import Countdown         from "../components/Countdown";
import SessionMenu      from "../components/SessionMenu";


const CAPTION_SIZE_KEY = "breakdown_caption_size";

// Saved caption size index (0 small, 1 medium, 2 large), or small if unavailable.
function loadCaptionSize() {
  try {
    const n = Number(localStorage.getItem(CAPTION_SIZE_KEY));
    return Number.isInteger(n) && n >= 0 && n < CAPTION_SIZES.length ? n : 0;
  } catch {
    return 0;
  }
}

export default function Session({ sessionId, moveLabel = "", onEnd }) {
  const [landmarks,   setLandmarks]   = useState([]);
  const [visibility,  setVisibility]  = useState([]);
  const [ghostBones,  setGhostBones]  = useState([]);
  const [ghostAnchor, setGhostAnchor] = useState(null);
  const [aligned,     setAligned]     = useState(false);
  const [fillRatio,   setFillRatio]   = useState(0);
  const [moveName,    setMoveName]    = useState("");
  const [guidance,    setGuidance]    = useState(null);
  const [stats,       setStats]       = useState(null);
  const [scoreResult, setScoreResult] = useState(null);
  const [debugMode,   setDebugMode]   = useState(false);
  const [latencyMs,   setLatencyMs]   = useState(null);
  const [wsReady,     setWsReady]     = useState(false);
  const [imu,         setImu]         = useState(null);
  const [coachCue,    setCoachCue]    = useState(null);
  const [freezeLive,  setFreezeLive]  = useState(null);
  const [freezeDone,  setFreezeDone]  = useState(null);
  const [freezeDebug, setFreezeDebug] = useState(null);
  const [framing,     setFraming]     = useState(INITIAL_FRAMING);
  const [capSize,     setCapSize]     = useState(loadCaptionSize);

  const chooseCaptionSize = (i) => {
    setCapSize(i);
    try { localStorage.setItem(CAPTION_SIZE_KEY, String(i)); } catch { /* private mode */ }
  };
  const [counting, setCounting] = useState(true);   // start countdown, before the first rep
  const countingRef = useRef(true);
  const endCountdown = useCallback(() => { countingRef.current = false; setCounting(false); }, []);
  const [menuOpen, setMenuOpen] = useState(false);
  const [typeMode, setTypeMode] = useState(false);
  const [demo,        setDemo]        = useState(null);
  // Result card for the attempt just finished; it clears when the next rep is scored.
  const [summary, setSummary] = useState(null);
  const frameBuf = useFrameBuffer();
  const aspectRef = useRef(3 / 4);       // camera picture width over height, for drawing the replay
  const lastSentT = useRef(0);           // capture time of the frame the backend is working on
  const { recent: recentFrames, clear: clearFrames, add: addFrame } = frameBuf;   // stable functions
  const [replay, setReplay] = useState(null);   // { frames, fix } while the mistake replay is open
  const repsNow = useRef(0);
  useEffect(() => {
    if (summary && (stats?.reps ?? 0) > summary.at) setSummary(null);
  }, [stats, summary]);
  // The replay needs the pictures to still be in this tab's memory. Taken once when the
  // result arrives (the pictures are already there by then), not on every render.
  const missFix = summary?.fix;
  const replayFrames = useMemo(
    () => (summary ? recentFrames() : []),
    [summary, recentFrames],
  );
  // Only an attempt with a located mistake gets a replay; a clean one has nothing to show.
  const replayable = replayFrames.length > 1 && missFix?.t != null;
  const openReplay = useCallback(
    () => setReplay({ frames: replayFrames, fix: missFix ?? null, aspect: aspectRef.current }),
    [replayFrames, missFix],
  );
  const tryAgain = useCallback(() => {
    setReplay(null);
    setSummary(null);
    clearFrames();   // free the pictures; the next attempt fills it again
  }, [clearFrames]);
  const demoOpen = useRef(false);   // mirrors `demo` so handleMessage can read it without re-creating

  // Why there is no sound, when the backend knows. null means audio is fine so far.
  const [audioNote, setAudioNote] = useState(null);

  // Talking to the coach: what it is doing, what it heard, and whether it can hear at all.
  const [voiceState, setVoiceState] = useState("idle");
  const [heard, setHeard] = useState(null);
  const heardTimer = useRef(null);
  const [sttOk, setSttOk] = useState(null);   // null until /stt/status answers
  const [micNote, setMicNote] = useState(null);
  const [holding, setHolding] = useState(false);
  const dropTalkRef = useRef(null);   // set below, once the mic exists; read by handleMessage
  useEffect(() => {
    let alive = true;
    apiFetch("/stt/status")
      .then((r) => r.json())
      .then((s) => alive && setSttOk(Boolean(s.available)))
      .catch(() => alive && setSttOk(false));
    return () => { alive = false; };
  }, []);

  // stopCapture is defined below; the ref lets handleEnd stop frames before
  // the backend tears the session down.
  const stopCaptureRef = useRef(null);
  const handleEnd = async () => {
    stopCaptureRef.current?.();
    try {
      await apiFetch(`/session/${sessionId}`, { method: "DELETE" });
    } finally {
      onEnd();
    }
  };

  // Coach audio comes from the backend over the WebSocket.
  const { unlocked: soundOn, unlock: unlockSound, playChunk: playOnPhone, setLatestTurn } = useCoachAudio();

  // With a TV or laptop watching (/view), it plays the voice and the phone stays quiet.
  const viewerCount = useRef(0);
  const playChunk = useCallback((buf) => {
    if (viewerCount.current > 0) return;
    playOnPhone(buf);
  }, [playOnPhone]);

  const handleMessage = useCallback((msg) => {
    if (msg.type === "voice_status") {
      setAudioNote(msg.available ? null : { why: msg.reason });
      return;
    }
    if (msg.type === "rep_summary") {
      setSummary({ ...msg, at: repsNow.current });
      return;
    }
    if (msg.type === "voice_state") {
      if (msg.busy) {
        // The press was refused (the coach is still on the last turn): close the mic.
        dropTalkRef.current?.("The coach is still answering. Try again in a moment.");
      } else {
        setVoiceState(msg.state);
      }
      return;
    }
    if (msg.type === "stt_status") {
      // Read on every press, so a model that failed to load after page load shows the typing box.
      setSttOk(Boolean(msg.available));
      dropTalkRef.current?.(msg.state === "loading" ? "Speech to text is still loading." : null);
      return;
    }
    if (msg.type === "transcript") {
      setHeard(msg.text);
      clearTimeout(heardTimer.current);
      heardTimer.current = setTimeout(() => setHeard(null), 6000);
      return;
    }
    if (msg.type === "viewers") {
      viewerCount.current = Number(msg.count) || 0;
      return;
    }
    if (msg.type === "coach_audio_skipped") {
      setAudioNote({ why: msg.reason, last: true });
      return;
    }
    if (msg.type === "demo") {
      demoOpen.current = true;
      // fresh object and key per request so a repeat SHOW ME remounts the overlay
      setDemo({ ...msg, requestId: Date.now() });
      return;
    }
    if (msg.type === "demo_unavailable") {
      setCoachCue(msg.reason);
      return;
    }
    if (msg.type === "coach_cue") {
      // A live cue that was already on its way when SHOW ME opened would talk over the demo.
      if (demoOpen.current && msg.mode !== "demo") return;
      setCoachCue(msg.cue);
      setLatestTurn(msg.turn_id);
      return;
    }
    if (msg.type !== "frame") return;
    if (msg.freeze) {
      setFreezeLive(msg.freeze.live);
      setFreezeDebug(msg.freeze);
      // new object each time so the result card re-triggers for back-to-back freezes
      if (msg.freeze.result) setFreezeDone({ ...msg.freeze.result });
    }
    if (msg._rttMs !== undefined)       setLatencyMs(msg._rttMs);
    if (msg.imu) setImu(msg.imu);
    if (msg.landmarks) {
      setLandmarks(msg.landmarks);
      if (msg.landmarks.length && lastSentT.current) addFrame(msg.landmarks, msg.visibility, lastSentT.current);
    }
    if (msg.visibility)                 setVisibility(msg.visibility);
    setFraming((f) => nextFraming(f, msg.live_visibility));
    if (msg.ghost_bones)                setGhostBones(msg.ghost_bones);
    if (msg.ghost_anchor !== undefined) setGhostAnchor(msg.ghost_anchor);
    if (msg.aligned     !== undefined)  setAligned(msg.aligned);
    if (msg.fill_ratio  !== undefined)  setFillRatio(msg.fill_ratio);
    if (msg.move_name)                  setMoveName(msg.move_name);
    if (msg.guidance    !== undefined)  setGuidance(msg.guidance);
    if (msg.stats) {
      setStats(msg.stats);
      repsNow.current = msg.stats.reps;
    }
    if (msg.score_result)               setScoreResult(msg.score_result);
  }, [setLatestTurn, addFrame]);

  // Browsers (iOS Safari above all) need a tap before they play sound, so try
  // to unlock on mount and on any tap, and show a SOUND button until it works.
  useEffect(() => {
    unlockSound().catch(() => {});
    if (soundOn) return;
    const onTap = () => { unlockSound().catch(() => {}); };
    window.addEventListener("pointerdown", onTap);
    return () => window.removeEventListener("pointerdown", onTap);
  }, [soundOn, unlockSound]);

  // Spoken cues mid-rep are off by default; the coach debriefs after each attempt.
  // The setting lives here and is re-sent whenever the socket (re)opens.
  const [liveCues, setLiveCues] = useState(false);
  const liveCuesRef = useRef(false);
  const sendRef = useRef(null);
  const onWsOpen  = useCallback(() => {
    setWsReady(true);
    setVoiceState("idle");   // a new socket starts with no turn running on the server
    sendRef.current?.({ type: "live_cues", on: liveCuesRef.current });
  }, []);
  const onFrameSent = useCallback((_b64, t) => { lastSentT.current = t; }, []);
  const { sendFrame, canSend, sendJson } = useWebSocket(sessionId, handleMessage, onWsOpen, playChunk, onFrameSent);
  sendRef.current = sendJson;
  const toggleLiveCues = useCallback(() => {
    const next = !liveCuesRef.current;
    liveCuesRef.current = next;
    setLiveCues(next);
    sendJson({ type: "live_cues", on: next });
  }, [sendJson]);
  const requestDemo = useCallback(() => sendJson({ type: "demo_request" }), [sendJson]);

  // Push-to-talk: the server gets ptt_start, audio chunks while held, then ptt_end.
  const mic = useMicCapture(useCallback((b64) => { sendJson({ type: "ptt_audio", data: b64 }); }, [sendJson]));
  const holdingRef = useRef(false);
  const holdTimer = useRef(null);
  // Stops a hold the server refused. No ptt_end: the server never started listening.
  const dropTalk = useCallback((note) => {
    if (note) setMicNote(note);
    if (!holdingRef.current) return;
    holdingRef.current = false;
    setHolding(false);
    clearTimeout(holdTimer.current);
    mic.stop();
  }, [mic]);
  dropTalkRef.current = dropTalk;
  const endTalk = useCallback(() => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    setHolding(false);
    clearTimeout(holdTimer.current);
    mic.stop();   // sends the last chunk first
    sendJson({ type: "ptt_end" });
  }, [mic, sendJson]);
  const cancelTalk = useCallback(() => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    setHolding(false);
    clearTimeout(holdTimer.current);
    mic.stop();
    sendJson({ type: "ptt_cancel" });
  }, [mic, sendJson]);
  const startTalk = useCallback(() => {
    setMicNote(null);
    unlockSound().catch(() => {});
    if (sttOk === false) { setTypeMode(true); return; }   // no speech to text here: open the typing box instead
    if (!sendJson({ type: "ptt_start" })) return;
    holdingRef.current = true;
    setHolding(true);
    holdTimer.current = setTimeout(endTalk, MAX_HOLD_MS);
    mic.start().catch((err) => {
      setMicNote(err?.name === "NotAllowedError"
        ? "Microphone blocked. Allow it for this site in Safari settings."
        : `Microphone unavailable: ${err?.message || err}`);
      cancelTalk();
    });
  }, [mic, sendJson, sttOk, endTalk, cancelTalk, unlockSound]);
  useEffect(() => () => { clearTimeout(holdTimer.current); clearTimeout(heardTimer.current); mic.stop(); }, [mic]);
  const sendChat = useCallback((text) => sendJson({ type: "chat", text }), [sendJson]);
  const closeDemo   = useCallback(() => {
    demoOpen.current = false;
    setDemo(null);
    sendJson({ type: "demo_end" });   // the coach may speak live cues again
  }, [sendJson]);

  // Only send. The debug view now shows the live <video> element directly,
  // so we no longer re-render the whole page with a base64 image every frame.
  const handleFrame = useCallback((b64) => { sendFrame(b64); }, [sendFrame]);

  // No pose frames go to the server during the start countdown, so a rep made while stepping back is never scored.
  const gatedCanSend = useCallback(() => !countingRef.current && canSend(), [canSend]);

  // fps is now a ceiling, not a fixed rate. Backpressure in canSend() means the
  // real rate automatically matches how fast the backend can keep up.
  const { videoRef, canvasRef, startCapture, stopCapture, error: cameraError } =
    useCamera(handleFrame, { fps: 30, maxWidth: 480, canSend: gatedCanSend });

  stopCaptureRef.current = stopCapture;
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return undefined;
    const read = () => { if (v.videoWidth && v.videoHeight) aspectRef.current = v.videoWidth / v.videoHeight; };
    read();
    v.addEventListener("loadedmetadata", read);
    return () => v.removeEventListener("loadedmetadata", read);
  }, [videoRef]);

  useEffect(() => {
    const t = setTimeout(() => startCapture(), 800);
    return () => { clearTimeout(t); stopCapture(); };
  }, [startCapture, stopCapture]);

  const displayName = moveLabel
    || (moveName ? moveName.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : null);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const showChat = wsReady && typeMode;

  return (
    <div className="sess-root">
      {/* ── the camera / skeleton fills the screen ── */}
      <div className="sess-view" data-covered={Boolean(summary || replay || demo)}>
        {/* Live camera feed. Always mounted so the stream stays attached; only visible
            in debug mode. Mirrored to match the backend's cv2.flip. */}
        <video ref={videoRef} autoPlay playsInline muted
          style={debugMode
            ? { position:"absolute", inset:0, width:"100%", height:"100%",
                objectFit:"contain", transform:"scaleX(-1)" }
            : { display:"none" }} />
        {!wsReady ? (
          <div className="sess-loading">
            <Wordmark size={34} />
            <div className="bubble">Getting your coach ready…</div>
          </div>
        ) : !debugMode && (
          <SkeletonCanvas
            landmarks={landmarks}
            visibility={visibility}
            ghostBones={ghostBones}
            ghostAnchor={ghostAnchor}
            aligned={aligned}
            stage={{ top: 76 + (coachCue ? 120 : 0), bottom: 144 }}
            title={displayName}
          />
        )}
      </div>

      {/* ── one top bar ── */}
      <div className="sess-top">
        <span className={`pill ${aligned ? "ok" : ""}`}>
          {aligned ? "Matched!" : displayName || "Looking for you…"}
        </span>
        {stats && (
          <span className="pill yellow" aria-label="Score">
            {stats.clean_reps ?? 0}/{stats.reps ?? 0} clean
          </span>
        )}
        <span className="sp" />
        <button type="button" className="round" aria-label="Menu" aria-expanded={menuOpen}
          onClick={() => setMenuOpen((o) => !o)}>
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
            <circle cx="5" cy="12" r="2.2" /><circle cx="12" cy="12" r="2.2" /><circle cx="19" cy="12" r="2.2" />
          </svg>
        </button>
      </div>

      <SessionMenu
        open={menuOpen} onClose={closeMenu} wsReady={wsReady}
        typeMode={typeMode} onToggleType={() => setTypeMode((t) => !t)}
        liveCues={liveCues} onToggleLiveCues={toggleLiveCues}
        capSize={capSize} onCaptionSize={chooseCaptionSize}
        debug={debugMode} onToggleDebug={() => setDebugMode((d) => !d)}
      />

      {/* ── notes under the bar: always solid bubbles ── */}
      <div className="sess-stack">
      <CoachCue cue={coachCue} size={CAPTION_SIZES[capSize]} />
      <div className="sess-notes">
        {!soundOn && (
          <button type="button" className="quiet-pill tappable" onClick={() => unlockSound().catch(() => {})}>
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" /><path d="M17 9a4 4 0 0 1 0 6" /></svg>
            Tap for sound
          </button>
        )}
        {audioNote && (
          <div className="quiet-pill" role="status">
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" /><path d="M17 9l5 6M22 9l-5 6" /></svg>
            {audioNote.last ? "No sound for that last tip" : "Coach voice is off for now"}
            {debugMode && audioNote.why && <small className="why">{audioNote.why}</small>}
          </div>
        )}
        {framing.ready && guidance && !aligned && <div className="bubble"><small>Tip</small>{guidance}</div>}
        {micNote && <div className="quiet-pill" role="status">{micNote}</div>}
        {heard && <div className="bubble"><small>You said</small>{heard}</div>}
        <FreezeMeter live={freezeLive} result={freezeDone} />
        {scoreResult && <KeyframeFlash result={scoreResult} onDone={() => setScoreResult(null)} />}
        {showChat && <ChatBox onSend={sendChat} disabled={voiceState !== "idle"} />}
        {debugMode && wsReady && (
          <div className="bubble sess-debug">
            <small>Debug</small>
            <div>Round trip {latencyMs ?? "--"} ms · buffer {fillRatio >= 1 ? "ready" : `${Math.round(fillRatio * 100)}%`}</div>
            <div>
              IMU {imu?.connected ? `${imu.rate_hz} Hz` : "off"}
              {" · "}wrist {imu?.wrist_ok ? "ok" : "--"}
              {" · "}leg {imu?.leg_ok ? "ok" : "--"}
              {" · "}offset {imu?.offset_ms ?? "--"} ms
            </div>
            <div>
              Posture {freezeDebug?.posture ?? "--"}
              {" · "}{freezeDebug?.holding ? "holding" : "moving"}
              {" · "}freezes {freezeDebug?.count ?? 0}
              {" · "}vetoed {freezeDebug?.vetoed ?? 0}
            </div>
          </div>
        )}
        {wsReady && !framing.ready && <FramingGuide problem={cameraError || framing.problem} />}
      </div>
      </div>

      {/* ── Show me | mic | Done, side by side ── */}
      <div className="sess-bottom">
        <button type="button" className="btn small sess-side-btn" onClick={requestDemo} disabled={!wsReady}
          aria-label="Show me the move slowly">
          Show me
        </button>
        {wsReady ? (
          <TalkButton
            state={voiceState}
            holding={holding}
            disabled={!wsReady}
            onStart={startTalk}
            onEnd={endTalk}
            onCancel={cancelTalk}
          />
        ) : <span />}
        <button type="button" className="btn small sess-side-btn" onClick={handleEnd}>Done</button>
      </div>

      {/* ── full-screen cards: result, replay, demo ── */}
      <ResultCard
        summary={summary}
        onClose={() => setSummary(null)}
        onReplay={replayable ? openReplay : undefined}
      />
      {replay && (
        <ReplayOverlay
          frames={replay.frames}
          fix={replay.fix}
          aspect={replay.aspect}
          moveName={displayName}
          onExplain={() => sendJson({ type: "explain_mistake" })}
          onClose={() => setReplay(null)}
          onTryAgain={tryAgain}
        />
      )}
      <DemoOverlay key={demo?.requestId} demo={demo} onClose={closeDemo} />

      {counting && <Countdown onDone={endCountdown} />}

      <canvas ref={canvasRef} style={{ display:"none" }} />
    </div>
  );
}
