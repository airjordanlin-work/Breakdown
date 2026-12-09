"""TTS engine benchmark: Kokoro ONNX (current) vs MLX engines on Apple Silicon.

Measures, per engine, on real coach lines from app.voice (plus one debrief):
  - load_s      model load time
  - ttfa_ms     time to first audio chunk (cold = first line, warm = median of the rest)
  - rtf         real-time factor = synth seconds / audio seconds (lower is faster)
  - peak_rss_mb process peak resident memory (each engine runs in its own process)
and writes one WAV per (engine, line) so you can listen side by side.

Run on an Apple Silicon Mac (it cannot run in the Linux cloud sandbox):

    cd backend
    pip install mlx-audio soundfile        # MLX engines
    python scripts/benchmark_tts.py all    # every engine, one subprocess each
    python scripts/benchmark_tts.py one kokoro-mlx   # a single engine

Outputs (git-ignored): backend/recordings/tts_bench_<timestamp>.csv and
backend/recordings/tts_samples/<engine>/<NN>.wav. Commit the CSV under
docs/benchmarks/ before quoting any number. Engines that fail to load are
recorded with an error and skipped, they never abort the run.
"""

from __future__ import annotations

import argparse
import csv
import json
import platform
import resource
import statistics
import subprocess
import sys
import time
import wave
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

# name -> (kind, model repo, voice, lang_code). Licenses are from the Hugging Face
# tags seen on 2026-12-09; re-check each model card before shipping.
ENGINES: dict[str, dict] = {
    "kokoro-onnx": {"kind": "onnx", "license": "Apache-2.0"},
    "kokoro-mlx": {"kind": "mlx", "repo": "mlx-community/Kokoro-82M-bf16",
                   "voice": "af_heart", "lang": "a", "license": "Apache-2.0"},
    "chatterbox-turbo": {"kind": "mlx", "repo": "mlx-community/chatterbox-turbo-4bit",
                         "license": "Apache-2.0 (HF tag)"},
    "qwen3-tts-0.6b": {"kind": "mlx", "repo": "mlx-community/Qwen3-TTS-12Hz-0.6B-CustomVoice-8bit",
                       "voice": "Vivian", "lang": "English", "license": "Apache-2.0"},
    "kitten-tts": {"kind": "mlx", "repo": "mlx-community/kitten-tts-mini-0.8",
                   "license": "Apache-2.0"},
    "pocket-tts": {"kind": "mlx", "repo": "mlx-community/pocket-tts",
                   "license": "CC-BY-4.0"},
}

DEBRIEF = ("Nice set. Your hip twist was strong on the last three reps, "
           "but your back leg dropped a little near the end. Try again and keep it high.")


def coach_lines() -> list[str]:
    """Real cue templates from app.voice, joints filled in, plus one debrief."""
    from app import voice as v
    lines = [v.PERFECT_PHRASES[0], v.CLOSE_PHRASES[0].format(joint="left elbow"),
             v.EXTEND_PHRASES[0].format(joint="right knee"),
             v.BEND_PHRASES[0].format(joint="hip"), v.NO_BODY_PHRASES[0], DEBRIEF]
    return lines


def write_wav(path: Path, samples, sr: int) -> float:
    import numpy as np
    a = np.asarray(samples, dtype="float32").reshape(-1)
    pcm = (np.clip(a, -1, 1) * 32767).astype("<i2")
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes(pcm.tobytes())
    return len(a) / sr


def peak_rss_mb() -> float:
    r = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    return r / 1e6 if sys.platform == "darwin" else r / 1e3


def make_synth(name: str):
    """Return a generator function: text -> iterator of (samples, sample_rate)."""
    cfg = ENGINES[name]
    if cfg["kind"] == "onnx":
        from app.voice import MODEL_PATH, VOICES_PATH, VOICE_MAP
        from kokoro_onnx import Kokoro
        k = Kokoro(str(MODEL_PATH), str(VOICES_PATH))
        # Kokoro ONNX renders the whole line at once, so first chunk == full line.
        return lambda t: iter([k.create(t, voice=VOICE_MAP["female"], speed=1.0)])
    from mlx_audio.tts.utils import load_model
    m = load_model(cfg["repo"])
    kw = {k: cfg[k2] for k, k2 in (("voice", "voice"), ("lang_code", "lang")) if k2 in cfg}
    sr = getattr(m, "sample_rate", 24000)
    return lambda t: ((r.audio, getattr(r, "sample_rate", sr)) for r in m.generate(t, **kw))


