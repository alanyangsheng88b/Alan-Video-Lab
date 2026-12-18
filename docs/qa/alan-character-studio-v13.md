# Alan Character Studio V1.3 · Video motion capture

The isolated branch `feature/alan-character-studio-v1.3-motion-capture` starts at `c754ebcdb76c997783d3021c48f38a89346d4af4`. It uses the SHA-pinned original G4 GLBs; leave V1.2 and earlier Sites, `main`, and production unchanged.

## Run

1. Open Video Capture (`?studio=capture`), add your local MP4, MOV or WebM, and pick 0.25–30 seconds. Files must actually be playable in that browser; extensions do not imply codec support.
2. Leave the source framed to one person or drag a fixed subject box. Capture body, upper body, hands, face or all. If the first 0.4 seconds are genuinely neutral, enable optional neutral calibration.
3. Analyze and review the original video beside the real Alan GLB. Check flagged low-visibility times and the source clock. Compare A (original project) / B (result), then reject or accept. Both panes follow the same review playhead.
4. Edit accepted keys in the existing six-track editor. For a constrained second solve, select a time range and bounded lane or hand. Project save preserves the editable tracks and source provenance. Optional raw landmark export is a separate local file with potentially sensitive tracking data. It is not embedded by default.
5. Existing export supports project JSON, baked character GLB, animation-only GLB and the integrity-checked ZIP. A source video is not included in a release archive. Keep the original if you want to re-analyze it.

### Data and confidence boundary

