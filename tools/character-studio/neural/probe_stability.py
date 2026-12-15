"""Probe public Stability model metadata and two file ranges. No credentials or inference.
Run only on demand: python3 probe_stability.py > stability-access.json
Known HF repos only. Never log redirects, signed URLs, credentials or response bodies. Requires Python 3.9+ and curl.
"""
import concurrent.futures
import datetime
import hashlib
import json
import re
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

ENGINES = {
    "stable-fast-3d": ("ff21fc491b4dc5314bf6734c7c0dabd86b5f5bb2", "SF3D_USE_CPU"),
    "stable-point-aware-3d": ("fdc311b16809e6a8adc2f5a3407ebb3db1a95bd1", "SPAR3D_USE_CPU"),
}


def read(url, probe=False):
    # curl lacks --location and -q ignores ~/.curlrc. Never send cookies, tokens
    # or credentials and don't retain signed Location headers or error messages.
    with TemporaryDirectory() as scratch:
        headers = Path(scratch) / 'headers'
        body = Path(scratch) / 'body'
        argv = ["curl", "-q", "--proto", "=https", "--silent", "--max-time", "25",
                "--connect-timeout", "10", "--max-filesize", "1048576",
                "--dump-header", str(headers), "--output", str(body),
                "--write-out", "%{http_code}"]
        if probe:
            argv.extend(["--range", "0-127"])
        try:
            run = subprocess.run([*argv, url], capture_output=True, check=False, timeout=30)
        except subprocess.TimeoutExpired:
            return {"http": None, "error": "timeout"}, b""
        code = int(run.stdout) if run.stdout.isdigit() else None
        status = {"http": code or None, "method": "anonymous GET Range: bytes=0-127" if probe else "anonymous GET"}
        if run.returncode:
            status["transportCode"] = run.returncode
        if headers.exists() and re.search(rb"(?im)^x-error-code:\s*GatedRepo\s*$", headers.read_bytes()):
            status["error"] = "GatedRepo"
        elif code and 300 <= code < 400:
            status["error"] = "redirect-not-followed"
        if code != 200 or probe or run.returncode:
            return status, b""
        return status, body.read_bytes()


def official_metadata(url):
    status, data = read(url)
    if status["http"] != 200 or not data:
        raise ValueError(status)
    return json.loads(data)


def assess(slug):
    code_ref, flag = ENGINES[slug]
    model = f"stabilityai/{slug}"
    api = f"https://huggingface.co/api/models/{model}"
    source = f"https://raw.githubusercontent.com/Stability-AI/{slug}/{code_ref}"
    record = {
        "model": model,
        "codeRevision": code_ref,
        "modelPage": f"https://huggingface.co/{model}",
        "cpuFlag": f"{flag}=1",
        "sourceFiles": {},
        "files": {},
        "inferenceRun": False,
        "qualityRank": None,
        "runtimeSeconds": None,
        "peakMiB": None,
    }
    for path in ("config.yaml", "model.safetensors"):
        status, _ = read(f"https://huggingface.co/{model}/resolve/main/{path}", probe=True)
        record["files"][path] = {
            **status,
            "bytesAdvertised": None,
            "sha256Advertised": None,
            "sha256Verified": None,
        }
    try:
        metadata = official_metadata(api)
        revision = metadata["sha"]
        if not re.fullmatch(r"[a-f0-9]{40}", revision):
            raise ValueError("invalid revision")
        record["modelRevision"] = revision
        record["gate"] = metadata["gated"]
        for entry in official_metadata(api + "/tree/main"):
            path = entry["path"]
            if path not in record["files"]:
                continue
            digest = entry.get("lfs", {}).get("oid", "")
            record["files"][path].update(
                bytesAdvertised=entry["size"],
                sha256Advertised=digest if re.fullmatch(r"[a-f0-9]{64}", digest) else None,
            )
        if official_metadata(api)["sha"] != revision:
            record["metadataWarning"] = "main-changed-during-probe"
    except (ValueError, KeyError, TypeError) as exc:
        record["metadataError"] = type(exc).__name__
    for path in ("README.md", "LICENSE.md", "requirements.txt", "run.py", "texture_baker/setup.py", "uv_unwrapper/setup.py"):
        status, data = read(f"{source}/{path}")
        if status["http"] == 200 and data:
            status["sha256"] = hashlib.sha256(data).hexdigest()
        record["sourceFiles"][path] = status
    return record


if __name__ == "__main__":
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        document = {
            "timeUtc": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "mode": "anonymous metadata + Range GET bytes=0-127; redirects not followed; no user inputs",
            "models": list(pool.map(assess, ENGINES)),
        }
    print(json.dumps(document, indent=2))
