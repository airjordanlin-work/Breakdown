# Architecture

How Breakdown is put together, and why. For setup and status, see the [README](../README.md). For goals and requirement IDs, see the [product spec](PRODUCT_SPEC.html).

Status words used here: **EXISTS** means it is on `main`. **PROPOSED** means it is written in an open pull request or planned, but not on `main`. Nothing here has been verified on an iPhone yet unless it says so.

## Overview

```mermaid
flowchart LR
    subgraph Phone["Phone browser (React + Vite)"]
        Cam[Camera] --> UI[Session page]
        Mic[Hold-to-talk mic] --> UI
        UI --> Audio[Coach audio playback]
        UI --> Mem[Recent body positions kept in memory for replay]
    end

    subgraph Backend["Backend (FastAPI)"]
        API[/ws/session_id/] --> Pose[MediaPipe pose]
        Pose --> DTW[DTW vs reference moves]
        DTW --> Score[Keyframe scorer]
        Score --> Att[Attempts and rep summaries]
        Att --> Coach[Claude Haiku debrief and cues]
        UI2[Typed or spoken question] --> Orch[Voice orchestrator]
        Mic2[Push-to-talk clip] --> STT[faster-whisper, local]
        STT --> Orch
        Orch --> Chat[Chat: quick answers, else Haiku]
        Coach --> Guard[Grounding guard]
        Chat --> Guard
        Guard --> TTS[Kokoro TTS]
    end

    subgraph Optional["Optional wearable"]
        IMU[2x MPU-6050 + ESP32-S3] -- BLE 50Hz --> Bridge[imu_bridge.py]
    end

    UI -- frames over WebSocket --> API
    Bridge -- /ws/imu --> Store[IMU store] --> Freeze[Freeze monitor]
    Freeze --> Coach
    TTS -- audio chunks over WebSocket --> Audio
    Viewer[/view second screen/] -. read-only mirror .- API
```

## Camera pipeline (EXISTS)

The browser captures camera frames and sends them to the backend over a WebSocket. MediaPipe extracts 33 landmarks per frame. Landmarks are normalized to a hip-centered origin and scaled by hip width, so comparisons do not depend on body size or distance from the camera. Frames go into a 60-frame sliding window that is compared against reference moves with Dynamic Time Warping (DTW) in a background thread, so the comparison never blocks frame processing. The library has 10 reference moves from AIST++ (`backend/reference_moves/`), converted by `backend/scripts/convert_aist.py`.

The scorer turns matched keyframes into per-joint results (tiers, a clean streak, a focus joint). Code: `pose_estimator.py`, `buffer.py`, `dtw_engine.py`, `scorer.py`.

## Attempts, result card and replay (EXISTS)

Live spoken cues are off by default. Cues during movement distract newer dancers and invite made-up claims, so the coach waits instead (`LIVE_CUES_DEFAULT = False` in `api/server.py`; a LIVE CUES toggle turns them on).

An attempt is a stretch of scored reps that ends when the dancer pauses (`attempts.py`). When it ends, the backend builds a facts block from the scorer results and Haiku writes a short spoken debrief from it. The phone also gets a rep summary for the result card: what landed, what to fix, and where.

REPLAY THE MISTAKE plays the body positions (pose landmarks) around the newest miss as a glowing skeleton, slowly, and circles the joint at the missed moment. The positions come from the phone's own memory and are never sent back to the server. No camera pictures are kept for the replay at all (privacy default, `CLAUDE.md` rule 7). Speeds are Slow and Play. Code: `frontend/src/components/ResultCard.jsx`, `ReplayOverlay.jsx`.

