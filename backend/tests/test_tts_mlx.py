"""Kokoro MLX is preferred, with fallback to ONNX when it cannot load."""

import sys
import types

import numpy as np

from app import voice
from app.voice import VoiceCoach


class _FakeMLX:
    def generate(self, text, voice, speed, lang_code):
        yield types.SimpleNamespace(audio=np.zeros(2400, dtype=np.float32))
        yield types.SimpleNamespace(audio=np.zeros(2400, dtype=np.float32))


def test_mlx_used_when_available(monkeypatch):
    monkeypatch.setattr(voice, "_load_mlx", lambda: _FakeMLX())
    monkeypatch.setenv("TTS_ENGINE", "auto")
    monkeypatch.setattr(voice, "_mlx_allowed", lambda: True)
    coach = VoiceCoach()
    assert coach.available and coach.engine == "mlx"
    wav = coach.synthesize_wav("hello")
    assert wav and wav[:4] == b"RIFF"


def test_falls_back_when_mlx_missing(monkeypatch, tmp_path):
    def boom():
        raise ImportError("no mlx")
    monkeypatch.setattr(voice, "_load_mlx", boom)
    monkeypatch.setattr(voice, "MODEL_PATH", tmp_path / "missing.onnx")
    monkeypatch.setenv("TTS_ENGINE", "auto")
    monkeypatch.setattr(voice, "_mlx_allowed", lambda: True)
    coach = VoiceCoach()
    assert coach.engine != "mlx" and not coach.available
    assert coach.unavailable_reason


def test_onnx_forced_skips_mlx(monkeypatch, tmp_path):
    called = []
    monkeypatch.setattr(voice, "_load_mlx", lambda: called.append(1))
    monkeypatch.setattr(voice, "MODEL_PATH", tmp_path / "missing.onnx")
    monkeypatch.setenv("TTS_ENGINE", "onnx")
    VoiceCoach()
    assert not called


class _BrokenAtSynth(_FakeMLX):
    def generate(self, text, voice, speed, lang_code):
        raise ImportError("No module named 'misaki'")
        yield


def test_probe_failure_at_load_falls_back(monkeypatch, tmp_path):
    monkeypatch.setattr(voice, "_load_mlx", lambda: _BrokenAtSynth())
    monkeypatch.setattr(voice, "_mlx_allowed", lambda: True)
    monkeypatch.setattr(voice, "MODEL_PATH", tmp_path / "missing.onnx")
    coach = VoiceCoach()
    assert coach.engine != "mlx"


def test_runtime_failure_falls_back_to_onnx(monkeypatch):
    coach = VoiceCoach.__new__(VoiceCoach)
    coach._gender, coach._available = "female", True
    coach._synth_lock = __import__("threading").Lock()
    coach._mlx, coach._kokoro, coach.engine = _BrokenAtSynth(), None, "mlx"

    class Onnx:
        def create(self, text, voice, speed):
            return np.zeros(2400, dtype=np.float32), 24000

    def fake_load(gender):
        coach._kokoro, coach._available, coach.engine = Onnx(), True, "onnx"

    monkeypatch.setattr(coach, "_load_onnx", fake_load)
    wav = coach.synthesize_wav("hello")
    assert wav and wav[:4] == b"RIFF" and coach.engine == "onnx" and coach._mlx is None


def test_not_allowed_off_apple_silicon(monkeypatch):
    monkeypatch.setenv("TTS_ENGINE", "auto")
    monkeypatch.setattr(voice.sys, "platform", "linux")
    assert not voice._mlx_allowed()
