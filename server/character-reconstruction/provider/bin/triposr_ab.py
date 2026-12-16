#!/usr/bin/env python3
"""V4 offline TripoSR A/B research. No scheduler, network client, tokens or CPU fallback."""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import resource
import sys
from time import perf_counter
from types import SimpleNamespace

BIN = Path(__file__).resolve().parent
SERVER = BIN.parents[1]
BASE = "e20df24869ffe96bac36d7628b55ee6491de46a4"
PINS = {
    BIN / "triposr_cpu.py": "cde7a17d5953a354c864249ca4f93a8f51ce4f738f6145985dbada9137f9024a",
    BIN / "prepare_source.py": "4d0d1be67bd9fcce0df8ab79a33001aeab24c3dcb10e09aef0082bafc5e2d9e3",
    SERVER / "assets.py": "7b440bd87657420bc82dacb0cf9733141ee428d59a676a2c45a989f019b2c52e",
}
PROVIDERS = {"cpu": "TripoSR-CPU", "cuda": "TripoSR-CUDA-research"}
SCHEMA = "alan.triposr.ab.v1"


def sha(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def require(condition, message):
    if not condition:
        raise ValueError(message)


def adapter():
    for path, expected in PINS.items():
        require(sha(path) == expected, "V3.2 provider pin mismatch")
    sys.path[:0] = [str(BIN), str(SERVER)]
    import triposr_cpu as provider
    return provider


def cuda_probe(torch):
    """Run on one already allocated NVIDIA device only. A probe is not a model run."""
    require(torch.version.cuda and not getattr(torch.version, "hip", None),
            "PyTorch is not a CUDA build")
    cu = torch.cuda
    require(cu.is_available(), "CUDA unavailable; no CPU fallback")
    require(cu.device_count() == 1, "exactly one visible NVIDIA device required")
    cu.set_device(0)
    props = cu.get_device_properties(0)
    free, total = cu.mem_get_info(0)
    a = torch.arange(256, dtype=torch.float32).reshape(16, 16) % 7
    x = a.to("cuda:0")
    y = x @ x.T
    cu.synchronize(0)
    require(y.is_cuda and torch.equal(y.cpu(), a @ a.T), "CUDA matmul mismatch")
    return {"name": props.name, "cudaBuild": str(torch.version.cuda),
            "capability": list(cu.get_device_capability(0)),
            "freeBytesBeforeMatmul": free, "totalBytes": total,
            "matmulVerified": True, "visibleDevices": 1}


class PinnedField:
    """Use unchanged V3.2 preprocessing, marching cubes, atlas, export and receipt.

    V3.2 run() requests CPU tensors for its NumPy consumers. The forward pass
    and *both* triplane queries execute on the explicit device. Only the
    requested density/color is transferred back to the CPU.
    """
    def __init__(self, model, device, torch):
        self.model, self.device, self.torch = model, device, torch
        self.cfg, self.decoder = model.cfg, model.decoder
        self.renderer = SimpleNamespace(cfg=model.renderer.cfg, query_triplane=self.query)
        self.image_hash = None
        self.counts = {"density_act": 0, "color": 0}

    def __call__(self, images, *, device):
        require(device == "cpu" and len(images) == 1, "unexpected adapter contract")
        self.image_hash = hashlib.sha256(images[0].tobytes()).hexdigest()
        code = self.model(images, device=str(self.device))
        require(code.device == self.device, "forward device mismatch")
        if self.device.type == "cuda":
            self.torch.cuda.synchronize(0)
        return code

    def query(self, decoder, points, code):
        require(code.device == self.device and points.ndim in (2, 4), "field input mismatch")
        key = "color" if points.ndim == 2 else "density_act"
        value = self.model.renderer.query_triplane(decoder, points.to(self.device), code)[key]
        require(value.device == self.device and value.dtype == self.torch.float32,
                "field device or precision mismatch")
        self.counts[key] += points.numel() // 3
        return {key: value.cpu()}


def setup(torch, mode):
    torch.backends.cuda.matmul.allow_tf32 = False
    torch.backends.cudnn.allow_tf32 = False
    torch.backends.cudnn.benchmark = False
    torch.manual_seed(0)
    hardware = cuda_probe(torch) if mode == "cuda" else None
    if hardware:
        torch.cuda.reset_peak_memory_stats(0)
    return hardware


def run(args):
    t0 = perf_counter()
    p = adapter()
    require(args.input.is_file() and 0 < args.input.stat().st_size <= 10 * 1024**2,
            "need one local image <= 10 MiB")
    source_hash = sha(args.input)
    args.out.mkdir(mode=0o700, parents=True, exist_ok=False)
    glb = args.out / "mesh.glb"
    import torch
    hardware = setup(torch, args.device)
    # load() verifies checkpoint, DINO config, runtime tree and segmentation network.
    model = p.load()
    dev = torch.device("cuda:0" if hardware else "cpu")
    model.to(device=dev, dtype=torch.float32)
    require(all(t.device == dev for t in (*model.parameters(), *model.buffers())),
            "model device mismatch")
    if hardware:
        torch.cuda.synchronize(0)
    field = PinnedField(model, dev, torch)
    loaded = perf_counter() - t0
    r = p.run(field, args.input, glb, args.quality)
    require(r["inputSha256"] == source_hash, "source changed during inference")
    require(field.counts == {"density_act": r["grid"]**3, "color": r["coverageTexels"]},
            "field sampling incomplete")
    from assets import inspect_glb
    artifact = inspect_glb(glb)
    require((artifact["triangles"], artifact["sha256"]) == (r["faces"], r["glbSha256"]),
            "output inspection mismatch")
    if hardware:
        hardware.update(peakAllocatedBytes=torch.cuda.max_memory_allocated(0),
                        peakReservedBytes=torch.cuda.max_memory_reserved(0))
    r["seconds"].update(startupAndWeights=loaded, totalThroughCheck=perf_counter()-t0)
    r.update(schema=SCHEMA, provider=PROVIDERS[args.device], device=args.device,
             torchVersion=str(torch.__version__), hardware=hardware, precision="float32",
             baseCommit=BASE, providerSha256=PINS[BIN / "triposr_cpu.py"],
             pilotSha256=sha(Path(__file__)), preparedRgbSha256=field.image_hash,
             queries=field.counts, rssPeakKiB=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
             billing=None, visualAcceptance=None)
    tmp = args.out / "receipt.tmp"
    tmp.write_text(json.dumps(r, allow_nan=False, indent=2) + "\n")
    tmp.replace(args.out / "receipt.json")
    return r


def check(r, mode, provider, artifact):
    require(r["schema"] == SCHEMA and r["baseCommit"] == BASE
            and r["device"] == mode and r["provider"] == PROVIDERS[mode]
            and r["providerSha256"] == PINS[BIN / "triposr_cpu.py"]
            and r["pilotSha256"] == sha(Path(__file__)), "wrong pilot, adapter or device")
    require((r["sourceCommit"], r["checkpoint"], r["weightRevision"]) ==
            (provider.SOURCE, provider.WEIGHT_SHA, provider.REVISION), "unpinned provider")
    require(r["rigged"] is False and r["sharedLatent"] is False and r["precision"] == "float32"
            and (r["grid"], r["textureSize"]) == provider.QUALITY[r["quality"]]
            and r["queries"] == {"density_act": r["grid"]**3, "color": r["coverageTexels"]}
            and 0 < r["coverageTexels"] <= r["textureSize"]**2, "invalid run")
    require((artifact["triangles"], artifact["sha256"], artifact["bytes"]) ==
            (r["faces"], r["glbSha256"], r["bytes"]), "changed GLB")
    for field in ("imageTotal", "neuralForward", "densityAndMesh", "uvAndNeuralBake"):
        t = r["seconds"][field]
        require(type(t) in (int, float) and math.isfinite(t) and t > 0, "invalid timing")
    hw = r["hardware"]
    if mode == "cuda":
        require(hw and hw["matmulVerified"] is True and hw["visibleDevices"] == 1
                and hw["cudaBuild"] and 0 < hw["peakAllocatedBytes"] <= hw["peakReservedBytes"]
                <= hw["totalBytes"], "no verified CUDA execution")
    else:
        require(hw is None, "CPU run claiming CUDA")


def match(cpu, gpu):
    for key in ("inputSha256", "preparedRgbSha256", "imageConditioning", "encoderSize",
                "quality", "grid", "textureSize", "densityThreshold", "foregroundRatio",
                "precision", "threads", "pilotSha256"):
        require(cpu[key] == gpu[key], "A/B mismatch: " + key)
    require(cpu["torchVersion"].split("+")[0] == gpu["torchVersion"].split("+")[0],
            "PyTorch release mismatch")
    return {"schema": SCHEMA, "inputSha256": cpu["inputSha256"],
            "cpu": cpu, "cuda": gpu, "visualAcceptance": None, "billing": None,
            "scope": "Matched raw appearance runs only; mixed host/device timings. "
                     "Inspect identical views and lighting before any quality conclusion."}


def compare(args):
    p = adapter()
    from assets import inspect_glb
    records = []
    source_hash = sha(args.input)
    for mode, path in (("cpu", args.cpu), ("cuda", args.cuda)):
        r = json.loads((path / "receipt.json").read_bytes())
        require(source_hash == r["inputSha256"], "input SHA mismatch")
        check(r, mode, p, inspect_glb(path / "mesh.glb"))
        records.append(r)
    return match(*records)


def main():
    os.umask(0o077)
    cli = argparse.ArgumentParser(description=__doc__)
    sub = cli.add_subparsers(required=True, dest="action")
    sub.add_parser("probe", help="one existing CUDA device, no model inference")
    job = sub.add_parser("run")
    job.add_argument("--device", required=True, choices=PROVIDERS)
    job.add_argument("--quality", choices=("standard", "high", "ultra"), default="standard")
    job.add_argument("--input", required=True, type=Path)
    job.add_argument("--out", required=True, type=Path)
    pair = sub.add_parser("compare")
    for name in ("input", "cpu", "cuda"):
        pair.add_argument("--"+name, required=True, type=Path)
    args = cli.parse_args()
    if args.action == "probe":
        import torch
        result = {"cuda": setup(torch, "cuda"), "torchVersion": str(torch.__version__),
                  "modelRun": False, "billing": None}
    else:
        result = run(args) if args.action == "run" else compare(args)
    print(json.dumps(result, allow_nan=False, separators=(",", ":")))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        # Do not leak local paths, identifiers, environment values or private image metadata.
        print(json.dumps({"status": "rejected", "error": type(error).__name__}), file=sys.stderr)
        sys.exit(2)