PROPOSED: play, pause, speed and Try again controls on the replay (PR #66).

## Grounded coaching (EXISTS)

The coach may state body or score facts only from the `facts` block it is given for that turn. Two layers enforce this:

1. Prompts contain only measured values (hold time, stability, joint results, tallies), and say not to go beyond them.
2. `grounding.py` runs a heuristic guard on every model reply before it is spoken. It refuses body parts or sides that were not measured, numbers that are not in the facts, timing and music talk the app does not measure, and comparisons to past sessions. A refused reply is replaced by a templated line built from the same facts.

The guard is a heuristic, not proof. `backend/scripts/eval_guard.py` runs it over a hand-labeled set of replies (`backend/evals/guard_cases.json`) and the committed output is `docs/benchmarks/guard_eval.txt`. That output lists the claims the guard is known to miss. It covers only those hand-written cases, so it is not a rate for real model output.

PROPOSED: a dance-only rule so the chat coach declines off-topic questions, with its own labeled eval (PR #67), and per-move coaching knowledge with a correction log (PR #65).

## Talking to the coach (EXISTS in code, not verified on a device)

A turn is a typed question or a push-to-talk clip. The voice orchestrator (`orchestrator.py`) allows one turn at a time, keeps live cues quiet during a turn, refuses a second turn with a short message instead of queueing, and sends `voice_state` updates (listening, transcribing, thinking, speaking, idle) so the phone can show what the coach is doing.

Push-to-talk audio goes to local speech to text (`stt.py`, faster-whisper), is held in memory only until the transcript returns, then dropped. No audio leaves the machine for transcription. Clips have a maximum length, and a clip that never ends is closed by a timer.

`chat.py` answers common questions ("how did I do", "what should I fix") from the scores with no model call. Other questions go to Haiku under server-side limits set in `.env` (`CHAT_TURNS_PER_MIN`, `CHAT_TURNS_PER_SESSION`, `CHAT_DAILY_TOKENS`). Replies pass through the grounding guard like every other coach line.

Not built: barge-in (the coach stopping when the dancer interrupts). It is a later milestone in the spec.

## Voice output (EXISTS)

`voice.py` synthesizes speech with Kokoro ONNX on the server and streams audio chunks to the browser over the session WebSocket in a binary frame defined in `audio_frames.py`. The phone plays them, so sound reaches the device that is in the dancer's hand. Browsers block audio until a tap, hence the TAP FOR SOUND prompt.

Every external call (Claude, speech to text, TTS) has a timeout and a templated fallback, so the app degrades to captions or quiet instead of crashing.

## Phone access and the second screen (EXISTS)

Phone browsers allow the camera only over HTTPS, so a tunnel (cloudflared) sits in front of the Vite dev server. The frontend calls the backend at `/api` on its own origin and Vite proxies to port 8000, so one tunnel is enough. Because the tunnel URL is public while it runs, `ACCESS_TOKEN` is required on every REST call and WebSocket when set (`access.py`). `./dev.sh --tunnel` prints a link with the token and a QR code.

`/view` is a read-only second screen (a TV or laptop) that mirrors a live session over a viewer WebSocket (`viewers.py`). It can show the phone's camera picture when the dancer opts in.

## Wearable sensors (EXISTS, prototype, optional)

Two MPU-6050 IMUs (wrist and leg) sit on separate I2C buses of an ESP32-S3. The firmware samples both at 50 Hz and sends 32-byte binary packets over Bluetooth Low Energy (`imu_protocol.py`). A Python bridge on the laptop receives them, stamps each with the laptop's clock and forwards them to the backend.

**Lining up camera and sensors.** The bridge, the backend and the browser run on the same laptop and read the same system clock. Camera frames carry their capture time, IMU packets carry their arrival time, and the backend matches each frame to the nearest IMU sample.

**Freeze detection.** A freeze is a still hold that follows real movement. The IMUs decide when the dancer is holding and how steady. The camera can veto a hold if it clearly saw an upright torso, since that is a standing pause. Code: `imu_store.py`, `imu_metrics.py`, `posture.py`, `freeze_monitor.py`.

Flashing and wiring are in [`firmware/README.md`](../firmware/README.md).

## Engineering decisions

**Backpressure on the camera stream.** Frames were once sent on a fixed timer whether or not the backend had finished the last one, so lag grew the longer you danced. The frontend now sends a new frame only after the previous one is answered and skips frames while the backend is busy. Frames are downscaled before sending.

**Binary packets over BLE.** Each sample is 32 bytes, much smaller than the same data as JSON. Every packet carries a sequence number so the bridge can count drops, including the 16-bit counter wrapping from 65535 to 0.

**Bounded queues that drop old data.** If the backend is down, the bridge drops its oldest packets instead of letting them pile up. For live coaching, only fresh data matters.

**Wobble as spread, not magnitude.** Gyros read a small constant offset even when still. Stability is scored from the standard deviation, which ignores a constant offset, so no calibration step is needed. The first and last quarter second of each hold are skipped.

**The camera only vetoes when it can see.** Real freezes often hide the torso from the camera, which is why the IMUs exist. A blind camera never blocks a freeze.

**Rep, then analyze.** Live cues are off by default; the coach analyzes after the attempt ends and points at what was wrong, backed by the grounding guard and its eval.

## Benchmarks and evals

Numbers belong in the repo only when a script produced them and the output is committed under `docs/benchmarks/`.

| Script | What it measures | Committed output |
|---|---|---|
| `backend/scripts/benchmark_pipeline.py dtw` / `threshold` / `pose` / `coach` / `stt` / `chat` | DTW time and thresholds, pose fps, cue latency, speech to text and chat timing | `docs/benchmarks/` has the DTW threshold run only. Pose, coach, speech to text and chat runs need a real video, API key or microphone and have not been committed. |
| `backend/scripts/eval_guard.py` | Grounding guard on hand-labeled replies | `docs/benchmarks/guard_eval.txt` |

## Tests and CI

`pytest` runs `backend/tests` (synthetic data, no hardware needed). CI runs the suite and a syntax check on every pull request (`.github/workflows/ci.yml`). PROPOSED: iPhone-emulated browser tests and a smoke script (PR #63).

## Project structure

```
backend/
  api/server.py          FastAPI app: session, viewer and IMU WebSockets, REST endpoints
  app/
    pose_estimator.py    MediaPipe wrapper and landmark normalization
    buffer.py            60-frame sliding window
    dtw_engine.py        Async DTW comparison against reference moves
    scorer.py            Keyframe scoring and combos
    attempts.py          Groups reps into attempts, builds debrief facts
    coach.py             Claude Haiku cues and debriefs
    grounding.py         Guard that refuses ungrounded coach replies
    chat.py              Answers to typed and spoken questions, spend limits
    orchestrator.py      One-turn-at-a-time voice and chat turns
    stt.py               Local speech to text (faster-whisper)
    voice.py             Kokoro text-to-speech
    audio_frames.py      Binary audio chunk frame
    access.py            ACCESS_TOKEN checks
    viewers.py           Second-screen mirroring
    move_catalog.py      Move library metadata
    imu_*.py, posture.py, freeze_monitor.py   Wearable pipeline
  scripts/               IMU bridge, benchmarks, guard eval, reference-move tools
  evals/                 Labeled cases for the guard eval
  reference_moves/       Reference sequences (.npy) and metadata
  tests/
frontend/                React + Vite (pages/Session, Landing, MoveLibrary, Viewer)
firmware/imu_ble/        ESP32-S3 firmware (Arduino)
docs/                    This file, the spec, the demo checklist, benchmarks, plans
```
