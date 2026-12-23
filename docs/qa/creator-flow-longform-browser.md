# Controlled native browser long-form delivery — candidate checkpoint

2026-12-24, Mac M1 Chromium. Base `d91098a65a7210086fcc501ca07b3608bfe56979`. Candidate only; no GitHub push, main merge, formal preview update, or Alan device acceptance. No user assets, remote provider, paid compute, or offline-render changes.

## Evidence

- RED: real baseline browser imported and hash-relinked a 75-second synthetic image/caption project. The native `#oneExportRun` remained disabled at the old 60-second cap.
- GREEN: one shared 120-second direct-browser export policy, native export panel, legacy production-stage UI and structured `production.render` gate. `exportVideo` rejects invalid or over-limit duration before media/codec initialization. A true Chromium export generated a 75-second film with the test's synthetic still and two editable captions. MediaBunny inspection and independent FFprobe both report 75 seconds, 2250 frames, VP9 1280×720 30fps, 345602 bytes, no audio stream.
- File SHA-256: `b2671ba3929eb649ab2bb58d9f6fe9b16d8d0cb21f7dfea09ef58f83930e98a6`.
- Independent FFmpeg frame decoding (RGB24), SHA-256 at 10s `1335e8d6935cfb0418bf7a270a1a5cc7fab0ec9b95272308323a6bd3f3b5b7ba`, at 45s `105826562a8b65f083c201b149ccafd0606157642f4c112540ced7fcb2d5ae38`, at 68s `a9ec46e09de4e44493d3a347cf4f393a31f40db5f7f3e40bb619ce650bf3c119`; first caption, intervening blank caption interval, and last caption differ. Full decoded frame count independently confirmed with FFprobe `-count_frames`.
- Browser download 158.332 seconds; whole test 166.83 seconds. 311 process-tree RSS samples at ~0.5s intervals peaked at 1331.03 MiB. This sums Chromium/browser renderer, worker, preview server and descendant process RSS (shared pages may be counted more than once); not per-tab JS heap, physical memory or 120s/600s peak measurement.
- 121-second project remains editable; export UI displays bound and disables run. Structured render refuses, project summary is unchanged and intercepted browser encoder frame counter is unchanged. Unit test also refuses before touching absent media/canvas/encoder.
- Targeted Node tests 28/28; typecheck and build succeeded; browser Chromium 1/1. `tests/one-browser-project-limits.test.mjs`, `tests/one-native-longform-export.spec.ts` are reproducible project tests. Not a full-suite, WebKit/device, heavy 3D/multisource audio, 120-second end-to-end, or 600-second acceptance.

## Fixed boundary and next actions

The long-term 600-second shared project requirement is intentionally open. No change to 60-second generation, per-scene/shot, automatic insertion/storyboard, local voice, capture or independent local/offline gates. Existing automatic generation/insertion messages still reference the old export limit; these should be relabelled when their bounded scope is revisited. Do not claim long guided films or automatic video generation have been enabled by this patch. At 600 seconds, configured video rate alone implies about 450 MB, plus all-memory 230.4 MB stereo Float32 mixing, decoded inputs, geometric BufferTarget growth and final Blob copies. Investigate streaming delivery and chunked audio before raising the boundary further. Retain the existing production gate and rollback mechanism.
