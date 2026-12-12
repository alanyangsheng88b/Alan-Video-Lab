"""Offline stock speech for estimated timing. No URLs, network clients, or Python model code."""
import argparse
import hashlib
import json
from pathlib import Path
import sys
import wave

# Exact files consumed from the two documented sherpa-onnx model packs.
DIGESTS = {
    "kokoro": {
        "model.onnx": "99db0bc8fd0c5033d249fe922db16768b71b4a6b26cfd93d206fbf66c76efb5f",
        "voices.bin": "e64a5a581d8c2a350d848f51c3121657cd83aa07ed6109172177345874a7244c",
        "tokens.txt": "931ab2df2400cd65d580a22402024c2347ced8ae9ea300e545144b1aacc48e14",
        "lexicon-zh.txt": "fea060803db3e59193987f1a3436f56917bda09f3b3595b6588e46ae60cebf93",
    },
    "melo": {
        "model.onnx": "bf30582eb1b012250a35b1a4a80e7dfbcf8485e7bb9de0d95efbbeef0e4ad86d",
        "tokens.txt": "d18664a7e12bd7ea1022ddaf951e534e136815016c5a809d6b64156bffb4369d",
        "lexicon.txt": "7236884b02435ac5d10cf69b4be40a61b45aa676b5300f0e412f185748fee528",
    },
}


def verify(provider, folder):
    if folder.is_symlink() or not folder.is_dir():
        raise ValueError("Expected a regular local model directory")
    for filename, digest in DIGESTS[provider].items():
        path = folder / filename
        if path.is_symlink() or not path.is_file() or path.stat().st_size > 350 * 1024**2:
            raise ValueError("Missing or invalid stock asset: " + filename)
        with path.open("rb") as src:
            if hashlib.file_digest(src, "sha256").hexdigest() != digest:
                raise ValueError("Unexpected stock model digest: " + filename)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model-dir", type=Path, required=True)
    parser.add_argument("--output-dir", type=Path, required=True)
    parser.add_argument("--provider", choices=tuple(DIGESTS), required=True)
    opts = parser.parse_args()
    folder, out = opts.model_dir, opts.output_dir
    if out.is_symlink() or not out.is_dir():
        raise ValueError("Expected an existing private output directory")
    raw = sys.stdin.buffer.read(32769)
    if len(raw) > 32768:
        raise ValueError("Oversized narration request")
    data = json.loads(raw)
    if not isinstance(data, dict) or set(data) != {"lines", "speed", "sid"}:
        raise ValueError("Expected a narration request")
    lines, speed, sid = data["lines"], data["speed"], data["sid"]
    kokoro = opts.provider == "kokoro"
    if (not isinstance(lines, list) or not 1 <= len(lines) <= 20 or
            any(not isinstance(line, str) or not 1 <= len(line) <= 180 for line in lines) or
            sum(map(len, lines)) > 600 or type(speed) not in (int, float) or
            not .75 <= speed <= 1.5 or sid != (95 if kokoro else 0)):
        raise ValueError("Invalid Mandarin lines, voice ID or speed")
    verify(opts.provider, folder)
    try:
        import numpy as np
        import sherpa_onnx as so
    except ImportError as err:
        raise ValueError("Install numpy and sherpa-onnx 2.0.4 in your Python environment") from err
    if so.__version__ != "2.0.4":
        raise ValueError("Use the validated sherpa-onnx 2.0.4 runtime")
    shared = dict(model=str(folder / "model.onnx"), tokens=str(folder / "tokens.txt"))
    if kokoro:
        voice = so.OfflineTtsKokoroModelConfig(**shared, voices=str(folder / "voices.bin"),
                                               lexicon=str(folder / "lexicon-zh.txt"))
        model = so.OfflineTtsModelConfig(kokoro=voice, num_threads=2, provider="cpu")
    else:
        voice = so.OfflineTtsVitsModelConfig(**shared, lexicon=str(folder / "lexicon.txt"))
        model = so.OfflineTtsModelConfig(vits=voice, num_threads=2, provider="cpu")
    config = so.OfflineTtsConfig(model=model, max_num_sentences=1, silence_scale=.35)
    if not config.validate():
        raise ValueError("Invalid offline voice configuration")
    engine = so.OfflineTts(config)
    for idx, text in enumerate(lines):
        audio = engine.generate(text, sid=sid, speed=speed)
        samples = np.asarray(audio.samples, dtype=np.float32)
        if (audio.sample_rate != (24000 if kokoro else 44100) or
                not 0 < samples.size <= 60 * audio.sample_rate or
                not np.isfinite(samples).all() or np.max(np.abs(samples)) < .003):
            raise ValueError("Missing or invalid audio at line " + str(idx + 1))
        with (out / f"{idx}.wav").open("xb") as file, wave.open(file, "wb") as dst:
            dst.setparams((1, 2, audio.sample_rate, samples.size, "NONE", ""))
            dst.writeframes((np.clip(samples, -1, 1) * 32766).astype("<i2").tobytes())


if __name__ == "__main__":
    main()
