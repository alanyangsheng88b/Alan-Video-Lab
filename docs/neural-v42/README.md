# V4.2 · Private worker and actual HTTPS batch

Parent commit: `8165eb9`. Temporary TLS loopback on the Dot x86-64 Linux computer with a client-trusted ephemeral cert and disposable owner credentials. Not Internet hosting. The studio and its owner/Origin gate served the actual authenticated requests. Three newly authored synthetic transparent PNG drawings (not opaque-photo segmentation tests), not personal photos or enrolled test images, ran on pinned TripoSR with no network inference, no external GPU and no credit. The face/hidden side geometry and animation requirements are separate gates.

| Case | Upload to done | GLB triangles |
| --- | ---: | ---: |
| jacket-cap | 31.931 s | 11,220 |
| dress-glasses | 38.434 s | 4,560 |
| scarf-bag | 43.437 s | 5,216 |

All outputs and inputs had distinct SHA-256. Authenticated model bytes matched across the first restart, anonymous reads and cross-origin writes were denied, unavailable high quality was rejected, and deletion persisted across another restart. Inputs were no longer present at success. Peak child-process RSS is about 2.28 GiB, not whole-machine memory or GPU usage. Per-stage runtime and hash evidence are in [the actual receipt](tls-cpu-batch.json). Manually judged visual quality **does not** pass, especially viewed from the side, and the outputs are static, with no verified rigs, expressions, clothing independence or dynamics.

- [Private Linux deployment](../../server/character-reconstruction/deployment/README.md): two Compose configurations, optional isolated persisted results, protected TLS ingress and no worker port. Official Compose config parse and native nginx smoke were checked; no container daemon or steady-state hosting was accepted on the Dot runner. Nginx smoke uses a clearly marked non-neural fixture. Actual neural inference used native TLS through the Uvicorn/Studio gateway, not through Docker.
- [Reproduction harness](../../server/character-reconstruction/smoke_tls_batch.py): real CPU provider prerequisites and the UI bundle, then `--ui <built-ui> --output <new-dir> <approved-a.png> <approved-b.png> <approved-c.png>`.
- [Recorded sample gallery builder](../../apps/alan-v42-review/publish-cases.py) verifies source/model/render digests and native Blender master. It has no network upload path and isn't the deployed Studio API.
- [Browser HTTP contract](../../tests/v42-studio-origin.spec.ts) verifies the actual same-origin POST and DELETE headers through the frontend against a mock gateway; it does not duplicate real inference or combine this support check with browser GPU rendering.

## Independent visual disposition
All three GLB hashes and all twelve Blender PNG hashes were confirmed by an
independent reviewer. None passes the high-fidelity gate. Jacket/cap: near-flat
profile and dark chin artifacts; dress/glasses: eye/frame fusion and a
disconnected head; scarf/bag: paper-thin side geometry and no independently
editable strap. No input provided unseen back surfaces or independent fingers.
The benchmark does not measure person likeness, natural expressions, hand
motion, cloth, volumetric fidelity or temporal consistency.
