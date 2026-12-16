# Unified modular production, V2.0 alpha

## Baseline
PR #5 draft head a55538d. Its PR workflow passed. Exact push workflow 49782275022 produced 217 browser passes, one skip and one pointing-hand assertion failure (0.25 vs <0.1). A local recheck was initially cut short by a browser process crash. Do not change the measurement or claim this root cause from a retry alone. V2 drops stale preview frames when a different project/revision/model/time is requested during rendering.

## Inventory and honest limits

| Module | Shared editor and dependencies | Not yet fully integrated |
|---|---|---|
| Character | Approved V11.3, three real geometry tiers, wardrobe/presets, motion and face inspector, track 7 | Close-up not final Ultra; deep flexion/cuff acceptance; standalone motion/cloth isn't live on the video timeline. 3DGS and neural research frozen. |
| Writing | Script, storyboard, text, subtitle, science labels | General equations require the scientific template/editor, not an automatic generator. |
| Motion | Native editable templates, layers, titles/HUD, SceneIR | Use existing motion properties; not a general compositor rewrite. |
| Scenes | Three.js lamps, environment, camera, props | External assets remain explicit imports. |
| Electronics | Scientific CAD, local OCCT STEP, editable qualitative waveforms/parameters | No general SPICE or remote Sculta Worker commissioned. |
| Three.js | Visual object editing, material, keyframes, bounded SceneIR and trusted snippets | No arbitrary code execution. |
| Voice | Local audio import, stock narration, authored visemes, separate track 5 | Broad TTS, denoise and exact forced alignment remain conditional/absent. |
| Music | Local audio, audition/gain and separate track 6 | AirHarp/beat editor not connected. |
| Editing | Native timeline, trim/locks, review, undo/redo | Automation uses the same native command API; not an open remote session. |
| Assets | Shelf, import, known local media keys/metadata, approved actor release | Large-file hashing bounded, missing files never uploaded or resolved by URL. |
| Render | Browser export, existing SceneIR/FFmpeg CLI, resource diagnostics | Browser-to-Worker streaming/queue bridge and hosted Cloud 1080p30 not certified. |
| Projects | Versioned JSON, browser save/reopen, local binary fingerprint relink | JSON is not a self-contained archive and embeds no private GLB/audio. |

## Dependencies and migration
Native authoring UI → existing production controller → SceneIR/timeline → browser rendering or an explicit export. No additional timeline or preview state when the user selects a module. The media blob store and asset key remain authoritative. The optional independent character tools use their own editing layout; exchanging a verified actor GLB/ZIP does not move their whole timeline into the video timeline.

The top-level marker is alan.video-project.v2. Legacy unmarked documents are accepted; future unknown versions fail before replacing the active project. Keep existing track IDs, clip timings, SceneIR v1/v2, frame rate, lock/mute state and annotations. Portable JSON adds references with byte count/kind and a SHA-256 for media up to 64 MiB. A selected replacement must match the exact digest. The project contains no usable network URL, secret or new copy of proprietary actor binaries. For same-release offline rendering supply the approved actor SHA and locally owned media separately.

Default manual workflow is independent of AI. The contract exposes allowed same-page edit intents, revision and permission scopes; proposals require native human acceptance. The optional Local Worker is a separate terminal queue on a permission-limited Unix socket with bounded operations. A sanitized capability receipt can be viewed in the browser, but is not a browser connector, signature or dispatch authorization. Cloud planning stays off without separate compute/data authorization, explicit device support and verified costs. See [editor API](editor-contract-v1.md) and [Local Worker](../server/compute-local/README.md).

## Deployment
Run npm ci and npm run build to produce a standalone site. Cloudflare Pages and ordinary static servers can serve the root; optional compute runs independently on the owner's host in a dedicated process. Manual editing and browsing need no Dot account or services. The eventual alanalan.cn/video mount needs a tested base-path/proxy configuration; do not claim it as a deployed route. Use a separate protected origin for an owner preview and check authorization on every private asset, not just the app shell. Keep account credentials, signed inputs and raw V11 models out of Git. No main/production/DNS change.

## Actual verification scope
GPT-6.3 Astra Ultra and persistent were assigned separately (UI/model and Mac/engineering versus route/contract); independent render review used the available high effort. Real desktop Chromium and WebKit navigation/gesture evidence, emulated mobile layout, real Mac device/codec tests, and Cloud renders are separate gates. Hold release for full published-commit CI plus the unresolved art/hardware/service validations. Historical approvals and validated model bytes remain unmodified.

### First evidence from the v2 development pass
- Chromium: restored portrait project, rejected same-name/other-byte WAV, relinked the original digest, saved/reopened, retained actor-track lock, and re-exported identical clip/asset references. Explicit browser/Local/Cloud states made no external requests.
- Integrated Chromium replay passed the original finger/wrist criteria without modifying their thresholds. Independent navigator checks used Chromium and WebKit with desktop, 320 px, 390 px portrait and 844 px landscape. Independent structured-edit checks proposed/accepted/undid real native layer changes in both engines.
- Actual Apple M1: Blender 5.2 imported the frozen V11.3 GLB (65 bones). Pinned a55538d playback/runtime and the same verified private project rendered 900 decoded frames, 1920×1080 at 30fps with hardware VideoToolbox and 48 kHz AAC. Both streams 30.000s; audio correlation 0.9998879 at 0 samples offset to the prepared mix. Elapsed 98.92 s including launch and three test stills. MP4 digest e64a4a4a8a5dc09f47ad87d892ae1276f5cbed1ff51a1399a53a234c3ec30925. This proves the Mac rendering path, not native browser export or a browser-connected Worker queue.
- Cloud Linux/Chromium: all five source stills passed at native 1920×1080, using the same verified medium V11.3 and 52 actual face channels. Under memory pressure full software rendering failed or was stopped, not accepted. The older same-project review MP4 at 640×360/15fps is separate, not 1080p proof.
- Garment study: existing knee band lacks loops around the joint; an experimental local re-topology fills the obvious cavities in the 104.94° pose, but a negative topology audit found 92 self-intersections in that frame. It is not approved or loaded by default. No original GLB or source clip was replaced.
