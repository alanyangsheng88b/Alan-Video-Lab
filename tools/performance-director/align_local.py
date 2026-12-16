"""Owner-only MLX Qwen ForcedAligner bridge. Writes measured word/character timestamps, never phonemes."""
import argparse, hashlib, json, math, os, re, sys, time, wave
from pathlib import Path
os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1")
os.umask(0o077)

def main():
 p=argparse.ArgumentParser(description=__doc__)
 for name in ("model","audio","transcript","receipt"):p.add_argument(name,type=Path)
 p.add_argument("--merge-zero",action="store_true",help="Audit and merge a zero-width Han character with an immediate valid neighbor; do not invent an internal boundary.")
 a=p.parse_args()
 source=a.audio.resolve(strict=True); model=a.model.resolve(strict=True); dst=a.receipt.resolve()
 if dst.exists() or not model.is_dir() or not source.is_file() or source.stat().st_size>2880044: raise ValueError("Local model, canonical WAV and new receipt required")
 with wave.open(str(source),"rb") as w:
  if (w.getnchannels(),w.getsampwidth(),w.getframerate(),w.getcomptype())!=(1,2,24000,"NONE"):raise ValueError("Use the exact committed narration 24 kHz mono PCM WAV")
  duration=w.getnframes()/24000
 text=a.transcript.read_text().strip()
 if not text or len(text)>300 or not 0<duration<=60:raise ValueError("Expected actual utterance and at most one minute")
 from mlx_audio.stt.utils import load_model
 clock=time.monotonic()
 m=load_model(str(model))
 measured=m.generate(audio=str(source),text=text,language="Chinese")
 raw=[{"text":x.text,"start":float(x.start_time),"end":float(x.end_time)} for x in measured.items]
 if not 0<len(raw)<=300:raise ValueError("No usable word/character result")
 normalized=[]; repairs=[]; i=0; han=re.compile(r"^[\u3400-\u9fff]$")
 while i<len(raw):
  x=raw[i]
  if not math.isfinite(x["start"]) or not math.isfinite(x["end"]) or not x["text"].strip():raise ValueError("Malformed model output")
  if x["end"]==x["start"]:
   y=raw[i+1] if i+1<len(raw) else None
   if not a.merge_zero or not y or not han.fullmatch(x["text"]) or not han.fullmatch(y["text"]) or abs(x["end"]-y["start"])>1e-7 or y["end"]<=y["start"]:
    raise ValueError("Zero-width token: inspect raw timing and repair explicitly")
   repairs.append({"merged":[x["text"],y["text"]],"outer":[x["start"],y["end"]]})
   x={"text":x["text"]+y["text"],"start":x["start"],"end":y["end"]};i+=1
  if not 0<=x["start"]<x["end"]<=duration or (normalized and x["start"]<normalized[-1]["end"]):
   raise ValueError("Alignment not monotonic or out of final WAV")
  normalized.append(x);i+=1
 r={"schema":1,"provider":"qwen3-forced-aligner-mlx","unit":"character-word","audioSha256":hashlib.sha256(source.read_bytes()).hexdigest(),"duration":duration,"items":normalized}
 with dst.open("x") as f:json.dump(r,f,ensure_ascii=False)
 print(json.dumps({"verifiedUnit":"character-word","phonemesAligned":False,"elapsedSec":round(time.monotonic()-clock,3),"tokenCount":len(normalized),"repairs":repairs},ensure_ascii=False))
if __name__=="__main__":
 main()
