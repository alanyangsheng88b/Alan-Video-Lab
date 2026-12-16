# Alpha 3 基线与第一阶段观察
Push [49820022108](https://github.com/alanyangsheng88b/Alan-Video-Lab/actions/runs/49820022108)：236 通过/2 失败/1 跳过；PR [49820082415](https://github.com/alanyangsheng88b/Alan-Video-Lab/actions/runs/49820082415)：237/1/1。新模块专项在两套中均通过；旧宽屏链路未通过。
Playwright trace：Chromium SwiftShader、2 workers。PR 的 30 秒采样窗口中部分 Evaluate 5.1–11.1s；另一画布约 7.9s 可出现变化。push 人脸单张截图 17.2s、最后点击 27.2s，动作的一次 Evaluate 18.9s。当前是证据，不是定因。实验分离持续宽屏渲染、GPU 同步读回与动画时钟；不要把最后调用的等待误认根因。浏览器本轮准备包的验证以及实现候选在另外的日志中逐个记录。

PR 原始追踪 JPEG 的局部裁片对比发现挥手及指向两卡分别出现 170 和 70 个变化像素；说明卡片并非从未运动，不能用追踪图的 RGB 取证取代原测试阈值。源代码可疑处：motion-library-preview.js 翻页重建和同步热身；generated-runtime.js 桌面预览 MSAA / 2K 质量固定。按单变量基准验证，不做大面积渲染改写。

## Phase 2 · first draft candidate
- Package interaction separately checked in Chromium at 1366×768, 390×844 and 844×390. Draft, side-by-side comparison, apply, undo/redo, reload and no horizontal overflow passed with the prototype's own demonstration state; not native product UX evidence.
- Native owner-only V11.3 re-read at 1366×768 in Chromium software WebGL (65 bones, 52 ARKit): cap removal changes another garment card's real pixels and render generation, keeps keyboard focus and keeps the edit as an uncommitted draft. Reproduce via the nonpublic local stage and `scripts/verify-alpha4-wardrobe.mjs`. No private build artifact belongs in Git.
- First code candidate: TypeScript, production/joined build, 385 unit passes and 2 skips. Broad browser CI must be checked separately. 
- Replicated both 1672px regressions under restricted 4-CPU, 2-worker Chromium 158 SwiftShader. Instrumented preview queues reached 12 (motion) and 11 (face) pending render submissions with fence delays 39.65s and 46.51s, while observed drawImage was 0–7.2ms. Disabling MSAA alone left a backlog of 9; do not classify that as a fix.

## Private V11.3 isolated material probe
Forked the actual medium GLB and changed only the hair material roughness from .57 to .63 (clone the shared material first; brows keep the original, binary geometry and rig untouched). Blender 4.3.2 CPU Cycles produced six fixed 440×390 PNG renders (3 angles × original/probe, equal rig/lighting/seed). At 0°/45°/90°, 906/830/738 pixels differed by more than eight RGB levels in at least one channel. Highlights soften slightly; form and strand silhouette are the same. This is not head sculpting, a whole-character comparison, or a default asset change. Raw renders and all GLBs remain private. Re-run with `scripts/alpha4-probe-hair-roughness.py` and `scripts/alpha4-render-hair-ab.py`.

The Mac physical M1 / installed Chrome 159 ran both unchanged Alpha 3 1672×941 test bodies: face 10.8s, motion 7.8s. Not a substitute for the Chromium 158 SwiftShader CI gate. One fence-only experiment still failed: the wave card rendered multiple frames, but trace samples at 56.49–91.18s repeatedly landed at authored time 0.8900s. This disproves “limit queue depth, done.” Next experiment separates displayed thumbnail phase from skipped wall-clock cycles.

## Second P0 test candidate (not final)
Preview-only GL backpressure, time-ordered thumbnail playback with authored samples after wall-clock skips, first two real poses per card, and previous page limited to 8×2 retained images. An asset revision clears those images. The face workbench does not draw the same settle resolution twice. No MSAA/texture/quality downgrade, no export changes, no changes to either legacy browser test. The four added deterministic tests passed. Throttled real browser repeat runs and GitHub suites must supply the release decision.

## Physical M1 first-candidate film
Exact first Alpha 4 draft SHA b9f7f2dbe7742edb5928d386991a00f90eafd609, actual V11.3 medium, Chrome 159 WebGL2 ANGLE Metal Renderer: Apple M1. Render + CPU libx264 encode in 73.80 seconds; measured maximum RSS 956,645,376 bytes (process, not total browser VRAM/system). FFprobe and full decode: 900 frames, 1920×1080/30fps, H.264 + AAC 48 kHz stereo, 30.000 s; no decode errors. PCM envelope at 100 ms matched input mixed WAV with r=.999982, median/max differences .0186/.1692 dB. Five chapters were inspected; titles touch a light strip in chapters 1, 3, 4 and 5, still to polish. This proves full first-candidate film, not the latest patch's export, camera/mocap, iPhone, or acceptance of new facial geometry.

Mac Chrome 159 on first candidate also ran 3/3 original Alpha 3 workspace tests (10.6s): second actor-only edit plus undo/redo/save/reopen, real RC canvas and shared undo, and touch-emulated rotate preserving draft. The three browser tests use the normal repository actor; the separate 900-frame film uses actual private V11.3. Do not report the viewport emulation as a physical iPhone test.
