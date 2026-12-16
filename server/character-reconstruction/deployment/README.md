# V4.2 private Linux deployment

This is a single-owner installation recipe, not an online endpoint. The only
bridge out of the internal compute network is an nginx reverse proxy with one
fixed upstream. No public worker port, extra API credentials, new authentication
path, external provider, or automatic retry is introduced. The existing Studio
HTTP Basic gate still protects the page, app scripts, job state and binary
downloads. Its canonical Host, Origin and CSRF checks are unchanged.

## Before first startup

- Use a trusted x86-64 Linux host with current Docker Engine and the Docker
  Compose v2 plugin. Use the reviewed dependencies and offline mounts in the
  parent README. Plan for a 9 GiB worker limit **including** up to 1 GiB tmpfs,
  a 128 MiB edge container, and operating system headroom. A site with no
  verified model cannot upload. Nothing in this deployment provisions GPU or
  spends OpenI credits.
- Build the UI and place its actual five assets in a read-only external
  directory. Stage the verified provider tree and checkpoint separately;
  the Docker build excludes them. Use real container-readable files and
  directories, not symlinks to missing host-only assets.
- Keep the distinct worker token, owner password digest and TLS private key
  **outside** the repository and Docker build context. Use the same password
  convention as the parent README. Supply paths only as environment variables.
  The UID 10001 worker must be able to read its two secrets, UID 101 nginx
  must be able to read the key. Restrict file modes/ACLs to the applicable
  service UID; Docker bind mounts do not remap file ownership. Verify UID
  mapping on the host; never relax access to world-readable to make it work.
- Provide a certificate chain valid for the hostname and key. Set
  `ALAN_TLS_IMAGE` to a reviewed nginx image **pinned by digest**, compatible
  with UID 101 and the standard nginx modules. No ACME account/renewal job is
  created by this recipe; renew certificates and redeploy only the TLS service
  when needed. For isolated tests use a private local CA trusted by the client,
  not an HTTPS-verification bypass for real use.
- Worker networks: keep the `compute` bridge internal; no worker port publish,
  no extra attached networks, do not mount the Docker socket. Use a dedicated
  host or host firewall to deny unexpected traffic, and disable host swap or
  use encrypted swap. `tmpfs` can still be paged to disk by the host. Do not
  use untrusted reverse proxies, debug logs, or automatic backups of job data.

## Operation with explicit target

Set these variables to actual paths in the host environment (not credentials):
`ALAN_PROVIDER_DIR`, `ALAN_WEIGHTS_DIR`, `ALAN_STUDIO_BUILD_DIR`,
`ALAN_WORKER_TOKEN_FILE`, `ALAN_OWNER_DIGEST_FILE`, `ALAN_TLS_CERT_FILE`,
`ALAN_TLS_KEY_FILE`, `ALAN_TLS_IMAGE`, and `ALAN_STUDIO_ORIGIN`.
The origin is exactly `https://HOST:PORT` (port omitted if 443). The default
publish is **127.0.0.1:8443**; keep it local for initial verification.
For private remote access choose an explicitly approved bind address/port
with `ALAN_HTTPS_BIND` and `ALAN_HTTPS_PORT`, and limit reachability via
firewall/VPN. Do not place an HTTP termination or unauthenticated mirror in
front. Only one operator should know the login. These settings do not
constitute approval to expose a service.

From this directory:

```sh
docker compose -f compose.yml config --quiet
docker compose -f compose.yml up --build --detach
docker compose -f compose.yml ps
```

The worker's unauthenticated internal liveness probe requires the correct
401 challenge; it does **not** prove model readiness. With TLS verified
(e.g. `--cacert /trusted/ca.pem` for local verification), use:

```sh
# Must return 401, not studio HTML or capability metadata.
curl -sS -o /dev/null -w '%{http_code}\n' "${ALAN_STUDIO_ORIGIN}/v1/capabilities"
# curl asks interactively for the owner password; don't include it on command line.
curl -fsS -u alan "${ALAN_STUDIO_ORIGIN}/v1/capabilities"
```

Only proceed with a consented non-sensitive test asset when the authenticated
response reports `available:true` and `registry.profiles.cpu.available:true`.
Use the actual UI to verify upload, result SHA, protected download and deletion.
Check from off-host that no worker port or plaintext fallback is reachable.
Do not infer network or GPU availability from the 401 health probe.
Rollback/stop with `docker compose -f compose.yml down`; it does not alter an
existing installation under another Compose project.

## Optional completed result persistence

The base installation is ephemeral. To allow an explicit per-upload choice to
retain validated GLBs, prepare **a separate 0700, quota-backed and encrypted
private directory** owned by container UID 10001 and set
`ALAN_RETAINED_RESULTS_DIR`. Do not mount the tmpfs source work directory there.
8 resident jobs × 64 MiB plus metadata is the existing application bound;
provision a separate host filesystem quota (e.g. 1 GiB) and monitor it.
Use both Compose files for all commands:

```sh
docker compose -f compose.yml -f compose.results.yml config --quiet
docker compose -f compose.yml -f compose.results.yml up --build --detach
```

No raw source image is copied to this mount. Completed meshes may still
identify a subject; don't back up, publish, or serve this directory directly.
Expired or invalid results are purged when the worker is running/restarts.
Operator-approved filesystem retention is needed when it is offline.
Turning off the mount doesn't erase existing files. Retained results require
the same worker token and never reset the original TTL. Rotating only the Studio owner password does not invalidate retained assets; purge the results directory or rotate the worker token before a change of owner.

Offline contracts: `python -m unittest -v test_deployment` (PyYAML and
loopback required). These tests are not Docker, public hosting or genuine
neural inference verification.

Both services use Docker's `unless-stopped` restart policy on an authorized,
configured host. This policy is not a liveness SLA or a proof that Dot remains
online between turns. Unfinished inference is not replayed. Explicitly retained
completed results remain subject to their original TTL.
