# Alan V3 – private Worker panel, opt-in only

The staged web entry is `neural/`. Copy it under a private same-origin host, or use `node apps/alan-neural-lab/bundle-preview.mjs` from the job workspace after installing the pinned source checkout's npm dependencies; the generated preview bundle uses only local Three.js code. Do not point the public/static worker panel at a hostname, an arbitrary URL or a client-provided bearer token. Without the reverse proxy and a live, permitted Worker the panel must show **生成服务不可用**, disable the file input, and make no POST.

## Reverse proxy
Authenticate the owner first, then inject a short-lived server-held bearer (or use an equivalent same-origin authenticated gateway). Never return it to the browser. Do not log request bodies, model bytes, cookies or bearer tokens. Disable CDN caching for these private routes. Forward only the exact Worker endpoints:
- `GET /v1/capabilities`
- `POST /v1/jobs?quality=standard`, actual PNG/JPEG/WebP bytes, with explicit `X-Alan-Consent: process-v1`
- `GET|DELETE /v1/jobs/{id}`
- `GET /v1/jobs/{id}/model.glb`

All URLs are same-origin with no redirects. Frontend requires the exact supported standard profile, live reported job status, matching size and SHA-256, and self-contained textured GLB. It does not persist images/credentials, simulate percentage progress, or retry uploads automatically. Browser verification of GLB metadata and private-server contract does not replace server validation or authorization. A 204/404 delete is acknowledged; a network error is reported without claiming deletion.

## Reuse the local evidence viewer (independent of queues)
Copy `neural/preview-webgl.mjs` beside the desired private review page. Import `makeMeshPreview(canvas, blob, {signal})` after fetching an allowlisted same-origin private evidence GLB. The gallery must trust its own artifact list, verify any published digest before passing the Blob, and never accept a browser-supplied artifact URL. It may call the reusable `checkEmbeddedGlb(bytes)` first if each fixture is an unrigged texture-baked GLB. Dispose the previous viewer before replacing it. If the canvas starts hidden, call `viewer.resize()` after showing it; `viewer.reset()` resets orbit. The loader denies every external GLB resource. Enable the self-hosted module script and embedded texture `blob:` in CSP; do not enable arbitrary external origins.

## Tests
`node --test apps/alan-neural-lab/tests/worker-client.test.mjs` exercises tokenless access, consent, size and file header checks, real server status handling, same-origin routing, unsupported/expired output protection, SHA matching, and deletion. Mock contract tests do not establish a connected Worker or owner access.

Optional Chromium interaction replay: set `ALAN_UI_IMAGE` to an authorized PNG,
`ALAN_UI_GLTF` to a verified self-contained textured GLB, and optionally
`ALAN_UI_HTTP_RECEIPT` to the corresponding verified worker receipt. After the
bundle step use `node apps/alan-neural-lab/tests/browser-test.mjs`. This exercise
never sends those files off the test origin, and never claims a model run.