MediaPipe Tasks Vision 1.4.0 is staged at build time using explicitly pinned model and WASM digests. Worker loads same-origin assets with no telemetry uploads. Video bytes are opened as local blobs, never posted to an inference service. Source frames are decoded only as needed; the video buffer cache is limited and the Worker holds one in-flight inference. The project preserves provenance, not filenames, raw landmark arrays, sensitive face data, or the video. Repos contain source and reproducible test code only. Upstream [MediaPipe Tasks](https://github.com/google-ai-edge/mediapipe), [model docs](https://developers.google.com/edge/mediapipe/solutions/guide) and npm LICENSE/NOTICE accompany the local runtime. Google model bytes are unmodified. The character and its downloads retain owner-only access.

- **Measurement limits:** Pose/world landmarks are monocular model estimates; hand classification score is handedness, not precise gesture confidence; no subject identification. No physical camera calibration, force or collision ground truth. Contact and foot-lock metrics are target-space engineering checks, not shoe-mesh/ground or physical motion measurements. Long occlusion is not labeled precise motion. Captured mouth curves use visible lip/jaw changes, not speech force alignment.
- **Support limits:** One active person/take. Multiple independent reference videos can be opened; not synchronized or fused. No automatic association across camera footage, cloud processing, or physical Mac/iPhone validation. The 29,600 triangle model remains an existing candidate, not the approved default. Active inference can be canceled and restarted, not resumed across a browser restart. No model benchmarks on GPU or real-device memory. Physical motion quality still needs footage-specific human review.
- **Trust boundary:** Native capture is local deterministic signal processing over real ML observations. Commands use the original shared proposal engine; checks and locks precede explicit acceptance. Capture never publishes automatically. A project can reject out-of-range replacement or stale preview when existing tracks/locks prevent a clean bounded edit.

## Actual parallel work

All eight delegated assignments used `gpt-6.3-astra`. **Persistent and Ultra were separate**, not a combined flag.

| Assignment | Actual effort | Verified work |
| --- | --- | --- |
| Demux, presentation timestamps, seek and cache | Persistent | Chromium direct decode, verified variable PTS against FFprobe, no nominal-time fallback |
| Three local detection models and worker | Ultra | Forked Worker with runtime/weight SHA pins, cancellation and real Pose/Hands/Face samples |
| Hand association and retarget curves | Ultra | 21-point observations, anatomical wrists and calibrated fingers; G4 real bone tests, occlusion disclosure |
| Face calibration and gaze | Ultra | Neutral calibration, 51 observed facial coefficients mapped to actual G4 controls, anatomically mapped head motion |
| Body and command compiler | Persistent | Geometry/IK-based take, bounded key reduction, local scope and G4 independent animation playback |
| Cleanup and foot anchoring | Ultra | Distinct temporal modes, short inference intervals and target-level drift/limits tests |
| Interface and layout | Ultra | Paired viewport, PTS and coverage readout, jump-to-low-confidence, touch layout tests |
| Independent browser acceptance | Persistent | File-to-rig, capture provenance, proposal, edits, save/reopen and clip export checks |

Root implemented integration, gesture/clip controls, project provenance, source/branch boundaries and release verification.

## Reproducible baseline controls
- `npm run character:build`; then `node packages/alan-character-capture/vision-stage.mjs dist/character-studio [optional-verified-model-directory]` to stage unmodified licensed inference assets. The source-only CI build intentionally does not require the owner GLBs.
- `node --test packages/alan-character-capture/*.test.mjs apps/alan-character-studio/*capture*.test.mjs`
- `CHROMIUM_PATH=/path/to/chromium node packages/alan-character-capture/video.browser.mjs`
- `node packages/alan-character-capture/vision-smoke.mjs <web-root> <four-input-fixtures> <chromium>`
- `node packages/alan-character-capture/retarget-private.mjs <approved-private-manifest-directory> <authorized-PTS-frames-JSON>`
- V1.1 and V1.2 specifications had seven requirements with no scenarios under OpenSpec 2.4 strict rules. The V1.3 branch supplies concrete scenario statements without changing old branches or reducing the gate. All 56 current requirements/specification items as counted by the CLI passed strict validation.

## Reference footage and exact limits
Used for private testing, not bundled with GitHub or the Site; source pages describe credits and licences. No inference about the identities of people. Timings and performance recorded separately for each test, not universal device speed.

- **A — walking:** [Walking in the sands](https://commons.wikimedia.org/wiki/File:Walking_in_the_sands.webm), sgu18ify, CC BY 3.0; a cropped, muted 7.9 s rear/side directional walk. No verified start/stop transition as a complete controlled shot.
- **B — face:** [Smiling](https://commons.wikimedia.org/wiki/File:20140529_-_Smiling.webm) and [Surprised](https://commons.wikimedia.org/wiki/File:20140529_-_Surprised.webm), Clément Bucco-Lechat, CC BY-SA 3.0; a muted montage with a cut at 3.333 s, not one continuous expression take. [Separate laughter probe](https://commons.wikimedia.org/wiki/File:A_man_Laughing.gif), GRPH3B18, CC BY-SA 3.0, converted to a VP8 test clip; 22/23 detected frames, one marked missing. This is a different source, not a continuation of B.
- **C — crossed hands:** [Armenian Sign Language — watch](https://commons.wikimedia.org/wiki/File:Armenian_Sign_Language_(ArSL)_-_ձեռքի_ժամացույց_-_watch.webm), recording Lusine Bekaryan, video editing Armine Bekaryan, interpreted by Gohar Melikyan for Wikimedia Armenia, CC BY-SA 4.0. A 3.52 s excerpt, resized and muted. Reports coverage/handedness continuity without ground-truth correctness labels.
- **D — electronics:** [Computer Components](https://commons.wikimedia.org/wiki/File:Computer_Components.webm), Tlenyard, CC BY-SA 3.0. Motherboard-installation hands, 6.5 s excerpt, letterbox preserved, muted. This is useful for hand transfer around a real PCB, but not a full talker, sequential narration, matched speech or detected object interactive replay. Do not infer movements of unseen legs or expression.

## Verified measurements (local engineering hosts, not production)
- Decode regression: 160/160 original presentation times and unique pictures on five generated WebM/MP4/MOV examples, including H.264 B-frames and 33 ms nonzero-start WebM. Checked 73 exact steps and zero external requests. Forced native seeking preserved 26–30 of 32 verified frames per clip in that run and intentionally dropped unverified repeats; this count is load/codec dependent. D real PTS verified .033 → .067 → .100 → .067.
- Single C real video, same 3.52 s shot: joint detection run observed pose and face on 42/42 sampled frames; at least one hand 41/42, both hands 29/42. The capture view followed 0.5× playback, pause and jump to 1.40 s. Combined UI analysis took 10.652 s in that cloud run. Browser document JS heap sample was 92.1 → 93.6 MB, not whole-process or WASM/GPU memory and not a peak guarantee.
- C output browser export: 12,399,636 B character GLB, 349,056 B motion-only GLB, 13,067,773 B ZIP. Reopened project, both GLBs and ZIP. Three.js separate mixer read 107 baked frames at 30 fps, 65 bones and 52 morph targets; maximum left/right wrist movement from first frame 86.6/148.7 mm in that build. Those are character motions, not retarget error against a measured person. Runtime endpoint trace: 34 same-origin reads and zero uploads or external calls. Byte sizes may change with driven values or export metadata.
- B true face inference: 96/96 on a 15 Hz isolated detector. Explicit neutral calibration increased left smile peak .158 → .502 on that sample, and preserved independent visual facial movement. Real G4 model skin measurement saw maximum lip-gap 0.012 mm in closed-mouth B and 3.259 mm in B2 (distinct laughter take); this is qualitative geometry evidence, not facial capture accuracy.
- D real close-up registered hand points on 60/78 sampled frames, 12 both-hand frames. Actor finger data only; the compiler discards spurious forearm-only shoulder detections for wrist paths. No claim of source-person pose or speech accuracy.
- Native Video Lab regression: 337 Node tests passed with `node --import tsx --test` over the package's existing file list (the shell sandbox blocked tsx's CLI IPC socket). `npm run typecheck` and standalone SDK consumer-package validation passed. Earlier strict OpenSpec failure reproduced and repaired without removing tests or changing workflow rules.
