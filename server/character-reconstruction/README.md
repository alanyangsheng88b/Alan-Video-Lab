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

## Opt-in V3.1 private upload studio

`studio.py` is a small single-owner same-origin wrapper for these exact assets
and endpoints. It does not turn a static Site into a compute server. Mount the
built `apps/alan-neural-lab/neural/` folder read-only, set `ALAN_STUDIO_UI` to
its absolute mount path, and set `ALAN_STUDIO_ORIGIN` to the exact canonical
origin (include the port if non-default, no trailing slash). Put the SHA-256
of the UTF-8 string `alan:<high-entropy random password>` in a second
0600 secret file pointed to by `ALAN_STUDIO_OWNER_DIGEST_FILE`. Use a unique,
random password (at least 32 random bytes), different from the worker token.
Don't write either secret to shell history, the repo, logs, or frontend code.

Run the same command as above with `studio:application` instead of
`worker:application`. For development, bind only to loopback. For a private
remote deployment, configure an approved TLS gateway with rate limits, preserve
the exact Host and Origin, and keep the upstream otherwise unreachable. The
wrapper allows cleartext origins only for isolated localhost tests, gates even
static JS behind HTTP Basic authentication, stores no account database, and
requires the exact Origin on both POST and DELETE. Keep proxy logs and caching
off. Direct mounts and their filesystem permissions are operator-managed.
Neither this wrapper nor the images are meant for an untrusted multi-user site.

`python -m unittest -v test_studio` uses a deliberately fake child to test
owner gating, origin checks, deletion and bundle requirements. GitHub Actions
image smoke tests install actual CPU dependencies but use no learned checkpoint.
Only a separately recorded native/real-image end-to-end run proves inference.

### Explicit source-texture experiment (does not change the default)

Set `ALAN_V31_SOURCE_PREVIEW=1` only for an opted-in private operator.
The trusted provider directory must include the V3.1 `fidelity_bake.py` and
`visible_bake.py` modules beside the reviewed engine and CPU dependencies.
If the projector probe succeeds, `GET /v1/capabilities` adds `source-preview`
to `qualities`; the unchanged default is `standard`. `source-preview`
generates an actual 144³ neural mesh, then tries a 2K visible-source bake.
It validates both receipts and embedded textures. If the camera cannot be
aligned, the task fails instead of silently substituting a V3.0 result. The
explicitly experimental tier still has no rig, facial shape, learned Gaussian
or reliable depth recovery. It changes material from source photo colors,
with source lighting retained. Inputs and intermediates follow the same purge rules.
For multiple supplied views and exported UV visibility masks, use the offline CLI.

### V3.2: optional side or rear texture reference

Set both `ALAN_V31_SOURCE_PREVIEW=1` and `ALAN_V32_PAIRED_VIEWS=1` on the
private worker. The capability record advertises `pairedViews` and the
workbench opens the second-image control only in the source-texture tier.
The two images must show the same subject, outfit and pose. The extra
image is a **texture source**, not geometry or animation input. The model
receives the front image; the projector attributes visible texels to each
explicit camera yaw. Invalid/duplicate data, unsafe alignment, or a receipt
with the wrong source or yaw fails closed, rather than silently using one view.
Both originals and intermediate local copies follow the existing removal policy.

For other trusted same-origin clients, send the raw concatenation of front and
alternate image bytes (total ≤10 MiB), `Content-Type:
application/vnd.alan.capture-pair.v1`, `X-Alan-Consent: process-pair-v1`, and
the four headers `X-Alan-Front-Bytes`, `X-Alan-Front-Type`,
`X-Alan-View-Type`, and `X-Alan-View-Yaw` (-180, -90, or 90). Post to
`/v1/jobs?quality=source-preview`; do not set MIME from a filename alone.
The regular single-image protocol and default are unchanged.

`run-private-studio.sh` launches the built image on the server's loopback
only. Build with `docker build -t alan-reconstruction:v3.2 .` here,
and stage the compiled frontend and verified model assets first.
Set the four mount directories indicated by the script; the secrets directory
must contain readable-by-container-UID 10001 `worker-token` and `owner-digest`
files (not public/world-readable). HTTPS for remote browsers must be provided
by your approved gateway. The script does not provision infrastructure, send
data to any service, or install Docker. Enforce egress policy at the host or
private network boundary. No learned-model run is claimed by image smoke CI.

