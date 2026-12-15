# Alan Reconstruction Service • V3 gate A

Linux, one trusted operator, one inference child at a time. This service **does not**
host a public endpoint and is not a multi-tenant queue. Production has exactly one
provider: pinned TripoSR CPU, standard quality, unrigged GLB with embedded UV color.
There is no fallback to a sample, previous mesh or V2.5. Uploads must only be from
the operator or an authenticated, consent-aware UI. Unknown/back-facing geometry
and colors are predictions; a successful job is **not** an identity score.

## Install / run

Use Python 3.12 on a private server. Independently install the reviewed provider
and its offline runtime per the TripoSR bootstrap; do **not** commit the checkpoint,
uploaded images or generated results. The provider root must contain
`bin/triposr_cpu.py`, `runtime/tsr/`, `bin/prepare_source.py`, `config.yaml`, `u2netp.onnx` and `dino.json`. Mount it
read-only. The service hashes the checkpoint at startup and invokes
`--probe`; missing or mismatched installations fail closed. Restart to reprobe.
Use a dedicated owner-only job directory (0700) on a quota-limited tmpfs:
restart removes abandoned `job-<32 hex chars>` directories there.

```sh
# From this folder with a fresh API virtualenv. Provider has its own CPU environment.
python -m pip install -r requirements.txt
export ALAN_PROVIDER=/provider/bin/triposr_cpu.py
export ALAN_PROVIDER_PYTHON=/provider-venv/bin/python
export ALAN_TRIPOSR_WEIGHTS=/weights/model.ckpt
export ALAN_TOKEN_FILE=/run/secrets/alan-token
# Provision one random 256-bit hex token in the above owner-only file, not in source.
python -m uvicorn worker:application --factory --host 127.0.0.1 --port 8080 \
  --workers 1 --no-access-log --no-proxy-headers --limit-concurrency 12
```

Container recipe (Linux x86-64; separately stage and verify provider sources,
config and weights). Docker is **not** needed for the native Python smoke test.
Have uid 10001 read the token (0400), runtime and checkpoint; don't make a
secret world-readable. Never mount untrusted Python code. Build from this folder.

```sh
docker build -t alan-reconstruction:v3 .
# Connect an authenticated gateway on an internal, egress-isolated network.
docker network create --internal alan-private
docker run --rm --name alan-worker --network alan-private --read-only \
  --cap-drop ALL --security-opt no-new-privileges --pids-limit 192 \
  --cpus 4 --memory 9g --memory-swap 9g --tmpfs /tmp:rw,nosuid,nodev,noexec,size=1g \
  -v /srv/alan/provider:/provider:ro -v /srv/alan/weights:/weights:ro \
  -v /run/secrets/alan-token:/run/secrets/alan-token:ro alan-reconstruction:v3
```

Do not expose the worker's port. If serving a web UI, **first** authenticate the
sole owner at your TLS gateway, enforce exact allowed origin and CSRF checks
for every state-changing request, reject other users, strip incoming authorization,
then inject the token server-side for same-origin `/v1/`. Do not put a token
in browser code. Disable request/response buffering to disk, body logging, analytics,
caching, backups and egress. The worker rejects cross-site browser headers and
sends no permissive CORS headers, but these are not substitutes for gateway auth.
No anonymous endpoint or browser-selected provider host, command, path or URL.
Never deploy with an unprotected proxy. Offline library flags prevent normal
model downloads; they are **not** a firewall. A static preview alone cannot run Python.

## HTTP v1

All requests: `Authorization: Bearer <operator secret>`. Use
`Cache-Control: no-store` on clients too. Responses are JSON except GLB and 204.

* `GET /v1/capabilities`: 200, inspect `available` before enabling uploads.
  `available` means installed/probed, not that an arbitrary image will reconstruct.
  `rigging`, `expressions`, `gaussian` are false.
* Before POST show the actual server operator, explain sending the image for CPU
  reconstruction, source retention through terminal status, results TTL (≤1h),
  manual deletion action and single-view limitations. Require affirmative consent.
  `POST /v1/jobs?quality=standard`, header `X-Alan-Consent: process-v1`,
  `Content-Type: image/png` (or image/jpeg, image/webp), Content-Length, raw image.
  The header is a protocol check, not proof that consent UI was shown.
  10 MiB, ≤12 MP, sides 32–8192, 1 frame. Prefer a single subject on a transparent
  background. Strip EXIF/location and metadata before the inference process.
* 202: `{id,status:"queued",stage:"queued",sourceSha256,quality,error:null}`.
  `GET /v1/jobs/{id}`: poll every 1–2 s. Stages reflect actual subprocess events,
  not a simulated percentage. When `succeeded`, `artifact` includes SHA-256,
  bytes, triangles and embedded texture count; compare SHA-256 after download.
  `failed` returns a public error code, not raw provider output.
* `GET /v1/jobs/{id}/model.glb` returns model/gltf-binary, 409 if unfinished.
  `DELETE /v1/jobs/{id}` cancels and purges input, scratch and result; returns
  204, subsequent GET 404. A completed download cannot be recalled.
  Retry requires a new explicit submission of the chosen image. No shared cache:
  never deduplicate private images across requests.
* Limits: at most three uploads/queued/running combined, eight resident jobs
  including completed results, one inference child, 30 s for upload, 600 s wall
  deadline for inference, 4 math threads, 64 MiB per child output, 64 MiB GLB.
  Pin host/container RAM, CPU, storage, and fd limits independently. 401 auth,
  403 cross-origin, 411 no length, 413 too large, 415 unsupported content type,
  422 malformed, 429 full (delete old jobs or retry later), 503 provider unavailable.
* Raw upload only in process memory; normalized input and intermediate files
  removed on completion, failure or cancellation. Output and task metadata
  (including input hash) live in this worker instance, not durable storage;
  after one hour they expire and cleanup runs every second. On restart jobs are
  lost. Do not use persistent volumes for work files. A host crash, filesystem
  failure or misconfigured proxy/backups can defeat deletion, so monitor cleanup.

## Verification

```sh
# Transport only, explicit non-neural fixture subprocess.
python -m pip install httpx==0.28.1
python -m unittest -v test_worker.py
# Actual loopback ASGI HTTP on an ephemeral port; use reviewed input only.
# Set ALAN_PROVIDER, ALAN_PROVIDER_PYTHON and ALAN_TRIPOSR_WEIGHTS as above.
python smoke_live.py consented-input.png result.glb
```

`smoke_live.py` creates a disposable test token, refuses an unready provider,
verifies input and GLB hashes, embedded UV texture structure, anonymous denial
and manual purge, then saves the requested GLB and local HTTP report explicitly.
Those two client files remain until you delete them. The subprocess in
`test_worker.py` is only for queue and contract checks, never a provider choice.
