"""Offline Mandarin PCM + native token durations. No model downloads or uploads."""
import argparse
import hashlib
import json
from pathlib import Path
import sys
import wave

import numpy as np
import onnxruntime as ort

# sherpa-onnx kokoro-multi-lang-v1_1, full-precision model. Pin the model AND
# symbols, lexicon and style bank: dimensions alone do not identify a voice.
DIGESTS = {
    "model.onnx": "99db0bc8fd0c5033d249fe922db16768b71b4a6b26cfd93d206fbf66c76efb5f",
    "voices.bin": "e64a5a581d8c2a350d848f51c3121657cd83aa07ed6109172177345874a7244c",
    "tokens.txt": "931ab2df2400cd65d580a22402024c2347ced8ae9ea300e545144b1aacc48e14",
    "lexicon-zh.txt": "fea060803db3e59193987f1a3436f56917bda09f3b3595b6588e46ae60cebf93",
}
RATE, HOP, SID, VOICE = 24000, 600, 95, "zm_082"
PUNCT = dict(zip("，。？、！；：,.!?;:…", ",.?,!;:,.!?;:…"))


def verify_bundle(folder):
    if folder.is_symlink() or not folder.is_dir():
        raise ValueError("Expected a local Kokoro model directory")
    for name, digest in DIGESTS.items():
        path = folder / name
        if path.is_symlink() or not path.is_file() or path.stat().st_size > 350 * 1024**2:
            raise ValueError("Invalid local Kokoro asset: " + name)
        with path.open("rb") as src:
            if hashlib.file_digest(src, "sha256").hexdigest() != digest:
                raise ValueError("Incompatible Kokoro asset: " + name)


def encode(text, lexicon, tokens):
    # Longest local lexicon match before individual characters. Do not skip
    # unknown text: normalize numbers, abbreviations and technical terms first.
    symbols, i = [], 0
    while i < len(text):
        char = text[i]
        if char.isspace():
            i += 1
            continue
        if char in PUNCT:
            symbols.append(PUNCT[char])
            i += 1
            continue
        word = next((text[i:i+n] for n in range(min(10, len(text)-i), 0, -1)
                     if text[i:i+n] in lexicon), None)
        if not word or any(s not in tokens or s == "❓" for s in lexicon[word]):
            raise ValueError("Normalize Mandarin text before synthesis at character " + str(i+1))
        symbols.extend(lexicon[word])
        i += len(word)
    if not 1 <= len(symbols) < 510 or not any(s in "12345" for s in symbols):
        raise ValueError("Expected a spoken Mandarin line below 510 tokens")
    return symbols


def synthesize(session, styles, tokens, symbols, speed):
    # Style index excludes BOS/EOS. Request both native outputs from one run;
    # never borrow predicted durations from a second pass or modify the graph.
    ids = [0] + [tokens[s] for s in symbols] + [0]
    pcm, frames = session.run(None, {
        "tokens": np.array([ids], dtype=np.int64),
        "style": styles[SID, len(symbols)][None, :],
        "speed": np.array([speed], dtype=np.float32),
    })
    if (pcm.ndim != 1 or frames.shape != (len(ids),) or frames.dtype != np.int64 or
            np.any(frames < 1) or int(frames.sum()) * HOP != pcm.size or
            not 0 < pcm.size <= 60 * RATE or not np.isfinite(pcm).all() or
            np.max(np.abs(pcm)) < .003):
        raise ValueError("Native duration output does not match audible 24 kHz PCM")
    raw = (np.clip(pcm, -1, 1) * 32766).astype("<i2").tobytes()
    return raw, list(zip(["^"] + symbols + ["$"], frames.tolist()))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model-dir", type=Path, required=True)
    parser.add_argument("--output-dir", type=Path, required=True)
    args = parser.parse_args()
    raw = sys.stdin.buffer.read(32769)
    if len(raw) > 32768:
        raise ValueError("Input exceeds 32 KiB")
    request = json.loads(raw)
    if not isinstance(request, dict) or set(request) - {"lines", "speed", "sid", "cueSpeeds"}:
        raise ValueError("Expected JSON lines, speed or cueSpeeds, and sid")
    lines, speed = request.get("lines"), request.get("speed", 1.04)
    if (not isinstance(lines, list) or not 1 <= len(lines) <= 20 or
            any(not isinstance(s, str) or not 1 <= len(s) <= 180 for s in lines) or
            sum(map(len, lines)) > 600 or type(speed) not in (int, float) or
            not .75 <= speed <= 1.5 or request.get("sid", SID) != SID):
        raise ValueError("Use 1–20 Mandarin lines, 600 characters total, speed .75–1.5 and sid 95")
    speeds = request.get("cueSpeeds", [speed] * len(lines))
    if (("cueSpeeds" in request and "speed" in request) or not isinstance(speeds, list) or
            len(speeds) != len(lines) or any(type(s) not in (int, float) or not .75 <= s <= 1.5 for s in speeds)):
        raise ValueError("cueSpeeds requires one speed per line in [0.75, 1.5] and no global speed")
    folder, out = args.model_dir, args.output_dir
    if out.is_symlink() or out.exists() and not out.is_dir():
        raise ValueError("Expected a local output directory")
    for i in range(len(lines)):
        for suffix in [".wav", ".events.json"]:
            name = out / (str(i) + suffix)
            if name.exists() or name.is_symlink():
                raise ValueError("Output already exists: " + name.name)
    verify_bundle(folder)
    symbols = (folder / "tokens.txt").read_text(encoding="utf-8").splitlines()
    tokens = {s: int(n) for s, n in (row.rsplit(" ", 1) for row in symbols)}
    rows = (folder / "lexicon-zh.txt").read_text(encoding="utf-8").splitlines()
    lexicon = {parts[0]: parts[1:] for parts in map(str.split, rows) if parts}
    encoded = [encode(s, lexicon, tokens) for s in lines]
    styles = np.memmap(folder / "voices.bin", dtype="<f4", mode="r").reshape(103, 510, 256)
    options = ort.SessionOptions()
    options.intra_op_num_threads, options.inter_op_num_threads = 2, 1
    session = ort.InferenceSession(str(folder / "model.onnx"), options, providers=["CPUExecutionProvider"])
    metadata = session.get_modelmeta().custom_metadata_map
    if (metadata.get("sample_rate") != str(RATE) or
            str(SID) + "->" + VOICE not in metadata.get("id2speaker", "").split(",") or
            [o.type for o in session.get_outputs()] != ["tensor(float)", "tensor(int64)"]):
        raise ValueError("Missing native Kokoro duration output or voice")
    out.mkdir(parents=True, exist_ok=True)
    for i, (phones, speed) in enumerate(zip(encoded, speeds, strict=True)):
        # Obtain PCM and duration frames at this speed in the same model invocation.
        data, events = synthesize(session, styles, tokens, phones, speed)
        meta = {"format": "alan-kokoro-events-v1", "voice": VOICE, "modelSha256": DIGESTS["model.onnx"],
                "speed": speed, "text": lines[i], "sampleRate": RATE, "hopSamples": HOP,
                "samples": len(data)//2, "pcmSha256": hashlib.sha256(data).hexdigest(), "events": events}
        with (out / f"{i}.wav").open("xb") as dst, wave.open(dst, "wb") as wav:
            wav.setparams((1, 2, RATE, len(data)//2, "NONE", ""))
            wav.writeframes(data)
        with (out / f"{i}.events.json").open("x", encoding="utf-8") as dst:
            json.dump(meta, dst, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main()