def run_one(name: str, out_dir: Path) -> list[dict]:
    rows, lines = [], coach_lines()
    t0 = time.perf_counter()
    try:
        synth = make_synth(name)
    except Exception as e:  # missing model, missing package, wrong platform
        return [{"engine": name, "line": -1, "error": f"load failed: {e!r}"}]
    load_s = time.perf_counter() - t0
    for i, text in enumerate(lines):
        t = time.perf_counter(); first = None; chunks = []; sr = 24000
        try:
            for samples, sr in synth(text):
                if first is None:
                    first = time.perf_counter() - t
                chunks.append(samples)
            total = time.perf_counter() - t
            import numpy as np
            audio = np.concatenate([np.asarray(c, dtype="float32").reshape(-1) for c in chunks])
            dur = write_wav(out_dir / name / f"{i:02d}.wav", audio, sr)
            rows.append({"engine": name, "line": i, "chars": len(text), "cold": i == 0,
                         "load_s": round(load_s, 2), "ttfa_ms": round(first * 1000),
                         "synth_s": round(total, 3), "audio_s": round(dur, 2),
                         "rtf": round(total / dur, 3) if dur else None,
                         "peak_rss_mb": round(peak_rss_mb()), "error": ""})
        except Exception as e:
            rows.append({"engine": name, "line": i, "error": repr(e)})
    return rows


FIELDS = ["engine", "line", "chars", "cold", "load_s", "ttfa_ms", "synth_s",
          "audio_s", "rtf", "peak_rss_mb", "error", "license", "machine"]


def summarize(rows: list[dict]) -> None:
    print("\nengine            ttfa_cold  ttfa_warm_med  rtf_med  peak_rss_mb  license")
    for name in ENGINES:
        ok = [r for r in rows if r["engine"] == name and not r.get("error") and r["line"] >= 0]
        if not ok:
            err = next((r["error"] for r in rows if r["engine"] == name and r.get("error")), "no data")
            print(f"{name:17s} FAILED: {err[:90]}"); continue
        warm = [r["ttfa_ms"] for r in ok if not r["cold"]]
        print(f"{name:17s} {ok[0]['ttfa_ms']:>7} ms  {statistics.median(warm) if warm else '-':>9} ms"
              f"  {statistics.median(r['rtf'] for r in ok):>7}  {max(r['peak_rss_mb'] for r in ok):>9}"
              f"  {ENGINES[name]['license']}")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--out", default=str(ROOT / "recordings"))
    common.add_argument("--json-rows", action="store_true", help=argparse.SUPPRESS)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("all", parents=[common])
    o = sub.add_parser("one", parents=[common]); o.add_argument("engine", choices=list(ENGINES))
    sub.add_parser("lines", parents=[common])
    a = ap.parse_args()
    out = Path(a.out)

    if a.cmd == "lines":
        print("\n".join(coach_lines())); return
    if a.cmd == "one" and a.json_rows:   # child process: emit rows as JSON
        print("@@ROWS@@" + json.dumps(run_one(a.engine, out / "tts_samples"))); return

    names = list(ENGINES) if a.cmd == "all" else [a.engine]
    rows: list[dict] = []
    for n in names:
        print(f"== {n}", flush=True)
        p = subprocess.run([sys.executable, __file__, "one", n, "--out", str(out), "--json-rows"],
                           capture_output=True, text=True)
        got = [l for l in p.stdout.splitlines() if l.startswith("@@ROWS@@")]
        rows += json.loads(got[-1][8:]) if got else [
            {"engine": n, "line": -1, "error": (p.stderr.strip().splitlines() or ["crashed"])[-1]}]
    machine = f"{platform.machine()} {platform.platform()}"
    for r in rows:
        r["license"] = ENGINES[r["engine"]]["license"]; r["machine"] = machine
    out.mkdir(parents=True, exist_ok=True)
    csv_path = out / f"tts_bench_{datetime.now():%Y%m%d_%H%M%S}.csv"
    with open(csv_path, "w", newline="") as f:
        w = csv.DictWriter(f, FIELDS, extrasaction="ignore"); w.writeheader(); w.writerows(rows)
    summarize(rows)
    print(f"\nCSV: {csv_path}\nWAVs: {out / 'tts_samples'}/<engine>/NN.wav (lines: `benchmark_tts.py lines`)")


if __name__ == "__main__":
    main()
