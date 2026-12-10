# Kokoro MLX coach voice

Status: EXISTS in code, not yet run on a Mac. Needs Jordan's check (steps below).

The coach voice prefers Kokoro MLX on Apple Silicon. If `mlx-audio` is missing, fails to import or fails to load, the server logs why and falls back to Kokoro ONNX. Cloud CI and Intel Macs use ONNX. The streaming TTS API is unchanged.

Speed claim: a benchmark thread measured Kokoro MLX fastest, but the numbers are not committed under `docs/benchmarks/`, so they are not repeated here. Re-run the check below to see it on your machine.

## Install on the Mac

MLX needs an arm64 Python. A `.venv` copied from the old Intel Mac will not work, so rebuild it:

```bash
python3 -c "import platform; print(platform.machine())"   # must print arm64
rm -rf .venv && python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
python -m pip install --no-deps -r backend/requirements-tts.txt
python -m pip install -r backend/requirements-tts-mlx.txt
python -m pip check
```

The first synth downloads `mlx-community/Kokoro-82M-bf16` (about 160 MB) and the voice file from Hugging Face. To prove audio end to end, not just loading:

```bash
cd backend && python -c "
from app.voice import VoiceCoach
v = VoiceCoach(); print('engine:', v.engine)
open('/tmp/mlx-test.wav','wb').write(v.synthesize_wav('Nice, hold that'))" && afplay /tmp/mlx-test.wav
```

MLX needs the espeak-ng phonemizer. If the first run complains about it: `brew install espeak-ng`.

## Check it

Start the backend (`./dev.sh`) and start a session. The log should print `VoiceCoach: ready (Kokoro MLX)`. If it prints `Kokoro MLX unavailable (...); falling back to Kokoro ONNX`, the reason is in that line.

To compare voices, set `TTS_ENGINE=onnx` in `.env` and restart. `TTS_ENGINE=auto` (default) prefers MLX.

## Voices

Same voices as before (`af_bella`, `am_michael`). Whether MLX sounds better is a listening question: use `kokoro-mlx.wav` and `kokoro-onnx.wav` in the shared folder. Both run the same Kokoro 82M model, so any difference should be small.

## Behavior notes

- MLX is only tried on macOS arm64. The server runs one real synth at load, so a broken install (for example missing `misaki`) falls back to ONNX at startup. If MLX fails later at synth time it switches to ONNX for the rest of the process.
- Threading: MLX is loaded on the session thread but runs on the TTS worker threads. If the log shows a `Stream(gpu, 0)` error, it falls back to ONNX; tell us and we will pin MLX to one thread.
- Each session reloads the model. A cached model is a possible later change.
