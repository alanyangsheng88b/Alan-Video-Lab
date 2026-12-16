"""Offline Qwen3-TTS 1.7B 4-bit runner, tested against mlx-audio 0.6.12."""
import json
import os
import platform
import sys
import wave
from importlib.metadata import version
from pathlib import Path

os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1",
                  HF_HUB_DISABLE_TELEMETRY="1", TOKENIZERS_PARALLELISM="false")


def main():
    p = json.load(sys.stdin)
    if p.get("device") != "metal" or platform.system() != "Darwin" or platform.machine() != "arm64":
        raise RuntimeError("MLX 1.7B requires Apple Silicon Metal; no fallback")
    if version("mlx-audio") != "0.6.12" or version("mlx") != "0.32.5":
        raise RuntimeError("Use the validated mlx-audio and MLX versions")

    import mlx.core as mx
    import numpy as np
    import soundfile as sf
    from mlx_audio.tts.utils import load

    if not mx.metal.is_available():
        raise RuntimeError("Metal unavailable; no fallback")
    mx.set_default_device(mx.gpu)
    mx.set_cache_limit(256 * 1024 * 1024)

    checkpoint = Path(p["model"]).resolve(strict=True)
    required = ("config.json", "model.safetensors", "tokenizer_config.json",
                "speech_tokenizer/config.json", "speech_tokenizer/model.safetensors")
    if not checkpoint.is_dir() or any(not (checkpoint / f).is_file() for f in required):
        raise RuntimeError("Local Base model and audio tokenizer required")
    ref = Path(p["reference"]).resolve(strict=True)
    info = sf.info(str(ref))
    if (info.channels != 1 or info.samplerate != 24000 or
            info.format != "WAV" or info.subtype != "PCM_16" or
            not 3 * 24000 <= info.frames <= 30 * 24000):
        raise RuntimeError("Reference must be a 3–30 second mono PCM16 24 kHz WAV")
    samples, rate = sf.read(str(ref), dtype="float32")
    if rate != 24000 or len(samples) != info.frames or not np.isfinite(samples).all() or not np.any(samples):
        raise RuntimeError("Invalid audio reference")
    voice = load(checkpoint)
    ref_text = p["referenceText"] or None
    if voice.sample_rate != 24000 or voice.speaker_encoder is None or voice.speech_tokenizer is None:
        raise RuntimeError("Cloning model is not available")
    if ref_text is not None and not voice.speech_tokenizer.has_encoder:
        raise RuntimeError("ICL requested without the required speech encoder; no fallback")
    mx.random.seed(p["seed"])
    pieces = []
    count = 0
    for result in voice.generate(
        text=p["text"], ref_audio=mx.array(samples), ref_text=ref_text,
        lang_code=p["language"].lower(),
        max_tokens=min(850, max(180, len(p["text"]) * 9)),
        temperature=0.75, top_p=0.94, verbose=False, stream=False,
    ):
        x = np.asarray(result.audio.astype(mx.float32)).reshape(-1)
        count += len(x)
        if count > 60 * 24000 or not np.isfinite(x).all():
            raise RuntimeError("Invalid or oversized audio; split the input")
        if x.size:
            pieces.append((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
    if not count:
        raise RuntimeError("Model returned no audio")
    with open(p["out"], "xb") as out, wave.open(out, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(24000)
        w.writeframes(b"".join(pieces))


if __name__ == "__main__":
    main()
