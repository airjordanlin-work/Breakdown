collect_ignore = ["test_kokoro.py", "test_pipeline.py"]


import pytest


@pytest.fixture(autouse=True)
def _force_onnx_tts(monkeypatch):
    """Keep tests hermetic on a Mac that has mlx-audio installed."""
    monkeypatch.setenv("TTS_ENGINE", "onnx")
