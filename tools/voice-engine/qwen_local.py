"""Mac-local Qwen3-TTS Base bridge (no downloads or cloud fallback)."""
import json, os, sys, wave
os.environ["HF_HUB_OFFLINE"]="1"
os.environ["TRANSFORMERS_OFFLINE"]="1"
os.environ["HF_HUB_DISABLE_TELEMETRY"]="1"

def main():
    import numpy as np
    import torch
    import soundfile as sf
    from pathlib import Path
    from qwen_tts import Qwen3TTSModel
    p=json.load(sys.stdin)
    model=Path(p["model"]).resolve(strict=True)
    ref=Path(p["reference"]).resolve(strict=True)
    if not model.is_dir() or not ref.is_file():
        raise RuntimeError("Local model and approved reference required")
    device=p.get("device","cpu")
    if device not in ("cpu","mps") or (device=="mps" and not torch.backends.mps.is_available()):
        raise RuntimeError("Requested local accelerator unverified/unavailable")
    torch.manual_seed(p["seed"])
    m=Qwen3TTSModel.from_pretrained(str(model),device_map=device,dtype=torch.float32,attn_implementation="eager",local_files_only=True)
    text=p["referenceText"]
    ref_samples,ref_rate=sf.read(ref,dtype="float32")
    if not 3*ref_rate<=len(ref_samples)<=30*ref_rate:
        raise RuntimeError("Use a dedicated 3–30 second approved reference; do not trim a matched transcript at runtime")
    prompt=m.create_voice_clone_prompt(ref_audio=(ref_samples,ref_rate),ref_text=text or None,x_vector_only_mode=not bool(text))
    tracks,sr=m.generate_voice_clone(text=p["text"],language=p["language"],voice_clone_prompt=prompt,
        non_streaming_mode=True,max_new_tokens=min(1150,max(180,len(p["text"])*9)),temperature=.75,top_p=.94)
    x=np.asarray(tracks[0],dtype=np.float32).reshape(-1)
    if not np.all(np.isfinite(x)) or len(x)==0:
        raise RuntimeError("Model returned no valid waveform")
    if sr!=24000:
        from scipy.signal import resample_poly
        from math import gcd
        d=gcd(sr,24000);x=resample_poly(x,24000//d,sr//d)
    if len(x)>24000*60:
        raise RuntimeError("Audio exceeds 60 seconds; split the script")
    pcm=(np.clip(x,-1,1)*32767).astype("<i2")
    with wave.open(p["out"],"wb") as w:
        w.setnchannels(1);w.setsampwidth(2);w.setframerate(24000);w.writeframes(pcm.tobytes())
if __name__=="__main__":
    main()