### V4.0 provider registry and offline queue

The existing authenticated HTTP contract stays on **/v1/**. A static site cannot
run this worker. To build the isolated V4 image from this directory, use
`docker build -t alan-reconstruction:v4 .`, then set
`ALAN_STUDIO_IMAGE=alan-reconstruction:v4` before `./run-private-studio.sh`
with the read-only mount directories and owner credentials described above.
Point `ALAN_STUDIO_BUILD_DIR` at the V4 built UI, not at a source checkout.
The runner's legacy V3.2 default is intentionally unchanged.

1. A V4 client requires `GET /v1/capabilities` to report `registry.version === 4`
   and `registry.profiles.cpu.available === true`. Read `registry.queue` for
   running, queued, incoming, capacity and freeSlots counts. A snapshot is not
   a reservation: a concurrent upload can still cause HTTP 429.
2. The only active adapter is local `triposr-cpu` with no OpenI charge. Its
   startup requires a pinned digest, successful model load and matching
   ready receipt with a positive parameter count. A changed Python binary,
   provider or checkpoint invalidates admission and queued jobs; previously
   validated downloads remain accessible until purged or expired. Restart
   against trusted, read-only mounts to reprobe. The actual inference child
   independently verifies its model dependencies.
3. POST as above with `quality=standard`. The optional legacy source-preview
   path is still CPU-only; it is not a rig or an Ultra model. API caller-selected
   providers, high and ultra are not dispatched and never silently downgraded.
   The registry has no cloud credentials, remote adapter or authorization switch.
   A GPU pilot must separately prove permission, verified billing limits and a
   provider-enforced hard stop. No emergency reserve is touched by this Worker.
4. Status adds provider ID, checkpointSha256, and normalizedSha256 after a
   successful raw neural receipt. sourceSha256 hashes the original upload.
   Compare artifact.sha256 to the downloaded GLB. Save verified results and
   metadata outside the ephemeral queue before deletion or shutdown. A failed
   job is not a checkpoint: retry only by explicitly resubmitting.
5. `python -m unittest -v test_worker test_studio test_providers` tests the
   Linux contracts with **non-neural fixtures**; use the live smoke procedure
   above for actual neural evidence. A successful CPU job produces an unrigged
   textured mesh only. Time, memory and quality depend on the input and host.

### V4.1 opt-in recovery of completed jobs

The default remains ephemeral. A trusted operator may set
`ALAN_PERSIST_RESULTS=1` and `ALAN_RESULT_ROOT=/approved/private/results`
with a separate, worker-owned 0700 persistent mount. Keep `ALAN_JOB_ROOT`
on the default quota-limited tmpfs for transient source images and scratch.
The existing launcher does not provision persistent storage; set these
options only in the operator's deployment configuration. Do not include
either directory in public file serving or automatic backups.

The authenticated capability report advertises
`completedJobRetention: "persist-completed-v1"` when this policy is enabled,
or `null` otherwise. Explain the shared `retentionSeconds` limit (at most one
hour), server storage of completed results and source hashes, and deletion
behavior; ask for an affirmative choice before sending
`X-Alan-Retention: persist-completed-v1` on the upload. The header is a
protocol signal, not evidence that a privacy notice was displayed.
When the server rejects that choice, do not retry silently.

Only a validated completed GLB and its authenticated status record are
recoverable, using the same job ID and same authorization. Neither source
images nor incomplete tasks resume. Once the worker restarts it purges
incomplete, expired, corrupt and unverifiable directories. A token rotation
or switching off this policy prevents restoring old results. The validity
window does not reset on restart. DELETE invalidates the result and removes
its files. While the worker is offline the reaper cannot run, so the
operator still needs an independent storage lifecycle outside of this queue.
Recoverable files are private but not encrypted by this service; use a
trusted local mount and appropriate at-rest encryption.

The Linux subprocess guard stops the trusted CPU child if its supervisor
dies; it is not a general sandbox for child providers or external jobs.
Coverage: `python -m unittest -v test_worker test_studio test_providers test_recovery`
uses a non-neural fixture to test authorization, receipt checks, retained
results, deletion, restart, corrupted assets, and interruptions.
